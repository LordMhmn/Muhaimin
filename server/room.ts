import { isClubId, type ClubId } from '../shared/clubs';
import { clamp } from '../shared/math';
import { FLIGHT_PACE, simulateShot } from '../shared/physics';
import { EMOTES, EMOTE_GAP_MS, type Emote,
  MIN_SHOT_GAP_MS, RECONNECT_GRACE_MS,
  wrapAim, type Place, type PlayerState, type Profile, type ServerMessage, type ShotEvent,
} from '../shared/protocol';
import { BAY_COUNT } from '../shared/range';
import { CART_BOOST, CART_REACH, CART_SPEED, cartRoom, parkNear, parked, seatAt, stepOut, type CartPose } from '../shared/cart';
import { afterShot, besideLie, canConcede, concede, newRound, pickUp } from '../shared/round';
import { ROUTES, teeOk, type Route } from '../shared/course';
import { NINES, type Nine } from '../shared/handicap';
import { STILL, weather, windAt } from '../shared/wind';
import type { Venue, VenueId } from '../shared/venue';
import { VENUES } from '../shared/venues';
import type { Hour } from '../shared/hours';
import { PLACE_REACH, RUN_SPEED, canStand, onGrid, placeProblem } from '../shared/walk';
import { PLAIN_RULES, cleanTune, type Rules } from '../shared/game';
import type { ClientMessage, Outfit } from '../shared/protocol';
import { Flight } from './flight';
import { ballAt, evaluateSwing, fromLie, measured, sanitiseSwing, type Hand } from '../shared/swing';

/** This runs on the server, and inside the browser for a game that needs no server. Nothing here may depend on Node. */
export interface Socket { readonly readyState: number; readonly OPEN: number; send(text: string): void; close(code?: number, reason?: string): void }
const randomUUID = () => globalThis.crypto.randomUUID();
/** What a room tells the record books. */
export interface Ledger { finished(account: string, scores: number[], others: string[], nine: Nine): number | null; tally(account: string, shots: number, longest: number): void }
type Who = { id: string; index: number | null } | null;
export interface Member {
  /** Whose account they are signed in to. */ account: string | null;
  state: PlayerState;
  /** Secret that lets the same browser reclaim its bay after a dropped connection. */
  token: string;
  socket: Socket | null;
  lastShotAt: number;
  lastClientShot: number;
  dropTimer: ReturnType<typeof setTimeout> | null;
  /** Metres this player may still cover, topped up with time: nobody can outrun a sprint. */
  stride: number; strideAt: number;
  /** Picked up on a hole of these nines without playing a shot, so they are not a score. */ skipped?: Nine[];
  /** The nines of this round already written into the record. */ logged?: Nine[]; earned?: { index: number | null };
}
/** Steps saved up while messages are delayed. */
const STRIDE_MAX = 14;
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export const send = (ws: Socket | null, msg: ServerMessage) => {
  if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
};

export class Room {
  readonly members = new Map<string, Member>();
  private live: { event: ShotEvent; at: number }[] = [];
  private shotCounter = 0;

  readonly venue: Venue; /** The game being played, on the course. */ readonly flight: Flight | null;
  private readonly seed = Math.floor(Math.random() * 1e6); private readonly dawn = Date.now();
  get second() { return Math.floor((Date.now() - this.dawn) / 1000); }

  constructor(readonly code: string, readonly isPublic: boolean, readonly place: VenueId, private onEmpty: (r: Room) => void, private ledger: Ledger, readonly alone = false, rules: Rules = PLAIN_RULES, readonly hour: Hour = 'day', readonly route: Route = 'front') { this.venue = VENUES[place]; this.flight = place === 'course' ? new Flight(this, rules) : null; }

  get size() { return this.members.size; }
  get people() { return [...this.members.values()].filter((m) => !m.state.bot); }
  get full() { return this.members.size >= BAY_COUNT; }

  byToken(token: string | undefined): Member | undefined {
    if (!token) return undefined;
    for (const m of this.members.values()) if (m.token === token) return m;
    return undefined;
  }

