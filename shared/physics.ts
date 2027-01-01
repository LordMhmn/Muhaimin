/**
 * Golf ball physics. Deterministic fixed-step simulation, run identically in the browser
 * (for drawing) and on the server (for the official result).
 *
 * Flight:  gravity + quadratic drag + Magnus lift, integrated with the midpoint method.
 * Bounce:  speed-dependent restitution + friction impulse at the contact point, so spin matters.
 * Roll:    slip friction until the ball rolls true, then rolling resistance + slope.
 */
import { DEG, type Vec3 } from './math';
import {
  PALMS, TRUNK_RADIUS, groundHeight, groundNormal, surfaceAt, trunkCurve, waterLevelAt, type Bush, type Palm, type Surface, THICKNESS,
} from './range';

export const BALL_RADIUS = 0.02135;
const BALL_MASS = 0.04593;
const BALL_AREA = Math.PI * BALL_RADIUS * BALL_RADIUS;
const G = 9.81;
export const STEP = 1 / 120;
/** Balls are shown a little slower in the air than they really fly, so there is time to enjoy them. Putts are not. */
export const FLIGHT_PACE = 0.8;
const MAX_TIME = 40;

export interface Environment { airDensity: number; wind: Vec3; /** 0 dry to 1 soaking: rain in the air costs a little carry, and wet turf stops the ball sooner. */ wet?: number }
export const CALM: Environment = { airDensity: 1.19, wind: { x: 0, y: 0, z: 0 } };

/** Everything the ball can touch. A future golf hole only has to supply another one of these. */
export interface Ground {
  /** Sand raked up smooth against the wall of a pot bunker: a ball that comes to it runs back to the middle. */ raked?(x: number, z: number): boolean;
  height(x: number, z: number): number;
  normal(x: number, z: number): Vec3;
  surface(x: number, z: number): Surface;
  waterLevel(x: number, z: number): number;
  trunks: Palm[];
  /** Trees close enough to touch from here. */
  trunksNear(x: number, z: number): Palm[];
  bushesNear?(x: number, z: number): Bush[];
  /** How thick the rough is where a course grows it deeper than usual: 0 as anywhere, 1 thick, 2 so deep that the ball is out of sight from the side. */
  thick?(x: number, z: number): number;
  /** Holes the ball can drop into. */
  cupNear?(x: number, z: number): { x: number; z: number } | null;
}
export const RANGE_GROUND: Ground = {
  height: groundHeight, normal: groundNormal, surface: surfaceAt, waterLevel: waterLevelAt, trunks: PALMS, trunksNear: () => PALMS,
};

export interface Launch {
  /** m/s */ speed: number;
  /** degrees above horizontal */ launchDeg: number;
  /** degrees, 0 = straight down-range, positive = right */ azimuthDeg: number;
  /** rpm */ backspin: number;
  /** rpm, positive curves right */ sidespin: number;
  /** Where the ball is drawn to, whatever it was hit with: a trick of the owner's own putter. */ lure?: Lure;
}
/** `run`: it comes down this many metres short and rolls the rest. `stay`: it stops there, where there need be no hole. */
export interface Lure { x: number; z: number; run?: number; stay?: boolean; /** Left alone unless it stops outside the hole. */ late?: boolean }

/**
 * `bounce` scales how lively the ground is; `least` is the liveliness left when the ball hits hard; `dent` is how far the ball digs in
 * and so how much forward speed the front wall of its own pitch mark turns upward; `soften` is speed lost to the turf.
 */
