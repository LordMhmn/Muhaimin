import { describe, expect, it } from 'vitest';
import { cartFits, drive, parkNear, type CartPose } from '../shared/cart';
import { courseOf, lineOfPlay, teeSpot } from '../shared/course';
import { BallSim } from '../shared/physics';
import { standing, walk } from '../shared/walk';
import { border } from '../src/game/world/Borders';

const DEG = Math.PI / 180;
describe.each([0, 1, 2] as const)('the grounds of course %i', (s) => {
  const c = courseOf(s);
  it('has every hole sign standing level beside its tee', () => { c.SIGNS.forEach((p, i) => { const a = p.yaw * DEG, y = [-0.75, 0, 0.75].map((k) => c.groundHeight(p.x + Math.cos(a) * k, p.z + Math.sin(a) * k)); expect(Math.max(...y) - Math.min(...y), `sign ${i + 1}`).toBeLessThan(0.25); expect(c.teeSdf(p.x, -p.z), `sign ${i + 1}`).toBeGreaterThan(0.4); expect(c.pathSdf(p.x, -p.z), `sign ${i + 1}`).toBeGreaterThan(0.5); }); });
  it('has nothing of the ground between a tee and where it is played to', () => { for (let i = 0; i < 18; i++) {
    const t = teeSpot(s * 18 + i, 2), a = lineOfPlay(s * 18 + i, t.x, t.z) * DEG, far = Math.min(200, Math.hypot(c.PINS[i].x - t.x, c.PINS[i].d + t.z)), eye = c.groundHeight(t.x, t.z) + 1.65, end = c.groundHeight(t.x + Math.sin(a) * far, t.z - Math.cos(a) * far) + 1;
    for (let k = 12; k < far - 8; k += 4) expect(c.groundHeight(t.x + Math.sin(a) * k, t.z - Math.cos(a) * k), `hole ${i + 1} at ${k}`).toBeLessThan(eye + ((end - eye) * k) / far + 0.35);
  } });
  it('keeps cart paths out of the way in front of the tees', () => { for (let i = 0; i < 18; i++) { const t = teeSpot(s * 18 + i, 2), a = lineOfPlay(s * 18 + i, t.x, t.z) * DEG; for (let k = 4; k < 38; k += 2) expect(c.pathSdf(t.x + Math.sin(a) * k, -(t.z - Math.cos(a) * k)), `hole ${i + 1} at ${k}`).toBeGreaterThan(0); } });
  it('stands a cart close by on the fairway, and never in the view', () => { let n = 0, sum = 0; for (let i = 0; i < 18; i++) { const h = c.HOLES[i]; if (h.par < 4) continue; for (const at of [0.45, 0.6]) { const p = c.onHole(i, h.length * at, 0), z = -p.d, a = lineOfPlay(s * 18 + i, p.x, z) * DEG, cart = parkNear(c.COURSE, { x: p.x, z }, a, []); expect(cart).not.toBeNull(); const x = cart!.x - p.x, w = cart!.z - z, ahead = x * Math.sin(a) - w * Math.cos(a); sum += Math.hypot(x, w); n++; if (ahead > 1) expect(Math.abs(x * Math.cos(a) + w * Math.sin(a)) / ahead, `hole ${i + 1}`).toBeGreaterThan(0.6); } } expect(sum / n).toBeLessThan(6); });
  it('has something growing or built all along its edge, outside of where anyone can go', () => { const b = border(c, 3, 1.6); expect(b.length).toBeGreaterThan(1200); for (const p of b) expect(c.edgeOf(p.x, -p.z)).toBeGreaterThan(0.5); });
});
describe('bushes', () => {
  const c = courseOf(0), V = c.COURSE, b = c.BUSHES.find((k) => k.kind === 0 && k.s > 1 && c.edgeOf(k.x, -k.z) < -6 && !V.trunksNear(k.x, k.z).length && cartFits(V, k.x, k.z, 0) && cartFits(V, k.x, k.z + 5, 0) && Math.abs(V.height(k.x, k.z + 4) - k.y) < 0.6)!;
  it('hold back a walker and a cart, without stopping either', () => {
    const w = standing(b.x, b.z), open = standing(b.x, b.z); for (let i = 0; i < 12; i++) walk(V, w, { x: 0, z: -1, run: true, jump: false }, 1 / 60); for (let i = 0; i < 12; i++) walk({ ...V, bush: () => false }, open, { x: 0, z: -1, run: true, jump: false }, 1 / 60); expect(b.z - w.z).toBeLessThan((b.z - open.z) * 0.85); expect(b.z - w.z).toBeGreaterThan(0.05);
    const go = (v: typeof V) => { const p: CartPose = { x: b.x, z: b.z + 5, yaw: 0, v: 5, steer: 0 }; for (let i = 0; i < 90; i++) drive(v, p, { go: 1, turn: 0, brake: false }, 1 / 60); return b.z + 5 - p.z; }; expect(go(V)).toBeLessThan(go({ ...V, bush: () => false }) - 0.15); expect(go(V)).toBeGreaterThan(5);
  });
  it('take speed off a ball going in, and let one out that was lying there', () => {
    const run = (x: number, z: number, y: number, ground: typeof V) => { const s = new BallSim({ speed: 34, launchDeg: 14, azimuthDeg: 0, backspin: 5000, sidespin: 0 }, { x, y, z }, ground); for (let i = 0; i < 4000 && !s.done; i++) s.step(); return s.distance; }, bare = { ...V, bushesNear: undefined };
    expect(run(b.x, b.z + 2.2, V.height(b.x, b.z + 2.2) + 0.02, V)).toBeLessThan(run(b.x, b.z + 2.2, V.height(b.x, b.z + 2.2) + 0.02, bare) * 0.7); const out = run(b.x, b.z, V.height(b.x, b.z) + 0.02, { ...V, bushesNear: () => [b], trunksNear: () => [] }); expect(out).toBeGreaterThan(8);
  });
});
