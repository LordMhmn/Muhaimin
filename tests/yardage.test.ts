import { describe, expect, it } from 'vitest';
import { BAY_COUNT, TARGETS, bayPosition, greenSdf, groundHeight } from '../shared/range';
import { RANGE } from '../shared/venue';
import { greenYardage, range } from '../shared/yardage';
import { divotSize } from '../src/game/Divots';

const eyeAt = (bay: number) => { const b = bayPosition(bay); return { ball: { x: b.x, y: 0, z: 0 }, eye: { x: b.x - 0.7, y: 1.5, z: 1.2 } }; };
const toward = (e: { x: number; y: number; z: number }, x: number, y: number, z: number) => { const d = [x - e.x, y - e.y, z - e.z], l = Math.hypot(...d); return { x: d[0] / l, y: d[1] / l, z: d[2] / l }; };

describe('yardages', () => {
  it('book and rangefinder agree on every flag from every bay', () => {
    for (let bay = 0; bay < BAY_COUNT; bay++) for (const t of TARGETS) {
      const { eye, ball } = eyeAt(bay), r = range(RANGE, eye, toward(eye, t.x, groundHeight(t.x, -t.d) + t.stick * 0.7, -t.d), ball), q = greenYardage(RANGE, t, bayPosition(bay));
      expect(r.kind).not.toBe('none');
      if (r.kind === 'flag' && r.target === t) { expect(r.distance).toBeCloseTo(q.flag, 3); expect(r.plays).toBeCloseTo(q.plays, 0); }
      else expect(r.kind).toBe('flag'); // another stick stands exactly in line
    }
  });
  it('front, flag and back are in order and on the edge of the green', () => {
    for (const t of TARGETS) {
      const q = greenYardage(RANGE, t, bayPosition(4)), b = bayPosition(4), u = [(t.x - b.x) / q.flag, t.d / q.flag];
      expect(q.front).toBeLessThan(q.flag); expect(q.back).toBeGreaterThan(q.flag);
      expect(Math.abs(greenSdf(b.x + u[0] * q.front, u[1] * q.front))).toBeLessThan(0.6);
    }
  });
  it('reads bare ground, and nothing in the sky', () => {
    const { eye, ball } = eyeAt(4);
    const g = range(RANGE, eye, toward(eye, 25, groundHeight(25, -70), -70), ball);
    expect(g.kind).toBe('ground'); if (g.kind === 'ground') expect(Math.abs(g.distance - Math.hypot(25 - ball.x, 70))).toBeLessThan(1.5);
    expect(range(RANGE, eye, toward(eye, 0, 80, -100), ball).kind).toBe('none');
  });
});

describe('divots', () => {
  it('irons and wedges take turf; a teed driver, a putter and a gentle chip do not', () => {
    expect(divotSize('iron', 0, 1)).toBeGreaterThan(0.9); expect(divotSize('wedge', 0, 1)).toBeGreaterThan(divotSize('wood', 0.02, 1));
    expect(divotSize('driver', 0.045, 1)).toBe(0); expect(divotSize('putter', 0, 1)).toBe(0); expect(divotSize('iron', 0, 0.2)).toBe(0);
  });
});
