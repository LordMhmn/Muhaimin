/**
 * What time it is, for everything that is drawn. These objects are shared by all shaders and changed in place, so a new tee time
 * repaints the world without building it again.
 */
import * as THREE from 'three';
import type { Hour } from '../../../shared/hours';
import type { Sky } from '../../../shared/sky';
import type { SiteId } from '../../../shared/venue';

/** A value every material holds itself, not a copy of: three copies the uniforms of its own materials with `clone`. */
const live = <T extends { clone(): unknown }>(v: T): T => { v.clone = () => v as never; return v; };
type C3 = [number, number, number];

/** Toward the sun, or the moon at night. */
export const SUN = live(new THREE.Vector3(-0.60, 0.50, 0.56).normalize());
/** The colour the air fades to. */
export const HAZE = new THREE.Color(0.52, 0.68, 0.80);
export type Place = SiteId;
export const LIGHT = {
  hour: 'day' as Hour, sky: 'sunny' as Sky, /** Which part of the world: 0 the tropics, 1 a cold ocean coast, 2 the pine country, 3 the North Sea coast, 4 the Florida wetlands. */ place: 0 as Place,
  /** Haze looking into the sun: its colour, already scaled. */ glow: { value: live(new THREE.Vector3()) },
  /** Sparkle on water and in the air. */ glint: { value: live(new THREE.Vector3()) },
  /** How bright unlit things such as dust and spray should be, 1 by day. */ day: { value: 1 },
  /** Sunbeams through the trees. */ rays: { value: new THREE.Vector3() },
  sun: new THREE.Color(), sunPower: 5, skyLight: new THREE.Color(), groundLight: new THREE.Color(), fill: 0.55, fog: 0.00042, exposure: 0.92, env: 0.6,
  /** x: floodlights, y: the clubhouse's own lamps, z: how deep the shadows of passing clouds are, w: seconds. */ lamps: { value: live(new THREE.Vector4()) },
};
export interface SkyLook { zenith: C3; mid: C3; disc: C3; halo: C3; lit: C3; dark: C3; lining: C3; cirrus: C3; stars: number; moon: number; /** How much of it is under one grey layer. */ cover?: number; /** Heaped clouds: how small they are, and how much rarer than usual. */ puffs?: [number, number]; /** High thin cloud: how much, and how far it is combed into ripples. */ streaks?: [number, number]; /** A bank of sea fog along the horizon. */ bank?: number }
interface Look { sun: C3; haze: C3; glow: C3; glint: C3; day: number; rays: C3; light: C3; power: number; above: C3; below: C3; fill: number; fog: number; exposure: number; env: number; floods: number; house: number; clouds: number; sky: SkyLook }

