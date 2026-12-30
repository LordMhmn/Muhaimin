/** What the shop, the wardrobe and the bag have in common: pictures of things, their colours, and their stats. */
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { distanceOf } from '../../shared/swing';
import { far, farUnit } from '../units';
import type { ClubId, ClubKind } from '../../shared/clubs';
import { HOUSE, OWNER_MOST, MODELS, OWNER_MODELS, brandOf, isOwners, modelOf, statsFor, statsOf, type Model } from '../../shared/gear';
import type { Outfit, Profile } from '../../shared/protocol';
import { SHELF, TRIM_OF, clubItem, itemId, itemOf, owns, putOn, takeOff, worn, type Slot, type Wear } from '../../shared/shop';
import { BAG_PARTS, ballOf, HEAD_GROUPS, IRON_GROUPS, PUTTER_GROUPS, STUFF, bagOf, makerOf, paintName, partsOf, type MakerId, type StuffSlot } from '../../shared/stuff';
import { GLOVE_COLOURS, HAT_COLOURS, PANTS, SHIRTS, SHOE_COLOURS, SHOE_STYLES, garment, isSkirt } from '../../shared/wardrobe';
import type { Game } from '../game/Game';
import { dressed } from '../outfits';
import { useStore } from '../store';
import { Check, Coin, None, Right } from './icons';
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
  // A second colour goes with the garment it was chosen for, and stays when only the first one changes.
  const part = isWear(i.slot) && i.slot !== 'shoes' && i.slot !== 'glasses' ? TRIM_OF[i.slot] : null, same = isWear(i.slot) && itemOf(worn(p.outfit, i.slot))?.style === i.style;
  if (isWear(i.slot)) return { ...p, outfit: dressed({ ...p.outfit, ...(part && !same ? { [part]: undefined } : {}), ...putOn(i.slot, i.style, i.colour!), ...(i.slot === 'shoes' && p.outfit.shoeTrim === p.outfit.shoeColour ? { shoeTrim: i.colour! } : {}) }) }; 
  // So does the colour of the ball under a print.
  if (i.slot === 'ball') { const { shell, ...stuff } = p.stuff ?? {}; return { ...p, stuff: { ...stuff, ball: id, ...(shell && itemOf(stuff.ball)?.style === i.style ? { shell } : {}) } }; }
  return { ...p, stuff: { ...p.stuff, [i.slot]: id }, ...(i.slot === 'paint' ? { cartColour: 'white' as const } : {}) };
}
/** Back to the club's own, or to nothing. */
export function without(p: Profile, at: Place): Profile {
  if (isWear(at)) return { ...p, outfit: dressed({ ...p.outfit, ...(takeOff(at) ?? {}) }) }; if (isStuff(at)) { const { [at]: _, ...stuff } = p.stuff ?? {}; return { ...p, stuff, ...(at === 'paint' ? { cartColour: 'white' as const } : {}) }; } const { [at as ClubKind]: _, ...kit } = p.kit ?? {}; return { ...p, kit };
}
export interface Ware { key: string; name: string; colours: string[]; id: (colour: string | null) => string; model?: Model; /** Whose bag or clothes these are. */ maker?: MakerId }
/** The shelf for one place. Skirts are cut for women only. */
export function waresOf(at: Place, o: Outfit): Ware[] {
  if (!isWear(at) && !isStuff(at)) return [...OWNER_MODELS, ...MODELS].filter((m) => m.kind === at).map((m) => ({ key: m.id, name: m.name, colours: [], id: () => clubItem(m.id), model: m }));
  if (at === 'grip' || at === 'shaft') return SHELF[at].colours.map((c) => ({ key: c, name: paintName(at, c), colours: [c], id: () => itemId(at, at, c) }));
  return SHELF[at].styles.filter(([k]) => at !== 'bottom' || !isSkirt(k) || o.figure === 'female').map(([k, name]) => ({ key: k, name, colours: SHELF[at].colours.filter((c) => at !== 'ball' || k !== 'ball' || c !== '#ffffff'), id: (c) => itemId(at, k, c ?? SHELF[at].colours[0]), maker: at === 'bag' ? bagOf(k)?.brand : at === 'top' || at === 'bottom' || at === 'hat' ? garment(k, at).maker ?? undefined : undefined }));
}

