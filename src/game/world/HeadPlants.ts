import { covePlants } from './CoveHouse';
import * as THREE from 'three';
import type { Course } from '../../../shared/layout';
import { SEA } from '../../../shared/layout';
import { fbm2, noise2, rng } from '../../../shared/math';
import type { Quality } from '../quality';
import type { Area } from './CourseLand';
import { Scatter, type Plant, type PlantKind } from './Scatter';
import { blobs, broadleaf, shrub, treeMaterial, type Cell, type Cloud } from './Vegetation';

/** What grows on Cobble Cove: cypresses bent by the wind, coast pines, live oaks, and the scrub and grasses of the cliffs. None of it grows at Palmera. */
type V = [number, number, number];
const N = 256, COLS = 4, ROWS = 2, cell = (x: number, y: number): Cell => [x / COLS, y / ROWS, 1 / COLS, 1 / ROWS];
const SPRAY = cell(0, 0), NEEDLES = cell(1, 0), OAK = cell(2, 0), SAGE = cell(3, 0), FESCUE = cell(0, 1), SPIKES = cell(1, 1), FINGERS = cell(2, 1), PUFFS = cell(3, 1);

let sheet: THREE.DataTexture | null = null;
/** The leaves of this course, painted once: scale-leaved sprays, long needles, small leathery leaves, blades, flower spikes, fleshy fingers and round blossom. */
function leaves(): THREE.DataTexture {
  if (sheet) return sheet; const c = document.createElement('canvas'); c.width = N * COLS; c.height = N * ROWS; const g = c.getContext('2d', { willReadFrequently: true })!, r = rng(411); g.lineCap = 'round';
  const grey = (k: number) => { const q = Math.round(Math.max(0, Math.min(255, 255 * k))); return `rgb(${q},${q},${q})`; };
  const draw = (x: number, y: number, f: () => void) => { g.save(); g.beginPath(); g.rect(x * N + 3, y * N + 3, N - 6, N - 6); g.clip(); g.translate(x * N, y * N); f(); g.restore(); };
  const line = (x: number, y: number, a: number, l: number, w: number, k: number) => { g.strokeStyle = grey(k); g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); };
  // Cypress: twigs forking into short thick tips, packed close, the back ones darker.
  draw(0, 0, () => { for (let layer = 0; layer < 3; layer++) for (let i = 0; i < 11; i++) { const a = ((i + layer * 0.37) / 11) * 6.283 + (r() - 0.5) * 0.35, long = N * (0.3 + r() * 0.1) * (1 - layer * 0.12), k = 0.5 + layer * 0.2;
    for (let q = 0; q < 7; q++) { const d = long * (0.18 + (q / 6) * 0.82), x = N / 2 + Math.cos(a) * d, y = N / 2 + Math.sin(a) * d; for (const s of [-1, 1]) line(x, y, a + s * (0.5 + r() * 0.35), N * (0.085 - q * 0.005), 8.5 - q * 0.4, k * (0.86 + r() * 0.28)); } line(N / 2, N / 2, a, long * 1.08, 7, k); } });
  // Pine: bunches of long thin needles.
  draw(1, 0, () => { const at = [[0.5, 0.5, 1]]; for (let i = 0; i < 6; i++) at.push([0.5 + Math.cos(i * 1.047) * 0.24, 0.5 + Math.sin(i * 1.047) * 0.24, 0.86]); at.reverse().forEach(([x, y, s], n) => { for (let i = 0; i < 46; i++) line(x * N, y * N, (i / 46) * 6.283 + r() * 0.12, N * 0.235 * s * (0.8 + r() * 0.25), 3.1, 0.52 + (n / 6) * 0.3 + (i % 3) * 0.09); }); });
  const oval = (x: number, y: number, a: number, l: number, w: number, k: number) => { g.fillStyle = grey(k); g.beginPath(); g.ellipse(x, y, l, w, a, 0, 7); g.fill(); g.strokeStyle = grey(k * 1.2); g.lineWidth = 1.2; g.beginPath(); g.moveTo(x - Math.cos(a) * l * 0.8, y - Math.sin(a) * l * 0.8); g.lineTo(x + Math.cos(a) * l * 0.8, y + Math.sin(a) * l * 0.8); g.stroke(); };
  const heap = (n: number, l: number, w: number, reach: number) => { for (let i = 0; i < n; i++) { const o = Math.sqrt(1 - i / n) * reach * (0.86 + r() * 0.2), a = i * 2.39996, k = 0.5 + 0.42 * (i / n) + (r() - 0.5) * 0.18; oval(N / 2 + Math.cos(a) * o * N, N / 2 + Math.sin(a) * o * N, a + (r() - 0.5) * 1.6, l * (0.8 + r() * 0.4), w * (0.85 + r() * 0.3), k); } };
  draw(2, 0, () => heap(96, 21, 10.5, 0.4)); draw(3, 0, () => heap(210, 11, 5.2, 0.42));
  // Fescue: hair-thin blades falling outward from one root.
  draw(0, 1, () => { for (let i = 0; i < 64; i++) { const u = ((i * 29) % 64) / 63 - 0.5, tx = N * (0.5 + u * 0.95), ty = N * (0.96 - Math.abs(u) * 0.85 - r() * 0.2), bx = N * (0.5 + u * 0.14); g.strokeStyle = grey(0.55 + (i / 64) * 0.42); g.lineWidth = 3.4; g.beginPath(); g.moveTo(bx, 3); g.quadraticCurveTo(bx + u * N * 0.2, Math.max(20, ty * 1.05), tx, Math.max(16, ty)); g.stroke(); if (i % 4 === 0) { g.lineWidth = 7; g.beginPath(); g.moveTo(tx - u * 14, Math.max(16, ty) - 16); g.lineTo(tx, Math.max(16, ty)); g.stroke(); } } });
  // Lupin: spikes of little flowers in rings.
  draw(1, 1, () => { for (let i = 0; i < 5; i++) { const x = N * (0.14 + i * 0.18), top = N * (0.95 - (i % 2) * 0.12), foot = N * (0.12 + (i % 2) * 0.1), lean = (i - 2) * 5; for (let k = 0; k < 13; k++) { const v = k / 12, y = foot + (top - foot) * v, w = 17 * (1 - v * 0.72); for (const s of [-1, 0, 1]) { g.fillStyle = grey(0.66 + (s === 0 ? 0.3 : 0.08) + r() * 0.08); g.beginPath(); g.ellipse(x + lean * v + s * w * 0.62, y, w * 0.5, 8.4, s * 0.5, 0, 7); g.fill(); } } } });
  // Ice plant: fat upright fingers.
  draw(2, 1, () => { for (let i = 0; i < 58; i++) { const a = i * 2.39996, o = Math.sqrt(1 - i / 58) * 0.36 * N, x = N / 2 + Math.cos(a) * o, y = N / 2 + Math.sin(a) * o, k = 0.52 + 0.4 * (i / 58); line(x, y, a + (r() - 0.5) * 0.8, 30 + r() * 10, 12, k); line(x, y, a + (r() - 0.5) * 0.2, 24, 4, k * 1.25); } });
  // Round heads of tiny blossom.
  draw(3, 1, () => { for (let i = 0; i < 9; i++) { const a = i * 2.4, o = i ? 0.33 * N * Math.sqrt(i / 9) : 0, x = N / 2 + Math.cos(a) * o, y = N / 2 + Math.sin(a) * o, R = N * 0.125; for (let k = 0; k < 40; k++) { const b = k * 2.4, d = Math.sqrt(1 - k / 40) * R; g.fillStyle = grey(0.62 + 0.36 * (k / 40)); g.beginPath(); g.arc(x + Math.cos(b) * d, y + Math.sin(b) * d, 6.2, 0, 7); g.fill(); } } });
  const d = g.getImageData(0, 0, c.width, c.height).data, out = new Uint8Array(d.length); for (let i = 0; i < d.length; i += 4) { const on = d[i + 3] > 8; for (let k = 0; k < 3; k++) out[i + k] = on ? d[i + k] : 170; out[i + 3] = d[i + 3]; }
  sheet = new THREE.DataTexture(out, c.width, c.height); sheet.colorSpace = THREE.SRGBColorSpace; sheet.generateMipmaps = true; sheet.minFilter = THREE.LinearMipmapLinearFilter; sheet.magFilter = THREE.LinearFilter; sheet.anisotropy = 4; sheet.needsUpdate = true; return sheet;
}

