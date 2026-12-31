/**
 * Auldhaven, the fourth course: the oldest kind of golf there is. Flat links between a grey town and a tidal estuary, out along one side and
 * home along the other, seven greens shared by two holes each, whins in flower and a hundred small deep bunkers walled with turf.
 * It follows the most famous links in Scotland as closely as a game can, under a name, a crest and hole names of its own.
 *
 * Mapped: every green, bunker, fairway, thicket, the burn and the shore (OpenStreetMap contributors, Open Database Licence). The public
 * height survey of this coast is coarse, so its hollows and ridges are put back by hand. Designed here: the forward tees, the stroke
 * indexes, what grows where, and the small shapes of the ground.
 *
 * How a hole is written down is explained in `layout.ts`.
 */
import { LAND } from './auldhaven-land';
import { LANES } from './auldhaven-lanes';
import { FAIRWAYS, GREENS, SANDS } from './auldhaven-shapes';
import { THICKETS, WATERS } from './auldhaven-wild';
import { AULD } from './houses';
import { makeCourse, type Course, type HoleSpec, type Plan } from './layout';
import { noise2, rng, smoothstep } from './math';
import type { Bush, Spot2 } from './range';
import { shape } from './shape';
import { Cells } from './venue';

export const HOLES: HoleSpec[] = [
  { n: 1, par: 4, index: 15, length: 337, name: 'The Burn', note: 'The widest fairway in golf, and a burn hard against the front of the green.',
    start: [-3905.0, 5058.0], heading: -86, line: [[-3905.0, 5058.0], [-4080.0, 5070.0], [-4241.0, 5087.0]], bends: [],
    fairway: [30, 20], green: { rx: 13, rd: 11, rot: 0, pin: [-1.4, 1.9] }, path: 1, tees: [311, 285], bunkers: [], water: [] },
  { n: 2, par: 4, index: 3, length: 390, name: 'Dyke', note: 'Gorse right, hummocks left. The green is shared with the sixteenth: yours is the white flag side, on the right.',
    start: [-4190.0, 5104.0], heading: -48, line: [[-4190.0, 5104.0], [-4385.0, 5278.0], [-4479.0, 5366.0]], bends: [],
    fairway: [272, 12], green: { rx: 13, rd: 11, rot: 0, pin: [26.5, 6.6] }, path: 1, tees: [364, 338], bunkers: [], water: [] },
  { n: 3, par: 4, index: 13, length: 349, name: 'Cartgate', note: 'Keep right of the little pots, then up and over to a green that falls away.',
    start: [-4422.0, 5342.0], heading: -26, line: [[-4422.0, 5342.0], [-4512.0, 5530.0], [-4577.0, 5655.0]], bends: [],
    fairway: [186, 12], green: { rx: 13, rd: 11, rot: 0, pin: [17.4, 3.6] }, path: 1, tees: [323, 297], bunkers: [], water: [] },
  { n: 4, par: 4, index: 9, length: 429, name: 'Whinny Bank', note: 'A narrow valley right or a wide road left. A mound sits in front of the flag.',
    start: [-4508.0, 5585.0], heading: -24, line: [[-4508.0, 5585.0], [-4600.0, 5790.0], [-4642.0, 5885.0], [-4687.0, 5975.0]], bends: [],
    fairway: [93, 12], green: { rx: 13, rd: 11, rot: 0, pin: [28.0, 5.7] }, path: 1, tees: [403, 377], bunkers: [], water: [] },
  { n: 5, par: 5, index: 1, length: 495, name: 'Seven Sisters', note: 'Seven pots down the right, then a green nearly ninety metres deep.',
    start: [-4628.0, 5947.0], heading: -35, line: [[-4628.0, 5947.0], [-4756.0, 6130.0], [-4848.0, 6250.0], [-4934.0, 6334.0]], bends: [],
    fairway: [223, 12], green: { rx: 13, rd: 11, rot: 0, pin: [18.9, -11.9] }, path: 1, tees: [469, 443], bunkers: [], water: [] },
  { n: 6, par: 4, index: 11, length: 370, name: 'Heathery', note: 'Blind off the tee, over the gorse. The green sits just past a dip you cannot see.',
    start: [-4895.0, 6358.0], heading: -53, line: [[-4895.0, 6358.0], [-5060.0, 6484.0], [-5172.0, 6602.0]], bends: [],
    fairway: [201, 12], green: { rx: 13, rd: 11, rot: 0, pin: [35.9, 20.6] }, path: 1, tees: [344, 318], bunkers: [], water: [] },
  { n: 7, par: 4, index: 7, length: 341, name: 'Out Yonder', note: 'Bends right to the far end of the links, past the biggest bunker on this side.',
    start: [-5133.0, 6601.0], heading: -32, line: [[-5133.0, 6601.0], [-5232.0, 6762.0], [-5229.0, 6914.0]], bends: [],
    fairway: [221, 15], green: { rx: 13, rd: 11, rot: 0, pin: [23.6, 19.3] }, path: 1, tees: [315, 289], bunkers: [], water: [] },
  { n: 8, par: 3, index: 17, length: 156, name: 'Wee Links', note: 'The first short hole, and a pot dead in front.',
    start: [-5232.0, 6965.0], heading: 136, line: [[-5232.0, 6965.0], [-5124.0, 6852.0]], bends: [],
    fairway: null, green: { rx: 13, rd: 11, rot: 0, pin: [9.1, 9.1] }, path: 1, tees: [144, 132], bunkers: [], water: [] },
  { n: 9, par: 4, index: 5, length: 316, name: 'Turnabout', note: 'Flat, open and drivable with the wind behind. Two pots wait in the middle.',
    start: [-5133.0, 6928.0], heading: 144, line: [[-5133.0, 6928.0], [-5036.0, 6793.0], [-4941.0, 6677.0]], bends: [],
    fairway: [168, 14], green: { rx: 13, rd: 11, rot: 0, pin: [-2.1, 1.3] }, path: 1, tees: [290, 264], bunkers: [], water: [] },
  { n: 10, par: 4, index: 14, length: 351, name: 'Estuary', note: 'Turn for home. A long iron or a brave driver at a green that slopes away.',
    start: [-4902.0, 6590.0], heading: -42, line: [[-4902.0, 6590.0], [-5038.0, 6742.0], [-5154.0, 6832.0]], bends: [],
    fairway: [65, 16], green: { rx: 13, rd: 11, rot: 0, pin: [-20.9, -10.9] }, path: 1, tees: [325, 299], bunkers: [], water: [] },
  { n: 11, par: 3, index: 18, length: 160, name: 'Tideline', note: 'The hardest short hole of the lot: a steep green over deep sand, with the tide behind it.',
    start: [-5167.0, 6772.0], heading: -43, line: [[-5167.0, 6772.0], [-5276.0, 6889.0]], bends: [],
    fairway: null, green: { rx: 13, rd: 11, rot: 0, pin: [-23.4, -5.7] }, path: 1, tees: [148, 136], bunkers: [], water: [] },
  { n: 12, par: 4, index: 8, length: 313, name: 'Hidden Pots', note: 'It looks empty. The bunkers all face the other way.',
    start: [-5304.0, 6878.0], heading: 167, line: [[-5304.0, 6878.0], [-5268.0, 6720.0], [-5238.0, 6572.0]], bends: [],
    fairway: [45, 12], green: { rx: 13, rd: 11, rot: 0, pin: [-30.1, -9.4] }, path: 1, tees: [287, 261], bunkers: [], water: [] },
  { n: 13, par: 4, index: 10, length: 404, name: 'Hole in the Dyke', note: 'Over the hummocks to a green you only see at the last moment.',
    start: [-5298.0, 6578.0], heading: 118, line: [[-5298.0, 6578.0], [-5110.0, 6478.0], [-4968.0, 6350.0]], bends: [],
    fairway: [59, 12], green: { rx: 13, rd: 11, rot: 0, pin: [-15.1, 4.1] }, path: 1, tees: [378, 352], bunkers: [], water: [] },
  { n: 14, par: 5, index: 2, length: 482, name: 'Long Hollow', note: 'Out of bounds right, then a bunker as deep as its name. Go round it, not over it.',
    start: [-5024.0, 6336.0], heading: 148, line: [[-5024.0, 6336.0], [-4902.0, 6140.0], [-4833.0, 6052.0], [-4727.0, 5962.0]], bends: [],
    fairway: [156, 12], green: { rx: 13, rd: 11, rot: 0, pin: [-12.0, -7.3] }, path: 1, tees: [456, 430], bunkers: [], water: [] },
  { n: 15, par: 4, index: 12, length: 410, name: 'Auld Steeple', note: 'Aim at the steeple in town, between two mounds.',
    start: [-4813.0, 6006.0], heading: 143, line: [[-4813.0, 6006.0], [-4690.0, 5845.0], [-4619.0, 5650.0]], bends: [],
    fairway: [198, 12], green: { rx: 13, rd: 11, rot: 0, pin: [-24.6, -1.4] }, path: 1, tees: [384, 358], bunkers: [], water: [] },
  { n: 16, par: 4, index: 6, length: 378, name: 'Dyke Corner', note: 'Three pots in a cluster left, the old railway right. Play left and settle for a four.',
    start: [-4663.0, 5706.0], heading: 157, line: [[-4663.0, 5706.0], [-4574.0, 5500.0], [-4532.0, 5352.0]], bends: [],
    fairway: [92, 12], green: { rx: 13, rd: 11, rot: 0, pin: [-26.5, -7.4] }, path: 1, tees: [352, 326], bunkers: [], water: [] },
  { n: 17, par: 4, index: 4, length: 441, name: 'The Lane', note: 'Over the black sheds. A tiny pot bites into the green in front and the road waits behind.',
    start: [-4562.0, 5362.0], heading: 136, line: [[-4562.0, 5362.0], [-4420.0, 5215.0], [-4287.0, 5019.0]], bends: [],
    fairway: [30, 12], green: { rx: 13, rd: 11, rot: 0, pin: [-15.7, -1.5] }, path: 1, tees: [415, 389], bunkers: [], water: [] },
  { n: 18, par: 4, index: 16, length: 336, name: 'Kirkgate', note: 'Home, over the old stone bridge and into town. Mind the hollow in front of the green.',
    start: [-4257.0, 5039.0], heading: 93, line: [[-4257.0, 5039.0], [-4090.0, 5030.0], [-3922.0, 5012.0]], bends: [],
    fairway: [30, 20], green: { rx: 13, rd: 11, rot: 0, pin: [2.4, 0.6] }, path: 1, tees: [310, 284], bunkers: [], water: [] },
];

