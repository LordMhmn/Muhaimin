/**
 * Turns a horizontal swipe into a golf shot, live. The pointer is the clubhead: it starts on the ball, is pulled back,
 * and the ball is struck the instant it passes through again. Nothing after that moment matters.
 *
 * Forward is right-to-left for a right-handed golfer and left-to-right for a left-hander, as each sees their own club.
 *   - backswing length -> how much of a full swing (power)
 *   - swipe speed      -> tempo. There is an ideal window; rushing costs accuracy, not adds distance
 *   - swipe line       -> start direction (level is straight)
 *   - swipe bend       -> curve (draw / fade)
 *   - rhythm           -> an unhurried 3:1 backswing earns the purest strike
 */
import { clamp, lerp, smoothstep, type Vec3 } from './math';
import { CLUBS, getClub, type ClubId } from './clubs';
import { BALL_RADIUS, RANGE_GROUND, simulateShot, type Ground, type Launch } from './physics';
import { bayPosition, groundHeight } from './range';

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

export interface SwingGrade {
  power: number; quality: number;
  label: 'Perfect' | 'Excellent' | 'Good' | 'Fair' | 'Poor';
  tempo: 'Smooth' | 'Slow' | 'Quick';
  line: 'Straight' | 'Push' | 'Pull';
  launch: Launch;
}

export const MIN_LENGTH = 0.06;
export const FULL_OVERSWING = 1.05;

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
  const backPx = -Math.min(f[top], 0);
  return {
    length: px / fullSwingPx,
    speed: travelled / fullSwingPx / (ms / 1000),
    path: angle(a, b),
    bend,
    back: backPx / fullSwingPx,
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

const soften = (deg: number, dead: number) => Math.sign(deg) * Math.max(0, Math.abs(deg) - dead);

/** Pure function of its inputs: the client predicts with it, the server decides with it. */
export function evaluateSwing(input: SwingInput, clubId: ClubId, hand: Hand, aimDeg: number): SwingGrade {
  const club = getClub(clubId);
  const s = handSign(hand);
  const putt = club.kind === 'putter';
  const miss = 1 - club.forgiveness * 0.75;

  const length = Math.min(input.length, FULL_OVERSWING);
  // Longer swings naturally move faster, so the ideal speed scales with length.
  const pace = input.speed / lerp(2.2, 4.6, clamp(length, 0, 1));
  const slow = putt ? 1 : lerp(0.45, 1, smoothstep(0.12, 0.66, pace));
  const rushed = putt ? 0 : smoothstep(1.9, 4.2, pace);
  const overswing = smoothstep(1.06, 1.35, input.length);

  const pathErr = soften(input.path, 2), bendErr = soften(input.bend, 6);
  const rhythmBonus = input.rhythm > 0 ? 1 - clamp(Math.abs(Math.log(input.rhythm / 3)) / 1.6, 0, 1) : 0.45;

  let quality = 1;
  quality -= smoothstep(0, 20, Math.abs(pathErr)) * 0.5 * miss;
  quality -= smoothstep(0, 40, Math.abs(bendErr)) * 0.28 * miss;
  quality -= rushed * 0.45 * miss;
  quality -= overswing * 0.22 * miss;
  quality -= (1 - slow) * 0.55;
  if (!putt) quality -= (1 - rhythmBonus) * 0.12;
  quality = clamp(quality, 0.05, 1);

  const power = clamp(length * slow, 0.05, FULL_OVERSWING) * (length > 1 ? 1 - overswing * 0.04 : 1);
  const contact = lerp(putt ? 0.93 : 0.8, 1, quality); // off-centre strikes lose ball speed
  const swingFraction = Math.pow(power, putt ? 0.75 : 0.62);
  const speed = club.ballSpeed * swingFraction * contact;

  // Path decides where it starts; bend and a rushed face decide how it curves.
  const start = pathErr * 0.55 * miss + Math.sign(pathErr || 1) * rushed * 2.2 * miss;
  const curve = putt ? 0 : (pathErr * 55 + bendErr * 42) * miss + Math.sign(pathErr || 1) * rushed * 750 * miss;
  const thin = (1 - quality) * (putt ? 0 : 1);

  const launch: Launch = {
    speed,
    launchDeg: club.launchDeg * (1 - thin * 0.24) * lerp(0.86, 1, clamp(power, 0, 1)),
    azimuthDeg: aimDeg + clamp(start, -40, 40) * s,
    backspin: club.backspin * lerp(0.5, 1, swingFraction) * (1 - thin * 0.3),
    sidespin: clamp(curve, -3400, 3400) * s,
  };

  const label = quality > 0.93 ? 'Perfect' : quality > 0.83 ? 'Excellent' : quality > 0.68 ? 'Good' : quality > 0.48 ? 'Fair' : 'Poor';
  const side = pathErr * s;
  // "Push" is away from the golfer (right for right-handers), "Pull" is across the body.
  return {
    power: clamp(power, 0, 1.1), quality, label, launch,
    tempo: putt ? 'Smooth' : slow < 0.93 ? 'Slow' : rushed > 0.12 ? 'Quick' : 'Smooth',
    line: Math.abs(side) < 0.6 ? 'Straight' : pathErr > 0 ? 'Push' : 'Pull',
  };
}

/** Centre of a ball put down at (x, z), on a peg if the club uses one. */
export function ballAt(x: number, z: number, clubId: ClubId): Vec3 {
  return { x, y: groundHeight(x, z) + BALL_RADIUS + getClub(clubId).tee, z };
}
export function ballOrigin(bay: number, clubId: ClubId): Vec3 { const p = bayPosition(bay); return ballAt(p.x, p.z, clubId); }

/** A club's loft is relative to the ground it swings along, so an uphill lie launches higher and a downhill one lower. */
export function fromLie(launch: Launch, x: number, z: number, aimDeg: number): Launch {
  const a = (aimDeg * Math.PI) / 180, dx = Math.sin(a) * 0.4, dz = -Math.cos(a) * 0.4;
  const slope = (Math.atan2(groundHeight(x + dx, z + dz) - groundHeight(x - dx, z - dz), 0.8) * 180) / Math.PI;
  return Math.abs(slope) < 0.01 ? launch : { ...launch, launchDeg: launch.launchDeg + slope };
}

const PURE: SwingInput = { length: 1, speed: 4.6, path: 0, bend: 0, back: 0.5, rhythm: 3 };
/** Yardage-book ground: a plain fairway a few metres below the tee, no greens or sand. */
const PLAIN: Ground = {
  height: (_x, z) => (z > -5 ? 0 : Math.max(-6, (z + 5) * 0.09)),
  normal: () => ({ x: 0, y: 1, z: 0 }), surface: () => 'fairway', waterLevel: RANGE_GROUND.waterLevel, trunks: [],
};
/** Total distance of a pure full swing with each club, from the physics itself. */
export const CLUB_DISTANCE: Record<ClubId, number> = Object.fromEntries(
  CLUBS.map((c) => [c.id, simulateShot(evaluateSwing(PURE, c.id, 'right', 0).launch, ballOrigin(4, c.id), 0, PLAIN).total]),
) as Record<ClubId, number>;
export const pureSwing = (): SwingInput => ({ ...PURE });
