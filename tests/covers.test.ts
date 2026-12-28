import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getClub } from '../shared/clubs';
import { MODELS, modelOf } from '../shared/gear';
import { club3d, headSpace } from '../src/game/ClubModel';
import { collarFor, ironCover, putterCover } from '../src/game/covers';
import { neckOf } from '../src/game/ClubModel';

describe('putter covers', () => {
  const inv = headSpace('PT').clone().invert(), side = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), away = new THREE.Vector3(0.971, 0.113, 0.21).normalize();
  // Inside means a line drawn outwards leaves through the cover an odd number of times.
  const inside = (m: THREE.Mesh, v: THREE.Vector3) => new THREE.Raycaster(v, away).intersectObject(m).length % 2 === 1;
  for (const id of [undefined, 'owner-putter', ...MODELS.filter((m) => m.kind === 'putter').map((m) => m.id)]) it(`hides every part of ${id ?? 'the club putter'}, neck and all`, () => {
    expect(getClub('PT').kind).toBe('putter'); const model = modelOf(id), pad = new THREE.Mesh(putterCover(model, true), side), sleeve = new THREE.Mesh(collarFor(neckOf(model), true), side), g = club3d('PT', model, 'bag'), out: string[] = [], seen = new Set<string>();
    for (const s of ['soft', 'metal', 'gloss'] as const) { const q = g[s]; if (!q) continue; const p = q.clone().applyMatrix4(inv).attributes.position; for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i), k = v.toArray().map((x) => x.toFixed(3)).join(' '); if (v.y > 0.088 || seen.has(k)) continue; seen.add(k); if (!inside(pad, v) && !inside(sleeve, v)) out.push(k); } }
    expect(seen.size).toBeGreaterThan(60); expect(out).toEqual([]);
  });
});
describe('iron covers', () => {
  const side = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), away = new THREE.Vector3(0.113, 0.21, -0.971).normalize();
  for (const id of ['4I', '7I', '9I', 'PW', 'LW'] as const) it(`hide every part of the ${getClub(id).name}, whoever made it`, () => {
    const inv = headSpace(id).clone().invert(), cover = new THREE.Mesh(ironCover(id, false), side), ray = new THREE.Raycaster(); cover.geometry.computeBoundingSphere();
    for (const model of [undefined, ...MODELS.filter((m) => m.kind === getClub(id).kind)]) { const g = club3d(id, model, 'bag'), out: string[] = [], seen = new Set<string>();
      for (const s of ['soft', 'metal', 'gloss'] as const) { const q = g[s]; if (!q) continue; const p = q.clone().applyMatrix4(inv).attributes.position; for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i), k = v.toArray().map((x) => (x * 500).toFixed(0)).join(' '); if (v.y > 0.066 || seen.has(k)) continue; seen.add(k); ray.set(v, away); if (!ray.intersectObject(cover).some((h) => h.distance > 1e-4)) out.push(k); ray.set(v, away.clone().negate()); if (!ray.intersectObject(cover).some((h) => h.distance > 1e-4)) out.push(`back ${k}`); } }
      expect(seen.size).toBeGreaterThan(30); expect(out, model?.id).toEqual([]); }
  }, 30_000);
});
