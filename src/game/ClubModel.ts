import * as THREE from 'three';
import { getClub, type Club, type ClubId } from '../../shared/clubs';
import { DEG } from '../../shared/math';
import { Sculpt, loft, rgb, shade, type RGB } from './body';

/**
 * Club local frame: origin at the butt of the grip, shaft along -Y to the sole at y = -length,
 * +X toward the toe, -Z out of the face toward the target.
 */
export const lieAngle = (c: Club) => (c.kind === 'putter' ? 70 : c.kind === 'driver' ? 56 : c.kind === 'wood' ? 57.5 : c.kind === 'iron' ? 61 : 63);

const STEEL: RGB = [0.55, 0.57, 0.6], DARK: RGB = [0.016, 0.018, 0.022], GOLD: RGB = [0.75, 0.5, 0.17];
const cache = new Map<ClubId, { soft: THREE.BufferGeometry; metal: THREE.BufferGeometry }>();
const softMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
const metalMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.24, metalness: 0.85, envMapIntensity: 1.25, clearcoat: 0.4 });

function build(id: ClubId) {
  const club = getClub(id), L = club.length;
  const soft = new Sculpt(), metal = new Sculpt();
  soft.add(loft([[0, 0.0135, 0.0135], [-0.004, 0.0142, 0.0142], [-0.14, 0.0125, 0.0125], [-0.265, 0.0098, 0.0098]], 14), DARK);
  for (let i = 0; i < 9; i++) soft.add(new THREE.TorusGeometry(0.0128 - i * 0.00028, 0.0006, 5, 14), [0.06, 0.06, 0.065], [0, -0.03 - i * 0.025, 0], [Math.PI / 2, 0, 0]);
  soft.add(new THREE.CylinderGeometry(0.0102, 0.0098, 0.012, 14), GOLD, [0, -0.27, 0]);
  const graphite = club.kind === 'driver' || club.kind === 'wood';
  const tip = L - 0.05;
  (graphite ? soft : metal).add(loft([[-0.265, 0.0074, 0.0074], [-tip, 0.0047, 0.0047]], 12), graphite ? [0.035, 0.06, 0.065] : STEEL);

  // Head pieces are authored with the sole flat, then tilted by the lie angle about the hosel.
  const tilt = -(90 - lieAngle(club)) * DEG;
  const head = (s: Sculpt, g: THREE.BufferGeometry, c: RGB, p: [number, number, number], r: [number, number, number] = [0, 0, 0], k: [number, number, number] = [1, 1, 1]) => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...k));
    g.applyMatrix4(m).applyMatrix4(new THREE.Matrix4().makeRotationZ(tilt)).translate(0, -L, 0);
    s.add(g, c);
  };
  soft.add(new THREE.CylinderGeometry(0.0068, 0.0078, 0.03, 12), DARK, [0, -L + 0.065, 0]);

  if (graphite) {
    const k = club.kind === 'driver' ? 1 : id === '3W' ? 0.78 : 0.72, h = club.kind === 'driver' ? 1 : 0.72;
    head(metal, new THREE.SphereGeometry(1, 30, 20), [0.02, 0.055, 0.05], [0.03 * k, 0.029 * h, 0.05 * k], [0, 0, 0], [0.062 * k, 0.029 * h, 0.056 * k]);
    head(metal, new THREE.SphereGeometry(1, 26, 14), STEEL, [0.03 * k, 0.03 * h, 0.012], [-club.loft * DEG, 0, 0], [0.052 * k, 0.026 * h, 0.014]);
    for (let i = -2; i <= 2; i++) head(soft, new THREE.BoxGeometry(0.03 * k, 0.0009, 0.001), DARK, [0.03 * k, (0.03 + i * 0.006) * h, -0.0025 + (0.03 + i * 0.006) * Math.sin(club.loft * DEG) * 0.2 - 0.0002], [-club.loft * DEG, 0, 0]);
    head(soft, new THREE.BoxGeometry(0.0022, 0.0012, 0.016), GOLD, [0.03 * k, 0.0575 * h, 0.035 * k], [-0.12, 0, 0]);
    head(metal, new THREE.CylinderGeometry(0.0072, 0.0085, 0.045, 12), DARK, [0.002, 0.045, 0.012], [0, 0, -tilt]);
  } else if (club.kind === 'putter') {
    head(metal, new THREE.BoxGeometry(0.112, 0.026, 0.017), [0.35, 0.37, 0.4], [0.028, 0.015, 0]);
    head(metal, new THREE.BoxGeometry(0.075, 0.012, 0.03), [0.02, 0.055, 0.05], [0.028, 0.009, 0.02]);
    head(soft, new THREE.BoxGeometry(0.0018, 0.0014, 0.028), [0.9, 0.9, 0.86], [0.028, 0.0158, 0.02]);
    head(metal, new THREE.CylinderGeometry(0.0055, 0.0055, 0.045, 10), STEEL, [-0.002, 0.04, 0]);
  } else {
    const grow = club.kind === 'wedge' ? 1.12 : 0.94 + (club.loft - 23) * 0.004;
    const s = new THREE.Shape();
    s.moveTo(-0.004, 0.004); s.quadraticCurveTo(0.03, -0.002, 0.062, 0.002); s.quadraticCurveTo(0.08, 0.008, 0.079, 0.03);
    s.quadraticCurveTo(0.078, 0.052, 0.066, 0.053); s.lineTo(0.006, 0.03); s.quadraticCurveTo(-0.006, 0.02, -0.004, 0.004);
    const blade = new THREE.ExtrudeGeometry(s, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.0025, bevelSegments: 3, curveSegments: 10 });
    head(metal, blade, STEEL, [0, 0, -0.004], [club.loft * DEG, 0, 0], [grow, grow, 1.1]);
    for (let i = 0; i < 7; i++) {
      const y = 0.008 + i * 0.0046, a = club.loft * DEG;
      head(soft, new THREE.BoxGeometry(0.044, 0.0007, 0.0008), [0.1, 0.1, 0.11], [0.036, y * Math.cos(a) * grow + 0.0074 * Math.sin(a), -0.0077 * Math.cos(a) + y * Math.sin(a) * grow - 0.004 * 0], [a, 0, 0]);
    }
    head(metal, new THREE.CylinderGeometry(0.0066, 0.0075, 0.06, 12), STEEL, [-0.004, 0.034, 0], [0, 0, -tilt]);
  }
  return { soft: soft.geometry(), metal: metal.geometry() };
}

