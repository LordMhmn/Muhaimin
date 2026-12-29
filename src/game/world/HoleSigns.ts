import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { HoleCard } from '../../../shared/course';
import { rng } from '../../../shared/math';
import type { Stand } from '../../../shared/venue';
import { farText } from '../../units';
import { box, cyl, type Solids } from './Props';
import { canvas } from './textures';

/**
 * The sign beside each tee, one kind to a course. Palmera: a carved hardwood board under a little palm-thatch roof. Cobble Cove: a
 * bronze plate let into a stack of beach cobbles. Magnolia National: a white painted board with an arched top between turned posts.
 */
type V = [number, number, number];
const font = (w: number, s: number, serif = false) => (serif ? `${w} ${s}px Georgia, "Times New Roman", serif` : `${w} ${s}px "Barlow Condensed", "Arial Narrow", sans-serif`);
const W = 640, H = 448;

/** Cut letters: a dark edge above and a light one below make them sit in the board, or stand out of it. */
function cut(g: CanvasRenderingContext2D, text: string, x: number, y: number, ink: string, raised: boolean, wide?: number): void {
  g.fillStyle = raised ? 'rgba(0,0,0,.45)' : 'rgba(0,0,0,.55)'; g.fillText(text, x + (raised ? 2 : -1), y + (raised ? 3 : -2), wide); g.fillStyle = raised ? 'rgba(255,240,200,.35)' : 'rgba(255,255,255,.18)'; g.fillText(text, x - (raised ? 1 : -1), y - (raised ? 1 : -2), wide); g.fillStyle = ink; g.fillText(text, x, y, wide);
}
const done = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

