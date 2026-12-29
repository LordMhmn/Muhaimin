/** Driving. The browser steers the cart with this; the server checks where it went. */
import { clamp } from './math';
import { box, clearance, type Solid, type Venue } from './venue';

/** `yaw` in radians, 0 along -z like everything else; `v` in m/s; `steer` -1..1 turns the front wheels. */
export interface CartPose { x: number; z: number; yaw: number; v: number; steer: number }
export const CART_SPEED = 10.2, CART_REVERSE = 3, /** Times faster while boosting. */ CART_BOOST = 1.45;
export const CART_REACH = 3.2;
/** Bushes give way to a cart, but hold it back. */
const BRUSH = 0.55;
const WHEELBASE = 1.66, HALF = 0.62, NOSE = 0.72;
export const parked = (p: { x: number; z: number; yaw: number }): CartPose => ({ x: p.x, z: p.z, yaw: (p.yaw * Math.PI) / 180, v: 0, steer: 0 });

/** How deep a cart sinks before it starts to wade. Lakes are deeper than a cart is tall, so it rides the water from there. */
const WADE = 0.42;
/** What the wheels stand on: ground, bridge, or just under the surface of deep water. */
export function cartFloor(v: Venue, x: number, z: number): number {
  const deck = v.deck(x, z); if (deck !== null) return deck;
  const h = v.height(x, z); return v.surface(x, z) === 'water' ? Math.max(h, v.waterLevel(x, z) - WADE) : h;
}
/** The course, and every lake on its edge. */
export const cartRoom = (v: Venue, x: number, z: number): boolean => v.inBounds(x, z) || !!v.wade?.(x, z);
/** Carts are left on fairway, rough or path, well back from any green. Driving is another matter: that goes anywhere. */
export function parkGround(v: Venue, x: number, z: number): boolean {
  if (!v.inBounds(x, z) || v.deck(x, z) !== null || v.greenSdf(x, -z) < 4 || v.bunkerSdf(x, -z) < 0.6) return false;
  const on = v.surface(x, z); return on === 'fairway' || on === 'rough' || on === 'path';
}
/** Room for a cart: only trees, walls, signs and the edge of the course stop one. `tidy` also keeps off greens, sand and water. */
export function cartFits(v: Venue, x: number, z: number, yaw: number, tidy = false): boolean {
  const s = Math.sin(yaw), c = -Math.cos(yaw);
  for (const k of [-NOSE, NOSE]) {
    const px = x + s * k, pz = z + c * k;
    if (v.indoors?.(px, pz) || v.solidsNear(px, pz).some((o) => o.top > 0.25 && clearance(o, px, pz).gap < HALF)) return false;
    for (const w of [-0.5, 0.5]) if (tidy ? !parkGround(v, px - c * w, pz + s * w) : !cartRoom(v, px - c * w, pz + s * w)) return false;
  }
  return true;
}

type At = { x: number; z: number; yaw: number };
/** Another cart, as something solid. */
export const cartBox = (c: At): Solid => box(c.x, c.z, 0.6, 1.33, 1.9, -c.yaw);
/** Room left between two carts; below zero they are inside each other. */
export function cartGap(a: At, b: At): number {
  if (Math.hypot(a.x - b.x, a.z - b.z) > 6) return 6;
  const one = (p: At, q: At) => { const o = cartBox(q), s = Math.sin(p.yaw), c = -Math.cos(p.yaw); return Math.min(clearance(o, p.x - s * NOSE, p.z - c * NOSE).gap, clearance(o, p.x, p.z).gap, clearance(o, p.x + s * NOSE, p.z + c * NOSE).gap) - HALF; };
  return Math.min(one(a, b), one(b, a)); // the same whichever of them asks
}
/** Room beside every other cart, or at least no less than there was. */
const apart = (to: At, from: At | null, others: readonly At[]) => others.every((o) => { const g = cartGap(to, o); return g > 0 || (from !== null && g > cartGap(from, o)); });

