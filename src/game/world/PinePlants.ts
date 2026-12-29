import { border, thicket } from './Borders';
import { pinePlants as byTheHouse } from './PineHouse';
import * as THREE from 'three';
import type { Course } from '../../../shared/layout';
import { woodAt } from '../../../shared/magnolia';
import { noise2, rng } from '../../../shared/math';
import type { Quality } from '../quality';
import type { Area } from './CourseLand';
import { Scatter, type Plant, type PlantKind } from './Scatter';
import { blobs, broadleaf, shrub, treeMaterial, type Cell, type Cloud } from './Vegetation';

/** What grows at Magnolia National: tall loblolly pines, dogwoods, magnolias, great oaks, banks of azaleas, camellias, wiregrass and juniper. None of it grows on the other courses. */
type V = [number, number, number];
const N = 256, COLS = 4, ROWS = 2, cell = (x: number, y: number): Cell => [x / COLS, y / ROWS, 1 / COLS, 1 / ROWS];
const TUFTS = cell(0, 0), PETALS = cell(1, 0), PADDLES = cell(2, 0), LOBES = cell(3, 0), BLADES = cell(0, 1), BLOOM = cell(1, 1), GLOSS = cell(2, 1), PLUME = cell(3, 1);

let sheet: THREE.DataTexture | null = null;
/** The leaves of this course, painted once. */
function leaves(): THREE.DataTexture {
  if (sheet) return sheet; const c = document.createElement('canvas'); c.width = N * COLS; c.height = N * ROWS; const g = c.getContext('2d', { willReadFrequently: true })!, r = rng(733); g.lineCap = 'round';
  const grey = (k: number) => { const q = Math.round(Math.max(0, Math.min(255, 255 * k))); return `rgb(${q},${q},${q})`; };
  const draw = (x: number, y: number, f: () => void) => { g.save(); g.beginPath(); g.rect(x * N + 3, y * N + 3, N - 6, N - 6); g.clip(); g.translate(x * N, y * N); f(); g.restore(); };
  // Loblolly: loose starbursts of very long needles that droop at the ends, with air between them.
  draw(0, 0, () => { const at: [number, number, number][] = []; for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.3; at.push([0.5 + Math.cos(a) * 0.27, 0.5 + Math.sin(a) * 0.27, 0.98]); } for (let i = 0; i < 3; i++) { const a = i * 2.09; at.push([0.5 + Math.cos(a) * 0.1, 0.5 + Math.sin(a) * 0.1, 1.05]); }
    at.forEach(([x, y, s], n) => { for (let i = 0; i < 34; i++) { const a = (i / 34) * 6.283 + r() * 0.16, l = N * 0.19 * s * (0.75 + r() * 0.35), X = x * N, Y = y * N; g.strokeStyle = grey(0.46 + (n / 9) * 0.34 + (i % 3) * 0.1); g.lineWidth = 2.6; g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + Math.cos(a) * l * 0.6, Y + Math.sin(a) * l * 0.6 + 3, X + Math.cos(a) * l, Y + Math.sin(a) * l + 7); g.stroke(); } }); });
  // Dogwood: four broad notched petals round a small green eye.
  const flower = (x: number, y: number, s: number, a: number, k: number) => { for (let p = 0; p < 4; p++) { const b = a + p * 1.571; g.save(); g.translate(x, y); g.rotate(b); g.fillStyle = grey(k * (p % 2 ? 1 : 0.92)); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(s * 0.35, -s * 0.72, s * 1.02, -s * 0.55, s * 0.96, -s * 0.08); g.lineTo(s * 0.86, 0); g.lineTo(s * 0.96, s * 0.08); g.bezierCurveTo(s * 1.02, s * 0.55, s * 0.35, s * 0.72, 0, 0); g.fill(); g.restore(); } g.fillStyle = grey(0.42); g.beginPath(); g.arc(x, y, s * 0.13, 0, 7); g.fill(); };
  draw(1, 0, () => { for (let i = 0; i < 34; i++) { const o = Math.sqrt(1 - i / 34) * 0.39 * N, a = i * 2.39996; flower(N / 2 + Math.cos(a) * o, N / 2 + Math.sin(a) * o, 25 + r() * 7, r() * 1.57, 0.66 + 0.34 * (i / 34)); } });
  const leaf = (x: number, y: number, a: number, l: number, w: number, k: number, shine: number) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = grey(k); g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(-l * 0.1, -w * 1.5, l, 0); g.quadraticCurveTo(-l * 0.1, w * 1.5, -l, 0); g.fill(); g.strokeStyle = grey(k * shine); g.lineWidth = Math.max(1.4, w * 0.16); g.beginPath(); g.moveTo(-l * 0.9, 0); g.lineTo(l * 0.9, 0); g.stroke(); g.restore(); };
  const heap = (n: number, l: number, w: number, reach: number, shine: number) => { for (let i = 0; i < n; i++) { const o = Math.sqrt(1 - i / n) * reach * N * (0.86 + r() * 0.2), a = i * 2.39996; leaf(N / 2 + Math.cos(a) * o, N / 2 + Math.sin(a) * o, a + (r() - 0.5) * 1.3, l * (0.8 + r() * 0.4), w * (0.85 + r() * 0.3), 0.46 + 0.44 * (i / n) + (r() - 0.5) * 0.2, shine); } };
  draw(2, 0, () => { heap(46, 37, 13, 0.37, 1.5); for (const [x, y] of [[0.34, 0.4], [0.66, 0.62]]) for (let p = 0; p < 9; p++) { const a = p * 0.7; g.fillStyle = grey(p % 2 ? 1 : 0.94); g.beginPath(); g.ellipse(x * N + Math.cos(a) * 11, y * N + Math.sin(a) * 11, 15, 8, a, 0, 7); g.fill(); } });
  draw(3, 0, () => { for (let i = 0; i < 84; i++) { const o = Math.sqrt(1 - i / 84) * 0.4 * N, a = i * 2.39996, x = N / 2 + Math.cos(a) * o, y = N / 2 + Math.sin(a) * o, k = 0.5 + 0.42 * (i / 84) + (r() - 0.5) * 0.16, b = r() * 6.28; g.fillStyle = grey(k); for (let q = -2; q <= 2; q++) { g.beginPath(); g.ellipse(x + Math.cos(b) * q * 6.5, y + Math.sin(b) * q * 6.5, 6.2, 10 - Math.abs(q) * 1.6, b, 0, 7); g.fill(); } } });
  // Wiregrass: a fountain of fine blades.
  draw(0, 1, () => { for (let i = 0; i < 74; i++) { const u = ((i * 31) % 74) / 73 - 0.5, tx = N * (0.5 + u * 0.98), ty = N * (0.95 - Math.abs(u) ** 1.4 * 1.25 - r() * 0.16), bx = N * (0.5 + u * 0.1); g.strokeStyle = grey(0.5 + (i / 74) * 0.48); g.lineWidth = 2.5; g.beginPath(); g.moveTo(bx, 3); g.quadraticCurveTo(bx + u * N * 0.12, Math.max(24, ty * 1.16), tx, Math.max(12, ty)); g.stroke(); } });
  // Azalea: open five-petalled trumpets so close together that no leaf shows.
  draw(1, 1, () => { for (let i = 0; i < 46; i++) { const o = Math.sqrt(1 - i / 46) * 0.4 * N * (0.72 + r() * 0.36), a = i * 2.39996, x = N / 2 + Math.cos(a) * o, y = N / 2 + Math.sin(a) * o, s = 21 + r() * 7, b = r() * 6, k = (0.6 + 0.4 * (i / 46)) * (0.84 + r() * 0.2); for (let p = 0; p < 5; p++) { const q = b + p * 1.2566; g.fillStyle = grey(k * (p % 2 ? 1 : 0.9)); g.beginPath(); g.ellipse(x + Math.cos(q) * s * 0.55, y + Math.sin(q) * s * 0.55, s * 0.58, s * 0.4, q, 0, 7); g.fill(); } g.fillStyle = grey(k * 0.55); g.beginPath(); g.arc(x, y, s * 0.17, 0, 7); g.fill(); } });
  draw(2, 1, () => heap(104, 19, 9, 0.4, 1.45));
  // Juniper: feathery plumes all lying one way.
  draw(3, 1, () => { for (let i = 0; i < 26; i++) { const o = Math.sqrt(1 - i / 26) * 0.36 * N, a = i * 2.39996, x = N / 2 + Math.cos(a) * o, y = N / 2 + Math.sin(a) * o, k = 0.5 + 0.44 * (i / 26); for (let q = 0; q < 9; q++) { const u = q / 8, X = x + (u - 0.5) * 66, Y = y + Math.sin(u * 3) * 5; for (const s of [-1, 1]) { g.strokeStyle = grey(k * (0.8 + u * 0.3)); g.lineWidth = 4.2; g.beginPath(); g.moveTo(X, Y); g.lineTo(X + 13, Y + s * 15 * (1 - u * 0.75)); g.stroke(); } } } });
  const d = g.getImageData(0, 0, c.width, c.height).data, out = new Uint8Array(d.length); for (let i = 0; i < d.length; i += 4) { const on = d[i + 3] > 8; for (let k = 0; k < 3; k++) out[i + k] = on ? d[i + k] : 170; out[i + 3] = d[i + 3]; }
  sheet = new THREE.DataTexture(out, c.width, c.height); sheet.colorSpace = THREE.SRGBColorSpace; sheet.generateMipmaps = true; sheet.minFilter = THREE.LinearMipmapLinearFilter; sheet.magFilter = THREE.LinearFilter; sheet.anisotropy = 4; sheet.needsUpdate = true; return sheet;
}

