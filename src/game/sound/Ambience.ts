/**
 * What is heard of a place when nobody is playing. Few things, softly and far apart: the air of the course, water when it is near,
 * and now and then one bird that sings, waits, sings again, and is quiet for a long while.
 */
import type { SiteId } from '../../../shared/venue';
import type { SoundName } from './synth';

/** What there is to hear round the player. */
export interface Around { /** Metres to fresh water and to the sea. */ water: number; sea: number; /** Wind in m/s. */ wind: number; /** 0 in the open, 1 deep in the trees. */ trees: number; /** Which course: its birds and insects are its own. */ place?: SiteId }
interface At { x: number; z: number }
export type Say = (name: SoundName, o: { at: At; gain: number; carry: number; air: number; rate?: number; delay?: number }) => void;

/** One voice of a place: how often it is the one, how loud, how far off, how many times it sings and how long between. */
interface Voice { name: SoundName; often: number; gain: number; from: number; to: number; times: [number, number]; gap: [number, number]; carry?: number; /** Only this near to fresh water, or to the sea. */ water?: number; sea?: number }
interface Hours { voices: Voice[]; /** Seconds of nothing but the breeze between one and the next. */ rest: [number, number] }
const bird = (name: SoundName, often: number, times: [number, number] = [1, 3], gain = 0.42, gap: [number, number] = [4, 7]): Voice => ({ name, often, gain, from: 26, to: 80, times, gap });
const PLACES: { day: Hours; night: Hours }[] = [
  // Three small birds to a course by day, and never two at once. After dark the crickets, and a frog for whoever stands at the water.
  { day: { rest: [8, 18], voices: [bird('shama', 4), bird('bulbul', 4), bird('robin', 3)] }, night: { rest: [6, 13], voices: [{ ...bird('cricket', 4, [2, 3], 0.22), from: 14, to: 45 }, { ...bird('frog', 2, [1, 3], 0.26, [2, 4]), from: 10, to: 26, water: 40 }] } },
  { day: { rest: [9, 20], voices: [bird('sparrow', 5, [1, 3], 0.38), bird('wren', 3, [1, 2], 0.36), { ...bird('gull', 1, [1, 1], 0.2), from: 70, to: 130, sea: 160 }] }, night: { rest: [7, 15], voices: [{ ...bird('cricket', 4, [2, 3], 0.24), from: 14, to: 45 }] } },
  { day: { rest: [8, 18], voices: [bird('thrush', 4, [1, 3], 0.4), bird('cardinal', 4, [1, 2], 0.36), bird('bluebird', 3, [1, 3], 0.36)] }, night: { rest: [6, 13], voices: [{ ...bird('cricket', 4, [2, 3], 0.22), from: 14, to: 45 }, { ...bird('bullfrog', 2, [1, 2], 0.28, [3, 6]), from: 10, to: 26, water: 40 }] } },
  // Open links: a lark somewhere above, a curlew far off toward the estuary. At night mostly the wind and the sea.
  { day: { rest: [9, 20], voices: [bird('lark', 5, [1, 2], 0.3, [5, 9]), { ...bird('curlew', 3, [1, 2], 0.3), from: 60, to: 120 }, { ...bird('piper', 1, [1, 1], 0.24), sea: 220 }] }, night: { rest: [12, 24], voices: [{ ...bird('curlew', 2, [1, 1], 0.22), from: 80, to: 140 }, { ...bird('cricket', 2, [1, 2], 0.16), from: 14, to: 45 }] } },
  // Wetlands in the heat: a mockingbird, a wren, a heron's croak by the water. At night frogs, and a bullfrog now and then.
  { day: { rest: [9, 19], voices: [bird('mockingbird', 4, [1, 2], 0.34), bird('wren', 3, [1, 2], 0.32), { ...bird('cardinal', 2, [1, 2], 0.3) }, { ...bird('egret', 1, [1, 1], 0.2), from: 40, to: 90, water: 60 }] }, night: { rest: [6, 13], voices: [{ ...bird('frog', 4, [1, 3], 0.24, [2, 4]), from: 12, to: 34, water: 50 }, { ...bird('cricket', 4, [2, 3], 0.2), from: 14, to: 45 }, { ...bird('bullfrog', 2, [1, 2], 0.26, [3, 6]), from: 12, to: 30, water: 50 }] } },
  // Dry pine woods: a bobwhite calling from the wiregrass, a woodpecker at work, a jay. At night crickets, and a katydid.
  { day: { rest: [9, 19], voices: [{ ...bird('quail', 4, [1, 2], 0.3), from: 34, to: 90 }, { ...bird('woodpecker', 3, [1, 2], 0.24), from: 40, to: 90 }, bird('bluebird', 3, [1, 2], 0.32), bird('jay', 1, [1, 1], 0.22)] }, night: { rest: [7, 14], voices: [{ ...bird('cricket', 4, [2, 3], 0.22), from: 14, to: 45 }, { ...bird('katydid', 2, [1, 2], 0.16), from: 18, to: 50 }] } },
  // Open hills over the valley: a sparrow in the fescue, crows, and now and then a train a long way off. At night crickets, a katydid, and the train.
  { day: { rest: [9, 20], voices: [bird('sparrow', 4, [1, 2], 0.3), bird('robin', 3, [1, 2], 0.3), { ...bird('crow', 2, [1, 1], 0.2), from: 60, to: 120 }, { ...bird('train', 1, [1, 1], 0.2), from: 300, to: 420, carry: 200 }] }, night: { rest: [8, 16], voices: [{ ...bird('cricket', 5, [2, 3], 0.22), from: 14, to: 45 }, { ...bird('katydid', 2, [1, 2], 0.15), from: 18, to: 50 }, { ...bird('train', 1, [1, 1], 0.18), from: 300, to: 420, carry: 200 }] } },
];
/** The voices that can be heard here and now. */
export const heard = (a: Around, night: boolean): Voice[] => PLACES[a.place ?? 0][night ? 'night' : 'day'].voices.filter((v) => (v.water === undefined || a.water < v.water) && (v.sea === undefined || a.sea < v.sea));

