import * as THREE from 'three';
import type { Course } from '../../../shared/layout';
import { rng } from '../../../shared/math';
import { inSquares } from './split';
import { canvas } from './textures';

/**
 * Pot bunkers, built the way they are at the old links: a wall of turves laid flat one on another all the way round, a lip of grass
 * hanging over it, and a flat floor of sand. The land leaves these places out, for no grid of squares can stand upright.
 */
function turves(): THREE.CanvasTexture {
  const w = 512, h = 256, [c, g] = canvas(w, h), r = rng(77), rows = 11, t = h / rows; g.fillStyle = '#3a3021'; g.fillRect(0, 0, w, h);
  for (let j = 0; j < rows; j++) { const y = j * t, top = 1 - j / rows; for (let x = 0; x < w; x += 4) { const wob = Math.sin((x / w) * 12.566 + j * 2) * 1.6 + Math.sin((x / w) * 37.7 + j) * 0.9, dry = 0.5 + 0.5 * Math.sin((x / w) * 18.85 + j * 4.1), l = 27 + top * 9 + r() * 8, f = g.createLinearGradient(0, y + wob, 0, y + t + wob); f.addColorStop(0, `hsl(${58 - dry * 18} ${26 - dry * 4}% ${l * 1.12}%)`); f.addColorStop(0.35, `hsl(${50 - dry * 14} 25% ${l * 0.92}%)`); f.addColorStop(0.72, `hsl(34 26% ${l * 0.66}%)`); f.addColorStop(1, 'hsl(30 32% 12%)'); g.fillStyle = f; g.fillRect(x, y + wob, 4.5, t); }
    for (let i = 0; i < 150; i++) { const x = r() * w, k = r(); g.strokeStyle = k < 0.6 ? `rgba(138,130,82,${0.25 + r() * 0.35})` : 'rgba(196,172,104,.4)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y + r() * 5); g.lineTo(x + (r() - 0.5) * 5, y + 7 + r() * 11); g.stroke(); } }
  const foot = g.createLinearGradient(0, h * 0.8, 0, h); foot.addColorStop(0, 'rgba(188,168,128,0)'); foot.addColorStop(1, 'rgba(196,176,136,.75)'); g.fillStyle = foot; g.fillRect(0, h * 0.8, w, h * 0.2);
  const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; x.wrapS = THREE.RepeatWrapping; x.anisotropy = 4; return x;
}
/** An outline gone over in even steps. */
function walked(line: readonly number[], every: number): [number, number][] {
  const n = line.length / 2; let long = 0; const l: number[] = []; for (let i = 0; i < n; i++) { const j = (i + 1) % n, q = Math.hypot(line[j * 2] - line[i * 2], line[j * 2 + 1] - line[i * 2 + 1]); l.push(q); long += q; }
  const m = Math.max(10, Math.round(long / every)), out: [number, number][] = []; let i = 0, run = 0; for (let k = 0; k < m; k++) { const want = (k / m) * long; while (run + l[i] < want && i < n - 1) run += l[i++]; const t = l[i] ? (want - run) / l[i] : 0, j = (i + 1) % n; out.push([line[i * 2] + (line[j * 2] - line[i * 2]) * t, line[i * 2 + 1] + (line[j * 2 + 1] - line[i * 2 + 1]) * t]); } return out;
}
export function potBunkers(c: Course, turf: THREE.Material, sand: THREE.Material, low: boolean): THREE.Group {
  const group = new THREE.Group(), pos: number[] = [], uv: number[] = [], idx: number[] = [], gp: number[] = [], gn: number[] = [], gi: number[] = [], fp: number[] = [], fi: number[] = [], { bunkerSdf: sdf, groundHeight: h } = c, e = 0.35;
  /** Moves a point straight in or out until it is `to` metres from the edge. */
  const off = (x: number, d: number, to: number): [number, number] => { for (let k = 0; k < 5; k++) { const s = sdf(x, d) - to; if (Math.abs(s) < 0.01) break; let gx = sdf(x + e, d) - sdf(x - e, d), gd = sdf(x, d + e) - sdf(x, d - e); const l = Math.hypot(gx, gd) || 1; gx /= l; gd /= l; x -= gx * s; d -= gd * s; } return [x, d]; };
  for (const b of c.SANDS) {
    if (!b.line) continue; const at = walked(b.line, low ? 0.8 : 0.42), n = at.length, left = at.reduce((q, [x, d], k) => { const [u, v] = at[(k + 1) % n]; return q + x * v - u * d; }, 0) < 0, from = pos.length / 3, lip = gp.length / 3; let run = 0; const floor: [number, number][] = [];
    // The top of the wall runs level with the turf a step back from it, evened out along its length.
    const rim = at.map(([x, d]) => off(x, d, 0)), up = rim.map(([x, d]) => { const [u, v] = off(x, d, 0.34); return h(u, -v); }), top = up.map((_, k) => { let s = 0; for (let e = -2; e <= 2; e++) s += up[(k + e + n) % n]; return s / 5; });
    for (let k = 0; k <= n; k++) { const [x, d] = at[k % n]; // the first again at the end, so that the picture on the wall meets itself
      const edge = rim[k % n], out = off(edge[0], edge[1], 0.62), foot = off(edge[0], edge[1], -0.36), deep = off(edge[0], edge[1], -0.56), y = top[k % n], low = h(deep[0], -deep[1]); if (k) run += Math.hypot(x - at[k - 1][0], d - at[k - 1][1]); if (k < n) floor.push(foot);
      const far = off(edge[0], edge[1], 0.2); pos.push(edge[0], y + 0.015, -edge[1], (edge[0] * 2 + foot[0]) / 3, (y * 1.1 + low * 0.9) / 2, -(edge[1] * 2 + foot[1]) / 3, foot[0], low - 0.03, -foot[1]); uv.push(run / 2.4, 1, run / 2.4, 0.46, run / 2.4, 0);
      gp.push(out[0], h(out[0], -out[1]) + 0.012, -out[1], far[0], Math.max(h(far[0], -far[1]) + 0.012, y * 0.8 + h(out[0], -out[1]) * 0.2), -far[1], edge[0], y + 0.02, -edge[1]); gn.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
      if (k < n) for (const o of [0, 1]) { const p = from + k * 3 + o, q = p + 3; idx.push(p, q, p + 1, q, q + 1, p + 1); const s = lip + k * 3 + o, t = s + 3; if (left) gi.push(s, s + 1, t, t, s + 1, t + 1); else gi.push(s, t, s + 1, t, t + 1, s + 1); }
    }
    // The sand, raked up a little all round: a sheet of small squares that runs in under the wall.
    const step = low ? 0.9 : 0.5, xs = floor.map((q) => q[0]), ds = floor.map((q) => q[1]), x0 = Math.min(...xs) - step, d0 = Math.min(...ds) - step, nx = Math.ceil((Math.max(...xs) - x0) / step) + 1, nd = Math.ceil((Math.max(...ds) - d0) / step) + 1, ids: number[] = [];
    for (let j = 0; j <= nd; j++) for (let i = 0; i <= nx; i++) { const u = x0 + i * step, w = d0 + j * step, s = sdf(u, w); if (s > step * 1.5) { ids.push(-1); continue; } const q = s > -0.56 ? off(u, w, -0.56) : [u, w]; ids.push(fp.length / 3); fp.push(u, h(q[0], -q[1]) - (s > -0.3 ? 0.03 : 0), -w); }
    for (let j = 0; j < nd; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, q = [ids[a], ids[a + 1], ids[a + nx + 2], ids[a + nx + 1]]; if (q.some((v) => v < 0) || [0, 1].every((v) => [0, 1].every((w) => sdf(x0 + (i + v) * step, d0 + (j + w) * step) > 0))) continue; fi.push(q[0], q[1], q[2], q[0], q[2], q[3]); }
  }
  const wall = new THREE.BufferGeometry(); wall.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wall.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); wall.setIndex(idx); wall.computeVertexNormals();
  const m = new THREE.Mesh(wall, new THREE.MeshStandardMaterial({ map: turves(), roughness: 0.96, envMapIntensity: 0.4, side: THREE.DoubleSide })); m.receiveShadow = true; m.name = 'turf walls';
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(gn, 3)); g.setIndex(gi); const f = new THREE.Mesh(g, turf); f.receiveShadow = true; f.name = 'turf lips'; const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); o.setIndex(fi); o.computeVertexNormals(); const b = new THREE.Mesh(o, sand); b.receiveShadow = true; b.name = 'pots'; group.add(inSquares(m, 280), inSquares(f, 280), inSquares(b, 280)); return group;
}
