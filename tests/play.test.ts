import { describe, expect, it } from 'vitest';
import { ROUTES, pinOf } from '../shared/course';
import { MAGNET, MODELS, OWNER_ITEMS, OWNER_MODELS, cleanKit } from '../shared/gear';
import { BallSim, CALM, simulateShot } from '../shared/physics';
import { afterShot, concede, newRound } from '../shared/round';
import { allowedKit, EVERYTHING, itemOf } from '../shared/shop';
import { ballAt, evaluateSwing, lured, pureSwing } from '../shared/swing';
import { venueOf } from '../shared/venues';
import { Room } from '../server/room';

const v = venueOf('course', 'front'), shotTo = (x: number, z: number, more: object) => ({ carry: 0, total: 0, apex: 0, offline: 0, duration: 1, rest: { x, y: 0, z }, surface: 'fairway', holed: false, ...more }) as never;
describe('the trick putter', () => {
  for (const [route, holes] of [['full', 18], ['head', 9], ['headin', 9], ['pines', 9], ['pinesin', 9]] as const) it(`finds the hole from every tee, any way it is aimed: ${route}`, () => {
    const at = venueOf('course', route), first = newRound(0, route).hole;
    for (let i = first; i < first + holes; i++) for (const aim of [0, 180, 77]) for (const length of [0.1, 1]) {
      const r = { ...newRound(0, route), hole: i }, p = pinOf(i), tee = i === first ? r.lie : { x: p.x + 60, z: -p.d + 45 }, l = lured(at, evaluateSwing({ ...pureSwing(), length }, 'PT', 'right', aim).launch, tee.x, tee.z, p), s = simulateShot(l, ballAt(at, tee.x, tee.z, 'PT'), aim, at);
      expect(s.holed, `hole ${i + 1} aim ${aim}`).toBe(true); expect(s.duration).toBeLessThan(25);
    }
  });
  it('rolls along a green and never leaves the ground there', () => {
    const p = pinOf(0), x = p.x + 5, z = -p.d + 1, l = lured(v, evaluateSwing({ ...pureSwing(), length: 0.4 }, 'PT', 'right', 200).launch, x, z, p), sim = new BallSim(l, ballAt(v, x, z, 'PT'), v); let high = 0; const top = sim.pos.y;
    while (!sim.done) { sim.step(); high = Math.max(high, sim.pos.y - top); } expect(sim.phase).toBe('holed'); expect(high).toBeLessThan(0.6);
  });
  for (const route of ['full', 'head', 'headin', 'pines', 'pinesin'] as const) it(`sinks a putt as any putt is sunk, by its line and its pace: ${route}`, () => {
    const at = venueOf('course', route), { first, last } = ROUTES[route]; let fair = 0, all = 0, slow = 0;
    for (let i = first; i <= last; i++) for (const [a, far] of [[0, 1.2], [1.4, 4], [2.9, 7], [4.4, 11], [5.4, 16]]) {
      const p = pinOf(i), x = p.x + Math.cos(a) * far, z = -p.d + Math.sin(a) * far; if (at.surface(x, z) !== 'green') continue;
      const env = { ...CALM, wet: i % 2 }, began = performance.now(), l = lured(at, evaluateSwing({ ...pureSwing(), length: 0.3 }, 'PT', 'right', 200).launch, x, z, p, env), s = simulateShot(l, ballAt(at, x, z, 'PT'), 200, at, env); slow = Math.max(slow, performance.now() - began); expect(s.holed, `hole ${i + 1} from ${far}`).toBe(true); expect(s.duration).toBeLessThan(25);
      all++; if (simulateShot({ ...l, lure: undefined }, ballAt(at, x, z, 'PT'), 200, at, env).holed) fair++;
    }
    console.log(route, `${fair} of ${all} with no help`, slow.toFixed(0), 'ms at most'); expect(fair / all).toBeGreaterThan(0.93);
  });
  it('belongs to the owner and nobody else', () => {
    expect(OWNER_ITEMS).toContain('club:owner-magnet'); expect([...MODELS, ...OWNER_MODELS]).not.toContain(MAGNET); expect(itemOf('club:owner-magnet')!.price).toBe(0);
    expect(cleanKit({ putter: 'owner-magnet' }).putter).toBeUndefined(); expect(allowedKit(cleanKit({ magnet: true }), [EVERYTHING]).magnet).toBeUndefined(); expect(allowedKit(cleanKit({ magnet: true }), OWNER_ITEMS).magnet).toBe(true);
  });
  it('is refused by the server without it, and holes out with it', () => {
    for (const has of [false, true]) {
      const said: { t: string; shot?: { result: { holed: boolean }; round: { hole: number; scores: (number | null)[] } } }[] = [], room = new Room('MAGN', false, 'course', () => undefined, { finished: () => null, tally: () => undefined, did: () => null }, true, undefined, 'day', 'front'), who = { name: 'Jo', hand: 'right', outfit: {}, cartColour: 'white', kit: has ? { magnet: true } : {} } as never;
      const m = room.join({ readyState: 1, OPEN: 1, close() {}, send: (t: string) => said.push(JSON.parse(t)) } as never, who, null), lie = m.state.round!.lie; room.move(m, { ...m.state, ...lie, ball: lie } as never);
      room.shot(m, 1, 'PT', 170, pureSwing(), undefined, undefined, true); const got = said.find((s) => s.t === 'shot'); expect(!!got).toBe(has); if (has) { expect(got!.shot!.result.holed).toBe(true); expect(m.state.round!.scores[0]).toBe(1); expect(m.tricked?.length).toBe(1); } else expect(said.some((s) => s.t === 'rejected')).toBe(true);
      
    }
  });
});
describe('the figures of a round', () => {
  it('counts fairways, greens, putts and the longest drive', () => {
    let r = newRound(0, 'front'); const p = pinOf(0), mid = v, spot = (() => { for (let d = 180; d < 300; d += 2) for (let x = -60; x <= 60; x += 3) if (mid.surface(r.lie.x + x, r.lie.z - d) === 'fairway') return { x: r.lie.x + x, z: r.lie.z - d }; return null; })()!;
    expect(spot).toBeTruthy(); r = afterShot(r, 0, shotTo(spot.x, spot.z, { total: 240 })).round; expect(r.tally!.fairways).toEqual([1, 1]); expect(r.tally!.drive).toBe(240);
    r = afterShot(r, 0, shotTo(p.x + 6, -p.d, { total: 150, surface: 'green' })).round; expect(r.tally!.on).toBe(true);
    r = afterShot(r, 0, shotTo(p.x + 1, -p.d, { total: 5, surface: 'green' })).round; r = afterShot(r, 0, shotTo(p.x, -p.d, { total: 1, holed: true, surface: 'green' })).round;
    expect(r.hole).toBe(1); expect(r.tally).toMatchObject({ holes: 1, greens: 1, putts: 2, made: 1, longest: 1, penalties: 0, on: false, now: 0 });
  });
  it('counts a given putt, and a lost ball is no fairway', () => {
    let r = newRound(0, 'front'); const p = pinOf(0); r = afterShot(r, 0, shotTo(0, 0, { surface: 'water', total: 260, lastDry: { x: r.lie.x, z: r.lie.z }, dry: { x: r.lie.x, z: r.lie.z } })).round; expect(r.tally!).toMatchObject({ fairways: [0, 1], drive: 0, penalties: 1 });
    r = afterShot(r, 0, shotTo(p.x + 0.4, -p.d, { surface: 'green', total: 9 })).round; const done = concede(r, 0); expect(done.hole).toBe(1); expect(done.tally!).toMatchObject({ putts: 1, made: 1, holes: 1 });
  });
  it('leaves rounds from before alone', () => { const { tally: _, ...old } = newRound(0, 'front'); const p = pinOf(0); expect(afterShot(old, 0, shotTo(p.x, -p.d, { holed: true })).round.tally).toBeUndefined(); });
});

