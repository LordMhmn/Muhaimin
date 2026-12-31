import * as THREE from 'three';
import { rooted } from '../still';
import type { Venue } from '../../../shared/venue';
import { DEG } from '../../../shared/math';
import type { Wind } from '../../../shared/wind';
import type { Quality } from '../quality';
import { Shag } from './Shag';
import { buildLieGrass, buildTerrain, type TreeShadow } from './Terrain';
import { bakeSky, type Sky } from './Sky';
import { Floods } from './Floods';
import { FLOOD, HAZE, LIGHT, gradeFor, SUN, lightKey, setLight, type Place } from './Light';
import type { Hour } from '../../../shared/hours';
import { raining, type Sky as Weather } from '../../../shared/sky';
import { Rain } from './Rain';
import { bakeTreeShadow, buildVegetation } from './Vegetation';
import { buildProps, waveFlags, type Props } from './Props';
import { buildWater } from './Water';
import { buildCourse, cups, type CourseScene } from './CourseScene';
import { Mirror, type Sheet } from './Mirror';
import { Motes } from './Motes';
import { softShadows } from './looks';
import { courseOf } from '../../../shared/course';
import { PINS, POND, POND_LEVEL, groundHeight } from '../../../shared/range';
import { buildPavilion } from './Pavilion';
import { grassTexture, noiseTexture } from './textures';

/** Sky and textures shared by every venue: painted once. */
export interface Kit { sky: Sky; grass: ReturnType<typeof grassTexture>; noise: THREE.Texture }
/** How far round the player crisp shadows reach, in metres. */
const REACH = 15, RIGHT = new THREE.Vector3(), UP = new THREE.Vector3();

/** The scene of one venue. */
export class World {
  readonly scene = new THREE.Scene();
  readonly time = { value: 0 };
  /** What the flags and trees show. The range has a light sea breeze that is only for looks. */ wind: Wind = { to: 105, speed: 2.4 };
  readonly sun: THREE.DirectionalLight;
  protected readonly skyLight = new THREE.HemisphereLight(); private floods!: Floods; private reshade: (() => void) | null = null;
  private props!: Props;
  private lie!: THREE.InstancedMesh;
  private grown!: Float32Array;
  get chart(): CourseScene['chart'] | null { return this.course?.chart ?? null; }
  private course: CourseScene | null = null; private wet: THREE.Object3D | null = null; private mirror: Mirror | null = null; private motes!: Motes; private rain!: Rain; private then = 0;

  constructor(protected renderer: THREE.WebGLRenderer, protected q: Quality, readonly venue: Venue, protected kit: Partial<Kit>) {
    this.scene.fog = new THREE.FogExp2(HAZE, LIGHT.fog);
    this.sun = new THREE.DirectionalLight(LIGHT.sun, LIGHT.sunPower);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(q.shadowMap, q.shadowMap);
    const c = this.sun.shadow.camera;
    c.left = -REACH; c.right = REACH; c.top = REACH; c.bottom = -REACH; c.near = 1; c.far = 84;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.018; this.sun.shadow.radius = 2.6; softShadows(q.softShadow);
    this.scene.add(this.sun, this.sun.target);
    this.scene.add(this.skyLight);
  }

