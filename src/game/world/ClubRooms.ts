/**
 * The rooms of the clubhouse behind the menu: a small reception that looks out on the first hole, the pro shop, and the fitting
 * room with its lockers. Each is one merged mesh, a floor and a few pictures, made the first time somebody walks in.
 * They are seen from one side only, by a camera about 1.35 m up at (-1, 2.7) that looks toward -z.
 * The shop and the fitting room are planned alike at every club, and finished in the club's own way; each club has its own reception.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SITES, type SiteId } from '../../../shared/course';
import { rng } from '../../../shared/math';
import { BagModel } from '../BagModel';
import { rgb } from '../body';
import { headcover } from '../covers';
import { lounge, soft, mul, GREEN, TEAK, TRIM } from './Clubhouse';
import { AULD_LOOK, auldLobby } from './AuldRooms';
import { LAGOON_LOOK, lagoonLobby } from './LagoonRooms';
import { SANDS_LOOK, sandsLobby } from './SandsRooms';
import { STEEL_LOOK, steelLobby } from './SteelRooms';
import { COVE, coveLobby } from './CoveRooms';
import { PINES, pinesLobby } from './PineRooms';
import { STONE, box, cyl } from './Props';
import { B, CREAM, Fit, LEATHER, MAHOGANY, OAK, WHITE, curtain, honours, lettering, painting, parquet, pendant, rugArt, sconce, shell, texture, type Look, type V } from './RoomKit';
import { canvas } from './textures';

const DEEP: V = [0.05, 0.13, 0.095], SAGE: V = [0.4, 0.45, 0.35];
/** Palmera: polished oak, cream walls, brass and dark green. */
const PALMERA: Look = {
  tint: [0.66, 0.6, 0.55], cast: [0.78, 0.55, 0.24], wood: OAK, lockers: OAK, rich: MAHOGANY, hide: LEATHER, accent: GREEN, back: DEEP, drape: [0.2, 0.022, 0.028], hem: [0.62, 0.44, 0.2], plate: ['#2c1409', '#e3bd6c', '#c79a4a'],
  shop(f) { f.floor(parquet([150, 100, 62], false), 4.6, 3, 0xbfa68c); shell(f, CREAM, SAGE, 0.98, null, [0.8, 0.77, 0.69], OAK); f.rug(rugArt('#254536', '#5e2a22', '#dcc391'), 3.3, 2.05, 0.35, -1.25); },
  fitting(f) { f.floor(parquet([142, 88, 50], true), 3.4, 2.05, 0xb59a80); shell(f, [0.2, 0.285, 0.215], OAK, 1.12, null, [0.78, 0.74, 0.65], mul(OAK, 0.9)); f.rug(rugArt('#6d2023', '#1b2a3a', '#d9bd86'), 3.4, 2.1, 0.35, -1.2); },
  light: sconce, hang: pendant,
};
const LOOKS: Record<SiteId, Look> = { 0: PALMERA, 1: COVE, 2: PINES, 3: AULD_LOOK, 4: LAGOON_LOOK, 5: SANDS_LOOK, 6: STEEL_LOOK };

/** Folded polos, a pile at a time. */
const TONES = ['#1f3a63', '#eceae4', '#1f5c46', '#d8b98a', '#8f2a2c', '#8fc3d6', '#8b9097', '#e9b9c2'].map(rgb);
function shirts(f: Fit, r: () => number, x: number, y: number, z: number, n = 4): void { for (let i = 0; i < n; i++) { const c = TONES[Math.floor(r() * TONES.length)]; f.add(new RoundedBoxGeometry(0.34, 0.06, 0.27, 2, 0.026), c, x + (r() - 0.5) * 0.01, y + 0.03 + i * 0.058, z); if (i === n - 1) { f.add(new THREE.TorusGeometry(0.052, 0.011, 8, 18, Math.PI * 1.5).rotateZ(Math.PI * 0.75).rotateX(-Math.PI / 2), mul(c, 0.86), x, y + 0.062 + i * 0.058, z + 0.07); } } }