interface SurfaceProps { bounce: number; least: number; dent: number; grip: number; roll: number; soften: number }
const SURFACES: Record<Surface, SurfaceProps> = {
  tee: { bounce: 1, least: 0.2, dent: 0.75, grip: 0.4, roll: 0.13, soften: 0.05 },
  fairway: { bounce: 1.05, least: 0.21, dent: 0.8, grip: 0.45, roll: 0.24, soften: 0.24 },
  green: { bounce: 1, least: 0.2, dent: 0.7, grip: 0.5, roll: 0.08, soften: 0.24 },
  rough: { bounce: 0.72, least: 0.13, dent: 0.45, grip: 0.5, roll: 0.45, soften: 0.42 },
  sand: { bounce: 0.22, least: 0.05, dent: 0.1, grip: 0.7, roll: 1.1, soften: 0.6 },
  beach: { bounce: 0.3, least: 0.07, dent: 0.1, grip: 0.7, roll: 0.9, soften: 0.5 },
  water: { bounce: 0, least: 0, dent: 0, grip: 1, roll: 2, soften: 1 },
  path: { bounce: 1.5, least: 0.55, dent: 0, grip: 0.35, roll: 0.1, soften: 0.03 },
  jungle: { bounce: 0.38, least: 0.08, dent: 0.2, grip: 0.65, roll: 1, soften: 0.62 },
};
/** Rough grown so thick that a ball drops into it and stays there. */
const THICK: SurfaceProps = { bounce: 0.4, least: 0.07, dent: 0.15, grip: 0.62, roll: 1, soften: 0.62 };

export type BallPhase = 'fly' | 'roll' | 'rest' | 'water' | 'holed';
export interface BallEvent { type: 'bounce' | 'splash' | 'trunk' | 'leaves' | 'bush' | 'rest' | 'cup' | 'lip'; surface: Surface; speed: number; pos: Vec3 }

const rpm = (Math.PI * 2) / 60;
/** A real hole is 54 mm in radius. This one is a little wider, because the game is for fun among friends. */
export const HOLE_RADIUS = 0.07, HOLE_DEPTH = 0.2;
/** A ball drops if enough of it is over the edge and it is not racing past. */
const CUP_RADIUS = HOLE_RADIUS * 1.15, CUP_SPEED = 1.85;
/** How far round a lip-out turns the ball at most, in degrees, and how much of its pace that costs it. */
const LIP_TURN = 125, LIP_COST = 0.45;

export class BallSim {
  pos: Vec3;
  vel: Vec3;
  /** Angular velocity, rad/s. */
  spin: Vec3;
  phase: BallPhase = 'fly';
  t = 0;
  apex = 0;
  /** Distance to first ground contact, once it has happened. */
  carry: number | null = null;
  readonly origin: Vec3;
  /** Last spot the ball was over dry land: where it is dropped after finding water. */
  dry: { x: number; z: number };
  private inLeaves = 0;
  /** Height of the ground under the ball: the wind is lighter near it, and stronger where a high ball flies. */
  private floor: number;
  onEvent?: (e: BallEvent) => void;

  private lure?: Lure; private pull: { from: Vec3; vel: Vec3; at: number; takes: number; high: number; to: { x: number; z: number }; end: { x: number; z: number } | null } | null = null;
  constructor(launch: Launch, origin: Vec3, private ground: Ground = RANGE_GROUND, private env: Environment = CALM) {
    this.lure = launch.lure;
    this.origin = { ...origin }; this.floor = origin.y; this.dry = { x: origin.x, z: origin.z };
    this.pos = { ...origin };
    const a = launch.azimuthDeg * DEG, e = launch.launchDeg * DEG;
    const h = launch.speed * Math.cos(e);
    this.vel = { x: Math.sin(a) * h, y: launch.speed * Math.sin(e), z: -Math.cos(a) * h };
    // Backspin turns about the horizontal axis pointing right of the flight; sidespin about the vertical.
    this.spin = {
      x: Math.cos(a) * launch.backspin * rpm,
      y: -launch.sidespin * rpm,
      z: Math.sin(a) * launch.backspin * rpm,
    };
  }

  get done() { return this.phase === 'rest' || this.phase === 'water' || this.phase === 'holed'; }
  get restSurface(): Surface { return this.ground.surface(this.pos.x, this.pos.z); }
  get distance() { return Math.hypot(this.pos.x - this.origin.x, this.pos.z - this.origin.z); }
  get speed() { return Math.hypot(this.vel.x, this.vel.y, this.vel.z); }

