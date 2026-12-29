/** Finding a way across the course for a cart: along the paths and round the trees, sand, water and greens. */
import { cartBox, cartFits, cartGap, drive, lean, nearTee, parkNear, type CartPose } from './cart';
import { clamp } from './math';
import { clearance, post, type Solid, type Venue } from './venue';
import { canStand } from './walk';

export interface Step { x: number; z: number }
const WALL = 0.95, SIDE = 4096;

/** What a metre here costs a cart, or null where it may not go. The paths are the cheapest way. */
function toll(v: Venue, x: number, z: number): number | null {
  if (!v.inBounds(x, z) || v.indoors?.(x, z)) return null;
  const bridge = v.deck(x, z) !== null; if (!bridge && (v.greenSdf(x, -z) < 2 || v.bunkerSdf(x, -z) < 1)) return null;
  for (const s of v.solidsNear(x, z)) if (s.top > 0.25 && clearance(s, x, z).gap < (bridge ? 0.7 : WALL)) return null;
  if (bridge) return 1; const on = v.surface(x, z);
  return on === 'path' ? 1 : on === 'fairway' || on === 'rough' ? 1.7 : on === 'tee' ? 3 : on === 'jungle' ? 4 : null;
}
/** The same for somebody on foot, who may cross a green and would rather not walk through sand. */
const footing = (v: Venue, x: number, z: number): number | null => (!canStand(v, x, z) || v.solidsNear(x, z).some((s) => s.top > 0.25 && clearance(s, x, z).gap < 0.4) ? null : v.bunkerSdf(x, -z) < 0 && v.deck(x, z) === null ? 4 : v.bush?.(x, z) ? 3 : 1);
export interface Going { /** Give up after looking at this many squares. */ most?: number; /** Things to keep clear of that are not part of the place, and by how much. */ avoid?: readonly Solid[]; room?: number; foot?: boolean; /** Size of a square, metres. */ cell?: number }
/** The way from one place to another in steps of a couple of metres, or null if there is none worth going. */
export function findWay(v: Venue, from: Step, to: Step, { most = 26_000, avoid = [], room = 1.15, foot = false, cell: CELL = 2 }: Going = {}): Step[] | null {
  const price = (x: number, z: number) => (avoid.some((s) => clearance(s, x, z).gap < room) ? null : foot ? footing(v, x, z) : toll(v, x, z) ?? (Math.hypot(x - from.x, z - from.z) < 16 && cartFits(v, x, z, 0) && cartFits(v, x, z, Math.PI / 2) && v.surface(x, z) !== 'water' ? 14 : null)); // whoever has ended up in the sand must be able to drive out of it
  const key = (i: number, j: number) => (i + SIDE) * 2 * SIDE + j + SIDE, cost = new Map<number, number | null>();
  const at = (i: number, j: number) => { const k = key(i, j); let c = cost.get(k); if (c === undefined) cost.set(k, c = price(from.x + i * CELL, from.z + j * CELL)); return c; };
  const gi = Math.round((to.x - from.x) / CELL), gj = Math.round((to.z - from.z) / CELL), left = (i: number, j: number) => Math.hypot(gi - i, gj - j) * (foot ? 1 : 1.25);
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

/** Where carts are left for a tee or a green: beside the path, half on the verge so that others can get by, facing along it. Null if no path comes near. */
export function parkBeside(v: Venue, lines: readonly { pts: readonly { x: number; d: number }[] }[], at: Step, others: readonly CartPose[], { reach = 48, clear = 7, aim = 0, /** How far past `at`, the way it is played, a cart may stand. */ past = Infinity } = {}): CartPose | null {
  let best: CartPose | null = null, worth = Infinity;
  for (const { pts } of lines) for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i], q = pts[i + 1]; if (Math.hypot(p.x - at.x, p.d + at.z) > reach + 4) continue;
    let yaw = Math.atan2(q.x - p.x, q.d - p.d); if (Math.cos(yaw - aim) < 0) yaw += Math.PI; // pointing the way the hole goes
    for (const side of [-1, 1]) {
      const x = p.x + Math.cos(yaw) * 1.75 * side, z = -p.d + Math.sin(yaw) * 1.75 * side, far = Math.hypot(x - at.x, z - at.z), ahead = (x - at.x) * Math.sin(aim) - (z - at.z) * Math.cos(aim), tilt = lean(v, x, z, yaw);
      const cost = far + Math.max(0, ahead) * 0.4 + tilt * 60; if (far < clear || far > reach || ahead > past || cost >= worth || tilt > 0.16 || v.greenSdf(x, -z) < 5 || (past < Infinity && nearTee(v, x, z))) continue;
      if (!cartFits(v, x, z, yaw, true) || others.some((o) => cartGap({ x, z, yaw }, o) < 0.9)) continue; worth = cost; best = { x, z, yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)), v: 0, steer: 0 };
    }
  }
  return best;
}

