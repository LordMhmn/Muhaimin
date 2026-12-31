/** What the clubhouses of the two surveyed courses are put together with. Shapes and materials are each house's own. */
import * as THREE from 'three';
import type { Fitted, House } from '../../../shared/houses';
import { rng } from '../../../shared/math';
import type { Clubhouse } from './Clubhouse';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { LIGHT } from './Light';
import { Solids, box, cyl } from './Props';
import { canvas } from './textures';

export type V = [number, number, number];
export type Put = (g: THREE.BufferGeometry, c: V, x: number, y: number, z: number, rx?: number, ry?: number, rz?: number) => void;
export const mul = (c: V, k: number): V => [c[0] * k, c[1] * k, c[2] * k];
/** Whether edges are worth rounding: not on phones and slow computers, nor on anything thinner than a finger. */
export const detail = { fine: true };
export const soft = (w: number, h: number, d: number, r = 0.02, n = 1): THREE.BufferGeometry => (detail.fine && Math.min(w, h, d) > 0.034 ? new RoundedBoxGeometry(w, h, d, n, Math.min(r, w / 2.01, h / 2.01, d / 2.01)) : box(w, h, d));
/** Puts things down in the axes of `at`. */
export const within = (s: Solids, at: THREE.Matrix4): Put => (g, c, x, y, z, rx = 0, ry = 0, rz = 0) => { s.add((g.index ? g.toNonIndexed() : g).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z)).applyMatrix4(at), c); };
export const facing = (u: number, y: number, v: number, turn: number) => new THREE.Matrix4().makeRotationY(turn).setPosition(u, y, v);
/** A squared timber from one point to another. */
export function beam(s: Solids, c: V, a: V, b: V, w: number, h = w): void {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), m = new THREE.Matrix4().lookAt(A, B, new THREE.Vector3(0, 1, 0)); m.setPosition(A.clone().lerp(B, 0.5)); s.add(box(w, h, A.distanceTo(B)).toNonIndexed().applyMatrix4(m), c);
}
/** Closes the notch where two raking boards meet at a peak: `h` high, `t` thick, their middles meeting at `y` and falling away at `a`. `cross` turns it to face along u. */
export function peak(s: Solids, c: V, u: number, y: number, v: number, h: number, t: number, a: number, cross = false): void {
  const k = h / 2, o = new THREE.Shape([[0, -0.02], [k * Math.sin(a) + 0.002, k * Math.cos(a)], [0, k / Math.cos(a)], [-k * Math.sin(a) - 0.002, k * Math.cos(a)]].map(([x, z]) => new THREE.Vector2(x, z))), g = new THREE.ExtrudeGeometry(o, { depth: t, bevelEnabled: false }).translate(0, 0, -t / 2); s.add(cross ? g.rotateY(Math.PI / 2) : g, c, u, y, v);
}
/** Flat faces in one repeating material, laid out in metres so that courses run on from face to face. */
export class Skin {
  private pos: number[] = []; private uv: number[] = [];
  /** A flat outline; `along` is the way the courses run and `up` across them. */
  face(p: V[], along: V, up: V): this { const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; for (let i = 1; i + 1 < p.length; i++) for (const q of [p[0], p[i], p[i + 1]]) { this.pos.push(...q); this.uv.push(dot(q, along), dot(q, up)); } return this; }
  /** Any outline with places in the picture of its own, in metres. */
  quad(p: V[], at: [number, number][]): this { for (let i = 1; i + 1 < p.length; i++) for (const k of [0, i, i + 1]) { this.pos.push(...p[k]); this.uv.push(...at[k]); } return this; }
  /** The sides, and the top if wanted, of a block: u, v and height from and to. */
  block(a: number, b: number, c: number, d: number, y: number, Y: number, top = false): this {
    for (const v of [c, d]) this.face([[a, y, v], [b, y, v], [b, Y, v], [a, Y, v]], [1, 0, 0], [0, 1, 0]); for (const u of [a, b]) this.face([[u, y, c], [u, y, d], [u, Y, d], [u, Y, c]], [0, 0, 1], [0, 1, 0]);
    return top ? this.face([[a, Y, c], [b, Y, c], [b, Y, d], [a, Y, d]], [1, 0, 0], [0, 0, 1]) : this;
  }
  /** A roof slope between two heights: `line` is v and height from the eaves up, drawn out along u from a to b; `cross` swaps u and v. */
  slope(line: [number, number][], a: number, b: number, cross = false): this {
    let run = 0; for (let k = 0; k + 1 < line.length; k++) { const [v, y] = line[k], [w, Y] = line[k + 1], l = Math.hypot(w - v, Y - y), at = (o: number, q: number, h: number): V => (cross ? [q, h, o] : [o, h, q]), p = [at(a, v, y), at(b, v, y), at(b, w, Y), at(a, w, Y)]; for (const i of [0, 1, 2, 0, 2, 3]) { this.pos.push(...p[i]); this.uv.push(i === 0 || i === 3 ? a : b, i > 1 ? run + l : run); } run += l; }
    return this;
  }
  geometry(): THREE.BufferGeometry { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.computeVertexNormals(); return g; }
}
/** A picture that repeats every `metres`. `draw` paints one square; what sticks out past an edge comes back in on the other side. */
export function pattern(metres: number, roughness: number, draw: (g: CanvasRenderingContext2D, n: number, r: () => number) => void, seed = 5): THREE.MeshStandardMaterial {
  const n = 512, [c, g] = canvas(n, n); draw(g, n, rng(seed)); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.repeat.set(1 / metres, 1 / metres);
  return new THREE.MeshStandardMaterial({ map: t, roughness, envMapIntensity: 0.4, side: THREE.DoubleSide });
}
/** A glazed frame in the wall: `put` for the woodwork and `glass` for the panes, w wide, h high, middle at y. */
export function sash(put: Put, glass: Put, trim: V, pane: V, w: number, h: number, y: number, cols: number, rows: number, bar = 0.03): void {
  glass(box(w, h, 0.03), pane, 0, y, 0.0); for (const k of [-1, 1]) put(box(0.1, h + 0.1, 0.12), trim, k * (w / 2 + 0.04), y, 0.03); put(box(w + 0.28, 0.13, 0.14), trim, 0, y + h / 2 + 0.06, 0.035); put(box(w + 0.26, 0.07, 0.2), trim, 0, y - h / 2 - 0.03, 0.06);
  for (let i = 1; i < cols; i++) put(box(bar, h, 0.05), trim, -w / 2 + (i * w) / cols, y, 0.025); for (let i = 1; i < rows; i++) put(box(w, bar, 0.05), trim, 0, y - h / 2 + (i * h) / rows, 0.026);
}
/** A square lantern, its glass drawn with the lamps. */
export function lantern(put: Put, glow: Put, metal: V, y: number, z = 0, size = 0.17): void {
  const h = size * 1.5; glow(box(size * 0.72, h, size * 0.72), [1.25, 1.0, 0.62], 0, y, z); for (const a of [-1, 1]) for (const b of [-1, 1]) put(box(0.016, h, 0.016), metal, (a * size) / 2.2, y, z + (b * size) / 2.2);
  put(box(size * 1.15, 0.025, size * 1.15), metal, 0, y - h / 2, z); put(new THREE.ConeGeometry(size * 0.86, size * 0.6, 4).rotateY(Math.PI / 4), metal, 0, y + h / 2 + size * 0.3, z);
}
/** The same lantern on its iron arm, on a wall that faces +v at `v`: a plate screwed to the wall, an arm curving out and over, and the lantern hung from its end. */
export function wallLantern(put: Put, glow: Put, metal: V, u: number, y: number, v: number, size = 0.17): void {
  const out = Math.max(0.15, size * 1.05), top = y + size * 1.35 + 0.045; put(soft(0.075, 0.24, 0.022, 0.008), metal, u, top - 0.05, v + 0.011); for (const k of [-1, 1]) put(cyl(0.009, 0.009, 0.01, 8).rotateX(Math.PI / 2), metal, u, top - 0.05 + k * 0.09, v + 0.026);
  put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, -0.1, 0.015], [0, -0.035, out * 0.5], [0, 0.035, out * 0.82], [0, 0.03, out], [0, -0.05, out]].map(([x, h, z]) => new THREE.Vector3(x, h, z)), false, 'catmullrom', 0.35), 14, 0.009, 6), metal, u, top, v); put(cyl(0.008, 0.008, out, 6).rotateX(Math.PI / 2), metal, u, top + 0.012, v + out / 2);
  lantern((g, c, x, h, z, ...q) => put(g, c, x + u, h, z + v + out, ...q), (g, c, x, h, z, ...q) => glow(g, c, x + u, h, z + v + out, ...q), metal, y, 0, size);
}
export function lettered(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void): THREE.MeshStandardMaterial { const [c, g] = canvas(w, h); draw(g, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, envMapIntensity: 0.5 }); }

