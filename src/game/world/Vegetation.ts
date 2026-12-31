import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm2, rng } from '../../../shared/math';
import {
  MARKER_DISTANCES, PALMS, PAVILION, SEA_LEVEL, SIGNS, SIGN_X, TEE_HALF_WIDTH, bunkerSdf, fairwayHalfWidth, fairwaySdf, greenSdf, groundHeight, parkSdf, pathSdf, pondSdf, teeSdf, trunkCurve,
} from '../../../shared/range';
import type { Quality } from '../quality';
import { through } from './looks';
import { SUN } from './Light';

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

/**
 * Cut-out foliage, drawn once and shared by every tree and bush: a spray of leaves, a fern frond, a cluster of blossom and a
 * fan of blades, one in each quarter. White with grey veins and shading: the plant gives it its colour.
 */
let atlas: THREE.DataTexture | null = null;
const CELL = 256;
function foliageAtlas(): THREE.DataTexture {
  if (atlas) return atlas; const n = CELL, c = document.createElement('canvas'); c.width = c.height = n * 2; const g = c.getContext('2d', { willReadFrequently: true })!, r = rng(97);
  g.lineCap = 'round'; const grey = (k: number) => { const q = Math.round(Math.max(0, Math.min(255, 255 * k))); return `rgb(${q},${q},${q})`; };
  const leaf = (x: number, y: number, a: number, l: number, lum: number, fat = 0.27) => {
    g.save(); g.translate(x, y); g.rotate(a); const w = l * fat;
    for (const side of [-1, 1]) { g.fillStyle = grey(lum * (side < 0 ? 0.86 : 1.02)); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(l * 0.22, side * w * 1.25, l * 0.68, side * w * 1.1, l, 0); g.closePath(); g.fill(); }
    g.strokeStyle = grey(lum * 1.22); g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, 0); g.lineTo(l * 0.92, 0); g.stroke(); g.restore();
  };
  const cell = (cx: number, cy: number, draw: () => void) => { g.save(); g.beginPath(); g.rect(cx * n + 3, cy * n + 3, n - 6, n - 6); g.clip(); g.translate(cx * n, cy * n); draw(); g.restore(); };
  // Twigs fan out from the middle; leaves sit in pairs along each, the back ones darker.
  cell(0, 0, () => { for (let layer = 0; layer < 2; layer++) for (let i = 0; i < 7; i++) {
    const a = ((i + layer * 0.5) / 7) * Math.PI * 2 + (r() - 0.5) * 0.5, long = n * (0.25 + r() * 0.07), lum = layer ? 0.86 : 0.6;
    for (let k = 0; k < 4; k++) { const d = long * (0.18 + k * 0.27), x = n / 2 + Math.cos(a) * d, y = n / 2 + Math.sin(a) * d, l = n * (0.165 - k * 0.012); if (k === 3) leaf(x, y, a, l, lum * 1.08); else for (const s of [-1, 1]) leaf(x, y, a + s * (0.75 + r() * 0.3), l * (0.9 + r() * 0.2), lum * (0.88 + r() * 0.24)); }
  } });
  // A frond, stalk at the bottom of its cell.
  cell(1, 0, () => { g.strokeStyle = grey(0.95); g.lineWidth = 5; g.beginPath(); g.moveTo(n / 2, 4); g.lineTo(n / 2, n - 12); g.stroke(); for (let i = 0; i < 24; i++) { const k = i / 23, y = 14 + k * (n - 34), l = n * 0.44 * Math.sin(Math.PI * Math.min(1, 0.2 + k * 0.8)) ** 0.8 + 6; for (const s of [-1, 1]) leaf(n / 2, y, s > 0 ? 0.42 : Math.PI - 0.42, l, 0.72 + 0.26 * r(), 0.1); } leaf(n / 2, n - 24, Math.PI / 2, 20, 0.95); });
  // Five-petalled flowers.
  cell(0, 1, () => { for (const [x, y, s] of [[0.32, 0.34, 0.27], [0.69, 0.3, 0.25], [0.5, 0.67, 0.29], [0.2, 0.72, 0.17], [0.81, 0.7, 0.18]]) { const o = r() * 6; for (let k = 0; k < 5; k++) leaf(x * n, y * n, o + (k / 5) * Math.PI * 2, s * n * 0.62, 0.78 + (k % 2) * 0.16, 0.42); g.fillStyle = grey(1); g.beginPath(); g.arc(x * n, y * n, s * n * 0.09, 0, 7); g.fill(); } });
  // Long blades rising from one root.
  cell(1, 1, () => { for (let i = 0; i < 15; i++) { const k = (i * 7) % 15, u = k / 14 - 0.5, tx = n * (0.5 + u * 0.92), ty = n * (0.97 - Math.abs(u) * 0.55 - r() * 0.14), w = 6 + r() * 5, bx = n * (0.5 + u * 0.16), lum = 0.62 + (i / 15) * 0.36; for (const s of [-1, 1]) { g.fillStyle = grey(lum * (s < 0 ? 0.86 : 1.05)); g.beginPath(); g.moveTo(bx, 4); g.quadraticCurveTo(bx + u * n * 0.3 + s * w, ty * 0.6, tx, ty); g.quadraticCurveTo(bx + u * n * 0.3, ty * 0.6, bx, 4); g.fill(); } } });
  // Empty pixels keep a mid grey, or the leaves would get dark rims from afar.
  const d = g.getImageData(0, 0, n * 2, n * 2).data, out = new Uint8Array(d.length); for (let i = 0; i < d.length; i += 4) { const on = d[i + 3] > 8; for (let k = 0; k < 3; k++) out[i + k] = on ? d[i + k] : 190; out[i + 3] = d[i + 3]; }
  atlas = new THREE.DataTexture(out, n * 2, n * 2); atlas.colorSpace = THREE.SRGBColorSpace; atlas.generateMipmaps = true; atlas.minFilter = THREE.LinearMipmapLinearFilter; atlas.magFilter = THREE.LinearFilter; atlas.anisotropy = 4; atlas.needsUpdate = true; return atlas;
}
/** Carts and people pushing through the bushes: x, z, reach and how hard. Bushes bend away from each and spring back. */
export const PUSHERS = { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 1, 0)) };
/**
 * A sheet of leaves with smaller copies of itself made by hand. Copies made by plain averaging lose what makes leaves leaves: the gaps
 * between them fill up and light and dark run together, so that a tree thirty metres off is hung with solid plates and a tuft of grass
 * is a lump. Here every picture on the sheet keeps, at every size, as much gap and as much contrast as it was painted with.
 */
