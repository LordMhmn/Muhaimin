import * as THREE from 'three';
import { LONGLEAF } from '../../../shared/houses';
import type { Course } from '../../../shared/layout';
import { pinesAt } from '../../../shared/longleaf';
import { noise2, rng } from '../../../shared/math';
import type { Quality } from '../quality';
import { border, thicket } from './Borders';
import type { Area } from './CourseLand';
import { Scatter, type Plant, type PlantKind } from './Scatter';
import { blobs, broadleaf, shrub, leafSheet, treeMaterial, type Cell, type Cloud } from './Vegetation';

/** What grows at Longleaf Sands: longleaf pines tall and well apart, turkey oaks gone red, young pines like bottle brushes, wiregrass green and in seed, coppery broomsedge, gallberry, pine seedlings and blazing star. */
type V = [number, number, number];
const N = 256, COLS = 4, ROWS = 2, cell = (x: number, y: number): Cell => [x / COLS, y / ROWS, 1 / COLS, 1 / ROWS];
const POMPON = cell(0, 0), TURKEY = cell(1, 0), HOLLY = cell(2, 0), SPIKE = cell(3, 0), WIRE = cell(0, 1), SEED = cell(1, 1), BROOM = cell(2, 1), PUFF = cell(3, 1);

let sheet: THREE.DataTexture | null = null;
/** The leaves of this course, painted once. */
function leaves(): THREE.DataTexture {
  if (sheet) return sheet; const c = document.createElement('canvas'); c.width = N * COLS; c.height = N * ROWS; const g = c.getContext('2d', { willReadFrequently: true })!, r = rng(1907); g.lineCap = 'round';
  const grey = (k: number) => { const q = Math.round(Math.max(0, Math.min(255, 255 * k))); return `rgb(${q},${q},${q})`; };
  const draw = (x: number, y: number, f: () => void) => { g.save(); g.beginPath(); g.rect(x * N + 3, y * N + 3, N - 6, N - 6); g.clip(); g.translate(x * N, y * N); f(); g.restore(); };
  /** One tuft: needles half an arm long in a ball at the end of a twig, the outer ones hanging. */
  const tuft = (X: number, Y: number, s: number, k0: number, n: number, w: number) => { for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + (r() - 0.5) * 0.2, l = s * (0.66 + r() * 0.38), k = k0 * (0.58 + 0.5 * ((i * 7) % 9) / 8), dx = Math.cos(a) * l, dy = Math.sin(a) * l; g.strokeStyle = grey(k); g.lineWidth = w; g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + dx * 0.55, Y + dy * 0.55 + s * 0.05, X + dx, Y + dy - s * 0.12); g.stroke(); } };
  draw(0, 0, () => { tuft(N * 0.5, N * 0.52, N * 0.47, 0.7, 34, 3); tuft(N * 0.5, N * 0.53, N * 0.36, 0.98, 25, 3); });
  // Turkey oak: leaves cut deep into three or four pointed fingers.
  const oak = (x: number, y: number, a: number, s: number, k: number) => { g.save(); g.translate(x, y); g.rotate(a); g.strokeStyle = grey(k); g.lineWidth = s * 0.2; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, s); g.stroke(); for (const [t, b, l] of [[0.35, 0.95, 0.55], [0.35, -0.95, 0.55], [0.66, 0.7, 0.5], [0.66, -0.7, 0.5]]) { g.lineWidth = s * 0.15; g.beginPath(); g.moveTo(0, s * t); g.lineTo(Math.sin(b) * s * l, s * t + Math.cos(b) * s * l); g.stroke(); } g.restore(); };
  draw(1, 0, () => { for (let i = 0; i < 46; i++) { const o = Math.sqrt(1 - i / 46) * 0.38 * N, a = i * 2.39996; oak(N / 2 + Math.cos(a) * o, N / 2 + Math.sin(a) * o, r() * 6.28, 34 + r() * 14, 0.5 + 0.46 * (i / 46) + (r() - 0.5) * 0.16); } });
  // Gallberry: small stiff leaves on many twigs.
  draw(2, 0, () => { for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.283 + r() * 0.4, l = N * (0.3 + r() * 0.17), x1 = N / 2 + Math.cos(a) * l, y1 = N / 2 + Math.sin(a) * l; g.strokeStyle = grey(0.4); g.lineWidth = 4; g.beginPath(); g.moveTo(N / 2, N / 2); g.lineTo(x1, y1); g.stroke(); for (let q = 0; q < 8; q++) { const t = 0.22 + q * 0.11, side = q % 2 ? 1 : -1, b = a + side * (0.95 - t * 0.35), L = 21 + r() * 7, x = N / 2 + (x1 - N / 2) * t, y = N / 2 + (y1 - N / 2) * t; g.fillStyle = grey(0.5 + t * 0.36 + (r() - 0.5) * 0.22); g.beginPath(); g.ellipse(x + Math.cos(b) * L, y + Math.sin(b) * L, L, 9.5, b, 0, 7); g.fill(); } } });
  // Blazing star: spikes of tufted flowers over narrow leaves.
  draw(3, 0, () => { for (let i = 0; i < 9; i++) { const u = ((i * 4) % 9) / 8 - 0.5, tx = N * (0.5 + u * 0.72), ty = N * (0.93 - u * u * 0.8) * (0.82 + r() * 0.16), bx = N * (0.5 + u * 0.3); g.strokeStyle = grey(0.42); g.lineWidth = 3; g.beginPath(); g.moveTo(bx, 2); g.lineTo(tx, ty); g.stroke(); for (let q = 0; q < 26; q++) { const t = 0.42 + (q / 26) * 0.58, x = bx + (tx - bx) * t, y = Math.min(N - 9, ty * t); for (let e = 0; e < 5; e++) { const a = r() * 6.28; g.strokeStyle = grey(0.7 + r() * 0.3); g.lineWidth = 2.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 9 * (1.25 - t * 0.6), y + Math.sin(a) * 6); g.stroke(); } } } });
  // Wiregrass: hundreds of hairs that rise and fall over on every side.
  draw(0, 1, () => { for (let i = 0; i < 46; i++) { const u = ((i * 19) % 46) / 45 - 0.5, h = 0.55 + r() * 0.42, over = N * h * (1 - Math.abs(u) * 0.75), tx = N * (0.5 + u * 0.98), ty = Math.max(10, over * (1 - Math.abs(u) ** 1.4 * 1.5)), bx = N * (0.5 + u * 0.14); g.strokeStyle = grey(0.42 + (i / 46) * 0.56); g.lineWidth = 2.6; g.beginPath(); g.moveTo(bx, 2); g.bezierCurveTo(bx + u * 10, over * 0.7, N * (0.5 + u * 0.55), over * 1.12, tx, ty); g.stroke(); } });
  // The same in seed: fine straight stalks with a feather at the tip.
  draw(1, 1, () => { for (let i = 0; i < 40; i++) { const u = ((i * 17) % 40) / 39 - 0.5, tx = N * (0.5 + u * 0.8), ty = N * (0.95 - u * u * 0.9) * (0.76 + r() * 0.24), bx = N * (0.5 + u * 0.2), k = 0.55 + r() * 0.4; g.strokeStyle = grey(k * 0.85); g.lineWidth = 1.7; g.beginPath(); g.moveTo(bx, 2); g.quadraticCurveTo(bx, ty * 0.6, tx, ty); g.stroke(); for (let q = 0; q < 11; q++) { const t = 0.7 + q * 0.028, x = bx + (tx - bx) * t * t, y = Math.min(N - 8, ty * t); for (const s of [-1, 1]) { g.strokeStyle = grey(k * 1.05); g.beginPath(); g.moveTo(x, y); g.lineTo(x + s * 6, y + 9); g.stroke(); } } } });
  // Broomsedge: upright brooms, thick all the way up.
  draw(2, 1, () => { for (let i = 0; i < 34; i++) { const u = ((i * 23) % 34) / 33 - 0.5, tx = N * (0.5 + u * 0.7), ty = N * (0.97 - u * u * 0.7) * (0.5 + r() * 0.5), bx = N * (0.5 + u * 0.16), k = 0.48 + (i / 34) * 0.5; g.strokeStyle = grey(k); g.lineWidth = 2.7; g.beginPath(); g.moveTo(bx, 2); g.quadraticCurveTo(bx + u * 6, ty * 0.6, tx, ty); g.stroke(); for (let q = 0; q < 6; q++) { const t = 0.4 + q * 0.1, x = bx + (tx - bx) * t * t, y = ty * t; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (q % 2 ? 7 : -7), y + 16); g.stroke(); } } });
  draw(3, 1, () => { for (const [x, y, s, k] of [[0.3, 0.32, 0.29, 0.7], [0.7, 0.36, 0.29, 0.84], [0.48, 0.68, 0.3, 1]]) tuft(N * x, N * y, N * s, k, 25, 3.2); });
  const d = g.getImageData(0, 0, c.width, c.height).data, out = new Uint8Array(d.length); for (let i = 0; i < d.length; i += 4) { const on = d[i + 3] > 8; for (let k = 0; k < 3; k++) out[i + k] = on ? d[i + k] : 170; out[i + 3] = d[i + 3]; }
  sheet = leafSheet(out, c.width, c.height, COLS, ROWS); return sheet;
}

