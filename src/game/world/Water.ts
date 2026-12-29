import * as THREE from 'three';
import { POND, POND_LEVEL, SEA_LEVEL, pondSdf } from '../../../shared/range';
import { MIRROR } from './Mirror';
import { GRADING, HAZE, LIGHT, SUN } from './Light';

const vert = /* glsl */ `
attribute float shore; varying float vShore; varying vec3 vW;
void main(){ vShore = shore; vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const frag = /* glsl */ `
varying float vShore; varying vec3 vW;
uniform sampler2D uNoise; uniform samplerCube uSky; uniform float uTime, uScale, uFade;
uniform vec3 uSun, uHaze, uDeep, uShallow, uGlow, uGlint; uniform float uDay; uniform sampler2D uMirror; uniform float uDim; uniform mat4 uMirrorM; uniform float uLevel;
void main(){
  vec3 V = normalize(cameraPosition - vW);
  float dist = distance(cameraPosition, vW);
  vec2 p = vW.xz * uScale;
  vec2 a = texture2D(uNoise, p + vec2(uTime * .012, uTime * .007)).rg;
  vec2 b = texture2D(uNoise, p * 2.3 + vec2(-uTime * .017, uTime * .011)).gr;
  vec2 r = (a + b - 1.) * mix(.30, .07, smoothstep(40., 900., dist));
  vec3 N = normalize(vec3(r.x, 1., r.y));
  float f = .025 + .975 * pow(1. - max(dot(N, V), 0.), 5.);
  f = min(f, .82);
  vec3 R = reflect(-V, N); R.y = abs(R.y);
  vec3 sky = textureCube(uSky, vec3(-R.x, R.y, R.z)).rgb;
  if (abs(vW.y - uLevel) < .06) { vec4 m = uMirrorM * vec4(vW, 1.); vec2 uv = m.xy / m.w * .5 + .5 + r * vec2(.22, .5) * mix(1., .35, smoothstep(10., 160., dist)) * vec2(1., -.6); sky = texture2D(uMirror, clamp(uv, .002, .998)).rgb; }
  sky *= mix(1., uDim, min(1., uDay)); vec3 body = mix(uShallow, uDeep, smoothstep(0., 1., vShore));
  body *= (.85 + .3 * a.x) * uDay;
  vec3 c = mix(body, sky, f);
  c += uGlint * pow(max(dot(R, uSun), 0.), 240.) * 2.2;
  float foam = smoothstep(.09, .0, vShore) * smoothstep(.45, .62, a.x + .25 * sin(uTime * .7 + vShore * 60.));
  c = mix(c, vec3(.92) * uDay, foam * .7);
  c = mix(c, uHaze * (1. - .6 * pow(max(dot(-V, uSun), 0.), 5.)) + uGlow * pow(max(dot(-V, uSun), 0.), 5.), 1. - exp(-pow(dist * uFade, 2.)));
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function waterMaterial(noise: THREE.Texture, sky: THREE.CubeTexture, time: { value: number }, scale: number, deep: THREE.Color, shallow: THREE.Color, /** How bright what it reflects is: less under tall trees. */ dim = 1) {
  return new THREE.ShaderMaterial({
    vertexShader: vert, fragmentShader: frag,
    uniforms: { ...GRADING,
      uNoise: { value: noise }, uSky: { value: sky }, uTime: time, uScale: { value: scale }, uFade: { value: 0.00042 },
      uSun: { value: SUN }, uGlow: LIGHT.glow, uGlint: LIGHT.glint, uDay: LIGHT.day, uHaze: { value: HAZE }, uMirror: MIRROR.map, uMirrorM: MIRROR.matrix, uLevel: MIRROR.level, uDim: { value: dim }, uDeep: { value: deep }, uShallow: { value: shallow },
    },
  });
}

/** The sea out to the horizon. `depth` says how far from the shore a point is, 0..1. */
export function buildSea(noise: THREE.Texture, sky: THREE.CubeTexture, time: { value: number }, level: number, depth: (x: number, z: number) => number, /** Another sea: its middle, how fine it is drawn, and its colours. */ own?: { x: number; z: number; rings: number; seg: number; deep: THREE.Color; shallow: THREE.Color }): THREE.Mesh {
  // Sea: polar grid so the shoreline gradient has detail near land and none is wasted at the horizon.
  const pos: number[] = [], shore: number[] = [], idx: number[] = [];
  const RINGS = own?.rings ?? 40, SEG = own?.seg ?? 96;
  for (let i = 0; i <= RINGS; i++) {
    const r = 40 * Math.pow(6000 / 40, i / RINGS);
    for (let j = 0; j <= SEG; j++) {
      const a = (j / SEG) * Math.PI * 2, x = (own?.x ?? 0) + Math.cos(a) * r, z = Math.sin(a) * r + (own?.z ?? -150);
      pos.push(x, 0, z);
      shore.push(Math.min(1, Math.max(0, depth(x, z))));
    }
  }
  for (let i = 0; i < RINGS; i++) for (let j = 0; j < SEG; j++) {
    const a = i * (SEG + 1) + j, b = a + SEG + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const sea = new THREE.BufferGeometry();
  sea.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  sea.setAttribute('shore', new THREE.Float32BufferAttribute(shore, 1));
  sea.setIndex(idx);
  const seaMat = waterMaterial(noise, sky, time, 0.012, own?.deep ?? new THREE.Color(0.012, 0.135, 0.24), own?.shallow ?? new THREE.Color(0.10, 0.46, 0.46));
  seaMat.side = THREE.DoubleSide;
  const seaMesh = new THREE.Mesh(sea, seaMat);
  seaMesh.position.y = level;
  return seaMesh;
}

export function buildWater(noise: THREE.Texture, sky: THREE.CubeTexture, time: { value: number }): THREE.Group {
  const g = new THREE.Group();
  g.add(buildSea(noise, sky, time, SEA_LEVEL, (x, z) => Math.max(-x - 150, -z - 415 - Math.max(0, x) * 0.5) / 420));

  const pond = new THREE.PlaneGeometry(POND.rx * 3, POND.rd * 3, 24, 24).rotateX(-Math.PI / 2);
  const p = pond.attributes.position, s = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) s[i] = Math.min(1, Math.max(0.12, -pondSdf(p.getX(i) + POND.x, POND.d - p.getZ(i)) / 9));
  pond.setAttribute('shore', new THREE.BufferAttribute(s, 1));
  const pondMesh = new THREE.Mesh(pond, waterMaterial(noise, sky, time, 0.05, new THREE.Color(0.015, 0.09, 0.095), new THREE.Color(0.05, 0.17, 0.13)));
  pondMesh.position.set(POND.x, POND_LEVEL, -POND.d);
  g.add(pondMesh);
  return g;
}
