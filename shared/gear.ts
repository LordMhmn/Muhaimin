/** The brands on the shelf, their clubs, and what each one does to a shot. Everybody starts with the club's own set, which is average at everything. */
import type { Club, ClubKind } from './clubs';

export const KINDS = [['driver', 'Drivers', 'Driver'], ['wood', 'Woods', '3 and 5 wood'], ['hybrid', 'Hybrids', '4 hybrid'], ['iron', 'Irons', '4 to 9 iron'], ['wedge', 'Wedges', 'Pitching and sand wedge'], ['putter', 'Putters', 'Putter']] as const satisfies readonly (readonly [ClubKind, string, string])[];
export type BrandId = 'tailor' | 'pong' | 'tight' | 'faraway' | 'komodo' | 'mizumi';
/** Out of ten; the house set is five all round. */
export interface Stats { distance: number; forgiveness: number; height: number; spin: number; shaping: number }
export type Stat = keyof Stats;
export const HOUSE = 5;
export const STATS: readonly (readonly [Stat, string, string])[] = [
  ['distance', 'Distance', 'How far a full swing carries.'], ['forgiveness', 'Forgiveness', 'How little a poor swing costs.'], ['height', 'Height', 'How high the ball flies and how steeply it lands.'],
  ['spin', 'Spin', 'How quickly it stops.'], ['shaping', 'Shaping', 'How much it curves, meant or not.'],
];
/** A putter has only three things to be good at. */
export const PUTTER_STATS: readonly (readonly [Stat, string, string])[] = [['forgiveness', 'Line', 'How straight it starts from an uneven stroke.'], ['spin', 'Pace', 'How little pace a poor strike loses.'], ['distance', 'Reach', 'How far a full stroke rolls. Less reach makes short putts easier to judge.']];
export const statsFor = (kind: ClubKind) => (kind === 'putter' ? PUTTER_STATS : STATS);

