/** Computer golfers: who they are, what they choose to do, and how far their swing falls short of what they meant. */
import { CORE, type ClubId } from './clubs';
import { COURSE, pinOf, edgeOf, lineOfPlay, upTop } from './course';
import { DEG, clamp } from './math';
import { simulateShot, type ShotResult } from './physics';
import type { Outfit, Spot } from './protocol';
import { CLUB_DISTANCE, SHAPE_PATH, ballAt, evaluateSwing, fromLie, lieAt, pureSwing, puttSize, type SwingInput } from './swing';
import { FOUNDERS, KINDS, type Kit } from './gear';
import { SHELF, itemId } from './shop';
import { BAG_COLOURS, type Stuff } from './stuff';
import { newlyDressed, randomOutfit } from './wardrobe';
import { STILL, weather, type Wind } from './wind';
import { playsLike } from './yardage';

/** The club most people would reach for from here, and how much of a swing it takes. */
export function pickClub(hole: number, { x, z }: Spot, wet = 0): { club: ClubId; size: number } {
  const pin = pinOf(hole), far = Math.hypot(pin.x - x, pin.d + z), on = COURSE.surface(x, z), want = playsLike(far, COURSE.height(pin.x, -pin.d) - COURSE.height(x, z), true);
  const reach = (c: ClubId) => CLUB_DISTANCE[c] * (1 - (lieAt(COURSE, x, z, c)?.loss ?? 0) / 100);
  let id: ClubId = 'SW', gap = Infinity;
  if (on === 'green') id = 'PT'; else if (on === 'sand') id = far > 90 ? '9I' : 'SW';
  else for (const c of CORE) { if (c.kind === 'putter' || (c.kind === 'driver' && on !== 'tee') || (on !== 'tee' && on !== 'fairway' && c.kind === 'wood')) continue; const g = Math.abs(reach(c.id) - want); if (g < gap) { gap = g; id = c.id; } }
  return { club: id, size: id === 'PT' ? clamp(puttSize(far + 0.3, undefined, wet), 0.08, 1) : clamp(want / reach(id), 0.3, 1) };
}

/** Numbers from here on stand for people who may wear and carry what came to the shop later; those below stay who they were. */
const NEWCOMERS = 2 ** 31;
export interface BotPerson { name: string; handicap: number; outfit: Outfit }
const HIM = ['Arif', 'Ben', 'Hafiz', 'Jason', 'Marcus', 'Rizal', 'Wei Jie', 'Tom', 'Danish', 'Kumar', 'Luca', 'Ravi'], HER = ['Aina', 'Mei Ling', 'Sofia', 'Priya', 'Nadia', 'Grace', 'Hana', 'Emma', 'Sue Ann', 'Farah', 'Lily', 'Yuki'];
export const dice = (seed: number) => { let s = (Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) >>> 0) || 1; const r = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; r(); return r; };
/** The same number always gives the same person, so what the menu shows is who turns up. */
export function botPerson(seed: number): BotPerson {
  const r = dice(seed), figure = r() < 0.5 ? 'male' : 'female', names = figure === 'male' ? HIM : HER, name = names[Math.floor(r() * names.length)], u = r();
  // About a third each of good players, club golfers and people still learning.
  const handicap = Math.round((u < 0.33 ? r() * 9 : u < 0.68 ? 10 + r() * 10 : 21 + r() * 15) * 10) / 10;
  return { name, handicap, outfit: seed >= NEWCOMERS ? newlyDressed(randomOutfit(r, figure), r) : randomOutfit(r, figure) };
}
/** The brand they swear by, in their bag and on it, and the colour of their cart. All for show: they play like anybody else with the club's own. */
export function botGear(seed: number): { kit: Kit; stuff: Stuff } {
  const r = dice(seed ^ 0x51ab), any = <T,>(l: readonly T[]) => l[Math.floor(r() * l.length)], own = any(FOUNDERS).id, cut = r() < 0.6 ? 'max' : 'tour', kit: Kit = {}; for (const [k] of KINDS) if (r() < 0.75) kit[k] = `${r() < 0.75 ? own : any(FOUNDERS).id}-${k}-${cut}`;
  return { kit, stuff: { ...(r() < 0.7 ? { bag: itemId('bag', `${own}-${r() < 0.5 ? 'staff' : 'stand'}`, any(BAG_COLOURS)) } : {}), paint: itemId('paint', 'paint', any(SHELF.paint.colours)), ...(r() < 0.35 ? { ball: itemId('ball', 'ball', any(SHELF.ball.colours.slice(0, 8))) } : {}), ...(r() < 0.3 ? { rim: itemId('rim', any(SHELF.rim.styles)[0], any(SHELF.rim.colours)) } : {}), ...(r() < 0.2 ? { seat: itemId('seat', any(SHELF.seat.styles)[0], any(SHELF.seat.colours)) } : {}), ...(r() < 0.35 ? { radio: itemId('radio', r() < 0.7 ? 'dash' : 'roof', any(SHELF.radio.colours)) } : {}) } };
}
/** Players keep these numbers to meet the same people again, so nothing above may change who a number stands for. */
export const GOLFERS_MAX = 24;
export const cleanGolfers = (v: unknown): number[] => (Array.isArray(v) ? [...new Set(v.filter((n): n is number => Number.isSafeInteger(n) && n >= 0))].slice(0, GOLFERS_MAX) : []);
export const newSeed = (r = Math.random) => NEWCOMERS + Math.floor(r() * 1e9);

