/** Everything a golfer would measure: used by the yardage book and the rangefinder, so they always agree. */
import type { Surface, Target } from './range';
import type { Venue } from './venue';
import { CLUBS, type ClubId } from './clubs';
import { clamp, type Vec3 } from './math';
import { BALL_RADIUS, BallSim, CALM, simulateShot, type Ground } from './physics';
import { LEVEL_GREEN, distanceOf, evaluateSwing, pureSwing } from './swing';
import type { Kit } from './gear';

export interface GreenYardage { target: Target; flag: number; front: number; back: number; depth: number; width: number; rise: number; plays: number }

/**
 * How far each strike flies, worked out once from the ball's real flight: `card` is the carry printed on the club card, `falls[k]` how far
 * out the ball is when it comes down through `LEVELS[k]` metres above or below where it was hit, `runs` what it does after landing on a green.
 */
interface Strike { card: number; falls: number[]; runs: number }
const LEVELS = Array.from({ length: 25 }, (_, i) => i * 3 - 36), DROP = 60;
/** A green, tilted toward the player as nearly all of them are. */
const PITCH = 0.026, TILTED: Ground = { ...LEVEL_GREEN, height: (_, z) => -z * PITCH, normal: () => { const l = Math.hypot(1, PITCH); return { x: 0, y: 1 / l, z: PITCH / l }; } };
const PIT: Ground = { ...LEVEL_GREEN, height: () => -DROP };
let strikes: Strike[] | null = null;
function table(): Strike[] {
  if (strikes) return strikes; const start = { x: 0, y: BALL_RADIUS, z: 0 };
  const one = (club: ClubId, length: number): Strike => {
    const launch = evaluateSwing({ ...pureSwing(), length, speed: 2.2 + 2.4 * length }, club, 'right', 0).launch, flight = new BallSim(launch, start, PIT), falls: number[] = LEVELS.map(() => 0); let px = 0, py = BALL_RADIUS;
    for (let i = 0; i < 5000 && flight.carry === null; i++) { flight.step(); const x = -flight.pos.z, y = flight.pos.y; if (y < py) LEVELS.forEach((l, k) => { if (py >= l && y < l) falls[k] = px + ((x - px) * (py - l)) / (py - y); }); px = x; py = y; }
    const top = flight.apex; LEVELS.forEach((l, k) => { if (l >= top) falls[k] = 0; });
    const card = falls[LEVELS.indexOf(0)], hill = simulateShot(launch, start, 0, TILTED); return { card, falls, runs: hill.total - hill.carry };
  };
  const full = CLUBS.filter((c) => c.kind !== 'putter').map((c) => one(c.id, 1)).sort((a, b) => a.card - b.card);
  // Shorter than the shortest full swing is part of one.
  strikes = [{ card: 0, falls: LEVELS.map(() => 0), runs: 0 }, ...[0.25, 0.4, 0.55, 0.7, 0.85].map((l) => one('SW', l)).filter((s) => s.card < full[0].card - 2), ...full]; return strikes;
}
const fallAt = (s: Strike, rise: number) => { const k = clamp((rise - LEVELS[0]) / 3, 0, LEVELS.length - 1.001), i = Math.floor(k), a = s.falls[i], b = s.falls[i + 1]; return a && b ? a + (b - a) * (k - i) : a && !b ? a - (k - i) * 9 : s.card ? s.card - rise * 2 : 0; };
/**
 * The carry to choose, as printed on the club card, for something `flat` metres away and `rise` metres higher. To `stop` there it has to
 * land short and run; otherwise it is to come down right on it.
 */
export function playsLike(flat: number, rise: number, stop = false): number {
  const t = table(), ends = (s: Strike) => fallAt(s, rise) + (stop ? s.runs : 0); let last = t[0], was = 0;
  for (const s of t.slice(1)) { const e = ends(s); if (e >= flat && e > was) return last.card + ((s.card - last.card) * (flat - was)) / (e - was); if (e > was) { last = s; was = e; } }
  return Math.max(0, flat - (fallAt(last, rise) - last.card)); // out of reach: only the hill counts
}

