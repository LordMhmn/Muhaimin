import * as THREE from 'three';
import { STEELMOOR } from '../../../shared/houses';
import type { Course } from '../../../shared/layout';
import { noise2, rng } from '../../../shared/math';
import { railAt, woodsAt } from '../../../shared/steelmoor';
import type { Quality } from '../quality';
import { border, thicket } from './Borders';
import type { Area } from './CourseLand';
import { Scatter, type Plant, type PlantKind } from './Scatter';
import { blobs, broadleaf, shrub, treeMaterial, type Cell, type Cloud } from './Vegetation';

/** What grows at Steelmoor as the summer ends: hardly a tree inside the course, oaks still green and maples just turning round the outside of it, hawthorns on the railway banks, and long fescue gone the colour of straw, with bluestem, goldenrod and asters in it. */
type V = [number, number, number];
const N = 256, COLS = 5, ROWS = 2, cell = (x: number, y: number): Cell => [x / COLS, y / ROWS, 1 / COLS, 1 / ROWS];
const OAK = cell(0, 0), MAPLE = cell(1, 0), THORN = cell(2, 0), BOX = cell(3, 0), ASTER = cell(4, 0), STRAW = cell(0, 1), FESCUE = cell(1, 1), STEM = cell(2, 1), ROD = cell(3, 1);

