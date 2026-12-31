import * as THREE from 'three';
import type { Course } from '../../../shared/layout';
import { fbm2, noise2, rng } from '../../../shared/math';
import type { Quality } from '../quality';
import { AULD } from '../../../shared/houses';
import { border, thicket } from './Borders';
import type { Area } from './CourseLand';
import { Scatter, type Plant, type PlantKind } from './Scatter';
import { blobs, shrub, treeMaterial, type Cell } from './Vegetation';

/** What grows on Auldhaven: whins in yellow flower, heather, marram on the dunes, hay-coloured fescue, dock and thistle. There is not a tree on it. */
type V = [number, number, number];
const N = 256, COLS = 4, ROWS = 2, cell = (x: number, y: number): Cell => [x / COLS, y / ROWS, 1 / COLS, 1 / ROWS];
const WHIN = cell(0, 0), LING = cell(1, 0), DOCK = cell(2, 0), PEAS = cell(3, 0), MARRAM = cell(0, 1), HAY = cell(1, 1), BELLS = cell(2, 1), HEADS = cell(3, 1);

let sheet: THREE.DataTexture | null = null;
/** Painted once: spiny shoots, sprigs of heather, broad ribbed leaves, pea flowers, rolled dune grass, hay with its seed heads, heather bells and thistle heads. */
function leaves(): THREE.DataTexture {
  if (sheet) return sheet; const c = document.createElement('canvas'); c.width = N * COLS; c.height = N * ROWS; const g = c.getContext('2d', { willReadFrequently: true })!, r = rng(867); g.lineCap = 'round';
  const grey = (k: number) => { const q = Math.round(Math.max(0, Math.min(255, 255 * k))); return `rgb(${q},${q},${q})`; };
  const draw = (x: number, y: number, f: () => void) => { g.save(); g.beginPath(); g.rect(x * N + 3, y * N + 3, N - 6, N - 6); g.clip(); g.translate(x * N, y * N); f(); g.restore(); };
  const line = (x: number, y: number, a: number, l: number, w: number, k: number) => { g.strokeStyle = grey(k); g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); };
  // Whin: stiff shoots set all round with short spines.
  draw(0, 0, () => { for (let layer = 0; layer < 3; layer++) for (let i = 0; i < 9; i++) { const a = ((i + layer * 0.4) / 9) * 6.283 + (r() - 0.5) * 0.7, long = N * (0.2 + r() ** 0.7 * 0.27) * (1 - layer * 0.16), k = 0.46 + layer * 0.22; line(N / 2, N / 2, a, long, 5, k * 0.9); for (let q = 2; q < 15; q++) { const d = long * (q / 14), x = N / 2 + Math.cos(a) * d, y = N / 2 + Math.sin(a) * d; for (const s of [-1, 1]) line(x, y, a + s * (0.75 + r() * 0.35), N * (0.066 - q * 0.003), 3, k * (0.84 + r() * 0.34)); } } });
  // Heather: wiry stems with tiny leaves pressed close.
  draw(1, 0, () => { for (let i = 0; i < 44; i++) { const a = (i / 44) * 6.283 + r() * 0.2, long = N * (0.28 + r() * 0.17), k = 0.52 + (i % 4) * 0.12; line(N / 2, N / 2, a, long, 3, k * 0.7); for (let q = 3; q < 13; q++) { const d = long * (q / 12); for (const s of [-1, 1]) line(N / 2 + Math.cos(a) * d, N / 2 + Math.sin(a) * d, a + s * 0.42, 11, 4.4, k * (0.85 + r() * 0.3)); } } });
  // Dock: a few long leaves, wavy along the edge, with a pale rib.
  draw(2, 0, () => { for (let i = 0; i < 9; i++) { const a = i * 2.4 + 0.3, l = N * (0.24 + r() * 0.08), k = 0.52 + i * 0.045; g.save(); g.translate(N / 2 + Math.cos(a) * l * 0.62, N / 2 + Math.sin(a) * l * 0.62); g.rotate(a); g.fillStyle = grey(k); g.beginPath(); for (let q = 0; q <= 40; q++) { const t = (q / 40) * 6.283, w = 1 + 0.07 * Math.sin(t * 9); const X = Math.cos(t) * l * 0.7, Y = Math.sin(t) * l * 0.23 * w; if (q) g.lineTo(X, Y); else g.moveTo(X, Y); } g.fill(); g.strokeStyle = grey(k * 1.35); g.lineWidth = 3; g.beginPath(); g.moveTo(-l * 0.65, 0); g.lineTo(l * 0.62, 0); g.stroke(); g.lineWidth = 1.3; for (let q = -4; q < 5; q++) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(q * l * 0.13, 0); g.lineTo(q * l * 0.13 + l * 0.09, s * l * 0.17); g.stroke(); } g.restore(); } });
  // Pea flowers of the whin: a standard and two wings, packed along the shoots.
  draw(3, 0, () => { for (let i = 0; i < 52; i++) { const a = Math.floor(i / 7) * 0.8 + (r() - 0.5) * 0.3, o = (0.06 + ((i % 7) / 7) * (0.24 + 0.17 * Math.sin(Math.floor(i / 7) * 2.7) ** 2)) * N, x = N / 2 + Math.cos(a) * o, y = N / 2 + Math.sin(a) * o, t = r() * 6.28, k = 0.66 + 0.3 * r(); for (const [d, s, m] of [[-0.55, 9, 0.86], [0.55, 9, 0.9], [0, 12, 1]]) { g.fillStyle = grey(k * m + r() * 0.05); g.beginPath(); g.ellipse(x + Math.cos(t + d) * 6, y + Math.sin(t + d) * 6, s, s * 0.62, t + d, 0, 7); g.fill(); } } });
  const blade = (x: number, tall: number, bow: number, w: number, k: number) => { g.strokeStyle = grey(k); g.lineWidth = w; g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + bow * 0.12, tall * 0.62, x + bow, tall); g.stroke(); };
  // Marram: tall and stiff at the foot, tips blown over.
  draw(0, 1, () => { for (let i = 0; i < 58; i++) { const u = ((i * 37) % 58) / 57 - 0.5, tall = N * (0.94 - 1.7 * u * u) * (0.6 + r() * 0.4); blade(N * (0.5 + u * 0.6), tall, N * (0.05 + r() * 0.22) + u * N * 0.12, 2.9, 0.46 + (i / 58) * 0.5); } });
  // Hay: hair-fine, every other stem with an open head of seed.
  draw(1, 1, () => { for (let i = 0; i < 44; i++) { const u = ((i * 41) % 44) / 43 - 0.5, x = N * (0.5 + u * 0.78), tall = N * (0.93 - 1.5 * u * u) * (0.56 + r() * 0.42), bow = N * (r() - 0.3) * 0.2, k = 0.52 + (i / 44) * 0.44; blade(x, tall, bow, 2.3, k); if (i % 2) for (let q = 0; q < 9; q++) { const v = q / 9; for (const s of [-1, 1]) line(x + bow * (1 - v * 0.2), tall - v * 40, 1.57 + s * 0.6, 9 + q * 0.7, 2.6, k * 1.1); } } });
  // Heather bells in loose spikes.
  draw(2, 1, () => { for (let i = 0; i < 17; i++) { const a = i * 2.4, o = i ? N * 0.36 * Math.sqrt(i / 17) : 0, x = N / 2 + Math.cos(a) * o, y = N / 2 + Math.sin(a) * o, t = a + r(); for (let q = 0; q < 11; q++) { const d = q * 5.2 - 26; for (const s of [-1, 1]) { g.fillStyle = grey(0.62 + r() * 0.36); g.beginPath(); g.ellipse(x + Math.cos(t) * d - Math.sin(t) * s * 5, y + Math.sin(t) * d + Math.cos(t) * s * 5, 4.8, 4, t, 0, 7); g.fill(); } } } });
  draw(3, 1, () => { for (const [x, y, s] of [[0.5, 0.68, 1], [0.24, 0.42, 0.8], [0.76, 0.38, 0.86], [0.46, 0.24, 0.7]]) { for (let i = 0; i < 46; i++) line(x * N, y * N, -0.5 + (i / 46) * 4.1, (22 + r() * 9) * s, 3, 0.7 + r() * 0.28); g.fillStyle = grey(0.5); g.beginPath(); g.arc(x * N, (y - 0.03) * N, 15 * s, 0, 7); g.fill(); } });
  const d = g.getImageData(0, 0, c.width, c.height).data, out = new Uint8Array(d.length); for (let i = 0; i < d.length; i += 4) { const on = d[i + 3] > 8; for (let k = 0; k < 3; k++) out[i + k] = on ? d[i + k] : 170; out[i + 3] = d[i + 3]; }
  sheet = new THREE.DataTexture(out, c.width, c.height); sheet.colorSpace = THREE.SRGBColorSpace; sheet.generateMipmaps = true; sheet.minFilter = THREE.LinearMipmapLinearFilter; sheet.magFilter = THREE.LinearFilter; sheet.anisotropy = 4; sheet.needsUpdate = true; return sheet;
}

