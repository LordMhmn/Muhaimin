import { describe, expect, it } from 'vitest';
import { greenSdf, pinOf, ROUTES, type Route } from '../shared/course';
import { newRound, canConcede } from '../shared/round';
import { ballAt, evaluateSwing, pureSwing } from '../shared/swing';
import { simulateShot, BallSim } from '../shared/physics';
import { TRICKS, tricked } from '../shared/trick';
import { venueOf } from '../shared/venues';
import { getClub } from '../shared/clubs';
import { teeSpot } from '../shared/course';

const clubs = TRICKS.filter((t) => t.kind !== 'putter');
describe('the trick clubs', () => {
  for (const route of ['full', 'head', 'headin', 'pines', 'pinesin'] as Route[]) it(`do what they say on every hole: ${route}`, () => {
    const v = venueOf('course', route), { first, last } = ROUTES[route];
    for (let hole = first; hole <= last; hole++) for (const t of clubs) for (const [into, aim, length] of [[true, 0, 1], [false, 0, 1], [false, 140, 0.2]] as const) {
      const p = pinOf(hole), tee = teeSpot(hole, 2), near = { x: p.x + 70, z: -p.d + 60 };
      for (const from of [tee, near]) {
        const swing = { ...pureSwing(), length }, l = tricked(v, evaluateSwing(swing, t.club, 'right', aim).launch, t.club, from.x, from.z, hole, into), s = simulateShot(l, ballAt(v, from.x, from.z, t.club), aim, v), to = Math.hypot(s.rest.x - p.x, s.rest.z + p.d), say = `hole ${hole + 1} ${t.name} into ${into} aim ${aim} from ${from === tee ? 'tee' : 'near'}: ${s.surface} ${to.toFixed(2)}`;
        expect(s.duration, say).toBeLessThan(20);
        if (into) { expect(s.holed, say).toBe(true); continue; } expect(s.holed, say).toBe(false);
        const kind = getClub(t.club).kind;
        if (kind !== 'driver' && kind !== 'wood') { expect(greenSdf(s.rest.x, -s.rest.z), say).toBeLessThan(0); expect(to, say).toBeLessThan(0.9); expect(canConcede({ ...newRound(0, route), hole, strokes: 1, lie: { x: s.rest.x, z: s.rest.z } }), say).toBe(true); }
        else expect(s.surface === 'fairway' || (to > 0.9 && to < 1.6 && s.surface === 'green'), say).toBe(true);
      }
    }
  });
  it('lands, hops and rolls out without a jump', () => {
    const v = venueOf('course', 'front'), t = teeSpot(0, 2), l = tricked(v, evaluateSwing(pureSwing(), 'DR', 'right', 0).launch, 'DR', t.x, t.z, 0, false), sim = new BallSim(l, ballAt(v, t.x, t.z, 'DR'), v); let was = { ...sim.pos }, step = 0; const kinds: string[] = []; sim.onEvent = (e) => kinds.push(e.type);
    while (!sim.done) { sim.step(); step = Math.max(step, Math.hypot(sim.pos.x - was.x, sim.pos.y - was.y, sim.pos.z - was.z)); was = { ...sim.pos }; } expect(step).toBeLessThan(1.2); expect(kinds).toContain('bounce'); expect(kinds).toContain('rest');
  });
});
