import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm2, rng } from '../../../shared/math';
import {
  PALMS, SEA_LEVEL, TEE_HALF_WIDTH, bunkerSdf, fairwayHalfWidth, fairwaySdf, greenSdf, groundHeight, pondSdf, teeSdf, trunkCurve,
} from '../../../shared/range';
import type { Quality } from '../quality';
import { SUN } from './Sky';

type V = [number, number, number];

/** Collects coloured triangles with hand-set normals: foliage looks soft when lit as one volume, not as flat cards. */
class Leaves {
  pos: number[] = []; nor: number[] = []; col: number[] = [];
  tri(a: V, b: V, c: V, n: V, ca: V, cb: V = ca, cc: V = cb) {
    this.pos.push(...a, ...b, ...c); this.nor.push(...n, ...n, ...n); this.col.push(...ca, ...cb, ...cc);
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    return g;
  }
}
const norm = (x: number, y: number, z: number): V => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
const mul = (c: V, k: number): V => [c[0] * k, c[1] * k, c[2] * k];
const mix = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Crown of arching fronds, each a rib lined with real leaflets. Origin at the top of the trunk. */
export function palmCrown(seed: number, fronds: number, leaflets: number, detailed: boolean): THREE.BufferGeometry {
  const r = rng(seed), L = new Leaves();
  const fresh: V = [0.145, 0.265, 0.045], old: V = [0.21, 0.235, 0.06], dry: V = [0.26, 0.185, 0.085];
  for (let f = 0; f < fronds; f++) {
    const tier = f / fronds; // 0 = young upright fronds, 1 = old drooping skirt
    const az = f * 2.399 + r() * 0.35;
    const rise = 1.15 - tier * 1.5 + (r() - 0.5) * 0.2;
    const len = 3.1 + r() * 0.7 - Math.abs(tier - 0.45) * 0.9;
    const droop = 1.0 + tier * 0.75 + r() * 0.3;
    const base = tier > 0.93 ? dry : mix(fresh, old, Math.max(0, tier - 0.45) * 1.1 + r() * 0.15);
    const ca = Math.cos(az), sa = Math.sin(az);
    const rib = (t: number): V => {
      const a = rise - droop * t * 1.15;
      const h = len * (Math.sin(rise) * t - 0.5 * droop * t * t * 1.05), o = len * t * (0.55 + 0.45 * Math.cos(a));
      return [ca * o, h, sa * o];
    };
    const segs = detailed ? 8 : 4;
    for (let i = 0; i < segs; i++) {
      const p = rib(i / segs), q = rib((i + 1) / segs), w = 0.045 * (1 - i / segs) + 0.008;
      const s: V = [-sa * w, 0, ca * w], rc: V = [0.24, 0.25, 0.09];
      L.tri([p[0] - s[0], p[1], p[2] - s[2]], [p[0] + s[0], p[1], p[2] + s[2]], q, [0, 1, 0], rc);
    }
    for (let i = 0; i < leaflets; i++) {
      const t = 0.1 + (i / (leaflets - 1)) * 0.89;
      const p = rib(t), p2 = rib(Math.min(1, t + 0.03));
      const dir = norm(p2[0] - p[0], p2[1] - p[1], p2[2] - p[2]);
      const span = (0.92 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.13)), 0.65) + 0.08) * (0.9 + r() * 0.2);
      const width = (detailed ? 0.055 : 0.15) * (1 - t * 0.35) * (18 / Math.max(leaflets, 12));
      for (const side of [-1, 1]) {
        const sx = -sa * side, sz = ca * side;
        const sweep = 0.55 + t * 0.5, hang = 0.35 + tier * 0.55 + r() * 0.18;
        const tip: V = [
          p[0] + (sx + dir[0] * sweep) * span * 0.86, p[1] + (dir[1] * sweep * 0.6 - hang) * span, p[2] + (sz + dir[2] * sweep) * span * 0.86,
        ];
        const m: V = [p[0] + (sx + dir[0] * sweep) * span * 0.45, p[1] + (dir[1] * sweep * 0.3 - hang * 0.22) * span, p[2] + (sz + dir[2] * sweep) * span * 0.45];
        const wv: V = [dir[0] * width, dir[1] * width, dir[2] * width];
        const n = norm(ca * 0.25 + sx * 0.45, 0.9 - tier * 0.35, sa * 0.25 + sz * 0.45);
        const shade = (0.62 + t * 0.5) * (0.85 + r() * 0.3) * (1 - tier * 0.25);
        const c0 = mul(base, shade * 0.72), c1 = mul(base, shade * 1.15), c2 = mul(base, shade * 1.35);
        const a: V = [p[0] - wv[0], p[1] - wv[1], p[2] - wv[2]], b: V = [p[0] + wv[0], p[1] + wv[1], p[2] + wv[2]];
        if (detailed) {
          const ma: V = [m[0] - wv[0], m[1] - wv[1], m[2] - wv[2]], mb: V = [m[0] + wv[0], m[1] + wv[1], m[2] + wv[2]];
          L.tri(a, b, mb, n, c0, c0, c1); L.tri(a, mb, ma, n, c0, c1, c1); L.tri(ma, mb, tip, n, c1, c1, c2);
        } else L.tri(a, b, tip, n, c0, c0, c2);
      }
    }
  }
  const g = L.build();
  if (!detailed) return g;
  const parts = [g];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.28 + seed, s = new THREE.IcosahedronGeometry(0.13, 1);
    s.translate(Math.cos(a) * 0.24, -0.18 - (i % 2) * 0.12, Math.sin(a) * 0.24);
    s.deleteAttribute('uv');
    paint(s, i % 3 ? [0.2, 0.19, 0.05] : [0.2, 0.12, 0.05]);
    parts.push(s.index ? s.toNonIndexed() : s);
  }
  return mergeGeometries(parts)!;
}