  step(): void {
    if (this.done) return;
    this.t += STEP;
    if (this.lure && !this.lure.late && !this.pull && this.t > 0.75) this.drawn();
    if (this.pull) this.follow(); else if (this.phase === 'fly') this.fly(); else this.roll();
    this.apex = Math.max(this.apex, this.pos.y - this.origin.y);
    if (!this.done && this.t > MAX_TIME) this.settle();
  }

  /** From here on it goes to the hole, in one easy curve from the way it was going: along the green, or over everything. */
  private drawn(): void {
    const p = this.pos, d = Math.hypot(this.lure!.x - p.x, this.lure!.z - p.z), low = this.phase === 'roll' && d < 45 && this.ground.surface(p.x, p.z) !== 'water';
    const run = this.lure!.run; if (!run) { this.pull = { from: { ...p }, vel: { ...this.vel }, at: this.t, takes: 1.3 + Math.sqrt(d) * 0.34, high: low ? 0 : Math.min(55, 2 + d * 0.17), to: this.lure!, end: null }; return; }
    // The trick clubs come down short, along the line from where the ball was hit, and roll the rest as a ball does: slower and slower.
    const c = this.lure!, ox = c.x - this.origin.x, oz = c.z - this.origin.z, l = Math.hypot(ox, oz) || 1, v = Math.sqrt(run * 3.4), e = { x: (ox / l) * v, z: (oz / l) * v }; this.phase = 'fly';
    this.pull = { from: { ...p }, vel: { ...this.vel }, at: this.t, takes: 1.1 + Math.sqrt(d) * 0.34, high: Math.min(50, 1 + d * 0.15), to: { x: c.x - (ox / l) * run, z: c.z - (oz / l) * run }, end: e };
  }
  private follow(): void {
    const { from, vel, at, takes, high, to: c, end: into } = this.pull!, p = this.pos, was = { ...p }, s = Math.min(1, (this.t - at) / takes), q = s * s, k = q * s;
    const dx = c.x - from.x, dz = c.z - from.z, d = Math.hypot(dx, dz) || 1, end = 1.1 * takes, a = 2 * k - 3 * q + 1, b = (k - 2 * q + s) * takes, e = 3 * q - 2 * k, f = (k - q) * end;
    const g = (k - q) * takes, still = !into && !!this.lure!.run, ex = into ? g * into.x : still ? 0 : f * (dx / d), ez = into ? g * into.z : still ? 0 : f * (dz / d); p.x = a * from.x + b * vel.x + e * c.x + ex; p.z = a * from.z + b * vel.z + e * c.z + ez;
    const floor = this.ground.height(p.x, p.z) + BALL_RADIUS, base = this.ground.height(c.x, c.z) + BALL_RADIUS; p.y = high ? Math.max(floor, a * from.y + b * vel.y + e * base + 4 * high * s * (1 - s)) : into || !this.lure!.run ? floor : floor + this.hop(s);
    this.vel = { x: (p.x - was.x) / STEP, y: (p.y - was.y) / STEP, z: (p.z - was.z) / STEP }; if (!high) { this.spin.x = this.vel.z / BALL_RADIUS; this.spin.z = -this.vel.x / BALL_RADIUS; }
    if (s >= 1 && into) { const l = this.lure!; this.carry = this.distance; this.phase = 'roll'; this.emit('bounce', this.ground.surface(p.x, p.z), 7); this.pull = { from: { ...p, y: floor }, vel: { x: into.x, y: 0, z: into.z }, at: this.t, takes: (2 * l.run!) / Math.hypot(into.x, into.z), high: 0, to: l, end: null }; return; }
    if (s >= 1 && this.lure!.stay) { p.x = c.x; p.z = c.z; p.y = floor; this.phase = 'rest'; this.vel = { x: 0, y: 0, z: 0 }; this.emit('rest', this.ground.surface(p.x, p.z), 0); return; }
    if (s >= 1) { p.x = c.x; p.z = c.z; p.y = this.ground.height(c.x, c.z) - 0.05; if (high) this.carry ??= this.distance; this.phase = 'holed'; this.vel = { x: 0, y: 0, z: 0 }; this.emit('cup', 'green', 1.2); }
  }

