/**
 * The rooms of the clubhouse behind the menu: a small reception that looks out on the first hole, the pro shop, and the fitting
 * room with its lockers. Each is one merged mesh, a floor and a few pictures, made the first time somebody walks in.
 * They are seen from one side only, by a camera about 1.35 m up at (-1, 2.7) that looks toward -z.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rng } from '../../../shared/math';
import { BagModel } from '../BagModel';
import { rgb } from '../body';
import { headcover } from '../covers';
import { lounge, soft, mul, GREEN, TEAK, TRIM } from './Clubhouse';
import { STONE, Solids, box, cyl } from './Props';
import { canvas } from './textures';

type V = [number, number, number];
/** The room itself, in metres: its side walls, its back wall and its ceiling. */
const L = -6.6, R = 4.9, B = -3.9, F = 3, TOP = 2.95, W = R - L, MID = (L + R) / 2, D = F - B, ZM = (F + B) / 2;
const CREAM: V = [0.84, 0.76, 0.6], WHITE: V = [0.95, 0.92, 0.84], OAK: V = [0.235, 0.112, 0.05], MAHOGANY: V = [0.23, 0.095, 0.05], DEEP: V = [0.05, 0.13, 0.095], LEATHER: V = [0.24, 0.085, 0.035], WARM = new THREE.Color(1, 0.9, 0.72);

const wood = () => new THREE.MeshStandardMaterial({ color: new THREE.Color(0.66, 0.6, 0.55), vertexColors: true, roughness: 0.62, envMapIntensity: 0.65, side: THREE.DoubleSide });
const texture = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
/** Boards laid in a herringbone, or straight. */
function parquet(base: V, herring: boolean): THREE.CanvasTexture {
  const n = 1024, [c, g] = canvas(n, n), r = rng(herring ? 41 : 11), tone = () => { const k = 0.88 + r() * 0.24; return `rgb(${base.map((v) => Math.round(v * k)).join()})`; };
  const plank = (x: number, y: number, w: number, h: number) => { g.fillStyle = tone(); g.fillRect(x, y, w, h); const long = w > h; for (let i = 0; i < 7; i++) { g.strokeStyle = `rgba(40,18,6,${0.04 + r() * 0.05})`; g.lineWidth = 1 + r(); const q = r(); g.beginPath(); if (long) { g.moveTo(x, y + q * h); g.lineTo(x + w, y + (q + (r() - 0.5) * 0.1) * h); } else { g.moveTo(x + q * w, y); g.lineTo(x + (q + (r() - 0.5) * 0.1) * w, y + h); } g.stroke(); } g.strokeStyle = 'rgba(22,9,3,.55)'; g.lineWidth = 2; g.strokeRect(x, y, w, h); };
  if (herring) { const a = n / 16; for (let j = -4; j < 20; j++) for (let i = -4; i < 3; i++) { plank((j + 8 * i) * a, j * a, 4 * a, a); plank((j + 8 * i + 4) * a, (j - 3) * a, a, 4 * a); } } else { const h = n / 9; for (let j = 0; j < 9; j++) for (let x = -r() * 400; x < n;) { const w = 260 + r() * 300; plank(x, j * h, w, h); x += w; } }
  const t = texture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
/** A woven rug: borders inside borders, and a lattice of small diamonds round a medallion. */
function rugArt(ground: string, edge: string, light: string): THREE.CanvasTexture {
  const w = 1024, h = 640, [c, g] = canvas(w, h); g.fillStyle = edge; g.fillRect(0, 0, w, h); const frame = (d: number, col: string, t: number) => { g.strokeStyle = col; g.lineWidth = t; g.strokeRect(d, d, w - d * 2, h - d * 2); }, gem = (x: number, y: number, a: number, b: number, col: string) => { g.fillStyle = col; g.beginPath(); g.moveTo(x, y - b); g.lineTo(x + a, y); g.lineTo(x, y + b); g.lineTo(x - a, y); g.fill(); };
  g.fillStyle = ground; g.fillRect(92, 92, w - 184, h - 184); frame(14, light, 6); frame(84, light, 7); frame(100, edge, 5);
  for (let x = 64; x < w - 40; x += 40) for (const y of [49, h - 49]) { gem(x, y, 13, 17, light); gem(x, y, 6, 8, ground); } for (let y = 92; y < h - 80; y += 40) for (const x of [49, w - 49]) { gem(x, y, 17, 13, light); gem(x, y, 8, 6, ground); }
  for (let j = 0; j < 9; j++) for (let i = 0; i < 17; i++) { const x = 152 + i * 45, y = 140 + j * 45; if (Math.abs(x - w / 2) / 250 + Math.abs(y - h / 2) / 165 < 1.04) continue; gem(x, y, 8, 10, (i + j) % 2 ? light : edge); }
  for (const [k, col] of [[1, light], [0.94, edge], [0.7, light], [0.65, ground], [0.38, edge], [0.2, light]] as const) gem(w / 2, h / 2, 250 * k, 165 * k, col);
  const p = g.getImageData(0, 0, w, h), r = rng(5); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, k = (y % 4 < 2 ? 0.95 : 1.03) * (0.97 + r() * 0.06); for (let q = 0; q < 3; q++) p.data[i + q] *= k; } g.putImageData(p, 0, 0); return texture(c);
}
/** Small paintings of the course, all in one style: hills, sea, a green and a palm. */
function painting(seed: number): THREE.CanvasTexture {
  const w = 384, h = 288, [c, g] = canvas(w, h), r = rng(seed), sky = g.createLinearGradient(0, 0, 0, h * 0.6), dusk = seed % 2; sky.addColorStop(0, dusk ? '#7d97b8' : '#86b7d6'); sky.addColorStop(1, dusk ? '#f1c9a0' : '#e7efe6'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
  const hill = (y: number, a: number, col: string) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, h); const p = r() * 6; for (let x = 0; x <= w; x += 6) g.lineTo(x, y - Math.abs(Math.sin(x * 0.011 + p)) * a - Math.sin(x * 0.03 + p) * a * 0.2); g.lineTo(w, h); g.fill(); };
  hill(h * 0.55, 74, dusk ? '#8c8aa0' : '#8fb0a8'); hill(h * 0.6, 36, dusk ? '#66786f' : '#5e9078'); g.fillStyle = dusk ? '#c99f86' : '#7fb8c4'; g.fillRect(0, h * 0.58, w, 14); g.fillStyle = '#6f9a4a'; g.fillRect(0, h * 0.62, w, h); g.fillStyle = '#9cc067'; g.beginPath(); g.ellipse(w * 0.58, h * 0.82, 120, 26, 0, 0, 7); g.fill(); g.fillStyle = '#eddcb0'; g.beginPath(); g.ellipse(w * 0.24, h * 0.84, 42, 11, 0.1, 0, 7); g.fill();
  g.strokeStyle = '#f4efe2'; g.lineWidth = 3; g.beginPath(); g.moveTo(w * 0.64, h * 0.82); g.lineTo(w * 0.64, h * 0.5); g.stroke(); g.fillStyle = '#c23b2e'; g.beginPath(); g.moveTo(w * 0.64, h * 0.5); g.lineTo(w * 0.72, h * 0.535); g.lineTo(w * 0.64, h * 0.57); g.fill();
  const px = w * (seed % 3 ? 0.87 : 0.13); g.strokeStyle = '#6b5136'; g.lineWidth = 6; g.beginPath(); g.moveTo(px, h * 0.86); g.quadraticCurveTo(px - 8, h * 0.5, px + 4, h * 0.26); g.stroke(); g.strokeStyle = '#3f6f3a'; g.lineWidth = 6; for (let i = 0; i < 9; i++) { const a = Math.PI + (i / 8) * Math.PI; g.beginPath(); g.moveTo(px + 4, h * 0.26); g.quadraticCurveTo(px + 4 + Math.cos(a) * 36, h * 0.26 + Math.sin(a) * 34, px + 4 + Math.cos(a) * 58, h * 0.26 + Math.sin(a) * 18 + 26); g.stroke(); }
  return texture(c);
}
/** Gold letters on dark wood. */
function lettering(lines: [string, number, 'serif' | 'sans'][], w: number, h: number, ground = '#2c1409'): THREE.CanvasTexture {
  const [c, g] = canvas(w, h); g.fillStyle = ground; g.fillRect(0, 0, w, h); g.strokeStyle = '#c79a4a'; g.lineWidth = 4; g.strokeRect(12, 12, w - 24, h - 24); g.textAlign = 'center'; g.textBaseline = 'middle'; const all = lines.reduce((s, l) => s + l[1] * 1.45, 0); let y = (h - all) / 2;
  for (const [text, size, face] of lines) { y += size * 0.725; g.fillStyle = '#e3bd6c'; g.font = face === 'serif' ? `400 ${size}px "Marcellus", Georgia, serif` : `600 ${size}px "Barlow Condensed", "Arial Narrow", sans-serif`; g.fillText(text, w / 2, y + size * 0.05); y += size * 0.725; } return texture(c);
}

