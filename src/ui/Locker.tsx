import { useEffect, useState } from 'react';
import { KINDS, brandOf, modelOf } from '../../shared/gear';
import type { Outfit, Profile } from '../../shared/protocol';
import { itemOf, owns } from '../../shared/shop';
import type { Game } from '../game/Game';
import { FACES, HAIRSTYLES, HAIR_COLOURS, SHOE_COLOURS, SKINS, dressed, randomOutfit } from '../outfits';
import { Card, Dots, Plain, StatBars, inUse, useOwned, using, wareWith, waresOf, without, type Place } from './Goods';
import { Seg } from './Menu';
import { Room } from './Room';
import { Shuffle } from './icons';

type Tab = 'face' | 'hair' | Place;
interface Props { game: Game; p: Profile; set: (p: Profile) => void; shop: (at: Place) => void }
const GOLFER: [Tab, string][] = [['face', 'Face'], ['hair', 'Hair'], ['hat', 'Hat'], ['glasses', 'Glasses'], ['top', 'Top'], ['bottom', 'Bottom'], ['glove', 'Gloves'], ['shoes', 'Shoes']];
const BAG: [Tab, string][] = [...KINDS.map(([k, name]): [Tab, string] => [k, name]), ['bag', 'Bag'], ['ball', 'Ball'], ['tee', 'Tee']];
const CART: [Tab, string][] = [['paint', 'Colour'], ['seat', 'Seats'], ['rim', 'Rims'], ['camera', 'Camera'], ['cover', 'Cover']];
/** What stands there when nothing of one's own does. Tops, bottoms and shoes always have something. */
const OWN: Partial<Record<Tab, [string, string]>> = { hat: ['No hat', ''], glasses: ['No glasses', ''], glove: ['No glove', ''], bag: ['Club bag', 'Plain black'], ball: ['White ball', 'Standard'], tee: ['Plain wood', 'Standard'], paint: ['White', 'Standard'], seat: ['Cream seats', 'Standard'], rim: ['Standard rims', 'Silver'], camera: ['No camera', ''], cover: ['No cover', ''] };