export function paint(g: THREE.BufferGeometry, c: V): THREE.BufferGeometry {
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set(c, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}

/** Every trunk in one static mesh, curved to the same lean the physics collides with. */
function trunks(low: boolean): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [];
  for (const p of PALMS) {
    const rings = p.near && !low ? 15 : 6, sides = p.near && !low ? 9 : 6;
    const start = pos.length / 3;
    for (let i = 0; i <= rings; i++) {
      const t = i / rings, c = trunkCurve(t);
      const rad = (0.2 - 0.075 * t + 0.13 * Math.exp(-t * 16)) * (i % 2 ? 1.06 : 0.97);
      const band = (i % 2 ? 1.12 : 0.78) * (0.75 + 0.35 * t);
      for (let j = 0; j <= sides; j++) {
        const a = (j / sides) * Math.PI * 2, x = Math.cos(a), z = Math.sin(a);
        pos.push(p.x + p.leanX * c + x * rad, p.y - 0.25 + (p.height + 0.25) * t, p.z + p.leanZ * c + z * rad);
        nor.push(x, 0.05, z);
        col.push(0.31 * band, 0.255 * band, 0.19 * band);
      }
    }
    for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
      const a = start + i * (sides + 1) + j, b = a + sides + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

/** Rounded leafy mound; optionally flowering. Unit radius, sits on the ground. */
export function leafyMound(seed: number, leaves: number, size: number, base: V, tipC: V, flower?: V, coarse = false): THREE.BufferGeometry {
  const r = rng(seed), L = new Leaves();
  const core = new THREE.IcosahedronGeometry(0.8, coarse ? 0 : 1);
  core.scale(1, 0.95, 1); core.translate(0, 0.5, 0);
  core.deleteAttribute('uv');
  paint(core, mul(base, 0.32));
  for (let i = 0; i < leaves; i++) {
    const u = r() * 1.12 - 0.12, a = r() * Math.PI * 2, s = Math.sqrt(Math.max(0, 1 - u * u));
    const lump = 0.84 + 0.2 * Math.sin(a * 3 + seed) * Math.sin(u * 5 + seed * 2) + r() * 0.12;
    const o = norm(Math.cos(a) * s, u, Math.sin(a) * s);
    const c: V = [o[0] * lump, 0.5 + o[1] * lump * 0.92, o[2] * lump];
    const tang = norm(-o[2] + (r() - 0.5), (r() - 0.3) * 0.9, o[0] + (r() - 0.5));
    const out = norm(o[0] * 0.7 + tang[0], o[1] * 0.7 + tang[1] - 0.25, o[2] * 0.7 + tang[2]);
    const sd = norm(out[1] * o[2] - out[2] * o[1], out[2] * o[0] - out[0] * o[2], out[0] * o[1] - out[1] * o[0]);
    const k = size * (0.7 + r() * 0.6), w = k * 0.34;
    const mid: V = [c[0] + out[0] * k * 0.5, c[1] + out[1] * k * 0.5, c[2] + out[2] * k * 0.5];
    const tip: V = [c[0] + out[0] * k, c[1] + out[1] * k - k * 0.12, c[2] + out[2] * k];
    const l: V = [mid[0] - sd[0] * w, mid[1] - sd[1] * w, mid[2] - sd[2] * w], q: V = [mid[0] + sd[0] * w, mid[1] + sd[1] * w, mid[2] + sd[2] * w];
    const ao = 0.42 + 0.72 * Math.max(0, Math.min(1, c[1] / 1.35));
    const n = norm(o[0] * 0.8, o[1] * 0.8 + 0.45, o[2] * 0.8);
    const bloom = flower && r() < 0.16 && u > -0.05;
    const lc = bloom ? flower! : mix(base, tipC, r());
    L.tri(c, l, tip, n, mul(lc, ao * 0.75), mul(lc, ao), mul(lc, ao * 1.2));
    L.tri(c, tip, q, n, mul(lc, ao * 0.75), mul(lc, ao * 1.2), mul(lc, ao));
  }
  return mergeGeometries([core.index ? core.toNonIndexed() : core, L.build()])!;
}

/** Upright paddle leaves – banana / bird-of-paradise silhouette. Unit height. */
export function paddlePlant(seed: number): THREE.BufferGeometry {
  const r = rng(seed), L = new Leaves();
  const c: V = [0.115, 0.245, 0.045];
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4 + r(), lean = 0.12 + (i / 13) * 0.75, h = 1.05 - i * 0.03 + r() * 0.15, w = 0.1 + r() * 0.05;
    const ca = Math.cos(a), sa = Math.sin(a);
    const at = (t: number): V => [ca * lean * t * t * 0.95, h * (t - 0.28 * lean * t * t * t), sa * lean * t * t * 0.95];
    const n = norm(ca * 0.45, 0.8, sa * 0.45), shade = 0.75 + r() * 0.5;
    const prof = [0.06, 0.1, 0.75, 1, 0.8, 0.02], ts = [0, 0.28, 0.45, 0.65, 0.85, 1];
    for (let k = 0; k < 5; k++) {
      const p = at(ts[k]), q = at(ts[k + 1]), wp = w * prof[k], wq = w * prof[k + 1];
      const cc = mul(c, shade * (0.5 + ts[k] * 0.75)), cd = mul(c, shade * (0.5 + ts[k + 1] * 0.75));
      for (const s of [-1, 1]) {
        const ps: V = [p[0] - sa * wp * s, p[1] + wp * 0.35, p[2] + ca * wp * s], qs: V = [q[0] - sa * wq * s, q[1] + wq * 0.35, q[2] + ca * wq * s];
        L.tri(p, ps, qs, n, mul(cc, 1.15), cc, cd); L.tri(p, qs, q, n, mul(cc, 1.15), cd, mul(cd, 1.15));
      }
    }
  }
  return L.build();
}

/** Lambert foliage that never flips its normals, lets some sun through, and sways. */
export function foliageMaterial(time: { value: number }, sway: number): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = time;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 root = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float reach = length(transformed.xz) * .6 + max(transformed.y, 0.) * .4;
          float gust = sin(uTime * 1.1 + root.x * .13 + root.z * .09) + .5 * sin(uTime * 2.7 + root.z * .31 + position.x * 1.3);
          transformed.y += gust * reach * reach * ${(0.012 * sway).toFixed(4)};
          transformed.x += gust * reach * ${(0.022 * sway).toFixed(4)};
        #endif`);
    s.fragmentShader = s.fragmentShader.replace(
      '#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  return m;
}

interface Spot { x: number; z: number; y: number; s: number; sy: number; tint: number }

function instances(geo: THREE.BufferGeometry, mat: THREE.Material, spots: Spot[], sink = 0): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
  const o = new THREE.Object3D(), c = new THREE.Color();
  spots.forEach((p, i) => {
    o.position.set(p.x, p.y - sink * p.s, p.z);
    o.rotation.set(0, p.x * 7.13 + p.z * 3.7, 0);
    o.scale.set(p.s, p.sy, p.s);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    mesh.setColorAt(i, c.setRGB(0.82 + p.tint * 0.42, 0.88 + p.tint * 0.24, 0.8 + p.tint * 0.3));
  });
  mesh.computeBoundingSphere();
  return mesh;
}

