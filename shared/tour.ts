/**
 * Tournaments. Against computer golfers one a day on every course, with fixed prize pools that grow with how hard the course is;
 * and among the members a cup every day and a cup every week, each on one course for everybody, which goes round all of them, with a guaranteed pool that every entry fee is added to. Every try is paid for and has its own card: one a day in the
 * daily cup, three in the weekly one, the best of them counting, and two in each against the computer. Leaving a round in the middle ends that try.
 * The owner of the game can also host one: on a chosen course, between two chosen times, for a chosen sum.
 * Everything else here follows from an event's id and the owner's numbers when it opened, so it is the same for everybody.
 */
import { botPerson, dice } from './bot';
import { CARDS, ROUTES, SITES, type Route, type SiteId } from './course';
import { toPar, type Round } from './round';
import type { Sky } from './sky';

export type TourKind = 'npc' | 'day' | 'week' | 'host';
export type Level = 'easy' | 'medium' | 'hard';
export interface TourEvent { id: string; kind: TourKind; /** Against the computer: how good they are. */ level?: Level; /** And the course it belongs to. Those from before every course had its own have none. */ site?: SiteId; name: string; route: Route; opens: number; closes: number; /** Hosted by the owner: everything about it. */ host?: Hosted }
export const HOUR = 3_600_000, DAY = 24 * HOUR, WEEK = 7 * DAY;
/** Computer golfers in each of their tournaments. */ export const FIELD = 48;
/** A card begun before a tournament closed may be finished this long after. The members' prizes wait for that. */ export const LATE: Record<TourKind, number> = { npc: 12 * HOUR, day: HOUR, week: 2 * HOUR, host: 2 * HOUR };
/** How the prizes against the computer are shared, first place first, for three strengths of field. The last of them goes to everyone level on the cut. Until every course had its own these were the three there were. */
export const LEVELS: readonly { level: Level; title: string; name: string; from: number; to: number; prizes: readonly number[] }[] = [
  { level: 'easy', title: 'Easy', name: 'Club Open', from: 18, to: 36, prizes: [430, 280, 200, 180, 150, 130, 120, 110, 100, 100, ...Array<number>(15).fill(80)] },
  { level: 'medium', title: 'Medium', name: 'Amateur Cup', from: 7, to: 17, prizes: [1200, 750, 500, 400, 350, 300, 270, 250, 230, 200, ...Array<number>(5).fill(110), ...Array<number>(10).fill(100)] },
  { level: 'hard', title: 'Hard', name: 'Pro Qualifier', from: 0, to: 4, prizes: [2100, 1300, 900, 700, 600, 500, 450, 400, 350, 300, ...Array<number>(5).fill(200), ...Array<number>(10).fill(140)] },
];
/**
 * Every course has one against the computer, easiest first. The order is how hard it is rated together with how the computer golfers
 * score on it. The harder the course, the better the field, the higher the fee and the bigger the prizes. `plays` is strokes over nine holes, against Palmera.
 */
