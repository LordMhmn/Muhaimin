import { describe, expect, it } from 'vitest';
import { CARDS, SITES, cardOf, courseOf, fairLie, lineOfPlay, onHole, pinOf, siteOn, surfaceAt, teeSpot } from '../shared/course';
import { dice, planShot } from '../shared/bot';
import { drive, parkNear } from '../shared/cart';
import { litAt } from '../shared/hours';
import { simulateShot } from '../shared/physics';
import { afterShot, newRound, strokesTotal } from '../shared/round';
import { ballAt, evaluateSwing, fromLie } from '../shared/swing';
import { venueOf } from '../shared/venues';
const land = courseOf(4), v = venueOf('course', 'lagoon'), N = Array.from({ length: 18 }, (_, i) => i + 72);

describe('Heron Lagoon', () => {
  it('follows the card of the course it is modelled on, under a name and hole names of its own', () => {
    expect(cardOf('lagoon')).toMatchObject({ first: 72, last: 89, par: 72 }); expect(CARDS.slice(72, 90).map((h) => h.par)).toEqual([4, 5, 3, 4, 4, 4, 4, 3, 5, 4, 5, 4, 3, 4, 4, 5, 3, 4]);
    expect(CARDS.slice(72, 90).map((h) => h.index).sort((a, b) => a - b)).toEqual(Array.from({ length: 18 }, (_, i) => i + 1)); expect(JSON.stringify([SITES[4], CARDS.slice(72, 90)])).not.toMatch(/sawgrass|tpc|players|ponte|stadium/i); expect(siteOn('lagoon')).toBe(4); expect(v.site).toBe(4);
  });
  it('is as long on the ground as on the card, give or take a corner', () => { for (const i of N) { let l = 0; const n = CARDS[i].length; for (let a = 0; a < n; a += 2) { const p = onHole(i, a, 0), q = onHole(i, Math.min(a + 2, n), 0); l += Math.hypot(p.x - q.x, p.d - q.d); } expect(Math.abs(l / n - 1), `hole ${i - 71}`).toBeLessThan(0.05); } });
  it('has level tees and flags well inside the greens', () => {
    for (const i of N) { for (let k = 0; k < 10; k++) { const t = teeSpot(i, k); expect(surfaceAt(t.x, t.z), `tee ${i - 71}`).toBe('tee'); } const p = pinOf(i); expect(surfaceAt(p.x, -p.d)).toBe('green'); expect(land.greenSdf(p.x, p.d), `flag ${i - 71}`).toBeLessThan(-3); expect(v.normal(p.x, -p.d).y).toBeGreaterThan(0.99); }
  });
  it('keeps every tee, the forward ones too, out of the lakes', () => {
    for (const t of land.TEES) for (let u = -4; u <= 4; u++) for (let w = -4; w <= 4; w++) { const x = t.x + u, d = t.d + w; if (land.teeSdf(x, d) < -0.5) expect(land.poolAt(x, d)?.sdf ?? 9, `${t.tee} tee of ${t.hole + 1}`).toBeGreaterThan(0); }
  });
  it('plays its seventeenth to an island, with one narrow way on to it', () => {
    const p = pinOf(88); let wet = 0, walk = 0; for (let a = 0; a < 360; a += 3) { let hit = false; for (let q = 0; q < 34; q += 0.5) if (surfaceAt(p.x + Math.sin((a * Math.PI) / 180) * q, -p.d - Math.cos((a * Math.PI) / 180) * q) === 'water') hit = true; if (hit) wet++; else walk++; }
    expect(wet).toBeGreaterThan(95); expect(walk).toBeGreaterThan(0); let carry = 0; for (let a = 0; a < CARDS[88].length; a++) { const q = onHole(88, a, 0); if (surfaceAt(q.x, -q.d) === 'water') carry++; } expect(carry).toBeGreaterThan(70);
  });
  it('has the lagoon all down the left of the last hole', () => { let wet = 0; for (let a = 0; a < 400; a += 10) for (let s = -45; s < 0; s += 3) { const p = onHole(89, a, s); if (surfaceAt(p.x, -p.d) === 'water') { wet++; break; } } expect(wet).toBeGreaterThan(30); });
  it('leaves the way open for tee shots: no trunk within a stride of the line', () => { for (const i of N) for (let a = 0; a < 90; a += 2) { const p = onHole(i, a, 0); for (const t of land.TREES) if (Math.abs(t.x - p.x) < 4 && Math.abs(t.z + p.d) < 4) expect(Math.hypot(t.x - p.x, t.z + p.d), `hole ${i - 71} at ${a}`).toBeGreaterThan(3); } });
  it('is lit after dark on every hole', () => { for (const i of N) for (let a = 0; a <= CARDS[i].length; a += 8) { const p = onHole(i, a, 0); if (surfaceAt(p.x, -p.d) !== 'water') expect(litAt(land.FLOODS, p.x, -p.d), `hole ${i - 71} at ${a}`).toBeGreaterThan(0.1); } });
  it('leaves the cart by every tee where it can be driven straight off', () => {
    for (const h of N) for (const slot of [0, 4]) { const t = teeSpot(h, slot), c = parkNear(v, t, (lineOfPlay(h, t.x, t.z) * Math.PI) / 180)!, from = { x: c.x, z: c.z }; for (let k = 0; k < 40; k++) drive(v, c, { go: 1, turn: 0, brake: false }, 0.05); expect(Math.hypot(c.x - from.x, c.z - from.z), `hole ${h - 71}`).toBeGreaterThan(3); }
  });
  it('can be got round by a computer golfer, who gets out of the bunkers and finishes every hole', () => {
    for (const seed of [7, 11, 23]) { let r = newRound(0, 'lagoon'), shots = 0, sand = 0; const rand = dice(seed);
      while (!r.done && shots < 170) { if (surfaceAt(r.lie.x, r.lie.z) === 'sand') sand++; const p = planShot(r.hole, r.lie, 12, undefined, rand), l = fromLie(v, evaluateSwing(p.swing, p.club, 'right', p.aim).launch, r.lie.x, r.lie.z, p.aim, p.club); r = afterShot(r, 0, simulateShot(l, ballAt(v, r.lie.x, r.lie.z, p.club), p.aim, v)).round; shots++; expect(surfaceAt(r.lie.x, r.lie.z)).not.toBe('water'); expect(r.strokes, `hole ${r.hole - 71}`).toBeLessThan(15); }
      expect(r.done).toBe(true); expect(strokesTotal(r)).toBeLessThan(115); expect(strokesTotal(r)).toBeGreaterThan(65); expect(sand).toBeLessThan(30); }
  }, 60000);
  it('gives a playable lie for a ball lost anywhere near a hole', () => { for (const i of N) for (let a = 0; a < CARDS[i].length; a += 17) for (const s of [-50, -24, -10, 0, 12, 26, 50]) { const p = onHole(i, a, s), l = fairLie(i, p.x, -p.d); expect(surfaceAt(l.x, l.z)).not.toBe('water'); } });
});
