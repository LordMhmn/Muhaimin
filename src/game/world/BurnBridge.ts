import * as THREE from 'three';
import type { Bridge } from '../../../shared/layout';
import { Skin, pattern, type V } from './HouseKit';

/** Weathered whinstone laid in rough courses, no two stones alike, with lichen and a little moss in the joints. */
const rubble = () => pattern(1.6, 0.95, (g, n, r) => {
  const rows = 8, h = n / rows; g.fillStyle = '#3b372b'; g.fillRect(0, 0, n, n);
  for (let j = 0; j < rows; j++) { let x = 0; while (x < n) { let w = 46 + r() * 62; if (n - x - w < 40) w = n - x; const l = 35 + r() * 16, u = 36 + r() * 16, s = 7 + r() * 9, top = j * h + 1.5 + r() * 2, tall = h - 4 - r() * 3, f = g.createLinearGradient(0, top, 0, top + tall); f.addColorStop(0, `hsl(${u} ${s}% ${l * 1.1}%)`); f.addColorStop(1, `hsl(${u} ${s}% ${l * 0.78}%)`); g.fillStyle = f; g.beginPath(); g.roundRect(x + 1.6, top, w - 3.4, tall, 7 + r() * 5); g.fill();
    for (let k = 0; k < 22; k++) { g.fillStyle = r() < 0.55 ? `rgba(34,31,24,${0.05 + r() * 0.1})` : `rgba(196,190,160,${0.04 + r() * 0.09})`; g.fillRect(x + 3 + r() * (w - 10), top + 2 + r() * (tall - 6), 2 + r() * 8, 1 + r() * 4); }
    if (r() < 0.3) { g.fillStyle = `rgba(104,112,58,${0.16 + r() * 0.2})`; g.beginPath(); g.ellipse(x + r() * w, top + tall, 8 + r() * 16, 3 + r() * 5, 0, 0, 7); g.fill(); } x += w; } }
}, 1552);

/** The old bridge over the burn at Auldhaven: one low stone arch with a ring of cut stones, a kerb worn smooth, and a cobbled back hardly wider than a man and his bag. */
export function burnBridge(b: Bridge, rise: number, ground: (x: number, d: number) => number, wide: number, fine: boolean): THREE.Mesh {
  const k = new Skin(), L = b.half, sin = Math.sin(b.hd), cos = Math.cos(b.hd), W = wide + 0.16, N = fine ? 48 : 24, out = 0.17;
  const at = (v: number, y: number, u: number): V => [b.x + sin * v + cos * u, y, -(b.d + cos * v - sin * u)], hump = (v: number) => b.y0 + ((b.y1 - b.y0) * (v + L)) / (2 * L) + rise * Math.max(0, 1 - (v / L) ** 2);
  const R = Math.min(2.35, L * 0.55), spring = Math.min(b.y0, b.y1) - 1.05, crown = hump(0) - 0.42, arch = (v: number) => (Math.abs(v) >= R ? -99 : spring + (crown - spring) * Math.sqrt(1 - (v / R) ** 2)), kerb = (v: number) => hump(v) + 0.2 + 0.05 * (v / L) ** 2;
  // Closer steps by the feet of the arch, where it falls steeply.
  const line: number[] = []; for (let i = 0; i <= N; i++) line.push(-L + (2 * L * i) / N); for (let i = 0; i <= N / 2; i++) line.push(-Math.cos((Math.PI * i) / (N / 2)) * R); line.sort((p, q) => p - q);
  for (const side of [-1, 1]) {
    const face = side * (W + out);
    for (let i = 0; i + 1 < line.length; i++) {
      const v = line[i], w = line[i + 1], m = (v + w) / 2; if (w - v < 1e-4) continue; const foot = (q: number) => { const [x, , z] = at(q, 0, face); return Math.min(ground(x, -z) - 0.25, hump(q) - 0.3); }, on = Math.abs(m) < R, lo = (q: number) => (on ? Math.max(arch(q), spring - 0.5) : Math.min(foot(q), spring - 0.4));
      k.quad([at(v, lo(v), face), at(w, lo(w), face), at(w, kerb(w), face), at(v, kerb(v), face)], [[v, lo(v)], [w, lo(w)], [w, kerb(w)], [v, kerb(v)]]);
      // The kerb: its flat top and the face toward the road.
      k.quad([at(v, kerb(v), face), at(w, kerb(w), face), at(w, kerb(w), face - side * 0.27), at(v, kerb(v), face - side * 0.27)], [[v * 0.6, 0.02], [w * 0.6, 0.02], [w * 0.6, 0.19], [v * 0.6, 0.19]]);
      k.quad([at(v, hump(v) - 0.05, face - side * 0.27), at(w, hump(w) - 0.05, face - side * 0.27), at(w, kerb(w), face - side * 0.27), at(v, kerb(v), face - side * 0.27)], [[v * 0.6, 0.2], [w * 0.6, 0.2], [w * 0.6, 0.42], [v * 0.6, 0.42]]);
    }
    for (const e of [-1, 1]) k.quad([at(e * L, hump(e * L) - 0.6, face), at(e * L, hump(e * L) - 0.6, face - side * 0.27), at(e * L, kerb(e * L), face - side * 0.27), at(e * L, kerb(e * L), face)], [[0, 0], [0.27, 0], [0.27, 0.85], [0, 0.85]]);
    // The ring of the arch, its stones standing on edge and proud of the wall.
    const n = N / 2; let run = 0; for (let i = 0; i < n; i++) { const p = (Math.PI * i) / n, q = (Math.PI * (i + 1)) / n, on = (a: number, r: number, u: number) => at(-Math.cos(a) * (R + r), spring + Math.sin(a) * (crown - spring + r), u), l = Math.hypot((Math.cos(p) - Math.cos(q)) * R, (Math.sin(q) - Math.sin(p)) * (crown - spring)), F = face + side * 0.035, T = 0.27; k.quad([on(p, 0, F), on(q, 0, F), on(q, T, F), on(p, T, F)], [[0.05, run], [0.05, run + l], [0.32, run + l], [0.32, run]]); k.quad([on(p, T, F), on(q, T, F), on(q, T, face), on(p, T, face)], [[0.1, run], [0.1, run + l], [0.14, run + l], [0.14, run]]); run += l; }
  }
  // The vault underneath, and the cobbles.
  let run = 0; const n = N / 2; for (let i = 0; i < n; i++) { const p = -Math.cos((Math.PI * i) / n) * R, q = -Math.cos((Math.PI * (i + 1)) / n) * R, P = Math.max(spring, arch(p)), Q = Math.max(spring, arch(q)), l = Math.hypot(q - p, Q - P), F = W + out + 0.035; k.quad([at(p, P, -F), at(q, Q, -F), at(q, Q, F), at(p, P, F)], [[0, run], [0, run + l], [2 * F, run + l], [2 * F, run]]); run += l; }
  for (let i = 0; i < N; i++) { const v = -L + (2 * L * i) / N, w = -L + (2 * L * (i + 1)) / N, U = W - 0.08; k.quad([at(v, hump(v), -U), at(w, hump(w), -U), at(w, hump(w), U), at(v, hump(v), U)], [[-U * 1.3, v * 1.3], [-U * 1.3, w * 1.3], [U * 1.3, w * 1.3], [U * 1.3, v * 1.3]]); }
  const m = new THREE.Mesh(k.geometry(), rubble()); m.castShadow = m.receiveShadow = true; m.name = 'burn bridge'; return m;
}
