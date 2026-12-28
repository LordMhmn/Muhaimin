/** What the shop, the wardrobe and the bag have in common: pictures of things, their colours, and their stats. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ClubKind } from '../../shared/clubs';
import { MODELS, brandOf, modelOf, statsFor, type Model } from '../../shared/gear';
import type { Outfit, Profile } from '../../shared/protocol';
import { SHELF, clubItem, itemId, itemOf, owns, putOn, takeOff, worn, type Slot, type Wear } from '../../shared/shop';
import { STUFF, type StuffSlot } from '../../shared/stuff';
import { EMBLEM } from '../game/brand';
import type { Game } from '../game/Game';
import { dressed } from '../outfits';
import { useStore } from '../store';
import { Check, Coin } from './icons';
import { coinText } from './Goals';

export const SOLO = import.meta.env.VITE_SOLO === '1';
const ALL = ['*'], NONE: string[] = [];
export const useOwned = (): string[] => { const mine = useStore((s) => s.account?.items); return SOLO ? ALL : mine ?? NONE; };
export type Place = Slot | ClubKind;
const isStuff = (s: string): s is StuffSlot => (STUFF as readonly string[]).includes(s);
const isWear = (s: string): s is Wear => ['hat', 'glasses', 'top', 'bottom', 'shoes', 'glove'].includes(s);
/** What is in use in one place: an item's id, or null for the club's own or nothing at all. */
export const inUse = (p: Profile, at: Place): string | null => (isWear(at) ? worn(p.outfit, at) : isStuff(at) ? p.stuff?.[at] ?? null : p.kit?.[at] ? clubItem(p.kit[at]!) : null);
/** The profile with an item put on, fitted or put in the bag. */
export function using(p: Profile, id: string): Profile {
  const i = itemOf(id); if (!i) return p; if (i.slot === 'club') { const m = modelOf(i.style)!; return { ...p, kit: { ...p.kit, [m.kind]: m.id } }; }
  if (isWear(i.slot)) return { ...p, outfit: dressed({ ...p.outfit, ...putOn(i.slot, i.style, i.colour!), ...(i.slot === 'shoes' && p.outfit.shoeTrim === p.outfit.shoeColour ? { shoeTrim: i.colour! } : {}) }) }; return { ...p, stuff: { ...p.stuff, [i.slot]: id }, ...(i.slot === 'paint' ? { cartColour: 'white' as const } : {}) };
}
/** Back to the club's own, or to nothing. */
export function without(p: Profile, at: Place): Profile {
  if (isWear(at)) return { ...p, outfit: dressed({ ...p.outfit, ...(takeOff(at) ?? {}) }) }; if (isStuff(at)) { const { [at]: _, ...stuff } = p.stuff ?? {}; return { ...p, stuff, ...(at === 'paint' ? { cartColour: 'white' as const } : {}) }; } const { [at as ClubKind]: _, ...kit } = p.kit ?? {}; return { ...p, kit };
}
export interface Ware { key: string; name: string; colours: string[]; id: (colour: string | null) => string; model?: Model }
/** The shelf for one place. Skirts are cut for women only. */
export function waresOf(at: Place, o: Outfit): Ware[] {
  if (!isWear(at) && !isStuff(at)) return MODELS.filter((m) => m.kind === at).map((m) => ({ key: m.id, name: m.name, colours: [], id: () => clubItem(m.id), model: m }));
  return SHELF[at].styles.filter(([k]) => k !== 'skirt' || o.figure === 'female').map(([k, name]) => ({ key: k, name, colours: [...SHELF[at].colours], id: (c) => itemId(at, k, c ?? SHELF[at].colours[0]) }));
}

