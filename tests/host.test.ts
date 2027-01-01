import { describe, expect, it } from 'vitest';
import { CARDS, ROUTES } from '../shared/course';
import { newRound, type Round } from '../shared/round';
import { DAY, HOUR, cardKey, eventOf, hostedAt, type Hosted } from '../shared/tour';
import { Accounts, type Account } from '../server/accounts';
import { Post } from '../server/mail';
import { Social } from '../server/social';
import type { Store } from '../server/store';
import { Tours } from '../server/tour';
import type { ServerMessage } from '../shared/protocol';
import type { Room } from '../server/room';

const store = { lasting: false, load: async () => [], news: async () => [], put: () => undefined, remove: () => undefined, flush: async () => undefined } as unknown as Store<Account>;
const card = (route: Hosted['route'], par: number): Round => { const r = newRound(0, route), { first, last } = ROUTES[route]; r.scores = CARDS.map((c, i) => (i < first || i > last ? null : c.par + (i === first ? par : 0))); r.done = true; r.hole = last; return r; };
async function club() {
  const all = new Accounts(store, new Post(undefined)), names = ['jon', 'ann', 'bob', 'cat']; for (const n of names) await all.signUp(n, n, 'password1', n); const [jon, ann, bob, cat] = names.map((n) => all.find(n)!); (all as unknown as { owner: string }).owner = jon.id; for (const a of [jon, ann, bob, cat]) a.coins = 1000;
  const clock = { at: Date.now() }, tours = new Tours(all, () => clock.at), heard: ServerMessage[] = [], rooms = new Map([['ABCD', { tell: (m: ServerMessage) => heard.push(m), people: [1, 2], members: new Map() } as unknown as Room]]); return { all, clock, tours, heard, social: new Social(all, rooms), jon, ann, bob, cat };
}
const terms = (at: number, over: object = {}) => ({ name: 'Saturday Shootout', route: 'steel', opens: at + HOUR, closes: at + 5 * HOUR, prizes: 5000, fee: 100, tries: 2, winners: 2, sky: 'windy', word: 'Good luck', ...over });

