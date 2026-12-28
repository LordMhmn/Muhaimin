import { describe, expect, it } from 'vitest';
import { against, weather, windAt } from '../shared/wind';
import { simulateShot, windPush } from '../shared/physics';
import { evaluateSwing, pureSwing } from '../shared/swing';
import { COURSE, teeSpot } from '../shared/course';
import { PALMERA } from '../shared/palmera';
import { parkNear } from '../shared/cart';
const { TEES, PINS } = PALMERA;

describe('wind', () => {
  it('changes slowly, and is the same wherever it is asked for', () => {
    for (const seed of [1, 77, 4242, 999999]) for (let t = 0; t < 5400; t += 10) {
      const a = windAt(seed, t), b = windAt(seed, t + 10), turn = Math.abs(((b.to - a.to + 540) % 360) - 180);
      expect(a.speed).toBeGreaterThan(0.3); expect(a.speed).toBeLessThan(7); expect(turn).toBeLessThan(8); expect(Math.abs(b.speed - a.speed)).toBeLessThan(0.5); expect(windAt(seed, t + 0.4)).toEqual(a);
    }
  });
  it('holds up, carries and pushes the ball', () => {
    const l = evaluateSwing(pureSwing(), 'DR', 'right', 0).launch, flat = { height: () => 0, normal: () => ({ x: 0, y: 1, z: 0 }), surface: () => 'fairway' as const, waterLevel: () => -9, trunks: [], trunksNear: () => [] };
    const hit = (to: number) => simulateShot(l, { x: 0, y: 0.05, z: 0 }, 0, flat, weather({ to, speed: 5 })), calm = simulateShot(l, { x: 0, y: 0.05, z: 0 }, 0, flat);
    console.log('driver', calm.carry.toFixed(0), 'help', hit(0).carry.toFixed(0), 'into', hit(180).carry.toFixed(0), 'cross', hit(90).offline.toFixed(0));
    expect(hit(0).carry).toBeGreaterThan(calm.carry + 4); expect(hit(180).carry).toBeLessThan(calm.carry - 4); expect(hit(90).offline).toBeGreaterThan(calm.offline + 6); expect(hit(-90).offline).toBeLessThan(calm.offline - 6);
    const push = windPush(l, 0, weather({ to: 90, speed: 5 })), turned = windPush({ ...l, azimuthDeg: l.azimuthDeg + 90 }, 90, weather({ to: 90, speed: 5 })); expect(push.across).toBeGreaterThan(8); expect(Math.abs(push.along)).toBeLessThan(2); expect(turned.along).toBeGreaterThan(4); expect(Math.abs(turned.across)).toBeLessThan(1);
    expect(against({ to: 90, speed: 5 }, 0).words).toBe('From the left'); expect(against({ to: 90, speed: 5 }, 90).words).toBe('Helping'); expect(against({ to: 90, speed: 5 }, -90).words).toBe('Into you');
  });
});
describe('leaving the cart', () => {
  it('keeps off every green, tee, bunker and lake', () => {
    PINS.forEach((p, i) => { for (const [dx, dz] of [[0, 0], [5, 3], [-6, 4], [3, -8], [12, 0], [-14, -6]]) {
      const c = parkNear(COURSE, { x: p.x + dx, z: -p.d + dz }, i)!; expect(c).not.toBeNull(); expect(['fairway', 'rough', 'path']).toContain(COURSE.surface(c.x, c.z)); expect(COURSE.greenSdf(c.x, -c.z)).toBeGreaterThan(4); expect(Math.hypot(c.x - p.x, c.z + p.d)).toBeLessThan(38);
    } const t = teeSpot(i, 0), c = parkNear(COURSE, t, 0)!; expect(['fairway', 'rough', 'path']).toContain(COURSE.surface(c.x, c.z)); });
    expect(TEES.length).toBe(54);
  });
});
