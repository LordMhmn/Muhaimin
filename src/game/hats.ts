/**
 * Everything worn on the head. Each hat is a few smooth shells cut to the skull that `hair.ts` flattens the hair to, so it sits close,
 * nothing stands off and no hair comes through. Seams and stitching are shades of the cloth, not parts stuck on. Front is +X.
 */
import * as THREE from 'three';
import { clamp, smoothstep } from '../../shared/math';
import type { Outfit } from '../../shared/protocol';
import type { MakerId } from '../../shared/stuff';
import { garment } from '../../shared/wardrobe';
import { Sculpt, rgb, shade, type RGB } from './body';
import { embroidery, threadOf } from './print';

type P3 = [number, number, number];
/** Worn by the course staff only. */
export type StaffHat = 'field' | 'garden' | 'club';
const TAU = Math.PI * 2, WHITE: RGB = [0.82, 0.82, 0.8];
/** The middle of every hat. */ const OX = -0.003;
/** How wide the skull still is at a height, 1 at the brow. */
const skullAt = (y: number): number => Math.max(0, 1 - clamp((y - 0.02) / 0.112, 0, 1) ** 2.6) ** (1 / 2.6);

/** A sheet through rows of points, smooth all over, each point with its own colour. `ring` closes it round the head. */
function sheet(rows: number, cols: number, at: (i: number, j: number) => P3, dye: (i: number, j: number) => RGB, ring = true, flip = false): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], idx: number[] = [], n = ring ? cols : cols + 1;
  for (let i = 0; i < rows; i++) for (let j = 0; j < n; j++) { pos.push(...at(i, j)); col.push(...dye(i, j)); }
  for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols; j++) { const a = i * n + j, b = i * n + ((j + 1) % n), c = a + n, d = b + n; if (flip) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** A shape turned round the head: rows of [height, half length, half width, how light, bend at the sides]. */
type Turn = [y: number, rx: number, rz: number, light?: number, lift?: number];
/** Eases a rough profile into a smooth one. */
function eased(rows: Turn[], steps: number): Turn[] {
  const out: Turn[] = [], v = (i: number, k: number) => rows[clamp(i, 0, rows.length - 1)][k] ?? (k === 3 ? 1 : 0);
  for (let i = 0; i < rows.length - 1; i++) for (let s = 0; s < steps; s++) { const t = s / steps; out.push([0, 1, 2, 3, 4].map((k) => { const a = v(i - 1, k), b = v(i, k), c = v(i + 1, k), d = v(i + 2, k); return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3); }) as Turn); }
  out.push(rows[rows.length - 1]); return out;
}
const turned = (rows: Turn[], cols: number, dye: (i: number, j: number, light: number) => RGB): THREE.BufferGeometry => sheet(rows.length, cols, (i, j) => { const a = (j / cols) * TAU, r = rows[i]; return [OX + Math.cos(a) * Math.max(0.0002, r[1]), r[0] + (r[4] ?? 0) * Math.sin(a) ** 2, Math.sin(a) * Math.max(0.0002, r[2])]; }, (i, j) => dye(i, j, rows[i][3] ?? 1));

