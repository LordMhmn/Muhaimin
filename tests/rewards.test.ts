import { describe, expect, it } from 'vitest';
import { CARDS, ROUTES } from '../shared/course';
import { newRound, type Round } from '../shared/round';
import { GOAL_PAY, advance, beats, dayOf, goalsOf, payFor, payForWin, today, type Deed } from '../shared/rewards';
import { Accounts, type Account } from '../server/accounts';
import { Post } from '../server/mail';
import type { Store } from '../server/store';

const played = (route: 'front' | 'back' | 'full', par: number): Round => { const r = newRound(0, route), { first, last } = ROUTES[route]; r.scores = CARDS.map((c, i) => (i < first || i > last ? null : c.par + (i === first ? par : 0))); r.done = true; r.hole = last; return r; };
const sum = (l: { coins: number }[]) => l.reduce((s, e) => s + e.coins, 0);
const store = { lasting: false, load: async () => [], news: async () => [], put: () => undefined, remove: () => undefined, flush: async () => undefined } as unknown as Store<Account>;

describe('what a round pays', () => {
  it('pays for finishing, for being under par, and for a new record under par', () => {
    expect(sum(payFor(played('front', 3), null))).toBe(100); expect(sum(payFor(played('full', 0), null))).toBe(250);
    expect(sum(payFor(played('back', -1), -2))).toBe(200); expect(sum(payFor(played('full', -1), -1))).toBe(450);
    expect(sum(payFor(played('front', -2), -1))).toBe(400); expect(sum(payFor(played('full', -3), 4))).toBe(800);
  });
  it('pays 100 or 150 for beating every computer golfer, and nothing for a tie', () => {
    expect(payForWin(played('back', 0)).coins).toBe(100); expect(payForWin(played('full', 0)).coins).toBe(150);
    expect(beats(played('front', 0), [played('front', 1), played('front', 2)])).toBe(true); expect(beats(played('front', 1), [played('front', 1)])).toBe(false); expect(beats(played('front', 1), [])).toBe(false);
  });
});
describe('goals of the day', () => {
  it('are three different ones, the same all day, and change overnight', () => {
    for (let k = 0; k < 400; k++) { const a = goalsOf(dayOf(k * 86_400_000 + 1.7e12)), b = goalsOf(dayOf((k + 1) * 86_400_000 + 1.7e12)); expect(new Set(a.map((g) => g.id.replace(/s$/, ''))).size).toBe(3); expect(a[0].id).not.toBe(b[0].id); }
  });
  it('count up, pay once, and start again the next day', () => {
    const shot: Deed = { t: 'shot', club: 'DR', metres: 230, tee: 4, on: 'fairway', sunk: null, regulation: false }, many: Deed[] = [shot, { t: 'hole', par: 4, score: 3 }, { t: 'nine', par: -1 }, { t: 'round', full: false, par: -1 }, { t: 'win' }];
    let d = today(null, 0), paid = 0; for (let i = 0; i < 60; i++) for (const m of many) { const n = advance(d, m); d = n.daily; paid += sum(n.paid); }
    expect(paid).toBeLessThanOrEqual(GOAL_PAY[0] + GOAL_PAY[1] + GOAL_PAY[2]); expect(paid).toBeGreaterThanOrEqual(GOAL_PAY[0]); expect(today(d, 86_400_000).done).toEqual([0, 0, 0]); expect(today(d, 1000)).toBe(d);
  });
});
describe('the account', () => {
  it('adds coins up and remembers the best', async () => {
    const all = new Accounts(store, new Post(undefined)); await all.signUp('1', 'sam', 'password1', 'Sam'); const id = all.find('sam')!.id;
    const go = (par: number) => all.did(id, [], (b) => payFor(played('front', par), b[0]), { eighteen: false, par })!;
    expect(go(2).coins).toBe(100); expect(go(-1).coins).toBe(500); expect(go(-1).coins).toBe(700); expect(go(-2).coins).toBe(1100); expect(all.find('sam')!.bests).toEqual([-2, null]);
    expect(all.did('nobody', [{ t: 'win' }])).toBeNull();
  });
});