export function Picture({ game, id, outfit }: { game: Game; id: string; outfit: Outfit }) {
  const ref = useRef<HTMLCanvasElement>(null), { figure, skin, hair, hairstyle } = outfit;
  useEffect(() => game.studio.picture(id, outfit, ref.current!), [game, id, figure, skin, hair, hairstyle]);
  return <canvas ref={ref} aria-hidden="true" />;
}
const COLOUR_NAMES: [string, string][] = [['#ffffff', 'white'], ['#c4c8cc', 'silver'], ['#17181b', 'black'], ['#8b9097', 'grey'], ['#20355e', 'navy'], ['#3a8fe0', 'blue'], ['#7ec3dd', 'light blue'], ['#1f5c46', 'green'], ['#8fe04a', 'light green'], ['#a3262a', 'red'], ['#ff5148', 'bright red'], ['#ff8a2a', 'orange'], ['#f4d23a', 'yellow'], ['#c9a24a', 'gold'], ['#8a5a34', 'brown'], ['#d8b98a', 'sand'], ['#ff6fae', 'pink'], ['#7a4fc0', 'purple'], ['#6d1f33', 'burgundy'], ['#4fb8c4', 'teal'], ['#eeeae0', 'cream']];
/** The nearest everyday name of a colour. */
export function colourName(hex: string): string { const c = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), a = c(hex); return COLOUR_NAMES.map(([h, n]) => { const b = c(h); return [a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0), n] as const; }).sort((x, y) => x[0] - y[0])[0][1]; }
/** An item in words, for a receipt or a gift. */
export function itemText(id: string): string { if (id === '*') return 'Everything in the shop'; const i = itemOf(id); if (!i) return 'Something'; if (i.slot === 'club') { const m = modelOf(i.style)!; return `${brandOf(m.brand).name} ${i.name}`; } return `${i.name}, ${colourName(i.colour!)}`; }

export function Emblem({ model }: { model: Model }) { const b = brandOf(model.brand); return <span className="maker" style={{ color: b.accent }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={EMBLEM[b.id]} /></svg><em className={`mark-${b.id}`}>{b.name}</em></span>; }
/** A card with a picture. Its colours are picked right on it. */
export function Card({ game, ware, outfit, items, now, picked, pick, price, children }: { game: Game; ware: Ware; outfit: Outfit; items: readonly string[]; /** The id in use. */ now: string | null; picked: string | null; pick: (id: string) => void; price?: (id: string) => number; children?: ReactNode }) {
  const first = ware.colours.find((c) => ware.id(c) === picked || ware.id(c) === now) ?? ware.colours[0] ?? null, [colour, setColour] = useState(first), id = ware.id(ware.colours.includes(colour ?? '') ? colour : first), mine = owns(items, id);
  return (
    <div className={`ware${picked === id ? ' picked' : ''}${now === id ? ' now' : ''}`}>
      <button type="button" className="ware-main" aria-pressed={picked === id} aria-label={`${ware.name}${colour ? `, ${colourName(colour)}` : ''}`} onClick={() => pick(id)}>
        <Picture game={game} id={id} outfit={outfit} />
        {ware.model && <Emblem model={ware.model} />}<b>{ware.name}</b>
        {price && <span className="tag">{now === id ? 'In use' : mine ? <><Check />Yours</> : <><Coin />{coinText(price(id))}</>}</span>}{!price && now === id && <span className="tag"><Check />In use</span>}
      </button>
      {ware.colours.length > 1 && <div className="dots" role="radiogroup" aria-label={`${ware.name} colours`}>{ware.colours.map((c) => <button type="button" key={c} role="radio" aria-checked={c === colour} aria-label={colourName(c)} title={colourName(c)} className={owns(items, ware.id(c)) && price ? 'mine' : ''} style={{ background: c }} onClick={() => { setColour(c); pick(ware.id(c)); }} />)}</div>}
      {children}
    </div>
  );
}
/** Bars for what a club is good at, with a notch where the one in the bag stands. */
export function StatBars({ model, against }: { model: Model; against: Model | undefined }) {
  return <dl className="stats">{statsFor(model.kind).map(([k, name, says]) => { const v = model.stats[k], w = against?.stats[k] ?? 5, d = v - w; return (
    <div key={k} title={says}><dt>{name}</dt><dd><span className="bar" role="img" aria-label={`${v} out of 10${d ? `, ${Math.abs(d)} ${d > 0 ? 'more' : 'less'} than yours` : ''}`}><i style={{ width: `${v * 10}%` }} /><u style={{ left: `${w * 10}%` }} /></span><em className={d > 0 ? 'up' : d < 0 ? 'down' : ''}>{d ? `${d > 0 ? '+' : '−'}${Math.abs(d)}` : '·'}</em></dd></div>); })}</dl>;
}
