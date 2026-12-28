/**
 * Where the menu lives: a terrace of the club to stand on, and the pro shop indoors. It is small and draws in a moment, so nothing
 * of a course has to be loaded, or drawn, until somebody goes out to play.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Hour } from '../../../shared/hours';
import { rng } from '../../../shared/math';
import type { Sky as Weather } from '../../../shared/sky';
import { RANGE, type Venue } from '../../../shared/venue';
import { BagModel } from '../BagModel';
import { rgb } from '../body';
import { headcover } from '../covers';
import type { Quality } from '../quality';
import { FLOOD, LIGHT, SUN, setLight } from './Light';
import { CREAM, STONE, Solids, WOOD, WOOD_DARK, box, cyl, islands } from './Props';
import { bakeSky } from './Sky';
import { canvas, grassTexture } from './textures';
import { foliageMaterial, palmCrown, shrub, treeMaterial } from './Vegetation';
import { World, type Kit } from './World';

type V = [number, number, number];
/** Flat, empty and nowhere near anything that is played on. */
export const LOUNGE: Venue = { ...RANGE, height: () => 0, normal: () => ({ x: 0, y: 1, z: 0 }), surface: () => 'path', trunksNear: () => [], deck: () => null, solidsNear: () => [], floods: [], targets: [], inBounds: () => true, start: () => ({ x: 0, z: 0, yaw: 0 }), parking: () => ({ x: 60, z: 60, yaw: 0 }) };
export type Room = 'terrace' | 'shop';

/** Light for looking at clothes and clubs by, whatever the time is outside. */
const LAMP = new THREE.Vector3(-0.42, 0.78, 0.52).normalize();
const DAWN: V = [1, 0.93, 0.83];

/** Boards: long planks, each with its own shade and a little grain. */
function boards(base: [number, number, number], rows: number): THREE.CanvasTexture {
  const n = 1024, [c, g] = canvas(n, n), r = rng(11), h = n / rows;
  for (let j = 0; j < rows; j++) for (let x = -r() * 420; x < n; ) {
    const w = 300 + r() * 320, k = 0.9 + r() * 0.2; g.fillStyle = `rgb(${base.map((v) => Math.round(v * k)).join()})`; g.fillRect(x, j * h, w, h);
    for (let i = 0; i < 16; i++) { g.strokeStyle = `rgba(40,20,8,${0.03 + r() * 0.05})`; g.lineWidth = 1 + r() * 1.6; const y = j * h + r() * h; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + w * 0.3, y + (r() - 0.5) * 7, x + w * 0.6, y + (r() - 0.5) * 7, x + w, y); g.stroke(); }
    g.fillStyle = 'rgba(20,10,4,.5)'; g.fillRect(x, j * h, 2, h); x += w;
  }
  g.fillStyle = 'rgba(20,10,4,.45)'; for (let j = 0; j < rows; j++) g.fillRect(0, j * h, n, 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
const flat = (w: number, d: number, m: THREE.Material, y: number, z: number) => { const f = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), m); f.position.set(0, y, z); f.receiveShadow = true; return f; };
const solidMat = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, envMapIntensity: 0.6 });

export class Showroom extends World {
  private terrace = new THREE.Group(); private shop: THREE.Group | null = null; room: Room = 'terrace'; private indoors: THREE.Texture | null = null; private bulbs = new THREE.MeshStandardMaterial({ color: 0xfff3dc, emissive: 0xffdca0, emissiveIntensity: 0 }); private planks = boards([164, 118, 76], 8);
  constructor(renderer: THREE.WebGLRenderer, q: Quality, kit: Partial<Kit>) { super(renderer, q, LOUNGE, kit); }

  override async build(progress: (f: number, label: string) => void): Promise<void> {
    progress(0.2, 'Painting the sky'); await new Promise((r) => setTimeout(r, 0));
    if (this.kit.sky?.hour !== LIGHT.hour + LIGHT.sky) this.kit.sky = bakeSky(this.renderer, this.q.skySize, this.kit.sky);
    this.kit.grass ??= grassTexture(this.q.level === 'low' ? 512 : 1024, Math.min(8, this.renderer.capabilities.getMaxAnisotropy()));
    progress(0.6, 'Opening the club'); await new Promise((r) => setTimeout(r, 0)); this.outside(); this.scene.add(this.terrace); this.dress(); this.light(0, 0); progress(0.95, 'Almost there');
  }

