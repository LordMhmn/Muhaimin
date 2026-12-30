/** Coins: what a finished round is worth, and three goals that are new every day. */
import { CARDS, ROUTES, greenSdf, isEighteen } from './course';
import type { ClubId } from './clubs';
import type { ShotResult } from './physics';
import type { Spot } from './protocol';
import { strokesTotal, toPar, type Outcome, type Round } from './round';

/** One reason coins were paid. */
export interface Earned { what: string; coins: number; /** For a goal of the day: which, and what the player had just done to reach it. */ goal?: { level: number; text: string; m?: number; need: number; did: Deed } }
/** What golf pays: over nine holes and over eighteen, on top for the first round finished each day, and for the three goals of the day. */
export interface Pay { finish: readonly [number, number]; beat: readonly [number, number]; under: readonly [number, number]; record: readonly [number, number]; first: number; goals: readonly [number, number, number] }
export const PAY: Pay = { finish: [100, 250], beat: [100, 150], under: [100, 200], record: [200, 350], first: 150, goals: [50, 100, 200] };
let now: Pay = PAY;
/** As the owner of the game has it at the moment. A round goes by what it was when it began. */
export const payNow = (): Pay => now; export function setPay(p: Pay): void { now = p; }
/** Holes that may be picked up before a nine no longer counts as finished. */ export const PICKUPS_MAX = 3;
/** Best score to par, over nine and over eighteen; null until there is one. */
export type Bests = [nine: number | null, eighteen: number | null];

/** What a round just finished is worth, apart from beating anyone. `best` is the player's own best to par before it. */
export function payFor(r: Round, best: number | null, pay = now): Earned[] {
  const k = isEighteen(r.route) ? 1 : 0, par = toPar(r), out: Earned[] = [{ what: `Finished ${k ? 'eighteen' : 'nine'} holes`, coins: pay.finish[k] }];
  if (par < 0) { out.push({ what: `${-par} under par`, coins: pay.under[k] }); if (best === null || best >= 0 || par < best) out.push({ what: 'Your best round under par', coins: pay.record[k] }); }
  return out;
}
export const payForWin = (r: Round, people = false, pay = now): Earned => ({ what: people ? 'Won against other golfers' : 'Beat the computer golfers', coins: pay.beat[isEighteen(r.route) ? 1 : 0] });
export const beats = (mine: Round, theirs: Round[]): boolean => theirs.length > 0 && theirs.every((o) => o.done && strokesTotal(mine) < strokesTotal(o));

// ---------------------------------------------------------------- goals of the day
/** Something a player did that a goal may be counting. */
export type Deed =
  | { t: 'shot'; club: ClubId; metres: number; /** It was the first on a hole, and that hole's par. */ tee: number | null; on: ShotResult['surface']; /** Metres the putt was holed from. */ sunk: number | null; /** On the green with two strokes left for par. */ regulation: boolean }
  | { t: 'hole'; par: number; score: number; /** Which hole of the card it was, from 1. */ no?: number }
  | { t: 'nine'; par: number }
  | { t: 'round'; full: boolean; par: number }
  | { t: 'win' };
