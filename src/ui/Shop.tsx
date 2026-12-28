import { useEffect, useRef, useState } from 'react';
import { BRANDS, KINDS, brandOf, isOwners, modelOf, type Model, type Tier } from '../../shared/gear';
import type { Profile } from '../../shared/protocol';
import { clubItem, itemId, itemOf, owns, priceFor, priceOf } from '../../shared/shop';
import { HOUSES, PART_COLOURS, bagOf, makerOf, type MakerId, type Stuff } from '../../shared/stuff';
import type { Game } from '../game/Game';
import { ask } from '../net/account';
import { useStore } from '../store';
import { BagParts, Card, Dots, SOLO, StatBars, Versus, inUse, useOwned, using, wareWith, waresOf, type Place } from './Goods';
import { coinText } from './Goals';
import { Room, type Group } from './Room';
import { Check, Coin } from './icons';

const AISLES: Group<Place>[] = [
  { name: 'Clubs', kinds: KINDS.map(([k, name]) => [k, name] as const) }, { name: 'Golf bags', kinds: [['bag', 'Bags'], ['headdriver', 'Driver covers'], ['headwood', 'Wood covers'], ['headhybrid', 'Hybrid covers'], ['headputter', 'Putter covers']] }, { name: 'Balls and tees', kinds: [['ball', 'Balls'], ['tee', 'Tees']] },
  { name: 'Clothes', kinds: [['hat', 'Headwear'], ['glasses', 'Glasses'], ['top', 'Tops'], ['bottom', 'Bottoms'], ['shoes', 'Footwear'], ['glove', 'Gloves']] }, { name: 'Golf cart', kinds: [['paint', 'Colours'], ['seat', 'Seat covers'], ['rim', 'Rims'], ['camera', 'Dash camera'], ['cover', 'Weather cover']] },
];
const TITLES = Object.fromEntries(AISLES.flatMap((a) => a.kinds)) as Record<Place, string>;
const USE: Partial<Record<Place, string>> = { hat: 'Wear it', glasses: 'Wear them', top: 'Wear it', bottom: 'Wear them', shoes: 'Wear them', glove: 'Wear it', bag: 'Use this bag', headdriver: 'Put it on', headwood: 'Put them on', headhybrid: 'Put them on', headputter: 'Put it on', ball: 'Play this ball', tee: 'Use these', paint: 'Paint the cart', seat: 'Fit them', rim: 'Fit them', camera: 'Fit it', cover: 'Fit it' };