  /** Two small hops before it rolls. */
  private hop(s: number): number { const h = Math.min(0.9, this.lure!.run! * 0.06); return s < 0.2 ? h * 4 * (s / 0.2) * (1 - s / 0.2) : s < 0.32 ? h * 1.1 * ((s - 0.2) / 0.12) * (1 - (s - 0.2) / 0.12) : 0; }
  private accel(v: Vec3): Vec3 {
    const { wind, airDensity } = this.env;
    const up = Math.max(0, this.pos.y - this.floor), gust = up < 10 ? 0.45 + 0.055 * up : Math.min(1.35, 1 + (up - 10) * 0.0175);
    const x = v.x - wind.x * gust, y = v.y - wind.y * gust, z = v.z - wind.z * gust;
    const s = Math.sqrt(x * x + y * y + z * z);
    if (s < 0.01) return { x: 0, y: -G, z: 0 };
    const w = this.spin;
    const wm = Math.sqrt(w.x * w.x + w.y * w.y + w.z * w.z);
    const ratio = (wm * BALL_RADIUS) / s;
    const cd = (0.215 + 0.011 * (this.env.wet ?? 0)) + 0.22 * Math.min(ratio, 0.6);
    const cl = wm > 1 ? Math.min(0.34, 0.5 * Math.pow(ratio, 0.55)) : 0;
    const k = (0.5 * airDensity * BALL_AREA) / BALL_MASS;
    const drag = k * cd * s;
    const lift = wm > 1 ? (k * cl * s) / wm : 0;
    return {
      x: -drag * x + lift * (w.y * z - w.z * y),
      y: -G - drag * y + lift * (w.z * x - w.x * z),
      z: -drag * z + lift * (w.x * y - w.y * x),
    };
  }

  private fly(): void {
    const v = this.vel, p = this.pos;
    const a1 = this.accel(v);
    const mid = { x: v.x + a1.x * STEP * 0.5, y: v.y + a1.y * STEP * 0.5, z: v.z + a1.z * STEP * 0.5 };
    const a2 = this.accel(mid);
    p.x += mid.x * STEP; p.y += mid.y * STEP; p.z += mid.z * STEP;
    v.x += a2.x * STEP; v.y += a2.y * STEP; v.z += a2.z * STEP;
    const decay = 1 - 0.045 * STEP;
    this.spin.x *= decay; this.spin.y *= decay; this.spin.z *= decay;

    this.hitTrunks(); this.hitBushes();
    const level = this.ground.waterLevel(p.x, p.z);
    if (Math.round(this.t / STEP) % 6 === 0 && this.ground.surface(p.x, p.z) !== 'water') this.dry = { x: p.x, z: p.z };
    if (p.y <= level && this.checkWater()) return;
    const ground = this.floor = this.ground.height(p.x, p.z) + BALL_RADIUS;
    if (p.y <= ground) this.bounce(ground);
  }

  private checkWater(): boolean {
    const p = this.pos;
    if (this.ground.surface(p.x, p.z) !== 'water') return false;
    const level = this.ground.waterLevel(p.x, p.z);
    if (p.y > level) return false;
    p.y = level; if (this.lure) { this.vel.y = 3; this.drawn(); return true; }
    if (this.carry === null) this.carry = this.distance;
    this.phase = 'water';
    this.emit('splash', 'water', this.speed);
    this.vel = { x: 0, y: 0, z: 0 };
    return true;
  }