  join(ws: Socket, profile: Profile, who: Who = null): Member {
    const member = this.seatNew(ws, profile, who); this.flight?.invite(); this.flight?.settle(); this.welcome(member); return member;
  }
  /** A computer golfer takes a place like anyone else, but nobody is listening at the other end. */
  addBot(name: string, outfit: Outfit, handicap: number): Member { const m = this.seatNew(null, { name, outfit, hand: 'right', cartColour: 'green' }, null); m.state.handicap = handicap; m.state.bot = true; return m; }
  private seatNew(ws: Socket | null, profile: Profile, who: Who): Member {
    const bay = this.freeBay(), tee = ROUTES[this.route].first, home = this.venue.start(bay, tee);
    const member: Member = {
      account: who?.id ?? null,
      stride: STRIDE_MAX, strideAt: Date.now(),
      token: randomUUID(), socket: ws, lastShotAt: 0, lastClientShot: 0, dropTimer: null,
      state: {
        ...profile, handicap: who?.index ?? null, name: this.uniqueName(profile.name), id: randomUUID().slice(0, 8), bay,
        x: home.x, z: home.z, yaw: home.yaw, lift: 0, ball: null, club: '7I', aim: 0, shots: 0, best: 0, connected: true,
        cart: parked(this.venue.parking(bay, tee)), seat: null, round: this.place === 'course' ? newRound(bay, this.route) : null, music: null,
      },
    };
    this.members.set(member.state.id, member); this.flight?.arrived(member);
    this.broadcast({ t: 'joined', player: member.state }, member);
    return member;
  }

  /** Same player, new socket: keep bay and stats, retire the old connection. */
  resume(member: Member, ws: Socket, profile: Profile, who: Who = null): void {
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
    member.state.outfit = profile.outfit; member.account = who?.id ?? null; member.state.handicap = who?.index ?? null; member.state.cartColour = profile.cartColour;
    if (profile.name !== member.state.name) member.state.name = this.uniqueName(profile.name, member);
    this.broadcast({ t: 'joined', player: member.state }, member); // "joined" is an upsert on the client
    this.flight?.settle(); this.welcome(member);
  }

  private welcome(m: Member): void {
    const now = Date.now();
    this.live = this.live.filter((l) => now - l.at < (l.event.result.duration / FLIGHT_PACE) * 1000 + 2000);
    send(m.socket, {
      t: 'welcome', you: m.state.id, token: m.token, room: this.code, venue: this.place, hour: this.hour, route: this.route, isPublic: this.isPublic, alone: this.alone, day: { seed: this.seed, at: (Date.now() - this.dawn) / 1000 },
      players: [...this.members.values()].map((x) => x.state),
      live: this.live.map((l) => ({ ...l.event, elapsed: now - l.at })), game: this.flight?.state ?? null,
    });
  }

  disconnected(m: Member, ws: Socket): void {
    if (m.socket !== ws) return; // an older, already replaced socket
    m.socket = null;
    m.state.connected = false;
    this.broadcast({ t: 'player', id: m.state.id, connected: false }); this.flight?.settle();
    m.dropTimer = setTimeout(() => this.remove(m), RECONNECT_GRACE_MS);
  }

  remove(m: Member): void {
    for (const o of this.members.values()) if (o !== m && o.state.seat === m.state.id) this.seat(o, null, true); // nobody is left sitting in a cart that has gone
    if (m.dropTimer) clearTimeout(m.dropTimer);
    if (!this.members.delete(m.state.id)) return;
    if (m.account) this.ledger.tally(m.account, m.state.shots, m.state.best);
    this.broadcast({ t: 'left', id: m.state.id });
    if (!this.people.length) { this.flight?.close(); this.members.clear(); this.onEmpty(this); } else this.flight?.gone(m);
  }

  update(m: Member, club: unknown, aim: unknown, hand: unknown): void {
    const change: { club?: ClubId; aim?: number; hand?: Hand } = {};
    if (isClubId(club)) change.club = m.state.club = club;
    if (typeof aim === 'number' && Number.isFinite(aim)) change.aim = m.state.aim = wrapAim(aim);
    if (hand === 'left' || hand === 'right') change.hand = m.state.hand = hand;
    if (Object.keys(change).length) this.broadcast({ t: 'player', id: m.state.id, ...change }, m);
  }

