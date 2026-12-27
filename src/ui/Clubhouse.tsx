import { useState, type FormEvent, type ReactNode } from 'react';
import type { Friend, LiveGame, Me, Whereabouts } from '../../shared/account';
import { CARDS } from '../../shared/course';
import { NINES_NEEDED, indexText } from '../../shared/handicap';
import { parText } from '../../shared/round';
import type { Game } from '../game/Game';
import { ask, wearAccount } from '../net/account';
import { useStore } from '../store';
import { useDialog } from './Hud';
import { SettingsFields } from './SettingsSheet';
import { Close } from './icons';

const TABS = [['history', 'History'], ['friends', 'Friends'], ['party', 'Party'], ['live', 'Live now'], ['settings', 'Settings'], ['account', 'Account']] as const;
type Tab = (typeof TABS)[number][0];
interface Doing { busy: boolean; error: string | null; said: string | null; run: (path: string, body: unknown, after?: () => void) => void }
function useAsk(): Doing {
  const [s, set] = useState<{ busy: boolean; error: string | null; said: string | null }>({ busy: false, error: null, said: null });
  return { ...s, run: (path, body, after) => { set({ busy: true, error: null, said: null }); ask(path, body).then((r) => { set({ busy: false, error: null, said: r.said ?? null }); after?.(); }, (e: Error) => set({ busy: false, error: e.message, said: null })); } };
}
const Note = ({ d }: { d: Doing }) => <>{d.error && <p className="error" role="alert">{d.error}</p>}{d.said && <p className="said" role="status">{d.said}</p>}</>;

/** Everything that belongs to a player rather than to a game. */
export function Clubhouse({ game, close, join }: { game: Game; close: () => void; join: (code: string) => void }) {
  const me = useStore((s) => s.account), [tab, setTab] = useState<Tab>('history'), ref = useDialog(close, game);
  return (
    <div className="scrim" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="house panel" role="dialog" aria-label={me ? 'Clubhouse' : 'Sign in'} ref={ref} tabIndex={-1}>
        <header><h2>{me ? me.name : 'Sign in'}</h2>{me && <p>{me.index === null ? 'No handicap yet' : <>Handicap <b>{indexText(me.index)}</b></>}</p>}<button className="icon" aria-label="Close" onClick={close}><Close /></button></header>
        {me ? <>
          <nav role="tablist" aria-label="Clubhouse">{TABS.map(([id, name]) => { const n = id === 'friends' ? me.asking.length : id === 'party' ? me.invites.length : 0; return <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{name}{n > 0 && <i>{n}</i>}</button>; })}</nav>
          <div className="house-body" role="tabpanel">
            {tab === 'history' && <History me={me} />}{tab === 'friends' && <Friends me={me} join={join} />}{tab === 'party' && <Party me={me} join={join} />}
            {tab === 'live' && <Live games={me.live} join={join} />}{tab === 'settings' && <SettingsFields game={game} />}{tab === 'account' && <Account me={me} close={close} />}
          </div>
        </> : <div className="house-body"><SignIn game={game} /></div>}
      </div>
    </div>
  );
}

function SignIn({ game }: { game: Game }) {
  const [fresh, setFresh] = useState(false), [user, setUser] = useState(''), [pass, setPass] = useState(''), name = useStore((s) => s.profile.name), [shown, setShown] = useState(name), lasting = useStore((s) => s.lasting), d = useAsk();
  const go = (e: FormEvent) => { e.preventDefault(); d.run(fresh ? 'signup' : 'signin', { username: user, password: pass, name: shown }, () => wearAccount((p, s) => { game.preview(p); game.applySettings(s); })); };
  return (
    <form className="sign" onSubmit={go}>
      <div className="seg" role="radiogroup" aria-label="Account">{[false, true].map((f) => <button type="button" key={String(f)} role="radio" aria-checked={fresh === f} onClick={() => setFresh(f)}>{f ? 'New account' : 'I have an account'}</button>)}</div>
      <label className="field"><span>Username</span><input value={user} maxLength={20} autoComplete="username" autoCapitalize="none" spellCheck={false} required onChange={(e) => setUser(e.target.value)} /></label>
      <label className="field"><span>Password</span><input type="password" value={pass} minLength={fresh ? 8 : undefined} autoComplete={fresh ? 'new-password' : 'current-password'} required onChange={(e) => setPass(e.target.value)} />{fresh && <small>At least 8 characters. There is no email on the account, so a forgotten password cannot be reset.</small>}</label>
      {fresh && <label className="field"><span>Name in the game</span><input value={shown} maxLength={16} placeholder="Golfer" autoComplete="nickname" onChange={(e) => setShown(e.target.value)} /><small>What other players see. Your username stays between you and your friends.</small></label>}
      {fresh && !lasting && <p className="warn">Test server: accounts are cleared whenever the game is updated or the server restarts.</p>}
      <Note d={d} /><button className="btn primary big" disabled={d.busy}>{d.busy ? 'One moment…' : fresh ? 'Create account' : 'Sign in'}</button>
    </form>
  );
}

