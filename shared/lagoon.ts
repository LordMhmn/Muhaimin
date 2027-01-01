/**
 * Heron Lagoon, the fifth course: flat Florida marsh turned into a stage. Lakes with timber walls, long wastes of sand, grass banks
 * for a crowd to stand on, and a short seventeenth to a green in the middle of the water.
 * It follows a famous tournament course as closely as a game can, under a name, a crest and hole names of its own.
 *
 * Surveyed: the ground (US Geological Survey 3DEP, by way of the open Terrain Tiles) and the outline of every green, bunker, fairway,
 * lake and stand of trees (OpenStreetMap contributors, Open Database Licence). Designed here: the flags, the forward tees, the stroke
 * indexes, which tree or shrub stands where, and how far the slopes of the greens are eased so that a ball can stop on them.
 *
 * How a hole is written down is explained in `layout.ts`.
 */
import { LAGOON } from './houses';
import { LAND } from './lagoon-land';
import { LANES } from './lagoon-lanes';
import { FAIRWAYS, GREENS, SANDS } from './lagoon-shapes';
import { WATERS, WOODS } from './lagoon-wild';
import { makeCourse, type Course, type HoleSpec, type Plan, type Tree } from './layout';
import { clamp, noise2, rng, smoothstep } from './math';
import type { Bush } from './range';
import { shape } from './shape';
import { Cells } from './venue';

