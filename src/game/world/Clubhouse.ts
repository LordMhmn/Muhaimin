import * as THREE from 'three';
import { rng } from '../../../shared/math';
import { LIGHT } from './Light';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { groundHeight, pathSdf, teeSdf } from '../../../shared/course';
import { FURNITURE, HOUSE, PATIO, ROOMS, SEAT_OUT, STEPS, VERANDA, fromHouse, type Furniture } from '../../../shared/clubhouse';
import { STONE, Solids, WOOD, WOOD_DARK, box, cyl } from './Props';
import type { Plant } from './Scatter';
import { canvas } from './textures';

type V = [number, number, number];
/** Heights above the levelled ground: patio, veranda floor, underside of the roof. */
const P = PATIO.y - HOUSE.ground, G = VERANDA.y - HOUSE.ground, TOP = G + 2.95;
export const PLASTER: V = [0.77, 0.72, 0.61], TRIM: V = [0.84, 0.81, 0.73], TEAK: V = [0.36, 0.205, 0.105], DECK: V = [0.4, 0.265, 0.155], RATTAN: V = [0.4, 0.27, 0.15], CUSHION: V = [0.8, 0.76, 0.66], GREEN: V = [0.035, 0.15, 0.1], BRASS: V = [0.62, 0.42, 0.16];
export const mul = (c: V, k: number): V => [c[0] * k, c[1] * k, c[2] * k];
export const soft = (w: number, h: number, d: number, r = 0.02, n = 1) => new RoundedBoxGeometry(w, h, d, n, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
const { u: HU, v0: BACK, v1: FRONT } = VERANDA, MID = (BACK + FRONT) / 2, DEEP = FRONT - BACK, WALL = ROOMS.v1;
/** Where the columns stand along the front, and down the sides. */
const COLS = [-9.2, -6.15, -2.45, 2.45, 6.15, 9.2], SIDES = [5.95, 2.6, -0.6, -3.8];

/** A square beam from one point to another. */
export function beam(s: Solids, c: V, a: V, b: V, w: number, h = w): void {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), m = new THREE.Matrix4().lookAt(A, B, new THREE.Vector3(0, 1, 0)); m.setPosition(A.clone().lerp(B, 0.5));
  s.add(box(w, h, A.distanceTo(B)).toNonIndexed().applyMatrix4(m), c);
}
/** Clay tiles, a metre and a half each way. */
export function tiles(): THREE.CanvasTexture {
  const n = 512, rows = 5, cols = 7, [c, g] = canvas(n, n), r = rng(515), h = n / rows, w = n / cols;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = i * w, y = j * h, hue = 7 + r() * 8, sat = 58 + r() * 12, l = 30 + r() * 8, f = g.createLinearGradient(x, 0, x + w, 0);
    f.addColorStop(0, `hsl(${hue} ${sat}% ${l * 0.52}%)`); f.addColorStop(0.2, `hsl(${hue} ${sat}% ${l * 0.92}%)`); f.addColorStop(0.5, `hsl(${hue + 3} ${sat}% ${l * 1.2}%)`); f.addColorStop(0.85, `hsl(${hue} ${sat}% ${l * 0.85}%)`); f.addColorStop(1, `hsl(${hue} ${sat}% ${l * 0.5}%)`);
    g.fillStyle = f; g.fillRect(x, y, w + 1, h + 1);
    const d = g.createLinearGradient(0, y, 0, y + h); d.addColorStop(0, 'rgba(30,8,4,.62)'); d.addColorStop(0.16, 'rgba(30,8,4,.12)'); d.addColorStop(0.8, 'rgba(255,190,140,0)'); d.addColorStop(1, 'rgba(255,200,150,.2)'); g.fillStyle = d; g.fillRect(x, y, w + 1, h + 1);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.repeat.set(1 / 1.7, 1 / 1.7); return t;
}
/** Hipped roofs: each is a stack of rectangles, half sizes and height, sloping from one to the next. Texture runs in metres down the slope. */
export class Roof {
  private pos: number[] = []; private uv: number[] = [];
  add(rings: V[], v0 = 0, u0 = 0): this {
    for (let k = 0; k + 1 < rings.length; k++) {
      const [a, b, y] = rings[k], [c, d, Y] = rings[k + 1];
      const side = (p: V[], along: 0 | 2) => { const run = Math.hypot(Y - y, along === 0 ? b - d : a - c); for (const i of [0, 1, 2, 0, 2, 3]) { const q = p[i]; this.pos.push(q[0] + u0, q[1], q[2] + v0); this.uv.push(q[along], i > 1 ? run : 0); } };
      side([[-a, y, b], [a, y, b], [c, Y, d], [-c, Y, d]], 0); side([[a, y, -b], [-a, y, -b], [-c, Y, -d], [c, Y, -d]], 0);
      side([[a, y, b], [a, y, -b], [c, Y, -d], [c, Y, d]], 2); side([[-a, y, -b], [-a, y, b], [-c, Y, d], [-c, Y, -d]], 2);
    }
    return this;
  }
  geometry(): THREE.BufferGeometry { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.computeVertexNormals(); return g; }
}
/** The eaves, where the pitch steepens, and the short ridge: one broad roof over everything. */
const RISE = 4.05, MAIN: V[] = [[HU + 1.35, DEEP / 2 + 1.35, TOP - 0.2], [HU - 0.5, DEEP / 2 - 0.5, TOP + 0.5], [3.1, 0.04, TOP + RISE]];
/** Lamps over the veranda. */
const PENDANTS: [number, number][] = [[-7.6, 5.4], [-4.1, 5.4], [0, 5.4], [4.1, 5.4], [7.6, 5.4], [-7.8, -1.2], [7.8, -1.2]];
/** The glazed doors along the front, either side of the way in. */
const BAYS = [-4.75, -2.75, 2.75, 4.75];

