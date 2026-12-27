import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { getClub, type Club, type ClubId } from '../../shared/clubs';
import { DEG } from '../../shared/math';
import { Sculpt, loft, type RGB } from './body';

/**
 * Club local frame: origin at the butt of the grip, shaft along -Y to the sole at y = -length,
 * +X toward the toe, -Z out of the face toward the target.
 */
export const lieAngle = (c: Club) => (c.kind === 'putter' ? 70 : c.kind === 'driver' ? 56 : c.kind === 'wood' ? 57.5 : c.kind === 'iron' ? 61 : 63);

const STEEL: RGB = [0.6, 0.61, 0.63], SATIN: RGB = [0.5, 0.51, 0.53], DARK: RGB = [0.014, 0.015, 0.017], GLOSS: RGB = [0.008, 0.009, 0.011];
const cache = new Map<ClubId, { soft: THREE.BufferGeometry; metal: THREE.BufferGeometry; gloss: THREE.BufferGeometry | null }>();
const softMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
/** Black lacquer for the crowns of the woods. */
const glossMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.1 });
const metalMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.24, metalness: 0.85, envMapIntensity: 1.25, clearcoat: 0.4 });

/** A wood's head: flat across the face, domed on top, shallow underneath and drawn back to a rounded tail. Sole at y = 0, face at z = 0. */
function woodHead(w: number, h: number, d: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 44, 30), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), back = z > 0, k = back ? z : 0, px = Math.sign(x) * Math.abs(x) ** 0.86 * w * (1 + 0.42 * k * (1 - k) - 0.06 * k * k) - 0.09 * w * k;
    p.setXYZ(i, px, y > 0 ? h * (0.4 + 0.6 * Math.abs(y) ** 0.92 * (1 - 0.42 * k * k)) : h * (0.4 - 0.4 * Math.abs(y) ** 0.55 * (1 - 0.35 * k * k)), back ? z * d : -0.0035 * (1 - (1 + z) ** 2));
  }
  g.computeVertexNormals(); return g;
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

