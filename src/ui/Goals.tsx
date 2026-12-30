import { useEffect, useState } from 'react';
import { getClub } from '../../shared/clubs';
import { LEVELS, goalsOf, payNow, today, type Bests, type Daily, type Earned } from '../../shared/rewards';
import { parText, scoreName } from '../../shared/round';
import type { Game } from '../game/Game';
import { setState, useStore } from '../store';
import { farText, gapText, nearText } from '../units';
import { useDialog } from './Hud';
import { useSnug } from './snug';
import { Check, Close, Coin } from './icons';

export const coinText = (n: number) => n.toLocaleString('en');
/** Hours and minutes until the goals change, at midnight by the world clock. */
const untilNew = () => { const m = Math.max(1, Math.ceil((86_400_000 - (Date.now() % 86_400_000)) / 60_000)); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };
/** The three goals of the day and how far each has got. */
export function GoalList({ daily }: { daily: Daily | null }) {
  useStore((s) => s.settings.units); const [, tick] = useState(0); useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 30_000); return () => clearInterval(id); }, []);
  const d = today(daily, Date.now());
  return <>
    <ul className="goals">{goalsOf(d.day).map((g, i) => { const n = Math.min(d.done[i], g.need), done = n >= g.need; return (
      <li key={i} className={done ? 'done' : ''}><span><b>{g.text.replace('{m}', gapText(g.m ?? 0))}</b><small>{LEVELS[i]}{done ? ', reached' : g.need > 1 ? `, ${n} of ${g.need}` : ''}</small><i role="progressbar" aria-label={g.text.replace('{m}', gapText(g.m ?? 0))} aria-valuemin={0} aria-valuemax={g.need} aria-valuenow={n}><u style={{ width: `${(n / g.need) * 100}%` }} /></i></span><em><Coin />{payNow().goals[i]}</em></li>); })}</ul>
    <p className="soft">New goals in {untilNew()}.</p>
  </>;
}
/** On the main menu: the same goals, always in sight. */
export function GoalBoard({ sign }: { sign: () => void }) {
  const me = useStore((s) => s.account), snug = useSnug(), [open, setOpen] = useState(false), d = today(me?.daily ?? null, Date.now()), got = goalsOf(d.day).filter((g, i) => d.done[i] >= g.need).length;
  if (snug && !open) return <button type="button" className="goal-pill" aria-expanded={false} onClick={() => setOpen(true)}><Coin /><span>Goals of the day</span><b>{got}/3</b></button>;
  return <section className="goal-board" aria-label="Goals of the day">{snug && <button type="button" className="icon" aria-label="Close" onClick={() => setOpen(false)}><Close /></button>}<h2>Goals of the day</h2><GoalList daily={me?.daily ?? null} />{!me && <button type="button" className="textlink" onClick={sign}>Sign in to earn coins for these</button>}</section>;
}
const BEST = ['Best nine', 'Best eighteen'] as const;
export const BestRounds = ({ bests }: { bests: Bests }) => <>{BEST.map((name, i) => <div key={name}><dt>{name}</dt><dd>{bests[i] === null ? 'None' : parText(bests[i]!)}</dd></div>)}</>;
/** During a round: the goals, the coins, and what earns them. */
export function GoalSheet({ game, close }: { game: Game; close: () => void }) {
  const me = useStore((s) => s.account), ref = useDialog(close, game);
  return (
    <div className="scrim" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="sheet panel goal-sheet" role="dialog" aria-label="Goals of the day" ref={ref} tabIndex={-1}>
        <header><h2>Goals of the day</h2>{me && <p className="purse"><Coin />{coinText(me.coins)}</p>}<button className="icon" aria-label="Close" onClick={close}><Close /></button></header>
        <GoalList daily={me?.daily ?? null} />
        {!me && <p className="warn">You are playing as a guest, so nothing is counted. Sign in from the menu to earn coins.</p>}
      </div>
    </div>
  );
}
const SURFACE: Partial<Record<string, string>> = { green: 'the green', fairway: 'the fairway' };
/** What the player had just done, as they would tell it. */
export function didText({ need, did: d }: NonNullable<Earned['goal']>, text: string): string {
  const last = need > 1 ? 'The last one: ' : '', up = (s: string) => (last ? last + s : s[0].toUpperCase() + s.slice(1));
  if (d.t === 'hole') return up(`${scoreName(d.score, d.par).toLowerCase()} on hole ${d.no ?? ''}`.replace(/ hole $/, ' the hole')) + `, ${d.score} on a par ${d.par}`;
  if (d.t === 'nine' || d.t === 'round') return `You finished ${d.par === 0 ? 'level par' : `${Math.abs(d.par)} ${d.par < 0 ? 'under' : 'over'} par`}`;
  if (d.t === 'win') return 'You finished with the lowest score';
  const club = getClub(d.club).name.toLowerCase();
  if (d.sunk !== null) return up(`a putt from ${nearText(d.sunk)}`);
  const to = /fairway|green/i.test(text) ? SURFACE[d.on] : undefined; return up(`${farText(d.metres)} with the ${club}${to ? `, onto ${to}` : ''}`);
}
function EarnedLine({ e }: { e: Earned }) {
  useStore((s) => s.settings.units); if (!e.goal) return <span><b>{e.what}</b><i>+{e.coins}</i></span>; const text = e.goal.text.replace('{m}', gapText(e.goal.m ?? 0));
  return <span className="earned-goal"><Check /><b>{text}<small>{didText(e.goal, text)}</small><small className="level">{LEVELS[e.goal.level]} goal of the day</small></b><i>+{e.coins}</i></span>;
}
/** What was just paid. It leaves by itself, or at a tap. */
export function EarnedCard() {
  const earned = useStore((s) => s.earned), coins = useStore((s) => s.coins), close = () => setState({ earned: null });
  useEffect(() => { if (!earned) return; const id = setTimeout(close, 6000 + earned.reduce((n, e) => n + (e.goal ? 3000 : 900), 0)); return () => clearTimeout(id); }, [earned]);
  if (!earned?.length) return null;
  return (
    <button className="earned" aria-label="Coins earned. Close" onClick={close}>
      <span className="earned-sum"><Coin />+{coinText(earned.reduce((n, e) => n + e.coins, 0))}</span>
      <span className="earned-list" role="status">{earned.map((e, i) => <EarnedLine key={i} e={e} />)}</span>
      <small>{coinText(coins)} coins in all</small>
    </button>
  );
}
