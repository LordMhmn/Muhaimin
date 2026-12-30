import * as THREE from 'three';
import { clamp, lerp } from '../../shared/math';
import { Sculpt, type RGB } from './body';
import { floorOf, here } from './here';

/** How far from its owner it may go, and how high, in metres. */
const REACH = 900, CEILING = 160;
const SHELL: RGB = [0.72, 0.73, 0.71], DARK: RGB = [0.028, 0.032, 0.034], TRIM: RGB = [0.03, 0.16, 0.1], GOLD: RGB = [0.6, 0.42, 0.12], GLASS: RGB = [0.01, 0.03, 0.05];
const ARMS = [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const;

/** Four arms, a gimbal under the nose, and lights to tell front from back. The nose is toward -z. */
function hull(): THREE.BufferGeometry {
  const s = new Sculpt();
  s.add(new THREE.SphereGeometry(1, 32, 18), SHELL, [0, 0.012, 0], [0, 0, 0], [0.052, 0.027, 0.108]).add(new THREE.SphereGeometry(1, 28, 14), DARK, [0, 0.001, 0.004], [0, 0, 0], [0.047, 0.026, 0.1]);
  s.add(new THREE.CapsuleGeometry(0.012, 0.085, 6, 16).rotateX(Math.PI / 2), TRIM, [0, 0.031, 0.018], [0, 0, 0], [1.5, 0.75, 1]).add(new THREE.TorusGeometry(0.0085, 0.0014, 8, 20).rotateX(Math.PI / 2), GOLD, [0, 0.0385, -0.03]);
  for (const [x, z] of ARMS) {
    const X = x * 0.128, Z = z * 0.122, turn = Math.atan2(X, Z), far = Math.hypot(X, Z);
    s.add(new THREE.CapsuleGeometry(0.0082, far - 0.045, 6, 14).rotateX(Math.PI / 2), SHELL, [X * 0.62, 0.012, Z * 0.62], [0, turn, 0], [1, 0.8, 0.86]);
    s.add(new THREE.CylinderGeometry(0.0135, 0.015, 0.024, 22), DARK, [X, 0.018, Z]).add(new THREE.CylinderGeometry(0.0142, 0.0142, 0.0035, 22), GOLD, [X, 0.0255, Z]).add(new THREE.CylinderGeometry(0.0045, 0.0055, 0.008, 12), SHELL, [X, 0.034, Z]);
    s.add(new THREE.CapsuleGeometry(0.0042, 0.034, 4, 10), DARK, [X, -0.014, Z]).add(new THREE.SphereGeometry(0.0055, 12, 8), z < 0 ? [0.95, 0.95, 0.9] : [0.9, 0.05, 0.03], [X * 1.05, 0.004, Z * 1.09]);
  }
  // The camera hangs in its cradle under the nose.
  s.add(new THREE.TorusGeometry(0.0235, 0.0032, 10, 24, Math.PI), DARK, [0, -0.016, -0.083]).add(new THREE.SphereGeometry(0.0165, 22, 16), DARK, [0, -0.019, -0.083]).add(new THREE.CylinderGeometry(0.0105, 0.0112, 0.013, 22).rotateX(Math.PI / 2), SHELL, [0, -0.019, -0.1]).add(new THREE.CylinderGeometry(0.0082, 0.0082, 0.001, 22).rotateX(Math.PI / 2), GLASS, [0, -0.019, -0.1068]);
  return s.geometry();
}

/**
 * The owner's own drone. It is flown by hand with the remote, and stays exactly where it is, filming, once the remote is put away.
 * Movements are eased at both ends, so that what it films is smooth.
 */
export class Flyer {
  readonly cam = new THREE.PerspectiveCamera(46, 16 / 9, 0.1, 9000);
  readonly group = new THREE.Group(); private props: THREE.InstancedMesh; private spin = 0;
  up = false; /** Keeps its lens on the owner. */ track = false;
  private to = new THREE.Vector3(); private v = new THREE.Vector3(); yaw = 0; private pitch = -0.12; private wantYaw = 0; private wantPitch = -0.12; private wantFov = 46; private tilt = new THREE.Vector2();

  constructor(parent: THREE.Object3D) {
    const body = new THREE.Mesh(hull(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.08 })); body.castShadow = true;
    // Turning too fast to see: a faint disc for each, with the blur of its blades.
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, a = g.createConicGradient(0, 64, 64); for (let i = 0; i <= 8; i++) a.addColorStop(i / 8, `rgba(24,28,28,${i % 4 === 0 ? 0.5 : i % 4 === 2 ? 0.08 : 0.2})`); g.fillStyle = a; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill();
    this.props = new THREE.InstancedMesh(new THREE.CircleGeometry(0.083, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, side: THREE.DoubleSide }), 4); this.props.frustumCulled = false;
    this.group.add(body, this.props); this.group.scale.setScalar(1.35); this.group.visible = false; parent.add(this.group);
  }
  /** Up from beside its owner, looking the way they look. */
  launch(x: number, z: number, yaw: number): void {
    this.up = true; this.track = false; this.v.set(0, 0, 0); this.cam.position.set(x + Math.sin(yaw) * 1.6, floorOf(x, z) + 1.5, z - Math.cos(yaw) * 1.6); this.to.copy(this.cam.position).setY(this.cam.position.y + 2.2);
    this.yaw = this.wantYaw = yaw; this.pitch = this.wantPitch = -0.12; this.wantFov = this.cam.fov = 46; this.lift = 1.4;
  }
  private lift = 0;
  land(): void { this.up = this.track = false; this.group.visible = false; }
  look(yaw: number, pitch: number): void { const k = this.cam.fov / 60; this.wantYaw += yaw * k; this.wantPitch = clamp(this.wantPitch + pitch * k, -1.55, 0.6); if (Math.abs(yaw) + Math.abs(pitch) > 0.004) this.track = false; }
  zoom(k: number): void { this.wantFov = clamp(this.wantFov / k, 9, 78); }
  get times() { return Math.tan(0.401) / Math.tan((this.cam.fov * Math.PI) / 360); }
  /** `x` right, `y` forward, `rise` up, each -1..1; nothing at all while the remote is away. `home` is where its owner is. */
  update(dt: number, stick: { x: number; y: number; rise: number; fast: boolean } | null, home: { x: number; z: number }, lens: THREE.Vector3): void {
    if (!this.up) return; const p = this.cam.position, s = stick ?? { x: 0, y: 0, rise: 0, fast: false }, max = s.fast ? 24 : 7.5, n = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const want = new THREE.Vector3((s.x * c + s.y * n) * max, s.rise * (s.fast ? 10 : 3.6), (s.x * n - s.y * c) * max); if (this.lift > 0) { this.lift -= dt; want.y += 1.5; }
    this.v.lerp(want, 1 - Math.exp(-dt * 2.6)); if (!stick && this.v.lengthSq() < 1e-5) this.v.set(0, 0, 0); p.addScaledVector(this.v, dt);
    const away = Math.hypot(p.x - home.x, p.z - home.z); if (stick && away > REACH) { p.x = home.x + ((p.x - home.x) * REACH) / away; p.z = home.z + ((p.z - home.z) * REACH) / away; }
    const floor = Math.max(floorOf(p.x, p.z), here.venue.surface(p.x, p.z) === 'water' ? here.venue.waterLevel(p.x, p.z) : -99); p.y = clamp(p.y, floor + 0.35, floor + CEILING);
    if (this.track) { this.wantYaw = Math.atan2(lens.x - p.x, p.z - lens.z); this.wantPitch = Math.atan2(lens.y - p.y, Math.hypot(lens.x - p.x, lens.z - p.z)); }
    const k = 1 - Math.exp(-dt * (this.track ? 4 : 9)); this.yaw += Math.atan2(Math.sin(this.wantYaw - this.yaw), Math.cos(this.wantYaw - this.yaw)) * k; this.pitch += (this.wantPitch - this.pitch) * k;
    const fov = lerp(this.cam.fov, this.wantFov, 1 - Math.exp(-dt * 7)); this.cam.fov = fov; this.cam.rotation.set(this.pitch, -this.yaw, 0, 'YXZ'); this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
    // The machine itself leans into the way it goes; its lens stays level.
    this.tilt.x = lerp(this.tilt.x, (this.v.x * n - this.v.z * c) * 0.022, 1 - Math.exp(-dt * 6)); this.tilt.y = lerp(this.tilt.y, (this.v.x * c + this.v.z * n) * 0.022, 1 - Math.exp(-dt * 6));
    const g = this.group; g.visible = true; g.position.copy(p); g.position.y += 0.03; g.rotation.set(-this.tilt.x, -this.yaw, -this.tilt.y, 'YXZ'); this.spin += dt * 31;
    ARMS.forEach(([x, z], i) => { M.makeRotationY(this.spin * (i % 3 ? 1 : -1)).setPosition(x * 0.128, 0.037, z * 0.122); this.props.setMatrixAt(i, M); }); this.props.instanceMatrix.needsUpdate = true;
  }
  /** The middle of what it looks at, for the crisp shadows. */
  focus(out: THREE.Vector3): THREE.Vector3 { const p = this.cam.position, d = this.cam.getWorldDirection(out), high = Math.max(1, p.y - floorOf(p.x, p.z)), far = Math.min(d.y < -0.05 ? high / -d.y : 24, 24); return out.multiplyScalar(far).add(p); }
}
const M = new THREE.Matrix4();
