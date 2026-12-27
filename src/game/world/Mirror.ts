import * as THREE from 'three';

/** Still water worth mirroring: a point on it, how far it spreads, and its level. */
export interface Sheet { x: number; z: number; r: number; y: number }
/** What the water shaders read: the mirrored picture, how to find a place in it, and the level it is right for. */
export const MIRROR = { map: { value: null as THREE.Texture | null }, matrix: { value: new THREE.Matrix4() }, level: { value: -999 } };

/** The world seen upside down from under the nearest lake, for reflections of the real trees, flags and hills. */
export class Mirror {
  private rt: THREE.WebGLRenderTarget; private cam = new THREE.PerspectiveCamera(); private tick = 0;
  constructor(private r: THREE.WebGLRenderer, private sheets: Sheet[], private every: number, private scale: number) { this.rt = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType }); MIRROR.map.value = this.rt.texture; }
  private pick(cam: THREE.PerspectiveCamera): Sheet | null {
    F.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); let best: Sheet | null = null, score = 260;
    for (const s of this.sheets) { if (cam.position.y < s.y + 0.2) continue; S.center.set(s.x, s.y, s.z); S.radius = s.r; if (!F.intersectsSphere(S)) continue; const d = Math.hypot(s.x - cam.position.x, s.z - cam.position.z) - s.r - (Math.abs(s.y - MIRROR.level.value) < 0.01 ? 15 : 0); if (d < score) { score = d; best = s; } }
    return best;
  }
  /** `draw` shows the scene to the given camera with everything that should not be mirrored put away. */
  update(cam: THREE.PerspectiveCamera, w: number, h: number, draw: (cam: THREE.PerspectiveCamera) => void): void {
    const s = this.pick(cam); if (!s) { MIRROR.level.value = -999; return; }
    if (Math.abs(s.y - MIRROR.level.value) < 0.01 && this.tick++ % this.every) return;
    const W = Math.max(64, Math.round(w * this.scale)), H = Math.max(64, Math.round(h * this.scale)); if (this.rt.width !== W || this.rt.height !== H) this.rt.setSize(W, H);
    const c = this.cam, up = UP.set(0, 1, 0).applyQuaternion(cam.quaternion), to = cam.getWorldDirection(DIR);
    c.position.copy(cam.position); c.position.y = 2 * s.y - cam.position.y; c.up.set(up.x, -up.y, up.z); c.up.negate(); c.lookAt(T.set(c.position.x + to.x, c.position.y - to.y, c.position.z + to.z));
    c.near = cam.near; c.far = cam.far; c.projectionMatrix.copy(cam.projectionMatrix); c.projectionMatrixInverse.copy(cam.projectionMatrixInverse); c.updateMatrixWorld();
    MIRROR.matrix.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    // Lean the near plane onto the water, so nothing below the surface gets in (after Lengyel).
    P.setFromNormalAndCoplanarPoint(T.set(0, 1, 0), S.center.set(0, s.y - 0.05, 0)).applyMatrix4(c.matrixWorldInverse); const e = c.projectionMatrix.elements;
    V.set(P.normal.x, P.normal.y, P.normal.z, P.constant); Q.set((Math.sign(V.x) + e[8]) / e[0], (Math.sign(V.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); V.multiplyScalar(2 / V.dot(Q)); e[2] = V.x; e[6] = V.y; e[10] = V.z + 1; e[14] = V.w;
    const was = this.r.getRenderTarget(), auto = this.r.shadowMap.autoUpdate; this.r.shadowMap.autoUpdate = false; MIRROR.level.value = -999; this.r.setRenderTarget(this.rt); draw(c); this.r.setRenderTarget(was); this.r.shadowMap.autoUpdate = auto; MIRROR.level.value = s.y;
  }
  dispose(): void { this.rt.dispose(); MIRROR.level.value = -999; MIRROR.map.value = null; }
}
const F = new THREE.Frustum(), M = new THREE.Matrix4(), S = new THREE.Sphere(), UP = new THREE.Vector3(), DIR = new THREE.Vector3(), T = new THREE.Vector3(), P = new THREE.Plane(), V = new THREE.Vector4(), Q = new THREE.Vector4();
