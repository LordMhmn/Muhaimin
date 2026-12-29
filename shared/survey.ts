/**
 * Real land for a course to lie on: a fine grid of heights under the holes and a coarse one out to the horizon.
 *
 * Heights are whole numbers of `unit`, each written as the difference from what its neighbours to the left, below and diagonally
 * suggest, plus 127, in one byte (255 is followed by two bytes for a jump too big for one), all in base64. Between the points the
 * land is a cubic B-spline, so slopes change smoothly everywhere and a ball never meets a crease.
 */
import { clamp, smoothstep } from './math';

export interface Sheet { x0: number; d0: number; step: number; nx: number; nd: number; unit: number; data: string }
export interface Survey { height(x: number, d: number): number; /** How far it rises per metre, taken over some ten metres. */ steep(x: number, d: number): number;
  /** Works the ground until it is no steeper than golf is played on, as far as `where` says (0 to 1), cutting the tops to fill the hollows. */ ease(where: (x: number, d: number) => number, most: number): void }

function unpack(s: Sheet): Float32Array {
  const raw = atob(s.data), v = new Float32Array(s.nx * s.nd), n = new Int32Array(s.nx * s.nd); let at = 0;
  for (let j = 0; j < s.nd; j++) for (let i = 0; i < s.nx; i++) {
    let e = raw.charCodeAt(at++); if (e === 255) { e = raw.charCodeAt(at) + raw.charCodeAt(at + 1) * 256 - 32768; at += 2; } else e -= 127;
    const k = j * s.nx + i; n[k] = e + (i ? n[k - 1] : 0) + (j ? n[k - s.nx] : 0) - (i && j ? n[k - s.nx - 1] : 0); v[k] = n[k] * s.unit;
  }
  return v;
}
function spline(s: Sheet, v: Float32Array, x: number, d: number): number {
  const u = clamp((x - s.x0) / s.step, 0, s.nx - 1.001), w = clamp((d - s.d0) / s.step, 0, s.nd - 1.001), i = Math.floor(u), j = Math.floor(w), f = u - i, g = w - j, f1 = 1 - f;
  const a0 = (f1 * f1 * f1) / 6, a1 = (3 * f * f * f - 6 * f * f + 4) / 6, a3 = (f * f * f) / 6, a2 = 1 - a0 - a1 - a3, i0 = Math.max(0, i - 1), i2 = Math.min(s.nx - 1, i + 1), i3 = Math.min(s.nx - 1, i + 2);
  const row = (k: number) => { const o = clamp(k, 0, s.nd - 1) * s.nx; return v[o + i0] * a0 + v[o + i] * a1 + v[o + i2] * a2 + v[o + i3] * a3; }, g1 = 1 - g, b0 = (g1 * g1 * g1) / 6, b1 = (3 * g * g * g - 6 * g * g + 4) / 6, b3 = (g * g * g) / 6;
  return row(j - 1) * b0 + row(j) * b1 + row(j + 1) * (1 - b0 - b1 - b3) + row(j + 2) * b3;
}

/** Unpacked the first time anybody needs it. */
export function survey(near: Sheet, far: Sheet): Survey {
  let a: Float32Array | null = null, b: Float32Array, slope: Float32Array; const x1 = near.x0 + (near.nx - 1) * near.step, d1 = near.d0 + (near.nd - 1) * near.step;
  const open = () => { a = unpack(near); b = unpack(far); measure(); }, measure = () => {
    slope = new Float32Array(a!.length); const { nx, nd, step } = near;
    for (let j = 0; j < nd; j++) for (let i = 0; i < nx; i++) { const l = Math.max(0, i - 1), r = Math.min(nx - 1, i + 1), u = Math.max(0, j - 1), v = Math.min(nd - 1, j + 1); slope[j * nx + i] = Math.hypot((a![j * nx + r] - a![j * nx + l]) / ((r - l) * step), (a![v * nx + i] - a![u * nx + i]) / ((v - u) * step)); }
  };
  let eased = false;
  return {
    ease(where, most) {
      if (eased) return; eased = true; if (!a) open(); const { nx, nd, step } = near, w = new Float32Array(a!.length), on: number[] = [];
      for (let j = 1; j < nd - 1; j++) for (let i = 1; i < nx - 1; i++) { const k = j * nx + i, v = where(near.x0 + i * step, near.d0 + j * step); if (v > 0.02) { w[k] = v; on.push(k); } }
      for (let n = 0; n < 90; n++) { let still = true; for (const k of on) for (const o of [1, nx, nx + 1, nx - 1]) { const m = k + o; if (!w[m]) continue; const far = o === 1 || o === nx ? step : step * 1.414, e = a![m] - a![k], top = far * most, over = Math.abs(e) - top; if (over <= 0.02) continue; still = false; const f = (Math.sign(e) * over * 0.5) * 0.7; a![k] += f * w[k]; a![m] -= f * w[m]; } if (still) break; }
      measure();
    },
    height(x, d) {
      if (!a) open(); const inside = Math.min(x - near.x0, x1 - x, d - near.d0, d1 - d); if (inside >= 70) return spline(near, a!, x, d);
      const h = spline(far, b, x, d); return inside <= 0 ? h : h + (spline(near, a!, x, d) - h) * smoothstep(0, 70, inside);
    },
    steep(x, d) {
      if (!a) open(); const u = (x - near.x0) / near.step, w = (d - near.d0) / near.step; if (u < 0 || w < 0 || u >= near.nx - 1 || w >= near.nd - 1) return 0;
      const i = Math.floor(u), j = Math.floor(w), f = u - i, g = w - j, k = j * near.nx + i; return (slope[k] * (1 - f) + slope[k + 1] * f) * (1 - g) + (slope[k + near.nx] * (1 - f) + slope[k + near.nx + 1] * f) * g;
    },
  };
}
