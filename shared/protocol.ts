/** Messages exchanged over the WebSocket. JSON; shots are a few hundred bytes, idle traffic is near zero. */
import type { ClubId } from './clubs';
import type { ShotResult } from './physics';
import type { Hand, SwingGrade, SwingInput } from './swing';
import type { CartPose } from './cart';
import type { Round } from './round';
import type { TourNow, Told } from './tour';
import type { GameState, Music, Rules, Tune } from './game';
import type { VenueId } from './venue';
import type { Hour } from './hours';
import type { Sky } from './sky';
import type { Route } from './course';
import type { Wind } from './wind';
import type { Daily, Earned } from './rewards';
import type { Kit } from './gear';
import type { Stuff } from './stuff';
import type { Bottom, FaceLook, Glasses, Glove, GloveStyle, Hairstyle, Hat, Shoes, Top } from './wardrobe';

export const PROTOCOL = 10;
export const EMOTES = ['clap', 'cheer', 'sad', 'crash'] as const;
export type Emote = (typeof EMOTES)[number];
/** Things a golfer takes out to read, which everybody can see them doing. */
export const LOOKS = ['scope', 'book', 'card'] as const;
export type Look = (typeof LOOKS)[number];
/** Soonest one emote may follow another. */
export const EMOTE_GAP_MS = 1500;
/** Any direction, kept within -180..180 so that 0 is always straight down the range. */
export const wrapAim = (deg: number) => { const a = ((deg % 360) + 540) % 360 - 180; return a === -180 ? 180 : a; };
/** Quickest a player may hit two balls. */
export const MIN_SHOT_GAP_MS = 1200;
/** How long a dropped player's bay is held for them. */
export const RECONNECT_GRACE_MS = 45_000;

export const CART_COLOURS = ['white', 'green', 'navy'] as const;
export type CartColour = (typeof CART_COLOURS)[number];
export type Figure = 'male' | 'female';
/** What a golfer wears. `trousers` is the colour of whatever is on the legs, `cap` of whatever is on the head. */
export interface Outfit { figure: Figure; shirt: string; trousers: string; cap: string; skin: string; hair: string; top: Top; bottom: Bottom; hat: Hat; hairstyle: Hairstyle; glasses: Glasses; face: FaceLook; shoes: Shoes; shoeColour: string; shoeTrim: string; /** Frames of the glasses. */ frame: string; /** The hand or hands it is worn on. */ glove: Glove; gloveStyle: GloveStyle; gloveColour: string; /** Second colours: collars, cuffs, stripes and what is printed. Left out, a thing is as its maker does it. */ shirtTrim?: string; trouserTrim?: string; capTrim?: string; gloveTrim?: string }
/** A ball on the ground. */
export interface Spot { x: number; z: number }
/** Where someone is. `yaw` is in degrees like aim; `lift` is their height above the floor in a jump. */
export interface Place { x: number; z: number; yaw: number; lift: number; ball: Spot | null }
/** `name` is the one shown in the game, never the username; `cartColour` the colour of their golf cart. */
export interface Profile { name: string; hand: Hand; outfit: Outfit; cartColour: CartColour; /** Whose clubs are in the bag; the house set where nothing is said. */ kit?: Kit; /** Bag, ball, tee and what has been done to the cart. */ stuff?: Stuff }

export interface PlayerState extends Profile, Place {
  id: string; /** Which seat of the clubhouse they are in. */ chair?: number | null;
  bay: number;
  club: ClubId;
  aim: number;
  shots: number;
  best: number;
  connected: boolean;
  cart: CartPose;
  /** Handicap index, earned by a signed-in player from finished rounds; the server alone sets it. */
  handicap: number | null;
  /** Whose cart they are sitting in: their own to drive it, somebody else's to ride along. */
  seat: string | null;
  /** Whose cart their bag was left on, when that is not their own. It stays there until they get into another cart. */
  bag?: string | null;
  /** A computer golfer's number: who they are, wherever they turn up. */
  seed?: number;
  /** A member's number, to open their profile by. It says nothing about their account. */ card?: string;
  /** What they are reading just now. */
  look?: Look | null;
  /** Their round, on the course. */
  round: Round | null;
  /** Played by the computer. */ bot?: boolean; /** Drove home after the round. */ gone?: boolean;
  /** Came along to watch the round, not to play. */ watcher?: boolean;
  /** What the speaker in their cart is playing. */ music: Music | null;
}

export interface ShotEvent {
  /** Unique per room, so a repeated message can never spawn a second ball. */
  shotId: string;
  playerId: string;
  /** Echo of the sender's own counter, used to match a prediction. */
  clientShot: number;
  club: ClubId;
  hand: Hand;
  aim: number;
  /** Where it was hit from. */
  from: Spot;
  grade: SwingGrade;
  result: ShotResult;
  shots: number;
  best: number;
  /** The player's round once this ball has come to rest. */
  round: Round | null;
  /** The wind it was hit into. */
  wind: Wind;
  /** Milliseconds since impact (non-zero only for people who join mid-flight). */
  elapsed: number;
}

export type JoinMode = 'quick' | 'create' | 'code' | 'alone' | 'tour';

