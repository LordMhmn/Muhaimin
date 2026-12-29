import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { STATIONS } from '../shared/game';
import { BOTTOMS, FACES, GLASSES, HAIRSTYLES, HATS, SHOES, TOPS, dressed, garment, isSkirt, randomGuest } from '../shared/wardrobe';
import { buildHead } from '../src/game/head'; import { tailOf } from '../src/game/hair';
import { buildShoe } from '../src/game/shoes';
import { RADIO_RATE, compose } from '../src/game/sound/radio';
import { tailor } from '../src/game/tailor';

const BUILDS = { male: { thigh: 0.41, shin: 0.4, upper: 0.29, fore: 0.258, chest: 0.455, shoulder: 0.174, hip: 0.09, stand: 0.952 }, female: { thigh: 0.395, shin: 0.385, upper: 0.27, fore: 0.243, chest: 0.42, shoulder: 0.143, hip: 0.08, stand: 0.92 } };
const sound = (g: BufferGeometry) => { for (const v of g.attributes.position.array) if (!Number.isFinite(v)) return false; for (const v of g.attributes.normal.array) if (!Number.isFinite(v)) return false; return true; };
/** How far a garment reaches from the middle of the body between two heights, toward the front, back and sides, leaving the arms out. */
function reach(g: BufferGeometry, lo: number, hi: number): number[] { const p = g.attributes.position, out = [0, 0, 0]; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (y < lo || y > hi || Math.abs(z) > 0.2) continue; out[0] = Math.max(out[0], x); out[1] = Math.max(out[1], -x); out[2] = Math.max(out[2], Math.abs(z)); } return out; }

