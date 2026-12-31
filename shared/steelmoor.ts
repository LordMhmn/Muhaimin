/**
 * Steelmoor, the seventh course: bare rolling hills above a steel town in Pennsylvania, hardly a tree on them, and a railway in a deep cutting
 * between holes 1 and 2 and again between 8 and 9. More bunkers than anywhere, one of them with twelve ridges of long grass in it like the pews
 * of a church, ditches along the fairways and big fast greens that lean the way the hills do.
 * It follows a famous old championship course as closely as a game can, under a name, a crest and hole names of its own.
 *
 * Surveyed: the ground (US Geological Survey 3DEP, by way of the open Terrain Tiles) and the outline of every green, bunker, fairway and ditch
 * (OpenStreetMap contributors, Open Database Licence). Designed here: the railway's cutting (there is a motorway beside it in truth), the ridges
 * in the big bunker, the flags, the forward tees, the stroke indexes, and what grows where.
 *
 * How a hole is written down is explained in `layout.ts`.
 */
import { STEELMOOR } from './houses';
import { makeCourse, type Course, type HoleSpec, type Plan, type Tree } from './layout';
import { noise2, rng, smoothstep } from './math';
import type { Bush } from './range';
import { shape } from './shape';
import { LAND } from './steelmoor-land';
import { LANES } from './steelmoor-lanes';
import { FAIRWAYS, GREENS, SANDS } from './steelmoor-shapes';
import { ALONE, WATERS, WOODS } from './steelmoor-wild';
import { Cells } from './venue';