const LEAF: [V, V] = [[0.040, 0.066, 0.026], [0.094, 0.128, 0.042]], GOLD: V = [0.86, 0.60, 0.045], LINGS: [V, V] = [[0.056, 0.046, 0.032], [0.115, 0.088, 0.052]], BELL: V = [0.42, 0.155, 0.36], SAND: [V, V] = [[0.150, 0.165, 0.085], [0.400, 0.380, 0.210]], STRAW: [V, V] = [[0.215, 0.185, 0.085], [0.470, 0.385, 0.200]], DOCKS: [V, V] = [[0.066, 0.092, 0.034], [0.170, 0.170, 0.060]];
/** The six kinds, near and further off, numbered as the course numbers its own. */
function shapes(low: boolean): [THREE.BufferGeometry, THREE.BufferGeometry][] {
  const mound = (seed: number, leaf: Cell, [base, tip]: [V, V], size: number, cards: number, flower?: V, bloom?: Cell, share?: number, full = false): [THREE.BufferGeometry, THREE.BufferGeometry] => [shrub(seed, 'dome', low ? Math.min(62, Math.round(cards * 0.52)) : cards, size * (low ? (cards > 150 ? 1.95 : 1.22) : 1), base, tip, flower, { leaf, bloom, share, full }), shrub(seed, 'dome', 24, (cards > 150 ? 0.61 : size * 1.75), base, tip, flower, { leaf, bloom, share, full })];
  const tuft = (seed: number, n: number, wide: number, [base, tip]: [V, V], leaf: Cell, drift: number): [THREE.BufferGeometry, THREE.BufferGeometry] => [shrub(seed, 'grass', low ? Math.ceil(n * 0.6) : n, wide, base, tip, undefined, { leaf, drift }), shrub(seed, 'grass', 4, wide * 1.3, base, tip, undefined, { leaf, drift: drift * 0.65 })];
  return [
    mound(311, WHIN, LEAF, 0.215, 230, GOLD, PEAS, 0.62, true), mound(312, WHIN, LEAF, 0.215, 220, GOLD, PEAS, 0.07, true), mound(313, LING, LINGS, 0.36, 92, BELL, BELLS, 0.68, true),
    tuft(314, 13, 0.95, SAND, MARRAM, 0.5), tuft(315, 12, 1.05, STRAW, HAY, 0.66), mound(316, DOCK, DOCKS, 0.42, 60, [0.36, 0.16, 0.34], HEADS, 0.16),
  ];
}
const FAR: ([V, V] | null)[] = [[[0.085, 0.095, 0.028], [0.44, 0.33, 0.05]], [[0.04, 0.062, 0.025], [0.10, 0.125, 0.042]], [[0.07, 0.05, 0.045], [0.20, 0.105, 0.145]], null, null, null];