const LOOKS: Record<Hour, Look> = {
  day: {
    sun: [-0.60, 0.50, 0.56], haze: [0.52, 0.68, 0.80], glow: [0.63, 0.53, 0.38], glint: [1, 0.93, 0.8], day: 1, rays: [1, 0.84, 0.58], light: [1, 0.89, 0.7], power: 5, above: [0.62, 0.78, 1], below: [0.30, 0.34, 0.16], fill: 0.55, fog: 0.00042, exposure: 0.92, env: 0.6, floods: 0, house: 0, clouds: 0.3,
    sky: { zenith: [0.050, 0.165, 0.44], mid: [0.12, 0.33, 0.66], disc: [26, 24.2, 20.8], halo: [1, 0.82, 0.55], lit: [1.34, 1.26, 1.13], dark: [0.40, 0.47, 0.58], lining: [1, 0.8, 0.5], cirrus: [1.02, 1.01, 1], stars: 0, moon: 0 },
  },
  // First light over the hills to the east: cool shade, a low golden sun and mist in the valleys.
  dawn: {
    sun: [0.86, 0.37, 0.30], haze: [0.80, 0.59, 0.50], glow: [0.88, 0.50, 0.24], glint: [1, 0.74, 0.5], day: 0.85, rays: [1, 0.72, 0.44], light: [1, 0.70, 0.40], power: 4.8, above: [0.62, 0.68, 0.95], below: [0.30, 0.27, 0.20], fill: 0.95, fog: 0.00085, exposure: 0.95, env: 0.75, floods: 0, house: 0.35, clouds: 0.16,
    sky: { zenith: [0.085, 0.19, 0.42], mid: [0.42, 0.40, 0.54], disc: [26, 19, 11], halo: [1.1, 0.66, 0.34], lit: [1.34, 0.88, 0.62], dark: [0.42, 0.37, 0.50], lining: [1, 0.62, 0.34], cirrus: [1.05, 0.80, 0.70], stars: 0, moon: 0 },
  },
  // The sun going down over the sea, left of the first fairway, with the floodlights just come on.
  dusk: {
    sun: [-0.86, 0.27, -0.44], haze: [0.80, 0.44, 0.30], glow: [0.85, 0.40, 0.14], glint: [1, 0.56, 0.28], day: 0.62, rays: [1, 0.52, 0.24], light: [1, 0.52, 0.25], power: 3.7, above: [0.52, 0.46, 0.80], below: [0.26, 0.17, 0.13], fill: 0.9, fog: 0.0006, exposure: 0.98, env: 0.75, floods: 0.42, house: 0.75, clouds: 0.12,
    sky: { zenith: [0.050, 0.072, 0.25], mid: [0.32, 0.20, 0.36], disc: [26, 13, 5], halo: [1.2, 0.46, 0.15], lit: [1.30, 0.62, 0.36], dark: [0.24, 0.19, 0.31], lining: [1.1, 0.42, 0.16], cirrus: [1.05, 0.50, 0.36], stars: 0.12, moon: 0 },
  },
  // Moonlight and stars; the floodlights do the work.
  night: {
    sun: [-0.42, 0.62, -0.66], haze: [0.020, 0.024, 0.050], glow: [0.012, 0.014, 0.022], glint: [0.30, 0.34, 0.42], day: 0.11, rays: [0, 0, 0], light: [0.52, 0.66, 1], power: 0.34, above: [0.34, 0.42, 0.80], below: [0.10, 0.11, 0.12], fill: 0.42, fog: 0.0005, exposure: 1.02, env: 1, floods: 1, house: 1, clouds: 0,
    sky: { zenith: [0.0040, 0.0060, 0.022], mid: [0.0120, 0.0115, 0.034], disc: [0, 0, 0], halo: [0.030, 0.034, 0.046], lit: [0.050, 0.054, 0.078], dark: [0.0085, 0.0085, 0.018], lining: [0.05, 0.055, 0.075], cirrus: [0.03, 0.032, 0.048], stars: 1, moon: 1 },
  },
};
type Air = Partial<Omit<Look, 'sky'>> & { sky?: Partial<SkyLook> };
/**
 * The same hours in other parts of the world. Palmera has the tropics: a deep blue-green sky with towers of cloud. Cobble Cove looks
 * south-west over a cold ocean: a pale, silvery sky combed with high thin cloud, sea fog lying along the horizon, and the sun going
 * down over the water. Magnolia National has southern spring: a clear deep blue, a few small clouds and warm golden light.
 * Auldhaven lies far north: the sun never climbs high, the light is thin and pale gold, and wide grey-bellied clouds drive in off the sea.
 * Heron Lagoon is flat, hot and wet: a high white sun, a sky bleached near the horizon, and thunderheads standing over the trees; at dusk everything goes coral and violet.
 * Longleaf Sands is dry upland air in the fall: a soft clear blue, hardly a cloud, and long amber light that comes in low between the trunks.
 * Steelmoor has the first cool days after summer: washed blue air, ragged white cloud with streaks over it, and a red sun at the end of the day.
 */
