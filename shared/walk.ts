/** Where people can walk and where a ball can be put down. The browser moves you with it; the server checks you with it. */
import { clamp } from './math';
import { BAY_COUNT, BAY_SPACING, CABANAS, MARKER_DISTANCES, PALMS, SIGN_X, TARGETS, bayPosition, fairwayHalfWidth, groundHeight, groundNormal, surfaceAt } from './range';

export const BODY_RADIUS = 0.28;
export const WALK_SPEED = 2.6, RUN_SPEED = 5.6, JUMP_SPEED = 3.5, GRAVITY = 9.81;
/** How far from their feet a player can put a ball. */
export const PLACE_REACH = 3.2;

/** An upright box, or a post when both half sizes are zero. `r` rounds it off; `top` is how high it must be jumped. */
interface Solid { x: number; z: number; hx: number; hz: number; r: number; top: number; cos: number; sin: number }

const SOLIDS: Solid[] = (() => {
  const out: Solid[] = [];
  const post = (x: number, z: number, r: number, top: number) => out.push({ x, z, hx: 0, hz: 0, r, top, cos: 1, sin: 0 });
  const box = (x: number, z: number, hx: number, hz: number, top: number, ry = 0) => out.push({ x, z, hx, hz, r: 0.02, top, cos: Math.cos(ry), sin: Math.sin(ry) });
  for (const p of PALMS) post(p.x, p.z, 0.24, 99);
  for (const t of TARGETS) post(t.x, -t.d, 0.03, 3);
  for (const d of MARKER_DISTANCES) box(SIGN_X[d], -d, (2.4 + d * 0.026) / 2 + 0.1, 0.12, 9);
  for (let i = 0; i < BAY_COUNT; i++) box(bayPosition(i).x + 1.12, -1, 0.26, 0.26, 0.2);
  for (let i = 0; i <= BAY_COUNT; i++) box((i - BAY_COUNT / 2) * BAY_SPACING, 2.55, 0.02, 1.68, 0.44);
  for (const c of CABANAS) {
    const cos = Math.cos(c.ry), sin = Math.sin(c.ry), at = (x: number, z: number): [number, number] => [c.x + x * cos + z * sin, c.z - x * sin + z * cos];
    for (const x of [-2.4, 2.4]) for (const z of [-1.7, 1.7]) post(...at(x, z), 0.11, 9);
    box(...at(0, 1.25), 1.3, 0.38, 1.5, c.ry); post(...at(1.75, 0.2), 0.34, 1);
  }
  return out;
})();

/** Distance outside a solid (negative inside) and the way out of it. */
function clearance(s: Solid, x: number, z: number): { gap: number; nx: number; nz: number } {
  const dx = x - s.x, dz = z - s.z, u = dx * s.cos - dz * s.sin, v = dx * s.sin + dz * s.cos;
  let ox = u - clamp(u, -s.hx, s.hx), oz = v - clamp(v, -s.hz, s.hz), gap = Math.hypot(ox, oz);
  if (gap > 1e-6) { ox /= gap; oz /= gap; }
  else {
    const px = s.hx - Math.abs(u), pz = s.hz - Math.abs(v);
    if (px < pz) { ox = u < 0 ? -1 : 1; oz = 0; gap = -px; } else { ox = 0; oz = v < 0 ? -1 : 1; gap = -pz; }
  }
  return { gap: gap - s.r, nx: ox * s.cos + oz * s.sin, nz: -ox * s.sin + oz * s.cos };
}
const near = (s: Solid, x: number, z: number) => Math.abs(x - s.x) < s.hx + s.hz + 1.5 && Math.abs(z - s.z) < s.hx + s.hz + 1.5;

/** Half the width of the walkable range at down-range distance d. */
export const walkHalfWidth = (d: number) => (d < 14 ? 40 : fairwayHalfWidth(d) + 9);
export const inBounds = (x: number, z: number) => -z > -18.5 && -z < 332 && Math.abs(x) < walkHalfWidth(-z);

