import { describe, expect, it } from 'vitest';
import { analyseSwipe, evaluateSwing, sanitiseSwing, throughBall, type Sample } from '../shared/swing';

/** Pull back `back` px then swipe `fwd` px, in screen space for the given hand. */
function swipe({ hand = 'right', back = 150, fwd = 400, backMs = 500, fwdMs = 180, rise = 0, bow = 0 } = {}): Sample[] {
  const s = hand === 'right' ? 1 : -1, out: Sample[] = [];
  for (let i = 0; i <= 20; i++) out.push({ x: 600 + (s * back * i) / 20, y: 500, t: (backMs * i) / 20 });
  for (let i = 1; i <= 20; i++) { const k = i / 20; out.push({ x: 600 + s * (back - fwd * k), y: 500 - rise * k - bow * Math.sin(Math.PI * k), t: backMs + fwdMs * k }); }
  return out;
}

describe('gesture reading', () => {
  it('measures a clean right-handed swing', () => {
    const g = analyseSwipe(swipe(), 'right', 400)!;
    expect(g.length).toBeCloseTo(1, 1); expect(g.path).toBeCloseTo(0, 5); expect(g.back).toBeCloseTo(0.375, 2);
    expect(g.rhythm).toBeGreaterThan(2); expect(g.speed).toBeGreaterThan(4.5);
  });
  it('gives a left-hander the same result for the mirrored swipe', () =>
    expect(analyseSwipe(swipe({ hand: 'left', rise: 40 }), 'left', 400)).toEqual(analyseSwipe(swipe({ rise: 40 }), 'right', 400)));
  it('ignores a pull-back with no swing', () => expect(analyseSwipe(swipe({ fwd: 0 }).slice(0, 21), 'right', 400)).toBeNull());
  it('ignores a tap', () => expect(analyseSwipe([{ x: 5, y: 5, t: 0 }, { x: 6, y: 5, t: 60 }], 'right', 400)).toBeNull());
  it('works without a pull-back', () => expect(analyseSwipe(swipe({ back: 0, backMs: 1 }), 'right', 400)!.length).toBeCloseTo(1, 1));
  it('a right-hander swiping only the wrong way does not hit', () => expect(analyseSwipe(swipe({ hand: 'left', back: 0, backMs: 1 }), 'right', 400)).toBeNull());
  it('reads rising and falling lines', () => {
    expect(analyseSwipe(swipe({ rise: 60 }), 'right', 400)!.path).toBeGreaterThan(6);
    expect(analyseSwipe(swipe({ rise: -60 }), 'right', 400)!.path).toBeLessThan(-6);
  });
  it('reads bend separately from line', () => {
    const g = analyseSwipe(swipe({ bow: 45 }), 'right', 400)!;
    expect(Math.abs(g.path)).toBeLessThan(3); expect(g.bend).toBeLessThan(-15);
  });
  it('a pause at the top does not count as a slow swing', () => {
    const p = swipe(), late = p.map((s, i) => (i > 20 ? { ...s, t: s.t + 900 } : s));
    late.splice(21, 0, { ...p[20], t: p[20].t + 899 });
    expect(analyseSwipe(late, 'right', 400)!.speed).toBeCloseTo(analyseSwipe(p, 'right', 400)!.speed, 0);
  });
  it('is the same swing on a phone and a monitor when scaled', () => {
    const big = analyseSwipe(swipe(), 'right', 400)!, small = analyseSwipe(swipe({ back: 75, fwd: 200 }), 'right', 200)!;
    expect(small.length).toBeCloseTo(big.length, 5); expect(small.speed).toBeCloseTo(big.speed, 5);
  });
  it('contact is the exact moment the pointer passes back through the ball', () => {
    const p = swipe({ back: 200, fwd: 400, fwdMs: 400 }); let hit = null, n = 1;
    while (!hit && n < p.length) hit = throughBall(p.slice(0, ++n), 'right');
    expect(hit!.x).toBe(600); expect(hit!.t).toBeCloseTo(700, 0); expect(n).toBeLessThan(p.length);
  });
  it('percentage follows the size of the pull-back, even after easing forward and settling', () => {
    const stroke = (back: number) => { const p = swipe({ back, fwd: back, fwdMs: 200 }); return evaluateSwing(analyseSwipe(p, 'right', 200)!, '7I', 'right', 0).power; };
    expect(stroke(200)).toBeCloseTo(1, 1); expect(stroke(150)).toBeCloseTo(0.75, 1); expect(stroke(100)).toBeCloseTo(0.5, 1);
    const eased: Sample[] = [{ x: 600, y: 500, t: 0 }, { x: 700, y: 500, t: 200 }, { x: 840, y: 500, t: 500 }, { x: 780, y: 500, t: 700 }, { x: 750, y: 500, t: 800 }, { x: 749, y: 500, t: 1200 }];
    for (let i = 1; i <= 10; i++) eased.push({ x: 749 - i * 14.9, y: 500, t: 1200 + i * 18 });
    expect(analyseSwipe(eased, 'right', 200)!.length).toBeCloseTo(0.75, 1);
  });
  it('waiting perfectly still at the top, when no pointer events arrive, costs nothing', () => {
    const stroke = (back: number, pause: number) => {
      const s: Sample[] = [{ x: 600, y: 500, t: 0 }];
      for (let i = 1; i <= 30; i++) s.push({ x: 600 + (back * i) / 30, y: 500, t: i * 20 });
      for (let i = 1; i <= 13; i++) s.push({ x: 600 + back - (back * i) / 13, y: 500, t: 600 + pause + i * 16 });
      const g = evaluateSwing(analyseSwipe(s, 'right', 200)!, '7I', 'right', 0); return [Math.round(g.power * 100), g.tempo];
    };
    for (const back of [200, 150, 100]) for (const pause of [50, 120, 200, 300, 500, 800, 1500, 4000]) expect(stroke(back, pause)).toEqual([back / 2, 'Smooth']);
  });
  it('a slanted backswing for a draw or fade is full at the same pull as a level one', () => {
    for (const deg of [-35, -14, -6.5, 0, 6.5, 14, 35]) { const a = (deg * Math.PI) / 180, s: Sample[] = [];
      for (let i = 0; i <= 25; i++) s.push({ x: 600 + 8 * i * Math.cos(a), y: 500 + 8 * i * Math.sin(a), t: i * 20 }); for (let i = 1; i <= 13; i++) s.push({ x: 600 + 200 * (1 - i / 13) * Math.cos(a), y: 500 + 200 * (1 - i / 13) * Math.sin(a), t: 500 + i * 16 });
      const g = analyseSwipe(s, 'right', 200)!; expect(g.length).toBeCloseTo(1, 2); expect(g.path).toBeCloseTo(deg, 0); }
  });
  it('creeping back to the ball is a change of mind, not a shot', () => expect(analyseSwipe(swipe({ back: 200, fwd: 200, fwdMs: 6000 }), 'right', 200)).toBeNull());
  it('rejects forged input', () => {
    for (const bad of [null, 5, {}, { length: 1 }, { length: NaN, speed: 1, path: 0, bend: 0, back: 0, rhythm: 0 }, { length: 1, speed: -4, path: 0, bend: 0, back: 0, rhythm: 0 }]) expect(sanitiseSwing(bad)).toBeNull();
    expect(sanitiseSwing({ length: 1e9, speed: 1e9, path: 9e9, bend: 0, back: 0, rhythm: 0 })).toMatchObject({ length: 4, speed: 80, path: 90 });
  });
});