export const OPENS: readonly { site: SiteId; name: string; level: Level; from: number; to: number; fee: number; prizes: number; plays: number }[] = [
  { site: 3, name: 'Old Harbour Cup', level: 'easy', from: 18, to: 36, fee: 60, prizes: 3000, plays: -3.4 },
  { site: 0, name: 'Palm Coast Open', level: 'easy', from: 14, to: 30, fee: 90, prizes: 3900, plays: 0 },
  { site: 5, name: 'Tall Pines Classic', level: 'medium', from: 10, to: 22, fee: 120, prizes: 4900, plays: -1.9 },
  { site: 1, name: 'Clifftop Trophy', level: 'medium', from: 7, to: 17, fee: 150, prizes: 6000, plays: -0.4 },
  { site: 2, name: 'Blossom Invitational', level: 'medium', from: 4, to: 12, fee: 200, prizes: 7200, plays: 0 },
  { site: 4, name: 'Great Heron Championship', level: 'hard', from: 1, to: 8, fee: 250, prizes: 8500, plays: 0.5 },
  { site: 6, name: 'Iron Crown', level: 'hard', from: 0, to: 4, fee: 300, prizes: 10_000, plays: 0.6 },
];
export const openOf = (e: { site?: SiteId }) => OPENS.find((o) => o.site === e.site);
/** What the owner may change about each of them. `prizes` is everything there is to win against the computer, or what is in the members' pool before anybody pays; `skill` is strokes over nine holes, more for worse golfers. */
export type Board = Level | `c${SiteId}` | 'day' | 'week';
export interface TourRules { fee: number; tries: number; prizes: number; skill: number }
export const TOUR_RULES: Record<Board, TourRules> = { easy: { fee: 60, tries: 2, prizes: 3000, skill: 0 }, medium: { fee: 150, tries: 2, prizes: 6000, skill: 0 }, hard: { fee: 300, tries: 2, prizes: 10_000, skill: 0 }, day: { fee: 100, tries: 1, prizes: 500, skill: 0 }, week: { fee: 300, tries: 3, prizes: 2000, skill: 0 }, ...(Object.fromEntries(OPENS.map((o) => [`c${o.site}`, { fee: o.fee, tries: 2, prizes: o.prizes, skill: 0 }])) as Record<`c${SiteId}`, TourRules>) };
export const boardOf = (e: { kind: TourKind; level?: Level; site?: SiteId }): Board => (e.site !== undefined ? `c${e.site}` : e.level ?? (e.kind as 'day'));
let book: { at: number; v: Record<string, number> }[] = [];
/** The owner's numbers since each time they were changed, as `tour:easy:fee`. A tournament goes by those of when it opened, from beginning to end. */
export function setTourBook(b: typeof book): void { book = [...b].sort((x, y) => y.at - x.at); fields.clear(); }
export function rulesFor(e: TourEvent): TourRules {
  if (e.host) return { fee: e.host.fee, tries: e.host.tries, prizes: e.host.prizes, skill: 0 };
  const k = boardOf(e), v = book.find((x) => x.at <= e.opens)?.v ?? {}, of = (n: keyof TourRules) => v[`tour:${k}:${n}`] ?? TOUR_RULES[k][n]; return { fee: of('fee'), tries: of('tries'), prizes: of('prizes'), skill: of('skill') };
}
/** Out of reach for longer than this and a round counts as left. */ export const BACK_IN = 15 * 60_000;
/** Every try has a card of its own: the first goes by the tournament's id, later ones by `id~2`, `id~3`. */
export const cardKey = (id: string, n: number): string => (n > 1 ? `${id}~${n}` : id);
export const tryOf = (key: string): number => Number(/~([2-9])$/.exec(key)?.[1] ?? 1);
export const levelOf = (l: Level) => LEVELS.find((x) => x.level === l)!;
/** The first Monday of the world clock, so weeks begin on one. */ const MONDAY = 4 * DAY;
const dateOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** From this day on, and the week it is in, the members' go round the courses. Before, they were all at Palmera. */ export const ROUND_FROM = Date.parse('2027-01-01T00:00:00Z');
/** The order they are visited in: no two hard ones in a row. */ const TOUR: readonly SiteId[] = [1, 5, 4, 0, 6, 3, 2];
function make(kind: TourKind, opens: number, slot = 0): TourEvent {
  const n = Math.round(opens / DAY), date = dateOf(opens), turn = (k: number) => TOUR[((k % 7) + 7) % 7];
  if (kind === 'npc') { const { site, level, name } = OPENS[slot]; return { id: `npc-${date}-c${site}`, kind, level, site, name, route: SITES[site].nines[(n + site) % 2], opens, closes: opens + DAY }; }
  // Seven days, seven courses, and the other nine of each the next time round.
  if (kind === 'day') { const k = n - Math.round(ROUND_FROM / DAY); return { id: `day-${date}`, kind, name: 'Daily Cup', route: k < 0 ? (n % 2 ? 'front' : 'back') : SITES[turn(k)].nines[Math.floor(k / 7) % 2], opens, closes: opens + DAY }; }
  const k = Math.floor((opens + WEEK - 1 - ROUND_FROM) / WEEK); return { id: `week-${date}`, kind, name: 'Weekly Cup', route: k < 0 ? 'full' : SITES[turn(k * 3 + 2)].eighteen, opens, closes: opens + WEEK };
}
/** One of the three there were a day before every course had its own. Cards begun in them are still finished. */
const older = (opens: number, slot: number): TourEvent => ({ id: `npc-${dateOf(opens)}-${slot}`, kind: 'npc', level: LEVELS[slot].level, name: LEVELS[slot].name, route: (Math.round(opens / DAY) + slot) % 2 ? 'back' : 'front', opens, closes: opens + DAY });
/** What is on at this moment: against the computer on each course, easiest first, then the members' of the day and of the week. */
export function eventsAt(ms: number): TourEvent[] {
  const day = Math.floor(ms / DAY) * DAY; return [...OPENS.map((_, i) => make('npc', day, i)), make('day', day), make('week', Math.floor((ms - MONDAY) / WEEK) * WEEK + MONDAY)];
}
// ---------------------------------------------------------------- hosted by the owner
export interface Hosted { id: string; /** When it was set up. */ at: number; name: string; route: Route; opens: number; closes: number; /** In the pool before anybody pays. */ prizes: number; fee: number; tries: number; /** How many share the pool. */ winners: number; sky: Sky; /** The owner's own words about it. */ word?: string; /** Called off, and when. */ off?: number }
/** How long one can be, how far ahead it can be set, and how many there can be at a time. */ export const HOST_LEAST = HOUR / 2, HOST_MOST = 31 * DAY, HOST_AHEAD = 90 * DAY, HOSTED_MOST = 10;
/** One that has closed stays on the page this long. */ export const HOST_SHOWN = 2 * DAY;
let hosts: readonly Hosted[] = [];
export function setHosted(l: readonly Hosted[]): void { hosts = l; }
const hostEvent = (h: Hosted): TourEvent => ({ id: h.id, kind: 'host', name: h.name, route: h.route, opens: h.opens, closes: h.closes, host: h });
/** Everything hosted that is coming, on, or only just over, the first to close first. */
export const hostedAt = (ms: number): TourEvent[] => hosts.filter((h) => !h.off && ms < h.closes + HOST_SHOWN).map(hostEvent).sort((a, b) => a.closes - b.closes);
/** What everybody is told about one. */ export interface Told { id: string; name: string; route: Route; opens: number; closes: number; prizes: number; fee: number; /** Open now. */ on: boolean; word?: string }
export const toldOf = (h: Hosted, ms: number): Told => ({ id: h.id, name: h.name, route: h.route, opens: h.opens, closes: h.closes, prizes: h.prizes, fee: h.fee, on: ms >= h.opens, ...(h.word ? { word: h.word } : {}) });
/** The event an id stands for, or null if it never was one. */
export function eventOf(id: unknown): TourEvent | null {
  if (typeof id !== 'string') return null; if (id.startsWith('host-')) { const h = hosts.find((x) => !x.off && x.id === id.split('~')[0]); return h ? hostEvent(h) : null; } const m = /^(npc|day|week)-(\d{4}-\d\d-\d\d)(?:-(c?[0-6]))?(?:~[2-9])?$/.exec(id); if (!m) return null;
  const at = Date.parse(`${m[2]}T00:00:00Z`); if (!Number.isFinite(at)) return null; if (m[1] === 'npc' && /^[0-2]$/.test(m[3] ?? '')) return dateOf(at) === m[2] ? older(at, Number(m[3])) : null; return eventsAt(at).find((x) => x.id === id.split('~')[0]) ?? null;
}
/** The one of the same kind before, and the one after. */
const like = (e: TourEvent, ms: number): TourEvent => eventsAt(ms).find((x) => x.kind === e.kind && x.site === e.site)!;
export const beforeEvent = (e: TourEvent): TourEvent => like(e, e.opens - 1), afterEvent = (e: TourEvent): TourEvent => like(e, e.closes);
/** A card may still be played on. Nobody new gets into one of the older kind. */
export const stillOpen = (e: TourEvent, ms: number, started: boolean): boolean => (started || e.kind !== 'npc' || e.site !== undefined) && ms >= e.opens && ms < e.closes + (started ? LATE[e.kind] : 0);

