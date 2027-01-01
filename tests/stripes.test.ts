import { expect, test } from 'vitest';
import { courseOf } from '../shared/course';

test('the sixteenth at Longleaf Sands is mown along its own line, not that of the next tee beside it', () => {
  const c = courseOf(5); let seen = 0;
  for (let a = 200; a < 440; a += 6) for (let s = -24; s <= 24; s += 4) {
    const p = c.onHole(15, a, s), l = c.layout(p.x, p.d); if (l.fairway > -1) continue;
    seen++; expect(Math.abs(l.across - c.placeOn(15, p.x, -p.d).s), `${a} m out, ${s} m across`).toBeLessThan(0.5);
  }
  expect(seen).toBeGreaterThan(150);
});