function shell(s: Solids): void {
  const r = rng(88), pw = PATIO.u * 2, pd = PATIO.v1 - FRONT, { front, side } = STEPS;
  // The plinth, faced in stone under a moulded edge, and the patio in big pale flags.
  s.add(box(HU * 2 + 0.24, G + 0.6, DEEP + 0.24), mul(STONE, 0.86), 0, (G - 0.6) / 2 - 0.04, MID); s.add(soft(HU * 2 + 0.4, 0.09, DEEP + 0.4, 0.03), mul(STONE, 1.12), 0, G - 0.075, MID);
  s.add(box(pw, 1.2, pd), mul(STONE, 0.62), 0, P - 0.62, FRONT + pd / 2); for (let i = 0, nu = 16, nv = 4; i < nu * nv; i++) { const w = pw / nu, d = pd / nv, k = 0.98 + r() * 0.16; s.add(box(w - 0.022, 0.03, d - 0.022), mul([0.56, 0.5, 0.41], k), PATIO.u * -1 + ((i % nu) + 0.5) * w, P - 0.012, FRONT + (Math.floor(i / nu) + 0.5) * d); }
  s.add(soft(pw + 0.3, 0.5, 0.26, 0.03), mul(STONE, 1.02), 0, P - 0.25, PATIO.v1 + 0.1); for (const k of [-1, 1]) s.add(soft(0.26, 0.5, pd + 0.2, 0.03), mul(STONE, 1.02), k * (PATIO.u + 0.1), P - 0.25, FRONT + pd / 2);
  // Steps, with a low cheek on either side.
  const N = 3, h = (G - P) / N; for (let i = 0; i < N; i++) { const y = G - (i + 0.5) * h - 0.005, d = (front.v - FRONT) / N, w = (-HU - side.u) / N; s.add(soft(front.u * 2, h, d + 0.04, 0.018), mul(STONE, 1.14), 0, y - h / 2 + 0.0, FRONT + (i + 0.5) * d); s.add(soft(w + 0.04, h, side.v1 - side.v0, 0.018), mul(STONE, 1.14), -HU - (i + 0.5) * w, y - h / 2, (side.v0 + side.v1) / 2); }
  s.add(box(-HU - side.u, P + 0.5, side.v1 - side.v0 - 0.03), mul(STONE, 0.8), (side.u - HU) / 2, P / 2 - 0.25, (side.v0 + side.v1) / 2);
  for (const k of [-1, 1]) { s.add(soft(0.26, G + 0.5, front.v - FRONT + 0.1, 0.03), mul(STONE, 0.95), k * (front.u + 0.13), G / 2 - 0.22, (FRONT + front.v) / 2); const v = k < 0 ? side.v0 - 0.13 : side.v1 + 0.13; s.add(soft(-HU - side.u + 0.1, G + 0.5, 0.26, 0.03), mul(STONE, 0.95), (side.u - HU) / 2, G / 2 - 0.22, v); }

  // Boards on the veranda.
  for (let i = 0, n = 34; i < n; i++) { const d = DEEP / n; s.add(box(HU * 2 + 0.06, 0.05, d - 0.01), mul(DECK, 0.84 + r() * 0.24), 0, G - 0.025, BACK + (i + 0.5) * d); }
  // The rooms: rendered walls on a stone foot, a picture rail, and a band of timber under the ceiling.
  const RU = ROOMS.u, rd = WALL - BACK, rm = (WALL + BACK) / 2; s.add(box(RU * 2 - 0.1, TOP - G, rd - 0.06), PLASTER, 0, (TOP + G) / 2, rm); s.add(box(RU * 2 + 0.02, 0.34, rd + 0.04), mul(STONE, 0.95), 0, G + 0.17, rm); s.add(box(RU * 2 + 0.06, 0.05, rd + 0.1), TRIM, 0, G + 0.365, rm); s.add(box(RU * 2 + 0.03, 0.09, rd + 0.05), TRIM, 0, G + 2.5, rm); s.add(box(RU * 2 + 0.02, 0.26, rd + 0.04), TEAK, 0, TOP - 0.24, rm);
  const frame = (w: number, h: number, y: number, put: (g: THREE.BufferGeometry, c: V, x: number, y: number, z: number) => void, bars: number, rows: number[]) => { for (const k of [-1, 1]) put(soft(0.09, h, 0.12, 0.012), TRIM, (k * w) / 2, y, 0.03); put(soft(w + 0.17, 0.1, 0.14, 0.012), TRIM, 0, y + h / 2 + 0.02, 0.03); for (let i = 1; i < bars; i++) put(box(i * 2 === bars ? 0.075 : 0.032, h, 0.06), TRIM, -w / 2 + (i * w) / bars, y, 0.02); for (const q of rows) put(box(w, 0.032, 0.05), TRIM, 0, G + q, 0.02); };
  for (const u of BAYS) { frame(1.42, 2.2, G + 1.1, (g, c, x, y, z) => s.add(g, c, u + x, y, WALL + z), 4, [0.75, 1.25, 1.75]); s.add(box(1.42, 0.3, 0.05), TRIM, u, G + 0.15, WALL + 0.02); }
  frame(1.9, 2.3, G + 1.15, (g, c, x, y, z) => s.add(g, c, x, y, WALL + z), 2, []); for (const k of [-1, 1]) { s.add(box(0.86, 0.62, 0.06), mul(TEAK, 0.9), k * 0.47, G + 0.38, WALL + 0.026); s.add(soft(0.62, 0.4, 0.05, 0.012), mul(TEAK, 1.12), k * 0.47, G + 0.38, WALL + 0.045); for (const x of [0.1, 0.84]) s.add(box(0.1, 2.24, 0.07), TEAK, k * x, G + 1.13, WALL + 0.025); s.add(box(0.8, 0.1, 0.07), TEAK, k * 0.47, G + 2.2, WALL + 0.025); s.add(cyl(0.013, 0.013, 0.34, 10), BRASS, k * 0.1, G + 1.12, WALL + 0.1); }
  // Shuttered windows round the sides and the back.
  const shutter = (put: (g: THREE.BufferGeometry, c: V, x: number, y: number, z: number, rx?: number) => void) => { frame(1.2, 1.3, G + 1.55, put, 2, [1.55]); put(soft(1.44, 0.07, 0.2, 0.012), TRIM, 0, G + 0.87, 0.07); for (const k of [-1, 1]) { const x = k * 0.93; for (const e of [-0.235, 0.235]) put(box(0.05, 1.34, 0.05), GREEN, x + e, G + 1.55, 0.04); for (const y of [0.9, 1.55, 2.2]) put(box(0.5, 0.06, 0.05), GREEN, x, G + y, 0.04); for (let i = 0; i < 18; i++) put(box(0.43, 0.052, 0.012), mul(GREEN, 1.25), x, G + 0.96 + i * 0.068 + (i > 8 ? 0.03 : 0), 0.04, 0.6); } };
  const onWall = (u: number, v: number, turn: number) => { const c = Math.cos(turn), n = Math.sin(turn); shutter((g, col, x, y, z, rx = 0) => s.add((g.index ? g.toNonIndexed() : g).applyMatrix4(new THREE.Matrix4().makeRotationX(rx)), col, u + x * c + z * n, y, v - x * n + z * c, 0, turn, 0)); }; for (const k of [-1, 1]) onWall(k * (RU - 0.05), -2.7, (k * Math.PI) / 2); for (const u of [-3.6, 0, 3.6]) onWall(u, BACK + 0.03, Math.PI);

  // Square white columns on stone feet, with a capital and a pair of braces.
  const column = (u: number, v: number, along: 0 | 1) => { s.add(soft(0.24, TOP - G, 0.24, 0.02), TRIM, u, (TOP + G) / 2, v); s.add(soft(0.4, 0.5, 0.4, 0.025), mul(STONE, 1.05), u, G + 0.25, v); s.add(soft(0.46, 0.06, 0.46, 0.02), TRIM, u, G + 0.52, v); s.add(soft(0.34, 0.07, 0.34, 0.02), TRIM, u, TOP - 0.36, v); for (const d of [-1, 1]) { const x = along ? u : u + d * 0.62, z = along ? v + d * 0.62 : v; if (Math.abs(x) < HU && z < FRONT && z > BACK) beam(s, TEAK, [u, TOP - 0.86, v], [x, TOP - 0.26, z], 0.085); } };
  for (const u of COLS) column(u, FRONT - 0.2, 0); for (const v of SIDES) for (const k of [-1, 1]) if (k > 0 || v !== 2.6) column(k * (HU - 0.2), v, 1); column(-HU + 0.2, 2.75, 1);
  for (const v of [FRONT - 0.2]) s.add(soft(HU * 2, 0.24, 0.2, 0.02), TEAK, 0, TOP - 0.2, v); for (const k of [-1, 1]) s.add(soft(0.2, 0.24, DEEP, 0.02), TEAK, k * (HU - 0.2), TOP - 0.2, MID);
  // The boarded ceiling, its beams, and the eaves.
  const [ew, ed] = MAIN[0]; for (let i = 0, n = 30; i < n; i++) s.add(box(((ew - 0.65) * 2) / n - 0.014, 0.04, ed * 2 - 1.3), mul(TEAK, 0.62 + r() * 0.16), (ew - 0.65) * (((i + 0.5) * 2) / n - 1), TOP - 0.06, MID); for (const u of COLS) s.add(box(0.14, 0.16, FRONT - WALL - 0.2), mul(TEAK, 0.72), u, TOP - 0.15, (FRONT + WALL) / 2 - 0.1);
  for (const k of [-1, 1]) { s.add(box(ew * 2 + 0.06, 0.2, 0.05), TRIM, 0, TOP - 0.17, MID + k * ed); s.add(box(0.05, 0.2, ed * 2), TRIM, k * ew, TOP - 0.17, MID); s.add(soft(ew * 2 + 0.24, 0.09, 0.12, 0.03), mul(TRIM, 0.92), 0, TOP - 0.18, MID + k * (ed + 0.08)); s.add(soft(0.12, 0.09, ed * 2 + 0.1, 0.03), mul(TRIM, 0.92), k * (ew + 0.08), TOP - 0.18, MID); }
  s.add(new Roof().add([[ew - 0.02, ed - 0.02, TOP - 0.24], [HU - 0.3, DEEP / 2 - 0.3, TOP - 0.09]], MID).geometry(), mul(TEAK, 0.7));
  // Rounded tiles along the ridge and the hips.
  const cap: V = [0.33, 0.115, 0.062]; for (let k = 0; k + 1 < MAIN.length; k++) for (const a of [-1, 1]) for (const b of [-1, 1]) { const [x, z, y] = MAIN[k], [X, Z, Y] = MAIN[k + 1], A = new THREE.Vector3(a * x, y + 0.01, MID + b * z), B = new THREE.Vector3(a * X, Y + 0.01, MID + b * Z), m = new THREE.Matrix4().lookAt(A, B, new THREE.Vector3(0, 1, 0)); if (k === 0) { A.lerp(B, 0.16 / A.distanceTo(B)); A.y += 0.03; s.add(new THREE.SphereGeometry(0.109, 12, 8), cap, A.x, A.y, A.z); } s.add(cyl(0.11, 0.11, A.distanceTo(B), 10).rotateX(Math.PI / 2).toNonIndexed().applyMatrix4(m.setPosition(A.lerp(B, 0.5))), cap); }
  s.add(cyl(0.13, 0.13, 6.4, 10).rotateZ(Math.PI / 2), cap, 0, TOP + RISE + 0.02, MID); for (const k of [-1, 1]) { s.add(new THREE.SphereGeometry(0.14, 14, 10), cap, k * 3.18, TOP + RISE + 0.04, MID); s.add(cyl(0.02, 0.05, 0.5, 10), BRASS, k * 3.1, TOP + RISE + 0.35, MID); s.add(new THREE.SphereGeometry(0.085, 14, 10), BRASS, k * 3.1, TOP + RISE + 0.63, MID); }

  // Rails.
  const run = (a: [number, number], b: [number, number]) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 0.13), along = Math.abs(b[0] - a[0]) > 0.1, mu = (a[0] + b[0]) / 2, mv = (a[1] + b[1]) / 2, long = (w: number, h: number) => (along ? soft(l + 0.09, h, w, 0.018) : soft(w, h, l + 0.09, 0.018)); s.add(long(0.12, 0.055), TEAK, mu, G + 0.88, mv); s.add(long(0.05, 0.045), TRIM, mu, G + 0.79, mv); s.add(long(0.05, 0.045), TRIM, mu, G + 0.12, mv); for (let i = 1; i < n; i++) s.add(box(0.026, 0.65, 0.026), TRIM, a[0] + ((b[0] - a[0]) * i) / n, G + 0.455, a[1] + ((b[1] - a[1]) * i) / n); };
  const f = FRONT - 0.2, e = HU - 0.2; for (const k of [-1, 1]) { run([k * 2.6, f], [k * 6.0, f]); run([k * 6.3, f], [k * 9.05, f]); } run([e, 8.05], [e, 6.1]); run([e, 5.8], [e, 2.75]); run([e, 2.45], [e, -0.45]); run([e, -0.75], [e, -3.65]); run([-e, 8.05], [-e, 6.1]); run([-e, 2.6], [-e, -0.45]); run([-e, -0.75], [-e, -3.65]); for (const k of [-1, 1]) run([k * 6.25, BACK + 0.1], [k * 9.05, BACK + 0.1]);
  // Lamps: a rattan shade on a rod.
  for (const [u, v] of PENDANTS) { s.add(cyl(0.01, 0.01, 0.5, 6), WOOD_DARK, u, TOP - 0.3, v); s.add(cyl(0.05, 0.07, 0.05, 14), BRASS, u, TOP - 0.55, v); }
  for (const k of [-1, 1]) { s.add(soft(0.15, 0.46, 0.05, 0.012), WOOD_DARK, k * 1.36, G + 1.91, WALL - 0.012); s.add(box(0.05, 0.22, 0.05), WOOD_DARK, k * 1.1, TOP - 0.3, FRONT - 0.09); s.add(soft(0.12, 0.05, 0.16, 0.012), WOOD_DARK, k * 1.36, G + 2.08, WALL + 0.08); s.add(soft(0.12, 0.03, 0.16, 0.01), WOOD_DARK, k * 1.36, G + 1.74, WALL + 0.08); }
}

