/**
 * What time it is, for everything that is drawn. These objects are shared by all shaders and changed in place, so a new tee time
 * repaints the world without building it again.
 */
import * as THREE from 'three';
import type { Hour } from '../../../shared/hours';
import type { Sky } from '../../../shared/sky';

/** A value every material holds itself, not a copy of: three copies the uniforms of its own materials with `clone`. */
const live = <T extends { clone(): unknown }>(v: T): T => { v.clone = () => v as never; return v; };
type C3 = [number, number, number];

/** Toward the sun, or the moon at night. */
export const SUN = live(new THREE.Vector3(-0.60, 0.50, 0.56).normalize());
/** The colour the air fades to. */
export const HAZE = new THREE.Color(0.52, 0.68, 0.80);
export const LIGHT = {
  hour: 'day' as Hour, sky: 'sunny' as Sky,
  /** Haze looking into the sun: its colour, already scaled. */ glow: { value: live(new THREE.Vector3()) },
  /** Sparkle on water and in the air. */ glint: { value: live(new THREE.Vector3()) },
  /** How bright unlit things such as dust and spray should be, 1 by day. */ day: { value: 1 },
  /** Sunbeams through the trees. */ rays: { value: new THREE.Vector3() },
  sun: new THREE.Color(), sunPower: 5, skyLight: new THREE.Color(), groundLight: new THREE.Color(), fill: 0.55, fog: 0.00042, exposure: 0.92, env: 0.6,
  /** x: floodlights, y: the clubhouse's own lamps, z: how deep the shadows of passing clouds are, w: seconds. */ lamps: { value: live(new THREE.Vector4()) },
};
export interface SkyLook { zenith: C3; mid: C3; disc: C3; halo: C3; lit: C3; dark: C3; lining: C3; cirrus: C3; stars: number; moon: number; /** How much of it is under one grey layer. */ cover?: number }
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
export function setLight(hour: Hour, sky: Sky = LIGHT.sky): void {
  const l = look = weathered(LOOKS[hour], sky); LIGHT.hour = hour; LIGHT.sky = sky; SUN.set(...l.sun).normalize(); HAZE.setRGB(...l.haze);
  LIGHT.glow.value.set(...l.glow); LIGHT.glint.value.set(...l.glint); LIGHT.day.value = l.day; LIGHT.rays.value.set(...l.rays); LIGHT.sun.setRGB(...l.light); LIGHT.sunPower = l.power; LIGHT.skyLight.setRGB(...l.above); LIGHT.groundLight.setRGB(...l.below);
  LIGHT.fill = l.fill; LIGHT.fog = l.fog; LIGHT.exposure = l.exposure; LIGHT.env = l.env; LIGHT.lamps.value.set(l.floods, l.house, l.clouds, LIGHT.lamps.value.w);
}
setLight('day');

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
