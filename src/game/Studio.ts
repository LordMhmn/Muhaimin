/** Small pictures of everything the shop sells, taken of the very models used in the game, a couple between frames. */
import { CART_PARTS } from '../../shared/stuff';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { modelOf } from '../../shared/gear';
import { putOn } from '../../shared/shop';
import type { ClubId } from '../../shared/clubs';
import type { Outfit } from '../../shared/protocol';
import { BUILDS } from './Avatar';
import { handOf } from './hands';
import { BagModel } from './BagModel';
import { makeBall, teePeg } from './BallView';
import { headcover, ironTrio, putterSleeve } from './covers';
import { CartModel } from './CartModel';
import { ClubModel } from './ClubModel';
import { clothMaterial, rgb } from './body';
import { glovesOn } from './gloves';
import { buildHead } from './head';
import { buildShoe } from './shoes';
import { printed } from './print';
import { gradeFor } from './world/Light';
import { restBones, tailor } from './tailor';

const W = 300, H = 220, BACK = '#c3d0ba';
type View = { at: [number, number, number]; from: [number, number, number]; up?: [number, number, number]; fov?: number };
const SAMPLE: Record<string, ClubId> = { driver: 'DR', wood: '3W', hybrid: '4H', iron: '7I', wedge: 'SW', putter: 'PT' };