interface Goal { id: string; /** `{m}` is a distance, written in the player's own units. */ text: string; m?: number; need: number; counts: (d: Deed) => boolean }
const fairway = (d: Deed) => d.t === 'shot' && d.tee !== null && d.tee > 3 && (d.on === 'fairway' || d.on === 'green'), under = (d: Deed) => d.t === 'hole' && d.score < d.par;
const GOALS: [easy: Goal[], medium: Goal[], hard: Goal[]] = [
  [
    { id: 'balls', text: 'Hit 25 shots, on the range or the course', need: 25, counts: (d) => d.t === 'shot' && d.club !== 'PT' },
    { id: 'holes', text: 'Finish 3 holes', need: 3, counts: (d) => d.t === 'hole' },
    { id: 'fairways', text: 'Find the fairway with 2 tee shots', need: 2, counts: fairway },
    { id: 'long', text: 'Carry one shot at least {m}', m: 200, need: 1, counts: (d) => d.t === 'shot' && d.club !== 'PT' && d.metres >= 200 },
    { id: 'par', text: 'Make a par or better', need: 1, counts: (d) => d.t === 'hole' && d.score <= d.par },
    { id: 'irons', text: 'Hit 10 shots with your irons', need: 10, counts: (d) => d.t === 'shot' && /I$/.test(d.club) },
  ],
  [
    { id: 'nine', text: 'Finish nine holes', need: 1, counts: (d) => d.t === 'nine' },
    { id: 'pars', text: 'Make 4 pars or better', need: 4, counts: (d) => d.t === 'hole' && d.score <= d.par },
    { id: 'birdie', text: 'Make a birdie or better', need: 1, counts: under },
    { id: 'greens', text: 'Reach 4 greens with two putts left for par', need: 4, counts: (d) => d.t === 'shot' && d.regulation },
    { id: 'putts', text: 'Hole 2 putts from {m} or more', m: 3, need: 2, counts: (d) => d.t === 'shot' && (d.sunk ?? 0) >= 3 },
    { id: 'fairways', text: 'Find the fairway with 5 tee shots', need: 5, counts: fairway },
  ],
  [
    { id: 'under', text: 'Finish nine holes under par', need: 1, counts: (d) => d.t === 'nine' && d.par < 0 },
    { id: 'birdies', text: 'Make 4 birdies or better', need: 4, counts: under },
    { id: 'eighteen', text: 'Finish 18 holes', need: 2, counts: (d) => d.t === 'nine' },
    { id: 'win', text: 'Win a round against anyone', need: 1, counts: (d) => d.t === 'win' },
    { id: 'greens', text: 'Reach 10 greens with two putts left for par', need: 10, counts: (d) => d.t === 'shot' && d.regulation },
    { id: 'pars', text: 'Make 10 pars or better', need: 10, counts: (d) => d.t === 'hole' && d.score <= d.par },
  ],
];
export const LEVELS = ['Easy', 'Medium', 'Hard'] as const;
/** How far each of the three goals has got on one day. */
export interface Daily { day: string; done: [number, number, number]; /** A round has been finished. */ round?: boolean }
/** The day by the world clock, so everyone's goals change together. */
export const dayOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
/** The three goals of a day: the same for everyone, never the same kind twice in a day, and none repeated the day after. */
export function goalsOf(day: string): [Goal, Goal, Goal] {
  const n = Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000), pick = (level: number, step: number) => GOALS[level][(n * step + Math.floor(n / 6) * level + level) % GOALS[level].length];
  const easy = pick(0, 1), taken = [easy.id.replace(/s$/, '')], next = (level: number, step: number) => { for (let k = 0; ; k++) { const g = GOALS[level][(GOALS[level].indexOf(pick(level, step)) + k) % GOALS[level].length]; if (!taken.includes(g.id.replace(/s$/, ''))) { taken.push(g.id.replace(/s$/, '')); return g; } } };
  return [easy, next(1, 5), next(2, 1)];
}
/** Today's goals, starting again if the day has changed. */
export const today = (d: Daily | null | undefined, ms: number): Daily => { const day = dayOf(ms); return d?.day === day ? d : { day, done: [0, 0, 0] }; };
/** Counts what was just done. Returns how the goals stand and any that are now reached. */
export function advance(d: Daily, deed: Deed): { daily: Daily; paid: Earned[] } {
  const paid: Earned[] = [], done = goalsOf(d.day).map((g, i) => { if (d.done[i] >= g.need || !g.counts(deed)) return d.done[i]; const n = d.done[i] + 1; if (n >= g.need) paid.push({ what: `${LEVELS[i]} goal of the day`, coins: now.goals[i], goal: { level: i, text: g.text, ...(g.m ? { m: g.m } : {}), need: g.need, did: deed } }); return n; }) as Daily['done'];
  return { daily: { ...d, done }, paid };
}

/** What a shot on the course or the range amounts to, for the goals. */
export function shotDeed(club: ClubId, metres: number, before: Round | null, from: Spot, r: ShotResult, outcome: Outcome | null): Deed {
  const pin = before && CARDS[before.hole], n = before ? before.strokes + 1 : 0, dry = outcome === 'play' || outcome === 'holed';
  return { t: 'shot', club, metres, tee: before && !before.strokes ? pin!.par : null, on: r.surface, sunk: before && r.holed && club === 'PT' ? Math.hypot(r.rest.x - from.x, r.rest.z - from.z) : null, regulation: !!pin && dry && greenSdf(from.x, -from.z) >= 0 && (r.holed || r.surface === 'green') && n <= pin.par - 2 };
}
export const nineIsDone = (r: Round, nine: number): boolean => r.scores.slice(nine * 9, nine * 9 + 9).every((s) => s !== null);
export const nineToPar = (r: Round, nine: number): number => r.scores.slice(nine * 9, nine * 9 + 9).reduce<number>((s, v, i) => s + (v ?? 0) - CARDS[nine * 9 + i].par, 0);
export const holesOf = (r: Round): number => ROUTES[r.route].last - ROUTES[r.route].first + 1;
