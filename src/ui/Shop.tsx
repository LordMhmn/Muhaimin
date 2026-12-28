import { useEffect, useRef, useState } from 'react';
import { BRANDS, KINDS, brandOf, isOwners, modelOf, type BrandId, type Model, type Tier } from '../../shared/gear';
import type { Profile } from '../../shared/protocol';
import { clubItem, itemOf, owns, priceOf } from '../../shared/shop';
import type { Game } from '../game/Game';
import { ask } from '../net/account';
import { useStore } from '../store';
import { Card, Dots, SOLO, StatBars, Versus, inUse, useOwned, using, wareWith, waresOf, type Place } from './Goods';
import { coinText } from './Goals';
import { Room, type Group } from './Room';
import { Check, Coin } from './icons';

const AISLES: Group<Place>[] = [
  { name: 'Clubs', kinds: KINDS.map(([k, name]) => [k, name] as const) }, { name: 'Golf bags', kinds: [['bag', 'Golf bags']] }, { name: 'Balls and tees', kinds: [['ball', 'Balls'], ['tee', 'Tees']] },
  { name: 'Clothes', kinds: [['hat', 'Headwear'], ['glasses', 'Glasses'], ['top', 'Tops'], ['bottom', 'Bottoms'], ['shoes', 'Footwear'], ['glove', 'Gloves']] }, { name: 'Golf cart', kinds: [['paint', 'Colours'], ['seat', 'Seat covers'], ['rim', 'Rims'], ['camera', 'Dash camera'], ['cover', 'Weather cover']] },
];
const TITLES = Object.fromEntries(AISLES.flatMap((a) => a.kinds)) as Record<Place, string>;
const USE: Partial<Record<Place, string>> = { hat: 'Wear it', glasses: 'Wear them', top: 'Wear it', bottom: 'Wear them', shoes: 'Wear them', glove: 'Wear it', bag: 'Use this bag', ball: 'Play this ball', tee: 'Use these', paint: 'Paint the cart', seat: 'Fit them', rim: 'Fit them', camera: 'Fit it', cover: 'Fit it' };

