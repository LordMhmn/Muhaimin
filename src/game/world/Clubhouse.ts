import * as THREE from 'three';
import { rng } from '../../../shared/math';
import { LIGHT } from './Light';
import { groundHeight, pathSdf, teeSdf } from '../../../shared/course';
import { FURNITURE, GALLERY, HALF, HOUSE, LOUNGE, PATIO, PORCH, SEAT_OUT, STAIR, fromHouse, type Furniture } from '../../../shared/clubhouse';
import { STONE, Solids, WOOD, WOOD_DARK, box, cyl } from './Props';
import type { Plant } from './Scatter';
import { canvas } from './textures';

type V = [number, number, number];
/** Heights above the levelled ground: patio, gallery floor, underside of the roof. */
const P = PATIO.y - HOUSE.ground, G = GALLERY - HOUSE.ground, TOP = G + 3.05;
const PLASTER: V = [0.77, 0.72, 0.61], SHADED: V = [0.5, 0.455, 0.37], TRIM: V = [0.84, 0.81, 0.73], TEAK: V = [0.36, 0.205, 0.105], DECK: V = [0.4, 0.265, 0.155], RATTAN: V = [0.4, 0.27, 0.15], CUSHION: V = [0.8, 0.76, 0.66], GREEN: V = [0.035, 0.15, 0.1], BRASS: V = [0.62, 0.42, 0.16];
const mul = (c: V, k: number): V => [c[0] * k, c[1] * k, c[2] * k];
/** Where the columns stand along the front and back, and down the sides. */
const COLS = [-14, -10.5, -7, -3.5, 3.5, 7, 10.5, 14], SIDES = [-4.5, 0, 4.5];

