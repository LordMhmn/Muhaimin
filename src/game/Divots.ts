import * as THREE from 'three';
import type { ClubKind } from '../../shared/clubs';
import { floorOf as groundHeight } from './here';
import { clamp, lerp, rng, type Vec3 } from '../../shared/math';

const STRIPS = 10, CRUMBS = 120, SCARS = 48;
const FADE_AFTER = 45;

/** How much turf each kind of club takes from a clean, full strike. 0 leaves the grass alone. */
export function divotSize(kind: ClubKind, tee: number, power: number): number {
  if (kind === 'putter' || kind === 'driver' || tee > 0.03 || power < 0.3) return 0;
  const full = kind === 'wedge' ? 1.12 : kind === 'iron' ? 1 : 0.5; // woods only brush the grass
  return full * lerp(0.5, 1, clamp((power - 0.3) / 0.6, 0, 1));
}

interface Strip { mesh: THREE.Mesh; vel: THREE.Vector3; axis: THREE.Vector3; spin: number; curl: number; age: number; state: 'off' | 'air' | 'rest' }
interface Crumb { pos: THREE.Vector3; vel: THREE.Vector3; rot: THREE.Euler; size: number; age: number; on: boolean; still: boolean }

/** Turf that peels off the ground on iron and wedge strikes, tumbles away, and stays where it lands. */
export class Divots {
  private strips: Strip[] = []; private nextStrip = 0;
  private crumbs: Crumb[] = []; private nextCrumb = 0; private crumbMesh: THREE.InstancedMesh;
  private scars: THREE.InstancedMesh; private scarCount = 0;
  private busy = false;
  private o = new THREE.Object3D(); private q = new THREE.Quaternion();