/** The clubs in this bag, and how wet it is out there. */
export interface Playing { kit?: Kit; wet?: number }
const played = new Map<string, number>();
/**
 * The carry to choose to finish by a flag. A ball that lands on the green runs, one that lands short of it in the grass hardly does, so the
 * clubs that could be right are each played over the real ground and the answer lies between the one that stays short and the one that
 * goes past. Trees do not count, and nor does the wind: that is for the golfer to judge.
 */
export function playsTo(v: Venue, from: { x: number; z: number }, x: number, z: number, { kit, wet = 0 }: Playing = {}): number {
  const flat = Math.hypot(x - from.x, z - from.z), rise = v.height(x, z) - v.height(from.x, from.z), guess = playsLike(flat, rise, true); if (flat < 12) return guess;
  const key = `${v.id}${[from.x, from.z, x, z, wet].map((n) => n.toFixed(1)).join()}${JSON.stringify(kit ?? null)}`, had = played.get(key); if (had !== undefined) return had;
  const open = Object.create(v, { trunksNear: { value: () => [] }, bushesNear: { value: () => [] } }) as Venue, ux = (x - from.x) / flat, uz = (z - from.z) / flat, aim = (Math.atan2(ux, -uz) * 180) / Math.PI, start = { x: from.x, y: v.height(from.x, from.z) + BALL_RADIUS, z: from.z };
  const full = CLUBS.filter((c) => c.kind !== 'putter').map((c) => ({ id: c.id, size: 1, card: distanceOf(c.id, kit) })).sort((a, b) => a.card - b.card), short = full[0], all = [...[0.25, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9].map((size) => ({ id: short.id, size, card: NaN })), ...full];
  /** How far along the line it comes to rest, and what it carried on the club card. */
  const ends = all.map((): { card: number; end: number } | null | undefined => undefined), play = (i: number) => { if (i < 0 || i >= all.length) return null; const had = ends[i]; if (had !== undefined) return had; const { id, size, card } = all[i], launch = evaluateSwing({ ...pureSwing(), length: size, speed: 2.2 + 2.4 * size }, id, 'right', aim, 1, kit).launch, r = simulateShot(launch, start, aim, open, wet ? { ...CALM, wet } : CALM); return (ends[i] = r.surface === 'water' ? null : { card: Number.isNaN(card) ? simulateShot(launch, { x: 0, y: BALL_RADIUS, z: 0 }, 0, LEVEL_GREEN).carry : card, end: (r.rest.x - from.x) * ux + (r.rest.z - from.z) * uz }); };
  let i = all.findIndex((c, k) => (k < 7 ? short.card * c.size : c.card) >= guess); let plays = guess;
  if (i >= 0) {
    // From the likeliest club outward: the nearest pair with the flag between them.
    let best: [{ card: number; end: number }, { card: number; end: number }] | null = null; for (const k of [0, 1, -1, 2, -2, 3]) { const a = play(i + k - 1), b = play(i + k); if (a && b && a.end <= flat && b.end >= flat) { best = [a, b]; break; } }
    if (best) { const [a, b] = best; plays = b.end - a.end < 24 ? a.card + ((b.card - a.card) * (flat - a.end)) / Math.max(0.1, b.end - a.end) : flat - a.end < b.end - flat ? a.card : b.card; }
  }
  if (played.size > 300) played.clear(); played.set(key, plays); return plays;
}

export function greenYardage(v: Venue, t: Target, from: { x: number; z: number }, playing?: Playing): GreenYardage {
  const dx = t.x - from.x, dd = t.d + from.z, flag = Math.max(0.01, Math.hypot(dx, dd)), ux = dx / flag, ud = dd / flag;
  const edge = (x: number, d: number, sx: number, sd: number) => { let r = 0; while (r < 40 && v.greenSdf(x + sx * r, d + sd * r) < 0) r += 0.25; return r; };
  const front = flag - edge(t.x, t.d, -ux, -ud), back = flag + edge(t.x, t.d, ux, ud);
  const width = edge(t.x, t.d, ud, -ux) + edge(t.x, t.d, -ud, ux);
  const rise = v.height(t.x, -t.d) - v.height(from.x, from.z);
  return { target: t, flag, front, back, depth: back - front, width, rise, plays: playsTo(v, from, t.x, -t.d, playing) };
}

