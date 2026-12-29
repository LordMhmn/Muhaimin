import { GRADING, LIGHT } from './world/Light';
import * as THREE from 'three';
import type { BallEvent } from '../../shared/physics';
import type { Vec3 } from '../../shared/math';

const CAP = 520, RINGS = 8;
/** What a speck is: a blade of grass, a crumb of earth, a puff of dust, a drop of water, a leaf. */
const BLADE = 0, CRUMB = 1, DUST = 2, DROP = 3, LEAF = 4;
interface Burst { n: number; kind: number; color: [number, number, number]; /** Outward and upward speed. */ out: number; up: number; size: number; life: number; dir?: [number, number]; /** How strongly it follows `dir`. */ along?: number; wide?: number; alpha?: number }

/** Everything the ball, clubs and wheels throw up, in one draw, with rings spreading on water beside it. */
export class Effects {
  private pos = new Float32Array(CAP * 3); private col = new Float32Array(CAP * 3); private look = new Float32Array(CAP * 4); private vel = new Float32Array(CAP * 3);
  private life = new Float32Array(CAP); private span = new Float32Array(CAP).fill(1); private size = new Float32Array(CAP); private kind = new Uint8Array(CAP); private solid = new Float32Array(CAP); private turn = new Float32Array(CAP); private floor = new Float32Array(CAP);
  private next = 0; private live = 0; private geo = new THREE.BufferGeometry(); private u = { ...GRADING, uPx: { value: 500 }, uDay: LIGHT.day }; private rings: { m: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; age: number; wait: number; size: number }[] = []; private ring = 0;
  constructor(scene: THREE.Object3D) {
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3)); this.geo.setAttribute('look', new THREE.BufferAttribute(this.look, 4));
    const m = new THREE.Points(this.geo, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: 'attribute vec3 color; attribute vec4 look; uniform float uPx; varying vec3 vC; varying vec3 vL; void main(){ vC=color; vL=look.yzw; vec4 v=modelViewMatrix*vec4(position,1.); gl_Position=look.y<=0.?vec4(2.,2.,2.,1.):projectionMatrix*v; gl_PointSize=clamp(look.x*uPx/-v.z,1.5,180.); }',
      fragmentShader: /* glsl */ `uniform float uDay; varying vec3 vC; varying vec3 vL; void main(){ vec2 q=(gl_PointCoord-.5)*2.; float c=cos(vL.z),s=sin(vL.z),a=1.; q=mat2(c,-s,s,c)*q; vec3 col=vC; int k=int(vL.y+.5);
        if(k==0){ float w=.16*(1.-abs(q.y)); if(abs(q.x-.18*q.y*q.y)>w) discard; col*=.8+.5*step(0.,q.x); }
        else if(k==1){ float r=length(q)*(1.+.22*sin(atan(q.y,q.x)*3.+vL.z)); if(r>.8) discard; col*=.75+.5*clamp(-q.y,0.,1.); }
        else if(k==2){ float r=length(q); a=smoothstep(1.,.0,r); a*=a; }
        else if(k==3){ float r=length(q*vec2(1.5,1.)); if(r>1.) discard; a=smoothstep(1.,.6,r); col=mix(col,vec3(1.4),smoothstep(.45,.0,length(q-vec2(-.2,-.35)))); }
        else { q.y*=1.+1.2*abs(sin(vL.z*1.7)); float w=.42*(1.-q.x*q.x); if(abs(q.y)>w||abs(q.x)>.95) discard; col*=abs(q.y)<.05?1.35:.85+.3*step(0.,q.y); }
        gl_FragColor=vec4(col*mix(.45,1.,uDay),a*vL.x);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }));
    m.frustumCulled = false; m.renderOrder = 4; scene.add(m);
    const flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    for (let i = 0; i < RINGS; i++) {
      const r = new THREE.Mesh(flat, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...GRADING, uT: { value: 0 }, uDay: LIGHT.day }, vertexShader: 'varying vec2 v; void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: 'varying vec2 v; uniform float uT, uDay; void main(){ float r=length(v), a=0.; for(int i=0;i<3;i++){ float at=uT*(1.-float(i)*.24); a+=smoothstep(.055,.0,abs(r-at))*step(.02,at)*(1.-float(i)*.3); } gl_FragColor=vec4(vec3(.8,.92,.96)*mix(.35,1.,uDay),a*.5*(1.-uT)*smoothstep(1.,.9,r));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); r.visible = false; r.renderOrder = 3; scene.add(r); this.rings.push({ m: r, age: 9, wait: 0, size: 1 });
    }
  }
  private burst(p: Vec3, b: Burst): void {
    for (let i = 0; i < b.n; i++) {
      const k = this.next = (this.next + 1) % CAP, a = Math.random() * 6.28, s = b.out * Math.sqrt(Math.random()), v = 0.75 + Math.random() * 0.5, w = b.wide ?? 0, go = (b.along ?? 1) * b.out * (0.4 + Math.random() * 0.8);
      this.pos.set([p.x + Math.cos(a) * w * Math.random(), p.y + 0.01, p.z + Math.sin(a) * w * Math.random()], k * 3); this.col.set([b.color[0] * v, b.color[1] * v, b.color[2] * v], k * 3);
      this.vel.set([Math.cos(a) * s + (b.dir?.[0] ?? 0) * go, b.up * (0.3 + Math.random() * 0.9), Math.sin(a) * s + (b.dir?.[1] ?? 0) * go], k * 3);
      this.kind[k] = b.kind; this.size[k] = b.size * (0.6 + Math.random() * 0.8); this.life[k] = this.span[k] = b.life * (0.6 + Math.random() * 0.6); this.solid[k] = b.alpha ?? 1; this.turn[k] = Math.random() * 6.28; this.floor[k] = p.y - 0.015;
    }
    this.live = Math.max(this.live, b.life * 1.3);
  }
  private ripple(p: Vec3, size: number, wait = 0): void { const r = this.rings[this.ring++ % RINGS]; r.age = 0; r.wait = wait; r.size = size; r.m.position.set(p.x, p.y + 0.03, p.z); this.live = Math.max(this.live, wait + 3); }
  /** Club through the ground, or through a peg. `sand` for a bunker. */
  strike(p: Vec3, dir: [number, number], tee: boolean, power = 1, sand = false): void {
    if (sand) { this.burst(p, { n: 70, kind: CRUMB, color: [0.62, 0.52, 0.36], out: 1.6, up: 3.6 * power + 0.8, size: 0.012, life: 0.95, dir, along: 1.7, wide: 0.08 }); this.burst(p, { n: 16, kind: DUST, color: [0.72, 0.63, 0.47], out: 0.9, up: 1.8 * power + 0.3, size: 0.34, life: 0.9, dir, along: 1.8, alpha: 0.4 }); return; }
    if (tee) { this.burst(p, { n: 9, kind: BLADE, color: [0.14, 0.27, 0.055], out: 0.7, up: 1.2, size: 0.03, life: 0.6, dir }); this.burst(p, { n: 4, kind: DUST, color: [0.55, 0.52, 0.42], out: 0.4, up: 0.4, size: 0.16, life: 0.5, dir, along: 2, alpha: 0.13 }); return; }
    this.burst(p, { n: Math.round(14 + 24 * power), kind: BLADE, color: [0.15, 0.29, 0.055], out: 1.3, up: 2.4 * power + 0.5, size: 0.034, life: 0.95, dir, along: 1.4, wide: 0.05 });
    this.burst(p, { n: Math.round(8 + 14 * power), kind: CRUMB, color: [0.085, 0.052, 0.026], out: 1.1, up: 2.2 * power + 0.4, size: 0.012, life: 0.9, dir, along: 1.7, wide: 0.04 });
    this.burst(p, { n: 5, kind: DUST, color: [0.3, 0.27, 0.18], out: 0.5, up: 0.5, size: 0.24, life: 0.6, dir, along: 2.2, alpha: 0.12 * power });
  }
  /** Spray from a cart's wheels. */
  wheel(p: Vec3, wet: boolean, k: number): void {
    if (wet) { this.burst(p, { n: 12, kind: DROP, color: [0.6, 0.75, 0.8], out: 1.6 * k + 0.4, up: 2.8 * k + 0.6, size: 0.04, life: 0.75, alpha: 0.8 }); this.burst(p, { n: 2, kind: DUST, color: [0.8, 0.9, 0.93], out: 0.8, up: 1.2 * k, size: 0.5, life: 0.6, alpha: 0.3 }); if (Math.random() < 0.4) this.ripple(p, 0.9); }
    else { this.burst(p, { n: 6, kind: CRUMB, color: [0.62, 0.52, 0.36], out: 0.9 * k + 0.2, up: 1.6 * k + 0.4, size: 0.018, life: 0.6 }); this.burst(p, { n: 2, kind: DUST, color: [0.72, 0.63, 0.47], out: 0.5, up: 0.6 * k + 0.2, size: 0.5, life: 1, alpha: 0.28 }); }
  }
  /** Leaves knocked off a bush or out of a crown. */
  leaves(p: Vec3, k: number): void { this.burst(p, { n: Math.round(8 + 14 * k), kind: LEAF, color: [0.12, 0.25, 0.045], out: 1.3 * k + 0.5, up: 1.7 * k + 0.7, size: 0.075, life: 1.9, wide: 0.3 }); this.burst(p, { n: 3, kind: BLADE, color: [0.2, 0.15, 0.08], out: 1, up: 1, size: 0.07, life: 0.9 }); }
  /** A club brought down on the grass in temper. */
  slam(p: Vec3): void { this.strike(p, [0, 0], false, 0.9); this.burst(p, { n: 5, kind: DUST, color: [0.36, 0.32, 0.22], out: 1.2, up: 0.4, size: 0.34, life: 0.7, alpha: 0.22 }); }
  ball(e: BallEvent): void {
    const k = Math.min(1, e.speed / 18);
    if (e.type === 'splash') {
      this.burst(e.pos, { n: 46, kind: DROP, color: [0.6, 0.76, 0.82], out: 1.5, up: 5.2 * k + 2.2, size: 0.055, life: 1.25, wide: 0.1, alpha: 0.9 }); this.burst(e.pos, { n: 26, kind: DROP, color: [0.7, 0.84, 0.88], out: 3, up: 2.6 * k + 1, size: 0.04, life: 0.9, wide: 0.15, alpha: 0.8 }); this.burst(e.pos, { n: 7, kind: DUST, color: [0.85, 0.93, 0.95], out: 0.7, up: 3 * k + 0.8, size: 0.7, life: 0.8, alpha: 0.35 });
      this.ripple(e.pos, 3.4); this.ripple(e.pos, 2.2, 0.45); return;
    }
    if (e.type === 'leaves' || e.type === 'bush') { this.leaves(e.pos, k); return; }
    if (e.type === 'trunk') { this.burst(e.pos, { n: 10, kind: CRUMB, color: [0.24, 0.17, 0.1], out: 1.4, up: 1.2, size: 0.025, life: 0.7 }); this.burst(e.pos, { n: 2, kind: DUST, color: [0.45, 0.38, 0.28], out: 0.4, up: 0.3, size: 0.4, life: 0.7, alpha: 0.25 }); return; }
    if (e.type !== 'bounce' || e.speed < 2.5) return;
    if (e.surface === 'sand' || e.surface === 'beach') { this.burst(e.pos, { n: 44, kind: CRUMB, color: [0.64, 0.54, 0.38], out: 1.9 * k + 0.4, up: 4.4 * k + 0.6, size: 0.024, life: 0.95 }); this.burst(e.pos, { n: 6, kind: DUST, color: [0.74, 0.65, 0.49], out: 0.9, up: 1.2 * k, size: 0.7, life: 1.1, alpha: 0.35 }); }
    else if (e.surface === 'path') this.burst(e.pos, { n: 2, kind: DUST, color: [0.55, 0.52, 0.46], out: 0.5, up: 0.3, size: 0.3, life: 0.5, alpha: 0.3 });
    else { this.burst(e.pos, { n: Math.round(6 + 12 * k), kind: BLADE, color: [0.16, 0.3, 0.06], out: 1.4 * k + 0.2, up: 2.4 * k + 0.3, size: 0.06, life: 0.7 }); if (k > 0.4) this.burst(e.pos, { n: 5, kind: CRUMB, color: [0.09, 0.055, 0.028], out: 1.2 * k, up: 2.2 * k, size: 0.03, life: 0.7 }); }
  }
  update(dt: number, px: number): void {
    if (this.live <= 0) return; this.live -= dt; this.u.uPx.value = px;
    for (const r of this.rings) { if ((r.wait -= dt) > 0) continue; r.age += dt; const t = r.age / 2.4; r.m.visible = t < 1; if (t < 1) { r.m.material.uniforms.uT.value = Math.sqrt(t); r.m.scale.setScalar(r.size); } }
    for (let i = 0; i < CAP; i++) {
      const j = i * 3, o = i * 4; if (this.life[i] <= 0) { this.look[o + 1] = 0; continue; }
      this.life[i] -= dt; const u = Math.max(0, this.life[i] / this.span[i]), kd = this.kind[i], v = this.vel, drag = Math.exp(-dt * (kd === DUST ? 3.2 : kd === LEAF ? 3 : kd === BLADE ? 1.9 : 0.7));
      v[j + 1] -= (kd === DUST ? 0.5 : kd === LEAF ? 2.6 : 9.8) * dt; v[j] *= drag; v[j + 1] *= kd === DUST || kd === LEAF ? drag : 1; v[j + 2] *= drag;
      if (kd === LEAF) { v[j] += Math.sin(this.turn[i] * 1.3) * 2 * dt; v[j + 2] += Math.cos(this.turn[i]) * 2 * dt; }
      for (let a = 0; a < 3; a++) this.pos[j + a] += v[j + a] * dt; if (this.pos[j + 1] < this.floor[i] && v[j + 1] < 0 && kd !== DUST && kd !== LEAF) { this.pos[j + 1] = this.floor[i]; v[j] = v[j + 1] = v[j + 2] = 0; if (kd === DROP) this.life[i] = 0; }
      this.turn[i] += dt * (kd === LEAF ? 3.4 : kd === BLADE ? 7 : kd === CRUMB ? 5 : 0.3) * (v[j + 1] === 0 && v[j] === 0 ? 0 : 1);
      this.look[o] = this.size[i] * (kd === DUST ? 1 + (1 - u) * 1.9 : 1); this.look[o + 1] = this.solid[i] * Math.min(1, u * (kd === DUST ? 1.1 : 3)); this.look[o + 2] = kd; this.look[o + 3] = kd === DROP ? 0 : this.turn[i];
    }
    for (const n of ['position', 'color', 'look']) this.geo.attributes[n].needsUpdate = true;
  }
}