/** The way in: a desk, a clock and a rug, and tall doors open on the first hole. */
function palmeraLobby(): THREE.Group {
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
  f.picture(honours(0, 'GOLF CLUB', PALMERA.plate), 1.24, 0.69, 3.66, 2.21, B + 0.02, mul(OAK, 1.1));
  // A longcase clock.
  const cx = -1.98; f.add(soft(0.42, 0.5, 0.28, 0.015), MAHOGANY, cx, 0.25, B + 0.17); f.add(soft(0.31, 1.0, 0.2, 0.012), MAHOGANY, cx, 0.98, B + 0.14); f.add(soft(0.42, 0.5, 0.27, 0.015), MAHOGANY, cx, 1.7, B + 0.17); for (const y of [0.505, 1.46, 1.955]) f.add(soft(0.47, 0.045, 0.31, 0.015), mul(MAHOGANY, 1.35), cx, y, B + 0.17); f.add(cyl(0.21, 0.21, 0.2, 32).rotateX(Math.PI / 2), MAHOGANY, cx, 1.955, B + 0.17); f.metal(new THREE.SphereGeometry(0.03, 14, 10), cx, 2.19, B + 0.17); f.add(box(0.19, 0.78, 0.01), mul(MAHOGANY, 0.3), cx, 0.99, B + 0.243); f.metal(cyl(0.005, 0.005, 0.55, 6), cx, 1.06, B + 0.255); f.metal(cyl(0.055, 0.055, 0.012, 28), cx, 0.78, B + 0.257, Math.PI / 2);
  { const [c, g] = canvas(256, 256); g.fillStyle = '#f3ecd8'; g.fillRect(0, 0, 256, 256); g.translate(128, 128); g.strokeStyle = '#2a1a10'; for (let i = 0; i < 12; i++) { g.save(); g.rotate((i * Math.PI) / 6); g.lineWidth = i % 3 ? 5 : 9; g.beginPath(); g.moveTo(0, -108); g.lineTo(0, -88); g.stroke(); g.restore(); } for (const [t, l, w] of [[5.24, 58, 9], [1.05, 86, 6]]) { g.save(); g.rotate(t); g.lineWidth = w; g.beginPath(); g.moveTo(0, 12); g.lineTo(0, -l); g.stroke(); g.restore(); } const m = new THREE.Mesh(new THREE.CircleGeometry(0.155, 40), new THREE.MeshStandardMaterial({ map: texture(c), roughness: 0.5 })); m.position.set(cx, 1.71, B + 0.312); f.group.add(m); f.metal(new THREE.TorusGeometry(0.158, 0.01, 10, 40), cx, 1.71, B + 0.31); }
  // Somewhere to wait, by the panel.
  const at = new THREE.Matrix4().makeRotationY(0.62).setPosition(-3.35, 0, B + 1.0); lounge((g, c, x, y, z, rx = 0, ry = 0, rz = 0) => f.add((g.index ? g.toNonIndexed() : g).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z)).applyMatrix4(at), c), 0.84, LEATHER, MAHOGANY);
  f.picture(painting(3), 0.86, 0.64, -3.3, 1.75); f.picture(painting(4), 0.86, 0.64, -4.6, 1.75); sconce(f, -2.6, 1.95); sconce(f, 2.83, 2.02); f.rug(rugArt('#7b2a25', '#1c2f45', '#dcc391'), 3.5, 2.15, 0.35, -1.3); pendant(f, -3.2, -1.2);
  return f.finish();
}

const LOBBIES: Record<SiteId, () => THREE.Group> = { 0: palmeraLobby, 1: coveLobby, 2: pinesLobby, 3: auldLobby, 4: lagoonLobby, 5: sandsLobby, 6: steelLobby };
export const lobby = (site: SiteId): THREE.Group => LOBBIES[site]();

