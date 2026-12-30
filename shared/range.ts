/**
 * The driving range as pure data + functions: ground height, surface type and obstacles.
 * Both the renderer and the physics read from here, so what you see is what the ball hits.
 *
 * World axes: +x right, +y up, -z down-range. "d" below means down-range distance (-z) in metres.
 */
import { clamp, fbm2, lerp, noise2, rng, smoothstep } from './math';

/** A place on the map: x to the right, d up the page. */
export interface Spot2 { x: number; d: number }
/** The ring of short grass round every green, between the putting surface and the rest, in metres. It plays like fairway. */
export const FRINGE = 1.3;
export type Surface = 'tee' | 'fairway' | 'rough' | 'green' | 'sand' | 'water' | 'beach' | 'path' | 'jungle';

export interface Ellipse { x: number; d: number; rx: number; rd: number; rot: number }
/** A flag to aim at. `stick` is the height of its pole. */
export interface Target extends Ellipse { id: string; distance: number; color: string; stick: number; /** Which practice green it is on. */ on?: 'putting' | 'chipping' }

export const MARKER_DISTANCES = [50, 100, 150, 200, 250, 300] as const;

/** Where each distance board stands, left or right of centre. */
export const SIGN_X: Record<number, number> = { 50: 11, 100: -11, 150: 13, 200: -19, 250: 19, 300: -24 };
/** The open house behind the tees: half its width and depth, and the height of its floor. */
export const PAVILION = { x: 0, z: 17.7, hx: 13, hz: 2.8, floor: 0.22 } as const;
/** Its columns, along the front. */
export const COLUMNS = [-12.6, -7.5, -2.5, 2.5, 7.5, 12.6] as const;
/** Benches at the back of the tee, one behind every other bay. */
export const BENCHES = [-16, -8, 0, 8, 16].map((x) => ({ x, z: 9.7 }));

export const TARGETS: Target[] = ([
  { distance: 25, x: 0, d: 25, rx: 13, rd: 5, rot: 0, color: '#f2b632' },
  { distance: 50, x: -5, d: 50, rx: 8, rd: 7, rot: 0.2, color: '#f4f1e6' },
  { distance: 100, x: 13, d: 100, rx: 11, rd: 9.5, rot: -0.3, color: '#e4573d' },
  { distance: 150, x: -14, d: 150, rx: 12.5, rd: 11, rot: 0.4, color: '#f2b632' },
  { distance: 200, x: 11, d: 200, rx: 14, rd: 12, rot: 0.15, color: '#3f7fd0' },
  { distance: 250, x: -12, d: 250, rx: 15, rd: 13, rot: -0.25, color: '#e4573d' },
  { distance: 300, x: 9, d: 299, rx: 16, rd: 12, rot: 0.1, color: '#f4f1e6' },
] as const).map((t) => ({ ...t, id: String(t.distance), stick: 2.3 * (1 + t.d * 0.0035) }));

/** The short game: a green to putt on right of the tees, and one to chip and pitch to on the left, with sand beside it. */
export const PUTTING: Ellipse = { x: 46, d: -12, rx: 12, rd: 9.5, rot: 0.2 };
export const CHIPPING: Ellipse = { x: -46, d: -6, rx: 8.5, rd: 7.5, rot: -0.3 };
export const PRACTICE: Target[] = [
  ...([[38.5, -13], [42.5, -7], [49, -6.5], [53.5, -11.5], [49.5, -17], [42, -17.5]] as const).map(([x, d], i): Target => ({ ...PUTTING, x, d, id: `putt${i + 1}`, distance: 0, color: i % 2 ? '#e4573d' : '#f4f1e6', stick: 0.6, on: 'putting' })),
  ...([[-48.5, -3.2], [-43.2, -8]] as const).map(([x, d], i): Target => ({ ...CHIPPING, x, d, id: `chip${i + 1}`, distance: 0, color: i ? '#f2b632' : '#e4573d', stick: 2.15, on: 'chipping' })),
];
/** Every hole there is to drop into. */
export const PINS: Target[] = [...TARGETS, ...PRACTICE];
/** Where the signs to them stand, and which way they face: radians from +z toward +x. */
export const SIGNS = [{ x: 30.4, z: 7.6, turn: -0.75, title: 'Putting green', sub: 'Six holes' }, { x: -30.4, z: 7.6, turn: 0.75, title: 'Chipping green', sub: 'Two flags and sand' }] as const;

