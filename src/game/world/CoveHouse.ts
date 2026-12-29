/** Cobble Cove's clubhouse: a low lodge in silvered cedar shingle on a foot of beach cobbles, with a glazed gable, a stone chimney and a fire outside. */
import * as THREE from 'three';
import type { Course } from '../../../shared/course';
import { CHAIR_OUT, COVE as H, type Fitted } from '../../../shared/houses';
import { rng } from '../../../shared/math';
import type { Clubhouse } from './Clubhouse';
import { Skin, beam, detail, facing, lantern, lettered, mul, pattern, peak, raise, sash, soft, within, type Put, type V } from './HouseKit';
import { Solids, box, cyl } from './Props';
import type { Plant } from './Scatter';

const P = H.low, G = H.up;
const TRIM: V = [0.74, 0.76, 0.74], TIMBER: V = [0.255, 0.2, 0.155], DRIFT: V = [0.33, 0.295, 0.25], IRON: V = [0.035, 0.038, 0.042], CAP: V = [0.37, 0.36, 0.34], NAVY: V = [0.035, 0.075, 0.14], TEAL: V = [0.1, 0.27, 0.29], SAIL: V = [0.78, 0.77, 0.71], PANE: V = [0.045, 0.07, 0.08];
/** The long roof, over the rooms and on down over the deck: v and height. The gable's: u and height. */
const BACK: [number, number][] = [[-5.7, G + 2.62], [-2, G + 5.45]], FRONT: [number, number][] = [[4.95, G + 2.5], [1.2, G + 3.18], [-2, G + 5.45]];
const RIDGE = G + 5.95, EAVE = G + 2.72, PITCH = (RIDGE - EAVE) / 4.2, over = (u: number) => RIDGE - Math.abs(u - 6.5) * PITCH;
const PENDANTS = [-7.6, -3.5, 0.8], POSTS = [-9.58, -5.55, -1.45, 2.6];

const shingles = (hue: number, sat: number, light: number, seed: number, metres: number) => pattern(metres, 0.92, (g, n, r) => {
  const rows = 8, h = n / rows; g.fillStyle = `hsl(${hue} ${sat}% ${light * 0.4}%)`; g.fillRect(0, 0, n, n);
  for (let j = 0; j < rows; j++) { let x = -r() * 40; const from = x; while (x < from + n) { const w = Math.min(26 + r() * 44, from + n - x + 0.5), l = light * (0.78 + r() * 0.44), y = j * h, drop = r() * 5; for (const o of [0, n]) { const f = g.createLinearGradient(0, y, 0, y + h); f.addColorStop(0, `hsl(${hue + r() * 8} ${sat}% ${l * 0.92}%)`); f.addColorStop(0.8, `hsl(${hue} ${sat}% ${l * 1.08}%)`); f.addColorStop(1, `hsl(${hue} ${sat}% ${l * 0.62}%)`); g.fillStyle = f; g.fillRect(x + o + 1.5, y + 3, w - 3, h - 3 - drop); g.fillStyle = 'rgba(0,0,0,.07)'; for (let k = 0; k < 4; k++) g.fillRect(x + o + 3 + r() * (w - 6), y + 5, 1.2, h - 12); } x += w; } }
}, seed);
export const cobbles = () => pattern(1.5, 0.95, (g, n, r) => {
  g.fillStyle = '#4b4741'; g.fillRect(0, 0, n, n); const at: [number, number, number][] = []; for (const [q, tries] of [[44, 60], [33, 200], [23, 500], [14, 900]]) for (let i = 0; i < tries; i++) { const x = r() * n, y = r() * n, s = q * (0.85 + r() * 0.3); if (at.every(([a, b, c]) => { const dx = Math.min(Math.abs(a - x), n - Math.abs(a - x)), dy = Math.min(Math.abs(b - y), n - Math.abs(b - y)); return Math.hypot(dx, dy * 1.18) > (c + s) * 0.93; })) at.push([x, y, s]); }
  for (const [x, y, s] of at) { const hue = 28 + r() * 22, l = 40 + r() * 26, sat = 5 + r() * 12, turn = r() * 0.8 - 0.4; for (const a of [-n, 0, n]) for (const b of [-n, 0, n]) { if (x + a < -s || x + a > n + s || y + b < -s || y + b > n + s) continue; g.save(); g.translate(x + a, y + b); g.rotate(turn); const f = g.createRadialGradient(-s * 0.25, -s * 0.35, s * 0.1, 0, 0, s * 1.05); f.addColorStop(0, `hsl(${hue} ${sat}% ${l * 1.18}%)`); f.addColorStop(0.65, `hsl(${hue} ${sat}% ${l * 0.92}%)`); f.addColorStop(1, `hsl(${hue} ${sat}% ${l * 0.48}%)`); g.fillStyle = f; g.beginPath(); g.ellipse(0, 0, s, s * 0.84, 0, 0, 7); g.fill(); g.restore(); } }
}, 41);

