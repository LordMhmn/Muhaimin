import * as THREE from 'three';
import type { Shoes } from '../../shared/wardrobe';
import { shade, Sculpt, type RGB } from './body';

/**
 * Golf shoes, all cut on one last so that every pair sits right under every trouser leg and round every sock. The origin is the
 * ankle, +x the toe, and the ground is at -0.09. The upper is one smooth surface, found from how far along the foot a point is
 * and how far round it; caps, saddles, stripes and laces are thin pieces of leather laid on that same surface, so nothing stands
 * proud of it or sinks into it.
 */
const GROUND = -0.09, MID = 0.0545, HALF = 0.1305;
const RUBBER: RGB = [0.045, 0.045, 0.05], LINING: RGB = [0.09, 0.085, 0.08], WHITE: RGB = [0.82, 0.82, 0.8], GUM: RGB = [0.36, 0.125, 0.055], TAN: RGB = [0.31, 0.135, 0.045], STONE: RGB = [0.44, 0.405, 0.34], CREAM: RGB = [0.78, 0.74, 0.64], CORK: RGB = [0.30, 0.19, 0.10], STEEL: RGB = [0.5, 0.5, 0.52];
type Fn = (x: number) => number;
const table = (t: [number, number][]): Fn => (x) => { if (x <= t[0][0]) return t[0][1]; for (let i = 1; i < t.length; i++) if (x <= t[i][0]) { const [a, p] = t[i - 1], [b, q] = t[i], u = (x - a) / (b - a), m = (k: number) => { const l = t[Math.max(0, k - 1)], r = t[Math.min(t.length - 1, k + 1)]; return (r[1] - l[1]) / (r[0] - l[0] || 1); }, h = b - a, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * p + (u3 - 2 * u2 + u) * h * m(i - 1) + (3 * u2 - 2 * u3) * q + (u3 - u2) * h * m(i); } return t[t.length - 1][1]; };
/** Half the width of the sole at a place along the foot: round heel, narrow waist, broad ball and a blunt, rounded toe. */
const girth = table([[-1, 0.0355], [-0.55, 0.0355], [-0.2, 0.039], [0.35, 0.0485], [0.65, 0.0475], [1, 0.043]]);
const wide: Fn = (x) => { const c = Math.max(-1, Math.min(1, (x - MID) / HALF)); return Math.sqrt(1 - Math.pow(Math.abs(c), c < 0 ? 5 : 3.4)) * girth(c); };