export function leafSheet(px: Uint8Array<ArrayBuffer>, w: number, h: number, cols: number, rows: number): THREE.DataTexture {
  const CUT = 0.42 * 255, levels = [{ data: px, width: w, height: h }], stat = (d: Uint8Array | Float32Array, W: number, x0: number, y0: number, cw: number, ch: number) => { let on = 0, n = 0, s = 0, q = 0; for (let y = y0; y < y0 + ch; y++) for (let x = x0; x < x0 + cw; x++) { const i = (y * W + x) * 4; if (d[i + 3] > CUT) { on++; const v = d[i]; s += v; q += v * v; } n++; } const m = on ? s / on : 170; return { cover: on / n, mean: m, dev: on ? Math.sqrt(Math.max(0, q / on - m * m)) : 0 }; };
  const first = Array.from({ length: cols * rows }, (_, k) => stat(px, w, (k % cols) * (w / cols), Math.floor(k / cols) * (h / rows), w / cols, h / rows));
  let from = Float32Array.from(px), W = w, H = h;
  while (W > 1 || H > 1) {
    const a = Math.max(1, W >> 1), b = Math.max(1, H >> 1), sx = Math.floor(W / a), sy = Math.floor(H / b), d = new Float32Array(a * b * 4);
    for (let y = 0; y < b; y++) for (let x = 0; x < a; x++) { let A = 0, r = 0, g = 0, l = 0; for (let j = 0; j < sy; j++) for (let i = 0; i < sx; i++) { const q = ((y * sy + j) * W + x * sx + i) * 4, k = from[q + 3] + 0.01; A += k; r += from[q] * k; g += from[q + 1] * k; l += from[q + 2] * k; } const o = (y * a + x) * 4; d[o] = r / A; d[o + 1] = g / A; d[o + 2] = l / A; d[o + 3] = A / (sx * sy) - 0.01; }
    const out = new Uint8Array(d.length), cw = a / cols, ch = b / rows; if (cw >= 2 && ch >= 2) for (let k = 0; k < cols * rows; k++) {
      const x0 = (k % cols) * cw, y0 = Math.floor(k / cols) * ch, all: number[] = []; for (let y = y0; y < y0 + ch; y++) for (let x = x0; x < x0 + cw; x++) all.push(d[(y * a + x) * 4 + 3]); all.sort((p, q) => q - p);
      const edge = Math.max(4, all[Math.min(all.length - 1, Math.round(first[k].cover * all.length))]), gain = CUT / edge, now = stat(d, a, x0, y0, cw, ch), more = Math.min(2.4, first[k].dev / Math.max(1, now.dev));
      for (let y = y0; y < y0 + ch; y++) for (let x = x0; x < x0 + cw; x++) { const o = (y * a + x) * 4; for (let c = 0; c < 3; c++) out[o + c] = Math.max(0, Math.min(255, now.mean + (d[o + c] - now.mean) * more)); out[o + 3] = Math.min(255, d[o + 3] * gain); }
    } else for (let i = 0; i < d.length; i++) out[i] = d[i];
    levels.push({ data: out, width: a, height: b }); from = d; W = a; H = b;
  }
  const t = new THREE.DataTexture(px, w, h); t.mipmaps = levels as unknown as THREE.DataTexture['mipmaps']; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; t.userData.kept = true; return t;
}
/** Leaves cut out of sprays; the solid parts of a tree (limbs, the dark inside) have a negative u and skip the picture. */
export function treeMaterial(time: { value: number }, sway = 0.08, gives = false, /** Another course's own leaves. */ own?: THREE.Texture): THREE.MeshLambertMaterial {
  const m = foliageMaterial(time, sway), had = m.onBeforeCompile, kept = !!own?.userData.kept; m.map = own ?? foliageAtlas(); m.alphaTest = 0.42; m.alphaToCoverage = true;
  m.onBeforeCompile = (s, r) => {
    had.call(m, s, r);
    if (gives) { s.uniforms.uPush = PUSHERS; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uPush[4];').replace('#include <project_vertex>', /* glsl */ `
      vec4 mvPosition = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        mvPosition = instanceMatrix * mvPosition; float tall = mvPosition.y - instanceMatrix[3].y;
        for (int i = 0; i < 4; i++) { vec2 off = mvPosition.xz - uPush[i].xy; float d = length(off), k = uPush[i].w * (1. - smoothstep(uPush[i].z * .45, uPush[i].z, d)) * smoothstep(.02, .7, tall);
          mvPosition.xz += (off / max(d, .05)) * k * uPush[i].z * .55; mvPosition.y -= tall * k * .62; }
      #endif
      mvPosition = modelViewMatrix * mvPosition; gl_Position = projectionMatrix * mvPosition;`); }
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `{ vec2 px = vMapUv * ${own ? 'vec2(1024., 512.)' : '512.'}; float mip = max(0., .5 * log2(max(dot(dFdx(px), dFdx(px)), dot(dFdy(px), dFdy(px))))); vec4 leaf = texture2D(map, vMapUv${kept ? ', -.7' : ''});
      if (vMapUv.x > -.5) { ${kept ? '' : 'leaf.a *= 1. + mip * .28; '}diffuseColor *= leaf; } }`)
      .replace('#include <alphatest_fragment>', 'float soft = max(fwidth(diffuseColor.a), .02); diffuseColor.a = clamp((diffuseColor.a - .42) / soft + .5, 0., 1.); if (diffuseColor.a <= 0.) discard;');
  };
  m.customProgramCacheKey = () => `tree${sway}${gives}${own ? 'own' : ''}${kept}`; return m;
}
export type TreeForm = 'spreading' | 'round' | 'tiered';
/** Where a cloud of foliage hangs: x, y, z, half width, half height. */
export type Cloud = [number, number, number, number, number];
/** A picture on a sheet of foliage: its corner and size, 0 to 1. */
export type Cell = [number, number, number, number];
/**
 * A broadleaf crown: limbs reaching out from the trunk to separate clouds of foliage with gaps of sky between them.
 * Unit radius; the trunk comes up through the origin and ends near y = 0.5.
 */
export function broadleaf(seed: number, form: TreeForm, cards: number, size: number, base: V, tipC: V, coarse = false, own?: { clouds: Cloud[]; cell: Cell; bark: V; thick: number; /** How far below the crown its limbs fork off the trunk. */ fork?: number; /** For far off: no limbs. */ bare?: boolean; /** How big the dark inside of a cloud is, where one can see through the leaves. */ heart?: number }): THREE.BufferGeometry {
  const r = rng(seed), clouds: { c: V; w: number; h: number }[] = [], add = (x: number, y: number, z: number, w: number, h: number) => clouds.push({ c: [x, y, z], w, h });
  const round = (n: number, d: number, y: number, w: number, h: number, wob = 0.12) => { const o = r() * 6.28; for (let i = 0; i < n; i++) { const a = o + (i / n) * 6.28 + (r() - 0.5) * 0.5, k = d * (0.86 + r() * 0.28); add(Math.cos(a) * k, y + (r() - 0.5) * wob * 2, Math.sin(a) * k, w * (0.85 + r() * 0.3), h * (0.85 + r() * 0.3)); } };
  if (own) for (const c of own.clouds) add(...c);
  else if (form === 'spreading') { round(coarse ? 5 : 7, 0.68, 0.5, 0.4, 0.2, 0.1); round(3, 0.3, 0.86, 0.42, 0.24, 0.07); }
  else if (form === 'round') { round(coarse ? 4 : 5, 0.56, 0.22, 0.38, 0.29); round(4, 0.46, 0.68, 0.4, 0.3); add((r() - 0.5) * 0.2, 1.08, (r() - 0.5) * 0.2, 0.38, 0.3); }
  else { round(coarse ? 4 : 6, 0.68, 0.14, 0.38, 0.13, 0.05); round(coarse ? 3 : 5, 0.48, 0.58, 0.34, 0.12, 0.05); round(3, 0.26, 0.96, 0.3, 0.12, 0.04); add(0, 1.24, 0, 0.18, 0.16); }
  const pos: number[] = [], nor: number[] = [], col: number[] = [], uv: number[] = [];
  const vert = (p: V, n: V, c: V, u: number, v: number) => { pos.push(...p); nor.push(...n); col.push(...c); uv.push(u, v); };
  const light = (y: number) => 0.46 + 0.62 * Math.max(0, Math.min(1, (y + 0.05) / 1.25));
  let area = 0; for (const k of clouds) area += k.w * (k.w + k.h * 1.5);
  for (const { c, w, h } of clouds) {
    // The dark inside of the cloud, well within the leaves.
    const core = own ? new THREE.OctahedronGeometry(1, 0) : new THREE.IcosahedronGeometry(1, 0), p = core.attributes.position, inside = mul(base, 0.4 * light(c[1]) + 0.1), fat = own ? 0.6 * (own.heart ?? 1) : 0.5, thickly = own?.heart ?? 1;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); vert([c[0] + x * w * fat, c[1] + (y * 0.36 * thickly + 0.12) * h, c[2] + z * w * fat], norm(x * 0.6, y * 0.6 + 0.5, z * 0.6), inside, -1, -1); }
    const hue = 0.2 + r() * 0.6, n = Math.max(own?.bare ? 3 : 4, Math.round((cards * w * (w + h * 1.5)) / area));
    for (let i = 0; i < n; i++) {
      // Spread evenly, most of them on top and round the rim.
      const y = 1 - ((i + 0.5) / n) * 1.78, a = i * 2.39996 + seed, s = Math.sqrt(Math.max(0, 1 - y * y)), o: V = [Math.cos(a) * s, y, Math.sin(a) * s], out = 0.74 + r() * 0.32;
      const m: V = [c[0] + o[0] * w * out, c[1] + o[1] * h * out, c[2] + o[2] * w * out];
      const f = norm(o[0] * 0.7 + (r() - 0.5) * 1.1, o[1] * 0.7 + 0.35 + (r() - 0.5) * 0.7, o[2] * 0.7 + (r() - 0.5) * 1.1), t0 = norm(f[1] + 0.01, -f[0], 0.02), t1: V = [f[1] * t0[2] - f[2] * t0[1], f[2] * t0[0] - f[0] * t0[2], f[0] * t0[1] - f[1] * t0[0]];
      const spin = r() * 6.28, cs = Math.cos(spin), sn = Math.sin(spin), k = size * (0.8 + r() * 0.45) * 0.5, U: V = [0, 1, 2].map((q) => (t0[q] * cs + t1[q] * sn) * k) as V, W: V = [0, 1, 2].map((q) => (t1[q] * cs - t0[q] * sn) * k) as V;
      const lit = light(m[1]) * (0.82 + 0.26 * Math.max(0, o[1])) * (0.88 + r() * 0.26), green = mul(mix(base, tipC, Math.min(1, Math.max(0, hue + (r() - 0.5) * 0.5 + o[1] * 0.25))), lit * 1.32);
      const nn = norm(o[0] * 0.75 + m[0] * 0.35, o[1] * 0.6 + 0.5, o[2] * 0.75 + m[2] * 0.35), at = (u: number, v: number): V => [0, 1, 2].map((q) => m[q] + U[q] * u + W[q] * v - f[q] * k * 0.22 * (u * u + v * v) * 0.5) as V;
      const q = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)];
      for (const [j, u, v] of [[0, 0, 0], [1, 1, 0], [2, 1, 1], [0, 0, 0], [2, 1, 1], [3, 0, 1]]) if (own) vert(q[j], nn, green, own.cell[0] + (0.012 + u * 0.976) * own.cell[2], own.cell[1] + (0.012 + v * 0.976) * own.cell[3]); else vert(q[j], nn, green, u * 0.5, v * 0.5);
    }
    if (own?.bare) continue;
    // A limb out to each cloud, forking off the trunk below it.
    const deep = own?.fork ?? 0.25, from: V = [0, Math.max(-deep, Math.min(0.42, c[1] - (0.25 + deep) * Math.hypot(c[0], c[2]) - 0.12)), 0], bend: V = [c[0] * 0.55, from[1] + (c[1] - from[1]) * 0.35, c[2] * 0.55], sides = coarse ? 3 : own && deep < 0.5 ? 4 : 5, steps = coarse ? 1 : own ? (deep > 0.5 ? 4 : 2) : 3;
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(...from), new THREE.Vector3(...bend), new THREE.Vector3(c[0], c[1] - h * 0.2, c[2])), limb = new THREE.TubeGeometry(curve, steps, 1, sides).toNonIndexed(), lp = limb.attributes.position, ln = limb.attributes.normal, lu = limb.attributes.uv;
    for (let i = 0; i < lp.count; i++) { const t = lu.getX(i), q = curve.getPoint(t), rad = (own?.thick ?? 0.052) * (own ? 1.25 * (1 - t) ** 0.8 + 0.18 : 1 - t * 0.68), nx = ln.getX(i), ny = ln.getY(i), nz = ln.getZ(i); vert([q.x + nx * rad, q.y + ny * rad, q.z + nz * rad], [nx, ny, nz], mul(own?.bark ?? [0.2, 0.155, 0.11], 0.75 + 0.3 * ny), -1, -1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g;
}
export type ShrubForm = 'dome' | 'flower' | 'fern' | 'grass';
/** A bush: leafy domes on many stems, the same in blossom, an arching fern, or a clump of long blades. Unit radius, standing on the ground. */
export function shrub(seed: number, form: ShrubForm, cards: number, size: number, base: V, tipC: V, flower?: V, own?: { leaf: Cell; bloom?: Cell; share?: number; /** So full of flowers that they take the place of the leaves. */ full?: boolean; /** Grass that stands in a drift this wide and bows one way, rather than fanning out of one root. */ drift?: number }): THREE.BufferGeometry {
  const r = rng(seed), pos: number[] = [], nor: number[] = [], col: number[] = [], uv: number[] = [];
  const quad = (q: V[], n: V, low: V, high: V, cx: number, cy: number, v0 = 0, v1 = 1) => { for (const [j, u, v] of [[0, 0, 0], [1, 1, 0], [2, 1, 1], [0, 0, 0], [2, 1, 1], [3, 0, 1]]) { pos.push(...q[j]); nor.push(...n); col.push(...(v ? high : low)); if (own) { const c = cy === 1 && cx === 0 ? own.bloom! : own.leaf; uv.push(c[0] + (0.012 + u * 0.976) * c[2], c[1] + (0.012 + (v0 + (v1 - v0) * v) * 0.976) * c[3]); } else uv.push((cx + 0.012 + u * 0.976) / 2, (cy + 0.012 + (v0 + (v1 - v0) * v) * 0.976) / 2); } };
  /** A spray close to the eye curls back at its corners, so that none is ever seen as a line from its edge. */
  const curl = (q: V[], mid: V, n: V, c: V, cy: number) => { const at = (u: number, v: number) => uv.push((0.012 + u * 0.976) / 2, (cy + 0.012 + v * 0.976) / 2), w = [[0, 0], [1, 0], [1, 1], [0, 1]]; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; for (const [p, u, v] of [[q[i], ...w[i]], [q[j], ...w[j]], [mid, 0.5, 0.5]] as [V, number, number][]) { pos.push(...p); nor.push(...n); col.push(...c); at(u, v); } } };
  if (form === 'fern' || form === 'grass') {
    const fern = form === 'fern', n = cards, parts = fern && size < 1.2 ? 4 : 2;
    for (let i = 0; i < n; i++) {
      const inner = i / n, a = i * 2.39996 + r() * 0.5, ca = Math.cos(a), sa = Math.sin(a), long = (fern ? 1.32 : 1.4) * (0.8 + r() * 0.3), rise = fern ? 0.85 + inner * 0.95 : 1.05 + inner * 0.35, half = (fern ? 0.2 : 0.42) * size, bright = 0.72 + r() * 0.42;
      const wide = own?.drift ?? 0, o = Math.sqrt((i + 0.4) / n) * wide, bx = Math.cos(i * 2.39996) * o, bz = Math.sin(i * 2.39996) * o, turn = i * 1.9 + r(), fa = Math.cos(turn), fz = Math.sin(turn), tall = 0.72 + r() * 0.36 - 0.3 * (o / (wide || 1)) ** 2;
      const at = (t: number): V => { if (wide) return [bx + 0.3 * t * t, tall * (t - 0.06 * t * t), bz - 0.17 * t * t]; const out = long * (fern ? (0.95 - inner * 0.42) * t ** (1 + inner * 0.7) : 0.5 * t), up = fern ? rise * long * (1.25 * t - (0.95 - inner * 0.42) * t * t) : rise * long * t * (0.86 - 0.16 * t); return [ca * out, up + 0.02, sa * out]; };
      for (let k = 0; k < parts; k++) {
        const t0 = k / parts, t1 = (k + 1) / parts, p = at(t0), q = at(t1), w = half * (fern ? 1 - t0 * 0.35 : 1), e = half * (fern ? 1 - t1 * 0.35 : 1), lit = (t: number) => (0.42 + 0.72 * t) * bright, nn = wide ? norm(bx * 0.4, 0.95, bz * 0.4) : norm(ca * 0.4, 0.95, sa * 0.4), tint = mix(base, tipC, r() * 0.8 + 0.1), cw = wide ? fz : ca, sw = wide ? fa : sa;
        quad([[p[0] + sw * w, p[1], p[2] - cw * w], [p[0] - sw * w, p[1], p[2] + cw * w], [q[0] - sw * e, q[1], q[2] + cw * e], [q[0] + sw * e, q[1], q[2] - cw * e]], nn, mul(tint, lit(t0) * 1.25), mul(tint, lit(t1) * 1.25), 1, fern ? 0 : 1, t0, t1);
      }
    }
  } else {
    // One tall dome with lower ones crowded round it, each its own size, so no two sides look alike.
    const domes = [{ x: 0, z: 0, w: 0.6, h: 0.98 }], m = cards < 40 ? 3 : 5, o = r() * 6; for (let i = 0; i < m; i++) { const a = o + (i / m) * 6.28 + (r() - 0.5) * 0.7, d = 0.46 + r() * 0.16; domes.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, w: 0.4 + r() * 0.16, h: 0.46 + r() * 0.34 }); }
    let area = 0; for (const d of domes) area += d.w * (d.w + d.h);
    for (const d of domes) {
      const core = own ? new THREE.OctahedronGeometry(1, 0) : new THREE.IcosahedronGeometry(1, 0), p = core.attributes.position, fat = own ? 0.62 : 0.5; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); pos.push(d.x + x * d.w * fat, Math.max(0, d.h * (0.34 + y * 0.34)), d.z + z * d.w * fat); nor.push(...norm(x * 0.6, y * 0.5 + 0.6, z * 0.6)); col.push(...mul(base, 0.34)); uv.push(-1, -1); }
      const n = Math.max(4, Math.round((cards * d.w * (d.w + d.h)) / area)), hue = r() * 0.5;
      for (let i = 0; i < n; i++) {
        const y = 1 - ((i + 0.5) / n) * 1.12, a = i * 2.39996 + d.x * 9, s = Math.sqrt(Math.max(0, 1 - y * y)), k0: V = [Math.cos(a) * s, y, Math.sin(a) * s], out = 0.84 + r() * 0.2;
        const c: V = [d.x + k0[0] * d.w * out, Math.max(0.1, d.h * (0.3 + 0.62 * y * out)), d.z + k0[2] * d.w * out], bloom = !!flower && y > -0.02 && r() < (own?.share ?? 0.3);
        const f = norm(k0[0] + (r() - 0.5) * 0.9, k0[1] * 0.8 + 0.4 + (r() - 0.5) * 0.5, k0[2] + (r() - 0.5) * 0.9), t0 = norm(f[1] + 0.01, -f[0], 0.02), t1: V = [f[1] * t0[2] - f[2] * t0[1], f[2] * t0[0] - f[0] * t0[2], f[0] * t0[1] - f[1] * t0[0]], spin = r() * 6.28, cs = Math.cos(spin), sn = Math.sin(spin);
        const put = (h: number, lift: number) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [0, 1, 2].map((q) => c[q] + f[q] * (lift - h * 0.2) + (t0[q] * cs + t1[q] * sn) * h * u + (t1[q] * cs - t0[q] * sn) * h * v) as V);
        const h = size * (0.8 + r() * 0.45) * 0.5, lit = (0.45 + 0.72 * Math.min(1, c[1] / 1.0)) * (0.86 + r() * 0.3) * 1.3, tint = mul(mix(base, tipC, Math.min(1, hue + r() * 0.5 + Math.max(0, y) * 0.2)), lit), nn = norm(k0[0] * 0.8, k0[1] * 0.6 + 0.6, k0[2] * 0.8);
        if (own?.full && bloom) { const petal = mul(flower!, (0.62 + 0.55 * Math.min(1, c[1])) * (0.86 + r() * 0.44)); quad(put(h * 0.92, 0), nn, petal, petal, 0, 1); continue; } if (cards <= 60 || own) quad(put(h, 0), nn, tint, tint, 0, 0); else curl(put(h, -h * 0.34), [0, 1, 2].map((q) => c[q] + f[q] * h * 0.1) as V, nn, tint, 0); if (bloom) { const petal = mul(flower!, 0.85 + r() * 0.4); if (cards <= 60 || own) quad(put(h * 0.62, size * 0.13), nn, petal, petal, 0, 1); else curl(put(h * 0.62, size * 0.13 - h * 0.2), [0, 1, 2].map((q) => c[q] + f[q] * size * 0.15) as V, nn, petal, 1); }
      }
    }
    const stems = cards < 40 ? 0 : own ? 3 : 6; for (let i = 0; i < stems; i++) { const a = i * 1.05 + r(), g = new THREE.CylinderGeometry(0.011, 0.019, 0.5, 4, 1, true).toNonIndexed(); g.translate(0, 0.25, 0).rotateZ(0.35 + r() * 0.3).rotateY(a); const p = g.attributes.position, q = g.attributes.normal; for (let k = 0; k < p.count; k++) { pos.push(p.getX(k), p.getY(k), p.getZ(k)); nor.push(q.getX(k), q.getY(k), q.getZ(k)); col.push(0.12, 0.09, 0.055); uv.push(-1, -1); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g;
}
/** Shapes drawn without the cut-outs, made fit to share their material. */
export function solid(g: THREE.BufferGeometry): THREE.BufferGeometry { g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2).fill(-1), 2)); return g; }
/** The colours of the woods, darkest inside to the lit tips. */
export const WOODS: [V, V][] = [[[0.05, 0.112, 0.024], [0.125, 0.225, 0.045]], [[0.062, 0.118, 0.03], [0.165, 0.235, 0.05]], [[0.042, 0.1, 0.026], [0.095, 0.19, 0.042]]];
export const FORMS: TreeForm[] = ['spreading', 'round', 'tiered'];

/** A crown or bush seen from so far off that only its lumps and its light show: a few faceted clouds, no leaves at all. */
export function blobs(seed: number, form: TreeForm | 'bush', base: V, tipC: V, clouds?: Cloud[]): THREE.BufferGeometry {
  const r = rng(seed), pos: number[] = [], nor: number[] = [], col: number[] = [], bush = form === 'bush';
  const list: [V, number, number][] = clouds ? clouds.map(([x, y, z, w, h]) => [[x, y, z], w * 1.08, h * 1.08]) : bush ? [[[0, 0.36, 0], 0.72, 0.62], [[0.42, 0.24, 0.2], 0.5, 0.42], [[-0.34, 0.24, -0.3], 0.52, 0.42]] : form === 'spreading' ? [[[0, 0.86, 0], 0.62, 0.26], [[0.56, 0.55, 0.2], 0.5, 0.22], [[-0.42, 0.56, 0.45], 0.5, 0.22], [[-0.2, 0.55, -0.6], 0.52, 0.22]] : form === 'round' ? [[[0, 0.92, 0], 0.62, 0.42], [[0.45, 0.42, 0.15], 0.55, 0.4], [[-0.35, 0.45, 0.4], 0.55, 0.4], [[-0.15, 0.42, -0.5], 0.55, 0.4]] : [[[0, 1.12, 0], 0.32, 0.2], [[0, 0.66, 0], 0.62, 0.16], [[0.3, 0.2, 0.1], 0.66, 0.16], [[-0.32, 0.2, -0.08], 0.66, 0.16]];
  for (const [c, w, h] of list) {
    const g = new THREE.IcosahedronGeometry(1, 0), p = g.attributes.position, wob = new Map<string, number>(), hue = r() * 0.4; let leaf = 0;
    for (let i = 0; i < p.count; i++) { if (i % 3 === 0) leaf = (r() - 0.5) * 0.36; const x = p.getX(i), y = p.getY(i), z = p.getZ(i), key = [x, y, z].map((v) => v.toFixed(2)).join(), k = wob.get(key) ?? 0.72 + r() * 0.56; wob.set(key, k); const Y = Math.max(bush ? 0 : -9, c[1] + y * h * k); pos.push(c[0] + x * w * k, Y, c[2] + z * w * k); nor.push(...norm(x * 0.7, y * 0.6 + 0.55, z * 0.7)); const lit = 0.3 + 0.42 * Math.max(0, Math.min(1, (y + 0.5) / 1.4)) + leaf + (r() - 0.5) * 0.2; col.push(...mul(mix(base, tipC, hue * 0.7 + Math.max(0, y) * 0.25), lit)); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return solid(g);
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
      '#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;').replace('#include <opaque_fragment>', through(1));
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
  const palmMat = foliageMaterial(time, 1.6), bushMat = treeMaterial(time, 0.5, true), treeMat = treeMaterial(time);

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
  for (let d = -36; d < 335; d += 2.6 / q.shrubs) for (const side of [-1, 1]) {
    const x = side * ((d < 14 ? 61 : fairwayHalfWidth(d) + 7) + r() * 9 + fbm2(d * 0.05, side) * 6), k = r();
    put(k < 0.5 ? 0 : k < 0.68 ? 1 : k < 0.8 ? 2 : k < 0.88 ? 3 : 4, x, d, 0.8 + r() * 1.2, 0.8 + r() * 1.1);
  }
  // Gardens on the lawn round the pavilion and the greens. Low beside the tees, so that the greens can be seen from the bays.
  const bed = (k: number, x: number, d: number, s: number, sy = s) => {
    if (greenSdf(x, d) < 1.6 || bunkerSdf(x, d) < 0.9 || pathSdf(x, d) < 0.35 + s * 0.5 || teeSdf(x, d) < 0.5 || (Math.abs(x) < PAVILION.hx + 1.2 && Math.abs(-d - PAVILION.z) < PAVILION.hz + 0.7)) return;
    kinds[k].push({ x, z: -d, y: groundHeight(x, -d) - 0.03, s, sy, tint: r() });
  }, island = (x: number, d: number, n: number, reach: number, tall = 0.7) => { for (let i = 0; i < n; i++) { const a = i * 2.4, o = reach * Math.sqrt((i + 0.3) / n), k = o / reach; if (k < 0.45) bed(i % 2 ? 0 : 1, x + Math.cos(a) * o * 1.35, d + Math.sin(a) * o, tall * (0.8 + r() * 0.3), tall * (1 + r() * 0.3)); else bed([2, 3, 4, 0][i % 4], x + Math.cos(a) * o * 1.35, d + Math.sin(a) * o, tall * (0.5 + r() * 0.2)); } };
  const dense = low ? 0.42 : Math.max(0.6, q.shrubs);
  for (const side of [-1, 1]) for (let i = 0; i < 46 * dense; i++) { const k = r(); bed(k < 0.36 ? 2 : k < 0.62 ? 3 : k < 0.8 ? 4 : 0, side * (TEE_HALF_WIDTH + 1.1 + r() * 1.5), -9.6 + r() * 13, 0.32 + r() * 0.16); }
  for (let x = -PAVILION.hx; x <= PAVILION.hx; x += 0.95 / dense) { const k = Math.floor((x + 40) / 2.6) % 3; bed(k === 0 ? 0 : k + 1, x, -(PAVILION.z + PAVILION.hz + 1.1 + r() * 0.3), 0.55 + r() * 0.2); if (r() < 0.6) bed(r() < 0.5 ? 1 : 0, x, -(PAVILION.z + PAVILION.hz + 2.3 + r() * 0.8), 0.8 + r() * 0.35, 0.9 + r() * 0.5); }
  for (const side of [-1, 1]) for (let z = 15.2; z < 21; z += 0.8) bed([2, 4, 3][Math.floor(z) % 3], side * (PAVILION.hx + 1.8 + r() * 0.3), -z, 0.42 + r() * 0.16);
  for (const p of PALMS) if (parkSdf(p.x, -p.z) < 1) island(p.x, -p.z, Math.round(10 * dense), 1.3, 0.62);
  // Flowers at the foot of every distance board, and beds running down from both ends of the tee.
  for (const m of MARKER_DISTANCES) { const w = 1 + m * 0.013; for (let i = 0, n = Math.round((7 + m * 0.03) * dense); i < n; i++) { const s = (0.34 + r() * 0.14) * (1 + m * 0.004); bed([2, 3, 4, 2][i % 4], SIGN_X[m] + (((i + 0.5) / n) * 2 - 1) * (w + 0.5), m + 0.35 + r() * 0.5, s); } }
  for (const side of [-1, 1]) for (let i = 0; i < 54 * dense; i++) { const t = r(), k = r(), depth = r(); bed(depth < 0.4 ? (k < 0.5 ? 2 : k < 0.8 ? 3 : 4) : k < 0.6 ? 0 : 1, side * (26.4 + t * 15 + depth * 1.8), 4.6 + t * 6.5 + depth * 2.6, 0.4 + depth * 0.45, 0.42 + depth * 0.5); }
  for (const g of SIGNS) island(g.x, -g.z - 0.1, Math.round(9 * dense), 0.95, 0.4);
  // The hedge that closes the lawn off, taller toward the outside.
  for (let i = 0; i < 230 * dense; i++) { const depth = r(), back = r() < 0.62, k = r(), x = back ? -62 + r() * 124 : (r() < 0.5 ? -1 : 1) * (59.4 + depth * 5), d = back ? -34.6 - depth * 5.5 : -36 + r() * 40, s = 0.5 + depth * 0.75; bed(k < 0.42 ? 0 : k < 0.6 ? 1 : k < 0.75 ? 2 : k < 0.88 ? 3 : 4, x, d, s * (0.85 + r() * 0.4), s * (0.9 + r() * 0.5)); }

  const deep: V = [0.062, 0.135, 0.026], lime: V = [0.15, 0.255, 0.05];
  // Full detail near the tee; beyond that fewer, larger leaves give the same silhouette for a third of the cost.
  // What stands behind the bays is a group of its own, so that it costs nothing while somebody looks down the range.
  const zone = (p: Spot) => (Math.hypot(p.x, p.z) > 62 || p.z > 33.5 || Math.abs(p.x) > 58.5 ? 'far' : p.z > 11 ? 'behind' : 'near');
  for (const near of [true, false]) {
    const n = near ? (low ? 60 : 110) : 26, k = near ? (low ? 0.5 : 0.42) : 0.72;
    const geos = [
      shrub(3, 'dome', n, k, deep, lime), solid(paddlePlant(9)),
      shrub(4, 'flower', n, k, deep, lime, [0.72, 0.075, 0.13]), shrub(5, 'flower', n, k, deep, lime, [0.86, 0.36, 0.05]),
      shrub(6, 'fern', near ? 18 : 9, near ? 1 : 1.5, [0.075, 0.17, 0.035], [0.18, 0.31, 0.07]),
    ];
    geos.forEach((g, i) => {
      for (const part of near ? ['near', 'behind'] : ['far']) { const list = kinds[i].filter((p) => zone(p) === part); if (list.length) group.add(instances(g, bushMat, list, 0)); }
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
    const close = i < 2 && !low; group.add(instances(broadleaf(11 + i, i % 2 ? 'round' : 'spreading', close ? 190 : low ? 34 : 60, close ? 0.36 : 0.56, ...WOODS[i % 3], !close), treeMat, list));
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
  out: { texture: { value: THREE.Texture | null }; matrix: { value: THREE.Matrix4 }; old?: THREE.WebGLRenderTarget },
  area = { x: [-76, 76], y: [-9, 1], z: [-345, 26] },
): void {
  const cam = new THREE.OrthographicCamera();
  const centre = new THREE.Vector3((area.x[0] + area.x[1]) / 2, (area.y[0] + area.y[1]) / 2, (area.z[0] + area.z[1]) / 2);
  cam.position.copy(centre).addScaledVector(SUN, 1700);
  cam.up.set(0, 0, -1);
  cam.lookAt(centre);
  cam.updateMatrixWorld();
  const box = new THREE.Box3(), v = new THREE.Vector3();
  for (const x of area.x) for (const z of area.z) for (const y of area.y) box.expandByPoint(v.set(x, y, z).applyMatrix4(cam.matrixWorldInverse));
  cam.left = box.min.x; cam.right = box.max.x; cam.bottom = box.min.y; cam.top = box.max.y;
  cam.near = 1; cam.far = 4000;
  cam.updateProjectionMatrix();
  const max = renderer.capabilities.maxTextureSize;
  const rt = new THREE.WebGLRenderTarget(Math.min(size / 2, max), Math.min(size, max), {
    generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, format: THREE.RedFormat, depthBuffer: false,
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
  out.old?.dispose(); out.old = rt; out.texture.value = rt.texture;
  out.matrix.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
}
