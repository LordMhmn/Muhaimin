/**
 * Palmera's clubhouse: where it stands, where people can walk in it, what is in their way, and where they can sit. The browser
 * draws it from the same numbers (`src/game/world/Clubhouse.ts`).
 *
 * It has its own axes: `u` along the front and `v` out toward the first tee, both in metres. One storey under one big hipped
 * roof: closed rooms at the back, and a deep veranda round three sides of them, a few steps up from the patio.
 */
import { clamp, smoothstep } from './math';
import { box, post, type Solid } from './venue';

export const HOUSE = { x: -17, z: 60, /** Radians: turns the front (+v) to the first tee. */ ry: Math.PI - 0.27, /** The ground is levelled here. */ ground: 25.55 };
/** The lawn it stands on. The trees and the lie of the land were settled round it, so it is wider than the house. */
const LAWN = { u0: -17.2, u1: 14.6, v0: -9.5, v1: 17.4 };
/** The raised floor. */
export const VERANDA = { u: 9.4, v0: -4, v1: 8.4, y: HOUSE.ground + 0.5 };
/** The closed part, behind the veranda. */
export const ROOMS = { u: 6.2, v1: 1.8 };
export const PATIO = { u: 9.4, v1: 13.2, y: HOUSE.ground + 0.12 };
/** Down to the patio in the middle, and to the lawn on the side of the cart path. */
export const STEPS = { front: { u: 2.2, v: 9.5 }, side: { u: -10.5, v0: 3.1, v1: 5.7 } };

const C = Math.cos(HOUSE.ry), S = Math.sin(HOUSE.ry);
export const toHouse = (x: number, z: number) => { const dx = x - HOUSE.x, dz = z - HOUSE.z; return { u: dx * C - dz * S, v: dx * S + dz * C }; };
export const fromHouse = (u: number, v: number) => ({ x: HOUSE.x + u * C + v * S, z: HOUSE.z - u * S + v * C });

export type Piece = 'table' | 'parasol' | 'arm' | 'side' | 'sofa' | 'bench' | 'pot';
export interface Furniture { kind: Piece; u: number; v: number; /** Turned this far from facing the first tee, in radians. */ turn: number; up: boolean }
/** The chairs of a table stand this far out from its middle. */
export const SEAT_OUT = 0.9;
const both = (...l: [Piece, number, number, number, boolean][]) => l.flatMap(([kind, u, v, turn, up]) => [-1, 1].map((k): Furniture => ({ kind, u: k * u, v, turn: k * turn, up })));
export const FURNITURE: Furniture[] = both(
  // Along the rail: armchairs in pairs, looking down the first hole.
  ['arm', 3.75, 6.95, 0, true], ['side', 4.55, 6.95, 0, true], ['arm', 5.35, 6.95, 0, true], ['arm', 7.0, 6.95, 0, true], ['side', 7.75, 6.95, 0, true], ['arm', 8.5, 6.95, 0, true],
  // Tables behind them, and a sofa on either side.
  ['table', 4.1, 4.1, 0.5, true], ['table', 7.6, 4.0, 0.2, true], ['sofa', 6.85, -1.2, Math.PI / 2, true], ['pot', 8.9, -3.4, 0, true], ['pot', 1.75, 2.25, 0, true],
  // On the patio: two tables in the shade of parasols, and benches along the edge.
  ['parasol', 6.4, 10.9, 0.4, false], ['bench', 3.3, 12.6, 0, false], ['pot', 2.75, 8.95, 0, false],
);

/** Somewhere to sit: the middle of the cushion, the floor below it, and which way it faces. */
export interface Seat { x: number; z: number; /** Height of the floor. */ y: number; /** Radians, as people face: 0 looks down -z. */ yaw: number }
export const SEATS: Seat[] = FURNITURE.flatMap((f) => {
  const at = (du: number, dv: number, turn = 0): Seat => { const c = Math.cos(f.turn), n = Math.sin(f.turn), p = fromHouse(f.u + du * c + dv * n, f.v - du * n + dv * c); return { ...p, y: f.up ? VERANDA.y : PATIO.y, yaw: Math.atan2(Math.sin(Math.PI - HOUSE.ry - f.turn - turn), Math.cos(Math.PI - HOUSE.ry - f.turn - turn)) }; };
  if (f.kind === 'arm') return [at(0, 0)]; if (f.kind === 'sofa') return [at(-0.44, 0.02), at(0.44, 0.02)]; if (f.kind === 'bench') return [at(-0.42, 0), at(0.42, 0)];
  if (f.kind === 'table' || f.kind === 'parasol') return [0, 1, 2, 3].map((i) => { const a = (i * Math.PI) / 2; return at(Math.sin(a) * SEAT_OUT, Math.cos(a) * SEAT_OUT, a + Math.PI); });
  return [];
});
/** How near somebody has to be to sit down. */
export const SEAT_REACH = 1.35;
export const cleanSeat = (n: unknown): number | null => (typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < SEATS.length ? n : null);

