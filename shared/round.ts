/** Keeping score over nine holes or eighteen. The server decides; the browser runs the same code to show it without waiting. */
import { CARDS, GIMME, pinOf, ROUTES, type Route, cardOf, edgeOf, fairwaySdf, greenSdf, fairLie, lineOfPlay, teeSpot, upTop } from './course';
import type { ShotResult } from './physics';
import type { Spot } from './protocol';

export interface Round {
  hole: number; strokes: number;
  /** Where the next shot is played from. */ lie: Spot;
  /** One place for each of the eighteen; those not on this route stay empty. */ scores: (number | null)[]; done: boolean;
  route: Route;
  /** What there is to look back on. Rounds begun before this was kept have none. */ tally?: Tally;
  /** Scramble: has hit, and is waiting for the rest of the team. */ wait?: boolean;
}
/** The figures of a round, over the holes finished. `on` and `putts` are about the hole being played. */
export interface Tally { holes: number; /** Hit, and out of how many. */ fairways: [number, number]; /** On the green with two putts left for par. */ greens: number; putts: number; /** Putts that dropped. */ made: number; /** Metres. */ drive: number; longest: number; penalties: number; on: boolean; now: number }
const BLANK: Tally = { holes: 0, fairways: [0, 0], greens: 0, putts: 0, made: 0, drive: 0, longest: 0, penalties: 0, on: false, now: 0 };
export type Outcome = 'play' | 'holed' | 'water' | 'out';
export const newRound = (slot: number, route: Route = 'front'): Round => { const hole = ROUTES[route].first; return { hole, strokes: 0, lie: teeSpot(hole, slot), scores: CARDS.map(() => null), done: false, route, tally: { ...BLANK, fairways: [0, 0] } }; };
const finish = (r: Round, slot: number, score: number): Round => {
  const scores = [...r.scores]; scores[r.hole] = score;
  const done = r.hole === ROUTES[r.route].last, hole = done ? r.hole : r.hole + 1;
  const t = r.tally; return { hole, strokes: 0, lie: done ? r.lie : teeSpot(hole, slot), scores, done, route: r.route, ...(t ? { tally: { ...t, holes: t.holes + 1, greens: t.greens + (t.on ? 1 : 0), putts: t.putts + t.now, on: false, now: 0 } } : {}) };
};
const onGreen = (x: number, z: number) => greenSdf(x, -z) < 0;
/** One more shot in the figures. */
function noted(t: Tally, r: Round, s: ShotResult): Tally {
  const par = CARDS[r.hole].par, putt = onGreen(r.lie.x, r.lie.z), wet = s.surface === 'water', lost = wet || (!s.holed && (edgeOf(s.rest.x, -s.rest.z) > 0 || !!upTop(r.hole, s.rest.x, s.rest.z))), there = s.holed || (!lost && onGreen(s.rest.x, s.rest.z)), first = r.strokes === 0;
  const straight = first && par > 3 && !lost && (there || fairwaySdf(s.rest.x, -s.rest.z) < 0);
  return { ...t, fairways: first && par > 3 ? [t.fairways[0] + (straight ? 1 : 0), t.fairways[1] + 1] : t.fairways, drive: first && par > 3 && !lost ? Math.max(t.drive, s.total) : t.drive, on: t.on || (there && r.strokes + 1 <= par - 2), now: t.now + (putt ? 1 : 0), made: t.made + (putt && s.holed ? 1 : 0), longest: putt && s.holed ? Math.max(t.longest, s.total) : t.longest, penalties: t.penalties + (lost ? 1 : 0) };
}
/** Counts a shot and says where the next one is from. */
export function afterShot(was: Round, slot: number, s: ShotResult): { round: Round; outcome: Outcome } {
  const r = was.tally ? { ...was, tally: noted(was.tally, was, s) } : was, strokes = r.strokes + 1;
  if (s.holed) return { round: finish(r, slot, strokes), outcome: 'holed' };
  // Water: one stroke, and drop where it was last over dry land, no nearer the hole.
  if (s.surface === 'water') return { round: { ...r, strokes: strokes + 1, lie: edgeOf(s.dry.x, -s.dry.z) < 0 ? fairLie(r.hole, s.dry.x, s.dry.z, true) : { ...r.lie } }, outcome: 'water' };
  // Down at the foot of a cliff: one stroke, and a drop up on the grass.
  const top = upTop(r.hole, s.rest.x, s.rest.z); if (top) return { round: { ...r, strokes: strokes + 1, lie: top }, outcome: 'water' };
  // Out of bounds, or lost in the rainforest: one stroke, and play again from the same place.
  if (edgeOf(s.rest.x, -s.rest.z) > 0) return { round: { ...r, strokes: strokes + 1, lie: { ...r.lie } }, outcome: 'out' };
  return { round: { ...r, strokes, lie: fairLie(r.hole, s.rest.x, s.rest.z) }, outcome: 'play' };
}
/** On the green and inside the concede circle: close enough to pick up and count one more. */
export const canConcede = (r: Round | null): boolean => !!r && !r.done && !r.wait && r.strokes > 0 && greenSdf(r.lie.x, -r.lie.z) < 0 && Math.hypot(pinOf(r.hole).x - r.lie.x, pinOf(r.hole).d + r.lie.z) <= GIMME;
export const concede = (r: Round, slot: number): Round => (canConcede(r) ? finish(r.tally ? { ...r, tally: { ...r.tally, now: r.tally.now + 1, made: r.tally.made + 1 } } : r, slot, r.strokes + 1) : r);
/** How long a picked-up hole can be taken back, unless the next tee shot comes first. */ export const UNDO_MS = 10_000;
/** Give up on the hole and write down double par, or one more than already played if that is worse. */
export const pickUp = (r: Round, slot: number): Round => (r.done ? r : finish(r, slot, Math.max(CARDS[r.hole].par * 2, r.strokes + 1)));

