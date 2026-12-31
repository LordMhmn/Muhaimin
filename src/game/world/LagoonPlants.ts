import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LAGOON } from '../../../shared/houses';
import { hammockAt } from '../../../shared/lagoon';
import type { Course } from '../../../shared/layout';
import { noise2, rng } from '../../../shared/math';
import type { Quality } from '../quality';
import { border, thicket } from './Borders';
import type { Area } from './CourseLand';
import { Scatter, type Plant, type PlantKind } from './Scatter';
import { blobs, broadleaf, shrub, treeMaterial, type Cell, type Cloud } from './Vegetation';

/** What grows at Heron Lagoon: slash pines, cabbage palms, live oaks hung with grey moss, pond cypress, saw palmetto, wax myrtle, pink muhly grass, cordgrass, pickerel weed and firebush. */
type V = [number, number, number];
const N = 256, COLS = 4, ROWS = 2, cell = (x: number, y: number): Cell => [x / COLS, y / ROWS, 1 / COLS, 1 / ROWS];
const NEEDLES = cell(0, 0), OAKEN = cell(1, 0), FAN = cell(2, 0), FEATHER = cell(3, 0), BLADES = cell(0, 1), PLUMES = cell(1, 1), PICKEREL = cell(2, 1), MOSS = cell(3, 1);

