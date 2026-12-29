import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SEA } from '../../../shared/course';
import { rng } from '../../../shared/math';
import type { QualityLevel } from '../quality';
import { LIGHT } from './Light';
import { Solids, box, cyl } from './Props';
import { canvas } from './textures';

type V = [number, number, number];
/** Where they lie at anchor: x, metres down the course, and heading. Each is in sight from one of the last four holes and well out of reach of a ball. */
export const MOORINGS: readonly { x: number; d: number; hd: number; paint: 0 | 1 }[] = [
  { x: -632, d: -1172, hd: 0.5, paint: 0 }, { x: -556, d: -905, hd: 1.9, paint: 1 }, { x: -478, d: -588, hd: 0.25, paint: 0 }, { x: -325, d: -236, hd: 3.3, paint: 0 }, { x: -335, d: 6, hd: 2.3, paint: 1 },
];
const PAINT: { hull: V; cabin: V; trim: V }[] = [{ hull: [0.2, 0.47, 0.055], cabin: [0.27, 0.57, 0.06], trim: [0.27, 0.028, 0.024] }, { hull: [0.035, 0.27, 0.38], cabin: [0.07, 0.4, 0.5], trim: [0.42, 0.1, 0.02] }];
const L = 15.5, BEAM = 2.05, WHITE: V = [0.66, 0.64, 0.57], DECK: V = [0.3, 0.215, 0.135], DARK: V = [0.018, 0.02, 0.02], TARP: V = [0.25, 0.32, 0.25], ROPE: V = [0.36, 0.29, 0.18];
const mix = (a: number, b: number, t: number) => a + (b - a) * t, over = (s: number, from: number) => Math.max(0, (s - from) / (1 - from));

// ---- The lines of the hull. `s` runs from the transom at 0 to the stem at 1, `v` from the keel at 0 to the rail at 1.
const half = (s: number) => BEAM * (s < 0.42 ? 0.86 + 0.14 * Math.sin((s / 0.42) * Math.PI * 0.5) : 1 - over(s, 0.42) ** 2.5) + 0.03;
const sheer = (s: number) => 0.98 + 0.16 * Math.max(0, 1 - s / 0.4) ** 2 + 1.75 * over(s, 0.4) ** 2.3;
const keel = (s: number) => -0.75 + 0.35 * Math.max(0, 1 - s / 0.25) ** 2 + 0.55 * over(s, 0.75) ** 2;
/** A point on the planking. Bow is toward -z. */
function hull(s: number, v: number, side: number, out = 0): V {
  const fine = 0.3 + 0.62 * over(s, 0.35) ** 1.5, y = mix(keel(s), sheer(s), v), x = half(s) * Math.max(0, v) ** fine + out;
  return [side * x, y, -(L * (s - 0.5) + 1.5 * over(s, 0.62) ** 1.6 * v)];
}
/** Cabin walls stand just inside the rail and lean in a little. `v` is height above the rail in metres. */
const wall = (s: number, v: number, side: number, out = 0): V => { const [x, y, z] = hull(s, 1, side); return [x - side * (0.16 + v * 0.045 - out), Math.max(y, 0) * 0.35 + 0.72 + v, z]; };

