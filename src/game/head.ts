/** Heads: a face with an expression, hair, glasses and a hat, built so that any of them goes with any other. Front is +X. */
import * as THREE from 'three';
import { smoothstep } from '../../shared/math';
import type { Outfit } from '../../shared/protocol';
import { face, skin3 } from './face';
import { hairOn } from './hair';
import { hatOn, type StaffHat } from './hats';
import { Sculpt, rgb } from './body';

type P3 = [number, number, number];
const line = (pts: P3[], r: number, n = 14) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n, r, 6);

// ---------------------------------------------------------------- glasses
/** Wrap-around lenses with arms back to the ears. */
function wrap(far: number): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], n = 28;
  for (let i = 0; i <= n; i++) {
    const a = (i / n - 0.5) * 2 * far, k = Math.abs(a), rx = 0.0985, rz = 0.0815;
    const top = 0.02 - 0.004 * k, low = k < 1.05 ? -0.019 + 0.011 * Math.exp(-((k / 0.13) ** 2)) + 0.012 * smoothstep(0.75, 1.05, k) : 0.006; // bridge, lens, then a thin arm
    pos.push(Math.cos(a) * rx, top, Math.sin(a) * rz, Math.cos(a) * rx * 1.012, low, Math.sin(a) * rz * 1.0);
    if (i < n) { const v = i * 2; idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3, v, v + 1, v + 2, v + 1, v + 3, v + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const f = g.toNonIndexed(); f.computeVertexNormals(); return f;
}
function glassesOn(s: Sculpt, kind: Outfit['glasses'], n: number, frame: P3, /** Hair hangs over the ears, and over the arms. */ under: boolean): void {
  if (kind === 'none') return; if (kind === 'wrap') { s.add(wrap(under ? 1.12 : 1.62), (_x, y) => (y > 0.012 ? frame : [frame[0] * 0.3 + 0.012, frame[1] * 0.3 + 0.014, frame[2] * 0.3 + 0.02]), [0, 0.002, 0], [0, 0, 0], [1, 1.12, n > 0.97 ? 1 : 0.96]); return; }
  const thick = kind === 'square', c = frame, r = thick ? 0.0029 : 0.0016, z0 = 0.0325 * n, h = kind === 'square' ? 0.0165 : kind === 'round' ? 0.0185 : 0.018, w = kind === 'round' ? 0.0168 : 0.0205;
  const out = (y: number, z: number): P3 => [skin3(0.004, z * 0.92, n) + 0.0125 - Math.max(0, Math.abs(z) - 0.03) * 0.15, y, z];
  for (const k of [-1, 1]) {
    const rim = Array.from({ length: 22 }, (_, i): P3 => { const a = (i / 22) * Math.PI * 2, e = kind === 'square' ? 4 : 2, co = Math.cos(a), si = Math.sin(a), u = Math.sign(co) * Math.abs(co) ** (2 / e) * w, v = Math.sign(si) * Math.abs(si) ** (2 / e) * h; return out(0.002 + v * (kind === 'aviator' && v < 0 ? 1.28 : 1), k * z0 + u * (kind === 'aviator' ? 1 + v * 6 : 1)); });
    s.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim.map((p) => new THREE.Vector3(...p)), true), 44, r, 6, true), c);
    if (kind === 'aviator') { const pos: number[] = [], m = out(0, k * z0); rim.forEach((p, i) => { const q = rim[(i + 1) % rim.length]; pos.push(...m, ...p, ...q, ...m, ...q, ...p); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); s.add(g, [0.035, 0.045, 0.035]); }
    const hinge = out(0.009, k * (z0 + w)); s.add(line(under ? [hinge, [0.052, 0.01, k * 0.0755 * n], [0.03, 0.009, k * 0.0785 * n], [0.01, 0.008, k * 0.079 * n]] : [hinge, [0.045, 0.01, k * 0.0805 * n], [-0.004, 0.008, k * 0.083 * n], [-0.02, -0.006, k * 0.082 * n]], r, 14), c);
  }
  s.add(line([out(0.007, -z0 + w), [skin3(0.004, 0, n) + 0.0165, 0.0095, 0], out(0.007, z0 - w)], r, 8), c);
}

export function buildHead(o: Outfit, staff?: StaffHat, left = false, /** For those seen from close by. */ fine = !staff): Sculpt {
  const n = o.figure === 'female' ? 0.94 : 1, skin = rgb(o.skin), hair = rgb(o.hair), hat = staff ?? o.hat, look = staff ? { ...o, hat: 'cap' as const, hairstyle: staff === 'field' && o.hairstyle !== 'short' ? 'braid' as const : o.hairstyle } : o, s = face(o, n, skin, hair, fine);
  hairOn(s, look, hair, n, fine); glassesOn(s, o.glasses, n, rgb(o.frame), ['bob', 'long'].includes(o.hairstyle)); hatOn(s, hat, o.cap, left, fine, staff ? undefined : o.capTrim); return s;
}
