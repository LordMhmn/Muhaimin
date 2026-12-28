/** The browser's side of accounts: asks the server, and keeps what it says in the store. */
import type { Look, Me } from '../../shared/account';
import type { Profile } from '../../shared/protocol';
import { takeGolfers } from './golfers';
import { getState, persist, setState, toast, type Settings } from '../store';

const SOLO = import.meta.env.VITE_SOLO === '1';
interface Reply { me?: Me | null; said?: string | null; error?: string; lasting?: boolean; mail?: boolean }
export async function ask(path: string, body?: unknown): Promise<Reply> {
  let res: Response;
  try { res = await fetch(`/api/${path}`, body === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); } catch { throw new Error('The server could not be reached. Check your connection.'); }
  const r = await res.json().catch(() => ({ error: 'The server did not answer properly.' })) as Reply; if (!res.ok) throw new Error(r.error ?? 'Something went wrong.');
  if ('me' in r) { const was = getState().account; setState({ account: r.me ?? null, ...(r.lasting === undefined ? {} : { lasting: r.lasting }), ...(r.mail === undefined ? {} : { mail: r.mail }) }); if (was && r.me) news(was, r.me); } return r;
}
/** Says so when a friend or a party calls while playing. */
function news(was: Me, now: Me): void {
  if (getState().screen !== 'playing') return;
  const p = now.invites.find((i) => !was.invites.some((o) => o.id === i.id)); if (p) { toast(`${p.from} invited you to a party`); return; }
  const f = now.asking.find((a) => !was.asking.some((o) => o.username === a.username)); if (f) toast(`${f.name} wants to be friends`);
}
export const lookOf = ({ hand, outfit, cartColour }: Profile): Look => ({ hand, outfit, cartColour });

/** Puts on the clothes and settings kept with the account; a new account takes the ones in use. */
export function wearAccount(apply: (p: Profile, s: Settings) => void): void {
  const { account: me, profile, settings } = getState(); if (!me) return;
  const p = { ...profile, name: me.name, ...(me.look ?? {}) }, s = { ...settings, ...(me.settings as Partial<Settings> | null ?? {}), quality: settings.quality }; persist('palmera.profile', p); setState({ profile: p }); apply(p, s);
  if (!waiting.golfers) takeGolfers(me.golfers);
  if (!me.look || !me.settings) keep({ look: lookOf(p), settings: s });
}
let waiting: { look?: Look; settings?: Partial<Settings>; name?: string; golfers?: number[] } = {}, timer = 0;
/** Saves to the account a moment after the last change. How good the graphics are stays with the device. */
export function keep(change: typeof waiting): void {
  if (!getState().account) return; waiting = { ...waiting, ...change }; clearTimeout(timer); timer = window.setTimeout(() => void flush().catch(() => undefined), 800);
}
export async function flush(): Promise<void> { clearTimeout(timer); const w = waiting; if (!Object.keys(w).length || !getState().account) return; waiting = {}; if (w.settings) { const { quality: _q, ...s } = w.settings; w.settings = s; } await ask('me', w); }

/** Finds out who is signed in, then keeps friends, invitations and games up to date. */
export function watchAccount(apply: (p: Profile, s: Settings) => void): () => void {
  if (SOLO) return () => undefined; let stopped = false, t = 0, first = true;
  const again = async () => {
    if (!document.hidden && (first || getState().account)) try { await ask('me'); if (first) { first = false; if (!stopped) wearAccount(apply); } } catch { /* the next try may do better */ }
    if (!stopped) t = window.setTimeout(again, getState().screen === 'playing' ? 15_000 : 8000);
  };
  void again(); return () => { stopped = true; clearTimeout(t); };
}
