import * as THREE from 'three';
import type { Quality } from '../quality';
import { buildLieGrass, buildTerrain, type TreeShadow } from './Terrain';
import { bakeSky, HAZE, SUN } from './Sky';
import { bakeTreeShadow, buildVegetation } from './Vegetation';
import { buildProps, waveFlags, type Props } from './Props';
import { buildWater } from './Water';
import { grassTexture, noiseTexture } from './textures';

/** Assembles the driving range scene. */
export class World {
  readonly scene = new THREE.Scene();
  readonly time = { value: 0 };
  readonly sun: THREE.DirectionalLight;
  private props!: Props;
  private lie!: THREE.InstancedMesh;

  constructor(private renderer: THREE.WebGLRenderer, private q: Quality) {
    this.scene.fog = new THREE.FogExp2(HAZE, 0.00034);
    this.sun = new THREE.DirectionalLight(new THREE.Color(1, 0.93, 0.8), 4.9);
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
    const sky = bakeSky(renderer, q.skySize);
    scene.background = sky.cube;
    scene.environment = sky.env;
    scene.environmentIntensity = 0.6;
    progress(0.2, 'Mowing the fairways'); await pause();
    const aniso = Math.min(q.level === 'low' ? 4 : 12, renderer.capabilities.getMaxAnisotropy());
    const grass = grassTexture(q.level === 'low' ? 512 : 1024, aniso);
    const noise = noiseTexture(256);
    const shadow: TreeShadow = { texture: { value: null }, matrix: { value: new THREE.Matrix4() } };
    await pause();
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
    this.lie = buildLieGrass(q.grassBlades);
    scene.add(this.lie);
    progress(0.92, 'Almost there'); await pause();
  }

  /** Centre the close-up grass and crisp shadows on the player's bay. */
  focus(x: number, y: number, z: number): void {
    this.lie.position.set(x, y, z);
    this.sun.target.position.set(x, 0, z - 1);
    this.sun.position.copy(this.sun.target.position).addScaledVector(SUN, 32);
    this.sun.target.updateMatrixWorld();
  }

  update(t: number): void {
    this.time.value = t;
    waveFlags(this.props.flags, t);
  }
}
