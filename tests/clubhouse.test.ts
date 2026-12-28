import { describe, expect, it } from 'vitest';
import { CART_BOOST, CART_SPEED, cartFits, drive, type CartPose } from '../shared/cart';
import { FURNITURE, HOUSE, PATIO, ROOMS, SEATS, SEAT_REACH, STEPS, VERANDA, cleanSeat, fromHouse, toHouse } from '../shared/clubhouse';
import { COURSE, fairLie, groundHeight } from '../shared/course';
import { PALMERA } from '../shared/palmera';
import { RANGE, clearance } from '../shared/venue';
import { CARDS as ALL, bunkerSdf, fairwaySdf, greenSdf, onHole, pathSdf } from '../shared/course';
import { cleanHour, litAt } from '../shared/hours';
import { Room } from '../server/room';
import { BODY_RADIUS, canStand, clearAt, floorAt, standing, walk, type Walker } from '../shared/walk';
const { FLOODS, TEES, TREES, PINS } = PALMERA, CARDS = ALL.slice(0, 18);

/** Walks to each place in turn, given in the house's own axes; false if it gets stuck. */
const route = (w: Walker, stops: [number, number][], each?: (w: Walker) => void) => stops.every(([u, v]) => { const to = fromHouse(u, v); for (let i = 0; i < 900; i++) { const dx = to.x - w.x, dz = to.z - w.z, l = Math.hypot(dx, dz); if (l < 0.25) return true; walk(COURSE, w, { x: dx / l, z: dz / l, run: l > 1.5, jump: false }, 1 / 30); each?.(w); } return false; });
const stand = (u: number, v: number) => { const p = fromHouse(u, v); return standing(p.x, p.z); };