  /** Wet grass and sand are softer and slower; a wet path is as hard as ever. */
  private turf(s: Surface): SurfaceProps {
    const p = s === 'rough' && this.ground.thick?.(this.pos.x, this.pos.z) ? THICK : SURFACES[s], w = this.env.wet; if (!w || s === 'path' || s === 'water') return p;
    return { ...p, bounce: p.bounce * (1 - 0.14 * w), least: p.least * (1 - 0.3 * w), roll: p.roll * (1 + (s === 'green' ? 0.22 : 0.3) * w), soften: p.soften * (1 + 0.25 * w) };
  }
  private bounce(ground: number): void {
    const p = this.pos, v = this.vel, w = this.spin;
    const surface = this.ground.surface(p.x, p.z);
    const props = this.turf(surface);
    if (this.carry === null) this.carry = this.distance;
    p.y = ground;
    let n = this.ground.normal(p.x, p.z);
    let vn = v.x * n.x + v.y * n.y + v.z * n.z;
    if (vn >= 0) return;
    // The ball presses a dent and leaves off its front wall, as if the ground leaned back a little: more for a fast, shallow landing (after Penner).
    const total = this.speed, gx = v.x - vn * n.x, gy = v.y - vn * n.y, gz = v.z - vn * n.z, along = Math.hypot(gx, gy, gz);
    if (props.dent && along > 0.5 && -vn > 1) {
      const lean = Math.min(17, 15.4 * (total / 18.6) * (Math.atan2(along, -vn) / DEG / 44.4)) * props.dent * Math.min(1, -vn / 5) * DEG, s = Math.sin(lean) / along, c = Math.cos(lean);
      n = { x: n.x * c - gx * s, y: n.y * c - gy * s, z: n.z * c - gz * s }; vn = v.x * n.x + v.y * n.y + v.z * n.z;
    }
    const impact = -vn;
    const e = Math.max(props.least, (impact < 20 ? 0.51 - 0.0375 * impact + 0.000903 * impact * impact : 0.12) * props.bounce);
    // Tangential velocity, and slip of the contact patch including spin.
    const keep = 1 - props.soften * Math.min(1, impact / 8);
    const tx = (v.x - vn * n.x) * keep, ty = (v.y - vn * n.y) * keep, tz = (v.z - vn * n.z) * keep;
    const R = BALL_RADIUS;
    const sx = tx - R * (w.y * n.z - w.z * n.y);
    const sy = ty - R * (w.z * n.x - w.x * n.z);
    const sz = tz - R * (w.x * n.y - w.y * n.x);
    const slip = Math.hypot(sx, sy, sz);
    let ix = 0, iy = 0, iz = 0;
    if (slip > 1e-4) {
      const j = Math.min((2 / 7) * slip, props.grip * (1 + e) * impact) / slip;
      ix = -sx * j; iy = -sy * j; iz = -sz * j;
    }
    const up = impact * e;
    v.x = tx + ix + n.x * up; v.y = ty + iy + n.y * up; v.z = tz + iz + n.z * up;
    // Torque from the friction impulse: dw = (5 / 2R) (-n x j).
    const q = 5 / (2 * R);
    w.x -= q * (n.y * iz - n.z * iy);
    w.y -= q * (n.z * ix - n.x * iz);
    w.z -= q * (n.x * iy - n.y * ix);
    if (impact > 0.4) this.emit('bounce', surface, impact);
    if (v.y < 0.4) this.phase = 'roll'; // hops under a centimetre are not worth drawing
  }

