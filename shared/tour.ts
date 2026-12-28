/**
 * Tournaments. Three a day against a field of computer golfers, with a fixed prize pool; and among the members themselves a medal
 * every day and a cup every week, whose pool grows with the field. One card each: it can be put away and carried on with,
 * but not started again. Everything here follows from an event's id, so it is the same for everybody and nothing has to be stored.
 */
import { botPerson, dice } from './bot';
import { CARDS, ROUTES, type Route } from './course';
import { toPar, type Round } from './round';

export type TourKind = 'npc' | 'day' | 'week';
export interface TourEvent { id: string; kind: TourKind; name: string; route: Route; opens: number; closes: number }
export const HOUR = 3_600_000, DAY = 24 * HOUR, WEEK = 7 * DAY;
/** Computer golfers in each of their tournaments. */ export const FIELD = 48;
/** A card begun before a tournament closed may be finished this long after. The members' prizes wait for that. */ export const LATE: Record<TourKind, number> = { npc: 12 * HOUR, day: HOUR, week: 2 * HOUR };
const NAMES = ['Hornbill Classic', 'Lighthouse Open', 'Night Heron Cup'];
/** The first Monday of the world clock, so weeks begin on one. */ const MONDAY = 4 * DAY;
const dateOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

function make(kind: TourKind, opens: number, slot = 0): TourEvent {
  const n = Math.round(opens / DAY), date = dateOf(opens);
  if (kind === 'npc') return { id: `npc-${date}-${slot}`, kind, name: NAMES[slot], route: (n + slot) % 2 ? 'back' : 'front', opens, closes: opens + 8 * HOUR };
  if (kind === 'day') return { id: `day-${date}`, kind, name: 'Daily Medal', route: n % 2 ? 'front' : 'back', opens, closes: opens + DAY };
  return { id: `week-${date}`, kind, name: 'Weekly Cup', route: 'full', opens, closes: opens + WEEK };
}
/** The three that are open at this moment, one of each kind. */
export function eventsAt(ms: number): [TourEvent, TourEvent, TourEvent] {
  const day = Math.floor(ms / DAY) * DAY, slot = Math.floor((ms - day) / (8 * HOUR)); return [make('npc', day + slot * 8 * HOUR, slot), make('day', day), make('week', Math.floor((ms - MONDAY) / WEEK) * WEEK + MONDAY)];
}
/** The event an id stands for, or null if it never was one. */
export function eventOf(id: unknown): TourEvent | null {
  if (typeof id !== 'string') return null; const m = /^(npc|day|week)-(\d{4}-\d\d-\d\d)(?:-([0-2]))?$/.exec(id); if (!m) return null;
  const at = Date.parse(`${m[2]}T00:00:00Z`); if (!Number.isFinite(at)) return null; const e = eventsAt(at + (m[1] === 'npc' ? Number(m[3] ?? -9) * 8 * HOUR : 0)).find((x) => x.kind === m[1])!; return e.id === id ? e : null;
}
/** The one of the same kind before. */
export const beforeEvent = (e: TourEvent): TourEvent => eventsAt(e.opens - 1).find((x) => x.kind === e.kind)!;
/** A card may still be played on. */
export const stillOpen = (e: TourEvent, ms: number, started: boolean): boolean => ms >= e.opens && ms < e.closes + (started ? LATE[e.kind] : 0);

// ---------------------------------------------------------------- the computer golfers
export interface Rival { seed: number; name: string; handicap: number; /** Strokes on each hole of the route, in order. */ scores: number[] }
const fields = new Map<string, Rival[]>();
/** Who plays, and what they shoot. The server lets out only as many holes as the player has finished. */
export function fieldOf(e: TourEvent): Rival[] {
  const had = fields.get(e.id); if (had) return had; let h = 7; for (const c of e.id) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0; const r = dice(h), bell = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  const { first, last } = ROUTES[e.route], cards = CARDS.slice(first, last + 1), taken = new Set<string>(), out: Rival[] = [];
  while (out.length < FIELD) {
    const seed = Math.floor(r() * 2 ** 31), p = botPerson(seed), name = `${p.name} ${'ABCDFGHJKLMNPRSTWYZ'[Math.floor(r() * 19)]}.`; if (p.handicap > 22 || taken.has(name)) continue; // those still learning watch
     taken.add(name);
    // Over nine holes they are about 2 over at handicap 5, 10 over at 18 and 17 over at 27, as when they are met on the course.
    const over = (p.handicap * 0.63 - 1.1) / 9, form = bell() * 0.08;
    out.push({ seed, name, handicap: p.handicap, scores: cards.map((c) => Math.max(c.par === 5 ? 3 : 2, c.par + Math.max(c.par === 5 ? -2 : -1, Math.min(c.par, Math.round(over + form + bell() * 0.75))))) });
  }
  if (fields.size > 30) fields.clear(); fields.set(e.id, out); return out;
}

