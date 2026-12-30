import { Fragment, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { GolferCard } from '../../shared/golfer';
import type { Friend, LiveGame, Me, Whereabouts } from '../../shared/account';
import { CARDS, ROUTES, cardOf, type Route } from '../../shared/course';
import { NINES_NEEDED, indexText } from '../../shared/handicap';
import { parText } from '../../shared/round';
import type { Game } from '../game/Game';
import { ask, wearAccount } from '../net/account';
import { toast, useStore } from '../store';
import { PLAYERS_MAX } from '../../shared/game';
import { PICKUPS_MAX, payNow } from '../../shared/rewards';
import { BestRounds, GoalList, coinText } from './Goals';
import { useDialog } from './Hud';
import { GolferList } from './Golfers';
import { GolferFacts, openProfile } from './Profile';
import { SettingsFields } from './SettingsSheet';
import { useSnug } from './snug';
import { Head } from './Head';
import { Book, Close, Coin, Crown, Eye, Flag, Gear, Goal, People, Person as One, Plus, Star } from './icons';

const TABS = [['history', 'Profile', One], ['goals', 'Goals', Goal], ['friends', 'Friends', People], ['party', 'Party', Flag], ['live', 'Live now', Eye], ['golfers', 'Computer golfers', Star], ['settings', 'Settings', Gear], ['account', 'Account', Book]] as const;
type Tab = (typeof TABS)[number][0];
interface Doing { busy: boolean; error: string | null; said: string | null; run: (path: string, body: unknown, after?: (r: { said?: string | null }) => void) => void; clear: () => void }
function useAsk(): Doing {
  const [s, set] = useState<{ busy: boolean; error: string | null; said: string | null }>({ busy: false, error: null, said: null });
  return { ...s, clear: () => set({ busy: false, error: null, said: null }), run: (path, body, after) => { set({ busy: true, error: null, said: null }); ask(path, body).then((r) => { set({ busy: false, error: null, said: r.said ?? null }); after?.(r); }, (e: Error) => set({ busy: false, error: e.message, said: null })); } };
}
const Note = ({ d }: { d: Doing }) => <>{d.error && <p className="error" role="alert">{d.error}</p>}{d.said && <p className="said" role="status">{d.said}</p>}</>;

/** Everything that belongs to a player rather than to a game. */
export function Clubhouse({ game, close, join, bring, host, way = 'in' }: { game: Game; close: () => void; /** Sets up a private game for the party. */ host: () => void; /** Sets up a game with this computer golfer. */ bring: (seed: number) => void; join: (code: string, watch?: boolean) => void; way?: Way | 'goals' | 'party' | 'settings' }) {
  const me = useStore((s) => s.account), outfit = useStore((s) => s.profile.outfit), [tab, setTab] = useState<Tab>(way === 'goals' || way === 'party' || way === 'settings' ? way : me?.emailWaiting ? 'account' : 'history'), ref = useDialog(close, game);
  const tabs = useRef<HTMLElement>(null); useEffect(() => { const row = tabs.current, on = row?.querySelector<HTMLElement>('[aria-selected=true]'); if (row && on) row.scrollLeft = on.offsetLeft - row.offsetLeft - (row.clientWidth - on.offsetWidth) / 2; }, [tab, !!me]);
  return (
    <div className="scrim" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className={`house panel ${me ? 'clubhouse' : ''}`} role="dialog" aria-label={me ? 'Clubhouse' : 'Sign in'} ref={ref} tabIndex={-1}>
        <header>{me && <Head game={game} outfit={outfit} size={56} />}<div className="named"><h2>{me ? me.name : 'Sign in'}</h2>{me && <p>@{me.username} · {me.index === null ? 'No handicap yet' : <>Handicap <b>{indexText(me.index)}</b></>}</p>}</div>{me && <p className="purse"><Coin />{coinText(me.coins)}</p>}<button className="icon" aria-label="Close" onClick={close}><Close /></button></header>
        {me ? <>
          <nav role="tablist" aria-label="Clubhouse" ref={tabs}>{TABS.map(([id, name, Icon]) => { const n = id === 'friends' ? me.asking.length : id === 'party' ? me.invites.length : 0; return <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}><Icon />{name}{n > 0 && <i>{n}</i>}</button>; })}</nav>
          <div className="house-body" role="tabpanel">
            {tab === 'goals' && <Goals me={me} />}{tab === 'history' && <History game={game} me={me} />}{tab === 'friends' && <Friends game={game} me={me} join={join} />}{tab === 'golfers' && <GolferList pick={{ word: 'Play with', go: bring, in: [], room: true }} />}{tab === 'party' && <Party game={game} me={me} join={join} host={host} />}
            {tab === 'live' && <Live games={me.live} join={join} />}{tab === 'settings' && <SettingsFields game={game} />}{tab === 'account' && <Account me={me} close={close} />}
          </div>
        </> : <div className="house-body"><SignIn game={game} first={way === 'goals' || way === 'party' || way === 'settings' ? 'in' : way} done={close} toAccount={() => setTab('account')} /></div>}
      </div>
    </div>
  );
}

