import * as THREE from 'three';
import { dozing } from '../still';
import { botPerson, dice } from '../../../shared/bot';
import { HOLES, pinOf, bunkerSdf, fairwaySdf, greenSdf, pathSdf, teeSdf } from '../../../shared/course';
import type { PlayerState, Spot } from '../../../shared/protocol';
import type { Venue } from '../../../shared/venue';
import { canStand } from '../../../shared/walk';
import { clamp } from '../../../shared/math';
import { Avatar, strideLength, type Gait } from '../Avatar';
import type { GameAudio } from '../sound/Audio';

/** What there is to see: where the ball lies, on which hole, and what it is doing. */
export interface Scene { hole: number; lie: Spot; tee: boolean; putting: boolean; /** The player stands over the ball. */ hush: boolean; /** Where to look: the ball in the air and for a while where it stopped, or else the player. */ eyes: Spot; /** How high that is, when it is a ball. */ ball?: number | null; /** The player has a ball in the air. */ flying: boolean; /** The player, and whether in the cart. */ me?: Spot; riding?: boolean }
interface Fan { a: Avatar; blob: THREE.Mesh; at: Spot; to: Spot; yaw: number; gait: Gait; /** Whom they came with. */ seat: Seat; pace: number; clapping: number; wait: number; hidden: boolean; stuck: number; /** Nowhere to stand for this shot. */ none: boolean; /** Which way round they go when something is in the way. */ way: number; /** Seconds until they would wave to somebody going by; never for those who do not. */ greet: number }
const turnTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a)), heading = (a: Spot, b: Spot) => Math.atan2(b.x - a.x, a.z - b.z), gap = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
const GROUND = new Set(['fairway', 'rough', 'path']);
/** People come in twos and threes, and stand together in one or two rows. `stays`: they wait at the green for the players to come. */
export interface Seat { group: number; i: number; of: number; stays: boolean; /** Nobody stands on a grid. */ jitter: [number, number] }
export function crew(count: number, r: () => number): Seat[] {
  const l: Seat[] = []; for (let g = 0; l.length < count; g++) { const of = Math.min([3, 2, 4, 2, 1, 3][g % 6], count - l.length); for (let i = 0; i < of; i++) l.push({ group: g, i, of, stays: g === 2 && count >= 10, jitter: [r() - 0.5, r() - 0.5] }); } return l;
}
/** How far outside the ropes this is, in metres: no spectator sets foot on a tee, a green or its collar, or in a bunker. Below zero is inside. */
export const outside = (x: number, z: number) => Math.min(teeSdf(x, -z) - 2, greenSdf(x, -z) - 2.5, bunkerSdf(x, -z) - 0.5);

/**
 * Where people stand to watch a shot. They line the ropes: in a horseshoe behind and beside a tee, along the edge of the fairway level with the
 * ball or behind it, and round the sides and back of a green. Friends stand side by side, the second row looks between the shoulders of the
 * first, and nobody stands on the line of the shot, behind the player's back on that line, or where the ball would run on.
 */