export const HOLES: HoleSpec[] = [
  { n: 1, par: 4, index: 11, length: 388, name: 'First Light', note: 'A gentle start with sand and water all down the right. The green is narrow and long.',
    start: [-84.0, 6740.0], heading: 2, line: [[-84.0, 6740.0], [-78.0, 6955.0], [-50.0, 7060.0], [-40.0, 7123.0]], bends: [],
    fairway: [191, 12], green: { rx: 13, rd: 11, rot: 0, pin: [-0.5, 0.1] }, path: 1, tees: [362, 336], bunkers: [], water: [] },
  { n: 2, par: 5, index: 15, length: 486, name: 'Long Oaks', note: 'A draw off the tee brings the green into reach. Everything short of it runs away.',
    start: [-108.0, 7190.0], heading: -164, line: [[-108.0, 7190.0], [-161.0, 7009.0], [-152.0, 6864.0], [-175.0, 6745.0], [-187.0, 6717.0]], bends: [],
    fairway: [174, 12], green: { rx: 13, rd: 11, rot: 0, pin: [0.2, -0.1] }, path: 1, tees: [460, 434], bunkers: [], water: [] },
  { n: 3, par: 3, index: 17, length: 163, name: 'Step Up', note: 'A green in two halves. Be on the right one.',
    start: [-206.0, 6657.0], heading: -76, line: [[-206.0, 6657.0], [-364.0, 6696.0]], bends: [],
    fairway: null, green: { rx: 13, rd: 11, rot: 0, pin: [0.5, -1.2] }, path: 1, tees: [151, 139], bunkers: [], water: [] },
  { n: 4, par: 4, index: 9, length: 350, name: 'Ditch', note: 'Lay up with an iron, then carry the ditch that cuts across the front.',
    start: [-434.0, 6626.0], heading: 158, line: [[-434.0, 6626.0], [-366.0, 6461.0], [-343.0, 6357.0], [-335.0, 6292.0]], bends: [],
    fairway: [162, 12], green: { rx: 13, rd: 11, rot: 0, pin: [1.4, -0.6] }, path: 1, tees: [324, 298], bunkers: [], water: [] },
  { n: 5, par: 4, index: 3, length: 425, name: 'Palmetto', note: 'The longest four going out. Water left, a waste of sand right.',
    start: [-413.0, 6195.0], heading: 95, line: [[-413.0, 6195.0], [-237.0, 6181.0], [-133.0, 6161.0], [-82.0, 6119.0], [-14.0, 6083.0]], bends: [],
    fairway: [169, 12], green: { rx: 13, rd: 11, rot: 0, pin: [0.6, 0.1] }, path: 1, tees: [399, 373], bunkers: [], water: [] },
  { n: 6, par: 4, index: 13, length: 347, name: 'Overhang', note: 'Keep it under the oak that leans over the tee, then uphill to a green you half see.',
    start: [-51.0, 6005.0], heading: -125, line: [[-51.0, 6005.0], [-190.0, 5907.0], [-278.0, 5829.0], [-318.0, 5785.0]], bends: [],
    fairway: [160, 12], green: { rx: 13, rd: 11, rot: 0, pin: [1.2, 0.2] }, path: 1, tees: [321, 295], bunkers: [], water: [] },
  { n: 7, par: 4, index: 7, length: 407, name: 'Waste Not', note: 'Water the whole way on the left behind a long strip of sand.',
    start: [-280.0, 5708.0], heading: 59, line: [[-280.0, 5708.0], [-133.0, 5798.0], [-30.0, 5897.0], [53.0, 5935.0]], bends: [],
    fairway: [157, 12], green: { rx: 13, rd: 11, rot: 0, pin: [-0.5, 0.1] }, path: 1, tees: [381, [355, 3.5]], bunkers: [], water: [] },
  { n: 8, par: 3, index: 5, length: 207, name: 'Nine Bunkers', note: 'A wood for many. Short is no shame.',
    start: [42.0, 5840.0], heading: 78, line: [[42.0, 5840.0], [244.0, 5884.0]], bends: [],
    fairway: null, green: { rx: 13, rd: 11, rot: 0, pin: [-3.7, 0.5] }, path: 1, tees: [195, 183], bunkers: [], water: [] },
  { n: 9, par: 5, index: 1, length: 535, name: 'The Creek', note: 'Three shots for nearly everybody. The creek cuts the second in two.',
    start: [229.0, 5941.0], heading: -34, line: [[229.0, 5941.0], [136.0, 6078.0], [42.0, 6192.0], [27.0, 6285.0], [-9.0, 6368.0], [-33.0, 6396.0]], bends: [],
    fairway: [171, 12], green: { rx: 13, rd: 11, rot: 0, pin: [-1.7, 0.4] }, path: 1, tees: [[509, -7], [483, -8]], bunkers: [], water: [] },
  { n: 10, par: 4, index: 12, length: 390, name: 'Long Sand', note: 'A bunker nearly two hundred metres long runs down the left to the green.',
    start: [229.0, 6573.0], heading: 69, line: [[229.0, 6573.0], [317.0, 6606.0], [467.0, 6709.0], [519.0, 6810.0]], bends: [],
    fairway: [93, 12], green: { rx: 13, rd: 11, rot: 0, pin: [0.8, 4.1] }, path: 1, tees: [364, [338, 9]], bunkers: [], water: [] },
  { n: 11, par: 5, index: 14, length: 537, name: 'Two Roads', note: 'Over the water and go, or round by the left and wait.',
    start: [661.0, 6898.0], heading: -153, line: [[661.0, 6898.0], [550.0, 6678.0], [503.0, 6544.0], [529.0, 6440.0], [505.0, 6406.0]], bends: [],
    fairway: [232, 12], green: { rx: 13, rd: 11, rot: 0, pin: [0.5, 1.2] }, path: 1, tees: [511, 485], bunkers: [], water: [] },
  { n: 12, par: 4, index: 18, length: 316, name: 'Tempter', note: 'Short enough to try from the tee. Water waits left for those who do.',
    start: [612.0, 6398.0], heading: 11, line: [[612.0, 6398.0], [633.0, 6502.0], [669.0, 6575.0], [684.0, 6647.0], [666.0, 6699.0]], bends: [],
    fairway: [158, 12], green: { rx: 13, rd: 11, rot: 0, pin: [1.3, -0.8] }, path: 1, tees: [290, 264], bunkers: [], water: [] },
  { n: 13, par: 3, index: 16, length: 162, name: 'Half Moon', note: 'Water left, and a ridge that feeds the ball to one side or the other.',
    start: [760.0, 6854.0], heading: 177, line: [[760.0, 6854.0], [769.0, 6692.0]], bends: [],
    fairway: null, green: { rx: 13, rd: 11, rot: 0, pin: [1.3, 0.1] }, path: 1, tees: [150, [138, 8]], bunkers: [], water: [] },
  { n: 14, par: 4, index: 4, length: 436, name: 'Cypress', note: 'Water left off the tee, then mounds and long grass right.',
    start: [814.0, 6663.0], heading: -146, line: [[814.0, 6663.0], [757.0, 6580.0], [721.0, 6492.0], [664.0, 6368.0], [643.0, 6266.0]], bends: [],
    fairway: [191, 12], green: { rx: 13, rd: 11, rot: 0, pin: [0.7, -0.6] }, path: 1, tees: [410, 384], bunkers: [], water: [] },
  { n: 15, par: 4, index: 6, length: 418, name: 'Narrow Gate', note: 'Out through a chute of trees, turning right to a shallow green behind sand.',
    start: [643.0, 6174.0], heading: -56, line: [[643.0, 6174.0], [560.0, 6230.0], [446.0, 6326.0], [394.0, 6390.0], [376.0, 6474.0]], bends: [],
    fairway: [201, 12], green: { rx: 13, rd: 11, rot: 0, pin: [-0.8, 0.5] }, path: 1, tees: [392, 378], bunkers: [], water: [] },
  { n: 16, par: 5, index: 10, length: 470, name: 'Dare', note: 'Reachable in two, with the lagoon hard against the right of the green.',
    start: [255.0, 6513.0], heading: 165, line: [[255.0, 6513.0], [301.0, 6337.0], [374.0, 6228.0], [436.0, 6171.0], [464.0, 6104.0]], bends: [],
    fairway: [165, 12], green: { rx: 13, rd: 11, rot: 0, pin: [-0.6, 2.4] }, path: 1, tees: [444, [418, 9]], bunkers: [], water: [] },
  { n: 17, par: 3, index: 8, length: 124, name: 'The Island', note: 'A wedge, a green and nothing but water. Take enough club, then breathe.',
    start: [398.0, 6012.0], heading: -23, line: [[398.0, 6012.0], [350.0, 6126.0]], bends: [],
    fairway: null, green: { rx: 13, rd: 11, rot: 0, pin: [-1.3, 0.6] }, path: 1, tees: [[112, -5.5], [101, -7.5]], bunkers: [], water: [] },
  { n: 18, par: 4, index: 2, length: 424, name: 'Lagoon Home', note: 'Water from tee to green on the left. The further right you bail out, the harder the second.',
    start: [260.0, 6119.0], heading: -12, line: [[260.0, 6119.0], [224.0, 6285.0], [167.0, 6388.0], [53.0, 6463.0]], bends: [],
    fairway: [135, 12], green: { rx: 13, rd: 11, rot: 0, pin: [-3.9, 0.8] }, path: 1, tees: [[398, 3], [372, 1.5]], bunkers: [], water: [] },
];

