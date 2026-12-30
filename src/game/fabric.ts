/**
 * What makes cloth look like cloth: seams, stitching, pockets, knitted cables, and the folds a garment falls into at the elbows, the waist and the knees.
 * It is drawn once for each cut as a relief on the same flat paper pattern the prints are on, and shared by everybody who wears that cut.
 */
import * as THREE from 'three';
import type { Figure } from '../../shared/protocol';

type G = CanvasRenderingContext2D;
/** The paper the pieces lie on is 1024 units a side, 860 to the metre, as in `print.ts`. */
const PAPER = 1024, M = 860, SOFT = 256;
const small = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches, SIZE = small ? 512 : 1024;
type P2 = [number, number];
/** Two drawings at once: how high the cloth stands (soft folds, and sharp work on top) and how light it is. */
class Relief {
  private low = Relief.sheet(SOFT); private high = Relief.sheet(SIZE); private ink = Relief.sheet(SIZE); all: G[] = [this.low, this.high, this.ink];
  private static sheet(size: number): G { const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d', { willReadFrequently: true })!; g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, size, size); g.scale(size / PAPER, size / PAPER); g.lineCap = 'round'; g.lineJoin = 'round'; return g; }
  /** Works inside one piece, from the middle of its top edge; `flip` for the other leg or the other face. */
  within(x: number, y: number, w: number, h: number, flip: boolean, f: () => void): void { for (const g of this.all) { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x + w / 2, y); if (flip) g.scale(-1, 1); } f(); for (const g of this.all) g.restore(); }
  private path(g: G, p: P2[]): void { g.beginPath(); g.moveTo(...p[0]); if (p.length === 2) g.lineTo(...p[1]); else { for (let i = 1; i < p.length - 1; i++) { const [a, b] = p[i], [c, d] = p[i + 1], end = i === p.length - 2; g.quadraticCurveTo(a, b, end ? c : (a + c) / 2, end ? d : (b + d) / 2); } } }
  /** A soft ridge, or a hollow when `up` is below nothing, fading to its ends. */
  fold(p: P2[], wide: number, up: number): void {
    const g = this.low, c = up > 0 ? 255 : 0, n = 7; for (let i = 0; i < n; i++) { const t = (i + 1) / n; g.strokeStyle = `rgba(${c},${c},${c},${(Math.abs(up) / n) * 1.6})`; g.lineWidth = wide * t; const q = p.length > 2 ? p : [p[0], [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2] as P2, p[1]], k = 0.16 * (1 - t), s = q[0], e = q[q.length - 1], m = q[Math.floor(q.length / 2)]; this.path(g, [[s[0] + (m[0] - s[0]) * (0.16 - k), s[1] + (m[1] - s[1]) * (0.16 - k)], ...q.slice(1, -1), [e[0] + (m[0] - e[0]) * (0.16 - k), e[1] + (m[1] - e[1]) * (0.16 - k)]]); g.stroke(); }
  }
  /** Where two pieces of cloth are sewn together: a groove, a hair darker. */
  seam(p: P2[], deep = 1): void { for (const [g, w, a] of [[this.high, 5, 0.22 * deep], [this.high, 2.4, 0.4 * deep], [this.ink, 5, 0.1 * deep], [this.ink, 2, 0.3 * deep]] as const) { g.strokeStyle = `rgba(0,0,0,${a})`; g.lineWidth = w; this.path(g, p); g.stroke(); } }
  /** Thread: a row of little stitches that catch the light. */
  stitch(p: P2[], light = 0.3): void { this.high.strokeStyle = 'rgba(0,0,0,.24)'; this.high.lineWidth = 3; this.path(this.high, p); this.high.stroke(); for (const [g, c, w] of [[this.high, 'rgba(255,255,255,.35)', 1.9], [this.ink, light > 0 ? `rgba(255,255,255,${light})` : `rgba(0,0,0,${-light})`, 1.5]] as const) { g.save(); g.lineCap = 'butt'; g.setLineDash([3.6, 1.9]); g.strokeStyle = c; g.lineWidth = w; this.path(g, p); g.stroke(); g.restore(); } }
  /** A patch of cloth on top of the cloth. */
  raise(p: P2[], up = 0.3): void { const g = this.high; g.fillStyle = up > 0 ? `rgba(255,255,255,${up})` : `rgba(0,0,0,${-up})`; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); }
  shade(p: P2[], wide: number, dark: number): void { const g = this.ink; for (let i = 1; i <= 5; i++) { g.strokeStyle = `rgba(0,0,0,${dark / 5})`; g.lineWidth = (wide * i) / 5; this.path(g, p); g.stroke(); } }
  button(x: number, y: number, r = 5): void { for (const [g, c, w] of [[this.high, 'rgba(255,255,255,.55)', r], [this.ink, 'rgba(0,0,0,.32)', r + 1], [this.ink, 'rgba(255,255,255,.3)', r * 0.8]] as const) { g.fillStyle = c; g.beginPath(); g.arc(x, y, w, 0, 7); g.fill(); } this.high.fillStyle = 'rgba(0,0,0,.5)'; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { this.high.beginPath(); this.high.arc(x + a * r * 0.28, y + b * r * 0.28, r * 0.16, 0, 7); this.high.fill(); } }
  /** Knitted or ribbed: ridges running up the cloth. */
  ribs(x0: number, x1: number, y0: number, y1: number, step: number, up: number): void { for (const [g, a] of [[this.high, up], [this.ink, up * 0.28]] as const) { for (let x = x0; x < x1; x += step) { g.fillStyle = `rgba(255,255,255,${a})`; g.fillRect(x, y0, step * 0.5, y1 - y0); g.fillStyle = `rgba(0,0,0,${a})`; g.fillRect(x + step * 0.5, y0, step * 0.5, y1 - y0); } } }
  /** Two strands wound round each other. */
  cable(x: number, y0: number, y1: number, wide = 11): void {
    for (const s of [-1, 1]) this.seam([[x + s * (wide + 7), y0], [x + s * (wide + 7), y1]], 0.5);
const up = wide * 1.02, g = this.high, k = this.ink; g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x - wide - 3, y0, wide * 2 + 6, y1 - y0); k.fillStyle = 'rgba(0,0,0,.07)'; k.fillRect(x - wide - 3, y0, wide * 2 + 6, y1 - y0);
    for (let y = y0 + up * 0.5; y < y1 - up; y += up) { const p: P2[] = [[x - wide * 0.62, y + up * 0.62], [x - wide * 0.3, y + up * 0.6], [x + wide * 0.3, y - up * 0.02], [x + wide * 0.62, y]]; for (const [c, col, w] of [[k, 'rgba(0,0,0,.12)', wide * 1.0], [g, 'rgba(30,30,30,.8)', wide * 1.0], [g, 'rgba(190,190,190,.9)', wide * 0.78], [g, 'rgba(255,255,255,.65)', wide * 0.42], [k, 'rgba(255,255,255,.12)', wide * 0.5]] as const) { c.strokeStyle = col; c.lineWidth = w; this.path(c, p); c.stroke(); } }
  }
  done(): THREE.DataTexture {
    const soft = this.high.canvas.ownerDocument.createElement('canvas'); soft.width = soft.height = SIZE; const s = soft.getContext('2d', { willReadFrequently: true })!; s.imageSmoothingQuality = 'high'; s.drawImage(this.low.canvas, 0, 0, SIZE, SIZE);
    const [a, b, c] = [s, this.high, this.ink].map((g) => g.getImageData(0, 0, SIZE, SIZE).data), out = new Uint8Array(SIZE * SIZE * 2);
    // Folds carry most of the height; hollows are a little darker and ridges a little lighter, as light under an open sky has it.
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) { const i = ((SIZE - 1 - y) * SIZE + x) * 4, o = (y * SIZE + x) * 2, f = a[i] - 128, h = b[i] - 128; out[o] = Math.max(0, Math.min(255, 128 + f * 0.72 + h * 0.2)); out[o + 1] = Math.max(0, Math.min(255, 128 + (c[i] - 128) + f * 0.36 + h * 0.06)); }
    const t = new THREE.DataTexture(out, SIZE, SIZE, THREE.RGFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.unpackAlignment = 1; t.needsUpdate = true; for (const g of [...this.all, s]) g.canvas.width = 0; return t;
  }
}

