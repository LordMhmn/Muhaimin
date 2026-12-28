/**
 * Lighter shapes for golfers, carts and bags seen from further off. A golfer is a hundred thousand triangles, each of them smaller
 * than a pixel from a few steps away, and a phone draws every one of them twice, once for the shadow. The light shape uses the very
 * same points and joins fewer of them: all points in one small cube become the first of them. No picture, weight or colour is copied.
 */
import * as THREE from 'three';

/** Sides of the cubes, in metres, from close by to far away. The first is the shape as it was made. */
const CUBE = [0, 0.006, 0.019, 0.042] as const;
export type Lightness = 0 | 1 | 2 | 3;
const stride = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): number => (a as THREE.BufferAttribute).itemSize, shadeOf = (v: number): number => (v < 0.0625 ? 0 : v < 0.25 ? 1 : v < 0.5625 ? 2 : 3);
const light = new WeakMap<THREE.BufferGeometry, (THREE.BufferGeometry | null)[]>(), full = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

export function lighter(g: THREE.BufferGeometry, level: 1 | 2 | 3): THREE.BufferGeometry {
  let made = light.get(g); if (!made) light.set(g, made = [null, null, null, null]); const had = made[level]; if (had) return had;
  if (Object.values(g.attributes).some((a) => !(a instanceof THREE.BufferAttribute) || a.normalized)) return (made[level] = g);
  const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color, uv = g.attributes.uv, count = g.index?.count ?? p?.count ?? 0; if (!p || count < 900 || g.drawRange.count !== Infinity) return (made[level] = g);
  // A small hash table of its own: a Map takes five times as long, and this runs while people play.
  let size = 1024; while (size < p.count * 1.6) size *= 2; const slots = new Int32Array(size).fill(-1), A = new Int32Array(p.count), B = new Int32Array(p.count), to = new Uint32Array(p.count), k = 1 / CUBE[level], P = p.array, ps = stride(p), N = n?.array, ns = n ? stride(n) : 0, C = c?.array, cs = c ? stride(c) : 0, U = uv?.array, us = uv ? stride(uv) : 0;
  for (let i = 0; i < p.count; i++) {
    const a = (Math.floor(P[i * ps] * k) << 16) ^ (Math.floor(P[i * ps + 1] * k) & 0xffff); let b = (Math.floor(P[i * ps + 2] * k) & 0xffff) << 13;
    // Points on two sides of an edge, or of two colours, stay apart.
    if (N) { const x = N[i * ns], y = N[i * ns + 1], z = N[i * ns + 2], ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z); b |= ax >= ay && ax >= az ? (x > 0 ? 0 : 1) : ay >= az ? (y > 0 ? 2 : 3) : z > 0 ? 4 : 5; }
    if (C) b |= (shadeOf(C[i * cs]) << 7) | (shadeOf(C[i * cs + 1]) << 5) | (shadeOf(C[i * cs + 2]) << 3); if (U) b |= ((Math.floor(U[i * us] * 4) & 3) << 11) | ((Math.floor(U[i * us + 1] * 4) & 3) << 9);
    A[i] = a; B[i] = b; let h = (Math.imul(a, 0x9e3779b1) ^ Math.imul(b, 0x85ebca6b)); h = (h ^ (h >>> 15)) & (size - 1);
    for (;;) { const q = slots[h]; if (q < 0) { slots[h] = i; to[i] = i; break; } if (A[q] === a && B[q] === b) { to[i] = q; break; } h = (h + 1) & (size - 1); }
  }
  const out: number[] = [], groups: { start: number; count: number; materialIndex?: number }[] = [], ix = g.index;
  for (const q of g.groups.length ? g.groups : [{ start: 0, count, materialIndex: 0 }]) { const from = out.length; for (let i = q.start, end = Math.min(count, q.start + q.count); i + 2 < end; i += 3) { const a = to[ix ? ix.getX(i) : i], b = to[ix ? ix.getX(i + 1) : i + 1], d = to[ix ? ix.getX(i + 2) : i + 2]; if (a !== b && b !== d && a !== d) out.push(a, b, d); } groups.push({ start: from, count: out.length - from, materialIndex: q.materialIndex }); }
  if (out.length > count * 0.75) return (made[level] = level > 1 ? lighter(g, (level - 1) as 1) : g);
  const o = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) o.setAttribute(k, a as THREE.BufferAttribute); o.setIndex(p.count > 65535 ? new THREE.Uint32BufferAttribute(out, 1) : new THREE.Uint16BufferAttribute(out, 1));
  o.morphAttributes = g.morphAttributes; o.morphTargetsRelative = g.morphTargetsRelative; if (g.groups.length) o.groups = groups; g.computeBoundingSphere(); o.boundingSphere = g.boundingSphere!.clone(); full.set(o, g);
  // Thrown away together, whichever of them is on show.
  let gone = false; const drop = () => { if (gone) return; gone = true; light.delete(g); o.dispose(); g.dispose(); }; g.addEventListener('dispose', drop); o.addEventListener('dispose', drop); return (made[level] = o);
}
/** Gives everything in `o` its shape for this distance, as far as they are ready or can be made before `until`. True when all is done. */
export function lighten(o: THREE.Object3D, level: Lightness, until = Infinity): boolean {
  let done = true; o.traverse((m) => {
    if (!(m instanceof THREE.Mesh) || m instanceof THREE.InstancedMesh) return; const g = full.get(m.geometry) ?? m.geometry; if (level && !light.get(g)?.[level] && performance.now() > until) { done = false; return; }
    const want = level ? lighter(g, level) : g; if (m.geometry !== want) m.geometry = want;
  }); return done;
}
/** Pixels to the metre at which the next lighter shape will do: what it leaves out is about the size of one. */ const ENOUGH = [1e9, 190, 66, 27];
/** How light something may be, `was` keeping it from changing to and fro on the edge. */
export function lightnessAt(pixels: number, was: Lightness = 0): Lightness { for (const l of [3, 2, 1] as const) if (pixels < ENOUGH[l] * (was >= l ? 1.12 : 1)) return l; return 0; }