/** The lakes as they are, but for the shore by the forward tees of the seventeenth, which keeps clear of them. */
const LAKES = WATERS.map(([kind, hole, l]): (typeof WATERS)[number] => [kind, hole, kind === 'creek' ? l : l.map((v, i) => { const k = i - (i % 2), x = l[k], d = l[k + 1]; for (const [tx, td] of [[388, 6020], [382, 6030]]) { const q = Math.hypot(x - tx, d - td); if (q < 9 && q > 0.01) return i % 2 ? td + ((d - td) * 9) / q : tx + ((x - tx) * 9) / q; } return v; })]);

/** Where the water is held by a wall of upright timbers instead of a bank of grass: from, to, and how far either side. */
const TIMBER: [number, number, number, number, number][] = [
  [-352, 6330, -330, 6290, 34], [-60, 5895, 40, 5930, 34], [545, 6470, 505, 6400, 34], [775, 6780, 772, 6690, 34], [420, 6190, 470, 6100, 40], [350, 6126, 350, 6126, 46], [330, 6130, 298, 6136, 14], [250, 6130, 214, 6290, 62], [214, 6290, 140, 6410, 62], [140, 6410, 50, 6462, 40], [745, 6540, 700, 6400, 44], [402, 6010, 368, 6082, 24], [262, 6112, 240, 6180, 26],
  /* All the way round the lake of the seventeenth. */ [400, 6112, 400, 6112, 106],
];
/** 1 where the water has a timber wall, 0 where it has a bank. */
export const walled = (x: number, d: number): number => {
  let m = 0; for (const [ax, ad, bx, bd, r] of TIMBER) { const u = bx - ax, v = bd - ad, t = clamp(((x - ax) * u + (d - ad) * v) / (u * u + v * v || 1), 0, 1); m = Math.max(m, smoothstep(r, r - 5, Math.hypot(x - ax - u * t, d - ad - v * t))); } return m;
};