/** A key that came with the link, as in ?key=ABCD-EFGH, until an account has been made with it. */
export const keyGiven = (): string => keyText(new URLSearchParams(location.search).get('key') ?? '');
const keyText = (v: string): string => { const k = v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8); return k.length > 4 ? `${k.slice(0, 4)}-${k.slice(4)}` : k; };
const forgetKey = () => { const u = new URL(location.href); if (u.searchParams.has('key')) { u.searchParams.delete('key'); history.replaceState(null, '', u); } };
type Way = 'in' | 'new' | 'forgot';
function SignIn({ game, first, done, toAccount }: { game: Game; first: Way; done: () => void; toAccount: () => void }) {
  const [way, setWay] = useState<Way>(first), [user, setUser] = useState(''), [pass, setPass] = useState(''), [email, setEmail] = useState(''), [code, setCode] = useState(''), [sent, setSent] = useState(false), name = useStore((s) => s.profile.name), [shown, setShown] = useState(name), lasting = useStore((s) => s.lasting), mail = useStore((s) => s.mail), keyed = useStore((s) => s.keyed), [key, setKey] = useState(keyGiven), d = useAsk(), fresh = way === 'new';
  const inside = () => wearAccount((p, s) => { game.preview(p); game.applySettings(s); }), turn = (w: Way) => { setWay(w); setSent(false); setCode(''); setPass(''); d.clear(); };
  const send = () => d.run('forgot', { who: user }, () => setSent(true));
  const go = (e: FormEvent) => { e.preventDefault(); if (way === 'forgot') { if (sent) d.run('reset', { who: user, code, next: pass }, () => { inside(); toast('Your new password is set'); done(); }); else send(); } else d.run(way === 'new' ? 'signup' : 'signin', { username: user, password: pass, name: shown, ...(fresh ? { email, ...(keyed ? { key } : {}) } : {}) }, (r) => { if (fresh) forgetKey(); inside(); if (r.said) { toast(r.said); toAccount(); } else done(); }); };
  const secret = way !== 'in', warn = fresh && !lasting && <p className="warn">Test server: accounts are cleared whenever the game is updated or the server restarts.</p>;
  return (
    <form className="sign" onSubmit={go}>
      {way === 'forgot' ? <h3>Choose a new password</h3> : <div className="seg" role="radiogroup" aria-label="Account">{[false, true].map((f) => <button type="button" key={String(f)} role="radio" aria-checked={fresh === f} onClick={() => turn(f ? 'new' : 'in')}>{f ? 'New account' : 'I have an account'}</button>)}</div>}
      {fresh && keyed && <label className="field sign-key"><span>Sign-up key</span><input value={key} maxLength={9} placeholder="XXXX-XXXX" autoComplete="off" autoCapitalize="characters" spellCheck={false} required onChange={(e) => setKey(keyText(e.target.value))} /><small>The club gives these out. Each one makes one account.</small></label>}
      <label className="field"><span>{way === 'forgot' ? 'Username or email' : 'Username'}</span><input key={way === 'forgot' ? 'who' : 'user'} value={user} maxLength={way === 'forgot' ? 200 : 20} autoComplete="username" autoCapitalize="none" spellCheck={false} required readOnly={sent} onChange={(e) => setUser(e.target.value)} />{way === 'forgot' && !sent && <small>We send a code to the email you confirmed on your account.</small>}</label>
      {sent && <CodeField code={code} set={setCode} />}
      {(way !== 'forgot' || sent) && <label className="field"><span>{sent ? 'New password' : 'Password'}</span><input type="password" value={pass} minLength={secret ? 8 : undefined} autoComplete={secret ? 'new-password' : 'current-password'} required onChange={(e) => setPass(e.target.value)} />{secret && <small>At least 8 characters.{fresh && !mail ? ' This server cannot send email yet, so a forgotten password cannot be reset.' : ''}</small>}</label>}
      {fresh && mail && <label className="field"><span>Email, for a forgotten password</span><input type="email" value={email} maxLength={200} placeholder="you@gmail.com" autoComplete="email" onChange={(e) => setEmail(e.target.value)} /><small>Gmail or any other. Other players never see it. You can add it later.</small></label>}
      {fresh && <label className="field"><span>Name in the game</span><input value={shown} maxLength={16} placeholder="Golfer" autoComplete="nickname" onChange={(e) => setShown(e.target.value)} /><small>What other players see. Your username stays between you and your friends.</small></label>}
      {warn}
      <Note d={d} /><button className="btn primary big" disabled={d.busy}>{d.busy ? 'One moment…' : way === 'new' ? 'Create account' : way === 'in' ? 'Sign in' : sent ? 'Set new password' : 'Send me a code'}</button>
      {way === 'in' && mail && <button type="button" className="textlink" onClick={() => turn('forgot')}>Forgot your password?</button>}
      {way === 'forgot' && <div className="ends-row"><button type="button" className="textlink" onClick={() => turn('in')}>Back to sign in</button>{sent && <button type="button" className="textlink" disabled={d.busy} onClick={send}>Send another code</button>}</div>}
    </form>
  );
}
const CodeField = ({ code, set }: { code: string; set: (c: string) => void }) => <label className="field"><span>Code from the email</span><input value={code} maxLength={12} placeholder="ABCD-2345" autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false} required onChange={(e) => set(e.target.value.toUpperCase())} /></label>;

