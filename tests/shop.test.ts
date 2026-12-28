import { botCard } from '../shared/golfer';
import { Social } from '../server/social';
import { botGear } from '../shared/bot';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Accounts, type Account } from '../server/accounts';
import { cleanProfile } from '../server/clean';
import { Post } from '../server/mail';
import { forPage, oldPages } from '../server/room';
import { openStore } from '../server/store';
import { CLUBS, getClub } from '../shared/clubs';
import { BAG_MAX, BRANDS, HOUSE, KINDS, MODELS, OWNER_MODELS, USUAL, carried, cleanKit, modelOf, statsOf, weighed } from '../shared/gear';
import { applyBalance } from '../shared/balance';
import { allowedKit, ALL_ITEMS, EVERYTHING, allowed, allowedStuff, cleanStuff, clubItem, itemId, itemOf, owns, priceOf, putOn, wearing } from '../shared/shop';
import { evaluateSwing, distanceOf, pureSwing } from '../shared/swing';
import { ballOf, isPrinted, paintOf } from '../shared/stuff';
import { dressed, starter } from '../shared/wardrobe';

const DRIVER = clubItem('tight-driver-tour'), CAP = ALL_ITEMS.find((i) => i.startsWith('hat:cap:'))!;
async function club() {
  const make = (owner?: string) => new Accounts(openStore<Account>(undefined, join(mkdtempSync(join(tmpdir(), 'shop-')), 'a.json')), new Post(undefined), owner);
  const first = make(); await first.signUp('1', 'boss', 'correct horse', 'Boss'); await first.signUp('2', 'guest', 'correct horse', 'Pat'); const boss = first.find('boss')!, pat = first.find('guest')!; (first as unknown as { owner: string }).owner = boss.id; return { shop: first, boss, pat };
}

