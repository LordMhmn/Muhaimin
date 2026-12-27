import * as THREE from 'three';
import type { CartPose } from '../../shared/cart';
import type { Surface } from '../../shared/range';
import { floorOf, here } from './here';

/** Quads kept at once, and how long a mark takes to spring back. */
const CAP = 2400, LIFE = 55, GAP = 0.42, WHEELS = [-0.5, 0.5], HALF = 0.085;
/** How dark a wheel presses each kind of ground; nothing on paths, bridges or water. */
const MARKS: Partial<Record<Surface, number>> = { fairway: 0.42, rough: 0.5, green: 0.34, tee: 0.3, jungle: 0.4, sand: 0.36, beach: 0.32 };

/** Pressed grass behind the carts. It slowly stands up again. */
export class Tracks {
  private pos = new Float32Array(CAP * 12); private born = new Float32Array(CAP * 8); private n = 0;
  private geo = new THREE.BufferGeometry(); private time = { value: 0 };
  /** Where each cart's wheels last marked the ground: left and right edge of both. */
  private last = new Map<string, { x: number; z: number; pts: number[] | null }>();
  private mesh: THREE.Mesh;

  constructor(scene: THREE.Object3D) {
    const idx = new Uint16Array(CAP * 6), side = new Float32Array(CAP * 4);
    for (let i = 0; i < CAP; i++) { const a = i * 4; idx.set([a, a + 1, a + 3, a, a + 3, a + 2], i * 6); side.set([-1, 1, -1, 1], a); }
    this.born.fill(-1e4);
    const dyn = (a: Float32Array, k: number) => { const b = new THREE.BufferAttribute(a, k); b.setUsage(THREE.DynamicDrawUsage); return b; };
    this.geo.setAttribute('position', dyn(this.pos, 3)); this.geo.setAttribute('mark', dyn(this.born, 2)); this.geo.setAttribute('side', new THREE.BufferAttribute(side, 1)); this.geo.setIndex(new THREE.BufferAttribute(idx, 1)); this.geo.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      uniforms: { uTime: this.time }, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: /* glsl */ `attribute vec2 mark; attribute float side; uniform float uTime; varying float vA, vS; varying vec3 vP;
        void main(){ float age = uTime - mark.x; vA = mark.y * (1. - smoothstep(${(LIFE * 0.35).toFixed(1)}, ${LIFE.toFixed(1)}, age)); vS = side; vP = position; vec4 p = modelViewMatrix * vec4(position, 1.); p.xyz *= 1. - min(.03, .5 / max(length(p.xyz), 1.)); vA *= smoothstep(95., 45., -p.z); gl_Position = projectionMatrix * p; }`,
      fragmentShader: /* glsl */ `varying float vA, vS; varying vec3 vP;
        void main(){ float tread = .82 + .18 * sin((vP.x + vP.z) * 42.) * sin((vP.x - vP.z) * 42.); gl_FragColor = vec4(.018, .034, .008, vA * tread * (1. - smoothstep(.55, 1., abs(vS)))); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; scene.add(this.mesh);
  }
  clear(): void { this.n = 0; this.born.fill(-1e4); this.last.clear(); this.geo.setDrawRange(0, 0); }

  /** Lay a mark for every cart that has rolled on since the last frame. */
  update(clock: number, carts: { id: string; at: CartPose }[]): void {
    this.time.value = clock; let first = -1, many = 0;
    for (const { id, at } of carts) {
      let l = this.last.get(id); if (!l) { this.last.set(id, l = { x: at.x, z: at.z, pts: null }); continue; }
      const dx = at.x - l.x, dz = at.z - l.z, far = Math.hypot(dx, dz); if (far < GAP) continue;
      l.x = at.x; l.z = at.z; const v = here.venue, dark = v.deck(at.x, at.z) === null ? MARKS[v.surface(at.x, at.z)] : undefined;
      if (!dark || far > 4) { l.pts = null; continue; } // taken somewhere else, or nothing to press
      const c = Math.cos(at.yaw), s = Math.sin(at.yaw), bx = at.x - s * 0.72, bz = at.z + c * 0.72, pts: number[] = [];
      for (const w of WHEELS) for (const e of [-HALF, HALF]) { const x = bx + c * (w + e), z = bz + s * (w + e); pts.push(x, floorOf(x, z) + 0.03, z); }
      if (l.pts) for (const k of [0, 1]) {
        const i = this.n++ % CAP; if (first < 0) first = i; many++;
        for (let j = 0; j < 6; j++) { this.pos[i * 12 + j] = l.pts[k * 6 + j]; this.pos[i * 12 + 6 + j] = pts[k * 6 + j]; }
        for (let j = 0; j < 4; j++) { this.born[i * 8 + j * 2] = clock; this.born[i * 8 + j * 2 + 1] = dark; }
      }
      l.pts = pts;
    }
    if (!many) return;
    for (const [a, k] of [[this.geo.attributes.position, 12], [this.geo.attributes.mark, 8]] as const) {
      const b = a as THREE.BufferAttribute; if (first + many <= CAP) b.addUpdateRange(first * k, many * k); else { b.clearUpdateRanges(); b.addUpdateRange(0, CAP * k); } b.needsUpdate = true;
    }
    this.geo.setDrawRange(0, Math.min(this.n, CAP) * 6);
  }
}