/** High water along the long beach in the east, and along the estuary in the west. */
const BEACH: [number, number][] = [[-3700, 5272.6], [-3715.1, 5290], [-3728.6, 5302], [-3747.5, 5314], [-3763.5, 5320], [-3802, 5326.3], [-3838, 5327.5], [-3922, 5338.9], [-3946, 5338.9], [-3964, 5336.7], [-3968.8, 5344], [-3989.8, 5470], [-4004.4, 5524], [-4012, 5561.5], [-4054, 5711.5], [-4087.6, 5818], [-4120, 5945.6], [-4171.4, 6124], [-4196.3, 6220], [-4250.2, 6466], [-4300, 6714.1], [-4354, 6930], [-4372, 6997.1], [-4381.4, 7024], [-4390, 7093.4], [-4396, 7111.7], [-4412.1, 7144]];
const TIDE: [number, number][] = [[-5308.2, 7144], [-5322.1, 7084], [-5321.7, 7072], [-5316.9, 7054], [-5317.5, 7048], [-5335.7, 6952], [-5347.4, 6910], [-5370.6, 6796], [-5396.4, 6718], [-5435.9, 6550], [-5468.9, 6436], [-5493.5, 6388], [-5506, 6369.4]];
const shore: Plan['shore'] = () => {
  const spots = (l: [number, number][]): Spot2[] => l.map(([x, d]) => ({ x, d })), a = spots(BEACH), b = spots(TIDE);
  // Walked with the sea on the left: up the estuary to the point, and back down the beach to the town.
  const line = [...b.reverse(), { x: -5250, d: 7650 }, { x: -4400, d: 7650 }, ...a.reverse()];
  return { coast: line, cape: [...line, { x: -3300, d: 5300 }, { x: -3300, d: 3700 }, { x: -6900, d: 3700 }, { x: -6900, d: 6370 }] };
};

