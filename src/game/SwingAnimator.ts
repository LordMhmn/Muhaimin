import { clamp, lerp } from '../../shared/math';

/**
 * Single "swing position" value that drives both the first-person arms and the avatars:
 * -1 top of the backswing, 0 impact/address, +1 full finish.
 */
export class SwingAnimator {
  s = 0;
  private mode: 'idle' | 'live' | 'back' | 'down' | 'through' | 'hold' | 'return' = 'idle';
  private t = 0;
  private from = 0;
  private live = 0;
  private power = 1;
  private reach = 1;
  private onImpact: (() => void) | null = null;

  get busy() { return this.mode !== 'idle' && this.mode !== 'live'; }

  /** Follow the player's drag in real time. */
  follow(s: number): void {
    if (this.busy) return;
    this.live = clamp(s, -1, 0);
    this.mode = 'live';
  }
  lower(): void { if (!this.busy) { this.live = 0; this.mode = 'live'; } }

  /** `reach` limits the arc for putts. */
  swing(power: number, reach: number, onImpact: () => void): void {
    this.power = clamp(power, 0.12, 1);
    this.reach = reach;
    this.onImpact = onImpact;
    this.from = this.s;
    this.t = 0;
    this.mode = this.s < -0.2 * reach - 0.02 ? 'down' : 'back';
  }

  update(dt: number): void {
    this.t += dt;
    const top = -(0.32 + 0.68 * this.power) * this.reach;
    switch (this.mode) {
      case 'live':
        this.s += (this.live - this.s) * (1 - Math.exp(-dt * 26));
        if (this.live === 0 && Math.abs(this.s) < 0.002) { this.s = 0; this.mode = 'idle'; }
        break;
      case 'back': {
        const k = clamp(this.t / 0.24, 0, 1);
        this.s = lerp(this.from, top, k * k * (3 - 2 * k));
        if (k === 1) { this.mode = 'down'; this.from = this.s; this.t = 0; }
        break;
      }
      case 'down': {
        const dur = (this.reach < 0.5 ? 0.16 : 0.1) + 0.06 * Math.abs(this.from);
        const k = clamp(this.t / dur, 0, 1);
        this.s = this.from * (1 - k * k);
        if (k === 1) { this.mode = 'through'; this.t = 0; const f = this.onImpact; this.onImpact = null; f?.(); }
        break;
      }
      case 'through': {
        const k = clamp(this.t / 0.5, 0, 1);
        this.s = (0.25 + 0.75 * this.power) * this.reach * (1 - Math.pow(1 - k, 2.6));
        if (k === 1) { this.mode = 'hold'; this.t = 0; }
        break;
      }
      case 'hold':
        if (this.t > 1.1) { this.mode = 'return'; this.from = this.s; this.t = 0; }
        break;
      case 'return': {
        const k = clamp(this.t / 0.8, 0, 1);
        this.s = lerp(this.from, 0, k * k * (3 - 2 * k));
        if (k === 1) this.mode = 'idle';
        break;
      }
      case 'idle': this.s = 0;
    }
  }
  /** Cut short the finish when the player is ready for the next ball. */
  ready(): void {
    if (this.mode === 'through' || this.mode === 'hold') { this.mode = 'return'; this.from = this.s; this.t = 0; }
  }
}
