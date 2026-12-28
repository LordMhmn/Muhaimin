/** Headcovers, from a plain knitted sock to a tiger. Each is one soft shape in vertex colours: standing on its sock, looking toward +Z, the middle of the head at the origin. */
import * as THREE from 'three';
import { Sculpt, rgb, shade, type RGB } from './body';

const mixRgb = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const ball = (r: number, w = 30, h = 22) => new THREE.SphereGeometry(r, w, h), WHITE: RGB = [0.82, 0.8, 0.74], BLACK: RGB = [0.016, 0.016, 0.018], EYE: RGB = [0.01, 0.01, 0.012];
/** From here down a cover is all sock. */ const NECK = -0.05;
/** Radius at each height: a sock that widens into a head. */
const tube = (rows: [y: number, r: number][], n = 34, m = 30) => new THREE.LatheGeometry(new THREE.SplineCurve(rows.map(([y, r]) => new THREE.Vector2(r, y))).getPoints(m), n);
/** 0 to 1 over the width of about one facet, so that what is dyed in has a clean edge. */
const edge = (d: number, w: number) => { const k = Math.min(1, Math.max(0, 0.5 + d / w)); return k * k * (3 - 2 * k); };
/** The sock round the shaft, ribbed, with two bands. */
function sock(s: Sculpt, colour: RGB, band: RGB, down: number, wide = 0.026): void {
  s.add(tube([[-down, wide * 0.9], [-down + 0.012, wide], [NECK - 0.06, wide], [NECK - 0.03, wide * 1.02], [NECK + 0.012, wide * 1.22]], 34, 64), (x, y, z) => { const k = NECK - y, rib = 0.88 + 0.12 * Math.cos(Math.atan2(z, x) * 16); return shade((k > 0.02 && k < 0.032) || (k > 0.044 && k < 0.056) ? band : colour, rib); });
}
/** Two eyes with a glint, at the same height either side. */
function eyes(s: Sculpt, x: number, y: number, z: number, r = 0.0062, iris: RGB | null = null): void {
  for (const k of [-1, 1]) { if (iris) s.add(ball(r * 1.55, 14, 10), iris, [k * x, y, z - r * 0.75]); s.add(ball(r, 12, 9), EYE, [k * x, y, z]).add(ball(r * 0.32, 8, 6), WHITE, [k * x + r * 0.35, y + r * 0.45, z + r * 0.82]); }
}
const ears = (s: Sculpt, x: number, y: number, z: number, r: number, out: RGB, inside: RGB, flat = 0.5) => { for (const k of [-1, 1]) s.add(ball(r, 18, 14), out, [k * x, y, z], [0, 0, -k * 0.35], [1, 1, flat]).add(ball(r * 0.62, 14, 10), inside, [k * x, y - r * 0.05, z + r * flat * 0.72], [0, 0, -k * 0.35], [1, 1, flat * 0.7]); };
const nose = (s: Sculpt, y: number, z: number, r: number, c: RGB = BLACK) => s.add(ball(r, 14, 10), c, [0, y, z], [0, 0, 0], [1.35, 0.85, 0.8]);
/** The line of a mouth: down from the nose and out to both sides. */
const mouth = (s: Sculpt, y: number, z: number, w: number, c: RGB = BLACK) => { for (const k of [-1, 1]) s.add(new THREE.TorusGeometry(w, 0.0011, 6, 14, Math.PI), c, [k * w, y, z], [Math.PI - 0.25, k * 0.35, 0]); };