/** Coins, the goals of the day, and everything that pays. */
function Goals({ me }: { me: Me }) {
  useStore((s) => s.balance); const PAY = payNow(), rows: [string, number, number][] = [['Finish the round', ...PAY.finish], ['First round of the day, on top', PAY.first, PAY.first], ['Beat the computer golfers, or other members', ...PAY.beat], ['Finish under par', ...PAY.under], ['Your best round under par', ...PAY.record]];
  return <>
    <h3>Goals of the day</h3><GoalList daily={me.daily} />
    <h3>Every round</h3>
    <table className="pays"><thead><tr><th scope="col">Coins for</th><th scope="col">Nine</th><th scope="col">Eighteen</th></tr></thead><tbody>{rows.map(([what, a, b]) => <tr key={what}><th scope="row">{what}</th><td>{a}</td><td>{b}</td></tr>)}</tbody></table>
    <p className="soft">They add up. A round counts if you pick up on no more than {PICKUPS_MAX} holes of each nine.</p>
    <dl className="figures"><div><dt>Coins</dt><dd>{coinText(me.coins)}</dd></div><BestRounds bests={me.bests} /></dl>
  </>;
}
const day = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
function History({ game, me }: { game: Game; me: Me }) {
  const left = NINES_NEEDED - me.nines, [g, setG] = useState<GolferCard | null>(null);
  useEffect(() => { let on = true; ask('profile', { username: me.username }).then((r) => on && setG(r.golfer ?? null), () => undefined); return () => { on = false; }; }, [me.stats.rounds, me.stats.shots]);
  return <>
    {g && <GolferFacts game={game} g={{ ...g, last: [] }} />}
    {left > 0 && <p className="soft">A handicap needs three rounds of 18 or six of nine. {left} more {left === 1 ? 'nine' : 'nines'} to go.</p>}
    {me.rounds.length > 0 && <h3>Past rounds</h3>}{me.rounds.length ? <div className="scroller"><table className="past"><thead><tr><th scope="col">Date</th><th scope="col">Nine</th>{Array.from({ length: 9 }, (_, i) => <th scope="col" key={i}>{i + 1}<small>{i + 10}</small></th>)}<th scope="col">Total</th><th scope="col">With</th></tr></thead>
      <tbody>{me.rounds.map((r) => { const t = r.scores.reduce((a, b) => a + b, 0), nine = ROUTES[r.nine ?? 'front']; return <tr key={r.id}><th scope="row">{day(r.at)}</th><td className="with">{nine.name.replace(' Nine', '')}</td>{r.scores.map((s, i) => <td key={i} className={s < CARDS[nine.first + i].par ? 'under' : ''}>{s}</td>)}<td><b>{t}</b> {parText(t - cardOf(r.nine ?? 'front').par)}</td><td className="with">{r.with.join(', ') || 'Alone'}</td></tr>; })}</tbody></table></div>
      : <p className="soft">Rounds you finish while signed in are kept here, each nine on a line of its own. Play at least one shot on every hole.</p>}
  </>;
}

