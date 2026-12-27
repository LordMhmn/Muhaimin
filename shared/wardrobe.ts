/** Everything a golfer can wear, and what it is called. The server checks looks against these lists. */
import type { Figure, Outfit } from './protocol';

type Named<T extends string = string> = readonly (readonly [T, string])[];
export const TOPS = [['polo', 'Polo'], ['longpolo', 'Long polo'], ['tee', 'T-shirt'], ['longtee', 'Long sleeve'], ['sweater', 'Sweater'], ['vest', 'Knit vest']] as const;
export const BOTTOMS = [['trousers', 'Trousers'], ['skinny', 'Skinny'], ['baggy', 'Baggy'], ['shorts', 'Shorts'], ['skirt', 'Skirt']] as const;
export const HATS = [['none', 'No hat'], ['flat', 'Flat cap'], ['cap', 'Cap'], ['visor', 'Visor'], ['bucket', 'Bucket hat'], ['straw', 'Straw hat'], ['beanie', 'Beanie']] as const;
export const HAIRSTYLES = [['short', 'Short'], ['buzz', 'Buzz cut'], ['swept', 'Swept back'], ['curly', 'Curly'], ['afro', 'Afro'], ['bob', 'Bob'], ['long', 'Long'], ['ponytail', 'Ponytail'], ['bun', 'Bun'], ['braid', 'Braid'], ['bald', 'Bald']] as const;
export const GLASSES = [['none', 'None'], ['wrap', 'Sport'], ['aviator', 'Aviator'], ['round', 'Round'], ['square', 'Square']] as const;
export const FACES = [['calm', 'Calm'], ['smile', 'Smile'], ['grin', 'Grin'], ['smirk', 'Smirk'], ['sad', 'Sad'], ['mad', 'Mad']] as const;
export const SHOES = [['derby', 'Derby'], ['saddle', 'Saddle'], ['wingtip', 'Wingtip'], ['tour', 'Tour'], ['runner', 'Runner'], ['dial', 'Dial lace'], ['kiltie', 'Kiltie'], ['brogue', 'Brogue sneaker'], ['court', 'Court'], ['loafer', 'Loafer']] as const;
/** The same shoes, by what they are for. */
export const SHOE_STYLES = [['Traditional', ['derby', 'saddle', 'wingtip']], ['Sporty', ['tour', 'runner', 'dial']], ['Casual', ['kiltie', 'brogue', 'court', 'loafer']]] as const;
export type Shoes = (typeof SHOES)[number][0];
export type Top = (typeof TOPS)[number][0]; export type Bottom = (typeof BOTTOMS)[number][0]; export type Hat = (typeof HATS)[number][0];
export type Hairstyle = (typeof HAIRSTYLES)[number][0]; export type Glasses = (typeof GLASSES)[number][0]; export type FaceLook = (typeof FACES)[number][0];

const BURGUNDY = '#6a1634', NAVY = '#1b2850', BLACK = '#17171a', CREAM = '#ece4d6', GREY = '#8b8d91', WHITE = '#f6f5f1';
export const SHIRTS = [BURGUNDY, NAVY, BLACK, GREY, CREAM, WHITE, '#1f5c46', '#2f7fb5', '#d9583b', '#e8b33f', '#e39bb0', '#6a4c93'];
export const PANTS = [WHITE, '#c3ad87', GREY, BLACK, NAVY, '#4a5a3a', '#7a4b32', BURGUNDY];
export const SHOE_COLOURS = [WHITE, BLACK, '#6b3f22', '#b98a55', NAVY, GREY, BURGUNDY, '#1f5c46', '#e39bb0', '#d9583b', '#2f7fb5', '#e8b33f'];
export const HAT_COLOURS = [WHITE, '#747a84', BLACK, NAVY, BURGUNDY, '#1f5c46', '#d8bd87', '#e39bb0'];
export const HAIR_COLOURS = ['#17110f', '#2a1b16', '#54331f', '#8a5a30', '#c99a54', '#a4401f', '#9b9a98', '#5a7fb8'];
export const SKINS = ['#f0c9a6', '#d9a57c', '#bf8258', '#94603d', '#64402a'];

