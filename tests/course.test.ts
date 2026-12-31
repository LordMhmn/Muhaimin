import { describe, expect, it } from 'vitest';
import { CARDS as ALL, COURSE, GIMME, HOLES, cardOf, shoreAt, PATH_HALF, poolAt, pinOf, bunkerSdf, edgeOf, fairLie, greenSdf, groundHeight, lineOfPlay, nearestTee, onHole, placeOn, surfaceAt, teeOk, teeSdf, teeSpot } from '../shared/course';
import { PALMERA } from '../shared/palmera';
import { CART_SPEED, cartFits, cartFloor, drive, parkNear, parked, seatAt, stepOut, bagOn, loadBag } from '../shared/cart';
import { BALL_RADIUS, HOLE_RADIUS, simulateShot, type ShotResult } from '../shared/physics';
import { RANGE } from '../shared/venue';
import { afterShot, besideLie, canConcede, concede, courseHandicap, nettToPar, nettTotal, strokesGiven, newRound, parText, pickUp, scoreName, strokesTotal, toPar } from '../shared/round';
import { CLUB_DISTANCE, LEVEL_GREEN, LIE_LOSS, ballAt, evaluateSwing, fromLie, lieAt, pureSwing } from '../shared/swing';
import { canStand, floorAt, standing, walk } from '../shared/walk';
import { CLUBS } from '../shared/clubs';
const { BRIDGES, PATHS, POOLS, TREES, PINS } = PALMERA, CARDS = ALL.slice(0, 18);
const COURSE_PAR = cardOf('full').par, COURSE_LENGTH = cardOf('full').length;

const DEG = Math.PI / 180, BACK = [335, 493, 356, 418, 188, 361, 358, 141, 469];
const hit = (x: number, z: number, club: Parameters<typeof ballAt>[3], aim: number, length = 1) => {
  const l = fromLie(COURSE, evaluateSwing({ ...pureSwing(), length, speed: 2.2 + 2.4 * length }, club, 'right', aim).launch, x, z, aim, club); return simulateShot(l, ballAt(COURSE, x, z, club), aim, COURSE);
};

