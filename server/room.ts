import { randomUUID } from 'node:crypto';
import type { WebSocket } from 'ws';
import { isClubId, type ClubId } from '../shared/clubs';
import { clamp } from '../shared/math';
import { simulateShot } from '../shared/physics';
import {
  MIN_SHOT_GAP_MS, RECONNECT_GRACE_MS,
  wrapAim, type Place, type PlayerState, type Profile, type ServerMessage, type ShotEvent,
} from '../shared/protocol';
import { BAY_COUNT, bayPosition } from '../shared/range';
import { PLACE_REACH, RUN_SPEED, canStand, onGrid, placeProblem } from '../shared/walk';
import { ballAt, evaluateSwing, fromLie, sanitiseSwing, type Hand } from '../shared/swing';

export interface Member {
  state: PlayerState;
  /** Secret that lets the same browser reclaim its bay after a dropped connection. */
  token: string;
  socket: WebSocket | null;
  lastShotAt: number;
  lastClientShot: number;
  dropTimer: NodeJS.Timeout | null;
  /** Metres this player may still cover, topped up with time: nobody can outrun a sprint. */
  stride: number; strideAt: number;
}
/** Steps saved up while messages are delayed. */
const STRIDE_MAX = 14;

export const send = (ws: WebSocket | null, msg: ServerMessage) => {
  if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
};

export class Room {
  readonly members = new Map<string, Member>();
  private live: { event: ShotEvent; at: number }[] = [];
  private shotCounter = 0;

  constructor(readonly code: string, readonly isPublic: boolean, private onEmpty: (r: Room) => void) {}

  get size() { return this.members.size; }
  get full() { return this.members.size >= BAY_COUNT; }

  byToken(token: string | undefined): Member | undefined {
    if (!token) return undefined;
    for (const m of this.members.values()) if (m.token === token) return m;
    return undefined;
  }

  join(ws: WebSocket, profile: Profile): Member {
    const bay = this.freeBay(), home = bayPosition(bay);
    const member: Member = {
      stride: STRIDE_MAX, strideAt: Date.now(),
      token: randomUUID(), socket: ws, lastShotAt: 0, lastClientShot: 0, dropTimer: null,
      state: {
        ...profile, name: this.uniqueName(profile.name), id: randomUUID().slice(0, 8), bay,
        x: home.x, z: home.z + 1.2, yaw: 0, lift: 0, ball: null, club: '7I', aim: 0, shots: 0, best: 0, connected: true,
      },
    };
    this.members.set(member.state.id, member);
    this.broadcast({ t: 'joined', player: member.state }, member);
    this.welcome(member);
    return member;
  }

  /** Same player, new socket: keep bay and stats, retire the old connection. */
  resume(member: Member, ws: WebSocket, profile: Profile): void {
    if (member.dropTimer) { clearTimeout(member.dropTimer); member.dropTimer = null; }
    const old = member.socket;
    member.socket = ws;
    if (old && old !== ws) {
      send(old, { t: 'error', code: 'replaced', message: 'You opened the range in another tab.' });
      old.close(4001, 'replaced');
    }
    member.lastClientShot = 0;
    member.stride = 1000; // they kept walking while the line was down
    member.state.connected = true;
    member.state.hand = profile.hand;
    member.state.outfit = profile.outfit;
    if (profile.name !== member.state.name) member.state.name = this.uniqueName(profile.name, member);
    this.broadcast({ t: 'joined', player: member.state }, member); // "joined" is an upsert on the client
    this.welcome(member);
  }

  private welcome(m: Member): void {
    const now = Date.now();
    this.live = this.live.filter((l) => now - l.at < l.event.result.duration * 1000 + 2000);
    send(m.socket, {
      t: 'welcome', you: m.state.id, token: m.token, room: this.code, isPublic: this.isPublic,
      players: [...this.members.values()].map((x) => x.state),
      live: this.live.map((l) => ({ ...l.event, elapsed: now - l.at })),
    });
  }

  disconnected(m: Member, ws: WebSocket): void {
    if (m.socket !== ws) return; // an older, already replaced socket
    m.socket = null;
    m.state.connected = false;
    this.broadcast({ t: 'player', id: m.state.id, connected: false });
    m.dropTimer = setTimeout(() => this.remove(m), RECONNECT_GRACE_MS);
  }

  remove(m: Member): void {
    if (m.dropTimer) clearTimeout(m.dropTimer);
    if (!this.members.delete(m.state.id)) return;
    this.broadcast({ t: 'left', id: m.state.id });
    if (this.members.size === 0) this.onEmpty(this);
  }

  update(m: Member, club: unknown, aim: unknown, hand: unknown): void {
    const change: { club?: ClubId; aim?: number; hand?: Hand } = {};
    if (isClubId(club)) change.club = m.state.club = club;
    if (typeof aim === 'number' && Number.isFinite(aim)) change.aim = m.state.aim = wrapAim(aim);
    if (hand === 'left' || hand === 'right') change.hand = m.state.hand = hand;
    if (Object.keys(change).length) this.broadcast({ t: 'player', id: m.state.id, ...change }, m);
  }

