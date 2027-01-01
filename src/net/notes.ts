/** What friends and the club have to say: small cards at the side of the screen, in the menu and on the course. */
import type { Me } from '../../shared/account';
import { SITES, siteOn } from '../../shared/course';
import type { Told } from '../../shared/tour';
import { getState, setState } from '../store';
import { ask, keep } from './account';

export type NoteKind = 'ask' | 'friend' | 'party' | 'joined' | 'gift' | 'word' | 'tour';
export interface Note {
  id: string; kind: NoteKind; name: string; text: string;
  /** What the first button does; the second says no. */ yes?: { label: string; path: string; body: object }; no?: { label: string; path: string; body: object };
  /** A tournament to have a look at. */ tour?: string;
  /** Answered: only the outcome is left to read. */ done?: boolean;
}

const clock = (ms: number) => new Date(ms).toLocaleString([], { ...(ms - Date.now() < 20 * 3_600_000 ? {} : { weekday: 'short', day: 'numeric', month: 'short' }), hour: '2-digit', minute: '2-digit' });
/** A hosted tournament, told when it is set up and again when it opens. */
export const tourNote = (t: Told, playing: boolean): Note => ({ id: `tour:${t.id}:${t.on ? 'on' : 'soon'}`, kind: 'tour', name: t.name, ...(playing ? {} : { tour: t.id }),
  text: `${t.on ? 'is open' : `opens ${clock(t.opens)}`} at ${SITES[siteOn(t.route)].name}, until ${clock(t.closes)}. ${t.prizes ? `${t.prizes.toLocaleString('en')} coins to play for. ` : ''}${t.fee ? `${t.fee.toLocaleString('en')} to enter.` : 'Free to enter.'}${t.word ? ` ${t.word}` : ''}` });
const wordNote = (at: number, text: string): Note => ({ id: `word:${at}`, kind: 'word', name: 'Announcement.', text });
/** Everything there is to say, given what was known before. */
export function notesFrom(was: Me | null, now: Me, playing: boolean): Note[] {
  const out: Note[] = [];
  for (const i of now.invites) out.push({ id: `party:${i.id}`, kind: 'party', name: i.from, text: 'invited you to a party', yes: { label: 'Join', path: 'party', body: { do: 'join', id: i.id } }, no: { label: 'No thanks', path: 'party', body: { do: 'refuse', id: i.id } } });
  for (const a of now.asking) out.push({ id: `ask:${a.username}`, kind: 'ask', name: a.name, text: 'added you as a friend', yes: { label: 'Accept', path: 'friends', body: { do: 'accept', username: a.username } }, no: { label: 'Decline', path: 'friends', body: { do: 'decline', username: a.username } } });
  for (const n of now.news ?? []) out.push({ id: `friend:${n.at}`, kind: 'friend', name: n.name, text: 'accepted. You are now friends' });
  // Whoever comes into a party this player was already in.
  if (was?.party && now.party?.id === was.party.id) for (const m of now.party.members) if (m.username !== now.username && !was.party.members.some((o) => o.username === m.username)) out.push({ id: `joined:${now.party.id}:${m.username}`, kind: 'joined', name: m.name, text: 'joined your party' });
  for (const w of now.words ?? []) out.push(wordNote(w.at, w.text));
  for (const t of now.hosted ?? []) out.push(tourNote(t, playing));
  // In the menu a gift is handed over in a window of its own.
  if (playing) for (const g of now.gifts ?? []) { const what = [g.coins ? `${g.coins.toLocaleString('en')} coins` : '', g.items.length ? `${g.items.length} ${g.items.length === 1 ? 'item' : 'items'}` : ''].filter(Boolean).join(' and '); out.push({ id: `gift:${g.at}`, kind: 'gift', name: g.prize ? 'Tournament' : 'A gift for you', text: `${what}. Waiting for you in the menu` }); }
  return out;
}

/** Shown already since signing in or coming back to the menu, and put away by hand. */
const shown = new Set<string>(), closed = new Set<string>();
let who = '';
/** After every answer from the server: adds what is new, takes away what was settled elsewhere. */
export function tell(was: Me | null, now: Me | null): void {
  if (!now) { shown.clear(); closed.clear(); who = ''; if (getState().notes.length) setState({ notes: [] }); return; }
  if (who !== now.username) { who = now.username; shown.clear(); closed.clear(); }
  const all = notesFrom(was, now, getState().screen === 'playing'), open = getState().notes, live = new Set(all.map((n) => n.id));
  const left = open.filter((n) => n.done || live.has(n.id) || n.kind === 'friend' || n.kind === 'joined' || n.kind === 'gift' || n.kind === 'word' || (n.kind === 'tour' && now.hosted?.some((t) => n.id.startsWith(`tour:${t.id}:`)))), fresh = all.filter((n) => !shown.has(n.id) && !closed.has(n.id) && !left.some((o) => o.id === n.id));
  // An invitation taken back may come again.
  for (const id of [...shown, ...closed]) if (/^(ask|party):/.test(id) && !live.has(id)) { shown.delete(id); closed.delete(id); }
  if (!fresh.length && left.length === open.length) return;
  fresh.forEach((n) => shown.add(n.id)); setState({ notes: [...left, ...fresh] });
  const heard = fresh.filter((n) => n.kind === 'friend').map((n) => +n.id.slice(7)); if (heard.length) keep({ heard });
}
/** Said by the server to everybody in a game, guests included. The same card comes with the next answer about the account, and is not shown twice. */
export function hear(text: string, word?: number, told?: Told): void {
  const n = told ? tourNote(told, true) : wordNote(word!, text); if (shown.has(n.id) || closed.has(n.id)) return; shown.add(n.id); setState((s) => ({ notes: [...s.notes, n] }));
}
/** Back from a round: whatever is still waiting for an answer is shown once more. */
export function remind(): void { for (const id of [...shown]) if (!/^(word|tour):/.test(id)) shown.delete(id); const me = getState().account; if (me) tell(me, { ...me, news: [] }); }
/** Gone from the screen: by hand, or because its time was up. */
export function putAway(id: string, byHand = false): void { if (byHand) closed.add(id); setState((s) => ({ notes: s.notes.filter((n) => n.id !== id) })); }
export async function answer(n: Note, yes: boolean): Promise<void> {
  const a = yes ? n.yes : n.no; if (!a) return; closed.add(n.id); let text = '';
  try { await ask(a.path, a.body); text = !yes ? '' : n.kind === 'ask' ? 'is now your friend' : 'has you in the party'; } catch (e) { text = (e as Error).message; setState((s) => ({ notes: [...s.notes.filter((o) => o.id !== n.id), { id: n.id, kind: n.kind, name: '', text, done: true }] })); return; }
  setState((s) => ({ notes: text ? [...s.notes.filter((o) => o.id !== n.id), { id: n.id, kind: n.kind, name: n.name, text, done: true }] : s.notes.filter((o) => o.id !== n.id) }));
}
