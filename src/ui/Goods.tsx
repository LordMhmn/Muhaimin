/** What the shop, the wardrobe and the bag have in common: pictures of things, their colours, and their stats. */
import { useEffect, useRef, type ReactNode } from 'react';
import { distanceOf } from '../../shared/swing';
import { far, farUnit } from '../units';
import type { ClubId, ClubKind } from '../../shared/clubs';
import { HOUSE, MODELS, OWNER_MODELS, brandOf, isOwners, modelOf, statsFor, statsOf, type Model } from '../../shared/gear';
import type { Outfit, Profile } from '../../shared/protocol';
import { SHELF, clubItem, itemId, itemOf, owns, putOn, takeOff, worn, type Slot, type Wear } from '../../shared/shop';
import { BAG_PARTS, STUFF, bagOf, makerOf, partsOf, type MakerId, type StuffSlot } from '../../shared/stuff';
import { garment, isSkirt } from '../../shared/wardrobe';
import type { Game } from '../game/Game';
import { dressed } from '../outfits';
import { useStore } from '../store';
import { Check, Coin, None } from './icons';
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
export interface Ware { key: string; name: string; colours: string[]; id: (colour: string | null) => string; model?: Model; /** Whose bag or clothes these are. */ maker?: MakerId }
/** The shelf for one place. Skirts are cut for women only. */
export function waresOf(at: Place, o: Outfit): Ware[] {
  if (!isWear(at) && !isStuff(at)) return [...OWNER_MODELS, ...MODELS].filter((m) => m.kind === at).map((m) => ({ key: m.id, name: m.name, colours: [], id: () => clubItem(m.id), model: m }));
  return SHELF[at].styles.filter(([k]) => at !== 'bottom' || !isSkirt(k) || o.figure === 'female').map(([k, name]) => ({ key: k, name, colours: [...SHELF[at].colours], id: (c) => itemId(at, k, c ?? SHELF[at].colours[0]), maker: at === 'bag' ? bagOf(k)?.brand : at === 'top' || at === 'bottom' || at === 'hat' ? garment(k, at).maker ?? undefined : undefined }));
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
export function itemText(id: string): string { if (id === '*') return 'Everything in the shop'; const i = itemOf(id); if (!i) return 'Something'; if (i.slot === 'club') { const m = modelOf(i.style)!; return `${brandOf(m.brand).name} ${i.name}`; } const what = i.slot === 'panel' ? ' second colour' : i.slot === 'trim' ? ' trim' : i.slot.startsWith('head') ? ` ${i.slot.slice(4)} cover` : ''; return `${i.name}${what}, ${colourName(i.colour!)}`; }

/** The ware an item belongs to. */
export const wareWith = (all: Ware[], id: string | null): Ware | undefined => all.find((w) => (w.colours.length ? w.colours.some((c) => w.id(c) === id) : w.id(null) === id));
/** A bag's other parts, each with colours of its own. `made` leaves a part as its maker does it. */
export function BagParts({ p, bag, colours, pick, made, items }: { p: Profile; /** `malbun-staff` */ bag: string; colours: (slot: 'panel' | 'trim') => readonly string[]; pick: (id: string) => void; made: (slot: 'panel' | 'trim') => void; items: readonly string[] }) {
  return <>{BAG_PARTS.map(([s, name]) => { const q = partsOf(p.stuff?.[s]), on = q?.style === bag ? q.colour : null, all = colours(s); return all.length > 0 && (
    <div key={s} className="dots"><span>{name}<small>{on ? colourName(on) : 'As made'}</small></span><div role="radiogroup" aria-label={name}><button type="button" role="radio" aria-checked={!on} aria-label="As made" title="As made" className="as-made" onClick={() => made(s)} />{all.map((c) => { const id = itemId(s, bag, c), mine = owns(items, id); return <button type="button" key={c} role="radio" aria-checked={c === on} aria-label={`${colourName(c)}${mine ? ', yours' : ''}`} title={colourName(c)} className={mine ? 'mine' : ''} style={{ background: c }} onClick={() => pick(id)} />; })}</div></div>); })}</>;
}
/** Every colour a thing comes in; each is an item of its own. */
export function Dots({ ware, picked, pick, items, name }: { ware: Ware; /** When there are several rows. */ name?: string; picked: string | null; pick: (id: string) => void; /** Marks the ones owned. */ items?: readonly string[] }) {
  const on = ware.colours.find((c) => ware.id(c) === picked);
  return <div className="dots"><span>{name ?? (on ? colourName(on) : 'Colour')}{name && on && <small>{colourName(on)}</small>}</span><div role="radiogroup" aria-label={`${ware.name} colours`}>{ware.colours.map((c) => <button type="button" key={c} role="radio" aria-checked={c === on} aria-label={`${colourName(c)}${items && owns(items, ware.id(c)) ? ', yours' : ''}`} title={colourName(c)} className={items && owns(items, ware.id(c)) ? 'mine' : ''} style={{ background: c }} onClick={() => pick(ware.id(c))} />)}</div></div>;
}
/** One thing on the shelf: its picture, its name and what it costs. */
export function Card({ game, ware, outfit, items, now, picked, pick, price }: { game: Game; ware: Ware; outfit: Outfit; items: readonly string[]; /** The id in use. */ now: string | null; picked: string | null; pick: (id: string) => void; price?: (id: string) => number }) {
  const colour = ware.colours.find((c) => ware.id(c) === picked) ?? ware.colours.find((c) => ware.id(c) === now) ?? ware.colours[0] ?? null, id = ware.id(colour), used = now === id, n = ware.colours.length;
  return (
    <button type="button" className="ware" aria-pressed={picked === id} aria-label={`${ware.model ? `${brandOf(ware.model.brand).name} ` : ''}${ware.name}${colour ? `, ${colourName(colour)}` : ''}`} onClick={() => pick(id)}>
      <span className="snap"><Picture game={game} id={id} outfit={outfit} />{used && <i><Check /></i>}</span>
      {(ware.model || (ware.maker && !ware.name.startsWith(makerOf(ware.maker).name))) && <small className="maker">{ware.model ? brandOf(ware.model.brand).name : makerOf(ware.maker!).name}</small>}<b>{ware.name}</b>
      <span className="ware-more">{price && (used ? 'In use' : owns(items, id) ? 'Yours' : <><Coin />{coinText(price(id))}</>)}{n > 1 && <small>{n} colours</small>}{!price && n <= 1 && used && 'In use'}</span>
    </button>
  );
}
/** What stands there when nothing of one's own does. */
export function Plain({ game, at, name, says, outfit, on, pick }: { game: Game; at: Place; name: string; says: string; outfit: Outfit; on: boolean; pick: () => void }) {
  return <button type="button" className="ware plain" aria-pressed={on} onClick={pick}><span className="snap">{['hat', 'glasses', 'glove', 'camera', 'cover'].includes(at) || at.startsWith('head') ? <None /> : <Picture game={game} id={`own:${at}`} outfit={outfit} />}{on && <i><Check /></i>}</span><b>{name}</b><span className="ware-more"><small>{says}</small></span></button>;
}
/** Bars for what a club is good at, with a notch where the one in the bag stands. */
export function StatBars({ model, against }: { model: Model; against: Model | undefined }) {
  return <dl className="stats">{statsFor(model.kind).map(([k, name, says]) => { const v = statsOf(model)[k], w = against ? statsOf(against)[k] : HOUSE, d = v - w; return (
    <div key={k} title={says}><dt>{name}</dt><dd><span className="bar" role="img" aria-label={`${v} out of ${isOwners(model) ? 15 : 10}${d ? `, ${Math.abs(d)} ${d > 0 ? 'more' : 'less'} than yours` : ''}`}><i style={{ width: `${Math.min(100, v * 10)}%` }} /><u style={{ left: `${Math.min(100, w * 10)}%` }} /></span><em className={d > 0 ? 'up' : d < 0 ? 'down' : ''}>{d ? `${d > 0 ? '+' : '−'}${Math.abs(d)}` : ''}</em></dd></div>); })}</dl>;
}

/** Clubs of one kind side by side, the ones in the bag first. The best of each row stands out. */
export function Versus({ mine, others, drop, pick, picked, price }: { /** Null for the club's own. */ mine: Model | null; others: Model[]; drop: (m: Model) => void; pick: (m: Model) => void; picked: string | null; price: (m: Model) => ReactNode }) {
  const kind = (others[0] ?? mine)?.kind ?? 'driver', id = SAMPLE_OF[kind], all = [mine, ...others.filter((m) => m.id !== mine?.id)], kit = (m: Model | null) => (m ? { [kind]: m.id, tune: { [kind]: statsOf(m) } } : {}), row = (values: number[], text: (n: number) => string) => { const top = Math.max(...values); return values.map((v, i) => <td key={i} className={v === top && values.some((o) => o < top) ? 'best' : ''}>{text(v)}</td>); };
  return (
    <div className="versus"><table><thead><tr><th scope="col"><span className="hide">What</span></th>{all.map((m, i) => <th scope="col" key={m?.id ?? 'own'}>{i ? <button type="button" aria-pressed={picked === m!.id} onClick={() => pick(m!)}><small>{brandOf(m!.brand).name}</small>{m!.name}</button> : <span><small>Yours</small>{m ? m.name : 'Starter set'}</span>}</th>)}</tr></thead>
      <tbody>{statsFor(kind).map(([k, name, says]) => <tr key={k} title={says}><th scope="row">{name}</th>{row(all.map((m) => (m ? statsOf(m)[k] : HOUSE)), String)}</tr>)}
        <tr><th scope="row">{kind === 'putter' ? 'Full roll' : 'Carry'}</th>{row(all.map((m) => Math.round(far(distanceOf(id, kit(m))))), (n) => `${n} ${farUnit()}`)}</tr>
        {others.length > 0 && <tr><th scope="row">Price</th>{all.map((m) => <td key={m?.id ?? 'own'}>{m && m !== mine ? price(m) : 'In use'}</td>)}</tr>}
        {others.length > 0 && <tr><td />{all.map((m, i) => <td key={m?.id ?? 'own'}>{i > 0 && <button type="button" className="textlink" onClick={() => drop(m!)}>Remove</button>}</td>)}</tr>}</tbody></table></div>);
}
const SAMPLE_OF: Record<ClubKind, ClubId> = { driver: 'DR', wood: '3W', hybrid: '4H', iron: '7I', wedge: 'SW', putter: 'PT' };
