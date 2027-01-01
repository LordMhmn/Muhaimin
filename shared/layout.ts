/**
 * How a course is laid out on the ground. A course is a plan: its holes, its shore, the country round it and how it is planted.
 * `makeCourse` turns one into land that can be asked about anywhere: how high it is, what grows there, what stands in the way.
 *
 * Every hole is written down as a golfer would describe it: `a` metres along its centre line from the tee and `s` metres
 * to the right of it. World axes are as on the range: +x right (east), +y up, and d = -z (north).
 */
import { getClub } from './clubs';
import { MAST_RADIUS, litAt, type Flood } from './hours';
import { DEG, clamp, fbm2, lerp, noise2, smoothstep, type Vec3 } from './math';
import { shape, type Shape } from './shape';
import type { Survey } from './survey';
import { ellipseSdf, type Bush, type Ellipse, type Palm, type Spot2, type Surface, type Target } from './range';
import { Cells, box, clearance, post, type SiteId, type Solid, type Stand, type Venue } from './venue';

export interface HoleCard { n: number; par: number; index: number; length: number; name: string; note: string }
export interface Bunker { a: number; s: number; rx: number; rd: number; rot?: number }
/** A lake or creek as a chain of discs: along, side, radius. */
export interface Water { kind: 'lake' | 'creek'; pts: [number, number, number][]; drop?: number }
export interface HoleSpec extends HoleCard {
  start: [number, number]; /** Compass bearing off the tee. */ heading: number; /** The centre line as surveyed, tee to flag. Without one it is drawn from `start` and `bends`. */ line?: [number, number][];
  /** Lengths and how much each turns, positive to the right. They add up to the length of the hole. */
  bends: [number, number][];
  /** Height above the sea along the hole. */
  climb?: [number, number][];
  /** Fall across the hole in percent, positive when the right side is lower. */
  tilt?: [number, number][];
  /** Where the fairway starts and how wide it is; par threes have none. */
  fairway: [number, number] | null;
  green: { rx: number; rd: number; rot: number; lift?: number; slope?: [number, number]; pin: [number, number] };
  bunkers: Bunker[]; /** Bunkers given where they lie in the world: x, d, half width, half depth, turn. */ sands?: [number, number, number, number, number][]; water: Water[]; /** Lakes by their outline. */ lakes?: number[][];
  /** Side of the cart path, and how far out if not the usual. */ path: 1 | -1; pathAt?: number; /** A swing outward round a cove: where, over how far, and how much. */ pathOut?: [number, number, number]; /** Where beside the hole the path from the last green joins, if not at the back tee. */ pathFrom?: number;
  /** Forward tees, metres to the green, and how far to the right of the line if not on it. */ tees: [Forward, Forward];
  /** Plays along the shore, with the sea on its left. */ shore?: true; /** Woods thicker than usual, 1 being usual, and standing closer in. */ woods?: number;
}

export const SEA = 0;
export const TEE_WIDTH = 5.4, TEE_DEPTH = 4.6;
export const PATH_HALF = 1.3;
export const BRIDGE_HALF_WIDTH = 1.75;
/** The markers: how far in front of the middle of the tee they stand, and to each side. */
export const MARKERS = { ahead: 3.4, side: 4.5 };
/** The rules of golf: a teeing area runs back two club-lengths from the markers, measured with the longest club in the bag but the putter. */
export const TWO_CLUBS = 2 * getClub('DR').length;
/** Putts this close to the hole can be given: tap-ins, counted as one more stroke. */
export const GIMME = 0.9;
export interface PathLine { pts: (Spot2 & { y: number })[] }
/** Closest point of a strip: `u` in samples along it, `s` metres to the right of it. */
export interface Along { strip: Strip; u: number; s: number; /** Metres from the line, also past its ends. */ off: number }
type Forward = number | [number, number];
export interface Pad { x: number; d: number; hd: number; level: number; hole: number; tee: 'blue' | 'white' | 'red' }
/** Water as it lies in the world. A lake is level; a creek steps down with the land. */
export interface Pool { kind: 'lake' | 'creek'; hole: number; pts: { x: number; d: number; r: number; y: number }[]; /** Its outline, if it is mapped. */ shape?: Shape }
/** Wooden bridges wherever a path meets water. */
export interface Bridge { x: number; d: number; hd: number; half: number; y0: number; y1: number; /** Half its width, if it is a footbridge of its own and not on the cart path. */ foot?: number }
export type Tree = Palm;
export interface Near { strip: number; from: number; to: number }

type On = (i: number, a: number, s: number) => Spot2;
/** What planting may ask of the ground it plants. Hole numbers count from nought on this course. */
export interface Garden {
  HOLES: HoleSpec[]; POOLS: Pool[]; TREES: Tree[]; BUSHES: Bush[]; bushCells: Cells<Bush>; links: Strip[]; greens: (Ellipse & { hd: number })[];
  onHole: On; headingAt(i: number, a: number): number; groundHeight(x: number, z: number): number; poolAt(x: number, d: number): { sdf: number; level: number; r: number; creek: boolean } | null;
  greenSdf(x: number, d: number): number; teeSdf(x: number, d: number): number; bunkerSdf(x: number, d: number): number; pathSdf(x: number, d: number): number; fairwaySdf(x: number, d: number): number; edgeOf(x: number, d: number): number; shoreAt(x: number, d: number): number;
}
/** The clubhouse as the ground knows it. */
export interface House { x: number; d: number; level: number; ground: number; solids: Solid[]; levelled(x: number, z: number): number; inView(x: number, z: number): boolean; floor(x: number, z: number): number | null; /** Whether something `r` wide here is in its way. */ clears?(x: number, z: number, r: number): boolean }
export interface Plan {
  /** Which of the courses this is. */ site: SiteId;
  holes: HoleSpec[]; /** The part of the world the holes cover: x0, x1, d0, d1. */ box: [number, number, number, number];
  /** Holes that make a round trip, with one cart path right round them, and how much that path is smoothed at the end. */ loops: { from: number; to: number; ease: number }[];
  /** A short way between the first two loops. */ across?(a: PathLine[], b: PathLine[]): PathLine; pathSide?: number; /** How far the path stays from the edge of the land. */ keepOff?: number;
  /** Which side of a first tee the carts wait on. */ park(hole: number): number;
  /** The waterline, walked with the sea on the left, and the whole outline of the land. */ shore(onHole: On): { coast: Spot2[]; cape: Spot2[] };
  /** How far inland the ground starts to fall to the beach: little for cliffs. */ bank?: number;
  /** Country nobody plays on. `h` is what the nearest holes suggest and `out` metres out to sea, negative inland. */ wild?(x: number, d: number, h: number, out: number): number;
  /** Real land, if there is a survey of it: then heights along the holes and the slopes of the greens come from it too. */ land?: Survey;
  /** Real outlines of the greens (one to a hole), the bunkers and the fairways, in place of ovals and strips. */ shapes?: { greens: number[][]; sands: [number, number[]][]; fairways: number[][][] };
  /** Cart paths already routed, one from each tee to the next, as x and d in turn. */ lanes?: number[][];
  /** Ponds by their outline and streams by their middle and half width (x, d and r in turn), for a hole counted from nought. */ waters?: ['lake' | 'creek', number, number[]][];
  /** Metres from the middle of a hole to out of bounds, 42 if not said. */ walk?: number; /** How much the ground is forest floor, 0 to 1, where the woods are mapped. */ floor?(x: number, d: number): number; /** Rise in the middle of a bridge. */ arch?: number; /** Holes with a scoreboard behind the green. */ boards?: number[]; /** Colour of the flags. */ flag?: string;
  /** 1 where a lake is held by an upright wall of timber, 0 where it has a bank. */ walls?(x: number, d: number): number; /** How deep the sand lies, 1.15 m if not said. */ dig?: number;
  /** The rough is grown thick, all but one mown strip beside the short grass. */ thick?: boolean;
  /** Bunkers are pots: small and deep, with an upright wall of stacked turf all round and a flat floor. */ pots?: boolean; /** Footbridges away from the path: x, d, compass bearing, half length, half width. */ spans?: [number, number, number, number, number][];
  /** Bridges that carry the cart path over dry land, a railway say: x, d, compass bearing, half length. */ crossings?: [number, number, number, number][]; /** Land inside the course that is out of bounds: metres in from its edge, negative outside. */ shut?(x: number, d: number): number;
  grow(g: Garden): void; house: House | null;
}
/** How deep a pot bunker is, and how far in from its edge its wall ends. A small one is shallower, so that there is a floor to stand on. */
export const POT = { deep: 1.3, wall: 0.5 };
export type Course = ReturnType<typeof makeCourse>;