type Put = (g: THREE.BufferGeometry, c: V, x: number, y: number, z: number, rx?: number, ry?: number, rz?: number) => void;
/** The bent-cane chair of the tables: back to -v, facing +v. */
export function chair(put: Put, seat: V = CUSHION): void {
  put(cyl(0.235, 0.215, 0.045, 20), RATTAN, 0, 0.42, 0); put(cyl(0.19, 0.215, 0.055, 20), seat, 0, 0.468, 0);
  put(new THREE.CylinderGeometry(0.285, 0.235, 0.36, 20, 1, true, Math.PI * 0.5, Math.PI), RATTAN, 0, 0.6, 0); for (const [y, q, t] of [[0.78, 0.286, 0.017], [0.6, 0.262, 0.009]]) put(new THREE.TorusGeometry(q, t, 8, 20, Math.PI).rotateX(-Math.PI / 2), mul(RATTAN, 0.72), 0, y, 0);
  for (const k of [-1, 1]) put(cyl(0.017, 0.015, 0.36, 8), mul(RATTAN, 0.72), k * 0.262, 0.6, 0); for (const a of [0.78, 2.36, 3.93, 5.5]) put(cyl(0.017, 0.013, 0.42, 8), WOOD_DARK, Math.sin(a) * 0.175, 0.21, Math.cos(a) * 0.175);
}
/** A deep armchair, or a sofa for two, with loose cushions on a cane frame. */
export function lounge(put: Put, w: number, c: V = CUSHION, frame: V = RATTAN): void {
  const n = w > 1.2 ? 2 : 1, half = w / 2; put(soft(w - 0.06, 0.13, 0.7, 0.03), frame, 0, 0.275, 0); put(soft(w - 0.04, 0.46, 0.08, 0.035), frame, 0, 0.56, -0.355, -0.14);
  for (const k of [-1, 1]) { put(soft(0.075, 0.32, 0.72, 0.035), frame, k * (half - 0.04), 0.46, 0); put(soft(0.105, 0.045, 0.76, 0.02), mul(TEAK, 1.1), k * (half - 0.04), 0.635, 0.01); for (const z of [-0.31, 0.31]) put(cyl(0.022, 0.017, 0.22, 10), WOOD_DARK, k * (half - 0.05), 0.11, z); }
  const cw = (w - 0.17) / n; for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * cw; put(soft(cw - 0.012, 0.15, 0.62, 0.05, 2), c, x, 0.41, 0.035); put(soft(cw - 0.02, 0.4, 0.13, 0.055, 2), c, x, 0.665, -0.255, -0.17); }
}
function furnish(s: Solids, f: Furniture): void {
  const at = new THREE.Matrix4().makeRotationY(f.turn).setPosition(f.u, f.up ? G : P, f.v);
  const on = (m: THREE.Matrix4): Put => (g, c, x, y, z, rx = 0, ry = 0, rz = 0) => { s.add((g.index ? g.toNonIndexed() : g).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z)).applyMatrix4(m), c); }, put = on(at);
  if (f.kind === 'table' || f.kind === 'parasol') {
    put(cyl(0.47, 0.47, 0.03, 32), f.up ? TEAK : TRIM, 0, 0.735, 0); put(cyl(0.45, 0.42, 0.025, 32), mul(f.up ? TEAK : TRIM, 0.8), 0, 0.71, 0); put(cyl(0.032, 0.042, 0.7, 12), WOOD_DARK, 0, 0.36, 0); put(cyl(0.2, 0.25, 0.035, 20), WOOD_DARK, 0, 0.02, 0);
    if (f.up) { put(cyl(0.05, 0.034, 0.1, 14), TRIM, 0, 0.8, 0); for (let i = 0; i < 5; i++) put(new THREE.SphereGeometry(0.036, 8, 6), i % 2 ? [0.72, 0.12, 0.2] : [0.85, 0.5, 0.12], Math.sin(i * 1.26) * 0.04, 0.875 + (i % 2) * 0.02, Math.cos(i * 1.26) * 0.04); }
    for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; chair(on(at.clone().multiply(new THREE.Matrix4().makeRotationY(a + Math.PI).setPosition(Math.sin(a) * SEAT_OUT, 0, Math.cos(a) * SEAT_OUT)))); }
    if (f.kind === 'parasol') { put(cyl(0.025, 0.025, 2.75, 12), WOOD, 0, 1.38, 0); for (let i = 0; i < 8; i++) { const c = i % 2 ? GREEN : CUSHION; put(new THREE.ConeGeometry(1.5, 0.52, 2, 1, true, (i * Math.PI) / 4, Math.PI / 4), c, 0, 2.5, 0); put(new THREE.CylinderGeometry(1.5, 1.49, 0.13, 2, 1, true, (i * Math.PI) / 4, Math.PI / 4), mul(c, 0.86), 0, 2.175, 0); } put(new THREE.SphereGeometry(0.045, 12, 8), BRASS, 0, 2.79, 0); }
  } else if (f.kind === 'arm') lounge(put, 0.78); else if (f.kind === 'sofa') { lounge(put, 1.9); for (const k of [-1, 1]) put(soft(0.36, 0.34, 0.11, 0.05, 2), GREEN, k * 0.66, 0.62, -0.13, -0.3); }
  else if (f.kind === 'side') { put(cyl(0.21, 0.21, 0.025, 24), TEAK, 0, 0.5, 0); put(cyl(0.02, 0.02, 0.48, 10), WOOD_DARK, 0, 0.25, 0); put(cyl(0.12, 0.15, 0.025, 18), WOOD_DARK, 0, 0.014, 0); if (f.u > 0) { put(cyl(0.032, 0.026, 0.12, 14), [0.75, 0.42, 0.08], 0.05, 0.573, 0.03); put(cyl(0.032, 0.026, 0.12, 14), [0.75, 0.42, 0.08], -0.07, 0.573, -0.03); } }
  else if (f.kind === 'bench') { for (let i = 0; i < 4; i++) put(soft(1.8, 0.032, 0.095, 0.01), TEAK, 0, 0.45, 0.17 - i * 0.112); for (let i = 0; i < 3; i++) put(soft(1.8, 0.09, 0.028, 0.01), TEAK, 0, 0.62 + i * 0.12, -0.25 - i * 0.022, -0.16); for (const k of [-0.82, 0.82]) { put(soft(0.055, 0.45, 0.4, 0.015), mul(TEAK, 0.75), k, 0.22, 0); put(soft(0.055, 0.5, 0.05, 0.015), mul(TEAK, 0.75), k, 0.68, -0.285, -0.16); put(soft(0.07, 0.035, 0.44, 0.012), TEAK, k, 0.66, -0.03); } }
  else { put(cyl(0.32, 0.21, 0.5, 24), f.up ? TRIM : [0.42, 0.17, 0.09], 0, 0.25, 0); put(new THREE.TorusGeometry(0.315, 0.032, 8, 24).rotateX(Math.PI / 2), f.up ? mul(TRIM, 1.05) : [0.46, 0.19, 0.1], 0, 0.5, 0); put(cyl(0.29, 0.29, 0.02, 18), [0.05, 0.035, 0.022], 0, 0.485, 0); }
}

