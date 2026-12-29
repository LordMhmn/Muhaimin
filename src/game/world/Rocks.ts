import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GRADING } from './Light';
import type { Course } from '../../../shared/layout';
import { ROCKS } from '../../../shared/headland';
import { fbm2, noise2, rng } from '../../../shared/math';
import type { QualityLevel } from '../quality';
import { inSquares } from './split';

type V = [number, number, number];
/** Where an animal can lie or stand: the top of a rock. */
export interface Perch { x: number; y: number; z: number; r: number }
/** The rocks off the cliffs: the charted ones, and boulders at the foot of the land. The same for everybody. */
export function stones({ COAST, capeSdf }: Course): { x: number; z: number; rx: number; rz: number; h: number; seed: number; big: boolean }[] {
  const r = rng(5119), out: ReturnType<typeof stones> = ROCKS.map(([x, d, a, b], i) => ({ x, z: -d, rx: Math.max(5, a * 1.15), rz: Math.max(4.5, b * 1.15), h: 2.6 + Math.min(4.5, a * 0.35), seed: 40 + i, big: true }));
  for (let k = 0; k < COAST.length - 1; k++) {
    const p = COAST[k], q = COAST[k + 1], l = Math.hypot(q.x - p.x, q.d - p.d), nx = -(q.d - p.d) / l, nd = (q.x - p.x) / l;
    for (let a = r() * 9; a < l; a += 5 + r() * 11) { const o = r() < 0.72 ? -1 + r() * 7 : 8 + r() * 26, x = p.x + ((q.x - p.x) * a) / l + nx * o, d = p.d + ((q.d - p.d) * a) / l + nd * o; if (capeSdf(x, d) < -1.5) continue; const s = o > 8 ? 1.6 + r() * 3 : 0.7 + r() * r() * 2.6; out.push({ x, z: -d, rx: s * (0.9 + r() * 0.5), rz: s * (0.8 + r() * 0.5), h: s * (0.5 + r() * 0.5), seed: Math.floor(r() * 999), big: false }); }
  }
  return out;
}
/** Where the seals haul out. */
export const perches = (c: Course): Perch[] => stones(c).filter((s) => s.big).map((s) => ({ x: s.x, z: s.z, y: s.h, r: Math.min(s.rx, s.rz) }));
/** How high a big rock stands at a point, worked out the same way as it is drawn: a flat, tilted top broken off steeply. */
export function rockTop(s: { x: number; z: number; rx: number; rz: number; h: number; seed: number }, x: number, z: number): number {
  const u = (x - s.x) / s.rx, v = (z - s.z) / s.rz, e = Math.hypot(u, v) * (1 + 0.32 * noise2(Math.atan2(v, u) * 1.6 + s.seed, s.seed * 0.7));
  return s.h * (1 - Math.min(1, e) ** 4) * (0.72 + 0.22 * u * Math.sin(s.seed) + 0.16 * v * Math.cos(s.seed)) + fbm2(x * 0.5 + s.seed, z * 0.5, 3) * 0.5 - 0.35 - Math.max(0, e - 1) * 4;
}
const DARK: V = [0.055, 0.047, 0.038], STONE: V = [0.215, 0.17, 0.122], PALE: V = [0.4, 0.34, 0.25], WHITE: V = [0.62, 0.6, 0.54], mix = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export function rocks(c: Course, level: QualityLevel): THREE.Object3D {
  const parts: THREE.BufferGeometry[] = [], low = level === 'low', all = stones(c);
  all.forEach((s, i) => {
    if (low && !s.big && i % 2) return; const n = s.big ? (low ? 18 : 30) : 0; let g: THREE.BufferGeometry;
    if (s.big) { g = new THREE.PlaneGeometry(s.rx * 2.5, s.rz * 2.5, n, n).rotateX(-Math.PI / 2).translate(s.x, 0, s.z); const p = g.attributes.position; for (let k = 0; k < p.count; k++) p.setY(k, rockTop(s, p.getX(k), p.getZ(k))); }
    else { g = new THREE.IcosahedronGeometry(1, low ? 1 : 2); const p = g.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), w = 0.78 + 0.5 * noise2(x * 1.3 + s.seed, z * 1.3 + y * 1.7 + 9) + 0.12 * noise2(x * 4 + s.seed, z * 4 - y * 3); p.setXYZ(k, s.x + x * w * s.rx, -0.25 + Math.min(y * w, 0.8) * s.h * 1.25, s.z + z * w * s.rz); } }
    const flat = g.index ? g.toNonIndexed() : g; flat.deleteAttribute('uv'); flat.computeVertexNormals(); const p = flat.attributes.position, nn = flat.attributes.normal, col = new Float32Array(p.count * 3);
    for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), band = noise2(x * 0.24 + z * 0.17, y * 1.4 + s.seed); let q = mix(STONE, PALE, Math.max(0, band) * 0.9 + Math.max(0, nn.getY(k)) * 0.15); if (s.big) q = mix(q, WHITE, Math.max(0, Math.min(0.8, (nn.getY(k) - 0.75) * 3 * (noise2(x * 0.7, z * 0.7) + 0.35)))); q = mix(DARK, q, Math.max(0, Math.min(1, (y - 0.2) / 0.9 + band * 0.4))); col.set(q, k * 3); }
    flat.setAttribute('color', new THREE.BufferAttribute(col, 3)); parts.push(flat);
  });
  const group = new THREE.Group(), m = new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, envMapIntensity: 0.5 })); m.castShadow = true; m.receiveShadow = true; m.name = 'rocks'; group.add(inSquares(m, 120), surf(c, all.filter((s) => s.big || s.rx > 2)));
  return group;
}
/** White water washing in and out along the shore and round every rock. */
const TIDE = { value: 0 };
export const tide = (t: number, day: number): void => { TIDE.value = t; DAY.value = day; };
const DAY = { value: 1 };
function surf(c: Course, all: ReturnType<typeof stones>): THREE.Mesh {
  const pos: number[] = [], uv: number[] = [], idx: number[] = []; let run = 0;
  const strip = (l: { x: number; z: number; nx: number; nz: number }[], inner: number, outer: number) => { l.forEach((p, i) => { if (i) run += Math.hypot(p.x - l[i - 1].x, p.z - l[i - 1].z); const at = pos.length / 3; pos.push(p.x - p.nx * inner, 0.07, p.z - p.nz * inner, p.x + p.nx * outer, 0.07, p.z + p.nz * outer); uv.push(run, 0, run, 1); if (i) idx.push(at - 2, at - 1, at, at - 1, at + 1, at); }); run += 40; };
  const line: { x: number; z: number; nx: number; nz: number }[] = [], C = c.COAST; for (let k = 0; k < C.length - 1; k++) { const p = C[k], q = C[k + 1], l = Math.hypot(q.x - p.x, q.d - p.d), n = Math.max(1, Math.round(l / 9)); for (let i = 0; i < n; i++) line.push({ x: p.x + ((q.x - p.x) * i) / n, z: -(p.d + ((q.d - p.d) * i) / n), nx: -(q.d - p.d) / l, nz: -(q.x - p.x) / l }); }
  for (let k = 0; k < 2; k++) line.forEach((p, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], x = a.nx + p.nx * 2 + b.nx, z = a.nz + p.nz * 2 + b.nz, l = Math.hypot(x, z) || 1; p.nx = x / l; p.nz = z / l; });
  strip(line, 3, 15); for (const s of all) strip(Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * 6.2832; return { x: s.x + Math.cos(a) * s.rx * 0.95, z: s.z + Math.sin(a) * s.rz * 0.95, nx: Math.cos(a), nz: Math.sin(a) }; }), 0.6, s.big ? 6 : 2.6);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: TIDE, uDay: DAY, ...GRADING },
    vertexShader: 'varying vec2 vU; varying vec3 vW; void main(){ vU=uv; vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vU; varying vec3 vW; uniform float uTime,uDay;
      float h(vec2 p){ p=fract(p*vec2(.1031,.1130)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec2 p=vW.xz-vec2(3900.,0.); float lace=n(p*.55)*.5+n(p*1.5+uTime*.12)*.32+n(p*3.7)*.18, slow=n(vec2(vU.x*.035,3.))*6.28;
        float a=0.; for(int i=0;i<2;i++){ float t=fract(uTime*.085+float(i)*.5+slow*.16), at=mix(.95,.08,t), w=(vU.y-at); a+=smoothstep(.0,.03,w)*exp(-max(w,0.)*mix(5.,9.,t))*sin(3.14159*t)*smoothstep(.34,.62,lace+.12); }
        a+=(1.-smoothstep(.08,.42,vU.y))*smoothstep(.40,.60,lace)*.85; a*=smoothstep(0.,.06,vU.y+.03)*(1.-smoothstep(.8,1.,vU.y))*(1.-smoothstep(260.,900.,distance(cameraPosition,vW))*.6);
        gl_FragColor=vec4(vec3(.86,.9,.9)*uDay,clamp(a,0.,1.)*.86);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); m.name = 'surf'; m.renderOrder = 2; m.frustumCulled = false; return m;
}

/** The far side of the bay: long dry hills over the water to the south, blue with distance. */
export function bayHills(): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  for (const [x, z, wide, deep, high, seed] of [[4900, 3300, 3400, 900, 330, 3], [3500, 4300, 3000, 900, 260, 8], [6400, 2300, 1900, 1300, 420, 5]] as const) {
    const g = new THREE.PlaneGeometry(wide, deep, 70, 18).rotateX(-Math.PI / 2), p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const u = (p.getX(i) / wide) * 2, v = (p.getZ(i) / deep) * 2, ridge = 0.62 + 0.55 * fbm2(u * 3 + seed * 7, v * 1.4 + seed, 5), y = high * Math.max(0, 1 - Math.abs(u) ** 3) * Math.max(0, 1 - v * v) ** 0.8 * ridge; p.setY(i, y - 8); const wood = noise2(u * 14 + seed, v * 5) > 0 ? 1 : 0; col.set(y < 9 ? [0.42, 0.37, 0.28] : wood ? [0.035, 0.055, 0.032] : [0.15, 0.125, 0.06], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); g.translate(x, 0, z); parts.push(g);
  }
  return new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshLambertMaterial({ vertexColors: true }));
}
