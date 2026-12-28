import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { cartFloor, type CartPose } from '../../shared/cart';
import type { CartColour } from '../../shared/protocol';
import type { Kit } from '../../shared/gear';
import { partsOf, type Stuff } from '../../shared/stuff';
import { BagModel } from './BagModel';
import type { VenueId } from '../../shared/venue';
import { Fader } from './fade';
import { here } from './here';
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
const soft3 = (w: number, h: number, d: number, r: number, n = 3) => new RoundedBoxGeometry(w, h, d, n, Math.min(r, w / 2, h / 2, d / 2) * 0.999);
const pipe = (pts: P3[], r: number, bend = 0, n = 20) => { const v = pts.map((p) => new THREE.Vector3(...p)); return new THREE.TubeGeometry(bend ? new THREE.CatmullRomCurve3(v, false, 'catmullrom', bend) : new THREE.LineCurve3(v[0], v[1]), bend ? n : 1, r, 9); };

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
/** Flared arch over a wheel, seen from the side. */
function arch(width: number, inner = 0.262, outer = 0.325): THREE.BufferGeometry {
  const s = new THREE.Shape(); s.absarc(0, 0, outer, -0.12, Math.PI + 0.12, false); s.absarc(0, 0, inner, Math.PI + 0.12, -0.12, true); s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: width - 0.03, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.014, bevelSegments: 3, curveSegments: 22 }).translate(0, 0, -(width - 0.03) / 2).rotateY(Math.PI / 2);
}

