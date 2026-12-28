/**
 * What a golf bag is sewn from. The body is one skin: a barrel with its pockets standing out of it, wearing a drawing of the whole
 * bag unrolled, in colour and in relief (panels, piping, zips, stitches, badges). The lip, the straps, the buckles and the legs are added to that.
 */
import * as THREE from 'three';
import { bagOf, makerOf, partsOf, type MakerId } from '../../shared/stuff';
import { Sculpt, rgb, shade, type RGB } from './body';
import { emblem, writeName } from './brand';
import { palm } from './coverArt';
import { Hide, hue, luma, mix, path } from './covers';
import type { P3 } from './soft';

const BLACK: RGB = [0.022, 0.023, 0.026], INSIDE: RGB = [0.007, 0.007, 0.008], STEEL: RGB = [0.46, 0.47, 0.5], BRASS: RGB = [0.62, 0.44, 0.17], TAU = Math.PI * 2;
export type Cut = 'staff' | 'stand' | 'club';
/** Leather with flaps and buckles, or cloth with sealed zips. */
type Way = 'saddle' | 'sport';
/** Height of the rim, and the radius at the top and the foot. */
export const SHAPES = { staff: { h: 0.74, top: 0.146, foot: 0.136 }, stand: { h: 0.72, top: 0.126, foot: 0.106 }, club: { h: 0.72, top: 0.134, foot: 0.12 } } as const;
const SADDLE: readonly MakerId[] = ['vassal', 'manner', 'hohma', 'eastslice', 'wilsown', 'tight', 'malbun', 'tacomo'], CUFF = 0.07, BOOT = 0.036;
const wayOf = (brand: MakerId | null): Way => (!brand || SADDLE.includes(brand) ? 'saddle' : 'sport');
/** One pocket. `s` is how far round from the front its middle is, `w` half its width, both in metres. */
interface Pocket { s: number; w: number; y0: number; y1: number; d: number; r: number; kind: 'zip' | 'flap' | 'long' | 'sleeve'; /** In the second colour, or worn over by the pattern. */ second?: boolean }
const girth = (cut: Cut) => (SHAPES[cut].top + SHAPES[cut].foot) / 2;
function pocketsOf(cut: Cut, way: Way): Pocket[] {
  const q = (girth(cut) * TAU) / 4, big = cut === 'staff', main = way === 'saddle' ? 'flap' : 'zip';
  if (big) return [{ s: 0, w: 0.094, y0: 0.052, y1: 0.31, d: 0.042, r: 0.03, kind: main }, { s: -q - 0.012, w: 0.074, y0: 0.06, y1: 0.585, d: 0.03, r: 0.034, kind: 'long', second: true }, { s: q + 0.012, w: 0.074, y0: 0.06, y1: 0.31, d: 0.032, r: 0.03, kind: 'long', second: true }, { s: q + 0.012, w: 0.062, y0: 0.35, y1: 0.55, d: 0.022, r: 0.024, kind: main, second: true }];
  return [{ s: 0, w: 0.076, y0: 0.05, y1: 0.27, d: 0.036, r: 0.03, kind: main }, { s: 0, w: 0.056, y0: 0.305, y1: 0.42, d: 0.02, r: 0.022, kind: 'zip', second: true }, { s: -q - 0.008, w: 0.058, y0: 0.055, y1: 0.52, d: 0.026, r: 0.03, kind: 'long', second: true }, { s: q + 0.008, w: 0.052, y0: 0.055, y1: 0.27, d: 0.026, r: 0.02, kind: 'sleeve', second: true }];
}
/** Inside a box with round corners: how deep in, below zero outside. */
const within = (x: number, y: number, w: number, h: number, r: number): number => { const a = Math.abs(x) - w + r, b = Math.abs(y) - h + r; return r - Math.min(Math.max(a, b), 0) - Math.hypot(Math.max(a, 0), Math.max(b, 0)); };
const roll = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : Math.sqrt(1 - (1 - t) ** 2)), ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
/** A round bag is a pipe: this one is a little square in the shoulders. */
const square = (a: number) => 0.985 * (Math.abs(Math.cos(a)) ** 2.4 + Math.abs(Math.sin(a)) ** 2.4) ** (-1 / 2.4);
const flapOf = (p: Pocket) => ({ y: p.y1 - (p.y1 - p.y0) * 0.21, h: (p.y1 - p.y0) * 0.21 + 0.004, w: p.w + 0.003 });

