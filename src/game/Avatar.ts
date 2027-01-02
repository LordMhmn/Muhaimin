import { buildShoe } from './shoes';
import { LEAN, WHEEL, WHEEL_TURN } from './CartModel';
import * as THREE from 'three';
import { getClub, type ClubId } from '../../shared/clubs';
import { DEG, clamp, lerp, smoothstep } from '../../shared/math';
import type { Emote, Figure, PlayerState } from '../../shared/protocol';
import { ClubModel, lieAngle } from './ClubModel';
import { Fader } from './fade';
import { glovesOn } from './gloves';
import { paintOf } from '../../shared/stuff';
import { isSkirt } from '../../shared/wardrobe';
import { HOLD, LEAD_WRIST, TRAIL_WRIST, buildHands, handOf } from './hands';
import { Sculpt, bone, clothMaterial, orient, rgb, shade, solveJoint, type RGB } from './body';
import { printed } from './print';
import { SPREAD, restBones, tailor, type Build } from './tailor';
import { SwingAnimator, handsAhead } from './SwingAnimator';
import { handheld, type Held } from './handheld';
import { buildHead } from './head';
import type { StaffHat } from './hats';
import { tailOf } from './hair';

/** What the course staff wear to work, on top of an ordinary outfit. No player can put it on. */
export interface Uniform { hat: StaffHat; over: 'pockets' | 'apron' | 'waistcoat'; /** Bright vest for whoever drives a machine. */ bright?: boolean }

export const BUILDS: Record<Figure, Build> = {
  male: { thigh: 0.41, shin: 0.4, upper: 0.29, fore: 0.258, chest: 0.455, shoulder: 0.174, hip: 0.09, stand: 0.952 },
  female: { thigh: 0.395, shin: 0.385, upper: 0.27, fore: 0.243, chest: 0.42, shoulder: 0.143, hip: 0.08, stand: 0.92 },
};
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const OUT = v3(1, 0, 0);

/** How far ahead of the hips each foot lands. A full cycle covers about four of these. */
export const strideLength = (speed: number) => 0.2 + 0.1 * speed + 0.13 * smoothstep(3, 5.4, speed);
/** One foot: how far ahead of the hips the ankle is, how high, and how far the heel is up (or the toe, below 0). */
type Step = [number, number, number];
/** How much short of its full length a straight arm is, and how far the hips sit toward the target at address. */
/** From the middle of the head to a rangefinder held to the eye. */
const LOOK_EYE = { x: 0.165, y: 0.012, z: 0.03 };
const STRAIGHT = 0.0022, HIP_BUMP = -0.03;
const SOLE_UP = 0.092, TURN = Math.PI * 2, OUT_Z = new THREE.Vector3(0, 0, 1);
/**
 * The foot on its way forward, between leaving the ground and landing, fitted to how people's knees and hips really bend.
 * Walking it peels off, passes low and reaches; running the heel comes up behind.
 * Each key: when, then how much of the way forward, how high the ankle, how far the heel is up.
 */
const SWING_WALK: [number, Step][] = [[0.17, [0.13, 0.215, 1.0]], [0.38, [0.5, 0.18, 0.47]], [0.62, [0.92, 0.138, -0.06]], [0.83, [1.07, 0.122, -0.28]]];
const SWING_RUN: [number, Step][] = [[0.2, [0.08, 0.335, 1.4]], [0.42, [0.46, 0.415, 1.1]], [0.65, [0.93, 0.31, 0.45]], [0.85, [1.12, 0.17, 0.02]]];
/** A smooth way through the keys that leaves and lands exactly as fast as the foot was moving on the ground. */
function through(keys: [number, Step][], u: number, start: Step, end: Step): Step {
  let k = 0; while (k < keys.length - 2 && u > keys[k + 1][0]) k++;
  const [a, p] = keys[k], [b, q] = keys[k + 1], h = b - a, t = (u - a) / h, t2 = t * t, t3 = t2 * t;
  const at = (n: number, d: number) => {
    if (n === 0) return start[d]; if (n === keys.length - 1) return end[d];
    const [u0, y0] = keys[n - 1], [u1, y1] = keys[n], [u2, y2] = keys[n + 1], l = (y1[d] - y0[d]) / (u1 - u0), r = (y2[d] - y1[d]) / (u2 - u1); return (l * (u2 - u1) + r * (u1 - u0)) / (u2 - u0);
  };
  return [0, 1, 2].map((d) => (2 * t3 - 3 * t2 + 1) * p[d] + (t3 - 2 * t2 + t) * h * at(k, d) + (3 * t2 - 2 * t3) * q[d] + (t3 - t2) * h * at(k + 1, d)) as Step;
}

/**
 * Positions of a full swing, read off the reference footage. Each row: how far through (0..1), where the hands are from
 * the middle of the chest, which way the shaft points and which way the toe points. +x is toward the ball, -z the target.
 * The missing first row is the address, which depends on the club.
 */
type Key = [number, THREE.Vector3, THREE.Vector3, THREE.Vector3];
const BACKSWING: Key[] = [
  [0.16, v3(0.16, -0.51, 0.19), v3(0.3, -0.72, 0.62), v3(0.9, 0.5, 0.1)],
  [0.36, v3(0.12, -0.37, 0.4), v3(0.02, 0.05, 1), v3(0.4, 1, 0)],
  [0.66, v3(0.02, -0.03, 0.47), v3(-0.42, 0.88, 0.2), v3(-0.25, 0.1, -1)],
  [1, v3(-0.14, 0.27, 0.33), v3(-0.1, 0.06, -1), v3(-0.45, -1, 0)],
];
const FOLLOW: Key[] = [
  [0.12, v3(0.18, -0.52, -0.17), v3(0.28, -0.75, -0.6), v3(0.9, 0.5, -0.1)],
  [0.3, v3(0.14, -0.36, -0.42), v3(0.05, 0.0, -1), v3(0.4, 1, 0)],
  [0.58, v3(0.0, 0.08, -0.47), v3(-0.42, 0.9, 0.0), v3(-0.25, 0.1, 1)],
  [0.8, v3(-0.17, 0.26, -0.25), v3(0.25, 0.55, 0.8), v3(0.1, -0.8, 0.6)],
  [1, v3(-0.25, 0.225, -0.07), v3(0.84, -0.16, 0.5), v3(0.1, -1, 0.1)],
];
/** Smooth curve through one column of a key table, starting from `first`. */
function keyed(keys: Key[], a: number, col: 1 | 2 | 3, first: THREE.Vector3): THREE.Vector3 {
  const at = (i: number) => (i < 0 ? first : i >= keys.length ? keys[keys.length - 1][col] : keys[i][col]);
  const when = (i: number) => (i < 0 ? 0 : i >= keys.length ? 1.2 : keys[i][0]);
  let i = 0; while (i < keys.length - 1 && a > keys[i][0]) i++;
  const p1 = at(i - 1), p2 = at(i), t1 = when(i - 1), t2 = when(i), h = t2 - t1, t = clamp((a - t1) / h, 0, 1);
  const m1 = i === 0 ? p2.clone().sub(p1).divideScalar(h) : p2.clone().sub(at(i - 2)).divideScalar(t2 - when(i - 2));
  const m2 = i === keys.length - 1 ? v3() : at(i + 1).clone().sub(p1).divideScalar(when(i + 1) - t1);
  const t3 = t * t * t, tt = t * t;
  return p1.clone().multiplyScalar(2 * t3 - 3 * tt + 1).addScaledVector(m1, (t3 - 2 * tt + t) * h).addScaledVector(p2, 3 * tt - 2 * t3).addScaledVector(m2, (t3 - tt) * h);
}

/** Feelings shown off, and the jobs the course staff do. */
export type Act = Emote | 'rake' | 'sweep' | 'trim' | 'water' | 'mow' | 'idle' | 'wave';
export const ACT_SECONDS: Record<Emote | 'wave', number> = { clap: 2.8, cheer: 2.8, sad: 3.4, crash: 3.5, wave: 1.9 };
/** When the club lands during a crash-out, in seconds. */
const SLAMS = [0.62, 1.3, 1.95];
const bump = (t: number, a: number, b: number) => smoothstep(a, a + 0.28, t) * (1 - smoothstep(b - 0.35, b, t));

/** How a walking golfer looks this instant. */
export interface Gait { speed: number; stride: number; lift: number }

/**
 * A golfer posed procedurally from one swing value, or from a stride when walking. Authored right-handed: ball at the
 * origin, target along -Z, golfer on the -X side facing +X. Left-handers are a true mirror image.
 */
export class Avatar extends THREE.Group {
  readonly anim = new SwingAnimator(); readonly fader = new Fader(this);
  /** Set while walking about; null when standing over a ball. */
  gait: Gait | null = null;
  private rig = new THREE.Group();
  private b: Build;
  private pelvis: THREE.Bone; private torso: THREE.Bone; private head: THREE.Mesh; private hands: THREE.Mesh; private tail: THREE.Mesh | null = null;
  private top: THREE.SkinnedMesh; private bottom: THREE.SkinnedMesh; private frame: THREE.Skeleton;
  private upper: THREE.Bone[]; private fore: THREE.Bone[]; private thigh: THREE.Bone[]; private shin: THREE.Bone[]; private cap: THREE.Bone[]; private shoe: THREE.Mesh[]; private palms: THREE.Mesh[];
  private club: ClubModel; private tailAt = 0.05;
  private label: THREE.Sprite; private shirt = '';
  private mat = clothMaterial();
  /** Draws nothing but still casts a shadow. */
  private ghost: THREE.Material | null = null;
  private real = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  private phase = Math.random() * 10;
  /** What they are up to, and for how long already. */ doing: { act: Act; t: number } | null = null;
  /** Called as a club comes down in temper, and on each stroke of a job. */ onBeat: ((act: Act) => void) | null = null;
  /** Something other than a club in the hands: its top at the origin, hanging down -Y. */ private tool: THREE.Object3D | null = null;
  /** Turn of the head and shoulders toward something, in radians, and how far down the eyes are. */ glance = 0; /** How far up they look, in radians: a ball in the air. */ upward = 0;
  /** How far whatever stands on its own is left behind when they turn away from it, in radians. */ parted = 0; /** Hands on the handles, 0 to 1. */ private grip = 1;
  /** Small steps on the spot, 0 to 1, for turning round. */ shuffle = 0;
  private ease: { act: Act; t: number; from: number[]; last: number[] } | null = null;
  hold(tool: THREE.Object3D | null, stands = false): void { this.stands = stands; if (this.tool) this.rig.remove(this.tool); this.tool = tool; if (tool) this.rig.add(tool); }
  /** The tool stands on the ground by itself, as a mower does. */ private stands = false;
  /** How much higher or lower the ground is where their tool touches it. */ ahead = 0;
  perform(act: Act | null): void { if (act === 'crash' && this.bare) act = 'sad'; /* no club to throw down */ this.doing = act && { act, t: 0 }; }
  /** What they are reading, and how far it is up: 0 at their side, 1 in use. */ private reading: Held | null = null; private raise = 0; private wanted: Held | null = null;
  private prop: THREE.Mesh | null = null; private pencil: THREE.Mesh | null = null;
  /** Take something out to read, or put it away. */
  look(at: Held | null): void { this.wanted = at; }
  /** Set by whoever places them: standing at their ball with something in hand, they straighten up. */ private upright = false;
  private time = 0;
  /** Over the ball, but looking where it is to go. */ eyeing = false; /** How far the eyes are off the ball and on the target, 0 to 1. */ private gaze = 0; /** How far through the finish they were last seen. */ private ended = 0;
  private flick = 0; private her = false; /** One when a skirt stands out beside the hips: the hands and the club hang clear of it. */ private skirt = 0;

