import * as THREE from 'three';
import { noise2, rng } from '../../../shared/math';
import { PATH_HALF, SEA, type Course } from '../../../shared/layout';
import type { Plant } from './Scatter';

/**
 * Where the course ends. Players, carts and balls in play stop at the edge of each hole; here is where that edge runs, so that
 * something can grow or stand along it and it never looks like land one ought to be able to walk into: a wall of jungle at Palmera, a
 * dry stone wall with gorse behind it at Cobble Cove, a clipped hedge under the pines at Magnolia National.
 */
export interface EdgePoint { x: number; z: number; y: number; /** Which way the edge runs, radians. */ turn: number; /** Away from the course. */ ox: number; oz: number }
export function border(c: Course, every: number, out: number): EdgePoint[] {
  const list: EdgePoint[] = [], seen = new Map<string, EdgePoint[]>(), house = c.plan.house;
  const put = (x: number, d: number, ox: number, od: number) => {
    const e = c.edgeOf(x, d); if (e < out - 0.7 || e > out + 1.6) return; const cell = (u: number, v: number) => `${Math.floor(u / 4)},${Math.floor(v / 4)}`; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const p of seen.get(cell(x + i * 4, d + j * 4)) ?? []) if (Math.hypot(p.x - x, p.z + d) < every * 0.72) return;
    if (c.shoreAt(x, d) < 30 || (c.poolAt(x, d)?.sdf ?? 9) < 2.2 || c.pathSdf(x, d) < 2.5 || (house && (house.inView(x, -d) || house.levelled(x, -d) > 0.02))) return; const y = c.groundHeight(x, -d); if (y < SEA + 3) return;
    const p = { x, z: -d, y, turn: Math.atan2(ox, -od), ox, oz: -od }, k = cell(x, d), l = seen.get(k); if (l) l.push(p); else seen.set(k, [p]); list.push(p);
  };
  const along = (xs: readonly number[], ds: readonly number[], wide: number) => {
    let left = 0; for (let k = 0; k < xs.length - 1; k++) { const ux = xs[k + 1] - xs[k], ud = ds[k + 1] - ds[k], l = Math.hypot(ux, ud); if (l < 0.01) continue; let t = left; for (; t < l; t += every) for (const s of [-1, 1]) { const ox = (ud / l) * s, od = (-ux / l) * s; put(xs[k] + (ux * t) / l + ox * wide, ds[k] + (ud * t) / l + od * wide, ox, od); } left = t - l; }
  };
  for (const s of c.STRIPS) {
    along(s.x, s.d, s.walk + out); // and round both ends
    for (const [i, j] of [[0, 1], [s.x.length - 1, s.x.length - 2]]) { const a = Math.atan2(s.x[i] - s.x[j], s.d[i] - s.d[j]), n = Math.ceil(((s.walk + out) * Math.PI) / every); for (let k = 0; k <= n; k++) { const b = a - Math.PI / 2 + (k / n) * Math.PI; put(s.x[i] + Math.sin(b) * (s.walk + out), s.d[i] + Math.cos(b) * (s.walk + out), Math.sin(b), Math.cos(b)); } }
  }
  if (c.plan.lanes) for (const p of c.PATHS) along(p.pts.map((q) => q.x), p.pts.map((q) => q.d), PATH_HALF + 6 + out);
  return list;
}

/** A metre and a bit of dry stone wall: flat stones in courses, uprights along the top. */
export function stoneWall(few: boolean): THREE.BufferGeometry {
  const r = rng(733), pos: number[] = [], nor: number[] = [], col: number[] = [], stone = (w: number, h: number, d: number, x: number, y: number, z: number, tilt = 0) => {
    const g = new THREE.BoxGeometry(w, h, d, few ? 1 : 2, 1, 1).toNonIndexed(), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const a = q.getX(i), b = q.getY(i), c = q.getZ(i), k = few ? 0 : 0.016; q.setXYZ(i, a + Math.sin(b * 31 + c * 17 + x * 9) * k, b + Math.sin(a * 23 + z * 11) * k, c + Math.cos(a * 29 + b * 13) * k); }
    g.rotateZ(tilt).translate(x, y, z); g.computeVertexNormals(); const t = 0.7 + r() * 0.55, m = r() * 0.05; for (let i = 0; i < q.count; i++) { pos.push(q.getX(i), q.getY(i), q.getZ(i)); nor.push(g.attributes.normal.getX(i), g.attributes.normal.getY(i), g.attributes.normal.getZ(i)); col.push((0.31 + m) * t, 0.275 * t, (0.22 - m * 0.5) * t); }
  };
  if (few) { stone(1.56, 1.02, 0.42, 0, 0.3, 0); stone(1.56, 0.2, 0.3, 0, 0.9, 0); } else for (let row = 0; row < 4; row++) { const n = 3 + (row % 2); for (let i = 0; i < n; i++) stone(1.52 / n - 0.012, 0.2 + r() * 0.03, 0.46 - row * 0.035 + r() * 0.04, ((i + 0.5) / n - 0.5) * 1.5, -0.12 + row * 0.215, 0); }
  for (let i = 0, n = few ? 0 : 7; i < n; i++) stone(1.4 / n, 0.22 + r() * 0.06, 0.3, ((i + 0.5) / n - 0.5) * 1.5, 0.82, 0, (r() - 0.5) * 0.25);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}

/** A thicket along the edge: `pick` says what grows at each spot, from chance and from a slow drift along the way. */
export function thicket(at: EdgePoint[], seed: number, pick: (r: () => number, drift: number, p: EdgePoint) => { list: Plant[]; s: number; h: number; out: number; tint: [number, number, number] } | null): void {
  const r = rng(seed); for (const p of at) { const k = pick(r, noise2(p.x * 0.03 + seed, p.z * 0.03), p); if (!k) continue; const j = (r() - 0.5) * 0.7; k.list.push({ x: p.x + p.ox * k.out + p.oz * j, y: p.y - 0.12 - Math.max(0, k.out - 1.5) * 0.05, z: p.z + p.oz * k.out - p.ox * j, sx: k.s, sy: k.h, sz: k.s, turn: r() * 6.28, tint: k.tint }); }
}
