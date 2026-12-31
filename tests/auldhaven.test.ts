import { describe, expect, it } from 'vitest';
import { CARDS, SITES, cardOf, courseOf, fairLie, lineOfPlay, onHole, pinOf, siteOn, surfaceAt, teeSpot } from '../shared/course';
import { dice, planShot } from '../shared/bot';
import { drive, parkNear } from '../shared/cart';
import { litAt } from '../shared/hours';
import { simulateShot } from '../shared/physics';
import { afterShot, newRound, strokesTotal } from '../shared/round';
import { ballAt, evaluateSwing, fromLie } from '../shared/swing';
import { venueOf } from '../shared/venues';
const land = courseOf(3), v = venueOf('course', 'auld'), N = Array.from({ length: 18 }, (_, i) => i + 54);

describe('Auldhaven', () => {
  it('follows the card of the course it is modelled on, under a name and hole names of its own', () => {
    expect(cardOf('auld')).toMatchObject({ first: 54, last: 71, par: 72 }); expect(CARDS.slice(54, 72).map((h) => h.par)).toEqual([4, 4, 4, 4, 5, 4, 4, 3, 4, 4, 3, 4, 4, 5, 4, 4, 4, 4]);
    expect(CARDS.slice(54, 72).map((h) => h.index).sort((a, b) => a - b)).toEqual(Array.from({ length: 18 }, (_, i) => i + 1)); expect(JSON.stringify([SITES[3], CARDS.slice(54, 72)])).not.toMatch(/st\.? andrews|swilcan|hell bunker|royal|old course|road hole/i); expect(siteOn('auldin')).toBe(3); expect(v.site).toBe(3);
  });
  it('is as long on the ground as on the card, give or take a corner', () => { for (const i of N) { let l = 0; const n = CARDS[i].length; for (let a = 0; a < n; a += 2) { const p = onHole(i, a, 0), q = onHole(i, Math.min(a + 2, n), 0); l += Math.hypot(p.x - q.x, p.d - q.d); } expect(Math.abs(l / n - 1), `hole ${i - 53}`).toBeLessThan(0.05); } });
  it('has level tees, flags well inside the greens, and not a tree on it', () => {
    for (const i of N) { for (let k = 0; k < 10; k++) { const t = teeSpot(i, k); expect(surfaceAt(t.x, t.z), `tee ${i - 53}`).toBe('tee'); } const p = pinOf(i); expect(surfaceAt(p.x, -p.d)).toBe('green'); expect(land.greenSdf(p.x, p.d), `flag ${i - 53}`).toBeLessThan(-3); expect(v.normal(p.x, -p.d).y).toBeGreaterThan(0.995); }
    expect(land.TREES.length).toBe(0);
  });
  it('shares its greens between the way out and the way home, as links used to', () => {
    // Walking from one flag to the other never leaves the green.
    let shared = 0; for (let a = 0; a < 18; a++) for (let b = a + 1; b < 18; b++) { const p = pinOf(54 + a), q = pinOf(54 + b), l = Math.hypot(p.x - q.x, p.d - q.d); if (l > 110) continue; let on = true; for (let t = 0; t <= 1; t += 0.05) if (land.greenSdf(p.x + (q.x - p.x) * t, p.d + (q.d - p.d) * t) > 2) on = false; if (on) shared++; } expect(shared).toBeGreaterThanOrEqual(6);
  });
  it('asks for the burn to be carried to reach the first green, and has the sea beside it at the far end', () => {
    let wet = false; for (let a = 250; a < CARDS[54].length; a++) { const p = onHole(54, a, 0); if (surfaceAt(p.x, -p.d) === 'water') wet = true; } expect(wet).toBe(true); expect(land.shoreAt(pinOf(64).x, pinOf(64).d)).toBeLessThan(260);
  });
  it('has over a hundred pot bunkers: a wall to the knee and higher all round, a level floor, and a way out for whoever walks in', () => {
    expect(land.SANDS.length).toBeGreaterThan(100); for (const s of land.SANDS) {
      let x = s.x, d = s.d, best = 1; for (let i = -14; i <= 14; i++) for (let j = -14; j <= 14; j++) { const u = s.x + (i / 14) * (s.rx + 2), w = s.d + (j / 14) * (s.rd + 2), k = land.bunkerSdf(u, w); if (k < best) { best = k; x = u; d = w; } } const at = `${s.x.toFixed(0)},${s.d.toFixed(0)}`; expect(surfaceAt(x, -d), at).toBe('sand');
      const y = land.groundHeight(x, -d); let low = 9; for (let a = 0; a < 6.28; a += 0.52) for (let q = 0; q < 24; q += 0.2) { const u = x + Math.cos(a) * q, w = d + Math.sin(a) * q; if (land.bunkerSdf(u, w) > 0.3) { low = Math.min(low, land.groundHeight(u, -w) - y); break; } } expect(low, `wall at ${at}`).toBeGreaterThan(0.45); expect(v.normal(x, -d).y, `floor at ${at}`).toBeGreaterThan(0.95);
    }
  });
  it('rolls a ball that ends in a pot back from the wall, where a lofted wedge gets it out toward the flag', () => {
    const r = dice(5); let balls = 0, out = 0; for (const s of land.SANDS) for (let n = 0; n < 3; n++) {
      const hole = s.hole + 54, p = pinOf(hole), a = r() * 360, rad = (a * Math.PI) / 180, plan = planShot(hole, { x: s.x, z: -s.d }, 0, undefined, dice(3)), f = simulateShot(evaluateSwing(plan.swing, '8I', 'right', a).launch, { x: s.x - Math.sin(rad) * 120, y: v.height(s.x, -s.d) + 1, z: -s.d + Math.cos(rad) * 120 }, a, v), { x, z } = f.rest; if (surfaceAt(x, z) !== 'sand') continue;
      expect(land.bunkerSdf(x, -z), `rests at ${x.toFixed(0)},${z.toFixed(0)}`).toBeLessThan(-0.9); const aim = (Math.atan2(p.x - x, p.d + z) * 180) / Math.PI, q = simulateShot(fromLie(v, evaluateSwing(plan.swing, 'LW', 'right', aim).launch, x, z, aim, 'LW'), ballAt(v, x, z, 'LW'), aim, v); balls++; if (surfaceAt(q.rest.x, q.rest.z) !== 'sand' && Math.hypot(q.rest.x - x, q.rest.z - z) > 3) out++;
    }
    expect(balls).toBeGreaterThan(8); expect(out / balls).toBeGreaterThan(0.9);
  }, 60000);
  it('is lit after dark on every hole', () => { for (const i of N) for (let a = 0; a <= CARDS[i].length; a += 8) { const p = onHole(i, a, 0); if (surfaceAt(p.x, -p.d) !== 'water') expect(litAt(land.FLOODS, p.x, -p.d), `hole ${i - 53} at ${a}`).toBeGreaterThan(0.1); } });
  it('leaves the cart by every tee where it can be driven straight off', () => {
    for (const h of N) for (const slot of [0, 4]) { const t = teeSpot(h, slot), c = parkNear(v, t, (lineOfPlay(h, t.x, t.z) * Math.PI) / 180)!, from = { x: c.x, z: c.z }; for (let k = 0; k < 40; k++) drive(v, c, { go: 1, turn: 0, brake: false }, 0.05); expect(Math.hypot(c.x - from.x, c.z - from.z), `hole ${h - 53}`).toBeGreaterThan(3); }
  });
  it('can be got round by a computer golfer, who gets out of the bunkers and finishes every hole', () => {
    for (const seed of [7, 11, 23]) { let r = newRound(0, 'auld'), shots = 0, sand = 0; const rand = dice(seed);
      while (!r.done && shots < 170) { if (surfaceAt(r.lie.x, r.lie.z) === 'sand') sand++; const p = planShot(r.hole, r.lie, 12, undefined, rand), l = fromLie(v, evaluateSwing(p.swing, p.club, 'right', p.aim).launch, r.lie.x, r.lie.z, p.aim, p.club); r = afterShot(r, 0, simulateShot(l, ballAt(v, r.lie.x, r.lie.z, p.club), p.aim, v)).round; shots++; expect(surfaceAt(r.lie.x, r.lie.z)).not.toBe('water'); expect(r.strokes, `hole ${r.hole - 53}`).toBeLessThan(15); }
      expect(r.done).toBe(true); expect(strokesTotal(r)).toBeLessThan(115); expect(strokesTotal(r)).toBeGreaterThan(65); expect(sand).toBeLessThan(26); }
  }, 60000);
  it('gives a playable lie for a ball lost anywhere near a hole', () => { for (const i of N) for (let a = 0; a < CARDS[i].length; a += 17) for (const s of [-50, -24, -10, 0, 12, 26, 50]) { const p = onHole(i, a, s), l = fairLie(i, p.x, -p.d); expect(surfaceAt(l.x, l.z)).not.toBe('water'); } });
});
