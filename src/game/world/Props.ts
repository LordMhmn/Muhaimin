import { far, inYards } from '../../units';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm2, rng } from '../../../shared/math';
import { BAY_COUNT, BAY_SPACING, CABANAS, MARKER_DISTANCES, SIGN_X, TARGETS, bayPosition, groundHeight } from '../../../shared/range';
import { teeMarker } from './TeeMarkers';
import { canvas } from './textures';
import { paint } from './Vegetation';

type V = [number, number, number];

/** Accumulates simple solids into a single mesh, so all fixed scenery is one draw call. */
export class Solids {
  private parts: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, color: V | null, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): this {
    const n = g.index ? g.toNonIndexed() : g;
    n.deleteAttribute('uv');
    if (color) paint(n, color); // or it comes with colours of its own
    n.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
    this.parts.push(n);
    return this;
  }
  geometry(): THREE.BufferGeometry { return mergeGeometries(this.parts)!; }
}

export const WOOD: V = [0.25, 0.135, 0.065];
export const WOOD_DARK: V = [0.13, 0.07, 0.035], CREAM: V = [0.8, 0.75, 0.64], STONE: V = [0.52, 0.47, 0.39];
export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const cyl = (a: number, b: number, h: number, n = 10) => new THREE.CylinderGeometry(a, b, h, n);

function signTexture(distance: number): THREE.CanvasTexture {
  const [c, g] = canvas(512, 288);
  g.fillStyle = '#f5efe0'; g.fillRect(0, 0, 512, 288);
  g.fillStyle = '#12382f'; g.fillRect(12, 12, 488, 264);
  g.strokeStyle = '#d9b566'; g.lineWidth = 4; g.strokeRect(24, 24, 464, 240);
  g.fillStyle = '#fbf6ea'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.font = '600 190px "Barlow Condensed", "Arial Narrow", sans-serif';
  g.fillText(String(Math.round(far(distance))), 256, 190);
  g.fillStyle = '#e6c679'; g.font = '600 44px "Barlow Condensed", "Arial Narrow", sans-serif';
  g.fillText(inYards() ? 'Y A R D S' : 'M E T R E S', 256, 244);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function thatchedCabana(s: Solids, x: number, z: number, ry: number): void {
  const m = new THREE.Group(); m.position.set(x, groundHeight(x, z), z); m.rotation.y = ry; m.updateMatrix();
  const put = (g: THREE.BufferGeometry, c: V, px: number, py: number, pz: number, rx = 0, rY = 0, rz = 0) => {
    const n = (g.index ? g.toNonIndexed() : g).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(px, py, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, rY, rz)), new THREE.Vector3(1, 1, 1))).applyMatrix4(m.matrix);
    s.add(n, c);
  };
  put(box(5.6, 0.22, 4.2), STONE, 0, 0.05, 0);
  put(box(5.3, 0.06, 3.9), [0.34, 0.2, 0.105], 0, 0.19, 0);
  for (const px of [-2.4, 2.4]) for (const pz of [-1.7, 1.7]) put(cyl(0.09, 0.11, 2.7), WOOD, px, 1.5, pz);
  put(box(5.2, 0.14, 0.12), WOOD, 0, 2.8, -1.7); put(box(5.2, 0.14, 0.12), WOOD, 0, 2.8, 1.7);
  put(box(0.12, 0.14, 3.6), WOOD, -2.4, 2.8, 0); put(box(0.12, 0.14, 3.6), WOOD, 2.4, 2.8, 0);
  // Layered thatch: stacked, slightly ragged skirts read as straw at every distance.
  for (let i = 0; i < 7; i++) {
    const t = i / 7, w = 4.35 * (1 - t) + 0.12, shade = 0.72 + 0.32 * ((i * 37) % 10) / 10;
    const g = new THREE.CylinderGeometry(w * 0.8, w, 0.42, 26, 1, false);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) if (p.getY(k) < 0) p.setY(k, p.getY(k) - 0.09 * ((k * 7919) % 11) / 11);
    g.scale(0.92, 1, 0.72); g.computeVertexNormals();
    put(g, [0.44 * shade, 0.325 * shade, 0.17 * shade], 0, 2.92 + i * 0.27, 0);
  }
  // Bench with cushion, side table.
  put(box(2.6, 0.12, 0.7), WOOD, 0, 0.62, 1.2); put(box(2.6, 0.5, 0.08), WOOD, 0, 0.95, 1.52, -0.15);
  put(box(2.5, 0.12, 0.64), CREAM, 0, 0.73, 1.18);
  for (const px of [-1.15, 1.15]) put(box(0.1, 0.4, 0.6), WOOD_DARK, px, 0.4, 1.2);
  put(cyl(0.34, 0.34, 0.05, 18), WOOD, 1.75, 0.72, 0.2); put(cyl(0.05, 0.08, 0.5), WOOD_DARK, 1.75, 0.45, 0.2);
}

