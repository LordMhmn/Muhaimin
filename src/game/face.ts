/** The face, kept simple: one smooth surface from the chin to the crown with a small nose, and eyes, brows and a mouth drawn cleanly on it. Front is +X. */
import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../../shared/math';
import type { Outfit } from '../../shared/protocol';
import { Sculpt, shade, type RGB } from './body';
import { egg, melt, net, type P3 } from './soft';

/** Rings of the skull: height, half depth, half width, how far forward the middle is. Hats, hair and glasses are cut to these. */
const SKULL = [[-0.127, 0.002, 0.002, 0.046], [-0.1245, 0.02, 0.0215, 0.044], [-0.119, 0.034, 0.0345, 0.0405], [-0.11, 0.0465, 0.0445, 0.034], [-0.08, 0.07, 0.061, 0.018], [-0.03, 0.089, 0.073, 0.004], [0.03, 0.095, 0.077, -0.002], [0.08, 0.088, 0.072, -0.004], [0.108, 0.066, 0.054, -0.004], [0.124, 0.03, 0.026, -0.004], [0.128, 0.004, 0.004, -0.004]];
/** Reads a table of [where, values...] as a flowing line. */
export function flow(rows: readonly (readonly number[])[], at: number, k: number): number {
  let i = 0; while (i < rows.length - 2 && rows[i + 1][0] < at) i++; const p = rows[i], q = rows[i + 1], h = q[0] - p[0], t = clamp((at - p[0]) / h, 0, 1), m = (u: readonly number[], v: readonly number[]) => ((v[k] - u[k]) / (v[0] - u[0])) * h, m1 = i ? m(rows[i - 1], q) : 0, m2 = i + 2 < rows.length ? m(p, rows[i + 2]) : 0;
  return (2 * t ** 3 - 3 * t * t + 1) * p[k] + (t ** 3 - 2 * t * t + t) * m1 + (3 * t * t - 2 * t ** 3) * q[k] + (t ** 3 - t * t) * m2;
}
const bell = (d: number, w: number) => Math.exp(-((d / w) ** 2));
/** How far forward the bare skull is at a height and a distance from its middle. `n` is how narrow the head is. */
export const skin3 = (y: number, z: number, n: number): number => flow(SKULL, y, 3) + flow(SKULL, y, 1) * Math.sqrt(Math.max(0, 1 - (z / (flow(SKULL, y, 2) * n)) ** 2));

const MOODS: Record<Outfit['face'], { /** Corners of the mouth up, and one more than the other. */ curl: number; lean: number; wide: number; open?: boolean; /** Inner and outer end of the brow, up. */ brow: [number, number]; /** How far the upper lid is down, 0 to 1. */ lid: number }> = {
  calm: { curl: 0.0015, lean: 0, wide: 0.019, brow: [0, 0], lid: 0.16 }, smile: { curl: 0.0085, lean: 0, wide: 0.024, brow: [0.002, 0.002], lid: 0.12 }, grin: { curl: 0.0125, lean: 0, wide: 0.0275, open: true, brow: [0.004, 0.004], lid: 0.08 },
  smirk: { curl: 0.0035, lean: 0.0062, wide: 0.022, brow: [0, 0.0025], lid: 0.32 }, sad: { curl: -0.0085, lean: 0, wide: 0.019, brow: [0.008, -0.004], lid: 0.34 }, mad: { curl: -0.0055, lean: 0, wide: 0.021, brow: [-0.0085, 0.0045], lid: 0.32 },
};
/** The nose: height, how far it stands out, how wide it is. */
const NOSE = [[-0.0465, 0, 0.0115], [-0.0415, 0.0068, 0.0122], [-0.0355, 0.0142, 0.0126], [-0.029, 0.0162, 0.0118], [-0.018, 0.0132, 0.0102], [-0.004, 0.008, 0.0088], [0.01, 0.0036, 0.0086], [0.024, 0.0009, 0.01], [0.034, 0, 0.011]], MOUTH = -0.069, EYE = { y: 0.004, z: 0.0315, wide: 0.0118, high: 0.0098 };
/** What stands out of the bare skull, or lies back from it, straight ahead. */
function relief(y: number, z: number, n: number, her: boolean): number {
  const a = Math.abs(z) / n, k = her ? 0.86 : 1; let d = y > NOSE[0][0] && y < 0.034 ? flow(NOSE, y, 1) * k * Math.exp(-((a / (flow(NOSE, y, 2) * (her ? 0.88 : 1))) ** 2.2)) : 0;
  d -= 0.0018 * bell(y - 0.006, 0.016) * bell(a - EYE.z, 0.018); return d + 0.0016 * bell(y + 0.03, 0.02) * bell(a - 0.04, 0.018) + (her ? 0.0022 : 0.0036) * bell(y + 0.106, 0.014) * bell(a, her ? 0.018 : 0.024);
}