// ---------------------------------------------------------------- the whins
const stands = new Cells<ReturnType<typeof shape>>(48); let ready = false;
const open = () => { if (ready) return; ready = true; for (const [l, ...holes] of THICKETS) { const s = shape(l, 1.2, holes); stands.add(s, s.x, s.d, Math.max(s.x1 - s.x0, s.d1 - s.d0) / 2 + 15); } };
/** Metres outside the nearest thicket, negative inside. */
export function whinAt(x: number, d: number): number { open(); let m = 15; for (const s of stands.at(x, d)) if (x > s.x0 - 15 && x < s.x1 + 15 && d > s.d0 - 15 && d < s.d1 + 15) m = Math.min(m, s.sdf(x, d)); return m; }

const PARK: Record<number, number> = { 0: 1, 9: -1 };
/** Whins in flower, whins without, heather, marram, long fescue, and dock and thistle: `kind` 0 to 5. */
const grow: Plan['grow'] = ({ HOLES, POOLS, BUSHES, bushCells, onHole, groundHeight, greenSdf, teeSdf, bunkerSdf, pathSdf, fairwaySdf, poolAt, edgeOf, shoreAt }) => {
  open(); const r = rng(18735), bays = [0, 9].flatMap((h) => Array.from({ length: 10 }, (_, i) => onHole(h, -20 + i * 3.2, 11 * PARK[h]))), /** Nothing tall in the line of a drive. */ lines = HOLES.flatMap((_, h) => Array.from({ length: 24 }, (_, i) => onHole(h, -4 + i * 4, 0)));
  const shrub = (x: number, d: number, kind: Bush['kind'], s: number, gap = 0) => {
    const wide = kind < 3; if (kind !== 2 && lines.some((b) => Math.hypot(b.x - x, b.d - d) < 7)) return; if (bays.some((b) => Math.hypot(b.x - x, b.d - d) < 2.2 + s) || greenSdf(x, d) < (wide ? 5 : 3.2) || teeSdf(x, d) < 2.6 || bunkerSdf(x, d) < (wide ? 2 : 0.9) || pathSdf(x, d) < 0.9 + s * 0.6 || fairwaySdf(x, d) < (wide ? 3 : 1.6) || edgeOf(x, d) > 40) return;
    const w = poolAt(x, d); if (w && w.sdf < 0.8) return; if (gap && bushCells.at(x, d).some((b) => (b.x - x) ** 2 + (b.z + d) ** 2 < (gap * (b.s + s)) ** 2)) return;
    const y = groundHeight(x, -d); if (y < 2.4) return; const b: Bush = { x, z: -d, y: y - 0.04, s, h: s * [0.95, 1, 0.42, 0.95, 0.8, 0.7][kind] * (0.85 + r() * 0.35), kind, turn: r() * 6.28, tint: r() }; BUSHES.push(b); bushCells.add(b, x, d, s + 0.3);
  };
  const bed = (x: number, d: number, kind: Bush['kind'], n: number, wide: number, s: number) => { for (let i = 0; i < n; i++) { const a = i * 2.4 + r() * 0.6, o = wide * Math.sqrt((i + 0.3) / n); shrub(x + Math.cos(a) * o, d + Math.sin(a) * o, kind, s * (1.12 - 0.35 * (o / wide)) * (0.9 + r() * 0.25), 0.44); } };
  // The thickets: big old whins in the middle, half of them in flower, lower along the edges.
  for (const [l, ...holes] of THICKETS) { const s = shape(l, 1.2, holes); for (let x = s.x0; x < s.x1; x += 2.5) for (let d = s.d0; d < s.d1; d += 2.5) { const u = x + (r() - 0.5) * 2, v = d + (r() - 0.5) * 2, w = whinAt(u, v); if (w > -0.2) continue; const deep = smoothstep(0, -7, w), bloom = noise2(u * 0.06, v * 0.06) + (r() - 0.5) * 0.7; shrub(u, v, bloom > -0.1 ? 0 : 1, 0.95 + deep * 0.75 + r() * 0.4, 0.42); } }
  // Between them, along both sides of every hole: single whins, patches of heather and long fescue that leans with the wind.
  HOLES.forEach((h, i) => { const L = h.length; for (const side of [-1, 1]) for (let a = -20; a < L + 24; a += 3) { const o = 14 + r() * 46, p = onHole(i, a + r() * 5, side * o), w = whinAt(p.x, p.d), t = noise2(p.x * 0.034 + 9, p.d * 0.034), q = r(); if (w < 1.5) continue;
    if (t > 0.22 && q < 0.4) bed(p.x, p.d, noise2(p.x * 0.05, p.d * 0.05) > -0.1 ? 0 : 1, 3, 1.7, 0.8 + r() * 0.35); else if (t < -0.18 && q < 0.6) bed(p.x, p.d, 2, 5, 1.9, 0.55 + r() * 0.2); else if (q < 0.86) bed(p.x, p.d, 4, 5, 2.4, 0.42 + r() * 0.16); else if (q > 0.97) bed(p.x, p.d, 5, 2, 0.8, 0.4); } });
  // Grass hangs over the backs of the bunkers, and marram holds the dunes.
  for (let x = -5450; x < -3760; x += 5) for (let d = 4900; d < 7130; d += 5) { const c = shoreAt(x, d); if (c > 70 || c < 34 || noise2(x * 0.05, d * 0.05) < -0.25) continue; bed(x + r() * 4, d + r() * 4, 3, 3, 1.6, 0.6 + r() * 0.3); }
  for (const w of POOLS) if (w.kind === 'creek') for (const q of w.pts) { const t = r() * 6.28; if (q.d < 4995 || q.d > 5110) bed(q.x + Math.cos(t) * (q.r + 1.8), q.d + Math.sin(t) * (q.r + 1.8), 4, 3, 1, 0.4); }
};

let made: Course | null = null;
/** The course, laid out the first time anybody goes there. */
export const auldhaven = (): Course => (made ??= makeCourse({
  site: 3, holes: HOLES, box: [-5470, -3740, 4870, 7120], loops: [{ from: 0, to: 17, ease: 8 }], walk: 56, park: (h) => PARK[h] ?? 1, shore, land: LAND, lanes: LANES, shapes: { greens: GREENS, sands: SANDS, fairways: FAIRWAYS }, waters: WATERS, arch: 0.75, flag: '#f2f0e6', pots: true, spans: [[-4180.5, 5026.5, 66, 4.6, 1.2]], grow, house: AULD,
}));