  move(m: Member, p: Partial<Place>): void {
    const v = this.venue; if (m.state.seat) return; // the cart moves them
    const { x, z, yaw, lift, ball } = p, st = m.state, ok = num;
    if (!ok(x) || !ok(z) || !ok(yaw) || !ok(lift)) return;
    const now = Date.now(), far = Math.hypot(x - st.x, z - st.z);
    m.stride = Math.max(m.stride > STRIDE_MAX ? m.stride : 0, Math.min(STRIDE_MAX, m.stride + ((now - m.strideAt) / 1000) * RUN_SPEED * 1.25)); m.strideAt = now;
    const refuse = (reason: string) => send(m.socket, { t: 'placed', reason, x: st.x, z: st.z, yaw: st.yaw, lift: 0, ball: st.ball });
    if (far > m.stride) return refuse('too-far');
    if (!canStand(v, x, z, clamp(lift, 0, 1))) return refuse('blocked');
    let spot: PlayerState['ball'] = null;
    if (ball) {
      if (!ok(ball.x) || !ok(ball.z)) return;
      spot = st.round ? { x: ball.x, z: ball.z } : { x: onGrid(ball.x), z: onGrid(ball.z) };
      const same = st.ball && st.ball.x === spot.x && st.ball.z === spot.z;
      // On the course a ball is played from where it lies, and friends may stand close on the tee.
      if (st.round) { const l = st.round.lie; const s = spot;
        // Before the first stroke the ball may be teed anywhere behind the markers.
        const legal = !st.round.done && !st.round.wait && (Math.hypot(l.x - s.x, l.z - s.z) <= 1e-3 || (st.round.strokes === 0 && teeOk(st.round.hole, s.x, s.z)));
        if (!legal || Math.hypot(s.x - x, s.z - z) > PLACE_REACH + 1.5) { st.ball = null; return refuse('Not your ball'); }
        if (st.round.strokes === 0) st.round = { ...st.round, lie: s };
      }
      const others = [...this.members.values()].flatMap((o) => (o !== m && o.state.ball ? [o.state.ball] : []));
      const why = same || st.round ? null : Math.hypot(spot.x - x, spot.z - z) > PLACE_REACH + 0.3 ? 'Too far away' : placeProblem(v, spot.x, spot.z, others);
      if (why) { st.ball = null; return refuse(why); }
    }
    m.stride = Math.min(m.stride - far, STRIDE_MAX);
    Object.assign(st, { x, z, yaw: wrapAim(yaw), lift: clamp(lift, 0, 1), ball: spot });
    this.broadcast({ t: 'move', id: st.id, x: st.x, z: st.z, yaw: st.yaw, lift: st.lift, ball: st.ball }, m);
  }

  /** Into a cart with a free seat within reach, or out of the one they are in. */
  seat(m: Member, cart: unknown, must = false): void {
    const st = m.state, was = st.seat, tell = () => this.broadcast({ t: 'seat', id: st.id, cart: st.seat });
    if (cart === null) {
      if (!was) return;
      const o = this.members.get(was)?.state; st.seat = null;
      if (o) {
        const at = stepOut(o.cart, was !== st.id, (x, z) => canStand(this.venue, x, z), must); if (!at) { st.seat = was; tell(); return; } // nowhere dry to stand
        Object.assign(st, at); if (was === st.id) o.cart.v = o.cart.steer = 0; }
      m.stride = STRIDE_MAX; tell(); return;
    }
    const owner = typeof cart === 'string' ? this.members.get(cart)?.state : undefined, own = owner?.id === st.id;
    const taken = owner && !own && [...this.members.values()].some((o) => o !== m && o.state.seat === owner.id && o.state.id !== owner.id);
    if (!owner || was || taken || Math.hypot(owner.cart.x - st.x, owner.cart.z - st.z) > CART_REACH + 1.5) { send(m.socket, { t: 'seat', id: st.id, cart: was }); return; }
    st.seat = owner.id; st.ball = null; tell();
  }
  drive(m: Member, p: Partial<CartPose>): void {
    const { x, z, yaw, v, steer } = p, st = m.state, c = st.cart; if (st.seat !== st.id || !num(x) || !num(z) || !num(yaw) || !num(v) || !num(steer)) return;
    const now = Date.now(), far = Math.hypot(x - c.x, z - c.z);
    m.stride = Math.min(STRIDE_MAX * 2, m.stride + ((now - m.strideAt) / 1000) * CART_SPEED * CART_BOOST * 1.25); m.strideAt = now;
    if (far > m.stride || !cartRoom(this.venue, x, z)) { send(m.socket, { t: 'drive', id: st.id, ...c }); return; }
    m.stride -= far; st.cart = { x, z, yaw: clamp(yaw, -7, 7), v: clamp(v, -CART_SPEED, CART_SPEED * CART_BOOST * 1.2), steer: clamp(steer, -1, 1) };
    for (const o of this.members.values()) if (o.state.seat === st.id) Object.assign(o.state, seatAt(st.cart, o !== m), { lift: 0, yaw: wrapAim((yaw * 180) / Math.PI) });
    this.broadcast({ t: 'drive', id: st.id, ...st.cart }, m);
  }
  round(m: Member, what: unknown): void {
    const st = m.state; if (!st.round) return;
    if (what === 'again' && this.flight?.set) { if (!this.flight.again()) { send(m.socket, { t: 'say', text: 'Somebody is still playing' }); return; } }
    else if (what === 'again') { st.round = newRound(st.bay, this.route); m.skipped = m.logged = undefined; }
    else if (what === 'pickup') { if (st.round.done) return; if (!st.round.strokes) (m.skipped ??= []).push(NINES[Math.floor(st.round.hole / 9)]); st.round = pickUp(st.round, st.bay); st.ball = null; }
    else if (what === 'concede') { if (!canConcede(st.round)) return; st.round = concede(st.round, st.bay); st.ball = null; }
    else if (what !== 'go' || st.round.done) return;
    if (what === 'pickup' || what === 'concede') { this.record(m); this.tellRound(m); this.flight?.ended(m); return; }
    // Taken to the next shot, cart and all. Anyone riding along is let out where they are.
    for (const o of this.members.values()) if (o.state.seat === st.id && o !== m) this.seat(o, null, true);
    st.seat = null; st.ball = null; m.stride = STRIDE_MAX;
    const at = besideLie(st.round, (x, z) => canStand(this.venue, x, z)); Object.assign(st, at, { lift: 0 });
    st.cart = parkNear(this.venue, st.round.lie, (at.yaw * Math.PI) / 180) ?? st.cart;
    this.broadcast({ t: 'moved', id: st.id, ...at, cart: st.cart, round: st.round });
  }

