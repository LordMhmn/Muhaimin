import { analyseSwipe, handSign, slant, strokeTop, throughBall, type Hand, type Sample, type SwingInput } from '../../shared/swing';

/** Live gesture state. Pixels in the game's own frame; `back` and `through` are fractions of a full swing. */
export interface Gesture {
  x0: number; y0: number; x: number; y: number; full: number;
  /** How far behind the ball the pointer is right now. */ back: number;
  /** Past the ball, after impact. */ through: number;
  /** The swing the player would make, or is making. */ size: number;
  forward: boolean; struck: boolean; trace: Sample[]; /** With a finger, which hides what is under it. */ touch: boolean;
}

interface Handlers {
  /** What a drag means right now. */
  mode(): 'swing' | 'look' | 'none';
  /** Mouse movement while the pointer is captured, or while aiming without a button held. */
  free(dx: number, dy: number): boolean;
  /** Any press with a mouse: capture it if the browser allows. Returns true if the press was only that. */
  grab(): boolean;
  canSwing(): boolean;
  hand(): Hand;
  turned(): boolean;
  /** Where the pointer is on the page: the game's own while the mouse is captured. */
  point(e: PointerEvent): { x: number; y: number };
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
  /** Two fingers spreading (above 1) or closing, the place between them, and how far that has moved. */
  pinch(by: number, x: number, y: number, dx: number, dy: number): void;
  look(dx: number, dy: number, touch: boolean): void;
}

/** Pixels of pull-back that make a full swing: a comfortable mouse stroke, or a relaxed thumb movement. */
export function fullSwingPx(width: number, touch: boolean): number {
  return touch ? Math.min(Math.max(width * 0.27, 110), 220) : Math.min(Math.max(width * 0.17, 180), 270);
}

/** One code path for mouse, pen and finger, via Pointer Events. */
export class SwipeInput {
  private id: number | null = null;
  private second: { id: number; x: number; y: number } | null = null; private pinched = false;
  private mode: 'swing' | 'look' = 'swing';
  private samples: Sample[] = [];
  private touch = false;
  private full = 200;
  private struck = false;
  private last = { x: 0, y: 0 }; private seen = { x: 0, y: 0 };
  private off: (() => void)[] = [];