export interface Plan { club: ClubId; aim: number; swing: SwingInput }
/** A roughly bell-shaped number round nought. */
const wobble = (r: () => number) => (r() + r() + r() + r() - 2) * 1.0;
/** What a clean swing would do. */
function trial(club: ClubId, aim: number, size: number, at: Spot, wind: Wind): ShotResult {
  const g = evaluateSwing({ ...pureSwing(), length: size, speed: 2.2 + 2.4 * Math.min(1, size) }, club, 'right', aim);
  return simulateShot(fromLie(COURSE, g.launch, at.x, at.z, aim, club), ballAt(COURSE, at.x, at.z, club), aim, COURSE, weather(wind));
}
const wreck = (hole: number, r: ShotResult) => !r.holed && (r.surface === 'water' || edgeOf(r.rest.x, -r.rest.z) > -1 || upTop(hole, r.rest.x, r.rest.z) !== null);

/** Choose a shot from here, then swing at it as well as this handicap allows. */
export function planShot(hole: number, at: Spot, handicap: number, wind: Wind = STILL, r: () => number = Math.random): Plan {
  const pin = pinOf(hole), far = Math.hypot(pin.x - at.x, pin.d + at.z), first = pickClub(hole, at, wind.wet), skill = clamp(handicap, 0, 36), h = skill / 18;
  let { club, size } = first, aim = lineOfPlay(hole, at.x, at.z);
  if (club === 'PT') {
    // Read the slope by imagining the putt, then correcting what it did. Beginners look once, good players several times.
    const straight = Math.atan2(pin.x - at.x, pin.d + at.z) / DEG; aim = straight;
    for (let i = 0, looks = skill < 8 ? 5 : skill < 20 ? 3 : 2; i < looks; i++) {
      const t = trial(club, aim, size, at, STILL); if (t.holed) break; const dx = t.rest.x - at.x, dz = t.rest.z - at.z, went = Math.hypot(dx, dz) || 0.1, off = Math.atan2(dx, -dz) / DEG - straight, d = Math.atan2(Math.sin(off * DEG), Math.cos(off * DEG)) / DEG;
      aim -= clamp(d, -12, 12) * 0.85; size = clamp(size * clamp((far + 0.35) / went, 0.6, 1.6) ** 0.75, 0.05, 1);
    }
    const touch = 0.13 + 0.09 * h;
    return { club, aim: aim + wobble(r) * (3.1 + 1.7 * h), swing: { ...pureSwing(), length: clamp(size * (1 + wobble(r) * touch), 0.06, 1), speed: 4 } };
  }
  // Correct for wind and slope the way a player would, then look for trouble and play away from it.
  const line = aim, goal = far < CLUB_DISTANCE[club] * 1.12;
  if (goal) for (let i = 0, looks = skill < 12 ? 3 : 1; i < looks; i++) {
    const t = trial(club, aim, size, at, wind); if (t.holed) break; const got = Math.hypot(t.rest.x - at.x, t.rest.z - at.z), dir = Math.atan2(t.rest.x - at.x, at.z - t.rest.z) / DEG, want = Math.atan2(pin.x - at.x, pin.d + at.z) / DEG, d = Math.atan2(Math.sin((dir - want) * DEG), Math.cos((dir - want) * DEG)) / DEG;
    aim -= clamp(d, -10, 10); size = clamp(size * clamp(far / Math.max(got, 1), 0.6, 1.4), 0.12, 1);
  }
  // A cliff or a tree in the face: up and out of it with something lofted, sideways if it must be.
  const out = trial(club, aim, size, at, wind), left = (t: ShotResult) => Math.hypot(pin.x - t.rest.x, pin.d + t.rest.z);
  if (far > 30 && far - left(out) < Math.min(far, CLUB_DISTANCE[club] * size) * 0.3) {
    const worth = (t: ShotResult) => left(t) + (wreck(hole, t) ? 60 : 0); let best = worth(out); for (const c of ['9I', 'PW', 'SW'] as const) for (const turn of [0, -20, 20, -45, 45, -80, 80]) { const full = c === 'SW' && far < 70 ? clamp(far / CLUB_DISTANCE.SW, 0.4, 1) : 1, t = trial(c, line + turn, full, at, wind), l = worth(t); if (l < best - 4) { best = l; club = c; aim = line + turn; size = full; } }
  }
  if (wreck(hole, trial(club, aim, size, at, wind))) {
    search: for (const k of [1, 0.88, 0.76, 0.64, 0.5]) for (const turn of [0, 5, -5, 11, -11, 18, -18]) { if (k === 1 && !turn) continue; const s = size * k, a = line + turn; if (!wreck(hole, trial(club, a, s, at, wind))) { size = s; aim = a; break search; } }
  }
  // The swing itself: strength, line and face all wander more the higher the handicap, and now and then one gets away.
  const slip = r() < 0.04 + 0.08 * h ? 2 : 1, loose = (1.15 + 1.3 * h) * slip;
  return { club, aim: aim + wobble(r) * loose * 2, swing: {
    ...pureSwing(), length: clamp(size * (1 + wobble(r) * (0.095 + 0.095 * h) * slip - 0.02 * h), 0.08, 1.04), speed: (2.2 + 2.4 * Math.min(1, size)) * (1 + Math.abs(wobble(r)) * 0.1 * h),
    path: clamp(SHAPE_PATH.Straight + wobble(r) * loose * 4.4 - 1.1 * h, -26, 26), bend: clamp(wobble(r) * loose * 7, -40, 40), rhythm: clamp(3 + wobble(r) * h, 1.2, 5),
  } };
}
