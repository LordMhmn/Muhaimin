/** The open house behind the tees of the driving range, and what stands on the lawns round it: benches, signs, ball trays and rakes. Built like Palmera's clubhouse. */
import * as THREE from 'three';
import { rng } from '../../../shared/math';
import { BENCHES, COLUMNS, PAVILION, SIGNS, groundHeight } from '../../../shared/range';
import { FITTINGS } from '../../../shared/venue';
import { BRASS, CUSHION, DECK, GREEN, PLASTER, Roof, TEAK, TRIM, chair, lounge, mul, soft, tiles, beam } from './Clubhouse';
import { LIGHT } from './Light';
import { STONE, Solids, WOOD, WOOD_DARK, box, cyl } from './Props';
import { canvas } from './textures';

type V = [number, number, number];
type Put = (g: THREE.BufferGeometry, c: V, x: number, y: number, z: number, rx?: number, ry?: number, rz?: number) => void;
const { hx: HX, hz: HZ, floor: G } = PAVILION, TOP = G + 2.75, TILE: V = [0.33, 0.115, 0.062];
/** Puts things together in a place of their own. */
const within = (s: Solids, at: THREE.Matrix4): Put => (g, c, x, y, z, rx = 0, ry = 0, rz = 0) => { s.add((g.index ? g.toNonIndexed() : g).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z)).applyMatrix4(at), c); };
const picture = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture => { const [c, g] = canvas(w, h); draw(g); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const lettered = (title: string, sub: string, w = 1024, h = 288): THREE.CanvasTexture => picture(w, h, (g) => {
  g.fillStyle = '#12382f'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d9b566'; g.lineWidth = 6; g.strokeRect(15, 15, w - 30, h - 30);
  g.textAlign = 'center'; g.fillStyle = '#fbf6ea'; let size = 124; do { g.font = `400 ${size}px "Marcellus", Georgia, serif`; size -= 4; } while (g.measureText(title).width > w - 120); g.fillText(title, w / 2, h * 0.55);
  g.fillStyle = '#e6c679'; g.font = '600 50px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText(sub.toUpperCase().split('').join('\u200a'), w / 2, h * 0.81);
});

/** A slatted teak bench, its front toward +z. */
function bench(put: Put): void {
  for (let i = 0; i < 4; i++) put(soft(1.8, 0.032, 0.095, 0.01), TEAK, 0, 0.45, 0.17 - i * 0.112); for (let i = 0; i < 3; i++) put(soft(1.8, 0.09, 0.028, 0.01), TEAK, 0, 0.62 + i * 0.12, -0.25 - i * 0.022, -0.16);
  for (const k of [-0.82, 0.82]) { put(soft(0.055, 0.45, 0.4, 0.015), mul(TEAK, 0.75), k, 0.22, 0); put(soft(0.055, 0.5, 0.05, 0.015), mul(TEAK, 0.75), k, 0.68, -0.285, -0.16); put(soft(0.07, 0.035, 0.44, 0.012), TEAK, k, 0.66, -0.03); }
}
/** Practice clubs standing in a rack against the wall, heads up. */
function rack(put: Put, seed: number): void {
  const r = rng(seed); for (const k of [-1, 1]) put(soft(0.06, 1.08, 0.3, 0.012), mul(TEAK, 0.8), k * 1.0, 0.54, 0); put(soft(2, 0.05, 0.3, 0.012), TEAK, 0, 0.1, 0); for (const y of [0.62, 0.98]) put(soft(2, 0.05, 0.06, 0.012), TEAK, 0, y, 0.1);
  for (let i = 0; i < 13; i++) { const x = -0.88 + i * 0.147, h = 0.94 + r() * 0.12; put(cyl(0.006, 0.006, h, 6), [0.55, 0.56, 0.58], x, 0.12 + h / 2, 0.05); put(cyl(0.013, 0.01, 0.26, 8), [0.03, 0.03, 0.03], x, 0.25, 0.05); if (i % 4 === 0) put(new THREE.SphereGeometry(0.052, 12, 8).scale(1, 0.6, 1.15), [0.03, 0.035, 0.04], x, 0.14 + h, 0.09); else put(soft(0.016, 0.055, 0.085, 0.006), [0.62, 0.63, 0.65], x, 0.14 + h, 0.085, 0.35); }
}

function shell(s: Solids): void {
  const r = rng(61), put = within(s, new THREE.Matrix4());
  // The floor: a stone plinth with a moulded edge under teak boards, and a wide step along the front.
  put(box(HX * 2 + 0.1, G + 0.5, HZ * 2 + 0.1), mul(STONE, 0.86), 0, (G - 0.5) / 2 - 0.03, 0); put(soft(HX * 2 + 0.26, 0.08, HZ * 2 + 0.26, 0.03), mul(STONE, 1.12), 0, G - 0.06, 0);
  for (let i = 0, n = 22; i < n; i++) put(box(HX * 2 - 0.02, 0.04, (HZ * 2) / n - 0.012), mul(DECK, 0.84 + r() * 0.24), 0, G - 0.018, -HZ + ((i + 0.5) * HZ * 2) / n);
  put(soft(HX * 2 - 1.4, 0.13, 0.42, 0.03), mul(STONE, 1.04), 0, 0.05, HZ + 0.32);
  // The back wall and its short returns: render on a stone foot, a rail, and shuttered windows.
  const b = -HZ + 0.1; put(box(HX * 2 - 0.2, TOP - G, 0.2), PLASTER, 0, (TOP + G) / 2, b); put(box(HX * 2 - 0.14, 0.34, 0.27), mul(STONE, 0.95), 0, G + 0.17, b); put(box(HX * 2 - 0.12, 0.05, 0.31), TRIM, 0, G + 0.365, b); put(box(HX * 2 - 0.14, 0.24, 0.27), TEAK, 0, TOP - 0.2, b);
  for (const k of [-1, 1]) { const x = k * (HX - 0.12); put(box(0.2, TOP - G, 2.8), PLASTER, x, (TOP + G) / 2, -1.3); put(box(0.27, 0.34, 2.86), mul(STONE, 0.95), x, G + 0.17, -1.3); put(box(0.31, 0.05, 2.9), TRIM, x, G + 0.365, -1.3); put(soft(0.3, TOP - G, 0.24, 0.02), TRIM, x, (TOP + G) / 2, 0.14); }
  for (const x of [-10.4, -4.6, 4.6, 10.4]) for (const f of [1, -1]) {
    const z = b + f * 0.11, w = (g: THREE.BufferGeometry, c: V, u: number, y: number, o = 0, rx = 0) => put(g, c, x + u, G + y, z + f * o, rx); if (Math.abs(x) < 5 && f > 0) continue;
    for (const k of [-1, 1]) { w(soft(0.09, 1.2, 0.07, 0.012), TRIM, k * 0.62, 1.55); for (const e of [-0.21, 0.21]) w(box(0.045, 1.2, 0.045), GREEN, k * 0.31 + e * 0.95, 1.55, 0.03); for (const y of [0.98, 1.55, 2.12]) w(box(0.44, 0.055, 0.045), GREEN, k * 0.31, y, 0.03); for (let i = 0; i < 16; i++) w(box(0.38, 0.05, 0.012), mul(GREEN, 1.25), k * 0.31, 1.03 + i * 0.067 + (i > 7 ? 0.03 : 0), 0.026, f * 0.6); }
    w(soft(1.4, 0.09, 0.1, 0.012), TRIM, 0, 2.2); w(soft(1.44, 0.07, 0.16, 0.012), TRIM, 0, 0.9, 0.03);
  }
  // Square white columns on stone feet, braced to the beam they carry.
  const f = HZ - 0.25; for (const x of COLUMNS) { put(soft(0.22, TOP - G, 0.22, 0.02), TRIM, x, (TOP + G) / 2, f); put(soft(0.36, 0.44, 0.36, 0.025), mul(STONE, 1.05), x, G + 0.22, f); put(soft(0.42, 0.06, 0.42, 0.02), TRIM, x, G + 0.46, f); put(soft(0.32, 0.07, 0.32, 0.02), TRIM, x, TOP - 0.34, f); for (const d of [-0.6, 0.6]) if (Math.abs(x + d) < HX - 0.3) beam(s, TEAK, [x, TOP - 0.82, f], [x + d, TOP - 0.24, f], 0.08); }
  put(soft(HX * 2 - 0.1, 0.23, 0.19, 0.02), TEAK, 0, TOP - 0.18, f); for (const k of [-1, 1]) put(soft(0.19, 0.23, HZ * 2 - 0.3, 0.02), TEAK, k * (HX - 0.3), TOP - 0.18, 0);
  // Rails between the outer columns: the middle and both sides of it stay open to the tees.
  for (const k of [-1, 1]) { const x0 = 7.65, x1 = 12.45, m = (k * (x0 + x1)) / 2, l = x1 - x0; put(soft(l, 0.055, 0.11, 0.018), TEAK, m, G + 0.9, f); put(soft(l, 0.045, 0.05, 0.015), TRIM, m, G + 0.81, f); put(soft(l, 0.045, 0.05, 0.015), TRIM, m, G + 0.13, f); for (let i = 1, n = 36; i < n; i++) put(box(0.026, 0.66, 0.026), TRIM, k * (x0 + (l * i) / n), G + 0.47, f); }
  // Boarded ceiling with rafters, and the eaves.
  const ew = HX + 0.95, ed = HZ + 0.95; for (let i = 0, n = 34; i < n; i++) put(box((ew * 2 - 0.3) / n - 0.014, 0.035, ed * 2 - 0.3), mul(TEAK, 0.66 + r() * 0.16), (ew - 0.15) * (((i + 0.5) * 2) / n - 1), TOP - 0.02, 0); for (const x of COLUMNS) put(box(0.12, 0.14, HZ * 2 - 0.4), mul(TEAK, 0.74), x, TOP - 0.1, 0);
  for (const k of [-1, 1]) { put(box(ew * 2 + 0.06, 0.19, 0.05), TRIM, 0, TOP - 0.02, k * ed); put(box(0.05, 0.19, ed * 2), TRIM, k * ew, TOP - 0.02, 0); put(soft(ew * 2 + 0.22, 0.09, 0.12, 0.03), mul(TRIM, 0.92), 0, TOP - 0.03, k * (ed + 0.08)); put(soft(0.12, 0.09, ed * 2 + 0.1, 0.03), mul(TRIM, 0.92), k * (ew + 0.08), TOP - 0.03, 0); }
}
/** Eaves, the change of pitch, and the ridge. */
const RISE = 2.35, MAIN: V[] = [[HX + 1.12, HZ + 1.12, TOP - 0.02], [HX - 0.3, HZ - 0.3, TOP + 0.56], [HX - 3.3, 0.04, TOP + RISE]];
/** The little lantern on the ridge. */
const LANTERN: V[] = [[0.95, 0.95, TOP + RISE + 0.92], [0.55, 0.55, TOP + RISE + 1.12], [0.03, 0.03, TOP + RISE + 1.75]];
function crown(s: Solids): void {
  const caps = (rings: V[], w: number) => { for (let k = 0; k + 1 < rings.length; k++) for (const a of [-1, 1]) for (const b of [-1, 1]) { const [x, z, y] = rings[k], [X, Z, Y] = rings[k + 1], A = new THREE.Vector3(a * x, y + 0.01, b * z), B = new THREE.Vector3(a * X, Y + 0.01, b * Z), m = new THREE.Matrix4().lookAt(A, B, new THREE.Vector3(0, 1, 0)); m.setPosition(A.clone().lerp(B, 0.5)); s.add(cyl(w, w, A.distanceTo(B), 10).rotateX(Math.PI / 2).toNonIndexed().applyMatrix4(m), TILE); } };
  caps(MAIN, 0.1); caps(LANTERN, 0.045); const L = HX - 3.3, y = TOP + RISE; s.add(cyl(0.12, 0.12, L * 2, 10).rotateZ(Math.PI / 2), TILE, 0, y + 0.02, 0);
  for (const k of [-1, 1]) { s.add(new THREE.SphereGeometry(0.13, 14, 10), TILE, k * L, y + 0.04, 0); s.add(cyl(0.02, 0.045, 0.42, 10), BRASS, k * (L - 0.08), y + 0.3, 0); s.add(new THREE.SphereGeometry(0.075, 14, 10), BRASS, k * (L - 0.08), y + 0.54, 0); }
  s.add(box(1.3, 1.0, 1.3), TRIM, 0, y + 0.1, 0); s.add(box(1.42, 0.07, 1.42), TRIM, 0, y + 0.58, 0); s.add(box(1.7, 0.08, 1.7), TRIM, 0, y + 0.9, 0); for (const a of [-1, 1]) for (const c of [-1, 1]) s.add(box(0.14, 0.34, 0.14), TRIM, a * 0.56, y + 0.76, c * 0.56);
  s.add(cyl(0.018, 0.03, 0.4, 10), BRASS, 0, y + 1.92, 0); s.add(new THREE.SphereGeometry(0.07, 14, 10), BRASS, 0, y + 2.1, 0);
}
/** The counter: baskets of balls, a bowl of tees, a jug and glasses. */
function counter(put: Put, balls: (x: number, y: number, z: number, n: number) => void): void {
  put(soft(3.7, 0.98, 0.6, 0.02), mul(TEAK, 0.86), 0, 0.5, 0); put(soft(3.86, 0.05, 0.76, 0.015), mul(STONE, 1.25), 0, 1.02, 0); for (let i = 0; i < 5; i++) put(soft(0.62, 0.66, 0.03, 0.012), mul(TEAK, 1.1), -1.48 + i * 0.74, 0.52, 0.31); put(box(3.72, 0.1, 0.62), WOOD_DARK, 0, 0.05, 0.01);
  for (const x of [-1.45, -0.95, -0.45]) { put(cyl(0.15, 0.115, 0.2, 18), [0.42, 0.29, 0.15], x, 1.145, 0.05); put(new THREE.TorusGeometry(0.15, 0.013, 8, 20).rotateX(Math.PI / 2), mul([0.42, 0.29, 0.15], 0.7), x, 1.245, 0.05); put(new THREE.TorusGeometry(0.135, 0.008, 6, 16, Math.PI), WOOD_DARK, x, 1.245, 0.05); balls(x, 1.235, 0.05, 11); }
  put(cyl(0.1, 0.06, 0.07, 18), TRIM, 0.35, 1.08, 0.05); put(cyl(0.075, 0.085, 0.24, 18), [0.7, 0.55, 0.16], 1.0, 1.165, 0); for (let i = 0; i < 4; i++) put(cyl(0.035, 0.028, 0.11, 12), [0.62, 0.7, 0.7], 1.24 + i * 0.1, 1.1, i % 2 ? 0.1 : -0.02);
}
/** A sign on two turned posts, lettered on both sides. */
function sign(s: Solids, p: (typeof SIGNS)[number], group: THREE.Group): void {
  const y = groundHeight(p.x, p.z), at = new THREE.Matrix4().makeRotationY(p.turn + Math.PI).setPosition(p.x, y, p.z), put = within(s, at);
  for (const k of [-0.86, 0.86]) { put(cyl(0.05, 0.058, 1.66, 14), WOOD, k, 0.72, 0); put(cyl(0.07, 0.07, 0.035, 14), BRASS, k, 1.52, 0); put(new THREE.SphereGeometry(0.066, 16, 12), CUSHION, k, 1.6, 0); }
  put(soft(1.66, 0.52, 0.06, 0.015), WOOD_DARK, 0, 1.12, 0); put(soft(1.72, 0.05, 0.1, 0.012), WOOD, 0, 1.42, 0); put(soft(1.72, 0.04, 0.08, 0.012), WOOD, 0, 0.83, 0);
  const mat = new THREE.MeshStandardMaterial({ map: lettered(p.title, p.sub), roughness: 0.55, envMapIntensity: 0.6 }); for (const k of [1, -1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.58, 0.444), mat); m.applyMatrix4(new THREE.Matrix4().makeRotationY(k > 0 ? 0 : Math.PI).setPosition(0, 1.12, k * 0.034)); m.applyMatrix4(at); m.receiveShadow = true; group.add(m); }
}

