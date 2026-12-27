import * as THREE from 'three';
import type { Venue } from '../../../shared/venue';
import { DEG } from '../../../shared/math';
import type { Wind } from '../../../shared/wind';
import type { Quality } from '../quality';
import { buildLieGrass, buildTerrain, type TreeShadow } from './Terrain';
import { bakeSky, HAZE, SUN } from './Sky';
import { bakeTreeShadow, buildVegetation } from './Vegetation';
import { buildProps, waveFlags, type Props } from './Props';
import { buildWater } from './Water';
import { buildCourse, type CourseScene } from './CourseScene';
import { grassTexture, noiseTexture } from './textures';

/** Sky and textures shared by every venue: painted once. */
export interface Kit { sky: ReturnType<typeof bakeSky>; grass: ReturnType<typeof grassTexture>; noise: THREE.Texture }

/** The scene of one venue. */
export class World {
  readonly scene = new THREE.Scene();
  readonly time = { value: 0 };
  /** What the flags and trees show. The range has a light sea breeze that is only for looks. */ wind: Wind = { to: 105, speed: 2.4 };
  readonly sun: THREE.DirectionalLight;
  private props!: Props;
  private lie!: THREE.InstancedMesh;
  private grown!: Float32Array;
  private course: CourseScene | null = null;

  constructor(private renderer: THREE.WebGLRenderer, private q: Quality, readonly venue: Venue, private kit: Partial<Kit>) {
    this.scene.fog = new THREE.FogExp2(HAZE, 0.00034);
    this.sun = new THREE.DirectionalLight(new THREE.Color(1, 0.89, 0.7), 5.0);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(q.shadowMap, q.shadowMap);
    const c = this.sun.shadow.camera;
    c.left = -13; c.right = 13; c.top = 9; c.bottom = -9; c.near = 1; c.far = 70;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.018;
    this.scene.add(this.sun, this.sun.target);
    this.scene.add(new THREE.HemisphereLight(new THREE.Color(0.62, 0.78, 1), new THREE.Color(0.30, 0.34, 0.16), 0.55));
  }

  /** Builds in steps so the loading screen can breathe between them. */
  async build(progress: (f: number, label: string) => void): Promise<void> {
    const pause = () => new Promise<void>((r) => setTimeout(r, 0));
    const { renderer, q, scene } = this;
    progress(0.05, 'Painting the sky'); await pause();
    const sky = (this.kit.sky ??= bakeSky(renderer, q.skySize));
    scene.background = sky.cube;
    scene.environment = sky.env;
    scene.environmentIntensity = 0.6;
    progress(0.2, 'Mowing the fairways'); await pause();
    const aniso = Math.min(q.level === 'low' ? 4 : 12, renderer.capabilities.getMaxAnisotropy());
    const grass = (this.kit.grass ??= grassTexture(q.level === 'low' ? 512 : 1024, aniso));
    const noise = (this.kit.noise ??= noiseTexture(256));
    await pause();
    if (this.venue.id === 'course') {
      this.props = this.course = await buildCourse(renderer, q, { sky, grass, noise }, this.time, progress);
      scene.add(this.course.group);
    } else {
      const shadow: TreeShadow = { texture: { value: null }, matrix: { value: new THREE.Matrix4() } };
      progress(0.4, 'Shaping the greens'); await pause();
      scene.add(buildTerrain(q, grass, noise, shadow));
      progress(0.6, 'Planting palms'); await pause();
      const veg = buildVegetation(q, this.time);
      scene.add(veg);
      bakeTreeShadow(renderer, veg, q.treeShadow, shadow);
      progress(0.8, 'Setting out the bays'); await pause();
      this.props = buildProps();
      scene.add(this.props.group);
      scene.add(buildWater(noise, sky.cube, this.time));
    }
    this.lie = buildLieGrass(q.grassBlades);
    this.grown = this.lie.instanceMatrix.array.slice() as Float32Array;
    scene.add(this.lie);
    progress(0.92, 'Almost there'); await pause();
  }

  /** Everything this view needs, before it is shown. */
  settle(cam: THREE.PerspectiveCamera): void { this.course?.settle(cam); }
  /** Give the graphics card back what only this venue used. */
  dispose(): void {
    const kept = new Set<unknown>([this.kit.grass?.map, this.kit.noise, this.kit.sky?.cube, this.kit.sky?.env]);
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh; if (!m.geometry) return; m.geometry.dispose(); if (m instanceof THREE.InstancedMesh) m.dispose();
      for (const t of [m.material].flat()) { const map = (t as THREE.MeshStandardMaterial).map; if (map && !kept.has(map)) map.dispose(); t.dispose(); }
    });
    this.sun.dispose();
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

  /** Grow the close-up grass around a ball, lying along the slope there. */
  focus(x: number, y: number, z: number): void {
    const p = this.lie.position, n = this.venue.normal(x, z), on = this.venue.surface(x, z);
    if (x !== p.x || z !== p.z) { this.lie.instanceMatrix.array.set(this.grown); this.lie.instanceMatrix.needsUpdate = true; }
    p.set(x, y, z); this.lie.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(n.x, n.y, n.z));
    this.lie.visible = on !== 'sand' && on !== 'beach' && on !== 'water' && on !== 'path';
    this.light(x, z);
  }
  /** Keep the crisp shadows around the player. Moves in steps so their edges do not crawl. */
  light(x: number, z: number): void {
    const t = this.sun.target.position, y = this.venue.height(x, z);
    if (Math.hypot(t.x - x, t.z + 1 - z) < 1.5 && Math.abs(t.y - y) < 1) return;
    t.set(x, y, z - 1);
    this.sun.position.copy(this.sun.target.position).addScaledVector(SUN, 32);
    this.sun.target.updateMatrixWorld();
  }

  /** Show what the ball cam can see instead of what the player can; null puts it back. */
  bush(x: number, z: number): boolean { return this.course?.bush(x, z) ?? false; }
  drone(cam: THREE.PerspectiveCamera | null, land = 2): void { this.course?.drone(cam, land); }
  /** Where the crisp shadows are; given back later to put them there again. */
  shine(to?: [THREE.Vector3, THREE.Vector3]): [THREE.Vector3, THREE.Vector3] {
    if (to) { this.sun.position.copy(to[0]); this.sun.target.position.copy(to[1]); this.sun.target.updateMatrixWorld(); } return [this.sun.position.clone(), this.sun.target.position.clone()];
  }
  update(t: number, cam: THREE.PerspectiveCamera): void {
    this.time.value = t; this.course?.update(cam);
    waveFlags(this.props.flags, t, this.wind.to * DEG, Math.min(1, 0.2 + this.wind.speed / 6));
  }
}
