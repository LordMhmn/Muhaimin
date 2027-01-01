import { cleanBags, type SavedBag } from '../shared/copybag';
import { cleanHour, type Hour } from '../shared/hours';
import type { Note } from './net/notes';
import { cleanSky, type Sky } from '../shared/sky';
import { useSyncExternalStore } from 'react';
import type { Me } from '../shared/account';
import { CARDS, cleanRoute, type Route } from '../shared/course';
import type { ClubId } from '../shared/clubs';
import type { Profile } from '../shared/protocol';
import type { Hand } from '../shared/swing';
import type { Round } from '../shared/round';
import type { VenueId } from '../shared/venue';
import type { Lie, PlannedShape, Shape } from '../shared/swing';
import type { GameState, Music } from '../shared/game';
import type { Daily, Earned } from '../shared/rewards';
import type { TourNow } from '../shared/tour';
import type { NetStatus } from './net/client';
import { dressed, randomGuest } from './outfits';

export type Resting = 'Tee' | 'Fairway' | 'Fringe' | 'Rough' | 'Bunker' | 'Green' | 'Hazard' | 'Cart path' | 'Trees' | 'Beach' | 'Out of bounds' | 'Holed';
export interface ShotCard {
  id: number; club: ClubId; grade: string; quality: number; power: number; tempo: string; shape: Shape;
  ballSpeedKmh: number; launchDeg: number;
  /** Filled in once the ball stops. */
  total: number | null; carry: number | null; apex: number | null; offline: number | null;
  note: string | null;
}
/** What a practice swing would have done. `trace` is the club's path into the ball, in fractions of a full swing. */
export interface Rehearsal { id: number; club: ClubId; power: number; metres: number; offline: number; path: number; bend: number; tempo: string; shape: Shape; grade: string; trace: [number, number][] }
export interface RosterEntry { id: string; name: string; you: boolean; bay: number; shots: number; best: number; connected: boolean; color: string; last: string | null; round: Round | null; handicap: number | null; bot: boolean; /** Which computer golfer it is, to save them by. */ seed: number | null; /** Came to watch. */ watcher: boolean; /** A member's number, to open their profile by. */ card?: string }
/** Whose profile is open: a member, a friend or a computer golfer; a guest has only a name. */
export type ProfileOf = { card: string } | { username: string } | { seed: number } | { guest: string };
export interface Settings { sound: boolean; /** Birds, wind and water, 0 to 1. */ ambience: number; /** The speakers in the carts, 0 to 1. */ music: number; /** The small window that follows each shot, and the clip it makes. */ clip: boolean; /** Spectators in tournaments. */ crowd: boolean; ballCam: boolean; /** Seen from behind while walking and watching the ball. */ third: boolean; height: number; /** How far the view and the pointer move for the same hand movement. */ mouse: number; quality: 'auto' | 'low' | 'medium' | 'high'; /** Distances in metres or yards. */ units: 'm' | 'yd' }

