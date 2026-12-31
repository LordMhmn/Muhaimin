import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { dozing } from '../still';
import { clamp } from '../../../shared/math';
import { houseAt } from '../../../shared/houses';
import { CLUBHOUSE, TEE_WIDTH, courseOf } from '../../../shared/course';
import type { PlayerState } from '../../../shared/protocol';
import type { Venue } from '../../../shared/venue';
import { canStand } from '../../../shared/walk';
import { GRADING } from './Light';
import { Avatar, strideLength, type Act, type Gait, type Uniform } from '../Avatar';
import { dressed } from '../../../shared/wardrobe';
import { Sculpt, clothMaterial, loft, type RGB } from '../body';
import type { GameAudio } from '../sound/Audio';

type Job = 'rake' | 'sweep' | 'trim' | 'water' | 'mow' | 'idle';
/** `yaw` like a walker's: radians clockwise from down-range. `to` is the other end of a mowing run. */
interface Post { job: Job; x: number; z: number; yaw: number; to?: { x: number; z: number }; her?: boolean }
interface Worker { post: Post; a: Avatar; yaw: number; gait: Gait; at: { x: number; z: number }; way: 1 | -1; mood: 'work' | 'look' | 'clap'; left: number; rest: number; greeted: boolean; far: boolean; /** Who they are turning to. */ who: (() => Spot) | null; /** Squarely facing them, so the wave or the clapping can start; back at it once the job is under way. */ set: boolean; /** The look comes with a wave. */ wave: boolean; /** Seconds spent turning. */ turning: number; /** Which way a mower was left standing. */ parked: number; /** Where they stand while a ball beside their work is played, and the ball. */ off: { x: number; z: number; ball: Spot; there: boolean; back: boolean; wait: number; slow: number } | null }
interface Spot { x: number; z: number }
/** Metres of room left round a ball that somebody is about to play, and how briskly they get out of the way. */
const ROOM = 10, BRISK = 1.5;

