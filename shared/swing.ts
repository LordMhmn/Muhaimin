/**
 * Turns a horizontal swipe into a golf shot, live. The pointer is the clubhead: it starts on the ball, is pulled back,
 * and the ball is struck the instant it passes through again. Nothing after that moment matters.
 *
 * Forward is right-to-left for a right-handed golfer and left-to-right for a left-hander, as each sees their own club.
 *   - backswing length -> how much of a full swing (power)
 *   - swipe speed      -> tempo. There is an ideal window; rushing costs accuracy, not adds distance
 *   - swipe line       -> shot shape, as in real golf. Swinging out away from yourself draws the ball: it starts a
 *                         little to the far side and curves back. Swinging across yourself fades it. Overdo either and
 *                         it becomes a hook or a slice that misses. Level is straight.
 *   - swipe bend       -> opens or closes the face: adds to the curve, or cancels it into a push or pull
 *   - rhythm           -> an unhurried 3:1 backswing earns the purest strike
 */
import { clamp, lerp, smoothstep, type Vec3 } from './math';
import { CLUBS, getClub, type ClubId } from './clubs';
import { BALL_RADIUS, BallSim, CALM, simulateShot, type Environment, type Ground, type Launch } from './physics';
import type { Kit } from './gear';
import { bayPosition } from './range';
import { RANGE, type Venue } from './venue';

export type Hand = 'right' | 'left';
export const handSign = (h: Hand) => (h === 'right' ? 1 : -1);

/** One pointer sample in pixels, y down, time in ms. */
export interface Sample { x: number; y: number; t: number }

/** What the client reports to the server for each swing. */
export interface SwingInput {
  /** Distance swung into the ball, which is the backswing; 1 = full. */ length: number;
  /** Forward swipe speed in full-swings per second. */ speed: number;
  /** Degrees off level; positive = away from the golfer. */ path: number;
  /** Degrees the swipe bent between its first and second half. */ bend: number;
  /** Pull-back length, normally the same as length. */ back: number;
  /** Pull-back time divided by forward time. */ rhythm: number;
}

export type Shape = 'Straight' | 'Draw' | 'Fade' | 'Hook' | 'Slice' | 'Push' | 'Pull';
/** The five shapes a player can plan, and the swing line that makes each: degrees outward, away from the golfer. */
export type PlannedShape = 'Hook' | 'Draw' | 'Straight' | 'Fade' | 'Slice';
export const SHAPES: PlannedShape[] = ['Hook', 'Draw', 'Straight', 'Fade', 'Slice'];
export const SHAPE_PATH: Record<PlannedShape, number> = { Hook: 14, Draw: 6.5, Straight: 0, Fade: -6.5, Slice: -14 };

/**
 * How high the player means to hit it, as a share of the club's own launch angle: 1 is the club as it is made. Low is a stinger that runs
 * under the wind, high a flop that drops dead. The ball back in the stance and the hands ahead take loft and spin off; the ball forward
 * and an open face add them. Either costs a little speed. Putts have no such choice.
 */
export const LOFT_MIN = 0.5, LOFT_MAX = 1.52;
/** [share of the launch angle, spin, speed] */
const LOFTS: [number, number, number][] = [[LOFT_MIN, 0.66, 0.97], [0.74, 0.84, 0.985], [1, 1, 1], [1.24, 1.08, 0.965], [LOFT_MAX, 1.14, 0.935]];
const lofted = (k: number): { spin: number; speed: number } => { let i = 0; while (i < LOFTS.length - 2 && k > LOFTS[i + 1][0]) i++; const [a, s0, v0] = LOFTS[i], [b, s1, v1] = LOFTS[i + 1], t = clamp((k - a) / (b - a), 0, 1); return { spin: lerp(s0, s1, t), speed: lerp(v0, v1, t) }; };
const WORDS: Record<string, number> = { Stinger: 0.5, Low: 0.74, Normal: 1, High: 1.24, Flop: 1.52 };
/** What a browser asked for, made safe. */
export const cleanLoft = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, LOFT_MIN, LOFT_MAX) : typeof v === 'string' && Object.hasOwn(WORDS, v) ? WORDS[v] : 1);
/** The angle a full swing leaves at, in degrees. */
export const launchAngle = (id: ClubId, loft: number, kit?: Kit): number => getClub(id, kit).launchDeg * loft;
export const loftFor = (id: ClubId, deg: number, kit?: Kit): number => clamp(deg / getClub(id, kit).launchDeg, LOFT_MIN, LOFT_MAX);
/** One whole degree up or down, stopping at the club's own angle on the way past. */
export function loftStep(id: ClubId, loft: number, step: number, kit?: Kit): number {
  const own = getClub(id, kit).launchDeg, now = own * loft; let to = step > 0 ? Math.floor(now + 1e-6) + step : Math.ceil(now - 1e-6) + step;
  if ((now - own) * (to - own) < 0 && Math.abs(now - own) > 1e-6) to = own; const next = loftFor(id, to, kit); return Math.abs(next - 1) < 1e-6 ? 1 : next;
}

