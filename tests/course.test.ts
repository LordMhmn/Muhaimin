import { describe, expect, it } from 'vitest';
import { BRIDGES, CARDS, COURSE, COURSE_LENGTH, COURSE_PAR, PATHS, PINS, TREES, edgeOf, fairLie, greenSdf, groundHeight, lineOfPlay, onHole, placeOn, surfaceAt, teeSpot } from '../shared/course';
import { CART_SPEED, cartFits, drive, parkNear, parked, seatAt, stepOut } from '../shared/cart';
import { simulateShot, type ShotResult } from '../shared/physics';
import { RANGE } from '../shared/venue';
import { afterShot, besideLie, newRound, parText, pickUp, scoreName, strokesTotal, toPar } from '../shared/round';
import { CLUB_DISTANCE, ballAt, evaluateSwing, fromLie, pureSwing } from '../shared/swing';
import { canStand, floorAt, standing, walk } from '../shared/walk';
import { CLUBS } from '../shared/clubs';

const DEG = Math.PI / 180;
const hit = (x: number, z: number, club: Parameters<typeof ballAt>[3], aim: number, length = 1) => {
  const l = fromLie(COURSE, evaluateSwing({ ...pureSwing(), length, speed: 2.2 + 2.4 * length }, club, 'right', aim).launch, x, z, aim, club); return simulateShot(l, ballAt(COURSE, x, z, club), aim, COURSE);
};

describe('the nine', () => {
  it('matches the scorecard of the Mountain Nine', () => {
    expect(CARDS.map((h) => h.par)).toEqual([5, 4, 3, 4, 4, 3, 4, 5, 4]); expect(CARDS.map((h) => h.length)).toEqual([516, 384, 134, 372, 391, 200, 319, 503, 375]);
    expect(COURSE_PAR).toBe(36); expect(COURSE_LENGTH).toBe(3194); expect([...CARDS.map((h) => h.index)].sort((a, b) => a - b)).toEqual([1, 3, 5, 7, 9, 11, 13, 15, 17]);
  });
  it('is as long on the ground as on the card, tee to green', () => {
    CARDS.forEach((h, i) => { let l = 0; for (let a = 0; a < h.length; a += 2) { const p = onHole(i, a, 0), q = onHole(i, Math.min(a + 2, h.length), 0); l += Math.hypot(p.x - q.x, p.d - q.d); } expect(l).toBeGreaterThan(h.length - 1.5); expect(l).toBeLessThan(h.length + 0.5); });
  });
  it('every tee is a level tee, every flag is on a green, and trees keep off the playing ground', () => {
    CARDS.forEach((_, i) => {
      for (let k = 0; k < 10; k++) { const t = teeSpot(i, k); expect(surfaceAt(t.x, t.z)).toBe('tee'); expect(COURSE.normal(t.x, t.z).y).toBeGreaterThan(0.999); }
      expect(surfaceAt(PINS[i].x, -PINS[i].d)).toBe('green'); expect(COURSE.normal(PINS[i].x, -PINS[i].d).y).toBeGreaterThan(0.995);
    });
    for (const t of TREES) expect(['rough', 'jungle', 'beach']).toContain(surfaceAt(t.x, t.z));
  });
  it('goes up and down hill, and leans sideways', () => {
    const rise = CARDS.map((_, i) => groundHeight(PINS[i].x, -PINS[i].d) - groundHeight(teeSpot(i, 1).x, teeSpot(i, 1).z));
    expect(rise[1]).toBeGreaterThan(10); expect(rise[4]).toBeGreaterThan(10); expect(rise[3]).toBeLessThan(-20); expect(rise[5]).toBeLessThan(-12); expect(rise[6]).toBeLessThan(-15);
    const lean = CARDS.map((h, i) => { let m = 0; for (let a = 100; a < h.length - 60; a += 20) { const l = onHole(i, a, -10), r = onHole(i, a, 10); m = Math.max(m, Math.abs(groundHeight(l.x, -l.d) - groundHeight(r.x, -r.d))); } return m; });
    expect(lean.filter((v) => v > 0.7).length).toBeGreaterThanOrEqual(5);
  });
  it('greens can be putted: a ball stays where it stops, and drops when it is on line', () => {
    CARDS.forEach((_, i) => { const p = PINS[i]; let sunk = 0;
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * 6.283, x = p.x + Math.cos(a) * 1.2, z = -p.d + Math.sin(a) * 1.2; if (greenSdf(x, -z) > 0) continue;
        const aim = Math.atan2(p.x - x, z + p.d) / DEG;
        // Some line and pace holes it from every side, and a miss does not run away down the slope.
        const tries = [-8, -5, -2.5, 0, 2.5, 5, 8].flatMap((o) => [2, 2.3, 2.6].map((speed) => simulateShot({ speed, launchDeg: 0, azimuthDeg: aim + o, backspin: 0, sidespin: 0 }, ballAt(COURSE, x, z, 'PT'), aim, COURSE)));
        if (tries.some((r) => r.holed)) sunk++; for (const r of tries) if (!r.holed) expect(r.total).toBeLessThan(6);
      }
      expect(sunk).toBeGreaterThanOrEqual(11);
    });
  }, 30000);
  it('a racing putt runs over the hole', () => { const p = PINS[0], r = simulateShot({ speed: 5, launchDeg: 0, azimuthDeg: 0, backspin: 0, sidespin: 0 }, ballAt(COURSE, p.x, -p.d + 2, 'PT'), 0, COURSE); expect(r.holed).toBe(false); });
});

