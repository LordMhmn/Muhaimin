/** Golf bags: the barrel with its maker's pattern, and in it the very clubs its owner plays with. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CLUBS } from '../../shared/clubs';
import { KINDS, carried, modelOf, type BrandId, type Kit } from '../../shared/gear';
import { HEAD_SLOTS, bagOf, makerOf, partsOf, type MakerId, type Stuff } from '../../shared/stuff';
import { CLUB_MATERIALS, club3d } from './ClubModel';
import { Sculpt, rgb, shade, type RGB } from './body';
import { badges, emblem, writeName } from './brand';
import { headcover } from './covers';

type P3 = [number, number, number];
const BLACK: RGB = [0.022, 0.023, 0.026], INSIDE: RGB = [0.006, 0.006, 0.007];
/** Height of the rim, and the width at the top and the bottom. */
const SHAPES = { staff: { h: 0.74, top: 0.152, foot: 0.142 }, stand: { h: 0.72, top: 0.128, foot: 0.108 }, club: { h: 0.72, top: 0.14, foot: 0.128 } } as const;
const pipe = (pts: P3[], r: number, n = 20) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.5), n, r, 8);
const soft3 = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 4, r);

// ---------------------------------------------------------------- the pattern
const cloths = new Map<string, THREE.MeshStandardMaterial>();
/** The barrel unrolled: the side that faces away from the golfer is in the middle, the rim along the top. */
function cloth(id: string, look: Colours): THREE.MeshStandardMaterial {
  const key = id + look.panel + look.trim, had = cloths.get(key); if (had) return had; const p = partsOf(id)!, { brand, cut } = bagOf(p.style)!, b = { name: makerOf(brand).name, accent: look.trim }, W = 768, H = 512, c = document.createElement('canvas'), pale = parseInt(p.colour.slice(1, 3), 16) > 160, ink = pale ? '#17191d' : '#eceef0', second = look.panel ?? ink; c.width = W; c.height = H; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 6; t.wrapS = THREE.RepeatWrapping;
  const draw = () => {
    const g = c.getContext('2d')!; g.fillStyle = p.colour; g.fillRect(0, 0, W, H); g.fillStyle = pale ? 'rgba(0,0,0,.03)' : 'rgba(255,255,255,.025)'; for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 2);
    PATTERN[brand]?.(g, W, H, b.accent, second, cut === 'staff');
    // Name down the front on the big bag, across the shoulder of the light one.
    if (cut === 'staff') { g.save(); g.translate(W / 2, H * 0.335); g.rotate(-Math.PI / 2); writeName(g, brand, b.name, 0, 0, 72, ink, H * 0.32); g.restore(); emblem(g, brand, W / 2, H * 0.095, 58, b.accent); for (const x of [W * 0.2, W * 0.8]) emblem(g, brand, x, H * 0.18, 84, ink); }
    else { writeName(g, brand, b.name, W / 2, H * 0.2, 54, ink, W * 0.3); for (const x of [W * 0.18, W * 0.82]) { emblem(g, brand, x, H * 0.24, 70, b.accent); } }
    t.needsUpdate = true;
  };
  draw(); void document.fonts.ready.then(draw); const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, envMapIntensity: 0.7 }); keep(cloths, key, m, (o) => { o.map?.dispose(); o.dispose(); }); return m;
}
/** Second colour and trim; without a second colour the parts are made as the maker does. */
interface Colours { panel: string | null; trim: string }
/** Trying on every colour there is should not fill the memory. What is let go is simply sent to the graphics card again if it is still in use. */
function keep<T>(all: Map<string, T>, key: string, one: T, drop: (o: T) => void): void { if (all.size >= 40) { const [k, o] = all.entries().next().value!; drop(o); all.delete(k); } all.set(key, one); }
type Paint = (g: CanvasRenderingContext2D, W: number, H: number, accent: string, ink: string, big: boolean) => void;
const PATTERN: Partial<Record<MakerId, Paint>> = {
  // Contrast panels down the sides, stitched.
  tailor: (g, W, H, accent, ink) => { g.fillStyle = ink; for (const x of [0.06, 0.7]) g.fillRect(W * x, 0, W * 0.24, H); g.globalCompositeOperation = 'multiply'; g.globalCompositeOperation = 'source-over'; g.fillStyle = accent; for (const x of [0.06, 0.29, 0.7, 0.93]) g.fillRect(W * x, 0, 7, H); g.strokeStyle = accent; g.setLineDash([9, 7]); g.lineWidth = 2; for (const x of [0.08, 0.275, 0.72, 0.915]) { g.beginPath(); g.moveTo(W * x + 4, 0); g.lineTo(W * x + 4, H); g.stroke(); } g.setLineDash([]); },
  // Chevrons rising from the foot.
  pong: (g, W, H, accent, ink) => { g.lineJoin = 'miter'; for (const [y, w, c] of [[0.98, 34, accent], [0.84, 12, ink], [0.76, 5, accent]] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (let i = 0; i <= 6; i++) { const x = (i / 6) * W, d = i % 2 ? 0 : H * 0.17; if (i) g.lineTo(x, H * y - H * 0.17 + d); else g.moveTo(x, H * y - H * 0.17 + d); } g.stroke(); } },
  // Pinstripes and one red band under the rim.
  tight: (g, W, H, accent, ink) => { g.globalAlpha = 0.3; g.fillStyle = ink; for (let x = 0; x < W; x += 32) if (Math.abs(x - W / 2) > 90) g.fillRect(x, 0, 2, H); g.globalAlpha = 1; g.fillStyle = accent; g.fillRect(0, 0, W, 20); g.fillRect(0, H - 34, W, 10); },
  // A gold line of hills under a wide sky.
  faraway: (g, W, H, accent, ink, big) => { const f = g.createLinearGradient(0, H, 0, H * 0.35); f.addColorStop(0, '#2a5688'); f.addColorStop(1, 'rgba(42,86,136,0)'); g.fillStyle = f; g.fillRect(0, 0, W, H); g.strokeStyle = accent; for (const [w, d] of [[14, 0], [4, 24], [2, 40]]) { g.lineWidth = w; g.beginPath(); for (let i = 0; i <= 64; i++) { const x = (i / 64) * W, y = H * 0.86 - d - Math.sin((i / 64) * Math.PI * 4) * H * 0.05; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); } if (!big) { g.fillStyle = ink; g.fillRect(0, 0, W, 6); } },
  // Scales, thinning out toward the rim.
  komodo: (g, W, H, accent) => { const s = 32; for (let j = 0; j < 12; j++) for (let i = -1; i <= W / s; i++) { const x = i * s + (j % 2) * (s / 2), y = H - j * 26; g.globalAlpha = Math.max(0, 0.95 - j * 0.085) * (Math.abs(x + s / 2 - W / 2) < 60 ? 0.3 : 1); g.fillStyle = accent; g.beginPath(); g.moveTo(x + 2, y); g.quadraticCurveTo(x + 3, y - 22, x + s / 2, y - 32); g.quadraticCurveTo(x + s - 3, y - 22, x + s - 2, y); g.closePath(); g.fill(); } g.globalAlpha = 1; },
  // Rings spreading on still water.
  mizumi: (g, W, H, accent, ink) => { g.lineWidth = 3; for (const x of [0.2, 0.8]) for (let r = 1; r < 9; r++) { g.globalAlpha = 0.85 - r * 0.09; g.strokeStyle = r % 3 ? accent : ink; g.beginPath(); g.ellipse(W * x, H * 0.74, r * 21, r * 11, 0, 0, 7); g.stroke(); } g.globalAlpha = 1; g.fillStyle = accent; g.fillRect(0, 0, W, 9); },
  // Sashes from the shoulder to the foot.
  wilsown: (g, W, H, accent, ink) => { for (const x of [0.02, 0.52]) for (const [d, w, c] of [[0, 46, ink], [66, 16, accent], [96, 6, ink]] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(W * x + d + 230, -20); g.lineTo(W * x + d, H + 20); g.stroke(); } },
  // Woven bands, as on a blanket.
  tacomo: (g, W, H, accent, ink) => { const zig = (y: number, h: number, n: number, c: string) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, y); for (let i = 0; i <= n * 2; i++) g.lineTo((i / (n * 2)) * W, y + (i % 2 ? h : 0)); g.lineTo(W, y + h + 9); for (let i = n * 2; i >= 0; i--) g.lineTo((i / (n * 2)) * W, y + (i % 2 ? h : 0) + 13); g.closePath(); g.fill(); }; for (const [y, c] of [[0.5, ink], [0.56, accent], [0.62, ink]] as const) zig(H * y, 20, 16, c); g.fillStyle = accent; for (let i = 0; i < 24; i++) { const x = ((i + 0.5) / 24) * W, y = H * 0.78; g.beginPath(); g.moveTo(x, y - 15); g.lineTo(x + 11, y); g.lineTo(x, y + 15); g.lineTo(x - 11, y); g.fill(); } g.fillStyle = ink; g.fillRect(0, H * 0.84, W, 6); g.fillRect(0, H * 0.715, W, 6); },
  // Mown stripes.
  cleave: (g, W, H, accent, ink) => { for (let i = 0; i < 16; i += 2) { g.globalAlpha = 0.2; g.fillStyle = ink; g.beginPath(); g.moveTo((i / 16) * W, H * 0.45); g.lineTo(((i + 1) / 16) * W, H * 0.45); g.lineTo(((i + 1) / 16) * W, H); g.lineTo((i / 16) * W, H); g.fill(); } g.globalAlpha = 1; g.fillStyle = accent; g.fillRect(0, H * 0.45 - 12, W, 12); g.fillRect(0, H * 0.45 - 22, W, 4); },
  // One big star, cut by the seams.
  shrixon: (g, W, H, accent, ink) => { const star = (x: number, y: number, r: number) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, q = i % 2 ? r * 0.42 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); }; for (const x of [0.2, 0.8]) { g.fillStyle = accent; star(W * x, H * 0.66, 118); g.fill(); g.strokeStyle = ink; g.lineWidth = 5; star(W * x, H * 0.66, 142); g.stroke(); } g.fillStyle = ink; g.fillRect(0, 0, W, 8); },
  // Honeycomb, fading upward.
  pxxl: (g, W, H, accent, ink) => { const s = 24; g.lineWidth = 2.5; for (let j = 0; j < 14; j++) for (let i = 0; i <= W / (s * 1.732); i++) { const x = i * s * 1.7455 + (j % 2) * s * 0.866, y = H - j * s * 1.5, o = 0.95 - j * 0.085; if (o <= 0) continue; g.globalAlpha = o; g.beginPath(); for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + Math.PI / 6; g.lineTo(x + Math.cos(a) * s * 0.9, y + Math.sin(a) * s * 0.9); } g.closePath(); if ((i * 7 + j * 5) % 11 === 0) { g.fillStyle = accent; g.fill(); } g.strokeStyle = ink; g.stroke(); } g.globalAlpha = 1; },
  // Waves of fans.
  hohma: (g, W, H, accent, ink) => { const r = 32; g.lineWidth = 2.5; for (let j = 0; j < 9; j++) for (let i = 0; i <= W / (r * 2); i++) { const x = i * r * 2 + (j % 2) * r, y = H - 128 + j * 16; for (const [k, c] of [[1, accent], [0.68, ink], [0.36, accent]] as const) { g.strokeStyle = c; g.beginPath(); g.arc(x, y, r * k, Math.PI, 0); g.stroke(); } } g.fillStyle = accent; g.fillRect(0, H * 0.7 - 6, W, 4); g.fillRect(0, 0, W, 12); },
  // Little faces, scattered as if thrown.
  malbun: (g, W, H, accent, ink, big) => { let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let j = 0; j < 6; j++) for (let i = 0; i < 9; i++) { const x = ((i + (j % 2) / 2 + 0.25) / 9) * W, y = H * 0.1 + j * 84; if (Math.abs(x - W / 2) < 110 && y < H * (big ? 0.62 : 0.36)) continue; g.save(); g.translate(x, y); g.rotate((r() - 0.5) * 0.9); emblem(g, 'malbun', 0, 0, 50, (i + j) % 2 ? accent : ink); g.restore(); } },
  // Quarters of a ball, each its own colour.
  jfour: (g, W, H, accent, ink) => { const R = 128; for (const x of [0.19, 0.81]) { const c = [accent, ink, accent, ink]; c.forEach((k, i) => { g.fillStyle = k; g.beginPath(); g.moveTo(W * x, H * 0.62); g.arc(W * x, H * 0.62, R, (i * Math.PI) / 2, ((i + 1) * Math.PI) / 2); g.fill(); }); } g.fillStyle = accent; g.fillRect(0, 0, W, 14); g.fillStyle = ink; g.fillRect(0, H - 40, W, 14); },
  // Three stripes that will not run straight.
  gudgud: (g, W, H, accent, ink) => { for (const [d, w, c] of [[0, 34, accent], [42, 22, ink], [74, 12, accent]] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (let i = 0; i <= 96; i++) { const x = (i / 96) * W, y = H * 0.62 + d + Math.sin((i / 96) * Math.PI * 4) * H * 0.115; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); } },
  // Argyle.
  manner: (g, W, H, accent, ink) => { const w = W / 10, h = 104; for (let j = 0; j < 4; j++) for (let i = 0; i < 10; i++) { const x = (i + 0.5) * w, y = H * 0.4 + j * h * 0.5 + (i % 2) * 0; if ((i + j) % 2) continue; g.fillStyle = (j + (i >> 1)) % 2 ? accent : ink; g.globalAlpha = 0.85; g.beginPath(); g.moveTo(x, y - h / 2); g.lineTo(x + w / 2 + 14, y); g.lineTo(x, y + h / 2); g.lineTo(x - w / 2 - 14, y); g.fill(); } g.globalAlpha = 1; g.strokeStyle = accent; g.lineWidth = 1.5; g.setLineDash([6, 5]); for (let i = -4; i < 14; i++) for (const k of [-1, 1]) { g.beginPath(); g.moveTo(i * w, H * 0.3); g.lineTo(i * w + k * H * 0.98, H * 1.0); g.stroke(); } g.setLineDash([]); },
  // Facets, like cut slate.
  greysome: (g, W, H, accent, ink) => { let s = 23; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, n = 12, m = 8, at = Array.from({ length: (n + 1) * (m + 1) }, (_, k) => { const i = k % (n + 1), j = Math.floor(k / (n + 1)), e = i === 0 || i === n; return [((i + (e ? 0 : (r() - 0.5) * 0.7)) / n) * W, H * 0.36 + ((j + (r() - 0.5) * 0.6) / m) * H * 0.68]; }); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) for (const t of [[0, 1, n + 1], [1, n + 2, n + 1]]) { const q = t.map((k) => at[j * (n + 1) + i + k]), o = r(); g.fillStyle = o > 0.86 ? accent : ink; g.globalAlpha = (o > 0.86 ? 0.9 : 0.06 + o * 0.42) * Math.min(1, (j + 1) / 3); g.beginPath(); q.forEach(([x, y]) => g.lineTo(x, y)); g.fill(); } g.globalAlpha = 1; },
  // Varsity hoops over a chequered foot.
  eastslice: (g, W, H, accent, ink, big) => { const d = big ? 0.12 : 0; for (const [y, h, c] of [[0.42, 34, accent], [0.5, 10, ink], [0.535, 34, accent]] as const) { g.fillStyle = c; g.fillRect(0, H * (y + d), W, h); } const s = 32; for (let j = 0; j < 4; j++) for (let i = 0; i < W / s; i++) { g.fillStyle = (i + j) % 2 ? ink : accent; if ((i + j) % 2) g.fillRect(i * s, H - (j + 1) * s, s, s); } },
  // Quilted, with a leather band.
  vassal: (g, W, H, accent, ink, big) => { const top = H * (big ? 0.57 : 0.4); g.strokeStyle = ink; g.globalAlpha = 0.42; g.lineWidth = 2.5; for (let i = -12; i < 24; i++) for (const k of [-1, 1]) { g.beginPath(); g.moveTo(i * 48, top); g.lineTo(i * 48 + k * (H - top), H); g.stroke(); } g.globalAlpha = 1; g.fillStyle = accent; g.fillRect(0, top - 30, W, 30); g.fillRect(0, 0, W, 16); g.strokeStyle = ink; g.lineWidth = 1.5; g.setLineDash([7, 6]); for (const y of [25, 5]) { g.beginPath(); g.moveTo(0, top - y); g.lineTo(W, top - y); g.stroke(); } g.setLineDash([]); },
  // Something pale rising from the foot.
  ghosted: (g, W, H, accent, ink) => { const f = g.createLinearGradient(0, H, 0, H * 0.4); f.addColorStop(0, ink); f.addColorStop(1, ink + '00'); g.globalAlpha = 0.5; g.fillStyle = f; g.fillRect(0, H * 0.4, W, H * 0.6); g.globalAlpha = 1; for (const [x, y, s, c] of [[0.17, 0.7, 170, accent], [0.83, 0.7, 170, accent], [0.33, 0.86, 74, ink], [0.67, 0.86, 74, ink], [0.02, 0.86, 74, ink], [0.98, 0.86, 74, ink]] as const) emblem(g, 'ghosted', W * x, H * y, s, c); },
};

