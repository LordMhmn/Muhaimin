import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildHead } from '../src/game/head';
import { dressed, garment, starter, HAIRSTYLES, GLASSES } from '../shared/wardrobe';

const HATS = ['flat', 'visor', 'cap', 'rope', 'trucker', 'bucket', 'beanie', 'straw'];
/** Hair is dyed pure green and the hat pure red here, so the parts of a finished head can be told apart. */
function parts(figure: 'male' | 'female', hairstyle: string, hat: string, fine: boolean, glasses = 'none') {
  const o = { ...dressed({ ...starter(figure), hairstyle: hairstyle as never, glasses: glasses as never }), hat: hat as never, hair: '#00ff00', cap: '#ff0000', skin: '#0000ff', frame: '#ff00ff' }, g = buildHead(o, undefined, false, fine).geometry(), p = g.attributes.position, c = g.attributes.color, hair: THREE.Vector3[] = [], cloth: number[] = [], frame: THREE.Vector3[] = [], locks: number[] = [];
  expect((p.array as Float32Array).every(Number.isFinite)).toBe(true);
  for (let i = 0; i < p.count; i += 3) { const [r, gr, b] = [c.getX(i), c.getY(i), c.getZ(i)]; for (let k = 0; k < 3; k++) { const q = [p.getX(i + k), p.getY(i + k), p.getZ(i + k)]; if (gr > 0.02 && r < 0.001 && b < 0.001) { hair.push(new THREE.Vector3(...q)); locks.push(...q); } else if ((r > 0.02 && gr < 0.001 && b < 0.001) || /* white panels and their seams */ (r > 0.02 && gr > 0.02 && q[1] > 0.024)) cloth.push(...q); else if (r > 0.5 && b > 0.5 && gr < 0.001) frame.push(new THREE.Vector3(...q)); } }
  return { hair, cloth, frame, locks };
}
/** How far a ray goes before it meets one of the triangles for the last time; 0 if it never does. */
function last(from: THREE.Vector3, dir: THREE.Vector3, tri: number[]): number {
  let far = 0; const ray = new THREE.Ray(from, dir), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), hit = new THREE.Vector3();
  for (let i = 0; i < tri.length; i += 9) { a.fromArray(tri, i); b.fromArray(tri, i + 3); c.fromArray(tri, i + 6); if (ray.intersectTriangle(a, b, c, false, hit)) far = Math.max(far, hit.distanceTo(from)); } return far;
}
describe('hair and what is worn on it', () => {
  for (const hat of HATS) it(`no hair comes through a ${hat}`, () => {
    for (const figure of ['male', 'female'] as const) for (const [style] of HAIRSTYLES) {
      const { hair, cloth } = parts(figure, style, hat, false), cut = garment(hat, 'hat').cut; expect(cloth.length).toBeGreaterThan(300); if (style === 'bald') { expect(hair.every((v) => v.x > 0.06), 'only brows').toBe(true); continue; }
      const seen = new Set<string>(); let out = 0;
      for (const v of hair) {
        const key = v.toArray().map((x) => Math.round(x * 220)).join(); if (seen.has(key)) continue; seen.add(key); const band = cut === 'flat' ? 0.034 - v.x * 0.12 : 0.036, in_ = cut === 'visor' ? v.y > 0.036 && v.y < 0.058 : v.y > band + 0.006; if (!in_) continue;
        const from = new THREE.Vector3(-0.005, cut === 'visor' ? v.y : 0.03, 0), dir = v.clone().sub(from), d = dir.length(); if (last(from, dir.normalize(), cloth) < d) out++;
      }
      expect(out, `${figure} ${style}`).toBe(0);
    }
  }, 60_000);
  it('the arms of glasses never lie outside hair that hangs over the ears', () => {
    for (const figure of ['male', 'female'] as const) for (const style of ['bob', 'long']) for (const [glasses] of GLASSES) { if (glasses === 'none') continue;
      const { frame, locks } = parts(figure, style, 'none', true, glasses); for (const v of frame.filter((q) => q.x < 0.03)) { const dir = new THREE.Vector3(0, 0, Math.sign(v.z)), d = last(new THREE.Vector3(v.x, v.y, 0), dir, locks); expect(d, `${figure} ${style} ${glasses} at ${v.x.toFixed(3)}`).toBeGreaterThan(Math.abs(v.z)); } }
  }, 30000);
});