export type ClientMessage =
  | { t: 'join'; v: number; mode: JoinMode; venue: VenueId; code?: string; token?: string; profile: Profile; /** The tee time wanted; a room joined by its code keeps its own. */ hour?: Hour; /** The weather wanted, by whoever opens the game. */ sky?: Sky | 'any'; /** Which holes, on the course. */ route?: Route; /** The kind of game, for whoever opens a private one. */ rules?: Rules; /** Only to watch. */ watch?: boolean; /** The tournament to play in, with mode `tour`. */ tour?: string; /** 2: this page knows all eighteen clubs and everything the shop has sold since; older ones are told the nearest thing they know. */ page?: number }
  | { t: 'set'; club?: ClubId; aim?: number; hand?: Hand }
  /** Walking about, or standing over `ball`. The server checks it and answers with 'placed' if it disagrees. */
  | ({ t: 'move' } & Place)
  /** Live backswing pose, -1..0, so others see you address and waggle. */
  | { t: 'pose'; s: number }
  | { t: 'shot'; n: number; club: ClubId; aim: number; swing: SwingInput; /** Hit lower or higher than usual: times the club's own launch angle. Pages from before this was a number send a word. */ height?: number | string; /** The second of the room's day it was hit in, which fixes the wind. */ at: number; /** With a trick club, by whoever owns them. */ magnet?: true; /** Not into the hole, but where one would like it best. */ place?: true }
  /** Sit down in one of the clubhouse's seats, or get up. */
  | { t: 'rest'; chair: number | null }
  /** Get into someone's cart, or out of whichever one they are in. */
  | { t: 'seat'; cart: string | null }
  | ({ t: 'drive' } & CartPose)
  /** On the course: be taken to the next shot, pick up and take the score, or start the nine again. */
  | { t: 'round'; do: 'go' | 'pickup' | 'undo' | 'concede' | 'again' }
  /** Watching: take a free place in the round. */
  | { t: 'enter'; /** From the first tee, not from the hole the others are on. */ fresh?: boolean }
  | { t: 'emote'; e: Emote }
  | { t: 'look'; at: Look | null }
  /** Over the ball, eyes up on the target or back down. A message of its own, as pages from before it know nothing to do with it. */
  | { t: 'gaze'; on: boolean }
  /** Put something on the speaker of a cart, or turn it off. */
  | { t: 'sitout' }
  /** The owner of the game goes to a place or a player, or brings a player over. */ | { t: 'warp'; to?: Spot; who?: string; bring?: string }
  | { t: 'music'; cart: string; play: Tune | null }
  /** Do not wait for balls in the air or slow computer golfers. Ignored while other people are playing. */
  | { t: 'skip'; /** Bring the computer golfers along too. */ ahead?: boolean }
  | { t: 'leave' }
  /** The page is closing or reloading: free the line now, keep the bay for a while. */
  | { t: 'away' }
  | { t: 'beat' }
  | { t: 'ping'; c: number };

export type ServerMessage =
  | { t: 'welcome'; you: string; token: string; room: string; venue: VenueId; hour: Hour; route: Route; isPublic: boolean; /** Nobody else may join. */ alone: boolean; /** The day's wind, and how many seconds into the day it is. */ day: { seed: number; at: number; /** The weather; games opened before there was any have none. */ sky?: Sky }; players: PlayerState[]; live: ShotEvent[]; game: GameState | null; /** The last shot of theirs that reached the server before the line dropped. */ heard?: number }
  | { t: 'game'; game: GameState }
  | { t: 'music'; id: string; music: Music | null }
  /** Something everyone in the group should know. */
  | { t: 'say'; text: string; /** From the owner to everybody: shown as a card. */ word?: number; /** About a hosted tournament. */ told?: Told }
  /** The hole just picked up can be taken back for this many milliseconds; 0 when it no longer can. */ | { t: 'lifted'; ms: number }
  | { t: 'joined'; player: PlayerState }
  | { t: 'left'; id: string }
  | { t: 'player'; id: string; club?: ClubId; aim?: number; hand?: Hand; name?: string; handicap?: number | null; connected?: boolean; gone?: boolean }
  | ({ t: 'move'; id: string } & Place)
  | ({ t: 'placed'; reason: string } & Place)
  | { t: 'seat'; id: string; cart: string | null }
  | { t: 'rest'; id: string; chair: number | null }
  | ({ t: 'drive'; id: string } & CartPose)
  | { t: 'round'; id: string; round: Round }
  /** Taken to the next shot, with their cart. */
  | { t: 'moved'; id: string; x: number; z: number; yaw: number; cart: CartPose; round: Round | null }
  | { t: 'pose'; id: string; s: number }
  | { t: 'emote'; id: string; e: Emote }
  | { t: 'look'; id: string; at: Look | null }
  | { t: 'gaze'; id: string; on: boolean }
  | { t: 'shot'; shot: ShotEvent }
  /** Coins won, to the player alone, and how far the day's goals have got. */
  /** The leaderboard of the tournament being played. */ | { t: 'tour'; tour: TourNow | null }
  | { t: 'earned'; items: Earned[]; coins: number; daily: Daily }
  | { t: 'rejected'; n: number; reason: string }
  | { t: 'error'; code: 'full' | 'not-found' | 'version' | 'bad-request' | 'replaced' | 'busy'; message: string }
  /** Are you there? The game itself must answer: a proxy can answer a WebSocket ping for a player who has gone. */
  | { t: 'beat' }
  | { t: 'pong'; c: number };