/** The club's own shop: one wall of oak shelves, a rail of polos and a counter. */
export function shop(site: SiteId): THREE.Group {
  const look = LOOKS[site], { wood: OAK, rich: MAHOGANY, accent: GREEN } = look, f = new Fit(look.tint, look.cast), r = rng(21), z = B + 0.24; look.shop(f);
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
  { const x0 = -1.98, w = 0.92, zz = B + 0.42; for (const k of [-1, 1]) { f.metal(cyl(0.013, 0.013, 1.55, 12), x0 + (k * w) / 2, 0.8, zz); f.metal(cyl(0.013, 0.013, 0.42, 12), x0 + (k * w) / 2, 0.03, zz, Math.PI / 2); } f.metal(cyl(0.013, 0.013, w, 12), x0, 1.57, zz, 0, 0, Math.PI / 2); for (let i = 0; i < 9; i++) { const x = x0 - 0.36 + i * 0.09, c = TONES[(i * 5) % TONES.length]; f.metal(new THREE.TorusGeometry(0.018, 0.003, 6, 14, Math.PI * 1.4).rotateY(Math.PI / 2), x, 1.553, zz); f.metal(cyl(0.003, 0.003, 0.05, 6), x, 1.525, zz); f.add(soft(0.05, 0.62, 0.36, 0.022, 2), c, x, 1.14, zz); f.add(soft(0.046, 0.12, 0.27, 0.022, 2), c, x, 1.455, zz); for (const k of [-1, 1]) f.add(soft(0.046, 0.25, 0.1, 0.02, 2), mul(c, 0.94), x, 1.33, zz + k * 0.2, k * 0.42); } }
  ([['tailor-staff', '#17191d', 2.05], ['faraway-stand', '#1f3a63', -1.24]] as const).slice(0, 1).forEach(([k, c, x]) => { const b = new BagModel(false, false); b.pack({ bag: `bag:${k}:${c}` }, {}); b.position.set(x + 0.09, 0, B + 0.42); b.rotation.y = -0.4; b.scale.setScalar(0.86); f.group.add(b); });
  f.picture(lettering([['Pro Shop', site ? 78 : 104, 'serif'], ...(site ? [[SITES[site].name.toUpperCase(), 30, 'sans'] as [string, number, 'sans']] : [])], 640, 170, ...look.plate), 1.05, 0.28, 0.35, 2.66, B + 0.03, mul(OAK, 1.1)); look.light(f, -1.98, 2.1); look.light(f, 2.12, 2.1); look.hang(f, -3.2, -1.4); look.hang(f, 2.6, -1.6);
  return f.finish();
}

