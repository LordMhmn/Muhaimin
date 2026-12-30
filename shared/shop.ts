/** What the shop sells, what it costs, and what somebody who owns these things may wear. The same thing in another colour is another thing. */
import type { ClubKind } from './clubs';
import { KINDS, MAGNET, MODELS, brandOf, isOwners, makers, modelOf, type Kit, type Model, type Tier } from './gear';
import type { Outfit } from './protocol';
import { BOTTOMS, GLASSES, GLASS_COLOURS, GLOVES, GLOVE_COLOURS, GLOVE_STYLES, HATS, HAT_COLOURS, PANTS, SHIRTS, SHOES, SHOE_COLOURS, TOPS, garment, starter } from './wardrobe';

import { BAGS, BALL_COLOURS, GRIP_COLOURS, HEADS, HEAD_COLOURS, IRON_HEADS, LIVERIES, PART_COLOURS, PUTTER_HEADS, SHAFT_COLOURS, PRINTS, CAMERAS, CAMERA_COLOURS, TVS, TV_COLOURS, RADIOS, RADIO_COLOURS, COVERS, COVER_COLOURS, TYRES, TYRE_COLOURS, HELMS, HELM_COLOURS, ROOFS, GLOWS, GLOW_COLOURS, PAINTS, RIMS, RIM_COLOURS, SEATS, SEAT_COLOURS, STUFF, TEE_COLOURS, type Stuff, type StuffSlot } from './stuff';

export type Wear = 'hat' | 'glasses' | 'top' | 'bottom' | 'shoes' | 'glove';
export type Slot = Wear | StuffSlot;
export const SLOTS: readonly (readonly [Wear, string, string])[] = [['hat', 'Headwear', 'Hats'], ['glasses', 'Glasses', 'Glasses'], ['top', 'Tops', 'Tops'], ['bottom', 'Bottoms', 'Bottoms'], ['shoes', 'Footwear', 'Shoes'], ['glove', 'Gloves', 'Gloves']];
/** `[slot, name of the shelf, name of the club's own]`. */
export const STUFF_SLOTS: readonly (readonly [StuffSlot, string, string])[] = [['bag', 'Golf bags', 'Club bag'], ['ball', 'Golf balls', 'White'], ['tee', 'Tees', 'Plain wood'], ['paint', 'Cart colours', 'White'], ['roof', 'Roofs', 'Cream'], ['seat', 'Seat covers', 'Cream'], ['rim', 'Rims', 'Standard'], ['tyre', 'Tyres', 'Plain black'], ['helm', 'Steering wheels', 'Standard'], ['glow', 'Underglow', 'None'], ['camera', 'Camera', 'None'], ['cover', 'Weather cover', 'None'], ['panel', 'Bag second colours', 'As made'], ['trim', 'Bag trim colours', 'As made'], ['headdriver', 'Driver covers', 'None'], ['headwood', 'Wood covers', 'None'], ['headhybrid', 'Hybrid covers', 'None'], ['headputter', 'Putter covers', 'None'], ['headiron', 'Iron covers', 'None'], ['grip', 'Grips', 'Black'], ['shaft', 'Shafts', 'As made'], ['radio', 'Radios', 'None'], ['tv', 'Cart TV', 'None']];
/**
 * What things cost, set against what golfers earn (`shared/rewards.ts`). A day of one or two nines brings a casual player about
 * 350 to 450 coins, and 100 to 200 more for making the cut in a tournament: an outfit, or a club. A good player fills a bag of all
 * six kinds (2,900) in one good day. A cart with everything on it (about 14,000) is for those who have the rest.
 */
