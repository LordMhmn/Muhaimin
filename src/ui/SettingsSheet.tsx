import { useState } from 'react';
import { detectQuality } from '../game/quality';
import type { Game } from '../game/Game';
import { useStore, type Settings } from '../store';
import { useDialog } from './Hud';
import { Close } from './icons';

export function SettingsSheet({ game, close }: { game: Game; close: () => void }) {
  const ref = useDialog(close, game);
  return (
    <div className="scrim" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="sheet panel" role="dialog" aria-label="Settings" ref={ref} tabIndex={-1}>
        <header><h2>Settings</h2><button className="icon" aria-label="Close" onClick={close}><Close /></button></header>
        <SettingsFields game={game} />
      </div>
    </div>
  );
}

export function SettingsFields({ game }: { game: Game }) {
  const [keyboard] = useState(() => matchMedia('(any-pointer: fine)').matches), s = useStore((x) => x.settings), hand = useStore((x) => x.profile.hand);
  const set = (p: Partial<Settings>) => game.applySettings({ ...s, ...p });
  const slider = (key: 'height' | 'mouse' | 'ambience' | 'music', label: string, lo: string, hi: string, min = -1, max = 1) => (
    <label className="field"><span>{label}</span>
      <input type="range" min={min} max={max} step={0.05} value={s[key]} onChange={(e) => set({ [key]: Number(e.target.value) })} />
      <small className="ends"><i>{lo}</i><i>{hi}</i></small>
    </label>
  );
  return (
    <div className="settings">
      <section><h3>Playing</h3>
        <div className="field"><span>You swing</span>
          <div className="seg" role="radiogroup">
            {(['right', 'left'] as const).map((h) => <button key={h} role="radio" aria-checked={hand === h} onClick={() => game.setHand(h)}>{h === 'right' ? 'Right-handed' : 'Left-handed'}</button>)}
          </div>
        </div>
        <div className="field"><span>Distances</span>
          <div className="seg" role="radiogroup" aria-label="Distances">
            {(['m', 'yd'] as const).map((u) => <button key={u} role="radio" aria-checked={s.units === u} onClick={() => set({ units: u })}>{u === 'm' ? 'Metres' : 'Yards'}</button>)}
          </div>
          <small>With yards, putts and heights are in feet.</small>
        </div>
      </section><section><h3>View</h3>
        {slider('height', 'Eye height', 'Lower', 'Taller')}
        {slider('mouse', 'Mouse and pointer speed', 'Slower', 'Faster', 0.3, 2.5)}
        <div className="field"><span>View while walking</span>
          <div className="seg" role="radiogroup">
            {([false, true] as const).map((t) => <button key={String(t)} role="radio" aria-checked={s.third === t} onClick={() => set({ third: t })}>{t ? 'Third person' : 'First person'}</button>)}
          </div>
          <small>Over the ball the view is always straight down.</small>
        </div>
        <label className="switch"><input type="checkbox" checked={s.ballCam} onChange={(e) => set({ ballCam: e.target.checked })} /><span>Zoom in while watching the ball</span></label>
        <label className="switch"><input type="checkbox" checked={s.clip} onChange={(e) => set({ clip: e.target.checked })} /><span>Ball cam window on every shot</span></label>
        <label className="switch"><input type="checkbox" checked={s.crowd} onChange={(e) => set({ crowd: e.target.checked })} /><span>Spectators in tournaments</span></label>
      </section><section><h3>Sound</h3>
        <label className="switch"><input type="checkbox" checked={s.sound} onChange={(e) => set({ sound: e.target.checked })} /><span>Sound</span></label>
        {s.sound && slider('ambience', 'Background sounds', 'Off', 'Loud', 0, 1)}
        {s.sound && slider('music', 'Cart music', 'Off', 'Loud', 0, 1)}
      </section><section><h3>Graphics</h3>
        <div className="field"><span>Quality</span>
          <div className="seg" role="radiogroup">
            {(['auto', 'low', 'medium', 'high'] as const).map((q) => <button key={q} role="radio" aria-checked={s.quality === q} onClick={() => set({ quality: q })}>{q === 'auto' ? `Auto: ${detectQuality()}` : q[0].toUpperCase() + q.slice(1)}</button>)}
          </div>
          <small>{{ low: 'Lightest scenery and a softer picture. The coolest and smoothest.', medium: 'Shade, sunbeams and fuller planting.', high: 'Sharpest picture, thickest planting, reflections in the lakes. Needs a strong device.' }[s.quality === 'auto' ? detectQuality() : s.quality]} Changes at once, after a few seconds of loading.</small>
        </div>
      </section>
      {keyboard && <section className="wide"><h3>Keys</h3><dl className="keys">
          <dt>Walking</dt><dd>Mouse look, W A S D move, Shift run, Space jump, F put a ball down or play your shot, C get in or out of a cart or sit in a chair, V first or third person</dd>
          <dt>Emotes</dt><dd>H opens them. 1 clap, 2 cheer, 3 sad, 4 crash out</dd>
          <dt>Infotainment</dt><dd>M chooses what the cart’s radio and TV play, in the cart or beside your own. The shop fits either to yours. Drag the video window by its top bar to move it</dd>
          <dt>Driving</dt><dd>W S go and reverse, A D steer, Shift boost, Space brake. Sand, streams and lakes slow the cart but do not stop it</dd>
          <dt>Over the ball</dt><dd>Drag to swing, hold Space to look at the target and move it, X shot shape, U and J (tap or hold) raise and lower the launch angle, P practice swing, ← → fine aim, F step away, N next ball</dd>
          <dt>Any time</dt><dd>L metres or yards, mouse wheel or Q E change club, Y yardage book, R rangefinder (click to measure, scroll or Q E to zoom)</dd>
          <dt>On the course</dt><dd>G go straight to your ball or the next tee, T scorecard, O course map, K take a putt that is given</dd>
          <dt>Ball cam</dt><dd>B save the clip, Z close it</dd>
          <dt>Pointer</dt><dd>Tab frees it while walking, Esc hands it back to the computer</dd>
        </dl></section>}
    </div>
  );
}