  /** A nine just finished goes into the player's record, and may change their handicap. That waits for the end of the round to show. */
  private record(m: Member): void {
    const r = m.state.round; if (!r || !m.account || this.flight?.state.format === 'scramble') return; const others = [...this.members.values()].filter((o) => o !== m).map((o) => o.state.name);
    NINES.forEach((nine, k) => {
      const scores = r.scores.slice(k * 9, k * 9 + 9); if (m.logged?.includes(nine) || scores.some((s) => s === null)) return; (m.logged ??= []).push(nine);
      if (!m.skipped?.includes(nine)) m.earned = { index: this.ledger.finished(m.account!, scores as number[], others, nine) };
    });
    if (r.done && m.earned) { m.state.handicap = m.earned.index; m.earned = undefined; this.broadcast({ t: 'player', id: m.state.id, handicap: m.state.handicap }); }
  }
  tell(msg: ServerMessage): void { this.broadcast(msg); }
  tellRound(m: Member): void { if (m.state.round) this.broadcast({ t: 'round', id: m.state.id, round: m.state.round }); }
  /** A computer golfer takes a few steps, or is taken to a ball that is far away. */
  walk(m: Member, x: number, z: number, yaw: number): void { const st = m.state; Object.assign(st, { x, z, yaw: wrapAim(yaw), lift: 0 }); this.broadcast({ t: 'move', id: st.id, x, z, yaw: st.yaw, lift: 0, ball: st.ball }, m); }
  whisk(m: Member, at: { x: number; z: number; yaw: number }, cart: CartPose): void { const st = m.state; Object.assign(st, at, { lift: 0, ball: null }); st.cart = cart; this.broadcast({ t: 'moved', id: st.id, ...at, cart, round: st.round! }); }
  windNow() { return this.place === 'course' ? windAt(this.seed, this.second) : STILL; }
  private tuned = new WeakMap<Member, number>();
  /** The speaker belongs to the cart: whoever is sitting in it may choose, and its owner from beside it. */
  music(m: Member, cart: unknown, play: unknown): void {
    const o = typeof cart === 'string' ? this.members.get(cart)?.state : undefined, st = m.state, now = Date.now(); if (!o || now - (this.tuned.get(m) ?? 0) < 400) return;
    if (st.seat !== o.id && !(o.id === st.id && Math.hypot(o.cart.x - st.x, o.cart.z - st.z) < 6)) return; this.tuned.set(m, now);
    const tune = play === null ? null : cleanTune(play); if (play !== null && !tune) return; o.music = tune && { ...tune, since: (now - this.dawn) / 1000 }; this.broadcast({ t: 'music', id: o.id, music: o.music });
  }
  rename(account: string, name: string): void { for (const m of this.members.values()) if (m.account === account && m.state.name !== name) { m.state.name = this.uniqueName(name, m); this.broadcast({ t: 'player', id: m.state.id, name: m.state.name }); } }
  pose(m: Member, s: unknown): void {
    if (typeof s === 'number' && Number.isFinite(s)) this.broadcast({ t: 'pose', id: m.state.id, s: clamp(s, -1, 0) }, m);
  }

