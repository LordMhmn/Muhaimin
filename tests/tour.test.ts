import { describe, expect, it } from 'vitest';
import { CARDS, ROUTES } from '../shared/course';
import { newRound, pickUp, type Round } from '../shared/round';
import { randomGuest } from '../shared/wardrobe';
import { DAY, HOUR, NPC_PRIZES, award, beforeEvent, cutOf, eventOf, eventsAt, fieldOf, npcBoard, paidPlaces, prizes, rank, stillOpen, type TourEvent } from '../shared/tour';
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
  it('has three a day against the computer, one a day and one a week for members', () => {
    const ids = new Set<string>(); for (let h = 0; h < 24; h++) ids.add(eventsAt(Date.parse('2026-06-10T00:00:00Z') + h * HOUR)[0].id); expect(ids.size).toBe(3);
    const [n, d, w] = eventsAt(T); expect([n.id, d.id, w.id]).toEqual(['npc-2026-06-10-1', 'day-2026-06-10', 'week-2026-06-08']); expect(new Date(w.opens).getUTCDay()).toBe(1); expect(w.route).toBe('full'); for (const e of [n, d, w]) { expect(e.opens <= T && T < e.closes).toBe(true); expect(eventOf(e.id)).toEqual(e); expect(beforeEvent(e).closes).toBe(e.opens); }
    for (const bad of ['npc-2026-06-10', 'npc-2026-06-10-3', 'week-2026-06-10', 'day-2026-13-40', 'day-2026-02-31', '', null, 7]) expect(eventOf(bad)).toBeNull();
    expect(eventsAt(T + DAY)[1].route).not.toBe(d.route);
  });
  it('lets a card already begun be finished a while after closing', () => { const [n, d] = eventsAt(T); expect(stillOpen(n, n.closes + 1, false)).toBe(false); expect(stillOpen(n, n.closes + 1, true)).toBe(true); expect(stillOpen(d, d.closes + 2 * HOUR, true)).toBe(false); expect(stillOpen(n, n.opens - 1, false)).toBe(false); });
});
describe('the computer golfers', () => {
  it('are the same for everybody, all different, and their cut is within reach', () => {
    let cut = 0, best = 0; const N = 90; for (let k = 0; k < N; k++) { const e = eventsAt(T + k * 8 * HOUR)[0], f = fieldOf(e); expect(f).toHaveLength(48); expect(new Set(f.map((g) => g.name)).size).toBe(48); expect(f.every((g) => g.scores.length === 9)).toBe(true); const l = npcBoard(e, { name: 'Me', round: card(e, 0) }); cut += cutOf(l)! / N; best += l[0].par / N; }
    expect(cut).toBeGreaterThan(3.5); expect(cut).toBeLessThan(7); expect(best).toBeLessThan(-2); expect(best).toBeGreaterThan(-5.5);
  });
  it('are shown only as far as the player has got', () => { const e = eventsAt(T)[0], l = npcBoard(e, { name: 'Me', round: card(e, 1, 4) }); expect(l).toHaveLength(49); expect(l.every((s) => s.thru === 4)).toBe(true); expect(npcBoard(e, null).every((s) => s.par === 0)).toBe(true); });
});
describe('prizes', () => {
  it('are 10,000 coins, and every player inside the cut gets some', () => {
    expect(NPC_PRIZES.reduce((a, b) => a + b, 0)).toBe(10_000); expect(NPC_PRIZES).toHaveLength(paidPlaces(49)); for (let i = 1; i < NPC_PRIZES.length; i++) expect(NPC_PRIZES[i]).toBeLessThanOrEqual(NPC_PRIZES[i - 1]);
    for (let k = 0; k < 60; k++) for (const par of [-3, 0, 4, 9]) { const e = eventsAt(T + k * 8 * HOUR)[0], l = award('npc', npcBoard(e, { name: 'Me', round: card(e, par) })), cut = cutOf(l)!; for (const s of l) if (s.par <= cut) expect(s.coins).toBeGreaterThanOrEqual(140); else expect(s.coins).toBe(0); }
  });
  it('are shared between those level, and grow with the field', () => { const l = award('day', rank([-1, -1, 2, 5].map((par, i) => ({ name: `${i}`, par, thru: 9 })))), p = prizes('day', 4); expect(l.map((s) => s.place)).toEqual([1, 1, 3, 4]); expect(l[0].coins).toBe(Math.round((p[0] + p[1]) / 20) * 10); expect(l[1].coins).toBe(l[0].coins); expect(l[2].coins).toBe(0); expect(prizes('week', 20)[0]).toBeGreaterThan(prizes('week', 5)[0]); });
});
describe('a card', () => {
  it('against the computer is paid at once, once', async () => {
    const { tours, who: [a], all } = await club('ann'), e = eventsAt(T)[0]; tours.enter(a, e.id); expect(tours.played(a.id, e.id, card(e, -2, 5), null)!.earned).toEqual([]); const got = tours.played(a.id, e.id, card(e, -2), null)!; expect(got.now).toMatchObject({ done: true }); expect(got.earned[0].coins).toBeGreaterThan(500); expect(a.coins).toBe(got.earned[0].coins);
    expect(tours.played(a.id, e.id, { ...card(e, 9) }, null)).toBeNull(); expect(() => tours.enter(a, e.id)).toThrow('already played'); expect(tours.list(a)[0].mine).toMatchObject({ done: true, coins: a.coins }); expect(all.byId.size).toBe(1);
  });
  it('never goes back, and cannot be opened for a tournament that is over or never was', async () => {
    const { tours, clock, who: [a] } = await club('ann'), e = eventsAt(T)[0]; expect(() => tours.enter(a, 'npc-2026-06-09-0')).toThrow('closed'); expect(() => tours.enter(a, 'nonsense')).toThrow('closed'); tours.enter(a, e.id); tours.played(a.id, e.id, card(e, 0, 5), null); expect(tours.played(a.id, e.id, card(e, 0, 4), null)).toBeNull(); expect(tours.enter(a, e.id).entry.round.hole).toBe(card(e, 0, 5).hole);
    clock.at = e.closes + HOUR; expect(tours.list(a)).toHaveLength(4); expect(tours.enter(a, e.id).entry.round.hole).toBe(card(e, 0, 5).hole); clock.at = e.closes + 13 * HOUR; expect(() => tours.enter(a, e.id)).toThrow('closed'); tours.settle(); expect(a.tours![e.id].paid).toBe(0); expect(a.coins ?? 0).toBe(0);
  });
  it('among members is paid after closing, to the better half, and only once', async () => {
    const { tours, clock, who } = await club('ann', 'ben', 'cat', 'dan'), e = eventsAt(T)[1]; who.forEach((a, i) => { tours.enter(a, e.id); tours.played(a.id, e.id, card(e, i * 2, i === 3 ? 4 : 99), null); }); expect(tours.list(who[0])[1]).toMatchObject({ players: 4, places: 2, mine: { place: 1, done: true, coins: null } });
    clock.at = e.closes + 1000; tours.settle(); expect(who[0].coins ?? 0).toBe(0); clock.at = e.closes + HOUR + 1000; tours.settle(); tours.settle(); const p = prizes('day', 3); expect(who.map((a) => a.coins ?? 0)).toEqual([p[0], p[1], 0, 0]); expect(who[0].gifts).toHaveLength(1); expect(who[0].gifts![0]).toMatchObject({ prize: true, note: '1st of 3 in the Daily Medal, at E' });
    expect(tours.list(null)[1].last.map((s) => s.name)).toEqual(['ann', 'ben', 'cat']); clock.at += 40 * DAY; tours.settle(); expect(Object.keys(who[0].tours!)).toHaveLength(0);
  });
  it('with too many holes picked up is not placed', async () => { const { tours, who: [a, b] } = await club('ann', 'ben'), [n, d] = eventsAt(T); for (const e of [n, d]) { tours.enter(a, e.id); tours.played(a.id, e.id, card(e, 0, 5), null, true); tours.played(a.id, e.id, card(e, 0), null, true); } tours.enter(b, d.id); tours.played(b.id, d.id, card(d, 5), null); expect(a.coins ?? 0).toBe(0); expect(tours.list(b)[1]).toMatchObject({ players: 1, mine: { place: 1 } }); expect(tours.list(a)[1].mine).toMatchObject({ out: true, done: true }); });
});
describe('a tournament room', () => {
  it('writes every stroke down, and a new room carries on from there', async () => {
    const { tours, all, who: [a] } = await club('ann'), e = eventsAt(T)[0], said: ServerMessage[] = [], ws = { readyState: 1, OPEN: 1, close: () => undefined, send: (t: string) => { said.push(JSON.parse(t)); } };
    const ledger: Ledger = { finished: () => null, tally: () => undefined, did: (id, deeds, pay, best) => all.did(id, deeds, pay, best), tour: (id, ev, r, k, out) => tours.played(id, ev, r, k, out), standing: (id, ev) => tours.standing(ev, id) };
    const open = () => { const r = new Room('TOUR', false, 'course', () => undefined, ledger, true, undefined, 'day', e.route); r.tour = e.id; const m = r.join(ws, { name: 'ann', hand: 'right', cartColour: 'white', outfit: randomGuest() }, { id: a.id, index: null }, false, tours.enter(a, e.id).entry); return { r, m }; };
    let { r, m } = open(); expect(said.at(-1)).toMatchObject({ t: 'tour', tour: { id: e.id, players: 49 } }); const first = m.state.round!.hole;
    for (let i = 0; i < 2; i++) dispatch(r, m, { t: 'round', do: 'pickup' }); expect(a.tours![e.id].round.hole).toBe(first + 2); r.remove(m);
    ({ r, m } = open()); expect(m.state.round!.hole).toBe(first + 2); expect(m.lifted).toBeDefined(); { const packed = JSON.parse(JSON.stringify(r.pack())); r = Room.unpack(packed, () => undefined, ledger)!; m = [...r.members.values()][0]; m.socket = ws; expect(r.tour).toBe(e.id); } dispatch(r, m, { t: 'round', do: 'again' }); expect(m.state.round!.hole).toBe(first + 2);
    for (let i = 0; i < 7; i++) dispatch(r, m, { t: 'round', do: 'pickup' }); expect(m.state.round!.done).toBe(true); const last = said.filter((x) => x.t === 'tour').at(-1)! as Extract<ServerMessage, { t: 'tour' }>; expect(last.tour).toMatchObject({ done: true, out: true, paid: 0 }); expect(a.coins ?? 0).toBe(0); dispatch(r, m, { t: 'round', do: 'again' }); expect(m.state.round!.done).toBe(true); r.remove(m); expect(pickUp(m.state.round!, 0)).toBe(m.state.round);
  });
});
