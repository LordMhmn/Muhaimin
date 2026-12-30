/** The owner's trick clubs: one of each kind beside the real ones. They hole out, or, when told not to, put the ball where one would dream of having it. */
import { getClub, type ClubId, type ClubKind } from './clubs';
import { GIMME, fairwaySdf, greenSdf, onHole, pinOf, placeOn, poolAt } from './course';
import type { Kit } from './gear';
import type { Environment, Launch } from './physics';
import { distanceOf, lured } from './swing';
import type { Venue } from './venue';

/** What they are called, and which club of the kind each one looks like. */
export const TRICKS: { kind: ClubKind; club: ClubId; name: string; short: string; says: string; off: string }[] = [
  { kind: 'driver', club: 'DR', name: 'The Freight Train', short: 'D', says: 'Hole in one, any hole', off: 'Always the fairway' },
  { kind: 'wood', club: '3W', name: 'The Homing Pigeon', short: 'W', says: 'Flies home to the hole', off: 'The fairway, or rolls up near the flag' },
  { kind: 'hybrid', club: '4H', name: 'The Cheat Code', short: 'H', says: 'In from anywhere', off: 'Always a given putt' },
  { kind: 'iron', club: '7I', name: 'The Laser', short: 'I', says: 'In from anywhere', off: 'Always a given putt' },
  { kind: 'wedge', club: 'SW', name: 'The Dartboard', short: 'S', says: 'In from anywhere', off: 'Always a given putt' },
  { kind: 'putter', club: 'PT', name: 'The Magnet', short: 'M', says: 'In every time', off: 'In every time' },
];
export const trickOf = (club: ClubId) => TRICKS.find((t) => t.kind === getClub(club).kind)!;
export const isTrick = (club: ClubId): boolean => TRICKS.some((t) => t.club === club);

type Spot = { x: number; z: number };
/** The middle of the fairway as far along this hole as the club goes, short of the green. */
function fairwaySpot(v: Venue, hole: number, x: number, z: number, reach: number): Spot | null {
  const here = placeOn(hole, x, z).a, pin = pinOf(hole), left = Math.hypot(pin.x - x, pin.d + z); let best: Spot | null = null, most = -Infinity;
  for (let a = here + 20; a < here + reach + 20; a += 4) for (let s = -18; s <= 18; s += 3) {
    const p = onHole(hole, a, s), q = { x: p.x, z: -p.d }, d = Math.hypot(q.x - x, q.z - z); if (d > reach || d < 15 || v.surface(q.x, q.z) !== 'fairway' || Math.hypot(pin.x - q.x, pin.d + q.z) > left - 10 || greenSdf(p.x, p.d) < 12) continue;
    const deep = Math.min(6, -fairwaySdf(p.x, p.d)), wet = poolAt(p.x, p.d); if (deep < 1.5 || (wet && wet.sdf < 4)) continue; const worth = a + deep * 5 - Math.abs(s) * 0.4; if (worth > most) { most = worth; best = q; }
  }
  return best;
}
/** Where a trick club that is not to hole out puts the ball. */
export function dream(v: Venue, club: ClubId, x: number, z: number, hole: number, kit?: Kit): Spot {
  const kind = getClub(club).kind, pin = pinOf(hole), P = { x: pin.x, z: -pin.d }, far = Math.hypot(P.x - x, P.z - z), reach = distanceOf(club, kit) * 1.08;
  if (kind === 'driver' || (kind === 'wood' && far > reach)) { const s = fairwaySpot(v, hole, x, z, reach); if (s) return s; }
  // Near the flag, on the side the ball comes from: just outside the circle for a long club, well inside it for the others.
  const long = kind === 'driver' || kind === 'wood', back = Math.atan2(z - P.z, x - P.x), off = long ? GIMME + 0.35 : GIMME * (0.4 + 0.35 * Math.abs(Math.sin(x * 1.7 + z * 2.3)));
  for (let i = 0; i < 24; i++) { const a = back + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.27, s = { x: P.x + Math.cos(a) * off, z: P.z + Math.sin(a) * off }; if (greenSdf(s.x, -s.z) < -0.15) return s; }
  return { x: P.x + Math.cos(back) * off, z: P.z + Math.sin(back) * off };
}
/** The shot a trick club makes of whatever was swung: a flight that suits the distance, a landing short of the place, and a roll that ends on it. */
export function tricked(v: Venue, launch: Launch, club: ClubId, x: number, z: number, hole: number, into: boolean, kit?: Kit, env?: Environment): Launch {
  if (club === 'PT') return lured(v, launch, x, z, pinOf(hole), env); const pin = pinOf(hole), kind = getClub(club).kind, to = into ? { x: pin.x, z: -pin.d } : dream(v, club, x, z, hole, kit), dx = to.x - x, dz = to.z - z, d = Math.hypot(dx, dz) || 1;
  // It comes down where the ground is good, and runs on from there.
  let run = Math.min(d * 0.35, ({ driver: 24, wood: 17, hybrid: 9, iron: 6, wedge: 3.5, putter: 0 })[kind]); const clear = (r: number) => { for (let q = 0; q <= r + 1; q += 0.5) { const s = v.surface(to.x - (dx / d) * q, to.z - (dz / d) * q); if (s === 'water' || s === 'sand' || s === 'jungle' || s === 'path') return false; } return true; }; while (run > 1 && !clear(run)) run *= 0.7;
  const time = 1.3 + Math.sqrt(d) * 0.34, up = ({ driver: 13, wood: 15, hybrid: 19, iron: 23, wedge: 32, putter: 0 })[kind], speed = Math.max(5, Math.min(75, ((d / time) * 1.35) / Math.cos((up * Math.PI) / 180)));
  return { ...launch, speed, launchDeg: up, sidespin: 0, lure: { ...to, run: Math.max(0.6, run), ...(into ? {} : { stay: true }) } };
}