// ---------------------------------------------------------------- the clubs in it
interface Sorts { soft: THREE.BufferGeometry; metal: THREE.BufferGeometry; gloss: THREE.BufferGeometry | null; /** The lettering, by whose it is. */ badge: [BrandId, THREE.BufferGeometry][] }
const sets = new Map<string, Sorts>();
/** Longest at the back, as a caddie packs them: woods, then irons, then wedges and the putter to the front. */
const STAND: Record<string, [x: number, z: number, turn: number]> = { DR: [-0.062, -0.085, 2.5], '3W': [0.012, -0.1, 1.45], '5W': [0.076, -0.066, 0.7], '4H': [-0.092, -0.02, 2.95], '4I': [-0.032, -0.026, 1.9], '5I': [0.032, -0.022, 1.2], '6I': [0.092, -0.004, 0.25], '7I': [-0.074, 0.038, 3.4], '8I': [-0.014, 0.036, -1.9], '9I': [0.05, 0.046, -0.5], PW: [-0.04, 0.09, 4.1], GW: [-0.092, 0.07, 3.7], SW: [0.026, 0.096, -1.2], LW: [-0.004, 0.066, 1.7], '7W': [0.044, -0.082, 1.1], '3H': [-0.066, -0.052, 2.7], '5H': [-0.062, 0.006, 2.2], PT: [0.09, 0.076, -0.35] };
/** Covers take more room than bare heads. */
const COVERED: Record<string, [number, number]> = { DR: [-0.066, -0.094], '3W': [0.036, -0.108], '5W': [0.1, -0.052], '7W': [0.052, -0.052], '3H': [-0.11, -0.03], '4H': [-0.112, -0.01], '5H': [-0.1, 0.04], PT: [0.096, 0.062] };
type Heads = Partial<Record<keyof typeof HEAD_SLOTS, string>>;
function clubsIn(kit: Kit, rim: number, wide: number, fine: boolean, heads: Heads): Sorts {
  const key = `${JSON.stringify([KINDS.map(([k]) => kit[k] ?? ''), carried(kit), heads])}${rim}${wide}${fine}`, had = sets.get(key); if (had) return had; const all: Record<keyof Sorts, THREE.BufferGeometry[]> = { soft: [], metal: [], gloss: [], badge: [] }, marks = new Map<BrandId, THREE.BufferGeometry[]>(), own = carried(kit);
  for (const c of CLUBS) {
    if (!own.includes(c.id)) continue; const model = modelOf(kit[c.kind]), [x, z, turn] = STAND[c.id], g = club3d(c.id, model, fine ? 'show' : 'bag'), up = rim + 0.1 + (c.length - 0.9) * 0.72, k = wide / 0.14;
    // Upside down, leaning out a little, its head just over the rim.
    const cover = partsOf(heads[c.kind as keyof Heads]); if (cover) {
      const n = own.filter((o) => CLUBS.find((q) => q.id === o)!.kind === c.kind).indexOf(c.id), [cx, cz] = COVERED[c.id] ?? [x, z], y = up + (c.kind === 'driver' ? 0.05 : c.kind === 'putter' ? 0.012 : -n * 0.05 - (c.kind === 'hybrid' ? 0.045 : 0)), kind = c.kind as keyof Heads;
      const g = headcover(kind, cover.style, cover.colour, y - rim + 0.03).clone().applyMatrix4(new THREE.Matrix4().makeTranslation(cx * k, y, cz * k).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(cz * 0.8, cx * 3.2, -cx * 1.6, 'YXZ')))); all.soft.push(g); continue;
    }
    const m = new THREE.Matrix4().makeTranslation(x * k, up, z * k).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(z * 0.9, 0, -x * 0.9))).multiply(new THREE.Matrix4().makeRotationY(turn)).multiply(new THREE.Matrix4().makeRotationX(Math.PI)).multiply(new THREE.Matrix4().makeTranslation(0, c.length, 0));
    for (const s of ['soft', 'metal', 'gloss', 'badge'] as const) { const q = g[s]; if (!q) continue; const p = q.clone().applyMatrix4(m); all[s].push(p); if (s === 'badge') marks.set(model!.brand, [...(marks.get(model!.brand) ?? []), p]); }
  }
  const join = (l: THREE.BufferGeometry[]) => (l.length ? mergeGeometries(l) : null), out = { soft: join(all.soft)!, metal: join(all.metal)!, gloss: join(all.gloss), badge: [...marks].map(([b, l]): [BrandId, THREE.BufferGeometry] => [b, mergeGeometries(l)]) }; for (const l of Object.values(all)) for (const g of l) g.dispose(); keep(sets, key, out, (o) => { for (const g of [o.soft, o.metal, o.gloss, ...o.badge.map(([, b]) => b)]) g?.dispose(); }); return out;
}

