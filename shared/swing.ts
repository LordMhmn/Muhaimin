/**
 * Turns a horizontal swipe into a golf shot.
 *
 * The gesture is measured in "forward" units: forward is right-to-left for a right-handed golfer
 * and left-to-right for a left-hander, exactly as each sees their own club travel.
 *   - swipe length  -> how much of a full swing (power)
 *   - swipe speed   -> tempo. There is an ideal window; rushing costs accuracy, not adds distance
 *   - swipe line    -> start direction (level is straight)
 *   - swipe bend    -> curve (draw / fade)
 *   - pull-back     -> optional backswing; a smooth 3:1 rhythm earns the purest strike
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
  /** Forward swipe length; 1 = a full swing. */ length: number;
  /** Forward swipe speed in full-swings per second. */ speed: number;
  /** Degrees off level; positive = away from the golfer. */ path: number;
  /** Degrees the swipe bent between its first and second half. */ bend: number;
  /** Pull-back length, 0 if the player swiped straight through. */ back: number;
  /** Pull-back time divided by forward time. */ rhythm: number;
}

export interface SwingGrade {
  power: number; quality: number;
  label: 'Perfect' | 'Excellent' | 'Good' | 'Fair' | 'Poor';
  tempo: 'Smooth' | 'Slow' | 'Quick';
  line: 'Straight' | 'Push' | 'Pull';
  launch: Launch;
}

const MIN_LENGTH = 0.1;
export const FULL_OVERSWING = 1.15;

/** Reduce raw pointer samples to a SwingInput. Returns null if there was no forward swing. */
export function analyseSwipe(samples: Sample[], hand: Hand, fullSwingPx: number): SwingInput | null {
  if (samples.length < 2) return null;
  const s = handSign(hand);
  const x0 = samples[0].x;
  const f = samples.map((p) => (x0 - p.x) * s); // forward travel
  const last = samples.length - 1;
  let top = 0;
  for (let i = 1; i <= last; i++) if (f[i] <= f[top]) top = i;
  let peak = top;
  for (let i = top; i <= last; i++) if (f[i] > f[peak]) peak = i;
  // Finishing by dragging back again means the player changed their mind.
  if (f[last] < f[top] + (f[peak] - f[top]) * 0.6) return null;
  const px = f[peak] - f[top];
  if (px / fullSwingPx < MIN_LENGTH) return null;

  // Ignore hesitation at either end so tempo reflects the actual stroke.
  let a = top, b = peak;
  while (a < peak - 1 && f[a + 1] - f[top] < px * 0.03) a++;
  while (b > a + 1 && f[b - 1] - f[top] > px * 0.97) b--;
  const ms = Math.max(samples[b].t - samples[a].t, 16);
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
    rhythm: backPx > 8 ? (samples[top].t - samples[0].t) / ms : 0,
  };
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
  const slow = putt ? 1 : lerp(0.45, 1, smoothstep(0.12, 0.72, pace));
  const rushed = putt ? 0 : smoothstep(1.9, 4.2, pace);
  const overswing = smoothstep(1.03, 1.15, input.length);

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

export function ballOrigin(bay: number, clubId: ClubId): Vec3 {
  const p = bayPosition(bay);
  return { x: p.x, y: groundHeight(p.x, p.z) + BALL_RADIUS + getClub(clubId).tee, z: p.z };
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
