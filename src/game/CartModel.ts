import * as THREE from 'three';
import { SITES } from '../../shared/course';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { cartFloor, type CartPose } from '../../shared/cart';
import type { CartColour } from '../../shared/protocol';
import type { Kit } from '../../shared/gear';
import { partsOf, type Stuff } from '../../shared/stuff';
import { BagModel } from './BagModel';
import type { Venue } from '../../shared/venue';
import { Fader } from './fade';
import { FILL, FINE, filmCamera, helmOf, overTop, rimFace, roofMat, tyreOf, underglow } from './cartparts';
import { pad, panel, strut, type Station } from './panels';
import { CartRadio, CartTv } from './radio';
import { here } from './here';
import { rng } from '../../shared/math';
import { Sculpt, rgb, shade, type RGB } from './body';

/** How far the steering wheel turns at full lock, in radians, and where it is as the driver sits. */
/** The seat backs: how far they lean, how far forward they stand, and where the golfer's back meets them. */
export const LEAN = 0.2; const BACK = -0.142;
export const WHEEL_TURN = 1.2, WHEEL = { r: 0.165, lean: 0.62, ahead: 0.47, up: 0.8 };
const paintMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.9 });
const softMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, envMapIntensity: 0.6 });
const metalMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.8, envMapIntensity: 1.1 });
const glassMat = new THREE.MeshStandardMaterial({ color: 0xcfe4ea, transparent: true, opacity: 0.3, roughness: 0.05, envMapIntensity: 1.3, side: THREE.DoubleSide, depthWrite: false });
/** What each cart colour is painted. Roof and seats are always cream. */
export const CART_PAINT: Record<CartColour, string> = { white: '#f1ede1', green: '#1d4a35', navy: '#20355e' };
const RUBBER: RGB = [0.02, 0.02, 0.022], STEEL: RGB = [0.6, 0.61, 0.63], CREAM: RGB = [0.79, 0.69, 0.49], SEAT: RGB = [0.63, 0.51, 0.33], BLACK: RGB = [0.022, 0.023, 0.026];
type P3 = [number, number, number];
const soft3 = (w: number, h: number, d: number, r: number, n = 2) => new RoundedBoxGeometry(w, h, d, n, Math.min(r, w / 2, h / 2, d / 2) * 0.999);
const pipe = (pts: P3[], r: number, bend = 0, n = 20) => { const v = pts.map((p) => new THREE.Vector3(...p)); return new THREE.TubeGeometry(bend ? new THREE.CatmullRomCurve3(v, false, 'catmullrom', bend) : new THREE.LineCurve3(v[0], v[1]), bend ? n : 1, r, 8); };

/** Moulded bodywork: soft-cornered cross-sections joined from nose to tail. [z, half width, bottom, top, half width at the top] */
type Rib = [number, number, number, number, number?];
function shell(ribs: Rib[], corner = 4.5, sides = 40): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], fine: Rib[] = [], at = (i: number, k: number) => { const r = ribs[Math.min(ribs.length - 1, Math.max(0, i))]; return r[k] ?? r[1]; };
  for (let i = 0; i < ribs.length - 1; i++) for (let j = 0; j < 3; j++) { const t = j / 3; fine.push([0, 1, 2, 3, 4].map((k) => { const a = at(i - 1, k), b = at(i, k), c = at(i + 1, k), d = at(i + 2, k); return k === 0 ? b + (c - b) * t : 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); }) as Rib); }
  fine.push([0, 1, 2, 3, 4].map((k) => at(ribs.length - 1, k)) as Rib);
  const ring = ([z, w, lo, hi, top]: Rib) => { for (let j = 0; j < sides; j++) { const a = (j / sides) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), x = Math.sign(c) * Math.abs(c) ** (2 / corner), y = Math.sign(s) * Math.abs(s) ** (2 / corner), u = (y + 1) / 2; pos.push(x * (w + ((top ?? w) - w) * u), lo + (hi - lo) * u, z); } };
  fine.forEach(ring); const n = fine.length;
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) { const a = i * sides + j, b = i * sides + ((j + 1) % sides), c = a + sides, d = b + sides; idx.push(a, b, c, b, d, c); }
  for (const [i, flip] of [[0, false], [n - 1, true]] as const) { const m = pos.length / 3; ring(fine[i]); const c = pos.length / 3; pos.push(0, (fine[i][2] + fine[i][3]) / 2, fine[i][0]); for (let j = 0; j < sides; j++) { const a = m + j, b = m + ((j + 1) % sides); if (flip) idx.push(c, a, b); else idx.push(c, b, a); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Flare over a wheel, seen from the side: fullest at the top and slimmer where it runs into the sill and the bumper. */
function arch(width: number, inner = 0.258): THREE.BufferGeometry {
  const s = new THREE.Shape(); s.moveTo(inner, -0.03); s.absarc(0, 0, inner, 0, Math.PI, false); s.lineTo(-inner, -0.03); s.lineTo(-0.314, -0.03); s.bezierCurveTo(-0.322, 0.14, -0.225, 0.316, 0, 0.316); s.bezierCurveTo(0.225, 0.316, 0.322, 0.14, 0.314, -0.03); s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: width - 0.044, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.018, bevelOffset: -0.004, bevelSegments: 3, curveSegments: 14 }).translate(0, 0, -(width - 0.044) / 2).rotateY(Math.PI / 2);
}
/** The bonnet and front wings: an upright nose, a clean shoulder line and a flat, sloping top up to the windscreen. */
const COWL: Station[] = [
  [-1.322, [[0.3, 0.478], [0.318, 0.53], [0.306, 0.6], [0.268, 0.638], [0.14, 0.652], [0, 0.656]]],
  [-1.296, [[0.424, 0.472], [0.444, 0.538], [0.43, 0.63], [0.384, 0.672], [0.2, 0.692], [0, 0.698]]],
  [-1.2, [[0.526, 0.464], [0.544, 0.55], [0.524, 0.68], [0.462, 0.73], [0.25, 0.754], [0, 0.762]]],
  [-1.05, [[0.56, 0.462], [0.574, 0.58], [0.548, 0.745], [0.48, 0.802], [0.262, 0.826], [0, 0.834]]],
  [-0.88, [[0.567, 0.462], [0.58, 0.62], [0.551, 0.815], [0.484, 0.87], [0.268, 0.892], [0, 0.899]]],
  [-0.74, [[0.566, 0.47], [0.577, 0.64], [0.548, 0.862], [0.486, 0.918], [0.27, 0.939], [0, 0.945]]],
  [-0.69, [[0.556, 0.49], [0.564, 0.65], [0.538, 0.86], [0.478, 0.913], [0.266, 0.933], [0, 0.939]]],
];
/** Black cladding round the front, level with the flares it runs into. */
const CHIN: Station[] = [
  [-1.352, [[0.3, 0.335], [0.325, 0.352], [0.33, 0.43], [0.31, 0.462], [0.15, 0.474], [0, 0.474]]],
  [-1.334, [[0.418, 0.292], [0.452, 0.33], [0.458, 0.435], [0.436, 0.474], [0.2, 0.482], [0, 0.482]]],
  [-1.24, [[0.528, 0.262], [0.562, 0.31], [0.566, 0.438], [0.544, 0.478], [0.26, 0.486], [0, 0.486]]],
  [-1.12, [[0.566, 0.254], [0.602, 0.3], [0.606, 0.43], [0.586, 0.474], [0.28, 0.484], [0, 0.484]]],
  [-1.07, [[0.56, 0.262], [0.592, 0.305], [0.594, 0.42], [0.576, 0.466], [0.28, 0.478], [0, 0.478]]],
];
const TAIL: Station[] = [
  [1.1, [[0.545, 0.32], [0.582, 0.35], [0.586, 0.45], [0.564, 0.478], [0.28, 0.482], [0, 0.482]]],
  [1.18, [[0.535, 0.31], [0.574, 0.345], [0.578, 0.452], [0.556, 0.48], [0.28, 0.484], [0, 0.484]]],
  [1.246, [[0.49, 0.32], [0.522, 0.352], [0.526, 0.446], [0.506, 0.472], [0.26, 0.478], [0, 0.478]]],
  [1.262, [[0.44, 0.345], [0.468, 0.366], [0.472, 0.432], [0.454, 0.456], [0.22, 0.464], [0, 0.464]]],
];
/** The roof: a deep rolled edge that turns down all the way round, and a gentle crown to shed the rain. */
const roof = (z: number, w: number, drop = 0, k = 1): Station => [z, [[0, 1.872 - drop], [w - 0.075, 1.872 - drop], [w - 0.052, 1.838 - drop], [w - 0.012, 1.836 - drop], [w, 1.872 - drop], [w - 0.018, 1.915 - drop], [w - 0.09, 1.915 + 0.026 * k - drop], [w * 0.5, 1.915 + 0.052 * k - drop], [0, 1.915 + 0.06 * k - drop]]];
const ROOF: Station[] = [roof(-0.886, 0.5, 0.004, -0.2), roof(-0.876, 0.57, 0.004, 0.3), roof(-0.82, 0.616, 0.003, 0.75), roof(-0.55, 0.636), roof(0.1, 0.64), roof(0.7, 0.636), roof(0.972, 0.616, 0.002, 0.75), roof(1.024, 0.572, 0.003, 0.3), roof(1.034, 0.5, 0.003, -0.2)];
/** One place's backrest: square at the bottom, rounded over at the shoulder. */
const BACKREST = (grow = 0): [number, number][] => [[-0.238, -0.225], [0.238, -0.225], [0.256, -0.04], [0.248, 0.13], [0.2, 0.228], [0, 0.236], [-0.2, 0.228], [-0.248, 0.13], [-0.256, -0.04]].map(([x, y]) => [x + Math.sign(x) * grow, y + Math.sign(y) * grow]);
/** Round-cornered loop of piping, flat in x and y. */
const piping = (w: number, h: number, r: number, thick: number) => { const p = new THREE.CurvePath<THREE.Vector3>(), q = (a: P3, m: P3, b: P3) => p.add(new THREE.QuadraticBezierCurve3(new THREE.Vector3(...a), new THREE.Vector3(...m), new THREE.Vector3(...b))), l = (a: P3, b: P3) => p.add(new THREE.LineCurve3(new THREE.Vector3(...a), new THREE.Vector3(...b))), X = w / 2, Y = h / 2; l([-X + r, -Y, 0], [X - r, -Y, 0]); q([X - r, -Y, 0], [X, -Y, 0], [X, -Y + r, 0]); l([X, -Y + r, 0], [X, Y - r, 0]); q([X, Y - r, 0], [X, Y, 0], [X - r, Y, 0]); l([X - r, Y, 0], [-X + r, Y, 0]); q([-X + r, Y, 0], [-X, Y, 0], [-X, Y - r, 0]); l([-X, Y - r, 0], [-X, -Y + r, 0]); q([-X, -Y + r, 0], [-X, -Y, 0], [-X + r, -Y, 0]); return new THREE.TubeGeometry(p as unknown as THREE.Curve<THREE.Vector3>, 28, thick, 4, true); };