export function buildVegetation(q: Quality, time: { value: number }): THREE.Group {
  const group = new THREE.Group();
  const low = q.level === 'low';
  const r = rng(5150);
  const palmMat = foliageMaterial(time, 1.6), bushMat = foliageMaterial(time, 0.5), treeMat = foliageMaterial(time, 0.08);

  group.add(new THREE.Mesh(trunks(low), new THREE.MeshLambertMaterial({ vertexColors: true })));

  // Palm crowns: three detailed shapes near the tee, three light ones beyond.
  for (const near of [true, false]) for (let v = 0; v < 3; v++) {
    const list = PALMS.filter((p, i) => p.near === near && i % 3 === v);
    if (!list.length) continue;
    const detailed = near && !low;
    const geo = detailed ? palmCrown(10 + v, 19, 20, true) : palmCrown(20 + v, 15, 11, false);
    const mesh = instances(geo, palmMat, list.map((p) => {
      const s = 0.86 + ((p.spin * 10) % 1) * 0.4;
      return { x: p.x + p.leanX, z: p.z + p.leanZ, y: p.y + p.height - 0.05, s, sy: s, tint: r() };
    }));
    group.add(mesh);
  }

  // Shrubs under the palms and flower beds beside the tee.
  const clear = (x: number, d: number) =>
    greenSdf(x, d) > 2.5 && bunkerSdf(x, d) > 1.2 && pondSdf(x, d) > 0.6 && teeSdf(x, d) > 1.1 && fairwaySdf(x, d) > 1.5 && groundHeight(x, -d) > SEA_LEVEL + 1.8;
  const kinds: Spot[][] = [[], [], [], [], []];
  const put = (k: number, x: number, d: number, s: number, sy = s) => {
    if (clear(x, d)) kinds[k].push({ x, z: -d, y: groundHeight(x, -d), s, sy, tint: r() });
  };
  for (const p of PALMS) {
    const d = -p.z, n = Math.round((p.near ? 5 : 2.4) * q.shrubs + r());
    for (let i = 0; i < n; i++) {
      const a = r() * 6.28, o = 0.7 + r() * 3, k = r();
      const x = p.x + Math.cos(a) * o, dd = d + Math.sin(a) * o;
      if (k < 0.34) put(0, x, dd, 0.6 + r() * 0.8);
      else if (k < 0.55) put(1, x, dd, 1.1 + r() * 0.9, 1.4 + r() * 1.3);
      else if (k < 0.75) put(2, x, dd, 0.55 + r() * 0.55);
      else if (k < 0.88) put(3, x, dd, 0.5 + r() * 0.5);
      else put(4, x, dd, 0.7 + r() * 0.7);
    }
  }
  // Continuous planting along the edge of the range hides where mown turf meets the wild ground.
  for (let d = -14; d < 335; d += 2.6 / q.shrubs) for (const side of [-1, 1]) {
    const x = side * (fairwayHalfWidth(d) + 7 + r() * 9 + fbm2(d * 0.05, side) * 6), k = r();
    if (d < 14) continue;
    put(k < 0.5 ? 0 : k < 0.68 ? 1 : k < 0.8 ? 2 : k < 0.88 ? 3 : 4, x, d, 0.8 + r() * 1.2, 0.8 + r() * 1.1);
  }
  // Tee-side beds, banked by height.
  for (const side of [-1, 1]) for (let i = 0; i < 74 * Math.max(0.6, q.shrubs); i++) {
    const depth = r(), x = side * (TEE_HALF_WIDTH + 1.8 + depth * 6), d = -10 + r() * 18, k = r();
    if (depth < 0.32) put(k < 0.5 ? 2 : k < 0.75 ? 3 : 4, x, d, 0.36 + r() * 0.2);
    else if (depth < 0.7) put(k < 0.6 ? 0 : 1, x, d, 0.7 + r() * 0.35, 0.8 + r() * 0.5);
    else put(k < 0.6 ? 1 : 0, x, d, 1.2 + r() * 0.6, 1.6 + r() * 1);
  }
  // Hedge and planting behind the tee.
  for (let i = 0; i < 90 * q.shrubs; i++) put(Math.floor(r() * 5), -44 + r() * 88, -19 - r() * 12, 0.8 + r() * 0.9);

  const deep: V = [0.062, 0.135, 0.026], lime: V = [0.15, 0.255, 0.05];
  // Full detail near the tee; beyond that fewer, larger leaves give the same silhouette for a third of the cost.
  for (const near of [true, false]) {
    const n = near ? (low ? 110 : 170) : 56, k = near ? (low ? 1.15 : 1) : 1.6;
    const geos = [
      leafyMound(3, n, 0.36 * k, deep, lime), paddlePlant(9),
      leafyMound(4, n, 0.32 * k, deep, lime, [0.72, 0.075, 0.13]), leafyMound(5, n, 0.32 * k, deep, lime, [0.86, 0.36, 0.05]),
      leafyMound(6, n, 0.34 * k, [0.075, 0.16, 0.035], [0.17, 0.27, 0.07], [0.82, 0.78, 0.7]),
    ];
    geos.forEach((g, i) => {
      const list = kinds[i].filter((p) => (Math.hypot(p.x, p.z) < 62) === near);
      if (list.length) group.add(instances(g, bushMat, list, i === 1 ? 0 : 0.12));
    });
  }

  // Broadleaf canopy: the jungle backdrop on the hills and berms.
  const canopy: Spot[][] = [[], [], [], []];
  const target = 950 * q.canopy;
  for (let tries = 0, c = 0; c < target && tries < 9000; tries++) {
    const x = -190 + Math.pow(r(), 0.85) * 560, d = -130 + r() * 620;
    const edge = d > -14 && d < 330 ? Math.abs(x) - fairwayHalfWidth(d) : Math.max(Math.abs(x) - 45, d > 0 ? d - 345 : -d - 38);
    if (edge < 20 || (d > 330 && Math.abs(x) < 30)) continue;
    const y = groundHeight(x, -d);
    if (y < SEA_LEVEL + 3.5) continue;
    const s = 2.6 + r() * 3.4 + Math.min(2, edge * 0.015);
    canopy[(Math.hypot(x, d - 60) < 150 ? 0 : 2) + (c % 2)].push({ x, z: -d, y: y - s * 0.12, s, sy: s * (0.8 + r() * 0.45), tint: r() });
    c++;
  }
  canopy.forEach((list, i) => {
    if (!list.length) return;
    const close = i < 2 && !low, leaves = close ? 230 : low ? 50 : 80, size = close ? 0.3 : 0.46;
    const [a, b]: [V, V] = i % 2 ? [[0.05, 0.1, 0.027], [0.125, 0.19, 0.042]] : [[0.04, 0.095, 0.02], [0.09, 0.18, 0.036]];
    group.add(instances(leafyMound(11 + i, leaves, size, a, b), treeMat, list));
  });

  group.traverse((o) => { o.matrixAutoUpdate = false; });
  return group;
}