export const BUNKERS: Ellipse[] = [
  { x: -35.6, d: -7, rx: 2.7, rd: 4.3, rot: 0.15 },
  { x: -49.5, d: -16.9, rx: 4.3, rd: 2.3, rot: -0.12 },
  { x: -15.5, d: 46, rx: 4.2, rd: 5.6, rot: 0.5 },
  { x: 5.5, d: 45, rx: 3.6, rd: 4.4, rot: -0.6 },
  { x: 1, d: 88, rx: 6.5, rd: 3.6, rot: 0.35 },
  { x: 27, d: 95, rx: 4.6, rd: 7.4, rot: 0.2 },
  { x: -28, d: 137, rx: 6, rd: 5.2, rot: 0.8 },
  { x: -5, d: 136, rx: 5.6, rd: 3.8, rot: -0.35 },
  { x: 26, d: 184, rx: 7.8, rd: 4.8, rot: -0.4 },
  { x: -5, d: 189, rx: 5, rd: 6.8, rot: 0.25 },
  { x: -29, d: 236, rx: 7, rd: 5.4, rot: 0.5 },
  { x: 5, d: 233, rx: 8, rd: 4.8, rot: -0.2 },
  { x: -10, d: 285, rx: 7.5, rd: 5, rot: 0.3 },
  { x: 29, d: 283, rx: 7, rd: 5.5, rot: -0.35 },
  { x: 36, d: 141, rx: 7, rd: 10, rot: 0.3 },
];

export const POND: Ellipse = { x: -38, d: 96, rx: 14, rd: 25, rot: 0.18 };
export const POND_LEVEL = -9.4;
export const SEA_LEVEL = -16;

export const BAY_COUNT = 10;
export const BAY_SPACING = 4;
export const TEE_HALF_WIDTH = 24;
export const TEE_FRONT = 4.2;
export const TEE_BACK = -11;

/** Where bay `i`'s ball sits. All bays share the z = 0 line so the markers read true for everyone. */
export function bayPosition(i: number): { x: number; z: number } {
  return { x: (i - (BAY_COUNT - 1) / 2) * BAY_SPACING, z: 0 };
}

/** Approximate signed distance (negative inside) to a gently wobbled ellipse. */
export function ellipseSdf(e: Ellipse, x: number, d: number, wobble = 0.12): number {
  const dx = x - e.x, dd = d - e.d;
  const reach = Math.max(e.rx, e.rd) * 1.3 + 14;
  if (Math.abs(dx) > reach || Math.abs(dd) > reach) return 14;
  const c = Math.cos(e.rot), s = Math.sin(e.rot);
  const px = (dx * c + dd * s) / e.rx, pd = (-dx * s + dd * c) / e.rd;
  const ang = Math.atan2(pd, px);
  const w = 1 + wobble * (Math.sin(ang * 2 + e.x) * 0.6 + Math.sin(ang * 3 + e.d) * 0.55);
  const k = Math.sqrt(px * px + pd * pd);
  return (k - w) * Math.min(e.rx, e.rd);
}

function minSdf(list: Ellipse[], x: number, d: number, wobble: number): number {
  let m = 14;
  for (const e of list) m = Math.min(m, ellipseSdf(e, x, d, wobble));
  return m;
}

const puttingSdf = (x: number, d: number) => ellipseSdf(PUTTING, x, d, 0.07), chippingSdf = (x: number, d: number) => ellipseSdf(CHIPPING, x, d, 0.09);
export const greenSdf = (x: number, d: number) => Math.min(minSdf(TARGETS, x, d, 0.1), d < 12 ? Math.min(puttingSdf(x, d), chippingSdf(x, d)) : 14);
export const bunkerSdf = (x: number, d: number) => minSdf(BUNKERS, x, d, 0.24);
export const pondSdf = (x: number, d: number) => ellipseSdf(POND, x, d, 0.2);

