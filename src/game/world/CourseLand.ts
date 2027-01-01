import * as THREE from 'three';
import { SEA } from '../../../shared/layout';
import type { Course } from '../../../shared/layout';
import { smoothstep } from '../../../shared/math';
import type { Quality } from '../quality';
import { SDF, type CourseMaps } from './Terrain';
import { GRASS_ENDS } from './Bulkheads';
import { waterMaterial } from './Water';

/** The part of the world the holes of a course cover, with a margin. */
export interface Area { x0: number; x1: number; d0: number; d1: number }
export function areaOf(c: Course): Area { let x0 = 1e9, x1 = -1e9, d0 = 1e9, d1 = -1e9; for (const s of c.STRIPS) for (let i = 0; i < s.x.length; i++) { x0 = Math.min(x0, s.x[i]); x1 = Math.max(x1, s.x[i]); d0 = Math.min(d0, s.d[i]); d1 = Math.max(d1, s.d[i]); } return { x0: x0 - 90, x1: x1 + 90, d0: d0 - 90, d1: d1 + 90 }; }

/** Works out what every patch of ground is, a few rows at a time so the loading screen keeps moving. */
export async function courseMaps(course: Course, metres: number, breathe: (f: number) => Promise<void>): Promise<CourseMaps> {
  const floor = course.plan.floor, { bunkerSdf, greenSdf, layout, pathSdf, poolAt, teeSdf } = course, { x0, x1, d0, d1 } = areaOf(course), w = Math.ceil((x1 - x0) / metres), h = Math.ceil((d1 - d0) / metres), a = new Uint8Array(w * h * 4), b = new Uint8Array(w * h * 4);
  const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255))), enc = (s: number) => byte((s / SDF.range) * 0.5 + 0.5);
  let stamp = performance.now();
  for (let j = 0; j < h; j++) {
    const d = d0 + ((j + 0.5) / h) * (d1 - d0);
    for (let i = 0; i < w; i++) {
      const x = x0 + ((i + 0.5) / w) * (x1 - x0), k = (j * w + i) * 4, l = layout(x, d);
      if (l.edge > 6) { a[k] = a[k + 1] = a[k + 2] = a[k + 3] = b[k] = b[k + 1] = b[k + 3] = 255; continue; }
      a[k] = enc(greenSdf(x, d)); a[k + 1] = enc(bunkerSdf(x, d)); a[k + 2] = enc(l.fairway); a[k + 3] = enc(teeSdf(x, d));
      b[k] = enc(pathSdf(x, d)); b[k + 1] = byte(floor ? floor(x, d) : smoothstep(-15, 0, l.edge)); b[k + 2] = byte(l.across / 100 + 0.5); b[k + 3] = byte(((poolAt(x, d)?.sdf ?? 12) + 4 + (course.plan.walls ? 5 * course.plan.walls(x, d) : 0)) / 16); // no mud where the bank is held by timber
    }
    if (performance.now() - stamp > 60) { await breathe(j / h); stamp = performance.now(); }
  }
  const tex = (data: Uint8Array<ArrayBuffer>) => { const t = new THREE.DataTexture(data, w, h); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  return { a: tex(a), b: tex(b), x0, x1, d0, d1 };
}

const N = 32;
interface Node { x: number; d: number; size: number; mesh: THREE.Mesh | null; kids: Node[] | null; low: number; high: number; used: number; empty: boolean }
/**
 * The land as a tree of square tiles. Close to the camera, or through the rangefinder, tiles split into finer ones; far ones
 * stay coarse. Tiles are made when first needed, a few per frame, and the coarser one shows until its four parts are ready.
 */
export class Land {
  readonly group = new THREE.Group();
  private roots: Node[] = []; private index: THREE.BufferAttribute; private frame = 0; private made: Node[] = [];
  private finest: number; private split: number;
  /** Tiles still being waited for. */ waiting = 0;

