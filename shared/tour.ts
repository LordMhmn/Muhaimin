/**
 * Tournaments. Three a day against computer golfers, easy, medium and hard, with fixed prize pools; and among the members a medal
 * every day and a cup every week, with a guaranteed pool that every entry fee is added to. Every try is paid for and has its own card: one a day in the
 * medal, three a week in the cup, the best of them counting, and two in each against the computer. Leaving a round in the middle ends that try.
 * Everything here follows from an event's id and the owner's numbers when it opened, so it is the same for everybody.
 */
import { botPerson, dice } from './bot';
import { CARDS, ROUTES, type Route } from './course';
import { toPar, type Round } from './round';
import type { Sky } from './sky';

export type TourKind = 'npc' | 'day' | 'week';
export type Level = 'easy' | 'medium' | 'hard';
export interface TourEvent { id: string; kind: TourKind; /** Against the computer: how good they are. */ level?: Level; name: string; route: Route; opens: number; closes: number }
export const HOUR = 3_600_000, DAY = 24 * HOUR, WEEK = 7 * DAY;
/** Computer golfers in each of their tournaments. */ export const FIELD = 48;
/** A card begun before a tournament closed may be finished this long after. The members' prizes wait for that. */ export const LATE: Record<TourKind, number> = { npc: 12 * HOUR, day: HOUR, week: 2 * HOUR };
/** The three against the computer: who plays, by handicap, and the prizes, first place first. The last of them goes to everyone level on the cut. */
export const LEVELS: readonly { level: Level; title: string; name: string; from: number; to: number; prizes: readonly number[] }[] = [
  { level: 'easy', title: 'Easy', name: 'Club Open', from: 18, to: 36, prizes: [430, 280, 200, 180, 150, 130, 120, 110, 100, 100, ...Array<number>(15).fill(80)] },
  { level: 'medium', title: 'Medium', name: 'Amateur Cup', from: 7, to: 17, prizes: [1200, 750, 500, 400, 350, 300, 270, 250, 230, 200, ...Array<number>(5).fill(110), ...Array<number>(10).fill(100)] },
  { level: 'hard', title: 'Hard', name: 'Pro Qualifier', from: 0, to: 4, prizes: [2100, 1300, 900, 700, 600, 500, 450, 400, 350, 300, ...Array<number>(5).fill(200), ...Array<number>(10).fill(140)] },
];
/** What the owner may change about each of them. `prizes` is everything there is to win against the computer, or what is in the members' pool before anybody pays; `skill` is strokes over nine holes, more for worse golfers. */
export type Board = Level | 'day' | 'week';
export interface TourRules { fee: number; tries: number; prizes: number; skill: number }
export const TOUR_RULES: Record<Board, TourRules> = { easy: { fee: 60, tries: 2, prizes: 3000, skill: 0 }, medium: { fee: 150, tries: 2, prizes: 6000, skill: 0 }, hard: { fee: 300, tries: 2, prizes: 10_000, skill: 0 }, day: { fee: 100, tries: 1, prizes: 500, skill: 0 }, week: { fee: 300, tries: 3, prizes: 2000, skill: 0 } };
let book: { at: number; v: Record<string, number> }[] = [];
/** The owner's numbers since each time they were changed, as `tour:easy:fee`. A tournament goes by those of when it opened, from beginning to end. */
export function setTourBook(b: typeof book): void { book = [...b].sort((x, y) => y.at - x.at); fields.clear(); }
export function rulesFor(e: TourEvent): TourRules {
  const k = e.level ?? (e.kind as 'day'), v = book.find((x) => x.at <= e.opens)?.v ?? {}, of = (n: keyof TourRules) => v[`tour:${k}:${n}`] ?? TOUR_RULES[k][n]; return { fee: of('fee'), tries: of('tries'), prizes: of('prizes'), skill: of('skill') };
}
/** Out of reach for longer than this and a round counts as left. */ export const BACK_IN = 15 * 60_000;
/** Every try has a card of its own: the first goes by the tournament's id, later ones by `id~2`, `id~3`. */
export const cardKey = (id: string, n: number): string => (n > 1 ? `${id}~${n}` : id);
export const tryOf = (key: string): number => Number(/~([2-9])$/.exec(key)?.[1] ?? 1);
export const levelOf = (l: Level) => LEVELS.find((x) => x.level === l)!;
/** The first Monday of the world clock, so weeks begin on one. */ const MONDAY = 4 * DAY;
const dateOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

