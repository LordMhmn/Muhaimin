/**
 * Magnolia National, the third course: tall pines, straw, azaleas and quick greens on a hillside that falls thirty metres to a creek.
 * It follows a famous private club in Georgia as closely as a game can, under a name, a crest and hole names of its own.
 *
 * Surveyed: the ground (US Geological Survey 3DEP, by way of the open Terrain Tiles) and the outline of every green, bunker, fairway,
 * pond, stream and stand of trees (OpenStreetMap contributors, Open Database Licence). The blue tees are set back to the
 * lengths of the 2026 card. Designed here: the flags, the forward tees, the stroke indexes, which tree or shrub stands where, and
 * how far the slopes of the greens are eased so that a ball can stop on them.
 *
 * How a hole is written down is explained in `layout.ts`.
 */
import { PINES } from './houses';
import { makeCourse, type Course, type HoleSpec, type Plan, type Tree } from './layout';
import { LAND } from './magnolia-land';
import { LANES } from './magnolia-lanes';
import { FAIRWAYS, GREENS, SANDS } from './magnolia-shapes';
import { ALONE, WATERS, WOODS } from './magnolia-wild';
import { noise2, rng, smoothstep } from './math';
import type { Bush } from './range';
import { shape } from './shape';
import { Cells } from './venue';

