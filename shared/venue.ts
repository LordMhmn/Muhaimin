/** A place to play. The ball, the walkers, the carts, the rangefinder and the server all ask the venue, never the scenery. */
import { clamp } from './math';
import { MAST_RADIUS, type Flood } from './hours';
import { RANGE_GROUND, type Ground } from './physics';
import {
  BAY_COUNT, BAY_SPACING, BENCHES, COLUMNS, MARKER_DISTANCES, PALMS, PARK, PAVILION, PINS, SIGNS, SIGN_X, bayPosition, bunkerSdf, fairwayHalfWidth, greenSdf, groundHeight, type Palm, type Target,
} from './range';

export type VenueId = 'range' | 'course';
/** Which of the courses, in the order they were built: `SITES` in `course.ts` says what each is called. */
export type SiteId = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export interface Stand { x: number; z: number; /** degrees, 0 looks down -z */ yaw: number }
/** An upright box, or a post when both half sizes are zero. `r` rounds it off; `top` is how high it must be jumped. */
export interface Solid { x: number; z: number; hx: number; hz: number; r: number; top: number; cos: number; sin: number }

export interface Venue extends Ground {
  id: VenueId; /** Which course it is, where there is a choice. */ site?: SiteId;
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
for (const t of PINS) addSolid(post(t.x, -t.d, t.on === 'putting' ? 0.012 : 0.03, t.stick));
for (const d of MARKER_DISTANCES) addSolid(box(SIGN_X[d], -d, (2.4 + d * 0.026) / 2 + 0.1, 0.12, 9));
for (let i = 0; i < BAY_COUNT; i++) addSolid(box(bayPosition(i).x - 1.12, -1.08, 0.2, 0.08, 0.22));
for (let i = 0; i < BAY_COUNT; i++) addSolid(box(bayPosition(i).x + 1.12, -1, 0.26, 0.26, 0.2));
for (let i = 0; i <= BAY_COUNT; i++) addSolid(box((i - BAY_COUNT / 2) * BAY_SPACING, 2.55, 0.02, 1.68, 0.44));
for (const x of COLUMNS) addSolid(box(PAVILION.x + x, PAVILION.z - PAVILION.hz + 0.25, 0.17, 0.17, 9));
addSolid(box(PAVILION.x, PAVILION.z + PAVILION.hz - 0.1, PAVILION.hx - 0.1, 0.14, 9)); for (const k of [-1, 1]) addSolid(box(PAVILION.x + k * (PAVILION.hx - 0.12), PAVILION.z + 1.3, 0.13, 1.4, 9));
/** What stands inside it: middle, half sizes and height. */
export const FITTINGS = [{ kind: 'counter', x: 0, z: 19.55, hx: 1.9, hz: 0.36, top: 1.2 }, ...[-1, 1].flatMap((k) => [{ kind: 'rack', x: k * 4.6, z: 20.05, hx: 1.05, hz: 0.2, top: 1.2 }, { kind: 'sofa', x: k * 8.2, z: 19.7, hx: 0.95, hz: 0.42, top: 0.95 }, { kind: 'chair', x: k * 10.4, z: 18.9, hx: 0.4, hz: 0.4, top: 0.95 }, { kind: 'table', x: k * 8.2, z: 18.4, hx: 0.45, hz: 0.45, top: 0.55 }])] as const;
for (const f of FITTINGS) addSolid(box(f.x, f.z, f.hx, f.hz, f.top + PAVILION.floor));
for (const b of BENCHES) addSolid(box(b.x, b.z, 0.92, 0.3, 0.9)); for (const g of SIGNS) addSolid(box(g.x, g.z, 0.95, 0.1, 9, g.turn));

/** Half the width of the walkable range at down-range distance d. */
export const walkHalfWidth = (d: number) => (d < 8 ? PARK.half - 1 : fairwayHalfWidth(d) + 9);

/** Down both sides of the range, turned in and a little away from the bays, and two behind the bays. */
const RANGE_FLOODS: Flood[] = [...[14, 62, 112, 164, 218, 274].flatMap((d) => [-1, 1].map((s) => ({ d, s }))).map(({ d, s }): Flood => {
  let x = s * (walkHalfWidth(d) + 1.2); while (PALMS.some((p) => Math.hypot(p.x - x, p.z + d) < 1.6)) x += s * 0.5; return { x, z: -d, y: groundHeight(x, -d), h: 15, yaw: -s * 62, far: 1.6 };
}), ...[-27, 27].map((x): Flood => ({ x, z: 17, y: groundHeight(x, 17), h: 13, yaw: x < 0 ? 40 : -40 })),
  // One over each practice green.
  ...[-1, 1].map((s): Flood => ({ x: s * 59, z: 31, y: groundHeight(s * 59, 31), h: 12, yaw: -s * 34 }))];
for (const f of RANGE_FLOODS) addSolid(post(f.x, f.z, MAST_RADIUS, 99));

export const RANGE: Venue = {
  ...RANGE_GROUND, trunksNear: (x, z) => trunks.at(x, z),
  id: 'range', floods: RANGE_FLOODS, targets: PINS, greenSdf, bunkerSdf,
  inBounds: (x, z) => -z > PARK.back + 1 && -z < 332 && Math.abs(x) < walkHalfWidth(-z),
  deck(x, z) {
    if (Math.abs(x - PAVILION.x) < PAVILION.hx && Math.abs(z - PAVILION.z) < PAVILION.hz) return PAVILION.floor;
    return null;
  },
  cupNear: (x, z) => { for (const p of PINS) if (Math.abs(p.x - x) < 1 && Math.abs(p.d + z) < 1) return { x: p.x, z: -p.d }; return null; },
  solidsNear: (x, z) => solids.at(x, z),
  peg: () => true,
  start: (i) => ({ x: bayPosition(i).x, z: 1.2, yaw: 0 }),
  // Two rows on the grass beside the bays.
  parking: (i) => ({ x: (i % 2 ? 1 : -1) * 23.4, z: 8.4 - Math.floor(i / 2) * 3, yaw: i % 2 ? -90 : 90 }),
};

