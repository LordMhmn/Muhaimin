/** The radios that can be built into a cart: a console moulded into the dash, and with the dearer one a bar of speakers under the front of the roof. A standard cart has neither. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Sculpt, rgb, shade, type RGB } from './body';

type P3 = [number, number, number];
const shellMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.22, envMapIntensity: 0.75 }), rubberMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, envMapIntensity: 0.55 }), metalMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.26, metalness: 0.85, envMapIntensity: 1.15 });
const CASE: RGB = [0.028, 0.029, 0.033], FACE: RGB = [0.012, 0.0125, 0.014], CONE: RGB = [0.05, 0.052, 0.057], STEEL: RGB = [0.55, 0.56, 0.58];
const slab = (w: number, h: number, d: number, r: number, n = 4) => new RoundedBoxGeometry(w, h, d, n, Math.min(r, w / 2, h / 2, d / 2) * 0.999);
/** A bead that runs round a rounded oblong. */
function bead(w: number, h: number, corner: number, thick: number): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [], x = w / 2 - corner, y = h / 2 - corner;
  for (const [cx, cy, a] of [[x, y, 0], [-x, y, 1], [-x, -y, 2], [x, -y, 3]]) for (let i = 0; i <= 8; i++) { const t = (a + i / 8) * (Math.PI / 2); pts.push(new THREE.Vector3(cx + Math.cos(t) * corner, cy + Math.sin(t) * corner, 0)); }
  for (let i = pts.length - 1; i >= 8; i -= 9) { const p = pts[i], q = pts[(i + 1) % pts.length], n = Math.floor(p.distanceTo(q) / 0.012); pts.splice(i + 1, 0, ...Array.from({ length: n }, (_, k) => p.clone().lerp(q, (k + 1) / (n + 1)))); }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 280, thick, 6, true);
}
/** A block with softened edges and round holes let into its front for the speakers, which must stay clear of the edge by `soft`. */
function pierced(w: number, h: number, depth: number, corner: number, holes: [number, number, number][], soft = 0.012): THREE.BufferGeometry {
  const s = new THREE.Shape(), x = w / 2 - soft, y = h / 2 - soft, c = Math.max(0.001, corner - soft); s.moveTo(-x + c, -y); s.lineTo(x - c, -y); s.absarc(x - c, -y + c, c, -Math.PI / 2, 0); s.lineTo(x, y - c); s.absarc(x - c, y - c, c, 0, Math.PI / 2); s.lineTo(-x + c, y); s.absarc(-x + c, y - c, c, Math.PI / 2, Math.PI); s.lineTo(-x, -y + c); s.absarc(-x + c, -y + c, c, Math.PI, Math.PI * 1.5);
  for (const [cx, cy, r] of holes) { const p = new THREE.Path(); p.absarc(cx, cy, r + soft, 0, Math.PI * 2, true); s.holes.push(p); }
  return new THREE.ExtrudeGeometry(s, { depth: depth - soft * 2, bevelEnabled: true, bevelThickness: soft, bevelSize: soft, bevelSegments: 5, curveSegments: 20 }).translate(0, 0, soft - depth / 2);
}
const lathe = (pts: [number, number][], n = 36) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n).rotateX(Math.PI / 2);
interface Unit { shell: Sculpt; metal: Sculpt; cones: Sculpt }
const unit = (): Unit => ({ shell: new Sculpt(), metal: new Sculpt(), cones: new Sculpt() });
/** One loudspeaker facing +z: a dished frame, a turned ring held by four screws, a rubber roll, and the cone that moves. */
function driver(u: Unit, [x, y, z]: P3, r: number, trim: RGB): void {
  u.shell.add(lathe([[r * 0.98, 0.001], [r * 0.9, -0.004], [r * 0.5, -r * 0.36], [0.0001, -r * 0.4]]), FACE, [x, y, z]);
  u.metal.add(lathe([[r * 1.05, 0], [r * 1.03, 0.0055], [r * 0.95, 0.0075], [r * 0.88, 0.006], [r * 0.86, -0.003]]), trim, [x, y, z]);
  for (const a of [0.785, 2.356, 3.927, 5.498]) u.metal.add(new THREE.SphereGeometry(r * 0.045, 8, 6), shade(trim, 0.45), [x + Math.cos(a) * r * 0.955, y + Math.sin(a) * r * 0.955, z + 0.0068], [0, 0, 0], [1, 1, 0.4]);
  u.cones.add(new THREE.TorusGeometry(r * 0.78, r * 0.085, 10, 36), [0.018, 0.018, 0.02], [x, y, z], [0, 0, 0], [1, 1, 0.8]).add(lathe([[r * 0.74, 0], [r * 0.5, -r * 0.13], [r * 0.27, -r * 0.24], [r * 0.2, -r * 0.25]]), CONE, [x, y, z]);
  u.cones.add(new THREE.SphereGeometry(r * 0.27, 20, 12), [0.035, 0.036, 0.04], [x, y, z - r * 0.22], [0, 0, 0], [1, 1, 0.5]);
}
const SCREEN = { w: 0.168, h: 0.0945, x: 0, y: 0.021 }, DEEP = 0.052;
type Built = { shell: THREE.BufferGeometry; metal: THREE.BufferGeometry; cones: THREE.BufferGeometry };
const made = new Map<string, Built>(), once = (key: string, make: () => Unit): Built => { let b = made.get(key); if (!b) { const u = make(); made.set(key, b = { shell: u.shell.geometry(), metal: u.metal.geometry(), cones: u.cones.geometry() }); } return b; };
const consoleOf = (colour: string) => once(`dash${colour}`, () => {
  const u = unit(), trim = rgb(colour), f = DEEP;
  const at: [number, number, number][] = [[-0.168, 0, 0.058], [0.168, 0, 0.058]]; u.shell.add(pierced(0.5, 0.178, DEEP * 2, 0.034, at, 0.008), CASE).add(pierced(0.468, 0.147, 0.006, 0.02, at, 0.0012), FACE, [0, 0, f]); u.metal.add(bead(0.477, 0.156, 0.022, 0.0022), trim, [0, 0, f + 0.0005]);
  for (const x of [-0.168, 0.168]) driver(u, [x, 0, f + 0.003], 0.06, trim);
  // The screen sits in a bezel of its own, over a dial at each end and four keys between them.
  u.shell.add(slab(SCREEN.w + 0.012, SCREEN.h + 0.01, 0.008, 0.004), [0.02, 0.021, 0.024], [SCREEN.x, SCREEN.y, f + 0.002]);
  for (const x of [-0.07, 0.07]) { u.metal.add(lathe([[0.0125, 0], [0.0125, 0.001], [0.0115, 0.0145], [0.0095, 0.0165], [0.0001, 0.0165]], 28), STEEL, [x, -0.053, f + 0.003]).add(new THREE.TorusGeometry(0.0142, 0.0011, 8, 28), trim, [x, -0.053, f + 0.0035]); u.shell.add(slab(0.0016, 0.006, 0.001, 0.0005, 1), [0.9, 0.9, 0.9], [x, -0.0465, f + 0.0197]); }
  for (let i = 0; i < 4; i++) u.shell.add(slab(0.019, 0.011, 0.007, 0.003, 3), [0.07, 0.072, 0.078], [-0.0345 + i * 0.023, -0.053, f + 0.004]);
  return u;
});
const BAR = 0.92;
const barOf = (colour: string) => once(`roof${colour}`, () => {
  const u = unit(), trim = rgb(colour), f = 0.055;
  const at = [-0.385, -0.285, 0.285, 0.385].map((x) => [x, 0.004, 0.036] as [number, number, number]); u.shell.add(pierced(BAR, 0.108, 0.11, 0.036, at, 0.006), CASE).add(pierced(BAR - 0.034, 0.084, 0.006, 0.02, at, 0.0012), FACE, [0, 0, f]);
  for (const x of [-0.385, -0.285, 0.285, 0.385]) driver(u, [x, 0.004, f + 0.003], 0.0375, trim);
  // Two tweeters either side of a slotted middle, and brackets up to the roof.
  for (const x of [-0.2, 0.2]) { u.metal.add(lathe([[0.0235, 0], [0.022, 0.005], [0.0185, 0.005], [0.017, 0.001]], 28), trim, [x, 0.004, f + 0.003]); u.metal.add(new THREE.SphereGeometry(0.0125, 18, 12), STEEL, [x, 0.004, f + 0.0025], [0, 0, 0], [1, 1, 0.55]); }
  for (let i = 0; i < 6; i++) u.shell.add(slab(0.29, 0.0045, 0.006, 0.002, 2), [0.055, 0.057, 0.062], [0, 0.03 - i * 0.0105, f + 0.0045]);
  for (const x of [-0.3, 0.3]) u.shell.add(slab(0.07, 0.05, 0.05, 0.01, 3), CASE, [x, 0.062, -0.012]);
  return u;
});
const screenShape = new THREE.PlaneGeometry(SCREEN.w, SCREEN.h), stripShape = slab(BAR - 0.1, 0.006, 0.005, 0.0025, 2);
const FRAMES = 6, faces = new Map<string, THREE.CanvasTexture[]>();
/** What the screen shows: the station over bars that jump, or a sleeping screen. */
function faceOf(label: string | null, colour: string, head = 'CART RADIO'): THREE.CanvasTexture[] {
  const key = `${label}|${colour}|${head}`, had = faces.get(key); if (had) return had; const all: THREE.CanvasTexture[] = [];
  for (let n = 0; n < (label ? FRAMES : 1); n++) {
    const c = document.createElement('canvas'); c.width = 320; c.height = 180; const g = c.getContext('2d')!, font = (w: number, px: number) => { g.font = `${w} ${px}px "Barlow", sans-serif`; };
    const sky = g.createLinearGradient(0, 0, 320, 180); sky.addColorStop(0, label ? '#0f2a24' : '#07090a'); sky.addColorStop(1, label ? '#07100f' : '#0b0e0f'); g.fillStyle = sky; g.fillRect(0, 0, 320, 180); g.textBaseline = 'alphabetic';
    if (label) {
      g.fillStyle = '#9fb8ae'; font(600, 17); g.fillText(head, 20, 34); g.fillStyle = colour; g.beginPath(); g.arc(292, 28, 6, 0, 7); g.fill();
      g.fillStyle = '#ffffff'; font(700, 31); while (g.measureText(label).width > 280) font(700, parseInt(g.font.split(' ')[1]) - 1); g.fillText(label, 20, 72);
      for (let i = 0; i < 24; i++) { const h = 8 + 58 * Math.abs(Math.sin(i * 1.7 + n * 2.1) * Math.cos(i * 0.43 - n * 1.3)); g.fillStyle = i % 6 === n ? '#ffffff' : colour; g.globalAlpha = 0.92; g.beginPath(); g.roundRect(20 + i * 11.8, 160 - h, 7.5, h, 3); g.fill(); } g.globalAlpha = 1;
    } else { g.textAlign = 'center'; g.fillStyle = '#4c5a57'; font(600, 26); g.fillText('CONCEDE', 160, 96); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; all.push(t);
  }
  if (faces.size > 40) { const old = faces.keys().next().value!; for (const t of faces.get(old)!) t.dispose(); faces.delete(old); } faces.set(key, all); return all;
}
export class CartRadio extends THREE.Group {
  private cones: THREE.Mesh[] = []; private screen = new THREE.MeshBasicMaterial({ map: null }); private strip = new THREE.MeshBasicMaterial();
  constructor(readonly style: string, private colour: string, shadows: boolean) {
    super(); this.screen.map = faceOf(null, colour)[0]; const add = (b: Built, at: P3, lean: number): THREE.Group => { const g = new THREE.Group(); g.position.set(...at); g.rotation.x = lean; const cones = new THREE.Mesh(b.cones, rubberMat); this.cones.push(cones); g.add(new THREE.Mesh(b.shell, shellMat), new THREE.Mesh(b.metal, metalMat), cones); this.add(g); return g; };
    const dash = add(consoleOf(colour), [0.165, 0.897, -0.492], -0.5), face = new THREE.Mesh(screenShape, this.screen); face.position.set(SCREEN.x, SCREEN.y, DEEP + 0.0064); dash.add(face);
    if (style === 'roof') { const bar = add(barOf(colour), [0, 1.778, -0.4], 0.3), glow = new THREE.Mesh(stripShape, this.strip); glow.position.set(0, -0.0445, 0.0545); bar.add(glow); }
    this.traverse((o) => { if (o instanceof THREE.Mesh) { o.castShadow = shadows; o.receiveShadow = true; } }); this.play(null, 0);
  }
  /** `label` is what is on, null for silence. The cones beat, the bars jump and the light breathes with them. */
  play(label: string | null, clock: number): void {
    const beat = label ? Math.max(0, Math.sin(clock * 12.6)) ** 6 : 0, f = faceOf(label, this.colour), map = f[Math.floor(clock * 7) % f.length]; if (this.screen.map !== map) this.screen.map = map;
    for (const c of this.cones) c.position.z = beat * 0.0042; this.strip.color.set(this.colour).multiplyScalar(label ? 0.8 + beat * 0.6 : 0.06);
  }
  dispose(): void { this.screen.dispose(); this.strip.dispose(); }
}

/** The screen hung under the front of the roof, between the seats and above the road. */
const TV = { w: 0.352, h: 0.198, at: [0, 1.688, -0.262] as P3, lean: 0.32 }, tvShape = new THREE.PlaneGeometry(TV.w, TV.h);
const tvOf = (colour: string) => once(`tv${colour}`, () => {
  const u = unit(), trim = rgb(colour); u.shell.add(slab(TV.w + 0.022, TV.h + 0.024, 0.024, 0.011, 5), CASE).add(slab(TV.w + 0.008, TV.h + 0.008, 0.004, 0.0015, 2), FACE, [0, 0.0015, 0.0112]).add(slab(0.16, 0.11, 0.016, 0.007, 4), CASE, [0, 0, -0.018]);
  u.metal.add(bead(TV.w + 0.0165, TV.h + 0.0185, 0.0085, 0.0017), trim, [0, 0, 0.0108]);
  // A collar and an arm up to a plate on the roof.
  u.metal.add(new THREE.CylinderGeometry(0.0095, 0.0095, 0.12, 18), STEEL, [0, 0.112, -0.05], [-0.42, 0, 0]).add(new THREE.SphereGeometry(0.0155, 18, 12), STEEL, [0, 0.06, -0.026]); u.shell.add(slab(0.1, 0.012, 0.06, 0.005, 3), CASE, [0, 0.172, -0.066], [-TV.lean, 0, 0]);
  u.cones.add(slab(0.07, 0.003, 0.003, 0.001, 1), [0.2, 0.2, 0.21], [0, -TV.h / 2 - 0.0062, 0.0122]); return u;
});
const DARK = new THREE.Color(0, 0, 0), LIT = new THREE.Color(1, 1, 1);
export class CartTv extends THREE.Group {
  private glass = new THREE.MeshBasicMaterial({ map: null }); private face = new THREE.Mesh(tvShape, this.glass);
  /** The video itself is laid over the glass by the page. */ covered = false;
  constructor(private colour: string, shadows: boolean) { super(); const b = tvOf(colour); this.position.set(...TV.at); this.rotation.x = TV.lean; this.face.position.set(0, 0.0015, 0.0138); this.add(new THREE.Mesh(b.shell, shellMat), new THREE.Mesh(b.metal, metalMat), new THREE.Mesh(b.cones, rubberMat), this.face); this.traverse((o) => { if (o instanceof THREE.Mesh) { o.castShadow = shadows; o.receiveShadow = true; } }); this.play(null, 0); }
  play(label: string | null, clock: number): void { const f = faceOf(label, label && this.colour === '#17181b' ? '#62d08c' : this.colour, 'NOW PLAYING'), map = f[Math.floor(clock * 7) % f.length]; if (this.glass.map !== map) { const first = !this.glass.map; this.glass.map = map; if (first) this.glass.needsUpdate = true; } this.glass.color.copy(this.covered ? DARK : LIT); }
  /** The corners of the glass in the world: left top, right top, right bottom, left bottom, as seen from the seats. */
  corners(out: THREE.Vector3[]): THREE.Vector3[] { this.updateWorldMatrix(true, false); this.face.updateWorldMatrix(false, false); [[-1, 1], [1, 1], [1, -1], [-1, -1]].forEach(([x, y], i) => out[i].set((x * TV.w) / 2, (y * TV.h) / 2, 0).applyMatrix4(this.face.matrixWorld)); return out; }
  dispose(): void { this.glass.dispose(); }
}
