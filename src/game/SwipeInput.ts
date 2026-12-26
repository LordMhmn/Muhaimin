import { analyseSwipe, handSign, type Hand, type Sample, type SwingInput } from '../../shared/swing';

/** Live gesture state for the on-screen swing guide. Pixel coordinates. */
export interface Gesture { x0: number; y0: number; x: number; y: number; topX: number; back: number; length: number; full: number; forward: boolean }

interface Handlers {
  canSwing(): boolean;
  hand(): Hand;
  /** Pressed anywhere while a shot is playing out. */
  skip(): void;
  move(g: Gesture): void;
  cancel(): void;
  release(s: SwingInput): void;
  /** A tool is raised, so every drag turns the head and a tap goes to the tool. */
  holdingTool(): boolean;
  tap(x: number, y: number): void;
  look(dx: number, dy: number): void;
  lookEnd(): void;
}

/** Share of the screen height, from the top, that turns the head instead of swinging. */
export const LOOK_ZONE = 0.42;

/** Pixels of swipe that make a full swing: a comfortable mouse stroke, or most of a phone's width. */
export function fullSwingPx(width: number, touch: boolean): number {
  return touch ? Math.min(Math.max(width * 0.58, 190), 380) : Math.min(Math.max(width * 0.26, 260), 420);
}

/** One code path for mouse, pen and finger, via Pointer Events. */
export class SwipeInput {
  private id: number | null = null;
  private mode: 'swing' | 'look' = 'swing';
  private samples: Sample[] = [];
  private touch = false;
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

  private down = (e: PointerEvent): void => {
    if (this.id !== null || (e.pointerType === 'mouse' && e.button > 2)) return;
    const r = this.el.getBoundingClientRect(), y = (e.clientY - r.top) / r.height;
    const wantsLook = this.h.holdingTool() || e.button !== 0 || y < LOOK_ZONE;
    if (!wantsLook && !this.h.canSwing()) { this.h.skip(); return; }
    this.id = e.pointerId; this.touch = e.pointerType !== 'mouse'; this.mode = wantsLook ? 'look' : 'swing';
    this.last = { x: e.clientX, y: e.clientY };
    this.samples = [{ x: e.clientX, y: e.clientY, t: e.timeStamp }];
    try { this.el.setPointerCapture(e.pointerId); } catch { /* synthetic pointers */ }
    if (this.mode === 'swing') this.emit();
    e.preventDefault();
  };
  private move = (e: PointerEvent): void => {
    if (e.pointerId !== this.id) return;
    if (this.mode === 'look') { this.h.look(e.clientX - this.last.x, e.clientY - this.last.y); this.last = { x: e.clientX, y: e.clientY }; return; }
    const batch = e.getCoalescedEvents?.() ?? [];
    for (const c of batch.length ? batch : [e]) this.push(c);
    this.emit();
  };
  private push(e: PointerEvent): void {
    const p = this.samples[this.samples.length - 1];
    if (e.timeStamp < p.t || (e.clientX === p.x && e.clientY === p.y)) return;
    this.samples.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
    if (this.samples.length > 3000) this.samples.splice(1, 1000);
  }
  private up = (e: PointerEvent): void => {
    if (e.pointerId !== this.id) return;
    this.id = null;
    if (this.mode === 'look') {
      this.h.lookEnd();
      const a = this.samples[0];
      if (this.h.holdingTool() && Math.hypot(e.clientX - a.x, e.clientY - a.y) < 8 && e.timeStamp - a.t < 500) this.h.tap(e.clientX, e.clientY);
      return;
    }
    this.push(e);
    const swing = analyseSwipe(this.samples, this.h.hand(), this.full());
    if (swing) this.h.release(swing); else this.h.cancel();
  };
  private cancel = (e: PointerEvent): void => {
    if (e.pointerId !== this.id) return;
    this.id = null;
    if (this.mode === 'look') this.h.lookEnd(); else this.h.cancel();
  };
  private full() { return fullSwingPx(this.el.clientWidth, this.touch); }

  private emit(): void {
    const s = handSign(this.h.hand()), a = this.samples[0], z = this.samples[this.samples.length - 1], full = this.full();
    let topX = a.x;
    for (const p of this.samples) if ((p.x - topX) * s > 0) topX = p.x;
    const back = Math.max(0, ((topX - a.x) * s) / full), length = Math.max(0, ((topX - z.x) * s) / full);
    this.h.move({ x0: a.x, y0: a.y, x: z.x, y: z.y, topX, back, length, full, forward: length > 0.06 });
  }
}