/** Shapes of a crown about the top of its trunk, one metre across from the middle to the rim. */
const CROWN: ((r: () => number, few: boolean) => Cloud[])[] = [
  // Loblolly: separate plates of needles on short limbs, sparse below and closing to a rounded top.
  (r, few) => { const l: Cloud[] = [[0.03, 1.0, -0.02, 0.36, 0.13]], o = r() * 6; const ring = (n: number, d: number, y: number, w: number, h: number) => { for (let i = 0; i < n; i++) { const a = o + y * 4 + (i / n) * 6.283 + (r() - 0.5) * 0.8, k = d * (0.78 + r() * 0.4); l.push([Math.cos(a) * k, y + (r() - 0.5) * 0.16, Math.sin(a) * k, w * (0.84 + r() * 0.32), h * (0.85 + r() * 0.3)]); } };
    ring(few ? 3 : 4, 0.4, 0.72, 0.31, 0.085); ring(few ? 3 : 5, 0.66, 0.3, 0.29, 0.07); ring(few ? 2 : 4, 0.72, -0.12, 0.26, 0.06); if (!few) ring(3, 0.58, -0.56, 0.2, 0.05); return l; },
  // Dogwood: level layers, like shelves of blossom.
  (r, few) => { const l: Cloud[] = [[0, 0.62, 0, 0.42, 0.12]], o = r() * 6; const ring = (n: number, d: number, y: number, w: number) => { for (let i = 0; i < n; i++) { const a = o + y * 7 + (i / n) * 6.283; l.push([Math.cos(a) * d, y + (r() - 0.5) * 0.12, Math.sin(a) * d, w * (0.85 + r() * 0.3), 0.1 + r() * 0.03]); } }; ring(few ? 3 : 5, 0.52, 0.34, 0.4); ring(few ? 3 : 6, 0.68, 0.02, 0.36); return l; },
  // Magnolia: a dense dark cone right down to the straw.
  (r, few) => { const l: Cloud[] = [[0, 1.32, 0, 0.26, 0.26]], o = r() * 6; const ring = (n: number, d: number, y: number, w: number, h: number) => { for (let i = 0; i < n; i++) { const a = o + y * 5 + (i / n) * 6.283; l.push([Math.cos(a) * d, y + (r() - 0.5) * 0.14, Math.sin(a) * d, w * (0.9 + r() * 0.2), h]); } }; ring(3, 0.2, 0.9, 0.36, 0.3); ring(few ? 3 : 4, 0.4, 0.34, 0.44, 0.34); ring(few ? 4 : 5, 0.56, -0.3, 0.46, 0.36); ring(few ? 4 : 6, 0.64, -0.95, 0.46, 0.36); return l; },
  // Oak: a huge low dome on limbs that reach out level.
  (r, few) => { const l: Cloud[] = [[0, 0.52, 0, 0.44, 0.24]], o = r() * 6, n = few ? 6 : 9; for (let i = 0; i < n; i++) { const a = o + (i / n) * 6.283, k = 0.7 + r() * 0.12; l.push([Math.cos(a) * k, (r() - 0.5) * 0.2 + 0.02, Math.sin(a) * k, 0.32 * (0.85 + r() * 0.3), 0.18]); } for (let i = 0; i < (few ? 3 : 6); i++) { const a = o + i * 1.05 + 0.5; l.push([Math.cos(a) * 0.4, 0.34 + (r() - 0.5) * 0.12, Math.sin(a) * 0.4, 0.36, 0.2]); } return l; },
  // An old loblolly: the crown has broken open into a few heavy, crooked arms, flat on top.
  (r, few) => { const l: Cloud[] = [[0.1, 0.92, 0.05, 0.34, 0.11]], o = r() * 6, arm = (a: number, d: number, y: number, w: number, h: number) => l.push([Math.cos(o + a) * d, y + (r() - 0.5) * 0.1, Math.sin(o + a) * d, w * (0.88 + r() * 0.24), h]);
    arm(0, 0.52, 0.72, 0.34, 0.1); arm(2.2, 0.46, 0.76, 0.32, 0.1); arm(4.1, 0.74, 0.46, 0.36, 0.1); arm(1.1, 0.78, 0.34, 0.3, 0.085); arm(5.4, 0.6, 0.12, 0.3, 0.08); if (few) return l; arm(3.0, 0.84, 0.3, 0.26, 0.075); arm(2.4, 0.5, -0.06, 0.24, 0.07); arm(4.7, 0.34, 0.62, 0.3, 0.09); arm(0.5, 0.36, -0.36, 0.2, 0.055); arm(3.6, 0.44, 0.86, 0.28, 0.085); return l; },
  // A young one: a full green spire, branches nearly to the straw.
  (r, few) => { const l: Cloud[] = [[0, 1.22, 0, 0.17, 0.16]], o = r() * 6, ring = (n: number, d: number, y: number, w: number, h: number) => { for (let i = 0; i < n; i++) { const a = o + y * 4 + (i / n) * 6.283; l.push([Math.cos(a) * d, y + (r() - 0.5) * 0.12, Math.sin(a) * d, w * (0.85 + r() * 0.3), h]); } };
    ring(few ? 2 : 3, 0.2, 0.86, 0.26, 0.14); ring(3, 0.38, 0.42, 0.34, 0.13); ring(few ? 3 : 5, 0.54, -0.06, 0.36, 0.13); if (!few) ring(5, 0.62, -0.54, 0.34, 0.11); return l; },
];
/** The same shapes in the fewest masses, for far off. */
const PLAIN: Cloud[][] = [
  [[0.03, 0.96, 0, 0.36, 0.16], [0.36, 0.64, 0.2, 0.38, 0.14], [-0.36, 0.6, 0.12, 0.38, 0.14], [0.04, 0.56, -0.42, 0.37, 0.14], [0.34, 0.16, -0.2, 0.4, 0.12]],
  [[0, 0.58, 0, 0.48, 0.15], [0.42, 0.24, 0.24, 0.46, 0.13], [-0.42, 0.22, 0.16, 0.46, 0.13], [0.04, 0.2, -0.46, 0.46, 0.13], [0, 0.02, 0.1, 0.72, 0.12]],
  [[0, 1.2, 0, 0.3, 0.36], [0, 0.72, 0.1, 0.5, 0.44], [0.2, 0.1, -0.12, 0.68, 0.5], [-0.2, 0.0, 0.14, 0.7, 0.5], [0, -0.66, 0, 0.9, 0.5]],
  [[0, 0.46, 0, 0.56, 0.28], [0.52, 0.1, 0.22, 0.44, 0.24], [-0.5, 0.06, 0.26, 0.44, 0.24], [0.02, 0.08, -0.58, 0.46, 0.24], [0, 0.04, 0.62, 0.42, 0.22]],
  [[0.1, 0.92, 0.04, 0.34, 0.13], [0.46, 0.7, 0.16, 0.38, 0.12], [-0.34, 0.76, 0.3, 0.36, 0.12], [-0.42, 0.42, -0.5, 0.4, 0.12], [0.5, 0.32, -0.52, 0.36, 0.11], [0.3, 0.1, 0.52, 0.34, 0.1]],
  [[0, 1.16, 0, 0.2, 0.26], [0.06, 0.74, 0, 0.36, 0.26], [0, 0.26, 0.06, 0.54, 0.28], [-0.05, -0.22, 0, 0.72, 0.28], [0, -0.6, 0, 0.8, 0.22]],
];
const LEAF: [V, V][] = [[[0.036, 0.074, 0.03], [0.125, 0.19, 0.062]], [[0.46, 0.48, 0.38], [0.9, 0.9, 0.84]], [[0.018, 0.05, 0.02], [0.062, 0.122, 0.04]], [[0.036, 0.078, 0.024], [0.112, 0.178, 0.05]]];
const CELLS = [TUFTS, PETALS, PADDLES, LOBES], BARK: V[] = [[0.17, 0.112, 0.08], [0.17, 0.15, 0.13], [0.24, 0.225, 0.2], [0.15, 0.135, 0.115]], TALL = [1.62, 1, 1.35, 0.95], THICK = [0.013, 0.036, 0.034, 0.04], FORK = [0.3, 0.7, 0.3, 0.75];

