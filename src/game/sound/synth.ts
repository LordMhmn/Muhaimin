/**
 * Every sound in the game, worked out sample by sample, so there is nothing to download. Struck things are built the way
 * they are in life: a very short hit, the handful of notes the object itself rings at, each dying at its own pace, and the
 * ground underneath.
 */
import { rng } from '../../../shared/math';

export type SoundName = 'driver' | 'wood' | 'iron' | 'wedge' | 'putter' | 'dull' | 'turf' | 'whoosh' | 'thud' | 'firm' | 'sand' | 'blast' | 'hardcourt' | 'trunk' | 'leaves' | 'bush' | 'splash' | 'cup' | 'stepGrass' | 'stepHard' | 'stepSand' | 'stepWater'
  | 'clap' | 'cheer' | 'aww' | 'grunt' | 'slam' | 'rake' | 'snip' | 'page' | 'pencil' | 'beep' | 'bump' | 'rattle'
  | 'hornbill' | 'wings' | 'bulbul' | 'barbet' | 'robin' | 'dove' | 'gibbon' | 'cicada' | 'frog' | 'egret';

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
  /** A human voice: a buzzing throat shaped by a mouth that moves from one vowel to another. */
  voice(at: number, sec: number, pitch: [number, number, number], from: number[], to: number[], gain: number, breath = 0.12): this {
    const { d, sr } = this, s = Math.floor(at * sr), n = Math.floor(sec * sr), y = [[0, 0], [0, 0], [0, 0]]; let ph = 0, drift = 0, was = 0, open2 = 0;
    for (let i = 0; i < n && s + i < d.length; i++) {
      const u = i / n, t = i / sr; drift += (this.r() - 0.5) * 0.002 - drift * 0.004; const hz = (u < 0.4 ? pitch[0] + (pitch[1] - pitch[0]) * (u / 0.4) : pitch[1] + (pitch[2] - pitch[1]) * ((u - 0.4) / 0.6)) * (1 + drift + 0.012 * Math.sin(35 * t));
      ph = (ph + hz / sr) % 1; const open = ph < 0.6 ? Math.sin((Math.PI * ph) / 0.6) ** 2 * (ph / 0.6) : 0, src = open - 0.25 + (this.r() - 0.5) * breath; let out = 0;
      for (let k = 0; k < 3; k++) { const f = from[k] + (to[k] - from[k]) * Math.min(1, u * 1.6), R = Math.exp((-Math.PI * (80 + 45 * k)) / sr), a = 2 * R * Math.cos((2 * Math.PI * f) / sr), v = (1 - R) * src * 2 + a * y[k][0] - R * R * y[k][1]; y[k][1] = y[k][0]; y[k][0] = v; out += v * [1, 0.75, 0.4][k]; }
      open2 = out - was + 0.94 * open2; was = out; // lips send the high part out and keep the drone in
      d[s + i] += open2 * gain * Math.min(1, t / 0.04) * Math.min(1, (sec - t) / (sec * 0.4));
    }
    return this;
  }
  /** Evens it out to a known loudness, takes the hard edge off and closes the end silently. */
  done(peak: number, soft = 1): Float32Array {
    const { d } = this; let m = 1e-6; for (const v of d) m = Math.max(m, Math.abs(v)); const n = Math.min(d.length, Math.floor(this.sr * 0.01));
    for (let i = 0; i < d.length; i++) d[i] = (Math.tanh((d[i] / m) * soft) / Math.tanh(soft)) * peak * Math.min(1, (d.length - i) / n); return d;
  }
}