let sheet: THREE.DataTexture | null = null;
/** The leaves of this course, painted once. */
function leaves(): THREE.DataTexture {
  if (sheet) return sheet; const c = document.createElement('canvas'); c.width = N * COLS; c.height = N * ROWS; const g = c.getContext('2d', { willReadFrequently: true })!, r = rng(1980); g.lineCap = 'round';
  const grey = (k: number) => { const q = Math.round(Math.max(0, Math.min(255, 255 * k))); return `rgb(${q},${q},${q})`; };
  const draw = (x: number, y: number, f: () => void) => { g.save(); g.beginPath(); g.rect(x * N + 3, y * N + 3, N - 6, N - 6); g.clip(); g.translate(x * N, y * N); f(); g.restore(); };
  const line = (x: number, y: number, a: number, l: number, w: number, k: number) => { g.strokeStyle = grey(k); g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); };
  // Slash pine: round pompoms of stiff needles, dense and dark in the middle.
  draw(0, 0, () => { for (const [x, y, s] of [[0.29, 0.3, 1], [0.7, 0.27, 0.94], [0.27, 0.72, 0.95], [0.72, 0.71, 1.02], [0.5, 0.5, 1.08]] as const) for (let i = 0; i < 58; i++) { const a = (i / 58) * 6.283 + r() * 0.1; line(x * N, y * N, a, N * 0.2 * s * (0.7 + r() * 0.36), 2.5, 0.44 + (i % 4) * 0.13); } });
  // Live oak: small tough leaves, thick on every twig.
  draw(1, 0, () => { for (let i = 0; i < 260; i++) { const a = i * 2.39996, lobe = 0.8 + 0.2 * Math.sin(a * 5 + 1), o = Math.sqrt(1 - i / 280) * 0.45 * lobe * N, k = 0.4 + 0.5 * (i / 260) + (r() - 0.5) * 0.3; g.fillStyle = grey(k); g.beginPath(); g.ellipse(N / 2 + Math.cos(a) * o, N / 2 + Math.sin(a) * o, 10 + r() * 4, 4.4, r() * 6.28, 0, 7); g.fill(); } });
  // Cabbage palm and palmetto: one round fan of narrow blades on a stalk, split half way down, the tips bent.
  draw(2, 0, () => { line(N / 2, 0, 1.571, N * 0.3, 7, 0.62); for (let i = 0; i < 34; i++) { const u = (i / 33 - 0.5) * 2, a = 1.571 + u * 2.05, l = N * (0.62 - 0.2 * u * u) * (0.93 + r() * 0.1), x = N / 2, y = N * 0.26, t = 0.55 + 0.35 * ((i * 7) % 5) / 4, ex = x + Math.cos(a) * l, ey = y + Math.sin(a) * l; g.fillStyle = grey(t); const w = 6.6, nx = -Math.sin(a) * w, ny = Math.cos(a) * w, mx = x + Math.cos(a) * l * 0.55, my = y + Math.sin(a) * l * 0.55; g.beginPath(); g.moveTo(x, y); g.lineTo(mx + nx, my + ny); g.lineTo(ex, ey - 5); g.lineTo(mx - nx, my - ny); g.fill(); line(x, y, a, l * 0.9, 1.4, t * 1.3); } });
  // Cypress: soft feathers.
  draw(3, 0, () => { for (let i = 0; i < 24; i++) { const o = Math.sqrt(1 - i / 24) * 0.33 * N, a = i * 2.39996, x = N / 2 + Math.cos(a) * o, y = N / 2 + Math.sin(a) * o, b = a + (r() - 0.5), k = 0.5 + 0.44 * (i / 24); for (let q = 0; q < 12; q++) { const u = (q / 11 - 0.4) * 84, X = x + Math.cos(b) * u, Y = y + Math.sin(b) * u; for (const s of [-1, 1]) line(X, Y, b + s * 0.95, 17 * (1 - q / 15), 2.7, k * (0.84 + r() * 0.3)); } } });
  // Cordgrass: a stiff fountain.
  draw(0, 1, () => { for (let i = 0; i < 62; i++) { const u = ((i * 37) % 62) / 61 - 0.5, tx = N * (0.5 + u * 0.96), ty = N * (0.96 - u * u * 1.6) * (0.68 + r() * 0.32), bx = N * (0.5 + u * 0.22); g.strokeStyle = grey(0.46 + (i / 62) * 0.5); g.lineWidth = 2.9; g.beginPath(); g.moveTo(bx, 2); g.quadraticCurveTo(bx + u * N * 0.1, ty * 0.7, tx, ty); g.stroke(); } });
  // Muhly grass: thin stems below, a haze of tiny seeds above.
  draw(1, 1, () => { for (let i = 0; i < 46; i++) { const u = ((i * 29) % 46) / 45 - 0.5, tx = N * (0.5 + u * 0.9), ty = N * (0.94 - u * u * 1.3) * (0.74 + r() * 0.26), bx = N * (0.5 + u * 0.24); g.strokeStyle = grey(0.5 + r() * 0.3); g.lineWidth = 1.9; g.beginPath(); g.moveTo(bx, 2); g.quadraticCurveTo(bx, ty * 0.6, tx, ty); g.stroke(); for (let q = 0; q < 26; q++) { const t = 0.42 + (q / 26) * 0.6, x = bx + (tx - bx) * t * t + (r() - 0.5) * 18, y = Math.min(N - 8, ty * t + (r() - 0.5) * 10); line(x, y, 1.2 + r() * 0.8, 7, 2.1, 0.66 + r() * 0.34); } } });
  // Pickerel weed: long hearts on stalks.
  draw(2, 1, () => { for (let i = 0; i < 12; i++) { const u = ((i * 5) % 12) / 11 - 0.5, tall = N * (0.6 + r() * 0.18 - u * u * 0.7), x = N * (0.5 + u * 0.74), k = 0.5 + (i / 12) * 0.42; line(N * (0.5 + u * 0.3), 0, Math.atan2(tall, x - N * (0.5 + u * 0.3)), tall, 4, k * 0.8); g.save(); g.translate(x, tall); g.rotate(-u * 0.9); g.fillStyle = grey(k); g.beginPath(); g.moveTo(0, -8); g.bezierCurveTo(-27, -16, -20, 32, 0, 54); g.bezierCurveTo(20, 32, 27, -16, 0, -8); g.fill(); g.strokeStyle = grey(k * 1.3); g.lineWidth = 2; g.beginPath(); g.moveTo(0, -6); g.lineTo(0, 46); g.stroke(); g.restore(); } });
  // Moss: grey beards, hanging. The top of the picture is where it is tied.
  draw(3, 1, () => { for (let i = 0; i < 78; i++) { const u = ((i * 31) % 78) / 77 - 0.5, x0 = N * (0.5 + u * 0.8), long = N * (0.95 - Math.abs(u) * 0.9) * (0.5 + r() * 0.5); g.strokeStyle = grey(0.5 + r() * 0.48); g.lineWidth = 3; g.beginPath(); g.moveTo(x0, N); for (let q = 1; q < 9; q++) g.lineTo(x0 + Math.sin(q * 1.7 + i) * 6, N - (long * q) / 8); g.stroke(); } });
  const d = g.getImageData(0, 0, c.width, c.height).data, out = new Uint8Array(d.length); for (let i = 0; i < d.length; i += 4) { const on = d[i + 3] > 8; for (let k = 0; k < 3; k++) out[i + k] = on ? d[i + k] : 170; out[i + 3] = d[i + 3]; }
  sheet = new THREE.DataTexture(out, c.width, c.height); sheet.colorSpace = THREE.SRGBColorSpace; sheet.generateMipmaps = true; sheet.minFilter = THREE.LinearMipmapLinearFilter; sheet.magFilter = THREE.LinearFilter; sheet.anisotropy = 4; sheet.needsUpdate = true; return sheet;
}