function shell(s: Solids, wall: Skin, stone: Skin, roof: Skin, panes: Solids, lamps: Solids): void {
  const r = rng(61), home = new THREE.Matrix4(), put = within(s, home), glow = within(lamps, home);
  const open = (u: number, v: number, turn: number, w: number, h: number, y: number, cols: number, rows: number) => { const m = facing(u, 0, v, turn); sash(within(s, m), within(panes, m), TRIM, PANE, w, h, y, cols, rows); };
  // Walls of shingle, with the ends carried up under the roof.
  wall.face([[-10, G, 1], [3, G, 1], [3, G + 3.2, 1], [-10, G + 3.2, 1]], [1, 0, 0], [0, 1, 0]).face([[-10, 0, -5], [3, 0, -5], [3, G + 3.1, -5], [-10, G + 3.1, -5]], [1, 0, 0], [0, 1, 0]); wall.face([[-10, 0, -5], [-10, 0, 1], [-10, G + 3.2, 1], [-10, G + 5.38, -2], [-10, G + 3.08, -5]], [0, 0, 1], [0, 1, 0]);
  for (const v of [-5, 6.5]) wall.face([[3, 0, v], [10, 0, v], [10, over(10) - 0.05, v], [6.5, RIDGE - 0.05, v], [3, over(3) - 0.05, v]], [1, 0, 0], [0, 1, 0]); for (const u of [3, 10]) wall.face([[u, 0, -5], [u, 0, 6.5], [u, over(u), 6.5], [u, over(u), -5]], [0, 0, 1], [0, 1, 0]);
  // A foot of cobbles under a ledge, all the way round but for the doors.
  const foot = G + 0.62, base = (a: number, b: number, c: number, d: number, from = 0) => { stone.block(a, b, c, d, from, foot); put(box(b - a + 0.06, 0.07, d - c + 0.06), CAP, (a + b) / 2, foot + 0.03, (c + d) / 2); };
  base(-10.12, 3.1, -5.14, -4.9); base(2.9, 10.14, -5.14, -4.9); base(-10.14, -9.9, -5.1, 1.1); base(9.9, 10.14, -5.1, 6.6); base(-10.1, -4.75, 0.9, 1.13, G); base(-2.25, 3, 0.9, 1.13, G); base(2.86, 4.0, 6.4, 6.64); base(9.0, 10.14, 6.4, 6.64); base(4.0, 9.0, 6.4, 6.62); base(2.87, 3.1, 1.1, 1.75, G); base(2.87, 3.1, 5.0, 6.55, G);
  for (const [u, v, h] of [[-10, 1, G + 3.0], [-10, -5, G + 2.85], [10, 6.5, over(10) - 0.2], [10, -5, over(10) - 0.2], [3, 6.5, over(3) - 0.2]]) put(box(0.2, h - foot, 0.2), TRIM, u, (h + foot) / 2, v);

  // The roofs, boarded underneath, with a deep fascia.
  roof.slope(BACK, -10.7, 5.9).slope(FRONT, -10.7, 5.9); roof.slope([[2.3, EAVE], [6.5, RIDGE]], -5.7, 7.25, true).slope([[10.7, EAVE], [6.5, RIDGE]], -5.7, 7.25, true);
  const under = new Skin(), drop = (l: [number, number][]) => l.map(([a, b]) => [a, b - 0.11] as [number, number]); under.slope(drop(BACK), -10.68, 5.8).slope(drop(FRONT), -10.68, 2.98).slope([[2.32, EAVE - 0.11], [6.5, RIDGE - 0.11]], -5.68, 7.22, true).slope([[10.68, EAVE - 0.11], [6.5, RIDGE - 0.11]], -5.68, 7.22, true); s.add(under.geometry(), mul(DRIFT, 0.8));
  for (const l of [BACK, FRONT]) for (let k = 0; k + 1 < l.length; k++) beam(s, TRIM, [-10.72, l[k][1] - 0.09, l[k][0]], [-10.72, l[k + 1][1] - 0.09, l[k + 1][0]], 0.07, 0.26); for (const v of [-5.72, 7.27]) for (const k of [-1, 1]) beam(s, TRIM, [6.5 + k * 4.24, EAVE - 0.12, v], [6.5, RIDGE - 0.09, v], 0.07, 0.28); const fall = Math.atan(PITCH); for (const v of [-5.72, 7.27]) { peak(s, TRIM, 6.5, RIDGE - 0.09, v, 0.28, 0.07, fall); for (const k of [-1, 1]) put(box(0.27, 0.3, 0.09), TRIM, 6.5 + k * 4.2, EAVE - 0.143, v); } peak(s, TRIM, -10.72, G + 5.36, -2, 0.26, 0.07, 0.64, true);
  put(box(13.1, 0.17, 0.06), TRIM, -4.2, G + 2.42, 4.97); put(cyl(0.055, 0.055, 13.1, 8), mul(CAP, 0.7), -4.2, G + 2.46, 5.05, 0, 0, Math.PI / 2); put(box(13.1, 0.17, 0.06), TRIM, -4.2, G + 2.54, -5.72); put(box(0.06, 0.17, 12.95), TRIM, 10.72, EAVE - 0.08, 0.78); put(box(0.06, 0.17, 2.3), TRIM, 2.28, EAVE - 0.08, 6.1);
  for (const k of [-1, 1]) { put(box(16.4, 0.03, 0.19), mul(CAP, 0.55), -2.5, G + 5.45 - 0.035, -2 + k * 0.075, k * 0.63); put(box(0.19, 0.03, 12.92), mul(CAP, 0.55), 6.5 + k * 0.075, RIDGE - 0.035, 0.775, 0, 0, -k * Math.atan(PITCH)); }
  // A timber truss under the front of the gable.
  for (const k of [-1, 1]) { beam(s, TIMBER, [6.5 + k * 3.95, over(10.45) - 0.24, 7.05], [6.5, RIDGE - 0.27, 7.05], 0.16, 0.2); beam(s, TIMBER, [6.5, G + 3.95, 7.05], [6.5 + k * 1.42, over(7.92) - 0.3, 7.05], 0.13); beam(s, TIMBER, [6.5 + k * 3.35, G + 2.2, 6.55], [6.5 + k * 3.35, G + 2.95, 7.1], 0.13); } beam(s, TIMBER, [2.95, G + 3.0, 7.05], [10.05, G + 3.0, 7.05], 0.17, 0.2); beam(s, TIMBER, [6.5, G + 3.0, 7.05], [6.5, RIDGE - 0.3, 7.05], 0.16);

  // The glazed gable: tall windows, a beam, and panes that follow the roof.
  open(6.5, 6.53, 0, 4.7, 1.86, G + 1.72, 5, 3); { const at = (u: number, y: number): V => [u, y, 6.55], g = new Skin().face([at(4.15, G + 3.22), at(8.85, G + 3.22), at(8.85, over(8.85) - 0.45), at(6.5, RIDGE - 0.62), at(4.15, over(4.15) - 0.45)], [1, 0, 0], [0, 1, 0]); panes.add(g.geometry(), PANE); const f: V[] = [at(4.15, G + 3.2), at(8.85, G + 3.2), at(8.85, over(8.85) - 0.45), at(6.5, RIDGE - 0.62), at(4.15, over(4.15) - 0.45)]; f.forEach((p, i) => beam(s, TRIM, p, f[(i + 1) % 5], 0.11)); for (const u of [5.09, 6.03, 6.97, 7.91]) beam(s, TRIM, at(u, G + 3.2), at(u, over(u) - 0.52), 0.05); }
  // Doors to the deck, windows beside them, and glass from the gable room on to the deck.
  { const m = facing(-3.5, 0, 1.03, 0), w = within(s, m), g = within(panes, m); g(box(2.2, 2.2, 0.03), PANE, 0, G + 1.15, 0); for (const k of [-1, 1]) { w(box(0.14, 2.42, 0.16), TRIM, k * 1.19, G + 1.21, 0.03); w(box(0.09, 2.2, 0.08), NAVY, k * 0.62, G + 1.12, 0.03); w(box(0.09, 2.2, 0.08), NAVY, k * 0.055, G + 1.12, 0.03); w(box(0.52, 0.62, 0.05), NAVY, k * 0.33, G + 0.33, 0.03); w(box(0.52, 0.09, 0.08), NAVY, k * 0.33, G + 2.17, 0.03); w(box(0.52, 0.035, 0.05), NAVY, k * 0.33, G + 1.4, 0.03); w(box(0.44, 0.55, 0.04), TRIM, k * 0.9, G + 0.28, 0.02); w(cyl(0.012, 0.012, 0.3, 8), [0.5, 0.42, 0.28], k * 0.055, G + 1.12, 0.105); for (const e of [-0.11, 0.11]) w(box(0.018, 0.018, 0.045), [0.5, 0.42, 0.28], k * 0.055, G + 1.12 + e, 0.085); } w(box(2.66, 0.16, 0.2), TRIM, 0, G + 2.36, 0.04); }
  open(-7.6, 1.03, 0, 2.5, 1.25, G + 1.4, 4, 2); open(0.5, 1.03, 0, 2.2, 1.25, G + 1.4, 4, 2); open(2.97, 3.38, -Math.PI / 2, 2.9, 2.14, G + 1.12, 4, 3);
  for (const u of [-7.5, -3.5, 0.5, 6.5]) open(u, -5.03, Math.PI, 1.7, 1.15, G + 1.5, 3, 2); open(-10.03, -2, -Math.PI / 2, 2.2, 1.2, G + 1.5, 4, 2); open(10.03, 4.2, Math.PI / 2, 1.9, 1.3, G + 1.5, 3, 2); open(10.03, -3, Math.PI / 2, 1.5, 1.2, G + 1.5, 3, 2);

  // The chimney of cobbles.
  stone.block(9.95, 11.15, -0.7, 1.7, 0, G + 2.2).block(10.1, 11.02, -0.2, 1.2, G + 2.6, G + 6.7); put(box(1.3, 0.09, 2.5), CAP, 10.55, G + 2.2, 0.5);
  { const lo = [9.95, 11.15, -0.7, 1.7], hi = [10.1, 11.02, -0.2, 1.2], y0 = G + 2.24, y1 = G + 2.72, at = (r: number[], u: number, v: number, y: number): V => [r[u], y, r[v]]; for (const v of [2, 3]) stone.face([at(lo, 0, v, y0), at(lo, 1, v, y0), at(hi, 1, v, y1), at(hi, 0, v, y1)], [1, 0, 0], [0, 0.7, v === 2 ? 0.7 : -0.7]); for (const u of [0, 1]) stone.face([at(lo, u, 2, y0), at(lo, u, 3, y0), at(hi, u, 3, y1), at(hi, u, 2, y1)], [0, 0, 1], [0, 1, 0]); } put(box(1.14, 0.13, 1.62), CAP, 10.56, G + 6.76, 0.5); for (const v of [0.12, 0.88]) put(cyl(0.13, 0.16, 0.42, 14), [0.36, 0.17, 0.1], 10.56, G + 7.02, v);

  // The deck: silver boards, three broad steps the whole way along, a rail at the end.
  put(box(13, G - 0.05, 5.2), mul(TIMBER, 0.6), -3.5, (G - 0.05) / 2, 3.6); for (let i = 0, n = 36; i < n; i++) { const d = 5.24 / n; put(box(13.05, 0.05, d - 0.012), mul(DRIFT, 0.82 + r() * 0.34), -3.5, G - 0.025, 1 + (i + 0.5) * d); }
  const rise = (G - P) / 3; for (let i = 0; i < 3; i++) { const y = G - (i + 1) * rise + rise * 0.5, v = 6.2 + i * 0.467; put(box(13, y + rise - 0.045, 0.03), mul(TIMBER, 0.75), -3.5, (y + rise - 0.045) / 2, v + 0.012); for (let k = 0; k < 3; k++) put(box(13.04, 0.045, 0.148), mul(DRIFT, 0.86 + r() * 0.3), -3.5, y - 0.022, v + 0.075 + k * 0.158); } put(box(0.1, G + 0.1, 1.4), TIMBER, -10.05, G / 2 - 0.05, 6.9);
  for (const u of POSTS) { stone.block(u - 0.24, u + 0.24, 4.26, 4.74, G, G + 0.72); put(box(0.56, 0.07, 0.56), CAP, u, G + 0.75, 4.5); put(box(0.21, 1.75, 0.21), TIMBER, u, G + 1.62, 4.5); for (const k of [-1, 1]) if (u + k * 0.7 > -10 && u + k * 0.7 < 3) beam(s, TIMBER, [u, G + 1.72, 4.5], [u + k * 0.62, G + 2.36, 4.5], 0.12); }
  beam(s, TIMBER, [-10.45, G + 2.47, 4.5], [2.95, G + 2.47, 4.5], 0.18, 0.2); for (let u = -10.25; u < 2.92; u += 0.94) beam(s, mul(TIMBER, 0.9), [u, G + 3.0, 1.05], [u, G + 2.35, 4.85], 0.08, 0.14);
  for (const v of [1.2, 2.85, 4.5, 6.1]) put(box(0.1, 0.98, 0.1), TIMBER, -9.95, G + 0.49, v); put(box(0.15, 0.055, 5.1), DRIFT, -9.95, G + 0.98, 3.65); for (let i = 0; i < 5; i++) put(cyl(0.011, 0.011, 4.95, 6), IRON, -9.95, G + 0.16 + i * 0.15, 3.65, Math.PI / 2);

  // The terrace: big grey flags, and low walls of cobbles to sit on, open in the middle and by the steps.
  const [a, b, , d] = H.terrace, c = 6.55; put(box(b - a, 1.1, d - c), [0.24, 0.24, 0.23], 0, P - 0.565, (c + d) / 2); for (let j = 0, v = c; v < d - 0.01; j++) { const w = [0.92, 1.16, 0.78][j % 3], e = Math.min(w, d - v); for (let u = a - (j % 2) * 0.6; u < b; ) { const l = 0.8 + r() * 0.85, x0 = Math.max(a, u), x1 = Math.min(b, u + l); if (x1 - x0 > 0.06) { const t = 0.86 + r() * 0.26, q = r(); put(box(x1 - x0 - 0.025, 0.03, e - 0.025), mul(q < 0.25 ? [0.31, 0.275, 0.225] : q < 0.6 ? [0.265, 0.28, 0.28] : [0.33, 0.32, 0.295], t), (x0 + x1) / 2, P - 0.014, v + e / 2); } u += l; } v += w; }
  const low = (u0: number, v0: number, u1: number, v1: number) => { stone.block(u0, u1, v0, v1, -0.4, P + 0.42); put(soft(u1 - u0 + 0.07, 0.07, v1 - v0 + 0.07, 0.02), CAP, (u0 + u1) / 2, P + 0.45, (v0 + v1) / 2); }; low(-10.64, 8.85, -10.36, 14.04); low(10.36, 6.52, 10.64, 14.04); low(-10.36, 13.76, -2.4, 14.04); low(1.2, 13.76, 10.36, 14.04);
  for (const u of [-10.5, 10.5]) { stone.block(u - 0.23, u + 0.23, 13.67, 14.13, -0.4, P + 0.56); put(soft(0.56, 0.08, 0.56, 0.02), CAP, u, P + 0.59, 13.9); }
  for (const u of [-2.62, 1.42]) { stone.block(u - 0.27, u + 0.27, 13.63, 14.17, -0.4, P + 0.78); put(soft(0.64, 0.08, 0.64, 0.02), CAP, u, P + 0.81, 13.9); lantern((g, k, x, y, z, ...q) => put(g, k, x + u, y, z + 13.9, ...q), (g, k, x, y, z, ...q) => glow(g, k, x + u, y, z + 13.9, ...q), IRON, P + 1.005, 0, 0.2); }
  // Lanterns: over the deck, by the doors and on either side of the great window.
  for (const u of PENDANTS) { put(cyl(0.008, 0.008, 0.5, 6), IRON, u, G + 2.62, 2.9); lantern((g, k, x, y, z, ...q) => put(g, k, x + u, y, z + 2.9, ...q), (g, k, x, y, z, ...q) => glow(g, k, x + u, y, z + 2.9, ...q), IRON, G + 2.18, 0, 0.21); }
  for (const [u, v] of [[-5.0, 1], [-2.0, 1], [3.6, 6.5], [9.4, 6.5]]) { put(box(0.1, 0.05, 0.2), IRON, u, G + 2.08, v + 0.1); lantern((g, k, x, y, z, ...q) => put(g, k, x + u, y, z + v + 0.18, ...q), (g, k, x, y, z, ...q) => glow(g, k, x + u, y, z + v + 0.18, ...q), IRON, G + 1.82, 0, 0.16); }
  put(box(3.1, 0.62, 0.06), mul(TIMBER, 0.7), -3.5, G + 2.02, 4.92); for (const u of [-4.7, -2.3]) put(cyl(0.01, 0.01, 0.2, 6), IRON, u, G + 2.42, 4.92);
}