let parts: { soft: THREE.BufferGeometry;  wheel: THREE.BufferGeometry; helm: THREE.BufferGeometry } | null = null;
const bodies = new Map<string, THREE.BufferGeometry>();
function fixed() {
  if (parts) return parts;
  const s = new Sculpt();
  // Black lower half, one line from nose to tail: bumper, flares, sills and rear bumper.
  const CLAD: RGB = [0.026, 0.027, 0.03], DEEP: RGB = [0.008, 0.008, 0.009], TRIM: RGB = [0.34, 0.345, 0.355];
  s.add(panel(CHIN, { crease: 0.6 }), CLAD).add(panel(TAIL, { crease: 0.6, along: 2 }), CLAD);
  // The intake, its two bars, and the seam between the nose and the bumper.
  s.add(pad([[-0.27, -0.03], [0.27, -0.03], [0.292, 0.012], [0.27, 0.036], [-0.27, 0.036], [-0.292, 0.012]], 0.012, 0.003, 1), DEEP, [0, 0.392, -1.353]); for (const y of [0.383, 0.405]) s.add(soft3(0.5, 0.006, 0.01, 0.002, 1), [0.09, 0.09, 0.095], [0, y, -1.359]);
  for (const [z0, z1] of [[-1.1, -0.6], [0.5, 1.12]]) { const tall = z0 < 0 ? 0.31 : 0.25; s.add(soft3(0.82, tall, z1 - z0, 0.02, 1), DEEP, [0, 0.26 + tall / 2, (z0 + z1) / 2]); }
  for (const x of [-0.532, 0.532]) { const o = Math.sign(x); for (const z of [-0.83, 0.83]) s.add(new THREE.RingGeometry(0.19, 0.262, 20, 1, 0.3, Math.PI - 0.6).rotateY((o * Math.PI) / 2), DEEP, [o * 0.585, 0.252, z]); s.add(arch(0.196), CLAD, [x, 0.252, -0.83]).add(arch(0.196), CLAD, [x, 0.252, 0.83]); s.add(soft3(0.15, 0.115, 1.08, 0.04, 3), CLAD, [x - o * 0.004, 0.278, 0]).add(soft3(0.05, 0.008, 0.74, 0.003, 1), TRIM, [x + o * 0.026, 0.3365, 0.02]); }
  // Rubber mat with raised ribs, the toe board, and two pedals.
  s.add(soft3(1.02, 0.035, 0.9, 0.012, 1), [0.045, 0.046, 0.05], [0, 0.325, -0.22]).add(soft3(1.0, 0.34, 0.05, 0.02, 1), [0.04, 0.041, 0.045], [0, 0.47, -0.62], [-0.35, 0, 0]);
  for (let i = -6; i <= 6; i++) s.add(soft3(0.022, 0.012, 0.5, 0.005, 1), CLAD, [i * 0.074, 0.345, -0.2]);
  for (const [x, w] of [[-0.4, 0.075], [-0.2, 0.05]]) { s.add(soft3(0.022, 0.022, 0.055, 0.006, 1), CLAD, [x, 0.462, -0.587]); s.add(soft3(w, 0.105, 0.016, 0.006, 2), CLAD, [x, 0.462, -0.553], [-0.42, 0, 0]); for (const k of [-1, 0, 1]) s.add(soft3(w * 0.78, 0.007, 0.006, 0.002, 1), TRIM, [x, 0.462 + k * 0.026, -0.544 - k * 0.012], [-0.42, 0, 0]); }
  // Dash: padded top, a pale band across it, an open shelf, two deep cup wells, a key and a small charge display.
  s.add(shell([[-0.72, 0.5, 0.6, 0.945], [-0.62, 0.52, 0.62, 0.962], [-0.52, 0.5, 0.76, 0.91]], 6, 28), CLAD); for (const x of [-0.44, 0.44]) s.add(new THREE.TorusGeometry(0.043, 0.0055, 6, 22), TRIM, [x, 0.9635, -0.648], [Math.PI / 2 - 0.09, 0, 0]).add(new THREE.CylinderGeometry(0.041, 0.041, 0.004, 22), DEEP, [x, 0.9625, -0.648], [0.09, 0, 0]);
  s.add(soft3(0.96, 0.016, 0.012, 0.005, 2), TRIM, [0, 0.79, -0.521]).add(pad([[-0.2, -0.032], [0.2, -0.032], [0.212, 0.014], [0.2, 0.034], [-0.2, 0.034], [-0.212, 0.014]], 0.01, 0.003, 1), DEEP, [0.22, 0.846, -0.517]);
  s.add(soft3(0.1, 0.05, 0.016, 0.006, 2), DEEP, [-0.425, 0.86, -0.516]); for (let i = 0; i < 5; i++) s.add(new THREE.BoxGeometry(0.011, 0.02, 0.003), i < 4 ? [0.12, 0.62, 0.3] : [0.05, 0.12, 0.08], [-0.459 + i * 0.017, 0.86, -0.5075]); s.add(new THREE.CylinderGeometry(0.014, 0.016, 0.014, 14), TRIM, [-0.11, 0.848, -0.515], [Math.PI / 2, 0, 0]).add(soft3(0.006, 0.026, 0.02, 0.002, 1), DEEP, [-0.11, 0.848, -0.5]);
  // Behind the backrests, a moulded shell the same shape.
  for (const x of [-0.262, 0.262]) s.add(pad(BACKREST(0.004), 0.034, 0.012, 2), CLAD, [x, 1.004, 0.648 + BACK], [LEAN, 0, 0]);
  // Two steel straps to each, bolted to the deck behind the cushion.
  for (const x of [-0.392, -0.132, 0.132, 0.392]) s.add(soft3(0.055, 0.3, 0.016, 0.006, 2), CLAD, [x, 0.77, 0.501]);
  for (const x of [-0.555, 0.555]) {
    // Hip rail with a soft rest on top.
    s.add(pipe([[x * 0.92, 0.6, 0.07], [x * 0.985, 0.7, 0.036], [x, 0.83, 0.022], [x, 0.905, 0.08], [x, 0.913, 0.27], [x * 0.985, 0.888, 0.41], [x * 0.9, 0.872, 0.482]], 0.0165, 0.5, 26), CLAD).add(soft3(0.052, 0.034, 0.255, 0.016, 3), [0.05, 0.051, 0.055], [x, 0.922, 0.185], [-0.03, 0, 0]);
    s.add(strut([[x * 0.965, 0.892, -0.769], [x * 0.965, 1.1, -0.692], [x * 0.95, 1.87, -0.5]], 0.0155, 0.027), CLAD).add(strut([[x * 0.955, 0.62, 0.76], [x * 0.95, 1.87, 0.735]], 0.0155, 0.026), CLAD);
    // Feet where the posts meet the body, the hinges the windscreen folds on, and a grab handle under the roof.
    s.add(soft3(0.05, 0.034, 0.1, 0.012, 2), CLAD, [x * 0.962, 0.9, -0.768], [0.35, 0, 0]).add(soft3(0.05, 0.03, 0.09, 0.012, 2), CLAD, [x * 0.955, 0.752, 0.757]).add(soft3(0.05, 0.042, 0.05, 0.01, 2), CLAD, [x * 0.945, 1.43, -0.613]).add(pipe([[x * 0.93, 1.85, 0.0], [x * 0.95, 1.79, 0.03], [x * 0.95, 1.79, 0.2], [x * 0.93, 1.85, 0.23]], 0.0095, 0.35, 12), CLAD);
  }
  s.add(soft3(1.05, 0.02, 0.016, 0.007, 2), CLAD, [0, 1.43, -0.613], [0.276, 0, 0]).add(soft3(1.05, 0.024, 0.018, 0.008, 2), CLAD, [0, 0.955, -0.748], [0.276, 0, 0]).add(soft3(1.12, 0.02, 1.6, 0.01, 1), [0.05, 0.051, 0.054], [0, 1.862, 0.08]).add(pipe([[-0.53, 1.2, 0.75], [0.53, 1.2, 0.75]], 0.0135), CLAD);
  // The well the bags stand in, sunk between the rear wheels: a ribbed floor, four walls and a rim of black trim round the opening.
  const WELL: RGB = [0.03, 0.031, 0.034]; s.add(soft3(0.83, 0.03, 0.46, 0.01), WELL, [0, 0.4, 0.93]); for (let i = -4; i <= 4; i++) s.add(soft3(0.03, 0.012, 0.36, 0.005, 1), BLACK, [i * 0.09, 0.417, 0.93]);
  for (const x of [-0.41, 0.41]) s.add(soft3(0.018, 0.33, 0.45, 0.006), WELL, [x, 0.565, 0.93]).add(pipe([[x, 0.742, 0.73], [x, 0.752, 0.9], [x, 0.735, 1.1], [x, 0.61, 1.145]], 0.011, 0.4, 24), BLACK); s.add(soft3(0.83, 0.34, 0.018, 0.006), WELL, [0, 0.57, 0.725]).add(soft3(0.83, 0.2, 0.016, 0.006), WELL, [0, 0.5, 1.134]).add(pipe([[-0.41, 0.61, 1.143], [0.41, 0.61, 1.143]], 0.011), BLACK);
  // A padded rest on the bar behind the seats, where the bag is belted on.
  s.add(soft3(0.24, 0.055, 0.035, 0.014), BLACK, [0.16, 1.045, 0.765]).add(soft3(1.06, 0.022, 0.022, 0.008), BLACK, [0, 1.045, 0.75]);
  // Tail lamps in dark bezels that wrap the corners.
  for (const o of [-1, 1]) s.add(soft3(0.15, 0.066, 0.034, 0.014, 3), DEEP, [o * 0.452, 0.634, 1.2], [0, o * 0.3, 0]);
  // Tyres on bright eight-spoke wheels.
  const tyre = new Sculpt().add(new THREE.LatheGeometry([[0.15, -0.08], [0.158, -0.092], [0.185, -0.096], [0.214, -0.091], [0.23, -0.072], [0.234, -0.035], [0.234, 0.035], [0.23, 0.072], [0.214, 0.091], [0.185, 0.096], [0.158, 0.092], [0.15, 0.08]].map(([x, y]) => new THREE.Vector2(x, y)), 28).rotateZ(Math.PI / 2), RUBBER);
  for (let i = 0; i < 26; i++) for (const o of [-1, 1]) { const a = ((i + (o > 0 ? 0.5 : 0)) / 26) * Math.PI * 2; tyre.add(new THREE.BoxGeometry(0.052, 0.006, 0.026), [0.034, 0.034, 0.037], [o * 0.031, Math.cos(a) * 0.2325, Math.sin(a) * 0.2325], [a, 0, 0]); }
  tyre.add(new THREE.CylinderGeometry(0.162, 0.162, 0.1, 28), [0.012, 0.012, 0.013], [0, 0, 0], [0, 0, Math.PI / 2]);
  const helm = new Sculpt().add(new THREE.TorusGeometry(0.165, 0.0155, 10, 36), BLACK).add(pad([[-0.05, -0.05], [0.05, -0.05], [0.066, 0.03], [0.04, 0.05], [-0.04, 0.05], [-0.066, 0.03]], 0.04, 0.012, 3), [0.03, 0.031, 0.034], [0, 0, -0.006]).add(new THREE.TorusGeometry(0.021, 0.0025, 6, 20), [0.6, 0.45, 0.17], [0, 0.002, 0.0145]);
  for (const [a, w] of [[1.42, 0.034], [-1.42, 0.034], [0, 0.044]]) helm.add(soft3(w, 0.13, 0.014, 0.006, 2), BLACK, [Math.sin(a) * 0.1, -Math.cos(a) * 0.1, -0.006], [0, 0, a]).add(soft3(w * 0.4, 0.075, 0.004, 0.0015, 1), [0.34, 0.345, 0.355], [Math.sin(a) * 0.1, -Math.cos(a) * 0.1, 0.002], [0, 0, a]);
  return (parts = { soft: s.geometry(), wheel: tyre.geometry(), helm: helm.geometry() });
}
const seats = new Map<string, THREE.BufferGeometry>(), rims = new Map<string, THREE.BufferGeometry>(), covers = new Map<string, THREE.BufferGeometry>(), prints = new Map<string, THREE.MeshStandardMaterial>();
/** Two deep cushions and a two-lobed back, in cream or in the cover bought for them. */
function seatOf(colour: string | null): THREE.BufferGeometry {
  const key = colour ?? '', had = seats.get(key); if (had) return had; const c = colour ? rgb(colour) : SEAT, s = new Sculpt();
  for (const x of [-0.262, 0.262]) {
    // Cushion with raised sides and a rolled front, a padded middle, and piping round it in a darker thread.
    s.add(soft3(0.515, 0.135, 0.53, 0.055, 3), c, [x, 0.69, 0.215], [0.06, 0, 0]).add(soft3(0.4, 0.03, 0.4, 0.014, 2), shade(c, 1.09), [x, 0.766, 0.21], [0.06, 0, 0]).add(piping(0.412, 0.412, 0.03, 0.0042), shade(c, 0.62), [x, 0.7705, 0.21], [Math.PI / 2 + 0.06, 0, 0]);
    for (const o of [-1, 1]) s.add(new THREE.CapsuleGeometry(0.026, 0.38, 4, 10), c, [x + o * 0.228, 0.761, 0.21], [Math.PI / 2 + 0.06, 0, 0]);
    s.add(pad(BACKREST(), 0.118, 0.05, 3), c, [x, 1.01, 0.578 + BACK], [LEAN, 0, 0]).add(soft3(0.38, 0.3, 0.03, 0.014, 2), shade(c, 1.09), [x, 1.015, 0.512 + BACK], [LEAN, 0, 0]).add(piping(0.392, 0.312, 0.03, 0.0042), shade(c, 0.62), [x, 1.0145, 0.508 + BACK], [LEAN, 0, 0]);
  }
  const g = s.geometry(); seats.set(key, g); return g;
}
/** The four panels a pattern is printed on, a hair above the cushions. */
let panels: THREE.BufferGeometry | null = null;
function printed(style: string, colour: string): THREE.Mesh | null {
  if (style === 'plain') return null; const key = style + colour; let m = prints.get(key);
  if (!m) {
    const c = document.createElement('canvas'); c.width = c.height = 256 * FINE; const g = c.getContext('2d')!, dark = parseInt(colour.slice(1, 3), 16) + parseInt(colour.slice(3, 5), 16) + parseInt(colour.slice(5, 7), 16) < 330, ink = dark ? '#eeeae0' : '#1c1d20'; g.scale(FINE, FINE); g.fillStyle = colour; g.fillRect(0, 0, 256, 256);
    if (style === 'tuck') { for (let i = 0; i < 8; i++) { const f = g.createLinearGradient(i * 32, 0, i * 32 + 32, 0); f.addColorStop(0, 'rgba(0,0,0,.5)'); f.addColorStop(0.14, 'rgba(0,0,0,.12)'); f.addColorStop(0.45, 'rgba(255,255,255,.17)'); f.addColorStop(0.86, 'rgba(0,0,0,.12)'); f.addColorStop(1, 'rgba(0,0,0,.5)'); g.fillStyle = f; g.fillRect(i * 32, 0, 32, 256); } }
    else if (style === 'duo') { g.fillStyle = ink; g.beginPath(); g.moveTo(58, 0); g.quadraticCurveTo(40, 128, 58, 256); g.lineTo(198, 256); g.quadraticCurveTo(216, 128, 198, 0); g.fill(); g.strokeStyle = colour; g.globalAlpha = 0.5; g.lineWidth = 2; for (let y = 16; y < 256; y += 22) { g.beginPath(); g.moveTo(54, y); g.quadraticCurveTo(128, y + 9, 202, y); g.stroke(); } g.globalAlpha = 1; g.strokeStyle = '#d0563a'; g.lineWidth = 3; g.setLineDash([9, 5]); for (const q of [-1, 1]) { g.beginPath(); g.moveTo(128 + q * 77, 0); g.quadraticCurveTo(128 + q * 95, 128, 128 + q * 77, 256); g.stroke(); } g.setLineDash([]); }
    else if (FILL[style]) { const [p, q] = inksOf(colour); FILL[style](g, 256, 256, { base: colour, a: p, b: q }, ({ check: 64, tartan: 96, waves: 88, zebra: 74 } as Record<string, number>)[style] ?? 90); }
    else if (style === 'stripe') { g.fillStyle = ink; g.fillRect(92, 0, 30, 256); g.fillRect(134, 0, 30, 256); }
    else if (style === 'quilt') { for (let i = -5; i < 6; i++) for (let j = -5; j < 6; j++) { const x = 128 + (i - j) * 26, y = 128 + (i + j) * 26, r = g.createRadialGradient(x, y - 6, 2, x, y, 26); r.addColorStop(0, 'rgba(255,255,255,.2)'); r.addColorStop(1, 'rgba(0,0,0,.3)'); g.fillStyle = r; g.beginPath(); g.moveTo(x, y - 26); g.lineTo(x + 26, y); g.lineTo(x, y + 26); g.lineTo(x - 26, y); g.fill(); } }
    else { g.strokeStyle = ink; g.globalAlpha = 0.75; g.lineCap = 'round'; for (const [x, y, a, k] of [[70, 200, -0.3, 1], [186, 226, 0.35, 1.1], [120, 104, 0.1, 0.9], [226, 96, 0.7, 0.8], [18, 80, -0.8, 0.8]]) { g.save(); g.translate(x, y); g.rotate(a); g.scale(k, k); g.lineWidth = 4; g.beginPath(); g.moveTo(0, 20); g.lineTo(0, -80); g.stroke(); g.lineWidth = 7; for (let i = 0; i < 7; i++) for (const q of [-1, 1]) { const l = 40 - Math.abs(i - 2.5) * 6; g.beginPath(); g.moveTo(0, -i * 13); g.quadraticCurveTo(q * l * 0.6, -i * 13 - 12, q * l, -i * 13 + 4); g.stroke(); } g.restore(); } }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, envMapIntensity: 0.6 }); prints.set(key, m);
  }
  panels ??= mergeGeometries([-0.262, 0.262].flatMap((x) => { const at = (g: THREE.BufferGeometry, p: P3, r: P3) => g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(1, 1, 1))); return [at(new THREE.PlaneGeometry(0.372, 0.372).rotateX(-Math.PI / 2).translate(0, 0.0158, 0), [x, 0.766, 0.21], [0.06, 0, 0]), at(new THREE.PlaneGeometry(0.352, 0.272).rotateY(Math.PI).translate(0, 0, -0.0158), [x, 1.015, 0.512 + BACK], [LEAN, 0, 0])]; }));
  return new THREE.Mesh(panels, m);
}
/** Both faces of a wheel. */
function rimOf(style: string, colour: string | null): THREE.BufferGeometry {
  const key = style + colour, had = rims.get(key); if (had) return had; const c = colour ? rgb(colour) : STEEL, s = new Sculpt(), spoke = (x: number, a: number, w: number, l: number, twist = 0, from = 0.03) => { const r = from + l / 2; s.add(new RoundedBoxGeometry(0.014, l, w, 1, 0.004), c, [x, Math.cos(a) * r, Math.sin(a) * r], [a + twist, 0, 0]); };
  for (const x of [-0.072, 0.072]) {
    const out = Math.sign(x); if (rimFace(s, style, c, x)) { s.add(new THREE.TorusGeometry(0.129, 0.0098, 8, 40), c, [x, 0, 0], [0, Math.PI / 2, 0]); continue; } s.add(new THREE.TorusGeometry(0.129, style === 'dish' ? 0.013 : 0.0095, 6, 28), c, [x, 0, 0], [0, Math.PI / 2, 0]).add(new THREE.CylinderGeometry(style === 'mesh' ? 0.028 : 0.034, 0.04, 0.024, 18), c, [x, 0, 0], [0, 0, Math.PI / 2]);
    if (style === 'five') for (let i = 0; i < 5; i++) spoke(x * 0.95, (i / 5) * Math.PI * 2, 0.04, 0.1);
    else if (style === 'mesh') for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; spoke(x * 0.95, a, 0.0075, 0.104, 0.42, 0.024); spoke(x * 0.9, a, 0.0075, 0.104, -0.42, 0.024); }
    else if (style === 'dish') { s.add(new THREE.ConeGeometry(0.124, 0.05, 30, 1, true).rotateZ((out * Math.PI) / 2), shade(c, 0.72), [x * 0.62, 0, 0]); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; s.add(new THREE.CylinderGeometry(0.0065, 0.0065, 0.014, 8), c, [x * 0.95, Math.cos(a) * 0.052, Math.sin(a) * 0.052], [0, 0, Math.PI / 2]); } s.add(new THREE.CylinderGeometry(0.066, 0.07, 0.012, 26), c, [x * 0.86, 0, 0], [0, 0, Math.PI / 2]); }
    else if (style === 'turbine') for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; s.add(new RoundedBoxGeometry(0.02, 0.098, 0.017, 1, 0.004), c, [x * 0.93, Math.cos(a) * 0.08, Math.sin(a) * 0.08], [a + 0.34, 0.5 * out, 0]); }
    else for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; s.add(soft3(0.014, 0.1, 0.021, 0.006, 1), STEEL, [x * 0.94, Math.cos(a) * 0.078, Math.sin(a) * 0.078], [a, 0, 0]); }
  }
  const g = s.geometry().scale(1.08, 1.165, 1.165); rims.set(key, g); return g;
}
/** Rolled hems, posts and a valance in canvas; the clear sheets are drawn apart. The sides stay clear of elbows. */
function coverOf(colour: string): THREE.BufferGeometry {
  const had = covers.get(colour); if (had) return had; const c = rgb(colour), s = new Sculpt();
  for (const x of [-0.603, 0.603]) {
    s.add(soft3(0.014, 0.1, 1.42, 0.006, 2), c, [x, 1.815, 0.05]).add(soft3(0.014, 0.075, 1.29, 0.006, 2), c, [x, 0.69, 0.115]).add(soft3(0.014, 1.12, 0.05, 0.006, 2), c, [x, 1.25, 0.735]).add(soft3(0.014, 1.14, 0.034, 0.006, 2), shade(c, 0.85), [x, 1.25, 0.03]);
    s.add(pipe([[x, 0.66, -0.52], [x, 1.1, -0.655], [x, 1.8, -0.62]], 0.012, 0.5), c);
  }
  s.add(soft3(1.2, 0.09, 0.014, 0.006, 2), c, [0, 1.815, 0.775]).add(soft3(1.2, 0.1, 0.014, 0.006, 2), c, [0, 1.17, 0.775]); for (const x of [-0.57, 0.57]) s.add(soft3(0.06, 0.66, 0.014, 0.006, 2), c, [x, 1.5, 0.775]); s.add(soft3(1.2, 0.07, 0.014, 0.006, 2), c, [0, 1.815, -0.6]);
  const g = s.geometry(); covers.set(colour, g); return g;
}
const vinylMat = new THREE.MeshStandardMaterial({ color: 0xdfeaec, transparent: true, opacity: 0.13, roughness: 0.12, envMapIntensity: 1.1, side: THREE.DoubleSide, depthWrite: false });
let vinyl: THREE.BufferGeometry | null = null;
const sheets = () => (vinyl ??= (() => { const side = new THREE.Shape([[-0.5, 0.7], [-0.63, 1.1], [-0.6, 1.8], [0.74, 1.8], [0.74, 0.7]].map(([z, y]) => new THREE.Vector2(z, y))), f = (x: number) => new THREE.ShapeGeometry(side).rotateY(-Math.PI / 2).translate(x, 0, 0); return mergeGeometries([f(-0.603), f(0.603), new THREE.PlaneGeometry(1.12, 0.6).translate(0, 1.5, 0.775)])!; })());
/** The painted bodywork, and the roof unless one of another colour goes on. */
function bodyOf(color: string, bare = false): THREE.BufferGeometry {
  const had = bodies.get(color + bare); if (had) return had; const k = new THREE.Color(color), c: RGB = [k.r * 0.9, k.g * 0.9, k.b * 0.9], s = new Sculpt();
  const DARK: RGB = [0.01, 0.01, 0.011];
  s.add(panel(COWL, { crease: 0.42 }), c);
  // Swept headlamps let into the corners of the nose, and the two seams of the bonnet.
  for (const o of [-1, 1]) {
    const lamp: [number, number][] = [[-0.098, -0.03], [-0.02, -0.036], [0.084, -0.04], [0.1, -0.01], [0.092, 0.042], [0.0, 0.03], [-0.082, 0.014], [-0.108, -0.01]], flip = (l: [number, number][], k = 1) => l.map(([x, y]) => [x * o * k, y * k] as [number, number]);
    s.add(pad(flip(lamp), 0.03, 0.006, 2), DARK, [o * 0.449, 0.594, -1.274], [-0.12, -o * 0.72, 0]).add(pad(flip(lamp, 0.86), 0.03, 0.008, 2), [0.62, 0.67, 0.72], [o * 0.4515, 0.5945, -1.2775], [-0.12, -o * 0.72, 0]);
    s.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.23, 0.6915, -1.296], [0.285, 0.7515, -1.2], [0.312, 0.8225, -1.05], [0.33, 0.8885, -0.88], [0.34, 0.9345, -0.745]].map(([x, y, z]) => new THREE.Vector3(x * o, y, z))), 20, 0.0032, 4), shade(c, 0.58));
  }
  s.add(shell([[-0.065, 0.54, 0.345, 0.625, 0.525], [-0.05, 0.56, 0.335, 0.64, 0.54], [0.3, 0.566, 0.335, 0.648, 0.545], [0.46, 0.567, 0.345, 0.66, 0.545], [0.56, 0.568, 0.4, 0.7, 0.54], [0.66, 0.568, 0.45, 0.742, 0.53], [0.71, 0.566, 0.46, 0.744, 0.525], [0.725, 0.55, 0.47, 0.73, 0.51]], 7.5, 36), c);
  // Behind the seats the body is open: a flank over each rear wheel, and a low panel across the back, with the bag well between them.
  for (const x of [-0.485, 0.485]) s.add(shell([[0.69, 0.07, 0.46, 0.73], [0.71, 0.0815, 0.45, 0.745], [0.9, 0.0815, 0.45, 0.75], [1.1, 0.0805, 0.46, 0.735], [1.185, 0.077, 0.47, 0.705], [1.21, 0.066, 0.485, 0.675]], 6, 20).translate(x, 0, 0), c);
  s.add(shell([[1.13, 0.5, 0.41, 0.6], [1.142, 0.525, 0.4, 0.612], [1.19, 0.535, 0.41, 0.606], [1.215, 0.52, 0.425, 0.585]], 7, 28), c);
  if (!bare) s.add(panel(ROOF, { crease: 0.7, around: 2, along: 2 }), CREAM);
  // Flanks: cooling louvres and the charging flap. Red lamps at the back.
  for (const o of [-1, 1]) {
    for (let i = 0; i < 4; i++) s.add(soft3(0.014, 0.011, 0.15, 0.004, 1), DARK, [o * 0.559, 0.46 + i * 0.024, 0.13]);
    s.add(soft3(0.128, 0.044, 0.034, 0.01, 2), [0.6, 0.012, 0.014], [o * 0.4545, 0.634, 1.2065], [0, o * 0.3, 0]);
  }
  s.add(soft3(0.008, 0.075, 0.095, 0.004, 2), shade(c, 0.9), [-0.5605, 0.5, 0.34]).add(soft3(0.004, 0.083, 0.103, 0.002, 1), shade(c, 0.4), [-0.5605, 0.5, 0.34]);
  const g = s.geometry(); bodies.set(color + bare, g); return g;
}
/**
 * Designs over the paint. One small picture holds the cart from above and from the side; every panel is dyed from whichever it
 * faces, and lamps and roof point at a white corner. It is still one mesh and one material, so it costs nothing to draw.
 */
