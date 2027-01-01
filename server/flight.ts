/** Keeps a group in step: whose turn it is, matches and scrambles, and the computer golfers who make up the numbers. */
import { botPerson, planShot } from '../shared/bot';
import { CARDS, ROUTES, courseOf, pinOf, siteOn, greenSdf, lineOfPlay, teeSpot } from '../shared/course';
import { cartBox, parkNear, type CartPose } from '../shared/cart';
import { DEG } from '../shared/math';
import { Chauffeur, findWay, parkBeside, parkByTee, type Step } from '../shared/route';
import { clearance, post, type Solid } from '../shared/venue';
import { type GameState, type Rules, mustWait } from '../shared/game';
import { FLIGHT_PACE, type ShotResult } from '../shared/physics';
import type { Emote } from '../shared/protocol';
import { besideLie, canConcede, newRound, type Outcome, type Round, rejoined } from '../shared/round';
import { BODY_RADIUS, RUN_SPEED, WALK_SPEED, canStand, standing, walk } from '../shared/walk';
import type { Member, Room } from './room';

const TICK = 100;
/** Further than this and they take the cart. */ const BY_CART = 30;
/** The least a golfer holds the finish before stepping away. They hold it until their ball is down. */ const ADMIRE_MS = 2300;
/** Someone this far off is not seen to appear or disappear. */ const UNSEEN = 170;
/** After a shot they step this far away from the ball, slowly and with their eyes on it. */ const STEP_AWAY = 1.15, SHUFFLE = 0.48;
/** After the last putt: a word with the others, then home. */ const FAREWELL_MS = 6500, LEAVING_MS = 9000;
/** With other people waiting, someone who has not hit for this long may be played round. */
const PATIENCE_MS = 75_000;
interface Try { round: Round; outcome: Outcome; rest: { x: number; z: number }; surface: string }
interface Stand { x: number; z: number; yaw: number }
interface Brain {
  skill: number; /** No shot is started before this. */ next: number; plan: ReturnType<typeof planShot> | null;
  /** Holding the finish until then. */ still: number; /** When they last hit, and the way it went. */ hitAt: number; hitTo: number;
  /** At the wheel, and where to. */ trip: { by: Chauffeur; to: CartPose; key: string; since: number } | null; /** Where the cart belongs for where they are going. */ spot: { key: string; at: CartPose } | null; /** Trouble getting the cart to where this is, and how often. */ jam: { key: string; n: number; since: number; far: number } | null; /** Going on foot until then, because the cart cannot get through. */ afoot: number; /** Where they are walking to, since when, and how it is going. */ walk: { key: string; since: number; stuck: number; around: number; side: number; way: Step[]; sought: number } | null;
  /** On the way home since. */ held: number; /** Watching their ball until it has come down, from here. */ landed: number; aside: { x: number; z: number } | null; /** The hole they last finished. */ was: number; leaving: number;
}

/** A game put away while the server changes over. */
export interface SavedFlight { state: GameState; inAir: number; honours: string[]; slow: string[]; tries: [string, Try][]; bots: [string, Pick<Brain, 'skill' | 'was' | 'hitAt' | 'hitTo'>][] }