/** Shapes of a crown about the top of its trunk, one metre across from the middle to the rim. */
const CROWN: ((r: () => number, few: boolean) => Cloud[])[] = [
  // Longleaf: few limbs, crooked and at odd heights, each with its own ball of needles and much sky between.
  (r, few) => { const l: Cloud[] = [[0.05, 1.12, 0.03, 0.3, 0.26], [-0.2, 0.92, 0.18, 0.26, 0.2]], o = r() * 6, n = few ? 7 : 12; for (let i = 0; i < n; i++) { const t = i / (n - 1), a = o + i * 2.4 + (r() - 0.5) * 0.5, y = 0.84 - t * 1.25 + (r() - 0.5) * 0.12, d = (0.42 + 0.46 * Math.sin(Math.PI * (0.2 + t * 0.62))) * (0.78 + r() * 0.36); l.push([Math.cos(a) * d, y, Math.sin(a) * d, (few ? 0.31 : 0.26) * (0.85 + r() * 0.35), 0.18]); } return l; },
  // Turkey oak: low, open and crooked.
  (r, few) => { const l: Cloud[] = [[0.08, 0.82, 0, 0.4, 0.26]], o = r() * 6, n = few ? 5 : 8; for (let i = 0; i < n; i++) { const a = o + (i / n) * 6.283 + (r() - 0.5) * 0.4, k = 0.5 + r() * 0.3; l.push([Math.cos(a) * k, 0.1 + r() * 0.5, Math.sin(a) * k, 0.33 * (0.85 + r() * 0.4), 0.24]); } return l; },
  // A young pine: one stem, and a brush of needles at every joint of it.
  (r, few) => { const l: Cloud[] = [[0, 0.9, 0, 0.44, 0.34]]; for (let i = 0; i < (few ? 2 : 4); i++) { const a = r() * 6.28, y = 0.4 - i * 0.42; l.push([Math.cos(a) * 0.34, y, Math.sin(a) * 0.34, 0.44, 0.26], [-Math.cos(a) * 0.34, y - 0.12, -Math.sin(a) * 0.34, 0.44, 0.26]); } return l; },
];
const PLAIN: Cloud[][] = [
  [[0, 1.0, 0, 0.36, 0.26], [0.46, 0.52, 0.2, 0.36, 0.17], [-0.48, 0.34, 0.12, 0.36, 0.17], [0.04, 0.14, -0.52, 0.36, 0.17], [0.16, -0.2, 0.42, 0.32, 0.14]],
  [[0, 0.7, 0, 0.5, 0.28], [0.44, 0.3, 0.2, 0.42, 0.24], [-0.44, 0.26, 0.2, 0.42, 0.24], [0, 0.28, -0.48, 0.42, 0.24]], [[0, 0.8, 0, 0.5, 0.36], [0, 0.1, 0, 0.6, 0.34], [0, -0.5, 0, 0.6, 0.3]],
];
const LEAF: [V, V][] = [[[0.050, 0.078, 0.030], [0.190, 0.232, 0.080]], [[0.090, 0.050, 0.022], [0.330, 0.150, 0.048]], [[0.056, 0.100, 0.030], [0.200, 0.290, 0.086]]];
const CELLS = [PUFF, TURKEY, POMPON], BARK: V[] = [[0.285, 0.165, 0.105], [0.150, 0.128, 0.105], [0.250, 0.170, 0.115]], TALL = [1.12, 1, 1.7], THICK = [0.019, 0.026, 0.03], FORK = [0.42, 0.5, 0.2];
const WIREGRASS: [V, V] = [[0.185, 0.190, 0.078], [0.430, 0.395, 0.185]], BROOMSEDGE: [V, V] = [[0.260, 0.170, 0.085], [0.600, 0.375, 0.185]], GALL: [V, V] = [[0.036, 0.060, 0.026], [0.115, 0.158, 0.060]], SEEDED: [V, V] = [[0.255, 0.225, 0.100], [0.660, 0.540, 0.290]], GRASSY: [V, V] = [[0.060, 0.110, 0.032], [0.215, 0.310, 0.092]], STAR: [V, V] = [[0.130, 0.165, 0.075], [0.560, 0.260, 0.560]];