/** Tournaments are mostly played on testing days. The easy one is kinder. */
export function skyOf(e: TourEvent): Sky {
  if (e.host) return e.host.sky;
  let h = 11; for (const c of e.id) h = (Math.imul(h, 33) ^ c.charCodeAt(0)) >>> 0; const r = dice(h), k = (r(), r()), l: [Sky, number][] = e.level === 'easy' ? [['sunny', 0.35], ['windy', 0.3], ['rain', 0.2], ['storm', 0.15]] : [['cloudy', 0.15], ['windy', 0.35], ['rain', 0.25], ['storm', 0.25]];
  let sum = 0; for (const [s, p] of l) if (k < (sum += p)) return s; return 'windy';
}

// ---------------------------------------------------------------- the computer golfers
export interface Rival { seed: number; name: string; handicap: number; /** Strokes on each hole of the route, in order. */ scores: number[] }
const fields = new Map<string, Rival[]>();
/** Who plays, and what they shoot. The server lets out only as many holes as the player has finished. */
export function fieldOf(e: TourEvent, n = 1): Rival[] {
  const key = cardKey(e.id, n), skill = rulesFor(e).skill, had = fields.get(key); if (had) return had; let h = 7; for (const c of key) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0; const r = dice(h), bell = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  const { first, last } = ROUTES[e.route], cards = CARDS.slice(first, last + 1), taken = new Set<string>(), out: Rival[] = [], { from, to } = openOf(e) ?? levelOf(e.level!), plays = openOf(e)?.plays ?? 0;
  while (out.length < FIELD) {
    const seed = Math.floor(r() * 2 ** 31), p = botPerson(seed), name = `${p.name} ${'ABCDFGHJKLMNPRSTWYZ'[Math.floor(r() * 19)]}.`; if (p.handicap < from || p.handicap > to || taken.has(name)) continue;
     taken.add(name);
    // Over nine holes they are about 2 over at handicap 5, 10 over at 18 and 17 over at 27, as when they are met on the course.
    const over = (p.handicap * 0.63 - 1.1 + plays + skill) / 9, form = bell() * 0.08;
    out.push({ seed, name, handicap: p.handicap, scores: cards.map((c) => Math.max(c.par === 5 ? 3 : 2, c.par + Math.max(c.par === 5 ? -2 : -1, Math.min(c.par, Math.round(over + form + bell() * 0.75))))) });
  }
  if (fields.size > 60) fields.clear(); fields.set(key, out); return out;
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
export const paidPlaces = (e: Pick<TourEvent, 'kind' | 'host'>, n: number): number => (e.kind === 'npc' ? Math.ceil(n / 2) : Math.min(e.host?.winners ?? SHARES[e.kind === 'day' ? 'day' : 'week'].length, n));
/** The score to par that is just good enough to be paid as things stand, or null with nobody in. */
export const cutOf = (e: Pick<TourEvent, 'kind' | 'host'>, l: Standing[]): number | null => (l.length ? l[paidPlaces(e, l.length) - 1].par : null);
const tens = (n: number) => Math.round(n / 10) * 10;
/** Everything there is to win, with so many coins paid in fees. */
export const poolOf = (e: TourEvent, taken: number): number => (e.kind === 'npc' ? rulesFor(e).prizes : rulesFor(e).prizes + taken);
/** The prizes in order of place: `n` cards handed in by `entered` members, who paid `taken` coins between them. */
export function prizes(e: TourEvent, n: number, entered: number, taken = entered * rulesFor(e).fee): readonly number[] {
  if (e.kind === 'npc') { const l = levelOf(e.level!).prizes, k = rulesFor(e).prizes / TOUR_RULES[e.level!].prizes; return k === 1 ? l : l.map((p) => tens(p * k)); } if (!n || entered < ENTRANTS_MIN) return [];
  return SHARES[e.kind === 'day' ? 'day' : 'week'][paidPlaces(e, n) - 1].map((x) => tens(x * poolOf(e, taken)));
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
  id: string; kind: TourKind; level?: Level; site?: SiteId; name: string; route: Route; /** Where the next of the members' is played. */ next?: Route; sky: Sky; opens: number; closes: number; /** Hosted: how many share the pool, and the owner's words. */ winners?: number; word?: string; /** How many tries there are, and how many this member has used. */ tries: number; used: number; /** Coins to be won as things stand, and how they would be shared. */ pool: number; prizes: readonly number[]; fee: number; /** Members who have paid to enter. */ entered: number; /** On the leaderboard. */ players: number; places: number;
  board: Standing[]; /** This member's own card: the one being played, or else their best. */ mine: { thru: number; par: number; done: boolean; place: number; coins: number | null; /** Picked up too often to be placed. */ out?: true; /** Left in the middle, so it does not count. */ void?: true } | null; /** The best of the last one. */ last: { name: string; par: number }[];
}
/** The leaderboard while playing. */
export interface TourNow { id: string; kind: TourKind; name: string; closes: number; /** The leaders, and whoever is looking. */ board: Standing[]; players: number; places: number; cut: number | null; out?: true; /** Finished: what it paid, or null while others can still change it. */ paid?: number | null; done?: boolean; /** Tries left after this one. */ more?: number; /** Leaving in the middle ends this try. */ strict?: true }
