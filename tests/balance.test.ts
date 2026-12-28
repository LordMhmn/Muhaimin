import { afterEach, describe, expect, it } from 'vitest';
import { KNOBS, applyBalance, cleanValues, knobOf, knobText, valueOf } from '../shared/balance';
import { modelOf, statsOf } from '../shared/gear';
import { PAY, payFor, payNow } from '../shared/rewards';
import { newRound } from '../shared/round';
import { priceOf, clubItem } from '../shared/shop';
import { DAY, eventsAt, rulesFor, setTourBook } from '../shared/tour';
import { Accounts, type Account } from '../server/accounts';
import { Post } from '../server/mail';
import type { Store } from '../server/store';

const store = { lasting: false, load: async () => [], news: async () => [], put: () => undefined, remove: () => undefined, flush: async () => undefined } as unknown as Store<Account>;
afterEach(() => { applyBalance({}); setTourBook([]); });
describe('the numbers of the game', () => {
  it('are each there once, inside their own limits, and start as the game was made', () => {
    expect(new Set(KNOBS.map((k) => k.key)).size).toBe(KNOBS.length); expect(new Set(KNOBS.map((k) => k.page))).toEqual(new Set(['clubs', 'shop', 'earn', 'tour']));
    for (const k of KNOBS) { expect(k.base, k.key).toBeGreaterThanOrEqual(k.min); expect(k.base, k.key).toBeLessThanOrEqual(k.max); expect(valueOf(k.key)).toBe(k.base); expect(knobText(k.key)).not.toContain(':undefined'); } expect(payNow()).toEqual(PAY);
  });
  it('take only what exists and makes sense', () => {
    expect(cleanValues({ 'pay:finish:0': 1e9, 'tour:easy:tries': 0, 'tour:hard:skill': 1.3, nonsense: 5, 'pay:first:0': 'lots', 'pay:beat:0': NaN, 'pay:goals:1': PAY.goals[1] })).toEqual({ 'pay:finish:0': 10_000, 'tour:easy:tries': 1, 'tour:hard:skill': 1.5 });
  });
  it('reach clubs, prices and pay, and go back', () => {
    const id = KNOBS.find((k) => k.page === 'clubs' && !k.part.startsWith('owner'))!, price = KNOBS.find((k) => k.key === `price:${clubItem(id.part)}`) ?? KNOBS.find((k) => k.page === 'shop')!, r = { ...newRound(0, 'front'), done: true }, stat = id.key.split(':')[2] as 'distance';
    applyBalance({ [id.key]: id.base === 3 ? 4 : 3, 'pay:finish:0': 500, [price.key]: 15 }); expect(statsOf(modelOf(id.part)!)[stat]).toBe(id.base === 3 ? 4 : 3); expect(payFor(r, null)[0].coins).toBe(500); expect(payFor(r, null, PAY)[0].coins).toBe(PAY.finish[0]); expect(valueOf(price.key)).toBe(15); if (price.key.includes('club:')) expect(priceOf(clubItem(id.part))).toBe(15);
    applyBalance({}); expect(statsOf(modelOf(id.part)!)[stat]).toBe(id.base); expect(payNow()).toEqual(PAY);
  });
  it('are the owner\'s alone, kept with every change, and leave open tournaments as they are', async () => {
    let all = new Accounts(store, new Post(undefined)); await all.signUp('jon', 'jon', 'password1', 'jon'); await all.signUp('pat', 'pat', 'password1', 'pat'); const jon = all.find('jon')!, pat = all.find('pat')!; const had = [...all.byId.values()]; all = new Accounts(store, new Post(undefined), jon.id); for (const a of had) all.byId.set(a.id, a);
    expect(() => all.retune(pat, { 'pay:finish:0': 9000 })).toThrow('Nothing here'); expect(payNow()).toEqual(PAY);
    const now = eventsAt(Date.now()), next = eventsAt(Date.now() + DAY); expect(all.retune(jon, { 'tour:easy:fee': 20, 'pay:finish:0': 130 })).toContain('2 numbers'); expect(rulesFor(now[0]).fee).toBe(60); expect(rulesFor(next[0]).fee).toBe(20); expect(payNow().finish[0]).toBe(130);
    all.retune(jon, { 'pay:finish:0': 140 }); expect(jon.balance!.tours).toHaveLength(1); all.retune(jon, { 'tour:easy:fee': null }); expect(rulesFor(next[0]).fee).toBe(60); expect(jon.balance!.log.map((c) => c.what.length)).toEqual([2, 1, 1]); expect(jon.balance!.log[2].what[0]).toEqual({ key: 'tour:easy:fee', from: 20, to: knobOf('tour:easy:fee')!.base });
    applyBalance({}); setTourBook([]); all.weigh(); expect(payNow().finish[0]).toBe(140); expect(() => all.retune(jon, { 'pay:finish:0': 140 })).toThrow('Nothing was changed');
  });
});
