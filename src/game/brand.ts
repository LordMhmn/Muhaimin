/** The brands' lettering and emblems, for the clubs themselves and for the shop. */
import * as THREE from 'three';
import { brandOf, type BrandId, type Model } from '../../shared/gear';
import type { MakerId } from '../../shared/stuff';

/** Drawn in a 24 by 24 box, stroked. A tailor's button, a bat and ball, a tightrope, the sun going down, a forked tongue, a ripple. */
export const EMBLEM: Record<MakerId, string> = {
  tailor: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M9 9h.01M15 9h.01M9 15h.01M15 15h.01M9 9l6 6M15 9l-6 6',
  pong: 'M9.5 3.5a6 6 0 1 0 0 12a6 6 0 1 0 0-12M13.5 14l5.5 6.5M19.5 5.5a1.4 1.4 0 1 0 0 2.8a1.4 1.4 0 1 0 0-2.8',
  tight: 'M2 16h20M4 21V9M20 21V9M12 4.2a1.6 1.6 0 1 0 0 .02M12 7v5M7.5 8.5L12 9.5l4.5-1M12 12l-1.6 4M12 12l1.8 4',
  faraway: 'M2 17h20M6 17a6 6 0 0 1 12 0M12 4v3.5M4.5 8l2 2.2M19.5 8l-2 2.2M7 21h10',
  komodo: 'M12 3v10M12 13c0 4-2 5-5 8M12 13c0 4 2 5 5 8M7 5c1.5-2 8.5-2 10 0',
  mizumi: 'M12 9a3.4 1.5 0 1 0 0 3a3.4 1.5 0 1 0 0-3M12 6.2a7 4.2 0 1 0 0 8.4a7 4.2 0 1 0 0-8.4M12 3.6a10.4 7 0 1 0 0 13.8a10.4 7 0 1 0 0-13.8',
  wilsown: 'M4 3.5h16v8.5c0 5-4.6 7.4-8 8.8c-3.4-1.4-8-3.8-8-8.8zM7.4 8l2.2 6.6L12 9.4l2.4 5.2L16.600 8', tacomo: 'M3 18.500a9 9 0 0 1 18 0zM5.600 12.300c.2-2.200 1.700-2.400 2.800-3.500c1 1 2.400.3 3.300-1c1 1.300 2.300 1.900 3.500 1c.5 1.400 2.300 1.600 3 3.500',
  cleave: 'M3.500 4.500h12v9h-12zM15.500 6.500h5.500M4 20.500c1-1.500 1-3 1-3M9 20.500c0-1.500 1-3 1-3M14.500 20.500c0-1.500-1-3-1-3M19.500 20.500c0-1.500 1-3 1-3', shrixon: 'M12 2.500l2.500 6.600l7 .3l-5.500 4.300l1.900 6.800L12 16.600l-5.900 3.900L8 13.700L2.500 9.400l7-.3z',
  pxxl: 'M12 2.500l8.200 4.700v9.600L12 21.500l-8.200-4.700V7.200zM8.500 8l7 8M15.500 8l-7 8', hohma: 'M12 20.500L2.800 9.500a13 13 0 0 1 18.400 0zM12 20.500V5.700M12 20.500L7 6.900M12 20.500l5-13.600',
  owner: 'M12.300 21c.5-5 .3-8-.5-11M11.800 10c-3-2.600-6-2-8 .2M11.800 10C9.700 6.600 6.900 5.600 4.700 6.600M11.800 10c.1-3.600 2-5.600 4.600-5.900M11.800 10c2.800-2.200 5.800-1.700 7.800.8M8.300 21h8',
  malbun: 'M3 12a9 7.500 0 0 1 18 0zM2.500 15.500h19M4 18.500c.5 2.200 15.500 2.200 16 0M9 8.300h.01M15 8.300h.01M10.200 9.600c1 1 2.600 1 3.600 0', jfour: 'M12 2.500a9.500 9.500 0 1 0 0 19a9.500 9.500 0 1 0 0-19M14 17.500V6.500L7.500 14h9.500',
  gudgud: 'M10.500 8.300a4 4 0 1 0 0 5.400v-2.200H7.800M21 8.300a4 4 0 1 0 0 5.400v-2.200h-2.700M4.500 18.500c4.500 2.800 10.500 2.800 15 0', manner: 'M4 9h13v4.500a6.500 6 0 0 1-13 0zM17 10.500h1.500a2.200 2.200 0 0 1 0 4.400H16.500M3.500 21.500h14M8.500 3c-1.200 1.300 1.200 2.200 0 3.600M12.500 3c-1.200 1.300 1.200 2.200 0 3.600',
  greysome: 'M4 2.500l4 4.500h8l4-4.500v9.500l-8 9.500l-8-9.500zM8 11.500l2.300 1.400M16 11.500l-2.300 1.400M10.500 17.500h3', eastslice: 'M3 6.500c5.500-4 12.500-4 18 0L12 21.500zM4.800 9.400c4.700-3 9.700-3 14.400 0M10 12.300h.01M14 13h.01M12 16.300h.01',
  vassal: 'M2.500 14.500h19l-3.500 6H6zM12 14.500V3l6.500 8.500H12M9.500 5.500L5 11.500h4.500z', ghosted: 'M5 20.500V11a7 7 0 0 1 14 0v9.500l-2.400-2.100l-2.300 2.100L12 18.400l-2.300 2.100l-2.300-2.100zM9.500 11h.01M14.500 11h.01',
};
/** How each writes its name: font, letter spacing in ems, upper or lower case. */
export const LETTERS: Record<MakerId, { font: string; space: number; as: (s: string) => string }> = {
  tailor: { font: 'italic 700 {}px Barlow, sans-serif', space: -0.01, as: (s) => s }, pong: { font: '700 {}px "Barlow Semi Condensed", Barlow, sans-serif', space: 0.16, as: (s) => s },
  tight: { font: '600 {}px Caveat, cursive', space: 0, as: (s) => s }, faraway: { font: '400 {}px Marcellus, serif', space: 0.03, as: (s) => s },
  komodo: { font: '700 {}px Barlow, sans-serif', space: 0.22, as: (s) => s.toLowerCase() }, mizumi: { font: '500 {}px Barlow, sans-serif', space: 0.34, as: (s) => s.toUpperCase() },
  wilsown: { font: 'italic 700 {}px "Barlow Semi Condensed", Barlow, sans-serif', space: 0.02, as: (s) => s }, tacomo: { font: '600 {}px Barlow, sans-serif', space: 0.08, as: (s) => s.toLowerCase() }, cleave: { font: 'italic 700 {}px Barlow, sans-serif', space: 0.04, as: (s) => s.toUpperCase() },
  shrixon: { font: '700 {}px Barlow, sans-serif', space: 0.1, as: (s) => s.toUpperCase() }, pxxl: { font: '700 {}px "Barlow Semi Condensed", Barlow, sans-serif', space: 0.3, as: (s) => s }, hohma: { font: '400 {}px Marcellus, serif', space: 0.2, as: (s) => s.toUpperCase() }, owner: { font: '400 {}px Marcellus, serif', space: 0.12, as: (s) => s },
  malbun: { font: '700 {}px Barlow, sans-serif', space: 0, as: (s) => s.toLowerCase() }, jfour: { font: '700 {}px "Barlow Semi Condensed", Barlow, sans-serif', space: 0.06, as: (s) => s }, gudgud: { font: 'italic 700 {}px "Barlow Semi Condensed", Barlow, sans-serif', space: 0, as: (s) => s }, manner: { font: '400 {}px Marcellus, serif', space: 0.08, as: (s) => s.toUpperCase() },
  greysome: { font: '500 {}px Barlow, sans-serif', space: 0.26, as: (s) => s.toUpperCase() }, eastslice: { font: '600 {}px Caveat, cursive', space: 0, as: (s) => s }, vassal: { font: '600 {}px Barlow, sans-serif', space: 0.2, as: (s) => s.toUpperCase() }, ghosted: { font: '700 {}px Barlow, sans-serif', space: 0.12, as: (s) => s.toLowerCase() },
};