// ---------------------------------------------------------------- centre lines
/** A strip of ground with a height along it: a hole, or the way to the next one. */
export interface Strip { hole: number | null; x: number[]; d: number[]; h: number[]; y: number[]; tilt: number[]; step: number; length: number; flat: number; walk: number }
const keyed = (k: [number, number][], a: number): number => {
  if (a <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (a <= k[i][0]) return lerp(k[i - 1][1], k[i][1], (a - k[i - 1][0]) / (k[i][0] - k[i - 1][0]));
  return k[k.length - 1][1];
};
/** Rounds the corners off a profile without moving its ends much. */
const relax = (v: number[], r: number, passes = 2): number[] => {
  for (let p = 0; p < passes; p++) v = v.map((_, i) => { const n = Math.min(r, i, v.length - 1 - i); let s = 0; for (let k = -n; k <= n; k++) s += v[i + k]; return s / (2 * n + 1); });
  return v;
};
const STEP = 4;
/** Carries on past both ends of a hole so tees and greens sit on proper ground. */
const LEAD = 28;
/** Points of the cart path are this far apart. */ export const LAY = 3;

const wrap = (deg: number) => (deg > 180 ? deg - 360 : deg);
const grid = (v: number) => Math.round(v * 100) / 100;
/** Nearest tenth of a millimetre: a ball is played from exactly where it stopped. */
const exact = (v: number) => Math.round(v * 1e4) / 1e4;
const turnTo = (from: number, to: number) => ((((to - from) % 360) + 540) % 360) - 180;
/** A hole drawn along surveyed points, with the corners rounded as a mower would. */
function surveyed(h: HoleSpec, k0: number): Strip {
  const p = h.line!, way = (a: number): Spot2 => { let at = 0; for (let k = 0; k < p.length - 1; k++) { const l = Math.hypot(p[k + 1][0] - p[k][0], p[k + 1][1] - p[k][1]); if (a <= at + l || k === p.length - 2) { const t = (a - at) / l; return { x: lerp(p[k][0], p[k + 1][0], t), d: lerp(p[k][1], p[k + 1][1], t) }; } at += l; } return { x: p[0][0], d: p[0][1] }; };
  const n = Math.round((h.length + LEAD * 2) / STEP), step = (h.length + LEAD * 2) / n, pts = Array.from({ length: n + 1 }, (_, i) => way(i * step - LEAD)), x = relax(pts.map((q) => q.x), 9), d = relax(pts.map((q) => q.d), 9), hd: number[] = [];
  for (let i = 0; i <= n; i++) { const a = Math.max(0, i - 1), b = Math.min(n, i + 1), to = Math.atan2(x[b] - x[a], d[b] - d[a]) / DEG; hd.push(i ? hd[i - 1] + turnTo(hd[i - 1], to) : to); }
  return { hole: k0, x, d, h: hd, y: relax(pts.map((_, i) => keyed(h.climb ?? [[0, 0]], i * step - LEAD)), 5), tilt: relax(pts.map((_, i) => keyed(h.tilt ?? [[0, 0]], i * step - LEAD)), 4), step, length: h.length + LEAD * 2, flat: 26, walk: 42 };
}

export function makeCourse(plan: Plan) {
const land = plan.land, WALK = plan.walk ?? 42;
if (land) { // where golf is played nothing is steeper than a bank; the cliffs over the sea stay as they are
  const lines = plan.holes.filter((h) => h.line).flatMap((h) => h.line!.slice(1).map((q, k) => [...h.line![k], ...q] as const)), wet = (x: number, d: number) => { let m = 1; for (const r of [9, 18, 26]) for (let k = 0; k < 12; k++) if (raw(x + Math.cos(k * 0.5236) * r, d + Math.sin(k * 0.5236) * r) < SEA + 1.5) m = Math.min(m, r === 9 ? 0 : r === 18 ? 0.35 : 0.8); return m; }, raw = land.height;
  land.ease((x, d) => { let off = Infinity; for (const [ax, ad, bx, bd] of lines) { const ux = bx - ax, ud = bd - ad, t = clamp(((x - ax) * ux + (d - ad) * ud) / (ux * ux + ud * ud), -0.08, 1.08); off = Math.min(off, Math.hypot(x - ax - ux * t, d - ad - ud * t)); if (off < 20) break; } const w = 1 - smoothstep(30, 56, off); return w <= 0 ? 0 : plan.site === 1 ? w * wet(x, d) : w; }, 0.3);
}
const HOLES = plan.holes, house = plan.house, away = (x: number, d: number) => (house ? Math.hypot(x - house.x, d - house.d) : Infinity);
function strip(h: HoleSpec, k0: number): Strip {
  if (h.line) { const c = surveyed(h, k0); if (land) c.y = relax(c.x.map((x, i) => land.height(x, c.d[i])), 2); c.walk = WALK; return c; }
  const n = Math.round((h.length + LEAD * 2) / STEP), step = (h.length + LEAD * 2) / n, x: number[] = [], d: number[] = [], hd: number[] = [], y: number[] = [], tilt: number[] = [];
  const turned = (a: number) => { let t = 0, at = 0; for (const [l, b] of h.bends) { t += b * clamp((a - at) / l, 0, 1); at += l; } return h.heading + t; };
  let px = h.start[0] - Math.sin(h.heading * DEG) * LEAD, pd = h.start[1] - Math.cos(h.heading * DEG) * LEAD;
  for (let i = 0; i <= n; i++) {
    const a = i * step - LEAD; x.push(px); d.push(pd); hd.push(turned(a)); y.push(keyed(h.climb!, a)); tilt.push(keyed(h.tilt!, a));
    const m = turned(a + step / 2) * DEG; px += Math.sin(m) * step; pd += Math.cos(m) * step;
  }
  return { hole: k0, x, d, h: hd, y: relax(y, 5), tilt: relax(tilt, 4), step, length: h.length + LEAD * 2, flat: 26, walk: 42 };
}
const holeStrips = HOLES.map((h, i) => strip(h, i));
/** World position of a point described along a hole. */
function onHole(i: number, a: number, s: number): Spot2 {
  const c = holeStrips[i], u = clamp((a + LEAD) / c.step, 0, c.x.length - 1.0001), k = Math.floor(u), f = u - k, h = lerp(c.h[k], c.h[k + 1], f) * DEG;
  return { x: lerp(c.x[k], c.x[k + 1], f) + Math.cos(h) * s, d: lerp(c.d[k], c.d[k + 1], f) - Math.sin(h) * s };
}
const headingAt = (i: number, a: number) => { const c = holeStrips[i], u = clamp((a + LEAD) / c.step, 0, c.x.length - 1.0001), k = Math.floor(u); return lerp(c.h[k], c.h[k + 1], u - k); };
const heightAt = (c: Strip, u: number) => { const k = clamp(Math.floor(u), 0, c.y.length - 2); return lerp(c.y[k], c.y[k + 1], u - k); };

/** The walk or drive from one place to another, as a smooth strip. */
function link(pts: Spot2[], y0: number, y1: number): Strip {
  const x: number[] = [], d: number[] = [], y: number[] = [], h: number[] = [], tilt: number[] = [], dense: Spot2[] = [];
  const at = (i: number) => pts[clamp(i, 0, pts.length - 1)];
  for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < 24; k++) {
    const t = k / 24, f = (a: number, b: number, c: number, e: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - e) * t * t + (3 * b - a - 3 * c + e) * t * t * t);
    dense.push({ x: f(at(i - 1).x, at(i).x, at(i + 1).x, at(i + 2).x), d: f(at(i - 1).d, at(i).d, at(i + 1).d, at(i + 2).d) });
  }
  dense.push(pts[pts.length - 1]);
  let total = 0; for (let i = 1; i < dense.length; i++) total += Math.hypot(dense[i].x - dense[i - 1].x, dense[i].d - dense[i - 1].d);
  const n = Math.max(3, Math.round(total / STEP)), step = total / n;
  let i = 1, run = 0;
  for (let k = 0; k <= n; k++) {
    const want = k * step;
    for (;;) { const l = Math.hypot(dense[i].x - dense[i - 1].x, dense[i].d - dense[i - 1].d); if (run + l >= want || i === dense.length - 1) { const f = l ? clamp((want - run) / l, 0, 1) : 0; x.push(lerp(dense[i - 1].x, dense[i].x, f)); d.push(lerp(dense[i - 1].d, dense[i].d, f)); break; } run += l; i++; }
    y.push(lerp(y0, y1, smoothstep(0, 1, k / n))); tilt.push(0);
  }
  for (let k = 0; k <= n; k++) { const p = Math.max(0, k - 1), q = Math.min(n, k + 1); h.push(Math.atan2(x[q] - x[p], d[q] - d[p]) / DEG); }
  return { hole: null, x, d, h, y, tilt, step, length: total, flat: 4, walk: 7 };
}

// Cart paths: beside each hole, then on to the next tee. Each is one continuous line.
const PATH_SIDE = plan.pathSide ?? 31;
const pathOf = (i: number): Spot2[] => {
  const h = HOLES[i], out: Spot2[] = [], par3 = h.par === 3, side = (a: number) => h.path * (lerp(9, h.pathAt ?? (par3 ? 29 : PATH_SIDE), smoothstep(-6, 40, a)) - 3 * smoothstep(h.length - 60, h.length, a) + 1.8 * Math.sin(a * 0.018 + i) + (h.pathOut ? h.pathOut[2] * Math.exp(-(((a - h.pathOut[0]) / h.pathOut[1]) ** 2)) : 0));
  for (let a = h.pathFrom ?? -8; a <= h.length + 2; a += 6) out.push(onHole(i, a, side(a)));
  return out;
};
const holePaths = HOLES.map((_, i) => pathOf(i));
/** How far along a hole a point is, roughly. */
const placeOff = (i: number, q: Spot2) => { const c = holeStrips[i]; let best = Infinity, at = 0; c.x.forEach((x, k) => { const o = (x - q.x) ** 2 + (c.d[k] - q.d) ** 2; if (o < best) { best = o; at = k; } }); return at * c.step - LEAD + 14; };
const links: Strip[] = [];
/** The rough route. It is eased into the line that is actually paved further down, once the hazards are known. */
const routes: Spot2[][] = HOLES.map((_, i) => {
  const lane = plan.lanes?.[i]; if (lane) { const on = Array.from({ length: lane.length / 2 }, (_, k) => ({ x: lane[k * 2], d: lane[k * 2 + 1] })), next = plan.lanes![(i + 1) % HOLES.length]; const on2 = on.filter((q, k) => k % 3 === 0 && placeOff(i, q) > HOLES[i].length); links.push(link([...on2, ...on.slice(-2)], 0, 0)); on.push({ x: next[0], d: next[1] }); const l = links[i]; l.y = l.x.map((x, k) => land!.height(x, l.d[k])); return on; }
  const from = holePaths[i][holePaths[i].length - 1], loop = plan.loops.find((l) => i >= l.from && i <= l.to)!, next = i === loop.to ? loop.from : i + 1, to = holePaths[next][0];
  const out = onHole(i, HOLES[i].length + 25, HOLES[i].path * 28), into = onHole(next, -25, HOLES[next].path * 7);
  const l = link(Math.hypot(from.x - to.x, from.d - to.d) < 45 ? [from, to] : [from, out, into, to], heightAt(holeStrips[i], (HOLES[i].length + LEAD) / holeStrips[i].step), heightAt(holeStrips[next], 0)); if (land) l.y = l.x.map((x, k) => land.height(x, l.d[k]));
  links.push(l);
  return [...holePaths[i], ...l.x.map((x, k) => ({ x, d: l.d[k] })).slice(1, -1), to];
});
const STRIPS: Strip[] = [...holeStrips, ...links];

// ---------------------------------------------------------------- lookup
const [X0, X1, D0, D1] = plan.box, CELL = 16, NX = Math.ceil((X1 - X0) / CELL), ND = Math.ceil((D1 - D0) / CELL), REACH = 74;
/** For every cell, the stretch of each strip that could be the closest part of it. */
const cells: Near[][] = Array.from({ length: NX * ND }, () => []);
STRIPS.forEach((c, si) => {
  const reach = c.hole === null ? 34 : REACH, best = new Map<number, number>(), hits: [number, number, number][] = [];
  for (let k = 0; k < c.x.length - 1; k++) {
    const mx = (c.x[k] + c.x[k + 1]) / 2, md = (c.d[k] + c.d[k + 1]) / 2, R = reach + CELL;
    for (let i = Math.max(0, Math.floor((mx - R - X0) / CELL)); i <= Math.min(NX - 1, Math.floor((mx + R - X0) / CELL)); i++) for (let j = Math.max(0, Math.floor((md - R - D0) / CELL)); j <= Math.min(ND - 1, Math.floor((md + R - D0) / CELL)); j++) {
      const q = Math.hypot(X0 + (i + 0.5) * CELL - mx, D0 + (j + 0.5) * CELL - md); if (q > R) continue;
      const key = j * NX + i; hits.push([key, k, q]); best.set(key, Math.min(best.get(key) ?? Infinity, q));
    }
  }
  const span = new Map<number, Near>();
  for (const [key, k, q] of hits) if (q <= best.get(key)! + CELL * 1.5 + STEP) { const n = span.get(key); if (n) { n.from = Math.min(n.from, k); n.to = Math.max(n.to, k); } else { const m = { strip: si, from: k, to: k }; span.set(key, m); cells[key].push(m); } }
});
const cellAt = (x: number, d: number): Near[] => { const i = Math.floor((x - X0) / CELL), j = Math.floor((d - D0) / CELL); return i < 0 || j < 0 || i >= NX || j >= ND ? EMPTY : cells[j * NX + i]; };
const EMPTY: Near[] = [];

function along(n: Near, x: number, d: number): Along {
  const c = STRIPS[n.strip]; let best = Infinity, u = 0, side = 0;
  for (let k = n.from; k <= n.to; k++) {
    const ax = c.x[k], ad = c.d[k], bx = c.x[k + 1] - ax, bd = c.d[k + 1] - ad, l2 = bx * bx + bd * bd, t = clamp(((x - ax) * bx + (d - ad) * bd) / l2, 0, 1);
    const ox = x - ax - bx * t, od = d - ad - bd * t, q = ox * ox + od * od;
    if (q < best) { best = q; u = k + t; side = ox * bd - od * bx; }
  }
  const off = Math.sqrt(best); return { strip: c, u, s: side < 0 ? -off : off, off };
}
/** Where a point lies on a hole, in the golfer's own terms. */
function placeOn(i: number, x: number, z: number): { a: number; s: number; off: number } {
  const c = holeStrips[i], r = along({ strip: i, from: 0, to: c.x.length - 2 }, x, -z); return { a: r.u * c.step - LEAD, s: r.s, off: r.off };
}

