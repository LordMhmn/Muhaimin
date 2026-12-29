/** A place to play. The ball, the walkers, the carts, the rangefinder and the server all ask the venue, never the scenery. */
import { clamp } from './math';
import { MAST_RADIUS, type Flood } from './hours';
import { RANGE_GROUND, type Ground } from './physics';
import {
  BAY_COUNT, BAY_SPACING, CABANAS, MARKER_DISTANCES, PALMS, SIGN_X, TARGETS, bayPosition, bunkerSdf, fairwayHalfWidth, greenSdf, groundHeight, type Palm, type Target,
} from './range';

export type VenueId = 'range' | 'course';
export interface Stand { x: number; z: number; /** degrees, 0 looks down -z */ yaw: number }
/** An upright box, or a post when both half sizes are zero. `r` rounds it off; `top` is how high it must be jumped. */
export interface Solid { x: number; z: number; hx: number; hz: number; r: number; top: number; cos: number; sin: number }

export interface Venue extends Ground {
  id: VenueId; /** Which course it is, where there is a choice. */ site?: 0 | 1 | 2;
  targets: Target[];
  greenSdf(x: number, d: number): number;
  bunkerSdf(x: number, d: number): number;
  inBounds(x: number, z: number): boolean;
  /** Water a cart may splash through although it lies beyond the edge of the course. */
  wade?(x: number, z: number): boolean;
  /** Decks and bridges to stand on; null where there is only ground. */
  deck(x: number, z: number): number | null;
  /** Floors for people only: carts stay off them. */
  indoors?(x: number, z: number): boolean;
  /** Masts for playing after dark. They stand there by day too. */ floods: Flood[];
  solidsNear(x: number, z: number): Solid[];
  /** Whether this is in the middle of a bush. */
  bush?(x: number, z: number): boolean;
  /** Whether a peg may be used here. */
  peg(x: number, z: number): boolean;
  /** Where player `i` starts, and where their cart is parked. */
  /** Standing at the start, or by the tee of hole `h` on the course. */ start(i: number, h?: number): Stand;
  parking(i: number, h?: number): Stand;
}

export const post = (x: number, z: number, r: number, top: number): Solid => ({ x, z, hx: 0, hz: 0, r, top, cos: 1, sin: 0 });
export const box = (x: number, z: number, hx: number, hz: number, top: number, ry = 0): Solid => ({ x, z, hx, hz, r: 0.02, top, cos: Math.cos(ry), sin: Math.sin(ry) });
/** Distance outside a solid (negative inside) and the way out of it. */
export function clearance(s: Solid, x: number, z: number): { gap: number; nx: number; nz: number } {
  const dx = x - s.x, dz = z - s.z, u = dx * s.cos - dz * s.sin, v = dx * s.sin + dz * s.cos;
  let ox = u - clamp(u, -s.hx, s.hx), oz = v - clamp(v, -s.hz, s.hz), gap = Math.hypot(ox, oz);
  if (gap > 1e-6) { ox /= gap; oz /= gap; }
  else {
    const px = s.hx - Math.abs(u), pz = s.hz - Math.abs(v);
    if (px < pz) { ox = u < 0 ? -1 : 1; oz = 0; gap = -px; } else { ox = 0; oz = v < 0 ? -1 : 1; gap = -pz; }
  }
  return { gap: gap - s.r, nx: ox * s.cos + oz * s.sin, nz: -ox * s.sin + oz * s.cos };
}

/** Things looked up by where they are, so a whole forest costs no more than the few trees nearby. */
export class Cells<T> {
  private map = new Map<number, T[]>();
  constructor(private size: number) {}
  private key(i: number, j: number) { return (i + 4096) * 8192 + j + 4096; }
  /** Files an item under every cell its reach touches. */
  add(item: T, x: number, z: number, reach: number): void {
    const s = this.size;
    for (let i = Math.floor((x - reach) / s); i <= Math.floor((x + reach) / s); i++) for (let j = Math.floor((z - reach) / s); j <= Math.floor((z + reach) / s); j++) {
      const k = this.key(i, j), l = this.map.get(k); if (l) l.push(item); else this.map.set(k, [item]);
    }
  }
  clear(): void { this.map.clear(); }
  at(x: number, z: number): T[] { return this.map.get(this.key(Math.floor(x / this.size), Math.floor(z / this.size))) ?? NONE as T[]; }
}
const NONE: unknown[] = [];

