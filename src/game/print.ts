/** Patterned cloth. The pattern is dyed into the garment: every point of the cloth knows where it lies on a flat paper pattern, and the paint is on that. */
import * as THREE from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import type { Outfit } from '../../shared/protocol';
import { makerOf, type MakerId } from '../../shared/stuff';
import { garment, type Print } from '../../shared/wardrobe';
import { clothMaterial, type RGB } from './body';
import { EMBLEM, emblem, writeName } from './brand';

/** Pixels to a metre of cloth, and the size of the sheet. */
const PX = 860, SIZE = 1024;
/** The pieces cut from one sheet: left edge, width, top edge, and the height in metres that the top edge stands for. Each has a front and a back. */
const PIECES = { trunk: { x: [0, 512], w: 480, y: 0, h: 533, top: 0.64 }, sleeve: { x: [0, 200], w: 190, y: 536, h: 487, top: 0.03 }, lead: { x: [0, 256], w: 254, y: 0, h: 1024, top: 0.14 }, trail: { x: [512, 768], w: 254, y: 0, h: 1024, top: 0.14 }, skirt: { x: [0, 512], w: 510, y: 0, h: 380, top: 0.14 } } as const;
export type Piece = keyof typeof PIECES;
/** How far the middle of a leg is from the middle of the body, in metres of cloth, so that a pattern runs on from one leg to the other. */ export const LEG_APART = 0.085;
/** Cloth that has no pattern. */ export const PLAIN: [number, number] = [-99, -99];
/** Where a point lies on the sheet: `u` metres toward the trail side from the middle of the front or the back, `v` metres up. */
export function paperOf(piece: Piece, front: boolean, u: number, v: number): [number, number] { const p = PIECES[piece]; return [(p.x[front ? 0 : 1] + p.w / 2 + Math.max(-p.w / 2 + 1, Math.min(p.w / 2 - 1, (front ? -u : u) * PX))) / SIZE, 1 - (p.y + Math.max(1, Math.min(p.h - 1, (p.top - v) * PX))) / SIZE]; }

