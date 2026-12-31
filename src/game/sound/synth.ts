/**
 * Every sound in the game, worked out sample by sample, so there is nothing to download. Struck things are built the way
 * they are in life: a very short hit, the handful of notes the object itself rings at, each dying at its own pace, and the
 * ground underneath.
 */
import { rng } from '../../../shared/math';

export type SoundName = 'driver' | 'wood' | 'iron' | 'wedge' | 'putter' | 'dull' | 'turf' | 'whoosh' | 'thud' | 'firm' | 'sand' | 'blast' | 'hardcourt' | 'trunk' | 'leaves' | 'bush' | 'splash' | 'cup' | 'stepGrass' | 'stepHard' | 'stepSand' | 'stepWater'
  | 'clap' | 'coin' | 'cheer' | 'aww' | 'grunt' | 'slam' | 'rake' | 'snip' | 'page' | 'pencil' | 'beep' | 'bump' | 'rattle' | 'relay' | 'creak' | 'shama' | 'thrush' | 'wren' | 'buoy' | 'lark' | 'curlew' | 'piper'
  | 'hornbill' | 'wings' | 'bulbul' | 'barbet' | 'robin' | 'dove' | 'gibbon' | 'cicada' | 'frog' | 'egret' | 'sealion' | 'gull' | 'sparrow' | 'quail' | 'jay' | 'cricket' | 'cardinal' | 'mockingbird' | 'bluebird' | 'woodpecker' | 'katydid' | 'bullfrog' | 'goose' | 'squirrel' | 'crow' | 'train';