export type Reading =
  | { kind: 'flag'; target: Target; distance: number; plays: number; at: Vec3 }
  | { kind: 'ground'; surface: Surface | 'palm' | 'tree'; distance: number; plays: number; at: Vec3 }
  | { kind: 'none' };

const FLAG_TOLERANCE = 0.0065; // radians either side of the stick

/** What a laser held at `eye` and pointed along unit vector `dir` would hit. Distances are from the ball at `ball`. */
export function range(v: Venue, eye: Vec3, dir: Vec3, ball: Vec3, playing?: Playing): Reading {
  const flat = Math.hypot(dir.x, dir.z) || 1e-6;
  const read = (x: number, y: number, z: number, stop = false) => { const distance = Math.hypot(x - ball.x, z - ball.z); return { distance, plays: stop ? playsTo(v, ball, x, z, playing) : playsLike(distance, y - ball.y), at: { x, y, z } }; };
  // Pin lock: a flag close to the crosshair wins over whatever is behind it.
  let best: Reading | null = null, off = Infinity;
  for (const t of v.targets) {
    const dx = t.x - eye.x, dz = -t.d - eye.z, along = (dx * dir.x + dz * dir.z) / flat;
    if (along <= 0) continue;
    const base = v.height(t.x, -t.d), y = eye.y + (dir.y / flat) * along, side = Math.abs(dx * dir.z - dz * dir.x) / flat;
    const over = Math.max(0, base - 0.4 - y, y - base - t.stick - 0.4), miss = Math.hypot(side, over) / along;
    if (miss < FLAG_TOLERANCE + 0.25 / along && miss < off) { off = miss; best = { kind: 'flag', target: t, ...read(t.x, base, -t.d, true) }; }
  }
  if (best) return best;

  const at = (s: number) => ({ x: eye.x + dir.x * s, y: eye.y + dir.y * s, z: eye.z + dir.z * s });
  const height = (x: number, z: number) => Math.max(v.height(x, z), v.waterLevel(x, z));
  let hit = Infinity, prev = 0;
  for (let s = 1; s < 900; s += Math.max(0.5, s * 0.012)) {
    const p = at(s);
    if (p.y <= height(p.x, p.z)) {
      let lo = prev, hi = s;
      for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2, q = at(m); if (q.y <= height(q.x, q.z)) hi = m; else lo = m; }
      hit = hi; break;
    }
    prev = s;
  }
  let palm: 'palm' | 'tree' | null = null;
  for (const p of v.trunks) {
    const cx = p.x + p.leanX, cy = p.y + p.height, cz = p.z + p.leanZ, dx = cx - eye.x, dy = cy - eye.y, dz = cz - eye.z;
    const s = dx * dir.x + dy * dir.y + dz * dir.z, reach = p.r ? p.crown! * 0.85 : 2.2;
    if (s < 2 || s > hit) continue;
    const crown = dx * dx + dy * dy + dz * dz - s * s < reach * reach;
    const f = at(Math.hypot(p.x - eye.x, p.z - eye.z) / flat), k = Math.min(1, Math.max(0, (f.y - p.y) / p.height));
    const trunk = f.y > p.y && f.y < cy && Math.hypot(f.x - p.x - p.leanX * k * k, f.z - p.z - p.leanZ * k * k) < 0.35;
    if (crown || trunk) { hit = Math.max(1, s - (crown ? reach * 0.7 : 0)); palm = p.r ? 'tree' : 'palm'; }
  }
  if (hit === Infinity) return { kind: 'none' };
  const p = at(hit);
  return { kind: 'ground', surface: palm ?? v.surface(p.x, p.z), ...read(p.x, p.y, p.z, v.surface(p.x, p.z) === 'green') };
}