interface Ink { base: string; a: string; b: string; maker: MakerId | null; piece: Piece; front: boolean; w: number; h: number }
type Draw = (g: CanvasRenderingContext2D, k: Ink) => void;
const rand = (s: number) => () => (s = (s * 16807) % 2147483647) / 2147483647;
/** Something small at every place of a loose grid. */
const strewn = (g: CanvasRenderingContext2D, k: Ink, step: number, turn: number, f: (n: number) => void) => { const r = rand(17); let n = 0; for (let j = 0; j * step * 0.86 < k.h + step; j++) for (let i = -Math.ceil(k.w / step); i <= k.w / step; i++) { const x = (i + (j % 2) / 2) * step, a = (r() - 0.5) * turn; n++; if (Math.abs(x) > k.w / 2 + step / 2) continue; g.save(); g.translate(x, j * step * 0.86 + step * 0.3); g.rotate(a); f(n + j); g.restore(); } };
const band = (g: CanvasRenderingContext2D, k: Ink, y: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(-k.w / 2, y, k.w, h); };
const DRAW: Record<Print, Draw> = {
  scatter: (g, k) => strewn(g, k, 74, 0.8, (n) => emblem(g, k.maker!, 0, 0, 36, n % 2 ? k.a : k.b)),
  quarter: (g, k) => { const m = k.piece === 'trunk' ? 312 : k.piece === 'sleeve' ? k.h : 260; for (const [x, y, c] of [[-1, 0, k.a], [1, 1, k.a], [1, 0, k.base], [-1, 1, k.b]] as const) { g.fillStyle = c; if (k.piece === 'sleeve') { if (x < 0 && !y) band(g, k, 0, k.h, k.a); continue; } g.fillRect(x < 0 ? -k.w / 2 : 0, y ? m : 0, k.w / 2, y ? k.h - m : m); } },
  hoops: (g, k) => { for (let y = 6; y < k.h; y += 66) { band(g, k, y, 22, k.a); band(g, k, y + 30, 5, k.b); } },
  wave: (g, k) => { for (let y = 10, n = 0; y < k.h + 30; y += 40, n++) { g.strokeStyle = n % 3 === 2 ? k.b : k.a; g.lineWidth = n % 3 === 2 ? 4 : 13; g.beginPath(); for (let x = -k.w / 2; x <= k.w / 2; x += 6) g.lineTo(x, y + Math.cos(x / 27) * 11); g.stroke(); } },
  argyle: (g, k) => { const w = 78, h = 112; for (let j = -1; j * h / 2 < k.h + h; j++) for (let i = -5; i <= 5; i++) { if ((i + j) % 2) continue; const x = i * w / 2 * 2 / 2, y = j * h / 2; if ((((i + 20) >> 1) + j) % 2) continue; g.fillStyle = (j & 2) ? k.a : k.b; g.globalAlpha = 0.9; g.beginPath(); g.moveTo(x, y - h / 2); g.lineTo(x + w / 2, y); g.lineTo(x, y + h / 2); g.lineTo(x - w / 2, y); g.fill(); } g.globalAlpha = 0.8; g.strokeStyle = k.b; g.lineWidth = 1.6; for (let i = -22; i < 22; i++) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(i * w + w / 2, 0); g.lineTo(i * w + w / 2 + (s * k.h * w) / h, k.h); g.stroke(); } g.globalAlpha = 1; },
  check: (g, k) => { g.fillStyle = k.b; g.globalAlpha = 0.75; for (let x = 0; x < k.w / 2; x += 54) for (const s of [-1, 1]) g.fillRect(s * x - 1.2, 0, 2.4, k.h); for (let y = 12; y < k.h; y += 54) g.fillRect(-k.w / 2, y, k.w, 2.4); g.fillStyle = k.a; for (let x = 27; x < k.w / 2; x += 54) for (const s of [-1, 1]) g.fillRect(s * x - 0.8, 0, 1.6, k.h); g.globalAlpha = 1; },
  tartan: (g, k) => { for (const [d, w, c, o] of [[0, 30, k.b, 0.34], [40, 8, k.b, 0.4], [58, 4, k.a, 0.95], [72, 8, k.b, 0.4]] as const) { g.fillStyle = c; g.globalAlpha = o; for (let x = d - 90 * 4; x < k.w / 2; x += 90) g.fillRect(x, 0, w, k.h); for (let y = d - 90; y < k.h; y += 90) g.fillRect(-k.w / 2, y, k.w, w); } g.globalAlpha = 1; },
  facet: (g, k) => { const r = rand(23), s = 46, n = Math.ceil(k.w / s) + 1, m = Math.ceil(k.h / s) + 1, at = Array.from({ length: (n + 1) * (m + 1) }, (_, q): [number, number] => [((q % (n + 1)) - n / 2 + (r() - 0.5) * 0.7) * s, (Math.floor(q / (n + 1)) + (r() - 0.5) * 0.7) * s]); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) for (const t of [[0, 1, n + 1], [1, n + 2, n + 1]]) { const o = r(); g.fillStyle = o > 0.86 ? k.a : k.b; g.globalAlpha = o > 0.86 ? 0.85 : o * 0.42; g.beginPath(); for (const q of t) g.lineTo(...at[j * (n + 1) + i + q]); g.fill(); } g.globalAlpha = 1; },
  varsity: (g, k) => { const y = k.piece === 'trunk' ? 282 : k.piece === 'sleeve' ? 330 : 700; band(g, k, y, 34, k.a); band(g, k, y + 42, 9, k.b); band(g, k, y + 59, 34, k.a); },
  checker: (g, k) => { const s = 21, y0 = k.piece === 'trunk' ? 267 : 0, n = k.piece === 'trunk' ? 6 : Math.ceil(k.h / s); if (k.piece === 'sleeve') return; for (let j = 0; j < n; j++) for (let i = -14; i < 14; i++) if ((i + j) % 2) { g.fillStyle = k.b; g.fillRect(i * s, y0 + j * s, s, s); } if (k.piece === 'trunk') { band(g, k, y0 - 9, 9, k.a); band(g, k, y0 + n * s, 9, k.a); } },
  pin: (g, k) => { g.fillStyle = k.b; g.globalAlpha = 0.6; for (let x = 9; x < k.w / 2; x += 18) for (const s of [-1, 1]) g.fillRect(s * x - 0.9, 0, 1.8, k.h); g.globalAlpha = 1; },
  chevron: (g, k) => { if (k.piece === 'sleeve') { band(g, k, 0, k.h, k.base); return; } for (const [y, w, c] of [[282, 40, k.a], [327, 12, k.b], [353, 40, k.a]] as const) { g.strokeStyle = c; g.lineWidth = w; g.lineJoin = 'miter'; g.beginPath(); g.moveTo(-k.w / 2, y - 70); g.lineTo(0, y + 30); g.lineTo(k.w / 2, y - 70); g.stroke(); } },
  scales: (g, k) => { const s = 30; for (let j = 0; j * 21 < k.h + 30; j++) { const o = Math.min(0.9, (j * 21) / (k.h * (k.piece === 'trunk' ? 0.8 : 1.1))) ** 1.7; for (let i = -10; i <= 10; i++) { const x = (i + (j % 2) / 2) * s, y = j * 21; g.globalAlpha = o; g.fillStyle = (i * 3 + j * 5) % 7 ? k.a : k.b; g.beginPath(); g.moveTo(x - s / 2 + 1.5, y); g.quadraticCurveTo(x - s / 2 + 2, y + 15, x, y + 24); g.quadraticCurveTo(x + s / 2 - 2, y + 15, x + s / 2 - 1.5, y); g.closePath(); g.fill(); } } g.globalAlpha = 1; },
  fans: (g, k) => { const r = 26; g.lineWidth = 2; for (let j = 0; j * 13 < k.h + 60; j++) for (let i = -10; i <= 10; i++) { const x = i * r * 2 + (j % 2) * r, y = j * 13; g.fillStyle = k.base; g.beginPath(); g.arc(x, y, r, Math.PI, 0); g.fill(); for (const [q, c] of [[0.96, k.b], [0.66, k.a], [0.34, k.b]] as const) { g.strokeStyle = c; g.globalAlpha = 0.85; g.beginPath(); g.arc(x, y, r * q, Math.PI, 0); g.stroke(); } g.globalAlpha = 1; } },
  blanket: (g, k) => { const zig = (y: number, c: string, w: number) => { g.strokeStyle = c; g.lineWidth = w; g.lineJoin = 'miter'; g.beginPath(); for (let i = -14; i <= 14; i++) g.lineTo(i * 18, y + (i % 2 ? 15 : 0)); g.stroke(); }, y0 = k.piece === 'trunk' ? 257 : k.piece === 'sleeve' ? 40 : 30; for (const y of k.piece === 'trunk' ? [y0] : [y0, y0 + 240, y0 + 480, y0 + 720]) { band(g, k, y, 5, k.b); zig(y + 22, k.a, 9); g.fillStyle = k.b; for (let i = -7; i <= 7; i++) { g.beginPath(); g.moveTo(i * 36, y + 52); g.lineTo(i * 36 + 12, y + 67); g.lineTo(i * 36, y + 82); g.lineTo(i * 36 - 12, y + 67); g.fill(); } zig(y + 97, k.a, 9); band(g, k, y + 129, 5, k.b); } },
  palms: (g, k) => strewn(g, k, 92, 1.5, (n) => { g.strokeStyle = n % 3 ? k.a : k.b; g.fillStyle = g.strokeStyle; g.lineWidth = 3; for (let i = 0; i < 7; i++) { const a = -Math.PI * 0.95 + (i / 6) * Math.PI * 0.9, l = 30 - Math.abs(i - 3) * 2.5; g.save(); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.5, -6.500, l, 0); g.quadraticCurveTo(l * 0.5, 5, 0, 0); g.fill(); g.restore(); } g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(3, 9, 0, 20); g.stroke(); }),
  quilt: (g, k) => { g.strokeStyle = k.b; g.globalAlpha = 0.32; g.lineWidth = 2; for (let i = -60; i < 60; i++) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32 + s * k.h * 0.8, k.h); g.stroke(); } g.globalAlpha = 1; },
  fade: (g, k) => { const f = g.createLinearGradient(0, k.h, 0, k.h * 0.25); f.addColorStop(0, k.a); f.addColorStop(1, `${k.a}00`); g.fillStyle = f; g.fillRect(-k.w / 2, 0, k.w, k.h); for (let i = 0; i < 6; i++) { g.globalAlpha = 0.85 - i * 0.13; band(g, k, k.h - 60 - i * 38, 9 - i, k.b); } g.globalAlpha = 1; },
  logo: (g, k) => { if (k.piece !== 'trunk') return; emblem(g, k.maker!, 0, 282, k.front ? 104 : 74, k.a); if (k.front) writeName(g, k.maker!, makerOf(k.maker!).name, 0, 361, 40, k.b, 190); },
  side: (g, k) => { for (const s of [-1, 1]) { g.fillStyle = k.a; g.fillRect(s > 0 ? 157 : -157 - k.w, 0, k.w, k.h); g.fillStyle = k.b; g.fillRect(s * 150 - 2, 0, 4, k.h); } },
};
const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), gap = (a: string, b: string) => { const p = hex(a), q = hex(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
/** The two colours that go on a cloth of this colour: the one the golfer chose, or else the maker's own unless it would not show, and a dark or a pale one. */
export function inks(base: string, maker: MakerId | null, second?: string): { a: string; b: string } { const [r, g, b] = hex(base), pale = r * 0.3 + g * 0.59 + b * 0.11 > 140, ink = pale ? '#17233a' : '#f4f1e8', own = second ?? (maker ? makerOf(maker).accent : ink); return { a: second || gap(own, base) > 95 ? own : [...(pale ? ['#c8452f', '#1f5c46'] : ['#e8b33f', '#7ec3dd'])].find((c) => gap(c, base) > 95) ?? ink, b: ink }; }

const sheets = new Map<string, THREE.CanvasTexture>();
function sheet(style: string, base: string, second: string | undefined, lower: boolean, left: boolean): THREE.Texture | null {
  const { print, maker, cut } = garment(style, lower ? 'bottom' : 'top'); const seam = lower && !print && !!second && cut !== 'shorts'; if (!print && !maker && !seam) return null; const key = `${lower}${left}${style}${base}${second}`, had = sheets.get(key); if (had) return had;
  const c = document.createElement('canvas'); c.width = c.height = SIZE; const t = new THREE.CanvasTexture(c), pieces: Piece[] = lower ? [...(cut === 'skirt' ? ['skirt' as const] : ['lead' as const, 'trail' as const])] : ['trunk', 'sleeve']; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const draw = () => {
    const g = c.getContext('2d')!; g.fillStyle = base; g.fillRect(0, 0, SIZE, SIZE); const two = inks(base, maker, second);
    for (const piece of pieces) for (const front of [true, false]) { const p = PIECES[piece], x = p.x[front ? 0 : 1]; g.save(); g.beginPath(); g.rect(x, p.y, p.w, p.h); g.clip(); g.translate(x + p.w / 2, p.y); if (left) g.scale(-1, 1); const off = (piece === 'lead' ? 1 : piece === 'trail' ? -1 : 0) * (front ? 1 : -1) * LEG_APART * PX; if (print) { g.save(); g.translate(-off, 0); DRAW[print](g, { base, ...two, maker, piece, front, w: p.w + Math.abs(off) * 2, h: p.h }); g.restore(); }
      // On plain cloth the second colour is a stripe down the seam, or round the hem of a skirt.
      if (seam) { g.fillStyle = second!; if (piece === 'skirt') g.fillRect(-p.w / 2, 290, p.w, 17); else for (const s of [-1, 1]) g.fillRect(s > 0 ? 124 - off : -124 - 17 - off, 0, 17, p.h); }
      // The maker's mark on the chest, on a patch of plain cloth so that it can be read.
      if (maker && piece === 'trunk' && front && print !== 'logo') { const at = 72; if (print) { g.fillStyle = base; g.beginPath(); g.roundRect(at - 21, 217, 42, 42, 12); g.fill(); } emblem(g, maker, at, 238, 32, gap(two.a, base) > 130 ? two.a : two.b); }
      if (maker && piece === 'lead' && front) { if (print) { g.fillStyle = base; g.beginPath(); g.roundRect(10, 172, 34, 34, 10); g.fill(); } emblem(g, maker, 27, 189, 26, two.b); } g.restore(); }
    t.needsUpdate = true;
  };
  draw(); if (print === 'logo') void document.fonts.ready.then(draw); if (sheets.size >= 28) { const [k, o] = sheets.entries().next().value!; o.dispose(); sheets.delete(k); } sheets.set(key, t); return t;
}
/** Cloth for the top or the bottom of an outfit, or null when it is of one colour and the plain cloth will do. A left-hander is a right-hander in the mirror, so what is on theirs is drawn in the mirror too. */
export function printed(o: Outfit, lower: boolean, left = false): THREE.MeshStandardMaterial | null {
  const map = lower ? sheet(o.bottom, o.trousers, o.trouserTrim, true, left) : sheet(o.top, o.shirt, o.shirtTrim, false, left); if (!map) return null; const m = clothMaterial(); m.map = map;
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '').replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = mix( diffuseColor.rgb, texture2D( map, vMapUv ).rgb, step( -50.0, vMapUv.x ) );'); }; m.customProgramCacheKey = () => 'printed'; return m;
}

const stitched = new Map<MakerId | 'palm', THREE.BufferGeometry | null>();
/** The club's own mark. */
const PALM = 'M11 22 C12 18 12.6 14 12.4 10.5 M12.4 10.5 C10.5 7 6.5 6.2 3.2 8.6 M12.4 10.5 C9 9.6 5.6 11.2 4.4 14.6 M12.4 10.5 C12.2 7 10 4 6.8 3 M12.4 10.5 C13 6.8 15.6 4 18.8 3.4 M12.4 10.5 C15.4 8 19.2 8 21.4 10.6 M12.4 10.5 C16 10.4 18.8 12.4 19.6 15.6 M7.5 22 C10 21 14 21 16.5 22';
/** A maker's mark as embroidery: flat, one unit high, x to the right and y up. Null where there is no browser to read the drawing. */
export function embroidery(id: MakerId | 'palm'): THREE.BufferGeometry | null {
  if (typeof DOMParser === 'undefined') return null; if (stitched.has(id)) return stitched.get(id)!; const pos: number[] = [], style = SVGLoader.getStrokeStyle(2, '#fff', 'round', 'round', 4);
  for (const p of new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${id === 'palm' ? PALM : EMBLEM[id]}"/></svg>`).paths) for (const s of p.subPaths) {
    const raw = s.getPoints(10), pts: THREE.Vector2[] = []; raw.forEach((q, i) => { const w = raw[i - 1]; if (w) { const n = Math.ceil(w.distanceTo(q) / 2); for (let e = 1; e < n; e++) pts.push(w.clone().lerp(q, e / n)); } pts.push(q); }); if (pts.length === 2 && pts[0].distanceTo(pts[1]) < 0.1) pts[1].x += 0.3;
    const g = SVGLoader.pointsToStroke(pts, style, 4); if (g) { const a = g.attributes.position; for (let i = 0; i < a.count; i++) pos.push((a.getX(i) - 12) / 24, (12 - a.getY(i)) / 24, 0); g.dispose(); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); stitched.set(id, g); return g;
}
/** Colour of a mark on cloth of this colour. */
export const threadOf = (base: string, maker: MakerId): string => { const t = inks(base, maker); return gap(t.a, base) > 130 ? t.a : t.b; };
/** Sleeves seen from inside: the same pattern, wrapped round an arm that hangs down -Y. `from` is how far down the arm it starts. */
export function wrapSleeve(g: THREE.BufferGeometry, shirt: RGB, from: number): void {
  const p = g.attributes.position, c = g.attributes.color, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const same = Math.abs(c.getX(i) - shirt[0]) + Math.abs(c.getY(i) - shirt[1]) + Math.abs(c.getZ(i) - shirt[2]) < 1e-5; uv.set(same ? paperOf('sleeve', true, Math.atan2(p.getZ(i), Math.abs(p.getX(i))) * 0.05, -(from - p.getY(i))) : PLAIN, i * 2); } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