/** A garden chair of broad slats, leaning back. */
function recliner(put: Put, c: V): void {
  for (let i = 0; i < 6; i++) put(soft(0.52, 0.024, 0.078, 0.008), c, 0, 0.445 - i * 0.012, 0.235 - i * 0.088, -0.1); const tall = [0.6, 0.7, 0.75, 0.7, 0.6]; for (let i = 0; i < 5; i++) put(soft(0.096, tall[i], 0.022, 0.008), mul(c, 0.94 + (i % 2) * 0.08), (i - 2) * 0.105, 0.4 + (tall[i] / 2) * 0.965, -0.235 - (tall[i] / 2) * 0.26, -0.264); put(soft(0.54, 0.07, 0.024, 0.008), mul(c, 0.85), 0, 0.76, -0.365, -0.264);
  for (const k of [-1, 1]) { put(soft(0.125, 0.026, 0.74, 0.01), c, k * 0.335, 0.645, -0.02); put(soft(0.03, 0.64, 0.095, 0.008), mul(c, 0.88), k * 0.31, 0.32, 0.27); put(soft(0.03, 0.6, 0.075, 0.008), mul(c, 0.88), k * 0.31, 0.33, -0.33, 0.12); put(soft(0.028, 0.1, 0.62, 0.008), mul(c, 0.88), k * 0.284, 0.385, -0.03, -0.1); }
}
/** A folding chair of teak and sailcloth. */
function sailChair(put: Put): void {
  put(soft(0.46, 0.022, 0.42, 0.008), NAVY, 0, 0.462, 0.0); put(soft(0.48, 0.24, 0.018, 0.008), NAVY, 0, 0.78, -0.235, -0.12); for (const k of [-1, 1]) { put(soft(0.032, 0.92, 0.032, 0.008), DRIFT, k * 0.25, 0.46, -0.225, -0.07); put(soft(0.032, 0.63, 0.032, 0.008), DRIFT, k * 0.25, 0.315, 0.21); put(soft(0.05, 0.026, 0.5, 0.008), DRIFT, k * 0.25, 0.64, -0.005); put(soft(0.028, 0.03, 0.44, 0.006), DRIFT, k * 0.25, 0.44, 0); }
}
function furnish(s: Solids, f: Fitted, i: number): void {
  const at = facing(f.u, f.up ? G : P, f.v, f.turn), put = within(s, at), r = rng(300 + i);
  if (f.kind === 'recliner') recliner(put, i % 2 ? TEAL : SAIL);
  else if (f.kind === 'square') {
    for (let k = 0; k < 8; k++) put(soft(0.112, 0.03, 0.92, 0.006), mul(DRIFT, 0.9 + (k % 3) * 0.09), (k - 3.5) * 0.117, 0.735, 0); for (const a of [-1, 1]) { put(box(0.78, 0.07, 0.03), mul(DRIFT, 0.8), 0, 0.68, a * 0.4); for (const b of [-1, 1]) put(box(0.065, 0.7, 0.065), DRIFT, a * 0.4, 0.35, b * 0.4); }
    for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2, o = CHAIR_OUT.square!; sailChair(within(s, at.clone().multiply(new THREE.Matrix4().makeRotationY(a + Math.PI).setPosition(Math.sin(a) * o, 0, Math.cos(a) * o)))); }
    if (!f.up) { put(cyl(0.028, 0.028, 2.84, 10), DRIFT, 0, 1.42, 0); put(new THREE.SphereGeometry(0.05, 10, 8), DRIFT, 0, 2.85, 0); put(new THREE.ConeGeometry(1.85, 0.62, 4, 1, true, Math.PI / 4), SAIL, 0, 2.5, 0); put(new THREE.CylinderGeometry(1.85, 1.85, 0.16, 4, 1, true, Math.PI / 4), NAVY, 0, 2.11, 0); put(cyl(0.3, 0.34, 0.1, 12), IRON, 0, 0.05, 0); } else { put(cyl(0.045, 0.055, 0.14, 12), TEAL, 0, 0.82, 0); for (let k = 0; k < 7; k++) put(new THREE.ConeGeometry(0.012, 0.24, 5), k % 2 ? [0.34, 0.24, 0.52] : [0.16, 0.24, 0.1], Math.sin(k) * 0.03, 0.99, Math.cos(k) * 0.03, Math.cos(k) * 0.24, 0, -Math.sin(k) * 0.24); }
  } else if (f.kind === 'settle') {
    put(soft(1.9, 0.07, 0.6, 0.015), DRIFT, 0, 0.35, 0.03); put(soft(1.9, 0.72, 0.05, 0.015), DRIFT, 0, 0.72, -0.28, -0.1); for (const k of [-1, 1]) { put(soft(0.07, 0.66, 0.62, 0.02), mul(DRIFT, 0.88), k * 0.93, 0.33, 0.02); put(soft(0.88, 0.12, 0.54, 0.045, 2), NAVY, k * 0.445, 0.425, 0.05); put(soft(0.4, 0.36, 0.12, 0.05, 2), k < 0 ? SAIL : TEAL, k * 0.6, 0.66, -0.17, -0.28); }
  } else if (f.kind === 'perch') { // half a drift log on two boulders
    put(new THREE.CylinderGeometry(0.27, 0.25, 1.84, 14, 1, false, Math.PI / 2, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 0.8, 1), mul(TIMBER, 1.15), 0, 0.46, 0); put(soft(1.86, 0.03, 0.515, 0.012), mul(DRIFT, 1.2), 0, 0.458, 0); for (const k of [-0.6, 0.6]) put(new THREE.IcosahedronGeometry(0.2, 1).scale(1, 0.75, 1.1), CAP, k, 0.13, 0);
  } else if (f.kind === 'tub') { put(cyl(0.33, 0.25, 0.48, 18), mul(DRIFT, 0.8), 0, 0.24, 0); for (const y of [0.1, 0.38]) put(cyl(0.262 + y * 0.155, 0.258 + y * 0.155, 0.035, 18), IRON, 0, y, 0); put(cyl(0.3, 0.3, 0.02, 16), [0.05, 0.036, 0.024], 0, 0.476, 0); }
  else if (f.kind === 'pit') {
    for (let j = 0; j < 3; j++) for (let k = 0; k < 15; k++) { const a = ((k + (j % 2) * 0.5) / 15) * Math.PI * 2, t = 0.75 + r() * 0.5; put(new THREE.IcosahedronGeometry(0.165, 1).scale(1.05, 0.72, 0.9), mul([0.46, 0.43, 0.38], t), Math.sin(a) * 0.72, 0.09 + j * 0.155, Math.cos(a) * 0.72, 0, a + r() * 0.4, 0); } put(cyl(0.62, 0.62, 0.04, 20), [0.03, 0.028, 0.026], 0, 0.2, 0);
    for (let k = 0; k < 5; k++) { const a = k * 1.257; put(cyl(0.05, 0.06, 0.62, 8), k % 2 ? [0.09, 0.06, 0.045] : [0.17, 0.11, 0.07], Math.sin(a) * 0.17, 0.4, Math.cos(a) * 0.17, Math.cos(a) * -0.85, 0, Math.sin(a) * 0.85); }
  }
}

