/**
 * Where the menu lives: the rooms of the clubhouse, and its porch, where the carts are shown. The reception looks out on a likeness
 * of the first hole. It is small and draws in a moment, so nothing of a course has to be loaded, or drawn, until somebody goes out to play.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Hour } from '../../../shared/hours';
import { rng } from '../../../shared/math';
import type { Sky as Weather } from '../../../shared/sky';
import { RANGE, type Venue } from '../../../shared/venue';
import type { Quality } from '../quality';
import { FLOOD, LIGHT, SUN, setLight } from './Light';
import { TEAK, TRIM, mul, soft } from './Clubhouse';
import { fitting, lobby, shop } from './ClubRooms';
import { CREAM, STONE, Solids, box, cyl, islands } from './Props';
import { bakeSky } from './Sky';
import { grassTexture } from './textures';
import { foliageMaterial, palmCrown, shrub, treeMaterial } from './Vegetation';
import { World, type Kit } from './World';

type V = [number, number, number];
/** Flat, empty and nowhere near anything that is played on. */
export const LOUNGE: Venue = { ...RANGE, height: () => 0, normal: () => ({ x: 0, y: 1, z: 0 }), surface: () => 'path', trunksNear: () => [], deck: () => null, solidsNear: () => [], floods: [], targets: [], inBounds: () => true, start: () => ({ x: 0, z: 0, yaw: 0 }), parking: () => ({ x: 60, z: 60, yaw: 0 }) };
export type Room = 'lobby' | 'shop' | 'fitting' | 'porch';
const ROOMS = { lobby, shop, fitting };
/** How bright the outdoors looks from the reception, where the lamps are always lit. */
const OUTDOORS: Record<Hour, V> = { day: [1.12, 1.1, 1.02], dawn: [0.86, 0.68, 0.56], dusk: [0.68, 0.44, 0.34], night: [0.055, 0.075, 0.13] };

/** Light for looking at clothes and clubs by, whatever the time is outside. */
const LAMP = new THREE.Vector3(-0.42, 0.78, 0.52).normalize();
const DAWN: V = [1, 0.93, 0.83];

const solidMat = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, envMapIntensity: 0.6 });

export class Showroom extends World {
  private porch = new THREE.Group(); private grounds = new THREE.Group(); private greens: { m: THREE.MeshStandardMaterial; base: THREE.Color }[] = []; private fitted: Partial<Record<Room, THREE.Group>> = {}; room: Room = 'lobby'; private indoors: THREE.Texture | null = null; private bulbs = new THREE.MeshStandardMaterial({ color: 0xfff3dc, emissive: 0xffdca0, emissiveIntensity: 0 });
  constructor(renderer: THREE.WebGLRenderer, q: Quality, kit: Partial<Kit>) { super(renderer, q, LOUNGE, kit); }

  override async build(progress: (f: number, label: string) => void): Promise<void> {
    progress(0.2, 'Painting the sky'); await new Promise((r) => setTimeout(r, 0));
    if (this.kit.sky?.hour !== LIGHT.hour + LIGHT.sky) this.kit.sky = bakeSky(this.renderer, this.q.skySize, this.kit.sky);
    this.kit.grass ??= grassTexture(this.q.level === 'low' ? 512 : 1024, Math.min(8, this.renderer.capabilities.getMaxAnisotropy()));
    progress(0.6, 'Opening the club'); await new Promise((r) => setTimeout(r, 0)); this.outside(); this.scene.add(this.grounds, this.porch); this.fit('lobby'); this.porch.visible = false; this.dress(); this.light(0, 0); progress(0.95, 'Almost there');
  }

