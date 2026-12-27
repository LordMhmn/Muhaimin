import * as THREE from 'three';
import { clamp } from '../../../shared/math';
import { CLUBHOUSE, HOLES, TEE_WIDTH, onHole, pathSdf } from '../../../shared/course';
import type { PlayerState } from '../../../shared/protocol';
import type { Venue } from '../../../shared/venue';
import { Avatar, strideLength, type Act, type Gait } from '../Avatar';
import { Sculpt, clothMaterial, loft, type RGB } from '../body';
import type { GameAudio } from '../sound/Audio';

type Job = 'rake' | 'sweep' | 'trim' | 'water' | 'mow' | 'idle';
/** `yaw` like a walker's: radians clockwise from down-range. `to` is the other end of a mowing run. */
interface Post { job: Job; x: number; z: number; yaw: number; to?: { x: number; z: number }; her?: boolean }
interface Worker { post: Post; a: Avatar; yaw: number; gait: Gait; at: { x: number; z: number }; way: 1 | -1; mood: 'work' | 'look' | 'clap'; left: number; rest: number; greeted: boolean; far: boolean }

const STEEL: RGB = [0.35, 0.36, 0.38], WOOD: RGB = [0.42, 0.27, 0.13], GREEN: RGB = [0.03, 0.17, 0.09], DARK: RGB = [0.03, 0.03, 0.035], YELLOW: RGB = [0.75, 0.5, 0.05];
const pole = (len: number, r: number, c: RGB, s = new Sculpt()) => s.add(new THREE.CylinderGeometry(r, r, len, 8), c, [0, -len / 2, 0]);
/** The tool for each job, hanging from its top end. */
function tool(job: Job): THREE.BufferGeometry | null {
  if (job === 'rake') { const s = pole(1.72, 0.014, WOOD).add(new THREE.BoxGeometry(0.04, 0.05, 0.62), GREEN, [0, -1.72, 0]); for (let i = 0; i < 13; i++) s.add(new THREE.BoxGeometry(0.014, 0.09, 0.012), GREEN, [-0.01, -1.78, (i - 6) * 0.046]); return s.geometry(); }
  if (job === 'sweep') return pole(1.2, 0.013, WOOD).add(new THREE.BoxGeometry(0.05, 0.05, 0.3), GREEN, [0, -1.2, 0]).add(loft([[-1.21, 0.02, 0.14], [-1.36, 0.045, 0.18]], 12), [0.5, 0.36, 0.13]).geometry();
  if (job === 'trim') { const s = new Sculpt(); for (const k of [-1, 1]) s.add(new THREE.CylinderGeometry(0.013, 0.013, 0.26, 8), [0.5, 0.05, 0.03], [0, -0.02, k * 0.09], [k * 0.62, 0, 0]).add(new THREE.BoxGeometry(0.006, 0.34, 0.035), STEEL, [k * 0.004, -0.3, k * -0.018], [k * 0.1, 0, 0]); return s.geometry(); }
  if (job === 'water') return new Sculpt().add(new THREE.CylinderGeometry(0.018, 0.022, 0.2, 10), YELLOW, [0, -0.08, 0]).add(new THREE.CylinderGeometry(0.032, 0.02, 0.07, 12), DARK, [0, -0.2, 0]).geometry();
  if (job === 'mow') {
    // A walking greens mower, standing ahead of whoever pushes it: grass box, drum, engine and handles.
    const s = new Sculpt().add(new THREE.BoxGeometry(0.42, 0.26, 0.66), GREEN, [1.28, 0.27, 0], [0, 0, 0.12]).add(new THREE.CylinderGeometry(0.13, 0.13, 0.6, 20), STEEL, [0.95, 0.13, 0], [Math.PI / 2, 0, 0]).add(new THREE.CylinderGeometry(0.07, 0.07, 0.6, 14), DARK, [1.16, 0.07, 0], [Math.PI / 2, 0, 0]).add(new THREE.BoxGeometry(0.3, 0.22, 0.32), DARK, [0.95, 0.4, 0]).add(new THREE.BoxGeometry(0.18, 0.08, 0.22), YELLOW, [0.95, 0.55, 0]);
    for (const k of [-1, 1]) s.add(new THREE.CylinderGeometry(0.013, 0.013, 0.86, 8), DARK, [0.66, 0.68, k * 0.2], [0, 0, 0.72]).add(new THREE.CylinderGeometry(0.018, 0.018, 0.13, 8), [0.05, 0.05, 0.05], [0.4, 0.99, k * 0.2], [0, 0, 1.2]);
    return s.geometry();
  }
  return null;
}
const heading = (from: { x: number; z: number }, to: { x: number; z: number }) => Math.atan2(to.x - from.x, from.z - to.z);
const near = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Who works where. The same people at the same posts for everyone. */
export function posts(v: Venue): Post[] {
  if (v.id === 'range') return [{ job: 'sweep', x: -15.5, z: 6.4, yaw: 2.6 }, { job: 'trim', x: 17.2, z: 5.4, yaw: 1.5, her: true }, { job: 'mow', x: -30, z: -58, yaw: 0, to: { x: 28, z: -61 } }].map((p) => p as Post);
  const spot = (h: number, a: number, s: number) => { const p = onHole(h, a, s); return { x: p.x, z: -p.d }; }, list: Post[] = [];
  const add = (job: Job, at: { x: number; z: number }, look: { x: number; z: number }, her = false, to?: { x: number; z: number }) => list.push({ job, ...at, yaw: heading(at, look), her, to });
  for (const h of [0, 4, 8]) { const b = HOLES[h].bunkers.filter((o) => o.a > HOLES[h].length - 40).sort((p, q) => q.rx * q.rd - p.rx * p.rd)[0] ?? HOLES[h].bunkers[0]; add('rake', spot(h, b.a - 0.6, b.s), spot(h, b.a + 4, b.s), h === 4); }
  for (const [h, a, b, s] of [[1, 120, 172, 1], [5, 30, 62, -1], [6, 205, 250, 1]] as const) { const half = (HOLES[h].fairway?.[1] ?? 9) - 2.5; add('mow', spot(h, a, s * half), spot(h, b, s * half), false, spot(h, b, s * half)); }
  for (const h of [0, 3, 7]) add('trim', spot(h, -6.2, -(TEE_WIDTH + 1.4)), spot(h, -6.5, -(TEE_WIDTH + 3.6)), h !== 3);
  add('water', spot(2, HOLES[2].length + 11, -7), spot(2, HOLES[2].length, 0)); add('water', spot(7, HOLES[7].length + 10, 8), spot(7, HOLES[7].length, 0), true);
  // One on the path by the clubhouse, one seeing players off the last green.
  { let best = { x: CLUBHOUSE.x, z: -CLUBHOUSE.d }, d = 1e9; for (let i = 0; i < 400; i++) { const a = i * 2.4, r = 20 + (i % 20), x = CLUBHOUSE.x + Math.cos(a) * r, dd = CLUBHOUSE.d + Math.sin(a) * r, k = Math.abs(pathSdf(x, dd) - 0.4) + r * 0.01; if (k < d && v.surface(x, -dd) !== 'water') { d = k; best = { x, z: -dd }; } } add('sweep', best, { x: CLUBHOUSE.x, z: -CLUBHOUSE.d }, true); }
  add('idle', spot(8, HOLES[8].length + 7, -HOLES[8].green.rx - 3.5), spot(8, HOLES[8].length - 40, 0));
  return list;
}

