import { modelOf, tuned, type Kit } from './gear';


export type ClubId = 'DR' | '3W' | '5W' | '7W' | '3H' | '4H' | '5H' | '4I' | '5I' | '6I' | '7I' | '8I' | '9I' | 'PW' | 'GW' | 'SW' | 'LW' | 'PT';
export type ClubKind = 'driver' | 'wood' | 'hybrid' | 'iron' | 'wedge' | 'putter';

export interface Club {
  id: ClubId;
  name: string;
  short: string;
  kind: ClubKind;
  /** Ball speed (m/s) from a full, centred strike. */
  ballSpeed: number;
  launchDeg: number;
  /** Backspin in rpm at full speed. */
  backspin: number;
  /** 0..1 – how much of a directional or tempo error the club forgives. */
  forgiveness: number;
  /** Shaft length in metres and loft, used for the visible club model. */
  length: number;
  loft: number;
  /** Height the ball is teed above the grass. */
  tee: number;
  trait: string;
  /** Set by the model in the bag: how much more or less it curves, and what pace a poor putt keeps. */ bend?: number; pace?: number; /** Only the owner's: how much of a poor swing is simply put right, and whether the usual limit on the curve is off. */ sure?: number; wild?: boolean;
}

export const CLUBS: Club[] = [
  { id: 'DR', name: 'Driver', short: 'DR', kind: 'driver', ballSpeed: 73, launchDeg: 11.5, backspin: 2500, forgiveness: 0.1, length: 1.14, loft: 10, tee: 0.045, trait: 'Longest club, least forgiving' },
  { id: '3W', name: '3 Wood', short: '3W', kind: 'wood', ballSpeed: 65.5, launchDeg: 11.6, backspin: 3500, forgiveness: 0.26, length: 1.09, loft: 15, tee: 0.02, trait: 'Long and penetrating' },
  { id: '5W', name: '5 Wood', short: '5W', kind: 'wood', ballSpeed: 62, launchDeg: 13, backspin: 4200, forgiveness: 0.34, length: 1.07, loft: 18, tee: 0.015, trait: 'Long with a softer landing' },
  { id: '7W', name: '7 Wood', short: '7W', kind: 'wood', ballSpeed: 59.6, launchDeg: 14.6, backspin: 4900, forgiveness: 0.4, length: 1.05, loft: 21, tee: 0.012, trait: 'High and soft, from anywhere' },
  { id: '3H', name: '3 Hybrid', short: '3H', kind: 'hybrid', ballSpeed: 61.3, launchDeg: 13.3, backspin: 4250, forgiveness: 0.38, length: 1.03, loft: 19, tee: 0.012, trait: 'In place of a long iron' },
  { id: '4H', name: '4 Hybrid', short: '4H', kind: 'hybrid', ballSpeed: 60.2, launchDeg: 14.2, backspin: 4500, forgiveness: 0.42, length: 1.02, loft: 21, tee: 0.012, trait: 'Easy out of the rough' },
  { id: '5H', name: '5 Hybrid', short: '5H', kind: 'hybrid', ballSpeed: 58.2, launchDeg: 15.3, backspin: 5000, forgiveness: 0.46, length: 1.005, loft: 24, tee: 0.012, trait: 'Lands like a mid iron' },
  { id: '4I', name: '4 Iron', short: '4i', kind: 'iron', ballSpeed: 58.5, launchDeg: 13.6, backspin: 4700, forgiveness: 0.36, length: 0.98, loft: 23, tee: 0, trait: 'Low, running long iron' },
  { id: '5I', name: '5 Iron', short: '5i', kind: 'iron', ballSpeed: 55.8, launchDeg: 14.8, backspin: 5300, forgiveness: 0.42, length: 0.965, loft: 26, tee: 0, trait: 'Long iron, flat flight' },
  { id: '6I', name: '6 Iron', short: '6i', kind: 'iron', ballSpeed: 53, launchDeg: 16.4, backspin: 6100, forgiveness: 0.47, length: 0.95, loft: 30, tee: 0, trait: 'Balanced distance and height' },
  { id: '7I', name: '7 Iron', short: '7i', kind: 'iron', ballSpeed: 50, launchDeg: 18.4, backspin: 6900, forgiveness: 0.52, length: 0.94, loft: 34, tee: 0, trait: 'Dependable all-rounder' },
  { id: '8I', name: '8 Iron', short: '8i', kind: 'iron', ballSpeed: 46.8, launchDeg: 21, backspin: 7700, forgiveness: 0.56, length: 0.925, loft: 38, tee: 0, trait: 'High flight, quick stop' },
  { id: '9I', name: '9 Iron', short: '9i', kind: 'iron', ballSpeed: 43.4, launchDeg: 24, backspin: 8400, forgiveness: 0.6, length: 0.91, loft: 42, tee: 0, trait: 'Steep, controlled approach' },
  { id: 'PW', name: 'Pitching Wedge', short: 'PW', kind: 'wedge', ballSpeed: 39.6, launchDeg: 27.5, backspin: 9000, forgiveness: 0.64, length: 0.9, loft: 46, tee: 0, trait: 'Precise with plenty of bite' },
  { id: 'GW', name: 'Gap Wedge', short: 'GW', kind: 'wedge', ballSpeed: 36.2, launchDeg: 30.2, backspin: 9300, forgiveness: 0.65, length: 0.8925, loft: 51, tee: 0, trait: 'Between the pitching and the sand wedge' },
  { id: 'SW', name: 'Sand Wedge', short: 'SW', kind: 'wedge', ballSpeed: 32.5, launchDeg: 33, backspin: 9600, forgiveness: 0.66, length: 0.885, loft: 56, tee: 0, trait: 'High flight, stops fast' },
  { id: 'LW', name: 'Lob Wedge', short: 'LW', kind: 'wedge', ballSpeed: 28.4, launchDeg: 37, backspin: 9700, forgiveness: 0.64, length: 0.88, loft: 60, tee: 0, trait: 'Straight up and straight down' },
  { id: 'PT', name: 'Putter', short: 'PT', kind: 'putter', ballSpeed: 9, launchDeg: 0.8, backspin: 0, forgiveness: 0.75, length: 0.87, loft: 3, tee: 0, trait: 'Rolls along the ground' },
];

const byId = new Map(CLUBS.map((c) => [c.id, c]));
export const isClubId = (v: unknown): v is ClubId => typeof v === 'string' && byId.has(v as ClubId);
/** The set computer golfers have always played with. */
export const CORE: readonly Club[] = CLUBS.filter((c) => !['7W', '3H', '5H', 'GW', 'LW'].includes(c.id));
const fits = new Map<string, Club>();
/** The club, as made by whoever made the one in this bag. */
export function getClub(id: ClubId, kit?: Kit): Club {
  const c = byId.get(id)!, m = kit && modelOf(kit[c.kind]); if (!m) return c;
  const s = kit.tune?.[c.kind] ?? m.stats, key = `${id}${s.distance},${s.forgiveness},${s.height},${s.spin},${s.shaping}`; let f = fits.get(key); if (!f) { if (fits.size > 2000) fits.clear(); fits.set(key, (f = tuned(c, s))); } return f;
}
