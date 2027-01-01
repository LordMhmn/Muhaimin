import { useEffect, useState } from 'react';
import { CARDS, ROUTES, SITES, isEighteen, siteOn, type Route } from '../../shared/course';
import { parText } from '../../shared/round';
import { ENTRANTS_MIN, boardOf, openOf, placeText, type Standing, type TourNow, type TourView } from '../../shared/tour';
import { skyName } from '../../shared/sky';
import type { Game } from '../game/Game';
import { ask } from '../net/account';
import { setState, useStore } from '../store';
import { openProfile } from './Profile';
import { Room, type Group } from './Room';
import { coinText } from './Goals';
import { Coin, Trophy } from './icons';

/** Days, hours or minutes, whichever says enough. */
export const spanText = (ms: number): string => { const m = Math.max(1, Math.ceil(ms / 60_000)), h = Math.floor(m / 60); return h >= 48 ? `${Math.floor(h / 24)} days` : h ? `${h} h ${m % 60} min` : `${m} min`; };
const FIELD_TEXT = { easy: 'club golfers', medium: 'good amateurs', hard: 'the best players around' };
/** The course, and which part of it. */
const placeOf = (r: Route): string => (isEighteen(r) ? `${SITES[siteOn(r)].name}, eighteen holes` : `${SITES[siteOn(r)].name}, ${ROUTES[r].name}`);
const numbered = (n: number) => ['None', 'One', 'Two', 'Three', 'Four', 'Five'][n] ?? `${n}`;
/** What leaving does, said wherever it matters. */ export const LEAVING = 'If you leave before the last hole, that try is lost and the fee is not returned. If your connection drops you have 15 minutes to come back.';
/** A moment in the player's own time. */ export const whenText = (ms: number): string => new Date(ms).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const rulesOf = (v: TourView): string => v.kind === 'host' ? `Hosted by the club, and everybody plays the same course. ${v.fee ? `Every ${coinText(v.fee)} coin entry fee is added to the pool.` : 'It is free to enter.'} ${v.winners === 1 ? 'The winner takes it all.' : `The first ${numbered(v.winners!).toLowerCase()} share it, the winner most.`} ${v.tries === 1 ? 'One try each.' : `Up to ${numbered(v.tries).toLowerCase()} tries${v.fee ? ', each with its own fee' : ''}. Your best round counts.`} It needs ${ENTRANTS_MIN} players${v.fee ? ': if nobody else enters, your fee comes back' : ''}. Prizes are paid about two hours after it closes.`
  : v.level ? `Nine holes against 48 ${FIELD_TEXT[v.level]}${openOf(v) ? ` with handicaps from ${openOf(v)!.from} to ${openOf(v)!.to}` : ''}. The better half makes the cut, and everyone who makes it is paid the moment they finish. ${v.tries === 1 ? 'One play' : `${numbered(v.tries)} plays`} a day, each with its own fee and its own field.`
  : `${v.kind === 'day' ? 'Everybody plays the same nine, on a new course every day.' : 'Everybody plays the same course, Monday to Sunday, and a new one the week after.'} Every ${coinText(v.fee)} coin entry fee is added to the pool. The ${v.kind === 'day' ? 'first three' : 'first five'} share it, the winner most. ${v.tries === 1 ? 'One try each.' : `Up to ${numbered(v.tries).toLowerCase()} tries, each with its own fee. Your best round counts.`} It needs ${ENTRANTS_MIN} players: if nobody else enters, your fee comes back.`;
