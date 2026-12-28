/** Heads: a face with an expression, hair, glasses and a hat, built so that any of them goes with any other. Front is +X. */
import * as THREE from 'three';
import { clamp, smoothstep } from '../../shared/math';
import type { Outfit } from '../../shared/protocol';
import type { MakerId } from '../../shared/stuff';
import { garment } from '../../shared/wardrobe';
import { face, skin3 } from './face';
import { hairOn } from './hair';
import { embroidery, threadOf } from './print';
import { Sculpt, loft, rgb, shade, smooth, type RGB, type Ring } from './body';

const WHITE: RGB = [0.82, 0.82, 0.8];
type P3 = [number, number, number];
/** Worn by the course staff only. */
export type StaffHat = 'field' | 'garden' | 'club';
const line = (pts: P3[], r: number, n = 14) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n, r, 6);
/** A sheet of hair or cloth round part of the head, both faces drawn. Rows are [y, radius x, radius z, offset x]; angles run from the front. */
function drape(rows: Ring[], from: number, to: number, fold = 0, n = 34, rib = 0): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  for (const [y, rx, rz, ox] of rows) for (let i = 0; i <= n; i++) { const a = from + ((to - from) * i) / n, w = 1 + rib * (i % 4 < 2 ? 1 : -1) + fold * Math.sin(i * 2.1) * smoothstep(rows[0][0], rows[rows.length - 1][0], y); pos.push((ox ?? 0) + Math.cos(a) * rx * w, y, Math.sin(a) * rz * w); }
  for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < n; i++) { const a = r * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; idx.push(a, b, c, b, d, c, a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const f = g.toNonIndexed(); f.computeVertexNormals(); return f;
}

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

// ---------------------------------------------------------------- hats
/** Curved cap peak or visor brim. */
export function peak(length: number, half: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), pos: number[] = [], idx: number[] = [], n = 16;
  for (const y of [0.0025, -0.0035]) for (let i = 0; i <= n; i++) {
    const a = (i / n - 0.5) * 2.5, out = length * Math.pow(Math.max(0, 1 - Math.abs(a / 1.25) ** 3), 0.6), arch = -0.022 * (1 - Math.cos(a));
    pos.push(Math.cos(a) * 0.036 - 0.002, y + arch * 0.7, Math.sin(a) * half);
    pos.push(Math.cos(a) * (0.036 + out), y - out * 0.3 + arch * (0.7 + out / length), Math.sin(a) * (half + 0.002));
  }
  const row = (n + 1) * 2;
  for (let i = 0; i < n; i++) {
    const a = i * 2;
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    idx.push(row + a, row + a + 1, row + a + 2, row + a + 1, row + a + 3, row + a + 2);
    idx.push(a + 1, a + 3, row + a + 1, a + 3, row + a + 3, row + a + 1);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
/** The palm on the front of the club's own hats. */
function badge(s: Sculpt, x: number, y: number, c: RGB): void { for (const k of [-1, 1]) s.add(new THREE.BoxGeometry(0.003, 0.017, 0.0038), c, [x, y, k * 0.005], [k * -0.55, 0, 0]); }
/** The white front of a trucker cap; with a pale cap it is a dark one. */
const pale = (c: RGB): RGB => (c[0] + c[1] + c[2] > 1.9 ? [0.05, 0.07, 0.14] : WHITE);
/** A round crown from the band up to the top, as rings. */
const crown = (rx: number, rz: number, ox: number, from: number, to: number, n = 12): Ring[] => Array.from({ length: n + 1 }, (_, i): Ring => { const a = (i / n) * Math.PI * 0.5, k = Math.max(0.004, Math.cos(a)) ** 0.87; return [from + (to - from) * Math.sin(a) ** 0.87, rx * k, rz * k, ox]; });
/** A maker's mark sewn on the front, following the curve of the hat. */
function sewn(s: Sculpt, maker: MakerId, dye: string, y: number, size: number, front: (y: number, z: number) => number, left: boolean, mark?: string): void {
  const flat = embroidery(maker); if (!flat) return; const g = flat.clone(), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getX(i) * size * (left ? 1 : -1), h = y + p.getY(i) * size; p.setXYZ(i, front(h, z) + 0.0013, h, z); }
  // Both sides are drawn, for the strokes of the drawing run either way.
  g.computeVertexNormals(); const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (n.getX(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); for (let i = 0; i < p.count; i += 3) { const ax = p.getY(i + 1) - p.getY(i), az = p.getZ(i + 1) - p.getZ(i), bx = p.getY(i + 2) - p.getY(i), bz = p.getZ(i + 2) - p.getZ(i); if (ax * bz - az * bx < 0) for (const a of [p, n]) { const q = [a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1)] as const; a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2)); a.setXYZ(i + 2, ...q); } } s.add(g, rgb(mark ?? threadOf(dye, maker)));
}
function hatOn(s: Sculpt, style: Outfit['hat'] | StaffHat, c: RGB, big: boolean, dye: string, left: boolean, second?: string): void {
  const t = second ? rgb(second) : null, { cut: hat, maker } = garment(style, 'hat'), /* A mark in the second colour, unless it sits on it. */ thread = hat === 'beanie' ? undefined : second;
  const g = big ? 1.06 : 1; // room for a head of hair
  if (hat === 'flat') s
    .add(smooth([[0.034, 0.101, 0.085, -0.002], [0.05, 0.118, 0.1, 0.001], [0.078, 0.127, 0.108, 0.006], [0.108, 0.118, 0.1, 0.012], [0.133, 0.088, 0.075, 0.014], [0.146, 0.03, 0.026, 0.012]], 30), c, [0, 0, 0], [0, 0, -0.13])
    .add(loft([[0.028, 0.1025, 0.0865, -0.002], [0.05, 0.106, 0.089, -0.001]], 28), t ?? shade(c, 0.66), [0, 0, 0], [0, 0, -0.1]).add(peak(0.05, 0.08), t ?? shade(c, 0.8), [0.062, 0.05, 0], [0, 0, -0.1]);
  else if (hat === 'visor') { s.add(loft([[0.026, 0.108, 0.09, -0.004], [0.07, 0.109, 0.0915, -0.005]], 30), c).add(peak(0.085, 0.087), t ?? c, [0.064, 0.038, 0]); if (maker) sewn(s, maker, dye, 0.0545, 0.0265, (_y, z) => 0.1088 * Math.sqrt(1 - (z / 0.091) ** 2) - 0.0044, left, thread); else badge(s, 0.1045, 0.052, t ?? [0.09, 0.09, 0.1]); }
  else if (hat === 'cap' || hat === 'club' || hat === 'rope' || hat === 'trucker') {
    // A rope hat stands up higher in front; a trucker has mesh behind.
    const mesh = hat === 'trucker', top = crown((hat === 'cap' || hat === 'club' ? 0.108 : 0.1095) * g, 0.0915 * g, -0.005, hat === 'cap' || hat === 'club' ? 0.05 : 0.066, hat === 'cap' || hat === 'club' ? 0.152 : 0.158); s.add(loft([[0.028, 0.1055 * g, 0.0893 * g, -0.005], ...top], mesh ? 72 : 36), mesh ? (x) => (x > -0.004 ? pale(c) : c) : c).add(peak(0.082, 0.085), hat === 'club' ? [0.02, 0.13, 0.08] : t ?? shade(c, 0.86), [0.066, 0.04, 0]).add(new THREE.SphereGeometry(0.007, 10, 8), t ?? shade(c, 0.8), [-0.007, 0.152, 0], [0, 0, 0], [1, 0.6, 1]).add(loft([[0.026, 0.1066 * g, 0.0904 * g, -0.005], [0.037, 0.1078 * g, 0.0914 * g, -0.005]], 36), shade(c, 0.75));
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.52; s.add(line(top.slice(0, 12).map(([y, x, z]): P3 => [Math.cos(a) * (x + 0.0003) - 0.005, y, Math.sin(a) * (z + 0.0003)]), 0.0009, 22), shade(c, 0.7)); }
    if (hat === 'rope') s.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 25 }, (_, i) => { const a = (i / 24 - 0.5) * 2.7; return new THREE.Vector3(Math.cos(a) * 0.1078 * g - 0.005, 0.0405 - Math.cos(a) * 0.002, Math.sin(a) * 0.0911 * g); })), 48, 0.0023, 7), (_x, y) => (Math.sin(y * 9000) > 0 ? t ?? WHITE : t ? shade(t, 0.7) : [0.6, 0.6, 0.57]));
    if (maker) sewn(s, maker, mesh ? '#f4f1e8' : dye, 0.082, 0.046, (y, z) => { let i = 0; while (i < top.length - 2 && top[i + 1][0] < y) i++; const [y0, x0, z0] = y < top[0][0] ? [0.028, 0.1055 * g, 0.0893 * g] : top[i], [y1, x1, z1] = y < top[0][0] ? top[0] : top[i + 1], k = clamp((y - y0) / (y1 - y0), 0, 1), rx = x0 + (x1 - x0) * k, rz = z0 + (z1 - z0) * k; return rx * Math.sqrt(Math.max(0, 1 - (z / rz) ** 2)) - 0.005; }, left, thread);
    else badge(s, 0.106 * g, 0.076, t ? t : hat === 'club' ? [0.6, 0.42, 0.12] : mesh ? (pale(c) === WHITE ? c : WHITE) : c[0] + c[1] + c[2] > 1.2 ? [0.08, 0.08, 0.09] : WHITE);
  } else if (hat === 'bucket') s.add(smooth([[0.034, 0.108 * g, 0.092 * g, -0.004], [0.08, 0.104 * g, 0.088 * g, -0.004], [0.134, 0.093, 0.079, -0.004], [0.147, 0.076, 0.065, -0.004], [0.1495, 0.01, 0.01, -0.004]], 30), c).add(drape([[0.044, 0.109 * g, 0.093 * g, -0.003], [0.03, 0.13, 0.112, 0], [0.006, 0.152, 0.13, 0.002]], 0, Math.PI * 2, 0, 44), t ?? shade(c, 0.9)).add(new THREE.TorusGeometry(1, 0.012, 5, 40), shade(t ?? c, 0.7), [0.002, 0.006, 0], [Math.PI / 2, 0, 0], [0.152, 0.13, 0.12]);
  else if (hat === 'beanie') { s.add(loft([[0.022, 0.107, 0.091, -0.007], ...crown(0.1125 * g, 0.0955 * g, -0.008, 0.05, 0.163)], 36), c).add(drape([[0.02, 0.107, 0.091, -0.006], [0.021, 0.1155, 0.0985, -0.006], [0.03, 0.1175, 0.1005, -0.006], [0.056, 0.1175, 0.1005, -0.006], [0.064, 0.1155, 0.0985, -0.006], [0.066, 0.108, 0.092, -0.006]], 0, Math.PI * 2, 0, 144, 0.0045), t ?? shade(c, 0.86)); }
  if (maker && hat === 'bucket') sewn(s, maker, dye, 0.084, 0.04, (y, z) => (0.108 - (y - 0.034) * 0.0873) * g * Math.sqrt(1 - (z / (0.0905 * g)) ** 2) - 0.0036, left, thread); if (maker && hat === 'beanie') sewn(s, maker, dye, 0.0435, 0.03, (_y, z) => 0.1225 * Math.sqrt(1 - (z / 0.1035) ** 2) - 0.006, left, thread);
  if (hat === 'straw' || hat === 'garden' || hat === 'field') {
    // One shape of wide brim: woven for players and gardeners, canvas with a neck cloth for the greenkeepers.
    const wide = hat === 'garden' ? 0.232 : hat === 'field' ? 0.186 : 0.196, k = wide / 0.196;
    s.add(smooth([[0.03, 0.109 * g, 0.093 * g, -0.004], [0.08, 0.105 * g, 0.089 * g, -0.004], [0.128, 0.098, 0.083, -0.004], [0.1485, 0.079, 0.067, -0.004], [0.153, 0.05, 0.042, -0.004], [0.1545, 0.004, 0.004, -0.004]], 30), c).add(loft([[0.033, 0.1115 * g, 0.0955 * g, -0.004], [0.062, 0.1095 * g, 0.0935 * g, -0.004]], 30), t && hat === 'straw' ? t : hat === 'straw' ? [0.03, 0.03, 0.045] : [0.015, 0.11, 0.065]);
    s.add(drape([[0.035, 0.108 * g, 0.092 * g, -0.004], [0.032, 0.15 * k, 0.13 * k, 0], [0.022, 0.182 * k, 0.158 * k, 0.002], [0.017, wide, wide * 0.87, 0.003]], 0, Math.PI * 2, 0, 48), shade(c, 0.94)).add(new THREE.TorusGeometry(1, 0.011, 5, 48), shade(c, 0.72), [0.003, 0.017, 0], [Math.PI / 2, 0, 0], [wide, wide * 0.87, 0.2]);
    if (hat !== 'field') for (const [r, y] of [[0.135, 0.0345], [0.158, 0.0305]] as const) s.add(new THREE.TorusGeometry(1, 0.009, 4, 44), shade(c, 0.8), [0, y, 0], [Math.PI / 2, 0, 0], [r * k, r * k * 0.87, 0.18]);
    else s.add(drape([[0.03, 0.118, 0.1, -0.006], [-0.05, 0.122, 0.108, -0.016], [-0.135, 0.128, 0.116, -0.03]], 1.7, Math.PI * 2 - 1.7, 0.03, 30), shade(c, 0.88));
    if (hat !== 'straw') badge(s, 0.113 * g, 0.048, [0.7, 0.5, 0.16]);
  }
}

export function buildHead(o: Outfit, staff?: StaffHat, left = false, /** For those seen from close by. */ fine = !staff): Sculpt {
  const n = o.figure === 'female' ? 0.94 : 1, skin = rgb(o.skin), hair = rgb(o.hair), hat = staff ?? o.hat, look = staff ? { ...o, hat: 'cap' as const, hairstyle: staff === 'field' && o.hairstyle !== 'short' ? 'braid' as const : o.hairstyle } : o, s = face(o, n, skin, hair, fine);
  hairOn(s, look, hair, n, fine); glassesOn(s, o.glasses, n, rgb(o.frame), ['bob', 'long'].includes(o.hairstyle)); hatOn(s, hat, rgb(o.cap), !['bald', 'buzz', 'short'].includes(o.hairstyle), o.cap, left, staff ? undefined : o.capTrim); return s;
}
