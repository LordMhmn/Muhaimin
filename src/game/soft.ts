/** Soft shapes: simple solids melted together into one skin, for hands and headcovers. */
import * as THREE from 'three';
import type { RGB } from './body';

export type P3 = [number, number, number];
/** Signed distance: below zero inside. */
export type Solid = (x: number, y: number, z: number) => number;
export type Field = Solid;

/** An egg of any proportions, turned about its middle. */
export function egg(at: P3, r: P3, turn: P3 = [0, 0, 0]): Solid {
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)).transpose().elements, least = Math.min(...r);
  return (x, y, z) => {
    const a = x - at[0], b = y - at[1], c = z - at[2], u = m[0] * a + m[4] * b + m[8] * c, v = m[1] * a + m[5] * b + m[9] * c, w = m[2] * a + m[6] * b + m[10] * c;
    const k0 = Math.hypot(u / r[0], v / r[1], w / r[2]), k1 = Math.hypot(u / (r[0] * r[0]), v / (r[1] * r[1]), w / (r[2] * r[2])); return k1 < 1e-6 ? -least : (k0 * (k0 - 1)) / k1;
  };
}
/** A rounded stick from one point to another, thicker at one end if need be. */
export function stick(a: P3, b: P3, ra: number, rb = ra): Solid {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1e-9;
  return (x, y, z) => { const px = x - a[0], py = y - a[1], pz = z - a[2], t = Math.min(1, Math.max(0, (px * d[0] + py * d[1] + pz * d[2]) / l)); return Math.hypot(px - d[0] * t, py - d[1] * t, pz - d[2] * t) - (ra + (rb - ra) * t); };
}
/** A string of sticks through the points. */
export const cord = (pts: P3[], r: number): Solid => { const l = pts.slice(1).map((p, i) => stick(pts[i], p, r)); return (x, y, z) => { let d = 9; for (const s of l) d = Math.min(d, s(x, y, z)); return d; }; };
export const melt = (a: number, b: number, k: number): number => { if (k <= 0) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

export interface Net { pos: Float32Array; nor: Float32Array; idx: number[] }
/** Skins a solid: one vertex for each cell its surface passes through, joined up across the edges between them. */
export function net(f: Field, lo: P3, hi: P3, cell: number, /** How far apart its slope is felt for: more is smoother. */ e = cell * 0.5): Net {
  const n = lo.map((v, i) => Math.ceil((hi[i] - v) / cell) + 1), at = (i: number, j: number, k: number) => i + n[0] * (j + n[1] * k), d = new Float32Array(n[0] * n[1] * n[2]).fill(1), B = 4, reach = (B * cell * Math.sqrt(3)) / 2 + cell * 1.5;
  // Measured block by block, and point by point only where the surface is near.
  for (let bk = 0; bk < n[2]; bk += B) for (let bj = 0; bj < n[1]; bj += B) for (let bi = 0; bi < n[0]; bi += B) {
    const m = f(lo[0] + (bi + (B - 1) / 2) * cell, lo[1] + (bj + (B - 1) / 2) * cell, lo[2] + (bk + (B - 1) / 2) * cell), near = Math.abs(m) < reach * 1.25; if (!near && m > 0) continue;
    for (let k = bk; k < Math.min(n[2], bk + B); k++) for (let j = bj; j < Math.min(n[1], bj + B); j++) for (let i = bi; i < Math.min(n[0], bi + B); i++) d[at(i, j, k)] = near ? f(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell) : -1;
  }
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], ids = new Int32Array(d.length).fill(-1), step = [1, n[0], n[0] * n[1]];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    const o = at(i, j, k); let c = 0, x = 0, y = 0, z = 0; const s0 = d[o] < 0; if (s0 === d[o + 1] < 0 && s0 === d[o + step[1]] < 0 && s0 === d[o + step[2]] < 0 && s0 === d[o + 1 + step[1]] < 0 && s0 === d[o + 1 + step[2]] < 0 && s0 === d[o + step[1] + step[2]] < 0 && s0 === d[o + 1 + step[1] + step[2]] < 0) continue;
    for (let a = 0; a < 3; a++) for (let q = 0; q < 4; q++) {
      const u = (a + 1) % 3, v = (a + 2) % 3, p = [0, 0, 0]; p[u] = q & 1; p[v] = q >> 1; const s = o + p[0] * step[0] + p[1] * step[1] + p[2] * step[2], d0 = d[s], d1 = d[s + step[a]]; if (d0 < 0 === d1 < 0) continue;
      p[a] = d0 / (d0 - d1); x += p[0]; y += p[1]; z += p[2]; c++;
    }
    if (!c) continue; ids[o] = pos.length / 3; let px = lo[0] + (i + x / c) * cell, py = lo[1] + (j + y / c) * cell, pz = lo[2] + (k + z / c) * cell;
    let gx = f(px + e, py, pz) - f(px - e, py, pz), gy = f(px, py + e, pz) - f(px, py - e, pz), gz = f(px, py, pz + e) - f(px, py, pz - e); const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
    // Drawn onto the surface itself, which takes out the last of the grid.
    const off = Math.max(-cell * 0.4, Math.min(cell * 0.4, f(px, py, pz))); px -= gx * off; py -= gy * off; pz -= gz * off; pos.push(px, py, pz); nor.push(gx, gy, gz);
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const o = at(i, j, k), inside = d[o] < 0;
    for (let a = 0; a < 3; a++) { if (inside === d[o + step[a]] < 0) continue; const u = step[(a + 1) % 3], v = step[(a + 2) % 3], q = [ids[o - u - v], ids[o - v], ids[o], ids[o - u]]; if (q.some((t) => t < 0)) continue; if (!inside) q.reverse(); idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); }
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), idx };
}