const TIERS: [Tier, string][] = [['value', 'First sets'], ['tour', 'Tour makers'], ['premium', 'Premium']];
/** The most that fit beside one's own. */ const RIVALS = 3;
/** Everything on sale, tried on or held up as it is looked at. */
export function Shop({ game, p, set, sign, first }: { game: Game; p: Profile; set: (p: Profile) => void; sign: () => void; first: Place }) {
  const me = useStore((s) => s.account), items = useOwned(), [at, setAt] = useState<Place>(first), [brand, setBrand] = useState<MakerId | ''>(''), [picked, setPicked] = useState<string>(() => waresOf(first, p.outfit).filter((w) => !isOwners(w.model))[0].id(null)), [versus, setVersus] = useState<Model[] | null>(null), [tried, setTried] = useState<Stuff>({}), [sure, setSure] = useState(false), [busy, setBusy] = useState(false), [said, setSaid] = useState<string | null>(null), list = useRef<HTMLDivElement>(null);
  // Colours for the parts of a bag are looked at on the bag they belong to, all of them together.
  const picking = itemOf(picked)!, bag = at === 'bag' ? picking.style : null, now = inUse(p, picking.slot === 'club' ? at : picking.slot), item = picking, model = item.slot === 'club' ? modelOf(item.style) : undefined, mine = owns(items, picked), cost = priceFor(items, picked), short = cost - (me?.coins ?? 0), all = waresOf(at, p.outfit).filter((w) => !isOwners(w.model)), ware = bag ? all.find((w) => w.key === bag) : wareWith(all, picked), hasBag = !!bag && PART_COLOURS.some((c) => owns(items, itemId('bag', bag, c)));
  // The bag as it would be with everything that is being tried on it.
  const base = (q: Profile): Profile => { if (!bag) return q; const mine = q.stuff?.bag?.startsWith(`bag:${bag}:`) ? q.stuff.bag : itemId('bag', bag, PART_COLOURS.find((c) => owns(items, itemId('bag', bag, c))) ?? PART_COLOURS[0]); return { ...q, stuff: { ...q.stuff, bag: mine } }; }, shown = (): Profile => { const b = base(p); return using(bag ? { ...b, stuff: { ...b.stuff, ...tried } } : b, picked); }, body = tried.bag ?? base(p).stuff?.bag ?? null, view = shown();
  useEffect(() => { game.preview(view); game.showcase(picked, at, view); }, [picked, at, p, tried]);
  useEffect(() => { game.closeUp = at === 'hat' || at === 'glasses' ? 'face' : at === 'shoes' ? 'feet' : at === 'glove' ? 'hands' : null; }, [at]);
  useEffect(() => { game.raise(true); return () => { game.showcase(null); game.closeUp = null; game.raise(false); }; }, [game]);
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 5000); return () => clearTimeout(t); }, [sure]);
  useStore((s) => s.balance);
  // Comparing: every club that is tapped takes a column, the oldest giving way.
  const tap = (id: string) => { const m = modelOf(itemOf(id)?.style); pick(id); if (versus && m) setVersus(versus.some((v) => v.id === m.id) ? versus : [...versus, m].slice(-RIVALS)); };
  const pick = (id: string) => { const i = itemOf(id)!; if (at === 'bag' && i.slot !== 'club') setTried(i.style === bag ? { ...tried, [i.slot]: id } : { [i.slot]: id }); else setTried({}); setPicked(id); setSure(false); setSaid(null); }, shelf = (b: MakerId | '') => all.filter((w) => !b || !(w.model || w.maker) || (w.model?.brand ?? w.maker) === b), go = (k: Place) => { setAt(k); setVersus(null); const l = waresOf(k, p.outfit).filter((w) => !isOwners(w.model)); pick((l.find((w) => (w.model?.brand ?? w.maker) === brand) ?? l[0]).id(null)); list.current?.scrollTo(0, 0); };
  const buy = async () => {
    if (busy) return; if (!sure) { setSure(true); return; } setSure(false); setBusy(true); setSaid(null);
    try { const r = await ask('shop', { item: picked }); set(using(picking.slot === 'panel' || picking.slot === 'trim' ? base(p) : p, picked)); setSaid(`${r.said ?? 'It is yours'}.`); } catch (e) { setSaid((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Room name="Shop" groups={AISLES} at={at} go={go} title={TITLES[at]} scroll={list}
      side={model || ware?.maker ? <span className="room-tools">{model && <button type="button" className="chip" aria-pressed={!!versus} onClick={() => setVersus(versus ? null : [model])}>Compare</button>}<select className="pickone" value={brand} aria-label="Brand" onChange={(e) => { const b = e.target.value as MakerId | ''; setBrand(b); pick(shelf(b)[0].id(null)); list.current?.scrollTo(0, 0); }}><option value="">All brands</option>{TIERS.map(([t, name]) => <optgroup key={t} label={name}>{BRANDS.filter((b) => b.tier === t).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</optgroup>)}{!model && <optgroup label="Fashion houses">{HOUSES.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</optgroup>}</select></span> : <span className="soft">{me ? '' : SOLO ? 'Everything is unlocked in this preview' : 'Sign in to buy'}</span>}
      foot={<>
        <div className="foot-words">{model && <small className="maker">{brandOf(model.brand).name}</small>}{!model && ware?.maker && <small className="maker">{makerOf(ware.maker).name}</small>}<b>{picking.slot === 'panel' ? 'Pattern and pockets' : picking.slot === 'trim' ? 'Trim' : item.name}</b>
          {!said && bag && <p>{hasBag ? 'Every part of it can have a colour of its own.' : makerOf(bagOf(bag)!.brand).motto}</p>}{(said || model) && <p>{said ?? `${brandOf(model!.brand).sells}. ${model!.cut === 'max' ? 'Built to forgive.' : 'Built to shape shots.'}`}</p>}</div>
        {mine ? <button type="button" className={`btn ${now === picked ? '' : 'primary'}`} disabled={now === picked} onClick={() => set(using(picking.slot === 'panel' || picking.slot === 'trim' ? base(p) : p, picked))}>{now === picked ? <><Check />In use</> : picking.slot === 'panel' || picking.slot === 'trim' ? 'Use it' : USE[at] ?? 'Put in my bag'}</button>
          : !me ? <button type="button" className="btn primary" onClick={sign}>Sign in to buy</button>
          : <button type="button" className="btn primary" disabled={busy || short > 0} onClick={() => void buy()}>{busy ? 'Buying…' : short > 0 ? `${coinText(short)} coins short` : sure ? 'Yes, buy it' : <>Buy<Coin />{coinText(cost)}</>}</button>}
        {ware && ware.colours.length > 1 && <Dots ware={ware} name={hasBag ? 'Bag' : undefined} picked={bag ? body : picked} pick={pick} items={items} />}
        {bag && hasBag && <BagParts p={view} bag={bag} items={items} colours={() => PART_COLOURS} pick={pick} made={(s) => { const { [s]: _, ...rest } = tried; setTried(rest); if (picking.slot === s) setPicked(body!); if (p.stuff?.[s]) { const { [s]: _gone, ...stuff } = p.stuff; set({ ...p, stuff }); } }} />}
        {model && versus && <><Versus mine={modelOf(p.kit?.[model.kind]) ?? null} others={versus} picked={model.id} pick={(m) => pick(clubItem(m.id))} drop={(m) => { const l = versus.filter((v) => v.id !== m.id); setVersus(l.length ? l : null); }} price={(m) => (owns(items, clubItem(m.id)) ? 'Yours' : <><Coin />{coinText(priceOf(clubItem(m.id)))}</>)} />{versus.length < 2 && <p className="soft">Tap more clubs on the shelf to compare them.</p>}</>}
        {model && !versus && <StatBars model={model} against={modelOf(p.kit?.[model.kind])} />}
      </>}>
      <div className="wares">{shelf(brand).map((w) => <Card key={at + w.key} game={game} ware={w} outfit={p.outfit} items={items} now={at === 'bag' ? p.stuff?.bag ?? null : now} picked={at === 'bag' && picking.style === w.key ? body : picked} pick={versus ? tap : pick} price={at === 'bag' ? (id) => priceFor(items, id) : priceOf} />)}</div>
    </Room>
  );
}
