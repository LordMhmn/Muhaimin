import { VENUES } from '../shared/venues';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLUBS } from '../shared/clubs';
import { COURSE, capeSdf, groundHeight, SEA } from '../shared/course';
import { PLAYERS_MAX, WATCHERS_MAX, cleanRules } from '../shared/game';
import { cartGap, drive, parked } from '../shared/cart';
import type { ServerMessage } from '../shared/protocol';
import { carryAt, cleanLoft, flightAt, launchAngle, loftFor, loftStep } from '../shared/swing';
import { randomGuest } from '../shared/wardrobe';
import { Room } from '../server/room';
import { MOORINGS } from '../src/game/world/Boats';
import { cartTitle } from '../src/game/CartModel';
import { make } from '../src/game/sound/synth';
import { getState, setState } from '../src/store';
import { farText, gapText, inchText, nearText, speedText } from '../src/units';

describe('metres and yards', () => {
  const pick = (units: 'm' | 'yd') => setState({ settings: { ...getState().settings, units } });
  afterEach(() => pick('m'));
  it('shots change to yards, putts to feet, and back', () => {
    pick('m'); expect([farText(150), nearText(3), speedText(200), inchText(5), gapText(12)]).toEqual(['150 m', '3.0 m', '200 km/h', '5 cm', '12.0 m']);
    pick('yd'); expect([farText(150), nearText(3), speedText(200), inchText(5), gapText(12), gapText(100)]).toEqual(['164 yd', '9.8 ft', '124 mph', '2 in', '39 ft', '109 yd']);
  });
});

it('low shots stay down, high ones gain nothing worth having', () => {
  for (const c of CLUBS) { if (c.id === 'PT') continue; const d = [0.5, 0.74, 1, 1.24, 1.52].map((h) => carryAt(c.id, h)); expect(d[0], c.id).toBeLessThan(d[2]); expect(d[3], c.id).toBeLessThan(d[2] * 1.015); expect(d[4], c.id).toBeLessThan(d[3] + 0.5); expect(Math.min(...d)).toBeGreaterThan(d[2] * 0.55); }
});
it('the launch angle moves a degree at a time, stops at the club\'s own, and every degree counts', () => {
  for (const c of CLUBS) {
    if (c.id === 'PT') continue; let k = 1; const seen: number[] = []; for (let i = 0; i < 60; i++) { k = loftStep(c.id, k, -1); seen.push(k); } expect(k).toBe(0.5);
    let own = false; for (let i = 0; i < 60; i++) { const was = k; k = loftStep(c.id, k, 1); expect(k).toBeGreaterThanOrEqual(was); expect(launchAngle(c.id, k) - launchAngle(c.id, was)).toBeLessThan(1.0001); own ||= k === 1; } expect(own, c.id).toBe(true); expect(k).toBe(1.52);
  }
  const high = [12, 14, 16, 18, 20, 22, 24, 26].map((d) => flightAt('7I', loftFor('7I', d)).apex); for (let i = 1; i < high.length; i++) expect(high[i]).toBeGreaterThan(high[i - 1] + 0.5);
  expect([cleanLoft('Stinger'), cleanLoft('Normal'), cleanLoft(99), cleanLoft(NaN), cleanLoft({}), cleanLoft('constructor'), cleanLoft(1.1)]).toEqual([0.5, 1, 1.52, 1, 1, 1, 1.1]);
});
it('the plate on a cart names the course being played', () => { expect([cartTitle(VENUES.course), cartTitle(VENUES.range)]).toEqual(['PALMERA', 'DRIVING RANGE']); });
it('boats float in deep enough water, clear of the shore', () => { for (const m of MOORINGS) { expect(groundHeight(m.x, -m.d)).toBeLessThan(SEA - 1); expect(capeSdf(m.x, m.d)).toBeGreaterThan(40); } });
it('voices and hazards are clean: no clipping, no offset, silent at the end', () => {
  for (const n of ['cheer', 'aww', 'grunt', 'slam', 'splash', 'sand', 'bush', 'leaves', 'trunk', 'coin'] as const) for (const take of [0, 1, 2]) { const d = make(n, 24000, take); let peak = 0, sum = 0; for (const v of d) { peak = Math.max(peak, Math.abs(v)); sum += v; } expect(peak, n).toBeLessThan(0.96); expect(peak, n).toBeGreaterThan(0.2); expect(Math.abs(sum / d.length), n).toBeLessThan(0.02); expect(Math.abs(d[d.length - 1]), n).toBeLessThan(0.01); }
});

