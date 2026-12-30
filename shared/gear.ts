/** The brands on the shelf, their clubs, and what each one does to a shot. Everybody starts with the club's own set, which anything bought is better than, at everything. */
import type { Club, ClubId, ClubKind } from './clubs';

export const KINDS = [['driver', 'Drivers', 'Driver'], ['wood', 'Woods', '3, 5 and 7 wood'], ['hybrid', 'Hybrids', '3, 4 and 5 hybrid'], ['iron', 'Irons', '4 to 9 iron'], ['wedge', 'Wedges', 'Pitching, gap, sand and lob wedge'], ['putter', 'Putters', 'Putter']] as const satisfies readonly (readonly [ClubKind, string, string])[];
export type BrandId = 'tailor' | 'pong' | 'tight' | 'faraway' | 'komodo' | 'mizumi' | 'wilsown' | 'tacomo' | 'cleave' | 'shrixon' | 'pxxl' | 'hohma' | 'owner';
/** What a brand asks for its name: a first set, a good one, or the best. */
export type Tier = 'value' | 'tour' | 'premium';
/** Out of ten; the house set has the least of everything. */
export interface Stats { distance: number; forgiveness: number; height: number; spin: number; shaping: number }
export type Stat = keyof Stats;
export const HOUSE = 2;
/** Nothing on sale is worse than this at anything. The owner may go further with his own set than any shop does. */
export const LEAST = 3, MOST = 10, OWNER_MOST = 100;
/** Up to here the owner's clubs get better the way a bought one does. Past it they stop being golf clubs, and nothing they do counts for anything. */ const SANE = 15;
export const STATS: readonly (readonly [Stat, string, string])[] = [
  ['distance', 'Distance', 'How far a full swing carries.'], ['forgiveness', 'Forgiveness', 'How little a poor swing costs.'], ['height', 'Height', 'How high the ball flies and how steeply it lands.'],
  ['spin', 'Spin', 'How quickly it stops.'], ['shaping', 'Shaping', 'How much it curves, meant or not.'],
];
/** A putter has only three things to be good at. */
export const PUTTER_STATS: readonly (readonly [Stat, string, string])[] = [['forgiveness', 'Line', 'How straight it starts from an uneven stroke.'], ['spin', 'Pace', 'How little pace a poor strike loses.'], ['distance', 'Reach', 'How far a full stroke rolls. Less reach makes short putts easier to judge.']];
export const statsFor = (kind: ClubKind) => (kind === 'putter' ? PUTTER_STATS : STATS);