export interface UiState {
  screen: 'loading' | 'menu' | 'playing';
  loading: { progress: number; label: string; /** Where the player is going, while a course is being made ready. */ route?: Route };
  fatal: string | null;
  /** A phone held upright. The range is then drawn sideways, so it is always played horizontally. */
  upright: boolean;
  /** In the menu on a small screen: a card lies over the lower part of what is being looked at. */
  footed: boolean;
  profile: Profile;
  /** Who is signed in. */ account: Me | null; /** Whether accounts outlive a restart of the server. */ lasting: boolean; /** Whether the server can send email. */ mail: boolean; /** Whether signing up takes a key, and guests stay on the range. */ keyed: boolean; /** What the player has pencilled on their card. */ written: (number | null)[];
  settings: Settings;
  net: NetStatus; room: string | null; isPublic: boolean; /** On the server, but nobody else can come in. */ privately: boolean;
  /** Waiting for the server to wake: called with whether it did. */ waking: ((yes: boolean) => void) | null;
  joining: boolean; menuError: string | null;
  club: ClubId; aim: number; /** The direction called straight: down the range, or along the hole. */ line: number;
  /** On foot, or standing over a ball. */
  mode: 'walk' | 'ball';
  /** Head up at the target, moving the aim. */
  aiming: boolean;
  /** The shot being planned: size of swing and where it would come down. */
  /** One of the owner's trick clubs is in hand. */ magnet: boolean; /** Those clubs hole out; if not, they put the ball in the best place short of it. */ intoHole: boolean; /** Milliseconds to the server and back, and null where there is none or it is not answering. */ ping: number | null;
  /** The curve the player means to put on it, and the launch angle, as a share of the club's own. */ shape: PlannedShape; loft: number;
  /** The tee time, chosen in the menu and then the room's. */ hour: Hour; /** The weather, chosen in the menu the same way, and what it is where they are. */ skyWanted: Sky | 'any'; sky: Sky; /** Which holes, the same way. */ route: Route; /** Which place to play, chosen in the menu and then where they are. */ venue: VenueId;
  /** The poor lie the next shot is played from. */ badLie: { name: string; lie: Lie } | null;
  /** Putting: metres to the hole, how many centimetres higher it is, and whether the putt can be given. */ green: { m: number; rise: number; given: boolean } | null;
  /** On the course. */ round: Round | null;
  /** A seat of the clubhouse close enough to sit in, and whether they are sitting in one. */ chairNear: number | null; resting: boolean;
  /** Whose cart they sit in: 'me', another player's id, or null. */ seat: string | null; /** A cart close enough to get into, and whose. */ cartNear: { id: string; name: string } | null;
  /** Metres from the player to where their next shot is, on the course. */ toBall: number; /** From there to the flag, and how much higher it is. */ pin: { m: number; rise: number } | null;
  /** On the course: how strong it blows, which way from where the player faces (0 is straight away from them), and that in words. */ wind: { mph: number; turn: number; words: string } | null;
  /** The browser has handed the mouse to the game. */ captured: boolean; /** Tab pressed: the pointer is loose while walking. */ loose: boolean;
  plan: { size: number; /** A putt: metres it would stop beyond the hole on the flat, or short of it if below zero. */ past: number | null; metres: number; offline: number; /** Metres the landing spot is above the ball. */ rise: number } | null;
  /** Why a ball cannot go where the player is looking. */
  placeProblem: string | null;
  phase: 'address' | 'swinging' | 'flight' | 'result';
  shots: number; best: number;
  current: ShotCard | null; history: ShotCard[];
  roster: RosterEntry[]; watching: string | null; profileOf: ProfileOf | null; /** Changed in the middle of a round: carried from the next. */ nextProfile: Profile | null;
  /** What the golfer is holding instead of concentrating on the swing. */
  tool: 'none' | 'book' | 'scope' | 'drone'; /** The owner's drone, while it is in the air. */ drone: { /** Seconds recorded so far. */ rec: number | null; saving: boolean; track: boolean } | null;
  /** The spot marked in the yardage book, and what it takes to hit it there. `mine` when it is measured from the player's own ball or feet. */
  note: { metres: number; plays: number; rise: number; club: ClubId; size: number; short: number; left: number | null; surface: string; mine: boolean } | null;
  /** The shot that has just finished, shown for a moment. */ finished: { id: number; club: ClubId; total: number; carry: number; /** What it came to rest on. */ place: Resting; note: string; /** What the wind did to it. */ gust: string | null } | null;
  /** Stepped back from the ball: swings are measured but nothing is hit. */
  practice: boolean; rehearsal: Rehearsal | null;
  /** A hole just picked up, which can be taken back until then. */ lifted: { until: number; hole: number } | null;
  /** The tournament to open the page at. */ tourAt?: string;
  toast: { id: number; text: string } | null; /** What friends and the club have to say, at the side of the screen. */ notes: Note[];
  /** The leaderboard of the tournament being played. */ tour: TourNow | null;
  /** On the course only to watch. */ spectating: boolean; /** Coins won since this round began, shown until put away. */ earned: Earned[] | null; /** Computer golfers saved, and those met lately. */ golfers: { saved: number[]; met: number[] }; /** Bags put away under a name. */ bags: SavedBag[]; /** The day's goals and the purse, as the server last told them. */ daily: Daily | null; coins: number; /** Goes up when the owner has changed prices or clubs. */ balance: number;
  /** The game the group is playing, and which player in it this is. */ game: GameState | null; myId: string;
  /** The cart whose music the player can choose. */ tunable: { id: string; name: string; own: boolean; music: Music | null } | null;
  /** The cart whose music is loud enough to hear. */ heard: { key: string; name: string; own: boolean; music: Music } | null; /** Sitting in the cart whose TV shows the video: the window keeps out of the way until they get out. */ tubeAboard: boolean; /** On a phone the window is folded away to a tab, with the video paused, whenever the player is out of the cart. */ tubeFolded: boolean; tubeError: string | null; /** The row of emotes is open. */ emoting: boolean; /** The music window is minimised. */ tubeSmall: boolean; /** Music the player has shut out. */ hushed: string;
}

