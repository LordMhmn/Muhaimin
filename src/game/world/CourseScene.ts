import * as THREE from 'three';
import { rng } from '../../../shared/math';
import { BRIDGE_HALF_WIDTH, MARKERS, SEA, type Course } from '../../../shared/layout';
import { HOLE_DEPTH, HOLE_RADIUS } from '../../../shared/physics';
import { SEA_LEVEL } from '../../../shared/range';
import type { Quality } from '../quality';
import { buildBoats } from './Boats';
import { buildClubhouse, housePlants } from './Clubhouse';
import { buildCove } from './CoveHouse';
import { buildPines } from './PineHouse';
import { Land, STEP, areaOf, buildPools, courseMaps } from './CourseLand';
import { Solids, WOOD, WOOD_DARK, box, cyl, islands, type Props } from './Props';
import { LIGHT, SUN } from './Light';
import { Scatter, type Plant, type PlantKind } from './Scatter';
import { turf, type CourseMaps, type TreeShadow } from './Terrain';
import { inSquares, openCell } from './split';
import { rooted } from '../still';
import { FORMS, WOODS, bakeTreeShadow, blobs, broadleaf, foliageMaterial, paddlePlant, palmCrown, shrub as bushShape, solid, treeMaterial } from './Vegetation';
import { buildSea } from './Water';
import { border, thicket } from './Borders';
import { holeSign } from './HoleSigns';
import { TEE_PAINT, teeMarker } from './TeeMarkers';
import { headPlants } from './HeadPlants';
import { pinePlants } from './PinePlants';
import { scoreBoards } from './ScoreBoard';
import { stoneBridge } from './StoneBridge';
import { buildAuld } from './AuldHouse';
import { auldTown } from './AuldTown';
import { bulkheads } from './Bulkheads';
import { buildLagoon } from './LagoonHouse';
import { buildLongleaf } from './LongleafHouse';
import { longleafPlants } from './LongleafPlants';
import { railLine } from './RailLine';
import { buildSteelmoor } from './SteelHouse';
import { steelPlants } from './SteelPlants';
import { lagoonPlants } from './LagoonPlants';
import { burnBridge } from './BurnBridge';
import { linksPlants } from './LinksPlants';
import { potBunkers } from './SodWalls';
import { bayHills, rocks, tide } from './Rocks';

type V = [number, number, number];
/** Metres out to sea, for the colour of the water: pale over the sand, then deep. */
const shelf = (c: Course, x: number, d: number) => Math.max(0, Math.min(c.capeSdf(x, d), Math.max(-x - 250, d - 960, -d - 800)) + 20) * 1.6;
export interface CourseScene extends Props { /** What every patch of ground is, seen from above. */ chart: CourseMaps; /** Follow a new tee time. */ shine(): void; update(cam: THREE.PerspectiveCamera): void; drone(cam: THREE.PerspectiveCamera | null, land: number, light?: boolean): void; settle(cam: THREE.PerspectiveCamera): void; /** Makes the land of a hole ahead of time, up to `ms` at a go; how much of it is done, up to 1. */ stock(hole: number, ms: number): number; /** Put away the water and show only light plants, for a reflection; null puts all back. */ mirrored(cam: THREE.PerspectiveCamera | null): void }

/** A trunk one metre high and one metre across the base; instances stretch and lean it. */
function trunk(sides: number, rings: number, palm: boolean): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(palm ? 0.62 : 0.55, 1, 1, sides, rings, true); g.translate(0, 0.5, 0); g.deleteAttribute('uv');
  const p = g.attributes.position, col = new Float32Array(p.count * 3), c: V = palm ? [0.31, 0.255, 0.19] : [0.21, 0.165, 0.115];
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), ka = Math.atan2(p.getZ(i), p.getX(i)), flare = palm ? 1 + 0.35 * Math.exp(-y * 14) : 1 + 0.9 * Math.exp(-y * 11) * (1 + 0.45 * Math.sin(ka * 4 + 1)), k = (palm ? (Math.round(y * rings) % 2 ? 1.1 : 0.8) : 0.8 + 0.4 * Math.abs(Math.sin(i * 12.9))) * (0.7 + 0.4 * y); col.set([c[0] * k, c[1] * k, c[2] * k], i * 3); if (rings > 1) { p.setX(i, p.getX(i) * flare); p.setZ(i, p.getZ(i) * flare); } }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}

