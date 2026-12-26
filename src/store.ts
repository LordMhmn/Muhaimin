import { useSyncExternalStore } from 'react';
import type { ClubId } from '../shared/clubs';
import type { Profile } from '../shared/protocol';
import type { Hand } from '../shared/swing';
import type { NetStatus } from './net/client';
import { outfit, randomOutfit } from './outfits';

export interface ShotCard {
  id: number; club: ClubId; grade: string; quality: number; power: number; tempo: string; line: string;
  ballSpeedKmh: number; launchDeg: number;
  /** Filled in once the ball stops. */
  total: number | null; carry: number | null; apex: number | null; offline: number | null;
  note: string | null;
}
/** What a practice swing would have done. `trace` is the club's path into the ball, in fractions of a full swing. */
export interface Rehearsal { id: number; club: ClubId; power: number; metres: number; offline: number; path: number; bend: number; tempo: string; grade: string; trace: [number, number][] }
export interface RosterEntry { id: string; name: string; you: boolean; bay: number; shots: number; best: number; connected: boolean; color: string; last: string | null }
export interface Settings { sound: boolean; ballCam: boolean; /** Seen from behind while walking and watching the ball. */ third: boolean; height: number; quality: 'auto' | 'low' | 'medium' | 'high' }

export interface UiState {
  screen: 'loading' | 'menu' | 'playing';
  loading: { progress: number; label: string };
  fatal: string | null;
  /** A phone held upright. The range is then drawn sideways, so it is always played horizontally. */
  upright: boolean;
  profile: Profile;
  settings: Settings;
  net: NetStatus; room: string | null; isPublic: boolean;
  joining: boolean; menuError: string | null;
  club: ClubId; aim: number;
  /** On foot, or standing over a ball. */
  mode: 'walk' | 'ball';
  /** Head up at the target, moving the aim. */
  aiming: boolean;
  /** The shot being planned: size of swing and where it would come down. */
  plan: { size: number; metres: number; offline: number } | null;
  /** Why a ball cannot go where the player is looking. */
  placeProblem: string | null;
  phase: 'address' | 'swinging' | 'flight' | 'result';
  shots: number; best: number;
  current: ShotCard | null; history: ShotCard[];
  roster: RosterEntry[]; watching: string | null;
  /** What the golfer is holding instead of concentrating on the swing. */
  tool: 'none' | 'book' | 'scope';
  /** Stepped back from the ball: swings are measured but nothing is hit. */
  practice: boolean; rehearsal: Rehearsal | null;
  toast: { id: number; text: string } | null;
}

const read = <T,>(k: string, fallback: T): T => {
  try { const v = JSON.parse(localStorage.getItem(k) ?? 'null'); return v && typeof v === 'object' ? { ...fallback, ...v } : fallback; } catch { return fallback; }
};
export const persist = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };

let state: UiState = {
  screen: 'loading', loading: { progress: 0, label: 'Warming up' }, fatal: null, upright: false,
  profile: read<Profile>('palmera.profile', { name: '', hand: 'right' as Hand, outfit: randomOutfit() }),
  settings: read<Settings>('palmera.settings', { sound: true, ballCam: true, third: false, height: 0, quality: 'auto' }),
  net: 'solo', room: null, isPublic: true, joining: false, menuError: null,
  club: '7I', aim: 0, mode: 'walk', aiming: false, plan: null, placeProblem: null, phase: 'address', shots: 0, best: 0, current: null, history: [], roster: [], watching: null, tool: 'none', practice: false, rehearsal: null, toast: null,
};
// Outfits saved by earlier versions are brought up to the current wardrobe.
state.profile.outfit = outfit(state.profile.outfit.figure === 'female' ? 'female' : 'male', state.profile.outfit.shirt, state.profile.outfit.skin);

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
