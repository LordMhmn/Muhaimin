import * as THREE from 'three';
import { GRADING, LIGHT } from './Light';

const FALL = 9.5;
/** Rain round the player: short streaks that slant with the wind, and small rings where drops hit the ground. Everything moves on the graphics card. */
export class Rain {
  readonly group = new THREE.Group(); private u;
  constructor(count: number, time: { value: number }) {
    const seed = new Float32Array(count * 2 * 4), end = new Float32Array(count * 2); for (let i = 0; i < count; i++) { const s = [Math.random(), Math.random(), Math.random(), Math.random()]; for (const k of [0, 1]) { seed.set(s, (i * 2 + k) * 4); end[i * 2 + k] = k; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 6), 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 4)); g.setAttribute('end', new THREE.BufferAttribute(end, 1));
    this.u = { ...GRADING, uTime: time, uAt: { value: new THREE.Vector3() }, uFloor: { value: 0 }, uWind: { value: new THREE.Vector2() }, uBlown: { value: new THREE.Vector2() }, uDay: LIGHT.day };
    const lines = new THREE.LineSegments(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, vertexShader: /* glsl */ `
      attribute vec4 seed; attribute float end; uniform float uTime, uFloor; uniform vec3 uAt; uniform vec2 uWind, uBlown; varying float vA;
      void main(){
        vec3 box = vec3(26., 13., 26.), vel = vec3(uWind.x, -${FALL.toFixed(1)} * (.85 + .3 * seed.w), uWind.y);
        vec3 p = seed.xyz * box; p.y += vel.y * uTime; p.xz += uBlown;
        vec3 o = vec3(uAt.x, uAt.y - 5., uAt.z) - vec3(box.x * .5, 0., box.z * .5); p = o + mod(p - o, box);
        float d = distance(p, uAt); p += vel * (.034 + .012 * seed.w) * end;
        vA = (1. - smoothstep(8., 13., d)) * smoothstep(.5, 1.6, d) * (end > .5 ? .5 : .12); if (p.y < uFloor) vA = 0.;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`, fragmentShader: /* glsl */ `uniform float uDay; varying float vA; void main(){ gl_FragColor = vec4(vec3(.72, .78, .84) * (.12 + .88 * uDay), vA);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
    lines.frustumCulled = false; lines.renderOrder = 4; this.group.add(lines); this.group.visible = false;
  }
  update(cam: THREE.PerspectiveCamera, floor: number, dt: number, wind: { to: number; speed: number }): void {
    const a = (wind.to * Math.PI) / 180, w = this.u.uWind.value.set(Math.sin(a) * wind.speed * 0.6, -Math.cos(a) * wind.speed * 0.6); this.u.uBlown.value.addScaledVector(w, dt); this.u.uAt.value.copy(cam.position); this.u.uFloor.value = floor;
  }
}
