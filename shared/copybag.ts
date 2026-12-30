/** Taking over somebody else's bag: what is in it, what of that the shop has, and what the bag looks like once it is copied. */
import { KINDS, cleanKit, isOwners, makers, modelOf, type Kit } from './gear';
import { cleanStuff, clubItem, isFirst, isPrivate, itemOf, needsBag, owns, priceFor } from './shop';
import type { Stuff, StuffSlot } from './stuff';

/** What belongs to a bag, in the order it is bought: the bag before its panels. */
const PACK = ['bag', 'panel', 'trim', 'headdriver', 'headwood', 'headhybrid', 'headiron', 'headputter', 'grip', 'shaft', 'ball', 'shell', 'tee'] as const satisfies readonly StuffSlot[];
export interface Bagged { id: string; /** `gone`: the shop does not sell it. */ state: 'yours' | 'sale' | 'gone'; price: number }
interface Theirs { kit: Kit; stuff?: Stuff }
/** A kit as others may see it: the owner's trick putter stays a secret. */
export const plainKit = (kit: Kit | undefined): Kit => { const { magnet: _, ...rest } = kit ?? {}; return rest; };
/** Everything in the bag that is not simply what everybody starts with. */
export function bagged(of: Theirs, items: readonly string[]): Bagged[] {
  const ids = [...makers(of.kit).map(clubItem), ...PACK.flatMap((s) => of.stuff?.[s] ?? [])].filter((id) => !isFirst(id)), have = [...items];
  return ids.map((id): Bagged => {
    if (owns(items, id)) return { id, state: 'yours', price: 0 }; if (!itemOf(id) || isPrivate(id)) return { id, state: 'gone', price: 0 };
    if (needsBag(have, id)) return { id, state: 'gone', price: 0 }; const price = priceFor(have, id); have.push(id); return { id, state: 'sale', price };
  });
}
/** My own bag made like theirs, with what I have of it. Where I have not got their thing, mine stays. */
export function copied(mine: Theirs, of: Theirs, items: readonly string[]): { kit: Kit; stuff: Stuff } {
  const kit: Kit = { ...mine.kit }, stuff: Stuff = { ...mine.stuff };
  for (const [k] of KINDS) { const id = of.kit[k]; if (!id) delete kit[k]; else if (modelOf(id) && !(isOwners(modelOf(id)!) && !owns(items, clubItem(id))) && owns(items, clubItem(id))) kit[k] = id; }
  if (of.kit.carry) kit.carry = [...of.kit.carry]; else delete kit.carry;
  for (const s of PACK) { const id = of.stuff?.[s]; if (!id) delete stuff[s]; else if (owns(items, id)) stuff[s] = id; }
  // Panels are cut for one bag and a shell goes under one print: without that they mean nothing.
  const cut = (id?: string) => itemOf(id)?.style; for (const s of ['panel', 'trim'] as const) if (stuff[s] && cut(stuff[s]) !== cut(stuff.bag)) delete stuff[s]; if (stuff.shell && stuff.ball !== of.stuff?.ball) stuff.shell = mine.stuff?.ball === stuff.ball ? mine.stuff?.shell : undefined; if (!stuff.shell) delete stuff.shell;
  return { kit, stuff };
}

/** A bag put away under a name, to be taken out again whole. */
export interface SavedBag { name: string; kit: Kit; stuff: Stuff }
export const BAGS_MAX = 10, BAG_NAME = 22;
export const packed = (mine: Theirs): Omit<SavedBag, 'name'> => ({ kit: cleanKit(mine.kit), stuff: Object.fromEntries(PACK.flatMap((s) => (mine.stuff?.[s] ? [[s, mine.stuff[s]]] : []))) as Stuff });
/** The saved bag in place of the one in use. The cart and the clothes stay. */
export function unpacked(mine: Theirs, bag: SavedBag, items: readonly string[]): { kit: Kit; stuff: Stuff } {
  const n = copied(mine, bag, items); delete n.kit.magnet; if (bag.kit.magnet && mine.kit && items.includes('club:owner-magnet')) n.kit.magnet = true; return n;
}
const flat = (o: object) => Object.entries(o).filter(([, v]) => v !== undefined).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${Array.isArray(v) ? [...v].sort() : v}`).join('|');
export const sameBag = (a: Theirs, b: Theirs): boolean => { const x = packed(a), y = packed(b); return flat(x.kit) === flat(y.kit) && flat(x.stuff) === flat(y.stuff); };
export function cleanBags(v: unknown): SavedBag[] {
  return Array.isArray(v) ? v.slice(0, BAGS_MAX).flatMap((b): SavedBag[] => { if (!b || typeof b !== 'object') return []; const name = typeof b.name === 'string' ? b.name.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, BAG_NAME) : ''; return [{ name: name || 'My bag', ...packed({ kit: cleanKit(b.kit), stuff: cleanStuff(b.stuff) }) }]; }) : [];
}
