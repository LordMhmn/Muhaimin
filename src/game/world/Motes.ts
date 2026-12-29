import * as THREE from 'three';
import { GRADING, LIGHT, SUN } from './Light';

/** Life in the air round the player: pollen and dust that light up toward the sun, small insects, and now and then a falling leaf. */
export class Motes {
  readonly points: THREE.Points; private u;
  constructor(count: number, time: { value: number }) {
    const seed = new Float32Array(count * 4), pos = new Float32Array(count * 3); for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    this.u = { ...GRADING, uTime: time, uAt: { value: new THREE.Vector3() }, uFloor: { value: 0 }, uPx: { value: 600 }, uWind: { value: new THREE.Vector2() }, uSun: { value: SUN }, uGlint: LIGHT.glint, uDay: LIGHT.day };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, vertexShader: /* glsl */ `
        attribute vec4 seed; uniform float uTime, uFloor, uPx; uniform vec3 uAt, uSun, uGlint; uniform float uDay; uniform vec2 uWind; varying vec4 vC; varying float vLeaf, vTurn;
        void main(){
          float leaf = step(.93, seed.w), t = uTime; vec3 box = leaf > .5 ? vec3(44., 11., 44.) : vec3(18., 5., 18.);
          vec3 p = seed.xyz * box; p.xz += uWind * (leaf > .5 ? 1. : .35);
          p += leaf > .5 ? vec3(sin(t * 1.3 + seed.x * 40.) * .7, -t * (.55 + seed.y * .4), cos(t * 1.1 + seed.z * 40.) * .7) : vec3(sin(t * .7 + seed.y * 50.) * .5, sin(t * .4 + seed.x * 50.) * .5, cos(t * .6 + seed.z * 50.) * .5);
          vec3 o = vec3(uAt.x, uFloor, uAt.z) - vec3(box.x * .5, 0., box.z * .5); p = o + mod(p - o, box);
          vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; vec3 ray = normalize(p - cameraPosition); float glow = pow(max(dot(ray, uSun), 0.), 4.), d = -v.z, edge = 1. - smoothstep(.36, .5, max(abs(p.x - uAt.x) / box.x, abs(p.z - uAt.z) / box.z));
          gl_PointSize = clamp((leaf > .5 ? .075 : .009 + seed.w * .008) * uPx / d, 1.2, 40.); vLeaf = leaf; vTurn = t * (1.5 + seed.x * 2.) + seed.z * 9.;
          vC = leaf > .5 ? vec4(mix(vec3(.24, .2, .04), vec3(.09, .19, .035), seed.x) * uDay, .95) : vec4(uGlint * vec3(1.5, 1.34, 1.) * (.55 + 2.2 * glow), .16 + .62 * glow); vC.a *= edge * smoothstep(.5, 1.6, d);
        }`,
      fragmentShader: /* glsl */ `varying vec4 vC; varying float vLeaf, vTurn; void main(){ vec2 q = gl_PointCoord - .5; if (vLeaf > .5) { float c = cos(vTurn), s = sin(vTurn); q = mat2(c, -s, s, c) * q; q.y *= 1.6 + 1.4 * abs(sin(vTurn * .7)); if (length(q) > .42 - .5 * abs(q.x) * abs(q.x)) discard; }
        gl_FragColor = vec4(vC.rgb, vC.a * (vLeaf > .5 ? 1. : smoothstep(.5, .1, length(q))));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    })); this.points.frustumCulled = false; this.points.renderOrder = 3;
  }
  private blown = new THREE.Vector2(); private then = 0;
  update(cam: THREE.PerspectiveCamera, floor: number, t: number, wind: { to: number; speed: number }, px: number): void {
    const dt = Math.min(0.1, Math.max(0, t - this.then)); this.then = t; const a = (wind.to * Math.PI) / 180; this.blown.x += Math.sin(a) * wind.speed * dt; this.blown.y -= Math.cos(a) * wind.speed * dt;
    this.u.uWind.value.copy(this.blown); this.u.uAt.value.copy(cam.position); this.u.uFloor.value = floor; this.u.uPx.value = px;
  }
}
