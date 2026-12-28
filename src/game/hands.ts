import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rgb, type RGB } from './body';
import type { Glove } from './gloves';

/**
 * Two hands in an overlapping grip, for a right-hander: the lead hand above with its thumb down the top of the shaft, the
 * trail hand covering that thumb, its little finger riding over the lead forefinger. Club space: the shaft runs down -Y from
 * the butt, +X is the top of the grip as the golfer sees it, -Z points at the target. Made by blending rounded bones
 * together and skinning the result, so fingers, webbing and palm are one surface.
 */
type P = [number, number, number];
interface Bone { a: P; b: P; ra: number; rb: number }
type Chain = { bones: Bone[]; /** How softly its own joints blend. */ k: number; /** Everything it is made of lies within this ball. */ c: P; r: number };
interface Hand { fingers: Chain[]; palm: Chain; wrist: P }

/** Where the forearms meet the hands. */
export const LEAD_WRIST = new THREE.Vector3(0.036, 0.020, -0.026);
export const TRAIL_WRIST = new THREE.Vector3(0.046, -0.052, 0.034);

const DEG = Math.PI / 180;
/** A point at an angle round the shaft: 0 on top, 90 on the trail side, 180 underneath. `side` mirrors for the lead hand. */
const round = (deg: number, r: number, y: number, side: number): P => [Math.cos(deg * DEG) * r, y, Math.sin(deg * DEG) * r * side];
const chain = (bones: Bone[], k: number): Chain => {
  const ps = bones.flatMap((b) => [b.a, b.b]), c = [0, 1, 2].map((i) => (Math.min(...ps.map((p) => p[i])) + Math.max(...ps.map((p) => p[i]))) / 2) as P;
  return { bones, k, c, r: Math.max(...bones.flatMap((b) => [Math.hypot(b.a[0] - c[0], b.a[1] - c[1], b.a[2] - c[2]) + b.ra, Math.hypot(b.b[0] - c[0], b.b[1] - c[1], b.b[2] - c[2]) + b.rb])) };
};
const string = (pts: P[], radii: number[], k: number): Chain => chain(pts.slice(1).map((b, i) => ({ a: pts[i], b, ra: radii[i], rb: radii[i + 1] })), k);

function finger(side: number, y: number, drift: number, ride: number, size: number, reach: number): { chain: Chain; knuckle: P } {
  const r = 0.0212 + ride, at = (t: number) => y + drift * t, knuckle = round(58, 0.0355 + ride * 0.7, at(0), side);
  // Knuckle, two joints and a tip, with a spare point between each so the finger curls instead of folding.
  const pts = [knuckle, round(92, 0.0325 + ride, at(0.15), side), round(122, 0.0268 + ride * 0.95, at(0.35), side), round(158, r + 0.0022, at(0.55), side), round(194, r + 0.0012, at(0.75), side), round(194 + 38 * reach, r, at(0.9), side), round(194 + 72 * reach, r - 0.0008, at(1), side)];
  return { knuckle, chain: string(pts, [0.0104, 0.0098, 0.0096, 0.0092, 0.0089, 0.0083, 0.0074].map((v) => v * size), 0.0012) };
}

function hand(side: 1 | -1, wrist: THREE.Vector3, rows: [number, number, number, number, number][], thumb: P[]): Hand {
  const fs = rows.map((r) => finger(side, ...r)), w: P = [wrist.x, wrist.y, wrist.z], palm: Bone[] = [];
  // Bones across the back of the hand fan from the wrist to the knuckles.
  fs.forEach((f, i) => { const s = (i - 1.5) / 1.5; palm.push({ a: f.knuckle, b: [w[0] - 0.004, w[1] - s * 0.012 - 0.004, w[2]], ra: 0.0112, rb: 0.017 }); });
  // The heel of the hand sits on top of the grip; the pad of the thumb runs from it.
  palm.push({ a: [w[0] - 0.006, w[1] - 0.012, w[2] - side * 0.010], b: thumb[1], ra: 0.0175, rb: 0.0125 });
  palm.push({ a: w, b: [w[0] + 0.002, w[1] + 0.012, w[2] + side * 0.001], ra: 0.0225, rb: 0.0225 });
  return { fingers: [...fs.map((f) => f.chain), string(thumb.slice(1), [0.0118, 0.0104, 0.0102, 0.0084], 0.0015)], palm: chain(palm, 0.011), wrist: w };
}

//        y, drift, ride, size, reach: little finger first
const LEAD = hand(-1, LEAD_WRIST, [[-0.026, -0.001, 0, 0.88, 0.92], [-0.0435, -0.002, 0, 0.98, 1], [-0.0625, -0.002, 0, 1.02, 1.05], [-0.082, -0.002, 0, 1, 0.98]],
  [[0.036, 0.005, -0.018], [0.0335, -0.030, -0.006], [0.0268, -0.056, 0.004], [0.0224, -0.074, 0.006], [0.0205, -0.094, 0.006]]);
const TRAIL = hand(1, TRAIL_WRIST, [[-0.083, 0.010, 0.0135, 0.88, 0.45], [-0.102, 0.002, 0, 0.98, 1], [-0.1215, -0.001, 0, 1.02, 1.05], [-0.142, -0.011, 0, 1, 0.95]],
  [[0.046, -0.07, 0.022], [0.0425, -0.100, 0.014], [0.0345, -0.124, 0.001], [0.0262, -0.141, -0.006], [0.0205, -0.158, -0.009]]);