/** One take of a sound. Different `take` numbers come out slightly different, as no two shots sound the same. */
export function make(name: SoundName, sr: number, take = 0): Float32Array {
  const seed = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 100000 + take * 101, T = (sec: number) => new Tape(sr, sec, seed), j = 1 + ((((seed * 37) % 100) / 100) - 0.5) * 0.05;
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
    case 'whoosh': return T(0.34).air(0, 0.32, 380, 1500, 1.6, 0.7, { rise: 0.17, shape: 0.9 }).air(0.05, 0.24, 900, 3100, 1.8, 0.35, { rise: 0.13, shape: 1.1 }).done(0.5);
    // The ball coming down: soft turf, a firm green, sand, the path, wood, water.
    case 'thud': return T(0.2).glide(0, 0.1, 165, 70, 1, { rise: 0.002, fall: 0.09 }).air(0, 0.05, 900, 300, 0.7, 0.6).air(0.004, 0.08, 3200, 1800, 0.8, 0.14, { rough: 0.5 }).done(0.75, 1.3);
    case 'firm': return T(0.14).glide(0, 0.07, 230, 105, 1, { rise: 0.001, fall: 0.06 }).ring(0, m([[520, 0.02, 0.4]])).air(0, 0.02, 1600, 700, 0.8, 0.4).done(0.6, 1.2);
    case 'sand': return T(0.34).glide(0, 0.07, 140, 60, 0.6).air(0, 0.3, 2400, 900, 0.5, 1, { rise: 0.004, rough: 0.35, shape: 2.2 }).air(0.05, 0.26, 5200, 3600, 0.7, 0.25, { rough: 0.6 }).done(0.75);
    // A bunker shot: the club never touches the ball, so there is no crack, only a dull thump and sand thrown forward.
    case 'blast': return T(0.42).air(0, 0.02, 1700, 700, 0.5, 1, { shape: 0.8 }).ring(0, m([[339, 0.04, 0.55], [717, 0.025, 0.3], [1094, 0.02, 0.24], [1507, 0.016, 0.14]])).glide(0, 0.05, 210, 130, 0.14, { fall: 0.045 }).air(0, 0.012, 6800, 5200, 0.6, 0.3).air(0.006, 0.38, 1500, 700, 0.4, 0.5, { rise: 0.012, rough: 0.35, shape: 1.8 }).done(0.85, 1.15);
    case 'hardcourt': return T(0.14).air(0, 0.003, 5200, 4000, 1, 1).ring(0, m([[2350, 0.03, 0.9], [3890, 0.02, 0.4], [1240, 0.03, 0.55]])).done(0.85, 1.4);
    case 'trunk': return T(0.26).air(0, 0.006, 2400, 1500, 0.9, 1.1).ring(0, m([[392, 0.09, 0.9], [905, 0.055, 0.7], [1630, 0.035, 0.45], [2480, 0.02, 0.2], [190, 0.09, 0.4]])).done(0.95, 1.6);
    case 'leaves': return T(0.6).air(0, 0.56, 4200, 2600, 0.6, 1, { rise: 0.008, rough: 0.55, shape: 1.5 }).air(0.02, 0.4, 1500, 900, 0.7, 0.45, { rough: 0.6 }).ring(0.03, [[1900, 0.012, 0.3]]).ring(0.11, [[2300, 0.01, 0.22]]).done(0.6);
    case 'bush': return T(0.5).air(0, 0.12, 1300, 600, 0.6, 0.9, { rough: 0.2 }).air(0, 0.46, 3400, 1900, 0.55, 1, { rise: 0.004, rough: 0.5, shape: 1.7 }).ring(0.015, [[1500, 0.014, 0.4], [820, 0.02, 0.35]]).ring(0.06, [[2100, 0.01, 0.3]]).done(0.75, 1.2);
    case 'splash': { const t = T(1.1).glide(0, 0.09, 210, 90, 0.8).air(0.004, 0.45, 1500, 700, 0.5, 0.9, { rise: 0.012, shape: 2 }).air(0.05, 0.8, 4200, 2600, 0.6, 0.35, { rise: 0.05, rough: 0.35 }).glide(0.09, 0.13, 330, 980, 0.6, { fall: 0.05 }); for (let i = 0; i < 9; i++) { const f = t.rand(700, 1900); t.glide(t.rand(0.25, 0.95), t.rand(0.02, 0.05), f, f * 1.5, t.rand(0.04, 0.12)); } return t.done(0.85, 1.2); }
    // The ball drops on to the plastic liner, then rattles: gaps of 45, 70 and 90 milliseconds, each knock hollower than a tap on wood.
    case 'cup': { const t = T(0.6); for (const [d, v] of [[0, 0.85], [0.045, 1], [0.115, 0.45], [0.203, 0.24], [0.27, 0.12]]) t.air(d, 0.003, 8000, 6500, 0.4, 1.5 * v).ring(d, m([[424, 0.05, 0.62], [626, 0.026, 0.34], [t.rand(800, 825), 0.024, 0.4], [990, 0.022, 0.4], [1450, 0.02, 0.36], [2350, 0.012, 0.2], [3530, 0.014, 0.85], [6100, 0.005, 0.5], [8900, 0.005, 0.5]]), v); return t.done(0.7, 1.1); }
    case 'stepGrass': return T(0.2).glide(0, 0.05, 110, 60, 0.35).air(0, 0.17, 1500, 2700, 0.5, 0.6, { rise: 0.03, rough: 0.4, shape: 1.2 }).done(0.32);
    case 'stepHard': return T(0.13).glide(0, 0.04, 170, 90, 0.7).air(0, 0.02, 2200, 1200, 0.8, 0.7).air(0.035, 0.07, 3200, 2400, 0.7, 0.22, { rise: 0.01, rough: 0.5 }).done(0.36);
    case 'stepSand': return T(0.24).air(0, 0.22, 1900, 1100, 0.5, 0.8, { rise: 0.03, rough: 0.35, shape: 1.3 }).done(0.36);
    case 'stepWater': return T(0.4).air(0, 0.34, 900, 1900, 0.6, 0.8, { rise: 0.03, shape: 1.6 }).glide(0.09, 0.07, 420, 900, 0.3).done(0.4);
    case 'clap': return T(0.1).air(0, 0.004, 2600, 1900, 0.9, 1.1).air(0, 0.045, 1250 * (1 + (j - 1) * 8), 950, 1.6, 1.3, { shape: 3 }).ring(0, m([[1080, 0.016, 0.5], [1750, 0.012, 0.3]])).done(0.6, 1.3);
    case 'cheer': return T(0.95).voice(0, 0.85, take % 2 ? [250, 370, 300] : [150, 245, 190], take % 3 === 0 ? [320, 2200, 2900] : [340, 900, 2300], [780, 1500, 2600], 1).done(0.6, 1.4);
    case 'aww': return T(0.95).voice(0, 0.9, take % 2 ? [260, 240, 165] : [165, 150, 98], [720, 1150, 2500], [520, 850, 2350], 1, 0.2).done(0.45, 1.2);
    case 'grunt': return T(0.36).voice(0, 0.32, take % 2 ? [230, 260, 190] : [120, 150, 92], [620, 1100, 2400], [480, 950, 2300], 1, 0.5).done(0.45, 1.8);
    case 'slam': return T(0.4).glide(0, 0.14, 150, 48, 1.1, { rise: 0.001, fall: 0.12 }).air(0, 0.012, 1800, 900, 0.8, 0.9).ring(0, m([[1340, 0.08, 0.18], [2890, 0.07, 0.1]])).air(0.01, 0.24, 1500, 500, 0.6, 0.6, { rough: 0.5 }).done(0.9, 1.7);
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
    case 'egret': return T(0.4).glide(0, 0.28, 520, 390, 0.8, { rise: 0.02, buzz: 1, wob: 0.16, rate: 62 }).air(0, 0.28, 1500, 1100, 1.4, 0.5, { rise: 0.02, rough: 0.3 }).done(0.32, 1.5);
  }
}