// ---------------------------------------------------------------- the driving range
const solids = new Cells<Solid>(8), trunks = new Cells<Palm>(8);
const addSolid = (s: Solid) => solids.add(s, s.x, s.z, s.hx + s.hz + s.r + 2);
for (const p of PALMS) { addSolid(post(p.x, p.z, 0.24, 99)); trunks.add(p, p.x, p.z, 3); }
for (const t of TARGETS) addSolid(post(t.x, -t.d, 0.03, 3));
for (const d of MARKER_DISTANCES) addSolid(box(SIGN_X[d], -d, (2.4 + d * 0.026) / 2 + 0.1, 0.12, 9));
for (let i = 0; i < BAY_COUNT; i++) addSolid(box(bayPosition(i).x + 1.12, -1, 0.26, 0.26, 0.2));
for (let i = 0; i <= BAY_COUNT; i++) addSolid(box((i - BAY_COUNT / 2) * BAY_SPACING, 2.55, 0.02, 1.68, 0.44));
for (const c of CABANAS) {
  const cos = Math.cos(c.ry), sin = Math.sin(c.ry), at = (x: number, z: number): [number, number] => [c.x + x * cos + z * sin, c.z - x * sin + z * cos];
  for (const x of [-2.4, 2.4]) for (const z of [-1.7, 1.7]) addSolid(post(...at(x, z), 0.11, 9));
  addSolid(box(...at(0, 1.25), 1.3, 0.38, 1.5, c.ry)); addSolid(post(...at(1.75, 0.2), 0.34, 1));
}

/** Half the width of the walkable range at down-range distance d. */
export const walkHalfWidth = (d: number) => (d < 14 ? 40 : fairwayHalfWidth(d) + 9);

/** Down both sides of the range, turned in and a little away from the bays, and two behind the bays. */
const RANGE_FLOODS: Flood[] = [...[14, 62, 112, 164, 218, 274].flatMap((d) => [-1, 1].map((s) => ({ d, s }))).map(({ d, s }): Flood => {
  let x = s * (walkHalfWidth(d) + 1.2); while (PALMS.some((p) => Math.hypot(p.x - x, p.z + d) < 1.6)) x += s * 0.5; return { x, z: -d, y: groundHeight(x, -d), h: 15, yaw: -s * 62, far: 1.6 };
}), ...[-27, 27].map((x): Flood => ({ x, z: 13, y: groundHeight(x, 13), h: 13, yaw: x < 0 ? 40 : -40 }))];
for (const f of RANGE_FLOODS) addSolid(post(f.x, f.z, MAST_RADIUS, 99));

export const RANGE: Venue = {
  ...RANGE_GROUND, trunksNear: (x, z) => trunks.at(x, z),
  id: 'range', floods: RANGE_FLOODS, targets: TARGETS, greenSdf, bunkerSdf,
  inBounds: (x, z) => -z > -18.5 && -z < 332 && Math.abs(x) < walkHalfWidth(-z),
  deck(x, z) {
    for (const c of CABANAS) {
      const dx = x - c.x, dz = z - c.z;
      if (Math.abs(dx) > 4 || Math.abs(dz) > 4) continue;
      const u = dx * Math.cos(c.ry) - dz * Math.sin(c.ry), v = dx * Math.sin(c.ry) + dz * Math.cos(c.ry);
      if (Math.abs(u) < 2.8 && Math.abs(v) < 2.1) return groundHeight(c.x, c.z) + 0.2;
    }
    return null;
  },
  solidsNear: (x, z) => solids.at(x, z),
  peg: () => true,
  start: (i) => ({ x: bayPosition(i).x, z: 1.2, yaw: 0 }),
  // Two rows on the grass beside the bays.
  parking: (i) => ({ x: (i % 2 ? 1 : -1) * 23.4, z: 8.4 - Math.floor(i / 2) * 3, yaw: i % 2 ? -90 : 90 }),
};