/** What every room is made of, gathered into one mesh. */
class Fit {
  readonly s = new Solids(); private lit = new Solids(); private shine = new Solids(); private pools: [number, number, number, number, number][] = []; readonly group = new THREE.Group(); private any = { lit: false, shine: false };
  add(g: THREE.BufferGeometry, c: V, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): this { this.s.add(g, c, x, y, z, rx, ry, rz); return this; }
  /** Something that glows. */ lamp(g: THREE.BufferGeometry, x: number, y: number, z: number): void { this.any.lit = true; this.lit.add(g, [1, 1, 1], x, y, z); }
  /** Polished metal. */ metal(g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, c: V = [0.78, 0.55, 0.24]): void { this.any.shine = true; this.shine.add(g, c, x, y, z, rx, ry, rz); }
  /** A soft pool of light on a wall that faces the room. */ pool(x: number, y: number, z: number, w: number, h = w): void { this.pools.push([x, y, z, w, h]); }
  flat(t: THREE.Texture, w: number, h: number, x: number, y: number, z: number, rough = 0.7): THREE.Mesh { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, color: 0xd6cfc6, roughness: rough, envMapIntensity: 0.5 })); m.position.set(x, y, z); m.receiveShadow = true; this.group.add(m); return m; }
  floor(t: THREE.Texture, rx: number, ry: number, tint: number, x = MID, w = W): void { t.repeat.set(rx, ry); const m = this.flat(t, w, D, x, 0, ZM, 0.42); m.rotation.x = -Math.PI / 2; (m.material as THREE.MeshStandardMaterial).color.set(tint); (m.material as THREE.MeshStandardMaterial).envMapIntensity = 0.8; }
  rug(t: THREE.Texture, w: number, d: number, x: number, z: number): void { const m = this.flat(t, w, d, x, 0.016, z, 0.96); m.rotation.x = -Math.PI / 2; (m.material as THREE.MeshStandardMaterial).envMapIntensity = 0.15; this.add(box(w + 0.01, 0.012, d + 0.01), [0.3, 0.24, 0.17], x, 0.007, z); for (const k of [-1, 1]) for (let i = 0; i < 60; i++) this.add(box(0.05, 0.006, 0.008), [0.7, 0.62, 0.47], x + k * (w / 2 + 0.02), 0.006, z - d / 2 + ((i + 0.5) * d) / 60); }
  /** A picture in a moulded frame, a little off the wall. */
  picture(t: THREE.Texture, w: number, h: number, x: number, y: number, z = B + 0.02, frame: V = OAK): void { const f = 0.055; for (const k of [-1, 1]) { this.add(soft(f, h + f * 2, 0.045, 0.014), frame, x + k * (w / 2 + f / 2), y, z + 0.02); this.add(soft(w + f * 2, f, 0.045, 0.014), frame, x, y + k * (h / 2 + f / 2), z + 0.02); } this.add(box(w, h, 0.01), [0.85, 0.82, 0.74], x, y, z + 0.012); this.flat(t, w - 0.05, h - 0.05, x, y, z + 0.02); }
  finish(): THREE.Group {
    const g = this.group, all = new THREE.Mesh(this.s.geometry(), wood()); all.receiveShadow = true; g.add(all); if (this.any.lit) g.add(new THREE.Mesh(this.lit.geometry(), new THREE.MeshBasicMaterial({ color: WARM.clone().multiplyScalar(1.45) })));
    if (this.any.shine) g.add(new THREE.Mesh(this.shine.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.85, roughness: 0.28 })));
    if (this.pools.length) { const [c, x] = canvas(128, 128), f = x.createRadialGradient(64, 64, 0, 64, 64, 64); f.addColorStop(0, 'rgba(255,214,150,.62)'); f.addColorStop(0.35, 'rgba(255,200,130,.26)'); f.addColorStop(1, 'rgba(255,190,120,0)'); x.fillStyle = f; x.fillRect(0, 0, 128, 128); const m = new THREE.MeshBasicMaterial({ map: texture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), one = new THREE.PlaneGeometry(1, 1); for (const [x, y, z, w, h] of this.pools) { const p = new THREE.Mesh(one, m); p.position.set(x, y, z); p.scale.set(w, h, 1); p.renderOrder = 2; g.add(p); } }
    return g;
  }
}

