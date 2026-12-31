/**
 * The clubhouses of the surveyed courses, by the same rules as Palmera's (`clubhouse.ts`): one storey on a levelled lawn beside
 * the first tee, a floor to walk on, walls that hold, seats to sit in, doors closed for now. The browser draws them from these
 * numbers (`CoveHouse.ts`, `PineHouse.ts`). Each has axes of its own: `u` along the front and `v` out toward the first tee.
 */
import * as first from './clubhouse';
import type { Seat } from './clubhouse';
import { clamp, smoothstep } from './math';
import { box, post, type Solid } from './venue';

/** u from, u to, v from, v to. */
export type Rect = [number, number, number, number];
export type Fitting = 'recliner' | 'square' | 'settle' | 'perch' | 'pit' | 'tub' | 'rocker' | 'stand' | 'settee' | 'iron' | 'urn';
export interface Fitted { kind: Fitting; u: number; v: number; /** Radians, away from facing the first tee. */ turn: number; up: boolean }
interface Spec {
  x: number; z: number; /** The way the front looks, as on a compass, in degrees. */ faces: number; ground: number; /** Heights above the ground of the raised floor and of the terrace. */ up: number; low: number;
  /** Closed rooms, the raised floor round them, the terrace, and ground that is levelled. */ rooms: Rect[]; deck: Rect[]; terrace: Rect; lawn: Rect;
  /** Steps down from the deck, and which way. */ steps: { at: Rect; down: 'v+' | 'u-' | 'u+' }[];
  /** Rails and low walls: u, v to u, v, and how high. */ rails: [number, number, number, number, number?][]; /** Other things in the way. */ posts: [number, number, number][]; blocks: Rect[]; fittings: Fitted[];
  /** The first tee, x and z. */ tee: [number, number];
}
/** How far out the chairs of a table stand. */
export const CHAIR_OUT: Partial<Record<Fitting, number>> = { square: 0.94, iron: 0.86 };
const ROOM: Record<Fitting, [number, number] | number> = { recliner: 0.36, square: 0.52, settle: [0.98, 0.4], perch: [0.92, 0.28], pit: 0.86, tub: 0.34, rocker: 0.34, stand: 0.22, settee: [0.86, 0.36], iron: 0.42, urn: 0.32 };
const inside = ([a, b, c, d]: Rect, u: number, v: number, m = 0) => u >= a - m && u <= b + m && v >= c - m && v <= d + m;