describe('getting round', () => {
  it('each hole can be walked from tee to green, and driven along its path and on to the next tee', () => {
    CARDS.forEach((h, i) => {
      const from = teeSpot(i, 1), w = standing(from.x, from.z);
      const route = PATHS[i].pts.map((p) => ({ x: p.x, z: -p.d }));
      expect(canStand(COURSE, w.x, w.z)).toBe(true);
      const c = parked({ x: route[1].x, z: route[1].z, yaw: Math.atan2(route[2].x - route[1].x, -(route[2].z - route[1].z)) / DEG }); let n = 2, t = 0, top = 0;
      while (n < route.length && t < 220) {
        const q = route[n], dx = q.x - c.x, dz = q.z - c.z; if (Math.hypot(dx, dz) < 3.5) { n++; continue; }
        let turn = Math.atan2(dx, -dz) - c.yaw; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        drive(COURSE, c, { go: Math.abs(turn) > 0.5 ? 0.25 : 0.9, turn: Math.max(-1, Math.min(1, turn * 2.5)), brake: false }, 1 / 30); t += 1 / 30; top = Math.max(top, c.v);
      }
      expect(n, `hole ${h.n} stuck at ${c.x.toFixed(0)},${c.z.toFixed(0)}`).toBe(route.length); expect(top).toBeGreaterThan(4.5); expect(top).toBeLessThan(CART_SPEED * 1.2);
      for (let s = 0; s < 400 && Math.hypot(w.x - PINS[i].x, w.z + PINS[i].d) > 4; s += 1 / 20) { const at = placeOn(i, w.x, w.z), g = onHole(i, Math.min(at.a + 14, h.length), h.n === 1 || h.n === 4 || h.n === 5 ? 0 : 0), l = Math.hypot(g.x - w.x, g.d + w.z); walk(COURSE, w, { x: (g.x - w.x) / l, z: (-g.d - w.z) / l, run: true, jump: false }, 1 / 20); }
      if (![1, 4, 5].includes(h.n)) expect(Math.hypot(w.x - PINS[i].x, w.z + PINS[i].d)).toBeLessThan(5); else expect(surfaceAt(w.x, w.z)).not.toBe('water'); // a creek crosses: the bridge is on the path
    });
  });
  it('bridges carry the path over the water', () => { expect(BRIDGES.length).toBeGreaterThanOrEqual(3); for (const b of BRIDGES) { expect(surfaceAt(b.x, -b.d)).toBe('water'); expect(canStand(COURSE, b.x, -b.d)).toBe(true); expect(floorAt(COURSE, b.x, -b.d)).toBeGreaterThan(COURSE.waterLevel(b.x, -b.d) + 0.2); } });
  it('carts stay off greens, sand and water, and out of trees', () => {
    for (let i = 0; i < 9; i++) expect(cartFits(COURSE, PINS[i].x, -PINS[i].d, 0)).toBe(false);
    for (const t of TREES.filter((_, i) => i % 40 === 0)) for (const a of [0, 1.6, 3.1, 4.7]) {
      const c = { x: t.x - Math.sin(a) * 6, z: t.z + Math.cos(a) * 6, yaw: a, v: 0, steer: 0 }; if (!cartFits(COURSE, c.x, c.z, a)) continue;
      for (let k = 0; k < 90; k++) { drive(COURSE, c, { go: 1, turn: 0, brake: false }, 1 / 30); expect(Math.hypot(c.x - t.x, c.z - t.z)).toBeGreaterThan(0.6); }
    }
  });
  it('there is a cart ready for everyone on the range and the course, with room to get out', () => {
    for (const v of [RANGE, COURSE]) for (let i = 0; i < 10; i++) { const p = parked(v.parking(i)); expect(cartFits(v, p.x, p.z, p.yaw), `${v.id} ${i}`).toBe(true); const o = stepOut(p, false, (x, z) => canStand(v, x, z)); expect(canStand(v, o.x, o.z)).toBe(true); expect(Math.hypot(seatAt(p, false).x - p.x, seatAt(p, false).z - p.z)).toBeCloseTo(0.3); expect(canStand(v, v.start(i).x, v.start(i).z)).toBe(true); }
  });
});

