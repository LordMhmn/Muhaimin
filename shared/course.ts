/**
 * The courses of the game, and which holes a round is played over. Holes are numbered straight through all of them: 0 to 17 are
 * Palmera (`palmera.ts`), 18 to 35 Cobble Cove (`headland.ts`), 36 to 53 Magnolia National (`magnolia.ts`), 54 to 71 Auldhaven (`auldhaven.ts`), 72 to 89 Heron Lagoon (`lagoon.ts`), 90 to 107 Longleaf Sands (`longleaf.ts`), 108 to 125 Steelmoor (`steelmoor.ts`). Each is a place of its own, far from the others in the same
 * world, so anything that asks about a spot on the ground or about a hole gets its answer from the right one.
 *
 * All but the first are only laid out when somebody asks for it.
 */
import { HOLES as HEADLAND_HOLES, headland } from './headland';
import { HOLES as MAGNOLIA_HOLES, magnolia } from './magnolia';
import { HOLES as AULD_HOLES, auldhaven } from './auldhaven';
import { HOLES as LAGOON_HOLES, lagoon } from './lagoon';
import { HOLES as LONGLEAF_HOLES, longleaf } from './longleaf';
import { HOLES as STEEL_HOLES, steelmoor } from './steelmoor';
import type { Course, HoleCard, HoleSpec } from './layout';
import { HOLES as PALMERA_HOLES, PALMERA } from './palmera';
import type { Target } from './range';
import type { SiteId, Venue } from './venue';

export { BRIDGE_HALF_WIDTH, GIMME, MARKERS, PATH_HALF, SEA, TEE_DEPTH, TEE_WIDTH, TWO_CLUBS, type Course, type HoleCard, type HoleSpec, type Pool, type Strip, type Tree } from './layout';
export { CLUBHOUSE, PALMERA } from './palmera';

export const HOLES: HoleSpec[] = [...PALMERA_HOLES, ...HEADLAND_HOLES, ...MAGNOLIA_HOLES, ...AULD_HOLES, ...LAGOON_HOLES, ...LONGLEAF_HOLES, ...STEEL_HOLES];
export const CARDS: HoleCard[] = HOLES;
/** Which holes a round is played over. */
export const ROUTES = {
  full: { name: '18 holes', first: 0, last: 17 }, front: { name: 'Mountain Nine', first: 0, last: 8 }, back: { name: 'Ocean Nine', first: 9, last: 17 },
  head: { name: 'Cobble Cove', first: 18, last: 35 }, headout: { name: 'Clifftop Nine', first: 18, last: 26 }, headin: { name: 'Headland Nine', first: 27, last: 35 },
  auld: { name: 'Auldhaven', first: 54, last: 71 }, auldout: { name: 'Outward Nine', first: 54, last: 62 }, auldin: { name: 'Homeward Nine', first: 63, last: 71 },
  lagoon: { name: 'Heron Lagoon', first: 72, last: 89 }, lagoonout: { name: 'Lakeside Nine', first: 72, last: 80 }, lagoonin: { name: 'Island Nine', first: 81, last: 89 },
  sands: { name: 'Longleaf Sands', first: 90, last: 107 }, sandsout: { name: 'Sandhill Nine', first: 90, last: 98 }, sandsin: { name: 'Pinestraw Nine', first: 99, last: 107 },
  steel: { name: 'Steelmoor', first: 108, last: 125 }, steelout: { name: 'Church Pew Nine', first: 108, last: 116 }, steelin: { name: 'Furnace Nine', first: 117, last: 125 },
  pines: { name: 'Magnolia National', first: 36, last: 53 }, pinesout: { name: 'Pinewood Nine', first: 36, last: 44 }, pinesin: { name: 'Creekside Nine', first: 45, last: 53 },
} as const;
export type Route = keyof typeof ROUTES;
export const cleanRoute = (v: unknown): Route => (typeof v === 'string' && Object.hasOwn(ROUTES, v) ? (v as Route) : 'front');

