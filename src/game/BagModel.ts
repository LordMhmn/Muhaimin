/** Golf bags: the barrel with its maker's pattern, and in it the very clubs its owner plays with. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CLUBS } from '../../shared/clubs';
import { KINDS, carried, modelOf, type BrandId, type Kit } from '../../shared/gear';
import { HEAD_SLOTS, bagOf, makerOf, paintOf, partsOf, type Paint as ClubPaint, type Stuff } from '../../shared/stuff';
import { CLUB_MATERIALS, club3d, headSpace } from './ClubModel';
import { CLUB, SHAPES, beltOf, bodyOf, cloth, fittings, keep, type Colours } from './bags';
import { badges } from './brand';
import { headcover, putterSleeve, type Cover } from './covers';



// ---------------------------------------------------------------- the clubs in it
interface Sorts { soft: THREE.BufferGeometry; metal: THREE.BufferGeometry; gloss: THREE.BufferGeometry | null; /** The lettering, by whose it is. */ badge: [BrandId, THREE.BufferGeometry][]; /** Headcovers, and where each goes. */ covers: [Cover, THREE.Matrix4][] }
/** In the bag a blade hangs upside down, so its cover is sewn to be read that way. */ const TURNED = new THREE.Matrix4().makeTranslation(0.03, 0.0135, 0).multiply(new THREE.Matrix4().makeRotationZ(Math.PI)).multiply(new THREE.Matrix4().makeTranslation(-0.03, -0.0135, 0));
const sets = new Map<string, Sorts>();
/** Longest at the back, as a caddie packs them: woods, then irons, then wedges and the putter to the front. */
const STAND: Record<string, [x: number, z: number, turn: number]> = { DR: [-0.062, -0.085, 2.5], '3W': [0.012, -0.1, 1.45], '5W': [0.076, -0.066, 0.7], '4H': [-0.092, -0.02, 2.95], '4I': [-0.032, -0.026, 1.9], '5I': [0.032, -0.022, 1.2], '6I': [0.092, -0.004, 0.25], '7I': [-0.074, 0.038, 3.4], '8I': [-0.014, 0.036, -1.9], '9I': [0.05, 0.046, -0.5], PW: [-0.04, 0.09, 4.1], GW: [-0.092, 0.07, 3.7], SW: [0.026, 0.096, -1.2], LW: [-0.004, 0.066, 1.7], '7W': [0.044, -0.082, 1.1], '3H': [-0.066, -0.052, 2.7], '5H': [-0.062, 0.006, 2.2], PT: [0.09, 0.076, -0.35] };
/** Covers take more room than bare heads. */
const COVERED: Record<string, [number, number]> = { DR: [-0.066, -0.094], '3W': [0.036, -0.108], '5W': [0.1, -0.052], '7W': [0.052, -0.052], '3H': [-0.11, -0.03], '4H': [-0.112, -0.01], '5H': [-0.1, 0.04], PT: [0.096, 0.062] };
type Heads = Partial<Record<keyof typeof HEAD_SLOTS, string>>;
function clubsIn(kit: Kit, rim: number, wide: number, fine: boolean, heads: Heads, paint?: ClubPaint): Sorts {
  const key = `${JSON.stringify([KINDS.map(([k]) => kit[k] ?? ''), carried(kit), heads, paint])}${rim}${wide}${fine}`, had = sets.get(key); if (had) return had; const all: Record<'soft' | 'metal' | 'gloss' | 'badge', THREE.BufferGeometry[]> = { soft: [], metal: [], gloss: [], badge: [] }, marks = new Map<BrandId, THREE.BufferGeometry[]>(), own = carried(kit), on: Sorts['covers'] = [];
  for (const c of CLUBS) {
    if (!own.includes(c.id)) continue; const model = modelOf(kit[c.kind]), [x, z, turn] = STAND[c.id], g = club3d(c.id, model, fine ? 'show' : 'bag', paint), up = rim + 0.1 + (c.length - 0.9) * 0.72, k = wide / 0.14;
    // Upside down, leaning out a little, its head just over the rim.
    const cover = partsOf(heads[c.kind as keyof Heads]); if (cover && c.kind !== 'putter') {
      const n = own.filter((o) => CLUBS.find((q) => q.id === o)!.kind === c.kind).indexOf(c.id), [cx, cz] = COVERED[c.id] ?? [x, z], y = up + (c.kind === 'driver' ? 0.05 : -n * 0.05 - (c.kind === 'hybrid' ? 0.045 : 0)), kind = c.kind as 'driver';
      on.push([headcover(kind, cover.style, cover.colour, y - rim + 0.03, fine), new THREE.Matrix4().makeTranslation(cx * k, y, cz * k).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(cz * 0.8, cx * 3.2, -cx * 1.6, 'YXZ')))]); continue;
    }
    const m = new THREE.Matrix4().makeTranslation(x * k, up, z * k).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(z * 0.9, 0, -x * 0.9))).multiply(new THREE.Matrix4().makeRotationY(turn)).multiply(new THREE.Matrix4().makeRotationX(Math.PI)).multiply(new THREE.Matrix4().makeTranslation(0, c.length, 0));
    if (cover) on.push([putterSleeve(cover.style, cover.colour, model, fine), m.clone().multiply(headSpace(c.id)).multiply(model?.cut === 'max' ? new THREE.Matrix4() : TURNED)]);
    for (const s of ['soft', 'metal', 'gloss', 'badge'] as const) { const q = g[s]; if (!q) continue; const p = q.clone().applyMatrix4(m); all[s].push(p); if (s === 'badge') marks.set(model!.brand, [...(marks.get(model!.brand) ?? []), p]); }
  }
  const join = (l: THREE.BufferGeometry[]) => (l.length ? mergeGeometries(l) : null), out = { soft: join(all.soft)!, metal: join(all.metal)!, gloss: join(all.gloss), badge: [...marks].map(([b, l]): [BrandId, THREE.BufferGeometry] => [b, mergeGeometries(l)]), covers: on }; for (const l of Object.values(all)) for (const g of l) g.dispose(); keep(sets, key, out, (o) => { for (const g of [o.soft, o.metal, o.gloss, ...o.badge.map(([, b]) => b)]) g?.dispose(); }); return out;
}

const softMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, envMapIntensity: 0.65 });

/** Stands on y = 0 with its pockets toward +Z. */
export class BagModel extends THREE.Group {
  private made = '';
  constructor(private shadows: boolean, private fine = false, /** On a cart, held by its belt. */ private belted = false) { super(); }
  /** The bag and its headcovers as the shop knows them; without a bag it is the club's own. */
  pack(stuff: Stuff | undefined, kit: Kit = {}, full = true): void {
    const id = stuff?.bag, style = id?.split(':')[1], part = (s: 'panel' | 'trim') => { const q = partsOf(stuff?.[s]); return q && q.style === style ? q.colour : null; }, heads: Heads = Object.fromEntries(Object.entries(HEAD_SLOTS).flatMap(([k, s]) => (stuff?.[s] ? [[k, stuff[s]]] : [])));
    const key = `${id}${part('panel')}${part('trim')}${JSON.stringify([kit, heads, paintOf(stuff)])}${full}`; if (key === this.made) return; this.made = key; this.clear(); const p = partsOf(id), b = p && bagOf(p.style), cut = b?.cut ?? 'club', brand = b?.brand ?? null, look: Colours = { panel: part('panel'), trim: part('trim') ?? (b ? makerOf(b.brand).accent : CLUB.trim) };
    const put = (geo: THREE.BufferGeometry | null, m: THREE.Material) => { if (!geo) return; const o = new THREE.Mesh(geo, m); o.castShadow = this.shadows && !m.transparent; o.receiveShadow = true; this.add(o); };
    put(bodyOf(cut, brand, this.fine), cloth(b ? id : undefined, look, this.fine)); put(fittings(cut, brand, p?.colour ?? CLUB.base, look, this.fine), softMat); if (this.belted) put(beltOf(cut), softMat); if (!full) return; const c = clubsIn(kit, SHAPES[cut].h, SHAPES[cut].top, this.fine, heads, paintOf(stuff)); for (const [k, at] of c.covers) { const o = new THREE.Mesh(k.geo, k.mat); o.applyMatrix4(at); o.castShadow = this.shadows; o.receiveShadow = true; this.add(o); } put(c.soft, CLUB_MATERIALS.soft); put(c.metal, CLUB_MATERIALS.metal); put(c.gloss, CLUB_MATERIALS.gloss); for (const [who, geo] of c.badge) put(geo, badges(who));
  }
}