/** Bark in broad flat plates, one over another, with dark cracks between. */
let plates: THREE.CanvasTexture | null = null;
function platy(): THREE.CanvasTexture {
  if (plates) return plates; const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d')!, r = rng(77); g.fillStyle = '#7d6c60'; g.fillRect(0, 0, n, n);
  for (let j = 0; j < 9; j++) for (let i = 0; i < 6; i++) { const w = n / 6, h = n / 9, x = (i + (j % 2) * 0.5 + (r() - 0.5) * 0.3) * w, y = (j + (r() - 0.5) * 0.3) * h, a = w * (0.92 + r() * 0.24), b = h * (0.98 + r() * 0.4), k = 188 + r() * 60, bend = [r(), r(), r(), r()].map((v) => (v - 0.5) * 9); for (const ox of [0, -n]) for (const oy of [0, -n, n]) { g.save(); g.translate(x + ox, y + oy); for (const [m, e] of [[0, 0.8], [1.6, 1]]) { g.fillStyle = `rgb(${k * e},${k * e * 0.985},${k * e * 0.97})`; g.beginPath(); g.moveTo(3 + m, 3 + bend[0] + m); g.quadraticCurveTo(a / 2, bend[1], a - m, 4 + bend[2] + m); g.quadraticCurveTo(a + bend[3] * 0.4 - m, b / 2, a - 3 - m, b - 3 - m); g.quadraticCurveTo(a / 2, b + bend[0] * 0.5 - m, 3 + m, b - 4 - m); g.closePath(); g.fill(); } g.restore(); } }
  plates = new THREE.CanvasTexture(c); plates.colorSpace = THREE.SRGBColorSpace; plates.wrapS = plates.wrapT = THREE.RepeatWrapping; plates.anisotropy = 4; return plates;
}
/** A trunk one metre high and across: broad plates of orange bark with dark seams between them, black at the foot from old fires. */
function trunk(sides: number, rings: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.62, 1, 1, sides, rings, true).translate(0, 0.5, 0); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 7); const p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)), f = 1 + 0.34 * Math.exp(-y * 26), k = 1.12 * (0.88 + 0.24 * y) * (1 + Math.sin(a * 3 + y * 9) * 0.05), burnt = Math.max(0, 1 - y * 14); p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f); col.set([k * (1 - burnt * 0.62), k * (1 - burnt * 0.55), k * (1 - burnt * 0.48)], i * 3); }
  g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}