/** Walls panelled to the waist, a rail, a cornice, and a ceiling with beams. `gap` leaves the back wall open between two places, up to a height. */
function shell(f: Fit, upper: V, panel: V, waist: number, gap: [number, number, number] | null, ceiling: V, beam: V): void {
  const back: [number, number][] = gap ? [[L, gap[0]], [gap[1], R]] : [[L, R]];
  const run = (len: number, put: (g: THREE.BufferGeometry, c: V, along: number, y: number, out: number) => void) => {
    put(box(len, TOP - waist, 0.12), upper, 0, (TOP + waist) / 2, -0.06); put(box(len, waist, 0.12), panel, 0, waist / 2, -0.06); put(soft(len, 0.13, 0.035, 0.01), mul(panel, 1.08), 0, 0.065, 0.015); put(soft(len, 0.045, 0.06, 0.015), mul(panel, 1.15), 0, waist, 0.025); put(soft(len, 0.09, 0.022, 0.008), mul(panel, 1.05), 0, waist - 0.075, 0.01);
    const n = Math.max(1, Math.round(len / 0.72)), w = len / n; for (let i = 0; i < n; i++) { const x = -len / 2 + (i + 0.5) * w, h = waist - 0.42, y = waist / 2 - 0.0; for (const k of [-1, 1]) { put(soft(0.022, h, 0.02, 0.008), mul(panel, 1.18), x + k * (w / 2 - 0.085), y, 0.004); put(soft(w - 0.17, 0.022, 0.02, 0.008), mul(panel, 1.18), x, y + (k * h) / 2, 0.004); } put(soft(w - 0.27, h - 0.11, 0.014, 0.006), mul(panel, 1.04), x, y, 0.002); }
    put(soft(len, 0.1, 0.1, 0.04, 2), WHITE, 0, TOP - 0.05, 0.045); put(soft(len, 0.04, 0.05, 0.015), WHITE, 0, TOP - 0.14, 0.02);
  };
  for (const [a, b] of back) run(b - a, (g, c, x, y, o) => f.add(g, c, (a + b) / 2 + x, y, B + o)); if (gap) f.add(box(gap[1] - gap[0], TOP - gap[2], 0.12), upper, (gap[0] + gap[1]) / 2, (TOP + gap[2]) / 2, B - 0.06), f.add(soft(gap[1] - gap[0], 0.1, 0.1, 0.04, 2), WHITE, (gap[0] + gap[1]) / 2, TOP - 0.05, B + 0.045);
  for (const k of [-1, 1]) run(D, (g, c, x, y, o) => f.add(g, c, (k > 0 ? R : L) - k * o, y, ZM + x, 0, (-k * Math.PI) / 2));
  f.add(box(W, 0.1, D), ceiling, MID, TOP + 0.05, ZM); for (let i = 0; i < 4; i++) f.add(soft(W, 0.15, 0.17, 0.02), beam, MID, TOP - 0.06, B + 1.35 + i * 1.55);
}
/** A brass wall light with a pleated shade. */
function sconce(f: Fit, x: number, y: number, z = B): void { f.metal(cyl(0.045, 0.045, 0.02, 20), x, y - 0.09, z + 0.015, Math.PI / 2); f.metal(cyl(0.008, 0.008, 0.13, 10), x, y - 0.09, z + 0.075, Math.PI / 2); f.metal(cyl(0.009, 0.009, 0.1, 10), x, y - 0.045, z + 0.135); f.lamp(new THREE.CylinderGeometry(0.06, 0.1, 0.15, 24, 1), x, y + 0.05, z + 0.135); f.metal(new THREE.TorusGeometry(0.1, 0.004, 6, 24).rotateX(Math.PI / 2), x, y - 0.025, z + 0.135); f.pool(x, y + 0.05, z + 0.012, 1.5, 1.7); }
/** A lantern on a rod: a green shade with a bright mouth. */
function pendant(f: Fit, x: number, z: number, y = 2.3): void { f.metal(cyl(0.007, 0.007, TOP - y - 0.1, 8), x, (TOP + y) / 2 + 0.05, z); f.metal(cyl(0.05, 0.05, 0.02, 20), x, TOP - 0.01, z); f.add(new THREE.CylinderGeometry(0.05, 0.23, 0.17, 32, 1, true), DEEP, x, y, z); f.metal(new THREE.TorusGeometry(0.23, 0.006, 8, 36).rotateX(Math.PI / 2), x, y - 0.085, z); f.lamp(new THREE.SphereGeometry(0.075, 20, 14), x, y - 0.05, z); }
/** Hanging cloth between two heights, in soft folds, closed or drawn to a side. */
function curtain(w: number, h: number, folds: number, depth = 0.035, waist = 0): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h, folds * 10, waist ? 16 : 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w + 0.5, y = p.getY(i) / h, a = u * folds * Math.PI * 2, tie = waist ? 1 - waist * Math.exp(-(((y + 0.12) / 0.2) ** 2)) - waist * 0.25 * Math.max(0, -y) : 1; p.setXYZ(i, (u - 0.5) * w * tie + Math.sin(a * 2) * 0.006, p.getY(i), Math.sin(a) * depth + Math.sin(a * 0.5 + 1) * depth * 0.3); } g.computeVertexNormals(); return g;
}
/** Folded polos, a pile at a time. */
const TONES = ['#1f3a63', '#eceae4', '#1f5c46', '#d8b98a', '#8f2a2c', '#8fc3d6', '#8b9097', '#e9b9c2'].map(rgb);
function shirts(f: Fit, r: () => number, x: number, y: number, z: number, n = 4): void { for (let i = 0; i < n; i++) { const c = TONES[Math.floor(r() * TONES.length)]; f.add(new RoundedBoxGeometry(0.34, 0.06, 0.27, 2, 0.026), c, x + (r() - 0.5) * 0.01, y + 0.03 + i * 0.058, z); if (i === n - 1) { f.add(new THREE.TorusGeometry(0.052, 0.011, 8, 18, Math.PI * 1.5).rotateZ(Math.PI * 0.75).rotateX(-Math.PI / 2), mul(c, 0.86), x, y + 0.062 + i * 0.058, z + 0.07); } } }

