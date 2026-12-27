/** Keeps a group in step: whose turn it is, matches and scrambles, and the computer golfers who make up the numbers. */
import { botPerson, planShot } from '../shared/bot';
import { CARDS, PINS, ROUTES, teeSpot } from '../shared/course';
import { parkNear } from '../shared/cart';
import { type GameState, type Rules, mustWait } from '../shared/game';
import { FLIGHT_PACE, type ShotResult } from '../shared/physics';
import type { Emote } from '../shared/protocol';
import { besideLie, canConcede, newRound, type Outcome, type Round } from '../shared/round';
import { canStand } from '../shared/walk';
import type { Member, Room } from './room';

const TICK = 250, WALK = 3.1;
/** With other people waiting, someone who has not hit for this long may be played round. */
const PATIENCE_MS = 75_000;
interface Try { round: Round; outcome: Outcome; rest: { x: number; z: number }; surface: string }
interface Brain { skill: number; /** Nothing more to do before this. */ next: number; plan: ReturnType<typeof planShot> | null; from: { x: number; z: number } | null }

export class Flight {
  state: GameState;
  private brains = new Map<Member, Brain>(); private tries = new Map<Member, Try>(); private slow = new Set<Member>(); private honours: Member[] = [];
  private clock: ReturnType<typeof setInterval> | null = null; private landing: ReturnType<typeof setTimeout> | null = null; private patience: ReturnType<typeof setTimeout> | null = null; private patienceFor = ''; private last = ''; private inAir = 0;
  /** A game somebody set up, rather than people who happen to be on the same course. */ readonly set: boolean;
  constructor(private room: Room, readonly rules: Rules) {
    const { format, order, bots } = rules, together = format !== 'stroke' || order === 'turns'; this.set = together || bots.length > 0;
    this.state = { format, order, route: room.route, together, hole: ROUTES[room.route].first, turn: null, moving: false, sides: format === 'match' ? {} : null, won: CARDS.map(() => null) };
  }
  private get all() { return [...this.room.members.values()]; }
  /** Everyone still taking part. */
  private get here() { return this.all.filter((m) => m.state.connected && m.state.round); }
  private get first() { return ROUTES[this.room.route].first; }
  private at = (m: Member) => m.state.round!;

  arrived(m: Member): void {
    this.honours.push(m);
    if (this.state.sides) { const n = [0, 0]; for (const s of Object.values(this.state.sides)) n[s]++; this.state.sides[m.state.id] = n[0] <= n[1] ? 0 : 1; }
    // Someone who joins a group part way round starts on the hole it is playing.
    if (this.state.together && this.state.hole > this.first) { m.state.round = { ...newRound(m.state.bay, this.room.route), hole: this.state.hole, lie: teeSpot(this.state.hole, m.state.bay) }; const mate = this.here.find((o) => o !== m && this.at(o).hole === this.state.hole); if (this.state.format === 'scramble' && mate) m.state.round = { ...this.at(mate), wait: false }; }
  }
  /** Fills the empty places, once somebody is there to play with. */
  invite(): void {
    if (!this.rules.bots.length || this.brains.size) return;
    for (const seed of this.rules.bots) { const p = botPerson(seed); if (this.room.full) break; const m = this.room.addBot(p.name, p.outfit, p.handicap); this.brains.set(m, { skill: p.handicap, next: Date.now() + 5000 + Math.random() * 2500, plan: null, from: null }); }
    this.clock = setInterval(() => this.tick(), TICK);
  }
  gone(m: Member): void { this.honours = this.honours.filter((o) => o !== m); this.tries.delete(m); this.slow.delete(m); if (this.state.sides) delete this.state.sides[m.state.id]; this.settle(); }
  close(): void { if (this.clock) clearInterval(this.clock); if (this.landing) clearTimeout(this.landing); if (this.patience) clearTimeout(this.patience); this.brains.clear(); }

  mayPlay(m: Member): string | null { return this.slow.has(m) && !this.at(m).wait && this.at(m).hole <= this.state.hole && !this.state.moving ? null : mustWait(this.state, m.state.id, m.state.round, (id) => this.room.members.get(id)?.state.name ?? 'someone else'); }

