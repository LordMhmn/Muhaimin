import { describe, expect, it } from 'vitest';
import { BENCHES, BUNKERS, CHIPPING, PALMS, PARK, PATHS, PAVILION, PINS, PRACTICE, PUTTING, SIGNS, TARGETS, bunkerSdf, greenSdf, groundHeight, parkSdf, pathSdf, surfaceAt } from '../shared/range';
import { HOLE_RADIUS, simulateShot } from '../shared/physics';
import { shotDeed } from '../shared/rewards';
import { ballAt, evaluateSwing, fromLie, pureSwing } from '../shared/swing';
import { FITTINGS, RANGE } from '../shared/venue';
import { canStand, placeProblem, standing, walk } from '../shared/walk';

const aimAt = (x: number, z: number, t: { x: number; d: number }) => (Math.atan2(t.x - x, t.d + z) * 180) / Math.PI;
/** The best of many lengths and lines, as somebody practising finds it. */
const putts = (x: number, z: number, t: { x: number; d: number }) => { const m = Math.hypot(t.x - x, t.d + z); for (let n = 0; n < 48; n++) for (let k = 0.9; k < 2.6; k += 0.12) { const aim = aimAt(x, z, t) + (n % 2 ? -1 : 1) * Math.ceil(n / 2) * 0.6, r = simulateShot(fromLie(RANGE, { speed: Math.sqrt(m) * k, launchDeg: 1, azimuthDeg: aim, backspin: 0, sidespin: 0 }, x, z, aim, 'PT'), ballAt(RANGE, x, z, 'PT'), aim, RANGE); if (r.holed && Math.abs(r.rest.x - t.x) < 0.1 && Math.abs(r.rest.z + t.d) < 0.1) return r; } return null; };
describe('the practice ground', () => {
  it('has every hole on its own green, well inside it and not on a steep part, and no two together', () => {
    expect(PRACTICE.filter((p) => p.on === 'putting')).toHaveLength(6); expect(PRACTICE.filter((p) => p.on === 'chipping')).toHaveLength(2);
    for (const p of PINS) { expect(greenSdf(p.x, p.d), p.id).toBeLessThan(-1.5); expect(surfaceAt(p.x, -p.d)).toBe('green'); expect(1 - RANGE.normal(p.x, -p.d).y, p.id).toBeLessThan(0.0025); for (const q of PINS) if (q !== p) expect(Math.hypot(p.x - q.x, p.d - q.d)).toBeGreaterThan(3.5); }
  });
  it('takes a putt into every hole on it, and a ball that stops beside one stays up', () => {
    for (const p of PRACTICE) { const from = [0, 1, 2, 3, 4, 5].map((k) => ({ x: p.x + Math.cos(k) * 2.2, z: -p.d + Math.sin(k) * 2.2 })).find((q) => greenSdf(q.x, -q.z) < -0.5)!, r = putts(from.x, from.z, p); expect(r, p.id).not.toBeNull(); expect(r!.rest.x).toBeCloseTo(p.x, 5); expect(r!.surface).toBe('green'); }
    const p = PRACTICE[0], r = simulateShot({ speed: 0.6, launchDeg: 1, azimuthDeg: -90, backspin: 0, sidespin: 0 }, ballAt(RANGE, p.x + 1.5, -p.d, 'PT'), -90, RANGE); expect(r.holed).toBeFalsy();
  });
  it('is not flat, but nowhere too steep to stop a ball', () => {
    let low = 9, high = -9, steep = 0; for (let x = PUTTING.x - 13; x < PUTTING.x + 13; x += 0.5) for (let d = PUTTING.d - 11; d < PUTTING.d + 11; d += 0.5) if (greenSdf(x, d) < -0.3) { const h = groundHeight(x, -d), n = RANGE.normal(x, -d); low = Math.min(low, h); high = Math.max(high, h); steep = Math.max(steep, Math.hypot(n.x, n.z) / n.y); }
    expect(high - low).toBeGreaterThan(0.2); expect(steep).toBeLessThan(0.085);
  });
  it('lets a wedge pitch onto the chipping green from the lawn, and out of the sand', () => {
    const land = (x: number, z: number) => { let on = 0; for (let s = 0.2; s <= 0.8; s += 0.05) { const t = PRACTICE[7], aim = aimAt(x, z, t), g = evaluateSwing({ ...pureSwing(), length: s, speed: 2.2 + 2.4 * s }, 'SW', 'right', aim), r = simulateShot(fromLie(RANGE, g.launch, x, z, aim, 'SW'), ballAt(RANGE, x, z, 'SW'), aim, RANGE); if (r.surface === 'green') on++; } return on; };
    expect(surfaceAt(-43, 27)).toBe('fairway'); expect(land(-43, 27)).toBeGreaterThan(0); expect(surfaceAt(-35.6, 7)).toBe('sand'); expect(land(-35.6, 7)).toBeGreaterThan(0);
  });
  it('is a level lawn with nothing in the way of anything else', () => {
    for (const p of PALMS) { expect(pathSdf(p.x, -p.z)).toBeGreaterThan(0.5); expect(greenSdf(p.x, -p.z)).toBeGreaterThan(2); expect(Math.abs(p.x) < PAVILION.hx + 1 && Math.abs(p.z - PAVILION.z) < PAVILION.hz + 1).toBe(false); for (const g of SIGNS) expect(Math.hypot(p.x - g.x, p.z - g.z)).toBeGreaterThan(1.8); }
    for (const l of PATHS) for (const q of l) { expect(greenSdf(q.x, q.d)).toBeGreaterThan(1.5); expect(bunkerSdf(q.x, q.d)).toBeGreaterThan(1.3); expect(Math.abs(groundHeight(q.x, -q.d))).toBeLessThan(0.25); expect(canStand(RANGE, q.x, -q.d)).toBe(true); }
    for (const x of [-15, 0, 15]) expect(groundHeight(x, 25)).toBeCloseTo(0, 1); expect(parkSdf(0, PARK.back - 3)).toBeGreaterThan(0);
  });
  it('can be walked to from the bays, and through the pavilion', () => {
    const go = (from: [number, number], legs: [number, number][]) => { const w = standing(...from); for (const [x, z] of legs) for (let t = 0; t < 60 * 30 && Math.hypot(x - w.x, z - w.z) > 0.3; t++) { const l = Math.hypot(x - w.x, z - w.z); walk(RANGE, w, { x: (x - w.x) / l, z: (z - w.z) / l, run: true, jump: false }, 1 / 60); } return w; };
    for (const p of [PUTTING, CHIPPING]) { const s = Math.sign(p.x), w = go([s * 2, 1.2], [[s * 3, 7], [s * 4, 13.2], [s * 30, 13.4], [p.x, -p.d + 0.5]]); expect(Math.hypot(w.x - p.x, w.z + p.d)).toBeLessThan(1.5); }
    const w = go([4, 13], [[4.4, 17.5]]); expect(w.z).toBeGreaterThan(17); expect(RANGE.deck(w.x, w.z)).toBe(PAVILION.floor); const wall = go([w.x, w.z], [[6.3, 17.5], [6.3, 26]]); expect(wall.z).toBeLessThan(21);
    for (const f of FITTINGS) expect(canStand(RANGE, f.x, f.z)).toBe(false); for (const b of BENCHES) expect(canStand(RANGE, b.x, b.z)).toBe(false); expect(placeProblem(RANGE, 5, 17)).toBe('Not on the deck');
  });
  it('lets the ball into the distance holes too, and pays nothing for holing out on it', () => {
    for (const t of TARGETS) expect(RANGE.cupNear!(t.x + HOLE_RADIUS, -t.d)).toEqual({ x: t.x, z: -t.d }); expect(RANGE.cupNear!(0, 0)).toBeNull();
    const p = PRACTICE[2], r = putts(p.x + 2.2, -p.d, p) ?? putts(p.x - 2.2, -p.d, p)!; expect(shotDeed('PT', 5, null, { x: p.x + 5, z: -p.d }, r, null)).toMatchObject({ sunk: null }); expect(BUNKERS.length).toBe(15);
  });
});
