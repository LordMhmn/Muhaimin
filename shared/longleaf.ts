/**
 * Longleaf Sands, the sixth course: tall open pines on the sandhills of Carolina. No long grass anywhere: beside the fairways there is only
 * sand, pine straw and wiregrass, and every green is a bowl turned upside down, which sheds whatever is not hit well enough.
 * It follows a famous old resort course as closely as a game can, under a name, a crest and hole names of its own.
 *
 * Surveyed: the ground (US Geological Survey 3DEP, by way of the open Terrain Tiles) and the outline of every green, bunker, fairway,
 * pond and stand of trees (OpenStreetMap contributors, Open Database Licence). Designed here: the flags, the forward tees, the stroke
 * indexes, which tree or tuft stands where, and how far the slopes of the greens are eased so that a ball can stop on them.
 *
 * How a hole is written down is explained in `layout.ts`.
 */
import { LONGLEAF } from './houses';
import { LAND } from './longleaf-land';
import { LANES } from './longleaf-lanes';
import { FAIRWAYS, GREENS, SANDS } from './longleaf-shapes';
import { WATERS, WOODS } from './longleaf-wild';
import { makeCourse, type Course, type HoleSpec, type Plan, type Tree } from './layout';
import { noise2, rng, smoothstep } from './math';
import type { Bush } from './range';
import { shape } from './shape';
import { Cells } from './venue';

