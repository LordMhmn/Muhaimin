/**
 * The electric golf cart, from the driver's seat. The motor sings through its gears at a pitch that follows the wheels, louder and
 * brighter while it pulls and nearly silent when it coasts; under it the tyres roll, differently on each kind of ground, and at
 * speed there is a little wind. A relay clicks when the pedal goes down.
 */
export type Ground = 'path' | 'grass' | 'sand' | 'water';
interface Parts { gear: OscillatorNode; whine: OscillatorNode; hum: OscillatorNode; bright: BiquadFilterNode; sing: GainNode; wheel: OscillatorNode; tread: BiquadFilterNode; roll: GainNode; wind: GainNode }
/** How each ground sounds under a tyre: the pitch of the hiss, how narrow it is, and how loud. */
const TREAD: Record<Ground, [number, number, number]> = { path: [540, 0.5, 0.9], grass: [300, 0.45, 1.05], sand: [1150, 0.6, 1.25], water: [820, 0.4, 1.3] };

export class Motor {
  private p: Parts | null = null; private v = 0; private pull = 0; private told = -1; private still = true;
  constructor(private c: BaseAudioContext, private out: AudioNode, private noise: AudioBuffer, private click: () => void) {}
  private make(): Parts {
    const { c, out } = this, osc = (type: OscillatorType) => { const o = c.createOscillator(); o.type = type; o.start(); return o; }, gain = (v: number) => { const g = c.createGain(); g.gain.value = v; return g; };
    // Helical gears are smooth: most of the note is in its first partials, with the teeth of the second pair a little above.
    const gear = c.createOscillator(); gear.setPeriodicWave(c.createPeriodicWave(new Float32Array([0, 1, 0.42, 0.2, 0.26, 0.06, 0.08]), new Float32Array(7))); gear.start();
    const whine = osc('sine'), hum = osc('triangle'), bright = c.createBiquadFilter(), sing = gain(0), body = c.createBiquadFilter(); bright.type = 'lowpass'; bright.frequency.value = 500; bright.Q.value = 0.4; body.type = 'peaking'; body.frequency.value = 240; body.Q.value = 0.9; body.gain.value = 5;
    gear.connect(gain(0.55)).connect(bright); whine.connect(gain(0.2)).connect(bright); hum.connect(gain(0.5)).connect(bright); bright.connect(body).connect(sing).connect(out);
    const src = c.createBufferSource(), tread = c.createBiquadFilter(), roll = gain(0), turn = gain(1), wheel = osc('sine'), sway = gain(0.16); src.buffer = this.noise; src.loop = true; tread.type = 'bandpass'; src.connect(tread).connect(turn).connect(roll).connect(out); wheel.connect(sway).connect(turn.gain); // no wheel is quite round
    const air = c.createBiquadFilter(), wind = gain(0); air.type = 'lowpass'; air.frequency.value = 260; src.connect(air).connect(wind).connect(out); src.start(0, 1); return { gear, whine, hum, bright, sing, wheel, tread, roll, wind };
  }
  /** `speed` 0 to 1 and a little over with boost; to be told every frame while somebody rides. */
  run(speed: number, dt: number, on: Ground = 'path'): void {
    const t = this.c.currentTime, rate = dt > 0 ? (speed - this.v) / dt : 0; this.v = speed; if (speed < 0.012 && !this.p) return; const p = (this.p ??= this.make());
    this.pull += (Math.max(-1, Math.min(1, rate * 2.2)) - this.pull) * Math.min(1, dt * 7); const stopped = speed < 0.012; if (this.still && !stopped) this.click(); this.still = stopped;
    if (t - this.told < 0.045 && !stopped) return; this.told = t; const set = (a: AudioParam, v: number, lag = 0.07) => a.setTargetAtTime(v, t, lag), load = Math.max(0, this.pull), rev = Math.pow(speed, 0.85), [hz, q, loud] = TREAD[on];
    set(p.gear.frequency, 62 + rev * 295); set(p.whine.frequency, 131 + rev * 905); set(p.hum.frequency, 48 + rev * 74); set(p.bright.frequency, 380 + rev * 900 + load * 1500);
    set(p.sing.gain, stopped ? 0 : (0.0105 + 0.0125 * rev) * (0.62 + 0.85 * load + 0.38 * Math.min(0, this.pull)), stopped ? 0.05 : 0.09);
    set(p.wheel.frequency, 0.4 + speed * 5.4); set(p.tread.frequency, hz * (0.75 + 0.45 * speed)); p.tread.Q.value = q; set(p.roll.gain, stopped ? 0 : Math.pow(speed, 1.2) * 0.056 * loud, 0.12); set(p.wind.gain, Math.max(0, speed - 0.45) ** 2 * 0.1, 0.3);
  }
}
