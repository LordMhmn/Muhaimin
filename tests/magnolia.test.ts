import { describe, expect, it } from 'vitest';
import { CARDS, SITES, cardOf, courseOf, fairLie, lineOfPlay, onHole, pinOf, siteOn, surfaceAt, teeSpot } from '../shared/course';
import { dice, planShot } from '../shared/bot';
import { simulateShot } from '../shared/physics';
import { afterShot, newRound, strokesTotal } from '../shared/round';
import { ballAt, evaluateSwing, fromLie } from '../shared/swing';
import { drive, parkNear, parked } from '../shared/cart';
import { litAt } from '../shared/hours';
import { venueOf } from '../shared/venues';
const land = courseOf(2), v = venueOf('course', 'pines'), N = Array.from({ length: 18 }, (_, i) => i + 36);

describe('Magnolia National', () => {
  it('follows the card of the course it is modelled on, under a name and hole names of its own', () => {
    expect(cardOf('pines')).toMatchObject({ first: 36, last: 53, par: 72 }); expect(CARDS.slice(36, 54).map((h) => h.par)).toEqual([4, 5, 4, 3, 4, 3, 4, 5, 4, 4, 4, 3, 5, 4, 5, 3, 4, 4]);
    expect([...CARDS.slice(36, 54).map((h) => h.index)].sort((a, b) => a - b)).toEqual(Array.from({ length: 18 }, (_, i) => i + 1)); expect(JSON.stringify([SITES[2], CARDS.slice(36, 54)])).not.toMatch(/augusta|masters|amen corner|golden bell/i); expect(siteOn('pinesin')).toBe(2); expect(v.site).toBe(2);
  });
  it('is as long on the ground as on the card, give or take a corner', () => { for (const i of N) { let l = 0; const n = CARDS[i].length; for (let a = 0; a < n; a += 2) { const p = onHole(i, a, 0), q = onHole(i, Math.min(a + 2, n), 0); l += Math.hypot(p.x - q.x, p.d - q.d); } expect(Math.abs(l / n - 1), `hole ${i - 35}`).toBeLessThan(0.05); } });
  it('has level tees clear of the water, flags on greens, and trees off the playing ground', () => {
    for (const i of N) { for (let k = 0; k < 10; k++) { const t = teeSpot(i, k); expect(surfaceAt(t.x, t.z), `tee ${i - 35}`).toBe('tee'); } const p = pinOf(i); expect(surfaceAt(p.x, -p.d)).toBe('green'); expect(v.normal(p.x, -p.d).y).toBeGreaterThan(0.995); }
    for (const t of land.TEES) for (const a of [-4, 0, 4]) for (const b of [-3, 0, 3]) expect(surfaceAt(t.x + a, -(t.d + b))).not.toBe('water');
    expect(land.TREES.filter((t) => ['green', 'tee', 'path', 'water', 'sand'].includes(surfaceAt(t.x, t.z))).length).toBe(0); expect(land.TREES.filter((t) => surfaceAt(t.x, t.z) === 'fairway').length).toBeLessThanOrEqual(3);
  });
  it('asks for a carry over water at the 12th, 13th, 15th and 16th, and nowhere on the front nine', () => {
    const wet = N.map((i) => { const L = CARDS[i].length; for (let a = 20; a < L - 5; a += 2) { const p = onHole(i, a, 0); if (surfaceAt(p.x, -p.d) === 'water') return true; } return false; });
    for (const h of [12, 13, 15]) expect(wet[h - 1], `hole ${h}`).toBe(true); expect(wet.slice(0, 9).some(Boolean)).toBe(false);
    let left = false; for (let a = 60; a < 155; a += 4) for (const s of [-20, -12]) { const p = onHole(51, a, s); if (surfaceAt(p.x, -p.d) === 'water') left = true; } expect(left).toBe(true);
  });
  it('is lit after dark on every hole', () => { for (const i of N) for (let a = 0; a <= CARDS[i].length; a += 8) { const p = onHole(i, a, 0); if (surfaceAt(p.x, -p.d) !== 'water') expect(litAt(land.FLOODS, p.x, -p.d), `hole ${i - 35} at ${a}`).toBeGreaterThan(0.1); } });
  it('leaves the cart by every tee where it can be driven straight off', () => {
    for (const h of N) for (const slot of [0, 4]) { const t = teeSpot(h, slot), c = parkNear(v, t, (lineOfPlay(h, t.x, t.z) * Math.PI) / 180)!, from = { x: c.x, z: c.z }; for (let k = 0; k < 40; k++) drive(v, c, { go: 1, turn: 0, brake: false }, 0.05); expect(Math.hypot(c.x - from.x, c.z - from.z), `hole ${h - 35}`).toBeGreaterThan(3); }
  });
  it('can be got round by a computer golfer, who finishes every hole', () => {
    let r = newRound(0, 'pines'), shots = 0; const rand = dice(7);
    while (!r.done && shots < 160) { const p = planShot(r.hole, r.lie, 12, undefined, rand), l = fromLie(v, evaluateSwing(p.swing, p.club, 'right', p.aim).launch, r.lie.x, r.lie.z, p.aim, p.club); r = afterShot(r, 0, simulateShot(l, ballAt(v, r.lie.x, r.lie.z, p.club), p.aim, v)).round; shots++; expect(surfaceAt(r.lie.x, r.lie.z)).not.toBe('water'); expect(r.strokes).toBeLessThan(15); }
    expect(r.done).toBe(true); expect(strokesTotal(r)).toBeLessThan(112); expect(strokesTotal(r)).toBeGreaterThan(65);
  }, 30000);
  it('gives a playable lie for a ball lost anywhere near a hole', () => { for (const i of N) for (let a = 0; a < CARDS[i].length; a += 17) for (const s of [-50, -24, -10, 0, 12, 26, 50]) { const p = onHole(i, a, s), l = fairLie(i, p.x, -p.d); expect(surfaceAt(l.x, l.z)).not.toBe('water'); } });
});

