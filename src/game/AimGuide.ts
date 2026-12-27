import { nearText } from '../units';
import * as THREE from 'three';
import { finishResult, type Launch, BallSim } from '../../shared/physics';
import { floorOf as groundHeight, here } from './here';
import type { Vec3 } from '../../shared/math';
import { Tracer } from './BallView';
import { Marker, metresText } from './Marker';

/** Where a putt would stop against the hole, in words. */
export const shortOrPast = (m: number): string => (Math.abs(m) < 0.05 ? 'at the hole' : `${nearText(Math.abs(m))} ${m < 0 ? 'short' : 'past'}`);
export interface Plan { metres: number; offline: number; land: Vec3 }

/** The flight a clean swing of the chosen size would take, and the spot it comes down on. Shown only while aiming. */
export class AimGuide {
  private arc = new Tracer('#ffe9b0', 5); private ground = new Tracer('#ffd05e', 4);
  /** A ring where a full shot comes down. */ private spot: THREE.Mesh;
  /** The arrow over the place a putt runs out to or a shot lands on, with the distance beside it. */ private tag: Marker;

  constructor(scene: THREE.Object3D) {
    this.spot = new THREE.Mesh(new THREE.RingGeometry(0.84, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75, depthTest: false, side: THREE.DoubleSide })); this.spot.renderOrder = 4;
    scene.add(this.arc.mesh, this.ground.mesh, this.spot); this.tag = new Marker(scene, 'arrow'); this.show(false);
  }
  private putting = false; private on = false;
  show(on: boolean): void { this.on = on; this.ground.mesh.visible = on; this.arc.mesh.visible = this.spot.visible = on && !this.putting; this.tag.group.visible = on; }
  get parts(): THREE.Object3D[] { return [this.arc.mesh, this.ground.mesh, this.spot, this.tag.group]; }
  /** A putt gets a straight line where the putter faces, as long as this stroke rolls on a level green, and a mark where that ends. What the slope does to it is for the player to read. */
  putt(origin: Vec3, aim: number, metres: number): Plan {
    this.putting = true; this.show(this.on); const a = (aim * Math.PI) / 180, at = (m: number) => { const x = origin.x + Math.sin(a) * m, z = origin.z - Math.cos(a) * m; return { x, y: groundHeight(x, z) + 0.035, z }; };
    this.ground.clear(); for (let i = 0; i <= 120; i++) this.ground.push(at((metres * (120 - i)) / 120), true); // drawn toward the ball, so it fades out at the far end
    const land = at(metres);
    this.tag.text(metresText(metres)); this.tag.put(land.x, land.y + 0.05, land.z); this.tag.group.visible = this.on;
    return { metres, offline: 0, land };
  }

  /** Runs the real ball physics and marks where the ball lands. */
  plan(launch: Launch, origin: Vec3, aim: number): Plan {
    this.putting = false; this.show(this.on);
    const sim = new BallSim(launch, origin, here.venue), path: Vec3[] = [{ ...origin }];
    let land: Vec3 | null = null; sim.onEvent = (e) => { if (!land) land = { ...e.pos }; };
    while (!sim.done) { sim.step(); if (!land) path.push({ ...sim.pos }); }
    const r = finishResult(sim, aim), end = land ?? r.rest;
    this.arc.clear(); const every = Math.max(1, Math.floor(path.length / 400));
    path.forEach((p, i) => { if (i % every === 0) this.arc.push({ x: p.x, y: p.y, z: p.z }); });
    this.arc.push(end, true);
    // The line to it, laid along the ground.
    this.ground.clear(); for (let i = 0; i <= 120; i++) { const x = origin.x + ((end.x - origin.x) * i) / 120, z = origin.z + ((end.z - origin.z) * i) / 120; this.ground.push({ x, y: groundHeight(x, z) + 0.06, z }, true); }
    this.spot.position.set(end.x, groundHeight(end.x, end.z) + 0.05, end.z);
    const metres = Math.hypot(end.x - origin.x, end.z - origin.z); this.tag.text(metresText(metres)); this.tag.put(end.x, this.spot.position.y + 0.25, end.z); this.tag.group.visible = this.on;
    return { metres, offline: r.offline, land: end };
  }
  update(cam: THREE.PerspectiveCamera, res: THREE.Vector2): void {
    this.ground.uniforms.uRes.value.copy(res);
    if (!this.spot.visible) return;
    // The marker keeps a readable size however far away it is.
    const k = cam.position.distanceTo(this.spot.position) * Math.tan((cam.fov * Math.PI) / 360);
    this.spot.scale.setScalar(Math.max(0.12, k * 0.03));
    this.arc.uniforms.uRes.value.copy(res);
  }
}

/** Where a ball would be put down: a small ring on the grass, red where it cannot go. */
export class PlaceMarker {
  readonly mesh: THREE.Mesh;
  private mat = new THREE.MeshBasicMaterial({ color: '#fff7df', transparent: true, opacity: 0.85, depthWrite: false });
  constructor(scene: THREE.Object3D) {
    const g = new THREE.RingGeometry(0.075, 0.095, 40).rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.renderOrder = 2; this.mesh.visible = false; scene.add(this.mesh);
  }
  set(x: number, z: number, normal: Vec3, ok: boolean): void {
    this.mesh.position.set(x, groundHeight(x, z) + 0.022, z);
    this.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(normal.x, normal.y, normal.z));
    this.mat.color.set(ok ? '#fff7df' : '#ff6a4d');
  }
}