/** Loose triangles with the four things a leaf needs. */
class Leafy {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private uv: number[] = [];
  put(p: V, n: V, c: V, u: number, v: number): void { this.pos.push(...p); this.nor.push(...n); this.col.push(...c); this.uv.push(u, v); }
  quad(p: [V, V, V, V], n: V, low: V, high: V, c: Cell | null, u0 = 0, u1 = 1): void { const at = (u: number, v: number): [number, number] => (c ? [c[0] + (0.012 + u * 0.976) * c[2], c[1] + (0.012 + v * 0.976) * c[3]] : [-1, -1]); for (const [j, u, v] of [[0, u0, 0], [1, u1, 0], [2, u1, 1], [0, u0, 0], [2, u1, 1], [3, u0, 1]]) this.put(p[j], n, v ? high : low, ...at(u, v)); }
  geometry(): THREE.BufferGeometry { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); return g; }
}
const mul = (c: V, k: number): V => [c[0] * k, c[1] * k, c[2] * k], unit = (x: number, y: number, z: number): V => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
/**
 * Fans of leaves on stalks round one heart: the head of a cabbage palm, or a palmetto close to the ground. `low` and `high` are how far
 * down and up the stalks point, in radians. The lowest are the oldest, and dry.
 */
function fans(seed: number, n: number, low: number, high: number, wide: number, leaf: [V, V], dry: number): THREE.BufferGeometry {
  const r = rng(seed), o = new Leafy(); for (let i = 0; i < n; i++) {
    const t = n > 1 ? i / (n - 1) : 0.5, up = low + (high - low) * t ** 0.85 + (r() - 0.5) * 0.24, a = i * 2.39996 + r() * 0.4, ca = Math.cos(a), sa = Math.sin(a), stalk = 0.38 + r() * 0.12, long = 0.66 + r() * 0.12, w = wide * (0.85 + r() * 0.3) * 0.5, droop = 0.55 + r() * 0.25;
    const at = (s: number, e: number, side: number, fold: number): V => { const h = Math.cos(e) * s, y = Math.sin(e) * s; return [ca * h - sa * side + ca * fold * Math.sin(e) * -1, y + fold * Math.cos(e), sa * h + ca * side + sa * fold * Math.sin(e) * -1]; };
    const old = t < dry, tone = old ? ([0.21, 0.145, 0.07] as V) : leaf[0].map((v, k) => v + (leaf[1][k] - v) * (0.15 + 0.7 * t + (r() - 0.5) * 0.25)) as V, lit = (0.6 + 0.55 * Math.max(0, Math.min(1, (Math.sin(up) + 0.6) / 1.5))) * (0.86 + r() * 0.28), n0 = unit(ca * 0.45 * Math.cos(up), 0.75 + 0.3 * Math.sin(up), sa * 0.45 * Math.cos(up));
    const p0 = at(stalk * 0.35, up, 0, 0), e2 = up - droop * 0.3, tip = (side: number, fold: number): V => { const m = at(stalk, up, side, fold), q = at(long, e2 - droop * 0.45, side * 1.05, fold); return [m[0] + q[0] - 0, m[1] + q[1], m[2] + q[2]]; };
    o.quad([at(0, up, -0.014, 0), at(0, up, 0.014, 0), at(stalk * 0.8, up, 0.009, 0), at(stalk * 0.8, up, -0.009, 0)], n0, mul(tone, 0.7), mul(tone, 0.95), null);
    // Two halves, folded a little along the middle like an open book.
    for (const k of [-1, 1]) { const a0 = at(stalk * 0.35, up, k * w * 0.95, 0.05), a1 = tip(k * w, 0.1), b1 = tip(0, 0), nn = unit(n0[0] - sa * k * 0.35, n0[1], n0[2] + ca * k * 0.35); o.quad([p0, a0, a1, b1], nn, mul(tone, lit * 0.95), mul(tone, lit * 1.35), FAN, 0.5, k > 0 ? 1 : 0); }
  }
  return o.geometry();
}
/** Beards of moss under the limbs of an oak one metre wide. */
function beards(seed: number, n: number): THREE.BufferGeometry {
  const r = rng(seed), o = new Leafy(); for (let i = 0; i < n; i++) { const a = i * 2.39996, d = 0.3 + 0.58 * Math.sqrt((i + 0.5) / n), x = Math.cos(a) * d, z = Math.sin(a) * d, y = 0.02 - d * 0.1 + r() * 0.1, h = 0.26 + r() * 0.3, w = 0.07 + r() * 0.06, t = r() * 3.1, u = Math.cos(t) * w, v = Math.sin(t) * w, k = 0.72 + r() * 0.5, c: V = [0.175 * k, 0.190 * k, 0.140 * k]; o.quad([[x - u, y - h, z - v], [x + u, y - h, z + v], [x + u, y, z + v], [x - u, y, z - v]], unit(x, 0.5, z), mul(c, 1.15), mul(c, 0.75), MOSS); }
  return o.geometry();
}

