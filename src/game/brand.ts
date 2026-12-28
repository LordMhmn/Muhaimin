/** The brands' lettering and emblems, for the clubs themselves and for the shop. */
import * as THREE from 'three';
import { BRANDS, brandOf, type BrandId, type Model } from '../../shared/gear';

/** Drawn in a 24 by 24 box, stroked. A tailor's button, a bat and ball, a tightrope, the sun going down, a forked tongue, a ripple. */
export const EMBLEM: Record<BrandId, string> = {
  tailor: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M9 9h.01M15 9h.01M9 15h.01M15 15h.01M9 9l6 6M15 9l-6 6',
  pong: 'M9.5 3.5a6 6 0 1 0 0 12a6 6 0 1 0 0-12M13.5 14l5.5 6.5M19.5 5.5a1.4 1.4 0 1 0 0 2.8a1.4 1.4 0 1 0 0-2.8',
  tight: 'M2 16h20M4 21V9M20 21V9M12 4.2a1.6 1.6 0 1 0 0 .02M12 7v5M7.5 8.5L12 9.5l4.5-1M12 12l-1.6 4M12 12l1.8 4',
  faraway: 'M2 17h20M6 17a6 6 0 0 1 12 0M12 4v3.5M4.5 8l2 2.2M19.5 8l-2 2.2M7 21h10',
  komodo: 'M12 3v10M12 13c0 4-2 5-5 8M12 13c0 4 2 5 5 8M7 5c1.5-2 8.5-2 10 0',
  mizumi: 'M12 9a3.4 1.5 0 1 0 0 3a3.4 1.5 0 1 0 0-3M12 6.2a7 4.2 0 1 0 0 8.4a7 4.2 0 1 0 0-8.4M12 3.6a10.4 7 0 1 0 0 13.8a10.4 7 0 1 0 0-13.8',
};
/** How each writes its name: font, letter spacing in ems, upper or lower case. */
export const LETTERS: Record<BrandId, { font: string; space: number; as: (s: string) => string }> = {
  tailor: { font: 'italic 700 {}px Barlow, sans-serif', space: -0.01, as: (s) => s }, pong: { font: '700 {}px "Barlow Semi Condensed", Barlow, sans-serif', space: 0.16, as: (s) => s },
  tight: { font: '600 {}px Caveat, cursive', space: 0, as: (s) => s }, faraway: { font: '400 {}px Marcellus, serif', space: 0.03, as: (s) => s },
  komodo: { font: '700 {}px Barlow, sans-serif', space: 0.22, as: (s) => s.toLowerCase() }, mizumi: { font: '500 {}px Barlow, sans-serif', space: 0.34, as: (s) => s.toUpperCase() },
};

const W = 384, H = 192, COLS = BRANDS.length, PARTS = ['sole', 'crown', 'cavity', 'putter'] as const, PALE = '#e9ebee';
export type Part = (typeof PARTS)[number];
const ROWS = PARTS.length * 2;
let sheet: { canvas: HTMLCanvasElement; texture: THREE.CanvasTexture } | null = null;
const cell = (m: Model, part: Part) => ({ x: BRANDS.findIndex((b) => b.id === m.brand), y: PARTS.indexOf(part) * 2 + (m.cut === 'max' ? 0 : 1) });
/** Where on the shared sheet a model's part is drawn: u and v of its corner and its size. */
export function cellOf(m: Model, part: Part): { u: number; v: number; w: number; h: number } { const c = cell(m, part); return { u: c.x / COLS, v: 1 - (c.y + 1) / ROWS, w: 1 / COLS, h: 1 / ROWS }; }

export function writeName(g: CanvasRenderingContext2D, brand: BrandId, text: string, x: number, y: number, size: number, colour: string, wide: number): void {
  const l = LETTERS[brand], t = l.as(text); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = colour; let s = size;
  for (;;) { g.font = l.font.replace('{}', String(s)); const c = [...t], gap = l.space * s, w = c.reduce((n, k) => n + g.measureText(k).width + gap, -gap); if (w <= wide || s < 12) { if (!l.space) g.fillText(t, x, y, wide); else { g.textAlign = 'left'; let at = x - w / 2; for (const k of c) { g.fillText(k, at, y); at += g.measureText(k).width + gap; } } return; } s -= 2; }
}
export function emblem(g: CanvasRenderingContext2D, brand: BrandId, x: number, y: number, size: number, colour: string): void { g.save(); g.translate(x - size / 2, y - size / 2); g.scale(size / 24, size / 24); g.strokeStyle = colour; g.lineWidth = 1.9; g.lineCap = g.lineJoin = 'round'; g.stroke(new Path2D(EMBLEM[brand])); g.restore(); }