const AIR: Record<Place, Record<Hour, Air>> = {
  0: {
    day: { haze: [0.50, 0.70, 0.79], sky: { zenith: [0.036, 0.165, 0.46], mid: [0.10, 0.36, 0.67], lit: [1.38, 1.29, 1.14], puffs: [0.86, -0.02] } },
    dawn: { sky: { puffs: [0.86, 0] } }, dusk: { sky: { puffs: [0.86, -0.02] } }, night: { sky: { puffs: [0.86, 0] } },
  },
  1: {
    day: { sun: [-0.50, 0.55, 0.67], haze: [0.63, 0.72, 0.78], glow: [0.50, 0.48, 0.42], glint: [1, 0.97, 0.9], rays: [0.8, 0.74, 0.62], light: [1, 0.94, 0.83], power: 4.55, above: [0.68, 0.80, 0.96], below: [0.29, 0.32, 0.21], fill: 0.66, fog: 0.00062,
      sky: { zenith: [0.105, 0.225, 0.42], mid: [0.25, 0.41, 0.60], halo: [0.95, 0.88, 0.72], lit: [1.24, 1.23, 1.2], dark: [0.50, 0.56, 0.64], cirrus: [1.0, 1.02, 1.05], puffs: [1.6, 0.27], streaks: [2.2, 1.7], bank: 1 } },
    dawn: { sun: [0.80, 0.36, 0.48], haze: [0.66, 0.60, 0.63], glow: [0.70, 0.46, 0.34], light: [1, 0.77, 0.58], power: 4.2, above: [0.64, 0.70, 0.92], fog: 0.0012,
      sky: { zenith: [0.13, 0.20, 0.36], mid: [0.40, 0.41, 0.52], halo: [0.95, 0.62, 0.46], lit: [1.12, 0.86, 0.76], dark: [0.42, 0.42, 0.52], cirrus: [1.0, 0.80, 0.78], puffs: [1.6, 0.27], streaks: [2.1, 1.7], bank: 1 } },
    dusk: { sun: [-0.74, 0.25, 0.62], haze: [0.72, 0.42, 0.36], glow: [0.92, 0.40, 0.22], light: [1, 0.55, 0.32], above: [0.50, 0.46, 0.78],
      sky: { zenith: [0.060, 0.115, 0.23], mid: [0.44, 0.26, 0.31], halo: [1.25, 0.46, 0.24], lit: [1.2, 0.56, 0.44], dark: [0.27, 0.20, 0.33], cirrus: [1.25, 0.50, 0.42], puffs: [1.6, 0.27], streaks: [2.4, 1.7], bank: 0.85 } },
    night: { sun: [-0.50, 0.55, 0.67], haze: [0.024, 0.032, 0.050], above: [0.33, 0.46, 0.76], fog: 0.0007, sky: { zenith: [0.0046, 0.0084, 0.022], mid: [0.0120, 0.0165, 0.034], puffs: [1.6, 0.27], streaks: [2, 1.4], bank: 0.8 } },
  },
  2: {
    day: { sun: [0.52, 0.56, 0.64], haze: [0.63, 0.73, 0.75], glow: [0.74, 0.60, 0.36], rays: [1, 0.86, 0.56], light: [1, 0.87, 0.64], power: 5.1, above: [0.62, 0.76, 1], below: [0.33, 0.35, 0.16], fill: 0.58, fog: 0.00050,
      sky: { zenith: [0.030, 0.125, 0.45], mid: [0.13, 0.33, 0.69], halo: [1.1, 0.88, 0.52], lit: [1.36, 1.29, 1.16], dark: [0.50, 0.56, 0.66], puffs: [1.35, 0.13], streaks: [0.45, 0] } },
    dawn: { sun: [0.84, 0.35, 0.42], haze: [0.88, 0.65, 0.54], glow: [0.95, 0.56, 0.30], light: [1, 0.73, 0.44],
      sky: { zenith: [0.105, 0.235, 0.47], mid: [0.64, 0.46, 0.47], halo: [1.2, 0.72, 0.40], cirrus: [1.12, 0.78, 0.68], puffs: [1.35, 0.13], streaks: [0.8, 0] } },
    dusk: { sun: [-0.80, 0.27, 0.54], haze: [0.86, 0.53, 0.31], glow: [0.95, 0.50, 0.17], light: [1, 0.60, 0.29], above: [0.56, 0.48, 0.76],
      sky: { zenith: [0.060, 0.150, 0.33], mid: [0.60, 0.40, 0.29], halo: [1.3, 0.58, 0.20], lit: [1.34, 0.72, 0.42], cirrus: [1.12, 0.58, 0.38], puffs: [1.35, 0.13], streaks: [0.8, 0] } },
    night: { haze: [0.024, 0.023, 0.046], above: [0.36, 0.41, 0.76], sky: { zenith: [0.0046, 0.0052, 0.022], mid: [0.0150, 0.0115, 0.034], puffs: [1.35, 0.13], streaks: [0.4, 0] } },
  },
  3: {
    day: { sun: [-0.70, 0.40, 0.58], haze: [0.66, 0.72, 0.76], glow: [0.58, 0.55, 0.46], glint: [0.96, 0.97, 0.94], rays: [0.7, 0.66, 0.54], light: [1, 0.92, 0.76], power: 4.75, above: [0.66, 0.78, 0.98], below: [0.34, 0.33, 0.22], fill: 0.62, fog: 0.00050, clouds: 0.42,
      sky: { zenith: [0.120, 0.235, 0.435], mid: [0.285, 0.445, 0.62], halo: [0.98, 0.90, 0.70], lit: [1.22, 1.2, 1.16], dark: [0.40, 0.45, 0.52], cirrus: [0.98, 1.0, 1.03], puffs: [0.72, -0.05], streaks: [1.1, 0.7] } },
    dawn: { sun: [0.88, 0.26, 0.30], haze: [0.72, 0.62, 0.60], glow: [0.82, 0.56, 0.40], light: [1, 0.76, 0.52], power: 4.3, above: [0.62, 0.70, 0.94], fog: 0.0010,
      sky: { zenith: [0.125, 0.22, 0.40], mid: [0.52, 0.48, 0.55], halo: [1.1, 0.72, 0.50], lit: [1.16, 0.90, 0.76], dark: [0.38, 0.38, 0.47], cirrus: [1.05, 0.84, 0.78], puffs: [0.72, -0.02], streaks: [1.3, 0.8] } },
    dusk: { sun: [-0.86, 0.22, 0.30], haze: [0.66, 0.46, 0.42], glow: [0.90, 0.46, 0.26], light: [1, 0.58, 0.36], power: 3.6, above: [0.50, 0.50, 0.80],
      sky: { zenith: [0.066, 0.115, 0.25], mid: [0.40, 0.30, 0.37], halo: [1.2, 0.52, 0.30], lit: [1.15, 0.62, 0.50], dark: [0.24, 0.21, 0.32], cirrus: [1.1, 0.56, 0.50], puffs: [0.72, -0.02], streaks: [1.5, 0.9] } },
    night: { sun: [-0.60, 0.50, 0.62], haze: [0.026, 0.032, 0.052], above: [0.33, 0.45, 0.80], fog: 0.0006, sky: { zenith: [0.0052, 0.0090, 0.025], mid: [0.0140, 0.0180, 0.038], puffs: [0.72, -0.04], streaks: [1.1, 0.6] } },
  },
  4: {
    day: { sun: [-0.44, 0.70, 0.56], haze: [0.62, 0.77, 0.82], glow: [0.60, 0.55, 0.44], rays: [1, 0.90, 0.70], light: [1, 0.93, 0.79], power: 5.3, above: [0.64, 0.82, 1], below: [0.35, 0.38, 0.22], fill: 0.60, fog: 0.00058,
      sky: { zenith: [0.060, 0.205, 0.50], mid: [0.20, 0.45, 0.70], halo: [1, 0.90, 0.70], lit: [1.46, 1.43, 1.36], dark: [0.47, 0.55, 0.66], puffs: [0.95, 0.06], streaks: [0.5, 0.3] } },
    dawn: { sun: [0.82, 0.33, 0.46], haze: [0.90, 0.66, 0.60], glow: [0.95, 0.52, 0.34], light: [1, 0.72, 0.50], above: [0.66, 0.68, 0.94], fog: 0.0013,
      sky: { zenith: [0.10, 0.19, 0.40], mid: [0.56, 0.45, 0.55], halo: [1.15, 0.66, 0.44], lit: [1.36, 0.88, 0.72], dark: [0.46, 0.38, 0.52], cirrus: [1.1, 0.78, 0.76], puffs: [0.95, 0.07], streaks: [1.2, 0.5] } },
    dusk: { sun: [-0.82, 0.26, 0.51], haze: [0.86, 0.42, 0.38], glow: [0.98, 0.36, 0.22], glint: [1, 0.52, 0.36], light: [1, 0.50, 0.32], above: [0.56, 0.45, 0.80], below: [0.27, 0.17, 0.16],
      sky: { zenith: [0.080, 0.075, 0.27], mid: [0.50, 0.22, 0.38], halo: [1.3, 0.44, 0.24], lit: [1.38, 0.56, 0.44], dark: [0.28, 0.18, 0.34], lining: [1.15, 0.42, 0.26], cirrus: [1.3, 0.46, 0.46], puffs: [0.95, 0.05], streaks: [1.5, 0.7] } },
    night: { sun: [-0.44, 0.62, 0.60], haze: [0.026, 0.034, 0.054], above: [0.34, 0.47, 0.82], fog: 0.0007, sky: { zenith: [0.0050, 0.0092, 0.027], mid: [0.0150, 0.0190, 0.042], puffs: [0.95, 0.05], streaks: [0.8, 0.4] } },
  },
  5: {
    day: { sun: [0.62, 0.46, 0.60], haze: [0.72, 0.72, 0.68], glow: [0.86, 0.64, 0.36], rays: [1, 0.82, 0.50], light: [1, 0.85, 0.60], power: 5.1, above: [0.62, 0.74, 0.98], below: [0.44, 0.35, 0.20], fill: 0.60, fog: 0.00054, clouds: 0.18,
      sky: { zenith: [0.075, 0.205, 0.46], mid: [0.27, 0.45, 0.66], halo: [1.15, 0.90, 0.56], lit: [1.32, 1.24, 1.10], dark: [0.55, 0.57, 0.62], puffs: [1, 0.6], streaks: [1.5, 0.9] } },
    dawn: { sun: [0.86, 0.31, 0.40], haze: [0.90, 0.68, 0.50], glow: [1.0, 0.60, 0.28], light: [1, 0.74, 0.42], power: 4.7, above: [0.62, 0.68, 0.92], below: [0.38, 0.28, 0.18], fog: 0.0011,
      sky: { zenith: [0.110, 0.220, 0.42], mid: [0.66, 0.50, 0.44], halo: [1.25, 0.76, 0.36], lit: [1.30, 0.92, 0.64], cirrus: [1.15, 0.82, 0.62], puffs: [1, 0.6], streaks: [1.8, 1.0] } },
    dusk: { sun: [-0.78, 0.25, 0.57], haze: [0.84, 0.48, 0.30], glow: [1.0, 0.46, 0.16], light: [1, 0.56, 0.26], above: [0.54, 0.46, 0.74], below: [0.32, 0.20, 0.13],
      sky: { zenith: [0.075, 0.115, 0.28], mid: [0.60, 0.34, 0.28], halo: [1.35, 0.52, 0.17], lit: [1.32, 0.66, 0.40], cirrus: [1.35, 0.54, 0.34], puffs: [1, 0.6], streaks: [2.3, 1.1] } },
    night: { sun: [0.50, 0.58, 0.64], haze: [0.028, 0.026, 0.042], above: [0.38, 0.42, 0.74], fog: 0.0006, sky: { zenith: [0.0050, 0.0060, 0.020], mid: [0.0165, 0.0135, 0.032], puffs: [1, 0.6], streaks: [1.2, 0.6] } },
  },
  6: {
    day: { sun: [-0.66, 0.44, 0.52], haze: [0.60, 0.69, 0.78], glow: [0.62, 0.56, 0.46], rays: [0.42, 0.38, 0.30], light: [1, 0.92, 0.77], power: 5.0, above: [0.66, 0.74, 0.88], below: [0.34, 0.33, 0.21], fill: 0.58, fog: 0.00046, clouds: 0.36,
      sky: { zenith: [0.052, 0.155, 0.40], mid: [0.185, 0.37, 0.62], halo: [1, 0.90, 0.70], lit: [1.30, 1.27, 1.22], dark: [0.42, 0.48, 0.58], cirrus: [1.0, 1.02, 1.04], puffs: [1.12, 0.03], streaks: [1.0, 1.4] } },
    dawn: { sun: [0.84, 0.30, 0.45], haze: [0.72, 0.62, 0.64], glow: [0.86, 0.52, 0.34], light: [1, 0.74, 0.50], power: 4.5, above: [0.60, 0.69, 0.98], fog: 0.0012,
      sky: { zenith: [0.090, 0.175, 0.38], mid: [0.46, 0.42, 0.54], halo: [1.12, 0.68, 0.44], lit: [1.22, 0.88, 0.74], dark: [0.38, 0.38, 0.50], cirrus: [1.08, 0.80, 0.74], puffs: [1.12, 0.08], streaks: [1.4, 1.5] } },
    // The sun goes down red behind the hills, as it does over a town with furnaces.
    dusk: { sun: [-0.84, 0.23, 0.49], haze: [0.70, 0.38, 0.30], glow: [1.0, 0.36, 0.14], light: [1, 0.51, 0.27], power: 3.8, above: [0.50, 0.47, 0.68], below: [0.27, 0.18, 0.14],
      sky: { zenith: [0.048, 0.080, 0.23], mid: [0.50, 0.245, 0.20], halo: [1.4, 0.44, 0.15], lit: [1.28, 0.54, 0.36], dark: [0.22, 0.17, 0.29], cirrus: [1.35, 0.46, 0.34], puffs: [1.12, 0.05], streaks: [1.8, 1.5] } },
    night: { sun: [-0.60, 0.54, 0.60], haze: [0.026, 0.028, 0.048], above: [0.34, 0.43, 0.82], fog: 0.0006, sky: { zenith: [0.0044, 0.0068, 0.023], mid: [0.0170, 0.0145, 0.034], puffs: [1.12, 0.03], streaks: [1.0, 0.8] } },
  },
};
const placed = (l: Look, a: Air): Look => ({ ...l, ...a, sky: { ...l.sky, ...a.sky } });
/** What the weather does to the light: how much of the sky is covered, what is left of the sun, how much thicker the air is, and how dark the cloud. */
const VEIL: Record<Sky, { cover: number; sun: number; fog: number; fill: number; dim: number }> = {
  sunny: { cover: 0, sun: 1, fog: 1, fill: 1, dim: 1 }, cloudy: { cover: 0.82, sun: 0.4, fog: 1.35, fill: 1.5, dim: 1 }, misty: { cover: 0.94, sun: 0.26, fog: 9, fill: 1.75, dim: 1.12 },
  windy: { cover: 0.3, sun: 0.88, fog: 1.1, fill: 1.1, dim: 1 }, rain: { cover: 1, sun: 0.15, fog: 3.2, fill: 1.6, dim: 0.78 }, storm: { cover: 1, sun: 0.09, fog: 4, fill: 1.5, dim: 0.62 },
};
const mix = (a: C3, b: C3, k: number): C3 => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * k) as C3, times = (a: C3, k: number): C3 => a.map((v) => v * k) as C3, lum = (a: C3) => a[0] * 0.3 + a[1] * 0.59 + a[2] * 0.11;
/** The tee time as this weather makes it look. */
function weathered(l: Look, sky: Sky): Look {
  const v = VEIL[sky], c = v.cover, grey = (a: C3, k = 1): C3 => { const y = lum(a) * k; return [y * 0.93, y * 1.0, y * 1.08]; }, air = mix(l.haze, grey(l.haze, 0.97 * v.dim), Math.min(1, c * 1.1)), left = Math.max(0, 1 - c * 1.15);
  return { ...l, haze: air, glow: times(l.glow, left * 0.9 + (c ? 0.02 : 0.1)), glint: times(l.glint, 1 - 0.75 * c), rays: times(l.rays, left), day: l.day * (1 - 0.35 * c), light: mix(l.light, [0.92, 0.96, 1], c * 0.8), power: l.power * v.sun, above: mix(l.above, grey(l.above, 1.05 * v.dim), c * 0.8), fill: l.fill * v.fill, fog: l.fog * v.fog, clouds: l.clouds * (sky === 'windy' ? 1.25 : 1 - c), house: Math.max(l.house, c > 0.9 ? 0.45 : 0),
    sky: { ...l.sky, zenith: mix(l.sky.zenith, grey(l.sky.mid, 1.1 * v.dim), c * 0.6), mid: mix(l.sky.mid, air, c * 0.6), disc: times(l.sky.disc, left), halo: times(l.sky.halo, left), lit: mix(l.sky.lit, times(grey(l.sky.lit), 0.62 * v.dim), c), dark: mix(l.sky.dark, times(grey(l.sky.dark), 0.9 * v.dim), c), lining: times(l.sky.lining, left), stars: l.sky.stars * left, moon: left > 0.3 ? l.sky.moon : 0, cover: c } };
}
let look: Look = LOOKS.day;
export const skyLook = (): SkyLook => look.sky;
/** Tells one light from another, so that nothing is painted twice. */ export const lightKey = (): string => LIGHT.hour + LIGHT.sky + LIGHT.place;
export function setLight(hour: Hour, sky: Sky = LIGHT.sky, place: Place = LIGHT.place): void {
  const l = look = weathered(placed(LOOKS[hour], AIR[place][hour]), sky); LIGHT.place = place; LIGHT.hour = hour; LIGHT.sky = sky; SUN.set(...l.sun).normalize(); HAZE.setRGB(...l.haze);
  LIGHT.glow.value.set(...l.glow); LIGHT.glint.value.set(...l.glint); LIGHT.day.value = l.day; LIGHT.rays.value.set(...l.rays); LIGHT.sun.setRGB(...l.light); LIGHT.sunPower = l.power; LIGHT.skyLight.setRGB(...l.above); LIGHT.groundLight.setRGB(...l.below);
  LIGHT.fill = l.fill; LIGHT.fog = l.fog; LIGHT.exposure = l.exposure; LIGHT.env = l.env; LIGHT.lamps.value.set(l.floods, l.house, l.clouds, LIGHT.lamps.value.w);
}
setLight('day');