export function teeSdf(x: number, d: number): number {
  const cd = (TEE_FRONT + TEE_BACK) / 2, hd = (TEE_FRONT - TEE_BACK) / 2, r = 2;
  const qx = Math.abs(x) - TEE_HALF_WIDTH + r, qd = Math.abs(d - cd) - hd + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qd, 0)) + Math.min(Math.max(qx, qd), 0) - r;
}

const slab = (x: number, d: number, cd: number, hx: number, hd: number, r: number) => { const qx = Math.abs(x) - hx + r, qd = Math.abs(d - cd) - hd + r; return Math.hypot(Math.max(qx, 0), Math.max(qd, 0)) + Math.min(Math.max(qx, qd), 0) - r; };
/** The level lawn everything behind and beside the tees stands on. */
export const parkSdf = (x: number, d: number) => slab(x, d, -16.5, 61, 19.5, 9);
export const PARK = { half: 61, back: -36, front: 3 };

/** Paths: behind the tees past the pavilion, and round to both greens. Bends are rounded off. */
const PATH_HALF = 1.15;
const bend = (pts: Spot2[]): Spot2[] => { let p = pts; for (let n = 0; n < 3; n++) p = p.flatMap((a, i) => { const b = p[i + 1]; if (!b) return [a]; const q = [{ x: a.x * 0.75 + b.x * 0.25, d: a.d * 0.75 + b.d * 0.25 }, { x: a.x * 0.25 + b.x * 0.75, d: a.d * 0.25 + b.d * 0.75 }]; return i ? q : [a, ...q]; }); return p; };
export const PATHS: Spot2[][] = [
  [{ x: -21, d: -13.2 }, { x: 21, d: -13.2 }],
  bend([{ x: 21, d: -13.2 }, { x: 31, d: -13.2 }, { x: 31, d: -26.5 }, { x: 43, d: -27 }, { x: 53, d: -26 }]),
  bend([{ x: -21, d: -13.2 }, { x: -31, d: -13.2 }, { x: -31, d: -30 }, { x: -39, d: -30.5 }, { x: -45, d: -30.5 }]),
];
export function pathSdf(x: number, d: number): number {
  if (d > 6 || d < -40) return 14; let m = 14;
  for (const l of PATHS) for (let i = 0; i + 1 < l.length; i++) { const a = l[i], b = l[i + 1], vx = b.x - a.x, vd = b.d - a.d, t = clamp(((x - a.x) * vx + (d - a.d) * vd) / (vx * vx + vd * vd), 0, 1); m = Math.min(m, Math.hypot(x - a.x - vx * t, d - a.d - vd * t) - PATH_HALF); }
  return m;
}

export const fairwayHalfWidth = (d: number) => 44 + Math.sin(d * 0.021 + 0.6) * 5 + Math.sin(d * 0.047) * 2.2;

export function fairwaySdf(x: number, d: number): number {
  const side = Math.abs(x) - fairwayHalfWidth(d) + noise2(x * 0.08, d * 0.06) * 2;
  const long = Math.max(side, d - 320 + noise2(x * 0.05, 7) * 4, -d); return d < 24 ? Math.min(long, parkSdf(x, d)) : long;
}

/** Large-scale landform before greens, bunkers and water are cut in. */
function landform(x: number, d: number): number {
  // The tee is elevated: ground drops into a shallow valley, then climbs gently to present the greens.
  const fall = clamp((d - 4) / 74, 0, 1);
  let h = -8.6 * (1 - Math.pow(1 - fall, 1.6)) + 4.6 * smoothstep(110, 325, d);
  const over = Math.abs(x) - fairwayHalfWidth(clamp(d, 0, 320));
  // Planted berms frame both sides.
  const berm = smoothstep(0, 26, over);
  const bermHeight = x > 0 ? 7.5 : 4.2;
  const alongside = smoothstep(-60, 10, d) * (1 - smoothstep(300, 400, d));
  h += berm * bermHeight * lerp(0.35, 1, alongside) * (0.8 + 0.5 * fbm2(x * 0.018, d * 0.018));
  // Jungle hills rise inland (right side), behind the tee they stay low.
  const hill = smoothstep(75, 330, x) * smoothstep(-260, 60, d) * (1 - smoothstep(420, 760, d));
  h += hill * (46 + 34 * fbm2(x * 0.007 + 3, d * 0.007, 4));
  // Coast: the left side and the far end fall to the sea.
  const coastLeft = smoothstep(105, 200, -x + noise2(d * 0.012, 1) * 22);
  const coastFar = smoothstep(345, 455, d + noise2(x * 0.012, 5) * 22 - Math.max(0, x) * 0.55);
  const coast = Math.max(coastLeft, coastFar);
  h = lerp(h, SEA_LEVEL - 5, coast);
  const calm = smoothstep(4, 40, d);
  h += fbm2(x * 0.028, d * 0.028) * 1.5 * calm * (1 - coast * 0.6);
  return h;
}

