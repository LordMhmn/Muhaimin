/**
 * Palmera's clubhouse: where it stands, where people can walk in it, and what is in their way. The browser draws it from the
 * same numbers (`src/game/world/Clubhouse.ts`).
 *
 * It has its own axes: `u` along the front and `v` out toward the first tee, both in metres from the middle of the house.
 * The ground floor is closed; its walls carry the gallery, which is open all round under one big roof and is reached by
 * stairs on the side of the cart path. Behind the gallery is a glazed lounge, empty for now. There is only ever one floor
 * at any spot, so opening the rooms later means giving them a place of their own, not a hole in this one.
 */
import { clamp, smoothstep } from './math';
import { box, post, type Solid } from './venue';

export const HOUSE = { x: -17, z: 60, /** Radians: turns the front (+v) to the first tee. */ ry: Math.PI - 0.27, /** The ground is levelled here. */ ground: 25.55 };
/** Half the house along its front, and half its depth. */
export const HALF = { u: 14, v: 9 };
export const PATIO = { u0: -17.2, u1: 14.6, v1: 17.4, y: HOUSE.ground + 0.16 };
export const GALLERY = HOUSE.ground + 3.72;
export const LOUNGE = { u: 8.6, v0: -9, v1: 0.6 };
/** Up the side: from `v0` at the foot to `v1` at the top, then a landing back to `v2`. */
export const STAIR = { u0: -16.9, u1: -14, v0: 9.2, v1: 0.8, v2: -1.2, steps: 22 };
/** The roof over the front door, on two posts. */
export const PORCH = { u: 3, v: 12.2 };

const C = Math.cos(HOUSE.ry), S = Math.sin(HOUSE.ry);
export const toHouse = (x: number, z: number) => { const dx = x - HOUSE.x, dz = z - HOUSE.z; return { u: dx * C - dz * S, v: dx * S + dz * C }; };
export const fromHouse = (u: number, v: number) => ({ x: HOUSE.x + u * C + v * S, z: HOUSE.z - u * S + v * C });

export type Piece = 'table' | 'parasol' | 'stool' | 'sofa' | 'low' | 'bench' | 'lounger' | 'pot';
export interface Furniture { kind: Piece; u: number; v: number; /** Turned this far from facing the first tee, in radians. */ turn: number; up: boolean }
/** The seats of a table stand this far out from its middle. */
export const SEAT_OUT = 0.86;
export const FURNITURE: Furniture[] = [
  // Along the gallery rail: high stools at a counter, looking down the first hole.
  ...[-11.6, -10.7, -9.8, -8.9, -3.15, -2.25, -1.35, 1.35, 2.25, 3.15, 8.9, 9.8, 10.7, 11.6].map((u): Furniture => ({ kind: 'stool', u, v: 7.75, turn: 0, up: true })),
  ...[-10.4, -6.2, 6.2, 10.4].map((u, i): Furniture => ({ kind: 'table', u, v: 4.3, turn: i * 0.5 + 0.4, up: true })),
  { kind: 'sofa', u: 0, v: 2.1, turn: 0, up: true }, { kind: 'low', u: 0, v: 3.7, turn: 0, up: true }, { kind: 'sofa', u: -2.5, v: 3.9, turn: Math.PI / 2, up: true }, { kind: 'sofa', u: 2.5, v: 3.9, turn: -Math.PI / 2, up: true },
  { kind: 'table', u: 11.4, v: -0.6, turn: 0.2, up: true }, { kind: 'table', u: 11.4, v: -4.8, turn: 0.9, up: true }, { kind: 'table', u: -11.4, v: -5.4, turn: 0.5, up: true },
  ...[-7.6, 7.6].map((u): Furniture => ({ kind: 'pot', u, v: 1.3, turn: u, up: true })),
  // On the patio: tables in the shade of parasols, and benches along the edge for watching the first tee.
  ...[[-11.6, 12.4], [-7.2, 13], [7.2, 13], [11.4, 12.3]].map(([u, v], i): Furniture => ({ kind: 'parasol', u, v, turn: i * 0.7 + 0.3, up: false })),
  ...[-10.6, -5.6, 5.6, 10.6].map((u): Furniture => ({ kind: 'bench', u, v: 16.4, turn: 0, up: false })),
  ...[-3.9, 3.9].map((u): Furniture => ({ kind: 'pot', u, v: 10, turn: u, up: false })),
];

