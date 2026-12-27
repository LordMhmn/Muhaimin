import { describe, expect, it } from 'vitest';
import { CART_BOOST, CART_SPEED, cartFits, drive, type CartPose } from '../shared/cart';
import { FURNITURE, GALLERY, HALF, HOUSE, LOUNGE, PATIO, STAIR, fromHouse, toHouse } from '../shared/clubhouse';
import { COURSE, TREES, fairLie, groundHeight } from '../shared/course';
import { RANGE } from '../shared/venue';
import { FLOODS, CARDS, PINS, TEES, bunkerSdf, fairwaySdf, greenSdf, onHole, pathSdf } from '../shared/course';
import { cleanHour, litAt } from '../shared/hours';
import { Room } from '../server/room';
import { canStand, clearAt, floorAt, standing, walk, type Walker } from '../shared/walk';

/** Walks to each place in turn, given in the house's own axes; false if it gets stuck. */
const route = (w: Walker, stops: [number, number][], each?: (w: Walker) => void) => stops.every(([u, v]) => { const to = fromHouse(u, v); for (let i = 0; i < 900; i++) { const dx = to.x - w.x, dz = to.z - w.z, l = Math.hypot(dx, dz); if (l < 0.25) return true; walk(COURSE, w, { x: dx / l, z: dz / l, run: l > 1.5, jump: false }, 1 / 30); each?.(w); } return false; });
const stand = (u: number, v: number) => { const p = fromHouse(u, v); return standing(p.x, p.z); };

describe('the clubhouse', () => {
  it('can be walked: over the patio, up the stairs and all the way round the gallery, with no jumps in the floor', () => {
    const w = stand(0, 19); let y = floorAt(COURSE, w.x, w.z), jump = 0; const um = (STAIR.u0 + STAIR.u1) / 2;
    const ok = route(w, [[0, 15], [um, 14.4], [um, 9.4], [um, 0], [-12.9, 0], [-12.9, 2.4], [-8.4, 2.4], [-8.3, 6.6], [8.3, 6.6], [8.4, 2.3], [13.1, 2.3], [13.1, -8.4], [13.1, 1.8], [8.4, 2.4], [8.3, 6.6], [-8.3, 6.6]], (p) => { const f = floorAt(COURSE, p.x, p.z); jump = Math.max(jump, Math.abs(f - y)); y = f; expect(canStand(COURSE, p.x, p.z)).toBe(true); });
    expect(ok, JSON.stringify(toHouse(w.x, w.z))).toBe(true); expect(y).toBe(GALLERY); expect(jump).toBeLessThan(0.3);
  });
  it('lets nobody through its walls, over its rails or into the empty rooms', () => {
    for (const [u, v, tu, tv] of [[0, 10.6, 0, 0], [-9, 11, -9, 5], [14.8, 0, 5, 0], [0, -11, 0, 0], [0, 6.8, 0, 14], [12.5, 3, 18, 3], [0, 5.4, 0, -4], [-15.4, 0, -15.4, -6], [-18, 4, -15, 4]] as const) {
      const w = stand(u, v), high = floorAt(COURSE, w.x, w.z) === GALLERY; if (!canStand(COURSE, w.x, w.z)) throw new Error(`cannot start at ${u} ${v}`); const to = fromHouse(tu, tv);
      for (let i = 0; i < 240; i++) { const dx = to.x - w.x, dz = to.z - w.z, l = Math.hypot(dx, dz) || 1; walk(COURSE, w, { x: dx / l, z: dz / l, run: true, jump: i % 20 === 0 }, 1 / 30); const p = toHouse(w.x, w.z); expect(floorAt(COURSE, w.x, w.z) === GALLERY, `${u},${v} got to ${p.u.toFixed(1)},${p.v.toFixed(1)}`).toBe(high); expect(Math.abs(p.u) < LOUNGE.u && p.v < LOUNGE.v1 && p.v > -HALF.v).toBe(false); }
    }
  });
  it('stands on level ground with its furniture inside, and nothing grows through it', () => {
    for (let u = PATIO.u0; u <= PATIO.u1; u += 1.7) for (let v = -HALF.v; v <= PATIO.v1; v += 1.7) { const p = fromHouse(u, v); expect(Math.abs(groundHeight(p.x, p.z) - HOUSE.ground)).toBeLessThan(0.12); }
    for (const t of TREES) { const p = toHouse(t.x, t.z); expect(Math.abs(p.u) < 18 && Math.abs(p.v) < 18).toBe(false); }
    for (const f of FURNITURE) { if (f.up) expect(Math.abs(f.u) < HALF.u && Math.abs(f.v) < HALF.v).toBe(true); else expect(f.v).toBeLessThan(PATIO.v1); }
  });
  it('gives a clear view of the first tee from the rail', () => { const a = fromHouse(0, 8.5); for (let t = 0; t <= 1; t += 0.02) { const x = a.x * (1 - t), z = a.z * (1 - t); if (t > 0.45) expect(clearAt(COURSE, x, z, 0.4, 2), `${x.toFixed(0)},${z.toFixed(0)}`).toBe(true); } });
  it('keeps carts and balls out', () => {
    for (const [u, v] of [[0, 14], [-15.5, 5], [0, 5]] as const) { const p = fromHouse(u, v); expect(cartFits(COURSE, p.x, p.z, 0)).toBe(false); const l = fairLie(8, p.x, p.z); expect(COURSE.deck(l.x, l.z)).toBeNull(); expect(canStand(COURSE, l.x, l.z)).toBe(true); }
  });
});
describe('driving', () => {
  const top = (x: number, z: number, yaw: number, boost: boolean) => { const c: CartPose = { x, z, yaw, v: 0, steer: 0 }; let best = 0; for (let i = 0; i < 150; i++) { drive(COURSE, c, { go: 1, turn: 0, brake: false, boost }, 1 / 30); best = Math.max(best, c.v); } return best; };
  it('is as quick on grass as on the path, and quicker with the boost', () => {
    const on = { path: 0, fairway: 0, rough: 0 }, fast = { ...on }; for (let d = 60; d < 480; d += 6) for (let x = -90; x < 90; x += 6) { const s = COURSE.surface(x, -d) as keyof typeof on; if (!(s in on)) continue; for (const a of [0, 3.14]) { on[s] = Math.max(on[s], top(x, -d, a, false)); if (d % 24 === 12) fast[s] = Math.max(fast[s], top(x, -d, a, true)); } }
    expect(on.fairway).toBeGreaterThan(on.path * 0.97); expect(on.rough).toBeGreaterThan(on.path * 0.97); expect(fast.fairway).toBeGreaterThan(CART_SPEED * CART_BOOST * 0.95); expect(fast.fairway).toBeLessThan(CART_SPEED * CART_BOOST * 1.15);
  }, 30_000);
});