// ---------------------------------------------------------------- the leaderboard
export interface Standing { /** 1 for the leader; those level share a place. */ place: number; name: string; par: number; /** Holes finished. */ thru: number; you?: true; seed?: number; card?: string; /** Coins, once they are known. */ coins?: number }
type Entrant = Omit<Standing, 'place'>;
/** Best first. Level scores share a place. */
export function rank(all: Entrant[]): Standing[] {
  const l = [...all].sort((a, b) => a.par - b.par || b.thru - a.thru || Number(!!b.you) - Number(!!a.you)); let place = 0; return l.map((s, i) => { if (!i || s.par !== l[i - 1].par) place = i + 1; return { ...s, place }; });
}
/** How many are paid: the better half of whoever finishes. Those level with the last of them make the cut too. */
export const paidPlaces = (n: number): number => Math.ceil(n / 2);
/** The score to par that makes the cut as things stand, or null with nobody in. */
export const cutOf = (l: Standing[]): number | null => (l.length ? l[paidPlaces(l.length) - 1].par : null);

/** What a tournament of the computer golfers pays, first place first: 10,000 coins in all, and the last place paid is still worth playing for. */
export const NPC_PRIZES = [2100, 1300, 900, 700, 600, 500, 450, 400, 350, 300, 200, 200, 200, 200, 200, ...Array<number>(10).fill(140)];
/** What each finisher adds to the pool of the members' own tournaments. */ export const POOL_EACH = { day: 400, week: 1000 } as const;
const tens = (n: number) => Math.round(n / 10) * 10;
/** The prizes in order of place, for so many finishers. */
export function prizes(kind: TourKind, n: number): number[] {
  if (kind === 'npc') return NPC_PRIZES; const k = paidPlaces(n), w = Array.from({ length: k }, (_, i) => (i + 1) ** -0.85), all = w.reduce((a, b) => a + b, 0); return w.map((x) => tens((x / all) * n * POOL_EACH[kind]));
}
export const poolOf = (kind: TourKind, n: number): number => prizes(kind, n).reduce((a, b) => a + b, 0);
/** Final prizes. Those level share what their places are worth between them, and nobody who makes the cut gets less than the last prize. */
export function award(kind: TourKind, l: Standing[]): Standing[] {
  const pay = prizes(kind, l.length); return l.map((s) => { const level = l.filter((o) => o.place === s.place).length, sum = pay.slice(s.place - 1, s.place - 1 + level).reduce((a, b) => a + b, 0); return { ...s, coins: s.place > pay.length ? 0 : Math.max(tens(sum / level), pay[pay.length - 1]) }; });
}
export const placeText = (p: number): string => `${p}${p % 100 > 10 && p % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][p % 10] ?? 'th')}`;
export const holesDone = (r: Round): number => r.scores.filter((s) => s !== null).length;
/** The computer golfers after as many holes as the player has finished, with the player among them. */
export function npcBoard(e: TourEvent, me: { name: string; round: Round } | null): Standing[] {
  const thru = me ? holesDone(me.round) : 0, first = ROUTES[e.route].first, l: Entrant[] = fieldOf(e).map((g) => ({ name: g.name, seed: g.seed, thru, par: g.scores.slice(0, thru).reduce((s, v, i) => s + v - CARDS[first + i].par, 0) }));
  if (me) l.push({ name: me.name, thru, par: toPar(me.round), you: true }); return rank(l);
}

// ---------------------------------------------------------------- what the browser is told
export interface TourView {
  id: string; kind: TourKind; name: string; route: Route; closes: number; /** Coins to be won as things stand. */ pool: number; first: number; /** In the field. */ players: number; places: number;
  board: Standing[]; /** This member's own card. */ mine: { thru: number; par: number; done: boolean; place: number; coins: number | null; /** Picked up too often to be placed. */ out?: true } | null; /** The best of the last one. */ last: { name: string; par: number }[];
}
/** The leaderboard while playing. */
export interface TourNow { id: string; kind: TourKind; name: string; closes: number; /** The leaders, and whoever is looking. */ board: Standing[]; players: number; places: number; cut: number | null; out?: true; /** Finished: what it paid, or null while others can still change it. */ paid?: number | null; done?: boolean }