  constructor(private el: HTMLElement, private h: Handlers) {
    const on = <K extends keyof HTMLElementEventMap>(k: K, f: (e: HTMLElementEventMap[K]) => void) => {
      el.addEventListener(k, f as EventListener, { passive: false }); this.off.push(() => el.removeEventListener(k, f as EventListener));
    };
    on('pointerdown', this.down); on('pointermove', this.move); on('pointerup', this.up); on('pointercancel', this.cancel);
    // Hiding the system pointer also ends its capture, mid-swing or not; the mouse is still held, so carry on.
    on('lostpointercapture', (e) => { if (e.pointerId === this.id && e.pointerType !== 'mouse') this.cancel(e); });
    const loose = (e: PointerEvent) => { if (e.pointerType === 'mouse' && e.target !== el) this.up(e); };
    addEventListener('pointerup', loose); this.off.push(() => removeEventListener('pointerup', loose));
    on('contextmenu', (e) => e.preventDefault());
    const free = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      // Browsers disagree about movementX, so it is only used while the pointer is captured and has no position.
      const locked = !!document.pointerLockElement, dx = locked ? e.movementX : e.clientX - this.seen.x, dy = locked ? e.movementY : e.clientY - this.seen.y;
      this.seen = { x: e.clientX, y: e.clientY };
      if ((dx || dy) && this.h.free(dx, dy)) this.last = this.at(e);
    };
    addEventListener('pointermove', free); this.off.push(() => removeEventListener('pointermove', free));
    // Belt and braces for iOS Safari: no scroll, bounce, zoom or text-selection while playing.
    for (const k of ['touchstart', 'touchmove'] as const) on(k, (e) => { if (e.cancelable) e.preventDefault(); });
  }
  dispose(): void { this.off.forEach((f) => f()); }

  /** Pointer position in the game's own frame, which is a quarter turn from the page on an upright phone. */
  private at(e: PointerEvent): { x: number; y: number } { return this.h.turned() ? { x: e.clientY, y: innerWidth - e.clientX } : this.h.point(e); }

  private down = (e: PointerEvent): void => {
    if (this.id !== null && this.mode === 'look' && this.touch && !this.second && e.pointerId !== this.id && this.h.holdingTool()) { this.second = { id: e.pointerId, ...this.at(e) }; this.pinched = true; try { this.el.setPointerCapture(e.pointerId); } catch { /* synthetic pointers */ } return; }
    if (this.id !== null || (e.pointerType === 'mouse' && e.button > 2)) return;
    const at = this.at(e), mode = this.h.mode(), wantsLook = mode === 'look';
    if (e.pointerType === 'mouse' && this.h.grab()) return;
    if (mode === 'none') return;
    if (!wantsLook && (e.button !== 0 || !this.h.canSwing())) { if (e.button === 0) this.h.skip(); return; }
    this.struck = false; this.second = null; this.pinched = false;
    this.id = e.pointerId; this.touch = e.pointerType !== 'mouse'; this.mode = wantsLook ? 'look' : 'swing';
    this.last = at;
    this.samples = [{ ...at, t: e.timeStamp }];
    // Near the edge there is less room to pull back, so a full swing takes less travel. Fixed when the drag begins.
    const room = handSign(this.h.hand()) > 0 ? this.el.clientWidth - at.x : at.x;
    this.full = Math.min(fullSwingPx(this.el.clientWidth, this.touch), Math.max(60, room - 14));
    try { this.el.setPointerCapture(e.pointerId); } catch { /* synthetic pointers */ }
    if (this.mode === 'swing') this.emit();
    e.preventDefault();
  };
  private move = (e: PointerEvent): void => {
    if (this.second && (e.pointerId === this.second.id || e.pointerId === this.id)) {
      const s = this.second, at = this.at(e), was = Math.hypot(s.x - this.last.x, s.y - this.last.y), mx = (s.x + this.last.x) / 2, my = (s.y + this.last.y) / 2; if (e.pointerId === s.id) Object.assign(s, at); else this.last = at;
      const now = Math.hypot(s.x - this.last.x, s.y - this.last.y); const x = (s.x + this.last.x) / 2, y = (s.y + this.last.y) / 2; if (was > 20 && now > 20) this.h.pinch(now / was, x, y, x - mx, y - my); return;
    }
    if (e.pointerId !== this.id) return;
    if (this.mode === 'look') { if (document.pointerLockElement) return; const at = this.at(e); if (this.touch || !this.h.free(0, 0)) this.h.look(at.x - this.last.x, at.y - this.last.y, this.touch); this.last = at; return; }
    const batch = e.getCoalescedEvents?.() ?? [];
    // A captured mouse reports movement, not places: the game's pointer has already added it up.
    for (const c of batch.length && !document.pointerLockElement ? batch : [e]) { this.push(c); this.contact(); }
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
    if (this.second?.id === e.pointerId) { this.second = null; return; }
    if (e.pointerId !== this.id) return;
    this.id = null;
    if (this.mode === 'look') {
      const a = this.samples[0], at = this.at(e);
      this.second = null;
      if (this.h.holdingTool() && !this.pinched && Math.hypot(at.x - a.x, at.y - a.y) < 8 && e.timeStamp - a.t < 500) this.h.tap(at.x, at.y);
      return;
    }
    this.push(e); this.contact();
    if (this.struck) this.h.finish(); else this.h.cancel();
  };
  private cancel = (e: PointerEvent): void => {
    if (this.second?.id === e.pointerId) { this.second = null; return; }
    if (e.pointerId !== this.id) return;
    this.id = null;
    if (this.mode === 'look') return; if (this.struck) this.h.finish(); else this.h.cancel();
  };

  /** Checked on every sample, so the ball leaves while the hand is still moving. */
  private contact(): void {
    if (this.struck) return;
    const hand = this.h.hand(), hit = throughBall(this.samples, hand);
    if (!hit) return;
    const stroke = [...this.samples.slice(0, -1), hit], swing = analyseSwipe(stroke, hand, this.full);
    // Easing the club back to the ball is a change of mind, not a shot: start again from here.
    if (!swing) { this.samples = [this.samples[0], this.samples[this.samples.length - 1]].map((p) => ({ ...p, t: hit.t })); return; }
    this.struck = true;
    this.h.strike(swing, stroke);
  }

  private emit(): void {
    const s = handSign(this.h.hand()), n = this.samples.length - 1, a = this.samples[0], z = this.samples[n], full = this.full;
    const f = this.samples.map((p) => (a.x - p.x) * s), top = strokeTop(this.samples, f, full), long = (i: number) => (-f[i] * slant(f[i], this.samples[i].y - a.y)) / full, at = long(n);
    const forward = !this.struck && f[n] - f[top] > full * 0.05;
    this.h.move({ x0: a.x, y0: a.y, x: z.x, y: z.y, full, back: Math.max(0, at), through: Math.max(0, -at), size: Math.max(0, long(forward ? top : n)), forward, struck: this.struck, trace: this.samples, touch: this.touch });
  }
}
