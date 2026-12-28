import { afterEach, describe, expect, it, vi } from 'vitest';
import { GOLFERS_MAX, botPerson, cleanGolfers } from '../shared/bot';
import { BOTS_MAX, PLAYERS_MAX, cleanRules } from '../shared/game';
import type { Profile, ServerMessage } from '../shared/protocol';
import { randomGuest } from '../shared/wardrobe';
import { Room, dispatch } from '../server/room';

const sock = () => { const log: ServerMessage[] = []; return { log, readyState: 1, OPEN: 1, close: () => undefined, send: (t: string) => { log.push(JSON.parse(t)); } }; };
const profile = (name: string): Profile => ({ name, hand: 'right', cartColour: 'white', outfit: randomGuest() });
const open = (bots: number[], more = {}) => new Room('SHOW', false, 'course', () => undefined, { finished: () => null, tally: () => undefined, did: () => null }, false, cleanRules({ bots, ...more }, PLAYERS_MAX));
afterEach(() => vi.useRealTimers());

describe('a game with nobody but computer golfers', () => {
  it('four may play when whoever opens it only watches, three otherwise', () => {
    expect(cleanRules({ bots: [1, 2, 3, 4, 5] }).bots).toHaveLength(BOTS_MAX); expect(cleanRules({ bots: [1, 2, 3, 4, 5] }, PLAYERS_MAX).bots).toHaveLength(4);
    const r = open([1, 2, 3, 4]), w = r.join(sock(), profile('Wes'), null, true); expect(w.state.watcher).toBe(true); expect([...r.members.values()].filter((m) => m.state.round)).toHaveLength(4);
    expect([...r.members.values()].filter((m) => m.state.bot).map((m) => m.state.seed)).toEqual([1, 2, 3, 4]); r.flight!.close();
  });
  for (const [name, rules] of [['stroke play', {}], ['match play in turn', { format: 'match', order: 'turns' }], ['a scramble', { format: 'scramble' }]] as const) it(`they play all of ${name} by themselves, together, and go round again when asked`, () => {
    vi.useFakeTimers(); const r = open([11, 12, 13, 14], rules), s = sock(), w = r.join(s, profile('Wes'), null, true), bots = () => [...r.members.values()].filter((m) => m.state.bot), holes = () => bots().filter((m) => !m.state.round!.done).map((m) => m.state.round!.hole);
    r.round(w, 'again'); expect(bots().every((m) => m.state.round!.hole === 0)).toBe(true);
    let apart = 0; for (let t = 0; t < 5400 && bots().some((m) => !m.state.round!.done); t += 2) { vi.advanceTimersByTime(2000); const h = holes(); if (h.length) apart = Math.max(apart, Math.max(...h) - Math.min(...h)); }
    expect(bots().every((m) => m.state.round!.done)).toBe(true); expect(apart).toBeLessThanOrEqual(1);
    dispatch(r, w, { t: 'round', do: 'again' }); expect(bots().every((m) => m.state.round!.hole === 0 && !m.state.round!.done)).toBe(true); r.flight!.close();
  }, 60_000);
  it('someone who joins part way starts on the hole they are playing', () => {
    vi.useFakeTimers(); const r = open([21, 22]), w = r.join(sock(), profile('Wes'), null, true); for (let i = 0; i < 900 && r.flight!.state.hole < 2; i++) vi.advanceTimersByTime(2000);
    expect(r.flight!.state.hole).toBe(2); r.enter(w); expect(w.state.watcher).toBe(false); expect(w.state.round!.hole).toBe(2); r.flight!.close();
  }, 30_000);
});
describe('saved computer golfers', () => {
  it('a number always stands for the same person, or saved golfers would change', () => { expect([1, 77, 123456789].map((s) => { const b = botPerson(s); return [b.name, b.handicap, b.outfit.figure, b.outfit.shirt]; })).toMatchInlineSnapshot(`
    [
      [
        "Arif",
        14.5,
        "male",
        "#1b2850",
      ],
      [
        "Sofia",
        5.3,
        "female",
        "#17171a",
      ],
      [
        "Farah",
        8.9,
        "female",
        "#d9583b",
      ],
    ]
  `); });
  it('only real numbers are kept, once each and not too many', () => { expect(cleanGolfers([3, 3, -1, 'x', 1.5, 9])).toEqual([3, 9]); expect(cleanGolfers('no')).toEqual([]); expect(cleanGolfers(Array.from({ length: 99 }, (_, i) => i))).toHaveLength(GOLFERS_MAX); });
});
