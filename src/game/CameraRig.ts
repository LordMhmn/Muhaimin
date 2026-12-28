import * as THREE from 'three';
import { DEG, clamp, lerp, smoothstep } from '../../shared/math';
import { floorOf as groundHeight, here } from './here';
import { clearAt } from '../../shared/walk';

const damp = (a: number, b: number, rate: number, dt: number) => a + (b - a) * (1 - Math.exp(-rate * dt));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Rangefinder magnification: how far it zooms out and in, and where it starts. */
export const SCOPE_MIN = 2, SCOPE_MAX = 14;
/** Over the ball the eye is exactly above it, looking straight down. */
const OVER_Y = 1.72, OVER_FOV = 72;
const WALK_EYE = 1.67;
/** Third person: how far behind, above and to the side the camera floats. */
const BOOM = { back: 3.8, up: 0.3, right: 0.5 };

/**
 * The player's eyes. Walking, they look where the mouse or thumb points. Over a ball they look straight down on it,
 * lifting to the target only while the player holds the aim control. After impact the head turns to follow the ball.
 * In third person the walking and ball-watching views step back behind the golfer; the view over the ball never does.
 */
export class CameraRig {
  mode: 'intro' | 'walk' | 'address' | 'follow' | 'watch' | 'scope' = 'walk';
  /** What to go back to after watching or measuring: on foot, or at the ball. */
  home: 'walk' | 'address' = 'walk';
  readonly eye = new THREE.Vector3();
  zoom = true; third = false; aiming = false;
  /** Step back to see yourself for a moment, whatever the usual view. */ show = false;
  /** 0 = head up at the ball, 1 = looking straight down on it. */
  down = 0;
  /** 0 = through the golfer's eyes, 1 = fully behind them. */
  out = 0;
  /** -1..1, set by the player. */
  height = 0;
  /** On foot: where the feet are and which way the eyes point, in radians. */
  readonly feet = new THREE.Vector3(); bob = 0;
  walkYaw = 0; walkPitch = -0.12;
  /** The way the player faces, in degrees like aim. */
  get heading() { return (this.mode === 'scope' ? this.scopeYaw : this.walkYaw) / DEG; }
  /** Sitting in a cart: lower, and seen from further behind in third person. */ riding = false; private ride = 0; /** Sitting in a chair. */ resting = false; private sunk = 0;
  /** Where the aimed shot comes down. */
  readonly aimPoint = new THREE.Vector3(0, 0, -150);
  private yaw = 0; private pitch = -0.12; private fov = 66; private roll = 0;
  private pressed = false; private introT = 0; private settle = 0; private atBall = 0;
  private target = new THREE.Vector3(); private base = new THREE.Vector3(); private pos = new THREE.Vector3();
  private scopeEye = new THREE.Vector3(); scopeYaw = 0; private scopePitch = 0;
  /** Metres to step away from the ball for practice swings, eased. */
  stepBack = 0; stepped = 0;
  aim = 0; side = 1; aspect = 1.6; times = 6;

  constructor(readonly cam: THREE.PerspectiveCamera) { cam.rotation.order = 'YXZ'; }

  setBall(x: number, y: number, z: number): void { this.base.set(x, y, z); }

  /** Head-up eye position relative to the ball for a right-hander, before aim rotation. */
  layout(aspect: number): THREE.Vector3 {
    this.aspect = aspect;
    const p = smoothstep(1.25, 0.6, aspect); // portrait: stand more behind the ball so it all fits a narrow view
    this.eye.set(lerp(-0.7, -0.38, p), lerp(1.5, 1.52, p) + this.height * 0.13, lerp(1.2, 1.34, p));
    return this.eye;
  }
  private get baseFov() { return lerp(67, 74, smoothstep(1.25, 0.6, this.aspect)); }
  private get walkFov() { return lerp(64, 74, smoothstep(1.4, 0.6, this.aspect)); }