  /** The terrace: a deck under a pergola, with the lawn, the sea and the hills beyond. */
  private outside(): void {
    const g = this.terrace, s = new Solids(), deck = new THREE.MeshStandardMaterial({ map: this.planks, roughness: 0.66, envMapIntensity: 0.6 }); this.planks.repeat.set(7, 6);
    g.add(flat(15, 11, deck, 0, -0.4)); s.add(box(15.3, 0.34, 0.24), STONE, 0, -0.16, -5.95); s.add(box(15.3, 0.07, 0.3), CREAM, 0, 0.03, -5.97);
    // A low rail of glass and timber, open in the middle.
    const glass: THREE.BufferGeometry[] = [], pane = (x: number, w: number) => { glass.push(box(w, 0.62, 0.012).translate(x, 0.46, -5.8)); };
    for (const k of [-1, 1]) { for (const x of [1.9, 4.45, 7.0]) s.add(box(0.09, 0.98, 0.09), WOOD_DARK, k * x, 0.49, -5.8); s.add(box(5.4, 0.055, 0.13), WOOD, k * 4.45, 0.985, -5.8); pane(k * 3.175, 2.4); pane(k * 5.725, 2.4); }
    // Pergola.
    for (const x of [-6.6, 6.6]) for (const z of [-5.2, 2.4]) { s.add(box(0.24, 3.5, 0.24), WOOD_DARK, x, 1.75, z); s.add(box(0.44, 0.36, 0.44), STONE, x, 0.18, z); }
    for (const z of [-5.2, 2.4]) s.add(box(14.2, 0.24, 0.16), WOOD_DARK, 0, 3.5, z); for (let i = 0; i < 13; i++) s.add(box(0.09, 0.17, 8.6), WOOD, -6.6 + i * 1.1, 3.7, -1.4);
    // Planters at the corners.
    for (const x of [-5.4, 5.4]) { s.add(new RoundedBoxGeometry(1.25, 0.56, 0.62, 3, 0.05), CREAM, x, 0.28, -5.25); s.add(box(1.12, 0.03, 0.5), [0.09, 0.055, 0.03], x, 0.55, -5.25); }
    const all = new THREE.Mesh(s.geometry(), solidMat()); all.castShadow = all.receiveShadow = true; g.add(all);
    const lamps = new THREE.Mesh(new THREE.SphereGeometry(0.1, 18, 12), this.bulbs), rail = new THREE.InstancedMesh(lamps.geometry, this.bulbs, 6), m = new THREE.Matrix4(); [-5.5, -3.3, -1.1, 1.1, 3.3, 5.5].forEach((x, i) => rail.setMatrixAt(i, m.makeTranslation(x, 3.28, -5.2))); g.add(rail);
    const panes = new THREE.MeshStandardMaterial({ color: 0xdff1ee, transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.1, depthWrite: false }); for (const p of glass) g.add(new THREE.Mesh(p, panes));
    // The lawn runs down to the water.
    const turf = this.kit.grass!.map.clone(); turf.repeat.set(46, 34); turf.needsUpdate = true; g.add(flat(230, 120, new THREE.MeshStandardMaterial({ map: turf, color: 0xc9d8a8, roughness: 0.95, envMapIntensity: 0.35 }), -0.42, -65.8));
    const far = new THREE.Mesh(new THREE.PlaneGeometry(9000, 5000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1b7c90, roughness: 0.2, metalness: 0.1, envMapIntensity: 0.9 })); far.position.set(0, -3, -2624); g.add(far, islands());
    g.add(flat(236, 14, new THREE.MeshStandardMaterial({ color: 0xe9d7a8, roughness: 1 }), -0.8, -131));
    // A practice green with its flag, and a bunker beside it.
    const round = (x: number, z: number, rx: number, rz: number, color: number, y: number, map?: THREE.Texture) => { const m = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2).scale(rx, 1, rz), new THREE.MeshStandardMaterial({ color, roughness: 0.95, envMapIntensity: 0.35, map: map ?? null })); m.position.set(x, y, z); m.receiveShadow = true; g.add(m); }, fine = turf.clone(); fine.repeat.set(9, 6); fine.needsUpdate = true;
    round(6, -34, 12.4, 7.4, 0xc4dc8c, -0.4, fine); round(6, -34, 10.6, 6, 0xe2f6a6, -0.385, fine); round(-9, -29, 4.2, 2, 0xf1e2ba, -0.39); round(20.5, -37, 3.4, 2.1, 0xf1e2ba, -0.39);
    const pin = new Solids().add(cyl(0.02, 0.02, 2.3, 8), CREAM, 7.5, 0.75, -34.5).add(new THREE.PlaneGeometry(0.62, 0.4), [0.86, 0.45, 0.04], 7.82, 1.68, -34.5).geometry(); g.add(new THREE.Mesh(pin, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide })));
    // Palms either side of the view.
    const at: [number, number, number][] = [[-15, -17, 8], [-21, -25, 9.5], [-12, -34, 9], [-30, -40, 10], [13, -20, 9.5], [19, -15, 8], [24, -31, 10], [11, -43, 9], [34, -48, 10.5], [-40, -62, 10], [-18, -72, 9], [44, -70, 10], [17, -82, 9.5], [-52, -88, 10], [58, -96, 10], [30, -106, 9]];
    const trunk = new THREE.InstancedMesh(cyl(0.12, 0.2, 1, 8).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: 0x8d7657 }), at.length), crown = new THREE.InstancedMesh(palmCrown(4, 15, this.q.level === 'low' ? 11 : 20, this.q.level !== 'low'), foliageMaterial(this.time, 1.6), at.length), e = new THREE.Euler(), r = rng(3);
    at.forEach(([x, z, h], i) => { const lean = (r() - 0.5) * 0.12, turn = e.set(lean, r() * 6, lean); m.compose(new THREE.Vector3(x, -0.5, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(lean, 0, lean)), new THREE.Vector3(1, h, 1)); trunk.setMatrixAt(i, m); m.compose(new THREE.Vector3(x - lean * h, -0.5 + h, z + lean * h), new THREE.Quaternion().setFromEuler(turn), new THREE.Vector3(1.15, 1.15, 1.15)); crown.setMatrixAt(i, m); }); g.add(trunk, crown);
    const bush = treeMaterial(this.time, 0.3), kinds = [shrub(31, 'dome', 34, 1, [0.05, 0.12, 0.025], [0.14, 0.25, 0.05]), shrub(32, 'flower', 30, 1, [0.05, 0.12, 0.03], [0.13, 0.23, 0.05], [0.8, 0.16, 0.2])].map((k, i) => new THREE.InstancedMesh(k, bush, i ? 20 : 40)); for (let i = 0; i < 60; i++) { const [x, z] = at[i % at.length], a = r() * 6.3, d = 0.9 + r() * 2.4, k = 0.6 + r() * 0.6; m.compose(new THREE.Vector3(x + Math.cos(a) * d, -0.42, z + Math.sin(a) * d), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a, 0)), new THREE.Vector3(k, k * 0.85, k)); kinds[i % 3 === 0 ? 1 : 0].setMatrixAt(i % 3 === 0 ? i / 3 : i - Math.floor(i / 3) - 1, m); } g.add(...kinds);
    const leaf = new THREE.InstancedMesh(palmCrown(9, 11, 14, false), crown.material, 2); [-5.4, 5.4].forEach((x, i) => { m.compose(new THREE.Vector3(x, 0.62, -5.25), new THREE.Quaternion(), new THREE.Vector3(0.3, 0.42, 0.3)); leaf.setMatrixAt(i, m); }); g.add(leaf);
  }

  /** The pro shop: boards underfoot, slatted walls, lit shelves with things on them. */
  private inside(): THREE.Group {
    const g = new THREE.Group(), s = new Solids(), W = 9, B = -6.4, lit: THREE.BufferGeometry[] = [], wall: V = [0.60, 0.565, 0.49], slat: V = [0.33, 0.2, 0.105], planks = this.planks.clone(); planks.repeat.set(8, 6); planks.needsUpdate = true;
    g.add(flat(18, 13, new THREE.MeshStandardMaterial({ map: planks, color: 0xf0dfca, roughness: 0.5, envMapIntensity: 0.7 }), 0, -0.4));
    s.add(box(18, 4.6, 0.2), wall, 0, 2.3, B); for (const k of [-1, 1]) s.add(box(0.2, 4.6, 13), wall, k * W, 2.3, -0.4); s.add(box(18, 0.2, 13), [0.72, 0.69, 0.62], 0, 4.55, -0.4);
    for (let i = 0; i < 6; i++) s.add(box(0.22, 0.24, 13), slat, -7.5 + i * 3, 4.36, -0.4); s.add(box(18, 0.16, 0.1), WOOD_DARK, 0, 0.08, B + 0.13);
    // Slatted panels between the shelves.
    const panel = (x: number, w: number) => { const n = Math.round(w / 0.115); for (let i = 0; i < n; i++) s.add(box(0.07, 3.5, 0.05), slat, x - w / 2 + (i + 0.5) * (w / n), 1.92, B + 0.13); };
    panel(-8.2, 1.3); panel(-3.3, 1.5); panel(3.3, 1.5); panel(8.2, 1.3);
    // Three bays of shelves: shirts, covers and shoe boxes.
    const r = rng(21), tones = ['#1f3a63', '#eceae4', '#1f5c46', '#d8b98a', '#a3262a', '#7ec3dd', '#8b9097', '#f0b8c6'].map(rgb), at = B + 0.42, shelf = (x: number, w: number) => {
      s.add(box(w, 3.3, 0.05), [0.2, 0.125, 0.07], x, 1.86, B + 0.13); for (const k of [-1, 1]) s.add(box(0.07, 3.3, 0.56), WOOD_DARK, x + k * (w / 2), 1.86, at - 0.02); s.add(box(w + 0.07, 0.42, 0.62), WOOD_DARK, x, 0.21, at); for (const y of [1.12, 1.82, 2.52, 3.49]) { s.add(box(w, 0.045, 0.52), WOOD, x, y, at); lit.push(box(w - 0.16, 0.014, 0.03).translate(x, y - 0.032, at + 0.2)); }
    };
    shelf(-5.8, 3.1); shelf(0, 4.7); shelf(5.8, 3.1);
    const shirts = (x: number, y: number) => { for (let i = 0; i < 4; i++) s.add(new RoundedBoxGeometry(0.42, 0.075, 0.32, 3, 0.03), tones[Math.floor(r() * tones.length)], x + (r() - 0.5) * 0.012, y + 0.06 + i * 0.076, at); }, crate = (x: number, y: number, n: number) => { for (let i = 0; i < n; i++) { const c = tones[Math.floor(r() * tones.length)]; s.add(new RoundedBoxGeometry(0.44, 0.17, 0.34, 2, 0.008), c, x, y + 0.108 + i * 0.176, at); s.add(new RoundedBoxGeometry(0.452, 0.05, 0.352, 2, 0.008), c.map((v) => v * 0.78) as V, x, y + 0.172 + i * 0.176, at); } };
    for (const y of [0.42, 1.14, 1.84, 2.54]) { for (let i = 0; i < 4; i++) shirts(-6.9 + i * 0.73, y); for (let i = 0; i < 4; i++) crate(4.7 + i * 0.73, y, y < 1 ? 2 : 1 + Math.floor(r() * 2)); }
    for (const x of [-1.9, -1.3, 1.3, 1.9]) shirts(x, 2.54); for (const x of [-0.5, 0.5]) crate(x, 2.54, 2);
    const all = new THREE.Mesh(s.geometry(), solidMat()); all.receiveShadow = true; g.add(all); const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(...DAWN).multiplyScalar(1.7) }); for (const l of lit) g.add(new THREE.Mesh(l, glow));
    // Real goods on the middle shelves: covers above, three bags beneath.
    (['bone', 'racer', 'tiger', 'argyle', 'eagle', 'knit', 'panda'] as const).forEach((k, i) => { const c = headcover('driver', k, ['#1f3a63', '#1f5c46', '#17191d', '#a3262a', '#22386a', '#eceae4', '#7ec3dd'][i], 0.2, false), o = new THREE.Mesh(c.geo, c.mat); o.position.set(-1.98 + i * 0.66, 2.0, at); o.rotation.y = -0.4; o.scale.setScalar(1.6); g.add(o); });
    ([['tailor-staff', '#17191d', -1.45], ['pong-staff', '#eceae4', 0], ['faraway-staff', '#1f3a63', 1.45]] as const).forEach(([k, c, x]) => { const b = new BagModel(false, false); b.pack({ bag: `bag:${k}:${c}` }, {}); b.position.set(x, 0.42, at + 0.02); b.scale.setScalar(0.62); g.add(b); });
    // Pendant lamps.
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.26, 28, 1, true), new THREE.MeshStandardMaterial({ color: 0x18372e, roughness: 0.5, side: THREE.DoubleSide })), bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), glow); for (const x of [-4.5, 0, 4.5]) { const a = shade.clone(), q = bulb.clone(); a.position.set(x, 3.5, -3.6); q.position.set(x, 3.42, -3.6); const rod = new THREE.Mesh(cyl(0.008, 0.008, 0.9, 6), a.material); rod.position.set(x, 4.05, -3.6); g.add(a, q, rod); }
    return g;
  }

  /** Goes through the door. The shop is fitted out the first time somebody walks in. */
  enter(room: Room): void {
    if (room === this.room) return; this.room = room; if (room === 'shop' && !this.shop) { this.shop = this.inside(); this.scene.add(this.shop); }
    this.terrace.visible = room === 'terrace'; if (this.shop) this.shop.visible = room === 'shop'; this.dress(); this.lit.set(1e6, 0, 0); this.light(0, 0);
  }
  /** The light of the room: outside it follows the tee time, indoors it never changes. */
  private dress(): void {
    FLOOD.box.value.set(1e7, 1e7, 1e-3, 1e-3); FLOOD.house.value.set(0, 0, 0, 0); FLOOD.beam.value.w = 0; this.tint(); const fog = this.scene.fog as THREE.FogExp2; this.bulbs.emissiveIntensity = LIGHT.lamps.value.y * 4 + (LIGHT.hour === 'day' ? 0 : 1); this.bulbs.color.set(0xfff3dc);
    if (this.room === 'terrace') { if (LIGHT.hour === 'night') { this.skyLight.intensity = Math.max(this.skyLight.intensity, 1.5); this.sun.color.set(0xffd9a4); this.sun.intensity = 1.5; } return; }
    if (!this.indoors) { const p = new THREE.PMREMGenerator(this.renderer), room = new RoomEnvironment(); this.indoors = p.fromScene(room, 0.04).texture; p.dispose(); room.dispose(); }
    this.scene.environment = this.indoors; this.scene.environmentIntensity = 0.62; this.scene.background = null; fog.density = 0; this.sun.color.setRGB(...DAWN); this.sun.intensity = 2.5; this.skyLight.color.set(0xf3f1ff); this.skyLight.groundColor.set(0x8a6b4c); this.skyLight.intensity = 0.85; this.renderer.toneMappingExposure = 0.95;
  }
  override setHour(hour: Hour, sky: Weather): void { if (LIGHT.hour === hour && LIGHT.sky === sky) return; setLight(hour, sky); this.kit.sky = bakeSky(this.renderer, this.q.skySize, this.kit.sky); this.dress(); this.lit.set(1e6, 0, 0); this.light(0, 0); }
  override light(x: number, z: number): void { const lamp = this.room === 'shop' || LIGHT.hour === 'night' ? LAMP : SUN; this.sun.target.position.set(0, 0, -1); this.sun.position.copy(lamp).multiplyScalar(42).add(this.sun.target.position); this.sun.target.updateMatrixWorld(); void x; void z; }
  override update(t: number): void { this.time.value = t; LIGHT.lamps.value.w = t; }
  override focus(): void { /* no turf to cut */ } override cutGrass(): void { /* nor here */ } override settle(): void { /* all in view */ } override reflect(): void { /* no lakes */ } override relabel(): void { /* no signs */ }
  /** Back from a course: the lights and the air are the room's again. */
  back(): void { this.kit.sky = this.kit.sky?.hour === LIGHT.hour + LIGHT.sky ? this.kit.sky : bakeSky(this.renderer, this.q.skySize, this.kit.sky); this.dress(); this.light(0, 0); }
}