const SHEET = { size: 512, k: 186, z0: -1.36, x0: -0.6, side: 232, white: 500 }, wraps = new Map<string, THREE.BufferGeometry>(), liveries = new Map<string, THREE.Material>();
let topShape: THREE.BufferGeometry | null = null; const topOf = () => (topShape ??= overTop(new Sculpt().add(panel(ROOF, { crease: 0.7, around: 2, along: 2 }), CREAM).geometry()));
function wrapped(colour: string, bare: boolean): THREE.BufferGeometry {
  const had = wraps.get(colour + bare); if (had) return had; const g = bodyOf(colour, bare).clone(), p = g.attributes.position, c = g.attributes.color, k = new THREE.Color(colour), uv = new Float32Array(p.count * 2), a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), { size, z0, x0, side, white } = SHEET;
  for (let i = 0; i < p.count; i += 3) {
    const own = Math.abs(c.getX(i) - k.r * 0.9) + Math.abs(c.getY(i) - k.g * 0.9) + Math.abs(c.getZ(i) - k.b * 0.9) < 1e-4; a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); d.fromBufferAttribute(p, i + 2).sub(a); const n = b.cross(d).normalize(), flank = Math.abs(n.x) > 0.62;
    for (let j = i; j < i + 3; j++) {
      if (own) c.setXYZ(j, 0.9, 0.9, 0.9); const along = (p.getZ(j) - z0) * SHEET.k, over = flank ? side + (1 - p.getY(j)) * SHEET.k : (p.getX(j) - x0) * SHEET.k;
      uv[j * 2] = (own ? along : white) / size; uv[j * 2 + 1] = 1 - (own ? over : white) / size;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); wraps.set(colour + bare, g); return g;
}
/** The colours a design is drawn in, to go with the paint under it. */
function inksOf(colour: string): [string, string] {
  const k = new THREE.Color(colour), hsl = { h: 0, s: 0, l: 0 }; k.getHSL(hsl); const dark = hsl.l < 0.42; return [dark ? '#f3ecd9' : '#1c2a33', dark ? (hsl.h > 0.05 && hsl.h < 0.17 ? '#c8452f' : '#e8b04a') : '#fbf6ea'];
}
function livery(style: string, colour: string): THREE.Material {
  const key = style + colour, had = liveries.get(key); if (had) return had; const { size, k, z0, side } = SHEET, cv = document.createElement('canvas'); cv.width = cv.height = size * FINE; const g = cv.getContext('2d')!, [a, b] = inksOf(colour), r = rng(7), mid = 0.6 * k, W = size, top = side - 4, low = 160, Z = (z: number) => (z - z0) * k;
  g.scale(FINE, FINE); g.fillStyle = colour; g.fillRect(0, 0, W, W); const both = (f: (h: number) => void) => { g.save(); g.beginPath(); g.rect(0, 0, W, top); g.clip(); f(top); g.restore(); g.save(); g.translate(0, side); g.beginPath(); g.rect(0, 0, W, low); g.clip(); f(low); g.restore(); };
  // Heights on the flanks, in pixels below the top of the side view: the waistline of the body is about 40, the sill about 100.
  if (style === 'stripes') { g.fillStyle = a; for (const s of [-1, 1]) g.fillRect(0, mid + s * 17 - 11, W, 22); g.fillStyle = b; for (const s of [-1, 1]) g.fillRect(0, mid + s * 34 - 2, W, 4); g.fillStyle = a; g.fillRect(0, side + 56, W, 15); g.fillStyle = b; g.fillRect(0, side + 76, W, 4); }
  else if (style === 'pinline') { g.strokeStyle = b; g.lineWidth = 3; for (const s of [-1, 1]) for (const q of [44, 51]) { g.beginPath(); g.moveTo(0, mid + s * q * 0.7); g.bezierCurveTo(W * 0.2, mid + s * q, W * 0.4, mid + s * (q + 10), W, mid + s * (q + 10)); g.stroke(); } for (const q of [46, 53]) { g.beginPath(); g.moveTo(0, side + q + 8); g.bezierCurveTo(W * 0.3, side + q, W * 0.6, side + q + 10, W, side + q); g.stroke(); } }
  else if (style === 'chequer') { const s = 13; g.fillStyle = a; for (let i = 0; i * s < W; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) { g.fillRect(i * s, mid - 2 * s + j * s, s, s); if (j < 3) g.fillRect(i * s, side + 52 + j * s, s, s); } g.fillStyle = b; for (const y of [mid - 2 * s - 6, mid + 2 * s + 2, side + 44, side + 95]) g.fillRect(0, y, W, 4); }
  else if (style === 'flames') { const lick = (y: number, h: number, c: string, n: number, long: number) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, y - h); for (let i = 0; i < n; i++) { const t = y - h + (i / n) * 2 * h, u = t + (2 * h) / n, tip = Z(-1.3) + long * (0.7 + 0.5 * r()); g.bezierCurveTo(tip * 0.45, t - 3, tip * 0.6, t + (u - t) * 0.1, tip, t + (u - t) * (0.2 + r() * 0.3)); g.bezierCurveTo(tip * 0.7, u - 2, tip * 0.4, u - (u - t) * 0.2, long * 0.24, u); } g.lineTo(0, y + h); g.fill(); }; lick(mid, 88, '#e2542b', 5, 190); lick(mid, 70, '#f0a53a', 5, 130); lick(mid, 46, '#f8dc7c', 4, 74); lick(side + 66, 46, '#e2542b', 4, 330); lick(side + 66, 34, '#f0a53a', 4, 230); lick(side + 66, 20, '#f8dc7c', 3, 130); }
  else if (style === 'waves') both((h) => { for (let y = 8, n = 0; y < h + 20; y += 23, n++) { g.strokeStyle = n % 3 === 1 ? b : a; g.lineWidth = n % 3 === 1 ? 4 : 8; g.beginPath(); for (let x = 0; x <= W; x += 6) g.lineTo(x, y + Math.sin(x / 21 + (n % 2) * 1.2) * 7); g.stroke(); } });
  else if (style === 'camo') { const c = new THREE.Color(colour), tone = (f: number) => `#${c.clone().multiplyScalar(f).getHexString()}`, blob = (h: number, fill: string, n: number) => { g.fillStyle = fill; for (let i = 0; i < n; i++) { const x = r() * W, y = r() * h, s = 16 + r() * 20; g.beginPath(); for (let j = 0; j <= 9; j++) { const w = (j / 9) * 6.283, q = s * (0.6 + 0.4 * Math.sin(j * 2.4 + i * 1.7)); g.lineTo(x + Math.cos(w) * q * 1.7, y + Math.sin(w) * q * 0.8); } g.fill(); } }; both((h) => { blob(h, tone(0.5), 22); blob(h, tone(1.75), 18); blob(h, tone(0.25), 9); }); }
  else if (style === 'argyle') both((h) => { const w = 46, q = 58; for (let j = -1; j * q < h + q; j++) for (let i = -1; i * w < W + w; i++) { const x = i * w * 2 + (j % 2 ? w : 0), y = (j * q) / 1; g.fillStyle = j % 2 ? b : a; g.globalAlpha = 0.85; g.beginPath(); g.moveTo(x, y - q / 2); g.lineTo(x + w / 2, y); g.lineTo(x, y + q / 2); g.lineTo(x - w / 2, y); g.fill(); } g.globalAlpha = 0.8; g.strokeStyle = a; g.lineWidth = 1.6; for (let i = -12; i < 24; i += 2) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(i * w, 0); g.lineTo(i * w + (s * h * w) / q, h); g.stroke(); } });
  else if (style === 'split') { g.fillStyle = a; g.beginPath(); g.moveTo(0, side + 84); g.bezierCurveTo(W * 0.24, side + 66, W * 0.34, side + 92, W * 0.52, side + 84); g.bezierCurveTo(W * 0.7, side + 76, W * 0.82, side + 58, W, side + 52); g.lineTo(W, side + low); g.lineTo(0, side + low); g.fill(); g.strokeStyle = b; g.lineWidth = 4; g.beginPath(); g.moveTo(0, side + 80); g.bezierCurveTo(W * 0.24, side + 62, W * 0.34, side + 88, W * 0.52, side + 80); g.bezierCurveTo(W * 0.7, side + 72, W * 0.82, side + 54, W, side + 48); g.stroke(); g.fillStyle = a; g.beginPath(); g.moveTo(0, mid - 74); g.quadraticCurveTo(W * 0.13, mid - 46, W * 0.24, mid - 58); g.lineTo(W * 0.24, mid + 58); g.quadraticCurveTo(W * 0.13, mid + 46, 0, mid + 74); g.fill(); g.lineWidth = 4; for (const q of [-1, 1]) { g.beginPath(); g.moveTo(0, mid + q * 78); g.quadraticCurveTo(W * 0.13, mid + q * 50, W * 0.24, mid + q * 62); g.stroke(); } }
  else if (style === 'retro') { const c = ['#f3d48a', '#eba24a', '#d9632f', '#8e2f2b']; c.forEach((q, i) => { g.strokeStyle = q; g.lineWidth = 12.5; g.lineCap = 'butt'; g.beginPath(); g.moveTo(-10, side + 48 + i * 12); g.lineTo(W * 0.42 - i * 9, side + 48 + i * 12); g.bezierCurveTo(W * 0.58 - i * 9, side + 48 + i * 12, W * 0.6 - i * 5, side - 20 + i * 12, W * 0.78, side - 20 + i * 12); g.stroke(); for (const v of [-1, 1]) { g.beginPath(); g.moveTo(-10, mid + v * (16 + i * 12.2)); g.lineTo(W, mid + v * (16 + i * 12.2)); g.stroke(); } }); }
  else if (FILL[style]) both((h) => FILL[style](g, W, h, { base: colour, a, b }, ({ tartan: 78, floral: 74, bolts: 84, zebra: 62, carbon: 56, confetti: 96 } as Record<string, number>)[style] ?? 64));
  else both((h) => { const across = 78, down = 62; for (let row = 0; row * down < h + down; row++) for (let col = -1; col * across < W + across; col++) { g.save(); g.translate(col * across + (row % 2) * across * 0.5 + r() * 8, row * down + r() * 8 - 4); g.rotate(-0.9 + r() * 0.7 + (col % 2 ? 2.6 : 0)); g.strokeStyle = g.fillStyle = (row + col) % 3 ? a : b; g.lineWidth = 2.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(-36, 5); g.quadraticCurveTo(0, -9, 38, 3); g.stroke(); // a rib, and leaflets that shorten to the tip
    for (let q = 0; q < 9; q++) for (const s of [-1, 1]) { const t = q / 9, x = -30 + t * 66, y = -8 * (1 - (t * 2 - 1) ** 2) + 3, long = 21 * (1 - t * 0.62) * (q ? 1 : 0.7); g.save(); g.translate(x, y); g.rotate(s * (1.05 - t * 0.35)); g.beginPath(); g.ellipse(long * 0.5, 0, long * 0.56, 2.7, 0, 0, 6.3); g.fill(); g.restore(); } g.restore(); } });
  g.fillStyle = '#fff'; g.fillRect(484, 484, 28, 28); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const mat = paintMat.clone(); mat.map = t; liveries.set(key, mat); return mat;
}
/** The plate on the nose. The game's own name in the manner of the real thing: no real maker's badge is copied. */
/** What the plate on the front reads: the name of the place, whichever nine is being played. */
export const cartTitle = (v: Venue): string => (v.id === 'range' ? 'DRIVING RANGE' : SITES[v.site ?? 0].name.toUpperCase());
const plates = new Map<string, THREE.MeshStandardMaterial>(); let plateShape: THREE.PlaneGeometry | null = null;
function lettered(text: string): THREE.MeshStandardMaterial {
  const had = plates.get(text); if (had) return had; const c = document.createElement('canvas'); c.width = 512; c.height = 168; const g = c.getContext('2d')!;
  g.fillStyle = '#c9a154'; g.beginPath(); g.roundRect(0, 0, 512, 168, 44); g.fill(); g.fillStyle = '#0c0d0f'; g.beginPath(); g.roundRect(9, 9, 494, 150, 37); g.fill();
  // As large as fits between the rounded ends.
  g.fillStyle = '#dcb462'; g.textAlign = 'center'; g.textBaseline = 'middle'; const font = (px: number) => { g.font = `700 ${px}px "Barlow Condensed", "Arial Narrow", sans-serif`; }; font(96); font(Math.floor(96 * Math.min(1, 432 / g.measureText(text).width))); g.fillText(text, 256, 90);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.35, envMapIntensity: 0.7 }); plates.set(text, m); return m;
}
function nameplate(text: string): THREE.Mesh {
  if (!plateShape) { const p = plateShape = new THREE.PlaneGeometry(0.31, 0.102, 10, 1), v = p.attributes.position; for (let i = 0; i < v.count; i++) v.setZ(i, -((v.getX(i) / 0.155) ** 2) * 0.006); p.computeVertexNormals(); }
  return new THREE.Mesh(plateShape, lettered(text));
}