function build(id: ClubId) {
  const club = getClub(id), L = club.length;
  const soft = new Sculpt(), metal = new Sculpt(), gloss = new Sculpt(); let lacquer = false;
  // Ribbed black grip with a bright cap at the butt, steel shaft, black ferrule.
  soft.add(loft([[0, 0.0135, 0.0135], [-0.004, 0.0142, 0.0142], [-0.14, 0.0125, 0.0125], [-0.265, 0.0098, 0.0098]], 16), DARK); metal.add(new THREE.CylinderGeometry(0.0105, 0.0122, 0.0035, 20), STEEL, [0, 0.0014, 0]);
  for (let i = 0; i < 13; i++) soft.add(new THREE.TorusGeometry(0.0129 - i * 0.00022, 0.00055, 5, 16), [0.05, 0.05, 0.054], [0, -0.03 - i * 0.0175, 0], [Math.PI / 2, 0, 0]);
  metal.add(loft([[-0.262, 0.0071, 0.0071], [-(L - (club.kind === 'putter' ? 0.07 : 0.05)), 0.0047, 0.0047]], 14), STEEL);
  if (club.kind !== 'putter') for (let i = 0; i < 9; i++) { const y = 0.34 + i * 0.045; if (y < L - 0.16) metal.add(new THREE.TorusGeometry(0.0069 - (y / L) * 0.0021, 0.00045, 4, 14), SATIN, [0, -y, 0], [Math.PI / 2, 0, 0]); } // the steps in a steel shaft

  // Head pieces are authored with the sole flat, then tilted by the lie angle about the hosel.
  const tilt = -(90 - lieAngle(club)) * DEG;
  const head = (s: Sculpt, g: THREE.BufferGeometry, c: RGB, p: [number, number, number], r: [number, number, number] = [0, 0, 0], k: [number, number, number] = [1, 1, 1]) => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...k));
    g.applyMatrix4(m).applyMatrix4(new THREE.Matrix4().makeRotationZ(tilt)).translate(0, -L, 0);
    s.add(g, c);
  };

  if (club.kind === 'driver' || club.kind === 'wood') {
    lacquer = true; const big = club.kind === 'driver', k = big ? 1 : id === '3W' ? 0.82 : 0.76, h = big ? 0.06 : 0.041, w = 0.0605 * k, x = 0.027 * k, zf = -0.0075, a = club.loft * DEG;
    head(gloss, woodHead(w, h, 0.098 * k), GLOSS, [x, 0, 0.002 + zf]);
    // Bright face standing a hair proud, so its edge shows as a silver line from above.
    head(metal, new THREE.SphereGeometry(1, 40, 16), STEEL, [x, h * 0.485, 0.0005 + zf], [a * 0.6, 0, 0], [w * 0.985, h * 0.47, 0.0055]);
    for (let i = -3; i <= 3; i++) if (big ? Math.abs(i) > 1 : true) for (const s of big ? [-1, 1] : [0]) head(soft, new THREE.BoxGeometry(big ? 0.024 : 0.034 * k, 0.0008, 0.0006), DARK, [x + s * 0.026, h * 0.485 + i * 0.0052, -0.0048 + zf + i * 0.0052 * a * 0.6], [a * 0.6, 0, 0]);
    head(metal, new THREE.BoxGeometry(0.046 * k, 0.0016, 0.03 * k), SATIN, [x, 0.0012, 0.055 * k]);
    // The neck runs up the shaft out of the heel, spreading into the crown.
    gloss.add(loft([[h * 0.3, 0.0125, 0.0105], [h * 0.75, 0.0112, 0.0096], [h * 0.75 + 0.014, 0.0082, 0.0082], [h * 0.75 + 0.036, 0.0069, 0.0069]], 18).translate(0, -L, 0), GLOSS); soft.add(new THREE.CylinderGeometry(0.0056, 0.007, 0.02, 14), DARK, [0, -L + h * 0.75 + 0.045, 0]);
  } else if (club.kind === 'putter') {
    // A milled blade with a flange behind and a plumber's neck.
    head(metal, new RoundedBoxGeometry(0.114, 0.0255, 0.0135, 3, 0.0022), STEEL, [0.03, 0.0135, 0.001]); head(metal, new RoundedBoxGeometry(0.108, 0.0105, 0.019, 3, 0.0022), STEEL, [0.03, 0.006, 0.016]);
    head(soft, new THREE.BoxGeometry(0.0016, 0.0006, 0.017), DARK, [0.03, 0.0114, 0.016]); head(soft, new THREE.BoxGeometry(0.07, 0.016, 0.0005), [0.26, 0.265, 0.28], [0.03, 0.0135, -0.0058]);
    head(metal, new RoundedBoxGeometry(0.0095, 0.043, 0.0095, 2, 0.0025), STEEL, [-0.0215, 0.044, 0.005]); head(metal, new RoundedBoxGeometry(0.0105, 0.0095, 0.0175, 2, 0.0025), STEEL, [-0.0215, 0.0615, 0.001]);
    metal.add(new THREE.CylinderGeometry(0.0056, 0.006, 0.036, 14), STEEL, [0, -L + 0.081, 0]); soft.add(new THREE.CylinderGeometry(0.0052, 0.006, 0.014, 14), DARK, [0, -L + 0.106, 0]);
  } else {
    const wedge = club.kind === 'wedge', grow = wedge ? 1.13 : 0.95 + (club.loft - 23) * 0.0035, a = club.loft * DEG, put = (z: number): [number, number, number] => [-0.012, 0, z];
    const plateG = new THREE.ExtrudeGeometry(blade(wedge ? 1.04 : 1), { depth: 0.0026, bevelEnabled: true, bevelThickness: 0.0018, bevelSize: 0.0016, bevelSegments: 3, curveSegments: 16 });
    head(metal, plateG, SATIN, put(-0.0045), [a, 0, 0], [grow * 1.12, grow, 1]);
    // Muscle: weight low behind the face, with a step and a polished rim round the cavity.
    const muscle = new THREE.Shape(); muscle.moveTo(0.004, 0.005); muscle.quadraticCurveTo(0.03, -0.001, 0.06, 0.002); muscle.quadraticCurveTo(0.078, 0.006, 0.0785, 0.022); muscle.bezierCurveTo(0.056, 0.026, 0.03, 0.02, 0.004, 0.018); muscle.closePath();
    head(metal, new THREE.ExtrudeGeometry(muscle, { depth: wedge ? 0.0035 : 0.0055, bevelEnabled: true, bevelThickness: 0.0022, bevelSize: 0.0018, bevelSegments: 4, curveSegments: 14 }), STEEL, put(-0.0005), [a, 0, 0], [grow * 1.12, grow, 1]);
    const outline = blade(wedge ? 1.04 : 1).getPoints(20).map((q) => new THREE.Vector3(q.x * 0.965 + 0.0014, q.y * 0.95 + 0.0012, 0));
    head(metal, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(outline, true), 90, 0.0016, 6), STEEL, put(0.0006), [a, 0, 0], [grow * 1.12, grow, 1]);
    for (let i = 0; i < 9; i++) { const y = (0.0065 + i * 0.0041) * grow, l = Math.min(0.047, 0.047 - Math.max(0, i - 6) * 0.004); head(soft, new THREE.BoxGeometry(l * grow, 0.00065, 0.0005), [0.09, 0.09, 0.1], [(0.036 + (i > 6 ? (i - 6) * 0.0022 : 0)) * grow * 1.12 - 0.012, y * Math.cos(a) + 0.0019 * Math.sin(a), -0.0045 + y * Math.sin(a) - 0.0019 * Math.cos(a)], [a, 0, 0]); }
    // The hosel flows out of the heel in one curve.
    const up = new THREE.Vector3(0, 1, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), -tilt), on = (y: number, z: number, x = 0) => new THREE.Vector3(x, y * Math.cos(a), y * Math.sin(a) + z);
    head(metal, neck(new THREE.CatmullRomCurve3([on(0.014 * grow, 0.0004, 0.004), on(0.021 * grow, 0.0006, -0.0062), up.clone().multiplyScalar(0.044).setZ(0.0012), up.clone().multiplyScalar(0.068)], false, 'centripetal')), SATIN, [0, 0, 0]);
    soft.add(new THREE.CylinderGeometry(0.0056, 0.0071, 0.02, 16), DARK, [0, -L + 0.077, 0]);
  }
  return { soft: soft.geometry(), metal: metal.geometry(), gloss: lacquer ? gloss.geometry() : null };
}

export class ClubModel extends THREE.Group {
  clubId: ClubId = '7I';
  private soft = new THREE.Mesh(undefined, softMat);
  private metal = new THREE.Mesh(undefined, metalMat);
  private gloss = new THREE.Mesh(undefined, glossMat);
  constructor(shadows: boolean) {
    super();
    this.add(this.soft, this.metal, this.gloss);
    this.soft.castShadow = this.metal.castShadow = this.gloss.castShadow = shadows;
    this.set('7I');
  }
  get length() { return getClub(this.clubId).length; }
  set(id: ClubId) {
    if (!cache.has(id)) cache.set(id, build(id));
    const g = cache.get(id)!;
    this.soft.geometry = g.soft; this.metal.geometry = g.metal; this.gloss.visible = !!g.gloss; if (g.gloss) this.gloss.geometry = g.gloss;
    this.clubId = id;
  }
}