  /** Tufts all round the player, on the one course whose rough is that deep. */ private shag?: Shag;
  /** Whose sky it is under. */ private get place(): Place { return this.venue.id === 'course' ? (this.venue.site ?? 0) as Place : 0; }
  /** Builds in steps so the loading screen can breathe between them. */
  async build(progress: (f: number, label: string) => void): Promise<void> {
    const pause = () => new Promise<void>((r) => setTimeout(r, 0));
    const { renderer, q, scene } = this;
    progress(0.05, 'Painting the sky'); await pause(); setLight(LIGHT.hour, LIGHT.sky, this.place);
    if (this.kit.sky?.hour !== lightKey()) this.kit.sky = bakeSky(renderer, q.skySize, this.kit.sky);
    const sky = this.kit.sky!; this.tint();
    progress(0.2, 'Mowing the fairways'); await pause();
    const aniso = Math.min(q.level === 'low' ? 4 : 12, renderer.capabilities.getMaxAnisotropy());
    const grass = (this.kit.grass ??= grassTexture(q.level === 'low' ? 512 : 1024, aniso));
    const noise = (this.kit.noise ??= noiseTexture(256));
    await pause();
    if (this.venue.id === 'course') {
      this.props = this.course = await buildCourse(renderer, q, { sky, grass, noise }, this.time, progress, courseOf(this.venue.site ?? 0));
      scene.add(this.course.group);
    } else {
      const shadow: TreeShadow = { texture: { value: null }, matrix: { value: new THREE.Matrix4() } };
      progress(0.4, 'Shaping the greens'); await pause();
      scene.add(buildTerrain(q, grass, noise, shadow));
      progress(0.6, 'Planting palms'); await pause();
      const veg = buildVegetation(q, this.time);
      scene.add(veg);
      progress(0.8, 'Setting out the bays'); await pause();
      const balls: THREE.Vector3[] = [], house = buildPavilion(balls), holes = cups({ PINS, groundHeight }); this.props = buildProps(balls, q.level === 'low');
      scene.add(this.props.group, house.group, holes);
      this.reshade = () => { (holes.material as THREE.MeshLambertMaterial).color.setScalar(0.25 + 0.75 * LIGHT.day.value); house.shine(); veg.add(house.shade); bakeTreeShadow(renderer, veg, q.treeShadow, shadow, { x: [-76, 76], y: [-9, 5], z: [-345, 40] }); veg.remove(house.shade); }; this.reshade();
      this.wet = buildWater(noise, sky.cube, this.time); scene.add(this.wet);
    }
    if (q.mirror) {
      const sheets: Sheet[] = this.venue.id === 'course' ? courseOf(this.venue.site ?? 0).POOLS.filter((p) => p.kind === 'lake').flatMap((p) => (p.shape ? p.pts.slice(0, 1) : p.pts).map((k) => ({ x: k.x, z: -k.d, r: k.r + 6, y: k.y }))) : [{ x: POND.x, z: -POND.d, r: Math.max(POND.rx, POND.rd), y: POND_LEVEL }];
      this.mirror = new Mirror(renderer, sheets, q.mirror.every, q.mirror.scale);
    }
    this.floods = new Floods(this.venue); this.floods.shine(); scene.add(rooted(this.floods.group));
    this.motes = new Motes(q.motes, this.time); scene.add(this.motes.points); this.rain = new Rain(Math.round(q.motes * 8) + 900, this.time); this.rain.group.visible = raining(LIGHT.sky); this.motes.points.visible = !raining(LIGHT.sky); scene.add(this.rain.group);
    this.lie = buildLieGrass(q.grassBlades);
    this.grown = this.lie.instanceMatrix.array.slice() as Float32Array;
    scene.add(this.lie); if (this.venue.thick) { this.shag = new Shag(this.venue, q.level, this.time); scene.add(this.shag.mesh); }
    progress(0.92, 'Almost there'); await pause();
  }