export type House = ReturnType<typeof make>;
function make(s: Spec) {
  const ry = Math.PI - (s.faces * Math.PI) / 180, C = Math.cos(ry), S = Math.sin(ry), UP = s.ground + s.up, LOW = s.ground + s.low;
  const toHouse = (x: number, z: number) => { const dx = x - s.x, dz = z - s.z; return { u: dx * C - dz * S, v: dx * S + dz * C }; };
  const fromHouse = (u: number, v: number) => ({ x: s.x + u * C + v * S, z: s.z - u * S + v * C });
  const seats: Seat[] = s.fittings.flatMap((f) => {
    const at = (du: number, dv: number, turn = 0): Seat => { const c = Math.cos(f.turn), n = Math.sin(f.turn), p = fromHouse(f.u + du * c + dv * n, f.v - du * n + dv * c), yaw = Math.PI - ry - f.turn - turn; return { ...p, y: f.up ? UP : LOW, yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)) }; }, out = CHAIR_OUT[f.kind];
    if (f.kind === 'recliner' || f.kind === 'rocker') return [at(0, 0)]; if (f.kind === 'settle' || f.kind === 'perch' || f.kind === 'settee') return [at(-0.42, 0.02), at(0.42, 0.02)];
    return out ? [0, 1, 2, 3].map((i) => { const a = (i * Math.PI) / 2; return at(Math.sin(a) * out, Math.cos(a) * out, a + Math.PI); }) : [];
  });
  /** The floor, the steps and the terrace; null on the grass. */
  const floor = (x: number, z: number): number | null => {
    const { u, v } = toHouse(x, z); if (Math.abs(u) > 20 || Math.abs(v) > 20) return null;
    for (const r of s.rooms) if (inside(r, u, v)) return UP; for (const r of s.deck) if (inside(r, u, v)) return UP;
    for (const { at: r, down } of s.steps) if (inside(r, u, v)) return LOW + (UP - LOW) * clamp(down === 'v+' ? (r[3] - v) / (r[3] - r[2]) : down === 'u-' ? (u - r[0]) / (r[1] - r[0]) : (r[1] - u) / (r[1] - r[0]), 0, 1);
    return inside(s.terrace, u, v) ? LOW : null;
  };
  /** How far the ground is levelled here: 1 on the lawn, 0 a few steps away. */
  const levelled = (x: number, z: number): number => { const { u, v } = toHouse(x, z); if (Math.abs(u) > 30 || Math.abs(v) > 32) return 0; const [a, b, c, d] = s.lawn; return 1 - smoothstep(0.8, 9, Math.hypot(Math.max(a - u, u - b, 0), Math.max(c - v, v - d, 0))); };
  const far = toHouse(...s.tee), end = s.lawn[3];
  /** On the way from the front to the first tee, which is kept open. */
  const inView = (x: number, z: number): boolean => { const { u, v } = toHouse(x, z); if (v < s.lawn[2] - 1.5) return false; if (v < end + 2) return u > s.lawn[0] - 2 && u < s.lawn[1] + 2; const t = (v - end) / (far.v - end); return t < 1.02 && Math.abs(u - far.u * t) < 11 - 5 * t; };
  /** Something this wide has to go to make room for the house, or for the view. */
  const clears = (x: number, z: number, r: number): boolean => { const { u, v } = toHouse(x, z); return inside(s.lawn, u, v, Math.min(r, 3.5) - 1) || inView(x, z); };
  const wall = (u: number, v: number, hu: number, hv: number, top = 99): Solid => { const p = fromHouse(u, v); return box(p.x, p.z, hu, hv, top, ry); }, round = (u: number, v: number, r: number, top: number): Solid => { const p = fromHouse(u, v); return post(p.x, p.z, r, top); };
  const solids: Solid[] = [...s.rooms, ...s.blocks].map(([a, b, c, d]) => wall((a + b) / 2, (c + d) / 2, (b - a) / 2, (d - c) / 2));
  for (const [a, b, c, d, top] of s.rails) solids.push(wall((a + c) / 2, (b + d) / 2, Math.abs(c - a) / 2 + 0.1, Math.abs(d - b) / 2 + 0.1, top)); for (const [u, v, r] of s.posts) solids.push(round(u, v, r, 99));
  for (const f of s.fittings) {
    const r = ROOM[f.kind], turned = Math.abs(Math.sin(f.turn)) > 0.7, out = CHAIR_OUT[f.kind];
    if (typeof r === 'number') solids.push(round(f.u, f.v, r, f.kind === 'pit' ? 0.7 : 1)); else solids.push(wall(f.u, f.v, turned ? r[1] : r[0], turned ? r[0] : r[1], 0.7));
    if (out) for (let i = 0; i < 4; i++) { const a = f.turn + (i * Math.PI) / 2; solids.push(round(f.u + Math.sin(a) * out, f.v + Math.cos(a) * out, 0.24, 0.7)); }
  }
  return { ...s, d: -s.z, ry, UP, LOW, level: s.ground, seats, solids, floor, levelled, inView, clears, toHouse, fromHouse };
}

const it = (up: boolean) => (kind: Fitting, u: number, v: number, turn = 0): Fitted => ({ kind, u, v, turn, up }), on = it(true), out = it(false);
/** Chairs in a ring, looking in. */
const ring = (u: number, v: number, r: number, turns: number[]): Fitted[] => turns.map((a) => out('recliner', u + Math.sin(a) * r, v + Math.cos(a) * r, a + Math.PI));