/**
 * Photographs the vegetation once from the sun into a mask that the turf samples.
 * Whole-range tree shadows for the price of one texture read, instead of redrawing every tree each frame.
 */
export function bakeTreeShadow(
  renderer: THREE.WebGLRenderer, vegetation: THREE.Group, size: number,
  out: { texture: { value: THREE.Texture | null }; matrix: { value: THREE.Matrix4 } },
  area = { x: [-76, 76], y: [-9, 1], z: [-345, 26] },
): void {
  const cam = new THREE.OrthographicCamera();
  const centre = new THREE.Vector3((area.x[0] + area.x[1]) / 2, (area.y[0] + area.y[1]) / 2, (area.z[0] + area.z[1]) / 2);
  cam.position.copy(centre).addScaledVector(SUN, 1200);
  cam.up.set(0, 0, -1);
  cam.lookAt(centre);
  cam.updateMatrixWorld();
  const box = new THREE.Box3(), v = new THREE.Vector3();
  for (const x of area.x) for (const z of area.z) for (const y of area.y) box.expandByPoint(v.set(x, y, z).applyMatrix4(cam.matrixWorldInverse));
  cam.left = box.min.x; cam.right = box.max.x; cam.bottom = box.min.y; cam.top = box.max.y;
  cam.near = 1; cam.far = 3000;
  cam.updateProjectionMatrix();
  const max = renderer.capabilities.maxTextureSize;
  const rt = new THREE.WebGLRenderTarget(Math.min(size / 2, max), Math.min(size, max), {
    generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true,
  });
  const scene = new THREE.Scene();
  const parent = vegetation.parent;
  scene.add(vegetation);
  scene.background = new THREE.Color(1, 1, 1);
  scene.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide });
  renderer.setRenderTarget(rt);
  renderer.clear();
  renderer.render(scene, cam);
  renderer.setRenderTarget(null);
  scene.overrideMaterial.dispose();
  parent?.add(vegetation);
  out.texture.value = rt.texture;
  out.matrix.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
}