  private roll(): void {
    const p = this.pos, v = this.vel, w = this.spin; p.y += this.dip; this.dip = 0;
    const surface = this.ground.surface(p.x, p.z);
    if (surface === 'green' && this.drop()) return;
    if (surface !== 'water') { this.dry.x = p.x; this.dry.z = p.z; }
    if (surface === 'water') {
      if (p.y <= this.ground.waterLevel(p.x, p.z) + 0.02) {
        if (this.lure) { this.drawn(); return; }
        this.phase = 'water';
        this.emit('splash', 'water', Math.max(1, this.speed));
        this.vel = { x: 0, y: 0, z: 0 };
        return;
      }
    }
    const props = this.turf(surface);
    const n = this.ground.normal(p.x, p.z);
    const vn = v.x * n.x + v.y * n.y + v.z * n.z;
    v.x -= vn * n.x; v.y -= vn * n.y; v.z -= vn * n.z;

    // Skid: leftover spin pushes or drags the ball until the contact patch stops slipping.
    const R = BALL_RADIUS;
    const sx = v.x - R * (w.y * n.z - w.z * n.y);
    const sz = v.z - R * (w.x * n.y - w.y * n.x);
    const slip = Math.hypot(sx, sz);
    if (slip > 0.05) {
      const dv = Math.min((2 / 7) * slip, props.grip * G * STEP);
      const ix = (-sx / slip) * dv, iz = (-sz / slip) * dv;
      v.x += ix; v.z += iz;
      const q = 5 / (2 * R);
      w.x -= q * n.y * iz;
      w.z += q * n.y * ix;
    }
    w.y *= 0.97;

    // Slope pull (5/7 for a rolling sphere) and rolling resistance.
    const gx = G * n.y * n.x * (5 / 7), gz = G * n.y * n.z * (5 / 7);
    v.x += gx * STEP; v.z += gz * STEP;
    const s = Math.hypot(v.x, v.z);
    const hold = surface === 'sand' && this.ground.raked?.(p.x, p.z) ? 0.1 : props.roll, brake = hold * G * STEP;
    if (s <= brake || (s < 0.05 && Math.hypot(gx, gz) < hold * G)) { this.settle(); return; }
    const f = (s - brake) / s;
    v.x *= f; v.z *= f;
    if (slip <= 0.05) { w.x = v.z / R; w.z = -v.x / R; }

    const before = p.y;
    p.x += v.x * STEP; p.z += v.z * STEP;
    const ground = this.ground.height(p.x, p.z) + R;
    // Leave the ground if it drops away faster than gravity would pull the ball down.
    const free = before + v.y * STEP - 0.5 * G * STEP * STEP;
    if (free > ground + 0.012 && s > 2) { p.y = free; this.phase = 'fly'; return; }
    v.y = (ground - before) / STEP;
    p.y = ground;
    this.hitTrunks(); this.hitBushes(); this.curl();
  }

  /** Into the hole? Checked along the whole step, so a quick putt cannot jump over it. */
  private drop(): boolean {
    const p = this.pos, v = this.vel, c = this.ground.cupNear?.(p.x, p.z); if (!c) return false;
    const s = Math.hypot(v.x, v.z), dx = c.x - p.x, dz = c.z - p.z, k = s > 0 ? Math.max(0, Math.min(STEP, (dx * v.x + dz * v.z) / (s * s))) : 0;
    const miss = Math.hypot(dx - v.x * k, dz - v.z * k); if (this.lip) { if (this.lip.left > 0 || Math.hypot(dx, dz) < HOLE_RADIUS * 2) return false; this.lip = null; }
    // Dead centre holds a firmer putt than a catch of the lip.
    if (miss > CUP_RADIUS) return false;
    if (s > CUP_SPEED * (1.15 - 0.55 * (miss / CUP_RADIUS))) { if (k < STEP && !this.lure) this.catchLip(miss / CUP_RADIUS, s, v.x * dz - v.z * dx < 0 ? -1 : 1); return false; }
    p.x = c.x; p.z = c.z; p.y = this.ground.height(c.x, c.z) - 0.05;
    this.phase = 'holed'; this.vel = { x: 0, y: 0, z: 0 }; this.emit('cup', 'green', s);
    return true;
  }

