import { useEffect, useState } from 'react';
import { botPerson, newSeed } from '../../shared/bot';
import { BOTS_MAX, FORMATS, ORDERS, cleanRules, type Rules } from '../../shared/game';
import { ROUTES, cardOf, type Route } from '../../shared/course';
import { HOURS, type Hour } from '../../shared/hours';
import { indexText } from '../../shared/handicap';
import type { Figure, JoinMode, Profile } from '../../shared/protocol';
import type { Game } from '../game/Game';
import { keep, lookOf } from '../net/account';
import { plain } from '../outfits';
import { getState, persist, setState, useStore } from '../store';
import { Clubhouse } from './Clubhouse';
import { Locker } from './Locker';
import { coinText } from './Goals';
import { goalsOf, today, type Daily } from '../../shared/rewards';
import { Close, Coin, Hanger, Person, Plus, Shuffle } from './icons';

/** Set by `npm run build:solo`: a server-less preview, so multiplayer is not offered rather than left broken. */
const SOLO = import.meta.env.VITE_SOLO === '1';
const PLACES: [Route | 'range', string, string][] = [['front', ROUTES.front.name, `Holes 1 to 9, par ${cardOf('front').par}`], ['back', ROUTES.back.name, `Holes 10 to 18, par ${cardOf('back').par}`], ['full', ROUTES.full.name, `Both nines, par ${cardOf('full').par}`], ['range', 'Driving range', 'Ten bays by the sea']];
type Who = 'public' | 'private' | 'alone';
/** Guests are asked once, not every time they come back from a round. */
let asGuest = false;
const guest = (p: Profile, figure: Figure = p.outfit.figure): Profile => ({ ...p, cartColour: 'white', outfit: plain(figure, p.outfit.shirt, p.outfit.skin) });
const lastGame = (): { who: Who; rules: Rules } => { try { const v = JSON.parse(localStorage.getItem('palmera.game') ?? '{}'); return { who: ['public', 'private', 'alone'].includes(v.who) ? v.who : 'public', rules: cleanRules(v.rules) }; } catch { return { who: 'public', rules: cleanRules(null) }; } };

const reached = (d: Daily) => { const t = today(d, Date.now()); return goalsOf(t.day).filter((g, i) => t.done[i] >= g.need).length; };

export function Menu({ game }: { game: Game }) {
  const saved = useStore((s) => s.profile), me = useStore((s) => s.account);
  const invited = (new URLSearchParams(location.search).get('room') ?? '').toUpperCase().slice(0, 4);
  const [p, set] = useState<Profile>(saved), [view, setView] = useState<'door' | 'lobby' | 'locker'>(asGuest || SOLO ? 'lobby' : 'door'), [house, setHouse] = useState<'in' | 'new' | 'club' | 'goals' | null>(null);
  // The golfer standing on the tee tries everything on straight away.
  const setP = (n: Profile) => { set(n); game.preview(n); keep({ look: lookOf(n) }); };
  useEffect(() => { set(saved); }, [saved]); // signing in brings the account's own clothes and name
  useEffect(() => { if (!me && !SOLO) { const n = guest(p); set(n); game.preview(n); if (!asGuest) setView('door'); } else if (me) setView((v) => (v === 'door' ? 'lobby' : v)); }, [!me]);
  const play = (mode: JoinMode | 'solo', code: string, rules?: Rules, watch = false) => { const n = { ...p, name: p.name.trim() || 'Golfer' }; persist('palmera.profile', n); void game.play(mode, n, getState().venue, code, rules, watch); };
  const wardrobe = !!me || SOLO, at = view === 'locker' && wardrobe ? 'locker' : view === 'door' && !me && !SOLO ? 'door' : 'lobby';
  return (
    <div className={`menu at-${at}`}>
      {at === 'door' && <Door invited={invited} guest={() => { asGuest = true; setP(guest(p)); setView('lobby'); }} sign={(w) => setHouse(w)} />}
      {at === 'lobby' && <Lobby p={p} name={(name) => set({ ...p, name })} figure={wardrobe ? null : (f) => setP(guest(p, f))} invited={invited} play={play} setHour={(h) => game.setHour(h)} clubhouse={() => setHouse(me ? 'club' : 'in')} goals={() => setHouse('goals')} locker={wardrobe ? () => setView('locker') : null} back={me || SOLO ? null : () => { asGuest = false; setView('door'); }} />}
      {at === 'locker' && <Locker game={game} p={p} set={setP} done={() => { setState({ profile: p }); persist('palmera.profile', p); setView('lobby'); }} />}
      {house && <Clubhouse game={game} way={house === 'club' ? 'in' : house} close={() => setHouse(null)} join={(c, watch) => { setHouse(null); play('code', c, undefined, watch); }} />}
    </div>
  );
}

