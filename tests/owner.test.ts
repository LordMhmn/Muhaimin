import { describe, expect, it } from 'vitest';
import { CLUBS, type Club } from '../shared/clubs';
import { ROUTES, nearestTee, pinOf, type Route } from '../shared/course';
import { OWNER_MODELS, OWNER_MOST, STATS, tuned, type Stats } from '../shared/gear';
import { cleanRules, type Rules } from '../shared/game';
import { simulateShot } from '../shared/physics';
import { randomGuest } from '../shared/wardrobe';
import { ballAt, evaluateSwing, pureSwing } from '../shared/swing';
import { venueOf } from '../shared/venues';
import { canStand, safeSpot } from '../shared/walk';
import { Room, type Ledger, type Member } from '../server/room';

const all = (n: number) => Object.fromEntries(STATS.map(([k]) => [k, n])) as unknown as Stats;
type Said = { t: string; text?: string; reason?: string };
const ledger = (more: Partial<Ledger> = {}): Ledger => ({ finished: () => null, tally: () => undefined, did: () => null, ...more });
const open = (rules: Partial<Rules> = {}, l = ledger(), route: Route = 'front') => new Room('TEST', false, 'course', () => undefined, l, false, cleanRules(rules), 'day', route);
const come = (r: Room, name: string, account: string | null = null, kit?: object) => {
  const said: Said[] = [], m = r.join({ readyState: 1, OPEN: 1, close() {}, send: (t: string) => said.push(JSON.parse(t)) } as never, { name, hand: 'right', cartColour: 'white', outfit: randomGuest(), ...(kit ? { kit } : {}) } as never, account ? { id: account, index: null } as never : null); return { m, said };
};
const at = (m: Member, hole: number) => { m.state.round = { ...m.state.round!, hole, lie: { ...nearestTee(hole, 0, 0) } }; };

describe("the owner's own clubs", () => {
  const range = venueOf('range', 'front'), hit = (c: Club, n: number, swing = pureSwing()) => { const kit = { [c.kind]: `owner-${c.kind}`, tune: { [c.kind]: all(n) } } as never, g = evaluateSwing(swing, c.id, 'right', 0, 1, kit); return { g, s: simulateShot(g.launch, ballAt(range, 0, 0, c.id), 0, range) }; };
  it('get steadily longer all the way up, and every one still flies and stops', () => {
    for (const c of CLUBS) { let last = 0; for (const n of [8, 12, 15, 16, 30, 60, OWNER_MOST]) { const { s } = hit(c, n); for (const v of [s.total, s.rest.x, s.rest.y, s.rest.z, s.duration]) expect(Number.isFinite(v), `${c.id} at ${n}`).toBe(true); expect(s.duration).toBeLessThan(90); if (c.id === 'DR') { expect(s.carry, `driver at ${n}`).toBeGreaterThan(last); last = s.carry; } } }
    expect(hit(CLUBS[0], OWNER_MOST).s.carry).toBeGreaterThan(hit(CLUBS[0], 8).s.carry * 1.4);
  });
  it('do not jump between 15 and 16', () => { for (const c of CLUBS) { const a = tuned(c, all(15)), b = tuned(c, all(16)); expect(b.ballSpeed / a.ballSpeed).toBeGreaterThan(0.99); expect(b.ballSpeed / a.ballSpeed).toBeLessThan(1.05); } });
  it('put a poor swing right once forgiveness is high enough', () => {
    const poor = { ...pureSwing(), path: 14, tempo: 0.4 } as never, d = CLUBS[0], off = (n: number) => Math.abs(hit(d, n, poor).g.launch.azimuthDeg); expect(off(OWNER_MOST)).toBeLessThanOrEqual(off(8)); expect(hit(d, OWNER_MOST, poor).g.quality).toBeGreaterThanOrEqual(hit(d, 8, poor).g.quality);
  });
  it('keep the nine out of every record, and are told apart from bought ones', () => {
    for (const [kit, honest] of [[{ driver: OWNER_MODELS[0].id }, false], [{}, true]] as const) {
      const wrote: number[][] = [], deeds: unknown[][] = [], r = open({}, ledger({ finished: (_a, s) => { wrote.push(s); return null; }, did: (_a, d) => { deeds.push(d); return null; } })), { m, said } = come(r, 'jo', 'A', kit);
      const lie = m.state.round!.lie; r.move(m, { ...m.state, ...lie, ball: lie } as never); r.shot(m, 1, 'DR', 0, pureSwing(), undefined, undefined, false); expect(said.find((s) => s.t === 'rejected')).toBeUndefined(); expect(said.some((s) => s.text?.includes('will not count'))).toBe(!honest); expect(!m.tricked?.length).toBe(honest); expect(!!m.far).toBe(honest);
      // The rest of the nine, and the last putt.
      const p = pinOf(8); m.state.round = { ...m.state.round!, hole: 8, strokes: 2, scores: m.state.round!.scores.map((_, i) => (i < 8 ? 4 : null)), lie: { x: p.x + 0.3, z: -p.d } }; m.lastShotAt = 0; r.round(m, 'concede'); expect(m.state.round!.done).toBe(true); expect(wrote.length).toBe(honest ? 1 : 0); expect(deeds.flat().length > 0).toBe(honest);
    }
  });
});