const venue = (v: string, r: Route) => (v === 'course' ? ROUTES[r].name : 'Driving range');
const whereText = (w: Whereabouts) => { const p = w.playing; return !p ? (w.online ? 'Online' : 'Offline') : `${venue(p.venue, p.route)}${p.hole ? `, hole ${p.hole}` : ''}${p.kind === 'alone' ? ', alone' : p.kind === 'private' ? ', private game' : ''}`; };
const Person = ({ game, f, children }: { game: Game; f: Friend; children?: ReactNode }) => <li className={f.online ? 'on' : ''}><Head game={game} outfit={f.outfit} size={44} online={f.online} /><span><b><button className="name-link" onClick={() => openProfile({ username: f.username })}>{f.name}</button></b><small>@{f.username} · {whereText(f)}</small></span><em>{f.index === null ? '' : indexText(f.index)}</em>{children}</li>;

function Friends({ game, me, join }: { game: Game; me: Me; join: (c: string) => void }) {
  const [who, setWho] = useState(''), [sure, setSure] = useState<string | null>(null), d = useAsk(), go = (what: string, username: string, after?: () => void) => d.run('friends', { do: what, username }, after);
  return <>
    <form className="ask" onSubmit={(e) => { e.preventDefault(); go('ask', who, () => setWho('')); }}><label className="field"><span>Add a friend by username</span><input value={who} maxLength={21} autoCapitalize="none" autoComplete="off" spellCheck={false} onChange={(e) => setWho(e.target.value)} /></label><button className="btn primary" disabled={d.busy || !who.trim()}>Ask</button></form><Note d={d} />
    <ul className="people">
      {me.asking.map((a) => <li key={a.username} className="on"><span><b>{a.name}</b><small>@{a.username} wants to be friends</small></span><button className="btn primary" onClick={() => go('accept', a.username)}>Accept</button><button className="btn" onClick={() => go('decline', a.username)}>Decline</button></li>)}
      {me.friends.map((f) => <Person key={f.username} game={game} f={f}>{f.playing?.room && <button className="btn primary" onClick={() => join(f.playing!.room!)}>Join</button>}{sure === f.username ? <button className="btn danger" onClick={() => { setSure(null); go('remove', f.username); }}>Remove {f.name}?</button> : <button className="btn" onClick={() => setSure(f.username)}>Remove</button>}</Person>)}
      {me.asked.map((a) => <li key={a.username}><span><b>{a.name}</b><small>@{a.username} · Not answered yet</small></span><button className="btn" onClick={() => go('cancel', a.username)}>Take back</button></li>)}
    </ul>{!me.friends.length && !me.asking.length && <p className="soft">Your username is <b>{me.username}</b>. Give it to people you play with.</p>}
  </>;
}
/** Places shown even while they are empty: as many as play a round together. */
const TABLE = PLAYERS_MAX;
function Party({ game, me, join, host }: { game: Game; me: Me; join: (c: string) => void; host: () => void }) {
  const d = useAsk(), mine = useStore((s) => s.profile.outfit), p = me.party, go = (what: string, more: object = {}) => d.run('party', { do: what, ...more }), free = me.friends.filter((f) => !p?.members.some((m) => m.username === f.username)), here = p?.members ?? [], spare = Math.max(0, TABLE - here.length - (p?.invited.length ?? 0));
  const seat = (f: { username: string; name: string; index: number | null; outfit?: Friend['outfit'] } & Partial<Friend>, you: boolean) => { const room = !you && f.playing?.room; return <li key={f.username} className="seat"><Head game={game} outfit={you ? mine : f.outfit} size={76} online={you || f.online} /><b><button className="name-link" onClick={() => openProfile({ username: f.username })}>{f.name}</button>{p?.leader === f.username && <span title="Started the party"><Crown /></span>}</b><small>{you ? 'You' : whereText(f as Friend)}</small>{room && <button className="btn primary" onClick={() => join(room)}>Join</button>}</li>; };
  return <>
    {me.invites.map((i) => <div className="invite" key={i.id}><span><b>{i.from}</b> invited you to a party</span><button className="btn primary" onClick={() => go('join', { id: i.id })}>Join</button><button className="btn" onClick={() => go('refuse', { id: i.id })}>No thanks</button></div>)}<Note d={d} />
    <h3>Your party{p && <button className="btn" onClick={() => go('leave')}>Leave party</button>}</h3>
    <ul className="seats">{p ? here.map((f) => seat(f, f.username === me.username)) : seat({ username: me.username, name: me.name, index: me.index }, true)}
      {p?.invited.map((name) => <li key={`i-${name}`} className="seat waiting"><Head game={game} outfit={me.friends.find((f) => f.name === name)?.outfit} size={76} /><b>{name}</b><small>Invited</small></li>)}
      {Array.from({ length: spare }, (_, i) => <li key={i} className="seat empty"><span className="head" style={{ '--d': '76px' } as React.CSSProperties}><span><Plus /></span></span><small>Open place</small></li>)}</ul>
    <div className="party-go"><p className="soft">Whichever game one of you starts, the rest can join it from here, private games included. Four play a round together, and a party holds up to ten.</p><button className="btn primary" onClick={host}>Set up our game</button></div>
    <h3>Invite friends</h3>{free.length ? <ul className="people">{free.map((f) => <Person key={f.username} game={game} f={f}><button className="btn" disabled={d.busy || p?.invited.includes(f.name)} onClick={() => go('invite', { username: f.username })}>{p?.invited.includes(f.name) ? 'Invited' : 'Invite'}</button></Person>)}</ul> : <p className="soft">{me.friends.length ? 'Everyone is here already.' : 'Add friends first, on the Friends tab.'}</p>}
  </>;
}
/** On the main menu: who is in the party, at a glance. */
export function PartyDock({ game, open }: { game: Game; open: () => void }) {
  const me = useStore((s) => s.account), mine = useStore((s) => s.profile.outfit), snug = useSnug(); if (!me) return null;
  const all = me.party?.members ?? [], others = all.filter((f) => f.username !== me.username), n = 1 + others.length, on = me.friends.filter((f) => f.online).length, asked = me.invites.length;
  const heads = <span className="dock-heads"><Head game={game} outfit={mine} size={snug ? 30 : 44} />{others.slice(0, snug ? 2 : 4).map((f) => <Head key={f.username} game={game} outfit={f.outfit} size={snug ? 30 : 44} online={f.online} />)}{!snug && Array.from({ length: Math.max(0, TABLE - n) }, (_, i) => <span key={i} className="head open" style={{ '--d': '44px' } as React.CSSProperties}><span><Plus /></span></span>)}</span>;
  const says = asked ? `${me.invites[0].from} invited you` : n > 1 ? `${n} in your party` : on ? `${on} ${on === 1 ? 'friend' : 'friends'} online` : 'Invite friends to play together';
  return <button type="button" className={`party-dock ${asked ? 'asked' : ''}`} aria-label={`Party: ${says}`} onClick={open}>{!snug && <span className="dock-title">Party</span>}{heads}{snug ? <span>Party</span> : <small>{says}</small>}{asked > 0 && <i>{asked}</i>}</button>;
}
function Live({ games, join }: { games: LiveGame[]; join: (c: string, watch?: boolean) => void }) {
  return games.length ? <ul className="people games">{games.map((g, i) => <li key={g.room ?? i} className="on"><span><b>{venue(g.venue, g.route)}</b><small>{g.players.map((p, j) => <Fragment key={j}>{j > 0 && ', '}{p.card ? <button className="name-link" onClick={() => openProfile({ card: p.card! })}>{p.name}</button> : p.name} ({p.status})</Fragment>)}</small></span><em>{g.players.filter((p) => p.status !== 'Watching').length}/{g.venue === 'course' ? PLAYERS_MAX : 10}</em>{g.room ? <>{g.venue === 'course' && <button className="btn" onClick={() => join(g.room!, true)}>Watch</button>}{!g.full && <button className="btn primary" onClick={() => join(g.room!)}>Join</button>}</> : <span className="soft">{g.full ? 'Full' : 'Private'}</span>}</li>)}</ul>
    : <p className="soft">Nobody is playing right now. Start a public game and others can find it here.</p>;
}
/** The address that gets a code when the password is forgotten. */
function Email({ me }: { me: Me }) {
  const mail = useStore((s) => s.mail), [open, setOpen] = useState(false), [email, setEmail] = useState(''), [pass, setPass] = useState(''), [code, setCode] = useState(''), d = useAsk(), done = () => { setOpen(false); setEmail(''); setPass(''); setCode(''); };
  if (!mail) return <p className="soft">This server cannot send email yet, so a forgotten password cannot be reset.</p>;
  return <>
    <p className={me.email ? 'soft' : 'warn'}>{me.email ? <>Email <b>{me.email}</b>. A code goes there if you forget your password.</> : 'No confirmed email yet. Add one, or a forgotten password cannot be reset.'} {!open && !me.emailWaiting && <button className="textlink" onClick={() => setOpen(true)}>{me.email ? 'Change it' : 'Add an email'}</button>}</p>
    {me.emailWaiting && !open && <form className="ask" onSubmit={(e) => { e.preventDefault(); d.run('email', { do: 'confirm', code }, done); }}><CodeField code={code} set={setCode} /><button className="btn primary" disabled={d.busy || code.length < 8}>Confirm</button><button type="button" className="btn" onClick={() => setOpen(true)}>Send again</button><p className="soft">Sent to {me.emailWaiting}. Look in spam too.</p></form>}
    {open && <form className="ask" onSubmit={(e) => { e.preventDefault(); d.run('email', { do: 'set', email, password: pass }, done); }}><input hidden readOnly autoComplete="username" value={me.username} /><label className="field"><span>Email, Gmail or any other</span><input type="email" value={email} maxLength={200} placeholder="you@gmail.com" autoComplete="email" required onChange={(e) => setEmail(e.target.value)} /></label><label className="field"><span>Your game password</span><input type="password" autoComplete="current-password" value={pass} required onChange={(e) => setPass(e.target.value)} /></label><button className="btn primary" disabled={d.busy || !email || !pass}>Send code</button>{me.email && <button type="button" className="btn" disabled={d.busy || !pass} onClick={() => d.run('email', { do: 'remove', password: pass }, done)}>Remove email</button>}<button type="button" className="btn" onClick={() => { done(); d.clear(); }}>Cancel</button></form>}<Note d={d} />
  </>;
}
function Account({ me, close }: { me: Me; close: () => void }) {
  const [name, setName] = useState(me.name), [old, setOld] = useState(''), [next, setNext] = useState(''), [gone, setGone] = useState<string | null>(null), a = useAsk(), b = useAsk(), c = useAsk(), lasting = useStore((s) => s.lasting);
  return <>
    <p className="soft">Username <b>{me.username}</b>, member since {day(me.since)}</p>{!lasting && <p className="warn">Test server: accounts are cleared whenever the game is updated or the server restarts.</p>}<Email me={me} />
    <form className="ask" onSubmit={(e) => { e.preventDefault(); a.run('me', { name }, () => wearAccount(() => undefined)); }}><label className="field"><span>Name in the game</span><input value={name} maxLength={16} onChange={(e) => setName(e.target.value)} /></label><button className="btn primary" disabled={a.busy || !name.trim() || name === me.name}>Save</button></form><Note d={a} />
    <form className="ask" onSubmit={(e) => { e.preventDefault(); b.run('password', { old, next }, () => { setOld(''); setNext(''); }); }}><input hidden readOnly autoComplete="username" value={me.username} /><label className="field"><span>Old password</span><input type="password" autoComplete="current-password" value={old} onChange={(e) => setOld(e.target.value)} /></label><label className="field"><span>New password</span><input type="password" autoComplete="new-password" minLength={8} value={next} onChange={(e) => setNext(e.target.value)} /></label><button className="btn" disabled={b.busy || !old || next.length < 8}>Change</button></form><Note d={b} />
    <div className="ends-row"><button className="btn" onClick={() => c.run('signout', {}, close)}>Sign out</button>{gone === null ? <button className="textlink" onClick={() => setGone('')}>Delete my account</button>
      : <form className="ask" onSubmit={(e) => { e.preventDefault(); c.run('delete', { password: gone }, close); }}><label className="field"><span>Password, to delete everything for good</span><input type="password" autoComplete="current-password" value={gone} onChange={(e) => setGone(e.target.value)} /></label><button className="btn danger" disabled={!gone || c.busy}>Delete</button></form>}</div><Note d={c} />
  </>;
}