  constructor(private c: Course, q: Quality, private mat: THREE.Material, /** For the few tiles with a hole in them. */ private cut: THREE.Material) {
    this.finest = q.level === 'high' ? 16 : 32; this.split = { low: 1.25, medium: 1.5, high: 1.75 }[q.level];
    const idx: number[] = [], row = N + 1;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * row + i, b = a + 1, c = a + row, e = c + 1; idx.push(a, b, e, a, e, c); }
    // A skirt round the edge hides the hairline gaps between tiles of different detail.
    const ring: number[] = []; for (let i = 0; i < N; i++) ring.push(i); for (let j = 0; j < N; j++) ring.push(j * row + N); for (let i = N; i > 0; i--) ring.push(N * row + i); for (let j = N; j > 0; j--) ring.push(j * row);
    const base = row * row; ring.forEach((a, k) => { const m = (k + 1) % ring.length; idx.push(a, base + k, ring[m], ring[m], base + k, base + m); });
    this.ring = ring; this.index = new THREE.BufferAttribute(new Uint16Array(idx), 1);
    const [x0, x1, d0, d1] = c.plan.site > 2 ? [Math.floor((c.plan.box[0] - 1400) / 512) * 512, Math.ceil((c.plan.box[1] + 1400) / 512) * 512, Math.floor((c.plan.box[2] - 1100) / 512) * 512, Math.ceil((c.plan.box[3] + 1100) / 512) * 512] : c.plan.site === 2 ? [-6144, -1536, -2048, 2560] : c.plan.site ? [1536, 6144, -2048, 2560] : [-1024, 2560, -1536, 2048]; for (let x = x0; x < x1; x += 512) for (let d = d0; d < d1; d += 512) this.roots.push(this.node(x, d, 512));
  }
  private ring: number[];
  private node(x: number, d: number, size: number): Node { return { x, d, size, mesh: null, kids: null, low: -20, high: 60, used: 0, empty: false }; }

  /** The tile being worked on: heights so far, row by row. */
  private job: { n: Node; h: Float32Array; j: number; low: number; high: number } | null = null;
  /** Works on a tile until it is done or the time is up. One row of heights at a time, so no frame has to wait for a whole tile. */
  private make(n: Node, until = Infinity): boolean {
    const step = n.size / N, row = N + 1, wide = N + 3; let job = this.job; if (job?.n !== n) this.job = job = { n, h: new Float32Array(wide * wide), j: 0, low: Infinity, high: -Infinity }; const h = job.h;
    for (; job.j < wide; job.j++) { if (performance.now() > until) return false; for (let i = 0; i < wide; i++) { const y = this.c.groundHeight(n.x + (i - 1) * step, -(n.d + (job.j - 1) * step)); h[job.j * wide + i] = y; job.low = Math.min(job.low, y); job.high = Math.max(job.high, y); } }
    if (performance.now() > until) return false; const { low, high } = job; this.job = null;
    n.low = low; n.high = high; if (high < SEA - 4) { n.empty = true; return true; }
    const total = row * row + this.ring.length, pos = new Float32Array(total * 3), nor = new Float32Array(total * 3);
    for (let j = 0; j < row; j++) for (let i = 0; i < row; i++) {
      const k = (j * row + i) * 3, c = (j + 1) * wide + i + 1, nx = h[c - 1] - h[c + 1], nz = h[c + wide] - h[c - wide], l = Math.hypot(nx, 2 * step, nz);
      pos[k] = n.x + i * step; pos[k + 1] = h[c]; pos[k + 2] = -(n.d + j * step); nor[k] = nx / l; nor[k + 1] = (2 * step) / l; nor[k + 2] = nz / l;
    }
    this.ring.forEach((a, i) => { const k = (row * row + i) * 3; for (let e = 0; e < 3; e++) { pos[k + e] = pos[a * 3 + e]; nor[k + e] = nor[a * 3 + e]; } pos[k + 1] -= step * 0.7 + 0.1; });
    const held = this.c.plan.walls && n.size <= 64 ? this.behindTimber(n, pos, nor, step) : null;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(held?.pos ?? pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(held?.nor ?? nor, 3)); g.setIndex(held?.index ?? this.index);
    // The graphics card has its own copy by then; a whole nine of these would be a lot to hold twice.
    for (const a of [g.attributes.position, g.attributes.normal] as THREE.BufferAttribute[]) a.onUpload(function (this: THREE.BufferAttribute) { this.array = NOTHING; });
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(n.x + n.size / 2, (low + high) / 2, -(n.d + n.size / 2)), Math.hypot(n.size * 0.71, (high - low) / 2) + 1);
    n.mesh = new THREE.Mesh(g, n.size <= 128 && this.c.PINS.some((p) => p.x > n.x - 1 && p.x < n.x + n.size + 1 && p.d > n.d - 1 && p.d < n.d + n.size + 1) ? this.cut : this.mat); n.mesh.matrixAutoUpdate = false; n.mesh.receiveShadow = n.size <= 64; n.mesh.visible = false; n.mesh.name = 'terrain'; this.group.add(n.mesh); this.made.push(n); return true;
  }

  /** Where a wall of timber holds the bank, the grass runs level to it and is cut off along it, and the bed of the lake is a floor of its own below. */
  private behindTimber(n: Node, pos: Float32Array, nor: Float32Array, step: number): { pos: Float32Array; nor: Float32Array; index: THREE.BufferAttribute } | null {
    const { poolAt, plan, groundHeight } = this.c, row = N + 1, sdf = (x: number, d: number) => poolAt(x, d)?.sdf ?? 9, deep = new Float32Array(row * row).fill(9), bed: number[] = []; let any = false;
    for (let j = 0; j < row; j++) for (let i = 0; i < row; i++) { const x = n.x + i * step, d = n.d + j * step, s = sdf(x, d); if (s < step * 3 && s > -step * 3 - 1 && plan.walls!(x, d) > 0.45) { deep[j * row + i] = s + GRASS_ENDS; any = true; } }
    if (!any) return null;
    const P = Array.from(pos), Q = Array.from(nor), idx: number[] = [], put = (x: number, y: number, z: number, a: number, b: number, c: number) => { P.push(x, y, z); Q.push(a, b, c); return P.length / 3 - 1; }, floor = new Map<number, number>();
    for (let k = 0; k < row * row; k++) { const f = deep[k]; bed[k] = pos[k * 3 + 1]; if (f > 8.9 || f - GRASS_ENDS > 0.12) continue; // the height of the bank, straight back from here
      const x = P[k * 3], d = -P[k * 3 + 2], s = f - GRASS_ENDS, e = 0.3, gx = sdf(x + e, d) - sdf(x - e, d), gd = sdf(x, d + e) - sdf(x, d - e), l = Math.hypot(gx, gd) || 1, by = 0.14 - s, u = x + (gx / l) * by, v = d + (gd / l) * by; P[k * 3 + 1] = groundHeight(u, -v); }
    for (let j = 0; j < row; j++) for (let i = 0; i < row; i++) { const k = j * row + i; if (deep[k] > 8.9 || deep[k] < -1.2 * step) continue; const i0 = Math.max(0, i - 1), i1 = Math.min(N, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(N, j + 1), y = (q: number) => P[q * 3 + 1], a = (y(j * row + i0) - y(j * row + i1)) / ((i1 - i0) * step), b = (y(j1 * row + i) - y(j0 * row + i)) / ((j1 - j0) * step), l = Math.hypot(a, 1, b); Q[k * 3] = a / l; Q[k * 3 + 1] = 1 / l; Q[k * 3 + 2] = b / l; }
    const under = (k: number) => { let v = floor.get(k); if (v === undefined) { const w = poolAt(pos[k * 3], -pos[k * 3 + 2]); floor.set(k, (v = put(pos[k * 3], Math.min(bed[k], (w?.level ?? 0) - 1.2), pos[k * 3 + 2], 0, 1, 0))); } return v; };
    const slopes = new Map<number, number>(), sloping = (k: number) => { if (deep[k] > GRASS_ENDS + 0.13) return k; let v = slopes.get(k); if (v === undefined) { const s = deep[k] - GRASS_ENDS, level = poolAt(pos[k * 3], -pos[k * 3 + 2])?.level ?? 0, bank = s < 0 ? level + 0.45 - 2.4 * smoothstep(0.3, -5, s) : P[k * 3 + 1]; slopes.set(k, (v = put(pos[k * 3], Math.max(bed[k], bank), pos[k * 3 + 2], 0, 1, 0))); } return v; };
    const src = this.index.array; for (let t = 0; t < src.length; t += 3) {
      const tri = [src[t], src[t + 1], src[t + 2]]; if (tri.some((k) => k >= row * row)) { if (tri.every((k) => deep[k < row * row ? k : this.ring[k - row * row]] > 0)) idx.push(...tri); continue; } // Where the wall ends the bank slopes into the water as it does elsewhere: nothing is held up there.
      if (tri.some((k) => deep[k] < GRASS_ENDS + 0.13) && tri.some((k) => deep[k] > 8.9 && poolAt(pos[k * 3], -pos[k * 3 + 2]) && plan.walls!(pos[k * 3], -pos[k * 3 + 2]) <= 0.45)) { idx.push(...tri.map(sloping)); continue; }
      if (tri.every((k) => deep[k] > 0)) { idx.push(...tri); continue; }
      idx.push(under(tri[0]), under(tri[1]), under(tri[2])); if (tri.every((k) => deep[k] <= 0)) continue;
      const poly: number[] = []; for (let e = 0; e < 3; e++) { const a = tri[e], b = tri[(e + 1) % 3], fa = Math.min(deep[a], step * 1.5), fb = Math.min(deep[b], step * 1.5); if (fa > 0) poly.push(a); if (fa > 0 !== fb > 0) { const k = fa / (fa - fb), m = (o: number, A: number[]) => A[a * 3 + o] + (A[b * 3 + o] - A[a * 3 + o]) * k; poly.push(put(m(0, P), m(1, P), m(2, P), m(0, Q), m(1, Q), m(2, Q))); } }
      for (let e = 1; e + 1 < poly.length; e++) idx.push(poly[0], poly[e], poly[e + 1]);
    }
    return { pos: new Float32Array(P), nor: new Float32Array(Q), index: new THREE.BufferAttribute(new Uint16Array(idx), 1) };
  }

  /** How many tiles are kept before the ones out of sight are let go. */ private room = 640;
  /** Makes everything there is to see on a hole from tee to green ahead of time, a bit each step, so that nothing is left to make while it is played. */
  *stock(hole: number): Generator<number> {
    const cam = new THREE.PerspectiveCamera(64, 2.2, 0.1, 4000), H = this.c.HOLES[hole], end = H.length + 24; this.room = Math.max(this.room, this.finest === 16 ? 5200 : 2600);
    for (let a = 0; a <= end; a += 40) {
      const p = this.c.onHole(hole, a, 0), yaw = this.c.headingAt(hole, a); cam.position.set(p.x, this.c.groundHeight(p.x, -p.d) + 1.7, -p.d); cam.rotation.set(-0.05, -yaw, 0, 'YXZ');
      for (const fov of a ? [64] : [64, 14]) { cam.fov = fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); do { this.update(cam, STEP.ms); yield a / end; } while (this.waiting); }
    }
  }

  /** Shows the right tiles for this view, spending at most `budget` milliseconds making new ones. */
  update(cam: THREE.PerspectiveCamera, budget: number): void {
    const until = performance.now() + budget, zoom = Math.tan(0.558) / Math.tan((cam.fov * Math.PI) / 360), wanted: [number, Node][] = []; this.frame++; this.waiting = 0;
    FRUSTUM.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const n of this.made) n.mesh!.visible = false;
    const c = cam.position, ready = (n: Node) => n.mesh !== null || n.empty;
    const visit = (n: Node): void => {
      n.used = this.frame;
      const dx = Math.max(n.x - c.x, 0, c.x - n.x - n.size), dz = Math.max(-n.d - n.size - c.z, 0, c.z + n.d), dy = Math.max(n.low - c.y, 0, c.y - n.high);
      SPHERE.center.set(n.x + n.size / 2, (n.low + n.high) / 2, -n.d - n.size / 2); SPHERE.radius = n.size * 0.71 + (n.high - n.low) / 2;
      const seen = FRUSTUM.intersectsSphere(SPHERE); let far = Math.hypot(dx, dy, dz); if (zoom > 1.2 && seen) far /= zoom;
      if (n.size > this.finest && far < n.size * this.split && !n.empty) {
        n.kids ??= [0, 1, 2, 3].map((k) => this.node(n.x + (k & 1) * n.size / 2, n.d + (k >> 1) * n.size / 2, n.size / 2));
        const missing = n.kids.filter((k) => !ready(k));
        if (!missing.length) { n.kids.forEach(visit); return; }
        for (const k of missing) wanted.push([far / n.size + (seen ? 0 : 4), k]); for (const k of n.kids) k.used = this.frame;
      }
      if (n.mesh) n.mesh.visible = true;
    };
    for (const r of this.roots) { if (!ready(r)) this.make(r); visit(r); }
    // The tile already begun goes first, so no work is thrown away.
    const begun = this.job?.n; wanted.sort((a, b) => (a[1] === begun ? -1 : b[1] === begun ? 1 : a[0] - b[0])); let made = 0;
    for (const [, n] of wanted) { if (!this.make(n, until)) break; made++; }
    this.waiting = wanted.length - made;
    // Let go of tiles not looked at for a while.
    if (this.made.length > this.room) {
      const old = this.made.filter((n) => n.size < 512 && this.frame - n.used > 300).sort((a, b) => a.used - b.used).slice(0, 80);
      for (const n of old) { this.group.remove(n.mesh!); n.mesh!.geometry.dispose(); n.mesh = null; }
      if (old.length) this.made = this.made.filter((n) => n.mesh);
    }
  }
}
/** The time one step of making tiles ahead may take. */ export const STEP = { ms: 30 }; const NOTHING = new Float32Array(0);
const FRUSTUM = new THREE.Frustum(), M = new THREE.Matrix4(), SPHERE = new THREE.Sphere();

