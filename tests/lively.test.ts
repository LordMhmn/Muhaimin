import { describe, expect, it } from 'vitest';
import { BUSHES, COURSE, POOLS, TREES, bunkerSdf, greenSdf, groundHeight, pathSdf, poolAt, surfaceAt } from '../shared/course';
import { BallSim, type BallEvent, type Ground, type Launch } from '../shared/physics';
import { THICKNESS, type Bush } from '../shared/range';
import { RANGE } from '../shared/venue';
import { make, type SoundName } from '../src/game/sound/synth';
import { posts } from '../src/game/world/Staff';

const flat = (bushes: Bush[]): Ground => ({ height: () => 0, normal: () => ({ x: 0, y: 1, z: 0 }), surface: () => 'fairway', waterLevel: () => -100, trunks: [], trunksNear: () => [], bushesNear: () => bushes });
const bush = (kind: Bush['kind'], z = -8): Bush => ({ x: 0, z, y: 0, s: 1.3, h: 1.6, kind, turn: 0, tint: 0.5 });
const play = (launch: Partial<Launch>, bushes: Bush[]) => {
  const events: BallEvent[] = [], sim = new BallSim({ speed: 28, launchDeg: 3, azimuthDeg: 0, backspin: 1500, sidespin: 0, ...launch }, { x: 0, y: 0.05, z: 0 }, flat(bushes)); sim.onEvent = (e) => events.push(e);
  for (let i = 0; i < 120 * 60 && !sim.done; i++) sim.step(); return { at: { ...sim.pos }, events, done: sim.done };
};
describe('balls through bushes', () => {
  const clear = play({}, []);
  it('takes speed off a ball that goes in, more in a thick one, and rustles', () => {
    const leafy = play({}, [bush(0)]), grass = play({}, [bush(5)]);
    expect(leafy.done && grass.done && clear.done).toBe(true); expect(leafy.events.some((e) => e.type === 'bush')).toBe(true);
    expect(-leafy.at.z).toBeLessThan(-clear.at.z * 0.75); expect(-grass.at.z).toBeGreaterThan(-leafy.at.z); expect(-grass.at.z).toBeLessThan(-clear.at.z);
  });
  it('leaves a ball alone that flies over or past', () => { expect(play({ launchDeg: 45 }, [bush(0)]).at).toEqual(play({ launchDeg: 45 }, []).at); expect(play({}, [{ ...bush(0), x: 6 }]).at).toEqual(clear.at); });
  it('plays the same for everybody', () => expect(play({}, [bush(0), bush(2, -14)])).toEqual(play({}, [bush(0), bush(2, -14)])));
});
describe('planting', () => {
  it('keeps bushes off greens, sand, paths and water', () => {
    expect(BUSHES.length).toBeGreaterThan(500); expect(POOLS.length).toBeGreaterThan(0);
    const bad = BUSHES.filter((b) => { const d = -b.z; return greenSdf(b.x, d) < b.s * 0.5 || bunkerSdf(b.x, d) < 0 || pathSdf(b.x, d) < 0 || (poolAt(b.x, d)?.sdf ?? 1) < 0 || !(b.kind in THICKNESS); }); expect(bad.slice(0, 3)).toEqual([]);
  });
  it('stands every plant on the ground, and no tree on a fairway or green', () => {
    expect(BUSHES.filter((b) => Math.abs(b.y - groundHeight(b.x, b.z)) > 0.6).length).toBe(0);
    expect(TREES.filter((t) => ['green', 'tee', 'fringe'].includes(surfaceAt(t.x, t.z))).length).toBe(0);
  });
});
describe('people at work', () => {
  it('stand on dry land clear of trees, bushes and buildings', () => {
    for (const v of [COURSE, RANGE]) for (const p of posts(v)) for (const q of p.to ? [p, p.to] : [p]) {
      const what = `${v.id} ${p.job} ${q.x.toFixed(0)},${q.z.toFixed(0)}`; expect(Number.isFinite(p.yaw), what).toBe(true); expect(v.wade?.(q.x, q.z) ?? false, what).toBe(false);
      expect(v.trunksNear(q.x, q.z).some((t) => Math.hypot(t.x - q.x, t.z - q.z) < 0.5), what).toBe(false); if (p.job !== 'trim') expect(v.bush?.(q.x, q.z) ?? false, what).toBe(false);
    }
  });
});
describe('sounds', () => {
  const all: SoundName[] = ['driver', 'wood', 'iron', 'wedge', 'putter', 'dull', 'turf', 'whoosh', 'thud', 'firm', 'sand', 'trunk', 'leaves', 'bush', 'splash', 'cup', 'clap', 'cheer', 'aww', 'grunt', 'slam', 'rake', 'hornbill', 'gibbon', 'cicada', 'frog'];
  it('are all clean: something to hear, no clipping, no click at the end', () => {
    for (const n of all) { const d = make(n, 22050); let peak = 0, sum = 0, sq = 0; for (const x of d) { peak = Math.max(peak, Math.abs(x)); sum += x; sq += x * x; }
      expect(Number.isFinite(sq), n).toBe(true); expect(peak, n).toBeGreaterThan(0.1); expect(peak, n).toBeLessThanOrEqual(1.001); expect(Math.abs(sum / d.length), n).toBeLessThan(0.02); expect(Math.abs(d[d.length - 1]), n).toBeLessThan(0.05); }
  });
});
