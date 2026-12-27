import * as THREE from 'three';
import type { Spot } from '../../shared/protocol';
import type { Target } from '../../shared/range';
import { HOLE_RADIUS } from '../../shared/physics';
import { floorOf, here } from './here';

const STEP = 0.5;
/** Trips a second along a metre of line. Steeper is quicker, but it levels off: it must stay calm enough to stare at. */
const pace = (fall: number) => 0.05 + 0.3 * (1 - Math.exp(-fall * 24));
/** Flatter than this is shown as still. */
const FLAT = 0.004;

/**
 * Reads the green for the player: a grid laid over it, warm where it is higher than the ball and cool where it is lower,
 * with soft dots drifting along the lines the way the ground falls, a little quicker where it is steeper. Also draws the concede circle.
 */
export class GreenGrid {
  readonly group = new THREE.Group();
  private key = ''; private time = { value: 0 }; private ballY = { value: 0 }; private hole = { value: new THREE.Vector3(0, 0, HOLE_RADIUS) };
  private sheet = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
    uniforms: { uBall: this.ballY, uHole: this.hole }, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: /* glsl */ `attribute vec2 cell; attribute float edge; varying vec2 vC, vP; varying float vH, vE; uniform float uBall;
      void main(){ vP = position.xz; vC = cell; vE = edge; vH = position.y - uBall; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: /* glsl */ `varying vec2 vC, vP; varying float vH, vE; uniform vec3 uHole;
      vec3 ramp(float h){ float k = clamp(abs(h) / .32, 0., 1.); vec3 level = vec3(.93, .95, .80);
        return h > 0. ? (k < .5 ? mix(level, vec3(1., .74, .16), k * 2.) : mix(vec3(1., .74, .16), vec3(.93, .16, .07), k * 2. - 1.)) : (k < .5 ? mix(level, vec3(.18, .78, .88), k * 2.) : mix(vec3(.18, .78, .88), vec3(.09, .24, .92), k * 2. - 1.)); }
      void main(){ if (distance(vP, uHole.xy) < uHole.z) discard; vec2 f = abs(fract(vC - .5) - .5), w = fwidth(vC); vec2 l = 1. - smoothstep(w * .5, w * 1.6, f - .011); float line = max(l.x, l.y) * (1. - smoothstep(.25, .6, max(w.x, w.y)) * .7);
        float rim = 1. - smoothstep(-.5, .15, vE); gl_FragColor = vec4(ramp(vH), rim * (.17 + .3 * line));
        #include <colorspace_fragment>
      }`,
  }));
  private beads = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
    uniforms: { uTime: this.time }, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `attribute vec3 to; attribute vec2 pace; uniform float uTime; varying float vA;
      void main(){ float k = fract(uTime * pace.x + pace.y); vec4 p = modelViewMatrix * vec4(mix(position, to, k) + vec3(0., .012, 0.), 1.);
        vA = sin(k * 3.14159) * sin(k * 3.14159) * smoothstep(34., 16., -p.z); gl_Position = projectionMatrix * p; gl_PointSize = clamp(.085 * projectionMatrix[1][1] * 420. / -p.z, 3., 15.); }`,
    fragmentShader: /* glsl */ `varying float vA; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(1.), vA * .85 * smoothstep(.5, .08, d)); }`,
  }));
  private ring = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: '#fff7df', transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  private ringKey = '';

  constructor(scene: THREE.Object3D) {
    this.sheet.renderOrder = 1; this.beads.renderOrder = 2; this.ring.renderOrder = 2; this.ring.visible = this.group.visible = false;
    for (const m of [this.sheet, this.beads]) { m.frustumCulled = false; this.group.add(m); } scene.add(this.group, this.ring);
  }
  hide(): void { this.group.visible = false; }
  show(pin: Target, ball: Spot, clock: number): void {
    const key = `${here.venue.id}|${pin.id}|${ball.x.toFixed(2)}|${ball.z.toFixed(2)}`; if (key !== this.key) { this.key = key; this.build(pin, ball); }
    this.time.value = clock % 3600; this.group.visible = true;
  }
  /** The grid runs along the line from the ball to the hole. */
  private build(pin: Target, ball: Spot): void {
    this.hole.value.set(pin.x, -pin.d, HOLE_RADIUS); const v = here.venue, px = pin.x, pz = -pin.d, l = Math.hypot(px - ball.x, pz - ball.z) || 1, ux = (px - ball.x) / l, uz = (pz - ball.z) / l, reach = Math.ceil(Math.max(pin.rx, pin.rd) * 1.5) + 2, n = Math.round((reach * 2) / STEP) + 1;
    const pos: number[] = [], cell: number[] = [], edge: number[] = [], idx: number[] = [], at = (i: number, j: number) => { const a = -reach + i * STEP, b = -reach + j * STEP; return { a, b, x: px + ux * a - uz * b, z: pz + uz * a + ux * b }; };
    const sdf = new Float32Array(n * n), h = new Float32Array(n * n); this.ballY.value = floorOf(ball.x, ball.z);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const p = at(i, j), k = j * n + i; sdf[k] = v.greenSdf(p.x, -p.z); h[k] = floorOf(p.x, p.z); pos.push(p.x, h[k] + 0.018, p.z); cell.push(p.a, p.b); edge.push(sdf[k]); }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; if (Math.min(sdf[a], sdf[b], sdf[c], sdf[d]) < 0.3) idx.push(a, b, d, a, d, c); }
    const g = this.sheet.geometry; g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('cell', new THREE.Float32BufferAttribute(cell, 2)); g.setAttribute('edge', new THREE.Float32BufferAttribute(edge, 1)); g.setIndex(idx);
    // One bead for each metre of line, always rolling downhill.
    const from: number[] = [], to: number[] = [], speeds: number[] = [], per = Math.round(1 / STEP), zero = reach * per % per;
    for (let j = zero; j < n; j += per) for (let i = zero; i < n; i += per) for (const [di, dj] of [[per, 0], [0, per]]) {
      if (i + di >= n || j + dj >= n) continue; const a = j * n + i, b = (j + dj) * n + i + di; if (sdf[a] > -0.2 || sdf[b] > -0.2) continue;
      const fall = h[a] - h[b], [s, e] = fall >= 0 ? [a, b] : [b, a]; for (const [out, k] of [[from, s], [to, e]] as const) out.push(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]); if (Math.abs(fall) < FLAT) { from.length -= 3; to.length -= 3; } else speeds.push(pace(Math.abs(fall)), ((i * 7 + j * 13) % 10) / 10);
    }
    const q = this.beads.geometry; q.setAttribute('position', new THREE.Float32BufferAttribute(from, 3)); q.setAttribute('to', new THREE.Float32BufferAttribute(to, 3)); q.setAttribute('pace', new THREE.Float32BufferAttribute(speeds, 2));
  }
  /** A line on the green round the hole: inside it a putt can be given. */
  circle(pin: Target | null, r: number): void {
    this.ring.visible = !!pin; const key = pin ? pin.id : ''; if (!pin || key === this.ringKey) return; this.ringKey = key;
    const pos: number[] = [], idx: number[] = [], n = 72; for (let i = 0; i <= n; i++) for (const k of [r - 0.014, r + 0.014]) { const a = (i / n) * Math.PI * 2, x = pin.x + Math.cos(a) * k, z = -pin.d + Math.sin(a) * k; pos.push(x, floorOf(x, z) + 0.02, z); if (k < r && i < n) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); }
    this.ring.geometry.dispose(); this.ring.geometry = new THREE.BufferGeometry(); this.ring.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); this.ring.geometry.setIndex(idx);
  }
}
