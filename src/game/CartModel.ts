import * as THREE from 'three';
import type { CartPose } from '../../shared/cart';
import { floorAt } from '../../shared/walk';
import { here } from './here';
import { Sculpt, shade, type RGB } from './body';

const paintMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.18, envMapIntensity: 0.9 });
const softMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, envMapIntensity: 0.6 });
const glassMat = new THREE.MeshStandardMaterial({ color: 0xcfe4ea, transparent: true, opacity: 0.16, roughness: 0.06, envMapIntensity: 1.3, side: THREE.DoubleSide, depthWrite: false });
const RUBBER: RGB = [0.022, 0.022, 0.024], STEEL: RGB = [0.5, 0.51, 0.53], SEAT: RGB = [0.62, 0.53, 0.39], BLACK: RGB = [0.03, 0.032, 0.035], IVORY: RGB = [0.8, 0.77, 0.69];
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

/** Rounded slab: a side profile (z forward is -, y up) pushed across the width. */
function slab(pts: [number, number][], width: number, bevel = 0.03): THREE.BufferGeometry {
  const s = new THREE.Shape(); pts.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y))); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 6 }); g.translate(0, 0, -(width - bevel * 2) / 2); g.rotateY(-Math.PI / 2); return g;
}
const tube = (a: [number, number, number], b: [number, number, number], r: number) => new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(...a), new THREE.Vector3(...b)), 1, r, 8);

