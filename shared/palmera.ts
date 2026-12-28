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
 * How a hole is written down is explained in `layout.ts`.
 */
import { HOUSE, HOUSE_SOLIDS, houseFloor, inView, levelled } from './clubhouse';
import { LAY, SEA, TEE_WIDTH, makeCourse, type HoleSpec, type Plan, type Strip, type Tree } from './layout';
import { DEG, fbm2, lerp, noise2, rng, smoothstep } from './math';
import type { Bush, Spot2 } from './range';
import { Cells } from './venue';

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

export const CLUBHOUSE = { x: -16, d: -62, level: 26 };
/** Which side of a first tee the carts wait on. */
const PARK: Record<number, number> = { 0: 1, 9: 1 };
const shore: Plan['shore'] = (onHole) => {
/** The waterline beside the holes that follow the sea, walked with the sea on the left. */
const coast: Spot2[] = (() => {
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
const cape: Spot2[] = [...coast, { x: 60, d: 190 }, { x: 420, d: -300 }, { x: 640, d: -620 }, { x: 640, d: -1000 }, { x: 540, d: -1330 }, { x: 320, d: -1470 }, { x: 0, d: -1510 }, { x: -300, d: -1480 }];
  return { coast, cape };
};
const wild: Plan['wild'] = (x, d, h, sunk) => {
  h += fbm2(x * 0.014, d * 0.014, 3) * 9 + 1.5;
  // Santubong: a long ridge climbing out of the forest behind the eastern holes.
  const e = smoothstep(600, 1250, x + noise2(d * 0.006, 3) * 70);
  if (e > 0) { const ridge = 1 - Math.abs(fbm2(x * 0.0032 + 7, d * 0.0032, 5)) * 1.7; h += e * (1 - smoothstep(1500, 2300, x)) * Math.exp(-(((d - 230) / 780) ** 2)) * 430 * (0.35 + 0.75 * Math.max(0, ridge)); }
  // The coast: west, and beyond the last holes north and south.
  const cape = smoothstep(-34, 46, sunk + noise2(x * 0.02, d * 0.02) * 8);
  if (cape <= 0) return h;
  const out = Math.min(cape, Math.max(smoothstep(150, 330, -x + noise2(d * 0.01, 1) * 40 + 90 * (1 - smoothstep(60, 220, d))), smoothstep(820, 1080, d + noise2(x * 0.008, 5) * 60 - Math.max(0, x - 500) * 0.3), smoothstep(640, 900, -d + noise2(x * 0.008, 9) * 60 - Math.max(0, x - 500) * 0.3)));
  return lerp(h, SEA - 6, out);
};
/** From one loop to the other at the clubhouse. */
const across: Plan['across'] = (out, home) => {
  let best = Infinity, a = out[0].pts[0], b = a;
  for (const l of out) for (const p of l.pts) if (Math.hypot(p.x - CLUBHOUSE.x, p.d - CLUBHOUSE.d) < 90) for (const m of home) for (const q of m.pts) { const f = Math.hypot(p.x - q.x, p.d - q.d); if (f < best) { best = f; a = p; b = q; } }
  const n = Math.max(2, Math.round(best / LAY)); return { pts: Array.from({ length: n + 1 }, (_, k) => ({ x: lerp(a.x, b.x, k / n), d: lerp(a.d, b.d, k / n), y: lerp(a.y, b.y, k / n) })) };
};
/** Trees that ask a question: [hole, along, side]. They stand at the corners of the doglegs and beside the way in. */
const GUARDS: [number, number, number][] = [
  [0, 226, 25], [0, 238, 29], [0, 247, 25.5], [0, 436, -21], [1, 262, 21.5], [1, 296, 22], [2, 92, 15.5], [3, 122, -20.5], [3, 214, 20], [3, 222, 24], [4, 204, 22.5], [4, 292, -21], [4, 330, 19],
  [5, 148, 19], [6, 176, -23], [6, 266, 18.5], [7, 226, 24], [7, 236, 28], [7, 246, 24.5], [7, 404, -23], [8, 176, -25], [8, 184, -29], [8, 292, 23],
  [9, 176, 20], [9, 262, -20], [9, 270, -23], [10, 214, -20], [10, 226, -23], [10, 330, 20], [10, 442, 19], [11, 180, -19], [11, 262, -19], [11, 270, -22.5], [12, 196, 19], [12, 204, 22.5], [12, 262, -20], [12, 372, 19],
  [13, 128, 18], [13, 138, -19], [14, 168, 23], [14, 252, -21], [14, 300, 20], [15, 188, 20], [15, 270, 19], [15, 280, 22], [16, 92, 18], [17, 182, 23], [17, 300, 21], [17, 310, 24], [17, 404, 20],
];
/** The gap the 15th plays out through: nothing tall may stand between its green and the ocean. */
const seaward = (g: { x: number; d: number; hd: number }, x: number, d: number): boolean => { const v = (x - g.x) * Math.sin(g.hd) + (d - g.d) * Math.cos(g.hd), u = (x - g.x) * Math.cos(g.hd) - (d - g.d) * Math.sin(g.hd); return v > -70 && v < 170 && Math.abs(u) < 21 + (v + 70) * 0.45; };
const grow: Plan['grow'] = ({ HOLES, POOLS, TREES, BUSHES, bushCells, links, greens, onHole, headingAt, groundHeight, greenSdf, teeSdf, bunkerSdf, pathSdf, fairwaySdf, poolAt, edgeOf }) => {
  let r = rng(61207); const taken = new Cells<Tree>(12);
  const bays = [0, 9].flatMap((h) => Array.from({ length: 10 }, (_, i) => onHole(h, -20 + i * 3.2, 11 * PARK[h])));
  type Kind = 'rain' | 'round' | 'tier' | 'palm';
  const open = (x: number, d: number, reach: number) => {
    if (seaward(greens[14], x, d)) return false; for (const b of bays) if (Math.abs(x - b.x) < 3 && Math.abs(d - b.d) < 3.5) return false;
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
};

export const PALMERA = makeCourse({
  site: 0, holes: HOLES, box: [-700, 860, -1560, 800], loops: [{ from: 0, to: 8, ease: 4 }, { from: 9, to: 17, ease: 16 }], across, park: (h) => PARK[h], shore, wild, grow,
  house: { ...CLUBHOUSE, ground: HOUSE.ground, solids: HOUSE_SOLIDS, levelled, inView, floor: houseFloor },
});
