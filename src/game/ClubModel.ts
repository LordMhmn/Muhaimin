import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { getClub, type Club, type ClubId } from '../../shared/clubs';
import { DEG } from '../../shared/math';
import { brandOf, modelOf, type BrandId, type Kit, type Model } from '../../shared/gear';
import type { Paint } from '../../shared/stuff';
import { Sculpt, loft, type Ring, rgb, shade, type RGB } from './body';
import { accentOf, badges, cellOf, lay } from './brand';

/**
 * Club local frame: origin at the butt of the grip, shaft along -Y to the sole at y = -length,
 * +X toward the toe, -Z out of the face toward the target.
 */
export const lieAngle = (c: Club) => (c.kind === 'putter' ? 70 : c.kind === 'driver' ? 56 : c.kind === 'wood' ? 57.5 : c.kind === 'hybrid' ? 59 : c.kind === 'iron' ? 61 : 63);

const STEEL: RGB = [0.6, 0.61, 0.63], SATIN: RGB = [0.5, 0.51, 0.53], DARK: RGB = [0.014, 0.015, 0.017], GLOSS: RGB = [0.008, 0.009, 0.011];
const cache = new Map<string, { soft: THREE.BufferGeometry; metal: THREE.BufferGeometry; gloss: THREE.BufferGeometry | null; badge: THREE.BufferGeometry | null }>();
const softMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
/** Black lacquer for the crowns of the woods. */
const glossMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.1 });
const metalMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.24, metalness: 0.85, envMapIntensity: 1.25, clearcoat: 0.4 });

/** What sets one maker's heads apart: the outline of the woods, the finish of the irons, the shape of the putters. */
interface Design {
  /** The wood seen from above: how full its sides stay (higher is fuller) and how round its tail ends (lower is more pointed). */ side: number; tail: number; long: number;
  /** The face of the driver, the hem between crown and sole. */ face: RGB; hem: RGB | null;
  /** The iron: face, polished edges, floor of the cavity. */ plate: RGB; edge: RGB; floor: RGB; /** How high it stands at the toe, how thick its sole is, how wide the rim round the cavity is, how far up the cavity starts. */ toe: number; sole: number; rim: number; up: number;
  mallet: number; /** Neck of the blade putter: 0 plumber's, 1 one bend, 2 straight in the middle. */ neck: number; blade: RGB;
}
const PALE: RGB = [0.78, 0.79, 0.81], CHROME: RGB = [0.7, 0.71, 0.73], GUN: RGB = [0.2, 0.205, 0.215], NIGHT: RGB = [0.045, 0.047, 0.053], INK: RGB = [0.02, 0.021, 0.024];
const DESIGN = {
  // Round and full, a pale band behind the face, then carbon.
  tailor: { side: 2.3, tail: 2, long: 1, face: [0.03, 0.14, 0.32], hem: null, plate: SATIN, edge: STEEL, floor: INK, toe: 1, sole: 1.05, rim: 0.0036, up: 0.36, mallet: 1, neck: 1, blade: GUN },
  // Broad shoulders drawn back to a blunt point.
  pong: { side: 1.75, tail: 1.65, long: 1.03, face: INK, hem: [0.42, 0.52, 0.02], plate: GUN, edge: [0.34, 0.35, 0.37], floor: INK, toe: 1.05, sole: 1.2, rim: 0.0046, up: 0.3, mallet: 3, neck: 0, blade: NIGHT },
  // A small, plain pear.
  tight: { side: 2.05, tail: 1.9, long: 0.94, face: [0.33, 0.335, 0.35], hem: null, plate: CHROME, edge: PALE, floor: [0.3, 0.305, 0.32], toe: 0.97, sole: 0.86, rim: 0.0028, up: 0.44, mallet: 0, neck: 0, blade: CHROME },
  // Long and round, blue, with a gold hem.
  faraway: { side: 2.6, tail: 2.1, long: 1.02, face: [0.02, 0.05, 0.12], hem: [0.72, 0.5, 0.17], plate: SATIN, edge: [0.62, 0.56, 0.44], floor: [0.012, 0.035, 0.085], toe: 1.03, sole: 1.12, rim: 0.0036, up: 0.33, mallet: 2, neck: 2, blade: [0.07, 0.1, 0.16] },
  // Straight sides and a clipped tail.
  komodo: { side: 3.1, tail: 1.75, long: 1.02, face: [0.13, 0.05, 0.27], hem: [0.2, 0.07, 0.42], plate: NIGHT, edge: [0.12, 0.12, 0.135], floor: [0.07, 0.025, 0.15], toe: 1.06, sole: 0.98, rim: 0.0044, up: 0.4, mallet: 4, neck: 1, blade: [0.05, 0.045, 0.06] },
  // Compact, blue over silver.
  mizumi: { side: 2.1, tail: 2, long: 0.95, face: [0.42, 0.45, 0.5], hem: [0.66, 0.7, 0.76], plate: CHROME, edge: [0.64, 0.69, 0.76], floor: [0.015, 0.06, 0.16], toe: 0.94, sole: 0.8, rim: 0.0026, up: 0.42, mallet: 5, neck: 1, blade: [0.5, 0.55, 0.62] },
} as Record<BrandId, Design>;
const GOLD: RGB = [0.68, 0.47, 0.16];
Object.assign(DESIGN, {
  // Full and round shouldered, burgundy, with a cream line.
  wilsown: { side: 2.5, tail: 2.05, long: 1, face: [0.3, 0.305, 0.32], hem: [0.62, 0.5, 0.3], plate: SATIN, edge: STEEL, floor: [0.16, 0.012, 0.018], toe: 1.01, sole: 1.1, rim: 0.004, up: 0.35, mallet: 6, neck: 0, blade: SATIN },
  // Bone white over raw steel, green where it counts.
  tacomo: { side: 2.2, tail: 2.2, long: 0.97, face: [0.05, 0.17, 0.12], hem: [0.02, 0.2, 0.13], plate: SATIN, edge: CHROME, floor: [0.02, 0.14, 0.095], toe: 0.98, sole: 0.92, rim: 0.0032, up: 0.4, mallet: 7, neck: 1, blade: PALE },
  // Shallow, drawn out, with an orange hem.
  cleave: { side: 1.95, tail: 1.75, long: 1.05, face: INK, hem: [0.85, 0.2, 0.03], plate: GUN, edge: SATIN, floor: INK, toe: 1.04, sole: 1.25, rim: 0.0042, up: 0.3, mallet: 8, neck: 2, blade: GUN },
  // Neat and even, deep green.
  shrixon: { side: 2.4, tail: 1.85, long: 0.99, face: [0.02, 0.22, 0.17], hem: null, plate: CHROME, edge: STEEL, floor: [0.008, 0.075, 0.065], toe: 0.99, sole: 0.95, rim: 0.0032, up: 0.4, mallet: 9, neck: 0, blade: [0.4, 0.42, 0.44] },
  // Black on black, square at the shoulders, screws showing.
  pxxl: { side: 2.9, tail: 1.9, long: 1.01, face: [0.09, 0.092, 0.1], hem: [0.32, 0.33, 0.35], plate: NIGHT, edge: [0.08, 0.082, 0.09], floor: [0.03, 0.031, 0.035], toe: 1.07, sole: 1.05, rim: 0.0048, up: 0.36, mallet: 10, neck: 0, blade: NIGHT },
  // A round pear in black lacquer and gold.
  hohma: { side: 2.15, tail: 2.1, long: 0.98, face: [0.3, 0.2, 0.06], hem: GOLD, plate: CHROME, edge: GOLD, floor: [0.02, 0.014, 0.008], toe: 0.96, sole: 0.88, rim: 0.003, up: 0.42, mallet: 11, neck: 1, blade: GOLD },
  // The owner's: club green, gold edges.
  owner: { side: 2.35, tail: 2, long: 1, face: [0.02, 0.09, 0.06], hem: GOLD, plate: CHROME, edge: PALE, floor: [0.01, 0.07, 0.045], toe: 0.98, sole: 0.88, rim: 0.003, up: 0.42, mallet: 1, neck: 1, blade: GOLD },
} satisfies Partial<Record<BrandId, Design>>);
const HOUSE: Design = { ...DESIGN.tailor, face: [0.3, 0.31, 0.33], plate: SATIN, edge: STEEL, floor: SATIN, neck: 0, blade: STEEL };