export const HOLES: HoleSpec[] = [
  { n: 1, par: 4, index: 9, length: 407, name: 'Wisteria', note: 'Uphill over a deep bunker on the right. The green rolls off on every side.',
    start: [-3695.3, 374.5], heading: -58, line: [[-3695.3, 374.5], [-3901.9, 501.6], [-4028.5, 606.3]], bends: [],
    fairway: [103, 17], green: { rx: 13, rd: 11, rot: 0, pin: [9.5, 2.5] }, path: 1, tees: [334, 290], bunkers: [], water: [] },
  { n: 2, par: 5, index: 1, length: 535, name: 'Sweetshrub', note: 'Down the hill and round to the left. Two big bunkers guard a green you can reach in two.',
    start: [-4090.6, 655.8], heading: -169, line: [[-4090.6, 655.8], [-4121.8, 496.5], [-4133.9, 354.7], [-4027.9, 150.3]], bends: [],
    fairway: [94, 18], green: { rx: 13, rd: 11, rot: 0, pin: [-6.7, 7.2] }, path: 1, tees: [471, 410], bunkers: [], water: [] },
  { n: 3, par: 4, index: 13, length: 320, name: 'Buttonbush', note: 'Short, and never simple. The green is a shelf with a sharp bank in front.',
    start: [-4019.2, 88.0], heading: -50, line: [[-4019.2, 88.0], [-4175.5, 217.9], [-4259.6, 299.0]], bends: [],
    fairway: [70, 17], green: { rx: 13, rd: 11, rot: 0, pin: [-2.8, -6.6] }, path: 1, tees: [311, 270], bunkers: [], water: [] },
  { n: 4, par: 3, index: 15, length: 219, name: 'Foxglove', note: 'A long iron over two bunkers to a green that tilts hard toward you.',
    start: [-4222.7, 333.6], heading: -95, line: [[-4222.7, 333.6], [-4441.4, 315.4]], bends: [],
    fairway: null, green: { rx: 13, rd: 11, rot: 0, pin: [-1.2, 12.2] }, path: 1, tees: [155, 135], bunkers: [], water: [] },
  { n: 5, par: 4, index: 5, length: 453, name: 'Red Oak', note: 'A long climb round two deep bunkers on the left, to a green full of waves.',
    start: [-4493.4, 356.7], heading: -179, line: [[-4493.4, 356.7], [-4497.7, 162.1], [-4459.2, 40.5], [-4392.6, -71.7]], bends: [],
    fairway: [117, 16], green: { rx: 13, rd: 11, rot: 0, pin: [-8.4, -1.6] }, path: 1, tees: [366, 318], bunkers: [], water: [] },
  { n: 6, par: 3, index: 17, length: 165, name: 'Honeysuckle', note: 'From high on the hill down to a green in three steps.',
    start: [-4378.5, -13.0], heading: 14, line: [[-4378.5, -13.0], [-4338.2, 146.6]], bends: [],
    fairway: null, green: { rx: 13, rd: 11, rot: 0, pin: [1.7, -11.4] }, path: 1, tees: [151, 131], bunkers: [], water: [] },
  { n: 7, par: 4, index: 11, length: 411, name: 'Longleaf', note: 'A narrow lane of pines to a small green ringed with sand.',
    start: [-4392.0, 213.2], heading: 114, line: [[-4392.0, 213.2], [-4185.6, 121.6], [-4012.6, 54.1]], bends: [],
    fairway: [140, 13], green: { rx: 13, rd: 11, rot: 0, pin: [1.9, 6.8] }, path: 1, tees: [302, 263], bunkers: [], water: [] },
  { n: 8, par: 5, index: 3, length: 521, name: 'Trumpet Vine', note: 'Blind up the hill, then left between mounds. No sand at the green, and no help either.',
    start: [-3920.8, 19.0], heading: -14, line: [[-3920.8, 19.0], [-3980.9, 253.3], [-4013.3, 425.6], [-4048.1, 523.6]], bends: [],
    fairway: [112, 17], green: { rx: 13, rd: 11, rot: 0, pin: [9.6, -13.2] }, path: 1, tees: [439, 382], bunkers: [], water: [] },
  { n: 9, par: 4, index: 7, length: 421, name: 'Bluebell', note: 'Down, then up. Anything short of the flag rolls all the way back.',
    start: [-4077.9, 603.3], heading: 140, line: [[-4077.9, 603.3], [-3967.7, 471.2], [-3871.5, 369.9], [-3762.7, 365.2]], bends: [],
    fairway: [89, 18], green: { rx: 13, rd: 11, rot: 0, pin: [14.4, 6.8] }, path: 1, tees: [361, 314], bunkers: [], water: [] },
  { n: 10, par: 4, index: 6, length: 453, name: 'Gardenia', note: 'Tumbles thirty metres downhill, turning left. Ride the slope.',
    start: [-3679.4, 324.3], heading: -149, line: [[-3679.4, 324.3], [-3758.0, 192.5], [-3765.1, 50.7], [-3743.2, -105.0]], bends: [],
    fairway: [71, 18], green: { rx: 13, rd: 11, rot: 0, pin: [-3.3, 7.9] }, path: 1, tees: [411, 358], bunkers: [], water: [] },
  { n: 11, par: 4, index: 8, length: 475, name: 'Sweetgum', note: 'The start of the hard corner. Water waits left of the green, so miss it right.',
    start: [-3613.9, -50.2], heading: -148, line: [[-3613.9, -50.2], [-3754.9, -273.6], [-3904.3, -423.1]], bends: [],
    fairway: [140, 17], green: { rx: 13, rd: 11, rot: 0, pin: [-3.3, -15.1] }, path: 1, tees: [366, 318], bunkers: [], water: [] },
  { n: 12, par: 3, index: 16, length: 142, name: 'Water Lily', note: 'Barely a hundred and forty metres over the creek, in a wind nobody can read.',
    start: [-3926.8, -373.8], heading: -151, line: [[-3926.8, -373.8], [-3996.2, -497.3]], bends: [],
    fairway: null, green: { rx: 13, rd: 11, rot: 0, pin: [-9.5, 0.0] }, path: 1, tees: [133, 115], bunkers: [], water: [] },
  { n: 13, par: 5, index: 4, length: 498, name: 'Rhododendron', note: 'Sweeps left along the brook. Go for it over the water, or lay up and live.',
    start: [-4031.4, -599.2], heading: 6, line: [[-4031.4, -599.2], [-4011.3, -395.2], [-4074.1, -273.6], [-4218.3, -212.8]], bends: [],
    fairway: [112, 16], green: { rx: 13, rd: 11, rot: 0, pin: [-5.3, -2.7] }, path: 1, tees: [416, 362], bunkers: [], water: [] },
  { n: 14, par: 4, index: 12, length: 402, name: 'Mulberry', note: 'The only hole without sand. The green does all the defending.',
    start: [-4226.8, -161.7], heading: 98, line: [[-4226.8, -161.7], [-4023.5, -190.5], [-3827.3, -173.0]], bends: [],
    fairway: [85, 17], green: { rx: 13, rd: 11, rot: 0, pin: [4.9, 7.0] }, path: 1, tees: [347, 302], bunkers: [], water: [] },
  { n: 15, par: 5, index: 2, length: 503, name: 'Cardinal Flower', note: 'Drive over the crest, then decide: across the pond in two, or not.',
    start: [-3740.5, -155.9], heading: -71, line: [[-3740.5, -155.9], [-3952.5, -83.1], [-4222.0, -11.7]], bends: [],
    fairway: [99, 19], green: { rx: 13, rd: 11, rot: 0, pin: [3.7, 4.7] }, path: 1, tees: [434, 378], bunkers: [], water: [] },
  { n: 16, par: 3, index: 18, length: 155, name: 'Hydrangea', note: 'All water down the left. The slope on the right feeds the ball round to the flag.',
    start: [-4240.6, -77.8], heading: -24, line: [[-4240.6, -77.8], [-4305.1, 63.6]], bends: [],
    fairway: null, green: { rx: 13, rd: 11, rot: 0, pin: [-13.6, 4.3] }, path: 1, tees: [133, 126], bunkers: [], water: [] },
  { n: 17, par: 4, index: 14, length: 411, name: 'Loblolly', note: 'Uphill through the pines to a hump of a green.',
    start: [-4297.0, 95.4], heading: 108, line: [[-4297.0, 95.4], [-4094.4, 28.4], [-3903.6, -24.9]], bends: [],
    fairway: [103, 16], green: { rx: 13, rd: 11, rot: 0, pin: [5.0, 4.6] }, path: 1, tees: [338, 294], bunkers: [], water: [] },
  { n: 18, par: 4, index: 10, length: 425, name: 'Live Oak', note: 'Out of a chute of trees, up the hill, with two bunkers waiting at the corner.',
    start: [-3857.9, -78.4], heading: 4, line: [[-3857.9, -78.4], [-3845.1, 111.5], [-3837.0, 192.5], [-3749.8, 318.8]], bends: [],
    fairway: [103, 15], green: { rx: 13, rd: 11, rot: 0, pin: [-8.9, -7.7] }, path: 1, tees: [352, 306], bunkers: [], water: [] },
];