const read = <T,>(k: string, fallback: T): T => {
  try { const v = JSON.parse(localStorage.getItem(k) ?? 'null'); return v && typeof v === 'object' ? { ...fallback, ...v } : fallback; } catch { return fallback; }
};
/** Keys start with `palmera.`, the game's first name: changing them would lose everyone's saved choices. */
export const persist = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };

let state: UiState = {
  screen: 'loading', loading: { progress: 0, label: 'Warming up' }, fatal: null, upright: false, footed: false,
  profile: read<Profile>('palmera.profile', { name: '', hand: 'right' as Hand, outfit: randomGuest(), cartColour: 'white' }),
  emoting: false, tubeAboard: false, tubeFolded: false, tubeSmall: read('palmera.tubeSmall', { on: false }).on, settings: read<Settings>('palmera.settings', { sound: true, ambience: 0.5, music: 0.6, clip: true, crowd: true, ballCam: true, third: false, height: 0, mouse: 1, quality: 'auto', units: 'm' }),
  notes: [], account: null, lasting: true, mail: false, keyed: false, written: CARDS.map(() => null),
  net: 'solo', room: null, isPublic: true, privately: false, waking: null, joining: false, menuError: null,
  skyWanted: 'sunny', sky: 'sunny',
  drone: null, club: '7I', aim: 0, line: 0, mode: 'walk', chairNear: null, resting: false, aiming: false, shape: 'Straight', loft: 1, magnet: false, intoHole: read('palmera.intoHole', { on: true }).on, ping: null, spectating: false, tour: null, earned: null, profileOf: null, bags: cleanBags(read<unknown>('palmera.bags', [])), nextProfile: null, golfers: read('palmera.golfers', { saved: [] as number[], met: [] as number[] }), daily: null, coins: 0, balance: 0, venue: 'range', hour: 'day', route: 'front', badLie: null, green: null, round: null, seat: null, cartNear: null, toBall: 0, pin: null, wind: null, captured: false, loose: false, plan: null, placeProblem: null, phase: 'address', shots: 0, best: 0, current: null, history: [], roster: [], watching: null, tool: 'none', note: null, finished: null, practice: false, rehearsal: null, lifted: null, toast: null, game: null, myId: 'me', tunable: null, heard: null, tubeError: null, hushed: '',
};
try { state.route = cleanRoute(JSON.parse(localStorage.getItem('palmera.route') ?? '"front"')); } catch { /* private mode */ }
try { state.skyWanted = cleanSky(JSON.parse(localStorage.getItem('palmera.sky') ?? '"sunny"')); state.sky = state.skyWanted === 'any' ? 'sunny' : state.skyWanted; } catch { /* private mode */ }
try { state.hour = cleanHour(JSON.parse(localStorage.getItem('palmera.hour') ?? '"day"')); } catch { /* private mode */ }
try { if (localStorage.getItem('palmera.venue') === '"course"') state.venue = 'course'; } catch { /* private mode */ }
// Outfits saved by earlier versions are brought up to the current wardrobe.
state.profile.outfit = dressed(state.profile.outfit);

const listeners = new Set<() => void>();
export const getState = () => state;
export function setState(p: Partial<UiState> | ((s: UiState) => Partial<UiState>)): void {
  state = { ...state, ...(typeof p === 'function' ? p(state) : p) };
  listeners.forEach((l) => l());
}
export function useStore<T>(pick: (s: UiState) => T): T {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => pick(state));
}
let toastId = 0;
export const toast = (text: string) => setState({ toast: { id: ++toastId, text } });

/** True while the page itself is rotated a quarter turn. */
export const isTurned = (s: UiState = state) => s.upright && s.screen === 'playing';
