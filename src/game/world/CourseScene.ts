import * as THREE from 'three';
import { rng } from '../../../shared/math';
import { BRIDGES, BRIDGE_HALF_WIDTH, CARDS, CLUBHOUSE, HOUSE, PINS, SEA, SIGNS, TEES, TREES, bunkerSdf, edgeOf, fairwaySdf, greenSdf, groundHeight, onHole, pathSdf, poolAt, surfaceAt, teeSdf } from '../../../shared/course';
import { SEA_LEVEL } from '../../../shared/range';
import type { Quality } from '../quality';
import { AREA, Land, buildPools, courseMaps } from './CourseLand';
import { STONE, Solids, WOOD, WOOD_DARK, box, cyl, islands, type Props } from './Props';
import { Scatter, type Plant, type PlantKind } from './Scatter';
import { turf, type TreeShadow } from './Terrain';
import { canvas } from './textures';
import { FORMS, WOODS, bakeTreeShadow, broadleaf, foliageMaterial, paddlePlant, palmCrown, shrub as bushShape, solid, treeMaterial } from './Vegetation';
import { buildSea } from './Water';

type V = [number, number, number];
export interface CourseScene extends Props { update(cam: THREE.PerspectiveCamera): void; drone(cam: THREE.PerspectiveCamera | null, land: number): void; /** Whether a bush grows here. */ bush(x: number, z: number): boolean; settle(cam: THREE.PerspectiveCamera): void }

/** A trunk one metre high and one metre across the base; instances stretch and lean it. */
function trunk(sides: number, rings: number, palm: boolean): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(palm ? 0.62 : 0.55, 1, 1, sides, rings, true); g.translate(0, 0.5, 0); g.deleteAttribute('uv');
  const p = g.attributes.position, col = new Float32Array(p.count * 3), c: V = palm ? [0.31, 0.255, 0.19] : [0.21, 0.165, 0.115];
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), ka = Math.atan2(p.getZ(i), p.getX(i)), flare = palm ? 1 + 0.35 * Math.exp(-y * 14) : 1 + 0.9 * Math.exp(-y * 11) * (1 + 0.45 * Math.sin(ka * 4 + 1)), k = (palm ? (Math.round(y * rings) % 2 ? 1.1 : 0.8) : 0.8 + 0.4 * Math.abs(Math.sin(i * 12.9))) * (0.7 + 0.4 * y); col.set([c[0] * k, c[1] * k, c[2] * k], i * 3); if (rings > 1) { p.setX(i, p.getX(i) * flare); p.setZ(i, p.getZ(i) * flare); } }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}

