/**
 * Cormorant Head, the second course: a links on the cliffs of a cold, bright ocean. It follows a famous public links in California as
 * closely as a game can, under a name, a crest and hole names of its own.
 *
 * Surveyed, from OpenStreetMap (© OpenStreetMap contributors, Open Database Licence): the line of every hole, the greens, the
 * bunkers and the coast, and from the same place pars, stroke indexes and tee lengths. Designed here, because no survey was to hand:
 * the heights, the side slopes, the slopes of the greens, the flags, the width of the fairways and every tree.
 *
 * How a hole is written down is explained in `layout.ts`.
 */
import { SEA, makeCourse, type Course, type HoleSpec, type Plan, type Tree } from './layout';
import { DEG, fbm2, lerp, noise2, rng, smoothstep } from './math';
import type { Bush, Spot2 } from './range';
import { Cells } from './venue';

export const HOLES: HoleSpec[] = [
{ n: 1, par: 4, index: 6, length: 346, name: 'Morning Fog', note: 'A gentle bend to the right. Keep it short of the corner and wedge in.',
    start: [3105.7, 544.6], heading: 51, line: [[3105.7, 544.6], [3263.3, 672.4], [3406.3, 677.4]], bends: [],
    climb: [[0, 25], [60, 22], [200, 19], [346, 17]], tilt: [[0, 0], [150, 2], [346, 1]],
    fairway: [84, 15], green: { rx: 13.6, rd: 7.9, rot: 1.54, lift: 0.8, slope: [2.6, 0.6], pin: [-3, 1] }, path: -1, pathAt: 26, tees: [308, 283],
    bunkers: [], sands: [[3396.1, 663.6, 5.9, 5.7, 0], [3410.8, 662.4, 6.7, 5.2, 0], [3291.9, 685.7, 8.4, 5.2, 0], [3331.7, 687.3, 8, 4.7, 0], [3391.7, 690.4, 8.5, 5.1, 0], [3405.1, 692.5, 8.5, 5.1, 0], [3419.1, 690.4, 8.5, 5.1, 0]],
    water: [] },
  { n: 2, par: 5, index: 10, length: 465, name: 'Old Fence', note: 'Reachable in two, over a ditch and between two walls of sand.',
    start: [3324, 648.2], heading: 101, line: [[3324, 648.2], [3585.1, 595.8], [3780, 557.5]], bends: [],
    climb: [[0, 22], [70, 20], [250, 19], [390, 17], [465, 18]], tilt: [[0, 0], [200, 1.5], [465, 0]],
    fairway: [118, 16], green: { rx: 11.9, rd: 9, rot: 1.76, lift: 0.9, slope: [2.8, -0.5], pin: [3, 1.5] }, path: 1, pathAt: 30, tees: [419, 327],
    bunkers: [], sands: [[3521.2, 590.3, 8, 7.3, 0], [3741.6, 540.3, 7.6, 3.1, 0], [3552.5, 578.1, 8, 5.2, 0], [3706.7, 569.6, 9.2, 4.3, -1.07], [3714.8, 559.1, 9.2, 4.3, -1.07], [3719.3, 546.7, 9.2, 4.3, -1.07], [3588.3, 574.2, 14.7, 5.7, 0], [3766.5, 581.4, 7.9, 4.4, -0.62], [3776.6, 576.7, 7.9, 4.4, -0.62], [3785.9, 572.4, 7.9, 4.4, -0.62], [3773.2, 539.6, 10.1, 7.3, 0], [3761.7, 553.6, 4.6, 5.2, 0]],
    water: [{ kind: 'creek', pts: [[368, -46, 2.6], [372, -20, 2], [370, 4, 1.9], [376, 28, 2.1], [372, 46, 2.6]] }] },
  { n: 3, par: 4, index: 12, length: 363, name: 'The Corner', note: 'Turns hard left. The bold line over the trees leaves a short iron.',
    start: [3842.6, 518.9], heading: -112, line: [[3842.6, 518.9], [3619.1, 428.3], [3548.5, 329]], bends: [],
    climb: [[0, 27], [80, 21], [220, 16], [363, 14]], tilt: [[0, 0], [160, 3], [363, 1]],
    fairway: [96, 16], green: { rx: 12.7, rd: 9, rot: -2.52, lift: 0.8, slope: [2.7, 0.8], pin: [-3, -2] }, path: 1, pathAt: 30, tees: [311, 261],
    bunkers: [], sands: [[3543.3, 343.6, 4.2, 4.2, 0], [3645.9, 442.7, 3.4, 4.2, 0], [3552.1, 348.9, 5, 5.7, 0], [3569.4, 320.6, 7.6, 10.4, 0], [3666.1, 456.6, 3.8, 6.8, 0], [3604.8, 451, 7.6, 7.8, 0], [3597.7, 431.6, 9.2, 7.3, 0], [3579.2, 396.7, 9.4, 5.4, 0.94], [3585.2, 408.3, 9.4, 5.4, 0.94], [3594.5, 417.6, 9.4, 5.4, 0.94]],
    water: [] },
  { n: 4, par: 4, index: 16, length: 304, name: 'First Cliff', note: 'Short, with the ocean on the right for the first time. The green is tiny.',
    start: [3604, 319.4], heading: 114, line: [[3604, 319.4], [3631.6, 307.3], [3812.2, 224.1], [3877.1, 186.4]], bends: [],
    climb: [[0, 15], [80, 14], [200, 15], [304, 17]], tilt: [[0, 0], [150, 2.5], [304, 2]],
    fairway: [80, 14], green: { rx: 8.9, rd: 8.4, rot: 2.10, lift: 0.9, slope: [3.1, 0.6], pin: [1, -1.5] }, path: 1, pathAt: 26, tees: [270, 180],
    bunkers: [], sands: [[3856, 224.1, 6.7, 6.3, 0], [3869.8, 206.6, 7.5, 4.2, -0.62], [3879.4, 202.2, 7.5, 4.2, -0.62], [3888.6, 196.1, 7.5, 4.2, -0.62], [3849.5, 189.3, 16, 6.8, 0], [3868.3, 172.2, 6.3, 5.7, 0], [3889.8, 174.4, 6.7, 6.3, 0], [3806, 241.9, 5, 4.2, 0], [3812.3, 265.9, 12.9, 6.8, -0.99], [3823.8, 251.9, 12.9, 6.8, -0.99], [3832, 235.7, 12.9, 6.8, -0.99], [3753.2, 258.1, 11.5, 5.1, -0.76], [3765.8, 248.9, 11.5, 5.1, -0.76], [3844.9, 236.9, 3.8, 3.7, 0]],
    water: [] },
  { n: 5, par: 3, index: 14, length: 173, name: 'Cypress Door', note: 'Through the trees to a green on the edge of the cliff.',
    start: [3905, 194.5], heading: 141, line: [[3905, 194.5], [4014.3, 60.5]], bends: [],
    climb: [[0, 18], [60, 15], [120, 16], [173, 20]], tilt: [[0, 0], [173, 2.5]],
    fairway: null, green: { rx: 6.8, rd: 13.2, rot: 2.46, lift: 1, slope: [2.8, 0.8], pin: [-1.5, 2] }, path: 1, pathAt: 17, tees: [123, 101],
    bunkers: [], sands: [[4017, 39.4, 2.5, 2.6, 0], [4000.9, 68.8, 4.2, 5.2, 0], [4026.4, 60.5, 2.9, 4.7, 0], [4009.5, 44.5, 2.1, 2.6, 0]],
    water: [] },
  { n: 6, par: 5, index: 2, length: 455, name: 'The Climb', note: 'The second shot goes blind, up a great wall of grass with the sea below.',
    start: [4136.9, 156.1], heading: -156, line: [[4136.9, 156.1], [4048.3, -46.6], [3950.8, -259.1]], bends: [],
    climb: [[0, 20], [70, 14], [250, 13], [330, 16], [385, 29], [455, 31]], tilt: [[0, 0], [180, 2], [330, 3], [455, 1.5]],
    fairway: [104, 17], green: { rx: 10.2, rd: 12.1, rot: -2.71, lift: 0.8, slope: [2.8, 0.7], pin: [2, -2.5] }, path: -1, pathAt: 18, tees: [425, 384],
    bunkers: [], sands: [[3968.7, -266.2, 6.3, 6.8, 0], [3995.5, -232.4, 5.9, 5.7, 0], [3939.1, -244.5, 5.9, 4.7, 0], [3947.2, -236.3, 5, 5.2, 0], [4015, -213, 11.4, 6.6, 0.93], [4022.9, -199.1, 11.4, 6.6, 0.93], [4033.9, -187.6, 11.4, 6.6, 0.93], [4068.8, -69.3, 6.7, 7.8, 0], [4060.8, -87.7, 10.1, 6.3, 0], [4063.9, -102.1, 2.9, 4.2, 0], [4050.1, -107.1, 6.7, 6.8, 0], [4049.2, -120.9, 5.9, 4.2, 0]],
    water: [] },
  { n: 7, par: 3, index: 18, length: 98, name: 'Sea Step', note: 'A hundred yards, straight down to the ocean. The wind chooses the club.',
    start: [3910.4, -252.2], heading: 173, line: [[3910.4, -252.2], [3921.8, -349.5]], bends: [],
    climb: [[0, 30], [30, 24], [70, 17], [98, 15.5]], tilt: [[0, 0], [98, 1]],
    fairway: null, green: { rx: 7.2, rd: 9.5, rot: 3.02, lift: 0.7, slope: [2.2, 0.4], pin: [-1, 2] }, path: -1, pathAt: 17, tees: [86, 80],
    bunkers: [], sands: [[3914.6, -330, 7.6, 9.4, 0], [3935.3, -342.3, 5.5, 6.3, 0], [3911, -350.6, 1.7, 3.1, 0], [3914.6, -362.5, 3.4, 4.2, 0], [3923.1, -362.9, 1.7, 2.1, 0], [3929.4, -366.7, 4.2, 2.6, 0]],
    water: [] },
  { n: 8, par: 4, index: 4, length: 380, name: 'The Chasm', note: 'Lay up to the cliff edge, then play across the corner of the cove to a green ringed with sand.',
    start: [3944, -352.1], heading: 50, line: [[3944, -352.1], [4093, -225.2], [4135.9, -208.6], [4265.1, -159.2]], bends: [],
    climb: [[0, 15], [60, 19], [180, 30], [235, 31], [290, 22], [380, 18]], tilt: [[0, 0], [200, 2], [300, 4], [380, 2]],
    fairway: [76, 18], green: { rx: 11.5, rd: 10, rot: 1.21, lift: 0.8, slope: [3.1, 0.8], pin: [-3, 1.5] }, path: -1, pathAt: 18, tees: [333, 319],
    bunkers: [], sands: [[4218.6, -165.3, 8, 7.3, 0], [4267.4, -176.1, 8.8, 4.7, 0], [4240.5, -143.7, 9.2, 5.7, 0], [4166.6, -200.2, 14.3, 7.3, 0.41], [4186.6, -193.7, 14.3, 7.3, 0.41], [4205, -183.6, 14.3, 7.3, 0.41], [4239.2, -215.2, 12.7, 7.1, 0.62], [4252.5, -203.3, 12.7, 7.1, 0.62], [4268, -194.8, 12.7, 7.1, 0.62]],
    water: [] },
  { n: 9, par: 4, index: 8, length: 442, name: 'Long Shore', note: 'Everything falls to the beach on the right. The green sits on the edge.',
    start: [4268.2, -131.6], heading: 129, line: [[4268.2, -131.6], [4469.4, -292.9], [4572.2, -433.8], [4578, -441.6]], bends: [],
    climb: [[0, 24], [80, 21], [260, 18], [380, 12], [442, 12]], tilt: [[0, 0], [140, 5], [320, 6], [442, 3]],
    fairway: [112, 17], green: { rx: 12.3, rd: 10.5, rot: 2.50, lift: 0.8, slope: [2.6, 0.9], pin: [-3, 2] }, path: -1, pathAt: 18, tees: [399, 320],
    bunkers: [], sands: [[4533.8, -343.4, 10.1, 8.9, 0], [4540, -355.6, 5.9, 5.7, 0], [4573.8, -423.3, 5.9, 5.7, 0], [4339.9, -263.1, 12.1, 7.5, -0.7], [4353.8, -272.2, 12.1, 7.5, -0.7], [4365.1, -284.3, 12.1, 7.5, -0.7], [4282, -161.5, 3.4, 5.7, 0], [4276.1, -145.5, 4.2, 5.2, 0], [4477.5, -261.8, 8.4, 8.3, 0]],
    water: [] },
  { n: 10, par: 4, index: 3, length: 406, name: 'White Sand', note: 'Cliffs all down the right, and they lean on every shot.',
    start: [4568.4, -353.8], heading: 151, line: [[4568.4, -353.8], [4684.9, -563.6], [4718.4, -726.2]], bends: [],
    climb: [[0, 18], [80, 16], [260, 13], [406, 10]], tilt: [[0, 0], [140, 5], [300, 5], [406, 3]],
    fairway: [104, 17], green: { rx: 9.8, rd: 12.1, rot: 2.94, lift: 0.8, slope: [2.6, 0.9], pin: [-2, -2] }, path: -1, pathAt: 18, tees: [373, 309],
    bunkers: [], sands: [[4706.3, -543.1, 4.2, 7.8, 0], [4704.6, -563.1, 9.2, 5, -0.97], [4713.4, -572.5, 9.2, 5, -0.97], [4719, -584.2, 9.2, 5, -0.97], [4713.5, -600.8, 5, 4.7, 0], [4735.9, -714, 8.4, 7.8, 0], [4709.9, -742.7, 8.4, 4.7, -0.61], [4728.5, -744.6, 8.4, 4.7, -0.61], [4733.6, -747, 8.4, 4.7, -0.61]],
    water: [] },
  { n: 11, par: 4, index: 9, length: 338, name: 'Turn Inland', note: 'Uphill with your back to the sea. Stay below the hole.',
    start: [4755.3, -722.5], heading: 20, line: [[4755.3, -722.5], [4802, -592.5], [4834.2, -503.7], [4891.9, -415.5]], bends: [],
    climb: [[0, 11], [80, 13], [220, 20], [338, 26]], tilt: [[0, 0], [180, -1.5], [338, 0]],
    fairway: [88, 16], green: { rx: 11.5, rd: 9, rot: 0.58, lift: 0.9, slope: [3.3, -0.3], pin: [2.5, -1] }, path: 1, pathAt: 26, tees: [309, 272],
    bunkers: [], sands: [[4784.6, -572, 8, 12, 0], [4873.5, -445.5, 5.9, 4.7, 0], [4895.8, -433.4, 10.1, 6.8, 0], [4907, -408.7, 3.4, 4.7, 0], [4887, -399.5, 8.8, 5.2, 0]],
    water: [] },
  { n: 12, par: 3, index: 17, length: 185, name: 'The Shelf', note: 'A wide, shallow green behind one deep bunker. Nothing holds.',
    start: [4933.1, -387.7], heading: -73, line: [[4933.1, -387.7], [4756, -334.5]], bends: [],
    climb: [[0, 31], [60, 27], [130, 25], [185, 27]], tilt: [[0, 0], [185, -1.5]],
    fairway: null, green: { rx: 9.8, rd: 9, rot: -1.28, lift: 1.2, slope: [2.2, -0.6], pin: [-2, 1] }, path: 1, pathAt: 24, tees: [161, 115],
    bunkers: [], sands: [[4812.7, -352.3, 5, 7.8, 0], [4781.4, -326.8, 6.7, 4.7, 0], [4766.6, -352.6, 10.5, 8.9, 0], [4740.3, -325.1, 4.2, 5.2, 0], [4754.2, -320.1, 4.6, 2.6, 0]],
    water: [] },
  { n: 13, par: 4, index: 7, length: 367, name: 'Sky Meadow', note: 'Up to a green that runs away to the left, faster than it looks.',
    start: [4722, -360.7], heading: -56, line: [[4722, -360.7], [4523.9, -227.5], [4419.8, -152.6]], bends: [],
    climb: [[0, 25], [80, 25], [220, 30], [367, 37]], tilt: [[0, 0], [200, -2], [367, -1]],
    fairway: [92, 18], green: { rx: 9.8, rd: 12.1, rot: -0.95, lift: 0.9, slope: [3.2, -1.2], pin: [2.5, -2] }, path: 1, pathAt: 30, tees: [338, 270],
    bunkers: [], sands: [[4526.2, -160.9, 3.8, 3.1, 0], [4541.8, -214.1, 4.2, 5.2, 0], [4533.3, -206.9, 3.8, 3.7, 0], [4520.8, -205.8, 5.5, 5.7, 0], [4462.3, -168.6, 3.4, 3.1, 0], [4457.3, -161.4, 4.6, 3.7, 0], [4603.5, -205.8, 2.5, 2.6, 0], [4421.1, -171.8, 9.2, 4.7, 0], [4438.2, -150.3, 6.3, 6.8, 0]],
    water: [] },
  { n: 14, par: 5, index: 1, length: 511, name: 'The Long Elbow', note: 'The hardest hole. Bends right for ever, then a shelf behind a deep bunker.',
    start: [4366.4, -148.6], heading: -44, line: [[4366.4, -148.6], [4187.8, 34.4], [4192.2, 289.6]], bends: [],
    climb: [[0, 36], [100, 38], [280, 41], [420, 45], [511, 51]], tilt: [[0, 0], [200, -2], [511, -1]],
    fairway: [116, 16], green: { rx: 10.2, rd: 11.6, rot: 0.02, lift: 1.4, slope: [3.2, -0.6], pin: [3, 1] }, path: 1, pathAt: 30, tees: [448, 408],
    bunkers: [], sands: [[4191.8, -40.5, 5.5, 5.7, 0], [4177, -18.9, 3.4, 4.2, 0], [4175.2, 7.2, 4.2, 4.7, 0], [4236.7, 0, 9.9, 5.5, -0.95], [4246.2, -10, 9.9, 5.5, -0.95], [4252.6, -22.3, 9.9, 5.5, -0.95], [4204.6, 40.2, 6.8, 4.2, -0.93], [4211.8, 33.9, 6.8, 4.2, -0.93], [4215.8, 25.2, 6.8, 4.2, -0.93], [4234.7, 126.5, 3.8, 4.2, 0], [4232.9, 115.4, 1.7, 3.1, 0], [4239.6, 101, 2.5, 4.2, 0], [4181.3, 272.3, 6.7, 6.8, 0], [4209.4, 279.8, 6.3, 9.4, 0]],
    water: [] },
  { n: 15, par: 4, index: 13, length: 358, name: 'Tall Pines', note: 'Straight between the pines, over the dip.',
    start: [4223.2, 291.8], heading: -50, line: [[4223.2, 291.8], [4029.5, 453.8], [3945.9, 518.1]], bends: [],
    climb: [[0, 52], [70, 48], [200, 46], [358, 43]], tilt: [[0, 0], [180, 1], [358, 0]],
    fairway: [90, 14.5], green: { rx: 9.8, rd: 10.5, rot: -0.91, lift: 0.9, slope: [2.7, 0.5], pin: [-2, 2] }, path: 1, pathAt: 26, tees: [309, 226],
    bunkers: [], sands: [[4013, 454.3, 4.6, 6.8, 0], [3998.7, 449.4, 6.3, 4.2, 0], [4012.5, 442.7, 7.6, 6.3, 0], [3963.6, 524, 6.3, 6.8, 0], [3991.5, 500.9, 5.5, 5.7, 0], [3947.7, 499, 7.1, 6.3, 0], [3992.4, 458.8, 9.7, 5.7, 0], [4035.8, 423.3, 8.4, 8.9, 0]],
    water: [] },
  { n: 16, par: 4, index: 11, length: 366, name: 'Barranca', note: 'Over the crest and down to a green tucked beyond a ravine.',
    start: [3962.2, 571.5], heading: -132, line: [[3962.2, 571.5], [3798.8, 426.1], [3687.1, 381.7], [3662.5, 370.6]], bends: [],
    climb: [[0, 42], [90, 37], [210, 31], [310, 25], [366, 26]], tilt: [[0, 0], [200, 3], [366, 1.5]],
    fairway: [96, 16], green: { rx: 9.8, rd: 9.5, rot: -1.99, lift: 1, slope: [3, 0.9], pin: [-2, 1] }, path: 1, pathAt: 18, tees: [336, 285],
    bunkers: [], sands: [[3681.9, 362.9, 12.6, 7, 0.96], [3690.3, 378.4, 12.6, 7, 0.96], [3701.9, 391.6, 12.6, 7, 0.96], [3763.1, 437.7, 4.2, 3.7, 0], [3765.7, 424.9, 5.9, 5.2, 0], [3941.8, 535.8, 6.3, 5.2, 0], [3643.3, 372.2, 3.4, 6.8, 0], [3680.4, 366.1, 5.5, 4.2, 0]],
    water: [{ kind: 'creek', pts: [[310, -40, 3], [308, -16, 2.2], [299, 8, 2], [303, 30, 2.4], [308, 46, 3]] }] },
  { n: 17, par: 3, index: 15, length: 166, name: 'Two Islands', note: 'A green in two halves, pinched in the middle, with the ocean behind.',
    start: [3591.2, 293.7], heading: -152, line: [[3591.2, 293.7], [3514.5, 146.5]], bends: [],
    climb: [[0, 17], [50, 11], [110, 8.5], [166, 8.5]], tilt: [[0, 0], [166, -1.5]],
    fairway: null, green: { rx: 11, rd: 19, rot: -2.66, lift: 1.1, slope: [2, -0.5], pin: [-2, 5] }, path: 1, pathAt: 28, tees: [152, 130],
    bunkers: [], sands: [[3529.1, 131.8, 9.3, 4.5, 1.05], [3533.3, 150.9, 9.3, 4.5, 1.05], [3536.7, 160.1, 9.3, 4.5, 1.05], [3501.6, 132.5, 2.5, 3.1, 0], [3499.5, 140.2, 2.5, 2.1, 0], [3498.1, 150.7, 3.4, 4.7, 0], [3499.3, 161.4, 2.5, 3.7, 0], [3522.1, 123.1, 5.5, 4.2, 0], [3507, 121.5, 3.8, 5.7, 0]],
    water: [] },
  { n: 18, par: 5, index: 5, length: 495, name: 'Seal Rocks', note: 'Over the corner of the bay, then left round the sea wall all the way home.',
    start: [3492.5, 112.8], heading: -41, line: [[3492.5, 112.8], [3420.6, 196.4], [3344.6, 284], [3177.4, 360.6], [3093.8, 346.2]], bends: [],
    climb: [[0, 8], [80, 7], [250, 7], [400, 7.5], [495, 9]], tilt: [[0, 0], [150, -1.5], [350, -2], [495, -0.5]],
    fairway: [104, 16], green: { rx: 11.5, rd: 8.4, rot: -1.74, lift: 0.9, slope: [2.6, -0.6], pin: [2, -1] }, path: 1, pathAt: 18, tees: [463, 415],
    bunkers: [], sands: [[3394, 291.5, 10.5, 6.6, -0.87], [3404.8, 281.9, 10.5, 6.6, -0.87], [3412.6, 269.7, 10.5, 6.6, -0.87], [3088.6, 330.2, 9.2, 5.7, 0], [3109.9, 358.9, 7.6, 8.9, 0], [3088, 363.9, 7.6, 6.3, 0], [3336.4, 312.7, 8.8, 4.7, -0.58], [3347.8, 307.6, 8.8, 4.7, -0.58], [3357.1, 299.2, 8.8, 4.7, -0.58], [3113.1, 313.8, 11.8, 6.2, 0.24], [3130.1, 319.9, 11.8, 6.2, 0.24], [3148.1, 322.1, 11.8, 6.2, 0.24], [3165.1, 328.3, 11.8, 6.2, 0.24], [3183.1, 330.5, 11.8, 6.2, 0.24], [3200.1, 336.7, 11.8, 6.2, 0.24], [3218, 338.9, 11.8, 6.2, 0.24]],
    water: [] },
];
/** How wooded each hole is, left and right: 0 is open to the sea, 1 a wall of trees. */
const WOODS: [number, number][] = [[1, 0.9], [0.8, 0.6], [1, 0.35], [0.5, 0], [0.9, 0.25], [0.15, 0], [0, 0], [0.2, 0], [0.3, 0], [0.35, 0], [0.7, 0.8], [0.6, 0.7], [0.35, 0.6], [0.6, 1], [1.1, 1], [0.8, 1], [0, 0.25], [0, 0.55]];
/** The waterline from the long beach in the south, round every cove, to the point in the west. */
const WATERLINE: [number, number][] = [
  [4753, -1012], [4726, -935], [4700, -884], [4684, -847], [4683, -831], [4679, -808], [4673, -789], [4674, -773], [4650, -716], [4644, -697], [4632, -661], [4606, -577], [4568, -519], [4546, -495],
  [4531, -476], [4525, -466], [4511, -448], [4496, -427], [4478, -405], [4469, -398], [4457, -397], [4435, -399], [4418, -399], [4412, -393], [4409, -379], [4401, -364], [4391, -359], [4388, -364],
  [4376, -393], [4367, -392], [4355, -385], [4336, -378], [4327, -372], [4327, -363], [4336, -361], [4350, -361], [4355, -363], [4369, -357], [4366, -354], [4364.9, -338], [4363.7, -329.3], [4360.9, -320.4],
  [4355.9, -312.4], [4350.7, -305.5], [4352.3, -299.3], [4346.8, -295.9], [4343.9, -292.7], [4342.3, -291.1], [4338.2, -287.1], [4331.5, -284.5], [4324.2, -280.7], [4316.2, -276.1], [4307.9, -270.7], [4299.6, -266.6], [4284.8, -243.1], [4278.2, -238.1],
  [4270, -235.2], [4261.7, -235.2], [4250.9, -236.4], [4242.4, -235.4], [4233.2, -235.6], [4223.8, -233.3], [4216.8, -230.3], [4211.4, -222], [4205.5, -215.8], [4196.6, -216.4], [4189.9, -218.6], [4184.9, -220.6], [4178.3, -222.1], [4173.1, -223.1],
  [4168.5, -224.9], [4159.3, -229.1], [4155.7, -238.5], [4158, -257], [4156, -262], [4148, -266], [4141, -284], [4122, -280], [4097, -292], [4089, -294], [4077, -303], [4071, -296],
  [4060, -296], [4055, -315], [4038, -338], [4032, -344], [4023, -347], [4007, -351], [3996, -358], [3977, -361], [3970, -367], [3962, -367], [3954, -374], [3942, -384], [3902, -387], [3894.9, -375],
  [3896, -358.9], [3897.4, -351.2], [3898.4, -343.6], [3897.2, -335.4], [3896.9, -327.5], [3897.5, -319.6], [3898.8, -311.4], [3900, -303.1], [3897, -288], [3893, -275], [3883, -265], [3880, -252], [3885, -243], [3894, -239],
  [3902, -241], [3922, -230], [3931, -222], [3931, -211], [3927, -209], [3922, -197], [3922, -192], [3935, -171], [3939, -155], [3948, -155], [3955.5, -160.0], [3965.3, -157.9], [3971.9, -153.2], [3975.7, -147.3],
  [3979.5, -139.1], [4012, -52], [4014, -36], [4008, -20], [3990, 10], [3976, 31], [3961, 55], [3940, 78], [3915, 105], [3905, 113], [3894, 120], [3879, 125], [3868, 131], [3866, 132],
  [3829, 150], [3782, 173], [3752, 190], [3740, 196], [3734, 204], [3721, 209], [3711, 211], [3691, 213], [3675, 214], [3646, 210], [3608, 195], [3604, 193], [3593, 189], [3584, 180],
  [3585, 170], [3590, 165], [3590, 161], [3582, 155], [3576, 156], [3567, 161], [3558, 155], [3563, 144], [3556, 135], [3549, 122], [3526, 104], [3512, 95], [3508, 92], [3507, 88],
  [3516, 77], [3524, 73], [3536, 60], [3530, 42], [3522, 41], [3517, 43], [3509, 54], [3501, 70], [3497, 62], [3513, 38], [3509, 30], [3498, 34], [3487, 29], [3473, 63],
  [3470, 78], [3475, 98], [3484, 103], [3482, 107], [3479, 112], [3475, 115], [3470, 122], [3469, 143], [3453, 142], [3435, 178], [3421, 194], [3407, 199], [3397, 201], [3392, 217],
  [3352, 231], [3305, 264], [3233, 298], [3207.7, 306], [3197.9, 306.8], [3187.8, 306.3], [3177.4, 304.5], [3167.2, 302.2], [3157.3, 300.5], [3148.1, 299.6], [3139, 297.9], [3130.2, 296.5], [3124.4, 294.4], [3118.1, 293.4],
  [3112, 293.6], [3105.3, 293.8], [3097.7, 296.6], [3089, 302.2], [3077.8, 307.4], [3066.6, 311.2], [3056.2, 312.2], [3046.2, 310.7], [3042, 310], [3038, 306], [3011, 281], [2976, 260], [2970, 246], [2963, 217],
  [2971, 181], [2992, 152], [2989, 139], [2974, 134], [2971, 124], [2980, 116], [2980, 105], [2975, 101], [2957, 102], [2950, 97], [2940, 62], [2941, 52], [2963, 19], [2967, 4],
  [2969, -10], [2967, -41], [2957, -53], [2938, -42], [2925, -49], [2916, -72], [2915, -84], [2917, -102], [2916, -126], [2918, -141], [2932, -184], [2932, -197], [2917, -273], [2915, -340],
  [2905, -358], [2910, -365], [2903, -375], [2887, -383],
];
/** Rocks off the shore, where the seals lie: x, d, half width, half depth. */
export const ROCKS: [number, number, number, number][] = [[3500, -191, 4.5, 4.4], [3525, -275, 8.9, 12.8], [3505, -211, 4.9, 5.5], [3585, -245, 7.6, 16.1], [4261, -334, 7.2, 7.8], [4385, -886, 5.4, 6.7], [3476, -173, 5.8, 5.5], [3485, -195, 6.3, 10], [4372, -877, 10.3, 16.6]];