/**
 * The colour grade of each place, worked into the last step of every shader (`looks.ts`) where one fixed grade used to be: the same
 * sums with other numbers, so it costs no pass, picture or triangle on any device. `rich` is how strong colours are; `turn` pulls
 * greens toward yellow and blues toward teal (above 0) or greens toward sea-grey (`cool`); `shade` and `shine` tint the dark and the light.
 */
interface Grade { rich: number; turn: number; cool: number; shade: C3; shine: C3; bite: number }
const PLAIN: Grade = { rich: 1.13, turn: 0, cool: 0, shade: [0.94, 1, 1.05], shine: [1.035, 1, 0.945], bite: 0.16 };
const GRADES: Record<Place, Grade> = {
  // Borneo: wet, lush and golden, with teal in the shade.
  0: { rich: 1.25, turn: 0.10, cool: 0, shade: [0.91, 1.02, 1.03], shine: [1.065, 1.02, 0.89], bite: 0.17 },
  // The cold side of the Pacific: salt air, soft contrast, silver light and sage in the greens.
  1: { rich: 1.0, turn: 0, cool: 0.10, shade: [0.95, 1.02, 1.11], shine: [1.01, 1.015, 1.005], bite: 0.06 },
  // Georgia in April: deep emerald, honey-coloured light and warm shade, like old colour film.
  2: { rich: 1.24, turn: -0.05, cool: 0, shade: [1.06, 1.01, 0.93], shine: [1.13, 1.02, 0.82], bite: 0.20 },
  // Fife: washed by the wind. Greens gone to straw and heather, blue-grey in the shade, pale gold in the light.
  3: { rich: 0.98, turn: 0.02, cool: 0.02, shade: [0.94, 0.99, 1.08], shine: [1.075, 1.02, 0.90], bite: 0.17 },
  // Florida: hot and bright. Fresh green, water gone turquoise in the shade, coral in the light.
  4: { rich: 1.18, turn: 0.035, cool: 0, shade: [0.92, 1.03, 1.08], shine: [1.085, 1.005, 0.935], bite: 0.10 },
  // The Carolina sandhills in the fall: russet and buff, green only where it is mown, amber in the light and brown in the shade.
  5: { rich: 1.08, turn: 0.07, cool: 0, shade: [1.05, 0.995, 0.955], shine: [1.10, 1.01, 0.86], bite: 0.15 },
  // Pennsylvania in September: clear and cool. Dark green turf against pale straw, steel-blue in the shade and clean white in the light.
  6: { rich: 1.10, turn: 0, cool: 0.03, shade: [0.965, 0.99, 1.045], shine: [1.045, 1.015, 0.955], bite: 0.21 },
};
export const GRADING = { uMix: { value: live(new THREE.Matrix3()) }, /** Tint of the shade, and how much contrast. */ uShade: { value: live(new THREE.Vector4()) }, uShine: { value: live(new THREE.Vector3()) } };
/** The colours of a course; of none for the rooms of the menu and the pictures in the shop. At night it is half as strong, for the floodlights are the same everywhere. */
let graded: Place | null = null;
/** Says which grade there was before. */
export function gradeFor(place: Place | null): Place | null {
  const g = place === null ? PLAIN : GRADES[place], k = LIGHT.hour === 'night' ? 0.5 : 1, to = (a: number, b: number) => a + (b - a) * k, s = to(PLAIN.rich, g.rich), t = g.turn * k, c = g.cool * k, [r, n, b] = [0.2126 * (1 - s), 0.7152 * (1 - s), 0.0722 * (1 - s)];
  // Every row adds up as it did, so white stays white and grey stays grey.
  GRADING.uMix.value.set(r + s, n + t - c * 0.5, b - t + c * 0.5, r, n + s, b, r - c, n + c, b + s);
  GRADING.uShade.value.set(...(PLAIN.shade.map((v, i) => to(v, g.shade[i])) as C3), to(PLAIN.bite, g.bite)); GRADING.uShine.value.set(...(PLAIN.shine.map((v, i) => to(v, g.shine[i])) as C3)); const was = graded; graded = place; return was;
}
gradeFor(null);

/** Where floodlight falls, painted once per venue: brightness, which way it comes from, and the ground the masts stand on. */
const SIDE = 512, field = new Float32Array(SIDE * SIDE * 4);
export const FLOOD = {
  map: { value: live(new THREE.DataTexture(new Uint16Array(SIDE * SIDE * 4), SIDE, SIDE, THREE.RGBAFormat, THREE.HalfFloatType)) },
  /** Corner of the painted area and one over its size. */ box: { value: live(new THREE.Vector4(0, 0, 1, 1)) },
  /** The clubhouse: x, z, ground and reach. */ house: { value: live(new THREE.Vector4(0, 0, 0, 0)) },
  /** Headlights of the cart the player is in: x, z, heading, and whether they are on. */ beam: { value: live(new THREE.Vector4()) },
  side: SIDE, field,
};
FLOOD.map.value.minFilter = FLOOD.map.value.magFilter = THREE.LinearFilter;