const sewn = new Map<string, { soft: THREE.BufferGeometry; wall: THREE.BufferGeometry }>();
/** Everything sewn on: the rim and its dividers, pockets, strap, and legs on the light one. */
function trims(cut: keyof typeof SHAPES, colour: RGB, accent: RGB, second: RGB | null, key: string): { soft: THREE.BufferGeometry; wall: THREE.BufferGeometry } {
  const had = sewn.get(key); if (had) return had; const { h, top, foot } = SHAPES[cut], s = new Sculpt(), flat: P3 = [Math.PI / 2, 0, 0], dark = second ?? shade(colour, 0.72);
  s.add(new THREE.TorusGeometry(top, 0.014, 10, 34), cut === 'club' ? BLACK : accent, [0, h, 0], flat).add(new THREE.TorusGeometry(foot + 0.001, 0.013, 8, 34), BLACK, [0, 0.018, 0], flat).add(new THREE.CylinderGeometry(top * 0.97, top * 0.97, 0.004, 30), INSIDE, [0, h - 0.03, 0]);
  for (const a of [0, 1.05, 2.09]) s.add(soft3(top * 1.92, 0.016, 0.008, 0.003), shade(BLACK, 2), [0, h - 0.004, 0], [0, a, 0]);
  if (cut === 'staff') {
    s.add(soft3(0.185, 0.3, 0.075, 0.034), colour, [0, 0.2, foot + 0.008]).add(soft3(0.16, 0.012, 0.012, 0.004), accent, [0, 0.33, foot + 0.045]).add(soft3(0.05, 0.36, 0.13, 0.024), dark, [-foot - 0.004, 0.3, 0.0]).add(soft3(0.05, 0.36, 0.13, 0.024), dark, [foot + 0.004, 0.3, 0.0]);
    s.add(pipe([[top - 0.01, h - 0.05, 0.03], [top + 0.07, h - 0.14, 0.02], [foot + 0.08, 0.36, 0.0], [foot + 0.012, 0.22, 0]], 0.014), dark);
  } else {
    s.add(soft3(0.15, 0.26, 0.062, 0.028), dark, [0, 0.19, foot + 0.006]).add(soft3(0.12, 0.1, 0.045, 0.02), colour, [0, 0.42, foot + 0.018]).add(soft3(0.13, 0.008, 0.01, 0.003), accent, [0, 0.305, foot + 0.034]);
    s.add(pipe([[top, h - 0.08, 0.02], [top + 0.055, h - 0.19, 0.015], [top + 0.05, 0.36, 0.01], [foot, 0.24, 0]], 0.012), cut === 'club' ? BLACK : accent);
    if (cut === 'stand') for (const q of [-1, 1]) s.add(pipe([[q * 0.045, h - 0.05, -top + 0.004], [q * 0.06, 0.34, -foot - 0.012], [q * 0.066, 0.02, -foot + 0.002]], 0.0062), [0.35, 0.36, 0.38]).add(new THREE.CapsuleGeometry(0.0085, 0.022, 4, 8), BLACK, [q * 0.066, 0.018, -foot + 0.002]);
  }
  // Open at the top; u runs right round with the middle of the picture toward +Z.
  const wall = new THREE.CylinderGeometry(top, foot, h, 40, 6, true, -Math.PI).translate(0, h / 2, 0), v = wall.attributes.position; for (let i = 0; i < v.count; i++) { const y = v.getY(i) / h, k = 1 + 0.035 * Math.sin(Math.PI * y) ; v.setX(i, v.getX(i) * k); v.setZ(i, v.getZ(i) * k); } wall.computeVertexNormals();
  const out = { soft: s.geometry(), wall }; keep(sewn, key, out, (o) => { o.soft.dispose(); o.wall.dispose(); }); return out;
}
const softMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, envMapIntensity: 0.65 }), plain = new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: 0.6, envMapIntensity: 0.65 });

