import * as THREE from 'three';
import type { Venue } from '../../../shared/venue';
import { through } from './looks';

const SIZES = { high: [124, 0.26, 9], medium: [84, 0.3, 6], low: [56, 0.34, 5] } as const;
const toss = (x: number, d: number, k: number): number => { const n = Math.sin(x * 127.1 + d * 311.7 + k * 74.7) * 43758.5453; return n - Math.floor(n); };
/** Slow hills and hollows in how high the grass stands, so that it looks grown and never planted. */
const lush = (x: number, z: number): number => 0.5 + 0.25 * Math.sin(x * 0.61 + Math.sin(z * 0.37) * 1.7) + 0.25 * Math.sin(z * 0.83 - x * 0.29 + 2);

/** Deep rough you can see: tufts standing in the grass all round the player, on a course that grows it. A square of them goes along, and each tuft belongs to its own spot of ground. */
export class Shag {
  readonly mesh: THREE.Mesh;
  private readonly n: number; private readonly cell: number; private readonly at: Float32Array; private readonly where: Int32Array; private readonly slot: THREE.InstancedBufferAttribute;
  private readonly here = { value: new THREE.Vector4() }; private readonly ball = { value: new THREE.Vector3(1e6, 0, 0) }; private cx = NaN; private cz = NaN; private left = 0;
  constructor(private readonly v: Venue, level: keyof typeof SIZES, time: { value: number }) {
    const [n, cell, blades] = SIZES[level], fine = level === 'high'; this.n = n; this.cell = cell; this.at = new Float32Array(n * n * 4); this.where = new Int32Array(n * n * 2).fill(1 << 30);
    const pos: number[] = [], col: number[] = [], nor: number[] = [], idx: number[] = [];
    for (let b = 0; b < blades; b++) {
      const a = (b / blades) * 6.283 + b * 1.7, r = cell * (0.1 + 0.28 * toss(b, 3, 1)), ox = Math.cos(a * 2.3) * r, oz = Math.sin(a * 2.3) * r, h = 0.7 + 0.45 * toss(b, 5, 2), w = fine ? 0.0065 : 0.011, lean = 0.03 + 0.06 * toss(b, 7, 3), sx = -Math.sin(a), sz = Math.cos(a), i = pos.length / 3;
      const put = (t: number, k: number, y: number, s: number) => { pos.push(ox + Math.cos(a) * lean * t + sx * w * k, y, oz + Math.sin(a) * lean * t + sz * w * k); col.push(s, s, s * 0.95); nor.push(Math.cos(a) * 0.35, 0.94, Math.sin(a) * 0.35); };
      put(0, -1, 0, 0.42); put(0, 1, 0, 0.42); if (fine) { put(0.35, -0.85, h * 0.62, 0.95); put(0.35, 0.85, h * 0.62, 0.95); put(1, 0, h, 1.35); idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2, i + 2, i + 3, i + 4); } else { put(1, 0, h, 1.3); idx.push(i, i + 1, i + 2); }
    }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    this.slot = new THREE.InstancedBufferAttribute(this.at, 4); this.slot.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aSpot', this.slot); g.instanceCount = n * n;
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.92, envMapIntensity: 0.5 }), far = (n * cell) / 2; this.here.value.w = far;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uHere: this.here, uBall: this.ball, uTime: time });
      s.vertexShader = 'attribute vec4 aSpot; uniform vec4 uHere; uniform vec3 uBall; uniform float uTime;\n' + s.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
        { float t = fract(sin(dot(floor(aSpot.xz * 9.), vec2(12.9898, 78.233))) * 43758.5453); vColor.rgb *= mix(vec3(.050, .108, .024), vec3(.120, .190, .046), t); vColor.rgb = mix(vColor.rgb, color.rgb * vec3(.300, .245, .110), step(.93, t) * .8); }`)
        .replace('#include <beginnormal_vertex>', `float turn = fract(sin(dot(aSpot.xz, vec2(39.35, 11.13))) * 43758.5453) * 6.2832, ct = cos(turn), st = sin(turn); vec3 objectNormal = vec3(ct * normal.x + st * normal.z, normal.y, ct * normal.z - st * normal.x);`)
        .replace('#include <begin_vertex>', `float gone = length(aSpot.xz - uHere.xz), up = aSpot.w * (1. - smoothstep(uHere.w * .66, uHere.w * .97, gone)) * smoothstep(.12, .5, length(aSpot.xz - uBall.xz));
        vec3 transformed = vec3(ct * position.x + st * position.z, 0., ct * position.z - st * position.x) * (up > .004 ? 1. + gone * .09 : 0.);
        transformed.xz += position.y * position.y * up * .16 * vec2(sin(uTime * 1.7 + aSpot.x * .7), cos(uTime * 1.3 + aSpot.z * .6));
        transformed += vec3(aSpot.x, aSpot.y + position.y * up - .012, aSpot.z);`);
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;').replace('#include <opaque_fragment>', through(0.42));
    };
    this.mesh = new THREE.Mesh(g, m); this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.name = 'shag';
  }
  /** Grass right at the ball is another matter: the tufts keep clear of it. */
  clear(x: number, z: number): void { this.ball.value.set(x, 0, z); }
  /** How high it stands at a spot; nought where it is mown, sand or woods. */
  private tall(x: number, z: number): number {
    if (this.v.surface(x, z) !== 'rough' || !this.v.thick!(x, z) || this.v.bunkerSdf(x, -z) < 0.3) return 0; return 0.09 + 0.18 * lush(x, z) * (0.45 + 0.9 * toss(x, z, 4));
  }
  /** Moves the square along with whoever is looking. New ground is sown a little at a time. */
  update(x: number, z: number, ms: number): void {
    const { n, cell, at, where } = this, cx = Math.round(x / cell), cz = Math.round(z / cell); this.here.value.x = x; this.here.value.z = z;
    if (cx !== this.cx || cz !== this.cz) { this.cx = cx; this.cz = cz; this.left = n * n; } if (!this.left) return;
    const until = performance.now() + ms, lx = cx - (n >> 1), lz = cz - (n >> 1); let sown = 0, late = false;
    // What is under the eyes first, then the rest.
    for (const reach of [n * 0.16, n]) for (let i = 0; i < n * n && !late; i++) {
      const a = i % n, b = (i / n) | 0, wx = lx + ((((a - lx) % n) + n) % n), wz = lz + ((((b - lz) % n) + n) % n); if (where[i * 2] === wx && where[i * 2 + 1] === wz || Math.abs(wx - cx) > reach || Math.abs(wz - cz) > reach) continue;
      if ((sown & 15) === 15 && performance.now() > until) { late = true; break; } sown++; where[i * 2] = wx; where[i * 2 + 1] = wz; const px = (wx + (toss(wx, wz, 5) - 0.5) * 0.9) * cell, pz = (wz + (toss(wx, wz, 6) - 0.5) * 0.9) * cell, h = this.tall(px, pz);
      at[i * 4] = px; at[i * 4 + 1] = h ? this.v.height(px, pz) : 0; at[i * 4 + 2] = pz; at[i * 4 + 3] = h;
    }
    if (!late) this.left = 0; if (sown) this.slot.needsUpdate = true;
  }
}
