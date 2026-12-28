import type { ClubKind } from '../../../shared/clubs';
import type { BallEvent } from '../../../shared/physics';
import { RADIO_RATE, compose } from './radio';
import Maker from './maker?worker&inline';
import { make, type SoundName } from './synth';
import crowd from '../../assets/cheer.mp3';

export interface At { x: number; z: number }
interface Play { gain?: number; at?: At | null; rate?: number; delay?: number; /** How much of the open air comes back. */ air?: number; /** Distance at which it has halved. */ carry?: number; /** Distance beyond which it cannot be heard at all: people nearby, not across the course. */ reach?: number }
const TAKES: Partial<Record<SoundName, number>> = { blast: 3, cup: 3, wood: 3, iron: 4, driver: 3, wedge: 3, clap: 7, stepGrass: 6, stepHard: 5, stepSand: 4, stepWater: 3, thud: 4, leaves: 3, bush: 4, bulbul: 5, robin: 5, cheer: 4, aww: 3, splash: 4, sand: 4, trunk: 3, grunt: 4, slam: 3, wings: 3, rake: 3, snip: 3, putter: 3, frog: 3, sealion: 4, gull: 4, sparrow: 3, jay: 2, cardinal: 4, mockingbird: 4, goose: 3, rattle: 3, turf: 3 };
/** Which sounds are ready the moment play starts; the rest are made the first time they are heard, or in spare moments. */
const FIRST: SoundName[] = ['iron', 'driver', 'wood', 'wedge', 'putter', 'whoosh', 'thud', 'firm', 'turf', 'stepGrass', 'clap'];
const LATER: SoundName[] = ['dull', 'sand', 'blast', 'bush', 'leaves', 'trunk', 'splash', 'cup', 'stepHard', 'stepSand', 'hornbill', 'wings', 'bulbul', 'barbet', 'robin', 'dove', 'cicada', 'frog', 'gibbon', 'cheer', 'aww', 'slam', 'grunt'];
/** The recording of the crowd: seconds to a take, and how loud it is played. */ const TAKE = 2.8, CHEER = 0.16;
/** What there is to hear round the player. */
export interface Around { /** Metres to fresh water and to the sea. */ water: number; sea: number; /** Wind in m/s. */ wind: number; /** 0 in the open, 1 deep in the trees. */ trees: number; /** Which course: its birds and insects are its own. */ place?: 0 | 1 | 2 }

/** Slider to volume: quiet in the middle, with room to turn it up. */
export const loudness = (v: number) => 0.5 * Math.min(1, Math.max(0, v)) ** 3;
/** 1 beside you, fading to nothing at `reach`. */
export const nearness = (dist: number, reach?: number) => (reach ? Math.max(0, 1 - dist / reach) ** 2 : 1);
/** Sounds of the place rather than of the game, the people working in it included. */
const NATURE = new Set<SoundName>(['hornbill', 'wings', 'bulbul', 'barbet', 'robin', 'dove', 'gibbon', 'cicada', 'frog', 'egret', 'sealion', 'gull', 'sparrow', 'quail', 'jay', 'cricket', 'cardinal', 'mockingbird', 'bluebird', 'woodpecker', 'katydid', 'bullfrog', 'goose', 'squirrel', 'rake', 'snip']);
/** Club on ball, the moment the game is about. */
const HITS = new Set<SoundName>(['driver', 'wood', 'iron', 'wedge', 'putter', 'dull', 'turf', 'blast']);
/** How loud everything else is beside a clean hit. */
export const level = (name: SoundName): number => (HITS.has(name) || name === 'clap' ? 1 : name.startsWith('step') ? 0.4 : NATURE.has(name) ? 0.8 : 0.55);
/** Plays the sounds, each from where it happens: quieter, duller and later with distance, and from the right side. */
export class GameAudio {
  private ctx: AudioContext | null = null; private out!: GainNode; private hall!: GainNode; /** Hits go past the evening-out that everything else gets, which would press them down. */ private front!: GainNode;
  private made = new Map<string, AudioBuffer>(); private queue: [SoundName, number][] = [];
  private ear = { x: 0, z: 0, yaw: 0 }; private around: Around = { water: 1e3, sea: 1e3, wind: 2, trees: 0.5 };
  /** Birds, insects, breeze, water and surf go through here, so they can be turned down together. */ private nature!: GainNode; private ambience = loudness(0.5);
  private beds: { breeze: GainNode; canopy: GainNode; stream: GainNode; surf: GainNode; rain: GainNode } | null = null;
  private wait = { bird: 1.5, insect: 6, frog: 5, far: 40 };
  muted = false;

