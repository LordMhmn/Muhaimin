import * as THREE from 'three';
import { EASE, still } from './Steady';

export interface Plant { x: number; y: number; z: number; sx: number; sy: number; sz: number; turn: number; tint: [number, number, number]; /** Lean, metres at the top of a trunk one unit high; a crown leans on with its trunk. */ lean?: [number, number] }
export interface PlantKind { near: THREE.BufferGeometry; far: THREE.BufferGeometry; material: THREE.Material; plants: Plant[]; /** Metres within which the detailed shape is used, and beyond which none is drawn. */ detail: number; reach: number; shades?: boolean; /** Another shape to cast the shadow. */ shade?: THREE.BufferGeometry; /** The lightest shape of all, for beyond so many metres. */ last?: { shape: THREE.BufferGeometry; beyond: number } }
interface Patch { x: number; y: number; z: number; r: number; from: number; count: number }
interface Layer { kind: PlantKind; matrices: Float32Array; colors: Float32Array; patches: Patch[] }
/**
 * One shape of one layer. Two meshes take turns: a new set of plants goes into the one that is not on screen, so the graphics card
 * never has to wait for, or copy, something it is still drawing. Each is only as big as it has needed to be.
 */
interface Slot { pair: (THREE.InstancedMesh | null)[]; on: number; /** The patches in it now. */ holds: number[] }
/** One pair of eyes on the plants: its own copy of what is in sight. */
interface View { group: THREE.Group; slots: Slot[][]; /** What each layer should hold, for those not brought up to date yet. */ due: Map<number, number[][]>; at: THREE.Vector3; facing: THREE.Quaternion; fov: number; aspect: number; /** What the shapes go by. */ ease: THREE.Vector3 }

/**
 * Thousands of plants in a handful of draw calls. Plants are kept in patches; whenever the view has moved enough, only the
 * patches in sight are copied to the graphics card, detailed ones close by and light ones further off.
 */
export class Scatter {
  readonly group = new THREE.Group();
  private layers: Layer[]; /** Where every detailed shape has given way. */ private far: number;
  private main: View; private others = new Map<string, View>();