// ---------------------------------------------------------------- the shore
/** Metres outside a closed outline, negative inside. */
const outline = (pts: Spot2[], x: number, d: number): number => {
  let best = Infinity, inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const p = pts[j], q = pts[i], bx = q.x - p.x, bd = q.d - p.d, t = clamp(((x - p.x) * bx + (d - p.d) * bd) / (bx * bx + bd * bd || 1), 0, 1);
    best = Math.min(best, Math.hypot(x - p.x - bx * t, d - p.d - bd * t)); if (q.d > d !== p.d > d && x < ((p.x - q.x) * (d - q.d)) / (p.d - q.d) + q.x) inside = !inside;
  }
  return inside ? -best : best;
};
const { coast: COAST, cape: CAPE } = plan.shore(onHole);
const capeSdf = (x: number, d: number) => outline(CAPE, x, d);
const shoreCells = new Cells<[Spot2, Spot2]>(16), BANK = plan.bank ?? 13;
for (let k = 0; k < COAST.length - 1; k++) { const p = COAST[k], q = COAST[k + 1]; shoreCells.add([p, q], (p.x + q.x) / 2, (p.d + q.d) / 2, Math.hypot(p.x - q.x, p.d - q.d) / 2 + 60); }
/** Metres inland from the waterline of the last holes, negative out at sea. Only known within 60 metres of it. */
function shoreAt(x: number, d: number): number {
  let best = Infinity, side = 1;
  for (const [p, q] of shoreCells.at(x, d)) {
    const bx = q.x - p.x, bd = q.d - p.d, u = ((x - p.x) * bx + (d - p.d) * bd) / (bx * bx + bd * bd || 1), t = clamp(u, 0, 1), ox = x - p.x - bx * t, od = d - p.d - bd * t, far = Math.hypot(ox, od), s = ox * bd - od * bx;
    // At a corner two stretches tie; the one it lies more squarely off knows which side it is on.
    if (far < best - 1e-6 || (far < best + 1e-6 && Math.abs(s) / Math.hypot(bx, bd) > far * 0.5 && u >= 0 && u <= 1)) { best = far; side = s >= 0 ? 1 : -1; }
  }
  if (best === Infinity) return Infinity;
  return (land && best > 2 ? (land.height(x, d) > SEA ? 1 : -1) : side) * best;
}

/** Heights of the surrounding country: drifts between the holes, up to the mountain in the east and down to the sea. */
const COARSE = 20, CX = Math.ceil((X1 - X0) / COARSE) + 1, CD = Math.ceil((D1 - D0) / COARSE) + 1, country = new Float32Array(CX * CD), afloat = new Float32Array(CX * CD);
if (!land) for (let j = 0; j < CD; j++) for (let i = 0; i < CX; i++) {
  const x = X0 + i * COARSE, d = D0 + j * COARSE; let w = 0, v = 0;
  for (const c of holeStrips) for (let k = 0; k < c.x.length; k += 5) { const q = (x - c.x[k]) ** 2 + (d - c.d[k]) ** 2 + 500, g = 1 / (q * q); w += g; v += g * c.y[k]; }
  country[j * CX + i] = v / w; afloat[j * CX + i] = capeSdf(x, d);
}

// ---------------------------------------------------------------- features
/** The oval closest to an outline: for drawings, and for anything that only needs its size. */
const oval = (s: Shape): Ellipse & { line: number[] } => {
  const l = s.line, n = l.length / 2; let mx = 0, md = 0; for (let k = 0; k < l.length; k += 2) { mx += l[k] / n; md += l[k + 1] / n; } let a = 0, b = 0, c = 0; for (let k = 0; k < l.length; k += 2) { const x = l[k] - mx, d = l[k + 1] - md; a += (x * x) / n; b += (d * d) / n; c += (x * d) / n; }
  const rot = Math.atan2(2 * c, a - b) / 2, m = (a + b) / 2, q = Math.hypot((a - b) / 2, c); return { x: mx, d: md, rx: Math.sqrt(2 * (m + q)), rd: Math.sqrt(2 * Math.max(0.5, m - q)), rot, line: l };
};
const greenShapes = plan.shapes?.greens.map((l) => shape(l, 0.5)), sandShapes = plan.shapes?.sands.map(([hole, l]) => ({ hole, s: shape(l, 0.5) })), mown = plan.shapes?.fairways.map(([l, ...holes]) => shape(l, 1, holes));
const greens: (Ellipse & { hd: number; level: number; i: number; s?: Shape; line?: number[] })[] = HOLES.map((h, i) => { if (greenShapes) { const s = greenShapes[i], o = oval(s); return { ...o, hd: headingAt(i, h.length) * DEG, level: land!.height(o.x, o.d) + (h.green.lift ?? 0.25), i, s }; } const p = onHole(i, h.length, 0); return { x: p.x, d: p.d, rx: h.green.rx, rd: h.green.rd, rot: h.green.rot - headingAt(i, h.length) * DEG, hd: headingAt(i, h.length) * DEG, level: heightAt(holeStrips[i], (h.length + LEAD) / holeStrips[i].step) + (h.green.lift ?? 0.3), i }; });
/** Which way each green falls, in percent: toward the golfer, and to the right. Surveyed land says it itself, eased where no ball would stay. */
const RAW: [number, number][] = [];
const FALLS: [number, number][] = greens.map((g, i) => {
  const own = HOLES[i].green.slope; if ((own && !greenShapes) || !land) return own ?? [2, 0]; let up = 0, over = 0, n = 0; const s = Math.sin(g.hd), c = Math.cos(g.hd), r = Math.min(g.rx, g.rd) * 0.9;
  for (let k = 0; k < 12; k++) { const a = (k / 6) * Math.PI, u = Math.cos(a) * r, v = Math.sin(a) * r, h = land.height(g.x + u * c + v * s, g.d - u * s + v * c); up += h * v; over += h * u; n += v * v; }
  const back = (up / n) * 100, side = (-over / n) * 100; RAW[i] = [back, side]; const steep = Math.hypot(back, side), k = steep > 1.4 ? (1.4 + 2.1 * (1 - Math.exp((1.4 - steep) / 3))) / steep : 1; return [back * k, side * k];
});
const PINS: Target[] = HOLES.map((h, i) => { const g = greens[i], p = g.s ? { x: g.x + h.green.pin[0], d: g.d + h.green.pin[1] } : onHole(i, h.length + h.green.pin[1], h.green.pin[0]); return { id: `h${h.n}`, distance: i + 1, x: p.x, d: p.d, rx: g.rx, rd: g.rd, rot: g.rot, color: plan.flag ?? '#e4573d', stick: 2.6 }; });
const GREENS: Ellipse[] = greens;
/** A tee is set on the ground it lies on, not on a stand. */
function bed(t: { x: number; d: number; hd: number }): number { let y = 0; for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) y += base(t.x + (Math.cos(t.hd) * u + Math.sin(t.hd) * v) * 4.5, t.d + (Math.cos(t.hd) * v - Math.sin(t.hd) * u) * 4.5) / 9; return y + (land ? 0.3 : 0.4); }
/** Ground that hid the target from a tee, taken down until it does not: from the tee, which way, how far, and the height of the eye and of the target. */
const cuts: { x: number; d: number; s: number; c: number; far: number; y0: number; y1: number }[] = [];
const TEES: Pad[] = HOLES.flatMap((h, i) => ([['blue', h.length], ['white', h.tees[0]], ['red', h.tees[1]]] as const).map(([tee, l]) => {
  const [far, aside] = typeof l === 'number' ? [l, 0] : l, a = h.length - far, p = onHole(i, a, aside); const hd = headingAt(i, a) * DEG; const t = { x: p.x, d: p.d, hd, level: 0, hole: i, tee }; t.level = bed(t); return t;
}));
HOLES.forEach((h, i) => { // what stands between each back tee and the flag of a par three, or the landing of a good drive
  const t = TEES[i * 3], q = h.par === 3 ? PINS[i] : onHole(i, 200, 0), far = Math.hypot(q.x - t.x, q.d - t.d), s = (q.x - t.x) / far, c = (q.d - t.d) / far, y0 = t.level + 1.6, y1 = (h.par === 3 ? greens[i].level : lie(q.x, q.d)) + 1; let over = -9;
  for (let a = 6; a < far - 10; a += 2) over = Math.max(over, lie(t.x + s * a, t.d + c * a) - lerp(y0, y1, a / far)); if (over > -0.6) cuts.push({ x: t.x, d: t.d, s, c, far, y0, y1 });
});
for (const t of TEES) if (cuts.length) t.level = bed(t);
const SANDS: (Ellipse & { hole: number; line?: number[] })[] = sandShapes ? sandShapes.map(({ hole, s }) => ({ ...oval(s), hole })) : HOLES.flatMap((h, i) => [...h.bunkers.map((b) => { const p = onHole(i, b.a, b.s); return { x: p.x, d: p.d, rx: b.rx, rd: b.rd, rot: (b.rot ?? 0) - headingAt(i, b.a) * DEG, hole: i }; }), ...(h.sands ?? []).map(([x, d, rx, rd, rot]) => ({ x, d, rx, rd, rot, hole: i }))]);

/** The ground before anything is cut into it, at a node: used to set water levels. */
const POOLS: Pool[] = HOLES.flatMap((h, i) => h.water.map((w) => {
  const pts = w.pts.map(([a, s, r]) => { const p = onHole(i, a, s); return { ...p, r, y: base(p.x, p.d) - (w.drop ?? (w.kind === 'lake' ? 0.7 : 0.85)) }; });
  if (w.kind === 'lake') { const y = Math.min(...pts.map((p) => p.y)); for (const p of pts) p.y = y; }
  return { kind: w.kind, hole: i, pts };
}));
for (const [kind, hole, v] of plan.waters ?? []) {
  if (kind === 'lake') { const s = shape(v, 1), l = s.line; let y = Infinity; for (let k = 0; k < l.length; k += 8) y = Math.min(y, land!.height(l[k], l[k + 1])); const p = { x: s.x, d: s.d, r: Math.max(s.x1 - s.x0, s.d1 - s.d0) / 2, y: y - 0.15 }; POOLS.push({ kind, hole, pts: [p, { ...p, x: p.x + 0.01 }], shape: s }); continue; }
  const pts = Array.from({ length: v.length / 3 }, (_, k) => ({ x: v[k * 3], d: v[k * 3 + 1], r: v[k * 3 + 2], y: land!.height(v[k * 3], v[k * 3 + 1]) - 0.3 })), down = pts[0].y > pts[pts.length - 1].y; if (!down) pts.reverse();
  for (let k = 1; k < pts.length; k++) pts[k].y = Math.min(pts[k].y, pts[k - 1].y); const soft = relax(pts.map((p) => p.y), 3); pts.forEach((p, k) => { p.y = Math.min(p.y, soft[k]); }); // water never runs uphill
  POOLS.push({ kind, hole, pts });
}

/** How far outside a tee's rounded edge a point is. */
const padSdf = (t: Pad, x: number, d: number) => {
  const c = Math.cos(t.hd), s = Math.sin(t.hd), u = (x - t.x) * c - (d - t.d) * s, v = (x - t.x) * s + (d - t.d) * c, r = 1.4, qx = Math.abs(u) - TEE_WIDTH + r, qd = Math.abs(v) - TEE_DEPTH + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qd, 0)) + Math.min(Math.max(qx, qd), 0) - r;
};
/**
 * The paved line: one loop round each nine in long, easy curves, bent clear of greens, tees, sand and lakes.
 * It is graded too: `y` is its own height, level from side to side and smooth along its length.
 */

