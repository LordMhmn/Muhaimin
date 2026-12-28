import { useEffect, useState } from 'react';
import { CARDS, ROUTES } from '../../shared/course';
import { parText } from '../../shared/round';
import { NPC_PRIZES, POOL_EACH, placeText, type Standing, type TourKind, type TourNow, type TourView } from '../../shared/tour';
import type { Game } from '../game/Game';
import { ask } from '../net/account';
import { useStore } from '../store';
import { openProfile } from './Profile';
import { Room, type Group } from './Room';
import { coinText } from './Goals';
import { Coin, Trophy } from './icons';

/** Days, hours or minutes, whichever says enough. */
export const spanText = (ms: number): string => { const m = Math.max(1, Math.ceil(ms / 60_000)), h = Math.floor(m / 60); return h >= 48 ? `${Math.floor(h / 24)} days` : h ? `${h} h ${m % 60} min` : `${m} min`; };
const RULES: Record<TourKind, string> = {
  npc: 'Nine holes against 48 computer golfers. The better half of the field makes the cut, and everyone who makes it is paid the moment they finish.',
  day: 'One nine for members, a new one every day. The better half is paid, and the pool grows with every card handed in.',
  week: 'Eighteen holes for members, Monday to Sunday. The better half is paid, and the pool grows with every card handed in.',
};
const PRIZE_ROWS = [1, 2, 3, 5, 10, NPC_PRIZES.length];
/** One line of a leaderboard. */
function Line({ s, holes, last }: { s: Standing; holes: number; last?: boolean }) {
  return <li className={`${s.you ? 'you' : ''} ${last ? 'cut' : ''}`}><i>{s.place}</i><span>{s.you ? <b>You</b> : s.seed !== undefined ? <button type="button" className="name-link" onClick={() => openProfile({ seed: s.seed! })}>{s.name}</button> : s.card ? <button type="button" className="name-link" onClick={() => openProfile({ card: s.card! })}>{s.name}</button> : s.name}</span>{s.coins ? <small className="won"><Coin />{coinText(s.coins)}</small> : <small>{s.thru >= holes ? 'Finished' : `${s.thru} of ${holes}`}</small>}<em className={s.par < 0 ? 'under' : ''}>{parText(s.par)}</em></li>;
}
const holesOf = (v: TourView) => ROUTES[v.route].last - ROUTES[v.route].first + 1;
/** The menu page: what is on, what it pays, and how it stands. */
export function Tours({ game, sign, off }: { game: Game; sign: () => void; off: () => void }) {
  const [all, setAll] = useState<TourView[] | null>(null), [bad, setBad] = useState<string | null>(null), [at, setAt] = useState<string>('npc'), [now, setNow] = useState(Date.now);
  const me = useStore((s) => s.account), joining = useStore((s) => s.joining), error = useStore((s) => s.menuError);
  useEffect(() => {
    let on = true; const look = () => ask('tours').then((r) => { if (on) { setAll(r.tours ?? []); setNow(Date.now()); setBad(null); } }).catch((e: Error) => { if (on) setBad(e.message); });
    void look(); const id = setInterval(look, 20_000); return () => { on = false; clearInterval(id); };
  }, [me?.username]);
  // The newest of each kind goes by its kind, so that the page stays on it when one closes and the next one opens.
  const seen = new Set<string>(), list = (all ?? []).map((v) => { const key = seen.has(v.kind) ? v.id : v.kind; seen.add(v.kind); return { key, v }; });
  const groups: Group<string>[] = [{ name: 'Tournaments', kinds: list.length ? list.map(({ key, v }) => [key, `${v.name}${key === v.id ? ', to finish' : ''}`] as const) : [['npc', 'Tournaments']] }];
  const v = (list.find((l) => l.key === at) ?? list[0])?.v, holes = v ? holesOf(v) : 9, mine = v?.mine ?? null, closed = !!v && v.closes <= now;
  const profile = useStore((s) => s.profile), enter = () => { if (!v) return; off(); void game.play('tour', profile, 'course', undefined, undefined, false, v.id); };
  return (
    <Room name="Tournaments" groups={groups} at={list.some((l) => l.key === at) ? at : list[0]?.key ?? 'npc'} go={setAt} title={v?.name ?? 'Tournaments'} side={v && <span className="soft">{closed ? 'Closed to new players' : `Closes in ${spanText(v.closes - now)}`}</span>}
      foot={v && <>
        <div className="foot-words">{!me ? <span className="soft">Members only. An account is free.</span> : !mine ? <><b>One card, one try</b><small className="soft">You can leave and carry on later, but not start again.</small></> : mine.done ? <Result mine={mine} v={v} /> : <><b>{mine.thru ? `${parText(mine.par)} after ${mine.thru} of ${holes}` : 'Your card is open'}</b><small className="soft">{mine.out ? 'Too many holes picked up to be placed' : mine.thru && mine.place ? `${placeText(mine.place)} of ${v.players}` : 'Nothing finished yet'}</small></>}</div>
        {!me ? <button type="button" className="btn primary" onClick={sign}>Sign in</button> : !mine?.done && <button type="button" className="btn primary" disabled={joining} onClick={enter}>{joining ? 'Joining…' : mine ? 'Carry on' : 'Enter'}</button>}
        {error && <p className="error" role="alert">{error}</p>}</>}>
      {bad && !v && <p className="error" role="alert">{bad}</p>}{!all && !bad && <p className="soft">One moment…</p>}
      {v && <div className="tour">
        <div className="tour-pool"><Trophy /><p><b><Coin />{coinText(v.pool)}</b><small>prize pool{v.kind === 'npc' ? '' : ' so far'}, {coinText(v.first)} to the winner</small></p></div>
        <p className="soft">{ROUTES[v.route].name}, par {CARDS.slice(ROUTES[v.route].first, ROUTES[v.route].last + 1).reduce((s, h) => s + h.par, 0)}. {RULES[v.kind]}</p>
        {v.kind === 'npc' && !mine?.thru ? <><h3>What it pays</h3><ul className="board pays-list">{PRIZE_ROWS.map((n) => <li key={n}><span>{n === NPC_PRIZES.length ? 'Last to make the cut' : placeText(n)}</span><small className="won"><Coin />{coinText(NPC_PRIZES[n - 1])}</small></li>)}</ul><p className="soft">Those level on the same score share the prizes for their places. {mine ? '' : 'The leaderboard moves along with you, hole by hole.'}</p></>
          : <><h3>Leaderboard</h3>{v.board.length ? <ul className="board">{v.board.map((s, i) => <Line key={i} s={s} holes={holes} last={i + 1 < v.board.length && s.place <= v.places && v.board[i + 1].place > v.places} />)}</ul> : <p className="soft">Nobody has finished a hole yet. Each finisher adds {POOL_EACH[v.kind === 'week' ? 'week' : 'day']} coins to the pool.</p>}{v.board.length > 1 && <p className="soft">The line marks the cut.</p>}</>}
        {v.last.length > 0 && <><h3>{v.kind === 'day' ? 'Yesterday' : 'Last week'}</h3><ul className="board">{v.last.map((s, i) => <li key={i}><i>{i + 1}</i><span>{s.name}</span><em className={s.par < 0 ? 'under' : ''}>{parText(s.par)}</em></li>)}</ul></>}
      </div>}
    </Room>
  );
}
function Result({ mine, v }: { mine: NonNullable<TourView['mine']>; v: TourView }) {
  return <><b>{mine.out ? `Finished at ${parText(mine.par)}` : `${placeText(mine.place)} of ${v.players}, at ${parText(mine.par)}`}</b><small className="soft">{mine.out ? 'Too many holes picked up to be placed' : mine.coins === null ? 'Prizes are paid once it has closed' : mine.coins ? `You won ${coinText(mine.coins)} coins` : 'Missed the cut'}</small></>;
}

