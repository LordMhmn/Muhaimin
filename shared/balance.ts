/** Every number the owner of the game may change while it runs: what a club is good for, what things cost, what golf pays. The server keeps only what differs from how the game was made. */
import { BRANDS, KINDS, LEAST, MODELS, MOST, OWNER_BRAND, OWNER_MODELS, OWNER_MOST, brandOf, setStats, statsFor, type Model, type Stats } from './gear';
import { PAY, setPay, type Pay } from './rewards';
import { OPENS, TOUR_RULES, type Board, type TourRules } from './tour';
import { SITES } from './course';
import { SHELF, SLOTS, STUFF_SLOTS, clubItem, itemId, itemOf, madePrice, priceKey, setPrices } from './shop';

export type Values = Record<string, number>;
export type Page = 'clubs' | 'shop' | 'earn' | 'tour';
export interface Knob { key: string; page: Page; /** The heading it stands under. */ part: string; name: string; /** As the game was made. */ base: number; min: number; max: number; step: number }
export interface Change { at: number; what: { key: string; from: number; to: number }[]; /** Changed at the same time, but too many to list. */ more?: number }

const stat = (m: Model, most: number): Knob[] => statsFor(m.kind).map(([k, name]) => ({ key: `stat:${m.id}:${k}`, page: 'clubs', part: m.id, name, base: m.stats[k], min: LEAST, max: most, step: 1 }));
const price = (id: string, part: string, name: string): Knob => ({ key: `price:${priceKey(id)}`, page: 'shop', part, name, base: madePrice(id), min: 0, max: 100_000, step: 5 });
const paid = (key: string, part: string, name: string, base: number): Knob => ({ key: `pay:${key}`, page: 'earn', part, name, base, min: 0, max: 10_000, step: 5 });
const LINES = [['finish', 'Finish the round'], ['beat', 'Beat the computer golfers, or other members'], ['under', 'Finish under par'], ['record', 'Your best round under par']] as const;
const TOURS: [Board, string][] = [...OPENS.map((o): [Board, string] => [`c${o.site}`, `${SITES[o.site].name} Open, against the computer`]), ['day', 'Daily Cup'], ['week', 'Weekly Cup']];
const tour = (b: Board, part: string): Knob[] => { const npc = b !== 'day' && b !== 'week', k = (n: keyof TourRules, name: string, min: number, max: number, step: number): Knob => ({ key: `tour:${b}:${n}`, page: 'tour', part, name, base: TOUR_RULES[b][n], min, max, step });
  return [k('fee', 'Entry fee', 0, 10_000, 10), k('prizes', npc ? 'All the prizes together' : 'In the pool before anybody pays', 0, 200_000, 100), k('tries', 'Tries each', 1, 9, 1), ...(npc ? [k('skill', 'Strokes added to the golfers’ scores', -6, 9, 0.5)] : [])]; };
/** What goes by one price wherever it hangs is listed once: a cover fits any club, a bag's second colour costs the same as its trim, and bags go by their kind. */
function shelves(): Knob[] {
  const seen = new Set<string>(), CUTS: Record<string, string> = { staff: 'Tour bags', stand: 'Stand bags' }; return [...SLOTS, ...STUFF_SLOTS].flatMap(([s, title]) => SHELF[s].styles.flatMap(([style, name]) => {
    const id = itemId(s, style, SHELF[s].colours[0]), key = priceKey(id); if (seen.has(key) || !itemOf(id)) return []; seen.add(key); const head = s.startsWith('head'), part = s === 'panel', cut = s === 'bag' || part ? CUTS[key.split(':')[1]] : undefined;
    return [price(id, head ? 'Headcovers' : part ? 'Bag parts, each colour' : title, cut ?? name)];
  }));
}
export const KNOBS: readonly Knob[] = [
  ...OWNER_MODELS.flatMap((m) => stat(m, OWNER_MOST)), ...MODELS.flatMap((m) => stat(m, MOST)),
  ...KINDS.flatMap(([k, name]) => MODELS.filter((m) => m.kind === k).map((m) => price(clubItem(m.id), name, `${brandOf(m.brand).name} ${m.name}`))),
  ...shelves(),
  ...LINES.flatMap(([k, name]) => [paid(`${k}:0`, 'Nine holes', name, PAY[k][0]), paid(`${k}:1`, 'Eighteen holes', name, PAY[k][1])]).sort((a, b) => b.part.localeCompare(a.part)), paid('first:0', 'Every day', 'First round of the day, on top', PAY.first), ...['Easy goal', 'Medium goal', 'Hard goal'].map((n, i) => paid(`goals:${i}`, 'Every day', n, PAY.goals[i])),
  ...TOURS.flatMap(([b, part]) => tour(b, part)),
];
const byKey = new Map(KNOBS.map((k) => [k.key, k]));
export const knobOf = (key: string): Knob | undefined => byKey.get(key);
/** Only numbers that exist, inside their limits, and different from how the game was made. */
export function cleanValues(v: unknown): Values {
  const out: Values = {}; for (const [key, n] of Object.entries((v ?? {}) as Record<string, unknown>)) { const k = byKey.get(key); if (!k || typeof n !== 'number' || !Number.isFinite(n) || n === k.base) continue; const to = Math.min(k.max, Math.max(k.min, Math.round(n / k.step) * k.step)), at = Math.round(to * 100) / 100; if (at !== k.base) out[key] = at; } return out;
}
let now: Values = {};
export const valueOf = (key: string): number => now[key] ?? byKey.get(key)?.base ?? 0;
/** Puts the owner's numbers to work, here in the browser or on the server. */
export function applyBalance(v: unknown): void {
  now = cleanValues(v); const stats: Record<string, Stats> = {}, prices: Values = {};
  for (const [key, n] of Object.entries(now)) {
    const [what, a, b] = key.split(':');
    if (what === 'stat') { const m = [...OWNER_MODELS, ...MODELS].find((x) => x.id === a)!; (stats[a] ??= { ...m.stats })[b as keyof Stats] = n; } else if (what === 'price') prices[key.slice(6)] = n;
  }
  const p = (k: string, n: number) => valueOf(`pay:${k}:${n}`), two = (k: string) => [p(k, 0), p(k, 1)] as const; setPay({ finish: two('finish'), beat: two('beat'), under: two('under'), record: two('record'), first: p('first', 0), goals: [p('goals', 0), p('goals', 1), p('goals', 2)] } satisfies Pay);
  setStats(stats); setPrices(prices);
}
/** A number in words, for the list of changes. */
export function knobText(key: string): string {
  const k = byKey.get(key); if (!k) return key; if (k.page !== 'clubs') return `${k.part}: ${k.name}`; const m = [...OWNER_MODELS, ...MODELS].find((x) => x.id === k.part)!; return `${brandOf(m.brand).name} ${m.name}, ${k.name.toLowerCase()}`;
}
export const makerPages = [OWNER_BRAND, ...BRANDS];
