import * as THREE from 'three';
import { DEG, clamp, lerp, smoothstep, type Vec3 } from '../../shared/math';
import type { Launch } from '../../shared/physics';
import type { Wind } from '../../shared/wind';
import type { ClubId } from '../../shared/clubs';
import { floorOf, here } from './here';

/** How long the last picture is held after the ball stops, and how much is kept from before the club moves, in seconds. */
export const LINGER = 1.7;
const LEAD = 0.7;
/**
 * How fast a replay runs, `t` seconds from impact: it slows as the club comes down, is slowest while the ball goes past the
 * camera, and is back at full speed once the camera has settled in behind. A putt is slow already, so it changes less.
 */
export function pace(t: number, putt: boolean): number {
  const swing = putt ? 0.75 : 0.5, hit = putt ? 0.65 : 0.28;
  if (t < 0) return lerp(lerp(1, swing, smoothstep(-1.5, -0.9, t)), hit, smoothstep(-0.3, 0, t));
  return lerp(hit, 1, smoothstep(0.15, 2.1, t));
}
const A = new THREE.Vector3(), B = new THREE.Vector3(), L = new THREE.Vector3();

/**
 * A drone for every shot: it hovers in front of the golfer looking back at them, lets the ball come past, then swings
 * round and flies along behind it until it stops. Given the same shot it always flies the same way.
 */
export class Drone {
  readonly cam = new THREE.PerspectiveCamera(31, 16 / 9, 0.1, 9000);
  private t = 0; stopped = 0; private putt = false; private side = 1;
  private origin = new THREE.Vector3(); private front = new THREE.Vector3(); private dir = new THREE.Vector3(0, 0, -1); private last = new THREE.Vector3();

  /** Take up position in front of the golfer. */
  hover(origin: Vec3, aim: number, putt: boolean, side: number): void {
    this.putt = putt; this.side = side; this.t = this.stopped = 0;
    this.dir.set(Math.sin(aim * DEG), 0, -Math.cos(aim * DEG)); this.origin.set(origin.x, origin.y, origin.z); this.last.copy(this.origin);
    // In front of the golfer and a little to the open side, so the ball comes past the lens.
    const ahead = putt ? 2.7 : 6.2, out = (putt ? 0.8 : 1.5) * side, x = origin.x + this.dir.x * ahead - this.dir.z * out, z = origin.z + this.dir.z * ahead + this.dir.x * out;
    this.front.set(x, Math.max(floorOf(x, z), origin.y - 0.6) + (putt ? 0.75 : 1.25), z); this.cam.position.copy(this.front); this.place(this.origin);
  }
  /** Follow the ball for a moment. */
  fly(dt: number, p: THREE.Vector3, stopped: boolean): void {
    this.t += dt; if (stopped) this.stopped += dt;
    // Heading eases round, so a bounce off a tree does not throw the camera about.
    B.set(p.x - this.last.x, 0, p.z - this.last.z); const step = B.length(); this.last.copy(p);
    if (step > 0.004) this.dir.lerp(B.divideScalar(step), 1 - Math.exp(-dt * 3.2)).setY(0).normalize();
    const { cam, putt } = this, high = Math.max(0, p.y - floorOf(p.x, p.z)), rest = smoothstep(0, LINGER, this.stopped);
    const back = putt ? 1.7 : lerp(4.6, 9.5, smoothstep(2, 25, high)) * (1 - rest * 0.3), up = putt ? 0.75 : lerp(1.7, 2.6, smoothstep(2, 20, high));
    A.set(p.x - this.dir.x * back - this.dir.z * this.side * 0.6, p.y + up, p.z - this.dir.z * back + this.dir.x * this.side * 0.6);
    // Hold on the golfer, then away after the ball.
    const go = smoothstep(putt ? 0.25 : 0.3, putt ? 1.8 : 1.75, this.t);
    B.lerpVectors(this.front, A, go); const jump = cam.position.distanceTo(B) > 60;
    if (go < 1 || jump) cam.position.copy(B); else cam.position.lerp(B, 1 - Math.exp(-dt * 9));
    const { x, z } = cam.position, floor = Math.max(floorOf(x, z), here.venue.surface(x, z) === 'water' ? here.venue.waterLevel(x, z) : -99) + (putt ? 0.35 : 0.9); cam.position.y = Math.max(cam.position.y, floor);
    this.place(p, rest);
  }
  /** Turn the lens. The look swings the long way past the camera rather than straight through it. */
  private place(p: THREE.Vector3, rest = 0): void {
    const { cam, putt } = this, turn = smoothstep(putt ? 0.1 : 0.12, putt ? 1.1 : 0.85, this.t), far = Math.hypot(p.x - this.origin.x, p.z - this.origin.z);
    L.copy(this.origin).addScaledVector(this.dir, -0.2); L.y += putt ? 0.55 : 0.95; A.copy(p).addScaledVector(this.dir, putt ? 0.5 : 1.5);
    const ya = Math.atan2(L.x - cam.position.x, -(L.z - cam.position.z)), yb = Math.atan2(A.x - cam.position.x, -(A.z - cam.position.z)), pa = Math.atan2(L.y - cam.position.y, Math.hypot(L.x - cam.position.x, L.z - cam.position.z)), pb = Math.atan2(A.y - cam.position.y, Math.max(0.5, Math.hypot(A.x - cam.position.x, A.z - cam.position.z)));
    const d = Math.atan2(Math.sin(yb - ya), Math.cos(yb - ya)); cam.rotation.set(clamp(lerp(pa, pb, turn), -1.2, 1.2), -(ya + d * turn), 0, 'YXZ');
    const fov = lerp(lerp(31, 58, smoothstep(0.05, 0.9, this.t)), putt ? 44 : lerp(46, 40, smoothstep(30, 160, far)), smoothstep(0.9, 2.2, this.t)) - rest * 6; if (Math.abs(fov - cam.fov) > 0.05) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }
}