describe('the shop', () => {
  it('has a price for everything, and only what is on the shelves', () => {
    expect(new Set(ALL_ITEMS).size).toBe(ALL_ITEMS.length); for (const id of ALL_ITEMS) { const i = itemOf(id)!; expect(i.id).toBe(id); expect(Number.isInteger(i.price) && i.price > 0, id).toBe(true); expect(id.length).toBeLessThanOrEqual(60); }
    for (const bad of [null, 7, '', 'club:', 'club:nobody', 'hat:cap', 'hat:cap:#123456', 'hat:none:#ffffff', '__proto__:a:b', 'constructor', `${CAP} `, CAP.toUpperCase(), EVERYTHING]) expect(itemOf(bad), String(bad)).toBeNull();
  });
  it('sells two models of every kind from every brand', () => { for (const b of BRANDS) for (const [k] of KINDS) expect(MODELS.filter((m) => m.brand === b.id && m.kind === k)).toHaveLength(2); });
  it('takes the shop\'s own price, once, and never more than there is', async () => {
    const { shop, pat } = await club(); expect(shop.belongings(pat)).toEqual([]); expect(() => shop.buy(pat, CAP)).toThrow(/more than you have/); expect(pat.coins ?? 0).toBe(0);
    pat.coins = priceOf(CAP) + 5; shop.buy(pat, CAP); expect(pat.coins).toBe(5); expect(pat.items).toEqual([CAP]); expect(() => shop.buy(pat, CAP)).toThrow(/already/); expect(() => shop.buy(pat, 'hat:cap:#123456')).toThrow(); expect(pat.coins).toBe(5);
  });
  it('sells each part of a bag by itself, once the bag is theirs', async () => {
    const { shop, pat } = await club(), bag = 'bag:malbun-staff:#17191d', blue = 'bag:malbun-staff:#1f3a63', part = 'trim:malbun-staff:#ff8a2a'; pat.coins = 5000; expect(() => shop.buy(pat, part)).toThrow('Buy the bag first'); expect(pat.coins).toBe(5000);
    shop.buy(pat, bag); expect(pat.coins).toBe(5000 - priceOf(bag)); shop.buy(pat, part); shop.buy(pat, blue); expect(pat.coins).toBe(5000 - priceOf(bag) - 2 * priceOf(part)); expect(priceOf(part)).toBeLessThan(priceOf(bag) / 5);
    expect(allowedStuff(cleanStuff({ bag: blue, trim: part, panel: 'panel:malbun-staff:#ff8a2a', headdriver: 'headwood:tiger:#1f3a63' }), pat.items!)).toEqual({ bag: blue, trim: part }); expect(itemOf('bag:tailor-staff:#7c2230')).not.toBeNull();
  });
  it('lets nobody wear, swing or fit what they do not own', () => {
    const on = { ...starter('male'), ...putOn('hat', 'cap', CAP.split(':')[2]) }; expect(allowed(on, []).hat).toBe('none'); expect(allowed(on, [CAP]).hat).toBe('cap'); expect(allowed(on, [EVERYTHING]).hat).toBe('cap'); const other = ALL_ITEMS.filter((i) => i.startsWith('hat:cap:'))[1]; expect(allowed(on, [other]).hat).toBe('none');
    const p = cleanProfile({ outfit: on, kit: { driver: 'tight-driver-tour', putter: 'nobody', iron: 'tight-driver-tour' }, stuff: { paint: ALL_ITEMS.find((i) => i.startsWith('paint:')), ball: CAP } }, [DRIVER]); expect(p.kit).toEqual({ driver: 'tight-driver-tour' }); expect(p.stuff ?? {}).toEqual({});
    expect(cleanKit({ iron: 'tight-driver-tour' })).toEqual({}); expect(cleanStuff({ ball: CAP })).toEqual({}); expect(allowedStuff({ ball: ALL_ITEMS.find((i) => i.startsWith('ball:'))! }, [])).toEqual({});
  });
  it('lets the ball under a print have any colour, free with the ball', () => {
    const stars = 'ball:stars:#ff5148', shell = 'shell:shell:#1f3a63', all = cleanStuff({ ball: stars, shell }); expect(all).toEqual({ ball: stars, shell }); expect(allowedStuff(all, [stars])).toEqual(all); expect(owns([], shell)).toBe(true); expect(owns([], 'shell:shell:#123456')).toBe(false); expect(priceOf(shell)).toBe(0);
    expect(ballOf(all)).toBe(`${stars}:#1f3a63`); expect(ballOf({ ball: stars })).toBe(stars); expect(ballOf({ ball: 'ball:ball:#ff8a2a', shell })).toBe('ball:ball:#ff8a2a'); expect(ballOf({ shell })).toBeUndefined(); expect(isPrinted(stars)).toBe(true); expect(wearing(starter('male'), {}, all)).toEqual([stars]); expect(ALL_ITEMS.some((i) => i.startsWith('shell:'))).toBe(false);
  });
  it('dresses beginners in white shirt, black trousers and white shoes, and calls it theirs', () => { for (const f of ['male', 'female'] as const) { const o = starter(f); expect(wearing(o)).toEqual([]); expect(o).toMatchObject({ top: 'tee', bottom: 'trousers', shoes: 'derby', hat: 'none', glasses: 'none', glove: 'none' }); } });
  it('leaves members what they were wearing before there was a shop', async () => {
    const { shop, pat } = await club(), outfit = { ...starter('male'), ...putOn('hat', 'cap', CAP.split(':')[2]) }; pat.look = { hand: 'right', outfit, cartColour: 'navy' }; delete pat.items; const had = shop.belongings(pat); expect(had).toContain(CAP); expect(had.some((i) => i.startsWith('paint:'))).toBe(true); expect(had).toHaveLength(2);
  });
});
describe('the owner of the game', () => {
  it('is one account, and nobody else can give', async () => {
    const { shop, boss, pat } = await club(); expect(shop.isOwner(boss)).toBe(true); expect(shop.isOwner(pat)).toBe(false); expect(shop.isOwner(null)).toBe(false); expect(() => shop.hand(pat, pat, 500, [], [], '')).toThrow('Nothing here'); expect(pat.coins ?? 0).toBe(0);
    const none = new Accounts(shop.store, shop.post); expect(none.isOwner(boss)).toBe(false);
  });
  it('gives and takes coins and items, with a note and a record', async () => {
    const { shop, boss, pat } = await club(); shop.hand(boss, pat, 500, [DRIVER, 'rubbish', itemId('top', 'tee', starter('male').shirt)], [], 'Well played'); expect(pat.coins).toBe(500); expect(pat.items).toEqual([DRIVER]); expect(pat.gifts).toMatchObject([{ coins: 500, items: [DRIVER], note: 'Well played' }]);
    pat.look = { hand: 'right', outfit: starter('male'), cartColour: 'white', kit: { driver: 'tight-driver-tour' } }; shop.hand(boss, pat, -9000, [], [DRIVER], ''); expect(pat.coins).toBe(0); expect(pat.items).toEqual([]); expect(pat.look.kit).toEqual({}); expect(pat.gifts).toHaveLength(1);
    shop.hand(boss, pat, 0, [EVERYTHING], [], ''); expect(ALL_ITEMS.every((i) => owns(pat.items!, i))).toBe(true); expect(boss.handed!.map((l) => l.taken)).toEqual([false, true, false]);
    for (const bad of [1.5, 'lots', 1e9, Infinity]) expect(() => shop.hand(boss, pat, bad, [], [], '')).toThrow(); expect(() => shop.hand(boss, pat, 0, [], [], '')).toThrow();
  });
});
describe('computer golfers', () => { it('carry real things, the same ones every time', () => { for (let s = 1; s < 300; s++) { const g = botGear(s * 7919); expect(botGear(s * 7919)).toEqual(g); expect(cleanKit(g.kit)).toEqual(g.kit); expect(cleanStuff(g.stuff)).toEqual(g.stuff); } }); });
describe('clubs', () => {
  it('are better than the starter set at everything, and no two brands are good at the same things', () => {
    for (const m of [...MODELS, ...OWNER_MODELS]) for (const v of Object.values(m.stats)) { expect(v, m.id).toBeGreaterThan(HOUSE); expect(v, m.id).toBeLessThanOrEqual(10); }
    for (const [k] of KINDS) for (const cut of ['max', 'tour']) { const l = MODELS.filter((m) => m.kind === k && m.cut === cut).map((m) => JSON.stringify(m.stats)); expect(new Set(l).size, `${k} ${cut}`).toBe(l.length); }
    const sum = (t: string) => { const l = MODELS.filter((m) => BRANDS.find((b) => b.id === m.brand)!.tier === t); return l.reduce((a, m) => a + Object.values(m.stats).reduce((x, y) => x + y, 0), 0) / l.length; }; expect(sum('value')).toBeLessThan(sum('tour')); expect(sum('tour')).toBeLessThan(sum('premium')); expect(MODELS).toHaveLength(144);
    for (const c of CLUBS) if (c.kind !== 'putter') for (const m of MODELS.filter((x) => x.kind === c.kind)) expect(distanceOf(c.id, { [c.kind]: m.id }), `${m.id} ${c.id}`).toBeGreaterThan(distanceOf(c.id));
  });
  it('change a shot by a little', () => {
    for (const c of CLUBS) { if (c.kind === 'putter') continue; for (const m of MODELS.filter((x) => x.kind === c.kind)) expect(Math.abs(distanceOf(c.id, { [c.kind]: m.id }) / distanceOf(c.id) - 1), `${m.id} ${c.id}`).toBeLessThan(0.08); }
    const pure = pureSwing(); expect(evaluateSwing(pure, 'DR', 'right', 0, 1, { driver: 'nobody' })).toEqual(evaluateSwing(pure, 'DR', 'right', 0)); expect(getClub('4H').kind).toBe('hybrid'); expect(CLUBS).toHaveLength(18);
  });
  it('are named so that older pages understand', () => { const was = {} as never, now = {} as never; oldPages.add(was); expect(forPage(was, '{"club":"LW"}')).toBe('{"club":"SW"}'); expect(forPage(now, '{"club":"LW"}')).toBe('{"club":"LW"}'); });
  it('number fourteen at most, a putter always among them', () => {
    expect(USUAL).toHaveLength(BAG_MAX); expect(carried(undefined)).toEqual(USUAL); const all = CLUBS.map((c) => c.id); expect(cleanKit({ carry: all }).carry).toBeUndefined(); expect(cleanKit({ carry: ['DR'] }).carry).toBeUndefined();
    const mine = cleanKit({ carry: ['DR', '7W', '3H', '7I', 'LW', 'nothing', 'LW'] }).carry; expect(mine).toEqual(['DR', '7W', '3H', '7I', 'LW', 'PT']); expect(allowedKit({ driver: 'tight-driver-tour', carry: mine }, [])).toEqual({ carry: mine });
  });
  it('keep the numbers a round was started with, whatever the owner changes meanwhile', () => {
    const kit = { driver: 'tight-driver-tour' }, before = weighed(kit); expect(before).toEqual(kit); applyBalance({ 'stat:tight-driver-tour:distance': 10, 'stat:tight-driver-tour:spin': 99, nonsense: 4 });
    const after = weighed(kit); expect(after.tune!.driver).toMatchObject({ distance: 10, spin: 10 }); expect(weighed(kit, before)).toEqual(kit); expect(distanceOf('DR', after)).toBeGreaterThan(distanceOf('DR', kit)); expect(cleanKit(after)).toEqual(kit); applyBalance({}); expect(weighed(kit, after)).toEqual(after); expect(weighed(kit)).toEqual(kit);
  });
  it('of the owner are nobody else\'s, and only the owner can change numbers', async () => {
    const { shop, boss, pat } = await club(), id = 'club:owner-driver'; expect(owns([EVERYTHING], id)).toBe(false); expect(ALL_ITEMS).not.toContain(id); expect(() => shop.buy(boss, id)).toThrow(); pat.coins = 9999; expect(() => shop.buy(pat, id)).toThrow(); expect(() => shop.hand(boss, pat, 0, [id], [], '')).toThrow();
    expect(cleanProfile({ kit: { driver: 'owner-driver' } }, shop.things(pat)).kit).toEqual({}); expect(cleanProfile({ kit: { driver: 'owner-driver' } }, shop.things(boss)).kit).toEqual({ driver: 'owner-driver' });
    expect(() => shop.retune(pat, { 'price:hat:cap': 1 })).toThrow('Nothing here'); shop.retune(boss, { 'price:hat:cap': 200, 'stat:owner-driver:distance': 15 }); expect(priceOf(CAP)).toBe(200); expect(statsOf(modelOf('owner-driver')!).distance).toBe(15); expect(boss.balance!.log[0].what).toHaveLength(2);
    shop.retune(boss, { 'price:hat:cap': null, 'stat:owner-driver:distance': null }); expect(priceOf(CAP)).toBe(60); expect(shop.numbers()).toEqual({}); expect(() => shop.retune(boss, {})).toThrow('Nothing was changed');
  });
});
describe('profiles', () => {
  it('of computer golfers are always the same and fit their handicap', () => {
    const cards = Array.from({ length: 200 }, (_, i) => botCard(i * 7919 + 1)); expect(botCard(1)).toEqual(cards[0]);
    for (const c of cards) { expect(c.figures.spread.reduce((a, b) => a + b, 0)).toBe(c.figures.nines * 9); expect(c.figures.bests[1]!).toBeGreaterThanOrEqual(c.figures.bests[0]! * 2); expect(Math.abs(c.figures.average! - c.index! / 2), c.name).toBeLessThan(4.5); expect(c.figures.longest).toBeGreaterThan(180); }
  });
  it('show golf and nothing private', async () => {
    const { shop, boss, pat } = await club(), social = new Social(shop, new Map()); pat.email = 'pat@example.com'; shop.finished(pat.id, [4, 4, 3, 5, 4, 4, 3, 4, 5], [], 'front'); const seen = JSON.stringify(social.card(null, pat));
    for (const secret of ['pat@example.com', pat.id, pat.username === pat.name ? '"username":"' : pat.username, 'coins', 'sessions']) expect(seen).not.toContain(secret); expect(social.card(null, pat).figures.nines).toBe(1); expect(social.card(pat, pat).tie).toBe('you'); expect(social.card(boss, pat).username).toBe(pat.username);
    const n = shop.cardOf(pat.id); expect(n).not.toContain(pat.id); expect(new Accounts(shop.store, shop.post).byCard(n)).toBeUndefined(); expect(shop.byCard(n)).toBe(pat); expect(shop.byCard('nobody')).toBeUndefined();
  });
});