/** The Cove House: a low lodge of cedar and cobbles, a deck open to the front, and a fire to sit round. */
export const COVE = make({
  x: 3079, z: -584, faces: 138, ground: 19.75, up: 0.52, low: 0.12, tee: [3106, -545],
  rooms: [[-10, 3, -5, 1], [3, 10, -5, 6.5]], deck: [[-10, 3, 1, 6.2]], terrace: [-10.6, 10.6, 6.2, 14], lawn: [-13.5, 13.5, -8, 16.5], steps: [{ at: [-10, 3, 6.2, 7.6], down: 'v+' }],
  rails: [[-10, 1, -10, 6.2], [-10.05, 6.2, -10.05, 7.6, 1], [-10.5, 8.9, -10.5, 13.9, 0.55], [10.5, 6.6, 10.5, 13.9, 0.55], [-10.5, 13.9, -2.4, 13.9, 0.55], [1.2, 13.9, 10.5, 13.9, 0.55]],
  posts: [[-9.58, 4.5, 0.2], [-5.55, 4.5, 0.2], [-1.45, 4.5, 0.2], [2.6, 4.5, 0.2]], blocks: [[9.9, 11.15, -0.7, 1.7]],
  fittings: [
    on('recliner', -8.6, 5.15), on('recliner', -7.1, 5.15), on('settle', -7.8, 1.62), on('square', 0.85, 3.35, 0.35), on('tub', -9.45, 1.55), on('tub', -5.35, 1.55),
    out('pit', -5.6, 10.8), ...ring(-5.6, 10.8, 2.15, [0.55, 1.65, 2.75, -2.55, -1.6, -0.55]),
    out('square', 4.6, 9.4, 0.2), out('square', 8.1, 11.4, 0.6), out('perch', 4.1, 12.9), out('tub', 9.7, 7.3), out('tub', 3.7, 7.3),
  ],
});

const both = (...l: Fitted[]) => l.flatMap((f) => [f, { ...f, u: -f.u, turn: -f.turn }]);
/** Magnolia House: red brick and white columns, a long porch with rocking chairs, and a terrace laid in brick. */
export const PINES = make({
  x: -3668, z: -407, faces: 224, ground: 58.05, up: 0.7, low: 0.12, tee: [-3695, -375],
  rooms: [[-9, 9, -5, 1.5]], deck: [[-9.6, 9.6, 1.5, 5.1], [-3.3, 3.3, 5.1, 7.3]], terrace: [-9, 9, 7.3, 14], lawn: [-13, 13, -8, 16.5],
  steps: [{ at: [-1.8, 1.8, 7.3, 9.2], down: 'v+' }, { at: [-11.4, -9.6, 2.35, 4.35], down: 'u-' }, { at: [9.6, 11.4, 2.35, 4.35], down: 'u+' }],
  rails: [-1, 1].flatMap((k): [number, number, number, number, number?][] => [[k > 0 ? 3.3 : -9.6, 5, k > 0 ? 9.6 : -3.3, 5], [k * 3.2, 5.1, k * 3.2, 7.2], [k > 0 ? 1.95 : -3.2, 7.2, k > 0 ? 3.2 : -1.95, 7.2], [k * 9.55, 1.5, k * 9.55, 2.25], [k * 9.55, 4.45, k * 9.55, 5], [k * 1.95, 7.3, k * 1.95, 9.2, 1], [k > 0 ? 9.6 : -11.4, 2.25, k > 0 ? 11.4 : -9.6, 2.25, 1], [k > 0 ? 9.6 : -11.4, 4.45, k > 0 ? 11.4 : -9.6, 4.45, 1]]),
  posts: [], blocks: [[-9.95, -8.9, -2.5, -0.7], [8.9, 9.95, -2.5, -0.7]],
  fittings: both(on('rocker', 4.15, 4.2), on('stand', 4.85, 4.3), on('rocker', 5.55, 4.2), on('rocker', 7.1, 4.2), on('stand', 7.8, 4.3), on('rocker', 8.5, 4.2), on('settee', 5.55, 2.05), on('settee', 2.62, 6.1, -Math.PI / 2), on('urn', 1.75, 2.05),
    out('iron', 4.5, 9.7, 0.3), out('iron', 7.2, 12.0, 0.65), out('urn', 2.6, 8.4), out('urn', 1.9, 13.4)),
});