/** Shapes of a crown about the top of its trunk, one metre across from the middle to the rim. */
const CROWN: ((r: () => number, few: boolean) => Cloud[])[] = [
  // Slash pine: a small round-topped crown of puffs high on a bare stem.
  (r, few) => { const l: Cloud[] = [[0, 1.02, 0, 0.34, 0.2]], o = r() * 6, ring = (n: number, d: number, y: number, w: number, h: number) => { for (let i = 0; i < n; i++) { const a = o + y * 5 + (i / n) * 6.283 + (r() - 0.5) * 0.7, k = d * (0.8 + r() * 0.34); l.push([Math.cos(a) * k, y + (r() - 0.5) * 0.2, Math.sin(a) * k, w * (0.85 + r() * 0.3), h]); } }; ring(few ? 3 : 4, 0.42, 0.76, 0.32, 0.17); ring(few ? 4 : 6, 0.66, 0.38, 0.3, 0.15); ring(few ? 2 : 4, 0.6, -0.02, 0.26, 0.12); if (!few) ring(2, 0.56, -0.44, 0.2, 0.1); return l; },
  () => [],
  // Live oak: broader than it is tall, on great level limbs.
  (r, few) => { const l: Cloud[] = [[0.06, 0.52, 0, 0.44, 0.24]], o = r() * 6, n = few ? 6 : 9; for (let i = 0; i < n; i++) { const a = o + (i / n) * 6.283 + (r() - 0.5) * 0.3, k = 0.6 + r() * 0.34; l.push([Math.cos(a) * k, -0.02 + (r() - 0.55) * 0.42, Math.sin(a) * k, 0.33 * (0.8 + r() * 0.45), 0.2]); } for (let i = 0; i < (few ? 3 : 6); i++) { const a = o + i * 1.05 + 0.4, k = 0.34 + r() * 0.14; l.push([Math.cos(a) * k, 0.3 + (r() - 0.5) * 0.24, Math.sin(a) * k, 0.38, 0.22]); } if (!few) for (let i = 0; i < 3; i++) { const a = o + i * 2.1; l.push([Math.cos(a) * 0.32, 0.02, Math.sin(a) * 0.32, 0.26, 0.14]); } return l; },
  // Pond cypress: a narrow loose cone.
  (r, few) => { const l: Cloud[] = [[0, 1.5, 0, 0.18, 0.24]], o = r() * 6, ring = (n: number, d: number, y: number, w: number) => { for (let i = 0; i < n; i++) { const a = o + y * 5 + (i / n) * 6.283; l.push([Math.cos(a) * d, y + (r() - 0.5) * 0.22, Math.sin(a) * d, w * (0.85 + r() * 0.3), 0.17]); } }; ring(3, 0.24, 1.08, 0.26); ring(few ? 3 : 4, 0.4, 0.58, 0.32); ring(few ? 3 : 5, 0.54, 0.04, 0.33); if (!few) ring(5, 0.6, -0.5, 0.31); return l; },
];
const PLAIN: Cloud[][] = [
  [[0, 0.98, 0, 0.36, 0.22], [0.42, 0.56, 0.2, 0.38, 0.18], [-0.42, 0.54, 0.16, 0.38, 0.18], [0.02, 0.5, -0.48, 0.38, 0.18], [0.1, 0.06, 0.3, 0.42, 0.14]], [],
  [[0, 0.4, 0, 0.56, 0.24], [0.52, 0.04, 0.22, 0.42, 0.2], [-0.5, 0.02, 0.26, 0.42, 0.2], [0.02, 0.04, -0.58, 0.44, 0.2], [0, 0, 0.62, 0.4, 0.18]],
  [[0, 1.42, 0, 0.2, 0.3], [0.04, 0.9, 0, 0.36, 0.3], [0, 0.32, 0.06, 0.52, 0.3], [-0.04, -0.28, 0, 0.66, 0.3]],
];
const LEAF: [V, V][] = [[[0.048, 0.082, 0.032], [0.155, 0.215, 0.072]], [[0.050, 0.086, 0.030], [0.150, 0.205, 0.070]], [[0.044, 0.076, 0.026], [0.140, 0.188, 0.058]], [[0.052, 0.088, 0.030], [0.150, 0.215, 0.070]]];
const CELLS = [NEEDLES, FAN, OAKEN, FEATHER], BARK: V[] = [[0.215, 0.128, 0.086], [0.200, 0.168, 0.130], [0.110, 0.098, 0.082], [0.215, 0.185, 0.150]], TALL = [1.18, 1, 0.92, 1.45], THICK = [0.016, 0, 0.026, 0.02], FORK = [0.3, 0, 0.62, 0.3];
const PALMETTO: [V, V] = [[0.046, 0.082, 0.040], [0.145, 0.200, 0.095]], MYRTLE: [V, V] = [[0.040, 0.070, 0.026], [0.120, 0.170, 0.056]], MUHLY: [V, V] = [[0.150, 0.110, 0.070], [0.640, 0.215, 0.350]], CORD: [V, V] = [[0.150, 0.165, 0.062], [0.420, 0.385, 0.175]], REED: [V, V] = [[0.042, 0.092, 0.030], [0.130, 0.215, 0.062]];