/** Shapes of a crown about the top of its trunk, one metre across from the middle to the rim. +X is downwind. */
const CROWN: ((r: () => number, few: boolean) => Cloud[])[] = [
  // Cypress: flat shelves streaming away from the wind, the highest at the back.
  (r, few) => { const l: Cloud[] = []; const put = (x: number, y: number, z: number, w: number, h: number) => l.push([x + (r() - 0.5) * 0.1, y + (r() - 0.5) * 0.07, z + (r() - 0.5) * 0.12, w * (0.9 + r() * 0.2), h * (0.9 + r() * 0.25)]);
    put(0.02, 0.34, 0.02, 0.42, 0.15); put(0.5, 0.4, 0.2, 0.42, 0.14); put(0.42, 0.3, -0.42, 0.38, 0.13); put(-0.32, 0.12, 0.34, 0.34, 0.12); put(-0.36, 0.16, -0.24, 0.32, 0.12); put(0.86, 0.26, -0.08, 0.32, 0.11); if (!few) { put(0.24, 0.12, 0.64, 0.32, 0.11); put(-0.62, -0.08, 0.04, 0.24, 0.09); put(0.62, 0.05, 0.46, 0.27, 0.09); put(0.1, -0.02, -0.66, 0.26, 0.09); } return l; },
  // Pine: an open dome of tufted branches on a tall bare trunk.
  (r, few) => { const l: Cloud[] = [[0, 0.72, 0, 0.36, 0.2]], o = r() * 6; const ring = (n: number, d: number, y: number, w: number, h: number) => { for (let i = 0; i < n; i++) { const a = o + y * 5 + (i / n) * 6.283 + (r() - 0.5) * 0.6, k = d * (0.82 + r() * 0.32); l.push([Math.cos(a) * k, y + (r() - 0.5) * 0.16, Math.sin(a) * k, w * (0.85 + r() * 0.3), h * (0.85 + r() * 0.3)]); } };
    ring(few ? 3 : 4, 0.42, 0.42, 0.36, 0.18); ring(few ? 4 : 6, 0.68, 0.02, 0.34, 0.17); ring(few ? 2 : 4, 0.56, -0.42, 0.28, 0.13); return l; },
  // Oak: a low heavy heap, wider than it is high, nearly to the ground.
  (r, few) => { const l: Cloud[] = [[0, 0.46, 0, 0.5, 0.3]], o = r() * 6, n = few ? 4 : 7; for (let i = 0; i < n; i++) { const a = o + (i / n) * 6.283, k = 0.6 + r() * 0.16; l.push([Math.cos(a) * k, (r() - 0.5) * 0.3 - 0.02, Math.sin(a) * k, 0.42 * (0.85 + r() * 0.3), 0.3 * (0.85 + r() * 0.35)]); } if (!few) for (let i = 0; i < 3; i++) { const a = o + i * 2.1 + 0.6; l.push([Math.cos(a) * 0.34, 0.3, Math.sin(a) * 0.34, 0.4, 0.26]); } return l; },
];
/** The same shapes in the fewest masses, for far off. */
const PLAIN: Cloud[][] = [
  [[0.04, 0.34, 0, 0.5, 0.16], [0.6, 0.35, -0.04, 0.52, 0.14], [-0.38, 0.13, 0.06, 0.44, 0.13]],
  [[0.02, 0.68, 0, 0.42, 0.23], [0.4, 0.24, 0.26, 0.5, 0.22], [-0.46, 0.14, 0.06, 0.5, 0.22], [0.1, 0.02, -0.52, 0.48, 0.2]],
  [[0, 0.44, 0, 0.56, 0.33], [0.5, 0.02, 0.26, 0.52, 0.34], [-0.5, -0.02, 0.2, 0.52, 0.34], [0, 0, -0.56, 0.52, 0.34]],
];
const LEAF: [V, V][] = [[[0.026, 0.066, 0.027], [0.098, 0.142, 0.041]], [[0.03, 0.074, 0.032], [0.105, 0.17, 0.056]], [[0.04, 0.066, 0.026], [0.118, 0.142, 0.052]]];
const CELLS = [SPRAY, NEEDLES, OAK], BARK: V[] = [[0.27, 0.245, 0.215], [0.17, 0.115, 0.085], [0.18, 0.165, 0.14]];