interface Crown { rx: number; rz: number; from: number; top: number; /** How square the front stands, and how round the back is: small is square. */ front: number; back: number; /** Angles of the seams. */ seams: number[]; rows: number }
/** Columns gathered at the seams, so that a seam is a fine line: [angle, how far from the seam]. */
function columns(seams: number[], each: number): [number, number][] {
  const out: [number, number][] = []; seams.forEach((a, i) => { const b = seams[i + 1] ?? seams[0] + TAU, gap = b - a, near = [0, 0.014, 0.034, 0.052, 0.07]; for (const e of near) out.push([a + e, e]); const n = Math.max(2, Math.round(each * gap)); for (let k = 1; k < n; k++) { const e = 0.07 + ((gap - 0.14) * k) / n; out.push([a + e, 1]); } for (const e of near.slice(1).reverse()) out.push([b - e, e]); }); return out;
}
/** The top of a cap: panels sewn together, a little full between the seams, its edge turned under. */
function capTop(k: Crown, dye: (a: number, i: number, j: number) => RGB, fine: boolean): THREE.BufferGeometry {
  const at = columns(k.seams, fine ? 9 : 4), rows = fine ? k.rows : 10, lip: [number, number, number][] = [[0.0045, 0.965, 0.55], [0, 0.985, 0.7], [-0.0012, 0.996, 0.85], [0.0006, 1.0, 1], [0.0085, 1.002, 1], [0.0094, 1.002, 0.8], [0.0103, 1.002, 1]], L = lip.length;
  return sheet(L + rows, at.length, (i, j) => {
    const [a, e] = at[j], ca = Math.cos(a), sa = Math.sin(a); if (i < L) return [OX + ca * k.rx * lip[i][1], k.from + lip[i][0], sa * k.rz * lip[i][1]];
    const t = ((i - L + 1) / rows) ** 1.3, q = t * (Math.PI / 2), pow = k.front + (k.back - k.front) * (0.5 - ca * 0.5) ** 0.8, w = Math.max(0, Math.cos(q)) ** pow, h = Math.sin(q) ** pow, full = (e < 0.07 ? (e / 0.07) ** 0.5 : 1) * 0.0011 * Math.sin(q * 2) - 0.0002, y0 = k.from + 0.0103;
    return [OX + ca * (k.rx * 1.002 * w + full) - 0.005 * h * (1 - w), y0 + (k.top - y0) * h, sa * (k.rz * 1.002 * w + full)];
  }, (i, j) => { const [a, e] = at[j], c = dye(a, i - L, j), s = i < L ? lip[i][2] : 1; return shade(c, i < 3 ? s : s * (e === 0 ? 0.58 : e === 0.034 ? 0.86 : 1)); });
}
interface Peak { /** Half length and half width of the hat it is sewn to. */ rx: number; rz: number; y: number; /** How far it reaches out. */ long: number; /** Radians to each side. */ wide: number; /** How much it falls towards the front, and bends down at the sides. */ tilt: number; bend: number }
/** A stiffened peak: one curved piece with a rounded edge, rows of stitching and a darker underside. */
function peakOf(k: Peak, c: RGB, fine: boolean, under = shade(c, 0.62)): THREE.BufferGeometry {
  const cols = fine ? 56 : 24, V = fine ? 22 : 7, T = 0.0017, end = Math.cos(k.wide) * k.rx, W = Math.sin(k.wide) * k.rz, reach = k.rx + k.long - end;
  const mid = (u: number, v: number): P3 => {
    const a = u * k.wide, b = (u * Math.PI) / 2, x0 = Math.cos(a) * k.rx * 0.985, z0 = Math.sin(a) * k.rz * 0.985, x1 = end + reach * Math.max(0, Math.cos(b)) ** 0.78, z1 = W * Math.sign(b) * Math.abs(Math.sin(b)) ** 0.92 * 0.985, x = x0 + (x1 - x0) * v, z = z0 + (z1 - z0) * v, d = Math.hypot(x - x0, z - z0); return [OX + x, k.y - d * (k.tilt + k.bend * (z / W) ** 2) - d * d * 0.8, z];
  };
  // Over the top, round the edge and back underneath.
  const path: [number, number, number][] = []; for (let i = 0; i <= V; i++) path.push([i / V, T, 0]); path.push([1, T * 0.72, 0.0012], [1, 0, 0.0017], [1, -T * 0.72, 0.0012]); for (let i = V; i >= 0; i -= fine ? 3 : 2) path.push([i / V, -T, -1]);
  return sheet(path.length, cols, (i, j) => { const u = (j / cols) * 2 - 1, [v, h, o] = path[i], p = mid(u, v), b = (u * Math.PI) / 2, s = Math.max(0, o); return [p[0] + Math.cos(b) * s, p[1] + h, p[2] + Math.sin(b) * s]; }, (i) => (path[i][2] < 0 ? under : fine && i > 3 && i < V - 1 && i % 3 === 1 ? shade(c, 0.86) : c), false);
}
/** A cord laid round the front, twisted from two strands. */
function cord(rx: number, rz: number, y: number, r: number, wide: number, a: RGB, b: RGB, fine: boolean): THREE.BufferGeometry {
  const n = fine ? 150 : 40, m = 8; return sheet(n + 1, m, (i, j) => { const t = (i / n) * 2 - 1, q = t * wide, f = (j / m) * TAU, k = r * Math.sqrt(Math.max(0.02, 1 - Math.max(0, (Math.abs(t) - 0.985) / 0.015) ** 2)), o = Math.cos(f) * k + r * 0.6; return [OX + Math.cos(q) * (rx + o), y + Math.sin(f) * k, Math.sin(q) * (rz + o)]; }, (i, j) => (((j / m + (i / n) * wide * 9) % 1) < 0.5 ? a : b), true, true);
}
/** Embroiders a mark on the front of whatever has been made, following its curve. */
function sewn(s: Sculpt, on: THREE.BufferGeometry, mark: MakerId | 'palm', thread: RGB, y: number, size: number, left: boolean): void {
  const flat = embroidery(mark); if (!flat) return; const p = on.attributes.position, ix = on.index!, tri: number[] = [];
  for (let i = 0; i < ix.count; i += 3) { const t = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; if (t.some((v) => p.getX(v) > 0.04 && Math.abs(p.getZ(v)) < size && Math.abs(p.getY(v) - y) < size)) tri.push(...t); }
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), hit = new THREE.Vector3(), ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(1, 0, 0)), front = (h: number, z: number): number => { let far = -1; ray.origin.set(0, h, z); for (let i = 0; i < tri.length; i += 3) { A.fromBufferAttribute(p, tri[i]); B.fromBufferAttribute(p, tri[i + 1]); C.fromBufferAttribute(p, tri[i + 2]); if (ray.intersectTriangle(A, B, C, false, hit)) far = Math.max(far, hit.x); } return far; };
  const g = flat.clone(), q = g.attributes.position; let last = 0.1; for (let i = 0; i < q.count; i++) { const z = q.getX(i) * size * (left ? 1 : -1), h = y + q.getY(i) * size, x = front(h, z); if (x > 0) last = x; q.setXYZ(i, last + 0.0009, h, z); }
  for (let i = 0; i < q.count; i += 3) { const ay = q.getY(i + 1) - q.getY(i), az = q.getZ(i + 1) - q.getZ(i), by = q.getY(i + 2) - q.getY(i), bz = q.getZ(i + 2) - q.getZ(i); if (ay * bz - az * by < 0) { const v = [q.getX(i + 1), q.getY(i + 1), q.getZ(i + 1)] as const; q.setXYZ(i + 1, q.getX(i + 2), q.getY(i + 2), q.getZ(i + 2)); q.setXYZ(i + 2, ...v); } }
  g.computeVertexNormals(); s.add(g, thread);
}