export interface Props { group: THREE.Group; flags: THREE.Mesh[] }

export function buildProps(): Props {
  const group = new THREE.Group();
  const s = new Solids();
  const r = rng(31);

  // Distance boards on timber posts, growing with range so each stays readable from the tee.
  for (const d of MARKER_DISTANCES) {
    const w = 2.4 + d * 0.026, h = w * 0.5625, x = SIGN_X[d], z = -d, y = groundHeight(x, z), lift = 0.7 + d * 0.004;
    for (const sx of [-1, 1]) s.add(box(0.12 + d * 0.0006, h + lift + 0.6, 0.12 + d * 0.0006), WOOD, x + sx * (w / 2 + 0.05), y + (h + lift) / 2, z);
    s.add(box(w + 0.1, h + 0.1, 0.09), WOOD_DARK, x, y + lift + h / 2, z - 0.06);
    const mat = new THREE.MeshStandardMaterial({ map: signTexture(d), roughness: 0.6, envMapIntensity: 0.6 });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); board.userData.sign = () => signTexture(d);
    board.position.set(x, y + lift + h / 2, z + 0.05 + d * 0.0012);
    group.add(board);
  }

  // Flags and cups.
  const flags: THREE.Mesh[] = [];
  for (const t of TARGETS) {
    const z = -t.d, y = groundHeight(t.x, z), k = 1 + t.d * 0.0035, h = t.stick;
    s.add(cyl(0.012 * k * 1.4, 0.016 * k * 1.4, h, 8), [0.85, 0.83, 0.72], t.x, y + h / 2, z);
    s.add(cyl(0.06, 0.06, 0.012, 16), [0.03, 0.03, 0.03], t.x, y + 0.004, z);
    const g = new THREE.PlaneGeometry(0.78 * k, 0.5 * k, 10, 1).translate(0.39 * k, 0, 0);
    const f = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: t.color, side: THREE.DoubleSide }));
    f.position.set(t.x, y + h - 0.27 * k, z);
    f.userData.base = Float32Array.from(g.attributes.position.array);
    f.userData.width = 0.78 * k;
    flags.push(f); group.add(f);
  }

  // Bays: turned-timber tee markers, a low rope line, ball pyramid tray, number post, bag stand.
  const balls: THREE.Vector3[] = [];
  for (let i = 0; i < BAY_COUNT; i++) {
    const { x } = bayPosition(i);
    for (const sx of [-1, 1]) s.add(teeMarker(0, CREAM, i * 2 + sx).scale(0.8, 0.8, 0.8), null, x + sx * 1.45, 0, -0.12);
    // Ball tray, in front of the ball and out of the swing.
    const tx = x + 1.12, tz = -1.0;
    s.add(box(0.5, 0.035, 0.5), WOOD, tx, 0.03, tz);
    for (const e of [-1, 1]) { s.add(box(0.5, 0.05, 0.03), WOOD_DARK, tx, 0.055, tz + e * 0.24); s.add(box(0.03, 0.05, 0.5), WOOD_DARK, tx + e * 0.24, 0.055, tz); }
    const sp = 0.0445;
    for (let l = 0; l < 6; l++) for (let a = 0; a < 6 - l; a++) for (let b = 0; b < 6 - l; b++) {
      balls.push(new THREE.Vector3(tx + (a - (5 - l) / 2) * sp, 0.069 + l * 0.0315, tz + (b - (5 - l) / 2) * sp));
    }
  }
  for (let i = 0; i <= BAY_COUNT; i++) {
    const x = (i - BAY_COUNT / 2) * BAY_SPACING;
    for (const z of [0.9, 4.2]) {
      s.add(cyl(0.028, 0.034, 0.46, 10), WOOD, x, 0.22, z);
      s.add(new THREE.SphereGeometry(0.038, 12, 8), CREAM, x, 0.46, z);
    }
    for (const [z0, z1] of [[0.9, 4.2]]) {
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x, 0.4, z0), new THREE.Vector3(x, 0.2, (z0 + z1) / 2), new THREE.Vector3(x, 0.4, z1));
      s.add(new THREE.TubeGeometry(curve, 12, 0.009, 6), [0.66, 0.58, 0.42]);
    }
  }
  const ballMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.02135, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, envMapIntensity: 0.6 }), balls.length);
  const m4 = new THREE.Matrix4();
  balls.forEach((p, i) => ballMesh.setMatrixAt(i, m4.makeTranslation(p.x, p.y, p.z)));
  ballMesh.receiveShadow = true;
  group.add(ballMesh);

  // Stepping-stone walk and cabanas behind the tee line.
  for (let x = -23; x <= 23; x += 1.15) s.add(cyl(0.48 + r() * 0.08, 0.5, 0.05, 9), [STONE[0] * (0.85 + r() * 0.3), STONE[1] * (0.85 + r() * 0.3), STONE[2] * (0.85 + r() * 0.3)], x, 0.012, 7.6 + Math.sin(x * 0.3) * 0.25, 0, r() * 3);
  for (const c of CABANAS) thatchedCabana(s, c.x, c.z, c.ry);

  const solids = new THREE.Mesh(s.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, envMapIntensity: 0.55 }));
  solids.castShadow = solids.receiveShadow = true;
  group.add(solids);
  group.add(islands());
  return { group, flags };
}