class Skin {
  pos: number[] = []; col: number[] = []; private r = rng(41);
  quad(a: V, b: V, c: V, d: V, col: V, worn = 0.12): void { const k = 1 - worn / 2 + this.r() * worn; for (const p of [a, b, c, a, c, d]) this.pos.push(...p); for (let i = 0; i < 6; i++) this.col.push(col[0] * k, col[1] * k, col[2] * k); }
  /** A run of planking between two heights on both sides of the boat. Each board is its own shade. */
  strakes(f: (s: number, v: number, side: number, out?: number) => V, s0: number, s1: number, n: number, v0: number, v1: number, rows: number, color: (row: number) => V, out = 0, inward = false): void {
    for (const side of [1, -1]) for (let r = 0; r < rows; r++) { const a = mix(v0, v1, r / rows), b = mix(v0, v1, (r + 1) / rows), c = color(r), tone = 0.9 + this.r() * 0.2, lap = out + 0.012; for (let i = 0; i < n; i++) {
      const s = mix(s0, s1, i / n), t = mix(s0, s1, (i + 1) / n), p = [f(s, a, side, lap), f(t, a, side, lap), f(t, b, side, out), f(s, b, side, out)] as const, k: V = [c[0] * tone, c[1] * tone, c[2] * tone];
      if ((side > 0) !== inward) this.quad(p[0], p[1], p[2], p[3], k); else this.quad(p[1], p[0], p[3], p[2], k);
    } }
  }
  geometry(): THREE.BufferGeometry { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.computeVertexNormals(); return g; }
}
const line = (pts: V[], r: number, n: number, sides = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n, r, sides);
/** A spar from one point to another, thinner at the far end. */
function spar(s: Solids, a: V, b: V, r0: number, r1: number, c: V): void { const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), d = q.clone().sub(p), g = cyl(r1, r0, d.length(), 8).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); p.add(q).multiplyScalar(0.5); s.add(g, c, p.x, p.y, p.z); }
/** A heap of net: a soft mound, not a ball. */
function heap(w: number, h: number, d: number, seed: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), y = p.getY(i), k = 1 + 0.1 * Math.sin(a * 3 + seed) + 0.07 * Math.sin(a * 7 + y * 9 + seed * 2); p.setXYZ(i, p.getX(i) * k * w, y ** 1.25 * h * (1 + 0.16 * Math.sin(a * 4 + seed * 3)), p.getZ(i) * k * d); } g.computeVertexNormals(); return g;
}
function lettering(): THREE.CanvasTexture {
  const [c, g] = canvas(512, 256); g.clearRect(0, 0, 512, 256); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#e9e6da'; g.beginPath(); g.arc(128, 128, 104, 0, 7); g.fill(); g.lineWidth = 9; g.strokeStyle = '#16181a'; g.stroke(); g.fillStyle = '#16181a'; g.font = '700 160px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText('B', 128, 138);
  g.font = '700 92px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText('PLM 218', 384, 134, 240); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

const CAB = [0.415, 0.735] as const, EAVE = 2.18, SILL = 1.32;
/** A wooden trawler of the kind that works the Malaysian coast: high upswept bow, wheelhouse forward under a tarpaulin, booms and nets aft. */
function trawler({ hull: green, cabin, trim }: (typeof PAINT)[number], fine: boolean): { body: THREE.BufferGeometry; marks: THREE.BufferGeometry; lines: THREE.BufferGeometry } {
  const N = fine ? 30 : 16, k = new Skin(), s = new Solids(), low: V = [green[0] * 0.55, green[1] * 0.6, green[2] * 0.7];
  // Planking: weathered green up to the rubbing strake, a white band, then the rail.
  k.strakes(hull, 0, 1, N, 0.02, 0.72, 9, (r) => (r < 5 ? low : green)); k.strakes(hull, 0, 1, N, 0.74, 0.97, 3, () => WHITE); k.strakes(hull, 0, 1, N, 0.7, 1, 2, () => trim, -0.09, true);
  // Transom.
  for (let r = 0; r < 8; r++) { const a = 0.02 + r * 0.1225, b = a + 0.1225; k.quad(hull(0, a, -1), hull(0, a, 1), hull(0, b, 1), hull(0, b, -1), r < 5 ? green : WHITE); }
  // Deck, in boards running fore and aft.
  for (let i = 0; i < N; i++) { const a = i / N, b = (i + 1) / N; for (let j = 0; j < 8; j++) { const at = (t: number, u: number): V => { const [x, , z] = hull(t, 0.66, 1); return [x * 0.99 * u, mix(keel(t), sheer(t), 0.66), z]; }; const u = -1 + j / 4, w = u + 0.25; k.quad(at(a, u), at(a, w), at(b, w), at(b, u), DECK, 0.3); } }
  for (const [v, r, c] of [[0.725, 0.055, trim], [1, 0.07, trim]] as [number, number, V][]) for (const side of [1, -1]) s.add(line(Array.from({ length: 15 }, (_, i) => hull(i / 14, v, side, 0.02)), r, N, 6), c);
  s.add(line([hull(0, 1, -1), hull(0, 1, 1)], 0.075, 2), trim);
  // The stem carries on up past the rails to a point.
  { const f = Array.from({ length: 9 }, (_, i) => { const v = i / 7, [, y, z] = hull(1, v, 1); return [0, y, z - 0.03 - (i > 7 ? 0.12 : 0)] as V; }); s.add(line(f, 0.085, 12, 7), trim); const e = f[8]; s.add(new THREE.ConeGeometry(0.085, 0.3, 7), trim, 0, e[1] + 0.12, e[2] - 0.05, -0.35); }
  for (const t of [0.79, 0.87]) { const p = hull(t, 0.96, 1); s.add(box(p[0] * 2, 0.09, 0.2), trim, 0, p[1], p[2]); } for (const x of [-0.16, 0.16]) { const p = hull(0.87, 0.96, 1); s.add(cyl(0.05, 0.06, 0.42, 8), trim, x, p[1] + 0.22, p[2]); }
  // Wheelhouse: boarded sides, an open band of windows between posts, dim inside.
  const [c0, c1] = CAB; k.strakes(wall, c0, c1, fine ? 16 : 8, -0.1, SILL, 7, () => cabin); k.strakes(wall, c0, c1, 4, SILL, EAVE, 1, () => DARK, -0.34); k.strakes(wall, c0, c1, 4, EAVE - 0.17, EAVE, 1, () => cabin, 0.01); k.strakes(wall, c0, c1, fine ? 16 : 8, SILL - 0.01, SILL + 0.07, 1, () => trim, 0.03); k.strakes(wall, c0, c1, fine ? 16 : 8, 0.5, 0.56, 1, () => trim, 0.03);
  for (const [t, dir] of [[c1, 1], [c0, -1]] as const) for (let r = 0; r < 6; r++) { const a = r < 4 ? mix(-0.1, SILL, r / 4) : r === 4 ? SILL : EAVE - 0.17, b = r < 4 ? mix(-0.1, SILL, (r + 1) / 4) : r === 4 ? EAVE - 0.17 : EAVE, q = [wall(t, a, -1), wall(t, a, 1), wall(t, b, 1), wall(t, b, -1)] as const, c = r === 4 ? DARK : cabin; if (dir > 0) k.quad(q[1], q[0], q[3], q[2], c); else k.quad(q[0], q[1], q[2], q[3], c); }
  for (const side of [1, -1]) for (let i = 0; i <= 5; i++) { const t = mix(c0 + 0.004, c1 - 0.004, i / 5); spar(s, wall(t, SILL, side, 0.02), wall(t, EAVE, side, 0.02), 0.035, 0.035, i % 5 ? cabin : trim); }
  { const a = wall(c1, SILL, -1), b = wall(c1, SILL, 1); for (const u of [0.33, 0.67]) spar(s, [mix(a[0], b[0], u), a[1], a[2] - 0.02], [mix(a[0], b[0], u), a[1] + EAVE - SILL, a[2] - 0.02], 0.035, 0.035, cabin); }
  for (const [t, x, r] of [[0.5, -0.95, 0.27], [0.53, 0.98, 0.25]]) { const p = wall(t, SILL, 1); s.add(cyl(r, r, 0.8, 14), [0.015, 0.08, 0.42], x * 1.42, p[1] + 0.12, p[2]); }
  // The tarpaulin is stretched over a frame: a shallow crown, sagging between the hoops, with a hem that hangs.
  { const M = 12, E = fine ? 18 : 10, P = (i: number, j: number): V => { const t = mix(c0 - 0.02, c1 + 0.015, i / E), u = -1 + (2 * j) / M, w = wall(Math.min(1, t), EAVE, 1), hang = Math.abs(u) === 1 ? 0.16 + 0.03 * Math.sin(i * 1.7) : 0; return [(w[0] + 0.17) * Math.sin(u * 1.45) / Math.sin(1.45), w[1] + 0.06 + 0.24 * (1 - u * u) - 0.035 * Math.sin((i / E) * Math.PI * 4) ** 2 - hang, w[2]]; };
    for (let i = 0; i < E; i++) for (let j = 0; j < M; j++) k.quad(P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), TARP, 0.16); for (const i of [0, E]) for (let j = 1; j < M - 1; j++) { const a = P(i, j), b = P(i, j + 1), dn = (p: V): V => [p[0], p[1] - 0.13, p[2]]; if (i) k.quad(dn(b), dn(a), a, b, TARP); else k.quad(dn(a), dn(b), b, a, TARP); } }
  // Mast, booms, and the low engine house aft with nets piled on it.
  const Z = (t: number) => hull(t, 0.9, 1)[2], D = (t: number) => mix(keel(t), sheer(t), 0.66), foot: V = [0, D(0.375) - 0.05, Z(0.375)], top: V = [0, 5.35, Z(0.38)]; spar(s, foot, top, 0.1, 0.065, trim); spar(s, [-0.75, 3.9, Z(0.378)], [0.75, 3.9, Z(0.378)], 0.045, 0.045, trim);
  const boomA: V = [-0.7, 6.9, Z(0.16)], boomB: V = [0.62, 6.35, Z(0.075)], boomC: V = [0.98, 6.0, Z(0.09)]; spar(s, [-0.45, 1.9, Z(0.35)], boomA, 0.1, 0.07, trim); spar(s, [0.42, 1.9, Z(0.35)], boomB, 0.1, 0.07, trim); spar(s, [0.72, 1.9, Z(0.34)], boomC, 0.085, 0.06, trim); spar(s, [-0.95, 1.9, Z(0.355)], [1.05, 1.9, Z(0.355)], 0.075, 0.075, trim); for (const x of [-0.95, 1.05]) spar(s, [x, D(0.355) - 0.05, Z(0.355)], [x, 2, Z(0.355)], 0.075, 0.07, trim);
  for (const b of [boomA, boomB, boomC]) s.add(new THREE.SphereGeometry(0.1, 8, 6), DARK, b[0], b[1] - 0.12, b[2]);
  const hz = Z(0.255), hl = 2.3; for (let r = -2; r < 5; r++) s.add(box(2.1, 0.2, hl), r === 4 ? trim : [cabin[0] * (0.86 + Math.abs(r % 2) * 0.12), cabin[1] * (0.86 + Math.abs(r % 2) * 0.12), cabin[2]], 0, 0.72 + r * 0.2, hz); s.add(box(2.13, 0.42, 0.8), [0.02, 0.2, 0.46], 0, 1.08, hz + 0.45);
  const NET: V = [0.03, 0.04, 0.036]; s.add(heap(0.72, 0.62, 0.7, 1), NET, -0.35, 1.6, hz - 0.45).add(heap(0.6, 0.5, 0.62, 2.4), [0.04, 0.055, 0.045], 0.45, 1.6, hz - 0.25).add(heap(0.66, 0.46, 0.55, 4), NET, 0.15, 1.6, hz + 0.6);
  for (const [x, z, c] of [[-0.9, 0.2, [0.12, 0.42, 0.48]], [0.92, 0.7, [0.75, 0.72, 0.62]], [0.3, -0.75, [0.72, 0.3, 0.05]]] as [number, number, V][]) s.add(new THREE.SphereGeometry(0.11, 10, 8), c, x, 1.72, hz + z);
  spar(s, [0.72, 1.55, hz - 0.9], [0.72, 2.65, hz - 0.9], 0.075, 0.075, [0.05, 0.035, 0.03]); s.add(cyl(0.085, 0.085, 0.3, 8), [0.05, 0.035, 0.03], 0.72, 2.7, hz - 0.78, 1.15);
  s.add(cyl(0.29, 0.29, 0.85, 16), [0.015, 0.32, 0.12], 1.08, D(0.15) + 0.42, Z(0.15)); for (const y of [0.2, 0.43, 0.66]) s.add(cyl(0.3, 0.3, 0.03, 16), [0.02, 0.38, 0.15], 1.08, D(0.15) + y, Z(0.15));
  for (const [x, t, y] of [[-1.05, 0.08, 0.12], [-1.05, 0.08, 0.385], [-0.42, 0.06, 0.12]]) s.add(box(0.56, 0.27, 0.42), [0.02, 0.14, 0.5], x, D(t) + y, Z(t), 0, x * 0.2); s.add(heap(0.42, 0.34, 0.4, 7), [0.62, 0.61, 0.57], 0.35, D(0.06) - 0.02, Z(0.06)).add(heap(0.5, 0.2, 0.42, 3), ROPE, -0.25, D(0.125) - 0.02, Z(0.125)); s.add(cyl(0.2, 0.2, 1.1, 12), [0.1, 0.07, 0.05], 0, 1.05, Z(0.36), 0, 0, Math.PI / 2);
  // Tyres over the side to fend off the jetty.
  for (const side of [1, -1]) for (const t of [0.2, 0.44, 0.6]) { const p = hull(t, 0.78, side, 0.1); s.add(new THREE.TorusGeometry(0.22, 0.075, 7, 16), DARK, p[0], p[1], p[2], 0, Math.PI / 2); }
  // Aerials over the wheelhouse, and the pole the flag flies from is the mast.
  for (const [x, t, h] of [[-0.7, 0.72, 2.6], [0.65, 0.71, 1.5]]) { const p = wall(t, EAVE, 1); spar(s, [x, p[1], p[2]], [x, p[1] + h, p[2]], 0.022, 0.009, WHITE); }
  const flag = new THREE.PlaneGeometry(1.15, 0.72, 10, 3), fp = flag.attributes.position; for (let i = 0; i < fp.count; i++) { const u = fp.getX(i) / 1.15 + 0.5; fp.setXYZ(i, Math.sin(u * 6) * 0.1 * u, fp.getY(i) - u * u * 0.25, u * 1.1); } flag.computeVertexNormals(); const back = flag.clone().toNonIndexed(), bi = back.attributes.position; for (let i = 0; i < bi.count; i += 3) { const a = [bi.getX(i), bi.getY(i), bi.getZ(i)]; bi.setXYZ(i, bi.getX(i + 1), bi.getY(i + 1), bi.getZ(i + 1)); bi.setXYZ(i + 1, a[0], a[1], a[2]); } back.computeVertexNormals();
  const FLAG: V = [0.012, 0.045, 0.3]; s.add(flag, FLAG, 0, 4.85, top[2] + 0.06); s.add(back, FLAG, 0, 4.85, top[2] + 0.06);

  // Painted on: the white flash and letters down each side.
  const mpos: number[] = [], muv: number[] = [], decal = (f: (u: number, v: number) => V, n: number, u0: number, u1: number, side: number) => { for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, q = side > 0 ? [[a, 0], [b, 0], [b, 1], [a, 0], [b, 1], [a, 1]] : [[b, 0], [a, 0], [a, 1], [b, 0], [a, 1], [b, 1]]; for (const [u, v] of q) { mpos.push(...f(u, v)); muv.push(mix(u0, u1, side > 0 ? u : 1 - u), v); } } };
  // From starboard the bow is to the right, from port to the left: the picture is turned round so the letters read properly on both.
  for (const side of [1, -1]) { decal((u, v) => wall(mix(0.655, 0.7, u), mix(0.62, 1.26, v), side, 0.06), 3, 0, 0.5, side); decal((u, v) => hull(mix(0.8, 0.93, u), mix(0.77, 0.95, v), side, 0.05), 10, 0.5, 1, side); }
  k.strakes((t, v, side, out) => wall(t, 0.62 + v + (0.68 - t) * 1.7 * Math.min(1, (0.68 - t) * 9), side, out), 0.44, 0.66, 14, 0, 0.13, 1, () => WHITE, 0.05);
  const marks = new THREE.BufferGeometry(); marks.setAttribute('position', new THREE.Float32BufferAttribute(mpos, 3)); marks.setAttribute('uv', new THREE.Float32BufferAttribute(muv, 2)); marks.computeVertexNormals();
  // Rigging: stays to the bow and stern, and the falls that hang from the booms.
  const bow = hull(1, 1, 1), rope: V[] = [], tie = (a: V, b: V, sag = 0.1) => { let p = a; for (let i = 1; i <= 5; i++) { const t = i / 5, q: V = [mix(a[0], b[0], t), mix(a[1], b[1], t) - sag * 4 * t * (1 - t), mix(a[2], b[2], t)]; rope.push(p, q); p = q; } };
  tie(top, [0, bow[1] + 0.3, bow[2]], 0.25); for (const b of [boomA, boomB, boomC]) { tie(top, b, 0.12); tie(b, [b[0] * 1.6, 1.15, Z(0.02)], 0.2); tie(b, [b[0], 1.7, hz + 0.5], 0.15); tie(b, [b[0] * 1.3, 1.3, Z(0.16)], 0.3); } tie(boomA, boomB, 0.2); for (const x of [-1, 1]) { tie(top, [x * half(0.3), 1, Z(0.3)], 0.05); tie([x * 0.75, 3.9, Z(0.378)], [x * half(0.45) * 0.9, 1.7, Z(0.42)], 0.03); } for (let i = 1; i < 5; i++) tie([mix(0.42, boomB[0], i / 5), mix(1.9, boomB[1], i / 5), mix(Z(0.35), boomB[2], i / 5)], [0.3, 1.9, hz + i * 0.2], 0.12);
  const lines = new THREE.BufferGeometry(); lines.setAttribute('position', new THREE.Float32BufferAttribute(rope.flat(), 3));
  const solids = s.geometry(); for (const n of Object.keys(solids.attributes)) if (!['position', 'color', 'normal'].includes(n)) solids.deleteAttribute(n);
  return { body: mergeGeometries([k.geometry(), solids])!, marks, lines };
}