export const HOLES: HoleSpec[] = [
  { n: 1, par: 4, index: 3, length: 444, name: 'Ore Boat', note: 'No warming up here. Down the hill to a green that runs away from you: land it short and let it roll.',
    start: [-90.0, -6333.0], heading: 75, line: [[-90.0, -6333.0], [50.0, -6296.0], [200.0, -6262.0], [290.0, -6236.0], [340.0, -6222.0]], bends: [],
    fairway: [134, 12], green: { rx: 13, rd: 11, rot: 0, pin: [0.2, -1.4] }, path: 1, tees: [418, 392], bunkers: [], water: [] },
  { n: 2, par: 4, index: 15, length: 310, name: 'Footbridge', note: 'Over the railway and uphill. A short iron to a green tilted hard towards you: stay below the flag.',
    start: [483.0, -6195.0], heading: 59, line: [[483.0, -6195.0], [560.0, -6148.0], [640.0, -6112.0], [715.0, -6086.0], [754.0, -6050.0]], bends: [],
    fairway: [88, 12], green: { rx: 13, rd: 11, rot: 0, pin: [-0.3, -1.4] }, path: 1, tees: [284, 258], bunkers: [], water: [] },
  { n: 3, par: 4, index: 5, length: 397, name: 'Church Pews', note: 'Twelve ridges of long grass in one great bunker down the left. Nobody ever forgets their first visit.',
    start: [774.0, -6024.0], heading: -14, line: [[774.0, -6024.0], [740.0, -5890.0], [717.0, -5810.0], [699.0, -5740.0], [688.0, -5680.0], [674.0, -5640.0]], bends: [],
    fairway: [125, 12], green: { rx: 13, rd: 11, rot: 0, pin: [2.1, -5.8] }, path: 1, tees: [371, 345], bunkers: [], water: [] },
  { n: 4, par: 5, index: 9, length: 547, name: 'Other Side', note: 'The same pews, now on your left again. Three good ones, or two brave ones.',
    start: [625.0, -5552.0], heading: 173, line: [[625.0, -5552.0], [642.0, -5690.0], [660.0, -5770.0], [652.0, -5860.0], [628.0, -5960.0], [600.0, -6025.0], [558.0, -6070.0]], bends: [],
    fairway: [196, 12], green: { rx: 13, rd: 11, rot: 0, pin: [0.7, 5.5] }, path: 1, tees: [521, 495], bunkers: [], water: [] },
  { n: 5, par: 4, index: 17, length: 354, name: 'Coal Seam', note: 'Lay up with an iron. The second is blind enough to make you check the book.',
    start: [518.0, -6102.0], heading: 10, line: [[518.0, -6102.0], [545.0, -5950.0], [586.0, -5850.0], [603.0, -5760.0]], bends: [],
    fairway: [143, 12], green: { rx: 13, rd: 11, rot: 0, pin: [2.7, -0.0] }, path: 1, tees: [328, 302], bunkers: [], water: [] },
  { n: 6, par: 3, index: 13, length: 185, name: 'Slag Heap', note: 'Everything on this green leans to the left. Aim at the right edge.',
    start: [551.0, -5832.0], heading: 0, line: [[551.0, -5832.0], [550.0, -5647.0]], bends: [],
    fairway: null, green: { rx: 13, rd: 11, rot: 0, pin: [-0.7, -1.5] }, path: 1, tees: [173, 161], bunkers: [], water: [] },
  { n: 7, par: 4, index: 7, length: 436, name: 'Hot Metal', note: 'Down from a tee in the trees, then up over a brow to a green you cannot quite see.',
    start: [540.0, -5505.0], heading: -167, line: [[540.0, -5505.0], [518.0, -5600.0], [488.0, -5710.0], [470.0, -5800.0], [450.0, -5880.0], [438.0, -5929.0]], bends: [],
    fairway: [206, 12], green: { rx: 13, rd: 11, rot: 0, pin: [0.7, 0.3] }, path: 1, tees: [410, 384], bunkers: [], water: [] },
  { n: 8, par: 3, index: 11, length: 262, name: 'Long Three', note: 'The longest short hole you will ever play. A driver is nothing to be ashamed of.',
    start: [492.0, -5880.0], heading: -177, line: [[492.0, -5880.0], [480.0, -6142.0]], bends: [],
    fairway: null, green: { rx: 13, rd: 11, rot: 0, pin: [-3.6, 2.6] }, path: 1, tees: [250, 238], bunkers: [], water: [] },
  { n: 9, par: 4, index: 1, length: 425, name: 'Back Across', note: 'Over the ditch and uphill all the way to a green as big as a field, right under the clubhouse.',
    start: [354.0, -6158.0], heading: -107, line: [[354.0, -6158.0], [250.0, -6190.0], [100.0, -6214.0], [0.0, -6240.0], [-58.0, -6260.0]], bends: [],
    fairway: [99, 12], green: { rx: 13, rd: 11, rot: 0, pin: [9.0, 0.5] }, path: 1, tees: [399, 373], bunkers: [], water: [] },
  { n: 10, par: 4, index: 4, length: 421, name: 'Runaway', note: 'Straight downhill, and so is the green. Anything past the flag is gone.',
    start: [-108.0, -6207.0], heading: 74, line: [[-108.0, -6207.0], [0.0, -6176.0], [120.0, -6146.0], [230.0, -6106.0], [294.0, -6084.0]], bends: [],
    fairway: [105, 12], green: { rx: 13, rd: 11, rot: 0, pin: [-0.6, -2.3] }, path: 1, tees: [395, 369], bunkers: [], water: [] },
  { n: 11, par: 4, index: 14, length: 363, name: 'Black Ditch', note: 'Short and uphill. A ditch crosses where a long drive would like to land.',
    start: [320.0, -5996.0], heading: -109, line: [[320.0, -5996.0], [255.0, -6018.0], [140.0, -6070.0], [40.0, -6090.0], [-20.0, -6117.0]], bends: [],
    fairway: [169, 12], green: { rx: 13, rd: 11, rot: 0, pin: [1.4, 0.5] }, path: 1, tees: [337, 311], bunkers: [], water: [] },
  { n: 12, par: 5, index: 8, length: 577, name: 'Long Shift', note: 'Over six hundred yards, falling left to right all the way. Even the green runs away.',
    start: [-93.0, -6178.0], heading: 24, line: [[-93.0, -6178.0], [-36.0, -6052.0], [10.0, -6000.0], [70.0, -5925.0], [150.0, -5850.0], [200.0, -5790.0], [269.0, -5740.0]], bends: [],
    fairway: [173, 12], green: { rx: 13, rd: 11, rot: 0, pin: [-1.7, 0.3] }, path: 1, tees: [551, 525], bunkers: [], water: [] },
  { n: 13, par: 3, index: 18, length: 162, name: 'Whistle', note: 'The shortest, with sand all round and a green that slopes in from both sides.',
    start: [272.0, -5688.0], heading: -126, line: [[272.0, -5688.0], [141.0, -5784.0]], bends: [],
    fairway: null, green: { rx: 13, rd: 11, rot: 0, pin: [0.0, -3.3] }, path: 1, tees: [150, 138], bunkers: [], water: [] },
  { n: 14, par: 4, index: 16, length: 332, name: 'Foundry', note: 'Short enough to be greedy. Six bunkers think you will be.',
    start: [78.0, -5780.0], heading: -147, line: [[78.0, -5780.0], [20.0, -5870.0], [-30.0, -5960.0], [-60.0, -6025.0], [-81.0, -6071.0]], bends: [],
    fairway: [119, 12], green: { rx: 13, rd: 11, rot: 0, pin: [-0.7, 2.1] }, path: 1, tees: [306, 280], bunkers: [], water: [] },
  { n: 15, par: 4, index: 2, length: 454, name: 'Little Pews', note: 'The hardest fairway to hit, with small pews on the left and a hundred paces of sand beside the green.',
    start: [-106.0, -6094.0], heading: 3, line: [[-106.0, -6094.0], [-98.0, -5940.0], [-92.0, -5800.0], [-84.0, -5700.0], [-63.0, -5644.0]], bends: [],
    fairway: [146, 12], green: { rx: 13, rd: 11, rot: 0, pin: [2.6, -0.7] }, path: 1, tees: [428, 402], bunkers: [], water: [] },
  { n: 16, par: 3, index: 12, length: 209, name: 'Roundhouse', note: 'A long one to a green that throws the ball to the right. Come in from the left.',
    start: [-38.0, -5598.0], heading: -104, line: [[-38.0, -5598.0], [-241.0, -5647.0]], bends: [],
    fairway: null, green: { rx: 13, rd: 11, rot: 0, pin: [3.6, -2.8] }, path: 1, tees: [197, 185], bunkers: [], water: [] },
  { n: 17, par: 4, index: 10, length: 294, name: 'Big Mouth', note: 'You can reach it from the tee. The bunker in front is why most people do not.',
    start: [-382.0, -5597.0], heading: 139, line: [[-382.0, -5597.0], [-310.0, -5680.0], [-262.0, -5762.0], [-179.0, -5794.0]], bends: [],
    fairway: [127, 12], green: { rx: 13, rd: 11, rot: 0, pin: [0.1, 0.5] }, path: 1, tees: [268, 242], bunkers: [], water: [] },
  { n: 18, par: 4, index: 6, length: 453, name: 'Last Furnace', note: 'Long, uphill, and nothing about the green is flat. A par here wins things.',
    start: [-145.0, -5738.0], heading: -180, line: [[-145.0, -5738.0], [-146.0, -5900.0], [-148.0, -6050.0], [-140.0, -6130.0], [-136.0, -6190.0]], bends: [],
    fairway: [176, 12], green: { rx: 13, rd: 11, rot: 0, pin: [-0.3, 2.7] }, path: 1, tees: [427, 401], bunkers: [], water: [] },
];

