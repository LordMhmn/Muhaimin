/**
 * Palmera, the first club in the game: the Mountain Nine out, the Ocean Nine home. Modelled on the nines of the same names at Damai Golf
 * and Country Club, Sarawak.
 *
 * Pars, stroke indexes and blue-tee lengths are the club's own scorecard. The way each hole bends, and where its lakes,
 * creeks and bunkers lie, follow the club's hole diagrams. No survey of the heights is published, so the climbs, drops and
 * side slopes are designed here to suit a course in the foothills of Mount Santubong, with the sea to the west.
 *
 * The Ocean Nine keeps the club's lengths, hazards and doglegs, and is tighter and more wooded than the real one on purpose. Its last
 * three holes run up the shore with the sea on the left and forest on the right, and the 15th looks straight out to it.
 *
 * Every hole is written down as a golfer would describe it: `a` metres along its centre line from the tee and `s` metres
 * to the right of it. World axes are as on the range: +x right (east), +y up, and d = -z (north).
 */
import { getClub } from './clubs';
import { MAST_RADIUS, type Flood } from './hours';
import { HOUSE_SOLIDS, HOUSE, houseFloor, inView, levelled } from './clubhouse';
import { DEG, clamp, fbm2, lerp, noise2, rng, smoothstep, type Vec3 } from './math';
import { ellipseSdf, type Bush, type Ellipse, type Palm, type Spot2, type Surface, type Target } from './range';
import { Cells, box, clearance, post, type Solid, type Stand, type Venue } from './venue';

export interface HoleCard { n: number; par: number; index: number; length: number; name: string; note: string }
interface Bunker { a: number; s: number; rx: number; rd: number; rot?: number }
/** A lake or creek as a chain of discs: along, side, radius. */
interface Water { kind: 'lake' | 'creek'; pts: [number, number, number][]; drop?: number }
export interface HoleSpec extends HoleCard {
  start: [number, number]; heading: number;
  /** Lengths and how much each turns, positive to the right. They add up to the length of the hole. */
  bends: [number, number][];
  /** Height above the sea along the hole. */
  climb: [number, number][];
  /** Fall across the hole in percent, positive when the right side is lower. */
  tilt: [number, number][];
  /** Where the fairway starts and how wide it is; par threes have none. */
  fairway: [number, number] | null;
  green: { rx: number; rd: number; rot: number; lift: number; slope: [number, number]; pin: [number, number] };
  bunkers: Bunker[]; water: Water[];
  /** Side of the cart path, and how far out if not the usual. */ path: 1 | -1; pathAt?: number; /** Where beside the hole the path from the last green joins, if not at the back tee. */ pathFrom?: number;
  /** Forward tees, metres to the green. */ tees: [number, number];
  /** Plays along the shore, with the sea on its left. */ shore?: true; /** Woods thicker than usual, 1 being usual, and standing closer in. */ woods?: number;
}