const teeLevel = 0;
const plateau = TARGETS.map((t) => landform(t.x, t.d) + 0.75);

/** Terrain height in metres at world position (x, z). */
export function groundHeight(x: number, z: number): number {
  const d = -z;
  let h = landform(x, d);

  if (d < 16) { const s = parkSdf(x, d); if (s < 12) h = lerp(teeLevel, h, smoothstep(0, 12, s)); }
  const tee = teeSdf(x, d);
  if (tee < 9) h = lerp(teeLevel, h, smoothstep(0.2, 9, tee));

  if (d > -40 && d < 340 && Math.abs(x) < 80) {
    if (d < 12) {
      // For putting: two levels with a slope between them, leaning a little, and nowhere quite flat.
      const p = puttingSdf(x, d); if (p < 5) h = lerp(0.26 + 0.17 * smoothstep(-2.6, 3, (x - PUTTING.x) * 0.55 + (d - PUTTING.d) * 0.83) + (x - PUTTING.x) * 0.007 + noise2(x * 0.16 + 3, d * 0.16) * 0.07, h, smoothstep(0, 5, p));
      // For chipping: raised, and tilted to face whoever is pitching at it.
      const c = chippingSdf(x, d); if (c < 6) h = lerp(0.62 + (d - CHIPPING.d) * 0.024 + noise2(x * 0.14 + 9, d * 0.14) * 0.08, h, smoothstep(0, 6, c));
    }
    for (let i = 0; i < TARGETS.length; i++) {
      const t = TARGETS[i];
      const s = ellipseSdf(t, x, d, 0.1);
      if (s < 7) {
        // Raised, tilted toward the tee, with a soft internal swale.
        const surface = plateau[i] + (d - t.d) * 0.03 + noise2(x * 0.12 + i * 5, d * 0.12) * 0.12;
        h = lerp(surface, h, smoothstep(0, 7, s));
      }
    }
    const b = bunkerSdf(x, d);
    if (b < 1.6) {
      h -= 1.05 * smoothstep(0.1, -2.6, b);
      h += 0.24 * smoothstep(1.6, 0.35, b) * smoothstep(-0.5, 0.2, b);
    }
    const p = d > 10 ? pondSdf(x, d) : 14;
    if (p < 9) {
      h = lerp(POND_LEVEL + 0.35, h, smoothstep(0, 9, p));
      h -= 2.2 * smoothstep(0.3, -5, p);
    }
  }
  return h;
}

/** Unit surface normal by central difference. */
export function groundNormal(x: number, z: number): { x: number; y: number; z: number } {
  const e = 0.12;
  const nx = groundHeight(x - e, z) - groundHeight(x + e, z);
  const nz = groundHeight(x, z - e) - groundHeight(x, z + e);
  const ny = 2 * e;
  const l = Math.sqrt(nx * nx + ny * ny + nz * nz);
  return { x: nx / l, y: ny / l, z: nz / l };
}

export function surfaceAt(x: number, z: number): Surface {
  const d = -z;
  if (teeSdf(x, d) < 0) return 'tee';
  if (pathSdf(x, d) < 0) return 'path';
  if (d > -40 && d < 340) {
    if (d > 10 && pondSdf(x, d) < 6 && groundHeight(x, z) < POND_LEVEL) return 'water';
    if (bunkerSdf(x, d) < 0) return 'sand';
    if (greenSdf(x, d) < 0) return 'green';
  }
  if (fairwaySdf(x, d) < 0) return 'fairway';
  const h = groundHeight(x, z);
  if (h < SEA_LEVEL) return 'water';
  if (h < SEA_LEVEL + 2.2) return 'beach';
  return 'rough';
}