let parts: { soft: THREE.BufferGeometry;  wheel: THREE.BufferGeometry; helm: THREE.BufferGeometry } | null = null;
const bodies = new Map<string, THREE.BufferGeometry>();
function fixed() {
  if (parts) return parts;
  const s = new Sculpt();
  // Black lower half: a bumper that wraps the front, flared arches, sills and a rear bumper.
  s.add(shell([[-1.335, 0.3, 0.33, 0.43], [-1.32, 0.42, 0.29, 0.46], [-1.27, 0.52, 0.26, 0.475], [-1.17, 0.575, 0.25, 0.475], [-1.1, 0.58, 0.27, 0.46]], 3.4), BLACK);
  s.add(shell([[-1.12, 0.4, 0.25, 0.5], [-0.6, 0.4, 0.23, 0.5]], 6), BLACK).add(shell([[0.5, 0.4, 0.24, 0.52], [1.12, 0.4, 0.27, 0.52]], 6), BLACK);
  s.add(shell([[1.13, 0.55, 0.33, 0.47], [1.2, 0.56, 0.32, 0.48], [1.245, 0.5, 0.34, 0.46]], 3.6), BLACK);
  for (const x of [-0.535, 0.535]) { s.add(arch(0.2), BLACK, [x, 0.25, -0.83]).add(arch(0.2), BLACK, [x, 0.25, 0.83]); s.add(soft3(0.12, 0.13, 1.06, 0.045), BLACK, [x, 0.275, 0]); }
  s.add(soft3(1.02, 0.035, 0.9, 0.012), [0.045, 0.046, 0.05], [0, 0.325, -0.22]).add(soft3(1.0, 0.34, 0.05, 0.02), [0.04, 0.041, 0.045], [0, 0.47, -0.62], [-0.35, 0, 0]);
  for (let i = -5; i <= 5; i++) s.add(soft3(0.012, 0.012, 0.5, 0.005, 1), BLACK, [i * 0.085, 0.345, -0.2]);
  // Dash with cup wells.
  s.add(shell([[-0.72, 0.5, 0.6, 0.945], [-0.62, 0.52, 0.62, 0.962], [-0.52, 0.5, 0.76, 0.91]], 4), BLACK); for (const x of [0.02, 0.4]) s.add(new THREE.TorusGeometry(0.042, 0.007, 6, 18), [0.09, 0.09, 0.1], [x, 0.948, -0.61], [Math.PI / 2 - 0.12, 0, 0]);
  s.add(soft3(1.0, 0.34, 0.035, 0.015), BLACK, [0, 1.0, 0.65 + BACK], [LEAN, 0, 0]);
  for (const x of [-0.555, 0.555]) {
    s.add(pipe([[x, 0.66, 0.04], [x, 0.86, 0.0], [x, 0.935, 0.08], [x, 0.94, 0.27], [x, 0.89, 0.43]], 0.021, 0.5, 26), BLACK);
    s.add(pipe([[x * 0.965, 0.86, -0.78], [x * 0.965, 1.1, -0.695], [x * 0.95, 1.86, -0.5]], 0.0175, 0.5), BLACK).add(pipe([[x * 0.955, 0.62, 0.76], [x * 0.95, 1.86, 0.735]], 0.0175), BLACK);
  }
  s.add(pipe([[-0.53, 1.43, -0.613], [0.53, 1.43, -0.613]], 0.012), BLACK).add(pipe([[-0.53, 0.955, -0.748], [0.53, 0.955, -0.748]], 0.013), BLACK).add(soft3(1.08, 0.03, 1.36, 0.014), BLACK, [0, 1.862, 0.1]).add(pipe([[-0.53, 1.2, 0.75], [0.53, 1.2, 0.75]], 0.0135), BLACK);
  // The well the bags stand in, sunk between the rear wheels: a ribbed floor, four walls and a rim of black trim round the opening.
  const WELL: RGB = [0.03, 0.031, 0.034]; s.add(soft3(0.83, 0.03, 0.46, 0.01), WELL, [0, 0.4, 0.93]); for (let i = -4; i <= 4; i++) s.add(soft3(0.03, 0.012, 0.36, 0.005, 1), BLACK, [i * 0.09, 0.417, 0.93]);
  for (const x of [-0.41, 0.41]) s.add(soft3(0.018, 0.33, 0.45, 0.006), WELL, [x, 0.565, 0.93]).add(pipe([[x, 0.742, 0.73], [x, 0.752, 0.9], [x, 0.735, 1.1], [x, 0.61, 1.145]], 0.011, 0.4, 24), BLACK); s.add(soft3(0.83, 0.34, 0.018, 0.006), WELL, [0, 0.57, 0.725]).add(soft3(0.83, 0.2, 0.016, 0.006), WELL, [0, 0.5, 1.138]).add(pipe([[-0.41, 0.61, 1.143], [0.41, 0.61, 1.143]], 0.011), BLACK);
  // A padded rest on the bar behind the seats, and the strap that holds the bag to it.
  s.add(soft3(0.24, 0.055, 0.035, 0.014), BLACK, [0.16, 1.045, 0.765]).add(soft3(1.06, 0.022, 0.022, 0.008), BLACK, [0, 1.045, 0.75]).add(new THREE.TorusGeometry(1, 0.05, 6, 40, Math.PI).scale(0.162, 0.178, 0.3), [0.05, 0.051, 0.056], [0.16, 1.03, 0.905], [Math.PI / 2 + 0.05, 0, 0]);
  for (const x of [-0.465, 0.465]) s.add(soft3(0.1, 0.05, 0.03, 0.012), [0.42, 0.02, 0.02], [x, 0.61, 1.215]);
  // Dark shut lines where the white panels meet the black ones keep the edges crisp.
  s.add(shell([[-1.327, 0.34, 0.452, 0.472], [-1.29, 0.5, 0.44, 0.466], [-1.18, 0.556, 0.436, 0.462], [-1.05, 0.572, 0.438, 0.462]], 4), [0.008, 0.008, 0.009]);
  // Tyres on bright eight-spoke wheels.
  const tyre = new Sculpt().add(new THREE.LatheGeometry([[0.128, -0.078], [0.17, -0.092], [0.212, -0.09], [0.229, -0.07], [0.234, -0.03], [0.234, 0.03], [0.229, 0.07], [0.212, 0.09], [0.17, 0.092], [0.128, 0.078]].map(([x, y]) => new THREE.Vector2(x, y)), 28).rotateZ(Math.PI / 2), RUBBER);
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; tyre.add(new THREE.BoxGeometry(0.13, 0.008, 0.018), [0.032, 0.032, 0.035], [0, Math.cos(a) * 0.233, Math.sin(a) * 0.233], [a, 0, 0]); }
  tyre.add(new THREE.CylinderGeometry(0.13, 0.13, 0.1, 26), [0.012, 0.012, 0.013], [0, 0, 0], [0, 0, Math.PI / 2]);
  const helm = new Sculpt().add(new THREE.TorusGeometry(0.165, 0.0155, 12, 40), BLACK).add(new THREE.CylinderGeometry(0.05, 0.056, 0.035, 20), BLACK, [0, 0, -0.012], [Math.PI / 2, 0, 0]);
  for (const a of [0.62, -0.62, Math.PI - 0.62, Math.PI + 0.62]) helm.add(soft3(0.024, 0.13, 0.014, 0.006, 2), BLACK, [Math.sin(a) * 0.1, -Math.cos(a) * 0.1, -0.006], [0, 0, a]);
  return (parts = { soft: s.geometry(), wheel: tyre.geometry(), helm: helm.geometry() });
}
const seats = new Map<string, THREE.BufferGeometry>(), rims = new Map<string, THREE.BufferGeometry>(), covers = new Map<string, THREE.BufferGeometry>(), prints = new Map<string, THREE.MeshStandardMaterial>();
/** Two deep cushions and a two-lobed back, in cream or in the cover bought for them. */
function seatOf(colour: string | null): THREE.BufferGeometry {
  const key = colour ?? '', had = seats.get(key); if (had) return had; const c = colour ? rgb(colour) : SEAT, s = new Sculpt();
  for (const x of [-0.262, 0.262]) {
    s.add(soft3(0.515, 0.15, 0.53, 0.06, 3), c, [x, 0.695, 0.215], [0.06, 0, 0]).add(soft3(0.4, 0.03, 0.4, 0.014, 3), shade(c, 1.09), [x, 0.766, 0.21], [0.06, 0, 0]);
    s.add(soft3(0.505, 0.43, 0.125, 0.06, 4), c, [x, 1.01, 0.575 + BACK], [LEAN, 0, 0]).add(soft3(0.38, 0.3, 0.03, 0.014, 3), shade(c, 1.09), [x, 1.015, 0.512 + BACK], [LEAN, 0, 0]);
  }
  const g = s.geometry(); seats.set(key, g); return g;
}
/** The four panels a pattern is printed on, a hair above the cushions. */
let panels: THREE.BufferGeometry | null = null;
function printed(style: string, colour: string): THREE.Mesh | null {
  if (style === 'plain') return null; const key = style + colour; let m = prints.get(key);
  if (!m) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!, dark = parseInt(colour.slice(1, 3), 16) + parseInt(colour.slice(3, 5), 16) + parseInt(colour.slice(5, 7), 16) < 330, ink = dark ? '#eeeae0' : '#1c1d20'; g.fillStyle = colour; g.fillRect(0, 0, 256, 256);
    if (style === 'stripe') { g.fillStyle = ink; g.fillRect(92, 0, 30, 256); g.fillRect(134, 0, 30, 256); }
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
    const out = Math.sign(x); s.add(new THREE.TorusGeometry(0.129, style === 'dish' ? 0.013 : 0.0095, 7, 30), c, [x, 0, 0], [0, Math.PI / 2, 0]).add(new THREE.CylinderGeometry(style === 'mesh' ? 0.028 : 0.034, 0.04, 0.024, 18), c, [x, 0, 0], [0, 0, Math.PI / 2]);
    if (style === 'five') for (let i = 0; i < 5; i++) spoke(x * 0.95, (i / 5) * Math.PI * 2, 0.04, 0.1);
    else if (style === 'mesh') for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; spoke(x * 0.95, a, 0.0075, 0.104, 0.42, 0.024); spoke(x * 0.9, a, 0.0075, 0.104, -0.42, 0.024); }
    else if (style === 'dish') { s.add(new THREE.ConeGeometry(0.124, 0.05, 30, 1, true).rotateZ((out * Math.PI) / 2), shade(c, 0.72), [x * 0.62, 0, 0]); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; s.add(new THREE.CylinderGeometry(0.0065, 0.0065, 0.014, 8), c, [x * 0.95, Math.cos(a) * 0.052, Math.sin(a) * 0.052], [0, 0, Math.PI / 2]); } s.add(new THREE.CylinderGeometry(0.066, 0.07, 0.012, 26), c, [x * 0.86, 0, 0], [0, 0, Math.PI / 2]); }
    else if (style === 'turbine') for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; s.add(new RoundedBoxGeometry(0.02, 0.098, 0.017, 1, 0.004), c, [x * 0.93, Math.cos(a) * 0.08, Math.sin(a) * 0.08], [a + 0.34, 0.5 * out, 0]); }
    else for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; s.add(soft3(0.014, 0.1, 0.021, 0.006, 1), STEEL, [x * 0.94, Math.cos(a) * 0.078, Math.sin(a) * 0.078], [a, 0, 0]); }
  }
  const g = s.geometry(); rims.set(key, g); return g;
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
/** A filming camera on a bendy tripod in the middle of the dash, pointed back at whoever sits in the cart: flip-out screen, furry microphone and all. */
function cameraOf(colour: string): THREE.BufferGeometry {
  const c = rgb(colour), s = new Sculpt(), y = 1.175, z = -0.605, GREY: RGB = [0.1, 0.1, 0.105], leg = new THREE.Vector3();
  // Three legs of little balls, bowed out and gripping the dash.
  for (const a of [0.2, 2.3, 4.3]) { for (let i = 0; i < 8; i++) { const t = i / 7, r = 0.012 + 0.046 * Math.sin(t * 1.9); leg.set(Math.sin(a) * r, y - 0.062 - t * 0.152, z + Math.cos(a) * r); s.add(new THREE.SphereGeometry(0.0095, 10, 8), i % 2 ? GREY : BLACK, leg.toArray()); } }
  s.add(new THREE.CylinderGeometry(0.02, 0.016, 0.022, 18), BLACK, [0, y - 0.047, z]);
  s.add(soft3(0.128, 0.076, 0.046, 0.013, 4), c, [0, y, z]).add(soft3(0.05, 0.024, 0.04, 0.009, 3), c, [0, y + 0.043, z]).add(soft3(0.03, 0.07, 0.022, 0.01, 3), BLACK, [-0.052, y - 0.002, z + 0.018]);
  s.add(new THREE.CylinderGeometry(0.031, 0.033, 0.05, 28), BLACK, [0.008, y - 0.002, z + 0.045], [Math.PI / 2, 0, 0]).add(new THREE.TorusGeometry(0.0305, 0.003, 8, 28), [0.32, 0.32, 0.33], [0.008, y - 0.002, z + 0.07]).add(new THREE.SphereGeometry(0.025, 20, 14), [0.02, 0.045, 0.1], [0.008, y - 0.002, z + 0.066], [0, 0, 0], [1, 1, 0.3]);
  // The screen turned round so they can see themselves, and the red light that says it is running.
  s.add(soft3(0.078, 0.056, 0.008, 0.003, 2), BLACK, [0.108, y + 0.002, z + 0.022], [0, -0.16, 0]).add(soft3(0.068, 0.046, 0.003, 0.001, 1), [0.14, 0.32, 0.42], [0.1075, y + 0.002, z + 0.0266], [0, -0.16, 0]).add(new THREE.SphereGeometry(0.0042, 10, 8), [1, 0.04, 0.03], [-0.03, y + 0.029, z + 0.024]);
  return s.add(new THREE.CapsuleGeometry(0.019, 0.05, 6, 16), [0.17, 0.17, 0.18], [0, y + 0.083, z + 0.012], [Math.PI / 2, 0, 0]).add(new THREE.CylinderGeometry(0.005, 0.005, 0.02, 8), BLACK, [0, y + 0.06, z]).geometry();
}
const cameras = new Map<string, THREE.BufferGeometry>();
function bodyOf(color: string): THREE.BufferGeometry {
  const had = bodies.get(color); if (had) return had; const k = new THREE.Color(color), c: RGB = [k.r * 0.9, k.g * 0.9, k.b * 0.9], s = new Sculpt();
  // One soft bulging cowl from bumper to windscreen, and the seat box that runs back over the rear wheels.
  s.add(shell([[-1.315, 0.33, 0.475, 0.6, 0.3], [-1.305, 0.41, 0.46, 0.645, 0.37], [-1.27, 0.485, 0.45, 0.7, 0.425], [-1.18, 0.54, 0.45, 0.765, 0.465], [-1.02, 0.562, 0.455, 0.85, 0.49], [-0.86, 0.567, 0.46, 0.915, 0.5], [-0.75, 0.565, 0.47, 0.95, 0.505], [-0.7, 0.56, 0.48, 0.955, 0.505], [-0.685, 0.545, 0.5, 0.94, 0.49]], 5.2, 48), c);
  s.add(shell([[-0.065, 0.54, 0.345, 0.625, 0.525], [-0.05, 0.56, 0.335, 0.64, 0.54], [0.3, 0.566, 0.335, 0.648, 0.545], [0.46, 0.567, 0.345, 0.66, 0.545], [0.56, 0.568, 0.4, 0.7, 0.54], [0.66, 0.568, 0.45, 0.742, 0.53], [0.71, 0.566, 0.46, 0.744, 0.525], [0.725, 0.55, 0.47, 0.73, 0.51]], 7.5, 44), c);
  // Behind the seats the body is open: a flank over each rear wheel, and a low panel across the back, with the bag well between them.
  for (const x of [-0.485, 0.485]) s.add(shell([[0.69, 0.07, 0.46, 0.73], [0.71, 0.0815, 0.45, 0.745], [0.9, 0.0815, 0.45, 0.75], [1.1, 0.0805, 0.46, 0.735], [1.185, 0.077, 0.47, 0.705], [1.21, 0.066, 0.485, 0.675]], 6, 20).translate(x, 0, 0), c);
  s.add(shell([[1.13, 0.5, 0.41, 0.6], [1.142, 0.525, 0.4, 0.612], [1.19, 0.535, 0.41, 0.606], [1.215, 0.52, 0.425, 0.585]], 7, 28), c);
  s.add(shell([[-0.87, 0.54, 1.868, 1.9], [-0.86, 0.585, 1.858, 1.915], [-0.82, 0.612, 1.852, 1.93], [-0.5, 0.63, 1.85, 1.955], [0.1, 0.634, 1.85, 1.965], [0.65, 0.63, 1.85, 1.953], [0.97, 0.612, 1.852, 1.928], [1.01, 0.585, 1.858, 1.913], [1.02, 0.54, 1.868, 1.9]], 6, 44), CREAM);
  // Raised ribs that stiffen the roof, and the crease down the middle of the cowl.
  for (const x of [-0.36, 0.36]) s.add(shell([[-0.74, 0.03, 1.93, 1.946], [-0.6, 0.045, 1.93, 1.968], [0.1, 0.045, 1.93, 1.978], [0.76, 0.045, 1.93, 1.966], [0.9, 0.03, 1.93, 1.945]], 4, 20).translate(x, 0, 0), CREAM);
  const g = s.geometry(); bodies.set(color, g); return g;
}
/** The plate on the nose. The game's own name in the manner of the real thing: no real maker's badge is copied. */
/** What the plate on the front reads: the name of the place, whichever nine is being played. */
const TITLES: Record<VenueId, string> = { course: 'PALMERA', range: 'DRIVING RANGE' };
export const cartTitle = (venue: VenueId): string => TITLES[venue];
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
  private cones: THREE.Mesh[] = []; private notes: THREE.Sprite[] = []; private lamp = new THREE.MeshStandardMaterial({ color: 0x1a2a22, emissive: 0x62e08c, emissiveIntensity: 0 });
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
    const badge = this.badge = nameplate('PALMERA'); badge.position.set(0, 0.6, -1.323); badge.rotation.set(-0.2, Math.PI, 0, 'YXZ');
    this.add(this.body, soft, glass, badge);
    for (const [x, z] of [[-0.53, -0.83], [0.53, -0.83], [-0.53, 0.83], [0.53, 0.83]]) { const w = new THREE.Group(), spin = new THREE.Group(); spin.add(new THREE.Mesh(p.wheel, softMat), new THREE.Mesh(rimOf('', null), metalMat)); w.add(spin); w.position.set(x, 0.234, z); this.wheels.push(w); this.add(w); }
    this.helm.add(new THREE.Mesh(p.helm, softMat)); this.helm.position.set(-0.28, 0.24 + WHEEL.up, 0.2 - WHEEL.ahead); this.helm.rotation.set(-WHEEL.lean, 0, 0); this.add(this.helm, new THREE.Mesh(COLUMN, softMat));
    // The speaker stands on the dash in front of the passenger, facing the seats.
    const box = new THREE.Group(); box.position.set(0.25, 1.035, -0.585); box.rotation.x = -0.12; this.add(box); box.add(new THREE.Mesh(BOX, softMat), new THREE.Mesh(LAMP, this.lamp));
    for (const x of [-0.085, 0.085]) { const k = new THREE.Mesh(CONE, softMat); k.position.set(x, 0, 0.056); this.cones.push(k); box.add(k); }
    this.seats = new THREE.Mesh(seatOf(null), softMat); this.bag = new BagModel(shadows); this.bag.position.set(0.16, 0.425, 0.965); this.bag.rotation.x = -0.09; this.add(this.seats, this.bag);
    // Whoever rides along has a place for theirs beside it, with a rest and a strap of its own.
    this.theirs = new BagModel(shadows); this.theirs.rotation.x = -0.09; this.guest.position.set(-0.205, 0.425, 0.965); this.guest.visible = false; this.guest.add(this.theirs, new THREE.Mesh(STRAP, softMat)); this.add(this.guest);
    this.traverse((o) => { if (o instanceof THREE.Mesh && o !== glass && o !== badge) { o.castShadow = shadows; o.receiveShadow = true; } }); this.recolor(color, kit, stuff);
  }
  private told: CartPose | null = null; private since = 0; readonly fader = new Fader(this);
  /** Its paint, and everything its owner has fitted. */
  recolor(color: CartColour, kit: Kit = {}, stuff: Stuff = {}): void {
    const key = JSON.stringify([color, kit, stuff]); if (key === this.look) return; this.look = key; const v = this.fader.value; this.fader.set(1);
    this.body.geometry = bodyOf(partsOf(stuff.paint)?.colour ?? CART_PAINT[color]); this.bag.pack(stuff.bag, kit); const seat = partsOf(stuff.seat), rim = partsOf(stuff.rim), cam = partsOf(stuff.camera), cover = partsOf(stuff.cover);
    this.seats.geometry = seatOf(seat?.colour ?? null); for (const w of this.wheels) (w.children[0].children[1] as THREE.Mesh).geometry = rimOf(rim?.style ?? '', rim?.colour ?? null);
    for (const o of this.extra) this.remove(o); this.extra = []; const add = (o: THREE.Mesh | null, cast = true) => { if (!o) return; o.castShadow = cast && this.shadows; o.receiveShadow = true; this.extra.push(o); this.add(o); };
    if (seat) add(printed(seat.style, seat.colour), false); if (cam) { let g = cameras.get(cam.colour); if (!g) cameras.set(cam.colour, (g = cameraOf(cam.colour))); add(new THREE.Mesh(g, softMat)); }
    if (cover) { add(new THREE.Mesh(coverOf(cover.colour), softMat)); const s = new THREE.Mesh(sheets(), vinylMat); s.renderOrder = 4; add(s, false); } this.fader.set(v);
  }
  /** The bags on the back: the owner's unless it is away on somebody else's cart, and that of whoever rides along. They pop up and drop away. */
  carry(mine: boolean, rider: { kit?: Kit; stuff?: Stuff } | null, dt: number): void {
    if (rider) { const key = JSON.stringify([rider.stuff?.bag, rider.kit]); if (key !== this.guestLook) { this.guestLook = key; const v = this.fader.value; this.fader.set(1); this.theirs.pack(rider.stuff?.bag, rider.kit); this.fader.set(v); } }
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
  /** The speaker is on: its cones beat, its lamp glows and a few notes drift up past the roof. */
  play(on: boolean, clock: number): void {
    const beat = on ? Math.max(0, Math.sin(clock * 12.6)) ** 6 : 0; this.lamp.emissiveIntensity = on ? 0.8 + beat : 0; for (const c of this.cones) c.scale.set(1 + beat * 0.07, 1 + beat * 0.07, 1 + beat * 0.6);
    if (on && !this.notes.length) for (let i = 0; i < 3; i++) { const s = new THREE.Sprite(noteMaterial(i)); this.notes.push(s); this.add(s); }
    this.notes.forEach((s, i) => { const u = (clock * 0.32 + i / 3) % 1; s.visible = on; s.position.set(0.62 + Math.sin(clock * 1.3 + i * 2.1) * 0.1, 1.15 + u * 1.25, -0.5 + i * 0.1); s.scale.setScalar(0.17 * Math.sin(Math.min(1, u * 1.15) * Math.PI)); });
  }
  /** Where a seated golfer's origin goes. */
  seat(passenger: boolean, out: THREE.Vector3): THREE.Vector3 { return out.set(passenger ? 0.28 : -0.28, 0.24, 0.2).applyQuaternion(this.quaternion).add(this.position); }
}
/** For the bag of whoever rides along, measured from where it stands. */
const STRAP = new Sculpt().add(soft3(0.24, 0.055, 0.035, 0.014), BLACK, [0, 0.62, -0.2]).add(new THREE.TorusGeometry(1, 0.05, 6, 40, Math.PI).scale(0.162, 0.178, 0.3), [0.05, 0.051, 0.056], [0, 0.605, -0.06], [Math.PI / 2 + 0.05, 0, 0]).geometry();
const BOX = new Sculpt().add(soft3(0.36, 0.15, 0.1, 0.045, 5), [0.03, 0.034, 0.04]).add(pipe([[-0.12, 0.07, 0], [-0.1, 0.108, 0], [0.1, 0.108, 0], [0.12, 0.07, 0]], 0.008, 0.5), [0.5, 0.4, 0.2])
  .add(new THREE.TorusGeometry(0.058, 0.006, 8, 28), [0.5, 0.4, 0.2], [-0.085, 0, 0.051]).add(new THREE.TorusGeometry(0.058, 0.006, 8, 28), [0.5, 0.4, 0.2], [0.085, 0, 0.051]).geometry();
const CONE = new Sculpt().add(new THREE.CylinderGeometry(0.05, 0.03, 0.012, 24).rotateX(Math.PI / 2), [0.075, 0.08, 0.088]).add(new THREE.SphereGeometry(0.018, 14, 10), [0.2, 0.2, 0.21], [0, 0, 0.004]).geometry();
const LAMP = new THREE.SphereGeometry(0.006, 10, 8).translate(0, -0.05, 0.05);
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