/** A figure put together from solids, each with a colour, with things painted on. Later solids melt into those before them over `k` metres. */
export class Figure {
  private solids: { f: Solid; k: number; c: RGB }[] = []; private paints: { f: Solid; c: RGB }[] = []; private cuts: { f: Solid; k: number }[] = []; private lo: P3 = [9, 9, 9]; private hi: P3 = [-9, -9, -9];
  private span(at: P3, r: number): void { for (let i = 0; i < 3; i++) { this.lo[i] = Math.min(this.lo[i], at[i] - r); this.hi[i] = Math.max(this.hi[i], at[i] + r); } }
  egg(c: RGB, at: P3, r: P3, turn: P3 = [0, 0, 0], k = 0.008): this { this.solids.push({ f: egg(at, r, turn), k, c }); this.span(at, Math.max(...r)); return this; }
  stick(c: RGB, a: P3, b: P3, ra: number, rb = ra, k = 0.006): this { this.solids.push({ f: stick(a, b, ra, rb), k, c }); this.span(a, ra); this.span(b, rb); return this; }
  /** The same on both sides. */
  both(f: (s: 1 | -1) => void): this { f(1); f(-1); return this; }
  paint(c: RGB, f: Solid): this { this.paints.push({ f, c }); return this; }
  cut(f: Solid, k = 0.003): this { this.cuts.push({ f, k }); return this; }
  field: Solid = (x, y, z) => { let d = 1; for (const s of this.solids) d = melt(d, s.f(x, y, z), s.k); for (const s of this.cuts) d = -melt(-d, s.f(x, y, z), s.k); return d; };
  /** The colour at a point of the surface; edges are as soft as `w`. */
  dye(x: number, y: number, z: number, w: number): RGB {
    let a = 9, b = 9, ca: RGB = [1, 1, 1], cb: RGB = ca; for (const s of this.solids) { const d = s.f(x, y, z); if (d < a) { if (ca !== s.c) { b = a; cb = ca; } a = d; ca = s.c; } else if (d < b && s.c !== ca) { b = d; cb = s.c; } }
    const t = Math.min(1, Math.max(0, 0.5 + (b - a) / (2 * w))), out: RGB = [0, 1, 2].map((i) => cb[i] + (ca[i] - cb[i]) * t) as RGB; for (const p of this.paints) { const q = Math.min(1, Math.max(0, 0.5 - p.f(x, y, z) / w)); if (q > 0) for (let i = 0; i < 3; i++) out[i] += (p.c[i] - out[i]) * q; } return out;
  }
  geometry(cell: number): THREE.BufferGeometry {
    const m = cell * 3 + 0.004, s = net(this.field, this.lo.map((v) => v - m) as P3, this.hi.map((v) => v + m) as P3, cell), g = new THREE.BufferGeometry(), col = new Float32Array(s.pos.length), uv = new Float32Array((s.pos.length / 3) * 2);
    for (let i = 0, j = 0; i < s.pos.length; i += 3, j += 2) {
      const x = s.pos[i], y = s.pos[i + 1], z = s.pos[i + 2], c = this.dye(x, y, z, cell * 1.5), out = 0.006, open = Math.min(1, Math.max(0, this.field(x + s.nor[i] * out, y + s.nor[i + 1] * out, z + s.nor[i + 2] * out) / out)), shade = 0.55 + 0.45 * open; // folds lie in shade
      col[i] = c[0] * shade; col[i + 1] = c[1] * shade; col[i + 2] = c[2] * shade; uv[j] = Math.atan2(x, z) * 0.055 + x * 0.2; uv[j + 1] = y + z * 0.35;
    }
    g.setAttribute('position', new THREE.BufferAttribute(s.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(s.nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(s.idx); return g;
  }
}