/** A square beam from one point to another. */
function beam(s: Solids, c: V, a: V, b: V, w: number, h = w): void {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), m = new THREE.Matrix4().lookAt(A, B, new THREE.Vector3(0, 1, 0)); m.setPosition(A.clone().lerp(B, 0.5));
  s.add(box(w, h, A.distanceTo(B)).toNonIndexed().applyMatrix4(m), c);
}
/** Clay tiles, a metre and a half each way. */
function tiles(): THREE.CanvasTexture {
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
class Roof {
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
/** The eaves, where the pitch steepens, and the ridge. */
const MAIN: V[] = [[15.9, 10.9, TOP - 0.12], [10.4, 5.6, TOP + 2.25], [5.6, 0.9, TOP + 5.1]], CROWN: V[] = [[6.5, 1.85, TOP + 5.55], [4.9, 0.03, TOP + 6.95]], HOOD: V[] = [[3.7, 2.15, P + 3.0], [1.9, 0.35, P + 3.75]], HOOD_V = 10.9;

/** Lamps over the gallery, along the front. */
const PENDANTS = [-10.4, -6.2, 0, 6.2, 10.4];
function shell(s: Solids): void {
  const r = rng(88);
  // The plinth, and the patio in big pale flags with a darker edge.
  s.add(box(HALF.u * 2 + 0.5, 1.4, HALF.v * 2 + 0.5), mul(STONE, 0.8), 0, P - 0.72, 0);
  const pw = PATIO.u1 - PATIO.u0, pd = PATIO.v1 - HALF.v, pu = (PATIO.u0 + PATIO.u1) / 2; s.add(box(pw, 1.3, pd), mul(STONE, 0.62), pu, P - 0.67, HALF.v + pd / 2);
  for (let i = 0, nu = 24, nv = 7; i < nu * nv; i++) { const w = pw / nu, d = pd / nv, k = 0.98 + r() * 0.16; s.add(box(w - 0.025, 0.03, d - 0.025), mul([0.56, 0.5, 0.41], k), PATIO.u0 + ((i % nu) + 0.5) * w, P - 0.012, HALF.v + (Math.floor(i / nu) + 0.5) * d); }
  s.add(box(pw + 0.7, 0.9, 0.36), mul(STONE, 0.9), pu, P - 0.53, PATIO.v1 + 0.18);

  // Ground floor: set back behind the columns at the front, with a low hedge in between.
  const wall = 7.35, inner = 2 * HALF.u - 0.8;
  s.add(box(inner, G - 0.3, wall + HALF.v - 0.1), SHADED, 0, (G - 0.3) / 2 + 0.05, (wall - HALF.v + 0.1) / 2);
  s.add(box(inner + 0.02, 0.5, 0.05), mul(TEAK, 0.7), 0, P + 0.25, wall + 0.02);
  for (const [i, u] of [-12.25, -8.75, -5.25, 5.25, 8.75, 12.25].entries()) {
    for (const k of [-0.74, 0, 0.74]) s.add(box(0.07, 2.25, 0.1), TRIM, u + k * 1.62, P + 1.72, wall + 0.05); for (const y of [0.6, 2.2, 2.84]) s.add(box(2.46, 0.07, 0.1), TRIM, u, P + y, wall + 0.05);
    s.add(box(2.9, 0.62, 0.62), mul(PLASTER, 0.96), u, P + 0.31, HALF.v - 0.36); s.add(box(2.98, 0.07, 0.7), STONE, u, P + 0.64, HALF.v - 0.36); void i;
  }
  // Side and back walls stand flush, with shuttered windows.
  for (const k of [-1, 1]) for (const v of [-6.75, -2.25, 2.25, 6.0]) { if (k < 0 && v > 0) continue; s.add(box(0.1, 1.5, 1.7), TRIM, k * (inner / 2 + 0.03), P + 1.7, v); for (const d of [-1.12, 1.12]) s.add(box(0.12, 1.5, 0.5), TEAK, k * (inner / 2 + 0.04), P + 1.7, v + d); }
  for (const u of [-10.5, -5.2, 5.2, 10.5]) { s.add(box(1.7, 1.5, 0.1), TRIM, u, P + 1.7, -HALF.v + 0.17); for (const d of [-1.12, 1.12]) s.add(box(0.5, 1.5, 0.12), TEAK, u + d, P + 1.7, -HALF.v + 0.16); }
  s.add(box(1.9, 2.3, 0.1), mul(TEAK, 0.8), 0, P + 1.15, -HALF.v + 0.16);
  // The way in: a panelled bay as deep as the columns, with double doors.
  s.add(box(6.6, G - 0.3, 1.6), PLASTER, 0, (G - 0.3) / 2 + 0.05, HALF.v - 0.86); s.add(box(2.7, 2.75, 0.1), TRIM, 0, P + 1.37, HALF.v - 0.05);
  for (const k of [-1, 1]) { s.add(box(1.14, 2.5, 0.1), TEAK, k * 0.59, P + 1.25, HALF.v + 0.0); for (const y of [0.45, 1.05]) s.add(box(0.84, 0.44, 0.04), mul(TEAK, 0.72), k * 0.59, P + y, HALF.v + 0.05); s.add(cyl(0.018, 0.018, 0.5, 8), BRASS, k * 0.12, P + 1.15, HALF.v + 0.1); }
  for (const k of [-1, 1]) { s.add(box(0.16, 0.34, 0.16), [1.5, 1.15, 0.66], k * 1.75, P + 2.05, HALF.v + 0.06); s.add(box(0.2, 0.04, 0.2), WOOD_DARK, k * 1.75, P + 2.24, HALF.v + 0.06); }

  // The gallery floor, on a deep timber beam.
  for (let i = 0; i < 48; i++) { const d = (HALF.v * 2 + 0.3) / 48; s.add(box(HALF.u * 2 + 0.3, 0.05, d - 0.012), mul(DECK, 0.8 + r() * 0.24), 0, G - 0.025, -HALF.v - 0.15 + (i + 0.5) * d); }
  s.add(box(HALF.u * 2 + 0.26, 0.4, HALF.v * 2 + 0.26), TEAK, 0, G - 0.25, 0); s.add(box(HALF.u * 2 + 0.44, 0.08, HALF.v * 2 + 0.44), mul(TEAK, 0.7), 0, G - 0.44, 0);
  // Columns through both floors.
  const column = (u: number, v: number, foot = 0.05) => { s.add(box(0.46, G - 0.3 - foot, 0.46), PLASTER, u, foot + (G - 0.3 - foot) / 2, v); s.add(box(0.56, 0.3, 0.56), mul(STONE, 0.95), u, P + 0.13, v); s.add(box(0.2, TOP - G, 0.2), TRIM, u, (TOP + G) / 2, v); s.add(box(0.32, 0.16, 0.32), TRIM, u, G + 0.08, v); s.add(box(0.32, 0.1, 0.32), TRIM, u, TOP - 0.3, v); };
  for (const u of COLS) for (const v of [HALF.v - 0.02, 0.02 - HALF.v]) column(u + (Math.abs(u) === 14 ? -Math.sign(u) * 0.02 : 0), v); for (const v of SIDES) for (const k of [-1, 1]) if (k > 0 || v !== 0) column(k * (HALF.u - 0.02), v);
  // Braces, the plate under the roof, the boarded ceiling and its beams.
  for (const u of COLS) for (const k of [-1, 1]) { for (const d of [-1, 1]) if (Math.abs(u + d) < 14) beam(s, TEAK, [u, TOP - 0.95, k * HALF.v], [u + d * 0.75, TOP - 0.24, k * HALF.v], 0.09); }
  for (const k of [-1, 1]) { s.add(box(HALF.u * 2 + 0.3, 0.26, 0.22), TEAK, 0, TOP - 0.15, k * HALF.v); s.add(box(0.22, 0.26, HALF.v * 2), TEAK, k * HALF.u, TOP - 0.15, 0); }
  for (let i = 0; i < 44; i++) s.add(box(31.6 / 44 - 0.015, 0.05, 21.6), mul(TEAK, 0.3 + r() * 0.1), -15.8 + ((i + 0.5) * 31.6) / 44, TOP - 0.02, 0);
  for (const u of COLS) s.add(box(0.16, 0.2, HALF.v * 2), mul(TEAK, 0.4), u, TOP - 0.12, 0);
  // Eaves boards, and rounded tiles along every ridge.
  for (const k of [-1, 1]) { s.add(box(32, 0.24, 0.07), TRIM, 0, TOP - 0.1, k * 10.9); s.add(box(0.07, 0.24, 21.94), TRIM, k * 15.93, TOP - 0.1, 0); }
  const cap = mul([0.33, 0.115, 0.062], 1), hips = (rings: V[], w: number, dv = 0) => { for (let k = 0; k + 1 < rings.length; k++) for (const a of [-1, 1]) for (const b of [-1, 1]) { const [x, z, y] = rings[k], [X, Z, Y] = rings[k + 1]; beam(s, cap, [a * x, y + 0.02, b * z + dv], [a * X, Y + 0.02, b * Z + dv], w, w * 0.75); } };
  hips(MAIN, 0.24); hips(CROWN, 0.2); hips(HOOD, 0.14, HOOD_V); s.add(box(CROWN[1][0] * 2 + 0.3, 0.2, 0.24), cap, 0, CROWN[1][2] + 0.04, 0);
  // The raised crown of the roof, louvred to let the heat out, with a finial at each end.
  s.add(box(10.9, 0.95, 1.5), mul(TEAK, 0.4), 0, TOP + 5.2, 0); for (let i = 0; i < 4; i++) { const y = TOP + 5.02 + i * 0.14; for (const k of [-1, 1]) s.add(box(11.1, 0.03, 0.14), TRIM, 0, y, k * 0.82, k * 0.6); }
  for (const k of [-1, 1]) { s.add(box(13, 0.12, 0.06), TRIM, 0, CROWN[0][2] - 0.02, k * 1.85); s.add(box(0.06, 0.12, 3.7), TRIM, k * 6.5, CROWN[0][2] - 0.02, 0); s.add(new THREE.ConeGeometry(0.09, 0.8, 8), BRASS, k * 4.9, CROWN[1][2] + 0.5, 0); s.add(new THREE.SphereGeometry(0.13, 12, 8), BRASS, k * 4.9, CROWN[1][2] + 0.2, 0); }
  s.add(box(13, 0.06, 3.7), mul(TEAK, 0.6), 0, CROWN[0][2] - 0.04, 0);
  // The porch.
  for (const k of [-1, 1]) { s.add(box(0.3, 2.8, 0.3), PLASTER, k * PORCH.u, P + 1.4, PORCH.v); s.add(box(0.42, 0.3, 0.42), STONE, k * PORCH.u, P + 0.15, PORCH.v); s.add(box(0.16, 0.2, 3.4), TEAK, k * PORCH.u, P + 2.88, PORCH.v - 1.6); }
  s.add(box(6.6, 0.24, 0.18), TEAK, 0, P + 2.86, PORCH.v); s.add(box(7.36, 0.06, 4.26), mul(TEAK, 0.7), 0, P + 2.99, HOOD_V); for (const k of [-1, 1]) s.add(box(0.05, 0.16, 4.3), TRIM, k * 3.7, P + 3.02, HOOD_V); s.add(box(7.44, 0.16, 0.05), TRIM, 0, P + 3.02, HOOD_V + 2.15);

  rails(s); lounge(s); stairs(s);
  for (const u of PENDANTS) { const v = u ? 4.3 : 3.4; s.add(cyl(0.012, 0.012, 0.7, 5), WOOD_DARK, u, TOP - 0.4, v); s.add(new THREE.CylinderGeometry(0.09, 0.21, 0.09, 12), RATTAN, u, TOP - 0.7, v); }
}

function rails(s: Solids): void {
  const run = (a: [number, number], b: [number, number]) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 0.17), along = Math.abs(b[0] - a[0]) > 0.1, mu = (a[0] + b[0]) / 2, mv = (a[1] + b[1]) / 2, long = (w: number, h: number) => (along ? box(l, h, w) : box(w, h, l));
    s.add(long(0.13, 0.07), TEAK, mu, G + 1.06, mv); s.add(long(0.06, 0.05), TRIM, mu, G + 0.92, mv); s.add(long(0.06, 0.05), TRIM, mu, G + 0.13, mv);
    for (let i = 1; i < n; i++) s.add(box(0.035, 0.78, 0.035), TRIM, a[0] + ((b[0] - a[0]) * i) / n, G + 0.53, a[1] + ((b[1] - a[1]) * i) / n);
  };
  const { u, v } = HALF; run([-u, v], [u, v]); run([-u, -v], [u, -v]); run([u, -v], [u, v]); run([-u, STAIR.v1], [-u, v]); run([-u, -v], [-u, STAIR.v2]);
  // The counter behind the front rail, for a drink and a look down the first.
  s.add(box((HALF.u - 1.9) * 2, 0.06, 0.42), TEAK, 0, G + 1.09, v - 0.72); for (const x of [-12, -7.4, -4.1, 0, 4.1, 7.4, 12]) s.add(box(0.07, 1.06, 0.3), WOOD_DARK, x, G + 0.53, v - 0.72);
}
function lounge(s: Solids): void {
  const { u, v0, v1 } = LOUNGE, h = TOP - G, m = (v0 + v1) / 2; s.add(box(u * 2 - 0.1, h - 0.1, 0.15), mul(PLASTER, 0.75), 0, G + h / 2, v0 + 0.12);
  s.add(box(u * 2 + 0.06, 0.3, v1 - v0 + 0.06), TEAK, 0, TOP - 0.3, m); s.add(box(u * 2 + 0.08, 0.16, v1 - v0 + 0.08), mul(TEAK, 0.7), 0, G + 0.08, m);
  const post = (x: number, z: number, w = 0.09) => s.add(box(w, h, w), TEAK, x, G + h / 2, z);
  for (let i = 0; i <= 12; i++) post(-u + (i * u) / 6, v1, i % 3 ? 0.07 : 0.14); for (let i = 1; i <= 6; i++) for (const k of [-1, 1]) post(k * u, v1 - (i * (v1 - v0)) / 6, i % 3 ? 0.07 : 0.14);
  s.add(box(u * 2, 0.06, 0.08), TEAK, 0, G + 2.2, v1); for (const k of [-1, 1]) { s.add(box(0.08, 0.06, v1 - v0), TEAK, k * u, G + 2.2, m); s.add(cyl(0.016, 0.016, 0.6, 8), BRASS, k * 0.1, G + 1.1, v1 + 0.09); }
}
function stairs(s: Solids): void {
  const { u0, u1, v0, v1, v2, steps } = STAIR, w = u1 - u0, um = (u0 + u1) / 2, rise = (G - P) / steps, go = (v0 - v1) / steps;
  for (let i = 0; i < steps; i++) { const y = P + (i + 1) * rise, v = v0 - (i + 0.5) * go; s.add(box(w - 0.3, 0.06, go + 0.05), mul(DECK, i % 2 ? 0.95 : 1.05), um, y - 0.03, v); s.add(box(w - 0.3, rise, 0.03), TRIM, um, y - rise / 2 - 0.03, v + go / 2); }
  s.add(box(w, 0.08, v1 - v2), DECK, um, G - 0.04, (v1 + v2) / 2); s.add(box(w, 0.36, v1 - v2), TEAK, um, G - 0.25, (v1 + v2) / 2);
  // Closed in below by a plastered wall that climbs with it.
  for (const u of [u0, u1 - 0.24]) { const f = new THREE.Shape([[v0, -0.6], [v2, -0.6], [v2, G - 0.04], [v1, G - 0.04], [v0, P + 0.1]].map(([a, b]) => new THREE.Vector2(a, b))); const g = new THREE.ExtrudeGeometry(f, { depth: 0.22, bevelEnabled: false }); g.rotateY(-Math.PI / 2); g.translate(u + 0.22, 0, 0); s.add(g, mul(PLASTER, 0.97)); }
  s.add(box(w, G, 0.2), mul(PLASTER, 0.9), um, G / 2 - 0.2, v2 + 0.1);
  const u = u0 + 0.1, slope = (y: number): [V, V] => [[u, P + y, v0], [u, G + y, v1]]; beam(s, TEAK, ...slope(1.02), 0.11, 0.07); beam(s, TRIM, ...slope(0.2), 0.06, 0.05); beam(s, TEAK, [u, G + 1.06, v1], [u, G + 1.06, v2], 0.12, 0.07); beam(s, TEAK, [u0 + 0.1, G + 1.06, v2 + 0.06], [u1, G + 1.06, v2 + 0.06], 0.12, 0.07);
  for (let i = 0; i <= 44; i++) { const t = i / 44; s.add(box(i % 11 ? 0.035 : 0.12, i % 11 ? 0.84 : 1.1, i % 11 ? 0.035 : 0.12), TRIM, u, P + (G - P) * t + (i % 11 ? 0.6 : 0.55), v0 + (v1 - v0) * t); }
  for (let i = 1; i < 11; i++) s.add(box(0.035, 1, 0.035), TRIM, u, G + 0.53, v1 + ((v2 - v1) * i) / 11); for (let i = 1; i < 16; i++) s.add(box(0.035, 1, 0.035), TRIM, u0 + (w * i) / 16, G + 0.53, v2 + 0.06);
}

