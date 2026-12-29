/**
 * Cobble Cove, the second course: a links on the cliffs of a cold, bright ocean. It follows a famous public links in California as
 * closely as a game can, under a name, a crest and hole names of its own.
 *
 * Surveyed, from OpenStreetMap (© OpenStreetMap contributors, Open Database Licence): the line of every hole, the greens, the
 * bunkers and the coast, and from the same place pars, stroke indexes and tee lengths. Designed here, because no survey was to hand:
 * the heights, the side slopes, the slopes of the greens, the flags, the width of the fairways and every tree.
 *
 * How a hole is written down is explained in `layout.ts`.
 */
import { LAND } from './headland-land';
import { LANES } from './headland-lanes';
import { COVE } from './houses';
import { FAIRWAYS, GREENS, SANDS } from './headland-shapes';
import { SEA, makeCourse, type Course, type HoleSpec, type Plan, type Tree } from './layout';
import { DEG, lerp, noise2, rng, smoothstep } from './math';
import type { Bush, Spot2 } from './range';
import { Cells } from './venue';

export const HOLES: HoleSpec[] = [
{ n: 1, par: 4, index: 6, length: 346, name: 'Morning Fog', note: 'A gentle bend to the right. Keep it short of the corner and wedge in.',
    start: [3105.7, 544.6], heading: 51, line: [[3105.7, 544.6], [3263.3, 672.4], [3406.3, 677.4]], bends: [],
    fairway: [84, 15], green: { rx: 13.6, rd: 7.9, rot: 1.54, pin: [6.5, 0.4] }, path: -1, pathAt: 26, tees: [308, 283],
    bunkers: [],
    water: [] },
  { n: 2, par: 5, index: 10, length: 465, name: 'Old Fence', note: 'Reachable in two, over a ditch and between two walls of sand.',
    start: [3324, 648.2], heading: 101, line: [[3324, 648.2], [3585.1, 595.8], [3780, 557.5]], bends: [],
    fairway: [118, 16], green: { rx: 11.9, rd: 9, rot: 1.76, pin: [-1.4, 4.0] }, path: 1, pathAt: 30, tees: [419, 327],
    bunkers: [],
    water: [{ kind: 'creek', pts: [[368, -46, 2.6], [372, -20, 2], [370, 4, 1.9], [376, 28, 2.1], [372, 46, 2.6]] }] },
  { n: 3, par: 4, index: 12, length: 363, name: 'The Corner', note: 'Turns hard left. The bold line over the trees leaves a short iron.',
    start: [3842.6, 518.9], heading: -112, line: [[3842.6, 518.9], [3619.1, 428.3], [3548.5, 329]], bends: [],
    fairway: [96, 16], green: { rx: 12.7, rd: 9, rot: -2.52, pin: [0.2, -4.7] }, path: 1, pathAt: 30, tees: [311, 261],
    bunkers: [],
    water: [] },
  { n: 4, par: 4, index: 16, length: 304, name: 'First Cliff', note: 'Short, with the ocean on the right for the first time. The green is tiny.',
    start: [3604, 319.4], heading: 114, line: [[3604, 319.4], [3631.6, 307.3], [3812.2, 224.1], [3877.1, 186.4]], bends: [],
    fairway: [80, 14], green: { rx: 8.9, rd: 8.4, rot: 2.10, pin: [2.4, 0.3] }, path: 1, pathAt: 26, tees: [270, 180],
    bunkers: [],
    water: [] },
  { n: 5, par: 3, index: 14, length: 173, name: 'Cypress Door', note: 'Through the trees to a green on the edge of the cliff.',
    start: [3905, 194.5], heading: 141, line: [[3905, 194.5], [4014.3, 60.5]], bends: [],
    fairway: null, green: { rx: 6.8, rd: 13.2, rot: 2.46, pin: [0.9, 5.0] }, path: 1, pathAt: 17, tees: [123, 101],
    bunkers: [],
    water: [] },
  { n: 6, par: 5, index: 2, length: 455, name: 'The Climb', note: 'The second shot goes blind, up a great wall of grass with the sea below.',
    start: [4135.7, 153.3], heading: -156, line: [[4135.7, 153.3], [4042, -60], [4031, -118], [3990, -205], [3950.8, -259.1]], bends: [],
    fairway: [104, 17], green: { rx: 10.2, rd: 12.1, rot: -2.71, pin: [0.1, -6.1] }, path: -1, pathAt: 18, tees: [425, 384],
    bunkers: [],
    water: [] },
  { n: 7, par: 3, index: 18, length: 90, name: 'Sea Step', note: 'A hundred yards, straight down to the ocean. The wind chooses the club.',
    start: [3917.3, -259.4], heading: 173, line: [[3917.3, -259.4], [3921.8, -349.5]], bends: [],
    fairway: null, green: { rx: 7.2, rd: 9.5, rot: 3.02, pin: [0.9, 4.0] }, path: -1, pathAt: 17, tees: [77, 64],
    bunkers: [],
    water: [] },
  { n: 8, par: 4, index: 4, length: 380, name: 'The Chasm', note: 'Lay up to the cliff edge, then play across the corner of the cove to a green ringed with sand.',
    start: [3944, -352.1], heading: 50, line: [[3944, -352.1], [4093, -225.2], [4135.9, -208.6], [4265.1, -159.2]], bends: [],
    fairway: [76, 18], green: { rx: 11.5, rd: 10, rot: 1.21, pin: [5.1, -3.1] }, path: -1, pathAt: 18, tees: [333, 319],
    bunkers: [],
    water: [] },
  { n: 9, par: 4, index: 8, length: 442, name: 'Long Shore', note: 'Everything falls to the beach on the right. The green sits on the edge.',
    start: [4268.2, -131.6], heading: 129, line: [[4268.2, -131.6], [4469.4, -292.9], [4572.2, -433.8], [4578, -441.6]], bends: [],
    fairway: [112, 17], green: { rx: 12.3, rd: 10.5, rot: 2.50, pin: [4.1, -4.6] }, path: -1, pathAt: 18, tees: [399, 320],
    bunkers: [],
    water: [] },
  { n: 10, par: 4, index: 3, length: 406, name: 'White Sand', note: 'Cliffs all down the right, and they lean on every shot.',
    start: [4568.4, -353.8], heading: 151, line: [[4568.4, -353.8], [4684.9, -563.6], [4718.4, -726.2]], bends: [],
    fairway: [104, 17], green: { rx: 9.8, rd: 12.1, rot: 2.94, pin: [3.0, -4.8] }, path: -1, pathAt: 18, tees: [373, 309],
    bunkers: [],
    water: [] },
  { n: 11, par: 4, index: 9, length: 338, name: 'Turn Inland', note: 'Uphill with your back to the sea. Stay below the hole.',
    start: [4755.3, -722.5], heading: 20, line: [[4755.3, -722.5], [4802, -592.5], [4834.2, -503.7], [4891.9, -415.5]], bends: [],
    fairway: [88, 16], green: { rx: 11.5, rd: 9, rot: 0.58, pin: [5.5, -0.9] }, path: 1, pathAt: 26, tees: [309, 272],
    bunkers: [],
    water: [] },
  { n: 12, par: 3, index: 17, length: 185, name: 'The Shelf', note: 'A wide, shallow green behind one deep bunker. Nothing holds.',
    start: [4933.1, -387.7], heading: -73, line: [[4933.1, -387.7], [4756, -334.5]], bends: [],
    fairway: null, green: { rx: 9.8, rd: 9, rot: -1.28, pin: [4.8, 3.0] }, path: 1, pathAt: 24, tees: [161, 115],
    bunkers: [],
    water: [] },
  { n: 13, par: 4, index: 7, length: 367, name: 'Sky Meadow', note: 'Up to a green that runs away to the left, faster than it looks.',
    start: [4722, -360.7], heading: -56, line: [[4722, -360.7], [4523.9, -227.5], [4419.8, -152.6]], bends: [],
    fairway: [92, 18], green: { rx: 9.8, rd: 12.1, rot: -0.95, pin: [-2.3, 5.7] }, path: 1, pathAt: 30, tees: [338, 270],
    bunkers: [],
    water: [] },
  { n: 14, par: 5, index: 1, length: 511, name: 'The Long Elbow', note: 'The hardest hole. Bends right for ever, then a shelf behind a deep bunker.',
    start: [4366.4, -148.6], heading: -44, line: [[4366.4, -148.6], [4187.8, 34.4], [4192.2, 289.6]], bends: [],
    fairway: [116, 16], green: { rx: 10.2, rd: 11.6, rot: 0.02, pin: [1.6, 4.5] }, path: 1, pathAt: 30, tees: [448, 408],
    bunkers: [],
    water: [] },
  { n: 15, par: 4, index: 13, length: 358, name: 'Tall Pines', note: 'Straight between the pines, over the dip.',
    start: [4223.2, 291.8], heading: -50, line: [[4223.2, 291.8], [4029.5, 453.8], [3945.9, 518.1]], bends: [],
    fairway: [90, 14.5], green: { rx: 9.8, rd: 10.5, rot: -0.91, pin: [-2.7, 6.1] }, path: 1, pathAt: 26, tees: [309, 226],
    bunkers: [],
    water: [] },
  { n: 16, par: 4, index: 11, length: 366, name: 'Barranca', note: 'Over the crest and down to a green tucked beyond a ravine.',
    start: [3962.2, 571.5], heading: -132, line: [[3962.2, 571.5], [3798.8, 426.1], [3687.1, 381.7], [3662.5, 370.6]], bends: [],
    fairway: [96, 16], green: { rx: 9.8, rd: 9.5, rot: -1.99, pin: [-3.1, -5.4] }, path: 1, pathAt: 18, tees: [336, 285],
    bunkers: [],
    water: [{ kind: 'creek', pts: [[310, -40, 3], [308, -16, 2.2], [299, 8, 2], [303, 30, 2.4], [308, 46, 3]] }] },
  { n: 17, par: 3, index: 15, length: 166, name: 'Two Islands', note: 'A green in two halves, pinched in the middle, with the ocean behind.',
    start: [3591.2, 293.7], heading: -152, line: [[3591.2, 293.7], [3514.5, 146.5]], bends: [],
    fairway: null, green: { rx: 11, rd: 19, rot: -2.66, pin: [-3.0, 15.5] }, path: 1, pathAt: 28, tees: [152, 130],
    bunkers: [],
    water: [] },
  { n: 18, par: 5, index: 5, length: 495, name: 'Seal Rocks', note: 'Over the corner of the bay, then left round the sea wall all the way home.',
    start: [3492.5, 112.8], heading: -41, line: [[3492.5, 112.8], [3420.6, 196.4], [3344.6, 284], [3177.4, 360.6], [3093.8, 346.2]], bends: [],
    fairway: [104, 16], green: { rx: 11.5, rd: 8.4, rot: -1.74, pin: [-6.7, -4.0] }, path: 1, pathAt: 18, tees: [463, 415],
    bunkers: [],
    water: [] },
];
/** How wooded each hole is, left and right: 0 is open to the sea, 1 a wall of trees. */
const WOODS: [number, number][] = [[1, 0.9], [0.8, 0.6], [1, 0.35], [0.5, 0], [0.9, 0.25], [0.15, 0], [0, 0], [0.2, 0], [0.3, 0], [0.35, 0], [0.7, 0.8], [0.6, 0.7], [0.35, 0.6], [0.6, 1], [1.1, 1], [0.8, 1], [0, 0.25], [0, 0.55]];
/** The waterline from the long beach in the south, round every cove, to the point in the west. */
const WATERLINE: [number, number][] = [
  [4768.5, -1098], [4763.6, -1068], [4755.7, -1032.1], [4740.6, -972.2], [4739.5, -957.2], [4726, -936.2], [4683.5, -856], [4651.9, -786.5], [4648.7, -774.5], [4639.8, -756.5], [4633.4, -732.6], [4624.4, -720.6], [4620.6, -709.3], [4611.6, -694.6],
  [4597.4, -660.7], [4578.7, -609.7], [4560.7, -573.8], [4543.7, -543.8], [4520.2, -507.9], [4509.8, -495.9], [4498.9, -472], [4488.8, -461.1], [4478.3, -445], [4473.8, -441.3], [4458.8, -437.1], [4454.2, -433], [4436.6, -403.1], [4432, -400.1],
  [4422.9, -398.4], [4419.9, -396.2], [4411.2, -382.1], [4399.2, -370.1], [4395.5, -361.1], [4392.9, -358.1], [4383, -373.1], [4371.9, -383.6], [4368.9, -384.8], [4363, -382.9], [4357.4, -379.1], [4355.7, -376.1], [4354.8, -373.1], [4357.1, -367.1],
  [4370.1, -358.1], [4383, -352.1], [4385.5, -349.1], [4385.6, -346.2], [4382.3, -325.2], [4370.9, -301.2], [4368.9, -292.6], [4365.9, -290.8], [4351, -288.2], [4344.3, -283.2], [4344.3, -280.3], [4348, -276], [4359.9, -271.3], [4354.9, -265.3],
  [4345, -261.5], [4327, -267], [4318, -266.9], [4312, -264.1], [4305, -256.3], [4294, -250], [4280.8, -238.3], [4277, -232.3], [4270.7, -211.4], [4265.1, -205.4], [4258.8, -202.4], [4240.1, -197.7], [4228.1, -199.9], [4222.1, -199.3],
  [4215.4, -196.4], [4204.2, -187.4], [4201.2, -186.6], [4177.2, -188.1], [4165.2, -190.4], [4147.2, -198.8], [4146.4, -202.4], [4147.2, -221.3], [4164.5, -244.3], [4167.7, -250.3], [4168.7, -256.3], [4166.2, -265.3], [4154.5, -277.3], [4183.2, -284.6],
  [4186.8, -289.2], [4183.2, -294.2], [4177.2, -295.9], [4138.3, -299.3], [4117.3, -296.3], [4099.3, -302.2], [4081.3, -315.9], [4075.3, -314.4], [4066.3, -307], [4057.9, -325.2], [4058.7, -343.2], [4057.1, -349.1], [4054.4, -352], [4048.4, -353.8],
  [4036.4, -350.5], [4027.4, -359.6], [4021.4, -359.1], [4009.4, -366.7], [4006.4, -367.3], [4000.4, -365.9], [3994.4, -358.8], [3991.4, -357.3], [3976.5, -365.4], [3958.5, -369.6], [3953, -373.1], [3944.6, -382.1], [3936.7, -397.1], [3925.5, -402.7],
  [3919.5, -403], [3916.5, -401.1], [3911.1, -391.1], [3898, -385.1], [3896, -379.1], [3894.2, -358.1], [3900.3, -337.2], [3900.4, -331.2], [3893.9, -316.2], [3891.3, -298.2], [3888.3, -289.2], [3887.6, -283.2], [3889.1, -271.3], [3883.6, -267.8],
  [3878.6, -262.3], [3876.5, -256.3], [3877, -247.3], [3880.6, -241.3], [3886.6, -237], [3922.5, -224.8], [3928.7, -220.3], [3932.5, -214.4], [3932.2, -211.4], [3922.8, -196.4], [3922, -190.4], [3925.9, -181.4], [3940.5, -165.8], [3949.5, -162.7],
  [3964.5, -165.2], [3982.5, -159.1], [3996.4, -157.4], [4000.9, -154.4], [4004.7, -124.5], [4002, -109.5], [4002, -100.5], [4009.2, -82.6], [4007.1, -61.6], [4009.5, -49.6], [4008.8, -37.6], [4010, -31.6], [4016.4, -16.7], [4010.4, -1.7],
  [4001.3, 10.3], [3970.2, 58.2], [3957.3, 70.2], [3949.1, 82.2], [3925.5, 106.2], [3892.6, 129.4], [3866.6, 142.1], [3847.6, 154], [3832.7, 159.6], [3808.7, 173.2], [3799.7, 176.4], [3784.7, 188.9], [3766.7, 196.3], [3748.8, 207],
  [3730.8, 213], [3715.8, 216], [3700.8, 215.5], [3688.8, 218.1], [3679.9, 218.1], [3664.9, 216.2], [3646.9, 205.8], [3616.9, 194.8], [3590, 191.7], [3586.7, 187], [3593, 169.1], [3592.9, 163.1], [3591.1, 160.1], [3587, 157.4],
  [3581, 156.8], [3572, 158.1], [3566, 157], [3563.4, 151.1], [3561.7, 133.1], [3559.5, 127.1], [3557, 124.4], [3545, 120.2], [3536.1, 113.1], [3521.1, 104.8], [3488.1, 99.3], [3482.1, 101.5], [3478.3, 106.2], [3475.4, 115.1],
  [3474.8, 127.1], [3473, 133.1], [3467.1, 137.4], [3455, 139.1], [3433.5, 172.1], [3421, 187], [3413.2, 192.1], [3401.2, 195.8], [3396.7, 199], [3386.2, 217.4], [3374, 223], [3353.3, 226.8], [3333.4, 238], [3319.3, 249.9],
  [3311.3, 259.5], [3296.4, 265.2], [3284.8, 276.9], [3275.4, 279.9], [3260.4, 281.2], [3251.4, 283.9], [3221.5, 300.9], [3191.6, 312.8], [3179.5, 315.1], [3113.6, 316.3], [3089.6, 311.9], [3077.7, 315], [3071.7, 315.2], [3053.7, 309.3],
  [3041.7, 297.1], [3029.7, 290.4], [3023.7, 282], [3005.8, 277.7], [2990.2, 270.9], [2981.8, 264], [2957.8, 238.1], [2957.3, 232], [2960.3, 223], [2960.5, 217], [2953.1, 193], [2969.8, 186.5], [2978.8, 178.4], [2998.4, 151.1],
  [3001.6, 145.1], [3001.2, 139.1], [2999.8, 137.1], [2993.8, 135.2], [2981.8, 138.8], [2975.8, 137.1], [2975.4, 133.1], [2980.1, 121.1], [2977.8, 112.1], [2951.8, 96.1], [2933.8, 93.5], [2929.2, 88.2], [2924.6, 73.2], [2927.4, 67.2],
  [2943.9, 49.2], [2951.8, 37.5], [2960.8, 31], [2968.7, 22.3], [2971.4, 13.3], [2970, -7.7], [2973.1, -16.7], [2973.6, -25.6], [2969.8, -32.8], [2963.8, -34.2], [2957.8, -33.9], [2950.9, -31.6], [2939.8, -19.1], [2933.8, -19.6],
  [2915.9, -37], [2910.2, -46.6], [2908.5, -52.6], [2914.9, -61.6], [2925.8, -82.6], [2926.8, -88.5], [2923.8, -94.5], [2912.8, -100.5], [2910.7, -106.5], [2910.3, -115.5], [2916.6, -133.5], [2926.4, -148.5], [2929.4, -160.4], [2937.9, -175.4],
  [2940.4, -184.4], [2939.3, -193.4], [2930.8, -211.4], [2926.8, -232.3], [2919.8, -247.3], [2926.4, -313.2], [2927.9, -316], [2951.8, -321.4], [2957.4, -325.2], [2956.4, -328.2], [2951.8, -331.9], [2929.8, -334.2], [2924.9, -336.7], [2924.7, -349.1],
  [2923.4, -352.1], [2913.6, -361.1], [2908, -376.1], [2891.9, -388.1], [2873.9, -393.4], [2858.9, -395.2], [2850, -399.9], [2838, -399.5], [2826, -401], [2820, -399.7],
];
/** Rocks off the shore, where the seals lie: x, d, half width, half depth. */
export const ROCKS: [number, number, number, number][] = [[3500, -191, 4.5, 4.4], [3525, -275, 8.9, 12.8], [3505, -211, 4.9, 5.5], [3585, -245, 7.6, 16.1], [4261, -334, 7.2, 7.8], [4385, -886, 5.4, 6.7], [3476, -173, 5.8, 5.5], [3485, -195, 6.3, 10], [4372, -877, 10.3, 16.6]];

