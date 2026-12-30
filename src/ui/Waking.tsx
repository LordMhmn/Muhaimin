import { useEffect, useRef } from 'react';
import page from '../../door/wake.html?raw';
import { useStore } from '../store';

const INSIDE = page.replace('const INSIDE = false;', 'const INSIDE = true;');
/** The waiting page over the menu, while the server wakes for a game or a sign-in. */
export function Waking() {
  const done = useStore((s) => s.waking), frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    if (!done) return; const hear = (e: MessageEvent) => { if (e.source === frame.current?.contentWindow) done(e.data === 'open'); }; addEventListener('message', hear); return () => removeEventListener('message', hear);
  }, [done]);
  return done && <iframe ref={frame} className="waking" title="Waiting for the course to open" srcDoc={INSIDE} />;
}
