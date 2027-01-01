import { useEffect, useRef, useState } from 'react';
import type { Gift } from '../../shared/account';
import { botPerson, newSeed } from '../../shared/bot';
import { BOTS_MAX, PLAYERS_MAX, FORMATS, ORDERS, cleanRules, type Rules } from '../../shared/game';
import { CARDS, ROUTES, SITES, cardOf, isEighteen, siteOn, type Route, type SiteId } from '../../shared/course';
import { HOURS, type Hour } from '../../shared/hours';
import { SKIES } from '../../shared/sky';
import { indexText } from '../../shared/handicap';
import { parText } from '../../shared/round';
import type { Figure, JoinMode, Profile } from '../../shared/protocol';
import type { Game } from '../game/Game';
import { ask, keep, lookOf } from '../net/account';
import { forgetRound, unfinished } from '../net/client';
import { starter } from '../outfits';
import { getState, persist, setState, useStore } from '../store';
import { GolferSheet, Keep } from './Golfers';
import { Clubhouse, PartyDock, keyGiven } from './Clubhouse';
import { Choose, Chosen } from './Choose';
import { Head } from './Head';
import { Garage, Locker, MyBag } from './Locker';
import { SOLO, itemText, type Place } from './Goods';
import { openProfile } from './Profile';
import { Owner } from './Owner';
import { Shop } from './Shop';
import { Tours } from './Tours';
import { GoalBoard, coinText } from './Goals';
import { useSnug } from './snug';
import { Turn, Bag, Cart, Close, Coin, Crown, Flag, Hanger, Person, Plus, Shopping, Shuffle, Star, Trophy } from './icons';

type View = 'door' | 'pick' | 'lobby' | 'tour' | 'golfer' | 'bag' | 'cart' | 'shop' | 'owner';
const TABS: [View, string, () => React.JSX.Element][] = [['lobby', 'Play', Flag], ['tour', 'Tournaments', Trophy], ['golfer', 'Golfer', Hanger], ['bag', 'Bag', Bag], ['cart', 'Cart', Cart], ['shop', 'Shop', Shopping], ['owner', 'Owner', Crown]];
/** The nines and the eighteen of a course, and the range. */
const placesOf = (site: SiteId): [Route | 'range', string, string][] => { const s = SITES[site], [a, b] = s.nines; return [[a, ROUTES[a].name, `Holes 1 to 9, par ${cardOf(a).par}`], [b, ROUTES[b].name, `Holes 10 to 18, par ${cardOf(b).par}`], [s.eighteen, '18 holes', `Both nines, par ${cardOf(s.eighteen).par}`], ['range', 'Driving range', 'Ten bays, putting, chipping']]; };
const swap = (r: Route, to: SiteId): Route => { const a = SITES[siteOn(r)], b = SITES[to], k = a.nines.indexOf(r as never); return k < 0 ? b.eighteen : b.nines[k]; };
type Step = 'course' | 'sky' | 'players';
type Who = 'public' | 'private' | 'alone' | 'watch';
/** Places the computer golfers may take. */
const botsFor = (w: Who) => (w === 'watch' ? PLAYERS_MAX : BOTS_MAX);
/** Guests are asked once, not every time they come back from a round. */
let asGuest = false;
/** Out of a tournament and back to its page, to see how it stands. */
let fromTour = false;
/** A course has been picked since the page was opened: back from a round, its clubhouse is where one stands. */
let picked = false;
const guest = (p: Profile, figure: Figure = p.outfit.figure): Profile => ({ ...p, cartColour: 'white', kit: {}, stuff: {}, outfit: starter(figure, p.outfit.skin) });
const lastGame = (): { who: Who; rules: Rules } => { try { const v = JSON.parse(localStorage.getItem('palmera.game') ?? '{}'), who: Who = ['public', 'private', 'alone', 'watch'].includes(v.who) ? v.who : 'public'; return { who, rules: cleanRules(v.rules, botsFor(who)) }; } catch { return { who: 'public', rules: cleanRules(null) }; } };