  constructor(scene: THREE.Object3D) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, envMapIntensity: 0.5 });
    const shapes = [1, 2, 3].map(turfStrip);
    for (let i = 0; i < STRIPS; i++) {
      const mesh = new THREE.Mesh(shapes[i % shapes.length], mat);
      mesh.castShadow = mesh.receiveShadow = true; mesh.visible = false; mesh.updateMorphTargets(); scene.add(mesh);
      this.strips.push({ mesh, vel: new THREE.Vector3(), axis: new THREE.Vector3(), spin: 0, curl: 0, age: 0, state: 'off' });
    }
    this.crumbMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.4 }), CRUMBS);
    this.crumbMesh.frustumCulled = false; this.crumbMesh.castShadow = true;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0), c = new THREE.Color();
    for (let i = 0; i < CRUMBS; i++) {
      this.crumbs.push({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), rot: new THREE.Euler(), size: 0, age: 0, on: false, still: true });
      this.crumbMesh.setMatrixAt(i, zero);
      this.crumbMesh.setColorAt(i, i % 3 ? c.setRGB(0.075, 0.044, 0.022) : c.setRGB(0.05, 0.12, 0.022));
    }
    const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.scars = new THREE.InstancedMesh(plane, new THREE.MeshStandardMaterial({ map: scarTexture(), transparent: true, depthWrite: false, roughness: 1, envMapIntensity: 0.4, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), SCARS);
    this.scars.count = 0; this.scars.frustumCulled = false; this.scars.receiveShadow = true; this.scars.renderOrder = 1;
    scene.add(this.crumbMesh, this.scars);
  }

  get scarTotal() { return Math.min(this.scarCount, SCARS); }
  get flying() { return this.strips.filter((s) => s.state === 'air').length; }

  /** `at` is the ball and `dir` the line the clubhead travels, not the aim, so the scar shows the swing path. The club meets the ground just after it. Returns the scar so the grass there can be cut away. */
  take(at: Vec3, dir: [number, number], size: number, power: number): { x: number; z: number; length: number; width: number } {
    this.marks = this.marks.filter((k) => k.i !== this.scarCount % SCARS);
    const [dx, dz] = dir, L = 0.23 * size, W = 0.056 * (0.75 + 0.25 * size);
    // Practice swings never take exactly the same turf twice.
    const off = (Math.random() - 0.5) * 0.02, on = 0.075 + Math.random() * 0.035;
    const x = at.x + dx * on - dz * off, z = at.z + dz * on + dx * off, y = groundHeight(x, z), yaw = Math.atan2(-dx, -dz);
    const { o } = this;
    o.position.set(x, y + 0.0035 + (this.scarCount % 7) * 0.0002, z); o.rotation.set(0, yaw, 0); o.scale.set(W * 1.5, 1, L * 1.25); o.updateMatrix();
    this.scars.setMatrixAt(this.scarCount++ % SCARS, o.matrix); this.scars.count = this.scarTotal; this.scars.instanceMatrix.needsUpdate = true;

    if (size > 0.4) {
      const s = this.strips[this.nextStrip++ % STRIPS];
      s.state = 'air'; s.age = 0; s.curl = 0;
      s.mesh.visible = true; s.mesh.position.set(x + dx * 0.05, y + 0.02, z + dz * 0.05); s.mesh.rotation.set(0.35, yaw, 0, 'YXZ');
      s.mesh.scale.setScalar(size * (0.9 + Math.random() * 0.2));
      const v = lerp(3, 6.6, power) * (0.85 + Math.random() * 0.3), side = (Math.random() - 0.5) * 0.9;
      s.vel.set(dx * v - dz * side, 2.3 + power * 1.7 + Math.random() * 0.5, dz * v + dx * side);
      s.axis.set(-dz, 0.25 * (Math.random() - 0.5), dx).normalize().negate(); s.spin = 9 + Math.random() * 7;
    }
    const n = Math.round(10 + 16 * size);
    for (let i = 0; i < n; i++) {
      const c = this.crumbs[this.nextCrumb++ % CRUMBS], v = (0.8 + Math.random() * 4.2) * (0.4 + power * 0.6), side = (Math.random() - 0.5) * 1.6;
      c.on = true; c.still = false; c.age = 0; c.size = (0.0022 + Math.random() ** 2 * 0.0065) * (0.7 + size * 0.4);
      c.pos.set(x + (Math.random() - 0.5) * 0.04 + dx * Math.random() * L * 0.5, y + 0.01, z + (Math.random() - 0.5) * 0.04 + dz * Math.random() * L * 0.5);
      c.vel.set(dx * v - dz * side, 0.8 + Math.random() * 3, dz * v + dx * side); c.rot.set(Math.random() * 6, Math.random() * 6, 0);
    }
    this.busy = true;
    return { x, z, length: L, width: W };
  }

  private marks: { i: number; m: THREE.Matrix4; left: number }[] = [];
  /** A dent beaten into the grass, which grows out again after a while. */
  dent(at: Vec3, dir: [number, number]): void { const i = this.scarCount % SCARS, on = (Math.random() - 0.5) * 0.24 - 0.09, off = (Math.random() - 0.5) * 0.3; this.take({ x: at.x + dir[0] * on - dir[1] * off, y: at.y, z: at.z + dir[1] * on + dir[0] * off }, dir, 0.36, 0.3); const m = new THREE.Matrix4(); this.scars.getMatrixAt(i, m); m.scale(new THREE.Vector3(1.7, 1, 1.9)); this.scars.setMatrixAt(i, m); this.marks = this.marks.filter((k) => k.i !== i); this.marks.push({ i, m, left: 40 }); }
  private mend(dt: number): void {
    if (!this.marks.length) return; const k = new THREE.Matrix4();
    for (const d of this.marks) { d.left -= dt; if (d.left > 5) continue; const s = Math.max(0, d.left / 5); this.scars.setMatrixAt(d.i, k.copy(d.m).scale(new THREE.Vector3(s, 1, s))); this.scars.instanceMatrix.needsUpdate = true; } this.marks = this.marks.filter((d) => d.left > 0);
  }
  update(dt: number): void {
    this.mend(dt); if (!this.busy) return;
    this.busy = false;
    const step = Math.min(dt, 0.05), slow = Math.exp(-0.55 * step);
    for (const s of this.strips) {
      if (s.state === 'off') continue;
      s.age += dt; this.busy = true;
      const m = s.mesh;
      s.curl += (1 - s.curl) * (1 - Math.exp(-dt * 16));
      m.morphTargetInfluences![0] = s.curl;
      if (s.state === 'air') {
        s.vel.y -= 9.81 * step; s.vel.multiplyScalar(slow); m.position.addScaledVector(s.vel, step);
        m.quaternion.premultiply(this.q.setFromAxisAngle(s.axis, s.spin * step));
        const floor = groundHeight(m.position.x, m.position.z) + 0.018;
        if (m.position.y < floor) {
          m.position.y = floor;
          if (s.vel.y < -1.1) { s.vel.set(s.vel.x * 0.42, -s.vel.y * 0.2, s.vel.z * 0.42); s.spin *= 0.35; } else s.state = 'rest';
        }
      } else if (s.age > FADE_AFTER) { // the ground crew tidies up
        m.scale.multiplyScalar(Math.exp(-dt * 3));
        if (m.scale.x < 0.03) { s.state = 'off'; m.visible = false; }
      }
    }
    let moved = false;
    this.crumbs.forEach((c, i) => {
      if (!c.on) return;
      c.age += dt; this.busy = true;
      if (c.still && c.age < FADE_AFTER) return;
      if (!c.still) {
        c.vel.y -= 9.81 * step; c.vel.multiplyScalar(Math.exp(-1.4 * step)); c.pos.addScaledVector(c.vel, step); c.rot.x += step * 14; c.rot.y += step * 9;
        const floor = groundHeight(c.pos.x, c.pos.z) + c.size * 0.5;
        if (c.pos.y < floor) { c.pos.y = floor; c.still = true; }
      } else c.on = false;
      this.o.position.copy(c.pos); this.o.rotation.copy(c.rot); this.o.scale.set(c.size, c.size * 0.7, c.size * 1.3).multiplyScalar(c.on ? 1 : 0); this.o.updateMatrix();
      this.crumbMesh.setMatrixAt(i, this.o.matrix); moved = true;
    });
    if (moved) this.crumbMesh.instanceMatrix.needsUpdate = true;
  }
}