const near = (u: number, v: number) => Math.abs(u) < 20 && Math.abs(v) < 20;
const inHouse = (u: number, v: number) => Math.abs(u) <= HALF.u && Math.abs(v) <= HALF.v;
const onStair = (u: number, v: number) => u >= STAIR.u0 && u < STAIR.u1 && v >= STAIR.v2 && v <= STAIR.v0;
const onPatio = (u: number, v: number) => u >= PATIO.u0 && u <= PATIO.u1 && v > HALF.v && v <= PATIO.v1;
/** The floor of the house, its stairs and its patio; null on the grass. */
export function houseFloor(x: number, z: number): number | null {
  const { u, v } = toHouse(x, z); if (!near(u, v)) return null;
  if (inHouse(u, v)) return GALLERY;
  if (onStair(u, v)) return PATIO.y + (GALLERY - PATIO.y) * clamp((STAIR.v0 - v) / (STAIR.v0 - STAIR.v1), 0, 1);
  return onPatio(u, v) ? PATIO.y : null;
}
/** How far the ground is levelled to the house here: 1 under it, 0 a few steps away. */
export function levelled(x: number, z: number): number {
  const { u, v } = toHouse(x, z); if (Math.abs(u) > 30 || Math.abs(v) > 32) return 0;
  const du = Math.max(PATIO.u0 - u, u - PATIO.u1, 0), dv = Math.max(-HALF.v - 0.5 - v, v - PATIO.v1, 0); return 1 - smoothstep(0.8, 9, Math.hypot(du, dv));
}
/** On the way from the gallery to the first tee, which is kept open. (0, 0) is the middle of the tee. */
export function inView(x: number, z: number): boolean {
  const { u, v } = toHouse(x, z); if (v < -11) return false; if (v < PATIO.v1 + 3) return Math.abs(u) < 19.5;
  const tee = toHouse(0, 0), t = (v - PATIO.v1) / (tee.v - PATIO.v1); return t < 1.02 && Math.abs(u - tee.u * t) < 13 - 6.5 * t;
}

const wall = (u: number, v: number, hu: number, hv: number, top = 99): Solid => { const p = fromHouse(u, v); return box(p.x, p.z, hu, hv, top, HOUSE.ry); };
const round = (u: number, v: number, r: number, top: number): Solid => { const p = fromHouse(u, v); return post(p.x, p.z, r, top); };
/** How much room each piece takes: half width and half depth, or a radius. */
const ROOM: Record<Piece, [number, number] | number> = { table: 0.46, parasol: 0.5, stool: 0.2, sofa: [1.05, 0.42], low: [0.62, 0.36], bench: [0.92, 0.3], lounger: [0.36, 0.95], pot: 0.36 };
export const HOUSE_SOLIDS: Solid[] = (() => {
  const w = 0.12, list = [
    wall(0, HALF.v, HALF.u + w, w), wall(0, -HALF.v, HALF.u + w, w), wall(HALF.u, 0, w, HALF.v),
    // The side with the stairs, open where they arrive.
    wall(-HALF.u, (HALF.v + STAIR.v1) / 2, w, (HALF.v - STAIR.v1) / 2), wall(-HALF.u, (STAIR.v2 - HALF.v) / 2, w, (HALF.v + STAIR.v2) / 2),
    wall(STAIR.u0, (STAIR.v0 + STAIR.v2) / 2, w, (STAIR.v0 - STAIR.v2) / 2), wall((STAIR.u0 + STAIR.u1) / 2, STAIR.v2, (STAIR.u1 - STAIR.u0) / 2, w),
    wall(0, (LOUNGE.v0 + LOUNGE.v1) / 2, LOUNGE.u, (LOUNGE.v1 - LOUNGE.v0) / 2),
    wall(0, HALF.v - 0.72, HALF.u - 1.9, 0.2), // the counter along the rail
    ...[-1, 1].map((k) => round(k * PORCH.u, PORCH.v, 0.17, 99)),
  ];
  for (const f of FURNITURE) {
    const r = ROOM[f.kind], turned = Math.abs(Math.sin(f.turn)) > 0.7;
    if (typeof r === 'number') list.push(round(f.u, f.v, r, 1)); else list.push(wall(f.u, f.v, turned ? r[1] : r[0], turned ? r[0] : r[1], 0.7));
    if (f.kind === 'table' || f.kind === 'parasol') for (let i = 0; i < 4; i++) { const a = f.turn + (i * Math.PI) / 2; list.push(round(f.u + Math.sin(a) * SEAT_OUT, f.v + Math.cos(a) * SEAT_OUT, 0.2, 0.7)); }
  }
  return list;
})();