  /** Puts the colours of the tee time on the lights and the air. */
  protected tint(): void {
    const { scene } = this, sky = this.kit.sky!, fog = scene.fog as THREE.FogExp2; scene.background = sky.cube; scene.environment = sky.env; scene.environmentIntensity = LIGHT.env; fog.color.copy(HAZE); fog.density = LIGHT.fog;
    this.sun.color.copy(LIGHT.sun); this.sun.intensity = LIGHT.sunPower; this.skyLight.color.copy(LIGHT.skyLight); this.skyLight.groundColor.copy(LIGHT.groundLight); this.skyLight.intensity = LIGHT.fill; this.renderer.toneMappingExposure = LIGHT.exposure; gradeFor(this.place);
  }
  /** Paints the distances on the signs again, in the units now chosen. */
  relabel(): void { this.scene.traverse((o) => { const draw = o.userData.sign as (() => THREE.Texture) | undefined; if (!draw) return; const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; m.map?.dispose(); m.map = draw(); }); }
  /** Another tee time, in the world as it stands. */
  setHour(hour: Hour, sky: Weather, /** The light changed while this world was put away. */ again = false): void {
    if (LIGHT.hour === hour && LIGHT.sky === sky && LIGHT.place === this.place && !again) return; setLight(hour, sky, this.place); this.rain.group.visible = raining(sky); this.motes.points.visible = !raining(sky); if (this.kit.sky?.hour !== lightKey()) this.kit.sky = bakeSky(this.renderer, this.q.skySize, this.kit.sky); this.tint(); this.course?.shine(); this.reshade?.(); this.floods.shine(); if (again) this.floods.again();
    const { x, z } = this.lit; this.lit.set(1e6, 0, 0); this.light(x, z);
  }
  /** Everything this view needs, before it is shown. */
  settle(cam: THREE.PerspectiveCamera): void { this.course?.settle(cam); }
  /** Makes a hole ready before anybody gets there. 1 once it is. */
  stock(hole: number, ms: number): number { return this.course?.stock(hole % 18, ms) ?? 1; }
  /** Give the graphics card back what only this venue used. */
  dispose(): void {
    const kept = new Set<unknown>([this.kit.grass?.map, this.kit.noise, this.kit.sky?.cube, this.kit.sky?.env]);
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh; if (!m.geometry) return; m.geometry.dispose(); if (m instanceof THREE.InstancedMesh) m.dispose();
      for (const t of [m.material].flat()) { const map = (t as THREE.MeshStandardMaterial).map; if (map && !kept.has(map)) map.dispose(); t.dispose(); }
    });
    this.sun.dispose(); this.mirror?.dispose();
  }

  /** Shave the 3D blades inside a fresh divot. */
  cutGrass(x: number, z: number, dx: number, dz: number, length: number, width: number): void {
    const p = this.lie.position, m = new THREE.Matrix4();
    if (Math.hypot(x - p.x, z - p.z) > 3) return;
    for (let i = 0; i < this.lie.count; i++) {
      this.lie.getMatrixAt(i, m);
      const ox = m.elements[12] + p.x - x, oz = m.elements[14] + p.z - z, along = ox * dx + oz * dz, across = ox * -dz + oz * dx;
      if ((along / (length * 0.56)) ** 2 + (across / (width * 0.62)) ** 2 > 1 || m.elements[5] < 0.01) continue;
      m.elements[5] = 0.001; this.lie.setMatrixAt(i, m);
    }
    this.lie.instanceMatrix.needsUpdate = true;
  }

  /** Thick rough stands up round the ball and falls in over it, most where it is deepest, and dies away outwards into the grass of the ground. */
  private thicken(deep: number): void {
    (this.lie.material as THREE.MeshStandardMaterial).color.setScalar(deep ? 0.66 : 1); if (!deep) return;
    const a = this.lie.instanceMatrix.array as Float32Array, tall = deep > 1 ? 4.4 : 3;
    for (let i = 0; i < a.length; i += 16) {
      const x = a[i + 12], z = a[i + 14], r = Math.hypot(x, z) || 0.001, k = tall * Math.max(0.12, 1 - (r / 2.5) ** 1.5), h = a[i + 5] * k; for (const j of [0, 2, 8, 10]) a[i + j] *= 1.7;
      // Right at the ball the blades stand clear of it and bend in over the top.
      if (r < 0.075) { const out = Math.max(r, 0.024), over = (deep > 1 ? 0.034 : 0.02) * (1 - r / 0.1); a[i + 12] = (x / r) * out; a[i + 14] = (z / r) * out; a[i + 4] = (-x / r) * (over / 0.02); a[i + 6] = (-z / r) * (over / 0.02); }
      a[i + 5] = h;
    }
  }
  /** Grow the close-up grass around a ball, lying along the slope there. */
  focus(x: number, y: number, z: number): void {
    const p = this.lie.position, n = this.venue.normal(x, z), on = this.venue.surface(x, z);
    if (x !== p.x || z !== p.z) { this.lie.instanceMatrix.array.set(this.grown); this.thicken(on === 'rough' ? this.venue.thick?.(x, z) ?? 0 : 0); this.lie.instanceMatrix.needsUpdate = true; }
    this.shag?.clear(x, z); p.set(x, y, z); this.lie.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(n.x, n.y, n.z));
    this.lie.visible = on !== 'sand' && on !== 'beach' && on !== 'water' && on !== 'path';
    this.light(x, z);
  }
  /**
   * Keep the crisp shadows around the player. The light always comes from the same side, floodlights included, and the shadow map
   * only ever moves by whole pixels of itself, so shadows of things that stand still stand still too.
   */
  light(x: number, z: number): void {
    const t = this.lit, y = this.venue.height(x, z); if (Math.hypot(t.x - x, t.z - z) < 0.75 && Math.abs(t.y - y) < 0.75) return; t.set(x, y, z);
    const c = this.sun.shadow.camera, px = (c.right - c.left) / this.q.shadowMap, py = (c.top - c.bottom) / this.q.shadowMap, to = this.sun.target.position;
    RIGHT.set(0, 1, 0).cross(SUN).normalize(); UP.copy(SUN).cross(RIGHT).normalize();
    const r = Math.round(t.dot(RIGHT) / px) * px, u = Math.round(t.dot(UP) / py) * py; to.copy(SUN).multiplyScalar(t.dot(SUN)).addScaledVector(RIGHT, r).addScaledVector(UP, u);
    this.sun.position.copy(to).addScaledVector(SUN, 42); this.sun.target.updateMatrixWorld();
  }
  protected lit = new THREE.Vector3(1e6, 0, 0);

  /** Show what the ball cam can see instead of what the player can; null puts it back. */
  bush(x: number, z: number): boolean { return this.venue.bush?.(x, z) ?? false; }
  /** Headlights, once it is dark enough to want them. */
  headlights(at: { x: number; z: number; yaw: number } | null): void { if (at && LIGHT.lamps.value.x > 0) FLOOD.beam.value.set(at.x, at.z, at.yaw, 0.35 + 0.65 * LIGHT.lamps.value.x); else FLOOD.beam.value.w = 0; }
  drone(cam: THREE.PerspectiveCamera | null, land = 2, light = false): void { this.course?.drone(cam, land, light); if (light) { const on = !cam; if (cam) this.near = this.lie.visible; this.lie.visible = on && this.near; if (this.shag) this.shag.mesh.visible = on; this.motes.points.visible = on && !raining(LIGHT.sky); } }
  private near = false;
  /** Where the crisp shadows are; given back later to put them there again. */
  shine(to?: [THREE.Vector3, THREE.Vector3]): [THREE.Vector3, THREE.Vector3] {
    if (to) { this.sun.position.copy(to[0]); this.sun.target.position.copy(to[1]); this.sun.target.updateMatrixWorld(); this.lit.set(1e6, 0, 0); } return [this.sun.position.clone(), this.sun.target.position.clone()];
  }
  /** Redraws the reflection in the nearest lake. `away` are things only the player's own eyes see. */
  reflect(cam: THREE.PerspectiveCamera, w: number, h: number, away: THREE.Object3D[]): void {
    this.mirror?.update(cam, w, h, (m) => {
      const shown = [...away, this.lie, ...(this.shag ? [this.shag.mesh] : []), this.motes.points, this.rain.group].map((o) => [o, o.visible] as const); for (const [o] of shown) o.visible = false; this.course?.mirrored(m); if (this.wet) this.wet.visible = false;
      this.renderer.render(this.scene, m); this.course?.mirrored(null); if (this.wet) this.wet.visible = true; for (const [o, on] of shown) o.visible = on;
    });
  }
  update(t: number, cam: THREE.PerspectiveCamera, px = 600): void {
    const lag = Math.min(14, Math.max(1.2, (t - this.then) * 120));
    if (this.rain.group.visible) this.rain.update(cam, this.venue.height(cam.position.x, cam.position.z), Math.min(0.1, Math.max(0, t - this.then)), this.wind); this.then = t; this.time.value = t; LIGHT.lamps.value.w = t; this.floods.update(px); this.course?.update(cam); this.shag?.update(cam.position.x, cam.position.z, lag); this.motes.update(cam, this.venue.height(cam.position.x, cam.position.z), t, this.wind, px);
    waveFlags(this.props.flags, t, this.wind.to * DEG, Math.min(1, 0.2 + this.wind.speed / 6), cam.position);
  }
}