  /** `self` makes the player's own body: a shadow on the grass, their feet when they look down, and all of it in third person. */
  constructor(p: PlayerState, shadows: boolean, private self = false, uniform?: Uniform, /** Seen from close by. A crowd is made of lighter heads. */ near = !uniform) {
    super();
    const o = p.outfit, skin = rgb(o.skin), gloves = glovesOn(o, p.hand), her = o.figure === 'female', b = this.b = BUILDS[o.figure]; this.her = her; this.skirt = +isSkirt(o.bottom);
    const wear = (m: THREE.Mesh) => { m.castShadow = shadows; m.receiveShadow = true; this.rig.add(m); return m; }, mesh = (s: Sculpt) => wear(new THREE.Mesh(s.geometry(), this.mat)), pair = (f: (side: 0 | 1) => Sculpt) => [mesh(f(0)), mesh(f(1))];
    const joint = () => { const j = new THREE.Bone(); this.rig.add(j); return j; }; this.pelvis = joint(); this.torso = joint(); this.upper = [joint(), joint()]; this.fore = [joint(), joint()]; this.thigh = [joint(), joint()]; this.shin = [joint(), joint()]; this.cap = [joint(), joint()];

    this.head = mesh(buildHead(o, uniform?.hat, p.hand === 'left', near)); this.head.scale.set(1.08, 1.05, 1.22);
    const tail = uniform?.hat === 'field' ? null : tailOf(o); if (tail) this.tail = mesh(tail); this.tailAt = uniform || o.hat !== 'none' ? 0 : 0.05;
    const size = her ? 0.82 : 1.05; this.palms = [0, 1].map((side) => wear(new THREE.Mesh(handOf(skin, gloves[side], false, size), this.mat))); this.handSize = [size, size]; this.flat = this.palms.map((p) => p.geometry); this.shut = [0, 1].map((side) => handOf(skin, gloves[side], true, size));
    { const boot: RGB = [0.2, 0.105, 0.045]; this.shoe = pair(() => buildShoe({ shoes: uniform ? 'derby' : o.shoes, colour: uniform ? boot : rgb(o.shoeColour), trim: uniform ? shade(boot, 0.8) : rgb(o.shoeTrim), her })); }
    // Everything they wear below the neck: two pieces of cloth over one skeleton.
    const cloth = tailor(o, b, uniform, gloves), bones = [this.pelvis, this.torso, this.head, ...this.upper, ...this.fore, ...this.thigh, ...this.shin, ...this.shoe, ...this.cap] as THREE.Bone[], frame = new THREE.Skeleton(bones, restBones(b).map((m) => m.invert()));
    [this.top, this.bottom] = [cloth.upper, cloth.lower].map((g, i) => { const m = new THREE.SkinnedMesh(g, (uniform ? null : printed(o, i === 1, p.hand === 'left')) ?? this.mat); m.bind(frame, new THREE.Matrix4()); m.boundingSphere = new THREE.Sphere(v3(0, 1, 0), 1.7); wear(m); return m; }); this.frame = frame;

    this.hands = new THREE.Mesh(buildHands(o.skin, false, gloves), this.mat);
    this.club = new ClubModel(shadows, p.kit, paintOf(p.stuff));
    this.club.add(this.hands);
    this.rig.add(this.club);
    this.add(this.rig);
    this.shirt = p.outfit.shirt; this.label = nameTag(p.name, p.outfit.shirt);
    this.add(this.label);
    if (self) {
      this.label.visible = false;
      this.ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
      this.rig.traverse((m) => { if (m instanceof THREE.Mesh) { this.real.set(m, m.material); m.castShadow = true; } });
      this.show('shadow');
    }
    this.setHand(p.hand); this.setClub(p.club); this.setAim(p.aim); this.setConnected(p.connected);
    this.pose(0);
  }