let sheet: THREE.DataTexture | null = null;
/** The leaves of this course, painted once. */
function leaves(): THREE.DataTexture {
  if (sheet) return sheet; const c = document.createElement('canvas'); c.width = N * COLS; c.height = N * ROWS; const g = c.getContext('2d', { willReadFrequently: true })!, r = rng(1903); g.lineCap = g.lineJoin = 'round';
  const grey = (k: number) => { const q = Math.round(Math.max(0, Math.min(255, 255 * k))); return `rgb(${q},${q},${q})`; };
  const draw = (x: number, y: number, f: () => void) => { g.save(); g.beginPath(); g.rect(x * N + 3, y * N + 3, N - 6, N - 6); g.clip(); g.translate(x * N, y * N); f(); g.restore(); };
  const crowd = (n: number, wide: number, leaf: (k: number) => void, s0: number, s1: number, dark = 0.48) => { for (let i = 0; i < n; i++) { const t = i / n, o = Math.sqrt(1 - t) * wide * N, a = i * 2.39996 + r() * 0.3, s = s0 + r() * s1; g.save(); g.translate(N / 2 + Math.cos(a) * o, N / 2 + Math.sin(a) * o); g.rotate(a + (r() - 0.5) * 1.8 - 1.57); g.scale(s, s); leaf(dark + (1 - dark) * t + (r() - 0.5) * 0.14); g.restore(); } };
  // Oak: round lobes on both sides of a long leaf.
  draw(0, 0, () => crowd(58, 0.4, (k) => { g.fillStyle = grey(k); g.beginPath(); g.moveTo(0, -1); for (const [x, y, q] of [[0.34, -0.55, 0.3], [0.2, -0.3, 0.1], [0.5, 0.02, 0.42], [0.24, 0.26, 0.14], [0.46, 0.6, 0.42], [0, 1, 0.3]]) g.quadraticCurveTo(q + 0.16, y - 0.2, x, y); for (const [x, y, q] of [[-0.46, 0.6, -0.42], [-0.24, 0.26, -0.42], [-0.5, 0.02, -0.18], [-0.2, -0.3, -0.42], [-0.34, -0.55, -0.12], [0, -1, -0.2]]) g.quadraticCurveTo(q - 0.12, y + 0.2, x, y); g.fill(); g.strokeStyle = grey(k * 0.76); g.lineWidth = 0.05; g.beginPath(); g.moveTo(0, -1); g.lineTo(0, 0.85); g.stroke(); }, 23, 7));
  // Maple: five points.
  draw(1, 0, () => crowd(52, 0.4, (k) => { g.fillStyle = grey(k); g.beginPath(); const P: [number, number][] = [[0, 1], [0.2, 0.42], [0.62, 0.62], [0.5, 0.2], [0.95, 0.12], [0.45, -0.24], [0.42, -0.62], [0, -0.42], [-0.42, -0.62], [-0.45, -0.24], [-0.95, 0.12], [-0.5, 0.2], [-0.62, 0.62], [-0.2, 0.42]]; P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); g.strokeStyle = grey(k * 0.78); g.lineWidth = 0.05; for (const [x, y] of [[0, 0.8], [0.7, 0.1], [-0.7, 0.1], [0, -1]]) { g.beginPath(); g.moveTo(0, -0.35); g.lineTo(x, y); g.stroke(); } }, 21, 7));
  // Hawthorn: small leaves on many twigs, with berries among them.
  const twigs = (n: number, L: number, w: number, berries: boolean) => { for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + r() * 0.4, l = N * (0.28 + r() * 0.19), x1 = N / 2 + Math.cos(a) * l, y1 = N / 2 + Math.sin(a) * l; g.strokeStyle = grey(0.4); g.lineWidth = 3; g.beginPath(); g.moveTo(N / 2, N / 2); g.lineTo(x1, y1); g.stroke(); for (let q = 0; q < 11; q++) { const t = 0.14 + q * 0.085, s = q % 2 ? 1 : -1, b = a + s * (1 - t * 0.35), l2 = L * (0.8 + r() * 0.4), x = N / 2 + (x1 - N / 2) * t, y = N / 2 + (y1 - N / 2) * t; g.fillStyle = grey(0.5 + t * 0.34 + (r() - 0.5) * 0.24); g.beginPath(); g.ellipse(x + Math.cos(b) * l2, y + Math.sin(b) * l2, l2, w, b, 0, 7); g.fill(); } if (berries) for (let q = 0; q < 2; q++) { g.fillStyle = grey(1); g.beginPath(); g.arc(N / 2 + (x1 - N / 2) * (0.5 + r() * 0.5) + 6, N / 2 + (y1 - N / 2) * (0.5 + r() * 0.5), 4.6, 0, 7); g.fill(); } } };
  draw(2, 0, () => twigs(13, 15, 8, true)); draw(3, 0, () => twigs(20, 9.5, 6, false));
  // Aster: many small flowers with a bright eye over thin stalks.
  draw(4, 0, () => { for (let i = 0; i < 26; i++) { const u = ((i * 11) % 26) / 25 - 0.5, tx = N * (0.5 + u * 0.8), ty = N * (0.92 - u * u * 0.9) * (0.55 + r() * 0.45), bx = N * (0.5 + u * 0.24); g.strokeStyle = grey(0.36); g.lineWidth = 2.4; g.beginPath(); g.moveTo(bx, 2); g.quadraticCurveTo(bx, ty * 0.6, tx, ty); g.stroke(); const s = 13 + r() * 4, k = 0.8 + r() * 0.2; g.fillStyle = grey(k); for (let q = 0; q < 12; q++) { g.save(); g.translate(tx, Math.min(N - 20, ty)); g.rotate((q / 12) * 6.283); g.beginPath(); g.ellipse(0, s * 0.62, 2.5, s * 0.44, 0, 0, 7); g.fill(); g.restore(); } g.fillStyle = grey(0.55); g.beginPath(); g.arc(tx, Math.min(N - 20, ty), 3.8, 0, 7); g.fill(); } });
  /** Fine grass: hairs that rise and bow, some with a feather of seed at the tip. */
  const hairs = (n: number, spread: number, bow: number, w: number, seed: number, low = 0.44, barb = 5) => { for (let i = 0; i < n; i++) { const u = ((i * 29) % n) / (n - 1) - 0.5, ty = N * (0.96 - u * u * bow) * (0.55 + r() * 0.42), tx = N * (0.5 + u * spread) + (r() - 0.5) * 20, bx = N * (0.5 + u * 0.2), k = low + (i / n) * (1 - low); g.strokeStyle = grey(k * 0.9); g.lineWidth = w; g.beginPath(); g.moveTo(bx, 2); g.quadraticCurveTo(bx + u * 8, ty * 0.72, tx, ty); g.stroke(); if (r() < seed) for (let q = 0; q < 9; q++) { const t = 0.7 + q * 0.034, x = bx + (tx - bx) * t * t, y = Math.min(N - 8, ty * t); g.strokeStyle = grey(Math.min(1, k * 1.08)); for (const s of [-1, 1]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + s * barb, y + 9); g.stroke(); } } } };
  draw(0, 1, () => { hairs(84, 1, 1.15, 1.7, 0.4, 0.4, 2.2); }); draw(1, 1, () => hairs(56, 1, 1.3, 2.4, 0.12)); draw(2, 1, () => { hairs(40, 0.72, 0.8, 2.6, 0.9); });
  // Goldenrod: leafy stalks that end in a bent plume.
  draw(3, 1, () => { for (let i = 0; i < 9; i++) { const u = ((i * 4) % 9) / 8 - 0.5, top = N * (0.94 - u * u * 0.7) * (0.8 + r() * 0.18), bx = N * (0.5 + u * 0.3), tx = N * (0.5 + u * 0.74), k = u < 0 ? -1 : 1, at = (t: number): [number, number] => [bx + (tx - bx) * t * t, top * t]; g.strokeStyle = grey(0.34); g.lineWidth = 3; g.beginPath(); g.moveTo(...at(0.01)); g.quadraticCurveTo(...at(0.6), ...at(1)); g.stroke(); for (let q = 0; q < 9; q++) { const [x, y] = at(0.08 + q * 0.06); g.fillStyle = grey(0.36 + r() * 0.12); g.beginPath(); g.ellipse(x + (q % 2 ? 11 : -11), y + 5, 13, 3.6, q % 2 ? 0.5 : -0.5, 0, 7); g.fill(); } for (let q = 0; q < 15; q++) { const t = 0.62 + q * 0.026, [x, y] = at(t), l = (1.02 - t) * 74 + 5; for (const s of [-1, 1]) for (let e = 0; e < 6; e++) { g.fillStyle = grey(0.78 + r() * 0.22); g.beginPath(); g.arc(x + s * l * (e / 6) + k * 3, Math.min(N - 8, y + Math.sin((e / 6) * 2.2) * 9), 3.1, 0, 7); g.fill(); } } } });
  const d = g.getImageData(0, 0, c.width, c.height).data, out = new Uint8Array(d.length); for (let i = 0; i < d.length; i += 4) { const on = d[i + 3] > 8; for (let k = 0; k < 3; k++) out[i + k] = on ? d[i + k] : 170; out[i + 3] = d[i + 3]; }
  sheet = new THREE.DataTexture(out, c.width, c.height); sheet.colorSpace = THREE.SRGBColorSpace; sheet.generateMipmaps = true; sheet.minFilter = THREE.LinearMipmapLinearFilter; sheet.magFilter = THREE.LinearFilter; sheet.anisotropy = 4; sheet.needsUpdate = true; return sheet;
}

