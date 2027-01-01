import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { CARDS, ROUTES, SITES, cardOf, isEighteen, siteOn, type HoleCard, type Route } from '../../shared/course';
import { matchScore } from '../../shared/game';
import { indexText } from '../../shared/handicap';
import { courseHandicap, nettToPar, nettTotal, parText, played, strokesGiven, strokesTotal, toPar, type Tally } from '../../shared/round';
import type { Game } from '../game/Game';
import { setState, useStore } from '../store';
import { far, farUnit, inYards } from '../units';
import { useDialog } from './Hud';
import { useUndo } from './undo';
import { Close } from './icons';

const mark = (v: number, par: number) => (v <= par - 2 ? 'eagle' : v === par - 1 ? 'birdie' : v === par + 1 ? 'bogey' : v > par + 1 ? 'double' : '');
/** Rings and boxes the way a pencil draws them. */
function Ring({ kind }: { kind: string }) {
  if (!kind) return null; const round = kind === 'birdie' || kind === 'eagle';
  const one = round ? 'M27 6C16 1 4 8 4 19s11 17 21 13S37 12 26 5' : 'M6 7c9-1 18-1 27 0 1 9 1 17 0 26-9 1-18 1-27-1C5 24 5 15 7 5', two = round ? 'M25 9C17 6 8 11 8 19s8 12 15 9 9-15 1-20' : 'M10 11c7-1 13-1 19 0v18c-6 1-13 1-19 0-1-6-1-12 1-19';
  return <svg viewBox="0 0 40 38" aria-hidden="true"><path d={one} />{(kind === 'eagle' || kind === 'double') && <path d={two} />}</svg>;
}

/** Handwriting that gets smaller rather than run out of its box. What follows the name is never cut: if one line would be too small to read, it goes underneath. */
function Fit({ text, more = '' }: { text: string; more?: string }) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!, box = el.parentElement!, fit = () => {
      el.classList.remove('two'); el.style.fontSize = ''; const css = getComputedStyle(box), before = [...box.children].filter((o) => o !== el).reduce((w, o) => w + o.getBoundingClientRect().width + 8, 0), room = box.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight) - before - 1, own = parseFloat(getComputedStyle(el).fontSize);
      if (room <= 0) return; let part = room / el.scrollWidth; if (part < 0.72 && more) { el.classList.add('two'); part = room / Math.max(...[...el.children].map((o) => (o as HTMLElement).offsetWidth)); part = Math.min(part, 0.8); } if (part < 1) el.style.fontSize = `${Math.floor(own * part * 10) / 10}px`;
    };
    fit(); let on = true; void document.fonts?.ready.then(() => on && fit()); const watch = new ResizeObserver(fit); watch.observe(box); return () => { on = false; watch.disconnect(); };
  }, [text, more]);
  return <i className="fit" ref={ref} title={text + more}><span>{text}</span>{more && <span>{more}</span>}</i>;
}
const sum = (l: (number | null)[], from: number, to: number) => { const v = l.slice(from, to + 1); return v.some((s) => s !== null) ? v.reduce<number>((a, b) => a + (b ?? 0), 0) : ''; };
const adds = (l: number[]) => (from: number, to: number) => sum(l, from, to);
/** A row across the card: a box for every hole, then Out, and on eighteen In and the total as well. */
const across = (route: Route) => { const card = cardOf(route), long = isEighteen(route), at = card.first; return (cell: (h: HoleCard, i: number) => ReactNode, total: (from: number, to: number, last: boolean) => ReactNode, Tag: 'td' | 'th' = 'td') => <>
  {card.holes.map((h, k) => <Fragment key={h.n}>{cell(h, card.first + k)}{long && k === 8 && <Tag>{total(at, at + 8, false)}</Tag>}</Fragment>)}{long && <Tag>{total(at + 9, at + 17, false)}</Tag>}<Tag>{total(card.first, card.last, true)}</Tag></>; };

