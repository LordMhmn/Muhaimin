import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { STATIONS, tuneFrom, tuneTitle as title, type Tune } from '../../shared/game';
import type { Game } from '../game/Game';
import { isPhone } from '../game/quality';
import { isTurned, persist, useStore } from '../store';
import { useDialog } from './Hud';
import { Close, Minus, Note, Plus } from './icons';

const SOLO = import.meta.env.VITE_SOLO === '1';
/** What the speaker in this cart plays. Everyone near the cart hears it. */
export function MusicSheet({ game, close }: { game: Game; close: () => void }) {
  const ref = useDialog(close, game), t = useStore((s) => s.tunable), s = useStore((x) => x.settings), error = useStore((x) => x.tubeError);
  const [link, setLink] = useState(() => { try { return String(JSON.parse(localStorage.getItem('palmera.tune') ?? '""') || ''); } catch { return ''; } }), [bad, setBad] = useState(false), m = t?.music ?? null, was = useRef(t);
  useEffect(() => { if (was.current && !t) close(); was.current = t; }, [t, close]);
  const put = (play: Tune | null) => { game.tune(play); setBad(false); };
  return (
    <div className="scrim" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="sheet panel music" role="dialog" aria-label="Infotainment" ref={ref} tabIndex={-1}>
        <header><h2>Infotainment<small>{t?.name ?? 'Cart'}</small></h2><button className="icon" aria-label="Close" onClick={close}><Close /></button></header>
        <p className="now-on" aria-live="polite">{m ? <>Playing <b>{title(m)}</b></> : 'Nothing playing'}{m && <button className="btn" onClick={() => put(null)}>Turn it off</button>}</p>
        <div className="field"><span>Stations</span><div className="choices" role="radiogroup" aria-label="Stations">{STATIONS.map(([id, name]) => <button type="button" key={id} role="radio" aria-checked={m?.src === 'radio' && m.id === id} onClick={() => put({ src: 'radio', id })}>{name}</button>)}</div></div>
        {!SOLO && <form className="field" onSubmit={(e) => { e.preventDefault(); const v = tuneFrom(link); if (!v) { setBad(true); return; } persist('palmera.tune', link.trim()); put(v); }}>
          <label htmlFor="tube-link">YouTube video or playlist</label><div className="link-row"><input id="tube-link" value={link} placeholder="Paste a YouTube link" autoComplete="off" spellCheck={false} onChange={(e) => { setLink(e.target.value); setBad(false); }} /><button className="btn primary" disabled={!link.trim()}>Play</button></div>
          {bad ? <p className="error" role="alert">That is not a YouTube link. Copy it from the Share button on YouTube.</p> : error && m && m.src !== 'radio' ? <p className="error" role="alert">{error}</p> : <small>YouTube shows its video in a small window while you are near the cart, and you can minimise it. {isPhone() ? 'Out of the cart it folds away to a small tab and pauses.' : 'In a cart with a TV it plays on the screen in front of you.'}</small>}
        </form>}
        <label className="field"><span>Your volume for all carts</span><input type="range" min={0} max={1} step={0.05} value={s.music} onChange={(e) => game.applySettings({ ...s, music: Number(e.target.value) })} /></label>
        <p className="soft">Others hear it too, louder the closer they are to the cart.</p>
      </div>
    </div>
  );
}
/** Where the player has put the window, or null for its usual place. */
const readSpot = (): { x: number; y: number } | null => { try { const v = JSON.parse(localStorage.getItem('palmera.tubeAt') ?? 'null'); return v && v.x >= 0 && v.x <= 1 && v.y >= 0 && v.y <= 1 ? { x: v.x, y: v.y } : null; } catch { return null; } };
/** Where the finger is on the page as the player sees it: on an upright phone the whole game lies on its side. */
const point = (e: PointerEvent) => (isTurned() ? { x: e.clientY, y: innerWidth - e.clientX } : { x: e.clientX, y: e.clientY });
/** The window YouTube asks for: it forbids playing from a hidden or minimised player and wants at least 200 x 200, so small is as small as it goes. It is there only while the player is close enough to hear it. */
export function Tube({ game }: { game: Game }) {
  const h = useStore((s) => s.heard), error = useStore((s) => s.tubeError), hushed = useStore((s) => s.hushed), aboard = useStore((s) => s.tubeAboard), kept = useStore((s) => s.tubeSmall), small = kept || aboard, folded = useStore((s) => s.tubeFolded), box = useRef<HTMLDivElement>(null), on = !SOLO && !!h && h.music.src !== 'radio' && hushed !== h.key && !error;
  useEffect(() => { if (!on) return; game.setTube(box.current); return () => game.setTube(null); }, [on, game]);
  // A click on the video would keep the keyboard; hand it back so walking and driving still work.
  useEffect(() => { if (!on) return; const back = () => setTimeout(() => { const a = document.activeElement; if (a instanceof HTMLIFrameElement) { a.blur(); window.focus(); } }, 60); addEventListener('blur', back); return () => removeEventListener('blur', back); }, [on]);
  const win = useRef<HTMLDivElement>(null), [at, setAt] = useState(readSpot), grip = useRef<{ id: number; dx: number; dy: number } | null>(null);
  // Kept as a share of the free space, so it is still at the same edge after the window changes size or the phone is turned.
  const drag = {
    onPointerDown: (e: PointerEvent<HTMLElement>) => { if (e.button || (e.target as HTMLElement).closest('button')) return; const el = win.current!, p = point(e), slid = new DOMMatrix(getComputedStyle(el).transform).e; grip.current = { id: e.pointerId, dx: p.x - el.offsetLeft - slid, dy: p.y - el.offsetTop }; e.currentTarget.setPointerCapture(e.pointerId); e.preventDefault(); },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const g = grip.current, el = win.current; if (!g || g.id !== e.pointerId || !el) return; const p = point(e), room = el.offsetParent!, w = room.clientWidth - el.offsetWidth, h = room.clientHeight - el.offsetHeight, k = (v: number) => Math.min(1, Math.max(0, v));
      setAt({ x: w > 0 ? k((p.x - g.dx) / w) : 0, y: h > 0 ? k((p.y - g.dy) / h) : 0 });
    },
    onPointerUp: () => { if (grip.current) { grip.current = null; persist('palmera.tubeAt', at); } }, onPointerCancel: () => { grip.current = null; },
    onDoubleClick: (e: { target: EventTarget }) => { if ((e.target as HTMLElement).closest('button')) return; setAt(null); persist('palmera.tubeAt', null); },
  };
  const phone = isPhone();
  if (!on) return null;
  const spot = at && { left: `calc(${at.x} * (100% - var(--tube-w)))`, top: `calc(${at.y} * (100% - var(--tube-h)))`, right: 'auto', bottom: 'auto', transform: 'none' };
  // The box with the player in it stays where it is, folded or not: taking it off the page would load the video all over again.
  return <div ref={win} style={folded ? undefined : spot ?? undefined} className={`tube panel ${small || phone ? 'is-small' : ''} ${phone ? 'is-phone' : ''} ${folded ? 'is-folded' : ''}`}>{folded && <button className="tab" aria-label="Show the video" onClick={() => game.foldTube(false)}><Note /><span>{h!.name}</span><Plus /></button>}<header {...drag} title="Drag to move. Double click to put it back"><Note /><span>{h!.name}</span>{phone ? <button className="icon" aria-label="Minimise the video" title="Minimise" onClick={() => game.foldTube(true)}><Minus /></button> : !aboard && <button className="icon" aria-label={small ? 'Make the video bigger' : 'Minimise the video'} title={small ? 'Bigger' : 'Minimise'} onClick={() => game.shrinkTube(!small)}>{small ? <Plus /> : <Minus />}</button>}<button className="icon" aria-label="Stop hearing this" title="Stop hearing this" onClick={() => game.hushMusic()}><Close /></button></header><div className="tube-box" ref={box} /></div>;
}
