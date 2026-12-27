import { useEffect, useState } from 'react';
import { CART_COLOURS, type Outfit, type Profile } from '../../shared/protocol';
import { CART_PAINT } from '../game/CartModel';
import type { Game } from '../game/Game';
import { BOTTOMS, FACES, GLASSES, HAIRSTYLES, HAIR_COLOURS, HATS, HAT_COLOURS, PANTS, SHIRTS, SHOES, SHOE_COLOURS, SHOE_STYLES, SKINS, TOPS, dressed, randomOutfit } from '../outfits';
import { Seg } from './Menu';
import { Shuffle } from './icons';

const TABS = [['face', 'Face'], ['hair', 'Hair'], ['hat', 'Hat'], ['glasses', 'Glasses'], ['top', 'Top'], ['bottom', 'Bottom'], ['shoes', 'Shoes'], ['cart', 'Cart']] as const;
type Tab = (typeof TABS)[number][0];
const CLOSE: Tab[] = ['face', 'hair', 'hat', 'glasses'];

/** The wardrobe: everything a member's golfer can wear, tried on as it is picked. */
export function Locker({ game, p, set, done }: { game: Game; p: Profile; set: (p: Profile) => void; done: () => void }) {
  const [tab, setTab] = useState<Tab>('top'), o = p.outfit, wear = (c: Partial<Outfit>) => set({ ...p, outfit: dressed({ ...o, ...c }) });
  useEffect(() => { game.closeUp = CLOSE.includes(tab) ? 'face' : tab === 'shoes' ? 'feet' : null; return () => { game.closeUp = null; }; }, [game, tab]);
  return (
    <div className="menu-card locker">
      <header><h2>Your golfer</h2><button type="button" className="btn" onClick={() => wear(randomOutfit(Math.random, o.figure))}><Shuffle />Surprise me</button></header>
      <nav role="tablist" aria-label="Wardrobe">{TABS.map(([k, name]) => <button type="button" key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{name}</button>)}</nav>
      <div className="locker-body" role="tabpanel" aria-label={TABS.find(([k]) => k === tab)![1]}>
        {tab === 'face' && <><Seg label="Golfer" value={o.figure} options={[['male', 'Male'], ['female', 'Female']]} pick={(figure) => wear({ figure })} /><Choices label="Expression" options={FACES} value={o.face} pick={(face) => wear({ face })} /><Colours label="Skin" options={SKINS} value={o.skin} pick={(skin) => wear({ skin })} /></>}
        {tab === 'hair' && <><Choices label="Hairstyle" options={HAIRSTYLES} value={o.hairstyle} pick={(hairstyle) => wear({ hairstyle })} />{o.hairstyle !== 'bald' && <Colours label="Hair colour" options={HAIR_COLOURS} value={o.hair} pick={(hair) => wear({ hair })} />}</>}
        {tab === 'hat' && <><Choices label="Hat" options={HATS} value={o.hat} pick={(hat) => wear({ hat })} />{o.hat !== 'none' && <Colours label="Hat colour" options={HAT_COLOURS} value={o.cap} pick={(cap) => wear({ cap })} />}</>}
        {tab === 'glasses' && <Choices label="Glasses" options={GLASSES} value={o.glasses} pick={(glasses) => wear({ glasses })} />}
        {tab === 'top' && <><Choices label="Top" options={TOPS} value={o.top} pick={(top) => wear({ top })} /><Colours label="Top colour" options={SHIRTS} value={o.shirt} pick={(shirt) => wear({ shirt })} /></>}
        {tab === 'bottom' && <><Choices label="Bottom" options={BOTTOMS.filter(([k]) => k !== 'skirt' || o.figure === 'female')} value={o.bottom} pick={(bottom) => wear({ bottom })} /><Colours label="Bottom colour" options={PANTS} value={o.trousers} pick={(trousers) => wear({ trousers })} /></>}
        {tab === 'shoes' && <>{SHOE_STYLES.map(([style, kinds]) => <Choices key={style} label={style} options={SHOES.filter(([k]) => (kinds as readonly string[]).includes(k))} value={o.shoes} pick={(shoes) => wear({ shoes })} />)}<Colours label="Shoe colour" options={SHOE_COLOURS} value={o.shoeColour} pick={(shoeColour) => wear({ shoeColour })} /><Colours label="Second colour" options={SHOE_COLOURS} value={o.shoeTrim} pick={(shoeTrim) => wear({ shoeTrim })} /></>}
        {tab === 'cart' && <Colours label="Your golf cart" options={CART_COLOURS.map((c) => CART_PAINT[c])} value={CART_PAINT[p.cartColour]} pick={(c) => set({ ...p, cartColour: CART_COLOURS.find((k) => CART_PAINT[k] === c)! })} />}
      </div>
      <button type="button" className="btn primary big" onClick={done}>Done</button>
    </div>
  );
}
function Choices<T extends string>({ label, options, value, pick }: { label: string; options: readonly (readonly [T, string])[]; value: T; pick: (v: T) => void }) {
  return <div className="field"><span>{label}</span><div className="choices" role="radiogroup" aria-label={label}>{options.map(([k, name]) => <button type="button" key={k} role="radio" aria-checked={value === k} onClick={() => pick(k)}>{name}</button>)}</div></div>;
}
function Colours({ label, options, value, pick }: { label: string; options: string[]; value: string; pick: (c: string) => void }) {
  return <div className="field"><span>{label}</span><div className="swatches" role="radiogroup" aria-label={label}>{options.map((c, i) => <button type="button" key={c} role="radio" aria-checked={value.toLowerCase() === c.toLowerCase()} aria-label={`${label} ${i + 1}`} style={{ background: c }} onClick={() => pick(c)} />)}</div></div>;
}