export interface Brand { id: BrandId; name: string; line: string; motto: string; accent: string; /** Crown and cavity. */ body: string; /** Good at, and what it gives up. */ sells: string; tier: Tier; base: Stats; best: Record<string, Stat> }
export const BRANDS: Brand[] = [
  { id: 'tailor', name: 'TailorMate', line: 'Qi-Wow 10', motto: 'Made to measure. Swung to pieces.', accent: '#3aa0e0', body: '#15181d', sells: 'Fast off the face, but it runs when it lands', tier: 'tour', base: { distance: 8, forgiveness: 5, height: 5, spin: 3, shaping: 6 }, best: { driver: 'distance' } },
  { id: 'pong', name: 'PONG', line: 'G-Whiz 430', motto: 'It comes back to you.', accent: '#c6e02e', body: '#17191a', sells: 'Forgives nearly anything, except a wish to curve it', tier: 'tour', base: { distance: 4, forgiveness: 8, height: 6, spin: 5, shaping: 3 }, best: { hybrid: 'forgiveness', putter: 'forgiveness' } },
  { id: 'tight', name: 'Tightlist', line: 'T-SAR', motto: 'For the serious. Very serious.', accent: '#d8322f', body: '#0e0f11', sells: 'Goes exactly where you send it, good or bad', tier: 'premium', base: { distance: 5, forgiveness: 4, height: 5, spin: 8, shaping: 8 }, best: { wedge: 'spin' } },
  { id: 'faraway', name: 'Faraway', line: 'Paradime', motto: 'Brother, can you spare ten metres?', accent: '#d6ab58', body: '#14263f', sells: 'High and long, and hard to stop or bend', tier: 'tour', base: { distance: 7, forgiveness: 6, height: 8, spin: 3, shaping: 3 }, best: { wood: 'height' } },
  { id: 'komodo', name: 'Komodo', line: 'DS-Addict', motto: 'Slow walk. Fast bite.', accent: '#8a5be0', body: '#1a1622', sells: 'The longest of all, flat and hard to hold', tier: 'tour', base: { distance: 9, forgiveness: 4, height: 3, spin: 4, shaping: 7 }, best: { iron: 'distance' } },
  { id: 'mizumi', name: 'Mizumi', line: 'JPEG 925', motto: 'Nothing feels like it. We asked.', accent: '#7fc4d6', body: '#1c3a63', sells: 'Soft and grippy, at the price of a few metres', tier: 'tour', base: { distance: 3, forgiveness: 5, height: 6, spin: 9, shaping: 4 }, best: { iron: 'spin' } },
  { id: 'wilsown', name: 'Wilsown', line: 'Dyna-Pour', motto: 'Your dad had these. He was right.', accent: '#f0d9a0', body: '#7d1720', sells: 'Honest, straight and easy to like', tier: 'value', base: { distance: 4, forgiveness: 6, height: 5, spin: 4, shaping: 4 }, best: { driver: 'forgiveness' } },
  { id: 'tacomo', name: 'Tacomo', line: '101 Salsa', motto: 'Sold direct. Extra guac.', accent: '#2c8f6f', body: '#d6d0c0', sells: 'A soft strike that likes to curve', tier: 'value', base: { distance: 4, forgiveness: 5, height: 4, spin: 5, shaping: 6 }, best: { iron: 'shaping' } },
  { id: 'cleave', name: 'Cleavelawn', line: 'Launcher Lunch', motto: 'Get it up. Get it down.', accent: '#ff7a2f', body: '#23282e', sells: 'Up in the air at once, and it stays where it lands', tier: 'value', base: { distance: 3, forgiveness: 5, height: 7, spin: 6, shaping: 3 }, best: { wedge: 'spin' } },
  { id: 'shrixon', name: 'Shrixon', line: 'ZX-Huh 7', motto: 'Zed. Ex. Huh?', accent: '#52e0c0', body: '#0f3b38', sells: 'A bit of everything, and no bad habits', tier: 'tour', base: { distance: 6, forgiveness: 5, height: 5, spin: 6, shaping: 5 }, best: { hybrid: 'distance' } },
  { id: 'pxxl', name: 'PXXL', line: '0311-ish Gen 12', motto: 'If you have to ask, you can not.', accent: '#c3c8cf', body: '#0b0c0d', sells: 'Long and forgiving at once. The bill explains it', tier: 'premium', base: { distance: 9, forgiveness: 7, height: 6, spin: 4, shaping: 5 }, best: { driver: 'distance' } },
  { id: 'hohma', name: 'Hohma', line: 'Beres Witness', motto: 'Five stars. One swing.', accent: '#e2b755', body: '#120d08', sells: 'Light, high and soft, for swings that never hurry', tier: 'premium', base: { distance: 7, forgiveness: 6, height: 8, spin: 7, shaping: 4 }, best: { iron: 'height' } },
];
/** Jon's own clubs. They are on no shelf, and nobody else can own them; he sets what they do himself. */
export const OWNER_BRAND: Brand = { id: 'owner', name: 'Palmera', line: 'The No. 1', motto: 'Made for one.', accent: '#e6c36a', body: '#0e3327', sells: 'Tuned by the owner', tier: 'premium', base: { distance: 8, forgiveness: 8, height: 7, spin: 8, shaping: 7 }, best: {} };
/** Everybody the brands had to begin with, whom the first computer golfers swear by. */
export const FOUNDERS: readonly Brand[] = BRANDS.slice(0, 6);
/** Each brand makes two of everything: one that helps, one for people who think they need no help. */
export type Cut = 'max' | 'tour';
const NAMES: Record<Exclude<BrandId, 'owner'>, Partial<Record<ClubKind, [max: string, tour: string]>>> = {
  tailor: { wedge: ['Milled Grime Wide', 'Milled Grime Tour'], putter: ['Arachnid X', 'Soto-Voce'], iron: ['Qi-Wow Irons', 'P-790-ish'] },
  pong: { wedge: ['Hang Glider Wide', 'Hang Glider S'], putter: ['Oslo-Motion', 'Answer Me 2'], iron: ['G-Whiz Irons', 'Blueprint Blank'] },
  tight: { wedge: ['Oakey Dokey K', 'Oakey Dokey T'], putter: ['Spotty Cam Phantom', 'Spotty Cam Newpart'], iron: ['T-350 Excuses', 'T-100 Percent'] },
  faraway: { wedge: ['Jaws Dropper Full', 'Jaws Dropper Raw'], putter: ['Oddity Two-Ball-ish', 'Oddity Ai-Yo One'], iron: ['Paradime Irons', 'Apex-ish Pro'] },
  komodo: { wedge: ['Snakebite Wide', 'Snakebite Fang'], putter: ['King Dragon Mallet', 'King Dragon Blade'], iron: ['DS-Addict Irons', 'King Tour Bus'] },
  mizumi: { wedge: ['T-26 Splash', 'T-26 Whisper'], putter: ['M-Crafty OMOI-gosh', 'M-Crafty Blade'], iron: ['JPEG 925 Hot', 'MP-3 Blades'] },
  wilsown: { wedge: ['Staff Meeting Wide', 'Staff Meeting Tour'], putter: ['Infinite Loop', '8802-ish'], iron: ['Dyna-Pour Irons', 'Staff Meeting Blades'] },
  tacomo: { wedge: ['Skyforger Soft', 'Skyforger Crunchy'], putter: ['Big Burrito', 'Little Burrito'], iron: ['101 Salsa Irons', '301 MBurrito'] },
  cleave: { wedge: ['RTX to the Max', 'RTX Zip-a-dee'], putter: ['Frontline Halo', 'Soft Serve 2'], iron: ['Launcher Lunch Irons', 'Zipcore Blimey'] },
  shrixon: { wedge: ['Z-Starry Wide', 'Z-Starry Raw'], putter: ['Star Destroyer', 'Starlet'], iron: ['ZX-Huh 5', 'ZX-Huh 7 Forged'] },
  pxxl: { wedge: ['Sugar Rush Full', 'Sugar Rush Raw'], putter: ['Battle Ready Bat', 'Battle Ready Blade'], iron: ['0311-ish XP', '0317 Too Much'] },
  hohma: { wedge: ['Five Star Splash', 'Five Star Whisper'], putter: ['Golden Carp', 'Golden Reed'], iron: ['Beres Witness Irons', 'TW Double-You'] },
};
export interface Model { id: string; brand: BrandId; kind: ClubKind; cut: Cut; name: string; stats: Stats }
const ten = (n: number) => Math.max(LEAST, Math.min(MOST, n));
export const MODELS: Model[] = BRANDS.flatMap((b) => KINDS.flatMap(([kind, , ]) => (['max', 'tour'] as const).map((cut, i): Model => {
  const s = { ...b.base }, by = (d: Partial<Stats>) => { for (const [k, v] of Object.entries(d)) s[k as Stat] += v; }; by(cut === 'max' ? { forgiveness: 2, height: 1, spin: -1, shaping: -2 } : { forgiveness: -2, height: -1, spin: 1, shaping: 2 });
  if (b.best[kind]) s[b.best[kind]]++; for (const k of Object.keys(s) as Stat[]) s[k] = ten(s[k]);
  return { id: `${b.id}-${kind}-${cut}`, brand: b.id, kind, cut, name: NAMES[b.id as Exclude<BrandId, 'owner'>][kind]?.[i] ?? `${b.line} ${cut === 'max' ? 'Max' : 'Tour'}`, stats: s };
})));
const OWNER_NAMES: Record<ClubKind, [Cut, string]> = { driver: ['max', 'The No. 1 Driver'], wood: ['max', 'The No. 1 Woods'], hybrid: ['max', 'The No. 1 Hybrids'], iron: ['tour', 'The No. 1 Irons'], wedge: ['tour', 'The No. 1 Wedges'], putter: ['max', 'The No. 1 Putter'] };
export const OWNER_MODELS: Model[] = KINDS.map(([kind]) => ({ id: `owner-${kind}`, brand: 'owner', kind, cut: OWNER_NAMES[kind][0], name: OWNER_NAMES[kind][1], stats: { ...OWNER_BRAND.base } }));
/** A second putter for the owner alone, to have a laugh with: whatever it hits finds the hole. On no shelf, and not one of the clubs that can be tuned. */
export const MAGNET: Model = { id: 'owner-magnet', brand: 'owner', kind: 'putter', cut: 'max', name: 'The Magnet', stats: { ...OWNER_BRAND.base } };
export const OWNER_ITEMS: string[] = [...OWNER_MODELS, MAGNET].map((m) => `club:${m.id}`);
const byId = new Map([...MODELS, ...OWNER_MODELS, MAGNET].map((m) => [m.id, m]));
export const modelOf = (id: string | undefined): Model | undefined => (id ? byId.get(id) : undefined);
export const isOwners = (m: Model | undefined): boolean => m?.brand === 'owner';
export const brandOf = (id: BrandId): Brand => (id === 'owner' ? OWNER_BRAND : BRANDS.find((b) => b.id === id)!);