export const HOLES: HoleSpec[] = [
  { n: 1, par: 5, index: 7, length: 516, name: 'The Long Bend', note: 'Lake all along the left. The second shot swings right and climbs.',
    start: [0, 0], heading: -13, bends: [[110, 2], [210, 34], [196, -14]], climb: [[0, 24], [70, 14], [250, 13], [380, 17], [450, 21], [516, 27]], tilt: [[0, 0], [150, -3], [300, 2], [420, 4], [516, 1]],
    fairway: [112, 18], green: { rx: 11, rd: 10, rot: 0.2, lift: 0.9, slope: [2.6, 0.6], pin: [2.5, 2] }, path: 1, tees: [490, 452],
    bunkers: [{ a: 348, s: -21, rx: 6, rd: 9 }, { a: 388, s: -23, rx: 5, rd: 8 }, { a: 372, s: 22, rx: 5, rd: 8 }, { a: 470, s: -17, rx: 5, rd: 7 }, { a: 500, s: -10, rx: 3.6, rd: 3 }, { a: 268, s: 20.5, rx: 4.6, rd: 8 }],
    water: [{ kind: 'creek', pts: [[88, 60, 3], [86, 40, 2.2], [84, 0, 1.9], [92, -30, 2.4], [112, -42, 4]] }, { kind: 'lake', pts: [[125, -44, 13], [180, -42, 17], [245, -42, 18], [302, -44, 13]] }] },
  { n: 2, par: 4, index: 3, length: 384, name: 'Lakeside Climb', note: 'Uphill all the way home. Water left of the landing area.',
    start: [96, 566], heading: 96, bends: [[180, -6], [204, -7]], climb: [[0, 33], [60, 28], [200, 32], [300, 39], [384, 48]], tilt: [[0, 0], [120, -2], [240, -3], [330, 2], [384, 0]],
    fairway: [74, 16], green: { rx: 10, rd: 11, rot: 0.5, lift: 1, slope: [3, -0.8], pin: [-2, 3] }, path: 1, tees: [329, 287],
    bunkers: [{ a: 318, s: -16, rx: 5, rd: 7 }, { a: 358, s: -14, rx: 5, rd: 7, rot: 0.4 }, { a: 214, s: 18.5, rx: 4.6, rd: 8 }],
    water: [{ kind: 'lake', pts: [[158, -41, 11], [198, -40, 15], [240, -41, 12]] }, { kind: 'lake', pts: [[190, 46, 7], [203, 47, 8]] }] },
  { n: 3, par: 3, index: 17, length: 134, name: 'Santubong Steps', note: 'A small raised green. Deep sand short left, a stream all down the right.',
    start: [512, 540], heading: 166, bends: [[134, 0]], climb: [[0, 53], [45, 45], [95, 47], [134, 55]], tilt: [[0, 0], [60, 3], [134, 1]],
    fairway: null, green: { rx: 9.5, rd: 9, rot: 0, lift: 1.7, slope: [2.4, 0.4], pin: [1.5, 1] }, path: -1, tees: [116, 93],
    bunkers: [{ a: 121, s: -9, rx: 5.5, rd: 4.5 }, { a: 118, s: -17, rx: 5, rd: 4.4, rot: 0.6 }, { a: 129, s: -15.5, rx: 4, rd: 6 }, { a: 117.5, s: 4.5, rx: 3.6, rd: 2.7 }],
    water: [{ kind: 'creek', pts: [[8, 30, 3], [45, 27, 3.4], [85, 24, 3.6], [120, 21, 3.4], [150, 24, 3]], drop: 1.3 }] },
  { n: 4, par: 4, index: 13, length: 372, name: 'Rainforest Drop', note: 'Not one bunker. Downhill through the trees, a creek short of the green.',
    start: [474, 358], heading: 262, bends: [[170, 5], [202, 6]], climb: [[0, 63], [55, 54], [200, 43], [290, 35], [372, 36]], tilt: [[0, 0], [120, 5], [230, 4], [320, 0], [372, 0]],
    fairway: [66, 14.5], green: { rx: 10, rd: 10, rot: 0.8, lift: 0.8, slope: [2.2, 1], pin: [-2, -2] }, path: 1, tees: [353, 311],
    bunkers: [], water: [{ kind: 'lake', pts: [[258, -39, 9], [288, -38, 12], [318, -40, 9]] }, { kind: 'creek', pts: [[306, -32, 3], [306, -12, 1.9], [303, 12, 1.8], [309, 40, 2], [312, 58, 2.2]] }] },
  { n: 5, par: 4, index: 1, length: 391, name: 'The Mountain', note: 'The hardest hole. Over the stream, then up toward Santubong.',
    start: [92, 232], heading: 88, bends: [[391, 6]], climb: [[0, 42], [55, 33], [95, 31], [180, 36], [300, 47], [391, 57]], tilt: [[0, 0], [130, 3], [250, 5], [340, 2], [391, 0]],
    fairway: [116, 16], green: { rx: 10.5, rd: 10, rot: 0.3, lift: 1.2, slope: [3, 0.5], pin: [2, 2.5] }, path: -1, tees: [370, 331],
    bunkers: [{ a: 209, s: -20, rx: 5.5, rd: 10 }, { a: 370, s: -12, rx: 4.4, rd: 6 }, { a: 382, s: -16.5, rx: 4, rd: 6.4 }, { a: 362, s: 9, rx: 3.4, rd: 3.4 }, { a: 370, s: 14, rx: 3.4, rd: 3.6 }, { a: 380, s: 17, rx: 3.2, rd: 4 }, { a: 246, s: 19, rx: 4.6, rd: 8 }],
    water: [{ kind: 'creek', pts: [[88, 58, 2.6], [94, 30, 2.3], [97, 0, 2.1], [92, -30, 2.4], [90, -58, 2.6]], drop: 1.2 }] },
  { n: 6, par: 3, index: 11, length: 200, name: 'Sand and Sky', note: 'A long drop shot. The great bunker eats anything short and left.',
    start: [548, 186], heading: 184, bends: [[200, 3]], climb: [[0, 66], [50, 53], [130, 47], [200, 48]], tilt: [[0, 0], [100, 3], [200, 0]],
    fairway: null, green: { rx: 11.5, rd: 10.5, rot: -0.3, lift: 1, slope: [2.4, -0.7], pin: [3, 2] }, path: 1, tees: [179, 158],
    bunkers: [{ a: 184, s: -8, rx: 6.5, rd: 4.6 }, { a: 188, s: -17, rx: 6, rd: 6, rot: 0.5 }, { a: 197, s: -18.5, rx: 4.5, rd: 6 }, { a: 210, s: 11.5, rx: 5, rd: 4, rot: -0.6 }],
    water: [{ kind: 'lake', pts: [[28, -29, 9], [54, -28, 12], [82, -30, 9]] }] },
  { n: 7, par: 4, index: 15, length: 319, name: 'Sand Gate', note: 'Short and downhill. Sand pinches the drive and rings the green.',
    start: [494, -16], heading: 268, bends: [[150, 3], [169, 9]], climb: [[0, 53], [50, 45], [180, 37], [260, 30], [319, 31]], tilt: [[0, 0], [130, -4], [230, -3], [319, 0]],
    fairway: [64, 16], green: { rx: 11, rd: 9.5, rot: 0, lift: 0.9, slope: [2.6, 0], pin: [-3, 1] }, path: 1, tees: [275, 243],
    bunkers: [{ a: 214, s: -20, rx: 5, rd: 11 }, { a: 217, s: 20, rx: 5, rd: 10 }, { a: 246, s: -21, rx: 4.5, rd: 6 }, { a: 303, s: -11, rx: 6, rd: 5, rot: 0.4 }, { a: 304, s: 11, rx: 6, rd: 5, rot: -0.4 }, { a: 322, s: 16.5, rx: 4, rd: 6 }],
    water: [] },
  { n: 8, par: 5, index: 9, length: 503, name: 'Around the Lake', note: 'Left off the tee, then right around the water. Out of bounds right.',
    start: [142, -84], heading: 166, bends: [[170, -8], [160, 26], [173, 24]], climb: [[0, 36], [60, 27], [200, 21], [330, 16], [430, 13], [503, 15]], tilt: [[0, 0], [150, -3], [300, 3], [420, 2], [503, 0]],
    fairway: [82, 17], green: { rx: 10.5, rd: 10, rot: 0.5, lift: 0.9, slope: [2.6, -0.8], pin: [2, -1] }, path: -1, tees: [484, 429],
    bunkers: [{ a: 434, s: -21, rx: 5, rd: 8 }, { a: 478, s: -13, rx: 4.6, rd: 6.5 }, { a: 508, s: -14, rx: 4.6, rd: 5 }, { a: 471, s: 8, rx: 5, rd: 3.6 }, { a: 218, s: -20.5, rx: 4.8, rd: 8.5 }],
    water: [{ kind: 'lake', pts: [[340, 42, 12], [385, 44, 18], [430, 42, 18], [474, 35, 13]] }] },
  { n: 9, par: 4, index: 5, length: 375, name: 'Home by the Water', note: 'Sweeps left around the lake and climbs to the clubhouse.',
    start: [50, -500], heading: 12, bends: [[130, -6], [140, -22], [105, -10]], climb: [[0, 21], [55, 13], [240, 13], [320, 18], [375, 24]], tilt: [[0, 0], [120, -2], [240, -4], [330, 0], [375, 0]],
    fairway: [70, 17], green: { rx: 11, rd: 10, rot: -0.4, lift: 1, slope: [2.8, 0.6], pin: [-2.5, 2] }, path: -1, pathAt: 24, tees: [351, 312],
    bunkers: [{ a: 226, s: 21, rx: 5, rd: 8 }, { a: 257, s: 22, rx: 5, rd: 8 }, { a: 373, s: -15.5, rx: 4, rd: 7 }, { a: 389, s: -5, rx: 6, rd: 3.6 }, { a: 322, s: 17, rx: 4.2, rd: 6.5 }],
    water: [{ kind: 'lake', pts: [[78, -46, 11], [140, -49, 17], [210, -50, 18], [275, -48, 15], [318, -45, 10]] }, { kind: 'lake', pts: [[338, 37, 9], [368, 33, 11], [398, 30, 10]] }] },
  // ---- The Ocean Nine
  { n: 10, par: 4, index: 6, length: 335, name: 'Down to the Sea', note: 'Water all along the left off the tee. Bends left between three bunkers.',
    start: [-62, -132], heading: 194, bends: [[170, -6], [165, -16]], climb: [[0, 25], [80, 19], [200, 16], [335, 19]], tilt: [[0, 0], [120, 2], [240, -2], [335, 0]], woods: 1.35,
    fairway: [78, 13.5], green: { rx: 9.5, rd: 10, rot: 0.3, lift: 1, slope: [2.8, 0.7], pin: [-2, 2] }, path: 1, tees: [300, 267],
    bunkers: [{ a: 206, s: -17.5, rx: 4.6, rd: 8 }, { a: 236, s: -16.5, rx: 4.4, rd: 6.5 }, { a: 214, s: 17, rx: 4.4, rd: 7 }, { a: 317, s: -11.5, rx: 4, rd: 5 }],
    water: [{ kind: 'creek', pts: [[46, 50, 2.6], [47, 24, 2], [44, 0, 1.9], [45, -22, 2.4]] }, { kind: 'lake', pts: [[56, -36, 11], [96, -37, 15], [140, -37, 14], [172, -35, 9]] }] },
  { n: 11, par: 5, index: 4, length: 493, name: 'The Narrows', note: 'Water left twice, forest right. Deep sand short left of the green.',
    start: [-92, -524], heading: 188, bends: [[250, -5], [243, -9]], climb: [[0, 21], [90, 15], [220, 14], [370, 15], [493, 20]], tilt: [[0, 0], [140, 3], [300, 2], [420, -2], [493, 0]], woods: 1.35,
    fairway: [104, 14], green: { rx: 9.5, rd: 9.5, rot: 0, lift: 1.1, slope: [2.8, -0.6], pin: [2, 2] }, path: 1, tees: [466, 426],
    bunkers: [{ a: 236, s: 17.5, rx: 4.4, rd: 8 }, { a: 396, s: -16, rx: 4.6, rd: 7 }, { a: 420, s: -13.5, rx: 4.2, rd: 5 }, { a: 474, s: -9.5, rx: 6, rd: 5.5, rot: 0.4 }],
    water: [{ kind: 'lake', pts: [[108, -39, 11], [148, -37, 14], [190, -38, 11]] }, { kind: 'lake', pts: [[292, -36, 10], [328, -34, 13], [364, -36, 10]] }] },
  { n: 12, par: 4, index: 10, length: 356, name: 'Lagoon Side', note: 'A narrow fairway with the lagoon hard on the right. Three bunkers short left.',
    start: [-56, -1048], heading: 66, bends: [[180, -8], [176, 6]], climb: [[0, 23], [80, 17], [230, 16], [356, 21]], tilt: [[0, 0], [110, 3], [250, 3], [356, 0]], woods: 1.4,
    fairway: [72, 12.5], green: { rx: 10, rd: 9, rot: 0.2, lift: 1.1, slope: [2.8, 0.8], pin: [2.5, -1] }, path: -1, tees: [336, 292],
    bunkers: [{ a: 334, s: -10.5, rx: 5, rd: 4.6 }, { a: 344, s: -16.5, rx: 4.4, rd: 6 }, { a: 337, s: 2, rx: 3.6, rd: 2.8 }],
    water: [{ kind: 'lake', pts: [[44, 37, 10], [100, 35, 13], [170, 35, 14], [240, 36, 13], [306, 35, 10]] }] },
  { n: 13, par: 4, index: 2, length: 418, name: 'The Long Carry', note: 'The hardest of the nine. A creek cuts across short of the green.',
    start: [306, -912], heading: 206, bends: [[210, 3], [208, 4]], climb: [[0, 26], [90, 21], [260, 20], [330, 19], [418, 25]], tilt: [[0, 0], [130, -2], [280, 2], [418, 0]], woods: 1.4,
    fairway: [96, 13], green: { rx: 10, rd: 10.5, rot: 0.5, lift: 1.1, slope: [3, 0.4], pin: [-1.5, 3] }, path: 1, tees: [395, 358],
    bunkers: [], water: [{ kind: 'lake', pts: [[286, -38, 10], [318, -36, 13], [352, -38, 10]] }, { kind: 'creek', pts: [[322, -28, 3], [324, -10, 2.2], [321, 10, 2], [326, 34, 2.1], [322, 54, 2.4]] }] },
  { n: 14, par: 3, index: 12, length: 188, name: 'Jungle Gate', note: 'Over the stream to a green shut in by trees. Two bunkers left, one right.',
    start: [70, -1316], heading: 286, bends: [[188, 0]], climb: [[0, 31], [14, 30.8], [30, 28], [50, 24], [130, 23], [188, 26]], tilt: [[0, 0], [90, 2], [188, 0]], woods: 1.45,
    fairway: null, green: { rx: 10, rd: 10, rot: 0.2, lift: 1.1, slope: [2.6, -0.5], pin: [-1, 1] }, path: 1, pathFrom: 22, tees: [176, 158],
    bunkers: [{ a: 172, s: -10.5, rx: 5, rd: 4.4 }, { a: 184, s: -15.5, rx: 4, rd: 5.6 }, { a: 178, s: 13.5, rx: 4.2, rd: 5 }],
    water: [{ kind: 'creek', pts: [[52, 48, 2.6], [56, 22, 2.4], [52, 0, 2.6], [58, -24, 2.4], [54, -50, 2.8]] }] },
  { n: 15, par: 4, index: 14, length: 361, name: 'First Sight', note: 'Downhill to the ocean. One great bunker in the middle of the fairway.',
    start: [-158, -1236], heading: 289, bends: [[180, 1], [181, -2]], climb: [[0, 35], [70, 25], [200, 13.5], [300, 9], [361, 8.4]], tilt: [[0, 0], [150, -2], [280, 1], [361, 0]], woods: 1.4,
    fairway: [84, 16], green: { rx: 9.5, rd: 10.5, rot: 0, lift: 0.9, slope: [2.6, 0.5], pin: [-2.5, 2] }, path: 1, tees: [339, 313],
    bunkers: [{ a: 212, s: 0.5, rx: 5.6, rd: 9 }, { a: 341, s: 9, rx: 5.4, rd: 5, rot: -0.3 }],
    water: [{ kind: 'lake', pts: [[50, -30, 8], [78, -31, 11], [108, -34, 9]] }] },
  { n: 16, par: 4, index: 8, length: 358, name: 'Shoreline', note: 'Ocean all down the left. Sand pinches the drive on both sides.',
    start: [-530, -1070], heading: 15, bends: [[170, 4], [188, 1]], climb: [[0, 9.6], [70, 7.4], [220, 7], [358, 8]], tilt: [[0, 0], [120, -2], [250, -2.5], [358, 0]], shore: true, woods: 1.6,
    fairway: [70, 12.5], green: { rx: 9, rd: 10, rot: 0.2, lift: 0.9, slope: [2.6, 0.8], pin: [1.5, 2] }, path: 1, tees: [334, 292],
    bunkers: [{ a: 222, s: -15.5, rx: 4, rd: 8 }, { a: 228, s: 16, rx: 4.2, rd: 8.5 }, { a: 341, s: -9.5, rx: 5, rd: 4.6, rot: 0.3 }], water: [] },
  { n: 17, par: 3, index: 16, length: 141, name: 'Sea Breeze', note: 'A short iron along the shore. Miss left and it is in the ocean.',
    start: [-398, -668], heading: 12, bends: [[141, 0]], climb: [[0, 11], [50, 7], [141, 8.2]], tilt: [[0, 0], [70, -2], [141, 0]], shore: true, woods: 1.6,
    fairway: null, green: { rx: 9, rd: 8.5, rot: 0.1, lift: 1.2, slope: [2.6, 0.6], pin: [-1.5, 1] }, path: 1, tees: [127, 108],
    bunkers: [{ a: 127, s: -8.5, rx: 4.8, rd: 4.2 }, { a: 138, s: 13, rx: 4, rd: 5.4 }], water: [] },
  { n: 18, par: 5, index: 18, length: 469, name: 'Ocean Home', note: 'Over the bay, then left round the shore all the way to the clubhouse.',
    start: [-340, -478], heading: 40, bends: [[150, -4], [170, -30], [149, -8]], climb: [[0, 11], [60, 7.5], [280, 7.5], [390, 10], [469, 14]], tilt: [[0, 0], [140, -2], [300, -3], [400, -1], [469, 0]], shore: true, woods: 1.6,
    fairway: [112, 14], green: { rx: 10, rd: 10, rot: -0.3, lift: 1.1, slope: [2.8, 0.7], pin: [-2.5, 2] }, path: 1, tees: [416, 365],
    bunkers: [{ a: 236, s: 18, rx: 4.6, rd: 8 }, { a: 264, s: 18.5, rx: 4.4, rd: 7.5 }, { a: 455, s: -10, rx: 4.2, rd: 4.6 }], water: [] },
];
/** Which holes a round is played over. */
export const ROUTES = { full: { name: '18 holes', first: 0, last: 17 }, front: { name: 'Mountain Nine', first: 0, last: 8 }, back: { name: 'Ocean Nine', first: 9, last: 17 } } as const;
export type Route = keyof typeof ROUTES;
export const cleanRoute = (v: unknown): Route => (typeof v === 'string' && v in ROUTES ? (v as Route) : 'front');