describe('the course', () => {
  it('matches the scorecards of the Mountain Nine and the Ocean Nine', () => {
    expect(CARDS.map((h) => h.par)).toEqual([5, 4, 3, 4, 4, 3, 4, 5, 4, 4, 5, 4, 4, 3, 4, 4, 3, 5]); expect(CARDS.map((h) => h.length)).toEqual([516, 384, 134, 372, 391, 200, 319, 503, 375, ...CARDS.slice(9).map((h) => h.length)]); expect(CARDS.slice(9).map((h) => h.length)).toEqual(BACK);
    expect(COURSE_PAR).toBe(72); expect(COURSE_LENGTH).toBe(6313); expect(cardOf('front')).toMatchObject({ first: 0, par: 36, length: 3194 }); expect(cardOf('back')).toMatchObject({ first: 9, par: 36, length: 3119 }); expect([...CARDS.map((h) => h.index)].sort((a, b) => a - b)).toEqual(Array.from({ length: 18 }, (_, i) => i + 1));
  });
  it('comes home along the ocean: water on the left, trees on the right, and tighter than the front', () => {
    for (const i of [15, 16, 17]) { const h = HOLES[i]; let sea = 0, wood = 0, n = 0;
      for (let a = 20; a < h.length; a += 10) { n++; const near = [14, 20, 26, 32, 38, 44, 50, 58, 66].some((s) => { const p = onHole(i, a, -s); return shoreAt(p.x, p.d) < 0; }); if (near) sea++; if (TREES.some((t) => { const q = placeOn(i, t.x, t.z); return Math.abs(q.a - a) < 8 && q.s > 10 && q.s < 45; })) wood++; }
      expect(sea / n, `sea by ${h.n}`).toBeGreaterThan(0.95); expect(wood / n, `trees by ${h.n}`).toBeGreaterThan(0.9); }
    const wide = (a: number, b: number) => { const w = HOLES.slice(a, b).filter((h) => h.fairway).map((h) => h.fairway![1]); return w.reduce((x, y) => x + y, 0) / w.length; }; expect(wide(9, 18)).toBeLessThan(wide(0, 9));
    const by = (a: number, b: number) => { let n = 0; for (const t of TREES) for (let i = a; i < b; i++) { const q = placeOn(i, t.x, t.z); if (Math.abs(q.s) < 40 && q.a > 0 && q.a < HOLES[i].length) { n++; break; } } return n; }; expect(by(9, 18)).toBeGreaterThan(by(0, 9));
  });
  it('the hole is a little bigger than a real one, and a putt has to reach it', () => { expect(HOLE_RADIUS).toBeGreaterThan(0.054 * 1.15); expect(HOLE_RADIUS).toBeLessThan(0.054 * 1.6); expect(HOLE_RADIUS).toBeGreaterThan(BALL_RADIUS * 3); });
  it('is as long on the ground as on the card, tee to green', () => {
    CARDS.forEach((h, i) => { let l = 0; for (let a = 0; a < h.length; a += 2) { const p = onHole(i, a, 0), q = onHole(i, Math.min(a + 2, h.length), 0); l += Math.hypot(p.x - q.x, p.d - q.d); } expect(l).toBeGreaterThan(h.length - 1.5); expect(l).toBeLessThan(h.length + 0.5); });
  });
  it('every tee is a level tee, every flag is on a green, and trees keep off the playing ground', () => {
    CARDS.forEach((_, i) => {
      for (let k = 0; k < 10; k++) { const t = teeSpot(i, k); expect(surfaceAt(t.x, t.z)).toBe('tee'); expect(COURSE.normal(t.x, t.z).y).toBeGreaterThan(0.999); }
      expect(surfaceAt(pinOf(i).x, -pinOf(i).d)).toBe('green'); expect(COURSE.normal(pinOf(i).x, -pinOf(i).d).y).toBeGreaterThan(0.995);
    });
    for (const t of TREES) expect(['rough', 'jungle', 'beach']).toContain(surfaceAt(t.x, t.z));
  });
  it('goes up and down hill, and leans sideways', () => {
    const rise = CARDS.map((_, i) => groundHeight(pinOf(i).x, -pinOf(i).d) - groundHeight(teeSpot(i, 1).x, teeSpot(i, 1).z));
    expect(rise[1]).toBeGreaterThan(10); expect(rise[4]).toBeGreaterThan(10); expect(rise[3]).toBeLessThan(-20); expect(rise[5]).toBeLessThan(-12); expect(rise[6]).toBeLessThan(-15);
    const lean = CARDS.map((h, i) => { let m = 0; for (let a = 100; a < h.length - 60; a += 20) { const l = onHole(i, a, -10), r = onHole(i, a, 10); m = Math.max(m, Math.abs(groundHeight(l.x, -l.d) - groundHeight(r.x, -r.d))); } return m; });
    expect(lean.filter((v) => v > 0.7).length).toBeGreaterThanOrEqual(5);
  });
  it('greens can be putted: a ball stays where it stops, and drops when it is on line', () => {
    CARDS.forEach((_, i) => { const p = pinOf(i); let sunk = 0;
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
  it('a racing putt runs over the hole', () => { const p = pinOf(0), r = simulateShot({ speed: 5, launchDeg: 0, azimuthDeg: 0, backspin: 0, sidespin: 0 }, ballAt(COURSE, p.x, -p.d + 2, 'PT'), 0, COURSE); expect(r.holed).toBe(false); });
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
      for (let s = 0; s < 400 && Math.hypot(w.x - pinOf(i).x, w.z + pinOf(i).d) > 4; s += 1 / 20) { const at = placeOn(i, w.x, w.z), g = onHole(i, Math.min(at.a + 14, h.length), h.n === 1 || h.n === 4 || h.n === 5 ? 0 : 0), l = Math.hypot(g.x - w.x, g.d + w.z); walk(COURSE, w, { x: (g.x - w.x) / l, z: (-g.d - w.z) / l, run: true, jump: false }, 1 / 20); }
      if (![1, 4, 5, 10, 13, 14, 18].includes(h.n)) expect(Math.hypot(w.x - pinOf(i).x, w.z + pinOf(i).d)).toBeLessThan(5); else expect(surfaceAt(w.x, w.z)).not.toBe('water'); // a creek crosses: the bridge is on the path
    });
  }, 20_000);
  it('bridges carry the path over the water', () => { expect(BRIDGES.length).toBeGreaterThanOrEqual(3); for (const b of BRIDGES) { expect(surfaceAt(b.x, -b.d)).toBe('water'); expect(canStand(COURSE, b.x, -b.d)).toBe(true); expect(floorAt(COURSE, b.x, -b.d)).toBeGreaterThan(COURSE.waterLevel(b.x, -b.d) + 0.2); } });
  it('the path is one smooth, gently graded loop that keeps clear of greens, tees and sand', () => {
    for (const from of [0, 9]) { const p = PATHS.slice(from, from + 9).flatMap((l) => l.pts.slice(0, -1)), n = p.length;
    for (let i = 0; i < n; i++) {
      const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n], h = (u: typeof a, v: typeof a) => Math.atan2(v.x - u.x, v.d - u.d), l = Math.hypot(c.x - b.x, c.d - b.d);
      const t = h(b, c) - h(a, b); expect(Math.abs(Math.atan2(Math.sin(t), Math.cos(t))) / l).toBeLessThan(1 / 5); expect(l).toBeLessThan(6); expect(Math.abs(c.y - b.y) / l).toBeLessThan(0.3);
      expect(greenSdf(b.x, b.d)).toBeGreaterThan(PATH_HALF); expect(bunkerSdf(b.x, b.d)).toBeGreaterThan(PATH_HALF); expect(teeSdf(b.x, b.d)).toBeGreaterThan(PATH_HALF);
      if ((poolAt(b.x, b.d)?.sdf ?? 9) < 4) continue; // the banks under a bridge
      const nx = (c.d - b.d) / l, nd = -(c.x - b.x) / l; expect(Math.abs(COURSE.height(b.x + nx, -b.d - nd) - COURSE.height(b.x - nx, -b.d + nd))).toBeLessThan(0.12); // level across
    } }
  });
  it('a cart that clips a trunk with one corner slides past it; head on it stops', () => {
    const t = TREES.filter((o) => TREES.every((p) => p === o || Math.hypot(p.x - o.x, p.z - o.z) > 6) && edgeOf(o.x, -o.z) < -12 && greenSdf(o.x, -o.z) > 8).slice(0, 8); expect(t.length).toBeGreaterThan(3);
    const past = (o: (typeof t)[0], off: number) => { const c = { x: o.x + off, z: o.z + 5, yaw: 0, v: 0, steer: 0 }; for (let k = 0; k < 240; k++) drive(COURSE, c, { go: 1, turn: 0, brake: false }, 1 / 30); return c.z < o.z - 3; };
    expect(t.filter((o) => past(o, 0.62)).length).toBeGreaterThanOrEqual(t.length - 1); expect(t.filter((o) => past(o, 0)).length).toBe(0);
  });
  it('rough and sand cost every club the share of its carry that is on the card, long clubs most', () => {
    const { x, d } = onHole(0, 150, 0), base = lieAt(COURSE, x, -d, '7I'); expect(base).toBeNull();
    for (const lie of ['rough', 'thick', 'buried', 'jungle', 'sand'] as const) { const deep = lie === 'thick' ? 1 : lie === 'buried' ? 2 : 0, v = { ...LEVEL_GREEN, id: 'course', thick: () => deep, surface: (_x: number, z: number) => (z > -1 ? (deep ? 'rough' : lie) : 'fairway'), peg: () => false } as unknown as typeof COURSE;
      for (const c of ['DR', '5W', '4I', '7I', 'PW', 'SW'] as const) { const l = fromLie(v, evaluateSwing(pureSwing(), c, 'right', 0).launch, 0, 0, 0, c), r = simulateShot(l, { x: 0, y: 0.0214, z: 0 }, 0, v); expect(100 * (1 - r.carry / CLUB_DISTANCE[c]), `${lie} ${c}`).toBeGreaterThan(LIE_LOSS[lie][c] - 2.5); expect(100 * (1 - r.carry / CLUB_DISTANCE[c]), `${lie} ${c}`).toBeLessThan(LIE_LOSS[lie][c] + 2.5); }
      expect(LIE_LOSS[lie].DR).toBeGreaterThan(LIE_LOSS[lie]['7I'] * 1.5); expect(LIE_LOSS[lie]['7I']).toBeGreaterThan(LIE_LOSS[lie].SW); }
  });
  it('carts go through greens, sand, creeks and lakes, slower where it is soft, but not through trees', () => {
    const run = (x: number, z: number) => { let best = 0; for (const a of [0, 1.57, 3.14, 4.71]) { const c = { x, z, yaw: a, v: 0, steer: 0 }; let stuck = false; for (let k = 0; k < 40; k++) stuck = drive(COURSE, c, { go: 1, turn: 0, brake: false }, 1 / 30) > 0 || stuck; if (!stuck) best = Math.max(best, c.v); } return best; };
    for (const p of PINS) expect(run(p.x + 2, -p.d)).toBeGreaterThan(2);
    for (const l of POOLS) { const m = l.pts[l.pts.length >> 1]; if (COURSE.deck(m.x, -m.d) === null && COURSE.inBounds(m.x, -m.d)) { expect(cartFits(COURSE, m.x, -m.d, 0)).toBe(true); const v = run(m.x, -m.d); expect(v).toBeGreaterThan(0.8); if (l.kind === 'lake') { expect(v).toBeLessThan(CART_SPEED * 0.5); expect(COURSE.waterLevel(m.x, -m.d) - cartFloor(COURSE, m.x, -m.d)).toBeLessThan(0.45); } } }
    expect(cartFits(COURSE, pinOf(0).x, -pinOf(0).d, 0, true)).toBe(false); // but nobody's cart is left parked there
    for (const t of TREES.filter((_, i) => i % 40 === 0)) for (const a of [0, 1.6, 3.1, 4.7]) {
      const c = { x: t.x - Math.sin(a) * 6, z: t.z + Math.cos(a) * 6, yaw: a, v: 0, steer: 0 }; if (!cartFits(COURSE, c.x, c.z, a)) continue;
      for (let k = 0; k < 90; k++) { drive(COURSE, c, { go: 1, turn: 0, brake: false }, 1 / 30); expect(Math.hypot(c.x - t.x, c.z - t.z)).toBeGreaterThan(0.6); }
    }
  });
  it('there is a cart ready for everyone on the range and the course, with room to get out', () => {
    for (const v of [RANGE, COURSE]) for (let i = 0; i < 10; i++) { const p = parked(v.parking(i)); expect(cartFits(v, p.x, p.z, p.yaw), `${v.id} ${i}`).toBe(true); const o = stepOut(p, false, (x, z) => canStand(v, x, z))!; expect(canStand(v, o.x, o.z)).toBe(true); expect(Math.hypot(seatAt(p, false).x - p.x, seatAt(p, false).z - p.z)).toBeCloseTo(0.3); expect(canStand(v, v.start(i).x, v.start(i).z)).toBe(true); }
  });
});

