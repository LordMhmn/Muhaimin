/** What golfers own besides clothes and clubs: the bag, the ball, the tee, and everything that can be done to a cart. */
import type { ClubKind } from './clubs';
import { BRANDS, brandOf, type BrandId } from './gear';

/** One thing at most of each; what is missing is the club's own. The value is the shop's id, so it says both the style and the colour. */
export const STUFF = ['bag', 'ball', 'tee', 'paint', 'seat', 'rim', 'camera', 'cover', 'panel', 'trim', 'headdriver', 'headwood', 'headhybrid', 'headputter'] as const;
export type StuffSlot = (typeof STUFF)[number];
export type Stuff = Partial<Record<StuffSlot, string>>;

/** Makers of bags and clothes who make no clubs. */
export const HOUSES = [
  { id: 'malbun', name: 'Malbun', accent: '#f29fb4', motto: 'Fresh out of the oven.' }, { id: 'jfour', name: 'J/FOUR', accent: '#c4e23a', motto: 'Loud on the first tee.' }, { id: 'gudgud', name: 'Gud Gud', accent: '#ff8a2a', motto: 'That one was gud.' },
  { id: 'manner', name: 'Manners', accent: '#c9a24a', motto: 'Tea at the turn.' }, { id: 'greysome', name: 'Greysome', accent: '#8fb0cf', motto: 'Runs with the back nine.' }, { id: 'eastslice', name: 'Eastslice', accent: '#e0452f', motto: 'Everybody slices.' },
  { id: 'vassal', name: 'Vassal', accent: '#b98a52', motto: 'Carries itself well.' }, { id: 'ghosted', name: 'Ghosted', accent: '#cfe3ea', motto: 'Never seen in the rough.' },
] as const;
export type HouseId = (typeof HOUSES)[number]['id']; export type MakerId = BrandId | HouseId;
export const MAKERS: readonly { id: MakerId; name: string; accent: string }[] = [...BRANDS, ...HOUSES];
export const makerOf = (id: MakerId): { id: MakerId; name: string; accent: string; motto: string } => HOUSES.find((h) => h.id === id) ?? brandOf(id as BrandId);

/** Every maker sells two bags: a big one for the back of a cart and a light one with legs. */
export type BagCut = 'staff' | 'stand';
export const BAGS: readonly (readonly [string, string])[] = [...HOUSES, ...BRANDS].flatMap((b) => [[`${b.id}-staff`, `${b.name} Tour Bag`], [`${b.id}-stand`, `${b.name} Stand Bag`]] as const);
/** The colours a bag can be, each part of it by itself: the barrel, the pockets and pattern, and the trim. The first four are what they came in at first. */
export const BAG_COLOURS = ['#17191d', '#eceae4', '#1f3a63', '#7c2230'], PART_COLOURS = [...BAG_COLOURS, '#8b9097', '#d8b98a', '#8a5a34', '#1f5c46', '#9ed3b4', '#7ec3dd', '#3a8fe0', '#e79ab4', '#ff8a2a', '#f4d23a', '#c9a24a', '#a3262a'];
export const BAG_PARTS = [['panel', 'Pattern'], ['trim', 'Trim']] as const;
export const bagOf = (style: string): { brand: MakerId; cut: BagCut } | null => { const [brand, cut] = style.split('-'); return MAKERS.some((b) => b.id === brand) && (cut === 'staff' || cut === 'stand') ? { brand: brand as MakerId, cut } : null; };
export const BALL_COLOURS = ['#f4e53a', '#ff8a2a', '#ff6fae', '#8fe04a', '#4fc3f0', '#b48cf2', '#ff5148', '#35d0b4'];
/** What is printed on a ball, in one colour on white. The plain one is coloured all over. */
export const PRINTS = [['ball', 'Tour ball'], ['line', 'Sight line'], ['triple', 'Triple track'], ['panels', 'Panels'], ['half', 'Half and half'], ['swirl', 'Swirl'], ['check', 'Checkers'], ['stars', 'Stars'], ['palm', 'Palms'], ['smile', 'Smiley'], ['melon', 'Watermelon'], ['camo', 'Camouflage']] as const;
/** Headcovers. For the animals the colour is that of the sock. */
export const HEADS = [['knit', 'Pompom knit'], ['barrel', 'Leather barrel'], ['racer', 'Racing stripe'], ['argyle', 'Argyle'], ['tiger', 'Tiger'], ['lion', 'Lion'], ['gorilla', 'Gorilla'], ['panda', 'Panda'], ['shark', 'Shark'], ['frog', 'Frog'], ['eagle', 'Eagle'], ['gopher', 'Gopher']] as const;
export const HEAD_COLOURS = ['#1f3a63', '#17191d', '#eceae4', '#a3262a', '#1f5c46', '#ff8a2a', '#e79ab4', '#7ec3dd'];
export const HEAD_SLOTS = { driver: 'headdriver', wood: 'headwood', hybrid: 'headhybrid', putter: 'headputter' } as const satisfies Partial<Record<ClubKind, StuffSlot>>;
export const TEE_COLOURS = ['#ffffff', '#1c1d20', '#ff5148', '#ff8a2a', '#f4d23a', '#5fbf4a', '#3a8fe0', '#ff6fae'];
export const PAINTS = ['#1d4a35', '#20355e', '#a3262a', '#17181b', '#d8b98a', '#7ec3dd', '#e58a2b', '#6d1f33', '#9ed3b4', '#e79ab4', '#8b9097', '#5b4a9c'];
export const SEATS = [['plain', 'Leather'], ['stripe', 'Racing stripe'], ['quilt', 'Diamond quilt'], ['palm', 'Palm print']] as const;
export const SEAT_COLOURS = ['#1c1d20', '#8a5a34', '#eeeae0', '#22386a', '#1f5c46', '#a3262a'];
export const RIMS = [['five', 'Five spoke'], ['mesh', 'Mesh'], ['dish', 'Deep dish'], ['turbine', 'Turbine']] as const;
export const RIM_COLOURS = ['#c6c9ce', '#1b1c1f', '#c9a24a'];
export const CAMERAS = [['dash', 'Dash camera']] as const, CAMERA_COLOURS = ['#17181b', '#e9ebee', '#e58a2b'];
export const COVERS = [['full', 'All-weather cover']] as const, COVER_COLOURS = ['#1d1f23', '#d8cdb4', '#1f4a38', '#22386a'];
/** Style and colour out of an id. */
export const partsOf = (id: string | undefined): { style: string; colour: string } | null => { const p = id?.split(':'); return p?.length === 3 ? { style: p[1], colour: p[2] } : null; };