/** One moment of a swing: seconds from impact, arm position, and how far the body has turned. */
type Beat = [t: number, s: number, open: number];
/** Everything needed to play a shot again, exactly as it happened. */
export interface Take {
  origin: Vec3; aim: number; putt: boolean; side: number; launch: Launch; wind: Wind; club: ClubId; /** Height of the tee it sat on. */ peg: number; power: number; path: number;
  /** The player's own cart as it stood then, or null when it was out of sight. */ cart: { at: Vec3; turn: [number, number, number, number] } | null;
  beats: Beat[]; /** When it starts: just before the club was taken back. */ from: number; caption: string;
}
export type CamState = { show: 'live' } | { show: 'keep'; making: number | null } | null;

/**
 * Runs the ball cam. It goes live when the player steps up to the ball and remembers the swing as it is made. Nothing is
 * recorded as video: a clip is played again from what is remembered, which is why it can be full HD on any machine.
 */
export class BallCam {
  readonly drone = new Drone();
  /** Size of the pictures in the little window. */
  readonly size: THREE.Vector2;
  stage: 'off' | 'address' | 'flight' | 'keep' = 'off';
  take: Take | null = null;
  private tape: Beat[] = []; private clock = 0; private begun = 0; private hitAt = 0; private due = 0; private ready = false;
  private canvas: HTMLCanvasElement | null = null; private g: CanvasRenderingContext2D | null = null; private key = '';

  constructor(private level: 'low' | 'medium' | 'high', private tell: (s: CamState) => void, /** On a phone, where drawing the course a second time is most of the work: a smaller picture, and fewer of them. */ private pocket = false) { this.size = new THREE.Vector2(); this.grade(level); }
  grade(level: 'low' | 'medium' | 'high'): void { this.level = level; const w = (this.pocket ? { low: 320, medium: 448, high: 576 } : { low: 384, medium: 576, high: 768 })[level]; this.size.set(w, (w * 9) / 16); if (this.canvas) this.attach(this.canvas); }

  attach(c: HTMLCanvasElement | null): void { this.canvas = c; this.g = null; if (c) { c.width = this.size.x; c.height = this.size.y; this.g = c.getContext('2d', { alpha: false }); this.due = 0; } }
  get open() { return this.stage !== 'off' && this.canvas !== null; }

