import * as THREE from 'three';

type Drawn = THREE.Mesh | THREE.Sprite;
/** Makes a whole model see-through and brings it back. The shared materials are left alone: while it fades it wears copies. */
export class Fader {
  private worn = new Map<Drawn, { was: THREE.Material | THREE.Material[]; cast: boolean }>(); private copies = new Map<THREE.Material, { m: THREE.Material; full: number }>();
  /** 1 is solid, 0 is gone. */ value = 1;
  constructor(private root: THREE.Object3D) {}
  /** Moves toward `to`, a full fade taking `seconds`. */
  toward(to: number, dt: number, seconds = 0.35): void { if (this.value === to) return; const d = to - this.value; this.set(Math.abs(d) <= dt / seconds ? to : this.value + Math.sign(d) * (dt / seconds)); }
  dispose(): void { for (const c of this.copies.values()) c.m.dispose(); this.copies.clear(); }
  set(v: number): void {
    this.value = v; this.root.visible = v > 0.01;
    if (v >= 1) { for (const [o, k] of this.worn) { o.material = k.was; o.castShadow = k.cast; } this.worn.clear(); return; }
    if (!this.worn.size) this.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh || o instanceof THREE.Sprite)) return; const was = o.material as THREE.Material | THREE.Material[]; this.worn.set(o, { was, cast: o.castShadow });
      const copy = (m: THREE.Material) => { let c = this.copies.get(m); if (!c) { const k = m.clone(); k.transparent = true; k.onBeforeCompile = m.onBeforeCompile; k.customProgramCacheKey = m.customProgramCacheKey; this.copies.set(m, c = { m: k, full: m.opacity }); } return c.m; }; o.material = (Array.isArray(was) ? was.map(copy) : copy(was)) as never;
    });
    for (const c of this.copies.values()) c.m.opacity = c.full * v; for (const [o, k] of this.worn) o.castShadow = k.cast && v > 0.5;
  }
}