/** The top of a wood: the face along the upper edge, the tail at the bottom, heel at the left. */
function crown(g: CanvasRenderingContext2D, id: BrandId, accent: string, body: string, max: boolean): void {
  const arc = (x: number, y: number, r: number, a = 0, b = Math.PI) => { g.beginPath(); g.ellipse(x, y, r, r, 0, a, b); g.stroke(); };
  if (id === 'tailor') { // a pale band behind the face, then carbon weave
    g.fillStyle = 'rgba(255,255,255,.035)'; for (let i = 0; i < 48; i++) for (let j = 0; j < 24; j++) if ((i + j) % 2) g.fillRect(i * 8, j * 8, 8, 8); g.fillStyle = PALE; g.fillRect(0, 0, W, 34); g.fillStyle = accent; g.fillRect(0, 34, W, max ? 5 : 2.5);
  } else if (id === 'pong') { g.strokeStyle = accent; g.lineJoin = 'miter'; for (const [y, w, o] of [[118, 6, 1], [138, 3, 0.7], [154, 2, 0.45]]) { g.globalAlpha = o; g.lineWidth = max ? w : w * 0.6; g.beginPath(); g.moveTo(20, y - 92); g.lineTo(W / 2 - 66, y - 26); g.lineTo(W / 2, y + 22); g.lineTo(W / 2 + 66, y - 26); g.lineTo(W - 20, y - 92); g.stroke(); } g.globalAlpha = 1;
  } else if (id === 'tight') { g.strokeStyle = 'rgba(233,235,238,.55)'; g.lineWidth = 1.6; arc(W / 2, 0, 176); if (max) { g.strokeStyle = accent; g.lineWidth = 3; arc(W / 2, 0, 167, 1.25, 1.9); }
  } else if (id === 'faraway') { const f = g.createRadialGradient(W / 2, 0, 30, W / 2, 0, 200); f.addColorStop(0, body); f.addColorStop(0.7, '#2a5688'); f.addColorStop(1, '#1b3a62'); g.fillStyle = f; g.fillRect(0, 0, W, H); g.strokeStyle = accent; g.lineWidth = max ? 13 : 6; arc(W / 2, 0, 183); g.lineWidth = 1.5; arc(W / 2, 0, 166);
  } else if (id === 'komodo') { g.fillStyle = accent; g.strokeStyle = body; g.lineWidth = 2.5; for (let j = 9; j >= 0; j--) for (let i = -1; i < 17; i++) { const x = i * 24 + (j % 2) * 12, y = 14 + j * 17, from = Math.abs(x - W / 2) / (W / 2); if (from < (max ? 0.42 : 0.6)) continue; g.globalAlpha = Math.min(0.95, 0.2 + (from - 0.4) * 1.5); g.beginPath(); g.moveTo(x - 12, y); g.quadraticCurveTo(x - 11, y + 15, x, y + 23); g.quadraticCurveTo(x + 11, y + 15, x + 12, y); g.closePath(); g.fill(); g.stroke(); } g.globalAlpha = 1;
  } else { const f = g.createLinearGradient(0, 0, 0, H); f.addColorStop(0, body); f.addColorStop(0.55, '#2f639c'); f.addColorStop(max ? 0.8 : 0.92, '#cfd8e2'); f.addColorStop(1, '#e9edf1'); g.fillStyle = f; g.fillRect(0, 0, W, H); g.strokeStyle = 'rgba(233,240,246,.5)'; g.lineWidth = 2; for (const r of [40, 62, 86]) arc(W / 2, H + 14, r, Math.PI, 2 * Math.PI); }
}
function draw(): void {
  const g = sheet!.canvas.getContext('2d')!; g.clearRect(0, 0, g.canvas.width, g.canvas.height);
  for (const b of BRANDS) for (const cut of ['max', 'tour'] as const) for (const part of PARTS) {
    const c = cell({ brand: b.id, cut } as Model, part), line = b.line.toUpperCase(), max = cut === 'max'; g.save(); g.beginPath(); g.rect(c.x * W, c.y * H, W, H); g.clip(); g.translate(c.x * W, c.y * H); g.lineCap = 'round';
    if (part === 'sole') {
      // Seen from underneath with the tail up: a sweep either side in the maker's colour, the name across the middle.
      g.strokeStyle = b.accent; g.lineWidth = 5; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(W / 2 + k * (max ? 60 : 96), 26); g.quadraticCurveTo(W / 2 + k * 144, 70, W / 2 + k * 158, 156); g.stroke(); }
      writeName(g, b.id, b.name, W / 2, 120, 56, PALE, 246); writeName(g, b.id, line, W / 2, 74, 32, b.accent, 190);
    } else if (part === 'crown') { crown(g, b.id, b.accent, b.body, max); g.fillStyle = PALE; g.beginPath(); if (max) { g.moveTo(W / 2 - 12, b.id === 'tailor' ? 46 : 20); g.lineTo(W / 2 + 12, b.id === 'tailor' ? 46 : 20); g.lineTo(W / 2, b.id === 'tailor' ? 66 : 42); } else g.roundRect(W / 2 - 2.5, b.id === 'tailor' ? 44 : 16, 5, 30, 2); g.fill();
    } else if (part === 'cavity') {
      const dark = b.id === 'faraway' || b.id === 'mizumi' ? b.body : '#15171a';
      if (max) { g.fillStyle = dark; g.beginPath(); g.moveTo(30, 100); g.lineTo(330, 24); g.quadraticCurveTo(366, 22, 364, 60); g.lineTo(356, 128); g.lineTo(44, 146); g.quadraticCurveTo(22, 142, 30, 100); g.fill(); g.fillStyle = b.accent; g.beginPath(); g.moveTo(262, 134); g.lineTo(300, 88); g.lineTo(326, 82); g.lineTo(306, 131); g.fill(); writeName(g, b.id, b.name, 160, 116, 44, PALE, 190); }
      else { writeName(g, b.id, b.name, 196, 122, 48, '#1b1d21', 236); g.fillStyle = b.accent; g.fillRect(142, 154, 108, 5); }
    } else {
      // Sight lines on a mallet, a badge on the back of a blade.
      if (max) { g.strokeStyle = PALE; g.lineWidth = 8; for (const x of [W / 2 - 62, W / 2 + 62]) { g.beginPath(); g.moveTo(x, 14); g.lineTo(x, 104); g.stroke(); } if (b.id !== 'faraway') emblem(g, b.id, W / 2, 60, 66, b.accent); }
      else { emblem(g, b.id, 74, 96, 74, b.accent); writeName(g, b.id, b.name, 230, 98, 60, '#1b1d21', 240); }
    }
    g.restore();
  }
  sheet!.texture.needsUpdate = true;
}
let paint: THREE.MeshStandardMaterial | null = null;
/** One material for every badge on every club. */
export function badges(): THREE.MeshStandardMaterial {
  if (paint) return paint; const canvas = document.createElement('canvas'); canvas.width = W * COLS; canvas.height = H * ROWS; const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8; sheet = { canvas, texture };
  paint = new THREE.MeshStandardMaterial({ map: texture, transparent: true, roughness: 0.42, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false });
  draw(); void Promise.all(Object.values(LETTERS).map((l) => document.fonts.load(l.font.replace('{}', '40')))).then(draw, () => undefined); return paint;
}
export const accentOf = (m: Model): string => brandOf(m.brand).accent;