/** A trunk one metre high and across: plates of bark, or for a palm the rings and stubs that old leaves leave. */
function trunk(sides: number, rings: number, palm: boolean): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(palm ? 0.92 : 0.58, 1, 1, sides, rings, true).translate(0, 0.5, 0); g.deleteAttribute('uv'); const p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)), row = Math.round(y * rings), boots = palm && y > 0.62, f = palm ? 1 + 0.3 * Math.exp(-y * 20) + (boots ? 0.26 * (0.4 + 0.6 * (row % 2)) : 0.05 * Math.sin(row * 2.2)) : 1 + 0.5 * Math.exp(-y * 22) * (1 + 0.3 * Math.sin(a * 5));
    const k = palm ? (boots ? (row % 2 ? 1.05 : 0.5) : 0.72 + 0.3 * (row % 2)) * (0.88 + 0.2 * Math.sin(a * 3 + row * 2.6)) : (0.7 + 0.42 * Math.abs(Math.sin(a * 4 + Math.floor(y * 17) * 1.7))) * (0.84 + 0.3 * y);
    p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f); col.set(boots ? [k * 1.02, k * 0.9, k * 0.74] : [k, k, k], i * 3);
  }
  g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}

export function lagoonPlants(course: Course, area: Area, q: Quality, time: { value: number }): Scatter {
  const { TREES, BUSHES, edgeOf, groundHeight, poolAt } = course, low = q.level === 'low', r = rng(7201), own = leaves(), tree = treeMaterial(time, 0.07, false, own), bush = treeMaterial(time, 0.5, true, own), bark = new THREE.MeshLambertMaterial({ vertexColors: true });
  const tint = (t: number): V => [0.76 + t * 0.56, 0.85 + t * 0.34, 0.92 + t * 0.1], hue = (x: number, z: number) => Math.max(0, Math.min(1, 0.45 + noise2(x * 0.017 + 3, z * 0.017) * 0.5 + (r() - 0.5) * 0.55)), lists: Plant[][] = Array.from({ length: 15 }, () => []);
  for (const t of TREES) {
    const f = t.form!, s = t.crown!, k = 0.88 + r() * 0.26; lists[f === 1 ? 14 : 0].push({ x: t.x, y: t.y - 0.25, z: t.z, sx: t.r!, sy: t.height + 0.25 + (f === 1 ? 0 : s * (f === 2 ? 0.05 : 0.7)), sz: t.r!, turn: t.spin, tint: BARK[f], lean: [t.leanX, t.leanZ] });
    lists[1 + f].push({ x: t.x + t.leanX, y: t.y + t.height, z: t.z + t.leanZ, sx: s, sy: s * k * TALL[f], sz: s * (0.93 + r() * 0.14), turn: t.spin, tint: f === 2 ? [0.95 + r() * 0.35, 0.98 + r() * 0.2, 0.86] : tint(hue(t.x, t.z)) });
  }
  for (const b of BUSHES) lists[5 + b.kind].push({ x: b.x, y: b.y, z: b.z, sx: b.s, sy: b.h, sz: b.s, turn: b.kind === 2 || b.kind === 3 ? (b.turn % 1) - 0.5 : b.turn, tint: b.kind === 2 ? [0.88 + b.tint * 0.24, 0.86 + b.tint * 0.3, 0.9 + b.tint * 0.2] : tint(b.tint) });
  for (const { kind, plant } of lagoonBeds()) lists[5 + kind].push(plant);
  const back = (x: number, z: number, s: number, h: number, palm: boolean) => { const y = groundHeight(x, z); if (palm) { lists[13].push({ x, y: y + h, z, sx: s, sy: s, sz: s, turn: r() * 6.28, tint: tint(hue(x, z)) }); lists[12].push({ x, y: y - 0.3, z, sx: 0.17, sy: h + 0.3, sz: 0.17, turn: 0, tint: BARK[1] }); } else { lists[11].push({ x, y: y + h, z, sx: s, sy: s * (0.95 + r() * 0.55), sz: s, turn: r() * 6.28, tint: tint(hue(x, z)) }); lists[12].push({ x, y: y - 0.3, z, sx: 0.22, sy: h + s * 0.6, sz: 0.22, turn: 0, tint: BARK[0] }); } };
  const dry = (x: number, z: number, m: number) => { const w = poolAt(x, -z); return !w || w.sdf > m; };
  // The grounds end in palmetto and wax myrtle, shoulder high, wherever they do not end in water.
  thicket(border(course, 1.5, 1.4), 71, (_r, k) => { const x = r(); return { list: lists[k > 0.55 || x < 0.6 ? 5 : 6], s: 1.05 + r() * 0.5, h: 1.05 + r() * 0.75, out: r() * 0.9, tint: tint(r()) }; });
  for (const [out, every] of [[5, 4.6], [10.5, 5.4], [17, 7]]) for (const p of border(course, every, out)) { if (r() < 0.14) continue; const j = (r() - 0.5) * 4, x = p.x + p.oz * j, z = p.z - p.ox * j; if (!dry(x, z, 1.6) || LAGOON.inView(x, z)) continue; const palm = r() < 0.36; back(x, z, palm ? 1.7 + r() * 0.4 : 2.6 + r() * 1.4, palm ? 4.5 + r() * 5.5 : 7 + r() * r() * 13, palm); if (r() < 0.6) lists[5].push({ x: x + 1.6, y: groundHeight(x + 1.6, z) - 0.05, z, sx: 1.4, sy: 1.3, sz: 1.4, turn: r() * 6, tint: tint(r()) }); }
  // The woods going on behind, all pine and palm, as flat as the sea.
  const want = 3600 * q.canopy;
  for (let i = 0, n = 0; n < want && i < want * 8; i++) {
    const x = area.x0 - 210 + r() * (area.x1 - area.x0 + 420), d = area.d0 - 210 + r() * (area.d1 - area.d0 + 420), e = edgeOf(x, d); if (e < 18 || (e > 120 && r() < 0.45)) continue; const inside = hammockAt(x, d) < 1; if (!inside && noise2(x * 0.011 + 4, d * 0.011) < -0.32) continue; if (!dry(x, -d, 3) || LAGOON.inView(x, -d)) continue; n++;
    const far = e >= 130, palm = !far && r() < 0.24, s = palm ? 1.7 : 2.8 + r() * 1.9; if (far) lists[11].push({ x, y: groundHeight(x, -d) + s * 1.7, z: -d, sx: s * 1.6, sy: s * (1.6 + r() * 1.1), sz: s * 1.6, turn: r() * 6.28, tint: tint(hue(x, -d)) }); else back(x, -d, s, palm ? 5 + r() * 5 : 7 + r() * 14, palm);
  }
  const near = { low: 24, medium: 36, high: 55 }[q.level], beyond = { low: 50, medium: 115, high: 300 }[q.level];
  const crown = (f: number, i: number, cards: number, size: number): PlantKind => {
    const wood = i === 11, make = (few: boolean, c: number, z: number) => { const g = broadleaf(331 + f, 'round', c, z, LEAF[f][0], LEAF[f][1], few, { clouds: CROWN[f](rng(39 + f), few), cell: CELLS[f], bark: BARK[f], thick: THICK[f], fork: FORK[f] }); return f === 2 ? mergeGeometries([g, beards(5, low ? 16 : few ? 26 : 90)])! : g; }, far = make(true, wood ? 34 : low ? 46 : 80, wood ? 0.52 : f === 2 ? 0.4 : low ? 0.48 : 0.42);
    return { near: wood ? far : make(false, low ? Math.round(cards * 0.55) : cards, low ? size * 1.25 : size), far, material: tree, plants: lists[i], detail: wood ? 0 : near, reach: wood ? 1900 : 1500, last: { shape: broadleaf(341 + i, 'round', low ? 13 : 16, f === 2 ? 0.66 : 0.68, LEAF[f][0], LEAF[f][1], true, { clouds: PLAIN[f].slice(0, low ? 4 : 5), cell: CELLS[f], bark: BARK[f], thick: 0, bare: true }), beyond: wood ? beyond * 0.6 : beyond } };
  };
  const head = (n: number, wide = 0.95) => fans(361, n, -0.95, 1.35, wide, LEAF[1], 0.11), palms = (i: number): PlantKind => ({ near: i === 13 ? head(13, 1.2) : head(low ? 20 : 38), far: head(low ? 11 : 15, 1.25), material: tree, plants: lists[i], detail: i === 13 ? 0 : near, reach: i === 13 ? 1200 : 1500, last: { shape: head(8, 1.6), beyond: beyond * 0.7 } });
  const plant = (i: number, a: THREE.BufferGeometry, b: THREE.BufferGeometry, c?: [V, V], reach = { low: 90, medium: 165, high: 250 }[q.level]): PlantKind => ({ near: a, far: b, material: bush, plants: lists[5 + i], detail: near * 0.7, reach, shades: false, last: c && { shape: blobs(371 + i, 'bush', c[0], c[1]), beyond: { low: 32, medium: 55, high: 120 }[q.level] } });
  const mound = (seed: number, leaf: Cell, [base, tip]: [V, V], size: number, cards: number, flower?: V, share?: number): [THREE.BufferGeometry, THREE.BufferGeometry] => [shrub(seed, 'dome', low ? Math.round(cards * 0.55) : cards, size * (low ? 1.25 : 1), base, tip, flower, { leaf, bloom: OAKEN, share }), shrub(seed, 'dome', 24, size * 1.7, base, tip, flower, { leaf, bloom: OAKEN, share })];
  const tuft = (seed: number, n: number, wide: number, [base, tip]: [V, V], leaf: Cell, drift: number): [THREE.BufferGeometry, THREE.BufferGeometry] => [shrub(seed, 'grass', low ? Math.ceil(n * 0.6) : n, wide, base, tip, undefined, { leaf, drift }), shrub(seed, 'grass', 5, wide * 1.3, base, tip, undefined, { leaf, drift: drift * 0.65 })];
  return new Scatter([
    { near: trunk(8, 6, false), far: trunk(5, 1, false), material: bark, plants: lists[0], detail: near, reach: 700 },
    crown(0, 1, 340, 0.3), palms(2), crown(2, 3, 520, 0.2), crown(3, 4, 300, 0.27),
    plant(0, fans(363, low ? 9 : 17, 0.12, 1.4, 0.8, PALMETTO, 0.08), fans(363, 7, 0.2, 1.3, 1.1, PALMETTO, 0), [[0.05, 0.086, 0.04], [0.12, 0.165, 0.075]], { low: 120, medium: 220, high: 340 }[q.level]),
    plant(1, ...mound(364, OAKEN, MYRTLE, 0.3, 100), [[0.042, 0.072, 0.028], [0.105, 0.150, 0.050]], { low: 120, medium: 220, high: 340 }[q.level]),
    plant(2, ...tuft(365, 12, 1.05, MUHLY, PLUMES, 0.58), undefined, { low: 130, medium: 230, high: 360 }[q.level]), plant(3, ...tuft(366, 12, 1.0, CORD, BLADES, 0.5)), plant(4, ...tuft(367, 9, 0.95, REED, PICKEREL, 0.62)),
    plant(5, ...mound(368, OAKEN, [[0.05, 0.082, 0.026], [0.140, 0.195, 0.056]], 0.3, 90, [0.74, 0.12, 0.03], 0.3), [[0.10, 0.07, 0.026], [0.30, 0.12, 0.05]]),
    crown(0, 11, 0, 0.5), { near: trunk(4, 1, false), far: trunk(4, 1, false), material: bark, plants: lists[12], detail: 0, reach: { low: 260, medium: 420, high: 700 }[q.level], shades: false }, palms(13),
    { near: trunk(9, low ? 14 : 26, true), far: trunk(5, 4, true), material: bark, plants: lists[14], detail: near, reach: 700 },
  ]);
}

