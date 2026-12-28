import { useEffect, useState } from 'react';
import { botCard, type GolferCard, type Spread } from '../../shared/golfer';
import { ROUTES } from '../../shared/course';
import { makers, brandOf, modelOf } from '../../shared/gear';
import { indexText } from '../../shared/handicap';
import { parText } from '../../shared/round';
import type { Game } from '../game/Game';
import { ask } from '../net/account';
import { setState, useStore, type ProfileOf } from '../store';
import { farText } from '../units';
import { Picture } from './Goods';
import { Keep } from './Golfers';
import { useDialog } from './Hud';
import { Close } from './icons';

export const openProfile = (who: ProfileOf) => setState({ profileOf: who });
const SCORES = ['Eagles', 'Birdies', 'Pars', 'Bogeys', 'Worse'], day = (t: number, year = true) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) });

/** How somebody plays, in numbers. The same page for members, friends and computer golfers. */
export function GolferFacts({ g }: { g: GolferCard }) {
  const f = g.figures, holes = f.spread.reduce((a, b) => a + b, 0), clubs = makers(g.kit).flatMap((id) => { const m = modelOf(id); return m ? [m] : []; });
  const big: [string, string][] = [['Handicap', indexText(g.index)], ['Best nine', f.bests[0] === null ? '–' : parText(f.bests[0])], ['Best eighteen', f.bests[1] === null ? '–' : parText(f.bests[1])], ['Longest shot', f.longest ? farText(f.longest) : '–']];
  const small: [string, string][] = [['Nines played', String(f.nines)], ['Average nine', f.average === null ? '–' : f.average === 0 ? 'Even' : `${f.average > 0 ? '+' : '−'}${Math.abs(f.average).toFixed(1)}`], ['Shots', f.shots.toLocaleString('en')], ['Holes in one', String(f.aces)]];
  return <>
    <dl className="facts">{big.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    <dl className="facts small">{small.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    {holes > 0 && <Holes spread={f.spread} all={holes} />}
    {g.last.length > 0 && <div className="fact-list"><h3>Last rounds</h3><ul>{g.last.map((r, i) => <li key={i}><span>{ROUTES[r.nine].name}{r.at && <small>{day(r.at, false)}</small>}</span><b>{r.total}</b><em className={r.par < 0 ? 'under' : ''}>{parText(r.par)}</em></li>)}</ul></div>}
    {clubs.length > 0 && <div className="fact-list"><h3>In the bag</h3><ul>{clubs.map((m) => <li key={m.id}><span>{brandOf(m.brand).name} {m.name}</span><small>{{ driver: 'Driver', wood: 'Woods', hybrid: 'Hybrid', iron: 'Irons', wedge: 'Wedges', putter: 'Putter' }[m.kind]}</small></li>)}</ul></div>}
  </>;
}
function Holes({ spread, all }: { spread: Spread; all: number }) {
  return <div className="holes"><div className="holes-bar" aria-hidden="true">{spread.map((n, i) => n > 0 && <i key={i} className={`s${i}`} style={{ flexGrow: n }} />)}</div><ul>{spread.map((n, i) => <li key={i}><i className={`s${i}`} />{SCORES[i]} <b>{Math.round((n / all) * 100)}%</b></li>)}</ul></div>;
}
export function Portrait({ game, g }: { game: Game; g: Pick<GolferCard, 'outfit'> }) { return <span className="portrait">{g.outfit && <Picture game={game} id="portrait" outfit={g.outfit} />}</span>; }

/** Opens over whatever is there: the menu, the clubhouse or a round. */
export function ProfileSheet({ game }: { game: Game }) { const who = useStore((s) => s.profileOf); return who && <Sheet key={JSON.stringify(who)} game={game} who={who} />; }
function Sheet({ game, who }: { game: Game; who: ProfileOf }) {
  const close = () => setState({ profileOf: null }), ref = useDialog(close, game), bot = 'seed' in who ? who.seed : null, guest = 'guest' in who ? who.guest : null, me = useStore((s) => s.account);
  const [g, setG] = useState<GolferCard | null>(bot === null ? null : () => botCard(bot)), [bad, setBad] = useState<string | null>(null), [said, setSaid] = useState<string | null>(null);
  useEffect(() => { if (bot !== null || guest !== null) return; let on = true; ask('profile', who).then((r) => on && setG(r.golfer ?? null), (e: Error) => on && setBad(e.message)); return () => { on = false; }; }, []);
  const befriend = () => ask('friends', { do: 'ask', ...who }).then((r) => { setSaid(r.said ?? null); return ask('profile', who).then((n) => setG(n.golfer ?? null)); }).catch((e: Error) => setSaid(e.message));
  return (
    <div className="scrim over-all" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="house panel golfer-page" role="dialog" aria-label={g ? `Profile of ${g.name}` : 'Profile'} ref={ref} tabIndex={-1}>
        <header>{g && <Portrait game={game} g={g} />}<div className="named"><h2>{g?.name ?? guest ?? 'Profile'}</h2><p>{guest !== null ? 'Guest' : g && (g.computer ? 'Computer golfer' : [g.username ? `@${g.username}` : '', g.since ? `Member since ${day(g.since)}` : '', g.online && g.tie !== 'you' ? 'Online' : ''].filter(Boolean).join(' · '))}</p></div>
          {bot !== null && g && <Keep seed={bot} name={g.name} />}<button className="icon" aria-label="Close" onClick={close}><Close /></button></header>
        <div className="house-body">
          {guest !== null ? <p className="soft">Guests keep no record. Members have a handicap, best scores and past rounds here.</p> : g ? <GolferFacts g={g} /> : <p className="soft">{bad ?? 'Looking them up…'}</p>}
          {me && g && (g.tie === 'none' || g.tie === 'asking') && <button className="btn" onClick={() => void befriend()}>{g.tie === 'asking' ? 'Accept as a friend' : 'Add as a friend'}</button>}{g?.tie === 'asked' && <p className="soft">You have asked to be friends.</p>}{said && <p className="soft" role="status">{said}</p>}
        </div>
      </div>
    </div>
  );
}