/** Shapes of a crown about the top of its trunk, one metre across from the middle to the rim. */
const CROWN: ((r: () => number, few: boolean) => Cloud[])[] = [
  // Oak: as wide as it is high, heavy limbs held out level.
  (r, few) => { const l: Cloud[] = [[0.04, 1.05, 0, 0.42, 0.32], [0, 0.6, 0, 0.5, 0.36]], o = r() * 6; for (const [n, d, y, w] of few ? [[4, 0.56, 0.72, 0.42], [5, 0.76, 0.2, 0.42], [4, 0.58, -0.24, 0.38]] : [[5, 0.42, 0.88, 0.34], [7, 0.7, 0.46, 0.35], [7, 0.8, 0.02, 0.35], [6, 0.62, -0.32, 0.33]] as const) for (let i = 0; i < n; i++) { const a = o + y * 5 + (i / n) * 6.283 + (r() - 0.5) * 0.4, k = d * (0.88 + r() * 0.26); l.push([Math.cos(a) * k, y + (r() - 0.5) * 0.18, Math.sin(a) * k, w * (0.88 + r() * 0.3), 0.27]); } return l; },
  // Maple: taller, close and egg-shaped.
  (r, few) => { const l: Cloud[] = [[0, 1.5, 0, 0.4, 0.38], [0, 0.8, 0, 0.55, 0.45]], o = r() * 6; for (const [n, d, y, w] of few ? [[4, 0.5, 1.0, 0.44], [5, 0.62, 0.36, 0.46], [4, 0.5, -0.1, 0.4]] : [[5, 0.4, 1.24, 0.36], [6, 0.6, 0.76, 0.38], [6, 0.66, 0.24, 0.37], [5, 0.52, -0.2, 0.34]] as const) for (let i = 0; i < n; i++) { const a = o + y * 4 + (i / n) * 6.283 + (r() - 0.5) * 0.3, k = d * (0.9 + r() * 0.2); l.push([Math.cos(a) * k, y + (r() - 0.5) * 0.16, Math.sin(a) * k, w * (0.9 + r() * 0.24), 0.33]); } return l; },
  // Hawthorn: low and round, thick right down to the grass.
  (r, few) => { const l: Cloud[] = [[0.06, 0.92, 0, 0.46, 0.4], [0, 0.3, 0, 0.6, 0.5]], o = r() * 6, n = few ? 5 : 12; for (let i = 0; i < n; i++) { const a = o + (i / n) * 6.283 + (r() - 0.5) * 0.4, y = few ? 0.1 + (i % 2) * 0.35 : (i % 3) * 0.36 - 0.2, k = (0.72 - Math.abs(y - 0.1) * 0.42) * (0.9 + r() * 0.2); l.push([Math.cos(a) * k + 0.05, y, Math.sin(a) * k, 0.38 * (0.85 + r() * 0.35), 0.34]); } return l; },
];
const PLAIN: Cloud[][] = [
  [[0, 0.86, 0, 0.7, 0.44], [0.56, 0.3, 0.2, 0.5, 0.34], [-0.52, 0.28, 0.28, 0.5, 0.34], [0.02, 0.3, -0.58, 0.5, 0.34], [0, -0.12, 0, 0.66, 0.36]],
  [[0, 1.3, 0, 0.5, 0.5], [0.38, 0.55, 0.2, 0.56, 0.46], [-0.4, 0.5, 0.18, 0.56, 0.46], [0, 0.52, -0.42, 0.56, 0.46], [0, -0.02, 0, 0.56, 0.4]], [[0, 0.62, 0, 0.62, 0.26], [0.46, 0.3, 0.2, 0.46, 0.24], [-0.44, 0.3, 0.2, 0.46, 0.24], [0, 0.3, -0.48, 0.46, 0.24]],
];
const LEAF: [V, V][] = [[[0.036, 0.070, 0.020], [0.122, 0.172, 0.044]], [[0.050, 0.076, 0.020], [0.172, 0.200, 0.050]], [[0.048, 0.062, 0.028], [0.150, 0.160, 0.066]]];
const CELLS = [OAK, MAPLE, THORN], BARK: V[] = [[0.135, 0.118, 0.098], [0.175, 0.158, 0.135], [0.120, 0.100, 0.082]], TALL = [1, 0.92, 0.95], THICK = [0.036, 0.028, 0.024], FORK = [0.5, 0.4, 0.55];
const STRAWS: [V, V] = [[0.215, 0.180, 0.090], [0.680, 0.575, 0.340]], GREENS: [V, V] = [[0.060, 0.092, 0.030], [0.225, 0.262, 0.088]], REDS: [V, V] = [[0.150, 0.092, 0.050], [0.420, 0.275, 0.165]], GOLD: [V, V] = [[0.060, 0.078, 0.026], [0.600, 0.420, 0.075]], BUXUS: [V, V] = [[0.024, 0.050, 0.018], [0.075, 0.130, 0.036]], MAUVE: [V, V] = [[0.062, 0.085, 0.035], [0.400, 0.255, 0.540]];

