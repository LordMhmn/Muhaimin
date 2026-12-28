import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rgb, type RGB } from './body';
import type { Glove } from './gloves';
import { melt, net, type Net } from './soft';

/**
 * Hands. Every finger is a curved spine with a thickness that changes along it, all of them grow out of one palm, and the
 * whole is skinned in one piece. There are two gripping a club, and a loose one that hangs open or closes round a bar.
 */
type P = [number, number, number];
interface Bead { x: number; y: number; z: number; r: number }
/** A finger as a row of beads close together, with the ball it all lies in. */
interface Spine { beads: Bead[]; c: P; r: number }
interface Nail { at: P; /** Along the finger, and out of its back. */ along: P; out: P; w: number }
interface Shape {
  fingers: Spine[]; /** Bones across the back of the hand, one to each finger, then the pads of the palm. */ rays: [Bead, Bead][]; pads: [Bead, Bead][];
  wrist: P; joints: P[]; nails: Nail[]; /** Which way the back of the hand faces at a point. */ back: (p: P) => P; /** From the first knuckle to the last. */ across: P;
}

/** Where the forearms meet the hands. */
export const LEAD_WRIST = new THREE.Vector3(0.036, 0.020, -0.026);
export const TRAIL_WRIST = new THREE.Vector3(0.046, -0.052, 0.034);

const DEG = Math.PI / 180, bead = (p: P, r: number): Bead => ({ x: p[0], y: p[1], z: p[2], r }), sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], unit = (a: P): P => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: P, b: P): P => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** A smooth curve through the points, the thickness flowing with it. */
function spine(pts: P[], radii: number[], fine = 8): Spine {
  const v = pts.map((p) => new THREE.Vector3(...p)), curve = new THREE.CatmullRomCurve3(v, false, 'centripetal'), n = (pts.length - 1) * fine, beads: Bead[] = [];
  for (let i = 0; i <= n; i++) { const t = i / fine, k = Math.min(pts.length - 2, Math.floor(t)), f = t - k, s = f * f * (3 - 2 * f), p = curve.getPoint(i / n); beads.push({ x: p.x, y: p.y, z: p.z, r: radii[k] + (radii[k + 1] - radii[k]) * s }); }
  const c = [0, 1, 2].map((i) => pts.reduce((s, p) => s + p[i], 0) / pts.length) as P; return { beads, c, r: Math.max(...beads.map((b) => Math.hypot(b.x - c[0], b.y - c[1], b.z - c[2]) + b.r)) };
}
/** Fingers are a little thicker at the joints and flatter at the tip. */
const STOUT = [0.0106, 0.0099, 0.0101, 0.0093, 0.0095, 0.0088, 0.0074];

/** A point at an angle round the shaft: 0 on top, 90 on the trail side, 180 underneath. `side` mirrors for the lead hand. */
const round = (deg: number, r: number, y: number, side: number): P => [Math.cos(deg * DEG) * r, y, Math.sin(deg * DEG) * r * side];
function gripping(side: 1 | -1, wrist: THREE.Vector3, rows: [number, number, number, number, number][], thumb: P[], pad: [P, P, number, number][], lean: number[]): Shape {
  const w: P = [wrist.x, wrist.y, wrist.z], size = rows.map((r) => r[3]), joints: P[] = [], knuckles: P[] = [], fingers = rows.map(([y, drift, ride, size, reach], n) => {
    const r = 0.0216 + ride, at = (t: number) => y + drift * t, up = [0.009, 0.0125, 0.0155, 0.0165][n], knuckle = round(lean[n], 0.0368 + ride * 0.7, at(0) + up, side); knuckles.push(knuckle);
    // The club lies across the fingers, not square to them: each comes down from its knuckle and then goes round.
    const pts = [knuckle, round(lean[n] + 35, 0.0338 + ride, at(0.15) + up * 0.52, side), round(121, 0.0278 + ride * 0.95, at(0.35) + up * 0.14, side), round(157, r + 0.0024, at(0.55), side), round(194, r + 0.0012, at(0.75), side), round(194 + 38 * reach, r, at(0.9), side), round(194 + 72 * reach, r - 0.0006, at(1), side)]; joints.push(pts[2], pts[4]);
    return spine(pts, STOUT.map((v) => v * size));
  });
  const rays = knuckles.map((k, i): [Bead, Bead] => { const s = (i - 1.5) / 1.5; return [bead(k, 0.0109 * size[i]), bead([w[0] - 0.004, w[1] - s * 0.011 - 0.004, w[2]], 0.0168)]; });
  const tip = thumb[thumb.length - 1], along = unit(sub(tip, thumb[thumb.length - 2])), out = unit([tip[0], 0, tip[2]]); joints.push(thumb[thumb.length - 2]);
  return { fingers: [...fingers, spine(thumb, [0.0134, 0.0121, 0.0106, 0.0108, 0.0102, 0.0078])], rays, pads: [...pad.map(([a, b, ra, rb]): [Bead, Bead] => [bead(a, ra), bead(b, rb)]), [bead(w, 0.0212), bead([w[0] + 0.002, w[1] + 0.012, w[2] + side * 0.001], 0.0212)]], wrist: w, joints, nails: [{ at: [tip[0] - along[0] * 0.0045 + out[0] * 0.0078, tip[1] - along[1] * 0.0045, tip[2] - along[2] * 0.0045 + out[2] * 0.0078], along, out, w: 0.0056 }], back: (p) => unit([p[0], 0, p[2]]), across: [0, 1, 0] };
}