/** The way in: a desk, a clock and a rug, and tall doors open on the first hole. */
export function lobby(): THREE.Group {
  const f = new Fit(), a = -1.0, b = 2.3, H = 2.42; f.floor(parquet([158, 104, 62], false), 4.6, 3, 0xc9b49c); shell(f, CREAM, WHITE, 0.98, [a, b, H], [0.8, 0.77, 0.69], OAK);
  // The opening: a deep moulded frame, a light over each bay, and the outer doors folded back.
  for (const x of [a, b]) { f.add(soft(0.13, H, 0.2, 0.02), TRIM, x, H / 2, B + 0.0); } f.add(soft(b - a + 0.32, 0.16, 0.22, 0.02), TRIM, (a + b) / 2, H + 0.05, B); f.add(soft(b - a + 0.44, 0.05, 0.28, 0.015), TRIM, (a + b) / 2, H + 0.15, B + 0.01); f.add(soft(b - a, 0.05, 0.1, 0.01), TRIM, (a + b) / 2, 2.0, B); f.add(box(b - a, 0.03, 0.24), mul(STONE, 1.1), (a + b) / 2, 0.012, B);
  for (let i = 1; i < 6; i++) f.add(box(0.035, 0.4, 0.05), TRIM, a + ((b - a) * i) / 6, 2.2, B); for (const x of [a + 0.55, b - 0.55]) f.add(soft(0.055, 2.0, 0.08, 0.012), TRIM, x, 1.0, B); for (const x of [a + 0.3, b - 0.3]) for (const y of [0.32, 0.88, 1.44]) f.add(box(0.5, y === 0.32 ? 0.55 : 0.03, 0.045), TRIM, x, y === 0.32 ? 0.3 : y, B);
  const cloth: V = [0.1, 0.24, 0.17]; for (const [x, k] of [[a - 0.13, 1], [b + 0.13, -1]]) { f.add(curtain(0.44, 2.44, 5, 0.032, 0.38), cloth, x, 1.36, B + 0.13); f.metal(soft(0.3, 0.035, 0.1, 0.012), x, 1.07, B + 0.13); void k; } f.metal(cyl(0.017, 0.017, b - a + 1.0, 14), (a + b) / 2, 2.63, B + 0.13, 0, 0, Math.PI / 2); for (const x of [a - 0.5, b + 0.5]) f.metal(new THREE.SphereGeometry(0.036, 16, 12), x, 2.63, B + 0.13);
  // The veranda outside.
  f.add(box(9, 0.06, 2.3), [0.4, 0.265, 0.155], 1, -0.03, B - 1.2); for (const x of [-2.2, 1.35, 4.9]) { f.add(soft(0.2, 3, 0.2, 0.02), TRIM, x, 1.5, B - 2.2); f.add(soft(0.34, 0.5, 0.34, 0.025), mul(STONE, 1.05), x, 0.25, B - 2.2); } f.add(soft(8, 0.055, 0.12, 0.018), TEAK, 1, 0.88, B - 2.2); f.add(soft(8, 0.04, 0.05, 0.012), TRIM, 1, 0.12, B - 2.2); f.add(soft(8, 0.04, 0.05, 0.012), TRIM, 1, 0.79, B - 2.2); for (let i = 0; i < 62; i++) f.add(box(0.026, 0.65, 0.026), TRIM, -3 + i * 0.13, 0.455, B - 2.2); f.add(soft(8, 0.22, 0.18, 0.02), TEAK, 1, 2.72, B - 2.2);
  // The desk, panelled like the walls but in oak, with a leather top.
  const dx = 3.72, dz = B + 0.95; f.add(soft(1.75, 0.98, 0.5, 0.015), OAK, dx, 0.51, dz); f.add(soft(1.92, 0.055, 0.64, 0.02), mul(MAHOGANY, 1.2), dx, 1.03, dz); f.add(soft(1.8, 0.1, 0.55, 0.012), mul(OAK, 0.8), dx, 0.06, dz); for (let i = 0; i < 3; i++) { const x = dx - 0.56 + i * 0.56; f.add(soft(0.46, 0.68, 0.02, 0.008), mul(OAK, 1.2), x, 0.56, dz + 0.255); f.add(soft(0.34, 0.54, 0.02, 0.008), mul(OAK, 0.92), x, 0.56, dz + 0.265); } f.metal(cyl(0.013, 0.013, 1.7, 12), dx, 0.13, dz + 0.36, 0, 0, Math.PI / 2); for (const k of [-0.7, 0.7]) f.metal(cyl(0.008, 0.008, 0.1, 8), dx + k, 0.13, dz + 0.31, Math.PI / 2);
  f.metal(new THREE.SphereGeometry(0.048, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), dx - 0.68, 1.072, dz + 0.17); f.metal(cyl(0.055, 0.06, 0.014, 22), dx - 0.68, 1.066, dz + 0.17); f.metal(new THREE.SphereGeometry(0.009, 10, 8), dx - 0.68, 1.125, dz + 0.17);
  f.add(soft(0.36, 0.022, 0.25, 0.006), GREEN, dx - 0.25, 1.07, dz + 0.1, 0, 0.12); f.add(soft(0.33, 0.016, 0.23, 0.004), [0.86, 0.83, 0.74], dx - 0.25, 1.085, dz + 0.1, 0, 0.12); f.metal(cyl(0.07, 0.08, 0.02, 24), dx + 0.28, 1.068, dz - 0.02); f.metal(cyl(0.01, 0.01, 0.27, 10), dx + 0.28, 1.2, dz - 0.02); f.add(new THREE.CylinderGeometry(0.055, 0.075, 0.27, 24, 1, true, 0, Math.PI).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), [0.04, 0.27, 0.17], dx + 0.28, 1.34, dz - 0.02); f.lamp(cyl(0.025, 0.025, 0.2, 12).rotateZ(Math.PI / 2), dx + 0.28, 1.335, dz - 0.02);
  // Keys behind it, under the honours board.
  f.add(soft(1.24, 0.62, 0.1, 0.012), OAK, 3.66, 1.42, B + 0.05); for (let j = 0; j < 3; j++) for (let i = 0; i < 7; i++) { const x = 3.66 - 0.51 + i * 0.17, y = 1.22 + j * 0.19; f.add(box(0.145, 0.155, 0.02), mul(OAK, 0.42), x, y, B + 0.092); f.metal(cyl(0.006, 0.006, 0.04, 8), x, y + 0.045, B + 0.115, Math.PI / 2); if ((i * 3 + j) % 4) { f.metal(soft(0.036, 0.06, 0.008, 0.003), x, y - 0.005, B + 0.125); } }
  f.picture(lettering([['PALMERA', 84, 'serif'], ['GOLF CLUB', 34, 'sans'], ['Mountain Nine  ·  Par 36', 34, 'serif'], ['Ocean Nine  ·  Par 36', 34, 'serif']], 720, 400), 1.24, 0.69, 3.66, 2.21, B + 0.02, mul(OAK, 1.1));
  // A longcase clock.
  const cx = -1.98; f.add(soft(0.42, 0.5, 0.28, 0.015), MAHOGANY, cx, 0.25, B + 0.17); f.add(soft(0.31, 1.0, 0.2, 0.012), MAHOGANY, cx, 0.98, B + 0.14); f.add(soft(0.42, 0.5, 0.27, 0.015), MAHOGANY, cx, 1.7, B + 0.17); for (const y of [0.505, 1.46, 1.955]) f.add(soft(0.47, 0.045, 0.31, 0.015), mul(MAHOGANY, 1.35), cx, y, B + 0.17); f.add(cyl(0.21, 0.21, 0.2, 32).rotateX(Math.PI / 2), MAHOGANY, cx, 1.955, B + 0.17); f.metal(new THREE.SphereGeometry(0.03, 14, 10), cx, 2.19, B + 0.17); f.add(box(0.19, 0.78, 0.01), mul(MAHOGANY, 0.3), cx, 0.99, B + 0.243); f.metal(cyl(0.005, 0.005, 0.55, 6), cx, 1.06, B + 0.255); f.metal(cyl(0.055, 0.055, 0.012, 28), cx, 0.78, B + 0.257, Math.PI / 2);
  { const [c, g] = canvas(256, 256); g.fillStyle = '#f3ecd8'; g.fillRect(0, 0, 256, 256); g.translate(128, 128); g.strokeStyle = '#2a1a10'; for (let i = 0; i < 12; i++) { g.save(); g.rotate((i * Math.PI) / 6); g.lineWidth = i % 3 ? 5 : 9; g.beginPath(); g.moveTo(0, -108); g.lineTo(0, -88); g.stroke(); g.restore(); } for (const [t, l, w] of [[5.24, 58, 9], [1.05, 86, 6]]) { g.save(); g.rotate(t); g.lineWidth = w; g.beginPath(); g.moveTo(0, 12); g.lineTo(0, -l); g.stroke(); g.restore(); } const m = new THREE.Mesh(new THREE.CircleGeometry(0.155, 40), new THREE.MeshStandardMaterial({ map: texture(c), roughness: 0.5 })); m.position.set(cx, 1.71, B + 0.312); f.group.add(m); f.metal(new THREE.TorusGeometry(0.158, 0.01, 10, 40), cx, 1.71, B + 0.31); }
  // Somewhere to wait, by the panel.
  const at = new THREE.Matrix4().makeRotationY(0.62).setPosition(-3.35, 0, B + 1.0); lounge((g, c, x, y, z, rx = 0, ry = 0, rz = 0) => f.add((g.index ? g.toNonIndexed() : g).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z)).applyMatrix4(at), c), 0.84, LEATHER, MAHOGANY);
  f.picture(painting(3), 0.86, 0.64, -3.3, 1.75); f.picture(painting(4), 0.86, 0.64, -4.6, 1.75); sconce(f, -2.6, 1.95); sconce(f, 2.83, 2.02); f.rug(rugArt('#7b2a25', '#1c2f45', '#dcc391'), 3.5, 2.15, 0.35, -1.3); pendant(f, -3.2, -1.2);
  return f.finish();
}