/** Where a cart waits while its driver tees off: by the path, or failing that on level ground, but level with the tee or behind it and never on it. */
export const parkByTee = (v: Venue, lines: Parameters<typeof parkBeside>[1], tee: Step, aim: number, others: readonly CartPose[]): CartPose | null =>
  parkBeside(v, lines, tee, others, { aim, clear: 7.5, reach: 30, past: 0.5 }) ?? parkNear(v, tee, aim, others, 7.5) ?? parkNear(v, tee, aim, others);

/** What a driver has to go round: carts standing about or coming the other way, and people on foot. Whoever is going the same way is simply followed. */
const inTheWay = (c: CartPose, others: readonly CartPose[], people: readonly Step[]): Solid[] => [
  ...others.filter((o) => Math.hypot(o.x - c.x, o.z - c.z) < 30 && !(o.v > 1.5 && Math.cos(o.yaw - c.yaw) > 0.4)).map((o) => cartBox(o)),
  ...people.filter((o) => Math.hypot(o.x - c.x, o.z - c.z) < 30).map((o) => post(o.x, o.z, 0.3, 1.8)),
];
const ROOM = 1.05;
/** Somebody at the wheel who knows where they are going. */
export class Chauffeur {
  private i = 0; private slow = 0; private back = 0; private tries = 0; private look = 0; private shut = 0; private mark: Step | null = null; /** What they ran into lately. */ private snags: { at: Solid; left: number }[] = [];
  constructor(public way: Step[], /** How fast they like to drive, 0..1. */ private pace = 0.85) {}
  get left(): number { return this.way.length - this.i; }
  /** Drives on for a moment. `taken`: somebody is standing where they meant to stop. */
  steer(v: Venue, c: CartPose, dt: number, others: readonly CartPose[], people: readonly Step[] = []): 'going' | 'there' | 'stuck' | 'taken' {
    let w = this.way; const seek = () => { let best = Infinity, near = this.i; for (let k = this.i; k < Math.min(w.length, this.i + 14); k++) { const d = Math.hypot(w[k].x - c.x, w[k].z - c.z); if (d < best) { best = d; near = k; } } this.i = near; }; seek();
    const end = w[w.length - 1], things = [...inTheWay(c, others, people), ...(this.snags = this.snags.filter((s) => (s.left -= dt) > 0)).map((s) => s.at)], shut = (p: Step) => things.some((s) => clearance(s, p.x, p.z).gap < ROOM);
    // Look along the way for anything standing on it, and go round before getting there.
    this.look -= dt; let hit = -1; for (let k = this.i, d = 0; k < w.length && d < 9 + Math.abs(c.v) * 1.6; k++) { if (k > this.i) d += Math.hypot(w[k].x - w[k - 1].x, w[k].z - w[k - 1].z); if (shut(w[k])) { hit = k; break; } }
    if (hit >= 0 && this.look <= 0) {
      this.look = 0.7; if (Math.hypot(end.x - c.x, end.z - c.z) < 25 && shut(end)) return 'taken';
      let past = hit; while (past < w.length - 1 && things.some((s) => clearance(s, w[past].x, w[past].z).gap < ROOM + 1.2)) past++; past = Math.min(w.length - 1, past + 1); let round: Step[] | null = null;
      for (const far of [0, 5, 14]) { const t = Math.min(w.length - 1, past + far); if (!shut(w[t]) && (round = findWay(v, c, w[t], { most: 2600, avoid: things, room: ROOM, cell: 1 }))) { this.way = w = [...round, ...w.slice(t + 1)]; this.i = 0; hit = -1; seek(); break; } }
      if (hit < 0) this.shut = 0;
    }
    if (hit >= 0) { if ((this.shut += dt) > 6) { this.shut = 0; return 'stuck'; } } else this.shut = Math.max(0, this.shut - dt);
    const look = 3 + Math.abs(c.v) * 0.55; let t = this.i; while (t < w.length - 1 && Math.hypot(w[t].x - c.x, w[t].z - c.z) < look) t++;
    const rest = Math.hypot(end.x - c.x, end.z - c.z) + (w.length - 1 - t) * 1.6; const want = Math.atan2(w[t].x - c.x, c.z - w[t].z), off = Math.atan2(Math.sin(want - c.yaw), Math.cos(want - c.yaw)), sharp = Math.abs(off);
    // Close enough is good enough: nobody circles round for the last metre.
    if (t === w.length - 1 && this.back <= 0 && (rest < 1.4 || (rest < 5 && sharp > 0.8))) { drive(v, c, { go: 0, turn: 0, brake: true }, dt, others); if (Math.abs(c.v) < 0.05) { c.v = c.steer = 0; return 'there'; } return 'going'; }
    // Slow for a bend, for the end of the way, and for anyone in front.
    let top = Math.min(this.pace, sharp > 0.9 ? 0.2 : sharp > 0.45 ? 0.34 : sharp > 0.2 ? 0.6 : 1, Math.sqrt(2 * 1.6 * Math.max(0, rest - 0.6)) / 10.2 + 0.05), halt = false;
    for (const o of others) { const dx = o.x - c.x, dz = o.z - c.z, a = dx * Math.sin(c.yaw) - dz * Math.cos(c.yaw), s = Math.abs(dx * Math.cos(c.yaw) + dz * Math.sin(c.yaw)); if (a > 0 && a < 5 + Math.abs(c.v) && s < 1.7) top = Math.min(top, Math.max(0.12, (a - 3.4) / 9)); }
    // Never into somebody: they stop short, wait a moment, back off and go round.
    for (const o of people) { const dx = o.x - c.x, dz = o.z - c.z, a = dx * Math.sin(c.yaw) - dz * Math.cos(c.yaw), s = Math.abs(dx * Math.cos(c.yaw) + dz * Math.sin(c.yaw)); if (a > 0 && a < 4 + Math.abs(c.v) * 1.3 && s < 1.15) { top = Math.min(top, Math.max(0.1, (a - 2.4) / 8)); if (a < 2.3) halt = true; } }
    if (this.back > 0) {
      this.back -= dt; const bx = c.x - Math.sin(c.yaw) * 2.2, bz = c.z + Math.cos(c.yaw) * 2.2; if (people.some((o) => Math.hypot(o.x - bx, o.z - bz) < 1.1)) this.back = 0; // not into anybody behind either
      drive(v, c, { go: this.back > 0 ? -1 : 0, turn: off > 0 ? -1 : 1, brake: this.back <= 0 }, dt, others); return 'going';
    }
    const was = { x: c.x, z: c.z }, fast = c.v / 10.2; drive(v, c, halt ? { go: 0, turn: 0, brake: true } : { go: clamp(top, 0.12, 1), turn: clamp(off * 2.1, -1, 1), brake: fast > top + 0.12 }, dt, others);
    if (!this.mark || Math.hypot(c.x - this.mark.x, c.z - this.mark.z) > 9) { this.mark = { x: c.x, z: c.z }; this.tries = 0; }
    if (Math.hypot(c.x - was.x, c.z - was.z) < 0.35 * dt) this.slow += dt; else this.slow = Math.max(0, this.slow - dt * 2);
    if (this.slow > 0.9) { this.slow = 0; if (++this.tries > 7) { this.tries = 0; return 'stuck'; } this.back = 1 + Math.min(this.tries, 5) * 0.4; this.look = this.back; this.snags.push({ at: post(c.x + Math.sin(c.yaw) * 1.5, c.z - Math.cos(c.yaw) * 1.5, 0.5, 1), left: 14 }); } return 'going';
  }
}