function plants(q: Quality, time: { value: number }, beds: Map<string, [number, number, number][]>): Scatter {
  const low = q.level === 'low', r = rng(7341), palmMat = foliageMaterial(time, 1.6), bushMat = treeMaterial(time, 0.5, true), treeMat = treeMaterial(time), bark = new THREE.MeshLambertMaterial({ vertexColors: true });
  const tint = (t: number): V => [0.82 + t * 0.42, 0.88 + t * 0.24, 0.8 + t * 0.3];
  const lists: Plant[][] = Array.from({ length: 15 }, () => []), one: V = [1, 1, 1];
  for (const [i, t] of TREES.entries()) {
    const rad = t.r ?? 0.2; lists[t.r ? 0 : 1].push({ x: t.x, y: t.y - 0.3, z: t.z, sx: rad, sy: t.height + 0.3, sz: rad, turn: 0, tint: one, lean: [t.leanX, t.leanZ] });
    const s = t.r ? t.crown! : 0.86 + ((t.spin * 10) % 1) * 0.4, y = t.y + t.height - (t.r ? s * 0.42 : 0.05);
    lists[t.r ? 2 + (i % 3) : 5 + (i % 2)].push({ x: t.x + t.leanX, y, z: t.z + t.leanZ, sx: s, sy: t.r ? s * 0.84 : s, sz: s, turn: t.spin, tint: tint(r()) });
  }
  // Undergrowth along the edge of the mown ground, thinning into the trees.
  const clear = (x: number, d: number) => greenSdf(x, d) > 6 && teeSdf(x, d) > 3.4 && bunkerSdf(x, d) > 2 && pathSdf(x, d) > 1.3 && fairwaySdf(x, d) > 5 && (poolAt(x, d)?.sdf ?? 9) > 1 && Math.hypot(x - CLUBHOUSE.x, d - CLUBHOUSE.d) > 26 && groundHeight(x, -d) > SEA + 2;
  const bush = (x: number, d: number, s: number) => { if (!clear(x, d)) return; const k = r(), n = k < 0.3 ? 0 : k < 0.42 ? 1 : k < 0.56 ? 2 : k < 0.68 ? 3 : k < 0.86 ? 6 : 7, tall = n === 1 ? 1.5 : 0.9 + r() * 0.3; lists[7 + n].push({ x, y: groundHeight(x, -d) - 0.03, z: -d, sx: s, sy: s * tall, sz: s, turn: r() * 6.28, tint: tint(r()) }); };
  CARDS.forEach((h, i) => { for (let a = -26; a < h.length + 30; a += 2.1 / q.shrubs) for (const side of [-1, 1]) { const p = onHole(i, a, side * (30 + r() * 15)); bush(p.x, p.d, 0.6 + r() * 1.3); } });
  for (const t of TREES) if (r() < 0.75 * q.shrubs) { const a = r() * 6.28, o = 0.8 + r() * 2; bush(t.x + Math.cos(a) * o, -t.z + Math.sin(a) * o, 0.5 + r() * 0.9); }
  // Rainforest closing in beyond the holes: only its roof can ever be seen.
  const want = 5200 * q.canopy;
  for (let i = 0, n = 0; n < want && i < want * 6; i++) {
    const x = AREA.x0 + r() * (AREA.x1 - AREA.x0 + 240), d = AREA.d0 + r() * (AREA.d1 - AREA.d0), e = edgeOf(x, d); if (e < 5 || (e > 90 && r() < 0.75)) continue;
    const y = groundHeight(x, -d); if (y < SEA + 3) continue; const s = 3.4 + r() * 3.4; n++;
    lists[11 + (n % 2)].push({ x, y: y + Math.min(6, 1 + e * 0.12) - s * 0.1, z: -d, sx: s, sy: s * (0.85 + r() * 0.5), sz: s, turn: r() * 6.28, tint: tint(r()) });
  }
  for (const l of [...lists.slice(7, 11), ...lists.slice(13)]) for (const p of l) { const k = `${Math.floor(p.x / 4)},${Math.floor(p.z / 4)}`, b = beds.get(k); if (b) b.push([p.x, p.z, p.sx]); else beds.set(k, [[p.x, p.z, p.sx]]); }
  const deep: V = [0.062, 0.135, 0.026], lime: V = [0.15, 0.255, 0.05];
  const near = { low: 26, medium: 38, high: 55 }[q.level];
  const crown = (i: number): PlantKind => ({ near: broadleaf(21 + i, FORMS[i], low ? 190 : 340, low ? 0.34 : 0.28, ...WOODS[i]), far: broadleaf(21 + i, FORMS[i], low ? 40 : 64, 0.56, ...WOODS[i], true), material: treeMat, plants: lists[2 + i], detail: near, reach: 1500 });
  const shrub = (i: number, a: THREE.BufferGeometry, b: THREE.BufferGeometry): PlantKind => ({ near: a, far: b, material: bushMat, plants: lists[7 + i], detail: near * 0.7, reach: { low: 110, medium: 170, high: 260 }[q.level], shades: false });
  const mound = (seed: number, flower?: V): [THREE.BufferGeometry, THREE.BufferGeometry] => [bushShape(seed, flower ? 'flower' : 'dome', low ? 56 : 110, low ? 0.5 : 0.42, deep, lime, flower), bushShape(seed, flower ? 'flower' : 'dome', 24, 0.74, deep, lime, flower)];
  const canopy = (i: number): PlantKind => { const g = broadleaf(41 + i, i ? 'round' : 'spreading', low ? 26 : 44, 0.62, ...WOODS[i * 2], true); return { near: g, far: g, material: treeMat, plants: lists[11 + i], detail: 0, reach: 1800 }; };
  return new Scatter([
    { near: trunk(8, 6, false), far: trunk(5, 1, false), material: bark, plants: lists[0], detail: near, reach: 700 },
    { near: trunk(8, 14, true), far: trunk(5, 1, true), material: bark, plants: lists[1], detail: near, reach: 700 },
    crown(0), crown(1), crown(2),
    ...[0, 1].map((i): PlantKind => ({ near: low ? palmCrown(20 + i, 15, 11, false) : palmCrown(10 + i, 17, 18, true), far: palmCrown(20 + i, 12, 8, false), material: palmMat, plants: lists[5 + i], detail: near, reach: 1500 })),
    shrub(0, ...mound(3)), shrub(1, solid(paddlePlant(9)), solid(paddlePlant(9))), shrub(2, ...mound(4, [0.72, 0.075, 0.13])), shrub(3, ...mound(5, [0.86, 0.36, 0.05])),
    shrub(6, bushShape(6, 'fern', low ? 14 : 20, 1, [0.07, 0.165, 0.035], [0.17, 0.3, 0.065]), bushShape(6, 'fern', 8, 1.5, [0.07, 0.165, 0.035], [0.17, 0.3, 0.065])),
    shrub(7, bushShape(7, 'grass', low ? 7 : 11, 1, [0.1, 0.18, 0.04], [0.27, 0.34, 0.1]), bushShape(7, 'grass', 4, 1.2, [0.1, 0.18, 0.04], [0.27, 0.34, 0.1])),
    canopy(0), canopy(1),
  ]);
}

