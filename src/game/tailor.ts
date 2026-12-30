/**
 * Cuts a golfer's clothes. Every garment is one continuous piece of cloth that bends with the bones under it, and all of
 * them take their bend from the same field, so a layer that lies outside another at rest stays outside it in any pose.
 *
 * Drawn standing with the hips at the origin, front +X, right +Z, arms held a little out from the sides.
 */
import { cuffOf, type Glove } from './gloves';
import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../../shared/math';
import type { Outfit } from '../../shared/protocol';
import { garment } from '../../shared/wardrobe';
import { LEG_APART, PLAIN, paperOf } from './print';
import { eased, rgb, shade, type RGB, type Ring } from './body';

/** Proportions, in metres. Both golfers share one skeleton layout, so every pose fits either of them. */
export interface Build { thigh: number; shin: number; upper: number; fore: number; /** Hip to shoulder line. */ chest: number; shoulder: number; hip: number; stand: number }
export type StaffKit = { over: 'pockets' | 'apron' | 'waistcoat'; bright?: boolean };
/** The order bones are given in. Pairs are lead (-Z) then trail (+Z). */
export const BONES = { pelvis: 0, torso: 1, head: 2, upper: 3, fore: 5, thigh: 7, shin: 9, shoe: 11, /** Half-way between the chest and the arm, to round the shoulder when the arm is up. */ cap: 13 } as const;
type V = [number, number, number];
type Pull = [number, number][];
const WHITE: RGB = [0.82, 0.82, 0.8], BLACK: RGB = [0.012, 0.012, 0.014], GOLD: RGB = [0.62, 0.43, 0.12], CLUB: RGB = [0.015, 0.11, 0.065], LIME: RGB = [0.56, 0.68, 0.02], SILVER: RGB = [0.72, 0.73, 0.74];
const TAU = Math.PI * 2, HIP_DROP = 0.06;
/** How far the arms are held out from the sides while the cloth is cut. */
export const SPREAD = 0.85;

/** Collects cloth with its colours and its pull on the bones. */
class Bolt {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private bone: number[] = []; private pull: number[] = []; private idx: number[] = []; private seat: number[] = [];
  /** Where the pattern of the cloth lies, for what is of exactly this colour. */ print: { on: RGB; at: (p: V, front: boolean) => [number, number]; mid: (p: V) => number } | null = null; private uv: number[] = [];
  private put(p: V, n: V, c: RGB, w: Pull, paper: [number, number] = PLAIN): number {
    this.uv.push(...paper); const k = this.pos.length / 3, top = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((s, x) => s + x[1], 0) || 1; this.pos.push(...p); this.nor.push(...n); const q = this.seated?.(p) ?? p; this.seat.push(q[0] - p[0], q[1] - p[1], q[2] - p[2]); this.step.push(this.striding ? this.striding(p) - p[0] : 0, 0, 0); this.col.push(...c);
    for (let i = 0; i < 4; i++) { this.bone.push(top[i]?.[0] ?? 0); this.pull.push((top[i]?.[1] ?? 0) / sum); } return k;
  }
  /** Where a point of the cloth goes when its wearer sits down, before the bones move it. */ seated: ((p: V) => V) | null = null; /** How far forward or back it is when they walk, so cloth lies on the leg that swings and does not stick out with it. */ striding: ((p: V) => number) | null = null; private step: number[] = [];
  /** Rows of points running round something. Each square takes its colour whole, so edges between colours are clean. */
  sheet(rows: V[][], colour: RGB | ((at: V, row: number) => RGB), pull: (p: V, row: number, col: number) => Pull, o: { open?: boolean; flip?: boolean; first?: V[]; both?: boolean } = {}): this {
    const R = rows.length, C = rows[0].length, last = o.open ? C - 1 : C, nor = rows.map((r) => r.map(() => [0, 0, 0] as V)), s = o.flip ? -1 : 1;
    const quads: [number, number, number, number][] = []; for (let r = 0; r < R - 1; r++) for (let c = 0; c < last; c++) { const e = (c + 1) % C; if (![rows[r][c], rows[r][e], rows[r + 1][c], rows[r + 1][e]].every((p) => Math.abs(p[2]) < 1e-6)) quads.push([r, c, r + 1, e]); } // nothing is needed between the hips
    for (const [r, c, r2, c2] of quads) {
      const a = rows[r][c], b = rows[r][c2], d = rows[r2][c], e = rows[r2][c2], ux = e[0] - a[0], uy = e[1] - a[1], uz = e[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2], n: V = [s * (uy * vz - uz * vy), s * (uz * vx - ux * vz), s * (ux * vy - uy * vx)];
      for (const [i, j] of [[r, c], [r, c2], [r2, c], [r2, c2]]) { const t = nor[i][j]; t[0] += n[0]; t[1] += n[1]; t[2] += n[2]; }
    }
    for (const r of nor) for (const n of r) { const l = Math.hypot(...n) || 1; n[0] /= l; n[1] /= l; n[2] /= l; } if (o.first) nor[0] = o.first;
    for (const side of o.both ? [1, -1] : [1]) {
      const made = new Map<string, number>(), at = (r: number, c: number, k: RGB, front: boolean) => { const dyed = this.print?.on === k, key = `${r},${c},${k.join()}${dyed ? front : ''}`; let v = made.get(key); if (v === undefined) { const n = nor[r][c]; v = this.put(rows[r][c], [n[0] * side, n[1] * side, n[2] * side], k, pull(rows[r][c], r, c), dyed ? this.print!.at(rows[r][c], front) : PLAIN); made.set(key, v); } return v; };
      for (const [r, c, r2, c2] of quads) {
        const m: V = [0, 1, 2].map((i) => (rows[r][c][i] + rows[r][c2][i] + rows[r2][c][i] + rows[r2][c2][i]) / 4) as V, k = typeof colour === 'function' ? colour(m, r) : colour, ahead = !!this.print && this.print.mid(m) >= 0, a = at(r, c, k, ahead), b = at(r, c2, k, ahead), d = at(r2, c, k, ahead), e = at(r2, c2, k, ahead);
        if (s * side > 0) this.idx.push(a, e, d, a, b, e); else this.idx.push(a, d, e, a, e, b);
      }
    }
    return this;
  }
  /** A solid trim such as a button. */
  solid(g: THREE.BufferGeometry, c: RGB, pull: (p: V) => Pull, m?: THREE.Matrix4): this {
    if (m) g.applyMatrix4(m); const p = g.attributes.position, n = g.attributes.normal, base = this.pos.length / 3;
    for (let i = 0; i < p.count; i++) { const at: V = [p.getX(i), p.getY(i), p.getZ(i)]; this.put(at, [n.getX(i), n.getY(i), n.getZ(i)], c, pull(at)); }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(base + g.index.getX(i)); else for (let i = 0; i < p.count; i++) this.idx.push(base + i); g.dispose(); return this;
  }
  get size() { return this.idx.length; }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.bone, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.pull, 4)); g.setIndex(this.idx); g.userData.seat = this.seat; g.userData.step = this.step; return g;
  }
}
/** A value read off a table of [where, value...], eased between rows. */
function table(rows: number[][]): (at: number, k?: number) => number {
  return (at, k = 1) => { const up = rows[0][0] < rows[rows.length - 1][0]; let i = 0; while (i < rows.length - 2 && (up ? rows[i + 1][0] < at : rows[i + 1][0] > at)) i++; const g = (j: number) => rows[clamp(j, 0, rows.length - 1)], p1 = g(i), p2 = g(i + 1), t = clamp((at - p1[0]) / (p2[0] - p1[0]), 0, 1), h = p2[0] - p1[0], m = (a: number[], b: number[]) => (b[0] === a[0] ? 0 : (b[k] - a[k]) / (b[0] - a[0])) * h, m1 = i > 0 ? m(g(i - 1), p2) : m(p1, p2), m2 = i + 2 < rows.length ? m(p1, g(i + 3 > rows.length ? rows.length - 1 : i + 2)) : m(p1, p2), t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * p1[k] + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * p2[k] + (t3 - t2) * m2; };
}
const span = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

