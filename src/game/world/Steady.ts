/**
 * Plants that stay themselves at any distance. A shape is made once, with all its leaves; further off some of them shrink away one
 * at a time while the rest grow a little to cover for them, and nothing ever changes places. The lighter shapes drawn far away are
 * the same triangles with those left out that have already shrunk to nothing, so going from one to the other cannot be seen.
 */
import * as THREE from 'three';
import { rng } from '../../../shared/math';

/** x: metres are multiplied by this (a zoomed view counts as closer, a small picture as further). y: the least distance to go by. z: the same as x for how far off small plants are still shown. */
export const EASE = { value: new THREE.Vector3(1, 0, 1) };
/** Where the first leaves begin to go, and where as many are gone as the lighter shape has not got, as a share of the distance it takes over at. It takes over a little late, as the eye moves on. */
const BEGIN = 0.4, READY = 0.82, LATE = 0.85;

interface Piece { v: number[]; c: [number, number, number]; leaf: boolean; big: number; /** Radius in every corner, for a limb: it thins to a thread. */ limb: 0 | 1 | 2 }
function pieces(g: THREE.BufferGeometry, leafy: boolean): Piece[] {
  const p = g.attributes.position, uv = g.attributes.uv, n = p.count, up = new Int32Array(n).map((_, i) => i), root = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, seen = new Map<string, number>();
  const kind = (i: number) => (!uv || uv.getX(i) > -0.5 ? 0 : uv.getY(i) > -1.0001 ? 1 : uv.getY(i) > -2.5 ? 2 : 3);
  for (let i = 0; i < n; i++) { const k = `${kind(i)},${p.getX(i).toFixed(5)},${p.getY(i).toFixed(5)},${p.getZ(i).toFixed(5)}`, had = seen.get(k); if (had === undefined) seen.set(k, i); else up[root(i)] = root(had); if (i % 3) up[root(i)] = root(i - (i % 3)); }
  const by = new Map<number, number[]>(); for (let i = 0; i < n; i++) { const r = root(i), l = by.get(r); if (l) l.push(i); else by.set(r, [i]); }
  return [...by.values()].map((v) => { const b = new THREE.Box3(), q = new THREE.Vector3(); for (const i of v) b.expandByPoint(q.fromBufferAttribute(p, i)); b.getCenter(q); const s = b.getSize(new THREE.Vector3()), k = kind(v[0]); return { v, c: [q.x, q.y, q.z], leaf: k === 0 && (!leafy || v.length < 60), big: s.x * s.y * s.z, limb: k === 2 ? 1 : k === 3 ? 2 : 0 }; });
}
/** An order in which the first so many of them are always spread over the whole plant. */
function spread(l: Piece[]): Piece[] {
  if (l.length < 2) return l; const far = new Float32Array(l.length).fill(1e9), out: Piece[] = []; let at = 0; for (let i = 1; i < l.length; i++) if (l[i].c[1] > l[at].c[1]) at = i;
  while (out.length < l.length) { const a = l[at].c; out.push(l[at]); far[at] = -1; let best = -1; for (let i = 0; i < l.length; i++) if (far[i] >= 0) { const c = l[i].c, d = (c[0] - a[0]) ** 2 + (c[1] - a[1]) ** 2 + (c[2] - a[2]) ** 2; if (d < far[i]) far[i] = d; if (best < 0 || far[i] > far[best]) best = i; } at = best; if (at < 0) break; }
  return out;
}
/** An order in which the first few stand for all of them as well as so few can, each in the middle of its share, and the next are a fair sample of the rest. */
function stand(l: Piece[], first: number): Piece[] {
  const r = rng(77), rest = l.map((_, i) => i), out: number[] = [], near = new Float32Array(l.length).fill(1e9), off = (a: number, b: number) => { const p = l[a].c, q = l[b].c; return (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2; }, take = (k: number) => { const i = rest[k]; rest[k] = rest[rest.length - 1]; rest.pop(); out.push(i); for (let j = 0; j < l.length; j++) near[j] = Math.min(near[j], off(i, j)); };
  while (out.length < first && rest.length) { let best = 0, least = Infinity; for (let k = 0; k < rest.length; k++) { let sum = 0; for (let j = 0; j < l.length && sum < least; j++) sum += Math.min(near[j], off(rest[k], j)); if (sum < least) { least = sum; best = k; } } take(best); }
  while (rest.length) { let best = 0, far = -1; for (let t = 0; t < 5; t++) { const k = Math.floor(r() * rest.length); if (near[rest[k]] > far) { far = near[rest[k]]; best = k; } } take(best); }
  return out.map((i) => l[i]);
}
export interface Steps { /** Leaves left where the lighter shape takes over, or a shape with as many, and how far off that is. Zero metres: it always has. */ few: number | THREE.BufferGeometry; near: number; /** The same for the lightest. */ least?: number; beyond?: number; /** Dark insides left in the lightest. */ solids?: number; /** How far those swell. */ bulk?: number; /** How much bigger the last leaves are than the first were. */ grow: number; /** All of it is leaves, whatever their picture. */ leafy?: boolean }
export interface Steadied { near: THREE.BufferGeometry; far: THREE.BufferGeometry; last?: { shape: THREE.BufferGeometry; beyond: number } }
/** Makes the lighter shapes out of the full one. */
export function steady(g: THREE.BufferGeometry, { few, near, least, beyond, grow, leafy = false, solids = 5, bulk = 1.35 }: Steps): Steadied {
  const all = pieces(g, leafy), hard = all.filter((q) => !q.leaf && !q.limb).sort((a, b) => b.big - a.big);
  const body = stand(hard.filter((q) => q.big > (hard[0]?.big ?? 0) * 0.02 && !leafy), beyond ? solids : 0), twigs = hard.filter((q) => !body.includes(q)), kept = beyond ? Math.min(body.length, solids) : body.length;
  const some = all.filter((q) => q.leaf), leaves = leafy || !body.length ? spread(some) : stand(some, beyond ? least ?? 0 : 0), n = leaves.length, left = typeof few === 'number' ? few : pieces(few, leafy).filter((q) => q.leaf).length, far = near ? Math.min(n, left) : n, last = beyond ? Math.min(far, least ?? far) : far, count = g.attributes.position.count;
  const piece = new Float32Array(count * 4), span = new Float32Array(count * 4), put = (q: Piece, gone: number, full: number, from: number, most: number, power: number) => { for (const i of q.v) { piece.set([...q.c, power], i * 4); span.set([gone, full, from, most], i * 4); } };
  // Leaves left at a distance: all of them up to `a`, as many as the lighter shape has at `b`, the lightest at `d`.
  const a = near ? near * BEGIN : beyond! * 0.35, b = near ? near * READY : a, d = (beyond ?? 0) * LATE, where = (k: number): number => { const q = Math.max(1e-6, k); if (q >= n) return a; if (near && q >= far) return a * (b / a) ** (Math.log(n / q) / Math.log(n / Math.max(far, 1) || 1)); if (!beyond) return 1e9; return q < last ? 1e9 : b * (d / b) ** (Math.log(Math.max(far, 1) / q) / Math.log(Math.max(far, 1) / Math.max(last, 1))); };
  // In the middle distance they have grown about as much as there are fewer of them.
  const end = beyond ? d : b, power = grow > 1 && end > a ? Math.log(grow) / Math.log(end / a) : 0, stage = near && beyond && far < n ? Math.max(power, Math.log(Math.min(grow, Math.sqrt(n / far) * 0.95)) / Math.log(b / a)) : power;
  leaves.forEach((q, i) => { const gone = where(i), full = where(i * 1.3 + 1); put(q, gone, Math.min(full, gone * 0.995), a, grow, Math.max(0.001, stage)); });
  // The dark insides stay; some are left out of the lightest shape, where the rest have swelled to fill their places. Twigs and stems go early.
  const swell = body.length > kept ? Math.min(2.6, 1 + (Math.cbrt(body.length / kept) * bulk - 1) / 0.6) : 1, from = b * 1.05;
  body.forEach((q, i) => (i < kept || !beyond ? put(q, 1e9, 1e9 - 1e6, from, swell, swell > 1 && d > from ? Math.log(swell) / Math.log(d / from) : 0) : put(q, d, d * 0.55, 1, 1, 0))); twigs.forEach((q) => (near ? put(q, b, b * 0.6, 1, 1, 0) : put(q, 1e9, 1e9 - 1e6, 1, 1, 0)));
  // A limb thins into the line down its middle, while a plainer one inside it takes its place.
  const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv; for (const q of all) if (q.limb) for (const i of q.v) { const r = -uv.getY(i) - (q.limb === 1 ? 1.001 : 3); piece.set([pos.getX(i) - nor.getX(i) * r, pos.getY(i) - nor.getY(i) * r, pos.getZ(i) - nor.getZ(i) * r, q.limb === 1 ? 0 : near ? -1 : 0], i * 4); span.set(q.limb === 1 ? [b, b * 0.72, 1, 1] : near ? [beyond ? d : 1e9, beyond ? d * 0.5 : 1e9 - 1e6, b * 0.6, b * 0.85] : [beyond ? d : 1e9, beyond ? d * 0.5 : 1e9 - 1e6, 1, 1], i * 4); }
  const full = new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) full.setAttribute(k, g.attributes[k]); full.setAttribute('piece', new THREE.BufferAttribute(piece, 4)); full.setAttribute('span', new THREE.BufferAttribute(span, 4));
  const part = (keep: Piece[]) => { const o = new THREE.BufferGeometry(); for (const k of Object.keys(full.attributes)) o.setAttribute(k, full.attributes[k]); o.setIndex(keep.flatMap((q) => q.v)); return o; }, fine = all.filter((q) => q.limb === 1), plain = all.filter((q) => q.limb === 2), light = part([...body, ...(near ? [] : twigs), ...plain, ...leaves.slice(0, far)]);
  return { near: near ? part([...body, ...twigs, ...fine, ...plain, ...leaves]) : light, far: light, ...(beyond ? { last: { shape: part([...body.slice(0, kept), ...leaves.slice(0, last)]), beyond } } : {}) };
}
/** For a shape that is the same at every distance but shares its material with some that are not. */
export function still(g: THREE.BufferGeometry, /** They grow out of the ground at this distance, instead of appearing. */ reach = 1e9): THREE.BufferGeometry { const n = g.attributes.position.count; if (!g.attributes.piece) { const piece = new Float32Array(n * 4), span = new Float32Array(n * 4); for (let i = 0; i < n; i++) span.set([1e9, 1e9 - 1e6, 1, 1], i * 4); g.setAttribute('piece', new THREE.BufferAttribute(piece, 4)); g.setAttribute('span', new THREE.BufferAttribute(span, 4)); }
  if (!g.attributes.edge) g.setAttribute('edge', new THREE.BufferAttribute(new Float32Array(n).fill(reach), 1)); return g; }
export const STEADY_HEAD = '\nattribute vec4 piece; attribute vec4 span; attribute float edge; uniform vec3 uEase;';
/** Before anything sways. */
export const STEADY_BODY = /* glsl */ `
  #ifdef USE_INSTANCING
  { float off = distance(cameraPosition, instanceMatrix[3].xyz), away = max(uEase.y, uEase.x * off), here = clamp((span.x - away) / (span.x - span.y), 0., 1.), big = 1.;
    if (piece.w < 0.) here *= smoothstep(span.z, span.w, away); else big = clamp(pow(max(away / span.z, 1.), piece.w), 1., span.w);
    #ifdef USE_MAP
      if (uv.x < -.5) vColor.rgb *= 1. + .8 * (big - 1.); // an inside that has swelled is seen in the light
    #endif
    vec3 arm = transformed - piece.xyz; transformed = piece.xyz + arm * here * big - normal * length(arm) * (big - 1.) * .4; transformed *= 1. - smoothstep(edge * .78, edge * .97, off * uEase.z); }
  #endif`;