function holeSign(i: number): THREE.CanvasTexture {
  const h = CARDS[i], [c, g] = canvas(512, 384), font = (w: number, s: number) => `${w} ${s}px "Barlow Condensed", "Arial Narrow", sans-serif`;
  g.fillStyle = '#12382f'; g.fillRect(0, 0, 512, 384); g.strokeStyle = '#d9b566'; g.lineWidth = 6; g.strokeRect(14, 14, 484, 356);
  g.fillStyle = '#fbf6ea'; g.textAlign = 'left'; g.font = font(700, 250); g.fillText(String(h.n), 44, 226);
  g.font = font(600, 78); g.fillText(`PAR ${h.par}`, 208, 122); g.fillStyle = '#e6c679'; g.font = font(600, 72); g.fillText(`${h.length} m`, 208, 200);
  g.fillStyle = '#fbf6ea'; g.font = font(500, 46); g.fillText(h.name, 44, 296, 430); g.fillStyle = '#b9c9bd'; g.font = font(500, 38); g.fillText(`Stroke index ${h.index}`, 44, 344);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

function clubhouse(s: Solids): void {
  const { x, z, hx, hz } = HOUSE, y = groundHeight(x, z), front = z - hz, tile: V = [0.36, 0.145, 0.085], glass: V = [0.055, 0.085, 0.09], wall: V = [0.72, 0.665, 0.55];
  s.add(box(hx * 2 + 1.6, 1.2, hz * 2 + 5.6), STONE, x, y - 0.42, z - 2);
  s.add(box(hx * 2, 3.4, hz * 2), wall, x, y + 1.88, z);
  for (let i = -5; i <= 5; i++) { s.add(box(1.5, 2.3, 0.08), glass, x + i * 2.25, y + 1.55, front - 0.02); s.add(box(1.66, 0.1, 0.14), WOOD, x + i * 2.25, y + 2.75, front - 0.05); s.add(box(0.09, 2.3, 0.14), WOOD, x + i * 2.25, y + 1.55, front - 0.05); }
  for (let i = -5; i <= 5; i++) { s.add(cyl(0.13, 0.16, 3.2), WOOD, x + i * 2.5, y + 1.75, front - 4); }
  s.add(box(hx * 2 + 0.6, 0.22, 0.2), WOOD, x, y + 3.38, front - 4);
  // Two hipped roofs, one over the verandah and one raised above it, in the long-house manner.
  const hip = (w: number, d: number, h: number, inset: number, cy: number, cz: number, c: V) => {
    const a = w / 2, b = d / 2, i = a - inset, v = [[-a, 0, -b], [a, 0, -b], [a, 0, b], [-a, 0, b], [-i, h, 0], [i, h, 0]], f = [[1, 0, 4], [1, 4, 5], [2, 1, 5], [3, 2, 5], [3, 5, 4], [0, 3, 4]], g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(f.flatMap((t) => t.flatMap((k) => v[k])), 3)); g.computeVertexNormals(); s.add(g, c, x, cy, cz); s.add(box(w, 0.12, d), WOOD_DARK, x, cy - 0.06, cz);
  };
  hip(hx * 2 + 3.4, hz * 2 + 7.4, 2.7, 6.5, y + 3.52, z - 1.6, tile); hip(hx * 1.25, hz * 1.35, 2.1, 3.2, y + 5.75, z - 1.6, [tile[0] * 0.86, tile[1] * 0.86, tile[2] * 0.86]); s.add(box(hx * 1.1, 1.3, hz * 1.1), wall, x, y + 5.2, z - 1.6);
}

