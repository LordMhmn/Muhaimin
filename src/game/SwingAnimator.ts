import { DEG, clamp, lerp, smoothstep } from '../../shared/math';

/**
 * Single "swing position" value that drives both the first-person arms and the avatars:
 * -1 top of the backswing, 0 impact/address, +1 full finish.
 */
export class SwingAnimator {
  s = 0;
  /**
   * How far the body has unwound toward the target, 0..1. A real downswing starts from the ground: hips, then chest,
   * then arms, then club. The same arm position therefore looks different going back (0) and coming down (toward 1).
   */
  open = 0;
  private openFrom = 0;
  private lowest = 0;
  private mode: 'idle' | 'live' | 'back' | 'down' | 'through' | 'hold' | 'return' = 'idle';
  private t = 0;
  /** Seconds the finish is held before the club comes back down. */
  pose = 1.3;
  /** The ball is away and the eyes have come up after it, until the club comes back down. */
  watching = false;
  private from = 0;
  private live = 0;
  private hand = 0;
  private power = 1;
  private reach = 1;
  private onImpact: (() => void) | null = null;

  get busy() { return this.mode !== 'idle' && this.mode !== 'live'; }

  /** Follow the player's drag in real time. */
  follow(s: number): void {
    // The player's hand always wins: starting a new swing takes over from any follow-through still playing.
    if (this.busy) { if (s === 0) return; this.lowest = 0; this.onImpact = null; }
    this.live = clamp(s, -1, 0);
    if (this.live === 0) this.lowest = 0; else this.lowest = Math.min(this.lowest, this.live);
    this.mode = 'live';
  }
  /** The club meets the ball now; carry on through under the player's hand, then by itself. */
  strike(power: number, reach: number): void {
    this.power = clamp(power, 0.12, 1); this.reach = reach; this.onImpact = null;
    this.s = 0; this.open = 1; this.live = 0; this.lowest = 0; this.hand = 0; this.t = 0; this.mode = 'through';
  }
  /** Pointer position past the ball, 0..1. */
  through(s: number): void { if (this.mode === 'through') this.hand = clamp(s, 0, 1) * (0.25 + 0.75 * this.power) * this.reach; }
  lower(): void { if (!this.busy) { this.live = 0; this.mode = 'live'; } }

  /** `reach` limits the arc for putts. */
  swing(power: number, reach: number, onImpact: () => void): void {
    this.power = clamp(power, 0.12, 1);
    this.reach = reach;
    this.onImpact = onImpact; this.hand = 0;
    this.from = this.s; this.openFrom = this.open; this.lowest = 0;
    this.t = 0;
    this.mode = this.s < -0.2 * reach - 0.02 ? 'down' : 'back';
  }

  update(dt: number): void {
    this.t += dt; this.watching = this.mode === 'hold' || (this.mode === 'through' && this.t > 0.5);
    const top = -(0.32 + 0.68 * this.power) * this.reach;
    switch (this.mode) {
      case 'live':
        this.s += (this.live - this.s) * (1 - Math.exp(-dt * 75));
        {
          const started = this.lowest < -0.1 && this.live > this.lowest + 0.04;
          this.open += ((started ? 1 - this.live / this.lowest : 0) - this.open) * (1 - Math.exp(-dt * 45));
        }
        if (this.live === 0 && Math.abs(this.s) < 0.002) { this.s = 0; this.mode = 'idle'; }
        break;
      case 'back': {
        const k = clamp(this.t / (this.reach < 0.5 ? 0.38 : 0.62), 0, 1); // an unhurried backswing
        this.s = lerp(this.from, top, k * k * (3 - 2 * k)); this.open *= 1 - k;
        if (k === 1) { this.mode = 'down'; this.from = this.s; this.openFrom = this.open; this.t = 0; }
        break;
      }
      case 'down': {
        const dur = (this.reach < 0.5 ? 0.16 : 0.07) + 0.16 * Math.abs(this.from);
        const k = clamp(this.t / dur, 0, 1);
        this.s = this.from * (1 - k * k);
        this.open = lerp(this.openFrom, 1, smoothstep(0, 0.9, k));
        if (k === 1) { this.mode = 'through'; this.t = 0; const f = this.onImpact; this.onImpact = null; f?.(); }
        break;
      }
      case 'through': {
        // Leaves the ball at full speed, then bleeds off into a balanced finish.
        const k = clamp(this.t / 0.72, 0, 1);
        this.s = (0.25 + 0.75 * this.power) * this.reach * (1 - Math.pow(1 - k, 4.2));
        this.s = Math.max(this.s, this.hand);
        if (k === 1) { this.mode = 'hold'; this.t = 0; }
        break;
      }
      case 'hold':
        if (this.t > this.pose) { this.mode = 'return'; this.from = this.s; this.t = 0; }
        break;
      case 'return': {
        const k = clamp(this.t / 0.8, 0, 1);
        this.s = lerp(this.from, 0, k * k * (3 - 2 * k)); this.open = Math.min(this.open, 1 - k);
        if (k === 1) this.mode = 'idle';
        break;
      }
      case 'idle': this.s = 0; this.open = 0;
    }
  }
  /** Walked off: the next swing starts afresh. */
  reset(): void { this.mode = 'idle'; this.s = this.open = this.live = this.lowest = 0; this.watching = false; this.onImpact = null; }
  /** Cut short the finish when the player is ready for the next ball. */
  ready(): void {
    if (this.mode === 'through' || this.mode === 'hold') { this.mode = 'return'; this.from = this.s; this.t = 0; }
  }
}

/** Wrist hinge in radians. Coming down the angle is held until late, then releases through the ball. */
export function wristHinge(s: number, open: number): number {
  const a = Math.abs(s);
  if (s >= 0) return smoothstep(0.12, 0.9, a) * 94 * DEG;
  return -lerp(smoothstep(0.1, 0.82, a), smoothstep(0.05, 0.42, a), open) * 92 * DEG;
}
/** Metres the hands lead the clubhead at the moment of contact. */
export const handsAhead = (s: number, open: number) => 0.055 * open * Math.exp(-((s / 0.17) ** 2));
