import * as THREE from 'three';
import { GRADING, LIGHT, SUN } from './world/Light';

const quad = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const DEPTH = /* glsl */ `
uniform sampler2D uDepth; uniform mat4 uInv; uniform vec2 uNF;
float eye(vec2 uv){ float z = texture2D(uDepth, uv).r * 2. - 1.; return 2. * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); }
vec3 at(vec2 uv, float d){ vec4 p = uInv * vec4(uv * 2. - 1., 0., 1.); vec3 r = p.xyz / p.w; return r * (d / -r.z); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }`;
/** How much sky each spot can see: dark in the corners where a trunk, a bush or a shoe meets the ground. */
const occlusion = (n: number) => /* glsl */ `
varying vec2 vUv; uniform vec2 uPx; uniform float uFocal; ${DEPTH}
void main(){
  float d = eye(vUv); if (d > 240.) { gl_FragColor = vec4(1., 1., 1., 1.); return; }
  vec3 p = at(vUv, d);
  vec2 q = uPx * 1.5; float dl = eye(vUv - vec2(q.x, 0.)), dr = eye(vUv + vec2(q.x, 0.)), db = eye(vUv - vec2(0., q.y)), dt = eye(vUv + vec2(0., q.y));
  vec3 ex = abs(dl - d) < abs(dr - d) ? p - at(vUv - vec2(q.x, 0.), dl) : at(vUv + vec2(q.x, 0.), dr) - p, ey = abs(db - d) < abs(dt - d) ? p - at(vUv - vec2(0., q.y), db) : at(vUv + vec2(0., q.y), dt) - p;
  vec3 N = normalize(cross(ex, ey));
  // Wider the further away it is: hands and shoes up close, whole bushes across the fairway.
  float R = clamp(d * .055, .12, 3.2), reach = min(R * uFocal / d, .16), turn = ign(gl_FragCoord.xy) * 6.2832, sum = 0.;
  for (int i = 0; i < ${n}; i++) {
    float f = (float(i) + .5) / ${n}., a = float(i) * 2.39996 + turn; vec2 uv = vUv + vec2(cos(a), sin(a)) * vec2(uPx.x / uPx.y, 1.) * reach * f;
    float e = eye(uv); vec3 v = at(uv, e) - p; float l = dot(v, v);
    sum += max(dot(v, N) - .012 * d * .12 - .004, 0.) / (l + .02 * R * R) * smoothstep(1., .25, sqrt(l) / R) * R;
  }
  float ao = clamp(1. - sum * 1.55 / ${n}., 0., 1.);
  gl_FragColor = vec4(mix(ao, 1., smoothstep(90., 240., d)), clamp(d / 240., 0., 1.), 0., 1.);
}`;
const soften = /* glsl */ `
varying vec2 vUv; uniform sampler2D uAo; uniform vec2 uPx;
void main(){ vec2 c = texture2D(uAo, vUv).rg; float s = 0., w = 0.;
  for (int i = -2; i < 2; i++) for (int j = -2; j < 2; j++) { vec2 a = texture2D(uAo, vUv + (vec2(i, j) + .5) * uPx).rg; float k = exp(-abs(a.g - c.g) / (c.g * .06 + .0008)) + .0001; s += a.r * k; w += k; }
  gl_FragColor = vec4(s / w, c.g, 0., 1.); }`;
/** Shafts of sun: the bright sky smeared away from the sun, and stopped by whatever stands in front of it. */
const shafts = /* glsl */ `
varying vec2 vUv; uniform sampler2D uScene, uDepth; uniform vec2 uSunAt; uniform float uAspect;
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
void main(){
  vec2 step = (uSunAt - vUv) * .82 / 28., uv = vUv + step * ign(gl_FragCoord.xy); float s = 0., k = 1.;
  for (int i = 0; i < 28; i++) { uv += step; vec2 e = (uv - uSunAt) * vec2(uAspect, 1.); vec2 in01 = step(vec2(0.), uv) * step(uv, vec2(1.));
    float sky = in01.x * in01.y > 0. ? smoothstep(.99999, 1., texture2D(uDepth, uv).r) : .6; s += sky * exp(-dot(e, e) * 5.) * k; k *= .955; }
  gl_FragColor = vec4(vec3(s / 28.), 1.);
}`.replace('vec2 step =', 'vec2 go =').replace('uv = vUv + step *', 'uv = vUv + go *').replace('uv += step;', 'uv += go;');
const last = /* glsl */ `
varying vec2 vUv; uniform sampler2D uScene, uAo, uRays; uniform float uSunny, uAoOn; uniform vec3 uBeams;
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
void main(){
  vec3 c = texture2D(uScene, vUv).rgb; float ao = mix(1., texture2D(uAo, vUv).r, uAoOn), l = dot(c, vec3(.2126, .7152, .0722));
  // Mostly shade that darkens; what the sun strikes directly keeps its light. A trace of green is thrown back up from the turf.
  c *= mix(vec3(ao), vec3(1.), smoothstep(.25, 1.4, l) * .7) + vec3(.02, .035, .01) * (1. - ao);
  c += uBeams * texture2D(uRays, vUv).r * uSunny;
  vec2 v = vUv - .5; c *= 1. - .3 * smoothstep(.16, .62, dot(v, v) * 1.25);
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb += (ign(gl_FragCoord.xy + 3.7) - .5) / 255.;
}`;

