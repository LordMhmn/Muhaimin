import * as THREE from 'three';
import { dozing } from '../still';
import { courseOf } from '../../../shared/course';
import { SEA } from '../../../shared/layout';
import { rng } from '../../../shared/math';
import type { Venue } from '../../../shared/venue';
import { Sculpt, loft, type RGB, type Ring } from '../body';
import type { GameAudio } from '../sound/Audio';
import { Flyer, along, flesh, wing, type Animals } from './Wildlife';
import { rockTop, stones } from './Rocks';

/** The animals of Cobble Cove: sea lions and harbour seals on the rocks, otters in the kelp, cormorants, pelicans, gulls, deer and monarch butterflies. */
const BLACK: RGB = [0.013, 0.014, 0.016], COAL: RGB = [0.03, 0.03, 0.032], WHITE: RGB = [0.86, 0.87, 0.86], GREY: RGB = [0.34, 0.37, 0.4], BILL: RGB = [0.78, 0.52, 0.07], TAN: RGB = [0.235, 0.15, 0.085], SILVER: RGB = [0.29, 0.285, 0.265], FUR: RGB = [0.115, 0.068, 0.042], DEER: RGB = [0.27, 0.17, 0.095], CREAM: RGB = [0.56, 0.47, 0.35];
const ball = (r: number) => new THREE.SphereGeometry(r, 12, 9), lay: [number, number, number] = [0, 0, -Math.PI / 2];
type At = { x: number; y: number; z: number; yaw: number };

