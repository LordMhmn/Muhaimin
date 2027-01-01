/** What the browser and the server tell each other about accounts, friends and parties. */
import type { Hosted, Told } from './tour';
import type { SavedBag } from './copybag';
import type { Route } from './course';
import type { Change } from './balance';
import type { Kit } from './gear';
import type { Stuff } from './stuff';
import type { PlayedRound } from './handicap';
import type { CartColour, Outfit } from './protocol';
import type { Bests, Daily } from './rewards';
import type { Hand } from './swing';
import type { VenueId } from './venue';

export interface Look { hand: Hand; outfit: Outfit; cartColour: CartColour; kit?: Kit; stuff?: Stuff }
/** Where someone is right now. */
export interface Whereabouts { online: boolean; playing: null | { venue: VenueId; route: Route; kind: 'public' | 'private' | 'alone'; /** Room code, when you may join. */ room: string | null; hole: number | null; players: number } }
export interface Friend extends Whereabouts { username: string; name: string; index: number | null; /** What they look like, for the picture beside their name. */ outfit?: Outfit | null }
export interface PartyView { id: string; leader: string; members: Friend[]; invited: string[] }
export interface LiveGame { room: string | null; venue: VenueId; route: Route; kind: 'public' | 'friends'; players: { name: string; status: string; friend: boolean; card?: string }[]; full: boolean }
/** Something the owner of the game gave, or a prize won. */
export interface Gift { at: number; coins: number; items: string[]; note: string; prize?: boolean }
/** A player as the owner sees them. No address, no password. */
export interface Known { username: string; name: string; since: number; coins: number; items: string[]; rounds: number; index: number | null; online: boolean }
/** A key that lets one person make one account. */
export interface SignKey { code: string; at: number; /** Who it is for, in the owner's words. */ note: string; /** Once somebody has made an account with it. */ used?: { at: number; username: string } }
export const KEYS_MOST = 200;
export interface Office { players: Known[]; /** Newest first. */ keys: SignKey[]; log: { at: number; to: string; coins: number; items: string[]; taken: boolean; note: string }[]; /** What was changed on the balance page, newest first. */ changes: Change[]; /** Tournaments the owner set up, newest first, with who is in and what they paid. */ hosted: (Hosted & { entered: number; taken: number })[] }
export interface Me {
  username: string; name: string; /** Confirmed address for a forgotten password, and one still waiting for its code. Only ever sent to its owner. */ email: string | null; emailWaiting: string | null; since: number; index: number | null; nines: number; rounds: PlayedRound[];
  stats: { shots: number; longest: number; rounds: number }; look: Look | null; settings: Record<string, unknown> | null; /** Computer golfers they saved; null when they never have. */ golfers?: number[] | null; /** Saved bags; null when they never saved one. */ bags?: SavedBag[] | null;
  coins: number; bests: Bests; daily: Daily; /** Bought or given: ids from `shop.ts`. */ items?: string[]; /** The owner of the game. */ owner?: boolean; /** Gifts not looked at yet. */ gifts?: Gift[]; /** People who said yes, not yet told. */ news?: { at: number; username: string; name: string }[];
  friends: Friend[]; asking: { username: string; name: string }[]; asked: { username: string; name: string }[];
  /** Hosted tournaments they are not in yet. */ hosted?: Told[]; /** What the owner said to everybody a moment ago. */ words?: { at: number; text: string }[];
  party: PartyView | null; invites: { id: string; from: string }[]; live: LiveGame[];
}
export const NAME_MAX = 16;
export const USERNAME = /^[a-z0-9_.]{3,20}$/;
export const PASSWORD_MIN = 8;
export const EMAIL = /^[^\s@<>,;"]{1,64}@[^\s@<>,;"]+\.[^\s@<>,;"]{2,}$/;
// eslint-disable-next-line no-control-regex
export const cleanName = (v: unknown): string => (typeof v === 'string' ? [...v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, '').trim()].slice(0, NAME_MAX).join('') : '');