/** Half the width, the height and the depth of each wood's head, and where its middle is out from the shaft. The driver is as wide as it is deep; the fairway woods are low; the hybrid is a short wedge of a thing. */
const WOODS = { DR: [0.0635, 0.063, 0.119, 0.035], '3W': [0.0495, 0.038, 0.079, 0.0275], '5W': [0.047, 0.0375, 0.072, 0.0265], '7W': [0.0455, 0.037, 0.068, 0.0262], '3H': [0.0468, 0.0375, 0.049, 0.0277], '4H': [0.046, 0.0375, 0.046, 0.0275], '5H': [0.0452, 0.0372, 0.0435, 0.0272] } as Partial<Record<ClubId, [number, number, number, number]>>;
/** How far out from the shaft the middle of the face is. */
export const faceAt = (id: ClubId): number => WOODS[id]?.[3] ?? 0.03;

/** The skin of a wood's head as a formula: everything on it, from the paint to the screws, is put where this says the surface is. Sole at y = 0, face at z = 0, tail toward +z. */
class Shell {
  constructor(readonly w: number, readonly h: number, readonly d: number, readonly x: number, private face: number, private g: Design, private flat: boolean) {}
  private half(t: number): number { const { side, tail } = this.g, s = 0.24; return t < s ? this.w * (1 - 0.06 * ((s - t) / s) ** 2) : this.w * Math.max(0, 1 - ((t - s) / (1 - s)) ** side) ** (1 / tail); }
  private mid(t: number): number { return this.x - 0.07 * this.w * t * t; }
  private rim(t: number): number { return this.h * (0.46 - 0.02 * t); }
  private round(t: number): number { return Math.sqrt(Math.max(0, 1 - t ** 4.5)); }
  private top(t: number): number { const y = this.h * (this.flat ? 0.97 + 0.1 * t - 0.42 * t * t : 0.96 + 0.12 * t - 0.52 * t * t); return this.rim(t) + (y - this.rim(t)) * this.round(t); }
  private low(t: number): number { return this.rim(t) - (this.rim(t) - this.h * 0.3 * t ** 3.4) * this.round(t); }
  /** Face tilt and bulge, dying away behind it. */
  private push(x: number, y: number, t: number): number { const k = (1 - t) ** 3, c = (x - this.x) / this.w; return k * ((y - 0.004) * Math.tan(this.face) + this.w * 0.075 * c * c + this.h * 0.05 * (y / this.h - 0.5) ** 2 * 4); }
  /** `a` goes round from the heel over the top. */
  at(t: number, a: number, out: THREE.Vector3): THREE.Vector3 {
    const c = -Math.cos(a), s = Math.sin(a), n = 2 / (s > 0 ? 2.25 : 2.7), x = this.mid(t) + this.half(t) * Math.sign(c) * Math.abs(c) ** n, up = (1 + 0.07 * c * (1 - t)) * Math.abs(s) ** n, y = s > 0 ? this.rim(t) + (this.top(t) - this.rim(t)) * up : this.rim(t) - (this.rim(t) - this.low(t)) * Math.abs(s) ** n;
    return out.set(x, y, t * this.d + this.push(x, y, t));
  }
  /** A point on the crown (1) or the sole (-1) over or under x and depth z, and which way the surface faces there. */
  on(x: number, z: number, side: 1 | -1): { p: THREE.Vector3; n: THREE.Vector3 } {
    const f = (x: number, z: number) => { const t = Math.min(0.995, Math.max(0.001, z / this.d)), c = Math.min(0.999, Math.abs(x - this.mid(t)) / Math.max(1e-6, this.half(t))), n = side > 0 ? 2.25 : 2.7, a = Math.acos(Math.min(1, c ** (n / 2))); const p = this.at(t, side * (x < this.mid(t) ? a : Math.PI - a), new THREE.Vector3()); return p; };
    const p = f(x, z), e = 0.0006, n = f(x, z + e).sub(f(x, z - e)).cross(f(x + e, z).sub(f(x - e, z))).normalize(); if (n.y * side < 0) n.negate(); return { p, n };
  }
  faceZ(x: number, y: number): number { return this.push(x, y, 0); }
  /** Skirt, crown and sole in one, closed at the front. */
  body(rows: number, round: number): THREE.BufferGeometry {
    const pos: number[] = [], idx: number[] = [], p = new THREE.Vector3(), ring = (t: number, k = 1) => { for (let j = 0; j < round; j++) { this.at(t, (j / round) * Math.PI * 2, p); if (k < 1) { const x = this.x + (p.x - this.x) * k, y = this.h * 0.5 + (p.y - this.h * 0.5) * k; p.set(x, y, this.faceZ(x, y)); } pos.push(p.x, p.y, p.z); } };
    // A narrow rounded lip all round the face, then the skin back to the tail, closer together where it turns in.
    ring(0, 0.9); ring(0, 0.972); ring(0.0001, 0.993); for (let i = 0; i <= rows; i++) ring(0.012 + 0.988 * (1 - (1 - i / rows) ** 2.1)); const n = rows + 4;
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < round; j++) { const a = i * round + j, b = i * round + ((j + 1) % round), c = a + round, d = b + round; idx.push(a, c, b, b, c, d); }
    for (let j = 1; j < round - 1; j++) idx.push(0, j, j + 1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  /** The plate let into the front. */
  plate(k: number, round: number, lift: number): THREE.BufferGeometry {
    const pos: number[] = [], idx: number[] = [], p = new THREE.Vector3(), rings = lite ? 2 : 7; for (let i = 0; i <= rings; i++) for (let j = 0; j < round; j++) { this.at(0, (j / round) * Math.PI * 2, p); const q = (k * i) / rings, x = this.x + (p.x - this.x) * q, y = this.h * 0.5 + (p.y - this.h * 0.5) * q; pos.push(x, y, this.faceZ(x, y) - lift * (i === rings ? 0 : 1)); }
    for (let i = 0; i < rings; i++) for (let j = 0; j < round; j++) { const a = i * round + j, b = i * round + ((j + 1) % round), c = a + round, d = b + round; idx.push(a, b, c, b, d, c); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); if (g.attributes.normal.getZ(round) > 0) { idx.reverse(); g.setIndex(idx); g.computeVertexNormals(); } return g;
  }
  /** A scored line across the face. */
  line(x0: number, x1: number, y: number, thick: number): THREE.BufferGeometry { const n = 8, pos: number[] = [], idx: number[] = []; for (let i = 0; i <= n; i++) for (const s of [-0.5, 0.5]) { const x = x0 + ((x1 - x0) * i) / n, h = y + s * thick; pos.push(x, h, this.faceZ(x, h) - 0.00075); } for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; }
  /** A band across the sole, `half` its reach in half widths of the head. */
  strip(half: number, pz: number, deep: number, lift: number): THREE.BufferGeometry { const n = 24, pos: number[] = [], idx: number[] = []; for (let i = 0; i <= n; i++) for (const s of [-0.5, 0.5]) { const { p, n: up } = this.on(this.x + (((i / n) * 2 - 1) * half) * this.w, pz * this.d + s * deep, -1); pos.push(p.x + up.x * lift, p.y + up.y * lift, p.z + up.z * lift); } for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); if (g.attributes.normal.getY(n) > 0) { idx.reverse(); g.setIndex(idx); g.computeVertexNormals(); } return g; }
  /** Where crown and sole meet, from the face round the tail and back. */
  hem(r: number, n: number): THREE.BufferGeometry { const pts: THREE.Vector3[] = []; for (const s of [0, 1]) for (let i = 0; i <= n; i++) { const u = s ? 1 - i / n : i / n; if (s && !i) continue; pts.push(this.at(0.02 + 0.98 * (1 - (1 - u) ** 2.1), s ? Math.PI : 0, new THREE.Vector3())); } return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 4, r, 6); }
  /** The upper or lower skin with a picture on it, true to scale whatever the size of the head: as wide as the head across, the face along one edge. */
  skin(side: 1 | -1, c: { u: number; v: number; w: number; h: number }, rows: number, round: number): THREE.BufferGeometry {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [], p = new THREE.Vector3(); for (let i = 0; i <= rows; i++) { const t = 0.012 + 0.988 * (1 - (1 - i / rows) ** 2.1); for (let j = 0; j <= round; j++) { this.at(t, side * (0.0001 + (j / round) * (Math.PI - 0.0002)), p); pos.push(p.x, p.y, p.z); const v = Math.min(0.996, Math.max(0.004, p.z / (2 * this.w))); uv.push(c.u + Math.min(0.996, Math.max(0.004, (p.x - this.x) / (2 * this.w) + 0.5)) * c.w, c.v + (side > 0 ? 1 - v : v) * c.h); } }
    const m = round + 1; for (let i = 0; i < rows; i++) for (let j = 0; j < round; j++) { const a = i * m + j, b = a + 1, d = a + m, e = d + 1; if (side > 0) idx.push(a, d, b, b, d, e); else idx.push(a, b, d, b, e, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); const n = g.attributes.normal, q = g.attributes.position; for (let i = 0; i < q.count; i++) q.setXYZ(i, q.getX(i) + n.getX(i) * 0.0002, q.getY(i) + n.getY(i) * 0.0002, q.getZ(i) + n.getZ(i) * 0.0002); return g;
  }
}
/** Something round or square set flush in the skin at x, z. */
function setIn(g: THREE.BufferGeometry, at: { p: THREE.Vector3; n: THREE.Vector3 }, sink = 0, turn = 0): THREE.BufferGeometry { return g.rotateY(turn).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), at.n)).translate(at.p.x - at.n.x * sink, at.p.y - at.n.y * sink, at.p.z - at.n.z * sink); }

