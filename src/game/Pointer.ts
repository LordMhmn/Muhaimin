import { isTurned } from '../store';

/**
 * The game's own pointer. While playing, the browser hides the system one and hands us raw movement; this turns that back
 * into a position, draws it, and lets it press the buttons on screen. Where the browser refuses, the drawn pointer simply
 * sits where the real one is, with the real one hidden.
 */
export class Pointer {
  x = innerWidth / 2; y = innerHeight / 2;
  /** Pointer being steered: over the ball, or freed with Tab while walking. */ private free = false;
  sensitivity = 1; /** The browser has said no; dragging does the same job. */ refused = false;
  private el = document.createElement('div'); private under: Element | null = null; private pressed: HTMLElement | null = null; private relayed = 0; private off: (() => void)[] = [];
  /** Asked to give the pointer back once a dialog has closed. */ private again = false;

  constructor(private canvas: HTMLElement, private wants: () => boolean, private onChange: (locked: boolean) => void) {
    this.el.className = 'pointer'; this.el.innerHTML = '<svg viewBox="0 0 26 30" width="26" height="30" aria-hidden="true"><path d="M3 2.500 22 15.500l-8.400 1.500 4.700 8.700-3.700 2-4.700-8.800L3 25.200Z"/></svg>'; this.el.hidden = true; document.body.append(this.el);
    const on = <T extends Event>(t: EventTarget, k: string, f: (e: T) => void, o?: AddEventListenerOptions) => { t.addEventListener(k, f as EventListener, o); this.off.push(() => t.removeEventListener(k, f as EventListener, o)); };
    on(document, 'pointerlockchange', () => { this.refused = false; if (!this.locked) this.release(); this.onChange(this.locked); this.draw(); });
    // Captured events all arrive at the canvas. Those that belong to a button are passed on to it.
    on<PointerEvent>(window, 'pointermove', (e) => { if (e.pointerType !== 'mouse' || !e.isTrusted) return; if (this.locked) { if (this.free) this.shift(e.movementX, e.movementY); } else { this.x = e.clientX; this.y = e.clientY; } this.hover(e); this.draw(); }, { capture: true });
    on<PointerEvent>(window, 'pointerdown', (e) => { if (e.isTrusted && this.locked && this.free) this.relay(e, 'down'); }, { capture: true });
    on<PointerEvent>(window, 'pointerup', (e) => { if (e.isTrusted && this.locked) this.relay(e, 'up'); }, { capture: true });
    on<MouseEvent>(window, 'click', (e) => { if (e.isTrusted && this.locked && performance.now() - this.relayed < 60) { e.stopPropagation(); e.preventDefault(); } }, { capture: true });
  }
  dispose(): void { this.off.forEach((f) => f()); this.el.remove(); document.documentElement.classList.remove('ingame'); }

  get locked(): boolean { return document.pointerLockElement === this.canvas; }
  get mouse(): boolean { return matchMedia('(pointer: fine)').matches; }
  /** Take the system pointer out of the way. Needs a click or a key first; the browser decides. */
  grab(): void {
    if (this.locked || !this.mouse || !this.wants()) return;
    try {
      const raw = this.canvas.requestPointerLock as (o?: object) => Promise<void> | undefined;
      const plain = () => { try { raw.call(this.canvas)?.catch?.(() => { this.refused = true; }); } catch { this.refused = true; } };
      raw.call(this.canvas, { unadjustedMovement: true })?.catch?.((e: Error) => { if (e?.name === 'NotSupportedError') plain(); else this.refused = true; });
    } catch { this.refused = true; }
  }
  let(): void { if (this.locked) document.exitPointerLock(); }
  /** A dialog needs an ordinary pointer; it is taken back when the dialog closes. */
  suspend(on: boolean): void { if (on) { this.again = this.locked || this.again; this.let(); this.draw(); } else { if (this.again) { this.again = false; this.grab(); } this.draw(); } }
  /** Show and steer the pointer, or leave the centre of the view to a crosshair. */
  steer(on: boolean, centre: boolean): void { if (on === this.free) return; this.free = on; if (on && centre && this.locked) { this.x = innerWidth / 2 + 46; this.y = innerHeight / 2 + 46; } if (!on) this.hover(null); this.draw(); }
  get steering(): boolean { return this.free; }
  /** Where the pointer is, whoever is moving it. */
  at(e: PointerEvent): { x: number; y: number } { return this.locked ? { x: this.x, y: this.y } : { x: e.clientX, y: e.clientY }; }
  shift(dx: number, dy: number): void { this.x = Math.min(innerWidth - 1, Math.max(0, this.x + dx * this.sensitivity)); this.y = Math.min(innerHeight - 1, Math.max(0, this.y + dy * this.sensitivity)); }
  /** The button under the pointer. */
  private button(): HTMLElement | null { return (document.elementFromPoint(this.x, this.y)?.closest('button,[role=application],a,label') as HTMLElement | null) ?? null; }
  private hover(e: PointerEvent | null): void {
    const b = e && this.locked && this.free ? this.button() : null; if (b !== this.under) { this.under?.classList.remove('over'); b?.classList.add('over'); this.under = b; }
    if (this.pressed && e) this.pressed.dispatchEvent(this.make('pointermove', e));
  }
  private make(type: string, e: PointerEvent): Event { const o = { bubbles: true, cancelable: true, clientX: this.x, clientY: this.y, pointerId: e.pointerId, pointerType: 'mouse', button: e.button, buttons: e.buttons, detail: 1 }; return type === 'click' ? new MouseEvent('click', o) : new PointerEvent(type, o); }
  private relay(e: PointerEvent, what: 'down' | 'up'): void {
    if (what === 'down') { const b = this.button(); if (!b || e.button !== 0) return; e.stopImmediatePropagation(); e.preventDefault(); this.pressed = b; b.dispatchEvent(this.make('pointerdown', e)); return; }
    const b = this.pressed; if (!b) return; this.pressed = null; this.relayed = performance.now(); e.stopImmediatePropagation(); b.dispatchEvent(this.make('pointerup', e)); if (this.button() === b) b.dispatchEvent(this.make('click', e)); else b.dispatchEvent(this.make('pointercancel', e));
  }
  private release(): void { const b = this.pressed; this.pressed = null; b?.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true })); this.hover(null); }
  draw(): void {
    const playing = this.wants() && this.mouse && !isTurned(); document.documentElement.classList.toggle('ingame', playing);
    this.el.hidden = !playing || (this.locked ? !this.free : false); if (!this.el.hidden) this.el.style.transform = `translate(${this.x - 3}px, ${this.y - 2.5}px)`;
  }
}