/**
 * The clubs. How hard each nine plays from the blue tees is half of an eighteen-hole rating, as nobody publishes one for a nine:
 * for Palmera the 72.2 and slope 126 that 18Birdies lists for Damai (other listings differ by up to a stroke), for Cobble Cove
 * the 75.1 and slope 145 that GolfAdvisor lists for the links it follows (others say 74.3 and 144), for Magnolia National the 78.1 and slope 137 that Golf Digest once estimated for the club it follows,
 * which has never been rated officially,
 * for Auldhaven the 73.1 and slope 132 usually given for the links it follows, for Heron Lagoon the 76.4 and slope 155 usually given for the longest tees of the course it follows, for Longleaf Sands the 76.5 and slope 144 likewise, for Steelmoor the 77.5 and slope 147 likewise.
 */
export const SITES = [
  { name: 'Palmera', club: 'Palmera Golf Club, Sarawak', first: 0, eighteen: 'full', nines: ['front', 'back'], rating: 36.1, slope: 126, about: 'Rainforest hills, then holes along a warm sea.' },
  { name: 'Cobble Cove', club: 'Cobble Cove Golf Links', first: 18, eighteen: 'head', nines: ['headout', 'headin'], rating: 37.55, slope: 145, about: 'Cliffs, small greens and wind off a cold ocean. Hard when it blows.' },
  { name: 'Magnolia National', club: 'Magnolia National Golf Club', first: 36, eighteen: 'pines', nines: ['pinesout', 'pinesin'], rating: 39.05, slope: 137, about: 'Tall pines, banks of azaleas and a creek that decides rounds. The longest of them all.' },
  { name: 'Auldhaven', club: 'Auldhaven Old Links, Fife', first: 54, eighteen: 'auld', nines: ['auldout', 'auldin'], rating: 36.55, slope: 132, about: 'Seven double greens, a hundred deep pots and a town at the end of it. The wind sets the par.' },
  { name: 'Heron Lagoon', club: 'Heron Lagoon Golf Club, Florida', first: 72, eighteen: 'lagoon', nines: ['lagoonout', 'lagoonin'], rating: 38.2, slope: 155, about: 'Palms, long wastes of sand and water nearly everywhere. The seventeenth is an island.' },
  { name: 'Longleaf Sands', club: 'Longleaf Sands Golf Club, Carolina', first: 90, eighteen: 'sands', nines: ['sandsout', 'sandsin'], rating: 38.25, slope: 144, about: 'Tall pines on bare sand, no long grass at all, and greens shaped like upturned bowls. Easy to hit it, hard to score.' },
  { name: 'Steelmoor', club: 'Steelmoor Country Club, Pennsylvania', first: 108, eighteen: 'steel', nines: ['steelout', 'steelin'], rating: 38.75, slope: 147, about: 'Open hills above a steel town, cut in two by a railway. Church pews, rough that swallows the ball, and the fastest greens anywhere.' },
] as const satisfies { name: string; club: string; first: number; eighteen: Route; nines: readonly Route[]; rating: number; slope: number; about: string }[];
export type { SiteId } from './venue';
export const siteOf = (hole: number): SiteId => Math.floor(hole / 18) as SiteId;
export const siteOn = (route: Route): SiteId => siteOf(ROUTES[route].first);
export const isEighteen = (route: Route): boolean => ROUTES[route].last - ROUTES[route].first === 17;

/** East of the first course there is nothing but sea until the second; the third lies far to the west; the newer ones are a long way north. */
const EAST = 1900, WEST = -2200, NORTH = 3300, SOUTH = -3300, LAID = [() => PALMERA, headland, magnolia, auldhaven, lagoon, longleaf, steelmoor] as const;
/** The server starts with every course laid out already (server/laid.ts). */
const READY = (globalThis as { laid?: Course[] }).laid;
export const courseOf = (site: SiteId): Course => (site && READY?.[site]) || LAID[site]();
const at = (x: number, d: number) => (d > NORTH ? courseOf(x < WEST ? 3 : x > EAST ? 5 : 4) : d < SOUTH ? courseOf(6) : x > EAST ? courseOf(1) : x < WEST ? courseOf(2) : PALMERA), of = (hole: number) => courseOf(siteOf(hole));

