/** How a group plays together: the kind of game, who goes when, and the music on the carts. */
import { CARDS, type Route } from './course';
import type { Round } from './round';

export const FORMATS = [['stroke', 'Stroke play', 'Everyone for themselves. Fewest strokes wins.'], ['match', 'Match play', 'Two sides. Win holes, not strokes.'], ['scramble', 'Scramble', 'One team. All hit, then all play the best ball.']] as const;
export type Format = (typeof FORMATS)[number][0];
export const ORDERS = [['ready', 'Ready golf', 'Hit as soon as you are ready.'], ['turns', 'In turn', 'Best last hole tees off first, then furthest from the flag.']] as const;
export type Order = (typeof ORDERS)[number][0];
export const BOTS_MAX = 3;
/** A round is a group of four at most. Others may come along to watch. */
export const PLAYERS_MAX = 4, WATCHERS_MAX = 8;
/** Chosen by whoever opens the game. Each computer golfer is a number that says who they are. */
export interface Rules { format: Format; order: Order; bots: number[] }
export const PLAIN_RULES: Rules = { format: 'stroke', order: 'ready', bots: [] };
/** How the group stands, sent whenever it changes. */
export interface GameState {
  format: Format; order: Order; /** The holes being played. */ route: Route;
  /** Everyone finishes a hole before anyone starts the next. */ together: boolean;
  hole: number; /** Whose shot it is; null when anyone may play. */ turn: string | null; /** In turn: a ball is still on its way. */ moving: boolean;
  /** Match play: who is on which side, and who won each hole. 2 is a half. */ sides: Record<string, 0 | 1> | null; won: (0 | 1 | 2 | null)[];
}
/** Why this player has to wait, or null if they may hit. */
export function mustWait(g: GameState | null, id: string, r: Round | null, name: (id: string) => string): string | null {
  if (!g || !r || r.done) return null;
  if (r.wait) return 'Waiting for your partners to hit'; if (!g.together) return null;
  if (r.hole > g.hole) return `Waiting for the others to finish hole ${CARDS[g.hole].n}`;
  if (g.order === 'turns') { if (g.moving) return 'Wait for the ball to stop'; if (g.turn && g.turn !== id) return `It is ${name(g.turn)}’s turn`; }
  return null;
}
/** Match score as golfers say it, seen from one side. */
export function matchScore(won: GameState['won'], side: 0 | 1, holes = won.length): { up: number; left: number; over: boolean; text: string } {
  let up = 0, left = holes, over = false;
  for (const w of won) { if (w === null || over) continue; left--; if (w === side) up++; else if (w !== 2) up--; if (Math.abs(up) > left) over = true; }
  const n = Math.abs(up), ended = over || left === 0;
  return { up, left, over: ended, text: ended ? (n === 0 ? 'Match halved' : `${up > 0 ? 'Won' : 'Lost'} ${left ? `${n} & ${left}` : `${n} up`}`) : n === 0 ? 'All square' : `${n} ${up > 0 ? 'up' : 'down'}` };
}
/** Whoever only watches leaves all four places to the computer golfers. */
export function cleanRules(v: unknown, most = BOTS_MAX): Rules {
  const o = (v ?? {}) as Partial<Rules>;
  return { format: FORMATS.find(([k]) => k === o.format)?.[0] ?? 'stroke', order: ORDERS.find(([k]) => k === o.order)?.[0] ?? 'ready', bots: Array.isArray(o.bots) ? o.bots.filter((n) => Number.isSafeInteger(n) && n >= 0).slice(0, most) : [] };
}

// ---------------------------------------------------------------- the speaker in the cart
export const STATIONS = [['bossa', 'Bossa by the bay'], ['lofi', 'Back nine lo-fi'], ['steel', 'Island steel']] as const;
export type Tune = { src: 'youtube'; id: string } | { src: 'list'; id: string } | { src: 'radio'; id: string };
/** `since` is when it was put on, in seconds of the room's day, so everyone hears the same bar. */
export type Music = Tune & { since: number };
export function cleanTune(v: unknown): Tune | null {
  const o = v as Partial<Tune> | null; if (!o || typeof o.id !== 'string') return null;
  if (o.src === 'youtube' && /^[\w-]{11}$/.test(o.id)) return { src: 'youtube', id: o.id }; if (o.src === 'list' && /^[\w-]{12,64}$/.test(o.id)) return { src: 'list', id: o.id };
  return o.src === 'radio' && STATIONS.some(([k]) => k === o.id) ? { src: 'radio', id: o.id } : null;
}
export const tuneTitle = (m: Tune): string => (m.src === 'radio' ? STATIONS.find(([k]) => k === m.id)?.[1] ?? 'Radio' : m.src === 'list' ? 'YouTube playlist' : 'YouTube');
/** Reads a pasted YouTube link: a video, a short, or a playlist. */
export function tuneFrom(text: string): Tune | null {
  const t = text.trim(); if (/^[\w-]{11}$/.test(t)) return { src: 'youtube', id: t };
  let u: URL; try { u = new URL(/^https?:/i.test(t) ? t : `https://${t}`); } catch { return null; }
  const host = u.hostname.replace(/^(www|m|music)\./, ''); if (host !== 'youtube.com' && host !== 'youtu.be' && host !== 'youtube-nocookie.com') return null;
  const id = host === 'youtu.be' ? u.pathname.slice(1).split('/')[0] : u.searchParams.get('v') ?? /^\/(?:shorts|live|embed)\/([\w-]{11})/.exec(u.pathname)?.[1] ?? '';
  return cleanTune({ src: 'youtube', id }) ?? cleanTune({ src: 'list', id: u.searchParams.get('list') ?? '' });
}
/** How far the speaker carries, and how loud it is at a distance: full in the cart, gone at the edge. */
export const SPEAKER_REACH = 45;
export const speakerLoudness = (d: number) => { const k = Math.max(0, 1 - Math.max(0, d - 1.5) / SPEAKER_REACH); return (k * k) / (1 + Math.max(0, d - 1.5) / 14); };