export class Studio {
  private done = new Map<string, HTMLCanvasElement>(); private waiting = new Map<string, { take: () => [THREE.Object3D, View]; show: Set<HTMLCanvasElement> }>(); private scene: THREE.Scene | null = null; private cam = new THREE.PerspectiveCamera(24, W / H, 0.02, 30); private cloth = clothMaterial();
  constructor(private r: THREE.WebGLRenderer) {}
  /** Draws the item on `canvas`, now if there is a picture of it already. `o` is who would wear it. */
  picture(id: string, o: Outfit, canvas: HTMLCanvasElement): () => void {
    canvas.width = W; canvas.height = H; delete canvas.dataset.ready; const wear = /^(hat|glasses|top|bottom)/.test(id), key = id + (id === 'portrait' ? JSON.stringify(o) : wear ? `${o.figure}${o.skin}${/^(hat|glasses)/.test(id) ? o.hair + o.hairstyle : ''}${id.startsWith('top') ? '' : ''}` : id.startsWith('glove') ? o.skin : ''), had = this.done.get(key);
    if (had) { canvas.getContext('2d')!.drawImage(had, 0, 0); canvas.dataset.ready = '1'; return () => undefined; }
    let w = this.waiting.get(key); if (!w) this.waiting.set(key, (w = { take: () => this.pose(id, o), show: new Set() })); w.show.add(canvas); return () => { w.show.delete(canvas); if (!w.show.size) this.waiting.delete(key); };
  }
  /** Takes what has been asked for, for a few milliseconds. The canvas is painted over by the frame that follows. */
  work(): void {
    if (!this.waiting.size) return; const until = performance.now() + 9, r = this.r, was = gradeFor(null); // the same picture on every course
    if (!this.scene) { this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(BACK); const p = new THREE.PMREMGenerator(r), room = new RoomEnvironment(); this.scene.environment = p.fromScene(room, 0.04).texture; this.scene.environmentIntensity = 0.62; p.dispose(); const key = new THREE.DirectionalLight(0xfff1dc, 2.1), fill = new THREE.DirectionalLight(0xbfdcff, 0.7); key.position.set(-1.2, 2, 2); fill.position.set(2, 0.5, 1); this.scene.add(key, fill); }
    const size = r.getDrawingBufferSize(new THREE.Vector2()), ratio = r.getPixelRatio(), k = Math.min(2, size.x / W, size.y / H), w = Math.floor(W * k), h = Math.floor(H * k), light = r.toneMappingExposure, auto = r.shadowMap.autoUpdate; r.toneMappingExposure = 0.95; r.shadowMap.autoUpdate = false; r.setRenderTarget(null); r.setViewport(0, 0, w / ratio, h / ratio); r.setScissor(0, 0, w / ratio, h / ratio); r.setScissorTest(true);
    for (const [key, job] of this.waiting) {
      this.waiting.delete(key); const [o, v] = job.take(); this.scene.add(o); this.cam.fov = v.fov ?? 24; this.cam.up.set(...(v.up ?? [0, 1, 0])); this.cam.position.set(...v.from); this.cam.lookAt(...v.at); this.cam.updateProjectionMatrix(); r.render(this.scene, this.cam); this.scene.remove(o);
      const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(r.domElement, 0, size.y - h, w, h, 0, 0, W, H); if (this.done.size > 400) this.done.delete(this.done.keys().next().value!); this.done.set(key, c); for (const s of job.show) { s.getContext('2d')!.drawImage(c, 0, 0); s.dataset.ready = '1'; }
      if (o.userData.own) o.traverse((m) => { if (m instanceof THREE.Mesh) m.geometry.dispose(); }); if (performance.now() > until) break;
    }
    r.setScissorTest(false); r.setViewport(0, 0, size.x / ratio, size.y / ratio); r.toneMappingExposure = light; r.shadowMap.autoUpdate = auto; gradeFor(was);
  }
  private mesh(...gs: THREE.BufferGeometry[]): THREE.Group { const o = new THREE.Group(); for (const g of gs) o.add(new THREE.Mesh(g, g.groups.length ? [this.cloth, this.cloth] : this.cloth)); o.userData.own = true; return o; }
  private pose(id: string, who: Outfit): [THREE.Object3D, View] {
    const [slot, style, colour, putter] = id.split(':');
    if (slot === 'portrait') {
      const g = tailor(who, BUILDS[who.figure]), m = this.mesh(g.upper), dyed = printed(who, false), at = restBones(BUILDS[who.figure])[2], head = new THREE.Mesh(buildHead(who).geometry(), this.cloth), p = new THREE.Vector3().setFromMatrixPosition(at); g.lower.dispose(); if (dyed) (m.children[0] as THREE.Mesh).material = dyed; head.position.copy(p); head.scale.set(1.08, 1.05, 1.22); m.add(head);
      return [m, { at: [p.x, p.y - 0.045, 0], from: [p.x + 1.3, p.y + 0.02, 0.62], fov: 21 }];
    }
    if (slot === 'own') { // what stands there before anything has been bought
      if (SAMPLE[style]) { const c = new ClubModel(false, {}), k = style === 'driver' ? 1 : style === 'wood' ? 0.86 : 0.74; c.set(SAMPLE[style]); c.position.y = c.length; if (k !== 0.74 || style === 'hybrid') return [c, { at: [0.012, 0.02, 0.028], from: [0.012 + 0.128 * k, 0.02 - 0.32 * k, 0.028 + 0.16 * k], up: [0, 0, 1] }]; return [c, style === 'putter' ? { at: [0.026, 0.028, 0.02], from: [0.11, 0.25, 0.31] } : { at: [0.03, 0.034, 0.01], from: [0.07, 0.066, 0.31] }]; }
      if (style === 'bag') { const b = new BagModel(false); b.pack(undefined, {}, false); b.userData.own = true; b.rotation.y = -0.42; return [b, { at: [0, 0.37, 0], from: [0, 0.75, 2.15], fov: 22 }]; }
      return this.pose(style === 'ball' ? 'ball:ball:#ffffff' : style === 'tee' ? 'tee:tee:#d8b98a' : `${style}:none:#ffffff`, who);
    }
    if (slot === 'club') {
      const m = modelOf(style)!, c = new ClubModel(false, { [m.kind]: m.id }); c.set(SAMPLE[m.kind]); c.position.y = c.length; const wood = ['driver', 'wood', 'hybrid'].includes(m.kind), k = m.kind === 'driver' ? 1 : m.kind === 'wood' ? 0.86 : 0.74;
      // Woods show the sole, irons the back, putters are seen over the golfer's shoulder.
      if (wood) return [c, { at: [0.012, 0.02, 0.028], from: [0.012 + 0.128 * k, 0.02 - 0.32 * k, 0.028 + 0.16 * k], up: [0, 0, 1] }]; return [c, m.kind === 'putter' ? { at: [0.026, 0.028, 0.02], from: [0.11, 0.25, 0.31] } : { at: [0.03, 0.034, 0.01], from: [0.07, 0.066, 0.31] }];
    }
    if (slot === 'bag') { const b = new BagModel(false); b.pack({ bag: id }, {}, false); b.userData.own = true; b.rotation.y = -0.42; return [b, { at: [0, 0.37, 0], from: [0, 0.75, 2.15], fov: 22 }]; }
    if (slot === 'ball') { const b = makeBall(id); return [b, { at: [0, 0, 0], from: [0.03, 0.05, 0.16], fov: 28 }]; }
    if (slot === 'headputter') { const model = modelOf(putter), v = putterSleeve(style, colour, model), m = new THREE.Mesh(v.geo, v.mat), flat = model?.cut === 'max', g = new THREE.Group(); m.position.set(-0.03, -0.0135, flat ? -0.022 : -0.0085); g.add(m); g.rotation.set(flat ? 1.0 : 0.16, flat ? 0 : Math.PI + 0.3, 0, 'XYZ'); return [g, { at: [0, flat ? 0.004 : 0.018, 0], from: [0, flat ? 0.034 : 0.05, 0.47], fov: 20 }]; }
    if (slot === 'grip' || slot === 'shaft') { const c = new ClubModel(false, {}, style === 'none' ? undefined : { [slot]: colour }), g = new THREE.Group(); c.set(slot === 'grip' ? '7I' : 'DR'); g.add(c); if (slot === 'grip') { c.position.y = 0.135; g.rotation.set(0.5, 0, 0.72); return [g, { at: [0, 0, 0], from: [0, 0, 0.56], fov: 30 }]; } c.position.y = c.length - 0.1; g.rotation.set(0.9, 0.5, 0.66); return [g, { at: [-0.05, 0.05, 0], from: [-0.05, 0.05, 0.62], fov: 30 }]; }
    if (slot === 'headiron') return [ironTrio(style, colour), { at: [0.004, -0.004, 0], from: [0, 0.07, 0.55], fov: 24 }];
    if (slot.startsWith('head')) { const kind = slot.slice(4) as 'driver', v = headcover(kind, style, colour, 0.15), m = new THREE.Mesh(v.geo, v.mat); m.rotation.y = 0.42; if (style === 'knit') return [m, { at: [0, 0.008, 0], from: [0, 0.08, kind === 'driver' ? 0.62 : kind === 'wood' ? 0.54 : 0.46], fov: 24 }]; return [m, { at: [0, -0.012, 0], from: [0, 0.07, kind === 'driver' ? 0.52 : kind === 'wood' ? 0.45 : 0.39], fov: 24 }]; }
    if (slot === 'tee') { const g = new THREE.Group(); for (const [x, z, a] of [[-0.016, 0, 0.25], [0, 0.006, 0], [0.017, -0.002, -0.3]]) { const t = teePeg(colour); t.position.set(x, -0.008, z); t.rotation.z = a; g.add(t); } return [g, { at: [0, 0.004, 0], from: [0.02, 0.07, 0.2], fov: 24 }]; }
    if ((CART_PARTS as readonly string[]).includes(slot)) {
      const c = new CartModel('white', { x: 0, z: 0, yaw: 0, v: 0, steer: 0 }, false, {}, style === 'none' ? {} : { [slot]: id });
      c.userData.own = true; return [c, slot === 'seat' ? { at: [0, 0.9, 0.4], from: [-1.5, 1.72, -1.9], fov: 24 } : slot === 'rim' || slot === 'tyre' ? { at: [-0.62, 0.235, -0.83], from: [-1.75, 0.42, -1.25], fov: 24 } : slot === 'helm' ? { at: [-0.28, 1.03, -0.27], from: [0.02, 1.42, 0.55], fov: 26 } : slot === 'roof' ? { at: [0, 1.7, 0.05], from: [-2.6, 3.5, -2.9], fov: 24 } : slot === 'glow' ? { at: [0, 0.5, 0], from: [-3.6, 1.5, -3.6], fov: 26 } : slot === 'radio' ? (style === 'roof' ? { at: [0.04, 1.36, -0.45], from: [0.3, 1.42, 0.72], fov: 56 } : { at: [0.165, 0.915, -0.5], from: [0.3, 1.2, 0.35], fov: 32 }) : slot === 'tv' ? { at: [0, 1.7, -0.27], from: [0.2, 1.66, 0.42], fov: 40 } : slot === 'camera' ? { at: [style === 'dash' ? 0.03 : 0, style === 'dash' ? 1.14 : 1.11, -0.59], from: [-0.16, 1.28, 0.12], fov: style === 'dash' ? 24 : 18 } : { at: [0, 0.96, 0], from: [-3.9, 2.0, -3.9], fov: 25 }];
    }
    const o = { ...who, shirtTrim: undefined, trouserTrim: undefined, capTrim: undefined, gloveTrim: undefined, ...putOn(slot as 'hat', style, colour) } as Outfit, her = o.figure === 'female';
    if (slot === 'hat' || slot === 'glasses') { if (slot === 'glasses') o.hat = 'none'; const g = this.mesh(buildHead(o).geometry()); g.scale.set(1.08, 1.05, 1.22); return [g, slot === 'hat' ? { at: [0, 0.03, 0], from: [0.72, 0.16, 0.42], fov: 26 } : { at: [0.02, 0, 0], from: [0.62, 0.05, 0.3], fov: 21 }]; }
    if (slot === 'shoes') { const l = { shoes: o.shoes, colour: rgb(colour), trim: rgb(colour === '#17181b' ? '#17181b' : who.shoeTrim), her }, a = buildShoe(l).geometry(), b = buildShoe(l).geometry(); a.translate(0, 0, -0.07); b.translate(0.03, 0, 0.07); return [this.mesh(a, b), { at: [0.05, -0.02, 0], from: [0.5, 0.42, 0.62], fov: 28 }]; }
    if (slot === 'glove') { const [on] = style.split('.'), hands = glovesOn({ ...o }, 'right'), g = new THREE.Group(); (on === 'both' ? [0, 1] : [on === 'left' ? 0 : 1]).forEach((i, n, all) => { const m = new THREE.Mesh(handOf(rgb(o.skin), hands[i], false, 1, true), this.cloth); m.position.set(all.length > 1 ? (n ? 0.055 : -0.055) : 0, 0.062, 0); m.rotation.set(Math.PI, 0, 0); m.position.y = -0.062; m.scale.x = i ? 1 : -1; g.add(m); }); g.userData.own = true; return [g, { at: [0, 0, 0], from: [0.04, 0.05, 0.62], fov: 24 }]; }
    const g = tailor(o, BUILDS[o.figure]), m = this.mesh(slot === 'top' ? g.upper : g.lower), dyed = printed(o, slot === 'bottom'); if (dyed) (m.children[0] as THREE.Mesh).material = slot === 'bottom' ? [dyed, dyed] : dyed; (slot === 'top' ? g.lower : g.upper).dispose(); const box = new THREE.Box3().setFromObject(m), c = box.getCenter(new THREE.Vector3()), tall = box.max.y - box.min.y;
    return [m, { at: [c.x, c.y + (slot === 'top' ? tall * 0.06 : 0), 0], from: [c.x + tall * 2.35, c.y + tall * 0.25, tall * 0.9], fov: slot === 'top' ? 21 : 25 }];
  }
}
