import * as THREE from 'three';
import { botPerson, dice } from '../../../shared/bot';
import { HOLES, PINS } from '../../../shared/course';
import type { PlayerState, Spot } from '../../../shared/protocol';
import type { Venue } from '../../../shared/venue';
import { canStand } from '../../../shared/walk';
import { clamp } from '../../../shared/math';
import { Avatar, strideLength, type Gait } from '../Avatar';
import type { GameAudio } from '../sound/Audio';

/** What there is to see: where the ball lies, on which hole, and what it is doing. */
export interface Scene { hole: number; lie: Spot; tee: boolean; putting: boolean; /** The player stands over the ball. */ hush: boolean; /** Where to look: the ball in the air, or the player. */ eyes: Spot; flying: boolean }
interface Fan { a: Avatar; blob: THREE.Mesh; at: Spot; to: Spot; yaw: number; gait: Gait; /** Their own place in the group, all numbers from 0 to 1. */ own: [number, number, number]; pace: number; clapping: number; wait: number; hidden: boolean; stuck: number }
const turnTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a)), heading = (a: Spot, b: Spot) => Math.atan2(b.x - a.x, a.z - b.z), gap = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
const GROUND = new Set(['fairway', 'rough', 'path', 'tee']);

/** Where `n` people stand to watch a shot: behind and beside a tee, well to the side of a fairway shot, and round the back of a green. Never on the line. */
export function places(v: Venue, s: Pick<Scene, 'hole' | 'lie' | 'tee' | 'putting'>, own: readonly (readonly [number, number, number])[]): (Spot | null)[] {
  const pin = { x: PINS[s.hole].x, z: -PINS[s.hole].d }, far = gap(s.lie, pin), g = HOLES[s.hole].green, taken: Spot[] = [];
  const line = far > 2 ? Math.atan2(pin.x - s.lie.x, s.lie.z - pin.z) : 0, f = { x: Math.sin(line), z: -Math.cos(line) }, r = { x: Math.cos(line), z: Math.sin(line) };
  const good = (p: Spot) => canStand(v, p.x, p.z) && GROUND.has(v.surface(p.x, p.z)) && gap(p, s.lie) > 4.5 && taken.every((o) => gap(o, p) > 1.05);
  return own.map(([a, b, c], i) => {
    const side = i % 2 ? 1 : -1;
    for (let k = 0; k < 9; k++) {
      let p: Spot;
      if (s.putting || far < 38) {
        // Round the green, leaving open the way the ball comes in and the way it would run on.
        const turn = line + side * (0.6 + ((a + k * 0.23) % 1) * 1.75), out = Math.max(g.rx, g.rd) + 2.2 + b * 2.6 + k * 0.5; p = { x: pin.x + Math.sin(turn) * out, z: pin.z - Math.cos(turn) * out };
      } else {
        const back = s.tee ? 2 + a * 7 : 1 + a * 9, wide = (s.tee ? 5.5 + b * 4.5 : 9 + b * 7) + k * (k % 2 ? 1.6 : -0.4), swap = k > 5 ? -side : side;
        p = { x: s.lie.x - f.x * back + r.x * wide * swap, z: s.lie.z - f.z * back + r.z * wide * swap };
      }
      p.x += (c - 0.5) * 0.8; p.z += (b - 0.5) * 0.8; if (good(p)) { taken.push(p); return p; }
    }
    return null;
  });
}