const STEEL: RGB = [0.35, 0.36, 0.38], WOOD: RGB = [0.42, 0.27, 0.13], GREEN: RGB = [0.03, 0.17, 0.09], DARK: RGB = [0.03, 0.03, 0.035], YELLOW: RGB = [0.75, 0.5, 0.05];
const pole = (len: number, r: number, c: RGB, s = new Sculpt()) => s.add(new THREE.CylinderGeometry(r, r, len, 8), c, [0, -len / 2, 0]);
/** The tool for each job, hanging from its top end. */
function tool(job: Job): THREE.BufferGeometry | null {
  if (job === 'rake') { const s = pole(1.72, 0.014, WOOD).add(new THREE.BoxGeometry(0.04, 0.05, 0.62), GREEN, [0, -1.72, 0]); for (let i = 0; i < 13; i++) s.add(new THREE.BoxGeometry(0.014, 0.09, 0.012), GREEN, [-0.01, -1.78, (i - 6) * 0.046]); return s.geometry(); }
  if (job === 'sweep') return pole(1.2, 0.013, WOOD).add(new THREE.BoxGeometry(0.05, 0.05, 0.3), GREEN, [0, -1.2, 0]).add(loft([[-1.21, 0.02, 0.14], [-1.36, 0.045, 0.18]], 12), [0.5, 0.36, 0.13]).geometry();
  if (job === 'trim') { const s = new Sculpt(); for (const k of [-1, 1]) s.add(new THREE.CylinderGeometry(0.013, 0.013, 0.26, 8), [0.5, 0.05, 0.03], [0, -0.02, k * 0.09], [k * 0.62, 0, 0]).add(new THREE.BoxGeometry(0.006, 0.34, 0.035), STEEL, [k * 0.004, -0.3, k * -0.018], [k * 0.1, 0, 0]); return s.geometry(); }
  if (job === 'water') return new Sculpt().add(new THREE.CylinderGeometry(0.018, 0.022, 0.2, 10), YELLOW, [0, -0.08, 0]).add(new THREE.CylinderGeometry(0.032, 0.02, 0.07, 12), DARK, [0, -0.2, 0]).geometry();
  if (job === 'mow') {
    // A walking greens mower, standing ahead of whoever pushes it: catcher, drum, reel, engine and handles.
    const s = new Sculpt(), slab = (w: number, h: number, d: number, r = 0.02) => new RoundedBoxGeometry(w, h, d, 3, r), flat = (pts: [number, number][], deep: number, bevel: number) => { const h = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))); return new THREE.ExtrudeGeometry(h, { depth: deep - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, steps: 1 }).translate(0, 0, bevel - deep / 2); };
    const across = (r: number, len: number, n = 24) => new THREE.CylinderGeometry(r, r, len, n).rotateX(Math.PI / 2), DEEP: RGB = [0.012, 0.08, 0.042], CUT: RGB = [0.12, 0.27, 0.05];
    // The catcher hangs in front, wider at its lip, with a morning's clippings in it.
    s.add(flat([[1.12, 0.17], [1.38, 0.19], [1.47, 0.4], [1.08, 0.4]], 0.6, 0.018), GREEN).add(slab(0.44, 0.035, 0.645, 0.015), DEEP, [1.275, 0.415, 0]).add(new THREE.SphereGeometry(0.2, 22, 8, 0, Math.PI * 2, 0, Math.PI / 2), CUT, [1.275, 0.428, 0], [0, 0, 0], [0.9, 0.22, 1.4]);
    // Frame plates, the drum it runs on, the reel between them and a small front roller.
    for (const k of [-1, 1]) s.add(flat([[0.86, 0.1], [1.2, 0.05], [1.22, 0.12], [1.08, 0.24], [0.98, 0.34], [0.86, 0.3]], 0.024, 0.006), DEEP, [0, 0, k * 0.325]).add(across(0.032, 0.02), STEEL, [0.95, 0.13, k * 0.342]).add(across(0.02, 0.02), STEEL, [1.17, 0.085, k * 0.342]);
    s.add(across(0.128, 0.62, 32), STEEL, [0.95, 0.13, 0]).add(across(0.045, 0.62), DARK, [1.18, 0.05, 0]); for (const k of [-0.2, 0, 0.2]) s.add(across(0.1295, 0.008, 32), DARK, [0.95, 0.13, k]); for (let i = 0; i < 7; i++) s.add(new THREE.BoxGeometry(0.008, 0.05, 0.6), STEEL, [1.11 + Math.cos(i * 0.9) * 0.035, 0.11 + Math.sin(i * 0.9) * 0.035, 0], [0, 0, i * 0.9 + 1.57]);
    // The engine: finned block, starter housing, exhaust, and a yellow tank with its cap.
    s.add(slab(0.34, 0.03, 0.62, 0.012), DEEP, [0.96, 0.32, 0]).add(slab(0.24, 0.17, 0.25, 0.03), DARK, [0.96, 0.415, -0.02]); for (let i = 0; i < 5; i++) s.add(slab(0.258, 0.008, 0.268, 0.003), [0.1, 0.1, 0.105], [0.96, 0.375 + i * 0.024, -0.02]);
    s.add(across(0.085, 0.05, 28), [0.05, 0.05, 0.055], [0.96, 0.43, 0.13]).add(across(0.05, 0.02, 24), STEEL, [0.96, 0.43, 0.16]).add(slab(0.09, 0.08, 0.1, 0.02), STEEL, [0.99, 0.41, -0.18]).add(slab(0.21, 0.095, 0.24, 0.04), YELLOW, [0.95, 0.54, -0.01]).add(new THREE.CylinderGeometry(0.026, 0.026, 0.026, 18), DARK, [0.95, 0.595, 0.03]);
    // Handles joined by two bars, with the throttle on the right one.
    s.add(across(0.012, 0.4, 10), DARK, [0.52, 0.838, 0]).add(across(0.012, 0.4, 10), DARK, [0.82, 0.497, 0]).add(slab(0.05, 0.02, 0.03, 0.006), STEEL, [0.45, 0.93, 0.2], [0, 0, -0.85]).add(new THREE.SphereGeometry(0.013, 10, 8), [0.5, 0.05, 0.03], [0.44, 0.96, 0.2]);
    for (const k of [-1, 1]) s.add(new THREE.CylinderGeometry(0.013, 0.013, 0.86, 8), DARK, [0.66, 0.68, k * 0.2], [0, 0, 0.72]).add(new THREE.CylinderGeometry(0.018, 0.018, 0.13, 8), [0.05, 0.05, 0.05], [0.4, 0.99, k * 0.2], [0, 0, 1.2]);
    return s.geometry();
  }
  return null;
}
/** Greenkeepers in khaki with a neck cloth on the hat, gardeners in aprons under wide straw, and the clubhouse in white and green. */
const FIELD = { shirt: '#b9a57c', trousers: '#4b4f3c', cap: '#c9b78d', top: 'longpolo', bottom: 'trousers' } as const, GARDEN = { shirt: '#5f8f6d', trousers: '#6b5a41', cap: '#dcc188', top: 'longpolo', bottom: 'trousers' } as const, HOUSE = { shirt: '#f4f2ea', trousers: '#23272b', cap: '#f4f2ea', top: 'longpolo', bottom: 'trousers' } as const;
const UNIFORMS: Record<Job, [Uniform, typeof FIELD | typeof GARDEN | typeof HOUSE]> = {
  rake: [{ hat: 'field', over: 'pockets' }, FIELD], mow: [{ hat: 'field', over: 'pockets', bright: true }, FIELD], water: [{ hat: 'field', over: 'pockets' }, FIELD],
  trim: [{ hat: 'garden', over: 'apron' }, GARDEN], sweep: [{ hat: 'club', over: 'waistcoat' }, HOUSE], idle: [{ hat: 'club', over: 'waistcoat' }, HOUSE],
};
/** Metres kept clear of anyone at work: closer than this and they stand and wait. */
export const KEEP_CLEAR = 10;
const heading = (from: { x: number; z: number }, to: { x: number; z: number }) => Math.atan2(to.x - from.x, from.z - to.z);
const near = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Who works where. The same people at the same posts for everyone. */
export function posts(v: Venue): Post[] {
  if (v.id === 'range') return [{ job: 'sweep', x: -17.5, z: 13, yaw: 2.6 }, { job: 'trim', x: 25.1, z: 4.4, yaw: 1.5, her: true }, { job: 'rake', x: -36.3, z: 9.2, yaw: 0.4 }, { job: 'mow', x: -30, z: -58, yaw: 0, to: { x: 28, z: -61 } }].map((p) => p as Post);
  const { HOLES, SANDS, onHole, pathSdf, placeOn } = courseOf(v.site ?? 0), spot = (h: number, a: number, s: number) => { const p = onHole(h, a, s); return { x: p.x, z: -p.d }; }, list: Post[] = [];
  const add = (job: Job, at: { x: number; z: number }, look: { x: number; z: number }, her = false, to?: { x: number; z: number }) => list.push({ job, ...at, yaw: heading(at, look), her, to });
  for (const at of [0, 4, 8]) { const h = !v.site || SANDS.some((o) => o.hole === at) ? at : SANDS.find((o) => o.hole > at)!.hole /* a hole with no sand on it needs no raking */, own = v.site ? SANDS.filter((o) => o.hole === h).map((o) => ({ ...placeOn(h, o.x, -o.d), rx: o.rx, rd: o.rd })) : HOLES[h].bunkers, b = own.filter((o) => o.a > HOLES[h].length - 40).sort((p, q) => q.rx * q.rd - p.rx * p.rd)[0] ?? own[0]; add('rake', spot(h, b.a - 0.6, b.s), spot(h, b.a + 4, b.s), at === 4); }
  for (const [h, a, b, s] of [[1, 120, 172, 1], [5, 30, 62, -1], [6, 205, 250, 1]] as const) { const half = (HOLES[h].fairway?.[1] ?? 9) - 2.5; add('mow', spot(h, a, s * half), spot(h, b, s * half), false, spot(h, b, s * half)); }
  for (const h of [0, 3, 7]) add('trim', spot(h, -6.2, -(TEE_WIDTH + 1.4)), spot(h, -6.5, -(TEE_WIDTH + 3.6)), h !== 3);
  add('water', spot(2, HOLES[2].length + 11, -7), spot(2, HOLES[2].length, 0)); add('water', spot(7, HOLES[7].length + 10, 8), spot(7, HOLES[7].length, 0), true);
  // One on the path by the clubhouse, one seeing players off the last green.
  { const own = houseAt(v.site ?? 0), hq = v.site ? { x: own.x, d: -own.z } : CLUBHOUSE; let best = { x: hq.x, z: -hq.d }, d = 1e9; for (let i = 0; i < 1200; i++) { const a = i * 2.4, r = 20 + (i < 400 ? i % 20 : (i % 40) /* a house set well back from its path */), x = hq.x + Math.cos(a) * r, dd = hq.d + Math.sin(a) * r, k = Math.abs(pathSdf(x, dd) - 0.4) + r * 0.01; if (k < d && v.surface(x, -dd) !== 'water') { d = k; best = { x, z: -dd }; } } add('sweep', best, { x: hq.x, z: -hq.d }, true); }
  add('idle', spot(8, HOLES[8].length + 7, -HOLES[8].green.rx - 3.5), spot(8, HOLES[8].length - 40, 0));
  return list;
}