export interface Before { rounds: [Member, Round][]; tries: Map<Member, Try> }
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
  private get paths() { return courseOf(siteOn(this.room.route)).PATHS; }
  private get first() { return ROUTES[this.room.route].first; }
  private at = (m: Member) => m.state.round!;
  /** Everybody hits as soon as they are ready, whoever's ball is still in the air. */ private get ready() { return this.state.order === 'ready' && !this.state.together; }

  /** `kept` is the card of somebody who had sat out. With `fresh` they would rather begin at the first tee. */
  arrived(m: Member, fresh = false, kept?: Round): void {
    if (!m.state.round) return; // only watching
    this.honours.push(m); const { bay } = m.state, route = this.room.route;
    if (this.state.sides) { const n = [0, 0]; for (const s of Object.values(this.state.sides)) n[s]++; this.state.sides[m.state.id] = n[0] <= n[1] ? 0 : 1; }
    // Someone who joins part way round starts on the hole the others are playing. Nobody has to: where everyone goes at their own pace they may start at the first.
    const out = this.here.filter((o) => o !== m && !this.at(o).done); if (!this.state.together && (fresh || !out.length)) { if (kept && !fresh) m.state.round = rejoined(kept, this.first, bay, route); return; }
    const hole = this.state.together ? this.state.hole : Math.min(...out.map((o) => this.at(o).hole)); if (hole <= this.first && !kept) return;
    m.state.round = rejoined(this.state.together && kept && kept.hole > hole ? undefined : kept, hole, bay, route);
    const mate = this.here.find((o) => o !== m && this.at(o).hole === this.state.hole); if (this.state.format === 'scramble' && mate) m.state.round = { ...this.at(mate), wait: false };
  }
  /** Fills the empty places, once somebody is there to play with. */
  invite(): void {
    if (!this.rules.bots.length || this.brains.size) return;
    for (const seed of this.rules.bots) { const p = botPerson(seed); if (this.room.full) break; const m = this.room.addBot(p.name, p.outfit, p.handicap, seed); this.brains.set(m, { skill: p.handicap, next: Date.now() + 5000 + Math.random() * 2500, plan: null, still: 0, hitAt: -1e9, hitTo: 0, trip: null, walk: null, spot: null, jam: null, afoot: 0, landed: 0, aside: null, held: 0, was: this.first, leaving: 0 }); }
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
    for (const [id, b] of s.bots) { const m = who(id); if (!m) continue; m.state.ball = null; m.state.cart.v = m.state.cart.steer = 0; this.brains.set(m, { ...b, next: now + 4000, plan: null, still: now + 2500, trip: null, walk: null, spot: null, jam: null, afoot: 0, landed: 0, aside: null, held: 0, leaving: 0 }); }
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
    const b = this.brains.get(m); if (b) { const now = Date.now(); b.plan = null; b.next = now + ms + 900 + Math.random() * 1200; b.still = now + Math.max(ADMIRE_MS, ms + 500); b.hitAt = now; b.was = before.hole; b.trip = b.walk = null; this.stepAway(m, b, r, now + ms + 300 + Math.random() * 900); }
    this.feel(m, before, next, r, ms); return mine;
  }
  /** Where they stand to watch the ball go: a couple of steps back from where it lay. After a putt they stay where they are. */
  private stepAway(m: Member, b: Brain, r: ShotResult, until: number): void {
    const st = m.state, from = st.ball, a = st.aim * DEG, side = st.hand === 'left' ? -1 : 1, v = this.room.venue; b.landed = until; b.aside = null; b.hitTo = Math.hypot(r.rest.x - st.x, r.rest.z - st.z) > 3 ? Math.atan2(r.rest.x - st.x, st.z - r.rest.z) / DEG : st.aim; if (!from) return;
    // Their feet are beside the ball, which is where everybody sees them.
    const x = from.x - Math.cos(a) * 0.85 * side, z = from.z - Math.sin(a) * 0.85 * side; if (!canStand(v, x, z)) return; st.x = x; st.z = z; b.aside = { x, z }; if (st.club === 'PT') return;
    for (const t of [-0.6, -0.2, -1.1, 0.3]) { const px = x - Math.cos(a) * side * STEP_AWAY * Math.cos(t) + Math.sin(a) * STEP_AWAY * Math.sin(t), pz = z - Math.sin(a) * side * STEP_AWAY * Math.cos(t) - Math.cos(a) * STEP_AWAY * Math.sin(t); if (canStand(v, px, pz) && this.apart(m, px, pz)) { b.aside = { x: px, z: pz }; return; } }
  }
  /** Backing off with their eyes on the ball, then standing until it is down. */
  private admire(m: Member, b: Brain): void {
    const st = m.state, to = b.aside ?? st, dx = to.x - st.x, dz = to.z - st.z, far = Math.hypot(dx, dz), go = Math.min(1, (SHUFFLE * TICK) / 1000 / (far || 1));
    if (far > 0.02 || Math.abs(((b.hitTo - st.yaw + 540) % 360) - 180) > 2) this.room.walk(m, st.x + dx * go, st.z + dz * go, b.hitTo);
  }
  /** Good shots are clapped, and disappointments felt. */
  private feel(m: Member, before: Round, next: { round: Round; outcome: Outcome }, r: ShotResult, ms: number): void {
    if (!this.brains.size) return; const under = next.outcome === 'holed' && before.strokes + 1 < CARDS[before.hole].par, near = r.surface === 'green' && before.strokes < 3 && r.total > 60 && Math.hypot(r.rest.x - pinOf(before.hole).x, -r.rest.z - pinOf(before.hole).d) < 6, wet = next.outcome === 'water' || next.outcome === 'out';
    const later = (o: Member, e: Emote, wait: number) => setTimeout(() => { if (this.room.members.has(o.state.id) && !o.state.ball) this.room.emote(o, e); }, wait);
    if (this.brains.has(m)) { if (under) later(m, 'cheer', ms); else if (wet && Math.random() < 0.35) later(m, Math.random() < 0.25 ? 'crash' : 'sad', ms); }
    if (under || near) for (const o of this.brains.keys()) if (o !== m && Math.random() < 0.55 && Math.hypot(o.state.x - m.state.x, o.state.z - m.state.z) < 45) later(o, 'clap', ms + Math.random() * 500);
  }

  /** A hole ended without a stroke: picked up, or a putt given. In a scramble that is the whole team's score. */
  ended(m: Member, pay = true): void {
    if (this.state.format === 'scramble') { this.tries.clear(); for (const o of this.here) if (o !== m) this.give(o, this.at(m), pay); }
    this.settle();
  }
  /** How things stand before a hole is picked up. In a scramble it is everybody's. */
  before(m: Member): Before { const team = this.state.format === 'scramble'; return { rounds: this.here.filter((o) => o === m || team).map((o) => [o, this.at(o)]), tries: new Map(this.tries) }; }
  /** Back to that. */
  takeBack(m: Member, was: Before): void {
    for (const [o, r] of was.rounds) if (o.state.round && this.room.members.has(o.state.id)) { o.state.round = r; if (o !== m) { o.state.ball = null; this.room.tellRound(o); } }
    if (this.state.format === 'scramble') this.tries = new Map(was.tries); if (this.state.together) this.state.won[this.at(m).hole] = null; this.settle();
  }
  /** Too late to take back a hole once somebody has played on from it in a game played together. */
  passed(hole: number, by: Round | null): boolean { return this.state.together && !!by && by.hole > hole; }
  private give(o: Member, r: Round, pay = true): void { const was = this.at(o), moved = r.hole !== this.at(o).hole || r.done; o.state.round = { ...r, wait: false, lie: r.done || !moved ? { ...r.lie } : teeSpot(r.hole, o.state.bay) }; o.state.ball = null; this.room.tellRound(o); if (pay) this.room.reward(o, was, []); }
  /** Somebody playing only with the computer need not watch every ball land. With `ahead` they ask for more: everybody straight to where they should be. */
  skip(m: Member, ahead = false): void {
    if (this.here.some((o) => o !== m && !this.brains.has(o) && !this.at(o).done)) return; const now = Date.now(); this.inAir = 0; if (this.landing) clearTimeout(this.landing); this.landing = null;
    if (!ahead) { this.settle(); return; }
    for (const b of this.brains.values()) { b.next = Math.min(b.next, now + 250); b.still = b.landed = 0; } this.settle(); for (const [o, b] of this.brains) if (!this.at(o).done) this.jump(o, b);
  }
  /** Everyone back to the first tee. Refused while somebody is still out there. */
  again(): boolean {
    if ((this.people.length ? this.people : this.here).some((m) => !this.at(m).done)) return false; this.tries.clear(); this.slow.clear(); this.state.won = CARDS.map(() => null); this.state.hole = this.first;
    for (const m of this.here) { m.state.round = newRound(m.state.bay, this.room.route); m.skipped = m.tricked = m.logged = m.lifted = m.paid = m.won = m.kept = undefined; m.state.ball = null; this.room.tellRound(m); const b = this.brains.get(m); if (b) { b.plan = null; b.trip = b.walk = b.spot = null; b.afoot = b.landed = 0; b.leaving = 0; b.was = this.first; b.next = Date.now() + 5000; if (m.state.gone) this.room.fade(m, false); } } this.settle(); for (const [m, b] of this.brains) this.jump(m, b); return true;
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
      const can = group.filter((m) => this.at(m).hole === s.hole && !this.at(m).wait), tee = this.honours.filter((m) => can.includes(m) && !this.at(m).strokes), pin = pinOf(s.hole), far = (m: Member) => Math.hypot(this.at(m).lie.x - pin.x, this.at(m).lie.z + pin.d);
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
    const worth = (t: Try) => { const pin = pinOf(t.round.hole), d = Math.hypot(t.rest.x - pin.x, t.rest.z + pin.d); return t.round.strokes * 60 + d + (t.surface === 'green' ? 0 : t.surface === 'fairway' ? 8 : t.surface === 'jungle' ? 40 : 18); };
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
  /** Nobody but the computer golfers is playing. */ get show() { return this.brains.size > 0 && !this.people.length; }
  /** The hole the people they came with are on; they never run ahead of it. With nobody but themselves they keep together. */
  private get lead() { const alone = this.show, l = (alone ? this.here.filter((o) => !this.at(o).done) : this.people).map((o) => (this.at(o).done ? 99 : this.at(o).hole)); if (alone && l.length) { const n = Math.min(...l); return { first: n, last: n }; } return l.length ? { first: Math.min(...l), last: Math.max(...l) } : null; }

  private think(m: Member, b: Brain, now: number): void {
    const st = m.state, r = this.at(m), v = this.room.venue; if (st.gone || now < b.still) return; if (now < b.landed && !st.ball && !st.seat) { this.admire(m, b); return; }
    if (r.done && this.here.every((o) => this.at(o).done)) { this.goHome(m, b, now); return; }
    // Left behind by everyone they came with: no dawdling. Once everybody else has finished they may catch up, if nobody can see it.
    const lead = this.state.together ? null : this.lead, late = !!lead && !r.done && r.hole < lead.first;
    const mine = !r.done && !r.wait && !(lead && r.hole > lead.last) && !this.mayPlay(m) && (late || (this.teed(m, now) && this.clear(m)));
    if (st.ball) { if (!mine) { b.plan = null; st.ball = null; // the turn went to somebody else: step back and let them play
        this.room.walk(m, st.x, st.z, st.yaw); return; } this.play(m, b, now, late); return; }
    const to = mine ? besideLie(r, (x, z) => canStand(v, x, z) && this.apart(m, x, z)) : this.waitingPlace(m, r, lead?.last), far = Math.hypot(to.x - st.x, to.z - st.z);
    if (late && far > 12 && lead!.first === 99 && this.unseen(m, to)) { this.jump(m, b); return; }
    // Near enough will do when somebody is standing on the very spot.
    const near = mine && !st.seat && b.walk !== null && now - b.walk.since > 4000 && Math.hypot(r.lie.x - st.x, r.lie.z - st.z) < 3.2;
    if (!near && !this.reach(m, b, to, now, `${r.hole}|${r.strokes}|${mine ? 'up' : 'by'}|${r.done}`)) return;
    if (mine) this.play(m, b, now, late); else this.look(m, now);
  }
  /** On the tee they watch the others drive before they set off, unless somebody is in no hurry at all. */
  private teed(m: Member, now: number): boolean { const r = this.at(m); return r.strokes === 0 || !this.teeing(m, now); }
  private teeing(m: Member, now: number): boolean { const r = this.at(m), b = this.brains.get(m)!; return r.strokes > 0 && now - b.hitAt < 25_000 && this.here.some((o) => o !== m && !this.at(o).done && this.at(o).hole === r.hole && this.at(o).strokes === 0 && !this.at(o).wait && Math.hypot(o.state.x - m.state.x, o.state.z - m.state.z) < 40); }
  /** Two people never play from the same patch of grass at once. */
  private clear(m: Member): boolean {
    const r = this.at(m), l = r.lie; if (m.state.ball) return true; const called = this.state.turn === m.state.id; // the whole group is waiting for this one
    for (const o of this.here) { if (o === m) continue; const p = o.state.ball; if (p && !called && Math.hypot(p.x - l.x, p.z - l.z) < (greenSdf(l.x, -l.z) < 0 ? 5 : 9)) return false; const b = this.brains.get(o); if (b && Date.now() < b.still && !(this.ready && Date.now() > b.hitAt + 900 && Math.hypot(o.state.x - l.x, o.state.z - l.z) > 0.95)) return false; }
    if (this.ready && this.ahead(m, l)) return false;
    // Those with the same idea go in the order they came, or with Ready golf whoever is there first.
    const near = (o: Member) => Math.round(Math.hypot(o.state.x - this.at(o).lie.x, o.state.z - this.at(o).lie.z) / 1.5), mine = near(m); let before = true;
    for (const o of this.brains.keys()) { if (o === m) { if (!this.ready) break; before = false; continue; } if (this.ready && ((before ? near(o) > mine : near(o) >= mine) || !this.teed(o, Date.now()))) continue; /* nor for one who has to tee off again and waits for the rest */ const q = this.at(o); if (!q.done && !q.wait && q.hole === r.hole && !this.mayPlay(o) && Date.now() > this.brains.get(o)!.next - 6000 && Math.hypot(q.lie.x - l.x, q.lie.z - l.z) < 9 && Math.hypot(o.state.x - q.lie.x, o.state.z - q.lie.z) < 16) return false; }
    return true;
  }
  /** Somebody walking about just where this shot would go. Nobody waits for that for ever. */
  private ahead(m: Member, l: { x: number; z: number }): boolean {
    const b = this.brains.get(m)!, a = lineOfPlay(this.at(m).hole, l.x, l.z) * DEG, s = Math.sin(a), c = -Math.cos(a), pin = pinOf(this.at(m).hole), far = Math.min(150, Math.hypot(pin.x - l.x, pin.d + l.z) - 8), now = Date.now();
    const inTheWay = this.here.some((o) => { if (o === m || o.state.gone) return false; const x = o.state.x - l.x, z = o.state.z - l.z, along = x * s + z * c; return along > 3 && along < far && Math.abs(x * c - z * s) < 2.5 + along * 0.05; });
    if (!inTheWay) { b.held = 0; return false; } if (!b.held) b.held = now; return now - b.held < 14_000;
  }
  /** Where to stand while somebody else plays: behind the tee, a few steps back from their own ball, or beside the green once they have holed out. */
  private waitingPlace(m: Member, r: Round, last?: number): Stand {
    const v = this.room.venue, k = [...this.brains.keys()].indexOf(m), now = Date.now(), ahead = r.done || (this.state.together ? r.hole > this.state.hole : last !== undefined && r.hole > last), teeing = r.strokes === 0 || this.teeing(m, now);
    const seek = (x: number, z: number, a: number, dists: number[], turns: number[]): Stand => { for (const d of dists) for (const t of turns) { const px = x + Math.sin(a + t) * d, pz = z - Math.cos(a + t) * d; if (canStand(v, px, pz) && v.bunkerSdf(px, -pz) > 0.3 && this.apart(m, px, pz)) return { x: px, z: pz, yaw: a / DEG }; } return { x: m.state.x, z: m.state.z, yaw: a / DEG }; };
    if (ahead) { const p = pinOf(r.done ? r.hole : r.hole - 1), t = teeSpot(r.done ? r.hole : r.hole - 1, 2), a = Math.atan2(p.x - t.x, t.z + p.d); for (let d = 6; d < 24; d += 1.5) { const s = seek(p.x, -p.d, a, [d], [2 + k * 0.42, -2 - k * 0.42]); if (greenSdf(s.x, -s.z) > 0.8 && Math.hypot(s.x - p.x, s.z + p.d) < d + 0.5) return s; } }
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
    if (yaw === null) { const p = pinOf(this.at(m).done ? this.at(m).hole : Math.min(this.at(m).hole, this.state.together ? this.state.hole : 99)); yaw = Math.atan2(p.x - st.x, st.z + p.d) / DEG; }
    if (Math.abs(((yaw - st.yaw + 540) % 360) - 180) > 4) this.room.walk(m, st.x, st.z, yaw);
  }
  private play(m: Member, b: Brain, now: number, quick: boolean): void {
    const st = m.state, r = this.at(m); if (quick) b.next = Math.min(b.next, now + 400); if (now < b.next) { if (!st.ball) this.look(m, now); return; }
    if (this.mayPlay(m)) return;
    if (canConcede(r)) { b.was = r.hole; b.next = now + 1500; this.room.round(m, 'concede'); return; }
    if (r.strokes >= CARDS[r.hole].par * 2 + 1) { b.was = r.hole; b.next = now + 1500; this.room.round(m, 'pickup'); return; }
    if (!b.plan) {
      const at = besideLie(r, () => true); b.plan = planShot(r.hole, r.lie, b.skill, this.room.windNow(r.hole)); st.ball = { ...r.lie }; this.room.walk(m, st.x, st.z, at.yaw); this.room.update(m, b.plan.club, b.plan.aim, undefined); b.next = now + (quick ? 400 : (b.plan.club === 'PT' ? 2600 : 2200) + Math.random() * 1600); return;
    }
    const p = b.plan; b.plan = null; b.next = now + 1500; this.room.shot(m, m.lastClientShot + 1, p.club, p.aim, p.swing, this.room.second);
  }

  // ---------------------------------------------------------------- getting about
  /** One more step of the way to `to`, on foot or by cart. True once they are there. */
  private reach(m: Member, b: Brain, to: Stand, now: number, why: string): boolean {
    const st = m.state, v = this.room.venue, c = st.cart, far = Math.hypot(to.x - st.x, to.z - st.z);
    if (st.seat) {
      if (!b.trip || b.trip.key !== why) { if (this.parkedFor(m, b, to, why) || !this.setOff(m, b, to, why)) { b.trip = null; c.v = c.steer = 0; if (!this.parkedFor(m, b, to, why)) b.afoot = now + 25_000 + far * 400; this.room.seat(m, null, true); } return false; }
      const pose = { ...c }, was = b.trip.by.steer(v, pose, TICK / 1000, this.carts(m), this.walkers(m)); this.room.roll(m, pose); const close = this.parkedFor(m, b, to, why); 
      if (was === 'going' && !(close && now - b.trip.since > 15_000 && Math.hypot(pose.x - this.at(m).lie.x, pose.z - this.at(m).lie.z) > 2.6)) return false; // near enough beats shuffling to and fro
      if (b.jam?.key !== why) b.jam = { key: why, n: 0, since: now, far }; if (was === 'taken' || was === 'stuck') b.jam.n++;
      if (b.jam.n > (far < 45 ? 2 : 4) || (now - b.jam.since > 30_000 + b.jam.far * 300 && !this.parkedFor(m, b, to, why))) { b.trip = null; b.afoot = now + 25_000 + far * 400; this.room.seat(m, null, true); return false; } // enough of this: the rest on foot
      // Someone is where they meant to stop: find another place. No way round at all: look for another way, and failing that, walk.
      if (was === 'taken') { const no = b.trip.to; b.trip = b.spot = null; const p = this.spotFor(m, b, to, why); if (close || Math.hypot(p.x - no.x, p.z - no.z) < 1 || !this.setOff(m, b, to, why)) { b.afoot = now + 25_000 + far * 400; this.room.seat(m, null, true); } return false; }
      b.trip = null; if (was === 'stuck' && !this.parkedFor(m, b, to, why)) { if (this.setOff(m, b, to, why, true)) return false; b.afoot = now + 25_000 + far * 400; } this.room.seat(m, null, true); return false;
    }
    if (far < 0.35) { b.walk = null; return true; }
    // Whoever has set out on foot stays on foot: the way round may lead further off for a while, and turning back for the cart then would go on for ever.
    if (far > BY_CART && now > b.afoot && b.walk?.key !== why && !this.parkedFor(m, b, to, why)) {
      const near = Math.hypot(c.x - st.x, c.z - st.z); if (near < 2.2) { b.walk = null; if (this.setOff(m, b, to, why)) this.room.seat(m, st.id); else b.afoot = now + 25_000 + far * 400; return false; }
      // The cart is worth walking to if it is not further off than where they are going.
      if (Math.hypot(c.x - to.x, c.z - to.z) > 14 && near < far + 25) { const s = this.beside(c); this.step(m, b, s, now, `cart${why}`); return false; }
    }
    return this.step(m, b, to, now, why);
  }
  /** The driver's side of a parked cart. */
  private beside(c: CartPose): Stand { const v = this.room.venue; for (const s of [-1, 1]) for (const f of [0.1, 1.3, -1.3]) { const x = c.x + Math.cos(c.yaw) * 1.25 * s + Math.sin(c.yaw) * f, z = c.z + Math.sin(c.yaw) * 1.25 * s - Math.cos(c.yaw) * f; if (canStand(v, x, z)) return { x, z, yaw: c.yaw / DEG }; } return { x: c.x, z: c.z, yaw: c.yaw / DEG }; }
  private carts(m: Member): CartPose[] { return this.all.filter((o) => o !== m && !o.state.gone).map((o) => o.state.cart); }
  /** People on foot, as far as a driver is concerned. */
  private walkers(m: Member): Step[] { return this.all.filter((o) => o !== m && !o.state.seat && !o.state.gone && o.state.connected).map((o) => o.state); }
  /** Where the cart goes: beside the path for a tee or a green, near the ball anywhere else. Never where somebody else is already heading. */
  private parkFor(m: Member, to: Stand): CartPose {
    const v = this.room.venue, r = this.at(m), home = r.done || Math.hypot(r.lie.x - to.x, r.lie.z - to.z) > 25 ? to : r.lie, others = [...this.carts(m), ...this.walkers(m).map((o) => ({ ...o, yaw: 0, v: 0, steer: 0 })), ...[...this.brains].flatMap(([o, b]) => (o !== m && b.trip ? [b.trip.to] : []))];
    const green = greenSdf(home.x, -home.z) < 14, tee = home === r.lie && r.strokes === 0, proper = green ? parkBeside(v, this.paths, home, others, { aim: to.yaw * DEG, clear: 5, reach: 52 }) : tee ? parkByTee(v, this.paths, home, to.yaw * DEG, others) : null;
    return proper ?? parkNear(v, home, to.yaw * DEG, others) ?? m.state.cart;
  }
  private spotFor(m: Member, b: Brain, to: Stand, why: string): CartPose { if (b.spot?.key !== why) b.spot = { key: why, at: this.parkFor(m, to) }; return b.spot.at; }
  /** The cart is as near as it should go: the rest is on foot. */
  private parkedFor(m: Member, b: Brain, to: Stand, why: string): boolean { const c = m.state.cart, p = this.spotFor(m, b, to, why); return Math.hypot(c.x - p.x, c.z - p.z) < 7 || Math.hypot(c.x - to.x, c.z - to.z) < Math.min(BY_CART * 0.6, Math.hypot(p.x - to.x, p.z - to.z) - 4) || (greenSdf(to.x, -to.z) < 14 && Math.hypot(c.x - to.x, c.z - to.z) < Math.hypot(p.x - to.x, p.z - to.z) + 8); }
  private setOff(m: Member, b: Brain, to: Stand, key: string, round = false): boolean {
    const p = this.spotFor(m, b, to, key), c = m.state.cart, things: Solid[] = [post(this.at(m).lie.x, this.at(m).lie.z, 0.6, 1), ...(round ? [...this.carts(m).map(cartBox), ...this.walkers(m).map((o) => post(o.x, o.z, 0.3, 1.8))] : [])], way = findWay(this.room.venue, c, p, { avoid: things }); if (!way) return false;
    b.trip = { by: new Chauffeur(way, 0.72 + ((m.state.bay * 7) % 5) * 0.04), to: p, key, since: Date.now() }; return true;
  }
  /** Walks a little way, round whatever is in between. */
  private step(m: Member, b: Brain, to: Stand, now: number, why: string): boolean {
    const st = m.state, v = this.room.venue, far = Math.hypot(to.x - st.x, to.z - st.z); if (far < 0.35) { b.walk = null; return true; }
    if (b.walk?.key !== why) b.walk = { key: why, since: now, stuck: 0, around: 0, side: 1, way: [], sought: 0 }; const k = b.walk, dt = TICK / 1000;
    // Something in between: think of a way round it. Only somebody hopelessly boxed in is ever simply put there.
    if (now - k.since > 90_000 + far * 500) { b.walk = null; this.room.walk(m, to.x, to.z, to.yaw); return true; }
    if ((k.stuck > 0.4 || (far > 45 && !k.sought)) && now - k.sought > 2500) { k.sought = now; k.stuck = 0; k.around = 0; const avoid = this.all.filter((o) => !o.state.gone).map((o) => cartBox(o.state.cart)), go = { foot: true, most: 14_000, avoid }; k.way = findWay(v, st, to, { ...go, cell: far > 45 ? 2 : 1, room: 0.45 }) ?? (far < 60 ? findWay(v, st, to, { ...go, cell: 0.5, room: 0.3 }) : null) ?? []; }
    while (k.way.length > 1 && Math.hypot(k.way[0].x - st.x, k.way[0].z - st.z) < 1.1) k.way.shift(); const next = k.way.length > 1 ? k.way[0] : to, left = Math.hypot(next.x - st.x, next.z - st.z);
    const turn = now < k.around ? 1.25 * k.side : 0, a = Math.atan2(next.x - st.x, st.z - next.z) + turn, w = standing(st.x, st.z), pace = far > 14 ? 0.62 : Math.min(1, 0.35 + far * 0.6), run = far > 14, top = run ? RUN_SPEED : WALK_SPEED; w.vx = Math.sin(a) * pace * top; w.vz = -Math.cos(a) * pace * top;
    walk(v, w, { x: Math.sin(a) * pace, z: -Math.cos(a) * pace, run, jump: false }, dt);
    if (!turn && far < pace * top * dt) { w.x = to.x; w.z = to.z; }
    for (const o of this.all) { if (o === m) continue; if (!o.state.gone) { const e = clearance(cartBox(o.state.cart), w.x, w.z), p = BODY_RADIUS + 0.05 - e.gap; if (p > 0) { w.x += e.nx * p; w.z += e.nz * p; } } if (!o.state.seat) { const ox = w.x - o.state.x, oz = w.z - o.state.z, d = Math.hypot(ox, oz); if (d < 0.6 && d > 0.01) { w.x += (ox / d) * (0.6 - d); w.z += (oz / d) * (0.6 - d); } } }
    { const e = clearance(cartBox(st.cart), w.x, w.z), p = BODY_RADIUS + 0.05 - e.gap; if (p > 0) { w.x += e.nx * p; w.z += e.nz * p; } }
    if (!canStand(v, w.x, w.z)) { w.x = st.x; w.z = st.z; }
    const got = left - Math.hypot(next.x - w.x, next.z - w.z); if (!turn && got < 0.25 * pace * top * dt) { if ((k.stuck += dt) > 0.4) { if (now - k.sought < 2500) { k.stuck = 0; k.side = -k.side; k.around = now + 700 + Math.random() * 700; } } } else if (!turn) k.stuck = 0;
    const mx = w.x - st.x, mz = w.z - st.z, there = Math.hypot(to.x - w.x, to.z - w.z) < 0.35; this.room.walk(m, w.x, w.z, there ? to.yaw : Math.hypot(mx, mz) > 0.02 ? Math.atan2(mx, -mz) / DEG : st.yaw); return there;
  }
  /** Straight to where they should be, cart and all: only when somebody asks for that, or nobody is there to see. */
  private jump(m: Member, b: Brain): void {
    const r = this.at(m), v = this.room.venue, up = !r.wait && !r.done && !this.mayPlay(m) && r.strokes > 0 && this.clear(m), to = up ? besideLie(r, (x, z) => canStand(v, x, z)) : this.waitingPlace(m, r, this.state.together ? undefined : this.lead?.last); b.trip = b.walk = b.spot = null; b.held = 0; b.landed = 0;
    const st = m.state; if (!st.seat && Math.hypot(to.x - st.x, to.z - st.z) < 9) return; const cart = Math.hypot(st.cart.x - to.x, st.cart.z - to.z) < BY_CART ? { ...st.cart, v: 0, steer: 0 } : this.parkFor(m, to); this.room.whisk(m, to, cart);
  }
  private unseen(m: Member, to: Stand): boolean { return this.all.filter((o) => o.state.connected && !this.brains.has(o)).every((o) => Math.hypot(o.state.x - m.state.x, o.state.z - m.state.z) > UNSEEN && Math.hypot(o.state.x - to.x, o.state.z - to.z) > UNSEEN); }
  /** The round is over: a moment with the others, then into the cart and away. */
  private goHome(m: Member, b: Brain, now: number): void {
    const st = m.state, k = [...this.brains.keys()].indexOf(m), c = st.cart, v = this.room.venue; if (!b.leaving) { b.leaving = now + FAREWELL_MS + k * 1300; b.trip = b.walk = null; }
    if (now < b.leaving) { if (st.seat) this.room.seat(m, null, true); else this.look(m, now); return; }
    if (now > b.leaving + 60_000) { this.room.fade(m, true); return; }
    if (st.seat) {
      if (!b.trip) { this.room.fade(m, true); return; } const pose = { ...c }, was = b.trip.by.steer(v, pose, TICK / 1000, this.carts(m), this.walkers(m)); this.room.roll(m, pose);
      if (was !== 'going' || now - b.held > LEAVING_MS) this.room.fade(m, true); return;
    }
    if (Math.hypot(c.x - st.x, c.z - st.z) > 60) { this.room.fade(m, true); return; } // the cart is out of reach: they simply go
    if (Math.hypot(c.x - st.x, c.z - st.z) > 2.2) { this.step(m, b, this.beside(c), now, 'home'); return; }
    // Off along the nearest path, somewhere a good way from here.
    const away = this.paths.flatMap((l) => l.pts).filter((p) => { const d = Math.hypot(p.x - c.x, -p.d - c.z); return d > 90 && d < 130; }).sort((p, q) => Math.hypot(p.x - pinOf(this.at(m).hole).x, p.d - pinOf(this.at(m).hole).d) - Math.hypot(q.x - pinOf(this.at(m).hole).x, q.d - pinOf(this.at(m).hole).d)); let way = null; for (const p of away.filter((_, i) => i % 9 === k % 9).slice(-4).reverse()) if ((way = findWay(v, c, { x: p.x, z: -p.d }))) break;
    if (!way) { this.room.fade(m, true); return; } b.trip = { by: new Chauffeur(way, 0.9), to: { ...c }, key: 'home', since: now }; b.held = now; this.room.seat(m, st.id);
  }
}
