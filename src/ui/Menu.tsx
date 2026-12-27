import { useEffect, useState } from 'react';
import { CART_COLOURS, type Figure, type JoinMode, type Profile } from '../../shared/protocol';
import { CART_PAINT } from '../game/CartModel';
import { LOOKS, SKINS, outfit } from '../outfits';
import type { Game } from '../game/Game';
import { keep, lookOf } from '../net/account';
import { setState, useStore } from '../store';
import { indexText } from '../../shared/handicap';
import { Clubhouse } from './Clubhouse';
import { Person } from './icons';

/** Set by `npm run build:solo`: a server-less preview, so multiplayer is not offered rather than left broken. */
const SOLO = import.meta.env.VITE_SOLO === '1';

export function Menu({ game }: { game: Game }) {
  const saved = useStore((s) => s.profile), joining = useStore((s) => s.joining), error = useStore((s) => s.menuError);
  const invited = (new URLSearchParams(location.search).get('room') ?? '').toUpperCase().slice(0, 4);
  const [p, set] = useState<Profile>(saved);
  // The golfer standing on the tee tries everything on straight away.
  const setP = (n: Profile) => { set(n); game.preview(n); keep({ look: lookOf(n) }); };
  const me = useStore((s) => s.account), [house, setHouse] = useState(false), calls = me ? me.asking.length + me.invites.length : 0;
  useEffect(() => { set(saved); }, [saved]); // signing in brings the account's own clothes and name
  const [code, setCode] = useState(invited), venue = useStore((s) => s.venue), course = venue === 'course';
  const go = (mode: JoinMode | 'solo') => void game.play(mode, { ...p, name: p.name.trim() || 'Golfer' }, venue, code);
  const start = () => { if (joining) return; if (SOLO) { go('solo'); return; } if (code.length === 4) go('code'); else if (!code) go('quick'); else setState({ menuError: 'Room codes have four characters.' }); };
  const wear = (o: { figure?: Figure; shirt?: string; skin?: string }) => { const n = { ...p.outfit, ...o }; setP({ ...p, outfit: outfit(n.figure, n.shirt, n.skin) }); };

  return (
    <div className="menu">
      <div className="menu-card" onKeyDown={(e) => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement) start(); }}>
        <header>
          <h1 className="wordmark">Palmera</h1>
          <p>{SOLO ? 'Tropical golf. Solo preview: multiplayer needs the full game with its server.' : 'Tropical golf with real players.'}</p>
        </header>

        {!SOLO && <button type="button" className="who" onClick={() => setHouse(true)}><Person />{me ? <span><b>{me.name}</b><small>{me.index === null ? 'No handicap yet' : `Handicap ${indexText(me.index)}`}{calls ? `, ${calls} waiting for you` : me.party ? `, party of ${me.party.members.length}` : ''}</small></span> : <span><b>Sign in</b><small>Keep your rounds, handicap and friends</small></span>}<em>{me ? 'Clubhouse' : ''}</em></button>}

        <div className="field places" role="radiogroup" aria-label="Where to play">
          {([['course', 'Mountain Nine', 'Nine holes, par 36, after Damai in Sarawak'], ['range', 'Driving range', 'Ten bays by the sea, seven greens']] as const).map(([v, name, sub]) => (
            <button type="button" key={v} role="radio" aria-checked={venue === v} aria-label={name} onClick={() => setState({ venue: v })}><b>{name}</b><small>{sub}</small></button>
          ))}
        </div>

        <div className="pair">
        <label className="field"><span>Your name</span>
          <input value={p.name} maxLength={16} placeholder="Golfer" autoComplete="nickname" onChange={(e) => set({ ...p, name: e.target.value })} />
        </label>
          <Swatches label="Golf cart" options={CART_COLOURS.map((c) => CART_PAINT[c])} names={['White cart', 'Green cart', 'Navy cart']} value={CART_PAINT[p.cartColour]} onPick={(c) => setP({ ...p, cartColour: CART_COLOURS.find((k) => CART_PAINT[k] === c)! })} />
        </div>

        <div className="pair">
        <div className="field"><span id="fig-l">Golfer</span>
          <div className="seg" role="radiogroup" aria-labelledby="fig-l">
            {(['male', 'female'] as const).map((f) => (
              <button type="button" key={f} role="radio" aria-checked={p.outfit.figure === f} onClick={() => wear({ figure: f })}>{f === 'male' ? 'Male' : 'Female'}</button>
            ))}
          </div>
        </div>

        <div className="field"><span id="hand-l">Swings</span>
          <div className="seg" role="radiogroup" aria-labelledby="hand-l">
            {(['right', 'left'] as const).map((h) => (
              <button type="button" key={h} role="radio" aria-checked={p.hand === h} aria-label={`${h === 'right' ? 'Right' : 'Left'}-handed`} onClick={() => setP({ ...p, hand: h })}>{h === 'right' ? 'Right' : 'Left'}</button>
            ))}
          </div>
        </div>
        </div>

        <div className="pair">
          <Swatches label="Outfit" options={LOOKS[p.outfit.figure].map((l) => l.shirt)} names={LOOKS[p.outfit.figure].map((l) => l.name)} value={p.outfit.shirt} onPick={(shirt) => wear({ shirt })} />
          <Swatches label="Skin" options={SKINS} value={p.outfit.skin} onPick={(skin) => wear({ skin })} />
        </div>


        {error && <p className="error" role="alert">{error}</p>}

        <button className="btn primary big" type="button" disabled={joining} onClick={start}>
          {joining ? 'Joining…' : SOLO ? (course ? 'Tee off' : 'Start practising') : code.length === 4 ? `Join game ${code}` : course ? 'Play the nine with others' : 'Play on the public range'}
        </button>
        {!SOLO && <div className="row">
          <label className="code"><span>Room code</span>
            <input value={code} maxLength={4} placeholder="····" autoCapitalize="characters" autoComplete="off" spellCheck={false}
              onChange={(e) => { setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')); setState({ menuError: null }); }} />
          </label>
          <button className="btn" type="button" disabled={joining} onClick={() => go('create')}>Create private room</button>
        </div>}
        {!SOLO && <button className="textlink" type="button" disabled={joining} onClick={() => go('solo')}>{course ? 'Play alone' : 'Practise alone'}</button>}
      </div>
      {house && <Clubhouse game={game} close={() => setHouse(false)} join={(c) => { setHouse(false); setCode(c); void game.play('code', { ...p, name: p.name.trim() || 'Golfer' }, venue, c); }} />}
    </div>
  );
}

function Swatches({ label, options, names, value, onPick }: { label: string; options: string[]; names?: string[]; value: string; onPick: (c: string) => void }) {
  return (
    <div className="field"><span>{label}</span>
      <div className="swatches" role="radiogroup" aria-label={label}>
        {options.map((c, i) => <button type="button" key={c} role="radio" aria-checked={value === c} aria-label={names?.[i] ?? `${label} ${i + 1}`} title={names?.[i]} style={{ background: c }} onClick={() => onPick(c)} />)}
      </div>
    </div>
  );
}
