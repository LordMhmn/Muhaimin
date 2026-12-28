/** Geometry and posing helpers shared by the first-person arms and the full avatars. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type RGB = [number, number, number];
export const rgb = (hex: string): RGB => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
export const shade = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];

/** Smooth organic shape through elliptical rings: [y, radiusX, radiusZ, offsetX, offsetZ]. */
export type Ring = [number, number, number, number?, number?];
export function loft(rings: Ring[], sides = 16): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  const row = (r: Ring) => {
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      pos.push((r[3] ?? 0) + Math.cos(a) * r[1], r[0], (r[4] ?? 0) + Math.sin(a) * r[2]);
    }
  };
  rings.forEach(row);
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < sides; j++) {
    const k = (j + 1) % sides, a = i * sides + j, b = i * sides + k, c = a + sides, d = b + sides;
    if (rings[i + 1][0] > rings[i][0]) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
  }
  const cap = (ri: number, flip: boolean) => {
    const c = pos.length / 3, r = rings[ri];
    pos.push(r[3] ?? 0, r[0], r[4] ?? 0);
    row(r); // its own edge, so the flat end does not shade the sides
    for (let j = 0; j < sides; j++) {
      const a = c + 1 + j, b = c + 1 + ((j + 1) % sides);
      if (flip) idx.push(c, a, b); else idx.push(c, b, a);
    }
  };
  const up = rings[rings.length - 1][0] > rings[0][0];
  cap(0, up); cap(rings.length - 1, !up);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Loft through a few rings with eased curves between them, for cloth and skin without visible bands. */
export const smooth = (rings: Ring[], sides = 20, steps = 4): THREE.BufferGeometry => loft(eased(rings, steps), sides);
export function eased(rings: Ring[], steps = 4): Ring[] {
  const out: Ring[] = [], at = (i: number, k: number) => rings[Math.min(rings.length - 1, Math.max(0, i))][k] ?? 0;
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < steps; j++) {
    const t = j / steps, r = [0, 1, 2, 3, 4].map((k) => {
      const p0 = at(i - 1, k), p1 = at(i, k), p2 = at(i + 1, k), p3 = at(i + 2, k);
      if (k === 0) return p1 + (p2 - p1) * t;
      return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
    });
    out.push([r[0], Math.max(0.0005, r[1]), Math.max(0.0005, r[2]), r[3], r[4]]);
  }
  out.push(rings[rings.length - 1]);
  return out;
}

export class Sculpt {
  private parts: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, c: RGB | ((x: number, y: number, z: number) => RGB) | null, p: [number, number, number] = [0, 0, 0], r: [number, number, number] = [0, 0, 0], s: [number, number, number] = [1, 1, 1]): this {
    const n = g.index ? g.toNonIndexed() : g;
    n.deleteAttribute('uv');
    const a = c ? new Float32Array(n.attributes.position.count * 3) : n.attributes.color.array as Float32Array; // null: it brings its own colours
    const at = n.attributes.position.array; for (let i = 0; c && i < a.length; i += 3) { const k = typeof c === 'function' ? c(at[i], at[i + 1], at[i + 2]) : c; a[i] = k[0]; a[i + 1] = k[1]; a[i + 2] = k[2]; }
    n.setAttribute('color', new THREE.BufferAttribute(a, 3));
    n.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s)));
    this.parts.push(n);
    return this;
  }
  /** Stretch everything so far. */
  stretch(x: number, y: number, z: number): this { for (const p of this.parts) p.scale(x, y, z); return this; }
  geometry() { return mergeGeometries(this.parts)!; }
}

export const clothMaterial = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, envMapIntensity: 0.7 });

const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4();

/** Orient so local +Y follows `up` and local +X leans toward `front`. */
export function orient(o: THREE.Object3D, up: THREE.Vector3, front: THREE.Vector3): void {
  Y.copy(up).normalize();
  Z.crossVectors(front, Y);
  if (Z.lengthSq() < 1e-6) Z.set(0, 0, 1);
  Z.normalize();
  X.crossVectors(Y, Z);
  o.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z));
}

const seg = new THREE.Vector3();
/** Lay a bone (built hanging down local -Y) from a toward b. */
export function bone(o: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, front: THREE.Vector3): void {
  o.position.copy(a);
  orient(o, seg.subVectors(a, b), front);
}

const d = new THREE.Vector3(), pole = new THREE.Vector3();
/** Two-bone IK: returns the middle joint. The end is pulled in if out of reach. */
export function solveJoint(a: THREE.Vector3, end: THREE.Vector3, l1: number, l2: number, hint: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
  d.subVectors(end, a);
  const reach = l1 + l2 - 0.002;
  let len = d.length();
  if (len > reach) { d.multiplyScalar(reach / len); end.copy(a).add(d); len = reach; }
  d.divideScalar(len || 1);
  const c = Math.min(1, Math.max(-1, (l1 * l1 + len * len - l2 * l2) / (2 * l1 * len)));
  pole.copy(hint).addScaledVector(d, -hint.dot(d)).normalize();
  return out.copy(a).addScaledVector(d, l1 * c).addScaledVector(pole, l1 * Math.sqrt(1 - c * c));
}
