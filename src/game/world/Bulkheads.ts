import * as THREE from 'three';
import type { Course } from '../../../shared/layout';
import { rng } from '../../../shared/math';
import { pattern, type V } from './HouseKit';
import { inSquares } from './split';

/** Where the grass stops under the board on top, in metres in from the water's edge. */ export const GRASS_ENDS = 0.3;
const wrapped = (g: CanvasRenderingContext2D, n: number, x: number, y: number, w: number, h: number) => { for (const a of [0, n]) for (const b of [0, n]) if (x + w - a > 0 && y + h - b > 0) g.fillRect(x - a, y - b, w, h); };
/** Upright planks: silver-brown above, wet and green-black at the water. One picture is 2.4 m wide and as much high; the water stands 0.5 m from the foot of it. */
const planks = () => pattern(2.4, 0.88, (g, n, r) => {
  const m = n / 2.4, edges = [0]; while (edges[edges.length - 1] < n - 58) edges.push(edges[edges.length - 1] + 38 + r() * 14); edges[edges.length - 1] = n;
  for (let i = 0; i + 1 < edges.length; i++) {
    const x = edges[i], w = edges[i + 1] - x, l = 27 + r() * 10, h = 27 + r() * 8, y = (v: number) => n - v * m, f = g.createLinearGradient(0, y(0), 0, y(2.4)); // drawn with the foot at the bottom of the picture
    f.addColorStop(0, `hsl(${h + 22} 22% ${l * 0.32}%)`); f.addColorStop(0.21, `hsl(${h + 26} 24% ${l * 0.42}%)`); f.addColorStop(0.255, `hsl(${h + 14} 24% ${l * 0.62}%)`); f.addColorStop(0.33, `hsl(${h} 25% ${l * 0.95}%)`); f.addColorStop(1, `hsl(${h} 21% ${l * 1.18}%)`); g.fillStyle = f; g.fillRect(x, 0, w, n);
    for (let k = 0; k < 26; k++) { g.fillStyle = `rgba(${r() < 0.6 ? '26,18,11' : '214,194,162'},${0.05 + r() * 0.13})`; wrapped(g, n, x + 3 + r() * (w - 6), r() * n, 0.8 + r() * 1.3, 50 + r() * 260); }
    if (r() < 0.55) { const kx = x + w * (0.3 + r() * 0.4), ky = r() * n * 0.55; g.fillStyle = 'rgba(28,18,10,.55)'; g.beginPath(); g.ellipse(kx, ky, 3.2, 5.5, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(30,20,12,.28)'; g.lineWidth = 1; for (const q of [6, 9]) { g.beginPath(); g.ellipse(kx, ky, q * 0.7, q * 1.7, 0, 0, 7); g.stroke(); } }
    // The joint: a dark line with a worn, paler arris on either side of it.
    g.fillStyle = 'rgba(8,5,3,.94)'; g.fillRect(x - 1.4, 0, 2.8, n); g.fillStyle = 'rgba(255,238,206,.17)'; g.fillRect(x + 1.6, 0, 1.6, n); g.fillStyle = 'rgba(0,0,0,.24)'; g.fillRect(x + w - 4, 0, 2.6, n);
  }
}, 1981);
/** Sawn timber with the grain along the picture, 1.2 m to a side. */
const sawn = () => pattern(1.2, 0.86, (g, n, r) => {
  g.fillStyle = 'hsl(32 20% 62%)'; g.fillRect(0, 0, n, n);
  for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(${r() < 0.55 ? '58,42,27' : '240,226,200'},${0.05 + r() * 0.13})`; wrapped(g, n, r() * n, r() * n, 60 + r() * 330, 0.7 + r() * 1.7); }
  for (let k = 0; k < 9; k++) { const x = r() * n, y = r() * n; g.fillStyle = 'rgba(48,31,18,.5)'; g.beginPath(); g.ellipse(x, y, 7, 3.6, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(48,33,20,.22)'; g.lineWidth = 1.2; for (const q of [1.9, 2.8]) { g.beginPath(); g.ellipse(x, y, 7 * q, 3.4 * q, 0, 0, 7); g.stroke(); } }
  for (let k = 0; k < 26; k++) { g.fillStyle = `rgba(24,16,9,${0.25 + r() * 0.3})`; wrapped(g, n, r() * n, r() * n, 50 + r() * 190, 1.1); }
}, 77);

/** Faces with a picture and a tint each. */
class Joinery {
  private pos: number[] = []; private uv: number[] = []; private col: number[] = []; private nor: number[] = [];
  private static A = new THREE.Vector3(); private static B = new THREE.Vector3();
  /** Four corners; turned over if they face away from `out`. */
  quad(p: [V, V, V, V], t: [number, number][], c: V | [V, V, V, V], out: V): void {
    const { A, B } = Joinery; A.set(p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]); B.set(p[3][0] - p[0][0], p[3][1] - p[0][1], p[3][2] - p[0][2]); A.cross(B).normalize(); const over = A.x * out[0] + A.y * out[1] + A.z * out[2] < 0; if (over) A.negate();
    for (const k of over ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) { this.pos.push(...p[k]); this.uv.push(...t[k]); this.col.push(...((typeof c[0] === 'number' ? c : c[k]) as V)); this.nor.push(A.x, A.y, A.z); }
  }
  geometry(): THREE.BufferGeometry { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', this.pos, 3], ['normal', this.nor, 3], ['uv', this.uv, 2], ['color', this.col, 3]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); return g; }
}

/** One place along a wall: on the water's edge, which way the water lies, and how high the top is. */
interface Post { x: number; d: number; nx: number; nd: number; top: number; /** Metres along the wall. */ s: number }
const STEP = 0.8, FACE = 0.5, BAY = 3;

/**
 * The timber walls round the lakes that have them. Upright planks held by a rail bolted through to round piles, a bevelled board on
 * top level with the grass, and at either end a wing that turns back and goes under the bank.
 */
export function bulkheads(course: Course, low: boolean): THREE.Group {
  const { POOLS, plan, groundHeight, poolAt } = course, wall = new Joinery(), s = new Joinery(), r = rng(17), group = new THREE.Group(); group.name = 'bulkheads';
  for (const pool of POOLS) {
    if (!pool.shape || !plan.walls) continue; const l = pool.shape.line, n = l.length / 2, level = pool.pts[0].y;
    // Walked at even steps, so that every plank and pile falls where a carpenter would put it.
    const pts: { x: number; d: number }[] = []; let carry = 0; for (let k = 0; k < n; k++) { const ax = l[k * 2], ad = l[k * 2 + 1], bx = l[((k + 1) % n) * 2], bd = l[((k + 1) % n) * 2 + 1], len = Math.hypot(bx - ax, bd - ad); let t = carry; for (; t < len; t += STEP) pts.push({ x: ax + ((bx - ax) * t) / len, d: ad + ((bd - ad) * t) / len }); carry = t - len; }
    const m = pts.length; if (m < 6) continue; const edge = pts.map((p, i) => {
      const a = pts[(i + m - 1) % m], b = pts[(i + 1) % m], u = b.x - a.x, v = b.d - a.d, q = Math.hypot(u, v) || 1, nx = -v / q, nd = u / q, inward = (poolAt(p.x + nx * 0.6, p.d + nd * 0.6)?.sdf ?? 1) < 0 ? 1 : -1, on = plan.walls!(p.x, p.d) > 0.45;
      return { on, x: p.x, d: p.d, nx: nx * inward, nd: nd * inward, top: on ? Math.max(level + 0.42, Math.min(level + 1.5, groundHeight(p.x - nx * inward * 0.12, -(p.d - nd * inward * 0.12)))) + 0.03 : 0 };
    });
    // Every stretch of wall on its own, from one end to the other. One that goes all the way round has no ends.
    const all = edge.every((e) => e.on), first = all ? 0 : edge.findIndex((e, i) => e.on && !edge[(i + m - 1) % m].on), runs: (typeof edge)[] = []; if (first < 0) continue;
    if (all) runs.push([...edge, edge[0]]); else for (let k = 0; k < m; k++) { const i = (first + k) % m; if (!edge[i].on) continue; if (!edge[(i + m - 1) % m].on) runs.push([]); runs[runs.length - 1].push(edge[i]); }
    for (const run of runs) if (run.length > 3) build(run.map((e, i) => { let t = 0, w = 0; for (let k = -2; k <= 2; k++) { const q = all ? edge[(i + k + m) % m] : run[i + k]; if (q) { t += q.top; w++; } } return { ...e, top: t / w, s: i * STEP }; }), level, all);
  }
  /** One wall. The offsets below are metres out over the water from its edge. */
  function build(run: Post[], level: number, ring: boolean): void {
    const at = (e: Post, o: number, y: number): V => [e.x + e.nx * o, y, -(e.d + e.nd * o)], out = (e: Post): V => [e.nx, 0, -e.nd], foot = level - 0.5, end = run.length - 1;
    const shade: V = [0.42, 0.42, 0.42], full: V = [1, 1, 1];
    for (let i = 0; i < end; i++) {
      const a = run[i], b = run[i + 1], ya = a.top - 0.07, yb = b.top - 0.07; // under the board on top it is always in shade
      wall.quad([at(a, FACE, foot), at(b, FACE, foot), at(b, FACE, yb - 0.2), at(a, FACE, ya - 0.2)], [[a.s, 0], [b.s, 0], [b.s, yb - 0.2 - foot], [a.s, ya - 0.2 - foot]], full, out(a));
      wall.quad([at(a, FACE, ya - 0.2), at(b, FACE, yb - 0.2), at(b, FACE, yb), at(a, FACE, ya)], [[a.s, ya - 0.2 - foot], [b.s, yb - 0.2 - foot], [b.s, yb - foot], [a.s, ya - foot]], [full, full, shade, shade], out(a));
    }
    /** A timber drawn along the wall in lengths of a few metres, with a hair between one and the next. `line` goes round it: out, and down from the top. */
    const along = (line: [number, number][], lengths: number, tint: V, off: number) => {
      for (let i = 0; i < end;) {
        const last = Math.min(end, i + (i ? lengths : lengths - off)), k = 0.86 + r() * 0.26, warm = 1 + (r() - 0.5) * 0.08, c: V = [tint[0] * k * warm, tint[1] * k, tint[2] * k * (2 - warm)], shift = r() * 9, side = r() * 9;
        const nip = (e: Post, f: Post, by: number): Post => ({ ...e, x: e.x + ((f.x - e.x) * by) / STEP, d: e.d + ((f.d - e.d) * by) / STEP }), piece = run.slice(i, last + 1); piece[0] = nip(piece[0], piece[1], i || !ring ? 0.004 : 0); piece[piece.length - 1] = nip(piece[piece.length - 1], piece[piece.length - 2], 0.004);
        for (let j = 0; j + 1 < piece.length; j++) { let w = side; for (let q = 0; q < line.length; q++) { const [o, y] = line[q], [O, Y] = line[(q + 1) % line.length], g = Math.hypot(O - o, Y - y), a = piece[j], b = piece[j + 1], n: V = [a.nx * (Y - y), O - o, -a.nd * (Y - y)]; s.quad([at(a, o, a.top - y), at(b, o, b.top - y), at(b, O, b.top - Y), at(a, O, a.top - Y)], [[a.s + shift, w], [b.s + shift, w], [b.s + shift, w + g], [a.s + shift, w + g]], c, [n[0], n[1], n[2]]); w += g; } }
        if (!low) for (const [e, f] of [[piece[0], piece[1]], [piece[piece.length - 1], piece[piece.length - 2]]]) { const O = line.map((q) => q[0]), Y = line.map((q) => q[1]), o0 = Math.min(...O), o1 = Math.max(...O), y0 = Math.min(...Y), y1 = Math.max(...Y), k2: V = [c[0] * 0.6, c[1] * 0.6, c[2] * 0.6]; s.quad([at(e, o0, e.top - y1), at(e, o1, e.top - y1), at(e, o1, e.top - y0), at(e, o0, e.top - y0)], [[0, 0], [0, 0.2], [0.05, 0.2], [0.05, 0]], k2, [e.x - f.x, 0, f.d - e.d]); }
        i = last;
      }
    };
    const B = 0.012; along(low ? [[0.2, 0], [0.63, 0], [0.63, 0.062], [0.2, 0.062]] : [[0.2 + B, 0], [0.63 - B, 0], [0.63, B], [0.63, 0.062], [0.2, 0.062], [0.2, B]], 4, [0.60, 0.51, 0.40], 1);
    along([[0.5, 0.07], [0.585, 0.07], [0.585, 0.215], [0.5, 0.215]], 5, [0.41, 0.335, 0.25], 2);
    const sides = low ? 6 : 10;
    for (let i = 0; i <= end; i++) if (i % BAY === 1 || (!ring && i === end && i % BAY !== 2)) {
      // A round pile, cut off under the board; and the bolt that ties it through the rail into the bank.
      const e = run[i], R = 0.105, y0 = level - 0.62, y1 = e.top - 0.062, [cx, , cz] = at(e, FACE + 0.02, 0), a0 = Math.atan2(-e.nd, e.nx), k = 0.85 + r() * 0.3, shift = r() * 5, wet: V = [0.115 * k, 0.115 * k, 0.075 * k], dry: V = [0.36 * k, 0.29 * k, 0.215 * k], damp = Math.min(y1 - 0.05, level + 0.16);
      for (let q = 0; q < sides; q++) { const f = a0 - 1.62 + (3.24 * q) / sides, g = f + 3.24 / sides, P = (w: number, y: number, z = R): V => [cx + Math.cos(w) * z, y, cz + Math.sin(w) * z], n: V = [Math.cos((f + g) / 2), 0, Math.sin((f + g) / 2)]; for (const [u, v, cu, cv] of [[y0, damp, wet, wet], [damp, damp + 0.09, wet, dry], [damp + 0.09, y1, dry, dry]] as [number, number, V, V][]) if (v > u) s.quad([P(f, u), P(g, u), P(g, v), P(f, v)], [[u + shift, f * R], [u + shift, g * R], [v + shift, g * R], [v + shift, f * R]], [cu, cu, cv, cv], n); }
      if (!low) for (const [z, h, c] of [[0.034, 0.012, [0.20, 0.17, 0.15]], [0.017, 0.026, [0.28, 0.24, 0.21]]] as [number, number, V][]) { const y = e.top - 0.142, o = R + 0.02, T = (w: number, q: number, k3: number): V => { const u = Math.cos(w) * k3, v = Math.sin(w) * k3; return [cx + e.nx * (o + q) - e.nd * u, y + v, cz - e.nd * (o + q) - e.nx * u]; }; for (let q = 0; q < 8; q++) { const f = (q * Math.PI) / 4, g = f + Math.PI / 4, t: [number, number][] = [[0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01]], mid = (f + g) / 2; s.quad([T(f, -0.03, z), T(g, -0.03, z), T(g, h, z), T(f, h, z)], t, c, [-e.nd * Math.cos(mid), Math.sin(mid), -e.nx * Math.cos(mid)]); s.quad([T(0, h, 0), T(f, h, z), T(mid, h, z), T(g, h, z)], t, c, out(e)); } }
    }
    // The ends: the wall turns back into the bank until the grass has closed over it.
    if (!ring) for (const [e, f] of [[run[0], run[1]], [run[end], run[end - 1]]]) {
      const q = Math.hypot(e.x - f.x, e.d - f.d), tx = (e.x - f.x) / q, td = (e.d - f.d) / q, P = (o: number, along: number, y: number): V => [e.x + e.nx * o + tx * along, y - (o < 0 ? 0.3 : 0), -(e.d + e.nd * o + td * along)], from = 0.63, to = -0.75, side: V = [tx, 0, -td];
      wall.quad([P(from - 0.03, 0.02, foot), P(to, 0.02, foot), P(to, 0.02, e.top - 0.05), P(from - 0.03, 0.02, e.top - 0.05)], [[0, 0], [from - to, 0], [from - to, e.top - 0.05 - foot], [0, e.top - 0.05 - foot]], full, side);
      const c: V = [0.55, 0.465, 0.365], rect = (y: number, Y: number, a0: number, a1: number, c2: V) => { s.quad([P(from, a0, Y), P(to, a0, Y), P(to, a1, Y), P(from, a1, Y)], [[0, 0], [1.38, 0], [1.38, a1 - a0], [0, a1 - a0]], c2, [0, 1, 0]); s.quad([P(from, a1, y), P(to, a1, y), P(to, a1, Y), P(from, a1, Y)], [[0, 0], [1.38, 0], [1.38, Y - y], [0, Y - y]], c2, side); s.quad([P(from, a0, y), P(from, a1, y), P(from, a1, Y), P(from, a0, Y)], [[0, 0], [0, a1 - a0], [Y - y, a1 - a0], [Y - y, 0]], c2, out(e)); }; rect(e.top - 0.062, e.top, 0.0, 0.15, c); rect(e.top - 0.215, e.top - 0.07, 0.0, 0.1, [0.41, 0.335, 0.25]);
    }
  }
  const board = planks(), beam = sawn(); for (const m of [board, beam]) { m.vertexColors = true; m.side = THREE.FrontSide; m.envMapIntensity = low ? 0.2 : 0.35; if (!low) { m.bumpMap = m.map; m.bumpScale = 1.4; } }
  const planked = new THREE.Mesh(wall.geometry(), board), wood = new THREE.Mesh(s.geometry(), beam); planked.name = 'planks'; wood.name = 'beams'; planked.receiveShadow = wood.receiveShadow = true;
  group.add(inSquares(planked, 300), inSquares(wood, 300)); return group;
}