let parts: { soft: THREE.BufferGeometry; wheel: THREE.BufferGeometry; wheelMetal: THREE.BufferGeometry; helm: THREE.BufferGeometry } | null = null;
const bodies = new Map<string, THREE.BufferGeometry>();
function fixed() {
  if (parts) return parts;
  const soft = new Sculpt();
  // Seat, back rest, floor, dash, bumpers, roof posts.
  soft.add(slab([[-0.02, 0.62], [0.5, 0.6], [0.52, 0.72], [-0.02, 0.76]], 1.12, 0.045), SEAT).add(slab([[0.44, 0.78], [0.56, 0.76], [0.68, 1.16], [0.58, 1.18]], 1.12, 0.045), SEAT);
  soft.add(box(1.04, 0.03, 0.78), BLACK, [0, 0.315, -0.42]).add(box(1.12, 0.1, 0.09), BLACK, [0, 0.36, -1.27]).add(box(1.12, 0.1, 0.08), BLACK, [0, 0.4, 1.17]);
  soft.add(slab([[-0.86, 0.8], [-0.66, 0.78], [-0.68, 0.92], [-0.84, 0.96]], 1.06, 0.02), BLACK);
  for (const x of [-0.53, 0.53]) soft.add(tube([x, 0.86, -0.84], [x, 1.84, -0.55], 0.017), BLACK).add(tube([x, 0.78, 0.62], [x, 1.84, 0.72], 0.017), BLACK).add(tube([x, 0.76, 0.16], [x, 0.9, 0.24], 0.014), BLACK);
  // The bag well with two bags of clubs strapped on the back.
  soft.add(box(1.0, 0.05, 0.34), BLACK, [0, 0.52, 0.98]).add(tube([-0.5, 1.02, 1.05], [0.5, 1.02, 1.05], 0.016), BLACK);
  for (const [x, c] of [[-0.25, [0.05, 0.16, 0.13]], [0.25, [0.4, 0.33, 0.22]]] as [number, RGB][]) {
    soft.add(new THREE.CylinderGeometry(0.135, 0.12, 0.78, 16), c, [x, 0.94, 0.98], [0.12, 0, 0]).add(new THREE.CylinderGeometry(0.142, 0.142, 0.05, 16), shade(c, 0.5), [x, 1.32, 1.026], [0.12, 0, 0]).add(box(0.17, 0.24, 0.07), shade(c, 0.8), [x, 0.82, 1.1], [0.12, 0, 0]);
    for (let i = 0; i < 6; i++) { const a = i * 1.05, r = 0.075; soft.add(new THREE.CylinderGeometry(0.006, 0.006, 0.2, 6), STEEL, [x + Math.cos(a) * r, 1.42, 1.04 + Math.sin(a) * r], [0.12, 0, 0]).add(i < 2 ? new THREE.SphereGeometry(0.045, 10, 8) : box(0.07, 0.045, 0.02), i < 2 ? shade(c, 0.7) : STEEL, [x + Math.cos(a) * r * 1.2, 1.53, 1.05 + Math.sin(a) * r * 1.2], [0.2, a, 0.2]); }
  }
  for (const x of [-0.4, 0.4]) soft.add(new THREE.SphereGeometry(0.075, 14, 10), [0.95, 0.93, 0.85], [x, 0.63, -1.17], [0, 0, 0], [1.15, 0.8, 0.45]).add(box(0.12, 0.06, 0.02), [0.5, 0.03, 0.03], [x, 0.66, 1.19]);
  const wheel = new THREE.LatheGeometry([[0.13, -0.085], [0.205, -0.095], [0.228, -0.07], [0.234, 0], [0.228, 0.07], [0.205, 0.095], [0.13, 0.085]].map(([x, y]) => new THREE.Vector2(x, y)), 26).rotateZ(Math.PI / 2);
  const tyre = new Sculpt().add(wheel, RUBBER), rim = new Sculpt().add(new THREE.CylinderGeometry(0.135, 0.135, 0.13, 20), IVORY, [0, 0, 0], [0, 0, Math.PI / 2]).add(new THREE.CylinderGeometry(0.045, 0.045, 0.16, 12), STEEL, [0, 0, 0], [0, 0, Math.PI / 2]);
  for (let i = 0; i < 5; i++) rim.add(box(0.145, 0.035, 0.075), BLACK, [0, Math.cos(i * 1.2566) * 0.088, Math.sin(i * 1.2566) * 0.088], [i * 1.2566, 0, 0]);
  const helm = new Sculpt().add(new THREE.TorusGeometry(0.165, 0.014, 10, 30), BLACK).add(new THREE.CylinderGeometry(0.04, 0.045, 0.03, 14), BLACK, [0, 0, 0], [Math.PI / 2, 0, 0]);
  for (const a of [0, 2.1, -2.1]) helm.add(box(0.025, 0.15, 0.012), STEEL, [Math.sin(a) * 0.08, -Math.cos(a) * 0.08, 0], [0, 0, a]);
  return (parts = { soft: soft.geometry(), wheel: tyre.geometry(), wheelMetal: rim.geometry(), helm: helm.geometry() });
}
function bodyOf(color: string): THREE.BufferGeometry {
  const had = bodies.get(color); if (had) return had; const k = new THREE.Color(color), c: RGB = [k.r * 0.9, k.g * 0.9, k.b * 0.9], s = new Sculpt();
  // Nose, sills, seat box and tail in the player's colour; a curved ivory roof.
  s.add(slab([[-1.24, 0.36], [-1.24, 0.6], [-1.12, 0.74], [-0.84, 0.92], [-0.76, 0.9], [-0.7, 0.36]], 1.08, 0.05), c).add(slab([[-0.72, 0.26], [-0.72, 0.33], [0.1, 0.33], [0.1, 0.26]], 1.12, 0.02), shade(c, 0.6));
  s.add(slab([[0.02, 0.32], [-0.02, 0.6], [0.52, 0.6], [0.8, 0.62], [1.14, 0.52], [1.14, 0.36], [0.86, 0.32]], 1.1, 0.05), c);
  for (const x of [-0.56, 0.56]) { const f = new THREE.TorusGeometry(0.27, 0.03, 8, 18, Math.PI); s.add(f, shade(c, 0.8), [x, 0.27, -0.83], [0, Math.PI / 2, 0]); s.add(new THREE.TorusGeometry(0.27, 0.03, 8, 18, Math.PI), shade(c, 0.8), [x, 0.27, 0.83], [0, Math.PI / 2, 0]); }
  s.add(slab([[-0.78, 1.83], [-0.7, 1.89], [0, 1.925], [0.8, 1.89], [0.88, 1.83], [0, 1.865]], 1.16, 0.022), IVORY);
  const g = s.geometry(); bodies.set(color, g); return g;
}

