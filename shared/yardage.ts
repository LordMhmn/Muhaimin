/** Everything a golfer would measure: used by the yardage book and the rangefinder, so they always agree. */
import type { Surface, Target } from './range';
import type { Venue } from './venue';
import type { Vec3 } from './math';

export interface GreenYardage { target: Target; flag: number; front: number; back: number; depth: number; width: number; rise: number; plays: number }

/** Flat distance adjusted for height: downhill plays shorter, uphill longer, about a metre per metre. */
export const playsLike = (flat: number, rise: number) => Math.max(0, flat + rise);

export function greenYardage(v: Venue, t: Target, from: { x: number; z: number }): GreenYardage {
  const dx = t.x - from.x, dd = t.d + from.z, flag = Math.max(0.01, Math.hypot(dx, dd)), ux = dx / flag, ud = dd / flag;
  const edge = (x: number, d: number, sx: number, sd: number) => { let r = 0; while (r < 40 && v.greenSdf(x + sx * r, d + sd * r) < 0) r += 0.25; return r; };
  const front = flag - edge(t.x, t.d, -ux, -ud), back = flag + edge(t.x, t.d, ux, ud);
  const width = edge(t.x, t.d, ud, -ux) + edge(t.x, t.d, -ud, ux);
  const rise = v.height(t.x, -t.d) - v.height(from.x, from.z);
  return { target: t, flag, front, back, depth: back - front, width, rise, plays: playsLike(flag, rise) };
}

export type Reading =
  | { kind: 'flag'; target: Target; distance: number; plays: number; at: Vec3 }
  | { kind: 'ground'; surface: Surface | 'palm' | 'tree'; distance: number; plays: number; at: Vec3 }
  | { kind: 'none' };

const FLAG_TOLERANCE = 0.0065; // radians either side of the stick

/** What a laser held at `eye` and pointed along unit vector `dir` would hit. Distances are from the ball at `ball`. */
export function range(v: Venue, eye: Vec3, dir: Vec3, ball: Vec3): Reading {
  const flat = Math.hypot(dir.x, dir.z) || 1e-6;
  const read = (x: number, y: number, z: number) => { const distance = Math.hypot(x - ball.x, z - ball.z); return { distance, plays: playsLike(distance, y - ball.y), at: { x, y, z } }; };
  // Pin lock: a flag close to the crosshair wins over whatever is behind it.
  let best: Reading | null = null, off = Infinity;
  for (const t of v.targets) {
    const dx = t.x - eye.x, dz = -t.d - eye.z, along = (dx * dir.x + dz * dir.z) / flat;
    if (along <= 0) continue;
    const base = v.height(t.x, -t.d), y = eye.y + (dir.y / flat) * along, side = Math.abs(dx * dir.z - dz * dir.x) / flat;
    const over = Math.max(0, base - 0.4 - y, y - base - t.stick - 0.4), miss = Math.hypot(side, over) / along;
    if (miss < FLAG_TOLERANCE + 0.25 / along && miss < off) { off = miss; best = { kind: 'flag', target: t, ...read(t.x, base, -t.d) }; }
  }
  if (best) return best;

  const at = (s: number) => ({ x: eye.x + dir.x * s, y: eye.y + dir.y * s, z: eye.z + dir.z * s });
  const height = (x: number, z: number) => Math.max(v.height(x, z), v.waterLevel(x, z));
  let hit = Infinity, prev = 0;
  for (let s = 1; s < 900; s += Math.max(0.5, s * 0.012)) {
    const p = at(s);
    if (p.y <= height(p.x, p.z)) {
      let lo = prev, hi = s;
      for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2, q = at(m); if (q.y <= height(q.x, q.z)) hi = m; else lo = m; }
      hit = hi; break;
    }
    prev = s;
  }
  let palm: 'palm' | 'tree' | null = null;
  for (const p of v.trunks) {
    const cx = p.x + p.leanX, cy = p.y + p.height, cz = p.z + p.leanZ, dx = cx - eye.x, dy = cy - eye.y, dz = cz - eye.z;
    const s = dx * dir.x + dy * dir.y + dz * dir.z, reach = p.r ? p.crown! * 0.85 : 2.2;
    if (s < 2 || s > hit) continue;
    const crown = dx * dx + dy * dy + dz * dz - s * s < reach * reach;
    const f = at(Math.hypot(p.x - eye.x, p.z - eye.z) / flat), k = Math.min(1, Math.max(0, (f.y - p.y) / p.height));
    const trunk = f.y > p.y && f.y < cy && Math.hypot(f.x - p.x - p.leanX * k * k, f.z - p.z - p.leanZ * k * k) < 0.35;
    if (crown || trunk) { hit = Math.max(1, s - (crown ? reach * 0.7 : 0)); palm = p.r ? 'tree' : 'palm'; }
  }
  if (hit === Infinity) return { kind: 'none' };
  const p = at(hit);
  return { kind: 'ground', surface: palm ?? v.surface(p.x, p.z), ...read(p.x, p.y, p.z) };
}
