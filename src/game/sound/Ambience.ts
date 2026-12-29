/**
 * What is heard of a place when nobody is playing. Few things, softly and far apart: the air of the course, water when it is near,
 * and now and then one bird that sings, waits, sings again, and is quiet for a long while.
 */
import type { SoundName } from './synth';

/** What there is to hear round the player. */
export interface Around { /** Metres to fresh water and to the sea. */ water: number; sea: number; /** Wind in m/s. */ wind: number; /** 0 in the open, 1 deep in the trees. */ trees: number; /** Which course: its birds and insects are its own. */ place?: 0 | 1 | 2 }
interface At { x: number; z: number }
export type Say = (name: SoundName, o: { at: At; gain: number; carry: number; air: number; rate?: number; delay?: number }) => void;

/** One voice of a place: how often it is the one, how loud, how far off, how many times it sings and how long between. */
interface Voice { name: SoundName; often: number; gain: number; from: number; to: number; times: [number, number]; gap: [number, number]; carry?: number; /** Only this near to fresh water, or to the sea. */ water?: number; sea?: number }
interface Hours { voices: Voice[]; /** Seconds of nothing but the breeze between one and the next. */ rest: [number, number] }
const bird = (name: SoundName, often: number, times: [number, number] = [1, 3], gain = 0.42, gap: [number, number] = [4, 7]): Voice => ({ name, often, gain, from: 26, to: 80, times, gap });
const PLACES: { day: Hours; night: Hours }[] = [
  // The rainforest: a flute-voiced shama, bulbuls and doves. The gibbons only once in a long while, from the far side of the valley.
  { day: { rest: [6, 15], voices: [bird('shama', 5, [1, 3]), bird('bulbul', 4), bird('dove', 4, [2, 3], 0.4), bird('robin', 3), bird('barbet', 1.5, [1, 1], 0.36), { ...bird('cicada', 1, [1, 1], 0.2), from: 40, to: 80 }, { ...bird('gibbon', 0.45, [1, 1], 0.8), from: 190, to: 260, carry: 90 }, { ...bird('frog', 1.5, [1, 2], 0.3), from: 8, to: 25, water: 35 }] },
    night: { rest: [4, 10], voices: [{ ...bird('cicada', 3, [1, 2], 0.2), from: 35, to: 75 }, { ...bird('cricket', 3, [2, 3], 0.22), from: 14, to: 45 }, { ...bird('frog', 4, [2, 4], 0.36, [1.4, 3]), from: 10, to: 28, water: 80 }] } },
  // The cold coast: mostly the ocean, with a sparrow in the scrub, quail, and out in the fog a bell on its buoy.
  { day: { rest: [9, 20], voices: [bird('sparrow', 5, [2, 3], 0.38), bird('wren', 3, [1, 2], 0.36), bird('quail', 2.5, [1, 2], 0.34), bird('jay', 0.7, [1, 1], 0.26), { ...bird('gull', 2.2, [1, 2], 0.26), from: 60, to: 130, sea: 220 }, { ...bird('buoy', 1.8, [2, 4], 0.34, [5, 9]), from: 150, to: 260, carry: 80, sea: 360 }] },
    night: { rest: [7, 15], voices: [{ ...bird('cricket', 5, [2, 4], 0.28), from: 12, to: 45 }, { ...bird('buoy', 3, [2, 4], 0.34, [5, 9]), from: 150, to: 260, carry: 80, sea: 360 }] } },
  // Pine country in spring: a wood thrush deep among the trunks, a cardinal, a mockingbird going through its repertoire.
  { day: { rest: [6, 15], voices: [bird('thrush', 5, [2, 3], 0.4), bird('cardinal', 4, [1, 2], 0.36), bird('bluebird', 3.5, [2, 3], 0.36), bird('mockingbird', 2.2, [1, 1], 0.34), bird('woodpecker', 1, [1, 2], 0.3), { ...bird('bullfrog', 1.2, [1, 2], 0.32), from: 10, to: 26, water: 28 }] },
    night: { rest: [3.5, 9], voices: [{ ...bird('katydid', 4, [2, 4], 0.2, [1.5, 3]), from: 14, to: 48 }, { ...bird('cricket', 3, [2, 3], 0.22), from: 14, to: 45 }, { ...bird('bullfrog', 3, [1, 3], 0.38, [3, 6]), from: 10, to: 28, water: 90 }] } },
];
/** The voices that can be heard here and now. */
export const heard = (a: Around, night: boolean): Voice[] => PLACES[a.place ?? 0][night ? 'night' : 'day'].voices.filter((v) => (v.water === undefined || a.water < v.water) && (v.sea === undefined || a.sea < v.sea));

/** Noise as nature makes it, deeper rather than hissing, in two channels that differ so that it lies all round. The end runs into the start. */
export function pink(c: BaseAudioContext, seconds: number): AudioBuffer {
  const n = Math.floor(c.sampleRate * seconds), over = Math.floor(c.sampleRate * 0.5), b = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = new Float32Array(n + over); let p = 0, q = 0, r = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; p = 0.99765 * p + w * 0.099; q = 0.963 * q + w * 0.2965; r = 0.57 * r + w * 1.0527; d[i] = (p + q + r + w * 0.1848) * 0.16; } for (let i = 0; i < over; i++) { const k = i / over; d[i] = d[i] * Math.sqrt(k) + d[n + i] * Math.sqrt(1 - k); } b.copyToChannel(d.subarray(0, n), ch); }
  return b;
}
const between = ([a, b]: [number, number]) => a + Math.random() * (b - a);

