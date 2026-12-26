import type { Game } from '../game/Game';
import { useStore, type Settings } from '../store';
import { useDialog } from './Hud';
import { Close } from './icons';

export function SettingsSheet({ game, close }: { game: Game; close: () => void }) {
  const s = useStore((x) => x.settings), hand = useStore((x) => x.profile.hand);
  const ref = useDialog(close);
  const set = (p: Partial<Settings>) => game.applySettings({ ...s, ...p });
  const slider = (key: 'height', label: string, lo: string, hi: string) => (
    <label className="field"><span>{label}</span>
      <input type="range" min={-1} max={1} step={0.05} value={s[key]} onChange={(e) => set({ [key]: Number(e.target.value) })} />
      <small className="ends"><i>{lo}</i><i>{hi}</i></small>
    </label>
  );
  return (
    <div className="scrim" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="sheet panel" role="dialog" aria-label="Settings" ref={ref} tabIndex={-1}>
        <header><h2>Settings</h2><button className="icon" aria-label="Close" onClick={close}><Close /></button></header>
        <div className="field"><span>You swing</span>
          <div className="seg" role="radiogroup">
            {(['right', 'left'] as const).map((h) => <button key={h} role="radio" aria-checked={hand === h} onClick={() => game.setHand(h)}>{h === 'right' ? 'Right-handed' : 'Left-handed'}</button>)}
          </div>
        </div>
        {slider('height', 'Eye height', 'Lower', 'Taller')}
        <div className="field"><span>View while walking</span>
          <div className="seg" role="radiogroup">
            {([false, true] as const).map((t) => <button key={String(t)} role="radio" aria-checked={s.third === t} onClick={() => set({ third: t })}>{t ? 'Third person' : 'First person'}</button>)}
          </div>
          <small>Over the ball the view is always straight down.</small>
        </div>
        <label className="switch"><input type="checkbox" checked={s.ballCam} onChange={(e) => set({ ballCam: e.target.checked })} /><span>Zoom in while watching the ball</span></label>
        <label className="switch"><input type="checkbox" checked={s.sound} onChange={(e) => set({ sound: e.target.checked })} /><span>Sound</span></label>
        <div className="field"><span>Graphics</span>
          <div className="seg" role="radiogroup">
            {(['auto', 'low', 'medium', 'high'] as const).map((q) => <button key={q} role="radio" aria-checked={s.quality === q} onClick={() => set({ quality: q })}>{q[0].toUpperCase() + q.slice(1)}</button>)}
          </div>
          <small>Applies the next time the page loads.</small>
        </div>
        <dl className="keys">
          <dt>Walking</dt><dd>W A S D move, Shift run, Space jump, mouse look, E put a ball down, V first or third person</dd>
          <dt>Over the ball</dt><dd>Hold Space to look at the target and move it, drag to swing, P practice swing, E step away, N next ball, ← → fine aim</dd>
          <dt>Any time</dt><dd>↑ ↓ change club, Y yardage book (Q and E turn pages), R rangefinder</dd>
        </dl>
      </div>
    </div>
  );
}
