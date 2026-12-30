import { describe, expect, it } from 'vitest';
import { newRound, strokesTotal, toPar } from '../shared/round';
import { CARDS } from '../shared/course';
import { standings } from '../src/game/world/ScoreBoard';

const FIRST = 36, pars = CARDS.slice(FIRST, FIRST + 18).map((c) => c.par);
const card = (over: number[]) => { const round = newRound(0, 'pines'); over.forEach((o, i) => { round.scores[FIRST + i] = pars[i] + o; }); return round; };

describe('the scoreboards of Magnolia National', () => {
  const you = card([1, -1, 2, 0]), ben = card([-1, 0]), eve = card([]);
  const rows = standings([{ name: 'You', round: you }, { name: 'Watcher', round: null }, { name: 'Ben', round: ben }, { name: 'Eve', round: eve }], pars, FIRST);
  it('shows the strokes of the card, hole by hole', () => {
    const r = rows.find((r) => r.name === 'You')!; expect(r.holes).toEqual(you.scores.slice(FIRST, FIRST + 18)); expect(r.holes.reduce<number>((t, v) => t + (v ?? 0), 0)).toBe(strokesTotal(you));
  });
  it('has the same total as the card and the tracker', () => { for (const [n, r] of [['You', you], ['Ben', ben], ['Eve', eve]] as const) expect(rows.find((x) => x.name === n)!.toPar).toBe(toPar(r)); });
  it('puts the best on top and leaves out whoever only watches', () => { expect(rows.map((r) => r.name)).toEqual(['Ben', 'Eve', 'You']); });
});