  /** Someone is standing over the ball. A clip still on offer stays until they begin to swing. */
  address(origin: Vec3, aim: number, putt: boolean, side: number): void {
    this.ready = true; if (this.stage === 'keep' || this.stage === 'flight') return;
    const key = `${origin.x}|${origin.z}|${aim}|${putt}|${side}`; if (key !== this.key || this.stage === 'off') { this.key = key; this.drone.hover(origin, aim, putt, side); }
    if (this.stage !== 'address') { this.stage = 'address'; this.tell({ show: 'live' }); }
  }
  /** They have stepped away without hitting it. */
  leave(): void { this.ready = false; if (this.stage === 'address') this.close(); }
  /** The club starts back for a real swing. */
  begin(): void { this.begun = this.clock; if (this.stage === 'keep') this.close(); }
  strike(take: Omit<Take, 'beats' | 'from' | 'caption'>): void {
    this.close(); this.hitAt = this.clock; this.ready = false; const from = Math.max(this.begun - LEAD, this.clock - 14);
    const beats = this.tape.filter((b) => b[0] >= from - 0.2).map(([t, s, o]): Beat => [t - this.clock, s, o]); beats.push([0, 0, 1]);
    this.take = { ...take, beats, from: Math.min(from - this.clock, -LEAD), caption: '' }; this.drone.hover(take.origin, take.aim, take.putt, take.side); this.stage = 'flight'; this.tell({ show: 'live' });
  }
  /** The server saw the shot a little differently. */
  correct(launch: Launch, wind: Wind): void { if (this.take && this.stage === 'flight') { this.take.launch = launch; this.take.wind = wind; } }
  caption(text: string): void { if (this.take) this.take.caption = text; }
  close(): void { if (this.stage === 'off') return; this.stage = 'off'; this.key = ''; this.take = null; this.tell(null); }
  offer(): void { if (!this.take) { this.close(); return; } this.stage = 'keep'; this.tell({ show: 'keep', making: null }); }
  progress(f: number | null): void { if (this.stage === 'keep') this.tell({ show: 'keep', making: f }); }

  /** Remember this moment of the swing. */
  remember(dt: number, s: number, open: number): void {
    this.clock += dt; if (this.stage === 'flight' && this.take && this.clock - this.hitAt < 2.6) { this.take.beats.push([this.clock - this.hitAt, s, open]); return; }
    if (!this.ready) return; this.tape.push([this.clock, s, open]); if (this.tape.length > 2400) this.tape.splice(0, 600);
  }
  private stirred = 0; /** Frames since the last picture: on a phone never two of them in a row, or everything slows down together. */ private gap = 0;
  /** True when the window wants a new picture. `moving`: the golfer in it is doing something; one who stands still over the ball looks the same from one second to the next. */
  wants(dt: number, moving = true): boolean {
    this.due -= dt; this.stirred = moving ? 1.2 : this.stirred - dt; if (!this.g) return false; const still = this.stage === 'address' && this.stirred <= 0, rate = this.pocket ? (still ? 1 : this.stage === 'address' ? 12 : 15) : this.stage === 'address' ? (still ? 6 : { low: 10, medium: 18, high: 30 }[this.level]) : this.level === 'low' ? 24 : 30;
    if (moving) this.due = Math.min(this.due, 1 / rate); this.gap++; if (this.due > 0 || (this.pocket && this.gap < 3)) return false; this.gap = 0; this.due = Math.max(this.due + 1 / rate, 0); return true;
  }
  /** Take the picture just drawn in the corner of the main canvas. */
  copy(from: HTMLCanvasElement, height: number): void {
    const { x: w, y: h } = this.size; if (!this.g) return; this.g.drawImage(from, 0, height - h, w, h, 0, 0, w, h); stamp(this.g, w, h, this.take?.caption ?? '');
  }
}
/** The name of the game and of the shot, along the bottom of the picture. */
export function stamp(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, caption: string): void {
  const px = Math.round(h / 17); g.font = `600 ${px}px "Barlow Condensed", "Arial Narrow", sans-serif`; g.textBaseline = 'alphabetic'; g.shadowColor = 'rgba(0,20,14,.8)'; g.shadowBlur = px * 0.4; g.fillStyle = '#fbf6ea';
  g.textAlign = 'right'; g.fillText('Concede', w - px * 0.8, h - px * 0.8); if (caption) { g.textAlign = 'left'; g.fillText(caption, px * 0.8, h - px * 0.8); } g.shadowBlur = 0;
}
