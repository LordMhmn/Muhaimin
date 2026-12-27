/** Keeps a group in step: whose turn it is, matches and scrambles, and the computer golfers who make up the numbers. */
import { botPerson, planShot } from '../shared/bot';
import { CARDS, PINS, PATHS, ROUTES, greenSdf, lineOfPlay, teeSpot } from '../shared/course';
import { cartBox, parkNear, type CartPose } from '../shared/cart';
import { DEG } from '../shared/math';
import { Chauffeur, findWay } from '../shared/route';
import { clearance } from '../shared/venue';
import { type GameState, type Rules, mustWait } from '../shared/game';
import { FLIGHT_PACE, type ShotResult } from '../shared/physics';
import type { Emote } from '../shared/protocol';
import { besideLie, canConcede, newRound, type Outcome, type Round } from '../shared/round';
import { BODY_RADIUS, RUN_SPEED, WALK_SPEED, canStand, standing, walk } from '../shared/walk';
import type { Member, Room } from './room';

const TICK = 100;
/** Further than this and they take the cart. */ const BY_CART = 30;
/** How long a golfer holds the finish before stepping away. */ const ADMIRE_MS = 1700;
/** Nobody waits longer than this for a computer golfer to get somewhere. */ const LATE_MS = 24_000;
/** After the last putt: a word with the others, then home. */ const FAREWELL_MS = 6500, LEAVING_MS = 9000;
/** With other people waiting, someone who has not hit for this long may be played round. */
const PATIENCE_MS = 75_000;
interface Try { round: Round; outcome: Outcome; rest: { x: number; z: number }; surface: string }
interface Stand { x: number; z: number; yaw: number }
interface Brain {
  skill: number; /** No shot is started before this. */ next: number; plan: ReturnType<typeof planShot> | null;
  /** Holding the finish until then. */ still: number; /** When they last hit, and the way it went. */ hitAt: number; hitTo: number;
  /** At the wheel, and where to. */ trip: { by: Chauffeur; to: CartPose; key: string } | null; /** Where they are walking to, since when, and how it is going. */ walk: { key: string; since: number; stuck: number; around: number; side: number } | null;
  /** Waiting on them since. */ held: number; /** The hole they last finished. */ was: number; leaving: number;
}