const yOf = (top: number) => (v: number) => (top - v) * M;
function drawTop(r: Relief, cut: string, her: boolean, plain: boolean): void {
  const Y = yOf(0.64), lift = her ? 0.035 : 0, c = her ? 0.42 : 0.455, at = (h: number) => Y(h + lift), side = her ? 172 : 210, tucked = cut === 'polo' || cut === 'longpolo', waist = at(her ? 0.095 : 0.085), hem = at(0.006), pit = at(c - 0.075), top = at(c + 0.085), long = ['longpolo', 'longtee', 'sweater', 'zip'].includes(cut), knit = cut === 'sweater' || cut === 'vest';
  for (const front of [true, false]) r.within(front ? 0 : 512, 0, 480, 533, false, () => {
    // Pulled from the armpits toward the middle, and gathered where it meets the belt or hangs over the hips.
    for (const s of [-1, 1]) {
      r.fold([[s * side * 0.84, pit - 34], [s * side * 0.64, pit - 6], [s * side * 0.36, pit + 12]], 26, 0.36); r.fold([[s * side * 0.88, pit - 6], [s * side * 0.68, pit + 26], [s * side * 0.42, pit + 52]], 26, -0.34); r.fold([[s * side * 0.9, pit + 26], [s * side * 0.72, pit + 66], [s * side * 0.5, pit + 104]], 28, 0.3); r.fold([[s * side * 0.96, pit + 66], [s * side * 0.8, pit + 116], [s * side * 0.66, pit + 150]], 24, -0.22);
      if (!front) { r.fold([[s * side * 0.2, pit - 60], [s * side * 0.16, pit + 10], [s * side * 0.22, pit + 80]], 30, -0.2); r.fold([[s * side * 0.34, pit - 40], [s * side * 0.32, pit + 40], [s * side * 0.2, pit + 120]], 28, 0.2); }
      if (tucked) for (const [u, l, k] of [[0.12, 60, 0.3], [0.26, 86, -0.34], [0.4, 66, 0.4], [0.55, 104, -0.36], [0.7, 78, 0.42], [0.85, 96, -0.34]] as const) r.fold([[s * side * u, waist + 8], [s * side * (u + 0.03), waist - l * 0.5], [s * side * (u + 0.1), waist - l]], 20, k);
      else for (const [u, h, k] of [[0.96, 150, 0.34], [0.9, 112, -0.3], [0.98, 74, 0.3], [0.92, 40, -0.22]] as const) r.fold([[s * side * u, hem - h], [s * side * (u - 0.26), hem - h + 26], [s * side * (u - 0.55), hem - h + 14]], 24, k);
      // Side seam, and the seam over the shoulder.
      r.seam([[s * side * 1.13, pit], [s * side * 1.1, hem]]); if (!knit && cut !== 'zip') { r.seam([[s * 34, top + (front ? 12 : 4)], [s * side * 0.8, at(c + 0.02)]], 0.7); r.stitch([[s * 36, top + (front ? 18 : 10)], [s * side * 0.8, at(c + 0.02) + 6]], 0.16); }
    }
    if (cut === 'polo' || cut === 'longpolo') { if (front) { const a = at(c + 0.06), b = at(c - 0.066); for (const s of [-1, 1]) r.stitch([[s * 15, a], [s * 15, b]], 0.22); r.stitch([[-15, b], [15, b]], 0.22); r.stitch([[-15, b - 9], [15, b - 9]], 0.22); } else { const y = at(c - 0.01); r.seam([[-side, y + 10], [0, y - 4], [side, y + 10]], 0.8); r.stitch([[-side, y + 16], [0, y + 2], [side, y + 16]], 0.18); r.fold([[0, y + 8], [0, y + 90], [0, y + 170]], 16, -0.24); } }
    if (cut === 'tee' || cut === 'longtee' || cut === 'mock') { for (const d of [9, 15]) r.stitch([[-240, hem - d], [240, hem - d]], 0.2); if (cut !== 'mock') { r.stitch([[-66, top - 2], [0, top + (front ? 26 : 10)], [66, top - 2]], 0.2); } }
    if (cut === 'mock') for (const s of [-1, 1]) { r.seam([[s * 40, top], [s * side * 0.62, at(c - 0.02)], [s * side * 0.98, pit + 8]], 0.8); r.stitch([[s * 34, top + 4], [s * side * 0.58, at(c - 0.02) + 6], [s * side * 0.95, pit + 14]], 0.18); }
    if (cut === 'zip') {
      const y = at(c - 0.03); for (const s of [-1, 1]) { r.seam([[s * 16, y - 26], [s * side * 0.5, y - 14], [s * side * 0.95, y + 24]]); r.stitch([[s * 16, y - 20], [s * side * 0.5, y - 8], [s * side * 0.95, y + 30]], 0.2); r.seam([[s * side * 0.76, pit + 24], [s * side * 0.62, pit + 130], [s * side * 0.74, hem - 34]]); r.stitch([[s * side * 0.72, pit + 26], [s * side * 0.585, pit + 130], [s * side * 0.705, hem - 34]], 0.2); if (front) { r.stitch([[s * 14, at(c + 0.07)], [s * 14, at(c - 0.075)]], 0.22); const p: P2[] = [[s * side * 0.6, pit + 150], [s * side * 0.74, pit + 214]]; r.shade(p, 13, 0.4); r.seam(p, 1.6); r.stitch([[p[0][0] - s * 6, p[0][1]], [p[1][0] - s * 6, p[1][1]]], 0.24); } }
      r.seam([[-240, hem - 30], [240, hem - 30]]); r.ribs(-240, 240, hem - 29, hem + 4, 5, 0.16);
    }
    if (knit) { r.ribs(-240, 240, 0, 533, 4.6, 0.11); if (plain && cut === 'sweater') { const a = at(c + (front ? 0.02 : 0.04)), b = at(0.056); for (const x of [-side * 0.62, -side * 0.31, ...(front ? [] : [0]), side * 0.31, side * 0.62]) r.cable(x, front && Math.abs(x) < 90 ? at(c - 0.03) : a, b); if (front) r.cable(0, at(c - 0.085), b); } if (plain && cut === 'vest' && front) for (const x of [-side * 0.5, side * 0.5]) r.cable(x, at(c), at(0.23), 9); }
  });
  const S = yOf(0.03);
  for (const front of [true, false]) r.within(front ? 0 : 200, 536, 190, 487, false, () => {
    const len = (her ? 0.27 : 0.29) * (her ? 0.62 : 0.62), end = S(-len), y0 = 60, elbow = S(-(her ? 0.27 : 0.29)), cuff = S(-(her ? 0.27 + 0.243 : 0.29 + 0.258) + 0.054);
    for (const s of [-1, 1]) { r.fold([[s * 70, y0], [s * 40, y0 + 26], [s * 4, y0 + 30]], 20, -0.3); r.fold([[s * 74, y0 + 26], [s * 40, y0 + 56], [s * 8, y0 + 66]], 20, 0.26); }
    if (!long && cut !== 'vest') { r.fold([[-46, end - 58], [-10, end - 30], [30, end - 22]], 20, 0.28); r.fold([[50, end - 64], [20, end - 40], [-20, end - 6]], 18, -0.24); r.stitch([[-95, end - 15], [95, end - 15]], 0.24); r.stitch([[-95, end - 20], [95, end - 20]], 0.24); }
    if (long) {
      // The crook of the arm gathers it; the back of the elbow is smooth.
      if (front) { for (const [d, k] of [[-46, 0.36], [-28, -0.46], [-10, 0.5], [8, -0.5], [26, 0.44], [44, -0.36], [62, 0.26]] as const) r.fold([[-66, elbow + d - 22], [0, elbow + d + 8], [66, elbow + d - 18]], 17, k); } else for (const [d, k] of [[-40, -0.2], [34, -0.22]] as const) for (const s of [-1, 1]) r.fold([[s * 70, elbow + d], [s * 40, elbow + d + 16], [s * 10, elbow + d + 10]], 20, k);
      for (const [d, k] of [[118, 0.26], [146, -0.26], [172, 0.22]] as const) r.fold([[-50, elbow + d - 30], [0, elbow + d - 12], [52, elbow + d + 6]], 20, k); r.fold([[-50, cuff - 22], [0, cuff - 12], [56, cuff - 24]], 18, 0.3); r.fold([[-60, cuff - 4], [0, cuff + 2], [60, cuff - 6]], 14, -0.3);
      r.seam([[82, 40], [82, cuff]], 0.6); r.seam([[-82, 40], [-82, cuff]], 0.6); if (!knit) { r.stitch([[-95, cuff - 6], [95, cuff - 6]], 0.2); r.stitch([[-95, cuff - 12], [95, cuff - 12]], 0.2); }
    }
    if (cut === 'sweater') { r.ribs(-95, 95, 0, 487, 4.6, 0.11); if (plain && !front) r.cable(0, 74, cuff - 6, 9); }
  });
}
function drawBottom(r: Relief, cut: string, her: boolean): void {
  const Y = yOf(0.14), waist = Y(her ? 0.082 : 0.072), thigh = her ? 0.395 : 0.41, shin = her ? 0.385 : 0.4, crotch = Y(-0.115), knee = Y(-0.06 - thigh), foot = Y(-0.06 - thigh - shin), slim = cut === 'skinny', sweat = cut === 'joggers', short = cut === 'shorts', full = cut === 'baggy';
  if (cut === 'skirt') { for (const x of [0, 512]) r.within(x, 0, 510, 380, false, () => { const hem = Y(-0.235); r.seam([[-255, waist + 24], [255, waist + 24]]); r.stitch([[-255, waist + 30], [255, waist + 30]], 0.22); r.stitch([[-255, hem - 12], [255, hem - 12]], 0.24); for (let i = -9; i <= 9; i++) r.fold([[i * 27, waist + 60], [i * 27.5, hem - 60], [i * 28, hem]], 13, i % 2 ? 0.1 : -0.12); }); return; }
  // m runs from the middle of the body (-73) out over the leg to the side seam (116). Above the crotch the paper is shared by both legs.
  const hem = short ? Y(-0.06 - thigh + 0.085) : sweat ? Y(-0.06 - thigh - shin + 0.05) : slim ? foot - 20 : foot + 34, k = slim ? 1.25 : full ? 1.1 : 0.85;
  ([['lead', true], ['lead', false], ['trail', true], ['trail', false]] as const).forEach(([leg, front]) => r.within((leg === 'lead' ? 0 : 512) + (front ? 0 : 256), 0, 254, 1024, (leg === 'lead') !== front, () => {
    const mid = -73;
    if (front) {
      // Sitting folds that start at the crotch, the fly, and a pocket cut on the slant.
      for (const [d, l, up] of [[-16, 74, 0.34], [2, 92, -0.4], [22, 82, 0.34], [42, 66, -0.26]] as const) r.fold([[mid + 12, crotch + d], [mid + 12 + l * 0.5, crotch + d - 6], [mid + 12 + l, crotch + d - 26]], 17, up * k);
      r.seam([[mid, waist], [mid, crotch + 6]], 1); r.stitch([[mid + 19, waist + 12], [mid + 19, crotch - 58], [mid + 12, crotch - 34], [mid + 1, crotch - 22]], 0.22);
      const a: P2 = [70, waist + 14], b: P2 = [106, waist + 118]; r.shade([[a[0] + 3, a[1]], [b[0] + 3, b[1]]], 11, 0.34); r.seam([a, b], 1.7); r.stitch([[a[0] - 6, a[1]], [b[0] - 6, b[1]]], 0.28); r.fold([[96, waist + 40], [100, waist + 90], [112, waist + 128]], 16, 0.22);
    } else {
      r.seam([[mid, waist], [mid, crotch + 10]], 1); r.stitch([[mid + 6, waist], [mid + 6, crotch]], 0.18); for (const [d, l, up] of [[14, 96, -0.34], [36, 104, 0.32], [60, 90, -0.26]] as const) r.fold([[mid + 10, crotch + d + 10], [mid + 60, crotch + d], [mid + 10 + l, crotch + d - 24]], 20, up * k);
      if (!sweat) { const y = waist + 62, x0 = mid + 42, x1 = mid + 148; if (slim) { r.raise([[x0, y - 14], [x1, y - 14], [x1, y + 72], [(x0 + x1) / 2, y + 92], [x0, y + 72]], 0.2); r.stitch([[x0 + 4, y - 9], [x1 - 4, y - 9]], 0.26); r.stitch([[x0 + 4, y - 14], [x0 + 4, y + 70]], 0.26); r.stitch([[x1 - 4, y - 14], [x1 - 4, y + 70]], 0.26); r.stitch([[x0 + 4, y + 70], [(x0 + x1) / 2, y + 88]], 0.26); r.stitch([[x1 - 4, y + 70], [(x0 + x1) / 2, y + 88]], 0.26); } else { r.raise([[x0, y - 6], [x1, y - 6], [x1, y + 7], [x0, y + 7]], 0.28); r.shade([[x0, y], [x1, y]], 7, 0.3); r.seam([[x0, y], [x1, y]], 1.8); r.stitch([[x0 - 2, y - 9], [x1 + 2, y - 9]], 0.24); r.stitch([[x0 - 2, y + 10], [x1 + 2, y + 10]], 0.24); if (leg === 'trail') r.button((x0 + x1) / 2, y + 17, 4.2); }
      r.fold([[mid + 60, waist + 10], [mid + 62, waist + 32], [mid + 63, waist + 48]], 9, -0.3); } else r.stitch([[mid + 10, waist + 40], [116, waist + 40]], 0.1);
    }
    r.seam([[116, waist], [108, crotch + 60], [106, hem]], 0.9); r.seam([[-106, crotch + 50], [-106, hem]], 0.7); if (slim || sweat) r.stitch([[100, waist + 126], [100, hem - 10]], 0.2);
    // Pressed down the middle of the leg.
    if (!slim && !sweat) { const from = front ? crotch - 20 : crotch + 70; r.fold([[0, from], [0, (from + hem) / 2], [0, hem]], 13, full ? 0.2 : 0.34); const g = r.all[1]; g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, from + 20); g.lineTo(0, hem); g.stroke(); }
    if (!short) {
      if (front) for (const s of [-1, 1]) { r.fold([[s * 104, knee - 34], [s * 66, knee - 14], [s * 26, knee - 20]], 22, -0.24 * k); r.fold([[s * 104, knee + 34], [s * 62, knee + 22], [s * 30, knee + 32]], 22, 0.24 * k); }
      else for (const [d, up] of [[-48, 0.26], [-28, -0.38], [-8, 0.42], [12, -0.42], [32, 0.36], [52, -0.24]] as const) r.fold([[-90, knee + d - 14], [0, knee + d + 6], [90, knee + d - 16]], 19, up * k);
      // Cloth that has reached the shoe has to go somewhere.
      if (!slim && !sweat) for (const [d, up, t] of [[-118, 0.18, 1], [-88, -0.26, -1], [-62, 0.36, 1], [-38, -0.34, -1]] as const) r.fold([[-84, hem + d + t * 16], [0, hem + d + (front ? 10 : -4)], [84, hem + d - t * 14]], 22, up * (full ? 1.25 : 1));
      if (slim || sweat) for (const [d, up] of [[-104, 0.26], [-80, -0.36], [-58, 0.4], [-38, -0.38], [-20, 0.28]] as const) r.fold([[-80, hem + d + 8], [0, hem + d - 6], [80, hem + d + 10]], 16, up);
    } else { r.fold([[-70, hem - 96], [-20, hem - 60], [40, hem - 52]], 24, 0.24); r.fold([[84, hem - 100], [30, hem - 62], [-20, hem - 22]], 24, -0.24); }
    if (sweat) { r.ribs(-127, 127, hem - 2, foot + 40, 5, 0.3); for (let i = -7; i <= 7; i++) r.fold([[i * 14, hem - 2], [i * 14.5, hem - 18], [i * 15, hem - 40]], 8, i % 2 ? 0.3 : -0.3); r.ribs(-127, 127, waist - 6, waist + 26, 6, 0.24); r.seam([[-127, waist + 27], [127, waist + 27]]); r.stitch([[-127, waist + 12], [127, waist + 12]], 0.16); }
    else { r.stitch([[-127, hem - 17], [127, hem - 17]], 0.2); if (!slim) r.stitch([[-127, hem - 22], [127, hem - 22]], 0.12); }
  }));
}
const reliefs = new Map<string, THREE.DataTexture>();
/** The relief of a cut. `plain` cloth of a knitted garment has cables; a pattern goes without. */
export function reliefOf(cut: string, lower: boolean, figure: Figure, plain: boolean): THREE.DataTexture {
  const key = `${lower}${cut}${figure}${plain && (cut === 'sweater' || cut === 'vest')}`; let t = reliefs.get(key); if (!t) { const r = new Relief(); if (lower) drawBottom(r, cut, figure === 'female'); else drawTop(r, cut, figure === 'female', plain); reliefs.set(key, (t = r.done())); } return t;
}