const W = 384, COLS = 2, PARTS = ['sole', 'crown', 'cavity', 'putter'] as const, PALE = '#e9ebee';
export type Part = (typeof PARTS)[number];
/** Crown and sole have square cells, true to scale: as wide as the head, the face along one edge, however short the head is. The others are twice as wide as high. */
const HIGH: Record<Part, number> = { sole: 384, crown: 384, cavity: 192, putter: 192 }, TALL = 1152;
const cell = (m: { cut: Model['cut'] }, part: Part) => { let y = 0; for (const p of PARTS) { if (p === part) break; y += HIGH[p]; } return { x: m.cut === 'max' ? 0 : W, y, h: HIGH[part] }; };
/** Every brand has a sheet of its own, drawn when its first club is made. Where on it a model's part is drawn: u and v of its corner and its size. */
export function cellOf(m: Model, part: Part): { u: number; v: number; w: number; h: number } { const c = cell(m, part); return { u: c.x / (W * COLS), v: 1 - (c.y + c.h) / TALL, w: 1 / COLS, h: c.h / TALL }; }

export function writeName(g: CanvasRenderingContext2D, brand: MakerId, text: string, x: number, y: number, size: number, colour: string, wide: number): void {
  const l = LETTERS[brand], t = l.as(text); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = colour; let s = size;
  for (;;) { g.font = l.font.replace('{}', String(s)); const c = [...t], gap = l.space * s, w = c.reduce((n, k) => n + g.measureText(k).width + gap, -gap); if (w <= wide || s < 12) { if (!l.space) g.fillText(t, x, y, wide); else { g.textAlign = 'left'; let at = x - w / 2; for (const k of c) { g.fillText(k, at, y); at += g.measureText(k).width + gap; } } return; } s -= 2; }
}
export function emblem(g: CanvasRenderingContext2D, brand: MakerId, x: number, y: number, size: number, colour: string): void { g.save(); g.translate(x - size / 2, y - size / 2); g.scale(size / 24, size / 24); g.strokeStyle = colour; g.lineWidth = 1.9; g.lineCap = g.lineJoin = 'round'; g.stroke(new Path2D(EMBLEM[brand])); g.restore(); }

