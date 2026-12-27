/** Finding a way across the course for a cart: along the paths and round the trees, sand, water and greens. */
import { drive, type CartPose } from './cart';
import { clamp } from './math';
import { clearance, type Venue } from './venue';

export interface Step { x: number; z: number }
const CELL = 2, WALL = 0.95, SIDE = 4096;

/** What a metre here costs a cart, or null where it may not go. The paths are the cheapest way. */
function toll(v: Venue, x: number, z: number): number | null {
  if (!v.inBounds(x, z) || v.indoors?.(x, z)) return null;
  const bridge = v.deck(x, z) !== null; if (!bridge && (v.greenSdf(x, -z) < 2 || v.bunkerSdf(x, -z) < 1)) return null;
  for (const s of v.solidsNear(x, z)) if (s.top > 0.25 && clearance(s, x, z).gap < (bridge ? 0.7 : WALL)) return null;
  if (bridge) return 1; const on = v.surface(x, z);
  return on === 'path' ? 1 : on === 'fairway' || on === 'rough' ? 1.7 : on === 'tee' ? 3 : on === 'jungle' ? 4 : null;
}
/** The way from one place to another in steps of a couple of metres, or null if there is none worth driving. */
export function findWay(v: Venue, from: Step, to: Step, most = 26_000): Step[] | null {
  const key = (i: number, j: number) => (i + SIDE) * 2 * SIDE + j + SIDE, cost = new Map<number, number | null>();
  const at = (i: number, j: number) => { const k = key(i, j); let c = cost.get(k); if (c === undefined) cost.set(k, c = toll(v, from.x + i * CELL, from.z + j * CELL)); return c; };
  const gi = Math.round((to.x - from.x) / CELL), gj = Math.round((to.z - from.z) / CELL), left = (i: number, j: number) => Math.hypot(gi - i, gj - j) * 1.25;
  const open: [number, number, number, number][] = [], best = new Map<number, number>([[key(0, 0), 0]]), back = new Map<number, [number, number]>(), done = new Set<number>();
  const push = (e: [number, number, number, number]) => { let n = open.push(e) - 1; while (n > 0) { const p = (n - 1) >> 1; if (open[p][0] <= open[n][0]) break; [open[p], open[n]] = [open[n], open[p]]; n = p; } };
  const pop = () => { const top = open[0], last = open.pop()!; if (open.length) { open[0] = last; for (let n = 0; ;) { let m = n; for (const c of [2 * n + 1, 2 * n + 2]) if (c < open.length && open[c][0] < open[m][0]) m = c; if (m === n) break; [open[m], open[n]] = [open[n], open[m]]; n = m; } } return top; };
  push([left(0, 0), 0, 0, 0]);
  while (open.length) {
    const [, i, j, g] = pop(), k = key(i, j); if (done.has(k)) continue; done.add(k); if (done.size > most) return null;
    if (Math.hypot(gi - i, gj - j) < 1.6) {
      const way: Step[] = [{ x: to.x, z: to.z }]; for (let c: [number, number] | undefined = [i, j]; c; c = back.get(key(...c))) way.push({ x: from.x + c[0] * CELL, z: from.z + c[1] * CELL }); return round(way.reverse());
    }
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      if (!a && !b) continue; const n = key(i + a, j + b); if (done.has(n)) continue; const c = at(i + a, j + b); if (c === null) continue;
      const far = g + Math.hypot(a, b) * c; if (far < (best.get(n) ?? Infinity)) { best.set(n, far); back.set(n, [i, j]); push([far + left(i + a, j + b), i + a, j + b, far]); }
    }
  }
  return null;
}
/** Takes the corners off a way made of squares. */
function round(way: Step[]): Step[] { let w = way; for (let k = 0; k < 3; k++) w = w.map((p, i) => (i === 0 || i === w.length - 1 ? p : { x: (w[i - 1].x + 2 * p.x + w[i + 1].x) / 4, z: (w[i - 1].z + 2 * p.z + w[i + 1].z) / 4 })); return w; }

/** Somebody at the wheel who knows where they are going. */
export class Chauffeur {
  private i = 0; private slow = 0; private back = 0; private tries = 0;
  constructor(readonly way: Step[], /** How fast they like to drive, 0..1. */ private pace = 0.85) {}
  get left(): number { return this.way.length - this.i; }
  /** Drives on for a moment. */
  steer(v: Venue, c: CartPose, dt: number, others: readonly CartPose[]): 'going' | 'there' | 'stuck' {
    const w = this.way, end = w[w.length - 1], look = 3 + Math.abs(c.v) * 0.55; let best = Infinity, near = this.i;
    for (let k = this.i; k < Math.min(w.length, this.i + 14); k++) { const d = Math.hypot(w[k].x - c.x, w[k].z - c.z); if (d < best) { best = d; near = k; } } this.i = near;
    let t = near; while (t < w.length - 1 && Math.hypot(w[t].x - c.x, w[t].z - c.z) < look) t++;
    const rest = Math.hypot(end.x - c.x, end.z - c.z) + (w.length - 1 - t) * 1.6; const want = Math.atan2(w[t].x - c.x, c.z - w[t].z), off = Math.atan2(Math.sin(want - c.yaw), Math.cos(want - c.yaw)), sharp = Math.abs(off);
    // Close enough is good enough: nobody circles round for the last metre.
    if (t === w.length - 1 && this.back <= 0 && (rest < 1.4 || (rest < 5 && sharp > 0.8))) { drive(v, c, { go: 0, turn: 0, brake: true }, dt, others); if (Math.abs(c.v) < 0.05) { c.v = c.steer = 0; return 'there'; } return 'going'; }
    // Slow for a bend, for the end of the way, and behind anyone in front.
    let top = Math.min(this.pace, sharp > 0.9 ? 0.2 : sharp > 0.45 ? 0.34 : sharp > 0.2 ? 0.6 : 1, Math.sqrt(2 * 1.6 * Math.max(0, rest - 0.6)) / 10.2 + 0.05);
    for (const o of others) { const dx = o.x - c.x, dz = o.z - c.z, a = dx * Math.sin(c.yaw) - dz * Math.cos(c.yaw), s = Math.abs(dx * Math.cos(c.yaw) + dz * Math.sin(c.yaw)); if (a > 0 && a < 5 + Math.abs(c.v) && s < 1.7) top = Math.min(top, Math.max(0.12, (a - 3.4) / 9)); }
    if (this.back > 0) { this.back -= dt; drive(v, c, { go: -1, turn: off > 0 ? -1 : 1, brake: false }, dt, others); return 'going'; }
    const was = { x: c.x, z: c.z }, fast = c.v / 10.2; drive(v, c, { go: clamp(top, 0.12, 1), turn: clamp(off * 2.1, -1, 1), brake: fast > top + 0.12 }, dt, others);
    if (Math.hypot(c.x - was.x, c.z - was.z) < 0.35 * dt) this.slow += dt; else this.slow = Math.max(0, this.slow - dt * 2);
    if (this.slow > 0.9) { this.slow = 0; if (++this.tries > 5) return 'stuck'; this.back = 0.9 + this.tries * 0.25; } return 'going';
  }
}