export interface SwingGrade {
  power: number; quality: number;
  label: 'Perfect' | 'Excellent' | 'Good' | 'Fair' | 'Poor';
  tempo: 'Smooth' | 'Slow' | 'Quick';
  shape: Shape;
  launch: Launch;
}

export const MIN_LENGTH = 0.06;
export const FULL_OVERSWING = 1.05;

/**
 * A swing is measured along its own line, not across the screen, so a backswing slanted for a draw or a fade is full at the
 * same pull as a straight one. Steeper than 55 degrees no longer counts as more swing.
 */
export const slant = (across: number, up: number): number => 1 / Math.cos(Math.min(Math.atan2(Math.abs(up), Math.max(Math.abs(across), 1e-6)), (55 * Math.PI) / 180));

const forwardTravel = (samples: Sample[], hand: Hand) => { const s = handSign(hand), x0 = samples[0].x; return samples.map((p) => (x0 - p.x) * s); };

/**
 * Index where the current forward stroke began: the last change of direction, or the end of the last pause.
 * So a player can pull back too far, ease forward to 75%, settle, and swing a true 75%.
 */
export function strokeTop(samples: Sample[], f: number[], full: number): number {
  let k = samples.length - 1;
  while (k > 0) {
    if (f[k] < f[k - 1]) break;
    let j = k - 1;
    while (j > 0 && samples[k].t - samples[j].t < 50) j--;
    if ((f[k] - f[j]) / full < 0.25 * ((samples[k].t - samples[j].t) / 1000)) {
      let low = k;
      for (let i = k; i >= j; i--) if (f[i] < f[low]) low = i;
      return low;
    }
    k--;
  }
  return k;
}

/** The moment the pointer passes back through the ball, or null if it has not. Call with each new sample added. */
export function throughBall(samples: Sample[], hand: Hand): Sample | null {
  const n = samples.length; if (n < 3) return null;
  const s = handSign(hand), x0 = samples[0].x, p = samples[n - 2], q = samples[n - 1];
  const from = (x0 - p.x) * s, to = (x0 - q.x) * s;
  if (from >= 0 || to < 0) return null;
  const k = -from / (to - from);
  return { x: x0, y: lerp(p.y, q.y, k), t: lerp(p.t, q.t, k) };
}

/** Reduce raw pointer samples to a SwingInput. Returns null if there was no forward swing. */
export function analyseSwipe(samples: Sample[], hand: Hand, fullSwingPx: number): SwingInput | null {
  if (samples.length < 2) return null;
  const f = forwardTravel(samples, hand);
  const peak = samples.length - 1, top = strokeTop(samples, f, fullSwingPx);
  const px = f[peak] - f[top];
  if (px / fullSwingPx < MIN_LENGTH) return null;

  // Ignore hesitation at either end so tempo reflects the actual stroke.
  let a = top, b = peak;
  while (a < peak - 1 && f[a + 1] - f[top] < px * 0.03) a++;
  while (b > a + 1 && f[b - 1] - f[top] > px * 0.97) b--;
  const ms = Math.max(samples[b].t - moved(samples, f, a, b), 16);
  const travelled = Math.max(f[b] - f[a], px * 0.5);

  const angle = (i: number, j: number) => {
    const df = f[j] - f[i];
    return df < 1 ? 0 : (Math.atan2(samples[i].y - samples[j].y, df) * 180) / Math.PI;
  };
  let mid = a;
  while (mid < b && f[mid] - f[a] < travelled / 2) mid++;
  const bend = mid > a && mid < b && px > 40 ? angle(mid, b) - angle(a, mid) : 0;
  const backPx = -Math.min(f[top], 0), along = slant(px, samples[peak].y - samples[top].y);
  return {
    length: (px * along) / fullSwingPx,
    speed: (travelled * along) / fullSwingPx / (ms / 1000),
    path: angle(a, b),
    bend,
    back: (backPx * along) / fullSwingPx,
    rhythm: backPx > 8 ? backswingMs(samples, f, top) / ms : 0,
  };
}

