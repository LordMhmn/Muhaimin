import { partsOf } from '../../shared/stuff';
import * as THREE from 'three';
import { BALL_RADIUS, BallSim, CALM, FLIGHT_PACE, HOLE_DEPTH, HOLE_RADIUS, STEP, type Environment, type BallEvent, type Launch } from '../../shared/physics';
import { floorOf as groundHeight, here } from './here';
import type { Vec3 } from '../../shared/math';

const MAX_POINTS = 420;
/** The last metres behind the ball shine; what lies further back only shows the way it came. */
const COMET = 80;

/** Camera-facing light trail, widened in screen space so it stays visible at any distance. Behind a ball it is a comet, thickest and brightest where the ball is, with a dark rim that holds it against cloud and sand. */
export class Tracer {
  readonly mesh: THREE.Mesh;
  private pos = new Float32Array(MAX_POINTS * 6);
  private dir = new Float32Array(MAX_POINTS * 6);
  private far = new Float32Array(MAX_POINTS * 2); private long = 0; private gap = 0.75;
  private n = 0;
  private last = new THREE.Vector3(1e9, 0, 0);
  private geo = new THREE.BufferGeometry();
  readonly uniforms: Record<string, THREE.IUniform>;

  constructor(color: string, width: number, comet = false) {
    const side = new Float32Array(MAX_POINTS * 2), along = new Float32Array(MAX_POINTS * 2), idx = new Uint16Array((MAX_POINTS - 1) * 6);
    for (let i = 0; i < MAX_POINTS; i++) {
      side[i * 2] = -1; side[i * 2 + 1] = 1; along[i * 2] = along[i * 2 + 1] = i;
      if (i < MAX_POINTS - 1) idx.set([i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2], i * 6);
    }
    const dyn = (a: Float32Array, k: number) => { const b = new THREE.BufferAttribute(a, k); b.setUsage(THREE.DynamicDrawUsage); return b; };
    this.geo.setAttribute('position', dyn(this.pos, 3)); this.geo.setAttribute('dir', dyn(this.dir, 3)); this.geo.setAttribute('far', dyn(this.far, 1));
    this.geo.setAttribute('side', new THREE.BufferAttribute(side, 1)); this.geo.setAttribute('along', new THREE.BufferAttribute(along, 1));
    this.geo.setIndex(new THREE.BufferAttribute(idx, 1)); this.geo.setDrawRange(0, 0);
    this.uniforms = { uColor: { value: new THREE.Color(color) }, uWidth: { value: width }, uRes: { value: new THREE.Vector2(1, 1) }, uCount: { value: 0 }, uFade: { value: 1 }, uLong: { value: 0 } };
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `attribute vec3 dir; attribute float side, along, far; uniform vec2 uRes; uniform float uWidth, uCount, uLong; varying float vT, vS, vN;
        void main(){ vec4 a = projectionMatrix * modelViewMatrix * vec4(position, 1.); vec4 b = projectionMatrix * modelViewMatrix * vec4(position + dir * .5, 1.);
          vec2 d = (b.xy / max(b.w, .01) - a.xy / max(a.w, .01)) * uRes; d = length(d) < 1e-5 ? vec2(0., 1.) : normalize(d);
          vT = along / max(uCount - 1., 1.); vS = side; vN = exp(-max(uLong - far, 0.) / ${COMET.toFixed(1)});
          a.xy += vec2(-d.y, d.x) * side * uWidth * ${comet ? '(.38 + .82 * vN) * (.3 + .7 * smoothstep(0., 5., uLong - far))' : '(.45 + .55 * vT)'} / uRes * a.w; gl_Position = a; }`,
      fragmentShader: /* glsl */ `uniform vec3 uColor; uniform float uFade; varying float vT, vS, vN;
        void main(){ ${comet ? 'float s = abs(vS), core = 1. - smoothstep(.42, .62, s), rim = 1. - smoothstep(.62, 1., s); gl_FragColor = vec4(mix(uColor * .12, mix(uColor, vec3(1.), .7 * vN * vN * (1. - smoothstep(.05, .32, s))), core), mix(rim * .55, 1., core) * uFade * smoothstep(0., .06, vT) * (.5 + .5 * vN));' : 'float e = 1. - smoothstep(.35, 1., abs(vS)); gl_FragColor = vec4(uColor, e * uFade * smoothstep(0., .12, vT) * (.5 + .45 * vT));'}
        #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 3;
  }
  push(p: Vec3, force = false): void {
    if (this.n >= MAX_POINTS - 1) this.thin();
    const gap = this.last.distanceTo(p as THREE.Vector3);
    if (!force && gap < this.gap) return;
    if (this.n) this.long += gap; this.put(this.n, p); this.n++; this.last.set(p.x, p.y, p.z); this.shown(this.n);
  }
  /** Right up to the ball, wherever it is between two points of the trail. */
  lead(p: Vec3): void { if (!this.n) return; const on = this.last.distanceTo(p as THREE.Vector3); if (on < 0.01) return; const was = this.long; this.long += on; this.put(this.n, p); this.shown(this.n + 1); this.long = was; }
  /** A very long flight keeps its whole trail, with fewer points to it. */
  private thin(): void {
    const half = Math.ceil(this.n / 2); for (let i = 0; i < half; i++) { this.pos.copyWithin(i * 6, i * 12, i * 12 + 6); this.dir.copyWithin(i * 6, i * 12, i * 12 + 6); this.far.copyWithin(i * 2, i * 4, i * 4 + 2); }
    this.n = half; this.gap *= 2; const k = (half - 1) * 6; this.last.set(this.pos[k], this.pos[k + 1], this.pos[k + 2]); this.long = this.far[(half - 1) * 2];
  }
  private put(i: number, p: Vec3): void {
    const d = this.n ? [p.x - this.last.x, p.y - this.last.y, p.z - this.last.z] : [0, 0, -1], l = Math.hypot(d[0], d[1], d[2]) || 1;
    for (let k = 0; k < 2; k++) { this.pos.set([p.x, p.y, p.z], (i * 2 + k) * 3); this.dir.set([d[0] / l, d[1] / l, d[2] / l], (i * 2 + k) * 3); }
    if (i === 1) for (let k = 0; k < 2; k++) this.dir.set([d[0] / l, d[1] / l, d[2] / l], k * 3);
    this.far[i * 2] = this.far[i * 2 + 1] = this.long;
  }
  private shown(n: number): void {
    this.uniforms.uCount.value = n; this.uniforms.uLong.value = this.long; this.geo.attributes.far.needsUpdate = true;
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.dir.needsUpdate = true;
    this.geo.setDrawRange(0, Math.max(0, (n - 1) * 6));
  }
  clear(): void { this.n = 0; this.long = 0; this.gap = 0.75; this.last.set(1e9, 0, 0); this.geo.setDrawRange(0, 0); }
  dispose() { this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

const ballGeo = new THREE.IcosahedronGeometry(BALL_RADIUS, 4);
const balls = new Map<string, THREE.MeshStandardMaterial>(), pegs = new Map<string, THREE.MeshStandardMaterial>(); let dimples: THREE.Texture | null = null, glow = 0;

const WHITE_BALL = '#fafaf7';
/** A ball with real dimples from a small bump map, white unless it was bought in another colour. */
function ballMaterial(item?: string): THREE.MeshStandardMaterial {
  const [, style, colour, shell] = item?.split(':') ?? [], p = style && colour ? { style, colour } : null, printed = p && p.style !== 'ball' && PRINT[p.style] ? p : null, key = printed ? `${printed.style}${printed.colour}${shell ?? ''}` : p?.colour ?? WHITE_BALL; let m = balls.get(key);
  if (!m) { const map = printed ? print(printed.style, printed.colour, shell) : null; m = new THREE.MeshStandardMaterial({ color: map ? '#ffffff' : key, map, emissiveMap: map, roughness: 0.32, bumpMap: (dimples ??= dimpled()), bumpScale: 1.6, envMapIntensity: 0.75 }); m.userData.shine = map ? '#ffffff' : key; m.emissive.set(m.userData.shine).multiplyScalar(glow); balls.set(key, m); } return m;
}
const near = (d: number) => Math.min(1, Math.max(0, 0.5 + d * 80)), mod = (a: number, n: number) => ((a % n) + n) % n;
/** What each design prints, for a point on the ball: 0 is bare white, 1 the colour, -1 black. */
const PRINT: Record<string, (x: number, y: number, z: number) => number> = {
  line: (_x, y) => Math.max(near(0.055 - Math.abs(y)), near(0.02 - Math.abs(Math.abs(y) - 0.11))), triple: (_x, y) => { const d = Math.abs(y); return d < 0.07 ? near(0.045 - d) : -near(0.022 - Math.abs(d - 0.14)); }, half: (_x, y) => (y > 0.035 ? near(y - 0.05) : 0),
  panels: (x, y, z) => { const t = 1.618034, l = Math.hypot(1, t); let a = 0; for (const [p, q, r] of [[0, 1, t], [0, 1, -t], [1, t, 0], [1, -t, 0], [t, 0, 1], [-t, 0, 1]]) a = Math.max(a, Math.abs(p * x + q * y + r * z) / l); return near(a - 0.925); },
  swirl: (x, y, z) => near(Math.sin(Math.atan2(z, x) * 3 + y * 5.5) * 0.3 * Math.sqrt(1 - y * y) - 0.02), check: (x, y, z) => { const a = Math.atan2(z, x) / (Math.PI / 6), b = Math.asin(y) / (Math.PI / 6), e = (v: number) => { const f = mod(v, 1); return Math.min(f, 1 - f); }; return mod(Math.floor(a) + Math.floor(b), 2) ? near(Math.min(e(a) * Math.sqrt(1 - y * y), e(b)) * 0.5) : 0; },
  stars: (x, y, z) => spots(x, y, z, (u, v, n) => { const r = Math.hypot(u, v), a = Math.abs(mod(Math.atan2(u, v) + n, Math.PI * 0.4) - Math.PI * 0.2), px = r * Math.cos(a), py = r * Math.sin(a), R = 0.29, q = R * 0.42, ex = R * Math.cos(Math.PI / 5), ey = R * Math.sin(Math.PI / 5), nx = ey, ny = q - ex, l = Math.hypot(nx, ny); return -((px - q) * nx + py * ny) / l; }), smile: (x, y, z) => { let out = 0; for (const s of [1, -1]) { const px = x * s, pz = z * s; if (pz < 0) continue; const r = Math.hypot(px, y); if (r > 0.64) continue; const eye = Math.max(near(0.07 - Math.hypot((px - 0.2) * 1.3, (y - 0.17) * 0.8)), near(0.07 - Math.hypot((px + 0.2) * 1.3, (y - 0.17) * 0.8))), grin = y < -0.06 ? near(0.032 - Math.abs(Math.hypot(px, y + 0.02) - 0.34)) : 0; out = Math.max(eye, grin) > 0.4 ? -Math.max(eye, grin) : near(0.6 - r); } return out; },
  melon: (x, y, z) => { const a = Math.atan2(z, x) + Math.sin(y * 17) * 0.05 + Math.sin(y * 31) * 0.02; return 1 - 2 * near(Math.sin(a * 7) * 0.16 * Math.sqrt(1 - y * y) - 0.03); }, camo: (x, y, z) => { const n = Math.sin(x * 5.1 + Math.sin(y * 4.3) * 1.6) + Math.sin(y * 6.2 + Math.sin(z * 5.1) * 1.4) + Math.sin(z * 4.7 + Math.sin(x * 6.1) * 1.5); return n > 0.62 ? near((n - 0.62) * 0.2) : n < -0.75 ? 0.45 * near((-0.75 - n) * 0.2) : 0; },
  palm: (x, y, z) => spots(x, y, z, (u, v, n) => { const e = Math.sin(n) * 0.5, c = Math.cos(e) / 1.75, s = Math.sin(e) / 1.75, p = u * c - v * s, q = u * s + v * c + 0.05, trunk = q < 0.02 && q > -0.22 ? 0.017 - Math.abs(p + q * q * 0.9) : -1; let leaf = -1; for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + 0.3, along = p * Math.cos(a) + (q - 0.02) * Math.sin(a), off = -p * Math.sin(a) + (q - 0.02) * Math.cos(a) + along * along * 1.4 * Math.sign(Math.cos(a)); if (along > 0 && along < 0.19) leaf = Math.max(leaf, 0.034 * Math.sin((along / 0.19) * Math.PI) - Math.abs(off)); } return Math.max(trunk, leaf); }),
};
/** The same small figure at twelve places evenly round the ball, turned a little differently at each. */
const PLACES = Array.from({ length: 14 }, (_, i) => { const y = 1 - ((i + 0.5) / 14) * 2, w = Math.sqrt(1 - y * y), a = i * 2.39996; return new THREE.Vector3(Math.cos(a) * w, y, Math.sin(a) * w); });
function spots(x: number, y: number, z: number, shape: (u: number, v: number, n: number) => number): number {
  let best = -1, at = 0; PLACES.forEach((p, i) => { const d = p.x * x + p.y * y + p.z * z; if (d > best) { best = d; at = i; } }); const p = PLACES[at], h = Math.hypot(p.x, p.z), ux = p.z / h, uz = -p.x / h, u = x * ux + z * uz, wx = -(p.y * p.x) / h, wy = h, wz = -(p.y * p.z) / h; return near(shape(u, x * wx + y * wy + z * wz, at * 1.7));
}
/** The design wrapped round the ball, worked out for every point of it, so that nothing is squeezed at the poles. */
function print(style: string, colour: string, shell?: string): THREE.Texture {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!, d = g.createImageData(W, H), f = PRINT[style], n = parseInt(colour.slice(1), 16), rgb = (v: number) => [v >> 16, (v >> 8) & 255, v & 255], ink = rgb(n), under0 = shell && shell !== '#ffffff' ? rgb(parseInt(shell.slice(1), 16)) : /* White on white would show nothing. */ colour === '#ffffff' ? [31, 58, 99] : [250, 250, 247], dark = under0[0] * 0.3 + under0[1] * 0.6 + under0[2] * 0.1 < 90, paper = under0;
  // The second ink is black, and white on a dark ball. A melon has its stripes in the colour of the ball.
  const black = style === 'melon' && shell ? paper : dark && style !== 'smile' ? [244, 243, 238] : [24, 26, 30];
  for (let j = 0; j < H; j++) { const la = ((j + 0.5) / H) * Math.PI, y = Math.cos(la), w = Math.sin(la); for (let i = 0; i < W; i++) { const lo = ((i + 0.5) / W) * Math.PI * 2, k = f(-Math.cos(lo) * w, y, Math.sin(lo) * w), to = k < 0 ? black : ink, a = Math.abs(k), under = k < 0 && (style === 'smile' || style === 'melon') ? ink : paper, q = (j * W + i) * 4; for (let e = 0; e < 3; e++) d.data[q + e] = under[e] + (to[e] - under[e]) * a; d.data[q + 3] = 255; } }
  g.putImageData(d, 0, 0); if (style !== 'smile' && style !== 'melon' && style !== 'camo') { g.fillStyle = dark ? '#f4f3ee' : '#17191d'; g.font = '700 26px Marcellus, serif'; g.textAlign = 'center'; for (const x of [W * 0.25, W * 0.75]) if (style === 'line' || style === 'triple' || style === 'half') g.fillText('CONCEDE', x, H * (style === 'half' ? 0.56 : 0.63)); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** Under the floodlights every ball shines a little by itself. */
export function shineBalls(k: number): void { glow = k; for (const m of balls.values()) m.emissive.set(m.userData.shine).multiplyScalar(k); }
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
export function dyeBall(ball: THREE.Mesh, item?: string): void { ball.material = ballMaterial(item); }
const pegMaterial = (c: string) => { let m = pegs.get(c); if (!m) pegs.set(c, (m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, side: THREE.DoubleSide }))); return m; };
export function dyeTee(tee: THREE.Mesh, item?: string): void { tee.material = pegMaterial(tint(item, '#e8e0cc')); }
export function teePeg(colour = '#e8e0cc'): THREE.Mesh {
  return new THREE.Mesh(new THREE.LatheGeometry([[0.0022, -0.02], [0.0024, 0.028], [0.0062, 0.0385], [0.0066, 0.042], [0.005, 0.0405]].map(([x, y]) => new THREE.Vector2(x, y)), 14), pegMaterial(colour));
}
export const makeBall = (item?: string) => { const m = new THREE.Mesh(ballGeo, ballMaterial(item)); m.castShadow = true; return m; };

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
    this.tracer = new Tracer(color, this.lofted ? width : width * 0.6, true);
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
  update(dt: number, res: THREE.Vector2): boolean {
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
    if (s.phase !== 'holed') this.tracer.lead(p); this.seenBy(res);
    if (s.done) {
      if (!this.finished) { this.finished = true; this.onRest?.(); }
      this.fade += dt;
      this.tracer.uniforms.uFade.value = Math.max(0, 1 - Math.max(0, this.fade - 1.2) / 1.6);
      return this.fade < 3;
    }
    return true;
  }
  /** The ball is always drawn its true size; its trail is as wide as whoever is looking needs it. */
  seenBy(res: THREE.Vector2): void {
    const s = this.sim, p = this.position;
    this.tracer.uniforms.uRes.value.copy(res); if (this.free) return;
    if (s.phase === 'holed') { this.sink(); return; }
    this.ball.position.copy(p);
    const floor = groundHeight(p.x, p.z) + BALL_RADIUS * 0.9 - s.dip;
    if (s.phase !== 'water') this.ball.position.y = Math.max(p.y, floor);
    this.ball.visible = s.phase !== 'water';
  }
  /** Over the edge, down, one knock on the floor of the hole, and still, resting against the stick. */
  private sink(): void {
    const c = this.sim.pos, from = this.prev, dx = from.x - c.x, dz = from.z - c.z, l = Math.hypot(dx, dz) || 1, t = this.fade, top = groundHeight(c.x, c.z), deep = HOLE_DEPTH - BALL_RADIUS * 2;
    const fall = Math.sqrt((2 * deep) / 9.8), hop = 0.13, across = Math.min(1, t / 0.12), side = 0.6 * HOLE_RADIUS;
    const down = t < fall ? 4.9 * t * t : t < fall + hop ? deep - 0.022 * Math.sin((Math.PI * (t - fall)) / hop) : deep;
    this.ball.visible = true; const r = l + (side - l) * across; this.ball.position.set(c.x + (dx / l) * r, top + BALL_RADIUS - down, c.z + (dz / l) * r);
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