export function linksPlants(course: Course, area: Area, q: Quality, time: { value: number }): Scatter {
  const { BUSHES, edgeOf, groundHeight, shoreAt } = course, low = q.level === 'low', r = rng(4413), bush = treeMaterial(time, 0.8, true, leaves()), tint = (t: number): V => [0.78 + t * 0.5, 0.84 + t * 0.34, 0.86 + t * 0.22], lists: Plant[][] = Array.from({ length: 8 }, () => []);
  for (const b of BUSHES) lists[b.kind].push({ x: b.x, y: b.y, z: b.z, sx: b.s, sy: b.h, sz: b.s, turn: b.kind === 3 || b.kind === 4 ? (b.turn % 0.9) - 0.4 : b.turn, tint: tint(b.tint) }); // the grasses all lean with the wind
  for (const { kind, plant } of auldPlants()) lists[kind].push(plant);
  // Where the holes end the whins close in, two and three deep, with marram and hay between.
  thicket(border(course, 1.7, 1.3), 61, (r, k) => { const t = r() + k * 0.5, s = 1.05 + r() * 0.6, grass = t > 0.72; return { list: lists[grass ? (r() < 0.5 ? 3 : 4) : t < 0.4 ? 0 : 1], s: grass ? s * 0.8 : s, h: grass ? s * 0.95 : s * (0.95 + r() * 0.4), out: r() * 0.7, tint: tint(r()) }; });
  thicket(border(course, 2.4, 3.6), 62, (r, k) => { const s = 1.4 + r() * 0.9, t = r() - k * 0.4; return t > 0.86 ? null : { list: lists[t < 0.42 ? 0 : 1], s, h: s * (1.05 + r() * 0.4), out: r() * 1.8, tint: tint(r()) }; });
  // Open links beyond, all the way to the dunes: islands of whin in a sea of hay. Seen only from afar.
  const want = 2600 * q.canopy;
  for (let i = 0, n = 0; n < want && i < want * 9; i++) {
    const x = area.x0 - 420 + r() * (area.x1 - area.x0 + 760), d = area.d0 - 200 + r() * (area.d1 - area.d0 + 500), e = edgeOf(x, d); if (e < 8 || (e > 160 && r() < 0.6)) continue; const c = shoreAt(x, d); if (c < 30) continue;
    const y = groundHeight(x, -d); if (y < 2.4 || AULD.inView(x, -d) || (x > -4330 && d < 5085)) continue; const k = noise2(x * 0.013 + 3, d * 0.013) + fbm2(x * 0.04, d * 0.04, 2) * 0.5; if (k < 0.02) continue; n++;
    const s = 1.6 + r() * 1.9; lists[noise2(x * 0.05, d * 0.05) + r() * 0.5 > 0.3 ? 6 : 7].push({ x, y: y - 0.1, z: -d, sx: s, sy: s * (0.75 + r() * 0.35), sz: s, turn: r() * 6.28, tint: tint(r()) });
  }
  const near = { low: 26, medium: 38, high: 55 }[q.level], reach = { low: 100, medium: 180, high: 270 }[q.level], made = shapes(low);
  const lump = (i: number) => blobs(171 + i, 'bush', ...FAR[i]!);
  return new Scatter([
    ...made.map(([a, b], i): PlantKind => ({ near: a, far: b, material: bush, plants: lists[i], detail: near * 0.7, reach: i < 2 ? reach * 2.4 : i === 2 ? reach * 1.2 : reach, shades: false, last: FAR[i] ? { shape: lump(i), beyond: { low: 17, medium: 44, high: 120 }[q.level] } : undefined })),
    ...[0, 1].map((i): PlantKind => ({ near: made[i][1], far: made[i][1], material: bush, plants: lists[6 + i], detail: 0, reach: 1500, shades: false, last: { shape: lump(i), beyond: { low: 45, medium: 110, high: 260 }[q.level] } })),
  ]);
}