/** A line drawn on the skin, as thick as `r` says along its way and lying flat by `flat`. */
function stroke(pts: P3[], r: (t: number) => number, fine: number, flat = 1): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), side = 8, g = new THREE.TubeGeometry(curve, fine, 1, side), p = g.attributes.position, c = new THREE.Vector3();
  for (let i = 0; i <= fine; i++) { curve.getPointAt(i / fine, c); const k = r(i / fine); for (let j = 0; j <= side; j++) { const v = i * (side + 1) + j; p.setXYZ(v, c.x + (p.getX(v) - c.x) * k * flat, c.y + (p.getY(v) - c.y) * k, c.z + (p.getZ(v) - c.z) * k); } }
  g.computeVertexNormals(); const q = g.attributes.normal; for (let i = 0; i <= fine; i++) { const a = i * (side + 1), b = a + side; for (const v of [a, b]) q.setXYZ(v, q.getX(a) + q.getX(b), q.getY(a) + q.getY(b), q.getZ(a) + q.getZ(b)); } g.normalizeNormals(); return g;
}
/** Round at both ends, for a stroke. */
const capped = (t: number, end = 0.1) => Math.sqrt(Math.max(0.0004, 1 - (1 - clamp(Math.min(t, 1 - t) / end, 0, 1)) ** 2));

