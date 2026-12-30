/** Where people can walk and where a ball can be put down. The browser moves you with it; the server checks you with it. */
import { clearance, type Venue } from './venue';
import type { Spot } from './protocol';

export const BODY_RADIUS = 0.28;
/** Pushing through a bush is slower than walking round it. */
const WADING = 0.5;
export const WALK_SPEED = 2.2, RUN_SPEED = 5.6, JUMP_SPEED = 3.5, GRAVITY = 9.81;
/** How far from their feet a player can put a ball. */
export const PLACE_REACH = 3.2;

/** Ground under someone's feet, including decks and bridges. */
export const floorAt = (v: Venue, x: number, z: number): number => v.deck(x, z) ?? v.height(x, z);

const open = (v: Venue, x: number, z: number) => v.inBounds(x, z) && (v.surface(x, z) !== 'water' || v.deck(x, z) !== null);

/** Loose enough to forgive rounding, tight enough that nobody stands in a tree or the pond. */
/** The nearest dry, open ground to a place, or null if there is none anywhere near. For setting somebody down who did not walk there. */
export function safeSpot(v: Venue, x: number, z: number, taken: { x: number; z: number }[] = [], from = 0): Spot | null {
  const good = (a: number, b: number) => { const on = v.surface(a, b); return on !== 'water' && canStand(v, a, b) && v.inBounds(a, b) && [[0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]].every(([p, q]) => canStand(v, a + p, b + q) && Math.abs(v.height(a + p, b + q) - v.height(a, b)) < 0.55) && taken.every((o) => Math.hypot(o.x - a, o.z - b) > 1); };
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null; for (let r = from; r <= 90; r += r < 12 ? 0.8 : 2.5) { const n = r ? Math.ceil(r * 3) + 4 : 1; for (let i = 0; i < Math.min(n, 60); i++) { const t = (i / Math.min(n, 60)) * Math.PI * 2 + r, a = x + Math.sin(t) * r, b = z + Math.cos(t) * r; if (good(a, b)) return { x: a, z: b }; } } return null;
}
export function canStand(v: Venue, x: number, z: number, lift = 0): boolean {
  if (!v.inBounds(x, z) || (!open(v, x, z) && !open(v, x + 0.3, z) && !open(v, x - 0.3, z))) return false;
  return !v.solidsNear(x, z).some((s) => lift < s.top - 0.1 && clearance(s, x, z).gap < BODY_RADIUS - 0.15);
}

export interface Walker { x: number; z: number; /** Height above the floor. */ lift: number; vx: number; vz: number; vy: number }
export interface Steps { /** Unit-or-less direction in world space. */ x: number; z: number; run: boolean; jump: boolean }
export const standing = (x: number, z: number): Walker => ({ x, z, lift: 0, vx: 0, vz: 0, vy: 0 });

/** Advance a walker, sliding along anything solid. */
export function walk(v: Venue, w: Walker, input: Steps, dt: number): void {
  for (let left = Math.min(dt, 0.25); left > 1e-5;) {
    const h = Math.min(left, 1 / 60); left -= h;
    const air = w.lift > 0 || w.vy > 0, top = (input.run ? RUN_SPEED : WALK_SPEED) * (!air && v.bush?.(w.x, w.z) ? WADING : 1), grip = 1 - Math.exp(-h * (air ? 1.5 : input.x || input.z ? 9 : 13));
    w.vx += (input.x * top - w.vx) * grip; w.vz += (input.z * top - w.vz) * grip;
    if (input.jump && !air) w.vy = JUMP_SPEED;
    const from = floorAt(v, w.x, w.z);
    let x = w.x + w.vx * h, z = w.z + w.vz * h;
    for (let pass = 0; pass < 2; pass++) for (const s of v.solidsNear(x, z)) {
      if (w.lift > s.top) continue;
      const c = clearance(s, x, z), push = BODY_RADIUS - c.gap;
      if (push > 0) { x += c.nx * push; z += c.nz * push; }
    }
    if (!open(v, x, z)) { if (open(v, x, w.z)) z = w.z; else if (open(v, w.x, z)) x = w.x; else { x = w.x; z = w.z; } }
    // Speed that walked into something is gone, so nobody "sticks" and then shoots off.
    const mx = (x - w.x) / h, mz = (z - w.z) / h;
    if (Math.hypot(mx, mz) < Math.hypot(w.vx, w.vz)) { w.vx = mx; w.vz = mz; }
    w.x = x; w.z = z;
    if (air) {
      w.vy -= GRAVITY * h;
      w.lift = Math.max(0, w.lift + w.vy * h + from - floorAt(v, x, z));
      if (w.lift === 0) w.vy = 0;
    }
  }
}

/** Why a ball cannot go here, or null if it can. `others` are balls already on the ground. */
export function placeProblem(v: Venue, x: number, z: number, others: Iterable<{ x: number; z: number }> = []): string | null {
  if (!v.inBounds(x, z)) return 'Out of bounds';
  const s = v.surface(x, z);
  if (s === 'water') return 'In the water';
  if (v.deck(x, z) !== null) return 'Not on the deck';
  if (v.normal(x, z).y < 0.93) return 'Too steep here';
  if (v.solidsNear(x, z).some((o) => clearance(o, x, z).gap < 0.35)) return 'Too close to something';
  for (const o of others) if (Math.hypot(o.x - x, o.z - z) < 1.6) return 'Too close to another ball';
  return null;
}
export const onGrid = (v: number) => Math.round(v * 100) / 100;
/** Nothing solid within `r` at this height above the ground. Used by the third-person camera. */
export const clearAt = (v: Venue, x: number, z: number, r: number, height: number): boolean => !v.solidsNear(x, z).some((s) => height < s.top && clearance(s, x, z).gap < r);