/** Bark in long furrows. */
let furrows: THREE.CanvasTexture | null = null;
function furrowed(): THREE.CanvasTexture {
  if (furrows) return furrows; const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d')!, r = rng(61); g.fillStyle = '#6f6760'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 26; i++) { const x = (i / 26) * n; let y = -r() * 60; while (y < n) { const h = 30 + r() * 74, w = 7 + r() * 3.5, k = 172 + r() * 66; for (const o of [0, n]) for (const v of [0, n]) { g.fillStyle = `rgb(${k},${k * 0.985},${k * 0.96})`; g.beginPath(); g.ellipse(x + 4 - o + (r() - 0.5) * 2, y + h / 2 - v, w / 2, h / 2, (r() - 0.5) * 0.06, 0, 7); g.fill(); } y += h * 0.93; } }
  furrows = new THREE.CanvasTexture(c); furrows.colorSpace = THREE.SRGBColorSpace; furrows.wrapS = furrows.wrapT = THREE.RepeatWrapping; furrows.anisotropy = 4; return furrows;
}
/** A trunk one metre high and across, spreading where it meets the ground. */
function trunk(sides: number, rings: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.66, 1, 1, sides, rings, true).translate(0, 0.5, 0), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 5); const p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)), f = (1 + 0.55 * Math.exp(-y * 16)) * (1 + 0.07 * Math.sin(a * 5) * Math.exp(-y * 5)), k = 1.08 * (0.8 + 0.3 * Math.min(1, y * 3)); p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f); col.set([k, k, k], i * 3); }
  g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}
