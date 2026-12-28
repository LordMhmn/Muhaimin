/** What the shop sells, what it costs, and what somebody who owns these things may wear. The same thing in another colour is another thing. */
import type { ClubKind } from './clubs';
import { KINDS, MODELS, modelOf, type Kit } from './gear';
import type { Outfit } from './protocol';
import { BOTTOMS, GLASSES, GLASS_COLOURS, GLOVES, GLOVE_COLOURS, GLOVE_STYLES, HATS, HAT_COLOURS, PANTS, SHIRTS, SHOES, SHOE_COLOURS, TOPS, starter } from './wardrobe';

import { BAGS, BAG_COLOURS, BALL_COLOURS, CAMERAS, CAMERA_COLOURS, COVERS, COVER_COLOURS, PAINTS, RIMS, RIM_COLOURS, SEATS, SEAT_COLOURS, STUFF, TEE_COLOURS, type Stuff, type StuffSlot } from './stuff';

export type Wear = 'hat' | 'glasses' | 'top' | 'bottom' | 'shoes' | 'glove';
export type Slot = Wear | StuffSlot;
export const SLOTS: readonly (readonly [Wear, string, string])[] = [['hat', 'Headwear', 'Hats'], ['glasses', 'Glasses', 'Glasses'], ['top', 'Tops', 'Tops'], ['bottom', 'Bottoms', 'Bottoms'], ['shoes', 'Footwear', 'Shoes'], ['glove', 'Gloves', 'Gloves']];
/** `[slot, name of the shelf, name of the club's own]`. */
export const STUFF_SLOTS: readonly (readonly [StuffSlot, string, string])[] = [['bag', 'Golf bags', 'Club bag'], ['ball', 'Golf balls', 'White'], ['tee', 'Tees', 'Plain wood'], ['paint', 'Cart colours', 'White'], ['seat', 'Seat covers', 'Cream'], ['rim', 'Rims', 'Standard'], ['camera', 'Camera', 'None'], ['cover', 'Weather cover', 'None']];
/** Prices are placeholders until the owner settles them. */
const PRICE: Record<Slot, Record<string, number>> = {
  hat: { flat: 250, cap: 150, visor: 120, bucket: 200, straw: 300, beanie: 150 }, glasses: { wrap: 300, aviator: 350, round: 250, square: 250 },
  top: { polo: 250, longpolo: 300, tee: 150, longtee: 200, sweater: 400, vest: 350 }, bottom: { trousers: 250, skinny: 250, baggy: 250, shorts: 200, skirt: 250 },
  shoes: { derby: 400, saddle: 450, wingtip: 500, tour: 600, runner: 450, dial: 700, kiltie: 550, brogue: 500, court: 400, loafer: 450 }, glove: { left: 100, right: 100, both: 180 },
  bag: { staff: 1800, stand: 1200 }, ball: { ball: 80 }, tee: { tee: 40 }, paint: { paint: 600 }, seat: { plain: 350, stripe: 450, quilt: 550, palm: 550 }, rim: { five: 500, mesh: 700, dish: 800, turbine: 900 }, camera: { dash: 900 }, cover: { full: 1000 },
};
const CLUB_PRICE: Record<ClubKind, number> = { driver: 2500, wood: 2000, hybrid: 1200, iron: 3500, wedge: 1500, putter: 1400 };
interface Shelf { styles: readonly (readonly [string, string])[]; colours: readonly string[] }
export const SHELF: Record<Slot, Shelf> = {
  hat: { styles: HATS.slice(1), colours: HAT_COLOURS }, glasses: { styles: GLASSES.slice(1), colours: GLASS_COLOURS }, top: { styles: TOPS, colours: SHIRTS }, bottom: { styles: BOTTOMS, colours: PANTS }, shoes: { styles: SHOES, colours: SHOE_COLOURS },
  glove: { styles: GLOVES.slice(1).flatMap(([hand, on]) => GLOVE_STYLES.map(([s, name]) => [`${hand}.${s}`, `${name}, ${on.toLowerCase()}`] as const)), colours: GLOVE_COLOURS },
  bag: { styles: BAGS, colours: BAG_COLOURS }, ball: { styles: [['ball', 'Tour ball']], colours: BALL_COLOURS }, tee: { styles: [['tee', 'Tees']], colours: TEE_COLOURS }, paint: { styles: [['paint', 'Cart paint']], colours: PAINTS },
  seat: { styles: SEATS, colours: SEAT_COLOURS }, rim: { styles: RIMS, colours: RIM_COLOURS }, camera: { styles: CAMERAS, colours: CAMERA_COLOURS }, cover: { styles: COVERS, colours: COVER_COLOURS },
};
/** `top:polo:#1b2850`, or `club:tight-iron-tour`. */
export const itemId = (slot: Slot, style: string, colour: string): string => `${slot}:${style}:${colour.toLowerCase()}`;
export const clubItem = (model: string): string => `club:${model}`;
export interface Item { id: string; name: string; price: number; slot: Slot | 'club'; style: string; colour: string | null }
/** Something on sale, or null. Nothing a browser sends is an item until it has been through here. */
export function itemOf(id: unknown): Item | null {
  if (typeof id !== 'string' || id.length > 60) return null; const [slot, style, colour] = id.split(':');
  if (slot === 'club') { const m = modelOf(style); return m && id === clubItem(m.id) ? { id, name: m.name, price: CLUB_PRICE[m.kind], slot: 'club', style: m.id, colour: null } : null; }
  if (!Object.hasOwn(SHELF, slot)) return null; const s = slot as Slot, one = SHELF[s].styles.find(([k]) => k === style); if (!one || !SHELF[s].colours.includes(colour) || id !== itemId(s, style, colour)) return null;
  return { id, name: one[1], price: PRICE[s][s === 'bag' ? style.split('-')[1] : style.split('.')[0]], slot: s, style, colour };
}
export const priceOf = (id: string): number => itemOf(id)?.price ?? 0;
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
/** Everybody has these from the start. */
const FIRST = new Set((['top', 'bottom', 'shoes'] as const).map((s) => worn(starter('male'), s)!));
export const isFirst = (id: string): boolean => FIRST.has(id);
/** Stands for everything in the shop, now and later. */
export const EVERYTHING = '*';
export const owns = (items: readonly string[], id: string): boolean => FIRST.has(id) || items.includes(id) || (items.includes(EVERYTHING) && itemOf(id) !== null);
/** Everything somebody is wearing or carrying that they did not have from the start. */
export const wearing = (o: Outfit, kit: Kit = {}, stuff: Stuff = {}): string[] => [...SLOTS.flatMap(([s]) => worn(o, s) ?? []), ...Object.values(stuff), ...Object.values(kit).map(clubItem)].filter((id) => !FIRST.has(id));
/** The outfit with anything they do not own put back on the shelf. */
export function allowed(o: Outfit, items: readonly string[]): Outfit {
  const first = starter(o.figure); let out = o; for (const [s] of SLOTS) { const id = worn(o, s); if (!id || owns(items, id)) continue; out = { ...out, ...(takeOff(s) ?? (s === 'top' ? { top: first.top, shirt: first.shirt } : s === 'bottom' ? { bottom: first.bottom, trousers: first.trousers } : { shoes: first.shoes, shoeColour: first.shoeColour, shoeTrim: first.shoeTrim })) }; } return out;
}
export const allowedKit = (kit: Kit, items: readonly string[]): Kit => Object.fromEntries(Object.entries(kit).filter(([, m]) => owns(items, clubItem(m))));
/** Keeps only what is on sale and goes in that place. */
export function cleanStuff(v: unknown): Stuff { const o = (v ?? {}) as Record<string, unknown>, out: Stuff = {}; for (const s of STUFF) { const i = itemOf(o[s]); if (i?.slot === s) out[s] = i.id; } return out; }
export const allowedStuff = (stuff: Stuff, items: readonly string[]): Stuff => Object.fromEntries(Object.entries(stuff).filter(([, id]) => owns(items, id)));
export const ALL_ITEMS: string[] = [...[...SLOTS, ...STUFF_SLOTS].flatMap(([s]) => SHELF[s].styles.flatMap(([k]) => SHELF[s].colours.map((c) => itemId(s, k, c)))), ...KINDS.flatMap(([k]) => MODELS.filter((m) => m.kind === k).map((m) => clubItem(m.id)))];