function board(): THREE.CanvasTexture {
  const [c, g] = canvas(1024, 192); g.fillStyle = '#12382f'; g.fillRect(0, 0, 1024, 192); g.strokeStyle = '#d9b566'; g.lineWidth = 5; g.strokeRect(12, 12, 1000, 168);
  g.textAlign = 'center'; g.fillStyle = '#fbf6ea'; g.font = '400 104px "Marcellus", "Cormorant Garamond", Georgia, serif'; g.fillText('Palmera', 512, 112); g.fillStyle = '#e6c679'; g.font = '600 34px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText('G O L F   C L U B', 512, 158);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** What grows round the house, by the kind of bush: hedges and flowers in the planters, beds along the patio, leaves in the pots. */
export function housePlants(): { kind: 'dome' | 'paddle' | 'red' | 'gold' | 'fern'; plant: Plant }[] {
  const r = rng(2301), out: ReturnType<typeof housePlants> = [], add = (kind: (typeof out)[number]['kind'], u: number, v: number, y: number, s: number, h = s) => { const p = fromHouse(u, v), t = r(); out.push({ kind, plant: { x: p.x, z: p.z, y: Number.isNaN(y) ? groundHeight(p.x, p.z) - 0.04 : HOUSE.ground + y, sx: s, sy: h, sz: s, turn: r() * 6.28, tint: [0.82 + t * 0.42, 0.88 + t * 0.24, 0.8 + t * 0.3] } }); };
  for (const f of FURNITURE) if (f.kind === 'pot') add(f.up ? 'fern' : 'paddle', f.u, f.v, (f.up ? G : P) + 0.46, f.up ? 0.58 : 0.56, f.up ? 0.8 : 0.8);
  // Low hedges and flowers against the plinth, and beds round the patio, left open in the middle for the way down.
  const { side } = STEPS; for (let u = STEPS.front.u + 1.25; u < HU + 0.4; u += 0.5) for (const k of [-1, 1]) add(Math.round(u * 2) % 3 ? 'dome' : 'red', k * u, FRONT + 0.42, P, 0.34, 0.36);
  for (let u = -PATIO.u; u <= PATIO.u; u += 0.72) if (Math.abs(u) > 2.1) add(Math.floor(u / 2.4) % 2 ? 'gold' : 'red', u, PATIO.v1 + 0.75 + r() * 0.3, NaN, 0.42 + r() * 0.1), add('dome', u + 0.3, PATIO.v1 + 1.35 + r() * 0.3, NaN, 0.48 + r() * 0.14, 0.4);
  for (let v = BACK; v < PATIO.v1; v += 0.85) { add(r() < 0.6 ? 'fern' : 'red', HU + 0.85 + r() * 0.3, v, NaN, 0.5 + r() * 0.2, 0.42); if (v < side.v0 - 0.7 || v > side.v1 + 0.9) add(r() < 0.5 ? 'fern' : 'dome', -HU - 0.85 - r() * 0.3, v, NaN, 0.5 + r() * 0.2, 0.42); }
  for (let u = -HU; u <= HU; u += 1.1) add(r() < 0.5 ? 'dome' : 'paddle', u, BACK - 0.95 - r() * 0.4, NaN, 0.6 + r() * 0.25);
  // The lawn beyond, where the grounds are wider than the house: loose island beds, so it sits in a garden.
  for (const [cu, cv, n] of [[13.6, 1.5, 11], [12.8, 10.5, 8], [-14.2, -1.5, 10], [-13.4, 13.6, 8], [-6, -7.6, 9], [6.5, -7.8, 9]]) for (let i = 0; i < n; i++) { const a = i * 2.4, q = 0.42 * Math.sqrt(i); add(i < 2 ? 'paddle' : i % 3 === 0 ? 'gold' : i % 3 === 1 ? 'red' : 'dome', cu + Math.cos(a) * q * 1.5, cv + Math.sin(a) * q, NaN, i < 2 ? 0.95 : 0.5 + r() * 0.2, i < 2 ? 1.1 : undefined); }
  return out;
}

export interface Clubhouse { group: THREE.Group; /** The parts that throw a shade worth painting on the grass. */ shade: THREE.Object3D; flag: THREE.Mesh; /** Follows the tee time. */ shine(): void; update(cam: THREE.PerspectiveCamera): void }
export function buildClubhouse(level: 'low' | 'medium' | 'high'): Clubhouse {
  const group = new THREE.Group(), house = new THREE.Group(); house.position.set(HOUSE.x, HOUSE.ground, HOUSE.z); house.rotation.y = HOUSE.ry; group.add(house);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, envMapIntensity: 0.55, side: THREE.DoubleSide });
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, into: THREE.Object3D = house) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; into.add(o); return o; };
  const s = new Solids(); shell(s); mesh(s.geometry(), mat);
  const roof = mesh(new Roof().add(MAIN, MID).geometry(), new THREE.MeshStandardMaterial({ map: tiles(), roughness: 1, envMapIntensity: 0.3, side: THREE.DoubleSide }));
  // Glass: dark, and bright only where it mirrors the sky.
  const panes = new Solids(), pane: V = [0.045, 0.07, 0.072]; for (const u of BAYS) panes.add(box(1.42, 1.94, 0.04), pane, u, G + 1.25, WALL - 0.025); for (const k of [-1, 1]) panes.add(box(0.7, 1.5, 0.04), pane, k * 0.47, G + 1.42, WALL + 0.0);
  for (const k of [-1, 1]) panes.add(box(0.04, 1.3, 1.2), pane, k * (ROOMS.u - 0.05), G + 1.55, -2.7); for (const u of [-3.6, 0, 3.6]) panes.add(box(1.2, 1.3, 0.04), pane, u, G + 1.55, BACK + 0.03);
  const glass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.35, envMapIntensity: 1.1, emissive: new THREE.Color(1, 0.56, 0.22), emissiveIntensity: 0 }); mesh(panes.geometry(), glass);
  // Lamps: over the veranda, and a pair at the door. They come on with the evening.
  const globes = new Solids(), lamp = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: new THREE.Color(1, 0.72, 0.36), emissiveIntensity: 0, side: THREE.DoubleSide }); for (const [u, v] of PENDANTS) globes.add(new THREE.SphereGeometry(0.17, 20, 14).scale(1, 0.86, 1), [1.1, 0.98, 0.72], u, TOP - 0.7, v); for (const k of [-1, 1]) globes.add(soft(0.09, 0.3, 0.13, 0.01), [1.3, 1.05, 0.66], k * 1.36, G + 1.91, WALL + 0.08); mesh(globes.geometry(), lamp).castShadow = false;
  const name = mesh(new THREE.PlaneGeometry(2.72, 0.51), new THREE.MeshStandardMaterial({ map: board(), roughness: 0.55, envMapIntensity: 0.6 })), front = FRONT - 0.05; name.position.set(0, TOP - 0.62, front + 0.032); mesh(soft(2.84, 0.62, 0.055, 0.02), new THREE.MeshStandardMaterial({ color: '#3a2110', roughness: 0.8 })).position.set(0, TOP - 0.62, front);

  const f = new Solids(); for (const x of FURNITURE) furnish(f, x); const chairs = mesh(f.geometry(), mat);
  // Stepping stones over the grass: from the front of the patio toward the tee, and from the stairs to the cart path.
  const stones = new Solids(), r = rng(77), slab = (u: number, v: number, w: number) => { const p = fromHouse(u, v); stones.add(cyl(w, w * 1.04, 0.1, 7), mul(STONE, 0.85 + r() * 0.3), p.x, groundHeight(p.x, p.z) + 0.015, p.z, 0, r() * 6, 0); };
  for (let k = 0; k < 70; k++) { const v = PATIO.v1 + 0.8 + k * 0.62, u = (r() - 0.5) * 0.3 + (k % 2 ? 0.34 : -0.34) - k * 0.03, p = fromHouse(u, v); if (teeSdf(p.x, -p.z) < 1.2) break; slab(u, v, 0.36 + r() * 0.08); }
  for (let k = 0; k < 40; k++) { const u = STEPS.side.u - 0.45 - k * 0.6, v = 4.4 + (k % 2 ? 0.34 : -0.34), p = fromHouse(u, v); if (pathSdf(p.x, -p.z) < 0.5) break; slab(u, v, 0.36 + r() * 0.08); }
  // The club flag.
  const pole = fromHouse(8.6, PATIO.v1 + 3.6), y = groundHeight(pole.x, pole.z); stones.add(cyl(0.035, 0.055, 8, 10), TRIM, pole.x, y + 4, pole.z); stones.add(new THREE.SphereGeometry(0.09, 12, 8), BRASS, pole.x, y + 8.05, pole.z); stones.add(cyl(0.4, 0.46, 0.3, 14), STONE, pole.x, y + 0.08, pole.z); const small = mesh(stones.geometry(), mat, group);
  const cloth = new THREE.PlaneGeometry(1.7, 1.05, 14, 2).translate(0.85, 0, 0), flag = new THREE.Mesh(cloth, new THREE.MeshLambertMaterial({ color: '#17614c', side: THREE.DoubleSide })); flag.position.set(pole.x, y + 7.35, pole.z); flag.userData.base = Float32Array.from(cloth.attributes.position.array); flag.userData.width = 1.7; group.add(flag);

  const reach = { low: 70, medium: 130, high: 220 }[level], shade = new THREE.Group(), cast = new THREE.Mesh(roof.geometry, roof.material); shade.position.copy(house.position); shade.rotation.copy(house.rotation); shade.add(cast);
  return { group, shade, flag, shine() { const on = LIGHT.lamps.value.y; lamp.emissiveIntensity = on * 3.2; glass.emissiveIntensity = on * on * 0.62; }, update(cam) { const d = Math.hypot(cam.position.x - HOUSE.x, cam.position.z - HOUSE.z); chairs.visible = d < reach; small.visible = d < reach * 2.5; } };
}
