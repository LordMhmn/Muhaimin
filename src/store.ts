import { useSyncExternalStore } from 'react';
import type { ClubId } from '../shared/clubs';
import type { Profile } from '../shared/protocol';
import type { Hand } from '../shared/swing';
import type { NetStatus } from './net/client';
import { randomOutfit } from './outfits';

export interface ShotCard {
  id: number; club: ClubId; grade: string; quality: number; power: number; tempo: string; line: string;
  ballSpeedKmh: number; launchDeg: number;
  /** Filled in once the ball stops. */
  total: number | null; carry: number | null; apex: number | null; offline: number | null;
  note: string | null;
}
export interface RosterEntry { id: string; name: string; you: boolean; bay: number; shots: number; best: number; connected: boolean; color: string; last: string | null }
export interface Settings { sound: boolean; ballCam: boolean; headDown: boolean; height: number; stand: number; quality: 'auto' | 'low' | 'medium' | 'high' }

export interface UiState {
  screen: 'loading' | 'menu' | 'playing';
  loading: { progress: number; label: string };
  fatal: string | null;
  profile: Profile;
  settings: Settings;
  net: NetStatus; room: string | null; isPublic: boolean;
  joining: boolean; menuError: string | null;
  club: ClubId; aim: number;
  phase: 'address' | 'swinging' | 'flight' | 'result';
  shots: number; best: number;
  current: ShotCard | null; history: ShotCard[];
  roster: RosterEntry[]; watching: string | null;
  /** What the golfer is holding instead of concentrating on the swing. */
  tool: 'none' | 'book' | 'scope';
  toast: { id: number; text: string } | null;
}

const read = <T,>(k: string, fallback: T): T => {
  try { const v = JSON.parse(localStorage.getItem(k) ?? 'null'); return v && typeof v === 'object' ? { ...fallback, ...v } : fallback; } catch { return fallback; }
};
export const persist = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };

let state: UiState = {
  screen: 'loading', loading: { progress: 0, label: 'Warming up' }, fatal: null,
  profile: read<Profile>('palmera.profile', { name: '', hand: 'right' as Hand, outfit: randomOutfit() }),
  settings: read<Settings>('palmera.settings', { sound: true, ballCam: true, headDown: true, height: 0, stand: 0, quality: 'auto' }),
  net: 'solo', room: null, isPublic: true, joining: false, menuError: null,
  club: '7I', aim: 0, phase: 'address', shots: 0, best: 0, current: null, history: [], roster: [], watching: null, tool: 'none', toast: null,
};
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
