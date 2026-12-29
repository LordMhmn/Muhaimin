/** A golfer's profile: what anybody may see of anybody, worked out the same way for members and for computer golfers. */
import { botGear, botPerson, dice } from './bot';
import { CARDS, ROUTES } from './course';
import type { Kit } from './gear';
import type { Nine } from './handicap';
import type { Outfit } from './protocol';
import type { Bests } from './rewards';
import type { Stuff } from './stuff';

/** How the holes went: eagles or better, birdies, pars, bogeys, and worse. */
export type Spread = [number, number, number, number, number];
export interface Figures { nines: number; /** Best to par over nine and over eighteen. */ bests: Bests; /** To par over nine holes, on average. */ average: number | null; /** Metres. */ longest: number; shots: number; aces: number; spread: Spread }
export interface GolferCard {
  name: string; computer: boolean; /** Only between friends. */ username: string | null; since: number | null; index: number | null; figures: Figures; last: { at: number | null; nine: Nine; total: number; par: number }[];
  outfit: Outfit | null; kit: Kit; /** Their golf bag and what goes with it. */ stuff?: Stuff; online: boolean; /** What they are to whoever is looking. */ tie: 'you' | 'friend' | 'asked' | 'asking' | 'none' | null;
}
type Played = { at?: number; nine?: Nine; scores: number[] };
const pars = (r: Played) => CARDS.slice(ROUTES[r.nine ?? 'front'].first, ROUTES[r.nine ?? 'front'].first + 9).map((c) => c.par), total = (l: number[]) => l.reduce((a, b) => a + b, 0);
export const lastOf = (rounds: Played[], n = 5): GolferCard['last'] => rounds.slice(-n).reverse().map((r) => ({ at: r.at ?? null, nine: r.nine ?? 'front', total: total(r.scores), par: total(r.scores) - total(pars(r)) }));
/** Everything that can be read from the cards they kept. */
export function figuresOf(rounds: Played[], known: { nines: number; bests: Bests; longest: number; shots: number }): Figures {
  const spread: Spread = [0, 0, 0, 0, 0]; let aces = 0, over = 0;
  for (const r of rounds) { const p = pars(r); r.scores.forEach((s, i) => { const d = s - p[i]; if (s === 1) aces++; over += d; spread[d <= -2 ? 0 : d >= 2 ? 4 : d + 2]++; }); }
  return { ...known, aces, spread, average: rounds.length ? Math.round((over / rounds.length) * 10) / 10 : null };
}
/** A computer golfer's record comes from their number, like their name: the same for everybody, every time. */
export function botCard(seed: number): GolferCard {
  const b = botPerson(seed), r = dice(seed ^ 0x3c6e), loose = 0.72 + b.handicap / 45, rounds: Played[] = [];
  for (let i = 0, n = 6 + Math.floor(r() * 18); i < n; i++) for (const nine of ['front', 'back'] as const) rounds.push({ nine, scores: CARDS.slice(ROUTES[nine].first, ROUTES[nine].first + 9).map((c) => { const bell = (r() + r() + r() + r() - 2) * 1.75; return Math.max(c.par - (c.par === 5 ? 2 : 1), Math.min(c.par + 5, Math.round(c.par + (b.handicap / 18) * 1.04 + bell * loose))); }) });
  const over = rounds.map((x) => total(x.scores) - total(pars(x))), eighteens = over.flatMap((v, i) => (i % 2 ? [v + over[i - 1]] : []));
  return { name: b.name, computer: true, username: null, since: null, index: b.handicap, outfit: b.outfit, ...botGear(seed), online: false, tie: null, last: lastOf(rounds),
    figures: figuresOf(rounds, { nines: rounds.length, bests: [Math.min(...over), Math.min(...eighteens)], longest: Math.round((252 - b.handicap * 1.5 + r() * 18) * 10) / 10, shots: rounds.reduce((n, x) => n + total(x.scores), 0) }) };
}