function make(kind: TourKind, opens: number, slot = 0): TourEvent {
  const n = Math.round(opens / DAY), date = dateOf(opens);
  if (kind === 'npc') return { id: `npc-${date}-${slot}`, kind, level: LEVELS[slot].level, name: LEVELS[slot].name, route: (n + slot) % 2 ? 'back' : 'front', opens, closes: opens + DAY };
  if (kind === 'day') return { id: `day-${date}`, kind, name: 'Daily Medal', route: n % 2 ? 'front' : 'back', opens, closes: opens + DAY };
  return { id: `week-${date}`, kind, name: 'Weekly Cup', route: 'full', opens, closes: opens + WEEK };
}
/** What is on at this moment: easy, medium and hard against the computer, then the members' of the day and of the week. */
export function eventsAt(ms: number): TourEvent[] {
  const day = Math.floor(ms / DAY) * DAY; return [make('npc', day, 0), make('npc', day, 1), make('npc', day, 2), make('day', day), make('week', Math.floor((ms - MONDAY) / WEEK) * WEEK + MONDAY)];
}
/** The event an id stands for, or null if it never was one. */
export function eventOf(id: unknown): TourEvent | null {
  if (typeof id !== 'string') return null; const m = /^(npc|day|week)-(\d{4}-\d\d-\d\d)(?:-([0-2]))?(?:~[2-9])?$/.exec(id); if (!m) return null;
  const at = Date.parse(`${m[2]}T00:00:00Z`); if (!Number.isFinite(at)) return null; return eventsAt(at).find((x) => x.id === id.split('~')[0]) ?? null;
}
/** The one of the same kind before. */
export const beforeEvent = (e: TourEvent): TourEvent => eventsAt(e.opens - 1).find((x) => x.kind === e.kind && x.level === e.level)!;
/** A card may still be played on. */
export const stillOpen = (e: TourEvent, ms: number, started: boolean): boolean => ms >= e.opens && ms < e.closes + (started ? LATE[e.kind] : 0);

/** Tournaments are mostly played on testing days. The easy one is kinder. */
export function skyOf(e: TourEvent): Sky {
  let h = 11; for (const c of e.id) h = (Math.imul(h, 33) ^ c.charCodeAt(0)) >>> 0; const r = dice(h), k = (r(), r()), l: [Sky, number][] = e.level === 'easy' ? [['sunny', 0.35], ['windy', 0.3], ['rain', 0.2], ['storm', 0.15]] : [['cloudy', 0.15], ['windy', 0.35], ['rain', 0.25], ['storm', 0.25]];
  let sum = 0; for (const [s, p] of l) if (k < (sum += p)) return s; return 'windy';
}

// ---------------------------------------------------------------- the computer golfers
export interface Rival { seed: number; name: string; handicap: number; /** Strokes on each hole of the route, in order. */ scores: number[] }
const fields = new Map<string, Rival[]>();
/** Who plays, and what they shoot. The server lets out only as many holes as the player has finished. */
export function fieldOf(e: TourEvent, n = 1): Rival[] {
  const key = cardKey(e.id, n), skill = rulesFor(e).skill, had = fields.get(key); if (had) return had; let h = 7; for (const c of key) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0; const r = dice(h), bell = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  const { first, last } = ROUTES[e.route], cards = CARDS.slice(first, last + 1), taken = new Set<string>(), out: Rival[] = [], { from, to } = levelOf(e.level!);
  while (out.length < FIELD) {
    const seed = Math.floor(r() * 2 ** 31), p = botPerson(seed), name = `${p.name} ${'ABCDFGHJKLMNPRSTWYZ'[Math.floor(r() * 19)]}.`; if (p.handicap < from || p.handicap > to || taken.has(name)) continue;
     taken.add(name);
    // Over nine holes they are about 2 over at handicap 5, 10 over at 18 and 17 over at 27, as when they are met on the course.
    const over = (p.handicap * 0.63 - 1.1 + skill) / 9, form = bell() * 0.08;
    out.push({ seed, name, handicap: p.handicap, scores: cards.map((c) => Math.max(c.par === 5 ? 3 : 2, c.par + Math.max(c.par === 5 ? -2 : -1, Math.min(c.par, Math.round(over + form + bell() * 0.75))))) });
  }
  if (fields.size > 30) fields.clear(); fields.set(key, out); return out;
}

