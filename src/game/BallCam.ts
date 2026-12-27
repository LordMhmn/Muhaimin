import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../../shared/math';
import type { Vec3 } from '../../shared/math';
import type { Flight } from './BallView';
import { floorOf, here } from './here';

export interface Clip { blob: Blob; url: string; name: string; size: number }
type Tell = (c: { live: boolean; clip: Clip | null } | null) => void;

/** How long the last picture is held after the ball stops, in seconds. */
const LINGER = 1.7;
const TYPES = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
const A = new THREE.Vector3(), B = new THREE.Vector3(), L = new THREE.Vector3();

/**
 * A drone for every shot: it hovers in front of the golfer looking back at them, lets the ball come past, then swings
 * round and flies along behind it until it stops. Its pictures go to a small canvas, which is also what gets recorded.
 */
export class BallCam {
  readonly cam = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 9000);
  readonly size = new THREE.Vector2(480, 270);
  flight: Flight | null = null; clip: Clip | null = null; caption = '';
  private t = 0; private stopped = 0; private due = 0; private putt = false; private side = 1;
  private origin = new THREE.Vector3(); private front = new THREE.Vector3(); private dir = new THREE.Vector3(0, 0, -1); private last = new THREE.Vector3(); private look = new THREE.Vector3();
  private canvas: HTMLCanvasElement | null = null; private g: CanvasRenderingContext2D | null = null;
  private recorder: MediaRecorder | null = null; private bits: Blob[] = [];
  private readonly rate: number;

  constructor(level: 'low' | 'medium' | 'high', private tell: Tell) {
    this.rate = level === 'low' ? 1 / 24 : 1 / 30; const [w, h] = level === 'low' ? [384, 216] : level === 'medium' ? [480, 270] : [640, 360]; this.size.set(w, h);
  }
  get width() { return this.size.x; } get height() { return this.size.y; }
  get active() { return this.flight !== null; }

  attach(c: HTMLCanvasElement | null): void {
    this.canvas = c; if (!c) { this.g = null; return; }
    c.width = this.size.x; c.height = this.size.y; this.g = c.getContext('2d', { alpha: false }); this.record();
  }
  start(f: Flight, origin: Vec3, aim: number, putt: boolean, side: number): void {
    this.stop(); this.flight = f; this.putt = putt; this.side = side; this.t = this.stopped = 0; this.due = 0; this.caption = '';
    const a = (aim * Math.PI) / 180; this.dir.set(Math.sin(a), 0, -Math.cos(a)); this.origin.set(origin.x, origin.y, origin.z); this.last.copy(this.origin); this.look.copy(this.origin);
    // In front of the golfer and a little to the open side, so the ball comes past the lens.
    const ahead = putt ? 2.7 : 6.2, out = (putt ? 0.8 : 1.5) * side, x = origin.x + this.dir.x * ahead - this.dir.z * out, z = origin.z + this.dir.z * ahead + this.dir.x * out;
    this.front.set(x, Math.max(floorOf(x, z), origin.y - 0.6) + (putt ? 0.75 : 1.25), z); this.cam.position.copy(this.front);
    this.tell({ live: true, clip: null });
  }
  /** Close the window and forget the clip. */
  stop(): void {
    const was = this.flight || this.clip; this.flight = null;
    if (this.recorder) { this.recorder.onstop = this.recorder.ondataavailable = null; try { this.recorder.stop(); } catch { /* already stopped */ } this.recorder = null; }
    if (this.clip) { const u = this.clip.url; setTimeout(() => URL.revokeObjectURL(u), 2000); this.clip = null; } if (was) this.tell(null);
  }

  /** Move the drone. True when a new picture is due. */
  advance(dt: number): boolean {
    const f = this.flight; if (!f) return false; this.t += dt; const p = f.position, { cam, putt } = this;
    if (f.finished) { this.stopped += dt; if (this.stopped > LINGER) { this.finish(); return false; } }
    // Heading eases round, so a bounce off a tree does not throw the camera about.
    B.set(p.x - this.last.x, 0, p.z - this.last.z); const step = B.length(); this.last.copy(p);
    if (step > 0.004) this.dir.lerp(B.divideScalar(step), 1 - Math.exp(-dt * 3.2)).setY(0).normalize();
    const far = Math.hypot(p.x - this.origin.x, p.z - this.origin.z), high = Math.max(0, p.y - floorOf(p.x, p.z)), rest = smoothstep(0, LINGER, this.stopped);
    const back = putt ? 1.7 : lerp(4.6, 9.5, smoothstep(2, 25, high)) * (1 - rest * 0.3), up = putt ? 0.75 : lerp(1.7, 2.6, smoothstep(2, 20, high));
    A.set(p.x - this.dir.x * back - this.dir.z * this.side * 0.6, p.y + up, p.z - this.dir.z * back + this.dir.x * this.side * 0.6);
    // Hold on the golfer, then away after the ball.
    const go = smoothstep(putt ? 0.25 : 0.3, putt ? 1.8 : 1.75, this.t), turn = smoothstep(putt ? 0.1 : 0.12, putt ? 1.1 : 0.85, this.t);
    B.lerpVectors(this.front, A, go); const jump = cam.position.distanceTo(B) > 60;
    if (go < 1 || jump) cam.position.copy(B); else cam.position.lerp(B, 1 - Math.exp(-dt * 9));
    const floor = Math.max(floorOf(cam.position.x, cam.position.z), here.venue.surface(cam.position.x, cam.position.z) === 'water' ? here.venue.waterLevel(cam.position.x, cam.position.z) : -99) + (putt ? 0.35 : 0.9); cam.position.y = Math.max(cam.position.y, floor);
    // The look swings the long way past the lens rather than straight through it.
    L.copy(this.origin).addScaledVector(this.dir, -0.2); L.y += putt ? 0.55 : 0.95; A.copy(p).addScaledVector(this.dir, putt ? 0.5 : 1.5);
    const ya = Math.atan2(L.x - cam.position.x, -(L.z - cam.position.z)), yb = Math.atan2(A.x - cam.position.x, -(A.z - cam.position.z)), pa = Math.atan2(L.y - cam.position.y, Math.hypot(L.x - cam.position.x, L.z - cam.position.z)), pb = Math.atan2(A.y - cam.position.y, Math.max(0.5, Math.hypot(A.x - cam.position.x, A.z - cam.position.z)));
    const d = Math.atan2(Math.sin(yb - ya), Math.cos(yb - ya)); cam.rotation.set(clamp(lerp(pa, pb, turn), -1.2, 1.2), -(ya + d * turn), 0, 'YXZ');
    const fov = lerp(lerp(40, 58, smoothstep(0.1, 0.9, this.t)), putt ? 44 : lerp(46, 40, smoothstep(30, 160, far)), smoothstep(0.9, 2.2, this.t)) - rest * 6; if (Math.abs(fov - cam.fov) > 0.05) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld(); this.due -= dt; if (this.due > 0 || !this.g) return false; this.due = Math.max(this.due + this.rate, 0); return true;
  }
  /** Take the picture just drawn in the corner of the main canvas. */
  copy(from: HTMLCanvasElement, height: number): void {
    const g = this.g, { x: w, y: h } = this.size; if (!g) return; g.drawImage(from, 0, height - h, w, h, 0, 0, w, h);
    const px = Math.round(h / 15); g.font = `600 ${px}px "Barlow Condensed", "Arial Narrow", sans-serif`; g.textBaseline = 'alphabetic'; g.shadowColor = 'rgba(0,20,14,.8)'; g.shadowBlur = px * 0.4; g.fillStyle = '#fbf6ea';
    g.textAlign = 'right'; g.fillText('Palmera', w - px * 0.8, h - px * 0.8); if (this.caption) { g.textAlign = 'left'; g.fillText(this.caption, px * 0.8, h - px * 0.8); } g.shadowBlur = 0;
  }

  private record(): void {
    this.bits = []; this.recorder = null; const c = this.canvas; if (!c || typeof MediaRecorder === 'undefined' || !c.captureStream) return;
    const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t)); if (!type) return;
    try {
      const r = new MediaRecorder(c.captureStream(30), { mimeType: type, videoBitsPerSecond: this.size.x > 500 ? 4_500_000 : 2_500_000 });
      r.ondataavailable = (e) => { if (e.data.size) this.bits.push(e.data); }; r.start(1000); this.recorder = r;
    } catch { /* this browser cannot record a canvas: the window still works, it just offers no clip */ }
  }
  private finish(): void {
    this.flight = null; const r = this.recorder; this.recorder = null; if (!r) { this.tell(null); return; }
    r.onstop = () => {
      const type = r.mimeType.split(';')[0] || 'video/webm', blob = new Blob(this.bits, { type }); this.bits = []; if (!blob.size) { this.tell(null); return; }
      const name = `palmera-${(this.caption || 'shot').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.${type.includes('mp4') ? 'mp4' : 'webm'}`;
      this.clip = { blob, url: URL.createObjectURL(blob), name, size: blob.size }; this.tell({ live: false, clip: this.clip });
    };
    try { r.stop(); } catch { this.tell(null); }
  }
  /** Phones get their own share sheet, which can put it in the photo library; computers download it. */
  async save(): Promise<string | null> {
    const c = this.clip; if (!c) return null; const file = new File([c.blob], c.name, { type: c.blob.type });
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); this.stop(); return null; } catch (e) { if ((e as Error).name === 'AbortError') return null; }
    }
    const a = document.createElement('a'); a.href = c.url; a.download = c.name; document.body.append(a); a.click(); a.remove(); this.stop(); return 'Clip saved to your downloads';
  }
}
