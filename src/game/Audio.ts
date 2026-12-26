import type { ClubKind } from '../../shared/clubs';
import type { BallEvent } from '../../shared/physics';

/** All sound is synthesised, so there is nothing to download. */
export class GameAudio {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private noise!: AudioBuffer;
  private birdTimer = 0;
  muted = false;

  /** Browsers only allow audio after a user gesture. */
  unlock(): void {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    try { this.ctx = new AudioContext(); } catch { return; }
    const c = this.ctx;
    this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : 0.8; this.out.connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Breeze and distant surf.
    for (const [freq, gain, rate] of [[420, 0.018, 0.09], [190, 0.045, 0.13]]) {
      const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
      const g = c.createGain(); g.gain.value = gain;
      const lfo = c.createOscillator(); lfo.frequency.value = rate; const lg = c.createGain(); lg.gain.value = gain * 0.6; lfo.connect(lg).connect(g.gain); lfo.start();
      s.connect(f).connect(g).connect(this.out); s.start();
    }
  }
  setMuted(m: boolean): void { this.muted = m; if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.05); }

  private hiss(t: number, dur: number, type: BiquadFilterType, freq: number, q: number, gain: number, sweep = freq): void {
    const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = type; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, sweep), t + dur); f.Q.value = q;
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.out); s.start(t, Math.random() * 2, dur + 0.02);
  }
  private tone(t: number, dur: number, freq: number, gain: number, type: OscillatorType = 'sine', to = freq): void {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + dur + 0.02);
  }

  whoosh(power: number): void { if (this.ctx) this.hiss(this.ctx.currentTime, 0.2, 'bandpass', 500, 1.2, 0.1 * power, 2400); }
  strike(kind: ClubKind, power: number, volume = 1): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, v = (0.25 + 0.75 * power) * volume;
    if (kind === 'putter') { this.tone(t, 0.06, 1500, 0.16 * volume, 'triangle', 900); return; }
    if (kind === 'driver' || kind === 'wood') {
      this.hiss(t, 0.05, 'bandpass', 3200, 0.8, 0.9 * v); this.tone(t, 0.16, 2350, 0.13 * v, 'triangle', 2200); this.tone(t, 0.09, 860, 0.3 * v, 'triangle', 520);
    } else {
      this.hiss(t, 0.035, 'highpass', 2600, 0.7, 0.6 * v); this.tone(t, 0.07, 1250, 0.25 * v, 'triangle', 700); this.hiss(t + 0.012, 0.12, 'lowpass', 700, 0.6, 0.45 * v, 180);
    }
  }
  ball(e: BallEvent, distance: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + Math.min(0.5, distance / 340), v = Math.min(1, e.speed / 14) / (1 + distance / 70);
    if (v < 0.01) return;
    if (e.type === 'splash') { this.hiss(t, 0.5, 'bandpass', 900, 0.7, 0.8 * v, 300); this.tone(t + 0.05, 0.16, 380, 0.2 * v, 'sine', 160); }
    else if (e.type === 'trunk') { this.tone(t, 0.1, 420, 0.8 * v, 'triangle', 240); this.hiss(t, 0.05, 'bandpass', 1400, 1, 0.5 * v); }
    else if (e.type === 'bounce') { if (e.surface === 'sand') this.hiss(t, 0.2, 'bandpass', 1500, 0.6, 0.6 * v, 500); else { this.tone(t, 0.08, 150, 0.8 * v, 'sine', 70); this.hiss(t, 0.05, 'lowpass', 600, 0.6, 0.4 * v); } }
  }
  brush(power: number): void { if (this.ctx) this.hiss(this.ctx.currentTime, 0.14, 'bandpass', 1500, 0.7, 0.16 * (0.4 + power), 600); }
  step(run: boolean, soft: boolean): void { if (this.ctx) this.hiss(this.ctx.currentTime, 0.07, 'lowpass', soft ? 900 : 1500, 0.6, run ? 0.075 : 0.045, 300); }
  page(): void { if (!this.ctx) return; const t = this.ctx.currentTime; this.hiss(t, 0.16, 'bandpass', 2600, 0.7, 0.13, 5200); this.hiss(t + 0.13, 0.07, 'bandpass', 1500, 0.8, 0.1, 700); }
  lock(): void { if (!this.ctx) return; const t = this.ctx.currentTime; this.tone(t, 0.05, 2100, 0.05); this.tone(t + 0.08, 0.07, 2100, 0.05); }
  chime(good: boolean): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    (good ? [784, 1175] : [659]).forEach((f, i) => this.tone(t + i * 0.09, 0.45, f, 0.05));
  }
  update(dt: number): void {
    if (!this.ctx || this.muted || (this.birdTimer -= dt) > 0) return;
    this.birdTimer = 2.5 + Math.random() * 6;
    const t = this.ctx.currentTime, base = 2300 + Math.random() * 1700, n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) this.tone(t + i * (0.11 + Math.random() * 0.05), 0.08, base * (1 + (Math.random() - 0.5) * 0.15), 0.012, 'sine', base * (0.8 + Math.random() * 0.5));
  }
}