function props(): Props {
  const group = new THREE.Group(), s = new Solids(), flags: THREE.Mesh[] = [];
  PINS.forEach((t) => {
    const z = -t.d, y = groundHeight(t.x, z), h = t.stick;
    // Striped stick, a rim and the dark of the cup.
    for (let k = 0; k < 5; k++) s.add(cyl(0.011, 0.011, h / 5, 8), k % 2 ? [0.72, 0.09, 0.06] : [0.86, 0.85, 0.8], t.x, y + (k + 0.5) * (h / 5), z);
    s.add(new THREE.CircleGeometry(0.057, 28), [0.008, 0.009, 0.007], t.x, y + 0.009, z, -Math.PI / 2); s.add(new THREE.RingGeometry(0.054, 0.062, 28), [0.8, 0.8, 0.77], t.x, y + 0.011, z, -Math.PI / 2);
    const g = new THREE.PlaneGeometry(0.62, 0.42, 10, 1).translate(0.31, 0, 0), f = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: t.color, side: THREE.DoubleSide }));
    f.position.set(t.x, y + h - 0.23, z); f.userData.base = Float32Array.from(g.attributes.position.array); f.userData.width = 0.62; flags.push(f); group.add(f);
  });
  const color = { blue: [0.03, 0.11, 0.42], white: [0.85, 0.84, 0.8], red: [0.5, 0.03, 0.03] } as Record<string, V>;
  for (const t of TEES) for (const side of [-1, 1]) { const x = t.x + Math.cos(t.hd) * side * 4.5 + Math.sin(t.hd) * 3.4, d = t.d - Math.sin(t.hd) * side * 4.5 + Math.cos(t.hd) * 3.4; s.add(new THREE.SphereGeometry(0.075, 16, 12), color[t.tee], x, groundHeight(x, -d) + 0.06, -d); }
  SIGNS.forEach((p, i) => {
    const y = groundHeight(p.x, p.z), ry = (-p.yaw * Math.PI) / 180, at = (side: number, f = 0): [number, number] => [p.x + Math.cos(ry) * side + Math.sin(ry) * f, p.z - Math.sin(ry) * side + Math.cos(ry) * f];
    for (const k of [-0.68, 0.68]) { const [x, z] = at(k); s.add(box(0.09, 1.55, 0.09), WOOD, x, y + 0.72, z, 0, ry); } s.add(box(1.36, 1.02, 0.07), WOOD_DARK, p.x, y + 1.02, p.z, 0, ry);
    const b = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 0.96), new THREE.MeshStandardMaterial({ map: holeSign(i), roughness: 0.6, envMapIntensity: 0.6 })), [x, z] = at(0, 0.041); b.position.set(x, y + 1.02, z); b.rotation.y = ry; group.add(b);
  });
  for (const b of BRIDGES) {
    const n = Math.ceil((b.half * 2) / 0.24), hump = (v: number) => b.y0 + ((b.y1 - b.y0) * (v + b.half)) / (2 * b.half) + 0.28 * (1 - (v / b.half) ** 2), at = (v: number, u: number): [number, number] => [b.x + Math.sin(b.hd) * v + Math.cos(b.hd) * u, -(b.d + Math.cos(b.hd) * v - Math.sin(b.hd) * u)];
    for (let k = 0; k < n; k++) { const v = -b.half + ((k + 0.5) / n) * b.half * 2, [x, z] = at(v, 0), t = 0.8 + ((k * 37) % 10) * 0.04; s.add(box(BRIDGE_HALF_WIDTH * 2, 0.07, 0.215), [0.34 * t, 0.215 * t, 0.12 * t], x, hump(v) - 0.035, z, 0, -b.hd); }
    for (const u of [-1, 1]) {
      const posts = Math.max(2, Math.round(b.half / 0.9)); let last: [number, number, number] | null = null;
      for (let k = 0; k <= posts; k++) { const v = -b.half + (k / posts) * b.half * 2, [x, z] = at(v, u * (BRIDGE_HALF_WIDTH + 0.02)), y = hump(v); s.add(box(0.11, 1.5, 0.11), WOOD, x, y + 0.2, z, 0, -b.hd);
        if (last) { const l = Math.hypot(x - last[0], y - last[1], z - last[2]), rail = box(0.08, 0.09, l); const g = rail.applyMatrix4(new THREE.Matrix4().lookAt(new THREE.Vector3(...last), new THREE.Vector3(x, y, z), new THREE.Vector3(0, 1, 0))); s.add(g, WOOD, (x + last[0]) / 2, (y + last[1]) / 2 + 0.86, (z + last[2]) / 2); }
        last = [x, y, z]; }
      const [x, z] = at(0, u * 1.5); s.add(box(0.14, 0.26, b.half * 2), WOOD_DARK, x, (b.y0 + b.y1) / 2 + 0.02, z, 0, -b.hd);
    }
  }
  // White stakes mark out of bounds.
  CARDS.forEach((h, i) => { for (let a = 10; a < h.length; a += 24) for (const side of [-1, 1]) { const p = onHole(i, a, side * 41.6); if (Math.abs(edgeOf(p.x, p.d) + 0.4) < 0.3 && surfaceAt(p.x, -p.d) !== 'water') s.add(box(0.06, 1, 0.06), [0.86, 0.86, 0.84], p.x, groundHeight(p.x, -p.d) + 0.4, -p.d); } });
  clubhouse(s);
  const solids = new THREE.Mesh(s.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, envMapIntensity: 0.55, side: THREE.DoubleSide })); solids.castShadow = solids.receiveShadow = true; group.add(solids);
  const far = islands(); far.position.y = SEA - SEA_LEVEL; group.add(far);
  return { group, flags };
}

