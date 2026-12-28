import { useEffect, useRef, useState } from 'react';
import { BRANDS, KINDS, brandOf, modelOf, type BrandId } from '../../shared/gear';
import type { Profile } from '../../shared/protocol';
import { itemOf, owns, priceOf } from '../../shared/shop';
import type { Game } from '../game/Game';
import { ask } from '../net/account';
import { useStore } from '../store';
import { Card, SOLO, StatBars, colourName, inUse, useOwned, using, waresOf, type Place } from './Goods';
import { coinText } from './Goals';
import { Check, Coin } from './icons';

const AISLES: [string, [Place, string][]][] = [
  ['Clubs', KINDS.map(([k, name]) => [k, name])], ['Bags', [['bag', 'Golf bags']]], ['Balls and tees', [['ball', 'Balls'], ['tee', 'Tees']]],
  ['Clothes', [['hat', 'Headwear'], ['glasses', 'Glasses'], ['top', 'Tops'], ['bottom', 'Bottoms'], ['shoes', 'Footwear'], ['glove', 'Gloves']]], ['Cart', [['paint', 'Colours'], ['seat', 'Seat covers'], ['rim', 'Rims'], ['camera', 'Camera'], ['cover', 'Weather cover']]],
];
const USE: Partial<Record<Place, string>> = { hat: 'Wear it', glasses: 'Wear them', top: 'Wear it', bottom: 'Wear them', shoes: 'Wear them', glove: 'Wear it', bag: 'Use this bag', ball: 'Play this ball', tee: 'Use these', paint: 'Paint the cart', seat: 'Fit them', rim: 'Fit them', camera: 'Fit it', cover: 'Fit it' };

/** Everything on sale, tried on or held up as it is looked at. */
export function Shop({ game, p, set, sign }: { game: Game; p: Profile; set: (p: Profile) => void; sign: () => void }) {
  const me = useStore((s) => s.account), items = useOwned(), [aisle, setAisle] = useState(0), [at, setAt] = useState<Place>('driver'), [brand, setBrand] = useState<BrandId | null>(null), [picked, setPicked] = useState<string | null>(null), [sure, setSure] = useState(false), [busy, setBusy] = useState(false), [said, setSaid] = useState<string | null>(null), list = useRef<HTMLDivElement>(null);
  const club = aisle === 0, now = inUse(p, at), item = itemOf(picked), model = item?.slot === 'club' ? modelOf(item.style) : undefined, mine = !!picked && owns(items, picked), price = item?.price ?? 0, short = price - (me?.coins ?? 0);
  useEffect(() => { game.preview(picked ? using(p, picked) : p); game.showcase(picked ?? null, at, picked ? using(p, picked) : p); }, [picked, at, p]);
  useEffect(() => { game.closeUp = at === 'hat' || at === 'glasses' ? 'face' : at === 'shoes' ? 'feet' : at === 'glove' ? 'hands' : null; }, [at]);
  useEffect(() => { game.raise(true); return () => { game.showcase(null); game.closeUp = null; game.raise(false); }; }, [game]);
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 5000); return () => clearTimeout(t); }, [sure]);
  const go = (a: number, k: Place) => { setAisle(a); setAt(k); setPicked(null); setSaid(null); setSure(false); list.current?.scrollTo(0, 0); }, pick = (id: string) => { setPicked(id); setSure(false); setSaid(null); };
  const buy = async () => {
    if (!picked || busy) return; if (!sure) { setSure(true); return; } setSure(false); setBusy(true); setSaid(null);
    try { const r = await ask('shop', { item: picked }); set(using(p, picked)); setSaid(`${r.said ?? 'It is yours'}.`); } catch (e) { setSaid((e as Error).message); } finally { setBusy(false); }
  };
  const wares = waresOf(at, p.outfit).filter((w) => !club || !brand || w.model!.brand === brand);
  return (
    <div className="menu-card wide shop">
      <header><h2>Shop</h2>{me ? <p className="purse"><Coin />{coinText(me.coins)}</p> : <p className="soft">{SOLO ? 'Everything is unlocked in this preview' : 'Guests can look around'}</p>}</header>
      <nav role="tablist" aria-label="Departments">{AISLES.map(([name, kinds], i) => <button type="button" key={name} role="tab" aria-selected={aisle === i} onClick={() => go(i, kinds[0][0])}>{name}</button>)}</nav>
      {AISLES[aisle][1].length > 1 && <div className="chips" role="radiogroup" aria-label={AISLES[aisle][0]}>{AISLES[aisle][1].map(([k, name]) => <button type="button" key={k} role="radio" aria-checked={at === k} onClick={() => go(aisle, k)}>{name}</button>)}</div>}
      {club && <div className="chips makers" role="radiogroup" aria-label="Brand"><button type="button" role="radio" aria-checked={!brand} onClick={() => setBrand(null)}>All</button>{BRANDS.map((b) => <button type="button" key={b.id} role="radio" aria-checked={brand === b.id} style={{ '--make': b.accent } as React.CSSProperties} onClick={() => setBrand(b.id)}>{b.name}</button>)}</div>}
      <div className="wares" ref={list}>{wares.map((w) => <Card key={at + w.key} game={game} ware={w} outfit={p.outfit} items={items} now={now} picked={picked} pick={pick} price={priceOf} />)}</div>
      <footer className="counter" aria-live="polite">
        {!item ? <p className="soft">{club ? 'Pick a club to see what it is good at, and what it gives up.' : 'Pick something to try it on.'}</p> : <>
          <div className="counter-words"><b>{model ? `${brandOf(model.brand).name} ${item.name}` : item.name}</b><small>{said ?? (model ? `${brandOf(model.brand).sells}. ${model.cut === 'max' ? 'Built to forgive.' : 'Built to shape shots.'}` : item.colour && waresOf(at, p.outfit)[0].colours.length > 1 ? `In ${colourName(item.colour)}. Other colours are sold separately.` : '')}</small></div>
          {model && <StatBars model={model} against={modelOf(p.kit?.[model.kind])} />}
          {mine ? <button type="button" className="btn primary" disabled={now === picked} onClick={() => set(using(p, picked!))}>{now === picked ? <><Check />In use</> : USE[at] ?? 'Put in my bag'}</button>
            : !me ? <button type="button" className="btn primary" onClick={sign}>Sign in to buy</button>
            : <button type="button" className="btn primary" disabled={busy || short > 0} onClick={() => void buy()}>{busy ? 'Buying…' : short > 0 ? `${coinText(short)} coins short` : sure ? 'Yes, buy it' : <><Coin />Buy for {coinText(price)}</>}</button>}
        </>}
      </footer>
    </div>
  );
}