  /** A ball has been hit. Returns the round the player now has. */
  hit(m: Member, before: Round, next: { round: Round; outcome: Outcome }, r: ShotResult): Round {
    this.slow.delete(m); const ms = (r.duration / FLIGHT_PACE) * 1000 + 700; let mine = next.round;
    if (this.state.format === 'scramble') { this.tries.set(m, { ...next, rest: { x: r.rest.x, z: r.rest.z }, surface: r.surface }); mine = { ...before, wait: true }; }
    if (this.state.together) { this.state.moving = this.state.order === 'turns'; this.inAir = Math.max(this.inAir, Date.now() + ms); if (this.landing) clearTimeout(this.landing); this.landing = setTimeout(() => { this.landing = null; this.settle(); }, this.inAir - Date.now()); }
    const b = this.brains.get(m); if (b) { b.plan = null; b.next = Date.now() + ms + 900 + Math.random() * 1200; }
    this.feel(m, before, next, r, ms); return mine;
  }
  /** Good shots are clapped, and disappointments felt. */
  private feel(m: Member, before: Round, next: { round: Round; outcome: Outcome }, r: ShotResult, ms: number): void {
    if (!this.brains.size) return; const under = next.outcome === 'holed' && before.strokes + 1 < CARDS[before.hole].par, near = r.surface === 'green' && before.strokes < 3 && r.total > 60 && Math.hypot(r.rest.x - PINS[before.hole].x, -r.rest.z - PINS[before.hole].d) < 6, wet = next.outcome === 'water' || next.outcome === 'out';
    const later = (o: Member, e: Emote, wait: number) => setTimeout(() => { if (this.room.members.has(o.state.id) && !o.state.ball) this.room.emote(o, e); }, wait);
    if (this.brains.has(m)) { if (under) later(m, 'cheer', ms); else if (wet && Math.random() < 0.35) later(m, Math.random() < 0.25 ? 'crash' : 'sad', ms); }
    if (under || near) for (const o of this.brains.keys()) if (o !== m && Math.random() < 0.55 && Math.hypot(o.state.x - m.state.x, o.state.z - m.state.z) < 45) later(o, 'clap', ms + Math.random() * 500);
  }

  /** A hole ended without a stroke: picked up, or a putt given. In a scramble that is the whole team's score. */
  ended(m: Member): void {
    if (this.state.format === 'scramble') { this.tries.clear(); for (const o of this.here) if (o !== m) this.give(o, this.at(m)); }
    this.settle();
  }
  private give(o: Member, r: Round): void { const moved = r.hole !== this.at(o).hole || r.done; o.state.round = { ...r, wait: false, lie: r.done || !moved ? { ...r.lie } : teeSpot(r.hole, o.state.bay) }; o.state.ball = null; this.room.tellRound(o); }
  /** Somebody playing only with the computer need not watch every ball land. */
  skip(m: Member): void {
    if (this.here.some((o) => o !== m && !this.brains.has(o) && !this.at(o).done)) return; const now = Date.now(); this.inAir = 0; if (this.landing) clearTimeout(this.landing); this.landing = null;
    for (const b of this.brains.values()) b.next = Math.min(b.next, now + 250); this.settle();
  }
  /** Everyone back to the first tee. Refused while somebody is still out there. */
  again(): boolean {
    if (this.here.some((m) => !this.brains.has(m) && !this.at(m).done)) return false; this.tries.clear(); this.slow.clear(); this.state.won = CARDS.map(() => null); this.state.hole = this.first;
    for (const m of this.here) { m.state.round = newRound(m.state.bay, this.room.route); m.skipped = m.logged = undefined; m.state.ball = null; this.room.tellRound(m); const b = this.brains.get(m); if (b) { b.plan = null; b.next = Date.now() + 5000; } } this.settle(); return true;
  }

