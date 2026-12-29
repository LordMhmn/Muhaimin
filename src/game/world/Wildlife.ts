import * as THREE from 'three';
import { dozing } from '../still';
import { PALMERA } from '../../../shared/palmera';
import type { Venue } from '../../../shared/venue';
import { Sculpt, eased, loft, smooth, type RGB, type Ring } from '../body';
import type { GameAudio } from '../sound/Audio';

const INK: RGB = [0.014, 0.014, 0.017], CREAM: RGB = [0.86, 0.83, 0.74], GOLD: RGB = [0.95, 0.5, 0.04], RED: RGB = [0.75, 0.12, 0.02], WHITE: RGB = [0.88, 0.89, 0.88], GREY: RGB = [0.08, 0.08, 0.085];
/** One half of a wing, flat, reaching out along +Z from a hinge at the origin; `finger` splits the tip into feathers. */
export function wing(len: number, root: number, tip: number, c: RGB, edge: RGB | null, finger: number): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], n = finger ? 6 : 5, put = (x: number, z: number, y: number, k: RGB) => { pos.push(x, y, z); col.push(...k); };
  for (let i = 0; i < n; i++) {
    const u0 = i / n, u1 = (i + 1) / n, w0 = root + (tip - root) * u0, w1 = root + (tip - root) * u1, z0 = u0 * len, z1 = u1 * len, back0 = finger && u0 > 0.3 ? w0 * (0.72 + (i % 2) * finger) : w0 * 0.74, back1 = finger && u0 > 0.3 ? back0 * 0.92 : w1 * 0.74, a = [w0 * 0.26, z0], b = [w1 * 0.26, z1], c1 = [-back1, z1 - (finger ? 0.012 : 0)], d = [-back0, z0];
    for (const [p, k] of [[a, c], [b, c], [c1, edge ?? c], [a, c], [c1, edge ?? c], [d, edge ?? c]] as [number[], RGB][]) put(p[0], p[1], 0, k);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
/** A limb or a body: eased between its rings like cloth, and closed at both ends by a dome, so that nothing living ends in a flat cut. */
export function flesh(rings: Ring[], sides = 14, steps = 3): THREE.BufferGeometry {
  const cap = (i: number): Ring[] => { const e = rings[i], n = rings[i ? i - 1 : 1], up = Math.sign(e[0] - n[0]), r = Math.min(e[1], e[2]); return r < 0.004 ? [] : ([[0.4, 0.92], [0.72, 0.7], [0.93, 0.36], [1, 0.04]] as const).map(([y, k]): Ring => [e[0] + up * r * y * 0.85, e[1] * k, e[2] * k, e[3], e[4]]); };
  return loft([...cap(0).reverse(), ...eased(rings, steps), ...cap(rings.length - 1)], sides);
}
/** Lathed along Y, then laid down so the beak points to +X. */
export const along = (s: Sculpt, rings: Ring[], c: RGB, sides = 14) => s.add(flesh(rings, sides, 3), c, [0, 0, 0], [0, 0, -Math.PI / 2]);

/** Rhinoceros hornbill, Sarawak's own bird: black, white belly and tail with one black band, and a great upturned casque. */
function hornbill(): THREE.BufferGeometry {
  const s = new Sculpt(); along(s, [[-0.3, 0.03, 0.05], [-0.18, 0.09, 0.1], [0.02, 0.115, 0.12], [0.2, 0.075, 0.08], [0.34, 0.04, 0.045], [0.45, 0.05, 0.05], [0.53, 0.045, 0.045], [0.58, 0.02, 0.02]], INK);
  s.add(new THREE.SphereGeometry(0.1, 12, 8), WHITE, [-0.18, -0.045, 0], [0, 0, 0], [1.4, 0.75, 0.9]);
  for (const [x, c, l] of [[-0.42, WHITE, 0.26], [-0.605, INK, 0.11], [-0.7, WHITE, 0.08]] as [number, RGB, number][]) s.add(new THREE.BoxGeometry(l, 0.012, 0.17 - x * 0.05), c, [x, 0.01, 0]);
  s.add(new THREE.ConeGeometry(0.034, 0.3, 10), CREAM, [0.7, -0.03, 0], [0, 0, -Math.PI / 2 - 0.2], [1.25, 1, 0.8]).add(smooth([[0, 0.034, 0.028], [0.08, 0.036, 0.028, 0.012], [0.15, 0.026, 0.02, 0.04], [0.21, 0.008, 0.008, 0.085]], 10), GOLD, [0.55, 0.035, 0], [0, 0, -0.95]).add(loft([[0, 0.035, 0.029], [0.03, 0.036, 0.03]], 10), RED, [0.549, 0.03, 0], [0, 0, -0.95]).add(new THREE.SphereGeometry(0.009, 6, 5), RED, [0.52, 0.022, 0.04]).add(new THREE.SphereGeometry(0.009, 6, 5), RED, [0.52, 0.022, -0.04]);
  return s.geometry();
}
/** A bird in the air: a body and two hinged wings on each side. */
export class Flyer extends THREE.Group {
  private arms: THREE.Mesh[] = []; private hands: THREE.Mesh[] = [];
  constructor(body: THREE.BufferGeometry, inner: THREE.BufferGeometry, outer: THREE.BufferGeometry, joint: number, m: THREE.Material, at: [number, number, number]) {
    super(); const b = new THREE.Mesh(body, m); b.castShadow = true; this.add(b);
    for (const k of [1, -1]) { const a = new THREE.Mesh(inner, m), h = new THREE.Mesh(outer, m); a.scale.z = k; a.position.set(at[0], at[1], at[2] * k); h.position.z = joint; a.add(h); this.add(a); this.arms.push(a); this.hands.push(h); }
  }
  /** `beat` in radians; `fold` 1 tucks the wings away. */
  flap(beat: number, depth: number, fold = 0): void { this.arms.forEach((a, i) => { const k = i ? -1 : 1, up = Math.sin(beat) * depth + 0.06; a.rotation.set(-k * up * (1 - fold), k * -1.35 * fold, 0); this.hands[i].rotation.set(-(Math.sin(beat - 0.9) * depth * 0.85 - 0.04) * (1 - fold), -2.6 * fold * 0.9, 0); }); }
}
/** What the game asks of the animals of a place. */
export interface Animals { readonly group: THREE.Group; startle(x: number, z: number, r?: number): void; flyBy(cam: THREE.PerspectiveCamera): void; sleep(on: boolean): void; update(dt: number, cam: THREE.PerspectiveCamera, me: { x: number; z: number }): void; readonly seen: object }
interface Egret { bird: Flyer; neck: THREE.Mesh; legs: THREE.Mesh; home: THREE.Vector3; yaw: number; state: 'stand' | 'away'; t: number; from: THREE.Vector3; turn: number; peck: number }

/** Animals of Santubong, kept few: hornbills crossing overhead, egrets at the lakes, swiftlets high up, butterflies at the flowers. */
export class Wildlife implements Animals {
  readonly group = new THREE.Group(); private mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide, envMapIntensity: 0.7 });
  private horn: Flyer[]; private pass: { a: THREE.Vector3; dir: THREE.Vector3; side: THREE.Vector3; t: number; long: number; called: number } | null = null; private wait = 9; private beat = 0;
  private egrets: Egret[] = []; private swift: THREE.InstancedMesh; private moth: THREE.InstancedMesh; private flowers: { x: number; y: number; z: number }[] = []; private t = 0; private look = 0; private o = new THREE.Object3D();
  constructor(private v: Venue, private audio: GameAudio, private light = false) {
    const { BUSHES, POOLS, groundHeight, poolAt } = PALMERA;
    const body = hornbill(), inner = wing(0.42, 0.36, 0.36, INK, INK, 0), outer = wing(0.48, 0.36, 0.2, INK, WHITE, 0.3);
    this.horn = Array.from({ length: 3 }, () => { const f = new Flyer(body, inner, outer, 0.42, this.mat, [0.08, 0.06, 0.07]); f.visible = false; f.scale.setScalar(1.35); this.group.add(dozing(f)); return f; });
    if (v.id === 'course') {
      const s = new Sculpt(); along(s, [[-0.26, 0.012, 0.02], [-0.14, 0.05, 0.05], [0.02, 0.075, 0.07], [0.13, 0.045, 0.04], [0.17, 0.02, 0.02]], WHITE); const eb = s.geometry(), ei = wing(0.26, 0.2, 0.2, WHITE, null, 0), eo = wing(0.3, 0.2, 0.08, WHITE, null, 0);
      const neck = new Sculpt().add(smooth([[0, 0.028, 0.026], [0.09, 0.02, 0.019, 0.05], [0.19, 0.016, 0.016, 0.01], [0.3, 0.015, 0.015, 0.045], [0.35, 0.022, 0.02, 0.07], [0.375, 0.008, 0.008, 0.085]], 9), WHITE).add(new THREE.ConeGeometry(0.009, 0.13, 6), GOLD, [0.155, 0.345, 0], [0, 0, -Math.PI / 2 - 0.08]).geometry(), legs = new Sculpt(); for (const k of [-1, 1]) legs.add(new THREE.CylinderGeometry(0.006, 0.006, 0.4, 5), INK, [k * 0.02, -0.2, k * 0.028]); const lg = legs.geometry();
      for (const p of POOLS.filter((o) => o.kind === 'lake')) for (const [n, i] of [1, Math.floor(p.pts.length * 0.6)].entries()) {
        const q = p.pts[Math.min(i, p.pts.length - 1)]; let best: THREE.Vector3 | null = null; for (let k = 0; k < 24 && !best; k++) { const a = k * 1.7 + n; for (let r = q.r * 0.5; r < q.r + 6; r += 0.4) { const x = q.x + Math.cos(a) * r, d = q.d + Math.sin(a) * r, w = poolAt(x, d); if (w && w.sdf > -0.5 && w.sdf < 0.3) { best = new THREE.Vector3(x, Math.max(groundHeight(x, -d), w.level - 0.12), -d); break; } } } if (!best) continue;
        const bird = new Flyer(eb, ei, eo, 0.26, this.mat, [0.03, 0.04, 0.04]), nk = new THREE.Mesh(neck, this.mat), l = new THREE.Mesh(lg, this.mat); nk.position.set(0.13, 0.02, 0); bird.add(nk, l); bird.scale.setScalar(1.25); this.group.add(dozing(bird)); this.egrets.push({ bird, neck: nk, legs: l, home: best, yaw: Math.random() * 6.28, state: 'stand', t: Math.random() * 9, from: best.clone(), turn: 1, peck: 3 });
      }
      this.flowers = BUSHES.filter((b) => b.kind === 2 || b.kind === 3).map((b) => ({ x: b.x, y: b.y + b.h, z: b.z }));
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute([0.09, 0, 0, -0.03, 0, 0.03, -0.03, 0, -0.03, 0.04, 0, 0.01, -0.07, 0.01, 0.2, -0.01, 0, 0.02, 0.04, 0, -0.01, -0.01, 0, -0.02, -0.07, 0.01, -0.2, -0.02, 0, 0, -0.12, 0, 0.03, -0.12, 0, -0.03], 3)); sg.computeVertexNormals();
    this.swift = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ color: new THREE.Color(...GREY), side: THREE.DoubleSide }), light ? 6 : 13);
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.032, 0, 0.034, -0.006, 0, 0.042, 0, 0, 0, -0.006, 0, 0.042, -0.026, 0, 0.022], 3)); mg.computeVertexNormals();
    this.moth = new THREE.InstancedMesh(mg, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }), light ? 8 : 16); const c = new THREE.Color(); for (let i = 0; i < this.moth.count; i++) this.moth.setColorAt(i, [c.setRGB(0.9, 0.62, 0.08), c.setRGB(0.85, 0.88, 0.8), c.setRGB(0.05, 0.42, 0.5), c.setRGB(0.95, 0.35, 0.05)][Math.floor(i / 2) % 4]);
    for (const m of [this.swift, this.moth]) { m.frustumCulled = false; this.group.add(m); }
  }
  /** Something loud or sudden: egrets nearby take off. */
  startle(x: number, z: number, r = 22): void { for (const e of this.egrets) if (e.state === 'stand' && Math.hypot(e.home.x - x, e.home.z - z) < r) { e.state = 'away'; e.t = 0; e.from.copy(e.home); e.turn = Math.atan2(e.home.z - z, e.home.x - x); this.audio.play('egret', { at: e.home, gain: 0.7, carry: 20 }); this.audio.play('wings', { at: e.home, gain: 0.5, carry: 12, rate: 1.4 }); } }
  /** Send the hornbills over now. */
  flyBy(cam: THREE.PerspectiveCamera): void {
    const f = cam.getWorldDirection(new THREE.Vector3()).setY(0).normalize(), a = (Math.random() < 0.5 ? 1 : -1) * (1.2 + Math.random() * 0.5), dir = f.clone().applyAxisAngle(UP, a), mid = cam.position.clone().addScaledVector(f, 38 + Math.random() * 28), long = 330; let y = -1e9; const s = mid.clone().addScaledVector(dir, -long / 2);
    for (let i = 0; i <= 12; i++) { const p = s.clone().addScaledVector(dir, (long * i) / 12); y = Math.max(y, i > 3 && i < 9 ? this.v.height(p.x, p.z) + 17 : this.v.height(p.x, p.z) - 6); } s.y = Math.max(y, cam.position.y + 11) + Math.random() * 5;
    this.pass = { a: s, dir, side: new THREE.Vector3().crossVectors(dir, UP), t: 0, long, called: 0 };
  }
  /** Everything sleeps at night but the egrets at the water. */ private asleep = false;
  sleep(on: boolean): void { this.asleep = on; this.swift.visible = !on; if (on) { this.pass = null; for (const h of this.horn) h.visible = false; } }
  update(dt: number, cam: THREE.PerspectiveCamera, me: { x: number; z: number }): void {
    this.t += dt; const t = this.t, { o } = this;
    if (!this.asleep && !this.pass && (this.wait -= dt) < 0) { this.flyBy(cam); this.wait = 55 + Math.random() * 70; }
    const p = this.pass; if (p) {
      p.t += dt; const speed = 11.5, go = p.t * speed, cycle = (p.t % 3.3) / 3.3, flapping = THREE.MathUtils.smoothstep(cycle, 0, 0.05) * (1 - THREE.MathUtils.smoothstep(cycle, 0.6, 0.7)); const was = this.beat; this.beat += dt * 11.5 * Math.max(0.0, flapping);
      this.horn.forEach((h, i) => {
        const k = go - i * 9 - (i === 2 ? 4 : 0); h.visible = k > 0 && k < p.long && !(this.light && i > 1); const bend = Math.sin((k / p.long) * 3.1) * 22; h.position.copy(p.a).addScaledVector(p.dir, k).addScaledVector(p.side, bend + (i - 1) * 4.5); h.position.y += Math.sin(p.t * 1.9 + i) * 0.5 + flapping * 0.4 + i;
        h.rotation.set(0, Math.atan2(-p.dir.z, p.dir.x) - Math.cos((k / p.long) * 3.1) * 0.2, 0.03 + flapping * 0.05, 'YXZ'); h.flap(this.beat + i * 1.1, 0.06 + 0.62 * flapping);
      });
      if (Math.floor(was / 6.283) !== Math.floor(this.beat / 6.283)) this.audio.play('wings', { at: this.horn[0].position, gain: 0.9, carry: 24, air: 0.4 });
      if (p.called < 2 && go > p.long * (0.24 + p.called * 0.3)) { p.called++; this.audio.play('hornbill', { at: this.horn[p.called % 2].position, gain: 0.9, carry: 55, air: 1.2 }); }
      if (go > p.long + 40) { this.pass = null; for (const h of this.horn) h.visible = false; }
    }
    for (const e of this.egrets) {
      const b = e.bird, d = Math.hypot(e.home.x - me.x, e.home.z - me.z); b.visible = d < 260; if (!b.visible) continue; e.t += dt;
      if (e.state === 'stand') {
        if (d < 11) { this.startle(me.x, me.z, 12); continue; }
        if (e.t > e.peck) { e.t = 0; e.peck = 3 + Math.random() * 7; if (Math.random() < 0.4) e.yaw += Math.random() * 2 - 1; } const dip = e.peck > 5 ? Math.max(0, Math.sin(Math.min(1, e.t / 1.1) * Math.PI)) : 0;
        b.position.copy(e.home).y += 0.5; b.rotation.set(0, b.rotation.y + Math.atan2(Math.sin(e.yaw - b.rotation.y), Math.cos(e.yaw - b.rotation.y)) * Math.min(1, dt * 2), 0.25 - dip * 0.5); b.flap(0, 0, 1); e.neck.rotation.z = -0.25 - dip * 1.7 + Math.sin(t * 0.7 + e.yaw) * 0.05; e.neck.scale.y = 1; e.legs.rotation.z = -b.rotation.z; e.legs.position.set(0, -0.02, 0);
      } else {
        // Up and round in a wide circle, back only once nobody is close.
        const T = 26, u = Math.min(1, e.t / T), a = e.turn + u * Math.PI * 2, r = 34 * Math.sin(Math.PI * u) ** 0.8; const x = e.home.x + Math.cos(a) * r, z = e.home.z + Math.sin(a) * r, y = e.home.y + 0.5 + 13 * Math.sin(Math.PI * u) ** 0.7; const vx = x - b.position.x, vz = z - b.position.z; if (vx * vx + vz * vz > 1e-6) e.yaw = Math.atan2(-vz, vx);
        b.position.set(x, y, z); b.rotation.set(0, e.yaw, 0.08); b.flap(e.t * 13, 0.55); e.neck.rotation.z = -0.9; e.neck.scale.y = 0.55; e.legs.rotation.z = -1.5; e.legs.position.set(-0.12, 0, 0); if (u >= 1) { if (d < 16) { e.t = T * 0.25; } else { e.state = 'stand'; e.t = 0; } }
      }
    }
    for (let i = 0; i < this.swift.count; i++) { const s = 0.42 + (i % 5) * 0.05, a = t * s + i * 2.4, r = 24 + (i % 4) * 9, cx = me.x + Math.sin(i) * 14, cz = me.z + Math.cos(i * 2) * 14; o.position.set(cx + Math.cos(a) * r, this.v.height(me.x, me.z) + 21 + (i % 6) * 3 + Math.sin(a * 2.3 + i) * 5, cz + Math.sin(a * 1.17) * r); const n = [cx + Math.cos(a + 0.02) * r, cz + Math.sin((a + 0.02) * 1.17) * r]; o.rotation.set(Math.sin(a * 3) * 0.6, Math.atan2(-(n[1] - o.position.z), n[0] - o.position.x), 0, 'YXZ'); const f = Math.sin(t * 24 + i) > 0.2 && Math.sin(t * 0.9 + i * 2) > 0 ? 0.75 : 1.25; o.scale.set(1.25, 1.2, f * 1.25); o.updateMatrix(); this.swift.setMatrixAt(i, o.matrix); } this.swift.instanceMatrix.needsUpdate = true;
    if ((this.look -= dt) < 0) { this.look = 1.5; this.near = this.flowers.map((f) => ({ f, d: Math.hypot(f.x - me.x, f.z - me.z) })).filter((k) => k.d < 32).sort((a, b) => a.d - b.d).slice(0, 8).map((k) => k.f); } this.moth.visible = !this.asleep && this.near.length > 0;
    if (this.moth.visible) { for (let i = 0; i < this.moth.count; i++) { const n = i >> 1, f = this.near[n % this.near.length], k = t * 0.5 + n * 5.1; o.position.set(f.x + Math.sin(k * 1.7) * 0.9 + Math.sin(k * 4.1) * 0.2, f.y + 0.32 + Math.sin(k * 2.9) * 0.22 + Math.sin(t * 9 + n) * 0.03, f.z + Math.cos(k * 1.3) * 0.9); o.rotation.set(0, k * 1.7 + (i & 1 ? 0 : 0), 0, 'YXZ'); o.rotation.x = (i & 1 ? -1 : 1) * (0.2 + 1.05 * Math.abs(Math.sin(t * 11 + n))) * -1; o.scale.set(1.3, 1.3, i & 1 ? -1.3 : 1.3); o.updateMatrix(); this.moth.setMatrixAt(i, o.matrix); } this.moth.instanceMatrix.needsUpdate = true; }
  }
  private near: { x: number; y: number; z: number }[] = [];
  /** For the tests. */ get seen() { return { hornbills: this.horn.filter((h) => h.visible).length, at: this.horn[0].position.toArray(), egrets: this.egrets.map((e) => ({ x: e.home.x, z: e.home.z, state: e.state })), butterflies: this.moth.visible }; }
}
const UP = new THREE.Vector3(0, 1, 0);