/** The wardrobe, the golf bag and the garage: what is owned, used as it is picked. */
function Closet({ game, p, set, shop, title, tabs, first }: Props & { title: string; tabs: [Tab, string][]; first: Tab }) {
  const [tab, setTab] = useState<Tab>(first), items = useOwned(), o = p.outfit, wear = (c: Partial<Outfit>) => set({ ...p, outfit: dressed({ ...o, ...c }) }), at = tab as Place, golfer = tabs === GOLFER, club = KINDS.find(([k]) => k === tab);
  useEffect(() => { game.showcase(golfer ? null : tabs === CART ? 'cart' : 'bag', at, p); if (golfer) game.closeUp = ['face', 'hair', 'hat', 'glasses'].includes(tab) ? 'face' : tab === 'shoes' ? 'feet' : tab === 'glove' ? 'hands' : null; }, [tab, p]);
  useEffect(() => { game.raise(true); return () => { game.showcase(null); game.closeUp = null; game.raise(false); }; }, [game]);
  const now = tab === 'face' || tab === 'hair' ? null : inUse(p, at), wares = tab === 'face' || tab === 'hair' ? [] : waresOf(at, o).map((w) => ({ ...w, colours: w.colours.filter((c) => owns(items, w.id(c))) })).filter((w) => (w.model ? owns(items, w.id(null)) : w.colours.length)), own = OWN[tab], held = club ? modelOf(p.kit?.[club[0]]) : undefined;
  const shuffle = () => {
    const pick = <T,>(l: T[]) => l[Math.floor(Math.random() * l.length)]; let n: Profile = { ...p, outfit: { ...randomOutfit(Math.random, o.figure), ...Object.fromEntries((['top', 'shirt', 'bottom', 'trousers', 'shoes', 'shoeColour', 'shoeTrim'] as const).map((k) => [k, o[k]])), hat: 'none', glasses: 'none', glove: 'none' } as Outfit };
    for (const s of ['top', 'bottom', 'shoes', 'hat', 'glasses', 'glove'] as const) { const all = waresOf(s, o).flatMap((w) => w.colours.map((c) => w.id(c))).filter((id) => owns(items, id)); if (all.length && (['top', 'bottom', 'shoes'].includes(s) || Math.random() < 0.6)) n = using(n, pick(all)); } set({ ...n, outfit: dressed(n.outfit) });
  };
  const label = tabs.find(([k]) => k === tab)![1], all = tab === 'face' || tab === 'hair' ? [] : waresOf(at, o), used = wares.find((w) => wareWith([w], now)), using_ = now ? itemOf(now) : undefined;
  return (
    <Room name={title} groups={[{ name: title, kinds: tabs }]} at={tab} go={setTab} title={label}
      side={golfer && (tab === 'face' || tab === 'hair') ? <button type="button" className="textlink" onClick={shuffle}><Shuffle />Surprise me</button> : <button type="button" className="textlink" onClick={() => shop(at)}>{label === 'Bag' ? 'Shop for bags' : 'Shop for more'}</button>}
      foot={now && using_ ? <>
        <div className="foot-words">{held && <small className="maker">{brandOf(held.brand).name}</small>}<b>{using_.name}</b>{held && <p>{brandOf(held.brand).sells}.</p>}</div>
        {used && used.colours.length > 1 && <Dots ware={used} picked={now} pick={(id) => set(using(p, id))} />}
        {tab === 'shoes' && <Colours label="Second colour" options={SHOE_COLOURS} value={o.shoeTrim} pick={(shoeTrim) => wear({ shoeTrim })} />}
        {held && <StatBars model={held} against={undefined} />}
      </> : undefined}>
      {tab === 'face' && <><Seg label="Golfer" value={o.figure} options={[['male', 'Male'], ['female', 'Female']]} pick={(figure) => wear({ figure })} /><Seg label="Plays" value={p.hand} options={[['right', 'Right-handed'], ['left', 'Left-handed']]} pick={(hand) => set({ ...p, hand })} /><Choices label="Expression" options={FACES} value={o.face} pick={(face) => wear({ face })} /><Colours label="Skin" options={SKINS} value={o.skin} pick={(skin) => wear({ skin })} /></>}
      {tab === 'hair' && <><Choices label="Hairstyle" options={HAIRSTYLES} value={o.hairstyle} pick={(hairstyle) => wear({ hairstyle })} />{o.hairstyle !== 'bald' && <Colours label="Hair colour" options={HAIR_COLOURS} value={o.hair} pick={(hair) => wear({ hair })} />}</>}
      {all.length > 0 && <div className="wares">
        {(own || club) && <Plain game={game} at={at} outfit={o} name={own ? own[0] : `Club ${club![2].toLowerCase()}`} says={own ? own[1] : 'Average at everything'} on={now === null} pick={() => set(without(p, at))} />}
        {wares.map((w) => <Card key={tab + w.key} game={game} ware={w} outfit={o} items={items} now={now} picked={now} pick={(id) => set(using(p, id))} />)}
      </div>}
    </Room>
  );
}
export const Locker = (q: Props) => <Closet {...q} title="Your golfer" tabs={GOLFER} first="top" />;
export const MyBag = (q: Props) => <Closet {...q} title="Your bag" tabs={BAG} first="driver" />;
export const Garage = (q: Props) => <Closet {...q} title="Your cart" tabs={CART} first="paint" />;

function Choices<T extends string>({ label, options, value, pick }: { label: string; options: readonly (readonly [T, string])[]; value: T; pick: (v: T) => void }) {
  return <div className="field"><span>{label}</span><div className="choices" role="radiogroup" aria-label={label}>{options.map(([k, name]) => <button type="button" key={k} role="radio" aria-checked={value === k} onClick={() => pick(k)}>{name}</button>)}</div></div>;
}
function Colours({ label, options, value, pick }: { label: string; options: string[]; value: string; pick: (c: string) => void }) {
  return <div className="field"><span>{label}</span><div className="swatches" role="radiogroup" aria-label={label}>{options.map((c, i) => <button type="button" key={c} role="radio" aria-checked={value.toLowerCase() === c.toLowerCase()} aria-label={`${label} ${i + 1}`} style={{ background: c }} onClick={() => pick(c)} />)}</div></div>;
}