/** The bent-cane chair used everywhere: back to -v, facing +v. */
function chair(put: (g: THREE.BufferGeometry, c: V, x: number, y: number, z: number, rx?: number, ry?: number) => void, high = false): void {
  const y = high ? 0.74 : 0.44; put(cyl(0.225, 0.2, 0.05, 14), RATTAN, 0, y, 0); put(cyl(0.2, 0.21, 0.06, 14), CUSHION, 0, y + 0.05, 0);
  put(new THREE.CylinderGeometry(0.27, 0.225, high ? 0.26 : 0.4, 14, 1, true, Math.PI * 0.5, Math.PI), RATTAN, 0, y + (high ? 0.14 : 0.2), 0); put(new THREE.TorusGeometry(0.27, 0.017, 5, 14, Math.PI).rotateX(-Math.PI / 2), mul(RATTAN, 0.72), 0, y + (high ? 0.27 : 0.4), 0);
  for (const a of [0.78, 2.36, 3.93, 5.5]) put(cyl(0.016, 0.012, y, 5), WOOD_DARK, Math.sin(a) * 0.17, y / 2, Math.cos(a) * 0.17); if (high) put(new THREE.TorusGeometry(0.165, 0.011, 4, 14).rotateX(Math.PI / 2), BRASS, 0, 0.26, 0);
}
function furnish(s: Solids, f: Furniture): void {
  const at = new THREE.Matrix4().makeRotationY(f.turn).setPosition(f.u, f.up ? G : P, f.v);
  const put = (g: THREE.BufferGeometry, c: V, x: number, y: number, z: number, rx = 0, ry = 0, m = at) => { s.add((g.index ? g.toNonIndexed() : g).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, 0)).setPosition(x, y, z)).applyMatrix4(m), c); };
  if (f.kind === 'stool') chair(put, true);
  else if (f.kind === 'table' || f.kind === 'parasol') {
    put(cyl(0.45, 0.45, 0.035, 24), f.up ? TEAK : TRIM, 0, 0.74, 0); put(cyl(0.035, 0.045, 0.72, 8), WOOD_DARK, 0, 0.37, 0); put(cyl(0.2, 0.24, 0.04, 14), WOOD_DARK, 0, 0.02, 0); if (f.up) { put(cyl(0.045, 0.03, 0.11, 10), GREEN, 0, 0.81, 0); put(new THREE.IcosahedronGeometry(0.07, 0), [0.7, 0.1, 0.14], 0, 0.91, 0); }
    for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2, m = at.clone().multiply(new THREE.Matrix4().makeRotationY(a + Math.PI).setPosition(Math.sin(a) * SEAT_OUT, 0, Math.cos(a) * SEAT_OUT)); chair((g, c, x, y, z, rx, ry) => put(g, c, x, y, z, rx, ry, m)); }
    if (f.kind === 'parasol') { put(cyl(0.028, 0.028, 2.9, 8), WOOD, 0, 1.45, 0); for (let i = 0; i < 8; i++) { const c = i % 2 ? GREEN : CUSHION; put(new THREE.ConeGeometry(1.6, 0.62, 2, 1, true, (i * Math.PI) / 4, Math.PI / 4), c, 0, 2.66, 0); put(new THREE.CylinderGeometry(1.6, 1.58, 0.16, 2, 1, true, (i * Math.PI) / 4, Math.PI / 4), mul(c, 0.86), 0, 2.27, 0); } put(new THREE.SphereGeometry(0.05, 8, 6), BRASS, 0, 3, 0); }
  } else if (f.kind === 'sofa') {
    put(box(2.1, 0.22, 0.8), RATTAN, 0, 0.2, 0); put(box(2.1, 0.5, 0.12), RATTAN, 0, 0.5, -0.36); for (const k of [-1, 1]) { put(box(0.12, 0.34, 0.8), RATTAN, k * 1, 0.42, 0); put(box(0.92, 0.15, 0.64), CUSHION, k * 0.47, 0.385, 0.05); put(box(0.88, 0.38, 0.13), CUSHION, k * 0.47, 0.62, -0.25, -0.16); put(box(0.34, 0.32, 0.1), GREEN, k * 0.72, 0.6, -0.12, -0.3); }
    for (const x of [-0.95, 0.95]) for (const z of [-0.32, 0.32]) put(box(0.06, 0.1, 0.06), WOOD_DARK, x, 0.05, z);
  } else if (f.kind === 'low') { put(box(1.2, 0.05, 0.68), TEAK, 0, 0.4, 0); put(box(1.05, 0.03, 0.55), RATTAN, 0, 0.16, 0); for (const x of [-0.53, 0.53]) for (const z of [-0.27, 0.27]) put(box(0.05, 0.4, 0.05), WOOD_DARK, x, 0.2, z); put(cyl(0.17, 0.12, 0.05, 14), TRIM, 0.1, 0.45, 0); }
  else if (f.kind === 'bench') { for (let i = 0; i < 4; i++) put(box(1.8, 0.035, 0.1), TEAK, 0, 0.45, 0.17 - i * 0.115); for (let i = 0; i < 3; i++) put(box(1.8, 0.09, 0.03), TEAK, 0, 0.62 + i * 0.125, -0.25 - i * 0.025, -0.16); for (const k of [-0.82, 0.82]) { put(box(0.06, 0.45, 0.42), WOOD_DARK, k, 0.22, 0); put(box(0.06, 0.5, 0.05), WOOD_DARK, k, 0.68, -0.28, -0.16); put(box(0.07, 0.04, 0.44), WOOD_DARK, k, 0.66, -0.03); } }
  else if (f.kind === 'pot') { put(new THREE.CylinderGeometry(0.33, 0.22, 0.52, 18), f.up ? GREEN : [0.42, 0.17, 0.09], 0, 0.26, 0); put(new THREE.TorusGeometry(0.33, 0.035, 6, 18).rotateX(Math.PI / 2), f.up ? mul(GREEN, 1.2) : [0.46, 0.19, 0.1], 0, 0.52, 0); put(cyl(0.3, 0.3, 0.02, 14), [0.05, 0.035, 0.022], 0, 0.5, 0); }
}