/** The Old House at Auldhaven: grey stone right behind the first tee and the last green, with bay windows, a round turret and a clock, a porch up three steps and a paved terrace. */
export const AULD = make({
  x: -3864, z: -5042, faces: 270, ground: 5.6, up: 0.6, low: 0.12, tee: [-3905, -5058],
  rooms: [[-9.5, 9.5, -5, 2]], deck: [[-3.6, 3.6, 2, 5]], terrace: [-11, 11, 3.2, 12], lawn: [-13.5, 13.5, -8, 13.6],
  steps: [{ at: [-1.9, 1.9, 5, 6.35], down: 'v+' }],
  rails: [[-3.55, 2, -3.55, 5], [3.55, 2, 3.55, 5], [-3.6, 4.95, -1.95, 4.95], [1.95, 4.95, 3.6, 4.95], [-1.95, 5, -1.95, 6.35, 1], [1.95, 5, 1.95, 6.35, 1], [-10.9, 3.4, -10.9, 11.9, 0.55], [10.9, 3.4, 10.9, 11.9, 0.55], [-10.9, 11.9, -2.2, 11.9, 0.55], [2.2, 11.9, 10.9, 11.9, 0.55]],
  posts: [[9.5, 2, 1.75]], blocks: [[-8.3, -5.1, 2, 3.2], [5.0, 7.3, 2, 3.2]],
  fittings: [on('settee', -2.35, 2.62), on('settee', 2.35, 2.62), out('perch', -6.7, 3.95), out('perch', 6.1, 3.95), out('iron', -7.4, 8.6, 0.3), out('iron', -4.0, 9.6, 0.7), out('iron', 5.0, 9.6, 0.2), out('iron', 8.3, 8.4, 0.6), out('urn', -2.75, 5.6), out('urn', 2.75, 5.6), out('urn', -2.75, 11.2), out('urn', 2.75, 11.2)],
});

/** The Loggia at Heron Lagoon: cream walls under a roof of red clay tile, an arcade of five arches along the front and a square tower with a lantern, on the rise above the first tee. */
export const LAGOON = make({
  x: -62, z: -6684, faces: 354, ground: 10.4, up: 0.6, low: 0.12, tee: [-84, -6740],
  rooms: [[-10, 10, -5.5, 1.2]], deck: [[-10, 10, 1.2, 5]], terrace: [-11.5, 11.5, 5, 13], lawn: [-13, 14.5, -8.5, 14],
  steps: [{ at: [-2, 2, 5, 6.4], down: 'v+' }],
  rails: [[-9.95, 1.2, -9.95, 5], [9.95, 1.2, 9.95, 5], [-9.6, 4.8, -2.35, 4.8, 1.45], [2.35, 4.8, 9.6, 4.8, 1.45], [-2.1, 5, -2.1, 6.4, 1], [2.1, 5, 2.1, 6.4, 1], [-11.4, 5.1, -11.4, 12.9, 0.55], [11.4, 5.1, 11.4, 12.9, 0.55], [-11.4, 12.9, -2.4, 12.9, 0.55], [2.4, 12.9, 11.4, 12.9, 0.55]],
  posts: [-10, -6, -2, 2, 6, 10].map((u): [number, number, number] => [u, 4.8, 0.3]), blocks: [],
  fittings: [...both(on('settee', 3.4, 1.85), on('urn', 1.75, 1.75), on('recliner', 7.6, 2.4, -0.35), on('recliner', 5.9, 2.4, 0.35), out('iron', 5.0, 9.4, 0.25), out('iron', 8.6, 10.6, 0.6), out('urn', 2.95, 5.7), out('urn', 2.95, 12.1)), out('pit', 0, 10.0)],
});