/** A bare trunk one metre high and across: fluted and grey, thickest where it leaves the rock. */
function trunk(sides: number, rings: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.5, 1, 1, sides, rings, true).translate(0, 0.5, 0); g.deleteAttribute('uv'); const p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)), f = 1 + 0.75 * Math.exp(-y * 7) * (1 + 0.6 * Math.sin(a * 3 + 2)) + (rings > 1 ? 0.12 * Math.sin(a * 5 + y * 9) : 0), k = (0.72 + 0.36 * Math.abs(Math.sin(a * 6 + y * 14))) * (0.75 + 0.3 * y); p.setX(i, p.getX(i) * f + (rings > 1 ? Math.sin(y * 5) * 0.22 * (1 - y) : 0)); p.setZ(i, p.getZ(i) * f); col.set([k, k, k], i * 3); }
  g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}

export function headPlants({ TREES, BUSHES, edgeOf, groundHeight, capeSdf, shoreAt }: Course, area: Area, q: Quality, time: { value: number }): Scatter {
  const low = q.level === 'low', r = rng(9127), own = leaves(), tree = treeMaterial(time, 0.09, false, own), bush = treeMaterial(time, 0.7, true, own), bark = new THREE.MeshLambertMaterial({ vertexColors: true });
  const tint = (t: number): V => [0.84 + t * 0.36, 0.88 + t * 0.24, 0.84 + t * 0.26], lists: Plant[][] = Array.from({ length: 12 }, () => []);
  for (const t of TREES) {
    const f = t.form!, s = t.crown!; lists[0].push({ x: t.x, y: t.y - 0.3, z: t.z, sx: t.r!, sy: t.height + 0.3 + s * 0.1, sz: t.r!, turn: 0, tint: BARK[f], lean: [t.leanX, t.leanZ] });
    lists[1 + f].push({ x: t.x + t.leanX, y: t.y + t.height, z: t.z + t.leanZ, sx: s, sy: s * [1, 1.12, 0.95][f], sz: s, turn: t.spin, tint: tint(r()) });
  }
  for (const b of BUSHES) lists[4 + b.kind].push({ x: b.x, y: b.y, z: b.z, sx: b.s, sy: b.h, sz: b.s, turn: b.turn, tint: tint(b.tint) });
  for (const { kind, plant } of covePlants()) lists[4 + kind].push(plant);
  // Woods on the hills behind, in stands with golden meadow between them, and none on the open cliffs.
  const want = 3400 * q.canopy;
  for (let i = 0, n = 0; n < want && i < want * 9; i++) {
    const x = area.x0 - 160 + r() * (area.x1 - area.x0 + 420), d = area.d0 + r() * (area.d1 - area.d0 + 420), e = edgeOf(x, d); if (e < 7 || (e > 110 && r() < 0.62)) continue; if (capeSdf(x, d) > -45 || shoreAt(x, d) < 45) continue;
    const k = noise2(x * 0.011 + 5, d * 0.011 + 1) + fbm2(x * 0.03, d * 0.03, 2) * 0.5; if (k < -0.16) continue; const y = groundHeight(x, -d); if (y < SEA + 5) continue; const s = 3 + r() * 2.6, pine = r() < 0.6; n++;
    lists[pine ? 10 : 11].push({ x, y: y + (pine ? 6 : 4) + s * 0.5, z: -d, sx: s, sy: s * (1 + r() * 0.5), sz: s, turn: pine ? r() * 6.28 : r() * 0.6 - 0.5, tint: tint(r()) });
  }
  const near = { low: 26, medium: 38, high: 55 }[q.level];
  const crown = (f: number, i: number, cards: number, size: number): PlantKind => {
    const wood = i >= 10, make = (few: boolean, c: number, z: number) => broadleaf(131 + f, 'round', c, z, LEAF[f][0], LEAF[f][1], few, { clouds: CROWN[f](rng(17 + f), few), cell: CELLS[f], bark: BARK[f], thick: [0.05, 0.034, 0.055][f] }), far = make(true, wood ? 40 : low ? 44 : 70, 0.6);
    return { near: wood ? far : make(false, low ? Math.round(cards * 0.55) : cards, low ? size * 1.2 : size), far, material: tree, plants: lists[i], detail: wood ? 0 : near, reach: wood ? 2100 : 1500, last: { shape: blobs(141 + i, 'round', LEAF[f][0], LEAF[f][1], low || wood ? PLAIN[f] : CROWN[f](rng(17 + f), true)), beyond: { low: 55, medium: 130, high: 340 }[q.level] } };
  };
  const plant = (i: number, a: THREE.BufferGeometry, b: THREE.BufferGeometry, c?: [V, V]): PlantKind => ({ near: a, far: b, material: bush, plants: lists[4 + i], detail: near * 0.7, reach: { low: 90, medium: 165, high: 250 }[q.level], shades: false, last: c && { shape: blobs(161 + i, 'bush', c[0], c[1]), beyond: { low: 15, medium: 40, high: 120 }[q.level] } });
  const mound = (seed: number, leaf: Cell, base: V, tip: V, size: number, flower?: V, bloom?: Cell, share?: number): [THREE.BufferGeometry, THREE.BufferGeometry] => [shrub(seed, 'dome', low ? 54 : 104, size * (low ? 1.2 : 1), base, tip, flower, { leaf, bloom, share }), shrub(seed, 'dome', 24, size * 1.7, base, tip, flower, { leaf, bloom, share })];
  const tuft = (seed: number, n: number, wide: number, base: V, tip: V): [THREE.BufferGeometry, THREE.BufferGeometry] => [shrub(seed, 'grass', low ? Math.ceil(n * 0.6) : n, wide, base, tip, undefined, { leaf: FESCUE }), shrub(seed, 'grass', 4, wide * 1.3, base, tip, undefined, { leaf: FESCUE })];
  return new Scatter([
    { near: trunk(9, 7), far: trunk(5, 1), material: bark, plants: lists[0], detail: near, reach: 700 },
    crown(0, 1, 380, 0.25), crown(1, 2, 330, 0.31), crown(2, 3, 330, 0.24),
    plant(0, ...mound(203, SAGE, [0.052, 0.084, 0.036], [0.15, 0.185, 0.07], 0.36), [[0.052, 0.084, 0.036], [0.14, 0.17, 0.065]]),
    plant(1, ...mound(204, SAGE, [0.03, 0.072, 0.03], [0.085, 0.14, 0.05], 0.36, [0.17, 0.24, 0.66], PUFFS, 0.62), [[0.06, 0.09, 0.12], [0.13, 0.18, 0.4]]),
    plant(2, ...mound(205, FINGERS, [0.075, 0.115, 0.035], [0.25, 0.165, 0.06], 0.42, [0.74, 0.13, 0.42], PUFFS, 0.2), [[0.09, 0.105, 0.035], [0.27, 0.13, 0.09]]),
    plant(3, ...tuft(206, 10, 1, [0.25, 0.185, 0.075], [0.52, 0.41, 0.2])),
    plant(4, ...mound(207, SAGE, [0.06, 0.11, 0.055], [0.13, 0.2, 0.09], 0.38, [0.86, 0.62, 0.06], SPIKES, 0.5), [[0.07, 0.12, 0.05], [0.4, 0.34, 0.06]]),
    plant(5, ...tuft(208, 12, 0.8, [0.13, 0.17, 0.09], [0.36, 0.37, 0.2])),
    crown(1, 10, 0, 0.5), crown(0, 11, 0, 0.5),
  ]);
}