/** Lakes and creeks: water only where the banks hold it, at the level the ball will find it. */
export function buildPools({ POOLS, poolAt, plan }: Course, noise: THREE.Texture, sky: THREE.CubeTexture, time: { value: number }): THREE.Mesh {
  const pos: number[] = [], shore: number[] = [], idx: number[] = [];
  for (const p of POOLS) {
    const creek = p.kind === 'creek', step = creek ? 0.8 : plan.site === 2 ? 1.2 : plan.site === 4 ? 1.6 : 2, big = Math.max(...p.pts.map((q) => q.r)) + 4, ids = new Map<number, number>();
    const x0 = Math.min(...p.pts.map((q) => q.x)) - big, x1 = Math.max(...p.pts.map((q) => q.x)) + big, d0 = Math.min(...p.pts.map((q) => q.d)) - big, d1 = Math.max(...p.pts.map((q) => q.d)) + big, nx = Math.ceil((x1 - x0) / step);
    const at = (i: number, j: number) => {
      const key = j * (nx + 2) + i, had = ids.get(key); if (had !== undefined) return had;
      const x = x0 + i * step, d = d0 + j * step, w = poolAt(x, d); if (!w || w.creek !== creek) return -1;
      pos.push(x, w.level, -d); shore.push(Math.min(1, Math.max(0.03, -w.sdf / (creek ? 3 : 9)))); const id = shore.length - 1; ids.set(key, id); return id;
    };
    for (let j = 0; j * step < d1 - d0; j++) for (let i = 0; i < nx; i++) {
      const w = poolAt(x0 + (i + 0.5) * step, d0 + (j + 0.5) * step); if (!w || w.sdf > 0.7 + step * 0.7 || w.creek !== creek) continue;
      const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), e = at(i + 1, j + 1); if (a < 0 || b < 0 || c < 0 || e < 0) continue; idx.push(a, b, e, a, e, c);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('shore', new THREE.Float32BufferAttribute(shore, 1)); g.setIndex(idx);
  const m = new THREE.Mesh(g, waterMaterial(noise, sky, time, 0.05, ...(plan.site === 2 ? [new THREE.Color(0.01, 0.036, 0.034), new THREE.Color(0.036, 0.082, 0.056)] : plan.site === 3 ? [new THREE.Color(0.022, 0.034, 0.030), new THREE.Color(0.072, 0.074, 0.046)] : plan.site === 4 ? [new THREE.Color(0.012, 0.050, 0.056), new THREE.Color(0.046, 0.108, 0.082)] : plan.site === 5 ? [new THREE.Color(0.022, 0.026, 0.018), new THREE.Color(0.085, 0.066, 0.034)] : plan.site === 6 ? [new THREE.Color(0.018, 0.028, 0.024), new THREE.Color(0.060, 0.068, 0.044)] : [new THREE.Color(0.015, 0.09, 0.095), new THREE.Color(0.05, 0.17, 0.13)]) as [THREE.Color, THREE.Color], plan.site === 2 ? 0.42 : plan.site === 3 ? 0.38 : plan.site === 4 ? 0.6 : plan.site === 5 || plan.site === 6 ? 0.4 : 1)); (m.material as THREE.ShaderMaterial).side = THREE.DoubleSide; return m;
}