export const SEA = 0;
export const TEE_WIDTH = 5.4, TEE_DEPTH = 4.6;
export const CLUBHOUSE = { x: -16, d: -62, level: 26 };

// ---------------------------------------------------------------- centre lines
/** A strip of ground with a height along it: a hole, or the way to the next one. */
export interface Strip { hole: number | null; x: number[]; d: number[]; h: number[]; y: number[]; tilt: number[]; step: number; length: number; flat: number; walk: number }
const keyed = (k: [number, number][], a: number): number => {
  if (a <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (a <= k[i][0]) return lerp(k[i - 1][1], k[i][1], (a - k[i - 1][0]) / (k[i][0] - k[i - 1][0]));
  return k[k.length - 1][1];
};
/** Rounds the corners off a profile without moving its ends much. */
const relax = (v: number[], r: number, passes = 2): number[] => {
  for (let p = 0; p < passes; p++) v = v.map((_, i) => { const n = Math.min(r, i, v.length - 1 - i); let s = 0; for (let k = -n; k <= n; k++) s += v[i + k]; return s / (2 * n + 1); });
  return v;
};
const STEP = 4;
/** Carries on past both ends of a hole so tees and greens sit on proper ground. */
const LEAD = 28;

function strip(h: HoleSpec): Strip {
  const n = Math.round((h.length + LEAD * 2) / STEP), step = (h.length + LEAD * 2) / n, x: number[] = [], d: number[] = [], hd: number[] = [], y: number[] = [], tilt: number[] = [];
  const turned = (a: number) => { let t = 0, at = 0; for (const [l, b] of h.bends) { t += b * clamp((a - at) / l, 0, 1); at += l; } return h.heading + t; };
  let px = h.start[0] - Math.sin(h.heading * DEG) * LEAD, pd = h.start[1] - Math.cos(h.heading * DEG) * LEAD;
  for (let i = 0; i <= n; i++) {
    const a = i * step - LEAD; x.push(px); d.push(pd); hd.push(turned(a)); y.push(keyed(h.climb, a)); tilt.push(keyed(h.tilt, a));
    const m = turned(a + step / 2) * DEG; px += Math.sin(m) * step; pd += Math.cos(m) * step;
  }
  return { hole: h.n - 1, x, d, h: hd, y: relax(y, 5), tilt: relax(tilt, 4), step, length: h.length + LEAD * 2, flat: 26, walk: 42 };
}
const holeStrips = HOLES.map(strip);
/** World position of a point described along a hole. */
export function onHole(i: number, a: number, s: number): Spot2 {
  const c = holeStrips[i], u = clamp((a + LEAD) / c.step, 0, c.x.length - 1.0001), k = Math.floor(u), f = u - k, h = lerp(c.h[k], c.h[k + 1], f) * DEG;
  return { x: lerp(c.x[k], c.x[k + 1], f) + Math.cos(h) * s, d: lerp(c.d[k], c.d[k + 1], f) - Math.sin(h) * s };
}
const headingAt = (i: number, a: number) => { const c = holeStrips[i], u = clamp((a + LEAD) / c.step, 0, c.x.length - 1.0001), k = Math.floor(u); return lerp(c.h[k], c.h[k + 1], u - k); };
const heightAt = (c: Strip, u: number) => { const k = clamp(Math.floor(u), 0, c.y.length - 2); return lerp(c.y[k], c.y[k + 1], u - k); };

/** Which side of a first tee the carts wait on. */
const PARK: Record<number, number> = { 0: 1, 9: 1 };
/** The walk or drive from one place to another, as a smooth strip. */
function link(pts: Spot2[], y0: number, y1: number): Strip {
  const x: number[] = [], d: number[] = [], y: number[] = [], h: number[] = [], tilt: number[] = [], dense: Spot2[] = [];
  const at = (i: number) => pts[clamp(i, 0, pts.length - 1)];
  for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < 24; k++) {
    const t = k / 24, f = (a: number, b: number, c: number, e: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - e) * t * t + (3 * b - a - 3 * c + e) * t * t * t);
    dense.push({ x: f(at(i - 1).x, at(i).x, at(i + 1).x, at(i + 2).x), d: f(at(i - 1).d, at(i).d, at(i + 1).d, at(i + 2).d) });
  }
  dense.push(pts[pts.length - 1]);
  let total = 0; for (let i = 1; i < dense.length; i++) total += Math.hypot(dense[i].x - dense[i - 1].x, dense[i].d - dense[i - 1].d);
  const n = Math.max(3, Math.round(total / STEP)), step = total / n;
  let i = 1, run = 0;
  for (let k = 0; k <= n; k++) {
    const want = k * step;
    for (;;) { const l = Math.hypot(dense[i].x - dense[i - 1].x, dense[i].d - dense[i - 1].d); if (run + l >= want || i === dense.length - 1) { const f = l ? clamp((want - run) / l, 0, 1) : 0; x.push(lerp(dense[i - 1].x, dense[i].x, f)); d.push(lerp(dense[i - 1].d, dense[i].d, f)); break; } run += l; i++; }
    y.push(lerp(y0, y1, smoothstep(0, 1, k / n))); tilt.push(0);
  }
  for (let k = 0; k <= n; k++) { const p = Math.max(0, k - 1), q = Math.min(n, k + 1); h.push(Math.atan2(x[q] - x[p], d[q] - d[p]) / DEG); }
  return { hole: null, x, d, h, y, tilt, step, length: total, flat: 4, walk: 7 };
}

// Cart paths: beside each hole, then on to the next tee. Each is one continuous line.
const PATH_SIDE = 31;
export const PATH_HALF = 1.3;
export interface PathLine { pts: (Spot2 & { y: number })[] }
const pathOf = (i: number): Spot2[] => {
  const h = HOLES[i], out: Spot2[] = [], par3 = h.par === 3, side = (a: number) => h.path * (lerp(9, h.pathAt ?? (par3 ? 29 : PATH_SIDE), smoothstep(-6, 40, a)) - 3 * smoothstep(h.length - 60, h.length, a) + 1.8 * Math.sin(a * 0.018 + i));
  for (let a = h.pathFrom ?? -8; a <= h.length + 2; a += 6) out.push(onHole(i, a, side(a)));
  return out;
};
const holePaths = HOLES.map((_, i) => pathOf(i));
const links: Strip[] = [];
/** The rough route. It is eased into the line that is actually paved further down, once the hazards are known. */
const routes: Spot2[][] = HOLES.map((_, i) => {
  // Each nine is a loop of its own, out from the clubhouse and back.
  const from = holePaths[i][holePaths[i].length - 1], next = i % 9 === 8 ? i - 8 : i + 1, to = holePaths[next][0];
  const out = onHole(i, HOLES[i].length + 25, HOLES[i].path * 28), into = onHole(next, -25, HOLES[next].path * 7);
  const l = link(Math.hypot(from.x - to.x, from.d - to.d) < 45 ? [from, to] : [from, out, into, to], heightAt(holeStrips[i], (HOLES[i].length + LEAD) / holeStrips[i].step), HOLES[next].climb[0][1]);
  links.push(l);
  return [...holePaths[i], ...l.x.map((x, k) => ({ x, d: l.d[k] })).slice(1, -1), to];
});
export const STRIPS: Strip[] = [...holeStrips, ...links];

// ---------------------------------------------------------------- lookup
const X0 = -700, X1 = 860, D0 = -1560, D1 = 800, CELL = 16, NX = Math.ceil((X1 - X0) / CELL), ND = Math.ceil((D1 - D0) / CELL), REACH = 74;
interface Near { strip: number; from: number; to: number }
/** For every cell, the stretch of each strip that could be the closest part of it. */
const cells: Near[][] = Array.from({ length: NX * ND }, () => []);
STRIPS.forEach((c, si) => {
  const reach = c.hole === null ? 34 : REACH, best = new Map<number, number>(), hits: [number, number, number][] = [];
  for (let k = 0; k < c.x.length - 1; k++) {
    const mx = (c.x[k] + c.x[k + 1]) / 2, md = (c.d[k] + c.d[k + 1]) / 2, R = reach + CELL;
    for (let i = Math.max(0, Math.floor((mx - R - X0) / CELL)); i <= Math.min(NX - 1, Math.floor((mx + R - X0) / CELL)); i++) for (let j = Math.max(0, Math.floor((md - R - D0) / CELL)); j <= Math.min(ND - 1, Math.floor((md + R - D0) / CELL)); j++) {
      const q = Math.hypot(X0 + (i + 0.5) * CELL - mx, D0 + (j + 0.5) * CELL - md); if (q > R) continue;
      const key = j * NX + i; hits.push([key, k, q]); best.set(key, Math.min(best.get(key) ?? Infinity, q));
    }
  }
  const span = new Map<number, Near>();
  for (const [key, k, q] of hits) if (q <= best.get(key)! + CELL * 1.5 + STEP) { const n = span.get(key); if (n) { n.from = Math.min(n.from, k); n.to = Math.max(n.to, k); } else { const m = { strip: si, from: k, to: k }; span.set(key, m); cells[key].push(m); } }
});
const cellAt = (x: number, d: number): Near[] => { const i = Math.floor((x - X0) / CELL), j = Math.floor((d - D0) / CELL); return i < 0 || j < 0 || i >= NX || j >= ND ? EMPTY : cells[j * NX + i]; };
const EMPTY: Near[] = [];