/** How far off the line of a bridge, and how far along it from its middle. */
const across = ([x, d, hd]: readonly number[], px: number, pd: number): [number, number] => { const s = Math.sin(hd * DEG), c = Math.cos(hd * DEG); return [(px - x) * c - (pd - d) * s, (px - x) * s + (pd - d) * c]; };
/** Whether the path is up on a bridge here, with nothing of it on the ground below. */
const aloft = (x: number, d: number, more = 0) => (plan.crossings ?? []).some((c) => { const [u, v] = across(c, x, d); return Math.abs(u) < 5 && Math.abs(v) < c[3] + more; });
const CLIMB = 0.14;
/** Gives the line its height, smooth along its length, and cuts it into one piece per hole. */
function grade(p: Spot2[], from: number[]): PathLine[] {
  const n = p.length;
  let y = p.map((q) => { for (const c of plan.crossings ?? []) { const [u, v] = across(c, q.x, q.d); if (Math.abs(u) < 5 && Math.abs(v) < c[3]) { const s = Math.sin(c[2] * DEG) * c[3], k = Math.cos(c[2] * DEG) * c[3]; return lerp(base(c[0] - s, c[1] - k), base(c[0] + s, c[1] + k), (v / c[3] + 1) / 2); } } return base(q.x, q.d); }); const mate = plan.lanes ? p.map((q, i) => { let b = -1, m = 25; for (let j = 0; j < n; j++) { const o = p[j], u = o.x - q.x; if (u > 5 || u < -5) continue; const w = o.d - q.d, e = u * u + w * w; if (e >= m || Math.min(Math.abs(i - j), n - Math.abs(i - j)) < 6) continue; m = e; b = j; } return b; }) : [];
  for (let k = 0; k < 24; k++) { y = y.map((v, i) => (y[(i + n - 1) % n] + v + y[(i + 1) % n]) / 3); if (mate.length) y = y.map((v, i) => (mate[i] < 0 ? v : (v + y[mate[i]]) / 2)); } // where the way out and the way back share the road, they share its height
  // Hills too steep for a cart are eased: the crest is cut and the foot filled until no stretch climbs more than one in seven.
  for (let k = 0; k < 600; k++) { let over = false; for (let i = 0; i < n; i++) { const j = (i + 1) % n, l = Math.hypot(p[j].x - p[i].x, p[j].d - p[i].d) * CLIMB, e = y[j] - y[i]; if (Math.abs(e) > l + 0.002) { const c = (e - Math.sign(e) * l) / 2; y[i] += c; y[j] -= c; over = true; } } if (!over) break; }
  return from.map((_, i) => ({ pts: Array.from({ length: (i + 1 < from.length ? from[i + 1] : n) - from[i] + 1 }, (_, k) => { const j = (from[i] + k) % n; return { ...p[j], y: y[j] }; }) }));
}
function pave(routes: Spot2[][], ease: number): PathLine[] {
  const p: Spot2[] = [], from: number[] = [];
  for (const r of routes) {
    from.push(p.length); let carry = 0;
    for (let k = 0; k < r.length - 1; k++) { const a = r[k], b = r[k + 1], l = Math.hypot(b.x - a.x, b.d - a.d); let t = carry; for (; t < l; t += LAY) p.push({ x: lerp(a.x, b.x, t / l), d: lerp(a.d, b.d, t / l) }); carry = t - l; }
  }
  if (plan.lanes) { // already routed over the easiest ground: only the corners are left to round off
    const n = p.length; for (let pass = 0; pass < 5; pass++) { const was = p.map((q) => ({ ...q })); for (let i = 0; i < n; i++) { const a = was[(i + n - 1) % n], b = was[(i + 1) % n]; p[i].x += ((a.x + b.x) / 2 - p[i].x) * 0.8; p[i].d += ((a.d + b.d) / 2 - p[i].d) * 0.8; }
      if (pass > 1) for (const q of p) for (const t of TEES) { if (Math.abs(q.x - t.x) > 16 || Math.abs(q.d - t.d) > 16) continue; const s = padSdf(t, q.x, q.d) - PATH_HALF - 1.1; if (s >= 0) continue; const gx = padSdf(t, q.x + 0.2, q.d) - s - PATH_HALF - 1.1, gd = padSdf(t, q.x, q.d + 0.2) - s - PATH_HALF - 1.1, l = Math.hypot(gx, gd) || 1; q.x -= (gx / l) * s; q.d -= (gd / l) * s; } }
    return grade(p, from);
  }
  const n = p.length, hard = new Cells<(x: number, d: number) => number>(24), put = (f: (x: number, d: number) => number, x: number, d: number, r: number) => hard.add(f, x, d, r + 10);
  for (const g of greens) put((x, d) => ellipseSdf(g, x, d) - 7, g.x, g.d, 20); for (const t of TEES) put((x, d) => padSdf(t, x, d) - 4, t.x, t.d, 12); for (const b of SANDS) put((x, d) => ellipseSdf(b, x, d) - 3.6, b.x, b.d, 14);
  if (plan.keepOff) for (let k = 0; k < COAST.length - 1; k++) { const p = COAST[k], q = COAST[k + 1]; put((x, d) => shoreAt(x, d) - plan.keepOff!, (p.x + q.x) / 2, (p.d + q.d) / 2, Math.hypot(p.x - q.x, p.d - q.d) / 2 + plan.keepOff + 6); }
  for (const l of POOLS) if (l.kind === 'lake') l.pts.slice(1).forEach((q, k) => { const o = l.pts[k], bx = q.x - o.x, bd = q.d - o.d; put((x, d) => { const t = clamp(((x - o.x) * bx + (d - o.d) * bd) / (bx * bx + bd * bd), 0, 1); return Math.hypot(x - o.x - bx * t, d - o.d - bd * t) - lerp(o.r, q.r, t) - 4.5; }, (o.x + q.x) / 2, (o.d + q.d) / 2, Math.hypot(bx, bd) / 2 + Math.max(o.r, q.r)); });
  for (let pass = 0; pass < 106 + ease; pass++) {
    const was = p.map((q) => ({ ...q }));
    for (let i = 0; i < n; i++) {
      const a = was[(i + n - 1) % n], b = was[(i + 1) % n], q = p[i]; q.x += ((a.x + b.x) / 2 - q.x) * 0.8; q.d += ((a.d + b.d) / 2 - q.d) * 0.8;
      if (pass < 106) for (const f of hard.at(q.x, q.d)) { const s = f(q.x, q.d); if (s >= 0) continue; const gx = f(q.x + 0.2, q.d) - s, gd = f(q.x, q.d + 0.2) - s, l = Math.hypot(gx, gd) || 1; q.x -= (gx / l) * s; q.d -= (gd / l) * s; }
    }
  }
  return grade(p, from);
}
/** The path beside each hole and on to the next, then a short way across between the two loops at the clubhouse. */
const PATHS: PathLine[] = (() => {
  const loops = plan.loops.map((l) => pave(routes.slice(l.from, l.to + 1), l.ease)), out = loops.flat(); return house && loops.length > 1 ? [...out, plan.across!(loops[0], loops[1])] : out;
})();

const near = { green: new Cells<(typeof greens)[number]>(16), tee: new Cells<Pad>(16), sand: new Cells<Ellipse>(16), pit: new Cells<Shape>(16), mown: new Cells<Shape>(32), pool: new Cells<{ pool: Pool; k: number }>(16), path: new Cells<[Spot2 & { y: number }, Spot2 & { y: number }]>(16), trunk: new Cells<Palm>(8), solid: new Cells<Solid>(8), bridge: new Cells<Bridge>(16) };
for (const g of greens) near.green.add(g, g.x, g.d, g.s ? Math.max(g.s.x1 - g.s.x0, g.s.d1 - g.s.d0) * 0.6 + 22 : 34);
for (const { s } of sandShapes ?? []) near.pit.add(s, s.x, s.d, Math.max(s.x1 - s.x0, s.d1 - s.d0) / 2 + 14);
for (const s of mown ?? []) near.mown.add(s, s.x, s.d, Math.max(s.x1 - s.x0, s.d1 - s.d0) / 2 + 14);
const greenEdge = (g: (typeof greens)[number], x: number, d: number) => (g.s ? g.s.sdf(x, d) : ellipseSdf(g, x, d, 0.09));
for (const t of TEES) near.tee.add(t, t.x, t.d, 26);
if (!sandShapes) for (const b of SANDS) near.sand.add(b, b.x, b.d, Math.max(b.rx, b.rd) + 15);
for (const pool of POOLS) for (let k = 0; k < pool.pts.length - 1; k++) { const p = pool.pts[k], q = pool.pts[k + 1]; near.pool.add({ pool, k }, (p.x + q.x) / 2, (p.d + q.d) / 2, Math.hypot(p.x - q.x, p.d - q.d) / 2 + Math.max(p.r, q.r) + 14); }
for (const l of PATHS) for (let k = 0; k < l.pts.length - 1; k++) { const p = l.pts[k], q = l.pts[k + 1]; if (plan.crossings && aloft((p.x + q.x) / 2, (p.d + q.d) / 2)) continue; near.path.add([p, q], (p.x + q.x) / 2, (p.d + q.d) / 2, Math.hypot(p.x - q.x, p.d - q.d) / 2 + (land ? 13 : 8)); }