/** The fitting room of an old country club: lockers with brass plates, a curtained booth and a buttoned bench. */
export function fitting(site: SiteId): THREE.Group {
  const look = LOOKS[site], { lockers: OAK, hide: LEATHER, accent: GREEN } = look, f = new Fit(look.tint, look.cast), z = B + 0.26; look.fitting(f);
  const lockers = (x0: number, n: number, from: number) => { const w = 0.52, len = n * w, x = x0 + len / 2; f.add(soft(len + 0.08, 2.1, 0.5, 0.012), mul(OAK, 0.9), x, 1.11, z); f.add(soft(len + 0.12, 0.1, 0.55, 0.012), mul(OAK, 0.7), x, 0.05, z); f.add(soft(len + 0.16, 0.06, 0.58, 0.02), mul(OAK, 1.3), x, 2.19, z); f.add(soft(len + 0.26, 0.045, 0.66, 0.02), mul(OAK, 1.15), x, 2.24, z);
    for (let i = 0; i < n; i++) { const q = x0 + (i + 0.5) * w, face = z + 0.255; f.add(soft(w - 0.03, 1.98, 0.03, 0.008), mul(OAK, 1.22), q, 1.12, face); for (const [y, h] of [[0.62, 0.8], [1.42, 0.6]]) { f.add(soft(w - 0.15, h, 0.012, 0.005), mul(OAK, 0.8), q, y, face + 0.014); f.add(soft(w - 0.21, h - 0.06, 0.018, 0.007), mul(OAK, 1.3), q, y, face + 0.018); } for (let k = 0; k < 5; k++) f.add(soft(w - 0.2, 0.013, 0.014, 0.004), mul(OAK, 0.42), q, 1.84 + k * 0.03, face + 0.014); f.metal(new THREE.SphereGeometry(0.017, 14, 10), q + w / 2 - 0.06, 1.05, face + 0.035); f.metal(cyl(0.022, 0.022, 0.006, 18), q + w / 2 - 0.06, 1.05, face + 0.017, Math.PI / 2); f.flat(lettering([[String(from + i), 76, 'serif']], 160, 96, '#8a6428'), 0.115, 0.069, q, 1.765, face + 0.017, 0.35); }
    // Hat boxes and an old leather holdall on top.
    if (n > 3) { f.add(cyl(0.17, 0.17, 0.19, 36), [0.74, 0.68, 0.55], x0 + 0.45, 2.36, z); f.add(cyl(0.178, 0.178, 0.05, 36), GREEN, x0 + 0.45, 2.45, z); f.add(cyl(0.14, 0.14, 0.15, 36), GREEN, x0 + 0.85, 2.34, z); f.add(cyl(0.147, 0.147, 0.045, 36), [0.74, 0.68, 0.55], x0 + 0.85, 2.41, z); f.add(soft(0.5, 0.25, 0.26, 0.07, 3), LEATHER, x0 + 1.5, 2.385, z); f.metal(soft(0.05, 0.035, 0.012, 0.004), x0 + 1.5, 2.42, z + 0.133); f.add(new THREE.TorusGeometry(0.1, 0.012, 8, 24, Math.PI), mul(LEATHER, 0.7), x0 + 1.5, 2.5, z); } };
  lockers(-4.7, 7, 1); lockers(2.02, 5, 8);
  // The booth: a panelled frame, a brass rail on rings, and the curtain drawn.
  const a = -0.86, b = 1.8, m = (a + b) / 2; for (const x of [a, b]) { f.add(soft(0.17, 2.36, 0.5, 0.015), OAK, x, 1.18, z); f.add(soft(0.09, 1.7, 0.02, 0.008), mul(OAK, 1.25), x, 1.25, z + 0.255); f.add(soft(0.22, 0.16, 0.55, 0.015), mul(OAK, 0.75), x, 0.08, z); } f.add(soft(b - a + 0.17, 0.32, 0.5, 0.015), OAK, m, 2.4, z); f.add(soft(b - a + 0.36, 0.07, 0.62, 0.025), mul(OAK, 1.25), m, 2.58, z); f.add(soft(b - a - 0.12, 0.19, 0.02, 0.008), mul(OAK, 1.2), m, 2.4, z + 0.255); f.add(box(b - a, 2.3, 0.03), mul(look.back, 0.6), m, 1.15, B + 0.02);
  f.metal(cyl(0.015, 0.015, b - a - 0.16, 14), m, 2.13, z + 0.14, 0, 0, Math.PI / 2); for (let i = 0; i < 18; i++) f.metal(new THREE.TorusGeometry(0.024, 0.004, 6, 18).rotateY(Math.PI / 2), a + 0.16 + (i * (b - a - 0.32)) / 17, 2.12, z + 0.14); f.add(curtain(b - a - 0.18, 2.03, 17, 0.032), look.drape, m, 1.08, z + 0.14); f.add(curtain(b - a - 0.18, 0.05, 17, 0.034), look.hem, m, 0.12, z + 0.142);
  f.flat(lettering([['Fitting Room', 60, 'serif']], 460, 100, ...look.plate), 0.72, 0.157, m, 2.4, z + 0.268);
  // The bench in front of the far lockers.
  const bx = 3.35, bz = B + 1.25; f.add(soft(1.5, 0.1, 0.46, 0.015), mul(OAK, 0.95), bx, 0.33, bz); f.add(soft(1.48, 0.13, 0.45, 0.055, 3), LEATHER, bx, 0.435, bz); for (let i = 0; i < 6; i++) for (const k of [-0.1, 0.1]) f.add(new THREE.SphereGeometry(0.013, 10, 8), mul(LEATHER, 0.6), bx - 0.6 + i * 0.24, 0.5, bz + k); for (const x of [-0.65, 0.65]) for (const q of [-0.17, 0.17]) { f.add(cyl(0.032, 0.02, 0.28, 16), mul(OAK, 0.8), bx + x, 0.14, bz + q); f.metal(cyl(0.021, 0.021, 0.035, 16), bx + x, 0.018, bz + q); } f.add(soft(0.4, 0.05, 0.28, 0.02, 2), [0.85, 0.82, 0.74], bx + 0.42, 0.525, bz); f.add(soft(0.39, 0.045, 0.27, 0.02, 2), [0.85, 0.82, 0.74], bx + 0.42, 0.57, bz);
  look.light(f, a, 1.86, z + 0.25); look.light(f, b, 1.86, z + 0.25); look.hang(f, -3.2, -1.3); look.hang(f, 2.9, -1.4);
  return f.finish();
}