it('from every place at the first tees a cart can drive straight out, whoever else is parked', () => {
  for (const h of [0, 9]) { const all = Array.from({ length: PLAYERS_MAX + WATCHERS_MAX }, (_, i) => parked(COURSE.parking(i, h))); for (const [i, p] of all.entries()) { const c = { ...p }, others = all.filter((_, j) => j !== i); for (let t = 0; t < 120; t++) drive(COURSE, c, { go: 1, turn: 0, brake: false }, 1 / 60, others); expect(Math.hypot(c.x - p.x, c.z - p.z), `hole ${h + 1} place ${i}`).toBeGreaterThan(7.5); } }
});

describe('watching', () => {
  beforeEach(() => { vi.useFakeTimers(); }); afterEach(() => { vi.useRealTimers(); });
  const sock = () => { const log: ServerMessage[] = []; return { log, readyState: 1, OPEN: 1, send: (t: string) => { log.push(JSON.parse(t)); }, close() { /* nothing */ } }; };
  const room = (bots: number[] = []) => new Room('TEST', false, 'course', () => undefined, { finished: () => null, tally: () => undefined, did: () => null }, false, cleanRules({ bots }));
  const come = (r: Room, name: string, watch = false) => { const s = sock(), m = r.join(s, { name, hand: 'right', cartColour: 'white', outfit: randomGuest() }, undefined, watch); return { s, m }; };
  it('four play, the next eight only watch, and nobody more fits', () => {
    const r = room(), all = Array.from({ length: PLAYERS_MAX + WATCHERS_MAX }, (_, i) => come(r, `P${i}`).m); expect(all.filter((m) => m.state.round).length).toBe(PLAYERS_MAX); expect(all.filter((m) => m.state.watcher).length).toBe(WATCHERS_MAX); expect(r.full && r.packed).toBe(true);
    // Their carts are parked apart from each other.
    for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) expect(cartGap(a.state.cart, b.state.cart)).toBeGreaterThan(0);
    for (const m of all) r.remove(m);
  });
  it('somebody watching is taken to the golfers, and may take a free place', () => {
    const r = room([1]), a = come(r, 'Ann'), w = come(r, 'Wes', true); expect(w.m.state).toMatchObject({ watcher: true, round: null });
    r.round(w.m, 'go'); const d = Math.hypot(w.m.state.x - a.m.state.round!.lie.x, w.m.state.z - a.m.state.round!.lie.z); expect(d).toBeLessThan(80); expect(w.m.state.round).toBeNull();
    r.enter(w.m); expect(w.m.state.watcher).toBeFalsy(); expect(w.m.state.round).toMatchObject({ hole: 0, strokes: 0 }); expect(w.s.log.some((x) => x.t === 'joined' && x.player.id === w.m.state.id)).toBe(true); r.remove(a.m); r.remove(w.m);
  });
  it('no place is free when four are playing', () => { const r = room([1, 2, 3]), a = come(r, 'Ann'), w = come(r, 'Wes'); expect(w.m.state.watcher).toBe(true); r.enter(w.m); expect(w.m.state.watcher).toBe(true); expect(w.s.log.at(-1)).toMatchObject({ t: 'say' }); r.remove(a.m); r.remove(w.m); });
});
