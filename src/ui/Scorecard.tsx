import { useEffect, useState } from 'react';
import { CARDS, COURSE_LENGTH, COURSE_PAR, RATING } from '../../shared/course';
import { matchScore } from '../../shared/game';
import { indexText } from '../../shared/handicap';
import { courseHandicap, nettToPar, nettTotal, parText, played, strokesGiven, strokesTotal, toPar } from '../../shared/round';
import type { Game } from '../game/Game';
import { setState, useStore } from '../store';
import { useDialog } from './Hud';
import { Close } from './icons';

const mark = (v: number, par: number) => (v <= par - 2 ? 'eagle' : v === par - 1 ? 'birdie' : v === par + 1 ? 'bogey' : v > par + 1 ? 'double' : '');
/** Rings and boxes the way a pencil draws them. */
function Ring({ kind }: { kind: string }) {
  if (!kind) return null; const round = kind === 'birdie' || kind === 'eagle';
  const one = round ? 'M27 6C16 1 4 8 4 19s11 17 21 13S37 12 26 5' : 'M6 7c9-1 18-1 27 0 1 9 1 17 0 26-9 1-18 1-27-1C5 24 5 15 7 5', two = round ? 'M25 9C17 6 8 11 8 19s8 12 15 9 9-15 1-20' : 'M10 11c7-1 13-1 19 0v18c-6 1-13 1-19 0-1-6-1-12 1-19';
  return <svg viewBox="0 0 40 38" aria-hidden="true"><path d={one} />{(kind === 'eagle' || kind === 'double') && <path d={two} />}</svg>;
}