interface Last { top: Fn; /** Where the upper meets the sole. */ base: number; w: number; /** 1 boxy, lower rounder. */ box: number }
const TOPS: Record<'dress' | 'sport' | 'flat', [number, number][]> = {
  dress: [[-0.082, -0.016], [-0.062, -0.007], [-0.015, -0.021], [0.03, -0.005], [0.055, -0.011], [0.08, -0.022], [0.11, -0.0345], [0.14, -0.0425], [0.165, -0.047], [0.179, -0.053], [0.186, -0.063]],
  sport: [[-0.082, -0.010], [-0.062, -0.001], [-0.015, -0.019], [0.03, -0.002], [0.055, -0.008], [0.08, -0.019], [0.11, -0.031], [0.14, -0.0395], [0.165, -0.045], [0.179, -0.051], [0.186, -0.060]],
  flat: [[-0.082, -0.018], [-0.062, -0.010], [-0.015, -0.024], [0.03, -0.009], [0.055, -0.015], [0.08, -0.0255], [0.11, -0.0375], [0.14, -0.0445], [0.165, -0.0485], [0.179, -0.054], [0.186, -0.063]],
};
/** A point on the upper: `t` runs from the heel (0) to the toe (PI), `r` from one side (0) over the instep to the other (PI). */
function bare(l: Last, t: number, r: number): [number, number, number] {
  const x = MID - Math.cos(t) * HALF, W = wide(x) * 0.965 * l.w, H = Math.max(0.002, l.top(x) - l.base), c = Math.cos(r), up = Math.pow(Math.max(0, Math.sin(r)), 0.8);
  return [x, l.base + up * H, Math.sign(c) * Math.pow(Math.abs(c), l.box) * W * (1 - 0.12 * up * Math.min(1, H / 0.07))];
}
const along = (x: number) => Math.acos(Math.max(-1, Math.min(1, (MID - x) / HALF)));
/** The same, lifted square off the leather. */
function skin(l: Last, x: number, r: number, lift: number, out: number[], t = along(x)): void {
  t = Math.max(0.07, Math.min(Math.PI - 0.07, t)); r = Math.max(0.004, Math.min(Math.PI - 0.004, r)); const p = bare(l, t, r); if (!lift) { out.push(...p); return; }
  const a = bare(l, t - 0.03, r), b = bare(l, t + 0.03, r), q = Math.max(0.03, Math.min(Math.PI - 0.03, r)), c = bare(l, t, q - 0.025), d = bare(l, t, q + 0.025);
  const n = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new THREE.Vector3(d[0] - c[0], d[1] - c[1], d[2] - c[2])).normalize(); if (n.x * (p[0] - MID) * 0.3 + n.y * (p[1] - l.base) + n.z * p[2] < 0) n.negate();
  out.push(p[0] + n.x * lift, p[1] + n.y * lift, p[2] + n.z * lift);
}
/** A sheet through a grid of points, always facing away from the inside of the shoe unless told to be left as it is. */
const grid = (nu: number, nv: number, at: (u: number, v: number, out: number[]) => void, asIs = false): THREE.BufferGeometry => {
  const p: number[] = [], k: number[] = []; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) at(i / nu, j / nv, p);
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + 1, c = a + nv + 1, d = c + 1; k.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(k); g.computeVertexNormals(); if (asIs) return g;
  const n = g.attributes.normal.array; let out = 0; for (let i = 0; i < p.length; i += 3) out += n[i] * (p[i] - MID) * 0.3 + n[i + 1] * (p[i + 1] + 0.074) + n[i + 2] * p[i + 2];
  if (out < 0) { for (let i = 0; i < k.length; i += 3) { const t = k[i]; k[i] = k[i + 1]; k[i + 1] = t; } g.setIndex(k); g.computeVertexNormals(); } return g;
};
const upper = (l: Last) => grid(36, 24, (u, v, o) => skin(l, 0, v * Math.PI, 0, o, u * Math.PI));
/** A piece of leather on the upper, from `from` to `to` along the foot; both may change with how far round it is. Its edge turns down. */
const piece = (l: Last, from: Fn, to: Fn, r0: number, r1: number, lift = 0.0013, nu = 6, nv = 18) => {
  const mid = (r0 + r1) / 2; nu = Math.max(nu, Math.ceil(Math.abs(along(to(mid)) - along(from(mid))) * 11.5)); nv = Math.max(nv, Math.ceil(Math.abs(r1 - r0) * 8));
  return grid(nu + 2, nv + 2, (u, v, o) => {
    const i = Math.round(u * (nu + 2)), j = Math.round(v * (nv + 2)), edge = i === 0 || j === 0 || i === nu + 2 || j === nv + 2, s = Math.min(1, Math.max(0, (i - 1) / nu)), r = r0 + (r1 - r0) * Math.min(1, Math.max(0, (j - 1) / nv)), a = along(from(r)), b = along(to(r));
    skin(l, 0, r, edge ? -0.0006 : lift, o, a + (b - a) * s);
  });
};
/** A sole wall between two heights that may change along the foot, closed underneath. `k` is how far it stands out: below, middle, above. */
function wall(lo: Fn, hi: Fn, k: [number, number, number], w: number, x0 = -1, x1 = 1): THREE.BufferGeometry {
  const n = 44, at = (j: number): [number, number] => { const a = (j / n) * Math.PI * 2, x = Math.min(x1, Math.max(x0, MID + Math.cos(a) * HALF)), c = Math.cos(a) * HALF + MID; return [x, c === x ? Math.sign(Math.sin(a)) * wide(x) * w : Math.sign(Math.sin(a)) * wide(x) * w * Math.abs(Math.sin(a)) / Math.max(1e-6, Math.sqrt(1 - ((x - MID) / HALF) ** 2))]; };
  return grid(6, n, (u, v, o) => { const [x, z] = at(Math.round(v * n)), i = Math.round(u * 6), t = [0, 0, 0.5, 1, 1][Math.min(4, i)], f = [0, k[0], k[1], k[2], k[2] - 0.05, 0.5, 0][i], X = MID + (x - MID) * f; o.push(X, i > 4 ? hi(x) - 0.001 : lo(x) + (hi(x) - lo(x)) * t, z * f); });
}
const flat = (y: number): Fn => () => y;