export interface Parts {
  /** Woodwork and everything else in plain colours. */ solid: Solids; /** Repeating materials; the first is the roof, which throws the shade on the grass. */ skins: [Skin, THREE.Material][];
  panes: Solids; lamps: Solids; /** Loose things, left out from afar. */ furnish(s: Solids, f: Fitted, i: number): void; /** On the ground round the house, in the world. */ grounds(s: Solids): void;
  sign: { material: THREE.Material; w: number; h: number; at: V }; flag: { u: number; v: number; colour: string; pole: V }; /** Where a fire burns. */ fire?: V; height(x: number, z: number): number;
}
export function raise(H: House, level: 'low' | 'medium' | 'high', p: Parts): Clubhouse {
  const group = new THREE.Group(), house = new THREE.Group(); house.position.set(H.x, H.ground, H.z); house.rotation.y = H.ry; group.add(house);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, envMapIntensity: 0.55, side: THREE.DoubleSide }), mesh = (g: THREE.BufferGeometry, m: THREE.Material, into: THREE.Object3D = house) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; into.add(o); return o; };
  mesh(p.solid.geometry(), mat); const [roof] = p.skins.map(([s, m]) => mesh(s.geometry(), m));
  const glass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.35, envMapIntensity: 1.1, emissive: new THREE.Color(1, 0.56, 0.22), emissiveIntensity: 0, side: THREE.DoubleSide }); mesh(p.panes.geometry(), glass);
  const lamp = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: new THREE.Color(1, 0.72, 0.36), emissiveIntensity: 0, side: THREE.DoubleSide }); mesh(p.lamps.geometry(), lamp).castShadow = false;
  const name = mesh(new THREE.PlaneGeometry(p.sign.w, p.sign.h), p.sign.material); name.position.set(...p.sign.at); name.castShadow = false;
  const f = new Solids(); H.fittings.forEach((x, i) => p.furnish(f, x, i)); const chairs = mesh(f.geometry(), mat);
  const g = new Solids(); p.grounds(g); const pole = H.fromHouse(p.flag.u, p.flag.v), y = p.height(pole.x, pole.z); g.add(cyl(0.035, 0.055, 8, 10), p.flag.pole, pole.x, y + 4, pole.z); g.add(new THREE.SphereGeometry(0.09, 12, 8), [0.62, 0.42, 0.16], pole.x, y + 8.05, pole.z); for (const [r, h, at] of [[0.44, 0.34, 0], [0.31, 0.16, 0.24], [0.1, 0.1, 0.36]]) g.add(new THREE.LatheGeometry([[0, h / 2], [r - 0.025, h / 2], [r, h / 2 - 0.025], [r, -h / 2]].map(([x, z]) => new THREE.Vector2(x, z)).reverse(), 28), r > 0.2 ? [0.5, 0.49, 0.46] : [0.2, 0.19, 0.18], pole.x, y + at, pole.z); const small = mesh(g.geometry(), mat, group);
  const cloth = new THREE.PlaneGeometry(1.7, 1.05, 14, 2).translate(0.85, 0, 0), flag = new THREE.Mesh(cloth, new THREE.MeshLambertMaterial({ color: p.flag.colour, side: THREE.DoubleSide })); flag.position.set(pole.x, y + 7.35, pole.z); flag.userData.base = Float32Array.from(cloth.attributes.position.array); flag.userData.width = 1.7; group.add(flag);
  // Flames: a few crossed tongues that lick up and down, brighter after dark.
  const fire = p.fire && new THREE.Group(), blaze = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }); if (fire) { fire.position.set(...p.fire!); house.add(fire); for (let i = 0; i < 7; i++) { const t = new THREE.PlaneGeometry(0.3, 1, 2, 5).translate(0, 0.5, 0), q = t.attributes.position, col = new Float32Array(q.count * 3); for (let k = 0; k < q.count; k++) { const h = q.getY(k), c = 1 - Math.abs(q.getX(k)) / 0.15; q.setX(k, q.getX(k) * Math.sin(Math.PI * (0.22 + h * 0.78)) * 1.25); const e = (1 - h) * (0.25 + 0.75 * c); col.set([1.5 * e, 0.62 * e * (0.5 + 0.5 * c), 0.14 * e * c], k * 3); } t.setAttribute('color', new THREE.BufferAttribute(col, 3)); const o = new THREE.Mesh(t, blaze); o.rotation.y = i * 0.9; o.position.set(Math.sin(i * 2.4) * 0.12, 0, Math.cos(i * 2.4) * 0.12); fire.add(o); } }
  const reach = { low: 70, medium: 130, high: 220 }[level], shade = new THREE.Group(); shade.position.copy(house.position); shade.rotation.copy(house.rotation); shade.add(new THREE.Mesh(roof.geometry, roof.material));
  return { group, shade, flag, shine() { const on = LIGHT.lamps.value.y; lamp.emissiveIntensity = on * 3.2; glass.emissiveIntensity = on * on * 0.62; blaze.color.setScalar(0.75 + on * 1.4); }, update(cam) {
    const d = Math.hypot(cam.position.x - H.x, cam.position.z - H.z); chairs.visible = d < reach; small.visible = d < reach * 2.5;
    if (fire && (fire.visible = d < reach)) { const t = performance.now() / 1000; fire.children.forEach((o, i) => { const k = 0.5 + 0.22 * Math.sin(t * (7 + i) + i * 2.1) + 0.12 * Math.sin(t * 17.3 + i * 4); o.scale.set(0.8 + k * 0.4, k * (i ? 0.95 : 1.25), 1); o.rotation.z = 0.12 * Math.sin(t * 5.1 + i * 1.7); }); }
  } };
}
