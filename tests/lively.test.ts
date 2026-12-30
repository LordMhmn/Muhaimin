import { heard } from '../src/game/sound/Ambience';
import { describe, expect, it } from 'vitest';
import { COURSE, bunkerSdf, greenSdf, groundHeight, pathSdf, poolAt, surfaceAt } from '../shared/course';
import { PALMERA } from '../shared/palmera';
import { BallSim, type BallEvent, type Ground, type Launch } from '../shared/physics';
import { THICKNESS, type Bush } from '../shared/range';
import { RANGE } from '../shared/venue';
import { make, type SoundName } from '../src/game/sound/synth';
import { loudness } from '../src/game/sound/Audio';
import { posts } from '../src/game/world/Staff';
const { POOLS, TREES, BUSHES } = PALMERA;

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
  const all: SoundName[] = ['driver', 'wood', 'iron', 'wedge', 'putter', 'dull', 'turf', 'whoosh', 'blast', 'thud', 'firm', 'sand', 'trunk', 'leaves', 'bush', 'splash', 'cup', 'clap', 'cheer', 'aww', 'grunt', 'slam', 'rake', 'hornbill', 'gibbon', 'cicada', 'frog', 'shama', 'thrush', 'wren', 'buoy', 'relay', 'creak'];
  it('are all clean: something to hear, no clipping, no click at the end', () => {
    for (const n of all) { const d = make(n, 22050); let peak = 0, sum = 0, sq = 0; for (const x of d) { peak = Math.max(peak, Math.abs(x)); sum += x; sq += x * x; }
      expect(Number.isFinite(sq), n).toBe(true); expect(peak, n).toBeGreaterThan(0.1); expect(peak, n).toBeLessThanOrEqual(1.001); expect(Math.abs(sum / d.length), n).toBeLessThan(0.02); expect(Math.abs(d[d.length - 1]), n).toBeLessThan(0.05); }
  });
  it('give every course voices of its own, by day and by night', () => {
    const here = (place: 0 | 1 | 2, night: boolean, more = {}) => heard({ water: 1e3, sea: 1e3, wind: 2, trees: 0.5, place, ...more }, night).map((v) => v.name);
    for (const night of [false, true]) for (const p of [0, 1, 2] as const) expect(here(p, night).length).toBeGreaterThan(0); const [a, b, c] = ([0, 1, 2] as const).map((p) => here(p, false, { sea: 50, water: 5 })); for (const [x, y] of [[a, b], [b, c], [a, c]]) expect(x.some((n) => y.includes(n))).toBe(false);
    expect(here(1, false)).not.toContain('gull'); expect(here(1, false, { sea: 60 })).toContain('gull'); expect(here(2, true, { water: 20 })).toContain('bullfrog');
  });
  it('keep nature well in the background unless it is turned up', () => { expect(loudness(0.5)).toBeCloseTo(0.0625); expect(loudness(0)).toBe(0); expect(loudness(1)).toBeCloseTo(0.5); });
  // Compared with real recordings: a strike is a bright crack, never a boom.
  it('make club on ball a short bright crack', () => {
    const sr = 48000, level = (d: Float32Array, a: number, b: number) => { let q = 0; for (let i = Math.floor(a * sr); i < b * sr; i++) q += d[i] * d[i]; return 10 * Math.log10(q / ((b - a) * sr) + 1e-12); };
    const tone = (d: Float32Array, hz: number) => { let re = 0, im = 0; for (let i = 0; i < 720; i++) { re += d[i] * Math.cos((2 * Math.PI * hz * i) / sr); im += d[i] * Math.sin((2 * Math.PI * hz * i) / sr); } return Math.hypot(re, im); };
    const band = (d: Float32Array, a: number, b: number) => { let q = 0; for (let hz = a; hz < b; hz += 50) q += tone(d, hz) ** 2; return q; };
    for (const n of ['driver', 'wood', 'iron', 'wedge'] as SoundName[]) for (const take of [0, 1]) { const d = make(n, sr, take); const drop = level(d, 0, 0.01) - level(d, 0.03, 0.06); if (n === 'driver') { expect(drop).toBeGreaterThan(4); expect(drop).toBeLessThan(14); } else expect(drop, n).toBeGreaterThan(n === 'wood' ? 8 : 12); /* a driver's hollow head sings on */ expect(band(d, 3500, 8000), n).toBeGreaterThan(band(d, 50, 300) * 2); }
  });
});