describe('a tournament hosted by the owner', () => {
  it('can be set up by nobody else, and only on terms that make sense', async () => {
    const { tours, clock, jon, ann } = await club(), t = clock.at; expect(() => tours.host(ann, terms(t))).toThrow('Nothing here'); expect(() => tours.hosted(ann)).toThrow(); expect(() => tours.callOff(ann, 'x')).toThrow('Nothing here');
    for (const [bad, says] of [[{ name: ' ' }, 'name'], [{ route: 'moon' }, 'course'], [{ route: 'toString' }, 'course'], [{ prizes: -1 }, 'prize'], [{ prizes: 2e6 }, 'prize'], [{ prizes: 1.5 }, 'prize'], [{ prizes: 0, fee: 0 }, 'prize money'], [{ fee: 'x' }, 'fee'], [{ tries: 9 }, 'tries'], [{ winners: 0 }, 'winners'], [{ closes: t + HOUR + 60_000 }, 'half an hour'], [{ closes: t }, 'half an hour'], [{ closes: t + 60 * DAY }, 'month'], [{ opens: t + 200 * DAY, closes: t + 201 * DAY }, 'three months'], [{ closes: null }, 'half an hour'], [{ opens: undefined }, 'starts']] as const) expect(() => tours.host(jon, terms(t, bad)), JSON.stringify(bad)).toThrow(says);
    expect(jon.hosted ?? []).toHaveLength(0); for (let i = 0; i < 10; i++) tours.host(jon, terms(t)); expect(() => tours.host(jon, terms(t))).toThrow('10 at a time');
  });
  it('opens and closes at the chosen times, on the chosen course, and pays the chosen sum with the fees on top', async () => {
    const { tours, clock, jon, ann, bob, cat } = await club(), t = clock.at, h = tours.host(jon, terms(t)), key = h.id; expect(h).toMatchObject({ name: 'Saturday Shootout', route: 'steel', sky: 'windy', word: 'Good luck' });
    const view = () => tours.list(ann).find((v) => v.id === key)!; expect(view()).toMatchObject({ kind: 'host', pool: 5000, fee: 100, tries: 2, winners: 2, route: 'steel', word: 'Good luck' }); expect(() => tours.enter(ann, key)).toThrow('not opened yet'); expect(ann.coins).toBe(1000);
    clock.at = t + HOUR + 1000; expect(tours.enter(ann, key).event.route).toBe('steel'); tours.enter(bob, key); tours.enter(cat, key); expect(ann.coins).toBe(900); expect(view().pool).toBe(5300);
    tours.played(ann.id, key, card('steel', 4), null); tours.played(bob.id, key, card('steel', 1), null); tours.played(cat.id, key, card('steel', 9), null); tours.enter(ann, key); tours.played(ann.id, cardKey(key, 2), card('steel', -1), null); expect(ann.coins).toBe(800); expect(() => tours.enter(ann, key)).toThrow('2 tries');
    expect(tours.at(eventOf(key)!, bob, key)).toMatchObject({ places: 2, players: 3, cut: 1, kind: 'host' }); clock.at = h.closes + 1000; expect(() => tours.enter(jon, key)).toThrow('closed'); expect(tours.settle()).toEqual([]); // whoever is still out there may finish
    clock.at = h.closes + 2 * HOUR + 1000; expect(tours.settle()).toEqual([{ name: h.name, winners: ['ann'], coins: 3240 }]); expect(tours.settle()).toEqual([]); expect([ann.coins, bob.coins, cat.coins]).toEqual([800 + 3240, 900 + 2160, 900]); expect(ann.gifts!.at(-1)!.note).toContain('1st of 3 in the Saturday Shootout');
    expect(view()).toBeDefined(); clock.at = h.closes + 3 * DAY; expect(view()).toBeUndefined();
  });
  it('gives the fee back when nobody else comes, and every fee when it is called off', async () => {
    const { tours, clock, jon, ann, bob } = await club(), t = clock.at, one = tours.host(jon, terms(t, { opens: 0 })); expect(one.opens).toBe(t); tours.enter(ann, one.id); tours.played(ann.id, one.id, card('steel', 0), null); clock.at = one.closes + 3 * HOUR; tours.settle(); expect(ann.coins).toBe(1000);
    const two = tours.host(jon, terms(clock.at, { opens: 0, closes: clock.at + DAY })); tours.enter(ann, two.id); tours.played(ann.id, two.id, card('steel', 0), null); tours.enter(ann, two.id); tours.enter(bob, two.id); expect([ann.coins, bob.coins]).toEqual([800, 900]);
    tours.callOff(jon, two.id); expect([ann.coins, bob.coins]).toEqual([1000, 1000]); expect(bob.gifts!.at(-1)!.note).toContain('called off'); expect(eventOf(two.id)).toBeNull(); expect(tours.played(bob.id, two.id, card('steel', 0), null)).toBeNull(); expect(() => tours.enter(bob, two.id)).toThrow('closed'); expect(() => tours.callOff(jon, two.id)).toThrow('not there'); clock.at += 2 * DAY; tours.settle(); expect([ann.coins, bob.coins]).toEqual([1000, 1000]); expect(tours.hosted(jon)[0].off).toBeDefined();
  });
  it('is kept with the owner, so a new server knows it', async () => { const { all, tours, clock, jon } = await club(), h = tours.host(jon, terms(clock.at)); const { setHosted } = await import('../shared/tour'); setHosted([]); expect(eventOf(h.id)).toBeNull(); all.weigh(); expect(eventOf(h.id)?.name).toBe(h.name); });
  it('is told to everybody: on a course at once, in the menu with the next answer, and again when it opens', async () => {
    const { tours, clock, social, heard, jon, ann } = await club(); social.touch(ann); const h = tours.host(jon, terms(clock.at)); expect(social.herald(h)).toBe('Shown to 2 players on a course and 1 player in the menu'); expect(heard[0]).toMatchObject({ t: 'say', told: { name: h.name, prizes: 5000, on: false } });
    expect(social.me(ann).hosted).toMatchObject([{ id: h.id, route: 'steel' }]); expect(tours.opened()).toEqual([]); clock.at = h.opens + 5000; expect(tours.opened().map((x) => x.id)).toEqual([h.id]); expect(tours.opened()).toEqual([]); tours.enter(ann, h.id); expect(social.me(ann).hosted).toEqual([]); expect(tours.again(jon, h.id)).toContain('is open for another 4 hours');
    const now = tours.host(jon, terms(clock.at, { opens: 0 })); clock.at += 20_000; expect(tours.opened()).toEqual([]); expect(hostedAt(clock.at).map((e) => e.id)).toContain(now.id);
  });
  it('comes with a word to everybody', async () => { const { social, heard, jon, ann } = await club(); expect(social.announce(jon, 'Tee times are open')).toContain('2 players on a course'); expect(heard[0]).toMatchObject({ t: 'say', text: 'Tee times are open', word: expect.any(Number) }); expect(social.me(ann).words).toMatchObject([{ text: 'Tee times are open' }]); expect(() => social.announce(ann, 'Hello')).toThrow('Nothing here'); });
});