/** The nine holes and the country round them. */
export async function buildCourse(renderer: THREE.WebGLRenderer, q: Quality, kit: { sky: { cube: THREE.CubeTexture }; grass: { map: THREE.Texture; mean: THREE.Color }; noise: THREE.Texture }, time: { value: number }, progress: (f: number, label: string) => void): Promise<CourseScene> {
  const pause = () => new Promise<void>((r) => setTimeout(r, 0)), group = new THREE.Group(), shadow: TreeShadow = { texture: { value: null }, matrix: { value: new THREE.Matrix4() } };
  progress(0.25, 'Mowing nine fairways'); await pause();
  const maps = await courseMaps(q.level === 'low' ? 1.8 : 1.25, async (f) => { progress(0.25 + f * 0.4, 'Mowing nine fairways'); await pause(); });
  const land = new Land(q, turf(kit.grass, kit.noise, shadow, maps)); group.add(land.group);
  progress(0.68, 'Growing the rainforest'); await pause();
  const beds = new Map<string, [number, number, number][]>(), forest = plants(q, time, beds); group.add(forest.group);
  progress(0.8, 'Letting the sun through'); await pause();
  const all = forest.everything(); bakeTreeShadow(renderer, all, q.treeShadow * 2, shadow, { x: [AREA.x0, AREA.x1], y: [0, 60], z: [-AREA.d1, -AREA.d0] }); all.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); });
  progress(0.88, 'Filling the lakes'); await pause();
  const p = props(); group.add(p.group, buildPools(kit.noise, kit.sky.cube, time), buildSea(kit.noise, kit.sky.cube, time, SEA, (x, z) => Math.max(-x - 250, -z - 960, z - 800) / 420));
  return {
    group, flags: p.flags,
    update(cam) { land.update(cam, 4); forest.update(cam); },
    drone(cam, budget) { if (cam) land.update(cam, budget); forest.second(cam); },
    bush(x, z) { const i = Math.floor(x / 4), j = Math.floor(z / 4); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (beds.get(`${i + a},${j + b}`)?.some((p) => Math.hypot(p[0] - x, p[1] - z) < p[2] * 0.8 + 0.4)) return true; return false; },
    settle(cam) { for (let i = 0; i < 12; i++) { land.update(cam, 400); if (!land.waiting) break; } forest.update(cam, true); },
  };
}