/** The card as somebody watching reads it: everyone who is playing, and nothing to write. */
function Board({ close, box }: { close: () => void; box: RefObject<HTMLDivElement | null> }) {
  const all = useStore((s) => s.roster), g = useStore((s) => s.game), playing = all.filter((p) => p.round);
  useEffect(() => { const key = (e: KeyboardEvent) => { if (e.code === 'KeyT' && !e.repeat) close(); }; addEventListener('keydown', key); return () => removeEventListener('keydown', key); });
  if (!playing.length || !g) return null;
  const card = cardOf(g.route), site = SITES[siteOn(g.route)], long = isEighteen(g.route), row = across(g.route), team = g.format === 'scramble', rows = team ? playing.slice(0, 1) : playing, match = g.sides ? matchScore(g.won, 0, card.holes.length) : null;
  const side = (n: 0 | 1) => playing.filter((p) => g.sides?.[p.id] === n).map((p) => p.name).join(' and '), over = playing.every((p) => p.round!.done);
  return (
    <div className="scrim" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className={`paper ${long ? 'long' : ''}`} role="dialog" aria-label="Scorecard" ref={box} tabIndex={-1}>
        <header><div><h2>{long ? site.name : card.name}</h2><p>{long ? site.nines.map((n) => ROUTES[n].name).join(' and ') : site.club}</p></div><button className="icon" aria-label="Close" onClick={close}><Close /></button></header>
        <div className="scroller"><table>
          <thead><tr><th scope="row">Hole</th>{row((h, i) => <th scope="col" className={!over && i === g.hole ? 'now' : ''}>{h.n}</th>, (from, _, last) => (long && last ? 'Total' : from % 18 ? 'In' : 'Out'), 'th')}</tr></thead>
          <tbody>
            <tr className="par"><th scope="row">Par</th>{row((h) => <td>{h.par}</td>, adds(CARDS.map((h) => h.par)))}</tr>
            {rows.map((p) => <tr key={p.id} className="mate"><th scope="row">{team ? <Fit text="Team" /> : <Fit text={p.name} more={p.handicap !== null ? ` (${indexText(p.handicap)})` : ''} />}</th>{row((h, i) => { const v = p.round!.scores[i]; return <td>{v !== null && <><Ring kind={mark(v, h.par)} /><i>{v}</i></>}</td>; }, (from, to) => <i>{sum(p.round!.scores, from, to)}</i>)}</tr>)}
          </tbody>
        </table></div>
        <p className="tip">{team ? playing.map((p) => p.name).join(', ') : match ? (match.up === 0 ? 'The match is all square.' : `${side(match.up > 0 ? 0 : 1)} ${match.over ? 'won' : 'lead'} ${match.over ? match.text.replace(/^\w+ /, '') : `${Math.abs(match.up)} up`}.`) : rows.map((p) => `${p.name} ${played(p.round!) ? parText(toPar(p.round!)) : 'just starting'}`).join(', ')}</p>
      </div>
    </div>
  );
}
/** What there is to look back on when the last putt has dropped. */
function Figures({ t, team }: { t: Tally; team: boolean }) {
  const pct = (a: number, b: number) => `${Math.round((a / b) * 100)}%`, metres = (m: number, small = false) => (m ? `${small && far(m) < 10 ? far(m).toFixed(1) : Math.round(far(m))} ${farUnit()}` : 'None'), all: [string, string, string][] = [
    ['Fairways hit', t.fairways[1] ? pct(t.fairways[0], t.fairways[1]) : 'None', t.fairways[1] ? `${t.fairways[0]} of ${t.fairways[1]}` : ''], ['Greens in regulation', pct(t.greens, t.holes), `${t.greens} of ${t.holes}`], ['Putts', String(t.putts), `${(t.putts / t.holes).toFixed(1)} a hole`], ['Putts holed', t.putts ? pct(t.made, t.putts) : 'None', t.putts ? `${t.made} of ${t.putts}` : ''],
    ['Longest drive', metres(t.drive), ''], ['Longest putt holed', metres(t.longest, true), ''], ['Penalties', String(t.penalties), '']];
  return <section className="tally" aria-label="Your round in figures"><h3>{team ? 'The team’s round' : 'Your round'}</h3><dl>{all.map(([k, v, more]) => <div key={k}><dt>{k}</dt><dd><b>{v}</b>{more && <small>{more}</small>}</dd></div>)}</dl></section>;
}
/** A paper card and a pencil: the player writes down their own scores, and the marker checks them. */
export function Scorecard({ game, close }: { game: Game; close: () => void }) {
  const r = useStore((s) => s.round), roster = useStore((s) => s.roster), phase = useStore((s) => s.phase), wrote = useStore((s) => s.written), account = useStore((s) => s.account), name = useStore((s) => s.profile.name) || 'Golfer';
  const ref = useDialog(close, game), done = r?.scores ?? [], next = done.findIndex((v, i) => v !== null && wrote[i] !== v), [at, setAt] = useState(next), [says, setSays] = useState<string | null>(null);
  const write = (hole: number, v: number | null) => {
    if (hole < 0 || done[hole] === null || done[hole] === undefined) return; const all = [...wrote]; all[hole] = v; setState({ written: all }); if (v === null) return;
    if (v !== done[hole]) { setSays(`Your marker counted ${done[hole]} on hole ${CARDS[hole].n}. Rub it out and write it again.`); setAt(hole); return; }
    setSays(null); game.audio.pencil(); setAt(done.findIndex((d, i) => d !== null && all[i] !== d));
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input')) return;
      if (e.code === 'KeyT' && !e.repeat) close(); else if (/^[1-9]$/.test(e.key) && at >= 0) write(at, wrote[at] === 1 && Number(e.key) < 10 && done[at]! > 9 ? 10 + Number(e.key) : Number(e.key)); else if (e.key === '0' && at >= 0 && wrote[at] === 1) write(at, 10); else if (e.key === 'Backspace' && at >= 0) write(at, null);
    }; addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  });
  const tour = useStore((s) => s.tour !== null), g = useStore((s) => s.game), myId = useStore((s) => s.myId), side = g?.sides?.[myId], match = g?.sides && side !== undefined ? matchScore(g.won, side, cardOf(g.route).holes.length) : null, team = g?.format === 'scramble';
  // A long card slides along on a small screen: start it at the hole being played.
  const strip = useRef<HTMLDivElement>(null); useEffect(() => { const b = strip.current, now = b?.querySelector<HTMLElement>('.at, .now'); if (b && now && b.scrollWidth > b.clientWidth) b.scrollLeft = (now.closest('td, th') as HTMLElement).offsetLeft - b.clientWidth / 2; }, [at]);
  if (!r) return <Board close={close} box={ref} />;
  const index = account?.index ?? null, given = index === null ? null : strokesGiven(index, r.route), n = played(r), others = team ? [] : roster.filter((p) => !p.you && p.round), full = next < 0 && n > 0;
  const pad = at >= 0 ? Array.from({ length: Math.max(8, done[at] ?? 0, CARDS[at].par * 2) }, (_, i) => i + 1) : [];
  const card = cardOf(r.route), site = SITES[siteOn(r.route)], long = isEighteen(r.route);
  const row = across(r.route), [lifted, secs] = useUndo();
  return (
    <div className="scrim" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className={`paper ${long ? 'long' : ''}`} role="dialog" aria-label="Scorecard" ref={ref} tabIndex={-1}>
        <header><div><h2>{long ? site.name : card.name}</h2><p>{long ? site.nines.map((n) => ROUTES[n].name).join(' and ') : site.club}</p></div><p className="rating">Blue tees<span>Rating {card.rating.toFixed(1)}</span><span>Slope {card.slope}</span></p><button className="icon" aria-label="Close" onClick={close}><Close /></button></header>
        <div className="lines"><p><small>{team ? 'Team' : 'Player'}</small><Fit text={team ? [name, ...roster.filter((p) => !p.you).map((p) => p.name)].join(', ') : name} /></p><p><small>Date</small><i>{new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</i></p><p><small>Handicap</small><i>{index === null ? '' : `${indexText(index)} (${courseHandicap(index, r.route)})`}</i></p></div>
        <div className="scroller" ref={strip}><table>
          <thead><tr><th scope="row">Hole</th>{row((h, i) => <th scope="col" className={!r.done && i === r.hole ? 'now' : ''}>{h.n}</th>, (from, _, last) => (long && last ? 'Total' : from % 18 ? 'In' : 'Out'), 'th')}</tr></thead>
          <tbody>
            <tr><th scope="row">{inYards() ? 'Yards' : 'Metres'}</th>{row((h) => <td>{Math.round(far(h.length))}</td>, adds(CARDS.map((h) => Math.round(far(h.length)))))}</tr>
            <tr className="par"><th scope="row">Par</th>{row((h) => <td>{h.par}</td>, adds(CARDS.map((h) => h.par)))}</tr>
            <tr><th scope="row">Index</th>{row((h) => <td>{h.index}</td>, () => null)}</tr>
            <tr className="own"><th scope="row"><Fit text={name} /></th>{row((h, i) => <td><button disabled={done[i] === null} className={at === i ? 'at' : ''} aria-label={done[i] === null ? `Hole ${h.n}, not played` : `Hole ${h.n}: ${wrote[i] ?? 'nothing written yet'}`} onClick={() => { setAt(i); setSays(null); }}>
              {given && given[i] > 0 && <small aria-hidden="true">{'•'.repeat(Math.min(3, given[i]))}</small>}{wrote[i] !== null && <><Ring kind={mark(wrote[i]!, h.par)} /><i className={wrote[i] !== done[i] ? 'wrong' : ''}>{wrote[i]}</i></>}</button></td>, (from, to) => <i>{full ? sum(done, from, to) : ''}</i>)}</tr>
            {others.map((p) => <tr key={p.id} className="mate"><th scope="row"><Fit text={p.name} more={`${p.bot && p.handicap !== null ? ` (${indexText(p.handicap)})` : ''}${match && g!.sides![p.id] === side ? ', partner' : ''}`} /></th>{row((h, i) => { const v = p.round!.scores[i]; return <td>{v !== null && <><Ring kind={mark(v, h.par)} /><i>{v}</i></>}</td>; }, (from, to) => <i>{sum(p.round!.scores, from, to)}</i>)}</tr>)}
            {match && <tr className="mate match"><th scope="row"><i>Match</i></th>{row((_, i) => { const w = g!.won[i]; return <td>{w !== null && <i title={w === 2 ? 'Halved' : w === side ? 'Won' : 'Lost'}>{w === 2 ? '½' : w === side ? 'W' : 'L'}</i>}</td>; }, (_from, _to, last) => last && <i>{match.text}</i>)}</tr>}
          </tbody>
        </table></div>
        {at >= 0 && done[at] !== null ? <div className="pad" role="group" aria-label={`Write your score for hole ${CARDS[at].n}`}><span>Hole {CARDS[at].n}: how many did you take?</span>{pad.map((v) => <button key={v} onClick={() => write(at, v)}>{v}</button>)}{next >= 0 && <button className="textlink" onClick={() => { setState({ written: [...done] }); setAt(-1); setSays(null); game.audio.pencil(); }}>Write them in for me</button>}</div>
          : <p className="tip">{n ? 'Tap a score to change it.' : 'Finish a hole, then write your score in its box.'}</p>}
        {says && <p className="says" role="alert">{says}</p>}
        {r.done && r.tally && r.tally.holes > 0 && <Figures t={r.tally} team={team} />}
        <footer>
          <p className="sum"><small>Gross</small><i>{full ? `${strokesTotal(r)}, ${parText(toPar(r))}` : ''}</i></p><p className="sum"><small>Nett</small><i>{full && index !== null ? `${nettTotal(r, index)}, ${parText(nettToPar(r, index))}` : ''}</i></p>{r.done && <p className="sum sign"><small>Signed</small><i>{full ? name : ''}</i></p>}
          {lifted && <button className="btn" onClick={() => { close(); game.undoPickUp(); }}>Undo the pick up ({secs})</button>}
          {r.done && tour ? <button className="btn" onClick={() => { close(); game.leave(); }}>Back to the clubhouse</button> : r.done ? <button className="btn" onClick={() => { close(); game.playAgain(); }}>Play {long ? 'the eighteen' : 'the nine'} again</button>
            : <button className="btn" disabled={phase !== 'address'} onClick={() => { close(); game.pickUp(); }}>Pick up on hole {CARDS[r.hole].n} and take {Math.max(CARDS[r.hole].par * 2, r.strokes + 1)}</button>}
        </footer>
      </div>
    </div>
  );
}