/** A handful of people who follow a tournament round from hole to hole. Only for show, and only on this screen: they cast no shadow maps, those far off move less often, and a soft patch stands in for their shadow. */
export class Gallery {
  readonly group = new THREE.Group(); private fans: Fan[]; private key = ''; private frame = 0; private view = new THREE.Frustum(); private m = new THREE.Matrix4(); private p = new THREE.Vector3();
  private patch = new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2); private dark: THREE.ShaderMaterial;
  constructor(private v: Venue, count: number, seed: number, private audio: GameAudio) {
    this.dark = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: 'varying vec2 u; void main(){ u=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 u; void main(){ gl_FragColor=vec4(0.,.012,.006,.42*pow(max(0.,1.-dot(u,u)),1.6)); }' });
    const r = dice(seed); this.fans = Array.from({ length: count }, (_, i) => {
      const who = botPerson(2 ** 31 + Math.floor(r() * 1e9)), a = new Avatar({ id: `fan${i}`, name: who.name, club: '7I', hand: 'right', outfit: { ...who.outfit, glove: 'none' } } as unknown as PlayerState, false, false, undefined, false); a.nameless = true; a.hold(new THREE.Object3D()); a.perform('idle'); a.fader.set(0);
      const blob = new THREE.Mesh(this.patch, this.dark); blob.renderOrder = 1; this.group.add(a, blob);
      return { a, blob, at: { x: 0, z: 0 }, to: { x: 0, z: 0 }, yaw: r() * 6, gait: { speed: 0, stride: i, lift: 0 }, own: [r(), r(), r()], pace: 1.35 + r() * 0.35, clapping: 0, wait: 0, hidden: true, stuck: 0 };
    });
  }
  /** A shot worth it: those who can see it clap, a few beats apart and quietly. */
  applaud(at: Spot, how: 1 | 2): void {
    let n = 0; for (const f of this.fans) if (!f.hidden && gap(f.at, at) < 260 && Math.random() < (how === 2 ? 1 : 0.75)) { f.clapping = 2.2 + Math.random() * 1.2 * how; f.a.perform('clap'); n++; }
    const near = this.fans.filter((f) => !f.hidden).slice(0, how === 2 ? 5 : 3); near.forEach((f) => this.audio.applaud(f.at, 1, 1.8 + 0.5 * how, 0.11, 30)); if (n && how === 2) this.audio.voice('cheer', near[0]?.at ?? null, 0.12, 0.25);
  }
  /** Room for somebody to walk by: how far to step aside. */
  bump(x: number, z: number): Spot | null { for (const f of this.fans) { if (f.hidden) continue; const dx = x - f.at.x, dz = z - f.at.z, d = Math.hypot(dx, dz); if (d < 0.6 && d > 1e-3) return { x: (dx / d) * (0.6 - d), z: (dz / d) * (0.6 - d) }; } return null; }
  update(dt: number, cam: THREE.PerspectiveCamera, s: Scene, avoid: readonly Spot[]): void {
    const eye = { x: cam.position.x, z: cam.position.z }, key = `${s.hole}|${s.lie.x.toFixed(1)}|${s.lie.z.toFixed(1)}`; this.frame++;
    if (key !== this.key && !s.flying) {
      this.key = key; const spots = places(this.v, s, this.fans.map((f) => f.own)); let i = 0; for (const f of this.fans) { const p = spots[i++]; if (p) { f.to = p; f.wait = Math.random() * 1.6; } else f.to = { ...(spots.find((o) => o) ?? f.at) }; f.stuck = 0; }
    }
    this.view.setFromProjectionMatrix(this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const seen = (q: Spot) => gap(q, eye) < 130 && this.view.containsPoint(this.p.set(q.x, this.v.height(q.x, q.z) + 1, q.z));
    this.fans.forEach((f, i) => {
      const { a } = f, left = gap(f.at, f.to), far = gap(f.at, eye);
      // Too far to walk while the player goes on ahead: they turn up nearer the next place when nobody is looking, or fade in there.
      if (f.hidden || left > 60 || f.stuck > 2.5) {
        if (!f.hidden && !seen(f.at)) { a.fader.set(0); f.hidden = true; } else if (!f.hidden) { a.fader.toward(0, dt, 0.8); if (a.fader.value <= 0) f.hidden = true; }
        if (f.hidden && !s.flying && (f.wait -= dt) < 0) { const pin = PINS[s.hole], back = Math.atan2(f.to.x - pin.x, f.to.z + pin.d), start = { x: f.to.x + Math.sin(back) * 7, z: f.to.z + Math.cos(back) * 7 }, from = canStand(this.v, start.x, start.z) && gap(start, eye) > 5 ? start : f.to; if (gap(from, eye) > 2.5) { f.at = { ...from }; f.hidden = false; f.stuck = 0; f.yaw = heading(f.at, s.eyes); } }
        if (f.hidden) { a.visible = f.blob.visible = false; return; }
      } else if (a.fader.value < 1) a.fader.toward(1, dt, 0.6);
      // Everybody stands still while the player is over the ball, unless they are in the way.
      const pin = { x: PINS[s.hole].x, z: -PINS[s.hole].d }, aim = heading(s.lie, pin), rel = turnTo(aim, heading(s.lie, f.at)), inLine = Math.abs(rel) < 0.5 && gap(f.at, s.lie) < 220, still = s.hush && !inLine && far < 60;
      let go = 0, yaw = heading(f.at, s.eyes); if (f.clapping > 0) { if ((f.clapping -= dt) <= 0) a.perform('idle'); else if (!a.doing) a.perform('clap'); }
      if ((f.wait -= dt) < 0 && left > 0.35 && !still && f.clapping <= 0) {
        const want = heading(f.at, f.to), ahead = (y: number) => canStand(this.v, f.at.x + Math.sin(y) * 0.9, f.at.z - Math.cos(y) * 0.9) && this.v.surface(f.at.x + Math.sin(y) * 1.2, f.at.z - Math.cos(y) * 1.2) !== 'water', off = [0, 0.6, -0.6, 1.1, -1.1].find((o) => ahead(want + o));
        if (off === undefined) f.stuck += dt * 3; else { yaw = want + off; go = Math.min(left > 25 ? 3 : f.pace * 1.15, 0.5 + left); if (off) f.stuck += dt * 0.25; }
      }
      const most = 3.6 * dt, by = clamp(turnTo(f.yaw, yaw) * (1 - Math.exp(-dt * 6)), -most, most); a.glance += (clamp(turnTo(f.yaw, go ? yaw : heading(f.at, s.eyes)), -1, 1) - a.glance) * (1 - Math.exp(-dt * 7)); if (Math.abs(turnTo(f.yaw, yaw)) > 0.22 || go) f.yaw += by;
      a.shuffle += ((go ? 0 : clamp(Math.abs(turnTo(f.yaw, yaw)) > 0.22 ? Math.abs(by) / Math.max(dt, 1e-3) / 1.2 : 0, 0, 1)) - a.shuffle) * (1 - Math.exp(-dt * 8));
      f.gait.speed += (go - f.gait.speed) * (1 - Math.exp(-dt * 5)); if (f.gait.speed < 0.03) f.gait.speed = 0; if (f.gait.speed && a.doing) a.perform(null); else if (!f.gait.speed && !a.doing) a.perform('idle');
      f.gait.stride += (f.gait.speed * dt * Math.PI) / (2 * strideLength(f.gait.speed)); f.at.x += Math.sin(f.yaw) * f.gait.speed * dt; f.at.z -= Math.cos(f.yaw) * f.gait.speed * dt;
      // A step aside for anybody, or any cart, that comes too close.
      for (const o of avoid) { const dx = f.at.x - o.x, dz = f.at.z - o.z, d = Math.hypot(dx, dz); if (d < 1.9 && d > 1e-3) { const k = Math.min(1.9 - d, 2.4 * dt) / d; if (canStand(this.v, f.at.x + dx * k, f.at.z + dz * k)) { f.at.x += dx * k; f.at.z += dz * k; } } }
      a.visible = far < 200; f.blob.visible = a.visible && far < 70 && a.fader.value > 0.9; if (!a.visible) return;
      const y = this.v.height(f.at.x, f.at.z); a.position.set(f.at.x, y, f.at.z); a.setGait(f.gait, f.yaw);
      if (f.blob.visible) { f.blob.position.set(f.at.x, y + 0.02, f.at.z); const dx = this.v.height(f.at.x + 0.4, f.at.z) - this.v.height(f.at.x - 0.4, f.at.z), dz = this.v.height(f.at.x, f.at.z + 0.4) - this.v.height(f.at.x, f.at.z - 0.4); f.blob.rotation.set(-Math.atan(dz / 0.8), 0, Math.atan(dx / 0.8)); }
      const every = far < 25 ? 1 : far < 70 ? 2 : 4; if ((this.frame + i) % every === 0) a.update(Math.min(dt * every, 0.1), cam);
    });
  }
  /** For the tests. */ get people() { return this.fans.map((f) => ({ x: f.at.x, z: f.at.z, to: f.to, hidden: f.hidden, act: f.a.doing?.act ?? null, speed: f.gait.speed })); }
  dispose(): void { this.group.removeFromParent(); for (const f of this.fans) f.a.dispose(); this.patch.dispose(); this.dark.dispose(); }
}