const blend = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
function toBone(x: number, y: number, z: number, o: Bone): number {
  const bx = o.b[0] - o.a[0], by = o.b[1] - o.a[1], bz = o.b[2] - o.a[2], px = x - o.a[0], py = y - o.a[1], pz = z - o.a[2];
  const t = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (o.ra + (o.rb - o.ra) * t);
}
const toChain = (x: number, y: number, z: number, c: Chain) => { const far = Math.hypot(x - c.c[0], y - c.c[1], z - c.c[2]) - c.r; if (far > 0.012) return far; let d = 1; for (const b of c.bones) d = blend(d, toBone(x, y, z, b), c.k); return d; };
function toHand(x: number, y: number, z: number, h: Hand): number {
  // Neighbouring fingers barely merge, leaving a crease; all of them grow out of the palm.
  let d = 1; for (const f of h.fingers) d = blend(d, toChain(x, y, z, f), 0.0012);
  return blend(d, toChain(x, y, z, h.palm), 0.006);
}

/** Skin a hand: one vertex per cell the surface passes through, joined up across cell edges. */
function skin(h: Hand, cell: number): { pos: Float32Array; nor: Float32Array; idx: number[] } {
  const lo = [1, 1, 1], hi = [-1, -1, -1];
  for (const c of [...h.fingers, h.palm]) for (const b of c.bones) for (const p of [b.a, b.b]) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i] - 0.03); hi[i] = Math.max(hi[i], p[i] + 0.03); }
  const n = lo.map((v, i) => Math.ceil((hi[i] - v) / cell) + 1), at = (i: number, j: number, k: number) => i + n[0] * (j + n[1] * k), d = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) d[at(i, j, k)] = toHand(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell, h);
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], ids = new Int32Array(d.length).fill(-1), step = [1, n[0], n[0] * n[1]], e = 0.0016;
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let c = 0, x = 0, y = 0, z = 0; const o = at(i, j, k);
    for (let a = 0; a < 3; a++) for (let q = 0; q < 4; q++) {
      const u = (a + 1) % 3, v = (a + 2) % 3, p = [0, 0, 0]; p[u] = q & 1; p[v] = q >> 1;
      const s = o + p[0] * step[0] + p[1] * step[1] + p[2] * step[2], d0 = d[s], d1 = d[s + step[a]]; if (d0 < 0 === d1 < 0) continue;
      p[a] = d0 / (d0 - d1); x += p[0]; y += p[1]; z += p[2]; c++;
    }
    if (!c) continue; ids[o] = pos.length / 3; const px = lo[0] + (i + x / c) * cell, py = lo[1] + (j + y / c) * cell, pz = lo[2] + (k + z / c) * cell; pos.push(px, py, pz);
    const gx = toHand(px + e, py, pz, h) - toHand(px - e, py, pz, h), gy = toHand(px, py + e, pz, h) - toHand(px, py - e, pz, h), gz = toHand(px, py, pz + e, h) - toHand(px, py, pz - e, h), l = Math.hypot(gx, gy, gz) || 1; nor.push(gx / l, gy / l, gz / l);
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const o = at(i, j, k), inside = d[o] < 0;
    for (let a = 0; a < 3; a++) {
      if (inside === d[o + step[a]] < 0) continue; const u = step[(a + 1) % 3], v = step[(a + 2) % 3], q = [ids[o - u - v], ids[o - v], ids[o], ids[o - u]]; if (!inside) q.reverse();
      idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    }
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), idx };
}

const made = new Map<string, ReturnType<typeof skin>>();
/** `fine` for the player's own hands, seen close up. */
export function buildHands(flesh: string, fine: boolean, gloves: [Glove | null, Glove | null]): THREE.BufferGeometry {
  const cell = fine ? 0.0032 : 0.0056, bare = rgb(flesh);
  return mergeGeometries(([[LEAD, gloves[0], 'l'], [TRAIL, gloves[1], 't']] as const).map(([h, glove, id]) => {
    const key = id + cell; let s = made.get(key); if (!s) made.set(key, (s = skin(h, cell)));
    const g = new THREE.BufferGeometry(), col = new Float32Array(s.pos.length);
    for (let i = 0; i < col.length; i += 3) {
      // Skin creases between the fingers sit in shade.
      const x = s.pos[i], y = s.pos[i + 1], z = s.pos[i + 2], out = 0.0045, open = Math.min(1, Math.max(0, toHand(x + s.nor[i] * out, y + s.nor[i + 1] * out, z + s.nor[i + 2] * out, h) / out)), m = 0.62 + 0.38 * open, c: RGB = glove ? glove.at(Math.hypot(x - h.wrist[0], y - h.wrist[1], z - h.wrist[2]), x, y, z) : bare;
      col[i] = c[0] * m; col[i + 1] = c[1] * m * (0.96 + 0.04 * open); col[i + 2] = c[2] * m * (0.93 + 0.07 * open);
    }
    g.setAttribute('position', new THREE.BufferAttribute(s.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(s.nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(s.idx);
    return g.toNonIndexed();
  }))!;
}
