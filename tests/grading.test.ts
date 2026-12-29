import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GRADING, gradeFor, setLight, type Place } from '../src/game/world/Light';

const read = () => ({ mix: [...GRADING.uMix.value.elements], shade: GRADING.uShade.value.toArray(), shine: GRADING.uShine.value.toArray() });
describe('the colour grade of each course', () => {
  it('differs from course to course, and leaves grey and white as they are', () => {
    const seen = new Set<string>(); setLight('day');
    for (const p of [null, 0, 1, 2] as (Place | null)[]) { gradeFor(p); const g = read(); seen.add(JSON.stringify(g)); for (let r = 0; r < 3; r++) expect(g.mix[r] + g.mix[r + 3] + g.mix[r + 6]).toBeCloseTo(1); }
    expect(seen.size).toBe(4);
  });
  it('says what it was, so that a picture for the shop can put it back', () => { gradeFor(2); const g = read(); expect(gradeFor(null)).toBe(2); gradeFor(2); expect(read()).toEqual(g); gradeFor(null); });
  it('reaches every shader of our own that asks for it, which would be black without', () => {
    for (const d of ['src/game', 'src/game/world']) for (const f of readdirSync(d)) { if (!f.endsWith('.ts')) continue; const s = readFileSync(`${d}/${f}`, 'utf8'); if (s.includes('#include <tonemapping_fragment>')) expect(s.includes('...GRADING') || s.includes(', GRADING)'), f).toBe(true); }
  });
});