describe('wardrobe', () => {
  it('every top goes with every bottom: an untucked top lies outside the waist all round, a tucked one inside', () => {
    // A pattern changes nothing about the shape, so every printed thing is tried once and every cut with every other.
    for (const figure of ['male', 'female'] as const) for (const [top] of TOPS) for (const [bottom] of BOTTOMS) {
      if (top.includes('-') && bottom !== 'trousers' || bottom.includes('-') && top !== 'polo') continue;
      const { upper, lower } = tailor({ ...randomGuest(), figure, top, bottom }, BUILDS[figure]), what = `${figure} ${top} ${bottom}`; expect(sound(upper) && sound(lower), what).toBe(true);
      const loose = !['polo', 'longpolo'].includes(garment(top).cut) && !isSkirt(bottom), waist = figure === 'male' ? 0.072 : 0.082, lo = loose ? 0.02 : waist - 0.029, hi = waist - 0.005, over = reach(loose ? upper : lower, lo, hi), inner = reach(loose ? lower : upper, lo, hi); expect(Math.min(...inner), what).toBeGreaterThan(0.05);
      // Trousers and skirts sit on the hips, not up at the ribs.
      { lower.computeBoundingBox(); const b = BUILDS[figure], tall = b.stand + b.chest * 1.445 + 0.045 + 0.15; expect((b.stand + lower.boundingBox!.max.y) / tall, what).toBeLessThan(0.592); expect(lower.boundingBox!.max.y, what).toBeGreaterThan(waist - 0.01); }
      for (let i = 0; i < 3; i++) expect(over[i], what).toBeGreaterThan(inner[i]);
      const w = upper.attributes.skinWeight; for (let i = 0; i < w.count; i += 7) expect(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i)).toBeCloseTo(1, 4); upper.dispose(); lower.dispose();
    }
  }, 30_000);
  it('every shoe stands on the ground, keeps to one slim shape, and fits inside every trouser hem and round every sock', () => {
    for (const figure of ['male', 'female'] as const) {
      const b = BUILDS[figure], her = figure === 'female', w = her ? 0.9 : 1, cloth = Object.fromEntries((['skinny', 'trousers', 'baggy', 'shorts'] as const).map((bottom) => [bottom, tailor({ ...randomGuest(), figure, bottom, top: 'polo' }, b).lower.attributes.position]));
      let ankle = 1e9; { const p = cloth.shorts; for (let i = 0; i < p.count; i++) ankle = Math.min(ankle, p.getY(i)); ankle += 0.04; } // a sock ends 4 cm below the ankle
      for (const [shoes] of SHOES) {
        const g = buildShoe({ shoes, colour: [0.8, 0.8, 0.8], trim: [0.1, 0.1, 0.3], her }).geometry(), what = `${figure} ${shoes}`; expect(sound(g), what).toBe(true); g.computeBoundingBox(); const x = g.boundingBox!; expect(g.attributes.position.count / 3, what).toBeLessThan(16_000);
        expect(x.min.y, what).toBeGreaterThan(-0.096); expect(x.min.y, what).toBeLessThan(-0.088); expect(x.max.y, what).toBeLessThan(0.032); expect(x.max.x - x.min.x, what).toBeLessThan(0.3); expect(x.max.z, what).toBeLessThan(0.062 * w); expect(-x.min.z, what).toBeLessThan(0.062 * w);
        // The sock goes into the shoe and stays inside its sides.
        { const c = cloth.shorts, n = g.attributes.position; for (let i = 0; i < c.count; i += 3) { const y = c.getY(i) - ankle, x = c.getX(i), z = c.getZ(i) - b.hip; if (c.getZ(i) < 0 || y > -0.012 || y < -0.038 || Math.abs(x) > 0.02) continue; let side = 0; for (let j = 0; j < n.count; j++) if (Math.abs(n.getX(j) - x) < 0.008 && Math.abs(n.getY(j) - y) < 0.006 && n.getZ(j) * z > 0) side = Math.max(side, Math.abs(n.getZ(j))); if (side) expect(Math.abs(z), `${what} sock at ${x.toFixed(3)} ${y.toFixed(3)}`).toBeLessThan(side + 0.0005); } }
        // Round the ankle, whatever of the shoe is above the hem must be inside the cloth.
        const s = g.attributes.position; for (const bottom of ['skinny', 'trousers', 'baggy'] as const) { const p = cloth[bottom], hem: [number, number, number][] = []; for (let i = 0; i < p.count; i++) if (p.getZ(i) > 0 && p.getY(i) - ankle < 0.06 && Math.hypot(p.getX(i), p.getZ(i) - b.hip) > 0.038) hem.push([p.getX(i), p.getY(i) - ankle, p.getZ(i) - b.hip]); const low = Math.min(...hem.map((h) => h[1])); let worst = 0, at = '';
          for (let i = 0; i < s.count; i += 2) { const y = s.getY(i); if (y < low + 0.004) continue; const a = Math.atan2(s.getZ(i), s.getX(i)); if (Math.abs(a) < 0.9) continue; /* in front the hem rests on the instep */ const r = Math.hypot(s.getX(i), s.getZ(i)); let near = 0; for (const h of hem) if (Math.abs(h[1] - y) < 0.013 && Math.cos(Math.atan2(h[2], h[0]) - a) > 0.97) near = Math.max(near, Math.hypot(h[0], h[2])); if (near && r - near > worst) { worst = r - near; at = [s.getX(i), y, s.getZ(i)].map((v) => v.toFixed(3)).join(' '); } }
          expect(worst, `${what} under ${bottom}, hem ${low.toFixed(3)}, at ${at}`).toBeLessThan(0.002); } g.dispose();
      }
    }
    const old = dressed({ figure: 'male', shirt: '#123456' }); expect(old.shoes).toBe('derby'); expect(dressed({ shoes: 'clogs', shoeColour: 'red' }).shoes).toBe('derby');
  }, 30_000);
  it('every hairstyle goes under every hat', () => {
    // Under a hat nothing of the hair may stand above its crown.
    for (const figure of ['male', 'female'] as const) for (const [hairstyle] of HAIRSTYLES) for (const [hat] of HATS) { const o = { ...randomGuest(), figure, hairstyle, hat }, g = buildHead(o).geometry(); expect(sound(g), `${hairstyle} ${hat}`).toBe(true); g.computeBoundingBox(); if (!['none', 'visor'].includes(garment(hat, 'hat').cut)) expect(g.boundingBox!.max.y, `${figure} ${hairstyle} ${hat}`).toBeLessThan(0.17); g.dispose(); tailOf(o)?.geometry().dispose(); }
    for (const [face] of FACES) for (const [glasses] of GLASSES) { const g = buildHead({ ...randomGuest(), face, glasses }).geometry(); expect(sound(g)).toBe(true); g.dispose(); }
  }, 60_000);
});
describe('cart radio', () => {
  it('every station is music: neither silent nor clipped, and it loops without a click', () => {
    for (const [id] of STATIONS) { const d = compose(id); let peak = 0, sum = 0; for (const v of d) { peak = Math.max(peak, Math.abs(v)); sum += v * v; } expect(d.length / RADIO_RATE, id).toBeGreaterThan(8); expect(peak, id).toBeLessThanOrEqual(1); expect(Math.sqrt(sum / d.length), id).toBeGreaterThan(0.03); expect(Math.abs(d[0] - d[d.length - 1]), id).toBeLessThan(0.15); }
  }, 20_000);
});