// ---------------------------------------------------------------- the railway
/** The middle of the line through its cutting, from north to south: x and d. The tracks lie to either side of it. */
export const RAIL: readonly [number, number][] = [[368, -5300], [356, -5480], [350, -5700], [354, -5880], [378, -6030], [404, -6140], [424, -6220], [452, -6320], [500, -6480], [560, -6700]];
/** How wide the cutting is at the top, from its middle. */
export const CUTTING = 27;
/** Metres from the middle of the line. */
export function railAt(x: number, d: number): number {
  if (x < 250 || x > 620) return 99; let m = 1e9;
  for (let i = 0; i + 1 < RAIL.length; i++) { const [ax, ad] = RAIL[i], [bx, bd] = RAIL[i + 1], u = bx - ax, v = bd - ad, t = Math.max(0, Math.min(1, ((x - ax) * u + (d - ad) * v) / (u * u + v * v))); m = Math.min(m, Math.hypot(x - ax - u * t, d - ad - v * t)); }
  return m;
}

// ---------------------------------------------------------------- the woods beyond, and the long grass
const stands = new Cells<ReturnType<typeof shape>>(48); let ready = false;
const open = () => { if (ready) return; ready = true; for (const [l, ...holes] of WOODS) { const s = shape(l, 2, holes); stands.add(s, s.x, s.d, Math.max(s.x1 - s.x0, s.d1 - s.d0) / 2 + 15); } };
/** Metres outside the nearest wood, negative inside. */
export function woodsAt(x: number, d: number): number { open(); let m = 15; for (const s of stands.at(x, d)) if (x > s.x0 - 15 && x < s.x1 + 15 && d > s.d0 - 15 && d < s.d1 + 15) m = Math.min(m, s.sdf(x, d)); return m; }
/** The bunkers' outlines with every corner worn round: a point each metre, each drawn toward its neighbours a few times. */
const RIMS = SANDS.map(([hole, l]): [number, number[]] => {
  let p: [number, number][] = []; for (let k = 0; k < l.length; k += 2) { const n = (k + 2) % l.length, L = Math.hypot(l[n] - l[k], l[n + 1] - l[k + 1]), m = Math.max(1, Math.round(L)); for (let q = 0; q < m; q++) p.push([l[k] + ((l[n] - l[k]) * q) / m, l[k + 1] + ((l[n + 1] - l[k + 1]) * q) / m]); }
  for (let t = 0; t < 3; t++) p = p.map(([x, d], i) => { const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length]; return [x * 0.5 + (a[0] + b[0]) * 0.25, d * 0.5 + (a[1] + b[1]) * 0.25]; }); return [hole, p.flat()];
});
/** Where the grass is left to grow long and goes the colour of straw. */
export const fescue = (x: number, d: number): number => smoothstep(34, 62, Math.hypot(x - STEELMOOR.x, d + STEELMOOR.z)) * smoothstep(0.02, 0.2, noise2(x * 0.03 + 7, d * 0.03) + noise2(x * 0.11, d * 0.11) * 0.3);