export class ClubModel extends THREE.Group {
  clubId: ClubId = '7I';
  private soft = new THREE.Mesh(undefined, softMat);
  private metal = new THREE.Mesh(undefined, metalMat);
  constructor(shadows: boolean) {
    super();
    this.add(this.soft, this.metal);
    this.soft.castShadow = this.metal.castShadow = shadows;
    this.set('7I');
  }
  get length() { return getClub(this.clubId).length; }
  set(id: ClubId) {
    if (!cache.has(id)) cache.set(id, build(id));
    const g = cache.get(id)!;
    this.soft.geometry = g.soft; this.metal.geometry = g.metal;
    this.clubId = id;
  }
}

/** Two hands closed around the grip, in the club's frame. Lead hand gloved. */
export function buildHands(skin: string): THREE.BufferGeometry {
  const s = new Sculpt(), flesh = rgb(skin), glove: RGB = [0.82, 0.82, 0.79];
  const hand = (y: number, side: 1 | -1, c: RGB) => {
    // side: which way the back of the hand faces (-1 target, +1 away).
    s.add(new THREE.SphereGeometry(1, 16, 12), c, [-0.014, y, side * 0.017], [0, side * 0.3, 0.12], [0.030, 0.045, 0.019]);
    for (let i = 0; i < 4; i++) {
      const fy = y + 0.03 - i * 0.0205;
      const f = new THREE.TorusGeometry(0.0215, 0.0098 - i * 0.0005, 8, 14, Math.PI * 1.35);
      s.add(f, shade(c, 0.97 - (i % 2) * 0.05), [0, fy, 0], [Math.PI / 2, 0, side > 0 ? 1.2 : -2.2 + Math.PI * 0.0]);
      s.add(new THREE.SphereGeometry(0.0112, 8, 6), c, [0.013, fy, side * 0.019]);
    }
    s.add(new THREE.CapsuleGeometry(0.0095, 0.036, 4, 10), c, [0.012, y - 0.012, -side * 0.0165], [0.12 * side, 0, -0.15]);
    s.add(new THREE.CylinderGeometry(0.0255, 0.0235, 0.035, 14), c === flesh ? c : shade(c, 0.93), [-0.035, y + 0.042, side * 0.018], [0, 0, 0.7], [1, 1, 0.82]);
  };
  hand(-0.055, -1, glove);
  hand(-0.138, 1, flesh);
  return s.geometry();
}
/** Wrist positions in club space, matching buildHands. */
export const LEAD_WRIST = new THREE.Vector3(-0.045, 0.0, -0.018);
export const TRAIL_WRIST = new THREE.Vector3(-0.045, -0.084, 0.018);