export function Menu({ game }: { game: Game }) {
  const snug = useSnug(), saved = useStore((s) => s.profile), me = useStore((s) => s.account);
  const invited = (new URLSearchParams(location.search).get('room') ?? '').toUpperCase().slice(0, 4);
  /** Guests of a club that is closed to new members play on the range only. */ const limited = useStore((s) => s.keyed) && !me && !SOLO;
  /** An invitation says where to play already. */ const begins: View = invited || picked || limited ? 'lobby' : 'pick';
  const [p, set] = useState<Profile>(saved), [view, setView] = useState<View>(fromTour ? 'tour' : asGuest || SOLO ? begins : 'door'), [shelf, setShelf] = useState<Place>('driver'), [house, setHouse] = useState<'in' | 'new' | 'club' | 'goals' | 'party' | 'settings' | null>(null), [hosted, setHosted] = useState(0), [asked, setAsked] = useState<number | null>(null);
  // The golfer standing on the tee tries everything on straight away.
  const setP = (n: Profile) => { set(n); game.preview(n); if (me || SOLO) { setState({ profile: n }); persist('palmera.profile', n); } keep({ look: lookOf(n) }); };
  useEffect(() => { fromTour = false; const n = getState().nextProfile; if (n) { setState({ nextProfile: null }); setP(n); } }, []);
  // Sent here by a card about a tournament.
  const tourAt = useStore((s) => s.tourAt), sent = useRef(tourAt); useEffect(() => { if (tourAt && tourAt !== sent.current && me) { setHouse(null); setView('tour'); } sent.current = tourAt; }, [tourAt]);
  // A game for the party: friends only, with everything else as it was last time.
  const host = () => { const last = lastGame(); persist('palmera.game', { ...last, who: 'private' }); if (getState().venue !== 'course') setState({ venue: 'course' }); setHouse(null); setView('lobby'); setHosted((n) => n + 1); };
  useEffect(() => { set(saved); }, [saved]); // signing in brings the account's own clothes and name
  useEffect(() => { if (!me && !SOLO) { const n = guest(p); set(n); game.preview(n); if (!asGuest) setView('door'); } else if (me) setView((v) => (v === 'door' ? begins : v)); }, [!me]);
  // Somebody who came with a key is shown where it goes. Whoever signs in after looking round as a guest gets to choose a course.
  const was = useRef(limited); useEffect(() => { if (limited) { if (getState().venue === 'course') setState({ venue: 'range' }); if (keyGiven()) setHouse('new'); } else if (was.current && me && !invited) setView('pick'); was.current = limited; }, [limited]);
  const play = (mode: JoinMode | 'solo', code: string, rules?: Rules, watch = false) => { const n = { ...p, name: p.name.trim() || 'Golfer' }; persist('palmera.profile', n); void game.play(mode, n, getState().venue, code, rules, watch); };
  const member = !!me || SOLO, at: View = view === 'door' && !member ? 'door' : view === 'pick' && limited ? 'lobby' : view === 'shop' || (view === 'tour' && !SOLO) || view === 'pick' || (member && view !== 'tour' && view !== 'door' && (view !== 'owner' || me?.owner)) ? view : 'lobby', shop = (k: Place) => { setShelf(k); setView('shop'); }, last = useRef(at), calls = me ? me.asking.length + me.invites.length : 0;
  // Whatever was only being tried on goes back on the shelf.
  useEffect(() => { if (last.current === 'shop' && at !== 'shop') game.preview(p); last.current = at; }, [at]);
  useEffect(() => { game.walkInto(at === 'shop' ? 'shop' : at === 'golfer' || at === 'bag' ? 'fitting' : 'lobby'); }, [at]);
  useEffect(() => { if (at !== 'door' && at !== 'lobby' && at !== 'tour' && at !== 'owner') return; game.raise(snug); return () => game.raise(false); }, [at, snug]);
  // Dragging beside the panel turns whoever or whatever is standing there.
  const held = useRef<{ x: number; y: number } | null>(null), turns = at !== 'door' && at !== 'pick' && at !== 'tour' && at !== 'owner' && !house, [turned, setTurned] = useState(false);
  return (
    <div className={`menu at-${at}${snug ? ' snug' : ''}`} onPointerDown={(e) => { if (e.target !== e.currentTarget || !turns) return; held.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); game.turnShow(true); }}
      onPointerMove={(e) => { const h = held.current; if (!h) return; game.turnShow(true, (e.clientX - h.x) * 0.011, (e.clientY - h.y) * 0.008); held.current = { x: e.clientX, y: e.clientY }; if (!turned) setTurned(true); }} onPointerUp={() => { held.current = null; game.turnShow(false); }} onPointerCancel={() => { held.current = null; game.turnShow(false); }}>
      {turns && at !== 'lobby' && <div className="turner"><button type="button" aria-label="Turn left" onClick={() => game.turnShow(false, -0.5)}><Turn /></button>{!turned && <span>Drag to turn</span>}<button type="button" aria-label="Turn right" onClick={() => game.turnShow(false, 0.5)}><Turn /></button></div>}
      {at !== 'door' && <header className="menu-bar"><span className="club-mark">Concede</span>
        <nav aria-label="Menu">{TABS.filter(([k]) => (k === 'owner' ? me?.owner : k === 'tour' ? !SOLO : member || k === 'lobby' || k === 'shop')).map(([k, name, Icon]) => <button type="button" key={k} aria-current={at === k || (k === 'lobby' && at === 'pick') ? 'page' : undefined} onClick={() => { if (k === 'shop') setShelf('driver'); setView(k === 'lobby' ? begins : k); }}><Icon /><span>{name}</span></button>)}</nav>
        <div className="bar-end">{me ? <><button type="button" className="bar-coins" aria-label={`${coinText(me.coins)} coins. Goals of the day`} title="Goals of the day" onClick={() => setHouse('goals')}><Coin /><span>{coinText(me.coins)}</span></button><button type="button" className="bar-me" aria-label={`Clubhouse: ${me.name}${calls ? `, ${calls} waiting for you` : ''}`} title="Your profile, friends and settings" onClick={() => setHouse('club')}><Head game={game} outfit={p.outfit} size={34} /><span>{me.name}</span>{calls > 0 && <i>{calls}</i>}</button></> : !SOLO && <button type="button" className="bar-me" onClick={() => { asGuest = false; setView('door'); }}><Person /><span>Sign in</span></button>}</div></header>}
      {at === 'door' && <Door limited={limited} invited={invited} guest={() => { asGuest = true; setP(guest(p)); setView(begins); }} sign={(w) => setHouse(w)} />}
      {at === 'pick' && <Choose game={game} site={siteOn(getState().route)} pick={(k) => { setState({ venue: 'course', route: swap(getState().route, k) }); picked = true; setView('lobby'); }} />}
      {at === 'lobby' && <Lobby key={hosted} game={game} change={() => setView('pick')} sign={() => { asGuest = false; setView('door'); }} asked={asked} took={() => setAsked(null)} p={p} name={(name) => set({ ...p, name })} figure={member ? null : (f) => setP(guest(p, f))} invited={invited} play={play} setHour={(h) => game.setHour(h)} />}
      {at === 'lobby' && !SOLO && <div className="beside"><PartyDock game={game} open={() => setHouse('party')} /><GoalBoard sign={() => setHouse('in')} /></div>}
      {at === 'tour' && <Tours game={game} sign={() => setHouse('in')} off={() => { fromTour = true; }} />}
      {at === 'golfer' && <Locker game={game} p={p} set={setP} shop={shop} />}
      {at === 'bag' && <MyBag game={game} p={p} set={setP} shop={shop} />}
      {at === 'cart' && <Garage game={game} p={p} set={setP} shop={shop} />}
      {at === 'shop' && <Shop game={game} p={p} set={setP} first={shelf} sign={() => setHouse('in')} />}
      {at === 'owner' && <Owner />}
      {!!me?.gifts?.length && !house && <Gifts gifts={me.gifts} />}
      {me && !house && !me.gifts?.length && <Unfinished go={(room) => play('code', room)} />}
      {house && <Clubhouse game={game} host={host} way={house === 'club' ? 'in' : house} close={() => setHouse(null)} bring={(seed) => { setHouse(null); setView('lobby'); setAsked(seed); }} join={(c, watch) => { setHouse(null); play('code', c, undefined, watch); }} />}
    </div>
  );
}
/** A round that stopped in the middle because the page went away. After the graphics were lost it goes on by itself. */
function Unfinished({ go }: { go: (room: string) => void }) {
  const [u, setU] = useState(unfinished), joining = useStore((s) => s.joining), failed = useStore((s) => s.menuError);
  useEffect(() => { let back = false; try { back = sessionStorage.getItem('palmera.back') === '1'; sessionStorage.removeItem('palmera.back'); } catch { /* private mode */ } if (back && u) go(u.room); }, []);
  useEffect(() => { if (failed) setU(unfinished()); }, [failed]);
  if (!u) return null; const k = siteOn(u.route), { n } = CARDS[u.hole];
  return <div className="scrim"><div className="sheet panel gift" role="dialog" aria-label="Your unfinished round"><h2>Carry on with your round?</h2><p>{SITES[k].name}, hole {n}. You are {u.par === 0 ? 'level par' : `${parText(u.par)} so far`}.</p>{failed && <p className="soft" role="alert">{failed}</p>}
    <div className="row"><button type="button" className="btn primary" disabled={joining} onClick={() => go(u.room)}>{joining ? 'Taking you back…' : 'Carry on'}</button><button type="button" className="btn" disabled={joining} onClick={() => { forgetRound(); setU(null); setState({ menuError: null }); }}>Give it up</button></div></div></div>;
}
/** What the owner of the game has sent, until it has been seen. */
function Gifts({ gifts }: { gifts: Gift[] }) {
  const coins = gifts.reduce((n, g) => n + g.coins, 0), items = gifts.flatMap((g) => g.items), prize = gifts.every((g) => g.prize);
  return <div className="scrim gift-scrim"><div className="sheet panel gift" role="dialog" aria-label={prize ? 'Tournament results' : 'A gift for you'}><h2>{prize ? 'Tournament results' : 'A gift for you'}</h2>{coins > 0 && <p className="gift-coins"><Coin />{coinText(coins)} coins</p>}{items.length > 0 && <ul>{items.slice(0, 8).map((i) => <li key={i}>{itemText(i)}</li>)}{items.length > 8 && <li>{items.length - 8} more</li>}</ul>}{gifts.filter((g) => g.note).map((g) => <p key={g.at} className="soft">{g.note}</p>)}<button type="button" className="btn primary" onClick={() => void ask('me', { thanks: true }).catch(() => undefined)}>Thank you</button></div></div>;
}