export interface Look { name: string; shirt: string; /** Trousers for him, skirt for her. */ bottom: string }
/** The outfits on the character sheet, which guests wear. */
export const LOOKS: Record<Figure, Look[]> = {
  male: [{ name: 'Burgundy', shirt: BURGUNDY, bottom: WHITE }, { name: 'Navy', shirt: NAVY, bottom: WHITE }, { name: 'Black', shirt: BLACK, bottom: WHITE }, { name: 'Cream', shirt: CREAM, bottom: WHITE }, { name: 'Grey', shirt: GREY, bottom: WHITE }],
  female: [{ name: 'Burgundy', shirt: BURGUNDY, bottom: BLACK }, { name: 'Navy', shirt: NAVY, bottom: WHITE }, { name: 'Cream', shirt: CREAM, bottom: BLACK }, { name: 'Black', shirt: BLACK, bottom: WHITE }, { name: 'Grey', shirt: GREY, bottom: BLACK }],
};
const STYLE: Record<Figure, Pick<Outfit, 'top' | 'bottom' | 'hat' | 'cap' | 'hairstyle' | 'glasses' | 'face' | 'hair' | 'shoes' | 'shoeColour' | 'shoeTrim'>> = {
  male: { top: 'polo', bottom: 'trousers', hat: 'flat', cap: '#747a84', hairstyle: 'short', glasses: 'wrap', face: 'calm', hair: '#2a1b16', shoes: 'derby', shoeColour: WHITE, shoeTrim: WHITE },
  female: { top: 'polo', bottom: 'skirt', hat: 'visor', cap: WHITE, hairstyle: 'ponytail', glasses: 'none', face: 'smile', hair: '#2a1b16', shoes: 'runner', shoeColour: WHITE, shoeTrim: GREY },
};
const one = <T extends string>(list: Named<T>, v: unknown, fallback: T): T => list.find(([k]) => k === v)?.[0] ?? fallback;
const colour = (v: unknown, fallback: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : fallback);
/** Any outfit, however old or strange, made whole. */
export function dressed(v: unknown): Outfit {
  const o = (v ?? {}) as Partial<Outfit>, figure: Figure = o.figure === 'female' ? 'female' : 'male', d = STYLE[figure], bottom = one(BOTTOMS, o.bottom, d.bottom);
  return {
    figure, shirt: colour(o.shirt, WHITE), trousers: colour(o.trousers, BLACK), cap: colour(o.cap, d.cap), skin: colour(o.skin, SKINS[2]), hair: colour(o.hair, d.hair),
    top: one(TOPS, o.top, d.top), bottom: bottom === 'skirt' && figure === 'male' ? 'trousers' : bottom, hat: one(HATS, o.hat, d.hat), hairstyle: one(HAIRSTYLES, o.hairstyle, d.hairstyle), glasses: one(GLASSES, o.glasses, d.glasses), face: one(FACES, o.face, d.face),
    shoes: one(SHOES, o.shoes, d.shoes), shoeColour: colour(o.shoeColour, d.shoeColour), shoeTrim: colour(o.shoeTrim, d.shoeTrim),
  };
}
/** A guest's golfer: one of the outfits on the character sheet. */
export function plain(figure: Figure, shirt?: string, skin?: string): Outfit {
  const look = LOOKS[figure].find((l) => l.shirt === shirt) ?? LOOKS[figure][0];
  return { figure, ...STYLE[figure], shirt: look.shirt, trousers: look.bottom, skin: skin && SKINS.includes(skin) ? skin : SKINS[2] };
}
const any = <T,>(a: readonly T[], r: () => number) => a[Math.floor(r() * a.length)];
/** First-time visitors arrive in different colours, so a new group is easy to tell apart. */
export const randomGuest = (r = Math.random) => { const f = any<Figure>(['male', 'female'], r); return plain(f, any(LOOKS[f], r).shirt, any(SKINS, r)); };
/** Anything from the whole wardrobe, in colours that go together. */
export function randomOutfit(r = Math.random, figure: Figure = any<Figure>(['male', 'female'], r)): Outfit {
  const shirt = any(SHIRTS, r), quiet = PANTS.slice(0, 5).filter((c) => c !== shirt), id = <T extends string>(l: Named<T>, from = 0) => any(l, r)[0] ?? l[from][0];
  const shoeColour = any(SHOE_COLOURS.slice(0, 7), r); return dressed({ figure, shirt, shoes: id(SHOES), shoeColour, shoeTrim: any([shirt, ...SHOE_COLOURS].filter((c) => c !== shoeColour), r), trousers: any(quiet, r), cap: any(HAT_COLOURS, r), skin: any(SKINS, r), hair: any(HAIR_COLOURS.slice(0, 7), r), top: id(TOPS), bottom: any(BOTTOMS.slice(0, figure === 'female' ? 5 : 4), r)[0], hat: id(HATS), hairstyle: figure === 'female' ? any(HAIRSTYLES.slice(2, 10), r)[0] : any([...HAIRSTYLES.slice(0, 5), HAIRSTYLES[8], HAIRSTYLES[10]], r)[0], glasses: r() < 0.5 ? 'none' : id(GLASSES), face: id(FACES) });
}
