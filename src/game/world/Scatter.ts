import * as THREE from 'three';

export interface Plant { x: number; y: number; z: number; sx: number; sy: number; sz: number; turn: number; tint: [number, number, number]; /** Lean of a trunk, metres at its top. */ lean?: [number, number] }
export interface PlantKind { near: THREE.BufferGeometry; far: THREE.BufferGeometry; material: THREE.Material; plants: Plant[]; /** Metres within which the detailed shape is used, and beyond which none is drawn. */ detail: number; reach: number; shades?: boolean }
interface Patch { x: number; y: number; z: number; r: number; from: number; count: number }
interface Layer { kind: PlantKind; matrices: Float32Array; colors: Float32Array; patches: Patch[]; meshes: [THREE.InstancedMesh, THREE.InstancedMesh] }

/**
 * Thousands of plants in a handful of draw calls. Plants are kept in patches; whenever the view has moved enough, only the
 * patches in sight are copied to the graphics card, detailed ones close by and light ones further off.
 */
export class Scatter {
  readonly group = new THREE.Group();
  private layers: Layer[];
  private at = new THREE.Vector3(1e9, 0, 0); private facing = new THREE.Quaternion(); private fov = 0; private aspect = 0;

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
      const make = (g: THREE.BufferGeometry) => {
        const m = new THREE.InstancedMesh(g, kind.material, n); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.matrixAutoUpdate = false; m.count = 0; this.group.add(m); return m;
      };
      return { kind, matrices, colors, patches, meshes: [make(kind.near), make(kind.far)] };
    });
  }

  /** Every plant at once in its light form, for the shadow photograph. */
  everything(): THREE.Group {
    const g = new THREE.Group();
    for (const l of this.layers) { if (l.kind.shades === false) continue; const m = new THREE.InstancedMesh(l.kind.far, l.kind.material, l.kind.plants.length); m.instanceMatrix.array.set(l.matrices); m.frustumCulled = false; g.add(m); }
    return g;
  }

  update(cam: THREE.PerspectiveCamera, force = false): void {
    if (!force && this.at.distanceToSquared(cam.position) < 16 && this.facing.angleTo(cam.quaternion) < 0.1 && Math.abs(cam.fov - this.fov) < this.fov * 0.08 && cam.aspect === this.aspect) return;
    this.at.copy(cam.position); this.facing.copy(cam.quaternion); this.fov = cam.fov; this.aspect = cam.aspect;
    // Looks a little wider than the camera, so turning the head never outruns it.
    const wide = VIEW; wide.fov = Math.min(150, cam.fov * 1.12 + 14); wide.aspect = cam.aspect * 1.06; wide.near = 0.1; wide.far = 4000; wide.position.copy(cam.position); wide.quaternion.copy(cam.quaternion); wide.updateProjectionMatrix(); wide.updateMatrixWorld();
    FRUSTUM.setFromProjectionMatrix(M.multiplyMatrices(wide.projectionMatrix, wide.matrixWorldInverse));
    const zoom = Math.tan(0.558) / Math.tan((cam.fov * Math.PI) / 360);
    for (const l of this.layers) {
      const n = [0, 0], near = l.kind.detail * Math.min(zoom, 4), reach = l.kind.reach * Math.max(1, zoom);
      for (const p of l.patches) {
        SPHERE.center.set(p.x, p.y, p.z); SPHERE.radius = p.r + 5;
        const d = SPHERE.center.distanceTo(cam.position) - p.r; if (d > reach || !FRUSTUM.intersectsSphere(SPHERE)) continue;
        const k = d < near ? 0 : 1, m = l.meshes[k];
        m.instanceMatrix.array.set(l.matrices.subarray(p.from * 16, (p.from + p.count) * 16), n[k] * 16); m.instanceColor!.array.set(l.colors.subarray(p.from * 3, (p.from + p.count) * 3), n[k] * 3); n[k] += p.count;
      }
      l.meshes.forEach((m, k) => {
        m.count = n[k]; m.visible = n[k] > 0;
        for (const [a, size] of [[m.instanceMatrix, 16], [m.instanceColor!, 3]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, n[k] * size); a.needsUpdate = true; }
      });
    }
  }
}
const VIEW = new THREE.PerspectiveCamera(), FRUSTUM = new THREE.Frustum(), M = new THREE.Matrix4(), SPHERE = new THREE.Sphere();