describe('going somewhere at once', () => {
  const boss = ledger({ owner: (a) => a === 'BOSS' });
  it('is for the owner alone', () => { const r = open({}, boss), a = come(r, 'jon', 'BOSS'), b = come(r, 'ann', 'ANN'), c = come(r, 'guest'), was = { ...b.m.state }; for (const x of [b, c]) { r.warp(x.m, { x: 0, z: -100 }, undefined, undefined); r.warp(x.m, undefined, undefined, a.m.state.id); } expect(b.m.state).toMatchObject({ x: was.x, z: was.z }); expect(a.m.state.round!.hole).toBe(0); expect(b.said.some((s) => s.t === 'moved')).toBe(false); });
  it('brings a player over, and takes the owner to one', () => {
    const r = open({}, boss), a = come(r, 'jon', 'BOSS'), b = come(r, 'ann', 'ANN'), far = safeSpot(venueOf('course', 'front'), pinOf(4).x, -pinOf(4).d)!; Object.assign(b.m.state, far);
    r.warp(a.m, undefined, b.m.state.id, undefined); const gap = () => Math.hypot(a.m.state.x - b.m.state.x, a.m.state.z - b.m.state.z); expect(gap()).toBeLessThan(8); expect(gap()).toBeGreaterThan(1); expect(a.m.state.x === far.x && a.m.state.z === far.z).toBe(false);
    Object.assign(a.m.state, nearestTee(1, 0, 0)); r.warp(a.m, undefined, undefined, b.m.state.id); expect(gap()).toBeLessThan(8); expect(b.said.some((s) => s.text === 'jon brought you over')).toBe(true);
  });
  for (const route of ['full', 'head', 'pines'] as const) it(`always sets down on dry, open ground wherever the map is clicked: ${route}`, () => {
    const v = venueOf('course', route), b = [1e9, -1e9, 1e9, -1e9]; for (let i = ROUTES[route].first; i <= ROUTES[route].last; i++) { const p = pinOf(i); b[0] = Math.min(b[0], p.x); b[1] = Math.max(b[1], p.x); b[2] = Math.min(b[2], -p.d); b[3] = Math.max(b[3], -p.d); }
    let found = 0; for (let i = 0; i < 18; i++) for (let j = 0; j < 18; j++) { const x = b[0] - 80 + ((b[1] - b[0] + 160) * i) / 17, z = b[2] - 80 + ((b[3] - b[2] + 160) * j) / 17, s = safeSpot(v, x, z); if (!s) continue; found++; expect(canStand(v, s.x, s.z)).toBe(true); expect(v.surface(s.x, s.z)).not.toBe('water'); expect(v.inBounds(s.x, s.z)).toBe(true); }
    expect(found).toBeGreaterThan(100); expect(safeSpot(v, 1e6, 1e6)).toBeNull(); expect(safeSpot(v, NaN, 0)).toBeNull();
  });
});

describe('stopping part way, and playing on', () => {
  for (const format of ['stroke', 'match', 'scramble', 'turns'] as const) it(`hands the game on without them, and back at the hole being played: ${format}`, () => {
    const r = open(format === 'turns' ? { order: 'turns' } : { format, ...(format === 'stroke' ? { order: 'ready' } : {}) } as never), a = come(r, 'ann'), b = come(r, 'bob'); r.sitOut(a.m); expect(a.m.state.watcher).toBe(true); expect(a.m.state.round).toBeNull(); expect(b.said.some((s) => s.text === 'ann has stopped playing and is watching')).toBe(true); expect(b.m.state.round).toBeTruthy();
    at(b.m, 3); if (r.flight) r.flight.state.hole = 3; r.enter(a.m, false); expect(a.m.state.watcher).toBe(false); expect(a.m.state.round!.hole).toBe(3); expect(a.m.state.round!.done).toBeFalsy(); expect(r.flight!.state.turn === null || [a.m.state.id, b.m.state.id].includes(r.flight!.state.turn!)).toBe(true);
  });
  it('keeps the card of somebody who comes back, and can also begin at the first', () => {
    const r = open({ order: 'ready' }), a = come(r, 'ann'), b = come(r, 'bob'); a.m.state.round = { ...a.m.state.round!, hole: 2, scores: a.m.state.round!.scores.map((_, i) => (i < 2 ? 5 : null)) }; at(b.m, 4); r.sitOut(a.m); r.enter(a.m, false);
    expect(a.m.state.round!.hole).toBe(4); expect(a.m.state.round!.scores.slice(0, 5)).toEqual([5, 5, null, null, null]); r.sitOut(a.m); r.enter(a.m, true); expect(a.m.state.round!.hole).toBe(0); expect(a.m.state.round!.scores.every((s) => s === null)).toBe(true);
  });
  it('lets the last one stop as well', () => { const r = open(), a = come(r, 'ann'); r.sitOut(a.m); expect(a.m.state.watcher).toBe(true); r.enter(a.m); expect(a.m.state.round!.hole).toBe(0); });
});
