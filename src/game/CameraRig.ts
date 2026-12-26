import * as THREE from 'three';
import { DEG, clamp, lerp, smoothstep } from '../../shared/math';

const damp = (a: number, b: number, rate: number, dt: number) => a + (b - a) * (1 - Math.exp(-rate * dt));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * First-person camera. It never leaves the golfer's head: after impact the head lifts and
 * turns to follow the ball, with the eye "focusing" (a gentle zoom) as the ball gets far away.
 */
export class CameraRig {
  mode: 'intro' | 'address' | 'follow' | 'watch' = 'address';
  readonly eye = new THREE.Vector3();
  zoom = true;
  /** -1..1 user stance tweaks. */
  height = 0; stand = 0;
  private yaw = 0; private pitch = -0.35; private fov = 68; private roll = 0;
  private lookYaw = 0; private lookPitch = 0; private lookHold = 0; private looking = false;
  private pressed = 0; private introT = 0;
  private target = new THREE.Vector3();
  private base = new THREE.Vector3();
  private pos = new THREE.Vector3();
  private settle = 0;
  aim = 0; side = 1; aspect = 1.6;

  constructor(readonly cam: THREE.PerspectiveCamera) { cam.rotation.order = 'YXZ'; }

  setBall(x: number, y: number, z: number): void { this.base.set(x, y, z); }

  /** Eye position relative to the ball for a right-hander, before aim rotation. */
  layout(aspect: number): THREE.Vector3 {
    this.aspect = aspect;
    const p = smoothstep(1.25, 0.6, aspect); // portrait: stand more behind the ball so it all fits a narrow view
    this.eye.set(lerp(-0.7, -0.38, p) - this.stand * 0.1, lerp(1.5, 1.52, p) + this.height * 0.13, lerp(1.2, 1.34, p) + this.stand * 0.16);
    return this.eye;
  }
  private get baseFov() { return lerp(67, 74, smoothstep(1.25, 0.6, this.aspect)); }

  look(dx: number, dy: number, maxAim: number): number {
    this.looking = true; this.lookHold = 2.5;
    if (this.mode === 'watch') this.mode = 'address';
    const k = 0.13 * (this.cam.fov / 64);
    let aim = this.aim, extra = this.lookYaw / DEG;
    const want = aim + extra - dx * k; // grab the world and pull
    aim = clamp(want, -maxAim, maxAim); extra = clamp(want - aim, -120, 120);
    this.lookYaw = extra * DEG;
    this.lookPitch = clamp(this.lookPitch + dy * k * DEG, -0.35, 0.6);
    return aim;
  }
  lookEnd(): void { this.looking = false; }
  press(on: boolean): void { if (on) { this.lookYaw = 0; this.lookPitch = 0; if (this.mode !== 'follow') this.mode = 'address'; } this.pressed = on ? 1 : 0; }
  intro(): void { this.mode = 'intro'; this.introT = 0; }
  follow(p: THREE.Vector3): void { if (this.mode !== 'follow') { this.mode = 'follow'; this.settle = 0; this.lookYaw = this.lookPitch = 0; } this.target.copy(p); }
  watch(p: THREE.Vector3): void { this.mode = 'watch'; this.target.copy(p); }
  address(): void { this.mode = 'address'; }

  update(dt: number, swing: number): void {
    const { cam, side } = this, a = this.aim * DEG;
    if (!this.looking && (this.lookHold -= dt) < 0) { this.lookYaw = damp(this.lookYaw, 0, 3.5, dt); this.lookPitch = damp(this.lookPitch, 0, 3.5, dt); }

    // The head moves a little with the swing: loads away from the target, then rises through the finish.
    const thru = Math.max(0, swing), back = Math.max(0, -swing);
    const ex = (this.eye.x - 0.02 * back - 0.05 * thru) * side, ey = this.eye.y - 0.012 * back + 0.05 * thru, ez = this.eye.z + 0.045 * back - 0.05 * thru;
    this.pos.set(this.base.x + ex * Math.cos(a) - ez * Math.sin(a), this.base.y + ey, this.base.z + ex * Math.sin(a) + ez * Math.cos(a));

    const toBall = Math.atan2(-this.eye.x, this.eye.z); // how far round the ball sits from the target line
    const portrait = smoothstep(1.25, 0.6, this.aspect);
    let yaw = a + side * toBall * lerp(0.42, 0.5, portrait) + this.lookYaw;
    const down = Math.atan2(this.eye.y, Math.hypot(this.eye.x, this.eye.z));
    let fov = this.baseFov, rate = 7;
    // Pitch so the ball rests in the lower part of the view with the horizon still in frame.
    let pitch = -(down - (fov * 0.5 - lerp(8.5, 20, portrait)) * DEG) + this.lookPitch - this.pressed * 0.035;
    let roll = swing * -0.012 * side;

    if (this.mode === 'follow' || this.mode === 'watch') {
      const dx = this.target.x - this.pos.x, dy = this.target.y - this.pos.y, dz = this.target.z - this.pos.z, flat = Math.hypot(dx, dz), dist = Math.hypot(flat, dy);
      this.settle += dt;
      yaw = Math.atan2(dx, -dz); pitch = Math.atan2(dy, flat);
      if (this.mode === 'watch') { fov = Math.max(24, Math.min(58, (2 * Math.atan(1.7 / dist)) / DEG)); rate = 5; }
      else {
        // Eyes stay down for a heartbeat after contact, then find the ball.
        rate = lerp(3.5, 11, smoothstep(0, 0.7, this.settle));
        const near = lerp(18, 17, portrait);
        if (this.zoom) fov = lerp(this.baseFov, near, smoothstep(35, 210, dist));
        pitch -= fov * 0.04 * DEG;
      }
      roll = 0;
    }
    if (this.mode === 'intro') {
      this.introT += dt;
      const k = smoothstep(0, 3.4, this.introT), inv = 1 - k;
      this.pos.x += inv * -7 * side; this.pos.y += inv * 2.4; this.pos.z += inv * 7.5;
      yaw += inv * 0.42 * side; pitch = lerp(-0.16, pitch, k); rate = 60;
      if (this.introT > 3.4) this.mode = 'address';
    }
    this.yaw += wrap(yaw - this.yaw) * (1 - Math.exp(-rate * dt));
    this.pitch = damp(this.pitch, pitch, rate, dt);
    this.fov = damp(this.fov, fov, this.mode === 'follow' ? 1.9 : 4.5, dt);
    this.roll = damp(this.roll, roll, 6, dt);
    cam.position.copy(this.pos);
    cam.rotation.set(this.pitch, -this.yaw, this.roll);
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
  }
  snap(): void { this.introT = 99; for (let i = 0; i < 60; i++) this.update(0.1, 0); }
}