describe('the clubhouse', () => {
  it('can be walked: over the patio, up either steps and round the veranda, with no jumps in the floor', () => {
    const w = stand(0, 19); let y = floorAt(COURSE, w.x, w.z), jump = 0; const sv = (STEPS.side.v0 + STEPS.side.v1) / 2, G = VERANDA.y;
    const ok = route(w, [[0, 14.2], [0, 9], [0, 5.6], [5.9, 5.7], [8.6, 5.7], [8.6, 2.3], [8.2, 0.6], [8.3, -2.6], [8.2, 0.6], [8.6, 2.3], [8.6, 5.7], [0, 5.6], [-8.6, 5.7], [-9, sv], [-11.5, sv], [-9, sv], [-8.6, 5.7], [0, 5.6], [0, 2.5]], (p) => { const f = floorAt(COURSE, p.x, p.z); jump = Math.max(jump, Math.abs(f - y)); y = f; expect(canStand(COURSE, p.x, p.z)).toBe(true); });
    expect(ok, JSON.stringify(toHouse(w.x, w.z))).toBe(true); expect(y).toBe(G); expect(jump).toBeLessThan(0.3);
  });
  it('lets nobody through its walls or over its rails', () => {
    for (const [u, v, tu, tv] of [[0, 2.4, 0, -2], [0, -6, 0, 0], [12, 1, 4, 1], [-12, -2, -4, -2], [6, 5.6, 6, 12], [8.4, 2.2, 12, 2.2], [8.3, -2.6, 8.3, -8]] as const) {
      const w = stand(u, v), high = floorAt(COURSE, w.x, w.z) === VERANDA.y; if (!canStand(COURSE, w.x, w.z)) throw new Error(`cannot start at ${u} ${v}`); const to = fromHouse(tu, tv);
      for (let i = 0; i < 240; i++) { const dx = to.x - w.x, dz = to.z - w.z, l = Math.hypot(dx, dz) || 1; walk(COURSE, w, { x: dx / l, z: dz / l, run: true, jump: i % 20 === 0 }, 1 / 30); const p = toHouse(w.x, w.z); expect(floorAt(COURSE, w.x, w.z) === VERANDA.y, `${u},${v} got to ${p.u.toFixed(1)},${p.v.toFixed(1)}`).toBe(high); expect(Math.abs(p.u) < ROOMS.u && p.v < ROOMS.v1 && p.v > VERANDA.v0).toBe(false); }
    }
  });
  it('stands on level ground with its furniture inside, and nothing grows through it', () => {
    for (let u = STEPS.side.u; u <= VERANDA.u; u += 1.3) for (let v = VERANDA.v0; v <= PATIO.v1; v += 1.3) { const p = fromHouse(u, v); expect(Math.abs(groundHeight(p.x, p.z) - HOUSE.ground)).toBeLessThan(0.12); }
    for (const t of TREES) { const p = toHouse(t.x, t.z); expect(Math.abs(p.u) < 13 && p.v > -7 && p.v < 17).toBe(false); }
    for (const f of FURNITURE) if (f.up) expect(Math.abs(f.u) < VERANDA.u - 0.3 && f.v > VERANDA.v0 && f.v < VERANDA.v1 - 0.3 && !(Math.abs(f.u) < ROOMS.u && f.v < ROOMS.v1)).toBe(true); else expect(f.v > VERANDA.v1 && f.v < PATIO.v1 && Math.abs(f.u) < PATIO.u).toBe(true);
  });
  it('has seats that can be reached from the floor, two never in one place, and those by the rail look at the first tee', () => {
    expect(SEATS.length).toBeGreaterThan(30); const legs = 0.02;
    SEATS.forEach((q, i) => { let found = false; for (let a = 0; a < 6.3 && !found; a += 0.2) for (const d of [0.7, 0.9, 1.1, 1.25]) { const x = q.x + Math.sin(a) * d, z = q.z + Math.cos(a) * d; if (!COURSE.solidsNear(x, z).some((s) => clearance(s, x, z).gap < BODY_RADIUS + legs) && Math.abs(floorAt(COURSE, x, z) - q.y) < 0.25 && d < SEAT_REACH) { found = true; break; } } expect(found, `seat ${i}`).toBe(true); for (let k = 0; k < i; k++) expect(Math.hypot(SEATS[k].x - q.x, SEATS[k].z - q.z)).toBeGreaterThan(0.6); });
    const rail = SEATS.filter((q) => Math.abs(toHouse(q.x, q.z).v - 6.95) < 0.01); expect(rail.length).toBe(8); for (const q of rail) { const away = Math.atan2(TEES[0].x - q.x, TEES[0].d + q.z) - q.yaw; expect(Math.abs(Math.atan2(Math.sin(away), Math.cos(away)))).toBeLessThan(0.25); }
    expect([cleanSeat(0), cleanSeat(-1), cleanSeat(1.5), cleanSeat('0'), cleanSeat(SEATS.length)]).toEqual([0, null, null, null, null]);
  });
  it('seats one golfer to a chair, shows everybody, and lets them up when they walk off', () => {
    type Said = { t: string; id?: string; chair?: number | null }; const r = new Room('SEAT', false, 'course', () => undefined, { finished: () => null, tally: () => undefined, did: () => null }), said: Said[][] = [[], []];
    const [a, b] = said.map((l) => r.join({ readyState: 1, OPEN: 1, send: (s: string) => l.push(JSON.parse(s)), close: () => undefined, on: () => undefined } as never, { name: 'A', hand: 'right', cartColour: 'white', outfit: {} } as never)!), q = SEATS[0];
    r.rest(a, 0); expect(a.state.chair ?? null, 'from the tee').toBe(null); for (const m of [a, b]) Object.assign(m.state, { x: q.x + 0.9, z: q.z }); r.rest(a, 0); expect(a.state.chair).toBe(0); expect(said[1].some((m) => m.t === 'rest' && m.id === a.state.id && m.chair === 0)).toBe(true);
    r.rest(b, 0); expect(b.state.chair ?? null).toBe(null); Object.assign(b.state, { x: SEATS[1].x, z: SEATS[1].z + 0.9 }); r.rest(b, 1); expect(b.state.chair).toBe(1); r.rest(b, null); expect(b.state.chair).toBe(null); r.round(a, 'go'); expect(a.state.chair).toBe(null); expect(said[1].filter((m) => m.t === 'rest' && m.id === a.state.id).at(-1)!.chair).toBe(null); for (const m of [...r.members.values()]) r.remove(m);
  });
  it('gives a clear view of the first tee from the rail', () => { const a = fromHouse(0, 8.2); for (let t = 0; t <= 1; t += 0.02) { const x = a.x * (1 - t), z = a.z * (1 - t); if (t > 0.45) expect(clearAt(COURSE, x, z, 0.4, 2), `${x.toFixed(0)},${z.toFixed(0)}`).toBe(true); } });
  it('keeps carts and balls out', () => {
    for (const [u, v] of [[0, 12], [-9.9, 4.4], [0, 5]] as const) { const p = fromHouse(u, v); expect(cartFits(COURSE, p.x, p.z, 0)).toBe(false); const l = fairLie(8, p.x, p.z); expect(COURSE.deck(l.x, l.z)).toBeNull(); expect(canStand(COURSE, l.x, l.z)).toBe(true); }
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