/** The colour of one maple in the first week of the fall: most still green, some gone gold, a few red already. */
const turning = (q: number, k: number): V => (q < 0.5 ? [0.92 * k, 0.98 * k, 0.9 * k] : q < 0.76 ? [1.9 * k, 1.18 * k, 0.62 * k] : q < 0.9 ? [2.5 * k, 0.86 * k, 0.5 * k] : [2.3 * k, 0.48 * k, 0.5 * k]);

export function steelPlants(course: Course, area: Area, q: Quality, time: { value: number }): Scatter {
  const { TREES, BUSHES, edgeOf, groundHeight, poolAt } = course, low = q.level === 'low', r = rng(1904), own = leaves(), tree = treeMaterial(time, 0.07, false, own), bush = treeMaterial(time, 0.6, true, own), bark = new THREE.MeshLambertMaterial({ vertexColors: true, map: furrowed() });
  const lists: Plant[][] = Array.from({ length: 13 }, () => []), leaf = (f: number, x: number, z: number): V => { const k = 0.84 + r() * 0.34, n = noise2(x * 0.03 + 9, z * 0.03) * 0.5 + 0.5; return f === 1 ? turning(Math.min(0.999, r() * 0.75 + n * 0.3), k) : f === 0 ? (r() < 0.16 ? [1.45 * k, 1.02 * k, 0.8 * k] : [k * (0.92 + n * 0.2), k, k * 0.92]) : [1.12 * k, k, k * 0.9]; }, tint = (t: number): V => [0.78 + t * 0.4, 0.82 + t * 0.32, 0.86 + t * 0.2];
  for (const t of TREES) {
    const f = t.form!, s = t.crown!; lists[0].push({ x: t.x, y: t.y - 0.25, z: t.z, sx: t.r!, sy: t.height + 0.25 + s * [0.4, 0.5, 0.3][f], sz: t.r!, turn: t.spin, tint: BARK[f], lean: [t.leanX, t.leanZ] });
    lists[1 + f].push({ x: t.x + t.leanX, y: t.y + t.height, z: t.z + t.leanZ, sx: s, sy: s * (0.88 + r() * 0.26) * TALL[f], sz: s * (0.92 + r() * 0.16), turn: t.spin, tint: leaf(f, t.x, t.z) });
  }
  for (const b of BUSHES) lists[4 + b.kind].push({ x: b.x, y: b.y, z: b.z, sx: b.s, sy: b.h, sz: b.s, turn: b.turn, tint: tint(b.tint) });
  for (const { kind, plant } of steelBeds()) lists[4 + kind].push(plant);
  const dry = (x: number, z: number, m: number) => { const w = poolAt(x, -z); return (!w || w.sdf > m) && railAt(x, -z) > 31; };
  const back = (x: number, z: number, s: number, h: number) => { const f = r() < 0.68 ? 0 : 1, y = groundHeight(x, z); lists[10 + f].push({ x, y: y + h, z, sx: s, sy: s * (0.95 + r() * 0.3), sz: s, turn: r() * 6.28, tint: leaf(f, x, z) }); lists[12].push({ x, y: y - 0.3, z, sx: 0.34, sy: h + s * 0.4, sz: 0.34, turn: 0, tint: BARK[f] }); };
  // The grounds end in long grass and goldenrod, with a belt of trees standing behind it.
  thicket(border(course, 1.5, 1.4), 73, (_r, k) => { const x = r(); if (k < -0.35) return null; return { list: lists[k > 0.55 ? 6 : x < 0.62 ? 4 : x < 0.8 ? 5 : x < 0.94 ? 7 : 9], s: 0.62 + r() * 0.34, h: 0.7 + r() * 0.5, out: r() * 1.6, tint: tint(r()) }; });
  for (const [out, every] of [[7, 8], [14, 8.5], [22, 9.5]]) for (const p of border(course, every, out)) { if (r() < 0.12) continue; const j = (r() - 0.5) * 6, x = p.x + p.oz * j, z = p.z - p.ox * j; if (!dry(x, z, 2) || STEELMOOR.inView(x, z) || (out < 12 && noise2(x * 0.018 + 3, -z * 0.018) < -0.1)) continue; back(x, z, 4 + r() * 2, 6 + r() * 4.5); }
  // Woods over the hills round about, open fields between them.
  const want = 2600 * q.canopy;
  for (let i = 0, n = 0; n < want && i < want * 9; i++) {
    const x = area.x0 - 230 + r() * (area.x1 - area.x0 + 460), d = area.d0 - 230 + r() * (area.d1 - area.d0 + 460), e = edgeOf(x, d); if (e < 24 || (e > 130 && r() < 0.35)) continue; const wood = woodsAt(x, d) < 0 || noise2(x * 0.0085 + 4, d * 0.0085) > -0.06; if (!wood && r() < 0.93) continue; if (!dry(x, -d, 3) || STEELMOOR.inView(x, -d)) continue; n++;
    if (e >= 130) { const s = 5.4 + r() * 2.8, f = r() < 0.6 ? 0 : 1; lists[10 + f].push({ x, y: groundHeight(x, -d) + s * 1.0, z: -d, sx: s, sy: s * (1.1 + r() * 0.4), sz: s, turn: r() * 6.28, tint: leaf(f, x, -d) }); } else back(x, -d, 4 + r() * 2.2, 6 + r() * 5);
  }
  const near = { low: 26, medium: 38, high: 60 }[q.level], beyond = { low: 52, medium: 120, high: 300 }[q.level];
  const crown = (f: number, i: number, cards: number, size: number): PlantKind => {
    const wood = i >= 10, make = (few: boolean, c: number, z: number) => broadleaf(531 + f, 'round', c, z, LEAF[f][0], LEAF[f][1], few, { clouds: CROWN[f](rng(59 + f), few), cell: CELLS[f], bark: BARK[f], thick: THICK[f], fork: FORK[f] }), far = make(true, wood ? 38 : low ? 48 : 84, wood ? 0.62 : low ? 0.56 : 0.48);
    return { near: wood ? far : make(false, low ? Math.round(cards * 0.55) : cards, low ? size * 1.25 : size), far, material: tree, plants: lists[i], detail: wood ? 0 : near, reach: wood ? 1900 : 1500, last: { shape: broadleaf(541 + i, 'round', low ? 14 : 18, 0.72, LEAF[f][0], LEAF[f][1], true, { clouds: PLAIN[f], cell: CELLS[f], bark: BARK[f], thick: 0, bare: true }), beyond: wood ? beyond * 0.6 : beyond } };
  };
  const plant = (i: number, a: THREE.BufferGeometry, b: THREE.BufferGeometry, c?: [V, V], reach = { low: 100, medium: 190, high: 300 }[q.level]): PlantKind => ({ near: a, far: b, material: bush, plants: lists[4 + i], detail: near * 0.7, reach, shades: false, last: c && { shape: blobs(571 + i, 'bush', c[0], c[1]), beyond: { low: 32, medium: 55, high: 120 }[q.level] } });
  const tuft = (seed: number, n: number, wide: number, [base, tip]: [V, V], leaf: Cell, drift?: number): [THREE.BufferGeometry, THREE.BufferGeometry] => [shrub(seed, 'grass', low ? Math.ceil(n * 0.6) : n, wide, base, tip, undefined, { leaf, drift }), shrub(seed, 'grass', 5, wide * 1.3, base, tip, undefined, { leaf, drift: drift && drift * 0.65 })];
  return new Scatter([
    { near: trunk(10, 8), far: trunk(5, 1), material: bark, plants: lists[0], detail: near, reach: 700 },
    crown(0, 1, 420, 0.36), crown(1, 2, 360, 0.36), crown(2, 3, 220, 0.34),
    plant(0, ...tuft(565, 11, 1.1, STRAWS, STRAW, 0.42), undefined, { low: 130, medium: 240, high: 380 }[q.level]), plant(1, ...tuft(566, 10, 1.15, GREENS, FESCUE, 0.3)), plant(2, ...tuft(567, 11, 0.95, REDS, STEM, 0.24), undefined, { low: 120, medium: 220, high: 340 }[q.level]), plant(3, ...tuft(568, 9, 0.95, GOLD, ROD, 0.3)),
    plant(4, shrub(564, 'dome', low ? 46 : 84, low ? 0.38 : 0.28, ...BUXUS, undefined, { leaf: BOX }), shrub(564, 'dome', 22, 0.52, ...BUXUS, undefined, { leaf: BOX }), [[0.026, 0.052, 0.020], [0.070, 0.118, 0.034]]), plant(5, ...tuft(569, 9, 0.9, MAUVE, ASTER, 0.28)),
    crown(0, 10, 0, 0.5), crown(1, 11, 0, 0.5), { near: trunk(4, 1), far: trunk(4, 1), material: bark, plants: lists[12], detail: 0, reach: { low: 260, medium: 420, high: 700 }[q.level], shades: false },
  ]);
}