/**
 * When the stroke after sample `a` really began. A mouse held perfectly still sends nothing, so the gap before the next
 * sample is mostly waiting. Only the time that first piece of travel needed, at the speed that follows, is swinging.
 */
function moved(samples: Sample[], f: number[], a: number, b: number): number {
  const gap = samples[a + 1].t - samples[a].t;
  if (a + 2 > b || gap < 24) return samples[a].t;
  const next = (f[b] - f[a + 1]) / Math.max(1, samples[b].t - samples[a + 1].t);
  return samples[a + 1].t - Math.min(gap, Math.max(16, (f[a + 1] - f[a]) / Math.max(next, 1e-3)));
}

/** Time spent moving back, without any wait before starting or at the top. */
function backswingMs(samples: Sample[], f: number[], top: number): number {
  let a = 0, b = 0;
  while (a < top && f[a + 1] > f[top] * 0.04) a++;
  while (b < top && f[b] > f[top] * 0.96) b++;
  return Math.max(1, samples[b].t - samples[a].t);
}

/** Server-side gate: reject anything a real swipe could not produce. */
export function sanitiseSwing(v: unknown): SwingInput | null {
  if (typeof v !== 'object' || v === null) return null;
  const o = v as Record<string, unknown>;
  const num = (k: string) => (typeof o[k] === 'number' && Number.isFinite(o[k]) ? (o[k] as number) : null);
  const length = num('length'), speed = num('speed'), path = num('path'), bend = num('bend'), back = num('back'), rhythm = num('rhythm');
  if (length === null || speed === null || path === null || bend === null || back === null || rhythm === null) return null;
  if (length < MIN_LENGTH * 0.99 || speed <= 0) return null;
  return {
    length: clamp(length, 0, 4), speed: clamp(speed, 0, 80), path: clamp(path, -90, 90),
    bend: clamp(bend, -90, 90), back: clamp(back, 0, 4), rhythm: clamp(rhythm, 0, 100),
  };
}

/** How hard each club curves the ball. Shorter clubs are in the air for less time over less ground, so they lean over further. */
const BEND: Record<ClubId, number> = { DR: 70, '3W': 64, '5W': 62, '7W': 61, '3H': 61, '4H': 61, '5H': 60, '4I': 60, '5I': 58, '6I': 58, '7I': 58, '8I': 58, '9I': 60, PW: 62, GW: 63, SW: 64, LW: 66, PT: 0 };

const soften = (deg: number, dead: number) => Math.sign(deg) * Math.max(0, Math.abs(deg) - dead);