/** A trunk one metre high and across: straight, with plates of bark. */
function trunk(sides: number, rings: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.58, 1, 1, sides, rings, true).translate(0, 0.5, 0); g.deleteAttribute('uv'); const p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)), f = 1 + 0.42 * Math.exp(-y * 26), k = (0.72 + 0.42 * Math.abs(Math.sin(a * 4 + Math.floor(y * 19) * 1.7))) * (0.82 + 0.34 * y); p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f); col.set([k * (1 + y * 0.12), k, k * (1 - y * 0.1)], i * 3); }
  g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}

export function pinePlants(course: Course, area: Area, q: Quality, time: { value: number }): Scatter {
  const { TREES, BUSHES, edgeOf, groundHeight, poolAt } = course;
  const low = q.level === 'low', r = rng(4021), own = leaves(), tree = treeMaterial(time, 0.07, false, own), bush = treeMaterial(time, 0.45, true, own), bark = new THREE.MeshLambertMaterial({ vertexColors: true });
  /** From blue-green to yellow-green: a whole stand leans one way, each tree a little further. */
  const tint = (t: number): V => [0.74 + t * 0.62, 0.84 + t * 0.36, 0.94 + t * 0.06], hue = (x: number, z: number) => Math.max(0, Math.min(1, 0.45 + noise2(x * 0.014 + 3, z * 0.014) * 0.5 + (r() - 0.5) * 0.65)), blossom = (t: number): V => (t < 0.68 ? [0.96, 0.98, 0.98] : [1, 0.52 + t * 0.12, 0.66]), lists: Plant[][] = Array.from({ length: 15 }, () => []);
  for (const t of TREES) {
    const f = t.form!, s = t.crown!, shape = f ? 1 + f : t.height < 9.5 ? 14 : t.height > 21 && r() < 0.6 ? 13 : 1, k = 0.84 + r() * 0.36; lists[0].push({ x: t.x, y: t.y - 0.3, z: t.z, sx: t.r!, sy: t.height + 0.3 + s * (f ? 0.1 : shape === 13 ? 0.8 : 0.95), sz: t.r!, turn: 0, tint: BARK[f], lean: [t.leanX, t.leanZ] });
    lists[shape].push({ x: t.x + t.leanX, y: t.y + t.height, z: t.z + t.leanZ, sx: s, sy: s * k * (shape === 13 ? 1.2 : shape === 14 ? 1.8 : TALL[f]), sz: s * (0.92 + r() * 0.16), turn: t.spin, tint: f === 1 ? blossom(r()) : f === 3 ? [1 + r() * 0.5, 1.02 + r() * 0.22, 0.8] : tint(hue(t.x, t.z)) });
  }
  for (const b of BUSHES) lists[5 + b.kind].push({ x: b.x, y: b.y, z: b.z, sx: b.s, sy: b.h, sz: b.s, turn: b.turn, tint: tint(b.tint) });
  for (const { kind, plant } of byTheHouse()) lists[5 + kind].push(plant);
  // The grounds end at a tall clipped hedge, dark and even, with white azaleas set into it here and there.
  thicket(border(course, 1.5, 1.6), 51, (r, k) => { const bloom = k > 0.35 && r() < 0.5; return { list: lists[bloom ? 6 : 8], s: 1.22 + r() * 0.12, h: bloom ? 1.7 : 2.15 + r() * 0.14, out: 0, tint: tint(0.35 + r() * 0.3) }; });
  // Close behind it the woods begin at once, two trees deep, so there is never bare land to look out over.
  for (const [out, every] of [[5.5, 5], [11, 6]]) for (const p of border(course, every, out)) { if (r() < 0.12) continue; const j = (r() - 0.5) * 3, x = p.x + p.oz * j, z = p.z - p.ox * j, y = groundHeight(x, z), s = 2.7 + r() * 1.5, h = 6 + r() * r() * 11; lists[11].push({ x, y: y + h, z, sx: s, sy: s * (1.5 + r() * 0.8), sz: s, turn: r() * 6.28, tint: tint(hue(x, z)) }); lists[12].push({ x, y: y - 0.3, z, sx: 0.24, sy: h + s * 0.7, sz: 0.24, turn: 0, tint: BARK[0] }); if (r() < 0.6) lists[8].push({ x: x + 2, y: y - 0.1, z: z + 1, sx: 1.5, sy: 1.9, sz: 1.5, turn: r() * 6, tint: tint(r()) }); }
  // The pine woods going on behind the ones that can be reached.
  const want = 3900 * q.canopy;
  for (let i = 0, n = 0; n < want && i < want * 8; i++) {
    const x = area.x0 - 170 + r() * (area.x1 - area.x0 + 340), d = area.d0 - 170 + r() * (area.d1 - area.d0 + 340), e = edgeOf(x, d); if (e < 12 || (e > 110 && r() < 0.5)) continue; const inside = woodAt(x, d) < 1; if (!inside && (e < 26 || noise2(x * 0.012 + 4, d * 0.012) < -0.1)) continue; const w = poolAt(x, d); if (w && w.sdf < 3) continue;
    const y = groundHeight(x, -d), old = Math.max(0, Math.min(1, 0.5 + noise2(x * 0.011 + 8, d * 0.011) * 0.9)), q0 = r(), s = 3 + old * 1.6 + q0 * 1.6, h = 7 + old * 13 + q0 * 9; n++; const low = e >= 130, w0 = low ? s * 1.55 : s; lists[11].push({ x, y: low ? y + s * 0.95 : y + h, z: -d, sx: w0, sy: s * (1.1 + r() * 0.9), sz: w0, turn: r() * 6.28, tint: tint(hue(x, -d)) }); if (e < 130) lists[12].push({ x, y: y - 0.3, z: -d, sx: 0.28, sy: h + s * 0.7, sz: 0.28, turn: 0, tint: BARK[0] });
  }
  const near = { low: 24, medium: 36, high: 55 }[q.level], beyond = { low: 50, medium: 115, high: 300 }[q.level];
  const crown = (f: number, i: number, cards: number, size: number, shape = f): PlantKind => {
    const wood = i === 11, make = (few: boolean, c: number, z: number) => broadleaf(231 + shape, 'round', c, z, LEAF[f][0], LEAF[f][1], few, { clouds: CROWN[shape](rng(29 + shape), few), cell: CELLS[f], bark: BARK[f], thick: THICK[f], fork: FORK[f] }), far = make(true, wood ? 34 : low ? 46 : f ? 84 : 72, wood ? 0.52 : f ? 0.46 : low ? 0.48 : 0.45);
    return { near: wood ? far : make(false, low ? Math.round(cards * 0.6) : cards, low ? size * 1.2 : size), far, material: tree, plants: lists[i], detail: wood ? 0 : near, reach: wood ? 1900 : 1500, last: { shape: broadleaf(241 + i, 'round', low ? 13 : 16, f ? 0.72 : low ? 0.7 : 0.66, LEAF[f][0], LEAF[f][1], true, { clouds: PLAIN[shape].slice(0, low ? 4 : 5), cell: CELLS[f], bark: BARK[f], thick: 0, bare: true }), beyond: wood ? beyond * 0.6 : beyond } };
  };
  const plant = (i: number, a: THREE.BufferGeometry, b: THREE.BufferGeometry, c?: [V, V], reach = { low: 90, medium: 165, high: 250 }[q.level]): PlantKind => ({ near: a, far: b, material: bush, plants: lists[5 + i], detail: near * 0.7, reach, shades: false, last: c && { shape: blobs(261 + i, 'bush', c[0], c[1]), beyond: { low: 15, medium: 40, high: 120 }[q.level] } });
  const mound = (seed: number, leaf: Cell, base: V, tip: V, size: number, flower?: V, share?: number, cards = low ? 54 : 100, full = (share ?? 0) > 0.7): [THREE.BufferGeometry, THREE.BufferGeometry] => [shrub(seed, 'dome', cards, size * (low ? 1.2 : 1), base, tip, flower, { leaf, bloom: BLOOM, share, full }), shrub(seed, 'dome', full ? 34 : 24, size * (full ? 1.45 : 1.7), base, tip, flower, { leaf, bloom: BLOOM, share, full })];
  // Azaleas are a landmark: they are drawn far beyond any other shrub, so a bank of them glows from the tee.
  const show = { low: 260, medium: 420, high: 620 }[q.level], azalea = (i: number, flower: V, dim: V): PlantKind => plant(i, ...mound(303 + i, GLOSS, [0.05, 0.1, 0.03], [0.13, 0.2, 0.06], 0.34, flower, 0.8, { low: 80, medium: 130, high: 210 }[q.level]), [dim, flower], show);
  return new Scatter([
    { near: trunk(8, 6), far: trunk(5, 1), material: bark, plants: lists[0], detail: near, reach: 700 },
    crown(0, 1, 360, 0.29), crown(1, 2, 300, 0.27), crown(2, 3, 420, 0.27), crown(3, 4, 560, 0.2), crown(0, 13, 310, 0.3, 4), crown(0, 14, 310, 0.3, 5),
    azalea(0, [0.84, 0.1, 0.42], [0.3, 0.06, 0.15]), azalea(1, [0.9, 0.86, 0.86], [0.36, 0.38, 0.3]), azalea(2, [0.9, 0.24, 0.17], [0.34, 0.1, 0.06]),
    plant(3, ...mound(306, GLOSS, [0.028, 0.066, 0.024], [0.078, 0.14, 0.045], 0.36, [0.72, 0.06, 0.1], 0.1), [[0.03, 0.068, 0.024], [0.08, 0.135, 0.042]]),
    plant(4, shrub(307, 'grass', low ? 8 : 16, 0.72, [0.12, 0.17, 0.06], [0.32, 0.34, 0.16], undefined, { leaf: BLADES }), shrub(307, 'grass', 6, 0.95, [0.12, 0.17, 0.06], [0.32, 0.34, 0.16], undefined, { leaf: BLADES })),
    plant(5, ...mound(308, PLUME, [0.04, 0.09, 0.066], [0.11, 0.18, 0.125], 0.44), [[0.045, 0.095, 0.07], [0.1, 0.165, 0.115]]),
    crown(0, 11, 0, 0.5), { near: trunk(4, 1), far: trunk(4, 1), material: bark, plants: lists[12], detail: 0, reach: { low: 260, medium: 420, high: 700 }[q.level], shades: false },
  ]);
}