/** Round the clubhouse: clipped box along the walls, fescue and asters by the terrace and in the pots. */
export function steelBeds(): { kind: number; plant: Plant }[] {
  const H = STEELMOOR, r = rng(1905), out: ReturnType<typeof steelBeds> = [], add = (kind: number, u: number, v: number, s: number, h = s, y = -0.03) => { const p = H.fromHouse(u, v), t = r(); out.push({ kind, plant: { x: p.x, z: p.z, y: H.ground + y, sx: s, sy: h, sz: s, turn: r() * 6.28, tint: [0.84 + t * 0.3, 0.88 + t * 0.22, 0.86 + t * 0.2] } }); };
  for (const f of H.fittings) if (f.kind === 'urn') { if (f.up) add(4, f.u, f.v, 0.3, 0.42, H.up + 0.5); else { add(5, f.u, f.v, 0.3, 0.44, H.low + 0.5); } }
  for (const k of [-1, 1]) { for (let u = 6.1; u < 9.8; u += 0.62) add(4, k * u, 3.88 + r() * 0.06, 0.36, 0.5); for (let v = -5; v < 3.2; v += 0.9) if (v < -3 || v > -0.1) add(4, k * 11.55, v, 0.5 + r() * 0.08, 0.66); for (let v = 4.9; v < 11.3; v += 0.62) add(Math.round(v * 3) % 3 ? 0 : 5, k * (12.25 + r() * 0.3), v, 0.4, 0.46); for (let u = 2.9; u < 11.6; u += 0.66) add(Math.round(u * 4) % 4 ? 0 : 2, k * u, 12.05 + r() * 0.3, 0.4, 0.46); } for (let u = -10; u <= 10; u += 1) add(4, u, -6.05 + r() * 0.12, 0.55, 0.8); return out;
}
/** One of each of a few plants, for the view from the clubhouse. Trees come as a trunk and a crown, one metre across. */
export function steelGrowth(low: boolean, time: { value: number }) {
  const own = leaves(), crown = (f: number, cards: number, size: number) => broadleaf(531 + f, 'round', cards, size, LEAF[f][0], LEAF[f][1], low, { clouds: CROWN[f](rng(59 + f), low), cell: CELLS[f], bark: BARK[f], thick: THICK[f], fork: FORK[f] });
  return { tree: treeMaterial(time, 0.06, false, own), bush: treeMaterial(time, 0.5, true, own), bark: new THREE.MeshLambertMaterial({ vertexColors: true, map: furrowed() }), tint: BARK, turning, trunk: trunk(low ? 6 : 10, low ? 3 : 8), oak: crown(0, low ? 100 : 300, low ? 0.5 : 0.38), maple: crown(1, low ? 90 : 260, low ? 0.5 : 0.38),
    straw: shrub(565, 'grass', low ? 7 : 11, 1.1, ...STRAWS, undefined, { leaf: STRAW, drift: 0.42 }), green: shrub(566, 'grass', low ? 6 : 10, 1.15, ...GREENS, undefined, { leaf: FESCUE, drift: 0.3 }), red: shrub(567, 'grass', low ? 7 : 11, 0.95, ...REDS, undefined, { leaf: STEM, drift: 0.24 }), gold: shrub(568, 'grass', low ? 6 : 9, 0.95, ...GOLD, undefined, { leaf: ROD, drift: 0.3 }), aster: shrub(569, 'grass', low ? 6 : 9, 0.9, ...MAUVE, undefined, { leaf: ASTER, drift: 0.28 }), box: shrub(564, 'dome', low ? 40 : 84, low ? 0.4 : 0.28, ...BUXUS, undefined, { leaf: BOX }) };
}
