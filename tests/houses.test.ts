import { describe, expect, it } from 'vitest';
import { cartFits, drive, type CartPose } from '../shared/cart';
import * as first from '../shared/clubhouse';
import { courseOf } from '../shared/course';
import { venueOf } from '../shared/venues';
import { AULD, COVE, LAGOON, LONGLEAF, PINES, STEELMOOR, SEATS, SEAT_REACH, cleanSeat, type House } from '../shared/houses';
import { litAt } from '../shared/hours';
import { clearance } from '../shared/venue';
import { BODY_RADIUS, canStand, clearAt, floorAt, standing, walk, type Walker } from '../shared/walk';

const houses: [string, House, 1 | 2 | 3 | 4 | 5 | 6, 'head' | 'pines' | 'auld' | 'lagoon' | 'sands' | 'steel', [number, number][], [number, number, number, number][]][] = [
  ['Cobble Cove', COVE, 1, 'head', [[-0.6, 15.2], [-0.6, 12], [-0.9, 8.4], [-1.6, 5.4], [-3.5, 3.2], [-5.6, 3.2], [-9, 3.4], [-3.5, 3.2], [-0.9, 5.5], [-0.9, 8.4], [6.6, 7.6], [1, 8.4], [-1.4, 9], [-2.4, 13], [-9.6, 13], [-9.6, 9]], [[-3.5, 2.4, -3.5, -2], [0, -7, 0, 0], [6.5, 7.6, 6.5, 3], [13, 2, 6, 2], [-9, 3.4, -13, 3.4], [0, 12, -4, -10]]],
  ['Magnolia National', PINES, 2, 'pines', [[0, 15.4], [0, 10], [0, 6], [0, 3.2], [5, 3.1], [8.9, 3.3], [10.5, 3.35], [12.4, 3.35], [10.5, 3.35], [8.9, 3.3], [0, 3.2], [-8.9, 3.3], [-12.4, 3.35], [-8.9, 3.3], [0, 3.2], [0, 11], [-2, 11.8], [-8, 9]], [[0, 2.4, 0, -2], [0, -7, 0, 0], [12, -3, 4, -3], [6.4, 3.1, 6.4, 9], [1.5, 6.9, 6, 9], [-6.4, 3.1, -6.4, 9]]],
  ['Auldhaven', AULD, 3, 'auld', [[0, 16], [0, 11], [0, 7.4], [0, 4.4], [0, 3], [2.6, 4.2], [-2.6, 4.2], [0, 4.4], [0, 7.6], [-5.6, 7.4], [-9.6, 7], [-9.6, 11], [-5.8, 10.8], [0, 9], [5.4, 7.4], [9.6, 6.6], [9.8, 11]], [[0, 4, 0, -2], [0, -8, 0, 0], [-6, 5.8, -6, 0], [6, 5.8, 6, 0], [3, 4.4, 6, 4.4], [-3, 4.4, -6, 4.4]]],
  ['Heron Lagoon', LAGOON, 4, 'lagoon', [[0, 15.5], [0, 13], [1.9, 10.4], [1.2, 7.6], [0, 6.8], [0, 3], [0, 2.2], [4.6, 3.6], [8.8, 3.9], [4.6, 3.6], [0, 3.4], [-4.6, 3.6], [-8.8, 3.9], [-4.6, 3.6], [0, 3.4], [0, 7], [-4, 7.4], [-9.8, 7], [-6.8, 11.8], [-1.9, 11.6], [0, 13.4], [0, 15]], [[0, 2.6, 0, -2], [0, -7.5, 0, 0], [6, 7, 6, 3], [-6, 7, -6, 3], [8.8, 3.9, 13, 3.9], [-6, 14.4, -6, 9]]],
  ['Longleaf Sands', LONGLEAF, 5, 'sands', [[0, 15.5], [0, 13], [1.7, 11.6], [1.7, 7], [0, 6.6], [0, 4.4], [0, 2.7], [2.6, 2.7], [6.4, 2.7], [9.8, 2.7], [2.6, 2.7], [-2.6, 2.7], [-9.8, 2.7], [-2.6, 2.7], [0, 2.7], [0, 6.6], [2.5, 7], [6.8, 6.9], [6.8, 11], [2.4, 11], [0, 12.5], [0, 15]], [[0, 2.4, 0, -2], [0, -7, 0, 0], [6.4, 6.6, 6.4, 0], [-6.4, 6.6, -6.4, 0], [9.8, 2.7, 13, 2.7], [-12, -2, -6, -2]]],
  ['Steelmoor', STEELMOOR, 6, 'steel', [[0, 15.5], [0, 12.6], [1.9, 11], [1.9, 7.2], [0, 6.4], [0, 4.6], [0, 2.7], [1.9, 2.6], [-1.9, 2.6], [0, 2.8], [0, 6.4], [3, 6.8], [7.2, 6.7], [2, 6.9], [0, 12.6], [0, 15.5]], [[0, 2.6, 0, -2], [0, -7.5, 0, 0], [5, 6.4, 6.5, 0], [-5, 6.4, -6.5, 0], [1.9, 2.6, 8, 2.6], [-13, -2, -6, -2]]],
];
describe.each(houses)('the clubhouse of %s', (_, H, site, route, stops, barred) => {
  const V = venueOf('course', route), C = courseOf(site), stand = (u: number, v: number) => { const p = H.fromHouse(u, v); return standing(p.x, p.z); };
  it('stands on level ground by the first tee, with nothing growing through it or in the way of the view', () => {
    for (let u = H.lawn[0]; u <= H.lawn[1]; u += 1.5) for (let v = H.lawn[2]; v <= H.lawn[3]; v += 1.5) { const p = H.fromHouse(u, v); expect(Math.abs(C.groundHeight(p.x, p.z) - H.ground)).toBeLessThan(0.05); expect(C.pathSdf(p.x, -p.z)).toBeGreaterThan(2); }
    const t = C.onHole(0, 0, 0); expect(Math.hypot(t.x - H.tee[0], -t.d - H.tee[1])).toBeLessThan(1.5); expect(Math.hypot(t.x - H.x, t.d - H.d)).toBeLessThan(site === 6 ? 95 : 62);
    for (const o of [...C.TREES, ...C.FLOODS.map((f) => ({ x: f.x, z: f.z }))]) expect(H.clears(o.x, o.z, 0)).toBe(false); if (site !== 3) expect(C.TREES.length).toBeGreaterThan(500);
    const a = H.fromHouse(0, 9); for (let k = 0.3; k < 0.94; k += 0.02) { const x = a.x + (t.x - a.x) * k, z = a.z + (-t.d - a.z) * k; expect(clearAt(V, x, z, 0.4, 2), `${x.toFixed(0)},${z.toFixed(0)}`).toBe(true); }
  });
  it('can be walked from the grass up on to the floor and all over it, with no jumps', () => {
    const w: Walker = stand(...stops[0]); let y = floorAt(V, w.x, w.z), jump = 0, top = -99;
    for (const [u, v] of stops) { const to = H.fromHouse(u, v); let ok = false; for (let i = 0; i < 700 && !ok; i++) { const dx = to.x - w.x, dz = to.z - w.z, l = Math.hypot(dx, dz); if (l < 0.25) ok = true; else { walk(V, w, { x: dx / l, z: dz / l, run: l > 1.5, jump: false }, 1 / 30); const f = floorAt(V, w.x, w.z); jump = Math.max(jump, Math.abs(f - y)); y = f; top = Math.max(top, f); } } expect(ok, `${u},${v}: ${JSON.stringify(H.toHouse(w.x, w.z))}`).toBe(true); }
    expect(top).toBe(H.UP); expect(jump).toBeLessThan(0.3);
  });
  it('lets nobody through its walls or over its rails', () => {
    for (const [u, v, tu, tv] of barred) { const w = stand(u, v), to = H.fromHouse(tu, tv); expect(canStand(V, w.x, w.z), `start ${u},${v}`).toBe(true); for (let i = 0; i < 240; i++) { const dx = to.x - w.x, dz = to.z - w.z, l = Math.hypot(dx, dz) || 1; walk(V, w, { x: dx / l, z: dz / l, run: true, jump: i % 20 === 0 }, 1 / 30); const p = H.toHouse(w.x, w.z); for (const [a, b, c, d] of H.rooms) expect(p.u > a && p.u < b && p.v > c && p.v < d, `${u},${v} got to ${p.u.toFixed(1)},${p.v.toFixed(1)}`).toBe(false); } }
    if (site === 2) for (const u of [6.4, -6.4]) { const w = stand(u, 3.1), to = H.fromHouse(u, 9); for (let i = 0; i < 200; i++) { walk(V, w, { x: to.x - w.x, z: to.z - w.z, run: true, jump: i % 20 === 0 }, 1 / 30); expect(H.toHouse(w.x, w.z).v).toBeLessThan(5.1); } }
  });
  it('has seats that can be reached from the floor, no two in one place', () => {
    expect(H.seats.length).toBeGreaterThan(19);
    H.seats.forEach((q, i) => { let found = false; for (let a = 0; a < 6.3 && !found; a += 0.2) for (const d of [0.7, 0.9, 1.1, 1.25]) { const x = q.x + Math.sin(a) * d, z = q.z + Math.cos(a) * d; if (d < SEAT_REACH && Math.abs(floorAt(V, x, z) - q.y) < 0.25 && !V.solidsNear(x, z).some((s) => clearance(s, x, z).gap < BODY_RADIUS + 0.02)) { found = true; break; } } const p = H.toHouse(q.x, q.z); expect(found, `seat ${i} at ${p.u.toFixed(1)},${p.v.toFixed(1)}`).toBe(true); for (let k = 0; k < i; k++) expect(Math.hypot(H.seats[k].x - q.x, H.seats[k].z - q.z)).toBeGreaterThan(0.6); });
  });
  it('keeps carts out and leaves those of the first tee room to drive off', () => {
    for (const [u, v] of [[0, site === 3 ? 7 : site >= 5 ? 10.5 : 12], [0, 3], [-5, 9]]) { const p = H.fromHouse(u, v); expect(cartFits(V, p.x, p.z, 0)).toBe(false); }
    for (let i = 0; i < 10; i++) { const c = V.parking(i, site * 18), yaw = (c.yaw * Math.PI) / 180; expect(cartFits(V, c.x, c.z, yaw)).toBe(true); const p: CartPose = { x: c.x, z: c.z, yaw, v: 0, steer: 0 }; for (let k = 0; k < 60; k++) drive(V, p, { go: 1, turn: 0, brake: false, boost: false }, 1 / 30); expect(Math.hypot(p.x - c.x, p.z - c.z)).toBeGreaterThan(4); }
  });
  it('leaves the first and last holes lit after dark', () => { for (const h of [0, 17]) for (let a = 0; a <= C.HOLES[h].length; a += 8) { const p = C.onHole(h, a, 0); expect(litAt(C.FLOODS, p.x, -p.d), `${h + 1} at ${a}`).toBeGreaterThan(0.1); } });
});
it("Palmera's seats keep their numbers, and every number has a seat", () => {
  expect(SEATS.slice(0, first.SEATS.length)).toEqual(first.SEATS); expect(SEATS.length).toBe(first.SEATS.length + COVE.seats.length + PINES.seats.length + AULD.seats.length + LAGOON.seats.length + LONGLEAF.seats.length + STEELMOOR.seats.length);
  expect([cleanSeat(0), cleanSeat(SEATS.length - 1), cleanSeat(SEATS.length), cleanSeat(-1), cleanSeat(1.5), cleanSeat('0')]).toEqual([0, SEATS.length - 1, null, null, null, null]);
});