/** Sage, wild lilac, ice plant, fescue, lupin and rush: numbered as the course numbers its own. */
export function covePlants(): { kind: number; plant: Plant }[] {
  const r = rng(1877), out: ReturnType<typeof covePlants> = [], add = (kind: number, u: number, v: number, s: number, h = s, y?: number) => { const p = H.fromHouse(u, v), t = r(); out.push({ kind, plant: { x: p.x, z: p.z, y: H.ground + (y ?? -0.03), sx: s, sy: h, sz: s, turn: r() * 6.28, tint: [0.84 + t * 0.36, 0.88 + t * 0.24, 0.84 + t * 0.26] } }); };
  for (const f of H.fittings) if (f.kind === 'tub') { add(f.up ? 3 : 1, f.u, f.v, 0.42, f.up ? 0.62 : 0.55, (f.up ? G : P) + 0.44); add(2, f.u, f.v, 0.34, 0.2, (f.up ? G : P) + 0.46); }
  // Drifts outside the low walls, grasses swaying at the corners, and beds against the cobbles.
  for (let v = 6.9; v < 14.3; v += 0.62) for (const k of [-1, 1]) if (k > 0 || v > 9) add([3, 1, 3, 4, 0][Math.floor(r() * 5)], k * (11.25 + r() * 0.5), v, 0.46 + r() * 0.2); for (let u = -10.6; u < 10.9; u += 0.6) if (u < -2.9 || u > 1.9) { add([2, 3, 1, 2, 4][Math.floor(r() * 5)], u, 14.7 + r() * 0.3, 0.44 + r() * 0.18); if (r() < 0.6) add(3, u + 0.3, 15.5 + r() * 0.4, 0.5 + r() * 0.2, 0.62); }
  for (let u = -10; u < 10; u += 0.85) add([0, 1, 0, 3][Math.floor(r() * 4)], u, -5.8 - r() * 0.4, 0.55 + r() * 0.25); for (let v = -5; v < 6; v += 0.75) { add([0, 3, 1][Math.floor(r() * 3)], -10.85 - r() * 0.4, v, 0.5 + r() * 0.22); if (v < -1.2 || v > 2.2) add([1, 0, 3, 4][Math.floor(r() * 4)], 10.95 + r() * 0.4, v, 0.5 + r() * 0.22); }
  for (let u = 4.3; u < 9.4; u += 0.55) add(u % 1.1 < 0.55 ? 1 : 2, u, 7.0, 0.34 + r() * 0.08, 0.34, P);
  for (const [cu, cv, n] of [[-13, 3, 12], [13.6, 4, 14], [-12.6, -6.4, 12], [12.8, -6.2, 12], [13.4, 12.8, 9]]) for (let i = 0; i < n; i++) { const a = i * 2.4, q = 0.46 * Math.sqrt(i); add(i < 3 ? 1 : [3, 0, 4, 5][i % 4], cu + Math.cos(a) * q * 1.5, cv + Math.sin(a) * q, i < 3 ? 0.85 : 0.5 + r() * 0.22, i < 3 ? 0.95 : undefined); }
  return out;
}