  /** Turn the head by radians. */
  look(yaw: number, pitch: number): void {
    if (this.mode === 'scope') { this.scopeYaw = wrap(this.scopeYaw + yaw); this.scopePitch = clamp(this.scopePitch + pitch, -0.9, 0.5); return; }
    this.walkYaw = wrap(this.walkYaw + yaw); this.walkPitch = clamp(this.walkPitch + pitch, -1.35, 1.1);
  }
  press(on: boolean): void { if (on && this.mode !== 'follow') this.mode = 'address'; this.pressed = on; }
  get pressing() { return this.pressed; }
  intro(): void { this.mode = 'intro'; this.introT = 0; }
  walk(): void { this.home = this.mode = 'walk'; this.pressed = this.aiming = false; }
  address(): void { this.home = this.mode = 'address'; }
  /** Lower the rangefinder, or stop watching someone. */
  rest(): void { this.mode = this.home; }
  follow(p: THREE.Vector3): void { if (this.mode !== 'follow') { this.mode = 'follow'; this.settle = 0; } this.target.copy(p); }
  watch(p: THREE.Vector3): void { this.mode = 'watch'; this.target.copy(p); }
  /** Eye to the rangefinder: zoomed in from one fixed spot, turning exactly with the drag. */
  scope(yaw: number, pitch: number): void {
    if (this.mode !== 'scope') { this.standing(this.scopeEye); this.mode = 'scope'; }
    this.scopeYaw = yaw; this.scopePitch = pitch;
  }
  /** Where the eyes are when standing up straight, at the ball or on foot. */
  standing(out: THREE.Vector3): THREE.Vector3 { return this.home === 'walk' ? this.onFoot(out) : this.atTheBall(out, 0, 0); }

  private onFoot(out: THREE.Vector3): THREE.Vector3 { return out.copy(this.feet).setY(this.feet.y + WALK_EYE + this.height * 0.13 - this.ride * 0.35 - this.sunk * 0.42); }
  private atTheBall(out: THREE.Vector3, dn: number, swing: number): THREE.Vector3 {
    const a = this.aim * DEG, still = 1 - dn; // over the ball the head does not move at all
    const thru = Math.max(0, swing), back = Math.max(0, -swing);
    const ex = (lerp(this.eye.x, 0, dn) - this.stepped - (0.02 * back + 0.05 * thru) * still) * this.side;
    const ey = lerp(this.eye.y, OVER_Y + this.height * 0.13, dn) + (0.05 * thru - 0.012 * back) * still, ez = lerp(this.eye.z, 0, dn) + (0.045 * back - 0.05 * thru) * still;
    return out.set(this.base.x + ex * Math.cos(a) - ez * Math.sin(a), this.base.y + ey, this.base.z + ex * Math.sin(a) + ez * Math.cos(a));
  }