const FAR = 14;
function greenSdf(x: number, d: number): number { let m = FAR; for (const g of near.green.at(x, d)) m = Math.min(m, greenEdge(g, x, d)); return m; }
function bunkerSdf(x: number, d: number): number { let m = FAR; for (const s of near.pit.at(x, d)) m = Math.min(m, s.sdf(x, d)); for (const b of near.sand.at(x, d)) m = Math.min(m, ellipseSdf(b, x, d, 0.24)); return m; }
function teeSdf(x: number, d: number): number { let m = FAR; for (const t of near.tee.at(x, d)) m = Math.min(m, padSdf(t, x, d)); return m; }
let graded = 0; // height of the path at the point last asked about
function pathSdf(x: number, d: number): number {
  let m = FAR, sum = 0, all = 0;
  for (const [p, q] of near.path.at(x, d)) { const bx = q.x - p.x, bd = q.d - p.d, t = clamp(((x - p.x) * bx + (d - p.d) * bd) / (bx * bx + bd * bd || 1), 0, 1), s = Math.hypot(x - p.x - bx * t, d - p.d - bd * t) - PATH_HALF; if (s < m) { m = s; graded = lerp(p.y, q.y, t); } if (land) { const w = 1 / (Math.max(0, s + PATH_HALF) + 0.4) ** 5; sum += w * lerp(p.y, q.y, t); all += w; } }
  if (all) graded = sum / all; // no step where two paths meet
  return m;
}
/** Nearest water: signed distance to its bank, its level there, and how big it is. */
function poolAt(x: number, d: number): { sdf: number; level: number; r: number; creek: boolean } | null {
  let best: { sdf: number; level: number; r: number; creek: boolean } | null = null;
  for (const { pool, k } of near.pool.at(x, d)) {
    const p = pool.pts[k], q = pool.pts[k + 1], bx = q.x - p.x, bd = q.d - p.d, t = clamp(((x - p.x) * bx + (d - p.d) * bd) / (bx * bx + bd * bd), 0, 1), r = lerp(p.r, q.r, t), creek = pool.kind === 'creek';
    const sdf = pool.shape ? pool.shape.sdf(x, d) : Math.hypot(x - p.x - bx * t, d - p.d - bd * t) - r + noise2(x * 0.09, d * 0.09) * (creek ? 0.5 : 1.8);
    if (!best || sdf < best.sdf) best = { sdf, level: lerp(p.y, q.y, t), r, creek };
  }
  return best;
}
function fairwayOf(i: number, a: number, s: number, x: number, d: number): number {
  const f = HOLES[i].fairway, L = HOLES[i].length, g = Math.hypot(a - L, s) - 15 + noise2(x * 0.09, d * 0.09) * 1.5; // apron around every green
  if (!f) return g;
  const hw = f[1] + Math.sin(a * 0.031 + i) * 2 + Math.sin(a * 0.073 + i * 2) * 1.2 - 3.5 * smoothstep(L - 90, L - 20, a) + noise2(x * 0.08, d * 0.08) * 0.8;
  const m = 7, qa = Math.max(f[0] + m - a, a - (L + 4)), qs = Math.abs(s) - hw + m; // rounded ends
  return Math.min(g, Math.hypot(Math.max(qa, 0), Math.max(qs, 0)) + Math.min(Math.max(qa, qs), 0) - m);
}
/** Mown grass stops this far short of the sea, and wherever the ground is too steep to mow. */ const SHORN = 9, STEEP = 0.4;
const wildSide = (x: number, d: number) => Math.max(SHORN - shoreAt(x, d), land ? (land.steep(x, d) - STEEP) * 30 : -FAR);
/** Mown outlines, and a collar of short grass round every green. */
function mownSdf(x: number, d: number): number { let m = Math.min(FAR, greenSdf(x, d) - 2.2); for (const s of near.mown.at(x, d)) m = Math.min(m, s.sdf(x, d)); return m; }
function fairwaySdf(x: number, d: number): number {
  let m = mown ? mownSdf(x, d) : FAR;
  if (!mown) for (const n of cellAt(x, d)) { const i = STRIPS[n.strip].hole; if (i === null) continue; const r = along(n, x, d); if (r.off < 40) m = Math.min(m, fairwayOf(i, r.u * r.strip.step - LEAD, r.s, x, d)); }
  return m < 12 && plan.site ? Math.max(m, wildSide(x, d)) : m;
}
/** Closed land takes back what the holes beside it would claim; the bridges over it stay open. */
const closed = (x: number, d: number) => { const s = plan.shut ? plan.shut(x, d) : -99; return s > -30 && !(plan.crossings ?? []).some((c) => { const [u, v] = across(c, x, d); return Math.abs(u) < BRIDGE_HALF_WIDTH && Math.abs(v) < c[3] + 4; }) ? s : -99; };
/** The hole or holes each mapped fairway is played on: those whose line runs along it, not ones that only pass by or tee off beside it. */
const played = new Map((mown ?? []).map((s) => { const runs = HOLES.map((h, i) => { let n = 0; for (let a = 0; a <= h.length; a += 4) { const p = onHole(i, a, 0); if (s.sdf(p.x, p.d) < 0) n++; } return n; }), most = Math.max(...runs); return [s, most ? runs.map((n) => n >= Math.min(most * 0.4, 20)) : null] as const; }));
/** What the turf needs to know from the hole it belongs to, for the price of one search. `across` is how far it lies from that hole's line, which the mower follows. */
function layout(x: number, d: number): { fairway: number; edge: number; across: number } {
  let f = FAR, e = Infinity, m = Infinity, s = 0, own: readonly boolean[] | null = null, inside = 14; if (mown) for (const q of near.mown.at(x, d)) { const v = q.sdf(x, d); if (v < inside) { inside = v; own = played.get(q)!; } }
  for (const n of cellAt(x, d)) {
    const r = along(n, x, d), i = r.strip.hole; e = Math.min(e, r.off - r.strip.walk); if (i === null) continue;
    const cut = !mown && r.off < 40 ? fairwayOf(i, r.u * r.strip.step - LEAD, r.s, x, d) : FAR; f = Math.min(f, cut);
    // Mown ground goes by the hole it was mown for, anything else by the closest.
    const rank = (own && !own[i] ? 1e6 : 0) + (cut < 0 ? cut - 1e6 : r.off); if (rank < m) { m = rank; s = r.s; }
  }
  if (mown) f = mownSdf(x, d);
  if (f < 12 && plan.site) f = Math.max(f, wildSide(x, d));
  if (plan.lanes && e > -5) { const w = pathSdf(x, d); if (w < FAR) e = Math.min(e, w - 6); }
  return { fairway: f, edge: Math.max(Math.min(e, away(x, d) - 34), closed(x, d)), across: s };
}
/** Metres beyond the playable corridor of the closest hole or path; negative inside. */
function edgeOf(x: number, d: number): number {
  let m = Infinity;
  for (const n of cellAt(x, d)) { const r = along(n, x, d); m = Math.min(m, r.off - r.strip.walk); }
  if (plan.lanes && m > -5) { const w = pathSdf(x, d); if (w < FAR) m = Math.min(m, w - 6); } // the road between holes is part of the course
  return Math.max(Math.min(m, away(x, d) - 34), closed(x, d));
}

// ---------------------------------------------------------------- the land
/**
 * How far out a green, a tee or a bunker is worked into the ground round it: the more it stands above or below its surroundings,
 * the longer the slope, so that nothing ends in a wall. `soft` is the steepest it should get.
 */
const skirtOf = (ring: { x: number; d: number }[], level: (p: Spot2) => number, least: number, most: number, soft = 0.3): number => {
  let m = 0; for (const p of ring) { if (shoreAt(p.x, p.d) < 12 || (land && land.steep(p.x, p.d) > 0.75) || (poolAt(p.x, p.d)?.sdf ?? 9) < 3) continue; m = Math.max(m, Math.abs(level(p) - base(p.x, p.d))); }
  return clamp((m * 1.5) / soft, least, most);
};
const greenSkirt = greens.map((g) => skirtOf(Array.from({ length: 16 }, (_, k) => { const a = k * 0.3927; let r = 3; while (r < 34 && greenEdge(g, g.x + Math.cos(a) * r, g.d + Math.sin(a) * r) < 9) r += 1; return { x: g.x + Math.cos(a) * r, d: g.d + Math.sin(a) * r }; }), () => g.level, g.s ? 9 : 7, g.s ? 14 : 20));
const teeSkirt = new Map(TEES.map((t) => [t, skirtOf(Array.from({ length: 12 }, (_, k) => ({ x: t.x + Math.cos(k * 0.5236) * 13, d: t.d + Math.sin(k * 0.5236) * 13 })), () => t.level, 6, 17)]));
/** Bunkers are dug into a shelf that is close to level, whatever the slope they lie on. */
interface Shelf { s: (x: number, d: number) => number; x: number; d: number; y: number; gx: number; gd: number; skirt: number }
const shelves = new Cells<Shelf>(16);
function wild(x: number, d: number): number {
  if (land) return land.height(x, d);
  const u = clamp((x - X0) / COARSE, 0, CX - 1.001), v = clamp((d - D0) / COARSE, 0, CD - 1.001), i = Math.floor(u), j = Math.floor(v), fu = smoothstep(0, 1, u - i), fv = smoothstep(0, 1, v - j), at = (a: number, b: number) => country[b * CX + a], sunk = (a: number, b: number) => afloat[b * CX + a];
  return plan.wild!(x, d, lerp(lerp(at(i, j), at(i + 1, j), fu), lerp(at(i, j + 1), at(i + 1, j + 1), fu), fv), lerp(lerp(sunk(i, j), sunk(i + 1, j), u - i), lerp(sunk(i, j + 1), sunk(i + 1, j + 1), u - i), v - j));
}
/** Ground shaped by the holes and paths, before tees, greens, water and sand are cut in. */
function seen(x: number, d: number, h: number): number {
  for (const k of cuts) {
    const u = x - k.x, v = d - k.d, a = u * k.s + v * k.c; if (a < 0 || a > k.far) continue; const o = Math.abs(u * k.c - v * k.s), core = 9 + a * 0.05; if (o > core + 24) continue;
    const over = h - (lerp(k.y0, k.y1, a / k.far) - 0.7); if (over <= -1) continue; const soft = over > 1 ? over : (over + 1) ** 2 / 4; h -= soft * (1 - smoothstep(core, core + 24, o)) * smoothstep(0, 14, a) * (1 - smoothstep(k.far - 14, k.far, a));
  }
  return h;
}
function base(x: number, d: number): number { const h = lie(x, d); return cuts.length ? seen(x, d, h) : h; }
function lie(x: number, d: number): number {
  if (land) return land.height(x, d) + noise2(x * 0.11, d * 0.11) * 0.1;
  let sum = 0, weight = 0, left = 1, calm = 0;
  for (const n of cellAt(x, d)) {
    const r = along(n, x, d), c = r.strip, w = 1 - smoothstep(c.flat, c.flat + (c.hole === null ? 22 : 40), r.off); if (w <= 0) continue;
    const k = Math.min(Math.floor(r.u), c.tilt.length - 2), t = lerp(c.tilt[k], c.tilt[k + 1], r.u - k), side = clamp(r.s, -48, 48), g = w * w * (c.hole === null ? 0.35 : 1);
    sum += g * (heightAt(c, r.u) - side * t * 0.01); weight += g; left *= 1 - w; if (c.hole !== null) calm = Math.max(calm, w);
  }
  const q = away(x, d); if (house && q < 60) { const w = 1 - smoothstep(26, 60, q), g = w * w * 1.5; sum += g * house.level; weight += g; left *= 1 - w; }
  // Soft mounds in the open keep the fairways from looking graded flat.
  const roll = fbm2(x * 0.03, d * 0.03) * 1.3 * calm + noise2(x * 0.11, d * 0.11) * 0.16 * calm;
  if (left <= 0.0005) return sum / weight + roll;
  const nat = wild(x, d); return weight ? lerp(sum / weight, nat, left) + roll : nat;
}

