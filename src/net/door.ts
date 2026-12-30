/** Getting in while the server is asleep: our own waiting page, both at the address and inside the game. */
import { getState, setState } from '../store';

const SOLO = import.meta.env.VITE_SOLO === '1';
export class NotNow extends Error {}
const awake = async (ms: number): Promise<boolean> => {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), ms);
  try { const r = await fetch('/health', { cache: 'no-store', signal: stop.signal }); return r.ok && (await r.json()).ok === true; } catch { return false; } finally { clearTimeout(t); }
};
/** Resolves once the server answers. If that takes longer than a moment, the player waits on the putting green, or goes back with NotNow. */
export async function opened(): Promise<void> {
  if (SOLO || import.meta.env.VITE_SERVER_URL || await awake(2500)) return; getState().waking?.(false);
  return new Promise((ok, no) => setState({ waking: (yes) => { setState({ waking: null }); if (yes) ok(); else no(new NotNow()); } }));
}
export function keepDoor(): void {
  if (SOLO || !import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const go = () => void navigator.serviceWorker.register('/sw.js').catch(() => undefined); if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
}