const PARTS = { stand: 90, staff: 120 }, HEAD = { knit: 60, racer: 70, barrel: 80, argyle: 80, quilt: 90, checker: 80, skull: 120, flames: 110, cash: 120, dice: 110, bolt: 100, smiles: 100, aces: 110, cherry: 110, camo: 90, tiki: 120, hole: 100, target: 90, gimme: 90, line: 80, cards: 110, tiger: 160, lion: 160, gorilla: 160, panda: 150, shark: 150, frog: 140, eagle: 150, gopher: 150, duck: 150, fox: 150, bones: 160 }, PRINT = { ball: 50, line: 60, triple: 70, panels: 80, half: 60, swirl: 80, check: 80, stars: 80, palm: 90, smile: 90, melon: 90, camo: 80 };
const PRICE: Record<Slot, Record<string, number>> = {
  hat: { visor: 50, cap: 60, beanie: 60, bucket: 70, flat: 80, straw: 90, rope: 75, trucker: 65 }, glasses: { round: 70, square: 70, wrap: 85, aviator: 100 },
  top: { tee: 60, longtee: 75, polo: 90, longpolo: 100, vest: 110, sweater: 130, zip: 140, mock: 85 }, bottom: { shorts: 65, skirt: 75, trousers: 80, skinny: 80, baggy: 80, joggers: 90 },
  shoes: { derby: 100, court: 100, saddle: 110, runner: 120, loafer: 120, brogue: 130, wingtip: 130, kiltie: 140, tour: 160, dial: 190 }, glove: { left: 30, right: 30, both: 50 },
  bag: { stand: 750, staff: 1350 }, panel: PARTS, trim: PARTS, headdriver: HEAD, headwood: HEAD, headhybrid: HEAD, headputter: HEAD, headiron: HEAD, ball: PRINT, tee: { tee: 25 }, paint: { paint: 1500, pinline: 1800, stripes: 2000, chequer: 2100, argyle: 2200, waves: 2200, camo: 2300, palms: 2400, flames: 2600, split: 1900, retro: 2300, tartan: 2400, floral: 2600, bolts: 2300, zebra: 2400, carbon: 2800, confetti: 2200 }, seat: { plain: 1100, stripe: 1500, quilt: 1900, palm: 1900, tuck: 1700, duo: 1600, tartan: 1900, floral: 2000, check: 1700, waves: 1700, camo: 1800, zebra: 1900 }, rim: { five: 1500, mesh: 2100, dish: 2400, turbine: 3000, split: 2000, ten: 1800, blade: 2700, star: 2200, steel: 1200, wire: 3200, moon: 1600, lock: 2300, aces: 2800 }, tyre: { wall: 700, line: 500, trail: 1100 }, helm: { leather: 700, wood: 1300, flat: 1000 }, roof: { plain: 900, stripes: 1300, awning: 1500, check: 1300, tartan: 1600, floral: 1700, waves: 1400, carbon: 1900 }, glow: { strip: 1800 }, camera: { dash: 2600, gimbal: 2200, action: 1500 }, cover: { full: 3750 }, grip: { grip: 60 }, shaft: { shaft: 90 }, radio: { dash: 900, roof: 2600 }, shell: { shell: 0 }, tv: { screen: 3200 },
};
const CLUB_PRICE: Record<ClubKind, number> = { driver: 600, wood: 450, hybrid: 300, iron: 830, wedge: 370, putter: 450 }, TIER: Record<Tier, number> = { value: 0.75, tour: 1, premium: 1.3 };
const clubPrice = (m: Model) => Math.round((CLUB_PRICE[m.kind] * TIER[brandOf(m.brand).tier]) / 10) * 10;
interface Shelf { styles: readonly (readonly [string, string])[]; colours: readonly string[] }
export const SHELF: Record<Slot, Shelf> = {
  hat: { styles: HATS.slice(1), colours: HAT_COLOURS }, glasses: { styles: GLASSES.slice(1), colours: GLASS_COLOURS }, top: { styles: TOPS, colours: SHIRTS }, bottom: { styles: BOTTOMS, colours: PANTS }, shoes: { styles: SHOES, colours: SHOE_COLOURS },
  glove: { styles: GLOVES.slice(1).flatMap(([hand, on]) => GLOVE_STYLES.map(([s, name]) => [`${hand}.${s}`, `${name}, ${on.toLowerCase()}`] as const)), colours: GLOVE_COLOURS },
  bag: { styles: BAGS, colours: PART_COLOURS }, panel: { styles: BAGS, colours: PART_COLOURS }, trim: { styles: BAGS, colours: PART_COLOURS }, headdriver: { styles: HEADS, colours: HEAD_COLOURS }, headwood: { styles: HEADS, colours: HEAD_COLOURS }, headhybrid: { styles: HEADS, colours: HEAD_COLOURS }, headputter: { styles: PUTTER_HEADS, colours: HEAD_COLOURS }, headiron: { styles: IRON_HEADS, colours: HEAD_COLOURS }, grip: { styles: [['grip', 'Grips']], colours: GRIP_COLOURS }, shaft: { styles: [['shaft', 'Shafts']], colours: SHAFT_COLOURS }, ball: { styles: PRINTS, colours: BALL_COLOURS }, tee: { styles: [['tee', 'Tees']], colours: TEE_COLOURS }, paint: { styles: LIVERIES, colours: PAINTS },
  seat: { styles: SEATS, colours: SEAT_COLOURS }, rim: { styles: RIMS, colours: RIM_COLOURS }, tyre: { styles: TYRES, colours: TYRE_COLOURS }, helm: { styles: HELMS, colours: HELM_COLOURS }, roof: { styles: ROOFS, colours: PAINTS }, glow: { styles: GLOWS, colours: GLOW_COLOURS }, camera: { styles: CAMERAS, colours: CAMERA_COLOURS }, cover: { styles: COVERS, colours: COVER_COLOURS }, radio: { styles: RADIOS, colours: RADIO_COLOURS }, tv: { styles: TVS, colours: TV_COLOURS }, shell: { styles: [['shell', 'Ball colour']], colours: BALL_COLOURS },
};
/** `top:polo:#1b2850`, or `club:tight-iron-tour`. */
export const itemId = (slot: Slot, style: string, colour: string): string => `${slot}:${style}:${colour.toLowerCase()}`;
export const clubItem = (model: string): string => `club:${model}`;
export interface Item { id: string; name: string; price: number; slot: Slot | 'club'; style: string; colour: string | null }
/** Something on sale, or null. Nothing a browser sends is an item until it has been through here. */
export function itemOf(id: unknown): Item | null {
  if (typeof id !== 'string' || id.length > 60) return null; const [slot, style, colour] = id.split(':');
  if (slot === 'club') { const m = modelOf(style); return m && id === clubItem(m.id) ? { id, name: m.name, price: isOwners(m) ? 0 : priced[priceKey(id)] ?? clubPrice(m), slot: 'club', style: m.id, colour: null } : null; }
  if (!Object.hasOwn(SHELF, slot)) return null; const s = slot as Slot, one = SHELF[s].styles.find(([k]) => k === style); if (!one || !SHELF[s].colours.includes(colour) || id !== itemId(s, style, colour)) return null;
  return { id, name: one[1], price: priced[priceKey(id)] ?? made(s, style), slot: s, style, colour };
}
const byCut = (s: string) => s === 'bag' || s === 'panel' || s === 'trim';
/** Something with a maker's name on it costs more than the same cut without, and a pattern a little more again. */
const named = (s: 'hat' | 'top' | 'bottom', style: string): number => { const g = garment(style, s); return PRICE[s][g.cut] + (g.maker ? (s === 'hat' ? 25 : 45) : 0) + (g.print ? 15 : 0); };
const made = (s: Slot, style: string): number => (s === 'hat' || s === 'top' || s === 'bottom' ? named(s, style) : PRICE[s][byCut(s) ? style.split('-')[1] : style.split('.')[0]]);
/** What the owner of the game has priced differently, by `priceKey`. */
let priced: Record<string, number> = {};
export const setPrices = (v: Record<string, number>): void => { priced = v; };
/** Things that always cost the same share one key: every colour, every maker's stand bag. */
export const priceKey = (id: string): string => { const [slot, style] = id.split(':'); return `${slot === 'trim' ? 'panel' : slot.startsWith('head') ? 'head' : slot}:${byCut(slot) ? style.split('-')[1] : slot === 'glove' ? style.split('.')[0] : style}`; };
/** The price before the owner touched it. */
export const madePrice = (id: string): number => { const [slot, style] = id.split(':'); return slot === 'club' ? clubPrice(modelOf(style)!) : made(slot as Slot, style); };
export const priceOf = (id: string): number => itemOf(id)?.price ?? 0;
/** What it costs somebody who has these things already: another colour for a bag they own costs no more than any other part of it. */
export const priceFor = (items: readonly string[], id: string): number => { const [slot, style, colour] = id.split(':'); return slot === 'bag' && items.some((i) => i.startsWith(`bag:${style}:`)) ? priceOf(itemId('panel', style, colour)) : priceOf(id); };
/** Colours for the parts of a bag are of use only with the bag. */
export const needsBag = (items: readonly string[], id: string): boolean => { const [slot, style] = id.split(':'); return (slot === 'panel' || slot === 'trim') && !items.includes(EVERYTHING) && !items.some((i) => i.startsWith(`bag:${style}:`)); };
/** What a golfer is wearing in one place, as an item; null for nothing at all. */
export function worn(o: Outfit, slot: Wear): string | null {
  switch (slot) {
    case 'hat': return o.hat === 'none' ? null : itemId('hat', o.hat, o.cap); case 'glasses': return o.glasses === 'none' ? null : itemId('glasses', o.glasses, o.frame); case 'top': return itemId('top', o.top, o.shirt);
    case 'bottom': return itemId('bottom', o.bottom, o.trousers); case 'shoes': return itemId('shoes', o.shoes, o.shoeColour); case 'glove': return o.glove === 'none' ? null : itemId('glove', `${o.glove}.${o.gloveStyle}`, o.gloveColour);
  }
}
/** The change of clothes that puts an item on. */
export function putOn(slot: Wear, style: string, colour: string): Partial<Outfit> {
  switch (slot) {
    case 'hat': return { hat: style as Outfit['hat'], cap: colour }; case 'glasses': return { glasses: style as Outfit['glasses'], frame: colour }; case 'top': return { top: style as Outfit['top'], shirt: colour };
    case 'bottom': return { bottom: style as Outfit['bottom'], trousers: colour }; case 'shoes': return { shoes: style as Outfit['shoes'], shoeColour: colour }; case 'glove': { const [hand, s] = style.split('.'); return { glove: hand as Outfit['glove'], gloveStyle: s as Outfit['gloveStyle'], gloveColour: colour }; }
  }
}
export const takeOff = (slot: Wear): Partial<Outfit> | null => (slot === 'hat' ? { hat: 'none' } : slot === 'glasses' ? { glasses: 'none' } : slot === 'glove' ? { glove: 'none' } : null);
/** Where the second colour of a garment is kept. It is free with the garment. */
export const TRIM_OF = { hat: 'capTrim', top: 'shirtTrim', bottom: 'trouserTrim', glove: 'gloveTrim', shoes: 'shoeTrim' } as const satisfies Partial<Record<Wear, keyof Outfit>>;
/** Everybody has these from the start. */
/** Comes with something else and costs nothing: the colour of the ball under a print. */
const isFree = (id: string): boolean => id.startsWith('shell:');
const FIRST = new Set((['top', 'bottom', 'shoes'] as const).map((s) => worn(starter('male'), s)!));
export const isFirst = (id: string): boolean => FIRST.has(id);
/** The owner's own clubs: not on sale, not to be given away. */
export const isPrivate = (id: string): boolean => id.startsWith('club:owner-');
/** Stands for everything in the shop, now and later. */
export const EVERYTHING = '*';
export const owns = (items: readonly string[], id: string): boolean => FIRST.has(id) || (isFree(id) && itemOf(id) !== null) || items.includes(id) || (items.includes(EVERYTHING) && !isPrivate(id) && itemOf(id) !== null);
/** Everything somebody is wearing or carrying that they did not have from the start. */
export const wearing = (o: Outfit, kit: Kit = {}, stuff: Stuff = {}): string[] => [...SLOTS.flatMap(([s]) => worn(o, s) ?? []), ...Object.values(stuff), ...makers(kit).map(clubItem)].filter((id) => !FIRST.has(id) && !isFree(id));
/** The outfit with anything they do not own put back on the shelf. */
export function allowed(o: Outfit, items: readonly string[]): Outfit {
  const first = starter(o.figure); let out = o; for (const [s] of SLOTS) { const id = worn(o, s); if (!id || owns(items, id)) continue; out = { ...out, ...(takeOff(s) ?? (s === 'top' ? { top: first.top, shirt: first.shirt } : s === 'bottom' ? { bottom: first.bottom, trousers: first.trousers } : { shoes: first.shoes, shoeColour: first.shoeColour, shoeTrim: first.shoeTrim })) }; } return out;
}
export const allowedKit = (kit: Kit, items: readonly string[]): Kit => ({ ...Object.fromEntries(KINDS.flatMap(([k]) => (kit[k] && owns(items, clubItem(kit[k])) ? [[k, kit[k]]] : []))), ...(kit.magnet && owns(items, clubItem(MAGNET.id)) ? { magnet: true as const } : {}), ...(kit.carry ? { carry: kit.carry } : {}) });
/** Keeps only what is on sale and goes in that place. */
export function cleanStuff(v: unknown): Stuff { const o = (v ?? {}) as Record<string, unknown>, out: Stuff = {}; for (const s of STUFF) { const i = itemOf(o[s]); if (i?.slot === s) out[s] = i.id; } return out; }
export const allowedStuff = (stuff: Stuff, items: readonly string[]): Stuff => Object.fromEntries(Object.entries(stuff).filter(([, id]) => owns(items, id)));
export const ALL_ITEMS: string[] = [...[...SLOTS, ...STUFF_SLOTS].flatMap(([s]) => SHELF[s].styles.flatMap(([k]) => SHELF[s].colours.map((c) => itemId(s, k, c)))), ...KINDS.flatMap(([k]) => MODELS.filter((m) => m.kind === k).map((m) => clubItem(m.id)))];
