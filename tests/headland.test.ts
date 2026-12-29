import { describe, expect, it } from 'vitest';
import { CARDS, SEA, SITES, cardOf, courseOf, fairLie, lineOfPlay, onHole, pinOf, siteOn, surfaceAt, teeSpot, upTop } from '../shared/course';
import { dice, planShot } from '../shared/bot';
import { simulateShot } from '../shared/physics';
import { afterShot, newRound, strokesTotal } from '../shared/round';
import { ballAt, evaluateSwing, fromLie } from '../shared/swing';
import { drive, parkNear, parked } from '../shared/cart';
import { litAt } from '../shared/hours';
import { venueOf } from '../shared/venues';
const land = courseOf(1), v = venueOf('course', 'head'), N = Array.from({ length: 18 }, (_, i) => i + 18);

describe('Cobble Cove', () => {
  it('follows the card of the links it is modelled on, under a name of its own', () => {
    expect(cardOf('head')).toMatchObject({ first: 18, last: 35, par: 72 }); expect(CARDS.slice(18, 36).map((h) => h.par)).toEqual([4, 5, 4, 4, 3, 5, 3, 4, 4, 4, 4, 3, 4, 5, 4, 4, 3, 5]);
    expect([...CARDS.slice(18, 36).map((h) => h.index)].sort((a, b) => a - b)).toEqual(Array.from({ length: 18 }, (_, i) => i + 1)); expect(JSON.stringify([SITES[1], CARDS.slice(18, 36)])).not.toMatch(/pebble/i); expect(siteOn('headin')).toBe(1); expect(v.site).toBe(1);
  });
  it('is as long on the ground as on the card, give or take a corner', () => { for (const i of N) { let l = 0; const n = CARDS[i].length; for (let a = 0; a < n; a += 2) { const p = onHole(i, a, 0), q = onHole(i, Math.min(a + 2, n), 0); l += Math.hypot(p.x - q.x, p.d - q.d); } expect(Math.abs(l - n), `hole ${i - 17}`).toBeLessThan(6); } });
  it('has level tees, flags on greens, and trees off the playing ground', () => {
    for (const i of N) { for (let k = 0; k < 10; k++) { const t = teeSpot(i, k); expect(surfaceAt(t.x, t.z), `tee ${i - 17}`).toBe('tee'); } const p = pinOf(i); expect(surfaceAt(p.x, -p.d)).toBe('green'); expect(v.normal(p.x, -p.d).y).toBeGreaterThan(0.995); }
    // Two trees stand in the last fairway, as they do on the links this follows.
    expect(land.TREES.filter((t) => !['rough', 'jungle', 'beach'].includes(surfaceAt(t.x, t.z))).length).toBe(2);
  });
  it('has small greens and the sea beside nine of its holes', () => {
    const near = N.filter((i) => { for (let a = 0; a <= CARDS[i].length; a += 10) for (const s of [-95, -75, -55, -40, -25, 25, 40, 55, 75, 95]) { const p = onHole(i, a, s); if (v.height(p.x, -p.d) < SEA) return true; } return false; }); expect(near.length).toBeGreaterThanOrEqual(9);
  });
  it('has a path a cart can be driven round, tee to tee, that never runs off a cliff', () => {
    land.PATHS.forEach((path, i) => {
      const route = path.pts.map((p) => ({ x: p.x, z: -p.d })), c = parked({ x: route[1].x, z: route[1].z, yaw: Math.atan2(route[2].x - route[1].x, -(route[2].z - route[1].z)) * (180 / Math.PI) }); let n = 2, t = 0;
      while (n < route.length && t < 260) { const q = route[n], dx = q.x - c.x, dz = q.z - c.z; if (Math.hypot(dx, dz) < 3.5) { n++; continue; } let turn = Math.atan2(dx, -dz) - c.yaw; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); drive(v, c, { go: Math.abs(turn) > 0.5 ? 0.25 : 0.9, turn: Math.max(-1, Math.min(1, turn * 2.5)), brake: false }, 1 / 30); t += 1 / 30; }
      expect(n, `hole ${i + 1} stuck at ${c.x.toFixed(0)}, ${c.z.toFixed(0)}`).toBe(route.length); expect(Math.min(...path.pts.map((p) => land.shoreAt(p.x, p.d)))).toBeGreaterThan(10);
    });
  }, 20000);
  it('leaves the cart by every tee, on both courses, where it can be driven straight off', () => {
    for (let h = 0; h < 36; h++) for (const slot of [0, 4]) { const on = h < 18 ? venueOf('course', 'full') : v, t = teeSpot(h, slot), c = parkNear(on, t, (lineOfPlay(h, t.x, t.z) * Math.PI) / 180)!, from = { x: c.x, z: c.z }; for (let k = 0; k < 40; k++) drive(on, c, { go: 1, turn: 0, brake: false }, 1 / 30); expect(Math.hypot(c.x - from.x, c.z - from.z), `hole ${h + 1}`).toBeGreaterThan(3); }
  });
  it('takes a ball at the foot of a cliff back up to the top, for a stroke', () => {
    let n = 0; for (const i of [23, 25]) for (let a = 200; a < CARDS[i].length - 10; a += 6) for (let s = 0; s < 50; s += 5) { const p = onHole(i, a, s), top = upTop(i, p.x, -p.d); if (!top) continue; n++; expect(v.height(top.x, top.z)).toBeGreaterThan(v.height(p.x, -p.d) + 3); expect(v.normal(top.x, top.z).y).toBeGreaterThan(0.85); expect(['beach', 'water']).not.toContain(surfaceAt(top.x, top.z)); }
    expect(n).toBeGreaterThan(20);
    const out = afterShot({ ...newRound(0, 'head'), hole: 23, strokes: 1 }, 0, (() => { for (let a = 200; a < 450; a += 3) for (let s = 10; s < 50; s += 3) { const p = onHole(23, a, s); if (surfaceAt(p.x, -p.d) === 'beach' && upTop(23, p.x, -p.d)) return { carry: 0, total: 0, apex: 0, offline: 0, duration: 1, rest: { x: p.x, y: 0, z: -p.d }, surface: 'beach' as const, holed: false, dry: { x: p.x, z: -p.d } }; } throw new Error('no cliff'); })()); expect(out.outcome).toBe('water'); expect(out.round.strokes).toBe(3);
  });
  it('is lit after dark on every hole', () => { for (const i of N) for (let a = 0; a <= CARDS[i].length; a += 8) { const p = onHole(i, a, 0); if (v.height(p.x, -p.d) > SEA + 1) expect(litAt(land.FLOODS, p.x, -p.d), `hole ${i - 17} at ${a}`).toBeGreaterThan(0.15); } });
  it('can be got round by a computer golfer, who finishes every hole', () => {
    let r = newRound(0, 'head'), shots = 0; const rand = dice(7);
    while (!r.done && shots < 160) { const p = planShot(r.hole, r.lie, 12, undefined, rand), l = fromLie(v, evaluateSwing(p.swing, p.club, 'right', p.aim).launch, r.lie.x, r.lie.z, p.aim, p.club); r = afterShot(r, 0, simulateShot(l, ballAt(v, r.lie.x, r.lie.z, p.club), p.aim, v)).round; shots++; expect(surfaceAt(r.lie.x, r.lie.z)).not.toBe('water'); expect(r.strokes).toBeLessThan(15); }
    expect(r.done).toBe(true); expect(strokesTotal(r)).toBeLessThan(110); expect(strokesTotal(r)).toBeGreaterThan(65);
  }, 30000);
  it('gives a playable lie for a ball lost anywhere near a hole', () => { for (const i of N) for (let a = 0; a < CARDS[i].length; a += 17) for (const s of [-38, -24, -10, 0, 12, 26, 38]) { const p = onHole(i, a, s), l = fairLie(i, p.x, -p.d); expect(surfaceAt(l.x, l.z), `hole ${i - 17} at ${a}, ${s}`).not.toBe('water'); } });
});
