import { describe, expect, it, vi } from 'vitest';
import { dice } from '../shared/bot';
import { COURSE, HOLES, pinOf, bunkerSdf, greenSdf, onHole, teeSdf, teeSpot } from '../shared/course';
import * as THREE from 'three';
import { Gallery, crew, places } from '../src/game/world/Gallery';

// Only where they walk matters here, not how they look: a body needs a browser to be drawn.
vi.mock('../src/game/Avatar', async () => { const T = await import('three'); return { strideLength: () => 0.8, Avatar: class extends T.Object3D { doing: object | null = null; glance = 0; upward = 0; shuffle = 0; fader = { value: 0, set(v: number) { this.value = v; }, toward(v: number, dt: number, k: number) { this.value += Math.sign(v - this.value) * Math.min(Math.abs(v - this.value), dt / k); } }; hold() {} perform(k: string | null) { this.doing = k ? { act: k } : null; } setGait() {} update() {} dispose() {} } }; });

const seats = crew(15, dice(3)), gap = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
describe('spectators', () => {
  it('keep off every tee and green, clear of the line and of each other, on every hole', () => {
    for (let h = 0; h < 18; h++) for (const along of [0, 0.3, 0.5, 0.7, 0.9, 1]) {
      const p = onHole(h, HOLES[h].length * along, along === 1 ? 3 : 0), lie = along ? { x: p.x, z: -p.d } : teeSpot(h, 0), pin = { x: pinOf(h).x, z: -pinOf(h).d }, far = gap(pin, lie), all = places(COURSE, { hole: h, lie, tee: !along, putting: along === 1 }, seats), l = all.filter((s) => !!s), what = `hole ${h + 1} at ${along}`;
      expect(l.length, what).toBeGreaterThanOrEqual(5);
      l.forEach((s, i) => {
        expect(teeSdf(s.x, -s.z), what).toBeGreaterThan(2.5); expect(greenSdf(s.x, -s.z), what).toBeGreaterThan(3); expect(bunkerSdf(s.x, -s.z), what).toBeGreaterThan(1); expect(gap(s, lie), what).toBeGreaterThan(5); expect(['fairway', 'rough', 'path']).toContain(COURSE.surface(s.x, s.z));
        const on = ((s.x - lie.x) * (pin.x - lie.x) + (s.z - lie.z) * (pin.z - lie.z)) / far, off = Math.abs((s.x - lie.x) * (pin.z - lie.z) - (s.z - lie.z) * (pin.x - lie.x)) / far; expect(on > 0 && on < far && off < 2, `${what} on the line`).toBe(false); for (const o of l.slice(i + 1)) expect(gap(o, s), what).toBeGreaterThan(0.6);
      });
      // Friends stand within a few steps of one another.
      seats.forEach((a, i) => seats.forEach((b, j) => { if (i < j && a.group === b.group && all[i] && all[j]) expect(gap(all[i]!, all[j]!), what).toBeLessThan(5); }));
    }
  });
  it('stay where they are round the green from the approach to the last putt', () => {
    let moved = 0, n = 0; for (let h = 0; h < 18; h++) { const a = onHole(h, HOLES[h].length - 20, 2), b = onHole(h, HOLES[h].length + 2, -2), s = { hole: h, tee: false, putting: true }, x = places(COURSE, { ...s, putting: false, lie: { x: a.x, z: -a.d } }, seats), y = places(COURSE, { ...s, lie: { x: b.x, z: -b.d } }, seats, x); x.forEach((p, i) => { if (p) { n++; if (!y[i] || gap(p, y[i]!) > 0.01) moved++; } }); }
    expect(moved / n).toBeLessThan(0.35);
  });
  it('never set foot on a tee, a green, sand or water while they follow a round, and stand still for the shot', () => {
    const c = new Gallery(COURSE, 10, 7, { applaud: () => undefined, voice: () => undefined } as never), cam = new THREE.PerspectiveCamera(60, 1.6, 0.1, 2000), bad: Record<string, number> = {}; let shown = 0, close = 99, fidget = 0;
    for (let h = 0; h < 18; h++) for (const along of [0, 0.45, 0.93, 1]) {
      const p = onHole(h, HOLES[h].length * along, 2), lie = along ? { x: p.x, z: -p.d } : teeSpot(h, 0); cam.position.set(lie.x, COURSE.height(lie.x, lie.z) + 1.7, lie.z); cam.updateMatrixWorld();
      for (let i = 0; i < 520; i++) {
        const hush = i > 420, was = c.people; c.update(0.05, cam, { hole: h, lie, tee: !along, putting: along === 1, hush, eyes: lie, flying: false }, [lie]);
        c.people.forEach((q, k) => { if (q.hidden) return; shown++; if (i > 420) { const d = gap(q, lie); close = Math.min(close, d); if (i > 460 && gap(q, was[k]) > 0.01) fidget++; } const on = COURSE.surface(q.x, q.z); if (['tee', 'green', 'sand', 'water'].includes(on)) bad[`${on} on ${h + 1} at ${along}`] = (bad[`${on} on ${h + 1} at ${along}`] ?? 0) + 1; });
      }
    }
    expect(shown).toBeGreaterThan(100_000); expect(bad).toEqual({}); expect(close).toBeGreaterThan(3); expect(fidget / shown).toBeLessThan(0.002); c.dispose();
  }, 60_000);
  it('follow the ball through the air and where it stops, and some wave to a player who walks by', () => {
    const c = new Gallery(COURSE, 10, 7, { applaud: () => undefined, voice: () => undefined } as never), cam = new THREE.PerspectiveCamera(60, 1.6, 0.1, 2000), lie = teeSpot(0, 0), pin = { x: pinOf(0).x, z: -pinOf(0).d }, far = gap(lie, pin), base = { hole: 0, lie, tee: true, putting: false }, off = (q: { x: number; z: number; yaw: number }, to: { x: number; z: number }) => { const w = Math.atan2(to.x - q.x, q.z - to.z); return Math.abs(Math.atan2(Math.sin(w - q.yaw), Math.cos(w - q.yaw))); };
    cam.position.set(lie.x, COURSE.height(lie.x, lie.z) + 1.7, lie.z); cam.updateMatrixWorld(); for (let i = 0; i < 600; i++) c.update(0.05, cam, { ...base, hush: i > 500, eyes: lie, me: lie, ball: null, flying: false }, []);
    const there = () => c.people.filter((q) => !q.hidden && q.speed === 0); expect(there().length).toBeGreaterThan(5); for (const q of there()) expect(off(q, lie)).toBeLessThan(0.3);
    for (let i = 0; i <= 120; i++) { const k = i / 120, eyes = { x: lie.x + (pin.x - lie.x) * k * (220 / far), z: lie.z + (pin.z - lie.z) * k * (220 / far) }; c.update(0.05, cam, { ...base, hush: false, eyes, me: lie, ball: COURSE.height(lie.x, lie.z) + 100 * k * (1 - k), flying: true }, []); if (i > 30) for (const q of there()) expect(off(q, eyes), `at ${i}`).toBeLessThan(0.35); }
    // Then past every one of them on foot, twice: some wave, not all, and never the same one again at once.
    const waved = new Set<number>(), n = there().length; for (const turn of [0, 1]) for (const q of there()) for (let i = 0; i < 60; i++) { const me = { x: q.x + 2.5, z: q.z - 3 + i * 0.1 + turn }; c.update(0.07, cam, { ...base, hush: false, eyes: me, me, ball: null, flying: false }, []); c.people.forEach((f, k) => { if (f.act === 'wave') waved.add(k); }); }
    expect(waved.size).toBeGreaterThanOrEqual(2); expect(waved.size).toBeLessThan(n); c.dispose();
  });
});
