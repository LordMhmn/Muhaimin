import { describe, expect, it } from 'vitest';
import { CARDS, SITES, cardOf, courseOf, fairLie, lineOfPlay, onHole, pinOf, siteOn, surfaceAt, teeSpot } from '../shared/course';
import { dice, planShot } from '../shared/bot';
import { drive, parkNear } from '../shared/cart';
import { litAt } from '../shared/hours';
import { simulateShot } from '../shared/physics';
import { afterShot, newRound, strokesTotal } from '../shared/round';
import { ballAt, evaluateSwing, fromLie, grabbed, lieAt, pureSwing } from '../shared/swing';
import { standing, walk } from '../shared/walk';
import { venueOf } from '../shared/venues';
const land = courseOf(6), v = venueOf('course', 'steel'), N = Array.from({ length: 18 }, (_, i) => i + 108);

describe('Steelmoor', () => {
  it('follows the card of the course it is modelled on, under a name and hole names of its own', () => {
    expect(cardOf('steel')).toMatchObject({ first: 108, last: 125, par: 70 }); expect(CARDS.slice(108, 126).map((h) => h.par)).toEqual([4, 4, 4, 5, 4, 3, 4, 3, 4, 4, 4, 5, 3, 4, 4, 3, 4, 4]);
    expect(CARDS.slice(108, 126).map((h) => h.index).sort((a, b) => a - b)).toEqual(Array.from({ length: 18 }, (_, i) => i + 1)); expect(JSON.stringify([SITES[6], CARDS.slice(108, 126)])).not.toMatch(/oakmont|fownes|hulton|u\.? ?s\.? open/i); expect(siteOn('steel')).toBe(6); expect(v.site).toBe(6);
  });
  it('is as long on the ground as on the card, give or take a corner', () => { for (const i of N) { let l = 0; const n = CARDS[i].length; for (let a = 0; a < n; a += 2) { const p = onHole(i, a, 0), q = onHole(i, Math.min(a + 2, n), 0); l += Math.hypot(p.x - q.x, p.d - q.d); } expect(Math.abs(l / n - 1), `hole ${i - 107}`).toBeLessThan(0.05); } });
  it('has level tees and flags well inside the greens', () => {
    for (const i of N) { for (let k = 0; k < 10; k++) { const t = teeSpot(i, k); expect(surfaceAt(t.x, t.z), `tee ${i - 107}`).toBe('tee'); } const p = pinOf(i); expect(surfaceAt(p.x, -p.d)).toBe('green'); expect(land.greenSdf(p.x, p.d), `flag ${i - 107}`).toBeLessThan(-3); expect(v.normal(p.x, -p.d).y).toBeGreaterThan(0.99); }
  });
  it('keeps every hole, from tee to green, inside its own grounds', () => { for (const i of N) for (let a = -8; a <= CARDS[i].length + 12; a += 4) for (const s of [-10, 0, 10]) { const p = onHole(i, a, s); expect(land.edgeOf(p.x, p.d), `hole ${i - 107} at ${a}`).toBeLessThan(-10); } });
  it('has the bunker of the third and fourth with its rows of turf: from end to end it is sand, grass, sand, grass', () => {
    const rows = [...Array(41)].map((_, k) => { let turns = 0, was = false; for (let a = 140; a < 330; a += 0.5) { const p = onHole(110, a, -8 - k), sand = land.bunkerSdf(p.x, p.d) < 0; if (sand && !was) turns++; was = sand; } return turns; }); expect(Math.max(...rows)).toBeGreaterThanOrEqual(8);
  });
  it('is parted by a railway in a cutting, with two bridges over it and no other way across', () => {
    expect(land.BRIDGES.length).toBe(2); for (const b of land.BRIDGES) { expect(b.half).toBe(29); const mid = ((b.y0 ?? 0) + (b.y1 ?? 0)) / 2; expect(mid - land.groundHeight(b.x, -b.d), 'high over the rails').toBeGreaterThan(7); }
  });
  it('keeps carts and walkers on the bridges, however they push at the rails', () => {
    for (const b of land.BRIDGES) for (const side of [1, -1]) for (const along of [-18, 0, 18]) {
      const u = Math.sin(b.hd), w = Math.cos(b.hd), x = b.x + u * along, z = -(b.d + w * along), k = { x, z, yaw: b.hd + side * 0.6, v: 0, steer: 0 }; for (let i = 0; i < 150; i++) drive(v, k, { go: 1, turn: side, brake: false }, 1 / 30); const off = Math.abs((k.x - b.x) * w - (-k.z - b.d) * u), on = Math.abs((k.x - b.x) * u + (-k.z - b.d) * w); if (on < b.half - 1) expect(off, 'the cart').toBeLessThan(2);
      const m = standing(x, z); for (let i = 0; i < 150; i++) walk(v, m, { x: side * w, z: side * u, run: true, jump: i % 20 === 0 }, 1 / 30); expect(Math.abs((m.x - b.x) * w - (-m.z - b.d) * u), 'the walker').toBeLessThan(2.2);
    }
  });
  it('is open ground: long straw-coloured grass, hardly a tree inside it, bunkers and ditches everywhere', () => { expect(land.SANDS.length).toBeGreaterThan(120); expect(land.POOLS.length).toBeGreaterThan(7); expect(land.BUSHES.filter((b) => b.kind === 0).length).toBeGreaterThan(15000); expect(land.TREES.length).toBeGreaterThan(500); expect(land.TREES.length).toBeLessThan(1200); });
  it('leaves the way open for tee shots: no trunk within a stride of the line', () => { for (const i of N) for (let a = 0; a < 90; a += 2) { const p = onHole(i, a, 0); for (const t of land.TREES) if (Math.abs(t.x - p.x) < 4 && Math.abs(t.z + p.d) < 4) expect(Math.hypot(t.x - p.x, t.z + p.d), `hole ${i - 107} at ${a}`).toBeGreaterThan(3); } });
  it('is lit after dark on every hole', () => { for (const i of N) for (let a = 0; a <= CARDS[i].length; a += 8) { const p = onHole(i, a, 0); if (surfaceAt(p.x, -p.d) !== 'water') expect(litAt(land.FLOODS, p.x, -p.d), `hole ${i - 107} at ${a}`).toBeGreaterThan(0.1); } });
  it('leaves the cart by every tee where it can be driven straight off', () => {
    for (const h of N) for (const slot of [0, 4]) { const t = teeSpot(h, slot), c = parkNear(v, t, (lineOfPlay(h, t.x, t.z) * Math.PI) / 180)!, from = { x: c.x, z: c.z }; for (let k = 0; k < 40; k++) drive(v, c, { go: 1, turn: 0, brake: false }, 0.05); expect(Math.hypot(c.x - from.x, c.z - from.z), `hole ${h - 107}`).toBeGreaterThan(3); }
  });
  it('can be got round by a computer golfer, who gets out of the bunkers and finishes every hole', () => {
    for (const seed of [7, 11, 23]) { let r = newRound(0, 'steel'), shots = 0, sand = 0; const rand = dice(seed);
      while (!r.done && shots < 170) { if (surfaceAt(r.lie.x, r.lie.z) === 'sand') sand++; const p = planShot(r.hole, r.lie, 12, undefined, rand), l = grabbed(v, fromLie(v, evaluateSwing(p.swing, p.club, 'right', p.aim).launch, r.lie.x, r.lie.z, p.aim, p.club), r.lie.x, r.lie.z, p.club); r = afterShot(r, 0, simulateShot(l, ballAt(v, r.lie.x, r.lie.z, p.club), p.aim, v)).round; shots++; expect(surfaceAt(r.lie.x, r.lie.z)).not.toBe('water'); expect(r.strokes, `hole ${r.hole - 107}`).toBeLessThan(15); }
      expect(r.done).toBe(true); expect(strokesTotal(r)).toBeLessThan(115); expect(strokesTotal(r)).toBeGreaterThan(65); expect(sand).toBeLessThan(30); }
  }, 60000);
  it('grows rough like no other course: a mown strip, then thick grass that costs more, turns the club and stops a ball dead', () => {
    const names: Record<string, number> = {}; let twist = 0, n = 0;
    for (const i of N) for (let a = 40; a < CARDS[i].length - 20; a += 6) for (const s of [-34, -28, -22, 22, 28, 34]) { const p = onHole(i, a, s), x = p.x, z = -p.d; if (surfaceAt(x, z) !== 'rough') continue; const l = lieAt(v, x, z, '7I')!; names[l.name] = (names[l.name] ?? 0) + 1; if (l.lie !== 'thick' && l.lie !== 'buried') continue;
      const go = { speed: 40, launchDeg: 20, azimuthDeg: 0, backspin: 3000, sidespin: 0 }, g = grabbed(v, go, x, z, '7I'); expect(Math.abs(g.azimuthDeg)).toBeLessThan(9.01); expect(grabbed(v, go, x, z, '7I')).toEqual(g); twist += g.azimuthDeg; n++; }
    expect(n).toBeGreaterThan(500); expect(Math.abs(twist / n)).toBeLessThan(0.5); expect(names['Thick rough']).toBeGreaterThan(names['Buried lie']); expect(names['Buried lie']).toBeGreaterThan(n * 0.15);
    for (const o of [0, 1, 2, 3, 4, 5] as const) { const c = courseOf(o).COURSE; expect(c.thick, `course ${o}`).toBeUndefined(); }
    // The same chip run into both kinds: the thick one holds it at once.
    const chip = (deep: number) => { const g = { height: () => 0, normal: () => ({ x: 0, y: 1, z: 0 }), surface: () => 'rough' as const, thick: () => deep, waterLevel: () => -99, trunks: [], trunksNear: () => [] }, r = simulateShot(evaluateSwing({ ...pureSwing(), length: 0.5 }, 'PW', 'right', 0).launch, { x: 0, y: 0.0214, z: 0 }, 0, g); return r.total - r.carry; };
    expect(chip(1)).toBeLessThan(chip(0) * 0.65);
  });
  it('gives a playable lie for a ball lost anywhere near a hole', () => { for (const i of N) for (let a = 0; a < CARDS[i].length; a += 17) for (const s of [-50, -24, -10, 0, 12, 26, 50]) { const p = onHole(i, a, s), l = fairLie(i, p.x, -p.d); expect(surfaceAt(l.x, l.z)).not.toBe('water'); } });
});