/** How far the skin stands from the middle, that way round and that high. */
function outline(cut: Cut, way: Way): (a: number, y: number) => number {
  const { h, top, foot } = SHAPES[cut], R = girth(cut), all = pocketsOf(cut, way);
  return (a, y) => {
    const s = a * R; let out = 0;
    for (const p of all) {
      let x = s - p.s; if (x > Math.PI * R) x -= TAU * R; if (x < -Math.PI * R) x += TAU * R; if (Math.abs(x) > p.w + 0.01) continue; const m = (p.y0 + p.y1) / 2, k = within(x, y - m, p.w, (p.y1 - p.y0) / 2, p.r); let d = p.d * roll(k / 0.02) * (0.86 + 0.14 * ease(k / 0.055));
      if (p.kind === 'flap') { const f = flapOf(p); d += 0.0065 * roll(within(x, y - f.y, f.w, f.h, 0.018) / 0.005); }
      if (p.kind === 'sleeve') d += 0.004 * roll((k - 0.001) / 0.004) * ease((y - p.y1 + 0.03) / 0.004);
      out = Math.max(out, d);
    }
    const slack = 0.0011 * Math.sin(y * 46 + Math.sin(a * 3 + 1) * 1.7) * ease((y - 0.05) / 0.1) * ease((h - CUFF - y) / 0.1);
    return (foot + (top - foot) * ease(y / h)) * square(a) + out + slack + 0.0055 * ease((BOOT - y) / 0.005) + 0.0075 * ease((y - h + CUFF) / 0.005) + 0.003 * ease((y - h + 0.03) / 0.03);
  };
}
const at = (r: number, a: number, y: number): P3 => [r * Math.sin(a), y, r * Math.cos(a)];
/** A skin stretched over P(u, v), smooth to the last point. It faces the way u crosses v. */
function skin(P: (u: number, v: number) => P3, across: number | number[], along: number | number[]): THREE.BufferGeometry {
  const even = (k: number | number[]) => (typeof k === 'number' ? Array.from({ length: k + 1 }, (_, i) => i / k) : k), us = even(across), vs = even(along), nu = us.length - 1, nv = vs.length - 1;
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], e = 1e-3;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = us[i], v = vs[j], p = P(u, v), a = P(u - e, v), b = P(u + e, v), c = P(u, Math.max(0, v - e)), d = P(u, Math.min(1, v + e)), x = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], y = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
    const n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], l = Math.hypot(n[0], n[1], n[2]) || 1; pos.push(...p); nor.push(n[0] / l, n[1] / l, n[2] / l); uv.push(u, v);
    if (i < nu && j < nv) { const o = j * (nu + 1) + i; idx.push(o, o + 1, o + nu + 2, o, o + nu + 2, o + nu + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
/** A padded band along a line, as wide as `w` says, lying flat against whatever faces `side`. */
function band(pts: P3[], w: (t: number) => number, thick: (t: number) => number, side: P3, n = 34, m = 16): THREE.BufferGeometry {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal'), W = new THREE.Vector3(...side).normalize(), T = new THREE.Vector3(), N = new THREE.Vector3(), C = new THREE.Vector3();
  return skin((v, u) => { const t = Math.min(1, Math.max(0, u)), f = -v * TAU; c.getPoint(t, C); c.getTangent(t, T); N.crossVectors(W, T).normalize(); const p = (x: number) => Math.sign(x) * Math.abs(x) ** 0.6, close = Math.min(1, t * 60 + 0.02, (1 - t) * 60 + 0.02), a = (p(Math.cos(f)) * w(t) * close) / 2, b = (p(Math.sin(f)) * thick(t) * close) / 2; return [C.x + W.x * a + N.x * b, C.y + W.y * a + N.y * b, C.z + W.z * a + N.z * b]; }, m, n);
}

// ---------------------------------------------------------------- the drawing on it
type Paint = (g: CanvasRenderingContext2D, W: number, H: number, accent: string, ink: string, big: boolean) => void;
const PATTERN: Partial<Record<MakerId, Paint>> = {
  // Contrast panels down the sides, stitched.
  tailor: (g, W, H, accent, ink) => { g.fillStyle = ink; for (const x of [0.06, 0.7]) g.fillRect(W * x, 0, W * 0.24, H); g.globalCompositeOperation = 'multiply'; g.globalCompositeOperation = 'source-over'; g.fillStyle = accent; for (const x of [0.06, 0.29, 0.7, 0.93]) g.fillRect(W * x, 0, 7, H); g.strokeStyle = accent; g.setLineDash([9, 7]); g.lineWidth = 2; for (const x of [0.08, 0.275, 0.72, 0.915]) { g.beginPath(); g.moveTo(W * x + 4, 0); g.lineTo(W * x + 4, H); g.stroke(); } g.setLineDash([]); },
  // Chevrons rising from the foot.
  pong: (g, W, H, accent, ink) => { g.lineJoin = 'miter'; for (const [y, w, c] of [[0.98, 34, accent], [0.84, 12, ink], [0.76, 5, accent]] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (let i = 0; i <= 6; i++) { const x = (i / 6) * W, d = i % 2 ? 0 : H * 0.17; if (i) g.lineTo(x, H * y - H * 0.17 + d); else g.moveTo(x, H * y - H * 0.17 + d); } g.stroke(); } },
  // Pinstripes and one red band under the rim.
  tight: (g, W, H, accent, ink) => { g.globalAlpha = 0.3; g.fillStyle = ink; for (let x = 0; x < W; x += 32) if (Math.abs(x - W / 2) > 90) g.fillRect(x, 0, 2, H); g.globalAlpha = 1; g.fillStyle = accent; g.fillRect(0, 0, W, 20); g.fillRect(0, H - 34, W, 10); },
  // A gold line of hills under a wide sky.
  faraway: (g, W, H, accent, ink, big) => { const f = g.createLinearGradient(0, H, 0, H * 0.35); f.addColorStop(0, '#2a5688'); f.addColorStop(1, 'rgba(42,86,136,0)'); g.fillStyle = f; g.fillRect(0, 0, W, H); g.strokeStyle = accent; for (const [w, d] of [[14, 0], [4, 24], [2, 40]]) { g.lineWidth = w; g.beginPath(); for (let i = 0; i <= 64; i++) { const x = (i / 64) * W, y = H * 0.86 - d - Math.sin((i / 64) * Math.PI * 4) * H * 0.05; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); } if (!big) { g.fillStyle = ink; g.fillRect(0, 0, W, 6); } },
  // Scales, thinning out toward the rim.
  komodo: (g, W, H, accent) => { const s = 32; for (let j = 0; j < 12; j++) for (let i = -1; i <= W / s; i++) { const x = i * s + (j % 2) * (s / 2), y = H - j * 26; g.globalAlpha = Math.max(0, 0.95 - j * 0.085) * (Math.abs(x + s / 2 - W / 2) < 60 ? 0.3 : 1); g.fillStyle = accent; g.beginPath(); g.moveTo(x + 2, y); g.quadraticCurveTo(x + 3, y - 22, x + s / 2, y - 32); g.quadraticCurveTo(x + s - 3, y - 22, x + s - 2, y); g.closePath(); g.fill(); } g.globalAlpha = 1; },
  // Rings spreading on still water.
  mizumi: (g, W, H, accent, ink) => { g.lineWidth = 3; for (const x of [0.2, 0.8]) for (let r = 1; r < 9; r++) { g.globalAlpha = 0.85 - r * 0.09; g.strokeStyle = r % 3 ? accent : ink; g.beginPath(); g.ellipse(W * x, H * 0.74, r * 21, r * 11, 0, 0, 7); g.stroke(); } g.globalAlpha = 1; g.fillStyle = accent; g.fillRect(0, 0, W, 9); },
  // Sashes from the shoulder to the foot.
  wilsown: (g, W, H, accent, ink) => { for (const x of [0.02, 0.52]) for (const [d, w, c] of [[0, 46, ink], [66, 16, accent], [96, 6, ink]] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(W * x + d + 230, -20); g.lineTo(W * x + d, H + 20); g.stroke(); } },
  // Woven bands, as on a blanket.
  tacomo: (g, W, H, accent, ink) => { const zig = (y: number, h: number, n: number, c: string) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, y); for (let i = 0; i <= n * 2; i++) g.lineTo((i / (n * 2)) * W, y + (i % 2 ? h : 0)); g.lineTo(W, y + h + 9); for (let i = n * 2; i >= 0; i--) g.lineTo((i / (n * 2)) * W, y + (i % 2 ? h : 0) + 13); g.closePath(); g.fill(); }; for (const [y, c] of [[0.5, ink], [0.56, accent], [0.62, ink]] as const) zig(H * y, 20, 16, c); g.fillStyle = accent; for (let i = 0; i < 24; i++) { const x = ((i + 0.5) / 24) * W, y = H * 0.78; g.beginPath(); g.moveTo(x, y - 15); g.lineTo(x + 11, y); g.lineTo(x, y + 15); g.lineTo(x - 11, y); g.fill(); } g.fillStyle = ink; g.fillRect(0, H * 0.84, W, 6); g.fillRect(0, H * 0.715, W, 6); },
  // Mown stripes.
  cleave: (g, W, H, accent, ink) => { for (let i = 0; i < 16; i += 2) { g.globalAlpha = 0.2; g.fillStyle = ink; g.beginPath(); g.moveTo((i / 16) * W, H * 0.45); g.lineTo(((i + 1) / 16) * W, H * 0.45); g.lineTo(((i + 1) / 16) * W, H); g.lineTo((i / 16) * W, H); g.fill(); } g.globalAlpha = 1; g.fillStyle = accent; g.fillRect(0, H * 0.45 - 12, W, 12); g.fillRect(0, H * 0.45 - 22, W, 4); },
  // One big star, cut by the seams.
  shrixon: (g, W, H, accent, ink) => { const star = (x: number, y: number, r: number) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, q = i % 2 ? r * 0.42 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); }; for (const x of [0.2, 0.8]) { g.fillStyle = accent; star(W * x, H * 0.66, 118); g.fill(); g.strokeStyle = ink; g.lineWidth = 5; star(W * x, H * 0.66, 142); g.stroke(); } g.fillStyle = ink; g.fillRect(0, 0, W, 8); },
  // Honeycomb, fading upward.
  pxxl: (g, W, H, accent, ink) => { const s = 24; g.lineWidth = 2.5; for (let j = 0; j < 14; j++) for (let i = 0; i <= W / (s * 1.732); i++) { const x = i * s * 1.7455 + (j % 2) * s * 0.866, y = H - j * s * 1.5, o = 0.95 - j * 0.085; if (o <= 0) continue; g.globalAlpha = o; g.beginPath(); for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + Math.PI / 6; g.lineTo(x + Math.cos(a) * s * 0.9, y + Math.sin(a) * s * 0.9); } g.closePath(); if ((i * 7 + j * 5) % 11 === 0) { g.fillStyle = accent; g.fill(); } g.strokeStyle = ink; g.stroke(); } g.globalAlpha = 1; },
  // Waves of fans.
  hohma: (g, W, H, accent, ink) => { const r = 32; g.lineWidth = 2.5; for (let j = 0; j < 9; j++) for (let i = 0; i <= W / (r * 2); i++) { const x = i * r * 2 + (j % 2) * r, y = H - 128 + j * 16; for (const [k, c] of [[1, accent], [0.68, ink], [0.36, accent]] as const) { g.strokeStyle = c; g.beginPath(); g.arc(x, y, r * k, Math.PI, 0); g.stroke(); } } g.fillStyle = accent; g.fillRect(0, H * 0.7 - 6, W, 4); g.fillRect(0, 0, W, 12); },
  // Little faces, scattered as if thrown.
  malbun: (g, W, H, accent, ink, big) => { let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let j = 0; j < 6; j++) for (let i = 0; i < 9; i++) { const x = ((i + (j % 2) / 2 + 0.25) / 9) * W, y = H * 0.1 + j * 84; if (Math.abs(x - W / 2) < 110 && y < H * (big ? 0.62 : 0.36)) continue; g.save(); g.translate(x, y); g.rotate((r() - 0.5) * 0.9); emblem(g, 'malbun', 0, 0, 50, (i + j) % 2 ? accent : ink); g.restore(); } },
  // Quarters of a ball, each its own colour.
  jfour: (g, W, H, accent, ink) => { const R = 128; for (const x of [0.19, 0.81]) { const c = [accent, ink, accent, ink]; c.forEach((k, i) => { g.fillStyle = k; g.beginPath(); g.moveTo(W * x, H * 0.62); g.arc(W * x, H * 0.62, R, (i * Math.PI) / 2, ((i + 1) * Math.PI) / 2); g.fill(); }); } g.fillStyle = accent; g.fillRect(0, 0, W, 14); g.fillStyle = ink; g.fillRect(0, H - 40, W, 14); },
  // Three stripes that will not run straight.
  gudgud: (g, W, H, accent, ink) => { for (const [d, w, c] of [[0, 34, accent], [42, 22, ink], [74, 12, accent]] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (let i = 0; i <= 96; i++) { const x = (i / 96) * W, y = H * 0.62 + d + Math.sin((i / 96) * Math.PI * 4) * H * 0.115; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); } },
  // Argyle.
  manner: (g, W, H, accent, ink) => { const w = W / 10, h = 104; for (let j = 0; j < 4; j++) for (let i = 0; i < 10; i++) { const x = (i + 0.5) * w, y = H * 0.4 + j * h * 0.5 + (i % 2) * 0; if ((i + j) % 2) continue; g.fillStyle = (j + (i >> 1)) % 2 ? accent : ink; g.globalAlpha = 0.85; g.beginPath(); g.moveTo(x, y - h / 2); g.lineTo(x + w / 2 + 14, y); g.lineTo(x, y + h / 2); g.lineTo(x - w / 2 - 14, y); g.fill(); } g.globalAlpha = 1; g.strokeStyle = accent; g.lineWidth = 1.5; g.setLineDash([6, 5]); for (let i = -4; i < 14; i++) for (const k of [-1, 1]) { g.beginPath(); g.moveTo(i * w, H * 0.3); g.lineTo(i * w + k * H * 0.98, H * 1.0); g.stroke(); } g.setLineDash([]); },
  // Facets, like cut slate.
  greysome: (g, W, H, accent, ink) => { let s = 23; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, n = 12, m = 8, at = Array.from({ length: (n + 1) * (m + 1) }, (_, k) => { const i = k % (n + 1), j = Math.floor(k / (n + 1)), e = i === 0 || i === n; return [((i + (e ? 0 : (r() - 0.5) * 0.7)) / n) * W, H * 0.36 + ((j + (r() - 0.5) * 0.6) / m) * H * 0.68]; }); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) for (const t of [[0, 1, n + 1], [1, n + 2, n + 1]]) { const q = t.map((k) => at[j * (n + 1) + i + k]), o = r(); g.fillStyle = o > 0.86 ? accent : ink; g.globalAlpha = (o > 0.86 ? 0.9 : 0.06 + o * 0.42) * Math.min(1, (j + 1) / 3); g.beginPath(); q.forEach(([x, y]) => g.lineTo(x, y)); g.fill(); } g.globalAlpha = 1; },
  // Varsity hoops over a chequered foot.
  eastslice: (g, W, H, accent, ink, big) => { const d = big ? 0.12 : 0; for (const [y, h, c] of [[0.42, 34, accent], [0.5, 10, ink], [0.535, 34, accent]] as const) { g.fillStyle = c; g.fillRect(0, H * (y + d), W, h); } const s = 32; for (let j = 0; j < 4; j++) for (let i = 0; i < W / s; i++) { g.fillStyle = (i + j) % 2 ? ink : accent; if ((i + j) % 2) g.fillRect(i * s, H - (j + 1) * s, s, s); } },
  // Quilted, with a leather band.
  vassal: (g, W, H, accent, ink, big) => { const top = H * (big ? 0.57 : 0.4); g.strokeStyle = ink; g.globalAlpha = 0.42; g.lineWidth = 2.5; for (let i = -12; i < 24; i++) for (const k of [-1, 1]) { g.beginPath(); g.moveTo(i * 48, top); g.lineTo(i * 48 + k * (H - top), H); g.stroke(); } g.globalAlpha = 1; g.fillStyle = accent; g.fillRect(0, top - 30, W, 30); g.fillRect(0, 0, W, 16); g.strokeStyle = ink; g.lineWidth = 1.5; g.setLineDash([7, 6]); for (const y of [25, 5]) { g.beginPath(); g.moveTo(0, top - y); g.lineTo(W, top - y); g.stroke(); } g.setLineDash([]); },
  // Something pale rising from the foot.
  ghosted: (g, W, H, accent, ink) => { const f = g.createLinearGradient(0, H, 0, H * 0.4); f.addColorStop(0, ink); f.addColorStop(1, ink + '00'); g.globalAlpha = 0.5; g.fillStyle = f; g.fillRect(0, H * 0.4, W, H * 0.6); g.globalAlpha = 1; for (const [x, y, s, c] of [[0.17, 0.7, 170, accent], [0.83, 0.7, 170, accent], [0.33, 0.86, 74, ink], [0.67, 0.86, 74, ink], [0.02, 0.86, 74, ink], [0.98, 0.86, 74, ink]] as const) emblem(g, 'ghosted', W * x, H * y, s, c); },
};