function plants({ TREES, BUSHES, edgeOf, groundHeight, ...course }: Course, q: Quality, time: { value: number }): Scatter {
  const AREA = areaOf({ TREES, BUSHES, edgeOf, groundHeight, ...course });
  const low = q.level === 'low', r = rng(7341), palmMat = foliageMaterial(time, 1.6), bushMat = treeMaterial(time, 0.5, true), treeMat = treeMaterial(time), bark = new THREE.MeshLambertMaterial({ vertexColors: true });
  const tint = (t: number): V => [0.82 + t * 0.42, 0.88 + t * 0.24, 0.8 + t * 0.3];
  const lists: Plant[][] = Array.from({ length: 15 }, () => []), one: V = [1, 1, 1];
  for (const [i, t] of TREES.entries()) {
    const rad = t.r ?? 0.2; lists[t.r ? 0 : 1].push({ x: t.x, y: t.y - 0.3, z: t.z, sx: rad, sy: t.height + 0.3, sz: rad, turn: 0, tint: one, lean: [t.leanX, t.leanZ] });
    const s = t.r ? t.crown! : 0.86 + ((t.spin * 10) % 1) * 0.4, y = t.y + t.height - (t.r ? s * 0.42 : 0.05);
    lists[t.r ? 2 + (t.form ?? 0) : 5 + (i % 2)].push({ x: t.x + t.leanX, y, z: t.z + t.leanZ, sx: s, sy: t.r ? s * 0.84 : s, sz: s, turn: t.spin, tint: tint(r()) });
  }
  // The bushes the ball can meet: where they stand is part of the course, not of the picture.
  const slot = [7, 8, 9, 10, 13, 14];
  for (const b of BUSHES) lists[slot[b.kind]].push({ x: b.x, y: b.y, z: b.z, sx: b.s, sy: b.h, sz: b.s, turn: b.turn, tint: tint(b.tint) });
  { const at = { dome: 7, paddle: 8, red: 9, gold: 10, fern: 13 }; for (const { kind, plant } of housePlants()) lists[at[kind]].push(plant); }
  // The edge of the course is a wall of undergrowth, taller than anybody.
  { const c = { TREES, BUSHES, edgeOf, groundHeight, ...course } as Course; for (const [row, every] of [[1.7, 2.1], [3.8, 2.6]]) thicket(border(c, every, row), 900 + every * 10, (r, k) => { const t = r() + k * 0.35, s = 1.35 + r() * 0.7, big = t > 0.42 && t < 0.72; return { list: lists[t < 0.42 ? 7 : big ? 8 : t < 0.98 ? 13 : t < 1.08 ? 9 : 10], s: big ? s * 1.05 : s, h: big ? s * 1.75 : s * (1.15 + r() * 0.4), out: 0, tint: tint(r()) }; }); }
  // Rainforest closing in beyond the holes: only its roof can ever be seen.
  const want = 5200 * q.canopy;
  for (let i = 0, n = 0; n < want && i < want * 6; i++) {
    const x = AREA.x0 + r() * (AREA.x1 - AREA.x0 + 240), d = AREA.d0 + r() * (AREA.d1 - AREA.d0), e = edgeOf(x, d); if (e < 5 || (e > 90 && r() < 0.75)) continue;
    const y = groundHeight(x, -d); if (y < SEA + 3) continue; const s = 3.4 + r() * 3.4; n++;
    lists[11 + (n % 2)].push({ x, y: y + Math.min(6, 1 + e * 0.12) - s * 0.1, z: -d, sx: s, sy: s * (0.85 + r() * 0.5), sz: s, turn: r() * 6.28, tint: tint(r()) });
  }
  const deep: V = [0.062, 0.135, 0.026], lime: V = [0.15, 0.255, 0.05];
  const near = { low: 26, medium: 38, high: 55 }[q.level];
  const crown = (i: number): PlantKind => ({ near: broadleaf(21 + i, FORMS[i], low ? 190 : 340, low ? 0.34 : 0.28, ...WOODS[i]), far: broadleaf(21 + i, FORMS[i], low ? 40 : 64, 0.56, ...WOODS[i], true), material: treeMat, plants: lists[2 + i], detail: near, reach: 1500, last: { shape: blobs(31 + i, FORMS[i], WOODS[i][0], WOODS[i][1]), beyond: { low: 55, medium: 130, high: 340 }[q.level] } });
  const shrub = (i: number, a: THREE.BufferGeometry, b: THREE.BufferGeometry, c?: [V, V]): PlantKind => ({ near: a, far: b, material: bushMat, plants: lists[7 + i], detail: near * 0.7, reach: { low: 95, medium: 170, high: 260 }[q.level], shades: false, last: c && { shape: blobs(61 + i, 'bush', c[0], c[1]), beyond: { low: 15, medium: 40, high: 120 }[q.level] } });
  const mound = (seed: number, flower?: V): [THREE.BufferGeometry, THREE.BufferGeometry] => [bushShape(seed, flower ? 'flower' : 'dome', low ? 56 : 110, low ? 0.5 : 0.42, deep, lime, flower), bushShape(seed, flower ? 'flower' : 'dome', 24, 0.74, deep, lime, flower)];
  const canopy = (i: number): PlantKind => { const g = broadleaf(41 + i, i ? 'round' : 'spreading', low ? 26 : 44, 0.62, ...WOODS[i * 2], true); return { near: g, far: g, material: treeMat, plants: lists[11 + i], detail: 0, reach: 1800, last: { shape: blobs(41 + i, i ? 'round' : 'spreading', WOODS[i * 2][0], WOODS[i * 2][1]), beyond: { low: 60, medium: 140, high: 340 }[q.level] } }; };
  return new Scatter([
    { near: trunk(8, 6, false), far: trunk(5, 1, false), material: bark, plants: lists[0], detail: near, reach: 700 },
    { near: trunk(8, 14, true), far: trunk(5, 1, true), material: bark, plants: lists[1], detail: near, reach: 700 },
    crown(0), crown(1), crown(2),
    ...[0, 1].map((i): PlantKind => ({ near: low ? palmCrown(20 + i, 15, 11, false) : palmCrown(10 + i, 17, 18, true), far: palmCrown(20 + i, 12, 8, false), material: palmMat, plants: lists[5 + i], detail: near, reach: 1500, last: { shape: palmCrown(20 + i, 9, 4, false), beyond: { low: 60, medium: 110, high: 190 }[q.level] } })),
    shrub(0, ...mound(3), [deep, lime]), shrub(1, solid(paddlePlant(9)), solid(paddlePlant(9))), shrub(2, ...mound(4, [0.72, 0.075, 0.13]), [deep, [0.3, 0.17, 0.07]]), shrub(3, ...mound(5, [0.86, 0.36, 0.05]), [deep, [0.34, 0.24, 0.05]]),
    shrub(6, bushShape(6, 'fern', low ? 14 : 20, 1, [0.07, 0.165, 0.035], [0.17, 0.3, 0.065]), bushShape(6, 'fern', 8, 1.5, [0.07, 0.165, 0.035], [0.17, 0.3, 0.065]), [[0.05, 0.12, 0.026], [0.15, 0.27, 0.055]]),
    shrub(7, bushShape(7, 'grass', low ? 7 : 11, 1, [0.1, 0.18, 0.04], [0.27, 0.34, 0.1]), bushShape(7, 'grass', 4, 1.2, [0.1, 0.18, 0.04], [0.27, 0.34, 0.1])),
    canopy(0), canopy(1),
  ]);
}