  move(m: Member, p: Partial<Place>): void {
    const { x, z, yaw, lift, ball } = p, st = m.state, ok = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
    if (!ok(x) || !ok(z) || !ok(yaw) || !ok(lift)) return;
    const now = Date.now(), far = Math.hypot(x - st.x, z - st.z);
    m.stride = Math.max(m.stride > STRIDE_MAX ? m.stride : 0, Math.min(STRIDE_MAX, m.stride + ((now - m.strideAt) / 1000) * RUN_SPEED * 1.25)); m.strideAt = now;
    const refuse = (reason: string) => send(m.socket, { t: 'placed', reason, x: st.x, z: st.z, yaw: st.yaw, lift: 0, ball: st.ball });
    if (far > m.stride) return refuse('too-far');
    if (!canStand(x, z, clamp(lift, 0, 1))) return refuse('blocked');
    let spot: PlayerState['ball'] = null;
    if (ball) {
      if (!ok(ball.x) || !ok(ball.z)) return;
      spot = { x: onGrid(ball.x), z: onGrid(ball.z) };
      const same = st.ball && st.ball.x === spot.x && st.ball.z === spot.z;
      const others = [...this.members.values()].flatMap((o) => (o !== m && o.state.ball ? [o.state.ball] : []));
      const why = same ? null : Math.hypot(spot.x - x, spot.z - z) > PLACE_REACH + 0.3 ? 'Too far away' : placeProblem(spot.x, spot.z, others);
      if (why) { st.ball = null; return refuse(why); }
    }
    m.stride = Math.min(m.stride - far, STRIDE_MAX);
    Object.assign(st, { x, z, yaw: wrapAim(yaw), lift: clamp(lift, 0, 1), ball: spot });
    this.broadcast({ t: 'move', id: st.id, x: st.x, z: st.z, yaw: st.yaw, lift: st.lift, ball: st.ball }, m);
  }

  pose(m: Member, s: unknown): void {
    if (typeof s === 'number' && Number.isFinite(s)) this.broadcast({ t: 'pose', id: m.state.id, s: clamp(s, -1, 0) }, m);
  }

  /** The server, not the client, decides what the swing produced. */
  shot(m: Member, n: unknown, club: unknown, aim: unknown, rawSwing: unknown): void {
    const num = typeof n === 'number' && Number.isSafeInteger(n) ? n : -1;
    const reject = (reason: string) => send(m.socket, { t: 'rejected', n: num, reason });
    if (num <= m.lastClientShot) return reject('duplicate');
    const swing = sanitiseSwing(rawSwing);
    if (!swing || !isClubId(club) || typeof aim !== 'number' || !Number.isFinite(aim)) return reject('invalid');
    const spot = m.state.ball;
    if (!spot) return reject('no-ball');
    const now = Date.now();
    if (now - m.lastShotAt < MIN_SHOT_GAP_MS) return reject('too-soon');
    m.lastClientShot = num;
    m.lastShotAt = now;

    const st = m.state;
    st.club = club;
    st.aim = wrapAim(aim);
    const grade = evaluateSwing(swing, club, st.hand, st.aim);
    grade.launch = fromLie(grade.launch, spot.x, spot.z, st.aim);
    const result = simulateShot(grade.launch, ballAt(spot.x, spot.z, club), st.aim);
    st.shots += 1;
    if (result.surface !== 'water') st.best = Math.max(st.best, result.total);
    const event: ShotEvent = {
      shotId: `${this.code}-${++this.shotCounter}`, playerId: st.id, clientShot: num, club, hand: st.hand,
      aim: st.aim, from: { ...spot }, grade, result, shots: st.shots, best: st.best, elapsed: 0,
    };
    this.live = this.live.filter((l) => now - l.at < l.event.result.duration * 1000);
    this.live.push({ event, at: now });
    this.broadcast({ t: 'shot', shot: event });
  }

  private broadcast(msg: ServerMessage, except?: Member): void {
    const text = JSON.stringify(msg);
    for (const m of this.members.values()) {
      if (m !== except && m.socket && m.socket.readyState === m.socket.OPEN) m.socket.send(text);
    }
  }

  /** Fill from the middle outward so a small group stands together. */
  private freeBay(): number {
    const taken = new Set([...this.members.values()].map((m) => m.state.bay));
    const mid = (BAY_COUNT - 1) / 2;
    const order = Array.from({ length: BAY_COUNT }, (_, i) => i).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid));
    return order.find((b) => !taken.has(b))!;
  }

  private uniqueName(name: string, self?: Member): string {
    const used = new Set([...this.members.values()].filter((m) => m !== self).map((m) => m.state.name));
    if (!used.has(name)) return name;
    for (let i = 2; ; i++) if (!used.has(`${name} ${i}`)) return `${name} ${i}`;
  }
}
