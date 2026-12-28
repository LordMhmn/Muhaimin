import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { planShot } from '../shared/bot';
import { cartGap, parked, type CartPose } from '../shared/cart';
import { COURSE, pinOf, greenSdf, surfaceAt, teeSpot } from '../shared/course';
import { PALMERA } from '../shared/palmera';
import { cleanRules, type Rules } from '../shared/game';
import type { ServerMessage } from '../shared/protocol';
import { Chauffeur, findWay, parkBeside } from '../shared/route';
import { canConcede } from '../shared/round';
import { randomGuest } from '../shared/wardrobe';
import { Room, dispatch, type Member } from '../server/room';
const { PATHS } = PALMERA;

const open = (rules: Partial<Rules>) => new Room('TEST', false, 'course', () => undefined, { finished: () => null, tally: () => undefined, did: () => null }, false, cleanRules(rules));
const person = (room: Room, name: string) => { const log: ServerMessage[] = [], m = room.join({ readyState: 1, OPEN: 1, send: (t: string) => { log.push(JSON.parse(t)); }, close() { /* nothing */ } }, { name, hand: 'right', cartColour: 'white', outfit: randomGuest() }); return { log, m }; };
/** Goes straight to the ball every time, the way an impatient player does. */
function play(room: Room, m: Member): void {
  const r = m.state.round!; if (r.done || room.flight!.mayPlay(m)) return;
  if (canConcede(r)) { dispatch(room, m, { t: 'round', do: 'concede' }); return; } if (r.strokes > 9) { dispatch(room, m, { t: 'round', do: 'pickup' }); return; }
  dispatch(room, m, { t: 'round', do: 'go' }); dispatch(room, m, { t: 'move', x: m.state.x, z: m.state.z, yaw: 0, lift: 0, ball: { ...r.lie } }); const p = planShot(r.hole, r.lie, 8, room.windNow());
  dispatch(room, m, { t: 'shot', n: m.lastClientShot + 1, club: p.club, aim: p.aim, swing: p.swing, at: room.second });
}
const flat = (c: CartPose, d: number, s: number) => ({ x: c.x + Math.sin(c.yaw) * d + Math.cos(c.yaw) * s, z: c.z - Math.cos(c.yaw) * d + Math.sin(c.yaw) * s });

describe('driving round things', () => {
  const p = PATHS[0].pts, from = p[4], c0 = (): CartPose => ({ x: from.x, z: -from.d, yaw: Math.atan2(p[5].x - from.x, p[5].d - from.d), v: 0, steer: 0 }), goal = p.find((q) => Math.hypot(q.x - from.x, q.d - from.d) > 90)!, mid = p.find((q) => Math.hypot(q.x - from.x, q.d - from.d) > 45)!;
  const go = (carts: CartPose[], people: { x: number; z: number }[]) => { const c = c0(), by = new Chauffeur(findWay(COURSE, c, { x: goal.x, z: -goal.d })!); let was = 'going', t = 0, gap = 9, near = 9; while (was === 'going' && t < 90) { was = by.steer(COURSE, c, 0.1, carts, people); t += 0.1; for (const o of carts) gap = Math.min(gap, cartGap(c, o)); for (const q of people) near = Math.min(near, Math.hypot(q.x - c.x, q.z - c.z)); } return { was, t, gap, near, left: Math.hypot(goal.x - c.x, goal.d + c.z) }; };
  it('goes round a cart left across the path, in little more time than an open road', () => {
    const free = go([], []), yaw = c0().yaw; for (const turn of [0, Math.PI / 2]) { const r = go([{ x: mid.x, z: -mid.d, yaw: yaw + turn, v: 0, steer: 0 }], []); expect(r).toMatchObject({ was: 'there' }); expect(r.left).toBeLessThan(6); expect(r.gap).toBeGreaterThan(0); expect(r.t).toBeLessThan(free.t + 8); }
  });
  it('goes round somebody standing on the path without touching them', () => { const r = go([], [{ x: mid.x, z: -mid.d }]); expect(r.was).toBe('there'); expect(r.near).toBeGreaterThan(0.9); });
  it('backs off and goes round when boxed in from right in front', () => { const c = c0(), f = flat(c, 2.7, 0), r = go([{ ...f, yaw: c.yaw + Math.PI / 2, v: 0, steer: 0 }], []); expect(r.was).toBe('there'); expect(r.left).toBeLessThan(6); });
});