/** The club's own shop: one wall of oak shelves, a rail of polos and a counter. */
export function shop(): THREE.Group {
  const f = new Fit(), r = rng(21), z = B + 0.24, SAGE: V = [0.4, 0.45, 0.35]; f.floor(parquet([150, 100, 62], false), 4.6, 3, 0xbfa68c); shell(f, CREAM, SAGE, 0.98, null, [0.8, 0.77, 0.69], OAK);
  const bay = (x: number, w: number, fill: (y: number, i: number) => void) => { // drawers below, three shelves above, under one cornice
    f.add(box(w, 2.3, 0.03), mul(OAK, 0.62), x, 1.2, B + 0.03); for (const k of [-1, 1]) f.add(soft(0.055, 2.36, 0.44, 0.01), OAK, x + (k * w) / 2, 1.18, z); f.add(soft(w, 0.6, 0.5, 0.01), OAK, x, 0.36, z + 0.02); f.add(soft(w + 0.06, 0.04, 0.56, 0.012), mul(OAK, 1.25), x, 0.68, z + 0.02); const n = Math.round(w / 0.55); for (let i = 0; i < n; i++) for (const y of [0.22, 0.5]) { const q = x - w / 2 + ((i + 0.5) * w) / n; f.add(soft(w / n - 0.04, 0.24, 0.02, 0.007), mul(OAK, 1.16), q, y, z + 0.28); f.metal(new THREE.SphereGeometry(0.014, 12, 8), q, y, z + 0.3); }
    [1.2, 1.7].forEach((y) => f.add(soft(w, 0.032, 0.4, 0.008), mul(OAK, 1.2), x, y, z)); for (const y of [0.7, 1.216, 1.716]) { fill(y, y < 1 ? 0 : y < 1.6 ? 1 : 2); f.lamp(box(w - 0.12, 0.01, 0.02), x, y + (y < 1.6 ? 0.468 : 0.52), z + 0.17); f.pool(x, y + 0.3, B + 0.05, w * 1.1, 0.75); } f.add(soft(w + 0.1, 0.12, 0.5, 0.02), OAK, x, 2.32, z + 0.02); f.add(soft(w + 0.18, 0.05, 0.58, 0.02), mul(OAK, 1.25), x, 2.4, z + 0.02);
  };
  const boxes = (x: number, y: number, n: number) => { for (let i = 0; i < n; i++) { const c = TONES[Math.floor(r() * TONES.length)]; f.add(new RoundedBoxGeometry(0.34, 0.125, 0.25, 1, 0.006), c, x, y + 0.063 + i * 0.128, z); f.add(new RoundedBoxGeometry(0.35, 0.038, 0.26, 1, 0.006), mul(c, 0.78), x, y + 0.108 + i * 0.128, z); } };
  bay(-3.55, 1.6, (y) => { for (const x of [-4.05, -3.55, -3.05]) shirts(f, r, x, y, z, 4); }); bay(0.35, 2.7, (y, i) => { if (i === 0) for (const x of [-0.7, -0.3, 1.0, 1.4]) shirts(f, r, x, y, z, 5); if (i === 1) for (const x of [-0.7, 1.4]) boxes(x, y, 2); }); bay(3.3, 1.5, (y, i) => { for (const x of [2.8, 3.3, 3.8]) if (i === 1) shirts(f, r, x, y, z, 4); else boxes(x, y, i ? 2 : 3); });
  // The real goods in the middle: covers over a shelf of balls and caps.
  const covers = [['driver', 'argyle', '#1f3a63'], ['driver', 'tiger', '#17191d'], ['driver', 'knit', '#8f2a2c'], ['driver', 'eagle', '#22386a'], ['driver', 'bone', '#1f5c46']] as const; covers.forEach(([k, style, c], i) => { const q = headcover(k, style, c, 0.2, false), m = new THREE.Mesh(q.geo, q.mat); m.position.set(-0.6 + i * 0.475, 1.835, z + 0.02); m.rotation.y = -0.4; m.scale.setScalar(1.25); f.group.add(m); });
  for (let i = 0; i < 4; i++) { const x = -0.22 + i * 0.38; f.add(soft(0.2, 0.06, 0.2, 0.006), i % 2 ? GREEN : [0.12, 0.17, 0.27], x, 1.247, z + 0.04); for (const [u, v] of [[-0.045, -0.045], [0.045, -0.045], [-0.045, 0.045], [0.045, 0.045], [0, 0]]) f.add(new THREE.SphereGeometry(0.0335, 16, 12), i === 2 && !u ? [0.85, 0.42, 0.1] : [0.9, 0.89, 0.85], x + u, u ? 1.305 : 1.352, z + 0.04 + v); }
  for (const x of [0.17, 0.54]) { f.add(soft(0.24, 0.16, 0.2, 0.01), mul(MAHOGANY, 1.3), x, 0.79, z); f.add(soft(0.25, 0.02, 0.21, 0.006), [0.62, 0.42, 0.16], x, 0.83, z); }
  // Polos on a rail by the wall, and two bags at the foot of the shelves.
  { const x0 = -1.98, w = 0.92, zz = B + 0.42; for (const k of [-1, 1]) { f.metal(cyl(0.013, 0.013, 1.55, 12), x0 + (k * w) / 2, 0.8, zz); f.metal(cyl(0.013, 0.013, 0.42, 12), x0 + (k * w) / 2, 0.03, zz, Math.PI / 2); } f.metal(cyl(0.013, 0.013, w, 12), x0, 1.57, zz, 0, 0, Math.PI / 2); for (let i = 0; i < 9; i++) { const x = x0 - 0.36 + i * 0.09, c = TONES[(i * 5) % TONES.length]; f.metal(new THREE.TorusGeometry(0.018, 0.003, 6, 14, Math.PI * 1.4).rotateY(Math.PI / 2), x, 1.553, zz); f.add(soft(0.05, 0.62, 0.36, 0.022, 2), c, x, 1.14, zz); f.add(soft(0.046, 0.12, 0.27, 0.022, 2), c, x, 1.455, zz); for (const k of [-1, 1]) f.add(soft(0.046, 0.25, 0.1, 0.02, 2), mul(c, 0.94), x, 1.33, zz + k * 0.2, k * 0.42); } }
  ([['tailor-staff', '#17191d', 2.05], ['faraway-stand', '#1f3a63', -1.24]] as const).slice(0, 1).forEach(([k, c, x]) => { const b = new BagModel(false, false); b.pack({ bag: `bag:${k}:${c}` }, {}); b.position.set(x + 0.09, 0, B + 0.42); b.rotation.y = -0.4; b.scale.setScalar(0.86); f.group.add(b); });
  f.picture(lettering([['Pro Shop', 104, 'serif']], 640, 170), 1.05, 0.28, 0.35, 2.66, B + 0.03, mul(OAK, 1.1)); sconce(f, -1.98, 2.1); sconce(f, 2.12, 2.1); pendant(f, -3.2, -1.4); pendant(f, 2.6, -1.6); f.rug(rugArt('#254536', '#5e2a22', '#dcc391'), 3.3, 2.05, 0.35, -1.25);
  return f.finish();
}