describe('keeping score', () => {
  const res = (o: Partial<ShotResult>): ShotResult => ({ carry: 0, total: 0, apex: 0, offline: 0, duration: 1, rest: { x: 0, y: 0, z: 0 }, surface: 'fairway', holed: false, dry: { x: 0, z: 0 }, ...o });
  it('counts strokes, penalties and holes', () => {
    let r = newRound(1); const f = onHole(0, 200, 0), lake = onHole(0, 200, -44), bank = onHole(0, 200, -20), wood = onHole(0, 250, -78);
    r = afterShot(r, 1, res({ rest: { x: f.x, y: 0, z: -f.d } })).round; expect(r).toMatchObject({ hole: 0, strokes: 1 }); expect(r.lie.x).toBeCloseTo(f.x, 1);
    const w = afterShot(r, 1, res({ surface: 'water', rest: { x: lake.x, y: 0, z: -lake.d }, dry: { x: bank.x, z: -bank.d } })); expect(w.outcome).toBe('water'); expect(w.round.strokes).toBe(3); expect(surfaceAt(w.round.lie.x, w.round.lie.z)).not.toBe('water');
    const o = afterShot(w.round, 1, res({ rest: { x: wood.x, y: 0, z: -wood.d } })); expect(edgeOf(wood.x, wood.d)).toBeGreaterThan(0); expect(o.outcome).toBe('out'); expect(o.round).toMatchObject({ strokes: 5, lie: w.round.lie });
    const h = afterShot(o.round, 1, res({ holed: true, surface: 'green' })); expect(h.round).toMatchObject({ hole: 1, strokes: 0, scores: [6, null, null, null, null, null, null, null, null] }); expect(h.round.lie).toEqual(teeSpot(1, 1));
    expect(toPar(h.round)).toBe(1); expect(parText(1)).toBe('+1'); expect(scoreName(6, 5)).toBe('Bogey'); expect(scoreName(1, 3)).toBe('Hole in one');
    let p = h.round; for (let i = 1; i < 9; i++) p = pickUp(p, 1); expect(p.done).toBe(true); expect(strokesTotal(p)).toBe(6 + 2 * (36 - 5)); expect(pickUp(p, 1)).toBe(p);
  });
  it('a sensible golfer gets round all nine, and is always given somewhere to stand and play', () => {
    let r = newRound(0), shots = 0; const cards: number[] = [];
    while (!r.done && shots < 140) {
      const { x, z } = r.lie, pin = PINS[r.hole], far = Math.hypot(pin.x - x, pin.d + z), on = surfaceAt(x, z), at = besideLie(r, (u, v) => canStand(COURSE, u, v)), before = r;
      expect(['water']).not.toContain(on); expect(canStand(COURSE, at.x, at.z)).toBe(true); expect(parkNear(COURSE, r.lie, at.yaw * DEG)).not.toBeNull();
      const aim = lineOfPlay(r.hole, x, z), rise = groundHeight(pin.x, -pin.d) - groundHeight(x, z);
      let s: ShotResult;
      if (on === 'green' || far < 9) { let best = Infinity; s = hit(x, z, 'PT', aim); for (let l = 0.06; l <= 1; l += 0.02) { const q = hit(x, z, 'PT', aim, l), e = q.holed ? -1 : Math.hypot(q.rest.x - pin.x, q.rest.z + pin.d); if (e < best) { best = e; s = q; } } }
      else { const want = far + rise, club = on === 'sand' ? 'SW' : CLUBS.filter((c) => c.id !== 'PT' && (on === 'tee' || c.id !== 'DR')).reduce((b, c) => (Math.abs(CLUB_DISTANCE[c.id] - want) < Math.abs(CLUB_DISTANCE[b.id] - want) ? c : b)).id; s = hit(x, z, club, aim, Math.min(1, Math.max(0.2, (want / CLUB_DISTANCE[club]) ** 1.15))); }
      r = afterShot(r, 0, s).round; shots++; if (r.hole !== before.hole || r.done) cards.push(r.scores[before.hole]!);
      if (r.strokes > 14) r = pickUp(r, 0);
    }
    console.log('robot golfer:', cards.join(' '), 'total', strokesTotal(r)); expect(r.done).toBe(true); expect(strokesTotal(r)).toBeLessThan(60);
  }, 30000);
  it('balls lost in awkward places are always given a playable lie', () => {
    for (let i = 0; i < 9; i++) for (let a = 0; a < CARDS[i].length; a += 17) for (const s of [-38, -24, -10, 0, 12, 26, 38]) { const p = onHole(i, a, s), l = fairLie(i, p.x, -p.d); expect(surfaceAt(l.x, l.z)).not.toBe('water'); expect(edgeOf(l.x, -l.z)).toBeLessThan(0); expect(Math.hypot(l.x - p.x, l.z + p.d)).toBeLessThan(26); }
  });
});