/** Pure function of its inputs: the client predicts with it, the server decides with it. */
export function evaluateSwing(input: SwingInput, clubId: ClubId, hand: Hand, aimDeg: number, loft = 1, kit?: Kit): SwingGrade {
  const club = getClub(clubId, kit);
  const s = handSign(hand);
  const putt = club.kind === 'putter';
  const miss = 1 - club.forgiveness * 0.75, lift = putt ? 1 : loft, tall = lofted(lift);

  const length = Math.min(input.length, FULL_OVERSWING);
  // Longer swings naturally move faster, so the ideal speed scales with length.
  const pace = input.speed / lerp(2.2, 4.6, clamp(length, 0, 1));
  const slow = putt ? 1 : lerp(0.45, 1, smoothstep(0.12, 0.66, pace));
  const rushed = putt ? 0 : smoothstep(1.9, 4.2, pace);
  const overswing = smoothstep(1.06, 1.35, input.length);

  const pathErr = soften(input.path, 2), bendErr = soften(input.bend, 6);
  const rhythmBonus = input.rhythm > 0 ? 1 - clamp(Math.abs(Math.log(input.rhythm / 3)) / 1.6, 0, 1) : 0.45;

  let quality = 1;
  // A controlled draw or fade is a good shot, so only a wilder line costs anything.
  quality -= smoothstep(6, 24, Math.abs(pathErr)) * 0.5 * miss;
  quality -= smoothstep(4, 40, Math.abs(bendErr)) * 0.28 * miss;
  quality -= rushed * 0.45 * miss;
  quality -= overswing * 0.22 * miss;
  quality -= (1 - slow) * 0.55;
  if (!putt) quality -= (1 - rhythmBonus) * 0.12;
  const sure = club.sure ?? 0; quality = lerp(clamp(quality, 0.05, 1), 1, sure);

  const power = clamp(length * slow, 0.05, FULL_OVERSWING) * (length > 1 ? 1 - overswing * 0.04 : 1);
  const contact = lerp(putt ? 0.93 + (club.pace ?? 0) : 0.8, 1, quality); // off-centre strikes lose ball speed
  const swingFraction = Math.pow(power, putt ? 0.75 : 0.62);
  const speed = club.ballSpeed * swingFraction * contact * tall.speed;

  // The line decides where it starts; the face across that line decides how it curves, more than in proportion.
  const twist = bendErr * 0.5 - pathErr, turn = Math.abs(twist);
  // Flights are bolder than life, so a draw can be seen to draw: out to one side, then a clear turn back to the line.
  const start = (putt ? pathErr * 0.55 * miss : Math.sign(pathErr) * 8 * (1 - Math.exp(-Math.abs(pathErr) / 3.2)) * (1 - sure)) + Math.sign(twist || 1) * rushed * 1.6 * miss;
  const tilt = Math.min(62, BEND[clubId] * Math.min(club.wild ? 9 : 1.12, club.bend ?? 1) * (1 - Math.exp(-turn / 11))); // how far the spin leans over, in degrees
  const curve = putt ? 0 : Math.sign(twist) * Math.tan((tilt * Math.PI) / 180) * getClub(clubId).backspin * lerp(0.5, 1, Math.pow(clamp(length, 0, 1), 0.62)) + Math.sign(twist || 1) * rushed * 750 * miss * (1 - sure);
  const thin = (1 - quality) * (putt ? 0 : 1);

  const launch: Launch = {
    speed,
    launchDeg: club.launchDeg * lift * (1 - thin * 0.24) * lerp(0.86, 1, clamp(power, 0, 1)),
    azimuthDeg: aimDeg + clamp(start, -40, 40) * s,
    backspin: club.backspin * tall.spin * lerp(0.5, 1, swingFraction) * (1 - thin * 0.3),
    sidespin: clamp(curve, -9000, 9000) * s,
  };

  const label = quality > 0.93 ? 'Perfect' : quality > 0.83 ? 'Excellent' : quality > 0.68 ? 'Good' : quality > 0.48 ? 'Fair' : 'Poor';
  const shape: Shape = putt || turn < 1.4 ? (Math.abs(start) < 0.7 ? 'Straight' : start > 0 ? 'Push' : 'Pull')
    : twist < 0 ? (turn > 7 ? 'Hook' : 'Draw') : turn > 7 ? 'Slice' : 'Fade';
  return {
    power: clamp(power, 0, 1.1), quality, label, launch,
    tempo: putt ? 'Smooth' : slow < 0.93 ? 'Slow' : rushed > 0.12 ? 'Quick' : 'Smooth',
    shape,
  };
}

/** Centre of a ball put down at (x, z), on a peg if the club uses one and pegs are allowed there. */
export function ballAt(v: Venue, x: number, z: number, clubId: ClubId): Vec3 {
  return { x, y: v.height(x, z) + BALL_RADIUS + pegAt(v, x, z, clubId), z };
}
export const pegAt = (v: Venue, x: number, z: number, clubId: ClubId): number => { const { tee } = getClub(clubId); return tee && v.peg(x, z) ? tee : 0; };
export function ballOrigin(bay: number, clubId: ClubId): Vec3 { const p = bayPosition(bay); return ballAt(RANGE, p.x, p.z, clubId); }