const shore: Plan['shore'] = () => {
  const coast: Spot2[] = WATERLINE.map(([x, d]) => ({ x, d }));
  return { coast, cape: [...coast, { x: 1500, d: -240 }, { x: 1500, d: 2600 }, { x: 6600, d: 2600 }, { x: 6600, d: -1900 }, { x: 5150, d: -1900 }] };
};
/** Wooded hills behind the holes, rising to the north and east. */
const wild: Plan['wild'] = (x, d, h, out) => {
  h += fbm2(x * 0.012, d * 0.012, 3) * 7 + 1;
  const back = smoothstep(560, 1500, d + noise2(x * 0.004, 2) * 160) + smoothstep(5000, 5900, x + noise2(d * 0.004, 6) * 160); h += Math.min(1.3, back) * (70 + 60 * fbm2(x * 0.0026 + 3, d * 0.0026, 4));
  return lerp(h, SEA - 6, smoothstep(-6, 26, out + noise2(x * 0.03, d * 0.03) * 5));
};

/** Trees that ask a question: [hole, along, side, kind]. */
const GUARDS: [number, number, number, Kind][] = [
  [0, 228, 24, 'cypress'], [0, 242, 27, 'pine'], [0, 206, -24, 'oak'], [1, 372, -20, 'cypress'], [1, 380, 21, 'pine'], [2, 168, -26, 'cypress'], [2, 178, -30, 'pine'], [2, 188, -25, 'cypress'], [2, 330, 22, 'cypress'],
  [4, 60, -15, 'cypress'], [4, 84, -17, 'pine'], [4, 70, 17, 'cypress'], [5, 214, -27, 'cypress'], [8, 318, -26, 'cypress'], [10, 210, -23, 'pine'], [10, 300, 21, 'cypress'], [11, 120, 19, 'pine'], [12, 190, 25, 'cypress'],
  [13, 236, 27, 'pine'], [13, 250, 30, 'cypress'], [13, 262, 27, 'pine'], [13, 420, -23, 'cypress'], [14, 180, -21, 'pine'], [14, 226, 21, 'pine'], [15, 236, 23, 'cypress'], [15, 338, 21, 'cypress'], [15, 352, -21, 'pine'], [16, 172, 24, 'cypress'],
  // Two in the way of the last drive, and one before the last green.
  [17, 246, 11, 'cypress'], [17, 262, 15, 'cypress'], [17, 474, 15, 'cypress'],
];
type Kind = 'cypress' | 'pine' | 'oak';
/** The wind off the sea has pushed every tree the same way. */
const LEE: [number, number] = [0.86, -0.5];