interface Targets { w: number; h: number; scene: THREE.WebGLRenderTarget; ao: THREE.WebGLRenderTarget; ao2: THREE.WebGLRenderTarget; rays: THREE.WebGLRenderTarget }
/** Draws the world into a high-range picture first, adds shade and sunbeams from its depth, then grades it onto the screen. */
export class Post {
  private sets = new Map<string, Targets>(); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private scene = new THREE.Scene(); private mesh: THREE.Mesh;
  private ao: THREE.ShaderMaterial; private blur: THREE.ShaderMaterial; private rays: THREE.ShaderMaterial; private out: THREE.ShaderMaterial;
  constructor(private r: THREE.WebGLRenderer, private samples: number, taps: number, /** Smooth edges only: no shade and no sunbeams. */ private bare = false) {
    const m = (fragmentShader: string, uniforms: Record<string, unknown>, toneMapped = false) => new THREE.ShaderMaterial({ vertexShader: quad, fragmentShader, depthTest: false, depthWrite: false, toneMapped, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])) });
    this.ao = m(occlusion(taps), { uDepth: null, uInv: new THREE.Matrix4(), uNF: new THREE.Vector2(), uPx: new THREE.Vector2(), uFocal: 1 }); this.blur = m(soften, { uAo: null, uPx: new THREE.Vector2() });
    this.rays = m(shafts, { uScene: null, uDepth: null, uSunAt: new THREE.Vector2(), uAspect: 1 }); this.out = m(last, { uScene: null, uAo: null, uRays: null, uSunny: 0, uAoOn: 1, uBeams: LIGHT.rays.value }, true); Object.assign(this.out.uniforms, GRADING);
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.out); this.mesh.frustumCulled = false; this.scene.add(this.mesh);
  }
  private targets(slot: string, w: number, h: number): Targets {
    const had = this.sets.get(slot); if (had && had.w === w && had.h === h) return had; if (had) this.free(had);
    const depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType), small = (k: number, type: THREE.TextureDataType) => new THREE.WebGLRenderTarget(Math.ceil(w / k), Math.ceil(h / k), { type, depthBuffer: false });
    const t = { w, h, scene: new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.samples, depthTexture }), ao: small(2, THREE.HalfFloatType), ao2: small(2, THREE.HalfFloatType), rays: small(4, THREE.UnsignedByteType) }; this.sets.set(slot, t); return t;
  }
  private free(t: Targets): void { t.scene.depthTexture?.dispose(); for (const k of [t.scene, t.ao, t.ao2, t.rays]) k.dispose(); }
  private pass(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null): void { this.mesh.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }
  /** `slot` keeps a second size, for clips, from throwing away the first. `shade` is left out through the rangefinder, where everything is far. */
  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera, w: number, h: number, slot = 'main', shade = true): void {
    if (this.bare) shade = false; const r = this.r, t = this.targets(slot, w, h), auto = r.shadowMap.autoUpdate;
    r.setRenderTarget(t.scene); r.render(scene, cam); const { calls, triangles } = r.info.render; r.shadowMap.autoUpdate = false;
    if (shade) {
      const u = this.ao.uniforms; u.uDepth.value = t.scene.depthTexture; u.uInv.value.copy(cam.projectionMatrixInverse); u.uNF.value.set(cam.near, cam.far); u.uPx.value.set(1 / t.ao.width, 1 / t.ao.height); u.uFocal.value = cam.projectionMatrix.elements[5] / 2; this.pass(this.ao, t.ao);
      this.blur.uniforms.uAo.value = t.ao.texture; this.blur.uniforms.uPx.value.set(1 / t.ao.width, 1 / t.ao.height); this.pass(this.blur, t.ao2);
    }
    // Only when the sun is in front, fading as it leaves the picture.
    const facing = cam.getWorldDirection(DIR).dot(SUN), sunny = THREE.MathUtils.smoothstep(facing, 0.25, 0.8) * (LIGHT.rays.value.x > 0 && !this.bare ? 0.34 : 0);
    if (sunny > 0.004) { AT.copy(SUN).multiplyScalar(1000).add(cam.position).project(cam); const u = this.rays.uniforms; u.uDepth.value = t.scene.depthTexture; u.uSunAt.value.set(AT.x / 2 + 0.5, AT.y / 2 + 0.5); u.uAspect.value = w / h; this.pass(this.rays, t.rays); }
    const o = this.out.uniforms; o.uScene.value = t.scene.texture; o.uAo.value = t.ao2.texture; o.uRays.value = t.rays.texture; o.uSunny.value = sunny > 0.004 ? sunny : 0; o.uAoOn.value = shade ? 1 : 0;
    this.pass(this.out, null); r.shadowMap.autoUpdate = auto; this.drawn = { calls, triangles };
  }
  /** What the world itself took to draw. */ drawn = { calls: 0, triangles: 0 };
  /** Builds every material for the picture it will really be drawn into, so nothing stutters on first sight. */
  prepare(scene: THREE.Scene, cam: THREE.PerspectiveCamera): void { this.r.setRenderTarget(this.targets('drone', 64, 36).scene); this.r.compile(scene, cam); this.r.setRenderTarget(null); }
  drop(slot: string): void { const t = this.sets.get(slot); if (t) { this.free(t); this.sets.delete(slot); } }
  dispose(): void { for (const t of this.sets.values()) this.free(t); this.sets.clear(); for (const m of [this.ao, this.blur, this.rays, this.out]) m.dispose(); this.mesh.geometry.dispose(); }
}
const DIR = new THREE.Vector3(), AT = new THREE.Vector3();
