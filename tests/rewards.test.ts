import { describe, expect, it } from 'vitest';
import { CARDS, ROUTES } from '../shared/course';
import { newRound, type Round } from '../shared/round';
import { brandOf, KINDS, MODELS } from '../shared/gear';
import { cleanRules } from '../shared/game';
import { randomGuest } from '../shared/wardrobe';
import { SHELF, clubItem, itemId, priceOf, type Slot } from '../shared/shop';
import { Room } from '../server/room';
import { PAY, advance, beats, dayOf, goalsOf, payFor, payForWin, today, type Deed } from '../shared/rewards';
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
    expect(paid).toBeLessThanOrEqual(PAY.goals[0] + PAY.goals[1] + PAY.goals[2]); expect(paid).toBeGreaterThanOrEqual(PAY.goals[0]); expect(today(d, 86_400_000).done).toEqual([0, 0, 0]); expect(today(d, 1000)).toBe(d);
  });
});
describe('the account', () => {
  it('adds coins up and remembers the best', async () => {
    const all = new Accounts(store, new Post(undefined)); await all.signUp('1', 'sam', 'password1', 'Sam'); const id = all.find('sam')!.id;
    const go = (par: number) => all.did(id, [], (b) => payFor(played('front', par), b[0]), { eighteen: false, par })!;
    expect(go(2).items.map((e) => e.what)).toEqual(['Finished nine holes', 'First round of the day']); expect(all.find('sam')!.coins).toBe(250); expect(go(-1).coins).toBe(650); expect(go(-1).coins).toBe(850); expect(go(-2).coins).toBe(1250); expect(all.find('sam')!.bests).toEqual([-2, null]);
    expect(all.did('nobody', [{ t: 'win' }])).toBeNull();
  });
});

describe('what coins buy', () => {
  const casual = PAY.finish[0] + PAY.first + PAY.goals[0] + 50, outfit = ['hat:cap', 'top:polo', 'bottom:trousers', 'shoes:saddle'].reduce((s, k) => { const slot = k.split(':')[0] as Slot; return s + priceOf(`${k}:${SHELF[slot].colours[0].toLowerCase()}`); }, 0);
  it('an outfit in a casual day, and about half of one for a good round', () => { expect(outfit).toBeGreaterThan(casual * 0.8); expect(outfit).toBeLessThanOrEqual(casual); expect(PAY.finish[0] + PAY.under[0] + PAY.beat[0]).toBeGreaterThanOrEqual(outfit / 2); });
  it('a full bag from hours of golf in one day, or a couple of days of playing casually', () => {
    // As measured: after entry fees, a member seven over par makes about 900 in two nines and a tournament, and 1,800 playing on through the day; one two over makes 1,200 and 3,000.
    const full = (tier: string) => KINDS.reduce((s, [k]) => s + priceOf(clubItem(MODELS.find((m) => m.kind === k && brandOf(m.brand).tier === tier)!.id)), 0); expect(full('value')).toBeGreaterThan(1800); expect(full('value')).toBeLessThan(2 * 1300); expect(full('tour')).toBe(3000); expect(full('premium')).toBeGreaterThan(3600);
    const oneRound = PAY.finish[1] + PAY.under[1] + PAY.beat[1] + PAY.first + PAY.goals.reduce((a, b) => a + b, 0); expect(oneRound).toBeLessThan(full('value') / 2);
  });
  it('everything on sale has a price', () => { for (const [slot, { styles, colours }] of Object.entries(SHELF)) for (const [s] of styles) for (const c of colours) if (slot !== 'shell') expect(priceOf(itemId(slot as Slot, s, c)), `${slot} ${s}`).toBeGreaterThan(0); });
});
describe('a round between members', () => {
  const finish = (scores: number[]) => {
    const got: string[][] = scores.map(() => []), r = new Room('DUEL', true, 'course', () => undefined, { finished: () => null, tally: () => undefined, did: (id: string, _d: Deed[], pay?: (b: [null, null]) => { what: string; coins: number }[]) => { if (pay) got[+id].push(...pay([null, null]).map((e) => e.what)); return null; } } as never, false, cleanRules({}));
    const ms = scores.map((_, i) => r.join({ readyState: 1, OPEN: 1, close: () => undefined, send: () => undefined } as never, { name: `P${i}`, hand: 'right', cartColour: 'white', outfit: randomGuest() }, { id: String(i), index: null, card: null } as never));
    for (const m of ms) m.state.round = { ...played('front', 0), done: false }; ms.forEach((m, i) => { m.state.round = played('front', scores[i]); r.reward(m, null, []); }); r.flight?.close(); return got.map((g) => g.filter((w) => /^Won/.test(w)).length);
  };
  it('pays whoever wins it once, when the last is in, and nobody for a tie', () => { expect(finish([2, 5])).toEqual([1, 0]); expect(finish([5, 2])).toEqual([0, 1]); expect(finish([3, 3])).toEqual([0, 0]); expect(finish([4, 1, 6])).toEqual([0, 1, 0]); expect(finish([2])).toEqual([0]); });
});
