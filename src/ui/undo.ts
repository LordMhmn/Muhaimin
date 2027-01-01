import { useEffect, useState } from 'react';
import { setState, useStore } from '../store';

/** The hole just picked up, while it can still be taken back, and the seconds left for that. */
export function useUndo(): [{ until: number; hole: number } | null, number] {
  const l = useStore((s) => s.lifted), [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!l) return; setNow(Date.now());
    const id = setInterval(() => { setNow(Date.now()); if (Date.now() >= l.until) setState((s) => (s.lifted === l ? { lifted: null } : {})); }, 250); return () => clearInterval(id);
  }, [l]);
  const left = l ? Math.min(10, Math.ceil((l.until - now) / 1000)) : 0; return [l && left > 0 ? l : null, left];
}
