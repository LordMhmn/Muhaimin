import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { HoleCard } from '../../../shared/course';
import { rng } from '../../../shared/math';
import type { SiteId, Stand } from '../../../shared/venue';
import { farText } from '../../units';
import { box, cyl, type Solids } from './Props';
import { canvas } from './textures';

/**
 * The sign beside each tee, one kind to a course. Palmera: a carved hardwood board under a little palm-thatch roof. Cobble Cove: a
 * bronze plate let into a stack of beach cobbles. Magnolia National: a white painted board with an arched top between turned posts.
 * Auldhaven: an old milestone, one slab of sandstone with its shoulders cut off and the words cut into it. Heron Lagoon: a teal board
 * hung between two weathered dock pilings with copper caps. Longleaf Sands: a cream board on two iron hooks under the arm of one green post, on a foot of brick.
 */
type V = [number, number, number];
const font = (w: number, s: number, serif = false) => (serif ? `${w} ${s}px Georgia, "Times New Roman", serif` : `${w} ${s}px "Barlow Condensed", "Arial Narrow", sans-serif`);
const W = 640, H = 448; /** Sharper where there is memory to spare. */ const K = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 1 : 1.6;
const face = (): [HTMLCanvasElement, CanvasRenderingContext2D] => { const [c, g] = canvas(Math.round(W * K), Math.round(H * K)); g.scale(K, K); g.textBaseline = 'alphabetic'; return [c, g]; };

/** Cut letters: a dark edge above and a light one below make them sit in the board, or stand out of it. */
function cut(g: CanvasRenderingContext2D, text: string, x: number, y: number, ink: string, raised: boolean): void {
  g.fillStyle = 'rgba(0,0,0,.5)'; g.fillText(text, x + (raised ? 1.6 : -1), y + (raised ? 2.4 : -1.8)); g.fillStyle = raised ? 'rgba(255,240,200,.3)' : 'rgba(255,255,255,.16)'; g.fillText(text, x - (raised ? 0.8 : -0.8), y - (raised ? 0.8 : -1.6)); g.fillStyle = ink; g.fillText(text, x, y);
}
/** Sets the largest type up to `size` in which the words keep to their own space: letters are never squeezed and never touch what is beside them. */
function fit(g: CanvasRenderingContext2D, text: string, room: number, size: number, weight: number, serif = false, style = ''): void {
  for (let s = size; s > 12; s -= 2) { g.font = `${style} ${font(weight, s, serif)}`.trim(); const m = g.measureText(text); if (Math.max(m.width, m.actualBoundingBoxLeft + m.actualBoundingBoxRight) <= room) return; }
}
type Put = (text: string, x: number, y: number, ink: string) => void;
/** The same plan on all of them: the number in a space of its own on the left, par over the length on the right, the name below, and the index at the foot. */
function words(g: CanvasRenderingContext2D, h: HoleCard, put: Put, o: { serif: boolean; ink: string; soft: string; faint: string; foot: number; middle: boolean }): void {
  const l = 58, r = W - 58, mid = 268, right = (mid + 30 + r) / 2; g.textAlign = 'center';
  fit(g, String(h.n), mid - l - 24, 236, o.serif ? 700 : 600, o.serif); put(String(h.n), (l + mid) / 2 - 6, 236, o.ink);
  fit(g, `PAR ${h.par}`, r - mid - 44, 84, 600); put(`PAR ${h.par}`, right, 142, o.ink); fit(g, farText(h.length), r - mid - 44, 84, 600); put(farText(h.length), right, 230, o.soft);
  if (o.middle) { fit(g, h.name, r - l - 20, 60, 700, true, 'italic'); put(h.name, W / 2, 340, o.ink); } else { g.textAlign = 'left'; fit(g, h.name, r - l, 62, o.serif ? 700 : 600, o.serif); put(h.name, l, 338, o.ink); }
  fit(g, `STROKE INDEX  ${h.index}`, 300, 34, 600); put(`STROKE INDEX  ${h.index}`, o.middle ? W / 2 : l, o.foot, o.faint); g.textAlign = 'left';
}
const done = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