export const onHole = (hole: number, a: number, s: number) => of(hole).onHole(hole % 18, a, s);
export const placeOn = (hole: number, x: number, z: number) => of(hole).placeOn(hole % 18, x, z);
export const pinOf = (hole: number): Target => of(hole).PINS[hole % 18];
export const greenOf = (hole: number) => of(hole).GREENS[hole % 18];
export const teeSpot = (hole: number, i: number) => of(hole).teeSpot(hole % 18, i);
export const teeOk = (hole: number, x: number, z: number) => of(hole).teeOk(hole % 18, x, z);
export const nearestTee = (hole: number, x: number, z: number) => of(hole).nearestTee(hole % 18, x, z);
export const lineOfPlay = (hole: number, x: number, z: number) => of(hole).lineOfPlay(hole % 18, x, z);
export const upTop = (hole: number, x: number, z: number) => of(hole).upTop(hole % 18, x, z);
export const fairLie = (hole: number, x: number, z: number, drop = false) => of(hole).fairLie(hole % 18, x, z, drop);

export const greenSdf = (x: number, d: number) => at(x, d).greenSdf(x, d);
export const bunkerSdf = (x: number, d: number) => at(x, d).bunkerSdf(x, d);
export const teeSdf = (x: number, d: number) => at(x, d).teeSdf(x, d);
export const pathSdf = (x: number, d: number) => at(x, d).pathSdf(x, d);
export const fairwaySdf = (x: number, d: number) => at(x, d).fairwaySdf(x, d);
export const poolAt = (x: number, d: number) => at(x, d).poolAt(x, d);
export const edgeOf = (x: number, d: number) => at(x, d).edgeOf(x, d);
export const shoreAt = (x: number, d: number) => at(x, d).shoreAt(x, d);
export const capeSdf = (x: number, d: number) => at(x, d).capeSdf(x, d);
export const groundHeight = (x: number, z: number) => at(x, -z).groundHeight(x, z);
export const groundNormal = (x: number, z: number) => at(x, -z).groundNormal(x, z);
export const surfaceAt = (x: number, z: number) => at(x, -z).surfaceAt(x, z);

/** What a card says about the holes it covers. */
export const cardOf = (route: Route) => {
  const { first, last, name } = ROUTES[route], holes = CARDS.slice(first, last + 1), { rating, slope } = SITES[siteOn(route)];
  return { name, first, last, holes, par: holes.reduce((s, h) => s + h.par, 0), length: holes.reduce((s, h) => s + h.length, 0), rating: (rating * holes.length) / 9, slope };
};

const A = PALMERA.COURSE, on = (x: number, z: number): Venue => at(x, -z).COURSE;
/** Every course as one place to play. */
export const COURSE: Venue = {
  id: 'course', wade: (x, z) => on(x, z).wade!(x, z), raked: (x, z) => !!on(x, z).raked?.(x, z), thick: (x, z) => on(x, z).thick?.(x, z) ?? 0, height: groundHeight, normal: groundNormal, surface: surfaceAt, waterLevel: (x, z) => on(x, z).waterLevel!(x, z),
  trunks: A.trunks, trunksNear: (x, z) => on(x, z).trunksNear!(x, z), bushesNear: (x, z) => on(x, z).bushesNear!(x, z), bush: (x, z) => on(x, z).bush!(x, z), cupNear: (x, z) => on(x, z).cupNear!(x, z),
  targets: A.targets, floods: A.floods, greenSdf, bunkerSdf, inBounds: (x, z) => on(x, z).inBounds(x, z), indoors: (x, z) => on(x, z).indoors!(x, z), deck: (x, z) => on(x, z).deck(x, z), solidsNear: (x, z) => on(x, z).solidsNear(x, z), peg: (x, z) => on(x, z).peg(x, z),
  start: (i, h = 0) => of(h).COURSE.start(i, h % 18), parking: (i, h = 0) => of(h).COURSE.parking(i, h % 18),
};