/** The top of a wood: the face along the upper edge, heel at the left. Where the tail ends depends on the club. */
function crown(g: CanvasRenderingContext2D, id: BrandId, accent: string, body: string, max: boolean): void {
  if (id === 'tailor') { // a pale band behind the face, then carbon weave
    g.fillStyle = 'rgba(255,255,255,.03)'; for (let i = 0; i < 64; i++) for (let j = 0; j < 64; j++) if ((i + j) % 2) g.fillRect(i * 6, j * 6, 6, 6); g.fillStyle = PALE; g.fillRect(0, 0, W, max ? 78 : 48); g.fillStyle = accent; g.fillRect(0, max ? 78 : 48, W, 5);
  } else if (id === 'pong') { g.strokeStyle = accent; g.lineJoin = 'miter'; g.lineWidth = max ? 7 : 4; g.beginPath(); g.moveTo(-10, 40); g.lineTo(W / 2 - 78, 72); g.lineTo(W / 2, 118); g.lineTo(W / 2 + 78, 72); g.lineTo(W + 10, 40); g.stroke();
  } else if (id === 'tight') { g.strokeStyle = 'rgba(233,235,238,.4)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, 44); g.lineTo(W, 44); g.stroke(); if (max) { g.strokeStyle = accent; g.lineWidth = 3; g.beginPath(); g.moveTo(W / 2 - 40, 44); g.lineTo(W / 2 + 40, 44); g.stroke(); }
  } else if (id === 'faraway') { const f = g.createRadialGradient(W / 2, 30, 20, W / 2, 30, 300); f.addColorStop(0, '#0d2038'); f.addColorStop(1, '#2c5c92'); g.fillStyle = f; g.fillRect(0, 0, W, W);
  } else if (id === 'komodo') { g.fillStyle = accent; for (let j = 0; j < 24; j++) for (let i = -1; i < 17; i++) { const x = i * 24 + (j % 2) * 12, y = 8 + j * 17, from = Math.abs(x - W / 2) / (W / 2), o = (from - (max ? 0.35 : 0.55)) * 0.9; if (o <= 0) continue; g.globalAlpha = Math.min(0.6, o); g.beginPath(); g.moveTo(x - 10.5, y); g.quadraticCurveTo(x - 10, y + 13, x, y + 20); g.quadraticCurveTo(x + 10, y + 13, x + 10.5, y); g.closePath(); g.fill(); } g.globalAlpha = 1;
  } else if (id === 'wilsown') { g.fillStyle = accent; g.globalAlpha = 0.9; g.fillRect(0, 40, W, max ? 6 : 3); if (max) g.fillRect(0, 52, W, 2); g.globalAlpha = 0.1; for (let i = -W; i < W; i += 14) { g.beginPath(); g.moveTo(i, 60); g.lineTo(i + W, 60 + W); g.lineTo(i + W + 3, 60 + W); g.lineTo(i + 3, 60); g.fill(); } g.globalAlpha = 1;
  } else if (id === 'tacomo') { g.fillStyle = accent; g.beginPath(); g.moveTo(0, 0); g.lineTo(W, 0); g.lineTo(W, 34); g.quadraticCurveTo(W / 2, max ? 96 : 62, 0, 34); g.fill();
  } else if (id === 'cleave') { g.strokeStyle = accent; g.lineCap = 'butt'; for (const k of [-1, 1]) for (let i = 0; i < (max ? 4 : 2); i++) { g.globalAlpha = 1 - i * 0.24; g.lineWidth = 9 - i * 2; g.beginPath(); g.moveTo(W / 2 + k * (118 + i * 20), 0); g.lineTo(W / 2 + k * (78 + i * 24), 300); g.stroke(); } g.globalAlpha = 1; g.lineCap = 'round';
  } else if (id === 'shrixon') { const f = g.createLinearGradient(0, 0, 0, W); f.addColorStop(0, '#0a2826'); f.addColorStop(1, max ? '#1c7467' : '#154e48'); g.fillStyle = f; g.fillRect(0, 0, W, W); g.strokeStyle = accent; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 26); g.lineTo(W * 0.34, 26); g.lineTo(W / 2, max ? 70 : 52); g.lineTo(W * 0.66, 26); g.lineTo(W, 26); g.stroke();
  } else if (id === 'pxxl') { g.strokeStyle = accent; g.lineWidth = 2; const s = 21; for (let j = 0; j < 14; j++) for (let i = 0; i < 12; i++) { const x = i * s * 1.732 + (j % 2) * s * 0.866, y = j * s * 1.5 + 12, far = Math.abs(x - W / 2) / (W / 2); g.globalAlpha = Math.max(0, far - (max ? 0.25 : 0.5)) * 0.6; g.beginPath(); for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + Math.PI / 6; g.lineTo(x + Math.cos(a) * s * 0.92, y + Math.sin(a) * s * 0.92); } g.closePath(); g.stroke(); } g.globalAlpha = 1;
  } else if (id === 'hohma') { let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; g.fillStyle = accent; for (let i = 0; i < 900; i++) { const y = r() ** 2 * W * (max ? 0.95 : 0.6), x = r() * W, k = 0.8 + r() * 3.2; g.globalAlpha = 0.25 + r() * 0.7; g.save(); g.translate(x, y); g.rotate(r() * 3); g.fillRect(-k / 2, -k / 3, k, k * 0.66); g.restore(); } g.globalAlpha = 1; g.fillRect(0, 0, W, max ? 22 : 12);
  } else if (id === 'owner') { const f = g.createRadialGradient(W / 2, 40, 10, W / 2, 40, 320); f.addColorStop(0, '#1b5a45'); f.addColorStop(1, '#0a251c'); g.fillStyle = f; g.fillRect(0, 0, W, W); g.fillStyle = accent; g.fillRect(0, 26, W, 3); g.save(); g.globalAlpha = 0.9; emblem(g, id, W / 2, 150, 92, accent); g.restore();
  } else { const f = g.createLinearGradient(0, 0, W, W * 0.5); f.addColorStop(0, body); f.addColorStop(1, max ? '#3f7fc0' : '#2a5a92'); g.fillStyle = f; g.fillRect(0, 0, W, W); }
}
function draw(id: BrandId, canvas: HTMLCanvasElement): void {
  const g = canvas.getContext('2d')!, b = brandOf(id), light = parseInt(b.body.slice(1, 3), 16) > 160, PALE = light ? '#1d2422' : '#e9ebee'; g.clearRect(0, 0, g.canvas.width, g.canvas.height);
  for (const cut of ['max', 'tour'] as const) for (const part of PARTS) {
    const c = cell({ cut }, part), line = b.line.toUpperCase(), max = cut === 'max'; g.save(); g.beginPath(); g.rect(c.x, c.y, W, c.h); g.clip(); g.translate(c.x, c.y); g.lineCap = 'round';
    if (part === 'sole') {
      // Seen from underneath with the tail up, the face along the bottom: the name across the middle, the line under it.
      if (b.id === 'faraway' || b.id === 'mizumi') { const f = g.createLinearGradient(0, W, 0, 0); f.addColorStop(0, '#0f1a29'); f.addColorStop(1, b.id === 'mizumi' ? '#2f639c' : '#1b3a62'); g.fillStyle = f; g.fillRect(0, 0, W, W); }
      writeName(g, b.id, b.name, W / 2, W - 124, 66, PALE, 262); writeName(g, b.id, `${line}${max ? ' MAX' : ''}`, W / 2, W - 74, 27, b.accent, 210);
      g.strokeStyle = b.accent; g.lineWidth = 3; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(W / 2 + k * 170, W - 70); g.quadraticCurveTo(W / 2 + k * 168, W - 170, W / 2 + k * 128, W - 240); g.stroke(); }
    } else if (part === 'crown') { crown(g, b.id, b.accent, b.body, max); g.fillStyle = b.id === 'tailor' ? '#17191d' : PALE; const y = b.id === 'tight' ? 50 : b.id === 'tailor' ? 44 : 34; g.beginPath(); if (max) { g.moveTo(W / 2 - 9, y); g.lineTo(W / 2 + 9, y); g.lineTo(W / 2, y + 15); } else g.roundRect(W / 2 - 1.5, y, 3, 18, 1.5); g.fill();
    } else if (part === 'cavity') {
      // On the floor of the cavity, or along the weight behind a blade.
      writeName(g, b.id, b.name, W / 2, max ? 84 : 92, max ? 74 : 70, max && b.id !== 'tight' ? '#e9ebee' : '#17191d', 340); g.fillStyle = b.accent; if (max) { writeName(g, b.id, line, W / 2, 142, 34, b.accent, 250); } else g.fillRect(W / 2 - 46, 140, 92, 7);
    } else {
      // Sight lines on a mallet, a badge on the back of a blade.
      if (max) { g.strokeStyle = PALE; g.lineWidth = 8; for (const x of [W / 2 - 62, W / 2 + 62]) { g.beginPath(); g.moveTo(x, 14); g.lineTo(x, 104); g.stroke(); } if (b.id !== 'faraway') emblem(g, b.id, W / 2, 60, 66, b.accent); }
      else { emblem(g, b.id, 74, 96, 74, b.accent); writeName(g, b.id, b.name, 230, 98, 60, '#1b1d21', 240); }
    }
    g.restore();
  }
}
const paints = new Map<BrandId, THREE.MeshStandardMaterial>();
/** One material for every badge on this brand's clubs. */
export function badges(id: BrandId): THREE.MeshStandardMaterial {
  const had = paints.get(id); if (had) return had; const canvas = document.createElement('canvas'); canvas.width = W * COLS; canvas.height = TALL; const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  const paint = new THREE.MeshStandardMaterial({ map: texture, transparent: true, roughness: 0.42, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false }); paints.set(id, paint);
  const again = () => { draw(id, canvas); texture.needsUpdate = true; }; again(); void Promise.all(Object.values(LETTERS).map((l) => document.fonts.load(l.font.replace('{}', '40')))).then(again, () => undefined); return paint;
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