/** The prizes worth listing: all of them, or of a long list the ones that tell the story. */
const rowsOf = (v: TourView): number[] => (v.prizes.length <= 5 ? v.prizes.map((_, i) => i + 1) : [1, 2, 3, 5, 10, v.prizes.length]);
/** One line of a leaderboard. */
function Line({ s, holes, last }: { s: Standing; holes: number; last?: boolean }) {
  return <li className={`${s.you ? 'you' : ''} ${last ? 'cut' : ''}`}><i>{s.place}</i><span>{s.you ? <b>You</b> : s.seed !== undefined ? <button type="button" className="name-link" onClick={() => openProfile({ seed: s.seed! })}>{s.name}</button> : s.card ? <button type="button" className="name-link" onClick={() => openProfile({ card: s.card! })}>{s.name}</button> : s.name}</span>{s.coins ? <small className="won"><Coin />{coinText(s.coins)}</small> : <small>{s.thru >= holes ? 'Finished' : `${s.thru} of ${holes}`}</small>}<em className={s.par < 0 ? 'under' : ''}>{parText(s.par)}</em></li>;
}
const holesOf = (v: TourView) => ROUTES[v.route].last - ROUTES[v.route].first + 1;
/** The menu page: what is on, what it pays, and how it stands. */
export function Tours({ game, sign, off }: { game: Game; sign: () => void; off: () => void }) {
  const [all, setAll] = useState<TourView[] | null>(null), [bad, setBad] = useState<string | null>(null), asked = useStore((s) => s.tourAt), [at, setAt] = useState<string>(asked ?? ''), [now, setNow] = useState(Date.now);
  const me = useStore((s) => s.account), joining = useStore((s) => s.joining), error = useStore((s) => s.menuError);
  useEffect(() => {
    let on = true; const look = () => ask('tours').then((r) => { if (on) { setAll(r.tours ?? []); setNow(Date.now()); setBad(null); } }).catch((e: Error) => { if (on) setBad(e.message); });
    void look(); const id = setInterval(look, 20_000); return () => { on = false; clearInterval(id); };
  }, [me?.username]);
  // The newest of each kind goes by its kind, so that the page stays on it when one closes and the next one opens.
  const seen = new Set<string>(), list = (all ?? []).map((v) => { const own = v.kind === 'host' ? v.id : boardOf(v), key = seen.has(own) || (v.level && v.site === undefined) ? v.id : own; seen.add(own); return { key, v }; });
  const kinds = (...k: TourView['kind'][]) => list.filter(({ v }) => k.includes(v.kind)).map(({ key, v }) => [key, `${key === v.id && v.kind !== 'host' ? 'Last ' : ''}${v.name}`] as const), hosted = kinds('host'), first = hosted[0]?.[0] ?? list[0]?.key ?? '';
  useEffect(() => { if (asked) setAt(asked); }, [asked]); const go = (k: string) => { setAt(k); setState({ tourAt: k }); };
  const groups: Group<string>[] = list.length ? [...(hosted.length ? [{ name: 'Hosted by the club', kinds: hosted }] : []), { name: 'Against the computer', kinds: kinds('npc') }, { name: 'Members’ cups', kinds: kinds('day', 'week') }] : [{ name: 'Tournaments', kinds: [['', 'Tournaments']] }];
  const v = (list.find((l) => l.key === at) ?? list.find((l) => l.key === first))?.v, holes = v ? holesOf(v) : 9, mine = v?.mine ?? null, going = !!mine && !mine.done && !mine.void, left = v ? v.tries - v.used : 0, poor = !!v && v.fee > (me?.coins ?? 0), closed = !!v && v.closes <= now, soon = !!v && v.opens > now;
  const settings = useStore((s) => s.settings), profile = useStore((s) => s.profile), enter = () => { if (!v) return; setState({ tourAt: list.find((l) => l.v === v)!.key }); off(); void game.play('tour', profile, 'course', undefined, undefined, false, v.id); };
  return (
    <Room name="Tournaments" groups={groups} at={list.some((l) => l.key === at) ? at : first} go={go} title={v?.name ?? 'Tournaments'} side={v && <span className="soft">{soon ? `Opens in ${spanText(v.opens - now)}` : closed ? v.kind === 'host' ? 'Closed' : 'Closed to new players' : `Closes in ${spanText(v.closes - now)}`}</span>}
      foot={v && <>
        <div className="foot-words">{!me ? <span className="soft">Members only. An account is free.</span> : going ? <><b>{mine.thru ? `${parText(mine.par)} after ${mine.thru} of ${holes}` : 'Your card is open'}</b><small className="soft">{mine.out ? 'Too many holes picked up to be placed' : mine.thru && mine.place ? `${placeText(mine.place)} of ${v.players}` : 'Nothing finished yet'}</small></>
          : soon ? <><b>Opens {whenText(v.opens)}</b><small className="soft">{v.fee ? `${coinText(v.fee)} coins to enter` : 'Free to enter'}</small></> : !mine && closed ? <span className="soft">You did not play in this one.</span>
          : mine ? <Result mine={mine} v={v} left={left} closed={closed} /> : <><b>{v.fee ? `${coinText(v.fee)} coins to enter` : 'Free to enter'}</b><small className="soft">{poor ? `You have ${coinText(me.coins ?? 0)}` : v.tries === 1 ? 'One try only' : `${numbered(v.tries)} tries`}</small></>}</div>
        {!me ? <button type="button" className="btn primary" onClick={sign}>Sign in</button> : (going || (left > 0 && !closed && !soon)) && <button type="button" className="btn primary" disabled={joining || (!going && poor)} onClick={enter}>{joining ? 'Joining…' : going ? 'Carry on' : mine ? 'Play again' : 'Enter'}</button>}
        {error && <p className="error" role="alert">{error}</p>}</>}>
      {bad && !v && <p className="error" role="alert">{bad}</p>}{!all && !bad && <p className="soft">One moment…</p>}
      {v && <div className="tour">
        {v.kind === 'host' && <h3 className="snug-name">{v.name}</h3>}
        <div className="tour-pool"><Trophy /><p><b><Coin />{coinText(v.pool)}</b><small>{v.level ? 'prize pool' : `prize pool, ${v.entered === 1 ? '1 player' : `${v.entered} players`} in`}, {coinText(v.prizes[0])} to the winner</small></p></div>
        {v.word && <p>{v.word}</p>}{v.kind === 'host' && <p className="soft">{closed ? 'It was' : 'It is'} open from <b>{whenText(v.opens)}</b> to <b>{whenText(v.closes)}</b>, your time.</p>}
        <p className="soft"><b>{placeOf(v.route)}</b>, par {CARDS.slice(ROUTES[v.route].first, ROUTES[v.route].last + 1).reduce((s, h) => s + h.par, 0)}. {rulesOf(v)}</p>
        {v.next && <p className="soft">{v.kind === 'day' ? 'Tomorrow' : 'Next week'}: {SITES[siteOn(v.next)].name}.</p>}
        <p className="soft"><b>Weather: {skyName(v.sky).toLowerCase()}.</b> {LEAVING}</p>
        <label className="switch"><input type="checkbox" checked={settings.crowd} onChange={(e) => game.applySettings({ ...settings, crowd: e.target.checked })} /><span>Spectators follow your round</span></label>
        {(!v.level || !mine?.thru || mine.void) && <><h3>What it pays</h3><ul className="board pays-list">{rowsOf(v).map((n) => <li key={n}><span>{v.level && n === v.prizes.length ? 'Last to make the cut' : placeText(n)}</span><small className="won"><Coin />{coinText(v.prizes[n - 1])}</small></li>)}</ul><p className="soft">Those level on the same score share the prizes for their places.</p></>}
        {(!v.level || (!!mine?.thru && !mine.void)) && <><h3>Leaderboard</h3>{v.board.length ? <ul className="board">{v.board.map((s, i) => <Line key={i} s={s} holes={holes} last={i + 1 < v.board.length && s.place <= v.places && v.board[i + 1].place > v.places} />)}</ul> : <p className="soft">Nobody has finished a hole yet.</p>}{v.board.length > v.places && <p className="soft">{v.level ? 'The line marks the cut.' : 'Those above the line win.'}</p>}</>}
        {v.last.length > 0 && <><h3>{v.kind === 'day' ? 'Yesterday' : 'Last week'}</h3><ul className="board">{v.last.map((s, i) => <li key={i}><i>{i + 1}</i><span>{s.name}</span><em className={s.par < 0 ? 'under' : ''}>{parText(s.par)}</em></li>)}</ul></>}
      </div>}
    </Room>
  );
}
function Result({ mine, v, left, closed }: { mine: NonNullable<TourView['mine']>; v: TourView; left: number; closed: boolean }) {
  const more = left > 0 && !closed ? `${left === 1 ? 'One try' : `${numbered(left)} tries`} left, ${coinText(v.fee)} coins` : '', won = mine.void ? 'You left in the middle, so it does not count' : mine.out ? 'Too many holes picked up to be placed' : mine.coins === null ? 'Prizes are paid once it has closed' : mine.coins ? `You won ${coinText(mine.coins)} coins` : v.level ? 'Missed the cut' : 'No prize this time';
  return <><b>{mine.void ? 'Entry lost' : mine.out ? `Finished at ${parText(mine.par)}` : `${placeText(mine.place)} of ${v.players}, at ${parText(mine.par)}`}</b><small className="soft">{more ? `${won}. ${more}` : won}</small></>;
}

/** Where a player stands, in words. */
export function standText(t: TourNow): string {
  const me = t.board.find((s) => s.you); if (t.out || !me) return t.out ? 'Not placed: too many holes picked up' : 'Play a hole to be placed'; if (!me.thru) return t.kind === 'npc' ? `The best ${t.places} of ${t.players} are paid` : 'Play a hole to be placed';
  const by = t.cut === null ? 0 : me.par - t.cut; if (t.done && t.paid !== null) return t.paid ? `You won ${coinText(t.paid!)} coins` : `Missed the cut by ${by}`; if (t.kind !== 'npc' && t.players === 1) return 'The first card in';
  if (t.kind !== 'npc') return by > 0 ? `${by} away from a prize` : 'In the prizes as it stands';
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