export interface Pavilion { group: THREE.Group; /** What throws a shade worth painting on the grass. */ shade: THREE.Object3D; /** Follows the tee time. */ shine(): void }
export function buildPavilion(balls: THREE.Vector3[]): Pavilion {
  const group = new THREE.Group(), house = new THREE.Group(); house.position.set(PAVILION.x, 0, PAVILION.z); house.rotation.y = Math.PI; group.add(house); // its front, +z here, looks down the range
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, envMapIntensity: 0.55, side: THREE.DoubleSide }), add = (g: THREE.BufferGeometry, m: THREE.Material, into: THREE.Object3D = house) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; into.add(o); return o; };
  const s = new Solids(); shell(s); crown(s);
  for (const f of FITTINGS) {
    const x = PAVILION.x - f.x, z = PAVILION.z - f.z, put = within(s, new THREE.Matrix4().makeRotationY(f.kind === 'chair' ? (x > 0 ? -1.1 : 1.1) : 0).setPosition(x, G, z));
    if (f.kind === 'counter') counter(put, (bx, y, bz, n) => { for (let i = 0; i < n; i++) { const a = i * 2.4, o = 0.034 * Math.sqrt(i); balls.push(new THREE.Vector3(PAVILION.x - (x + bx + Math.cos(a) * o), G + y + 0.02 - o * 0.12, PAVILION.z - (z + bz + Math.sin(a) * o))); } });
    else if (f.kind === 'rack') rack(put, 7 + Math.round(f.x)); else if (f.kind === 'sofa') { lounge(put, 1.9); for (const k of [-1, 1]) put(soft(0.36, 0.34, 0.11, 0.05, 2), GREEN, k * 0.66, 0.62, -0.13, -0.3); } else if (f.kind === 'chair') chair(put);
    else { put(cyl(0.44, 0.44, 0.03, 28), TEAK, 0, 0.46, 0); put(cyl(0.032, 0.042, 0.44, 12), WOOD_DARK, 0, 0.23, 0); put(cyl(0.2, 0.25, 0.03, 20), WOOD_DARK, 0, 0.015, 0); put(cyl(0.05, 0.034, 0.1, 14), TRIM, 0, 0.525, 0); for (let i = 0; i < 5; i++) put(new THREE.SphereGeometry(0.034, 8, 6), i % 2 ? [0.72, 0.12, 0.2] : [0.85, 0.5, 0.12], Math.sin(i * 1.26) * 0.04, 0.595 + (i % 2) * 0.02, Math.cos(i * 1.26) * 0.04); }
  }
  const lamps = [-10, -5, 0, 5, 10]; for (const x of lamps) { s.add(cyl(0.01, 0.01, 0.42, 6), WOOD_DARK, x, TOP - 0.26, 0.2); s.add(cyl(0.05, 0.07, 0.05, 14), BRASS, x, TOP - 0.48, 0.2); }
  add(s.geometry(), mat); const roof = add(new Roof().add(MAIN).add(LANTERN).geometry(), new THREE.MeshStandardMaterial({ map: tiles(), roughness: 1, envMapIntensity: 0.3, side: THREE.DoubleSide }));
  const globes = new Solids(), lamp = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: new THREE.Color(1, 0.72, 0.36), emissiveIntensity: 0, side: THREE.DoubleSide }); for (const x of lamps) globes.add(new THREE.SphereGeometry(0.15, 20, 14).scale(1, 0.86, 1), [1.1, 0.98, 0.72], x, TOP - 0.62, 0.2); globes.add(box(1.0, 0.24, 1.0), [1.1, 0.98, 0.72], 0, TOP + RISE + 0.75, 0); add(globes.geometry(), lamp).castShadow = false;
  const front = HZ - 0.1, name = add(new THREE.PlaneGeometry(2.9, 0.62), new THREE.MeshStandardMaterial({ map: lettered('Palmera', 'Practice ground', 1024, 219), roughness: 0.55, envMapIntensity: 0.6 })); name.position.set(0, TOP - 0.56, front + 0.034); add(soft(3.02, 0.73, 0.055, 0.02), new THREE.MeshStandardMaterial({ color: '#3a2110', roughness: 0.8 })).position.set(0, TOP - 0.56, front);
  // Out on the lawns.
  const o = new Solids(); for (const b of BENCHES) bench(within(o, new THREE.Matrix4().makeRotationY(Math.PI).setPosition(b.x, groundHeight(b.x, b.z), b.z)));
  for (const p of SIGNS) sign(o, p, group);
  add(o.geometry(), mat, group);
  const shade = new THREE.Group(); shade.position.copy(house.position); shade.rotation.copy(house.rotation); shade.add(new THREE.Mesh(roof.geometry, roof.material));
  return { group, shade, shine() { lamp.emissiveIntensity = LIGHT.lamps.value.y * 3.2; } };
}