/** A game put away while the server changes over. */
export interface SavedFlight { state: GameState; inAir: number; honours: string[]; slow: string[]; tries: [string, Try][]; bots: [string, Pick<Brain, 'skill' | 'was' | 'hitAt' | 'hitTo'>][] }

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
    if (!m.state.round) return; // only watching
    this.honours.push(m);
    if (this.state.sides) { const n = [0, 0]; for (const s of Object.values(this.state.sides)) n[s]++; this.state.sides[m.state.id] = n[0] <= n[1] ? 0 : 1; }
    // Someone who joins a group part way round starts on the hole it is playing.
    if (this.state.together && this.state.hole > this.first) { m.state.round = { ...newRound(m.state.bay, this.room.route), hole: this.state.hole, lie: teeSpot(this.state.hole, m.state.bay) }; const mate = this.here.find((o) => o !== m && this.at(o).hole === this.state.hole); if (this.state.format === 'scramble' && mate) m.state.round = { ...this.at(mate), wait: false }; }
  }
  /** Fills the empty places, once somebody is there to play with. */
  invite(): void {
    if (!this.rules.bots.length || this.brains.size) return;
    for (const seed of this.rules.bots) { const p = botPerson(seed); if (this.room.full) break; const m = this.room.addBot(p.name, p.outfit, p.handicap); this.brains.set(m, { skill: p.handicap, next: Date.now() + 5000 + Math.random() * 2500, plan: null, still: 0, hitAt: -1e9, hitTo: 0, trip: null, walk: null, held: 0, was: this.first, leaving: 0 }); }
    this.clock = setInterval(() => this.tick(), TICK);
  }
  /** Everything the next server needs to carry on with this game. */
  pack(): SavedFlight {
    const id = (m: Member) => m.state.id;
    return { state: this.state, inAir: this.inAir, honours: this.honours.map(id), slow: [...this.slow].map(id), tries: [...this.tries].map(([m, t]) => [id(m), t]), bots: [...this.brains].map(([m, b]) => [id(m), { skill: b.skill, was: b.was, hitAt: b.hitAt, hitTo: b.hitTo }]) };
  }
  unpack(s: SavedFlight): void {
    const who = (id: string) => this.room.members.get(id), all = (ids: string[]) => ids.flatMap((id) => who(id) ?? []), now = Date.now();
    this.state = s.state; this.last = JSON.stringify(s.state); this.honours = all(s.honours); this.slow = new Set(all(s.slow)); for (const [id, t] of s.tries) { const m = who(id); if (m) this.tries.set(m, t); }
    // The computer golfers think again about whatever they were doing, once the people have had time to come back.
    for (const [id, b] of s.bots) { const m = who(id); if (!m) continue; m.state.ball = null; m.state.cart.v = m.state.cart.steer = 0; this.brains.set(m, { ...b, next: now + 4000, plan: null, still: now + 2500, trip: null, walk: null, held: 0, leaving: 0 }); }
    if (this.brains.size) this.clock = setInterval(() => this.tick(), TICK);
    this.inAir = s.inAir; if (this.state.together) this.landing = setTimeout(() => { this.landing = null; this.settle(); }, Math.max(2500, s.inAir - now));
  }
  gone(m: Member): void { this.honours = this.honours.filter((o) => o !== m); this.tries.delete(m); this.slow.delete(m); if (this.state.sides) delete this.state.sides[m.state.id]; this.settle(); }
  close(): void { if (this.clock) clearInterval(this.clock); if (this.landing) clearTimeout(this.landing); if (this.patience) clearTimeout(this.patience); this.brains.clear(); }

  mayPlay(m: Member): string | null { return this.slow.has(m) && !this.at(m).wait && this.at(m).hole <= this.state.hole && !this.state.moving ? null : mustWait(this.state, m.state.id, m.state.round, (id) => this.room.members.get(id)?.state.name ?? 'someone else'); }

  /** A ball has been hit. Returns the round the player now has. */
  hit(m: Member, before: Round, next: { round: Round; outcome: Outcome }, r: ShotResult): Round {
    this.slow.delete(m); const ms = (r.duration / FLIGHT_PACE) * 1000 + 700; let mine = next.round;
    if (this.state.format === 'scramble') { this.tries.set(m, { ...next, rest: { x: r.rest.x, z: r.rest.z }, surface: r.surface }); mine = { ...before, wait: true }; }
    if (this.state.together) { this.state.moving = this.state.order === 'turns'; this.inAir = Math.max(this.inAir, Date.now() + ms); if (this.landing) clearTimeout(this.landing); this.landing = setTimeout(() => { this.landing = null; this.settle(); }, this.inAir - Date.now()); }
    this.watch = { m, yaw: m.state.aim, until: Date.now() + Math.min(ms, 7000) };
    const b = this.brains.get(m); if (b) { const now = Date.now(); b.plan = null; b.next = now + ms + 900 + Math.random() * 1200; b.still = now + ADMIRE_MS; b.hitAt = now; b.was = before.hole; }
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
  private give(o: Member, r: Round): void { const was = this.at(o), moved = r.hole !== this.at(o).hole || r.done; o.state.round = { ...r, wait: false, lie: r.done || !moved ? { ...r.lie } : teeSpot(r.hole, o.state.bay) }; o.state.ball = null; this.room.tellRound(o); this.room.reward(o, was, []); }
  /** Somebody playing only with the computer need not watch every ball land. */
  skip(m: Member): void {
    if (this.here.some((o) => o !== m && !this.brains.has(o) && !this.at(o).done)) return; const now = Date.now(); this.inAir = 0; if (this.landing) clearTimeout(this.landing); this.landing = null;
    for (const b of this.brains.values()) { b.next = Math.min(b.next, now + 250); b.still = 0; } this.settle(); for (const [o, b] of this.brains) if (!this.at(o).done) this.jump(o, b);
  }
  /** Everyone back to the first tee. Refused while somebody is still out there. */
  again(): boolean {
    if (this.here.some((m) => !this.brains.has(m) && !this.at(m).done)) return false; this.tries.clear(); this.slow.clear(); this.state.won = CARDS.map(() => null); this.state.hole = this.first;
    for (const m of this.here) { m.state.round = newRound(m.state.bay, this.room.route); m.skipped = m.logged = m.lifted = m.paid = m.won = undefined; m.state.ball = null; this.room.tellRound(m); const b = this.brains.get(m); if (b) { b.plan = null; b.trip = b.walk = null; b.leaving = 0; b.was = this.first; b.next = Date.now() + 5000; if (m.state.gone) this.room.fade(m, false); } } this.settle(); for (const [m, b] of this.brains) this.jump(m, b); return true;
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
  /** The last shot anyone hit: what everybody nearby looks at. */ private watch: { m: Member; yaw: number; until: number } | null = null;
  private tick(): void { const now = Date.now(); for (const [m, b] of this.brains) this.think(m, b, now); }
  private get people() { return this.here.filter((o) => !this.brains.has(o)); }
  /** The hole the people they came with are on; they never run ahead of it. */
  private get lead() { const l = this.people.map((o) => (this.at(o).done ? 99 : this.at(o).hole)); return l.length ? { first: Math.min(...l), last: Math.max(...l) } : null; }

  private think(m: Member, b: Brain, now: number): void {
    const st = m.state, r = this.at(m), v = this.room.venue; if (st.gone || now < b.still) return;
    if (r.done && this.here.every((o) => this.at(o).done)) { this.goHome(m, b, now); return; }
    // Left behind by everyone they came with: catch up out of sight.
    const lead = this.state.together ? null : this.lead, late = !!lead && !r.done && r.hole < lead.first;
    const mine = !r.done && !r.wait && !(lead && r.hole > lead.last) && !this.mayPlay(m) && (late || (this.teed(m, now) && this.clear(m)));
    if (st.ball) { if (!mine) { b.plan = null; st.ball = null; // the turn went to somebody else: step back and let them play
        this.room.walk(m, st.x, st.z, st.yaw); return; } this.play(m, b, now, late); return; }
    const to = mine ? besideLie(r, (x, z) => canStand(v, x, z)) : this.waitingPlace(m, r, lead?.last), far = Math.hypot(to.x - st.x, to.z - st.z);
    if (late && far > 12) { this.jump(m, b); return; }
    // Somebody is waiting for this one to get there.
    if (mine && far > 3 && this.state.together && this.people.some((o) => this.mayPlay(o) !== null || this.at(o).done)) { b.held ||= now; if (now - b.held > LATE_MS && this.unseen(m, to)) { b.held = 0; this.jump(m, b); return; } } else b.held = 0;
    if (!this.reach(m, b, to, now, `${r.hole}|${r.strokes}|${mine ? 'up' : 'by'}|${r.done}`)) return;
    if (mine) this.play(m, b, now, late); else this.look(m, now);
  }
  /** On the tee they watch the others drive before they set off, unless somebody is in no hurry at all. */
  private teed(m: Member, now: number): boolean { const r = this.at(m); return r.strokes === 0 || !this.teeing(m, now); }
  private teeing(m: Member, now: number): boolean { const r = this.at(m), b = this.brains.get(m)!; return r.strokes > 0 && now - b.hitAt < 25_000 && this.here.some((o) => o !== m && !this.at(o).done && this.at(o).hole === r.hole && this.at(o).strokes === 0 && !this.at(o).wait && Math.hypot(o.state.x - m.state.x, o.state.z - m.state.z) < 40); }
  /** Two people never play from the same patch of grass at once. */
  private clear(m: Member): boolean {
    const r = this.at(m), l = r.lie; if (m.state.ball) return true; const called = this.state.turn === m.state.id; // the whole group is waiting for this one
    for (const o of this.here) { if (o === m) continue; const p = o.state.ball; if (p && !called && Math.hypot(p.x - l.x, p.z - l.z) < (greenSdf(l.x, -l.z) < 0 ? 5 : 9)) return false; const b = this.brains.get(o); if (b && Date.now() < b.still) return false; }
    // Those with the same idea go in the order they came.
    for (const o of this.brains.keys()) { if (o === m) break; const q = this.at(o); if (!q.done && !q.wait && q.hole === r.hole && !this.mayPlay(o) && Date.now() > this.brains.get(o)!.next - 6000 && Math.hypot(q.lie.x - l.x, q.lie.z - l.z) < 9 && Math.hypot(o.state.x - q.lie.x, o.state.z - q.lie.z) < 16) return false; }
    return true;
  }
  /** Where to stand while somebody else plays: behind the tee, a few steps back from their own ball, or beside the green once they have holed out. */
  private waitingPlace(m: Member, r: Round, last?: number): Stand {
    const v = this.room.venue, k = [...this.brains.keys()].indexOf(m), now = Date.now(), ahead = r.done || (this.state.together ? r.hole > this.state.hole : last !== undefined && r.hole > last), teeing = r.strokes === 0 || this.teeing(m, now);
    const seek = (x: number, z: number, a: number, dists: number[], turns: number[]): Stand => { for (const d of dists) for (const t of turns) { const px = x + Math.sin(a + t) * d, pz = z - Math.cos(a + t) * d; if (canStand(v, px, pz) && v.bunkerSdf(px, -pz) > 0.3 && this.apart(m, px, pz)) return { x: px, z: pz, yaw: a / DEG }; } return { x: m.state.x, z: m.state.z, yaw: a / DEG }; };
    if (ahead) { const p = PINS[r.done ? r.hole : r.hole - 1], a = Math.atan2(p.x - teeSpot(p.distance - 1, 2).x, teeSpot(p.distance - 1, 2).z + p.d); for (let d = 6; d < 24; d += 1.5) { const s = seek(p.x, -p.d, a, [d], [2 + k * 0.42, -2 - k * 0.42]); if (greenSdf(s.x, -s.z) > 0.8 && Math.hypot(s.x - p.x, s.z + p.d) < d + 0.5) return s; } }
    if (teeing) { const t = teeSpot(r.hole, 2), a = lineOfPlay(r.hole, t.x, t.z) * DEG, side = [-2.6, 2.6, 0.2][k % 3]; return seek(t.x + Math.cos(a) * side, t.z + Math.sin(a) * side, a, [7.6, 6.4, 9, 11], [Math.PI, Math.PI - 0.3, Math.PI + 0.3, Math.PI - 0.7, Math.PI + 0.7]); }
    const a = lineOfPlay(r.hole, r.lie.x, r.lie.z) * DEG; return seek(r.lie.x, r.lie.z, a, greenSdf(r.lie.x, -r.lie.z) < 0 ? [2.8, 3.6] : [4, 5.2], [Math.PI - 0.6, Math.PI + 0.6, Math.PI, 2, -2, 1.4, -1.4]);
  }
  /** Not on top of someone else, nor in a parked cart. */
  private apart(m: Member, x: number, z: number): boolean { return this.all.every((o) => (o === m || o.state.seat || Math.hypot(o.state.x - x, o.state.z - z) > 0.9) && clearance(cartBox(o.state.cart), x, z).gap > 0.35); }
  /** Turns to whoever is playing, or follows the ball. */
  private look(m: Member, now: number): void {
    const st = m.state, w = this.watch; let yaw: number | null = null, reach = 70;
    if (w && w.m !== m && now < w.until && Math.hypot(w.m.state.x - st.x, w.m.state.z - st.z) < 60) yaw = w.yaw;
    else { const face = (o: Member) => (Math.atan2(o.state.x - st.x, st.z - o.state.z)) / DEG, near = (o: Member) => Math.hypot(o.state.x - st.x, o.state.z - st.z); const on = this.here.find((o) => o !== m && o.state.id === this.state.turn && near(o) < reach); if (on) yaw = face(on); else for (const o of this.here) if (o !== m && o.state.ball && near(o) < reach) { reach = near(o); yaw = face(o); } }
    if (yaw === null) { const p = PINS[this.at(m).done ? this.at(m).hole : Math.min(this.at(m).hole, this.state.together ? this.state.hole : 99)]; yaw = Math.atan2(p.x - st.x, st.z + p.d) / DEG; }
    if (Math.abs(((yaw - st.yaw + 540) % 360) - 180) > 4) this.room.walk(m, st.x, st.z, yaw);
  }
  private play(m: Member, b: Brain, now: number, quick: boolean): void {
    const st = m.state, r = this.at(m); if (quick) b.next = Math.min(b.next, now + 400); if (now < b.next) { if (!st.ball) this.look(m, now); return; }
    if (this.mayPlay(m)) return;
    if (canConcede(r)) { b.was = r.hole; b.next = now + 1500; this.room.round(m, 'concede'); return; }
    if (r.strokes >= CARDS[r.hole].par * 2 + 1) { b.was = r.hole; b.next = now + 1500; this.room.round(m, 'pickup'); return; }
    if (!b.plan) {
      const at = besideLie(r, () => true); b.plan = planShot(r.hole, r.lie, b.skill, this.room.windNow()); st.ball = { ...r.lie }; this.room.walk(m, st.x, st.z, at.yaw); this.room.update(m, b.plan.club, b.plan.aim, undefined); b.next = now + (quick ? 400 : (b.plan.club === 'PT' ? 2600 : 2200) + Math.random() * 1600); return;
    }
    const p = b.plan; b.plan = null; b.next = now + 1500; this.room.shot(m, m.lastClientShot + 1, p.club, p.aim, p.swing, this.room.second);
  }

  // ---------------------------------------------------------------- getting about
  /** One more step of the way to `to`, on foot or by cart. True once they are there. */
  private reach(m: Member, b: Brain, to: Stand, now: number, why: string): boolean {
    const st = m.state, v = this.room.venue, c = st.cart, far = Math.hypot(to.x - st.x, to.z - st.z);
    if (st.seat) {
      if (!b.trip || b.trip.key !== why) { if (far < BY_CART * 0.6 || !this.setOff(m, b, to, why)) { b.trip = null; c.v = c.steer = 0; this.room.seat(m, null, true); } return false; }
      const pose = { ...c }, was = b.trip.by.steer(v, pose, TICK / 1000, this.carts(m)); this.room.roll(m, pose); if (was === 'going') return false;
      const end = b.trip.to; b.trip = null; if (was === 'stuck' && Math.hypot(end.x - pose.x, end.z - pose.z) > 20) this.jump(m, b); else this.room.seat(m, null, true); return false;
    }
    if (far < 0.35) { b.walk = null; return true; }
    if (far > BY_CART) {
      const near = Math.hypot(c.x - st.x, c.z - st.z); if (near < 2.2) { b.walk = null; if (this.setOff(m, b, to, why)) this.room.seat(m, st.id); else this.jump(m, b); return false; }
      // The cart is worth walking to if it is not further off than where they are going.
      if (Math.hypot(c.x - to.x, c.z - to.z) > 14 && near < far + 25) { const s = this.beside(c); this.step(m, b, s, now, `cart${why}`); return false; }
    }
    return this.step(m, b, to, now, why);
  }
  /** The driver's side of a parked cart. */
  private beside(c: CartPose): Stand { const v = this.room.venue; for (const s of [-1, 1]) for (const f of [0.1, 1.3, -1.3]) { const x = c.x + Math.cos(c.yaw) * 1.25 * s + Math.sin(c.yaw) * f, z = c.z + Math.sin(c.yaw) * 1.25 * s - Math.cos(c.yaw) * f; if (canStand(v, x, z)) return { x, z, yaw: c.yaw / DEG }; } return { x: c.x, z: c.z, yaw: c.yaw / DEG }; }
  private carts(m: Member): CartPose[] { return this.all.filter((o) => o !== m && !o.state.gone).map((o) => o.state.cart); }
  private parkFor(m: Member, to: Stand): CartPose { const r = this.at(m), home = r.done || Math.hypot(r.lie.x - to.x, r.lie.z - to.z) > 25 ? to : r.lie; return parkNear(this.room.venue, home, to.yaw * DEG, this.carts(m)) ?? m.state.cart; }
  private setOff(m: Member, b: Brain, to: Stand, key: string): boolean { const p = this.parkFor(m, to), c = m.state.cart, way = findWay(this.room.venue, c, p); if (!way) return false; b.trip = { by: new Chauffeur(way, 0.72 + ((m.state.bay * 7) % 5) * 0.04), to: p, key }; return true; }
  /** Walks a little way, round whatever is in between. */
  private step(m: Member, b: Brain, to: Stand, now: number, why: string): boolean {
    const st = m.state, v = this.room.venue, dx = to.x - st.x, dz = to.z - st.z, far = Math.hypot(dx, dz); if (far < 0.35) { b.walk = null; return true; }
    if (b.walk?.key !== why) b.walk = { key: why, since: now, stuck: 0, around: 0, side: 1 }; const k = b.walk, dt = TICK / 1000;
    if (now - k.since > 30_000 + far * 400) { b.walk = null; this.room.walk(m, to.x, to.z, to.yaw); return true; } // no way through on foot
    const turn = now < k.around ? 1.25 * k.side : 0, a = Math.atan2(dx, -dz) + turn, w = standing(st.x, st.z), pace = far > 14 ? 0.62 : Math.min(1, 0.35 + far * 0.6), run = far > 14, top = run ? RUN_SPEED : WALK_SPEED; w.vx = Math.sin(a) * pace * top; w.vz = -Math.cos(a) * pace * top;
    walk(v, w, { x: Math.sin(a) * pace, z: -Math.cos(a) * pace, run, jump: false }, dt);
    if (!turn && far < pace * top * dt) { w.x = to.x; w.z = to.z; }
    for (const o of this.all) { if (o === m) continue; if (!o.state.gone) { const e = clearance(cartBox(o.state.cart), w.x, w.z), p = BODY_RADIUS + 0.05 - e.gap; if (p > 0) { w.x += e.nx * p; w.z += e.nz * p; } } if (!o.state.seat) { const ox = w.x - o.state.x, oz = w.z - o.state.z, d = Math.hypot(ox, oz); if (d < 0.6 && d > 0.01) { w.x += (ox / d) * (0.6 - d); w.z += (oz / d) * (0.6 - d); } } }
    { const e = clearance(cartBox(st.cart), w.x, w.z), p = BODY_RADIUS + 0.05 - e.gap; if (p > 0) { w.x += e.nx * p; w.z += e.nz * p; } }
    if (!canStand(v, w.x, w.z)) { w.x = st.x; w.z = st.z; }
    const got = far - Math.hypot(to.x - w.x, to.z - w.z); if (!turn && got < 0.25 * pace * top * dt) { if ((k.stuck += dt) > 0.4) { k.stuck = 0; k.side = -k.side; k.around = now + 900 + Math.random() * 900; } } else if (!turn) k.stuck = 0;
    const mx = w.x - st.x, mz = w.z - st.z, there = Math.hypot(to.x - w.x, to.z - w.z) < 0.35; this.room.walk(m, w.x, w.z, there ? to.yaw : Math.hypot(mx, mz) > 0.02 ? Math.atan2(mx, -mz) / DEG : st.yaw); return there;
  }
  /** Straight to where they should be, cart and all: for when nobody wants to wait, or nobody is there to see. */
  private jump(m: Member, b: Brain): void {
    const r = this.at(m), v = this.room.venue, up = !r.wait && !r.done && !this.mayPlay(m) && r.strokes > 0 && this.clear(m), to = up ? besideLie(r, (x, z) => canStand(v, x, z)) : this.waitingPlace(m, r, this.state.together ? undefined : this.lead?.last); b.trip = b.walk = null; b.held = 0;
    const st = m.state; if (!st.seat && Math.hypot(to.x - st.x, to.z - st.z) < 9) return; const cart = Math.hypot(st.cart.x - to.x, st.cart.z - to.z) < BY_CART ? { ...st.cart, v: 0, steer: 0 } : this.parkFor(m, to); this.room.whisk(m, to, cart);
  }
  private unseen(m: Member, to: Stand): boolean { return this.people.every((o) => Math.hypot(o.state.x - m.state.x, o.state.z - m.state.z) > 25 || Math.hypot(o.state.x - to.x, o.state.z - to.z) > 60) || Date.now() - (this.brains.get(m)?.held ?? 0) > LATE_MS * 1.6; }
  /** Somebody was taken straight to their ball. Those still on the way there are brought along, unless another person is with them. */
  brought(by: Member): void { for (const [m, b] of this.brains) { const r = this.at(m); if (r.done || this.people.some((o) => o !== by && Math.hypot(o.state.x - m.state.x, o.state.z - m.state.z) < 60)) continue; if (Date.now() < b.still) continue; const to = this.waitingPlace(m, r, this.state.together ? undefined : this.lead?.last); if (Math.hypot(to.x - m.state.x, to.z - m.state.z) > BY_CART) this.jump(m, b); } }
  /** The round is over: a moment with the others, then into the cart and away. */
  private goHome(m: Member, b: Brain, now: number): void {
    const st = m.state, k = [...this.brains.keys()].indexOf(m), c = st.cart, v = this.room.venue; if (!b.leaving) { b.leaving = now + FAREWELL_MS + k * 1300; b.trip = b.walk = null; }
    if (now < b.leaving) { if (st.seat) this.room.seat(m, null, true); else this.look(m, now); return; }
    if (now > b.leaving + 60_000) { this.room.fade(m, true); return; }
    if (st.seat) {
      if (!b.trip) { this.room.fade(m, true); return; } const pose = { ...c }, was = b.trip.by.steer(v, pose, TICK / 1000, this.carts(m)); this.room.roll(m, pose);
      if (was !== 'going' || now - b.held > LEAVING_MS) this.room.fade(m, true); return;
    }
    if (Math.hypot(c.x - st.x, c.z - st.z) > 60) { this.room.fade(m, true); return; } // the cart is out of reach: they simply go
    if (Math.hypot(c.x - st.x, c.z - st.z) > 2.2) { this.step(m, b, this.beside(c), now, 'home'); return; }
    // Off along the nearest path, somewhere a good way from here.
    const away = PATHS.flatMap((l) => l.pts).filter((p) => { const d = Math.hypot(p.x - c.x, -p.d - c.z); return d > 90 && d < 130; }).sort((p, q) => Math.hypot(p.x - PINS[this.at(m).hole].x, p.d - PINS[this.at(m).hole].d) - Math.hypot(q.x - PINS[this.at(m).hole].x, q.d - PINS[this.at(m).hole].d)); let way = null; for (const p of away.filter((_, i) => i % 9 === k % 9).slice(-4).reverse()) if ((way = findWay(v, c, { x: p.x, z: -p.d }))) break;
    if (!way) { this.room.fade(m, true); return; } b.trip = { by: new Chauffeur(way, 0.9), to: { ...c }, key: 'home' }; b.held = now; this.room.seat(m, st.id);
  }
}
