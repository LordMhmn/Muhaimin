/** What the rooms behind the menu are put together with: the walls, the floors, the lights and the pictures of all three clubs. */
import * as THREE from 'three';
import { ROUTES, SITES, cardOf, type SiteId } from '../../../shared/course';
import { rng } from '../../../shared/math';
import { soft, mul } from './Clubhouse';
import { Solids, box, cyl } from './Props';
import { canvas } from './textures';

export type V = [number, number, number];
/** The room itself, in metres: its side walls, its back wall and its ceiling. */
export const L = -6.6, R = 4.9, B = -3.9, F = 3, TOP = 2.95, W = R - L, MID = (L + R) / 2, D = F - B, ZM = (F + B) / 2;
export const CREAM: V = [0.84, 0.76, 0.6], WHITE: V = [0.95, 0.92, 0.84], OAK: V = [0.235, 0.112, 0.05], MAHOGANY: V = [0.23, 0.095, 0.05], DEEP: V = [0.05, 0.13, 0.095], LEATHER: V = [0.24, 0.085, 0.035], WARM = new THREE.Color(1, 0.9, 0.72);

const wood = (tint: V) => new THREE.MeshStandardMaterial({ color: new THREE.Color(...tint), vertexColors: true, roughness: 0.62, envMapIntensity: 0.65, side: THREE.DoubleSide });
export const texture = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
/** Boards laid in a herringbone, or straight. */
export function parquet(base: V, herring: boolean): THREE.CanvasTexture {
  const n = 1024, [c, g] = canvas(n, n), r = rng(herring ? 41 : 11), tone = () => { const k = 0.88 + r() * 0.24; return `rgb(${base.map((v) => Math.round(v * k)).join()})`; };
  const plank = (x: number, y: number, w: number, h: number) => { g.fillStyle = tone(); g.fillRect(x, y, w, h); const long = w > h; for (let i = 0; i < 7; i++) { g.strokeStyle = `rgba(40,18,6,${0.04 + r() * 0.05})`; g.lineWidth = 1 + r(); const q = r(); g.beginPath(); if (long) { g.moveTo(x, y + q * h); g.lineTo(x + w, y + (q + (r() - 0.5) * 0.1) * h); } else { g.moveTo(x + q * w, y); g.lineTo(x + (q + (r() - 0.5) * 0.1) * w, y + h); } g.stroke(); } g.strokeStyle = 'rgba(22,9,3,.55)'; g.lineWidth = 2; g.strokeRect(x, y, w, h); };
  if (herring) { const a = n / 16; for (let j = -4; j < 20; j++) for (let i = -4; i < 3; i++) { plank((j + 8 * i) * a, j * a, 4 * a, a); plank((j + 8 * i + 4) * a, (j - 3) * a, a, 4 * a); } } else { const h = n / 9; for (let j = 0; j < 9; j++) for (let x = -r() * 400; x < n;) { const w = 260 + r() * 300; plank(x, j * h, w, h); x += w; } }
  const t = texture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
/** A woven rug: borders inside borders, and a lattice of small diamonds round a medallion. */
export function rugArt(ground: string, edge: string, light: string): THREE.CanvasTexture {
  const w = 1024, h = 640, [c, g] = canvas(w, h); g.fillStyle = edge; g.fillRect(0, 0, w, h); const frame = (d: number, col: string, t: number) => { g.strokeStyle = col; g.lineWidth = t; g.strokeRect(d, d, w - d * 2, h - d * 2); }, gem = (x: number, y: number, a: number, b: number, col: string) => { g.fillStyle = col; g.beginPath(); g.moveTo(x, y - b); g.lineTo(x + a, y); g.lineTo(x, y + b); g.lineTo(x - a, y); g.fill(); };
  g.fillStyle = ground; g.fillRect(92, 92, w - 184, h - 184); frame(14, light, 6); frame(84, light, 7); frame(100, edge, 5);
  for (let x = 64; x < w - 40; x += 40) for (const y of [49, h - 49]) { gem(x, y, 13, 17, light); gem(x, y, 6, 8, ground); } for (let y = 92; y < h - 80; y += 40) for (const x of [49, w - 49]) { gem(x, y, 17, 13, light); gem(x, y, 8, 6, ground); }
  for (let j = 0; j < 9; j++) for (let i = 0; i < 17; i++) { const x = 152 + i * 45, y = 140 + j * 45; if (Math.abs(x - w / 2) / 250 + Math.abs(y - h / 2) / 165 < 1.04) continue; gem(x, y, 8, 10, (i + j) % 2 ? light : edge); }
  for (const [k, col] of [[1, light], [0.94, edge], [0.7, light], [0.65, ground], [0.38, edge], [0.2, light]] as const) gem(w / 2, h / 2, 250 * k, 165 * k, col);
  const p = g.getImageData(0, 0, w, h), r = rng(5); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, k = (y % 4 < 2 ? 0.95 : 1.03) * (0.97 + r() * 0.06); for (let q = 0; q < 3; q++) p.data[i + q] *= k; } g.putImageData(p, 0, 0); return texture(c);
}
/** Small paintings of the course, all in one style: hills, sea, a green and a palm. */
export function painting(seed: number): THREE.CanvasTexture {
  const w = 384, h = 288, [c, g] = canvas(w, h), r = rng(seed), sky = g.createLinearGradient(0, 0, 0, h * 0.6), dusk = seed % 2; sky.addColorStop(0, dusk ? '#7d97b8' : '#86b7d6'); sky.addColorStop(1, dusk ? '#f1c9a0' : '#e7efe6'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
  const hill = (y: number, a: number, col: string) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, h); const p = r() * 6; for (let x = 0; x <= w; x += 6) g.lineTo(x, y - Math.abs(Math.sin(x * 0.011 + p)) * a - Math.sin(x * 0.03 + p) * a * 0.2); g.lineTo(w, h); g.fill(); };
  hill(h * 0.55, 74, dusk ? '#8c8aa0' : '#8fb0a8'); hill(h * 0.6, 36, dusk ? '#66786f' : '#5e9078'); g.fillStyle = dusk ? '#c99f86' : '#7fb8c4'; g.fillRect(0, h * 0.58, w, 14); g.fillStyle = '#6f9a4a'; g.fillRect(0, h * 0.62, w, h); g.fillStyle = '#9cc067'; g.beginPath(); g.ellipse(w * 0.58, h * 0.82, 120, 26, 0, 0, 7); g.fill(); g.fillStyle = '#eddcb0'; g.beginPath(); g.ellipse(w * 0.24, h * 0.84, 42, 11, 0.1, 0, 7); g.fill();
  g.strokeStyle = '#f4efe2'; g.lineWidth = 3; g.beginPath(); g.moveTo(w * 0.64, h * 0.82); g.lineTo(w * 0.64, h * 0.5); g.stroke(); g.fillStyle = '#c23b2e'; g.beginPath(); g.moveTo(w * 0.64, h * 0.5); g.lineTo(w * 0.72, h * 0.535); g.lineTo(w * 0.64, h * 0.57); g.fill();
  const px = w * (seed % 3 ? 0.87 : 0.13); g.strokeStyle = '#6b5136'; g.lineWidth = 6; g.beginPath(); g.moveTo(px, h * 0.86); g.quadraticCurveTo(px - 8, h * 0.5, px + 4, h * 0.26); g.stroke(); g.strokeStyle = '#3f6f3a'; g.lineWidth = 6; for (let i = 0; i < 9; i++) { const a = Math.PI + (i / 8) * Math.PI; g.beginPath(); g.moveTo(px + 4, h * 0.26); g.quadraticCurveTo(px + 4 + Math.cos(a) * 36, h * 0.26 + Math.sin(a) * 34, px + 4 + Math.cos(a) * 58, h * 0.26 + Math.sin(a) * 18 + 26); g.stroke(); }
  return texture(c);
}
/** Gold letters on dark wood. */
export function lettering(lines: [string, number, 'serif' | 'sans'][], w: number, h: number, ground = '#2c1409', ink = '#e3bd6c', edge = '#c79a4a'): THREE.CanvasTexture {
  const [c, g] = canvas(w, h); g.fillStyle = ground; g.fillRect(0, 0, w, h); g.strokeStyle = edge; g.lineWidth = 4; g.strokeRect(12, 12, w - 24, h - 24); g.textAlign = 'center'; g.textBaseline = 'middle'; const all = lines.reduce((s, l) => s + l[1] * 1.45, 0); let y = (h - all) / 2;
  for (const [text, size, face] of lines) { y += size * 0.725; g.fillStyle = ink; g.font = face === 'serif' ? `400 ${size}px "Marcellus", Georgia, serif` : `600 ${size}px "Barlow Condensed", "Arial Narrow", sans-serif`; g.fillText(text, w / 2, y + size * 0.05); y += size * 0.725; } return texture(c);
}