//        y, drift, ride, size, reach: little finger first
const LEAD = gripping(-1, LEAD_WRIST, [[-0.0265, -0.001, 0, 0.9, 0.92], [-0.0443, -0.002, 0, 0.98, 1], [-0.0628, -0.002, 0, 1.02, 1.05], [-0.0805, -0.003, 0, 1, 0.98]],
  [[0.0372, -0.022, -0.0135], [0.0338, -0.041, -0.0075], [0.0288, -0.0575, -0.0035], [0.0252, -0.0715, -0.0012], [0.0238, -0.0845, 0.0002], [0.0222, -0.0955, 0.0008]],
  [[[0.0362, 0.006, -0.0165], [0.033, -0.034, -0.0105], 0.0174, 0.0136], [[0.0318, -0.036, -0.0125], [0.0258, -0.0685, -0.0235], 0.0108, 0.0108]], [60, 56, 52, 46]);
const TRAIL = gripping(1, TRAIL_WRIST, [[-0.083, 0.010, 0.0135, 0.9, 0.45], [-0.1015, 0.002, 0, 0.98, 1], [-0.1205, -0.001, 0, 1.02, 1.05], [-0.1395, -0.008, 0, 1, 0.95]],
  [[0.0442, -0.083, 0.019], [0.0408, -0.1005, 0.0115], [0.0358, -0.1165, 0.0055], [0.0305, -0.131, 0.001], [0.0258, -0.1435, -0.0022], [0.0222, -0.154, -0.0042]],
  [[[0.0452, -0.062, 0.0225], [0.0408, -0.095, 0.0135], 0.018, 0.0146], [[0.0385, -0.096, 0.0165], [0.0262, -0.1275, 0.0245], 0.0112, 0.0108]], [60, 56, 52, 46]);

/** The bar the closed hand holds runs across its fingers, this far down from the wrist and this far in front of the palm. */
export const HOLD = { y: 0.098, z: 0.027 };
/** A loose right hand at the origin, fingers down -Y, the palm toward -Z and the thumb on the +X side. Mirrored in any one direction it is a left hand. */
function loose(shut: boolean): Shape {
  // Little finger first: where its knuckle is, its three lengths, how thick it is and how far it hangs bent, in degrees a joint.
  const row: [number, number, number, number[], number, number[], number][] = [[-0.0268, -0.0765, -0.001, [0.031, 0.0195, 0.0165], 0.86, [20, 27, 17], -0.12], [-0.0098, -0.0855, 0.0018, [0.0385, 0.0255, 0.019], 0.95, [16, 24, 15], -0.045], [0.0082, -0.089, 0.0024, [0.0425, 0.0275, 0.0195], 1, [13, 21, 13], 0.02], [0.0256, -0.0845, 0.0008, [0.038, 0.0235, 0.0185], 0.97, [10, 17, 11], 0.085]];
  const joints: P[] = [], nails: Nail[] = [], fingers = row.map(([x, y, z, len, size, bend, fan], i) => {
    const k: P = [x, y, z]; let pts: P[] = [k];
    if (shut) pts = [k, [x, -0.108, -0.0005], [x, -0.1235, -0.0125], [x, -0.1245, -0.029], [x, -0.1135, -0.0455], [x, -0.097, -0.0515], [x, -0.082 - (i % 3) * 0.0006, -0.0465]];
    else { let a = 0, p = k; len.forEach((l, j) => { a += bend[j] * DEG; for (let h = 0; h < 2; h++) { p = [p[0] + Math.sin(fan) * l * 0.5 * Math.cos(a), p[1] - Math.cos(a) * l * 0.5, p[2] - Math.sin(a) * l * 0.5]; pts.push(p); } }); const along = unit(sub(pts[6], pts[5])), out: P = unit([0, along[2], -along[1]]), t = pts[6]; nails.push({ at: [t[0] - along[0] * 0.0015 + out[0] * 0.0066 * size, t[1] - along[1] * 0.0015 + out[1] * 0.0066 * size, t[2] - along[2] * 0.0015 + out[2] * 0.0066 * size], along, out, w: 0.0052 * size }); }
    joints.push(pts[2], pts[4]); return spine(pts, STOUT.map((v) => v * size * 0.94));
  });
  const thumb: P[] = shut ? [[0.0235, -0.036, -0.0065], [0.0335, -0.0505, -0.0115], [0.0405, -0.0655, -0.0205], [0.0405, -0.0775, -0.0335], [0.0345, -0.0855, -0.0445], [0.0265, -0.0895, -0.0515]] : [[0.0245, -0.034, -0.0065], [0.0365, -0.0495, -0.0105], [0.0455, -0.0645, -0.0145], [0.0505, -0.0785, -0.0185], [0.0538, -0.0915, -0.0225], [0.0555, -0.1025, -0.0268]];
  const t = thumb[5], along = unit(sub(t, thumb[4])), out = unit(cross(along, cross(shut ? [0.4, -0.8, 0.3] : [0.75, 0, 0.6], along))); joints.push(thumb[3]); nails.push({ at: [t[0] - along[0] * 0.003 + out[0] * 0.0076, t[1] - along[1] * 0.003 + out[1] * 0.0076, t[2] - along[2] * 0.003 + out[2] * 0.0076], along, out, w: 0.0062 });
  return { fingers: [...fingers, spine(thumb, [0.0136, 0.0119, 0.0103, 0.0106, 0.0098, 0.0076])], rays: row.map(([x, y, z, , size]): [Bead, Bead] => [bead([x, y, z], 0.0106 * size), bead([x * 0.42, -0.012, 0], 0.0162)]),
    pads: [[bead([0.0125, -0.0225, -0.0065], 0.0148), bead([0.0275, -0.0455, -0.0085], 0.0126)], [bead([-0.0125, -0.022, -0.006], 0.0138), bead([-0.0215, -0.0565, -0.0045], 0.0112)], [bead([0.0275, -0.047, -0.0065], 0.0085), bead([0.0265, -0.0705, -0.002], 0.0085)], [bead([-0.002, 0.014, 0], 0.0218), bead([0, -0.004, 0], 0.0222)]],
    wrist: [0, 0.016, 0], joints, nails, back: () => [0, 0, 1], across: [1, 0, 0] };
}

