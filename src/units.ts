/** Distances in the player's own units. The game itself always works in metres. */
import { getState } from './store';

export type Units = 'm' | 'yd';
const YARD = 1.0936133, FOOT = 3.2808399, INCH = 39.3700787;
export const inYards = (): boolean => getState().settings.units === 'yd';
/** Shots, holes and carries: metres or yards. */
export const far = (m: number): number => (inYards() ? m * YARD : m);
export const farUnit = (): string => (inYards() ? 'yd' : 'm');
export const farText = (m: number, digits = 0): string => `${far(m).toFixed(digits)} ${farUnit()}`;
/** Putts, heights and anything short enough to pace out: metres with a decimal, or feet, as golfers who play in yards say it. */
export const near = (m: number): string => (inYards() ? (m * FOOT).toFixed(m * FOOT < 9.95 ? 1 : 0) : m.toFixed(1));
export const nearUnit = (): string => (inYards() ? 'ft' : 'm');
export const nearText = (m: number): string => `${near(m)} ${nearUnit()}`;
/** Up and down over the ground. */
export const riseText = (m: number): string => (inYards() ? `${Math.round(Math.abs(m) * FOOT)} ft` : `${Math.round(Math.abs(m))} m`);
/** The lean of a green, given in centimetres. */
export const inchText = (cm: number): string => (inYards() ? `${Math.max(1, Math.round((Math.abs(cm) / 100) * INCH))} in` : `${Math.abs(cm)} cm`);
export const speedText = (kmh: number): string => (inYards() ? `${(kmh / 1.609344).toFixed(0)} mph` : `${kmh.toFixed(0)} km/h`);
/** Whichever suits the distance: close to the hole a rounded number says too little. */
export const gapText = (m: number): string => (m < 20 ? nearText(m) : farText(m));
