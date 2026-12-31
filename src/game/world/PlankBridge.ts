import * as THREE from 'three';
import { BRIDGE_HALF_WIDTH, type Bridge } from '../../../shared/layout';
import { beam, detail, mul, soft, type V } from './HouseKit';
import { Solids, cyl } from './Props';

/** How a course builds its small bridges: the colour of its boards and frame, and what keeps a cart on them. */
interface Way { deck: V; frame: V; metal: V; post: 'square' | 'round'; side: 'rope' | 'cross' | 'cable' }
const WAYS: Record<number, Way> = {
  // Palmera: warm teak with round posts and two sagging ropes.
  0: { deck: [0.34, 0.205, 0.112], frame: [0.235, 0.13, 0.068], metal: [0.42, 0.34, 0.22], post: 'round', side: 'rope' },
  // Cobble Cove: silvered boards, square posts and crossed braces, as on an old pier.
  1: { deck: [0.33, 0.305, 0.265], frame: [0.27, 0.245, 0.21], metal: [0.09, 0.088, 0.085], post: 'square', side: 'cross' },
  // Heron Lagoon: the timber of its lake walls, with steel wire under a broad flat rail.
  4: { deck: [0.40, 0.335, 0.25], frame: [0.30, 0.225, 0.145], metal: [0.46, 0.47, 0.48], post: 'square', side: 'cable' },
};

