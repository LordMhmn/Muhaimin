/** What golfers own besides clothes and clubs: the bag, the ball, the tee, and everything that can be done to a cart. */
import { BRANDS, type BrandId } from './gear';

/** One thing at most of each; what is missing is the club's own. The value is the shop's id, so it says both the style and the colour. */
export const STUFF = ['bag', 'ball', 'tee', 'paint', 'seat', 'rim', 'camera', 'cover'] as const;
export type StuffSlot = (typeof STUFF)[number];
export type Stuff = Partial<Record<StuffSlot, string>>;

/** Every brand makes two bags: a big one for the back of a cart and a light one with legs. */
export type BagCut = 'staff' | 'stand';
export const BAGS: readonly (readonly [string, string])[] = BRANDS.flatMap((b) => [[`${b.id}-staff`, `${b.name} Tour Bag`], [`${b.id}-stand`, `${b.name} Stand Bag`]] as const);
export const BAG_COLOURS = ['#17191d', '#eceae4', '#1f3a63', '#7c2230'];
export const bagOf = (style: string): { brand: BrandId; cut: BagCut } | null => { const [brand, cut] = style.split('-'); return BRANDS.some((b) => b.id === brand) && (cut === 'staff' || cut === 'stand') ? { brand: brand as BrandId, cut } : null; };
export const BALL_COLOURS = ['#f4e53a', '#ff8a2a', '#ff6fae', '#8fe04a', '#4fc3f0', '#b48cf2', '#ff5148', '#35d0b4'];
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
