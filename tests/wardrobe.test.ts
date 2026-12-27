import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { STATIONS } from '../shared/game';
import { BOTTOMS, FACES, GLASSES, HAIRSTYLES, HATS, TOPS, randomGuest } from '../shared/wardrobe';
import { buildHead, tailOf } from '../src/game/head';
import { RADIO_RATE, compose } from '../src/game/sound/radio';
import { tailor } from '../src/game/tailor';

const BUILDS = { male: { thigh: 0.41, shin: 0.4, upper: 0.29, fore: 0.258, chest: 0.455, shoulder: 0.174, hip: 0.09, stand: 0.952 }, female: { thigh: 0.395, shin: 0.385, upper: 0.27, fore: 0.243, chest: 0.42, shoulder: 0.143, hip: 0.08, stand: 0.92 } };
const sound = (g: BufferGeometry) => { for (const v of g.attributes.position.array) if (!Number.isFinite(v)) return false; for (const v of g.attributes.normal.array) if (!Number.isFinite(v)) return false; return true; };
/** How far a garment reaches from the middle of the body between two heights, toward the front, back and sides, leaving the arms out. */
function reach(g: BufferGeometry, lo: number, hi: number): number[] { const p = g.attributes.position, out = [0, 0, 0]; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (y < lo || y > hi || Math.abs(z) > 0.2) continue; out[0] = Math.max(out[0], x); out[1] = Math.max(out[1], -x); out[2] = Math.max(out[2], Math.abs(z)); } return out; }

describe('wardrobe', () => {
  it('every top goes with every bottom: an untucked top lies outside the waist all round, a tucked one inside', () => {
    for (const figure of ['male', 'female'] as const) for (const [top] of TOPS) for (const [bottom] of BOTTOMS) {
      const { upper, lower } = tailor({ ...randomGuest(), figure, top, bottom }, BUILDS[figure]), what = `${figure} ${top} ${bottom}`; expect(sound(upper) && sound(lower), what).toBe(true);
      const loose = !['polo', 'longpolo'].includes(top) && bottom !== 'skirt', over = reach(loose ? upper : lower, loose ? 0.03 : 0.1, loose ? 0.1 : 0.122), inner = reach(loose ? lower : upper, loose ? 0.03 : 0.1, loose ? 0.1 : 0.122); for (let i = 0; i < 3; i++) expect(over[i], what).toBeGreaterThan(inner[i]);
      const w = upper.attributes.skinWeight; for (let i = 0; i < w.count; i += 7) expect(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i)).toBeCloseTo(1, 4); upper.dispose(); lower.dispose();
    }
  });
  it('every hairstyle goes under every hat', () => {
    // Under a hat nothing of the hair may stand above its crown.
    for (const figure of ['male', 'female'] as const) for (const [hairstyle] of HAIRSTYLES) for (const [hat] of HATS) { const o = { ...randomGuest(), figure, hairstyle, hat }, g = buildHead(o).geometry(); expect(sound(g), `${hairstyle} ${hat}`).toBe(true); g.computeBoundingBox(); if (!['none', 'visor'].includes(hat)) expect(g.boundingBox!.max.y, `${figure} ${hairstyle} ${hat}`).toBeLessThan(0.17); g.dispose(); tailOf(o)?.geometry().dispose(); }
    for (const [face] of FACES) for (const [glasses] of GLASSES) { const g = buildHead({ ...randomGuest(), face, glasses }).geometry(); expect(sound(g)).toBe(true); g.dispose(); }
  }, 20_000);
});
describe('cart radio', () => {
  it('every station is music: neither silent nor clipped, and it loops without a click', () => {
    for (const [id] of STATIONS) { const d = compose(id); let peak = 0, sum = 0; for (const v of d) { peak = Math.max(peak, Math.abs(v)); sum += v * v; } expect(d.length / RADIO_RATE, id).toBeGreaterThan(8); expect(peak, id).toBeLessThanOrEqual(1); expect(Math.sqrt(sum / d.length), id).toBeGreaterThan(0.03); expect(Math.abs(d[0] - d[d.length - 1]), id).toBeLessThan(0.15); }
  }, 20_000);
});