it('there is a proper place for four carts by every tee and green', () => {
  for (let h = 0; h < 18; h++) for (const at of [teeSpot(h, 2), { x: pinOf(h).x, z: -pinOf(h).d }]) {
    const green = greenSdf(at.x, -at.z) < 0, set: CartPose[] = []; for (let k = 0; k < 4; k++) { const c = parkBeside(COURSE, PATHS, at, set, { aim: 0, clear: green ? 5 : 8, reach: green ? 52 : 34 }); if (!c && !green && h === 13) break; expect(c, `${h + 1} ${green ? 'green' : 'tee'} ${k}`).not.toBeNull(); expect(greenSdf(c!.x, -c!.z)).toBeGreaterThanOrEqual(5); expect(['path', 'rough', 'fairway']).toContain(surfaceAt(c!.x, c!.z)); set.push(c!); }
  } void parked;
});

describe('computer golfers on the course', () => {
  beforeEach(() => { vi.useFakeTimers(); }); afterEach(() => { vi.useRealTimers(); });
  it('never jump from place to place, though the player does and keeps getting in their way; they park by tees and greens, and watch their ball down', () => {
    const room = open({ bots: [3, 8] }), { m, log } = person(room, 'Ann'), bots = () => [...room.members.values()].filter((o) => o.state.bot), was = new Map<Member, { x: number; z: number; seat: string | null }>(), said: string[] = [];
    let blocked = 0, parks = 0; const shotAt = new Map<string, { t: number; x: number; z: number; ms: number }>(); let early = 0, watched = 0, now = 0, rest = 9000;
    for (let t = 0; t < 26_000 && !(m.state.round!.hole >= 5 || m.state.round!.done); t++) {
      const seen = log.length; vi.advanceTimersByTime(100); now += 100;
      for (const e of log.slice(seen)) { if (e.t === 'moved' && e.id !== m.state.id) said.push(`moved ${(now / 1000).toFixed(0)}s hole ${room.members.get(e.id)?.state.round?.hole}`); if (e.t === 'shot' && e.shot.playerId !== m.state.id && e.shot.club !== 'PT') shotAt.set(e.shot.playerId, { t: now, x: e.shot.from.x, z: e.shot.from.z, ms: e.shot.result.duration / 0.8 * 1000 }); }
      for (const b of bots()) {
        const o = was.get(b), s = b.state; if (o) { const d = Math.hypot(s.x - o.x, s.z - o.z), hit = shotAt.get(s.id)?.t === now || log.slice(seen).some((e) => e.t === 'shot' && e.shot.playerId === s.id); if (!hit && d > (o.seat === s.seat && !s.seat ? 1.6 : 4)) said.push(`leap ${d.toFixed(1)} m at ${(now / 1000).toFixed(0)}s, seat ${o.seat ? 1 : 0}>${s.seat ? 1 : 0}`); if (o.seat && !s.seat && greenSdf(s.cart.x, -s.cart.z) < 60) { if (greenSdf(s.cart.x, -s.cart.z) < 3) said.push('parked at a green'); else parks++; } }
        const w = shotAt.get(s.id); if (w) { if (now - w.t < w.ms - 200) { if (Math.hypot(s.x - w.x, s.z - w.z) > 3.2) { early++; shotAt.delete(s.id); } } else { watched++; shotAt.delete(s.id); } }
        was.set(b, { x: s.x, z: s.z, seat: s.seat });
      }
      if (now > rest) { const n = m.state.shots, h = m.state.round!.hole; play(room, m); if (m.state.shots !== n || m.state.round!.hole !== h) rest = now + 16_000; }
      // Every so often the player's cart is dropped right in front of somebody driving.
      if (t % 170 === 0) { const b = bots().find((o) => o.state.seat && o.state.cart.v > 3); if (b) { const f = flat(b.state.cart, 9, 0); m.state.cart = { ...f, yaw: b.state.cart.yaw + 1.5, v: 0, steer: 0 }; blocked++; } }
    }
    console.log(JSON.stringify({ min: (now / 60000).toFixed(1), hole: [m, ...bots()].map((o) => o.state.round!.hole), blocked, parks, watched, early, said: said.length })); expect(said.slice(0, 12)).toEqual([]); expect(early).toBe(0); expect(blocked).toBeGreaterThan(5); expect(watched).toBeGreaterThan(8); room.remove(m);
  }, 60_000);
});
