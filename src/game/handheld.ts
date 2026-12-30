/** What golfers take out to read: a rangefinder, the yardage book, and the scorecard with its pencil. Shared by everyone, made once. */
import * as THREE from 'three';
import type { Look } from '../../shared/protocol';
import { Sculpt, type RGB } from './body';

const INK: RGB = [0.03, 0.035, 0.04], PAPER: RGB = [0.8, 0.76, 0.64], GREEN: RGB = [0.05, 0.2, 0.13], GOLD: RGB = [0.62, 0.45, 0.14];
/** Along +X is where it points; the eye is behind it. */
const scope = () => {
  const s = new Sculpt(), pale: RGB = [0.78, 0.78, 0.75], turn: [number, number, number] = [0, 0, -Math.PI / 2];
  s.add(new THREE.CapsuleGeometry(0.021, 0.058, 6, 16), pale, [0, 0.004, 0], turn, [1, 1, 0.86]).add(new THREE.CapsuleGeometry(0.0175, 0.05, 6, 16), INK, [-0.002, -0.017, 0], turn, [1, 1, 0.9]);
  s.add(new THREE.CylinderGeometry(0.0165, 0.0165, 0.016, 20), INK, [0.049, 0.008, 0], turn).add(new THREE.CylinderGeometry(0.0135, 0.0135, 0.001, 20), [0.05, 0.16, 0.22], [0.0575, 0.008, 0], turn);
  s.add(new THREE.CylinderGeometry(0.013, 0.0155, 0.02, 20), INK, [-0.052, 0.008, 0], turn).add(new THREE.CylinderGeometry(0.006, 0.006, 0.004, 12), GOLD, [0.008, 0.0255, 0]);
  return s.add(new THREE.BoxGeometry(0.03, 0.004, 0.0012), GREEN, [0, 0.004, 0.0178]).add(new THREE.BoxGeometry(0.03, 0.004, 0.0012), GREEN, [0, 0.004, -0.0178]);
};
/** Lying in the plane X (across) and Y (up the page), read from +Z. */
const book = () => {
  const s = new Sculpt(), w = 0.092, h = 0.148;
  for (const k of [-1, 1]) {
    s.add(new THREE.BoxGeometry(w, h, 0.003), INK, [(k * w) / 2, 0, -0.002 + 0.006], [0, -k * 0.13, 0]).add(new THREE.BoxGeometry(w - 0.006, h - 0.007, 0.004), PAPER, [(k * w) / 2, 0, 0.0072], [0, -k * 0.13, 0]);
  }
  // A hole drawn on one side: the fairway, its green and the sand. Notes on the other.
  const on = (g: THREE.BufferGeometry, c: RGB, x: number, y: number, turn = 0) => s.add(g, c, [x, y, 0.0097 + Math.abs(x) * 0.131 - 0.0058], [0, x > 0 ? -0.13 : 0.13, turn]);
  on(new THREE.CapsuleGeometry(0.011, 0.07, 4, 10).scale(1, 1, 0.06), [0.16, 0.36, 0.13], 0.045, -0.012, -0.16); on(new THREE.CylinderGeometry(0.0135, 0.0135, 0.0012, 18).rotateX(Math.PI / 2), [0.3, 0.52, 0.2], 0.053, 0.05); on(new THREE.CylinderGeometry(0.0055, 0.0055, 0.0014, 12).rotateX(Math.PI / 2), [0.78, 0.66, 0.42], 0.069, 0.038); on(new THREE.CylinderGeometry(0.009, 0.009, 0.0012, 14).rotateX(Math.PI / 2), [0.12, 0.34, 0.45], 0.024, -0.002);
  for (let i = 0; i < 7; i++) on(new THREE.BoxGeometry(i % 3 === 2 ? 0.04 : 0.06, 0.0022, 0.0008), [0.28, 0.27, 0.25], -0.046 - (i % 3 === 2 ? 0.01 : 0), 0.052 - i * 0.0165);
  return s;
};
const card = () => {
  const s = new Sculpt(), w = 0.15, h = 0.098; s.add(new THREE.BoxGeometry(w, h, 0.0022), PAPER).add(new THREE.BoxGeometry(w, 0.017, 0.0006), GREEN, [0, h / 2 - 0.0085, 0.0013]);
  for (let i = 1; i < 5; i++) s.add(new THREE.BoxGeometry(w - 0.01, 0.0011, 0.0005), [0.4, 0.38, 0.32], [0, h / 2 - 0.017 - i * 0.0155, 0.0013]);
  for (let i = 0; i < 9; i++) s.add(new THREE.BoxGeometry(0.0009, h - 0.026, 0.0005), [0.4, 0.38, 0.32], [-w / 2 + 0.034 + i * 0.0125, -0.0085, 0.0013]);
  return s;
};
/** Its point at the origin, the rest of it up +Y. */
const pencil = () => new Sculpt().add(new THREE.CylinderGeometry(0.0042, 0.0042, 0.056, 6), GREEN, [0, 0.039, 0]).add(new THREE.CylinderGeometry(0.0042, 0.0007, 0.011, 6), [0.62, 0.42, 0.22], [0, 0.0055, 0]).add(new THREE.CylinderGeometry(0.0045, 0.0045, 0.006, 8), GOLD, [0, 0.069, 0]);

/** What the drone is flown with: two sticks, a screen, and its light. Held like the book. */
const remote = () => {
  const s = new Sculpt(), dark: RGB = [0.035, 0.04, 0.042];
  s.add(new THREE.CapsuleGeometry(0.03, 0.09, 8, 20).rotateZ(Math.PI / 2), [0.7, 0.71, 0.69], [0, -0.03, 0], [0, 0, 0], [1, 1, 0.42]).add(new THREE.BoxGeometry(0.118, 0.072, 0.006), dark, [0, 0.034, 0.008], [-0.16, 0, 0]).add(new THREE.BoxGeometry(0.108, 0.062, 0.001), [0.1, 0.26, 0.3], [0, 0.034, 0.0116], [-0.16, 0, 0]);
  for (const x of [-0.042, 0.042]) s.add(new THREE.CylinderGeometry(0.0115, 0.0125, 0.003, 20).rotateX(Math.PI / 2), dark, [x, -0.026, 0.0125]).add(new THREE.CylinderGeometry(0.0026, 0.0026, 0.011, 10).rotateX(Math.PI / 2), GOLD, [x, -0.026, 0.018]).add(new THREE.SphereGeometry(0.0052, 12, 8), dark, [x, -0.026, 0.024], [0, 0, 0], [1, 1, 0.6]);
  return s.add(new THREE.SphereGeometry(0.0036, 10, 8), [0.85, 0.08, 0.05], [0, -0.024, 0.013]).add(new THREE.CapsuleGeometry(0.0035, 0.045, 4, 10), dark, [-0.05, 0.03, -0.008]).add(new THREE.CapsuleGeometry(0.0035, 0.045, 4, 10), dark, [0.05, 0.03, -0.008]);
};
/** What somebody has in their hands. The remote is only ever seen by its owner. */
export type Held = Look | 'remote';
const made = new Map<Held | 'pencil', THREE.BufferGeometry>();
/** Never dispose of these: everybody holds the same ones. */
export function handheld(what: Held | 'pencil'): THREE.BufferGeometry { let g = made.get(what); if (!g) made.set(what, g = { scope, book, card, pencil, remote }[what]().geometry()); return g; }