/** Clipping something with a corner turns the cart aside instead of stopping it dead, so it can push on through the woods. */
function glance(v: Venue, c: CartPose, x: number, z: number, yaw: number, step: number, others: readonly At[]): boolean {
  const boxes = others.filter((o) => Math.hypot(o.x - x, o.z - z) < 5).map(cartBox);
  const s = Math.sin(yaw), k = -Math.cos(yaw), way = c.v < 0 ? -1 : 1;
  for (const end of [way, -way]) {
    const px = x + s * NOSE * end, pz = z + k * NOSE * end; let side = 0, gap = HALF;
    for (const o of [...v.solidsNear(px, pz), ...boxes]) { const b = clearance(o, px, pz); if (o.top > 0.25 && b.gap < gap) { gap = b.gap; side = b.nx * -k + b.nz * s; } }
    if (Math.abs(side) < 0.3) continue; const to = Math.sign(side), a = yaw + to * end * step * 0.35;
    for (const m of [0.7, 1.4]) { const nx = x - k * to * step * m, nz = z + s * to * step * m; for (const y of [a, yaw]) if (cartFits(v, nx, nz, y) && apart({ x: nx, z: nz, yaw: y }, c, others)) { c.x = nx; c.z = nz; c.yaw = Math.atan2(Math.sin(y), Math.cos(y)); return true; } }
  }
  return false;
}

export interface Pedals { /** -1 reverse .. 1 forward */ go: number; /** -1 left .. 1 right */ turn: number; brake: boolean; boost?: boolean }
/** Returns how hard it hit something, 0 if it did not. */
export function drive(v: Venue, c: CartPose, p: Pedals, dt: number, others: readonly At[] = []): number {
  let bump = 0; const near = others.filter((o) => Math.hypot(o.x - c.x, o.z - c.z) < 12), fits = (x: number, z: number, yaw: number) => cartFits(v, x, z, yaw) && apart({ x, z, yaw }, c, near);
  for (let left = Math.min(dt, 0.25); left > 1e-5;) {
    const h = Math.min(left, 1 / 60); left -= h;
    const on = v.surface(c.x, c.z), /* grass is as quick as the path */ grip = (v.bush?.(c.x, c.z) && v.deck(c.x, c.z) === null ? BRUSH : 1) * (on === 'path' || on === 'tee' || on === 'fairway' || on === 'green' || on === 'rough' ? 1 : on === 'beach' ? 0.6 : on === 'sand' ? 0.52 : on === 'water' && v.deck(c.x, c.z) === null ? 0.42 : on === 'water' ? 1 : 0.5);
    const f = { x: Math.sin(c.yaw), z: -Math.cos(c.yaw) };
    const hill = clamp((cartFloor(v, c.x + f.x * 0.8, c.z + f.z * 0.8) - cartFloor(v, c.x - f.x * 0.8, c.z - f.z * 0.8)) / 1.6, -0.5, 0.5);
    const want = p.go >= 0 ? p.go * CART_SPEED * (p.boost ? CART_BOOST : 1) * grip * (1 - Math.max(0, hill) * 0.9 - Math.min(0, hill) * 0.15) : p.go * CART_REVERSE;
    const against = p.go !== 0 && Math.sign(p.go) !== Math.sign(c.v) && Math.abs(c.v) > 0.3, rate = p.brake || against ? 7.5 : p.go !== 0 && Math.abs(want) > Math.abs(c.v) ? (p.boost ? 6.5 : 4) : Math.abs(c.v) > Math.abs(want) + 1 && grip < 0.6 ? 6 : 2.6;
    const goal = p.brake || against ? 0 : want; c.v += clamp(goal - c.v, -rate * h, rate * h);
    c.steer += clamp(p.turn - c.steer, -4.2 * h, 4.2 * h);
    const lock = 0.6 / (1 + Math.abs(c.v) * 0.17), yaw = c.yaw + (Math.tan(c.steer * lock) / WHEELBASE) * c.v * h;
    const x = c.x + Math.sin(yaw) * c.v * h, z = c.z - Math.cos(yaw) * c.v * h;
    if (Math.abs(c.v) < 1e-3) continue;
    // Allowed if it fits there, or if it is stuck already and this gets it no deeper.
    if (fits(x, z, yaw)) { c.x = x; c.z = z; c.yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw)); }
    else if (fits(x, z, c.yaw)) { c.x = x; c.z = z; }
    else if (glance(v, c, x, z, yaw, Math.abs(c.v) * h, near)) c.v *= 1 - 0.9 * h;
    else { bump = Math.max(bump, Math.abs(c.v)); c.v = Math.abs(c.v) > 1.2 ? -c.v * 0.22 : 0; if (!cartFits(v, c.x, c.z, c.yaw) && !v.solidsNear(x, z).some((o) => clearance(o, x, z).gap < 0.35) && cartRoom(v, x, z) && apart({ x, z, yaw: c.yaw }, c, near)) { c.x = x; c.z = z; } }
  }
  return bump;
}
/** Seats: the driver on the left, a passenger on the right. */
export const seatAt = (c: { x: number; z: number; yaw: number }, passenger: boolean) => { const s = passenger ? 0.3 : -0.3; return { x: c.x + Math.cos(c.yaw) * s, z: c.z + Math.sin(c.yaw) * s }; };
/** Somewhere to step out to: beside the seat, or the first clear spot around the cart. Null in the middle of a lake, unless they `must` get out. */
export function stepOut(c: { x: number; z: number; yaw: number }, passenger: boolean, ok: (x: number, z: number) => boolean, must = false): { x: number; z: number } | null {
  for (const r of must ? [1.3, 1.7, 2.2, 3, 4, 5, 7, 9, 12, 15, 19, 24, 30, 37, 45] : [1.3, 1.7, 2.2]) for (const a of [0, 0.6, -0.6, 1.2, -1.2, 2, -2, Math.PI]) {
    const t = c.yaw + (passenger ? 0 : Math.PI) + a, x = c.x + Math.cos(t) * r, z = c.z + Math.sin(t) * r; if (ok(x, z)) return { x, z };
  }
  return must ? { x: c.x, z: c.z } : null;
}
/** How far the ground under a parked cart leans, along it or across: rise over run. */
export function lean(v: Venue, x: number, z: number, yaw: number): number {
  const s = Math.sin(yaw), c = -Math.cos(yaw), h = (f: number, r: number) => v.height(x + s * f - c * r, z + c * f + s * r);
  return Math.hypot((h(1.1, 0) - h(-1.1, 0)) / 2.2, (h(0, 0.7) - h(0, -0.7)) / 1.4);
}
/** On a tee, or so close to one that it stands in somebody's way. */
export const nearTee = (v: Venue, x: number, z: number): boolean => { for (const r of [1.4, 3]) for (let k = 0; k < 8; k++) if (v.surface(x + Math.cos(k * 0.785) * r, z + Math.sin(k * 0.785) * r) === 'tee') return true; return false; };
/**
 * Somewhere to leave a cart by a ball at `at`: a few steps away, beside or behind whoever plays it, never in the view of the shot,
 * and clear of other carts. Level ground is worth a few steps more, but only a few: nobody wants to look for their cart.
 */