/** Closest point of a strip: `u` in samples along it, `s` metres to the right of it. */
export interface Along { strip: Strip; u: number; s: number; /** Metres from the line, also past its ends. */ off: number }
function along(n: Near, x: number, d: number): Along {
  const c = STRIPS[n.strip]; let best = Infinity, u = 0, side = 0;
  for (let k = n.from; k <= n.to; k++) {
    const ax = c.x[k], ad = c.d[k], bx = c.x[k + 1] - ax, bd = c.d[k + 1] - ad, l2 = bx * bx + bd * bd, t = clamp(((x - ax) * bx + (d - ad) * bd) / l2, 0, 1);
    const ox = x - ax - bx * t, od = d - ad - bd * t, q = ox * ox + od * od;
    if (q < best) { best = q; u = k + t; side = ox * bd - od * bx; }
  }
  const off = Math.sqrt(best); return { strip: c, u, s: side < 0 ? -off : off, off };
}
/** Where a point lies on a hole, in the golfer's own terms. */
export function placeOn(i: number, x: number, z: number): { a: number; s: number; off: number } {
  const c = holeStrips[i], r = along({ strip: i, from: 0, to: c.x.length - 2 }, x, -z); return { a: r.u * c.step - LEAD, s: r.s, off: r.off };
}

// ---------------------------------------------------------------- the shore
/** The waterline beside the holes that follow the sea, walked with the sea on the left. */
export const COAST: Spot2[] = (() => {
  const out: Spot2[] = [{ x: -470, d: -1400 }, { x: -545, d: -1310 }, { x: -572, d: -1225 }, { x: -566, d: -1150 }];
  HOLES.forEach((h, i) => {
    if (!h.shore) return; const L = h.length;
    for (let a = h.n === 16 ? -18 : -6; a <= L + (h.n === 18 ? 26 : 12); a += 7) {
      // The bay that the last drive has to carry, let into the land between the tees.
      const bay = h.n === 18 ? 40 * smoothstep(58, 74, a) * (1 - smoothstep(86, 104, a)) : 0;
      out.push(onHole(i, a, bay - 29 + 3.4 * Math.sin(a * 0.047 + i * 2) + 1.8 * Math.sin(a * 0.121 + i)));
    }
  });
  const e = out[out.length - 1]; out.push({ x: e.x - 12, d: e.d + 45 }, { x: e.x - 30, d: e.d + 110 }, { x: -262, d: 190 });
  for (let k = 0; k < 2; k++) for (let j = out.length - 2; j > 0; j--) { const p = out[j - 1], q = out[j], n = out[j + 1]; out[j] = { x: (p.x + 2 * q.x + n.x) / 4, d: (p.d + 2 * q.d + n.d) / 4 }; }
  return out;
})();
/** The land the back nine stands on: the shore, then round the south of it, which nobody plays along. */
const CAPE: Spot2[] = [...COAST, { x: 60, d: 190 }, { x: 420, d: -300 }, { x: 640, d: -620 }, { x: 640, d: -1000 }, { x: 540, d: -1330 }, { x: 320, d: -1470 }, { x: 0, d: -1510 }, { x: -300, d: -1480 }];
/** Metres outside a closed outline, negative inside. */
const outline = (pts: Spot2[], x: number, d: number): number => {
  let best = Infinity, inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const p = pts[j], q = pts[i], bx = q.x - p.x, bd = q.d - p.d, t = clamp(((x - p.x) * bx + (d - p.d) * bd) / (bx * bx + bd * bd || 1), 0, 1);
    best = Math.min(best, Math.hypot(x - p.x - bx * t, d - p.d - bd * t)); if (q.d > d !== p.d > d && x < ((p.x - q.x) * (d - q.d)) / (p.d - q.d) + q.x) inside = !inside;
  }
  return inside ? -best : best;
};
export const capeSdf = (x: number, d: number) => outline(CAPE, x, d);
const shoreCells = new Cells<[Spot2, Spot2]>(16), BANK = 13;
for (let k = 0; k < COAST.length - 1; k++) { const p = COAST[k], q = COAST[k + 1]; shoreCells.add([p, q], (p.x + q.x) / 2, (p.d + q.d) / 2, Math.hypot(p.x - q.x, p.d - q.d) / 2 + 60); }
/** Metres inland from the waterline of the last holes, negative out at sea. Only known within 60 metres of it. */
export function shoreAt(x: number, d: number): number {
  let best = Infinity, side = 1;
  for (const [p, q] of shoreCells.at(x, d)) {
    const bx = q.x - p.x, bd = q.d - p.d, u = ((x - p.x) * bx + (d - p.d) * bd) / (bx * bx + bd * bd || 1), t = clamp(u, 0, 1), ox = x - p.x - bx * t, od = d - p.d - bd * t, far = Math.hypot(ox, od), s = ox * bd - od * bx;
    // At a corner two stretches tie; the one it lies more squarely off knows which side it is on.
    if (far < best - 1e-6 || (far < best + 1e-6 && Math.abs(s) / Math.hypot(bx, bd) > far * 0.5 && u >= 0 && u <= 1)) { best = far; side = s >= 0 ? 1 : -1; }
  }
  return best === Infinity ? Infinity : side * best;
}

/** Heights of the surrounding country: drifts between the holes, up to the mountain in the east and down to the sea. */
const COARSE = 20, CX = Math.ceil((X1 - X0) / COARSE) + 1, CD = Math.ceil((D1 - D0) / COARSE) + 1, country = new Float32Array(CX * CD), afloat = new Float32Array(CX * CD);
for (let j = 0; j < CD; j++) for (let i = 0; i < CX; i++) {
  const x = X0 + i * COARSE, d = D0 + j * COARSE; let w = 0, v = 0;
  for (const c of holeStrips) for (let k = 0; k < c.x.length; k += 5) { const q = (x - c.x[k]) ** 2 + (d - c.d[k]) ** 2 + 500, g = 1 / (q * q); w += g; v += g * c.y[k]; }
  country[j * CX + i] = v / w; afloat[j * CX + i] = capeSdf(x, d);
}

// ---------------------------------------------------------------- features
const greens = HOLES.map((h, i) => { const p = onHole(i, h.length, 0); return { x: p.x, d: p.d, rx: h.green.rx, rd: h.green.rd, rot: h.green.rot - headingAt(i, h.length) * DEG, hd: headingAt(i, h.length) * DEG, level: heightAt(holeStrips[i], (h.length + LEAD) / holeStrips[i].step) + h.green.lift, i }; });
export const PINS: Target[] = HOLES.map((h, i) => { const p = onHole(i, h.length + h.green.pin[1], h.green.pin[0]), g = greens[i]; return { id: `h${h.n}`, distance: h.n, x: p.x, d: p.d, rx: g.rx, rd: g.rd, rot: g.rot, color: '#e4573d', stick: 2.6 }; });
export const GREENS: Ellipse[] = greens;
interface Pad { x: number; d: number; hd: number; level: number; hole: number; tee: 'blue' | 'white' | 'red' }
export const TEES: Pad[] = HOLES.flatMap((h, i) => ([['blue', h.length], ['white', h.tees[0]], ['red', h.tees[1]]] as const).map(([tee, l]) => {
  const a = h.length - l, p = onHole(i, a, 0); return { x: p.x, d: p.d, hd: headingAt(i, a) * DEG, level: heightAt(holeStrips[i], (a + LEAD) / holeStrips[i].step) + 0.5, hole: i, tee };
}));
export const SANDS: (Ellipse & { hole: number })[] = HOLES.flatMap((h, i) => h.bunkers.map((b) => { const p = onHole(i, b.a, b.s); return { x: p.x, d: p.d, rx: b.rx, rd: b.rd, rot: (b.rot ?? 0) - headingAt(i, b.a) * DEG, hole: i }; }));

/** Water as it lies in the world. A lake is level; a creek steps down with the land. */
export interface Pool { kind: 'lake' | 'creek'; hole: number; pts: { x: number; d: number; r: number; y: number }[] }
/** The ground before anything is cut into it, at a node: used to set water levels. */
export const POOLS: Pool[] = HOLES.flatMap((h, i) => h.water.map((w) => {
  const pts = w.pts.map(([a, s, r]) => { const p = onHole(i, a, s); return { ...p, r, y: base(p.x, p.d) - (w.drop ?? (w.kind === 'lake' ? 0.7 : 0.85)) }; });
  if (w.kind === 'lake') { const y = Math.min(...pts.map((p) => p.y)); for (const p of pts) p.y = y; }
  return { kind: w.kind, hole: i, pts };
}));

/** How far outside a tee's rounded edge a point is. */
const padSdf = (t: Pad, x: number, d: number) => {
  const c = Math.cos(t.hd), s = Math.sin(t.hd), u = (x - t.x) * c - (d - t.d) * s, v = (x - t.x) * s + (d - t.d) * c, r = 1.4, qx = Math.abs(u) - TEE_WIDTH + r, qd = Math.abs(v) - TEE_DEPTH + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qd, 0)) + Math.min(Math.max(qx, qd), 0) - r;
};
/**
 * The paved line: one loop round each nine in long, easy curves, bent clear of greens, tees, sand and lakes.
 * It is graded too: `y` is its own height, level from side to side and smooth along its length.
 */