/** Round the Loggia: palmetto and pink grass along the foot of the walls, firebush in the pots. */
export function lagoonBeds(): { kind: number; plant: Plant }[] {
  const H = LAGOON, r = rng(1982), out: ReturnType<typeof lagoonBeds> = [], add = (kind: number, u: number, v: number, s: number, h = s, y = -0.03) => { const p = H.fromHouse(u, v), t = r(); out.push({ kind, plant: { x: p.x, z: p.z, y: H.ground + y, sx: s, sy: h, sz: s, turn: r() * 6.28, tint: [0.84 + t * 0.34, 0.88 + t * 0.22, 0.86 + t * 0.2] } }); };
  for (const f of H.fittings) if (f.kind === 'urn') { const y = (f.up ? H.up : H.low) + 0.52; add(5, f.u, f.v, 0.32, 0.46, y); }
  for (const k of [-1, 1]) { for (let v = -5; v < 12.6; v += 0.95) add(v > 5 ? (Math.round(v * 2) % 3 ? 2 : 0) : 0, k * ((v > 5 ? 12.1 : 10.75) + r() * 0.3), v, 0.5 + r() * 0.16, 0.62); for (let u = 3.1; u < 11.6; u += 0.8) add(2, k * u, 13.55 + r() * 0.2, 0.48, 0.55); } for (let u = -10; u <= 10; u += 1) add(1, u, -6.15 + r() * 0.2, 0.62, 0.8);
  return out;
}
/** One of each of a few plants, for the view from the clubhouse. Trees come as a trunk and a crown, one metre across. */
export function lagoonGrowth(low: boolean, time: { value: number }) {
  const own = leaves(), crown = (f: number, few: boolean, cards: number, size: number) => { const g = broadleaf(331 + f, 'round', cards, size, LEAF[f][0], LEAF[f][1], few, { clouds: CROWN[f](rng(39 + f), few), cell: CELLS[f], bark: BARK[f], thick: THICK[f], fork: FORK[f] }); return f === 2 ? mergeGeometries([g, beards(5, low ? 24 : 80)])! : g; };
  return { tree: treeMaterial(time, 0.07, false, own), bush: treeMaterial(time, 0.5, true, own), bark: new THREE.MeshLambertMaterial({ vertexColors: true }), tint: BARK, trunk: trunk(low ? 6 : 8, low ? 3 : 6, false), stem: trunk(low ? 7 : 10, low ? 14 : 26, true),
    pine: crown(0, low, low ? 90 : 240, low ? 0.5 : 0.36), oak: crown(2, low, low ? 150 : 420, low ? 0.36 : 0.24), palm: fans(361, low ? 20 : 38, -0.95, 1.35, 0.95, LEAF[1], 0.11), palmetto: fans(363, low ? 9 : 17, 0.12, 1.4, 0.8, PALMETTO, 0.08), muhly: shrub(365, 'grass', low ? 8 : 12, 1.05, ...MUHLY, undefined, { leaf: PLUMES, drift: 0.58 }), cord: shrub(366, 'grass', low ? 8 : 12, 1, ...CORD, undefined, { leaf: BLADES, drift: 0.5 }), reed: shrub(367, 'grass', low ? 6 : 9, 0.95, ...REED, undefined, { leaf: PICKEREL, drift: 0.62 }) };
}
