import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { courseOf } from '../shared/course';

vi.mock('../src/game/Avatar', () => ({ strideLength: (v: number) => 0.7 + v * 0.4, Avatar: class extends THREE.Object3D { glance = 0; shuffle = 0; hold() { /* nothing in hand */ } doing: unknown = null; perform(act: string) { this.doing = { act }; } update() { /* no body here */ } setGait() { /* nor legs */ } } }));
describe('greenkeepers and a ball beside them', () => {
  it('walk clear of it, wait, and come back to work', async () => {
    const { Staff } = await import('../src/game/world/Staff');
    const quiet = new Proxy({}, { get: () => () => undefined }), staff = new Staff(courseOf(0).COURSE, false, quiet as never), cam = new THREE.PerspectiveCamera(); const p = staff.people[2], ball = { x: p.x + 5, z: p.z, yaw: 0 };
    cam.position.set(p.x + 8, 40, p.z + 8); cam.lookAt(p.x, 38, p.z); cam.updateMatrixWorld(); const me = { x: p.x + 30, z: p.z };
    for (let i = 0; i < 1200; i++) staff.update(1 / 60, cam, me, [], [ball]); const out = staff.people[2]; expect(Math.hypot(out.x - ball.x, out.z - ball.z)).toBeGreaterThan(9.5); expect(out.off).toBe('waiting');
    for (let i = 0; i < 1800; i++) staff.update(1 / 60, cam, me, [], []); const back = staff.people[2]; expect(Math.hypot(back.x - p.x, back.z - p.z)).toBeLessThan(6); expect(back.off).toBeNull();
  });
});