const LAY = 3;
function pave(routes: Spot2[][], ease = 4): PathLine[] {
  const p: Spot2[] = [], from: number[] = [];
  for (const r of routes) {
    from.push(p.length); let carry = 0;
    for (let k = 0; k < r.length - 1; k++) { const a = r[k], b = r[k + 1], l = Math.hypot(b.x - a.x, b.d - a.d); let t = carry; for (; t < l; t += LAY) p.push({ x: lerp(a.x, b.x, t / l), d: lerp(a.d, b.d, t / l) }); carry = t - l; }
  }
  const n = p.length, hard = new Cells<(x: number, d: number) => number>(24), put = (f: (x: number, d: number) => number, x: number, d: number, r: number) => hard.add(f, x, d, r + 10);
  for (const g of greens) put((x, d) => ellipseSdf(g, x, d) - 7, g.x, g.d, 20); for (const t of TEES) put((x, d) => padSdf(t, x, d) - 4, t.x, t.d, 12); for (const b of SANDS) put((x, d) => ellipseSdf(b, x, d) - 3.6, b.x, b.d, 14);
  for (const l of POOLS) if (l.kind === 'lake') l.pts.slice(1).forEach((q, k) => { const o = l.pts[k], bx = q.x - o.x, bd = q.d - o.d; put((x, d) => { const t = clamp(((x - o.x) * bx + (d - o.d) * bd) / (bx * bx + bd * bd), 0, 1); return Math.hypot(x - o.x - bx * t, d - o.d - bd * t) - lerp(o.r, q.r, t) - 4.5; }, (o.x + q.x) / 2, (o.d + q.d) / 2, Math.hypot(bx, bd) / 2 + Math.max(o.r, q.r)); });
  for (let pass = 0; pass < 106 + ease; pass++) {
    const was = p.map((q) => ({ ...q }));
    for (let i = 0; i < n; i++) {
      const a = was[(i + n - 1) % n], b = was[(i + 1) % n], q = p[i]; q.x += ((a.x + b.x) / 2 - q.x) * 0.8; q.d += ((a.d + b.d) / 2 - q.d) * 0.8;
      if (pass < 106) for (const f of hard.at(q.x, q.d)) { const s = f(q.x, q.d); if (s >= 0) continue; const gx = f(q.x + 0.2, q.d) - s, gd = f(q.x, q.d + 0.2) - s, l = Math.hypot(gx, gd) || 1; q.x -= (gx / l) * s; q.d -= (gd / l) * s; }
    }
  }
  let y = p.map((q) => base(q.x, q.d)); for (let k = 0; k < 24; k++) y = y.map((v, i) => (y[(i + n - 1) % n] + v + y[(i + 1) % n]) / 3);
  return routes.map((_, i) => ({ pts: Array.from({ length: (i + 1 < from.length ? from[i + 1] : n) - from[i] + 1 }, (_, k) => { const j = (from[i] + k) % n; return { ...p[j], y: y[j] }; }) }));
}
/** The path beside each hole and on to the next, then a short way across between the two loops at the clubhouse. */
export const PATHS: PathLine[] = (() => {
  const out = pave(routes.slice(0, 9)), home = pave(routes.slice(9), 16); let best = Infinity, a = out[0].pts[0], b = a;
  for (const l of out) for (const p of l.pts) if (Math.hypot(p.x - CLUBHOUSE.x, p.d - CLUBHOUSE.d) < 90) for (const m of home) for (const q of m.pts) { const f = Math.hypot(p.x - q.x, p.d - q.d); if (f < best) { best = f; a = p; b = q; } }
  const n = Math.max(2, Math.round(best / LAY)); return [...out, ...home, { pts: Array.from({ length: n + 1 }, (_, k) => ({ x: lerp(a.x, b.x, k / n), d: lerp(a.d, b.d, k / n), y: lerp(a.y, b.y, k / n) })) }];
})();

const near = { green: new Cells<(typeof greens)[number]>(16), tee: new Cells<Pad>(16), sand: new Cells<Ellipse>(16), pool: new Cells<{ pool: Pool; k: number }>(16), path: new Cells<[Spot2 & { y: number }, Spot2 & { y: number }]>(16), trunk: new Cells<Palm>(8), solid: new Cells<Solid>(8), bridge: new Cells<Bridge>(16) };
for (const g of greens) near.green.add(g, g.x, g.d, 24);
for (const t of TEES) near.tee.add(t, t.x, t.d, 18);
for (const b of SANDS) near.sand.add(b, b.x, b.d, Math.max(b.rx, b.rd) + 8);
for (const pool of POOLS) for (let k = 0; k < pool.pts.length - 1; k++) { const p = pool.pts[k], q = pool.pts[k + 1]; near.pool.add({ pool, k }, (p.x + q.x) / 2, (p.d + q.d) / 2, Math.hypot(p.x - q.x, p.d - q.d) / 2 + Math.max(p.r, q.r) + 14); }
for (const l of PATHS) for (let k = 0; k < l.pts.length - 1; k++) { const p = l.pts[k], q = l.pts[k + 1]; near.path.add([p, q], (p.x + q.x) / 2, (p.d + q.d) / 2, Math.hypot(p.x - q.x, p.d - q.d) / 2 + 8); }

const FAR = 14;
export function greenSdf(x: number, d: number): number { let m = FAR; for (const g of near.green.at(x, d)) m = Math.min(m, ellipseSdf(g, x, d, 0.09)); return m; }
export function bunkerSdf(x: number, d: number): number { let m = FAR; for (const b of near.sand.at(x, d)) m = Math.min(m, ellipseSdf(b, x, d, 0.24)); return m; }
export function teeSdf(x: number, d: number): number { let m = FAR; for (const t of near.tee.at(x, d)) m = Math.min(m, padSdf(t, x, d)); return m; }
let graded = 0; // height of the path at the point last asked about
export function pathSdf(x: number, d: number): number {
  let m = FAR;
  for (const [p, q] of near.path.at(x, d)) { const bx = q.x - p.x, bd = q.d - p.d, t = clamp(((x - p.x) * bx + (d - p.d) * bd) / (bx * bx + bd * bd || 1), 0, 1), s = Math.hypot(x - p.x - bx * t, d - p.d - bd * t) - PATH_HALF; if (s < m) { m = s; graded = lerp(p.y, q.y, t); } }
  return m;
}
/** Nearest water: signed distance to its bank, its level there, and how big it is. */
export function poolAt(x: number, d: number): { sdf: number; level: number; r: number; creek: boolean } | null {
  let best: { sdf: number; level: number; r: number; creek: boolean } | null = null;
  for (const { pool, k } of near.pool.at(x, d)) {
    const p = pool.pts[k], q = pool.pts[k + 1], bx = q.x - p.x, bd = q.d - p.d, t = clamp(((x - p.x) * bx + (d - p.d) * bd) / (bx * bx + bd * bd), 0, 1), r = lerp(p.r, q.r, t), creek = pool.kind === 'creek';
    const sdf = Math.hypot(x - p.x - bx * t, d - p.d - bd * t) - r + noise2(x * 0.09, d * 0.09) * (creek ? 0.5 : 1.8);
    if (!best || sdf < best.sdf) best = { sdf, level: lerp(p.y, q.y, t), r, creek };
  }
  return best;
}
function fairwayOf(i: number, a: number, s: number, x: number, d: number): number {
  const f = HOLES[i].fairway, L = HOLES[i].length, g = Math.hypot(a - L, s) - 15 + noise2(x * 0.09, d * 0.09) * 1.5; // apron around every green
  if (!f) return g;
  const hw = f[1] + Math.sin(a * 0.031 + i) * 2 + Math.sin(a * 0.073 + i * 2) * 1.2 - 3.5 * smoothstep(L - 90, L - 20, a) + noise2(x * 0.08, d * 0.08) * 0.8;
  const m = 7, qa = Math.max(f[0] + m - a, a - (L + 4)), qs = Math.abs(s) - hw + m; // rounded ends
  return Math.min(g, Math.hypot(Math.max(qa, 0), Math.max(qs, 0)) + Math.min(Math.max(qa, qs), 0) - m);
}
export function fairwaySdf(x: number, d: number): number {
  let m = FAR;
  for (const n of cellAt(x, d)) { const i = STRIPS[n.strip].hole; if (i === null) continue; const r = along(n, x, d); if (r.off < 40) m = Math.min(m, fairwayOf(i, r.u * r.strip.step - LEAD, r.s, x, d)); }
  return m;
}
/** What the turf needs to know from the closest hole, for the price of one search. */
export function layout(x: number, d: number): { fairway: number; edge: number; across: number } {
  let f = FAR, e = Infinity, m = Infinity, s = 0;
  for (const n of cellAt(x, d)) {
    const r = along(n, x, d), i = r.strip.hole; e = Math.min(e, r.off - r.strip.walk); if (i === null) continue;
    if (r.off < m) { m = r.off; s = r.s; } if (r.off < 40) f = Math.min(f, fairwayOf(i, r.u * r.strip.step - LEAD, r.s, x, d));
  }
  return { fairway: f, edge: Math.min(e, Math.hypot(x - CLUBHOUSE.x, d - CLUBHOUSE.d) - 34), across: s };
}
/** Metres beyond the playable corridor of the closest hole or path; negative inside. */
export function edgeOf(x: number, d: number): number {
  let m = Infinity;
  for (const n of cellAt(x, d)) { const r = along(n, x, d); m = Math.min(m, r.off - r.strip.walk); }
  return Math.min(m, Math.hypot(x - CLUBHOUSE.x, d - CLUBHOUSE.d) - 34);
}

// ---------------------------------------------------------------- the land
function wild(x: number, d: number): number {
  const u = clamp((x - X0) / COARSE, 0, CX - 1.001), v = clamp((d - D0) / COARSE, 0, CD - 1.001), i = Math.floor(u), j = Math.floor(v), fu = smoothstep(0, 1, u - i), fv = smoothstep(0, 1, v - j), at = (a: number, b: number) => country[b * CX + a], sunk = (a: number, b: number) => afloat[b * CX + a];
  let h = lerp(lerp(at(i, j), at(i + 1, j), fu), lerp(at(i, j + 1), at(i + 1, j + 1), fu), fv);
  h += fbm2(x * 0.014, d * 0.014, 3) * 9 + 1.5;
  // Santubong: a long ridge climbing out of the forest behind the eastern holes.
  const e = smoothstep(600, 1250, x + noise2(d * 0.006, 3) * 70);
  if (e > 0) { const ridge = 1 - Math.abs(fbm2(x * 0.0032 + 7, d * 0.0032, 5)) * 1.7; h += e * (1 - smoothstep(1500, 2300, x)) * Math.exp(-(((d - 230) / 780) ** 2)) * 430 * (0.35 + 0.75 * Math.max(0, ridge)); }
  // The coast: west, and beyond the last holes north and south.
  const cape = smoothstep(-34, 46, lerp(lerp(sunk(i, j), sunk(i + 1, j), u - i), lerp(sunk(i, j + 1), sunk(i + 1, j + 1), u - i), v - j) + noise2(x * 0.02, d * 0.02) * 8);
  if (cape <= 0) return h;
  const out = Math.min(cape, Math.max(smoothstep(150, 330, -x + noise2(d * 0.01, 1) * 40 + 90 * (1 - smoothstep(60, 220, d))), smoothstep(820, 1080, d + noise2(x * 0.008, 5) * 60 - Math.max(0, x - 500) * 0.3), smoothstep(640, 900, -d + noise2(x * 0.008, 9) * 60 - Math.max(0, x - 500) * 0.3)));
  return lerp(h, SEA - 6, out);
}
/** Ground shaped by the holes and paths, before tees, greens, water and sand are cut in. */
function base(x: number, d: number): number {
  let sum = 0, weight = 0, left = 1, calm = 0;
  for (const n of cellAt(x, d)) {
    const r = along(n, x, d), c = r.strip, w = 1 - smoothstep(c.flat, c.flat + (c.hole === null ? 22 : 40), r.off); if (w <= 0) continue;
    const k = Math.min(Math.floor(r.u), c.tilt.length - 2), t = lerp(c.tilt[k], c.tilt[k + 1], r.u - k), side = clamp(r.s, -48, 48), g = w * w * (c.hole === null ? 0.35 : 1);
    sum += g * (heightAt(c, r.u) - side * t * 0.01); weight += g; left *= 1 - w; if (c.hole !== null) calm = Math.max(calm, w);
  }
  const q = Math.hypot(x - CLUBHOUSE.x, d - CLUBHOUSE.d); if (q < 60) { const w = 1 - smoothstep(26, 60, q), g = w * w * 1.5; sum += g * CLUBHOUSE.level; weight += g; left *= 1 - w; }
  // Soft mounds in the open keep the fairways from looking graded flat.
  const roll = fbm2(x * 0.03, d * 0.03) * 1.3 * calm + noise2(x * 0.11, d * 0.11) * 0.16 * calm;
  if (left <= 0.0005) return sum / weight + roll;
  const nat = wild(x, d); return weight ? lerp(sum / weight, nat, left) + roll : nat;
}

