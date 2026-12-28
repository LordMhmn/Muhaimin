import { describe, expect, it } from 'vitest';
import { CARDS, SEA, SITES, cardOf, courseOf, fairLie, onHole, pinOf, siteOn, surfaceAt, teeSpot } from '../shared/course';
import { dice, planShot } from '../shared/bot';
import { simulateShot } from '../shared/physics';
import { afterShot, newRound, strokesTotal } from '../shared/round';
import { ballAt, evaluateSwing, fromLie } from '../shared/swing';
import { litAt } from '../shared/hours';
import { venueOf } from '../shared/venues';
const land = courseOf(1), v = venueOf('course', 'head'), N = Array.from({ length: 18 }, (_, i) => i + 18);

describe('Cormorant Head', () => {
  it('follows the card of the links it is modelled on, under a name of its own', () => {
    expect(cardOf('head')).toMatchObject({ first: 18, last: 35, par: 72 }); expect(CARDS.slice(18).map((h) => h.par)).toEqual([4, 5, 4, 4, 3, 5, 3, 4, 4, 4, 4, 3, 4, 5, 4, 4, 3, 5]);
    expect([...CARDS.slice(18).map((h) => h.index)].sort((a, b) => a - b)).toEqual(Array.from({ length: 18 }, (_, i) => i + 1)); expect(JSON.stringify([SITES[1], CARDS.slice(18)])).not.toMatch(/pebble/i); expect(siteOn('headin')).toBe(1); expect(v.site).toBe(1);
  });
  it('is as long on the ground as on the card, give or take a corner', () => { for (const i of N) { let l = 0; const n = CARDS[i].length; for (let a = 0; a < n; a += 2) { const p = onHole(i, a, 0), q = onHole(i, Math.min(a + 2, n), 0); l += Math.hypot(p.x - q.x, p.d - q.d); } expect(Math.abs(l - n), `hole ${i - 17}`).toBeLessThan(6); } });
  it('has level tees, flags on greens, and trees off the playing ground', () => {
    for (const i of N) { for (let k = 0; k < 10; k++) { const t = teeSpot(i, k); expect(surfaceAt(t.x, t.z), `tee ${i - 17}`).toBe('tee'); } const p = pinOf(i); expect(surfaceAt(p.x, -p.d)).toBe('green'); expect(v.normal(p.x, -p.d).y).toBeGreaterThan(0.995); }
    // One tree stands in the last fairway, as it does on the links this follows.
    expect(land.TREES.filter((t) => !['rough', 'jungle', 'beach'].includes(surfaceAt(t.x, t.z))).length).toBe(1);
  });
  it('has small greens and the sea beside nine of its holes', () => {
    const near = N.filter((i) => { for (let a = 0; a <= CARDS[i].length; a += 10) for (const s of [-65, -55, -40, -25, 25, 40, 55, 65]) { const p = onHole(i, a, s); if (v.height(p.x, -p.d) < SEA) return true; } return false; }); expect(near.length).toBeGreaterThanOrEqual(9);
  });
  it('is lit after dark on every hole', () => { for (const i of N) for (let a = 0; a <= CARDS[i].length; a += 8) { const p = onHole(i, a, 0); if (v.height(p.x, -p.d) > SEA + 1) expect(litAt(land.FLOODS, p.x, -p.d), `hole ${i - 17} at ${a}`).toBeGreaterThan(0.15); } });
  it('can be got round by a computer golfer, who finishes every hole', () => {
    let r = newRound(0, 'head'), shots = 0; const rand = dice(7);
    while (!r.done && shots < 160) { const p = planShot(r.hole, r.lie, 12, undefined, rand), l = fromLie(v, evaluateSwing(p.swing, p.club, 'right', p.aim).launch, r.lie.x, r.lie.z, p.aim, p.club); r = afterShot(r, 0, simulateShot(l, ballAt(v, r.lie.x, r.lie.z, p.club), p.aim, v)).round; shots++; expect(surfaceAt(r.lie.x, r.lie.z)).not.toBe('water'); expect(r.strokes).toBeLessThan(15); }
    expect(r.done).toBe(true); expect(strokesTotal(r)).toBeLessThan(110); expect(strokesTotal(r)).toBeGreaterThan(65);
  }, 30000);
  it('gives a playable lie for a ball lost anywhere near a hole', () => { for (const i of N) for (let a = 0; a < CARDS[i].length; a += 17) for (const s of [-38, -24, -10, 0, 12, 26, 38]) { const p = onHole(i, a, s), l = fairLie(i, p.x, -p.d); expect(surfaceAt(l.x, l.z), `hole ${i - 17} at ${a}, ${s}`).not.toBe('water'); } });
});