/** A ragged tongue of turf: grass on top, soil and roots beneath, with a morph target that curls it up. */
function turfStrip(seed: number): THREE.BufferGeometry {
  const r = rng(seed * 977), N = 14, M = 5, L = 0.16, W = 0.052, T = 0.011;
  const flat: number[] = [], curl: number[] = [], col: number[] = [], idx: number[] = [];
  const edge = Array.from({ length: N + 1 }, () => [0.72 + r() * 0.42, 0.72 + r() * 0.42]);
  const bump = Array.from({ length: (N + 1) * (M + 1) * 2 }, () => r());
  const total = 1.9 + r() * 0.5, R = L / total;
  for (let layer = 0; layer < 2; layer++) for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) {
    const u = i / N, k = j / M * 2 - 1, taper = Math.pow(Math.sin(Math.PI * clamp(u * 0.94 + 0.04, 0, 1)), 0.45), b = bump[(i * (M + 1) + j) + layer * (N + 1) * (M + 1)];
    const x = k * (W / 2) * edge[i][k < 0 ? 0 : 1] * taper, thick = layer ? -T * (0.45 + b * 0.9) * taper * (1 - 0.6 * k * k) : 0.002 + b * 0.0045;
    const z = (0.5 - u) * L, a = (u - 0.5) * total;
    flat.push(x, thick, z);
    // Curls soil-side in, like a wood shaving.
    curl.push(x, Math.cos(a) * (R + thick) - R * 0.8, -Math.sin(a) * (R + thick));
    const g = 0.7 + b * 0.6;
    if (layer) col.push(0.085 * g, 0.05 * g, 0.026 * g); else col.push(0.07 * g, 0.165 * g, 0.03 * g);
  }
  const row = M + 1, off = (N + 1) * row;
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
    const a = i * row + j, b = a + 1, c = a + row, d = c + 1;
    idx.push(a, b, c, b, d, c, off + a, off + c, off + b, off + b, off + c, off + d);
  }
  const wall = (a: number, b: number) => idx.push(a, off + a, b, b, off + a, off + b);
  for (let i = 0; i < N; i++) { wall(i * row, (i + 1) * row); wall((i + 1) * row + M, i * row + M); }
  for (let j = 0; j < M; j++) { wall(j + 1, j); wall(N * row + j, N * row + j + 1); }
  const build = (p: number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
  const g = build(flat), c = build(curl);
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.morphAttributes.position = [c.attributes.position]; g.morphAttributes.normal = [c.attributes.normal];
  return g;
}

/** Bare soil with a torn edge. The club enters at the bottom of the image and exits at the top. */
function scarTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const g = c.getContext('2d')!, r = rng(4711);
  const outline = (grow: number) => {
    g.beginPath();
    for (let i = 0; i <= 60; i++) {
      const a = (i / 60) * Math.PI * 2, n = Math.sin(a * 7 + 1) * 2.6 + Math.sin(a * 13) * 1.8 + (r() - 0.5) * 3;
      const px = Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.55), py = Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 0.7);
      g.lineTo(64 + px * (40 + n + grow), 128 + py * (104 + n + grow));
    }
    g.closePath();
  };
  g.filter = 'blur(2px)'; g.fillStyle = 'rgba(38,58,16,.55)'; outline(7); g.fill(); g.filter = 'none';
  g.fillStyle = '#4b3a26'; outline(0); g.fill();
  g.save(); g.clip();
  for (let i = 0; i < 900; i++) { const v = r(); g.fillStyle = v < 0.4 ? 'rgba(40,30,19,.5)' : v < 0.8 ? 'rgba(112,90,62,.45)' : 'rgba(92,106,46,.45)'; g.fillRect(r() * 128, r() * 256, 1 + r() * 4, 2 + r() * 7); }
  // Depth: the near lip and one side sit in shade.
  g.lineWidth = 15; g.strokeStyle = 'rgba(18,14,8,.42)'; outline(3); g.stroke();
  g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