/** One of each of a few plants, for the view from the clubhouse. Trees come as a trunk and a crown, one metre across. */
export function pineGrowth(low: boolean, time: { value: number }) {
  const own = leaves(), mound = (seed: number, leaf: Cell, base: V, tip: V, size: number, flower?: V, share?: number) => shrub(seed, 'dome', low ? 48 : 90, size * (low ? 1.3 : 1.1), base, tip, flower, { leaf, bloom: BLOOM, share, full: (share ?? 0) > 0.7 }), azalea = (i: number, flower: V) => mound(303 + i, GLOSS, [0.05, 0.1, 0.03], [0.13, 0.2, 0.06], 0.36, flower, 0.8);
  return { tree: treeMaterial(time, 0.07, false, own), bush: treeMaterial(time, 0.45, true, own), bark: new THREE.MeshLambertMaterial({ vertexColors: true }), tint: BARK, trunk: trunk(low ? 6 : 8, low ? 3 : 6),
    ...(([crowns, far]) => ({ crowns, far }))([low, true].map((few, n) => [0, 1, 2, 3].map((f) => broadleaf(231 + f, 'round', n ? 48 : low ? [90, 110, 150, 200][f] : [190, 220, 300, 420][f], n ? 0.64 : [0.42, 0.34, 0.34, 0.24][f] * (low ? 1.25 : 1), LEAF[f][0], LEAF[f][1], few, { clouds: CROWN[f](rng(29 + f), few), cell: CELLS[f], bark: BARK[f], thick: THICK[f], fork: FORK[f] })))),
    azaleas: [azalea(0, [0.84, 0.1, 0.42]), azalea(1, [0.9, 0.86, 0.86]), azalea(2, [0.9, 0.24, 0.17])], juniper: mound(308, PLUME, [0.04, 0.09, 0.066], [0.11, 0.18, 0.125], 0.44) };
}