describe('keeping score', () => {
  const res = (o: Partial<ShotResult>): ShotResult => ({ carry: 0, total: 0, apex: 0, offline: 0, duration: 1, rest: { x: 0, y: 0, z: 0 }, surface: 'fairway', holed: false, dry: { x: 0, z: 0 }, ...o });
  it('counts strokes, penalties and holes', () => {
    let r = newRound(1); const f = onHole(0, 200, 0), lake = onHole(0, 200, -44), bank = onHole(0, 200, -20), wood = onHole(0, 250, -78);
    r = afterShot(r, 1, res({ rest: { x: f.x, y: 0, z: -f.d } })).round; expect(r).toMatchObject({ hole: 0, strokes: 1 }); expect(r.lie.x).toBeCloseTo(f.x, 1);
    const w = afterShot(r, 1, res({ surface: 'water', rest: { x: lake.x, y: 0, z: -lake.d }, dry: { x: bank.x, z: -bank.d } })); expect(w.outcome).toBe('water'); expect(w.round.strokes).toBe(3); expect(surfaceAt(w.round.lie.x, w.round.lie.z)).not.toBe('water');
    const o = afterShot(w.round, 1, res({ rest: { x: wood.x, y: 0, z: -wood.d } })); expect(edgeOf(wood.x, wood.d)).toBeGreaterThan(0); expect(o.outcome).toBe('out'); expect(o.round).toMatchObject({ strokes: 5, lie: w.round.lie });
    const h = afterShot(o.round, 1, res({ holed: true, surface: 'green' })); expect(h.round).toMatchObject({ hole: 1, strokes: 0, scores: [6, ...Array(ALL.length - 1).fill(null)] }); expect(h.round.lie).toEqual(teeSpot(1, 1));
    expect(toPar(h.round)).toBe(1); expect(parText(1)).toBe('+1'); expect(scoreName(6, 5)).toBe('Bogey'); expect(scoreName(1, 3)).toBe('Hole in one');
    let p = h.round; for (let i = 1; i < 9; i++) p = pickUp(p, 1); expect(p.done).toBe(true); for (const [route, n, first] of [['front', 9, 0], ['back', 9, 9], ['full', 18, 0]] as const) { let q = newRound(0, route); expect(q.hole).toBe(first); for (let i = 0; i < n; i++) { expect(q.done).toBe(false); q = pickUp(q, 0); } expect(q.done).toBe(true); } expect(strokesTotal(p)).toBe(6 + 2 * (36 - 5)); expect(pickUp(p, 1)).toBe(p);
  });
  it('the ball is played from exactly where it stopped, greens included', () => {
    const p = pinOf(2), r = { ...newRound(0), hole: 2, strokes: 2 };
    for (const [dx, dz] of [[0.123456, 0.2], [1.23456, -2.71828], [-4.0451, 3.3333]]) { const at = afterShot(r, 0, res({ surface: 'green', rest: { x: p.x + dx, y: 0, z: -p.d + dz } })).round.lie; expect(Math.hypot(at.x - p.x - dx, at.z + p.d - dz)).toBeLessThan(2e-4); }
  });
  it('gives the putt only inside the circle on the green, and counts it', () => {
    const p = pinOf(2), at = (d: number, strokes = 2) => ({ ...newRound(0), hole: 2, strokes, lie: { x: p.x + d, z: -p.d } });
    expect(canConcede(at(GIMME - 0.01))).toBe(true); expect(canConcede(at(GIMME + 0.05))).toBe(false); expect(canConcede(at(0.3, 0))).toBe(false); expect(concede(at(3), 0)).toEqual(at(3));
    expect(concede(at(0.5), 0)).toMatchObject({ hole: 3, strokes: 0 }); expect(concede(at(0.5), 0).scores[2]).toBe(3);
  });
  it('takes a tee anywhere behind the markers and nowhere else', () => {
    for (let i = 0; i < 18; i++) { for (let k = 0; k < 10; k++) { const t = teeSpot(i, k); expect(teeOk(i, t.x, t.z)).toBe(true); expect(surfaceAt(t.x, t.z)).toBe('tee'); }
      for (const [s, a] of [[0, 60], [-30, 0], [9, 9], [2, 2], [0, -40]]) { const p = onHole(i, a, s), t = nearestTee(i, p.x, -p.d); expect(teeOk(i, t.x, t.z)).toBe(true); expect(surfaceAt(t.x, t.z)).toBe('tee'); }
      const front = onHole(i, 4.2, 0); expect(teeOk(i, front.x, -front.d)).toBe(false); }
  });
  it('works out handicap strokes, hardest holes first, and nett scores', () => {
    expect(courseHandicap(0)).toBe(0); expect(courseHandicap(18)).toBe(10); expect(courseHandicap(54)).toBe(30);
    for (const h of [0, 4.2, 18, 36, 54]) expect(strokesGiven(h).reduce((a, b) => a + b, 0)).toBe(courseHandicap(h));
    const g = strokesGiven(18), hard = CARDS.slice(0, 9).map((c, i) => [c.index, i]).sort((a, b) => a[0] - b[0])[0][1]; expect(g[hard]).toBe(2); expect(Math.min(...g.slice(0, 9))).toBe(1); expect(Math.max(...g.slice(9))).toBe(0);
    const all = strokesGiven(18, 'full'); expect(all.reduce((a, b) => a + b, 0)).toBe(courseHandicap(18, 'full')); expect(courseHandicap(18, 'full')).toBeGreaterThan(18);
    const r = { ...newRound(0), scores: CARDS.map((c, i) => (i < 9 ? c.par + 1 : null)), done: true }; expect(strokesTotal(r)).toBe(45); expect(nettTotal(r, 18)).toBe(35); expect(nettToPar(r, 18)).toBe(-1);
  });
  it.each(['front', 'back'] as const)('a sensible golfer gets round the %s nine, and is always given somewhere to stand and play', (route) => {
    let r = newRound(0, route), shots = 0; const cards: number[] = [];
    while (!r.done && shots < 140) {
      const { x, z } = r.lie, pin = pinOf(r.hole), far = Math.hypot(pin.x - x, pin.d + z), on = surfaceAt(x, z), at = besideLie(r, (u, v) => canStand(COURSE, u, v)), before = r;
      expect(['water']).not.toContain(on); expect(canStand(COURSE, at.x, at.z)).toBe(true); expect(parkNear(COURSE, r.lie, at.yaw * DEG)).not.toBeNull();
      const aim = lineOfPlay(r.hole, x, z), rise = groundHeight(pin.x, -pin.d) - groundHeight(x, z);
      let s: ShotResult;
      if (on === 'green' || far < 9) { let best = Infinity; s = hit(x, z, 'PT', aim); for (let l = 0.06; l <= 1; l += 0.02) { const q = hit(x, z, 'PT', aim, l), e = q.holed ? -1 : Math.hypot(q.rest.x - pin.x, q.rest.z + pin.d); if (e < best) { best = e; s = q; } } }
      else { const want = far + rise, club = on === 'sand' ? 'SW' : CLUBS.filter((c) => c.id !== 'PT' && (on === 'tee' || c.id !== 'DR')).reduce((b, c) => (Math.abs(CLUB_DISTANCE[c.id] - want) < Math.abs(CLUB_DISTANCE[b.id] - want) ? c : b)).id; s = hit(x, z, club, aim, Math.min(1, Math.max(0.2, (want / CLUB_DISTANCE[club]) ** 1.15))); }
      r = afterShot(r, 0, s).round; shots++; if (r.hole !== before.hole || r.done) cards.push(r.scores[before.hole]!);
      if (r.strokes > 14) r = pickUp(r, 0);
    }
    console.log('robot golfer:', route, cards.join(' '), 'total', strokesTotal(r)); expect(r.done).toBe(true); expect(strokesTotal(r)).toBeLessThan(60);
  }, 30000);
  it('balls lost in awkward places are always given a playable lie', () => {
    for (let i = 0; i < 18; i++) for (let a = 0; a < CARDS[i].length; a += 17) for (const s of [-38, -24, -10, 0, 12, 26, 38]) { const p = onHole(i, a, s), l = fairLie(i, p.x, -p.d); expect(surfaceAt(l.x, l.z)).not.toBe('water'); expect(edgeOf(l.x, -l.z)).toBeLessThan(0); expect(Math.hypot(l.x - p.x, l.z + p.d)).toBeLessThan(26); }
  });
  it('a ball is played from where it stopped, on a steep bank too, unless something is in the way', () => {
    let steep = 0; for (let i = 0; i < 18; i++) for (let a = 20; a < CARDS[i].length; a += 9) for (const s of [-30, -20, -10, 0, 10, 20, 30]) {
      const p = onHole(i, a, s), z = -p.d, n = COURSE.normal(p.x, z).y; if (surfaceAt(p.x, z) === 'water' || edgeOf(p.x, p.d) > -0.5 || n < 0.7 || COURSE.deck(p.x, z) !== null || COURSE.solidsNear(p.x, z).length) continue;
      const l = fairLie(i, p.x, z); expect(Math.hypot(l.x - p.x, l.z - z)).toBeLessThan(0.02); if (n < 0.9) steep++;
    }
    expect(steep).toBeGreaterThan(3);
  });
});

describe('whose cart a bag is on', () => {
  it('stays on the cart they rode in until they get into another', () => {
    const a = { id: 'a', seat: null as string | null, bag: undefined as string | null | undefined }, b = { ...a, id: 'b' }, c = { ...a, id: 'c' }, all = [a, b, c], into = (p: typeof a, cart: string) => { p.seat = cart; loadBag(all, p.id, cart); };
    expect(bagOn(b)).toBe('b'); into(b, 'a'); expect(bagOn(b)).toBe('a'); b.seat = null; expect(bagOn(b)).toBe('a'); // out for a shot
    into(b, 'c'); b.seat = null; expect(bagOn(b)).toBe('c'); into(b, 'b'); b.seat = null; expect(bagOn(b)).toBe('b');
    into(b, 'a'); b.seat = null; into(a, 'a'); expect(bagOn(b)).toBe('a'); into(c, 'a'); expect([bagOn(b), bagOn(c)]).toEqual(['b', 'a']); // room for one guest's
  });
});
