import { describe, expect, it } from 'vitest';
import { RANGE } from '../shared/venue';
import { PALMS, POND, bayPosition, groundHeight, surfaceAt } from '../shared/range';
import { simulateShot } from '../shared/physics';
import { ballAt, evaluateSwing, fromLie, pureSwing } from '../shared/swing';
import { RUN_SPEED, WALK_SPEED, canStand, floorAt, placeProblem, standing, walk, type Walker } from '../shared/walk';

const go = (w: Walker, x: number, z: number, s: number, o: Partial<{ run: boolean; jump: boolean }> = {}) => { let top = 0; for (let t = 0; t < s; t += 1 / 60) { walk(RANGE, w, { x, z, run: false, jump: false, ...o }, 1 / 60); top = Math.max(top, w.lift); } return top; };

describe('walking', () => {
  it('walks and runs at the expected speed, and stops', () => {
    const w = standing(0, -10); go(w, 0, -1, 3); expect(-w.z - 10).toBeGreaterThan(WALK_SPEED * 2.6); expect(-w.z - 10).toBeLessThan(WALK_SPEED * 3);
    const r = standing(0, -10); go(r, 0, -1, 3, { run: true }); expect(-r.z - 10).toBeGreaterThan(RUN_SPEED * 2.6);
    go(w, 0, 0, 1); expect(Math.hypot(w.vx, w.vz)).toBeLessThan(0.01);
  });
  it('is the same walk at any frame rate', () => {
    const a = standing(3, -12), b = standing(3, -12);
    for (let i = 0; i < 120; i++) walk(RANGE, a, { x: 0.6, z: -0.8, run: false, jump: false }, 1 / 60);
    for (let i = 0; i < 40; i++) walk(RANGE, b, { x: 0.6, z: -0.8, run: false, jump: false }, 1 / 20);
    expect(b.x).toBeCloseTo(a.x, 3); expect(b.z).toBeCloseTo(a.z, 3);
  });
  it('nobody walks through a palm, into the pond or off the range, from any side', () => {
    for (const p of PALMS.filter((_, i) => i % 7 === 0)) for (let a = 0; a < 6.28; a += 0.8) {
      const x = p.x + Math.cos(a) * 1.5, z = p.z + Math.sin(a) * 1.5; if (!canStand(RANGE, x, z)) continue;
      const w = standing(x, z); for (let t = 0; t < 60; t++) { walk(RANGE, w, { x: -Math.cos(a), z: -Math.sin(a), run: true, jump: false }, 1 / 60); expect(Math.hypot(w.x - p.x, w.z - p.z)).toBeGreaterThan(0.45); }
    }
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1], [-0.7, -0.7]]) { const w = standing(-8, -70); go(w, x, z, 120, { run: true }); expect(canStand(RANGE, w.x, w.z)).toBe(true); expect(surfaceAt(w.x, w.z)).not.toBe('water'); }
    const w = standing(-10, -POND.d); go(w, -1, 0, 30, { run: true }); expect(surfaceAt(w.x, w.z)).not.toBe('water'); expect(w.x).toBeGreaterThan(-40);
  });
  it('jumps, lands, and clears the low bay rope only by jumping', () => {
    const w = standing(0, -10); expect(go(w, 0, 0, 0.05, { jump: true }) >= 0).toBe(true); const top = go(w, 0, 0, 1); expect(top).toBeGreaterThan(0.5); expect(top).toBeLessThan(0.75); expect(w.lift).toBe(0);
    const a = standing(1, 2.5); go(a, 1, 0, 2, { run: true }); expect(a.x).toBeLessThan(4); const blocked = a.x;
    const b = standing(blocked - 1.2, 2.5); go(b, 1, 0, 0.12, { run: true }); go(b, 1, 0, 0.8, { run: true, jump: true }); expect(b.x).toBeGreaterThan(blocked + 0.6);
  });
  it('steps up onto the floor of the pavilion', () => expect(floorAt(RANGE, 0, 17) - groundHeight(0, 13.6)).toBeCloseTo(0.22, 5));
});

describe('putting a ball down', () => {
  it('accepts every bay, fairways, greens and sand; refuses water, trees and other balls', () => {
    for (let i = 0; i < 10; i++) { const b = bayPosition(i); expect(placeProblem(RANGE, b.x, b.z)).toBeNull(); }
    expect(placeProblem(RANGE, 0, -70)).toBeNull(); expect(placeProblem(RANGE, 13.5, -96)).toBeNull();
    expect(placeProblem(RANGE, POND.x, -POND.d)).toBe('In the water'); expect(placeProblem(RANGE, PALMS[0].x + 0.3, PALMS[0].z)).not.toBeNull();
    expect(placeProblem(RANGE, 0, -70, [{ x: 0.5, z: -70 }])).toBe('Too close to another ball'); expect(placeProblem(RANGE, 0, -600)).toBe('Out of bounds');
  });
  it('hits sensibly from all over the range, in every direction', () => {
    let n = 0, low = 0;
    for (let d = 20; d < 320; d += 35) for (const x of [-30, -12, 0, 14, 30]) for (const aim of [0, 90, 180, -90]) {
      if (placeProblem(RANGE, x, -d)) continue;
      const launch = fromLie(RANGE, evaluateSwing(pureSwing(), '7I', 'right', aim).launch, x, -d, aim, '7I'), r = simulateShot(launch, ballAt(RANGE, x, -d, '7I'), aim); n++;
      expect(Number.isFinite(r.total)).toBe(true); expect(r.rest.y).toBeGreaterThan(groundHeight(r.rest.x, r.rest.z) - 0.2 - (r.surface === 'water' ? 99 : 0)); if (r.apex < 5) low++;
    }
    expect(n).toBeGreaterThan(80); expect(low / n).toBeLessThan(0.08); // only the few that meet a trunk or bank
  });
  it('a level lie changes nothing', () => { const l = evaluateSwing(pureSwing(), 'DR', 'right', 0).launch; expect(fromLie(RANGE, l, bayPosition(4).x, 0, 0, 'DR')).toBe(l); });
});
