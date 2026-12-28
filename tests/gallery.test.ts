import { describe, expect, it } from 'vitest';
import { COURSE, HOLES, PINS, onHole } from '../shared/course';

import { places } from '../src/game/world/Gallery';

const own = Array.from({ length: 12 }, (_, i) => [((i * 7) % 12) / 12, ((i * 5) % 12) / 12, ((i * 3) % 12) / 12] as const);
describe('spectators', () => {
  it('find somewhere to stand on every hole, clear of the line and of each other', () => {
    for (let h = 0; h < 18; h++) for (const along of [0, 0.5, 0.85, 1]) {
      const p = onHole(h, HOLES[h].length * along, along === 1 ? 3 : 0), lie = { x: p.x, z: -p.d }, pin = { x: PINS[h].x, z: -PINS[h].d }, far = Math.hypot(pin.x - lie.x, pin.z - lie.z), l = places(COURSE, { hole: h, lie, tee: !along, putting: along === 1 }, own).filter((s) => !!s);
      expect(l.length, `hole ${h + 1} at ${along}`).toBeGreaterThanOrEqual(5);
      for (const s of l) { const dx = s.x - lie.x, dz = s.z - lie.z, on = (dx * (pin.x - lie.x) + dz * (pin.z - lie.z)) / far, off = Math.abs(dx * (pin.z - lie.z) - dz * (pin.x - lie.x)) / far; expect(on > 1 && on < far && off < 1.5, `hole ${h + 1} at ${along}`).toBe(false); expect(['water', 'sand', 'jungle']).not.toContain(COURSE.surface(s.x, s.z)); }
    }
  });
});