type Mode = [hz: number, seconds: number, gain: number];
class Tape {
  readonly d: Float32Array; private r: () => number;
  constructor(readonly sr: number, seconds: number, seed: number) { this.d = new Float32Array(Math.ceil(sr * seconds)); this.r = rng(seed * 7919 + 13); }
  rand(a = 0, b = 1): number { return a + (b - a) * this.r(); }
  /** Notes that all start at once and fade, as a struck thing rings. `seconds` is the time to fall to a thousandth. */
  ring(at: number, modes: Mode[], gain = 1, attack = 0.0003): this {
    const { d, sr } = this, s = Math.floor(at * sr);
    for (const [hz, sec, g] of modes) { const w = (2 * Math.PI * hz) / sr, k = Math.exp(-6.9 / (sec * sr)), ph = this.rand(0, 0.6); let e = g * gain; for (let i = 0; s + i < d.length && e > 1e-5; i++) { d[s + i] += Math.sin(w * i + ph) * e * Math.min(1, i / (attack * sr)); e *= k; } }
    return this;
  }
  /** Noise through a band that may slide, with its own rise and fall. `rough` makes it break up into grains. */
  air(at: number, sec: number, f0: number, f1: number, q: number, gain: number, o: { rise?: number; rough?: number; shape?: number } = {}): this {
    const { d, sr } = this, s = Math.floor(at * sr), n = Math.floor(sec * sr), rise = Math.max(1, (o.rise ?? 0.001) * sr); const most = 0.8 * (Math.sqrt(4 + 1 / (q * q)) - 1 / q); /* past this the filter runs away */ let lo = 0, bp = 0, soft = 0, grain = 1, hold = 0;
    for (let i = 0; i < n && s + i < d.length; i++) {
      const t = i / n, f = f0 * Math.pow(f1 / f0, t), c = Math.min(most, 2 * Math.sin(Math.PI * Math.min(0.16, f / sr))), hp = this.r() * 2 - 1 - lo - bp / q; bp += c * hp; lo += c * bp; soft += (bp - soft) * Math.min(1, (2 * Math.PI * 1.9 * f) / sr); // real rustle and hiss fall away at the top
      if (o.rough && --hold <= 0) { hold = sr * this.rand(0.002, 0.014); grain = this.r() < o.rough ? this.rand(0, 0.15) : this.rand(0.5, 1.5); }
      d[s + i] += soft * gain * grain * Math.min(1, i / rise) * Math.pow(1 - t, o.shape ?? 2) * 0.8;
    }
    return this;
  }
  /** Pitch that slides, for thumps, bubbles and birds. `buzz` adds the harder harmonics of a rough voice. */
  glide(at: number, sec: number, f0: number, f1: number, gain: number, o: { rise?: number; fall?: number; buzz?: number; wob?: number; rate?: number } = {}): this {
    const { d, sr } = this, s = Math.floor(at * sr), n = Math.floor(sec * sr), rise = o.rise ?? 0.004, fall = o.fall ?? sec * 0.6; let ph = 0;
    for (let i = 0; i < n && s + i < d.length; i++) {
      const t = i / sr, u = i / n; ph += (2 * Math.PI * f0 * Math.pow(f1 / f0, u) * (1 + (o.wob ?? 0) * Math.sin(2 * Math.PI * (o.rate ?? 25) * t))) / sr;
      let v = Math.sin(ph); if (o.buzz) v = v * (1 - o.buzz * 0.5) + o.buzz * (Math.sin(ph * 2) * 0.55 + Math.sin(ph * 3) * 0.5 + Math.sin(ph * 4) * 0.28 + Math.sin(ph * 5) * 0.22);
      d[s + i] += v * gain * Math.min(1, t / rise) * Math.min(1, (sec - t) / fall);
    }
    return this;
  }
  /**
   * A human voice, built up note by note as a choir organ would: every overtone of the throat, each as loud as the mouth lets it
   * through. The mouth has five hollows, and moves from one vowel to the next. `tract` is the size of the person: below 1 is larger.
   */
  voice(at: number, sec: number, pitch: [when: number, hz: number][], from: number[], to: number[], gain: number, o: { tract?: number; breath?: number; soft?: number; rise?: number; fall?: number } = {}): this {
    const { d, sr } = this, s = Math.floor(at * sr), n = Math.floor(sec * sr), tract = o.tract ?? 1, soft = o.soft ?? 1.3, breath = o.breath ?? 0.1, WIDE = [75, 95, 130, 190, 260], step = 64, sway = this.rand(4.6, 6.1), start = this.rand(0, 6), phase = Array.from({ length: 48 }, () => this.rand(0, 6.28));
    const through = (hz: number, mouth: number[]) => { let g = 1; for (let k = 0; k < 5; k++) { const c = mouth[k] * tract, w = WIDE[k] * (0.7 + 0.3 * tract), a = c * c + (w * w) / 4; g *= a / Math.hypot(a - hz * hz, w * hz); } return g; };
    let ph = this.rand(0, 1), drift = 0, shake = 1; const now = new Float64Array(48), was = new Float64Array(48), z = [[0, 0], [0, 0], [0, 0]]; let first = true;
    for (let i = 0; i < n && s + i < d.length; i += step) {
      const t = i / sr, u = t / sec; let k = 0; while (k < pitch.length - 2 && u > pitch[k + 1][0]) k++; const [u0, p0] = pitch[k], [u1, p1] = pitch[k + 1], e = Math.max(0, Math.min(1, (u - u0) / (u1 - u0)));
      drift += (this.r() - 0.5) * 0.006 - drift * 0.06; shake += (this.r() - 0.5) * 0.12 - (shake - 1) * 0.15;
      const hz = p0 * Math.pow(p1 / p0, e * e * (3 - 2 * e)) * (1 + drift + 0.011 * Math.min(1, u * 3) * Math.sin(6.28 * sway * t + start)), m = Math.min(1, u * 1.7), mouth = from.map((f, q) => f + (to[q] - f) * m * m * (3 - 2 * m));
      const env = Math.min(1, t / (o.rise ?? 0.06)) ** 1.4 * Math.min(1, (sec - t) / (o.fall ?? sec * 0.45)) ** 1.5 * shake; for (let h = 0; h < 48; h++) { const f = hz * (h + 1); now[h] = f > 7200 ? 0 : env * Math.pow(h + 1, -soft) * through(f, mouth); if (first) was[h] = now[h]; } first = false;
      const R = mouth.slice(0, 3).map((f, q) => { const r = Math.exp((-Math.PI * WIDE[q] * 2.2) / sr); return [2 * r * Math.cos((6.28 * f * tract) / sr), r * r, 1 - r]; });
      for (let x = 0; x < step && s + i + x < d.length && i + x < n; x++) {
        ph = (ph + hz / sr) % 1; const a = x / step; let v = 0; for (let h = 0; h < 48; h++) { const g = was[h] + (now[h] - was[h]) * a; if (g > 1e-5) v += g * Math.sin(6.2832 * ph * (h + 1) + phase[h] * 0.35); }
        // Breath is loudest while the throat is open, and goes through the same mouth.
        const puff = (this.r() * 2 - 1) * breath * env * (0.55 + 0.45 * Math.sin(6.2832 * ph)); let b = 0; for (let q = 0; q < 3; q++) { const y = R[q][2] * puff * 6 + R[q][0] * z[q][0] - R[q][1] * z[q][1]; z[q][1] = z[q][0]; z[q][0] = y; b += y; }
        d[s + i + x] += (v * 0.4 + b) * gain;
      } was.set(now);
    }
    return this;
  }
  /** One bubble of air closing under water. Small ones are high and gone at once, big ones low; each climbs a little as it rises. */
  bubble(at: number, hz: number, gain: number, climb = 0.1): this {
    const { d, sr } = this, s = Math.floor(at * sr), k = 0.043 * hz + 0.0014 * hz ** 1.5; let ph = 0; for (let i = 0; s + i < d.length; i++) { const t = i / sr, e = Math.exp(-k * t); if (e < 0.001) break; ph += (6.2832 * hz * (1 + climb * k * t)) / sr; d[s + i] += Math.sin(ph) * e * gain * Math.min(1, t * hz * 0.7); } return this;
  }
  /** Many tiny knocks at once, crowded at the start and thinning out: grains of sand, leaves, drops. */
  scatter(at: number, sec: number, count: number, lo: number, hi: number, ring: number, gain: number, thin = 2): this {
    for (let i = 0; i < count; i++) { const u = this.r() ** thin, hz = lo * (hi / lo) ** this.r(); this.ring(at + u * sec, [[hz, ring * this.rand(0.6, 1.6), gain * this.r() ** 2 * (1 - u * 0.75)]], 1, 0.00025); } return this;
  }
  /** Evens it out to a known loudness, takes the hard edge off and closes the end silently. */
  done(peak: number, soft = 1): Float32Array {
    const { d } = this; let m = 1e-6; for (const v of d) m = Math.max(m, Math.abs(v)); const n = Math.min(d.length, Math.floor(this.sr * 0.01));
    for (let i = 0; i < d.length; i++) d[i] = (Math.tanh((d[i] / m) * soft) / Math.tanh(soft)) * peak * Math.min(1, (d.length - i) / n); return d;
  }
}

/** The hollows of the mouth for each vowel, in hertz. */
const MOUTH = { oo: [330, 780, 2350, 3350, 4300], oh: [450, 860, 2450, 3350, 4300], aw: [590, 940, 2500, 3400, 4300], ah: [740, 1240, 2550, 3500, 4400], eh: [560, 1780, 2560, 3550, 4400], uh: [560, 1160, 2400, 3400, 4300] };
/** People standing in the open are heard twice: straight, and off the ground and each other a moment later. */
function room(t: Tape, sr: number): Tape { const { d } = t; for (const [s, g] of [[0.013, 0.32], [0.029, 0.2], [0.047, 0.13]]) { const n = Math.floor(s * sr); for (let i = d.length - 1; i >= n; i--) d[i] += d[i - n] * g; } return t; }