/** What the survey says a green does besides falling one way: its shelves and hollows, softened enough to putt on. */
const swell = (g: (typeof greens)[number], u: number, v: number, x: number, d: number) => { const [back, side] = RAW[g.i], w = land!.height(x, d) - land!.height(g.x, g.d) - (v * back - u * side) * 0.01; return SWELL * Math.tanh((w * 0.6) / SWELL); }, SWELL = 0.3;
function groundHeight(x: number, z: number): number { return dug(x, -z, shaped(x, z)); }
/** Everything but the bunkers. */
function shaped(x: number, z: number): number {
  const d = -z; let h = base(x, d), wall = 0;
  const w = poolAt(x, d);
  if (w) {
    const bank = w.creek ? 5 : 10;
    // The bed falls away at once only where the planks stand; past their end the bank slopes as it does elsewhere.
    if (w.sdf < bank) { wall = plan.walls && !w.creek ? plan.walls(x, d) : 0; h = lerp(w.level + 0.35 + 0.25 * wall, h, smoothstep(0, bank, w.sdf)); h -= lerp((w.creek ? 1.1 : 2.4) * smoothstep(0.3, w.creek ? -1.6 : -5, w.sdf), 2.4 * smoothstep(-0.6, -0.72, w.sdf), smoothstep(0.45, 0.7, wall)); }
  }
  // The shore: a low bank down to a strip of sand, then the sea bed.
  const c = shoreAt(x, d); if (land) { if (c < 20) h = c > 0 ? Math.min(h, 0.05 + 0.4 * c + 0.14 * Math.max(0, c - 2.5) ** 2) : Math.min(h, 0.14 * Math.max(c, -40) - 0.1); } // a ledge of sand at the foot of every cliff
  else if (c < BANK) { const sand = c > 0 ? 1.25 * smoothstep(0, 5, c) : 0.14 * Math.max(c, -40) - 0.1; h = c > 0 ? lerp(SEA + sand, h, smoothstep(2.5, BANK, c)) : Math.min(h, SEA + sand); }
  let pad = 1;
  const way = pathSdf(x, d), bench = graded;
  const pads = near.tee.at(x, d), /** Long slopes stop short of water and of the shore. */ dry = (w ? smoothstep(-1, 6, w.sdf) : 1) * (c < 16 ? smoothstep(4, 16, c) : 1);
  for (const t of pads) { const s = padSdf(t, x, d), wide = teeSkirt.get(t)!; if (s < wide) { let hold = Math.max(1 - smoothstep(0.3, 6, s), (1 - smoothstep(0.3, wide, s)) * dry); for (const o of pads) if (o !== t) hold *= lerp(1, smoothstep(0.3, 2.2, padSdf(o, x, d)), smoothstep(-0.2, 0.3, s)); h = lerp(h, t.level, hold); // two tees close together leave each other flat
    pad = Math.min(pad, land ? smoothstep(0, clamp(s + way - 0.2, 0.6, 3.6), s) : smoothstep(0.1, 1.2, s)); } } // the bank between a tee and the path takes all the room there is, so its top is never a sharp step
  // A level bench cut for the path, giving way to tee platforms and to the water's edge.
  if (way < (land ? 11 : 5)) h = lerp(h, bench, (1 - (land ? smoothstep(2.4, 11, way) : smoothstep(0.3, 5, way))) * pad * (w ? smoothstep(0.2, land ? 1.7 : 3, w.sdf) : 1) * (c < 9 ? smoothstep(3, 9, c) : 1));
  const lawn = house ? house.levelled(x, z) : 0; if (lawn > 0) h = lerp(h, house!.ground, lawn);
  for (const g of near.green.at(x, d)) {
    const s = greenEdge(g, x, d), out = g.s ? 9 : 7, wide = greenSkirt[g.i]; if (s >= wide) continue;
    /** Links greens run right to the lip of a burn, which keeps its walls. */ const brim = plan.pots && w?.creek ? Math.max(1 - smoothstep(0, 1, s), smoothstep(-0.1, 1.1, w.sdf)) : wall ? lerp(1, smoothstep(-0.1, 1.1, w!.sdf), wall) : 1;
    const u = (x - g.x) * Math.cos(g.hd) - (d - g.d) * Math.sin(g.hd), v = (x - g.x) * Math.sin(g.hd) + (d - g.d) * Math.cos(g.hd);
    /** The slope round a green gives way to a tee or a path beside it. */ const give = Math.max(1 - smoothstep(0.4, 2, s), (pads.length ? smoothstep(0, 5, teeSdf(x, d)) : 1) * smoothstep(0.2, 4, way));
    // Falls toward the player, a little to one side, with a soft swale.
    h = lerp(g.level + (v * FALLS[g.i][0] - u * FALLS[g.i][1]) * 0.01 + (g.s ? swell(g, u, v, x, d) : noise2(x * 0.11 + g.i * 5, d * 0.11) * 0.075), h, 1 - Math.max(1 - smoothstep(0.4, out, s), (1 - smoothstep(0.4, wide, s)) * dry) * give * brim);
    if (land && way < 4) h = lerp(h, bench, (1 - smoothstep(0.3, 4, way)) * pad * smoothstep(1, 3, s));
  }
  return h;
}
function dug(x: number, d: number, h: number): number {
  if (plan.pots) { // the floor of a pot is one flat piece, whatever lies round it
    let own: Shelf | null = null; for (const f of shelves.at(x, d)) { const s = f.s(x, d); if (s < 0) own = f; else if (s < f.skirt) h = lerp(h, f.y + (x - f.x) * f.gx + (d - f.d) * f.gd, (1 - smoothstep(0, f.skirt, s)) * smoothstep(0.4, 4, greenSdf(x, d)) * smoothstep(0.3, 3, teeSdf(x, d)) * smoothstep(1.2, 5, pathSdf(x, d))); }
    if (own) { const s = own.s(x, d), k = smoothstep(0, -POT.wall, s); return lerp(h, own.y + (x - own.x) * own.gx + (d - own.d) * own.gd, k) - (POT.deep - 0.32 * clamp((s + 2.3) / 1.8, 0, 1) ** 2) * k; }
    const b = bunkerSdf(x, d); return b < 1.4 ? h + 0.1 * smoothstep(1.4, 0.4, b) : h;
  }
  for (const f of shelves.at(x, d)) { const s = f.s(x, d); if (s >= f.skirt) continue; const g = greenSdf(x, d), t = teeSdf(x, d), p = pathSdf(x, d); h = lerp(h, f.y + (x - f.x) * f.gx + (d - f.d) * f.gd, (1 - smoothstep(-0.5, f.skirt, s)) * smoothstep(0.4, 4, g) * smoothstep(0.3, 3, t) * smoothstep(1.2, 5, p)); }
  const b = bunkerSdf(x, d);
  if (b < 1.6) { h -= (plan.dig ?? 1.15) * smoothstep(0.1, -2.4, b); h += 0.26 * smoothstep(1.6, 0.35, b) * smoothstep(-0.5, 0.2, b); }
  return h;
}
/** Sand beside a lake takes its level from the land, not from the bed of the lake. */
const rimOf = (x: number, d: number) => { const w = poolAt(x, d); return w && w.sdf < 1.5 ? w.level + 0.7 : shaped(x, -d); };
for (const b of sandShapes ? sandShapes.map(({ s }) => ({ s: s.sdf.bind(s) as Shelf['s'], x: s.x, d: s.d, r: Math.max(s.x1 - s.x0, s.d1 - s.d0) / 2 })) : SANDS.map((b) => ({ s: ((x, d) => ellipseSdf(b, x, d, 0.24)) as Shelf['s'], x: b.x, d: b.d, r: Math.max(b.rx, b.rd) }))) {
  // The lie of the land round its rim, as a plane.
  const rim: { u: number; v: number; h: number }[] = []; for (let k = 0; k < 24; k++) { const a = k * 0.2618; let r = b.r + 3; while (r > 0.5 && b.s(b.x + Math.cos(a) * r, b.d + Math.sin(a) * r) > 0.9) r -= 0.4; const u = Math.cos(a) * r, v = Math.sin(a) * r; rim.push({ u, v, h: plan.walls ? rimOf(b.x + u, b.d + v) : shaped(b.x + u, -(b.d + v)) }); }
  let mu = 0, mv = 0, mh = 0; for (const p of rim) { mu += p.u / 24; mv += p.v / 24; mh += p.h / 24; } let uu = 1e-6, vv = 1e-6, uv = 0, uh = 0, vh = 0; for (const p of rim) { const u = p.u - mu, v = p.v - mv, h = p.h - mh; uu += u * u; vv += v * v; uv += u * v; uh += u * h; vh += v * h; }
  const det = uu * vv - uv * uv || 1; let gx = (uh * vv - vh * uv) / det, gd = (vh * uu - uh * uv) / det; const steep = Math.hypot(gx, gd), most = plan.pots ? 0.025 : 0.09, k = steep > most ? most / steep : 1; gx *= k; gd *= k;
  let off = 0; for (const p of rim) off = Math.max(off, Math.abs(p.h - mh - (p.u - mu) * gx - (p.v - mv) * gd)); if (off < 0.25 && !plan.pots) continue; const skirt = plan.pots ? 3 : clamp(off * 4.5, 3, 13);
  shelves.add({ s: b.s, x: b.x + mu, d: b.d + mv, y: mh, gx, gd, skirt }, b.x, b.d, b.r + skirt + 1);
}
function groundNormal(x: number, z: number): Vec3 {
  const e = 0.12, nx = groundHeight(x - e, z) - groundHeight(x + e, z), nz = groundHeight(x, z - e) - groundHeight(x, z + e), ny = 2 * e, l = Math.sqrt(nx * nx + ny * ny + nz * nz);
  return { x: nx / l, y: ny / l, z: nz / l };
}
function waterLevelAt(x: number, z: number): number { const w = poolAt(x, -z); return w && w.sdf < 3 ? w.level : SEA; }
function surfaceAt(x: number, z: number): Surface {
  const d = -z, w = poolAt(x, d);
  if (w && w.sdf < 0.6 && groundHeight(x, z) < w.level) return 'water';
  const c = shoreAt(x, d); if (c < 6) { const h = groundHeight(x, z); if (h < SEA) return 'water'; if (h < SEA + 1.5) return 'beach'; }
  if (land && c < 60 && groundHeight(x, z) < SEA + 2.3) return 'beach';
  if (teeSdf(x, d) < 0) return 'tee';
  if (bunkerSdf(x, d) < 0) return 'sand';
  if (greenSdf(x, d) < 0) return 'green';
  if (pathSdf(x, d) < 0) return 'path';
  if (fairwaySdf(x, d) < 0) return 'fairway';
  if (edgeOf(x, d) < -8) return 'rough';
  const h = groundHeight(x, z); return h < SEA ? 'water' : h < SEA + 1.8 ? 'beach' : 'jungle';
}

// ---------------------------------------------------------------- bridges
const BRIDGES: Bridge[] = [];
for (const l of PATHS) {
  let from = -1; const pts: Spot2[] = [];
  for (let k = 0; k < l.pts.length - 1; k++) for (let j = 0; j < 6; j++) pts.push({ x: lerp(l.pts[k].x, l.pts[k + 1].x, j / 6), d: lerp(l.pts[k].d, l.pts[k + 1].d, j / 6) });
  for (const [k, p] of pts.entries()) {
    const wet = (poolAt(p.x, p.d)?.sdf ?? 9) < 0.8;
    if (wet && from < 0) from = k;
    if (!wet && from >= 0) {
      const a = pts[Math.max(0, from - 2)], b = pts[Math.min(pts.length - 1, k + 1)], half = Math.hypot(a.x - b.x, a.d - b.d) / 2;
      // Where two paths share one crossing, one bridge carries both.
      const mx = (a.x + b.x) / 2, md = (a.d + b.d) / 2; if (BRIDGES.some((o) => Math.hypot(o.x - mx, o.d - md) < 1.4)) { from = -1; continue; }
      BRIDGES.push({ x: (a.x + b.x) / 2, d: (a.d + b.d) / 2, hd: Math.atan2(b.x - a.x, b.d - a.d), half, y0: groundHeight(a.x, -a.d) + 0.06, y1: groundHeight(b.x, -b.d) + 0.06 });
      from = -1;
    }
  }
}
for (const [x, d, hd, half, foot] of plan.spans ?? []) { const s = Math.sin(hd * DEG) * half, c = Math.cos(hd * DEG) * half; BRIDGES.push({ x, d, hd: hd * DEG, half, foot, y0: groundHeight(x - s, c - d) + 0.04, y1: groundHeight(x + s, -c - d) + 0.04 }); }
for (const [x, d, hd, half] of plan.crossings ?? []) { const s = Math.sin(hd * DEG) * (half + 0.4), c = Math.cos(hd * DEG) * (half + 0.4); BRIDGES.push({ x, d, hd: hd * DEG, half, y0: groundHeight(x - s, c - d) + 0.03, y1: groundHeight(x + s, -c - d) + 0.03 }); }
for (const b of BRIDGES) near.bridge.add(b, b.x, b.d, b.half + 3);
const onBridge = (b: Bridge, x: number, d: number): number | null => {
  const s = Math.sin(b.hd), c = Math.cos(b.hd), v = (x - b.x) * s + (d - b.d) * c, u = (x - b.x) * c - (d - b.d) * s;
  return Math.abs(v) <= b.half && Math.abs(u) <= (b.foot ?? BRIDGE_HALF_WIDTH) ? lerp(b.y0, b.y1, (v + b.half) / (2 * b.half)) + (plan.arch ?? 0.28) * Math.max(0, 1 - (v / b.half) ** 2) : null;
};

