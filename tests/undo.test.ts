import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Room, dispatch, type Ledger, type Member } from '../server/room';
import { CARDS } from '../shared/course';
import { randomGuest } from '../shared/wardrobe';
import type { Rules } from '../shared/game';
import { UNDO_MS, type Round } from '../shared/round';
import { pureSwing } from '../shared/swing';
import type { ServerMessage } from '../shared/protocol';

const stroke: Rules = { format: 'stroke', order: 'ready', bots: [] };
function table(n: number, rules = stroke) {
  const finished: number[][] = [], deeds: string[] = [], said: ServerMessage[][] = [];
  const ledger: Ledger = { finished: (_a, scores) => { finished.push(scores); return 10; }, tally: () => undefined, did: (_a, d) => { deeds.push(...d.map((x) => x.t)); return null; } };
  const room = new Room('UNDO', false, 'course', () => undefined, ledger, false, rules, 'day', 'front');
  const who = Array.from({ length: n }, (_, i) => { const log: ServerMessage[] = []; said.push(log); const ws = { readyState: 1, OPEN: 1, close: () => undefined, send: (t: string) => { log.push(JSON.parse(t)); } }; return room.join(ws, { name: `P${i}`, hand: 'right', cartColour: 'white', outfit: randomGuest() }, { id: `a${i}`, index: null }); });
  return { room, who, said, finished, deeds };
}
let n = 0;
const round = (m: Member) => m.state.round!, pick = (r: Room, m: Member) => dispatch(r, m, { t: 'round', do: 'pickup' }), undo = (r: Room, m: Member) => dispatch(r, m, { t: 'round', do: 'undo' });
function hit(r: Room, m: Member) { const before = m.state.shots; vi.advanceTimersByTime(2000); dispatch(r, m, { t: 'round', do: 'go' }); m.state.ball = { x: round(m).lie.x, z: round(m).lie.z }; r.shot(m, ++n, 'SW', 0, { ...pureSwing(), length: 0.3 }); expect(m.state.shots).toBe(before + 1); }
const copy = (r: Round): Round => JSON.parse(JSON.stringify(r));

describe('a hole picked up by mistake', () => {
  beforeEach(() => { vi.useFakeTimers(); }); afterEach(() => { vi.useRealTimers(); });
  it('can be taken back within ten seconds, ball, strokes and all', () => {
    const { room, who: [m], said } = table(1); hit(room, m); const was = copy(round(m)); expect(was.strokes).toBeGreaterThan(0);
    pick(room, m); expect(round(m).hole).toBe(1); expect(round(m).scores[0]).toBe(CARDS[0].par * 2); expect(said[0].at(-1)).toEqual({ t: 'lifted', ms: UNDO_MS });
    vi.advanceTimersByTime(9000); undo(room, m); expect(round(m)).toEqual(was); expect(m.lifted).toBeUndefined(); undo(room, m); expect(round(m)).toEqual(was);
  });
  it('with no shot hit on the hole, leaves the same first shot from the same tee', () => {
    const { room, who: [m] } = table(1); const was = copy(round(m)); expect(was.strokes).toBe(0); pick(room, m); undo(room, m); expect(round(m)).toEqual(was); hit(room, m); expect(round(m).hole).toBe(0); expect(round(m).strokes).toBeGreaterThan(0);
  });
  it('never takes back a shot: a bad one still counts, and the next is played from where it went', () => {
    const { room, who: [m] } = table(1), tee = { ...round(m).lie }; hit(room, m); const bad = copy(round(m)); expect(bad.lie).not.toEqual(tee);
    undo(room, m); expect(round(m)).toEqual(bad); // without picking up there is nothing to undo
    for (let i = 0; i < 4; i++) { pick(room, m); undo(room, m); undo(room, m); expect(round(m)).toEqual(bad); } // nor by doing it over and over
    hit(room, m); const next = copy(round(m)); expect(next.strokes).toBeGreaterThan(bad.strokes); undo(room, m); expect(round(m)).toEqual(next); pick(room, m); undo(room, m); expect(round(m)).toEqual(next);
  });
  it('brings back somebody who has gone on to the next tee', () => {
    const { room, who: [m] } = table(1); pick(room, m); dispatch(room, m, { t: 'round', do: 'go' }); const lie = { x: m.state.x, z: m.state.z }; undo(room, m); expect(round(m).hole).toBe(0); expect(Math.hypot(m.state.x - lie.x, m.state.z - lie.z)).toBeGreaterThan(20); expect(Math.hypot(m.state.x - round(m).lie.x, m.state.z - round(m).lie.z)).toBeLessThan(5); expect(m.skipped).toBeUndefined();
  });
  it('stands after the time is up, or after the next tee shot', () => {
    const { room, who: [m], said } = table(1); pick(room, m); vi.advanceTimersByTime(UNDO_MS + 1500); expect(said[0].at(-1)).toEqual({ t: 'lifted', ms: 0 }); undo(room, m); expect(round(m).hole).toBe(1);
    pick(room, m); hit(room, m); undo(room, m); expect(round(m).hole).toBe(2); expect(round(m).strokes).toBeGreaterThan(0);
  });
  it('is not written down or paid for until it stands', () => {
    const { room, who: [m], finished, deeds } = table(1); for (let i = 0; i < 9; i++) { hit(room, m); if (round(m).hole === i) pick(room, m); } expect(round(m).done).toBe(true); expect(finished).toHaveLength(0);
    undo(room, m); expect(round(m).done).toBe(false); expect(round(m).hole).toBe(8); expect(round(m).scores[8]).toBeNull(); vi.advanceTimersByTime(20_000); expect(finished).toHaveLength(0);
    pick(room, m); vi.advanceTimersByTime(20_000); expect(finished).toHaveLength(1); expect(finished[0][8]).toBe(CARDS[8].par * 2); vi.advanceTimersByTime(20_000); expect(finished).toHaveLength(1); expect(deeds).not.toContain('round');
  });
  it('stands at once when they leave or the server changes over', () => {
    for (const end of ['leave', 'pack'] as const) { const { room, who: [m, o], finished } = table(2); for (let i = 0; i < 9; i++) { hit(room, m); if (round(m).hole === i) pick(room, m); } expect(finished).toHaveLength(0); if (end === 'leave') room.remove(m); else room.pack(); expect(finished).toHaveLength(1); room.remove(o); }
  });
  it('goes back for the whole team in a scramble, until somebody has played on', () => {
    const { room, who: [a, b] } = table(2, { format: 'scramble', order: 'ready', bots: [] }); hit(room, a); vi.advanceTimersByTime(15_000); hit(room, b); vi.advanceTimersByTime(15_000); const was = [copy(round(a)), copy(round(b))]; expect(was[0].strokes).toBeGreaterThan(0);
    pick(room, a); expect(round(b).hole).toBe(1); undo(room, a); expect([round(a), round(b)]).toEqual(was); pick(room, a); hit(room, b); undo(room, a); expect(round(a).hole).toBe(1);
  });
  it('gives back a hole lost in a match', () => {
    const { room, who: [a, b] } = table(2, { format: 'match', order: 'turns', bots: [] }); pick(room, a); pick(room, b); expect(room.flight!.state.won[0]).toBe(2); expect(room.flight!.state.hole).toBe(1); undo(room, b); expect(room.flight!.state).toMatchObject({ hole: 0 }); expect(room.flight!.state.won[0]).toBeNull(); expect(round(b).hole).toBe(0); expect(round(a).hole).toBe(1);
  });
});