/** Hazy volcanic islands on the horizon. */
export function islands(): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  const defs: [number, number, number, number, number][] = [
    [-620, -1750, 420, 190, 1], [60, -2500, 620, 300, 2], [900, -2100, 520, 330, 3], [-1500, -1500, 480, 230, 4], [-1750, -500, 400, 150, 5],
  ];
  for (const [x, z, rad, h, seed] of defs) {
    const g = new THREE.PlaneGeometry(rad * 2, rad * 1.4, 56, 34).rotateX(-Math.PI / 2);
    const p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / rad, v = p.getZ(i) / (rad * 0.7), e = Math.max(0, 1 - Math.hypot(u, v));
      const ridge = 1 - Math.abs(fbm2(u * 2.4 + seed * 9, v * 2.4 + seed * 5, 5)) * 2.2;
      const y = Math.pow(e, 1.15) * h * (0.35 + 0.95 * Math.max(0, ridge));
      p.setY(i, y - 6);
      const sandy = y < 7 ? 1 : 0;
      col.set(sandy ? [0.6, 0.54, 0.4] : [0.03 + 0.045 * ridge, 0.075 + 0.06 * ridge, 0.03], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    g.translate(x, -16, z);
    parts.push(g);
  }
  return new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshLambertMaterial({ vertexColors: true }));
}

/** `to` is the way the wind blows, in radians clockwise from -z; `force` 0 for a limp flag to 1 for one standing straight out. */
export function waveFlags(flags: THREE.Mesh[], t: number, to = 1.8, force = 0.55, eye?: THREE.Vector3): void {
  const hang = 1 - force, beat = 3.5 + force * 5;
  for (const f of flags) {
    if (eye && Math.hypot(eye.x - f.position.x, eye.z - f.position.z) > 220) continue; // a dot at most from here
    const p = (f.geometry as THREE.BufferGeometry).attributes.position as THREE.BufferAttribute, base = f.userData.base as Float32Array, w = f.userData.width as number;
    for (let i = 0; i < p.count; i++) {
      const x = base[i * 3], k = x / w;
      p.setX(i, x * (1 - 0.55 * hang * hang)); p.setZ(i, Math.sin(k * 7 - t * beat + f.position.x) * (0.06 + 0.05 * force) * w * k);
      p.setY(i, base[i * 3 + 1] - k * (0.08 + 0.95 * hang * hang) * w + Math.sin(k * 5 - t * (beat - 1)) * 0.025 * w * k);
    }
    p.needsUpdate = true;
    f.rotation.y = Math.PI / 2 - to + Math.sin(t * 0.4 + f.position.z) * 0.12;
  }
}
