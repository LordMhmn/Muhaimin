import { describe, expect, it } from 'vitest';
import { advance, goalsOf, today, type Deed } from '../shared/rewards';

const deeds: Deed[] = [{ t: 'shot', club: '7I', metres: 213, tee: 4, on: 'fairway', sunk: null, regulation: true }, { t: 'shot', club: 'PT', metres: 4, tee: null, on: 'green', sunk: 4, regulation: false }, { t: 'hole', par: 4, score: 3, no: 7 }, { t: 'nine', par: -1 }, { t: 'win' }];
describe('a goal that is reached', () => {
  it('says which goal it was and what was done, for every goal there is', async () => {
    (globalThis as Record<string, unknown>).localStorage ??= { getItem: () => null, setItem: () => undefined }; (globalThis as Record<string, unknown>).matchMedia ??= () => ({ matches: false, addEventListener: () => undefined }); const { didText } = await import('../src/ui/Goals'), seen = new Set<string>();
    for (let k = 0; k < 200; k++) { let d = today(null, k * 86_400_000 + 1.7e12); for (let i = 0; i < 30; i++) for (const deed of deeds) { const n = advance(d, deed); d = n.daily; for (const e of n.paid) { expect(goalsOf(d.day)[e.goal!.level].text).toBe(e.goal!.text); expect(e.goal!.did).toBe(deed); const say = didText(e.goal!, e.goal!.text); expect(say).not.toMatch(/undefined|NaN|\{/); expect(say.length).toBeGreaterThan(8); seen.add(`${e.goal!.text} | ${say}`); } } }
    if (process.env.SHOW) console.log([...seen].join('\n')); expect(seen.size).toBeGreaterThanOrEqual(17);
  });
});