export class Ambience {
  private beds: Record<'air' | 'leaves' | 'stream' | 'sea' | 'wash' | 'rain', GainNode>; private rest = 4; private now: { v: Voice; at: At; left: number; wait: number } | null = null;
  private wave = 0; private roller: GainNode; private foam: GainNode; private tone: BiquadFilterNode; private place = -1;
  constructor(private c: BaseAudioContext, out: AudioNode, noise: AudioBuffer, private say: Say) {
    const bed = (type: BiquadFilterType, hz: number, q: number, sway: [number, number][]) => {
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), swell = c.createGain(); s.buffer = noise; s.loop = true; f.type = type; f.frequency.value = hz; f.Q.value = q; g.gain.value = 0; s.connect(f).connect(swell).connect(g).connect(out); s.start(0, Math.random() * noise.duration);
      // Two slow swells that never fall in step, so that no gust is like the last.
      for (const [rate, depth] of sway) { const o = c.createOscillator(), a = c.createGain(); o.frequency.value = rate; a.gain.value = depth; o.connect(a).connect(swell.gain); o.start(); } return { f, g, swell };
    };
    const air = bed('lowpass', 300, 0.3, [[0.071, 0.3], [0.113, 0.22]]), leaves = bed('bandpass', 2300, 0.45, [[0.071, 0.4], [0.19, 0.25]]), stream = bed('bandpass', 760, 0.5, [[0.7, 0.07], [1.13, 0.06]]), sea = bed('lowpass', 420, 0.2, []), wash = bed('bandpass', 1500, 0.3, []), rain = bed('bandpass', 2600, 0.3, [[0.07, 0.12]]);
    this.beds = { air: air.g, leaves: leaves.g, stream: stream.g, sea: sea.g, wash: wash.g, rain: rain.g }; this.tone = leaves.f; this.roller = sea.swell; this.foam = wash.swell; this.roller.gain.value = 0.45; this.foam.gain.value = 0.1;
  }
  update(dt: number, a: Around, night: boolean, rain: boolean, quiet: boolean): void {
    const t = this.c.currentTime, set = (g: AudioParam, v: number, lag = 0.9) => g.setTargetAtTime(v, t, lag), place = a.place ?? 0, near = a.sea >= 900 ? 0 : 1 / (1 + (Math.max(0, a.sea) / 110) ** 2);
    // Palms rattle drily, cypress and scrub hiss low, long needles sigh.
    if (place !== this.place) { this.place = place; set(this.tone.frequency, [2500, 1300, 980][place]); this.tone.Q.value = [0.45, 0.5, 0.75][place]; }
    set(this.beds.air.gain, (0.035 + Math.min(0.12, a.wind * 0.011)) * (place === 1 ? 1.15 : 1)); set(this.beds.leaves.gain, (0.004 + Math.min(0.03, a.wind * 0.003)) * (0.35 + a.trees) * [1, 0.8, 1.7][place]);
    set(this.beds.stream.gain, 0.065 / (1 + (Math.max(0, a.water) / 7) ** 2)); set(this.beds.sea.gain, near * (place === 1 ? 0.2 : 0.13)); set(this.beds.wash.gain, near * (place === 1 ? 0.045 : 0.026)); set(this.beds.rain.gain, rain ? 0.05 : 0);
    // Waves come one at a time: each gathers, breaks, and runs back down the beach.
    if (near > 0.02 && (this.wave -= dt) < 0) { const big = 0.6 + Math.random() * 0.5, up = 2.2 + Math.random() * 1.2, { gain: r } = this.roller, { gain: f } = this.foam; r.setTargetAtTime(big, t, up * 0.45); r.setTargetAtTime(0.38, t + up, 1.7); f.setTargetAtTime(big, t + up * 0.75, 0.3); f.setTargetAtTime(0.08, t + up + 0.5, 1.5); this.wave = (place === 1 ? 8 : 6.5) + Math.random() * 4.5; }
    if (quiet || rain) return;
    if (this.now) {
      const n = this.now; if ((n.wait -= dt) > 0) return; this.say(n.v.name, { at: n.at, gain: n.v.gain, carry: n.v.carry ?? 26, air: 1 });
      if (--n.left > 0) n.wait = between(n.v.gap); else { this.now = null; this.rest = between(PLACES[place][night ? 'night' : 'day'].rest); } return;
    }
    if ((this.rest -= dt) > 0) return; const all = heard(a, night); let k = Math.random() * all.reduce((s, v) => s + v.often, 0); const v = all.find((o) => (k -= o.often) < 0) ?? all[0]; if (!v) { this.rest = 10; return; }
    const way = Math.random() * 6.28, d = between([v.from, v.to]); this.now = { v, at: { x: this.ear.x + Math.cos(way) * d, z: this.ear.z + Math.sin(way) * d }, left: Math.round(between(v.times)), wait: 0 };
  }
  /** Where the listener is, to put the birds round them. */ ear: At = { x: 0, z: 0 };
}