/** Stands on y = 0 with its pockets toward +Z. */
export class BagModel extends THREE.Group {
  private made = '';
  constructor(private shadows: boolean, private fine = false) { super(); }
  /** The bag and its headcovers as the shop knows them; without a bag it is the club's own. */
  pack(stuff: Stuff | undefined, kit: Kit = {}, full = true): void {
    const id = stuff?.bag, style = id?.split(':')[1], part = (s: 'panel' | 'trim') => { const q = partsOf(stuff?.[s]); return q && q.style === style ? q.colour : null; }, heads: Heads = Object.fromEntries(Object.entries(HEAD_SLOTS).flatMap(([k, s]) => (stuff?.[s] ? [[k, stuff[s]]] : [])));
    const key = `${id}${part('panel')}${part('trim')}${JSON.stringify([kit, heads])}${full}`; if (key === this.made) return; this.made = key; this.clear(); const p = partsOf(id), b = p && bagOf(p.style), cut = b?.cut ?? 'club', colour: RGB = p ? rgb(p.colour) : [0.028, 0.029, 0.033], look: Colours = { panel: part('panel'), trim: part('trim') ?? (b ? makerOf(b.brand).accent : '#17191d') }, g = trims(cut, colour, b ? rgb(look.trim) : BLACK, look.panel ? rgb(look.panel) : null, `${id ?? ''}${look.panel}${look.trim}`);
    const put = (geo: THREE.BufferGeometry | null, m: THREE.Material) => { if (!geo) return; const o = new THREE.Mesh(geo, m); o.castShadow = this.shadows && !m.transparent; o.receiveShadow = true; this.add(o); };
    put(g.soft, softMat); put(g.wall, b ? cloth(id!, look) : plain); if (!full) return; const c = clubsIn(kit, SHAPES[cut].h, SHAPES[cut].top, this.fine, heads); put(c.soft, CLUB_MATERIALS.soft); put(c.metal, CLUB_MATERIALS.metal); put(c.gloss, CLUB_MATERIALS.gloss); for (const [who, geo] of c.badge) put(geo, badges(who));
  }
}