export interface Brand { id: BrandId; name: string; line: string; motto: string; accent: string; /** Crown and cavity. */ body: string; /** Good at, and what it gives up. */ sells: string; base: Stats; best: Record<string, Stat> }
export const BRANDS: Brand[] = [
  { id: 'tailor', name: 'TailorMate', line: 'Qi-Wow 10', motto: 'Made to measure. Swung to pieces.', accent: '#3aa0e0', body: '#15181d', sells: 'Fast off the face, but it runs when it lands', base: { distance: 8, forgiveness: 5, height: 5, spin: 3, shaping: 6 }, best: { driver: 'distance' } },
  { id: 'pong', name: 'PONG', line: 'G-Whiz 430', motto: 'It comes back to you.', accent: '#c6e02e', body: '#17191a', sells: 'Forgives nearly anything, except a wish to curve it', base: { distance: 4, forgiveness: 8, height: 6, spin: 5, shaping: 3 }, best: { hybrid: 'forgiveness', putter: 'forgiveness' } },
  { id: 'tight', name: 'Tightlist', line: 'T-SAR', motto: 'For the serious. Very serious.', accent: '#d8322f', body: '#0e0f11', sells: 'Goes exactly where you send it, good or bad', base: { distance: 4, forgiveness: 3, height: 5, spin: 7, shaping: 8 }, best: { wedge: 'spin' } },
  { id: 'faraway', name: 'Faraway', line: 'Paradime', motto: 'Brother, can you spare ten metres?', accent: '#d6ab58', body: '#14263f', sells: 'High and long, and hard to stop or bend', base: { distance: 7, forgiveness: 6, height: 8, spin: 3, shaping: 3 }, best: { wood: 'height' } },
  { id: 'komodo', name: 'Komodo', line: 'DS-Addict', motto: 'Slow walk. Fast bite.', accent: '#8a5be0', body: '#1a1622', sells: 'The longest of all, flat and hard to hold', base: { distance: 9, forgiveness: 4, height: 3, spin: 4, shaping: 7 }, best: { iron: 'distance' } },
  { id: 'mizumi', name: 'Mizumi', line: 'JPEG 925', motto: 'Nothing feels like it. We asked.', accent: '#7fc4d6', body: '#1c3a63', sells: 'Soft and grippy, at the price of a few metres', base: { distance: 3, forgiveness: 5, height: 6, spin: 9, shaping: 4 }, best: { iron: 'spin' } },
];
/** Each brand makes two of everything: one that helps, one for people who think they need no help. */
export type Cut = 'max' | 'tour';
const NAMES: Record<BrandId, Partial<Record<ClubKind, [max: string, tour: string]>>> = {
  tailor: { wedge: ['Milled Grime Wide', 'Milled Grime Tour'], putter: ['Arachnid X', 'Soto-Voce'], iron: ['Qi-Wow Irons', 'P-790-ish'] },
  pong: { wedge: ['Hang Glider Wide', 'Hang Glider S'], putter: ['Oslo-Motion', 'Answer Me 2'], iron: ['G-Whiz Irons', 'Blueprint Blank'] },
  tight: { wedge: ['Oakey Dokey K', 'Oakey Dokey T'], putter: ['Spotty Cam Phantom', 'Spotty Cam Newpart'], iron: ['T-350 Excuses', 'T-100 Percent'] },
  faraway: { wedge: ['Jaws Dropper Full', 'Jaws Dropper Raw'], putter: ['Oddity Two-Ball-ish', 'Oddity Ai-Yo One'], iron: ['Paradime Irons', 'Apex-ish Pro'] },
  komodo: { wedge: ['Snakebite Wide', 'Snakebite Fang'], putter: ['King Dragon Mallet', 'King Dragon Blade'], iron: ['DS-Addict Irons', 'King Tour Bus'] },
  mizumi: { wedge: ['T-26 Splash', 'T-26 Whisper'], putter: ['M-Crafty OMOI-gosh', 'M-Crafty Blade'], iron: ['JPEG 925 Hot', 'MP-3 Blades'] },
};
export interface Model { id: string; brand: BrandId; kind: ClubKind; cut: Cut; name: string; stats: Stats }
const ten = (n: number) => Math.max(1, Math.min(10, n));
export const MODELS: Model[] = BRANDS.flatMap((b) => KINDS.flatMap(([kind, , ]) => (['max', 'tour'] as const).map((cut, i): Model => {
  const s = { ...b.base }, by = (d: Partial<Stats>) => { for (const [k, v] of Object.entries(d)) s[k as Stat] += v; }; by(cut === 'max' ? { forgiveness: 2, height: 1, spin: -1, shaping: -2 } : { forgiveness: -2, height: -1, spin: 1, shaping: 2 });
  if (b.best[kind]) s[b.best[kind]]++; for (const k of Object.keys(s) as Stat[]) s[k] = ten(s[k]);
  return { id: `${b.id}-${kind}-${cut}`, brand: b.id, kind, cut, name: NAMES[b.id][kind]?.[i] ?? `${b.line} ${cut === 'max' ? 'Max' : 'Tour'}`, stats: s };
})));
const byId = new Map(MODELS.map((m) => [m.id, m]));
export const modelOf = (id: string | undefined): Model | undefined => (id ? byId.get(id) : undefined);
export const brandOf = (id: BrandId): Brand => BRANDS.find((b) => b.id === id)!;
/** Which model fills each part of the bag; what is missing comes from the house set. */
export type Kit = Partial<Record<ClubKind, string>>;
export function cleanKit(v: unknown): Kit { const o = (v ?? {}) as Record<string, unknown>, out: Kit = {}; for (const [k] of KINDS) { const m = typeof o[k] === 'string' ? byId.get(o[k]) : undefined; if (m?.kind === k) out[k] = m.id; } return out; }

/** The club as this model plays it. Every step away from five is a small one: the swing still decides. */
export function tuned(c: Club, m: Model): Club {
  const s = m.stats, d = (k: Stat) => s[k] - HOUSE;
  if (c.kind === 'putter') return { ...c, ballSpeed: c.ballSpeed * (1 + d('distance') * 0.03), forgiveness: Math.max(0.3, Math.min(1.15, c.forgiveness + d('forgiveness') * 0.07)), pace: d('spin') * 0.012 };
  return { ...c, ballSpeed: c.ballSpeed * (1 + d('distance') * 0.007), forgiveness: Math.max(0, Math.min(0.95, c.forgiveness + d('forgiveness') * 0.06)), launchDeg: c.launchDeg * (1 + d('height') * 0.022), backspin: c.backspin * (1 + d('spin') * 0.028), bend: 1 + d('shaping') * 0.06 };
}
