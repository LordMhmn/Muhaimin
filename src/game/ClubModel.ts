import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { getClub, type Club, type ClubId } from '../../shared/clubs';
import { DEG } from '../../shared/math';
import { brandOf, modelOf, type BrandId, type Kit, type Model } from '../../shared/gear';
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

/** What sets one maker's heads apart: the lines of the wood, the finish of the irons, the shape of the putters. */
interface Design {
  /** Corners of the wood seen from above (lower is squarer), how far it swells behind the face, how it narrows to the tail, and how long it is. */ square: number; swell: number; tail: number; long: number;
  /** Faces, and the polished edges and weight behind them. */ plate: RGB; edge: RGB; /** How high the iron stands at the toe, and where the weight behind it ends: heel, middle, toe. */ toe: number; weight: [number, number, number];
  mallet: number; /** Neck of the blade putter: 0 plumber's, 1 flowing, 2 straight in the middle. */ neck: number; blade: RGB;
}
const PALE: RGB = [0.78, 0.79, 0.81], CHROME: RGB = [0.72, 0.73, 0.75], GUN: RGB = [0.16, 0.165, 0.175], NIGHT: RGB = [0.035, 0.037, 0.043];
const DESIGN: Record<BrandId, Design> = {
  // A pale band behind the face, then carbon.
  tailor: { square: 0.86, swell: 0.42, tail: 0.06, long: 1, plate: SATIN, edge: STEEL, toe: 1, weight: [0.018, 0.02, 0.022], mallet: 1, neck: 1, blade: GUN },
  // Broad shoulders drawn back to a point.
  pong: { square: 0.72, swell: 0.3, tail: 0.3, long: 1.1, plate: GUN, edge: [0.3, 0.31, 0.33], toe: 1.04, weight: [0.03, 0.013, 0.031], mallet: 3, neck: 0, blade: NIGHT },
  // A small, plain pear.
  tight: { square: 0.98, swell: 0.5, tail: -0.04, long: 0.94, plate: CHROME, edge: PALE, toe: 0.97, weight: [0.015, 0.016, 0.017], mallet: 0, neck: 0, blade: CHROME },
  // Big and round, blue, with a gold hem.
  faraway: { square: 0.8, swell: 0.52, tail: 0, long: 1.06, plate: SATIN, edge: [0.55, 0.5, 0.4], toe: 1.02, weight: [0.021, 0.027, 0.02], mallet: 2, neck: 2, blade: [0.07, 0.1, 0.16] },
  // All angles, with scales down the sides.
  komodo: { square: 0.64, swell: 0.34, tail: 0.18, long: 1.03, plate: NIGHT, edge: [0.11, 0.11, 0.125], toe: 1.06, weight: [0.013, 0.027, 0.014], mallet: 4, neck: 1, blade: [0.05, 0.045, 0.06] },
  // Compact, polished, blue fading into silver.
  mizumi: { square: 0.92, swell: 0.4, tail: 0.02, long: 0.95, plate: CHROME, edge: [0.62, 0.68, 0.76], toe: 0.94, weight: [0.012, 0.014, 0.02], mallet: 5, neck: 1, blade: [0.5, 0.55, 0.62] },
};
const HOUSE: Design = { ...DESIGN.tailor, plate: SATIN, edge: STEEL, neck: 0, blade: STEEL };