  /** Browsers only allow audio after a user gesture. */
  unlock(): void {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    try { this.ctx = new AudioContext(); } catch { return; }
    const c = this.ctx, squash = c.createDynamicsCompressor(); squash.threshold.value = -9; squash.ratio.value = 5; squash.attack.value = 0.002; squash.release.value = 0.12;
    this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : 0.85; this.out.connect(squash).connect(c.destination);
    const guard = c.createDynamicsCompressor(); guard.threshold.value = -2; guard.knee.value = 2; guard.ratio.value = 12; guard.attack.value = 0.001; guard.release.value = 0.08; this.front = c.createGain(); this.front.gain.value = this.muted ? 0 : 1; this.front.connect(guard).connect(c.destination);
    // The air of a wide open place with trees round it: a few faint returns, then a short dark tail.
    const n = Math.floor(c.sampleRate * 1.5), ir = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < n; i++) { const t = i / c.sampleRate; lp += ((Math.random() * 2 - 1) * Math.exp(-t * 4.2) * Math.min(1, t / 0.05) - lp) * Math.max(0.08, 0.5 - t * 0.4); d[i] = lp * 0.5; } for (const [s, g] of [[0.063 + ch * 0.009, 0.5], [0.118 - ch * 0.013, 0.34], [0.21 + ch * 0.02, 0.24]]) d[Math.floor(s * c.sampleRate)] += g; }
    const conv = c.createConvolver(); conv.normalize = false; conv.buffer = ir; this.hall = c.createGain(); this.hall.gain.value = 0.2; const dark = c.createBiquadFilter(); dark.type = 'lowpass'; dark.frequency.value = 3800; this.hall.connect(conv).connect(dark).connect(this.out);
    this.nature = c.createGain(); this.nature.gain.value = this.ambience; this.nature.connect(this.out);
    // Beds that never stop: breeze, leaves in it, running water, surf.
    const len = c.sampleRate * 4, noise = c.createBuffer(1, len, c.sampleRate), d = noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const bed = (type: BiquadFilterType, hz: number, q: number, rate: number, depth: number) => {
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), swell = c.createGain(), lfo = c.createOscillator(), amount = c.createGain(); s.buffer = noise; s.loop = true; s.loopStart = Math.random(); f.type = type; f.frequency.value = hz; f.Q.value = q; g.gain.value = 0; swell.gain.value = 1; lfo.frequency.value = rate; amount.gain.value = depth;
      lfo.connect(amount).connect(swell.gain); lfo.start(); s.connect(f).connect(swell).connect(g).connect(this.nature); s.start(0, Math.random() * 3); return g;
    };
    this.beds = { breeze: bed('lowpass', 330, 0.5, 0.11, 0.45), canopy: bed('bandpass', 3600, 0.5, 0.17, 0.6), stream: bed('bandpass', 1050, 0.6, 0.9, 0.12), surf: bed('lowpass', 520, 0.4, 0.1, 0.75), rain: bed('bandpass', 2600, 0.35, 0.07, 0.12) };
    for (const s of FIRST) this.buffer(s, 0); for (const s of [...FIRST, ...LATER]) for (let i = 0; i < (TAKES[s] ?? 1); i++) this.queue.push([s, i]);
    this.hire(); void this.fetchCrowd();
  }
  /** Where the slider for the surroundings stands, 0 to 1. 0.5 is normal. */
  setAmbience(v: number): void { this.ambience = loudness(v); if (this.ctx) this.nature.gain.setTargetAtTime(this.ambience, this.ctx.currentTime, 0.05); }
  setMuted(m: boolean): void { this.muted = m; if (this.ctx) { this.out.gain.setTargetAtTime(m ? 0 : 0.85, this.ctx.currentTime, 0.05); this.front.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, 0.05); } }
  /** Where the listener stands and which way they face (radians, 0 down-range). */
  /** After dark the birds are quiet and the insects and frogs take over. */ night = false; /** Rain falls, and the birds sit it out. */ rain = false;
  listen(x: number, z: number, yaw: number, around: Around): void { this.ear = { x, z, yaw }; this.around = around; }

  private maker: Worker | null = null;
  /** Hand the waiting list to another thread. Where a browser will not have it, `update` works through the list a sound at a time. */
  private hire(): void {
    try {
      const w = new Maker(), c = this.ctx!; w.onerror = () => { if (this.maker === w) this.maker = null; w.terminate(); };
      w.onmessage = (e: MessageEvent<{ name: SoundName; take: number; d: Float32Array }>) => { const { name, take, d } = e.data; if (!this.made.has(name + take)) this.keep(name, take, d); this.queue = this.queue.filter(([n, k]) => n !== name || k !== take); if (!this.queue.length) { this.maker = null; w.terminate(); } };
      for (const [name, take] of this.queue) w.postMessage({ name, take, sr: c.sampleRate }); this.maker = w;
    } catch { this.maker = null; }
  }
  private buffer(name: SoundName, take: number): AudioBuffer { return this.made.get(name + take) ?? this.keep(name, take, make(name, this.ctx!.sampleRate, take)); }
  private keep(name: SoundName, take: number, d: Float32Array): AudioBuffer {
    const c = this.ctx!, key = name + take, b = c.createBuffer(1, d.length, c.sampleRate); b.getChannelData(0).set(d); this.made.set(key, b); return b;
  }
  play(name: SoundName, o: Play = {}): void {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const dx = o.at ? o.at.x - this.ear.x : 0, dz = o.at ? o.at.z - this.ear.z : 0, dist = Math.hypot(dx, dz), carry = o.carry ?? 14, gain = (o.gain ?? 1) * level(name) * (NATURE.has(name) ? this.ambience : 1) / (1 + dist / carry + (dist / (carry * 5)) ** 2) * nearness(dist, o.reach); if (gain < 0.004) return;
    const s = c.createBufferSource(), g = c.createGain(), t = c.currentTime + (o.delay ?? 0) + Math.min(1.2, dist / 343); let last: AudioNode = s;
    s.buffer = this.buffer(name, Math.floor(Math.random() * (TAKES[name] ?? 1))); s.playbackRate.value = (o.rate ?? 1) * (0.97 + Math.random() * 0.06); g.gain.value = gain;
    // Air takes the top off anything far away.
    if (dist > 12) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.max(700, 15000 / (1 + dist / 45)); last = last.connect(f); } last = last.connect(g);
    if (dist > 0.6 && c.createStereoPanner) { const p = c.createStereoPanner(), a = Math.atan2(dx, -dz) - this.ear.yaw; p.pan.value = Math.sin(a) * Math.min(0.85, dist / 5); last = last.connect(p); }
    last.connect(HITS.has(name) ? this.front : this.out); const wet = (o.air ?? 0.5) * (0.6 + Math.min(1.6, dist / 40)); if (wet > 0) { const w = c.createGain(); w.gain.value = wet; last.connect(w).connect(this.hall); } s.start(t);
  }

  /** The club coming through the air. */
  whoosh(power: number): void { this.play('whoosh', { gain: 0.2 + 0.4 * power, rate: 0.85 + power * 0.25, air: 0 }); }
  /** `clean` runs from a mishit at 0 to the middle of the face at 1. */
  strike(kind: ClubKind, power: number, at: At | null = null, clean = 1, sand = false): void {
    const v = 0.5 + 0.5 * power, o = { at, rate: 0.96 + power * 0.07, air: 0.7, carry: 22 }; if (kind === 'putter') { this.play('putter', { at, gain: 0.6 + 0.4 * power, air: 0.15 }); return; } if (sand) { this.play('blast', { ...o, gain: v }); return; }
    const body: SoundName = kind === 'driver' ? 'driver' : kind === 'wood' ? 'wood' : kind === 'wedge' ? 'wedge' : 'iron', off = Math.max(0, Math.min(1, (0.75 - clean) * 2));
    this.play(body, { ...o, gain: v * (1 - 0.65 * off) }); if (off > 0.05) this.play('dull', { ...o, gain: v * off * 0.9 }); if (body === 'iron' || body === 'wedge') this.play('turf', { ...o, gain: v * (body === 'iron' ? 0.12 : 0.07), delay: 0.006 });
  }
  ball(e: BallEvent): void {
    const v = Math.min(1, e.speed / 16), at = e.pos;
    if (e.type === 'splash') this.play('splash', { at, gain: 0.5 + 0.6 * v, carry: 26, air: 0.8 });
    else if (e.type === 'trunk') this.play('trunk', { at, gain: 0.25 + 0.9 * v, carry: 28, air: 1 });
    else if (e.type === 'leaves') this.play('leaves', { at, gain: 0.3 + 0.7 * v, carry: 20 });
    else if (e.type === 'bush') this.play('bush', { at, gain: 0.2 + 0.8 * v, rate: 0.9 + v * 0.2, carry: 20 });
    else if (e.type === 'bounce' && v > 0.05) { const on = e.surface, s: SoundName = on === 'sand' || on === 'beach' ? 'sand' : on === 'path' ? 'hardcourt' : on === 'green' ? 'firm' : 'thud'; this.play(s, { at, gain: v * 1.1, rate: 1.12 - v * 0.2, carry: 18 }); }
  }
  /** Something soft brushed through: grass, or a bush by a cart. */
  brush(power: number): void { this.play('stepGrass', { gain: 0.4 + 0.7 * power, air: 0 }); }
  rustle(power: number, at: At | null = null): void { this.play('bush', { gain: 0.15 + 0.5 * power, at }); }
  step(run: boolean, on: string): void { this.play(on === 'path' ? 'stepHard' : on === 'sand' || on === 'beach' ? 'stepSand' : on === 'water' ? 'stepWater' : 'stepGrass', { gain: run ? 0.75 : 0.42, rate: run ? 1.08 : 0.96, air: 0.05 }); }
  page(): void { this.play('page', { air: 0 }); }
  /** A pencil on card. */ pencil(): void { this.play('pencil', { air: 0 }); }
  lock(): void { this.play('beep', { air: 0 }); }
  /** Ball rattling into the cup. */ cup(at: At | null = null): void { this.play('cup', { at, air: 0.2 }); }
  bump(hard: number): void { const g = Math.min(1, 0.3 + hard * 0.7); this.play('bump', { gain: g, air: 0.2 }); this.play('rattle', { gain: g, delay: 0.03, air: 0 }); }
  private set: { id: string; src: AudioBufferSourceNode; gain: GainNode; place: PannerNode } | null = null; private tapes = new Map<string, AudioBuffer>();
  /** The radio in a cart. It stays where the cart is: the sound turns with the player's head and fades as they walk off. */
  radio(id: string | null, seconds: number, at: At | null, loud: number): void {
    const c = this.ctx; if (!c) return; const t = c.currentTime;
    if (this.set && this.set.id !== id) { const s = this.set; this.set = null; s.gain.gain.setTargetAtTime(0, t, 0.08); s.src.stop(t + 0.5); }
    if (!id || !at || c.state !== 'running') return;
    if (!this.set) {
      let b = this.tapes.get(id); if (!b) { const d = compose(id); b = c.createBuffer(1, d.length, RADIO_RATE); b.getChannelData(0).set(d); this.tapes.set(id, b); }
      const src = c.createBufferSource(), gain = c.createGain(), place = c.createPanner(); src.buffer = b; src.loop = true; place.panningModel = 'HRTF'; place.rolloffFactor = 0; gain.gain.value = 0;
      src.connect(gain).connect(place).connect(this.out); src.start(t, ((seconds % b.duration) + b.duration) % b.duration); this.set = { id, src, gain, place };
    }
    const dx = at.x - this.ear.x, dz = at.z - this.ear.z, d = Math.hypot(dx, dz), a = Math.atan2(dx, -dz) - this.ear.yaw, r = Math.max(0.4, Math.min(d, 6)), p = this.set.place;
    this.set.gain.gain.setTargetAtTime(loud * 0.6, t, 0.12); p.positionX.setTargetAtTime(Math.sin(a) * r, t, 0.04); p.positionZ.setTargetAtTime(-Math.cos(a) * r - 0.2, t, 0.04);
  }
  /** A few people clapping, or one, for `sec` seconds. Dry and close: only those near them hear it. */
  applaud(at: At | null, hands: number, sec: number, gain = 0.3, reach = 30): void { for (let h = 0; h < hands; h++) { const beat = 0.19 + Math.random() * 0.06; for (let t = Math.random() * 0.2; t < sec; t += beat * (0.92 + Math.random() * 0.16)) this.play('clap', { at, delay: t, gain: gain * (0.7 + Math.random() * 0.4) * Math.min(1, (sec - t) / (sec * 0.35)), rate: 0.9 + (h % 3) * 0.1, carry: 8, reach, air: 0.03 }); } }
  /** A voice, one's own or somebody's nearby. */
  voice(name: 'cheer' | 'aww' | 'grunt', at: At | null, gain: number, delay = 0): void { this.play(name, { at, gain, delay, carry: 8, reach: 38, air: 0.04 }); }

  /** People really cheering, for the golfer's own cheer: a recording with three takes in it, one after another. */
  private crowd: AudioBuffer | null = null; private asked = false;
  private async fetchCrowd(): Promise<void> {
    if (this.asked || !this.ctx) return; this.asked = true;
    try { const data = crowd.startsWith('data:') ? Uint8Array.from(atob(crowd.slice(crowd.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer : await (await fetch(crowd)).arrayBuffer(); this.crowd = await this.ctx.decodeAudioData(data); } catch { this.asked = false; }
  }
  /** Raised voices all round. For her they are higher and brighter, for him deeper: the same people, tuned as a tape is. */
  hooray(at: At | null, her: boolean): void {
    this.applaud(at, 2, 2.2, 0.12); const c = this.ctx, b = this.crowd; if (!c || !b) { void this.fetchCrowd(); this.voice('cheer', at, 0.32, 0.2); return; } if (c.state !== 'running') return;
    const dx = at ? at.x - this.ear.x : 0, dz = at ? at.z - this.ear.z : 0, dist = Math.hypot(dx, dz), gain = (CHEER / (1 + dist / 8)) * nearness(dist, 60); if (gain < 0.002) return;
    const s = c.createBufferSource(), tone = c.createBiquadFilter(), low = c.createBiquadFilter(), g = c.createGain(), rate = (her ? 1.24 : 0.9) * (0.98 + Math.random() * 0.04), take = Math.floor(Math.random() * 3) * TAKE; s.buffer = b; s.playbackRate.value = rate; low.type = 'highpass'; low.frequency.value = her ? 330 : 120; tone.type = 'peaking'; tone.frequency.value = her ? 2700 : 480; tone.Q.value = 0.8; tone.gain.value = her ? 4 : 3; g.gain.value = gain;
    let last: AudioNode = s.connect(low).connect(tone).connect(g); if (dist > 0.6 && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.sin(Math.atan2(dx, -dz) - this.ear.yaw) * Math.min(0.85, dist / 5); last = last.connect(p); } last.connect(this.out); const w = c.createGain(); w.gain.value = 0.05; last.connect(w).connect(this.hall); s.start(c.currentTime + 0.12, take, TAKE - 0.05);
  }

  private hum: { a: OscillatorNode; b: OscillatorNode; g: GainNode; roll: GainNode } | null = null; private jolt = 1;
  /** Electric motor and tyres, 0 stopped to 1 flat out. */
  /** The last speed the motor was set to, and when. */ private hummed = { v: -1, t: -1 };
  motor(speed: number): void {
    const c = this.ctx; if (!c) return; const t = c.currentTime;
    if (!this.hum) {
      if (speed < 0.02) return; const a = c.createOscillator(), b = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), mix = c.createGain(), roll = c.createGain(), tyres = c.createBufferSource(), low = c.createBiquadFilter(); a.type = 'sawtooth'; b.type = 'sine'; mix.gain.value = 0.35; f.type = 'lowpass'; f.frequency.value = 780; g.gain.value = 0; a.connect(f); b.connect(mix).connect(f); f.connect(g).connect(this.out); a.start(); b.start();
      const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (0.6 + 0.4 * Math.sin((i / d.length) * Math.PI * 14) ** 2); tyres.buffer = n; tyres.loop = true; low.type = 'lowpass'; low.frequency.value = 420; roll.gain.value = 0; tyres.connect(low).connect(roll).connect(this.out); tyres.start(); this.hum = { a, b, g, roll };
    }
    if (speed !== this.hummed.v && (speed < 0.02 || t - this.hummed.t > 0.08)) {
    this.hummed = { v: speed, t };
    this.hum.a.frequency.setTargetAtTime(58 + speed * 104, t, 0.09); this.hum.b.frequency.setTargetAtTime(410 + speed * 860, t, 0.09); this.hum.g.gain.setTargetAtTime(speed < 0.02 ? 0 : 0.007 + speed * 0.012, t, 0.1); this.hum.roll.gain.setTargetAtTime(speed * 0.075, t, 0.12); }
    if (speed > 0.35 && (this.jolt -= speed / 60) < 0) { this.jolt = 0.8 + Math.random() * 2.4; this.play('rattle', { gain: 0.25 * speed, air: 0 }); }
  }
  /** Two soft notes for a good result, one for any other. */
  coins(): void { this.play('coin', { gain: 0.5, air: 0.1 }); }
  chime(good: boolean): void {
    const c = this.ctx; if (!c) return; (good ? [784, 1175] : [659]).forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * 0.09; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.025, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5); o.connect(g).connect(this.out); o.start(t); o.stop(t + 0.52); });
  }
  /** The course around the player. */
  update(dt: number): void {
    const c = this.ctx; if (!c || !this.beds) return;
    const next = this.maker ? undefined : this.queue.shift(); if (next) this.buffer(...next);
    const { water, sea, wind, trees, place } = this.around, t = c.currentTime, set = (g: GainNode, v: number) => g.gain.setTargetAtTime(v, t, 0.8);
    set(this.beds.breeze, 0.03 + Math.min(0.12, wind * 0.011)); set(this.beds.canopy, (0.002 + Math.min(0.016, wind * 0.0016)) * (0.4 + trees)); set(this.beds.stream, 0.055 / (1 + (Math.max(0, water) / 7) ** 2)); set(this.beds.surf, (place === 1 ? 0.13 : 0.1) / (1 + (Math.max(0, sea) / 120) ** 2));
    set(this.beds.rain, this.rain ? 0.034 : 0);
    if (this.muted) return;
    const spot = (near: number, far: number): At => { const a = Math.random() * 6.28, d = near + Math.random() * (far - near); return { x: this.ear.x + Math.cos(a) * d, z: this.ear.z + Math.sin(a) * d }; }, w = this.wait;
    if (place === 2) {
      if (!this.night && !this.rain && (w.bird -= dt) < 0) { w.bird = 3.5 + Math.random() * 8; const k = Math.random(); this.play(k < 0.42 ? 'cardinal' : k < 0.72 ? 'mockingbird' : k < 0.88 ? 'bluebird' : 'woodpecker', { at: spot(20, 75), gain: 0.5, carry: 26, air: 1 }); }
      if (this.night && !this.rain && (w.insect -= dt) < 0) { w.insect = 2.5 + Math.random() * 4; this.play('katydid', { at: spot(10, 45), gain: 0.3, carry: 20, air: 0.3 }); }
      if ((w.frog -= dt) < 0) { w.frog = 5 + Math.random() * 10; if (water < (this.night ? 90 : 30)) this.play('bullfrog', { at: spot(8, 26), gain: 0.5, carry: 16 }); }
      return;
    }
    if (place === 1) {
      if (!this.night && !this.rain && (w.bird -= dt) < 0) { w.bird = 5 + Math.random() * 10; const k = Math.random(); this.play(k < 0.5 ? 'sparrow' : k < 0.76 ? 'quail' : 'jay', { at: spot(20, 70), gain: 0.5, carry: 24, air: 1 }); }
      if (this.night && !this.rain && (w.insect -= dt) < 0) { w.insect = 3 + Math.random() * 5; this.play('cricket', { at: spot(8, 40), gain: 0.4, carry: 18, air: 0.3 }); }
      return;
    }
    if (!this.night && !this.rain && (w.bird -= dt) < 0) { w.bird = 3 + Math.random() * 7; const k = Math.random(); this.play(k < 0.42 ? 'bulbul' : k < 0.68 ? 'robin' : k < 0.86 ? 'dove' : 'barbet', { at: spot(18, 70), gain: 0.55, carry: 26, air: 1 }); }
    if (!this.rain && (w.insect -= dt) < 0) { w.insect = this.night ? 5 + Math.random() * 7 : 11 + Math.random() * 16; this.play('cicada', { at: spot(20, 60), gain: 0.35 + trees * 0.4, carry: 26, air: 0.4 }); }
    if ((w.frog -= dt) < 0) { w.frog = 4 + Math.random() * 9; if (water < (this.night ? 80 : 45)) this.play('frog', { at: spot(8, 25), gain: 0.5, carry: 14 }); }
    if (!this.night && !this.rain && (w.far -= dt) < 0) { w.far = 80 + Math.random() * 100; this.play('gibbon', { at: spot(190, 260), gain: 1, carry: 90, air: 1.4 }); }
  }
}