const ray = new THREE.Raycaster(), side = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
/**
 * A sheet of `nx` by `ny` squares laid on a surface: from `at`, `across` and `up` span it, and it is pressed along `into` until it touches.
 * Squares that miss are left out. With a `slope` it is a stiff plate that bridges steps, dropping no more than that from one square to the next.
 */
export function lay(on: THREE.BufferGeometry[], at: THREE.Vector3, across: THREE.Vector3, up: THREE.Vector3, into: THREE.Vector3, where: { u: number; v: number; w: number; h: number }, nx = 20, ny = 12, lift = 0.0004, slope = Infinity): THREE.BufferGeometry {
  const meshes = on.map((g) => new THREE.Mesh(g, side)), pos: number[] = [], uv: number[] = [], idx: number[] = [], hit: boolean[] = [], p = new THREE.Vector3(), dir = into.clone().normalize();
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const a = i / nx, b = j / ny; p.copy(at).addScaledVector(across, a - 0.5).addScaledVector(up, b - 0.5).addScaledVector(dir, -0.2); ray.set(p, dir); const h = ray.intersectObjects(meshes, false)[0]; hit.push(!!h); if (h) p.copy(h.point).addScaledVector(dir, -lift); pos.push(p.x, p.y, p.z); uv.push(where.u + a * where.w, where.v + b * where.h);
  }
  if (slope < Infinity) {
    const deep = hit.map((h, i) => (h ? pos[i * 3] * dir.x + pos[i * 3 + 1] * dir.y + pos[i * 3 + 2] * dir.z : Infinity)), was = [...deep];
    for (const back of [0, 1]) for (let q = 0; q < deep.length; q++) { const k = back ? deep.length - 1 - q : q, o = back ? k + nx + 1 : k - nx - 1; if (o >= 0 && o < deep.length) deep[k] = Math.min(deep[k], deep[o] + slope); }
    deep.forEach((v, i) => { if (hit[i]) { const d = v - was[i]; pos[i * 3] += dir.x * d; pos[i * 3 + 1] += dir.y * d; pos[i * 3 + 2] += dir.z * d; } });
  }
  const n = nx + 1, way = new THREE.Vector3().crossVectors(across, up).dot(dir) < 0; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = [j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i]; if (!q.every((k) => hit[k])) continue; const f = way ? q : [q[0], q[3], q[2], q[1]]; idx.push(f[0], f[1], f[2], f[0], f[2], f[3]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