function props({ BOARDS, BRIDGES, HOLES, PINS, SIGNS, TEES, edgeOf, groundHeight, onHole, plan, surfaceAt }: Course, fine: boolean): Props {
  const group = new THREE.Group(), s = new Solids(), flags: THREE.Mesh[] = [];
  PINS.forEach((t) => {
    const z = -t.d, y = groundHeight(t.x, z), h = t.stick;
    // Striped stick, standing on the floor of the hole.
    s.add(cyl(0.011, 0.011, HOLE_DEPTH, 8), [0.6, 0.59, 0.55], t.x, y - HOLE_DEPTH / 2, z);
    for (let k = 0; k < 5; k++) s.add(cyl(0.011, 0.011, h / 5, 8), plan.site === 2 ? [0.86, 0.68, 0.1] : plan.site === 3 ? (k ? [0.83, 0.72, 0.14] : [0.1, 0.1, 0.1]) : plan.site === 4 ? [0.87, 0.80, 0.52] : plan.site === 5 ? [0.88, 0.86, 0.78] : plan.site === 6 ? (k % 2 ? [0.86, 0.85, 0.80] : [0.045, 0.045, 0.05]) : k % 2 ? [0.72, 0.09, 0.06] : [0.86, 0.85, 0.8], t.x, y + (k + 0.5) * (h / 5), z);
    const g = new THREE.PlaneGeometry(0.62, 0.42, 10, 1).translate(0.31, 0, 0), f = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: t.color, side: THREE.DoubleSide }));
    f.position.set(t.x, y + h - 0.23, z); f.userData.base = Float32Array.from(g.attributes.position.array); f.userData.width = 0.62; flags.push(f); group.add(f);
  });
  TEES.forEach((t, i) => { for (const side of [-1, 1]) { const x = t.x + Math.cos(t.hd) * side * MARKERS.side + Math.sin(t.hd) * MARKERS.ahead, d = t.d - Math.sin(t.hd) * side * MARKERS.side + Math.cos(t.hd) * MARKERS.ahead; s.add(teeMarker(plan.site, TEE_PAINT[t.tee], i * 2 + (side + 1) / 2), null, x, groundHeight(x, -d), -d, 0, -t.hd); } });
  SIGNS.forEach((p, i) => group.add(holeSign(s, plan.site, HOLES[i], p, groundHeight)));
  scoreBoards(group, s, BOARDS, HOLES, plan.site * 18, groundHeight);
  for (const b of plan.site === 2 ? BRIDGES : []) stoneBridge(s, b, plan.arch!, (x, d) => groundHeight(x, -d));
  if (plan.site === 3) for (const b of BRIDGES) group.add(burnBridge(b, plan.arch!, (x, d) => groundHeight(x, -d), b.foot ?? BRIDGE_HALF_WIDTH, fine));
  for (const b of plan.site === 2 || plan.site === 3 ? [] : BRIDGES.filter((o) => o.half < 20)) {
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
  HOLES.forEach((h, i) => { for (let a = 10; a < h.length; a += 24) for (const side of [-1, 1]) { const p = onHole(i, a, side * ((plan.walk ?? 42) - 0.4)); if (Math.abs(edgeOf(p.x, p.d) + 0.4) < 0.3 && surfaceAt(p.x, -p.d) !== 'water') s.add(box(0.06, 1, 0.06), [0.86, 0.86, 0.84], p.x, groundHeight(p.x, -p.d) + 0.4, -p.d); } });
  const solids = new THREE.Mesh(s.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, envMapIntensity: 0.55, side: THREE.DoubleSide })); solids.castShadow = solids.receiveShadow = true; group.add(inSquares(solids, openCell(plan.site)));
  if (!plan.site) { const far = islands(); far.position.y = SEA - SEA_LEVEL; group.add(far); }
  return { group, flags };
}