/** Somebody who sat out for a while and plays on: their own card, moved on to the hole the others are playing. */
export function rejoined(was: Round | undefined, hole: number, slot: number, route: Route): Round {
  if (was && !was.done && was.route === route) return was.hole >= hole ? was : { ...was, hole, strokes: 0, lie: teeSpot(hole, slot), wait: false, ...(was.tally ? { tally: { ...was.tally, on: false, now: 0 } } : {}) };
  return { ...newRound(slot, route), hole, lie: teeSpot(hole, slot) };
}
export const played = (r: Round) => r.scores.filter((s) => s !== null).length;
export const strokesTotal = (r: Round) => r.scores.reduce<number>((s, v) => s + (v ?? 0), 0);
/** Strokes against par over the holes finished. */
export const toPar = (r: Round) => r.scores.reduce<number>((s, v, i) => s + (v === null ? 0 : v - CARDS[i].par), 0);
export const parText = (n: number) => (n === 0 ? 'E' : n > 0 ? `+${n}` : `−${-n}`);
export const scoreName = (score: number, par: number): string => score === 1 ? 'Hole in one' : ({ [-3]: 'Albatross', [-2]: 'Eagle', [-1]: 'Birdie', 0: 'Par', 1: 'Bogey', 2: 'Double bogey', 3: 'Triple bogey' } as Record<number, string>)[score - par] ?? `${score - par} over par`;

// ---------------------------------------------------------------- handicap
export const MAX_HANDICAP = 54;
/** Strokes given over these holes: the handicap index, halved for nine, adjusted for how hard the course is (World Handicap System). */
export const courseHandicap = (index: number, route: Route = 'front'): number => { const c = cardOf(route); return Math.round((c.holes.length === 9 ? Math.round(index * 5) / 10 : index) * (c.slope / 113) + (c.rating - c.par)) || 0; };
/** Strokes received on each of the eighteen, the hardest hole played first. A plus handicap gives them back, easiest first. */
export function strokesGiven(index: number, route: Route = 'front'): number[] {
  const n = courseHandicap(index, route), { first, holes } = cardOf(route), order = holes.map((_, i) => first + i).sort((a, b) => CARDS[a].index - CARDS[b].index), out = CARDS.map(() => 0), left = Math.abs(n) % order.length;
  for (const h of order) out[h] = Math.trunc(n / order.length);
  for (let k = 0; k < left; k++) out[n > 0 ? order[k] : order[order.length - 1 - k]] += Math.sign(n);
  return out;
}
/** Score after handicap, over the holes finished. */
export const nettTotal = (r: Round, index: number) => { const g = strokesGiven(index, r.route); return r.scores.reduce<number>((s, v, i) => s + (v === null ? 0 : v - g[i]), 0); };
export const nettToPar = (r: Round, index: number) => { const g = strokesGiven(index, r.route); return r.scores.reduce<number>((s, v, i) => s + (v === null ? 0 : v - g[i] - CARDS[i].par), 0); };

/** Where someone stands to play their next shot, and which way they look. */
export function besideLie(r: Round, ok: (x: number, z: number) => boolean): { x: number; z: number; yaw: number } {
  const yaw = lineOfPlay(r.hole, r.lie.x, r.lie.z), a = (yaw * Math.PI) / 180;
  for (const d of [1.6, 1.2, 2.2, 2.8]) for (const t of [Math.PI, 2.6, -2.6, 2, -2, 1.4, -1.4, 0.7, -0.7, 0]) { const x = r.lie.x + Math.sin(a + t) * d, z = r.lie.z - Math.cos(a + t) * d; if (ok(x, z)) return { x, z, yaw }; }
  return { x: r.lie.x, z: r.lie.z, yaw };
}
