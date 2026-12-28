/**
 * One wind for the whole course. It blows from the same quarter on every hole, so what it does to a shot depends on which
 * way the hole runs; it is stronger in windy weather and out along the sea. It only ever drifts: the strength and direction come from smooth noise read very slowly.
 */
import { DEG, clamp, noise2, type Vec3 } from './math';
import type { Environment } from './physics';
import { exposed, lawOf, type Sky } from './sky';

/** `to` is the compass direction it blows toward, in degrees like aim; `speed` is in m/s, ten metres up. */
export interface Wind { to: number; speed: number; /** How wet the ground and the air are, 0 to 1. */ wet?: number }
export const STILL: Wind = { to: 0, speed: 0 };
const MAX = 6.5, GALE = 10;
const part = (seed: number, k: number) => { const v = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };

/** The wind `seconds` after the day began. Whole seconds only, so the browser and the server always agree on it. */
export function windAt(seed: number, seconds: number, sky?: Sky, hole = 0): Wind {
  const t = Math.max(0, Math.floor(seconds)), a = part(seed, 1) * 200, b = part(seed, 2) * 200;
  const to = part(seed, 3) * 360 + 50 * noise2(t / 420 + a, 3.7) + 6 * noise2(t / 90 + b, 8.1);
  const speed = 1.6 + part(seed, 4) * 2.8 + 1.7 * noise2(t / 300 + b, 1.3) + 0.4 * noise2(t / 60 + a, 5.9);
  const at = ((to % 360) + 540) % 360 - 180, calm = clamp(speed, 0.4, MAX); if (!sky) return { to: at, speed: calm };
  const { blow, wet } = lawOf(sky); return { to: at, speed: Math.min(GALE, calm * blow * exposed(hole)), ...(wet ? { wet } : {}) };
}
export const breeze = (w: Wind): Vec3 => ({ x: Math.sin(w.to * DEG) * w.speed, y: 0, z: -Math.cos(w.to * DEG) * w.speed });
export const weather = (w: Wind): Environment => ({ airDensity: 1.19, wind: breeze(w), ...(w.wet ? { wet: w.wet } : {}) });

/** What it does to a shot in this direction. Along is positive when it helps, across when it pushes right; both m/s. */
export function against(w: Wind, aim: number): { along: number; across: number; words: string } {
  const a = (w.to - aim) * DEG, along = Math.cos(a) * w.speed, across = Math.sin(a) * w.speed;
  const side = across > 0 ? 'from the left' : 'from the right', c = Math.cos(a);
  return { along, across, words: w.speed < 0.6 ? 'Hardly a breath' : c > 0.92 ? 'Helping' : c < -0.92 ? 'Into you' : c > 0.38 ? `Helping, ${side.replace("the ", "")}` : c < -0.38 ? `Into, ${side}` : side[0].toUpperCase() + side.slice(1) };
}
