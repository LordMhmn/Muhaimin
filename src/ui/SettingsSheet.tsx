import type { Game } from '../game/Game';
import { useStore, type Settings } from '../store';
import { useDialog } from './Hud';
import { Close } from './icons';

export function SettingsSheet({ game, close }: { game: Game; close: () => void }) {
  const s = useStore((x) => x.settings), hand = useStore((x) => x.profile.hand);
  const ref = useDialog(close);
  const set = (p: Partial<Settings>) => game.applySettings({ ...s, ...p });
  const slider = (key: 'height' | 'stand', label: string, lo: string, hi: string) => (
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
        {slider('stand', 'Distance from the ball', 'Closer', 'Further')}
        <label className="switch"><input type="checkbox" checked={s.headDown} onChange={(e) => set({ headDown: e.target.checked })} /><span>Look down at the ball while swinging</span></label>
        <label className="switch"><input type="checkbox" checked={s.ballCam} onChange={(e) => set({ ballCam: e.target.checked })} /><span>Zoom in while watching the ball</span></label>
        <label className="switch"><input type="checkbox" checked={s.sound} onChange={(e) => set({ sound: e.target.checked })} /><span>Sound</span></label>
        <div className="field"><span>Graphics</span>
          <div className="seg" role="radiogroup">
            {(['auto', 'low', 'medium', 'high'] as const).map((q) => <button key={q} role="radio" aria-checked={s.quality === q} onClick={() => set({ quality: q })}>{q[0].toUpperCase() + q.slice(1)}</button>)}
          </div>
          <small>Applies the next time the page loads.</small>
        </div>
        <p className="keys">Keyboard: ← → aim, ↑ ↓ change club, space for the next ball, Y yardage book (Q and E turn pages), R rangefinder, P practice swing.</p>
      </div>
    </div>
  );
}