  private felt = new WeakMap<Member, number>();
  emote(m: Member, e: unknown): void {
    const now = Date.now(); if (!EMOTES.includes(e as Emote) || m.state.seat || now - (this.felt.get(m) ?? 0) < EMOTE_GAP_MS - 200) return;
    this.felt.set(m, now); this.broadcast({ t: 'emote', id: m.state.id, e: e as Emote }, m);
  }

  /** The server, not the client, decides what the swing produced. */
  shot(m: Member, n: unknown, club: unknown, aim: unknown, rawSwing: unknown, at: unknown = 0): void {
    const count = typeof n === 'number' && Number.isSafeInteger(n) ? n : -1;
    const reject = (reason: string) => send(m.socket, { t: 'rejected', n: count, reason });
    if (count <= m.lastClientShot) return reject('duplicate');
    const swing = sanitiseSwing(rawSwing);
    if (!swing || !isClubId(club) || typeof aim !== 'number' || !Number.isFinite(aim)) return reject('invalid');
    const spot = m.state.ball;
    if (!spot) return reject('no-ball');
    const now = Date.now();
    if (now - m.lastShotAt < MIN_SHOT_GAP_MS) return reject('too-soon');
    const held = this.flight?.mayPlay(m); if (held) return reject(held);
    m.lastClientShot = count;
    m.lastShotAt = now;

    const st = m.state;
    st.club = club;
    st.aim = wrapAim(aim);
    const grade = evaluateSwing(swing, club, st.hand, st.aim);
    grade.launch = fromLie(this.venue, grade.launch, spot.x, spot.z, st.aim, club);
    // The browser says which second it swung in, so that both feel the same wind; a second or two of delay is all it may differ by.
    const second = this.second, wind = this.place === 'course' ? windAt(this.seed, num(at) ? clamp(at, second - 4, second + 2) : second) : STILL;
    const result = simulateShot(grade.launch, ballAt(this.venue, spot.x, spot.z, club), st.aim, this.venue, weather(wind));
    if (st.round) { const was = st.round, next = afterShot(was, st.bay, result); st.round = this.flight ? this.flight.hit(m, was, next, result) : next.round; }
    st.shots += 1;
    if (result.surface !== 'water' && club !== 'PT') st.best = Math.max(st.best, measured(club, result));
    const event: ShotEvent = {
      shotId: `${this.code}-${++this.shotCounter}`, playerId: st.id, clientShot: count, club, hand: st.hand,
      aim: st.aim, from: { ...spot }, grade, result, shots: st.shots, best: st.best, round: st.round, wind, elapsed: 0,
    };
    // Off the ball now; on the course the next shot is somewhere else.
    if (st.round) st.ball = null;
    this.live = this.live.filter((l) => now - l.at < (l.event.result.duration / FLIGHT_PACE) * 1000);
    this.live.push({ event, at: now });
    this.broadcast({ t: 'shot', shot: event }); this.record(m); this.flight?.settle();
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

/** What a player asks of the room they are in. */
export function dispatch(room: Room, member: Member, msg: ClientMessage): void {
  switch (msg.t) {
    case 'set': room.update(member, msg.club, msg.aim, msg.hand); break;
    case 'move': room.move(member, msg); break;
    case 'pose': room.pose(member, msg.s); break;
    case 'emote': room.emote(member, msg.e); break;
    case 'shot': room.shot(member, msg.n, msg.club, msg.aim, msg.swing, msg.at); break;
    case 'seat': room.seat(member, msg.cart); break;
    case 'drive': room.drive(member, msg); break;
    case 'round': room.round(member, msg.do); break;
    case 'skip': room.flight?.skip(member); break;
    case 'music': room.music(member, msg.cart, msg.play); break;
  }
}