// ---------------------------------------------------------------- the forest
const TREES: Tree[] = [];
const BUSHES: Bush[] = [];
const bushCells = new Cells<Bush>(6);
plan.grow({ HOLES, POOLS, TREES, BUSHES, bushCells, links, greens, onHole, headingAt, groundHeight, greenSdf, teeSdf, bunkerSdf, pathSdf, fairwaySdf, poolAt, edgeOf, shoreAt });
/** The view from every tee stays open: a tree of one hole, or of the one beside it, may not stand between a tee and where its drive is meant to go. */
const lanes = HOLES.map((_, i) => { const t = teeSpot(i, 2), a = lineOfPlay(i, t.x, t.z) * DEG; return { x: t.x, z: t.z, s: Math.sin(a), c: -Math.cos(a), far: Math.min(212, Math.hypot(PINS[i].x - t.x, PINS[i].d + t.z)) }; });
{
  const inView = (t: Tree) => { const r = t.crown ?? 2, x = t.x + t.leanX, z = t.z + t.leanZ; return lanes.some((l) => { const u = x - l.x, v = z - l.z, along = u * l.s + v * l.c, side = Math.abs(v * l.s - u * l.c); return along > -2 && along < l.far && side - r < Math.min(14, 5.5 + along * 0.055); }); };
  // Nor may one stand in the middle of a hole on the way to the green, apart from those of its own that are meant to.
  const spine = HOLES.map((h, i) => { const pts: Spot2[] = []; for (let a = 60; a < h.length - 8; a += 5) pts.push(onHole(i, a, 0)); return pts; }), inTheWay = (t: Tree) => spine.some((pts) => pts.some((p) => Math.hypot(t.x + t.leanX - p.x, t.z + t.leanZ + p.d) < (t.crown ?? 2) + 4));
  let n = 0; for (const t of TREES) if (!inView(t) && !inTheWay(t)) TREES[n++] = t; TREES.length = n;
  // Flowers close in front of a tee stay low enough to drive over.
  const tall = (b: Bush) => lanes.some((l) => { const u = b.x - l.x, v = b.z - l.z, along = u * l.s + v * l.c, side = Math.abs(v * l.s - u * l.c); return along > -1 && along < 60 && side - b.s < 4.5 + along * 0.06 && b.y + b.h > groundHeight(l.x, l.z) + 0.35 + along * 0.045; });
  n = 0; for (const b of BUSHES) if (!tall(b)) BUSHES[n++] = b; if (n < BUSHES.length) { BUSHES.length = n; bushCells.clear(); for (const b of BUSHES) bushCells.add(b, b.x, -b.z, b.s + 0.3); }
}
// Room for a house built later: what stood there goes, and everything else stays as it was.
if (house?.clears) { const keep = <T>(l: T[], ok: (o: T) => boolean) => { let n = 0; for (const o of l) if (ok(o)) l[n++] = o; l.length = n; }; keep(TREES, (t) => !house.clears!(t.x, t.z, t.crown ?? 2)); keep(BUSHES, (b) => house.levelled(b.x, b.z) < 0.9); bushCells.clear(); for (const b of BUSHES) bushCells.add(b, b.x, -b.z, b.s + 0.3); }
for (const t of TREES) near.trunk.add(t, t.x + t.leanX / 2, t.z + t.leanZ / 2, (t.crown ?? 1) + Math.hypot(t.leanX, t.leanZ) / 2 + 0.6);
const inBush = (b: Bush, x: number, z: number) => Math.hypot(b.x - x, b.z - z) < b.s * 0.85;

// ---------------------------------------------------------------- solid things
const solid = (s: Solid) => near.solid.add(s, s.x, s.z, s.hx + s.hz + s.r + 2.6);
for (const p of PINS) solid(post(p.x, -p.d, 0.02, 3));
/** Sign beside each blue tee, clear of the swing. */
const SIGNS: Stand[] = HOLES.map((h, i) => { // beside the tee on ground that is flat from post to post, off the path, out of the plants and not over an edge
  let best = { x: 0, d: 0, v: Infinity }; const t = TEES[i * 3], c = Math.cos(t.hd), sn = Math.sin(t.hd);
  for (const a of [3, 5, 1, 7, -1, -3, 9]) for (const s of [-h.path || 1, h.path || -1]) for (const o of [1.7, 2.4, 3.2, 4.2, 5.4]) {
    const p = onHole(i, a, s * (TEE_WIDTH + o)), hs = [-0.75, 0, 0.75].map((u) => groundHeight(p.x + c * u, -(p.d - sn * u))), lean = Math.max(...hs) - Math.min(...hs), w = poolAt(p.x, p.d);
    const v = lean * 14 + Math.abs(hs[1] - t.level) * 2.5 + (pathSdf(p.x, p.d) < 1.3 ? 50 : 0) + (bunkerSdf(p.x, p.d) < 1.5 || (w && w.sdf < 1.5) ? 30 : 0) + (shoreAt(p.x, p.d) < 7 ? 20 : 0) + (near.trunk.at(p.x, -p.d).some((k) => Math.hypot(k.x - p.x, k.z + p.d) < 1.5) ? 20 : 0) + (bushCells.at(p.x, p.d).some((k) => Math.hypot(k.x - p.x, k.z + p.d) < k.s + 0.8) ? 6 : 0) + o * 0.15 + Math.abs(a - 3) * 0.12 + (i % 9 === 0 && s * plan.park(i) > 0 ? 25 : 0) /* carts set off from that side */ + (TEES.some((q) => q !== t && padSdf(q, p.x, p.d) < 1) ? 30 : 0);
    if (v < best.v) best = { ...p, v };
  }
  return { x: best.x, z: -best.d, yaw: headingAt(i, 0) };
});
for (const s of SIGNS) solid(box(s.x, s.z, 0.75, 0.12, 9, -s.yaw * DEG));
/** Scoreboards, facing the green from the nearest clear ground beside or behind it. */
const BOARDS: Stand[] = (plan.boards ?? []).flatMap((i) => {
  const g = greens[i]; let best: Stand | null = null, v = Infinity;
  for (let r = 24; r < 48; r += 2) for (let k = 0; k < 24; k++) {
    const x = g.x + Math.cos(k * 0.262) * r, d = g.d + Math.sin(k * 0.262) * r, away = Math.cos(Math.atan2(x - g.x, d - g.d) - g.hd), score = r - away * 12; if (score > v || away < -0.35 || lanes.some((l) => { const u = x - l.x, w = -d - l.z, along = u * l.s + w * l.c; return along > 0 && along < 150 && Math.abs(w * l.s - u * l.c) < 9 + along * 0.1; })) continue;
    const yaw = Math.atan2(x - g.x, d - g.d), ends = [-3.6, 0, 3.6].map((u) => ({ x: x + Math.cos(yaw) * u, d: d - Math.sin(yaw) * u })), hs = ends.map((e) => groundHeight(e.x, -e.d));
    if (Math.max(...hs) - Math.min(...hs) > 0.7 || ends.some((e) => fairwaySdf(e.x, e.d) < 3 || greenSdf(e.x, e.d) < 10 || teeSdf(e.x, e.d) < 8 || pathSdf(e.x, e.d) < 3 || bunkerSdf(e.x, e.d) < 2 || (poolAt(e.x, e.d)?.sdf ?? 9) < 2 || TREES.some((t) => Math.hypot(t.x - e.x, t.z + e.d) < 2.6) || BUSHES.some((b) => Math.hypot(b.x - e.x, b.z + e.d) < 1.6))) continue;
    v = score; best = { x, z: -d, yaw: yaw / DEG };
  }
  return best ? [best] : [];
});
for (const s of BOARDS) solid(box(s.x, s.z, 3.3, 0.2, 9, -s.yaw * DEG));
for (const s of house?.solids ?? []) solid(s);
/**
 * Floodlights, placed as on a real course lit for the evening: masts stand in the rough between the fairway and the trees, on
 * alternate sides about every 50 metres and turned in and up the hole, so light never comes straight from behind the target.
 * Two more look across each green, and one lights each tee from behind the golfer's shoulder.
 */
const FLOODS: Flood[] = [];
{
  /** Where the carts of the first tees wait, and the way ahead of them. */ const drives = plan.site ? [0, 9].flatMap((h) => Array.from({ length: 50 }, (_, k) => { const p = onHole(h, -20 + (k % 10) * 3.2, 11 * plan.park(h)), a = (HOLES[h].heading - 42 * plan.park(h)) * DEG, o = Math.floor(k / 10) * 2.5; return { x: p.x + Math.sin(a) * o, d: p.d + Math.cos(a) * o }; })) : [];
  const free = (x: number, d: number) => {
    const w = poolAt(x, d);
    return fairwaySdf(x, d) > 1.6 && greenSdf(x, d) > 4.5 && teeSdf(x, d) > 2.6 && bunkerSdf(x, d) > 1.4 && pathSdf(x, d) > 1 && (!w || w.sdf > 1.4) && edgeOf(x, d) < 6 && shoreAt(x, d) > 4 && !house?.inView(x, -d) && (house?.levelled(x, -d) ?? 0) < 0.5 && !drives.some((p) => Math.hypot(p.x - x, p.d - d) < 2)
      && !TREES.some((t) => Math.abs(t.x - x) < 2.2 && Math.abs(t.z + d) < 2.2) && !SIGNS.some((s) => Math.hypot(s.x - x, s.z + d) < 3) && !BOARDS.some((s) => Math.hypot(s.x - x, s.z + d) < 8) && !FLOODS.some((f) => Math.hypot(f.x - x, f.z + d) < 19);
  };
  HOLES.forEach((h, i) => {
    const L = h.length, wide = h.fairway ? h.fairway[1] : 11;
    /** The nearest free spot to where a mast is wanted, looking at a point on the hole. */
    const mast = (a: number, side: number, out: number, at: [number, number]) => {
      for (let o = 0; o < 15; o += 0.8) for (const da of [0, 3, -3, 6, -6, 9, -9]) { const p = onHole(i, a + da, side * (out + o)); if (!free(p.x, p.d)) continue; const q = onHole(i, ...at); FLOODS.push({ x: p.x, z: -p.d, y: groundHeight(p.x, -p.d), h: 15, yaw: Math.atan2(q.x - p.x, q.d - p.d) / DEG }); return true; }
      return false;
    };
    mast(-4, -h.path || 1, TEE_WIDTH + 3, [16, 0]);
    for (const s of [-1, 1]) mast(L - 13, s, 17, [L + 1, 0]);
    if (plan.site >= 2 && h.par === 5) for (const s of [-1, 1]) mast(L - 30, s, 14, [L - 14, 0]);
    let side: number = h.path || 1; for (let a = 44; a < L - 42; a += 44) { if (!mast(a, side, wide + 2.4, [a + 12, 0])) { if (!mast(a, -side, wide + 2.4, [a + 12, 0]) && plan.site >= 2) for (const [da, s] of [[14, side], [-14, side], [14, -side], [-14, -side]]) if (mast(a + da, s, wide + 2.4, [a + (da > 0 ? -2 : 10), 0])) break; } side = -side; }
  });
}
if (plan.site >= 2) HOLES.forEach((h, i) => { // whatever the pines left in the dark gets a mast of its own
  for (let a = 0; a <= h.length; a += 8) { const p = onHole(i, a, 0); if (litAt(FLOODS, p.x, -p.d) > 0.11) continue; let best: { x: number; d: number } | null = null, m = 40;
    for (let r = 9; r < 40 && !best; r += 1) for (let k = 0; k < 32; k++) { const x = p.x + Math.cos(k * 0.196) * r, d = p.d + Math.sin(k * 0.196) * r, w = poolAt(x, d); if (r < m && fairwaySdf(x, d) > 1 && greenSdf(x, d) > 4 && teeSdf(x, d) > 2.6 && bunkerSdf(x, d) > 1 && pathSdf(x, d) > 1 && (!w || w.sdf > 1.4) && !TREES.some((t) => Math.hypot(t.x - x, t.z + d) < 1.4)) { m = r; best = { x, d }; } }
    if (!best) { const near = [...FLOODS].sort((a, b) => Math.hypot(a.x - p.x, a.z + p.d) - Math.hypot(b.x - p.x, b.z + p.d)); for (const f of near.slice(0, 2)) f.far = 1.5; } else FLOODS.push({ x: best.x, z: -best.d, y: groundHeight(best.x, -best.d), h: 15, yaw: Math.atan2(p.x - best.x, p.d - best.d) / DEG }); } });