/** A small timber bridge for the cart path: boards across two curved bearers, on piles that stand in the bed, with posts and a rail along either side. */
export function plankBridge(s: Solids, site: number, b: Bridge, rise: number, ground: (x: number, d: number) => number, fine: boolean): void {
  detail.fine = fine; const w = WAYS[site] ?? WAYS[0], W = BRIDGE_HALF_WIDTH, L = b.half, sin = Math.sin(b.hd), cos = Math.cos(b.hd);
  const top = (v: number) => b.y0 + ((b.y1 - b.y0) * (v + L)) / (2 * L) + rise * Math.max(0, 1 - (v / L) ** 2), at = (v: number, u: number, y: number): V => [b.x + sin * v + cos * u, y, -(b.d + cos * v - sin * u)], tone = (k: number) => 0.84 + ((k * 37) % 11) * 0.03;
  // The boards, each lying at the slope of the bridge just there, a finger apart.
  const n = Math.max(6, Math.round((2 * L) / 0.2)), step = (2 * L) / n;
  for (let k = 0; k < n; k++) { const v = -L + (k + 0.5) * step, [x, y, z] = at(v, 0, top(v) - 0.025), g = soft(W * 2 + (((k * 53) % 7) - 3) * 0.006, 0.05, step - 0.014, 0.008); g.rotateX(Math.atan2(top(v + 0.1) - top(v - 0.1), 0.2)); s.add(g, mul(w.deck, tone(k)), x, y, z, 0, -b.hd); if (fine) for (const u of [-1.2, 1.2]) { const [a, , c] = at(v, u, 0); s.add(cyl(0.011, 0.011, 0.006, 6), w.metal, a, top(v) + 0.001, c); } }
  // Two bearers and a kerb on each side, following the curve.
  const bends = fine ? 10 : 5; for (let k = 0; k < bends; k++) { const p = -L + (2 * L * k) / bends, q = -L + (2 * L * (k + 1)) / bends; for (const u of [-1.32, 1.32]) beam(s, w.frame, at(p, u, top(p) - 0.17), at(q, u, top(q) - 0.17), 0.15, 0.24); for (const u of [-1, 1]) beam(s, w.frame, at(p, u * (W - 0.07), top(p) + 0.05), at(q, u * (W - 0.07), top(q) + 0.05), 0.11, 0.1); }
  // Posts down into the bed, joined in pairs under the boards.
  const bays = Math.max(3, Math.round((2 * L) / 1.7)), H = 1.02, U = W + 0.075; let last: number | null = null;
  for (let k = 0; k <= bays; k++) {
    const v = -L + 0.09 + ((2 * L - 0.18) * k) / bays, y = top(v);
    for (const u of [-1, 1]) {
      const [x, , z] = at(v, u * U, 0), foot = Math.min(ground(x, -z) - 0.35, y - 0.45), h = y + H - foot;
      if (w.post === 'round') { s.add(cyl(0.062, 0.07, h, fine ? 14 : 8), w.frame, x, foot + h / 2, z); s.add(new THREE.SphereGeometry(0.066, fine ? 14 : 8, 6, 0, 6.2832, 0, 1.5708).scale(1, 0.55, 1), mul(w.frame, 1.2), x, y + H - 0.002, z); for (const o of [0.5, 0.88]) s.add(new THREE.TorusGeometry(0.07, 0.013, 6, fine ? 18 : 10).rotateX(Math.PI / 2), ROPE, x, y + o, z); }
      else { s.add(soft(0.115, h, 0.115, 0.012), w.frame, x, foot + h / 2, z, 0, -b.hd); if (w.side === 'cross') s.add(soft(0.15, 0.045, 0.15, 0.012), mul(w.frame, 1.15), x, y + H + 0.02, z, 0, -b.hd); }
      if (fine) for (const o of [-0.1, -0.2]) { const [bx, , bz] = at(v, u * (U + 0.062), 0); s.add(cyl(0.017, 0.017, 0.012, 6).rotateZ(Math.PI / 2), w.metal, bx, y + o, bz, 0, -b.hd); }
      if (last === null) continue;
      const p = last, a = (o: number) => at(p, u * U, top(p) + o), e = (o: number) => at(v, u * U, y + o);
      if (w.side === 'rope') for (const o of [0.5, 0.88]) { const A = a(o), E = e(o), g = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(...A), new THREE.Vector3((A[0] + E[0]) / 2, (A[1] + E[1]) / 2 - 0.13, (A[2] + E[2]) / 2), new THREE.Vector3(...E)), fine ? 10 : 4, 0.016, fine ? 7 : 4); s.add(g, ROPE, 0, 0, 0); }
      else if (w.side === 'cross') { beam(s, w.frame, a(0.93), e(0.93), 0.055, 0.1); beam(s, w.frame, a(0.18), e(0.18), 0.045, 0.08); beam(s, mul(w.frame, 0.92), at(p + 0.06, u * U, top(p) + 0.24), at(v - 0.06, u * U, y + 0.87), 0.034, 0.07); beam(s, mul(w.frame, 0.92), at(p + 0.06, u * (U - 0.036), top(p) + 0.87), at(v - 0.06, u * (U - 0.036), y + 0.24), 0.034, 0.07); }
      else { beam(s, w.frame, a(0.86), e(0.86), 0.04, 0.1); for (let o = 0.2; o < 0.8; o += 0.145) beam(s, w.metal, a(o), e(o), 0.009, 0.009); }
    }
    const bx = at(v, 0, y - 0.36); if (k && k < bays) s.add(soft(U * 2, 0.17, 0.1, 0.012), w.frame, ...bx, 0, -b.hd);
    last = v;
  }
  // The broad rail lies over the posts in one run.
  if (w.side === 'cable') for (let k = 0; k < bends; k++) { const l = L - 0.02, p = -l + (2 * l * k) / bends, q = -l + (2 * l * (k + 1)) / bends; for (const u of [-1, 1]) beam(s, mul(w.frame, 1.18), at(p, u * U, top(p) + H + 0.022), at(q, u * U, top(q) + H + 0.022), 0.19, 0.045); }
  // A sill of heavy timber where the path meets the boards.
  for (const e of [-1, 1]) { const [x, y, z] = at(e * (L + 0.055), 0, top(e * L) - 0.13); s.add(soft(W * 2 + 0.1, 0.24, 0.13, 0.02), w.frame, x, y, z, 0, -b.hd); }
}
const ROPE: V = [0.50, 0.41, 0.27];