export const HOLES: HoleSpec[] = [
  { n: 1, par: 4, index: 9, length: 371, name: 'Pine Straw', note: 'A kind start. The green is not: anything not quite good enough rolls off its edges.',
    start: [3958.0, 5903.0], heading: 27, line: [[3958.0, 5903.0], [4044.0, 6075.0], [4108.0, 6145.0], [4167.0, 6205.0]], bends: [],
    fairway: [30, 14], green: { rx: 13, rd: 11, rot: 0, pin: [-0.4, 0.5] }, path: 1, tees: [345, 319], bunkers: [], water: [] },
  { n: 2, par: 4, index: 3, length: 463, name: 'Upturned Bowl', note: 'Long, with a green that slides away to the right. Aim for its middle and be content.',
    start: [4118.0, 6190.0], heading: 41, line: [[4118.0, 6190.0], [4250.0, 6340.0], [4307.0, 6453.0], [4367.0, 6522.0], [4407.0, 6542.0]], bends: [],
    fairway: [175, 15], green: { rx: 13, rd: 11, rot: 0, pin: [-0.2, 0.7] }, path: 1, tees: [437, 411], bunkers: [], water: [] },
  { n: 3, par: 4, index: 13, length: 356, name: 'Little Persimmon', note: 'Leave the driver in the bag. Short of the green is the place to be.',
    start: [4388.0, 6588.0], heading: 70, line: [[4388.0, 6588.0], [4506.0, 6632.0], [4605.0, 6661.0], [4690.0, 6672.0], [4728.0, 6655.0]], bends: [],
    fairway: [30, 12], green: { rx: 13, rd: 11, rot: 0, pin: [-0.6, 0.5] }, path: 1, tees: [330, 304], bunkers: [], water: [] },
  { n: 4, par: 5, index: 15, length: 495, name: 'Sandhill Down', note: 'Downhill and wide. Two good ones may reach.',
    start: [4712.0, 6612.0], heading: 74, line: [[4712.0, 6612.0], [4784.0, 6632.0], [4924.0, 6656.0], [5033.0, 6701.0], [5112.0, 6756.0], [5166.0, 6791.0]], bends: [],
    fairway: [50, 13], green: { rx: 13, rd: 11, rot: 0, pin: [0.6, -0.6] }, path: 1, tees: [469, 443], bunkers: [], water: [] },
  { n: 5, par: 5, index: 1, length: 528, name: 'Turpentine Road', note: 'Back the other way, uphill, along the old road. The left side falls into sand.',
    start: [5254.0, 6855.0], heading: -101, line: [[5254.0, 6855.0], [5152.0, 6836.0], [5023.0, 6816.0], [4924.0, 6771.0], [4829.0, 6736.0], [4800.0, 6696.0], [4780.0, 6668.0]], bends: [],
    fairway: [78, 14], green: { rx: 13, rd: 11, rot: 0, pin: [-0.3, -0.2] }, path: 1, tees: [502, 476], bunkers: [], water: [] },
  { n: 6, par: 3, index: 11, length: 212, name: 'Carry the Sand', note: 'A long iron to a green that throws off the weak ones.',
    start: [4738.0, 6594.0], heading: -96, line: [[4738.0, 6594.0], [4527.0, 6572.0]], bends: [],
    fairway: null, green: { rx: 13, rd: 11, rot: 0, pin: [0.5, 0.6] }, path: 1, tees: [200, 188], bunkers: [], water: [] },
  { n: 7, par: 4, index: 7, length: 380, name: 'Elbow', note: 'Turns hard to the right round a nest of bunkers. How much do you dare?',
    start: [4497.0, 6537.0], heading: 178, line: [[4497.0, 6537.0], [4501.0, 6423.0], [4471.0, 6353.0], [4427.0, 6299.0], [4367.0, 6279.0], [4311.0, 6270.0]], bends: [],
    fairway: [30, 15], green: { rx: 13, rd: 11, rot: 0, pin: [0.0, 1.2] }, path: 1, tees: [354, 328], bunkers: [], water: [] },
  { n: 8, par: 4, index: 5, length: 463, name: 'Wiregrass', note: 'Long and straight. Miss it on the right.',
    start: [4243.0, 6275.0], heading: 118, line: [[4243.0, 6275.0], [4387.0, 6199.0], [4466.0, 6105.0], [4546.0, 6045.0], [4605.0, 5995.0]], bends: [],
    fairway: [30, 12], green: { rx: 13, rd: 11, rot: 0, pin: [0.1, 0.7] }, path: 1, tees: [437, 411], bunkers: [], water: [] },
  { n: 9, par: 3, index: 17, length: 178, name: 'Short Leaf', note: 'The shortest. Its green has a step in the middle.',
    start: [4640.0, 5955.0], heading: 9, line: [[4640.0, 5955.0], [4669.0, 6131.0]], bends: [],
    fairway: null, green: { rx: 13, rd: 11, rot: 0, pin: [0.7, -1.3] }, path: 1, tees: [166, 154], bunkers: [], water: [] },
  { n: 10, par: 5, index: 10, length: 567, name: 'Long Walk South', note: 'The longest of all: three shots, and all of them have to be straight.',
    start: [4706.0, 6152.0], heading: -176, line: [[4706.0, 6152.0], [4695.0, 5995.0], [4695.0, 5876.0], [4690.0, 5777.0], [4695.0, 5687.0], [4715.0, 5618.0], [4726.0, 5591.0]], bends: [],
    fairway: [30, 14], green: { rx: 13, rd: 11, rot: 0, pin: [0.7, 0.5] }, path: 1, tees: [541, 515], bunkers: [], water: [] },
  { n: 11, par: 4, index: 8, length: 431, name: 'Tar Kiln', note: 'Sand and wiregrass down both sides, all the way.',
    start: [4745.0, 5530.0], heading: -127, line: [[4745.0, 5530.0], [4586.0, 5409.0], [4496.0, 5359.0], [4427.0, 5334.0], [4372.0, 5328.0]], bends: [],
    fairway: [163, 14], green: { rx: 13, rd: 11, rot: 0, pin: [1.3, -0.1] }, path: 1, tees: [405, 379], bunkers: [], water: [] },
  { n: 12, par: 4, index: 4, length: 435, name: 'Broomstraw', note: 'Drive down the left to see the flag.',
    start: [4283.0, 5262.0], heading: 38, line: [[4283.0, 5262.0], [4420.0, 5440.0], [4584.0, 5572.0]], bends: [],
    fairway: [30, 12], green: { rx: 13, rd: 11, rot: 0, pin: [1.1, -0.4] }, path: 1, tees: [409, 383], bunkers: [], water: [] },
  { n: 13, par: 4, index: 14, length: 342, name: 'False Front', note: 'Short, uphill, and the front of the green sends back whatever lands there.',
    start: [4568.0, 5622.0], heading: -94, line: [[4568.0, 5622.0], [4452.0, 5613.0], [4347.0, 5637.0], [4287.0, 5677.0], [4241.0, 5673.0]], bends: [],
    fairway: [115, 12], green: { rx: 13, rd: 11, rot: 0, pin: [-0.4, -0.1] }, path: 1, tees: [316, 290], bunkers: [], water: [] },
  { n: 14, par: 4, index: 6, length: 433, name: 'Fiddler', note: 'Downhill to a green that is long and thin. The best second shot out here.',
    start: [4188.0, 5707.0], heading: 92, line: [[4188.0, 5707.0], [4367.0, 5702.0], [4466.0, 5662.0], [4546.0, 5652.0], [4612.0, 5643.0]], bends: [],
    fairway: [153, 17], green: { rx: 13, rd: 11, rot: 0, pin: [0.8, -0.3] }, path: 1, tees: [407, 381], bunkers: [], water: [] },
  { n: 15, par: 3, index: 16, length: 175, name: 'Crown', note: 'Hit the middle or play the next from below.',
    start: [4616.0, 5690.0], heading: -39, line: [[4616.0, 5690.0], [4506.0, 5826.0]], bends: [],
    fairway: null, green: { rx: 13, rd: 11, rot: 0, pin: [-0.2, 0.4] }, path: 1, tees: [163, 151], bunkers: [], water: [] },
  { n: 16, par: 5, index: 12, length: 487, name: 'Quarry Pond', note: 'The only water of the round, and hardly in the way. Go for it.',
    start: [4471.0, 5740.0], heading: -2, line: [[4471.0, 5740.0], [4466.0, 5876.0], [4451.0, 5966.0], [4387.0, 6055.0], [4347.0, 6135.0], [4309.0, 6182.0]], bends: [],
    fairway: [30, 12], green: { rx: 13, rd: 11, rot: 0, pin: [0.2, -0.4] }, path: 1, tees: [461, 435], bunkers: [], water: [] },
  { n: 17, par: 3, index: 18, length: 193, name: 'Last Pine', note: 'Sand at both ends and one tall pine to aim at.',
    start: [4247.0, 6222.0], heading: 157, line: [[4247.0, 6222.0], [4323.0, 6045.0]], bends: [],
    fairway: null, green: { rx: 13, rd: 11, rot: 0, pin: [0.5, -0.6] }, path: 1, tees: [181, 169], bunkers: [], water: [] },
  { n: 18, par: 4, index: 2, length: 414, name: 'Porch Light', note: 'Uphill home, past the big bunker on the right, to a green under the porch.',
    start: [4372.0, 6010.0], heading: -112, line: [[4372.0, 6010.0], [4228.0, 5951.0], [4128.0, 5916.0], [4059.0, 5876.0], [3987.0, 5864.0]], bends: [],
    fairway: [145, 12], green: { rx: 13, rd: 11, rot: 0, pin: [1.2, 0.6] }, path: 1, tees: [388, 362], bunkers: [], water: [] },
];

