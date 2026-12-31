/**
 * A handicap index is earned, never typed in. It follows the World Handicap System: the best few of the last twenty
 * eighteen-hole scores, each set against how hard the course is. Two nines make an eighteen, so three full rounds or six
 * nines are the least it can be worked out from.
 */
import { CARDS, ROUTES, cardOf } from './course';
import { MAX_HANDICAP, courseHandicap, strokesGiven } from './round';

/** Every nine there is, in the order their holes are numbered. */
export const NINES = ['front', 'back', 'headout', 'headin', 'pinesout', 'pinesin', 'auldout', 'auldin', 'lagoonout', 'lagoonin', 'sandsout', 'sandsin', 'steelout', 'steelin'] as const;
export type Nine = (typeof NINES)[number];
/** A finished nine, as it is kept. A round of eighteen is kept as its two nines. */
export interface PlayedRound { id: string; at: number; /** Missing on those from before the back nine opened: they are all front. */ nine?: Nine; scores: number[]; /** Score differential over nine holes. */ diff: number; /** Others in the group. */ with: string[]; /** Handicap index it was played off. */ index: number | null }
export const NINES_NEEDED = 6;

/** Most that counts on each hole: net double bogey, or five over par before there is a handicap. */
export function counted(scores: number[], index: number | null, nine: Nine = 'front'): number {
  const given = index === null ? null : strokesGiven(index, nine), { first } = ROUTES[nine];
  return scores.reduce((s, v, i) => s + Math.min(v, CARDS[first + i].par + (given ? 2 + given[first + i] : 5)), 0);
}
export const differential = (scores: number[], index: number | null, nine: Nine = 'front'): number => { const { rating, slope } = cardOf(nine); return Math.round((113 / slope) * (counted(scores, index, nine) - rating) * 100) / 100; };
/** How many of the scores on record are used, and the correction while there are few. */
const rule = (n: number): [use: number, minus: number] => n <= 3 ? [1, 2] : n === 4 ? [1, 1] : n === 5 ? [1, 0] : n === 6 ? [2, 1] : n <= 8 ? [2, 0] : n <= 11 ? [3, 0] : n <= 14 ? [4, 0] : n <= 16 ? [5, 0] : n <= 18 ? [6, 0] : n === 19 ? [7, 0] : [8, 0];

/** The index from nine-hole differentials, oldest first. Null until there are enough. */
export function handicapFrom(nines: number[]): number | null {
  if (nines.length < NINES_NEEDED) return null;
  // Paired from the newest back, so an odd nine at the start waits for nothing.
  const full: number[] = []; for (let i = nines.length - 1; i > 0 && full.length < 20; i -= 2) full.push(nines[i] + nines[i - 1]);
  const [use, minus] = rule(full.length), best = [...full].sort((a, b) => a - b).slice(0, use);
  return Math.min(MAX_HANDICAP, Math.max(-8, Math.round((best.reduce((a, b) => a + b, 0) / use - minus) * 10) / 10));
}
export const indexText = (i: number | null): string => (i === null ? 'None yet' : i < 0 ? `+${-i}` : i.toFixed(1));
export { courseHandicap };