/** Noise as nature makes it, deeper rather than hissing, in two channels that differ so that it lies all round. The end runs into the start. */
export function pink(c: BaseAudioContext, seconds: number): AudioBuffer {
  const n = Math.floor(c.sampleRate * seconds), over = Math.floor(c.sampleRate * 0.5), b = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = new Float32Array(n + over); let p = 0, q = 0, r = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; p = 0.99765 * p + w * 0.099; q = 0.963 * q + w * 0.2965; r = 0.57 * r + w * 1.0527; d[i] = (p + q + r + w * 0.1848) * 0.16; } for (let i = 0; i < over; i++) { const k = i / over; d[i] = d[i] * Math.sqrt(k) + d[n + i] * Math.sqrt(1 - k); } b.copyToChannel(d.subarray(0, n), ch); }
  return b;
}
/** Rain on grass and leaves: a soft hiss with thousands of small drops in it, and now and then a fat one off a branch. */
export function rainfall(c: BaseAudioContext, seconds: number): AudioBuffer {
  const sr = c.sampleRate, n = Math.floor(sr * seconds), b = c.createBuffer(2, n, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch); let low = 0, mid = 0; for (let i = 0; i < n + 4000; i++) { const w = Math.random() * 2 - 1; low += (w - low) * 0.34; mid += (low - mid) * 0.045; if (i >= 4000) d[i - 4000] = (low - mid) * 0.13; }
    for (let k = 0; k < seconds * 420; k++) { const at = Math.floor(Math.random() * n), long = Math.floor(sr * (0.002 + Math.random() * 0.005)), loud = 0.05 + 0.3 * Math.random() ** 5; let y = 0; const soft = 0.25 + Math.random() * 0.5; for (let i = 0; i < long; i++) { y += (Math.random() * 2 - 1 - y) * soft; d[(at + i) % n] += y * loud * (1 - i / long) ** 2; } }
    for (let k = 0; k < seconds * 7; k++) { const at = Math.floor(Math.random() * n), hz = 620 + Math.random() * 900, long = Math.floor(sr * 0.035), loud = 0.05 + 0.1 * Math.random() ** 2; for (let i = 0; i < long; i++) { const t = i / sr; d[(at + i) % n] += Math.sin(6.283 * hz * t * (1 + t * 5)) * loud * Math.exp(-t * 120) * Math.min(1, i / 60); } }
  }
  return b;
}
const between = ([a, b]: [number, number]) => a + Math.random() * (b - a);

