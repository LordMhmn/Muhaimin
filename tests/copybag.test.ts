import { describe, expect, it } from 'vitest';
import { BAGS_MAX, bagged, cleanBags, copied, packed, plainKit, sameBag, unpacked } from '../shared/copybag';
import { MODELS, OWNER_MODELS } from '../shared/gear';
import { SHELF, clubItem, itemId, itemOf, priceOf } from '../shared/shop';
import { botGear } from '../shared/bot';
const driver = MODELS.find((m) => m.kind === 'driver')!, putter = MODELS.find((m) => m.kind === 'putter')!, secret = OWNER_MODELS.find((m) => m.kind === 'driver')!, [style] = SHELF.bag.styles[0], bag = itemId('bag', style, SHELF.bag.colours[0]);
describe('copying a bag', () => {
  it('says what is owned, what the shop has and what it has not', () => {
    const l = bagged({ kit: { driver: secret.id, putter: putter.id }, stuff: { bag } }, [clubItem(putter.id)]);
    expect(l.map((b) => [b.id, b.state])).toEqual([[clubItem(secret.id), 'gone'], [clubItem(putter.id), 'yours'], [bag, 'sale']]); expect(l[2].price).toBe(priceOf(bag));
  });
  it('sells panels only together with their bag', () => {
    const panel = itemId('panel', style, SHELF.panel.colours[1]); expect(itemOf(panel)).not.toBeNull();
    expect(bagged({ kit: {}, stuff: { bag, panel } }, []).map((b) => b.state)).toEqual(['sale', 'sale']); expect(bagged({ kit: {}, stuff: { panel } }, [])[0].state).toBe('gone');
  });
  it('takes over what is owned and keeps the rest as it was', () => {
    const mine = { kit: { driver: driver.id, putter: putter.id }, stuff: {} }, of = { kit: { driver: secret.id }, stuff: { bag } };
    expect(copied(mine, of, [clubItem(driver.id), clubItem(putter.id)])).toEqual({ kit: { driver: driver.id }, stuff: {} }); expect(copied(mine, of, [clubItem(driver.id), bag]).stuff.bag).toBe(bag);
  });
  it('never hands out the trick putter, and works for every computer golfer', () => {
    expect(plainKit({ magnet: true, driver: driver.id })).toEqual({ driver: driver.id }); expect(copied({ kit: { magnet: true } }, { kit: {} }, []).kit).toEqual({ magnet: true });
    for (let s = 1; s < 400; s++) { const g = botGear(s * 7919), l = bagged(g, []); expect(l.every((b) => b.state !== 'gone')).toBe(true); expect(copied({ kit: {} }, g, l.map((b) => b.id)).kit).toEqual(g.kit); }
  });
  it('puts a whole bag away and takes it out again', () => {
    const items = [clubItem(driver.id), clubItem(putter.id), bag], a = { kit: { driver: driver.id, carry: ['DR', '7I', 'PT'] as never }, stuff: { bag, paint: 'x' } }, b = { kit: { putter: putter.id }, stuff: {} }, saved = { name: 'Match day', ...packed(a) };
    expect(saved.stuff).toEqual({ bag }); const back = unpacked({ kit: b.kit, stuff: { seat: 'mine' } }, saved, items); expect(sameBag(back, a)).toBe(true); expect(back.kit.putter).toBeUndefined(); expect(back.stuff.seat).toBe('mine'); expect(sameBag(a, b)).toBe(false);
    expect(unpacked(b, { name: '', kit: { magnet: true }, stuff: {} }, items).kit.magnet).toBeUndefined(); expect(unpacked(b, saved, []).kit.driver).toBeUndefined();
  });
  it('trusts nothing a browser sends', () => {
    expect(cleanBags('no')).toEqual([]); expect(cleanBags(Array(40).fill({})).length).toBe(BAGS_MAX); expect(cleanBags([null, { name: ' <b>Hi  </b> ', kit: { driver: 'nope' }, stuff: { bag: 'no', paint: 'x' } }])).toEqual([{ name: 'bHi /b', kit: {}, stuff: {} }]);
  });
});