export function groundHeight(x: number, z: number): number {
  const d = -z; let h = base(x, d);
  const w = poolAt(x, d);
  if (w) {
    const bank = w.creek ? 5 : 10;
    if (w.sdf < bank) { h = lerp(w.level + 0.35, h, smoothstep(0, bank, w.sdf)); h -= (w.creek ? 1.1 : 2.4) * smoothstep(0.3, w.creek ? -1.6 : -5, w.sdf); }
  }
  // The shore: a low bank down to a strip of sand, then the sea bed.
  const c = shoreAt(x, d); if (c < BANK) { const sand = c > 0 ? 1.25 * smoothstep(0, 5, c) : 0.14 * Math.max(c, -40) - 0.1; h = c > 0 ? lerp(SEA + sand, h, smoothstep(2.5, BANK, c)) : Math.min(h, SEA + sand); }
  let pad = 1;
  const pads = near.tee.at(x, d);
  for (const t of pads) { const s = padSdf(t, x, d); if (s < 6) { let hold = 1 - smoothstep(0.3, 6, s); for (const o of pads) if (o !== t) hold *= smoothstep(0.3, 2.2, padSdf(o, x, d)); h = lerp(h, t.level, hold); // two tees close together leave each other flat
    pad = Math.min(pad, smoothstep(0.1, 1.2, s)); } }
  // A level bench cut for the path, giving way to tee platforms and to the water's edge.
  const way = pathSdf(x, d); if (way < 5) h = lerp(h, graded, (1 - smoothstep(0.3, 5, way)) * pad * (w ? smoothstep(0.2, 3, w.sdf) : 1) * (c < 9 ? smoothstep(3, 9, c) : 1));
  const lawn = levelled(x, z); if (lawn > 0) h = lerp(h, HOUSE.ground, lawn);
  for (const g of near.green.at(x, d)) {
    const s = ellipseSdf(g, x, d, 0.09); if (s >= 7) continue;
    const spec = HOLES[g.i].green, u = (x - g.x) * Math.cos(g.hd) - (d - g.d) * Math.sin(g.hd), v = (x - g.x) * Math.sin(g.hd) + (d - g.d) * Math.cos(g.hd);
    // Falls toward the player, a little to one side, with a soft swale.
    h = lerp(g.level + (v * spec.slope[0] - u * spec.slope[1]) * 0.01 + noise2(x * 0.11 + g.i * 5, d * 0.11) * 0.075, h, smoothstep(0.4, 7, s));
  }
  const b = bunkerSdf(x, d);
  if (b < 1.6) { h -= 1.15 * smoothstep(0.1, -2.4, b); h += 0.26 * smoothstep(1.6, 0.35, b) * smoothstep(-0.5, 0.2, b); }
  return h;
}
export function groundNormal(x: number, z: number): Vec3 {
  const e = 0.12, nx = groundHeight(x - e, z) - groundHeight(x + e, z), nz = groundHeight(x, z - e) - groundHeight(x, z + e), ny = 2 * e, l = Math.sqrt(nx * nx + ny * ny + nz * nz);
  return { x: nx / l, y: ny / l, z: nz / l };
}
export function waterLevelAt(x: number, z: number): number { const w = poolAt(x, -z); return w && w.sdf < 3 ? w.level : SEA; }
export function surfaceAt(x: number, z: number): Surface {
  const d = -z, w = poolAt(x, d);
  if (w && w.sdf < 0.6 && groundHeight(x, z) < w.level) return 'water';
  const c = shoreAt(x, d); if (c < 6) { const h = groundHeight(x, z); if (h < SEA) return 'water'; if (h < SEA + 1.5) return 'beach'; }
  if (teeSdf(x, d) < 0) return 'tee';
  if (bunkerSdf(x, d) < 0) return 'sand';
  if (greenSdf(x, d) < 0) return 'green';
  if (pathSdf(x, d) < 0) return 'path';
  if (fairwaySdf(x, d) < 0) return 'fairway';
  if (edgeOf(x, d) < -8) return 'rough';
  const h = groundHeight(x, z); return h < SEA ? 'water' : h < SEA + 1.8 ? 'beach' : 'jungle';
}

// ---------------------------------------------------------------- bridges
/** Wooden bridges wherever a path meets water. */
export interface Bridge { x: number; d: number; hd: number; half: number; y0: number; y1: number }
export const BRIDGE_HALF_WIDTH = 1.75;
export const BRIDGES: Bridge[] = [];
for (const l of PATHS) {
  let from = -1; const pts: Spot2[] = [];
  for (let k = 0; k < l.pts.length - 1; k++) for (let j = 0; j < 6; j++) pts.push({ x: lerp(l.pts[k].x, l.pts[k + 1].x, j / 6), d: lerp(l.pts[k].d, l.pts[k + 1].d, j / 6) });
  pts.forEach((p, k) => {
    const wet = (poolAt(p.x, p.d)?.sdf ?? 9) < 0.8;
    if (wet && from < 0) from = k;
    if (!wet && from >= 0) {
      const a = pts[Math.max(0, from - 2)], b = pts[Math.min(pts.length - 1, k + 1)], half = Math.hypot(a.x - b.x, a.d - b.d) / 2;
      BRIDGES.push({ x: (a.x + b.x) / 2, d: (a.d + b.d) / 2, hd: Math.atan2(b.x - a.x, b.d - a.d), half, y0: groundHeight(a.x, -a.d) + 0.06, y1: groundHeight(b.x, -b.d) + 0.06 });
      from = -1;
    }
  });
}
for (const b of BRIDGES) near.bridge.add(b, b.x, b.d, b.half + 3);
const onBridge = (b: Bridge, x: number, d: number): number | null => {
  const s = Math.sin(b.hd), c = Math.cos(b.hd), v = (x - b.x) * s + (d - b.d) * c, u = (x - b.x) * c - (d - b.d) * s;
  return Math.abs(v) <= b.half && Math.abs(u) <= BRIDGE_HALF_WIDTH ? lerp(b.y0, b.y1, (v + b.half) / (2 * b.half)) + 0.28 * Math.max(0, 1 - (v / b.half) ** 2) : null;
};