function board(): THREE.CanvasTexture {
  const [c, g] = canvas(1024, 192); g.fillStyle = '#12382f'; g.fillRect(0, 0, 1024, 192); g.strokeStyle = '#d9b566'; g.lineWidth = 5; g.strokeRect(12, 12, 1000, 168);
  g.textAlign = 'center'; g.fillStyle = '#fbf6ea'; g.font = '400 104px "Marcellus", "Cormorant Garamond", Georgia, serif'; g.fillText('Palmera', 512, 112); g.fillStyle = '#e6c679'; g.font = '600 34px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText('G O L F   C L U B', 512, 158);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** What grows round the house, by the kind of bush: hedges and flowers in the planters, beds along the patio, leaves in the pots. */
export function housePlants(): { kind: 'dome' | 'paddle' | 'red' | 'gold' | 'fern'; plant: Plant }[] {
  const r = rng(2301), out: ReturnType<typeof housePlants> = [], add = (kind: (typeof out)[number]['kind'], u: number, v: number, y: number, s: number, h = s) => { const p = fromHouse(u, v), t = r(); out.push({ kind, plant: { x: p.x, z: p.z, y: Number.isNaN(y) ? groundHeight(p.x, p.z) - 0.04 : HOUSE.ground + y, sx: s, sy: h, sz: s, turn: r() * 6.28, tint: [0.82 + t * 0.42, 0.88 + t * 0.24, 0.8 + t * 0.3] } }); };
  for (const u of [-12.25, -8.75, -5.25, 5.25, 8.75, 12.25]) for (let i = 0; i < 6; i++) add(i % 2 ? 'dome' : 'red', u - 1.2 + i * 0.48, HALF.v - 0.36, P + 0.6, 0.34, 0.42);
  for (const f of FURNITURE) if (f.kind === 'pot') add(f.up ? 'fern' : 'paddle', f.u, f.v, (f.up ? G : P) + 0.48, f.up ? 0.62 : 0.6, f.up ? 0.9 : 0.85);
  // Beds in front of the patio, left open in the middle and by the stairs for the way down.
  for (let u = PATIO.u0 + 3.4; u < PATIO.u1; u += 0.72) if (Math.abs(u) > 2.1) add(Math.floor(u / 2.4) % 2 ? 'gold' : 'red', u, PATIO.v1 + 0.95 + r() * 0.3, NaN, 0.44 + r() * 0.12), add('dome', u + 0.3, PATIO.v1 + 1.6 + r() * 0.3, NaN, 0.5 + r() * 0.15, 0.42);
  for (let v = -HALF.v; v < PATIO.v1 - 0.5; v += 0.85) { add(r() < 0.6 ? 'fern' : 'red', PATIO.u1 + 0.75 + (v < HALF.v ? -0.1 : 0) + r() * 0.3, v, NaN, 0.6 + r() * 0.25); if (v < STAIR.v0 - 1) add(r() < 0.5 ? 'fern' : 'dome', STAIR.u0 - 0.7 - r() * 0.3, v, NaN, 0.6 + r() * 0.2); }
  for (let u = -HALF.u; u <= HALF.u; u += 1.1) if (Math.abs(u) > 1.6) add(r() < 0.5 ? 'dome' : 'paddle', u, -HALF.v - 0.9 - r() * 0.4, NaN, 0.7 + r() * 0.3);
  return out;
}

export interface Clubhouse { group: THREE.Group; /** The parts that throw a shade worth painting on the grass. */ shade: THREE.Object3D; flag: THREE.Mesh; /** Follows the tee time. */ shine(): void; update(cam: THREE.PerspectiveCamera): void }
export function buildClubhouse(level: 'low' | 'medium' | 'high'): Clubhouse {
  const group = new THREE.Group(), house = new THREE.Group(); house.position.set(HOUSE.x, HOUSE.ground, HOUSE.z); house.rotation.y = HOUSE.ry; group.add(house);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, envMapIntensity: 0.55, side: THREE.DoubleSide });
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, into: THREE.Object3D = house) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; into.add(o); return o; };
  const s = new Solids(); shell(s); mesh(s.geometry(), mat);
  const roof = mesh(new Roof().add(MAIN).add(CROWN).add(HOOD, HOOD_V).geometry(), new THREE.MeshStandardMaterial({ map: tiles(), roughness: 1, envMapIntensity: 0.3, side: THREE.DoubleSide }));
  // Glass: dark, and bright only where it mirrors the sky.
  const panes = new Solids(), pane: V = [0.045, 0.07, 0.072]; for (const u of [-12.25, -8.75, -5.25, 5.25, 8.75, 12.25]) panes.add(box(2.4, 2.25, 0.04), pane, u, P + 1.72, 7.37); for (const k of [-1, 1]) panes.add(box(0.8, 0.95, 0.04), pane, k * 0.59, P + 1.88, HALF.v + 0.045);
  for (const k of [-1, 1]) for (const v of [-6.75, -2.25, 2.25, 6.0]) if (k > 0 || v < 0) panes.add(box(0.04, 1.3, 1.5), pane, k * 13.69, P + 1.7, v); for (const u of [-10.5, -5.2, 5.2, 10.5]) panes.add(box(1.5, 1.3, 0.04), pane, u, P + 1.7, -HALF.v + 0.1);
  panes.add(box(LOUNGE.u * 2 - 0.02, TOP - G - 0.1, LOUNGE.v1 - LOUNGE.v0 - 0.2), pane, 0, (TOP + G) / 2, (LOUNGE.v0 + LOUNGE.v1) / 2 + 0.08); const glass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.35, envMapIntensity: 1.1, emissive: new THREE.Color(1, 0.56, 0.22), emissiveIntensity: 0 }); mesh(panes.geometry(), glass);
  // Lamps: over the gallery, and a pair at the door. They come on with the evening.
  const globes = new Solids(), lamp = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: new THREE.Color(1, 0.72, 0.36), emissiveIntensity: 0 }); for (const u of PENDANTS) globes.add(new THREE.SphereGeometry(0.2, 14, 10).scale(1, 0.8, 1), [1.2, 1.05, 0.75], u, TOP - 0.85, u ? 4.3 : 3.4); mesh(globes.geometry(), lamp).castShadow = false;
  const name = mesh(new THREE.PlaneGeometry(3.2, 0.6), new THREE.MeshStandardMaterial({ map: board(), roughness: 0.55, envMapIntensity: 0.6 })); name.position.set(0, P + 2.84, HOOD_V + 2.245); mesh(box(3.3, 0.7, 0.06), new THREE.MeshStandardMaterial({ color: '#3a2110', roughness: 0.8 })).position.set(0, P + 2.84, HOOD_V + 2.21);

  const f = new Solids(); for (const x of FURNITURE) furnish(f, x); const chairs = mesh(f.geometry(), mat);
  // Stepping stones over the grass: from the front of the patio toward the tee, and from the stairs to the cart path.
  const stones = new Solids(), r = rng(77), slab = (u: number, v: number, w: number) => { const p = fromHouse(u, v); stones.add(cyl(w, w * 1.04, 0.1, 7), mul(STONE, 0.85 + r() * 0.3), p.x, groundHeight(p.x, p.z) + 0.015, p.z, 0, r() * 6, 0); };
  for (let k = 0; k < 70; k++) { const v = PATIO.v1 + 0.8 + k * 0.62, u = (r() - 0.5) * 0.3 + (k % 2 ? 0.34 : -0.34) - k * 0.03, p = fromHouse(u, v); if (teeSdf(p.x, -p.z) < 1.2) break; slab(u, v, 0.36 + r() * 0.08); }
  for (let k = 0; k < 40; k++) { const u = PATIO.u0 - 0.5 - k * 0.6, v = 11.6 + (k % 2 ? 0.34 : -0.34), p = fromHouse(u, v); if (pathSdf(p.x, -p.z) < 0.5) break; slab(u, v, 0.36 + r() * 0.08); }
  // The club flag.
  const pole = fromHouse(9.5, PATIO.v1 + 4.5), y = groundHeight(pole.x, pole.z); stones.add(cyl(0.035, 0.055, 8, 10), TRIM, pole.x, y + 4, pole.z); stones.add(new THREE.SphereGeometry(0.09, 12, 8), BRASS, pole.x, y + 8.05, pole.z); stones.add(cyl(0.4, 0.46, 0.3, 14), STONE, pole.x, y + 0.08, pole.z); const small = mesh(stones.geometry(), mat, group);
  const cloth = new THREE.PlaneGeometry(1.7, 1.05, 14, 2).translate(0.85, 0, 0), flag = new THREE.Mesh(cloth, new THREE.MeshLambertMaterial({ color: '#17614c', side: THREE.DoubleSide })); flag.position.set(pole.x, y + 7.35, pole.z); flag.userData.base = Float32Array.from(cloth.attributes.position.array); flag.userData.width = 1.7; group.add(flag);

  const reach = { low: 70, medium: 130, high: 220 }[level], shade = new THREE.Group(), cast = new THREE.Mesh(roof.geometry, roof.material); shade.position.copy(house.position); shade.rotation.copy(house.rotation); shade.add(cast);
  return { group, shade, flag, shine() { const on = LIGHT.lamps.value.y; lamp.emissiveIntensity = on * 3.2; glass.emissiveIntensity = on * on * 0.62; }, update(cam) { const d = Math.hypot(cam.position.x - HOUSE.x, cam.position.z - HOUSE.z); chairs.visible = d < reach; small.visible = d < reach * 2.5; } };
}