const grow: Plan['grow'] = ({ HOLES, POOLS, TREES, BUSHES, bushCells, links, onHole, groundHeight, greenSdf, teeSdf, bunkerSdf, pathSdf, fairwaySdf, poolAt, edgeOf, shoreAt }) => {
  const r = rng(77031), taken = new Cells<Tree>(12), bays = [0, 9].flatMap((h) => Array.from({ length: 10 }, (_, i) => onHole(h, -20 + i * 3.2, 11 * PARK[h])));
  /** `out` lets a tree that matters stand in the fairway. */
  const plant = (x: number, d: number, k: Kind, size = 1, close = 1, out = false): boolean => {
    const crown = (k === 'cypress' ? 3.6 + r() * 1.9 : k === 'pine' ? 2.9 + r() * 1.3 : 3.1 + r() * 1.2) * size, reach = crown * 0.5, sea = shoreAt(x, d);
    if (bays.some((b) => Math.abs(x - b.x) < 3 && Math.abs(d - b.d) < 3.5) || sea < 15) return false;
    if (greenSdf(x, d) < 4.5 + reach || teeSdf(x, d) < 4.5 + reach * 0.4 || bunkerSdf(x, d) < 2.2 || pathSdf(x, d) < 2.2 || (!out && fairwaySdf(x, d) < 3.2 + reach * 0.5)) return false;
    const w = poolAt(x, d); if ((w && w.sdf < 1.5) || groundHeight(x, -d) < SEA + 3) return false;
    if (taken.at(x, d).some((p) => (p.x - x) ** 2 + (p.z + d) ** 2 < ((crown + p.crown!) * 0.7 * close) ** 2)) return false;
    // Nearer the sea they are lower, wider and lean further.
    const bare = 1 - smoothstep(30, 150, sea), l = (k === 'pine' ? 0.5 : 0.8) + bare * (k === 'cypress' ? 2.2 : 1.1) + r() * 0.5;
    const t: Tree = { x, z: -d, y: groundHeight(x, -d), height: (k === 'cypress' ? 7 + r() * 3.5 : k === 'pine' ? 12 + r() * 7 : 5.5 + r() * 2.5) * (0.4 + 0.6 * size) * (1 - 0.3 * bare), leanX: LEE[0] * l, leanZ: LEE[1] * l, spin: k === 'cypress' ? Math.atan2(-LEE[1], LEE[0]) + (r() - 0.5) * 0.7 : r() * 6.28, near: false, crown, r: 0.16 + crown * 0.04, form: k === 'cypress' ? 0 : k === 'pine' ? 1 : 2 };
    TREES.push(t); taken.add(t, x, d, 9); return true;
  };
  const shrub = (x: number, d: number, kind: Bush['kind'], s: number, gap = 0) => {
    const sea = shoreAt(x, d); if (sea < (kind === 2 ? 5 : 8) || bays.some((b) => Math.hypot(b.x - x, b.d - d) < 2.2 + s) || greenSdf(x, d) < 4 || teeSdf(x, d) < 2.4 || bunkerSdf(x, d) < 1.4 || pathSdf(x, d) < 1.1 + s * 0.6 || fairwaySdf(x, d) < 3.2) return;
    const w = poolAt(x, d); if ((w && w.sdf < 0.8) || edgeOf(x, d) > 14 || groundHeight(x, -d) < SEA + 2.4) return;
    if (gap && bushCells.at(x, d).some((b) => (b.x - x) ** 2 + (b.z + d) ** 2 < (gap * (b.s + s)) ** 2)) return;
    const b: Bush = { x, z: -d, y: groundHeight(x, -d) - 0.03, s, h: s * [0.8, 1.25, 0.3, 0.95, 0.85, 1.1][kind] * (0.9 + r() * 0.25), kind, turn: r() * 6.28, tint: r() }; BUSHES.push(b); bushCells.add(b, x, d, s + 0.3);
  };
  const bed = (x: number, d: number, kind: Bush['kind'], n: number, wide: number, s: number) => { for (let i = 0; i < n; i++) { const a = i * 2.4 + r() * 0.6, o = wide * Math.sqrt((i + 0.3) / n); shrub(x + Math.cos(a) * o, d + Math.sin(a) * o, kind, s * (1.12 - 0.35 * (o / wide)) * (0.9 + r() * 0.25), 0.42); } };
  const SHRUBS: Bush['kind'][] = [0, 0, 1, 3, 3, 4, 5];

  for (const [i, a, s, k] of GUARDS) { const p = onHole(i, a, s); plant(p.x, p.d, k, 1.05, 1, true); }
  HOLES.forEach((h, i) => {
    const L = h.length, half = h.fairway ? h.fairway[1] : 13;
    ([-1, 1] as const).forEach((side, q) => {
      const thick = WOODS[i][q];
      // Stands of one kind with gaps to see through, thicker the further from the sea.
      if (thick) for (let a = -18 + r() * 8; a < L + 14;) {
        const long = 16 + r() * 22, main: Kind = r() < 0.46 ? 'cypress' : r() < 0.72 ? 'pine' : 'oak', other: Kind = main === 'pine' ? 'cypress' : 'pine', edge = half + 7 + r() * 5;
        for (let k = 0, n = long * 0.3 * thick; k < n; k++) { const p = onHole(i, a + r() * long, side * (edge + Math.pow(r(), 0.8) * 16)); plant(p.x, p.d, r() < 0.8 ? main : other, 0.8 + r() * 0.4); }
        for (let k = 0; k < 1 + long / 18; k++) { const p = onHole(i, a + r() * long, side * (edge + r() * 5)); bed(p.x, p.d, SHRUBS[Math.floor(r() * 7)], 4 + Math.floor(r() * 5), 1.8 + r() * 1.4, 0.55 + r() * 0.35); }
        a += long + (8 + r() * 14) / thick;
      }
      if (thick > 0.5) for (let a = -24; a < L + 26; a += 4.4 / thick) { const p = onHole(i, a + r() * 3, side * (half + 20 + Math.pow(r(), 0.7) * 20)); plant(p.x, p.d, r() < 0.5 ? 'pine' : r() < 0.7 ? 'cypress' : 'oak', 0.85 + r() * 0.35, 0.78); }
      // Golden grass in drifts through the rough, and what blooms along the edge of the land.
      for (let a = -16; a < L + 22; a += 2.6) { const o = half + 7 + r() * 26, p = onHole(i, a + r() * 5, side * o); if (noise2(p.x * 0.045 + 9, p.d * 0.045) > -0.08) bed(p.x, p.d, r() < 0.78 ? 3 : 5, 4, 1.3, 0.42 + r() * 0.25); }
    });
    for (const t of [-0.8, 0, 0.8]) { const p = onHole(i, L + Math.cos(t) * 19, Math.sin(t) * 21); bed(p.x, p.d, (i + (t > 0 ? 1 : 0)) % 2 ? 1 : 4, 8, 2.6, 0.6); if (WOODS[i][t < 0 ? 0 : 1] > 0.5) for (let k = 0; k < 4; k++) { const o = 22 + r() * 10, u = t + (r() - 0.5) * 0.7, q = onHole(i, L + Math.cos(u) * o, Math.sin(u) * o * 1.15); plant(q.x, q.d, r() < 0.6 ? 'cypress' : 'pine', 1); } }
    if (Math.min(...WOODS[i]) > 0.3) for (let k = 0; k < 7; k++) { const p = onHole(i, -13 - r() * 13, (r() - 0.5) * 46); plant(p.x, p.d, r() < 0.5 ? 'cypress' : 'pine', 0.95); }
    for (const s of [-1, 1]) { const p = onHole(i, -6.5, s * 9); bed(p.x, p.d, s > 0 ? 4 : 3, 6, 1.6, 0.45); }
    for (const w of POOLS.filter((o) => o.hole === i)) for (const q of w.pts) for (let k = 0; k < 2; k++) { const t = r() * 6.28, o = q.r + 1.6 + r() * 1.5; bed(q.x + Math.cos(t) * o, q.d + Math.sin(t) * o, k ? 5 : 0, 5, 1.8, 0.55); }
  });
  // Ice plant hangs over the edge of the cliffs, with sage and lupin behind it.
  for (let k = 0; k < WATERLINE.length - 1; k++) {
    const [ax, ad] = WATERLINE[k], [bx, bd] = WATERLINE[k + 1], l = Math.hypot(bx - ax, bd - ad); if (l < 1) continue; const nx = -(ad - bd) / l, nd = -(bx - ax) / l;
    for (let a = 0; a < l; a += 1.9) { const o = 8 + r() * 6, x = ax + ((bx - ax) * a) / l + nx * o, d = ad + ((bd - ad) * a) / l + nd * o; if (edgeOf(x, d) > 10) continue; const t = r(); if (noise2(x * 0.05, d * 0.05) > -0.2) bed(x, d, 2, 3, 1.4, 0.75 + r() * 0.5); if (t < 0.3) bed(x + nx * 4, d + nd * 4, t < 0.12 ? 0 : t < 0.2 ? 1 : 4, 4, 1.5, 0.55); }
  }
  for (const l of links) for (let k = 0; k < l.x.length; k++) for (const side of [-1, 1]) { const h = l.h[k] * DEG, s = side * (6.5 + r() * 9); if (r() < 0.4) plant(l.x[k] + Math.cos(h) * s, l.d[k] - Math.sin(h) * s, r() < 0.5 ? 'cypress' : 'pine', 0.85, 0.9); if (r() < 0.4) bed(l.x[k] + Math.cos(h) * side * 4, l.d[k] - Math.sin(h) * side * 4, SHRUBS[Math.floor(r() * 7)], 4, 1.4, 0.5); }
};
const PARK: Record<number, number> = { 0: 1, 9: -1 };

let made: Course | null = null;
/** The course, laid out the first time anybody goes there. */
export const headland = (): Course => (made ??= makeCourse({
  site: 1, holes: HOLES, box: [2780, 5120, -1100, 860], loops: [{ from: 0, to: 17, ease: 8 }], pathSide: 26, keepOff: 9, bank: 11, park: (h) => PARK[h] ?? 1, shore, wild, grow, house: null,
}));