// ---------------------------------------------------------------- the woods
const stands = new Cells<ReturnType<typeof shape>>(48), lone = new Cells<{ x: number; d: number }>(12); let ready = false;
const open = () => { if (ready) return; ready = true; for (const [l, ...holes] of WOODS) { const s = shape(l, 2, holes); stands.add(s, s.x, s.d, Math.max(s.x1 - s.x0, s.d1 - s.d0) / 2 + 15); } for (let k = 0; k < ALONE.length; k += 2) lone.add({ x: ALONE[k], d: ALONE[k + 1] }, ALONE[k], ALONE[k + 1], 5); };
/** Metres outside the nearest stand of trees, negative under them. */
export function woodAt(x: number, d: number): number { open(); let m = 15; for (const s of stands.at(x, d)) if (x > s.x0 - 15 && x < s.x1 + 15 && d > s.d0 - 15 && d < s.d1 + 15) m = Math.min(m, s.sdf(x, d)); return m; }
/** How much of the ground is pine straw: under the woods, and in a ring round every tree on its own. */
const straw: Plan['floor'] = (x, d) => { let s = smoothstep(1.4, -1.2, woodAt(x, d) + noise2(x * 0.21, d * 0.21) * 1.6); for (const t of lone.at(x, d)) s = Math.max(s, smoothstep(3.6, 2.5, Math.hypot(t.x - x, t.d - d) + noise2(x * 0.5, d * 0.5) * 0.7)); return s; };

type Kind = 0 | 1 | 2 | 3;
/** Pine, dogwood, magnolia, oak: how wide the crown is, how high it starts, and how thick the trunk. */
const SIZE: Record<Kind, [number, number, number, number, number]> = { 0: [3.9, 1.7, 17, 9, 0.23], 1: [1.9, 0.7, 2.7, 0.9, 0.09], 2: [2.5, 0.9, 5, 2.2, 0.2], 3: [6.2, 1.6, 8.5, 2, 0.62] };
/** Where the flowers are thickest: [hole, along from, to, side, how far out, how deep]. */
const BANKS: [number, number, number, number, number, number][] = [
  [11, 128, 178, 1, 4, 30], [11, 128, 178, -1, 4, 30], [12, 180, 440, -1, 22, 18], [12, 440, 540, -1, 12, 24], [12, 440, 540, 1, 12, 24], [5, 20, 130, -1, 16, 16], [5, 20, 130, 1, 18, 16], [15, 90, 190, 1, 15, 20], [15, 100, 190, -1, 26, 12],
  [9, 330, 480, -1, 24, 16], [9, 430, 490, 1, 16, 18], [1, 430, 560, -1, 26, 16], [3, 170, 250, 1, 18, 16], [7, 380, 550, -1, 24, 16], [10, 380, 500, 1, 24, 18], [14, 420, 530, 1, 22, 18], [17, 30, 170, 1, 18, 12], [17, 30, 170, -1, 18, 12], [8, 330, 450, 1, 24, 14], [2, 230, 345, 1, 24, 14],
];