/** A paper card and a pencil: the player writes down their own scores, and the marker checks them. */
export function Scorecard({ game, close }: { game: Game; close: () => void }) {
  const r = useStore((s) => s.round), roster = useStore((s) => s.roster), phase = useStore((s) => s.phase), wrote = useStore((s) => s.written), account = useStore((s) => s.account), name = useStore((s) => s.profile.name) || 'Golfer';
  const ref = useDialog(close, game), done = r?.scores ?? [], next = done.findIndex((v, i) => v !== null && wrote[i] !== v), [at, setAt] = useState(next), [says, setSays] = useState<string | null>(null);
  const write = (hole: number, v: number | null) => {
    if (hole < 0 || done[hole] === null || done[hole] === undefined) return; const all = [...wrote]; all[hole] = v; setState({ written: all }); if (v === null) return;
    if (v !== done[hole]) { setSays(`Your marker counted ${done[hole]} on hole ${hole + 1}. Rub it out and write it again.`); setAt(hole); return; }
    setSays(null); game.audio.pencil(); setAt(done.findIndex((d, i) => d !== null && all[i] !== d));
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input')) return;
      if (e.code === 'KeyT' && !e.repeat) close(); else if (/^[1-9]$/.test(e.key) && at >= 0) write(at, wrote[at] === 1 && Number(e.key) < 10 && done[at]! > 9 ? 10 + Number(e.key) : Number(e.key)); else if (e.key === '0' && at >= 0 && wrote[at] === 1) write(at, 10); else if (e.key === 'Backspace' && at >= 0) write(at, null);
    }; addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  });
  const g = useStore((s) => s.game), myId = useStore((s) => s.myId), side = g?.sides?.[myId], match = g?.sides && side !== undefined ? matchScore(g.won, side) : null, team = g?.format === 'scramble';
  if (!r) return null;
  const index = account?.index ?? null, given = index === null ? null : strokesGiven(index), n = played(r), others = team ? [] : roster.filter((p) => !p.you && p.round), full = next < 0 && n > 0;
  const pad = at >= 0 ? Array.from({ length: Math.max(8, done[at] ?? 0, CARDS[at].par * 2) }, (_, i) => i + 1) : [];
  return (
    <div className="scrim" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="paper" role="dialog" aria-label="Scorecard" ref={ref} tabIndex={-1}>
        <header><div><h2>Mountain Nine</h2><p>Palmera Golf Club, Sarawak</p></div><p className="rating">Blue tees<span>Rating {RATING.course.toFixed(1)}</span><span>Slope {RATING.slope}</span></p><button className="icon" aria-label="Close" onClick={close}><Close /></button></header>
        <div className="lines"><p><small>{team ? 'Team' : 'Player'}</small><i>{team ? [name, ...roster.filter((p) => !p.you).map((p) => p.name)].join(', ') : name}</i></p><p><small>Date</small><i>{new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</i></p><p><small>Handicap</small><i>{index === null ? '' : `${indexText(index)} (${courseHandicap(index)})`}</i></p></div>
        <div className="scroller"><table>
          <thead><tr><th scope="row">Hole</th>{CARDS.map((h, i) => <th scope="col" key={h.n} className={!r.done && i === r.hole ? 'now' : ''}>{h.n}</th>)}<th scope="col">Out</th></tr></thead>
          <tbody>
            <tr><th scope="row">Metres</th>{CARDS.map((h) => <td key={h.n}>{h.length}</td>)}<td>{COURSE_LENGTH}</td></tr>
            <tr className="par"><th scope="row">Par</th>{CARDS.map((h) => <td key={h.n}>{h.par}</td>)}<td>{COURSE_PAR}</td></tr>
            <tr><th scope="row">Index</th>{CARDS.map((h) => <td key={h.n}>{h.index}</td>)}<td /></tr>
            <tr className="own"><th scope="row"><i>{name}</i></th>{CARDS.map((h, i) => <td key={h.n}><button disabled={done[i] === null} className={at === i ? 'at' : ''} aria-label={done[i] === null ? `Hole ${h.n}, not played` : `Hole ${h.n}: ${wrote[i] ?? 'nothing written yet'}`} onClick={() => { setAt(i); setSays(null); }}>
              {given && given[i] > 0 && <small aria-hidden="true">{'•'.repeat(Math.min(3, given[i]))}</small>}{wrote[i] !== null && <><Ring kind={mark(wrote[i]!, h.par)} /><i className={wrote[i] !== done[i] ? 'wrong' : ''}>{wrote[i]}</i></>}</button></td>)}<td><i>{full ? strokesTotal(r) : ''}</i></td></tr>
            {others.map((p) => <tr key={p.id} className="mate"><th scope="row"><i>{p.name}{p.bot && p.handicap !== null ? ` (${indexText(p.handicap)})` : ''}{match && g!.sides![p.id] === side ? ', partner' : ''}</i></th>{p.round!.scores.map((v, i) => <td key={i}>{v !== null && <><Ring kind={mark(v, CARDS[i].par)} /><i>{v}</i></>}</td>)}<td><i>{played(p.round!) ? strokesTotal(p.round!) : ''}</i></td></tr>)}
            {match && <tr className="mate match"><th scope="row"><i>Match</i></th>{g!.won.map((w, i) => <td key={i}>{w !== null && <i title={w === 2 ? 'Halved' : w === side ? 'Won' : 'Lost'}>{w === 2 ? '½' : w === side ? 'W' : 'L'}</i>}</td>)}<td><i>{match.text}</i></td></tr>}
          </tbody>
        </table></div>
        {at >= 0 && done[at] !== null ? <div className="pad" role="group" aria-label={`Write your score for hole ${at + 1}`}><span>Hole {at + 1}: how many did you take?</span>{pad.map((v) => <button key={v} onClick={() => write(at, v)}>{v}</button>)}{next >= 0 && <button className="textlink" onClick={() => { setState({ written: [...done] }); setAt(-1); setSays(null); game.audio.pencil(); }}>Write them in for me</button>}</div>
          : <p className="tip">{n ? 'Tap a score to change it.' : 'Finish a hole, then write your score in its box.'}</p>}
        {says && <p className="says" role="alert">{says}</p>}
        <footer>
          <p className="sum"><small>Gross</small><i>{full ? `${strokesTotal(r)}, ${parText(toPar(r))}` : ''}</i></p><p className="sum"><small>Nett</small><i>{full && index !== null ? `${nettTotal(r, index)}, ${parText(nettToPar(r, index))}` : ''}</i></p>{r.done && <p className="sum sign"><small>Signed</small><i>{full ? name : ''}</i></p>}
          {r.done ? <button className="btn" onClick={() => { close(); game.playAgain(); }}>Play the nine again</button>
            : <button className="btn" disabled={phase !== 'address'} onClick={() => { close(); game.pickUp(); }}>Pick up on hole {r.hole + 1} and take {Math.max(CARDS[r.hole].par * 2, r.strokes + 1)}</button>}
        </footer>
      </div>
    </div>
  );
}
