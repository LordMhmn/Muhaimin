import type { Bridge } from '../../../shared/layout';
import { BRIDGE_HALF_WIDTH } from '../../../shared/layout';
import { rng } from '../../../shared/math';
import { box, type Solids } from './Props';

/** A humped bridge of rough fieldstone with turf on top, as they cross the creek at Magnolia National. */
export function stoneBridge(s: Solids, b: Bridge, rise: number, ground: (x: number, d: number) => number): void {
  const r = rng(Math.round(Math.abs(b.x) * 7)), L = b.half, sin = Math.sin(b.hd), cos = Math.cos(b.hd), hump = (v: number) => b.y0 + ((b.y1 - b.y0) * (v + L)) / (2 * L) + rise * (1 - (v / L) ** 2), at = (v: number, u: number): [number, number] => [b.x + sin * v + cos * u, -(b.d + cos * v - sin * u)];
  const span = L * 0.66, low = Math.min(b.y0, b.y1) - 1.4, soffit = (v: number) => (Math.abs(v) < span ? low + (hump(0) - 0.42 - low) * Math.sqrt(1 - (v / span) ** 2) : -Infinity), out = BRIDGE_HALF_WIDTH + 0.17;
  const stone = (): [number, number, number] => { const k = 0.72 + r() * 0.5, w = r() * 0.05; return [0.33 * k + w, 0.305 * k + w * 0.6, 0.265 * k]; };
  const n = Math.ceil((L * 2) / 0.55), step = (L * 2) / n;
  for (let i = 0; i < n; i++) {
    const v = -L + (i + 0.5) * step, top = hump(v), [x, z] = at(v, 0), under = soffit(v);
    s.add(box(BRIDGE_HALF_WIDTH * 2, 0.16, step * 1.06), [0.058, 0.142, 0.03], x, top - 0.08, z, 0, -b.hd); // turf
    if (under > -99) s.add(box(BRIDGE_HALF_WIDTH * 2 + 0.3, 0.26, step * 1.12), stone(), x, under + 0.13, z, 0, -b.hd); // the vault
    for (const u of [-1, 1]) {
      const [px, pz] = at(v, u * out), foot = Math.max(under, Math.min(ground(px, -pz), top) - 0.5), head = top + 0.34; let y = foot;
      while (y < head - 0.02) { const h = Math.min(0.3 + r() * 0.12, head - y); s.add(box(0.34 + (i % 2) * 0.03 + r() * 0.022, h * 0.97, step * (0.96 + r() * 0.05)), stone(), px, y + h / 2, pz, 0, -b.hd); y += h; }
      const [cx, cz] = at(v, u * out); s.add(box(0.44, 0.1, step * 0.98), [0.43, 0.405, 0.36], cx, head + 0.05, cz, 0, -b.hd); // coping
    }
  }
}