/** Where a player stands, in words. */
export function standText(t: TourNow): string {
  const me = t.board.find((s) => s.you); if (t.out || !me) return t.out ? 'Not placed: too many holes picked up' : 'Play a hole to be placed'; if (!me.thru) return `The best ${t.places} of ${t.players} are paid`;
  const by = t.cut === null ? 0 : me.par - t.cut; if (t.done && t.paid !== null) return t.paid ? `You won ${coinText(t.paid!)} coins` : `Missed the cut by ${by}`; if (t.kind !== 'npc' && t.players === 1) return 'The first card in';
  return by > 0 ? `${by} outside the cut` : by < 0 ? `Inside the cut by ${-by}` : 'Right on the cut';
}
/** While playing: the place held, and a tap for the leaders and the names around it. */
export function TourBoard() {
  const t = useStore((s) => s.tour), [open, setOpen] = useState(() => Math.min(innerWidth, innerHeight) > 520); if (!t) return null;
  const k = t.board.findIndex((s) => s.you), me = t.board[k], begun = !!me?.thru || t.kind !== 'npc', rows = begun ? t.board.map((s, i) => ({ s, i })).filter(({ i }) => i < 3 || Math.abs(i - k) <= (k < 5 ? 2 : 1)) : [];
  return (
    <section className="roster panel tour-now" aria-label={`Leaderboard: ${t.name}`}>
      <button className="roster-toggle" aria-expanded={open} onClick={() => setOpen(!open)}><Trophy /><b>{me?.thru ? placeText(me.place) : t.name}</b><span className="keep-on">{me?.thru ? `of ${t.players}` : ''}</span></button>
      {open && <>
        {rows.length > 0 && <ol>{rows.map(({ s, i }, n) => <li key={i} className={`${s.you ? 'you' : ''} ${n && rows[n - 1].i < i - 1 ? 'gap' : ''} ${i && Math.abs(i - k) > 1 ? 'far' : ''}`}><i>{s.place}</i><span>{s.you ? 'You' : s.name}</span><em className={s.par < 0 ? 'under' : ''}>{parText(s.par)}</em></li>)}</ol>}
        <p role="status">{standText(t)}{t.done && t.paid === null ? '. Prizes are paid once it has closed' : ''}</p></>}
    </section>
  );
}