describe('second colours, putter covers and painted clubs', () => {
  it('keeps a second colour only if it is one, and takes it off with the garment', () => {
    const o = dressed({ ...starter('male'), shirtTrim: '#A3262A', capTrim: 'red', trouserTrim: undefined }); expect(o.shirtTrim).toBe('#a3262a'); expect('capTrim' in o).toBe(false); expect('trouserTrim' in o).toBe(false);
  });
  it('still knows every cover that was sold before, on every club', () => {
    for (const slot of ['headdriver', 'headwood', 'headhybrid', 'headputter']) for (const s of ['knit', 'barrel', 'racer', 'argyle', 'tiger', 'lion', 'gorilla', 'panda', 'shark', 'frog', 'eagle', 'gopher']) for (const c of ['#1f3a63', '#17191d', '#eceae4', '#a3262a', '#1f5c46', '#ff8a2a', '#e79ab4', '#7ec3dd']) expect(itemOf(`${slot}:${s}:${c}`)?.slot).toBe(slot);
    expect(itemOf('headputter:hole:#1f3a63')).toBeTruthy(); expect(itemOf('headiron:tiger:#1f3a63')?.slot).toBe('headiron'); expect(itemOf('headiron:hole:#1f3a63')).toBeFalsy(); expect(itemOf('headdriver:hole:#1f3a63')).toBeFalsy();
  });
  it('reads the paint of the clubs from what is fitted', () => { expect(paintOf(undefined)).toBeUndefined(); expect(paintOf(cleanStuff({ grip: 'grip:grip:#a3262a', shaft: 'shaft:shaft:#nope' }))).toEqual({ grip: '#a3262a', shaft: undefined }); });
});
