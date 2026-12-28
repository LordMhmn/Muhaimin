/** Computer golfers worth playing with again. Kept on this device, and with the account for whoever has one. */
import { GOLFERS_MAX, cleanGolfers } from '../../shared/bot';
import { getState, persist, setState } from '../store';
import { keep } from './account';

/** How many of the last ones met are remembered. */
const MET_MAX = 12;
const put = (saved: number[], met = getState().golfers.met) => { const golfers = { saved, met }; setState({ golfers }); persist('palmera.golfers', golfers); };
/** Keeps or lets go of one. False when there is no room left. */
export function saveGolfer(seed: number, on: boolean): boolean {
  const { saved } = getState().golfers; if (on === saved.includes(seed)) return true; if (on && saved.length >= GOLFERS_MAX) return false;
  const next = on ? [seed, ...saved] : saved.filter((s) => s !== seed); put(next); keep({ golfers: next }); return true;
}
export function meetGolfer(seed: number): void { const { saved, met } = getState().golfers; if (met[0] !== seed) put(saved, [seed, ...met.filter((s) => s !== seed)].slice(0, MET_MAX)); }
/** Signing in brings the account's own list; an account without one takes what this device has. */
export function takeGolfers(theirs: number[] | null | undefined): void { if (theirs) put(cleanGolfers(theirs)); else { const { saved } = getState().golfers; if (saved.length) keep({ golfers: saved }); } }