  constructor(kinds: PlantKind[], patch = 40) {
    this.far = Math.max(0, ...kinds.map((k) => k.detail)); for (const k of kinds) for (const g of [k.near, k.far, k.last?.shape]) if (g) still(g, k.reach < 600 ? k.reach : undefined);
    this.layers = kinds.filter((k) => k.plants.length).map((kind) => {
      const cells = new Map<string, Plant[]>();
      for (const p of kind.plants) { const k = `${Math.floor(p.x / patch)},${Math.floor(p.z / patch)}`, l = cells.get(k); if (l) l.push(p); else cells.set(k, [p]); }
      const n = kind.plants.length, matrices = new Float32Array(n * 16), colors = new Float32Array(n * 3), patches: Patch[] = [], o = new THREE.Object3D(), box = new THREE.Box3(), c = new THREE.Vector3();
      let i = 0;
      for (const list of cells.values()) {
        const from = i; box.makeEmpty(); let big = 0;
        for (const p of list) {
          o.position.set(p.x, p.y, p.z); o.rotation.y = p.turn; o.scale.set(p.sx, p.sy, p.sz); o.updateMatrix(); if (p.lean) { o.matrix.elements[4] += p.lean[0]; o.matrix.elements[6] += p.lean[1]; }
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
    const slots = this.layers.map(({ kind }) => [kind.near, kind.far, ...(kind.last ? [kind.last.shape] : [])].map((): Slot => ({ pair: [null, null], on: 0, holds: [] })));
    return { group, slots, due: new Map(), at: new THREE.Vector3(1e9, 0, 0), facing: new THREE.Quaternion(), fov: 0, aspect: 0, ease: new THREE.Vector3(1, 0, 1) };
  }
  /** Brings one layer of a view up to date. Returns how many bytes went to the graphics card. */
  private fill(e: View, i: number, want: number[][]): number {
    const l = this.layers[i], { kind } = l; let bytes = 0;
    e.slots[i].forEach((slot, k) => {
      const list = want[k]; if (list.length === slot.holds.length && list.every((p, j) => p === slot.holds[j])) return; slot.holds = list;
      const n = list.reduce((sum, p) => sum + l.patches[p].count, 0), was = slot.pair[slot.on]; if (was) was.visible = false; if (!n) return;
      slot.on = 1 - slot.on; let m = slot.pair[slot.on];
      if (!m || m.instanceMatrix.count < n) {
        if (m) { m.removeFromParent(); m.dispose(); }
        const room = Math.min(kind.plants.length, Math.ceil(n * 1.4) + 8); m = slot.pair[slot.on] = new THREE.InstancedMesh([kind.near, kind.far, kind.last?.shape][k]!, kind.material, room); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(room * 3), 3);
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.matrixAutoUpdate = false; e.group.add(m);
      }
      let at = 0; for (const p of list) { const { from, count } = l.patches[p]; m.instanceMatrix.array.set(l.matrices.subarray(from * 16, (from + count) * 16), at * 16); m.instanceColor!.array.set(l.colors.subarray(from * 3, (from + count) * 3), at * 3); at += count; }
      m.count = n; m.visible = true; bytes += n * 76;
      for (const [a, size] of [[m.instanceMatrix, 16], [m.instanceColor!, 3]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, n * size); a.needsUpdate = true; }
    });
    return bytes;
  }
  /** Look through a second camera, with lighter shapes, until called with null. */
  second(cam: THREE.PerspectiveCamera | null, name = 'drone', quality = 0.45): void {
    if (cam) { let e = this.others.get(name); if (!e) this.others.set(name, e = this.view()); this.look(e, cam, false, quality); }
    for (const [k, e] of this.others) e.group.visible = !!cam && k === name; this.main.group.visible = !cam; if (!cam) EASE.value.copy(this.main.ease);
  }

  /** Every plant at once in its light form, for the shadow photograph. */
  everything(): THREE.Group {
    const g = new THREE.Group();
    for (const l of this.layers) { if (l.kind.shades === false) continue; const m = new THREE.InstancedMesh(l.kind.shade ?? l.kind.far, l.kind.material, l.kind.plants.length); m.instanceMatrix.array.set(l.matrices); m.frustumCulled = false; g.add(m); }
    return g;
  }

  update(cam: THREE.PerspectiveCamera, force = false): void { this.look(this.main, cam, force, 1); }
  private look(e: View, cam: THREE.PerspectiveCamera, force: boolean, quality: number): void {
    // Every frame, so that leaves come and go smoothly while the view zooms. In a mirror only the light shapes are ever shown.
    const near0 = Math.min(Math.tan(0.558) / Math.tan((cam.fov * Math.PI) / 360), 4) * (quality || 0.25); EASE.value.copy(e.ease.set(1 / near0, quality ? 0 : this.far, quality ? 1 / Math.max(1, Math.tan(0.558) / Math.tan((cam.fov * Math.PI) / 360)) : 0));
    const turned = e.facing.angleTo(cam.quaternion), all = force || turned > 0.2 || e.at.distanceToSquared(cam.position) > 400 || Math.abs(cam.fov - e.fov) > e.fov * 0.2 || cam.aspect !== e.aspect || e !== this.main;
    if (!force && e.at.distanceToSquared(cam.position) < 16 && turned < 0.1 && Math.abs(cam.fov - e.fov) < e.fov * 0.08 && cam.aspect === e.aspect) { this.bring(e, false); return; }
    e.at.copy(cam.position); e.facing.copy(cam.quaternion); e.fov = cam.fov; e.aspect = cam.aspect;
    // Looks a little wider than the camera, so turning the head never outruns it.
    const wide = VIEW; wide.fov = Math.min(150, cam.fov * 1.12 + 14); wide.aspect = cam.aspect * 1.06; wide.near = 0.1; wide.far = 4000; wide.position.copy(cam.position); wide.quaternion.copy(cam.quaternion); wide.updateProjectionMatrix(); wide.updateMatrixWorld();
    FRUSTUM.setFromProjectionMatrix(M.multiplyMatrices(wide.projectionMatrix, wide.matrixWorldInverse));
    const zoom = Math.tan(0.558) / Math.tan((cam.fov * Math.PI) / 360);
    for (const [i, l] of this.layers.entries()) {
      const want: number[][] = e.slots[i].map(() => []), near = l.kind.detail * Math.min(zoom, 4) * quality, last = (l.kind.last?.beyond ?? Infinity) * Math.min(zoom, 4) * (quality || 0.25), reach = quality ? l.kind.reach * Math.max(1, zoom) : l.kind.reach < 300 ? 0 : Math.min(600, l.kind.reach);
      for (const [q, p] of l.patches.entries()) {
        SPHERE.center.set(p.x, p.y, p.z); SPHERE.radius = p.r + 5;
        const d = SPHERE.center.distanceTo(cam.position) - p.r; if (d > reach + STEP || !FRUSTUM.intersectsSphere(SPHERE)) continue;
        want[near && d < early(near) ? 0 : d < early(last) ? 1 : 2].push(q);
      }
      e.due.set(i, want);
    }
    this.bring(e, all);
  }
  /** Brings waiting layers up to date: all of them after a jump or a quick turn, a few each frame while simply moving along. */
  private bring(e: View, all: boolean): void { let sent = 0; for (const [i, want] of e.due) { if (!all && sent > 48e3) return; sent += this.fill(e, i, want); e.due.delete(i); } }
}
/** How far the eye may move on before the shapes are chosen again. Fuller ones are brought this much early, so that they are there in time. */
const STEP = 5, early = (d: number) => Math.max(d, d * 0.85 + STEP);
const VIEW = new THREE.PerspectiveCamera(), FRUSTUM = new THREE.Frustum(), M = new THREE.Matrix4(), SPHERE = new THREE.Sphere();