// ---------------------------------------------------------------- irons
/** The outline of an iron, evenly stepped, anticlockwise from the heel along the sole: a straight leading edge, a high round toe, a straight top line. */
export function outline(k: number, n: number): THREE.Vector2[] {
  const s = new THREE.Shape(); s.moveTo(-0.0125, 0.0165); s.bezierCurveTo(-0.0105, 0.0075, -0.0025, 0.0022, 0.0085, 0.001); s.bezierCurveTo(0.026, -0.0006, 0.046, -0.0002, 0.0585, 0.0022); s.bezierCurveTo(0.0715, 0.005, 0.0765, 0.0135, 0.0768, 0.026); s.bezierCurveTo(0.0772, 0.044 * k, 0.073, 0.0545 * k, 0.0645, 0.0545 * k); s.bezierCurveTo(0.058, 0.0545 * k, 0.024, 0.0395 * k, -0.004, 0.03); s.bezierCurveTo(-0.012, 0.0275, -0.0137, 0.0225, -0.0125, 0.0165);
  return s.getSpacedPoints(n).slice(0, n);
}
export const inset = (o: THREE.Vector2[], d: number): THREE.Vector2[] => o.map((p, i) => { const a = o[(i + o.length - 1) % o.length], b = o[(i + 1) % o.length], x = b.x - a.x, y = b.y - a.y, l = Math.hypot(x, y) || 1; return new THREE.Vector2(p.x - (y / l) * d, p.y + (x / l) * d); });
/** Stacks loops of the same number of points into one skin, closed at both ends, with crisp edges where it turns sharply. */
function stack(loops: THREE.Vector3[][], crease = 0.5): THREE.BufferGeometry {
  const n = loops[0].length, pos: number[] = [], idx: number[] = []; for (const l of loops) for (const p of l) pos.push(p.x, p.y, p.z);
  for (let i = 0; i < loops.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + ((j + 1) % n), c = a + n, d = b + n; idx.push(a, b, c, b, d, c); }
  for (const [at, way] of [[0, 1], [loops.length - 1, -1]]) { const l = loops[at], m = l.reduce((q, p) => q.add(p), new THREE.Vector3()).divideScalar(n), c = pos.length / 3; pos.push(m.x, m.y, m.z); for (let j = 0; j < n; j++) { const a = at * n + j, b = at * n + ((j + 1) % n); if (way > 0) idx.push(c, b, a); else idx.push(c, a, b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return toCreasedNormals(g, crease);
}
/** A hosel: round at the shaft, spreading and flattening into the heel of the blade. */
function neck(c: THREE.Curve<THREE.Vector3>, fine: boolean): THREE.BufferGeometry {
  const n = fine ? 30 : 7, m = fine ? 22 : 7, g = new THREE.TubeGeometry(c, n, 1, m), p = g.attributes.position, q = new THREE.Vector3();
  for (let i = 0; i <= n; i++) { const o = c.getPointAt(i / n), k = Math.min(1, i / n / 0.55), s = k * k * (3 - 2 * k), wide = 0.0062 + (0.0065 - 0.0062) * s, thin = 0.001 + (0.0065 - 0.001) * s; for (let j = 0; j <= m; j++) { const v = i * (m + 1) + j; q.fromBufferAttribute(p, v).sub(o); p.setXYZ(v, o.x + q.x * wide, o.y + q.y * wide, o.z + q.z * thin); } }
  g.computeVertexNormals(); return g;
}

/** The same outline with its corners taken off, the straight front left alone. */
function eased(s: THREE.Shape): THREE.Shape {
  const round = (p: THREE.Vector2[]) => { let q = p.slice(0, -1); for (let k = 0; k < 10; k++) q = q.map((v, i) => { const a = q[(i + q.length - 1) % q.length], b = q[(i + 1) % q.length]; return v.y < 0.0008 && a.y < 0.0008 && b.y < 0.0008 ? v : new THREE.Vector2((a.x + 2 * v.x + b.x) / 4, (a.y + 2 * v.y + b.y) / 4); }); return q; };
  const out = new THREE.Shape(round(s.getSpacedPoints(lite ? 60 : 200))); for (const h of s.holes) out.holes.push(new THREE.Path(round(h.getSpacedPoints(lite ? 24 : 70)))); return out;
}
/** Seen from above, the back of a mallet: heel to toe along X, away from the target along Y. One shape for each brand. */
function mallet(kind: number): THREE.Shape {
  const s = new THREE.Shape(), w = 0.052;
  if (kind === 0) { s.moveTo(-w, 0); s.lineTo(w, 0); s.bezierCurveTo(w + 0.002, 0.03, w * 0.86, 0.074, 0, 0.076); s.bezierCurveTo(-w * 0.86, 0.074, -w - 0.002, 0.03, -w, 0); }
  else if (kind === 1) { s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w * 0.98, 0.016); s.quadraticCurveTo(w * 0.6, 0.03, w * 0.78, 0.074); s.lineTo(w * 0.4, 0.078); s.quadraticCurveTo(w * 0.3, 0.052, 0, 0.05); s.quadraticCurveTo(-w * 0.3, 0.052, -w * 0.4, 0.078); s.lineTo(-w * 0.78, 0.074); s.quadraticCurveTo(-w * 0.6, 0.03, -w * 0.98, 0.016); }
  else if (kind === 4) { s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w * 1.06, 0.022); s.lineTo(w * 0.62, 0.034); s.lineTo(w * 0.7, 0.056); s.lineTo(0, 0.086); s.lineTo(-w * 0.7, 0.056); s.lineTo(-w * 0.62, 0.034); s.lineTo(-w * 1.06, 0.022); }
  else if (kind === 5) { s.moveTo(-w, 0); s.lineTo(w, 0); s.bezierCurveTo(w * 1.02, 0.03, w * 0.5, 0.052, 0, 0.052); s.bezierCurveTo(-w * 0.5, 0.052, -w * 1.02, 0.03, -w, 0); }
  else if (kind === 2) { s.moveTo(-w, 0); s.lineTo(w, 0); s.quadraticCurveTo(w * 0.9, 0.022, w * 0.46, 0.028); s.quadraticCurveTo(w * 0.5, 0.082, 0, 0.094); s.quadraticCurveTo(-w * 0.5, 0.082, -w * 0.46, 0.028); s.quadraticCurveTo(-w * 0.9, 0.022, -w, 0); }
  else if (kind === 6) { s.moveTo(-w, 0); s.lineTo(w, 0); s.quadraticCurveTo(w * 1.12, 0.024, w * 0.9, 0.046); s.quadraticCurveTo(w * 0.72, 0.067, w * 0.34, 0.068); s.quadraticCurveTo(w * 0.28, 0.05, 0, 0.049); s.quadraticCurveTo(-w * 0.28, 0.05, -w * 0.34, 0.068); s.quadraticCurveTo(-w * 0.72, 0.067, -w * 0.9, 0.046); s.quadraticCurveTo(-w * 1.12, 0.024, -w, 0); } // two round lobes
  else if (kind === 7) { s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w * 0.96, 0.014); s.bezierCurveTo(w * 0.82, 0.062, w * 0.4, 0.082, 0, 0.082); s.bezierCurveTo(-w * 0.4, 0.082, -w * 0.82, 0.062, -w * 0.96, 0.014); const h = new THREE.Path(); h.absellipse(0, 0.063, 0.0165, 0.0065, 0, Math.PI * 2, true); s.holes.push(h); } // a full half moon with a slot
  else if (kind === 8) { s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w * 0.98, 0.026); s.quadraticCurveTo(w * 0.94, 0.036, w * 0.7, 0.037); s.lineTo(w * 0.42, 0.038); s.lineTo(w * 0.36, 0.08); s.lineTo(-w * 0.36, 0.08); s.lineTo(-w * 0.42, 0.038); s.lineTo(-w * 0.7, 0.037); s.quadraticCurveTo(-w * 0.94, 0.036, -w * 0.98, 0.026); } // a tee: bar and tail
  else if (kind === 9) { s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w * 0.66, 0.03); s.lineTo(w * 1.02, 0.074); s.lineTo(w * 0.4, 0.062); s.lineTo(0, 0.09); s.lineTo(-w * 0.4, 0.062); s.lineTo(-w * 1.02, 0.074); s.lineTo(-w * 0.66, 0.03); } // a star
  else if (kind === 10) { s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w * 1.1, 0.012); s.lineTo(w * 1.1, 0.046); s.lineTo(w * 0.78, 0.072); s.lineTo(w * 0.52, 0.072); s.lineTo(w * 0.52, 0.04); s.lineTo(-w * 0.52, 0.04); s.lineTo(-w * 0.52, 0.072); s.lineTo(-w * 0.78, 0.072); s.lineTo(-w * 1.1, 0.046); s.lineTo(-w * 1.1, 0.012); } // a square horseshoe
  else if (kind === 11) { s.moveTo(-w, 0); s.lineTo(w, 0); s.bezierCurveTo(w * 1.08, 0.02, w * 0.72, 0.04, w * 0.42, 0.05); s.quadraticCurveTo(w * 0.62, 0.084, w * 0.2, 0.082); s.quadraticCurveTo(0, 0.074, -w * 0.2, 0.082); s.quadraticCurveTo(-w * 0.62, 0.084, -w * 0.42, 0.05); s.bezierCurveTo(-w * 0.72, 0.04, -w * 1.08, 0.02, -w, 0); } // a carp, tail to the player
  else { s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w, 0.02); s.lineTo(w * 0.82, 0.07); s.lineTo(-w * 0.82, 0.07); s.lineTo(-w, 0.02); const h = new THREE.Path(); h.moveTo(-0.03, 0.05); h.lineTo(-0.027, 0.062); h.lineTo(0.027, 0.062); h.lineTo(0.03, 0.05); h.closePath(); s.holes.push(h); }
  s.closePath(); return s;
}
/** The outline of a mallet from above, x from the middle of the face and y away from it. */
/** How the head of a putter is joined to its shaft; one without a maker has a plumber's neck. */
export const neckOf = (m: Model | undefined): number => (m ? (m.cut === 'max' ? 3 : DESIGN[m.brand].neck) : 0);
export const malletBack = (m: Model): THREE.Vector2[] => mallet(DESIGN[m.brand].mallet).getPoints(10);
/** Turns something made round a club's head, sole flat, into the space of the club. */
export const headSpace = (id: ClubId): THREE.Matrix4 => new THREE.Matrix4().makeTranslation(0, -getClub(id).length, 0).multiply(new THREE.Matrix4().makeRotationZ(-(90 - lieAngle(getClub(id))) * DEG));
/** Flat top and bottom, whatever the rounded edge does beside them. */
function level(g: THREE.BufferGeometry): void { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i += 3) { const z = p.getZ(i); if (Math.abs(p.getZ(i + 1) - z) < 1e-6 && Math.abs(p.getZ(i + 2) - z) < 1e-6) for (let k = 0; k < 3; k++) n.setXYZ(i + k, 0, 0, z > 0.005 ? 1 : -1); } }
/** A flat label twice as wide as it is high, seen from behind the blade: heel at the left. */
function card(w: number, z: number, x: number, y: number, turn: number, c: { u: number; v: number; w: number; h: number }): THREE.BufferGeometry { const g = new THREE.PlaneGeometry(w, w / 2), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, c.u + uv.getX(i) * c.w, c.v + uv.getY(i) * c.h); return g.rotateZ(turn).translate(x, y, z); }
/** Set while clubs are made for a bag, where only their heads show and from a few steps away. */
let lite = false, trim = false, paint: Paint | undefined;
function build(id: ClubId, model?: Model) {
  const club = getClub(id), L = club.length, brand = model && brandOf(model.brand), max = model?.cut !== 'tour', accent = model ? rgb(accentOf(model)) : null, body = brand ? shade(rgb(brand.body), max ? 1 : 0.55) : null, badge: THREE.BufferGeometry[] = [], look = brand ? DESIGN[brand.id] : HOUSE;
  const soft = new Sculpt(), metal = new Sculpt(), gloss = new Sculpt(); let lacquer = false;
  const grip = paint?.grip ? rgb(paint.grip) : DARK, ribs: RGB = paint?.grip ? shade(grip, 0.72) : [0.05, 0.05, 0.054], shaft = paint?.shaft ? rgb(paint.shaft) : null;
  if (!trim) {
  // Ribbed black grip with a bright cap at the butt, steel shaft, black ferrule.
  soft.add(loft([[0, 0.0135, 0.0135], [-0.004, 0.0142, 0.0142], [-0.14, 0.0125, 0.0125], [-0.265, 0.0098, 0.0098]], 16), grip); metal.add(new THREE.CylinderGeometry(0.0105, 0.0122, 0.0035, 20), accent ?? STEEL, [0, 0.0014, 0]);
  for (let i = 0; i < 13; i++) soft.add(new THREE.TorusGeometry(0.0129 - i * 0.00022, 0.00055, 5, 16), ribs, [0, -0.03 - i * 0.0175, 0], [Math.PI / 2, 0, 0]);
  }
  const wooden = club.kind === 'driver' || club.kind === 'wood' || club.kind === 'hybrid'; (model && wooden && !shaft ? soft : metal).add(loft([[trim ? -(L - 0.4) : -0.262, trim ? 0.0058 : 0.0071, trim ? 0.0058 : 0.0071], [-(L - (club.kind === 'putter' ? 0.07 : 0.05)), 0.0047, 0.0047]].slice(0) as Ring[], lite ? 7 : 14), shaft ?? (model && wooden ? DARK : STEEL)); if (accent && !trim) soft.add(new THREE.CylinderGeometry(0.0078, 0.0081, 0.003, 16), accent, [0, -0.268, 0]);
  if (!lite && club.kind !== 'putter' && !(model && wooden)) for (let i = 0; i < 9; i++) { const y = 0.34 + i * 0.045; if (y < L - 0.16 && (!trim || y > L - 0.38)) metal.add(new THREE.TorusGeometry(0.0069 - (y / L) * 0.0021, 0.00045, 4, 14), shaft ? shade(shaft, 0.85) : SATIN, [0, -y, 0], [Math.PI / 2, 0, 0]); } // the steps in a steel shaft

  // Head pieces are authored with the sole flat, then tilted by the lie angle about the hosel.
  const tilt = -(90 - lieAngle(club)) * DEG;
  const head = (s: Sculpt, g: THREE.BufferGeometry, c: RGB | null, p: [number, number, number], r: [number, number, number] = [0, 0, 0], k: [number, number, number] = [1, 1, 1]) => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...k));
    g.applyMatrix4(m).applyMatrix4(new THREE.Matrix4().makeRotationZ(tilt)).translate(0, -L, 0);
    s.add(g, c);
  };

  /** One smooth bend from the head of a putter to the shaft. */
  const bend = (foot: THREE.Vector3, c: RGB) => { const up = new THREE.Vector3(0, 1, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), -tilt); head(metal, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([foot, foot.clone().add(new THREE.Vector3(0, 0.013, 0)), up.clone().multiplyScalar(0.058).setZ(0.001), up.clone().multiplyScalar(0.078)], false, 'centripetal'), lite ? 10 : 32, 0.0051, lite ? 8 : 18), c, [0, 0, 0]); };
  if (wooden) {
    lacquer = true; const big = club.kind === 'driver', small = club.kind === 'hybrid', [w0, h0, d0, x] = WOODS[id]!, k = model ? (max ? 1.02 : 0.95) : 1, w = w0 * k, h = h0 * (model && !max ? 0.98 : 1), base = body ?? GLOSS, zf = -0.0135;
    const deep = d0 * k * look.long * (model && max && !small ? 1.02 : 1), shell = new Shell(w, h, deep, x, club.loft * DEG * 0.85, look, big), rows = lite ? 6 : 26, round = lite ? 16 : 64, at: [number, number, number] = [0, 0, zf], on = (px: number, pz: number, side: 1 | -1) => shell.on(x + px * w, pz * deep, side);
    head(gloss, shell.body(rows, round), base, at);
    if (model) for (const [side, part] of [[1, 'crown'], [-1, 'sole']] as const) badge.push(shell.skin(side, cellOf(model, part), lite ? 6 : 22, lite ? 10 : 34).translate(0, 0, zf).applyMatrix4(new THREE.Matrix4().makeRotationZ(tilt)).translate(0, -L, 0));
    // The face is a plate let into the front: dark and wide on a driver, bright on the others.
    head(metal, shell.plate(big ? 0.9 : 0.88, round, 0.0006), big ? look.face : look.plate, at);
    if (!lite) for (let i = big ? -3 : -2; i <= (big ? 3 : 3); i++) { const y = h * 0.5 + i * (big ? 0.0062 : 0.0042); for (const s of big ? [-1, 1] : [0]) { const far = big ? 0.5 : small ? 0.52 : 0.5, near = big ? 0.24 + (3 - Math.abs(i)) * 0.03 : -far; head(soft, shell.line(x + (s || 1) * near * w, x + (s || 1) * far * w, y, 0.0007), big ? [0.5, 0.51, 0.53] : DARK, at); } }
    if (look.hem && model && !lite) head(metal, shell.hem(big ? 0.0009 : 0.0007, lite ? 8 : 26), look.hem, at);
    if (model) {
      const ink: RGB = [0.03, 0.031, 0.035], screw = (px: number, pz: number, r: number) => { const o = on(px, pz, -1); head(metal, setIn(new THREE.CylinderGeometry(r * 1.22, r * 1.22, 0.002, lite ? 8 : 30), o, -0.0001), ink, at); head(metal, setIn(new THREE.CylinderGeometry(r, r * 0.96, 0.0024, lite ? 8 : 30), o, -0.0004), accent!, at); if (!lite) head(soft, setIn(new THREE.CylinderGeometry(r * 0.4, r * 0.4, 0.0026, 6), o, -0.0005), ink, at); };
      if (big) {
        // Only the driver has these: a weight you could move along a rail behind the face, and a heavy one let into the tail.
        if (max) screw(-0.05, 0.86, 0.0072); else { screw(-0.34, 0.74, 0.0055); screw(0.26, 0.74, 0.0055); }
        if (max) { head(metal, shell.strip(0.5, 0.088, 0.0074, 0.0008), [0.32, 0.325, 0.34], at); head(soft, shell.strip(0.488, 0.088, 0.0056, 0.0011), ink, at); } if (max) { const o = on(0.12, 0.088, -1); head(metal, setIn(new RoundedBoxGeometry(0.014, 0.0026, 0.0052, 2, 0.0008), o, -0.0006), accent!, at); }
      } else if (small) screw(0.62, 0.36, 0.0036); else screw(-0.04, max ? 0.84 : 0.78, max ? 0.0044 : 0.0034);
    } else { for (const [px, pz] of big ? [[-0.05, 0.84]] : [[0, 0.8]]) if (!small) head(metal, setIn(new THREE.CylinderGeometry(big ? 0.0075 : 0.0048, big ? 0.0075 : 0.0048, 0.0022, 28), on(px, pz, -1), 0.0005), SATIN, at); }
    // The neck: one short clean sleeve growing out of the heel of the crown, with a ring where the shaft goes in.
    const sit = shell.on(0, -zf, 1).p.y - 0.001, flare = (y: number, r: number): Ring => [sit + y, r, r]; gloss.add(loft([flare(-0.014, 0.0084), flare(-0.003, 0.0084), flare(0.002, 0.0082), flare(0.006, 0.0081), flare(0.011, 0.0075), flare(0.018, 0.0072), flare(big ? 0.034 : 0.028, 0.007)], lite ? 10 : 26).translate(0, -L, 0), base);
    const lip = -L + sit + (big ? 0.034 : 0.028); metal.add(new THREE.CylinderGeometry(0.0072, 0.0072, big ? 0.003 : 0.0016, lite ? 8 : 24), accent ?? STEEL, [0, lip, 0]); soft.add(new THREE.CylinderGeometry(0.0052, 0.007, 0.016, lite ? 8 : 20), DARK, [0, lip + 0.009, 0]);
  } else if (model && max && club.kind === 'putter') {
    // A mallet: a face bar in front, a dark body drawn out behind it, sight lines on top.
    const back = toCreasedNormals(new THREE.ExtrudeGeometry(eased(mallet(look.mallet)), { depth: 0.017, bevelEnabled: true, bevelThickness: 0.0022, bevelSize: 0.0018, bevelSegments: lite ? 1 : 4, curveSegments: lite ? 6 : 22 }), 0.7); level(back); back.rotateX(Math.PI / 2);
    head(gloss, back, body!, [0.03, 0.0215, 0.006]); lacquer = true; head(metal, new RoundedBoxGeometry(0.108, 0.0255, 0.0115, 3, 0.0022), look.plate, [0.03, 0.0135, 0.0005]); head(soft, new THREE.BoxGeometry(0.066, 0.015, 0.0005), shade(accent!, 0.75), [0.03, 0.0135, -0.0055]);
    const r = new THREE.Matrix4().makeRotationZ(tilt), v = (a: number, b: number, c: number) => new THREE.Vector3(a, b, c).applyMatrix4(r); badge.push(lay([back], v(0.03, 0.03, 0.04).add(new THREE.Vector3(0, -L, 0)), v(0.1, 0, 0), v(0, 0, -0.056), v(0, -1, 0), cellOf(model, 'putter'), 24, 16));
    // Two pale discs behind the ball, for lining it up.
    if (brand!.id === 'faraway') for (const z of [0.04, 0.073]) head(soft, new THREE.CylinderGeometry(0.0155, 0.0155, 0.0008, 32), PALE, [0.03, 0.0241, z]);
    bend(new THREE.Vector3(-0.012, 0.018, 0.006), STEEL);
    metal.add(new THREE.CylinderGeometry(0.0056, 0.006, 0.036, 14), STEEL, [0, -L + 0.081, 0]); soft.add(new THREE.CylinderGeometry(0.0052, 0.006, 0.014, 14), DARK, [0, -L + 0.106, 0]);
  } else if (club.kind === 'putter') {
    // A milled blade with a flange behind and a plumber's neck.
    // Cut from one bar: topline, a step down to the flange, and a shoulder at either end.
    const cut = (deep: number, high: number, long: number, x: number) => { const s = new THREE.Shape([[-0.0055, 0.0008], [-0.0055, 0.0258], [0.0027, 0.0258], [0.0036, high], [deep, high * 0.86], [deep, 0.003], [deep - 0.004, 0.0008]].map(([z, y]) => new THREE.Vector2(z, y))); head(metal, toCreasedNormals(new THREE.ExtrudeGeometry(s, { depth: long, bevelEnabled: true, bevelThickness: 0.0009, bevelSize: 0.0009, bevelSegments: lite ? 1 : 3 }), 0.5).translate(0, 0, -long / 2).rotateY(-Math.PI / 2).scale(-1, 1, 1).scale(-1, 1, 1), look.blade, [x, 0, 0]); };
    cut(0.0235, 0.0105, 0.084, 0.03); for (const q of [-1, 1]) cut(0.022, 0.0165, 0.0135, 0.03 + q * 0.0492);
    head(soft, new THREE.BoxGeometry(0.0016, 0.0006, 0.018), PALE, [0.03, 0.0108, 0.0145], [0.075, 0, 0]); head(soft, new THREE.BoxGeometry(0.07, 0.0165, 0.0005), model ? shade(accent!, 0.7) : [0.26, 0.265, 0.28], [0.03, 0.0133, -0.0064]);
    if (model) { const r = new THREE.Matrix4().makeRotationZ(tilt), v = (a: number, b: number, c: number) => new THREE.Vector3(a, b, c).applyMatrix4(r), wall = new THREE.PlaneGeometry(0.12, 0.03).applyMatrix4(new THREE.Matrix4().makeTranslation(0.03, 0.0135, 0.0046)).applyMatrix4(r).translate(0, -L, 0); badge.push(lay([wall], v(0.034, 0.0186, 0.05).add(new THREE.Vector3(0, -L, 0)), v(0.03, 0, 0), v(0, 0.0125, 0), v(0, 0, -1), cellOf(model, 'putter'), 2, 2)); head(soft, new THREE.BoxGeometry(0.0016, 0.0006, 0.0075), PALE, [0.03, 0.0267, -0.0014]); }
    if (brand && !lite) for (const q of [-1, 1]) head(metal, new THREE.CylinderGeometry(0.0034, 0.0034, 0.0012, 18), accent!, [0.03 + q * 0.043, 0.0006, 0.013]);
    if (look.neck === 0) { head(metal, new RoundedBoxGeometry(0.009, 0.042, 0.0085, 3, 0.0012), look.blade, [-0.0195, 0.041, 0.0065]); head(metal, new RoundedBoxGeometry(0.0125, 0.0095, 0.0165, 3, 0.0012), look.blade, [-0.0205, 0.0605, 0.0025]); }
    else {
      // One bend out of the heel, or a post straight into the middle of the head, both meeting the shaft where the plumber's neck does.
      bend(look.neck === 1 ? new THREE.Vector3(-0.017, 0.018, 0.0005) : new THREE.Vector3(0.012, 0.02, 0.0005), look.blade);
    }
    metal.add(new THREE.CylinderGeometry(0.0056, 0.006, 0.036, 14), look.blade, [0, -L + 0.081, 0]); soft.add(new THREE.CylinderGeometry(0.0052, 0.006, 0.014, 14), DARK, [0, -L + 0.106, 0]);
  } else {
    const wedge = club.kind === 'wedge', grow = (wedge ? 1.1 : 0.95 + (club.loft - 23) * 0.0035) * (model ? (max ? 1.04 : 0.96) : 1), a = club.loft * DEG, hollow = model ? max : !wedge;
    // One solid piece: a flat face, an eased edge, and a back that is thick along the sole and thin along the top line.
    const n = lite ? 22 : 132, o = outline((wedge ? 1.05 : 1) * look.toe, n).map((p) => p.multiplyScalar(grow)), tall = Math.max(...o.map((p) => p.y)), top = (0.0042 + (model && max ? 0.0008 : 0)) * 1, thick = (wedge ? 0.0125 : 0.0118) * look.sole * (model ? (max ? 1.16 : 0.84) : 1);
    const sm = (e0: number, e1: number, v: number) => { const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0))); return t * t * (3 - 2 * t); }, back = (y: number) => (hollow ? top + (thick - top) * (1 - sm(0, 0.8, y / tall)) ** 1.5 : top), flat = (l: THREE.Vector2[], z: (p: THREE.Vector2) => number) => l.map((p) => new THREE.Vector3(p.x, p.y, z(p)));
    const solid = [flat(inset(o, 0.0007), () => 0), flat(o, () => 0.0007), flat(o, (p) => back(p.y) - 0.0009), flat(inset(o, 0.0009), (p) => back(p.y))], floorZ = 0.0026, put = (g: THREE.BufferGeometry, to: Sculpt, c: RGB) => head(to, g, c, [0, 0, -0.0045], [a, 0, 0]), kind = accent && max ? look.floor : look.plate;
    if (hollow) {
      // The cavity: a rim all round, wide at the bottom, a clean wall, and a floor of its own colour.
      const r1 = inset(o, look.rim), hi = Math.max(...r1.map((p) => p.y)), raise = (p: THREE.Vector2, k = 1) => new THREE.Vector2(p.x, hi - (hi - p.y) * (1 - look.up * 0.8 * k)), lipL = r1.map((p) => raise(p)), wall = inset(lipL, 0.0011);
      put(stack([...solid, flat(lipL, (p) => back(p.y)), flat(wall, () => floorZ)], 0.6), metal, look.edge); put(new THREE.ShapeGeometry(new THREE.Shape(wall)).rotateY(0).translate(0, 0, floorZ + 0.00012), kind === look.floor && model ? soft : metal, model ? kind : SATIN);
      if (model) { const box = new THREE.Box2().setFromPoints(wall), c = box.getCenter(new THREE.Vector2()), wide = Math.min((box.max.x - box.min.x) * 0.7, (box.max.y - box.min.y) * 1.4); badge.push(card(wide, floorZ + 0.0004, c.x + 0.007 * grow, c.y - 0.0008 * grow, 0.1, cellOf(model, 'cavity'))); }
    } else {
      // A blade: solid, with the weight in a step behind the bottom half.
      const line = (x: number) => tall * (0.37 + (0.1 * x) / (0.077 * grow)), low = inset(o, 0.0016).map((p) => new THREE.Vector2(p.x, Math.min(p.y, line(p.x)))), heavy = thick * 0.74;
      put(stack([...solid.slice(0, 2), flat(o, () => top - 0.0008), flat(inset(o, 0.0008), () => top)], 0.6), metal, look.edge); put(stack([flat(low, () => 0.001), flat(low, () => heavy - 0.0011), flat(inset(low, 0.0005), () => heavy - 0.0003), flat(inset(low, 0.0014), () => heavy)], 0.75), metal, look.edge);
      if (model) badge.push(card(0.036 * grow, heavy + 0.00025, 0.036 * grow, tall * 0.2, 0, cellOf(model, 'cavity')));
    }
    put(new THREE.ShapeGeometry(new THREE.Shape(inset(o, 0.0008))).rotateY(Math.PI).scale(-1, 1, 1).translate(0, 0, -0.0001), metal, look.plate);
    for (const g of badge) g.rotateX(a).translate(0, 0, -0.0045).applyMatrix4(new THREE.Matrix4().makeRotationZ(tilt)).translate(0, -L, 0);
    if (!lite) for (let i = 0; i < (wedge ? 12 : 10); i++) { const y = (0.0055 + i * 0.0036) * grow, x0 = 0.0135 * grow + Math.max(0, i - 7) * 0.0068 * grow, x1 = 0.0585 * grow; if (x1 - x0 > 0.006) put(new THREE.BoxGeometry(x1 - x0, 0.0006, 0.0004).translate((x0 + x1) / 2, y, -0.0001), soft, [0.07, 0.07, 0.08]); }
    // The hosel flows out of the heel in one curve.
    const up = new THREE.Vector3(0, 1, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), -tilt), on = (y: number, z: number, x = 0) => new THREE.Vector3(x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a) - 0.0045);
    head(metal, neck(new THREE.CatmullRomCurve3([on(0.0115 * grow, 0.0034, -0.0045 * grow), on(0.02 * grow, 0.003, -0.0095 * grow), up.clone().multiplyScalar(0.037).setZ(0.0014), up.clone().multiplyScalar(0.05), up.clone().multiplyScalar(0.068)], false, 'centripetal'), !lite), look.edge, [0, 0, 0]);
    soft.add(new THREE.CylinderGeometry(0.0056, 0.0071, 0.02, 16), DARK, [0, -L + 0.077, 0]);
  }
  return { soft: soft.geometry(), metal: metal.geometry(), gloss: lacquer ? gloss.geometry() : null, badge: badge.length ? join(badge) : null };
}