const shore: Plan['shore'] = () => {
  const coast: Spot2[] = WATERLINE.map(([x, d]) => ({ x, d }));
  return { coast, cape: [...coast, { x: 1500, d: -400 }, { x: 1500, d: 2600 }, { x: 6600, d: 2600 }, { x: 6600, d: -1900 }, { x: 5000, d: -1900 }] };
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
    // Stands are of an age, tall old woods in one place and young ones in another, with a few giants over both.
    const old = Math.max(0, Math.min(1, 0.5 + noise2(x * 0.015 + 6, d * 0.015) * 0.85)), giant = size > 0.75 && r() < 0.07, crown = ((k === 'cypress' ? 3.2 + r() * 1.7 : k === 'pine' ? 2.5 + r() * 1.2 : 2.9 + r() * 1.2) + old * 0.9 + (giant ? 0.8 : 0)) * size, reach = crown * 0.5, sea = shoreAt(x, d);
    if (bays.some((b) => Math.abs(x - b.x) < 3 && Math.abs(d - b.d) < 3.5) || sea < 15) return false;
    if (greenSdf(x, d) < 4.5 + reach || teeSdf(x, d) < 4.5 + reach * 0.4 || bunkerSdf(x, d) < 2.2 || pathSdf(x, d) < 2.2 || (!out && fairwaySdf(x, d) < 3.2 + reach * 0.5)) return false;
    const w = poolAt(x, d); if ((w && w.sdf < 1.5) || groundHeight(x, -d) < SEA + 3) return false;
    if (taken.at(x, d).some((p) => (p.x - x) ** 2 + (p.z + d) ** 2 < ((crown + p.crown!) * 0.7 * close) ** 2)) return false;
    // Nearer the sea they are lower, wider and lean further.
    const bare = 1 - smoothstep(30, 150, sea), l = (k === 'pine' ? 0.5 : 0.8) + bare * (k === 'cypress' ? 2.2 : 1.1) + r() * 0.5;
    const t: Tree = { x, z: -d, y: groundHeight(x, -d), height: ((k === 'cypress' ? 5 + old * 4.5 + r() * 4 : k === 'pine' ? 8.5 + old * 10 + r() * 6 : 4.4 + old * 1.8 + r() * 2.6) + (giant ? 5 : 0)) * (0.25 + 0.75 * size) * (1 - 0.3 * bare), leanX: LEE[0] * l, leanZ: LEE[1] * l, spin: k === 'cypress' ? Math.atan2(-LEE[1], LEE[0]) + (r() - 0.5) * 0.7 : r() * 6.28, near: false, crown, r: 0.1 + crown * 0.034 + (k === 'pine' ? old * 0.07 : 0.03) + (giant ? 0.08 : 0), form: k === 'cypress' ? 0 : k === 'pine' ? 1 : 2 };
    TREES.push(t); taken.add(t, x, d, 9); return true;
  };
  const shrub = (x: number, d: number, kind: Bush['kind'], s: number, gap = 0) => {
    const sea = shoreAt(x, d); if (sea < (kind === 2 ? 5 : 8) || bays.some((b) => Math.hypot(b.x - x, b.d - d) < 2.2 + s) || greenSdf(x, d) < 4 || teeSdf(x, d) < 2.4 || bunkerSdf(x, d) < 1.4 || pathSdf(x, d) < 1.1 + s * 0.6 || fairwaySdf(x, d) < 3.2) return;
    const w = poolAt(x, d); if ((w && w.sdf < 0.8) || edgeOf(x, d) > 14 || groundHeight(x, -d) < SEA + 2.4) return;
    if (gap && bushCells.at(x, d).some((b) => (b.x - x) ** 2 + (b.z + d) ** 2 < (gap * (b.s + s)) ** 2)) return;
    const b: Bush = { x, z: -d, y: groundHeight(x, -d) - 0.03, s, h: s * [0.8, 1.25, 0.3, 0.78, 0.85, 1.1][kind] * (0.9 + r() * 0.25), kind, turn: r() * 6.28, tint: r() }; BUSHES.push(b); bushCells.add(b, x, d, s + 0.3);
  };
  const bed = (x: number, d: number, kind: Bush['kind'], n: number, wide: number, s: number) => { for (let i = 0; i < n; i++) { const a = i * 2.4 + r() * 0.6, o = wide * Math.sqrt((i + 0.3) / n); shrub(x + Math.cos(a) * o, d + Math.sin(a) * o, kind, s * (1.12 - 0.35 * (o / wide)) * (0.9 + r() * 0.25), 0.42); } };
  const SHRUBS: Bush['kind'][] = [0, 0, 1, 3, 3, 4, 5];

  for (const [i, a, s, k] of GUARDS) { const p = onHole(i, a, s); plant(p.x, p.d, k, 1.05, 1, i === 17); }
  HOLES.forEach((h, i) => {
    const L = h.length, half = h.fairway ? h.fairway[1] : 13;
    ([-1, 1] as const).forEach((side, q) => {
      const thick = WOODS[i][q];
      // Stands of one kind with gaps to see through, thicker the further from the sea.
      if (thick) for (let a = -18 + r() * 8; a < L + 14;) {
        const long = 16 + r() * 22, main: Kind = r() < 0.46 ? 'cypress' : r() < 0.72 ? 'pine' : 'oak', other: Kind = main === 'pine' ? 'cypress' : 'pine', edge = half + 7 + r() * 5;
        for (let k = 0, n = long * 0.3 * thick; k < n; k++) { const p = onHole(i, a + r() * long, side * (edge + Math.pow(r(), 0.8) * 16)); plant(p.x, p.d, r() < 0.8 ? main : other, 0.8 + r() * 0.4); }
        // Young ones come up in front, and scrub taller than a golfer behind.
        for (let k = 0; k < 1 + long / 12; k++) { const p = onHole(i, a + r() * long, side * (edge - 2 + r() * 7)); plant(p.x, p.d, main, 0.34 + r() * 0.26, 0.8); }
        for (let k = 0; k < long / 14; k++) { const p = onHole(i, a + r() * long, side * (edge + 8 + r() * 12)); bed(p.x, p.d, r() < 0.7 ? 0 : 1, 3, 1.9, 1.15 + r() * 0.6); }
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

/** The bunkers as mapped, without the corners that hang over a cliff and without patches of beach or sand too far from any hole to be in play. */
const bunkers = (): [number, number[]][] => SANDS.flatMap(([hole, line]): [number, number[]][] => {
  const keep: number[] = []; let mx = 0, md = 0; for (let k = 0; k < line.length; k += 2) if (LAND.steep(line[k], line[k + 1]) < 0.42 && LAND.height(line[k], line[k + 1]) > 5) { keep.push(line[k], line[k + 1]); mx += line[k]; md += line[k + 1]; }
  const n = keep.length / 2; if (n < 6 || n * 2 < line.length * 0.8) return []; mx /= n; md /= n;
  let off = Infinity; for (const h of HOLES) for (let k = 0; k < h.line!.length - 1; k++) { const [ax, ad] = h.line![k], [bx, bd] = h.line![k + 1], t = Math.min(1, Math.max(0, ((mx - ax) * (bx - ax) + (md - ad) * (bd - ad)) / ((bx - ax) ** 2 + (bd - ad) ** 2))); off = Math.min(off, Math.hypot(mx - lerp(ax, bx, t), md - lerp(ad, bd, t))); }
  return off > 44 ? [] : [[hole, keep]];
});

let made: Course | null = null;
/** The course, laid out the first time anybody goes there. */
export const headland = (): Course => (made ??= makeCourse({
  site: 1, holes: HOLES, box: [2780, 5120, -1100, 860], loops: [{ from: 0, to: 17, ease: 8 }], pathSide: 26, keepOff: 9, park: (h) => PARK[h] ?? 1, shore, land: LAND, lanes: LANES, shapes: { greens: GREENS, sands: bunkers(), fairways: FAIRWAYS }, grow, house: COVE,
}));