export type Lie = 'rough' | 'thick' | 'buried' | 'jungle' | 'sand';
/** Share of its carry each club loses from a poor lie, in percent. Low lofts and long shafts catch the most grass and sand; wedges are built for it. */
export const LIE_LOSS: Record<Lie, Record<ClubId, number>> = {
  rough: { DR: 32, '3W': 26, '5W': 22, '7W': 18, '3H': 17, '4H': 15, '5H': 14, '4I': 20, '5I': 18, '6I': 16, '7I': 14, '8I': 12, '9I': 10, PW: 8, GW: 7, SW: 6, LW: 6, PT: 0 },
  thick: { DR: 58, '3W': 52, '5W': 47, '7W': 43, '3H': 41, '4H': 39, '5H': 37, '4I': 44, '5I': 41, '6I': 38, '7I': 35, '8I': 31, '9I': 27, PW: 23, GW: 20, SW: 18, LW: 18, PT: 0 },
  buried: { DR: 76, '3W': 71, '5W': 67, '7W': 64, '3H': 62, '4H': 60, '5H': 58, '4I': 63, '5I': 59, '6I': 55, '7I': 50, '8I': 46, '9I': 42, PW: 37, GW: 33, SW: 30, LW: 30, PT: 0 },
  jungle: { DR: 55, '3W': 48, '5W': 43, '7W': 39, '3H': 36, '4H': 34, '5H': 32, '4I': 38, '5I': 35, '6I': 32, '7I': 29, '8I': 26, '9I': 23, PW: 20, GW: 18, SW: 17, LW: 17, PT: 0 },
  sand: { DR: 60, '3W': 50, '5W': 45, '7W': 43, '3H': 42, '4H': 41, '5H': 38, '4I': 38, '5I': 34, '6I': 30, '7I': 26, '8I': 23, '9I': 20, PW: 16, GW: 13, SW: 10, LW: 11, PT: 0 },
};
const LIE_SPIN: Record<Lie, number> = { rough: 0.68, thick: 0.45, buried: 0.3, jungle: 0.5, sand: 0.75 };
/** How far thick grass may turn the club in the hands, in degrees either way. */
const GRAB: Partial<Record<Lie, number>> = { thick: 5, buried: 9 };
/** The poor lie at a spot, if it is one, and what this club loses there. */
export function lieAt(v: Venue, x: number, z: number, clubId: ClubId): { lie: Lie; name: string; loss: number } | null {
  if (v.id === 'range' || clubId === 'PT') return null; const on = v.surface(x, z), lie = on === 'beach' ? 'sand' : on;
  const deep = v.thick?.(x, z) ?? 0;
  if ((lie === 'rough' || lie === 'jungle') && v.bush?.(x, z)) return deep ? { lie: 'buried', name: 'In the fescue', loss: LIE_LOSS.buried[clubId] } : { lie: 'jungle', name: 'In a bush', loss: LIE_LOSS.jungle[clubId] };
  if (lie === 'rough' && deep) { const l = deep > 1 ? 'buried' : 'thick'; return { lie: l, name: deep > 1 ? 'Buried lie' : 'Thick rough', loss: LIE_LOSS[l][clubId] }; }
  return lie === 'rough' || lie === 'jungle' || lie === 'sand' ? { lie, name: lie === 'jungle' ? 'Deep rough' : on === 'beach' ? 'Beach' : lie === 'sand' ? 'Bunker' : 'Rough', loss: LIE_LOSS[lie][clubId] } : null;
}
/** Ball speed that gets through, worked out so the carry really is short by the share in the table. */
const lieSpeeds = new Map<string, number>();
function lieSpeed(lie: Lie, id: ClubId): number {
  const key = lie + id, had = lieSpeeds.get(key); if (had !== undefined) return had;
  const l = evaluateSwing(PURE, id, 'right', 0).launch, want = CLUB_DISTANCE[id] * (1 - LIE_LOSS[lie][id] / 100); let a = 0.25, b = 1.1;
  for (let i = 0; i < 12; i++) { const k = (a + b) / 2; if (simulateShot({ ...l, speed: l.speed * k, backspin: l.backspin * LIE_SPIN[lie] }, { x: 0, y: BALL_RADIUS, z: 0 }, 0, PLAIN).carry < want) a = k; else b = k; }
  const k = (a + b) / 2; lieSpeeds.set(key, k); return k;
}
/** How much of the club's speed and spin gets through from this ground. */
function lieOf(v: Venue, x: number, z: number, clubId: ClubId): { speed: number; spin: number } {
  const bad = lieAt(v, x, z, clubId); if (bad) return { speed: lieSpeed(bad.lie, clubId), spin: LIE_SPIN[bad.lie] };
  return clubId === 'DR' && v.id !== 'range' && v.surface(x, z) !== 'tee' ? { speed: 0.93, spin: 1.05 } : { speed: 1, spin: 1 };
}

/**
 * What the ground does to a shot. The club's loft is relative to the slope it swings along, so an uphill lie launches higher
 * and a downhill one lower; on a side slope the ball leans and curves toward the low side; rough and sand steal speed.
 */
