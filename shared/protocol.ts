/** Messages exchanged over the WebSocket. JSON; shots are a few hundred bytes, idle traffic is near zero. */
import type { ClubId } from './clubs';
import type { ShotResult } from './physics';
import type { Hand, SwingGrade, SwingInput } from './swing';

export const PROTOCOL = 1;
export const MAX_AIM = 35;
/** Quickest a player may hit two balls. */
export const MIN_SHOT_GAP_MS = 1200;
/** How long a dropped player's bay is held for them. */
export const RECONNECT_GRACE_MS = 45_000;

export interface Outfit { shirt: string; trousers: string; cap: string; skin: string }
export interface Profile { name: string; hand: Hand; outfit: Outfit }

export interface PlayerState extends Profile {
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
  bay: number;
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
  /** Live backswing pose, -1..0, so others see you address and waggle. */
  | { t: 'pose'; s: number }
  | { t: 'shot'; n: number; club: ClubId; aim: number; swing: SwingInput }
  | { t: 'leave' }
  | { t: 'ping'; c: number };

export type ServerMessage =
  | { t: 'welcome'; you: string; token: string; room: string; isPublic: boolean; players: PlayerState[]; live: ShotEvent[] }
  | { t: 'joined'; player: PlayerState }
  | { t: 'left'; id: string }
  | { t: 'player'; id: string; club?: ClubId; aim?: number; hand?: Hand; connected?: boolean }
  | { t: 'pose'; id: string; s: number }
  | { t: 'shot'; shot: ShotEvent }
  | { t: 'rejected'; n: number; reason: string }
  | { t: 'error'; code: 'full' | 'not-found' | 'version' | 'bad-request' | 'replaced' | 'busy'; message: string }
  | { t: 'pong'; c: number };