/**
 * What is down each hole, seen only from inside: a thin edge of turf, the cut soil painted white as it is for a tournament, the liner, dimmer
 * the deeper it goes, and the floor. The turf above it is cut away. From low down the top two centimetres are all anyone sees, so they carry the look.
 */
export function cups({ PINS, groundHeight }: Pick<Course, 'PINS' | 'groundHeight'>): THREE.Mesh {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [], N = 48, R = HOLE_RADIUS, rings: [number, V][] = [[0.002, [0.12, 0.23, 0.06]], [-0.002, [0.06, 0.11, 0.032]], [-0.003, [0.64, 0.63, 0.59]], [-0.012, [0.47, 0.462, 0.435]], [-0.025, [0.3, 0.294, 0.277]], [-0.0255, [0.13, 0.126, 0.118]], [-0.03, [0.24, 0.236, 0.223]], [-0.07, [0.11, 0.108, 0.103]], [-HOLE_DEPTH, [0.028, 0.028, 0.027]]];
  for (const t of PINS) {
    const from = pos.length / 3;
    for (const [down, c] of rings) for (let k = 0; k <= N; k++) {
      // The side the sun reaches is lighter than the side it comes from. It takes the light as the turf does, by day and by night.
      const a = (k / N) * Math.PI * 2, x = t.x + Math.cos(a) * R, z = -t.d + Math.sin(a) * R, lit = 1 - 0.42 * Math.max(-0.35, Math.cos(a - Math.atan2(SUN.z, SUN.x))); pos.push(x, (down > -0.04 ? groundHeight(x, z) : groundHeight(t.x, -t.d)) + down, z); nor.push(0, 1, 0); col.push(c[0] * lit, c[1] * lit, c[2] * lit);
    }
    for (let r = 0; r < rings.length - 1; r++) for (let k = 0; k < N; k++) { const a = from + r * (N + 1) + k, b = a + 1, c = a + N + 1; idx.push(a, c, b, b, c, c + 1); }
    const mid = pos.length / 3; pos.push(t.x, groundHeight(t.x, -t.d) - HOLE_DEPTH, -t.d); nor.push(0, 1, 0); col.push(0.02, 0.02, 0.019); const low = from + (rings.length - 1) * (N + 1); for (let k = 0; k < N; k++) idx.push(mid, low + k + 1, low + k);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true })); m.name = 'cups'; return m;
}