/** The fitting room of an old country club: lockers with brass plates, a curtained booth and a buttoned bench. */
export function fitting(): THREE.Group {
  const f = new Fit(), z = B + 0.26; f.floor(parquet([142, 88, 50], true), 3.4, 2.05, 0xb59a80); shell(f, [0.2, 0.285, 0.215], OAK, 1.12, null, [0.78, 0.74, 0.65], mul(OAK, 0.9));
  const lockers = (x0: number, n: number, from: number) => { const w = 0.52, len = n * w, x = x0 + len / 2; f.add(soft(len + 0.08, 2.1, 0.5, 0.012), mul(OAK, 0.9), x, 1.11, z); f.add(soft(len + 0.12, 0.1, 0.55, 0.012), mul(OAK, 0.7), x, 0.05, z); f.add(soft(len + 0.16, 0.06, 0.58, 0.02), mul(OAK, 1.3), x, 2.19, z); f.add(soft(len + 0.26, 0.045, 0.66, 0.02), mul(OAK, 1.15), x, 2.24, z);
    for (let i = 0; i < n; i++) { const q = x0 + (i + 0.5) * w, face = z + 0.255; f.add(soft(w - 0.03, 1.98, 0.03, 0.008), mul(OAK, 1.22), q, 1.12, face); for (const [y, h] of [[0.62, 0.8], [1.42, 0.6]]) { f.add(soft(w - 0.15, h, 0.012, 0.005), mul(OAK, 0.8), q, y, face + 0.014); f.add(soft(w - 0.21, h - 0.06, 0.018, 0.007), mul(OAK, 1.3), q, y, face + 0.018); } for (let k = 0; k < 5; k++) f.add(soft(w - 0.2, 0.013, 0.014, 0.004), mul(OAK, 0.42), q, 1.84 + k * 0.03, face + 0.014); f.metal(new THREE.SphereGeometry(0.017, 14, 10), q + w / 2 - 0.06, 1.05, face + 0.035); f.metal(cyl(0.022, 0.022, 0.006, 18), q + w / 2 - 0.06, 1.05, face + 0.017, Math.PI / 2); f.flat(lettering([[String(from + i), 76, 'serif']], 160, 96, '#8a6428'), 0.115, 0.069, q, 1.765, face + 0.017, 0.35); }
    // Hat boxes and an old leather holdall on top.
    if (n > 3) { f.add(cyl(0.17, 0.17, 0.19, 36), [0.74, 0.68, 0.55], x0 + 0.45, 2.36, z); f.add(cyl(0.178, 0.178, 0.05, 36), GREEN, x0 + 0.45, 2.45, z); f.add(cyl(0.14, 0.14, 0.15, 36), GREEN, x0 + 0.85, 2.34, z); f.add(cyl(0.147, 0.147, 0.045, 36), [0.74, 0.68, 0.55], x0 + 0.85, 2.41, z); f.add(soft(0.5, 0.25, 0.26, 0.07, 3), LEATHER, x0 + 1.5, 2.385, z); f.metal(soft(0.05, 0.035, 0.012, 0.004), x0 + 1.5, 2.42, z + 0.133); f.add(new THREE.TorusGeometry(0.1, 0.012, 8, 24, Math.PI), mul(LEATHER, 0.7), x0 + 1.5, 2.5, z); } };
  lockers(-4.7, 7, 1); lockers(2.02, 5, 8);
  // The booth: a panelled frame, a brass rail on rings, and the curtain drawn.
  const a = -0.86, b = 1.8, m = (a + b) / 2; for (const x of [a, b]) { f.add(soft(0.17, 2.36, 0.5, 0.015), OAK, x, 1.18, z); f.add(soft(0.09, 1.7, 0.02, 0.008), mul(OAK, 1.25), x, 1.25, z + 0.255); f.add(soft(0.22, 0.16, 0.55, 0.015), mul(OAK, 0.75), x, 0.08, z); } f.add(soft(b - a + 0.17, 0.32, 0.5, 0.015), OAK, m, 2.4, z); f.add(soft(b - a + 0.36, 0.07, 0.62, 0.025), mul(OAK, 1.25), m, 2.58, z); f.add(soft(b - a - 0.12, 0.19, 0.02, 0.008), mul(OAK, 1.2), m, 2.4, z + 0.255); f.add(box(b - a, 2.3, 0.03), mul(DEEP, 0.6), m, 1.15, B + 0.02);
  f.metal(cyl(0.015, 0.015, b - a - 0.16, 14), m, 2.13, z + 0.14, 0, 0, Math.PI / 2); for (let i = 0; i < 18; i++) f.metal(new THREE.TorusGeometry(0.024, 0.004, 6, 18).rotateY(Math.PI / 2), a + 0.16 + (i * (b - a - 0.32)) / 17, 2.12, z + 0.14); f.add(curtain(b - a - 0.18, 2.03, 17, 0.032), [0.2, 0.022, 0.028], m, 1.08, z + 0.14); f.add(curtain(b - a - 0.18, 0.05, 17, 0.034), [0.62, 0.44, 0.2], m, 0.12, z + 0.142);
  f.flat(lettering([['Fitting Room', 60, 'serif']], 460, 100, '#2c1409'), 0.72, 0.157, m, 2.4, z + 0.268);
  // The bench in front of the far lockers.
  const bx = 3.35, bz = B + 1.25; f.add(soft(1.5, 0.1, 0.46, 0.015), mul(OAK, 0.95), bx, 0.33, bz); f.add(soft(1.48, 0.13, 0.45, 0.055, 3), LEATHER, bx, 0.435, bz); for (let i = 0; i < 6; i++) for (const k of [-0.1, 0.1]) f.add(new THREE.SphereGeometry(0.013, 10, 8), mul(LEATHER, 0.6), bx - 0.6 + i * 0.24, 0.5, bz + k); for (const x of [-0.65, 0.65]) for (const q of [-0.17, 0.17]) { f.add(cyl(0.032, 0.02, 0.28, 16), mul(OAK, 0.8), bx + x, 0.14, bz + q); f.metal(cyl(0.021, 0.021, 0.035, 16), bx + x, 0.018, bz + q); } f.add(soft(0.4, 0.05, 0.28, 0.02, 2), [0.85, 0.82, 0.74], bx + 0.42, 0.525, bz); f.add(soft(0.39, 0.045, 0.27, 0.02, 2), [0.85, 0.82, 0.74], bx + 0.42, 0.57, bz);
  sconce(f, a, 1.86, z + 0.25); sconce(f, b, 1.86, z + 0.25); pendant(f, -3.2, -1.3); pendant(f, 2.9, -1.4); f.rug(rugArt('#6d2023', '#1b2a3a', '#d9bd86'), 3.4, 2.1, 0.35, -1.2);
  return f.finish();
}