// ---------------------------------------------------------------- the woods
const stands = new Cells<ReturnType<typeof shape>>(48); let ready = false;
const open = () => { if (ready) return; ready = true; for (const [l, ...holes] of WOODS) { const s = shape(l, 2, holes); stands.add(s, s.x, s.d, Math.max(s.x1 - s.x0, s.d1 - s.d0) / 2 + 15); } };
/** Metres outside the nearest wood, negative inside. */
export function hammockAt(x: number, d: number): number { open(); let m = 15; for (const s of stands.at(x, d)) if (x > s.x0 - 15 && x < s.x1 + 15 && d > s.d0 - 15 && d < s.d1 + 15) m = Math.min(m, s.sdf(x, d)); return m; }
/** Leaf litter and pine straw under the trees. */
const litter: Plan['floor'] = (x, d) => smoothstep(1.4, -1.6, hammockAt(x, d) + noise2(x * 0.19, d * 0.19) * 1.8);

/** Slash pine, cabbage palm, live oak and pond cypress: how wide, how tall and how thick, each with how much it varies. */
type Kind = 0 | 1 | 2 | 3;
const SIZE: Record<Kind, [number, number, number, number, number]> = { 0: [2.7, 1.3, 14, 8, 0.2], 1: [1.75, 0.35, 5.5, 5.5, 0.2], 2: [5.6, 2.2, 5.6, 2, 0.46], 3: [2.0, 0.7, 9, 5, 0.3] };
const PARK: Record<number, number> = { 0: 1, 9: 1 };
/** Shrubs are saw palmetto, wax myrtle, pink muhly grass, cordgrass, pickerel weed and red firebush: `kind` 0 to 5. */
const grow: Plan['grow'] = ({ HOLES, POOLS, TREES, BUSHES, bushCells, onHole, groundHeight, greenSdf, teeSdf, bunkerSdf, pathSdf, fairwaySdf, poolAt, edgeOf }) => {
  open(); const r = rng(28117), taken = new Cells<Tree>(12), bays = [0, 9].flatMap((h) => Array.from({ length: 10 }, (_, i) => onHole(h, -20 + i * 3.2, 11 * PARK[h]))), lines = HOLES.flatMap((_, h) => Array.from({ length: 26 }, (_, i) => onHole(h, -4 + i * 5, 0)));
  const plant = (x: number, d: number, k: Kind, size = 1, close = 1): boolean => {
    const [w, wv, h, hv, t] = SIZE[k], crown = (w + r() * wv) * size, reach = k === 2 ? 2.6 : k === 1 ? 1.1 : 1.3;
    if (bays.some((b) => Math.abs(x - b.x) < 3 && Math.abs(d - b.d) < 3.5) || lines.some((b) => Math.hypot(b.x - x, b.d - d) < 9 + crown) || greenSdf(x, d) < 6 + crown * 0.6 || teeSdf(x, d) < 3.4 + reach || bunkerSdf(x, d) < 1.6 + reach * 0.5 || pathSdf(x, d) < 1.2 + reach || fairwaySdf(x, d) < 2.6 + reach) return false;
    const p = poolAt(x, d); if (p && p.sdf < 1.5) return false; if (LAGOON.inView(x, -d)) return false;
    if (taken.at(x, d).some((o) => (o.x - x) ** 2 + (o.z + d) ** 2 < ((k === 1 && o.form === 1 ? 0.62 : 0.74) * (crown + o.crown!) * close) ** 2)) return false;
    const lean = k === 1 ? 1.5 : k === 2 ? 0.3 : 0.7, o: Tree = { x, z: -d, y: groundHeight(x, -d), height: (h + r() * hv) * (0.55 + 0.45 * size), leanX: (r() - 0.5) * lean, leanZ: (r() - 0.5) * lean, spin: r() * 6.28, near: false, crown, r: t * (0.85 + r() * 0.3) * (0.5 + size * 0.5), form: k };
    TREES.push(o); taken.add(o, x, d, 9); return true;
  };
  const shrub = (x: number, d: number, kind: Bush['kind'], s: number, gap = 0) => {
    const wet = kind === 4; if (bays.some((b) => Math.hypot(b.x - x, b.d - d) < 2.2 + s) || lines.some((b) => Math.hypot(b.x - x, b.d - d) < 7) || greenSdf(x, d) < 4 || teeSdf(x, d) < 2.6 || bunkerSdf(x, d) < (kind === 3 ? 0.3 : 1.4) || pathSdf(x, d) < 1 + s * 0.6 || fairwaySdf(x, d) < 2.4 || edgeOf(x, d) > 14) return;
    const w = poolAt(x, d); if (w && (wet ? w.sdf < -1.1 || walled(x, d) > 0.02 : w.sdf < 0.8)) return; if (wet && !w) return; if (gap && bushCells.at(x, d).some((b) => (b.x - x) ** 2 + (b.z + d) ** 2 < (gap * (b.s + s)) ** 2)) return;
    const b: Bush = { x, z: -d, y: groundHeight(x, -d) - 0.03, s, h: s * [0.9, 1.25, 0.95, 0.95, 1.25, 0.95][kind] * (0.9 + r() * 0.3), kind, turn: r() * 6.28, tint: r() }; BUSHES.push(b); bushCells.add(b, x, d, s + 0.3);
  };
  const bed = (x: number, d: number, kind: Bush['kind'], n: number, wide: number, s: number) => { for (let i = 0; i < n; i++) { const a = i * 2.4 + r() * 0.6, o = wide * Math.sqrt((i + 0.3) / n); shrub(x + Math.cos(a) * o, d + Math.sin(a) * o, kind, s * (1.12 - 0.35 * (o / wide)) * (0.9 + r() * 0.25), 0.44); } };
  // The oak that leans over the sixth tee, two that frame the last fairway, and palms in rows by the seventeenth.
  const near = (h: number, a: number, s: number, k: Kind, size: number) => { for (let q = 0; q < 70; q++) { const p = onHole(h, a - q * 0.3 * Math.cos(q * 2.4), s + q * 0.3 * Math.sin(q * 2.4)); if (plant(p.x, p.d, k, size)) return; } };
  near(5, 26, -15, 2, 1.25); near(5, 34, 16, 2, 1.1); near(17, 230, 34, 2, 1.15); near(17, 300, 32, 2, 1.1); near(0, 40, 30, 2, 1.1); near(8, 505, 26, 2, 1.1);
  for (let k = 0; k < 7; k++) { near(16, -16 - (k % 2) * 3, -21 + k * 7, 1, 0.8 + (k % 3) * 0.12); near(16, 124 + 60 + (k % 2) * 4, -30 + k * 10, 1, 0.9); }
  for (const [l, ...holes] of WOODS) { const s = shape(l, 2, holes); for (let x = s.x0; x < s.x1; x += 5) for (let d = s.d0; d < s.d1; d += 5) {
    const u = x + (r() - 0.5) * 4.4, v = d + (r() - 0.5) * 4.4, w = hammockAt(u, v), e = edgeOf(u, v); if (w > -0.6 || e > 12) continue; const front = w > -8, q = r(), water = poolAt(u, v), damp = water ? water.sdf < 14 : false, oaks = noise2(u * 0.02 + 5, v * 0.02) > 0.18;
    if (!front && noise2(u * 0.05 + 20, v * 0.05) < -0.45) continue;
    if (damp && q < 0.45) plant(u, v, 3, 0.85 + r() * 0.35, 0.9); else if (oaks && q < 0.3) plant(u, v, 2, 0.7 + r() * 0.35, 0.8); else if (q < (front ? 0.62 : 0.42)) plant(u, v, 0, 0.85 + r() * 0.35, 0.9); else if (q < (front ? 0.94 : 0.7)) plant(u, v, 1, 0.75 + r() * 0.4, 0.85);
  } }
  // Along the holes: clumps of cabbage palm, a pine or two, beds of pink grass and palmetto, cordgrass where it is left to itself.
  HOLES.forEach((h, i) => { const L = h.length, half = h.fairway ? 21 : 13; for (const side of [-1, 1]) for (let a = -16; a < L + 28; a += 3.4) { const o = half + r() * 33, p = onHole(i, a + r() * 6, side * o), w = hammockAt(p.x, p.d), t = noise2(p.x * 0.045 + 9, p.d * 0.045), q = r();
    if (w > 1 && t > 0.3 && q < 0.4) { for (let k = 0; k < 3; k++) plant(p.x + (r() - 0.5) * 7, p.d + (r() - 0.5) * 7, 1, 0.7 + r() * 0.45, 0.7); bed(p.x, p.d, 0, 4, 2.4, 0.75); continue; }
    if (w > 1 && t < -0.34 && q < 0.13) { plant(p.x, p.d, q < 0.06 ? 2 : 0, 0.9); continue; }
    if (w < 0.5) { if (w > -10) bed(p.x, p.d, r() < 0.72 ? 0 : 1, 4, 2.4, 0.85 + r() * 0.35); continue; }
    if (t > 0.08 && q < 0.28) bed(p.x, p.d, 2, 7, 2.6, 0.55 + r() * 0.2); else if (t < -0.1 && q < 0.5) bed(p.x, p.d, 3, 6, 2.4, 0.6 + r() * 0.22); else if (q > 0.95) bed(p.x, p.d, 5, 4, 1.4, 0.6); }
    // A belt of trees between one hole and the next, thinner by the last three, where the crowd stands on open banks.
    if (i < 15) for (const side of [-1, 1]) for (let a = -10; a < L + 30; a += 5.2) for (let k = 0; k < 2; k++) { const o = 31 + r() * 24, p = onHole(i, a + r() * 5, side * o), t = noise2(p.x * 0.028 + 31, p.d * 0.028), q = r(); if (hammockAt(p.x, p.d) < 2 || t < -0.16) continue; plant(p.x, p.d, q < 0.42 ? 0 : q < 0.76 ? 1 : 2, 0.75 + r() * 0.35, 0.9); }
    for (const s of [-1, 1]) { const p = onHole(i, -7.5, s * 8.6); bed(p.x, p.d, i % 2 ? 2 : 5, 4, 1.4, 0.55); } });
  // Reeds and pickerel weed stand in the shallows where there is a bank, cordgrass hangs over the waste sand.
  for (const w of POOLS) if (w.shape) { const l = w.shape.line; for (let k = 0; k < l.length; k += 2) { const x = l[k], d = l[k + 1]; if (edgeOf(x, d) > 10 || noise2(x * 0.06, d * 0.06) < 0.02) continue; bed(x, d, r() < 0.7 ? 4 : 3, 3, 1.3, 0.55 + r() * 0.2); } }
  for (const [, l] of SANDS) if (l.length > 40) for (let k = 0; k < l.length; k += 2) if (noise2(l[k] * 0.1, l[k + 1] * 0.1) > 0.12) bed(l[k], l[k + 1], 3, 3, 1.5, 0.5 + r() * 0.15);
};

let made: Course | null = null;
/** The course, laid out the first time anybody goes there. */
export const lagoon = (): Course => (made ??= makeCourse({
  site: 4, holes: HOLES, box: [-560, 940, 5580, 7320], loops: [{ from: 0, to: 17, ease: 8 }], walk: 56, park: (h) => PARK[h] ?? 1, shore: () => ({ coast: [], cape: [] }), land: LAND, lanes: LANES, shapes: { greens: GREENS, sands: SANDS, fairways: FAIRWAYS }, waters: LAKES, walls: walled, dig: 0.62, floor: litter, arch: 0.5, flag: '#1f5fa8', spans: [], grow, house: LAGOON,
}));
