/** Golf bags: the barrel with its maker's pattern, and in it the very clubs its owner plays with. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CLUBS } from '../../shared/clubs';
import { KINDS, brandOf, carried, modelOf, type BrandId, type Kit } from '../../shared/gear';
import { bagOf, partsOf } from '../../shared/stuff';
import { CLUB_MATERIALS, club3d } from './ClubModel';
import { Sculpt, rgb, shade, type RGB } from './body';
import { badges, emblem, writeName } from './brand';

type P3 = [number, number, number];
const BLACK: RGB = [0.022, 0.023, 0.026], INSIDE: RGB = [0.006, 0.006, 0.007];
/** Height of the rim, and the width at the top and the bottom. */
const SHAPES = { staff: { h: 0.74, top: 0.152, foot: 0.142 }, stand: { h: 0.72, top: 0.128, foot: 0.108 }, club: { h: 0.72, top: 0.14, foot: 0.128 } } as const;
const pipe = (pts: P3[], r: number, n = 20) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.5), n, r, 8);
const soft3 = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 4, r);

// ---------------------------------------------------------------- the pattern
const cloths = new Map<string, THREE.MeshStandardMaterial>();
/** The barrel unrolled: the side that faces away from the golfer is in the middle, the rim along the top. */
function cloth(id: string): THREE.MeshStandardMaterial {
  const had = cloths.get(id); if (had) return had; const p = partsOf(id)!, { brand, cut } = bagOf(p.style)!, b = brandOf(brand), W = 768, H = 512, c = document.createElement('canvas'), pale = parseInt(p.colour.slice(1, 3), 16) > 160, ink = pale ? '#17191d' : '#eceef0'; c.width = W; c.height = H; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 6; t.wrapS = THREE.RepeatWrapping;
  const draw = () => {
    const g = c.getContext('2d')!; g.fillStyle = p.colour; g.fillRect(0, 0, W, H); g.fillStyle = pale ? 'rgba(0,0,0,.03)' : 'rgba(255,255,255,.025)'; for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 2);
    PATTERN[brand]?.(g, W, H, b.accent, ink, cut === 'staff');
    // Name down the front on the big bag, across the shoulder of the light one.
    if (cut === 'staff') { g.save(); g.translate(W / 2, H * 0.335); g.rotate(-Math.PI / 2); writeName(g, brand, b.name, 0, 0, 72, ink, H * 0.32); g.restore(); emblem(g, brand, W / 2, H * 0.095, 58, b.accent); for (const x of [W * 0.2, W * 0.8]) emblem(g, brand, x, H * 0.18, 84, ink); }
    else { writeName(g, brand, b.name, W / 2, H * 0.2, 54, ink, W * 0.3); for (const x of [W * 0.18, W * 0.82]) { emblem(g, brand, x, H * 0.24, 70, b.accent); } }
    t.needsUpdate = true;
  };
  draw(); void document.fonts.ready.then(draw); const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, envMapIntensity: 0.7 }); cloths.set(id, m); return m;
}
type Paint = (g: CanvasRenderingContext2D, W: number, H: number, accent: string, ink: string, big: boolean) => void;
const PATTERN: Partial<Record<BrandId, Paint>> = {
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
};

