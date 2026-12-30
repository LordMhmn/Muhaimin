import { useEffect, useState } from 'react';
import { BAG_MAX, BAG_MIN, HOUSE, KINDS, OWNER_MOST, LEAST, USUAL, brandOf, carried, isOwners, modelOf, statsFor, statsOf, type Model, type Stat } from '../../shared/gear';
import { CLUBS, type ClubId } from '../../shared/clubs';
import { distanceOf } from '../../shared/swing';
import { ask } from '../net/account';
import { useStore } from '../store';
import { far, farUnit } from '../units';
import type { Outfit, Profile } from '../../shared/protocol';
import { itemId, itemOf, owns } from '../../shared/shop';
import { PART_COLOURS, isPrinted } from '../../shared/stuff';
import type { Game } from '../game/Game';
import { FACES, HAIRSTYLES, HAIR_COLOURS, SKINS, dressed, randomOutfit } from '../outfits';
import { BagParts, BallTone, Card, Dots, Plain, Sections, Shelves, StatBars, TwoTone, sectionsOf, twoTone, inUse, useOwned, using, wareWith, waresOf, without, type Place } from './Goods';
import { Seg } from './Menu';
import { SavedBags } from './SavedBags';
import { Room, type Group } from './Room';
import { useSnug } from './snug';
import { Shuffle } from './icons';

type Tab = 'face' | 'hair' | 'set' | 'saved' | Place;
/** Tabs with no shelf of things behind them. */ const free = (t: Tab): t is 'face' | 'hair' | 'set' | 'saved' => t === 'face' || t === 'hair' || t === 'set' || t === 'saved';
interface Props { game: Game; p: Profile; set: (p: Profile) => void; shop: (at: Place) => void }
const GOLFER: [Tab, string][] = [['face', 'Face'], ['hair', 'Hair'], ['hat', 'Hat'], ['glasses', 'Glasses'], ['top', 'Top'], ['bottom', 'Bottom'], ['glove', 'Gloves'], ['shoes', 'Shoes']];
const BAG: [Tab, string][] = [['set', 'My 14 clubs'], ['saved', 'Saved bags'], ...KINDS.map(([k, name]): [Tab, string] => [k, name]), ['grip', 'Grips'], ['shaft', 'Shafts'], ['bag', 'Bag'], ['headdriver', 'Driver cover'], ['headwood', 'Wood covers'], ['headhybrid', 'Hybrid covers'], ['headiron', 'Iron covers'], ['headputter', 'Putter cover'], ['ball', 'Ball'], ['tee', 'Tee']];
/** The same in groups, for the rows along the top of a small screen. */
const CASE: Group<Tab>[] = ([['My 14 clubs', ['set']], ['Saved bags', ['saved']], ['Clubs', [...KINDS.map(([k]) => k), 'grip', 'shaft']], ['Bag', ['bag']], ['Covers', ['headdriver', 'headwood', 'headhybrid', 'headiron', 'headputter']], ['Ball and tee', ['ball', 'tee']]] as [string, Tab[]][]).map(([name, l]) => ({ name, kinds: BAG.filter(([k]) => l.includes(k)) }));
const CART: [Tab, string][] = [['paint', 'Paint'], ['roof', 'Roof'], ['seat', 'Seats'], ['rim', 'Rims'], ['tyre', 'Tyres'], ['helm', 'Wheel'], ['glow', 'Underglow'], ['camera', 'Camera'], ['radio', 'Radio'], ['tv', 'TV'], ['cover', 'Cover']];
/** What stands there when nothing of one's own does. Tops, bottoms and shoes always have something. */
const OWN: Partial<Record<Tab, [string, string]>> = { hat: ['No hat', ''], glasses: ['No glasses', ''], glove: ['No glove', ''], bag: ['Club bag', 'Plain black'], headdriver: ['No cover', ''], headwood: ['No covers', ''], headhybrid: ['No covers', ''], headiron: ['No covers', ''], headputter: ['No cover', ''], ball: ['White ball', 'Standard'], grip: ['Black grips', 'Standard'], shaft: ['As made', 'Steel or black'], tee: ['Plain wood', 'Standard'], paint: ['White', 'Standard'], seat: ['Cream seats', 'Standard'], rim: ['Standard rims', 'Silver'], roof: ['Cream roof', 'Standard'], tyre: ['Black tyres', 'Standard'], helm: ['Standard wheel', 'Black'], glow: ['No lights', ''], camera: ['No camera', ''], radio: ['No radio', 'Standard'], tv: ['No TV', 'Standard'], cover: ['No cover', ''] };