export interface ShoeLook { shoes: Shoes; colour: RGB; trim: RGB; her: boolean }
export function buildShoe({ shoes, colour, trim, her }: ShoeLook): Sculpt {
  const w = her ? 0.9 : 1, s = new Sculpt(), P = Math.PI, dress = shoes === 'derby' || shoes === 'saddle' || shoes === 'wingtip', sport = shoes === 'tour' || shoes === 'dial' || shoes === 'runner', cup = shoes === 'kiltie' || shoes === 'brogue' || shoes === 'court';
  const base = dress ? -0.0745 : sport ? -0.066 : -0.0665, l: Last = { top: table(TOPS[dress ? 'dress' : sport ? 'sport' : 'flat']), base, w, box: dress ? 0.62 : sport ? 0.7 : 0.6 };
  const both = (f: (a: number, b: number) => void) => { f(0, 1); f(P, -1); };
  s.add(upper(l), colour);

  // ---------------------------------------------------------------- what it stands on
  if (dress) {
    // A stitched tan welt, a stacked heel in thin layers and a sole that lifts off the ground at the waist.
    const heel = shoes === 'derby' ? STONE : RUBBER;
    s.add(wall(flat(-0.0785), flat(-0.0735), [1.045, 1.06, 1.035], w), shoes === 'saddle' ? CORK : TAN); s.add(wall(flat(-0.0825), flat(-0.0785), [1.01, 1.03, 1.03], w), heel);
    for (let i = 0; i < 2; i++) s.add(wall(flat(-0.0855 - i * 0.0025), flat(-0.0825 - i * 0.0025), [1.0, 1.025, 1.005], w, -1, -0.012 - i * 0.004), i ? shade(heel, 0.8) : heel); s.add(wall(flat(-0.0865), flat(-0.0822), [0.95, 0.99, 1.0], w, 0.052, 1), shade(heel, 0.85)); s.add(wall(flat(GROUND), flat(-0.088), [0.97, 0.99, 1.0], w, -1, -0.02), RUBBER); s.add(wall(flat(-0.0888), flat(-0.0862), [0.9, 0.93, 0.95], w, 0.064, 0.172), RUBBER);
  } else if (sport) {
    // Foam that is deepest under the heel, dips at the waist and curls up a little at the toe.
    const rise = shoes === 'runner' ? table([[-0.082, -0.050], [-0.05, -0.054], [0, -0.061], [0.05, -0.066], [0.12, -0.0655], [0.186, -0.057]]) : table([[-0.082, -0.054], [-0.04, -0.060], [0.01, -0.063], [0.09, -0.066], [0.15, -0.063], [0.186, -0.055]]), toe = table([[-0.082, -0.084], [-0.06, -0.087], [0.12, -0.087], [0.186, -0.080]]);
    const foam = shoes === 'tour' ? shade(colour, 0.7) : WHITE;
    s.add(wall(toe, rise, shoes === 'runner' ? [1.0, 1.07, 1.0] : [1.0, 1.045, 1.0], w), shoes === 'dial' ? shade(trim, 0.9) : shoes === 'runner' ? (x) => (x < 0.028 ? shade(foam, 0.72) : foam) : foam); s.add(wall(table([[-0.082, -0.0865], [-0.06, GROUND], [0.12, GROUND], [0.186, -0.083]]), table([[-0.082, -0.0835], [0.12, -0.0865], [0.186, -0.0795]]), [0.97, 1.0, 1.01], w), shoes === 'runner' ? shade(trim, 0.8) : RUBBER);
    if (shoes === 'tour') for (let i = 0; i < 2; i++) s.add(wall((x) => rise(x) - 0.0065 - i * 0.006, (x) => rise(x) - 0.005 - i * 0.006, [1.046, 1.052, 1.046], w), shade(foam, 0.55)); // moulded ridges
    if (shoes === 'runner') { // clear cushions under the ball of the foot, grooves at the heel, and teeth all round
      for (const [a, b] of [[0.036, 0.082], [0.092, 0.132]]) s.add(wall(flat(-0.084), flat(-0.0745), [1.02, 1.082, 1.05], w, a, b), [0.55, 0.6, 0.6]);
      for (const k of [-1, 1]) { for (let i = 0; i < 7; i++) { const x = -0.05 + i * 0.0095; s.add(new THREE.BoxGeometry(0.0016, 0.011, 0.002), shade(foam, 0.5), [x, -0.0725, k * wide(x) * 1.066 * w], [k * 0.05, 0, -0.75]); } for (let i = 0; i < 13; i++) { const x = -0.06 + i * 0.0195, z = wide(x) * 0.985 * w; s.add(new THREE.ConeGeometry(0.0032, 0.005, 4), shade(trim, 0.8), [x, GROUND + (x > 0.13 ? (x - 0.13) * 0.13 : 0), k * z], [P, 0.7, 0]); } }
    }
    if (shoes === 'dial') both((side) => s.add(piece(l, flat(-0.045), (r) => 0.075 - Math.abs(r - side) * 0.05, side + (side ? -0.02 : 0.02), side + (side ? -0.34 : 0.34), 0.0018, 8, 4), trim)); // a brace at the waist
  } else if (cup) { // one thick band of rubber all round, over a lugged tread
    const rubber = shoes === 'brogue' ? GUM : WHITE; s.add(wall(flat(-0.0865), flat(-0.0655), [1.02, 1.05, 1.03], w), rubber); s.add(wall(flat(GROUND), flat(-0.0865), [0.99, 1.02, 1.02], w), shoes === 'court' ? GUM : RUBBER);
    s.add(wall(flat(-0.0665), flat(-0.0625), [1.03, 1.045, 1.015], w), shoes === 'kiltie' ? [0.42, 0.32, 0.2] : shoes === 'brogue' ? shade(GUM, 0.8) : trim); if (shoes !== 'court') for (const k of [-1, 1]) for (let i = 0; i < 12; i++) { const x = -0.058 + i * 0.0205; s.add(new THREE.BoxGeometry(0.008, 0.0045, 0.006), RUBBER, [x, -0.0878, k * wide(x) * 1.0 * w], [0, -k * 0.1, 0]); }
  } else { s.add(wall(flat(-0.0865), flat(-0.0655), [1.0, 1.03, 1.02], w), GUM); s.add(wall(flat(GROUND), flat(-0.0865), [0.98, 1.0, 1.0], w), shade(GUM, 0.6)); }
  if (dress || sport) for (const [x, z] of [[-0.058, 0.018], [-0.058, -0.018], [0.085, 0.026], [0.09, -0.026], [0.13, 0.02], [0.135, -0.018]]) s.add(new THREE.CylinderGeometry(0.0062, 0.0035, 0.004, 7), shade(STEEL, 0.5), [x, GROUND + 0.0005, z * w]);

  // ---------------------------------------------------------------- the opening: padding, lining and tongue
  const roll = sport ? 0.0052 : 0.0034, open = (k: number, a: number): [number, number, number] => { const x = -0.0165 + Math.cos(a) * 0.0495 * k; return [x, l.top(x) + 0.0015 + (x < -0.045 ? (-0.045 - x) * 0.12 : 0), Math.sin(a) * 0.0335 * w * k]; };
  s.add(grid(30, 7, (u, v, o) => { const a = u * P * 2, b = v * P * 2, [x, y, z] = open(1, a), n = Math.cos(b) * roll; o.push(x + Math.cos(a) * n, y + Math.sin(b) * roll, z + Math.sin(a) * n * 0.8); }, true), sport ? shoes === 'runner' ? trim : shade(colour, 0.8) : shoes === 'loafer' ? shade(colour, 0.7) : shade(colour, 0.86));
  // Leather from the collar down to the sides, so there is no gap for a sock to show through.
  s.add(grid(40, 4, (u, v, o) => { const a = u * P * 2, [x, y, z] = open(1, a), k = Math.sin(a), q: number[] = []; skin(l, x, P / 2 - Math.sign(k) * Math.abs(k) ** 0.6 * (P / 2 - 0.5), 0.0006, q); o.push(x + (q[0] - x) * v, y + (q[1] - y) * v, z + (q[2] - z) * v); }), shoes === 'runner' ? shade(colour, 0.72) : colour);
  s.add(grid(24, 2, (u, v, o) => { const [x, y, z] = open(1 - v * 0.98, u * P * 2); o.push(x, y + 0.0016, z); }, true), dress ? shade(TAN, 1.25) : shoes === 'runner' ? shade(trim, 0.6) : shoes === 'kiltie' || shoes === 'brogue' ? shade(CREAM, 0.7) : LINING);
  const laces = (n: number, c: RGB, from = 0.05, gap = 0.0145) => { for (let i = 0; i < n; i++) { const x = from + i * gap, half = 0.5 - i * 0.02; for (const k of [-1, 1]) s.add(piece(l, (r) => x - 0.0022 + k * (r - P / 2) * 0.007, (r) => x + 0.0022 + k * (r - P / 2) * 0.007, P / 2 - half, P / 2 + half, 0.0034 + (k > 0 ? 0.0006 : 0), 1, 7), c); }
    const y = l.top(from - 0.006) + 0.004; for (const k of [-1, 1]) s.add(new THREE.TorusGeometry(0.0085, 0.0013, 5, 12).scale(1, 0.62, 1), c, [from - 0.005, y, k * 0.0095], [P / 2 - 0.25, 0, k * 0.5]); s.add(new THREE.SphereGeometry(0.0026, 8, 6), c, [from - 0.005, y, 0]); };
  const stay = (c: RGB, to = 0.108, half = 0.62) => both((_, k) => s.add(piece(l, flat(0.039), (r) => to + 0.006 * Math.sin((r - P / 2) * 3 * k), P / 2 - k * half, P / 2 - k * 0.2, 0.0016, 7, 4), c));
  if (shoes !== 'loafer' && shoes !== 'kiltie') s.add(piece(l, flat(0.034), flat(0.1), P / 2 - 0.3, P / 2 + 0.3, 0.0008, 7, 6), shade(colour, 0.78));

  // ---------------------------------------------------------------- what makes each its own
  const dots = (x: Fn, r0: number, r1: number, n: number, c: RGB, lift = 0.0016) => { for (let i = 0; i <= n; i++) { const r = r0 + ((r1 - r0) * i) / Math.max(1, n), o: number[] = []; skin(l, x(r), r, lift, o); s.add(new THREE.SphereGeometry(0.00125, 5, 4), c, [o[0], o[1], o[2]]); } };
  const wing: Fn = (r) => 0.118 - 0.022 * Math.exp(-(((r - P / 2) / 0.32) ** 2)) - 0.045 * Math.pow(Math.abs(r - P / 2) / (P / 2), 1.6), end = flat(1);
  const band = (r1: number, c: RGB) => both((_, k) => s.add(piece(l, flat(-1), end, P / 2 - k * (P / 2 - 0.02), P / 2 - k * (P / 2 - r1), 0.0011, 26, 4), c));
  /** One slanted dash on each side: our own mark, nobody else's. */
  const dash = (c: RGB, lift = 0.0019) => both((_, k) => s.add(piece(l, (r) => 0.004 + 0.075 * Math.abs(Math.cos(r)) ** 2, (r) => 0.012 + 0.094 * Math.abs(Math.cos(r)) ** 2, P / 2 - k * (P / 2 - 0.34), P / 2 - k * 0.72, lift, 3, 10), c));
  if (shoes === 'derby') { band(0.36, trim); both((_, k) => s.add(piece(l, flat(0.03), (r) => 0.094 - 0.01 * Math.abs(Math.cos(r)), P / 2 - k * 0.78, P / 2 - k * 0.22, 0.0017, 8, 6), shade(colour, 0.95))); s.add(piece(l, flat(-1), flat(-0.066), 0.5, P - 0.5, 0.0013, 4, 14), shade(colour, 0.93)); laces(4, WHITE, 0.047, 0.0125); }
  if (shoes === 'brogue') { band(0.44, trim); s.add(piece(l, wing, end, 0.02, P - 0.02, 0.0016, 9, 34), trim); dots((r) => wing(r) + 0.005, 0.5, P - 0.5, 20, shade(trim, 0.3)); for (let i = 0; i < 15; i++) for (const r of [0.36, P - 0.36]) dots(flat(-0.066 + i * 0.0105), r, r, 0, shade(trim, 0.3)); for (const [dx, dr] of [[0, 0], [0.007, 0], [-0.007, 0], [0.0035, 0.16], [0.0035, -0.16]]) dots(flat(0.145 + dx), P / 2 + dr, P / 2 + dr, 0, shade(trim, 0.3)); s.add(piece(l, flat(-1), flat(-0.058), 0.4, P - 0.4, 0.0016, 5, 16), trim); stay(shade(colour, 0.85)); laces(5, CREAM, 0.045, 0.0125); }
  if (shoes === 'saddle') { s.add(piece(l, (r) => 0.012 - 0.012 * Math.abs(Math.cos(r)), (r) => 0.066 + 0.024 * Math.sin(r) ** 2, 0.03, P / 2 - 0.22, 0.0016, 8, 12), trim); s.add(piece(l, (r) => 0.012 - 0.012 * Math.abs(Math.cos(r)), (r) => 0.066 + 0.024 * Math.sin(r) ** 2, P / 2 + 0.22, P - 0.03, 0.0016, 8, 12), trim); s.add(piece(l, flat(-1), flat(-0.058), 0.03, P - 0.03, 0.0013, 5, 20), trim); laces(4, WHITE, 0.047); }
  if (shoes === 'wingtip') { s.add(piece(l, wing, end, 0.02, P - 0.02, 0.0015, 9, 34), trim); dots((r) => wing(r) + 0.005, 0.22, P - 0.22, 26, shade(trim, 0.35)); for (const [dx, dr] of [[0, 0], [0.007, 0], [-0.007, 0], [0.0035, 0.16], [0.0035, -0.16], [-0.0035, 0.16], [-0.0035, -0.16]]) dots(flat(0.143 + dx), P / 2 + dr, P / 2 + dr, 0, shade(trim, 0.35)); s.add(piece(l, flat(-1), (r) => -0.052 - 0.012 * Math.sin(r), 0.03, P - 0.03, 0.0015, 5, 20), trim); dots((r) => -0.056 - 0.012 * Math.sin(r), 0.2, 1.0, 7, shade(trim, 0.35)); dots((r) => -0.056 - 0.012 * Math.sin(r), P - 1.0, P - 0.2, 7, shade(trim, 0.35)); stay(trim); laces(4, shade(trim, 0.6), 0.047); }
  if (shoes === 'kiltie') { // a fringed flap over the laces with a round badge, above a dark wingtip that runs right round
    band(0.46, trim); s.add(piece(l, wing, end, 0.02, P - 0.02, 0.0016, 9, 34), trim); dots((r) => wing(r) + 0.005, 0.5, P - 0.5, 20, shade(trim, 0.3)); for (let i = 0; i < 15; i++) for (const r of [0.38, P - 0.38]) dots(flat(-0.066 + i * 0.0105), r, r, 0, shade(trim, 0.3));
    const flap = shade(colour, 1.04); s.add(piece(l, flat(0.036), flat(0.093), P / 2 - 0.6, P / 2 + 0.6, 0.0042, 9, 14), flap); for (let i = 0; i < 11; i++) { const r = P / 2 + (i - 5) * 0.109; s.add(piece(l, flat(0.09), (q) => 0.114 - Math.abs(i - 5) * 0.0011 - Math.abs(q - r) * 0.06, r - 0.046, r + 0.046, 0.004, 3, 2), i % 2 ? shade(flap, 0.88) : flap); }
    const at = 0.068, y = l.top(at) + 0.0052, tilt = Math.atan2(l.top(at + 0.01) - l.top(at - 0.01), 0.02); s.add(new THREE.CylinderGeometry(0.0125, 0.0125, 0.0016, 24), shade(trim, 0.45), [at, y, 0], [0, 0, tilt]); s.add(new THREE.TorusGeometry(0.0066, 0.0012, 5, 16, 4.6).rotateX(P / 2), CREAM, [at + 0.0004, y + 0.0011, 0], [0, 0, tilt]); s.add(piece(l, flat(-1), flat(-0.06), 0.4, P - 0.4, 0.0013, 5, 16), shade(CREAM, 0.72));
  }
  if (shoes === 'tour') { // smooth moulded leather, a quarter piped in shine, and a bright tab at the heel
    both((_, k) => { s.add(piece(l, (r) => -0.016 + 0.05 * Math.abs(Math.cos(r)), (r) => 0.03 + 0.05 * Math.abs(Math.cos(r)), P / 2 - k * (P / 2 - 0.05), P / 2 - k * 0.6, 0.0012, 6, 10), shade(colour, 0.86)); s.add(piece(l, (r) => 0.029 + 0.05 * Math.abs(Math.cos(r)), (r) => 0.0315 + 0.05 * Math.abs(Math.cos(r)), P / 2 - k * (P / 2 - 0.05), P / 2 - k * 0.6, 0.002, 1, 10), STEEL); }); dash(trim);
    s.add(piece(l, flat(-1), flat(-0.0755), 0.9, P - 0.9, 0.003, 4, 10), trim); s.add(piece(l, (r) => 0.142 - 0.03 * Math.abs(Math.cos(r)), end, 0.02, P - 0.02, 0.0009, 7, 22), shade(colour, 0.93)); stay(shade(colour, 0.9)); laces(4, shade(colour, 0.7), 0.047); }
  if (shoes === 'runner') { // open mesh, darker toward the heel, with a bright collar
    s.add(piece(l, flat(-1), (r) => 0.012 + 0.034 * Math.abs(Math.cos(r)), 0.02, P - 0.02, 0.0007, 12, 28), shade(colour, 0.72)); dash(trim); both((_, k) => { s.add(piece(l, flat(0.052), flat(0.078), P / 2 - k * 0.82, P / 2 - k * 0.24, 0.0024, 5, 5), shade(colour, 1.04)); s.add(piece(l, flat(0.056), flat(0.074), P / 2 - k * 0.72, P / 2 - k * 0.67, 0.003, 4, 1), trim); }); for (let i = 0; i < 6; i++) s.add(piece(l, (r) => 0.104 + i * 0.011 - 0.03 * Math.abs(Math.cos(r)), (r) => 0.1055 + i * 0.011 - 0.03 * Math.abs(Math.cos(r)), 0.35, P - 0.35, 0.0006, 1, 18), shade(colour, 0.88));
    s.add(piece(l, flat(-1), flat(-0.069), 1.1, P - 1.1, 0.0022, 4, 8), trim); s.add(piece(l, flat(0.176), end, 0.2, P - 0.2, 0.0012, 3, 14), shade(trim, 0.85)); laces(4, WHITE, 0.047); }
  if (shoes === 'dial') { s.add(piece(l, (r) => 0.128 - 0.05 * Math.abs(Math.cos(r)), end, 0.02, P - 0.02, 0.0014, 8, 24), trim); both((_, k) => s.add(piece(l, (r) => -0.03 + 0.03 * Math.sin(r), (r) => 0.03 + 0.045 * Math.sin(r), P / 2 - k * (P / 2 - 0.1), P / 2 - k * 0.5, 0.0014, 6, 10), shade(colour, 0.8)));
    for (let i = 0; i < 3; i++) for (const k of [-1, 1]) s.add(piece(l, (r) => 0.06 + i * 0.014 + k * (r - P / 2) * 0.012, (r) => 0.0615 + i * 0.014 + k * (r - P / 2) * 0.012, P / 2 - 0.55, P / 2 + 0.55, 0.0024, 1, 8), STEEL); // thin wire instead of laces
    const y = l.top(0.052); s.add(new THREE.CylinderGeometry(0.0095, 0.0105, 0.0055, 20), RUBBER, [0.052, y + 0.0032, 0], [0, 0, -0.55]); s.add(new THREE.CylinderGeometry(0.0062, 0.0062, 0.0062, 16), trim, [0.0525, y + 0.0036, 0], [0, 0, -0.55]); }
  if (shoes === 'court') { s.add(piece(l, (r) => 0.135 - 0.02 * Math.abs(Math.cos(r)), end, 0.02, P - 0.02, 0.0013, 7, 22), shade(colour, 0.93)); s.add(piece(l, flat(-1), flat(-0.06), 0.75, P - 0.75, 0.0016, 5, 12), trim); both((_, k) => s.add(piece(l, (r) => 0.0 + 0.03 * Math.sin(r), (r) => 0.013 + 0.03 * Math.sin(r), P / 2 - k * (P / 2 - 0.12), P / 2 - k * 0.66, 0.0013, 3, 8), trim)); stay(shade(colour, 0.93)); dots(flat(0.052), P / 2 - 0.42, P / 2 + 0.42, 1, shade(colour, 0.4), 0.002); dots(flat(0.068), P / 2 - 0.42, P / 2 + 0.42, 1, shade(colour, 0.4), 0.002); dots(flat(0.084), P / 2 - 0.42, P / 2 + 0.42, 1, shade(colour, 0.4), 0.002); laces(4, WHITE, 0.047); }
  if (shoes === 'loafer') { // a sewn apron over the toe and a strap across the instep
    const apron = (r: number) => 0.151 - 0.062 * ((r - P / 2) / 0.78) ** 2; s.add(piece(l, flat(0.045), apron, P / 2 - 0.78, P / 2 + 0.78, 0.0009, 9, 20), shade(colour, 1.12)); s.add(piece(l, (r) => apron(r) - 0.001, (r) => apron(r) + 0.0022, P / 2 - 0.78, P / 2 + 0.78, 0.0018, 1, 24), shade(colour, 0.62));
    s.add(piece(l, (r) => 0.054 - 0.01 * Math.abs(Math.cos(r)), (r) => 0.072 - 0.006 * Math.abs(Math.cos(r)), 0.12, P - 0.12, 0.0024, 3, 24), trim); s.add(piece(l, flat(0.0605), flat(0.0655), P / 2 - 0.3, P / 2 + 0.3, 0.003, 1, 8), shade(trim, 0.35)); s.add(piece(l, flat(-1), flat(-0.064), 0.4, P - 0.4, 0.0012, 5, 12), trim);
  }
  return her ? s.stretch(0.93, 1, 1) : s; // a smaller foot
}