/** One take of a sound. Different `take` numbers come out slightly different, as no two shots sound the same. */
export function make(name: SoundName, sr: number, take = 0): Float32Array {
  const seed = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 100000 + take * 101, T = (sec: number) => new Tape(sr, sec, seed), j = 1 + ((((seed * 37) % 100) / 100) - 0.5) * 0.05;
  const t0 = (a: number, b: number) => a + (b - a) * (((seed * 61) % 100) / 100);
  const m = (list: Mode[]): Mode[] => list.map(([f, s, g]) => [f * j, s, g]);
  /** Club on ball: a click, bright modes, knocking lower ones, then a faint tail `far` as loud. */
  const crack = (sec: number, click: number, high: Mode[], low: Mode[], far: number) => T(sec).air(0, 0.0045, 7000, 5600, 0.7, click).ring(0, m(high), 1, 0.00008).ring(0, m(low), 1, 0.0002).air(0.004, sec - 0.01, 3000, 1300, 0.35, far, { rough: 0.25, shape: 1.3 });
  const hollow = (p: number, song: number) => { const at = (l: Mode[]) => m(l.map(([hz, sec, g]) => [hz * p, sec, g] as Mode));
    return T(0.42).air(0, 0.019, 11500, 9500, 0.3, 2.1, { shape: 0.12 }).ring(0, at([[5696, 0.06, 0.46], [5896, 0.06, 0.42], [4976, 0.042, 0.4], [7800, 0.045, 0.3], [4464, 0.028, 0.24], [9229, 0.028, 0.22], [2819, 0.03, 0.26], [11280, 0.03, 0.2]])).ring(0, at([[820, 0.018, 0.4], [1250, 0.018, 0.3], [590, 0.02, 0.18], [200, 0.03, 0.07]]))
      .ring(0.03, at([[5668, 0.34, 0.1], [5873, 0.32, 0.09], [6190, 0.3, 0.08], [5135, 0.2, 0.09], [6780, 0.16, 0.08], [8440, 0.18, 0.08], [2819, 0.2, 0.05], [780, 0.18, 0.05], [400, 0.16, 0.02]]), song, 0.01).air(0.018, 0.3, 8000, 5400, 0.4, 0.34 * song, { shape: 2 }).done(0.95, 1.1); };
  switch (name) {
    // Measured from real strikes: nearly everything is over in ten milliseconds, brightest around 5 to 7 kHz, with hardly any bass. Then only the faint air of the place.
    // Hollow heads hold for about sixteen milliseconds, bright to the very top, then sing on near 5.7 kHz. A fairway wood is close kin to the driver.
    case 'driver': return hollow(1, 1);
    case 'wood': return hollow(0.965, 0.8);
    // Solid steel: no ring at all, a tighter and higher click, and the turf only just behind it.
    case 'iron': return crack(0.3, 1.35, [[6930, 0.017, 0.8], [7220, 0.013, 0.42], [5390, 0.014, 0.3], [4640, 0.013, 0.24], [7780, 0.01, 0.24]], [[505, 0.022, 0.24], [822, 0.024, 0.25], [1050, 0.022, 0.26], [1445, 0.024, 0.28], [3300, 0.018, 0.26]], 0.18).air(0.005, 0.1, 2200, 900, 0.6, 0.18, { rough: 0.4, shape: 1.6 }).done(0.9, 1.15);
    // A wedge digs in: a solid knock that is gone in eight milliseconds, and a low thump from the ground after it.
    case 'wedge': return T(0.24).air(0, 0.004, 4600, 3400, 0.6, 0.9).ring(0, m([[451, 0.018, 0.5], [3473, 0.012, 0.9], [1104, 0.013, 0.72], [790, 0.013, 0.36], [1620, 0.01, 0.4], [2700, 0.008, 0.26], [4700, 0.009, 0.62], [3880, 0.01, 0.4], [238, 0.018, 0.12]])).ring(0, m([[160, 0.12, 0.055], [345, 0.06, 0.06], [570, 0.09, 0.012]]), 1, 0.008).air(0.004, 0.09, 1300, 500, 0.5, 0.05, { rough: 0.3 }).done(0.85, 1.1);
    // A putt is a click with a soft body, over in three milliseconds.
    case 'putter': return T(0.09).air(0, 0.002, 2600, 1800, 0.8, 0.4).ring(0, m([[806, 0.0075, 0.6], [1260, 0.0065, 0.42], [622, 0.008, 0.36], [490, 0.009, 0.26], [1960, 0.005, 0.22], [2571, 0.005, 0.14], [3900, 0.004, 0.1], [130, 0.012, 0.08]])).ring(0, m([[7360, 0.05, 0.008], [425, 0.05, 0.006], [157, 0.06, 0.006], [777, 0.04, 0.005]])).done(0.45, 1);
    // Off the toe or thin: no ring, a flat clack that stings.
    case 'dull': return crack(0.26, 0.6, [[3100, 0.014, 0.24], [4300, 0.01, 0.16]], [[380, 0.022, 0.5], [640, 0.022, 0.6], [1180, 0.014, 0.4], [1900, 0.02, 0.26]], 0.06).done(0.8, 1.2);
    case 'turf': return T(0.24).glide(0, 0.06, 150, 80, 0.4, { fall: 0.05 }).air(0, 0.17, 2100, 700, 0.6, 1, { rough: 0.5, shape: 1.7 }).done(0.4, 1.1);
    // Only the air moving: wide and low, swelling and gone, with no whistle in it.
    case 'whoosh': return T(0.36).air(0, 0.34, 170, 520, 0.45, 0.8, { rise: 0.2, shape: 1.6 }).air(0.04, 0.28, 420, 1100, 0.4, 0.22, { rise: 0.17, shape: 1.8 }).done(0.3);
    // The ball coming down: soft turf, a firm green, sand, the path, wood, water.
    case 'thud': return T(0.2).glide(0, 0.1, 165, 70, 1, { rise: 0.002, fall: 0.09 }).air(0, 0.05, 900, 300, 0.7, 0.6).air(0.004, 0.08, 3200, 1800, 0.8, 0.14, { rough: 0.5 }).done(0.75, 1.3);
    case 'firm': return T(0.14).glide(0, 0.07, 230, 105, 1, { rise: 0.001, fall: 0.06 }).ring(0, m([[520, 0.02, 0.4]])).air(0, 0.02, 1600, 700, 0.8, 0.4).done(0.6, 1.2);
    case 'sand': return T(0.42).glide(0, 0.06, 120, 58, 0.7, { rise: 0.002, fall: 0.05 }).air(0, 0.09, 900, 420, 0.5, 0.9, { rise: 0.003, shape: 1.6 }).air(0.004, 0.2, 2600, 1500, 0.5, 0.22, { rise: 0.006, shape: 2.6 }).scatter(0.012, 0.36, 170, 1800, 5200, 0.005, 0.16, 2.2).done(0.7);
    // A bunker shot: the club never touches the ball, so there is no crack, only a dull thump and sand thrown forward.
    case 'blast': return T(0.42).air(0, 0.02, 1700, 700, 0.5, 1, { shape: 0.8 }).ring(0, m([[339, 0.04, 0.55], [717, 0.025, 0.3], [1094, 0.02, 0.24], [1507, 0.016, 0.14]])).glide(0, 0.05, 210, 130, 0.14, { fall: 0.045 }).air(0, 0.012, 6800, 5200, 0.6, 0.3).air(0.006, 0.38, 1500, 700, 0.4, 0.5, { rise: 0.012, rough: 0.35, shape: 1.8 }).done(0.85, 1.15);
    case 'hardcourt': return T(0.14).air(0, 0.003, 5200, 4000, 1, 1).ring(0, m([[2350, 0.03, 0.9], [3890, 0.02, 0.4], [1240, 0.03, 0.55]])).done(0.85, 1.4);
    case 'trunk': return T(0.22).air(0, 0.005, 2200, 1300, 0.7, 0.8).ring(0, m([[318, 0.05, 0.6], [560, 0.045, 0.9], [905, 0.03, 0.6], [1480, 0.018, 0.4], [2250, 0.01, 0.2]])).glide(0, 0.05, 150, 95, 0.35, { rise: 0.001, fall: 0.045 }).scatter(0.03, 0.16, 14, 1500, 3400, 0.006, 0.06).done(0.9, 1.2);
    case 'leaves': return T(0.7).air(0, 0.5, 3000, 2100, 0.45, 0.22, { rise: 0.02, shape: 1.6 }).scatter(0, 0.55, 210, 1500, 6200, 0.006, 0.3, 1.5).scatter(0.02, 0.4, 16, 700, 1500, 0.012, 0.22).done(0.55);
    case 'bush': return T(0.55).air(0, 0.14, 800, 420, 0.5, 0.55, { rise: 0.004 }).air(0, 0.4, 2400, 1500, 0.45, 0.25, { rise: 0.01, shape: 1.7 }).scatter(0, 0.42, 190, 1200, 5000, 0.007, 0.3, 1.8).scatter(0, 0.2, 14, 500, 1100, 0.016, 0.3).done(0.7);
    // A ball going in: the slap of the surface, the hollow plunk as the hole behind it closes, then drops falling back.
    case 'splash': { const t = T(1.25).air(0, 0.03, 2600, 1300, 0.4, 0.9, { shape: 1.4 }).glide(0, 0.035, 170, 90, 0.5, { rise: 0.002, fall: 0.03 }).bubble(0.055, t0(260, 330), 1.5, 0.16).bubble(0.085, t0(430, 560), 0.7, 0.14).air(0.02, 0.5, 1900, 1200, 0.4, 0.3, { rise: 0.05, shape: 2.4 }); for (let i = 0; i < 130; i++) { const u = t.rand() ** 1.6, big = t.rand(); t.bubble(0.06 + u * 1.0, 700 * 7 ** big, 0.3 * t.rand() ** 1.5 * (1 - u * 0.8), 0.08); } return t.done(0.8, 1.05); }
    // The ball drops on to the plastic liner, then rattles: gaps of 45, 70 and 90 milliseconds, each knock hollower than a tap on wood.
    case 'cup': { const t = T(0.6); for (const [d, v] of [[0, 0.85], [0.045, 1], [0.115, 0.45], [0.203, 0.24], [0.27, 0.12]]) t.air(d, 0.003, 8000, 6500, 0.4, 1.5 * v).ring(d, m([[424, 0.05, 0.62], [626, 0.026, 0.34], [t.rand(800, 825), 0.024, 0.4], [990, 0.022, 0.4], [1450, 0.02, 0.36], [2350, 0.012, 0.2], [3530, 0.014, 0.85], [6100, 0.005, 0.5], [8900, 0.005, 0.5]]), v); return t.done(0.7, 1.1); }
    case 'stepGrass': return T(0.2).glide(0, 0.05, 110, 60, 0.35).air(0, 0.17, 1500, 2700, 0.5, 0.6, { rise: 0.03, rough: 0.4, shape: 1.2 }).done(0.32);
    case 'stepHard': return T(0.13).glide(0, 0.04, 170, 90, 0.7).air(0, 0.02, 2200, 1200, 0.8, 0.7).air(0.035, 0.07, 3200, 2400, 0.7, 0.22, { rise: 0.01, rough: 0.5 }).done(0.36);
    case 'stepSand': return T(0.24).air(0, 0.22, 1900, 1100, 0.5, 0.8, { rise: 0.03, rough: 0.35, shape: 1.3 }).done(0.36);
    case 'stepWater': { const t = T(0.5).air(0, 0.22, 1300, 900, 0.4, 0.5, { rise: 0.03, shape: 1.8 }).bubble(0.05, t0(240, 380), 0.6, 0.12); for (let i = 0; i < 46; i++) t.bubble(0.02 + t.rand() ** 1.5 * 0.4, 600 * 6 ** t.rand(), 0.2 * t.rand(), 0.08); return t.done(0.38); }
    // Two coins laid on each other.
    case 'coin': { const t = T(0.6); for (const [d, k, v] of [[0, 1, 0.8], [0.085, 1.09, 1]]) t.air(d, 0.002, 7000, 6000, 0.8, 0.3 * v).ring(d, [[3120 * k, 0.32, 0.3], [4890 * k, 0.24, 0.24], [7350 * k, 0.12, 0.14], [2050 * k, 0.1, 0.1]], v); return t.done(0.3); }
    case 'clap': return T(0.1).air(0, 0.004, 2600, 1900, 0.9, 1.1).air(0, 0.045, 1250 * (1 + (j - 1) * 8), 950, 1.6, 1.3, { shape: 3 }).ring(0, m([[1080, 0.016, 0.5], [1750, 0.012, 0.3]])).done(0.6, 1.3);
    // A few friends at once, never one voice alone: some whoop, some shout "yeah".
    case 'cheer': { const t = T(1.7); for (let i = 0; i < 6; i++) { const her = (i + take) % 2 === 0, k = her ? 1.16 : 1, p = (her ? 430 : 255) * t.rand(0.88, 1.14), at = i ? t.rand(0.02, 0.24) : 0, sec = t.rand(0.8, 1.25);
      if (i % 3 !== 2) t.voice(at, sec, [[0, p * 0.72], [0.22, p * 1.28], [0.6, p * 1.2], [1, p * 0.82]], MOUTH.oo, MOUTH.oh, 0.9, { tract: k * t.rand(0.95, 1.05), breath: 0.16, soft: 1.5, rise: 0.09, fall: sec * 0.5 }); else t.voice(at, sec * 0.85, [[0, p * 0.8], [0.2, p * 1.08], [1, p * 0.72]], MOUTH.eh, MOUTH.ah, 0.75, { tract: k * t.rand(0.95, 1.05), breath: 0.2, soft: 1.15, rise: 0.05, fall: sec * 0.5 }); }
      return room(t, sr).done(0.6, 1.1); }
    // Everyone lets it out together, low and falling.
    case 'aww': { const t = T(1.75); for (let i = 0; i < 4; i++) { const her = (i + take) % 2 === 1, p = (her ? 262 : 142) * t.rand(0.92, 1.08), sec = t.rand(1.0, 1.3); t.voice(i ? t.rand(0.01, 0.16) : 0, sec, [[0, p * 1.02], [0.18, p * 1.1], [0.55, p * 0.92], [1, p * 0.7]], MOUTH.aw, MOUTH.oh, 0.8, { tract: (her ? 1.15 : 1) * t.rand(0.95, 1.05), breath: 0.24, soft: 1.7, rise: 0.11, fall: sec * 0.6 }); } return room(t, sr).done(0.42, 1); }
    // Effort: mostly breath, with a little throat in it.
    case 'grunt': { const her = take % 2 === 1, p = her ? 215 : 118; return T(0.42).voice(0, 0.27, [[0, p * 1.12], [0.3, p * 1.2], [1, p * 0.8]], MOUTH.uh, MOUTH.oh, 0.7, { tract: her ? 1.15 : 1, breath: 0.9, soft: 1.5, rise: 0.02, fall: 0.17 }).air(0.02, 0.3, 1100, 650, 0.6, 0.3, { rise: 0.03, shape: 1.6 }).done(0.4, 1.1); }
    case 'slam': return T(0.42).glide(0, 0.12, 128, 46, 1.1, { rise: 0.002, fall: 0.11 }).air(0, 0.05, 700, 320, 0.5, 0.9, { shape: 1.4 }).ring(0.002, m([[620, 0.03, 0.2], [1340, 0.035, 0.07]])).air(0.01, 0.16, 1700, 800, 0.5, 0.2, { rough: 0.4 }).scatter(0.02, 0.3, 40, 900, 2600, 0.008, 0.1).done(0.85, 1.2);
    case 'rake': return T(0.6).air(0, 0.56, 2100, 3000, 0.8, 0.7, { rise: 0.16, rough: 0.25, shape: 0.9 }).done(0.4);
    case 'snip': return T(0.2).air(0, 0.03, 4200, 5600, 1.4, 0.6, { rise: 0.012 }).ring(0.045, m([[3900, 0.06, 0.6], [5700, 0.05, 0.4], [2500, 0.02, 0.4]])).done(0.35);
    case 'page': return T(0.36).air(0, 0.2, 2200, 5200, 0.8, 0.8, { rise: 0.05, rough: 0.15, shape: 1.2 }).air(0.17, 0.09, 1500, 800, 0.8, 0.9).done(0.35);
    case 'pencil': return T(0.34).air(0, 0.09, 3500, 2700, 1.5, 0.8, { rise: 0.02, rough: 0.2 }).air(0.11, 0.07, 2900, 3700, 1.5, 0.7, { rise: 0.02, rough: 0.2 }).air(0.2, 0.12, 3600, 2500, 1.5, 0.8, { rise: 0.02, rough: 0.2 }).done(0.22);
    case 'beep': return T(0.2).glide(0, 0.05, 2100, 2100, 0.5).glide(0.08, 0.07, 2100, 2100, 0.5).done(0.12);
    case 'bump': return T(0.34).glide(0, 0.14, 130, 45, 1, { rise: 0.001 }).air(0, 0.03, 1100, 500, 0.7, 0.7).ring(0.01, m([[410, 0.08, 0.3], [1180, 0.05, 0.2]])).air(0.03, 0.16, 2600, 1800, 0.8, 0.2, { rough: 0.6 }).done(0.8, 1.4);
    // Clubs shifting in the bag when a cart goes over a bump.
    case 'rattle': { const t = T(0.4); for (let i = 0; i < 6; i++) t.ring(t.rand(0, 0.26), m([[t.rand(2600, 3400), 0.05, 0.4], [t.rand(4600, 6000), 0.04, 0.3], [1300, 0.02, 0.4]]), t.rand(0.2, 1)); return t.done(0.3); }
    // Rhinoceros hornbill: two deep honks through a hollow casque; its wings sound like a steam engine.
    case 'hornbill': { const t = T(1.5); let at = 0; for (const [f, s] of [[395, 0.2], [505, 0.32], [400, 0.2], [515, 0.38]]) { t.glide(at, s, f * j, f * j * 0.93, 0.8, { rise: 0.02, fall: 0.07, buzz: 0.95, wob: 0.03, rate: 48 }).air(at, s, 1100, 900, 2, 0.4, { rise: 0.02, shape: 0.6 }); at += s + 0.09; } return t.done(0.55, 1.4); }
    case 'wings': return T(0.42).air(0, 0.36, 320, 720, 0.9, 1, { rise: 0.13, shape: 1.1 }).air(0.03, 0.26, 1200, 1900, 1.2, 0.28, { rise: 0.12 }).done(0.45);
    case 'bulbul': { const t = T(1.3); let at = 0; for (let i = 0; i < 6 + (take % 3); i++) { const f = t.rand(1900, 3000), s = t.rand(0.06, 0.13); t.glide(at, s, f, f * t.rand(0.72, 1.4), t.rand(0.5, 1), { rise: 0.012, wob: 0.02, rate: 40 }); at += s + t.rand(0.015, 0.07); } return t.done(0.3); }
    case 'barbet': { const t = T(3.2); for (let i = 0; i < 13; i++) t.glide(i * 0.23, 0.085, 760 * j, 720 * j, i < 2 ? 0.5 : 1, { rise: 0.012, fall: 0.05 }); return t.done(0.26); }
    case 'robin': { const t = T(1.9); let at = 0; for (let i = 0; i < 5; i++) { const f = [2350, 2950, 2100, 3300, 2600][(i + take) % 5] * j, s = [0.24, 0.14, 0.3, 0.12, 0.26][i]; t.glide(at, s, f, f * (i % 2 ? 1.16 : 0.93), 0.9, { rise: 0.03, wob: 0.012, rate: 14 }); at += s + 0.08; } return t.done(0.28); }
    case 'dove': { const t = T(2.1); for (let i = 0; i < 5; i++) t.glide(0.05 + i * 0.36 - (i > 2 ? (i - 2) * 0.1 : 0), 0.19, 540 * j, 495 * j, 0.9, { rise: 0.04, wob: 0.02, rate: 30 }); return t.done(0.22); }
    // Bornean gibbon, far across the valley: slow rising whoops that run together into a bubble and slow again.
    case 'gibbon': { const t = T(7.5); let at = 0; for (let i = 0; at < 6.8; i++) { const u = at / 7, gap = 0.85 - 0.72 * Math.sin(Math.PI * Math.min(1, u * 1.1)) ** 2, f = 680 + 420 * Math.sin(Math.PI * u); t.glide(at, Math.min(0.42, gap * 0.8), f, f * 1.42, 0.5 + 0.5 * Math.sin(Math.PI * u), { rise: 0.05 }); at += gap; } return t.done(0.3); }
    case 'cicada': { const t = T(5), { d } = t; for (const [f, g] of [[4600, 1], [5350, 0.6], [6900, 0.25]]) for (let i = 0; i < d.length; i++) { const s = i / sr, u = s / 5; d[i] += Math.sin(2 * Math.PI * f * j * s) * g * (0.35 + 0.65 * Math.abs(Math.sin(Math.PI * (88 + 14 * u) * s)) ** 3) * Math.sin(Math.PI * u) ** 1.5; } return t.done(0.14); }
    case 'frog': { const t = T(0.7); for (let i = 0; i < 3; i++) t.glide(i * 0.2, 0.12, 520 * j, 640 * j, 0.8, { rise: 0.01, buzz: 0.7, wob: 0.25, rate: 85 }); return t.done(0.24); }
    // California sea lion: a run of hoarse barks. Gull: a few long falling cries, then short ones.
    case 'sealion': { const t = T(2.6); let at = 0.02; const n = 4 + (take % 3) * 2; for (let i = 0; i < n; i++) { const p = t.rand(235, 275) * (take % 2 ? 0.86 : 1), s = t.rand(0.15, 0.2); t.voice(at, s, [[0, p * 0.8], [0.35, p * 1.12], [1, p * 0.78]], MOUTH.uh, MOUTH.aw, 0.9, { tract: 0.78, breath: 0.75, soft: 0.95, rise: 0.02, fall: 0.08 }); at += s + t.rand(0.1, 0.17); } return t.done(0.5, 1.3); }
    case 'gull': { const t = T(2.4); let at = 0; for (let i = 0; i < 2 + (take % 2) + 3; i++) { const long = i < 2 + (take % 2), s = long ? t.rand(0.34, 0.5) : 0.13; t.glide(at, s, 1250 * j, (long ? 890 : 1010) * j, long ? 0.9 : 0.65, { rise: 0.03, fall: s * 0.4, buzz: 0.6, wob: 0.015, rate: 32 }); at += s + (long ? 0.1 : 0.07); } return t.done(0.34); }
    // White-crowned sparrow: a clear whistle, then a buzzing trill. Quail: three notes, the middle one highest. Scrub jay: harsh and rising.
    case 'sparrow': { const t = T(1.9); t.glide(0, 0.42, 3350 * j, 3380 * j, 0.7, { rise: 0.05 }).glide(0.47, 0.2, 3900 * j, 3860 * j, 0.7, { rise: 0.03 }); for (let i = 0; i < 9; i++) t.glide(0.74 + i * 0.075, 0.055, (4300 - i * 120) * j, (3300 - i * 90) * j, 0.65, { rise: 0.008 }); return t.done(0.24); }
    case 'quail': { const t = T(1.9); for (let k = 0; k < 2; k++) for (const [d, f, s, g] of [[0, 830, 0.13, 0.6], [0.19, 1260, 0.26, 1], [0.52, 760, 0.13, 0.7]]) t.glide(k * 0.95 + d, s, f * j, f * j * 0.9, g, { rise: 0.02, buzz: 0.55, wob: 0.02, rate: 45 }); return t.done(0.28); }
    case 'jay': { const t = T(1.1); for (let i = 0; i < 2 + (take % 2); i++) t.glide(i * 0.32, 0.24, 1750 * j, 2350 * j, 0.8, { rise: 0.03, buzz: 0.95, wob: 0.05, rate: 78 }).air(i * 0.32, 0.24, 2600, 3400, 1.6, 0.4, { rise: 0.03 }); return t.done(0.26); }
    case 'cricket': { const t = T(3.4); for (let i = 0; i < 9; i++) for (let k = 0; k < 3; k++) t.glide(i * 0.36 + k * 0.034, 0.024, 4550 * j, 4500 * j, 0.7, { rise: 0.006 }); return t.done(0.11); }
    // Cardinal: loud down-slurs, then quick ones. Mockingbird: everybody else's phrases, each said three times. Bluebird: a soft murmur.
    case 'cardinal': { const t = T(2.6); let at = 0; for (let i = 0; i < 3 + (take % 2); i++) { t.glide(at, 0.34, 3900 * j, 1950 * j, 0.8, { rise: 0.03, fall: 0.06 }); at += 0.43; } for (let i = 0; i < 6 - (take % 3); i++) { t.glide(at, 0.1, 1750 * j, 2650 * j, 0.7, { rise: 0.02 }); at += 0.15; } return t.done(0.27); }
    case 'mockingbird': { const t = T(4.2); let at = 0; for (let p = 0; p < 4; p++) { const f = t.rand(1500, 3300), to = f * t.rand(0.65, 1.55), s = t.rand(0.09, 0.2), n = 3 + Math.floor(t.rand(0, 2)), buzz = p % 3 === 1 ? 0.5 : 0; for (let i = 0; i < n && at < 3.9; i++) { t.glide(at, s, f, to, 0.75, { rise: 0.015, buzz, wob: 0.02, rate: 45 }); at += s + 0.06; } at += 0.16; } return t.done(0.24); }
    case 'bluebird': { const t = T(1.4); let at = 0; for (const [f, g, s] of [[2300, 1900, 0.22], [2600, 2050, 0.16], [2150, 1750, 0.28]]) { t.glide(at, s, f * j, g * j, 0.6, { rise: 0.04, buzz: 0.25, wob: 0.03, rate: 28 }); at += s + 0.12; } return t.done(0.2); }
    case 'woodpecker': { const t = T(1.4); for (let i = 0; i < 17; i++) t.ring(i * 0.055 + i * i * 0.0006, m([[860 * j, 0.03, 1], [1630 * j, 0.02, 0.5], [2900 * j, 0.008, 0.3]]), 1 - i * 0.045); return t.done(0.3, 1.2); }
    case 'katydid': { const t = T(1.5); for (let i = 0; i < 3; i++) t.air(i * 0.32, 0.2, 5200, 5600, 4, 0.8, { rise: 0.02, rough: 0.8 }); return t.done(0.12); }
    case 'bullfrog': { const t = T(1.5); for (let i = 0; i < 2; i++) t.glide(i * 0.68, 0.52, 118 * j, 104 * j, 1, { rise: 0.06, fall: 0.16, buzz: 1, wob: 0.03, rate: 24 }).air(i * 0.68, 0.5, 420, 330, 3, 0.35, { rise: 0.06 }); return t.done(0.34); }
    case 'goose': { const t = T(1.7); let at = 0; for (let i = 0; i < 3 + (take % 2); i++) { const s = t.rand(0.13, 0.2); t.glide(at, s, 390 * j, 610 * j, 0.9, { rise: 0.02, fall: 0.05, buzz: 0.95, wob: 0.03, rate: 40 }).air(at, s, 1300, 1700, 2, 0.35, { rise: 0.02 }); at += s + t.rand(0.1, 0.22); } return t.done(0.42, 1.2); }
    // A crow: hoarse and flat, three or four times. A train far down the valley: five notes of its horn at once, long, long, short, long.
    case 'crow': { const t = T(2.2); let at = 0; for (let i = 0; i < 3 + (take % 2); i++) { const s = t.rand(0.2, 0.28); t.glide(at, s, 620 * j, 500 * j, 0.8, { rise: 0.02, fall: 0.06, buzz: 1, wob: 0.05, rate: 62 }).air(at, s, 1500, 1200, 1.6, 0.6, { rise: 0.02 }); at += s + t.rand(0.14, 0.24); } return t.done(0.3, 1.2); }
    case 'train': { const t = T(8.4); for (const [at, s] of [[0, 2.1], [2.7, 2.1], [5.4, 0.55], [6.3, 1.9]]) for (const [f, g] of [[311, 0.9], [370, 0.8], [415, 0.7], [494, 0.6], [622, 0.45]]) t.glide(at, s, f * 0.985, f, g, { rise: 0.16, fall: 0.32, buzz: 0.35, wob: 0.004, rate: 5 }); return t.done(0.2, 1.3); }
    case 'squirrel': { const t = T(1.2); for (let i = 0; i < 7; i++) t.glide(i * 0.13, 0.06, 1500 * j, 1050 * j, 0.7, { rise: 0.006, buzz: 0.9, wob: 0.05, rate: 90 }).air(i * 0.13, 0.05, 3000, 2000, 1.4, 0.4); return t.done(0.2); }
    // Shama: rich, unhurried flute phrases. Wood thrush: three rising notes and a soft trill, two throats at once. Canyon wren: clear notes tumbling down the scale.
    case 'shama': { const t = T(2.6); let at = 0; const scale = [1480, 1660, 1975, 2215, 2490, 2960]; for (let i = 0; at < 2.0; i++) { const f = scale[Math.floor(t.rand(0, 6))] * j, s = t.rand(0.12, 0.34); t.glide(at, s, f * (i % 3 ? 1 : 0.94), f * t.rand(0.94, 1.09), t.rand(0.55, 0.95), { rise: 0.035, fall: s * 0.55, wob: 0.006, rate: 7 }); at += s + t.rand(0.03, 0.13); } return t.done(0.24); }
    case 'thrush': { const t = T(1.9), k = [1, 1.12, 0.94, 1.06][take % 4]; let at = 0; for (const [f, s] of [[1760, 0.13], [2350, 0.17], [2090, 0.24]]) { t.glide(at, s, f * k * 0.985, f * k, 0.85, { rise: 0.03, fall: s * 0.6 }); at += s + 0.045; } for (const [f, g] of [[3520, 0.5], [2640, 0.35]]) t.glide(at, 0.6, f * k, f * k * 0.99, g, { rise: 0.05, fall: 0.42, wob: 0.035, rate: 31 }); return t.done(0.22); }
    // A skylark never stops for breath: a long run of trills and quick little slides, each figure said a few times over.
    case 'lark': { const t = T(4.2); let at = 0; while (at < 3.7) { const f = t.rand(2700, 4600) * j, g = f * t.rand(0.78, 1.24), s = t.rand(0.035, 0.075), n = 3 + Math.floor(t.rand(0, 6)), loud = t.rand(0.5, 0.9); for (let i = 0; i < n && at < 3.8; i++) { t.glide(at, s, f, g, loud * Math.min(1, 0.4 + at), { rise: 0.01, fall: s * 0.5 }); at += s + 0.018; } } return t.done(0.2); }
    // A curlew: two or three slow rising whistles, then a bubbling one that climbs.
    case 'curlew': { const t = T(2.6); let at = 0; for (let i = 0; i < 2 + (take % 2); i++) { t.glide(at, 0.42, 1180 * j, 1990 * j, 0.75, { rise: 0.09, fall: 0.12 }); at += 0.52; } for (let i = 0; i < 7; i++) { const f = (1700 + i * 60) * j; t.glide(at, 0.085, f, f * 1.18, 0.6 * (1 - i * 0.09), { rise: 0.02, fall: 0.04 }); at += 0.1; } return t.done(0.24); }
    // An oystercatcher going up: thin, quick, piping.
    case 'piper': { const t = T(1.5); let at = 0; for (let i = 0; i < 5 + (take % 3); i++) { t.glide(at, 0.1, 2350 * j, 3150 * j, 0.85 - i * 0.07, { rise: 0.012, fall: 0.05 }); at += 0.155 + i * 0.008; } return t.done(0.26); }
    case 'wren': { const t = T(3); let at = 0; for (let i = 0; i < 11; i++) { const f = 4300 * 0.905 ** i * j, s = 0.11 + i * 0.011; t.glide(at, s, f * 1.06, f * 0.93, 0.85 - i * 0.03, { rise: 0.016, fall: s * 0.55 }); at += s + 0.05 + i * 0.007; } return t.done(0.22); }
    // A bell buoy, turned over by the swell: never quite in time.
    case 'buoy': { const t = T(4.4); let at = 0.05; for (let i = 0; i < 2 + (take % 2); i++) { t.ring(at, [[523, 3.2, 0.5], [627, 2.5, 0.34], [1046, 1.8, 0.24], [1570, 0.9, 0.12], [262, 3, 0.26], [2210, 0.4, 0.05]], i ? t.rand(0.4, 0.75) : 1, 0.004); at += t.rand(0.55, 1.1); } return t.done(0.24); }
    // The relay under the seat of an electric cart, and its bodywork giving a little.
    case 'relay': return T(0.1).air(0, 0.003, 3200, 2200, 0.8, 0.8).ring(0, m([[1180, 0.016, 0.7], [640, 0.02, 0.6], [2700, 0.008, 0.3]])).glide(0, 0.03, 190, 120, 0.4, { rise: 0.001 }).done(0.3);
    case 'creak': { const t = T(0.34); for (let i = 0; i < 9; i++) t.ring(i * t.rand(0.02, 0.032), m([[t.rand(300, 420), 0.03, 0.5], [t.rand(760, 930), 0.02, 0.35], [1500, 0.01, 0.15]]), t.rand(0.25, 0.8)); return t.glide(0, 0.08, 95, 60, 0.6, { rise: 0.004 }).done(0.3); }
    case 'egret': return T(0.4).glide(0, 0.28, 520, 390, 0.8, { rise: 0.02, buzz: 1, wob: 0.16, rate: 62 }).air(0, 0.28, 1500, 1100, 1.4, 0.5, { rise: 0.02, rough: 0.3 }).done(0.32, 1.5);
  }
}
