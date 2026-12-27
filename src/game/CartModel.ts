import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { cartFloor, type CartPose } from '../../shared/cart';
import type { CartColour } from '../../shared/protocol';
import type { VenueId } from '../../shared/venue';
import { Fader } from './fade';
import { here } from './here';
import { Sculpt, shade, type RGB } from './body';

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

let parts: { soft: THREE.BufferGeometry; metal: THREE.BufferGeometry; wheel: THREE.BufferGeometry; wheelMetal: THREE.BufferGeometry; helm: THREE.BufferGeometry } | null = null;
const bodies = new Map<string, THREE.BufferGeometry>();
function fixed() {
  if (parts) return parts;
  const s = new Sculpt(), metal = new Sculpt();
  // Black lower half: a bumper that wraps the front, flared arches, sills and a rear bumper.
  s.add(shell([[-1.335, 0.3, 0.33, 0.43], [-1.32, 0.42, 0.29, 0.46], [-1.27, 0.52, 0.26, 0.475], [-1.17, 0.575, 0.25, 0.475], [-1.1, 0.58, 0.27, 0.46]], 3.4), BLACK);
  s.add(shell([[-1.12, 0.4, 0.25, 0.5], [-0.6, 0.4, 0.23, 0.5]], 6), BLACK).add(shell([[0.5, 0.4, 0.24, 0.52], [1.12, 0.4, 0.27, 0.52]], 6), BLACK);
  s.add(shell([[1.13, 0.55, 0.33, 0.47], [1.2, 0.56, 0.32, 0.48], [1.245, 0.5, 0.34, 0.46]], 3.6), BLACK);
  for (const x of [-0.535, 0.535]) { s.add(arch(0.2), BLACK, [x, 0.25, -0.83]).add(arch(0.2), BLACK, [x, 0.25, 0.83]); s.add(soft3(0.12, 0.13, 1.06, 0.045), BLACK, [x, 0.275, 0]); }
  s.add(soft3(1.02, 0.035, 0.9, 0.012), [0.045, 0.046, 0.05], [0, 0.325, -0.22]).add(soft3(1.0, 0.34, 0.05, 0.02), [0.04, 0.041, 0.045], [0, 0.47, -0.62], [-0.35, 0, 0]);
  for (let i = -5; i <= 5; i++) s.add(soft3(0.012, 0.012, 0.5, 0.005, 1), BLACK, [i * 0.085, 0.345, -0.2]);
  // Dash with cup wells.
  s.add(shell([[-0.72, 0.5, 0.6, 0.945], [-0.62, 0.52, 0.62, 0.962], [-0.52, 0.5, 0.76, 0.91]], 4), BLACK); for (const x of [0.02, 0.4]) s.add(new THREE.TorusGeometry(0.042, 0.007, 6, 18), [0.09, 0.09, 0.1], [x, 0.948, -0.61], [Math.PI / 2 - 0.12, 0, 0]);
  // Two deep cushions and a two-lobed back.
  for (const x of [-0.262, 0.262]) {
    s.add(soft3(0.515, 0.15, 0.53, 0.06, 3), SEAT, [x, 0.695, 0.215], [0.06, 0, 0]).add(soft3(0.4, 0.03, 0.4, 0.014, 3), shade(SEAT, 1.09), [x, 0.766, 0.21], [0.06, 0, 0]);
    s.add(soft3(0.505, 0.43, 0.125, 0.06, 4), SEAT, [x, 1.01, 0.575 + BACK], [LEAN, 0, 0]).add(soft3(0.38, 0.3, 0.03, 0.014, 3), shade(SEAT, 1.09), [x, 1.015, 0.512 + BACK], [LEAN, 0, 0]);
  }
  s.add(soft3(1.0, 0.34, 0.035, 0.015), BLACK, [0, 1.0, 0.65 + BACK], [LEAN, 0, 0]);
  for (const x of [-0.555, 0.555]) {
    s.add(pipe([[x, 0.66, 0.04], [x, 0.86, 0.0], [x, 0.935, 0.08], [x, 0.94, 0.27], [x, 0.89, 0.43]], 0.021, 0.5, 26), BLACK);
    s.add(pipe([[x * 0.965, 0.86, -0.78], [x * 0.965, 1.1, -0.695], [x * 0.95, 1.86, -0.5]], 0.0175, 0.5), BLACK).add(pipe([[x * 0.955, 0.62, 0.76], [x * 0.95, 1.86, 0.735]], 0.0175), BLACK);
  }
  s.add(pipe([[-0.53, 1.43, -0.613], [0.53, 1.43, -0.613]], 0.012), BLACK).add(pipe([[-0.53, 0.955, -0.748], [0.53, 0.955, -0.748]], 0.013), BLACK).add(soft3(1.08, 0.03, 1.36, 0.014), BLACK, [0, 1.862, 0.1]).add(pipe([[-0.53, 1.2, 0.75], [0.53, 1.2, 0.75]], 0.0135), BLACK);
  // One tall black bag on the back, irons showing.
  const bx = 0.16, tilt: P3 = [0.13, 0, 0], bag: RGB = [0.028, 0.029, 0.033];
  s.add(soft3(0.86, 0.04, 0.4, 0.015), BLACK, [0, 0.752, 0.97]);
  s.add(new THREE.CylinderGeometry(0.148, 0.132, 0.72, 26), bag, [bx, 1.12, 1.0], tilt).add(new THREE.TorusGeometry(0.146, 0.017, 10, 28), BLACK, [bx, 1.475, 1.047], [Math.PI / 2 + 0.13, 0, 0]).add(new THREE.TorusGeometry(0.142, 0.012, 8, 28), [0.06, 0.062, 0.068], [bx, 0.785, 0.955], [Math.PI / 2 + 0.13, 0, 0]);
  s.add(soft3(0.2, 0.34, 0.09, 0.035, 4), [0.045, 0.046, 0.052], [bx, 0.97, 1.125], tilt).add(soft3(0.17, 0.16, 0.07, 0.03, 4), [0.05, 0.052, 0.058], [bx, 1.26, 1.175], tilt).add(pipe([[bx + 0.14, 1.33, 1.03], [bx + 0.2, 1.24, 1.02], [bx + 0.2, 1.05, 0.995], [bx + 0.14, 0.95, 0.98]], 0.013, 0.5), BLACK);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + 0.4, r = 0.035 + (i % 3) * 0.033, x = bx + Math.cos(a) * r, z = 1.055 + Math.sin(a) * r, h = 1.63 + (i % 4) * 0.035; metal.add(pipe([[x, 1.42, z - 0.02], [x, h, z + 0.01]], 0.0055), STEEL);
    if (i < 2) s.add(new THREE.SphereGeometry(0.05, 16, 12), [0.03, 0.031, 0.035], [x + 0.02, h + 0.03, z + 0.01], [0.3, a, 0], [1.1, 0.65, 0.95]); else metal.add(ironHead(), STEEL, [x, h - 0.01, z + 0.012], [0.25, a * 1.7, 0]);
  }
  for (const x of [-0.465, 0.465]) s.add(soft3(0.1, 0.05, 0.03, 0.012), [0.42, 0.02, 0.02], [x, 0.61, 1.215]);
  // Dark shut lines where the white panels meet the black ones keep the edges crisp.
  s.add(shell([[-1.327, 0.34, 0.452, 0.472], [-1.29, 0.5, 0.44, 0.466], [-1.18, 0.556, 0.436, 0.462], [-1.05, 0.572, 0.438, 0.462]], 4), [0.008, 0.008, 0.009]);
  // Tyres on bright eight-spoke wheels.
  const tyre = new Sculpt().add(new THREE.LatheGeometry([[0.128, -0.078], [0.17, -0.092], [0.212, -0.09], [0.229, -0.07], [0.234, -0.03], [0.234, 0.03], [0.229, 0.07], [0.212, 0.09], [0.17, 0.092], [0.128, 0.078]].map(([x, y]) => new THREE.Vector2(x, y)), 28).rotateZ(Math.PI / 2), RUBBER);
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; tyre.add(new THREE.BoxGeometry(0.13, 0.008, 0.018), [0.032, 0.032, 0.035], [0, Math.cos(a) * 0.233, Math.sin(a) * 0.233], [a, 0, 0]); }
  tyre.add(new THREE.CylinderGeometry(0.13, 0.13, 0.1, 26), [0.012, 0.012, 0.013], [0, 0, 0], [0, 0, Math.PI / 2]);
  const rim = new Sculpt(); for (const x of [-0.072, 0.072]) { rim.add(new THREE.TorusGeometry(0.129, 0.0095, 7, 26), STEEL, [x, 0, 0], [0, Math.PI / 2, 0]).add(new THREE.CylinderGeometry(0.034, 0.04, 0.024, 18), STEEL, [x, 0, 0], [0, 0, Math.PI / 2]); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; rim.add(soft3(0.014, 0.1, 0.021, 0.006, 1), STEEL, [x * 0.94, Math.cos(a) * 0.078, Math.sin(a) * 0.078], [a, 0, 0]); } }
  const helm = new Sculpt().add(new THREE.TorusGeometry(0.165, 0.0155, 12, 40), BLACK).add(new THREE.CylinderGeometry(0.05, 0.056, 0.035, 20), BLACK, [0, 0, -0.012], [Math.PI / 2, 0, 0]);
  for (const a of [0.62, -0.62, Math.PI - 0.62, Math.PI + 0.62]) helm.add(soft3(0.024, 0.13, 0.014, 0.006, 2), BLACK, [Math.sin(a) * 0.1, -Math.cos(a) * 0.1, -0.006], [0, 0, a]);
  return (parts = { soft: s.geometry(), metal: metal.geometry(), wheel: tyre.geometry(), wheelMetal: rim.geometry(), helm: helm.geometry() });
}
function ironHead(): THREE.BufferGeometry {
  const h = new THREE.Shape(); h.moveTo(-0.008, 0); h.lineTo(0.008, 0); h.quadraticCurveTo(0.03, 0.022, 0.064, 0.012); h.quadraticCurveTo(0.082, 0.04, 0.066, 0.062); h.quadraticCurveTo(0.03, 0.07, -0.004, 0.05); h.closePath();
  return new THREE.ExtrudeGeometry(h, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2, curveSegments: 6 });
}
function bodyOf(color: string): THREE.BufferGeometry {
  const had = bodies.get(color); if (had) return had; const k = new THREE.Color(color), c: RGB = [k.r * 0.9, k.g * 0.9, k.b * 0.9], s = new Sculpt();
  // One soft bulging cowl from bumper to windscreen, and the seat box that runs back over the rear wheels.
  s.add(shell([[-1.315, 0.33, 0.475, 0.6, 0.3], [-1.305, 0.41, 0.46, 0.645, 0.37], [-1.27, 0.485, 0.45, 0.7, 0.425], [-1.18, 0.54, 0.45, 0.765, 0.465], [-1.02, 0.562, 0.455, 0.85, 0.49], [-0.86, 0.567, 0.46, 0.915, 0.5], [-0.75, 0.565, 0.47, 0.95, 0.505], [-0.7, 0.56, 0.48, 0.955, 0.505], [-0.685, 0.545, 0.5, 0.94, 0.49]], 5.2, 48), c);
  s.add(shell([[-0.065, 0.54, 0.345, 0.625, 0.525], [-0.05, 0.56, 0.335, 0.64, 0.54], [0.3, 0.566, 0.335, 0.648, 0.545], [0.46, 0.567, 0.345, 0.66, 0.545], [0.56, 0.568, 0.4, 0.7, 0.54], [0.66, 0.568, 0.45, 0.745, 0.53], [0.9, 0.566, 0.47, 0.75, 0.52], [1.1, 0.56, 0.47, 0.735, 0.51], [1.2, 0.545, 0.475, 0.7, 0.49], [1.22, 0.52, 0.49, 0.67, 0.47]], 7.5, 44), c);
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
  constructor(color: CartColour, pose: CartPose, shadows: boolean) {
    super(); const p = fixed(); this.at = { ...pose };
    this.body = new THREE.Mesh(bodyOf(CART_PAINT[color]), paintMat); const soft = new THREE.Mesh(p.soft, softMat), glass = new THREE.Mesh(new THREE.PlaneGeometry(1.03, 0.5), glassMat); glass.position.set(0, 1.192, -0.68); glass.rotation.x = 0.276; glass.renderOrder = 3;
    const badge = this.badge = nameplate('PALMERA'); badge.position.set(0, 0.6, -1.323); badge.rotation.set(-0.2, Math.PI, 0, 'YXZ');
    this.add(this.body, soft, new THREE.Mesh(p.metal, metalMat), glass, badge);
    for (const [x, z] of [[-0.53, -0.83], [0.53, -0.83], [-0.53, 0.83], [0.53, 0.83]]) { const w = new THREE.Group(), spin = new THREE.Group(); spin.add(new THREE.Mesh(p.wheel, softMat), new THREE.Mesh(p.wheelMetal, metalMat)); w.add(spin); w.position.set(x, 0.234, z); this.wheels.push(w); this.add(w); }
    this.helm.add(new THREE.Mesh(p.helm, softMat)); this.helm.position.set(-0.28, 0.24 + WHEEL.up, 0.2 - WHEEL.ahead); this.helm.rotation.set(-WHEEL.lean, 0, 0); this.add(this.helm, new THREE.Mesh(COLUMN, softMat));
    // The speaker stands on the dash in front of the passenger, facing the seats.
    const box = new THREE.Group(); box.position.set(0.25, 1.035, -0.585); box.rotation.x = -0.12; this.add(box); box.add(new THREE.Mesh(BOX, softMat), new THREE.Mesh(LAMP, this.lamp));
    for (const x of [-0.085, 0.085]) { const k = new THREE.Mesh(CONE, softMat); k.position.set(x, 0, 0.056); this.cones.push(k); box.add(k); }
    this.traverse((o) => { if (o instanceof THREE.Mesh && o !== glass && o !== badge) { o.castShadow = shadows; o.receiveShadow = true; } });
  }
  private told: CartPose | null = null; private since = 0; readonly fader = new Fader(this);
  recolor(color: CartColour): void { this.body.geometry = bodyOf(CART_PAINT[color]); }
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
