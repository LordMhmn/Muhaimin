/** Taking over somebody else's bag: what is in it, what of that the shop has, and what the bag looks like once it is copied. */
import { KINDS, isOwners, makers, modelOf, type Kit } from './gear';
import { clubItem, isFirst, isPrivate, itemOf, needsBag, owns, priceFor } from './shop';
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
