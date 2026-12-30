/** The best rounds ever played on each course: who, how many strokes, and when. */
import type { Route } from './course';

export interface Best { strokes: number; at: number }
/** One line of a leaderboard. `card` opens the member's profile. */
export interface RecordRow extends Best { name: string; card: string; /** Whether it is the one asking. */ you?: boolean }
export type Records = Partial<Record<Route, RecordRow[]>>;
export const BOARD_ROWS = 10;
/** The lowest score leads, and of two the same the one that was there first. */
export const ahead = (a: Best, b: Best): number => a.strokes - b.strokes || a.at - b.at;
/** The better of two. */
export const better = (a: Best | undefined, b: Best): Best => (a && ahead(a, b) <= 0 ? a : b);