export interface Colours { panel: string | null; trim: string }
/** Trying on every colour there is should not fill the memory. What is let go is simply sent to the graphics card again if it is still in use. */
export function keep<T>(all: Map<string, T>, key: string, one: T, drop: (o: T) => void, most = 40): void { if (all.size >= most) { const [k, o] = all.entries().next().value!; drop(o); all.delete(k); } all.set(key, one); }
const PX = 1700, cloths = new Map<string, THREE.MeshStandardMaterial>();
const INKS = (c: string) => (luma(c) > 135 ? '#17191d' : '#eceef0');
/** The bag unrolled: its front is in the middle, the rim along the top. */
export function cloth(id: string | undefined, look: Colours, fine: boolean): THREE.MeshStandardMaterial {
  const key = `${id}${look.panel}${look.trim}${fine}`, had = cloths.get(key); if (had) return had; const p = partsOf(id), b = p && bagOf(p.style), cut: Cut = b?.cut ?? 'club', brand = b?.brand ?? null, way = wayOf(brand), { h } = SHAPES[cut], W = Math.round(girth(cut) * TAU * PX), H = Math.round(h * PX), base = p?.colour ?? CLUB.base;
  const ink = INKS(base), made = brand ? (luma(base) < 60 ? hue(base, 0.13) : hue(base, -0.24)) : CLUB.second, second = look.panel ?? made, trim = look.trim, own = new Hide(W, H, fine ? 0.85 : 0.42), { c, b: rel } = own, all = pocketsOf(cut, way), Y = (y: number) => H - y * PX, leather = way === 'saddle';
  /** Drawn in colour, and standing out a little. */
  const sew = (f: (g: CanvasRenderingContext2D, col: string) => void, col: string) => { c.save(); c.translate(2, 3); c.globalAlpha = 0.3; f(c, '#000000'); c.restore(); f(c, col); f(rel, '#c2c2c2'); };
  const box = (q: Pocket, x0: number, inset: number, y0 = q.y0, y1 = q.y1, w = q.w, r = q.r) => path((t) => t.roundRect(x0 - (w - inset) * PX, Y(y1 - inset), (w - inset) * 2 * PX, (y1 - y0 - inset * 2) * PX, Math.max(2, (r - inset * 0.6) * PX)));
  const zip = (t: Path2D) => { c.lineCap = rel.lineCap = 'round'; for (const [w, col, up] of [[25, 'rgba(0,0,0,.35)', '#5c5c5c'], [19, '#131417', '#8a8a8a'], [6, leather ? '#c9a45c' : '#aab0b6', '#d8d8d8']] as const) { c.strokeStyle = col; c.lineWidth = w; c.stroke(t); rel.strokeStyle = up; rel.lineWidth = w; rel.stroke(t); } for (const g of [c, rel]) { g.lineCap = 'butt'; g.setLineDash([3, 4]); g.strokeStyle = g === c ? 'rgba(0,0,0,.55)' : '#6a6a6a'; g.lineWidth = 7; g.stroke(t); g.setLineDash([]); } };
  const draw = () => {
    c.fillStyle = base; c.fillRect(0, 0, W, H); rel.fillStyle = '#808080'; rel.fillRect(0, 0, W, H); if (fine) { if (leather) own.grain(); else { rel.fillStyle = 'rgba(0,0,0,.16)'; for (let y = 0; y < H; y += 6) for (let x = (y / 6) % 2 ? 3 : 0; x < W; x += 6) rel.fillRect(x, y, 3, 3); } }
    if (brand) { const big = cut === 'staff'; c.save(); c.scale(W / 768, H / 512); PATTERN[brand]?.(c, 768, 512, trim, look.panel ?? ink, big); c.restore(); rel.save(); rel.globalAlpha = 0.4; rel.scale(W / 768, H / 512); if (brand !== 'faraway' && brand !== 'ghosted') PATTERN[brand]?.(rel, 768, 512, '#a8a8a8', '#a0a0a0', big); rel.restore(); }
    // Seams from the foot to the cuff, piped.
    const f = all[0], seam = f.w + (cut === 'staff' ? 0.026 : 0.022); for (const x of [-seam, seam]) { const t = path((q) => { q.moveTo(W / 2 + x * PX, 0); q.lineTo(W / 2 + x * PX, H); }); own.piping(t, leather ? hue(trim, -0.08) : second, 7); }
    for (const q of all) for (const turn of [-W, 0, W]) {
      const x = W / 2 + q.s * PX + turn; if (x < -q.w * PX * 1.4 || x > W + q.w * PX * 1.4) continue; const whole = box(q, x, 0);
      // It throws a soft shadow round its foot, where it is sewn on.
      c.save(); c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 26; c.shadowOffsetY = 6; c.fillStyle = q.second ? second : base; const face = path((t) => { t.rect(x - q.w * PX * 2, Y(q.y1) - 80, q.w * PX * 4, (q.y1 - q.y0) * PX + 160); t.addPath(whole); }); c.clip(face, 'evenodd'); c.fill(whole); c.restore();
      if (q.second) { c.fillStyle = second; c.fill(whole); }
      c.save(); c.clip(whole); const g = c.createLinearGradient(0, Y(q.y1), 0, Y(q.y0)); g.addColorStop(0, 'rgba(255,255,255,.07)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.2)'); c.fillStyle = g; c.fill(whole); c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 9; c.stroke(whole); c.restore();
      own.piping(box(q, x, 0.0085), trim, 8);
      if (q.kind === 'flap') {
        const l = flapOf(q), lid = box(q, x, 0, l.y - l.h, l.y + l.h, l.w, 0.018); c.save(); c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 16; c.shadowOffsetY = 8; c.fillStyle = q.second ? second : base; c.fill(lid); c.restore(); c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 3; c.stroke(lid); own.stitch(box(q, x, 0.007, l.y - l.h, l.y + l.h, l.w, 0.018), trim, 3);
        for (const d of q.w > 0.07 ? [-0.5, 0.5] : [0]) { const sx = x + d * q.w * PX, tongue = path((t) => t.roundRect(sx - 15, Y(l.y + l.h * 0.55), 30, (l.h * 1.55 + 0.03) * PX, 12)); c.save(); c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 8; c.fillStyle = hue(trim, -0.18); c.fill(tongue); c.restore(); rel.fillStyle = '#a4a4a4'; rel.fill(tongue); own.stitch(path((t) => t.roundRect(sx - 10, Y(l.y + l.h * 0.55) + 5, 20, (l.h * 1.55 + 0.03) * PX - 10, 9)), mix(trim, '#ffffff', 0.45), 2); }
      } else if (q.kind === 'sleeve') { c.save(); c.clip(whole); c.fillStyle = 'rgba(0,0,0,.22)'; for (let j = 0; j < (q.y1 - q.y0) * PX; j += 9) for (let i = -q.w * PX; i < q.w * PX; i += 9) c.fillRect(x + i + ((j / 9) % 2) * 4.5, Y(q.y1) + j, 4.5, 4.5); c.fillStyle = trim; c.fillRect(x - q.w * PX, Y(q.y1), q.w * PX * 2, 0.026 * PX); c.restore(); own.stitch(path((t) => { t.moveTo(x - q.w * PX, Y(q.y1 - 0.022)); t.lineTo(x + q.w * PX, Y(q.y1 - 0.022)); }), INKS(trim), 2.5); }
      else { const w = q.w * PX, r = 34; zip(q.kind === 'long' ? path((t) => { const left = x + (q.s < 0 ? w - 44 : 44 - w), dir = q.s < 0 ? -1 : 1; t.moveTo(left, Y(q.y0 + 0.05)); t.lineTo(left, Y(q.y1 - 0.026) + r); t.quadraticCurveTo(left, Y(q.y1 - 0.026), left + dir * r, Y(q.y1 - 0.026)); t.lineTo(left + dir * (w * 1.2), Y(q.y1 - 0.026)); }) : path((t) => { const y = Y(q.y1 - 0.028); const low = (q.y1 - q.y0) * PX * 0.2, k = Math.min(low, r * 1.2); t.moveTo(x - w + 44, y + low); t.lineTo(x - w + 44, y + k); t.quadraticCurveTo(x - w + 44, y, x - w + 44 + k, y); t.lineTo(x + w - 44 - k, y); t.quadraticCurveTo(x + w - 44, y, x + w - 44, y + k); t.lineTo(x + w - 44, y + low); })); own.stitch(box(q, x, 0.0145), mix(q.second ? second : base, INKS(q.second ? second : base), 0.42), 2.5); }
    }
    // Whose it is: on the ball pocket, up the front or across the shoulder, on the long pocket, and round the cuff.
    const name = brand ? makerOf(brand).name : 'Palmera', put = (g: CanvasRenderingContext2D, col: string, x: number, y: number, size: number, wide: number) => { if (brand) writeName(g, brand, name, x, y, size, col, wide); else { g.font = `400 ${size}px Marcellus, serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = col; g.fillText(name, x, y, wide); } };
    /** What is drawn on a pocket is stretched by how far it stands out, so it is drawn that much narrower. */ const flat = (x: number, d: number, f: () => void) => { const k = girth(cut) / (girth(cut) + d); for (const g of [c, rel]) { g.save(); g.translate(x, 0); g.scale(k, 1); g.translate(-x, 0); } f(); for (const g of [c, rel]) g.restore(); };
    const patch = (x: number, y: number, r: number, on: string) => { const o = path((t) => t.arc(x, y, r, 0, 7)); c.save(); c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 10; c.fillStyle = on; c.fill(o); c.restore(); rel.fillStyle = '#aaaaaa'; rel.fill(o); own.stitch(path((t) => t.arc(x, y, r - 8, 0, 7)), mix(on, INKS(on), 0.55), 3); if (brand) sew((g, col) => emblem(g, brand, x, y, r * 1.12, col), INKS(on)); else { for (const [g, k] of [[c, 0.0072], [rel, 0]] as const) if (k) { g.save(); g.translate(x, y + r * 0.02); g.scale(r * k, r * k); palm(g, { base: on, ink: on, back: on }); g.restore(); } } };
    const fy = f.y0 + (f.y1 - f.y0) * (f.kind === 'flap' ? 0.3 : 0.45); flat(W / 2, f.d, () => patch(W / 2, Y(fy), (cut === 'staff' ? 0.05 : 0.042) * PX, leather ? (brand ? trim : '#efe7d4') : second));
    if (cut === 'staff') { const y0 = f.y1 + 0.03, y1 = h - CUFF - 0.056, plate = path((t) => t.roundRect(W / 2 - 0.047 * PX, Y(y1), 0.094 * PX, (y1 - y0) * PX, 40)); c.save(); c.shadowColor = 'rgba(0,0,0,.4)'; c.shadowBlur = 10; c.fillStyle = base; c.fill(plate); c.restore(); own.stitch(path((t) => t.roundRect(W / 2 - 0.041 * PX, Y(y1 - 0.006), 0.082 * PX, (y1 - y0 - 0.012) * PX, 32)), trim, 3); sew((g, col) => { g.save(); g.translate(W / 2, Y((y0 + y1) / 2)); g.rotate(-Math.PI / 2); put(g, col, 0, 0, 108, (y1 - y0 - 0.05) * PX); g.restore(); }, ink); }
    else sew((g, col) => put(g, col, W / 2, Y(cut === 'club' ? 0.53 : 0.535), 84, 0.2 * PX), ink);
    if (brand) { const l = all.find((q) => q.kind === 'long')!; const x = W / 2 + l.s * PX; flat(x, l.d, () => sew((g, col) => emblem(g, brand, x, Y((l.y0 + l.y1) / 2), 0.085 * PX, col), INKS(second))); }
    // The cuff: a moulded band with the name running round it.
    const cy = Y(h - CUFF); c.fillStyle = trim; c.fillRect(0, 0, W, cy); const shine = c.createLinearGradient(0, 0, 0, cy); shine.addColorStop(0, 'rgba(255,255,255,.12)'); shine.addColorStop(1, 'rgba(0,0,0,.2)'); c.fillStyle = shine; c.fillRect(0, 0, W, cy); rel.fillStyle = '#8a8a8a'; rel.fillRect(0, 0, W, cy); c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(0, cy, W, 7); for (const y of [15, cy - 14]) own.stitch(path((t) => { t.moveTo(-4, y); t.lineTo(W + 4, y); }), mix(trim, INKS(trim), 0.5), 3);
    for (const turn of cut === 'staff' ? [-126, -62, 62, 126] : [-180, -84, 84, 180]) sew((g, col) => put(g, col, (0.5 + turn / 360) * W, cy * 0.52, 40, W * 0.125), INKS(trim));
    // And the boot, ribbed rubber.
    const by = Y(BOOT); c.fillStyle = '#121316'; c.fillRect(0, by, W, H - by); rel.fillStyle = '#777777'; rel.fillRect(0, by, W, H - by); rel.fillStyle = '#d0d0d0'; for (let x = 0; x < W; x += 26) rel.fillRect(x, by + 14, 13, H - by); c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(0, by - 6, W, 6);
  };
  draw(); const m = own.done(); m.roughness = leather ? 0.5 : 0.66; m.envMapIntensity = 0.7; void document.fonts.ready.then(() => { draw(); m.map!.needsUpdate = m.bumpMap!.needsUpdate = true; });
  keep(cloths, key, m, (o) => { o.map?.dispose(); o.bumpMap?.dispose(); o.dispose(); }, 16); return m;
}
/** The club's own bag, the one everybody starts with. */
export const CLUB = { base: '#14382c', second: '#0f2a21', trim: '#b08a55' };

const bodies = new Map<string, THREE.BufferGeometry>(), sewn = new Map<string, THREE.BufferGeometry>();
/** The skin of the bag. All of one cut and kind share it. */
export function bodyOf(cut: Cut, brand: MakerId | null, fine: boolean): THREE.BufferGeometry {
  const way = wayOf(brand), key = `${cut}${way}${fine}`, had = bodies.get(key); if (had) return had; const r = outline(cut, way), { h } = SHAPES[cut];
  // Rows and columns stand close together where a pocket rises, so its edges are clean, and far apart on the flat.
  const all = pocketsOf(cut, way), G = girth(cut) * TAU, near = fine ? [-0.003, -0.0005, 0.0008, 0.0022, 0.004, 0.0065, 0.01, 0.0145, 0.021, 0.03] : [-0.002, 0.0006, 0.004, 0.011, 0.022], lines = (own: number[], span: number, gap: number) => { const l = [...new Set([0, span, ...own.filter((v) => v > 0 && v < span)])].sort((a, b) => a - b), out: number[] = []; l.forEach((v, i) => { if (i && i < l.length - 1 && v - out[out.length - 1] < 0.0005) return; if (i) { const from = out[out.length - 1], n = Math.ceil((v - from) / gap); for (let k = 1; k < n; k++) out.push(from + ((v - from) * k) / n); } out.push(v); }); return out.map((v) => v / span); };
  const round = lines(all.flatMap((p) => near.flatMap((d) => [p.s - p.w + d, p.s + p.w - d])).map((s) => (s + G * 1.5) % G), G, fine ? 0.0085 : 0.021), up = lines([...all.flatMap((p) => [...near.flatMap((d) => [p.y0 + d, p.y1 - d]), ...(p.kind === 'flap' ? [-0.0005, 0.001, 0.003, 0.0055] : []).map((d) => flapOf(p).y - flapOf(p).h + d)]), ...[0, 0.0025, 0.005].flatMap((d) => [BOOT - d, h - CUFF + d])], h, fine ? 0.0085 : 0.026);
  const g = skin((u, v) => { const a = (u - 0.5) * TAU, y = v * h; return at(r(a, y), a, y); }, round, up); bodies.set(key, g); return g;
}
/** Everything else that is sewn, riveted or moulded on. */
export function fittings(cut: Cut, brand: MakerId | null, base: string, look: Colours, fine: boolean): THREE.BufferGeometry {
  const key = `${cut}${brand}${base}${look.panel}${look.trim}${fine}`, had = sewn.get(key); if (had) return had; const way = wayOf(brand), saddle = way === 'saddle', { h, top, foot } = SHAPES[cut], s = new Sculpt(), r = outline(cut, way), trim = rgb(look.trim), second = rgb(look.panel ?? (brand ? (luma(base) < 60 ? hue(base, 0.13) : hue(base, -0.24)) : CLUB.second)), metal = saddle ? BRASS : STEEL, n = fine ? 1 : 0.55, N = (k: number) => Math.max(5, Math.round(k * n)), R = (a: number) => r(a, h);
  // The lip rolls over the rim and down inside; padded bars keep the clubs apart.
  const LIP: [number, number][] = [[0.0002, -0.001], [0.0012, 0.006], [-0.004, 0.0115], [-0.012, 0.0115], [-0.0185, 0.006], [-0.02, -0.006], [-0.02, -0.02]], lip = new THREE.CatmullRomCurve3(LIP.map(([x, y]) => new THREE.Vector3(x, y, 0)));
  const lined = saddle ? shade(trim, 0.8) : BLACK; s.add(skin((u, v) => { const a = u * TAU, q = lip.getPoint(Math.min(1, Math.max(0, v))); return at(R(a) + q.x, a, h + q.y); }, N(72), N(12)), lined).add(skin((u, v) => { const a = u * TAU; return at(R(a) - 0.02, a, h - 0.02 - v * 0.12); }, N(48), 1), INSIDE);
  s.add(new THREE.CylinderGeometry(top * 0.93, top * 0.93, 0.004, N(36)), INSIDE, [0, h - 0.085, 0]).add(new THREE.CylinderGeometry(foot + 0.002, foot - 0.006, 0.01, N(36)), BLACK, [0, 0.004, 0]);
  const bar = (len: number, x: number, z: number, turn: number) => s.add(new THREE.CapsuleGeometry(0.0075, len, 4, N(10)), shade(lined, saddle ? 0.55 : 2.2), [x, h - 0.007, z], [0, turn, Math.PI / 2]); const inner = (top - 0.012) * 2; bar(inner, 0, top * 0.34, 0); bar(inner, 0, -top * 0.34, 0); bar(top * 0.62, 0, 0, Math.PI / 2); if (cut !== 'stand') for (const q of [-1, 1]) bar(top * 0.52, q * top * 0.36, top * 0.66, Math.PI / 2);
  /** Something fixed to the skin that way round and that high. */
  const fix = (g: THREE.BufferGeometry, c: RGB, a: number, y: number, lift = 0, tilt = 0) => { const p = at(r(a, y) + lift, a, y); s.add(g.applyMatrix4(new THREE.Matrix4().makeRotationX(tilt)), c, p, [0, a, 0]); }, ringOf = (w: number, t: number) => new THREE.TorusGeometry(w, t, N(8), N(20));
  // The grab handle on the cuff.
  { const a = 0.36, y = h - 0.05, mid = r(0, y); s.add(band([at(r(a, y) - 0.002, -a, y), at(mid + 0.018, -a * 0.72, y - 0.002), at(mid + 0.03, 0, y - 0.006), at(mid + 0.018, a * 0.72, y - 0.002), at(r(a, y) - 0.002, a, y)], () => 0.026, () => 0.011, [0, 1, 0], N(26), N(14)), saddle ? shade(trim, 0.72) : BLACK); for (const q of [-a, a]) fix(new THREE.CylinderGeometry(0.0065, 0.0065, 0.005, N(12)), metal, q, y, 0.004, Math.PI / 2); }
  // Zip pulls and buckles.
  const G = girth(cut); for (const p of pocketsOf(cut, way)) { const a = p.s / G; if (p.kind === 'flap') { const f = flapOf(p); for (const d of p.w > 0.07 ? [-0.5, 0.5] : [0]) { const q = (p.s + d * p.w) / G, y = f.y - f.h - 0.006; fix(new THREE.TorusGeometry(0.0125, 0.0021, N(8), 4, TAU).rotateZ(Math.PI / 4), metal, q, y, 0.004); fix(new THREE.CapsuleGeometry(0.0014, 0.017, 3, 6), metal, q, y, 0.0055); } } else if (p.kind !== 'sleeve') { const w = p.w - 0.026, q = p.kind === 'long' ? (p.s + (p.s < 0 ? w : -w)) / G : (p.s + w) / G, y = p.kind === 'long' ? p.y0 + 0.055 : p.y1 - 0.03 - (p.y1 - p.y0) * 0.2; fix(new THREE.CapsuleGeometry(0.0042, 0.008, 4, N(10)), metal, q, y, 0.003); fix(new THREE.CapsuleGeometry(0.0034, 0.02, 4, N(8)).scale(1.25, 1, 0.6), trim, q, y - 0.022, 0.0035); } void a; }
  // Padded straps, hanging from the cuff to a ring near the foot.
  const strap = (a: number, out: number, y1: number) => { const y0 = h - CUFF - 0.012, e = (d: number, y: number): P3 => at((foot + top) / 2 + d, a, y), ax: P3 = [Math.cos(a), 0, -Math.sin(a)], low = r(a, y1) - girth(cut), wide = (t: number) => 0.024 + 0.036 * ease((t - 0.14) / 0.12) * ease((0.86 - t) / 0.12), fat = (t: number) => 0.004 + 0.012 * ease((t - 0.14) / 0.12) * ease((0.86 - t) / 0.12), pts = [e(0.004, y0), e(out * 0.7, y0 - 0.055), e(out, y0 - 0.17), e(out * 0.98, y1 + 0.13), e(low + 0.012, y1 + 0.03), e(low + 0.001, y1 - 0.012)];
    s.add(band(pts, wide, fat, ax, N(40), N(16)), shade(second, 0.9)).add(band(pts, (t) => wide(t) * 0.3, (t) => fat(t) + 0.0022, ax, N(40), N(10)), trim); for (const [y, l] of [[y0 - 0.004, 0.006], [y1 - 0.004, 0.004]] as const) { fix(ringOf(0.0135, 0.0022), metal, a, y, l); } };
  if (cut === 'stand') { strap(1.95, 0.05, 0.3); strap(2.5, 0.038, 0.24); } else strap(cut === 'staff' ? 2.0 : 1.75, cut === 'staff' ? 0.052 : 0.046, 0.33);
  // An umbrella loop, and a ring for the towel.
  fix(ringOf(0.014, 0.0022), metal, cut === 'staff' ? -1.64 : -0.72, h - 0.045, 0.004); if (cut === 'staff') s.add(band([at(r(-2.45, 0.6) - 0.002, -2.3, 0.6), at(r(-2.45, 0.6) + 0.014, -2.45, 0.6), at(r(-2.45, 0.6) - 0.002, -2.6, 0.6)], () => 0.02, () => 0.004, [0, 1, 0], N(14), N(8)), BLACK);
  // Two legs folded against the back, the hinge they turn on, and the pad that rests on the hip.
  if (cut === 'stand') { const back = -(r(Math.PI, 0.4)); s.add(new THREE.CapsuleGeometry(0.02, 0.05, 5, N(14)).rotateZ(Math.PI / 2).scale(1, 0.9, 0.7), BLACK, [0, h - CUFF - 0.03, back - 0.004]); for (const q of [-1, 1]) { const leg = new THREE.CatmullRomCurve3([[q * 0.034, h - CUFF - 0.032, back - 0.01], [q * 0.05, 0.4, back - 0.012], [q * 0.06, 0.05, back + 0.004]].map((v) => new THREE.Vector3(...(v as P3)))); s.add(new THREE.TubeGeometry(leg, N(12), 0.0062, N(10)), STEEL).add(new THREE.CapsuleGeometry(0.0095, 0.03, 4, N(10)), BLACK, [q * 0.0605, 0.036, back + 0.003]).add(new THREE.TorusGeometry(0.0085, 0.003, 6, N(12)), trim, [q * 0.049, 0.43, back - 0.012], [Math.PI / 2, 0, 0]); } }
  const g = s.geometry(); keep(sewn, key, g, (o) => o.dispose()); return g;
}

/** The belt that holds a bag to the back of a cart, below its cuff, with a buckle to one side. */
const belts = new Map<Cut, THREE.BufferGeometry>();
export function beltOf(cut: Cut): THREE.BufferGeometry {
  const had = belts.get(cut); if (had) return had; const y = SHAPES[cut].h - CUFF - 0.028, r = outline(cut, 'saddle'), p = (a: number, lift = 0.0045): P3 => at(r(a, y) + lift, a, y), s = new Sculpt(), ends = (q: number): P3 => [q * 0.1, y, -0.172];
  s.add(band([ends(-1), p(-2.05), ...Array.from({ length: 13 }, (_, i) => p(-1.7 + (i / 12) * 3.4)), p(2.05), ends(1)], () => 0.026, () => 0.0045, [0, 1, 0], 64, 10), [0.035, 0.036, 0.04]);
  const a = -0.62, c = p(a, 0.0075); s.add(new THREE.CapsuleGeometry(0.012, 0.02, 4, 10).rotateZ(Math.PI / 2).scale(1, 1.25, 0.42), [0.42, 0.43, 0.46], c, [0, a, 0]).add(new THREE.CapsuleGeometry(0.006, 0.02, 3, 8).rotateZ(Math.PI / 2).scale(1, 1, 0.5), BLACK, p(a, 0.0125), [0, a, 0]); const g = s.geometry(); belts.set(cut, g); return g;
}