/** A wood's head: flat across the face, domed on top, shallow underneath and drawn back to a rounded tail. Sole at y = 0, face at z = 0. */
function woodHead(w: number, h: number, d: number, g0: Design, cut: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, lite ? 22 : cut ? 64 : 44, lite ? 14 : cut ? 42 : 30), p = g.attributes.position, tone: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), back = z > 0, k = back ? z : 0, px = Math.sign(x) * Math.abs(x) ** g0.square * w * (1 + g0.swell * k * (1 - k) - g0.tail * k * k) - 0.09 * w * k;
    p.setXYZ(i, px, y > 0 ? h * (0.4 + 0.6 * Math.abs(y) ** 0.92 * (1 - 0.42 * k * k)) : h * (0.4 - 0.4 * Math.abs(y) ** 0.55 * (1 - 0.35 * k * k)), back ? z * d : -0.0035 * (1 - (1 + z) ** 2)); tone.push(Math.sign(x) * Math.abs(x) ** g0.square, y, z);
  }
  g.setAttribute('tone', new THREE.Float32BufferAttribute(tone, 3)); g.computeVertexNormals(); return g;
}
/** The upper (1) or lower (-1) half of a head as a sheet of its own, the picture laid over it as seen from that side: heel to toe across, face to tail down. */
function skinOf(shell: THREE.BufferGeometry, half: 1 | -1, c: { u: number; v: number; w: number; h: number }): THREE.BufferGeometry {
  const t = shell.attributes.tone.array, p = shell.attributes.position.array, n = shell.attributes.normal.array, ix = shell.index!.array, pos: number[] = [], nor: number[] = [], uv: number[] = [];
  for (let i = 0; i < ix.length; i += 3) { const q = [ix[i], ix[i + 1], ix[i + 2]]; if (q.some((j) => t[j * 3 + 1] * half < -0.02 || t[j * 3 + 2] < -0.05)) continue; for (const j of q) { const o = j * 3; for (let a = 0; a < 3; a++) { pos.push(p[o + a] + n[o + a] * 0.00025); nor.push(n[o + a]); } const u = (t[o] * 0.985 + 1) / 2, v = Math.min(0.985, Math.max(0.015, t[o + 2])); uv.push(c.u + u * c.w, c.v + (half > 0 ? 1 - v : v) * c.h); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g;
}
/** A hosel: round at the shaft, flattening into the blade at the other end. */
function neck(c: THREE.Curve<THREE.Vector3>): THREE.BufferGeometry {
  const n = 24, m = 18, g = new THREE.TubeGeometry(c, n, 1, m), p = g.attributes.position, q = new THREE.Vector3();
  for (let i = 0; i <= n; i++) { const o = c.getPointAt(i / n), k = Math.min(1, i / n / 0.62), s = k * k * (3 - 2 * k), wide = 0.0098 + (0.0069 - 0.0098) * s, thin = 0.0027 + (0.0069 - 0.0027) * s; for (let j = 0; j <= m; j++) { const v = i * (m + 1) + j; q.fromBufferAttribute(p, v).sub(o); p.setXYZ(v, o.x + q.x * wide, o.y + q.y * wide, o.z + q.z * thin); } }
  g.computeVertexNormals(); return g;
}
/** Outline of an iron's face, heel at the left, toe rounded and high. */
function blade(k = 1): THREE.Shape {
  const s = new THREE.Shape(); s.moveTo(0.001, 0.005); s.quadraticCurveTo(0.028, -0.0025, 0.06, 0.0015); s.quadraticCurveTo(0.0815, 0.006, 0.0815, 0.029); s.bezierCurveTo(0.0815, 0.05 * k, 0.074, 0.0565 * k, 0.064, 0.0545 * k); s.bezierCurveTo(0.044, 0.047 * k, 0.02, 0.0365, 0.002, 0.032); s.quadraticCurveTo(-0.003, 0.018, 0.001, 0.005); return s;
}

/** Seen from above, the back of a mallet: heel to toe along X, away from the target along Y. One shape for each brand. */
function mallet(kind: number): THREE.Shape {
  const s = new THREE.Shape(), w = 0.052;
  if (kind === 0) { s.moveTo(-w, 0); s.lineTo(w, 0); s.bezierCurveTo(w + 0.002, 0.03, w * 0.86, 0.074, 0, 0.076); s.bezierCurveTo(-w * 0.86, 0.074, -w - 0.002, 0.03, -w, 0); }
  else if (kind === 1) { s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w * 0.98, 0.016); s.quadraticCurveTo(w * 0.6, 0.03, w * 0.78, 0.074); s.lineTo(w * 0.4, 0.078); s.quadraticCurveTo(w * 0.3, 0.052, 0, 0.05); s.quadraticCurveTo(-w * 0.3, 0.052, -w * 0.4, 0.078); s.lineTo(-w * 0.78, 0.074); s.quadraticCurveTo(-w * 0.6, 0.03, -w * 0.98, 0.016); }
  else if (kind === 4) { s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w * 1.06, 0.022); s.lineTo(w * 0.62, 0.034); s.lineTo(w * 0.7, 0.056); s.lineTo(0, 0.086); s.lineTo(-w * 0.7, 0.056); s.lineTo(-w * 0.62, 0.034); s.lineTo(-w * 1.06, 0.022); }
  else if (kind === 5) { s.moveTo(-w, 0); s.lineTo(w, 0); s.bezierCurveTo(w * 1.02, 0.03, w * 0.5, 0.052, 0, 0.052); s.bezierCurveTo(-w * 0.5, 0.052, -w * 1.02, 0.03, -w, 0); }
  else if (kind === 2) { s.moveTo(-w, 0); s.lineTo(w, 0); s.quadraticCurveTo(w * 0.9, 0.022, w * 0.46, 0.028); s.quadraticCurveTo(w * 0.5, 0.082, 0, 0.094); s.quadraticCurveTo(-w * 0.5, 0.082, -w * 0.46, 0.028); s.quadraticCurveTo(-w * 0.9, 0.022, -w, 0); }
  else { s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w, 0.02); s.lineTo(w * 0.82, 0.07); s.lineTo(-w * 0.82, 0.07); s.lineTo(-w, 0.02); const h = new THREE.Path(); h.moveTo(-0.03, 0.05); h.lineTo(-0.027, 0.062); h.lineTo(0.027, 0.062); h.lineTo(0.03, 0.05); h.closePath(); s.holes.push(h); }
  s.closePath(); return s;
}
/** Set while clubs are made for a bag, where only their heads show and from a few steps away. */
let lite = false, trim = false;
function build(id: ClubId, model?: Model) {
  const club = getClub(id), L = club.length, brand = model && brandOf(model.brand), max = model?.cut !== 'tour', accent = model ? rgb(accentOf(model)) : null, body = brand ? shade(rgb(brand.body), max ? 1 : 0.55) : null, badge: THREE.BufferGeometry[] = [], look = brand ? DESIGN[brand.id] : HOUSE;
  const soft = new Sculpt(), metal = new Sculpt(), gloss = new Sculpt(); let lacquer = false;
  if (!trim) {
  // Ribbed black grip with a bright cap at the butt, steel shaft, black ferrule.
  soft.add(loft([[0, 0.0135, 0.0135], [-0.004, 0.0142, 0.0142], [-0.14, 0.0125, 0.0125], [-0.265, 0.0098, 0.0098]], 16), DARK); metal.add(new THREE.CylinderGeometry(0.0105, 0.0122, 0.0035, 20), accent ?? STEEL, [0, 0.0014, 0]);
  for (let i = 0; i < 13; i++) soft.add(new THREE.TorusGeometry(0.0129 - i * 0.00022, 0.00055, 5, 16), [0.05, 0.05, 0.054], [0, -0.03 - i * 0.0175, 0], [Math.PI / 2, 0, 0]);
  }
  const wooden = club.kind === 'driver' || club.kind === 'wood' || club.kind === 'hybrid'; (model && wooden ? soft : metal).add(loft([[trim ? -(L - 0.4) : -0.262, trim ? 0.0058 : 0.0071, trim ? 0.0058 : 0.0071], [-(L - (club.kind === 'putter' ? 0.07 : 0.05)), 0.0047, 0.0047]].slice(0) as Ring[], 14), model && wooden ? DARK : STEEL); if (accent && !trim) soft.add(new THREE.CylinderGeometry(0.0078, 0.0081, 0.003, 16), accent, [0, -0.268, 0]);
  if (!lite && club.kind !== 'putter' && !(model && wooden)) for (let i = 0; i < 9; i++) { const y = 0.34 + i * 0.045; if (y < L - 0.16 && (!trim || y > L - 0.38)) metal.add(new THREE.TorusGeometry(0.0069 - (y / L) * 0.0021, 0.00045, 4, 14), SATIN, [0, -y, 0], [Math.PI / 2, 0, 0]); } // the steps in a steel shaft

  // Head pieces are authored with the sole flat, then tilted by the lie angle about the hosel.
  const tilt = -(90 - lieAngle(club)) * DEG;
  const head = (s: Sculpt, g: THREE.BufferGeometry, c: RGB | null, p: [number, number, number], r: [number, number, number] = [0, 0, 0], k: [number, number, number] = [1, 1, 1]) => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...k));
    g.applyMatrix4(m).applyMatrix4(new THREE.Matrix4().makeRotationZ(tilt)).translate(0, -L, 0);
    s.add(g, c);
  };

  if (wooden) {
    lacquer = true; const big = club.kind === 'driver', small = club.kind === 'hybrid', k = (big ? 1 : small ? 0.68 : id === '3W' ? 0.82 : 0.76) * (model ? (max ? 1.03 : 0.95) : 1), h = big ? 0.06 : small ? 0.037 : 0.041, w = 0.0605 * k, x = 0.027 * k, zf = -0.0075, a = club.loft * DEG;
    const deep = 0.098 * k * (small ? 0.72 : 1) * (model && max ? 1.05 : 1) * look.long, shell = woodHead(w, h, deep, look, model ? 1 : 0), base = body ?? GLOSS;
    // The paintwork is the shell's own skin, top and bottom, with a picture on it.
    if (model) badge.push(skinOf(shell, 1, cellOf(model, 'crown')), skinOf(shell, -1, cellOf(model, 'sole'))); shell.deleteAttribute('tone'); const placed = (g: THREE.BufferGeometry) => g.translate(x, 0, 0.002 + zf).applyMatrix4(new THREE.Matrix4().makeRotationZ(tilt)).translate(0, -L, 0); badge.forEach(placed); head(gloss, shell, base, [x, 0, 0.002 + zf]);
    // Bright face standing a hair proud, so its edge shows as a silver line from above.
    head(metal, new THREE.SphereGeometry(1, 40, 16), STEEL, [x, h * 0.485, 0.0005 + zf], [a * 0.6, 0, 0], [w * 0.985, h * 0.47, 0.0055]);
    if (!lite) for (let i = -3; i <= 3; i++) if (big ? Math.abs(i) > 1 : true) for (const s of big ? [-1, 1] : [0]) head(soft, new THREE.BoxGeometry(big ? 0.024 : 0.034 * k, 0.0008, 0.0006), DARK, [x + s * 0.026, h * 0.485 + i * 0.0052, -0.0048 + zf + i * 0.0052 * a * 0.6], [a * 0.6, 0, 0]);
    if (model) {
      // A weight in the maker's colour, screwed into the sole: at the back to forgive, behind the face to shape.
      if (!lite) head(metal, new THREE.CylinderGeometry(0.0062 * k, 0.0062 * k, 0.003, 20), accent!, [x - 0.07 * w, h * 0.02 + 0.0012, deep * (max ? 0.84 : 0.16) + zf], [0.06, 0, 0]);
    } else head(metal, new THREE.BoxGeometry(0.046 * k, 0.0016, 0.03 * k), SATIN, [x, 0.0012, 0.055 * k * (small ? 0.8 : 1)]);
    // Fins along the front edge for one, a rail along the sole for another, open vents at the tail for a third.
    if (brand?.id === 'pong' && !lite) for (let i = -3; i <= 3; i++) if (i) head(gloss, new THREE.SphereGeometry(1, 10, 8), shade(base, 1.9), [x + i * w * 0.2, h * 0.93, deep * 0.12 + zf], [0, 0, 0], [0.0016, 0.0022, deep * 0.075]);
    if (brand?.id === 'tight') head(metal, new RoundedBoxGeometry(w * 1.25, 0.003, 0.006 * k, 2, 0.001), CHROME, [x, 0.0012, deep * 0.1 + zf]);
    if (brand?.id === 'komodo' && !lite) for (const q of [-1, 1]) head(soft, new RoundedBoxGeometry(0.004, h * 0.2, deep * 0.22, 2, 0.0015), accent!, [x + q * w * 0.92, h * 0.42, deep * 0.52 + zf], [0, -q * 0.62, 0]);
    // The neck runs up the shaft out of the heel, spreading into the crown.
    gloss.add(loft([[h * 0.3, 0.0125, 0.0105], [h * 0.75, 0.0112, 0.0096], [h * 0.75 + 0.014, 0.0082, 0.0082], [h * 0.75 + 0.036, 0.0069, 0.0069]], 18).translate(0, -L, 0), body ?? GLOSS); soft.add(new THREE.CylinderGeometry(0.0056, 0.007, 0.02, 14), DARK, [0, -L + h * 0.75 + 0.045, 0]);
  } else if (model && max && club.kind === 'putter') {
    // A mallet: a face bar in front, a dark body drawn out behind it, sight lines on top.
    const back = new THREE.ExtrudeGeometry(mallet(look.mallet), { depth: 0.017, bevelEnabled: true, bevelThickness: 0.0022, bevelSize: 0.0018, bevelSegments: lite ? 1 : 4, curveSegments: lite ? 6 : 22 }).rotateX(Math.PI / 2);
    head(gloss, back, body!, [0.03, 0.0215, 0.006]); lacquer = true; head(metal, new RoundedBoxGeometry(0.108, 0.0255, 0.0115, 3, 0.0022), look.plate, [0.03, 0.0135, 0.0005]); head(soft, new THREE.BoxGeometry(0.066, 0.015, 0.0005), shade(accent!, 0.75), [0.03, 0.0135, -0.0055]);
    const r = new THREE.Matrix4().makeRotationZ(tilt), v = (a: number, b: number, c: number) => new THREE.Vector3(a, b, c).applyMatrix4(r); badge.push(lay([back], v(0.03, 0.03, 0.04).add(new THREE.Vector3(0, -L, 0)), v(0.1, 0, 0), v(0, 0, -0.056), v(0, -1, 0), cellOf(model, 'putter'), 24, 16));
    // Two pale discs behind the ball, for lining it up.
    if (brand!.id === 'faraway') for (const z of [0.04, 0.073]) head(soft, new THREE.CylinderGeometry(0.0155, 0.0155, 0.0008, 32), PALE, [0.03, 0.0241, z]);
    head(metal, new RoundedBoxGeometry(0.0095, 0.036, 0.0095, 2, 0.0025), STEEL, [-0.0215, 0.0475, 0.005]); head(metal, new RoundedBoxGeometry(0.0105, 0.0095, 0.0175, 2, 0.0025), STEEL, [-0.0215, 0.0615, 0.001]);
    metal.add(new THREE.CylinderGeometry(0.0056, 0.006, 0.036, 14), STEEL, [0, -L + 0.081, 0]); soft.add(new THREE.CylinderGeometry(0.0052, 0.006, 0.014, 14), DARK, [0, -L + 0.106, 0]);
  } else if (club.kind === 'putter') {
    // A milled blade with a flange behind and a plumber's neck.
    head(metal, new RoundedBoxGeometry(0.114, 0.0255, 0.0135, 3, 0.0022), look.blade, [0.03, 0.0135, 0.001]); head(metal, new RoundedBoxGeometry(0.108, 0.0105, 0.019, 3, 0.0022), look.blade, [0.03, 0.006, 0.016]);
    head(soft, new THREE.BoxGeometry(0.0016, 0.0006, 0.017), DARK, [0.03, 0.0114, 0.016]); head(soft, new THREE.BoxGeometry(0.07, 0.016, 0.0005), [0.26, 0.265, 0.28], [0.03, 0.0135, -0.0058]);
    if (model) { const r = new THREE.Matrix4().makeRotationZ(tilt), v = (a: number, b: number, c: number) => new THREE.Vector3(a, b, c).applyMatrix4(r), wall = new THREE.PlaneGeometry(0.12, 0.03).applyMatrix4(new THREE.Matrix4().makeTranslation(0.03, 0.0135, 0.0078)).applyMatrix4(r).translate(0, -L, 0); badge.push(lay([wall], v(0.034, 0.0186, 0.05).add(new THREE.Vector3(0, -L, 0)), v(0.03, 0, 0), v(0, 0.0125, 0), v(0, 0, -1), cellOf(model, 'putter'), 2, 2)); head(soft, new THREE.BoxGeometry(0.036, 0.0006, 0.0022), accent!, [0.03, 0.0262, 0.001]); }
    if (brand && !lite) for (const q of [-1, 1]) head(metal, new THREE.CylinderGeometry(0.0034, 0.0034, 0.0012, 18), accent!, [0.03 + q * 0.043, 0.0006, 0.013]);
    if (look.neck === 0) { head(metal, new RoundedBoxGeometry(0.0095, 0.043, 0.0095, 2, 0.0025), look.blade, [-0.0215, 0.044, 0.005]); head(metal, new RoundedBoxGeometry(0.0105, 0.0095, 0.0175, 2, 0.0025), look.blade, [-0.0215, 0.0615, 0.001]); }
    else {
      // One bend out of the heel, or a post straight into the middle of the head, both meeting the shaft where the plumber's neck does.
      const up = new THREE.Vector3(0, 1, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), -tilt), foot = look.neck === 1 ? new THREE.Vector3(-0.019, 0.018, 0.004) : new THREE.Vector3(0.012, 0.02, 0.004);
      head(metal, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([foot, foot.clone().add(new THREE.Vector3(-0.002, 0.014, 0)), up.clone().multiplyScalar(0.056).setZ(0.001), up.clone().multiplyScalar(0.074)], false, 'centripetal'), 24, 0.0052, 12), look.blade, [0, 0, 0]);
    }
    metal.add(new THREE.CylinderGeometry(0.0056, 0.006, 0.036, 14), look.blade, [0, -L + 0.081, 0]); soft.add(new THREE.CylinderGeometry(0.0052, 0.006, 0.014, 14), DARK, [0, -L + 0.106, 0]);
  } else {
    const wedge = club.kind === 'wedge', grow = (wedge ? 1.13 : 0.95 + (club.loft - 23) * 0.0035) * (model ? (max ? 1.05 : 0.96) : 1), a = club.loft * DEG, put = (z: number): [number, number, number] => [-0.0085, 0, z];
    const plateG = new THREE.ExtrudeGeometry(blade((wedge ? 1.04 : 1) * look.toe), { depth: 0.0026, bevelEnabled: true, bevelThickness: 0.0018, bevelSize: 0.0016, bevelSegments: lite ? 1 : 3, curveSegments: lite ? 6 : 16 });
    head(metal, plateG, look.plate, put(-0.0045), [a, 0, 0], [grow * 1.12, grow, 1]);
    // Muscle: weight low behind the face, with a step and a polished rim round the cavity.
    const muscle = new THREE.Shape(); muscle.moveTo(0.004, 0.005); muscle.quadraticCurveTo(0.03, -0.001, 0.06, 0.002); muscle.quadraticCurveTo(0.078, 0.006, 0.0785, look.weight[2]); muscle.bezierCurveTo(0.056, look.weight[1] * 1.15, 0.03, look.weight[1], 0.004, look.weight[0]); muscle.closePath();
    const backing = new THREE.ExtrudeGeometry(muscle, { depth: (wedge ? 0.0035 : 0.0055) * (model ? (max ? 1.35 : 0.7) : 1), bevelEnabled: true, bevelThickness: 0.0022, bevelSize: 0.0018, bevelSegments: lite ? 1 : 4, curveSegments: lite ? 6 : 14 }); head(metal, backing, look.edge, put(-0.0005), [a, 0, 0], [grow * 1.12, grow, 1]);
    const outline = blade((wedge ? 1.04 : 1) * look.toe).getPoints(20).map((q) => new THREE.Vector3(q.x * 0.965 + 0.0014, q.y * 0.95 + 0.0012, 0));
    head(metal, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(outline, true), lite ? 26 : 90, 0.0016, lite ? 4 : 6), look.edge, put(0.0006), [a, 0, 0], [grow * 1.12, grow, 1]);
    if (model) {
      const r = new THREE.Matrix4().makeRotationZ(tilt), v = (p: THREE.Vector3) => p.applyMatrix4(r), n = new THREE.Vector3(0, -Math.sin(a), Math.cos(a)), u = new THREE.Vector3(0, Math.cos(a), Math.sin(a)), mid = new THREE.Vector3(0.0425 * grow * 1.12 - 0.0085, 0, 0).addScaledVector(u, 0.0265 * grow).addScaledVector(n, 0.004);
      badge.push(lay([plateG, backing], v(mid).add(new THREE.Vector3(0, -L, 0)), v(new THREE.Vector3(0.068 * grow * 1.12, 0, 0)), v(u.clone().multiplyScalar(0.036 * grow)), v(n.clone().negate()), cellOf(model, 'cavity'), lite ? 12 : 26, lite ? 8 : 16, 0.0004, lite ? 0.0018 : 0.0009));
    }
    if (!lite) for (let i = 0; i < 9; i++) { const y = (0.0065 + i * 0.0041) * grow, l = Math.min(0.047, 0.047 - Math.max(0, i - 6) * 0.004); head(soft, new THREE.BoxGeometry(l * grow, 0.00065, 0.0005), [0.09, 0.09, 0.1], [(0.036 + (i > 6 ? (i - 6) * 0.0022 : 0)) * grow * 1.12 - 0.0085, y * Math.cos(a) + 0.0019 * Math.sin(a), -0.0045 + y * Math.sin(a) - 0.0019 * Math.cos(a)], [a, 0, 0]); }
    // The hosel flows out of the heel in one curve.
    const up = new THREE.Vector3(0, 1, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), -tilt), on = (y: number, z: number, x = 0) => new THREE.Vector3(x, y * Math.cos(a), y * Math.sin(a) + z);
    head(metal, neck(new THREE.CatmullRomCurve3([on(0.014 * grow, 0.0004, 0.004), on(0.021 * grow, 0.0006, -0.0062), up.clone().multiplyScalar(0.044).setZ(0.0012), up.clone().multiplyScalar(0.068)], false, 'centripetal')), look.plate, [0, 0, 0]);
    soft.add(new THREE.CylinderGeometry(0.0056, 0.0071, 0.02, 16), DARK, [0, -L + 0.077, 0]);
  }
  return { soft: soft.geometry(), metal: metal.geometry(), gloss: lacquer ? gloss.geometry() : null, badge: badge.length ? join(badge) : null };
}