/** What the owner has changed about any of them; what is not here is as it was made. */
let changed: Record<string, Stats> = {};
export const setStats = (v: Record<string, Stats>): void => { changed = v; };
/** What a model is good for today. */
export const statsOf = (m: Model): Stats => changed[m.id] ?? m.stats;
/** Which model fills each part of the bag; what is missing comes from the house set. */
export type Kit = Partial<Record<ClubKind, string>> & {
  /** The owner's trick putter, carried beside the real one. */ magnet?: true;
  /** The clubs that come along, fourteen at most; the usual ones if it does not say. */ carry?: ClubId[];
  /** What the owner's changes made of these clubs on the day the round began. Only the server writes this, so a round is finished with the clubs it was started with. */ tune?: Partial<Record<ClubKind, Stats>>;
};
/** Only the makers. */
export const makers = (kit: Kit): string[] => KINDS.flatMap(([k]) => kit[k] ?? []);
export function cleanKit(v: unknown): Kit {
  const o = (v ?? {}) as Record<string, unknown>, out: Kit = {}; for (const [k] of KINDS) { const m = typeof o[k] === 'string' ? byId.get(o[k]) : undefined; if (m?.kind === k && m !== MAGNET) out[k] = m.id; } if (o.magnet === true) out.magnet = true;
  const c = cleanCarry(o.carry); if (c) out.carry = c; return out;
}
/** With the stats of today written down, where they are not the ones the club was made with. `was` is the bag of a round already going. */
export function weighed(kit: Kit, was?: Kit): Kit {
  const { tune: _, ...out } = kit as Kit, tune: Kit['tune'] = {}; for (const [k] of KINDS) { const m = modelOf(kit[k]); if (!m) continue; const s = was?.[k] === m.id ? was.tune?.[k] : changed[m.id]; if (s) tune[k] = s; } return Object.keys(tune).length ? { ...out, tune } : out;
}

