/** What golfers own besides clothes and clubs: the bag, the ball, the tee, and everything that can be done to a cart. */
import type { ClubKind } from './clubs';
import { BRANDS, brandOf, type BrandId } from './gear';

/** One thing at most of each; what is missing is the club's own. The value is the shop's id, so it says both the style and the colour. */
export const STUFF = ['bag', 'ball', 'tee', 'paint', 'seat', 'rim', 'camera', 'cover', 'panel', 'trim', 'headdriver', 'headwood', 'headhybrid', 'headputter', 'grip', 'shaft', 'radio', 'shell', 'tv', 'headiron', 'tyre', 'helm', 'roof', 'glow'] as const;
export type StuffSlot = (typeof STUFF)[number];
/** The ones that are fitted to the cart. */ export const CART_PARTS: readonly StuffSlot[] = ['paint', 'roof', 'seat', 'rim', 'tyre', 'helm', 'glow', 'camera', 'radio', 'tv', 'cover'];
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
export const BALL_COLOURS = ['#f4e53a', '#ff8a2a', '#ff6fae', '#8fe04a', '#4fc3f0', '#b48cf2', '#ff5148', '#35d0b4', '#1c1d20', '#1f3a63', '#1f5c46', '#a3262a', '#ffffff'];
/** What is printed on a ball, in one colour on a ball of another. The plain one is coloured all over. */
export const PRINTS = [['ball', 'Tour ball'], ['line', 'Sight line'], ['triple', 'Triple track'], ['panels', 'Panels'], ['half', 'Half and half'], ['swirl', 'Swirl'], ['check', 'Checkers'], ['stars', 'Stars'], ['palm', 'Palms'], ['smile', 'Smiley'], ['melon', 'Watermelon'], ['camo', 'Camouflage']] as const;
/** Headcovers for the woods, by what they are. For the characters the colour is that of the sock. */
export const HEAD_GROUPS = [
  ['Classics', [['knit', 'Pompom knit'], ['barrel', 'Leather barrel'], ['racer', 'Racing stripe'], ['argyle', 'Argyle'], ['quilt', 'Diamond quilt'], ['checker', 'Checkerboard']]],
  ['Statement', [['skull', 'Skull and tees'], ['flames', 'Flames'], ['cash', 'Skins money'], ['dice', 'Lucky dice'], ['bolt', 'Lightning'], ['smiles', 'Smileys'], ['aces', 'Ace of clubs'], ['cherry', 'Cherry bomb'], ['camo', 'Camouflage'], ['tiki', 'Tiki sunset']]],
  ['Characters', [['tiger', 'Tiger'], ['lion', 'Lion'], ['gorilla', 'Gorilla'], ['panda', 'Panda'], ['shark', 'Shark'], ['frog', 'Frog'], ['eagle', 'Eagle'], ['gopher', 'Gopher'], ['duck', 'Duck'], ['fox', 'Fox'], ['bones', 'Bonehead']]],
] as const;
/** Covers for the putter are cut to the putter in the bag, a blade or a mallet, and have pictures of their own. */
export const PUTTER_GROUPS = [
  ['Classics', [['barrel', 'Club stitch'], ['racer', 'Pinstripe'], ['argyle', 'Argyle'], ['knit', 'Quilted'], ['checker', 'Finish line']]],
  ['On the green', [['hole', 'Hole out'], ['target', 'Bullseye'], ['gimme', 'That is good'], ['line', 'Read it twice']]],
  ['Statement', [['skull', 'Dead weight'], ['flames', 'Hot hand'], ['cash', 'Putt for dough'], ['dice', 'Snake eyes'], ['cards', 'Royal flush'], ['cherry', 'Cherry on top'], ['camo', 'Camouflage']]],
  ['Faces', [['tiger', 'Tiger'], ['lion', 'Lion'], ['gorilla', 'Gorilla'], ['panda', 'Panda'], ['shark', 'Shark'], ['frog', 'Frog'], ['eagle', 'Eagle'], ['gopher', 'Gopher'], ['duck', 'Duck'], ['fox', 'Fox']]],
] as const;
/** A set of sleeves, one for every iron and wedge in the bag, each with its number on it. */
export const IRON_GROUPS = [
  ['Classics', [['barrel', 'Club stitch'], ['racer', 'Racing stripe'], ['argyle', 'Argyle'], ['knit', 'Quilted'], ['checker', 'Checkerboard']]],
  ['Statement', [['target', 'Pin seeker'], ['skull', 'Dead aim'], ['flames', 'Hot irons'], ['cash', 'Skins money'], ['dice', 'Lucky dice'], ['cards', 'Royal flush'], ['cherry', 'Cherry bomb'], ['camo', 'Camouflage']]],
  ['Faces', [['tiger', 'Tiger'], ['lion', 'Lion'], ['gorilla', 'Gorilla'], ['panda', 'Panda'], ['shark', 'Shark'], ['frog', 'Frog'], ['eagle', 'Eagle'], ['gopher', 'Gopher'], ['duck', 'Duck'], ['fox', 'Fox']]],
] as const;
type Styles = readonly (readonly [string, string])[];
export const HEADS: Styles = HEAD_GROUPS.flatMap(([, l]): Styles => l), PUTTER_HEADS: Styles = PUTTER_GROUPS.flatMap(([, l]): Styles => l), IRON_HEADS: Styles = IRON_GROUPS.flatMap(([, l]): Styles => l);
export const HEAD_COLOURS = ['#1f3a63', '#17191d', '#eceae4', '#a3262a', '#1f5c46', '#ff8a2a', '#e79ab4', '#7ec3dd', '#8b9097', '#d8b98a', '#8a5a34', '#9ed3b4', '#f4d23a', '#7a4fc0', '#6d1f33', '#3a8fe0'];
/** What goes over the golfer's hands' end of every club, and what the shaft is painted. */
export const GRIP_COLOURS = ['#f4f1e8', '#1f3a63', '#a3262a', '#1f5c46', '#3a8fe0', '#7ec3dd', '#ff8a2a', '#f4d23a', '#b5d334', '#ff6fae', '#7a4fc0', '#8b9097', '#8a5a34', '#6d1f33', '#35d0b4', '#d8b98a'];
export const SHAFT_COLOURS = ['#c6c9ce', '#17181b', '#f4f1e8', '#c9a24a', '#a3262a', '#1f3a63', '#3a8fe0', '#1f5c46', '#ff8a2a', '#f4d23a', '#b5d334', '#ff6fae', '#7a4fc0', '#6d1f33', '#35d0b4', '#b87348'];
const GRIP_NAMES = ['Cream', 'Navy', 'Red', 'Green', 'Blue', 'Sky', 'Orange', 'Yellow', 'Lime', 'Pink', 'Purple', 'Grey', 'Leather brown', 'Burgundy', 'Mint', 'Sand'], SHAFT_NAMES = ['Brushed steel', 'Raw black', 'White', 'Gold', 'Red', 'Navy', 'Blue', 'Green', 'Orange', 'Yellow', 'Lime', 'Pink', 'Purple', 'Burgundy', 'Mint', 'Copper'];
export const paintName = (slot: 'grip' | 'shaft', colour: string): string => (slot === 'grip' ? GRIP_NAMES[GRIP_COLOURS.indexOf(colour)] : SHAFT_NAMES[SHAFT_COLOURS.indexOf(colour)]) ?? 'Painted';
/** The paint on somebody's clubs. */ export interface Paint { grip?: string; shaft?: string }
export const paintOf = (s: Stuff | undefined): Paint | undefined => { const grip = partsOf(s?.grip)?.colour, shaft = partsOf(s?.shaft)?.colour; return grip || shaft ? { grip, shaft } : undefined; };
export const HEAD_SLOTS = { driver: 'headdriver', wood: 'headwood', hybrid: 'headhybrid', putter: 'headputter', iron: 'headiron', wedge: 'headiron' } as const satisfies Partial<Record<ClubKind, StuffSlot>>;
export const TEE_COLOURS = ['#ffffff', '#1c1d20', '#ff5148', '#ff8a2a', '#f4d23a', '#5fbf4a', '#3a8fe0', '#ff6fae'];
/** Cart paintwork: plain, or with a design over it in a colour that goes with the paint. */
export const LIVERIES = [['paint', 'Plain paint'], ['stripes', 'Racing stripes'], ['pinline', 'Coach lines'], ['chequer', 'Chequered flag'], ['flames', 'Hot rod flames'], ['palms', 'Palm leaves'], ['waves', 'Rolling waves'], ['camo', 'Woodland camouflage'], ['argyle', 'Argyle'], ['split', 'Two-tone'], ['retro', 'Sunset bands'], ['tartan', 'Tartan'], ['floral', 'Hibiscus'], ['bolts', 'Lightning'], ['zebra', 'Zebra'], ['carbon', 'Carbon weave'], ['confetti', 'Confetti']] as const;
export const PAINTS = ['#1d4a35', '#20355e', '#a3262a', '#17181b', '#d8b98a', '#7ec3dd', '#e58a2b', '#6d1f33', '#9ed3b4', '#e79ab4', '#8b9097', '#5b4a9c', '#eceae4', '#f4d23a', '#3a8fe0', '#ff6fae', '#1f6f6b', '#b87348', '#c9a24a', '#454a52'];
export const SEATS = [['plain', 'Leather'], ['stripe', 'Racing stripe'], ['quilt', 'Diamond quilt'], ['palm', 'Palm print'], ['tuck', 'Tuck and roll'], ['duo', 'Two-tone sport'], ['tartan', 'Tartan'], ['floral', 'Hibiscus'], ['check', 'Checkerboard'], ['waves', 'Rolling waves'], ['camo', 'Camouflage'], ['zebra', 'Zebra']] as const;
export const SEAT_COLOURS = ['#1c1d20', '#8a5a34', '#eeeae0', '#22386a', '#1f5c46', '#a3262a', '#d8b98a', '#7ec3dd', '#e79ab4', '#ff8a2a', '#8b9097', '#9ed3b4', '#6d1f33', '#5b4a9c'];
export const RIMS = [['five', 'Five spoke'], ['mesh', 'Mesh'], ['dish', 'Deep dish'], ['turbine', 'Turbine'], ['split', 'Split spoke'], ['ten', 'Ten spoke'], ['blade', 'Curved blades'], ['star', 'Six-point star'], ['steel', 'Classic steel'], ['wire', 'Wire spokes'], ['moon', 'Moon disc'], ['lock', 'Beadlock'], ['aces', 'Ace of clubs']] as const;
export const RIM_COLOURS = ['#c6c9ce', '#1b1c1f', '#c9a24a', '#f1ede1', '#8a5a34', '#a3262a', '#20355e', '#1f5c46', '#e58a2b', '#e79ab4'];
/** Round the rims: a white or coloured wall, a thin line, or blocks for rough ground. */
export const TYRES = [['wall', 'Whitewalls'], ['line', 'Racing line'], ['trail', 'Trail tread']] as const, TYRE_COLOURS = ['#f1ede1', '#e5383b', '#f4d23a', '#ff8a2a', '#3a8fe0', '#62d08c', '#ff6fae', '#c9a24a'];
export const HELMS = [['leather', 'Stitched leather'], ['wood', 'Polished wood'], ['flat', 'Flat-bottom sport']] as const, HELM_COLOURS = ['#7a4524', '#1c1d20', '#a3262a', '#22386a', '#1f5c46', '#eeeae0', '#d8b98a', '#e58a2b'];
export const ROOFS = [['plain', 'Painted roof'], ['stripes', 'Racing stripes'], ['awning', 'Beach awning'], ['check', 'Checkerboard'], ['tartan', 'Tartan'], ['floral', 'Hibiscus'], ['waves', 'Rolling waves'], ['carbon', 'Carbon weave']] as const;
/** Light under the floor, seen best once the sun is down. */ export const GLOWS = [['strip', 'Underglow']] as const, GLOW_COLOURS = ['#4fc3f0', '#62d08c', '#ff5148', '#ff8a2a', '#f4d23a', '#ff6fae', '#a06cf5', '#fff1d0'];
export const CAMERAS = [['dash', 'Film maker'], ['gimbal', 'Gimbal'], ['action', 'Action camera']] as const, CAMERA_COLOURS = ['#17181b', '#e9ebee', '#e58a2b', '#a3262a', '#20355e', '#1f5c46', '#e79ab4'];
/** Built into the cart: the standard one comes without. The colour is that of the trim and the lights. */
export const RADIOS = [['dash', 'Dash radio'], ['roof', 'Roof sound system']] as const, RADIO_COLOURS = ['#c9a24a', '#c6c9ce', '#e5383b', '#3a8fe0', '#62d08c', '#ff8a2a', '#ff6fae', '#a06cf5', '#f4d23a'];
/** A screen under the roof. It shows whatever the cart is playing, and has speakers of its own, so it does without a radio. */
export const TVS = [['screen', 'Cart TV']] as const, TV_COLOURS = ['#17181b', '#c6c9ce', '#c9a24a', '#eeeae0', '#a3262a', '#3a8fe0', '#1f5c46', '#e79ab4'];
/** Whether a cart can play anything. */
export const playsMusic = (s: Stuff | undefined): boolean => !!(s?.radio || s?.tv);
export const COVERS = [['full', 'All-weather cover']] as const, COVER_COLOURS = ['#1d1f23', '#d8cdb4', '#1f4a38', '#22386a', '#a3262a', '#e58a2b', '#7ec3dd', '#8b9097'];
/** Style and colour out of an id. */
export const partsOf = (id: string | undefined): { style: string; colour: string } | null => { const p = id?.split(':'); return p?.length === 3 ? { style: p[1], colour: p[2] } : null; };

/** Under a print the ball is white, or any of these: its colour (`shell`) is chosen by itself and is free with every printed ball. */
export const isPrinted = (ball: string | undefined): boolean => { const p = partsOf(ball); return !!p && p.style !== 'ball'; };
/** Somebody's ball as it is drawn: what the shop calls it, and behind that the colour of the ball itself. */
export const ballOf = (s: Stuff | undefined): string | undefined => { const c = partsOf(s?.shell)?.colour; return s?.ball && c && isPrinted(s.ball) ? `${s.ball}:${c}` : s?.ball; };
