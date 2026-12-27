import { expect, it } from 'vitest';
import { pace } from '../src/game/BallCam';

it('replays ease into slow motion for the swing and back out of it, with no jumps', () => {
  for (const putt of [false, true]) {
    let slowest = 1, at = 0; for (let t = -4; t < 6; t += 0.01) { const p = pace(t, putt); expect(Math.abs(pace(t + 0.01, putt) - p)).toBeLessThan(0.03); expect(p).toBeGreaterThan(0.2); expect(p).toBeLessThanOrEqual(1); if (p < slowest) { slowest = p; at = t; } }
    expect(Math.abs(at)).toBeLessThan(0.16); expect(pace(-3, putt)).toBe(1); expect(pace(2.2, putt)).toBe(1);
  }
  // How long the first two seconds of flight take to watch.
  let watched = 0; for (let t = 0; t < 2.1; t += 0.001) watched += 0.001 / pace(t, false); expect(watched).toBeGreaterThan(3); expect(watched).toBeLessThan(5.5); console.log('watched', watched.toFixed(2));
});
