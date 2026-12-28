/** Every number the owner of the game may change while it runs: what a club is good for, what things cost, what golf pays. The server keeps only what differs from how the game was made. */
import { BRANDS, KINDS, LEAST, MODELS, MOST, OWNER_BRAND, OWNER_MODELS, OWNER_MOST, brandOf, setStats, statsFor, type Model, type Stats } from './gear';
import { SHELF, SLOTS, STUFF_SLOTS, clubItem, itemId, itemOf, madePrice, priceKey, setPrices } from './shop';

export type Values = Record<string, number>;
export type Page = 'clubs' | 'shop' | 'earn' | 'tour';
export interface Knob { key: string; page: Page; /** The heading it stands under. */ part: string; name: string; /** As the game was made. */ base: number; min: number; max: number; step: number }
export interface Change { at: number; what: { key: string; from: number; to: number }[] }

const stat = (m: Model, most: number): Knob[] => statsFor(m.kind).map(([k, name]) => ({ key: `stat:${m.id}:${k}`, page: 'clubs', part: m.id, name, base: m.stats[k], min: LEAST, max: most, step: 1 }));
const price = (id: string, part: string, name: string): Knob => ({ key: `price:${priceKey(id)}`, page: 'shop', part, name, base: madePrice(id), min: 0, max: 100_000, step: 10 });
export const KNOBS: readonly Knob[] = [
  ...OWNER_MODELS.flatMap((m) => stat(m, OWNER_MOST)), ...MODELS.flatMap((m) => stat(m, MOST)),
  ...KINDS.flatMap(([k, name]) => MODELS.filter((m) => m.kind === k).map((m) => price(clubItem(m.id), name, `${brandOf(m.brand).name} ${m.name}`))),
  ...[...SLOTS, ...STUFF_SLOTS].flatMap(([s, title]) => { const seen = new Set<string>(); return SHELF[s].styles.flatMap(([style, name]) => { const id = itemId(s, style, SHELF[s].colours[0]), key = priceKey(id); if (seen.has(key) || !itemOf(id)) return []; seen.add(key); return [price(id, title, name)]; }); }),
];
const byKey = new Map(KNOBS.map((k) => [k.key, k]));
export const knobOf = (key: string): Knob | undefined => byKey.get(key);
/** Only numbers that exist, inside their limits, and different from how the game was made. */
export function cleanValues(v: unknown): Values {
  const out: Values = {}; for (const [key, n] of Object.entries((v ?? {}) as Record<string, unknown>)) { const k = byKey.get(key); if (!k || typeof n !== 'number' || !Number.isFinite(n)) continue; const to = Math.min(k.max, Math.max(k.min, Math.round(n / k.step) * k.step)), at = Math.round(to * 100) / 100; if (at !== k.base) out[key] = at; } return out;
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
  setStats(stats); setPrices(prices);
}
export const makerPages = [OWNER_BRAND, ...BRANDS];