// ---------------------------------------------------------------- the leaderboard
export interface Standing { /** 1 for the leader; those level share a place. */ place: number; name: string; par: number; /** Holes finished. */ thru: number; you?: true; seed?: number; card?: string; /** Coins, once they are known. */ coins?: number }
type Entrant = Omit<Standing, 'place'>;
/** Best first. Level scores share a place. */
export function rank(all: Entrant[]): Standing[] {
  const l = [...all].sort((a, b) => a.par - b.par || b.thru - a.thru || Number(!!b.you) - Number(!!a.you)); let place = 0; return l.map((s, i) => { if (!i || s.par !== l[i - 1].par) place = i + 1; return { ...s, place }; });
}
/** How the members' pool is shared, by how many win. */
export const SHARES = { day: [[1], [0.6, 0.4], [0.5, 0.3, 0.2]], week: [[1], [0.6, 0.4], [0.5, 0.3, 0.2], [0.45, 0.27, 0.17, 0.11], [0.4, 0.25, 0.16, 0.11, 0.08]] } as const;
/** Members needed before there is anything to win. With fewer the fee goes back. */ export const ENTRANTS_MIN = 2;
/** How many win something out of so many: against the computer the better half, among members the first three or five. */
export const paidPlaces = (kind: TourKind, n: number): number => (kind === 'npc' ? Math.ceil(n / 2) : Math.min(SHARES[kind].length, n));
/** The score to par that is just good enough to be paid as things stand, or null with nobody in. */
export const cutOf = (kind: TourKind, l: Standing[]): number | null => (l.length ? l[paidPlaces(kind, l.length) - 1].par : null);
const tens = (n: number) => Math.round(n / 10) * 10;
/** Everything there is to win, with so many coins paid in fees. */
export const poolOf = (e: TourEvent, taken: number): number => (e.kind === 'npc' ? rulesFor(e).prizes : rulesFor(e).prizes + taken);
/** The prizes in order of place: `n` cards handed in by `entered` members, who paid `taken` coins between them. */
export function prizes(e: TourEvent, n: number, entered: number, taken = entered * rulesFor(e).fee): readonly number[] {
  if (e.kind === 'npc') { const l = levelOf(e.level!).prizes, k = rulesFor(e).prizes / TOUR_RULES[e.level!].prizes; return k === 1 ? l : l.map((p) => tens(p * k)); } if (!n || entered < ENTRANTS_MIN) return [];
  return SHARES[e.kind][paidPlaces(e.kind, n) - 1].map((x) => tens(x * poolOf(e, taken)));
}
/** Final prizes. Those level share what their places are worth between them; against the computer nobody who makes the cut gets less than the last prize. */
export function award(e: TourEvent, l: Standing[], entered = l.length, taken?: number): Standing[] {
  const pay = prizes(e, l.length, entered, taken), least = e.kind === 'npc' ? pay[pay.length - 1] : 0; return l.map((s) => { const level = l.filter((o) => o.place === s.place).length, sum = pay.slice(s.place - 1, s.place - 1 + level).reduce((a, b) => a + b, 0); return { ...s, coins: s.place > pay.length ? 0 : Math.max(tens(sum / level), least) }; });
}
export const placeText = (p: number): string => `${p}${p % 100 > 10 && p % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][p % 10] ?? 'th')}`;
export const holesDone = (r: Round): number => r.scores.filter((s) => s !== null).length;
/** The computer golfers after as many holes as the player has finished, with the player among them. */
export function npcBoard(e: TourEvent, me: { name: string; round: Round } | null, n = 1): Standing[] {
  const thru = me ? holesDone(me.round) : 0, first = ROUTES[e.route].first, l: Entrant[] = fieldOf(e, n).map((g) => ({ name: g.name, seed: g.seed, thru, par: g.scores.slice(0, thru).reduce((s, v, i) => s + v - CARDS[first + i].par, 0) }));
  if (me) l.push({ name: me.name, thru, par: toPar(me.round), you: true }); return rank(l);
}

// ---------------------------------------------------------------- what the browser is told
export interface TourView {
  id: string; kind: TourKind; level?: Level; name: string; route: Route; sky: Sky; closes: number; /** How many tries there are, and how many this member has used. */ tries: number; used: number; /** Coins to be won as things stand, and how they would be shared. */ pool: number; prizes: readonly number[]; fee: number; /** Members who have paid to enter. */ entered: number; /** On the leaderboard. */ players: number; places: number;
  board: Standing[]; /** This member's own card: the one being played, or else their best. */ mine: { thru: number; par: number; done: boolean; place: number; coins: number | null; /** Picked up too often to be placed. */ out?: true; /** Left in the middle, so it does not count. */ void?: true } | null; /** The best of the last one. */ last: { name: string; par: number }[];
}
/** The leaderboard while playing. */
export interface TourNow { id: string; kind: TourKind; name: string; closes: number; /** The leaders, and whoever is looking. */ board: Standing[]; players: number; places: number; cut: number | null; out?: true; /** Finished: what it paid, or null while others can still change it. */ paid?: number | null; done?: boolean; /** Tries left after this one. */ more?: number; /** Leaving in the middle ends this try. */ strict?: true }