// ---------------------------------------------------------------- the forest
export type Tree = Palm;
export const TREES: Tree[] = [];
export const BUSHES: Bush[] = [];
const bushCells = new Cells<Bush>(6);
/** Trees that ask a question: [hole, along, side]. They stand at the corners of the doglegs and beside the way in. */
const GUARDS: [number, number, number][] = [
  [0, 226, 25], [0, 238, 29], [0, 247, 25.5], [0, 436, -21], [1, 262, 21.5], [1, 296, 22], [2, 92, 15.5], [3, 122, -20.5], [3, 214, 20], [3, 222, 24], [4, 204, 22.5], [4, 292, -21], [4, 330, 19],
  [5, 148, 19], [6, 176, -23], [6, 266, 18.5], [7, 226, 24], [7, 236, 28], [7, 246, 24.5], [7, 404, -23], [8, 176, -25], [8, 184, -29], [8, 292, 23],
  [9, 176, 20], [9, 262, -20], [9, 270, -23], [10, 214, -20], [10, 226, -23], [10, 330, 20], [10, 442, 19], [11, 180, -19], [11, 262, -19], [11, 270, -22.5], [12, 196, 19], [12, 204, 22.5], [12, 262, -20], [12, 372, 19],
  [13, 128, 18], [13, 138, -19], [14, 168, 23], [14, 252, -21], [14, 300, 20], [15, 188, 20], [15, 270, 19], [15, 280, 22], [16, 92, 18], [17, 182, 23], [17, 300, 21], [17, 310, 24], [17, 404, 20],
];
/** The gap the 15th plays out through: nothing tall may stand between its green and the ocean. */
export function seaward(x: number, d: number): boolean { const g = greens[14], v = (x - g.x) * Math.sin(g.hd) + (d - g.d) * Math.cos(g.hd), u = (x - g.x) * Math.cos(g.hd) - (d - g.d) * Math.sin(g.hd); return v > -70 && v < 170 && Math.abs(u) < 21 + (v + 70) * 0.45; }
{
  let r = rng(61207); const taken = new Cells<Tree>(12);
  const bays = [0, 9].flatMap((h) => Array.from({ length: 10 }, (_, i) => onHole(h, -20 + i * 3.2, 11 * PARK[h])));
  type Kind = 'rain' | 'round' | 'tier' | 'palm';
  const open = (x: number, d: number, reach: number) => {
    if (seaward(x, d)) return false; for (const b of bays) if (Math.abs(x - b.x) < 3 && Math.abs(d - b.d) < 3.5) return false;
    if (greenSdf(x, d) < 5 + reach || teeSdf(x, d) < 4.5 + reach * 0.4 || bunkerSdf(x, d) < 2.5 || pathSdf(x, d) < 2.2 || fairwaySdf(x, d) < 3.2 + reach * 0.5 || Math.hypot(x - CLUBHOUSE.x, d - CLUBHOUSE.d) < 27) return false;
    const w = poolAt(x, d); return (!w || w.sdf >= 1.5) && groundHeight(x, -d) >= SEA + 2;
  };
  /** `close` lets the woods knit together; in the open every tree gets room for its crown. */
  const plant = (x: number, d: number, k: Kind, size = 1, close = 1, lean?: [number, number]): boolean => {
    const palm = k === 'palm', crown = palm ? 1.7 : (k === 'rain' ? 4.6 + r() * 1.7 : k === 'round' ? 3.2 + r() * 1.3 : 2.9 + r() * 1.1) * size;
    if (!open(x, d, palm ? 0 : crown * 0.5)) return false;
    if (taken.at(x, d).some((p) => (p.x - x) ** 2 + (p.z + d) ** 2 < ((palm && !p.r ? 2.3 : ((palm ? 1.4 : crown) + (p.r ? p.crown! : 1.4)) * 0.72) * close) ** 2)) return false;
    const a = r() * Math.PI * 2, l = palm ? 0.4 + r() * 1.6 : r() * 0.6, [leanX, leanZ] = lean ?? [Math.cos(a) * l, Math.sin(a) * l];
    const t: Tree = { x, z: -d, y: groundHeight(x, -d), height: palm ? 7.5 + r() * 6 : (k === 'rain' ? 8.5 + r() * 3.5 : k === 'round' ? 8 + r() * 5 : 11 + r() * 6) * (0.4 + 0.6 * size), leanX, leanZ, spin: r() * 6.28, near: false, crown, ...(palm ? {} : { r: 0.14 + crown * 0.036, form: k === 'rain' ? 0 : k === 'round' ? 1 : 2 }) };
    TREES.push(t); taken.add(t, x, d, 9); return true;
  };
  const shrubbery = (x: number, d: number, kind: Bush['kind'], s: number, gap = 0) => {
    if (bays.some((b) => Math.hypot(b.x - x, b.d - d) < 2.2 + s) || greenSdf(x, d) < 4 || teeSdf(x, d) < 2.4 || bunkerSdf(x, d) < 1.6 || pathSdf(x, d) < 1.1 + s * 0.6 || fairwaySdf(x, d) < 3.5 || Math.hypot(x - CLUBHOUSE.x, d - CLUBHOUSE.d) < 23) return;
    const w = poolAt(x, d); if ((w && w.sdf < 0.8) || edgeOf(x, d) > 14 || groundHeight(x, -d) < SEA + 2) return;
    if (gap && bushCells.at(x, d).some((b) => (b.x - x) ** 2 + (b.z + d) ** 2 < (gap * (b.s + s)) ** 2)) return;
    const b: Bush = { x, z: -d, y: groundHeight(x, -d) - 0.03, s, h: s * (kind === 1 ? 1.55 : 0.92 + r() * 0.28), kind, turn: r() * 6.28, tint: r() }; if (levelled(x, -d) > 0.96) return; BUSHES.push(b); bushCells.add(b, x, d, s + 0.3);
  };
  /** A bed of one kind, thick in the middle, as a gardener would plant it. */
  const bed = (x: number, d: number, kind: Bush['kind'], n: number, wide: number, s: number) => { for (let i = 0; i < n; i++) { const a = i * 2.4 + r() * 0.6, o = wide * Math.sqrt((i + 0.3) / n); shrubbery(x + Math.cos(a) * o, d + Math.sin(a) * o, kind, s * (1.12 - 0.35 * (o / wide)) * (0.9 + r() * 0.25), 0.42); } };

  // First the trees that matter to the shot, then everything that frames them.
  const wood = (h: HoleSpec, i: number) => {
    const L = h.length, half = h.fairway ? h.fairway[1] : 13, thick = h.woods ?? 1, nip = h.woods ? 2 : 0;
    // By the sea only palms, singly and in pairs, leaning out toward the light. Beyond them is the ocean.
    if (h.shore) for (let a = -14 + r() * 8; a < L + 20; a += 13 + r() * 20) for (let k = r() < 0.4 ? 2 : 1; k > 0; k--) { const p = onHole(i, a + r() * 4, -(half + 4 + r() * 5)), t = (headingAt(i, a) - 90) * DEG, l = 0.8 + r() * 1.7; plant(p.x, p.d, 'palm', 1, 1, [Math.sin(t) * l, -Math.cos(t) * l]); }
    for (const side of h.shore ? [1] : [-1, 1]) for (let a = -20 + r() * 8; a < L + 16;) {
      // A stand of one or two kinds, then a gap to see through, sometimes with one fine tree in it.
      const long = 24 + r() * 26, gap = (9 + r() * 15) / (thick * thick), main: Kind = r() < 0.3 ? 'palm' : r() < 0.45 ? 'rain' : r() < 0.55 ? 'round' : 'tier', other: Kind = main === 'palm' ? 'rain' : r() < 0.4 ? 'palm' : 'round', edge = half + 8 - nip + r() * 4.5;
      for (let k = 0, n = long * (main === 'palm' ? 0.42 : 0.34) * thick; k < n; k++) { const u = r(), belly = Math.sin(Math.PI * u), p = onHole(i, a + u * long, side * (edge + (1 - belly) * 3.5 + Math.pow(r(), 0.8) * 15)); plant(p.x, p.d, r() < 0.76 ? main : other, 0.8 + r() * 0.35); }
      // Planting at the foot of it, facing the play.
      for (let k = 0; k < 2 + long / 16; k++) { const u = (k + 0.3 + r() * 0.5) / (2 + long / 16), p = onHole(i, a + u * long, side * (edge + 1.5 + r() * 4)), t = r(); bed(p.x, p.d, t < 0.34 ? 0 : t < 0.46 ? 2 : t < 0.56 ? 3 : t < 0.8 ? 4 : t < 0.9 ? 1 : 5, 4 + Math.floor(r() * 5), 1.6 + r() * 1.2, 0.62 + r() * 0.35); }
      a += long; if (r() < 0.5) { const p = onHole(i, a + gap / 2, side * (edge + 7 + r() * 5)); plant(p.x, p.d, 'rain', 1.12); } a += gap;
    }
    // The rainforest closes in behind, thick enough to lose a ball in.
    for (let a = -26; a < L + 28; a += 3.4 / thick) for (const side of h.shore ? [1] : [-1, 1]) {
      const p = onHole(i, a + r() * 3, side * (half + 22 - nip * 2 + Math.pow(r(), 0.7) * 18)); plant(p.x, p.d, r() < 0.16 ? 'palm' : r() < 0.5 ? 'tier' : r() < 0.6 ? 'round' : 'rain', 0.82 + r() * 0.3, 0.74);
      for (let k = 0; k < 2; k++) { if (r() < 0.3) continue; const q = onHole(i, a + r() * 3.4, side * (half + 21 + r() * 16)), t = r(); shrubbery(q.x, q.d, t < 0.34 ? 0 : t < 0.52 ? 1 : 4, 0.8 + r() * 0.9, 0.4); }
    }
    // A backdrop to every green: a half circle of trees with colour in front, and shade behind every tee.
    for (let k = 0; k < 13; k++) { const t = ((k + r() * 0.6) / 13 - 0.5) * 2.7; if (h.shore && t < -0.2) continue; const o = 20 + r() * 9, p = onHole(i, L + Math.cos(t) * o, Math.sin(t) * o * 1.15); plant(p.x, p.d, k % 3 === 0 ? 'palm' : r() < 0.5 ? 'tier' : 'round', 0.95); }
    for (const t of [-0.75, 0.05, 0.85]) { const p = onHole(i, L + Math.cos(t) * 17.5, Math.sin(t) * 19); bed(p.x, p.d, (2 + ((i + (t > 0 ? 1 : 0)) % 2)) as 2 | 3, 9, 2.6, 0.62); }
    for (let k = 0; k < 9; k++) { const p = onHole(i, -13 - r() * 13, (r() - 0.5) * 46); plant(p.x, p.d, r() < 0.45 ? 'palm' : 'rain', 0.9); }
    for (const s of [-1, 1]) { const p = onHole(i, -6.5, s * (TEE_WIDTH + 3.6)); bed(p.x, p.d, s > 0 ? 2 : 0, 7, 1.7, 0.5); }
    // Reeds in patches along the water, and palms leaning out over the lakes.
    for (const w of POOLS.filter((o) => o.hole === i)) for (const q of w.pts) for (let k = 0, n = w.kind === 'lake' ? 5 : 1; k < n; k++) {
      const t = r() * 6.28; let o = q.r * 0.6; while (o < q.r + 8 && (poolAt(q.x + Math.cos(t) * o, q.d + Math.sin(t) * o)?.sdf ?? 9) < 1.2) o += 0.4; const x = q.x + Math.cos(t) * o, d = q.d + Math.sin(t) * o; bed(x, d, 5, 6, 1.9, 0.55 + r() * 0.2);
      if (w.kind === 'lake' && k < 2) for (let m = 0; m < 3; m++) { const u = t + (r() - 0.5) * 0.35, v = o + 1 + r() * 3.5; plant(q.x + Math.cos(u) * v, q.d + Math.sin(u) * v, 'palm', 1, 1, [-Math.cos(u) * (1.2 + r() * 1.6), Math.sin(u) * (1.2 + r() * 1.6)]); }
    }
  };
  // An avenue along the walks between holes.
  const avenue = (l: Strip) => { for (let k = 0; k < l.x.length; k++) for (const side of [-1, 1]) { const h = l.h[k] * DEG, s = side * (5.5 + r() * 3 + (k % 2) * 6); plant(l.x[k] + Math.cos(h) * s, l.d[k] - Math.sin(h) * s, k % 3 === 0 ? 'palm' : r() < 0.5 ? 'rain' : 'tier', 0.85, 0.85); if (r() < 0.4) bed(l.x[k] + Math.cos(h) * side * 4, l.d[k] - Math.sin(h) * side * 4, r() < 0.5 ? 4 : 0, 4, 1.3, 0.6); } };
  /** Each nine is planted from numbers of its own, so that a change to one never moves a tree on the other. */
  const nine = (from: number) => {
    for (const [i, a, s] of GUARDS) if (Math.floor(i / 9) * 9 === from) { const p = onHole(i, a, s); plant(p.x, p.d, r() < 0.7 ? 'rain' : 'round', 0.92); }
    HOLES.slice(from, from + 9).forEach((h, k) => wood(h, from + k)); links.slice(from, from + 9).forEach(avenue);
  };
  nine(0);
  // Royal palms with flowers at the clubhouse.
  for (let k = 0; k < 16; k++) { const a = (k / 16) * 6.283; plant(CLUBHOUSE.x + Math.cos(a) * 30, CLUBHOUSE.d + Math.sin(a) * 30, 'palm'); if (k % 2) bed(CLUBHOUSE.x + Math.cos(a) * 28, CLUBHOUSE.d + Math.sin(a) * 28, k % 4 === 1 ? 2 : 3, 6, 1.6, 0.55); }
  r = rng(18360); nine(9);
  // Taken out last, so that opening the view to the first tee moves no other tree.
  for (let i = TREES.length - 1; i >= 0; i--) if (inView(TREES[i].x, TREES[i].z)) TREES.splice(i, 1);
  for (const t of TREES) near.trunk.add(t, t.x + t.leanX / 2, t.z + t.leanZ / 2, (t.crown ?? 1) + Math.hypot(t.leanX, t.leanZ) / 2 + 0.6);
}
const inBush = (b: Bush, x: number, z: number) => Math.hypot(b.x - x, b.z - z) < b.s * 0.85;

