/** The bodies of the animals: each one skin drawn along a curved line from tail to nose, so that a neck grows out of a chest and no part ends in a lump. Nose to +X, up is +Y. */
import * as THREE from 'three';
import { Sculpt, type RGB } from '../body';

type Coat = RGB | ((x: number, y: number, z: number) => RGB);
/** A place on the line: x, y, half its height across the line, half its width. */
export type Rib = [number, number, number, number];
export const ball = (r: number, n = 12) => new THREE.SphereGeometry(r, n, Math.round(n * 0.7));

/** Skin over a row of ribs, eased between them and closed by a dome at each end. */
export function skin(ribs: Rib[], sides = 14, steps = 4): THREE.BufferGeometry {
  const at = (i: number, k: number) => ribs[Math.min(ribs.length - 1, Math.max(0, i))][k], line: Rib[] = [];
  for (let i = 0; i < ribs.length - 1; i++) for (let j = 0; j < steps; j++) { const t = j / steps; line.push([0, 1, 2, 3].map((k) => { const a = at(i - 1, k), b = at(i, k), c = at(i + 1, k), d = at(i + 2, k), v = 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); return k > 1 ? Math.max(0.0008, v) : v; }) as Rib); } line.push(ribs[ribs.length - 1]);
  const dir = (i: number): [number, number] => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  const all: { r: Rib; d: [number, number] }[] = line.map((r, i) => ({ r, d: dir(i) })), dome = (i: number, k: number) => { const { r, d } = all[i], R = Math.min(r[2], r[3]) * 0.8; return [0.38, 0.7, 0.92, 1].map((q) => { const w = q === 1 ? 0.02 : Math.sqrt(1 - q * q); return { r: [r[0] + d[0] * k * q * R, r[1] + d[1] * k * q * R, r[2] * w, r[3] * w] as Rib, d }; }); };
  const rows = [...dome(0, -1).reverse(), ...all, ...dome(all.length - 1, 1)], pos: number[] = [], idx: number[] = [];
  for (const { r, d } of rows) for (let j = 0; j < sides; j++) { const a = (j / sides) * Math.PI * 2, u = Math.cos(a) * r[2]; pos.push(r[0] - d[1] * u, r[1] + d[0] * u, Math.sin(a) * r[3]); }
  for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < sides; j++) { const k = (j + 1) % sides, a = i * sides + j, b = i * sides + k, c = a + sides, e = b + sides; idx.push(a, b, c, b, e, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** A straight limb between two places. */
export const stick = (a: [number, number, number], b: [number, number, number], r0: number, r1: number, n = 6) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), l = A.distanceTo(B); return new THREE.CylinderGeometry(r1, r0, l, n).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize())).translate(...a); };

/** Feathers lying flat side by side, `n` of them, from a root on +X out to rounded ends: a tail. Each lies a hair above the last. */
export function fan(s: Sculpt, n: number, len: number, wide: number, spread: number, c: Coat, at: [number, number, number], tilt: number): void {
  for (let k = 0; k < n; k++) { const q = n > 1 ? (k / (n - 1)) * 2 - 1 : 0, w = wide / 2, o = new THREE.Shape(); o.moveTo(0, -w * 0.55); o.lineTo(-len * 0.8, -w); o.quadraticCurveTo(-len * 1.06, 0, -len * 0.8, w); o.lineTo(0, w * 0.55); s.add(new THREE.ShapeGeometry(o, 3).rotateX(Math.PI / 2).rotateY(q * spread).translate(0, -Math.abs(q) * 0.006 * (len / 0.3), 0).rotateZ(tilt), c, [at[0], at[1] + (k % 2) * 0.0012, at[2] + q * wide * n * 0.16]); }
}
/** Three toes forward and one back, flat on the ground. */
export function foot(s: Sculpt, c: RGB, x: number, y: number, z: number, l: number, r: number): void { for (const [a, k] of [[-0.45, 1], [0, 1.12], [0.45, 1], [Math.PI, 0.6]]) s.add(stick([x, y + r, z], [x + Math.cos(a) * l * k, y + r * 0.6, z + Math.sin(a) * l * k], r, r * 0.45, 5), c); }

