import { expect, it } from 'vitest';
import * as THREE from 'three';
import { cups } from '../src/game/world/CourseScene';
import { HOLE_RADIUS } from '../shared/physics';

it('the hole is seen from inside only: every wall faces the middle, the floor faces up, and nothing stands proud of the turf', () => {
  const m = cups({ PINS: [{ x: 3, d: 7 }], groundHeight: (x: number) => x * 0.03 } as never), g = m.geometry, p = g.attributes.position, ix = g.index!, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); let walls = 0;
  expect((m.material as THREE.Material).side).toBe(THREE.FrontSide);
  for (let i = 0; i < ix.count; i += 3) {
    a.fromBufferAttribute(p, ix.getX(i)); b.fromBufferAttribute(p, ix.getX(i + 1)); c.fromBufferAttribute(p, ix.getX(i + 2)); const at = a.clone().add(b).add(c).divideScalar(3), n = b.sub(a).cross(c.sub(a)).normalize();
    if (Math.abs(n.y) > 0.9) expect(n.y).toBeGreaterThan(0); else { walls++; expect(n.x * (3 - at.x) + n.z * (-7 - at.z)).toBeGreaterThan(0); }
  }
  expect(walls).toBeGreaterThan(200);
  for (let i = 0; i < p.count; i++) { expect(p.getY(i) - p.getX(i) * 0.03).toBeLessThan(0.0035); expect(Math.hypot(p.getX(i) - 3, p.getZ(i) + 7)).toBeLessThan(HOLE_RADIUS + 1e-4); }
});