const CUT_NAMES: Partial<Record<Place, [string, string[]][]>> = {
  top: [['Polos', ['polo']], ['Long-sleeve polos', ['longpolo']], ['T-shirts', ['tee']], ['Long sleeves', ['longtee']], ['Sweaters', ['sweater']], ['Quarter zips', ['zip']], ['Knit vests', ['vest']], ['Mock necks', ['mock']]],
  bottom: [['Trousers', ['trousers', 'skinny', 'baggy']], ['Joggers', ['joggers']], ['Shorts', ['shorts']], ['Skirts', ['skirt']]],
  hat: [['Caps', ['cap', 'club']], ['Rope hats', ['rope']], ['Trucker caps', ['trucker']], ['Visors', ['visor']], ['Bucket hats', ['bucket']], ['Straw hats', ['straw']], ['Beanies', ['beanie']], ['Flat caps', ['flat']]],
  shoes: SHOE_STYLES.map(([n, l]) => [n, [...l]]), glove: [['Left hand', ['left']], ['Right hand', ['right']], ['Both hands', ['both']]], bag: [['Tour bags', ['staff']], ['Stand bags', ['stand']]],
};
/** A shelf by kind of thing: the plain ones and everybody's designs of the same cut together. Empty where there is nothing to divide. */
export function sectionsOf(at: Place, wares: Ware[]): [string, Ware[]][] {
  const heads = at === 'headputter' ? PUTTER_GROUPS : at === 'headiron' ? IRON_GROUPS : at.startsWith('head') ? HEAD_GROUPS : null, groups: [string, string[]][] = heads ? heads.map(([n, l]) => [n, l.map(([k]) => k)]) : CUT_NAMES[at] ?? [], kind = (w: Ware) => (at === 'top' || at === 'bottom' || at === 'hat' ? garment(w.key, at).cut : at === 'glove' ? w.key.split('.')[0] : at === 'bag' ? w.key.split('-')[1] : w.key);
  return groups.map(([n, l]): [string, Ware[]] => [n, wares.filter((w) => l.includes(kind(w))).sort((a, b) => (at === 'top' || at === 'bottom' || at === 'hat' ? l.indexOf(kind(a)) - l.indexOf(kind(b)) : 0))]).filter(([, l]) => l.length);
}
/** The sections of a shelf in a row, to go straight to one. The row slides: by hand, with the wheel, or with the arrows at its ends. */
export function Sections({ all, part, go }: { all: [string, Ware[]][]; part: string; go: (part: string) => void }) {
  const row = useRef<HTMLDivElement>(null), [ends, setEnds] = useState([false, false]), look = () => { const r = row.current; if (r) setEnds((e) => { const n = [r.scrollLeft > 4, r.scrollLeft < r.scrollWidth - r.clientWidth - 4]; return n[0] === e[0] && n[1] === e[1] ? e : n; }); }, names = all.map(([n]) => n).join();
  useEffect(() => { const r = row.current; if (!r) return; r.scrollLeft = 0; look(); const o = new ResizeObserver(look), wheel = (e: WheelEvent) => { if (r.scrollWidth <= r.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; e.preventDefault(); r.scrollLeft += e.deltaY; }; o.observe(r); r.addEventListener('wheel', wheel, { passive: false }); return () => { o.disconnect(); r.removeEventListener('wheel', wheel); }; }, [names]);
  if (all.length < 2) return null; const slide = (k: number) => row.current?.scrollBy({ left: k * row.current.clientWidth * 0.7, behavior: 'smooth' });
  return <div className={`section-row${ends[0] ? ' more-left' : ''}${ends[1] ? ' more-right' : ''}`}><div ref={row} className="sections" role="radiogroup" aria-label="Section" onScroll={look}><button type="button" role="radio" aria-checked={!part} onClick={() => go('')}>All</button>{all.map(([n, l]) => <button type="button" key={n} role="radio" aria-checked={part === n} onClick={(e) => { e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); go(n); }}>{n}<small>{l.length}</small></button>)}</div>
    {ends[0] && <button type="button" className="slide left" aria-label="Earlier sections" onClick={() => slide(-1)}><Right /></button>}{ends[1] && <button type="button" className="slide right" aria-label="More sections" onClick={() => slide(1)}><Right /></button>}</div>;
}
/** The shelf itself, under a heading for each section; a few things of many kinds stand together without. `first` stands before everything. */
export function Shelves({ all, wares, part, first, card }: { all: [string, Ware[]][]; wares: Ware[]; part: string; first?: ReactNode; card: (w: Ware) => ReactNode }) {
  if (all.length < 2) return <div className="wares">{first}{wares.map(card)}</div>; const shown = all.filter(([n]) => !part || n === part);
  if (part || wares.length / all.length < 4) return <div className="wares">{!part && first}{shown.flatMap(([, l]) => l).map(card)}</div>;
  return <>{first && <div className="wares">{first}</div>}{shown.map(([n, l]) => <Fragment key={n}><h3 className="shelf">{n}</h3><div className="wares">{l.map(card)}</div></Fragment>)}</>;
}
const TRIM_COLOURS = { hat: HAT_COLOURS, top: SHIRTS, bottom: PANTS, glove: GLOVE_COLOURS, shoes: SHOE_COLOURS };
/** Both colours of what is worn there, one palette at a time. The second is that of collars, cuffs, stripes and prints, and costs nothing. */
export function TwoTone({ at, o, ware, picked, pick, dye, items }: { at: Place; o: Outfit; ware: Ware; picked: string | null; pick: (id: string) => void; dye: (c: Partial<Outfit>) => void; items?: readonly string[] }) {
  const [second, setSecond] = useState(false), k = TRIM_OF[at as keyof typeof TRIM_OF], main = ware.colours.find((c) => ware.id(c) === picked), on = o[k], options = second ? TRIM_COLOURS[at as keyof typeof TRIM_COLOURS] : ware.colours, chosen = second ? on : main;
  return <div className="dots two"><div className="which" role="radiogroup" aria-label="Which colour">{([[false, 'Main', main], [true, 'Second', on]] as const).map(([v, name, c]) => <button type="button" key={name} role="radio" aria-checked={second === v} onClick={() => setSecond(v)}><i className={c ? '' : 'as-made'} style={{ background: c }} /><span>{name}<small>{c ? colourName(c) : 'As made'}</small></span></button>)}</div>
    <div role="radiogroup" aria-label={second ? 'Second colour' : `${ware.name} colours`}>{second && at !== 'shoes' && <button type="button" role="radio" aria-checked={!on} aria-label="As made" title="As made" className="as-made" onClick={() => dye({ [k]: undefined })} />}{options.map((c) => { const mine = !second && !!items && owns(items, ware.id(c)); return <button type="button" key={c} role="radio" aria-checked={c === chosen} aria-label={`${colourName(c)}${mine ? ', yours' : ''}`} title={colourName(c)} className={mine ? 'mine' : ''} style={{ background: c }} onClick={() => (second ? dye({ [k]: c }) : pick(ware.id(c)))} />; })}</div></div>;
}
/** A printed ball: the colour of the ball and that of what is on it, one palette at a time. */
export function BallTone({ ware, picked, pick, shell, dip, items }: { ware: Ware; picked: string | null; pick: (id: string) => void; /** An item, or nothing for white. */ shell: string | undefined; dip: (id: string | undefined) => void; items?: readonly string[] }) {
  const [print, setPrint] = useState(false), ink = ware.colours.find((c) => ware.id(c) === picked), base = partsOf(shell)?.colour;
  return <div className="dots two"><div className="which" role="radiogroup" aria-label="Which colour">{([[false, 'Ball', base ?? (ink === '#ffffff' ? '#1f3a63' : '#ffffff')], [true, 'Print', ink]] as const).map(([v, name, c]) => <button type="button" key={name} role="radio" aria-checked={print === v} onClick={() => setPrint(v)}><i style={{ background: c }} /><span>{name}<small>{c ? colourName(c) : ''}</small></span></button>)}</div>
    <div role="radiogroup" aria-label={print ? 'Print colour' : 'Ball colour'}>{(print ? ware.colours : [...SHELF.shell.colours]).map((c) => { const mine = print && !!items && owns(items, ware.id(c)), on = print ? c === ink : c === (base ?? '#ffffff'); return <button type="button" key={c} role="radio" aria-checked={on} aria-label={`${colourName(c)}${mine ? ', yours' : ''}`} title={colourName(c)} className={mine ? 'mine' : ''} style={{ background: c }} onClick={() => (print ? pick(ware.id(c)) : dip(c === '#ffffff' ? undefined : itemId('shell', 'shell', c)))} />; })}</div></div>;
}
export const twoTone = (at: Place): boolean => at in TRIM_COLOURS;