const TIERS: [Tier, string][] = [['value', 'First sets'], ['tour', 'Tour makers'], ['premium', 'Premium']];
/** The most that fit beside one's own. */ const RIVALS = 3;
/** Everything on sale, tried on or held up as it is looked at. */
export function Shop({ game, p, set, sign, first }: { game: Game; p: Profile; set: (p: Profile) => void; sign: () => void; first: Place }) {
  const me = useStore((s) => s.account), items = useOwned(), [at, setAt] = useState<Place>(first), [brand, setBrand] = useState<BrandId | ''>(''), [picked, setPicked] = useState<string>(() => waresOf(first, p.outfit).filter((w) => !isOwners(w.model))[0].id(null)), [versus, setVersus] = useState<Model[] | null>(null), [sure, setSure] = useState(false), [busy, setBusy] = useState(false), [said, setSaid] = useState<string | null>(null), list = useRef<HTMLDivElement>(null);
  const now = inUse(p, at), item = itemOf(picked)!, model = item.slot === 'club' ? modelOf(item.style) : undefined, mine = owns(items, picked), short = item.price - (me?.coins ?? 0), all = waresOf(at, p.outfit).filter((w) => !isOwners(w.model)), ware = wareWith(all, picked);
  useEffect(() => { game.preview(using(p, picked)); game.showcase(picked, at, using(p, picked)); }, [picked, at, p]);
  useEffect(() => { game.closeUp = at === 'hat' || at === 'glasses' ? 'face' : at === 'shoes' ? 'feet' : at === 'glove' ? 'hands' : null; }, [at]);
  useEffect(() => { game.raise(true); return () => { game.showcase(null); game.closeUp = null; game.raise(false); }; }, [game]);
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 5000); return () => clearTimeout(t); }, [sure]);
  useStore((s) => s.balance);
  // Comparing: every club that is tapped takes a column, the oldest giving way.
  const tap = (id: string) => { const m = modelOf(itemOf(id)?.style); pick(id); if (versus && m) setVersus(versus.some((v) => v.id === m.id) ? versus : [...versus, m].slice(-RIVALS)); };
  const pick = (id: string) => { setPicked(id); setSure(false); setSaid(null); }, shelf = (b: BrandId | '') => all.filter((w) => !b || !w.model || w.model.brand === b), go = (k: Place) => { setAt(k); setVersus(null); const l = waresOf(k, p.outfit).filter((w) => !isOwners(w.model)); pick((l.find((w) => w.model && w.model.brand === brand) ?? l[0]).id(null)); list.current?.scrollTo(0, 0); };
  const buy = async () => {
    if (busy) return; if (!sure) { setSure(true); return; } setSure(false); setBusy(true); setSaid(null);
    try { const r = await ask('shop', { item: picked }); set(using(p, picked)); setSaid(`${r.said ?? 'It is yours'}.`); } catch (e) { setSaid((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Room name="Shop" groups={AISLES} at={at} go={go} title={TITLES[at]} scroll={list}
      side={model ? <span className="room-tools"><button type="button" className="chip" aria-pressed={!!versus} onClick={() => setVersus(versus ? null : [model])}>Compare</button><select className="pickone" value={brand} aria-label="Brand" onChange={(e) => { const b = e.target.value as BrandId | ''; setBrand(b); pick(shelf(b)[0].id(null)); list.current?.scrollTo(0, 0); }}><option value="">All brands</option>{TIERS.map(([t, name]) => <optgroup key={t} label={name}>{BRANDS.filter((b) => b.tier === t).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</optgroup>)}</select></span> : <span className="soft">{me ? '' : SOLO ? 'Everything is unlocked in this preview' : 'Sign in to buy'}</span>}
      foot={<>
        <div className="foot-words">{model && <small className="maker">{brandOf(model.brand).name}</small>}<b>{item.name}</b>
          {(said || model) && <p>{said ?? `${brandOf(model!.brand).sells}. ${model!.cut === 'max' ? 'Built to forgive.' : 'Built to shape shots.'}`}</p>}</div>
        {mine ? <button type="button" className={`btn ${now === picked ? '' : 'primary'}`} disabled={now === picked} onClick={() => set(using(p, picked))}>{now === picked ? <><Check />In use</> : USE[at] ?? 'Put in my bag'}</button>
          : !me ? <button type="button" className="btn primary" onClick={sign}>Sign in to buy</button>
          : <button type="button" className="btn primary" disabled={busy || short > 0} onClick={() => void buy()}>{busy ? 'Buying…' : short > 0 ? `${coinText(short)} coins short` : sure ? 'Yes, buy it' : <>Buy<Coin />{coinText(item.price)}</>}</button>}
        {ware && ware.colours.length > 1 && <Dots ware={ware} picked={picked} pick={pick} items={items} />}
        {model && versus && <><Versus mine={modelOf(p.kit?.[model.kind]) ?? null} others={versus} picked={model.id} pick={(m) => pick(clubItem(m.id))} drop={(m) => { const l = versus.filter((v) => v.id !== m.id); setVersus(l.length ? l : null); }} price={(m) => (owns(items, clubItem(m.id)) ? 'Yours' : <><Coin />{coinText(priceOf(clubItem(m.id)))}</>)} />{versus.length < 2 && <p className="soft">Tap more clubs on the shelf to compare them.</p>}</>}
        {model && !versus && <StatBars model={model} against={modelOf(p.kit?.[model.kind])} />}
      </>}>
      <div className="wares">{shelf(brand).map((w) => <Card key={at + w.key} game={game} ware={w} outfit={p.outfit} items={items} now={now} picked={picked} pick={versus ? tap : pick} price={priceOf} />)}</div>
    </Room>
  );
}
