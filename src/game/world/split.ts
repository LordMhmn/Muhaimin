import * as THREE from 'three';

/**
 * Cuts one big shape into squares of ground `cell` metres wide, so only the squares in sight, and only those near enough to throw
 * a crisp shadow, are drawn. Triangles go whole to the square their middle is in; nothing about the picture changes.
 */
export function squares(g: THREE.BufferGeometry, cell: number): THREE.BufferGeometry[] {
  const p = g.attributes.position, index = g.index, n = index ? index.count : p.count, at = (i: number) => (index ? index.getX(i) : i), lists = new Map<string, number[]>();
  for (let i = 0; i < n; i += 3) {
    const a = at(i), b = at(i + 1), c = at(i + 2), key = `${Math.floor((p.getX(a) + p.getX(b) + p.getX(c)) / 3 / cell)},${Math.floor((p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3 / cell)}`;
    const l = lists.get(key); if (l) l.push(a, b, c); else lists.set(key, [a, b, c]);
  }
  const out = [...lists.values()].map((list) => {
    const ids = new Map<number, number>(), idx = list.map((v) => { let k = ids.get(v); if (k === undefined) ids.set(v, k = ids.size); return k; }), part = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(g.attributes)) {
      const from = attr as THREE.BufferAttribute, w = from.itemSize, a = new (from.array.constructor as Float32ArrayConstructor)(ids.size * w);
      for (const [v, k] of ids) for (let e = 0; e < w; e++) a[k * w + e] = from.array[v * w + e];
      part.setAttribute(name, new THREE.BufferAttribute(a, w, from.normalized));
    }
    part.setIndex(idx); part.computeBoundingSphere(); return part;
  });
  g.dispose(); return out;
}
/** How big those squares should be: small where trees and hills keep most of a course out of sight, large on open links, where one look takes in all eighteen holes and small ones would only mean more to draw one by one. */
export const openCell = (site?: number): number => (site === 3 || site === 6 ? 260 : site === 5 ? 240 : site === 4 ? 150 : 60);
/** The same mesh as a group of meshes, one for each square. */
export function inSquares(m: THREE.Mesh, cell: number): THREE.Group {
  const group = new THREE.Group(); group.name = m.name; group.position.copy(m.position);
  for (const g of squares(m.geometry, cell)) { const o = new THREE.Mesh(g, m.material); o.castShadow = m.castShadow; o.receiveShadow = m.receiveShadow; o.renderOrder = m.renderOrder; o.name = m.name; group.add(o); }
  return group;
}