/** One of each of a few plants, for the view from the clubhouse. Trees come as a trunk and a crown, one metre across. */
export function coveGrowth(low: boolean, time: { value: number }) {
  const own = leaves(), mound = (seed: number, leaf: Cell, base: V, tip: V, size: number, flower?: V, share?: number) => shrub(seed, 'dome', low ? 40 : 70, size * (low ? 1.35 : 1.15), base, tip, flower, { leaf, bloom: PUFFS, share });
  return { tree: treeMaterial(time, 0.09, false, own), bush: treeMaterial(time, 0.7, true, own), bark: new THREE.MeshLambertMaterial({ vertexColors: true }), tint: BARK, trunk: trunk(low ? 6 : 9, low ? 3 : 7),
    ...(([crowns, far]) => ({ crowns, far }))([low, true].map((few, n) => [0, 1, 2].map((f) => broadleaf(131 + f, 'round', n ? 64 : low ? 130 : 260, n ? 0.6 : low ? 0.4 : 0.31, LEAF[f][0], LEAF[f][1], few, { clouds: CROWN[f](rng(17 + f), few), cell: CELLS[f], bark: BARK[f], thick: [0.05, 0.034, 0.055][f] })))),
    sage: mound(203, SAGE, [0.052, 0.084, 0.036], [0.15, 0.185, 0.07], 0.36), lilac: mound(204, SAGE, [0.03, 0.072, 0.03], [0.085, 0.14, 0.05], 0.36, [0.17, 0.24, 0.66], 0.62), succulent: mound(205, FINGERS, [0.075, 0.115, 0.035], [0.25, 0.165, 0.06], 0.42, [0.74, 0.13, 0.42], 0.2), fescue: shrub(206, 'grass', low ? 7 : 10, 1, [0.25, 0.185, 0.075], [0.52, 0.41, 0.2], undefined, { leaf: FESCUE }) };
}
