/**
 * The courses of the game, and which holes a round is played over. Holes are numbered straight through all of them: 0 to 17 are
 * Palmera (`palmera.ts`), 18 to 35 Cormorant Head (`headland.ts`). Each is a place of its own, far from the other in the same
 * world, so anything that asks about a spot on the ground or about a hole gets its answer from the right one.
 *
 * The second course is only laid out when somebody asks for it.
 */
import { HOLES as HEADLAND_HOLES, headland } from './headland';
import type { Course, HoleCard, HoleSpec } from './layout';
import { HOLES as PALMERA_HOLES, PALMERA } from './palmera';
import type { Target } from './range';
import type { Venue } from './venue';

export { BRIDGE_HALF_WIDTH, GIMME, MARKERS, PATH_HALF, SEA, TEE_DEPTH, TEE_WIDTH, TWO_CLUBS, type Course, type HoleCard, type HoleSpec, type Pool, type Strip, type Tree } from './layout';
export { CLUBHOUSE, PALMERA } from './palmera';

export const HOLES: HoleSpec[] = [...PALMERA_HOLES, ...HEADLAND_HOLES];
export const CARDS: HoleCard[] = HOLES;
/** Which holes a round is played over. */
export const ROUTES = {
  full: { name: '18 holes', first: 0, last: 17 }, front: { name: 'Mountain Nine', first: 0, last: 8 }, back: { name: 'Ocean Nine', first: 9, last: 17 },
  head: { name: 'Cormorant Head', first: 18, last: 35 }, headout: { name: 'Clifftop Nine', first: 18, last: 26 }, headin: { name: 'Headland Nine', first: 27, last: 35 },
} as const;
export type Route = keyof typeof ROUTES;
export const cleanRoute = (v: unknown): Route => (typeof v === 'string' && Object.hasOwn(ROUTES, v) ? (v as Route) : 'front');

/**
 * The clubs. How hard each nine plays from the blue tees is half of an eighteen-hole rating, as nobody publishes one for a nine:
 * for Palmera the 72.2 and slope 126 that 18Birdies lists for Damai (other listings differ by up to a stroke), for Cormorant Head
 * the 75.1 and slope 145 that GolfAdvisor lists for the links it follows (others say 74.3 and 144).
 */
export const SITES = [
  { name: 'Palmera', club: 'Palmera Golf Club, Sarawak', first: 0, eighteen: 'full', nines: ['front', 'back'], rating: 36.1, slope: 126, about: 'Rainforest hills, then holes along a warm sea.' },
  { name: 'Cormorant Head', club: 'Cormorant Head Golf Links', first: 18, eighteen: 'head', nines: ['headout', 'headin'], rating: 37.55, slope: 145, about: 'Cliffs, small greens and wind off a cold ocean. The harder of the two.' },
] as const satisfies { name: string; club: string; first: number; eighteen: Route; nines: readonly Route[]; rating: number; slope: number; about: string }[];
export type SiteId = 0 | 1;
export const siteOf = (hole: number): SiteId => (hole < 18 ? 0 : 1);
export const siteOn = (route: Route): SiteId => siteOf(ROUTES[route].first);
export const isEighteen = (route: Route): boolean => ROUTES[route].last - ROUTES[route].first === 17;

/** Between the two courses there is nothing but sea. */
const BETWEEN = 1900;
export const courseOf = (site: SiteId): Course => (site ? headland() : PALMERA);
const at = (x: number) => (x > BETWEEN ? headland() : PALMERA), of = (hole: number) => courseOf(siteOf(hole));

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

export const greenSdf = (x: number, d: number) => at(x).greenSdf(x, d);
export const bunkerSdf = (x: number, d: number) => at(x).bunkerSdf(x, d);
export const teeSdf = (x: number, d: number) => at(x).teeSdf(x, d);
export const pathSdf = (x: number, d: number) => at(x).pathSdf(x, d);
export const fairwaySdf = (x: number, d: number) => at(x).fairwaySdf(x, d);
export const poolAt = (x: number, d: number) => at(x).poolAt(x, d);
export const edgeOf = (x: number, d: number) => at(x).edgeOf(x, d);
export const shoreAt = (x: number, d: number) => at(x).shoreAt(x, d);
export const capeSdf = (x: number, d: number) => at(x).capeSdf(x, d);
export const groundHeight = (x: number, z: number) => at(x).groundHeight(x, z);
export const groundNormal = (x: number, z: number) => at(x).groundNormal(x, z);
export const surfaceAt = (x: number, z: number) => at(x).surfaceAt(x, z);

/** What a card says about the holes it covers. */
export const cardOf = (route: Route) => {
  const { first, last, name } = ROUTES[route], holes = CARDS.slice(first, last + 1), { rating, slope } = SITES[siteOn(route)];
  return { name, first, last, holes, par: holes.reduce((s, h) => s + h.par, 0), length: holes.reduce((s, h) => s + h.length, 0), rating: (rating * holes.length) / 9, slope };
};

const A = PALMERA.COURSE, on = (x: number): Venue => (x > BETWEEN ? headland().COURSE : A);
/** Every course as one place to play. */
export const COURSE: Venue = {
  id: 'course', wade: (x, z) => on(x).wade!(x, z), height: groundHeight, normal: groundNormal, surface: surfaceAt, waterLevel: (x, z) => on(x).waterLevel!(x, z),
  trunks: A.trunks, trunksNear: (x, z) => on(x).trunksNear!(x, z), bushesNear: (x, z) => on(x).bushesNear!(x, z), bush: (x, z) => on(x).bush!(x, z), cupNear: (x, z) => on(x).cupNear!(x, z),
  targets: A.targets, floods: A.floods, greenSdf, bunkerSdf, inBounds: (x, z) => on(x).inBounds(x, z), indoors: (x, z) => on(x).indoors!(x, z), deck: (x, z) => on(x).deck(x, z), solidsNear: (x, z) => on(x).solidsNear(x, z), peg: (x, z) => on(x).peg(x, z),
  start: (i, h = 0) => of(h).COURSE.start(i, h % 18), parking: (i, h = 0) => of(h).COURSE.parking(i, h % 18),
};
