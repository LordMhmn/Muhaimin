/** Keeping score over nine holes or eighteen. The server decides; the browser runs the same code to show it without waiting. */
import { CARDS, GIMME, pinOf, ROUTES, type Route, cardOf, edgeOf, greenSdf, fairLie, lineOfPlay, teeSpot, upTop } from './course';
import type { ShotResult } from './physics';
import type { Spot } from './protocol';

export interface Round {
  hole: number; strokes: number;
  /** Where the next shot is played from. */ lie: Spot;
  /** One place for each of the eighteen; those not on this route stay empty. */ scores: (number | null)[]; done: boolean;
  route: Route;
  /** Scramble: has hit, and is waiting for the rest of the team. */ wait?: boolean;
}
export type Outcome = 'play' | 'holed' | 'water' | 'out';
export const newRound = (slot: number, route: Route = 'front'): Round => { const hole = ROUTES[route].first; return { hole, strokes: 0, lie: teeSpot(hole, slot), scores: CARDS.map(() => null), done: false, route }; };
const finish = (r: Round, slot: number, score: number): Round => {
  const scores = [...r.scores]; scores[r.hole] = score;
  const done = r.hole === ROUTES[r.route].last, hole = done ? r.hole : r.hole + 1;
  return { hole, strokes: 0, lie: done ? r.lie : teeSpot(hole, slot), scores, done, route: r.route };
};
/** Counts a shot and says where the next one is from. */
export function afterShot(r: Round, slot: number, s: ShotResult): { round: Round; outcome: Outcome } {
  const strokes = r.strokes + 1;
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
export const concede = (r: Round, slot: number): Round => (canConcede(r) ? finish(r, slot, r.strokes + 1) : r);
/** Give up on the hole and write down double par, or one more than already played if that is worse. */
export const pickUp = (r: Round, slot: number): Round => (r.done ? r : finish(r, slot, Math.max(CARDS[r.hole].par * 2, r.strokes + 1)));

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
