import { describe, expect, it } from 'vitest';
import { CARDS, ROUTES } from '../shared/course';
import { newRound, pickUp, type Round } from '../shared/round';
import { randomGuest } from '../shared/wardrobe';
import { DAY, HOUR, LEVELS, TOUR_RULES, award, beforeEvent, cardKey, cutOf, eventOf, eventsAt, fieldOf, npcBoard, paidPlaces, poolOf, prizes, rank, rulesFor, setTourBook, skyOf, stillOpen, type TourEvent } from '../shared/tour';
import { Accounts, type Account } from '../server/accounts';
import { Post } from '../server/mail';
import { Room, dispatch, type Ledger } from '../server/room';
import type { Store } from '../server/store';
import { Tours } from '../server/tour';
import type { ServerMessage } from '../shared/protocol';

const T = Date.parse('2026-06-10T09:00:00Z'); // a Wednesday
const store = { lasting: false, load: async () => [], news: async () => [], put: () => undefined, remove: () => undefined, flush: async () => undefined } as unknown as Store<Account>;
const card = (e: TourEvent, par: number, holes = 99): Round => { const r = newRound(0, e.route), { first, last } = ROUTES[e.route], n = Math.min(holes, last - first + 1); r.scores = CARDS.map((c, i) => (i < first || i >= first + n ? null : c.par + (i === first ? par : 0))); r.done = first + n > last; r.hole = r.done ? last : first + n; return r; };
async function club(...names: string[]) { const all = new Accounts(store, new Post(undefined)); for (const n of names) await all.signUp(n, n, 'password1', n); const clock = { at: T }; return { all, clock, tours: new Tours(all, () => clock.at), who: names.map((n) => all.find(n)!) }; }