/** A two-seat golf cart. Local -Z is forward, the origin is on the ground between the axles. */
export class CartModel extends THREE.Group {
  private wheels: THREE.Group[] = []; private helm = new THREE.Group(); private roll = 0; private tilt = new THREE.Quaternion(); private fresh = true; private body: THREE.Mesh; private shake = 0;
  /** Where it is drawn, easing toward where the server says for other people's. */
  readonly at: CartPose;
  constructor(color: string, pose: CartPose, shadows: boolean) {
    super(); const p = fixed(); this.at = { ...pose };
    this.body = new THREE.Mesh(bodyOf(color), paintMat); const soft = new THREE.Mesh(p.soft, softMat), glass = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.92), glassMat); glass.position.set(0, 1.36, -0.695); glass.rotation.x = -0.29; glass.renderOrder = 3;
    this.add(this.body, soft, glass);
    for (const [x, z] of [[-0.53, -0.83], [0.53, -0.83], [-0.53, 0.83], [0.53, 0.83]]) { const w = new THREE.Group(), spin = new THREE.Group(); spin.add(new THREE.Mesh(p.wheel, softMat), new THREE.Mesh(p.wheelMetal, softMat)); w.add(spin); w.position.set(x, 0.234, z); this.wheels.push(w); this.add(w); }
    this.helm.add(new THREE.Mesh(p.helm, softMat)); this.helm.position.set(-0.28, 1.0, -0.56); this.helm.rotation.set(-0.62, 0, 0); this.add(this.helm, new THREE.Mesh(tube([-0.28, 1.0, -0.56], [-0.28, 0.72, -0.78], 0.018), softMat));
    this.traverse((o) => { if (o instanceof THREE.Mesh && o !== glass) { o.castShadow = shadows; o.receiveShadow = true; } });
  }
  recolor(color: string): void { this.body.geometry = bodyOf(color); }
  /** Moves toward `to`: at once for your own, smoothly for somebody else's. */
  follow(to: CartPose, dt: number, own: boolean): void {
    const a = this.at, far = Math.hypot(to.x - a.x, to.z - a.z), was = { x: a.x, z: a.z };
    if (own || far > 12) { if (far > 12) this.fresh = true; Object.assign(a, to); }
    else { const k = 1 - Math.exp(-dt * 8), d = Math.atan2(Math.sin(to.yaw - a.yaw), Math.cos(to.yaw - a.yaw)); a.x += (to.x - a.x) * k; a.z += (to.z - a.z) * k; a.yaw += d * k; a.steer += (to.steer - a.steer) * k; a.v += (to.v - a.v) * k; }
    const s = Math.sin(a.yaw), c = -Math.cos(a.yaw), v = here.venue, h = (f: number, r: number) => floorAt(v, a.x + s * f - c * r, a.z + c * f + s * r);
    // Sits on its four wheels, whatever the slope.
    const fl = h(0.83, -0.53), fr = h(0.83, 0.53), bl = h(-0.83, -0.53), br = h(-0.83, 0.53), pitch = Math.atan2((fl + fr - bl - br) / 2, 1.66), bank = Math.atan2((fl + bl - fr - br) / 2, 1.06), y = (fl + fr + bl + br) / 4;
    const want = Q.setFromEuler(E.set(pitch, -a.yaw, -bank, 'YXZ')); if (this.fresh) { this.tilt.copy(want); this.fresh = false; } else this.tilt.slerp(want, 1 - Math.exp(-dt * 16));
    this.shake = Math.min(1, Math.abs(a.v) / 6); this.position.set(a.x, y + Math.sin(performance.now() * 0.031) * 0.004 * this.shake, a.z); this.quaternion.copy(this.tilt);
    this.roll -= ((a.x - was.x) * s + (a.z - was.z) * c) / 0.234; const lock = 0.6 / (1 + Math.abs(a.v) * 0.17);
    this.wheels.forEach((w, i) => { if (i < 2) w.rotation.y = -a.steer * lock; w.children[0].rotation.x = this.roll; }); this.helm.children[0].rotation.z = -a.steer * 1.5;
  }
  /** Where a seated golfer's origin goes. */
  seat(passenger: boolean, out: THREE.Vector3): THREE.Vector3 { return out.set(passenger ? 0.28 : -0.28, 0.24, 0.2).applyQuaternion(this.quaternion).add(this.position); }
}
const Q = new THREE.Quaternion(), E = new THREE.Euler();