/** Harbour seal, 1.6 m, lying like a banana: head and tail up. Nose to +X. */
function seal(): THREE.BufferGeometry {
  const s = new Sculpt(), spots = (x: number, y: number, z: number): RGB => { const k = Math.sin(x * 41 + z * 17) * Math.sin(y * 37 + z * 29) > 0.28 ? 0.45 : 1; return [SILVER[0] * k, SILVER[1] * k, SILVER[2] * k]; };
  s.add(flesh([[-0.78, 0.05, 0.07, -0.3], [-0.62, 0.1, 0.12, -0.22], [-0.3, 0.2, 0.24, -0.06], [0.05, 0.245, 0.29, 0], [0.38, 0.2, 0.23, -0.05], [0.6, 0.135, 0.15, -0.17], [0.72, 0.115, 0.12, -0.25], [0.84, 0.085, 0.09, -0.28], [0.92, 0.04, 0.05, -0.27]], 16, 4), spots, [0, 0.24, 0], lay);
  for (const z of [1, -1]) s.add(ball(0.13), SILVER, [-0.86, 0.545, z * 0.05], [0, z * 0.35, 0.7], [1.2, 0.2, 0.55]).add(ball(0.11), SILVER, [0.3, 0.13, z * 0.25], [z * 0.5, 0, 0.3], [1.2, 0.3, 0.6]).add(ball(0.014), BLACK, [0.84, 0.54, z * 0.066]);
  return s.add(ball(0.018), BLACK, [0.948, 0.515, 0]).geometry();
}
/** Sea lion bull or cow, sitting up on long front flippers with the nose in the air. */
function lion(): THREE.BufferGeometry {
  const s = new Sculpt(), c = (_x: number, y: number): RGB => { const k = 0.8 + y * 0.3; return [TAN[0] * k, TAN[1] * k, TAN[2] * k]; };
  s.add(flesh([[-1.0, 0.05, 0.09, 0.02], [-0.7, 0.17, 0.21, 0], [-0.3, 0.27, 0.32, -0.05], [0.05, 0.31, 0.32, -0.2]], 16, 4), c, [0, 0.28, 0], lay);
  s.add(flesh([[0, 0.3, 0.32], [0.3, 0.27, 0.27, 0.06], [0.6, 0.18, 0.17, 0.16], [0.82, 0.125, 0.12, 0.24], [0.95, 0.12, 0.11, 0.3], [1.04, 0.05, 0.06, 0.34]], 16, 4), c, [0.02, 0.42, 0], [0, 0, -0.16]);
  s.add(flesh([[0, 0.085, 0.085], [0.12, 0.065, 0.068], [0.23, 0.045, 0.05], [0.27, 0.012, 0.02]], 12, 3), c, [0.42, 1.32, 0], [0, 0, -1.05]);
  for (const z of [1, -1]) s.add(flesh([[0, 0.09, 0.05], [-0.3, 0.075, 0.035, 0.04], [-0.52, 0.06, 0.025, 0.12]], 10, 3), COAL, [0.16, 0.6, z * 0.24], [-z * 0.32, 0, 0]).add(ball(0.13), COAL, [0.34, 0.06, z * 0.42], [0, -z * 0.5, 0], [1.5, 0.2, 0.7]).add(ball(0.14), COAL, [-1.11, 0.25, z * 0.1], [0, z * 0.3, 0.1], [1.4, 0.2, 0.6]).add(ball(0.016), BLACK, [0.5, 1.42, z * 0.075]).add(ball(0.022), TAN, [0.415, 1.33, z * 0.108]);
  return s.add(ball(0.022), BLACK, [0.665, 1.45, 0]).geometry();
}
/** Sea otter on its back, paws on its chest, feet out of the water. */
function otter(): THREE.BufferGeometry {
  const s = new Sculpt(); s.add(flesh([[-0.62, 0.03, 0.04, -0.02], [-0.42, 0.07, 0.1], [-0.05, 0.13, 0.17, 0], [0.3, 0.12, 0.15, -0.01], [0.46, 0.085, 0.09, -0.05]], 14, 3), FUR, [0, 0, 0], lay).add(ball(0.098), CREAM, [0.56, 0.09, 0], [0, 0, 0], [1, 0.95, 1.05]).add(ball(0.05), CREAM, [0.6, 0.155, 0], [0, 0, 0], [1, 0.8, 1.3]).add(ball(0.02), BLACK, [0.625, 0.195, 0]);
  for (const z of [1, -1]) s.add(ball(0.012), BLACK, [0.555, 0.18, z * 0.045]).add(ball(0.045), FUR, [0.24, 0.135, z * 0.05], [0, 0, 0], [1.5, 0.7, 0.8]).add(ball(0.075), FUR, [-0.63, 0.06, z * 0.045], [0, 0, 0.9], [1.5, 0.35, 0.8]).add(ball(0.018), FUR, [0.5, 0.12, z * 0.098]); return s.geometry();
}
/** A wing held out to dry: a thick arm up to the wrist and on to the tip, with long feathers hanging from it, each to its own length. */
function spread(side: number): THREE.BufferGeometry {
  const n = 22, pos: number[] = [], idx: number[] = [], arm = (u: number): [number, number, number] => [0.03 - 0.05 * u - 0.05 * Math.sin(u * Math.PI), 0.5 + 0.13 * Math.sin(Math.min(1, u / 0.5) * Math.PI * 0.5) - 0.17 * Math.max(0, u - 0.5) ** 1.3, 0.05 + 0.56 * u];
  for (let i = 0; i <= n; i++) { const u = i / n, [x, y, z] = arm(u), long = (0.3 - 0.03 * Math.cos(u * 9) - 0.2 * Math.max(0, u - 0.55) / 0.45) * (i % 2 ? 1 : u > 0.45 ? 0.74 : 0.93), out = Math.max(0, u - 0.4) * 0.22, thick = 0.022 * (1 - u * 0.75);
    for (const [dx, dy, dz] of [[thick, -0.012, 0], [0, 0.012, 0], [-thick, -0.012, 0], [-0.03, -long * 0.5, out * 0.45], [-0.015, -long, out]]) pos.push(x + dx, y + dy, (z + dz) * side); if (i) for (let k = 0; k < 4; k++) { const a = (i - 1) * 5 + k, b = i * 5 + k; if (side > 0) idx.push(a, a + 1, b, a + 1, b + 1, b); else idx.push(a, b, a + 1, a + 1, b, b + 1); } }
  for (let i = 1; i <= n; i++) { const a = (i - 1) * 5, b = i * 5; if (side > 0) idx.push(a, b, a + 3, b, b + 3, a + 3); else idx.push(a, a + 3, b, b, a + 3, b + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Cormorant on a rock: upright, neck in an S. With `dry` it holds its wings out to the sun. */
function cormorant(dry: boolean): THREE.BufferGeometry {
  const s = new Sculpt(); s.add(flesh([[-0.12, 0.03, 0.06, -0.16], [0.05, 0.075, 0.08, -0.08], [0.25, 0.1, 0.1, 0], [0.42, 0.06, 0.06, 0.04]], 12, 3), BLACK, [0, 0.14, 0]).add(flesh([[0, 0.05, 0.05], [0.12, 0.03, 0.03, 0.05], [0.24, 0.024, 0.024, 0.02], [0.32, 0.034, 0.03, 0.05], [0.36, 0.01, 0.012, 0.08]], 10, 3), BLACK, [0.04, 0.52, 0]).add(new THREE.ConeGeometry(0.013, 0.12, 6), COAL, [0.17, 0.86, 0], [0, 0, -1.35]).add(ball(0.02), BILL, [0.115, 0.835, 0]).add(new THREE.BoxGeometry(0.03, 0.26, 0.09), BLACK, [-0.2, 0.02, 0], [0, 0, -0.5]);
  for (const z of [1, -1]) if (dry) s.add(spread(z), (_x, y) => (y > 0.52 ? BLACK : COAL), [0, 0, 0]); else s.add(ball(0.12), COAL, [-0.06, 0.36, z * 0.07], [z * 0.1, 0, -0.45], [0.55, 1.75, 0.32]); return s.geometry();
}
/** Brown pelican: heavy body, head drawn back on the shoulders, the great bill resting on the neck. */
function pelican(): THREE.BufferGeometry {
  const s = new Sculpt(); along(s, [[-0.42, 0.02, 0.06], [-0.25, 0.09, 0.11], [0.02, 0.16, 0.16], [0.24, 0.11, 0.11], [0.34, 0.05, 0.05]], [0.13, 0.11, 0.095]); s.add(flesh([[0, 0.06, 0.055], [0.1, 0.048, 0.045, 0.06], [0.2, 0.05, 0.045, 0.03], [0.27, 0.02, 0.02, 0.04]], 10, 3), [0.72, 0.68, 0.54], [0.24, 0.03, 0]).add(new THREE.ConeGeometry(0.035, 0.44, 8), [0.36, 0.3, 0.24], [0.5, 0.17, 0], [0, 0, -1.75], [1.6, 1, 0.7]).add(ball(0.05), [0.2, 0.15, 0.1], [0.42, 0.125, 0], [0, 0, -0.2], [2.4, 0.7, 0.55]); for (const z of [1, -1]) s.add(ball(0.03), COAL, [-0.34, -0.05, z * 0.04], [0, 0, 0], [2, 0.5, 0.8]); return s.geometry();
}
/** Western gull, white with a slate back. */
function gull(standing: boolean): THREE.BufferGeometry {
  const s = new Sculpt(); along(s, [[-0.3, 0.012, 0.05], [-0.16, 0.06, 0.065], [0.02, 0.095, 0.09], [0.16, 0.065, 0.06], [0.24, 0.05, 0.048], [0.31, 0.04, 0.04], [0.345, 0.012, 0.014]], WHITE); s.add(new THREE.ConeGeometry(0.014, 0.08, 7), BILL, [0.38, -0.01, 0], [0, 0, -1.7]); for (const z of [1, -1]) { s.add(ball(0.008), BLACK, [0.31, 0.02, z * 0.034]); if (standing) s.add(ball(0.1), GREY, [-0.07, 0.03, z * 0.055], [0, z * 0.06, 0.1], [2.3, 0.62, 0.42]).add(ball(0.04), BLACK, [-0.3, 0.02, z * 0.03], [0, 0, 0.1], [2.1, 0.35, 0.4]).add(new THREE.CylinderGeometry(0.007, 0.007, 0.2, 5), [0.6, 0.36, 0.3], [0.02, -0.16, z * 0.035]); } return s.geometry();
}
/** Black-tailed deer in its parts, so it can walk and graze. */
function deer(m: THREE.Material): { group: THREE.Group; neck: THREE.Object3D; legs: THREE.Object3D[] } {
  const group = new THREE.Group(), body = new Sculpt(), mesh = (g: THREE.BufferGeometry) => { const o = new THREE.Mesh(g, m); o.castShadow = true; return o; }, coat = (_x: number, y: number): RGB => (y < -0.13 ? CREAM : DEER);
  body.add(flesh([[-0.56, 0.05, 0.06, 0.05], [-0.46, 0.15, 0.13, 0.02], [-0.22, 0.175, 0.15], [0.1, 0.185, 0.15, 0.03], [0.36, 0.175, 0.13, 0.01], [0.5, 0.09, 0.075, -0.06]], 16, 4), (x) => (x > 0.13 ? CREAM : DEER), [0, 0, 0], lay).add(ball(0.05), BLACK, [-0.55, 0.03, 0], [0, 0, 0.35], [0.8, 1.7, 0.7]).add(ball(0.07), CREAM, [-0.53, -0.05, 0], [0, 0, 0.3], [0.7, 1.3, 1]); const b = mesh(body.geometry()); b.position.y = 0.78; group.add(b);
  const head = new Sculpt().add(flesh([[-0.06, 0.1, 0.075], [0.18, 0.068, 0.055, 0.07], [0.4, 0.055, 0.048, 0.15], [0.5, 0.06, 0.055, 0.19]], 12, 3), coat).add(flesh([[-0.08, 0.05, 0.045], [0.02, 0.07, 0.06], [0.12, 0.052, 0.045], [0.24, 0.034, 0.032], [0.28, 0.016, 0.02]], 12, 3), DEER, [0.24, 0.53, 0], [0, 0, -1.85]).add(ball(0.02), BLACK, [0.51, 0.455, 0]);
  for (const z of [1, -1]) head.add(ball(0.05), DEER, [0.15, 0.64, z * 0.09], [z * 0.75, 0, 0.35], [0.45, 1.9, 0.75]).add(ball(0.011), BLACK, [0.29, 0.56, z * 0.055]); const n = new THREE.Group(), nm = mesh(head.geometry()); n.add(nm); n.position.set(0.42, 0.85, 0); n.scale.set(0.95, 0.84, 1); group.add(n);
  const legs = [[0.34, 1], [0.34, -1], [-0.38, 1], [-0.38, -1]].map(([x, z]) => { const g = new Sculpt().add(loft([[0.05, 0.075, 0.055], [-0.18, 0.05, 0.036], [-0.34, 0.026, 0.024], [-0.62, 0.017, 0.017], [-0.67, 0.026, 0.022]] as Ring[], 9), DEER).add(loft([[-0.665, 0.025, 0.021], [-0.72, 0.03, 0.025]] as Ring[], 8), BLACK), o = mesh(g.geometry()); o.position.set(x, 0.72, z * 0.085); group.add(o); return o; });
  return { group, neck: n, legs };
}
interface Doe { o: ReturnType<typeof deer>; home: { x: number; z: number }; x: number; z: number; yaw: number; to: { x: number; z: number } | null; wait: number; up: number; pace: number; step: number }
const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class HeadLife implements Animals {
  readonly group = new THREE.Group(); private mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, side: THREE.DoubleSide, envMapIntensity: 0.7 }); private o = new THREE.Object3D(); private t = 0; private asleep = false;
  private lying: { mesh: THREE.InstancedMesh; at: At[]; kind: 'seal' | 'lion' | 'bird' | 'otter' }[] = []; private kelp: THREE.InstancedMesh;
  private line: Flyer[]; private pass: { a: THREE.Vector3; dir: THREE.Vector3; side: THREE.Vector3; t: number; long: number } | null = null; private wait = 14;
  private gulls: { bird: Flyer; turn: number; r: number; h: number; call: number; at: THREE.Vector3 }[] = []; private does: Doe[] = []; private monarchs: THREE.InstancedMesh; private bloom: { x: number; y: number; z: number }[] = []; private near: { x: number; y: number; z: number }[] = []; private look = 0; private bark = 6; private rocks: { x: number; z: number }[] = [];
  constructor(private v: Venue, private audio: GameAudio, light = false) {
    const C = courseOf(1), r = rng(6113), many = (g: THREE.BufferGeometry, at: At[], kind: 'seal' | 'lion' | 'bird' | 'otter') => { const m = new THREE.InstancedMesh(g, this.mat, Math.max(1, at.length)); m.count = at.length; m.castShadow = false; m.frustumCulled = false; this.group.add(m); this.lying.push({ mesh: m, at, kind }); };
    const seals: At[] = [], lions: At[] = [], birds: At[] = [], drying: At[] = [], stood: At[] = [], otters: At[] = [], big = stones(C).filter((s) => s.big);
    big.forEach((s, i) => { this.rocks.push({ x: s.x, z: s.z }); const n = 5 + Math.floor(r() * 5); for (let k = 0, tries = 0; k < n && tries < 60; tries++) {
      const a = r() * 6.28, e = Math.sqrt(r()) * 0.72, x = s.x + Math.cos(a) * s.rx * e, z = s.z + Math.sin(a) * s.rz * e, y = rockTop(s, x, z), all = [...seals, ...lions, ...birds, ...drying]; if (y < 0.5 || all.some((o) => Math.hypot(o.x - x, o.z - z) < 1.9)) continue;
      const at = { x, y: y - 0.06, z, yaw: r() * 6.28 }; (k % 4 === 3 ? (r() < 0.5 ? drying : birds) : i % 2 ? seals : lions).push(at); k++; } });
    // Gulls stand on boulders under the cliffs; otters lie in the kelp off the coves.
    for (const s of stones(C).filter((o) => !o.big && o.h > 1.2)) if (stood.length < 16 && r() < 0.2) stood.push({ x: s.x, y: -0.25 + s.h * 0.95 + 0.24, z: s.z, yaw: r() * 6.28 });
    const beds: At[] = []; for (let i = 0; i < 4000 && beds.length < (light ? 150 : 420); i++) { const k = C.COAST[Math.floor(r() * C.COAST.length)], a = r() * 6.28, d = 24 + r() * 60, x = k.x + Math.cos(a) * d, dd = k.d + Math.sin(a) * d, out = C.capeSdf(x, dd); if (out < 20 || out > 75) continue; if (Math.sin(x * 0.03) + Math.cos(dd * 0.027) < 0.5) continue; beds.push({ x, y: 0.03, z: -dd, yaw: r() * 6.28 }); if (otters.length < 14 && r() < 0.06) otters.push({ x: x + 1.5, y: 0.02, z: -dd, yaw: r() * 6.28 }); }
    many(seal(), seals, 'seal'); many(lion(), lions, 'lion'); many(cormorant(false), birds, 'bird'); many(cormorant(true), drying, 'bird'); many(gull(true), stood, 'bird'); many(otter(), otters, 'otter');
    const frond = new Sculpt(); for (let i = 0; i < 9; i++) { const a = i * 2.4, l = 0.7 + (i % 3) * 0.35; frond.add(new THREE.PlaneGeometry(l, 0.16).rotateX(-Math.PI / 2), i % 2 ? [0.09, 0.065, 0.018] : [0.145, 0.1, 0.03], [Math.cos(a) * l * 0.55, i * 0.004, Math.sin(a) * l * 0.55], [0, -a, 0]); if (i % 3 === 0) frond.add(new THREE.SphereGeometry(0.055, 7, 5), [0.17, 0.12, 0.04], [Math.cos(a) * 0.4, 0.03, Math.sin(a) * 0.4]); }
    this.kelp = new THREE.InstancedMesh(frond.geometry(), this.mat, beds.length); this.kelp.frustumCulled = false; beds.forEach((b, i) => { const { o } = this; o.position.set(b.x, 0.03, b.z); o.rotation.set(0, b.yaw, 0); o.scale.setScalar(1 + (i % 5) * 0.28); o.updateMatrix(); this.kelp.setMatrixAt(i, o.matrix); }); this.group.add(this.kelp);
    const pb = pelican(), pi = wing(0.5, 0.36, 0.34, [0.15, 0.125, 0.105], COAL, 0), po = wing(0.62, 0.34, 0.16, [0.12, 0.1, 0.085], BLACK, 0.28); this.line = Array.from({ length: light ? 4 : 7 }, () => { const f = new Flyer(pb, pi, po, 0.5, this.mat, [0.07, 0.08, 0.1]); f.visible = false; this.group.add(dozing(f)); return f; });
    const gb = gull(false), gi = wing(0.32, 0.2, 0.19, GREY, WHITE, 0), go = wing(0.4, 0.19, 0.05, GREY, BLACK, 0); for (let i = 0; i < (light ? 3 : 6); i++) { const bird = new Flyer(gb, gi, go, 0.32, this.mat, [0.05, 0.05, 0.06]); this.group.add(dozing(bird)); this.gulls.push({ bird, turn: r() * 6.28, r: 16 + r() * 26, h: 9 + r() * 14, call: 3 + r() * 20, at: new THREE.Vector3() }); }
    // Three small herds at the edge of the trees, away from the line of play.
    for (const [h, a, s] of light ? [[10, 250, 24], [13, 330, -26]] : [[1, 250, 27], [10, 250, 24], [13, 330, -26]]) for (let k = 0; k < (light ? 2 : 3); k++) { const p = C.onHole(h, a + k * 5 - 5, s + (k % 2) * 3), o = deer(this.mat); o.group.scale.setScalar(k === 2 ? 0.82 : 1); this.group.add(dozing(o.group)); this.does.push({ o, home: { x: p.x, z: -p.d }, x: p.x, z: -p.d, yaw: r() * 6.28, to: null, wait: 2 + r() * 8, up: 0, pace: 0, step: r() * 6 }); }
    this.bloom = C.BUSHES.filter((b) => b.kind === 1 || b.kind === 4).map((b) => ({ x: b.x, y: b.y + b.h, z: b.z }));
    // Monarch: burnt orange, black at the edge.
    const w: number[] = [], c: number[] = []; for (const [p, k] of [[[0, 0, 0, 0.034, 0, 0.014, 0.03, 0, 0.044], [0.85, 0.27, 0.02]], [[0, 0, 0, 0.03, 0, 0.044, 0.002, 0, 0.034], [0.72, 0.2, 0.015]], [[0, 0, 0, 0.002, 0, 0.034, -0.03, 0, 0.012], [0.8, 0.24, 0.02]], [[0.034, 0, 0.014, 0.041, 0, 0.044, 0.03, 0, 0.044], [0.02, 0.015, 0.012]]] as [number[], RGB][]) { w.push(...p); c.push(...k, ...k, ...k); }
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(w, 3)); mg.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); mg.computeVertexNormals(); this.monarchs = new THREE.InstancedMesh(mg, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 }), light ? 8 : 16); this.monarchs.frustumCulled = false; this.group.add(this.monarchs);
  }
  startle(x: number, z: number, r = 22): void { for (const d of this.does) if (Math.hypot(d.x - x, d.z - z) < r) this.flee(d, x, z); }
  /** Bounds away from whoever came too close, to open ground on its own side. */
  private flee(d: Doe, x: number, z: number): void { let best: { x: number; z: number } | null = null, score = -1e9; for (let k = 0; k < 12; k++) { const a = k * 0.5236, u = d.x + Math.cos(a) * 24, w = d.z + Math.sin(a) * 24, on = this.v.surface(u, w); if ((on !== 'rough' && on !== 'jungle' && on !== 'fairway') || Math.abs(this.v.height(u, w) - this.v.height(d.x, d.z)) > 7) continue; const s = Math.hypot(u - x, w - z) - Math.hypot(u - d.home.x, w - d.home.z) * 0.3; if (s > score) { score = s; best = { x: u, z: w }; } } d.to = best; d.pace = best ? 6.4 : 0; d.wait = 7 + Math.random() * 6; d.up = 1; }
  /** Sends the pelicans over: along the shore if the sea is near, high across the course if not. */
  flyBy(cam: THREE.PerspectiveCamera): void {
    const f = cam.getWorldDirection(new THREE.Vector3()).setY(0).normalize(), a = (Math.random() < 0.5 ? 1 : -1) * (1.25 + Math.random() * 0.4), dir = f.clone().applyAxisAngle(UP, a), mid = cam.position.clone().addScaledVector(f, 46 + Math.random() * 30), long = 380, s = mid.addScaledVector(dir, -long / 2); let y = -1e9;
    for (let i = 0; i <= 12; i++) { const p = s.clone().addScaledVector(dir, (long * i) / 12), sea = this.v.height(p.x, p.z) < SEA; y = Math.max(y, i > 3 && i < 9 ? this.v.height(p.x, p.z) + (sea ? 6 : 13) : -1e9); } s.y = Math.max(y, cam.position.y + 5); this.pass = { a: s, dir, side: new THREE.Vector3().crossVectors(dir, UP), t: 0, long };
  }
  sleep(on: boolean): void { this.asleep = on; for (const g of this.gulls) g.bird.visible = !on; if (on) { this.pass = null; for (const h of this.line) h.visible = false; } }
  update(dt: number, cam: THREE.PerspectiveCamera, me: { x: number; z: number }): void {
    this.t += dt; const t = this.t, { o } = this, shore = Math.min(...this.rocks.map((p) => Math.hypot(p.x - me.x, p.z - me.z)));
    for (const l of this.lying) {
      l.mesh.visible = l.at.length > 0 && (l.kind === 'otter' || l.mesh === this.lying[4].mesh || shore < 700); if (!l.mesh.visible) continue;
      l.at.forEach((p, i) => { const k = t * 0.4 + i * 2.7, stir = Math.max(0, Math.sin(k)) ** 6; o.position.set(p.x, p.y, p.z); o.scale.setScalar(l.kind === 'bird' ? 1.15 : 1 + ((i * 7) % 5) * 0.06); o.rotation.set(0, p.yaw + (l.kind === 'otter' ? Math.sin(t * 0.13 + i) * 1.2 : stir * 0.5 * Math.sin(i * 3)), 0, 'YXZ');
        if (l.kind === 'seal') o.rotation.z = stir * 0.08; else if (l.kind === 'lion') { o.rotation.z = Math.sin(k * 1.3) * 0.025 + stir * 0.07; o.scale.y *= 1 + Math.sin(t * 1.6 + i) * 0.006; } else if (l.kind === 'bird') o.rotation.y += Math.sin(t * 0.23 + i) * 0.2; else { o.position.x += Math.sin(t * 0.11 + i) * 1.6; o.position.y += Math.sin(t * 0.9 + i) * 0.05; o.rotation.x = Math.sin(t * 0.8 + i * 2) * 0.09; }
        o.updateMatrix(); l.mesh.setMatrixAt(i, o.matrix); }); l.mesh.instanceMatrix.needsUpdate = true;
    }
    if (!this.asleep && (this.bark -= dt) < 0) { this.bark = 35 + Math.random() * 45; const at = this.rocks.map((p) => ({ p, d: Math.hypot(p.x - me.x, p.z - me.z) })).sort((a, b) => a.d - b.d)[0]; if (at && at.d < 110) this.audio.play('sealion', { at: { x: at.p.x, z: at.p.z }, gain: 0.4, carry: 40, air: 1 }); }
    if (!this.asleep && !this.pass && (this.wait -= dt) < 0) { this.flyBy(cam); this.wait = 50 + Math.random() * 60; }
    const p = this.pass; if (p) { p.t += dt; const go = p.t * 11; this.line.forEach((b, i) => { const k = go - i * 2.6; b.visible = k > 0 && k < p.long; if (!b.visible) return; const cycle = ((p.t - i * 0.28) % 7 + 7) % 7, beat = THREE.MathUtils.smoothstep(cycle, 0, 0.3) * (1 - THREE.MathUtils.smoothstep(cycle, 2.8, 3.3)); b.position.copy(p.a).addScaledVector(p.dir, k).addScaledVector(p.side, Math.sin((k / p.long) * 3.1) * 16 + (i % 2) * 0.6); b.position.y += Math.sin(p.t * 0.6 - i * 0.3) * 0.8; b.rotation.set(0, Math.atan2(-p.dir.z, p.dir.x), 0.02, 'YXZ'); b.flap((p.t - i * 0.28) * 9, 0.05 + 0.42 * beat); }); if (go > p.long + 40) { this.pass = null; for (const b of this.line) b.visible = false; } }
    if (!this.asleep) this.gulls.forEach((g, i) => { g.turn += dt * (7.5 / g.r) * (i % 2 ? 1 : -1); const cx = me.x + Math.sin(i * 2.1 + t * 0.02) * 40, cz = me.z + Math.cos(i * 1.7 + t * 0.017) * 40; g.at.set(cx + Math.cos(g.turn) * g.r, this.v.height(me.x, me.z) + g.h + Math.sin(t * 0.4 + i) * 2.5, cz + Math.sin(g.turn) * g.r); const b = g.bird, vx = g.at.x - b.position.x, vz = g.at.z - b.position.z; if (b.position.lengthSq() < 1 || vx * vx + vz * vz > 400) b.position.copy(g.at); else b.position.lerp(g.at, Math.min(1, dt * 3)); b.rotation.set((i % 2 ? 1 : -1) * 0.32, Math.atan2(-Math.cos(g.turn) * (i % 2 ? 1 : -1), -Math.sin(g.turn) * (i % 2 ? 1 : -1)), 0.03, 'YXZ'); const flap = Math.sin(t * 0.31 + i * 1.9) > 0.45 ? 1 : 0; b.flap(t * 10 + i, 0.07 + 0.42 * flap); if ((g.call -= dt) < 0) { g.call = 60 + Math.random() * 90; this.audio.play('gull', { at: b.position, gain: 0.35, carry: 34, air: 0.8 }); } });
    for (const d of this.does) this.walk(d, dt, me);
    if ((this.look -= dt) < 0) { this.look = 1.5; this.near = this.bloom.map((f) => ({ f, d: Math.hypot(f.x - me.x, f.z - me.z) })).filter((k) => k.d < 32).sort((a, b) => a.d - b.d).slice(0, 8).map((k) => k.f); } this.monarchs.visible = !this.asleep && this.near.length > 0;
    if (this.monarchs.visible) { for (let i = 0; i < this.monarchs.count; i++) { const n = i >> 1, f = this.near[n % this.near.length], k = t * 0.42 + n * 4.3; o.position.set(f.x + Math.sin(k * 1.4) * 1.1, f.y + 0.4 + Math.sin(k * 2.3) * 0.28, f.z + Math.cos(k * 1.2) * 1.1); const open = 0.15 + 1.1 * Math.abs(Math.sin(t * 7 + n)); o.rotation.set((i & 1 ? 1 : -1) * open, k * 1.4, 0, 'YXZ'); o.scale.set(1.5, 1.5, i & 1 ? -1.5 : 1.5); o.updateMatrix(); this.monarchs.setMatrixAt(i, o.matrix); } this.monarchs.instanceMatrix.needsUpdate = true; }
  }
  private walk(d: Doe, dt: number, me: { x: number; z: number }): void {
    const g = d.o.group, far = Math.hypot(d.x - me.x, d.z - me.z); g.visible = far < 260; if (!g.visible) return;
    if (far < 13 && !(d.to && d.pace > 3)) this.flee(d, me.x, me.z); else if (far < 30 && d.pace < 3) { d.up = 1; d.wait = Math.max(d.wait, 1.5); d.to = null; }
    if (!d.to) { d.wait -= dt; if (d.wait < 0) { d.up = Math.random() < 0.3 ? 1 : 0; d.wait = 4 + Math.random() * 9; if (Math.random() < 0.6) { const a = Math.random() * 6.28, r = 2 + Math.random() * 6, x = d.home.x + Math.cos(a) * r, z = d.home.z + Math.sin(a) * r, on = this.v.surface(x, z); if (on === 'rough' || on === 'jungle') { d.to = { x, z }; d.pace = 0.8; } } } }
    let v = 0; if (d.to) { const dx = d.to.x - d.x, dz = d.to.z - d.z, l = Math.hypot(dx, dz); if (l < 0.4) { d.to = null; d.pace = 0; } else { const want = Math.atan2(-dz, dx); d.yaw += angle(want - d.yaw) * Math.min(1, dt * (d.pace > 3 ? 6 : 2)); const on = Math.max(0, Math.cos(angle(want - d.yaw))); v = d.pace * on; const x = d.x + Math.cos(d.yaw) * v * dt, z = d.z - Math.sin(d.yaw) * v * dt, s = this.v.surface(x, z); if (s === 'water' || s === 'sand' || s === 'green' || this.v.trunksNear(x, z).some((q) => Math.hypot(q.x - x, q.z - z) < 0.9)) { d.to = null; d.pace = 0; } else { d.x = x; d.z = z; } } }
    const run = v > 3; d.step += dt * (run ? 11 : v * 5.4); const leap = run ? Math.abs(Math.sin(d.step * 0.5)) * 0.34 : 0, y = this.v.height(d.x, d.z), f = 0.4, nose = (this.v.height(d.x + Math.cos(d.yaw) * f, d.z - Math.sin(d.yaw) * f) - this.v.height(d.x - Math.cos(d.yaw) * f, d.z + Math.sin(d.yaw) * f)) / (2 * f);
    g.position.set(d.x, y + leap, d.z); g.rotation.set(0, d.yaw, Math.atan(nose) + (run ? Math.cos(d.step * 0.5) * 0.12 : 0), 'YXZ'); const swing = run ? 0.75 : Math.min(0.4, v * 0.5); d.o.legs.forEach((l, i) => { l.rotation.z = Math.sin(d.step + (run ? (i > 1 ? 2.2 : 0) : [0, Math.PI, Math.PI, 0][i])) * swing; });
    const want = d.up || v > 1 ? 0.05 + Math.sin(this.t * 0.7 + d.home.x) * 0.05 : -2.15 + Math.sin(this.t * 2.6 + d.home.z) * 0.06; d.o.neck.rotation.z += (want - d.o.neck.rotation.z) * Math.min(1, dt * 2.6);
  }
  /** For the tests. */ get seen() { return { pelicans: this.line.filter((h) => h.visible).length, at: this.line[0].position.toArray(), kinds: this.lying.map((l) => l.at.length), rocks: this.rocks, otters: this.lying[5].at.map(({ x, z }) => ({ x, z })), does: this.does.map((d) => ({ x: d.x, z: d.z, running: d.pace > 3 && !!d.to })), butterflies: this.monarchs.visible }; }
}
const UP = new THREE.Vector3(0, 1, 0);