/** The Long Porch at Longleaf Sands: cream boards under a steep roof of dark green shingles with three dormers, a brick chimney at each end and a porch from end to end, between the first tee and the last green. */
export const LONGLEAF = make({
  x: 3932, z: -5848, faces: 62, ground: 40.6, up: 0.6, low: 0.12, tee: [3958, -5903],
  rooms: [[-9, 9, -5.4, 1.2]], deck: [[-10.6, 10.6, 1.2, 4.6]], terrace: [-10.6, 10.6, 4.6, 11.4], lawn: [-13.6, 13.6, -8.4, 13],
  steps: [{ at: [-2.2, 2.2, 4.6, 6.0], down: 'v+' }],
  rails: [[-10.5, 1.2, -10.5, 4.5], [10.5, 1.2, 10.5, 4.5], [-10.5, 4.45, -2.3, 4.45], [2.3, 4.45, 10.5, 4.45], [-2.3, 4.6, -2.3, 6.0, 1], [2.3, 4.6, 2.3, 6.0, 1]],
  posts: [-10.4, -6.4, -2.4, 2.4, 6.4, 10.4].map((u): [number, number, number] => [u, 4.4, 0.16]), blocks: [[-10.1, -8.95, -2.9, -1.3], [8.95, 10.1, -2.9, -1.3]],
  fittings: [...both(on('rocker', 3.6, 3.5), on('stand', 4.4, 3.6), on('rocker', 5.2, 3.5), on('rocker', 7.3, 3.5), on('stand', 8.1, 3.6), on('rocker', 8.9, 3.5), on('settee', 5.6, 1.85), on('urn', 1.75, 1.75), out('square', 5.2, 8.1, 0.3), out('square', 8.4, 9.4, 0.75), out('urn', 3.0, 5.4)), out('pit', 0, 9.0)],
});

/** The Gables at Steelmoor: black timber and cream plaster over dark red brick, two big gables with a porch between them and tall chimneys, at the top of the hill behind the ninth green. */
export const STEELMOOR = make({
  x: -152, z: 6266, faces: 84, ground: 65.6, up: 0.6, low: 0.12, tee: [-90, 6333],
  rooms: [[-11, -4.6, -5.4, 3.4], [-4.6, 4.6, -5.4, 0.8], [4.6, 11, -5.4, 3.4]], deck: [[-4.6, 4.6, 0.8, 4.4]], terrace: [-11.8, 11.8, 4.4, 11.6], lawn: [-14, 14, -8.4, 13.2],
  steps: [{ at: [-2.1, 2.1, 4.4, 5.8], down: 'v+' }],
  rails: [[-4.5, 3.4, -4.5, 4.3], [4.5, 3.4, 4.5, 4.3], [-4.5, 4.25, -2.2, 4.25], [2.2, 4.25, 4.5, 4.25], [-2.2, 4.4, -2.2, 5.8, 1], [2.2, 4.4, 2.2, 5.8, 1], [-11.7, 4.5, -11.7, 11.5, 0.55], [11.7, 4.5, 11.7, 11.5, 0.55], [-11.7, 11.5, -2.4, 11.5, 0.55], [2.4, 11.5, 11.7, 11.5, 0.55]],
  posts: [-4.4, -2.25, 2.25, 4.4].map((u): [number, number, number] => [u, 4.2, 0.17]), blocks: [[-12.1, -10.9, -2.6, -0.6], [10.9, 12.1, -2.6, -0.6], [-9.9, -5.7, 3.4, 4.35], [5.7, 9.9, 3.4, 4.35]],
  fittings: [...both(on('settee', 2.9, 1.5), on('rocker', 3.4, 3.25, -0.2), on('urn', 1.55, 1.25), out('square', 5.4, 8.0, 0.3), out('square', 9.0, 8.9, 0.75), out('perch', 7.8, 5.0), out('urn', 2.95, 5.2), out('urn', 2.95, 10.7)), out('pit', 0, 8.8)],
});

/** The house of a course, for those that are drawn from here. */
export const houseOf = (site: number): House | null => [null, COVE, PINES, AULD, LAGOON, LONGLEAF, STEELMOOR][site] ?? null;
/** Where each clubhouse stands. */
export const houseAt = (site: number): { x: number; z: number; ground: number } => houseOf(site) ?? first.HOUSE;
/** Every seat of every clubhouse, by number: Palmera's come first and keep the numbers they have always had. */
export const SEATS: Seat[] = [...first.SEATS, ...COVE.seats, ...PINES.seats, ...AULD.seats, ...LAGOON.seats, ...LONGLEAF.seats, ...STEELMOOR.seats];
export const SEAT_REACH = first.SEAT_REACH;
export const cleanSeat = (n: unknown): number | null => (typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < SEATS.length ? n : null);
