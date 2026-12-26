/** Driving. The browser steers the cart with this; the server checks where it went. */
import { clamp } from './math';
import { floorAt } from './walk';
import { clearance, type Venue } from './venue';

/** `yaw` in radians, 0 along -z like everything else; `v` in m/s; `steer` -1..1 turns the front wheels. */
export interface CartPose { x: number; z: number; yaw: number; v: number; steer: number }
export const CART_SPEED = 8.2, CART_REVERSE = 2.6;
export const CART_REACH = 3.2;
const WHEELBASE = 1.66, HALF = 0.62, NOSE = 0.72;
export const parked = (p: { x: number; z: number; yaw: number }): CartPose => ({ x: p.x, z: p.z, yaw: (p.yaw * Math.PI) / 180, v: 0, steer: 0 });

/** Carts keep to grass, paths and bridges: no water, sand or putting surface. */
export function cartGround(v: Venue, x: number, z: number, slack = 0): boolean {
  if (!v.inBounds(x, z)) return false;
  if (v.deck(x, z) !== null) return true;
  return v.greenSdf(x, -z) > 0.4 - slack && v.bunkerSdf(x, -z) > 0.2 - slack && v.surface(x, z) !== 'water';
}
export function cartFits(v: Venue, x: number, z: number, yaw: number): boolean {
  const s = Math.sin(yaw), c = -Math.cos(yaw);
  for (const k of [-NOSE, NOSE]) {
    const px = x + s * k, pz = z + c * k;
    if (v.solidsNear(px, pz).some((o) => o.top > 0.25 && clearance(o, px, pz).gap < HALF)) return false;
    for (const w of [-0.5, 0.5]) if (!cartGround(v, px - c * w, pz + s * w)) return false;
  }
  return true;
}

export interface Pedals { /** -1 reverse .. 1 forward */ go: number; /** -1 left .. 1 right */ turn: number; brake: boolean }
/** Returns how hard it hit something, 0 if it did not. */
export function drive(v: Venue, c: CartPose, p: Pedals, dt: number): number {
  let bump = 0;
  for (let left = Math.min(dt, 0.25); left > 1e-5;) {
    const h = Math.min(left, 1 / 60); left -= h;
    const on = v.surface(c.x, c.z), grip = on === 'path' || on === 'tee' ? 1 : on === 'fairway' ? 0.9 : on === 'rough' ? 0.74 : on === 'beach' ? 0.6 : 0.5;
    const f = { x: Math.sin(c.yaw), z: -Math.cos(c.yaw) };
    const hill = clamp((floorAt(v, c.x + f.x * 0.8, c.z + f.z * 0.8) - floorAt(v, c.x - f.x * 0.8, c.z - f.z * 0.8)) / 1.6, -0.5, 0.5);
    const want = p.go >= 0 ? p.go * CART_SPEED * grip * (1 - Math.max(0, hill) * 0.9 - Math.min(0, hill) * 0.15) : p.go * CART_REVERSE;
    const against = p.go !== 0 && Math.sign(p.go) !== Math.sign(c.v) && Math.abs(c.v) > 0.3, rate = p.brake || against ? 7.5 : p.go !== 0 && Math.abs(want) > Math.abs(c.v) ? 3.2 : 2.4;
    const goal = p.brake || against ? 0 : want; c.v += clamp(goal - c.v, -rate * h, rate * h);
    c.steer += clamp(p.turn - c.steer, -4.2 * h, 4.2 * h);
    const lock = 0.6 / (1 + Math.abs(c.v) * 0.17), yaw = c.yaw + (Math.tan(c.steer * lock) / WHEELBASE) * c.v * h;
    const x = c.x + Math.sin(yaw) * c.v * h, z = c.z - Math.cos(yaw) * c.v * h;
    if (Math.abs(c.v) < 1e-3) continue;
    // Allowed if it fits there, or if it is stuck already and this gets it no deeper.
    if (cartFits(v, x, z, yaw)) { c.x = x; c.z = z; c.yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw)); }
    else if (cartFits(v, x, z, c.yaw)) { c.x = x; c.z = z; }
    else { bump = Math.max(bump, Math.abs(c.v)); c.v = Math.abs(c.v) > 1.2 ? -c.v * 0.22 : 0; if (!cartFits(v, c.x, c.z, c.yaw) && !v.solidsNear(x, z).some((o) => clearance(o, x, z).gap < 0.35) && cartGround(v, x, z)) { c.x = x; c.z = z; } }
  }
  return bump;
}
/** Seats: the driver on the left, a passenger on the right. */
export const seatAt = (c: { x: number; z: number; yaw: number }, passenger: boolean) => { const s = passenger ? 0.3 : -0.3; return { x: c.x + Math.cos(c.yaw) * s, z: c.z + Math.sin(c.yaw) * s }; };
/** Somewhere to step out to: beside the seat, or the first clear spot around the cart. */
export function stepOut(c: { x: number; z: number; yaw: number }, passenger: boolean, ok: (x: number, z: number) => boolean): { x: number; z: number } {
  for (const r of [1.3, 1.7, 2.2]) for (const a of [0, 0.6, -0.6, 1.2, -1.2, 2, -2, Math.PI]) {
    const t = c.yaw + (passenger ? 0 : Math.PI) + a, x = c.x + Math.cos(t) * r, z = c.z + Math.sin(t) * r; if (ok(x, z)) return { x, z };
  }
  return { x: c.x, z: c.z };
}
/** A clear place to leave a cart near `at`, on the side away from the line of play if there is room. */
export function parkNear(v: Venue, at: { x: number; z: number }, aim: number): CartPose | null {
  for (const r of [3.4, 4.6, 6, 8, 11, 15, 20]) for (const k of [1, -1, 1.5, -1.5, 2, -2, 0.6, -0.6]) {
    const a = aim + (k * Math.PI) / 2, x = at.x + Math.sin(a) * r, z = at.z - Math.cos(a) * r; if (cartFits(v, x, z, aim)) return { x, z, yaw: aim, v: 0, steer: 0 };
  }
  return null;
}