describe('the calendar', () => {
  it('has easy, medium and hard against the computer every day, and one a day and one a week for members', () => {
    const l = eventsAt(T); expect(l.map((e) => e.id)).toEqual(['npc-2026-06-10-0', 'npc-2026-06-10-1', 'npc-2026-06-10-2', 'day-2026-06-10', 'week-2026-06-08']); expect(l.map((e) => e.level)).toEqual(['easy', 'medium', 'hard', undefined, undefined]); expect(eventsAt(T + 14 * HOUR).map((e) => e.id)).toEqual(l.map((e) => e.id));
    expect(new Date(l[4].opens).getUTCDay()).toBe(1); expect(l[4].route).toBe('full'); for (const e of l) { expect(e.opens <= T && T < e.closes).toBe(true); expect(eventOf(e.id)).toEqual(e); expect(beforeEvent(e)).toMatchObject({ closes: e.opens, name: e.name }); }
    for (const bad of ['npc-2026-06-10', 'npc-2026-06-10-3', 'week-2026-06-10', 'day-2026-13-40', 'day-2026-02-31', '', null, 7]) expect(eventOf(bad)).toBeNull();
    expect(eventsAt(T + DAY)[3].route).not.toBe(l[3].route);
  });
  it('lets a card already begun be finished a while after closing', () => { const [n, , , d] = eventsAt(T); expect(stillOpen(n, n.closes + 1, false)).toBe(false); expect(stillOpen(n, n.closes + 1, true)).toBe(true); expect(stillOpen(d, d.closes + 2 * HOUR, true)).toBe(false); expect(stillOpen(n, n.opens - 1, false)).toBe(false); });
});
describe('the computer golfers', () => {
  it('are all different, and better from easy to hard', () => {
    const N = 40, cut = [0, 0, 0], best = [0, 0, 0]; for (let k = 0; k < N; k++) for (let i = 0; i < 3; i++) { const e = eventsAt(T + k * DAY)[i], f = fieldOf(e); expect(f).toHaveLength(48); expect(new Set(f.map((g) => g.name)).size).toBe(48); expect(f.every((g) => g.scores.length === 9 && g.handicap >= LEVELS[i].from && g.handicap <= LEVELS[i].to)).toBe(true); const l = npcBoard(e, { name: 'Me', round: card(e, 0) }); cut[i] += cutOf('npc', l)! / N; best[i] += l[0].par / N; }
    expect(cut[0]).toBeGreaterThan(10); expect(cut[1]).toBeGreaterThan(4); expect(cut[1]).toBeLessThan(8); expect(cut[2]).toBeGreaterThan(-1.5); expect(cut[2]).toBeLessThan(1.5); expect(best[2]).toBeLessThan(best[1]); expect(best[1]).toBeLessThan(0.5); expect(best[2]).toBeGreaterThan(-7);
  });
  it('are shown only as far as the player has got', () => { const e = eventsAt(T)[0], l = npcBoard(e, { name: 'Me', round: card(e, 1, 4) }); expect(l).toHaveLength(49); expect(l.every((s) => s.thru === 4)).toBe(true); expect(npcBoard(e, null).every((s) => s.par === 0)).toBe(true); });
});
describe('prizes', () => {
  it('grow with how hard it is, and everybody inside the cut gets some, in the hard one too', () => {
    expect(LEVELS.map((l) => l.prizes.reduce((a, b) => a + b, 0))).toEqual([3000, 6000, 10_000]); for (const { prizes: p } of LEVELS) { expect(p).toHaveLength(paidPlaces('npc', 49)); for (let i = 1; i < p.length; i++) expect(p[i]).toBeLessThanOrEqual(p[i - 1]); }
    for (let k = 0; k < 20; k++) for (const e of eventsAt(T + k * DAY).slice(0, 3)) for (const par of [-3, 0, 4, 12]) { const l = award(e, npcBoard(e, { name: 'Me', round: card(e, par) })), cut = cutOf('npc', l)!, least = prizes(e, 49, 0).at(-1)!; for (const s of l) if (s.par <= cut) expect(s.coins).toBeGreaterThanOrEqual(least); else expect(s.coins).toBe(0); }
  });
  it('among members are a guaranteed pool and every fee, for three winners a day and five a week', () => {
    const [, , , d, w] = eventsAt(T), pay = (e: TourEvent, n: number) => award(e, rank(Array.from({ length: n }, (_, i) => ({ name: `${i}`, par: i, thru: 9 })))).map((s) => s.coins!);
    expect(poolOf(d, 200)).toBe(700); expect(pay(d, 1)).toEqual([0]); expect(pay(d, 2)).toEqual([420, 280]); expect(pay(d, 3)).toEqual([400, 240, 160]); expect(pay(d, 5)).toEqual([500, 300, 200, 0, 0]);
    expect(pay(w, 2)).toEqual([1560, 1040]); const seven = pay(w, 7); expect(seven.filter((c) => c > 0)).toHaveLength(5); expect(seven[0]).toBe(1640); for (const n of [2, 3, 4, 5, 9]) for (const e of [d, w]) { const p = pay(e, n); expect(Math.abs(p.reduce((a, b) => a + b, 0) - poolOf(e, n * rulesFor(e).fee))).toBeLessThanOrEqual(20); for (let i = 1; i < p.length; i++) expect(p[i]).toBeLessThanOrEqual(p[i - 1]); }
    expect(poolOf(w, 600)).toBeGreaterThan(poolOf(d, 200)); const tie = award(d, rank([-1, -1, 2, 5].map((par, i) => ({ name: `${i}`, par, thru: 9 })))); expect(tie.map((s) => s.place)).toEqual([1, 1, 3, 4]); expect(tie[0].coins).toBe(tie[1].coins); expect(tie[3].coins).toBe(0);
  });
});
describe('a card', () => {
  it('against the computer is paid at once, once', async () => {
    const { tours, who: [a], all } = await club('ann'), e = eventsAt(T)[0]; expect(() => tours.enter(a, e.id)).toThrow('60 coins'); a.coins = 120; tours.enter(a, e.id); expect(tours.played(a.id, e.id, card(e, -2, 5), null)!.earned).toEqual([]); const got = tours.played(a.id, e.id, card(e, -2), null)!; expect(got.now).toMatchObject({ done: true }); expect(got.earned[0].coins).toBe(430); expect(a.coins).toBe(60 + 430);
    expect(tours.played(a.id, e.id, { ...card(e, 9) }, null)).toBeNull(); expect(tours.list(a)[0]).toMatchObject({ used: 1, tries: 2, mine: { done: true, coins: 430 } });
    // The second play is paid for again, against other golfers, and there is no third.
    const two = tours.enter(a, e.id); expect(two.key).toBe(cardKey(e.id, 2)); expect(a.coins).toBe(430); expect(fieldOf(e, 2)[0].name + fieldOf(e, 2)[1].name).not.toBe(fieldOf(e)[0].name + fieldOf(e)[1].name); tours.played(a.id, two.key, card(e, 30), null); expect(a.coins).toBe(430); expect(() => tours.enter(a, e.id)).toThrow('2 tries'); expect(a.coins).toBe(430); expect(all.byId.size).toBe(1);
  });
  it('never goes back, and cannot be opened for a tournament that is over or never was', async () => {
    const { tours, clock, who: [a] } = await club('ann'), e = eventsAt(T)[0]; expect(() => tours.enter(a, 'npc-2026-06-08-0')).toThrow('closed'); a.coins = 60; expect(() => tours.enter(a, 'nonsense')).toThrow('closed'); tours.enter(a, e.id); tours.played(a.id, e.id, card(e, 0, 5), null); expect(tours.played(a.id, e.id, card(e, 0, 4), null)).toBeNull(); expect(tours.enter(a, e.id).entry.round.hole).toBe(card(e, 0, 5).hole);
    clock.at = e.closes + HOUR; expect(tours.list(a)).toHaveLength(6); expect(tours.enter(a, e.id).entry.round.hole).toBe(card(e, 0, 5).hole); clock.at = e.closes + 13 * HOUR; expect(() => tours.enter(a, e.id)).toThrow('closed'); tours.settle(); expect(a.tours![e.id].paid).toBe(0); expect(a.coins ?? 0).toBe(0);
  });
  it('among members costs a fee, and is paid once, after closing, to the first three', async () => {
    const { tours, clock, who } = await club('ann', 'ben', 'cat', 'dan', 'eve'), e = eventsAt(T)[3], fee = TOUR_RULES.day.fee; expect(() => tours.enter(who[0], e.id)).toThrow('100 coins to enter'); expect(who[0].tours).toBeUndefined();
    who.forEach((a, i) => { a.coins = fee; tours.enter(a, e.id); tours.enter(a, e.id); expect(a.coins).toBe(0); tours.played(a.id, e.id, card(e, i * 2, i === 4 ? 4 : 99), null); }); expect(() => tours.enter(who[0], e.id)).toThrow('one try'); expect(tours.list(who[0])[3]).toMatchObject({ players: 5, entered: 5, places: 3, pool: 1000, prizes: [500, 300, 200], mine: { place: 1, done: true, coins: null } });
    clock.at = e.closes + 1000; tours.settle(); expect(who[0].coins).toBe(0); clock.at = e.closes + HOUR + 1000; tours.settle(); tours.settle(); expect(who.map((a) => a.coins)).toEqual([500, 300, 200, 0, 0]); expect(who[0].gifts).toHaveLength(1); expect(who[0].gifts![0]).toMatchObject({ prize: true, note: '1st of 4 in the Daily Medal, at E' });
    expect(tours.list(null)[3].last.map((s) => s.name)).toEqual(['ann', 'ben', 'cat']); clock.at += 40 * DAY; tours.settle(); expect(Object.keys(who[0].tours!)).toHaveLength(0);
  });
  it('gives the fee back when nobody else entered', async () => { const { tours, clock, who: [a] } = await club('ann'), e = eventsAt(T)[4]; a.coins = 350; tours.enter(a, e.id); expect(a.coins).toBe(50); tours.played(a.id, e.id, card(e, -3), null); clock.at = e.closes + 3 * HOUR; tours.settle(); tours.settle(); expect(a.coins).toBe(350); expect(a.gifts).toHaveLength(1); expect(a.tours![e.id].paid).toBe(0); });
  it('with too many holes picked up is not placed', async () => { const { tours, who: [a, b] } = await club('ann', 'ben'), [n, , , d] = eventsAt(T); a.coins = 160; b.coins = 100; for (const e of [n, d]) { tours.enter(a, e.id); tours.played(a.id, e.id, card(e, 0, 5), null, true); tours.played(a.id, e.id, card(e, 0), null, true); } tours.enter(b, d.id); tours.played(b.id, d.id, card(d, 5), null); expect(a.coins).toBe(0); expect(tours.list(b)[3]).toMatchObject({ players: 1, entered: 2, mine: { place: 1 } }); expect(tours.list(a)[3].mine).toMatchObject({ out: true, done: true }); });
});
describe('leaving in the middle', () => {
  it('ends the try, but a lost connection has a quarter of an hour', async () => {
    const { tours, clock, who: [a] } = await club('ann'), e = eventsAt(T)[0]; a.coins = 120; tours.enter(a, e.id); tours.played(a.id, e.id, card(e, 0, 3), null); tours.adrift(a.id, e.id, true); clock.at += 14 * 60_000; tours.adrift(a.id, e.id, true); expect(tours.enter(a, e.id).entry.round.hole).toBe(card(e, 0, 3).hole); clock.at += HOUR; expect(tours.list(a)[0].mine).not.toHaveProperty('void');
    tours.adrift(a.id, e.id, true); clock.at += 16 * 60_000; expect(tours.list(a)[0]).toMatchObject({ used: 1, mine: { void: true, done: false } }); expect(tours.played(a.id, e.id, card(e, 0, 5), null)).toBeNull(); const two = tours.enter(a, e.id); expect(two.entry.round.scores.every((s) => s === null)).toBe(true); expect(a.coins).toBe(0); tours.quit(a.id, two.key); expect(() => tours.enter(a, e.id)).toThrow('2 tries'); expect(tours.list(a)[0].mine).toMatchObject({ void: true });
  });
  it('does not undo a finished round, nor a card from before the rule', async () => {
    const { tours, who: [a] } = await club('ann'), [n, m] = eventsAt(T); a.coins = 210; tours.enter(a, n.id); tours.played(a.id, n.id, card(n, 0), null); tours.quit(a.id, n.id); expect(tours.list(a)[0].mine).toMatchObject({ done: true, coins: expect.any(Number) }); const had = a.coins!; tours.enter(a, m.id, false); tours.quit(a.id, m.id); tours.enter(a, m.id); expect(a.coins).toBe(had - 150); expect(tours.list(a)[1].mine).toMatchObject({ done: false });
  });
  it('keeps the fee in the pool, and the best of three counts in the cup', async () => {
    const { tours, clock, who: [a, b] } = await club('ann', 'ben'), e = eventsAt(T)[4]; a.coins = 900; b.coins = 300; for (const par of [5, -1, null]) { const { key } = tours.enter(a, e.id); if (par === null) tours.quit(a.id, key); else tours.played(a.id, key, card(e, par), null); } expect(() => tours.enter(a, e.id)).toThrow('3 tries'); tours.enter(b, e.id); tours.played(b.id, e.id, card(e, 0), null);
    expect(tours.list(a)[4]).toMatchObject({ entered: 2, pool: 3200, used: 3, mine: { place: 1, par: -1 } }); clock.at = e.closes + 3 * HOUR; tours.settle(); tours.settle(); expect([a.coins, b.coins]).toEqual([1920, 1280]); expect(a.gifts).toHaveLength(1);
  });
});
describe('the owner\'s numbers', () => {
  it('count from the next tournaments on', async () => {
    const { tours, clock, who: [a] } = await club('ann'), [n, , , d] = eventsAt(T); setTourBook([{ at: T, v: { 'tour:easy:fee': 10, 'tour:easy:prizes': 6000, 'tour:easy:tries': 1, 'tour:day:prizes': 1000, 'tour:hard:skill': -4 } }]);
    try { expect(rulesFor(n).fee).toBe(60); expect(tours.list(a)[0]).toMatchObject({ fee: 60, pool: 3000 }); clock.at = T + DAY; expect(tours.list(a)[0]).toMatchObject({ fee: 10, pool: 6000, tries: 1 }); expect(tours.list(a)[0].prizes[0]).toBe(860); expect(tours.list(a)[3].pool).toBe(1000); expect(poolOf(d, 0)).toBe(500); } finally { setTourBook([]); }
  });
  it('and most are played in testing weather', () => { const count = (i: number, sky: string) => Array.from({ length: 300 }, (_, k) => skyOf(eventsAt(T + k * DAY)[i])).filter((s) => s === sky).length / 300; expect(count(0, 'sunny')).toBeGreaterThan(0.22); expect(count(0, 'sunny')).toBeLessThan(0.48); expect(count(2, 'sunny')).toBe(0); expect(count(2, 'windy') + count(2, 'storm') + count(2, 'rain')).toBeGreaterThan(0.7); });
});
describe('a tournament room', () => {
  it('writes every stroke down, and a new room carries on from there', async () => {
    const { tours, all, who: [a] } = await club('ann'), e = eventsAt(T)[0], said: ServerMessage[] = [], coins = (a.coins = 60), ws = { readyState: 1, OPEN: 1, close: () => undefined, send: (t: string) => { said.push(JSON.parse(t)); } };
    const ledger: Ledger = { finished: () => null, tally: () => undefined, did: (id, deeds, pay, best) => all.did(id, deeds, pay, best), tour: (id, ev, r, k, out) => tours.played(id, ev, r, k, out), standing: (id, ev) => tours.standing(ev, id) };
    const open = () => { const r = new Room('TOUR', false, 'course', () => undefined, ledger, true, undefined, 'day', e.route); r.tour = e.id; const m = r.join(ws, { name: 'ann', hand: 'right', cartColour: 'white', outfit: randomGuest() }, { id: a.id, index: null }, false, tours.enter(a, e.id).entry); return { r, m }; };
    let { r, m } = open(); expect(said.at(-1)).toMatchObject({ t: 'tour', tour: { id: e.id, players: 49 } }); const first = m.state.round!.hole; expect(coins).toBe(60);
    for (let i = 0; i < 2; i++) dispatch(r, m, { t: 'round', do: 'pickup' }); expect(a.tours![e.id].round.hole).toBe(first + 2); r.remove(m);
    ({ r, m } = open()); expect(m.state.round!.hole).toBe(first + 2); expect(m.lifted).toBeDefined(); { const packed = JSON.parse(JSON.stringify(r.pack())); r = Room.unpack(packed, () => undefined, ledger)!; m = [...r.members.values()][0]; m.socket = ws; expect(r.tour).toBe(e.id); } dispatch(r, m, { t: 'round', do: 'again' }); expect(m.state.round!.hole).toBe(first + 2);
    for (let i = 0; i < 7; i++) dispatch(r, m, { t: 'round', do: 'pickup' }); r.settled(); expect(m.state.round!.done).toBe(true); const last = said.filter((x) => x.t === 'tour').at(-1)! as Extract<ServerMessage, { t: 'tour' }>; expect(last.tour).toMatchObject({ done: true, out: true, paid: 0 }); expect(a.coins ?? 0).toBe(0); dispatch(r, m, { t: 'round', do: 'again' }); expect(m.state.round!.done).toBe(true); r.remove(m); expect(pickUp(m.state.round!, 0)).toBe(m.state.round);
  });
});