export function Picture({ game, id, outfit }: { game: Game; id: string; outfit: Outfit }) {
  // A putter's cover is cut to the putter in the bag.
  const putter = useStore((s) => s.profile.kit?.putter); if (id.startsWith('headputter:')) id += `:${putter ?? ''}`;
  const dressedBall = useStore((s) => ballOf(s.profile.stuff)); if (id.startsWith('ball:') && dressedBall?.startsWith(`${id}:`)) id = dressedBall;
  const ref = useRef<HTMLCanvasElement>(null), { figure, skin, hair, hairstyle } = outfit;
  useEffect(() => game.studio.picture(id, outfit, ref.current!), [game, id, figure, skin, hair, hairstyle]);
  return <canvas ref={ref} aria-hidden="true" />;
}
const COLOUR_NAMES: [string, string][] = [['#ffffff', 'white'], ['#c4c8cc', 'silver'], ['#17181b', 'black'], ['#8b9097', 'grey'], ['#20355e', 'navy'], ['#3a8fe0', 'blue'], ['#7ec3dd', 'light blue'], ['#1f5c46', 'green'], ['#8fe04a', 'light green'], ['#a3262a', 'red'], ['#ff5148', 'bright red'], ['#ff8a2a', 'orange'], ['#f4d23a', 'yellow'], ['#c9a24a', 'gold'], ['#8a5a34', 'brown'], ['#d8b98a', 'sand'], ['#ff6fae', 'pink'], ['#7a4fc0', 'purple'], ['#6d1f33', 'burgundy'], ['#4fb8c4', 'teal'], ['#eeeae0', 'cream'], ['#ece4d6', 'cream'], ['#e39bb0', 'pink'], ['#e79ab4', 'pink'], ['#b5d334', 'lime'], ['#ffb59a', 'peach'], ['#c9b6e4', 'lilac'], ['#9ed3b4', 'mint'], ['#35d0b4', 'mint'], ['#4a5a3a', 'olive'], ['#3d4148', 'charcoal'], ['#d9583b', 'rust'], ['#e8b33f', 'mustard'], ['#2f7fb5', 'blue'], ['#6a1634', 'burgundy'], ['#c3ad87', 'khaki'], ['#6b3f22', 'brown']];
/** The nearest everyday name of a colour. */
export function colourName(hex: string): string { const c = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), a = c(hex); return COLOUR_NAMES.map(([h, n]) => { const b = c(h); return [a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0), n] as const; }).sort((x, y) => x[0] - y[0])[0][1]; }
/** An item in words, for a receipt or a gift. */
export function itemText(id: string): string { if (id === '*') return 'Everything in the shop'; const i = itemOf(id); if (!i) return 'Something'; if (i.slot === 'club') { const m = modelOf(i.style)!; return `${brandOf(m.brand).name} ${i.name}`; } if (i.slot === 'grip' || i.slot === 'shaft') return `${paintName(i.slot, i.colour!)} ${i.slot}s`; const what = i.slot === 'panel' ? ' second colour' : i.slot === 'trim' ? ' trim' : i.slot.startsWith('head') ? ` ${i.slot.slice(4)} cover` : ''; return `${i.name}${what}, ${colourName(i.colour!)}`; }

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
  return <button type="button" className="ware plain" aria-pressed={on} onClick={pick}><span className="snap">{['hat', 'glasses', 'glove', 'camera', 'radio', 'tv', 'cover', 'glow'].includes(at) || at.startsWith('head') ? <None /> : <Picture game={game} id={`own:${at}`} outfit={outfit} />}{on && <i><Check /></i>}</span><b>{name}</b><span className="ware-more"><small>{says}</small></span></button>;
}
/** Bars for what a club is good at, with a notch where the one in the bag stands. */
export function StatBars({ model, against }: { model: Model; against: Model | undefined }) {
  return <dl className="stats">{statsFor(model.kind).map(([k, name, says]) => { const v = statsOf(model)[k], w = against ? statsOf(against)[k] : HOUSE, d = v - w, full = isOwners(model) ? 100 / OWNER_MOST : 10; return (
    <div key={k} title={says}><dt>{name}</dt><dd><span className="bar" role="img" aria-label={`${v} out of ${isOwners(model) ? OWNER_MOST : 10}${d ? `, ${Math.abs(d)} ${d > 0 ? 'more' : 'less'} than yours` : ''}`}><i style={{ width: `${Math.min(100, v * full)}%` }} /><u style={{ left: `${Math.min(100, w * full)}%` }} /></span><em className={d > 0 ? 'up' : d < 0 ? 'down' : ''}>{d ? `${d > 0 ? '+' : '−'}${Math.abs(d)}` : ''}</em></dd></div>); })}</dl>;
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
