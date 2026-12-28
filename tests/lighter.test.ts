import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { lighten, lighter, lightnessAt, type Lightness } from '../src/game/lighter';

const ball = () => { const g = new THREE.SphereGeometry(0.12, 64, 48), n = g.attributes.position.count; g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => (i < n * 1.5 ? 0.9 : 0.02)), 3)); return g; };
const triangles = (g: THREE.BufferGeometry) => g.index!.count / 3;
describe('lighter shapes for things far away', () => {
  it('have fewer triangles the further off, and use the same points', () => { const g = ball(), made = ([1, 2, 3] as const).map((l) => lighter(g, l)); let last = triangles(g); for (const m of made) { expect(triangles(m)).toBeLessThanOrEqual(last); last = triangles(m); expect(m.attributes.position).toBe(g.attributes.position); } expect(last).toBeLessThan(triangles(g) / 8); expect(lighter(g, 2)).toBe(made[1]); });
  it('keep the outline to within one cube, and colours apart', () => { const g = lighter(ball(), 2), p = g.attributes.position, c = g.attributes.color, box = new THREE.Box3(); for (let i = 0; i < g.index!.count; i += 3) { const v = [0, 1, 2].map((k) => g.index!.getX(i + k)); for (const j of v) box.expandByPoint(new THREE.Vector3().fromBufferAttribute(p, j)); } expect(box.max.y).toBeGreaterThan(0.1); expect(box.min.y).toBeLessThan(-0.1); const used = new Set(Array.from(g.index!.array, (i) => c.getX(i) > 0.5)); expect(used.size).toBe(2); });
  it('go on and off again, and are thrown away together', () => { const g = ball(), m = new THREE.Mesh(g), o = new THREE.Group().add(m); expect(lighten(o, 2)).toBe(true); expect(m.geometry).not.toBe(g); let gone = 0; g.addEventListener('dispose', () => gone++); lighten(o, 0); expect(m.geometry).toBe(g); lighten(o, 3); m.geometry.dispose(); expect(gone).toBeGreaterThan(0); });
  it('wait their turn when there is no time to make them', () => { const g = ball(), o = new THREE.Group().add(new THREE.Mesh(g)); expect(lighten(o, 2, -1)).toBe(false); expect((o.children[0] as THREE.Mesh).geometry).toBe(g); expect(lighten(o, 2)).toBe(true); expect(lighten(o, 2, -1)).toBe(true); });
  it('do not change to and fro at the edge', () => { let was: Lightness = 0, changes = 0; for (let i = 0; i < 100; i++) { const l = lightnessAt(66 + Math.sin(i) * 3, was); if (l !== was) changes++; was = l; } expect(changes).toBeLessThan(3); expect(lightnessAt(500)).toBe(0); expect(lightnessAt(10)).toBe(3); });
});
