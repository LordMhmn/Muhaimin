/**
 * Where the menu lives: the rooms of the clubhouse, and its porch, where the carts are shown. Every
 * course has its own, and its reception looks out on a likeness of its first hole. It is small and draws in a moment, so nothing of a course has to be loaded, or drawn, until somebody goes out to play.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { SiteId } from '../../../shared/course';
import type { Hour } from '../../../shared/hours';
import type { Sky as Weather } from '../../../shared/sky';
import { RANGE, type Venue } from '../../../shared/venue';
import type { Quality } from '../quality';
import { FLOOD, LIGHT, gradeFor, SUN, lightKey, setLight } from './Light';
import { fitting, lobby, shop } from './ClubRooms';
import { outlook, porch } from './Outlook';
import { bakeSky } from './Sky';
import { grassTexture } from './textures';
import { World, type Kit } from './World';

type V = [number, number, number];
/** Flat, empty and nowhere near anything that is played on. */
export const LOUNGE: Venue = { ...RANGE, height: () => 0, normal: () => ({ x: 0, y: 1, z: 0 }), surface: () => 'path', trunksNear: () => [], deck: () => null, solidsNear: () => [], floods: [], targets: [], inBounds: () => true, start: () => ({ x: 0, z: 0, yaw: 0 }), parking: () => ({ x: 60, z: 60, yaw: 0 }) };
export type Room = 'lobby' | 'shop' | 'fitting' | 'porch';
const ROOMS = { lobby, shop, fitting };
interface Club { rooms: Partial<Record<Room, THREE.Group>>; /** Its first hole, seen from the reception and the porch. */ hole?: THREE.Group; greens: { m: THREE.MeshStandardMaterial; base: THREE.Color }[] }
/** How bright the outdoors looks from the reception, where the lamps are always lit. */
const OUTDOORS: Record<Hour, V> = { day: [1.12, 1.1, 1.02], dawn: [0.86, 0.68, 0.56], dusk: [0.68, 0.44, 0.34], night: [0.055, 0.075, 0.13] };

/** Light for looking at clothes and clubs by, whatever the time is outside. */
const LAMP = new THREE.Vector3(-0.42, 0.78, 0.52).normalize();
const DAWN: V = [1, 0.93, 0.83];

export class Showroom extends World {
  private clubs: Partial<Record<SiteId, Club>> = {}; room: Room = 'lobby'; private indoors: THREE.Texture | null = null; private bulbs = new THREE.MeshStandardMaterial({ color: 0xfff3dc, emissive: 0xffdca0, emissiveIntensity: 0 });
  constructor(renderer: THREE.WebGLRenderer, q: Quality, kit: Partial<Kit>, /** Whose clubhouse it is. */ private site: SiteId = 0) { super(renderer, q, LOUNGE, kit); }

  override async build(progress: (f: number, label: string) => void): Promise<void> {
    progress(0.2, 'Painting the sky'); await new Promise((r) => setTimeout(r, 0));
    if (this.kit.sky?.hour !== lightKey()) this.kit.sky = bakeSky(this.renderer, this.q.skySize, this.kit.sky);
    this.kit.grass ??= grassTexture(this.q.level === 'low' ? 512 : 1024, Math.min(8, this.renderer.capabilities.getMaxAnisotropy()));
    progress(0.6, 'Opening the club'); await new Promise((r) => setTimeout(r, 0)); this.open(); progress(0.95, 'Almost there');
  }

  /** The parts of a clubhouse that are wanted now, made the first time they are. */
  private fit(room: Room): void {
    const club = (this.clubs[this.site] ??= { rooms: {}, greens: [] }), kit = { low: this.q.level === 'low', turf: this.kit.grass!.map, time: this.time, bulbs: this.bulbs };
    if ((room === 'porch' || room === 'lobby') && !club.hole) { this.scene.add(club.hole = outlook(this.site, kit)); const seen = new Set<THREE.Material>(); club.hole.traverse((o) => { const k = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (k?.color && !seen.has(k)) { seen.add(k); club.greens.push({ m: k, base: k.color.clone() }); } }); }
    if (!club.rooms[room]) this.scene.add(club.rooms[room] = room === 'porch' ? porch(this.site, kit) : ROOMS[room](this.site));
  }
  /** Shows the room the menu is in, and nothing else. */
  private open(): void {
    this.fit(this.room); for (const [k, club] of Object.entries(this.clubs)) { const here = +k === this.site; for (const [room, g] of Object.entries(club!.rooms)) g.visible = here && room === this.room; if (club!.hole) club!.hole.visible = here && (this.room === 'porch' || this.room === 'lobby'); }
    this.dress(); this.lit.set(1e6, 0, 0); this.light(0, 0);
  }

