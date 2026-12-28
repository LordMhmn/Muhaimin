/** Heads: a face with an expression, hair, glasses and a hat, built so that any of them goes with any other. Front is +X. */
import * as THREE from 'three';
import { clamp, smoothstep } from '../../shared/math';
import type { Outfit } from '../../shared/protocol';
import type { MakerId } from '../../shared/stuff';
import { garment } from '../../shared/wardrobe';
import { embroidery, threadOf } from './print';
import { Sculpt, loft, rgb, shade, smooth, type RGB, type Ring } from './body';

const WHITE: RGB = [0.82, 0.82, 0.8], BLACK: RGB = [0.012, 0.012, 0.014];
type P3 = [number, number, number];
/** Worn by the course staff only. */
export type StaffHat = 'field' | 'garden' | 'club';
const SKULL: [number, number, number, number][] = [[-0.1255, 0.004, 0.004, 0.045], [-0.1215, 0.026, 0.027, 0.042], [-0.11, 0.0465, 0.0445, 0.034], [-0.08, 0.07, 0.061, 0.018], [-0.03, 0.089, 0.073, 0.004], [0.03, 0.095, 0.077, -0.002], [0.08, 0.088, 0.072, -0.004], [0.115, 0.058, 0.048, -0.004]];
/** How far forward the face is at a height and a distance from its middle. */
function skin3(y: number, z: number, n: number): number {
  let i = 0; while (i < SKULL.length - 2 && SKULL[i + 1][0] < y) i++; const a = SKULL[i], b = SKULL[i + 1], t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1), k = (j: number) => a[j] + (b[j] - a[j]) * t;
  return k(3) + k(1) * Math.sqrt(Math.max(0, 1 - (z / (k(2) * n)) ** 2));
}
const line = (pts: P3[], r: number, n = 14) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n, r, 6);
/** A sheet of hair or cloth round part of the head, both faces drawn. Rows are [y, radius x, radius z, offset x]; angles run from the front. */
function drape(rows: Ring[], from: number, to: number, fold = 0, n = 34, rib = 0): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  for (const [y, rx, rz, ox] of rows) for (let i = 0; i <= n; i++) { const a = from + ((to - from) * i) / n, w = 1 + rib * (i % 4 < 2 ? 1 : -1) + fold * Math.sin(i * 2.1) * smoothstep(rows[0][0], rows[rows.length - 1][0], y); pos.push((ox ?? 0) + Math.cos(a) * rx * w, y, Math.sin(a) * rz * w); }
  for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < n; i++) { const a = r * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; idx.push(a, b, c, b, d, c, a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const f = g.toNonIndexed(); f.computeVertexNormals(); return f;
}

// ---------------------------------------------------------------- face
const MOODS: Record<Outfit['face'], { /** Corners of the mouth up, and one more than the other. */ curl: number; lean: number; wide: number; open?: boolean; /** Inner and outer end of the brow, up. */ brow: [number, number]; lid: number }> = {
  calm: { curl: 0.0012, lean: 0, wide: 0.02, brow: [0, 0], lid: 0.45 }, smile: { curl: 0.0085, lean: 0, wide: 0.025, brow: [0.002, 0.002], lid: 0.42 }, grin: { curl: 0.0115, lean: 0, wide: 0.0275, open: true, brow: [0.004, 0.004], lid: 0.36 },
  smirk: { curl: 0.0035, lean: 0.0065, wide: 0.021, brow: [0, 0.0015], lid: 0.62 }, sad: { curl: -0.009, lean: 0, wide: 0.02, brow: [0.0085, -0.004], lid: 0.6 }, mad: { curl: -0.006, lean: 0, wide: 0.022, brow: [-0.0095, 0.0045], lid: 0.58 },
};
function face(o: Outfit, n: number, skin: RGB, hair: RGB): Sculpt {
  const s = new Sculpt()
    .add(smooth([...SKULL.map(([y, x, z, ox]) => [y, x, z * n, ox] as Ring), [0.128, 0.012, 0.01, -0.004]], 28), skin)
    .add(loft([[0.02, 0.006, 0.009], [-0.012, 0.012, 0.012, 0.005], [-0.032, 0.016, 0.0165, 0.008], [-0.041, 0.006, 0.01, 0.003]], 10), shade(skin, 0.98), [0.086, 0, 0]);
  for (const z of [-1, 1]) s.add(new THREE.SphereGeometry(0.022, 12, 10), shade(skin, 0.9), [-0.006, -0.012, z * 0.074 * n], [0, 0, -0.12], [0.72, 1.3, 0.42]);
  const m = MOODS[o.face], her = o.figure === 'female', brow = o.hairstyle === 'bald' && !her ? shade(skin, 0.3) : shade(hair, 0.8);
  for (const k of [-1, 1]) {
    const z = k * 0.031 * n, y = 0.004, x = skin3(y, z, n), turn = -k * 0.36;
    s.add(new THREE.SphereGeometry(0.0125, 14, 10), [0.86, 0.86, 0.84], [x - 0.006, y, z], [0, turn, 0], [0.62, 0.78, 0.94]);
    s.add(new THREE.SphereGeometry(0.0078, 12, 8), [0.13, 0.065, 0.03], [x + 0.0002, y - 0.0005, z - k * 0.0008], [0, turn, 0], [0.42, 1, 0.86]).add(new THREE.SphereGeometry(0.0044, 8, 6), BLACK, [x + 0.0022, y - 0.0005, z - k * 0.0008], [0, turn, 0], [0.42, 1, 0.86]);
    // Lids: the upper one comes down further when tired, sad or cross.
    s.add(new THREE.SphereGeometry(0.0138, 14, 8, 0, 6.3, 0, Math.PI * (0.22 + m.lid * 0.27)), shade(skin, 0.9), [x - 0.0062, y + 0.0004, z], [0, turn, 0.1], [0.66, 0.84, 0.98]);
    if (her) s.add(line([[x - 0.002, y + 0.0035, z - k * 0.011], [x + 0.0035, y + 0.0072 - m.lid * 0.004, z], [x - 0.004, y + 0.004, z + k * 0.013]], 0.0011, 8), BLACK);
    const inner = 0.0265 + m.brow[0], outer = 0.0275 + m.brow[1], at = (yy: number, zz: number): P3 => [skin3(yy, zz, n) + 0.0012, yy, zz];
    s.add(line([at(inner, k * 0.0135 * n), at((inner + outer) / 2 + 0.0035, k * 0.031 * n), at(outer - 0.001, k * 0.05 * n)], her ? 0.0021 : 0.0031, 10), brow);
  }
  const lip = her ? [skin[0] * 0.82, skin[1] * 0.42, skin[2] * 0.42] as RGB : shade(skin, 0.55), mouth = (dy: number, r: number, k = 1) => line(Array.from({ length: 7 }, (_, i): P3 => { const t = (i - 3) / 3, z = t * m.wide * n, y = -0.069 + dy + m.curl * (t * t - 0.35) * k + m.lean * t; return [skin3(y, z, n) + 0.0008, y, z]; }), r, 18);
  if (m.open) {
    const pos: number[] = [], idx: number[] = []; for (let i = 0; i <= 10; i++) { const t = (i - 5) / 5, z = t * m.wide * 0.93 * n, top = -0.069 + m.curl * (t * t - 0.35), low = top - 0.0095 * (1 - t * t); pos.push(skin3(top, z, n) + 0.0014, top, z, skin3(low, z, n) + 0.0014, low, z); if (i < 10) { const v = i * 2; idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3, v, v + 1, v + 2, v + 1, v + 3, v + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); s.add(g, [0.88, 0.87, 0.84]).add(mouth(0.0008, 0.0021), lip);
    s.add(line(Array.from({ length: 7 }, (_, i): P3 => { const t = (i - 3) / 3, z = t * m.wide * 0.93 * n, y = -0.069 + m.curl * (t * t - 0.35) - 0.0098 * (1 - t * t); return [skin3(y, z, n) + 0.001, y, z]; }), 0.0022, 16), lip);
  } else s.add(mouth(0, her ? 0.0034 : 0.0024), lip);
  return s;
}

// ---------------------------------------------------------------- hair
/** Hats that hide the top of the head; hair under them lies flat and only shows below the band. */
export const covers = (hat: string) => !['none', 'visor'].includes(garment(hat, 'hat').cut);
/** Reads a table of [angle, height] round one side of the head as a flowing line. */
const around = (rows: number[][], a: number): number => {
  let i = 0; while (i < rows.length - 2 && rows[i + 1][0] < a) i++; const g = (j: number) => rows[clamp(j, 0, rows.length - 1)], p = g(i), q = g(i + 1), h = q[0] - p[0], t = clamp((a - p[0]) / h, 0, 1), m = (u: number[], v: number[]) => ((v[1] - u[1]) / (v[0] - u[0] || 1)) * h, m1 = i ? m(g(i - 1), q) : 0, m2 = i + 2 < rows.length ? m(p, g(i + 2)) : 0;
  return (2 * t ** 3 - 3 * t * t + 1) * p[1] + (t ** 3 - 2 * t * t + t) * m1 + (3 * t * t - 2 * t ** 3) * q[1] + (t ** 3 - t * t) * m2;
};
/** Where hair meets skin, by angle from the front: forehead, temple, sideburn, over the ear, nape. */
const LINE_HIM = [[0, 0.08], [0.5, 0.079], [0.85, 0.068], [1.06, 0.034], [1.2, -0.012], [1.36, -0.012], [1.5, 0.014], [1.8, 0.012], [2.02, -0.034], [2.35, -0.068], [2.75, -0.081], [3.1416, -0.084]];
const LINE_HER = [[0, 0.084], [0.5, 0.08], [0.9, 0.056], [1.12, 0.022], [1.24, 0], [1.36, 0], [1.5, 0.014], [1.8, 0.012], [2.02, -0.036], [2.35, -0.068], [2.75, -0.079], [3.1416, -0.081]];
interface Cut { line: number[][]; /** How far the hair stands off the head: angle from the front with its sign, and how far down from the crown, 0 to 1. */ thick: (a: number, down: number, y: number) => number; /** Below the brow, how the hair hangs instead of following the skull: [height, half depth, half width, middle]. */ hang?: number[][]; /** Combed grooves. */ comb?: number }
/** Hair as one smooth shell from the crown to the hairline, thinning to nothing where it meets the skin. */
function shell(cut: Cut, hat: string, n: number): THREE.BufferGeometry {
  const cols = 96, R = 24, Y0 = 0.02, UP = 0.112, E = 2 / 2.6, pos: number[] = [], idx: number[] = [], hid = covers(hat);
  const low = cut.hang ?? [[Y0, 0.0955, 0.0775, -0.002], [-0.03, 0.09, 0.0738, 0.003], [-0.08, 0.071, 0.062, 0.016], [-0.112, 0.046, 0.044, 0.034]];
  const lowAt = (y: number, k: number) => { let i = 0; while (i < low.length - 2 && low[i + 1][0] > y) i++; const t = clamp((low[i][0] - y) / (low[i][0] - low[i + 1][0]), 0, 1); return low[i][k] + (low[i + 1][k] - low[i][k]) * t; };
  for (let c = 0; c < cols; c++) {
    const a = (c / cols) * Math.PI * 2, side = Math.min(a, Math.PI * 2 - a), sign = a > Math.PI ? -1 : 1, yl = around(cut.line, side), end = yl < Y0 ? Math.PI / 2 + (Y0 - yl) * 10 : Math.acos(Math.min(1, ((yl - Y0) / UP) ** (1 / E))), hugs = !cut.hang || side < 0.8 ? 1 : 1 - smoothstep(0.8, 1, side);
    for (let r = 0; r <= R; r++) {
      const p = (r / R) * end, dome = p < Math.PI / 2, y = dome ? Y0 + UP * Math.cos(p) ** E : Y0 - (p - Math.PI / 2) / 10, k = dome ? Math.sin(p) ** E : 1, rx = dome ? 0.0955 : lowAt(y, 1), rz = (dome ? 0.0775 : lowAt(y, 2)) * n, ox = dome ? -0.002 : lowAt(y, 3);
      let nx = Math.cos(a) * k, nz = Math.sin(a) * k * 1.15, ny = dome ? (y - Y0) / UP * 0.85 : 0; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const edge = (1 - r / R) * end, fade = 1 - hugs * (1 - smoothstep(0, 0.2, edge)); let t = cut.thick(side * sign, r / R, y) + (cut.comb ?? 0) * Math.sin(a * 21) * smoothstep(0.15, 0.6, r / R);
      // Under a hat it lies flat; under a visor only the band presses on it.
      const press = hid ? smoothstep(0.012, 0.034, y) : garment(hat, 'hat').cut === 'visor' ? smoothstep(0.004, 0.028, y) * (1 - smoothstep(0.07, 0.098, y)) : 0; t += (Math.min(t, 0.0035) - t) * press; t = t * fade - 0.0025 * (1 - fade);
      pos.push(ox + Math.cos(a) * rx * k + nx * t, y + ny * t, Math.sin(a) * rz * k + nz * t);
    }
  }
  for (let c = 0; c < cols; c++) for (let r = 0; r < R; r++) { const i = c * (R + 1) + r, j = ((c + 1) % cols) * (R + 1) + r; if (r) idx.push(i, j, i + 1); idx.push(j, j + 1, i + 1); if (cut.hang) { if (r) idx.push(i, i + 1, j); idx.push(j, i + 1, j + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  if (!cut.hang) { g.computeVertexNormals(); return g; }
  return twoSided(g);
}
/** Smooth shading on both faces of a thin sheet whose triangles come in matching pairs. */
function twoSided(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = g.attributes.position.array, all = g.index!.array, one = new Map<string, boolean>(), front: number[] = [], back: number[] = [], n = p.length / 3;
  for (let i = 0; i < all.length; i += 3) { const t = [all[i], all[i + 1], all[i + 2]], key = [...t].sort((x, y) => x - y).join(); if (one.has(key)) back.push(...t.map((v) => v + n)); else { one.set(key, true); front.push(...t); } }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute([...p, ...p], 3)); o.setIndex([...front, ...back]); o.computeVertexNormals(); return o;
}
const smoothTop = (a: number, down: number) => Math.exp(-((a / 1.05) ** 2)) * smoothstep(0.1, 0.6, down);
function hairOn(s: Sculpt, o: Outfit, c: RGB, n: number): void {
  const hid = covers(o.hat), style = o.hairstyle, line = o.figure === 'female' ? LINE_HER : LINE_HIM; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  if (style === 'bald') return;
  const put = (cut: Omit<Cut, 'line'> & { line?: number[][] }) => s.add(shell({ line, ...cut }, o.hat, n), c);
  if (style === 'buzz') { s.add(shell({ line, thick: () => 0.0036 }, o.hat, n), shade(c, 1.2)); return; }
  if (style === 'short') { put({ comb: 0.0007, thick: (a, down, y) => 0.0065 + 0.0095 * smoothstep(0.03, 0.09, y) + 0.004 * smoothTop(a - 0.35, down) }); return; }
  if (style === 'swept') { put({ comb: 0.0011, thick: (a, down, y) => 0.0052 + 0.0085 * smoothstep(0.045, 0.095, y) + 0.021 * smoothTop(a - 0.25, down) * smoothstep(0.05, 0.09, y) }); return; }
  if (style === 'curly' || style === 'afro') {
    const big = style === 'afro', band = garment(o.hat, 'hat').cut === 'visor', up = band ? 0.115 : 0.072, high = band ? 0.075 : 0.122, k = big ? 1.42 : 1.12, count = big ? 230 : 150; put({ thick: () => 0.006 }); if (big && !hid) s.add(new THREE.SphereGeometry(0.12, 24, 16), c, [-0.028, up, 0], [0, 0, 0], [1, high / 0.122, 0.9]);
    for (let i = 0; i < count; i++) {
      const v = 1 - ((i + 0.5) / count) * 1.55, a = i * 2.39996, r = Math.sqrt(Math.max(0, 1 - v * v)), x = Math.cos(a) * r, z = Math.sin(a) * r, y = big ? up + v * high : 0.036 + v * 0.1;
      const px = (big ? -0.028 : -0.012) + x * (big ? 0.124 : 0.093 * k), pz = z * (big ? 0.111 : 0.078 * k); if (hid && y > 0.022) continue; if (band && y > (big ? -1 : 0.01) && y < 0.08) continue; if (x > -0.22 && y < 0.03) continue; if (x > 0.15 && y < (big ? 0.075 : 0.068)) continue; // clear of the face
      s.add(new THREE.IcosahedronGeometry((big ? 0.0195 : 0.0185) * (0.85 + rnd() * 0.4), 1), shade(c, 0.9 + rnd() * 0.25), [px, y, pz]);
    }
    return;
  }
  if (style === 'bob' || style === 'long') {
    const long = style === 'long', end = long ? -0.158 : -0.104, part = (a: number, down: number) => 0.004 * Math.exp(-((a - 0.3) ** 2) / 0.03) * (1 - smoothstep(0.5, 1, down));
    put({ line: [[0, 0.086], [0.35, 0.08], [0.62, 0.062], [0.8, 0.03], [0.96, end * 0.55], [1.12, end + 0.012], [1.5, end], [3.1416, end - (long ? 0.02 : 0)]], comb: 0.0012, thick: (a, down, y) => 0.0095 + 0.004 * smoothstep(0.05, 0.1, y) - part(a, down),
      hang: long ? [[0.02, 0.0955, 0.0775, -0.002], [-0.03, 0.0955, 0.081, -0.005], [-0.09, 0.094, 0.0815, -0.011], [-0.14, 0.088, 0.079, -0.02], [-0.18, 0.079, 0.073, -0.028]] : [[0.02, 0.0955, 0.0775, -0.002], [-0.03, 0.097, 0.0835, -0.005], [-0.07, 0.0965, 0.0855, -0.008], [-0.105, 0.086, 0.077, -0.01]] });
    return;
  }
  put({ comb: 0.0009, thick: (a) => 0.0055 + 0.003 * smoothstep(1.6, 2.8, Math.abs(a)) });
  if (style === 'bun') { const at: P3 = hid ? [-0.112, -0.024, 0] : [-0.088, 0.108, 0]; s.add(new THREE.SphereGeometry(0.04, 20, 16), c, at, [0, 0, 0.6], [0.9, 0.95, 0.88]).add(new THREE.TorusGeometry(0.026, 0.006, 8, 20), shade(c, 0.8), [at[0] + (hid ? 0.022 : 0.018), at[1] - (hid ? 0 : 0.022), 0], [hid ? 0 : Math.PI / 2, hid ? Math.PI / 2 : 0.75, 0], [1, 1, 1]); }
}
/** Hair that hangs and swings on its own, from a root at the origin. */
export function tailOf(o: Outfit): Sculpt | null {
  const c = rgb(o.hair), band = shade(rgb(o.cap), 0.9);
  if (o.hairstyle === 'ponytail') return new Sculpt().add(smooth([[0.012, 0.02, 0.02], [0, 0.03, 0.03, -0.012], [-0.06, 0.041, 0.045, -0.036], [-0.14, 0.043, 0.05, -0.04], [-0.22, 0.033, 0.041, -0.03], [-0.285, 0.018, 0.024, -0.014], [-0.32, 0.004, 0.006, 0]], 16), c).add(new THREE.TorusGeometry(0.024, 0.009, 8, 16), band, [-0.002, 0.004, 0], [Math.PI / 2, 0, 0]);
  if (o.hairstyle !== 'braid') return null; const s = new Sculpt().add(new THREE.SphereGeometry(0.028, 12, 10), c, [-0.004, 0, 0]);
  for (let i = 0; i < 9; i++) for (const k of [-1, 1]) s.add(new THREE.SphereGeometry(0.02 - i * 0.0009, 10, 8), shade(c, k > 0 ? 1 : 1.18), [-0.022 - Math.sin(i * 0.35) * 0.008, -0.022 - i * 0.031 - (k > 0 ? 0.015 : 0), k * 0.0085], [k * 0.55, 0, 0], [0.95, 1.25, 0.9]);
  return s.add(new THREE.TorusGeometry(0.011, 0.005, 6, 12), band, [-0.022, -0.302, 0], [Math.PI / 2, 0, 0]).add(smooth([[-0.3, 0.012, 0.013, -0.022], [-0.325, 0.014, 0.016, -0.022], [-0.355, 0.003, 0.004, -0.02]], 10), c);
}

// ---------------------------------------------------------------- glasses
/** Wrap-around lenses with arms back to the ears. */
function wrap(): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], n = 28;
  for (let i = 0; i <= n; i++) {
    const a = (i / n - 0.5) * 2 * 1.62, k = Math.abs(a), rx = 0.0985, rz = 0.0815;
    const top = 0.02 - 0.004 * k, low = k < 1.05 ? -0.019 + 0.011 * Math.exp(-((k / 0.13) ** 2)) + 0.012 * smoothstep(0.75, 1.05, k) : 0.006; // bridge, lens, then a thin arm
    pos.push(Math.cos(a) * rx, top, Math.sin(a) * rz, Math.cos(a) * rx * 1.012, low, Math.sin(a) * rz * 1.0);
    if (i < n) { const v = i * 2; idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3, v, v + 1, v + 2, v + 1, v + 3, v + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const f = g.toNonIndexed(); f.computeVertexNormals(); return f;
}
function glassesOn(s: Sculpt, kind: Outfit['glasses'], n: number, frame: P3): void {
  if (kind === 'none') return; if (kind === 'wrap') { s.add(wrap(), (_x, y) => (y > 0.012 ? frame : [frame[0] * 0.3 + 0.012, frame[1] * 0.3 + 0.014, frame[2] * 0.3 + 0.02]), [0, 0.002, 0], [0, 0, 0], [1, 1.12, n > 0.97 ? 1 : 0.96]); return; }
  const thick = kind === 'square', c = frame, r = thick ? 0.0029 : 0.0016, z0 = 0.0325 * n, h = kind === 'square' ? 0.0165 : kind === 'round' ? 0.0185 : 0.018, w = kind === 'round' ? 0.0168 : 0.0205;
  const out = (y: number, z: number): P3 => [skin3(0.004, z * 0.92, n) + 0.0125 - Math.max(0, Math.abs(z) - 0.03) * 0.15, y, z];
  for (const k of [-1, 1]) {
    const rim = Array.from({ length: 22 }, (_, i): P3 => { const a = (i / 22) * Math.PI * 2, e = kind === 'square' ? 4 : 2, co = Math.cos(a), si = Math.sin(a), u = Math.sign(co) * Math.abs(co) ** (2 / e) * w, v = Math.sign(si) * Math.abs(si) ** (2 / e) * h; return out(0.002 + v * (kind === 'aviator' && v < 0 ? 1.28 : 1), k * z0 + u * (kind === 'aviator' ? 1 + v * 6 : 1)); });
    s.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim.map((p) => new THREE.Vector3(...p)), true), 44, r, 6, true), c);
    if (kind === 'aviator') { const pos: number[] = [], m = out(0, k * z0); rim.forEach((p, i) => { const q = rim[(i + 1) % rim.length]; pos.push(...m, ...p, ...q, ...m, ...q, ...p); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); s.add(g, [0.035, 0.045, 0.035]); }
    const hinge = out(0.009, k * (z0 + w)); s.add(line([hinge, [0.045, 0.01, k * 0.0805 * n], [-0.004, 0.008, k * 0.083 * n], [-0.02, -0.006, k * 0.082 * n]], r, 14), c);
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

export function buildHead(o: Outfit, staff?: StaffHat, left = false): Sculpt {
  const n = o.figure === 'female' ? 0.94 : 1, skin = rgb(o.skin), hair = rgb(o.hair), hat = staff ?? o.hat, look = staff ? { ...o, hat: 'cap' as const, hairstyle: staff === 'field' && o.hairstyle !== 'short' ? 'braid' as const : o.hairstyle } : o, s = face(o, n, skin, hair);
  hairOn(s, look, hair, n); glassesOn(s, o.glasses, n, rgb(o.frame)); hatOn(s, hat, rgb(o.cap), !['bald', 'buzz', 'short'].includes(o.hairstyle), o.cap, left, staff ? undefined : o.capTrim); return s;
}