/** How loud rain is beside the breeze. */ const RAIN = 1.9;
export class Ambience {
  private beds: Record<'air' | 'leaves' | 'stream' | 'sea' | 'wash', GainNode>; private rain: GainNode | null = null; private rest = 4; private now: { v: Voice; at: At; left: number; wait: number } | null = null;
  private wave = 0; private roller: GainNode; private foam: GainNode; private tone: BiquadFilterNode; private place = -1;
  constructor(private c: BaseAudioContext, private out: AudioNode, noise: AudioBuffer, private say: Say) {
    const bed = (type: BiquadFilterType, hz: number, q: number, sway: [number, number][]) => {
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), swell = c.createGain(); s.buffer = noise; s.loop = true; f.type = type; f.frequency.value = hz; f.Q.value = q; g.gain.value = 0; s.connect(f).connect(swell).connect(g).connect(out); s.start(0, Math.random() * noise.duration);
      // Two slow swells that never fall in step, so that no gust is like the last.
      for (const [rate, depth] of sway) { const o = c.createOscillator(), a = c.createGain(); o.frequency.value = rate; a.gain.value = depth; o.connect(a).connect(swell.gain); o.start(); } return { f, g, swell };
    };
    const air = bed('lowpass', 300, 0.3, [[0.071, 0.3], [0.113, 0.22]]), leaves = bed('bandpass', 2300, 0.45, [[0.071, 0.4], [0.19, 0.25]]), stream = bed('bandpass', 760, 0.5, [[0.7, 0.07], [1.13, 0.06]]), sea = bed('lowpass', 420, 0.2, []), wash = bed('bandpass', 1500, 0.3, []);
    this.beds = { air: air.g, leaves: leaves.g, stream: stream.g, sea: sea.g, wash: wash.g }; this.tone = leaves.f; this.roller = sea.swell; this.foam = wash.swell; this.roller.gain.value = 0.45; this.foam.gain.value = 0.1;
  }
  update(dt: number, a: Around, night: boolean, rain: boolean, quiet: boolean): void {
    const t = this.c.currentTime, set = (g: AudioParam, v: number, lag = 0.9) => g.setTargetAtTime(v, t, lag), place = a.place ?? 0, near = a.sea >= 900 ? 0 : 1 / (1 + (Math.max(0, a.sea) / 110) ** 2);
    // Palms rattle drily, cypress and scrub hiss low, long needles sigh.
    if (place !== this.place) { this.place = place; set(this.tone.frequency, [2500, 1300, 980, 1700, 2100, 1120, 1450][place]); this.tone.Q.value = [0.45, 0.5, 0.75, 0.4, 0.5, 0.7, 0.45][place]; }
    set(this.beds.air.gain, (0.035 + Math.min(0.12, a.wind * 0.011)) * (place === 1 ? 1.15 : 1)); set(this.beds.leaves.gain, (0.004 + Math.min(0.03, a.wind * 0.003)) * (0.35 + a.trees) * [1, 0.8, 1.7, 1.1, 1, 1.6, 0.9][place]);
    set(this.beds.stream.gain, 0.065 / (1 + (Math.max(0, a.water) / 7) ** 2)); set(this.beds.sea.gain, near * (place === 1 ? 0.2 : 0.13)); set(this.beds.wash.gain, near * (place === 1 ? 0.045 : 0.026));
    // Rain is made the first time it falls. The breeze, the water and a bird here and there go on beneath it.
    if (rain && !this.rain) { const g = this.rain = this.c.createGain(), s = this.c.createBufferSource(); g.gain.value = 0; s.buffer = rainfall(this.c, 7); s.loop = true; const f = this.c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 8500; s.connect(f).connect(g).connect(this.out); s.start(); }
    if (this.rain) set(this.rain.gain, rain ? RAIN : 0, 1.4);
    // Waves come one at a time: each gathers, breaks, and runs back down the beach.
    if (near > 0.02 && (this.wave -= dt) < 0) { const big = 0.6 + Math.random() * 0.5, up = 2.2 + Math.random() * 1.2, { gain: r } = this.roller, { gain: f } = this.foam; r.setTargetAtTime(big, t, up * 0.45); r.setTargetAtTime(0.38, t + up, 1.7); f.setTargetAtTime(big, t + up * 0.75, 0.3); f.setTargetAtTime(0.08, t + up + 0.5, 1.5); this.wave = (place === 1 ? 8 : 6.5) + Math.random() * 4.5; }
    if (quiet) return;
    if (this.now) {
      const n = this.now; if ((n.wait -= dt) > 0) return; this.say(n.v.name, { at: n.at, gain: n.v.gain * (rain ? 0.7 : 1), carry: n.v.carry ?? 26, air: 1 });
      if (--n.left > 0) n.wait = between(n.v.gap); else { this.now = null; this.rest = between(PLACES[place][night ? 'night' : 'day'].rest) * (rain ? 2 : 1); } return;
    }
    if ((this.rest -= dt) > 0) return; const all = heard(a, night); let k = Math.random() * all.reduce((s, v) => s + v.often, 0); const v = all.find((o) => (k -= o.often) < 0) ?? all[0]; if (!v) { this.rest = 10; return; }
    const way = Math.random() * 6.28, d = between([v.from, v.to]); this.now = { v, at: { x: this.ear.x + Math.cos(way) * d, z: this.ear.z + Math.sin(way) * d }, left: Math.round(between(v.times)), wait: 0 };
  }
  /** Where the listener is, to put the birds round them. */ ear: At = { x: 0, z: 0 };
}