/** A two-seat golf cart. Local -Z is forward, the origin is on the ground between the axles. */
export class CartModel extends THREE.Group {
  private notes: THREE.Sprite[] = []; private radio: CartRadio | null = null; tv: CartTv | null = null;
  private wheels: THREE.Group[] = []; private helm = new THREE.Group(); private roll = 0; private tilt = new THREE.Quaternion(); private fresh = true; private body: THREE.Mesh; private shake = 0;
  /** Where it is drawn, easing toward where the server says for other people's. */
  readonly at: CartPose;
  private badge: THREE.Mesh; private title = 'PALMERA';
  /** Change the lettering on the front. */
  label(text: string): void { if (text === this.title) return; this.title = text; const v = this.fader.value; this.fader.set(1); this.badge.material = lettered(text); this.fader.set(v); }
  private bag: BagModel; private guest = new THREE.Group(); private theirs: BagModel; private guestLook = ''; private popped = { mine: 1, guest: 0 }; private seats: THREE.Mesh; private extra: THREE.Mesh[] = []; private look = '';
  constructor(color: CartColour, pose: CartPose, private shadows: boolean, kit?: Kit, stuff?: Stuff) {
    super(); const p = fixed(); this.at = { ...pose };
    this.body = new THREE.Mesh(bodyOf(CART_PAINT[color]), paintMat); const soft = new THREE.Mesh(p.soft, softMat), glass = new THREE.Mesh(new THREE.PlaneGeometry(1.03, 0.5), glassMat); glass.position.set(0, 1.192, -0.68); glass.rotation.x = 0.276; glass.renderOrder = 3;
    const badge = this.badge = nameplate('PALMERA'); badge.position.set(0, 0.568, -1.3305); badge.rotation.set(0, Math.PI, 0, 'YXZ');
    this.add(this.body, soft, glass, badge);
    for (const [x, z] of [[-0.53, -0.83], [0.53, -0.83], [-0.53, 0.83], [0.53, 0.83]]) { const w = new THREE.Group(), spin = new THREE.Group(); spin.add(new THREE.Mesh(p.wheel, softMat), new THREE.Mesh(rimOf('', null), metalMat), new THREE.Mesh(p.wheel, softMat)); spin.children[2].visible = false; w.add(spin); w.position.set(x, 0.234, z); this.wheels.push(w); this.add(w); }
    this.helm.add(new THREE.Mesh(p.helm, softMat)); this.helm.position.set(-0.28, 0.24 + WHEEL.up, 0.2 - WHEEL.ahead); this.helm.rotation.set(-WHEEL.lean, 0, 0); this.add(this.helm, new THREE.Mesh(COLUMN, softMat));
    this.seats = new THREE.Mesh(seatOf(null), softMat); this.bag = new BagModel(shadows, false, true); this.bag.position.set(-0.185, 0.418, 0.944); this.bag.rotation.x = -0.045; this.add(this.seats, this.bag);
    // Each bag stands behind its owner: the driver's on the driver's side, and that of whoever rides along on theirs, with a rest of its own.
    this.theirs = new BagModel(shadows, false, true); this.theirs.rotation.x = -0.045; this.guest.position.set(0.185, 0.418, 0.944); this.guest.visible = false; this.guest.add(this.theirs, new THREE.Mesh(STRAP, softMat)); this.add(this.guest);
    this.traverse((o) => { if (o instanceof THREE.Mesh && o !== glass && o !== badge) { o.castShadow = shadows; o.receiveShadow = true; } }); this.recolor(color, kit, stuff);
  }
  private told: CartPose | null = null; private since = 0; readonly fader = new Fader(this);
  /** Its paint, and everything its owner has fitted. */
  recolor(color: CartColour, kit: Kit = {}, stuff: Stuff = {}): void {
    const key = JSON.stringify([color, kit, stuff]); if (key === this.look) return; this.look = key; const v = this.fader.value; this.fader.set(1);
    const paint = partsOf(stuff.paint), under = paint?.colour ?? CART_PAINT[color], design = paint && paint.style !== 'paint' ? livery(paint.style, under) : null, top = partsOf(stuff.roof); this.body.geometry = design ? wrapped(under, !!top) : bodyOf(under, !!top); this.body.material = design ?? paintMat; this.bag.pack(stuff, kit); const seat = partsOf(stuff.seat), rim = partsOf(stuff.rim), cam = partsOf(stuff.camera), cover = partsOf(stuff.cover), tyre = partsOf(stuff.tyre), glow = partsOf(stuff.glow);
    this.seats.geometry = seatOf(seat?.colour ?? null); for (const w of this.wheels) { const [, face, ring] = w.children[0].children as THREE.Mesh[]; face.geometry = rimOf(rim?.style ?? '', rim?.colour ?? null); ring.visible = !!tyre; if (tyre) ring.geometry = tyreOf(tyre.style, tyre.colour); }
    const helm = partsOf(stuff.helm); (this.helm.children[0] as THREE.Mesh).geometry = helm ? helmOf(helm.style, helm.colour) : fixed().helm;
    for (const o of this.extra) this.remove(o); this.extra = []; const add = (o: THREE.Mesh | null, cast = true) => { if (!o) return; o.castShadow = cast && this.shadows; o.receiveShadow = true; this.extra.push(o); this.add(o); };
    if (seat) add(printed(seat.style, seat.colour), false); if (cam) for (const m of filmCamera(cam.style, cam.colour)) add(m);
    if (top) { const [a, b] = inksOf(top.colour); add(new THREE.Mesh(topOf(), roofMat(top.style, top.colour, { base: top.colour, a, b }, paintMat))); } if (glow) for (const m of underglow(glow.colour)) { add(m, false); m.receiveShadow = false; }
    const set = partsOf(stuff.radio); if (this.radio) { this.remove(this.radio); this.radio.dispose(); this.radio = null; } if (set) { this.radio = new CartRadio(set.style, set.colour, this.shadows); this.add(this.radio); }
    const tv = partsOf(stuff.tv); if (this.tv) { this.remove(this.tv); this.tv.dispose(); this.tv = null; } if (tv) { this.tv = new CartTv(tv.colour, this.shadows); this.add(this.tv); }
    if (cover) { add(new THREE.Mesh(coverOf(cover.colour), softMat)); const s = new THREE.Mesh(sheets(), vinylMat); s.renderOrder = 4; add(s, false); } this.fader.set(v);
  }
  /** The bags on the back: the owner's unless it is away on somebody else's cart, and that of whoever rides along. They pop up and drop away. */
  carry(mine: boolean, rider: { kit?: Kit; stuff?: Stuff } | null, dt: number): void {
    if (rider) { const key = JSON.stringify([rider.stuff, rider.kit]); if (key !== this.guestLook) { this.guestLook = key; const v = this.fader.value; this.fader.set(1); this.theirs.pack(rider.stuff, rider.kit); this.fader.set(v); } }
    const pop = (o: THREE.Object3D, was: number, on: boolean): number => { const k = Math.max(0, Math.min(1, was + (on ? dt / 0.45 : -dt / 0.22))); if (k !== was) { o.visible = k > 0; o.scale.setScalar(Math.max(0.01, 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2)); } return k; };
    this.popped.mine = pop(this.bag, this.popped.mine, mine); this.popped.guest = pop(this.guest, this.popped.guest, !!rider);
  }
  /** Moves toward `to`: at once for your own, smoothly for somebody else's. */
  follow(to: CartPose, dt: number, own: boolean): void {
    const a = this.at, far = Math.hypot(to.x - a.x, to.z - a.z), was = { x: a.x, z: a.z };
    if (own || far > 12) { if (far > 12) this.fresh = true; Object.assign(a, to); }
    else {
      // Word comes ten times a second: between times it rolls on the way it was going.
      if (this.told !== to) { this.told = to; this.since = 0; } this.since = Math.min(0.25, this.since + dt); const on = to.v * this.since; to = { ...to, x: to.x + Math.sin(to.yaw) * on, z: to.z - Math.cos(to.yaw) * on };
      const k = 1 - Math.exp(-dt * 9), d = Math.atan2(Math.sin(to.yaw - a.yaw), Math.cos(to.yaw - a.yaw)); a.x += (to.x - a.x) * k; a.z += (to.z - a.z) * k; a.yaw += d * k; a.steer += (to.steer - a.steer) * k; a.v += (to.v - a.v) * k;
    }
    const s = Math.sin(a.yaw), c = -Math.cos(a.yaw), v = here.venue, h = (f: number, r: number) => cartFloor(v, a.x + s * f - c * r, a.z + c * f + s * r);
    // Sits on its four wheels, whatever the slope.
    const fl = h(0.83, -0.53), fr = h(0.83, 0.53), bl = h(-0.83, -0.53), br = h(-0.83, 0.53), pitch = Math.atan2((fl + fr - bl - br) / 2, 1.66), bank = Math.atan2((fl + bl - fr - br) / 2, 1.06), y = (fl + fr + bl + br) / 4;
    const want = Q.setFromEuler(E.set(pitch, -a.yaw, -bank, 'YXZ')); if (this.fresh) { this.tilt.copy(want); this.fresh = false; } else this.tilt.slerp(want, 1 - Math.exp(-dt * 16));
    this.shake = Math.min(1, Math.abs(a.v) / 6); this.position.set(a.x, y + Math.sin(performance.now() * 0.031) * 0.004 * this.shake, a.z); this.quaternion.copy(this.tilt);
    this.roll -= ((a.x - was.x) * s + (a.z - was.z) * c) / 0.234; const lock = 0.6 / (1 + Math.abs(a.v) * 0.17);
    this.wheels.forEach((w, i) => { if (i < 2) w.rotation.y = -a.steer * lock; w.children[0].rotation.x = this.roll; }); this.helm.children[0].rotation.z = -a.steer * WHEEL_TURN;
  }
  /** What the radio is playing, or null. A few notes drift up past the roof. */
  play(label: string | null, clock: number): void {
    const on = !!label && !!(this.radio || this.tv); this.radio?.play(label, clock); this.tv?.play(label, clock);
    if (on && !this.notes.length) for (let i = 0; i < 3; i++) { const s = new THREE.Sprite(noteMaterial(i)); this.notes.push(s); this.add(s); }
    this.notes.forEach((s, i) => { const u = (clock * 0.32 + i / 3) % 1; s.visible = on; s.position.set(0.62 + Math.sin(clock * 1.3 + i * 2.1) * 0.1, 1.15 + u * 1.25, -0.5 + i * 0.1); s.scale.setScalar(0.17 * Math.sin(Math.min(1, u * 1.15) * Math.PI)); });
  }
  /** Where a seated golfer's origin goes. */
  seat(passenger: boolean, out: THREE.Vector3): THREE.Vector3 { return out.set(passenger ? 0.28 : -0.28, 0.24, 0.2).applyQuaternion(this.quaternion).add(this.position); }
}
/** For the bag of whoever rides along, measured from where it stands. */
const STRAP = new Sculpt().add(soft3(0.24, 0.055, 0.035, 0.014), BLACK, [0, 0.62, -0.2]).geometry();
const noteMats: THREE.SpriteMaterial[] = [];
function noteMaterial(i: number): THREE.SpriteMaterial {
  if (noteMats[i]) return noteMats[i]; const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d')!; g.fillStyle = ['#fbf6ea', '#f5b549', '#ff8063'][i]; g.strokeStyle = 'rgba(9,35,30,.55)'; g.lineWidth = 5;
  const p = new Path2D(); p.ellipse(33, 70, 15, 11, -0.35, 0, 7); p.roundRect(41, 16, 6, 54, 3); if (i % 2) { p.moveTo(47, 16); p.quadraticCurveTo(70, 26, 64, 48); p.quadraticCurveTo(62, 34, 47, 32); } else { p.ellipse(69, 64, 14, 10, -0.35, 0, 7); p.roundRect(76, 14, 6, 50, 3); p.rect(41, 14, 41, 11); } g.stroke(p); g.fill(p);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return (noteMats[i] = new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
}
/** The steering column: a moulded sleeve from the hub straight down into a cowl on the dash. Anything thinner looks as if the wheel is floating. */
const COLUMN = new Sculpt()
  .add(new THREE.LatheGeometry([[0, 0.006], [0.036, 0.006], [0.043, 0.018], [0.045, 0.05], [0.049, 0.13], [0.056, 0.22], [0.066, 0.29], [0.08, 0.33], [0.086, 0.42]].map(([x, y]) => new THREE.Vector2(x, y)), 28).rotateX(-Math.PI / 2 - WHEEL.lean), [0.05, 0.052, 0.058], [-0.28, 0.24 + WHEEL.up, 0.2 - WHEEL.ahead])
  .add(shell([[-0.7, 0.1, 0.72, 0.93, 0.09], [-0.6, 0.118, 0.73, 0.955, 0.1], [-0.53, 0.115, 0.75, 0.945, 0.1], [-0.495, 0.095, 0.78, 0.915, 0.08]], 3.6, 28).translate(-0.28, 0, 0), [0.036, 0.037, 0.042]).geometry();
const Q = new THREE.Quaternion(), E = new THREE.Euler();