  /** Works out where the group stands, and tells everybody if that has changed. */
  settle(): void {
    const s = this.state, still = Date.now() >= this.inAir - 20; if (still) s.moving = false;
    if (s.format === 'scramble' && still) this.choose();
    const on = this.here.filter((m) => !this.at(m).done), keen = on.filter((m) => !this.slow.has(m)), group = keen.length ? keen : on;
    const hole = group.length ? Math.min(...group.map((m) => this.at(m).hole)) : s.hole; if (still && hole !== s.hole) this.teeOff(hole);
    if (s.sides && still) for (let h = 0; h < s.won.length; h++) if (s.won[h] === null && this.here.length && this.here.every((m) => this.at(m).done || this.at(m).hole > h || this.slow.has(m))) this.judge(h);
    let turn: Member | null = null;
    if (s.order === 'turns' && !s.moving) {
      const can = group.filter((m) => this.at(m).hole === s.hole && !this.at(m).wait), tee = this.honours.filter((m) => can.includes(m) && !this.at(m).strokes), pin = PINS[s.hole], far = (m: Member) => Math.hypot(this.at(m).lie.x - pin.x, this.at(m).lie.z + pin.d);
      turn = tee[0] ?? (s.format === 'scramble' ? this.honours.find((m) => can.includes(m)) : [...can].sort((a, b) => far(b) - far(a))[0]) ?? null; if (this.here.length < 2) turn = null;
    }
    s.turn = turn?.state.id ?? null; this.wait(turn, group);
    const now = JSON.stringify(s); if (now !== this.last) { this.last = now; this.room.tell({ t: 'game', game: s }); }
  }
  private teeOff(hole: number): void {
    // Lowest on the last hole goes first; ties keep the order they had.
    const score = (m: Member) => m.state.round?.scores[hole - 1] ?? 99; if (hole > this.first && this.state.format !== 'scramble') this.honours = [...this.honours].sort((a, b) => score(a) - score(b)); this.state.hole = hole;
  }
  private judge(h: number): void {
    const best = [Infinity, Infinity]; for (const m of this.here) { const v = this.at(m).scores[h], side = this.state.sides![m.state.id]; if (v != null) best[side] = Math.min(best[side], v); }
    if (best[0] === Infinity || best[1] === Infinity) return; this.state.won[h] = best[0] < best[1] ? 0 : best[1] < best[0] ? 1 : 2;
  }
  /** Scramble: once all have hit, or one has gone in, the team plays from the best of them. */
  private choose(): void {
    const team = this.here.filter((m) => !this.at(m).done && !this.slow.has(m)), done = [...this.tries].filter(([m]) => this.room.members.has(m.state.id)); if (!done.length) return;
    const holed = done.find(([, t]) => t.outcome === 'holed'); if (!holed && team.some((m) => !this.tries.has(m))) return;
    const worth = (t: Try) => { const pin = PINS[t.round.hole], d = Math.hypot(t.rest.x - pin.x, t.rest.z + pin.d); return t.round.strokes * 60 + d + (t.surface === 'green' ? 0 : t.surface === 'fairway' ? 8 : t.surface === 'jungle' ? 40 : 18); };
    const [who, t] = holed ?? done.sort((a, b) => worth(a[1]) - worth(b[1]))[0]; this.tries.clear();
    for (const o of this.here) this.give(o, t.round); if (this.here.length > 1) this.room.tell({ t: 'say', text: holed ? `${who.state.name} holed it for the team` : `Playing ${who.state.name}’s ball` });
  }
  /** Nobody can hold up a group of people for ever. */
  private wait(turn: Member | null, group: Member[]): void {
    const people = this.here.filter((m) => !this.brains.has(m) && !this.at(m).done), key = this.state.together && people.length > 1 && group.length ? (turn ? `${turn.state.id}${this.at(turn).strokes}|${this.state.hole}` : group.filter((m) => !this.at(m).wait && this.at(m).hole === this.state.hole).map((m) => m.state.id + this.at(m).strokes).join()) : '';
    if (key === this.patienceFor) return; this.patienceFor = key; if (this.patience) clearTimeout(this.patience); this.patience = null; if (!key) return;
    this.patience = setTimeout(() => { this.patienceFor = ''; const late = (turn ? [turn] : this.here.filter((m) => !this.at(m).done && !this.at(m).wait && this.at(m).hole === this.state.hole)).filter((m) => !this.brains.has(m)); for (const m of late) this.slow.add(m); if (late.length) this.room.tell({ t: 'say', text: `Playing on without ${late.map((m) => m.state.name).join(' and ')} for now` }); this.settle(); }, PATIENCE_MS);
  }

  // ---------------------------------------------------------------- computer golfers
  private tick(): void { const now = Date.now(); for (const [m, b] of this.brains) if (now >= b.next) this.think(m, b, now); }
  private think(m: Member, b: Brain, now: number): void {
    const st = m.state, r = this.at(m), v = this.room.venue; if (r.done) return;
    if (!this.state.together) { const lead = this.here.filter((o) => !this.brains.has(o)).map((o) => (this.at(o).done ? 99 : this.at(o).hole)); if (lead.length && r.hole > Math.max(...lead)) return; } // the people they came with set the pace
    if (r.wait) return;
    const spot = besideLie(r, (x, z) => canStand(v, x, z)), far = Math.hypot(spot.x - st.x, spot.z - st.z);
    if (!st.ball && far > 0.4) {
      if (far < 45) { const k = Math.min(1, (WALK * TICK) / 1000 / far), x = st.x + (spot.x - st.x) * k, z = st.z + (spot.z - st.z) * k; if (canStand(v, x, z)) { this.room.walk(m, x, z, k === 1 ? spot.yaw : (Math.atan2(spot.x - st.x, st.z - spot.z) * 180) / Math.PI); b.next = now; return; } }
      const cart = parkNear(v, r.lie, (spot.yaw * Math.PI) / 180) ?? st.cart; this.room.whisk(m, spot, cart); b.next = now + 1200; return;
    }
    if (this.mayPlay(m)) { b.next = now + 400; return; }
    if (canConcede(r)) { b.next = now + 1500; this.room.round(m, 'concede'); return; }
    if (r.strokes >= CARDS[r.hole].par * 2 + 1) { b.next = now + 1500; this.room.round(m, 'pickup'); return; }
    if (!b.plan) {
      b.plan = planShot(r.hole, r.lie, b.skill, this.room.windNow()); st.ball = { ...r.lie }; this.room.walk(m, st.x, st.z, spot.yaw); this.room.update(m, b.plan.club, b.plan.aim, undefined); b.next = now + (b.plan.club === 'PT' ? 2600 : 2200) + Math.random() * 1600; return;
    }
    const p = b.plan; b.plan = null; b.next = now + 1500; this.room.shot(m, m.lastClientShot + 1, p.club, p.aim, p.swing, this.room.second);
  }
}
