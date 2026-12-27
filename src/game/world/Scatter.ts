import * as THREE from 'three';

export interface Plant { x: number; y: number; z: number; sx: number; sy: number; sz: number; turn: number; tint: [number, number, number]; /** Lean of a trunk, metres at its top. */ lean?: [number, number] }
export interface PlantKind { near: THREE.BufferGeometry; far: THREE.BufferGeometry; material: THREE.Material; plants: Plant[]; /** Metres within which the detailed shape is used, and beyond which none is drawn. */ detail: number; reach: number; shades?: boolean; /** The lightest shape of all, for beyond so many metres. */ last?: { shape: THREE.BufferGeometry; beyond: number } }
interface Patch { x: number; y: number; z: number; r: number; from: number; count: number }
interface Layer { kind: PlantKind; matrices: Float32Array; colors: Float32Array; patches: Patch[] }
/** One pair of eyes on the plants: its own copy of what is in sight. */
interface View { group: THREE.Group; meshes: THREE.InstancedMesh[][]; at: THREE.Vector3; facing: THREE.Quaternion; fov: number; aspect: number }

/**
 * Thousands of plants in a handful of draw calls. Plants are kept in patches; whenever the view has moved enough, only the
 * patches in sight are copied to the graphics card, detailed ones close by and light ones further off.
 */
export class Scatter {
  readonly group = new THREE.Group();
  private layers: Layer[];
  private main: View; private others = new Map<string, View>();

  constructor(kinds: PlantKind[], patch = 40) {
    this.layers = kinds.filter((k) => k.plants.length).map((kind) => {
      const cells = new Map<string, Plant[]>();
      for (const p of kind.plants) { const k = `${Math.floor(p.x / patch)},${Math.floor(p.z / patch)}`, l = cells.get(k); if (l) l.push(p); else cells.set(k, [p]); }
      const n = kind.plants.length, matrices = new Float32Array(n * 16), colors = new Float32Array(n * 3), patches: Patch[] = [], o = new THREE.Object3D(), box = new THREE.Box3(), c = new THREE.Vector3();
      let i = 0;
      for (const list of cells.values()) {
        const from = i; box.makeEmpty(); let big = 0;
        for (const p of list) {
          if (p.lean) o.matrix.set(p.sx, p.lean[0], 0, p.x, 0, p.sy, 0, p.y, 0, p.lean[1], p.sz, p.z, 0, 0, 0, 1);
          else { o.position.set(p.x, p.y, p.z); o.rotation.y = p.turn; o.scale.set(p.sx, p.sy, p.sz); o.updateMatrix(); }
          matrices.set(o.matrix.elements, i * 16); colors.set(p.tint, i * 3); i++;
          box.expandByPoint(c.set(p.x, p.y, p.z)); big = Math.max(big, p.sx * 4, p.sy);
        }
        box.getCenter(c); patches.push({ x: c.x, y: c.y, z: c.z, r: box.min.distanceTo(box.max) / 2 + big, from, count: list.length });
      }
      return { kind, matrices, colors, patches };
    });
    this.main = this.view();
  }
  private view(): View {
    const group = new THREE.Group(); this.group.add(group);
    const meshes = this.layers.map(({ kind }) => [kind.near, kind.far, ...(kind.last ? [kind.last.shape] : [])].map((g) => {
      const n = kind.plants.length, m = new THREE.InstancedMesh(g, kind.material, n); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.matrixAutoUpdate = false; m.count = 0; group.add(m); return m;
    }));
    return { group, meshes, at: new THREE.Vector3(1e9, 0, 0), facing: new THREE.Quaternion(), fov: 0, aspect: 0 };
  }
  /** Look through a second camera, with lighter shapes, until called with null. */
  second(cam: THREE.PerspectiveCamera | null, name = 'drone', quality = 0.45): void {
    if (cam) { let e = this.others.get(name); if (!e) this.others.set(name, e = this.view()); this.look(e, cam, false, quality); }
    for (const [k, e] of this.others) e.group.visible = !!cam && k === name; this.main.group.visible = !cam;
  }

  /** Every plant at once in its light form, for the shadow photograph. */
  everything(): THREE.Group {
    const g = new THREE.Group();
    for (const l of this.layers) { if (l.kind.shades === false) continue; const m = new THREE.InstancedMesh(l.kind.far, l.kind.material, l.kind.plants.length); m.instanceMatrix.array.set(l.matrices); m.frustumCulled = false; g.add(m); }
    return g;
  }

  update(cam: THREE.PerspectiveCamera, force = false): void { this.look(this.main, cam, force, 1); }
  private look(e: View, cam: THREE.PerspectiveCamera, force: boolean, quality: number): void {
    if (!force && e.at.distanceToSquared(cam.position) < 16 && e.facing.angleTo(cam.quaternion) < 0.1 && Math.abs(cam.fov - e.fov) < e.fov * 0.08 && cam.aspect === e.aspect) return;
    e.at.copy(cam.position); e.facing.copy(cam.quaternion); e.fov = cam.fov; e.aspect = cam.aspect;
    // Looks a little wider than the camera, so turning the head never outruns it.
    const wide = VIEW; wide.fov = Math.min(150, cam.fov * 1.12 + 14); wide.aspect = cam.aspect * 1.06; wide.near = 0.1; wide.far = 4000; wide.position.copy(cam.position); wide.quaternion.copy(cam.quaternion); wide.updateProjectionMatrix(); wide.updateMatrixWorld();
    FRUSTUM.setFromProjectionMatrix(M.multiplyMatrices(wide.projectionMatrix, wide.matrixWorldInverse));
    const zoom = Math.tan(0.558) / Math.tan((cam.fov * Math.PI) / 360);
    for (const [i, l] of this.layers.entries()) {
      const n = [0, 0, 0], meshes = e.meshes[i], near = l.kind.detail * Math.min(zoom, 4) * quality, last = (l.kind.last?.beyond ?? Infinity) * Math.min(zoom, 5) * (quality || 0.25), reach = quality ? l.kind.reach * Math.max(1, zoom) : l.kind.reach < 300 ? 0 : Math.min(600, l.kind.reach);
      for (const p of l.patches) {
        SPHERE.center.set(p.x, p.y, p.z); SPHERE.radius = p.r + 5;
        const d = SPHERE.center.distanceTo(cam.position) - p.r; if (d > reach || !FRUSTUM.intersectsSphere(SPHERE)) continue;
        const k = d < near ? 0 : d < last ? 1 : 2, m = meshes[k];
        m.instanceMatrix.array.set(l.matrices.subarray(p.from * 16, (p.from + p.count) * 16), n[k] * 16); m.instanceColor!.array.set(l.colors.subarray(p.from * 3, (p.from + p.count) * 3), n[k] * 3); n[k] += p.count;
      }
      meshes.forEach((m, k) => {
        m.count = n[k]; m.visible = n[k] > 0;
        for (const [a, size] of [[m.instanceMatrix, 16], [m.instanceColor!, 3]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, n[k] * size); a.needsUpdate = true; }
      });
    }
  }
}
const VIEW = new THREE.PerspectiveCamera(), FRUSTUM = new THREE.Frustum(), M = new THREE.Matrix4(), SPHERE = new THREE.Sphere();