const toStick = (x: number, y: number, z: number, a: Bead, b: Bead) => { const bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z, px = x - a.x, py = y - a.y, pz = z - a.z, t = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz))); return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (a.r + (b.r - a.r) * t); };
function toSpine(x: number, y: number, z: number, s: Spine): number { const far = Math.hypot(x - s.c[0], y - s.c[1], z - s.c[2]) - s.r; if (far > 0.012) return far; let d = 1; for (let i = 1; i < s.beads.length; i++) { const q = toStick(x, y, z, s.beads[i - 1], s.beads[i]); if (q < d) d = q; } return d; }
/** Neighbouring fingers barely merge, leaving a crease; all of them grow out of the palm. */
function toHand(x: number, y: number, z: number, h: Shape): number {
  let d = 1; for (const f of h.fingers) d = melt(d, toSpine(x, y, z, f), 0.0014); let p = 1; for (const [a, b] of h.rays) p = melt(p, toStick(x, y, z, a, b), 0.009); for (const [a, b] of h.pads) p = melt(p, toStick(x, y, z, a, b), 0.014); return melt(d, p, 0.0085);
}
function skin(h: Shape, cell: number): Net {
  const lo: P = [1, 1, 1], hi: P = [-1, -1, -1]; for (const b of [...h.fingers.flatMap((f) => f.beads), ...h.rays.flat(), ...h.pads.flat()]) [b.x, b.y, b.z].forEach((v, i) => { lo[i] = Math.min(lo[i], v - b.r - 0.006); hi[i] = Math.max(hi[i], v + b.r + 0.006); }); return net((x, y, z) => toHand(x, y, z, h), lo, hi, cell, Math.max(0.0027, cell * 0.6));
}
/** What does not depend on whose hand it is: the skin itself, how deep each point lies in a fold, and what is there. */
interface Made extends Net { open: Float32Array; nail: Float32Array; joint: Float32Array; seam: Float32Array; tab: Float32Array; along: Float32Array }
const made = new Map<string, Made>(), SHAPES: Record<string, () => Shape> = { lead: () => LEAD, trail: () => TRAIL, open: () => loose(false), shut: () => loose(true) }, ease = (v: number) => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); }, clamp = (v: number) => Math.min(1, Math.max(0, v));
function shaped(id: keyof typeof SHAPES, cell: number): Made {
  const key = `${id}${cell}`, had = made.get(key); if (had) return had; const h = SHAPES[id](), s = skin(h, cell), n = s.pos.length / 3, m: Made = { ...s, open: new Float32Array(n), nail: new Float32Array(n), joint: new Float32Array(n), seam: new Float32Array(n), tab: new Float32Array(n), along: new Float32Array(n) }, soft = cell * 0.7, rays = h.rays.map(([a, b]) => unit([a.x - b.x, a.y - b.y, a.z - b.z])), down = unit(rays.reduce((s, r): P => [s[0] + r[0], s[1] + r[1], s[2] + r[2]], [0, 0, 0] as P));
  for (let i = 0; i < n; i++) {
    const p: P = [s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]], q: P = [s.nor[i * 3], s.nor[i * 3 + 1], s.nor[i * 3 + 2]], out = 0.0045, off = sub(p, h.wrist), far = Math.hypot(...off), back = dot(q, h.back(p)); m.along[i] = far;
    m.open[i] = clamp(toHand(p[0] + q[0] * out, p[1] + q[1] * out, p[2] + q[2] * out, h) / out);
    for (const o of h.nails) { const d = sub(p, o.at), a = dot(d, o.along), u = dot(d, cross(o.along, o.out)), e = Math.hypot(a / 1.3, u) - o.w; if (dot(q, o.out) > 0.35 && Math.hypot(...d) < 0.012) m.nail[i] = Math.max(m.nail[i], clamp(0.5 - e / soft)); }
    for (const j of h.joints) m.joint[i] = Math.max(m.joint[i], ease(1.9 - Math.hypot(...sub(p, j)) / 0.0085) * clamp(0.4 + back));
    // On a glove: seams in the valleys between the bones of the hand, and the tab that closes it over the wrist.
    if (back > 0.25) { const d = h.rays.map(([a, b]) => toStick(p[0], p[1], p[2], a, b)).sort((a, b) => a - b); const t = dot(off, down); if (t > 0.034 && t < 0.076) m.seam[i] = clamp(1.15 - (d[1] - d[0]) / (cell * 0.8)); const u = Math.abs(dot(off, unit(cross(down, h.back(p))))); if (back > 0.45) m.tab[i] = clamp(0.5 - Math.max(u - 0.0135, Math.abs(t - 0.0185) - 0.0085) / 0.0024); }
  }
  made.set(key, m); return m;
}
function painted(m: Made, flesh: RGB, glove: Glove | null, a: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), n = m.pos.length / 3, col = new Float32Array(n * 3), pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2], shade = 0.6 + 0.4 * m.open[i]; let c: RGB;
    if (glove) { const base = glove.at(m.along[i], x, y, z), s = 1 - 0.34 * m.seam[i], t = clamp((m.tab[i] - 0.5) * 2.2 + 0.5), edge = 1 - 0.3 * (1 - clamp(Math.abs(m.tab[i] - 0.5) * 2.4)); c = [0, 1, 2].map((k) => (base[k] * (1 - t) + glove.tab[k] * t) * s * edge) as RGB; }
    else { const j = m.joint[i] * 0.16, q = m.nail[i] * 0.55; c = [flesh[0] * (1 + j * 0.15), flesh[1] * (1 - j * 0.75), flesh[2] * (1 - j * 0.8)]; c = [c[0] + (Math.min(1, flesh[0] * 1.12 + 0.1) - c[0]) * q, c[1] + (Math.min(1, flesh[1] * 1.12 + 0.07) - c[1]) * q, c[2] + (Math.min(1, flesh[2] * 1.15 + 0.075) - c[2]) * q]; }
    col[i * 3] = c[0] * shade; col[i * 3 + 1] = c[1] * shade * (0.96 + 0.04 * m.open[i]); col[i * 3 + 2] = c[2] * shade * (0.93 + 0.07 * m.open[i]);
    pos[i * 3] = x * a; pos[i * 3 + 1] = y * a; pos[i * 3 + 2] = z * a;
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(m.idx); return g.toNonIndexed();
}
/** Both hands on a club, for a right-hander. The trail hand covers the lead thumb and its little finger rides over the lead forefinger. Club space: the shaft runs down -Y from the butt, +X is the top of the grip as the golfer sees it, -Z points at the target. `fine` for the player's own, seen close up. */
export function buildHands(flesh: string, fine: boolean, gloves: [Glove | null, Glove | null]): THREE.BufferGeometry {
  const cell = fine ? 0.0021 : 0.0046, bare = rgb(flesh); return mergeGeometries([painted(shaped('lead', cell), bare, gloves[0], 1), painted(shaped('trail', cell), bare, gloves[1], 1)])!;
}
/** One hand by itself, open or closed round a bar at `HOLD`, `a` times the usual size. */
export const handOf = (flesh: RGB, glove: Glove | null, shut: boolean, a: number, fine = false): THREE.BufferGeometry => painted(shaped(shut ? 'shut' : 'open', fine ? 0.0021 : 0.0044), flesh, glove, a);
