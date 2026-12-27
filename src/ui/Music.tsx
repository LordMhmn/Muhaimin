import { useEffect, useRef, useState } from 'react';
import { STATIONS, tuneFrom, type Music, type Tune } from '../../shared/game';
import type { Game } from '../game/Game';
import { persist, useStore } from '../store';
import { useDialog } from './Hud';
import { Close, Minus, Note, Plus } from './icons';

const SOLO = import.meta.env.VITE_SOLO === '1';
const title = (m: Music) => (m.src === 'radio' ? STATIONS.find(([k]) => k === m.id)?.[1] ?? 'Radio' : m.src === 'list' ? 'YouTube playlist' : 'YouTube');
/** What the speaker in this cart plays. Everyone near the cart hears it. */
export function MusicSheet({ game, close }: { game: Game; close: () => void }) {
  const ref = useDialog(close, game), t = useStore((s) => s.tunable), s = useStore((x) => x.settings), error = useStore((x) => x.tubeError);
  const [link, setLink] = useState(() => { try { return String(JSON.parse(localStorage.getItem('palmera.tune') ?? '""') || ''); } catch { return ''; } }), [bad, setBad] = useState(false), m = t?.music ?? null, was = useRef(t);
  useEffect(() => { if (was.current && !t) close(); was.current = t; }, [t, close]);
  const put = (play: Tune | null) => { game.tune(play); setBad(false); };
  return (
    <div className="scrim" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="sheet panel music" role="dialog" aria-label="Cart speaker" ref={ref} tabIndex={-1}>
        <header><h2>{t?.name ?? 'Cart'} speaker</h2><button className="icon" aria-label="Close" onClick={close}><Close /></button></header>
        <p className="now-on" aria-live="polite">{m ? <>Playing <b>{title(m)}</b></> : 'Nothing playing'}{m && <button className="btn" onClick={() => put(null)}>Turn it off</button>}</p>
        <div className="field"><span>Radio</span><div className="choices" role="radiogroup" aria-label="Radio">{STATIONS.map(([id, name]) => <button type="button" key={id} role="radio" aria-checked={m?.src === 'radio' && m.id === id} onClick={() => put({ src: 'radio', id })}>{name}</button>)}</div></div>
        {!SOLO && <form className="field" onSubmit={(e) => { e.preventDefault(); const v = tuneFrom(link); if (!v) { setBad(true); return; } persist('palmera.tune', link.trim()); put(v); }}>
          <label htmlFor="tube-link">YouTube video or playlist</label><div className="link-row"><input id="tube-link" value={link} placeholder="Paste a YouTube link" autoComplete="off" spellCheck={false} onChange={(e) => { setLink(e.target.value); setBad(false); }} /><button className="btn primary" disabled={!link.trim()}>Play</button></div>
          {bad ? <p className="error" role="alert">That is not a YouTube link. Copy it from the Share button on YouTube.</p> : error && m && m.src !== 'radio' ? <p className="error" role="alert">{error}</p> : <small>YouTube shows its video in a small window while you are near the cart, and you can minimise it. The radio plays with no window at all.</small>}
        </form>}
        <label className="field"><span>Your volume for all carts</span><input type="range" min={0} max={1} step={0.05} value={s.music} onChange={(e) => game.applySettings({ ...s, music: Number(e.target.value) })} /></label>
        <p className="soft">Others hear it too, louder the closer they are to the cart.</p>
      </div>
    </div>
  );
}
/** The window YouTube asks for: it forbids playing from a hidden or minimised player and wants at least 200 x 200, so small is as small as it goes. It is there only while the player is close enough to hear it. */
export function Tube({ game }: { game: Game }) {
  const h = useStore((s) => s.heard), error = useStore((s) => s.tubeError), hushed = useStore((s) => s.hushed), small = useStore((s) => s.tubeSmall), box = useRef<HTMLDivElement>(null), on = !SOLO && !!h && h.music.src !== 'radio' && hushed !== h.key && !error;
  useEffect(() => { if (!on) return; game.setTube(box.current); return () => game.setTube(null); }, [on, game]);
  // A click on the video would keep the keyboard; hand it back so walking and driving still work.
  useEffect(() => { if (!on) return; const back = () => setTimeout(() => { const a = document.activeElement; if (a instanceof HTMLIFrameElement) { a.blur(); window.focus(); } }, 60); addEventListener('blur', back); return () => removeEventListener('blur', back); }, [on]);
  if (!on) return null;
  return <div className={`tube panel ${small ? 'is-small' : ''}`}><header><Note /><span>{h!.name}</span><button className="icon" aria-label={small ? 'Make the video bigger' : 'Minimise the video'} title={small ? 'Bigger' : 'Minimise'} onClick={() => game.shrinkTube(!small)}>{small ? <Plus /> : <Minus />}</button><button className="icon" aria-label="Stop hearing this" title="Stop hearing this" onClick={() => game.hushMusic()}><Close /></button></header><div className="tube-box" ref={box} /></div>;
}
