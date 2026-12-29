import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

/** Pressed bodywork. Smooth where it should be round and sharp where a real panel has a fold. */
export type Station = [z: number, half: [x: number, y: number][]];
const bend = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

/**
 * A skin drawn over cross-sections from front to back. Each section is its right-hand half, from the lower edge round to the
 * middle of the top; the left is its mirror. Folds sharper than `crease` radians stay crisp. Both ends are closed.
 */
export function panel(stations: Station[], { along = 3, around = 3, crease = 0.5 } = {}): THREE.BufferGeometry {
  const line = (l: [number, number][]): [number, number][] => { const o: [number, number][] = [], p = (i: number) => l[Math.max(0, Math.min(l.length - 1, i))]; for (let i = 0; i < l.length - 1; i++) for (let k = 0; k < around; k++) { const t = k / around; o.push([0, 1].map((q) => bend(p(i - 1)[q], p(i)[q], p(i + 1)[q], p(i + 2)[q], t)) as [number, number]); } o.push(l[l.length - 1]); return o; };
  const rings: { z: number; l: [number, number][] }[] = [], at = (i: number) => stations[Math.max(0, Math.min(stations.length - 1, i))];
  for (let i = 0; i < stations.length - 1; i++) for (let k = 0; k < along; k++) { const t = k / along, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; rings.push({ z: b[0] + (c[0] - b[0]) * t, l: line(b[1].map((_, j) => [0, 1].map((q) => bend(a[1][j][q], b[1][j][q], c[1][j][q], d[1][j][q], t)) as [number, number])) }); }
  const end = at(stations.length - 1); rings.push({ z: end[0], l: line(end[1]) });
  const pos: number[] = [], idx: number[] = [], n = rings[0].l.length * 2;
  const put = (r: { z: number; l: [number, number][] }) => { for (const [x, y] of r.l) pos.push(x, y, r.z); for (let i = r.l.length - 1; i >= 0; i--) pos.push(-r.l[i][0], r.l[i][1], r.z); };
  rings.forEach(put);
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + ((j + 1) % n), c = a + n, d = b + n; idx.push(a, b, c, b, d, c); }
  for (const i of [0, rings.length - 1]) { const c = pos.length / 3, l = rings[i].l; pos.push(0, (Math.min(...l.map((p) => p[1])) + Math.max(...l.map((p) => p[1]))) / 2, rings[i].z); for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + ((j + 1) % n); if (i) idx.push(c, a, b); else idx.push(c, b, a); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return toCreasedNormals(slim(g), crease);
}
/** Leaves out triangles with no area, which would have no normal. */
function slim(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = g.attributes.position, i = g.index!.array, out: number[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let k = 0; k < i.length; k += 3) { a.fromBufferAttribute(p, i[k]); b.fromBufferAttribute(p, i[k + 1]).sub(a); c.fromBufferAttribute(p, i[k + 2]).sub(a); if (b.cross(c).lengthSq() > 1e-14) out.push(i[k], i[k + 1], i[k + 2]); }
  g.setIndex(out); return g;
}
/** A roof post or a frame rail: a flattened section, deeper than it is wide, following points from the bottom up. */
export function strut(pts: [x: number, y: number, z: number][], hx: number, hz: number, steps = 6): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.4), n = pts.length > 2 ? steps : 1, S = 10, pos: number[] = [], idx: number[] = [], v = new THREE.Vector3();
  for (let i = 0; i <= n; i++) { curve.getPoint(i / n, v); for (let j = 0; j < S; j++) { const a = (j / S) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); pos.push(v.x + Math.sign(c) * Math.abs(c) ** 0.6 * hx, v.y, v.z + Math.sign(s) * Math.abs(s) ** 0.6 * hz); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < S; j++) { const a = i * S + j, b = i * S + ((j + 1) % S); idx.push(a, a + S, b, b, a + S, b + S); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** A shape cut from thick foam or moulded plastic: outline in x and y, `deep` thick in z, with a soft edge. */
export function pad(outline: [number, number][], deep: number, soft: number, smooth = 3): THREE.BufferGeometry {
  const s = new THREE.Shape(), n = outline.length, mid = (i: number): [number, number] => { const a = outline[i % n], b = outline[(i + 1) % n]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
  s.moveTo(...mid(n - 1)); outline.forEach((p, i) => s.quadraticCurveTo(...p, ...mid(i)));
  return toCreasedNormals(new THREE.ExtrudeGeometry(s, { depth: deep - soft * 2, bevelEnabled: true, bevelThickness: soft, bevelSize: soft, bevelOffset: -soft, bevelSegments: smooth, curveSegments: 4 }).translate(0, 0, -(deep / 2 - soft)), 0.9);
}