export function longleafPlants(course: Course, area: Area, q: Quality, time: { value: number }): Scatter {
  const { TREES, BUSHES, edgeOf, groundHeight, poolAt } = course, low = q.level === 'low', r = rng(1908), own = leaves(), tree = treeMaterial(time, 0.08, false, own), bush = treeMaterial(time, 0.55, true, own), bark = new THREE.MeshLambertMaterial({ vertexColors: true, map: platy() });
  const tint = (t: number): V => [0.80 + t * 0.46, 0.86 + t * 0.30, 0.90 + t * 0.12], hue = (x: number, z: number) => Math.max(0, Math.min(1, 0.45 + noise2(x * 0.015 + 3, z * 0.015) * 0.5 + (r() - 0.5) * 0.6)), lists: Plant[][] = Array.from({ length: 13 }, () => []);
  for (const t of TREES) {
    const f = t.form!, s = t.crown!, k = 0.88 + r() * 0.3; lists[0].push({ x: t.x, y: t.y - 0.25, z: t.z, sx: t.r!, sy: t.height + 0.25 + s * [0.85, 0.35, 1.3][f], sz: t.r!, turn: t.spin, tint: BARK[f], lean: [t.leanX, t.leanZ] });
    const red = noise2(t.x * 0.08 + 7, t.z * 0.08); lists[1 + f].push({ x: t.x + t.leanX, y: t.y + t.height, z: t.z + t.leanZ, sx: s, sy: s * k * TALL[f], sz: s * (0.9 + r() * 0.2), turn: t.spin, tint: f === 1 ? [0.75 + r() * 0.5, 0.8 + Math.max(0, red) * 1.1, 0.9] : tint(hue(t.x, t.z)) });
  }
  for (const b of BUSHES) { const t = b.kind === 3 || b.kind === 0 ? 0.35 + b.tint * 0.65 : b.tint; lists[4 + b.kind].push({ x: b.x, y: b.y, z: b.z, sx: b.s, sy: b.h, sz: b.s, turn: b.turn, tint: tint(t) }); if (b.kind !== 2 && !low) { const p = lists[4 + b.kind], l = p[p.length - 1]; l.sx *= 1.3; l.sz *= 1.3; l.sy *= 1.12; } }
  // Every tuft on the sand has smaller ones seeded round it, too low to matter to a ball.
  if (!low) for (const b of BUSHES) { if (b.kind === 2 || b.kind === 4) continue; for (let i = r() < 0.55 ? 2 : 1; i--; ) { const a = r() * 6.28, o = 0.7 + r() * 1.5, x = b.x + Math.cos(a) * o, z = b.z + Math.sin(a) * o, s = b.s * (0.5 + r() * 0.35); if (course.layout(x, -z).fairway < 0.7 || course.pathSdf(x, -z) < 0.5 || course.bunkerSdf(x, -z) < 0.5 || course.greenSdf(x, -z) < 2 || course.teeSdf(x, -z) < 0.8) continue; lists[4 + (r() < 0.6 ? 0 : b.kind)].push({ x, y: groundHeight(x, z) - 0.03, z, sx: s * 1.35, sy: s * (0.75 + r() * 0.4), sz: s * 1.35, turn: r() * 6.28, tint: tint(0.3 + r() * 0.7) }); } }
  for (const { kind, plant } of longleafBeds()) lists[4 + kind].push(plant);
  const back = (x: number, z: number, s: number, h: number) => { const y = groundHeight(x, z); lists[10].push({ x, y: y + h, z, sx: s, sy: s * (0.95 + r() * 0.5), sz: s, turn: r() * 6.28, tint: tint(hue(x, z)) }); lists[11].push({ x, y: y - 0.3, z, sx: 0.24, sy: h + s * 0.8, sz: 0.24, turn: 0, tint: BARK[0] }); };
  const dry = (x: number, z: number, m: number) => { const w = poolAt(x, -z); return !w || w.sdf > m; };
  // The grounds end in gallberry and broomsedge, waist high, with the pines going on behind.
  thicket(border(course, 1.6, 1.4), 73, (_r, k) => { const x = r(); return { list: lists[k > 0.5 || x < 0.6 ? 6 : 5], s: 0.9 + r() * 0.5, h: 0.8 + r() * 0.7, out: r() * 0.9, tint: tint(r()) }; });
  for (const [out, every] of [[5, 6.5], [11, 7], [18, 8.5]]) for (const p of border(course, every, out)) { if (r() < 0.16) continue; const j = (r() - 0.5) * 5, x = p.x + p.oz * j, z = p.z - p.ox * j; if (!dry(x, z, 1.6) || LONGLEAF.inView(x, z)) continue; if (r() < 0.16) lists[12].push({ x, y: groundHeight(x, z) + 3 + r() * 1.5, z, sx: 2 + r(), sy: 2 + r(), sz: 2 + r(), turn: r() * 6, tint: [0.8 + r() * 0.4, 0.8 + r() * 0.6, 0.9] }); else back(x, z, 2.8 + r() * 1.3, 14 + r() * 9); }
  // The woods going on over the hills.
  const want = 3400 * q.canopy;
  for (let i = 0, n = 0; n < want && i < want * 8; i++) {
    const x = area.x0 - 210 + r() * (area.x1 - area.x0 + 420), d = area.d0 - 210 + r() * (area.d1 - area.d0 + 420), e = edgeOf(x, d); if (e < 19 || (e > 120 && r() < 0.45)) continue; if (pinesAt(x, d) > 0 && noise2(x * 0.011 + 4, d * 0.011) < -0.34) continue; if (!dry(x, -d, 3) || LONGLEAF.inView(x, -d)) continue; n++;
    const far = e >= 130, s = 2.9 + r() * 1.7; if (far) lists[10].push({ x, y: groundHeight(x, -d) + s * 2.6, z: -d, sx: s * 1.6, sy: s * (1.7 + r() * 1.1), sz: s * 1.6, turn: r() * 6.28, tint: tint(hue(x, -d)) }); else back(x, -d, s, 12 + r() * 11);
  }
  const near = { low: 24, medium: 36, high: 55 }[q.level], beyond = { low: 50, medium: 115, high: 300 }[q.level];
  const crown = (f: number, i: number, cards: number, size: number): PlantKind => {
    const wood = i >= 10, make = (few: boolean, c: number, z: number) => broadleaf(431 + f, 'round', c, z, LEAF[f][0], LEAF[f][1], few, { clouds: CROWN[f](rng(49 + f), few), cell: CELLS[f], bark: BARK[f], thick: THICK[f], fork: FORK[f], heart: few || f === 1 ? 0.75 : 0.35 }), far = make(true, wood ? 34 : low ? 46 : 80, wood ? 0.56 : low ? 0.52 : 0.46);
    return { near: wood ? far : make(false, low ? Math.round(cards * 0.55) : cards, low ? size * 1.25 : size), far, material: tree, plants: lists[i], detail: wood ? 0 : near, reach: wood ? 1900 : 1500, last: { shape: broadleaf(441 + i, 'round', low ? 13 : 16, 0.68, LEAF[f][0], LEAF[f][1], true, { clouds: PLAIN[f].slice(0, low ? 4 : 5), cell: CELLS[f], bark: BARK[f], thick: 0, bare: true }), beyond: wood ? beyond * 0.6 : beyond } };
  };
  const plant = (i: number, a: THREE.BufferGeometry, b: THREE.BufferGeometry, c?: [V, V], reach = { low: 95, medium: 180, high: 280 }[q.level]): PlantKind => ({ near: a, far: b, material: bush, plants: lists[4 + i], detail: near * 0.7, reach, shades: false, last: c && { shape: blobs(471 + i, 'bush', c[0], c[1]), beyond: { low: 32, medium: 55, high: 120 }[q.level] } });
  const tuft = (seed: number, n: number, wide: number, [base, tip]: [V, V], leaf: Cell, drift?: number): [THREE.BufferGeometry, THREE.BufferGeometry] => [shrub(seed, 'grass', low ? Math.ceil(n * 0.6) : n, wide, base, tip, undefined, { leaf, drift }), shrub(seed, 'grass', low ? 5 : 7, wide * 1.3, base, tip, undefined, { leaf, drift: drift && drift * 1.15 })];
  return new Scatter([
    { near: trunk(9, 10), far: trunk(5, 1), material: bark, plants: lists[0], detail: near, reach: 700 },
    crown(0, 1, 380, 0.36), crown(1, 2, 260, 0.34), crown(2, 3, 110, 0.62),
    plant(0, ...tuft(465, 10, 1.15, WIREGRASS, WIRE), undefined, { low: 110, medium: 210, high: 330 }[q.level]), plant(1, ...tuft(466, 13, 0.95, BROOMSEDGE, BROOM, 0.3)),
    plant(2, shrub(464, 'dome', low ? 46 : 84, low ? 0.38 : 0.3, ...GALL, undefined, { leaf: HOLLY }), shrub(464, 'dome', 22, 0.52, ...GALL, undefined, { leaf: HOLLY }), [[0.04, 0.066, 0.028], [0.105, 0.142, 0.052]], { low: 120, medium: 220, high: 340 }[q.level]),
    plant(3, ...tuft(467, 12, 1.0, SEEDED, SEED, 0.26), undefined, { low: 110, medium: 210, high: 330 }[q.level]), plant(4, ...tuft(468, 9, 1.2, GRASSY, WIRE)), plant(5, ...tuft(469, 9, 0.8, STAR, SPIKE, 0.22)),
    crown(0, 10, 0, 0.5), { near: trunk(4, 1), far: trunk(4, 1), material: bark, plants: lists[11], detail: 0, reach: { low: 260, medium: 420, high: 700 }[q.level], shades: false }, crown(1, 12, 0, 0.5),
  ]);
}