export function waterLevelAt(x: number, z: number): number {
  return pondSdf(x, -z) < 8 ? POND_LEVEL : SEA_LEVEL;
}

/** Palms are shared because balls bounce off their trunks. */
export interface Palm {
  x: number; z: number; y: number; height: number; leanX: number; leanZ: number; spin: number; near: boolean;
  /** Trunk radius, if not a palm's. */ r?: number;
  /** Radius of a leafy crown that catches the ball. */ crown?: number;
  /** 0 spreading, 1 round, 2 in tiers. */ form?: number;
}
/** `s` is how wide it reaches from its middle, `h` how high; `thick` how much of the ball's speed each metre of it takes. */
export interface Bush { x: number; z: number; y: number; s: number; h: number; kind: 0 | 1 | 2 | 3 | 4 | 5; turn: number; tint: number }
/** Leafy, broad leaves, red flowers, orange flowers, fern, long grass. */
export const THICKNESS = [1.5, 0.6, 1.5, 1.5, 0.75, 0.4];
export const TRUNK_RADIUS = 0.2;

function plantPalms(): Palm[] {
  const r = rng(20417);
  const out: Palm[] = [];
  const add = (x: number, d: number, hMin = 7, hMax = 13, garden = false) => {
    if (parkSdf(x, d) < 2 && !garden) return;
    if (pathSdf(x, d) < 0.8 || greenSdf(x, d) < 3 || bunkerSdf(x, d) < 1.5 || pondSdf(x, d) < 1 || teeSdf(x, d) < 1.4) return;
    const y = groundHeight(x, -d);
    if (y < SEA_LEVEL + 1) return;
    if (out.some((p) => (p.x - x) ** 2 + (p.z + d) ** 2 < 6)) return;
    const a = r() * Math.PI * 2, lean = 0.4 + r() * 1.7;
    out.push({
      x, z: -d, y, height: lerp(hMin, hMax, r()), leanX: Math.cos(a) * lean, leanZ: Math.sin(a) * lean,
      spin: r() * Math.PI * 2, near: d < 95 && Math.abs(x) < 95,
    });
  };
  // Hand-placed framing palms close to the tee and beside the pond.
  const framing: [number, number][] = [
    [-28, 7], [-31, 13], [-27.5, 19], [-34, 24], [29, 9], [32.5, 15], [28.5, 22], [35, 27],
    [-22, 84], [-23, 104], [-25, 113], [-52, 78], [-54, 108], [-46, 124],
  ];
  for (const [x, d] of framing) add(x, d, 8, 12.5);
  // In the gardens round the pavilion and the two greens.
  for (const [x, d] of [[-20.5, -23.5], [-9.5, -25], [2, -27.5], [13, -24.5], [21.5, -23], [30, -2.5], [33.8, 0.6], [57.5, 0], [59.5, -7], [59, -21], [52, -31], [44, -33], [29, -31.5], [-29.8, -1.5], [-34, 0.8], [-57.5, 1], [-59, -9], [-58.5, -20.5], [-55, -31], [-29, -31], [-22, -32], [22, -32.5], [9, -33], [-7, -33.5]] as const) add(x, d, 7.5, 12, true);
  // Clusters lining both sides of the range.
  for (let d = 24; d < 330; d += 9) {
    for (const side of [-1, 1]) {
      const n = 1 + Math.floor(r() * 3);
      const cd = d + r() * 8;
      const cx = fairwayHalfWidth(cd) + 4 + r() * 12;
      for (let k = 0; k < n; k++) add(side * (cx + (r() - 0.3) * 9), cd + (r() - 0.5) * 9);
      if (r() < 0.75) add(side * (cx + 14 + r() * 28), cd + (r() - 0.5) * 9);
    }
  }
  // Far tree line, with a gap in the middle so the sea shows through.
  for (let i = 0; i < 46; i++) {
    const x = -95 + r() * 190;
    if (Math.abs(x + 4) < 17) continue;
    add(x, 326 + r() * 34, 7, 12);
  }
  for (let i = 0; i < 34; i++) add(-75 + r() * 150, -20 - r() * 45);
  return out;
}

export const PALMS: Palm[] = plantPalms();

/** Horizontal trunk offset at height fraction t (0 base, 1 crown). */
export const trunkCurve = (t: number) => t * t;