describe('playing after dark', () => {
  it('has masts clear of play, paths and trees, and solid to walk into', () => {
    expect(FLOODS.length).toBeGreaterThan(100); expect(FLOODS.length).toBeLessThan(240);
    for (const f of FLOODS) { const d = -f.z; expect(fairwaySdf(f.x, d)).toBeGreaterThan(1); expect(greenSdf(f.x, d)).toBeGreaterThan(4); expect(bunkerSdf(f.x, d)).toBeGreaterThan(1); expect(pathSdf(f.x, d)).toBeGreaterThan(0.8); expect(TREES.some((t) => Math.hypot(t.x - f.x, t.z - f.z) < 1.5)).toBe(false); expect(canStand(COURSE, f.x, f.z)).toBe(false); expect(canStand(COURSE, f.x + 0.8, f.z) || canStand(COURSE, f.x - 0.8, f.z)).toBe(true); }
    for (let i = 0; i < 10; i++) for (const [v, h] of [[COURSE, 0], [COURSE, 9], [RANGE, 0]] as const) { const p = v.start(i, h), c = v.parking(i, h); expect(canStand(v, p.x, p.z)).toBe(true); expect(cartFits(v, c.x, c.z, (c.yaw * Math.PI) / 180)).toBe(true); }
  });
  it('lights every tee, fairway and green, with no dark gaps', () => {
    CARDS.forEach((h, i) => { for (let a = 0; a <= h.length; a += 8) for (const s of [-9, 0, 9]) { const p = onHole(i, a, s); expect(litAt(FLOODS, p.x, -p.d), `hole ${h.n} at ${a}, ${s}`).toBeGreaterThan(0.2); } });
    for (const p of PINS) expect(litAt(FLOODS, p.x, -p.d)).toBeGreaterThan(0.6); for (const t of TEES) expect(litAt(FLOODS, t.x, -t.d)).toBeGreaterThan(0.35); for (let d = 0; d < 290; d += 10) expect(litAt(RANGE.floods, 0, -d)).toBeGreaterThan(0.2);
  });
  it('tells everyone who joins the tee time of the room', () => {
    const said: { t: string; hour?: string }[] = [], r = new Room('DARK', false, 'range', () => undefined, { finished: () => null, tally: () => undefined, did: () => null }, false, undefined, 'night'), ws = { readyState: 1, OPEN: 1, send: (s: string) => said.push(JSON.parse(s)), close: () => undefined, on: () => undefined };
    r.join(ws as never, { name: 'A', hand: 'right', cartColour: 'white', outfit: {} } as never); expect(said.find((m) => m.t === 'welcome')?.hour).toBe('night'); expect(cleanHour('noon')).toBe('day'); for (const m of r.members.values()) r.remove(m);
  });
});
