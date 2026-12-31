import { describe, expect, it } from 'vitest';
import { CARDS, SITES, cardOf, courseOf, fairLie, lineOfPlay, onHole, pinOf, siteOn, surfaceAt, teeSpot } from '../shared/course';
import { dice, planShot } from '../shared/bot';
import { drive, parkNear } from '../shared/cart';
import { litAt } from '../shared/hours';
import { simulateShot } from '../shared/physics';
import { afterShot, newRound, strokesTotal } from '../shared/round';
import { ballAt, evaluateSwing, fromLie } from '../shared/swing';
import { venueOf } from '../shared/venues';
const land = courseOf(5), v = venueOf('course', 'sands'), N = Array.from({ length: 18 }, (_, i) => i + 90);

describe('Longleaf Sands', () => {
  it('follows the card of the course it is modelled on, under a name and hole names of its own', () => {
    expect(cardOf('sands')).toMatchObject({ first: 90, last: 107, par: 72 }); expect(CARDS.slice(90, 108).map((h) => h.par)).toEqual([4, 4, 4, 5, 5, 3, 4, 4, 3, 5, 4, 4, 4, 4, 3, 5, 3, 4]);
    expect(CARDS.slice(90, 108).map((h) => h.index).sort((a, b) => a - b)).toEqual(Array.from({ length: 18 }, (_, i) => i + 1)); expect(JSON.stringify([SITES[5], CARDS.slice(90, 108)])).not.toMatch(/pinehurst|ross|no\. ?2|carolina hotel/i); expect(siteOn('sands')).toBe(5); expect(v.site).toBe(5);
  });
  it('is as long on the ground as on the card, give or take a corner', () => { for (const i of N) { let l = 0; const n = CARDS[i].length; for (let a = 0; a < n; a += 2) { const p = onHole(i, a, 0), q = onHole(i, Math.min(a + 2, n), 0); l += Math.hypot(p.x - q.x, p.d - q.d); } expect(Math.abs(l / n - 1), `hole ${i - 89}`).toBeLessThan(0.05); } });
  it('has level tees and flags well inside the greens', () => {
    for (const i of N) { for (let k = 0; k < 10; k++) { const t = teeSpot(i, k); expect(surfaceAt(t.x, t.z), `tee ${i - 89}`).toBe('tee'); } const p = pinOf(i); expect(surfaceAt(p.x, -p.d)).toBe('green'); expect(land.greenSdf(p.x, p.d), `flag ${i - 89}`).toBeLessThan(-3); expect(v.normal(p.x, -p.d).y).toBeGreaterThan(0.99); }
  });
  it('keeps every hole, from tee to green, inside its own grounds', () => { for (const i of N) for (let a = -8; a <= CARDS[i].length + 12; a += 4) for (const s of [-10, 0, 10]) { const p = onHole(i, a, s); expect(land.edgeOf(p.x, p.d), `hole ${i - 89} at ${a}`).toBeLessThan(-10); } });
  it('has greens like upturned bowls: on most sides the ground falls away from them', () => {
    let falls = 0; for (const i of N) { const p = pinOf(i), top = v.height(p.x, -p.d); let low = 0; for (let k = 0; k < 16; k++) { const a = (k * Math.PI) / 8; let r = 1; while (land.greenSdf(p.x + Math.cos(a) * r, p.d + Math.sin(a) * r) < 0) r += 0.5; if (v.height(p.x + Math.cos(a) * (r + 4), -(p.d + Math.sin(a) * (r + 4))) < top) low++; } if (low >= 8) falls++; } expect(falls).toBeGreaterThanOrEqual(13);
  });
  it('is sand and wiregrass, with only one pond', () => { expect(land.POOLS.length).toBe(1); expect(land.SANDS.length).toBeGreaterThan(100); expect(land.BUSHES.filter((b) => b.kind === 0 || b.kind === 3).length).toBeGreaterThan(9000); expect(land.TREES.filter((t) => t.form === 0).length).toBeGreaterThan(2000); });
  it('leaves the way open for tee shots: no trunk within a stride of the line', () => { for (const i of N) for (let a = 0; a < 90; a += 2) { const p = onHole(i, a, 0); for (const t of land.TREES) if (Math.abs(t.x - p.x) < 4 && Math.abs(t.z + p.d) < 4) expect(Math.hypot(t.x - p.x, t.z + p.d), `hole ${i - 89} at ${a}`).toBeGreaterThan(3); } });
  it('is lit after dark on every hole', () => { for (const i of N) for (let a = 0; a <= CARDS[i].length; a += 8) { const p = onHole(i, a, 0); if (surfaceAt(p.x, -p.d) !== 'water') expect(litAt(land.FLOODS, p.x, -p.d), `hole ${i - 89} at ${a}`).toBeGreaterThan(0.1); } });
  it('leaves the cart by every tee where it can be driven straight off', () => {
    for (const h of N) for (const slot of [0, 4]) { const t = teeSpot(h, slot), c = parkNear(v, t, (lineOfPlay(h, t.x, t.z) * Math.PI) / 180)!, from = { x: c.x, z: c.z }; for (let k = 0; k < 40; k++) drive(v, c, { go: 1, turn: 0, brake: false }, 0.05); expect(Math.hypot(c.x - from.x, c.z - from.z), `hole ${h - 89}`).toBeGreaterThan(3); }
  });
  it('can be got round by a computer golfer, who gets out of the bunkers and finishes every hole', () => {
    for (const seed of [7, 11, 23]) { let r = newRound(0, 'sands'), shots = 0, sand = 0; const rand = dice(seed);
      while (!r.done && shots < 170) { if (surfaceAt(r.lie.x, r.lie.z) === 'sand') sand++; const p = planShot(r.hole, r.lie, 12, undefined, rand), l = fromLie(v, evaluateSwing(p.swing, p.club, 'right', p.aim).launch, r.lie.x, r.lie.z, p.aim, p.club); r = afterShot(r, 0, simulateShot(l, ballAt(v, r.lie.x, r.lie.z, p.club), p.aim, v)).round; shots++; expect(surfaceAt(r.lie.x, r.lie.z)).not.toBe('water'); expect(r.strokes, `hole ${r.hole - 89}`).toBeLessThan(15); }
      expect(r.done).toBe(true); expect(strokesTotal(r)).toBeLessThan(115); expect(strokesTotal(r)).toBeGreaterThan(65); expect(sand).toBeLessThan(30); }
  }, 60000);
  it('gives a playable lie for a ball lost anywhere near a hole', () => { for (const i of N) for (let a = 0; a < CARDS[i].length; a += 17) for (const s of [-50, -24, -10, 0, 12, 26, 50]) { const p = onHole(i, a, s), l = fairLie(i, p.x, -p.d); expect(surfaceAt(l.x, l.z)).not.toBe('water'); } });
});
