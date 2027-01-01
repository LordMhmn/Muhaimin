/** Mapped outlines (a green, a bunker, a fairway, a pond), kept as small grids of distances so that asking how far away an edge is costs next to nothing. */
import { lerp } from './math';

const REACH = 15;
export interface Shape { x: number; d: number; x0: number; x1: number; d0: number; d1: number; /** Corners, x and d in turn. */ line: number[]; /** Metres outside the edge, negative inside, true within fifteen metres or so. */ sdf(x: number, d: number): number }

/** Cuts the corners twice, so an outline of a few points bends like the real edge. */
const round = (p: number[]): number[] => { for (let k = 0; k < 2; k++) { const o: number[] = [], n = p.length; for (let i = 0; i < n; i += 2) { const x = p[i], d = p[i + 1], u = p[(i + 2) % n], v = p[(i + 3) % n]; o.push(x * 0.75 + u * 0.25, d * 0.75 + v * 0.25, x * 0.25 + u * 0.75, d * 0.25 + v * 0.75); } p = o; } return p; };

/** Set while the courses are laid out ahead of time (server/laid.ts): the grids made on the way are then let go, being quick to make again where somebody plays. */
export const spare: { grids: (() => void)[] | null } = { grids: null };

/** `holes` are islands of something else inside it, such as trees in a fairway. */
export function shape(outline: number[], step: number, holes: number[][] = []): Shape {
  const rings = [outline, ...holes].map(round); let x0 = Infinity, x1 = -Infinity, d0 = Infinity, d1 = -Infinity;
  for (let i = 0; i < rings[0].length; i += 2) { x0 = Math.min(x0, rings[0][i]); x1 = Math.max(x1, rings[0][i]); d0 = Math.min(d0, rings[0][i + 1]); d1 = Math.max(d1, rings[0][i + 1]); }
  const gx = x0 - REACH, gd = d0 - REACH, nx = Math.ceil((x1 - x0 + REACH * 2) / step) + 1, nd = Math.ceil((d1 - d0 + REACH * 2) / step) + 1; let grid: Float32Array | null = null;
  const fill = (): Float32Array => {
    const g = new Float32Array(nx * nd).fill(REACH * REACH), odd = new Uint8Array(nx * nd);
    for (const p of rings) for (let k = 0; k < p.length; k += 2) {
      const ax = p[k], ad = p[k + 1], bx = p[(k + 2) % p.length] - ax, bd = p[(k + 3) % p.length] - ad, l2 = bx * bx + bd * bd || 1;
      const i0 = Math.max(0, Math.floor((Math.min(ax, ax + bx) - REACH - gx) / step)), i1 = Math.min(nx - 1, Math.ceil((Math.max(ax, ax + bx) + REACH - gx) / step)), j0 = Math.max(0, Math.floor((Math.min(ad, ad + bd) - REACH - gd) / step)), j1 = Math.min(nd - 1, Math.ceil((Math.max(ad, ad + bd) + REACH - gd) / step));
      for (let j = j0; j <= j1; j++) { const od = gd + j * step - ad; let c = j * nx + i0, ox = gx + i0 * step - ax; for (let i = i0; i <= i1; i++, c++, ox += step) { let t = (ox * bx + od * bd) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; const u = ox - bx * t, v = od - bd * t, q = u * u + v * v; if (q < g[c]) g[c] = q; } }
      if (bd !== 0) { const ed = p[(k + 3) % p.length], lo = Math.min(ad, ed), hi = Math.max(ad, ed); for (let j = Math.max(0, Math.floor((lo - gd) / step)); j < nd; j++) { const d = gd + j * step; if (d < lo) continue; if (d >= hi) break; const i = Math.ceil((ax + (bx * (d - ad)) / bd - gx) / step); if (i < nx) odd[j * nx + Math.max(0, i)] ^= 1; } }
    }
    for (let j = 0; j < nd; j++) { let inside = 0; for (let i = 0; i < nx; i++) { const c = j * nx + i; inside ^= odd[c]; g[c] = inside ? -Math.sqrt(g[c]) : Math.sqrt(g[c]); } }
    return g;
  };
  return {
    x: (x0 + x1) / 2, d: (d0 + d1) / 2, x0, x1, d0, d1, line: rings[0],
    sdf(x, d) {
      const u = (x - gx) / step, v = (d - gd) / step; if (u < 0 || v < 0 || u >= nx - 1 || v >= nd - 1) return REACH;
      if (!grid) { grid = fill(); spare.grids?.push(() => { grid = null; }); } const i = Math.floor(u), j = Math.floor(v), c = j * nx + i, f = u - i; return lerp(lerp(grid[c], grid[c + 1], f), lerp(grid[c + nx], grid[c + nx + 1], f), v - j);
    },
  };
}