/** One half of a wing, reaching out along +Z from a hinge at the origin: a row of short feathers over a row of long ones. With `finger` the long ones spread at the tip, as on birds that soar. */
export function wing(len: number, root: number, tip: number, c: RGB, edge: RGB | null, finger: number): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], e = edge ?? c, tri = (a: number[], b: number[], d: number[], ka: RGB, kb: RGB, kd: RGB) => { pos.push(...a, ...b, ...d); col.push(...ka, ...kb, ...kd); };
  const wide = (u: number) => root + (tip - root) * u, front = (u: number) => wide(u) * 0.26 + Math.sin(u * Math.PI) * root * 0.04, n = finger ? 7 : 6;
  // The arm and the short feathers along it.
  for (let i = 0; i < n; i++) { const u = i / n, v = (i + 1) / n, w = (k: number): number[] => [front(k), 0.0, k * len], h = (k: number): number[] => [front(k) * 0.45, root * 0.05 * (1 - k * 0.6), k * len], b = (k: number): number[] => [-wide(k) * 0.36, 0.0012, k * len]; tri(w(u), w(v), h(u), c, c, c); tri(h(u), w(v), h(v), c, c, c); tri(h(u), h(v), b(u), c, c, c); tri(b(u), h(v), b(v), c, c, c); }
  // The long feathers, each a blade with a rounded end, leaning further out toward the tip.
  const m = finger ? 7 : 6; for (let i = 0; i < m; i++) { const u = (i + 0.5) / m, w = wide(u), half = (len / m) * (finger && u > 0.45 ? 0.66 - u * 0.1 : 0.64), lean = finger ? 0.08 + u * u * 0.62 : 0.06 + u * u * (tip < root * 0.6 ? 0.85 : 0.18), l = w * (finger && u > 0.45 ? 0.86 + finger * 0.5 : 0.78), sx = -Math.cos(lean), sz = Math.sin(lean), y = -0.0006 * (1 + i), at = (f: number, k: number): number[] => [-w * 0.1 + sx * l * f - sz * k * half, y, Math.min(u * len + sz * l * f - sx * k * half, len + l)]; const A = at(0, -1), B = at(0, 1), C = at(0.8, 1), D = at(0.8, -1), T = at(1, 0.15); tri(A, B, C, c, c, e); tri(A, C, D, c, e, e); tri(D, C, T, e, e, e); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}