export function parkNear(v: Venue, at: { x: number; z: number }, aim: number, others: readonly At[] = [], from = 3.6): CartPose | null {
  for (const [side, slope] of [[1.45, 0.17], [1.05, 0.26], [0.7, 9]]) {
    let best: CartPose | null = null, worth = Infinity;
    for (let r = from; r < 60 && r < worth; r += r < 16 ? 0.7 : 1.6) for (let k = 0, n = r < 12 ? 9 : 13; k <= n; k++) for (const s of k === n ? [1] : [1, -1]) {
      const a = side + ((Math.PI - side) * k) / n, x = at.x + Math.sin(aim + a * s) * r, z = at.z - Math.cos(aim + a * s) * r; if (r + a * 0.4 >= worth) continue;
      if (!cartFits(v, x, z, aim, true) || others.some((o) => cartGap({ x, z, yaw: aim }, o) < 0.5) || nearTee(v, x, z)) continue;
      const tilt = lean(v, x, z, aim); if (tilt > slope) continue;
      // Room to drive straight off is worth looking a little further for.
      const cost = r + a * 0.4 + Math.max(0, tilt - 0.04) * 45 + ([1.2, 2.4, 3.6].some((m) => !cartFits(v, x + Math.sin(aim) * m, z - Math.cos(aim) * m, aim)) ? 6 : 0);
      if (cost < worth) { worth = cost; best = { x, z, yaw: aim, v: 0, steer: 0 }; }
    }
    if (best) return best;
  }
  return null;
}

/** Getting into a cart puts that player's bag on it. There is room for one guest's, so whoever left theirs there before gets it back on their own. */
export function loadBag(all: Iterable<{ id: string; bag?: string | null }>, id: string, cart: string): void { for (const o of all) if (o.id === id) o.bag = cart === id ? null : cart; else if (cart !== id && o.bag === cart) o.bag = null; }
/** The cart a player's bag is on. */
export const bagOn = (o: { id: string; seat: string | null; bag?: string | null }): string => o.seat ?? o.bag ?? o.id;