export function fromLie(v: Venue, launch: Launch, x: number, z: number, aimDeg: number, clubId: ClubId): Launch {
  const a = (aimDeg * Math.PI) / 180, fx = Math.sin(a) * 0.4, fz = -Math.cos(a) * 0.4, deg = 180 / Math.PI;
  const flat = (v: number) => clamp(v, -20, 20), slope = flat(Math.atan2(v.height(x + fx, z + fz) - v.height(x - fx, z - fz), 0.8) * deg);
  // Right of the aim line is (cos, sin); positive when that side is lower.
  const lean = v.id === 'range' || clubId === 'PT' ? 0 : flat(Math.atan2(v.height(x + fz, z - fx) - v.height(x - fz, z + fx), 0.8) * deg);
  const lie = lieOf(v, x, z, clubId);
  if (Math.abs(slope) < 0.01 && Math.abs(lean) < 0.01 && lie.speed === 1 && lie.spin === 1) return launch;
  return {
    speed: launch.speed * lie.speed, launchDeg: clubId === 'PT' ? launch.launchDeg : launch.launchDeg + slope, azimuthDeg: launch.azimuthDeg + lean * 0.28,
    backspin: launch.backspin * lie.spin, sidespin: launch.sidespin * lie.spin + lean * 55,
  };
}

/**
 * Thick grass wraps round the club as it comes through, so the ball starts a little off line and comes out a little hot or dead.
 * Which way depends on that very tuft and on how hard the swing was: nobody is told, and the browser and the server agree on it.
 */
export function grabbed(v: Venue, l: Launch, x: number, z: number, clubId: ClubId): Launch {
  const bad = lieAt(v, x, z, clubId), most = bad && GRAB[bad.lie]; if (!most) return l;
  const toss = (k: number) => { const n = Math.sin(Math.round(x * 20) * 12.9898 + Math.round(z * 20) * 78.233 + Math.round(l.speed * 6) * 4.1414 + k * 37.719) * 43758.5453; return (n - Math.floor(n)) * 2 - 1; };
  return { ...l, azimuthDeg: l.azimuthDeg + toss(1) * most, speed: l.speed * (1 + toss(2) * most * 0.02), launchDeg: l.launchDeg + toss(3) * most * 0.5 };
}

/** Hit with the trick putter: off a green it goes up in the air, and from anywhere it ends in the hole. */
export function lured(v: Venue, launch: Launch, x: number, z: number, pin: { x: number; d: number }, env: Environment = CALM): Launch {
  const lure = { x: pin.x, z: -pin.d }; return v.surface(x, z) === 'green' ? { ...sunk(v, launch, x, z, lure, env), lure: { ...lure, late: true } } : { ...launch, speed: 16 + launch.speed * 2.4, launchDeg: 24, backspin: 2500, sidespin: 0, lure };
}

/** The putt that drops from here: the line and the pace are found by trying, on the real slopes, so nothing has to draw the ball in. */
function sunk(v: Venue, launch: Launch, x: number, z: number, cup: { x: number; z: number }, env: Environment): Launch {
  const from = ballAt(v, x, z, 'PT'), dx = cup.x - x, dz = cup.z - z, far = Math.hypot(dx, dz) || 0.01, bare = Object.create(v, { cupNear: { value: undefined } }) as Venue, straight = Math.atan2(dx, -dz) * (180 / Math.PI);
  const putt = (turn: number, speed: number): Launch => ({ ...launch, speed, azimuthDeg: straight + turn, sidespin: 0 }), drops = (l: Launch) => simulateShot(l, from, 0, v, env).holed;
  // How wide of the hole it goes by, and how fast; or how far short it stays.
  const tried = (turn: number, speed: number) => { const sim = new BallSim(putt(turn, speed), from, bare, env); let near = Infinity, wide = 0, pace = 0; while (!sim.done && sim.t < 25) { sim.step(); const ax = sim.pos.x - cup.x, az = sim.pos.z - cup.z, d = Math.hypot(ax, az); if (d < near) { near = d; wide = (ax * -dz + az * dx) / far; pace = sim.speed; } else if (d > near + 1.5) break; } return { near, wide, pace }; };
  let best = putt(0, launch.speed), least = Infinity;
  for (const pace of [0.55, 0.85, 1.15]) {
    let turn = 0, speed = Math.sqrt(2 * 0.8 * far + pace * pace) * 1.12;
    for (let i = 0; i < 14; i++) {
      const t = tried(turn, speed); if (t.near < least) { least = t.near; best = putt(turn, speed); } if (t.near < 0.03 && t.pace > 0.15 && t.pace < 1.4 && drops(putt(turn, speed))) return putt(turn, speed);
      // Too slow at its nearest means it died there; the pace wanted there says how much harder or softer.
      turn -= Math.atan2(t.wide, far) * (180 / Math.PI) * 0.9; speed = Math.max(0.3, Math.sqrt(Math.max(0.09, speed * speed + (pace * pace - t.pace * t.pace) * 1.1 + (t.pace < 0.12 ? 1.8 * Math.sqrt(Math.max(0, t.near * t.near - t.wide * t.wide)) : 0))));
    }
  }
  return best;
}