/** How each kind of cloth is made: `cell` in threads to the metre, and what the light does on it. */
const WEAVE = { pique: { cell: 620, kind: 0, by: 0.075, rough: 0.8 }, jersey: { cell: 900, kind: 1, by: 0.045, rough: 0.82 }, wool: { cell: 480, kind: 1, by: 0.06, rough: 0.94 }, twill: { cell: 760, kind: 2, by: 0.065, rough: 0.76 }, tech: { cell: 820, kind: 3, by: 0.035, rough: 0.6 } } as const;
const weaveOf = (cut: string, lower: boolean): keyof typeof WEAVE => (lower ? (cut === 'joggers' || cut === 'skirt' ? 'tech' : 'twill') : cut === 'sweater' || cut === 'vest' ? 'wool' : cut === 'polo' || cut === 'longpolo' ? 'pique' : cut === 'zip' || cut === 'mock' ? 'tech' : 'jersey');
/** Turns plain colour into cloth: a pattern, if there is one, then the relief, and close up the weave itself. */
export function weave(m: THREE.MeshStandardMaterial, cut: string, lower: boolean, figure: Figure, map: THREE.Texture | null): THREE.MeshStandardMaterial {
  if (typeof document === 'undefined' || typeof ImageData === 'undefined') return m; // the tests dress golfers without a browser
  const w = WEAVE[weaveOf(cut, lower)], t = reliefOf(cut, lower, figure, !map); m.map = map; m.bumpMap = t; m.bumpScale = small ? 0 : 0.012; m.roughness = w.rough; if (small) { m.bumpMap = null; m.userData.relief = { value: t }; }
  m.onBeforeCompile = (s) => {
    if (small) { s.uniforms.relief = m.userData.relief; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRelief;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvRelief = uv;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRelief; uniform sampler2D relief;'); }
    const uv = small ? 'vRelief' : 'vBumpMapUv', tex = small ? 'relief' : 'bumpMap';
    if (small) s.vertexShader = s.vertexShader.replace('#include <uv_pars_vertex>', '#include <uv_pars_vertex>\n#ifndef USE_UV\n#endif');
    const thread = ['0.5 + 0.5 * sin( q.x * 6.2832 ) * sin( q.y * 6.2832 )', '0.5 + 0.5 * sin( ( q.y + abs( fract( q.x ) - 0.5 ) ) * 6.2832 )', '0.5 + 0.5 * sin( ( q.x * 0.6 + q.y ) * 6.2832 )', '0.5 + 0.5 * sin( q.x * 6.2832 )'][w.kind];
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '').replace('#include <color_fragment>', `#include <color_fragment>
  if ( ${uv}.x > -50.0 ) {
    ${map ? 'diffuseColor.rgb = texture2D( map, vMapUv ).rgb;' : ''}
    float lay = texture2D( ${tex}, ${uv} ).g * 2.0; diffuseColor.rgb *= clamp( lay, 0.45, 1.5 );
    ${small ? '' : `vec2 q = ${uv} * ${((PAPER / M) * w.cell).toFixed(1)}; float near = 1.0 - smoothstep( 0.18, 0.55, max( fwidth( q.x ), fwidth( q.y ) ) ); diffuseColor.rgb *= 1.0 + ( ${thread} - 0.5 ) * near * ${(w.by * 2).toFixed(3)};`}
  }`);
  };
  m.customProgramCacheKey = () => `cloth${w.kind}${w.cell}${!!map}`; return m;
}