describe.each([[0, 'full', 0.155], [1, 'head', 0.155], [2, 'pines', 0.155], [3, 'auld', 0.155], [4, 'lagoon', 0.155], [5, 'sands', 0.155], [6, 'steel', 0.155]] as const)('The cart path of course %i', (site, route, most) => {
  const c = courseOf(site), on = venueOf('course', route);
  it('climbs gently, lies level from side to side, and keeps off sand, greens, tees and water', () => {
    for (const p of c.PATHS) for (let k = 6; k < p.pts.length; k++) {
      const a = p.pts[k - 6], b = p.pts[k], l = Math.hypot(b.x - a.x, b.d - a.d); if (l < 4 || c.BRIDGES.some((g) => [a, b].some((q) => Math.hypot(g.x - q.x, g.d - q.d) < g.half + 6))) continue; const at = `${b.x.toFixed(0)},${b.d.toFixed(0)}`, climb = Math.abs(c.groundHeight(b.x, -b.d) - c.groundHeight(a.x, -a.d)) / l; expect(climb, `climb at ${at}`).toBeLessThan(most);
      const nx = (b.d - a.d) / l, nd = -(b.x - a.x) / l, tilt = Math.abs(c.groundHeight(b.x + nx, -(b.d + nd)) - c.groundHeight(b.x - nx, -(b.d - nd))) / 2; expect(tilt, `tilt at ${at}`).toBeLessThan(0.13);
      expect(['sand', 'green', 'tee', 'water'], at).not.toContain(on.surface(b.x, -b.d));
    }
  });
  it('can be driven round, tee to tee', () => {
    c.PATHS.forEach((path, i) => {
      const r = path.pts.map((p) => ({ x: p.x, z: -p.d })), k = parked({ x: r[1].x, z: r[1].z, yaw: Math.atan2(r[2].x - r[1].x, -(r[2].z - r[1].z)) * (180 / Math.PI) }); let n = 2, t = 0;
      while (n < r.length && t < 260) { const q = r[n], dx = q.x - k.x, dz = q.z - k.z; if (Math.hypot(dx, dz) < 3.5) { n++; continue; } let turn = Math.atan2(dx, -dz) - k.yaw; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); drive(on, k, { go: Math.abs(turn) > 0.7 ? 0.35 : 0.8, turn: Math.max(-1, Math.min(1, turn * 2.5)), brake: false }, 1 / 30); t += 1 / 30; }
      expect(n, `hole ${i + 1} stuck at ${k.x.toFixed(0)}, ${k.z.toFixed(0)}`).toBe(r.length);
    });
  }, 20000);
});
