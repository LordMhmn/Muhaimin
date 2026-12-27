/** The cart's own radio: three short tunes written for this game and played by simple synthesis, so they need no download and no licence. */
type Voice = 'pluck' | 'bass' | 'keys' | 'pan' | 'kick' | 'snare' | 'hat' | 'shake' | 'rim';
/** Beat, voice, pitch (MIDI), length in beats, loudness. */
type Note = [number, Voice, number, number, number];
export const RADIO_RATE = 24000;

const chordsAt = (roots: number[][], beats: number, play: (notes: number[], at: number, i: number) => void) => roots.forEach((c, i) => play(c, i * beats, i));
function bossa(): { bpm: number; beats: number; notes: Note[] } {
  const n: Note[] = [], C = [[50, 57, 60, 65, 69], [43, 55, 59, 65, 69], [48, 55, 59, 64, 67], [45, 55, 61, 64, 70], [50, 57, 60, 65, 69], [43, 53, 59, 64, 69], [48, 55, 59, 64, 74], [48, 57, 60, 64, 67]];
  for (let r = 0; r < 2; r++) chordsAt(C, 4, (c, b) => { b += r * 32;
    for (const [at, p] of [[0, 0], [1.5, 7], [2, 7], [3.5, 0]]) n.push([b + at, 'bass', c[0] - 12 + p, 0.9, 0.5]); for (const at of [0, 1, 2.5, 3.5]) for (const k of c.slice(1)) n.push([b + at + (k % 3) * 0.012, 'pluck', k, 0.7, 0.17]);
    for (let i = 0; i < 8; i++) n.push([b + i / 2, 'shake', 0, 0.2, i % 2 ? 0.09 : 0.15]); for (const at of b % 8 ? [1, 2.5] : [0, 1.5, 3]) n.push([b + at, 'rim', 0, 0.1, 0.2]); });
  const tune: [number, number, number][] = [[0, 76, 1.5], [1.5, 74, 0.5], [2, 72, 1], [3.5, 69, 2], [6, 71, 1], [7, 72, 0.5], [7.5, 74, 2.5], [10.5, 71, 0.5], [11, 67, 2.5], [14, 69, 0.5], [14.5, 70, 0.5], [15, 73, 1], [16, 77, 1.5], [17.5, 76, 0.5], [18, 74, 1], [19.5, 72, 2], [22, 71, 1], [23, 69, 0.5], [23.5, 67, 3], [27, 64, 1], [28, 67, 3]];
  for (const [b, p, l] of tune) { n.push([b, 'keys', p, l, 0.3]); if (b < 24) n.push([b + 32 + (b % 1 ? 0 : 0.5), 'pan', p, l, 0.2]); else n.push([b + 32, 'keys', p + 12, l, 0.2]); }
  return { bpm: 126, beats: 64, notes: n };
}
function lofi(): ReturnType<typeof bossa> {
  const n: Note[] = [], C = [[41, 57, 60, 64, 67], [40, 55, 59, 62, 67], [38, 53, 57, 60, 64], [43, 53, 58, 60, 64]];
  for (let r = 0; r < 4; r++) chordsAt(C, 4, (c, b, i) => { b += r * 16;
    for (const k of c.slice(1)) { n.push([b + (k % 5) * 0.03, 'keys', k, 2.6, 0.2]); n.push([b + 2.5 + (k % 5) * 0.02, 'keys', k, 1.2, 0.13]); } n.push([b, 'bass', c[0], 1.6, 0.5], [b + 2.25, 'bass', c[0] + (i % 2 ? 7 : 12), 0.8, 0.38]);
    for (const at of [0, 2.25, 2.75]) n.push([b + at, 'kick', 0, 0.3, 0.6]); for (const at of [1, 3]) n.push([b + at + 0.02, 'snare', 0, 0.3, 0.3]); for (let h = 0; h < 8; h++) n.push([b + h / 2 + (h % 2) * 0.07, 'hat', 0, 0.1, h % 2 ? 0.07 : 0.11]); });
  for (const [b, p, l] of [[1, 72, 0.5], [1.5, 76, 1.5], [4.5, 74, 0.5], [5, 71, 2], [9, 69, 0.5], [9.5, 72, 0.5], [10, 76, 1.5], [13, 74, 0.7], [14, 70, 1.5]] as const) { n.push([b + 16, 'pluck', p, l, 0.3], [b + 32, 'pluck', p, l, 0.26], [b + 48.5, 'pluck', p + 12, l, 0.17]); }
  return { bpm: 82, beats: 64, notes: n };
}
function steel(): ReturnType<typeof bossa> {
  const n: Note[] = [], C = [[48, 64, 67, 72], [53, 65, 69, 72], [55, 65, 67, 71], [48, 64, 67, 72], [45, 64, 69, 72], [50, 65, 69, 74], [55, 62, 67, 71], [48, 64, 67, 72]];
  for (let r = 0; r < 2; r++) chordsAt(C, 4, (c, b) => { b += r * 32;
    for (const [at, p] of [[0, 0], [1.5, 4], [3, 7]]) n.push([b + at, 'bass', c[0] - 12 + p, 0.8, 0.5]); for (const at of [0.5, 1.5, 2.5, 3.5]) for (const k of c.slice(1)) n.push([b + at, 'pluck', k, 0.25, 0.13]);
    for (let i = 0; i < 16; i++) n.push([b + i / 4, 'shake', 0, 0.1, i % 4 === 2 ? 0.13 : 0.06]); n.push([b, 'kick', 0, 0.3, 0.45], [b + 2, 'kick', 0, 0.3, 0.45], [b + 1.5, 'rim', 0, 0.1, 0.2], [b + 3, 'rim', 0, 0.1, 0.2]); });
  const tune = [[0, 79, 0.7], [0.75, 76, 0.7], [1.5, 79, 1], [3, 81, 0.9], [4, 84, 1.4], [5.5, 81, 0.5], [6, 79, 1.7], [8, 77, 0.7], [8.75, 79, 0.7], [9.5, 81, 1], [11, 79, 0.9], [12, 76, 3], [16, 81, 0.7], [16.75, 79, 0.7], [17.5, 76, 1], [19, 72, 0.9], [20, 74, 0.7], [20.75, 77, 0.7], [21.5, 81, 2], [24, 79, 0.7], [24.75, 77, 0.7], [25.5, 74, 1], [27, 71, 0.9], [28, 72, 3]];
  for (const [b, p, l] of tune) n.push([b, 'pan', p, l, 0.34], [b + 32, 'pan', p, l, 0.3], [b + 32, 'pan', p - 8 + (p % 2), l, 0.16]);
  return { bpm: 108, beats: 64, notes: n };
}
const TUNES: Record<string, () => ReturnType<typeof bossa>> = { bossa, lofi, steel };