const day = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
function History({ me }: { me: Me }) {
  const left = NINES_NEEDED - me.nines, par = CARDS.reduce((s, c) => s + c.par, 0);
  return <>
    <dl className="figures">
      <div><dt>Handicap index</dt><dd>{indexText(me.index)}</dd></div><div><dt>Nines finished</dt><dd>{me.stats.rounds}</dd></div>
      <div><dt>Shots played</dt><dd>{me.stats.shots}</dd></div><div><dt>Longest shot</dt><dd>{me.stats.longest ? `${Math.round(me.stats.longest)} m` : 'None'}</dd></div>
    </dl>
    {left > 0 && <p className="soft">A handicap needs three rounds of 18 or six of nine. {left} more {left === 1 ? 'nine' : 'nines'} to go.</p>}
    {me.rounds.length ? <div className="scroller"><table className="past"><thead><tr><th scope="col">Date</th>{CARDS.map((c) => <th scope="col" key={c.n}>{c.n}</th>)}<th scope="col">Total</th><th scope="col">With</th></tr></thead>
      <tbody>{me.rounds.map((r) => { const t = r.scores.reduce((a, b) => a + b, 0); return <tr key={r.id}><th scope="row">{day(r.at)}</th>{r.scores.map((s, i) => <td key={i} className={s < CARDS[i].par ? 'under' : ''}>{s}</td>)}<td><b>{t}</b> {parText(t - par)}</td><td className="with">{r.with.join(', ') || 'Alone'}</td></tr>; })}</tbody></table></div>
      : <p className="soft">Rounds you finish on the Mountain Nine while signed in are kept here. Play at least one shot on every hole.</p>}
  </>;
}

const venue = (v: string) => (v === 'course' ? 'Mountain Nine' : 'Driving range');
const whereText = (w: Whereabouts) => { const p = w.playing; return !p ? (w.online ? 'Online' : 'Offline') : `${venue(p.venue)}${p.hole ? `, hole ${p.hole}` : ''}${p.kind === 'alone' ? ', alone' : p.kind === 'private' ? ', private game' : ''}`; };
const Person = ({ f, children }: { f: Friend; children?: ReactNode }) => <li className={f.online ? 'on' : ''}><span><b>{f.name}</b><small>@{f.username} · {whereText(f)}</small></span><em>{f.index === null ? '' : indexText(f.index)}</em>{children}</li>;