function Door({ invited, guest, sign }: { invited: string; guest: () => void; sign: (w: 'in' | 'new') => void }) {
  return (
    <div className="menu-card door">
      <header><h1 className="wordmark">Concede</h1><p>{invited ? <>You are invited to game <b>{invited}</b>. How would you like to come in?</> : 'Tropical golf with real players.'}</p></header>
      <button type="button" className="btn primary big" onClick={() => sign('in')}>Sign in</button>
      <button type="button" className="btn big" onClick={() => sign('new')}>Create an account</button>
      <p className="soft">Members dress their own golfer and keep their rounds, handicap and friends.</p>
      <div className="or"><span>or</span></div>
      <button type="button" className="btn big" onClick={guest}>Play as guest</button>
    </div>
  );
}

interface LobbyProps { p: Profile; name: (n: string) => void; figure: ((f: Figure) => void) | null; invited: string; play: (m: JoinMode | 'solo', code: string, rules?: Rules, watch?: boolean) => void; clubhouse: () => void; goals: () => void; locker: (() => void) | null; setHour: (h: Hour) => void; back: (() => void) | null }
function Lobby({ p, name, figure, invited, play, clubhouse, goals, locker, setHour, back }: LobbyProps) {
  const joining = useStore((s) => s.joining), error = useStore((s) => s.menuError), me = useStore((s) => s.account), venue = useStore((s) => s.venue), route = useStore((s) => s.route), course = venue === 'course', hour = useStore((s) => s.hour);
  const [last] = useState(lastGame), [who, setWho] = useState<Who>(SOLO ? 'alone' : last.who), [rules, setRules] = useState<Rules>(last.rules), [code, setCode] = useState(invited), calls = me ? me.asking.length + me.invites.length : 0;
  const choose = (w: Who, r: Rules) => { const n = w === 'alone' && r.format !== 'stroke' && !r.bots.length ? { ...r, bots: [newSeed()] } : r; setWho(w); setRules(n); persist('palmera.game', { who: w, rules: n }); }, clear = () => setState({ menuError: null });
  const start = () => {
    if (joining) return; if (code) { if (code.length === 4) play('code', code); else setState({ menuError: 'Room codes have four characters.' }); return; }
    play(who === 'public' ? 'quick' : who === 'private' ? 'create' : 'solo', '', course && who !== 'public' ? rules : undefined);
  };
  const set = course && who !== 'public' && !code, crowd = rules.bots.length > 0 || who === 'private';
  return (
    <div className="menu-card" onKeyDown={(e) => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement) start(); }}>
      <header><h1 className="wordmark">Concede</h1>{SOLO && <p>Solo preview: playing with others needs the full game with its server.</p>}</header>
      {me ? <div className="me-row"><button type="button" className="who" onClick={clubhouse}><Person /><span><b>{me.name}</b><small>{me.index === null ? 'No handicap yet' : `Handicap ${indexText(me.index)}`}{calls ? `, ${calls} waiting for you` : me.party ? `, party of ${me.party.members.length}` : ''}</small></span><em>Clubhouse</em></button><button type="button" className="who purse-row" onClick={goals}><Coin /><span><b>{coinText(me.coins)} coins</b><small>{reached(me.daily)} of 3 goals reached today</small></span><em>Goals</em></button></div>
        : back && <div className="guest-line"><span>Guests do not earn coins</span><button type="button" className="textlink" onClick={back}>Sign in instead</button></div>}
      {!me && <div className={figure ? 'pair' : ''}>
        <label className="field"><span>Your name</span><input value={p.name} maxLength={16} placeholder="Golfer" autoComplete="nickname" onChange={(e) => name(e.target.value)} /></label>
        {figure && <Seg label="Golfer" value={p.outfit.figure} options={[['male', 'Male'], ['female', 'Female']]} pick={figure} />}
      </div>}
      {locker && <button type="button" className="btn dressing" onClick={locker}><Hanger />Dress your golfer</button>}

      <div className="field places" role="radiogroup" aria-label="Where to play">
        {PLACES.map(([v, title, sub]) => (
          <button type="button" key={v} role="radio" aria-checked={v === 'range' ? !course : course && route === v} aria-label={title} onClick={() => setState(v === 'range' ? { venue: 'range' } : { venue: 'course', route: v })}><b>{title}</b><small>{sub}</small></button>
        ))}
      </div>
      {!code && <Seg label="Tee time" value={hour} options={HOURS} pick={setHour} />}
      {!SOLO && !code && <Seg label="Who with" value={who} options={[['public', 'Anyone'], ['private', 'Friends'], ['alone', 'Just me']]} pick={(w) => choose(w, rules)} />}
      {set && <div className="game-set">
        <Seg label="Game" value={rules.format} options={FORMATS} pick={(format) => choose(who, { ...rules, format })} />
        <small className="soft">{FORMATS.find(([k]) => k === rules.format)![2]}</small>
        {crowd && <><Seg label="Who hits when" value={rules.order} options={ORDERS} pick={(order) => choose(who, { ...rules, order })} /><small className="soft">{ORDERS.find(([k]) => k === rules.order)![2]}</small></>}
        <div className="field"><span>Computer golfers</span>
          <ul className="bots">{rules.bots.map((seed, i) => { const b = botPerson(seed), only = who === 'alone' && rules.format !== 'stroke' && rules.bots.length === 1; return <li key={i}><i style={{ background: b.outfit.shirt }} /><b>{b.name}</b><small>Handicap {indexText(b.handicap)}</small>
            <button type="button" className="icon" aria-label={`Someone else instead of ${b.name}`} title="Someone else" onClick={() => choose(who, { ...rules, bots: rules.bots.map((s, j) => (j === i ? newSeed() : s)) })}><Shuffle /></button>
            {!only && <button type="button" className="icon" aria-label={`Leave ${b.name} out`} title="Leave out" onClick={() => choose(who, { ...rules, bots: rules.bots.filter((_, j) => j !== i) })}><Close /></button>}</li>; })}</ul>
          {rules.bots.length < BOTS_MAX && <button type="button" className="btn add" onClick={() => choose(who, { ...rules, bots: [...rules.bots, newSeed()] })}><Plus />Add a computer golfer</button>}
        </div>
      </div>}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn primary big" type="button" disabled={joining} onClick={start}>
        {joining ? 'Joining…' : code.length === 4 ? `Join game ${code}` : SOLO ? (course ? 'Tee off' : 'Start practising') : who === 'private' ? 'Create private room' : who === 'alone' ? (course ? (rules.bots.length ? 'Tee off' : 'Play alone') : 'Practise alone') : course ? `Play the ${route === 'full' ? 'eighteen' : 'nine'} with others` : 'Play on the public range'}
      </button>
      {!SOLO && code.length === 4 && <button type="button" className="btn" disabled={joining} onClick={() => play('code', code, undefined, true)}>Just watch</button>}
      {!SOLO && <label className="code"><span>Have a room code?</span>
        <input value={code} maxLength={4} placeholder="····" autoCapitalize="characters" autoComplete="off" spellCheck={false} onChange={(e) => { setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')); clear(); }} />
      </label>}
    </div>
  );
}
export function Seg<T extends string>({ label, value, options, pick }: { label: string; value: T; options: readonly (readonly [T, string, ...unknown[]])[]; pick: (v: T) => void }) {
  return <div className="field"><span>{label}</span><div className="seg" role="radiogroup" aria-label={label}>{options.map(([k, name]) => <button type="button" key={k} role="radio" aria-checked={value === k} onClick={() => pick(k)}>{name}</button>)}</div></div>;
}
