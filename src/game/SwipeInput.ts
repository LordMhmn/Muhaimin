import { analyseSwipe, handSign, strokeTop, throughBall, type Hand, type Sample, type SwingInput } from '../../shared/swing';

/** Live gesture state. Pixels in the game's own frame; `back` and `through` are fractions of a full swing. */
export interface Gesture {
  x0: number; y0: number; x: number; y: number; full: number;
  /** How far behind the ball the pointer is right now. */ back: number;
  /** Past the ball, after impact. */ through: number;
  /** The swing the player would make, or is making. */ size: number;
  forward: boolean; struck: boolean; trace: Sample[];
}

interface Handlers {
  canSwing(): boolean;
  hand(): Hand;
  turned(): boolean;
  /** Pressed anywhere while a shot is playing out. */
  skip(): void;
  move(g: Gesture): void;
  /** Let go without hitting: the club comes back to the ball. */
  cancel(): void;
  /** The club has just met the ball. The finger or button is usually still down. */
  strike(s: SwingInput, trace: Sample[]): void;
  /** Let go after impact. */
  finish(): void;
  /** A tool is raised, so every drag turns the head and a tap goes to the tool. */
  holdingTool(): boolean;
  tap(x: number, y: number): void;
  look(dx: number, dy: number): void;
  lookEnd(): void;
}

/** Share of the screen height, from the top, that turns the head instead of swinging. */
export const LOOK_ZONE = 0.42;

/** Pixels of pull-back that make a full swing: a comfortable mouse stroke, or a relaxed thumb movement. */
export function fullSwingPx(width: number, touch: boolean): number {
  return touch ? Math.min(Math.max(width * 0.27, 110), 220) : Math.min(Math.max(width * 0.17, 180), 270);
}

/** One code path for mouse, pen and finger, via Pointer Events. */
export class SwipeInput {
  private id: number | null = null;
  private mode: 'swing' | 'look' = 'swing';
  private samples: Sample[] = [];
  private touch = false;
  private struck = false;
  private last = { x: 0, y: 0 };
  private off: (() => void)[] = [];

  constructor(private el: HTMLElement, private h: Handlers) {
    const on = <K extends keyof HTMLElementEventMap>(k: K, f: (e: HTMLElementEventMap[K]) => void) => {
      el.addEventListener(k, f as EventListener, { passive: false }); this.off.push(() => el.removeEventListener(k, f as EventListener));
    };
    on('pointerdown', this.down); on('pointermove', this.move); on('pointerup', this.up); on('pointercancel', this.cancel);
    on('lostpointercapture', (e) => { if (e.pointerId === this.id) this.cancel(e); });
    on('contextmenu', (e) => e.preventDefault());
    // Belt and braces for iOS Safari: no scroll, bounce, zoom or text-selection while playing.
    for (const k of ['touchstart', 'touchmove'] as const) on(k, (e) => { if (e.cancelable) e.preventDefault(); });
  }
  dispose(): void { this.off.forEach((f) => f()); }

  /** Pointer position in the game's own frame, which is a quarter turn from the page on an upright phone. */
  private at(e: PointerEvent): { x: number; y: number } { return this.h.turned() ? { x: e.clientY, y: innerWidth - e.clientX } : { x: e.clientX, y: e.clientY }; }

  private down = (e: PointerEvent): void => {
    if (this.id !== null || (e.pointerType === 'mouse' && e.button > 2)) return;
    const at = this.at(e), y = at.y / this.el.clientHeight;
    const wantsLook = this.h.holdingTool() || e.button !== 0 || y < LOOK_ZONE;
    if (!wantsLook && !this.h.canSwing()) { this.h.skip(); return; }
    this.struck = false;
    this.id = e.pointerId; this.touch = e.pointerType !== 'mouse'; this.mode = wantsLook ? 'look' : 'swing';
    this.last = at;
    this.samples = [{ ...at, t: e.timeStamp }];
    try { this.el.setPointerCapture(e.pointerId); } catch { /* synthetic pointers */ }
    if (this.mode === 'swing') this.emit();
    e.preventDefault();
  };
  private move = (e: PointerEvent): void => {
    if (e.pointerId !== this.id) return;
    if (this.mode === 'look') { const at = this.at(e); this.h.look(at.x - this.last.x, at.y - this.last.y); this.last = at; return; }
    const batch = e.getCoalescedEvents?.() ?? [];
    for (const c of batch.length ? batch : [e]) { this.push(c); this.contact(); }
    this.emit();
  };
  private push(e: PointerEvent): void {
    const p = this.samples[this.samples.length - 1];
    const at = this.at(e);
    if (e.timeStamp < p.t || (at.x === p.x && at.y === p.y)) return;
    this.samples.push({ ...at, t: e.timeStamp });
    if (this.samples.length > 3000) this.samples.splice(1, 1000);
  }
  private up = (e: PointerEvent): void => {
    if (e.pointerId !== this.id) return;
    this.id = null;
    if (this.mode === 'look') {
      this.h.lookEnd();
      const a = this.samples[0], at = this.at(e);
      if (this.h.holdingTool() && Math.hypot(at.x - a.x, at.y - a.y) < 8 && e.timeStamp - a.t < 500) this.h.tap(at.x, at.y);
      return;
    }
    this.push(e); this.contact();
    if (this.struck) this.h.finish(); else this.h.cancel();
  };
  private cancel = (e: PointerEvent): void => {
    if (e.pointerId !== this.id) return;
    this.id = null;
    if (this.mode === 'look') this.h.lookEnd(); else if (this.struck) this.h.finish(); else this.h.cancel();
  };
  private full() { return fullSwingPx(this.el.clientWidth, this.touch); }

  /** Checked on every sample, so the ball leaves while the hand is still moving. */
  private contact(): void {
    if (this.struck) return;
    const hand = this.h.hand(), hit = throughBall(this.samples, hand);
    if (!hit) return;
    const stroke = [...this.samples.slice(0, -1), hit], swing = analyseSwipe(stroke, hand, this.full());
    // Easing the club back to the ball is a change of mind, not a shot: start again from here.
    if (!swing) { this.samples = [this.samples[0], this.samples[this.samples.length - 1]].map((p) => ({ ...p, t: hit.t })); return; }
    this.struck = true;
    this.h.strike(swing, stroke);
  }

  private emit(): void {
    const s = handSign(this.h.hand()), n = this.samples.length - 1, a = this.samples[0], z = this.samples[n], full = this.full();
    const f = this.samples.map((p) => (a.x - p.x) * s), top = strokeTop(this.samples, f, full), at = -f[n] / full;
    const forward = !this.struck && f[n] - f[top] > full * 0.05;
    this.h.move({ x0: a.x, y0: a.y, x: z.x, y: z.y, full, back: Math.max(0, at), through: Math.max(0, -at), size: Math.max(0, -f[forward ? top : n] / full), forward, struck: this.struck, trace: this.samples });
  }
}