// ---------------------------------------------------------------- solid things
const solid = (s: Solid) => near.solid.add(s, s.x, s.z, s.hx + s.hz + s.r + 2.6);
for (const t of TREES) solid(post(t.x, t.z, (t.r ?? 0.2) + 0.04, 99));
for (const p of PINS) solid(post(p.x, -p.d, 0.02, 3));
/** Sign beside each blue tee, clear of the swing. */
export const SIGNS: Stand[] = HOLES.map((_, i) => { const p = onHole(i, 3, -HOLES[i].path * (TEE_WIDTH + 2.2)); return { x: p.x, z: -p.d, yaw: headingAt(i, 0) }; });
for (const s of SIGNS) solid(box(s.x, s.z, 0.75, 0.12, 9, -s.yaw * DEG));
for (const s of HOUSE_SOLIDS) solid(s);
/**
 * Floodlights, placed as on a real course lit for the evening: masts stand in the rough between the fairway and the trees, on
 * alternate sides about every 50 metres and turned in and up the hole, so light never comes straight from behind the target.
 * Two more look across each green, and one lights each tee from behind the golfer's shoulder.
 */
export const FLOODS: Flood[] = [];
{
  const free = (x: number, d: number) => {
    const w = poolAt(x, d);
    return fairwaySdf(x, d) > 1.6 && greenSdf(x, d) > 4.5 && teeSdf(x, d) > 2.6 && bunkerSdf(x, d) > 1.4 && pathSdf(x, d) > 1 && (!w || w.sdf > 1.4) && edgeOf(x, d) < 6 && shoreAt(x, d) > 4 && !inView(x, -d) && levelled(x, -d) < 0.5
      && !TREES.some((t) => Math.abs(t.x - x) < 2.2 && Math.abs(t.z + d) < 2.2) && !SIGNS.some((s) => Math.hypot(s.x - x, s.z + d) < 3) && !FLOODS.some((f) => Math.hypot(f.x - x, f.z + d) < 19);
  };
  HOLES.forEach((h, i) => {
    const L = h.length, wide = h.fairway ? h.fairway[1] : 11;
    /** The nearest free spot to where a mast is wanted, looking at a point on the hole. */
    const mast = (a: number, side: number, out: number, at: [number, number]) => {
      for (let o = 0; o < 15; o += 0.8) for (const da of [0, 3, -3, 6, -6, 9, -9]) { const p = onHole(i, a + da, side * (out + o)); if (!free(p.x, p.d)) continue; const q = onHole(i, ...at); FLOODS.push({ x: p.x, z: -p.d, y: groundHeight(p.x, -p.d), h: 15, yaw: Math.atan2(q.x - p.x, q.d - p.d) / DEG }); return true; }
      return false;
    };
    mast(-4, -h.path || 1, TEE_WIDTH + 3, [16, 0]);
    for (const s of [-1, 1]) mast(L - 13, s, 17, [L + 1, 0]);
    let side: number = h.path || 1; for (let a = 44; a < L - 42; a += 44) { if (!mast(a, side, wide + 2.4, [a + 12, 0])) mast(a, -side, wide + 2.4, [a + 12, 0]); side = -side; }
  });
}
for (const f of FLOODS) solid(post(f.x, f.z, MAST_RADIUS, 99));

// ---------------------------------------------------------------- playing it
export const CARDS: HoleCard[] = HOLES;
export const COURSE_PAR = HOLES.reduce((s, h) => s + h.par, 0);
/**
 * How hard each nine plays from the blue tees. The club does not publish a rating for one nine alone, so this is half of the
 * 18-hole blue rating listed for Damai by 18Birdies (72.2, slope 126). Other listings differ by up to a stroke.
 */
export const RATING = { course: 36.1, slope: 126 };
/** What a card says about the holes it covers. */
export const cardOf = (route: Route) => { const { first, last, name } = ROUTES[route], holes = CARDS.slice(first, last + 1), nines = holes.length / 9; return { name, first, last, holes, par: holes.reduce((s, h) => s + h.par, 0), length: holes.reduce((s, h) => s + h.length, 0), rating: RATING.course * nines, slope: RATING.slope }; };
export const COURSE_LENGTH = HOLES.reduce((s, h) => s + h.length, 0);
const wrap = (deg: number) => (deg > 180 ? deg - 360 : deg);
const grid = (v: number) => Math.round(v * 100) / 100;
/** Nearest tenth of a millimetre: a ball is played from exactly where it stopped. */
const exact = (v: number) => Math.round(v * 1e4) / 1e4;
/** Where player `i` tees up. Each has their own patch, so friends can play side by side. */
export function teeSpot(hole: number, i: number): { x: number; z: number } {
  const p = onHole(hole, MARKERS.ahead - 0.7 - Math.floor(i / 5) * 1.1, -3.8 + (i % 5) * 1.9); return { x: grid(p.x), z: grid(-p.d) };
}
const blue = (hole: number) => TEES[hole * 3];
/** The markers: how far in front of the middle of the tee they stand, and to each side. */
export const MARKERS = { ahead: 3.4, side: 4.5 };
/** The rules of golf: a teeing area runs back two club-lengths from the markers, measured with the longest club in the bag but the putter. */
export const TWO_CLUBS = 2 * getClub('DR').length;
const TEE_BACK = TWO_CLUBS - MARKERS.ahead;
/** Right of the middle of the tee, and ahead of it toward the hole. */
const onTee = (hole: number, x: number, z: number) => { const t = blue(hole), c = Math.cos(t.hd), s = Math.sin(t.hd); return { u: (x - t.x) * c - (-z - t.d) * s, v: (x - t.x) * s + (-z - t.d) * c }; };
/** Whether a ball may be teed here: between the markers and behind them, on the tee. */
export function teeOk(hole: number, x: number, z: number): boolean { const { u, v } = onTee(hole, x, z); return Math.abs(u) <= MARKERS.side + 0.01 && v <= MARKERS.ahead + 0.01 && v >= -TEE_BACK - 0.01; }
/** The closest place to (x, z) where a ball may be teed. */
export function nearestTee(hole: number, x: number, z: number): { x: number; z: number } {
  const t = blue(hole), p = onTee(hole, x, z), u = clamp(p.u, 0.1 - MARKERS.side, MARKERS.side - 0.1), v = clamp(p.v, 0.1 - TEE_BACK, MARKERS.ahead - 0.1), c = Math.cos(t.hd), s = Math.sin(t.hd);
  return { x: grid(t.x + u * c + v * s), z: grid(-(t.d - u * s + v * c)) };
}
/** Putts this close to the hole can be given: tap-ins, counted as one more stroke. */
export const GIMME = 0.9;
/** Direction to aim from here: at the flag if it is in range, otherwise at the middle of the fairway ahead. Degrees. */
export function lineOfPlay(hole: number, x: number, z: number): number {
  const pin = PINS[hole], L = HOLES[hole].length, at = placeOn(hole, x, z);
  const t = Math.hypot(pin.x - x, pin.d + z) < 215 || at.a > L - 190 ? pin : onHole(hole, Math.min(at.a + 205, L), 0);
  return Math.atan2(t.x - x, t.d + z) / DEG;
}
/** A fair place to play from: never in water, in a tree or on a bank too steep to stand on. Searches outward, never nearer the hole. */
export function fairLie(hole: number, x: number, z: number, drop = false): { x: number; z: number } {
  const pin = PINS[hole], far = Math.hypot(pin.x - x, pin.d + z), ok = (u: number, v: number, moved = true) => {
    const s = surfaceAt(u, v);
    if (s === 'water' || edgeOf(u, -v) > (moved ? -1.5 : -0.05) || (drop && (s === 'sand' || s === 'green')) || groundNormal(u, v).y < (moved ? 0.9 : 0.68)) return false; // played as it lies, on a steep bank too
    const w = poolAt(u, -v); if (drop && ((w && w.sdf < 1.2) || shoreAt(u, -v) < 5)) return false;
    return COURSE.deck(u, v) === null && !near.solid.at(u, v).some((o) => clearance(o, u, v).gap < 0.45);
  };
  if (ok(x, z, drop) || (!drop && greenSdf(x, -z) < 0)) return { x: exact(x), z: exact(z) }; // beside the flagstick is fine: it comes out
  for (let r = 0.5; r < 45; r += 0.5) for (let k = 0, n = Math.ceil(r * 4) + 6; k < n; k++) {
    const a = (k / n) * Math.PI * 2, u = x + Math.cos(a) * r, v = z + Math.sin(a) * r;
    if ((!drop || Math.hypot(pin.x - u, pin.d + v) >= far - 0.5) && ok(u, v)) return { x: grid(u), z: grid(v) };
  }
  const p = onHole(hole, clamp(placeOn(hole, x, z).a, 0, HOLES[hole].length - 20), 0); return { x: grid(p.x), z: grid(-p.d) };
}

export const COURSE: Venue = {
  floods: FLOODS, id: 'course', wade: (x, z) => { const w = poolAt(x, -z); return !!w && w.sdf < 0.5; }, height: groundHeight, normal: groundNormal, surface: surfaceAt, waterLevel: waterLevelAt,
  trunks: TREES, trunksNear: (x, z) => near.trunk.at(x, z), bushesNear: (x, z) => bushCells.at(x, -z),
  bush: (x, z) => bushCells.at(x, -z).some((b) => inBush(b, x, z)),
  cupNear: (x, z) => { for (const p of PINS) if (Math.abs(p.x - x) < 1 && Math.abs(-p.d - z) < 1) return { x: p.x, z: -p.d }; return null; },
  targets: PINS, greenSdf, bunkerSdf,
  inBounds: (x, z) => edgeOf(x, -z) < 0,
  indoors: (x, z) => houseFloor(x, z) !== null,
  deck(x, z) { const f = houseFloor(x, z); if (f !== null) return f; for (const b of near.bridge.at(x, -z)) { const y = onBridge(b, x, -z); if (y !== null) return y; } return null; },
  solidsNear: (x, z) => near.solid.at(x, z),
  peg: (x, z) => teeSdf(x, -z) < 0,
  start: (i, h = 0) => { const p = onHole(h, -4 - Math.floor(i / 5) * 1.6, -3.6 + (i % 5) * 1.8); return { x: p.x, z: -p.d, yaw: wrap(HOLES[h].heading) }; },
  // In a line beside the first tee of the round.
  parking: (i, h = 0) => { const p = onHole(h, -20 + i * 3.2, 11 * PARK[h]); return { x: p.x, z: -p.d, yaw: wrap(HOLES[h].heading - 42 * PARK[h]) }; }, // at an angle, so each can drive straight out past the next
};