/** Ground under someone's feet, including the cabana decks. */
export function floorAt(x: number, z: number): number {
  for (const c of CABANAS) {
    const dx = x - c.x, dz = z - c.z;
    if (Math.abs(dx) > 4 || Math.abs(dz) > 4) continue;
    const u = dx * Math.cos(c.ry) - dz * Math.sin(c.ry), v = dx * Math.sin(c.ry) + dz * Math.cos(c.ry);
    if (Math.abs(u) < 2.8 && Math.abs(v) < 2.1) return groundHeight(c.x, c.z) + 0.2;
  }
  return groundHeight(x, z);
}

const open = (x: number, z: number) => inBounds(x, z) && surfaceAt(x, z) !== 'water';

/** Loose enough to forgive rounding, tight enough that nobody stands in a tree or the pond. */
export function canStand(x: number, z: number, lift = 0): boolean {
  if (!inBounds(x, z) || (surfaceAt(x, z) === 'water' && surfaceAt(x + 0.3, z) === 'water' && surfaceAt(x - 0.3, z) === 'water')) return false;
  return !SOLIDS.some((s) => near(s, x, z) && lift < s.top - 0.1 && clearance(s, x, z).gap < BODY_RADIUS - 0.15);
}

export interface Walker { x: number; z: number; /** Height above the floor. */ lift: number; vx: number; vz: number; vy: number }
export interface Steps { /** Unit-or-less direction in world space. */ x: number; z: number; run: boolean; jump: boolean }
export const standing = (x: number, z: number): Walker => ({ x, z, lift: 0, vx: 0, vz: 0, vy: 0 });

/** Advance a walker, sliding along anything solid. */
export function walk(w: Walker, input: Steps, dt: number): void {
  for (let left = Math.min(dt, 0.25); left > 1e-5;) {
    const h = Math.min(left, 1 / 60); left -= h;
    const air = w.lift > 0 || w.vy > 0, top = input.run ? RUN_SPEED : WALK_SPEED, grip = 1 - Math.exp(-h * (air ? 1.5 : input.x || input.z ? 9 : 13));
    w.vx += (input.x * top - w.vx) * grip; w.vz += (input.z * top - w.vz) * grip;
    if (input.jump && !air) w.vy = JUMP_SPEED;
    const from = floorAt(w.x, w.z);
    let x = w.x + w.vx * h, z = w.z + w.vz * h;
    for (let pass = 0; pass < 2; pass++) for (const s of SOLIDS) {
      if (!near(s, x, z) || w.lift > s.top) continue;
      const c = clearance(s, x, z), push = BODY_RADIUS - c.gap;
      if (push > 0) { x += c.nx * push; z += c.nz * push; }
    }
    if (!open(x, z)) { if (open(x, w.z)) z = w.z; else if (open(w.x, z)) x = w.x; else { x = w.x; z = w.z; } }
    // Speed that walked into something is gone, so nobody "sticks" and then shoots off.
    const mx = (x - w.x) / h, mz = (z - w.z) / h;
    if (Math.hypot(mx, mz) < Math.hypot(w.vx, w.vz)) { w.vx = mx; w.vz = mz; }
    w.x = x; w.z = z;
    if (air) {
      w.vy -= GRAVITY * h;
      w.lift = Math.max(0, w.lift + w.vy * h + from - floorAt(x, z));
      if (w.lift === 0) w.vy = 0;
    }
  }
}

/** Why a ball cannot go here, or null if it can. `others` are balls already on the ground. */
export function placeProblem(x: number, z: number, others: Iterable<{ x: number; z: number }> = []): string | null {
  if (!inBounds(x, z)) return 'Out of bounds';
  const s = surfaceAt(x, z);
  if (s === 'water') return 'In the water';
  if (floorAt(x, z) !== groundHeight(x, z)) return 'Not on the deck';
  if (groundNormal(x, z).y < 0.93) return 'Too steep here';
  if (SOLIDS.some((o) => near(o, x, z) && clearance(o, x, z).gap < 0.35)) return 'Too close to something';
  for (const o of others) if (Math.hypot(o.x - x, o.z - z) < 1.6) return 'Too close to another ball';
  return null;
}
export const onGrid = (v: number) => Math.round(v * 100) / 100;
/** Nothing solid within `r` at this height above the ground. Used by the third-person camera. */
export const clearAt = (x: number, z: number, r: number, height: number): boolean => !SOLIDS.some((s) => near(s, x, z) && height < s.top && clearance(s, x, z).gap < r);
