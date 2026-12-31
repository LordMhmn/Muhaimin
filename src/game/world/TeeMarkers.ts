import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from '../../../shared/math';
import type { SiteId } from '../../../shared/venue';

/**
 * The pair of markers on each tee, one kind to a course and none of them a ball. Palmera: a short turned teak post with a brass
 * collar and a painted cap. Cobble Cove: a flat beach cobble with a painted band round its middle. Magnolia National: a short
 * section of pine log, cut on the slant so that its painted face looks back at the player. Auldhaven: a little milestone of pale
 * sandstone with a rounded head, the colour of the tee let into its face. Heron Lagoon: a small bronze turtle, its shell painted. Longleaf Sands: a clay turpentine cup turned
 * upside down, as the pine woods were once full of, painted above its bare rim. Steelmoor: a hand's length of old railway line standing on its foot, the head of it painted.
 */
type V = [number, number, number];
export const TEE_PAINT: Record<'blue' | 'white' | 'red', V> = { blue: [0.025, 0.1, 0.4], white: [0.83, 0.82, 0.77], red: [0.48, 0.028, 0.025] };

/** A sheet over `u` along and `v` around, with true normals and a colour at every corner. */
function sheet(at: (u: number, v: number) => V, us: number[], around: number, tone: (u: number, v: number, p: V) => V): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [], e = 2e-4, a = new THREE.Vector3(), b = new THREE.Vector3(), lo = us[0], hi = us[us.length - 1];
  for (const u of us) for (let k = 0; k <= around; k++) {
    // Measured just inside the ends, where a pole would leave nothing to measure.
    const v = k / around, w = Math.min(hi - 2 * e, Math.max(lo + 2 * e, u)), p = at(u, v);
    a.set(...at(w + e, v)).sub(b.set(...at(w - e, v))); b.set(...at(w, v + e)); const c = at(w, v - e); b.x -= c[0]; b.y -= c[1]; b.z -= c[2]; a.cross(b).normalize();
    pos.push(...p); nor.push(a.x, a.y, a.z); col.push(...tone(u, v, p));
  }
  for (let i = 0; i + 1 < us.length; i++) for (let k = 0; k < around; k++) { const p = i * (around + 1) + k, q = p + around + 1; idx.push(p, q, p + 1, p + 1, q, q + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  const flat = g.toNonIndexed(); g.dispose(); return flat;
}
const times = (c: V, k: number): V => [c[0] * k, c[1] * k, c[2] * k], steps = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
/** Darker where it stands in the grass. */
const foot = (y: number) => 0.55 + 0.45 * Math.min(1, Math.max(0, y) / 0.035);

function teak(paint: V, seed: number): THREE.BufferGeometry[] {
  const turn = seed * 1.7, SIDES = 20;
  // Each run of the lathe is smooth in itself and has a crisp edge against the next.
  const run = (line: [number, number][], tone: (v: number, y: number) => V) => { const n = line.length - 1; return sheet((u, v) => { const i = Math.min(n - 1, Math.max(0, Math.floor(u))), t = u - i, r = line[i][0] + (line[i + 1][0] - line[i][0]) * t, y = line[i][1] + (line[i + 1][1] - line[i][1]) * t, a = v * Math.PI * 2; return [Math.cos(a) * r, y, Math.sin(a) * r]; }, steps(0, n, n), SIDES, (_, v, p) => tone(v, p[1])); };
  const wood = (v: number, y: number) => times([0.25, 0.118, 0.046], foot(y) * (0.92 + 0.13 * Math.sin(v * Math.PI * 6 + turn) + 0.09 * Math.sin(v * Math.PI * 16 + turn * 2)));
  const brass = (v: number) => times([0.6, 0.39, 0.13], 0.92 + 0.16 * Math.sin(v * Math.PI * 4 + 1)), coat = (k: number) => () => times(paint, k);
  return [
    run([[0.029, -0.04], [0.032, 0.05], [0.0355, 0.128]], wood), run([[0.0355, 0.128], [0.0372, 0.1288]], brass), run([[0.0372, 0.1288], [0.0372, 0.1335]], brass), run([[0.0372, 0.1335], [0.0355, 0.1343]], brass),
    run([[0.0355, 0.1343], [0.0366, 0.158]], coat(0.97)), run([[0.0366, 0.158], [0.0335, 0.1625]], coat(1)), run([[0.0335, 0.1625], [0.018, 0.1655], [0.0002, 0.1665]], coat(1)),
  ];
}

function cobble(paint: V, seed: number): THREE.BufferGeometry[] {
  const r = rng(seed * 131 + 7), L = 0.104 + r() * 0.012, H = 0.042 + r() * 0.005, D = 0.074 + r() * 0.009, f = [r(), r(), r(), r()].map((q) => q * 6.28), warm = r(), E = 2.35, BAND = 0.021, lean = (r() - 0.5) * 0.3;
  type P = THREE.Vector3;
  // Worn by the sea: fuller than an egg, a little uneven, and never the same twice.
  const out = (d: P): P => { const k = (Math.abs(d.x) ** E + Math.abs(d.y) ** E + Math.abs(d.z) ** E) ** (-1 / E) * (1 + 0.035 * Math.sin(d.x * 2.1 + f[0]) + 0.04 * Math.sin(d.z * 2.4 + d.x * 1.3 + f[1]) + 0.02 * Math.sin(d.y * 3 + d.z * 2 + f[2])); return new THREE.Vector3(d.x * k * L, 0.03 + d.y * k * H, d.z * k * D); };
  const side = (d: P) => { const q = out(d); return q.x + q.z * lean; }, mid = (a: P, b: P, t: number) => a.clone().lerp(b, t).normalize();
  const face = (d: P): P => { const a = new THREE.Vector3(Math.abs(d.y) < 0.9 ? 0 : 1, Math.abs(d.y) < 0.9 ? 1 : 0, 0).cross(d).normalize(), b = d.clone().cross(a), e = 0.02, to = (t: P, k: number) => out(d.clone().addScaledVector(t, k).normalize()); return to(a, e).sub(to(a, -e)).cross(to(b, e).sub(to(b, -e))).normalize(); };
  const pos: number[] = [], nor: number[] = [], col: number[] = [];
  // What lies in the turf is never seen, so it is never drawn: there are over fifty of these on a course.
  const put = (ds: P[], painted: boolean) => { if (ds.every((d) => out(d).y < -0.006)) return; for (let i = 1; i + 1 < ds.length; i++) for (const d of [ds[0], ds[i], ds[i + 1]]) {
    const q = out(d), n = face(d), g = 0.94 + 0.09 * Math.sin(d.x * 7 + d.z * 5 + f[3]) + 0.05 * Math.sin(d.z * 17 - d.x * 13 + f[0]), c = painted ? times(paint, foot(q.y)) : times([0.215 + warm * 0.035, 0.208 + warm * 0.016, 0.196], foot(q.y) * g); pos.push(q.x, q.y, q.z); nor.push(n.x, n.y, n.z); col.push(...c);
  } };
  /** The part of a face on one side of a line across the stone, cut exactly along it. */
  const cut = (ds: P[], line: number, over: boolean): P[] => { const keep: P[] = []; ds.forEach((a, i) => { const b = ds[(i + 1) % ds.length], p = side(a) - line, q = side(b) - line, on = over ? p >= 0 : p < 0; if (on) keep.push(a); if (p >= 0 !== q >= 0) { let lo = 0, hi = 1; for (let k = 0; k < 18; k++) { const t = (lo + hi) / 2; if (side(mid(a, b, t)) - line >= 0 === p >= 0) lo = t; else hi = t; } keep.push(mid(a, b, lo)); } }); return keep; };
  const ball = new THREE.IcosahedronGeometry(1, 4), v = ball.attributes.position;
  for (let i = 0; i < v.count; i += 3) { const ds = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(v, i + k).normalize()), right = cut(ds, -BAND, true); put(cut(ds, -BAND, false), false); put(cut(right, BAND, false), true); put(cut(right, BAND, true), false); }
  ball.dispose(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return [g];
}

function log(paint: V, seed: number): THREE.BufferGeometry[] {
  const r = rng(seed * 177 + 3), R = 0.056 + r() * 0.004, f = r() * 6.28, SIDES = 36, tall = 0.104, slant = 0.62, top = (z: number) => tall - z * slant, round = (a: number) => R * (1 + 0.022 * Math.sin(a * 2 + f));
  /** Plates of bark, uneven round the trunk, dying away towards the cut. */
  const ridge = (a: number) => Math.sin(a * 9 + 1.7 * Math.sin(a * 2 + f)) * (0.6 + 0.4 * Math.sin(a * 5 + f * 2));
  const side = (u: number, v: number): V => { const a = v * Math.PI * 2, k = round(a) + 0.0035 + 0.0017 * ridge(a + u * 0.25), x = Math.cos(a) * k, z = Math.sin(a) * k; return [x, -0.05 + (top(z) + 0.05) * u, z]; };
  const over = (u: number, v: number): V => { const a = -v * Math.PI * 2, k = round(a) * Math.min(1, u) + Math.max(0, u - 1) * 100 * (0.0035 + 0.0017 * ridge(a + 0.25)), x = Math.cos(a) * k, z = Math.sin(a) * k; return [x, top(z), z]; };
  const bark = (u: number, a: number, y: number) => times([0.135, 0.075, 0.044], foot(y) * (0.95 + 0.34 * ridge(a + u * 0.25) + 0.12 * Math.sin(u * 11 + a * 5)));
  return [
    sheet(side, [0, 0.4, 0.7, 1], SIDES, (u, v, p) => bark(u, v * Math.PI * 2, p[1])), sheet(over, [1, 1.01], SIDES, (_, v, p) => times(bark(1, -v * Math.PI * 2, p[1]), 0.8)),
    sheet(over, [0.88, 1], SIDES, (u) => times([0.56, 0.39, 0.2], u > 0.95 ? 0.82 : 1)), sheet(over, [0.0005, 0.88], SIDES, () => paint),
  ];
}

function milestone(paint: V, seed: number): THREE.BufferGeometry[] {
  const f = seed * 2.3, W = 0.052, T = 0.026, LOW = -0.05, SHOULDER = 0.098, N = 14, stone: V = [0.42, 0.375, 0.295];
  /** The outline, up one side, over the round head and down the other, drawn in by `k`. */
  const line = (k: number): [number, number][] => [[-(W - k), LOW], [-(W - k), SHOULDER], ...Array.from({ length: N + 1 }, (_, i): [number, number] => { const a = Math.PI * (1 - i / N); return [Math.cos(a) * (W - k), SHOULDER + Math.sin(a) * (W - k)]; }), [W - k, SHOULDER], [W - k, LOW]];
  const grain = (x: number, y: number, z: number) => foot(y) * (0.94 + 0.07 * Math.sin(x * 160 + f) * Math.sin(y * 120 + f * 2) + 0.05 * Math.sin(z * 300 + y * 210 + f));
  const pos: number[] = [], nor: number[] = [], col: number[] = [], tri = (a: V, b: V, c: V, n: V, tone: V, plain = false) => { for (const p of [a, b, c]) { pos.push(...p); nor.push(...n); col.push(...(plain ? times(tone, foot(p[1])) : times(tone, grain(...p)))); } };
  const at = (p: [number, number], z: number): V => [p[0], p[1], z], unit = (x: number, y: number, z: number): V => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
  const band = (a: [number, number][], za: number, b: [number, number][], zb: number, nz: number, tone: V, plain = false) => { for (let i = 0; i + 1 < a.length; i++) { const dx = a[i + 1][0] - a[i][0], dy = a[i + 1][1] - a[i][1], l = Math.hypot(dx, dy); if (l < 1e-6) continue; const n = unit((-dy / l) * Math.sqrt(1 - nz * nz), (dx / l) * Math.sqrt(1 - nz * nz), nz); const p = at(a[i], za), q = at(a[i + 1], za), s = at(b[i + 1], zb), t = at(b[i], zb); tri(p, s, q, n, tone, plain); tri(p, t, s, n, tone, plain); } };
  const fill = (a: [number, number][], z: number, nz: number, tone: V, plain = false) => { for (let i = 1; i + 1 < a.length; i++) { const o = at(a[0], z), p = at(a[i], z), q = at(a[i + 1], z); if (nz > 0) tri(o, q, p, [0, 0, nz], tone, plain); else tri(o, p, q, [0, 0, nz], tone, plain); } };
  const E = 0.0045, outer = line(0), worn = line(E), rim = line(0.011), set: [number, number][] = line(0.012).map(([x, y]) => [x, Math.max(y, 0.028)]);
  band(outer, T - E, outer, -T + E, 0, stone); band(worn, T, outer, T - E, 0.72, times(stone, 1.06)); band(outer, -T + E, worn, -T, -0.72, stone); fill(worn, -T, -1, stone);
  // Its face, with the painted panel sunk three millimetres into it.
  band(rim, T, worn, T, 1, times(stone, 1.04)); fill(rim, T - 0.0002, 1, times(stone, 1.0)); fill(set, T + 0.0008, 1, times(paint, 1), true);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return [g];
}

/** A river turtle cast in bronze, thirteen centimetres long, facing the player: a smooth painted shell with a rim, its head just out, four feet flat in the grass. */
function turtle(paint: V, seed: number): THREE.BufferGeometry[] {
  const BRONZE: V = [0.225, 0.150, 0.070], A = 0.052, C = 0.064, H = 0.048, f = seed * 1.9, tau = Math.PI * 2;
  const shell = (u: number, v: number): V => { const a = -v * tau, up = Math.sin(u * 1.5708) ** 0.86, w = Math.max(0, Math.cos(u * 1.5708)) ** 0.92; return [Math.cos(a) * A * w, 0.017 + up * H, Math.sin(a) * C * w * (1 + 0.04 * Math.sin(a))]; };
  const rim = (u: number, v: number): V => { const a = -v * tau, t = u * tau, k = 0.0042 * Math.cos(t); return [Math.cos(a) * (A + 0.0025 + k), 0.017 + 0.0046 * Math.sin(t), Math.sin(a) * (C + 0.0025 + k)]; };
  const egg = (x: number, y: number, z: number, rx: number, ry: number, rz: number, turn: number) => sheet((u, v) => { const a = -v * tau, w = Math.cos((u - 0.5) * Math.PI), p = Math.cos(a) * w * rx, q = Math.sin(a) * w * rz; return [x + p * Math.cos(turn) + q * Math.sin(turn), y + Math.sin((u - 0.5) * Math.PI) * ry, z - p * Math.sin(turn) + q * Math.cos(turn)]; }, steps(0, 1, 6), 12, (_, v, p) => times(BRONZE, foot(p[1]) * (0.94 + 0.12 * Math.sin(v * tau * 2 + f))));
  return [sheet(shell, steps(0, 1, 9), 32, (u, v) => times(paint, (0.93 + 0.07 * u) * (u < 0.98 && Math.abs(Math.sin(v * tau * 3 + 0.5)) < 0.09 && u < 0.62 ? 0.8 : 1))), sheet(rim, steps(0, 1, 8), 32, (_, v) => times(BRONZE, 0.95 + 0.12 * Math.sin(v * tau * 5 + f))),
    egg(0, 0.021, 0.077, 0.0135, 0.0115, 0.0195, 0), egg(0.044, 0.007, 0.048, 0.012, 0.0085, 0.021, 0.75), egg(-0.044, 0.007, 0.048, 0.012, 0.0085, 0.021, -0.75), egg(0.040, 0.006, -0.050, 0.0105, 0.0075, 0.017, 2.45), egg(-0.040, 0.006, -0.050, 0.0105, 0.0075, 0.017, -2.45)];
}

/** A little cup of red clay, mouth down: thrown by hand, so never quite round, a bare rim in the grass and paint above it. */
function cup(paint: V, seed: number): THREE.BufferGeometry[] {
  const f = seed * 2.1, SIDES = 32, tau = Math.PI * 2, CLAY: V = [0.40, 0.165, 0.082], run = (line: [number, number][], tone: (v: number, y: number) => V) => { const n = line.length - 1; return sheet((u, v) => { const i = Math.min(n - 1, Math.max(0, Math.floor(u))), t = u - i, a = v * tau, r = (line[i][0] + (line[i + 1][0] - line[i][0]) * t) * (1 + 0.012 * Math.sin(a * 2 + f)), y = line[i][1] + (line[i + 1][1] - line[i][1]) * t; return [Math.cos(a) * r, y, Math.sin(a) * r]; }, steps(0, n, n), SIDES, (_, v, p) => tone(v, p[1])); };
  const clay = (v: number, y: number) => times(CLAY, foot(y) * (0.94 + 0.08 * Math.sin(v * tau * 3 + f) + 0.05 * Math.sin(v * tau * 11 + f * 2))), coat = (k: number) => (v: number) => times(paint, k * (0.97 + 0.03 * Math.sin(v * tau * 2 + f)));
  return [run([[0.0565, -0.03], [0.0575, 0.022]], clay), run([[0.0575, 0.022], [0.0545, 0.0265]], clay), run([[0.0545, 0.0265], [0.0505, 0.0275]], clay), run([[0.0505, 0.0275], [0.0495, 0.033]], clay), run([[0.0495, 0.033], [0.0395, 0.1]], coat(1)), run([[0.0395, 0.1], [0.0372, 0.1045], [0.0335, 0.1062]], coat(1)), run([[0.0335, 0.1062], [0.0185, 0.1066]], coat(0.98)), run([[0.0185, 0.1066], [0.0165, 0.1046]], clay), run([[0.0165, 0.1046], [0.0002, 0.1044]], clay)];
}

/** A piece sawn off a light rail, twelve centimetres long: a broad foot, a thin web, and the head painted. The saw left its ends bright. */
function rail(paint: V, seed: number): THREE.BufferGeometry[] {
  const f = seed * 1.7, IRON: V = [0.105, 0.078, 0.062], CUT: V = [0.30, 0.295, 0.285], L = 0.06, half: [number, number][] = [[0.045, -0.03], [0.045, 0.0085], [0.0435, 0.0105], [0.013, 0.0165], [0.0068, 0.0225], [0.0062, 0.05], [0.0085, 0.0565], [0.0205, 0.0615], [0.0222, 0.0635], [0.0222, 0.0795], [0.0195, 0.0845], [0.0125, 0.0865], [0, 0.087]], ring = [...half, ...half.slice(0, -1).reverse().map(([x, y]): [number, number] => [-x, y])], HEAD = 0.0605;
  const pos: number[] = [], nor: number[] = [], col: number[] = [], tri = (p: V[], n: V[], c: V[]) => { for (let i = 0; i < 3; i++) { pos.push(...p[i]); nor.push(...n[i]); col.push(...c[i]); } }, tone = (x: number, y: number, z: number): V => (y > HEAD ? times(paint, 0.97 + 0.03 * Math.sin(z * 90 + f)) : times(IRON, foot(y) * (0.9 + 0.16 * Math.sin(z * 120 + x * 260 + f) * Math.sin(y * 190 + f * 2))));
  // Its length runs away from the player; the corners along it are rounded by the light alone.
  const N = ring.length, side = (i: number): V => { const a = ring[Math.max(0, i - 1)], b = ring[Math.min(N - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); return [dy / l, -dx / l, 0]; };
  for (let i = 0; i + 1 < N; i++) { const a = ring[i], b = ring[i + 1], sharp = Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.02 || a[1] < 0.02, dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), flat: V = [dy / l, -dx / l, 0], n0 = sharp ? flat : side(i), n1 = sharp ? flat : side(i + 1); for (let k = 0; k < 6; k++) { const z0 = -L + (2 * L * k) / 6, z1 = -L + (2 * L * (k + 1)) / 6, A: V = [...a, z0], B: V = [...b, z0], C: V = [...b, z1], D: V = [...a, z1]; const mid = (p: V): V => tone(p[0], i >= 7 && i < N - 8 ? Math.max(p[1], HEAD + 0.001) : Math.min(p[1], HEAD - 0.001), p[2]); tri([A, B, C], [n0, n1, n1], [mid(A), mid(B), mid(C)]); tri([A, C, D], [n0, n1, n0], [mid(A), mid(C), mid(D)]); } }
  // The cut ends: bare steel to the neck, paint on the head.
  for (const [part, painted] of [[half.slice(0, 7), false], [half.slice(6), true]] as const) { const out = [...part, ...part.filter(([x]) => x > 0).reverse().map(([x, y]): [number, number] => [-x, y])], face = new THREE.ShapeGeometry(new THREE.Shape(out.map(([x, y]) => new THREE.Vector2(x, y)))).toNonIndexed(), q = face.attributes.position; for (const k of [1, -1]) for (let i = 0; i < q.count; i += 3) { const p = [0, 1, 2].map((e): V => [q.getX(i + e), q.getY(i + e), k * L]); if (k < 0) p.reverse(); tri(p, [[0, 0, k], [0, 0, k], [0, 0, k]], p.map((v) => (painted ? paint : times(CUT, foot(v[1]) * (0.95 + 0.06 * Math.sin(v[0] * 900 + f)))))); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return [g];
}

const KINDS = [teak, cobble, log, milestone, turtle, cup, rail] as const;
/** One marker standing on the ground at the origin, coloured for its tee, its face towards +z. No two of a course are quite alike. */
export function teeMarker(site: SiteId, paint: V, seed: number): THREE.BufferGeometry { return mergeGeometries(KINDS[site](paint, seed))!; }
