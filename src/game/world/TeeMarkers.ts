import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from '../../../shared/math';

/**
 * The pair of markers on each tee, one kind to a course and none of them a ball. Palmera: a short turned teak post with a brass
 * collar and a painted cap. Cobble Cove: a flat beach cobble with a painted band round its middle. Magnolia National: a short
 * section of pine log, cut on the slant so that its painted face looks back at the player.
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
  const r = rng(seed * 131 + 7), L = 0.102 + r() * 0.012, H = 0.042 + r() * 0.006, D = 0.068 + r() * 0.009, f1 = r() * 6.28, f2 = r() * 6.28, warm = r(), BAND = 0.21;
  // Worn by the sea: fuller than an egg, a little uneven, and never the same twice.
  const at = (lift: number) => (u: number, v: number): V => { const a = v * Math.PI * 2, s = Math.max(0, 1 - Math.abs(u) ** 2.6) ** 0.44, k = 1 + 0.045 * Math.sin(a + f1 + u * 1.6) + 0.03 * Math.sin(a * 2 + f2 - u * 2.2); return [u * L + 0.004 * Math.sin(a + f2) * s, 0.03 + Math.sin(a) * (H * s * k + lift), Math.cos(a) * (D * s * k + lift)]; };
  const stone = (u: number, v: number, p: V) => { const h = Math.sin(u * 91.7 + Math.round((v % 1) * 20) * 47.3 + seed * 13.1) * 4375.5, n = h - Math.floor(h); return times([0.205 + warm * 0.035, 0.2 + warm * 0.016, 0.19], foot(p[1]) * (0.8 + n * 0.3 + 0.07 * Math.sin(u * 5 + v * 9 + f1))); };
  const coat = (_: number, __: number, p: V) => times(paint, foot(p[1]));
  return [sheet(at(0), [-1, -0.985, -0.93, -0.8, -0.55, -BAND], 20, stone), sheet(at(0.0007), [-BAND, BAND], 20, coat), sheet(at(0), [BAND, 0.55, 0.8, 0.93, 0.985, 1], 20, stone)];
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

const KINDS = [teak, cobble, log] as const;
/** One marker standing on the ground at the origin, coloured for its tee, its face towards +z. No two of a course are quite alike. */
export function teeMarker(site: 0 | 1 | 2, paint: V, seed: number): THREE.BufferGeometry { return mergeGeometries(KINDS[site](paint, seed))!; }
