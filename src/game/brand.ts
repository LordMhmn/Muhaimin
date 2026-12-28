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

const W = 384, COLS = BRANDS.length, PARTS = ['sole', 'crown', 'cavity', 'putter'] as const, PALE = '#e9ebee';
export type Part = (typeof PARTS)[number];
/** Crown and sole have square cells, true to scale: as wide as the head, the face along one edge, however short the head is. The others are twice as wide as high. */
const HIGH: Record<Part, number> = { sole: 384, crown: 384, cavity: 192, putter: 192 }, TALL = 2304;
let sheet: { canvas: HTMLCanvasElement; texture: THREE.CanvasTexture } | null = null;
const cell = (m: Model, part: Part) => { let y = m.cut === 'max' ? 0 : HIGH[part]; for (const p of PARTS) { if (p === part) break; y += HIGH[p] * 2; } return { x: BRANDS.findIndex((b) => b.id === m.brand) * W, y, h: HIGH[part] }; };
/** Where on the shared sheet a model's part is drawn: u and v of its corner and its size. */
export function cellOf(m: Model, part: Part): { u: number; v: number; w: number; h: number } { const c = cell(m, part); return { u: c.x / (W * COLS), v: 1 - (c.y + c.h) / TALL, w: 1 / COLS, h: c.h / TALL }; }

export function writeName(g: CanvasRenderingContext2D, brand: BrandId, text: string, x: number, y: number, size: number, colour: string, wide: number): void {
  const l = LETTERS[brand], t = l.as(text); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = colour; let s = size;
  for (;;) { g.font = l.font.replace('{}', String(s)); const c = [...t], gap = l.space * s, w = c.reduce((n, k) => n + g.measureText(k).width + gap, -gap); if (w <= wide || s < 12) { if (!l.space) g.fillText(t, x, y, wide); else { g.textAlign = 'left'; let at = x - w / 2; for (const k of c) { g.fillText(k, at, y); at += g.measureText(k).width + gap; } } return; } s -= 2; }
}
export function emblem(g: CanvasRenderingContext2D, brand: BrandId, x: number, y: number, size: number, colour: string): void { g.save(); g.translate(x - size / 2, y - size / 2); g.scale(size / 24, size / 24); g.strokeStyle = colour; g.lineWidth = 1.9; g.lineCap = g.lineJoin = 'round'; g.stroke(new Path2D(EMBLEM[brand])); g.restore(); }

/** The top of a wood: the face along the upper edge, heel at the left. Where the tail ends depends on the club. */
function crown(g: CanvasRenderingContext2D, id: BrandId, accent: string, body: string, max: boolean): void {
  if (id === 'tailor') { // a pale band behind the face, then carbon weave
    g.fillStyle = 'rgba(255,255,255,.03)'; for (let i = 0; i < 64; i++) for (let j = 0; j < 64; j++) if ((i + j) % 2) g.fillRect(i * 6, j * 6, 6, 6); g.fillStyle = PALE; g.fillRect(0, 0, W, max ? 78 : 48); g.fillStyle = accent; g.fillRect(0, max ? 78 : 48, W, 5);
  } else if (id === 'pong') { g.strokeStyle = accent; g.lineJoin = 'miter'; g.lineWidth = max ? 7 : 4; g.beginPath(); g.moveTo(-10, 40); g.lineTo(W / 2 - 78, 72); g.lineTo(W / 2, 118); g.lineTo(W / 2 + 78, 72); g.lineTo(W + 10, 40); g.stroke();
  } else if (id === 'tight') { g.strokeStyle = 'rgba(233,235,238,.4)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, 44); g.lineTo(W, 44); g.stroke(); if (max) { g.strokeStyle = accent; g.lineWidth = 3; g.beginPath(); g.moveTo(W / 2 - 40, 44); g.lineTo(W / 2 + 40, 44); g.stroke(); }
  } else if (id === 'faraway') { const f = g.createRadialGradient(W / 2, 30, 20, W / 2, 30, 300); f.addColorStop(0, '#0d2038'); f.addColorStop(1, '#2c5c92'); g.fillStyle = f; g.fillRect(0, 0, W, W);
  } else if (id === 'komodo') { g.fillStyle = accent; for (let j = 0; j < 24; j++) for (let i = -1; i < 17; i++) { const x = i * 24 + (j % 2) * 12, y = 8 + j * 17, from = Math.abs(x - W / 2) / (W / 2), o = (from - (max ? 0.35 : 0.55)) * 0.9; if (o <= 0) continue; g.globalAlpha = Math.min(0.6, o); g.beginPath(); g.moveTo(x - 10.5, y); g.quadraticCurveTo(x - 10, y + 13, x, y + 20); g.quadraticCurveTo(x + 10, y + 13, x + 10.5, y); g.closePath(); g.fill(); } g.globalAlpha = 1;
  } else { const f = g.createLinearGradient(0, 0, W, W * 0.5); f.addColorStop(0, body); f.addColorStop(1, max ? '#3f7fc0' : '#2a5a92'); g.fillStyle = f; g.fillRect(0, 0, W, W); }
}
function draw(): void {
  const g = sheet!.canvas.getContext('2d')!; g.clearRect(0, 0, g.canvas.width, g.canvas.height);
  for (const b of BRANDS) for (const cut of ['max', 'tour'] as const) for (const part of PARTS) {
    const c = cell({ brand: b.id, cut } as Model, part), line = b.line.toUpperCase(), max = cut === 'max'; g.save(); g.beginPath(); g.rect(c.x, c.y, W, c.h); g.clip(); g.translate(c.x, c.y); g.lineCap = 'round';
    if (part === 'sole') {
      // Seen from underneath with the tail up, the face along the bottom: the name across the middle, the line under it.
      if (b.id === 'faraway' || b.id === 'mizumi') { const f = g.createLinearGradient(0, W, 0, 0); f.addColorStop(0, '#0f1a29'); f.addColorStop(1, b.id === 'mizumi' ? '#2f639c' : '#1b3a62'); g.fillStyle = f; g.fillRect(0, 0, W, W); }
      writeName(g, b.id, b.name, W / 2, W - 124, 66, PALE, 262); writeName(g, b.id, `${line}${max ? ' MAX' : ''}`, W / 2, W - 74, 27, b.accent, 210);
      g.strokeStyle = b.accent; g.lineWidth = 3; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(W / 2 + k * 170, W - 70); g.quadraticCurveTo(W / 2 + k * 168, W - 170, W / 2 + k * 128, W - 240); g.stroke(); }
    } else if (part === 'crown') { crown(g, b.id, b.accent, b.body, max); g.fillStyle = b.id === 'tailor' ? '#17191d' : PALE; const y = b.id === 'tight' ? 50 : b.id === 'tailor' ? 44 : 34; g.beginPath(); if (max) { g.moveTo(W / 2 - 9, y); g.lineTo(W / 2 + 9, y); g.lineTo(W / 2, y + 15); } else g.roundRect(W / 2 - 1.5, y, 3, 18, 1.5); g.fill();
    } else if (part === 'cavity') {
      // On the floor of the cavity, or along the weight behind a blade.
      writeName(g, b.id, b.name, W / 2, max ? 84 : 92, max ? 74 : 70, max && b.id !== 'tight' ? PALE : '#17191d', 340); g.fillStyle = b.accent; if (max) { writeName(g, b.id, line, W / 2, 142, 34, b.accent, 250); } else g.fillRect(W / 2 - 46, 140, 92, 7);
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
  if (paint) return paint; const canvas = document.createElement('canvas'); canvas.width = W * COLS; canvas.height = TALL; const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8; sheet = { canvas, texture };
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