function hardwood(h: HoleCard): THREE.CanvasTexture {
  const [c, g] = canvas(W, H), r = rng(h.n * 71 + 5); g.fillStyle = '#5d351a'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 150; i++) { const y = r() * H, a = 3 + r() * 9; g.strokeStyle = `rgba(${r() < 0.5 ? '30,14,5' : '150,92,46'},${0.08 + r() * 0.16})`; g.lineWidth = 0.8 + r() * 2.4; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= W; x += 32) g.lineTo(x, y + Math.sin(x * 0.012 + i) * a); g.stroke(); }
  g.strokeStyle = 'rgba(20,9,3,.8)'; g.lineWidth = 9; g.strokeRect(24, 24, W - 48, H - 48); g.strokeStyle = '#c9984c'; g.lineWidth = 3; g.strokeRect(28, 28, W - 56, H - 56);
  // A palm frond carved into the corner.
  g.save(); g.translate(W - 62, 66); g.strokeStyle = 'rgba(28,12,4,.75)'; g.lineCap = 'round'; for (const [rot, s] of [[2.2, 1], [2.75, 0.86], [1.65, 0.86]]) { g.save(); g.rotate(rot); g.scale(s, s); g.lineWidth = 5; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(60, -18, 128, 6); g.stroke(); g.lineWidth = 4; for (let i = 1; i < 11; i++) { const t = i / 11, x = 128 * t, y = -36 * t * (1 - t) + 6 * t, l = 32 * Math.sin(Math.PI * (0.18 + t * 0.8)); g.beginPath(); g.moveTo(x, y); g.lineTo(x + l * 0.7, y - l); g.moveTo(x, y); g.lineTo(x + l * 0.7, y + l); g.stroke(); } g.restore(); } g.restore();
  const gold = '#f0c877'; g.textAlign = 'left'; g.font = font(700, 266); cut(g, String(h.n), h.n > 9 ? 48 : 62, 262, gold, false);
  g.font = font(700, 92); cut(g, `PAR ${h.par}`, 290, 166, '#fbefd6', false); g.font = font(600, 82); cut(g, farText(h.length), 290, 250, gold, false);
  g.fillStyle = '#c9984c'; g.fillRect(56, 292, W - 112, 3); g.font = font(600, 58); cut(g, h.name, 56, 354, '#fbefd6', false, W - 112); g.font = font(500, 42); cut(g, `Stroke index ${h.index}`, 56, 402, '#d8b98a', false); return done(c);
}
function bronze(h: HoleCard): THREE.CanvasTexture {
  const [c, g] = canvas(W, H), r = rng(h.n * 53 + 9), k = g.createLinearGradient(0, 0, W, H); k.addColorStop(0, '#4a3b26'); k.addColorStop(0.45, '#6b5536'); k.addColorStop(1, '#3a2e1f'); g.fillStyle = k; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) { const x = r() * W, y = r() < 0.6 ? (r() < 0.5 ? r() * 46 : H - r() * 46) : r() * H; g.fillStyle = `rgba(${r() < 0.6 ? '86,150,132' : '20,14,8'},${0.05 + r() * 0.16})`; g.beginPath(); g.ellipse(x, y, 3 + r() * 16, 2 + r() * 8, r() * 3, 0, 7); g.fill(); } // sea air
  g.strokeStyle = 'rgba(12,8,4,.7)'; g.lineWidth = 8; g.strokeRect(20, 20, W - 40, H - 40); g.strokeStyle = '#d8b77a'; g.lineWidth = 3; g.strokeRect(24, 24, W - 48, H - 48); for (const x of [40, W - 40]) for (const y of [40, H - 40]) { g.fillStyle = '#1c140b'; g.beginPath(); g.arc(x + 1, y + 2, 8, 0, 7); g.fill(); g.fillStyle = '#d8b77a'; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); }
  g.save(); g.lineCap = 'round'; for (const [y, a] of [[318, 0.55], [334, 0.4], [350, 0.28]]) { g.strokeStyle = `rgba(216,183,122,${a})`; g.lineWidth = 4; g.beginPath(); for (let x = 340; x <= W - 60; x += 6) { const v = y + Math.sin((x - 340) * 0.052 + y) * 7; x === 340 ? g.moveTo(x, v) : g.lineTo(x, v); } g.stroke(); } g.restore();
  const pale = '#f3dfb2'; g.textAlign = 'left'; g.font = font(700, 262, true); cut(g, String(h.n), h.n > 9 ? 40 : 60, 254, pale, true, h.n > 9 ? 262 : undefined);
  g.font = font(700, 84); cut(g, `PAR ${h.par}`, 326, 146, pale, true); g.font = font(600, 84); cut(g, farText(h.length), 326, 236, '#e2bd78', true); g.font = font(700, 54, true); cut(g, h.name, 58, 336, pale, true, 270); g.font = font(500, 42); cut(g, `Stroke index ${h.index}`, 58, 392, '#c9a970', true); return done(c);
}
function painted(h: HoleCard): THREE.CanvasTexture {
  const [c, g] = canvas(W, H), green = '#0d4a2c'; g.fillStyle = '#faf8f0'; g.fillRect(0, 0, W, H); g.textAlign = 'center';
  // The arch of the board leaves room for a blossom at the top.
  g.save(); g.translate(W / 2, 62); for (let i = 0; i < 6; i++) { g.save(); g.rotate((i / 6) * Math.PI * 2); g.fillStyle = i % 2 ? '#f3e3e6' : '#fff'; g.strokeStyle = '#c98f9c'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-22, -16, -15, -42, 0, -46); g.bezierCurveTo(15, -42, 22, -16, 0, 0); g.fill(); g.stroke(); g.restore(); } g.fillStyle = '#d9a92f'; g.beginPath(); g.arc(0, 0, 8, 0, 7); g.fill(); g.restore();
  g.fillStyle = green; g.font = font(700, 214, true); g.fillText(String(h.n), 168, 292, 230); g.fillRect(306, 138, 3, 158); g.textAlign = 'left'; g.font = font(600, 78, true); g.fillText(`Par ${h.par}`, 340, 200); g.font = font(400, 70, true); g.fillText(farText(h.length), 340, 282, 250);
  g.textAlign = 'center'; g.font = `italic ${font(700, 56, true)}`; g.fillText(h.name, W / 2, 362, W - 90); g.fillStyle = '#5d7a68'; g.font = font(500, 36); g.fillText(`STROKE INDEX ${h.index}`, W / 2, 410); return done(c);
}
const FACES = [hardwood, bronze, painted] as const;

