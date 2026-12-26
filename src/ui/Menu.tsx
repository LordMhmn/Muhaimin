import { useState, type FormEvent } from 'react';
import type { JoinMode, Profile } from '../../shared/protocol';
import type { Game } from '../game/Game';
import { setState, useStore } from '../store';

export const SHIRTS = ['#e4573d', '#f4f1e6', '#2f6fb5', '#1f7a63', '#f0a93b', '#33343c'];
export const SKINS = ['#f0c9a6', '#d9a57c', '#c68e64', '#9a6743', '#6b4429'];
/** Trousers and cap that suit each shirt. */
const MATCH: Record<string, [string, string]> = {
  '#e4573d': ['#efe7d6', '#fbf8f0'], '#f4f1e6': ['#2c3a4a', '#1f7a63'], '#2f6fb5': ['#efe7d6', '#fbf8f0'],
  '#1f7a63': ['#d8c7a3', '#fbf8f0'], '#f0a93b': ['#2c3a4a', '#fbf8f0'], '#33343c': ['#8d9196', '#e4573d'],
};

export function Menu({ game }: { game: Game }) {
  const saved = useStore((s) => s.profile), joining = useStore((s) => s.joining), error = useStore((s) => s.menuError);
  const invited = (new URLSearchParams(location.search).get('room') ?? '').toUpperCase().slice(0, 4);
  const [p, setP] = useState<Profile>(saved);
  const [code, setCode] = useState(invited);
  const go = (mode: JoinMode | 'solo') => void game.play(mode, { ...p, name: p.name.trim() || 'Golfer' }, code);
  const submit = (e: FormEvent) => { e.preventDefault(); if (joining) return; if (code.length === 4) go('code'); else if (!code) go('quick'); else setState({ menuError: 'Room codes have four characters.' }); };
  const shirt = (c: string) => setP({ ...p, outfit: { ...p.outfit, shirt: c, trousers: MATCH[c][0], cap: MATCH[c][1] } });

  return (
    <div className="menu">
      <form className="menu-card" onSubmit={submit}>
        <header>
          <h1 className="wordmark">Palmera</h1>
          <p>Ocean-side driving range. Ten bays, real players.</p>
        </header>

        <label className="field"><span>Your name</span>
          <input value={p.name} maxLength={16} placeholder="Golfer" autoComplete="nickname" onChange={(e) => setP({ ...p, name: e.target.value })} />
        </label>

        <div className="field"><span id="hand-l">You swing</span>
          <div className="seg" role="radiogroup" aria-labelledby="hand-l">
            {(['right', 'left'] as const).map((h) => (
              <button type="button" key={h} role="radio" aria-checked={p.hand === h} onClick={() => setP({ ...p, hand: h })}>{h === 'right' ? 'Right-handed' : 'Left-handed'}</button>
            ))}
          </div>
        </div>

        <div className="field two">
          <Swatches label="Shirt" options={SHIRTS} value={p.outfit.shirt} onPick={shirt} />
          <Swatches label="Skin" options={SKINS} value={p.outfit.skin} onPick={(c) => setP({ ...p, outfit: { ...p.outfit, skin: c } })} />
        </div>

        {error && <p className="error" role="alert">{error}</p>}

        <button className="btn primary big" type="submit" disabled={joining}>
          {joining ? 'Joining…' : code.length === 4 ? `Join range ${code}` : 'Play on the public range'}
        </button>
        <div className="row">
          <label className="code"><span>Room code</span>
            <input value={code} maxLength={4} placeholder="····" autoCapitalize="characters" autoComplete="off" spellCheck={false}
              onChange={(e) => { setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')); setState({ menuError: null }); }} />
          </label>
          <button className="btn" type="button" disabled={joining} onClick={() => go('create')}>Create private room</button>
        </div>
        <button className="textlink" type="button" disabled={joining} onClick={() => go('solo')}>Practise alone, offline</button>
      </form>
    </div>
  );
}

export function Swatches({ label, options, value, onPick }: { label: string; options: string[]; value: string; onPick: (c: string) => void }) {
  return (
    <div className="field"><span>{label}</span>
      <div className="swatches" role="radiogroup" aria-label={label}>
        {options.map((c, i) => <button type="button" key={c} role="radio" aria-checked={value === c} aria-label={`${label} ${i + 1}`} style={{ background: c }} onClick={() => onPick(c)} />)}
      </div>
    </div>
  );
}