/** Round the clubhouse: clipped gallberry along the walls, wiregrass and blazing star before the porch and in the pots. */
export function longleafBeds(): { kind: number; plant: Plant }[] {
  const H = LONGLEAF, r = rng(1909), out: ReturnType<typeof longleafBeds> = [], add = (kind: number, u: number, v: number, s: number, h = s, y = -0.03) => { const p = H.fromHouse(u, v), t = r(); out.push({ kind, plant: { x: p.x, z: p.z, y: H.ground + y, sx: s, sy: h, sz: s, turn: r() * 6.28, tint: [0.84 + t * 0.34, 0.88 + t * 0.22, 0.86 + t * 0.2] } }); };
  for (const f of H.fittings) if (f.kind === 'urn') add(f.up ? 4 : 5, f.u, f.v, 0.3, 0.46, (f.up ? H.up : H.low) + 0.5);
  for (const k of [-1, 1]) { for (let v = -5; v < 1; v += 0.95) if (v < -3.4 || v > -0.9) add(2, k * 9.75, v, 0.5 + r() * 0.1, 0.62); for (let v = 5; v < 11.2; v += 0.72) add(Math.round(v * 3) % 3 ? 0 : 5, k * (11.2 + r() * 0.25), v, 0.42, 0.42); for (let u = 2.9; u < 10.8; u += 0.75) add(Math.round(u * 4) % 4 ? 3 : 0, k * u, 12.0 + r() * 0.25, 0.42, 0.46); } for (let u = -9; u <= 9; u += 1) add(2, u, -6.05 + r() * 0.15, 0.6, 0.8); return out;
}
/** One of each of a few plants, for the view from the clubhouse. Trees come as a trunk and a crown, one metre across. */
export function longleafGrowth(low: boolean, time: { value: number }) {
  const own = leaves(), crown = (f: number, cards: number, size: number) => broadleaf(431 + f, 'round', cards, size, LEAF[f][0], LEAF[f][1], low, { clouds: CROWN[f](rng(49 + f), low), cell: CELLS[f], bark: BARK[f], thick: THICK[f], fork: FORK[f], heart: f === 1 ? 0.75 : 0.35 });
  return { tree: treeMaterial(time, 0.07, false, own), bush: treeMaterial(time, 0.5, true, own), bark: new THREE.MeshLambertMaterial({ vertexColors: true, map: platy() }), tint: BARK, trunk: trunk(low ? 6 : 9, low ? 4 : 10), pine: crown(0, low ? 90 : 240, low ? 0.52 : 0.4), oak: crown(1, low ? 80 : 190, low ? 0.46 : 0.36), young: crown(2, low ? 50 : 100, 0.64),
    wire: shrub(465, 'grass', low ? 7 : 10, 1.15, ...WIREGRASS, undefined, { leaf: WIRE }), seed: shrub(467, 'grass', low ? 7 : 11, 1, ...SEEDED, undefined, { leaf: SEED, drift: 0.14 }), broom: shrub(466, 'grass', low ? 7 : 11, 0.9, ...BROOMSEDGE, undefined, { leaf: BROOM, drift: 0.16 }), star: shrub(469, 'grass', low ? 6 : 9, 0.8, ...STAR, undefined, { leaf: SPIKE, drift: 0.22 }) };
}