/** Round the Old House: heather and hay in the stone troughs, and a clipped edge of whin along the foot of the walls. */
export function auldPlants(): { kind: number; plant: Plant }[] {
  const H = AULD, r = rng(1754), out: ReturnType<typeof auldPlants> = [], add = (kind: number, u: number, v: number, s: number, h = s, y = -0.03) => { const p = H.fromHouse(u, v), t = r(); out.push({ kind, plant: { x: p.x, z: p.z, y: H.ground + y, sx: s, sy: h, sz: s, turn: r() * 6.28, tint: [0.84 + t * 0.34, 0.88 + t * 0.22, 0.86 + t * 0.2] } }); };
  for (const f of H.fittings) if (f.kind === 'urn') { add(2, f.u, f.v, 0.36, 0.34, 0.66); add(4, f.u, f.v, 0.2, 0.42, 0.68); }
  for (let u = -9.2; u < 9.4; u += 0.7) { add(r() < 0.55 ? 2 : 5, u, -5.7 - r() * 0.3, 0.42 + r() * 0.16); } for (const k of [-1, 1]) for (let v = -4.6; v < 1.6; v += 0.7) add(r() < 0.6 ? 2 : 1, k * 10.25, v, 0.42 + r() * 0.14);
  for (const k of [-1, 1]) for (let v = 6; v < 12; v += 0.75) add([2, 4, 2, 1][Math.floor(r() * 4)], k * 11.7, v, 0.42 + r() * 0.16); for (let u = -10.6; u < 10.8; u += 0.75) if (Math.abs(u) > 2.9) add([2, 4, 2, 5][Math.floor(r() * 4)], u, 12.65, 0.4 + r() * 0.16);
  return out;
}
/** A few of each for the view from the clubhouse. */
export function linksGrowth(low: boolean, time: { value: number }) { const s = shapes(low); return { bush: treeMaterial(time, 0.8, true, leaves()), whin: s[0][0], green: s[1][0], heather: s[2][0], marram: s[3][0], hay: s[4][0] }; }