const SIX = [-Math.PI / 6, Math.PI / 6, Math.PI / 2, (5 * Math.PI) / 6, (7 * Math.PI) / 6, (3 * Math.PI) / 2], FIVE = [-1.12, 1.12, 2.13, Math.PI, TAU - 2.13];
/** Cuffs, ribbons and the like need a paler or a darker cloth than their own. */
const pale = (c: RGB): boolean => c[0] + c[1] + c[2] > 1.2;

export function hatOn(s: Sculpt, style: Outfit['hat'] | StaffHat, dye: string, left: boolean, fine: boolean, second?: string): void {
  const { cut: hat, maker } = garment(style, 'hat'), c = rgb(dye), t = second ? rgb(second) : null, cols = fine ? 72 : 32; if (hat === 'none') return;
  const mark = (on: THREE.BufferGeometry, y: number, size: number, ground = dye) => sewn(s, on, maker ?? 'palm', second ? rgb(second) : maker ? rgb(threadOf(ground, maker)) : hat === 'club' || hat === 'garden' ? [0.62, 0.44, 0.13] : pale(rgb(ground)) ? [0.025, 0.09, 0.06] : WHITE, y, maker ? size : size * 0.82, left);
  if (hat === 'cap' || hat === 'club' || hat === 'rope' || hat === 'trucker') {
    const mesh = hat === 'trucker', tall = hat === 'rope' || mesh, k: Crown = { rx: 0.1025, rz: 0.0868, from: 0.0285, top: tall ? 0.1535 : 0.1485, front: tall ? 0.7 : 0.8, back: 0.86, seams: tall ? FIVE : SIX, rows: mesh ? 30 : 18 }, face: RGB = mesh ? (c[0] + c[1] + c[2] > 1.9 ? [0.05, 0.07, 0.14] : WHITE) : c, brim = hat === 'club' ? ([0.02, 0.13, 0.08] as RGB) : t ?? c;
    const top = capTop(k, (a, i, j) => { const back = Math.cos(a) < Math.cos(1.12) - 1e-6; return !mesh ? c : !back ? face : fine && i > 1 && i % 2 && j % 2 ? shade(c, 0.5) : c; }, fine); s.add(top, null);
    s.add(peakOf({ rx: k.rx, rz: k.rz, y: 0.0365, long: 0.066, wide: 1.16, tilt: 0.16, bend: 0.38 }, brim, fine), null).add(new THREE.SphereGeometry(0.0062, 14, 8), t ?? shade(c, 0.88), [OX - 0.005, k.top - 0.0004, 0], [0, 0, 0], [1, 0.42, 1]);
    if (hat === 'rope') { s.add(cord(k.rx, k.rz, 0.0405, 0.00195, 1.24, t ?? WHITE, t ? shade(t, 0.72) : [0.56, 0.56, 0.53], fine), null); for (const e of [-1, 1]) s.add(new THREE.SphereGeometry(0.0034, 12, 8), t ?? WHITE, [OX + Math.cos(1.25) * (k.rx + 0.0014), 0.0405, e * Math.sin(1.25) * (k.rz + 0.0014)], [0, 0, 0], [0.8, 1, 0.8]); }
    mark(top, tall ? 0.088 : 0.082, tall ? 0.047 : 0.042, mesh && face === WHITE ? '#f4f1e8' : mesh ? '#3f4a66' : dye);
  } else if (hat === 'visor') {
    // A band that leans in with the head: higher in front, narrow behind.
    const C = fine ? 96 : 40, wrap: [number, number, number][] = [[0.04, -0.0034, 0.6], [0, -0.0026, 0.7], [-0.025, -0.0008, 0.9], [0.03, 0, 1], [0.15, 0, 1], [0.18, 0, 0.82], [0.21, 0, 1], [0.42, 0, 1], [0.62, 0, 1], [0.8, 0, 0.82], [0.84, 0, 1], [0.97, 0, 1], [1.02, -0.0008, 0.9], [1, -0.0026, 0.7], [0.95, -0.0034, 0.6]];
    const band = sheet(wrap.length, C, (i, j) => { const a = (j / C) * TAU, f = (0.5 + 0.5 * Math.cos(a)) ** 0.8, lo = 0.034 - 0.0045 * f, hi = 0.0595 + 0.0105 * f, y = lo + (hi - lo) * wrap[i][0], k = skullAt(y), o = 0.0062 + wrap[i][1]; return [OX + Math.cos(a) * (0.0955 * k + o), y, Math.sin(a) * (0.0775 * k + o)]; }, (i) => shade(c, wrap[i][2])); s.add(band, null);
    s.add(peakOf({ rx: 0.1005, rz: 0.0828, y: 0.0378, long: 0.069, wide: 1.2, tilt: 0.16, bend: 0.38 }, t ?? c, fine), null); mark(band, 0.0555, 0.0225);
  } else if (hat === 'bucket') {
    const top = turned(eased([[0.1465, 0, 0, 1], [0.1455, 0.045, 0.0383, 1], [0.1418, 0.0725, 0.0614, 1], [0.1335, 0.0868, 0.0735, 1], [0.12, 0.0928, 0.0786, 0.92], [0.09, 0.0985, 0.0834, 1], [0.05, 0.1025, 0.0868, 1], [0.0435, 0.1045, 0.0885, 0.74]], fine ? 5 : 2).reverse(), cols, (_i, _j, l) => shade(c, l)); s.add(top, null);
    const d = t ?? c, brim: Turn[] = []; const V = fine ? 16 : 6; for (let i = 0; i <= V; i++) { const v = i / V, r = 0.1035 + 0.0375 * v; brim.push([0.0455 - 0.0265 * v - 0.004 * v * v, r, r * 0.85, fine && i > 1 && i < V && i % 3 === 0 ? 0.86 : 1, -0.004 * v]); } brim.push([0.0135, 0.1418, 0.1206, 0.95, -0.004], [0.0121, 0.1408, 0.1198, 0.75, -0.004]); for (let i = 3; i >= 0; i--) { const v = i / 3, r = 0.1 + 0.0395 * v; brim.push([0.0425 - 0.0265 * v - 0.004 * v * v, r, r * 0.85, 0.62, -0.004 * v]); }
    s.add(turned(brim.reverse(), cols, (_i, _j, l) => shade(d, l)), null); mark(top, 0.09, 0.04);
  } else if (hat === 'beanie') {
    // Knitted in ribs that run together at the crown, with the edge folded up.
    const ribs = fine ? 46 : 20, C = ribs * (fine ? 4 : 2), wave = (j: number) => 0.5 + 0.5 * Math.cos((j / C) * TAU * ribs), R = fine ? 18 : 9, top = sheet(R + 1, C, (i, j) => { const a = (j / C) * TAU, q = (i / R) * (Math.PI / 2), w = Math.max(0, Math.cos(q)) ** 0.84, h = Math.sin(q) ** 0.84, o = 0.0011 * wave(j) * smoothstep(0, 0.35, w); return [OX - 0.006 * h + Math.cos(a) * (0.1025 * w + o), 0.05 + 0.1025 * h, Math.sin(a) * (0.0868 * w + o)]; }, (i, j) => shade(c, 0.74 + 0.26 * Math.max(wave(j), smoothstep(R - 3, R, i)))); s.add(top, null);
    const fold: [number, number, number][] = [[0.0245, -0.0035, 0.6], [0.0222, -0.0012, 0.8], [0.0225, 0.0026, 0.9], [0.0255, 0.005, 1], [0.034, 0.0058, 1], [0.046, 0.0058, 1], [0.0555, 0.0052, 1], [0.0592, 0.003, 0.9], [0.0592, 0.0004, 0.7], [0.057, -0.0014, 0.55]], d = t ?? c;
    const cuff = sheet(fold.length, C, (i, j) => { const a = (j / C) * TAU, [y, o] = fold[i], e = o + 0.0012 * wave(j) * smoothstep(0, 0.004, o); return [OX + Math.cos(a) * (0.1025 + e), y, Math.sin(a) * (0.0868 + e)]; }, (i, j) => shade(d, fold[i][2] * (0.7 + 0.3 * wave(j)))); s.add(cuff, null); if (maker) sewn(s, cuff, maker, rgb(threadOf(second ?? dye, maker)), 0.0405, 0.0265, left);
  } else if (hat === 'flat') {
    // Soft cloth drawn forward over a short stiff peak, tilted a little to the front.
    const lean = new THREE.Matrix4().makeRotationZ(-0.09), C = fine ? 80 : 36, R = fine ? 20 : 10, fleck = (i: number, j: number) => (fine ? 0.9 + 0.1 * (((i * 7 + j * 3) % 5) / 4) : 0.95), edge: [number, number, number][] = [[0.0335, -0.004, 0.6], [0.0315, -0.0012, 0.75], [0.033, 0, 0.85], [0.0395, 0.0004, 0.85]], L = edge.length;
    const body = sheet(L + R + 1, C, (i, j) => { const a = (j / C) * TAU, ca = Math.cos(a), sa = Math.sin(a), f = Math.max(0, ca); if (i < L) return [OX + ca * (0.1015 + edge[i][1]), edge[i][0], sa * (0.086 + edge[i][1])];
      const q = -0.42 + ((i - L) / R) * (Math.PI / 2 + 0.42), pow = 0.8 + 0.14 * f, w = Math.cos(q) ** pow, h = Math.sign(q) * Math.abs(Math.sin(q)) ** (q < 0 ? 1 : pow), out = 0.008 + 0.0125 * f ** 1.5; return [OX - 0.004 * Math.max(0, h) + ca * (0.1015 + out) * w, 0.056 + (h < 0 ? 0.034 : 0.0915 - 0.003 * f) * h, sa * (0.0855 + 0.0095) * w]; }, (i, j) => shade(c, (i < L ? edge[i][2] : fleck(i, j)) * (i >= L && (j === 0 || j === C / 2) ? 0.86 : 1))).applyMatrix4(lean); s.add(body, null);
    s.add(peakOf({ rx: 0.1035, rz: 0.0885, y: 0.0445, long: 0.0385, wide: 1.12, tilt: 0.24, bend: 0.42 }, t ?? shade(c, 0.9), fine).applyMatrix4(lean), null).add(new THREE.SphereGeometry(0.005, 14, 8), t ?? shade(c, 0.85), [0.0045, 0.1445, 0], [0, 0, 0], [1, 0.4, 1]);
  } else if (hat === 'straw' || hat === 'garden' || hat === 'field') {
    // One shape of wide brim: woven for players and gardeners, canvas with a neck cloth for the greenkeepers.
    const woven = hat !== 'field', wide = hat === 'garden' ? 0.215 : hat === 'field' ? 0.176 : 0.172, C = fine ? 96 : 40, weave = (i: number, j: number, l = 1) => shade(c, l * (woven && fine ? ((i + j) % 2 ? 0.9 : 1) : 1));
    const top = turned(eased([[0.1395, 0, 0], [0.1412, 0.034, 0.02], [0.1462, 0.0615, 0.0475], [0.143, 0.0785, 0.0648], [0.133, 0.0878, 0.0742], [0.115, 0.0933, 0.079], [0.08, 0.0985, 0.0833], [0.036, 0.1025, 0.0868]], fine ? 5 : 2).reverse(), C, (i, j, l) => weave(i, j, l)); s.add(top, null);
    // Turned up a little at the sides and behind.
    const V = fine ? 22 : 7, brim: [number, number, number][] = []; for (let i = 0; i <= V; i++) brim.push([i / V, 0.0012, 1]); brim.push([1.004, 0.0006, 0.72], [1.004, -0.0006, 0.72]); for (let i = 4; i >= 0; i--) brim.push([i / 4, -0.0012, 0.66]);
    const N = brim.length; s.add(sheet(N, C, (i, j) => { const a = (j / C) * TAU, [v, h] = brim[N - 1 - i], r = 0.101 + (wide - 0.101) * v, up = (0.5 - 0.5 * Math.cos(a)) * 0.012 + Math.sin(a) ** 2 * 0.007; return [OX + 0.002 * v + Math.cos(a) * r, 0.0375 + h - 0.017 * Math.sin(v * 2.1) + up * v * v, Math.sin(a) * r * (0.85 + 0.03 * v)]; }, (i, j) => weave(i, j, brim[N - 1 - i][2])), null);
    const ribbon = hat === 'straw' ? t ?? ([0.03, 0.035, 0.055] as RGB) : ([0.015, 0.11, 0.065] as RGB), tape: [number, number, number][] = [[0.0375, -0.001, 0.8], [0.038, 0.0009, 1], [0.0475, 0.0009, 1], [0.0605, 0.0009, 1], [0.0612, -0.001, 0.8]], round = (y: number) => 0.1025 - (y - 0.036) * 0.0909; s.add(sheet(tape.length, C, (i, j) => { const a = (j / C) * TAU, [y, o] = tape[i], r = round(y); return [OX + Math.cos(a) * (r + o), y, Math.sin(a) * (r * 0.8465 + o)]; }, (i) => shade(ribbon, tape[i][2])), null);
    if (woven) s.add(new THREE.CapsuleGeometry(0.0042, 0.013, 4, 10), shade(ribbon, 0.85), [OX, 0.0495, (left ? -1 : 1) * 0.0868], [0, 0, 0], [1, 1, 0.42]); else s.add(drape([[0.03, 0.105, 0.089, -0.006], [-0.05, 0.122, 0.108, -0.016], [-0.135, 0.128, 0.116, -0.03]], 1.7, TAU - 1.7, 0.03, 30), shade(c, 0.88));
    if (hat !== 'straw') mark(top, 0.093, 0.034);
  }
}
/** A sheet of cloth round part of the head, both faces drawn. Rows are [y, radius x, radius z, offset x]; angles run from the front. */
function drape(rows: P4[], from: number, to: number, fold = 0, n = 34): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  for (const [y, rx, rz, ox] of rows) for (let i = 0; i <= n; i++) { const a = from + ((to - from) * i) / n, w = 1 + fold * Math.sin(i * 2.1) * smoothstep(rows[0][0], rows[rows.length - 1][0], y); pos.push(ox + Math.cos(a) * rx * w, y, Math.sin(a) * rz * w); }
  for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < n; i++) { const a = r * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; idx.push(a, b, c, b, d, c, a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const f = g.toNonIndexed(); f.computeVertexNormals(); return f;
}
type P4 = [number, number, number, number];
