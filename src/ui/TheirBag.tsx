import { useState } from 'react';
import { bagged, copied, type Bagged } from '../../shared/copybag';
import type { GolferCard } from '../../shared/golfer';
import { brandOf, modelOf } from '../../shared/gear';
import { itemOf } from '../../shared/shop';
import type { Outfit, Profile } from '../../shared/protocol';
import type { Game } from '../game/Game';
import { ask, keep, lookOf } from '../net/account';
import { getState, persist, setState, useStore } from '../store';
import { starter } from '../outfits';
import { Picture, SOLO, useOwned } from './Goods';
import { coinText } from './Goals';
import { Coin } from './icons';

const KIND: Record<string, string> = { driver: 'Driver', wood: 'Woods', hybrid: 'Hybrids', iron: 'Irons', wedge: 'Wedges', putter: 'Putter', bag: 'Golf bag', panel: 'Bag pattern', trim: 'Bag trim', headdriver: 'Driver cover', headwood: 'Wood covers', headhybrid: 'Hybrid covers', headiron: 'Iron covers', headputter: 'Putter cover', grip: 'Grips', shaft: 'Shafts', ball: 'Ball', shell: 'Ball colour', tee: 'Tees' };
const nameOf = (id: string): [string, string] => { const i = itemOf(id), m = i?.slot === 'club' ? modelOf(i.style) : undefined; return m ? [KIND[m.kind], `${brandOf(m.brand).name} ${m.name}`] : i ? [KIND[i.slot] ?? '', i.name] : ['Item', 'Something of their own']; };
/** The shop has no picture of a pattern or a trim by itself. */
const pictured = (id: string) => !/^(panel|trim|shell|grip|shaft):/.test(id) && itemOf(id) !== null;

/** What somebody carries, and a way to carry the same. */
export function TheirBag({ game, g, mine }: { game: Game; g: GolferCard; /** It is the player's own. */ mine?: boolean }) {
  const items = useOwned(), me = useStore((s) => s.account), profile = useStore((s) => s.profile), playing = useStore((s) => s.screen === 'playing'), [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [said, setSaid] = useState<string | null>(null);
  const l = bagged(g, items), cost = l.reduce((n, b) => n + b.price, 0), sale = l.filter((b) => b.state === 'sale'), gone = l.filter((b) => b.state === 'gone'), purse = me?.coins ?? 0, look = g.outfit ?? starter('male', '#e8b48c') as Outfit;
  const wear = (have: readonly string[]) => {
    const p = getState().nextProfile ?? profile, n: Profile = { ...p, ...copied({ kit: p.kit ?? {}, stuff: p.stuff }, g, have) };
    // Clubs are not swapped in the middle of a round.
    if (playing) setState({ nextProfile: n }); else { setState({ profile: n }); game.preview(n); } persist('palmera.profile', n); keep({ look: lookOf(n) });
    setSaid(`${gone.length ? 'Copied, all but what the shop does not have' : 'Copied'}. ${playing ? 'You carry it from your next round.' : 'It is in your bag now.'}`); setOpen(false);
  };
  const buy = async () => { setBusy(true); setSaid(null); const have = [...items]; try { for (const b of sale) { await ask('shop', { item: b.id }); have.push(b.id); } wear(have); } catch (e) { setSaid((e as Error).message); if (have.length > items.length) wear(have); } finally { setBusy(false); } };
  const state = (b: Bagged) => (b.state === 'yours' ? <span className="has">You have it</span> : b.state === 'gone' ? <span className="none">Unavailable</span> : <span className="cost"><Coin />{coinText(b.price)}</span>);
  return <section className="their-bag"><header><h3>In the bag</h3>{!mine && l.length > 0 && (me || SOLO) && !open && <button type="button" className="btn" onClick={() => { setSaid(null); setOpen(true); }}>Copy this bag</button>}</header>
    {l.length ? <ul className={open ? 'pricing' : ''}>{l.map((b) => { const [kind, name] = nameOf(b.id); return <li key={b.id} className={open ? `is-${b.state}` : ''}><span className="snap">{pictured(b.id) ? <Picture game={game} id={b.id} outfit={look} /> : <i className="dye" style={{ background: itemOf(b.id)?.colour ?? 'transparent' }} />}</span><span className="which"><small>{kind}</small><b>{name}</b>{open && state(b)}</span></li>; })}</ul> : <p className="soft">The club’s starter set, and the plain club bag.</p>}
    {open && <div className="copy-foot"><p>{sale.length ? <>{sale.length === 1 ? 'One thing' : `${sale.length} things`} to buy, <b>{coinText(cost)}</b> coins in all. You have {coinText(purse)}.</> : 'You have everything the shop could sell you for this bag.'}{gone.length > 0 && ` ${gone.length === 1 ? 'One is' : `${gone.length} are`} unavailable in the shop, so yours stays there.`}</p>
      <div className="row">{sale.length > 0 && <button type="button" className="btn primary" disabled={busy || cost > purse} onClick={() => void buy()}>{busy ? 'Buying…' : cost > purse ? `${coinText(cost - purse)} coins short` : `Buy and copy for ${coinText(cost)}`}</button>}<button type="button" className={`btn ${sale.length ? '' : 'primary'}`} disabled={busy} onClick={() => wear(items)}>{sale.length ? 'Copy only what I have' : 'Copy it'}</button><button type="button" className="btn" disabled={busy} onClick={() => setOpen(false)}>Cancel</button></div></div>}
    {said && <p className="said" role="status">{said}</p>}{!mine && !me && !SOLO && l.length > 0 && <p className="soft">Sign in to copy it.</p>}
  </section>;
}