function join(gs: THREE.BufferGeometry[]): THREE.BufferGeometry { const flat = gs.map((g) => (g.index ? g.toNonIndexed() : g)), out = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2]] as const) out.setAttribute(k, new THREE.Float32BufferAttribute(flat.flatMap((g) => [...g.attributes[k].array]), n)); return out; }

type Shapes = ReturnType<typeof build>;
/** The pieces of a club, made once. For one that stands in a bag only the head and the end of the shaft are there: `show` as fine as in the hand, `bag` simpler. */
export function club3d(id: ClubId, model?: Model, as: 'hand' | 'show' | 'bag' = 'hand'): Shapes { const key = `${id}${model?.id ?? ''}${as === 'hand' ? '' : as}`; let g = cache.get(key); if (!g) { lite = as === 'bag'; trim = as !== 'hand'; try { cache.set(key, (g = build(id, model))); } finally { lite = trim = false; } } return g; }
export const CLUB_MATERIALS = { soft: softMat, metal: metalMat, gloss: glossMat };

export class ClubModel extends THREE.Group {
  clubId: ClubId = '7I';
  private soft = new THREE.Mesh(undefined, softMat);
  private metal = new THREE.Mesh(undefined, metalMat);
  private gloss = new THREE.Mesh(undefined, glossMat);
  private badge: THREE.Mesh | null = null; private made = '';
  /** `kit` says whose clubs are in the bag. */
  constructor(shadows: boolean, private kit: Kit = {}) {
    super();
    this.add(this.soft, this.metal, this.gloss);
    this.soft.castShadow = this.metal.castShadow = this.gloss.castShadow = shadows;
    this.set('7I');
  }
  get length() { return getClub(this.clubId).length; }
  set(id: ClubId, kit: Kit = this.kit) {
    this.kit = kit; const model = modelOf(kit[getClub(id).kind]), key = id + (model?.id ?? ''); this.clubId = id; if (this.made === key) return; this.made = key;
    const g = club3d(id, model);
    this.soft.geometry = g.soft; this.metal.geometry = g.metal; this.gloss.visible = !!g.gloss; if (g.gloss) this.gloss.geometry = g.gloss;
    // The mesh for the lettering is only there for bags that have some.
    if (g.badge && !this.badge) { this.badge = new THREE.Mesh(g.badge, badges()); this.badge.receiveShadow = false; this.badge.frustumCulled = this.soft.frustumCulled; this.add(this.badge); } if (this.badge) { this.badge.visible = !!g.badge; if (g.badge) this.badge.geometry = g.badge; }
  }
}