function hardwood(h: HoleCard): THREE.CanvasTexture {
  const [c, g] = face(), r = rng(h.n * 71 + 5), k = g.createLinearGradient(0, 0, 0, H); k.addColorStop(0, '#5a3319'); k.addColorStop(1, '#4b2912'); g.fillStyle = k; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 120; i++) { const y = r() * H, a = 2 + r() * 6; g.strokeStyle = `rgba(${r() < 0.55 ? '30,14,5' : '140,84,42'},${0.05 + r() * 0.1})`; g.lineWidth = 0.7 + r() * 1.8; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= W; x += 32) g.lineTo(x, y + Math.sin(x * 0.012 + i) * a); g.stroke(); }
  g.strokeStyle = 'rgba(20,9,3,.75)'; g.lineWidth = 8; g.beginPath(); g.roundRect(22, 22, W - 44, H - 44, 10); g.stroke(); g.strokeStyle = '#d0a055'; g.lineWidth = 3; g.beginPath(); g.roundRect(25, 25, W - 50, H - 50, 8); g.stroke();
  g.fillStyle = '#d0a055'; g.fillRect(268, 70, 3, 172); g.fillRect(58, 276, W - 116, 3);
  words(g, h, (t, x, y, ink) => cut(g, t, x, y, ink, false), { serif: false, ink: '#fbefd6', soft: '#f0c877', faint: '#dcbb86', foot: 392, middle: false });
  // One small palm frond at the foot, well clear of the words.
  g.save(); g.translate(492, 386); g.strokeStyle = '#d0a055'; g.lineCap = 'round'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(44, -16, 88, -6); g.stroke(); g.lineWidth = 2.4; for (let i = 1; i < 10; i++) { const t = i / 10, x = 88 * t, y = -32 * t * (1 - t) - 6 * t * t, l = 17 * Math.sin(Math.PI * (0.16 + t * 0.78)); for (const v of [-1, 1]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + l * 0.8, y + v * l * 0.9); g.stroke(); } } g.restore(); return done(c);
}
function bronze(h: HoleCard): THREE.CanvasTexture {
  const [c, g] = face(), r = rng(h.n * 53 + 9), k = g.createLinearGradient(0, 0, W, H); k.addColorStop(0, '#43351f'); k.addColorStop(0.45, '#57442a'); k.addColorStop(1, '#382c1b'); g.fillStyle = k; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 150; i++) { const x = r() * W, y = r() < 0.5 ? r() * 24 : H - r() * 24; g.fillStyle = `rgba(86,150,132,${0.04 + r() * 0.1})`; g.beginPath(); g.ellipse(x, y, 4 + r() * 16, 2 + r() * 6, 0, 0, 7); g.fill(); } // sea air, along the edges only
  g.strokeStyle = 'rgba(12,8,4,.7)'; g.lineWidth = 7; g.strokeRect(20, 20, W - 40, H - 40); g.strokeStyle = '#d8b77a'; g.lineWidth = 3; g.strokeRect(23, 23, W - 46, H - 46); for (const x of [38, W - 38]) for (const y of [38, H - 38]) { g.fillStyle = '#1c140b'; g.beginPath(); g.arc(x + 1, y + 1.6, 6.5, 0, 7); g.fill(); g.fillStyle = '#d8b77a'; g.beginPath(); g.arc(x, y, 5.6, 0, 7); g.fill(); }
  g.fillStyle = '#b8965c'; g.fillRect(268, 70, 2.5, 172); g.fillRect(58, 276, W - 116, 2.5);
  words(g, h, (t, x, y, ink) => cut(g, t, x, y, ink, true), { serif: true, ink: '#f7e6bd', soft: '#e8c684', faint: '#d6b67c', foot: 392, middle: false });
  // Three swells at the foot, on the side the words leave free.
  g.lineCap = 'round'; for (const [y, a] of [[364, 0.9], [377, 0.65], [390, 0.4]]) { g.strokeStyle = `rgba(216,183,122,${a})`; g.lineWidth = 3; g.beginPath(); for (let x = 474; x <= 582; x += 4) { const v = y + Math.sin((x - 474) * 0.116 + y * 0.4) * 4; x === 474 ? g.moveTo(x, v) : g.lineTo(x, v); } g.stroke(); } return done(c);
}
function painted(h: HoleCard): THREE.CanvasTexture {
  const [c, g] = face(), green = '#0d4a2c'; g.fillStyle = '#faf8f0'; g.fillRect(0, 0, W, H);
  // The arch of the board leaves room for a blossom at the top.
  g.save(); g.translate(W / 2, 46); g.scale(0.66, 0.66); for (let i = 0; i < 6; i++) { g.save(); g.rotate((i / 6) * Math.PI * 2); g.fillStyle = i % 2 ? '#f3e3e6' : '#fff'; g.strokeStyle = '#c98f9c'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-22, -16, -15, -42, 0, -46); g.bezierCurveTo(15, -42, 22, -16, 0, 0); g.fill(); g.stroke(); g.restore(); } g.fillStyle = '#d9a92f'; g.beginPath(); g.arc(0, 0, 8, 0, 7); g.fill(); g.restore();
  g.save(); g.translate(0, 26); g.fillStyle = green; g.fillRect(268, 82, 2.5, 160); g.fillRect(58, 270, W - 116, 2.5); words(g, h, (t, x, y, ink) => { g.fillStyle = ink; g.fillText(t, x, y); }, { serif: true, ink: green, soft: '#2c6a48', faint: '#5d7a68', foot: 386, middle: true }); g.restore(); return done(c);
}
/** Cream letters cut into a plate of dark slate, with a fine line round it. */
function cutStone(h: HoleCard): THREE.CanvasTexture {
  const [c, g] = face(), r = rng(h.n * 37 + 3), LINE = '#a9a07f', k = g.createLinearGradient(0, 0, W, H); k.addColorStop(0, '#2f3840'); k.addColorStop(0.5, '#28313a'); k.addColorStop(1, '#242c33'); g.fillStyle = k; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 130; i++) { g.strokeStyle = `rgba(${r() < 0.5 ? '12,16,20' : '120,136,146'},${0.03 + r() * 0.06})`; g.lineWidth = 0.6 + r() * 1.8; const y = r() * H * 1.4 - 60, x = r() * W; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 90, y + 4 + r() * 10, x + 120 + r() * 200, y + 12 + r() * 22); g.stroke(); }
  g.strokeStyle = 'rgba(8,11,14,.7)'; g.lineWidth = 5; g.strokeRect(21, 21, W - 42, H - 42); g.strokeStyle = LINE; g.lineWidth = 2.4; g.strokeRect(24, 24, W - 48, H - 48); g.fillStyle = LINE; g.fillRect(268, 70, 2.6, 172); g.fillRect(58, 276, W - 116, 2.6);
  words(g, h, (t, x, y, ink) => cut(g, t, x, y, ink, false), { serif: true, ink: '#efe8d2', soft: '#e0cd96', faint: '#c3bda6', foot: 392, middle: true });
  // A small thistle at each side of the foot.
  for (const x of [92, W - 92]) { g.save(); g.translate(x, 384); g.strokeStyle = g.fillStyle = LINE; g.lineWidth = 2.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 26); g.lineTo(0, 0); g.stroke(); g.beginPath(); g.ellipse(0, -3, 8.5, 8, 0, 0, 7); g.fill(); for (let i = 0; i < 7; i++) { const a = -1.57 + (i - 3) * 0.2; g.beginPath(); g.moveTo(Math.cos(a) * 7, -5 + Math.sin(a) * 6); g.lineTo(Math.cos(a) * 21, -5 + Math.sin(a) * 21); g.stroke(); } for (const k of [-1, 1]) { g.beginPath(); g.moveTo(0, 18); g.quadraticCurveTo(k * 8, 6, k * 19, 6); g.quadraticCurveTo(k * 13, 15, 0, 22); g.fill(); } g.restore(); } return done(c);
}
/** Cream letters on boards painted deep teal, and a heron in the shallows at the foot. */
function lagoonBoard(h: HoleCard): THREE.CanvasTexture {
  const [c, g] = face(), r = rng(h.n * 29 + 11), CREAM = '#f7ecd2', COPPER = '#d99a62'; for (let i = 0; i < 4; i++) { g.fillStyle = `hsl(${187 + r() * 4} ${56 + r() * 8}% ${16.5 + r() * 2}%)`; g.fillRect(0, (i * H) / 4, W, H / 4 + 1); g.fillStyle = 'rgba(2,14,17,.6)'; g.fillRect(0, (i * H) / 4 - 1, W, 2.4); } for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '4,24,28' : '96,160,160'},${0.04 + r() * 0.05})`; g.fillRect(r() * W, r() * H, 60 + r() * 260, 1 + r() * 1.4); }
  g.strokeStyle = COPPER; g.lineWidth = 4; g.beginPath(); g.roundRect(20, 20, W - 40, H - 40, 16); g.stroke(); g.fillStyle = COPPER; g.fillRect(268, 70, 3, 172); g.fillRect(58, 276, W - 116, 3); words(g, h, (t, x, y, ink) => cut(g, t, x, y, ink, true), { serif: false, ink: CREAM, soft: '#f0c795', faint: '#d8c9a6', foot: 392, middle: false });
  g.save(); g.translate(532, 402); g.strokeStyle = g.fillStyle = COPPER; g.lineCap = 'round'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -38); g.moveTo(8, 0); g.lineTo(7, -36); g.stroke(); g.beginPath(); g.ellipse(-3, -46, 20, 8.500, -0.34, 0, 7); g.fill(); g.lineWidth = 5; g.beginPath(); g.moveTo(12, -52); g.bezierCurveTo(29, -63, 6, -74, 17, -87); g.stroke(); g.lineWidth = 3; g.beginPath(); g.moveTo(18, -88); g.lineTo(38, -86); g.stroke(); g.lineWidth = 2.4; for (const [y, a, b] of [[2, -34, 44], [9, -20, 30]]) { g.beginPath(); g.moveTo(a, y); g.lineTo(b, y); g.stroke(); } g.restore(); return done(c);
}
/** Red and green on cream boards, a green line round them, and a pine cone between two sprays of needles at the foot. */
function porchBoard(h: HoleCard): THREE.CanvasTexture {
  const [c, g] = face(), r = rng(h.n * 53 + 9), GREEN = '#22432f', RED = '#a3262b'; g.fillStyle = '#efe4c8'; g.fillRect(0, 0, W, H); for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '150,124,78' : '255,252,238'},${0.03 + r() * 0.05})`; g.fillRect(r() * W, r() * H, 80 + r() * 280, 1 + r() * 1.6); } for (const y of [H / 3, (H * 2) / 3]) { g.fillStyle = 'rgba(96,74,40,.28)'; g.fillRect(0, y, W, 1.6); }
  g.strokeStyle = GREEN; g.lineWidth = 15; g.strokeRect(7, 7, W - 14, H - 14); g.lineWidth = 2.6; g.strokeRect(23, 23, W - 46, H - 46); g.fillStyle = GREEN; g.fillRect(268, 70, 2.6, 172); g.fillRect(58, 276, W - 116, 2.6);
  words(g, h, (t, x, y, ink) => { g.fillStyle = ink; g.fillText(t, x, y); }, { serif: true, ink: GREEN, soft: RED, faint: '#6a5a3c', foot: 394, middle: false });
  g.save(); g.translate(528, 388); g.strokeStyle = GREEN; g.lineCap = 'round'; g.lineWidth = 2; for (const k of [-1, 1]) for (let i = 0; i < 9; i++) { const a = 0.1 - i * 0.1; g.beginPath(); g.moveTo(0, -16); g.quadraticCurveTo(k * 24, -20 + a * 34, k * (50 - i), 2 + a * 40); g.stroke(); } g.fillStyle = '#8a4f28'; for (let j = 0; j < 6; j++) for (let i = 0; i < 4; i++) { const w = 15 * Math.sin(Math.PI * (0.2 + j * 0.125)), x = (i - 1.5) * w * 0.5 + (j % 2 ? w * 0.16 : -w * 0.16), y = -24 + j * 8; g.fillStyle = (i + j) % 2 ? '#8a4f28' : '#6b3a1c'; g.beginPath(); g.ellipse(x, y, w * 0.34, 5.4, 0, 0, 7); g.fill(); } g.restore(); return done(c);
}
/** Cream on black enamel with a red line round it, as on an old locomotive, and the little bunker with its ridges at the foot. */
function enamel(h: HoleCard): THREE.CanvasTexture {
  const [c, g] = face(), r = rng(h.n * 61 + 5), CREAM = '#f2e6c8', RED = '#c8323a', GOLD = '#d8b064', shade = g.createLinearGradient(0, 0, W * 0.4, H); shade.addColorStop(0, '#24282c'); shade.addColorStop(0.45, '#15181b'); shade.addColorStop(1, '#1b1f22'); g.fillStyle = shade; g.fillRect(0, 0, W, H); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '170,184,196'},${0.02 + r() * 0.03})`; g.fillRect(r() * W, r() * H, 60 + r() * 260, 1 + r() * 2); }
  g.strokeStyle = RED; g.lineWidth = 7; g.beginPath(); g.roundRect(20, 20, W - 40, H - 40, 20); g.stroke(); g.strokeStyle = GOLD; g.lineWidth = 2; g.beginPath(); g.roundRect(32, 32, W - 64, H - 64, 12); g.stroke(); g.fillStyle = GOLD; g.fillRect(268, 70, 2.6, 172); g.fillRect(58, 276, W - 116, 2.6); words(g, h, (t, x, y, ink) => { g.fillStyle = 'rgba(0,0,0,.6)'; g.fillText(t, x + 1.2, y + 2); g.fillStyle = ink; g.fillText(t, x, y); }, { serif: true, ink: CREAM, soft: '#eab9a0', faint: '#cbbf9f', foot: 392, middle: false });
  g.save(); g.translate(528, 384); g.fillStyle = '#e4d2a2'; g.beginPath(); g.moveTo(-52, 18); g.quadraticCurveTo(-56, -14, -34, -22); g.quadraticCurveTo(0, -32, 36, -21); g.quadraticCurveTo(56, -12, 51, 18); g.quadraticCurveTo(0, 27, -52, 18); g.fill(); g.fillStyle = '#6f8a45'; for (let i = 0; i < 5; i++) { const x = -32 + i * 16; g.beginPath(); g.ellipse(x, -2, 3.9, 13.5, 0.1, 0, 7); g.fill(); } g.restore(); return done(c);
}
const FACES = [hardwood, bronze, painted, cutStone, lagoonBoard, porchBoard, enamel] as const;

const WOOD: V = [0.2, 0.095, 0.036], DARK: V = [0.1, 0.045, 0.018], WHITE: V = [0.84, 0.83, 0.78];
/** Builds the frame into `s` and returns the lettered face, which carries its own picture. */
export function holeSign(s: Solids, site: SiteId, h: HoleCard, p: Stand, ground: (x: number, z: number) => number): THREE.Mesh {
  const ry = (-p.yaw * Math.PI) / 180, cs = Math.cos(ry), sn = Math.sin(ry), r = rng(h.n * 97 + site * 11), at = (side: number, f = 0): [number, number] => [p.x + cs * side + sn * f, p.z - sn * side + cs * f];
  const y0 = ground(p.x, p.z), foot = (side: number, f = 0) => ground(...at(side, f)), put = (g: THREE.BufferGeometry, c: V, side: number, y: number, f = 0, rx = 0, turn = 0, rz = 0) => { const [x, z] = at(side, f); if (rx || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz))); s.add(g, c, x, y, z, 0, ry + turn, 0); };
  const board: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 0.868), new THREE.MeshStandardMaterial({ map: FACES[site](h), roughness: site === 1 ? 0.42 : 0.62, metalness: site === 1 ? 0.35 : 0, envMapIntensity: 0.7 })); let up = 1.02, out = 0.05, back = 0, across = 0;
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
  } else if (site === 3) {
    // One slab, broad at the foot, its shoulders cut at a slant and its edges worn round, on a flat stone in the turf.
    const slab = (w: number, foot: number, side: number, peak: number) => { const b = new THREE.Shape(); b.moveTo(-w - 0.02, foot); b.lineTo(w + 0.02, foot); b.lineTo(w, side); b.lineTo(w - 0.13, peak); b.lineTo(-w + 0.13, peak); b.lineTo(-w, side); return b; }, low = Math.min(foot(-0.7), foot(0.7)) - y0 - 0.25;
    put(new THREE.ExtrudeGeometry(slab(0.71, low, 1.36, 1.44), { depth: 0.16, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 2, curveSegments: 14 }).translate(0, 0, -0.08), [0.40, 0.345, 0.25], 0, y0);
    put(box(1.62, 0.12, 0.4), [0.36, 0.325, 0.26], 0, Math.min(foot(0), foot(-0.75), foot(0.75)) + 0.01, 0);
    put(new RoundedBoxGeometry(1.27, 0.9, 0.04, 2, 0.008), [0.024, 0.031, 0.038], 0, y0 + 0.88, 0.105); for (const a of [-0.605, 0.605]) for (const b of [-0.42, 0.42]) put(cyl(0.012, 0.012, 0.012, 10).rotateX(Math.PI / 2), [0.34, 0.27, 0.13], a, y0 + 0.88 + b, 0.129);
    up = 0.88; out = 0.1265;
  } else if (site === 4) {
    // Two round pilings, one a little shorter, each under a cone of copper gone brown; the board between them on two rails.
    for (const [k, tall] of [[-0.74, 1.66], [0.74, 1.6]]) { const y = foot(k), t = 0.92 + r() * 0.2; put(cyl(0.083, 0.094, y0 + tall - y + 0.35, 18), [0.225 * t, 0.180 * t, 0.130 * t], k, (y0 + tall + y - 0.35) / 2); put(cyl(0.098, 0.098, 0.055, 18), [0.36, 0.175, 0.085], k, y0 + tall); put(cyl(0.006, 0.098, 0.075, 18), [0.42, 0.205, 0.10], k, y0 + tall + 0.065); for (const v of [0.62, 1.36]) put(cyl(0.0905, 0.0915, 0.035, 18), [0.05, 0.047, 0.043], k, y0 + v); }
    for (const v of [0.545, 1.45]) put(new RoundedBoxGeometry(1.42, 0.066, 0.085, 2, 0.012), [0.200, 0.150, 0.100], 0, y0 + v); put(new RoundedBoxGeometry(1.29, 0.9, 0.05, 2, 0.012), [0.016, 0.075, 0.085], 0, y0 + 0.998); up = 0.998; out = 0.0265;
  } else if (site === 5) {
    // One green post on a foot of brick, an arm with a brace, and the board hanging from it on two hooks.
    const GREEN: V = [0.030, 0.090, 0.050], IRON: V = [0.05, 0.047, 0.043], k = -0.84, y = Math.min(foot(k), foot(k, 0.18), foot(k, -0.18)), top = y0 + 1.72, base = 0.44;
    for (let j = 0; j < 8; j++) for (let i = 0; i < 4; i++) { const t = 0.8 + r() * 0.45, a = (i * Math.PI) / 2, o = 0.115, w = 0.205; put(box(w, 0.056, 0.095), [0.30 * t, 0.095 * t, 0.055 * t], k + Math.sin(a) * o + Math.cos(a) * 0.045 * (j % 2 ? 1 : -1), y0 + base - 0.034 - j * 0.066, Math.cos(a) * o - Math.sin(a) * 0.045 * (j % 2 ? 1 : -1), 0, a); } put(box(0.27, y0 + base - y + 0.2, 0.27), [0.42, 0.37, 0.30], k, (y0 + base + y - 0.2) / 2 - 0.006); put(new RoundedBoxGeometry(0.38, 0.055, 0.38, 2, 0.012), [0.50, 0.455, 0.37], k, y0 + base + 0.024);
    put(new RoundedBoxGeometry(0.105, top - y0 - base, 0.105, 2, 0.012), GREEN, k, (top + y0 + base) / 2); put(new RoundedBoxGeometry(0.145, 0.03, 0.145, 2, 0.01), GREEN, k, top + 0.012); put(new THREE.ConeGeometry(0.09, 0.075, 4).rotateY(Math.PI / 4), GREEN, k, top + 0.064); put(new RoundedBoxGeometry(1.62, 0.078, 0.078, 2, 0.012), GREEN, k + 0.86, y0 + 1.585); put(new THREE.SphereGeometry(0.05, 14, 10), [0.36, 0.030, 0.034], k + 1.7, y0 + 1.585); put(box(0.34, 0.05, 0.05), GREEN, k + 0.155, y0 + 1.43, 0, 0, 0, 0.785);
    for (const v of [-0.46, 0.46]) { put(new THREE.TorusGeometry(0.020, 0.0055, 6, 14), IRON, v + 0.06, y0 + 1.53); put(cyl(0.0055, 0.0055, 0.055, 6), IRON, v + 0.06, y0 + 1.488); put(box(0.05, 0.05, 0.062), IRON, v + 0.06, y0 + 1.444); } put(new RoundedBoxGeometry(1.29, 0.92, 0.05, 2, 0.01), GREEN, 0.06, y0 + 0.99); up = 0.99; out = 0.0265; across = 0.06;
  } else if (site === 6) {
    // Two lengths of old railway line set upright in the ground, black, with the enamelled plate bolted between them on a frame.
    const IRON: V = [0.038, 0.040, 0.043], BOLT: V = [0.16, 0.16, 0.165], line = new THREE.Shape(([[-0.052, 0], [0.052, 0], [0.052, 0.012], [0.012, 0.022], [0.009, 0.078], [0.03, 0.088], [0.03, 0.112], [-0.03, 0.112], [-0.03, 0.088], [-0.009, 0.078], [-0.012, 0.022], [-0.052, 0.012]] as const).map(([x, y]) => new THREE.Vector2(x, y - 0.056)));
    for (const k of [-1, 1]) { const side = k * 0.735, y = foot(side), top = y0 + 1.6, tall = top - y + 0.35; put(new THREE.ExtrudeGeometry(line, { depth: tall, bevelEnabled: false }).rotateX(-Math.PI / 2).rotateY((k * Math.PI) / 2), IRON, side, y - 0.35); put(box(0.13, 0.014, 0.13), IRON, side, top + 0.005); put(new RoundedBoxGeometry(0.3, 0.16, 0.3, 2, 0.02), [0.40, 0.375, 0.335], side, y + 0.02); }
    for (const v of [0.545, 1.455]) { put(new RoundedBoxGeometry(1.4, 0.055, 0.05, 2, 0.008), IRON, 0, y0 + v, -0.005); for (const k of [-0.6, 0.6]) put(cyl(0.017, 0.017, 0.022, 6).rotateX(Math.PI / 2), BOLT, k, y0 + v, 0.03); } for (const k of [-1, 1]) put(box(0.045, 0.9, 0.045), IRON, k * 0.645, y0 + 1.0, -0.005); put(new RoundedBoxGeometry(1.27, 0.9, 0.03, 2, 0.008), IRON, 0, y0 + 1.0, 0.004); up = 1.0; out = 0.0205;
  } else {
    for (const k of [-0.76, 0.76]) { const y = foot(k), top = y0 + 1.62; put(box(0.1, top - y + 0.35, 0.1), WHITE, k, (top + y - 0.35) / 2); put(box(0.14, 0.035, 0.14), WHITE, k, top); put(new THREE.SphereGeometry(0.06, 18, 12), [0.04, 0.2, 0.1], k, top + 0.07); put(box(0.13, 0.16, 0.13), WHITE, k, y + 0.06); }
    // The board rises to an arch in the middle, edged in green.
    const arch = (w: number, low: number, side: number, peak: number) => { const b = new THREE.Shape(); b.moveTo(-w, low); b.lineTo(w, low); b.lineTo(w, side); b.quadraticCurveTo(w * 0.5, side + 0.02, w * 0.36, side + (peak - side) * 0.7); b.quadraticCurveTo(0, peak + (peak - side) * 0.3, -w * 0.36, side + (peak - side) * 0.7); b.quadraticCurveTo(-w * 0.5, side + 0.02, -w, side); return b; };
    put(new THREE.ExtrudeGeometry(arch(0.7, -0.49, 0.36, 0.5), { depth: 0.05, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -0.025), [0.035, 0.17, 0.09], 0, y0 + 0.98);
    const g = new THREE.ShapeGeometry(arch(0.665, -0.455, 0.325, 0.462), 12), uv = g.attributes.uv, q = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, q.getX(i) / 1.33 + 0.5, (q.getY(i) + 0.455) / 0.93); board.geometry.dispose(); board.geometry = g; up = 0.98; out = 0.028;
    // Low flowers at the foot of it.
    for (let i = 0; i < 9; i++) { const k = (i / 8 - 0.5) * 1.36, y = ground(...at(k)), w = 0.13 + r() * 0.03; put(new THREE.IcosahedronGeometry(w, 1).scale(1.15, 0.8, 1.05), [0.035 + r() * 0.02, 0.12 + r() * 0.04, 0.035], k, y + 0.03); const pink = i % 3 !== 1; for (let j = 0; j < 9; j++) { const u = r() * 6.28, v = 0.35 + r() * 0.9, t = 0.85 + r() * 0.3; put(new THREE.OctahedronGeometry(0.021 + r() * 0.01, 0), pink ? [0.72 * t, 0.14 * t, 0.34 * t] : [0.8 * t, 0.76 * t, 0.7 * t], k + Math.cos(u) * Math.sin(v) * w * 1.12, y + 0.03 + Math.cos(v) * w * 0.82, Math.sin(u) * Math.sin(v) * w * 1.05); } }
  }
  const [x, z] = at(across, out); board.position.set(x, y0 + up, z); board.rotation.set(back, ry, 0, 'YXZ'); board.castShadow = false; board.receiveShadow = true; board.userData.sign = () => FACES[site](h); return board;
}
/** Where a bird can settle on a sign: how far to the side of its middle, and how high above the ground there. */
export const SIGN_PERCHES: readonly [side: number, up: number][] = [[-0.76, 1.75], [0, 1.483], [0.76, 1.75]];