  /** A lip-out under way: how much further it turns, of how much in all, which way, and the pace it loses on the way round. */
  private lip: { left: number; all: number; way: number; keep: number; deep: number } | null = null;
  /** How far the ball has sunk over the edge of the hole at this moment. */
  dip = 0;
  /**
   * Too quick to drop, but not too quick to notice. While the ball is over the hole it falls a little, and the far edge catches it by as
   * much as it has fallen. Off the middle that edge lies at a slant, so it is thrown round toward the hole; through the middle it mostly loses pace.
   */
  private catchLip(off: number, s: number, way: number): void {
    const over = (2 * CUP_RADIUS * Math.sqrt(Math.max(0, 1 - off * off))) / s, bite = Math.min(1, (0.5 * G * over * over) / BALL_RADIUS), all = LIP_TURN * DEG * bite ** 0.8 * (0.2 + 0.8 * Math.sin(Math.PI * off * off));
    this.lip = { left: all, all, way, keep: 1 - LIP_COST * bite, deep: bite * BALL_RADIUS * 0.7 }; this.emit('lip', 'green', s * bite);
  }
  /** Round the edge, a little each step, at the size of the hole. */
  private curl(): void {
    const l = this.lip, v = this.vel, s = Math.hypot(v.x, v.z); if (!l || l.left <= 0 || this.phase !== 'roll') return;
    const turn = Math.min(l.left, Math.max((s * STEP) / CUP_RADIUS, l.all * 0.02)), a = turn * l.way, c = Math.cos(a), n = Math.sin(a), f = l.keep ** (turn / l.all), x = v.x, z = v.z; l.left -= turn;
    v.x = (x * c - z * n) * f; v.z = (x * n + z * c) * f; this.spin.x = v.z / BALL_RADIUS; this.spin.z = -v.x / BALL_RADIUS;
    this.dip = l.deep * Math.sin(Math.PI * Math.max(0, l.left / l.all)); this.pos.y -= this.dip;
  }

  private settle(): void {
    if (this.lure) { this.vel = { x: 0, y: 0, z: 0 }; this.drawn(); return; }
    this.phase = 'rest';
    this.vel = { x: 0, y: 0, z: 0 };
    this.emit('rest', this.ground.surface(this.pos.x, this.pos.z), 0);
  }

  private hitTrunks(): void {
    const p = this.pos, v = this.vel;
    for (const palm of this.ground.trunksNear(p.x, p.z)) {
      const dx0 = p.x - palm.x, dz0 = p.z - palm.z;
      if (palm.crown) {
        const u = (p.x - palm.x - palm.leanX) / palm.crown, h = (p.y - palm.y - palm.height) / (palm.crown * 0.8), n = (p.z - palm.z - palm.leanZ) / palm.crown;
        if (u * u + h * h + n * n < 1) { // branches and leaves soak up speed
          const fresh = this.t - this.inLeaves > 0.25; this.brush(0.1);
          if (fresh && this.speed > 3) {
            this.emit('leaves', 'jungle', this.speed);
            // One time in three there is a branch behind the leaves.
            const luck = this.chance(palm.x, palm.z); if (luck < 0.35) this.knock(0.35 + luck, (this.chance(palm.z, palm.x) - 0.5) * 1.7);
          }
          this.inLeaves = this.t;
        }
      }
      if (dx0 * dx0 + dz0 * dz0 > 9) continue;
      const t = (p.y - palm.y) / palm.height;
      if (t < 0 || t > 1) continue;
      const c = trunkCurve(t);
      const dx = dx0 - palm.leanX * c, dz = dz0 - palm.leanZ * c;
      const dist = Math.hypot(dx, dz), reach = (palm.r ?? TRUNK_RADIUS) + BALL_RADIUS;
      if (dist >= reach || dist < 1e-5) continue;
      const nx = dx / dist, nz = dz / dist;
      const vn = v.x * nx + v.z * nz;
      p.x += nx * (reach - dist); p.z += nz * (reach - dist);
      if (vn < 0) {
        v.x = (v.x - 1.4 * vn * nx) * 0.7; v.z = (v.z - 1.4 * vn * nz) * 0.7; v.y *= 0.7;
        this.spin.x *= 0.3; this.spin.y *= 0.3; this.spin.z *= 0.3;
        this.emit('trunk', 'rough', -vn);
      }
    }
  }

