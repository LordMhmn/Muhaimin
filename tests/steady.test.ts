import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { steady, type Steps } from '../src/game/world/Steady';
import { broadleaf, palmCrown, shrub } from '../src/game/world/Vegetation';

/** Trees must look the same at every distance: whatever a lighter shape leaves out has to have shrunk to nothing before that shape is brought out. */
const LEAF = [[0.05, 0.1, 0.02], [0.1, 0.2, 0.04]] as [[number, number, number], [number, number, number]];
const tree = () => broadleaf(21, 'round', 190, 0.34, ...LEAF, false, undefined, true), cases: [string, () => THREE.BufferGeometry, Steps][] = [
  ['tree', tree, { few: 40, near: 26, least: 14, beyond: 55, grow: 2.2 }],
  ['tree of many insides', tree, { few: 40, near: 65, least: 9, beyond: 300, grow: 1.8, solids: 2 }],
  ['background tree', tree, { few: 0, near: 0, least: 13, beyond: 60, grow: 1.4 }],
  ['palm', () => palmCrown(20, 15, 11, false), { few: 190, near: 26, least: 60, beyond: 60, grow: 2, leafy: true }],
  ['bush', () => shrub(3, 'dome', 60, 0.5, ...LEAF), { few: 24, near: 18, least: 6, beyond: 40, grow: 2.6 }],
  ['bush of two shapes', () => shrub(3, 'dome', 60, 0.5, ...LEAF), { few: shrub(3, 'dome', 24, 0.7, ...LEAF), near: 18, grow: 1.45 }],
];
/** How much is left of the piece a corner belongs to, as the shader works it out. */
const left = (g: THREE.BufferGeometry, i: number, away: number): number => { const s = g.attributes.span, p = g.attributes.piece, clamp = (v: number) => Math.min(1, Math.max(0, v)), t = clamp((away - s.getZ(i)) / (s.getW(i) - s.getZ(i))); return clamp((s.getX(i) - away) / (s.getX(i) - s.getY(i))) * (p.getW(i) < 0 ? t * t * (3 - 2 * t) : 1); };
const corners = (g: THREE.BufferGeometry) => new Set(Array.from(g.index!.array));

describe('plants that stay themselves', () => {
  for (const [name, make, steps] of cases) it(`${name}: nothing is seen to change`, () => {
    const { near, far, last } = steady(make(), steps), all = corners(near), some = corners(far), few = last && corners(last.shape);
    for (const i of some) expect(all.has(i)).toBe(true);
    if (steps.near) { expect(far.index!.count).toBeLessThan(near.index!.count); for (const i of all) if (!some.has(i)) expect(left(near, i, steps.near * 0.85)).toBe(0); }
    if (few) { expect(last!.shape.index!.count).toBeLessThan(far.index!.count); for (const i of few) expect(some.has(i)).toBe(true); for (const i of some) if (!few.has(i)) expect(left(near, i, steps.beyond! * 0.86)).toBe(0); }
    // Close by it is whole, apart from the plain limb hidden inside each limb.
    for (const i of all) if (near.attributes.piece.getW(i) >= 0) expect(left(near, i, 3)).toBe(1);
    // What is left far off never goes.
    for (const i of few ?? some) if (near.attributes.piece.getW(i) >= 0) expect(left(near, i, 900)).toBeGreaterThan(0.99);
  });
});