/** Where each bone is when the cloth is cut. */
export function restBones(b: Build): THREE.Matrix4[] {
  const at = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z), out: THREE.Matrix4[] = [];
  out[BONES.pelvis] = at(0, 0, 0); out[BONES.torso] = at(0, 0, 0); out[BONES.head] = at(0.012, b.chest * 1.445 + 0.045, 0).multiply(new THREE.Matrix4().makeScale(1.08, 1.05, 1.22));
  for (const i of [0, 1]) {
    const k = i ? 1 : -1, arm = at(0, b.chest, k * b.shoulder).multiply(new THREE.Matrix4().makeRotationX(-k * SPREAD)); out[BONES.upper + i] = arm; out[BONES.fore + i] = arm.clone().multiply(at(0, -b.upper, 0)); out[BONES.cap + i] = arm.clone();
    out[BONES.thigh + i] = at(0, -HIP_DROP, k * b.hip); out[BONES.shin + i] = at(0, -HIP_DROP - b.thigh, k * b.hip); out[BONES.shoe + i] = at(0, -HIP_DROP - b.thigh - b.shin, k * b.hip);
  }
  return out;
}

export function tailor(o: Outfit, b: Build, kit?: StaffKit, gloves: [Glove | null, Glove | null] = [null, null]): { upper: THREE.BufferGeometry; lower: THREE.BufferGeometry } {
  const her = o.figure === 'female', shirt = rgb(o.shirt), trousers = rgb(o.trousers), skin = rgb(o.skin), second = !kit && o.shirtTrim ? rgb(o.shirtTrim) : null, lowSecond = !kit && o.trouserTrim ? rgb(o.trouserTrim) : null, cut = garment(o.bottom, 'bottom').cut, top = garment(o.top).cut, bare = cut === 'skirt' || cut === 'shorts';
  const long = top === 'longpolo' || top === 'longtee' || top === 'sweater' || top === 'zip', knit = top === 'sweater' || top === 'vest', collared = top === 'polo' || top === 'longpolo', tucked = !!kit || collared || cut === 'skirt';
  const pale = shirt[0] + shirt[1] + shirt[2] > 1.5, under: RGB = pale ? [0.05, 0.07, 0.16] : WHITE, c = b.chest, knee = -HIP_DROP - b.thigh, ankle = knee - b.shin;

  // ---------------------------------------------------------------- the pull of the bones, by place
  const legs = (y: number, z: number, own: number | null, split: number): Pull => {
    const t = 1 - smoothstep(-0.15, 0.045, y), kn = 1 - smoothstep(knee - 0.055, knee + 0.055, y), an = 0.55 * (1 - smoothstep(ankle - 0.05, ankle + 0.05, y)), mix = smoothstep(-0.05, 0.05, z), out: Pull = [[BONES.pelvis, 1 - t]];
    for (const i of [0, 1]) { const s = own === null ? (i ? mix : 1 - mix) : lerp(i ? mix : 1 - mix, i === own ? 1 : 0, split); if (s * t > 0) out.push([BONES.thigh + i, s * t * (1 - kn)], [BONES.shin + i, s * t * kn * (1 - an)], [BONES.shoe + i, s * t * kn * an]); }
    return out;
  };
  const trunk = (p: V): Pull => { const t = smoothstep(0.07, 0.29, p[1]); return [[BONES.torso, t], ...legs(p[1], p[2], null, 0).map(([k, w]) => [k, w * (1 - t)] as [number, number])]; };
  const lowPull = (p: V, own: number, split: number): Pull => { const t = smoothstep(0.07, 0.29, p[1]); return [[BONES.torso, t], ...legs(p[1], p[2], own, split).map(([k, w]) => [k, w * (1 - t)] as [number, number])]; };

  /** The top of the belt, above the hips. Trousers sit on the hips, at 57% of a man's height and 59% of a woman's; any higher and the legs look too long for the body. */
  const waist = her ? 0.082 : 0.072;
  // ---------------------------------------------------------------- legs
  const pelvis = new Bolt(), leg = new Bolt(), seat = her
    ? [[0.125, 0.0925, 0.1105, 0], [0.09, 0.0955, 0.118, 0], [0.04, 0.1015, 0.134, -0.002], [-0.01, 0.106, 0.146, -0.005], [-0.06, 0.106, 0.151, -0.006], [-0.12, 0.098, 0.15, -0.004], [-0.2, 0.09, 0.148, 0]]
    : [[0.125, 0.1155, 0.1465, 0], [0.09, 0.118, 0.151, 0], [0.04, 0.121, 0.1585, -0.002], [-0.01, 0.123, 0.166, -0.005], [-0.06, 0.12, 0.1705, -0.006], [-0.12, 0.109, 0.171, -0.004], [-0.2, 0.1, 0.17, 0]];
  const round = table(seat), f = her ? 0.9 : 1, wide = her ? 0.07 : 0.081;
  /** Radii and lean of a trouser leg, by height below the hip joint. */
  const T = b.thigh, S = b.shin, shape: Record<string, number[][]> = {
    trousers: [[0, 0.096 * f, wide, -0.003], [-0.12, 0.091 * f, wide * 0.985, 0], [-0.24, 0.078 * f, 0.073 * f, 0.002], [-T, 0.0635 * f, 0.0615 * f, 0], [-T - 0.14, 0.0625 * f, 0.0585 * f, -0.006], [-T - S + 0.05, 0.0655 * f, 0.0605 * f, -0.006], [-T - S - 0.04, 0.0785 * f, 0.0635 * f, -0.007]],
    skinny: [[0, 0.096 * f, wide, -0.003], [-0.12, 0.084 * f, wide * 0.955, 0], [-0.24, 0.0685 * f, 0.066 * f, 0.002], [-T, 0.0535 * f, 0.0525 * f, 0], [-T - 0.13, 0.056 * f, 0.0525 * f, -0.01], [-T - S + 0.09, 0.0455 * f, 0.0445 * f, -0.006], [-T - S + 0.022, 0.0475 * f, 0.0445 * f, -0.004]],
    baggy: [[0, 0.098 * f, wide, -0.003], [-0.12, 0.096 * f, wide * 1.02, 0], [-0.24, 0.09 * f, 0.083 * f, 0.002], [-T, 0.081 * f, 0.077 * f, 0], [-T - 0.14, 0.079 * f, 0.075 * f, -0.005], [-T - S + 0.05, 0.081 * f, 0.075 * f, -0.005], [-T - S - 0.04, 0.0865 * f, 0.0765 * f, -0.003]],
    joggers: [[0, 0.097 * f, wide, -0.003], [-0.12, 0.092 * f, wide * 1.0, 0], [-0.24, 0.081 * f, 0.076 * f, 0.002], [-T, 0.068 * f, 0.0655 * f, 0], [-T - 0.16, 0.0665 * f, 0.063 * f, -0.007], [-T - S + 0.085, 0.057 * f, 0.054 * f, -0.006], [-T - S + 0.05, 0.0475 * f, 0.0455 * f, -0.005], [-T - S + 0.022, 0.0455 * f, 0.043 * f, -0.004]],
    shorts: [[0, 0.097 * f, wide, -0.003], [-0.12, 0.093 * f, wide * 1.01, 0], [-0.22, 0.0825 * f, 0.078 * f, 0.001], [-T + 0.085, 0.0775 * f, 0.075 * f, 0.001]],
    skirt: [[0, 0.092 * f, wide * 0.96, -0.003], [-0.12, 0.085 * f, wide * 0.93, 0]],
  };
  /** Trousers from the waist: one shape round both hips that parts into two legs, `grow` metres looser than drawn. */
  const pants = (rows: number[][], from: number, colour: RGB, grow = 0, hem?: RGB) => {
    const r = table(rows), end = rows[rows.length - 1][0] - HIP_DROP, n = 28, ys = [...span(from, -0.09, 9), ...span(-0.1, -0.21, 9), ...span(-0.228, end, Math.max(3, Math.round((-0.21 - end) / 0.026)))].filter((y, i, a) => y >= end - 1e-6 && (!i || y < a[i - 1] - 1e-6));
    if (hem) ys.splice(ys.length - 1, 0, end + 0.018);
    for (const i of [0, 1]) {
      const k = i ? 1 : -1, split = (y: number) => 1 - smoothstep(-0.205, -0.092, y), ring = (y: number, less = 0): V[] => Array.from({ length: n }, (_, j) => {
        const a = (j / n) * TAU, m = split(y), co = Math.cos(a), si = Math.sin(a), hx = round(y, 3) + (round(y) + grow - less) * co, hz = Math.max(0, si) * (round(y, 2) + grow - less), d = y + HIP_DROP, lx = r(d, 3) + (r(d) + grow - less) * co, lz = b.hip + (r(d, 2) + grow - less) * si;
        return [lerp(hx, lx, m), y, k * Math.max(m > 0.98 ? 0.0012 : 0, lerp(hz, lz, m))];
      });
      pelvis.print = leg.print = cut === 'skirt' ? pelvis.print : { on: colour, mid: (p) => p[0] - r(p[1] + HIP_DROP, 3), at: ([x, y, z], front) => { const m = split(y), leg = Math.atan2(z - k * b.hip, Math.abs(x - r(y + HIP_DROP, 3))) * 0.078, whole = Math.atan2(z / round(y, 2), Math.abs(x - round(y, 3)) / round(y)) * 0.14 - k * LEG_APART; return paperOf(i ? 'trail' : 'lead', front, lerp(whole, leg, m), y); } };
      const put = (to: Bolt, list: number[], col: RGB | ((p: V, row: number) => RGB)) => to.sheet(list.map((y) => ring(y)), col, (p) => lowPull(p, i, split(p[1])), { flip: k < 0 });
      const cutAt = ys.findIndex((y) => y < -0.115), dye = hem ? (p: V) => (p[1] < end + 0.0178 ? hem : colour) : colour; put(pelvis, ys.slice(0, cutAt + 1), dye); put(leg, ys.slice(cutAt), dye);
      // The hem turns in and closes on the leg, so nothing shows up inside it.
      leg.sheet([ring(end), ring(end, 0.003), ring(end + 0.012, 0.007), ring(end + 0.05, cut === 'skinny' || cut === 'joggers' ? 0.01 : 0.03)].map((q) => q), shade(colour, 0.6), (p) => lowPull(p, i, split(p[1])), { flip: k < 0 });
    }
  };
  if (cut === 'skirt') {
    pelvis.print = { on: trousers, mid: (p) => p[0], at: ([x, y, z], front) => paperOf('skirt', front, Math.atan2(z / 1.25, Math.abs(x)) * 0.165, y) };
    pants(shape.skirt, waist - 0.03, shade(trousers, 0.85), -0.005);
    // Knife pleats, hung from the waist and lying on the thighs.
    const n = 20, per = 4, ys = span(waist + 0.001, -0.235, 15), rx = table(her ? [[0.128, 0.0965, 0.1145], [0.09, 0.0995, 0.122], [0.03, 0.111, 0.146], [-0.05, 0.127, 0.17], [-0.14, 0.144, 0.19], [-0.235, 0.16, 0.207]] : [[0.128, 0.1195, 0.1505], [0.09, 0.122, 0.155], [0.03, 0.13, 0.17], [-0.05, 0.142, 0.19], [-0.14, 0.157, 0.207], [-0.235, 0.172, 0.222]]);
    // Seated, the front lies along the thighs and the back is tucked under them.
    pelvis.seated = ([x, y, z]) => { const t = 1 - smoothstep(-0.13, 0.07, y), wx = rx(y), wz = rx(y, 2), a = Math.atan2(z / wz, x / wx), r = Math.hypot(x / wx, z / wz); return [lerp(x, Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.7 * (her ? 0.0815 : 0.092) * r, t), y, lerp(z, Math.sin(a) * (b.hip + 0.079) * r, t)]; };
    pelvis.striding = ([x, y]) => x * (1 - 0.34 * smoothstep(-0.02, -0.235, y));
    pelvis.sheet(ys.map((y) => Array.from({ length: n * per }, (_, j): V => { const u = (j % per) / per, open = smoothstep(0.1, -0.2, y), a = ((j - (u > 0.7 ? 0.62 : 0)) / (n * per)) * TAU, r = 1 + open * (u > 0.7 ? -0.05 : 0.03 * u); return [Math.cos(a) * rx(y) * r, y, Math.sin(a) * rx(y, 2) * r]; })), (p) => (p[1] > waist - 0.026 ? shade(trousers, 0.82) : trousers), trunk, { both: true }); pelvis.seated = pelvis.striding = null;
  } else {
    pants(shape[cut], waist - 0.005, trousers, 0, cut === 'shorts' ? lowSecond ?? shade(trousers, 0.84) : cut === 'joggers' ? lowSecond ?? shade(trousers, 0.7) : undefined);
    if (tucked && cut === 'joggers') {
      // An elastic band, gathered, and a cord tied in front.
      const band = lowSecond ?? shade(trousers, 0.84), half = her ? 0.0155 : 0.018, ring = (y: number, g: number): V[] => Array.from({ length: 88 }, (_, j) => { const a = (j / 88) * TAU, q = g + (g > 0.001 && j % 2 ? 0.0011 : 0); return [round(y, 3) + Math.cos(a) * (round(y) + q), y, Math.sin(a) * (round(y, 2) + q)]; }), at = (y: number, z: number, g: number): THREE.Vector3 => { const w = round(y, 2) + g; return new THREE.Vector3(round(y, 3) + (round(y) + g) * Math.sqrt(Math.max(0, 1 - (z / w) ** 2)), y, z); };
      pelvis.sheet([ring(waist, -0.012), ring(waist, 0.0006), ring(waist - 0.002, 0.0026), ring(waist - half, 0.0034), ring(waist - half * 2 + 0.002, 0.0026), ring(waist - half * 2, 0.0002)], band, trunk);
      const cord = lowSecond ? WHITE : trousers[0] + trousers[1] + trousers[2] > 1.2 ? shade(trousers, 0.55) : WHITE, y = waist - half, tie = (p: [number, number, number][]) => pelvis.solid(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(([a, z, g]) => at(a, z, g))), 18, 0.0017, 7), cord, trunk);
      for (const s of [-1, 1]) { tie([[y, s * 0.021, 0.0026], [y, s * 0.012, 0.0052], [y - 0.002, 0, 0.0066]]); tie([[y - 0.002, 0, 0.0066], [y + 0.007, s * 0.011, 0.0074], [y - 0.004, s * 0.02, 0.006], [y - 0.007, s * 0.008, 0.0072], [y - 0.002, 0, 0.0076]]); tie([[y - 0.002, 0, 0.007], [y - 0.02, s * 0.007, 0.0066], [y - 0.045, s * 0.0085, 0.005], [y - 0.066 - s * 0.004, s * 0.0075, 0.0045]]); pelvis.solid(new THREE.CylinderGeometry(0.0023, 0.0023, 0.008, 10), SILVER, trunk, new THREE.Matrix4().setPosition(at(y - 0.069 - s * 0.004, s * 0.0075, 0.0045))); }
      pelvis.solid(new THREE.SphereGeometry(0.0036, 12, 10), cord, trunk, new THREE.Matrix4().setPosition(at(y - 0.002, 0, 0.0074)));
    } else if (tucked) {
      // A slim belt that covers the top of the trousers and the tail of the shirt, with a small flat buckle that follows its curve.
      const leather: RGB = kit ? [0.12, 0.06, 0.025] : BLACK, metal: RGB = [0.4, 0.4, 0.41], half = her ? 0.0125 : 0.015, top = waist, low = top - half * 2, mid = top - half, thick = 0.0028;
      const ring = (y: number, g: number): V[] => Array.from({ length: 44 }, (_, j) => { const a = (j / 44) * TAU; return [round(y, 3) + Math.cos(a) * (round(y) + g), y, Math.sin(a) * (round(y, 2) + g)]; }), at = (y: number, z: number, g: number): V => { const w = round(y, 2) + g; return [round(y, 3) + (round(y) + g) * Math.sqrt(Math.max(0, 1 - (z / w) ** 2)), y, z]; };
      pelvis.sheet([ring(top, -0.012), ring(top, 0.0006), ring(top - 0.002, thick), ring(low + 0.002, thick), ring(low, 0.0004)], leather, trunk);
      for (const a of [0.62, -0.62, 2.25, -2.25, Math.PI]) { const x = round(mid, 3) + Math.cos(a) * (round(mid) + thick), z = Math.sin(a) * (round(mid, 2) + thick), m = new THREE.Matrix4().makeRotationY(-Math.atan2(Math.sin(a) / round(mid, 2), Math.cos(a) / round(mid))).setPosition(x, mid, z); pelvis.solid(new THREE.BoxGeometry(0.0036, half * 2 + 0.006, 0.008), shade(trousers, 0.92), trunk, m); }
      const wire = (pts: [number, number][], r: number, closed: boolean, out: number, col: RGB, n: number) => pelvis.solid(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([y, z]) => new THREE.Vector3(...at(mid + y, z, thick + out))), closed), n, r, 5, closed), col, trunk);
      const h = half - 0.0012, w = her ? 0.0125 : 0.015, c = 0.003;
      const quarter = (y: number, z: number): [number, number][] => [0.15, 0.5, 0.85].map((t) => { const a = (t * Math.PI) / 2; return [y * (h - c + c * Math.cos(y * z > 0 ? a : Math.PI / 2 - a)), z * (w - c + c * Math.sin(y * z > 0 ? a : Math.PI / 2 - a))]; });
      wire([[h, 0], ...quarter(1, 1), [0, w], ...quarter(-1, 1), [-h, 0], ...quarter(-1, -1), [0, -w], ...quarter(1, -1)], 0.0011, true, 0.0003, metal, 32); wire([[0, -w], [0, w * 0.2], [0, w]], 0.0008, false, 0.0008, metal, 4);
      wire([[-half, w + 0.013], [0, w + 0.013], [half, w + 0.013]], 0.0015, false, -0.0004, leather, 4); // the loop that holds the end of the strap
    }
  }
  {
    // Legs in ankle socks: all of them under shorts and skirts, only the sock where trousers cover the rest.
    const m = her ? 0.96 : 1.06, limb = table([[-0.02, 0.074 * m, 0.066 * m, 0], [-0.12, 0.073 * m, 0.067 * m, 0], [-0.25, 0.062 * m, 0.06 * m, 0], [-T + 0.03, 0.0485 * m, 0.0475 * m, 0], [-T - 0.03, 0.0455 * m, 0.0445 * m, -0.001], [-T - 0.13, 0.0495 * m, 0.0465 * m, -0.011], [-T - 0.25, 0.0385 * m, 0.0365 * m, -0.007], [-T - S + 0.035, 0.0305 * m, 0.0295 * m, -0.001], [-T - S + 0.005, 0.03 * m, 0.0252 * m, 0], [-T - S - 0.015, 0.029 * m, 0.0232 * m, 0.001], [-T - S - 0.04, 0.0285 * m, 0.022 * m, 0.002]]);
    for (const i of [0, 1]) {
      const k = i ? 1 : -1, ring = (d: number, g = 0): V[] => Array.from({ length: 24 }, (_, j) => { const a = (j / 24) * TAU; return [limb(d, 3) + (limb(d) + g) * Math.cos(a), d - HIP_DROP, k * (b.hip + (limb(d, 2) + g) * Math.sin(a))]; }), pull = (p: V) => lowPull(p, i, 1), top = -T - S + (bare ? 0.085 : 0.075);
      if (bare) leg.sheet(span(cut === 'shorts' ? -0.13 : -0.05, -T - S - 0.03, 26).map((d) => ring(d)), skin, pull, { flip: k < 0 });
      leg.sheet([ring(top, -0.002), ring(top + 0.002, 0.0015), ring(top, 0.0032), ring(top - 0.012, 0.0036), ring(top - 0.016, 0.0024), ...span(top - 0.03, -T - S - 0.04, 6).map((d) => ring(d, 0.0022))], WHITE, pull, { flip: k < 0 });
    }
  }

  // ---------------------------------------------------------------- the top
  const up = new Bolt(), body: Ring[] = her
    ? [[0.092, 0.0885, 0.1075], [0.135, 0.0885, 0.1075], [0.19, 0.089, 0.1115, 0.002], [0.27, 0.105, 0.1275, 0.012], [0.32, 0.107, 0.1345, 0.012], [c - 0.045, 0.096, 0.1405, 0.004], [c - 0.005, 0.083, 0.139, -0.002], [c + 0.024, 0.073, 0.121, -0.005], [c + 0.046, 0.0635, 0.09, -0.006], [c + 0.064, 0.056, 0.0655, -0.005], [c + 0.08, 0.05, 0.053, -0.004]]
    : [[0.092, 0.1115, 0.1435], [0.135, 0.1135, 0.1455], [0.19, 0.1155, 0.1485, 0.002], [0.28, 0.1215, 0.1605, 0.007], [0.35, 0.123, 0.17, 0.008], [c - 0.045, 0.113, 0.1745, 0.004], [c - 0.005, 0.0985, 0.1725, -0.001], [c + 0.026, 0.0865, 0.15, -0.005], [c + 0.05, 0.0745, 0.109, -0.006], [c + 0.069, 0.0655, 0.0775, -0.006], [c + 0.086, 0.058, 0.063, -0.004]];
  if (knit) for (const r of body) if (r[0] < c) { r[1] += 0.004; r[2] += 0.004; }
  const hem = tucked ? waist - 0.03 : 0.006; if (tucked) body.splice(0, 1, ...([[waist - 0.032, -0.006], [waist - 0.006, -0.0045], [waist + 0.012, 0.0005]] as const).map(([y, g]): Ring => [y, round(y) + g, round(y, 2) + g, round(y, 3)])); if (!tucked) { body.splice(0, 2, [hem, round(hem) + 0.0085, round(hem, 2) + 0.0085, round(hem, 3)], [0.07, round(0.07) + 0.009, round(0.07, 2) + 0.009], [0.13, round(0.12) + 0.0065, round(0.12, 2) + 0.007]); }
  const trunkAt = table(body.map((r) => [r[0], r[1], r[2], r[3] ?? 0]));
  /** The cloth's surface at a height and a distance from the buttons. */
  const on = (y: number, z: number, out = 0): V => { const x = trunkAt(y) + out, w = trunkAt(y, 2) + out; return [trunkAt(y, 3) + x * Math.sqrt(Math.max(0, 1 - (z / w) ** 2)), y, z]; };
  const vee = c - (her ? 0.052 : 0.06), slope = 0.4, neck = c + (her ? 0.076 : 0.084), open = c + (her ? 0.055 : 0.06), rib = tucked ? waist + 0.02 : hem + 0.045;
  const sides = 44;
  // Where one colour stops and another starts, as heights and as distances from the buttons at a height.
  const stripes = knit ? [rib, ...(top === 'vest' && !garment(o.top).print ? [0.165, 0.18, 0.2, 0.215] : [])] : kit?.bright ? [0.165, 0.2, 0.265, 0.3, open] : kit?.over === 'apron' ? [(waist + 0.028), c - 0.045] : kit?.over === 'waistcoat' ? [open] : top === 'tee' || top === 'longtee' ? [c + (her ? 0.0535 : 0.058)] : [];
  /** Where a T-shirt stops, below the neck. */ const crew = !kit && (top === 'tee' || top === 'longtee') ? stripes[0] : 0;
  const veed = knit || !!kit?.bright || kit?.over === 'waistcoat', bands = her ? [0.052, 0.077] : [0.064, 0.094], q = sides / 4;
  /** Corners held to a colour's edge at a height: which corner, and how far from the buttons. */
  const pins = (y: number): [number, number][] => [...(veed && y > vee && y < neck ? [[3, Math.max(0.004, (y - vee) * slope)] as [number, number]] : []), ...(kit?.bright && y >= 0.3 && y <= open ? [[5, bands[0]], [7, bands[1]]] as [number, number][] : []), ...(kit?.over === 'apron' && y >= (waist + 0.028) && y <= c - 0.045 ? [[5, 0.082] as [number, number]] : [])];
  const dye = ([x, y, z]: V): RGB => {
    const a = Math.abs(z), v = x > 0 && a < (y - vee) * slope;
    if (knit) return v ? under : y < rib ? second ?? shade(shirt, 0.82) : o.top === 'vest' && ((y > 0.165 && y < 0.18) || (y > 0.2 && y < 0.215)) ? second ?? under : shirt;
    if (crew) return y > crew ? skin : shirt;
    if (kit?.bright) return v || y > open ? shirt : (y > 0.165 && y < 0.2) || (y > 0.265 && y < 0.3) || (y > 0.3 && a > bands[0] && a < bands[1]) ? SILVER : LIME;
    if (kit?.over === 'waistcoat') return v || y > open ? shirt : CLUB;
    if (kit?.over === 'apron') return y < (waist + 0.028) || (x > 0 && y < c - 0.045 && a < 0.082) ? CLUB : shirt;
    return shirt;
  };
  const heights = [...new Set([...eased(body, veed ? 6 : 4).map((r) => r[0]), ...stripes.filter((y) => y > hem)].map((y) => Math.round(y * 1e4) / 1e4))].sort((a, z) => a - z).filter((y, i, a) => stripes.includes(y) || !a.some((q, j) => j !== i && stripes.includes(q) && Math.abs(q - y) < 0.004));
  const ringAt = (y: number, less = 0): V[] => {
    const angles = Array.from({ length: sides }, (_, j) => (j / sides) * TAU), w = trunkAt(y, 2) - less;
    const held = pins(y); if (held.length) { let j0 = 0, a0 = 0; for (const [j1, a1] of [...held.map(([j, e]): [number, number] => [j, Math.asin(clamp(e / w, 0, 1))]), [q, Math.PI / 2] as [number, number]]) { for (let j = j0 + 1; j <= j1; j++) { const t = a0 + ((a1 - a0) * (j - j0)) / (j1 - j0); angles[j] = t; angles[sides - j] = TAU - t; } j0 = j1; a0 = a1; } }
    // Above a T-shirt there is only the neck, which the skin runs into without a step.
    const bareNeck = crew && y > crew ? Math.sin(Math.min(1, (y - crew) / (c + 0.08 - crew)) * 1.5708) : 0, nr = her ? 0.94 : 1.06;
    return angles.map((a) => [lerp(trunkAt(y, 3), 0, bareNeck) + Math.cos(a) * lerp(trunkAt(y) - less, 0.0392 * nr, bareNeck), y, Math.sin(a) * lerp(w, 0.041 * nr, bareNeck)]);
  };
  // Measured along the cloth, not straight up, so that a print does not stretch over the shoulders.
  const run = [[-0.1, -0.1], [c - 0.09, c - 0.09]]; for (let y = c - 0.085, v = c - 0.09; y < neck + 0.01; y += 0.005) { v += Math.hypot(0.005, trunkAt(y, 1) - trunkAt(y - 0.005, 1)); run.push([y, v]); } const along = table(run);
  up.print = { on: shirt, mid: (p) => p[0] - trunkAt(p[1], 3), at: ([x, y, z], front) => paperOf('trunk', front, Math.atan2(z / trunkAt(y, 2), Math.abs(x - trunkAt(y, 3)) / trunkAt(y)) * (her ? 0.128 : 0.156), along(y) + (her ? 0.035 : 0)) };
  up.sheet(heights.map((y) => ringAt(y)), veed || kit || crew ? dye : shirt, trunk, { flip: true });
  if (!tucked) up.sheet([ringAt(hem + 0.03, 0.007), ringAt(hem + 0.004, 0.005), ringAt(hem)], shade(shirt, 0.6), trunk, { flip: true });
  // Neck, between the shoulders and the head.
  const neckRows = span(neck - 0.03, neck + 0.085, 7).map((y) => { const t = smoothstep(neck - 0.01, neck + 0.085, y), r = her ? 0.94 : 1.06; return Array.from({ length: 20 }, (_, j): V => { const a = (j / 20) * TAU; return [t * 0.014 + Math.cos(a) * 0.0425 * r, y, Math.sin(a) * 0.0445 * r]; }); });
  up.sheet(neckRows, skin, ([, y]) => { const t = smoothstep(neck, neck + 0.08, y); return [[BONES.torso, 1 - t], [BONES.head, t]]; }, { flip: true });

  const lay = (y: number, z: number, g: THREE.BufferGeometry, col: RGB, out = 0.0005) => { const p = on(y, z, out), u = on(y + 0.01, z, out), l = on(y, z + 0.01, out), q = on(y, z - 0.01, out); up.solid(g, col, trunk, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, -Math.atan2(q[0] - l[0], 0.02), -Math.atan2(u[0] - p[0], 0.01))).setPosition(...p)); };
  const cord = (pts: [number, number][], r: number, col: RGB) => up.solid(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([y, z]) => new THREE.Vector3(...on(y, z, r * 0.2)))), pts.length * 6, r, 6), col, trunk);
  const piping = (r: number, col: RGB) => { const run = neck - vee - 0.012, pts = [...span(1, 0.06, 6).map((u): [number, number] => [vee + u * run, -u * run * slope]), [vee - 0.001, 0] as [number, number], ...span(0.06, 1, 6).map((u): [number, number] => [vee + u * run, u * run * slope])]; cord(pts, r, col); };
  const wideNeck = her ? 0.057 : 0.066;
  if (collared || knit) {
    up.solid(collar(neck, wideNeck), knit ? under : second ?? shade(shirt, kit ? 0.86 : 0.78), trunk);
    if (!knit) { // the placket: a flat strip that follows the chest, and its buttons
      const strip = span(c + 0.062, kit?.over === 'apron' ? c - 0.036 : c - 0.062, 9).map((y) => [-0.0135, -0.0125, 0.0125, 0.0135].map((z, j) => on(y, z, j === 1 || j === 2 ? 0.0024 : -0.0006))); up.sheet(strip, shade(shirt, 0.93), trunk, { open: true });
      for (let i = 0; i < (kit?.over === 'apron' ? 2 : 3); i++) up.solid(new THREE.SphereGeometry(0.0042, 10, 8).scale(0.6, 1, 1), shade(WHITE, 0.85), trunk, new THREE.Matrix4().makeTranslation(...on(c + 0.036 - i * 0.038, 0, 0.0026)));
    }
  } else if (top === 'zip' || top === 'mock') { // a collar that stands up, and a zip down the chest
    const k = wideNeck, high = top === 'zip' ? 0.036 : 0.028; up.solid(new THREE.LatheGeometry([[0.95, -0.016], [0.915, 0.002], [0.88, high * 0.62], [0.862, high - 0.003], [0.85, high], [0.835, high - 0.003], [0.82, 0.004]].map(([r, y]) => new THREE.Vector2(r * k, y)), 40).scale(1, 1, 1.04), second ?? (top === 'zip' ? shade(shirt, 0.9) : shade(shirt, 0.86)), trunk, new THREE.Matrix4().makeTranslation(-0.003, neck - 0.002, 0));
    if (top === 'zip') { up.sheet(span(c + 0.074, c - 0.075, 11).map((y) => [-0.0075, -0.0065, 0.0065, 0.0075].map((z, j) => on(y, z, j === 1 || j === 2 ? 0.0019 : -0.0006))), shade(shirt, 0.62), trunk, { open: true }); up.sheet(span(c + 0.074, c - 0.071, 11).map((y) => [-0.0022, -0.0016, 0.0016, 0.0022].map((z, j) => on(y, z, j === 1 || j === 2 ? 0.0031 : 0.0008))), SILVER, trunk, { open: true }); lay(c + 0.03, 0, new THREE.BoxGeometry(0.0028, 0.016, 0.0058), SILVER, 0.0038); }
  } else if (crew) { const ringed = (y: number, g: number) => ringAt(y, -g); up.sheet([ringed(crew - 0.0165, -0.0006), ringed(crew - 0.0155, 0.0016), ringed(crew - 0.006, 0.0024), ringed(crew + 0.0005, 0.0022), ringed(crew + 0.0022, 0.0008), ringed(crew + 0.0016, -0.002)], second ?? shade(shirt, 0.86), trunk, { flip: true }); } else up.solid(new THREE.LatheGeometry([[1.03, -0.0175], [1.018, -0.0165], [0.955, -0.004], [0.915, 0.0025], [0.895, 0.0035], [0.878, 0.001], [0.875, -0.008]].map(([r, y]) => new THREE.Vector2(r * wideNeck, y)), 48).scale(0.955, 1, 1.035), second ?? shade(shirt, 0.86), trunk, new THREE.Matrix4().makeRotationZ(-0.09).setPosition(-0.003, neck - 0.001, 0));
  if (knit) piping(0.0046, second ?? shade(shirt, 0.74)); else if (kit?.over === 'waistcoat' || kit?.bright) piping(0.003, kit.bright ? SILVER : shade(CLUB, 0.6));
  if (!kit && garment(o.top).maker) { /* the maker's mark is on the cloth */ } else if (!kit) for (const k of [-1, 1]) lay(c - 0.085, -b.shoulder * 0.45 + k * 0.0062, new THREE.BoxGeometry(0.0016, 0.021, 0.0034).rotateX(k * -0.55), second ?? (pale && shirt[0] + shirt[1] + shirt[2] > 1.8 ? [0.1, 0.12, 0.2] : WHITE), 0.0006);
  else {
    if (kit.over === 'pockets' && !kit.bright) for (const k of [-1, 1]) { const z = k * b.shoulder * 0.46, patch = (y0: number, y1: number, half: number, out: number, col: RGB) => up.sheet(span(y0, y1, 5).map((y) => [-1, -0.94, -0.3, 0.3, 0.94, 1].map((u) => on(y, z + u * half, Math.abs(u) < 1 && y < y0 + 1e-6 && y > y1 - 1e-6 ? out : -0.001))), col, trunk, { open: true }); patch(c - 0.058, c - 0.118, 0.029, 0.0028, shade(shirt, 0.92)); patch(c - 0.05, c - 0.067, 0.0305, 0.005, shade(shirt, 0.78)); }
    if (kit.over === 'apron') {
      for (const k of [-1, 1]) cord([[c - 0.046, k * 0.077], [c - 0.02, k * 0.072], [c + 0.01, k * 0.066], [c + 0.034, k * 0.058], [c + 0.056, k * 0.047]], 0.0045, CLUB);
      up.sheet(span(0.245, 0.18, 4).map((y) => [-1, -0.95, -0.3, 0.3, 0.95, 1].map((u) => on(y, u * 0.058, Math.abs(u) < 1 ? 0.003 : -0.001))), shade(CLUB, 1.6), trunk, { open: true });
    }
    if (kit.over === 'waistcoat') for (let i = 0; i < 4; i++) up.solid(new THREE.SphereGeometry(0.0055, 10, 8).scale(0.6, 1, 1), GOLD, trunk, new THREE.Matrix4().makeTranslation(...on(vee - 0.022 - i * 0.045, 0, 0.001)));
    lay(c - 0.03, -b.shoulder * (kit.over === 'apron' ? 0.68 : 0.46), new THREE.BoxGeometry(0.003, 0.013, 0.034), GOLD, 0.0025); // name badge
  }

  // ---------------------------------------------------------------- arms: a sleeve set into the armhole, and the arm in it
  const a = her ? 0.84 : 1.04, U = b.upper, F = b.fore, loose = top === 'sweater' ? 1.1 : 1, sleeve = top === 'vest' ? under : shirt, rest = restBones(b), yc = c - (her ? 0.024 : 0.028), hy = her ? 0.048 : 0.056, hx = her ? 0.054 : 0.065;
  const arm = table([[0, 0.048 * a, 0.047 * a], [0.08, 0.049 * a, 0.0485 * a], [U * 0.6, 0.0435 * a, 0.0445 * a], [U, 0.0365 * a, 0.0375 * a], [U + 0.06, 0.0398 * a, 0.0395 * a], [U + 0.15, 0.0335 * a, 0.0345 * a], [U + F, 0.0245 * a, 0.027 * a]]);
  // Bare, it runs on into the hand, which is modelled to the same size there.
  const hand = her ? 0.82 : 1.05, limb: typeof arm = (d, k = 1) => lerp(arm(d, k), (k === 2 ? 0.0233 : 0.026) * hand - 0.006 * smoothstep(U + F - 0.013, U + F + 0.008, d), smoothstep(U + F - 0.12, U + F - 0.014, d));
  const cloth = table(long ? [[0, 0.055 * a, 0.054 * a], [0.08, 0.0555 * a, 0.055 * a], [U * 0.6, 0.0505 * a * loose, 0.0515 * a * loose], [U, 0.0455 * a * loose, 0.0465 * a * loose], [U + 0.08, 0.0455 * a * loose, 0.046 * a * loose], [U + F * 0.72, 0.0395 * a * loose, 0.0405 * a * loose], [U + F - 0.02, 0.0345 * a, 0.0365 * a]] : [[0, 0.055 * a, 0.054 * a], [0.08, 0.056 * a, 0.0555 * a], [U * 0.62, 0.0545 * a, 0.0555 * a]]);
  const n = 28, tmp = new THREE.Vector3();
  for (const i of [0, 1]) {
    const k = i ? 1 : -1, m = rest[BONES.upper + i], ring = (r: (d: number, k?: number) => number, d: number, g = 0): V[] => Array.from({ length: n }, (_, j) => { const t = (j / n) * TAU; tmp.set(Math.cos(t) * (r(d) + g), -d, k * Math.sin(t) * (r(d, 2) + g)).applyMatrix4(m); return [tmp.x, tmp.y, tmp.z]; });
    const elbow = (d: number, held = 1): Pull => { const e = smoothstep(U - 0.05, U + 0.05, d); const up = held * held; return [[BONES.torso, (1 - held) ** 2], [BONES.cap + i, 2 * held * (1 - held)], [BONES.upper + i, up * (1 - e)], [BONES.fore + i, up * e]]; };
    // The armhole lies on the shirt itself; from there the cloth rounds the shoulder and runs down the arm.
    const hole: V[] = [], face: V[] = []; for (let j = 0; j < n; j++) {
      const t = (j / n) * TAU, y = yc + Math.sin(t) * hy, x = Math.cos(t) * hx * (Math.sin(t) > 0 ? 1 - 0.12 * Math.sin(t) : 1), z = (px: number, py: number) => k * trunkAt(py, 2) * Math.sqrt(Math.max(0.02, 1 - ((px - trunkAt(py, 3)) / trunkAt(py)) ** 2)); hole.push([x, y, z(x, y)]);
      const e = 0.004, nx = -(z(x + e, y) - z(x - e, y)) / (2 * e) * k, ny = -(z(x, y + e) - z(x, y - e)) / (2 * e) * k, l = Math.hypot(nx, ny, 1); face.push([nx / l, ny / l, k / l]);
    }
    const D1 = 0.082, first = ring(cloth, D1), next = ring(cloth, D1 + 0.01);
    const caps = span(0, 1, 7).slice(0, -1).map((u) => hole.map((h, j): V => { const u2 = u * u, u3 = u2 * u, q = first[j], w = next[j], top = Math.sin((j / n) * TAU), f = face[j], along = f[2] * k - f[1] * 0.42, out = [-f[0] * along, -0.42 - f[1] * along, k - f[2] * along], t0 = [0, 1, 2].map((x) => out[x] * (0.075 + 0.03 * Math.max(0, top)) + f[x] * 0.022), t1 = [0, 1, 2].map((x) => (w[x] - q[x]) * 7.5); return [0, 1, 2].map((x) => (2 * u3 - 3 * u2 + 1) * h[x] + (u3 - 2 * u2 + u) * t0[x] + (3 * u2 - 2 * u3) * q[x] + (u3 - u2) * t1[x]) as V; }));
    const end = long ? U + F - 0.02 : U * 0.62, cuff = long ? 0.034 : 0.012, ds = [...span(D1, end - cuff, long ? 17 : 5), end - cuff + 0.0005, end], tubes = ds.map((d) => ring(cloth, d, long && knit && d > end - cuff ? 0.0008 : 0)), rows = [...caps, ...tubes], total = caps.length;
    const back = m.clone().invert(), arm3 = new THREE.Vector3(); up.print = { on: shirt, mid: (p) => arm3.set(...p).applyMatrix4(back).x, at: (p, front) => { arm3.set(...p).applyMatrix4(back); return paperOf('sleeve', front, Math.atan2(arm3.z * k, Math.abs(arm3.x)) * 0.052, arm3.y); } };
    up.sheet(rows, (_p, r) => (r >= rows.length - 2 ? (top === 'vest' ? null : second) ?? shade(sleeve, 0.82) : sleeve), (_p, r) => (r < total ? elbow(0, (r / total) ** 1.15) : elbow(ds[r - total], 1)), { flip: k < 0, first: face });
    up.sheet([ring(cloth, end), ring(cloth, end, -0.003), ring(cloth, end - 0.02, long ? -0.006 : -0.0085)], shade(sleeve, 0.5), () => elbow(end), { flip: k < 0 });
    if (top === 'vest') up.solid(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hole.map((h, j) => new THREE.Vector3(h[0] + face[j][0] * 0.0008, h[1] + face[j][1] * 0.0008, h[2] + face[j][2] * 0.0008)), true), 56, 0.004, 6, true), second ?? shade(shirt, 0.74), () => [[BONES.torso, 1]]);
    const from = long ? U + F - 0.05 : U * 0.42; const ds2 = [...span(from, U + F - 0.013, long ? 4 : 20), U + F - 0.006, U + F + 0.001, U + F + 0.008]; up.sheet(ds2.map((d) => ring(limb, d)), skin, (_p, r) => elbow(ds2[r]), { flip: k < 0 });
    if (gloves[i]) { const w = [U + F - 0.03, U + F - 0.028, U + F + 0.006]; up.sheet([ring(arm, w[0], 0.0004), ring(arm, w[1], 0.0022), ring(arm, w[2], 0.0022)], cuffOf(gloves[i]!), () => elbow(U + F), { flip: k < 0 }); } // glove
  }

  const pg = pelvis.geometry(), lg = leg.geometry(), all = join(pg, lg); all.addGroup(0, pelvis.size, 0); all.addGroup(pelvis.size, leg.size, 1); pg.dispose(); lg.dispose();
  return { upper: up.geometry(), lower: all };
}
function join(a: THREE.BufferGeometry, b: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color', 'uv', 'skinIndex', 'skinWeight']) { const x = a.attributes[k], y = b.attributes[k], C = x.array.constructor as Uint16ArrayConstructor, v = new C(x.array.length + y.array.length); v.set(x.array); v.set(y.array, x.array.length); g.setAttribute(k, new THREE.BufferAttribute(v, x.itemSize)); }
  if (a.userData.seat.some((v: number) => v)) { g.morphTargetsRelative = true; g.morphAttributes.position = [new THREE.Float32BufferAttribute([...a.userData.seat, ...b.userData.seat], 3), new THREE.Float32BufferAttribute([...a.userData.step, ...b.userData.step], 3)]; }
  const n = a.attributes.position.count; g.setIndex([...a.index!.array, ...Array.from(b.index!.array, (i) => i + n)]); return g;
}

/** Folded polo collar, open at the throat (+X). */
function collar(y: number, r: number): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], n = 40, rows: [number, number][] = [[0.004, -0.014], [0.002, 0.018], [0.0055, 0.0225], [0.0105, 0.02], [0.0165, 0.004], [0.0195, -0.011], [0.016, -0.0125]];
  for (let i = 0; i <= n; i++) {
    const a = 0.2 + (i / n) * (TAU - 0.4), front = Math.exp(-((Math.min(a, TAU - a) / 0.62) ** 2));
    rows.forEach(([out, up], k) => pos.push(Math.cos(a) * (r + out * (k > 3 ? 1 + front * 0.45 : 1)) - 0.003 + front * 0.004, y + up - front * (k > 3 ? 0.03 : 0.016) - (Math.cos(a) + 1) * 0.004, Math.sin(a) * (r + out) * 1.02));
  }
  const m = rows.length, one = pos.length / 3; pos.push(...pos);
  for (let i = 0; i < n; i++) for (let k = 0; k < m - 1; k++) { const p = i * m + k, q = p + one; idx.push(p, p + 1, p + m, p + 1, p + m + 1, p + m, q, q + m, q + 1, q + 1, q + m, q + m + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