  /** How much of the player's own body is drawn. Its shadow always is. */
  shown: 'shadow' | 'feet' | 'all' = 'all';
  show(what: 'shadow' | 'feet' | 'all'): void {
    this.shown = what;
    if (!this.ghost) return;
    const feet = new Set<THREE.Object3D>(this.shoe); const ghost = this.ghost;
    for (const [m, real] of this.real) m.material = what === 'all' || (what === 'feet' && feet.has(m)) ? real : what === 'feet' && m === this.bottom ? [ghost, this.real.get(m) as THREE.Material] : ghost;
  }
  rename(name: string): void { const m = nameTag(name, this.shirt).material, old = this.label.material; m.opacity = old.opacity; this.label.material = m; old.map?.dispose(); old.dispose(); }
  nameless = false; /** The clubs are in the bag: somebody watching, or done for the day. */ bare = false;
  /** The name over their head. */ tag(on: boolean): void { this.label.visible = on && !this.ghost; }
  setHand(h: 'left' | 'right') { this.rig.scale.x = h === 'right' ? 1 : -1; this.label.position.set(h === 'right' ? -0.8 : 0.8, 2.12, 0); }
  setClub(c: ClubId) { this.club.set(c); }
  setAim(deg: number) { this.rotation.y = -deg * DEG; }
  /** On foot, facing `yaw` radians (0 is down-range). Pass null to stand over the ball again. */
  setGait(g: Gait | null, yaw = 0) {
    this.gait = g;
    if (g) { this.rotation.y = this.rig.scale.x * (Math.PI / 2) - yaw; this.label.position.x = 0; } else this.label.position.x = this.rig.scale.x * -0.8;
  }
  /** Sitting in a cart: `steer` turns the driver's hands, null for a passenger. On a `chair` both feet are flat on the floor. */
  sit(at: THREE.Vector3, tilt: THREE.Quaternion, steer: number | null, chair = false): void {
    this.riding = { steer, chair }; this.gait = null; this.position.copy(at); this.quaternion.copy(tilt).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.rig.scale.x * (Math.PI / 2))); this.label.position.x = 0;
  }
  private flat: THREE.BufferGeometry[]; private shut: THREE.BufferGeometry[]; private handSize: number[];
  private riding: { steer: number | null; chair: boolean } | null = null;
  /** Back on their feet. */
  stand(): void { if (!this.riding) return; this.riding = null; this.palms.forEach((p, i) => { p.geometry = this.flat[i]; }); this.rotation.set(0, this.rotation.y, 0); }
  setConnected(on: boolean) { this.label.material.opacity = on ? 1 : 0.4; }
  /** Point other players look at when they choose to watch this golfer. */
  focusPoint(out: THREE.Vector3) { return out.copy(this.position).add(v3(this.gait ? 0 : this.rig.scale.x * -0.6, 1.0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.rotation.y)); }

  update(dt: number, camera: THREE.PerspectiveCamera): void {
    this.time += dt;
    if (!this.self) this.anim.update(dt); // the player's own body copies the first-person swing
    const d = this.doing; if (d) {
      const was = d.t; d.t += dt; if (d.act === 'crash') for (const b of SLAMS) if (was < b && d.t >= b) this.onBeat?.('crash');
      const every = d.act === 'rake' ? 2.1 : d.act === 'sweep' ? 1.5 : d.act === 'trim' ? 0.7 : 0; if (every && Math.floor(was / every) !== Math.floor(d.t / every)) this.onBeat?.(d.act);
      if (d.t > (ACT_SECONDS[d.act as Emote] ?? Infinity) || (this.riding && d.act !== 'idle')) this.doing = null;
    }
    if (this.stands && this.tool) { this.grip += ((this.doing?.act === 'mow' ? 1 : 0) - this.grip) * (1 - Math.exp(-dt * 9)); this.tool.rotation.y = this.parted; } if (this.ease) this.ease.t += dt;
    if (this.gait) { const d = this.gait.speed - this.pace; this.pace = Math.abs(d) < 0.01 ? this.gait.speed : this.pace + d * (1 - Math.exp(-dt * 10)); } else this.pace = 0;
    { const s = this.anim.s, to = this.gait || this.riding ? 0 : this.anim.watching || (this.eyeing && s > -0.04) ? 1 : 0; this.gaze += (to - this.gaze) * (1 - Math.exp(-dt * (this.anim.watching ? 9 : 7))); }
    this.jumping(dt); this.reach(dt); this.changeover(dt, () => this.pose(this.anim.s, this.anim.open));
    if (this.self) return;
    this.sizeTag(camera);
  }
  /** The name keeps its size on the screen of whoever is looking: the player, or one of the other cameras for as long as it takes its picture. */
  sizeTag(camera: THREE.PerspectiveCamera): void {
    // Faded in from arm's length.
    const dist = camera.position.distanceTo(this.position);
    const k = Math.max(0.34, dist * Math.tan((camera.fov * DEG) / 2) * 0.07);
    this.label.scale.set(k * 4, k, 1); this.label.visible = dist > 1.9 && !this.nameless;
  }

  private pose(s: number, w = 0): void {
    if (this.bottom.morphTargetInfluences) { this.bottom.morphTargetInfluences[0] = this.riding ? 1 : 0; this.bottom.morphTargetInfluences[1] = this.gait && !this.riding ? Math.max(smoothstep(0, 1.2, this.gait.speed), this.aloft) : 0; }
    const act = this.riding ? null : this.doing, walking = this.gait !== null || !!act; this.rig.position.x = act && !this.gait ? -0.85 * this.rig.scale.x : 0;
    this.hands.visible = (!walking && !this.riding) || act?.act === 'crash'; this.club.visible = !this.riding && !this.tool && (!this.bare || !walking);
    for (const p of this.palms) p.visible = (walking || !!this.riding) && act?.act !== 'crash';
    if (this.riding) this.poseSit(this.riding.steer); else if (act && !(this.stands && (act.act === 'mow' || act.act === 'idle'))) this.poseAct(act.act, act.t); else if (this.gait) this.poseWalk(this.gait); else this.poseSwing(s, w);
    if (this.reading && (this.riding || (this.gait && !act))) this.poseLook(smoothstep(0, 1, this.raise)); else if (this.prop) this.prop.visible = this.pencil!.visible = false;
    if (this.tail) {
      // The ponytail hangs from the back of the head and trails whatever the head just did.
      const root = v3(-0.098, this.tailAt, 0).applyQuaternion(this.head.quaternion).add(this.head.position);
      const back = v3(-1, 0, 0).applyQuaternion(this.head.quaternion);
      const sway = this.gait ? -Math.sin(this.gait.stride * 2 - 1.9) * 0.17 * Math.min(1, this.gait.speed / 2.2) * (1 - this.aloft) - this.rising * this.aloft * 0.25 : 0; // it lags behind the bounce
      this.flick += ((this.gait ? Math.min(0.5, this.gait.speed * 0.07) + Math.max(0, this.gait.lift) * 0.8 : 0.45 * smoothstep(0.1, 0.5, s) * (1 - smoothstep(0.7, 1, s))) - this.flick) * 0.15;
      this.tail.position.copy(root);
      // Looking down it lies along the neck and onto the back, rather than falling through the head.
      const nod = smoothstep(0.1, 0.55, back.y), lie = v3(0, 1, 0).lerp(v3(0, 1, 0).applyQuaternion(this.head.quaternion), nod);
      orient(this.tail, lie.addScaledVector(back, -this.flick - 0.12 + sway + 0.3 * nod), back.negate());
    }
  }

  /** Raising and lowering, and swapping one thing for another by way of the pocket. */
  private reach(dt: number): void {
    if (!this.riding && !this.gait) this.raise = 0; const up = this.wanted !== null && (this.reading === null || this.reading === this.wanted);
    if (up && !this.reading) { this.reading = this.wanted; if (!this.prop) { this.prop = new THREE.Mesh(undefined, this.mat); this.pencil = new THREE.Mesh(handheld('pencil'), this.mat); for (const m of [this.prop, this.pencil]) { m.castShadow = this.top.castShadow; m.receiveShadow = true; this.rig.add(m); } } this.prop.geometry = handheld(this.reading!); }
    this.raise = clamp(this.raise + (up ? dt / 0.62 : -dt / 0.48), 0, 1); if (!up && this.raise === 0) { this.reading = null; if (!this.riding) this.palms.forEach((p, i) => { p.geometry = this.flat[i]; }); }
  }
  private parts(): THREE.Object3D[] { return [this.pelvis, this.torso, this.head, ...this.upper, ...this.fore, ...this.thigh, ...this.shin, ...this.cap, ...this.shoe, ...this.palms, this.club]; }
  private mix: { t: number; at: THREE.Matrix4; was: { p: THREE.Vector3; q: THREE.Quaternion }[] } | null = null;
  /** Straightening up from the ball to read something, and bending back to it, is one movement: every joint glides from where it was. */
  private changeover(dt: number, pose: () => void): void {
    const stands = this.gait !== null && !this.riding, turned = stands !== this.upright && (this.wanted !== null || this.reading !== null || (stands && this.ended > 0.08)) && !this.riding && !this.doing, dropped = !stands && this.self && this.ended > 0.15 && this.anim.s === 0 && !this.riding; this.upright = stands; this.ended = stands || this.riding ? 0 : this.anim.s;
    if (turned || dropped) {
      // The loose hands were put away during the swing: they start from where the hands on the club are, not from where they were last seen.
      if (this.hands.visible) [LEAD_WRIST, TRAIL_WRIST].forEach((w, i) => { this.palms[i].position.copy(w).applyQuaternion(this.club.quaternion).add(this.club.position); this.palms[i].quaternion.copy(this.fore[i].quaternion); });
      this.mix = { t: 0, at: this.rig.matrixWorld.clone(), was: this.parts().map((o) => ({ p: o.position.clone(), q: o.quaternion.clone() })) };
    }
    pose(); const m = this.mix; if (!m) return; m.t += dt; const k = smoothstep(0, 0.5, m.t); if (k >= 1 || this.riding || this.doing) { this.mix = null; return; }
    this.updateMatrixWorld(true); const move = this.rig.matrixWorld.clone().invert().multiply(m.at), turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(move));
    this.parts().forEach((o, i) => { o.position.lerpVectors(m.was[i].p.clone().applyMatrix4(move), o.position, k); o.quaternion.copy(turn.clone().multiply(m.was[i].q).slerp(o.quaternion, k)); });
  }
  /** One hand on something: `at` is what it holds, `along` runs from wrist to fingers, `palm` is the way the palm faces, `thumb` roughly where the thumb is. */
  private grasp(i: number, at: THREE.Vector3, along: THREE.Vector3, palm: THREE.Vector3, thumb: THREE.Vector3, k: number, shut: boolean): void {
    const q = along.clone().normalize(), c = palm.clone().addScaledVector(q, -palm.dot(q)).normalize(), x = new THREE.Vector3().crossVectors(q, c); if (x.dot(thumb) < 0) x.negate();
    const y = q.clone().negate(), z = new THREE.Vector3().crossVectors(x, y), side = z.dot(c) > 0 ? -1 : 1, size = this.handSize[i], hand = this.palms[i], was = hand.position.clone(), to = at.clone().addScaledVector(q, -(shut ? HOLD.y : 0.085) * size).addScaledVector(c, -(shut ? HOLD.z : 0.021) * size);
    // Out in front on the way up, not through the chest.
    hand.position.lerpVectors(was, to, k).add(v3(0.1 * Math.sin(k * Math.PI), 0, (i ? 1 : -1) * 0.05 * Math.sin(k * Math.PI)));
    hand.quaternion.slerp(new THREE.Quaternion().setFromRotationMatrix(M4.makeBasis(x, y, z)), k); if (k > 0.35) { hand.geometry = (shut ? this.shut : this.flat)[i]; hand.scale.set(1, 1, side); }
  }
  /** Over whatever they were doing standing or sitting: the thing in hand comes up, and their eyes go to it. */
  private poseLook(k: number): void {
    const b = this.b, what = this.reading!, T = this.torso.quaternion, up = v3(0, 1, 0), f = v3(1, 0, 0).applyQuaternion(T).setY(0).normalize(), r = v3(0, 0, 1).applyQuaternion(T).setY(0).normalize(), t = this.time + this.phase, spine = v3(0, 1, 0).applyQuaternion(T), C = this.torso.position.clone().addScaledVector(spine, b.chest);
    const sh = [-1, 1].map((s) => C.clone().addScaledVector(r, s * b.shoulder)), prop = this.prop!, pencil = this.pencil!, seen = !this.self || this.shown === 'all'; prop.visible = seen && k > 0.12; pencil.visible = prop.visible && what === 'card'; prop.scale.setScalar(smoothstep(0.12, 0.45, k));
    // Reading, they look up at the course now and then. Through the glass they hold still.
    const beat = t % 6.4, off = what === 'book' ? smoothstep(4.4, 4.9, beat) * (1 - smoothstep(5.8, 6.3, beat)) : 0, scan = what === 'scope' ? 0 : 0.1 * Math.sin(t * 1.1) * (1 - off), nod = what === 'scope' ? 0.03 : lerp(what === 'book' ? 0.46 : 0.54, 0.02, off);
    const eyes = f.clone().addScaledVector(r, scan * k).normalize(); { const to = new THREE.Object3D(); orient(to, up.clone().addScaledVector(eyes, Math.tan(nod)).normalize(), eyes); this.head.quaternion.slerp(to.quaternion, k); }
    const H = this.head.position, hints = [v3(-0.25, -1, -0.75), v3(-0.35, -1, 0.7)];
    if (what === 'scope') {
      const at = H.clone().addScaledVector(f, LOOK_EYE.x).addScaledVector(up, LOOK_EYE.y).addScaledVector(r, -LOOK_EYE.z); at.y += 0.0012 * Math.sin(t * 1.3);
      this.grasp(0, at, up.clone().multiplyScalar(0.86).addScaledVector(r, 0.42).addScaledVector(f, 0.1), r.clone().multiplyScalar(0.9).addScaledVector(up, -0.4), f.clone().negate(), k, true);
      const q = new THREE.Quaternion().setFromRotationMatrix(M4.makeBasis(f, up, r)); this.carry(prop, 0, at, q, k);
    } else {
      const wide = what === 'card', at = H.clone().addScaledVector(f, wide ? 0.27 : 0.29).addScaledVector(up, wide ? -0.29 : -0.235).addScaledVector(r, wide ? 0 : -0.045), n = H.clone().addScaledVector(f, 0.09).sub(at).normalize(), top = up.clone().addScaledVector(n, -up.dot(n)).normalize(), across = new THREE.Vector3().crossVectors(top, n).normalize();
      // It lies on the open hand, which comes from below on the outside.
      const under = at.clone().addScaledVector(across, wide ? -0.045 : -0.03).addScaledVector(top, -0.022).addScaledVector(n, wide ? -0.004 : -0.002);
      this.grasp(0, under, top.clone().multiplyScalar(0.72).addScaledVector(across, 0.62), n, across.clone().negate(), k, false);
      this.carry(prop, 0, at, new THREE.Quaternion().setFromRotationMatrix(M4.makeBasis(across, top, n)), k);
      if (wide) {
        // Down it goes: a few strokes of the pencil, a pause, and on to the next box.
        const w = t % 3.6, busy = smoothstep(0.3, 0.6, w) * (1 - smoothstep(2.1, 2.5, w)), tip = at.clone().addScaledVector(across, 0.022 + 0.007 * Math.sin(t * 9) * busy).addScaledVector(top, -0.008 + 0.006 * Math.sin(t * 13) * busy).addScaledVector(n, 0.003 + 0.02 * (1 - busy)), D = n.clone().multiplyScalar(0.8).addScaledVector(across, 0.5).addScaledVector(top, -0.12).normalize(), held = tip.clone().addScaledVector(D, 0.05), q1 = across.clone().multiplyScalar(-0.6).addScaledVector(top, 0.9); q1.addScaledVector(D, -q1.dot(D)).normalize(); const curl = new THREE.Vector3().crossVectors(D, q1); if (curl.dot(across) > 0) curl.negate();
        this.grasp(1, held, q1, curl, D, k, true);
        const q = new THREE.Quaternion().setFromUnitVectors(up, D); this.carry(pencil, 1, tip, q, k); pencil.scale.copy(prop.scale);
        // The club waits under the arm.
        const from = this.club.position.clone(), as = this.club.quaternion.clone(); this.placeClub(C.clone().addScaledVector(f, -0.17).addScaledVector(up, -0.07).addScaledVector(r, -b.shoulder - 0.045), f.clone().multiplyScalar(0.72).addScaledVector(up, -0.7).addScaledVector(r, -0.1).normalize(), up); this.club.position.lerpVectors(from, this.club.position.clone(), k); this.club.quaternion.copy(as.slerp(this.club.quaternion, k));
      }
    }
    const ends = [0, 1].map((i) => this.palms[i].position.clone()), front = f.clone(); const old = [this.upper[1].position.clone(), this.upper[1].quaternion.clone(), this.fore[1].position.clone(), this.fore[1].quaternion.clone(), this.cap[1].position.clone(), this.cap[1].quaternion.clone()] as const;
    this.arms(sh, ends, hints, front);
    if (what !== 'card') { this.upper[1].position.copy(old[0]); this.upper[1].quaternion.copy(old[1]); this.fore[1].position.copy(old[2]); this.fore[1].quaternion.copy(old[3]); this.cap[1].position.copy(old[4]); this.cap[1].quaternion.copy(old[5]); } // the other arm goes on hanging with the club in it
  }
  /** Something in a hand stays in it on the way up. */
  private carry(o: THREE.Object3D, i: number, at: THREE.Vector3, q: THREE.Quaternion, k: number): void { const near = this.palms[i].position.clone().add(v3(0.02, -0.08 * (1 - k), 0)); o.position.lerpVectors(near, at, smoothstep(0.3, 1, k)); o.quaternion.copy(q); }

  /** Neither arm can stretch: bring the hands back to what the shoulders allow. */
  private within(mid: THREE.Vector3, shoulders: THREE.Vector3[], at: () => THREE.Vector3[], R: number): THREE.Vector3[] {
    let wrists = at(); for (let n = 0; n < 8; n++) { let moved = false; shoulders.forEach((sh, i) => { const v = wrists[i].clone().sub(sh), over = v.length() - R; if (over > 0.0003) { mid.addScaledVector(v.normalize(), -over); wrists = at(); moved = true; } }); if (!moved) break; } return wrists;
  }
  /** Arms, given both shoulders and wrists. `out` spreads the elbows. */
  private arms(shoulders: THREE.Vector3[], wrists: THREE.Vector3[], hints: THREE.Vector3[], front: THREE.Vector3, /** Which way the front of each upper arm and forearm looks, where the arm goes up past level: straight ahead would then be the other side of it. */ facing?: [THREE.Vector3, THREE.Vector3][]): void {
    const up = v3(0, 1, 0).applyQuaternion(this.torso.quaternion), across = v3(0, 0, 1).applyQuaternion(this.torso.quaternion);
    for (let i = 0; i < 2; i++) {
      const high = smoothstep(0.15, 0.95, wrists[i].clone().sub(shoulders[i]).normalize().dot(up)) * 0.06; // the shoulder rises with the arm
      if (high) shoulders[i].addScaledVector(up, high).addScaledVector(across, (i ? -1 : 1) * high * 0.3);
      const elbow = solveJoint(shoulders[i], wrists[i], this.b.upper, this.b.fore, hints[i], v3());
      bone(this.upper[i], shoulders[i], elbow, facing?.[i][0] ?? front); bone(this.fore[i], elbow, wrists[i], facing?.[i][1] ?? front);
      this.cap[i].position.copy(shoulders[i]); this.cap[i].quaternion.setFromAxisAngle(OUT, i ? -SPREAD : SPREAD).premultiply(this.torso.quaternion).slerp(this.upper[i].quaternion, 0.5);
    }
  }
  private leg(i: number, hip: THREE.Vector3, ankle: THREE.Vector3, f: THREE.Vector3, up: number, hint: THREE.Vector3): void {
    const knee = solveJoint(hip, ankle, this.b.thigh, this.b.shin, hint, v3());
    bone(this.thigh[i], hip, knee, f); bone(this.shin[i], knee, ankle, f);
    this.shoe[i].position.copy(ankle);
    orient(this.shoe[i], v3(0, Math.cos(up), 0).addScaledVector(f, Math.sin(up)), f.clone().multiplyScalar(Math.cos(up)).add(v3(0, -Math.sin(up), 0)));
  }

  private stances = new Map<string, { dist: number; roll: number; open: number }>();
  /** How far from the ball to stand with a club so both arms hang straight, and how far the trail shoulder drops to let the lower hand reach. */
  private stance(id: string, butt: THREE.Vector3, D: THREE.Vector3, toe: THREE.Vector3, tilt: number, hipY: number): { dist: number; roll: number; open: number } {
    const known = this.stances.get(id); if (known) return known;
    const b = this.b, R = b.upper + b.fore - STRAIGHT; this.placeClub(butt, D, toe); const wrists = [LEAD_WRIST, TRAIL_WRIST].map((p) => p.clone().applyQuaternion(this.club.quaternion).add(this.club.position));
    let best = { dist: 0, roll: 0, open: 0 }, off = Infinity;
    for (let u = 0; u <= 1; u += 0.05) {
      const roll = 0.03 + 0.19 * u, open = 0.3 * u, spine = v3(Math.sin(tilt), Math.cos(tilt), roll).normalize(), right = v3(Math.cos(tilt), -Math.sin(tilt), 0).applyAxisAngle(spine, open).cross(spine).normalize();
      const back = wrists.map((q, i) => { const o = spine.clone().multiplyScalar(b.chest).addScaledVector(right, (i ? 1 : -1) * b.shoulder), y = hipY + o.y - q.y, z = o.z + HIP_BUMP - q.z; return o.x - q.x + Math.sqrt(Math.max(0.0025, R * R - y * y - z * z)); });
      if (Math.abs(back[0] - back[1]) < off) { off = Math.abs(back[0] - back[1]); best = { dist: Math.min(...back) - 0.02, roll, open }; }
    }
    this.stances.set(id, best); return best;
  }

  private poseSwing(s: number, w: number): void {
    // Longer clubs are held a touch flatter than they are built, as everyone does, or the hands would be up by the chest.
    const b = this.b, club = getClub(this.club.clubId), L = club.length, lie = (lieAngle(club) - (this.her ? 9 : 7) * smoothstep(0.84, 1.12, L)) * DEG;
    const idle = this.anim.busy ? 0 : Math.sin(this.time * 1.5 + this.phase);
    // A putt is a swing of the shoulders alone: hips, knees and feet stay exactly as they were.
    const putt = club.kind === 'putter', legs = putt ? 0 : 1; if (putt) w = 0;
    const a = Math.abs(s), back = Math.max(0, -s), fin = legs * smoothstep(0.3, 1, s), rise = legs * smoothstep(0.02, 0.5, s), eyeing = this.gaze * (1 - smoothstep(0.02, 0.3, a));

    // Address geometry from the club: butt of the grip, then the body behind it.
    const butt = v3(-L * Math.cos(lie), L * Math.sin(lie), 0);
    const lean0 = lerp(36, 31, clamp((L - 0.87) / 0.27, 0, 1)), { dist, roll, open } = this.stance(club.id, butt, butt.clone().negate().normalize(), v3(Math.sin(lie), Math.cos(lie), 0), lean0 * DEG, b.stand - 0.05), set = 1 - smoothstep(0, 0.4, a);
    // Weight loads onto the trail side, sinks as the downswing starts, then the legs push up through the ball.
    const squat = w * smoothstep(0.02, 0.45, back) * 0.045;
    const P = v3(-dist + fin * 0.06 - 0.02 * (1 - fin), b.stand - 0.05 - squat + 0.03 * rise + 0.01 * fin + idle * 0.0015, 0.04 * back * legs * (1 - w) - 0.075 * w * (1 - fin) - 0.15 * fin + HIP_BUMP * set * (1 - w));
    const tilt = (lerp(lean0, 2, fin) - 3.5 * eyeing) * DEG;
    const spine = v3(Math.sin(tilt), Math.cos(tilt), 0.03 + 0.03 * back + Math.max((roll - 0.03) * set, 0.13 * w) * (1 - fin) + 0.02 * fin).normalize();
    // Hips lead, chest follows: both are already opening while the arms are still coming down.
    const hipLead = 40 * w, chestLead = 16 * w;
    const hipTurn = legs * (s < 0 ? s * 48 + hipLead : hipLead + smoothstep(0, 1, s) * (92 - hipLead)) * DEG, turn = (s < 0 ? s * 96 + chestLead : chestLead + Math.pow(s, 0.8) * (108 - chestLead)) * DEG * (putt ? 0.2 : 1) + open * set * (1 - w) + 9 * DEG * eyeing;
    // Through the ball the hips drive on toward the target while the chest stays behind them, more so for her; both stand up out of it.
    const crunch = legs * smoothstep(0, 0.22, s) * (1 - smoothstep(0.38, 0.85, s)) * (this.her ? 0.2 : 0.13);

    P.z -= crunch * 0.3; spine.z += crunch; spine.normalize();
    const front = v3(Math.cos(tilt), -Math.sin(tilt), 0);
    const facing = (r: number, axis: THREE.Vector3) => front.clone().applyAxisAngle(axis, r);
    const pelvisUp = v3(Math.sin(tilt * 0.72), Math.cos(tilt * 0.72), 0).lerp(spine, fin).normalize();
    this.pelvis.position.copy(P); orient(this.pelvis, pelvisUp, facing(hipTurn, pelvisUp));
    this.torso.position.copy(P); orient(this.torso, spine, facing(turn, spine));
    const chestFront = v3(1, 0, 0).applyQuaternion(this.torso.quaternion), right = v3(0, 0, 1).applyQuaternion(this.torso.quaternion);
    const C = P.clone().addScaledVector(spine, b.chest);
    const lead = C.clone().addScaledVector(right, -b.shoulder), trail = C.clone().addScaledVector(right, b.shoulder);
    if (putt) for (const q of [lead, trail]) q.sub(C).applyAxisAngle(v3(1, 0, 0), s * 128 * 0.85 * DEG).add(C); // the shoulders rock like the beam of a scale

    // Hands and club travel through the positions of a real swing; coming down the club lags behind the hands.
    const D0 = butt.clone().negate().normalize(), mid0 = butt.clone().addScaledVector(D0, 0.09), k = (b.upper + b.fore) / 0.557;
    const C0 = v3(-dist - 0.02 + Math.sin(tilt) * b.chest, b.stand - 0.05 + Math.cos(tilt) * b.chest, 0);
    const near = smoothstep(0, 0.45, a), path = s < 0 ? BACKSWING : FOLLOW;
    const mid = keyed(path, a, 1, mid0.clone().sub(C0).divideScalar(k)).multiplyScalar(k).add(C0.lerp(C, near));
    mid.y += smoothstep(0.62, 1, back) * (this.her ? 0.13 : 0.09); mid.z -= smoothstep(0.62, 1, back) * 0.05; // hands high over the trail shoulder
    const late = s < 0 ? Math.pow(a, 1 - 0.48 * w) : a;
    const D = keyed(path, late, 2, D0).normalize(), toe0 = v3(Math.sin(lie), Math.cos(lie), 0);
    const toe = keyed(path, late, 3, toe0);
    if (putt) { // Arms and putter hang from the shoulders and swing as one, a pendulum, low to the ground.
      const swing = new THREE.Quaternion().setFromAxisAngle(v3(1, 0, 0), s * 128 * DEG), hub = v3(-dist - 0.02 + Math.sin(tilt) * b.chest, b.stand - 0.05 + Math.cos(tilt) * b.chest, 0);
      mid.copy(mid0).sub(hub).applyQuaternion(swing).add(hub); D.copy(D0).applyQuaternion(swing); toe.copy(toe0).applyQuaternion(swing);
    }
    // Neither arm can stretch: bring the hands back to what the shoulders allow.
    const wristsAt = () => {
      this.placeClub(mid.clone().addScaledVector(D, -0.09), D, toe);
      return [LEAD_WRIST, TRAIL_WRIST].map((p) => p.clone().applyQuaternion(this.club.quaternion).add(this.club.position));
    };
    const lean = putt ? 0 : handsAhead(s, w);
    if (lean > 0.001) { const head = mid.clone().addScaledVector(D, L - 0.09); mid.z -= lean; D.copy(head).sub(mid).normalize(); }
    let wrists = wristsAt(); const R = b.upper + b.fore - STRAIGHT;
    // Through the ball the hands belong to the club, so the body gives way until the arms are straight.
    const own = putt ? 0 : 1 - smoothstep(0.03, 0.22, a); if (own > 0) {
      const give = Math.max(...[lead, trail].map((sh, i) => { const y = sh.y - wrists[i].y, z = sh.z - wrists[i].z; return wrists[i].x - Math.sqrt(Math.max(0.0025, R * R - y * y - z * z)) - sh.x; }));
      const by = clamp(give, -0.14, 0.1) * own; for (const p of [P, C, lead, trail, this.pelvis.position, this.torso.position]) p.x += by;
    }
    // Away from it the hands reach out: the lead arm stays straight to the top, both are long just after impact, then the lead one folds.
    const far = putt ? 0 : s < 0 ? smoothstep(0.02, 0.09, a) : smoothstep(0.03, 0.14, a) * (1 - smoothstep(0.34, 0.62, s)); if (far > 0) {
      const was = mid.clone(); if (s < 0) { const v = wrists[0].clone().sub(lead), l = v.length(); if (l < R) mid.addScaledVector(v.normalize(), (R - l) * far); } else for (let n = 0; n < 7; n++) { const q = this.within(mid, [lead, trail], wristsAt, R), v = q[0].clone().sub(lead), l = v.length(); if (l > R - 0.002) break; mid.addScaledVector(v.normalize(), R - l); }
      if (s > 0) mid.lerpVectors(was, mid, far); wrists = wristsAt();
    }
    wrists = this.within(mid, [lead, trail], wristsAt, R);
    // If that would put the club head in the turf, they stand up a little.
    const dig = clamp(0.004 - (mid.y + D.y * (L - 0.09)), 0, 0.1) * (s < 0 ? lerp(1, smoothstep(0, 0.15, a), w) : 1); if (dig) { for (const p of [P, C, lead, trail, mid, this.pelvis.position, this.torso.position]) p.y += dig; wrists = wristsAt(); }

    const down = v3(0, -1, 0).addScaledVector(chestFront, -0.25), wide = smoothstep(0.35, 1, a);
    this.arms([lead, trail], wrists, [
      down.clone().addScaledVector(right, -0.55 - 0.35 * fin).addScaledVector(chestFront, 0.5 * fin),
      down.clone().addScaledVector(right, 0.55 + 0.35 * wide * (s < 0 ? 1 : -1)).addScaledVector(chestFront, s < 0 ? 0.1 * wide : 0.7 * wide),
    ], chestFront);

    // Head stays on the ball through impact, then turns to watch it go, however short the shot; so it does to find the target beforehand.
    const watch = Math.max(legs * smoothstep(0.22, 0.75, s), this.gaze);
    const hp = C.clone().addScaledVector(spine, b.chest * 0.445).add(v3(0.03, 0.045, 0));
    this.head.position.copy(hp);
    const look = v3(-hp.x * 0.9, -hp.y * 0.6, 0).normalize().lerp(putt ? v3(0.2, -0.2, -1) : v3(lerp(0.12, 0.2, eyeing), lerp(0.08, 0.0, eyeing), -1), watch).normalize();
    const headUp = v3(0, 1, 0).addScaledVector(spine, 0.6);
    headUp.addScaledVector(look, -headUp.dot(look));
    orient(this.head, headUp, look);

    // Legs: lead leg posts up straight, trail knee kicks in and the heel comes up onto the toe.
    const width = club.kind === 'driver' ? 0.235 : club.kind === 'putter' ? 0.13 : 0.185;
    const hipRight = v3(0, 0, 1).applyQuaternion(this.pelvis.quaternion);
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      const hip = P.clone().addScaledVector(hipRight, side * b.hip).add(v3(0, -0.06, 0));
      const roll = i && !putt ? Math.max(smoothstep(0, 0.8, s), w * 0.3 * (1 - smoothstep(0.05, 0.6, back))) : 0, up = roll * 1.2;
      const yaw0 = i ? -0.12 : 0.32, yaw = yaw0 + roll * 1.3, f = v3(Math.cos(yaw), 0, -Math.sin(yaw));
      const toe = v3(-dist + 0.045 + Math.cos(yaw0) * 0.15, 0, side * width - Math.sin(yaw0) * 0.15 - (i ? 0.06 * fin : 0));
      const ankle = toe.addScaledVector(f, -0.15 * Math.cos(up)).add(v3(0, 0.095 * Math.cos(up) + 0.15 * Math.sin(up), 0));
      this.leg(i, hip, ankle, f, up, v3(Math.cos(yaw) + 0.2, 0.1, -Math.sin(yaw) * (0.4 + roll)));
    }
  }

  private poseSit(steer: number | null): void {
    const b = this.b, P = v3(0, 0.6, 0), f = v3(1, 0, 0), spine = v3(-Math.tan(LEAN), 1, 0).normalize(), breath = Math.sin(this.time * 1.5 + this.phase) * 0.002; // both lie back against the seat
    this.pelvis.position.copy(P); orient(this.pelvis, v3(-0.3, 1, 0), f);
    this.torso.position.copy(P); orient(this.torso, spine, f);
    const C = P.clone().addScaledVector(spine, b.chest + breath), right = v3(0, 0, 1);
    this.head.position.copy(C).addScaledVector(spine, b.chest * 0.445).add(v3(0.03, 0.045, 0)); orient(this.head, v3(0.02, 1, 0), v3(1, 0, (steer ?? 0) * 0.3 * this.rig.scale.x).normalize());
    for (let i = 0; i < 2; i++) { const side = i ? 1 : -1; this.leg(i, P.clone().addScaledVector(right, side * b.hip).add(v3(0.02, -0.02, 0)), this.riding?.chair ? v3(0.47 + (i ? 0.05 : 0), 0.09, side * 0.12) : v3(0.56 + (i ? 0.03 : 0), 0.19, side * 0.13), v3(1, 0, side * 0.12).normalize(), this.riding?.chair ? 0 : -0.12, v3(0.3, 1, side * 0.12)); }
    const sh = [-1, 1].map((k) => C.clone().addScaledVector(right, k * b.shoulder)), turn = -(steer ?? 0) * WHEEL_TURN * this.rig.scale.x, c = Math.cos(WHEEL.lean), n = Math.sin(WHEEL.lean);
    // The driver's hands close round the rim and go with it: clockwise, as the driver sees it, for a right turn. A passenger's lie on the thighs.
    const away = v3(c, -n, 0), wrists: THREE.Vector3[] = [];
    [-1, 1].forEach((k, i) => {
      const palm = this.palms[i]; palm.geometry = (steer === null ? this.flat : this.shut)[i];
      if (steer === null) { palm.quaternion.setFromRotationMatrix(M4.makeBasis(v3(0, 0, -1), v3(-1, 0, 0), v3(0, 1, 0))); palm.scale.set(k, 1, 1); wrists.push(v3(0.25, 0.683, k * 0.125)); }
      else {
        // Where the arm runs out the hand lets the rim slide through it, after the shoulder has come forward a little.
        const s = this.handSize[i], long = b.upper + b.fore - 0.012, w = v3();
        for (let part = 1; ; part -= 0.05) {
          const a = turn * part + (k > 0 ? 0.15 : Math.PI - 0.15), out = v3(Math.sin(a) * n, Math.sin(a) * c, Math.cos(a)), up = v3(Math.cos(a) * n, Math.cos(a) * c, -Math.sin(a)).multiplyScalar(k);
          w.set(WHEEL.ahead, WHEEL.up, 0).addScaledVector(out, WHEEL.r + HOLD.z * s).addScaledVector(away, -HOLD.y * s); const over = w.distanceTo(sh[i]) - long; if (over > 0.05 && part > 0.05) continue;
          if (over > 0) sh[i].addScaledVector(w.clone().sub(sh[i]).normalize(), over);
          palm.quaternion.setFromRotationMatrix(M4.makeBasis(up, away.clone().negate(), up.clone().cross(away).negate())); palm.scale.set(1, 1, k); break;
        }
        wrists.push(w);
      }
      palm.position.copy(wrists[i]);
    });
    this.arms(sh, wrists, [-1, 1].map((k) => v3(-0.4, -1, k * 0.8)), f);
  }

  private aloft = 0; private rising = 0; private wasLift = 0; private peak = 0; private landed = 9; private hard = 0; private leader = 0;
  /** What a jump is doing: how far into the air pose they are, whether going up or coming down, and the give in the knees on landing. */
  private jumping(dt: number): void {
    const g = this.gait; this.landed += dt; if (!g || dt <= 0) { if (!g) { this.aloft = 0; this.wasLift = 0; this.peak = 0; } return; }
    const up = g.lift > 0.02, was = this.wasLift > 0.02; if (up && !was) { this.peak = 0; this.rising = 1; this.leader = Math.cos(g.stride) >= 0 ? 0 : 1; }
    if (up) { this.peak = Math.max(this.peak, g.lift); this.rising += (clamp((g.lift - this.wasLift) / dt / 3.3, -1, 1) - this.rising) * (1 - Math.exp(-dt * 20)); }
    if (!up && was) { this.landed = 0; this.hard = smoothstep(0.08, 0.55, this.peak); }
    this.aloft += ((up ? 1 : 0) - this.aloft) * (1 - Math.exp(-dt * (up ? 17 : 26))); this.wasLift = g.lift;
  }

  /** Strolling, running, jumping or just standing with a club in hand. The feet are under the origin. */
  /** The speed the legs show, which follows the real one without a jolt. */ private pace = 0;
  private poseWalk(g: Gait): void {
    const b = this.b, her = this.her, pace = this.pace, go = smoothstep(0, 1, pace), run = smoothstep(2.25, 3.5, pace), fast = smoothstep(3.2, 5.6, pace), walk = go * (1 - run), air = this.aloft, on = 1 - air, up = this.rising;
    const c = Math.cos(g.stride), n = Math.sin(g.stride), breath = Math.sin(this.time * 1.5 + this.phase) * (1 - go), idle = Math.sin(this.time * 0.55 + this.phase) * (1 - go);
    const give = this.landed < 0.6 ? (this.landed / 0.09) * Math.exp(1 - this.landed / 0.09) * this.hard : 0;

    // Feet first. A planted foot stays where it landed while the body goes over it: down on the heel, flat, then up on the toe.
    const travel = 4 * strideLength(pace), brisk = smoothstep(1.2, 2.5, pace), duty = lerp(0.605 - 0.05 * brisk, lerp(0.35, 0.25, fast), run), front = lerp(0.31 + 0.045 * brisk, lerp(0.27, 0.3, fast), run), rise0 = lerp(0.31, lerp(0.15, 0.105, fast), run);
    const planted = (t: number): Step => {
      const flat = front - travel * t, heel = Math.max(0, (t - rise0) / (duty - rise0)), pitch = lerp(-0.34, -0.06, run) * (1 - smoothstep(0, lerp(0.11, 0.045, run), t)) + lerp(1.08, 1.12, run) * heel ** lerp(2, 1.8, run) * lerp(1, 1.8 - 0.8 * heel, run), d = pitch > 0 ? 0.16 : -0.055, co = Math.cos(pitch), si = Math.sin(pitch);
      return [flat + d * (1 - co) + SOLE_UP * si, d * si + SOLE_UP * co, pitch];
    };
    const off = planted(duty), down = planted(0), E = 0.004, speedAt = (a: Step, z: Step) => z.map((v, d) => ((v - a[d]) / E) * (1 - duty)) as Step, leave = speedAt(planted(duty - E), off), land = speedAt(down, planted(E));
    land[2] = 0; land[1] = Math.min(0, land[1]);
    const swing: [number, Step][] = [[0, off], ...SWING_WALK.map(([u, w], k): [number, Step] => { const [ru, r] = SWING_RUN[k]; return [lerp(u, ru, run), [lerp(off[0], down[0], lerp(w[0], r[0], run)), lerp(w[1], lerp(w[1], r[1], 0.62 + 0.38 * fast), run), lerp(w[2], r[2], run)]]; }), [1, down]];
    const feet = [0, 1].map((i): Step => {
      const t = (((g.stride / TURN + (i ? 0.5 : 0)) % 1) + 1) % 1, s = t < duty ? planted(t) : through(swing, (t - duty) / (1 - duty), leave, land), lead = i === this.leader, far = go;
      // In the air: the push off the toes, knees drawn up over the top, then reaching for the ground. On the run it is a leap.
      const top = 1 - Math.abs(up), rise = Math.max(0, up), fall = Math.max(0, -up);
      const jx = lerp(lead ? 0.1 : -0.07, lead ? 0.34 : -0.42, far) * (top + 0.75 * rise) + fall * lerp(lead ? 0.07 : 0.0, lead ? 0.3 : -0.3, far);
      const jy = SOLE_UP + top * lerp(lead ? 0.23 : 0.17, lead ? 0.27 : 0.31, far) + rise * (lead ? lerp(0.05, 0.22, far) : 0.05) + fall * (lead ? 0.015 : lerp(0.02, 0.2, far));
      const jp = lerp(lead ? 0.45 : 0.6, lead ? 0.1 : 1.15, far) * top + rise * (lead ? lerp(0.8, 0.25, far) : 0.85) + fall * (lead ? 0.02 : lerp(0.2, 0.8, far));
      return [(s[0] * go - 0.02 * (1 - go)) * on + jx * air, lerp(SOLE_UP, s[1], go) * on + jy * air, s[2] * go * on + jp * air];
    });

    // Hips: lowest just after a foot lands, highest as the legs pass; over the standing foot, turning with the leading leg, the free side dropping a little.
    const over = -n * go * on, turn = c * (her ? 0.19 : 0.12) * lerp(1, 1.3, run) * go * on, list = over * lerp(her ? 0.085 : 0.04, 0.05, run);
    const P = v3(0.012 * run, b.stand + 0.004 - (0.008 + 0.01 * brisk) * walk - 0.034 * run * on - Math.cos(g.stride * 2 - lerp(0.75, 1.5, run)) * lerp(her ? 0.017 : 0.019, 0.036, run) * go * on - give * lerp(0.13, 0.08, go) + 0.012 * air, over * lerp(her ? 0.02 : 0.024, 0.01, run) + idle * 0.008);
    const f = v3(1, 0, 0), hipF = v3(Math.cos(turn), 0, Math.sin(turn)), hips = v3(lerp(0.01, 0.07, run) + give * 0.2, 1, -list).normalize();
    // A straight standing leg decides how high the hips can be; they ease under that limit rather than bump into it.
    const side = v3(0, 0, 1).applyAxisAngle(v3(0, 1, 0), -turn), hipAt = (i: number) => P.clone().addScaledVector(side, (i ? 1 : -1) * b.hip).add(v3(0, -0.06 + (i ? 1 : -1) * list * b.hip, 0)), wide = (i: number) => (i ? 1 : -1) * lerp(0.1, lerp(her ? 0.058 : 0.082, 0.05, run), go * on) * (1 + 0.25 * air), L = (b.thigh + b.shin) * 0.994;
    const soft = 0.009; let over2 = 1; for (let i = 0; i < 2; i++) { const h = hipAt(i), dx = feet[i][0] - h.x, dz = wide(i) - h.z; over2 += Math.exp(Math.min(9, (h.y - feet[i][1] - Math.sqrt(Math.max(0.05, L * L - dx * dx - dz * dz))) / soft)); } P.y -= soft * Math.log(over2);
    this.pelvis.position.copy(P); orient(this.pelvis, hips, hipF);
    for (let i = 0; i < 2; i++) { const k = i ? 1 : -1, [x, y, pitch] = feet[i], out = lerp(0.14, her ? 0.03 : 0.1, go); this.leg(i, hipAt(i), v3(x, y, wide(i)), v3(1, 0, k * out).normalize(), pitch, v3(1, 0.05, k * (0.05 + give * 0.25 + air * 0.08))); }

    // Chest: turns against the hips. He rolls his shoulders over the standing foot; she stays tall and lets the hips do it.
    const chest = c * lerp(her ? 0.13 : 0.17, 0.24, run) * go * on, spine = v3(lerp(0.02 + (her ? 0.005 : 0.03) * go, 0.17, run) + give * 0.3 + air * (0.05 + 0.08 * Math.max(0, -up)), 1, over * lerp(her ? -0.012 : 0.04, 0.015, run) + idle * 0.006).normalize();
    this.torso.position.copy(P); orient(this.torso, spine, v3(Math.cos(chest), 0, -Math.sin(chest)));
    const C = P.clone().addScaledVector(spine, b.chest + breath * 0.002), right = v3(0, 0, 1).applyQuaternion(this.torso.quaternion);
    // The head stays level and looks ahead whatever the body does under it.
    this.head.position.copy(C).addScaledVector(spine, b.chest * 0.445).add(v3(0.012, 0.045, 0));
    orient(this.head, v3(0.02 + 0.04 * run + give * 0.1, 1, over * (her ? 0.012 : -0.008)), this.glance ? v3(Math.cos(this.glance), 0, Math.sin(this.glance)) : f);

    // Arms swing against the legs from the shoulder; the forearm follows late and bends on the way forward. The trail hand carries the club by its middle.
    const sh = [-1, 1].map((k) => C.clone().addScaledVector(right, k * b.shoulder)), outs: THREE.Vector3[] = [], facing: [THREE.Vector3, THREE.Vector3][] = [], flop: number[] = [], late = 0.45;
    const wrists = [0, 1].map((i) => {
      const k = i ? 1 : -1, way = i ? 1 : -1, much = i ? 0.62 : 1, lag = way * Math.cos(g.stride - late), ahead = way * Math.cos(g.stride - 0.12);
      const swing = lerp(ahead * (her ? 0.46 : 0.36) + 0.02, ahead * 0.72 - 0.22, run) * go * much, bend = lerp(0.16 + ((her ? 0.2 : 0.24) + (her ? 0.24 : 0.14) * lag) * go, (i ? 1.0 : 1.5) + 0.2 * lag, run), open = lerp(her ? 0.13 : 0.19, 0.2, run);
      const top = 1 - Math.abs(up), rise = Math.max(0, up), fall = Math.max(0, -up), m = i ? 0.65 : 1;
      const a = swing * on + air * m * lerp(rise * 0.75 + top * 0.55 + fall * 0.1, (i === this.leader ? -0.55 : 0.75) * (1 - 0.6 * fall), go) - give * 0.35 * m, e = bend * on + air * lerp(0.75 * rise + 0.6 * top + 0.45 * fall, 0.9, go) + give * 0.5, o = open * on + air * (0.22 + 0.4 * top + 0.5 * fall) * (i ? 0.7 : 1) + give * 0.2 + this.skirt * 0.13;
      const limb = (q: number, w: number, l: number) => v3(Math.sin(q) * Math.cos(w), -Math.cos(q) * Math.cos(w), k * Math.sin(w)).multiplyScalar(l), upper = limb(a, o, b.upper), wrist = upper.clone().add(limb(a + e, o * 0.55 - 0.22 * run * on * Math.max(0, ahead), b.fore));
      outs.push(upper.clone().addScaledVector(wrist, -0.5).add(v3(-0.02, -0.004, k * 0.01))); flop.push(i ? 0 : ((her ? 0.42 : 0.2) * walk + 0.1 * run) * way * Math.sin(g.stride - late) * on - 0.12);
      facing.push([v3(Math.cos(a), Math.sin(a), 0), v3(Math.cos(a + e), Math.sin(a + e), 0)]); return wrist.add(sh[i]);
    });
    const push = this.stands ? this.grip : 0; if (push) wrists.forEach((w, i) => { w.lerp(v3(0.43, 0.99, (i ? 1 : -1) * 0.19), push); outs[i].normalize().lerp(v3(-0.6, -1, (i ? 1 : -1) * 0.6), push); });
    this.arms(sh, wrists, outs, f, push ? undefined : facing);
    for (let i = 0; i < 2; i++) { this.palms[i].position.copy(wrists[i]); this.palms[i].quaternion.setFromAxisAngle(OUT_Z, flop[i] * (1 - push)).multiply(this.fore[i].quaternion); this.palms[i].scale.set(1, 1, i ? 1 : -1); }
    this.carryClub(v3(1, -0.3 + c * 0.1 * go * on + 0.25 * Math.max(run, air), 0.05), this.club.length * 0.25, v3(0.3, 1, 0), push > 0);
  }

  /** Where the club head meets the ground when it is slammed. */
  slamSpot(out: THREE.Vector3): THREE.Vector3 { this.updateMatrixWorld(); return this.rig.localToWorld(out.set(1.12, 0, 0.02)); }
  /** Standing in one place doing something with the upper body. Feet under the origin, facing +X. */
  private poseAct(act: Act, t: number): void {
    const b = this.b, breath = Math.sin(this.time * 1.5 + this.phase), wave = (f: number, o = 0) => Math.sin(t * f + o), L = this.club.length;
    let lean = 0.03, sink = 0, turn = this.glance * 0.45, nod = 0.02, look = this.glance * 0.65, hop = 0, spread = 0.1, stagger = 0.02, shrug = 0, tilt = 0, handsShut = false; const len: number = this.tool?.userData.length ?? 0, long = len > 1, lead = v3(), trail = v3(); let out = [v3(-1, -0.35, -0.5), v3(-1, -0.35, 0.5)], stick: [THREE.Vector3, THREE.Vector3] | null = null;
    const hang = (i: number) => v3(0.05, -(b.upper + b.fore) * (0.985 - this.skirt * 0.012), (i ? 1 : -1) * (0.075 + this.skirt * 0.058));
    // First as offsets from each shoulder; later measured from the ground when the hands hold something.
    let from: 'shoulder' | 'ground' = 'shoulder'; lead.copy(hang(0)); trail.copy(hang(1));
    if (act === 'clap') {
      const k = bump(t, 0, ACT_SECONDS.clap), open = 0.03 + 0.11 * Math.pow(Math.abs(wave(14.5)), 0.7); lean = 0.05 + 0.02 * wave(7); nod = 0.05 + 0.05 * wave(7.2);
      lead.lerp(v3(0.33, -0.17, b.shoulder - open), k); trail.lerp(v3(0.35, -0.14, -b.shoulder + open), k); out = [v3(-0.5, -1, -0.8), v3(-0.5, -1, 0.8)];
    } else if (act === 'cheer') {
      const k = bump(t, 0, ACT_SECONDS.cheer), beat = Math.max(0, wave(8.6)), crouch = smoothstep(0, 0.18, t) * (1 - smoothstep(0.18, 0.34, t)); hop = Math.max(0, Math.sin(clamp((t - 0.3) / 0.5, 0, 1) * Math.PI)) * 0.24; sink = crouch * 0.12; lean = -0.07 * k; nod = -0.28 * k; turn = 0.16 * wave(4.3) * k;
      lead.lerp(v3(0.1, 0.4 + 0.12 * beat, -0.14), k); trail.lerp(v3(0.1, 0.42 + 0.1 * beat, 0.14), k); out = [v3(-0.2, -0.4, -1), v3(-0.2, -0.4, 1)]; spread = 0.14;
    } else if (act === 'sad') {
      const k = bump(t, 0, ACT_SECONDS.sad), sigh = smoothstep(0.5, 1.4, t) * (1 - smoothstep(2, 3, t)); lean = 0.03 + 0.34 * k; sink = 0.05 * k; nod = 0.62 * k; look = 0.3 * wave(3.4) * k * smoothstep(0.5, 1, t); shrug = 0.03 * sigh - 0.02 * k; tilt = 0.05 * k;
      trail.lerp(v3(0.16, -(b.upper + b.fore) * 0.93, 0.06), k); out = [v3(0.3, -1, -0.6), v3(-1, -0.2, 0.4)];
    } else if (act === 'crash') {
      // Up behind the head slowly, down hard, three times; then the shoulders heave.
      let up = 0; for (const [i, at] of SLAMS.entries()) { const start = i ? SLAMS[i - 1] + 0.12 : 0.02; up = Math.max(up, smoothstep(start, at - 0.17, t) * (1 - Math.pow(clamp((t - (at - 0.15)) / 0.15, 0, 1), 1.7))); }
      const spent = smoothstep(2.3, 2.7, t); lean = 0.34 - 0.46 * up + 0.05 * spent * wave(9); sink = 0.1 * (1 - up); nod = 0.35 - 0.3 * up + 0.15 * spent; look = spent * 0.2 * wave(6); stagger = 0.13; spread = 0.17; handsShut = true;
      const a = lerp(-0.92, 1.95, up); from = 'ground'; const C = v3(Math.sin(lean) * b.chest, b.stand - sink + Math.cos(lean) * b.chest, 0), h = C.clone().add(v3(Math.cos(a) * 0.47, Math.sin(a) * 0.47, 0)), low = -Math.asin(clamp((h.y - 0.05) / (L - 0.09), -1, 0.98)), d = lerp(low, 2.75, Math.pow(up, 0.8)), D = v3(Math.cos(d), Math.sin(d), 0);
      stick = [h.clone().addScaledVector(D, -0.09), D]; out = [v3(-0.3, -0.8, -1), v3(-0.3, -0.8, 1)];
    } else if (act === 'wave') {
      const k = bump(t, 0, ACT_SECONDS.wave); trail.lerp(v3(0.16, 0.24, 0.2 + 0.1 * wave(9)), k); out = [out[0], v3(-0.3, -1, 0.7)]; nod = 0.1 * Math.max(0, wave(5)); if (long) { lead.set(0.24, -0.3, -0.04); stick = [v3(0.27, len + 0.01, -b.shoulder - 0.04), v3(0, -1, 0)]; } else if (this.stands) lead.lerp(v3(0.42, -0.43, -0.03), this.grip); else if (this.tool) stick = [v3(0.06, 0.8, -b.shoulder - 0.1), v3(0.2, -1, 0)];
    } else if (act === 'rake') {
      const s = wave(3), pull = 0.5 + 0.5 * s; from = 'ground'; lean = 0.3 + 0.13 * (1 - pull); sink = 0.05; nod = 0.42; stagger = 0.14; turn += 0.2 - 0.12 * pull; lead.set(0.62 - 0.22 * pull, 0.93 - 0.02 * pull, -0.06); trail.set(0.3 - 0.25 * pull, 1.12 + 0.03 * pull, 0.12); // The head drags over whatever slope the sand has there; the hands follow the handle.
      const down = -clamp((trail.y - this.ahead) / Math.max(0.5, len - 0.22), 0.3, 0.98), side = Math.atan2(lead.z - trail.z, lead.x - trail.x), flat = Math.sqrt(1 - down * down), D = v3(Math.cos(side) * flat, down, Math.sin(side) * flat); lead.copy(trail).addScaledVector(D, 0.4); stick = [trail.clone().addScaledVector(D, -0.22), D];
    } else if (act === 'sweep') {
      const s = wave(4.2); from = 'ground'; lean = 0.2; nod = 0.38; turn += 0.24 * s; lead.set(0.42, 0.86, -0.1 + 0.2 * s); trail.set(0.24, 1.2, 0.03 - 0.04 * s); const D = v3(0.5, 0.05 + 0.05 * Math.abs(s), 0.5 * s).sub(trail).normalize(); stick = [trail.clone().addScaledVector(D, -0.12), D];
    } else if (act === 'trim') {
      const s = Math.pow(Math.abs(wave(4.5)), 0.6), across = 0.18 * wave(0.7); from = 'ground'; lean = 0.32; sink = 0.09; nod = 0.42; turn += across; const y = 0.86 + 0.08 * wave(1.1); lead.set(0.5, y, across - 0.05 - 0.13 * s); trail.set(0.5, y, across + 0.05 + 0.13 * s); stick = [v3(0.46, y + 0.02, across), v3(0.94, -0.34, 0)];
    } else if (act === 'water') {
      const s = wave(0.8); from = 'ground'; lean = 0.08; nod = 0.26; turn += 0.32 * s; lead.set(0.3, 0.98, -0.02); trail.set(0.5, 1.0, 0.05 + 0.16 * s); stick = [v3(0.38, 1.0, 0.02 + 0.1 * s), v3(0.9, -0.22, 0.42 * s)];
    } else if (long) { from = 'ground'; lead.set(0.32, 1.0, 0.03); trail.set(0.32, 1.13, 0.07); stick = [v3(0.35, len + 0.01, 0.05), v3(0, -1, 0)]; } else if (this.tool) stick = [v3(0.06, 0.8, -b.shoulder - 0.1), v3(0.2, -1, 0)];
    if (act === 'clap' && this.tool) stick = long ? [v3(0.16, len + 0.01, -b.shoulder - 0.1), v3(0, -1, 0)] : [v3(-0.02, 0.98, -b.shoulder - 0.03), v3(0.1, -1, 0)];
    if (act !== 'crash' && (!this.tool || this.stands)) stick = null;

    // Someone at work eases from one thing to the next instead of jumping there.
    const blend = this.tool && !this.stands ? (this.ease?.act === act ? this.ease : (this.ease = { act, t: this.ease ? 0 : 1, from: this.ease?.last ?? [], last: [] })) : null, k = blend ? smoothstep(0, 0.45, blend.t) : 1, now: number[] = [];
    const eased = (v: number) => { if (!blend) return v; const was = blend.from[now.length], x = k < 1 && was !== undefined ? lerp(was, v, k) : v; now.push(x); return x; }, easedAt = (p: THREE.Vector3) => p.set(eased(p.x), eased(p.y), eased(p.z));
    lean = eased(lean); sink = eased(sink); nod = eased(nod) - this.upward; look = eased(look); turn = eased(turn); stagger = eased(stagger);
    const P = v3(-0.02 - Math.sin(lean) * 0.12, b.stand - 0.004 - sink + hop + breath * 0.0015, 0), spine = v3(Math.sin(lean), Math.cos(lean), tilt).normalize(), hipF = v3(Math.cos(turn * 0.35), 0, Math.sin(turn * 0.35)), chestF = v3(Math.cos(turn), 0, Math.sin(turn));
    this.pelvis.position.copy(P); orient(this.pelvis, v3(Math.sin(lean) * 0.5, 1, 0), hipF);
    this.torso.position.copy(P); orient(this.torso, spine, chestF);
    const C = P.clone().addScaledVector(spine, b.chest + breath * 0.002), right = v3(0, 0, 1).applyQuaternion(this.torso.quaternion), fwd = v3(1, 0, 0).applyQuaternion(this.torso.quaternion);
    const eyes = v3(Math.cos(turn + look), 0, Math.sin(turn + look)), crown = v3(0, 1, 0).addScaledVector(eyes, Math.tan(clamp(nod, -0.6, 0.8))); this.head.position.copy(C).addScaledVector(spine, b.chest * 0.445).add(v3(0.012, 0.045, 0)); orient(this.head, crown, eyes);
    for (let i = 0; i < 2; i++) { const side = i ? 1 : -1, x = (i ? -1 : 1) * stagger, step = this.shuffle * Math.max(0, Math.sin(this.time * 9 + i * Math.PI)) * 0.05, up = hop > 0.01 ? 0.45 : step * 2.5; this.leg(i, P.clone().addScaledVector(v3(0, 0, 1).applyQuaternion(this.pelvis.quaternion), side * b.hip).add(v3(0, -0.06, 0)), v3(x - 0.03, 0.097 + hop * 0.9 + step, side * spread), v3(1, 0, side * 0.16).normalize(), up, v3(1, 0.05, side * 0.12)); }
    const sh = [-1, 1].map((k) => C.clone().addScaledVector(right, k * b.shoulder).add(v3(0, shrug, 0)));
    let wrists: THREE.Vector3[];
    if (handsShut && stick) { this.placeClub(stick[0], stick[1], v3(0.1, -1, 0.05)); wrists = [LEAD_WRIST, TRAIL_WRIST].map((p) => p.clone().applyQuaternion(this.club.quaternion).add(this.club.position)); }
    else { wrists = [lead, trail].map((w, i) => (from === 'ground' ? w.clone().add(v3(0, hop, 0)) : sh[i].clone().addScaledVector(fwd, w.x).addScaledVector(v3(0, 1, 0), w.y).addScaledVector(right, w.z)));
      if (from === 'ground') wrists.forEach((w, i) => { const y = b.stand / 0.952; w.y *= y; w.add(v3(0, 0.035, (i ? 1 : -1) * 0.02)); }); }
    if (blend) { wrists.forEach(easedAt); if (stick) { easedAt(stick[0]); easedAt(stick[1]).normalize(); } blend.last = now; }
    this.arms(sh, wrists, out, fwd);
    for (let i = 0; i < 2; i++) { this.palms[i].position.copy(wrists[i]); this.palms[i].quaternion.copy(this.fore[i].quaternion); this.palms[i].scale.set(1, 1, i ? 1 : -1); }
    if (act === 'clap') { // palm to palm, fingers up and away, one hand a little across the other
      const k = bump(t, 0, ACT_SECONDS.clap), gap = 0.002 + 0.085 * Math.pow(Math.abs(wave(14.5)), 0.7), up = v3(0, 1, 0);
      for (let i = 0; i < 2; i++) { const s = i ? 1 : -1; this.grasp(i, C.clone().addScaledVector(fwd, 0.4).addScaledVector(up, -0.1).addScaledVector(right, s * gap), fwd.clone().multiplyScalar(i ? 0.62 : 0.85).addScaledVector(up, i ? 0.8 : 0.55).addScaledVector(right, s * gap * 1.5), right.clone().multiplyScalar(-s), up.clone().addScaledVector(fwd, -0.6), k, false); }
      this.arms(sh, this.palms.map((p) => p.position.clone()), out, fwd);
    }
    if (act === 'sad') { // the open hand over the eyes, its palm to the face, and the arm follows the hand
      const k = bump(t, 0, ACT_SECONDS.sad) * smoothstep(0.35, 0.95, t), see = v3(1, 0, 0).applyQuaternion(this.head.quaternion), top = v3(0, 1, 0).applyQuaternion(this.head.quaternion);
      const at = this.head.position.clone().addScaledVector(see, FACE.out).addScaledVector(top, FACE.up).addScaledVector(right, -0.012); this.grasp(0, at, top.clone().multiplyScalar(0.72).addScaledVector(right, 0.7), see.clone().negate(), right.clone().negate(), k, false);
      this.arms(sh, [this.palms[0].position.clone(), wrists[1]], [v3(0.35, -1, -0.75), out[1]], fwd);
    }
    this.palms.forEach((p, i) => { p.geometry = this.flat[i]; }); if (this.tool) { if (stick) place(this.tool, stick[0], stick[1], v3(0.2, 1, 0)); }
    else if (act === 'clap') this.placeClub(C.clone().add(v3(-0.16, -0.05, -b.shoulder - 0.05)), v3(0.72, -0.7, -0.06).normalize(), v3(0.3, 1, 0)); // tucked under the arm
    else if (!handsShut) this.carryClub(act === 'cheer' ? v3(-0.25, 1, 0.12) : v3(0.55, -0.85, 0.12), act === 'cheer' ? 0.13 : Math.min(0.2, L * 0.2), v3(1, 0.2, 0));
  }

  /** The club in the closed trail hand, `down` metres below its end. It points along `dir`, as far as a wrist will turn. */
  private carryClub(dir: THREE.Vector3, down: number, toe: THREE.Vector3, busy = false): void {
    const hand = this.palms[1], size = this.handSize[1], shut = !this.tool && !busy && !this.bare; this.palms[0].geometry = this.flat[0]; hand.geometry = (shut ? this.shut : this.flat)[1]; if (!shut) { this.placeClub(hand.position.clone(), dir.normalize(), toe); return; }
    const y = v3(0, 1, 0).applyQuaternion(hand.quaternion), x = v3(1, 0, 0).applyQuaternion(hand.quaternion), D = dir.clone().normalize(), off = clamp(D.dot(y), -0.62, 0.62), flat = D.clone().addScaledVector(y, -D.dot(y)); if (flat.lengthSq() < 0.04) flat.copy(x);
    D.copy(flat.normalize()).multiplyScalar(Math.sqrt(1 - off * off)).addScaledVector(y, off); const X = D.clone().multiplyScalar(D.dot(x) < 0 ? -1 : 1), Yy = y.addScaledVector(X, -y.dot(X)).normalize();
    hand.quaternion.setFromRotationMatrix(M4.makeBasis(X, Yy, v3().crossVectors(X, Yy))); this.placeClub(v3(0, -HOLD.y * size, -HOLD.z * size).applyQuaternion(hand.quaternion).add(hand.position).addScaledVector(D, -down), D, toe);
  }
  /** Butt of the grip, direction of the shaft, and which way the toe points. */
  private placeClub(butt: THREE.Vector3, dir: THREE.Vector3, toe: THREE.Vector3): void { place(this.club, butt, dir, toe); }

  dispose(): void {
    this.fader.set(1); this.fader.dispose(); this.hold(null); if (this.prop) this.rig.remove(this.prop, this.pencil!); for (const g of [...this.flat, ...this.shut]) g.dispose(); this.rig.traverse((o) => { if (o instanceof THREE.Mesh && (o.material === this.mat || o === this.top || o === this.bottom)) o.geometry.dispose(); }); this.frame.dispose();
    for (const m of [this.top, this.bottom]) { const own = this.real.get(m) ?? m.material; if (!Array.isArray(own)) own.dispose(); } this.mat.dispose(); this.ghost?.dispose(); this.label.material.map?.dispose(); this.label.material.dispose();
  }
}

function place(o: THREE.Object3D, butt: THREE.Vector3, dir: THREE.Vector3, toe: THREE.Vector3): void {
  const y = dir.clone().negate(), x = toe.clone(); x.addScaledVector(y, -x.dot(y)).normalize();
  o.position.copy(butt); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)));
}

const M4 = new THREE.Matrix4();
/** From the middle of the head to the palm of a hand laid over the eyes. */ const FACE = { out: 0.125, up: 0.05 };

function nameTag(name: string, accent: string): THREE.Sprite {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d')!;
  g.font = '600 56px Barlow, sans-serif';
  const w = Math.min(480, g.measureText(name).width + 92), x = (512 - w) / 2;
  g.fillStyle = 'rgba(9,34,29,.74)'; g.beginPath(); g.roundRect(x, 20, w, 84, 42); g.fill();
  g.fillStyle = accent; g.beginPath(); g.arc(x + 38, 62, 11, 0, 7); g.fill();
  g.fillStyle = '#fbf6ea'; g.textBaseline = 'middle'; g.fillText(name, x + 62, 65, w - 84);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, fog: false }));
  s.renderOrder = 5;
  return s;
}
