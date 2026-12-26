/** Messages exchanged over the WebSocket. JSON; shots are a few hundred bytes, idle traffic is near zero. */
import type { ClubId } from './clubs';
import type { ShotResult } from './physics';
import type { Hand, SwingGrade, SwingInput } from './swing';

export const PROTOCOL = 2;
/** Any direction, kept within -180..180 so that 0 is always straight down the range. */
export const wrapAim = (deg: number) => { const a = ((deg % 360) + 540) % 360 - 180; return a === -180 ? 180 : a; };
/** Quickest a player may hit two balls. */
export const MIN_SHOT_GAP_MS = 1200;
/** How long a dropped player's bay is held for them. */
export const RECONNECT_GRACE_MS = 45_000;

export type Figure = 'male' | 'female';
/** Colours, plus which golfer wears them. `trousers` is the skirt on the female golfer; `cap` her visor. */
export interface Outfit { figure: Figure; shirt: string; trousers: string; cap: string; skin: string; hair: string }
/** A ball on the ground. */
export interface Spot { x: number; z: number }
/** Where someone is. `yaw` is in degrees like aim; `lift` is their height above the floor in a jump. */
export interface Place { x: number; z: number; yaw: number; lift: number; ball: Spot | null }
export interface Profile { name: string; hand: Hand; outfit: Outfit }

export interface PlayerState extends Profile, Place {
  id: string;
  bay: number;
  club: ClubId;
  aim: number;
  shots: number;
  best: number;
  connected: boolean;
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
  /** Milliseconds since impact (non-zero only for people who join mid-flight). */
  elapsed: number;
}

export type JoinMode = 'quick' | 'create' | 'code';

export type ClientMessage =
  | { t: 'join'; v: number; mode: JoinMode; code?: string; token?: string; profile: Profile }
  | { t: 'set'; club?: ClubId; aim?: number; hand?: Hand }
  /** Walking about, or standing over `ball`. The server checks it and answers with 'placed' if it disagrees. */
  | ({ t: 'move' } & Place)
  /** Live backswing pose, -1..0, so others see you address and waggle. */
  | { t: 'pose'; s: number }
  | { t: 'shot'; n: number; club: ClubId; aim: number; swing: SwingInput }
  | { t: 'leave' }
  /** The page is closing or reloading: free the line now, keep the bay for a while. */
  | { t: 'away' }
  | { t: 'beat' }
  | { t: 'ping'; c: number };

export type ServerMessage =
  | { t: 'welcome'; you: string; token: string; room: string; isPublic: boolean; players: PlayerState[]; live: ShotEvent[] }
  | { t: 'joined'; player: PlayerState }
  | { t: 'left'; id: string }
  | { t: 'player'; id: string; club?: ClubId; aim?: number; hand?: Hand; connected?: boolean }
  | ({ t: 'move'; id: string } & Place)
  | ({ t: 'placed'; reason: string } & Place)
  | { t: 'pose'; id: string; s: number }
  | { t: 'shot'; shot: ShotEvent }
  | { t: 'rejected'; n: number; reason: string }
  | { t: 'error'; code: 'full' | 'not-found' | 'version' | 'bad-request' | 'replaced' | 'busy'; message: string }
  /** Are you there? The game itself must answer: a proxy can answer a WebSocket ping for a player who has gone. */
  | { t: 'beat' }
  | { t: 'pong'; c: number };