/** What every room is made of, gathered into one mesh. */
export class Fit {
  readonly s = new Solids(); private lit = new Solids(); private shine = new Solids(); private pools: [number, number, number, number, number][] = []; readonly group = new THREE.Group(); private any = { lit: false, shine: false };
  /** What light and lacquer make of every plain colour in the room, and what its fittings are cast in. */ constructor(private tint: V = [0.66, 0.6, 0.55], private cast: V = [0.78, 0.55, 0.24]) {}
  add(g: THREE.BufferGeometry, c: V, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): this { this.s.add(g, c, x, y, z, rx, ry, rz); return this; }
  /** Something that glows. */ lamp(g: THREE.BufferGeometry, x: number, y: number, z: number): void { this.any.lit = true; this.lit.add(g, [1, 1, 1], x, y, z); }
  /** Polished metal. */ metal(g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, c: V = this.cast): void { this.any.shine = true; this.shine.add(g, c, x, y, z, rx, ry, rz); }
  /** A soft pool of light on a wall that faces the room. */ pool(x: number, y: number, z: number, w: number, h = w): void { this.pools.push([x, y, z, w, h]); }
  flat(t: THREE.Texture, w: number, h: number, x: number, y: number, z: number, rough = 0.7): THREE.Mesh { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, color: 0xd6cfc6, roughness: rough, envMapIntensity: 0.5 })); m.position.set(x, y, z); m.receiveShadow = true; this.group.add(m); return m; }
  floor(t: THREE.Texture, rx: number, ry: number, tint: number, x = MID, w = W): void { t.repeat.set(rx, ry); const m = this.flat(t, w, D, x, 0, ZM, 0.42); m.rotation.x = -Math.PI / 2; (m.material as THREE.MeshStandardMaterial).color.set(tint); (m.material as THREE.MeshStandardMaterial).envMapIntensity = 0.8; }
  /** With `round` the corners are cut to that radius and there is no fringe, as on a braided rug. */
  rug(t: THREE.Texture, w: number, d: number, x: number, z: number, round = 0): void {
    const m = this.flat(t, w, d, x, 0.016, z, 0.96); m.rotation.x = -Math.PI / 2; (m.material as THREE.MeshStandardMaterial).envMapIntensity = 0.15;
    if (round) { const a = w / 2, b = d / 2, o = new THREE.Shape(); o.moveTo(-a + round, -b); o.lineTo(a - round, -b); o.absarc(a - round, -b + round, round, -Math.PI / 2, 0, false); o.absarc(a - round, b - round, round, 0, Math.PI / 2, false); o.absarc(-a + round, b - round, round, Math.PI / 2, Math.PI, false); o.absarc(-a + round, -b + round, round, Math.PI, Math.PI * 1.5, false); const g = new THREE.ShapeGeometry(o, 14), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / d + 0.5); m.geometry.dispose(); m.geometry = g; this.add(new THREE.ExtrudeGeometry(o, { depth: 0.012, bevelEnabled: false, curveSegments: 14 }).rotateX(-Math.PI / 2), [0.3, 0.24, 0.17], x, 0.002, z); return; }
    this.add(box(w + 0.01, 0.012, d + 0.01), [0.3, 0.24, 0.17], x, 0.007, z); for (const k of [-1, 1]) for (let i = 0; i < 60; i++) this.add(box(0.05, 0.006, 0.008), [0.7, 0.62, 0.47], x + k * (w / 2 + 0.02), 0.006, z - d / 2 + ((i + 0.5) * d) / 60); }
  /** A picture in a moulded frame, a little off the wall. */
  picture(t: THREE.Texture, w: number, h: number, x: number, y: number, z = B + 0.02, frame: V = OAK): void { const f = 0.055; for (const k of [-1, 1]) { this.add(soft(f, h + f * 2, 0.065, 0.014), frame, x + k * (w / 2 + f / 2), y, z + 0.01); this.add(soft(w + f * 2, f, 0.065, 0.014), frame, x, y + k * (h / 2 + f / 2), z + 0.01); } this.add(box(w, h, 0.01), [0.85, 0.82, 0.74], x, y, z + 0.012); this.flat(t, w - 0.05, h - 0.05, x, y, z + 0.02); }
  finish(): THREE.Group {
    const g = this.group, all = new THREE.Mesh(this.s.geometry(), wood(this.tint)); all.receiveShadow = true; g.add(all); if (this.any.lit) g.add(new THREE.Mesh(this.lit.geometry(), new THREE.MeshBasicMaterial({ color: WARM.clone().multiplyScalar(1.45) })));
    if (this.any.shine) g.add(new THREE.Mesh(this.shine.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.85, roughness: 0.28 })));
    if (this.pools.length) { const [c, x] = canvas(128, 128), f = x.createRadialGradient(64, 64, 0, 64, 64, 64); f.addColorStop(0, 'rgba(255,214,150,.62)'); f.addColorStop(0.35, 'rgba(255,200,130,.26)'); f.addColorStop(1, 'rgba(255,190,120,0)'); x.fillStyle = f; x.fillRect(0, 0, 128, 128); const m = new THREE.MeshBasicMaterial({ map: texture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), one = new THREE.PlaneGeometry(1, 1); for (const [x, y, z, w, h] of this.pools) { const p = new THREE.Mesh(one, m); p.position.set(x, y, z); p.scale.set(w, h, 1); p.renderOrder = 2; g.add(p); } }
    return g;
  }
}