const ears = new Map<number, THREE.BufferGeometry>();
/** An ear on the +Z side, at the origin: a smooth shell with a hollow in it. */
function ear(cell: number): THREE.BufferGeometry {
  let g = ears.get(cell); if (g) return g;
  const shell = egg([0, 0, 0], [0.0155, 0.0245, 0.0064]), lobe = egg([0.0015, -0.0195, 0], [0.0085, 0.009, 0.0054]), hollow = egg([0.0018, 0.0015, 0.0074], [0.0088, 0.0158, 0.0054]), root = egg([0.004, -0.001, -0.007], [0.0115, 0.0195, 0.0075]);
  const f = (x: number, y: number, z: number) => melt(-melt(-melt(shell(x, y, z), lobe(x, y, z), 0.008), hollow(x, y, z), 0.004), root(x, y, z), 0.006);
  const s = net(f, [-0.021, -0.032, -0.016], [0.019, 0.029, 0.012], cell, cell * 0.7), col = new Float32Array(s.pos.length); for (let i = 0; i < s.pos.length; i += 3) { const open = clamp(f(s.pos[i] + s.nor[i] * 0.005, s.pos[i + 1] + s.nor[i + 1] * 0.005, s.pos[i + 2] + s.nor[i + 2] * 0.005) / 0.005, 0, 1), k = 0.7 + 0.3 * open; col[i] = k; col[i + 1] = k * (0.93 + 0.07 * open); col[i + 2] = k * (0.92 + 0.08 * open); }
  g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(s.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(s.nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(s.idx); ears.set(cell, g); return g;
}

export function face(o: Outfit, n: number, skin: RGB, hair: RGB, fine: boolean): Sculpt {
  const s = new Sculpt(), her = o.figure === 'female', m = MOODS[o.face], front = (y: number, z: number) => skin3(y, z, n) + relief(y, z, n, her);
  // ---- the skin, closer woven where the nose is
  const spread = (list: [number, number, number][]) => list.flatMap(([a, b, k], i) => { const c = Math.max(2, Math.round(fine ? k : k * 0.5)); return Array.from({ length: c + (i === list.length - 1 ? 1 : 0) }, (_, j) => a + ((b - a) * j) / c); });
  const ys = spread([[-0.127, -0.119, 5], [-0.119, -0.09, 9], [-0.09, -0.05, 9], [-0.05, -0.024, 14], [-0.024, 0.035, 14], [0.035, 0.1, 10], [0.1, 0.128, 7]]), cols = fine ? 88 : 48, pos: number[] = [], col: number[] = [], idx: number[] = [];
  for (const y of ys) for (let c = 0; c < cols; c++) {
    const t = (c / cols) * Math.PI * 2, a = t - 0.66 * Math.sin(t), z = Math.sin(a) * flow(SKULL, y, 2) * n * (1 + (her ? -0.03 : 0.025) * bell(y + 0.092, 0.024)), ahead = Math.cos(a); pos.push(flow(SKULL, y, 3) + ahead * flow(SKULL, y, 1) + (ahead > 0 ? relief(y, z, n, her) * smoothstep(0, 0.35, ahead) : 0), y, z);
    const k = 1 - 0.18 * (1 - smoothstep(-0.1265, -0.116, y)); col.push(skin[0] * k, skin[1] * k * (0.97 + 0.03 * k), skin[2] * k * (0.96 + 0.04 * k));
  }
  for (let r = 0; r < ys.length - 1; r++) for (let c = 0; c < cols; c++) { const a = r * cols + c, b = r * cols + ((c + 1) % cols); idx.push(a, a + cols, b, b, a + cols, b + cols); }
  { const r = (ys.length - 1) * cols, tip = pos.length / 3; pos.push(flow(SKULL, 0.128, 3), 0.1287, 0); col.push(...skin); for (let c = 0; c < cols; c++) idx.push(r + c, tip, r + ((c + 1) % cols)); } // closed at the crown, for a bald head
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); s.add(g, null); }
  // ---- ears
  for (const k of [-1, 1]) { const g = ear(fine ? 0.0018 : 0.003).clone(), c = g.attributes.color; for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * skin[0], c.getY(i) * skin[1], c.getZ(i) * skin[2]); g.rotateY(-0.3).rotateZ(0.13).scale(her ? 0.88 : 1, her ? 0.88 : 1, 0.92); if (k < 0) { g.scale(1, 1, -1); const e = g.index!.array; for (let i = 0; i < e.length; i += 3) { const t = e[i]; e[i] = e[i + 1]; e[i + 1] = t; } } g.translate(-0.006, -0.011, k * 0.0765 * n); s.add(g, null); }
  /** A shape laid on the skin, a little domed: `top` and `low` are its edges from one side, -1, to the other. */
  const lay = (z0: number, wide: number, top: (t: number) => number, low: (t: number) => number, out: (t: number, y: number) => number, c: RGB, across = 24, up = 6) => {
    const p: number[] = [], e: number[] = [], N = fine ? across : across >> 1; for (let i = 0; i <= N; i++) { const t = -Math.cos((i / N) * Math.PI), z = z0 + t * wide, hi = top(t), lo = Math.min(hi, low(t)); for (let j = 0; j <= up; j++) { const y = lerp(lo, hi, j / up); p.push(front(y, z) + out(t, y), y, z); if (i < N && j < up) { const v = i * (up + 1) + j, w = v + up + 1; e.push(v, v + 1, w, w, v + 1, w + 1); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(e); g.computeVertexNormals(); s.add(g, c);
  };
  // ---- eyes and brows
  const ink: RGB = [0.018, 0.013, 0.011], brow = o.hairstyle === 'bald' && !her ? shade(skin, 0.3) : shade(hair, 0.8), w = EYE.wide * n, h = EYE.high, lids = h * (1 - 1.25 * m.lid);
  for (const k of [-1, 1]) {
    const z = k * EYE.z * n, arc = (t: number) => Math.sqrt(Math.max(0, 1 - t * t)), over = (t: number) => EYE.y + Math.min(h * arc(t), lids + (h - lids) * 0.35 * arc(t)), under = (t: number) => EYE.y - h * 0.92 * arc(t), dome = (zz: number, y: number) => 0.0006 + 0.0022 * Math.max(0, 1 - ((zz - z) / w) ** 2 - ((y - EYE.y) / h) ** 2);
    lay(z, w, over, under, (t, y) => dome(z + t * w, y), [0.86, 0.86, 0.84]);
    const disc = (r: number, dy: number, dz: number, out: number, c: RGB, clip = true) => { const zc = z - k * 0.0014 + dz, yc = EYE.y - 0.0004 + dy, wide = r * n; lay(zc, wide, (t) => { const y = yc + r * arc(t); return clip ? Math.min(y, over(clamp((zc + t * wide - z) / w, -1, 1))) : y; }, (t) => yc - r * arc(t), (t, y) => dome(zc + t * wide, y) + out, c, 20, 4); };
    disc(0.0068, 0, 0, 0.0005, [0.13, 0.065, 0.03]); disc(0.004, 0, 0, 0.001, [0.012, 0.012, 0.014]); disc(0.0014, 0.0026, 0.0024, 0.0015, [0.95, 0.95, 0.95], false);
    // The line of the upper lid; hers is longer and turns up at the end.
    const rim = Array.from({ length: 9 }, (_, i): P3 => { const u = i / 8, t = lerp(-0.94, her ? 1.12 : 0.97, u), y = over(clamp(t, -0.97, 0.97)) + 0.0003 + (her && t > 0.7 ? (t - 0.7) * 0.005 : 0), zz = z + k * t * w; return [front(y, zz) + dome(zz, y) + 0.0004, y, zz]; });
    s.add(stroke(rim, (t) => (her ? 0.0013 * (0.6 + 0.55 * t) : 0.00085) * capped(t, 0.14), fine ? 22 : 10), her ? ink : shade(skin, 0.3));
    const y0 = 0.0268 + m.brow[0], y1 = 0.0274 + m.brow[1], on = (y: number, a: number): P3 => [front(y, k * a * n) + 0.0007, y, k * a * n], thick = her ? 0.0021 : 0.0031;
    s.add(stroke([on(y0, 0.0135), on(lerp(y0, y1, 0.33) + 0.0024, 0.0245), on(lerp(y0, y1, 0.67) + 0.0034, 0.0375), on(y1 - 0.0008, 0.05)], (t) => thick * capped(t) * (1 - 0.42 * t), fine ? 24 : 10, 0.6), brow);
  }
  // ---- a line for a mouth, or an open smile with teeth in it
  const lip: RGB = her ? [skin[0] * 0.82, skin[1] * 0.42, skin[2] * 0.42] : shade(skin, 0.5), at = (t: number) => MOUTH + m.curl * (t * t - 0.35) + m.lean * t, line = (y: (t: number) => number, r: number, wide = 1) => s.add(stroke(Array.from({ length: 13 }, (_, i): P3 => { const t = i / 6 - 1, z = t * m.wide * n * wide, yy = y(t); return [front(yy, z) + 0.0005, yy, z]; }), (t) => r * capped(t, 0.09), fine ? 30 : 14, 0.7), lip);
  if (m.open) { const low = (t: number) => at(t) - 0.0118 * Math.max(0, 1 - t * t) ** 0.8; lay(0, m.wide * n * 0.99, at, low, () => 0.0006, [0.88, 0.87, 0.84], 24, 4); line(at, 0.0017); line(low, 0.0017); } else line(at, her ? 0.0027 : 0.0018);
  return s;
}
