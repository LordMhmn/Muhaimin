import * as THREE from 'three';
import type { BallEvent } from '../../shared/physics';
import type { Vec3 } from '../../shared/math';

const CAP = 260;

/** One pooled particle cloud for turf, sand and water splashes. */
export class Effects {
  private pos = new Float32Array(CAP * 3); private col = new Float32Array(CAP * 3); private size = new Float32Array(CAP); private alpha = new Float32Array(CAP);
  private vel = Array.from({ length: CAP }, () => new THREE.Vector3()); private life = new Float32Array(CAP); private span = new Float32Array(CAP).fill(1);
  private next = 0; private geo = new THREE.BufferGeometry(); private live = 0;
  private uniforms = { uPx: { value: 500 } };

  constructor(scene: THREE.Object3D) {
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1)); this.geo.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1));
    const m = new THREE.Points(this.geo, new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false,
      vertexShader: 'attribute vec3 color; attribute float size, alpha; uniform float uPx; varying vec3 vC; varying float vA; void main(){ vC=color; vA=alpha; vec4 v=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*v; gl_PointSize=clamp(size*uPx/-v.z,1.5,64.); }',
      fragmentShader: 'varying vec3 vC; varying float vA; void main(){ float d=length(gl_PointCoord-.5); if(d>.5) discard; gl_FragColor=vec4(vC,vA*smoothstep(.5,.25,d));\n#include <colorspace_fragment>\n}',
    }));
    m.frustumCulled = false; m.renderOrder = 4;
    scene.add(m);
  }

  private burst(p: Vec3, n: number, color: [number, number, number], speed: number, up: number, size: number, life: number, dir?: [number, number]): void {
    for (let i = 0; i < n; i++) {
      const k = this.next = (this.next + 1) % CAP, a = Math.random() * 6.28, s = speed * Math.random(), v = 0.8 + Math.random() * 0.4;
      this.pos.set([p.x, p.y, p.z], k * 3); this.col.set([color[0] * v, color[1] * v, color[2] * v], k * 3);
      this.vel[k].set(Math.cos(a) * s + (dir?.[0] ?? 0) * speed, up * (0.4 + Math.random() * 0.8), Math.sin(a) * s + (dir?.[1] ?? 0) * speed);
      this.size[k] = size * (0.6 + Math.random() * 0.8); this.life[k] = this.span[k] = life * (0.6 + Math.random() * 0.6);
    }
    this.live = Math.max(this.live, life * 1.3);
  }
  strike(p: Vec3, dir: [number, number], tee: boolean, _power = 1): void { if (!tee) this.burst(p, 26, [0.13, 0.24, 0.05], 1.4, 2.1, 0.013, 0.75, dir); else this.burst(p, 7, [0.5, 0.36, 0.2], 0.8, 1.3, 0.008, 0.5, dir); }
  /** Spray from a cart's wheels. */
  wheel(p: Vec3, wet: boolean, k: number): void { if (wet) this.burst(p, 9, [0.78, 0.88, 0.9], 1.6 * k + 0.4, 2.6 * k + 0.6, 0.11, 0.7); else this.burst(p, 5, [0.8, 0.7, 0.52], 0.9 * k + 0.2, 1.5 * k + 0.4, 0.07, 0.6); }
  /** Leaves knocked off a bush. */
  leaves(p: Vec3, k: number): void { this.burst(p, 10, [0.13, 0.27, 0.05], 1.3 * k + 0.5, 1.6 * k + 0.8, 0.075, 0.9); }
  ball(e: BallEvent): void {
    const k = Math.min(1, e.speed / 18);
    if (e.type === 'splash') { this.burst(e.pos, 46, [0.75, 0.87, 0.9], 2.2, 6.5, 0.22, 1.2); return; }
    if (e.type !== 'bounce' || e.speed < 2.5) return;
    if (e.surface === 'sand' || e.surface === 'beach') this.burst(e.pos, 34, [0.8, 0.7, 0.52], 2.4 * k + 0.4, 4.4 * k + 0.6, 0.14, 0.9);
    else this.burst(e.pos, Math.round(5 + 10 * k), [0.17, 0.3, 0.07], 1.4 * k, 2.6 * k, 0.07, 0.6);
  }
  update(dt: number, px: number): void {
    if (this.live <= 0) return;
    this.live -= dt; this.uniforms.uPx.value = px;
    for (let i = 0; i < CAP; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      this.life[i] -= dt;
      const v = this.vel[i]; v.y -= 9.8 * dt; v.multiplyScalar(1 - 1.2 * dt);
      this.pos[i * 3] += v.x * dt; this.pos[i * 3 + 1] += v.y * dt; this.pos[i * 3 + 2] += v.z * dt;
      this.alpha[i] = Math.max(0, Math.min(1, (this.life[i] / this.span[i]) * 1.8));
    }
    for (const n of ['position', 'color', 'size', 'alpha']) this.geo.attributes[n].needsUpdate = true;
  }
}
