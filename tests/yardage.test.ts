import { describe, expect, it } from 'vitest';
import { BAY_COUNT, TARGETS, bayPosition, greenSdf, groundHeight } from '../shared/range';
import { RANGE } from '../shared/venue';
import { greenYardage, playsLike, range } from '../shared/yardage';
import { COURSE, HOLES, PINS, groundHeight as land, onHole, surfaceAt } from '../shared/course';
import { CLUBS } from '../shared/clubs';
import { CLUB_DISTANCE, ballAt, evaluateSwing, pureSwing } from '../shared/swing';
import { simulateShot } from '../shared/physics';
import { divotSize } from '../src/game/Divots';

const eyeAt = (bay: number) => { const b = bayPosition(bay); return { ball: { x: b.x, y: 0, z: 0 }, eye: { x: b.x - 0.7, y: 1.5, z: 1.2 } }; };
const toward = (e: { x: number; y: number; z: number }, x: number, y: number, z: number) => { const d = [x - e.x, y - e.y, z - e.z], l = Math.hypot(...d); return { x: d[0] / l, y: d[1] / l, z: d[2] / l }; };

describe('yardages', () => {
  it('a club that carries what the rangefinder says finishes by the flag, uphill or down', () => {
    expect(playsLike(150, 13, true)).toBeGreaterThan(playsLike(150, 0, true) + 5); expect(playsLike(150, -13, true)).toBeLessThan(playsLike(150, 0, true) - 5); expect(playsLike(150, 0)).toBeCloseTo(150, 0); expect(playsLike(147, 13, true)).toBeGreaterThan(150); expect(playsLike(147, 13, true)).toBeLessThan(159);
    const off: number[] = [], open = { ...COURSE, trunksNear: () => [], bushesNear: () => [] } as unknown as typeof COURSE;
    // From wherever a full swing of some club is the right one.
    HOLES.forEach((h, i) => { for (let back = 80; back <= 190 && back < h.length; back += 3) {
      const p = onHole(i, h.length - back, 0), pin = PINS[i], on = surfaceAt(p.x, -p.d); if (on !== 'fairway' && on !== 'tee') continue;
      const flat = Math.hypot(pin.x - p.x, pin.d - p.d), plays = playsLike(flat, land(pin.x, -pin.d) - land(p.x, -p.d), true), club = CLUBS.find((c) => c.kind !== 'putter' && Math.abs(CLUB_DISTANCE[c.id] - plays) < 1.5); if (!club) continue;
      const aim = (Math.atan2(pin.x - p.x, pin.d - p.d) * 180) / Math.PI, r = simulateShot(evaluateSwing({ ...pureSwing(), length: 1, speed: 4.6 }, club.id, 'right', aim).launch, ballAt(COURSE, p.x, -p.d, club.id), aim, open);
      if (r.surface !== 'water' && r.surface !== 'sand') off.push(((r.rest.x - pin.x) * (pin.x - p.x) + (-r.rest.z - pin.d) * (pin.d - p.d)) / flat);
    } });
    off.sort((a, b) => a - b); expect(off.length).toBeGreaterThan(25); expect(Math.abs(off[off.length >> 1])).toBeLessThan(3.5); expect(off.filter((v) => Math.abs(v) < 9).length / off.length).toBeGreaterThan(0.8);
  });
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