// ---------------------------------------------------------------- the clubs in it
interface Sorts { soft: THREE.BufferGeometry; metal: THREE.BufferGeometry; gloss: THREE.BufferGeometry | null; /** The lettering, by whose it is. */ badge: [BrandId, THREE.BufferGeometry][] }
const sets = new Map<string, Sorts>();
/** Longest at the back, as a caddie packs them: woods, then irons, then wedges and the putter to the front. */
const STAND: Record<string, [x: number, z: number, turn: number]> = { DR: [-0.062, -0.085, 2.5], '3W': [0.012, -0.1, 1.45], '5W': [0.076, -0.066, 0.7], '4H': [-0.092, -0.02, 2.95], '4I': [-0.032, -0.026, 1.9], '5I': [0.032, -0.022, 1.2], '6I': [0.092, -0.004, 0.25], '7I': [-0.074, 0.038, 3.4], '8I': [-0.014, 0.036, -1.9], '9I': [0.05, 0.046, -0.5], PW: [-0.04, 0.09, 4.1], GW: [-0.092, 0.07, 3.7], SW: [0.026, 0.096, -1.2], LW: [-0.004, 0.066, 1.7], '7W': [0.044, -0.082, 1.1], '3H': [-0.066, -0.052, 2.7], '5H': [-0.062, 0.006, 2.2], PT: [0.09, 0.076, -0.35] };
function clubsIn(kit: Kit, rim: number, wide: number, fine: boolean): Sorts {
  const key = `${JSON.stringify([KINDS.map(([k]) => kit[k] ?? ''), carried(kit)])}${rim}${wide}${fine}`, had = sets.get(key); if (had) return had; const all: Record<keyof Sorts, THREE.BufferGeometry[]> = { soft: [], metal: [], gloss: [], badge: [] }, marks = new Map<BrandId, THREE.BufferGeometry[]>(), own = carried(kit);
  for (const c of CLUBS) {
    if (!own.includes(c.id)) continue; const model = modelOf(kit[c.kind]), [x, z, turn] = STAND[c.id], g = club3d(c.id, model, fine ? 'show' : 'bag'), up = rim + 0.1 + (c.length - 0.9) * 0.72, k = wide / 0.14;
    // Upside down, leaning out a little, its head just over the rim.
    const m = new THREE.Matrix4().makeTranslation(x * k, up, z * k).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(z * 0.9, 0, -x * 0.9))).multiply(new THREE.Matrix4().makeRotationY(turn)).multiply(new THREE.Matrix4().makeRotationX(Math.PI)).multiply(new THREE.Matrix4().makeTranslation(0, c.length, 0));
    for (const s of ['soft', 'metal', 'gloss', 'badge'] as const) { const q = g[s]; if (!q) continue; const p = q.clone().applyMatrix4(m); all[s].push(p); if (s === 'badge') marks.set(model!.brand, [...(marks.get(model!.brand) ?? []), p]); }
  }
  const join = (l: THREE.BufferGeometry[]) => (l.length ? mergeGeometries(l) : null), out = { soft: join(all.soft)!, metal: join(all.metal)!, gloss: join(all.gloss), badge: [...marks].map(([b, l]): [BrandId, THREE.BufferGeometry] => [b, mergeGeometries(l)]) }; for (const l of Object.values(all)) for (const g of l) g.dispose(); sets.set(key, out); return out;
}

const sewn = new Map<string, { soft: THREE.BufferGeometry; wall: THREE.BufferGeometry }>();
/** Everything sewn on: the rim and its dividers, pockets, strap, and legs on the light one. */
function trims(cut: keyof typeof SHAPES, colour: RGB, accent: RGB, key: string): { soft: THREE.BufferGeometry; wall: THREE.BufferGeometry } {
  const had = sewn.get(key); if (had) return had; const { h, top, foot } = SHAPES[cut], s = new Sculpt(), flat: P3 = [Math.PI / 2, 0, 0], dark = shade(colour, 0.72);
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
  const out = { soft: s.geometry(), wall }; sewn.set(key, out); return out;
}
const softMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, envMapIntensity: 0.65 }), plain = new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: 0.6, envMapIntensity: 0.65 });

/** Stands on y = 0 with its pockets toward +Z. */
export class BagModel extends THREE.Group {
  private made = '';
  constructor(private shadows: boolean, private fine = false) { super(); }
  /** `id` is the bag as the shop knows it; without one it is the club's own. */
  pack(id: string | undefined, kit: Kit = {}, full = true): void {
    const key = `${id}${JSON.stringify(kit)}${full}`; if (key === this.made) return; this.made = key; this.clear(); const p = partsOf(id), b = p && bagOf(p.style), cut = b?.cut ?? 'club', colour: RGB = p ? rgb(p.colour) : [0.028, 0.029, 0.033], g = trims(cut, colour, b ? rgb(brandOf(b.brand).accent) : BLACK, id ?? '');
    const put = (geo: THREE.BufferGeometry | null, m: THREE.Material) => { if (!geo) return; const o = new THREE.Mesh(geo, m); o.castShadow = this.shadows && !m.transparent; o.receiveShadow = true; this.add(o); };
    put(g.soft, softMat); put(g.wall, b ? cloth(id!) : plain); if (!full) return; const c = clubsIn(kit, SHAPES[cut].h, SHAPES[cut].top, this.fine); put(c.soft, CLUB_MATERIALS.soft); put(c.metal, CLUB_MATERIALS.metal); put(c.gloss, CLUB_MATERIALS.gloss); for (const [b, geo] of c.badge) put(geo, badges(b));
  }
}
