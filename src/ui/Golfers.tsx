import { GOLFERS_MAX, botPerson } from '../../shared/bot';
import { indexText } from '../../shared/handicap';
import type { Game } from '../game/Game';
import { saveGolfer } from '../net/golfers';
import { toast, useStore } from '../store';
import { useDialog } from './Hud';
import { openProfile } from './Profile';
import { Close, Star } from './icons';

/** Keep a computer golfer, or let them go. */
export function Keep({ seed, name }: { seed: number; name: string }) {
  const on = useStore((s) => s.golfers.saved.includes(seed));
  return <button type="button" className="icon keep" aria-pressed={on} aria-label={on ? `Forget ${name}` : `Save ${name}`} title={on ? 'Saved. Press to forget' : 'Save to play with again'}
    onClick={() => { if (!saveGolfer(seed, !on)) toast(`You can save ${GOLFERS_MAX} golfers. Forget one first`); else if (!on) toast(`${name} is saved to play with again`); }}><Star /></button>;
}

/** The saved ones, then those met lately. `pick` asks one along. */
export function GolferList({ pick }: { pick: { word: string; go: (seed: number) => void; in: number[]; room: boolean } }) {
  const { saved, met } = useStore((s) => s.golfers), lately = met.filter((s) => !saved.includes(s));
  const row = (seed: number) => { const b = botPerson(seed), here = pick.in.includes(seed); return <li key={seed}><i style={{ background: b.outfit.shirt }} /><span><b><button type="button" className="name-link" onClick={() => openProfile({ seed })}>{b.name}</button></b><small>Handicap {indexText(b.handicap)}</small></span><Keep seed={seed} name={b.name} /><button type="button" className="btn" disabled={here || !pick.room} aria-label={`${pick.word} ${b.name}`} onClick={() => pick.go(seed)}>{here ? 'Coming' : pick.word}</button></li>; };
  return <>
    <h3>Saved</h3>{saved.length ? <ul className="people golfers">{saved.map(row)}</ul> : <p className="soft">Press the star beside a computer golfer to save them. They keep their name, clothes and handicap.</p>}
    {lately.length > 0 && <><h3>Met lately</h3><ul className="people golfers">{lately.map(row)}</ul></>}
  </>;
}

/** Choosing from the menu, account or not. */
export function GolferSheet({ game, close, bots, most, add }: { game: Game; close: () => void; bots: number[]; most: number; add: (seed: number) => void }) {
  const ref = useDialog(close, game);
  return (
    <div className="scrim" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="house panel" role="dialog" aria-label="Computer golfers" ref={ref} tabIndex={-1}>
        <header><h2>Computer golfers</h2><p>{bots.length} of {most} coming</p><button className="icon" aria-label="Close" onClick={close}><Close /></button></header>
        <div className="house-body"><GolferList pick={{ word: 'Bring', go: add, in: bots, room: bots.length < most }} /></div>
      </div>
    </div>
  );
}