// ---------------------------------------------------------------- the pines
const stands = new Cells<ReturnType<typeof shape>>(48); let ready = false;
const open = () => { if (ready) return; ready = true; for (const [l, ...holes] of WOODS) { const s = shape(l, 2, holes); stands.add(s, s.x, s.d, Math.max(s.x1 - s.x0, s.d1 - s.d0) / 2 + 15); } };
/** Metres outside the nearest wood, negative inside. */
export function pinesAt(x: number, d: number): number { open(); let m = 15; for (const s of stands.at(x, d)) if (x > s.x0 - 15 && x < s.x1 + 15 && d > s.d0 - 15 && d < s.d1 + 15) m = Math.min(m, s.sdf(x, d)); return m; }
/** Pine straw lies thick under the trees and thins out into bare sand. */
const straw: Plan['floor'] = (x, d) => smoothstep(3, -3, pinesAt(x, d) + noise2(x * 0.13, d * 0.13) * 5);

/** Longleaf pine, turkey oak and young longleaf: how wide, how tall and how thick, each with how much it varies. */
type Kind = 0 | 1 | 2;
const SIZE: Record<Kind, [number, number, number, number, number]> = { 0: [2.9, 1.3, 17, 8, 0.23], 1: [2.3, 0.9, 3.4, 2, 0.13], 2: [0.85, 0.4, 2.2, 3.4, 0.07] };
const PARK: Record<number, number> = { 0: 1, 9: 1 };
/** Tufts and shrubs are wiregrass, broomsedge, gallberry, wiregrass gone to seed, longleaf seedlings and blazing star: `kind` 0 to 5. */
const grow: Plan['grow'] = ({ HOLES, POOLS, TREES, BUSHES, bushCells, onHole, groundHeight, greenSdf, teeSdf, bunkerSdf, pathSdf, fairwaySdf, poolAt, edgeOf }) => {
  open(); const r = rng(1907), taken = new Cells<Tree>(12), bays = [0, 9].flatMap((h) => Array.from({ length: 10 }, (_, i) => onHole(h, -20 + i * 3.2, 11 * PARK[h]))), lines = HOLES.flatMap((_, h) => Array.from({ length: 26 }, (_, i) => onHole(h, -4 + i * 5, 0)));
  const plant = (x: number, d: number, k: Kind, size = 1, close = 1): boolean => {
    const [w, wv, h, hv, t] = SIZE[k], crown = (w + r() * wv) * size, reach = k === 1 ? 1.6 : 1.2;
    if (bays.some((b) => Math.abs(x - b.x) < 3 && Math.abs(d - b.d) < 3.5) || lines.some((b) => Math.hypot(b.x - x, b.d - d) < 9 + crown) || greenSdf(x, d) < 8 + crown * 0.5 || teeSdf(x, d) < 3.4 + reach || bunkerSdf(x, d) < 1.6 + reach * 0.5 || pathSdf(x, d) < 1.2 + reach || fairwaySdf(x, d) < 4 + reach) return false;
    const p = poolAt(x, d); if (p && p.sdf < 2) return false; if (LONGLEAF.inView(x, -d)) return false;
    if (taken.at(x, d).some((o) => (o.x - x) ** 2 + (o.z + d) ** 2 < (0.78 * (crown + o.crown!) * close) ** 2)) return false;
    const lean = k === 0 ? 0.8 : 0.4, o: Tree = { x, z: -d, y: groundHeight(x, -d), height: (h + r() * hv) * (0.55 + 0.45 * size), leanX: (r() - 0.5) * lean, leanZ: (r() - 0.5) * lean, spin: r() * 6.28, near: false, crown, r: t * (0.85 + r() * 0.3) * (0.5 + size * 0.5), form: k };
    TREES.push(o); taken.add(o, x, d, 9); return true;
  };
  const shrub = (x: number, d: number, kind: Bush['kind'], s: number, gap = 0) => {
    if (bays.some((b) => Math.hypot(b.x - x, b.d - d) < 2.2 + s) || lines.some((b) => Math.hypot(b.x - x, b.d - d) < 5) || greenSdf(x, d) < 5 || teeSdf(x, d) < 2.4 || bunkerSdf(x, d) < 0.5 || pathSdf(x, d) < 0.8 + s * 0.6 || fairwaySdf(x, d) < 1.7 || edgeOf(x, d) > 14) return;
    const w = poolAt(x, d); if (w && w.sdf < 0.8) return; if (gap && bushCells.at(x, d).some((b) => (b.x - x) ** 2 + (b.z + d) ** 2 < (gap * (b.s + s)) ** 2)) return;
    const b: Bush = { x, z: -d, y: groundHeight(x, -d) - 0.03, s, h: s * [0.92, 1.5, 0.95, 1.35, 1.1, 1.5][kind] * (0.85 + r() * 0.35), kind, turn: r() * 6.28, tint: r() }; BUSHES.push(b); bushCells.add(b, x, d, s + 0.3);
  };
  const bed = (x: number, d: number, kind: Bush['kind'], n: number, wide: number, s: number) => { for (let i = 0; i < n; i++) { const a = i * 2.4 + r() * 0.9, o = wide * Math.sqrt((i + 0.3) / n) * (0.8 + r() * 0.4); shrub(x + Math.cos(a) * o, d + Math.sin(a) * o, kind, s * (0.8 + r() * 0.45), 0.5); } };
  // The woods: tall pines well apart, a few oaks and young trees beneath them, sky between the trunks.
  for (const [l, ...holes] of WOODS) { const s = shape(l, 2, holes); for (let x = s.x0; x < s.x1; x += 5.6) for (let d = s.d0; d < s.d1; d += 5.6) {
    const u = x + (r() - 0.5) * 5, v = d + (r() - 0.5) * 5, w = pinesAt(u, v), e = edgeOf(u, v); if (w > -0.6 || e > 12) continue; const front = w > -9, q = r(), oaks = noise2(u * 0.03 + 5, v * 0.03) > 0.22;
    if (!front && noise2(u * 0.05 + 20, v * 0.05) < -0.3) continue;
    if (q < (front ? 0.66 : 0.5)) plant(u, v, 0, 0.8 + r() * 0.42, 0.95); else if (oaks && q < 0.86) plant(u, v, 1, 0.75 + r() * 0.5); else if (q > 0.93) plant(u, v, 2, 0.8 + r() * 0.6);
    if (front && r() < 0.4) bed(u + 2, v, r() < 0.3 ? 2 : 0, 3, 1.8, 0.5);
  } }
  // Beside every hole the sand is dotted with wiregrass, thick in some places and bare in others, with single pines standing out in it.
  HOLES.forEach((h, i) => { const L = h.length, half = h.fairway ? 15 : 9; for (const side of [-1, 1]) for (let a = 4; a < L + 26; a += 1.7) { let from = half; const at = a + r() * 4; for (; from < 40; from += 2) { const e = onHole(i, at, side * from); if (fairwaySdf(e.x, e.d) > 1.6) break; } const o = from + r() * r() * 32, p = onHole(i, at, side * o), t = noise2(p.x * 0.05 + 9, p.d * 0.05), q = r();
    if (t > -0.22 && q < 0.72) { const k = noise2(p.x * 0.03 + 40, p.d * 0.03); bed(p.x, p.d, k > 0.3 ? 3 : k < -0.36 ? 1 : 0, 3 + Math.floor(r() * 3), 2.2, k > 0.3 || k < -0.36 ? 0.42 : 0.4 + r() * 0.14); }
    else if (q > 0.965) bed(p.x, p.d, 5, 4, 1.3, 0.34); else if (q > 0.93) shrub(p.x, p.d, 4, 0.45 + r() * 0.2, 0.7); else if (q > 0.9 && pinesAt(p.x, p.d) < 6) bed(p.x, p.d, 2, 3, 1.4, 0.65); }
    for (const side of [-1, 1]) for (let a = 20; a < L + 24; a += 15) { const p = onHole(i, a + r() * 12, side * (24 + r() * 14)), t = noise2(p.x * 0.02 + 61, p.d * 0.02); if (t > -0.05) plant(p.x, p.d, r() < 0.8 ? 0 : 2, 0.85 + r() * 0.35); else if (r() < 0.12) plant(p.x, p.d, 1, 0.9); }
    for (const s of [-1, 1]) { const p = onHole(i, -7.5, s * 8.6); bed(p.x, p.d, i % 2 ? 0 : 5, 4, 1.4, 0.4); } });
  // Tufts hang over the ragged rims of the bunkers.
  for (const [, l] of SANDS) for (let k = 0; k < l.length; k += 2) { const n = (k + 2) % l.length, L = Math.hypot(l[n] - l[k], l[n + 1] - l[k + 1]); for (let q = 0; q < L; q += 1.5) { if (r() < 0.5) continue; const x = l[k] + ((l[n] - l[k]) * q) / L, d = l[k + 1] + ((l[n + 1] - l[k + 1]) * q) / L; for (let g = 0; g < 3; g++) { const a = r() * 6.28, u = x + Math.cos(a) * 1.1, v = d + Math.sin(a) * 1.1, b = bunkerSdf(u, v); if (b > 0.5 && b < 1.7) { shrub(u, v, r() < 0.8 ? 0 : 3, 0.3 + r() * 0.16, 0.45); break; } } } }
  for (const w of POOLS) if (w.shape) { const l = w.shape.line; for (let k = 0; k < l.length; k += 2) bed(l[k], l[k + 1], 1, 3, 2.2, 0.5); }
};

let made: Course | null = null;
/** The course, laid out the first time anybody goes there. */
export const longleaf = (): Course => (made ??= makeCourse({
  site: 5, holes: HOLES, box: [3730, 5400, 5130, 7020], loops: [{ from: 0, to: 17, ease: 8 }], walk: 50, park: (h) => PARK[h] ?? 1, shore: () => ({ coast: [], cape: [] }), land: LAND, lanes: LANES, shapes: { greens: GREENS, sands: SANDS, fairways: FAIRWAYS }, waters: WATERS, dig: 0.8, floor: straw, arch: 0.5, flag: '#b4232a', spans: [], grow, house: LONGLEAF,
}));