  /** What lies outside: the first hole running away to the hills, and the porch on this side of it. */
  private outside(): void {
    const p = new Solids(), r = rng(12);
    // The porch: big pale flags, white columns and a boarded ceiling, like the veranda of the house.
    p.add(box(17, 0.4, 13), mul(STONE, 0.7), 0, -0.215, -3.2); for (let i = 0; i < 15 * 11; i++) { const k = 0.94 + r() * 0.2; p.add(box(1.115, 0.03, 1.165), mul([0.56, 0.5, 0.41], k), -7.93 + (i % 15) * 1.133, -0.015, -9.1 + Math.floor(i / 15) * 1.18); }
    for (const x of [-6.9, -2.3, 2.3, 6.9]) { p.add(soft(0.26, 3.3, 0.26, 0.02), TRIM, x, 1.65, -8.9); p.add(soft(0.44, 0.55, 0.44, 0.025), mul(STONE, 1.05), x, 0.27, -8.9); p.add(soft(0.5, 0.06, 0.5, 0.02), TRIM, x, 0.57, -8.9); p.add(soft(0.36, 0.08, 0.36, 0.02), TRIM, x, 2.92, -8.9); for (const d of [-1, 1]) p.add(box(0.09, 0.95, 0.09), TEAK, x + d * 0.36, 2.78, -8.9, 0, 0, -d * 0.8); }
    p.add(soft(16, 0.28, 0.24, 0.02), TEAK, 0, 3.22, -8.9); for (let i = 0; i < 26; i++) p.add(box(0.636, 0.05, 12.4), mul(TEAK, 0.72 + r() * 0.16), -8.1 + i * 0.65, 3.4, -3.3); for (const x of [-6.9, -2.3, 2.3, 6.9]) p.add(box(0.16, 0.18, 12), mul(TEAK, 0.8), x, 3.29, -3.1); for (const x of [-4.6, 4.6]) { p.add(soft(1.5, 0.52, 0.56, 0.04), CREAM, x, 0.26, -8.95); p.add(box(1.36, 0.03, 0.44), [0.09, 0.055, 0.03], x, 0.51, -8.95); }
    const all = new THREE.Mesh(p.geometry(), solidMat()); all.receiveShadow = true; this.porch.add(all); const lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.15, 20, 14), this.bulbs, 6), m = new THREE.Matrix4(); [-4.6, 0, 4.6].forEach((x, i) => { lamps.setMatrixAt(i, m.makeTranslation(x, 2.9, -7.4)); lamps.setMatrixAt(i + 3, m.makeTranslation(x, 2.9, -3)); }); this.porch.add(lamps);

    // The hole climbs a little as it goes, so it can be seen from indoors.
    const g = this.grounds, up = 0.03, rise = (z: number) => -0.42 + Math.max(0, -z - 10) * up, lay = (o: THREE.Mesh) => { const q = o.geometry.attributes.position; for (let i = 0; i < q.count; i++) q.setY(i, q.getY(i) + rise(q.getZ(i))); o.geometry.computeVertexNormals(); o.receiveShadow = true; g.add(o); return o; };
    const turf = this.kit.grass!.map.clone(); turf.repeat.set(46, 40); turf.needsUpdate = true; const lawn = new THREE.PlaneGeometry(260, 210, 26, 21).rotateX(-Math.PI / 2).translate(0, 0, -98); lay(new THREE.Mesh(lawn, new THREE.MeshStandardMaterial({ map: turf, color: 0xb9cc98, roughness: 0.95, envMapIntensity: 0.35 })));
    const far = new THREE.Mesh(new THREE.PlaneGeometry(9000, 5000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1b7c90, roughness: 0.2, metalness: 0.1, envMapIntensity: 0.9 })); far.position.set(0, -3, -2700); g.add(far, islands());
    // Mown in stripes, bending a little to the right, with the green in front of the hills.
    const mid = (z: number) => 1.2 + Math.sin((-z - 14) / 62) * 9 * Math.min(1, (-z - 14) / 40), strip = (z0: number, z1: number, wide: (t: number) => number, y: number, color: number, map: THREE.Texture | null, n = 30) => { const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = []; for (let i = 0; i <= n; i++) { const t = i / n, z = z0 + (z1 - z0) * t, w = wide(t), c = mid(z); for (let k = 0; k <= 8; k++) { const x = c + (k / 4 - 1) * w; pos.push(x, y, z); uv.push(x / 5, z / 5); const s = (Math.floor((x - c + 40) / 3.4) + Math.floor(-z / 9)) % 2 ? 1.06 : 0.93; col.push(s, s, s); if (i < n && k < 8) { const a = i * 9 + k; idx.push(a, a + 1, a + 9, a + 1, a + 10, a + 9); } } } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); q.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); q.setIndex(idx); q.computeVertexNormals(); lay(new THREE.Mesh(q, new THREE.MeshStandardMaterial({ color, map, vertexColors: true, roughness: 0.95, envMapIntensity: 0.35, side: THREE.DoubleSide }))); };
    const fine = turf.clone(); fine.repeat.set(1, 1); fine.needsUpdate = true; const soften = (t: number, a: number, b: number) => a + (b - a) * Math.sin(Math.min(1, t * 6) * Math.PI / 2) * Math.sin(Math.min(1, (1 - t) * 6) * Math.PI / 2);
    strip(-11.2, -17.5, (t) => soften(t, 2.6, 3.3), 0.03, 0xd6f0a4, fine, 12); strip(-28, -116, (t) => soften(t, 3, 11), 0.02, 0xcbe79a, fine, 44);
    const round = (x: number, z: number, rx: number, rz: number, color: number, y: number, map?: THREE.Texture) => lay(new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2).scale(rx, 1, rz).translate(x, y, z), new THREE.MeshStandardMaterial({ color, roughness: 0.95, envMapIntensity: 0.35, map: map ?? null }))); const gx = mid(-122);
    round(gx, -122, 12.5, 7.5, 0xc4dc8c, 0.04, fine); round(gx, -122, 10.4, 6, 0xe6f8b0, 0.055, fine); round(gx - 15, -113, 5, 2.6, 0xf4e6c0, 0.05); round(gx + 14.5, -116, 4, 2.3, 0xf4e6c0, 0.05); round(mid(-70) - 14, -70, 4.4, 2, 0xf4e6c0, 0.05);
    const pin = new Solids().add(cyl(0.05, 0.05, 4.2, 8), CREAM, gx + 2, rise(-122) + 2.1, -122).add(new THREE.PlaneGeometry(1.5, 0.95), [0.75, 0.09, 0.06], gx + 2.8, rise(-122) + 3.7, -122); for (const k of [-1, 1]) { pin.add(new THREE.SphereGeometry(0.11, 14, 10), [0.82, 0.82, 0.8], mid(-15) + k * 2.2, rise(-15) + 0.11, -15.4); } g.add(new THREE.Mesh(pin.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide })));
    // Palms and flowers either side of it.
    const at: [number, number, number][] = [[-9.5, -21, 8], [-14, -31, 9.5], [10.5, -23, 8.5], [15, -33, 9.5], [-12.5, -46, 10], [-20, -52, 9], [22, -44, 10], [25, -60, 9.5], [-17, -66, 10], [-24, -80, 10.5], [28, -78, 10], [33, -92, 9.5], [-15, -98, 10], [-27, -108, 9.5], [27, -118, 10], [-8, -128, 10], [30, -134, 11], [14, -140, 10], [-22, -138, 10], [1, -142, 9.5], [-40, -70, 11], [46, -100, 11], [-46, -120, 11], [42, -58, 11]];
    const trunk = new THREE.InstancedMesh(cyl(0.12, 0.2, 1, 8).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: 0x8d7657 }), at.length), crown = new THREE.InstancedMesh(palmCrown(4, 15, this.q.level === 'low' ? 11 : 20, this.q.level !== 'low'), foliageMaterial(this.time, 1.6), at.length), e = new THREE.Euler(), q = rng(3);
    at.forEach(([x, z, h], i) => { const lean = (q() - 0.5) * 0.12, turn = e.set(lean, q() * 6, lean), y = rise(z) - 0.1; m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(lean, 0, lean)), new THREE.Vector3(1, h, 1)); trunk.setMatrixAt(i, m); m.compose(new THREE.Vector3(x - lean * h, y + h, z + lean * h), new THREE.Quaternion().setFromEuler(turn), new THREE.Vector3(1.15, 1.15, 1.15)); crown.setMatrixAt(i, m); }); g.add(trunk, crown);
    const bush = treeMaterial(this.time, 0.3), kinds = [shrub(31, 'dome', 34, 1, [0.05, 0.12, 0.025], [0.14, 0.25, 0.05]), shrub(32, 'flower', 30, 1, [0.05, 0.12, 0.03], [0.13, 0.23, 0.05], [0.8, 0.16, 0.2])].map((k, i) => new THREE.InstancedMesh(k, bush, i ? 32 : 64)); for (let i = 0; i < 96; i++) { const [x, z] = at[i % at.length], a = q() * 6.3, d = 0.7 + q() * 3, k = 0.7 + q() * 0.7, wide = 1 + Math.max(0, -z - 40) * 0.012; m.compose(new THREE.Vector3(x + Math.cos(a) * d, rise(z), z + Math.sin(a) * d), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a, 0)), new THREE.Vector3(k * wide, k * 0.85 * wide, k * wide)); kinds[i % 3 === 0 ? 1 : 0].setMatrixAt(i % 3 === 0 ? i / 3 : i - Math.floor(i / 3) - 1, m); } g.add(...kinds);
    const leaf = new THREE.InstancedMesh(palmCrown(9, 11, 14, false), crown.material, 2); [-4.6, 4.6].forEach((x, i) => { m.compose(new THREE.Vector3(x, 0.56, -8.95), new THREE.Quaternion(), new THREE.Vector3(0.32, 0.44, 0.32)); leaf.setMatrixAt(i, m); }); this.porch.add(leaf);
    const seen = new Set<THREE.Material>(); g.traverse((o) => { const k = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (k?.color && !seen.has(k)) { seen.add(k); this.greens.push({ m: k, base: k.color.clone() }); } });
  }
  private fit(room: Room): void { if (room === 'porch' || this.fitted[room]) return; this.scene.add(this.fitted[room] = ROOMS[room]()); }

  /** Goes through the door. Each room is fitted out the first time somebody walks in. */
  enter(room: Room): void {
    if (room === this.room) return; this.room = room; this.fit(room); for (const [k, g] of Object.entries(this.fitted)) g.visible = k === room;
    this.porch.visible = room === 'porch'; this.grounds.visible = room === 'porch' || room === 'lobby'; this.dress(); this.lit.set(1e6, 0, 0); this.light(0, 0);
  }
  /** The light of the room: outside it follows the tee time, indoors the lamps are always lit, and only the view changes. */
  private dress(): void {
    FLOOD.box.value.set(1e7, 1e7, 1e-3, 1e-3); FLOOD.house.value.set(0, 0, 0, 0); FLOOD.beam.value.w = 0; this.tint(); const fog = this.scene.fog as THREE.FogExp2, out = this.room === 'porch'; this.bulbs.emissiveIntensity = LIGHT.lamps.value.y * 4 + (LIGHT.hour === 'day' ? 0 : 1); this.bulbs.color.set(0xfff3dc);
    const k = OUTDOORS[LIGHT.hour], dim = LIGHT.sky === 'sunny' || LIGHT.sky === 'windy' ? 1 : 0.72; for (const { m, base } of this.greens) { m.color.copy(base); if (!out) { m.color.r *= k[0] * dim; m.color.g *= k[1] * dim; m.color.b *= k[2] * dim; } }
    if (out) { if (LIGHT.hour === 'night') { this.skyLight.intensity = Math.max(this.skyLight.intensity, 1.5); this.sun.color.set(0xffd9a4); this.sun.intensity = 1.5; } return; }
    if (!this.indoors) { const p = new THREE.PMREMGenerator(this.renderer), room = new RoomEnvironment(); this.indoors = p.fromScene(room, 0.04).texture; p.dispose(); room.dispose(); }
    this.scene.environment = this.indoors; this.scene.environmentIntensity = 0.62; if (this.room !== 'lobby') { this.scene.background = null; fog.density = 0; } this.sun.color.setRGB(...DAWN); this.sun.intensity = 2.5; this.skyLight.color.set(0xf3f1ff); this.skyLight.groundColor.set(0x8a6b4c); this.skyLight.intensity = 0.85; this.renderer.toneMappingExposure = 0.95;
  }
  override setHour(hour: Hour, sky: Weather): void { if (LIGHT.hour === hour && LIGHT.sky === sky) return; setLight(hour, sky); this.kit.sky = bakeSky(this.renderer, this.q.skySize, this.kit.sky); this.dress(); this.lit.set(1e6, 0, 0); this.light(0, 0); }
  override light(x: number, z: number): void { const lamp = this.room !== 'porch' || LIGHT.hour === 'night' ? LAMP : SUN; this.sun.target.position.set(0, 0, -1); this.sun.position.copy(lamp).multiplyScalar(42).add(this.sun.target.position); this.sun.target.updateMatrixWorld(); void x; void z; }
  override update(t: number): void { this.time.value = t; LIGHT.lamps.value.w = t; }
  override focus(): void { /* no turf to cut */ } override cutGrass(): void { /* nor here */ } override settle(): void { /* all in view */ } override reflect(): void { /* no lakes */ } override relabel(): void { /* no signs */ }
  /** Back from a course: the lights and the air are the room's again. */
  back(): void { this.kit.sky = this.kit.sky?.hour === LIGHT.hour + LIGHT.sky ? this.kit.sky : bakeSky(this.renderer, this.q.skySize, this.kit.sky); this.dress(); this.light(0, 0); }
}