/** The people who look after the course. They get on with their work, look up when someone comes by, and clap a good shot. */
export class Staff {
  readonly group = new THREE.Group(); private crew: Worker[]; private mat = clothMaterial(); private jet: THREE.Points | null = null; private jetT = { value: 0 };
  constructor(private v: Venue, shadows: boolean, private audio: GameAudio) {
    const shapes = new Map<Job, THREE.BufferGeometry | null>();
    this.crew = posts(v).map((post, i) => {
      const look = { id: `staff${i}`, name: 'Course staff', club: '7I', outfit: { figure: post.her ? 'female' : 'male', shirt: '#2f6b4a', trousers: post.her ? '#3a3f3c' : '#b59f78', cap: '#e9dfc6', skin: ['#c98f62', '#a9714a', '#d9a577', '#8d5a3a'][i % 4], hair: '#1b1512' } } as unknown as PlayerState;
      const a = new Avatar(look, shadows); a.nameless = true; if (!shapes.has(post.job)) shapes.set(post.job, tool(post.job)); const g = shapes.get(post.job);
      if (g) { const m = new THREE.Mesh(g, this.mat); m.castShadow = shadows; m.receiveShadow = true; g.computeBoundingBox(); m.userData.length = -g.boundingBox!.min.y; a.hold(m, post.job === 'mow'); } else a.hold(new THREE.Object3D());
      a.onBeat = (act) => { const w = this.crew[i]; if (w.far) return; if (act === 'rake') audio.play('rake', { at: w.at, gain: 0.5, carry: 7 }); else if (act === 'sweep') audio.play('rake', { at: w.at, gain: 0.45, rate: 1.4, carry: 7 }); else if (act === 'trim') audio.play('snip', { at: w.at, gain: 0.4, carry: 8 }); };
      a.perform(post.job); this.group.add(a); return { post, a, yaw: post.yaw, gait: { speed: 0, stride: i * 1.7, lift: 0 }, at: { x: post.x, z: post.z }, way: 1 as const, mood: 'work' as const, left: 0, rest: 2 + i, greeted: false, far: true };
    });
    if (this.crew.some((w) => w.post.job === 'water')) {
      const n = 110, seed = new Float32Array(n * 3); for (let i = 0; i < seed.length; i++) seed[i] = Math.random(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(seed, 3));
      this.jet = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: this.jetT }, vertexShader: 'uniform float t; varying float a; void main(){ float u=fract(position.x+t*1.15); vec3 p=vec3(u*(4.6+position.y*.9), u*(1.5-3.1*u)-(u*u*.05), (position.z-.5)*u*1.3); p.y+=(position.y-.5)*u*.4; vec4 v=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; gl_PointSize=clamp(26./-v.z,1.5,9.); a=(1.-u*.6)*.6; }', fragmentShader: 'varying float a; void main(){ vec2 q=gl_PointCoord-.5; if(dot(q,q)>.25) discard; gl_FragColor=vec4(.82,.93,.97,a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); this.jet.frustumCulled = false; this.group.add(this.jet);
    }
  }
  private sing(w: Worker, mood: Worker['mood'], left: number): void { w.mood = mood; w.left = left; w.a.perform(mood === 'clap' ? 'clap' : mood === 'work' ? w.post.job : 'idle'); if (mood === 'clap') this.audio.applaud(w.at, 1, left - 0.4, 0.75); }
  /** A shot worth clapping, seen from `x, z`. Returns how many clapped. */
  admire(x: number, z: number, within = 55): number { let n = 0; for (const w of this.crew) if (!w.far && w.mood !== 'clap' && Math.hypot(w.at.x - x, w.at.z - z) < within) { this.sing(w, 'clap', 2.7); w.rest = 6; n++; } return n; }
  /** Room for somebody to walk by: how far to step aside. */
  bump(x: number, z: number): { x: number; z: number } | null { for (const w of this.crew) { const dx = x - w.at.x, dz = z - w.at.z, d = Math.hypot(dx, dz); if (d < 0.6 && d > 1e-3) return { x: (dx / d) * (0.6 - d), z: (dz / d) * (0.6 - d) }; } return null; }
  /** `who` is everybody there is to notice; `me` whoever is at this screen, who gets the greeting. */
  update(dt: number, cam: THREE.PerspectiveCamera, me: { x: number; z: number }, who: { x: number; z: number }[]): void {
    this.jetT.value += dt; let hose: Worker | null = null;
    for (const w of this.crew) {
      const { a, post, at } = w, dist = Math.hypot(at.x - cam.position.x, at.z - cam.position.z); w.far = dist > 170; a.visible = !w.far; if (w.far) continue;
      let guest: { x: number; z: number } | null = null, close = 11; for (const p of [me, ...who]) { const d = Math.hypot(p.x - at.x, p.z - at.z); if (d < close) { close = d; guest = p; } }
      if (!guest) w.greeted = false; w.rest -= dt; w.left -= dt;
      if (w.mood === 'work' && guest && !w.greeted && w.rest < 0) { w.greeted = true; this.sing(w, 'look', 3.4); w.a.perform('wave'); }
      // Still there a good while later: another look up, without the wave.
      else if (w.mood === 'work' && guest && w.rest < -16) { this.sing(w, 'look', 2); w.rest = 0; }
      else if (w.mood !== 'work' && w.left < 0) { this.sing(w, 'work', 0); w.rest = 7; }
      if (w.mood === 'look' && !a.doing) a.perform('idle'); if (w.mood === 'clap' && !a.doing) a.perform('idle');
      const face = w.mood === 'work' ? null : heading(at, guest ?? me); let yaw = post.yaw, go = 0;
      if (post.to && w.mood === 'work') { const end = w.way > 0 ? post.to : post, d = Math.hypot(end.x - at.x, end.z - at.z); if (d < 0.4) w.way = w.way > 0 ? -1 : 1; yaw = heading(at, end); go = Math.abs(near(w.yaw, yaw)) < 0.5 ? 0.85 : 0.12; } else if (post.to) yaw = w.yaw;
      // Eyes first, then shoulders, and the feet only if it is behind them.
      let glance = 0; if (face !== null) { const off = near(yaw, face); if (post.to || Math.abs(off) > 1.15) { yaw = face; if (post.job === 'mow') { yaw = w.yaw; glance = clamp(near(w.yaw, face), -1.3, 1.3); } } else glance = off; }
      a.glance += (glance - a.glance) * (1 - Math.exp(-dt * 5)); w.yaw += near(w.yaw, yaw) * (1 - Math.exp(-dt * (post.job === 'mow' ? 1.6 : 4)));
      w.gait.speed += (go - w.gait.speed) * (1 - Math.exp(-dt * 4)); if (w.gait.speed < 0.03) w.gait.speed = 0; w.gait.stride += (w.gait.speed * dt * Math.PI) / (2 * strideLength(w.gait.speed)); at.x += Math.sin(w.yaw) * w.gait.speed * dt; at.z -= Math.cos(w.yaw) * w.gait.speed * dt;
      const y = this.v.height(at.x, at.z); a.position.set(at.x, Math.max(y, (y + this.v.height(at.x + Math.sin(w.yaw) * 0.3, at.z - Math.cos(w.yaw) * 0.3)) / 2), at.z); if (w.post.job === 'rake') a.ahead = this.v.height(at.x + Math.sin(w.yaw) * 1.45, at.z - Math.cos(w.yaw) * 1.45) - a.position.y; a.setGait(w.gait, w.yaw); a.update(Math.min(dt, 0.1), cam);
      if (post.job === 'water' && w.mood === 'work') hose = w;
    }
    if (this.jet) { this.jet.visible = !!hose; if (hose) { const s = Math.sin((hose.a.doing?.t ?? 0) * 0.8); this.jet.position.set(hose.at.x + Math.sin(hose.yaw) * 0.6, hose.a.position.y + 0.98, hose.at.z - Math.cos(hose.yaw) * 0.6); this.jet.rotation.y = Math.PI / 2 - hose.yaw - 0.42 * s; } }
  }
  /** For the tests. */ get people() { return this.crew.map((w) => ({ job: w.post.job, x: w.at.x, z: w.at.z, mood: w.mood, act: w.a.doing?.act ?? null as Act | null, far: w.far, glance: w.a.glance })); }
  dispose(): void { const g = new Set<THREE.BufferGeometry>(); this.group.traverse((o) => { if (o instanceof THREE.Mesh && o.material === this.mat) g.add(o.geometry); }); for (const w of this.crew) w.a.dispose(); for (const k of g) k.dispose(); this.mat.dispose(); }
}
