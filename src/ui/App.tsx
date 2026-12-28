import { useEffect, useRef, useState } from 'react';
import { Game } from '../game/Game';
import { isTurned, setState, useStore } from '../store';
import { watchAccount } from '../net/account';
import { Hud } from './Hud';
import { Menu } from './Menu';
import { Notes } from './Notes';
import { ProfileSheet } from './Profile';

declare global { interface Window { __game?: Game } }

export function App() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [game, setGame] = useState<Game | null>(null);
  const screen = useStore((s) => s.screen), fatal = useStore((s) => s.fatal), loading = useStore((s) => s.loading);

  const turned = useStore(isTurned);
  useEffect(() => {
    const phone = matchMedia('(pointer: coarse) and (orientation: portrait) and (max-width: 600px)');
    const read = () => setState({ upright: phone.matches });
    read(); phone.addEventListener('change', read);
    return () => phone.removeEventListener('change', read);
  }, []);

  useEffect(() => {
    let g: Game;
    try { g = new Game(canvas.current!); } catch {
      setState({ fatal: 'This browser could not start 3D graphics. Turn on hardware acceleration, or try Chrome, Edge or Safari.' });
      return;
    }
    window.__game = g;
    setGame(g);
    const unwatch = watchAccount((p, s) => { g.applySettings(s); g.preview(p); });
    g.load().catch((e) => { console.error(e); setState({ fatal: 'The game could not be loaded. Reload the page to try again.' }); });
    return () => { unwatch(); g.dispose(); };
  }, []);

  return (
    <main className={turned ? 'app turned' : 'app'}>
      <canvas ref={canvas} className="stage" aria-label="Golf" />
      <div className="marks" hidden={screen !== 'playing'} />
      {screen === 'loading' && !fatal && (
        <div className="loading">
          <h1 className="wordmark">Concede</h1>
          <div className="bar"><i style={{ transform: `scaleX(${loading.progress})` }} /></div>
          <p>{loading.label}</p>
        </div>
      )}
      {screen === 'menu' && game && <Menu game={game} />}
      {screen === 'playing' && game && <Hud game={game} />}
      {game && <ProfileSheet game={game} />}
      {game && screen !== 'loading' && <Notes />}
      {fatal && <div className="fatal" role="alert"><p>{fatal}</p><button className="btn primary" onClick={() => location.reload()}>Reload</button></div>}
    </main>
  );
}
