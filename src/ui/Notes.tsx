import { useEffect, useRef, useState } from 'react';
import { answer, putAway, remind, type Note, type NoteKind } from '../net/notes';
import { setState, useStore } from '../store';
import { Bell, Check, Close, Coin, People, Person, Trophy } from './icons';

const ICONS: Record<NoteKind, () => React.JSX.Element> = { ask: Person, friend: Check, party: People, joined: People, gift: Coin, word: Bell, tour: Trophy };
/** Seconds each stays. One that wants an answer waits longer. */
const STAY = 7, ASKING = 16, NEWS = 14, DONE = 4;

/** The cards at the side. They keep out of the way over the ball, and their time stands still meanwhile. */
export function Notes() {
  const notes = useStore((s) => s.notes), screen = useStore((s) => s.screen), over = useStore((s) => s.screen === 'playing' && (s.mode === 'ball' || s.tool !== 'none')), from = useRef(screen);
  useEffect(() => { if (from.current === 'playing' && screen === 'menu') remind(); from.current = screen; }, [screen]);
  return <div className={`notes${screen === 'playing' ? ' on-play' : ''}${over ? ' later' : ''}`} role="region" aria-label="Notifications" aria-live="polite">{notes.slice(0, 3).map((n) => <Card key={n.id + (n.done ? '!' : '')} n={n} />)}</div>;
}

function Card({ n }: { n: Note }) {
  const el = useRef<HTMLElement>(null), screen = useStore((s) => s.screen), [busy, setBusy] = useState(false), Icon = ICONS[n.kind];
  useEffect(() => {
    let left = n.done ? DONE : n.yes ? ASKING : n.kind === 'word' || n.kind === 'tour' ? NEWS : STAY;
    const t = setInterval(() => { const c = el.current; if (!c || document.hidden || c.matches(':hover, :focus-within') || !c.checkVisibility({ visibilityProperty: true })) return; left -= 0.25; if (left <= 0) putAway(n.id); }, 250);
    return () => clearInterval(t);
  }, [n]);
  const say = (yes: boolean) => { setBusy(true); void answer(n, yes); };
  return (
    <article className={`note-card is-${n.kind}`} ref={el}>
      <span className="note-mark"><Icon /></span>
      <p>{n.name && <b>{n.name}</b>} {n.text}</p>
      <button type="button" className="note-close" aria-label="Close" onClick={() => putAway(n.id, true)}><Close /></button>
      {n.tour && screen === 'menu' && <div className="note-ends"><button type="button" className="btn primary" onClick={() => { setState({ tourAt: n.tour }); putAway(n.id, true); }}>See it</button></div>}
      {n.yes && !n.done && <div className="note-ends"><button type="button" className="btn primary" disabled={busy} onClick={() => say(true)}>{n.yes.label}</button><button type="button" className="btn" disabled={busy} onClick={() => say(false)}>{n.no!.label}</button></div>}
    </article>
  );
}