export function places(v: Venue, s: Pick<Scene, 'hole' | 'lie' | 'tee' | 'putting'>, seats: readonly Seat[], was: readonly (Spot | null)[] = []): (Spot | null)[] {
  const pin = { x: pinOf(s.hole).x, z: -pinOf(s.hole).d }, far = gap(s.lie, pin), g = HOLES[s.hole].green, taken: Spot[] = [], line = far > 2 ? heading(s.lie, pin) : 0;
  const good = (p: Spot, fair: number) => canStand(v, p.x, p.z) && GROUND.has(v.surface(p.x, p.z)) && outside(p.x, p.z) > 0.7 && fairwaySdf(p.x, -p.z) > fair && pathSdf(p.x, -p.z) > 0.3 && gap(p, s.lie) > 5 && (gap(p, s.lie) > 230 || Math.abs(turnTo(line, heading(s.lie, p))) > (s.putting ? 0.2 : far < 60 ? 0.28 : 0.5)) && taken.every((o) => gap(o, p) > 0.66);
  const out: (Spot | null)[] = seats.map(() => null), groups = [...new Set(seats.map((o) => o.group))];
  const atGreen = (o: Seat) => s.putting || far < 38 || (o.stays && far < 280), ring = Math.max(g.rx, g.rd);
  // Those with a good place at the green keep it until the hole is over.
  for (const n of groups) { const mine = seats.flatMap((o, i) => (o.group === n ? [i] : [])); if (atGreen(seats[mine[0]]) && mine.every((i) => was[i] && gap(was[i]!, pin) < ring + 12 && good(was[i]!, -9))) for (const i of mine) taken.push(out[i] = was[i]!); }
  for (const n of groups) {
    const mine = seats.map((o, i) => ({ o, i })).filter((q) => q.o.group === n), first = mine[0].o, green = atGreen(first), home = n % 2 ? 1 : -1, rank = Math.floor(n / 2);
    for (let k = 0; k < 16 && !out[mine[0].i]; k++) {
      const side = k % 2 && k > 5 ? -home : home, slip = k * (k % 2 ? 0.11 : -0.05), fair = k < 10 ? 1 : -4, o = first.jitter; let hub: Spot, way: number, start: number;
      if (green) { hub = pin; way = line + side * (0.95 + rank * 0.36 + o[0] * 0.14 + slip * 1.4); start = Math.min(g.rx, g.rd); }
      else if (s.tee) { hub = s.lie; way = line + Math.PI - side * (0.62 + rank * 0.5 + o[0] * 0.2 + slip); start = 5.2; }
      else { const back = 2 + rank * 4.4 + o[0] * 2 + k * 0.7; hub = { x: s.lie.x - Math.sin(line) * back, z: s.lie.z + Math.cos(line) * back }; way = line + (side * Math.PI) / 2; start = 7; }
      const u = { x: Math.sin(way), z: -Math.cos(way) }, t = { x: -u.z, z: u.x }, put = (d: number, across: number): Spot => ({ x: hub.x + u.x * d + t.x * across, z: hub.z + u.z * d + t.z * across });
      const most = green && k < 12 ? ring + 9 : 48; let d = start; while (d < most && !good(put(d, 0), fair)) d += 0.5; if (d >= most) continue;
      const got: Spot[] = [], front = mine.length > 3 ? 2 : mine.length; let ok = true;
      for (const { o: m } of mine) {
        const row = m.i < front ? 0 : 1, width = row ? mine.length - front : front, across = ((row ? m.i - front : m.i) - (width - 1) / 2) * 0.86 + (row ? 0.4 : 0) + m.jitter[0] * 0.2; let e = d + row * 0.95 + Math.abs(across) * 0.12 + m.jitter[1] * 0.3, p = put(e, across);
        for (let j = 0; j < 8 && !(good(p, fair) && got.every((q) => gap(q, p) > 0.66)); j++) p = put(e += 0.4, across); if (!good(p, fair) || !got.every((q) => gap(q, p) > 0.66)) { ok = false; break; } got.push(p);
      }
      if (ok) mine.forEach(({ i }, j) => taken.push(out[i] = got[j]));
    }
  }
  return out;
}