/** A dead level green. Putts are planned on this, so no line on the screen ever gives away what the slope will do. */
export const LEVEL_GREEN: Ground = { height: () => 0, normal: () => ({ x: 0, y: 1, z: 0 }), surface: () => 'green', waterLevel: () => -99, trunks: [], trunksNear: () => [] };
/** How far a clean putt of this size rolls on a level green, and the size it takes to roll that far. */
export function puttRoll(size: number, kit?: Kit, wet = 0): number { return simulateShot(evaluateSwing({ ...PURE, length: size, speed: 2.2 + 2.4 * Math.min(1, size) }, 'PT', 'right', 0, 1, kit).launch, { x: 0, y: BALL_RADIUS, z: 0 }, 0, LEVEL_GREEN, { ...CALM, wet }).total; }
export function puttSize(metres: number, kit?: Kit, wet = 0): number { let a = 0.05, b = 1; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (puttRoll(m, kit, wet) < metres) a = m; else b = m; } return (a + b) / 2; }

const PURE: SwingInput = { length: 1, speed: 4.6, path: 0, bend: 0, back: 0.5, rhythm: 3 };
/** Yardage-book ground: dead level fairway, no greens or sand. */
const PLAIN: Ground = {
  height: () => 0, normal: () => ({ x: 0, y: 1, z: 0 }), surface: () => 'fairway', waterLevel: () => -99, trunks: [], trunksNear: () => [],
};
const pure = (id: ClubId, kit?: Kit) => simulateShot(evaluateSwing(PURE, id, 'right', 0, 1, kit).launch, ballOrigin(4, id), 0, PLAIN);
/** What a pure full swing with each club carries through the air, on the level. Roll is never counted, except for a putt, which is all roll. */
export const CLUB_DISTANCE: Record<ClubId, number> = Object.fromEntries(CLUBS.map((c) => { const r = pure(c.id); return [c.id, c.kind === 'putter' ? r.total : r.carry]; })) as Record<ClubId, number>;
const flown = new Map<string, { carry: number; apex: number }>(), madeBy = (id: ClubId, kit?: Kit) => { const k = getClub(id).kind; return kit?.[k] ? kit[k] + (kit.tune?.[k] ? JSON.stringify(kit.tune[k]) : '') : ''; };
/** What a pure full swing does when it is hit lower or higher than usual: how far through the air, and how high. */
export function flightAt(id: ClubId, loft: number, kit?: Kit): { carry: number; apex: number } {
  const key = `${id}${loft.toFixed(3)}${madeBy(id, kit)}`; let had = flown.get(key); if (had) return had;
  const r = simulateShot(evaluateSwing(PURE, id, 'right', 0, loft, kit).launch, ballOrigin(4, id), 0, PLAIN); flown.set(key, (had = { carry: id === 'PT' ? r.total : r.carry, apex: r.apex })); return had;
}
/** A pure full swing with the club in this bag. */
export const distanceOf = (id: ClubId, kit?: Kit): number => (madeBy(id, kit) ? flightAt(id, 1, kit).carry : CLUB_DISTANCE[id]);
export const carryAt = (id: ClubId, loft: number, kit?: Kit): number => (loft === 1 || id === 'PT' ? distanceOf(id, kit) : flightAt(id, loft, kit).carry);
/** The distance a shot is known by: carry, or the whole roll of a putt. */
export const measured = (clubId: ClubId, r: { carry: number; total: number }): number => (clubId === 'PT' ? r.total : r.carry);
export const pureSwing = (): SwingInput => ({ ...PURE });