const near = (u: number, v: number) => Math.abs(u) < 20 && Math.abs(v) < 20;
/** The floor of the house, its steps and its patio; null on the grass. */
export function houseFloor(x: number, z: number): number | null {
  const { u, v } = toHouse(x, z); if (!near(u, v)) return null; const { front, side } = STEPS, rise = VERANDA.y - PATIO.y;
  if (Math.abs(u) <= VERANDA.u && v >= VERANDA.v0 && v <= VERANDA.v1) return VERANDA.y;
  if (u >= side.u && u < 0 && v >= side.v0 && v <= side.v1) return PATIO.y + rise * clamp((u - side.u) / (-VERANDA.u - side.u), 0, 1);
  if (Math.abs(u) > PATIO.u || v < VERANDA.v1 || v > PATIO.v1) return null;
  return PATIO.y + (Math.abs(u) <= front.u ? rise * clamp((front.v - v) / (front.v - VERANDA.v1), 0, 1) : 0);
}
/** How far the ground is levelled to the house here: 1 under it, 0 a few steps away. */
export function levelled(x: number, z: number): number {
  const { u, v } = toHouse(x, z); if (Math.abs(u) > 30 || Math.abs(v) > 32) return 0;
  const du = Math.max(LAWN.u0 - u, u - LAWN.u1, 0), dv = Math.max(LAWN.v0 - v, v - LAWN.v1, 0); return 1 - smoothstep(0.8, 9, Math.hypot(du, dv));
}
/** On the way from the veranda to the first tee, which is kept open. (0, 0) is the middle of the tee. */
export function inView(x: number, z: number): boolean {
  const { u, v } = toHouse(x, z); if (v < -11) return false; if (v < LAWN.v1 + 3) return Math.abs(u) < 19.5;
  const tee = toHouse(0, 0), t = (v - LAWN.v1) / (tee.v - LAWN.v1); return t < 1.02 && Math.abs(u - tee.u * t) < 13 - 6.5 * t;
}

const wall = (u: number, v: number, hu: number, hv: number, top = 99): Solid => { const p = fromHouse(u, v); return box(p.x, p.z, hu, hv, top, HOUSE.ry); };
const round = (u: number, v: number, r: number, top: number): Solid => { const p = fromHouse(u, v); return post(p.x, p.z, r, top); };
/** How much room each piece takes: half width and half depth, or a radius. */
const ROOM: Record<Piece, [number, number] | number> = { table: 0.46, parasol: 0.5, arm: 0.36, side: 0.24, sofa: [0.98, 0.42], bench: [0.92, 0.3], pot: 0.34 };
export const HOUSE_SOLIDS: Solid[] = (() => {
  const w = 0.1, { u, v0, v1 } = VERANDA, { front, side } = STEPS, list = [
    wall(0, (v0 + ROOMS.v1) / 2, ROOMS.u, (ROOMS.v1 - v0) / 2), wall(0, v0, u + w, w), wall(u, (v0 + v1) / 2, w, (v1 - v0) / 2),
    // The rails, open where the steps are.
    ...[-1, 1].map((k) => wall((k * (u + front.u)) / 2, v1, (u - front.u) / 2, w)), wall(-u, (v0 + side.v0) / 2, w, (side.v0 - v0) / 2), wall(-u, (side.v1 + v1) / 2, w, (v1 - side.v1) / 2),
    // Low cheeks beside the steps.
    ...[-1, 1].map((k) => wall(k * (front.u + 0.12), (v1 + front.v) / 2, 0.12, (front.v - v1) / 2, 1)), ...[side.v0 - 0.12, side.v1 + 0.12].map((v) => wall((side.u - u) / 2, v, (-u - side.u) / 2, 0.12, 1)),
  ];
  for (const f of FURNITURE) {
    const r = ROOM[f.kind], turned = Math.abs(Math.sin(f.turn)) > 0.7;
    if (typeof r === 'number') list.push(round(f.u, f.v, r, 1)); else list.push(wall(f.u, f.v, turned ? r[1] : r[0], turned ? r[0] : r[1], 0.7));
    if (f.kind === 'table' || f.kind === 'parasol') for (let i = 0; i < 4; i++) { const a = f.turn + (i * Math.PI) / 2; list.push(round(f.u + Math.sin(a) * SEAT_OUT, f.v + Math.cos(a) * SEAT_OUT, 0.24, 0.7)); }
  }
  return list;
})();