if (plan.site) {
  // The first course sets the standard: every tee and the whole of every green well lit, and no lamp inside a tree.
  HOLES.forEach((_, i) => { const t = teeSpot(i, 1), pin = PINS[i], spots = [{ x: t.x, d: -t.z }, ...Array.from({ length: 9 }, (_, k) => { const o = k ? 7 : 0; return { x: pin.x + Math.cos(k * 0.785) * o, d: pin.d + Math.sin(k * 0.785) * o }; }).filter((p) => greenSdf(p.x, p.d) < 1)];
    for (const p of spots) { if (litAt(FLOODS, p.x, -p.d) > 0.6) continue; let best: { x: number; d: number } | null = null;
      for (let r = 10; r < 34 && !best; r += 1.5) for (let k = 0; k < 24 && !best; k++) { const x = p.x + Math.cos(k * 0.2618 + i) * r, d = p.d + Math.sin(k * 0.2618 + i) * r, w = poolAt(x, d); if (fairwaySdf(x, d) > 1.6 && greenSdf(x, d) > 4 && teeSdf(x, d) > 2.6 && bunkerSdf(x, d) > 1.2 && pathSdf(x, d) > 1 && shoreAt(x, d) > 4 && (!w || w.sdf > 1.4) && !house?.inView(x, -d) && !SIGNS.some((q) => Math.hypot(q.x - x, q.z + d) < 3) && !FLOODS.some((f) => Math.hypot(f.x - x, f.z + d) < 6)) best = { x, d }; }
      if (best) FLOODS.push({ x: best.x, z: -best.d, y: groundHeight(best.x, -best.d), h: 15, yaw: Math.atan2(p.x - best.x, p.d - best.d) / DEG });
      // Water or sand all round it: the masts that are there get stronger lamps.
      if (litAt(FLOODS, p.x, -p.d) < 0.5) for (const f of [...FLOODS].sort((a, b) => Math.hypot(a.x - p.x, a.z + p.d) - Math.hypot(b.x - p.x, b.z + p.d)).slice(0, 2)) f.far = Math.max(f.far ?? 1, 1.35); } });
  const hides = (t: Tree) => FLOODS.some((f) => { const r = t.crown ?? 2, top = f.y + f.h - t.y - t.height; return Math.hypot(t.x - f.x, t.z - f.z) < 1.4 || (Math.hypot(t.x + t.leanX - f.x, t.z + t.leanZ - f.z) < r + 0.8 && top > -r * 1.1 && top < r * 1.9); });
  let n = 0; for (const t of TREES) if (!hides(t)) TREES[n++] = t; TREES.length = n; near.trunk.clear(); for (const t of TREES) near.trunk.add(t, t.x + t.leanX / 2, t.z + t.leanZ / 2, (t.crown ?? 1) + Math.hypot(t.leanX, t.leanZ) / 2 + 0.6);
}
for (const t of TREES) solid(post(t.x, t.z, (t.r ?? 0.2) + 0.04, 99));
for (const f of FLOODS) solid(post(f.x, f.z, MAST_RADIUS, 99));

// ---------------------------------------------------------------- playing it
/** Where player `i` tees up. Each has their own patch, so friends can play side by side. */
function teeSpot(hole: number, i: number): { x: number; z: number } {
  const p = onHole(hole, MARKERS.ahead - 0.7 - Math.floor(i / 5) * 1.1, -3.8 + (i % 5) * 1.9); return { x: grid(p.x), z: grid(-p.d) };
}
const blue = (hole: number) => TEES[hole * 3];
const TEE_BACK = TWO_CLUBS - MARKERS.ahead;
/** Right of the middle of the tee, and ahead of it toward the hole. */
const onTee = (hole: number, x: number, z: number) => { const t = blue(hole), c = Math.cos(t.hd), s = Math.sin(t.hd); return { u: (x - t.x) * c - (-z - t.d) * s, v: (x - t.x) * s + (-z - t.d) * c }; };
/** Whether a ball may be teed here: between the markers and behind them, on the tee. */
function teeOk(hole: number, x: number, z: number): boolean { const { u, v } = onTee(hole, x, z); return Math.abs(u) <= MARKERS.side + 0.01 && v <= MARKERS.ahead + 0.01 && v >= -TEE_BACK - 0.01; }
/** The closest place to (x, z) where a ball may be teed. */
function nearestTee(hole: number, x: number, z: number): { x: number; z: number } {
  const t = blue(hole), p = onTee(hole, x, z), u = clamp(p.u, 0.1 - MARKERS.side, MARKERS.side - 0.1), v = clamp(p.v, 0.1 - TEE_BACK, MARKERS.ahead - 0.1), c = Math.cos(t.hd), s = Math.sin(t.hd);
  return { x: grid(t.x + u * c + v * s), z: grid(-(t.d - u * s + v * c)) };
}
/** Direction to aim from here: at the flag if it is in range, otherwise at the middle of the fairway ahead. Degrees. */
function lineOfPlay(hole: number, x: number, z: number): number {
  const pin = PINS[hole], L = HOLES[hole].length, at = placeOn(hole, x, z);
  const t = Math.hypot(pin.x - x, pin.d + z) < 215 || at.a > L - 190 ? pin : onHole(hole, Math.min(at.a + 205, L), 0);
  return Math.atan2(t.x - x, t.d + z) / DEG;
}
const playable = (u: number, v: number, moved: boolean, drop: boolean): boolean => {
  const s = surfaceAt(u, v);
  if (s === 'water' || edgeOf(u, -v) > (moved ? -1.5 : -0.05) || (drop && (s === 'sand' || s === 'green')) || groundNormal(u, v).y < (moved ? 0.9 : 0.68)) return false; // played as it lies, on a steep bank too
  const w = poolAt(u, -v); if (drop && ((w && w.sdf < 1.2) || shoreAt(u, -v) < 5)) return false;
  return COURSE.deck(u, v) === null && !near.solid.at(u, v).some((o) => clearance(o, u, v).gap < 0.45);
};
/** A fair place to play from: never in water, in a tree or on a bank too steep to stand on. Searches outward, never nearer the hole. */
function fairLie(hole: number, x: number, z: number, drop = false): { x: number; z: number } {
  const pin = PINS[hole], far = Math.hypot(pin.x - x, pin.d + z), ok = (u: number, v: number, moved = true) => playable(u, v, moved, drop);
  if (ok(x, z, drop) || (!drop && greenSdf(x, -z) < 0)) return { x: exact(x), z: exact(z) }; // beside the flagstick is fine: it comes out
  for (let r = 0.5; r < 45; r += 0.5) for (let k = 0, n = Math.ceil(r * 4) + 6; k < n; k++) {
    const a = (k / n) * Math.PI * 2, u = x + Math.cos(a) * r, v = z + Math.sin(a) * r;
    if ((!drop || Math.hypot(pin.x - u, pin.d + v) >= far - 0.5) && ok(u, v)) return { x: grid(u), z: grid(v) };
  }
  const p = onHole(hole, clamp(placeOn(hole, x, z).a, 0, HOLES[hole].length - 20), 0); return { x: grid(p.x), z: grid(-p.d) };
}

/** Down on the shore with a cliff above, which nobody could play out of: where to drop, up on top. Null anywhere else. */
function upTop(hole: number, x: number, z: number): { x: number; z: number } | null {
  if (!plan.site || surfaceAt(x, z) === 'green') return null;
  const f = fairLie(hole, x, z), y = groundHeight(f.x, f.z); if (shoreAt(f.x, -f.z) > 24 || y > SEA + 9) return null;
  let wall = 0; for (let k = 0; k < 16; k++) for (const r of [7, 14]) wall = Math.max(wall, groundHeight(f.x + Math.cos(k * 0.3927) * r, f.z + Math.sin(k * 0.3927) * r) - y); if (wall < 7) return null;
  const pin = PINS[hole], far = Math.hypot(pin.x - x, pin.d + z), at = placeOn(hole, x, z);
  for (const nearer of [0.5, 12]) for (let r = 3; r < 48; r += 1) for (let k = 0, n = Math.ceil(r * 2) + 6; k < n; k++) {
    const u = x + Math.cos((k / n) * Math.PI * 2) * r, v = z + Math.sin((k / n) * Math.PI * 2) * r; if (Math.hypot(pin.x - u, pin.d + v) < far - nearer || groundHeight(u, v) < y + 6) continue;
    if (playable(grid(u), grid(v), true, true)) return { x: grid(u), z: grid(v) };
  }
  // Nothing beside it: back along the hole to the last high ground.
  for (let a = clamp(at.a - 4, 0, HOLES[hole].length - 20); a > 0; a -= 4) for (const o of [0, -10, 10]) { const q = onHole(hole, a, o), p = { x: grid(q.x), z: grid(-q.d) }; if (playable(p.x, p.z, true, true) && groundHeight(p.x, p.z) > y + 6) return p; }
  const p = onHole(hole, 0, 0); return { x: grid(p.x), z: grid(-p.d) };
}

const COURSE: Venue = {
  floods: FLOODS, id: 'course', site: plan.site, wade: (x, z) => { const w = poolAt(x, -z); return !!w && w.sdf < 0.5; }, raked: plan.pots ? (x, z) => bunkerSdf(x, -z) > -2.3 : undefined, height: groundHeight, normal: groundNormal, surface: surfaceAt, waterLevel: waterLevelAt,
  trunks: TREES, trunksNear: (x, z) => near.trunk.at(x, z), bushesNear: (x, z) => bushCells.at(x, -z),
  bush: (x, z) => bushCells.at(x, -z).some((b) => inBush(b, x, z)),
  thick: plan.thick ? (x, z) => {
    const d = -z, off = fairwaySdf(x, d); if (off < 1.6 || greenSdf(x, d) < 1.4 || teeSdf(x, d) < 3 || pathSdf(x, d) < 0.8) return 0;
    // No two lies alike: here it stands up and there it has swallowed the ball, more often the further from the mown grass.
    const n = Math.sin(Math.round(x * 1.7) * 127.1 + Math.round(d * 1.7) * 311.7) * 43758.5453; return n - Math.floor(n) < 0.18 + 0.2 * smoothstep(3, 14, off) ? 2 : 1;
  } : undefined,
  cupNear: (x, z) => { for (const p of PINS) if (Math.abs(p.x - x) < 1 && Math.abs(-p.d - z) < 1) return { x: p.x, z: -p.d }; return null; },
  targets: PINS, greenSdf, bunkerSdf,
  inBounds: (x, z) => edgeOf(x, -z) < 0,
  indoors: (x, z) => !!house && house.floor(x, z) !== null,
  deck(x, z) { const f = house ? house.floor(x, z) : null; if (f !== null) return f; for (const b of near.bridge.at(x, -z)) { const y = onBridge(b, x, -z); if (y !== null) return y; } return null; },
  solidsNear: (x, z) => near.solid.at(x, z),
  peg: (x, z) => teeSdf(x, -z) < 0,
  start: (i, g = 0) => { const h = g % 18, p = onHole(h, -4 - Math.floor(i / 5) * 1.6, -3.6 + (i % 5) * 1.8); return { x: p.x, z: -p.d, yaw: wrap(HOLES[h].heading) }; },
  // In a line beside the first tee of the round.
  parking: (i, g = 0) => { const h = g % 18, p = onHole(h, -20 + i * 3.2, 11 * plan.park(h)); return { x: p.x, z: -p.d, yaw: wrap(HOLES[h].heading - 42 * plan.park(h)) }; }, // at an angle, so each can drive straight out past the next
};
return { plan, COURSE, HOLES, STRIPS, COAST, PINS, GREENS, TEES, SANDS, POOLS, PATHS, BRIDGES, TREES, BUSHES, SIGNS, BOARDS, FLOODS, onHole, headingAt, placeOn, upTop, capeSdf, shoreAt, greenSdf, bunkerSdf, teeSdf, pathSdf, poolAt, fairwaySdf, layout, edgeOf, groundHeight, groundNormal, waterLevelAt, surfaceAt, teeSpot, teeOk, nearestTee, lineOfPlay, fairLie };
}