/** A handful of people who follow a tournament round from hole to hole. Only for show, and only on this screen: they cast no shadow maps, those far off move less often, and a soft patch stands in for their shadow. */
export class Gallery {
  readonly group = new THREE.Group(); private fans: Fan[]; private last: Spot | null = null; private lately = 0; private key = ''; private frame = 0; private view = new THREE.Frustum(); private m = new THREE.Matrix4(); private p = new THREE.Vector3();
  private patch = new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2); private dark: THREE.ShaderMaterial;
  constructor(private v: Venue, count: number, seed: number, private audio: GameAudio, /** On a phone: those further off move less often. */ private light = false) {
    this.dark = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: 'varying vec2 u; void main(){ u=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 u; void main(){ gl_FragColor=vec4(0.,.012,.006,.42*pow(max(0.,1.-dot(u,u)),1.6)); }' });
    const r = dice(seed), pace: number[] = []; this.fans = crew(count, r).map((seat, i) => {
      const who = botPerson(2 ** 31 + Math.floor(r() * 1e9)), a = new Avatar({ id: `fan${i}`, name: who.name, club: '7I', hand: 'right', outfit: { ...who.outfit, glove: 'none' } } as unknown as PlayerState, false, false, undefined, false); a.nameless = true; a.hold(new THREE.Object3D()); a.perform('idle'); a.fader.set(0);
      const blob = new THREE.Mesh(this.patch, this.dark); blob.renderOrder = 1; this.group.add(dozing(a), blob);
      return { a, blob, at: { x: 0, z: 0 }, to: { x: 0, z: 0 }, yaw: r() * 6, gait: { speed: 0, stride: i, lift: 0 }, seat, pace: (pace[seat.group] ??= 1.3 + r() * 0.35) + r() * 0.05, clapping: 0, none: true, way: r() < 0.5 ? 1 : -1, wait: 0, hidden: true, stuck: 0, greet: i % 5 === 1 || i % 5 === 3 || r() < 0.2 ? 0 : Infinity };
    });
  }
  /** A shot worth it: those who can see it clap, a few beats apart and quietly. */
  applaud(at: Spot, how: 1 | 2): void {
    let n = 0; for (const f of this.fans) if (!f.hidden && gap(f.at, at) < 260 && Math.random() < (how === 2 ? 1 : 0.75)) { f.clapping = 2.2 + Math.random() * 1.2 * how; f.a.perform('clap'); n++; }
    const near = this.fans.filter((f) => !f.hidden).slice(0, how === 2 ? 5 : 3); near.forEach((f) => this.audio.applaud(f.at, 1, 1.8 + 0.5 * how, 0.11, 30)); if (n && how === 2) this.audio.voice('cheer', near[0]?.at ?? null, 0.12, 0.25);
  }
  /** Room for somebody to walk by: how far to step aside. */
  bump(x: number, z: number): Spot | null { for (const f of this.fans) { if (f.hidden) continue; const dx = x - f.at.x, dz = z - f.at.z, d = Math.hypot(dx, dz); if (d < 0.6 && d > 1e-3) return { x: (dx / d) * (0.6 - d), z: (dz / d) * (0.6 - d) }; } return null; }
  private dry(x: number, z: number): boolean { const on = this.v.surface(x, z); return on !== 'water' && on !== 'sand'; }
  update(dt: number, cam: THREE.PerspectiveCamera, s: Scene, avoid: readonly Spot[]): void {
    const eye = { x: cam.position.x, z: cam.position.z }, key = `${s.hole}|${s.lie.x.toFixed(1)}|${s.lie.z.toFixed(1)}`; this.frame++; this.lately -= dt;
    const me = s.me ?? s.eyes, pace = this.last && dt > 0 ? gap(me, this.last) / dt : 0, passing = pace > 0.5 && pace < 15 && !s.hush && s.ball == null; this.last = { x: me.x, z: me.z };
    if (key !== this.key && !s.flying) {
      this.key = key; const spots = places(this.v, s, this.fans.map((f) => f.seat), this.fans.map((f) => (f.none ? null : f.to))), set: number[] = [];
      // Friends set off together, a step or so apart.
      this.fans.forEach((f, i) => { const p = spots[i]; f.none = !p; if (p && gap(p, f.to) > 0.01) { f.to = p; f.wait = (set[f.seat.group] ??= Math.random() * 2.4) + f.seat.i * 0.25 + Math.random() * 0.3; } f.stuck = 0; });
    }
    this.view.setFromProjectionMatrix(this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const seen = (q: Spot) => gap(q, eye) < 130 && this.view.containsPoint(this.p.set(q.x, this.v.height(q.x, q.z) + 1, q.z));
    this.fans.forEach((f, i) => {
      const { a } = f, left = gap(f.at, f.to), far = gap(f.at, eye);
      // Too far to walk while the player goes on ahead: they turn up nearer the next place when nobody is looking, or fade in there.
      if (f.hidden || f.none || left > 60 || f.stuck > 2.5) {
        if (!f.hidden && !seen(f.at)) { a.fader.set(0); f.hidden = true; } else if (!f.hidden) { a.fader.toward(0, dt, 0.8); if (a.fader.value <= 0) f.hidden = true; }
        if (f.hidden && !f.none && !s.flying && (f.wait -= dt) < 0) { const pin = pinOf(s.hole), back = Math.atan2(f.to.x - pin.x, f.to.z + pin.d), start = { x: f.to.x + Math.sin(back) * 7, z: f.to.z + Math.cos(back) * 7 }, from = canStand(this.v, start.x, start.z) && this.dry(start.x, start.z) && outside(start.x, start.z) > 0.2 && gap(start, eye) > 5 ? start : f.to; if (gap(from, eye) > 2.5) { f.at = { ...from }; f.hidden = false; f.stuck = 0; f.yaw = heading(f.at, s.eyes); } }
        if (f.hidden) { a.visible = f.blob.visible = false; return; }
      } else if (a.fader.value < 1) a.fader.toward(1, dt, 0.6);
      // Everybody stands still while the player is over the ball, unless they are in the way.
      const pin = { x: pinOf(s.hole).x, z: -pinOf(s.hole).d }, aim = heading(s.lie, pin), rel = turnTo(aim, heading(s.lie, f.at)), inLine = Math.abs(rel) < 0.5 && gap(f.at, s.lie) < 220, still = s.hush && !inLine && far < 60;
      if (s.hush && f.clapping > 0) { f.clapping = 0; a.perform('idle'); } let go = 0, yaw = heading(f.at, s.eyes); if (f.clapping > 0) { if ((f.clapping -= dt) <= 0) a.perform('idle'); else if (!a.doing) a.perform('clap'); }
      // Some of them wave as the player goes by, one after another rather than all at once.
      f.greet -= dt; if (s.hush && a.doing?.act === 'wave') a.perform('idle');
      if (passing && f.greet < 0 && this.lately < 0 && f.clapping <= 0 && !f.gait.speed && a.fader.value === 1 && gap(f.at, me) < (s.riding ? 13 : 7.5) && gap(f.at, me) > 1.2) { a.perform('wave'); f.greet = 40 + Math.random() * 30; this.lately = 0.5 + Math.random() * 0.8; }
      if ((f.wait -= dt) < 0 && left > 0.35 && !still && f.clapping <= 0 && a.doing?.act !== 'wave' && (s.ball == null || f.gait.speed > 0 && left < 1.5)) {
        // Round a tee, a green or a bunker, never over it; the way round that was begun is kept.
        const want = heading(f.at, f.to), here = outside(f.at.x, f.at.z), ahead = (y: number) => { const n = (d: number) => ({ x: f.at.x + Math.sin(y) * d, z: f.at.z - Math.cos(y) * d }), p = n(0.9), q = n(1.2), o = outside(q.x, q.z); return canStand(this.v, p.x, p.z) && this.dry(q.x, q.z) && this.dry(p.x, p.z) && (o > 0 || o > here + 0.3); };
        let off: number | undefined = ahead(want) ? 0 : undefined; if (off === undefined) for (const o of [0.35, 0.7, 1.1, 1.5, 1.9, 2.3]) { if (ahead(want + o * f.way)) { off = o * f.way; break; } if (o < 1.2 && ahead(want - o * f.way)) { off = -o * f.way; f.way = -f.way; break; } }
        if (off === undefined) f.stuck += dt * 3; else { yaw = want + off; go = Math.min(left > 25 ? 3 : f.pace * 1.15, 0.5 + left); if (off) f.stuck += dt * 0.12; else f.stuck = Math.max(0, f.stuck - dt * 0.05); }
      }
      const most = 3.6 * dt, by = clamp(turnTo(f.yaw, yaw) * (1 - Math.exp(-dt * 6)), -most, most); a.glance += (clamp(turnTo(f.yaw, go ? yaw : heading(f.at, s.eyes)), -1, 1) - a.glance) * (1 - Math.exp(-dt * 7)); if (Math.abs(turnTo(f.yaw, yaw)) > 0.22 || go) f.yaw += by;
      a.upward += ((s.ball == null || go ? 0 : clamp(Math.atan2(s.ball - this.v.height(f.at.x, f.at.z) - 1.6, Math.max(2, gap(f.at, s.eyes))), -0.25, 0.55)) - a.upward) * (1 - Math.exp(-dt * 7)); a.shuffle += ((go ? 0 : clamp(Math.abs(turnTo(f.yaw, yaw)) > 0.22 ? Math.abs(by) / Math.max(dt, 1e-3) / 1.2 : 0, 0, 1)) - a.shuffle) * (1 - Math.exp(-dt * 8));
      f.gait.speed += (go - f.gait.speed) * (1 - Math.exp(-dt * 5)); if (f.gait.speed < 0.03) f.gait.speed = 0; if (f.gait.speed && a.doing) a.perform(null); else if (!f.gait.speed && !a.doing) a.perform('idle');
      f.gait.stride += (f.gait.speed * dt * Math.PI) / (2 * strideLength(f.gait.speed)); { const x = f.at.x + Math.sin(f.yaw) * f.gait.speed * dt, z = f.at.z - Math.cos(f.yaw) * f.gait.speed * dt, o = outside(x, z); if ((this.dry(x, z) || !this.dry(f.at.x, f.at.z)) && (o > 0 || o >= outside(f.at.x, f.at.z))) { f.at.x = x; f.at.z = z; } }
      // A step aside for anybody, or any cart, that comes too close.
      for (const o of avoid) { const dx = f.at.x - o.x, dz = f.at.z - o.z, d = Math.hypot(dx, dz); if (d < 2.2 && d > 1e-3) { const k = Math.min(2.2 - d, 2.4 * dt) / d, x = f.at.x + dx * k, z = f.at.z + dz * k; if (canStand(this.v, x, z) && this.dry(x, z) && (outside(x, z) > 0 || outside(x, z) > outside(f.at.x, f.at.z))) { f.at.x += dx * k; f.at.z += dz * k; } } }
      a.visible = far < 200; f.blob.visible = a.visible && far < 70 && a.fader.value > 0.9; if (!a.visible) return;
      const y = this.v.height(f.at.x, f.at.z); a.position.set(f.at.x, y, f.at.z); a.setGait(f.gait, f.yaw);
      if (f.blob.visible) { f.blob.position.set(f.at.x, y + 0.02, f.at.z); const dx = this.v.height(f.at.x + 0.4, f.at.z) - this.v.height(f.at.x - 0.4, f.at.z), dz = this.v.height(f.at.x, f.at.z + 0.4) - this.v.height(f.at.x, f.at.z - 0.4); f.blob.rotation.set(-Math.atan(dz / 0.8), 0, Math.atan(dx / 0.8)); }
      const every = this.light ? (far < 12 ? 1 : far < 35 ? 2 : 5) : far < 25 ? 1 : far < 70 ? 2 : 4; if ((this.frame + i) % every === 0) a.update(Math.min(dt * every, 0.1), cam);
    });
  }
  /** For the tests. */ get people() { return this.fans.map((f) => ({ x: f.at.x, z: f.at.z, to: f.to, hidden: f.hidden, act: f.a.doing?.act ?? null, speed: f.gait.speed, yaw: f.yaw + f.a.glance })); }
  dispose(): void { this.group.removeFromParent(); for (const f of this.fans) f.a.dispose(); this.patch.dispose(); this.dark.dispose(); }
}