/** One course, both its nines, and the country round them. */
export async function buildCourse(renderer: THREE.WebGLRenderer, q: Quality, kit: { sky: { cube: THREE.CubeTexture }; grass: { map: THREE.Texture; mean: THREE.Color }; noise: THREE.Texture }, time: { value: number }, progress: (f: number, label: string) => void, course: Course): Promise<CourseScene> {
  const head = course.plan.site === 1, pines = course.plan.site === 2, auld = course.plan.site === 3, lagoon = course.plan.site === 4, sands = course.plan.site === 5, steel = course.plan.site === 6, kind = head ? 'links' : pines ? 'pines' : auld ? 'auld' : lagoon ? 'lagoon' : sands ? 'sands' : steel ? 'steel' : 'hills', AREA = areaOf(course), { PINS } = course;
  const pause = () => new Promise<void>((r) => setTimeout(r, 0)), group = new THREE.Group(), shadow: TreeShadow = { texture: { value: null }, matrix: { value: new THREE.Matrix4() } };
  progress(0.25, 'Mowing eighteen fairways'); await pause();
  const maps = await courseMaps(course, q.level === 'low' ? 1.8 : 1.25, async (f) => { progress(0.25 + f * 0.4, 'Mowing eighteen fairways'); await pause(); });
  const cup = { value: new THREE.Vector3(0, 0, HOLE_RADIUS) }, land = new Land(course, q, turf(kit.grass, kit.noise, shadow, maps, undefined, kind, course.plan.pots ? 'open' : undefined), turf(kit.grass, kit.noise, shadow, maps, cup, kind, course.plan.pots ? 'open' : undefined));
  /** Only the hole nearest the eye is ever close enough to see into. */
  const look = (cam: THREE.Camera) => { let best = Infinity; for (const p of PINS) { const d = (p.x - cam.position.x) ** 2 + (p.d + cam.position.z) ** 2; if (d < best) { best = d; cup.value.x = p.x; cup.value.y = -p.d; } } }; group.add(land.group); if (course.plan.pots) { const pots = potBunkers(course, turf(kit.grass, kit.noise, shadow, maps, undefined, kind, 'lip'), turf(kit.grass, kit.noise, shadow, maps, undefined, kind, 'floor'), q.level === 'low'); rooted(pots); group.add(pots); }
  progress(0.68, head ? 'Bending the cypresses' : pines ? 'Waking the azaleas' : auld ? 'Setting the whins alight' : lagoon ? 'Hanging moss on the oaks' : sands ? 'Raking up the pine straw' : steel ? 'Letting the fescue grow' : 'Growing the rainforest'); await pause();
  const forest = head ? headPlants(course, AREA, q, time) : pines ? pinePlants(course, AREA, q, time) : auld ? linksPlants(course, AREA, q, time) : lagoon ? lagoonPlants(course, AREA, q, time) : sands ? longleafPlants(course, AREA, q, time) : steel ? steelPlants(course, AREA, q, time) : plants(course, q, time); group.add(forest.group);
  progress(0.8, 'Letting the sun through'); await pause();
  const house = head ? buildCove(q.level, course) : pines ? buildPines(q.level, course) : auld ? buildAuld(q.level, course) : lagoon ? buildLagoon(q.level, course) : sands ? buildLongleaf(q.level, course) : steel ? buildSteelmoor(q.level, course) : buildClubhouse(q.level); group.add(house.group); const town = auld ? auldTown(course, q.level) : null; if (town) { rooted(town.group); group.add(town.group); }
  const holes = cups(course), pits = inSquares(holes, openCell(course.plan.site)); group.add(pits);
  const shine = () => { (holes.material as THREE.MeshBasicMaterial).color.setScalar(0.25 + 0.75 * LIGHT.day.value); house.shine(); town?.shine(); const all = forest.everything(); all.add(house.shade); bakeTreeShadow(renderer, all, q.treeShadow * 3, shadow, { x: [AREA.x0, AREA.x1], y: [0, 60], z: [-AREA.d1, -AREA.d0] }); all.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); }); }; shine();
  progress(0.88, head || auld ? 'Letting the tide in' : pines || sands ? 'Filling the ponds' : steel ? 'Coupling up the coal wagons' : 'Filling the lakes'); await pause();
  const low = q.level === 'low', p = props(course, !low), wet = [inSquares(buildPools(course, kit.noise, kit.sky.cube, time), 120), ...(pines || lagoon || sands || steel ? [] : [head ? buildSea(kit.noise, kit.sky.cube, time, SEA, (x, z) => Math.max(0, course.capeSdf(x, -z)) / 260, { x: 3900, z: 260, rings: low ? 70 : 110, seg: low ? 160 : 260, deep: new THREE.Color(0.006, 0.07, 0.15), shallow: new THREE.Color(0.045, 0.27, 0.28) }) : auld ? buildSea(kit.noise, kit.sky.cube, time, SEA, (x, z) => Math.max(0, -course.shoreAt(x, -z)) / 210, { x: -4560, z: -6000, rings: low ? 80 : 120, seg: low ? 180 : 280, deep: new THREE.Color(0.018, 0.062, 0.088), shallow: new THREE.Color(0.115, 0.165, 0.135) }) : buildSea(kit.noise, kit.sky.cube, time, SEA, (x, z) => shelf(course, x, -z) / 420)])]; group.add(p.group, ...wet);
  const boats = course.plan.site ? null : buildBoats(q.level); if (boats) { group.add(boats.group); boats.update(0); } else if (head) group.add(rooted(rocks(course, q.level)), rooted(bayHills())); if (steel) { const rails = railLine(course, low); rooted(rails); group.add(rails); } if (lagoon) { const timber = bulkheads(course, low); rooted(timber); group.add(timber); } for (const o of [land.group, forest.group, pits, p.group, ...wet]) rooted(o);
  let behind = false; const stocked = new Set<number>(); let job: { hole: number; steps: Generator<number>; f: number } | null = null;
  const spare = { low: 2, medium: 3, high: 4 }[q.level];
  return {
    group, chart: maps, shine() { shine(); boats?.shine(); }, flags: [...p.flags, house.flag],
    update(cam) { if (head) tide(time.value, LIGHT.day.value); boats?.update(time.value); look(cam); land.update(cam, spare); behind = land.waiting > 0; forest.update(cam); house.update(cam); town?.update(cam); },
    drone(cam, budget, light) { if (cam) { look(cam); land.update(cam, budget); } forest.second(cam, 'drone', light ? 0.12 : 0.45); if (cam) house.update(cam); },
    mirrored(cam) { forest.second(cam, 'mirror', 0); for (const w of wet) w.visible = !cam; },
    stock(hole, ms) {
      if (stocked.has(hole)) return 1; if (ms < 10 && behind) return job?.f ?? 0; // what can be seen now comes first
      if (job?.hole !== hole) { job = { hole, steps: land.stock(hole), f: 0 }; }
      STEP.ms = ms; const r = job.steps.next(); if (!r.done) return (job.f = Math.min(0.99, r.value)); stocked.add(hole); job = null; return 1;
    },
    settle(cam) { for (let i = 0; i < 12; i++) { land.update(cam, 400); if (!land.waiting) break; } forest.update(cam, true); },
  };
}