/** Real golf: no more than fourteen, and one of them is a putter. */
export const BAG_MAX = 14, BAG_MIN = 5;
const ALL_IDS: readonly ClubId[] = ['DR', '3W', '5W', '7W', '3H', '4H', '5H', '4I', '5I', '6I', '7I', '8I', '9I', 'PW', 'GW', 'SW', 'LW', 'PT'];
export const USUAL: readonly ClubId[] = ['DR', '3W', '5W', '4H', '4I', '5I', '6I', '7I', '8I', '9I', 'PW', 'GW', 'SW', 'PT'];
function cleanCarry(v: unknown): ClubId[] | undefined { if (!Array.isArray(v)) return undefined; const l = ALL_IDS.filter((c) => c === 'PT' || v.includes(c)); return l.length >= BAG_MIN && l.length <= BAG_MAX && l.join() !== USUAL.join() ? l : undefined; }
export const carried = (kit?: Kit): readonly ClubId[] => kit?.carry ?? USUAL;

/** The club as this model plays it. Every step up is a small one: the swing still decides. */
const KEYS: Stat[] = ['distance', 'forgiveness', 'height', 'spin', 'shaping'];
function unleashed(c: Club, s: Stats): Club {
  const by = { ...s }; for (const k of KEYS) by[k] = Math.min(SANE, s[k]); const b = tuned(c, by), x = (k: Stat) => Math.max(0, s[k] - SANE), putt = c.kind === 'putter', sure = Math.min(1, x('forgiveness') / 60);
  return { ...b, ballSpeed: b.ballSpeed * (1 + x('distance') * (putt ? 0.015 : 0.016)), forgiveness: x('forgiveness') ? Math.min(4 / 3, Math.max(b.forgiveness, 0.95) + x('forgiveness') * 0.012) : b.forgiveness, sure, launchDeg: putt ? b.launchDeg : b.launchDeg + ((Math.max(4, 42 - b.launchDeg) * x('height')) / (OWNER_MOST - SANE)) * 0.28, backspin: Math.min(26_000, b.backspin * (1 + x('spin') * 0.008 * Math.min(1, Math.max(0.04, (b.launchDeg - 9) / 12)))), ...(putt ? { pace: x('spin') ? 0.07 : b.pace } : { bend: Math.min(1.12, b.bend!) + x('shaping') * 0.01, wild: true }) };
}
export function tuned(c: Club, s: Stats): Club {
  const d = (k: Stat) => s[k] - HOUSE;
  if (c.kind === 'putter') return KEYS.some((k) => s[k] > SANE) ? unleashed(c, s) : { ...c, ballSpeed: c.ballSpeed * (1 + d('distance') * 0.015), forgiveness: Math.max(0.3, Math.min(1.15, c.forgiveness + d('forgiveness') * 0.044)), pace: d('spin') * 0.0075 };
  if (KEYS.some((k) => s[k] > SANE)) return unleashed(c, s);
  // Height and spin cost the shorter clubs a few metres, so a bought one starts from a little more speed.
  const start = (c.kind === 'iron' || c.kind === 'wedge') && KEYS.some((k) => s[k] > HOUSE) ? 0.009 : 0;
  return { ...c, ballSpeed: c.ballSpeed * (1 + start + d('distance') * 0.0048), forgiveness: Math.max(0, Math.min(0.95, c.forgiveness + d('forgiveness') * 0.04)), launchDeg: c.launchDeg * (1 + d('height') * 0.014), backspin: c.backspin * (1 + d('spin') * 0.018), bend: 1 + d('shaping') * 0.038 };
}
