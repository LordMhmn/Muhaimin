import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { TEE_PAINT, teeMarker } from '../src/game/world/TeeMarkers';

describe('tee markers', () => {
  for (const site of [0, 1, 2] as const) it(`course ${site}: a sound shape, small, no ball, painted for its tee`, () => {
    for (let seed = 0; seed < 12; seed++) {
      const g = teeMarker(site, TEE_PAINT.red, seed), p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color, a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), m = new THREE.Vector3(); let wrong = 0, red = 0;
      for (const at of [p, n, c]) for (const v of at.array) expect(Number.isFinite(v)).toBe(true);
      for (let i = 0; i < p.count; i += 3) {
        a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); d.fromBufferAttribute(p, i + 2).sub(a); b.cross(d); const area = b.length() / 2; if (area < 1e-9) continue;
        m.fromBufferAttribute(n, i).add(d.fromBufferAttribute(n, i + 1)).add(d.fromBufferAttribute(n, i + 2)); if (b.dot(m) <= 0) wrong++;
        // The sides look outward.
        m.normalize(); if (Math.hypot(m.x, m.z) > 0.6 && m.x * a.x + m.z * a.z < -0.005) wrong++; if (c.getX(i) > 0.2 && c.getY(i) < 0.06) red += area;
      }
      expect(wrong).toBe(0); expect(red).toBeGreaterThan(0.004); expect(p.count / 3).toBeLessThan(1000);
      g.computeBoundingBox(); const s = g.boundingBox!.getSize(d), top = g.boundingBox!.max.y; expect(g.boundingBox!.min.y).toBeLessThan(-0.008); expect(top).toBeGreaterThan(0.065); expect(top).toBeLessThan(0.17); expect(Math.max(s.x, s.z)).toBeLessThan(0.28);
      // Never as round as a ball: longer one way than another, above the ground.
      const w = [s.x, top, s.z].sort((x, y) => x - y); expect(w[2] / w[0]).toBeGreaterThan(1.1);
    }
  });
});
