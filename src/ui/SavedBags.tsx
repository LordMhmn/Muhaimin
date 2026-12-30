import { useState } from 'react';
import { BAGS_MAX, BAG_NAME, packed, sameBag, unpacked, type SavedBag } from '../../shared/copybag';
import { KINDS, brandOf, carried, modelOf } from '../../shared/gear';
import type { Profile } from '../../shared/protocol';
import type { Game } from '../game/Game';
import { saveBags } from '../net/bags';
import { useStore } from '../store';
import { Picture, useOwned } from './Goods';
import { Check } from './icons';

/** Whose clubs are in it, in a line: the maker of the most first. */
function made(b: SavedBag): string {
  const n = new Map<string, number>(); for (const [k] of KINDS) { const m = modelOf(b.kit[k]), who = m ? brandOf(m.brand).name : 'Starter set'; n.set(who, (n.get(who) ?? 0) + 1); }
  const l = [...n].sort((a, z) => z[1] - a[1]).map(([w]) => w); return l.length > 2 ? `${l.slice(0, 2).join(', ')} and ${l.length - 2} more` : l.join(' and ');
}
/** Whole bags put away under a name: the clubs, which fourteen, the bag, the covers, the balls and the tees. */
export function SavedBags({ game, p, set }: { game: Game; p: Profile; set: (p: Profile) => void }) {
  const bags = useStore((s) => s.bags), items = useOwned(), mine = { kit: p.kit ?? {}, stuff: p.stuff }, now = bags.findIndex((b) => sameBag(b, mine)), full = bags.length >= BAGS_MAX, [name, setName] = useState(''), [edit, setEdit] = useState<{ at: number; name: string } | null>(null), [ask, setAsk] = useState<{ at: number; what: 'over' | 'gone' } | null>(null);
  const next = () => { for (let i = 1; ; i++) if (!bags.some((b) => b.name === `Bag ${i}`)) return `Bag ${i}`; }, put = (l: SavedBag[]) => { saveBags(l); setAsk(null); setEdit(null); }, change = (at: number, b: SavedBag) => put(bags.map((x, i) => (i === at ? b : x)));
  return <div className="saved-bags">
    <form className="save-bag" onSubmit={(e) => { e.preventDefault(); if (full || now >= 0) return; put([...bags, { name: name.trim() || next(), ...packed(mine) }]); setName(''); }}>
      {now >= 0 ? <p className="soft">You are carrying <b>{bags[now].name}</b>. Change anything in your bag and you can save it here as another one.</p> : full ? <p className="soft">All {BAGS_MAX} places are taken. Remove a bag, or save over one of them.</p> : <><label className="field"><span>Save the bag you carry now</span><input value={name} maxLength={BAG_NAME} placeholder={next()} aria-label="Name of the bag" onChange={(e) => setName(e.target.value)} /></label><button type="submit" className="btn primary">Save bag</button></>}
    </form>
    {!bags.length && <p className="soft">A saved bag keeps everything as it is now: the clubs, which fourteen you carry, the bag, its covers, the balls and the tees. Save a few and you change from one to another with a single press.</p>}
    {bags.length > 0 && <ul>{bags.map((b, i) => { const on = i === now, asking = ask?.at === i ? ask.what : null; return <li key={i} className={on ? 'on' : ''}>
      <span className="snap"><Picture game={game} id={b.stuff.bag ?? 'own:bag'} outfit={p.outfit} />{on && <i><Check /></i>}</span>
      <div className="which">{edit?.at === i ? <form onSubmit={(e) => { e.preventDefault(); change(i, { ...b, name: edit.name.trim() || b.name }); }}><input autoFocus value={edit.name} maxLength={BAG_NAME} aria-label="New name" onChange={(e) => setEdit({ at: i, name: e.target.value })} /><button type="submit" className="btn">Done</button></form> : <b>{b.name}</b>}<small>{made(b)}</small><small>{carried(b.kit).length} clubs{b.kit.magnet ? ' and the trick clubs' : ''}</small></div>
      {asking ? <div className="row sure"><span>{asking === 'gone' ? 'Remove this bag from the list?' : 'Replace it with what you carry now?'}</span><button type="button" className="btn primary" onClick={() => (asking === 'gone' ? put(bags.filter((_, k) => k !== i)) : change(i, { name: b.name, ...packed(mine) }))}>{asking === 'gone' ? 'Remove' : 'Replace'}</button><button type="button" className="btn" onClick={() => setAsk(null)}>Keep it</button></div>
        : <div className="row"><button type="button" className={`btn ${on ? '' : 'primary'}`} disabled={on} onClick={() => set({ ...p, ...unpacked(mine, b, items) })}>{on ? 'In use' : 'Use this bag'}</button><span>{now < 0 && <button type="button" className="textlink" onClick={() => setAsk({ at: i, what: 'over' })}>Save over</button>}<button type="button" className="textlink" onClick={() => setEdit({ at: i, name: b.name })}>Rename</button><button type="button" className="textlink" onClick={() => setAsk({ at: i, what: 'gone' })}>Remove</button></span></div>}
    </li>; })}</ul>}
  </div>;
}