/** Walls panelled to the waist, a rail, a cornice, and a ceiling with beams. `gap` leaves the back wall open between two places, up to a height. */
export function shell(f: Fit, upper: V, panel: V, waist: number, gap: [number, number, number] | null, ceiling: V, beam: V): void {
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
export function sconce(f: Fit, x: number, y: number, z = B): void { f.metal(cyl(0.045, 0.045, 0.02, 20), x, y - 0.09, z + 0.015, Math.PI / 2); f.metal(cyl(0.008, 0.008, 0.13, 10), x, y - 0.09, z + 0.075, Math.PI / 2); f.metal(cyl(0.009, 0.009, 0.1, 10), x, y - 0.045, z + 0.135); f.lamp(new THREE.CylinderGeometry(0.06, 0.1, 0.15, 24, 1), x, y + 0.05, z + 0.135); f.metal(new THREE.TorusGeometry(0.1, 0.004, 6, 24).rotateX(Math.PI / 2), x, y - 0.025, z + 0.135); f.pool(x, y + 0.05, z + 0.012, 1.5, 1.7); }
/** A lantern on a rod: a green shade with a bright mouth. */
export function pendant(f: Fit, x: number, z: number, y = 2.3, shade: V = DEEP): void { f.metal(cyl(0.007, 0.007, TOP - y - 0.1, 8), x, (TOP + y) / 2 + 0.05, z); f.metal(cyl(0.05, 0.05, 0.02, 20), x, TOP - 0.01, z); f.add(new THREE.CylinderGeometry(0.05, 0.23, 0.17, 32, 1, true), shade, x, y, z); f.metal(new THREE.TorusGeometry(0.23, 0.006, 8, 36).rotateX(Math.PI / 2), x, y - 0.085, z); f.lamp(new THREE.SphereGeometry(0.075, 20, 14), x, y - 0.05, z); }
/** Hanging cloth between two heights, in soft folds, closed or drawn to a side. */
export function curtain(w: number, h: number, folds: number, depth = 0.035, waist = 0): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h, folds * 10, waist ? 16 : 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w + 0.5, y = p.getY(i) / h, a = u * folds * Math.PI * 2, tie = waist ? 1 - waist * Math.exp(-(((y + 0.12) / 0.2) ** 2)) - waist * 0.25 * Math.max(0, -y) : 1; p.setXYZ(i, (u - 0.5) * w * tie + Math.sin(a * 2) * 0.006, p.getY(i), Math.sin(a) * depth + Math.sin(a * 0.5 + 1) * depth * 0.3); } g.computeVertexNormals(); return g;
}

/** The names over the desk: the club, and its two nines. */
export const honours = (site: SiteId, kind: string, plate: Look['plate']): THREE.CanvasTexture => { const { name, nines } = SITES[site]; return lettering([[name.toUpperCase(), name.length > 12 ? 58 : name.length > 8 ? 74 : 84, 'serif'], [kind, 34, 'sans'], ...nines.map((n): [string, number, 'serif'] => [`${ROUTES[n].name}  ·  Par ${cardOf(n).par}`, 34, 'serif'])], 720, 400, ...plate); };

/** How a club finishes its rooms. */
export interface Look {
  tint: V; /** Its metal. */ cast: V; wood: V; /** The lockers and the booth. */ lockers: V; /** For the finer furniture. */ rich: V; hide: V; accent: V; /** Behind the curtain. */ back: V; drape: V; hem: V; /** Ground, letters and line of its signs. */ plate: [string, string, string];
  shop(f: Fit): void; fitting(f: Fit): void; light(f: Fit, x: number, y: number, z?: number): void; hang(f: Fit, x: number, z: number, y?: number): void;
}
