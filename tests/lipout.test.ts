import { expect, test } from 'vitest';
import { BALL_RADIUS, BallSim, RANGE_GROUND, type Ground } from '../shared/physics';

const green: Ground = { ...RANGE_GROUND, height: () => 0, normal: () => ({ x: 0, y: 1, z: 0 }), surface: () => 'green', waterLevel: () => -9, trunks: [], trunksNear: () => [], bushesNear: () => [] }, cup = { x: 0, z: -3 };
/** A putt from three metres at the hole, so much off its middle, with and without a hole there. */
function putt(speed: number, off: number, hole = true) {
  const sim = new BallSim({ speed, launchDeg: 0, azimuthDeg: 0, backspin: 0, sidespin: 0 }, { x: off, y: BALL_RADIUS, z: 0 }, { ...green, cupNear: () => (hole ? cup : null) }); let lips = 0, at = 0; sim.onEvent = (e) => { if (e.type === 'lip') lips++; };
  let heading = 0; while (!sim.done) { sim.step(); if (sim.speed > 0.2) heading = (Math.atan2(sim.vel.x, -sim.vel.z) * 180) / Math.PI; if (sim.pos.z > -3) at = sim.speed; }
  return { in: sim.phase === 'holed', x: sim.pos.x, past: -3 - sim.pos.z, heading, lips, at };
}

test('a putt with too much pace to drop comes off the hole on another line and slower', () => {
  const rows: { off: number; v: number; at: number; in: boolean; turn: number; went: number; would: number; lips: number }[] = []; for (const off of [0, 0.02, 0.04, 0.056, 0.07, -0.056]) for (const v of [2.9, 3.4, 3.8, 4.5, 6]) { const a = putt(v, off), b = putt(v, off, false); rows.push({ off, v, at: +b.at.toFixed(2), in: a.in, turn: Math.round(a.heading), went: +Math.hypot(a.x - off, a.past).toFixed(2), would: +b.past.toFixed(2), lips: a.lips }); }
  for (const r of rows) { if (r.in || r.would < 0.1) { expect(r.lips).toBe(0); continue; } expect(r.lips, JSON.stringify(r)).toBe(1); expect(r.went).toBeLessThan(r.would); if (Math.abs(r.off) > 0.03 && r.v < 5) expect(Math.abs(r.turn)).toBeGreaterThan(12); }
  // Round toward the side the hole is on, and the mirror image on the other side.
  const r = putt(4.2, 0.056), l = putt(4.2, -0.056); expect(r.heading).toBeLessThan(-12); expect(l.heading).toBeCloseTo(-r.heading, 1);
});
test('a putt of the right pace still drops, and one that misses the hole is left alone', () => {
  expect(putt(3.4, 0.02).in).toBe(true); const wide = putt(3.4, 0.1); expect(wide.lips).toBe(0); expect(wide.x).toBeCloseTo(0.1, 5);
});