const mix = (a: RGB, b: RGB, k: number): RGB => { const t = Math.min(1, Math.max(0, k)); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
const BLACK: RGB = [0.014, 0.014, 0.016];

export interface Hoofed { group: THREE.Group; neck: THREE.Group; tail: THREE.Group; legs: THREE.Object3D[] }
/** A deer in its parts, so that it can walk, graze and lift its tail. The neck turns about the shoulders, inside the chest. */
export function deer(m: THREE.Material, k: { coat: RGB; pale: RGB; white: RGB; horn: RGB; tail: RGB; buck: boolean }): Hoofed {
  const group = new THREE.Group(), mesh = (s: Sculpt) => { const o = new THREE.Mesh(s.geometry(), m); o.castShadow = true; return o; }, dark = mix(k.coat, BLACK, 0.45);
  const body = new Sculpt().add(skin([[-0.6, 0.83, 0.06, 0.055], [-0.52, 0.825, 0.13, 0.115], [-0.36, 0.81, 0.172, 0.148], [-0.12, 0.785, 0.168, 0.15], [0.12, 0.785, 0.182, 0.152], [0.3, 0.82, 0.182, 0.138], [0.41, 0.845, 0.142, 0.112], [0.45, 0.862, 0.102, 0.084]], 18, 5), (x, y, z) => mix(k.coat, k.white, (0.70 - y - Math.max(0, x - 0.2) * 0.5) * 16 - Math.abs(z) * 3)); group.add(mesh(body));
  // Neck and head, about the shoulder at 0.44, 0.93.
  const n = new Sculpt().add(skin([[-0.03, -0.075, 0.112, 0.092], [0.03, 0.05, 0.104, 0.082], [0.095, 0.17, 0.083, 0.064], [0.14, 0.29, 0.066, 0.053], [0.165, 0.38, 0.058, 0.05], [0.175, 0.43, 0.04, 0.036]], 14, 4), (x, y, z) => mix(k.coat, k.white, Math.min((y - 0.24) * 12, (x - 0.13 - y * 0.12) * 40, (0.044 - Math.abs(z)) * 60)));
  n.add(skin([[0.125, 0.425, 0.045, 0.045], [0.17, 0.445, 0.066, 0.06], [0.225, 0.437, 0.066, 0.06], [0.285, 0.408, 0.051, 0.043], [0.345, 0.375, 0.039, 0.034], [0.395, 0.348, 0.034, 0.033], [0.418, 0.335, 0.026, 0.028]], 14, 4), (x, y, z) => { const under = y < 0.362 + (0.3 - x) * 0.45; return under ? k.white : x > 0.365 && y > 0.345 ? dark : Math.abs(z) > 0.03 && x > 0.34 ? mix(k.coat, k.pale, 0.7) : k.coat; }).add(ball(0.021), BLACK, [0.427, 0.343, 0], [0, 0, -0.45], [0.62, 0.75, 1.15]);
  for (const z of [1, -1]) {
    // An ear is a leaf, folded along its middle, pale inside.
    const ear = (r: number, c: RGB, out: number) => n.add(ball(r, 14), c, [0.118 + out, 0.512, z * 0.094], [z * 0.95, 0, 0.28], [0.3, 1.9, 0.82]); ear(0.047, k.coat, 0); ear(0.039, k.white, 0.0065); n.add(ball(0.02), k.coat, [0.135, 0.472, z * 0.052]);
    n.add(ball(0.0145), BLACK, [0.232, 0.455, z * 0.0535], [0, 0, -0.4], [1.2, 0.95, 0.55]).add(ball(0.02), mix(k.coat, k.pale, 0.55), [0.23, 0.4555, z * 0.0505], [0, 0, -0.4], [1.35, 1.05, 0.45]).add(ball(0.0055), BLACK, [0.435, 0.348, z * 0.014]);
    if (k.buck) { const P: [number, number, number][] = [[0.155, 0.485, z * 0.035], [0.11, 0.58, z * 0.105], [0.13, 0.68, z * 0.18], [0.225, 0.745, z * 0.215], [0.335, 0.765, z * 0.175]], c = new THREE.CatmullRomCurve3(P.map((q) => new THREE.Vector3(...q))), g = new THREE.TubeGeometry(c, 18, 0.0135, 7), a = g.attributes.position, mid = new THREE.Vector3(); for (let i = 0; i <= 18; i++) { c.getPointAt(i / 18, mid); for (let j = 0; j <= 7; j++) { const q = i * 8 + j, t = 1.25 - (i / 18) * 0.95; a.setXYZ(q, mid.x + (a.getX(q) - mid.x) * t, mid.y + (a.getY(q) - mid.y) * t, mid.z + (a.getZ(q) - mid.z) * t); } } g.computeVertexNormals(); n.add(g, k.horn); for (const [i, h] of [[1, 0.075], [2, 0.14], [3, 0.12]] as const) n.add(stick(P[i], [P[i][0] + 0.03, P[i][1] + h, P[i][2] - z * 0.012], 0.0115, 0.003), k.horn); }
  }
  const neck = new THREE.Group(); const nm = mesh(n); nm.geometry.translate(0.03, 0.075, 0); neck.add(nm); neck.position.set(0.41, 0.855, 0); group.add(neck);
  const tail = new THREE.Group(); tail.add(mesh(new Sculpt().add(skin([[0.03, 0.01, 0.026, 0.032], [-0.03, -0.03, 0.03, 0.042], [-0.055, -0.12, 0.026, 0.05], [-0.06, -0.21, 0.014, 0.026]], 10, 3), (x, y) => (x > -0.05 - (y + 0.1) * 0.05 && y < -0.02 ? k.white : k.tail)))); tail.position.set(-0.585, 0.88, 0); group.add(tail);
  const legs = [[0.33, 1], [0.33, -1], [-0.41, 1], [-0.41, -1]].map(([x, z]) => {
    const g = new Sculpt(); g.add(x < 0 ? skin([[0.02, 0.08, 0.105, 0.05], [0.0, -0.08, 0.092, 0.05], [-0.012, -0.2, 0.052, 0.036], [-0.058, -0.32, 0.03, 0.025], [-0.062, -0.38, 0.026, 0.023], [-0.03, -0.52, 0.018, 0.017], [-0.004, -0.65, 0.017, 0.017], [0.004, -0.7, 0.022, 0.02]] as Rib[], 9, 3) : skin([[0.0, 0.07, 0.07, 0.046], [0.004, -0.1, 0.055, 0.038], [0.004, -0.28, 0.031, 0.026], [0.006, -0.36, 0.027, 0.025], [0, -0.5, 0.018, 0.017], [0, -0.65, 0.017, 0.017], [0.004, -0.7, 0.022, 0.02]] as Rib[], 9, 3), k.coat);
    for (const t of [1, -1]) g.add(skin([[0.0, -0.695, 0.02, 0.011], [0.016, -0.735, 0.022, 0.012], [0.022, -0.752, 0.02, 0.011]], 7, 2), BLACK, [0, 0, t * 0.011]); const o = mesh(g); o.position.set(x, 0.758, z * 0.078); group.add(o); return o;
  });
  return { group, neck, tail, legs };
}

/** A wild turkey in its parts: the body about its middle, the neck about its foot at 0.225, 0.075 from there, and a leg from its hip down 0.27. */
export function turkey(coat: Coat, bar: Coat, k: { dark: RGB; tip: RGB; skin: RGB; blue: RGB; tom: boolean }): { body: THREE.BufferGeometry; neck: THREE.BufferGeometry; leg: THREE.BufferGeometry } {
  const b = new Sculpt().add(skin([[-0.29, -0.02, 0.045, 0.07], [-0.2, 0.0, 0.105, 0.115], [-0.05, 0.005, 0.152, 0.145], [0.08, 0.01, 0.15, 0.138], [0.17, 0.045, 0.108, 0.1], [0.225, 0.105, 0.066, 0.06], [0.245, 0.15, 0.045, 0.043]], 18, 4), coat); fan(b, 11, 0.32, 0.052, 0.28, (x) => (x < -0.29 ? k.tip : x < -0.262 ? BLACK : Math.sin(x * 130) > 0.3 ? k.tip.map((v) => v * 0.45) as RGB : k.dark), [-0.24, 0.005, 0], 0.16);
  for (const z of [1, -1]) b.add(ball(0.12, 18), bar, [-0.075, 0.0, z * 0.108], [z * 0.1, z * 0.08, 0.1], [1.75, 0.76, 0.34]).add(ball(0.07), k.dark, [0.0, -0.085, z * 0.065], [0, 0, 0.1], [1, 1.1, 0.75]); if (k.tom) b.add(stick([0.215, 0.0, 0], [0.262, -0.15, 0], 0.012, 0.005), BLACK);
  const n = new Sculpt().add(skin([[-0.02, -0.01, 0.06, 0.056], [0.012, 0.06, 0.044, 0.041], [0.034, 0.13, 0.027, 0.025], [0.045, 0.19, 0.0195, 0.0185], [0.055, 0.225, 0.02, 0.019], [0.066, 0.243, 0.016, 0.016]], 12, 4), (_x, y) => (y > 0.1 ? k.skin : k.dark)).add(skin([[0.03, 0.238, 0.012, 0.012], [0.05, 0.242, 0.026, 0.023], [0.075, 0.243, 0.027, 0.0235], [0.1, 0.236, 0.018, 0.016], [0.112, 0.232, 0.013, 0.012]], 12, 4), k.blue).add(skin([[0.106, 0.234, 0.0095, 0.009], [0.128, 0.229, 0.007, 0.0065], [0.143, 0.22, 0.003, 0.003]], 8, 3), [0.55, 0.45, 0.32]).add(ball(0.012), k.skin, [0.074, 0.196, 0], [0, 0, 0.15], [0.65, 2.1, 0.55]);
  for (const z of [1, -1]) n.add(ball(0.0052), BLACK, [0.08, 0.249, z * 0.0212]); if (k.tom) n.add(skin([[0.112, 0.245, 0.0055, 0.0055], [0.121, 0.232, 0.006, 0.006], [0.12, 0.205, 0.0045, 0.0045]], 7, 3), k.skin);
  const h: RGB = [0.42, 0.22, 0.17], l = new Sculpt().add(skin([[-0.005, 0.03, 0.06, 0.042], [-0.004, -0.04, 0.045, 0.032], [0, -0.085, 0.017, 0.015], [0.004, -0.16, 0.0105, 0.0105], [0.01, -0.262, 0.0105, 0.0105]], 9, 3), (_x, y) => (y > -0.082 ? k.dark : h)); foot(l, h, 0.012, -0.272, 0, 0.068, 0.0085); return { body: b.geometry(), neck: n.geometry(), leg: l.geometry() };
}

/** A tall wader at the size of a white egret, standing 0.5 below its middle; `heron` gives it a dark crest and shoulder. The neck is an S about its foot at 0.14, 0.02. */
export function wader(k: { coat: RGB; neck: RGB; head: RGB; bill: RGB; leg: RGB; dark: RGB | null }): { body: THREE.BufferGeometry; folded: THREE.BufferGeometry; legs: THREE.BufferGeometry; neck: THREE.BufferGeometry } {
  const body = new Sculpt().add(skin([[-0.27, -0.03, 0.014, 0.03], [-0.2, -0.012, 0.045, 0.05], [-0.06, 0.004, 0.09, 0.08], [0.05, 0.012, 0.082, 0.07], [0.115, 0.035, 0.056, 0.05], [0.15, 0.07, 0.036, 0.034]], 16, 4), k.coat); fan(body, 5, 0.15, 0.036, 0.2, k.dark ? k.coat.map((v) => v * 0.8) as RGB : k.coat, [-0.22, -0.02, 0], 0.1);
  const folded = new Sculpt(); for (const z of [1, -1]) { folded.add(skin([[0.09, 0.04, 0.03, 0.012], [0.0, 0.045, 0.064, 0.024], [-0.13, 0.016, 0.052, 0.022], [-0.25, -0.022, 0.024, 0.012], [-0.32, -0.044, 0.008, 0.005]], 10, 4), (x) => (k.dark && x < -0.2 ? k.dark : k.coat), [0, 0, z * 0.066], [z * 0.14, z * -0.1, 0]); if (k.dark) folded.add(ball(0.026), k.dark, [0.09, 0.02, z * 0.05], [0, 0, 0.3], [1.25, 0.9, 0.5]); }
  const legs = new Sculpt(); for (const z of [1, -1]) { legs.add(skin([[0.0, -0.04, 0.02, 0.018], [-0.006, -0.12, 0.011, 0.011], [-0.02, -0.255, 0.0082, 0.0082], [-0.022, -0.28, 0.0105, 0.0105], [-0.016, -0.31, 0.0075, 0.0075], [0.016, -0.49, 0.0075, 0.0075]], 7, 3), (_x, y) => (y > -0.09 ? k.coat : k.leg), [0, 0, z * 0.032]); foot(legs, k.leg, 0.018, -0.5, z * 0.032, 0.075, 0.005); }
  const neck = new Sculpt().add(skin([[-0.03, 0.02, 0.045, 0.042], [0.02, 0.055, 0.036, 0.033], [0.062, 0.115, 0.026, 0.0235], [0.066, 0.185, 0.0205, 0.019], [0.045, 0.26, 0.018, 0.017], [0.045, 0.335, 0.0175, 0.0165], [0.075, 0.4, 0.0185, 0.0175], [0.115, 0.436, 0.02, 0.019]], 12, 4), k.neck).add(skin([[0.095, 0.428, 0.018, 0.017], [0.13, 0.443, 0.0285, 0.0245], [0.165, 0.446, 0.027, 0.0235], [0.197, 0.44, 0.016, 0.015]], 12, 4), k.head).add(skin([[0.185, 0.441, 0.0135, 0.0115], [0.26, 0.429, 0.0085, 0.0072], [0.345, 0.413, 0.0022, 0.002]], 8, 3), k.bill);
  for (const z of [1, -1]) { neck.add(ball(0.0062), BLACK, [0.169, 0.453, z * 0.0218]); if (k.dark) neck.add(skin([[0.178, 0.46, 0.006, 0.005], [0.14, 0.469, 0.0085, 0.006], [0.09, 0.456, 0.007, 0.005], [0.01, 0.425, 0.0025, 0.002]], 7, 3), k.dark, [0, 0, z * 0.0125]); }
  return { body: body.geometry(), folded: folded.geometry(), legs: legs.geometry(), neck: neck.geometry() };
}

/** A brown pelican on the wing: the head drawn back between the shoulders and the long bill with its pouch lying on the neck. */
export function pelican(coat: RGB, straw: RGB): THREE.BufferGeometry {
  const s = new Sculpt().add(skin([[-0.4, 0.0, 0.03, 0.06], [-0.26, 0.0, 0.088, 0.1], [-0.04, 0.0, 0.14, 0.14], [0.16, 0.0, 0.118, 0.115], [0.28, 0.02, 0.078, 0.072], [0.345, 0.062, 0.05, 0.047], [0.352, 0.115, 0.041, 0.038], [0.34, 0.155, 0.041, 0.037]], 16, 4), (x, y) => (x > 0.27 && y > 0.07 ? straw : coat)).add(skin([[0.3, 0.165, 0.022, 0.02], [0.335, 0.176, 0.045, 0.04], [0.38, 0.172, 0.045, 0.039], [0.425, 0.155, 0.028, 0.026]], 14, 4), straw);
  s.add(skin([[0.405, 0.163, 0.02, 0.022], [0.54, 0.125, 0.012, 0.021], [0.7, 0.08, 0.008, 0.018], [0.8, 0.049, 0.007, 0.009], [0.815, 0.036, 0.005, 0.006]], 10, 4), [0.50, 0.42, 0.30]).add(skin([[0.4, 0.138, 0.03, 0.022], [0.5, 0.104, 0.036, 0.021], [0.63, 0.078, 0.022, 0.016], [0.76, 0.052, 0.006, 0.008]], 10, 4), [0.17, 0.115, 0.08]); fan(s, 7, 0.17, 0.045, 0.26, coat.map((v) => v * 0.7) as RGB, [-0.35, 0.0, 0], 0.05);
  for (const z of [1, -1]) s.add(ball(0.0075), BLACK, [0.39, 0.186, z * 0.0355]).add(skin([[-0.2, -0.085, 0.016, 0.014], [-0.34, -0.06, 0.012, 0.012], [-0.42, -0.045, 0.006, 0.026]], 8, 3), [0.03, 0.03, 0.032], [0, 0, z * 0.045]); return s.geometry();
}
