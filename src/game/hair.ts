/** Hair: every style is one smooth shape from the crown to the hairline, with soft locks or curls worked into it. It gives way to whatever is worn on the head. Front is +X. */
import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../../shared/math';
import type { Outfit } from '../../shared/protocol';
import { garment } from '../../shared/wardrobe';
import { Sculpt, rgb, shade, type RGB } from './body';
import { flow } from './face';

/** Hats that hide the top of the head; hair under them lies flat and only shows below the band. */
export const covers = (hat: string) => !['none', 'visor'].includes(garment(hat, 'hat').cut);
const TAU = Math.PI * 2;
/** Where hair meets skin, by angle from the front: forehead, temple, sideburn, over the ear, nape. */
const LINE_HIM = [[0, 0.08], [0.5, 0.079], [0.85, 0.068], [1.06, 0.034], [1.2, -0.012], [1.36, -0.012], [1.5, 0.014], [1.8, 0.012], [2.02, -0.034], [2.35, -0.068], [2.75, -0.081], [3.1416, -0.084]];
const LINE_HER = [[0, 0.084], [0.5, 0.08], [0.9, 0.056], [1.12, 0.022], [1.24, 0], [1.36, 0], [1.5, 0.014], [1.8, 0.012], [2.02, -0.036], [2.35, -0.068], [2.75, -0.079], [3.1416, -0.081]];
interface Cut {
  line: number[][]; /** How far the hair stands off the head: angle from the front with its sign, how far down from the crown, 0 to 1, and the height. */ thick: (a: number, down: number, y: number) => number;
  /** Below the brow, how the hair hangs instead of following the skull: [height, half depth, half width, middle]. */ hang?: number[][];
  /** Combed locks: how deep the grooves between them are, and how far they turn to one side on the way down. */ comb?: number; sweep?: number;
  /** Curls: how many, how wide and how high. */ curls?: [number, number, number]; /** How round the edge is, in radians of the head. */ round?: number;
}
/** Middles of curls spread evenly over a ball, but not in rows. */
function spots(count: number): THREE.Vector3[] {
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5, far = 1.5 / Math.sqrt(count);
  return Array.from({ length: count }, (_, i) => { const v = 1 - ((i + 0.5) / count) * 2, a = i * 2.39996, r = Math.sqrt(1 - v * v); return new THREE.Vector3(Math.cos(a) * r + rnd() * far, v + rnd() * far, Math.sin(a) * r + rnd() * far).normalize(); });
}
/** How high the curls stand at a point of the ball, 0 to 1: soft mounds that run into one another. */
const curled = (p: THREE.Vector3, at: THREE.Vector3[], wide: number): number => { let s = 0, top = 0; const w = 1 / (wide * wide); for (const q of at) { const d = p.distanceToSquared(q) * w; if (d < 5) { const e = Math.exp(-d * 2.6); s += e; top = Math.max(top, e); } } return clamp((top * top) / (s || 1), 0, 1) ** 0.7; };