  update(dt: number, swing: number): void {
    const { cam, side } = this, a = this.aim * DEG, portrait = smoothstep(1.25, 0.6, this.aspect);
    this.ride = damp(this.ride, this.riding ? 1 : 0, 9, dt);
    this.sunk = damp(this.sunk, this.resting ? 1 : 0, 7, dt);
    this.stepped = damp(this.stepped, this.stepBack, 5, dt);
    this.atBall = damp(this.atBall, this.home === 'address' ? 1 : 0, 8, dt); if (Math.abs(this.atBall - (this.home === 'address' ? 1 : 0)) < 0.002) this.atBall = this.home === 'address' ? 1 : 0;
    const wantDown = this.mode === 'address' && !this.aiming;
    const dn = this.down = damp(this.down, wantDown ? 1 : 0, wantDown ? 9 : this.aiming ? 8 : 4.5, dt);
    this.out = damp(this.out, (this.third || this.show) && (this.mode === 'walk' || this.mode === 'follow') ? 1 : 0, 6, dt); if (this.out < 0.002) this.out = 0;

    this.onFoot(this.pos).y += this.bob * (1 - this.out);
    if (this.atBall > 0) this.pos.lerp(this.atTheBall(new THREE.Vector3(), dn, swing), this.atBall);

    let yaw = this.walkYaw, pitch = this.walkPitch, fov = this.walkFov, rate = 45, roll = 0;
    if (this.home === 'address') {
      const p = this.aimPoint, dx = p.x - this.pos.x, dz = p.z - this.pos.z, dist = Math.max(1, Math.hypot(dx, dz));
      // Head up: the target sits just under the middle of the view, a little closer when it is far away.
      const upFov = lerp(this.baseFov, 34, smoothstep(30, 260, dist));
      yaw = lerp(a + wrap(Math.atan2(dx, -dz) - a), a + side * (Math.PI / 2), dn);
      pitch = lerp(Math.atan2(p.y - this.pos.y, dist) + upFov * 0.06 * DEG, -89.9 * DEG, dn);
      fov = lerp(upFov, OVER_FOV, dn); rate = lerp(14, 22, dn);
    }
    if (this.mode === 'follow' || this.mode === 'watch') {
      const dx = this.target.x - this.pos.x, dy = this.target.y - this.pos.y, dz = this.target.z - this.pos.z, flat = Math.hypot(dx, dz), dist = Math.hypot(flat, dy);
      this.settle += dt;
      yaw = Math.atan2(dx, -dz); pitch = Math.atan2(dy, flat);
      if (this.mode === 'watch') { fov = Math.max(24, Math.min(58, (2 * Math.atan(1.7 / dist)) / DEG)); rate = 5; }
      else {
        // Eyes stay down for a heartbeat after contact, then find the ball.
        rate = lerp(3.5, 11, smoothstep(0, 0.7, this.settle));
        fov = this.zoom ? lerp(this.baseFov, lerp(18, 17, portrait), smoothstep(35, 210, dist) * (1 - this.out * 0.35)) : this.baseFov;
        pitch -= fov * 0.04 * DEG;
      }
    }
    if (this.mode === 'scope') {
      // Rock steady: nothing in the eyepiece moves unless the player moves it.
      this.pos.copy(this.scopeEye); yaw = this.scopeYaw; pitch = this.scopePitch;
      fov = (2 * Math.atan(Math.tan(32 * DEG) / this.times)) / DEG; rate = 20;
    }
    let inv = 0;
    if (this.mode === 'intro') {
      this.introT += dt;
      const k = smoothstep(0, 3, this.introT); inv = 1 - k;
      yaw = this.walkYaw + inv * 0.42; pitch = lerp(-0.18, this.walkPitch, k); rate = 60;
      if (this.introT > 3) this.mode = this.home;
    }
    this.yaw += wrap(yaw - this.yaw) * (1 - Math.exp(-rate * dt));
    this.pitch = damp(this.pitch, pitch, rate, dt);
    this.fov = damp(this.fov, fov, this.mode === 'follow' ? 1.9 : this.mode === 'scope' ? 14 : 9, dt);
    this.roll = damp(this.roll, roll, 6, dt);
    if (inv) { this.pos.x -= inv * 5; this.pos.y += inv * 2.4; this.pos.z += inv * 6; }
    if (this.out > 0) this.stepOut(this.out);
    cam.position.copy(this.pos);
    cam.rotation.set(this.pitch, -this.yaw, this.roll);
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
  }

  /** Slide back along the view, stopping short of the ground, trunks and boards. */
  private stepOut(k: number): void {
    const c = Math.cos(this.pitch * 0.9), dir = { x: Math.sin(this.yaw) * c, y: Math.sin(this.pitch * 0.9), z: -Math.cos(this.yaw) * c };
    const right = { x: Math.cos(this.yaw), z: Math.sin(this.yaw) }, from = this.pos.clone(); from.y += BOOM.up * k;
    let far = 0;
    const back = BOOM.back + this.ride * 2.4; from.y += this.ride * 0.55 * k;
    for (let d = 0; d <= back + 0.01; d += 0.15) {
      const s = (d / back) * (1 - this.ride) * BOOM.right, x = from.x - dir.x * d + right.x * s, y = from.y - dir.y * d, z = from.z - dir.z * d + right.z * s;
      if (y < groundHeight(x, z) + 0.22 || !clearAt(here.venue, x, z, 0.22, y - groundHeight(x, z))) break;
      far = d;
    }
    far *= k; const s = (far / back) * (1 - this.ride) * BOOM.right;
    this.pos.set(from.x - dir.x * far + right.x * s, from.y - dir.y * far, from.z - dir.z * far + right.z * s);
  }
  snap(): void { for (let i = 0; i < 60; i++) this.update(0.1, 0); }
}