/** The wardrobe, the golf bag and the garage: what is owned, used as it is picked. */
function Closet({ game, p, set, shop, title, tabs, first }: Props & { title: string; tabs: [Tab, string][]; first: Tab }) {
  const snug = useSnug(), [tab, setTab] = useState<Tab>(first), [part, setPart] = useState(''), items = useOwned(), o = p.outfit, wear = (c: Partial<Outfit>) => set({ ...p, outfit: dressed({ ...o, ...c }) }), at = tab as Place, golfer = tabs === GOLFER, club = KINDS.find(([k]) => k === tab);
  useEffect(() => { game.showcase(golfer ? null : tabs === CART ? 'cart' : 'bag', at, p); if (golfer) game.closeUp = ['face', 'hair', 'hat', 'glasses'].includes(tab) ? 'face' : tab === 'shoes' ? 'feet' : tab === 'glove' ? 'hands' : null; }, [tab, p]);
  useEffect(() => { game.raise(true); return () => { game.showcase(null); game.closeUp = null; game.raise(false); }; }, [game]);
  const now = free(tab) ? null : inUse(p, at), wares = free(tab) ? [] : waresOf(at, o).map((w) => ({ ...w, colours: w.colours.filter((c) => owns(items, w.id(c))) })).filter((w) => (w.model ? owns(items, w.id(null)) : w.colours.length)), own = OWN[tab], held = club ? modelOf(p.kit?.[club[0]]) : undefined;
  const shuffle = () => {
    const pick = <T,>(l: T[]) => l[Math.floor(Math.random() * l.length)]; let n: Profile = { ...p, outfit: { ...randomOutfit(Math.random, o.figure), ...Object.fromEntries((['top', 'shirt', 'bottom', 'trousers', 'shoes', 'shoeColour', 'shoeTrim'] as const).map((k) => [k, o[k]])), hat: 'none', glasses: 'none', glove: 'none' } as Outfit };
    for (const s of ['top', 'bottom', 'shoes', 'hat', 'glasses', 'glove'] as const) { const all = waresOf(s, o).flatMap((w) => w.colours.map((c) => w.id(c))).filter((id) => owns(items, id)); if (all.length && (['top', 'bottom', 'shoes'].includes(s) || Math.random() < 0.6)) n = using(n, pick(all)); } set({ ...n, outfit: dressed(n.outfit) });
  };
  const sections = free(tab) ? [] : sectionsOf(at, wares), open = sections.some(([n]) => n === part) ? part : '', label = tabs.find(([k]) => k === tab)![1], all = free(tab) ? [] : waresOf(at, o), used = wares.find((w) => wareWith([w], now)), using_ = now ? itemOf(now) : undefined;
  return (
    <Room name={title} groups={snug && tabs === BAG ? CASE : [{ name: title, kinds: tabs }]} at={tab} go={(t) => { setTab(t); setPart(''); }} title={label} bar={wares.length > 6 ? <Sections all={sections} part={open} go={setPart} /> : undefined}
      side={golfer && (tab === 'face' || tab === 'hair') ? <button type="button" className="textlink" onClick={shuffle}><Shuffle />Surprise me</button> : <button type="button" className="textlink" onClick={() => shop(tab === 'set' || tab === 'saved' ? 'driver' : at)}>{label === 'Bag' ? 'Shop for bags' : tab === 'set' || tab === 'saved' ? 'Shop for clubs' : 'Shop for more'}</button>}
      foot={now && using_ ? <>
        <div className="foot-words">{held && <small className="maker">{brandOf(held.brand).name}</small>}<b>{using_.slot === 'grip' || using_.slot === 'shaft' ? `${used?.name} ${using_.slot}s` : using_.name}</b>{held && <p>{brandOf(held.brand).sells}.</p>}</div>
        {used && tab === 'ball' && isPrinted(now) ? <BallTone ware={used} picked={now} pick={(id) => set(using(p, id))} shell={p.stuff?.shell} dip={(id) => { const { shell: _, ...stuff } = p.stuff ?? {}; set({ ...p, stuff: id ? { ...stuff, shell: id } : stuff }); }} /> : used && twoTone(at) ? <TwoTone at={at} o={o} ware={used} picked={now} pick={(id) => set(using(p, id))} dye={wear} /> : used && used.colours.length > 1 && <Dots ware={used} name={tab === 'bag' ? 'Bag' : undefined} picked={now} pick={(id) => set(using(p, id))} />}
        {tab === 'bag' && <BagParts p={p} bag={using_.style} items={items} colours={(s) => PART_COLOURS.filter((c) => owns(items, itemId(s, using_.style, c)))} pick={(id) => set(using(p, id))} made={(s) => set(without(p, s))} />}
        {held && (isOwners(held) ? <Tuner model={held} /> : <StatBars model={held} against={undefined} />)}
      </> : undefined}>
      {tab === 'set' && <Fourteen p={p} set={set} />}
      {tab === 'saved' && <SavedBags game={game} p={p} set={set} />}
      {tab === 'face' && <><Seg label="Golfer" value={o.figure} options={[['male', 'Male'], ['female', 'Female']]} pick={(figure) => wear({ figure })} /><Seg label="Plays" value={p.hand} options={[['right', 'Right-handed'], ['left', 'Left-handed']]} pick={(hand) => set({ ...p, hand })} /><Choices label="Expression" options={FACES} value={o.face} pick={(face) => wear({ face })} /><Colours label="Skin" options={SKINS} value={o.skin} pick={(skin) => wear({ skin })} /></>}
      {tab === 'hair' && <><Choices label="Hairstyle" options={HAIRSTYLES} value={o.hairstyle} pick={(hairstyle) => wear({ hairstyle })} />{o.hairstyle !== 'bald' && <Colours label="Hair colour" options={HAIR_COLOURS} value={o.hair} pick={(hair) => wear({ hair })} />}</>}
      {all.length > 0 && <Shelves all={wares.length > 6 ? sections : []} wares={wares} part={open} first={(own || club) && <Plain game={game} at={at} outfit={o} name={own ? own[0] : `Club ${club![2].toLowerCase()}`} says={own ? own[1] : 'What everybody starts with'} on={now === null} pick={() => set(without(p, at))} />}
        card={(w) => <Card key={tab + w.key} game={game} ware={w} outfit={o} items={items} now={now} picked={now} pick={(id) => set(using(p, id))} />} />}
    </Room>
  );
}
/** Which clubs come along: fourteen at most, as in real golf. */
function Fourteen({ p, set }: { p: Profile; set: (p: Profile) => void }) {
  const owned = useStore((s) => !!s.account?.items?.includes('club:owner-magnet')), mine = carried(p.kit), full = mine.length >= BAG_MAX, few = mine.length <= BAG_MIN, turn = (id: ClubId) => set({ ...p, kit: { ...p.kit, carry: mine.includes(id) ? mine.filter((c) => c !== id) : [...mine, id] } });
  return <>
    <p className="soft" role="status"><b className="count">{mine.length} of {BAG_MAX}</b> {full ? 'The bag is full. Take one out to make room for another.' : `Room for ${BAG_MAX - mine.length} more.`}</p>
    <ul className="fourteen">{CLUBS.map((c) => { const on = mine.includes(c.id), stay = c.id === 'PT', maker = modelOf(p.kit?.[c.kind]); return (
      <li key={c.id}><button type="button" role="switch" aria-checked={on} disabled={stay || (on ? few : full)} onClick={() => turn(c.id)}><b>{c.short}</b><span>{c.name}<small>{maker ? `${brandOf(maker.brand).name} ${maker.name}` : 'Starter set'}</small></span><em>{Math.round(far(distanceOf(c.id, p.kit)))}<small> {farUnit()}</small></em></button></li>); })}</ul>
    {owned && <label className="switch"><input type="checkbox" checked={!!p.kit?.magnet} onChange={(e) => { const { magnet: _, ...kit } = p.kit ?? {}; set({ ...p, kit: e.target.checked ? { ...kit, magnet: true } : kit }); }} /><span>Bring the trick clubs: The Magnet, and a driver, wood, hybrid, iron and wedge like it. They find the hole, or with “Into the hole” off, the perfect spot. Nothing they do counts for coins, records or your handicap</span></label>}
    {mine.join() !== USUAL.join() && <button type="button" className="textlink" onClick={() => { const { carry: _, ...kit } = p.kit ?? {}; set({ ...p, kit }); }}>Back to the usual fourteen</button>}
  </>;
}
/** The owner's own clubs, set as they please. */
function Tuner({ model }: { model: Model }) {
  useStore((s) => s.balance); const now = statsOf(model), [draft, setDraft] = useState<Partial<Record<Stat, number>>>({}), [said, setSaid] = useState<string | null>(null), [busy, setBusy] = useState(false); useEffect(() => { setDraft({}); setSaid(null); }, [model.id]);
  const dirty = Object.entries(draft).some(([k, v]) => now[k as Stat] !== v), save = async () => { setBusy(true); try { await ask('office', { do: 'balance', values: Object.fromEntries(Object.entries(draft).map(([k, v]) => [`stat:${model.id}:${k}`, v])) }); setDraft({}); setSaid('Saved. Your next round uses it.'); } catch (e) { setSaid((e as Error).message); } finally { setBusy(false); } };
  return <div className="tuner">{statsFor(model.kind).map(([k, name, says]) => { const v = draft[k] ?? now[k], to = (n: number) => { setSaid(null); setDraft({ ...draft, [k]: n }); }; return <div key={k} title={says}><span>{name}</span><button type="button" aria-label={`Less ${name.toLowerCase()}`} disabled={v <= LEAST} onClick={() => to(v - 1)}>−</button><b className={v > HOUSE ? '' : 'soft'}>{v}</b><button type="button" aria-label={`More ${name.toLowerCase()}`} disabled={v >= OWNER_MOST} onClick={() => to(v + 1)}>+</button><input type="range" min={LEAST} max={OWNER_MOST} step={1} value={v} aria-label={name} onChange={(e) => to(Number(e.target.value))} /></div>; })}
    <p className="soft">Up to 100. A shot with these clubs, or a trick club, takes that nine off the books: no course record, handicap, goals or prizes, and they stay out of tournaments.</p>
    <button type="button" className="btn primary" disabled={!dirty || busy} onClick={() => void save()}>Save</button>{said && <p className="soft" role="status">{said}</p>}</div>;
}
export const Locker = (q: Props) => <Closet {...q} title="Your golfer" tabs={GOLFER} first="top" />;
export const MyBag = (q: Props) => <Closet {...q} title="Your bag" tabs={BAG} first="set" />;
export const Garage = (q: Props) => <Closet {...q} title="Your cart" tabs={CART} first="paint" />;

function Choices<T extends string>({ label, options, value, pick }: { label: string; options: readonly (readonly [T, string])[]; value: T; pick: (v: T) => void }) {
  return <div className="field"><span>{label}</span><div className="choices" role="radiogroup" aria-label={label}>{options.map(([k, name]) => <button type="button" key={k} role="radio" aria-checked={value === k} onClick={() => pick(k)}>{name}</button>)}</div></div>;
}
function Colours({ label, options, value, pick }: { label: string; options: string[]; value: string; pick: (c: string) => void }) {
  return <div className="field"><span>{label}</span><div className="swatches" role="radiogroup" aria-label={label}>{options.map((c, i) => <button type="button" key={c} role="radio" aria-checked={value.toLowerCase() === c.toLowerCase()} aria-label={`${label} ${i + 1}`} style={{ background: c }} onClick={() => pick(c)} />)}</div></div>;
}
