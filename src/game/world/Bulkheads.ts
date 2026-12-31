import * as THREE from 'three';
import type { Course } from '../../../shared/layout';
import { rng } from '../../../shared/math';
import { Skin, pattern, type V } from './HouseKit';
import { Solids, box } from './Props';
import { inSquares } from './split';

/** Upright planks gone silver above and black with damp below. One picture is 2.4 m wide and as much high; the water stands at the foot of it. */
const planks = () => pattern(2.4, 0.9, (g, n, r) => {
  const cols = 10, w = n / cols; for (let i = 0; i < cols; i++) {
    const l = 25 + r() * 9, h = 28 + r() * 8, x = i * w; const f = g.createLinearGradient(0, 0, 0, n); f.addColorStop(0, `hsl(${h} 18% ${l * 0.45}%)`); f.addColorStop(0.09, `hsl(${h} 20% ${l * 0.62}%)`); f.addColorStop(0.2, `hsl(${h} 24% ${l}%)`); f.addColorStop(1, `hsl(${h} 20% ${l * 1.12}%)`); g.fillStyle = f; g.fillRect(x, 0, w, n);
    for (let k = 0; k < 16; k++) { g.fillStyle = `rgba(${r() < 0.55 ? '30,22,14' : '200,180,150'},${0.05 + r() * 0.12})`; g.fillRect(x + 3 + r() * (w - 6), r() * n, 1 + r() * 1.6, 40 + r() * 240); } g.fillStyle = 'rgba(10,7,4,.85)'; g.fillRect(x, 0, 2.4, n); g.fillStyle = 'rgba(255,240,210,.12)'; g.fillRect(x + 2.4, 0, 1.2, n);
  }
}, 1981);
const CAP: V = [0.255, 0.195, 0.135], POST: V = [0.17, 0.125, 0.085];

/** The timber walls round the lakes that have them: planks along the water, a flat beam on top level with the grass, and round-headed posts. */
export function bulkheads(course: Course, low: boolean): THREE.Group {
  const { POOLS, plan, groundHeight, poolAt } = course, wall = new Skin(), s = new Solids(), r = rng(17), group = new THREE.Group(); group.name = 'bulkheads';
  for (const pool of POOLS) {
    if (!pool.shape || !plan.walls) continue; const l = pool.shape.line, n = l.length / 2, level = pool.pts[0].y;
    // Walked at even steps, so that every plank and post falls where a carpenter would put it.
    const pts: { x: number; d: number }[] = []; let carry = 0; const STEP = 0.8; for (let k = 0; k < n; k++) { const ax = l[k * 2], ad = l[k * 2 + 1], bx = l[((k + 1) % n) * 2], bd = l[((k + 1) % n) * 2 + 1], len = Math.hypot(bx - ax, bd - ad); let t = carry; for (; t < len; t += STEP) pts.push({ x: ax + ((bx - ax) * t) / len, d: ad + ((bd - ad) * t) / len }); carry = t - len; }
    const m = pts.length; if (m < 6) continue; const edge = pts.map((p, i) => {
      const a = pts[(i + m - 1) % m], b = pts[(i + 1) % m], u = b.x - a.x, v = b.d - a.d, q = Math.hypot(u, v) || 1, nx = -v / q, nd = u / q, inward = (poolAt(p.x + nx * 0.6, p.d + nd * 0.6)?.sdf ?? 1) < 0 ? 1 : -1, on = plan.walls!(p.x, p.d) > 0.45;
      return { on, x: p.x, d: p.d, nx: nx * inward, nd: nd * inward, top: on ? Math.max(level + 0.42, Math.min(level + 1.5, groundHeight(p.x - nx * inward * 0.12, -(p.d - nd * inward * 0.12)) + 0.035)) : 0 };
    }), top = edge.map((e, i) => { let t = 0, w = 0; for (let k = -2; k <= 2; k++) { const q = edge[(i + k + m) % m]; if (q.on) { t += q.top; w++; } } return w ? t / w : e.top; });
    for (let i = 0; i < m; i++) {
      const j = (i + 1) % m, a = edge[i], b = edge[j]; if (!a.on || !b.on) continue; const at = (e: typeof a, o: number, y: number): V => [e.x + e.nx * o, y, -(e.d + e.nd * o)], u0 = i * STEP, u1 = u0 + STEP, foot = level - 0.5, face = 0.5;
      wall.quad([at(a, face, foot), at(b, face, foot), at(b, face, top[j]), at(a, face, top[i])], [[u0, 0.0], [u1, 0.0], [u1, top[j] - foot], [u0, top[i] - foot]]);
      // The beam: top, front lip and back.
      const back = -0.02, out = 0.57, h = 0.11, c = [0.92, 1, 1.06, 0.97][(i >> 1) % 4] * (0.96 + r() * 0.08), strip = (p: V, q: V, w: V, z: V) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...p, ...q, ...w, ...p, ...w, ...z], 3)); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(12), 2)); s.add(g, [CAP[0] * c, CAP[1] * c, CAP[2] * c], 0, 0, 0); };
      const A = at(a, back, top[i]), B = at(b, back, top[j]), C = at(b, out, top[j]), D = at(a, out, top[i]), E = at(b, out, top[j] - h), F = at(a, out, top[i] - h), flip = a.nx * -(b.d - a.d) - a.nd * -(b.x - a.x) < 0; if (flip) { strip(B, A, D, C); strip(C, D, F, E); } else { strip(A, B, C, D); strip(D, C, E, F); }
      if (i % 3 === 0) { const t = 0.85 + r() * 0.3; s.add(box(0.17, 0.95 + (top[i] - level), 0.17), [POST[0] * t, POST[1] * t, POST[2] * t], a.x + a.nx * 0.6, (top[i] - 0.12 + level - 0.6) / 2, -(a.d + a.nd * 0.6), 0, Math.atan2(a.nx, -a.nd)); }
    }
  }
  const mat = planks(); if (low) mat.envMapIntensity = 0.2; const planked = new THREE.Mesh(wall.geometry(), mat), wood = new THREE.Mesh(s.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, envMapIntensity: 0.35, side: THREE.DoubleSide })); planked.name = 'planks'; wood.name = 'beams'; planked.receiveShadow = wood.receiveShadow = true;
  group.add(inSquares(planked, 300), inSquares(wood, 300)); return group;
}