function shell(cut: Cut, hat: string, n: number, fine: boolean, dye: RGB): THREE.BufferGeometry {
  const cols = fine ? (cut.curls ? 150 : 176) : 80, R = fine ? (cut.curls ? 46 : 30) : cut.curls ? 26 : 18, Y0 = 0.02, UP = 0.112, E = 2 / 2.6, pos: number[] = [], col: number[] = [], idx: number[] = [], hid = covers(hat), band = garment(hat, 'hat').cut === 'visor', TIP = cut.hang ? 3 : 0, rows = R + TIP + 1;
  const low = (cut.hang ?? [[Y0, 0.0955, 0.0775, -0.002], [-0.03, 0.09, 0.0738, 0.003], [-0.08, 0.071, 0.062, 0.016], [-0.112, 0.046, 0.044, 0.034]]).map((r) => [-r[0], r[1], r[2], r[3]]), at = cut.curls ? spots(cut.curls[0]) : [], ball = new THREE.Vector3(), round = cut.round ?? 0.3;
  // Closest together round the sideburns and over the ears, where the hairline turns quickest.
  const turns: number[] = [], dense = (a: number) => 1 + (cut.curls ? 1.2 : 2.4) * Math.exp(-(((Math.min(a, TAU - a) - (cut.hang ? 0.95 : 1.28)) / 0.26) ** 2)), N = 2880, sum = [0]; for (let i = 0; i < N; i++) sum.push(sum[i] + dense(((i + 0.5) / N) * TAU)); for (let c = 0, i = 0; c < cols; c++) { const want = (c / cols) * sum[N]; while (sum[i + 1] < want) i++; turns.push(((i + (want - sum[i]) / (sum[i + 1] - sum[i])) / N) * TAU); }
  for (const a of turns) {
    const side = Math.min(a, TAU - a), sign = a > Math.PI ? -1 : 1, yl = flow(cut.line, side, 1), end = yl < Y0 ? Math.PI / 2 + (Y0 - yl) * 10 : Math.acos(Math.min(1, ((yl - Y0) / UP) ** (1 / E))), hugs = !cut.hang || side < 0.8 ? 1 : 1 - smoothstep(0.8, 1, side);
    for (let j = 0; j < rows; j++) {
      const r = Math.min(j, R), tip = Math.max(0, j - R), p = (r / R) * end, dome = p < Math.PI / 2, y = dome ? Y0 + UP * Math.cos(p) ** E : Y0 - (p - Math.PI / 2) / 10, k = dome ? Math.sin(p) ** E : 1, rx = dome ? 0.0955 : flow(low, -y, 1), rz = (dome ? 0.0775 : flow(low, -y, 2)) * n, ox = dome ? -0.002 : flow(low, -y, 3);
      let nx = Math.cos(a) * k, nz = Math.sin(a) * k * 1.15, ny = dome ? ((y - Y0) / UP) * 0.85 : 0; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const edge = (1 - r / R) * end, down = r / R, fade = 1 - hugs * (1 - Math.sqrt(1 - (1 - clamp(edge / round, 0, 1)) ** 2)); let t = cut.thick(side * sign, down, y), rise = 1;
      if (cut.comb) { // locks of uneven width, running together at the crown
        const q = a + (cut.sweep ?? 0) * (1 - down) * smoothstep(0.1, 0.5, down), w = Math.abs(Math.sin(q * 8.5 + 0.55 * Math.sin(q * 3 + 1) + 0.4 * Math.sin(q * 5))); const seen = smoothstep(0.12, 0.55, down) * (cut.hang ? 1 - 0.55 * smoothstep(0.86, 1, down) : 1); rise = 1 - seen * (1 - w ** 0.55); t -= cut.comb * (1 - rise);
      }
      if (cut.curls) { if (dome) ball.set(Math.cos(a) * k, (y - Y0) / UP, Math.sin(a) * k).normalize(); else { const e = (y - Y0) / 0.092; ball.set(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)); } rise = curled(ball, at, cut.curls[1]); t += cut.curls[2] * (rise - 0.6); }
      // Under a hat it lies flat; under a visor only the band presses on it.
      const press = hid ? smoothstep(-0.034, 0.03, y) : band ? smoothstep(-0.034, 0.028, y) * (1 - smoothstep(0.066, 0.12, y)) : 0; t += (Math.min(t, 0.0032) - t) * press; t = t * fade - 0.0025 * (1 - fade);
      // Hanging hair ends in a clean edge as thick as it is, turned under.
      const under = (1 - hugs) * [0, 0.0022, 0.0075, 0.0085][tip], drop = (1 - hugs) * [0, 0.0032, 0.0034, -0.02][tip]; t -= under;
      pos.push(ox + Math.cos(a) * rx * k + nx * t, y + ny * t - drop, Math.sin(a) * rz * k + nz * t); const v = (0.74 + 0.26 * lerp(1, rise, 1 - press)) * (0.86 + 0.14 * clamp(edge / 0.35, 0, 1)) * (tip > 1 ? 0.6 : 1); col.push(dye[0] * v, dye[1] * v, dye[2] * v);
    }
  }
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows - 1; r++) { const i = c * rows + r, j = ((c + 1) % cols) * rows + r; if (r) idx.push(i, j, i + 1); idx.push(j, j + 1, i + 1); if (cut.hang) { if (r) idx.push(i, i + 1, j); idx.push(j, i + 1, j + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  if (cut.hang) return twoSided(g); g.computeVertexNormals(); const nor = g.attributes.normal; for (let c = 0; c < cols; c++) nor.setXYZ(c * rows, 0, 1, 0); return g;
}
/** Smooth shading on both faces of a thin sheet whose triangles come in matching pairs. */
function twoSided(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = g.attributes.position.array, k = g.attributes.color.array, all = g.index!.array, one = new Set<string>(), front: number[] = [], back: number[] = [], n = p.length / 3;
  for (let i = 0; i < all.length; i += 3) { const t = [all[i], all[i + 1], all[i + 2]], key = [...t].sort((x, y) => x - y).join(); if (one.has(key)) back.push(...t.map((v) => v + n)); else { one.add(key); front.push(...t); } }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute([...p, ...p], 3)); o.setAttribute('color', new THREE.Float32BufferAttribute([...k, ...k], 3)); o.setIndex([...front, ...back]); o.computeVertexNormals(); return o;
}
/** A hanging or coiled piece: rings down a line with grooves that wind round it. Rows are [y, half depth, half width, middle]. */
function rope(rows: number[][], dye: RGB, locks: number, wind: number, deep: number, cols = 36, steps = 30): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], idx: number[] = [], T = rows.map((r, i) => [i, ...r]);
  for (let i = 0; i <= steps; i++) { const at = (i / steps) * (rows.length - 1), y = flow(T, at, 1), rx = Math.max(0, flow(T, at, 2)), rz = Math.max(0, flow(T, at, 3)), ox = flow(T, at, 4); for (let c = 0; c < cols; c++) { const a = (c / cols) * TAU, w = Math.abs(Math.sin((a * locks) / 2 + (i / steps) * wind + 0.4 * Math.sin(a * 2))) ** 0.55, k = 1 - deep * (1 - w), v = 0.76 + 0.24 * w; pos.push(ox + Math.cos(a) * rx * k, y, Math.sin(a) * rz * k); col.push(dye[0] * v, dye[1] * v, dye[2] * v); if (i < steps) { const p = i * cols + c, q = i * cols + ((c + 1) % cols); idx.push(p, q, p + cols, q, q + cols, p + cols); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const smoothTop = (a: number, down: number) => Math.exp(-((a / 1.05) ** 2)) * smoothstep(0.1, 0.6, down);

export function hairOn(s: Sculpt, o: Outfit, c: RGB, n: number, fine: boolean): void {
  const hid = covers(o.hat), style = o.hairstyle, line = o.figure === 'female' ? LINE_HER : LINE_HIM; if (style === 'bald') return;
  const put = (cut: Omit<Cut, 'line'> & { line?: number[][] }, dye = c) => s.add(shell({ line, ...cut }, o.hat, n, fine, dye), null);
  if (style === 'buzz') put({ thick: () => 0.0036, round: 0.16 }, shade(c, 1.2));
  else if (style === 'short') put({ comb: 0.0021, sweep: 0.55, thick: (a, down, y) => 0.0074 + 0.0095 * smoothstep(0.03, 0.09, y) + 0.0045 * smoothTop(a - 0.35, down) });
  else if (style === 'swept') put({ comb: 0.0028, sweep: 0.75, thick: (a, down, y) => 0.0062 + 0.0085 * smoothstep(0.045, 0.095, y) + 0.021 * smoothTop(a - 0.25, down) * smoothstep(0.05, 0.09, y) });
  else if (style === 'curly') put({ curls: [105, 0.2, 0.0115], round: 0.34, thick: (_a, _d, y) => 0.0125 + 0.0095 * smoothstep(0.02, 0.09, y) });
  else if (style === 'afro') put({ curls: [300, 0.118, 0.0052], round: 0.62, thick: (a, down, y) => 0.013 + 0.038 * smoothstep(-0.06, 0.075, y) - 0.008 * Math.exp(-((a / 0.7) ** 2)) * smoothstep(0, 0.4, down) });
  else if (style === 'bob' || style === 'long') {
    const long = style === 'long', end = long ? -0.158 : -0.104, part = (a: number, down: number) => 0.0045 * smoothstep(0, 0.22, down) * Math.exp(-((a - 0.3) ** 2) / 0.02) * (1 - smoothstep(0.5, 1, down));
    put({ line: [[0, 0.086], [0.35, 0.08], [0.62, 0.062], [0.8, 0.03], [0.96, end * 0.55], [1.12, end + 0.012], [1.5, end], [3.1416, end - (long ? 0.014 : 0)]], comb: 0.0026, thick: (a, down, y) => 0.0108 + 0.0045 * smoothstep(0.05, 0.1, y) - part(a, down),
      hang: long ? [[0.02, 0.0955, 0.0775, -0.002], [-0.03, 0.0955, 0.081, -0.005], [-0.09, 0.094, 0.0815, -0.011], [-0.14, 0.088, 0.078, -0.019], [-0.18, 0.08, 0.071, -0.027]] : [[0.02, 0.0955, 0.0775, -0.002], [-0.03, 0.097, 0.0835, -0.005], [-0.07, 0.0965, 0.0845, -0.008], [-0.105, 0.087, 0.0755, -0.01]] });
  } else {
    put({ comb: 0.0017, thick: (a, down) => 0.0064 + 0.003 * smoothstep(1.6, 2.8, Math.abs(a)) * smoothstep(0, 0.4, down) });
    if (style === 'bun') { // a coil: on top of the back of the head, or low at the nape under a hat
      const g = rope([[-0.036, 0.001, 0.001, 0], [-0.031, 0.02, 0.02, 0], [-0.015, 0.0365, 0.0365, 0], [0.004, 0.0385, 0.0385, 0], [0.022, 0.029, 0.029, 0], [0.032, 0.013, 0.013, 0], [0.034, 0.001, 0.001, 0]], c, 7, 3.4, 0.1).scale(1, -1, 1); g.computeVertexNormals();
      s.add(g, null, hid ? [-0.108, -0.03, 0] : [-0.084, 0.113, 0], [0, 0, hid ? 1.75 : 0.62]);
    }
  }
}
/** Hair that hangs and swings on its own, from a root at the origin. */
export function tailOf(o: Outfit): Sculpt | null {
  const c = rgb(o.hair), band = shade(rgb(o.cap), 0.9), tie = (r: number, y: number, x: number, s: Sculpt) => s.add(new THREE.TorusGeometry(r, r * 0.38, 12, 28), band, [x, y, 0], [Math.PI / 2, 0, 0]);
  if (o.hairstyle === 'ponytail') return tie(0.0185, 0, -0.004, new Sculpt().add(rope([[0.02, 0.002, 0.002, 0.006], [0.012, 0.015, 0.016, 0.004], [0, 0.0185, 0.019, -0.004], [-0.03, 0.03, 0.032, -0.022], [-0.08, 0.037, 0.041, -0.035], [-0.15, 0.038, 0.044, -0.037], [-0.22, 0.031, 0.036, -0.029], [-0.285, 0.018, 0.021, -0.015], [-0.32, 0.001, 0.001, -0.004]], c, 9, 1.1, 0.09, 40, 36), null));
  if (o.hairstyle !== 'braid') return null; const s = new Sculpt().add(new THREE.SphereGeometry(0.026, 20, 14), c, [-0.002, 0, 0]);
  for (let i = 0; i < 10; i++) for (const k of [-1, 1]) { const w = 1 - i * 0.045; s.add(new THREE.SphereGeometry(0.0205, 16, 12), shade(c, 0.94 + (i % 2) * 0.08), [-0.02 - Math.sin(i * 0.32) * 0.007, -0.02 - i * 0.0275 - (k > 0 ? 0.0137 : 0), k * 0.0088 * w], [k * 0.62, 0, 0], [0.86 * w, 1.12, 0.78 * w]); }
  return tie(0.0098, -0.302, -0.02, s).add(rope([[-0.296, 0.008, 0.0085, -0.02], [-0.318, 0.0135, 0.015, -0.02], [-0.34, 0.009, 0.0105, -0.019], [-0.358, 0.0005, 0.0005, -0.018]], c, 5, 0.4, 0.1, 20, 10), null);
}
