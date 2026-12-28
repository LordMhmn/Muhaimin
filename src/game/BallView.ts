import { partsOf } from '../../shared/stuff';
import * as THREE from 'three';
import { DEG } from '../../shared/math';
import { BALL_RADIUS, BallSim, CALM, FLIGHT_PACE, HOLE_DEPTH, HOLE_RADIUS, STEP, type Environment, type BallEvent, type Launch } from '../../shared/physics';
import { floorOf as groundHeight, here } from './here';
import type { Vec3 } from '../../shared/math';

const MAX_POINTS = 420;

/** Camera-facing light trail, widened in screen space so it stays visible at any distance. */
export class Tracer {
  readonly mesh: THREE.Mesh;
  private pos = new Float32Array(MAX_POINTS * 6);
  private dir = new Float32Array(MAX_POINTS * 6);
  private n = 0;
  private last = new THREE.Vector3(1e9, 0, 0);
  private geo = new THREE.BufferGeometry();
  readonly uniforms: Record<string, THREE.IUniform>;

  constructor(color: string, width: number) {
    const side = new Float32Array(MAX_POINTS * 2), along = new Float32Array(MAX_POINTS * 2), idx = new Uint16Array((MAX_POINTS - 1) * 6);
    for (let i = 0; i < MAX_POINTS; i++) {
      side[i * 2] = -1; side[i * 2 + 1] = 1; along[i * 2] = along[i * 2 + 1] = i;
      if (i < MAX_POINTS - 1) idx.set([i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2], i * 6);
    }
    const dyn = (a: Float32Array, k: number) => { const b = new THREE.BufferAttribute(a, k); b.setUsage(THREE.DynamicDrawUsage); return b; };
    this.geo.setAttribute('position', dyn(this.pos, 3)); this.geo.setAttribute('dir', dyn(this.dir, 3));
    this.geo.setAttribute('side', new THREE.BufferAttribute(side, 1)); this.geo.setAttribute('along', new THREE.BufferAttribute(along, 1));
    this.geo.setIndex(new THREE.BufferAttribute(idx, 1)); this.geo.setDrawRange(0, 0);
    this.uniforms = { uColor: { value: new THREE.Color(color) }, uWidth: { value: width }, uRes: { value: new THREE.Vector2(1, 1) }, uCount: { value: 0 }, uFade: { value: 1 } };
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `attribute vec3 dir; attribute float side, along; uniform vec2 uRes; uniform float uWidth, uCount; varying float vT, vS;
        void main(){ vec4 a = projectionMatrix * modelViewMatrix * vec4(position, 1.); vec4 b = projectionMatrix * modelViewMatrix * vec4(position + dir * .5, 1.);
          vec2 d = (b.xy / max(b.w, .01) - a.xy / max(a.w, .01)) * uRes; d = length(d) < 1e-5 ? vec2(0., 1.) : normalize(d);
          vT = along / max(uCount - 1., 1.); vS = side;
          a.xy += vec2(-d.y, d.x) * side * uWidth * (.45 + .55 * vT) / uRes * a.w; gl_Position = a; }`,
      fragmentShader: /* glsl */ `uniform vec3 uColor; uniform float uFade; varying float vT, vS;
        void main(){ float e = 1. - smoothstep(.35, 1., abs(vS)); gl_FragColor = vec4(uColor, e * uFade * smoothstep(0., .12, vT) * (.5 + .45 * vT));
        #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 3;
  }
  push(p: Vec3, force = false): void {
    if (this.n >= MAX_POINTS) return;
    const gap = this.last.distanceTo(p as THREE.Vector3);
    if (!force && gap < 0.75) return;
    const i = this.n, d = this.n ? [p.x - this.last.x, p.y - this.last.y, p.z - this.last.z] : [0, 0, -1], l = Math.hypot(d[0], d[1], d[2]) || 1;
    for (let k = 0; k < 2; k++) { this.pos.set([p.x, p.y, p.z], (i * 2 + k) * 3); this.dir.set([d[0] / l, d[1] / l, d[2] / l], (i * 2 + k) * 3); }
    if (i === 1) for (let k = 0; k < 2; k++) this.dir.set([d[0] / l, d[1] / l, d[2] / l], k * 3);
    this.last.set(p.x, p.y, p.z);
    this.n++;
    this.uniforms.uCount.value = this.n;
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.dir.needsUpdate = true;
    this.geo.setDrawRange(0, Math.max(0, (this.n - 1) * 6));
  }
  clear(): void { this.n = 0; this.last.set(1e9, 0, 0); this.geo.setDrawRange(0, 0); }
  dispose() { this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

const ballGeo = new THREE.IcosahedronGeometry(BALL_RADIUS, 4);
const balls = new Map<string, THREE.MeshStandardMaterial>(), pegs = new Map<string, THREE.MeshStandardMaterial>(); let dimples: THREE.Texture | null = null, glow = 0;

const WHITE_BALL = '#fafaf7';
/** A ball with real dimples from a small bump map, white unless it was bought in another colour. */
function ballMaterial(colour: string): THREE.MeshStandardMaterial {
  let m = balls.get(colour); if (!m) { m = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.32, bumpMap: (dimples ??= dimpled()), bumpScale: 1.6, envMapIntensity: 0.75 }); m.emissive.set(colour).multiplyScalar(glow); balls.set(colour, m); } return m;
}
/** Under the floodlights every ball shines a little by itself. */
export function shineBalls(k: number): void { glow = k; for (const [c, m] of balls) m.emissive.set(c).multiplyScalar(k); }
function dimpled(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 256);
  const rows = 15;
  for (let j = 0; j < rows; j++) {
    const lat = ((j + 0.5) / rows) * Math.PI, n = Math.max(4, Math.round(30 * Math.sin(lat)));
    for (let i = 0; i < n; i++) {
      const x = ((i + (j % 2) * 0.5) / n) * 512, y = (lat / Math.PI) * 256, rx = Math.min(80, 6.6 / Math.sin(lat));
      for (const o of [-512, 0, 512]) {
        g.save(); g.translate(x + o, y); g.scale(rx / 6.6, 1);
        const gr = g.createRadialGradient(0, 0, 0, 0, 0, 6.6); gr.addColorStop(0, '#555'); gr.addColorStop(0.75, '#888'); gr.addColorStop(1, '#fff');
        g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 6.6, 0, 7); g.fill(); g.restore();
      }
    }
  }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4;
  return t;
}
/** `item` is the ball, or the tee, as the shop knows it. */
const tint = (item: string | undefined, own: string) => partsOf(item)?.colour ?? own;
export const ballMesh = (colour: string) => new THREE.Mesh(ballGeo, ballMaterial(colour));
export function dyeBall(ball: THREE.Mesh, item?: string): void { ball.material = ballMaterial(tint(item, WHITE_BALL)); }
const pegMaterial = (c: string) => { let m = pegs.get(c); if (!m) pegs.set(c, (m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, side: THREE.DoubleSide }))); return m; };
export function dyeTee(tee: THREE.Mesh, item?: string): void { tee.material = pegMaterial(tint(item, '#e8e0cc')); }
export function teePeg(colour = '#e8e0cc'): THREE.Mesh {
  return new THREE.Mesh(new THREE.LatheGeometry([[0.0022, -0.02], [0.0024, 0.028], [0.0062, 0.0385], [0.0066, 0.042], [0.005, 0.0405]].map(([x, y]) => new THREE.Vector2(x, y)), 14), pegMaterial(colour));
}
export const makeBall = (item?: string) => { const m = new THREE.Mesh(ballGeo, ballMaterial(tint(item, WHITE_BALL))); m.castShadow = true; return m; };

/** How many times its true size a ball is drawn: true size up close, and never less than a couple of pixels from far away. */
export const ballSize = (at: THREE.Vector3, camera: THREE.PerspectiveCamera, res: THREE.Vector2): number => Math.max(1, (((camera.position.distanceTo(at) * Math.tan((camera.fov * DEG) / 2) * 2) / res.y) * 1.9) / BALL_RADIUS);

/** A ball in motion: advances the shared physics in fixed steps and draws it. */
export class Flight {
  sim: BallSim;
  readonly ball: THREE.Mesh; private lent: boolean; private free = false;
  private tracer: Tracer;
  private acc = 0;
  private prev: Vec3;
  private fade = 0; private pace = FLIGHT_PACE; private lofted: boolean;
  private quat = new THREE.Quaternion();
  readonly position = new THREE.Vector3();
  finished = false;
  onRest?: () => void;

  constructor(private scene: THREE.Object3D, launch: Launch, origin: Vec3, color: string, width: number, private onEvent: (e: BallEvent) => void, private env: Environment = CALM, /** The golfer's own ball, when it is one to be played again from where it stops. */ ball?: THREE.Mesh, /** What a new one looks like. */ item?: string) {
    this.start = launch; this.lent = !!ball; this.ball = ball ?? makeBall(item); this.ball.visible = true;
    this.sim = new BallSim(launch, origin, here.venue, env); this.lofted = launch.launchDeg > 1;
    this.sim.onEvent = onEvent;
    this.prev = { ...origin };
    this.position.set(origin.x, origin.y, origin.z);
    this.tracer = new Tracer(color, width);
    this.tracer.push(origin, true);
    scene.add(this.ball, this.tracer.mesh);
  }
  /** The ball has stopped and belongs to its golfer again; only the trail is still to fade. */
  release(): void { this.free = this.lent; }

  /** Swap in the server's launch, replaying up to the current moment. */
  correct(launch: Launch, env = this.env): void {
    this.start = launch; this.env = env; const t = this.sim.t, next = new BallSim(launch, this.sim.origin, here.venue, env);
    while (next.t < t && !next.done) next.step();
    next.onEvent = this.onEvent;
    this.sim = next;
  }
  /** Where the server says it stops. Browsers can differ from it in the last decimal, which a tree turns into metres: the rest of the flight leans toward the right place. */
  endsAt(rest: Vec3): void {
    if (this.sim.done) { this.lean = { x: rest.x - this.sim.pos.x, z: rest.z - this.sim.pos.z, from: 0, to: 0 }; return; }
    const on = new BallSim(this.start, this.sim.origin, here.venue, this.env); while (!on.done) on.step();
    const x = rest.x - on.pos.x, z = rest.z - on.pos.z; this.lean = Math.hypot(x, z) > 0.02 ? { x, z, from: this.sim.t, to: on.t } : null;
  }
  private start: Launch; private lean: { x: number; z: number; from: number; to: number } | null = null;
  fastForward(seconds: number): void {
    this.sim.onEvent = undefined;
    for (let n = Math.floor(seconds / STEP); n > 0 && !this.sim.done; n--) { this.sim.step(); this.tracer.push(this.sim.pos); }
    this.sim.onEvent = this.onEvent;
    this.prev = { ...this.sim.pos };
  }

  /** Returns false once the trail has faded and the flight can be dropped. */
  update(dt: number, camera: THREE.PerspectiveCamera, res: THREE.Vector2): boolean {
    const s = this.sim;
    // Slower in the air, easing up to true speed once it is down and rolling.
    this.pace += ((this.lofted && s.phase === 'fly' ? FLIGHT_PACE : 1) - this.pace) * (1 - Math.exp(-dt * 2.5)); this.acc += Math.min(dt, 0.25) * this.pace;
    while (this.acc >= STEP && !s.done) {
      this.prev.x = s.pos.x; this.prev.y = s.pos.y; this.prev.z = s.pos.z;
      s.step(); this.acc -= STEP;
      if (s.phase === 'fly' || s.done) this.tracer.push(s.pos, s.done); else this.tracer.push(s.pos);
    }
    const k = s.done ? 1 : this.acc / STEP, p = this.position;
    p.set(this.prev.x + (s.pos.x - this.prev.x) * k, this.prev.y + (s.pos.y - this.prev.y) * k, this.prev.z + (s.pos.z - this.prev.z) * k);
    if (this.lean) { const u = s.done ? 1 : Math.min(1, Math.max(0, (s.t - this.lean.from) / (this.lean.to - this.lean.from || 1))), e = u * u * (3 - 2 * u); p.x += this.lean.x * e; p.z += this.lean.z * e; if (s.phase !== 'fly') p.y = groundHeight(p.x, p.z) + BALL_RADIUS; }
    const w = Math.hypot(s.spin.x, s.spin.y, s.spin.z);
    if (w > 0.5 && !s.done) {
      // Above ~40 rad/s rotation aliases on screen, so slow what is drawn.
      this.quat.setFromAxisAngle(new THREE.Vector3(s.spin.x / w, s.spin.y / w, s.spin.z / w), Math.min(w, 40) * dt);
      this.ball.quaternion.premultiply(this.quat);
    }
    this.seenBy(camera, res);
    if (s.done) {
      if (!this.finished) { this.finished = true; this.onRest?.(); }
      this.fade += dt;
      this.tracer.uniforms.uFade.value = Math.max(0, 1 - Math.max(0, this.fade - 1.2) / 1.6);
      return this.fade < 3;
    }
    return true;
  }
  /** Size the ball and its trail for whoever is looking. */
  seenBy(camera: THREE.PerspectiveCamera, res: THREE.Vector2): void {
    const s = this.sim, p = this.position;
    this.tracer.uniforms.uRes.value.copy(res); if (this.free) return;
    const size = ballSize(p, camera, res);
    this.ball.scale.setScalar(size);
    if (s.phase === 'holed') { this.sink(); return; }
    this.ball.position.copy(p);
    const floor = groundHeight(p.x, p.z) + BALL_RADIUS * size * 0.9;
    if (s.phase !== 'water') this.ball.position.y = Math.max(p.y, floor);
    this.ball.visible = s.phase !== 'water';
  }
  /** Over the edge, down, one knock on the floor of the hole, and still, resting against the stick. */
  private sink(): void {
    const c = this.sim.pos, from = this.prev, dx = from.x - c.x, dz = from.z - c.z, l = Math.hypot(dx, dz) || 1, t = this.fade, top = groundHeight(c.x, c.z), deep = HOLE_DEPTH - BALL_RADIUS * 2;
    const fall = Math.sqrt((2 * deep) / 9.8), hop = 0.13, across = Math.min(1, t / 0.12), side = 0.6 * HOLE_RADIUS;
    const down = t < fall ? 4.9 * t * t : t < fall + hop ? deep - 0.022 * Math.sin((Math.PI * (t - fall)) / hop) : deep;
    this.ball.scale.setScalar(1); this.ball.visible = true; const r = l + (side - l) * across; this.ball.position.set(c.x + (dx / l) * r, top + BALL_RADIUS - down, c.z + (dz / l) * r);
  }
  /** Kept out of a picture it does not belong in. */
  show(on: boolean): void { this.tracer.mesh.visible = on; if (!this.free) this.ball.visible = on && this.sim.phase !== 'water'; }
  dispose(): void { this.scene.remove(this.tracer.mesh); if (!this.lent) this.scene.remove(this.ball); else if (!this.free) this.ball.visible = false; this.tracer.dispose(); }
}

const TINT = new THREE.Color();
/** Balls already hit stay out on the range, like the real thing. */
export class LandedBalls {
  private mesh: THREE.InstancedMesh;
  private n = 0;
  constructor(scene: THREE.Object3D, private cap = 80) {
    this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(BALL_RADIUS * 1.5, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }), cap);
    this.mesh.count = 0; this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }
  clear(): void { this.n = 0; this.mesh.count = 0; }
  add(p: Vec3, item?: string): void {
    this.mesh.setColorAt(this.n % this.cap, TINT.set(tint(item, '#ffffff'))); this.mesh.instanceColor!.needsUpdate = true;
    this.mesh.setMatrixAt(this.n % this.cap, new THREE.Matrix4().makeTranslation(p.x, p.y + BALL_RADIUS * 0.5, p.z));
    this.n++;
    this.mesh.count = Math.min(this.n, this.cap);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