/** One full turn of a station's tune, ready to loop without a seam. */
export function compose(station: string, rate = RADIO_RATE): Float32Array {
  const { bpm, beats, notes } = (TUNES[station] ?? bossa)(), spb = 60 / bpm, len = Math.round(beats * spb * rate), out = new Float32Array(len); let seed = 7; const noise = () => ((seed = (seed * 16807) % 2147483647) / 1073741823.5) - 1;
  for (const [beat, voice, pitch, hold, vol] of notes) {
    const hz = 440 * 2 ** ((pitch - 69) / 12), w = (hz * 2 * Math.PI) / rate, from = Math.round(beat * spb * rate), body = hold * spb;
    const [tail, make] = ({
      pluck: [body + 0.25, (i: number, t: number) => (Math.sin(w * i) + 0.45 * Math.sin(2 * w * i) * Math.exp(-t * 7) + 0.22 * Math.sin(3 * w * i) * Math.exp(-t * 12)) * Math.exp(-t * 4.2)],
      bass: [body + 0.1, (i, t) => (Math.sin(w * i) + 0.35 * Math.sin(2 * w * i) * Math.exp(-t * 5)) * Math.exp(-t * 1.6)],
      keys: [body + 0.35, (i, t) => Math.sin(w * i + 1.1 * Math.exp(-t * 3) * Math.sin(w * i)) * Math.exp(-t * 1.5) * (1 + 0.08 * Math.sin(t * 28))],
      pan: [body + 0.3, (i, t) => (Math.sin(w * i) + 0.55 * Math.sin(2.003 * w * i) * Math.exp(-t * 5) + 0.3 * Math.sin(3.01 * w * i) * Math.exp(-t * 9) + 0.12 * Math.sin(5.02 * w * i) * Math.exp(-t * 16)) * Math.exp(-t * 3.1)],
      kick: [0.28, (_i, t) => Math.sin(2 * Math.PI * (46 * t + 5.5 * (1 - Math.exp(-t * 26)))) * Math.exp(-t * 13)],
      snare: [0.2, (_i, t) => (noise() * 0.7 + 0.5 * Math.sin(t * 1180)) * Math.exp(-t * 22)],
      hat: [0.06, (_i, t) => noise() * Math.exp(-t * 85)], shake: [0.09, (_i, t) => noise() * Math.min(1, t / 0.02) * Math.exp(-t * 48)],
      rim: [0.06, (_i, t) => (Math.sin(t * 10800) + 0.6 * Math.sin(t * 6900)) * Math.exp(-t * 95)],
    } as Record<Voice, [number, (i: number, t: number) => number]>)[voice];
    // The end of the last bar rings on into the first.
    for (let i = 0, m = Math.floor(tail * rate); i < m; i++) { const t = i / rate; out[(from + i) % len] += vol * make(i, t) * Math.min(1, t / 0.004) * Math.min(1, (tail - t) / 0.05); }
  }
  let peak = 0; for (const v of out) peak = Math.max(peak, Math.abs(v)); for (let i = 0; i < len; i++) out[i] = Math.tanh((out[i] / peak) * 1.4) * 0.8; return out;
}