export interface Boats { group: THREE.Group; shine(): void; update(t: number): void }
/** A few trawlers lying off the last holes, riding the swell. */
export function buildBoats(level: QualityLevel): Boats {
  const group = new THREE.Group(), fine = level !== 'low', kinds = PAINT.map((p) => trawler(p, fine)), paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, envMapIntensity: 0.75, side: THREE.DoubleSide }), sign = new THREE.MeshStandardMaterial({ map: lettering(), transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }), rope = new THREE.LineBasicMaterial({ color: 0x2b241c, transparent: true, opacity: 0.6 });
  const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.3, 1.2) }), bulb = new THREE.SphereGeometry(0.11, 8, 6);
  const all = MOORINGS.map((m) => { const b = new THREE.Group(), k = kinds[m.paint], body = new THREE.Mesh(k.body, paint), l = new THREE.Mesh(bulb, lamp); l.position.set(0, 5.5, hull(0.38, 0.9, 1)[2]); l.name = 'lamp'; b.add(body, new THREE.Mesh(k.marks, sign), l); if (fine) b.add(new THREE.LineSegments(k.lines, rope)); b.position.set(m.x, SEA, -m.d); b.rotation.order = 'YXZ'; group.add(b); return b; });
  const shine = () => { const dark = LIGHT.day.value < 0.6; for (const b of all) b.getObjectByName('lamp')!.visible = dark; }; shine();
  // Long swell under a heavy hull: slow, and each boat in its own time. At anchor they swing a little too.
  return { group, shine, update(t) { all.forEach((b, i) => { const q = i * 2.3; b.position.y = SEA + 0.1 * Math.sin(t * 0.72 + q) + 0.04 * Math.sin(t * 1.31 + q * 2); b.rotation.set(0.018 * Math.sin(t * 0.64 + q + 1), -MOORINGS[i].hd + 0.05 * Math.sin(t * 0.05 + q), 0.04 * Math.sin(t * 0.83 + q * 1.7)); }); } };
}