  /** Goes through the door. */
  enter(room: Room): void { if (room === this.room) return; this.room = room; this.open(); }
  /** Moves to the clubhouse of another course. A phone keeps one at a time. */
  visit(site: SiteId): void { if (site === this.site) return; const was = this.site; this.site = site; if (this.q.level === 'low') this.clear(was); this.open(); }
  private clear(site: SiteId): void {
    const club = this.clubs[site]; if (!club) return; delete this.clubs[site]; const turf = this.kit.grass?.map;
    for (const g of [...Object.values(club.rooms), club.hole]) { if (!g) continue; g.removeFromParent(); g.traverse((o) => { const m = o as THREE.Mesh; if (!m.geometry) return; m.geometry.dispose(); if (m instanceof THREE.InstancedMesh) m.dispose(); for (const t of [m.material].flat()) { if (t === this.bulbs) continue; const map = (t as THREE.MeshStandardMaterial).map; if (map && map !== turf) map.dispose(); t.dispose(); } }); }
  }
  /** The light of the room: outside it follows the tee time, indoors the lamps are always lit, and only the view changes. */
  private dress(): void {
    FLOOD.box.value.set(1e7, 1e7, 1e-3, 1e-3); FLOOD.house.value.set(0, 0, 0, 0); FLOOD.beam.value.w = 0; this.tint(); gradeFor(null); const fog = this.scene.fog as THREE.FogExp2, out = this.room === 'porch'; this.bulbs.emissiveIntensity = LIGHT.lamps.value.y * 4 + (LIGHT.hour === 'day' ? 0 : 1); this.bulbs.color.set(0xfff3dc);
    const k = OUTDOORS[LIGHT.hour], dim = LIGHT.sky === 'sunny' || LIGHT.sky === 'windy' ? 1 : 0.72; for (const { m, base } of this.clubs[this.site]?.greens ?? []) { m.color.copy(base); if (!out) { m.color.r *= k[0] * dim; m.color.g *= k[1] * dim; m.color.b *= k[2] * dim; } }
    if (out) { if (LIGHT.hour === 'night') { this.skyLight.intensity = Math.max(this.skyLight.intensity, 1.5); this.sun.color.set(0xffd9a4); this.sun.intensity = 1.5; } return; }
    if (!this.indoors) { const p = new THREE.PMREMGenerator(this.renderer), room = new RoomEnvironment(); this.indoors = p.fromScene(room, 0.04).texture; p.dispose(); room.dispose(); }
    this.scene.environment = this.indoors; this.scene.environmentIntensity = 0.62; if (this.room !== 'lobby') { this.scene.background = null; fog.density = 0; } this.sun.color.setRGB(...DAWN); this.sun.intensity = 2.5; this.skyLight.color.set(0xf3f1ff); this.skyLight.groundColor.set(0x8a6b4c); this.skyLight.intensity = 0.85; this.renderer.toneMappingExposure = 0.95;
  }
  override setHour(hour: Hour, sky: Weather): void { if (LIGHT.hour === hour && LIGHT.sky === sky) return; setLight(hour, sky, 0); this.kit.sky = bakeSky(this.renderer, this.q.skySize, this.kit.sky); this.dress(); this.lit.set(1e6, 0, 0); this.light(0, 0); }
  override light(x: number, z: number): void { const lamp = this.room !== 'porch' || LIGHT.hour === 'night' ? LAMP : SUN; this.sun.target.position.set(0, 0, -1); this.sun.position.copy(lamp).multiplyScalar(42).add(this.sun.target.position); this.sun.target.updateMatrixWorld(); void x; void z; }
  override update(t: number): void { this.time.value = t; LIGHT.lamps.value.w = t; }
  override focus(): void { /* no turf to cut */ } override cutGrass(): void { /* nor here */ } override settle(): void { /* all in view */ } override reflect(): void { /* no lakes */ } override relabel(): void { /* no signs */ }
  /** Back from a course: the lights and the air are the room's again. */
  back(): void { setLight(LIGHT.hour, LIGHT.sky, 0); this.kit.sky = this.kit.sky?.hour === lightKey() ? this.kit.sky : bakeSky(this.renderer, this.q.skySize, this.kit.sky); this.dress(); this.light(0, 0); }
}