function join(gs: THREE.BufferGeometry[]): THREE.BufferGeometry { const flat = gs.map((g) => (g.index ? g.toNonIndexed() : g)), out = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2]] as const) out.setAttribute(k, new THREE.Float32BufferAttribute(flat.flatMap((g) => [...g.attributes[k].array]), n)); return out; }

type Shapes = ReturnType<typeof build>;
/** The pieces of a club, made once. For one that stands in a bag only the head and the end of the shaft are there: `show` as fine as in the hand, `bag` simpler. */
export function club3d(id: ClubId, model?: Model, as: 'hand' | 'show' | 'bag' = 'hand', colours?: Paint): Shapes {
  const inked = colours && `${colours.grip ?? ''}/${colours.shaft ?? ''}`, key = `${id}${model?.id ?? ''}${as === 'hand' ? '' : as}${inked ?? ''}`; let g = cache.get(key); if (g) return g; lite = as === 'bag'; trim = as !== 'hand'; paint = colours; try { cache.set(key, (g = build(id, model))); } finally { lite = trim = false; paint = undefined; }
  // Trying on every colour there is should not fill the memory. One that is still in somebody's hands is simply sent to the graphics card again.
  if (inked) { painted.push(key); if (painted.length > 90) { const old = painted.shift()!, o = cache.get(old)!; cache.delete(old); for (const q of [o.soft, o.metal, o.gloss, o.badge]) q?.dispose(); } } return g;
}
const painted: string[] = [];
export const CLUB_MATERIALS = { soft: softMat, metal: metalMat, gloss: glossMat };