function Door({ limited, invited, guest, sign }: { limited: boolean; invited: string; guest: () => void; sign: (w: 'in' | 'new') => void }) {
  return (
    <div className="menu-card door">
      <header><h1 className="wordmark">Concede</h1><p>{invited ? <>You are invited to game <b>{invited}</b>. How would you like to come in?</> : 'Tropical golf with real players.'}</p></header>
      <button type="button" className="btn primary big" onClick={() => sign('in')}>Sign in</button>
      <button type="button" className="btn big" onClick={() => sign('new')}>Create an account</button>
      <p className="soft">{limited ? 'A new account takes a sign-up key from the club. Members play every course, dress their own golfer and keep their rounds and friends.' : 'Members dress their own golfer and keep their rounds, handicap and friends.'}</p>
      <div className="or"><span>or</span></div>
      <button type="button" className="btn big" onClick={guest}>{limited ? 'Practise as guest' : 'Play as guest'}</button>
      {limited && <p className="soft">Guests can use the driving range.</p>}
    </div>
  );
}

interface LobbyProps { game: Game; /** Back to choosing a course. */ change: () => void; /** To the first window, to sign in. */ sign: () => void; /** A computer golfer asked along from the clubhouse. */ asked: number | null; took: () => void; p: Profile; name: (n: string) => void; figure: ((f: Figure) => void) | null; invited: string; play: (m: JoinMode | 'solo', code: string, rules?: Rules, watch?: boolean) => void; setHour: (h: Hour) => void }
function Lobby({ game, change, sign, asked, took, p, name, figure, invited, play, setHour }: LobbyProps) {
  const snug = useSnug(), joining = useStore((s) => s.joining), error = useStore((s) => s.menuError), me = useStore((s) => s.account), venue = useStore((s) => s.venue), route = useStore((s) => s.route), course = venue === 'course', site = siteOn(route), hour = useStore((s) => s.hour), sky = useStore((s) => s.skyWanted);
  const limited = useStore((s) => s.keyed) && !me && !SOLO;
  const [last] = useState(lastGame), [who, setWho] = useState<Who>(SOLO && last.who !== 'watch' ? 'alone' : last.who), [rules, setRules] = useState<Rules>(last.rules), [code, setCode] = useState(invited);
  const choose = (w: Who, r: Rules) => {
    const bots = r.bots.slice(0, botsFor(w)); if (w === 'watch' && who !== 'watch') while (bots.length < PLAYERS_MAX) bots.push(newSeed()); else if ((w === 'watch' || (w === 'alone' && r.format !== 'stroke')) && !bots.length) bots.push(newSeed());
    const n = { ...r, bots }; setWho(w); setRules(n); persist('palmera.game', { who: w, rules: n }); }, clear = () => setState({ menuError: null });
  const [sheet, setSheet] = useState(false), known = useStore((s) => s.golfers.saved.length + s.golfers.met.length > 0), show = who === 'watch' && course, most = botsFor(who);
  const bring = (w: Who, seed: number) => { if (!rules.bots.includes(seed)) choose(w, { ...rules, bots: rules.bots.length < botsFor(w) ? [...rules.bots, seed] : [...rules.bots.slice(0, botsFor(w) - 1), seed] }); };
  useEffect(() => { if (asked === null || limited) return; if (!course) setState({ venue: 'course', route: 'front' }); setCode(''); bring(who === 'public' ? 'alone' : who, asked); took(); }, [asked]);
  const start = () => {
    if (joining) return; if (code) { if (code.length === 4) play('code', code); else setState({ menuError: 'Room codes have four characters.' }); return; }
    if (show) { play(SOLO ? 'solo' : 'create', '', rules, true); return; }
    play(who === 'public' ? 'quick' : who === 'private' ? 'create' : 'solo', '', course && who !== 'public' ? rules : undefined);
  };
  const set = course && who !== 'public' && !code, crowd = (who === 'watch' ? rules.bots.length > 1 : rules.bots.length > 0) || who === 'private';
  const [step, setStep] = useState<Step>(invited ? 'players' : 'course');
  const you = <>{!me && <div className={figure ? 'pair' : ''}>
        <label className="field"><span>Your name</span><input value={p.name} maxLength={16} placeholder="Golfer" autoComplete="nickname" onChange={(e) => name(e.target.value)} /></label>
        {figure && <Seg label="Golfer" value={p.outfit.figure} options={[['male', 'Male'], ['female', 'Female']]} pick={figure} />}
      </div>}</>;
  const place = limited ? <><div className="field places guest-place"><button type="button" role="radio" aria-checked="true" aria-label="Driving range"><b>Driving range</b><small>Ten bays, a putting green and a chipping green</small></button></div><p className="soft for-members">The courses are for members.<button type="button" className="textlink" onClick={sign}>Sign in or use a key</button></p></> : <><Chosen site={site} change={change} />
      <div className="field places" role="radiogroup" aria-label="Where to play">
        {placesOf(site).map(([v, title, sub]) => (
          <button type="button" key={v} role="radio" aria-checked={v === 'range' ? !course : course && route === v} aria-label={title} onClick={() => setState(v === 'range' ? { venue: 'range' } : { venue: 'course', route: v })}><b>{title}</b><small>{sub}</small></button>
        ))}
      </div></>;
  const sort = <>{!code && <Seg label="Tee time" value={hour} options={HOURS} pick={setHour} />}
      {!code && course && <div className="noted"><Seg label="Weather" value={sky} options={[...SKIES, ['any', 'Surprise me']]} pick={(k) => game.setSky(k)} /><small className="soft">{SKIES.find(([k]) => k === sky)?.[2] ?? 'You find out on the first tee.'}</small></div>}</>;
  const others = <>{!code && (!SOLO || course) && <div className="noted"><Seg<Who> label="Who with" value={who === 'watch' && !course ? 'alone' : who} options={[...(SOLO ? [] : [['public', 'Anyone'], ['private', 'Friends']] as const), ['alone', 'Just me'], ...(course ? [['watch', 'Watch']] as const : [])]} pick={(w) => choose(w, rules)} />
        {show && <small className="soft">Computer golfers play and you follow them round. {SOLO ? '' : 'Friends can come and watch with the room code.'}</small>}</div>}
      {set && <div className="game-set">
        <Seg label="Game" value={rules.format} options={FORMATS} pick={(format) => choose(who, { ...rules, format })} />
        <small className="soft">{FORMATS.find(([k]) => k === rules.format)![2]}</small>
        {crowd && <><Seg label="Who hits when" value={rules.order} options={ORDERS} pick={(order) => choose(who, { ...rules, order })} /><small className="soft">{ORDERS.find(([k]) => k === rules.order)![2]}</small></>}
        <div className="field"><span>Computer golfers</span>
          <ul className="bots">{rules.bots.map((seed, i) => { const b = botPerson(seed), only = (who === 'watch' || (who === 'alone' && rules.format !== 'stroke')) && rules.bots.length === 1; return <li key={i}><i style={{ background: b.outfit.shirt }} /><b><button type="button" className="name-link" onClick={() => openProfile({ seed })}>{b.name}</button></b><small>Handicap {indexText(b.handicap)}</small>
            <Keep seed={seed} name={b.name} />
            <button type="button" className="icon" aria-label={`Someone else instead of ${b.name}`} title="Someone else" onClick={() => choose(who, { ...rules, bots: rules.bots.map((s, j) => (j === i ? newSeed() : s)) })}><Shuffle /></button>
            {!only && <button type="button" className="icon" aria-label={`Leave ${b.name} out`} title="Leave out" onClick={() => choose(who, { ...rules, bots: rules.bots.filter((_, j) => j !== i) })}><Close /></button>}</li>; })}</ul>
          {(rules.bots.length < most || known) && <div className="adds">{rules.bots.length < most && <button type="button" className="btn add" onClick={() => choose(who, { ...rules, bots: [...rules.bots, newSeed()] })}><Plus />Add a computer golfer</button>}{known && <button type="button" className="btn add" onClick={() => setSheet(true)}><Star />Saved golfers</button>}</div>}
        </div>
      </div>}</>;
  const begin = <>{error && <p className="error" role="alert">{error}</p>}
      <button className="btn primary big" type="button" disabled={joining} onClick={start}>
        {joining ? 'Joining…' : code.length === 4 ? `Join game ${code}` : show ? 'Watch them play' : SOLO ? (course ? 'Tee off' : 'Start practising') : who === 'private' ? 'Create private room' : who === 'alone' ? (course ? (rules.bots.length ? 'Tee off' : 'Play alone') : 'Practise alone') : course ? `Play the ${isEighteen(route) ? 'eighteen' : 'nine'} with others` : 'Play on the public range'}
      </button>
      {!SOLO && code.length === 4 && <button type="button" className="btn" disabled={joining} onClick={() => play('code', code, undefined, true)}>Just watch</button>}</>;
  const have = <>{!SOLO && <label className="code"><span>Have a room code?</span>
        <input value={code} maxLength={4} placeholder="····" autoCapitalize="characters" autoComplete="off" spellCheck={false} onChange={(e) => { setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')); clear(); }} />
      </label>}</>;
  const key = (e: React.KeyboardEvent) => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement) start(); }, solo = SOLO && <p className="soft">Solo preview: playing with others needs the full game with its server.</p>;
  // Where there is little room one thing is chosen at a time, with what has been chosen for the others in sight.
  const steps: [Step, string, string][] = [['course', 'Course', course ? ROUTES[route].name : 'Driving range'], ['sky', 'Conditions', code ? 'As they play' : `${HOURS.find(([k]) => k === hour)![1]}${course ? `, ${(SKIES.find(([k]) => k === sky)?.[1] ?? 'a surprise').toLowerCase()}` : ''}`], ['players', 'Players', code ? `Game ${code}` : show ? 'Watch' : who === 'public' ? 'Anyone' : who === 'private' ? 'Friends' : course && rules.bots.length ? `You and ${rules.bots.length}` : 'Just me']];
  return (<>
    {snug ? <div className="menu-card stepped" onKeyDown={key}>
      <nav className="steps" role="tablist" aria-label="Your game">{steps.map(([k, name, now]) => <button type="button" key={k} role="tab" aria-selected={step === k} onClick={() => setStep(k)}><small>{name}</small><b>{now}</b></button>)}</nav>
      <div className="step" role="tabpanel" key={step}>
        {step === 'course' ? place : step === 'sky' ? (code ? <p className="soft">You join the game as it is being played, in its own light and weather.</p> : sort) : <>{solo}{others}{have}{you}</>}
      </div>
      <div className="step-go">{begin}</div>
    </div> : <div className="menu-card" onKeyDown={key}>
      {solo}
      {place}
      {you}
      {sort}
      {others}
      {begin}
      {have}
    </div>}
    {sheet && <GolferSheet game={game} bots={rules.bots} most={most} add={(seed) => bring(who, seed)} close={() => setSheet(false)} />}
  </>);
}
export function Seg<T extends string>({ label, value, options, pick }: { label: string; value: T; options: readonly (readonly [T, string, ...unknown[]])[]; pick: (v: T) => void }) {
  return <div className="field"><span>{label}</span><div className={`seg ${options.length > 5 ? 'many' : ''}`} role="radiogroup" aria-label={label}>{options.map(([k, name]) => <button type="button" key={k} role="radio" aria-checked={value === k} onClick={() => pick(k)}>{name}</button>)}</div></div>;
}