const WOOD: V = [0.2, 0.095, 0.036], DARK: V = [0.1, 0.045, 0.018], WHITE: V = [0.84, 0.83, 0.78];
/** Builds the frame into `s` and returns the lettered face, which carries its own picture. */
export function holeSign(s: Solids, site: 0 | 1 | 2, h: HoleCard, p: Stand, ground: (x: number, z: number) => number): THREE.Mesh {
  const ry = (-p.yaw * Math.PI) / 180, cs = Math.cos(ry), sn = Math.sin(ry), r = rng(h.n * 97 + site * 11), at = (side: number, f = 0): [number, number] => [p.x + cs * side + sn * f, p.z - sn * side + cs * f];
  const y0 = ground(p.x, p.z), foot = (side: number, f = 0) => ground(...at(side, f)), put = (g: THREE.BufferGeometry, c: V, side: number, y: number, f = 0, rx = 0, turn = 0, rz = 0) => { const [x, z] = at(side, f); if (rx || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz))); s.add(g, c, x, y, z, 0, ry + turn, 0); };
  const face: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 0.868), new THREE.MeshStandardMaterial({ map: FACES[site](h), roughness: site === 1 ? 0.42 : 0.62, metalness: site === 1 ? 0.35 : 0, envMapIntensity: 0.7 })); let up = 1.02, out = 0.05, back = 0;
  if (site === 0) {
    for (const k of [-0.72, 0.72]) { const y = foot(k), top = y0 + 1.72; put(cyl(0.052, 0.062, top - y + 0.35, 14), WOOD, k, (top + y - 0.35) / 2); for (const v of [1.52, 0.42]) put(cyl(0.066, 0.066, 0.05, 14), [0.42, 0.27, 0.1], k, y0 + v); }
    put(new RoundedBoxGeometry(1.36, 0.98, 0.07, 2, 0.02), DARK, 0, y0 + up); put(box(1.5, 0.07, 0.09), WOOD, 0, y0 + 1.57);
    // Two slopes of thatch in three ragged courses, tied along the ridge.
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++) for (let j = 0; j < 9; j++) { const t = 0.75 + r() * 0.5, v = i / 3; put(box(0.215, 0.028, 0.2 + r() * 0.05), [0.42 * t, 0.3 * t, 0.13 * t], (j - 4) * 0.205 + (r() - 0.5) * 0.03, y0 + 1.94 - v * 0.24 - 0.04, side * (0.075 + v * 0.28), side * 0.72); }
    put(cyl(0.045, 0.045, 1.9, 10).rotateZ(Math.PI / 2), [0.3, 0.2, 0.085], 0, y0 + 1.955);
  } else if (site === 1) {
    // Rounded beach stones in rough courses, wider at the foot, with a leaning plate set into the front.
    const stone = (side: number, y: number, f: number, w: number, tall: number) => { const g = new THREE.IcosahedronGeometry(1, 1), q = g.attributes.position, m = g.attributes.normal; for (let i = 0; i < q.count; i++) { const a = q.getX(i), b = q.getY(i), c = q.getZ(i), k = 1 + 0.07 * Math.sin(a * 3 + side * 9) * Math.cos(c * 3 + y * 7); q.setXYZ(i, a * w * k, b * tall * k, c * w * 0.5 * k); const u = a / w, v = b / tall, o = c / (w * 0.5), l = Math.hypot(u, v, o); m.setXYZ(i, u / l, v / l, o / l); } const t = 0.5 + r() * 0.42, warm = r(); put(g, [(0.3 + warm * 0.09) * t, (0.29 + warm * 0.04) * t, 0.28 * t], side, y, f, 0, r() * 0.8 - 0.4); };
    const low = Math.min(foot(-0.7), foot(0.7), foot(0, 0.3), foot(0, -0.3)) - 0.1; let y = low, row = 0; const top = y0 + 1.42;
    while (y < top) { const w = 0.86 - row * 0.022, n = 4 + (row % 2); for (let i = 0; i < n; i++) for (const f of [-0.13, 0.13]) stone(((i + 0.5) / n - 0.5) * w * 2 * 0.86 + (r() - 0.5) * 0.04, y + 0.09, f * (1.15 - row * 0.045), 0.232 + r() * 0.04, 0.138 + r() * 0.024); y += 0.202; row++; }
    put(new RoundedBoxGeometry(1.52, 0.09, 0.52, 3, 0.035), [0.27, 0.255, 0.24], 0, y + 0.03); put(box(1.32, 0.95, 0.05), [0.09, 0.06, 0.03], 0, y0 + 0.86, 0.33, -0.14); up = 0.86; out = 0.33 + 0.0265 / Math.cos(0.14); back = -0.14;
  } else {
    for (const k of [-0.76, 0.76]) { const y = foot(k), top = y0 + 1.62; put(box(0.1, top - y + 0.35, 0.1), WHITE, k, (top + y - 0.35) / 2); put(box(0.14, 0.035, 0.14), WHITE, k, top); put(new THREE.SphereGeometry(0.06, 18, 12), [0.04, 0.2, 0.1], k, top + 0.07); put(box(0.13, 0.16, 0.13), WHITE, k, y + 0.06); }
    // The board rises to an arch in the middle, edged in green.
    const board = (w: number, low: number, side: number, peak: number) => { const b = new THREE.Shape(); b.moveTo(-w, low); b.lineTo(w, low); b.lineTo(w, side); b.quadraticCurveTo(w * 0.5, side + 0.02, w * 0.36, side + (peak - side) * 0.7); b.quadraticCurveTo(0, peak + (peak - side) * 0.3, -w * 0.36, side + (peak - side) * 0.7); b.quadraticCurveTo(-w * 0.5, side + 0.02, -w, side); return b; };
    put(new THREE.ExtrudeGeometry(board(0.7, -0.49, 0.36, 0.5), { depth: 0.05, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -0.025), [0.035, 0.17, 0.09], 0, y0 + 0.98);
    const g = new THREE.ShapeGeometry(board(0.665, -0.455, 0.325, 0.462), 12), uv = g.attributes.uv, q = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, q.getX(i) / 1.33 + 0.5, (q.getY(i) + 0.455) / 0.93); face.geometry.dispose(); face.geometry = g; up = 0.98; out = 0.028;
    // Low flowers at the foot of it.
    for (let i = 0; i < 9; i++) { const k = (i / 8 - 0.5) * 1.36, y = ground(...at(k)), w = 0.13 + r() * 0.03; put(new THREE.IcosahedronGeometry(w, 1).scale(1.15, 0.8, 1.05), [0.035 + r() * 0.02, 0.12 + r() * 0.04, 0.035], k, y + 0.03); const pink = i % 3 !== 1; for (let j = 0; j < 9; j++) { const u = r() * 6.28, v = 0.35 + r() * 0.9, t = 0.85 + r() * 0.3; put(new THREE.OctahedronGeometry(0.021 + r() * 0.01, 0), pink ? [0.72 * t, 0.14 * t, 0.34 * t] : [0.8 * t, 0.76 * t, 0.7 * t], k + Math.cos(u) * Math.sin(v) * w * 1.12, y + 0.03 + Math.cos(v) * w * 0.82, Math.sin(u) * Math.sin(v) * w * 1.05); } }
  }
  const [x, z] = at(0, out); face.position.set(x, y0 + up, z); face.rotation.set(back, ry, 0, 'YXZ'); face.castShadow = false; face.receiveShadow = true; face.userData.sign = () => FACES[site](h); return face;
}