const grow: Plan['grow'] = ({ HOLES, POOLS, TREES, BUSHES, bushCells, onHole, groundHeight, greenSdf, teeSdf, bunkerSdf, pathSdf, fairwaySdf, poolAt, edgeOf }) => {
  open(); const r = rng(61934), taken = new Cells<Tree>(12), bays = [0, 9].flatMap((h) => Array.from({ length: 10 }, (_, i) => onHole(h, -20 + i * 3.2, 11 * PARK[h])));
  /** Pines come in stands of an age: here a wood of tall old ones, there one half grown, with a few giants standing over either and seedlings along the edges. */
  const age = (x: number, d: number) => Math.max(0, Math.min(1, 0.52 + noise2(x * 0.016 + 2, d * 0.016 + 11) * 0.85));
  const plant = (x: number, d: number, k: Kind, size = 1, close = 1): boolean => {
    const [w, wv, h, hv, t] = SIZE[k], young = k === 0 && size < 0.7, old = age(x, d), giant = k === 0 && !young && r() < 0.07, crown = k ? (w + r() * wv) * size : young ? 1.5 + r() * 1.1 : 3.1 + old * 1.5 + r() * 1.1 + (giant ? 0.7 : 0), reach = k === 2 ? crown * 0.9 : k === 1 ? crown * 0.8 : k === 3 ? 2.6 : 1.4;
    if (bays.some((b) => Math.abs(x - b.x) < 3 && Math.abs(d - b.d) < 3.5) || greenSdf(x, d) < 5 + reach || teeSdf(x, d) < 3.4 + reach || bunkerSdf(x, d) < 2 + reach * 0.6 || pathSdf(x, d) < 1.2 + reach || fairwaySdf(x, d) < 2.4 + reach) return false;
    const p = poolAt(x, d); if (p && p.sdf < 1.6) return false;
    if (taken.at(x, d).some((o) => (o.x - x) ** 2 + (o.z + d) ** 2 < (((k === 0 && o.form === 0 ? 0.6 : 0.8) * (crown + o.crown!)) * close) ** 2)) return false;
    const lean = k === 0 ? 1.1 : 0.4, o: Tree = { x, z: -d, y: groundHeight(x, -d), height: k ? (h + r() * hv) * (0.6 + 0.4 * size) : young ? 2.8 + r() * 5 : 11.5 + old * 13 + (r() - 0.5) * 7 + (giant ? 7 : 0), leanX: (r() - 0.5) * lean, leanZ: (r() - 0.5) * lean, spin: r() * 6.28, near: false, crown, r: t * (0.85 + r() * 0.3) * (k ? size : young ? 0.42 : 0.62 + old * 0.5 + (giant ? 0.3 : 0)), form: k };
    TREES.push(o); taken.add(o, x, d, 9); return true;
  };
  const shrub = (x: number, d: number, kind: Bush['kind'], s: number, gap = 0) => {
    if (bays.some((b) => Math.hypot(b.x - x, b.d - d) < 2.2 + s) || greenSdf(x, d) < 4 || teeSdf(x, d) < 2.6 || bunkerSdf(x, d) < 1.6 || pathSdf(x, d) < 1 + s * 0.6 || fairwaySdf(x, d) < 3 || edgeOf(x, d) > 14) return;
    const w = poolAt(x, d); if (w && w.sdf < 0.8) return; if (gap && bushCells.at(x, d).some((b) => (b.x - x) ** 2 + (b.z + d) ** 2 < (gap * (b.s + s)) ** 2)) return;
    const b: Bush = { x, z: -d, y: groundHeight(x, -d) - 0.03, s, h: s * [1, 1, 1, 1.15, 0.7, 0.45][kind] * (0.9 + r() * 0.3), kind, turn: r() * 6.28, tint: r() }; BUSHES.push(b); bushCells.add(b, x, d, s + 0.3);
  };
  const bed = (x: number, d: number, kind: Bush['kind'], n: number, wide: number, s: number) => { for (let i = 0; i < n; i++) { const a = i * 2.4 + r() * 0.6, o = wide * Math.sqrt((i + 0.3) / n); shrub(x + Math.cos(a) * o, d + Math.sin(a) * o, kind, s * (1.12 - 0.35 * (o / wide)) * (0.9 + r() * 0.25), 0.44); } };
  // The great oak by the first tee, and one behind the last green.
  const oak = (h: number, a: number, s: number, size: number) => { for (let k = 0; k < 60; k++) { const p = onHole(h, a - k * 0.35 * Math.cos(k * 2.4), s + k * 0.35 * Math.sin(k * 2.4)); if (plant(p.x, p.d, 3, size)) return; } };
  oak(0, -6, -20, 1.15); oak(17, HOLES[17].length + 28, 14, 1);
  // Banks of azaleas: whole drifts of one colour, the next drift another.
  for (const [h, from, to, side, out, deep] of BANKS) for (let a = from; a < to; a += 2.3) for (let o = 0; o < deep; o += 2.3) { const p = onHole(h, a + r() * 1.8, side * (out + o + r() * 1.8)); if (woodAt(p.x, p.d) > 7 && h !== 11) continue; const n = noise2(p.x * 0.055 + 3, p.d * 0.055) + noise2(p.x * 0.02, p.d * 0.02 + 7) * 0.5; if (noise2(p.x * 0.09 + 40, p.d * 0.09) < -0.32) continue; shrub(p.x, p.d, n > 0.14 ? 0 : n < -0.2 ? 1 : 2, 0.95 + r() * 0.75, 0.5); }
  // Dogwoods and magnolias along the front of the woods, pines behind.
  for (let k = 0; k < ALONE.length; k += 2) { const x = ALONE[k], d = ALONE[k + 1], q = r(); if (edgeOf(x, d) > 16) continue; plant(x, d, q < 0.76 ? 0 : q < 0.9 ? 2 : 1, 1.05, 0.7); }
  for (const [l, ...holes] of WOODS) { const s = shape(l, 2, holes); for (let x = s.x0; x < s.x1; x += 5.4) for (let d = s.d0; d < s.d1; d += 5.4) {
    const u = x + (r() - 0.5) * 4.6, v = d + (r() - 0.5) * 4.6, w = woodAt(u, v), e = edgeOf(u, v); if (w > -0.8 || e > 12) continue; const front = w > -7, q = r();
    // Glades: nothing, or only seedlings, where the light gets in.
    if (!front && noise2(u * 0.045 + 20, v * 0.045) < -0.4) { if (r() < 0.3) plant(u, v, 0, 0.5, 0.8); continue; }
    if (front && q > 0.86) plant(u, v, 0, 0.5, 0.8); else if (!front && q > 0.93) plant(u, v, 3, 0.5 + r() * 0.22); else if (front && q < 0.1) plant(u, v, 1, 0.9 + r() * 0.3, 0.8); else if (front && q < 0.135) plant(u, v, 2, 0.85 + r() * 0.3); else if (q < (front ? 0.8 : 0.52)) plant(u, v, 0, 0.88 + r() * 0.3, 0.9);
  } }
  // Under them: a few azaleas nearly everywhere, camellias, wiregrass in the straw.
  HOLES.forEach((h, i) => { const L = h.length, half = h.fairway ? 20 : 13; for (const side of [-1, 1]) for (let a = -16; a < L + 26; a += 3.4) { const o = half + r() * 34, p = onHole(i, a + r() * 6, side * o), w = woodAt(p.x, p.d), t = noise2(p.x * 0.05 + 9, p.d * 0.05); if (w > 0.5) continue; if (t > 0.12 && w > -9) bed(p.x, p.d, noise2(p.x * 0.03, p.d * 0.03) > 0 ? 0 : r() < 0.5 ? 1 : 2, 5, 2.4, 0.75 + r() * 0.3); else if (t < -0.2) bed(p.x, p.d, 3, 3, 1.6, 0.75 + r() * 0.3); else bed(p.x, p.d, 4, 4, 1.8, 0.35 + r() * 0.2); }
    for (const s of [-1, 1]) { const p = onHole(i, -7.5, s * 8.6); bed(p.x, p.d, 5, 4, 1.4, 0.6); } });
  // Reeds and low juniper by the streams, never on the mown banks.
  for (const w of POOLS) if (w.kind === 'creek') for (const q of w.pts) { const t = r() * 6.28, o = q.r + 1.6 + r() * 2; if (woodAt(q.x, q.d) < 6) bed(q.x + Math.cos(t) * o, q.d + Math.sin(t) * o, r() < 0.5 ? 4 : 5, 4, 1.8, 0.5); }
};
const PARK: Record<number, number> = { 0: 1, 9: -1 };

let made: Course | null = null;
/** The course, laid out the first time anybody goes there. */
export const magnolia = (): Course => (made ??= makeCourse({
  site: 2, boards: [1, 5, 8, 10, 12, 14, 15, 17], holes: HOLES, box: [-4570, -3064, -778, 874], loops: [{ from: 0, to: 17, ease: 8 }], walk: 58, park: (h) => PARK[h] ?? 1, shore: () => ({ coast: [], cape: [] }), land: LAND, lanes: LANES, shapes: { greens: GREENS, sands: SANDS, fairways: FAIRWAYS }, waters: WATERS, floor: straw, arch: 0.62, flag: '#f3c61c', grow, house: PINES,
}));