const HEAD: Record<string, (s: Sculpt, sock: RGB) => void> = {
  tiger: (s) => {
    const fur: RGB = [0.72, 0.25, 0.028], cream: RGB = [0.8, 0.72, 0.56], stripe = (x: number, y: number, z: number): RGB => {
      const ax = Math.abs(x), side = edge(ax - 0.02, 0.006) * edge(0.047 - z, 0.006) * edge(Math.sin(y * 235 + ax * 60) - 0.42, 0.75), top = edge(y - 0.014, 0.006) * edge(0.02 - ax, 0.006) * edge(z + 0.02, 0.01) * edge(Math.cos(ax * 420) - 0.3, 0.9), back = edge(-0.01 - z, 0.01) * edge(Math.sin(y * 200) - 0.45, 0.75);
      return mixRgb(mixRgb(fur, cream, edge(-0.022 - y, 0.007) * edge(z, 0.012)), BLACK, Math.max(side, top, back));
    };
    s.add(ball(0.054, 96, 72), stripe, [0, 0, 0], [0, 0, 0], [1.06, 0.98, 1]); ears(s, 0.039, 0.047, -0.004, 0.0165, BLACK, cream);
    for (const k of [-1, 1]) s.add(ball(0.0175, 20, 16), cream, [k * 0.0125, -0.015, 0.047], [0, 0, 0], [1, 0.82, 0.95]).add(ball(0.0115, 16, 12), cream, [k * 0.021, 0.0155, 0.0435], [0, 0, k * 0.3], [1, 0.75, 0.55]);
    s.add(ball(0.012, 16, 12), cream, [0, -0.03, 0.044]); nose(s, -0.006, 0.062, 0.0062, [0.42, 0.1, 0.09]); eyes(s, 0.0205, 0.0115, 0.0505, 0.0055, [0.75, 0.55, 0.08]);
  },
  lion: (s) => {
    const fur: RGB = [0.62, 0.34, 0.09], mane: RGB = [0.2, 0.065, 0.02], cream: RGB = [0.78, 0.6, 0.36]; s.add(ball(0.046, 36, 28), fur, [0, 0, 0.012]);
    for (const [r, n, z, size] of [[0.052, 13, -0.002, 0.021], [0.042, 11, -0.026, 0.024]] as const) for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + z * 9; s.add(ball(size, 14, 11), shade(mane, 0.85 + (i % 3) * 0.2), [Math.sin(a) * r, Math.cos(a) * r + 0.002, z], [0, 0, -a], [0.72, 1.12, 0.8]); }
    s.add(ball(0.045, 22, 16), mane, [0, 0, -0.022]); ears(s, 0.034, 0.039, 0.016, 0.0125, fur, cream);
    for (const k of [-1, 1]) s.add(ball(0.016, 20, 16), cream, [k * 0.011, -0.013, 0.0535], [0, 0, 0], [1, 0.85, 0.9]); s.add(ball(0.0125, 16, 12), cream, [0, -0.028, 0.049]); s.add(ball(0.0125, 18, 14), fur, [0, 0.006, 0.054], [0.35, 0, 0], [0.85, 1.35, 0.7]); nose(s, -0.004, 0.0675, 0.0064, [0.11, 0.045, 0.035]); eyes(s, 0.018, 0.0125, 0.0535, 0.0052, [0.7, 0.42, 0.06]);
  },
  gorilla: (s) => {
    const fur: RGB = [0.028, 0.029, 0.034], skin: RGB = [0.105, 0.1, 0.102]; s.add(ball(0.052, 36, 28), fur, [0, 0.002, -0.004], [0, 0, 0], [1, 1.02, 1]).add(ball(0.03, 26, 20), fur, [0, 0.04, -0.012], [0, 0, 0], [0.95, 0.9, 1.1]);
    s.add(ball(0.036, 28, 22), skin, [0, 0.004, 0.022], [0, 0, 0], [1, 0.95, 0.85]).add(ball(0.029, 28, 22), skin, [0, -0.021, 0.036], [0, 0, 0], [1.12, 0.78, 0.9]).add(new THREE.CapsuleGeometry(0.0075, 0.036, 6, 14), fur, [0, 0.0215, 0.0445], [0, 0, Math.PI / 2], [1, 1, 0.9]);
    for (const k of [-1, 1]) s.add(ball(0.0036, 10, 8), BLACK, [k * 0.0065, -0.0065, 0.0605]).add(ball(0.0135, 16, 12), skin, [k * 0.051, 0.004, 0], [0, 0, 0], [0.45, 1, 0.8]); s.add(ball(0.0105, 16, 12), skin, [0, -0.004, 0.0535], [0, 0, 0], [1.25, 0.72, 0.7]); eyes(s, 0.0155, 0.0105, 0.0515, 0.0048, [0.32, 0.13, 0.03]); mouth(s, -0.027, 0.0605, 0.009);
  },
  panda: (s) => {
    s.add(ball(0.054, 36, 28), WHITE, [0, 0, 0], [0, 0, 0], [1.08, 0.96, 0.98]); ears(s, 0.041, 0.044, -0.004, 0.0185, BLACK, shade(BLACK, 1.6), 0.6);
    for (const k of [-1, 1]) s.add(ball(0.0145, 20, 16), BLACK, [k * 0.0215, 0.0065, 0.0435], [0, 0, k * 0.55], [0.85, 1.15, 0.5]); eyes(s, 0.0195, 0.0085, 0.0525, 0.0046, [0.3, 0.15, 0.06]);
    s.add(ball(0.0195, 24, 18), WHITE, [0, -0.0155, 0.043], [0, 0, 0], [1.15, 0.8, 0.8]); nose(s, -0.0075, 0.058, 0.0058); mouth(s, -0.0165, 0.0585, 0.0052);
  },
  shark: (s) => {
    const grey: RGB = [0.16, 0.235, 0.3], pale: RGB = [0.74, 0.77, 0.77], skin = (_x: number, y: number, z: number): RGB => (y < -0.012 + z * 0.12 ? pale : grey), red: RGB = [0.34, 0.025, 0.035];
    s.add(ball(0.05, 60, 44), skin, [0, 0, 0], [0, 0, 0], [0.98, 0.95, 1]).add(new THREE.SphereGeometry(0.036, 48, 34), (_x, y) => (y < -0.004 ? pale : grey), [0, 0.0085, 0.034], [-0.12, 0, 0], [0.98, 0.72, 1.18]);
    s.add(ball(0.0245, 28, 20), red, [0, -0.0155, 0.044], [0.25, 0, 0], [1.15, 0.52, 0.86]).add(ball(0.0265, 28, 20), pale, [0, -0.0335, 0.0285], [0.1, 0, 0], [1.1, 0.5, 1]);
    for (let i = -3; i <= 3; i++) { const a = i * 0.36; s.add(new THREE.ConeGeometry(0.0034, 0.0085, 5), [0.9, 0.9, 0.87], [Math.sin(a) * 0.0265, -0.0085 - Math.abs(i) * 0.0004, 0.041 + Math.cos(a) * 0.0235], [Math.PI, a, 0]); if (i % 3) s.add(new THREE.ConeGeometry(0.003, 0.007, 5), [0.9, 0.9, 0.87], [Math.sin(a) * 0.0255, -0.0225, 0.0365 + Math.cos(a) * 0.0215], [0, a, 0]); }
    const fin = new THREE.Shape(); fin.moveTo(-0.026, 0); fin.quadraticCurveTo(-0.012, 0.03, 0.022, 0.043); fin.quadraticCurveTo(0.011, 0.022, 0.018, 0); fin.closePath(); s.add(new THREE.ExtrudeGeometry(fin, { depth: 0.004, bevelEnabled: true, bevelSize: 0.0022, bevelThickness: 0.0022, bevelSegments: 3, curveSegments: 14 }), grey, [0.002, 0.041, -0.008], [0, Math.PI / 2, 0]); eyes(s, 0.0315, 0.0175, 0.0415, 0.0052);
  },
  frog: (s) => {
    const green: RGB = [0.14, 0.42, 0.075], belly: RGB = [0.6, 0.68, 0.32]; s.add(ball(0.053, 48, 36), (_x, y, z) => (y < -0.008 - z * 0.1 && z > 0.005 ? belly : green), [0, -0.004, 0], [0, 0, 0], [1.14, 0.8, 1.02]);
    for (const k of [-1, 1]) s.add(ball(0.0185, 24, 18), green, [k * 0.0285, 0.0345, 0.014]).add(ball(0.0138, 20, 16), WHITE, [k * 0.0295, 0.0365, 0.0205]).add(ball(0.0078, 16, 12), EYE, [k * 0.0305, 0.037, 0.0285], [0, 0, 0], [1.15, 0.85, 0.8]).add(ball(0.0021, 8, 6), WHITE, [k * 0.0325, 0.0405, 0.034]).add(ball(0.0017, 8, 6), BLACK, [k * 0.006, 0.0125, 0.051]);
    s.add(new THREE.TorusGeometry(0.0415, 0.0014, 6, 34, Math.PI * 0.8), shade(green, 0.35), [0, 0.004, 0.0115], [Math.PI / 2 + 0.2, 0, Math.PI * 0.1], [1.18, 1.03, 1]);
  },
  eagle: (s) => {
    const white: RGB = [0.82, 0.81, 0.77], brown: RGB = [0.085, 0.04, 0.02], beak: RGB = [0.78, 0.42, 0.03]; s.add(ball(0.049, 34, 26), white, [0, 0.004, -0.002], [0, 0, 0], [0.94, 1.02, 1.05]);
    for (let j = 0; j < 3; j++) for (let i = 0; i < 9; i++) { const a = ((i + (j % 2) / 2) / 9) * Math.PI * 2; s.add(ball(0.0145, 12, 9), j === 2 ? brown : white, [Math.sin(a) * (0.043 - j * 0.004), -0.018 - j * 0.0135, Math.cos(a) * (0.043 - j * 0.004) - 0.002], [0.3, a, 0], [0.85, 1.25, 0.5]); }
    s.add(ball(0.0165, 22, 18), beak, [0, -0.0005, 0.053], [0.25, 0, 0], [0.78, 0.82, 1.15]).add(new THREE.ConeGeometry(0.0095, 0.025, 16), beak, [0, -0.0125, 0.0655], [Math.PI - 0.22, 0, 0], [0.8, 1, 0.85]);
    for (const k of [-1, 1]) s.add(new THREE.CapsuleGeometry(0.0048, 0.021, 5, 10), shade(white, 0.8), [k * 0.0235, 0.0208, 0.0405], [0, k * 0.55, Math.PI / 2 + k * 0.42]); eyes(s, 0.0235, 0.012, 0.0415, 0.0053, [0.8, 0.5, 0.04]);
    for (let i = -1; i <= 1; i++) s.add(ball(0.012, 12, 9), white, [i * 0.013, 0.049 - Math.abs(i) * 0.003, -0.018], [-0.75, 0, -i * 0.4], [0.62, 1.35, 0.55]);
  },
  gopher: (s) => {
    const fur: RGB = [0.27, 0.125, 0.048], cream: RGB = [0.6, 0.4, 0.22]; s.add(ball(0.05, 34, 26), fur, [0, 0.004, -0.002], [0, 0, 0], [1, 1.08, 1]); ears(s, 0.039, 0.043, -0.006, 0.0115, fur, [0.42, 0.18, 0.13]);
    for (const k of [-1, 1]) { s.add(ball(0.0215, 22, 18), cream, [k * 0.0165, -0.0155, 0.0385], [0, 0, 0], [1, 0.9, 0.9]); for (const t of [-0.25, 0.05]) s.add(new THREE.CylinderGeometry(0.0006, 0.0003, 0.024, 5), BLACK, [k * 0.034, -0.0115 + t * 0.014, 0.0555], [0, k * 0.4, Math.PI / 2 + k * t]); }
    for (const k of [-1, 1]) s.add(new THREE.BoxGeometry(0.0066, 0.0125, 0.0035), [0.88, 0.86, 0.78], [k * 0.0036, -0.0315, 0.0525]); nose(s, -0.004, 0.0565, 0.0066, [0.07, 0.03, 0.028]); eyes(s, 0.0195, 0.0155, 0.0465, 0.0062);
  },
};
/** The four plain ones, in a colour and its opposite. */
function plainOne(s: Sculpt, style: string, c: RGB, other: RGB, down: number, flat: boolean): void {
  // A putter cover is a low box, the others are the shape of the head of a wood.
  if (flat && style !== 'knit') {
    const g = new THREE.BoxGeometry(0.112, 0.05, 0.05, 72, 30, 18), v = g.attributes.position, q = new THREE.Vector3(), h = new THREE.Vector3(0.056, 0.025, 0.025), r = 0.013; for (let i = 0; i < v.count; i++) { q.fromBufferAttribute(v, i); const k = q.clone().clamp(h.clone().subScalar(r).negate(), h.clone().subScalar(r)); q.sub(k).normalize().multiplyScalar(r).add(k); v.setXYZ(i, q.x, q.y, q.z); } g.computeVertexNormals();
    s.add(g, (x, y) => style === 'racer' ? mixRgb(c, other, edge(0.0055 - Math.abs(Math.abs(x) - 0.011), 0.003)) : style === 'argyle' ? diamond(x, y, c, other, 0.028) : Math.abs(x) > 0.043 ? other : c, [0.018, 0.004, 0]); s.add(tube([[-down, 0.021], [-0.026, 0.022], [-0.012, 0.02]]), shade(c, 0.86)); return;
  }
  const rows: [number, number][] = style === 'barrel' ? [[-down, 0.03], [-down + 0.012, 0.0325], [-0.06, 0.036], [-0.02, 0.043], [0.03, 0.0445], [0.05, 0.038], [0.0575, 0.02], [0.059, 0.0001]] : [[-down, 0.024], [-down + 0.012, 0.0262], [-0.075, 0.0268], [-0.045, 0.036], [-0.005, 0.0505], [0.03, 0.047], [0.05, 0.03], [0.0565, 0.012], [0.0575, 0.0001]], g = new THREE.LatheGeometry(new THREE.SplineCurve(rows.map(([y, r]) => new THREE.Vector2(r, y))).getPoints(style === 'argyle' ? 120 : 72), style === 'argyle' ? 128 : style === 'racer' ? 96 : 60);
  s.add(g, (x, y, z) => {
    const a = Math.atan2(x, z); if (style === 'knit') { const rib = 0.84 + 0.16 * Math.cos(a * 20); return shade(y > -0.028 && y < -0.004 ? other : y > 0.004 && y < 0.012 ? other : y < -0.062 && Math.sin(y * 260) > 0.1 ? other : c, rib); }
    if (style === 'barrel') return y > 0.041 || (y > -0.036 && y < -0.03) || y < -down + 0.02 ? other : c; if (style === 'racer') return mixRgb(c, other, Math.max(edge(0.0052 - Math.abs(Math.abs(x) - 0.0095), 0.0042) * edge(y + 0.062, 0.004), edge(0.004 - Math.abs(y + 0.07), 0.003)));
    return y < -0.055 ? shade(c, 0.85 + 0.15 * Math.cos(a * 16)) : diamond(a * 0.047, y, c, other, 0.037);
  }, [0, 0, 0], [0, 0, 0], [1, 1, style === 'barrel' ? 1 : 1.08]);
  if (style === 'knit') { let k = 5; const r = () => (k = (k * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 70; i++) { const y = 1 - (i / 69) * 2, w = Math.sqrt(1 - y * y), a = i * 2.39996; s.add(ball(0.0072, 7, 5), shade(i % 3 ? other : c, 0.85 + r() * 0.25), [Math.cos(a) * w * 0.0145, 0.069 + y * 0.0145, Math.sin(a) * w * 0.0145]); } }
}
/** Diamonds, point to point. */
const diamond = (x: number, y: number, c: RGB, other: RGB, k: number): RGB => { const u = x / k + y / (k * 1.35), v = x / k - y / (k * 1.35); return mixRgb(c, other, edge(Math.sin(u * Math.PI) * Math.sin(v * Math.PI), 0.32)); };

const SIZE = { driver: 1.16, wood: 0.98, hybrid: 0.82, putter: 0.8 } as const, made = new Map<string, THREE.BufferGeometry>();
/** `down` is how far the sock reaches below the middle of the head, in metres. */
export function headcover(kind: keyof typeof SIZE, style: string, colour: string, down: number): THREE.BufferGeometry {
  const key = `${kind}${style}${colour}${down.toFixed(3)}`, had = made.get(key); if (had) return had; const s = new Sculpt(), k = SIZE[kind], c = rgb(colour), pale = (c[0] + c[1] + c[2]) / 3 > 0.25, other: RGB = pale ? [0.03, 0.05, 0.1] : WHITE, beast = HEAD[style];
  if (beast) { sock(s, c, other, down / k); beast(s, c); } else plainOne(s, style, c, other, down / k, kind === 'putter'); s.stretch(k, k, k); const g = s.geometry(); g.computeBoundingSphere(); if (made.size > 60) { const [old, o] = made.entries().next().value!; o.dispose(); made.delete(old); } made.set(key, g); return g;
}