function Friends({ me, join }: { me: Me; join: (c: string) => void }) {
  const [who, setWho] = useState(''), [sure, setSure] = useState<string | null>(null), d = useAsk(), go = (what: string, username: string, after?: () => void) => d.run('friends', { do: what, username }, after);
  return <>
    <form className="ask" onSubmit={(e) => { e.preventDefault(); go('ask', who, () => setWho('')); }}><label className="field"><span>Add a friend by username</span><input value={who} maxLength={21} autoCapitalize="none" autoComplete="off" spellCheck={false} onChange={(e) => setWho(e.target.value)} /></label><button className="btn primary" disabled={d.busy || !who.trim()}>Ask</button></form><Note d={d} />
    <ul className="people">
      {me.asking.map((a) => <li key={a.username} className="on"><span><b>{a.name}</b><small>@{a.username} wants to be friends</small></span><button className="btn primary" onClick={() => go('accept', a.username)}>Accept</button><button className="btn" onClick={() => go('decline', a.username)}>Decline</button></li>)}
      {me.friends.map((f) => <Person key={f.username} f={f}>{f.playing?.room && <button className="btn primary" onClick={() => join(f.playing!.room!)}>Join</button>}{sure === f.username ? <button className="btn danger" onClick={() => { setSure(null); go('remove', f.username); }}>Remove {f.name}?</button> : <button className="btn" onClick={() => setSure(f.username)}>Remove</button>}</Person>)}
      {me.asked.map((a) => <li key={a.username}><span><b>{a.name}</b><small>@{a.username} · Not answered yet</small></span><button className="btn" onClick={() => go('cancel', a.username)}>Take back</button></li>)}
    </ul>{!me.friends.length && !me.asking.length && <p className="soft">Your username is <b>{me.username}</b>. Give it to people you play with.</p>}
  </>;
}
function Party({ me, join }: { me: Me; join: (c: string) => void }) {
  const d = useAsk(), p = me.party, go = (what: string, more: object = {}) => d.run('party', { do: what, ...more }), free = me.friends.filter((f) => !p?.members.some((m) => m.username === f.username));
  return <>
    {me.invites.map((i) => <div className="invite" key={i.id}><span><b>{i.from}</b> invited you to a party</span><button className="btn primary" onClick={() => go('join', { id: i.id })}>Join</button><button className="btn" onClick={() => go('refuse', { id: i.id })}>No thanks</button></div>)}<Note d={d} />
    {p ? <><h3>Your party <button className="btn" onClick={() => go('leave')}>Leave party</button></h3>
      <ul className="people">{p.members.map((f) => <Person key={f.username} f={f}>{f.username !== me.username && f.playing?.room && <button className="btn primary" onClick={() => join(f.playing!.room!)}>Join</button>}</Person>)}</ul>
      {p.invited.length > 0 && <p className="soft">Waiting for {p.invited.join(', ')}</p>}<p className="soft">Someone starts a game, private or public, and everyone in the party can join it from here.</p></>
      : <p className="soft">A party keeps friends together: whichever game one of you starts, the rest can join it from here, private games included.</p>}
    <h3>Invite friends</h3>{free.length ? <ul className="people">{free.map((f) => <Person key={f.username} f={f}><button className="btn" disabled={d.busy || p?.invited.includes(f.name)} onClick={() => go('invite', { username: f.username })}>{p?.invited.includes(f.name) ? 'Invited' : 'Invite'}</button></Person>)}</ul> : <p className="soft">{me.friends.length ? 'Everyone is here already.' : 'Add friends first, on the Friends tab.'}</p>}
  </>;
}
function Live({ games, join }: { games: LiveGame[]; join: (c: string) => void }) {
  return games.length ? <ul className="people games">{games.map((g, i) => <li key={g.room ?? i} className="on"><span><b>{venue(g.venue)}</b><small>{g.players.map((p) => `${p.name} (${p.status})`).join(', ')}</small></span><em>{g.players.length}/10</em>{g.room ? <button className="btn primary" onClick={() => join(g.room!)}>Join</button> : <span className="soft">{g.full ? 'Full' : 'Private'}</span>}</li>)}</ul>
    : <p className="soft">Nobody is playing right now. Start a public game and others can find it here.</p>;
}
function Account({ me, close }: { me: Me; close: () => void }) {
  const [name, setName] = useState(me.name), [old, setOld] = useState(''), [next, setNext] = useState(''), [gone, setGone] = useState<string | null>(null), a = useAsk(), b = useAsk(), c = useAsk(), lasting = useStore((s) => s.lasting);
  return <>
    <p className="soft">Username <b>{me.username}</b>, member since {day(me.since)}</p>{!lasting && <p className="warn">Test server: accounts are cleared whenever the game is updated or the server restarts.</p>}
    <form className="ask" onSubmit={(e) => { e.preventDefault(); a.run('me', { name }, () => wearAccount(() => undefined)); }}><label className="field"><span>Name in the game</span><input value={name} maxLength={16} onChange={(e) => setName(e.target.value)} /></label><button className="btn primary" disabled={a.busy || !name.trim() || name === me.name}>Save</button></form><Note d={a} />
    <form className="ask" onSubmit={(e) => { e.preventDefault(); b.run('password', { old, next }, () => { setOld(''); setNext(''); }); }}><input hidden readOnly autoComplete="username" value={me.username} /><label className="field"><span>Old password</span><input type="password" autoComplete="current-password" value={old} onChange={(e) => setOld(e.target.value)} /></label><label className="field"><span>New password</span><input type="password" autoComplete="new-password" minLength={8} value={next} onChange={(e) => setNext(e.target.value)} /></label><button className="btn" disabled={b.busy || !old || next.length < 8}>Change</button></form><Note d={b} />
    <div className="ends-row"><button className="btn" onClick={() => c.run('signout', {}, close)}>Sign out</button>{gone === null ? <button className="textlink" onClick={() => setGone('')}>Delete my account</button>
      : <form className="ask" onSubmit={(e) => { e.preventDefault(); c.run('delete', { password: gone }, close); }}><label className="field"><span>Password, to delete everything for good</span><input type="password" autoComplete="current-password" value={gone} onChange={(e) => setGone(e.target.value)} /></label><button className="btn danger" disabled={!gone || c.busy}>Delete</button></form>}</div><Note d={c} />
  </>;
}