/** The two footbridges over the railway: middle, compass bearing and half length. */
const CROSSINGS: [number, number, number, number][] = [[420.2, -6205, 76, 29], [406.4, -6150, 76, 29]];
/** Oak, maple and hawthorn: how wide, how tall and how thick, each with how much it varies. */
type Kind = 0 | 1 | 2;
const SIZE: Record<Kind, [number, number, number, number, number]> = { 0: [5.2, 1.8, 6.6, 2.4, 0.42], 1: [4, 1.4, 5.8, 2.2, 0.3], 2: [2.2, 0.7, 2.4, 0.7, 0.16] };
const PARK: Record<number, number> = { 0: 1, 9: 1 };
/** Tufts and shrubs are straw-coloured fescue, fescue still green, bluestem gone red, goldenrod, boxwood and purple aster: `kind` 0 to 5. */
const grow: Plan['grow'] = ({ HOLES, POOLS, TREES, BUSHES, bushCells, onHole, groundHeight, greenSdf, teeSdf, bunkerSdf, pathSdf, fairwaySdf, poolAt, edgeOf }) => {
  open(); const r = rng(1903), taken = new Cells<Tree>(16), bays = [0, 9].flatMap((h) => Array.from({ length: 10 }, (_, i) => onHole(h, -20 + i * 3.2, 11 * PARK[h]))), lines = HOLES.flatMap((_, h) => Array.from({ length: 26 }, (_, i) => onHole(h, -4 + i * 5, 0)));
  const plant = (x: number, d: number, k: Kind, size = 1, close = 1): boolean => {
    const [w, wv, h, hv, t] = SIZE[k], crown = (w + r() * wv) * size, reach = 1.6, rail = railAt(x, d);
    if (bays.some((b) => Math.abs(x - b.x) < 5 && Math.abs(d - b.d) < 6) || lines.some((b) => Math.hypot(b.x - x, b.d - d) < 12 + crown) || greenSdf(x, d) < 13.5 || teeSdf(x, d) < 6 + reach || bunkerSdf(x, d) < 5 + crown * 0.5 || pathSdf(x, d) < 1.6 + reach || fairwaySdf(x, d) < 11.5) return false;
    if (rail < 13 + crown) return false; const p = poolAt(x, d); if (p && p.sdf < 2) return false; if (STEELMOOR.inView(x, -d)) return false;
    if (taken.at(x, d).some((o) => (o.x - x) ** 2 + (o.z + d) ** 2 < (0.72 * (crown + o.crown!) * close) ** 2)) return false;
    const lean = 0.6, o: Tree = { x, z: -d, y: groundHeight(x, -d), height: (h + r() * hv) * (0.55 + 0.45 * size), leanX: (r() - 0.5) * lean, leanZ: (r() - 0.5) * lean, spin: r() * 6.28, near: false, crown, r: t * (0.85 + r() * 0.3) * (0.5 + size * 0.5), form: k };
    TREES.push(o); taken.add(o, x, d, 12); return true;
  };
  const shrub = (x: number, d: number, kind: Bush['kind'], s: number, gap = 0) => {
    if (bays.some((b) => Math.hypot(b.x - x, b.d - d) < 2.4 + s) || lines.some((b) => Math.hypot(b.x - x, b.d - d) < 6) || greenSdf(x, d) < 5 || teeSdf(x, d) < 2.6 || bunkerSdf(x, d) < 0.35 || pathSdf(x, d) < 0.9 + s * 0.6 || fairwaySdf(x, d) < 4.5 || edgeOf(x, d) > 60 || railAt(x, d) < 9) return;
    const w = poolAt(x, d); if (w && w.sdf < 0.5) return; if (gap && bushCells.at(x, d).some((b) => (b.x - x) ** 2 + (b.z + d) ** 2 < (gap * (b.s + s)) ** 2)) return;
    const b: Bush = { x, z: -d, y: groundHeight(x, -d) - 0.03, s, h: s * [1.35, 1.25, 1.5, 1.6, 0.85, 1.2][kind] * (0.85 + r() * 0.35), kind, turn: r() * 6.28, tint: r() }; BUSHES.push(b); bushCells.add(b, x, d, s + 0.3);
  };
  const bed = (x: number, d: number, kind: Bush['kind'], n: number, wide: number, s: number) => { for (let i = 0; i < n; i++) { const a = i * 2.4 + r() * 0.9, o = wide * Math.sqrt((i + 0.3) / n) * (0.8 + r() * 0.4); shrub(x + Math.cos(a) * o, d + Math.sin(a) * o, kind, s * (0.8 + r() * 0.45), 0.46); } };
  // The ridges between the pews, and the backs of the other bunkers, carry the longest grass.
  for (const [, l] of SANDS) { const big = l.length > 80 && Math.max(...l.filter((_, i) => i % 2)) - Math.min(...l.filter((_, i) => i % 2)) > 80; for (let k = 0; k < l.length; k += 2) { const n = (k + 2) % l.length, L = Math.hypot(l[n] - l[k], l[n + 1] - l[k + 1]); for (let q = 0; q < L; q += big ? 0.8 : 1.5) { if (!big && r() < 0.42) continue; const x = l[k] + ((l[n] - l[k]) * q) / L, d = l[k + 1] + ((l[n + 1] - l[k + 1]) * q) / L; for (let g = 0; g < 4; g++) { const a = r() * 6.28, o = big ? 0.9 : 1.2, u = x + Math.cos(a) * o, v = d + Math.sin(a) * o, b = bunkerSdf(u, v); if (b > 0.45 && b < 1.8) { shrub(u, v, r() < 0.82 ? 0 : 1, 0.34 + r() * 0.16, 0.42); break; } } } } }
  // Small pews: the rows of narrow bunkers have it between them too. Then the ditches.
  for (const w of POOLS) if (w.kind === 'creek') for (let k = 0; k + 1 < w.pts.length; k++) { const p = w.pts[k], q = w.pts[k + 1], L = Math.hypot(q.x - p.x, q.d - p.d); for (let a = 0; a < L; a += 1.5) for (const s of [-1, 1]) { const t = a / L, o = p.r + 0.9 + r() * 1.1, x = p.x + (q.x - p.x) * t + ((q.d - p.d) / L) * o * s, d = p.d + (q.d - p.d) * t - ((q.x - p.x) / L) * o * s; shrub(x, d, r() < 0.55 ? 1 : r() < 0.75 ? 0 : 3, 0.32 + r() * 0.18, 0.5); } }
  // Beside every hole the rough runs up into drifts of long grass, thick in some places and mown short in others.
  HOLES.forEach((h, i) => { const L = h.length, half = h.fairway ? 21 : 13; for (const side of [-1, 1]) for (let a = -12; a < L + 24; a += 0.85) {
    const o = half + 1 + r() ** 1.3 * 34, p = onHole(i, a + r() * 4, side * o), t = fescue(p.x, p.d), q = r(); if (t < 0.4 || q > 0.25 + t) continue; const k = noise2(p.x * 0.035 + 40, p.d * 0.035);
    bed(p.x, p.d, k > 0.56 ? 2 : k < -0.42 ? 1 : 0, 5 + Math.floor(r() * 3), 1.9, 0.5 + r() * 0.18); if (q > 0.97) bed(p.x + 2, p.d, 3, 3, 1.1, 0.4); else if (q > 0.945) bed(p.x, p.d + 2, 5, 3, 0.9, 0.3); }
    for (const s of [-1, 1]) { const p = onHole(i, -8, s * 9); bed(p.x, p.d, 0, 5, 1.6, 0.42); } });
  // The few trees: those the map knows, the banks of the railway, and a belt of oaks and maples right round the outside.
  for (let k = 0; k < ALONE.length; k += 2) plant(ALONE[k], ALONE[k + 1], r() < 0.6 ? 0 : 1, 0.8 + r() * 0.3);
  for (let i = 0; i + 1 < RAIL.length; i++) { const [ax, ad] = RAIL[i], [bx, bd] = RAIL[i + 1], L = Math.hypot(bx - ax, bd - ad); for (let a = 0; a < L; a += 2.4) for (const s of [-1, 1]) { const t = a / L, o = 11 + r() * 15, x = ax + (bx - ax) * t + ((bd - ad) / L) * o * s, d = ad + (bd - ad) * t - ((bx - ax) / L) * o * s, q = r(); if (q < 0.09 && o > 18) plant(x, d, 2, 0.75 + r() * 0.35); else bed(x, d, q < 0.5 ? 1 : q < 0.7 ? 2 : q < 0.86 ? 3 : 4, 3, 1.8, 0.5 + r() * 0.3); } }
  for (let x = -640; x < 1000; x += 8.5) for (let d = -6560; d < -5320; d += 8.5) { const u = x + (r() - 0.5) * 7, v = d + (r() - 0.5) * 7, e = edgeOf(u, v); if (e < 2 || e > 46 || railAt(u, v) < 34) continue; const t = noise2(u * 0.018 + 3, v * 0.018); if (woodsAt(u, v) < 0 ? r() < 0.75 : t > 0.02 && r() < 0.6) { const f = noise2(u * 0.05 + 60, v * 0.05); plant(u, v, f > -0.05 ? 0 : f > -0.4 ? 1 : 2, 0.8 + r() * 0.45, 0.9); if (r() < 0.5) bed(u + 4, v, r() < 0.5 ? 4 : 1, 3, 2, 0.6); } }
  // Nothing grows through the two footbridges or in the mouth of them.
  const inWay = (x: number, d: number, wide: number) => CROSSINGS.some(([a, b, hd, half]) => { const q = Math.PI / 180 * hd, u = (x - a) * Math.cos(q) - (d - b) * Math.sin(q), v = (x - a) * Math.sin(q) + (d - b) * Math.cos(q); return Math.abs(u) < 1.9 + wide && Math.abs(v) < half + 3 + wide; });
  for (let i = TREES.length; i--; ) if (inWay(TREES[i].x, -TREES[i].z, TREES[i].crown! * 1.15)) TREES.splice(i, 1);
  for (const b of BUSHES) if (inWay(b.x, -b.z, b.s) && groundHeight(b.x, -b.z) > 41) b.s = b.h = 0.01;
};

let made: Course | null = null;
/** The course, laid out the first time anybody goes there. */
export const steelmoor = (): Course => (made ??= makeCourse({
  site: 6, holes: HOLES, box: [-540, 900, -6460, -5420], loops: [{ from: 0, to: 17, ease: 8 }], walk: 56, thick: true, park: (h) => PARK[h] ?? 1, shore: () => ({ coast: [], cape: [] }), land: LAND, lanes: LANES, shapes: { greens: GREENS, sands: RIMS, fairways: FAIRWAYS }, waters: WATERS, dig: 1.45,
  floor: (x, d) => fescue(x, d), arch: 0.45, flag: '#c8102e', spans: [], crossings: CROSSINGS, shut: (x, d) => (CUTTING - railAt(x, d)) * 3, grow, house: STEELMOOR,
}));