/** The people who look after the course. They get on with their work, stop while someone is near, walk clear of a ball that lands beside them, and clap a good shot. */
export class Staff {
  readonly group = new THREE.Group(); private crew: Worker[]; private mat = clothMaterial(); private jet: THREE.Points | null = null; private jetT = { value: 0 }; private guest: Spot = { x: 1e6, z: 1e6 }; private mine = () => this.guest;
  constructor(private v: Venue, shadows: boolean, private audio: GameAudio) {
    const shapes = new Map<Job, THREE.BufferGeometry | null>();
    this.crew = posts(v).map((post, i) => {
      const [kit, clothes] = UNIFORMS[post.job], her = !!post.her;
      const look = { id: `staff${i}`, name: 'Course staff', club: '7I', outfit: dressed({ figure: her ? 'female' : 'male', ...clothes, skin: ['#c98f62', '#a9714a', '#d9a577', '#8d5a3a'][i % 4], hair: '#1b1512', hairstyle: her ? (['ponytail', 'bun', 'braid'] as const)[i % 3] : (['short', 'buzz'] as const)[i % 2], glasses: 'none', face: 'smile' }) } as unknown as PlayerState;
      const a = new Avatar(look, shadows, false, kit); a.nameless = true; if (!shapes.has(post.job)) shapes.set(post.job, tool(post.job)); const g = shapes.get(post.job);
      if (g) { const m = new THREE.Mesh(g, this.mat); m.castShadow = shadows; m.receiveShadow = true; g.computeBoundingBox(); m.userData.length = -g.boundingBox!.min.y; a.hold(m, post.job === 'mow'); } else a.hold(new THREE.Object3D());
      a.onBeat = (act) => { const w = this.crew[i]; if (w.far) return; if (act === 'rake') audio.play('rake', { at: w.at, gain: 0.5, carry: 6, reach: 20, air: 0 }); else if (act === 'sweep') audio.play('rake', { at: w.at, gain: 0.45, rate: 1.4, carry: 6, reach: 20, air: 0 }); else if (act === 'trim') audio.play('snip', { at: w.at, gain: 0.4, carry: 6, reach: 20, air: 0 }); };
      a.perform(post.job); this.group.add(dozing(a)); return { post, a, yaw: post.yaw, gait: { speed: 0, stride: i * 1.7, lift: 0 }, at: { x: post.x, z: post.z }, way: 1 as const, mood: 'work' as const, left: 0, rest: 2 + i, greeted: false, far: true, who: null, set: true, wave: false, turning: 0, parked: post.yaw, off: null };
    });
    if (this.crew.some((w) => w.post.job === 'water')) {
      const n = 110, seed = new Float32Array(n * 3); for (let i = 0; i < seed.length; i++) seed[i] = Math.random(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(seed, 3));
      this.jet = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...GRADING, t: this.jetT }, vertexShader: 'uniform float t; varying float a; void main(){ float u=fract(position.x+t*1.15); vec3 p=vec3(u*(4.6+position.y*.9), u*(1.5-3.1*u)-(u*u*.05), (position.z-.5)*u*1.3); p.y+=(position.y-.5)*u*.4; vec4 v=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; gl_PointSize=clamp(26./-v.z,1.5,9.); a=(1.-u*.6)*.6; }', fragmentShader: 'varying float a; void main(){ vec2 q=gl_PointCoord-.5; if(dot(q,q)>.25) discard; gl_FragColor=vec4(.82,.93,.97,a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); this.jet.frustumCulled = false; this.group.add(this.jet);
    }
  }
  /** Stop work and turn to somebody. Whatever comes next waits until they are face to face. */
  private turn(w: Worker, mood: 'look' | 'clap', left: number, who: () => Spot): void { w.mood = mood; w.left = left; w.who = who; if (w.a.doing?.act === w.post.job && w.post.job !== 'idle') w.parked = w.yaw; w.set = false; w.turning = 0; w.a.perform('idle'); }
  /** A shot worth clapping, played from or finishing at `x, z`. They clap whoever hit it. Returns how many clapped. */
  admire(x: number, z: number, who: () => Spot, within = 55): number { let n = 0; for (const w of this.crew) if (!w.far && w.mood !== 'clap' && Math.hypot(w.at.x - x, w.at.z - z) < within) { this.turn(w, 'clap', 2.7, who); w.wave = false; w.rest = 6; n++; } return n; }
  /** The nearest place to stand out of the way of a ball: beside or behind whoever plays it, on ground they can walk to. */
  private clear(w: Worker, ball: Spot & { yaw?: number }): { x: number; z: number } | null {
    const v = this.v, own = heading(ball, w.at), aim = ball.yaw; let best: Spot | null = null, worth = Infinity;
    for (const r of [ROOM + 1.5, ROOM + 4]) for (let k = 0; k < 24; k++) {
      const a = own + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.262, x = ball.x + Math.sin(a) * r, z = ball.z - Math.cos(a) * r; if ((aim !== undefined && Math.abs(near(aim, a)) < 1) || v.surface(x, z) === 'green' || v.bunkerSdf(x, -z) < 0.5) continue;
      let ok = true; for (let i = 1; i <= 6 && ok; i++) ok = canStand(v, w.at.x + ((x - w.at.x) * i) / 6, w.at.z + ((z - w.at.z) * i) / 6); if (!ok) continue;
      const far = Math.hypot(x - w.at.x, z - w.at.z); if (far < worth) { worth = far; best = { x, z }; }
    }
    return best;
  }
  private stroll(w: Worker, to: Spot, near: number): { yaw: number; go: number; there: boolean } { const d = Math.hypot(to.x - w.at.x, to.z - w.at.z); return { yaw: heading(w.at, to), go: d < near ? 0 : Math.min(BRISK, 0.5 + d), there: d < near }; }
  private settle(w: Worker, dt: number, cam: THREE.PerspectiveCamera): void {
    const { a, at } = w; const y = this.v.height(at.x, at.z); a.position.set(at.x, Math.max(y, (y + this.v.height(at.x + Math.sin(w.yaw) * 0.3, at.z - Math.cos(w.yaw) * 0.3)) / 2), at.z); if (w.post.job === 'rake') a.ahead = this.v.height(at.x + Math.sin(w.yaw) * 1.45, at.z - Math.cos(w.yaw) * 1.45) - a.position.y; a.setGait(w.gait, w.yaw); a.update(Math.min(dt, 0.1), cam);
  }
  /** Room for somebody to walk by: how far to step aside. */
  bump(x: number, z: number): { x: number; z: number } | null { for (const w of this.crew) { const dx = x - w.at.x, dz = z - w.at.z, d = Math.hypot(dx, dz); if (d < 0.6 && d > 1e-3) return { x: (dx / d) * (0.6 - d), z: (dz / d) * (0.6 - d) }; } return null; }
  /** `who` is everybody there is to notice; `me` whoever is at this screen, who gets the greeting. */
  update(dt: number, cam: THREE.PerspectiveCamera, me: { x: number; z: number }, who: { x: number; z: number }[], /** Balls lying where they will be played from, and which way. */ balls: (Spot & { yaw?: number })[] = []): void {
    this.jetT.value += dt; let hose: Worker | null = null;
    for (const w of this.crew) {
      const { a, post, at } = w, dist = Math.hypot(at.x - cam.position.x, at.z - cam.position.z); w.far = dist > 170; a.visible = !w.far; if (w.far) continue;
      // Whoever is at this screen comes first, then the nearest of the others.
      let guest: (() => Spot) | null = null, close = w.mood === 'work' ? KEEP_CLEAR : KEEP_CLEAR + 1.5; if (Math.hypot(me.x - at.x, me.z - at.z) < close) guest = this.mine; else for (const p of who) { const d = Math.hypot(p.x - at.x, p.z - at.z); if (d < close) { close = d; guest = () => p; } }
      this.guest = me; if (!guest) w.greeted = false; w.rest -= dt; const busy = w.mood === 'work' && w.set;
      // Work stops for as long as anyone is close by, so nobody plays or walks past a moving rake. The first time comes with a wave.
      if (busy && guest) { w.wave = !w.greeted && w.rest < 0; w.greeted = true; this.turn(w, 'look', 1.6, guest); }
      else if (guest && w.mood === 'look') { w.left = 1.6; w.who = guest; if (w.set && w.wave && !a.doing) w.wave = false; }
      else if (guest && w.mood === 'clap' && w.set && w.left - dt < 0) { w.wave = false; this.turn(w, 'look', 1.6, guest); }
      else if (w.mood !== 'work' && w.set && (w.left -= dt) < 0) { w.mood = 'work'; w.set = false; w.turning = 0; w.who = null; w.rest = 7; a.perform('idle'); }
      // A ball too close to where they work: they walk clear of it, watch it being played, and come back.
      const beside = balls.find((b) => Math.hypot(b.x - at.x, b.z - at.z) < ROOM || (w.off && Math.hypot(b.x - post.x, b.z - post.z) < ROOM + 1));
      if (beside && (!w.off || w.off.back) && w.mood !== 'clap') { const to = this.clear(w, beside); if (to) { w.off = { ...to, ball: beside, there: false, back: false, wait: 1.4, slow: 0 }; w.mood = 'look'; w.who = null; w.set = true; w.wave = false; a.perform('idle'); } }
      if (w.off) {
        const o = w.off; if (beside) { o.ball = beside; o.wait = 1.4; } else if (!o.back && (o.wait -= dt) < 0) { o.back = true; o.there = false; }
        const s = o.there ? { yaw: heading(at, o.ball), go: 0, there: true } : this.stroll(w, o.back ? post : o, 0.35); w.mood = 'look'; w.left = 1; w.who = null; w.set = true; if (s.go && a.doing?.act !== 'idle') a.perform('idle');
        if (s.there && !o.there) { o.there = true; if (o.back) { w.off = null; w.mood = 'work'; w.set = false; w.turning = 0; w.rest = 4; w.way = 1; } }
        const by = clamp(near(w.yaw, s.yaw) * (1 - Math.exp(-dt * 6)), -3.4 * dt, 3.4 * dt), turned = Math.abs(near(w.yaw, s.yaw)) < 0.7; w.yaw += by; a.glance += (0 - a.glance) * (1 - Math.exp(-dt * 8)); a.shuffle += ((s.go ? 0 : clamp(Math.abs(by) / Math.max(dt, 1e-3) / 1.2, 0, 1)) - a.shuffle) * (1 - Math.exp(-dt * 8)); if (post.job === 'mow') a.parted = 0;
        w.gait.speed += ((turned ? s.go : 0.1) * (s.go ? 1 : 0) - w.gait.speed) * (1 - Math.exp(-dt * 5)); if (w.gait.speed < 0.03) w.gait.speed = 0; w.gait.stride += (w.gait.speed * dt * Math.PI) / (2 * strideLength(w.gait.speed)); const nx = at.x + Math.sin(w.yaw) * w.gait.speed * dt, nz = at.z - Math.cos(w.yaw) * w.gait.speed * dt;
        if (canStand(this.v, nx, nz)) { at.x = nx; at.z = nz; } else if ((o.slow += dt) > 4) { if (o.back) { at.x = post.x; at.z = post.z; } else o.there = true; o.slow = 0; }
        this.settle(w, dt, cam); continue;
      }
      const face = w.who ? heading(at, w.who()) : null, mower = post.job === 'mow'; let yaw = face ?? (w.set ? post.yaw : mower ? w.parked : post.yaw), go = 0;
      if (!w.set) {
        w.turning += dt; const off = Math.abs(near(w.yaw, yaw));
        if (off < (face === null ? 0.06 : 0.25) || w.turning > 4) { w.set = true; if (w.mood === 'work') a.perform(post.job); else if (w.mood === 'clap') { a.perform('clap'); this.audio.applaud(at, 1, w.left - 0.4, 0.17, 24); } else if (w.wave) a.perform('wave'); }
      }
      if (w.mood !== 'work' && !a.doing) a.perform('idle');
      if (post.to && w.mood === 'work' && w.set) { const end = w.way > 0 ? post.to : post, d = Math.hypot(end.x - at.x, end.z - at.z); if (d < 0.4) w.way = w.way > 0 ? -1 : 1; yaw = heading(at, end); go = Math.abs(near(w.yaw, yaw)) < 0.5 ? 0.85 : 0.12; }
      // Eyes first, then the whole body comes round after them, stepping on the spot, and keeps following.
      const working = w.mood === 'work' && w.set, glance = face === null ? 0 : clamp(near(w.yaw, face), -1.1, 1.1), most = (working ? 1.6 : 3.4) * dt, by = clamp(near(w.yaw, yaw) * (1 - Math.exp(-dt * (working && mower ? 1.6 : 5))), -most, most);
      a.glance += (glance - a.glance) * (1 - Math.exp(-dt * 8)); w.yaw += by; a.shuffle += ((working ? 0 : clamp(Math.abs(by) / Math.max(dt, 1e-3) / 1.2, 0, 1)) - a.shuffle) * (1 - Math.exp(-dt * 8)); if (mower) a.parted = working ? 0 : near(w.parked, w.yaw);
      w.gait.speed += (go - w.gait.speed) * (1 - Math.exp(-dt * 4)); if (w.gait.speed < 0.03) w.gait.speed = 0; w.gait.stride += (w.gait.speed * dt * Math.PI) / (2 * strideLength(w.gait.speed)); at.x += Math.sin(w.yaw) * w.gait.speed * dt; at.z -= Math.cos(w.yaw) * w.gait.speed * dt;
      this.settle(w, dt, cam);
      if (post.job === 'water' && w.mood === 'work' && w.set) hose = w;
    }
    if (this.jet) { this.jet.visible = !!hose; if (hose) { const s = Math.sin((hose.a.doing?.t ?? 0) * 0.8); this.jet.position.set(hose.at.x + Math.sin(hose.yaw) * 0.6, hose.a.position.y + 0.98, hose.at.z - Math.cos(hose.yaw) * 0.6); this.jet.rotation.y = Math.PI / 2 - hose.yaw - 0.42 * s; } }
  }
  /** For the tests. */ get people() { return this.crew.map((w) => ({ job: w.post.job, x: w.at.x, z: w.at.z, mood: w.mood, act: w.a.doing?.act ?? null as Act | null, far: w.far, glance: w.a.glance, yaw: w.yaw, set: w.set, off: w.off ? (w.off.back ? 'back' : w.off.there ? 'waiting' : 'going') : null })); }
  dispose(): void { const g = new Set<THREE.BufferGeometry>(); this.group.traverse((o) => { if (o instanceof THREE.Mesh && o.material === this.mat) g.add(o.geometry); }); for (const w of this.crew) w.a.dispose(); for (const k of g) k.dispose(); this.mat.dispose(); }
}