  /** Leaves and twigs take speed by the metre: a fast ball loses most, a trickling one just slows. */
  private brush(thick: number): void { const k = Math.exp(-thick * this.speed * STEP), v = this.vel, w = this.spin; v.x *= k; v.y *= k; v.z *= k; w.x *= k; w.y *= k; w.z *= k; }
  /** Knocked off line by `turn` radians, keeping a part of its speed. */
  private knock(keep: number, turn: number): void { const v = this.vel, c = Math.cos(turn) * keep, s = Math.sin(turn) * keep, x = v.x; v.x = x * c - v.z * s; v.z = x * s + v.z * c; v.y *= keep * 0.6; }
  /** Luck that comes out the same in the browser and on the server: 0 to 1, from where the plant grows and how many the ball has met. */
  private chance(a: number, b: number): number { let h = Math.imul(Math.round(a * 100), 374761393) ^ Math.imul(Math.round(b * 100), 668265263) ^ Math.imul(++this.met, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  private met = 0; private through: Bush | null = null;

  /** Pushing through undergrowth. */
  private hitBushes(): void {
    const p = this.pos, near = this.ground.bushesNear?.(p.x, p.z); let inside: Bush | null = null;
    if (near) for (const b of near) { const u = (p.x - b.x) / (b.s * 0.95), n = (p.z - b.z) / (b.s * 0.95), h = (p.y - b.y) / b.h; if (h < 1 && u * u + n * n + h * h < 1) { inside = b; break; } }
    if (inside) {
      const thick = THICKNESS[inside.kind] * (Math.hypot(inside.x - this.origin.x, inside.z - this.origin.z) < inside.s + 0.25 ? 0.25 : 1); // the club has opened whatever the ball lay in
      if (inside !== this.through) { if (this.speed > 1.2) this.emit('bush', 'rough', this.speed); if (this.speed > 3) this.knock(1 - 0.1 * thick, (this.chance(inside.x, inside.z) - 0.5) * 0.7 * thick); }
      this.brush(thick);
    }
    this.through = inside;
  }

  private emit(type: BallEvent['type'], surface: Surface, speed: number) {
    this.onEvent?.({ type, surface, speed, pos: { ...this.pos } });
  }
}

export interface ShotResult {
  carry: number; total: number; apex: number;
  /** Metres right (+) or left (-) of the aim line. */
  offline: number;
  duration: number;
  rest: Vec3;
  surface: Surface;
  holed: boolean;
  /** Where the ball was last over dry land. */
  dry: { x: number; z: number };
}

export function finishResult(sim: BallSim, aimDeg: number): ShotResult {
  const dx = sim.pos.x - sim.origin.x, dz = sim.pos.z - sim.origin.z, a = aimDeg * DEG;
  return {
    carry: sim.carry ?? sim.distance, total: sim.distance, apex: sim.apex,
    offline: dx * Math.cos(a) + dz * Math.sin(a),
    duration: sim.t, rest: { ...sim.pos },
    surface: sim.phase === 'water' ? 'water' : sim.restSurface, holed: sim.phase === 'holed', dry: { ...sim.dry },
  };
}

export function simulateShot(launch: Launch, origin: Vec3, aimDeg: number, ground: Ground = RANGE_GROUND, env: Environment = CALM): ShotResult {
  const sim = new BallSim(launch, origin, ground, env);
  while (!sim.done) sim.step();
  return finishResult(sim, aimDeg);
}

const LEVEL: Ground = { height: () => 0, normal: () => ({ x: 0, y: 1, z: 0 }), surface: () => 'fairway', waterLevel: () => -99, trunks: [], trunksNear: () => [] };
/** What the wind alone did to a shot in the air, in metres: along the line of play, and across it (right is positive). */
export function windPush(launch: Launch, aimDeg: number, env: Environment): { along: number; across: number } {
  const land = (e: Environment) => { const s = new BallSim(launch, { x: 0, y: 0.05, z: 0 }, LEVEL, e); while (!s.done && s.carry === null) s.step(); return s.pos; };
  const a = land(env), b = land({ ...env, wind: CALM.wind }), x = a.x - b.x, z = a.z - b.z, t = aimDeg * DEG;
  return { along: x * Math.sin(t) - z * Math.cos(t), across: x * Math.cos(t) + z * Math.sin(t) };
}