export class ClubModel extends THREE.Group {
  clubId: ClubId = '7I';
  private soft = new THREE.Mesh(undefined, softMat);
  private metal = new THREE.Mesh(undefined, metalMat);
  private gloss = new THREE.Mesh(undefined, glossMat);
  private badge: THREE.Mesh | null = null; private made = '';
  /** `kit` says whose clubs are in the bag. */
  constructor(shadows: boolean, private kit: Kit = {}, private paint?: Paint) {
    super();
    this.add(this.soft, this.metal, this.gloss);
    this.soft.castShadow = this.metal.castShadow = this.gloss.castShadow = shadows;
    this.set('7I');
  }
  get length() { return getClub(this.clubId).length; }
  set(id: ClubId, kit: Kit = this.kit, paint = this.paint) {
    this.kit = kit; this.paint = paint; const model = modelOf(kit[getClub(id).kind]), key = `${id}${model?.id ?? ''}${paint?.grip}${paint?.shaft}`; this.clubId = id; if (this.made === key) return; this.made = key;
    const g = club3d(id, model, 'hand', paint);
    this.soft.geometry = g.soft; this.metal.geometry = g.metal; this.gloss.visible = !!g.gloss; if (g.gloss) this.gloss.geometry = g.gloss;
    // The mesh for the lettering is only there for bags that have some.
    if (g.badge && !this.badge) { this.badge = new THREE.Mesh(g.badge); this.badge.receiveShadow = false; this.badge.frustumCulled = this.soft.frustumCulled; this.add(this.badge); } if (this.badge) { this.badge.visible = !!g.badge; if (g.badge) { this.badge.geometry = g.badge; this.badge.material = badges(model!.brand); } }
  }
}