export function buildCove(level: 'low' | 'medium' | 'high', { groundHeight, pathSdf, teeSdf }: Course): Clubhouse {
  detail.fine = level !== 'low'; const solid = new Solids(), panes = new Solids(), lamps = new Solids(), wall = new Skin(), stone = new Skin(), roof = new Skin(); shell(solid, wall, stone, roof, panes, lamps);
  return raise(H, level, {
    solid, panes, lamps, furnish, height: groundHeight, skins: [[roof, shingles(28, 7, 31, 12, 1.5)], [wall, shingles(31, 13, 52, 19, 1.35)], [stone, cobbles()]],
    // A walk of old planks from the terrace to the cart path.
    grounds(s) { const r = rng(9); for (let k = 0; k < 260; k++) { const v = 14.2 + k * 0.17, t = Math.max(0, (v - 14.2) / 30), p = H.fromHouse(-0.6 - t * 3, v); if (pathSdf(p.x, -p.z) < 0.35 || teeSdf(p.x, -p.z) < 1.4) break; s.add(box(1.5 + r() * 0.08, 0.06, 0.148), mul(DRIFT, 0.78 + r() * 0.4), p.x, groundHeight(p.x, p.z) + 0.035, p.z, 0, H.ry + 0.1 + (r() - 0.5) * 0.03, 0); } },
    sign: { w: 2.94, h: 0.5, at: [-3.5, G + 2.02, 4.957], material: lettered(1024, 174, (g, w, h) => { g.fillStyle = '#d9d3c4'; g.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(90,78,60,${0.03 + (i % 5) * 0.012})`; g.fillRect(0, (i * 37) % h, w, 1.5); } g.textAlign = 'center'; g.fillStyle = '#16304a'; g.font = '400 96px "Marcellus", "Cormorant Garamond", Georgia, serif'; g.fillText('Cobble Cove', w / 2, 98); g.fillStyle = '#3f6a70'; g.font = '600 32px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText('G O L F   L I N K S', w / 2, 146); }) },
    flag: { u: 12.6, v: 10.2, colour: '#17324f', pole: TRIM }, fire: [-5.6, P + 0.26, 10.8],
  });
}
