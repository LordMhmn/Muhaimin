import { afterEach, describe, expect, it, vi } from 'vitest';
import { CARDS, courseOf, lineOfPlay, onHole, pinOf, siteOf, teeSpot } from '../shared/course';
import { PLAYERS_MAX, cleanRules } from '../shared/game';
import type { CartPose } from '../shared/cart';
import { litAt } from '../shared/hours';
import { DEG } from '../shared/math';
import type { Profile } from '../shared/protocol';
import { parkByTee } from '../shared/route';
import { randomGuest } from '../shared/wardrobe';
import { Room } from '../server/room';
import { plansFor } from '../src/game/bookPages';
import { prepare, ready, work } from '../src/game/charts';
import { FRINGE } from '../shared/range';

afterEach(() => vi.useRealTimers());
describe('from every tee', () => {
  const holes = CARDS.map((_, h) => h);
  it('no tree and no tall bush stands between the player and the drive', () => { for (const h of holes) {
    const c = courseOf(siteOf(h)), t = teeSpot(h, 2), a = lineOfPlay(h, t.x, t.z) * DEG, s = Math.sin(a), k = -Math.cos(a), far = Math.min(200, Math.hypot(pinOf(h).x - t.x, pinOf(h).d + t.z)), eye = c.groundHeight(t.x, t.z) + 1.6;
    const lane = (x: number, z: number) => ({ along: (x - t.x) * s + (z - t.z) * k, side: Math.abs((z - t.z) * s - (x - t.x) * k) });
    for (const o of c.TREES) { const p = lane(o.x + o.leanX, o.z + o.leanZ); if (p.along > 0 && p.along < far) expect(p.side - (o.crown ?? 2), `hole ${h + 1}, tree at ${p.along.toFixed(0)} m`).toBeGreaterThan(4); }
    for (const o of c.BUSHES) { const p = lane(o.x, o.z); if (p.along > 0 && p.along < 30 && p.side < 3) expect(o.y + o.h, `hole ${h + 1}, bush at ${p.along.toFixed(0)} m`).toBeLessThan(eye + 0.4); }
  } });
  it('the way to the green is open too, but for the three trees that are meant to be there', () => { for (const h of holes) { const c = courseOf(siteOf(h)), mid = onHole(h, CARDS[h].length / 2, 0), near = c.TREES.filter((o) => Math.hypot(o.x - mid.x, o.z + mid.d) < CARDS[h].length); let least = 99; for (let a = 60; a < CARDS[h].length - 10; a += 6) { const p = onHole(h, a, 0); for (const o of near) least = Math.min(least, Math.hypot(o.x + o.leanX - p.x, o.z + o.leanZ + p.d) - (o.crown ?? 2)); } expect(least, `hole ${h + 1}`).toBeGreaterThan(2); } });
  it('four carts wait beside or behind it, never on it or in front', () => { for (const h of holes) {
    const c = courseOf(siteOf(h)), v = c.COURSE, others: CartPose[] = []; for (let i = 0; i < 4; i++) { const t = teeSpot(h, i), a = lineOfPlay(h, t.x, t.z) * DEG, p = parkByTee(v, c.PATHS, t, a, others)!; expect(p, `hole ${h + 1}`).not.toBeNull(); others.push(p);
      expect((p.x - t.x) * Math.sin(a) - (p.z - t.z) * Math.cos(a), `hole ${h + 1}`).toBeLessThan(1.5); expect(c.teeSdf(p.x, -p.z), `hole ${h + 1}`).toBeGreaterThan(1.2); expect(Math.hypot(p.x - t.x, p.z - t.z)).toBeGreaterThan(5); }
  } });
});
describe('what has been taken away', () => { it('leaves no trunk behind that cannot be seen', () => { for (const s of [0, 1, 2] as const) { const c = courseOf(s); let n = 0; for (const t of c.TREES) if (c.COURSE.solidsNear(t.x, t.z).some((o) => Math.hypot(o.x - t.x, o.z - t.z) < 0.01)) n++; expect(n).toBe(c.TREES.length); for (const f of c.FLOODS) for (const o of c.COURSE.solidsNear(f.x, f.z)) if (o.r && o.r > 0.17 && o.r < 1.2 && Math.hypot(o.x - f.x, o.z - f.z) < 6) expect(c.TREES.some((t) => Math.hypot(t.x - o.x, t.z - o.z) < 0.01) || c.FLOODS.some((g) => Math.hypot(g.x - o.x, g.z - o.z) < 0.01), `course ${s}`).toBe(true); } }); });
describe('after dark', () => {
  it('every tee and green of every course is as well lit as at Palmera, and no lamp is inside a tree', () => { for (const h of CARDS.map((_, i) => i)) {
    const c = courseOf(siteOf(h)), t = teeSpot(h, 1), p = pinOf(h); expect(litAt(c.FLOODS, t.x, t.z), `tee ${h + 1}`).toBeGreaterThan(0.45); for (let k = 0; k < 8; k++) expect(litAt(c.FLOODS, p.x + Math.cos(k * 0.785) * 5, -p.d + Math.sin(k * 0.785) * 5), `green ${h + 1}`).toBeGreaterThan(0.4);
  } for (const s of [1, 2] as const) { const c = courseOf(s); for (const f of c.FLOODS) for (const t of c.TREES.filter((o) => Math.hypot(o.x - f.x, o.z - f.z) < 9)) { const r = t.crown ?? 2, up = f.y + f.h - t.y - t.height; expect(Math.hypot(t.x + t.leanX - f.x, t.z + t.leanZ - f.z) < r && Math.abs(up) < r).toBe(false); } } });
});
describe('the woods of the newer courses', () => {
  it('are of every height, from seedlings to giants, with no two stands alike', () => { for (const s of [1, 2] as const) { const h = courseOf(s).TREES.map((t) => t.height).sort((a, b) => a - b), at = (k: number) => h[Math.floor(k * (h.length - 1))]; expect(at(0.9) / at(0.1)).toBeGreaterThan(3); expect(at(1)).toBeGreaterThan(25); } });
});
describe('Ready golf', () => {
  const profile: Profile = { name: 'Wes', hand: 'right', cartColour: 'white', outfit: randomGuest() }, sock = () => ({ readyState: 1, OPEN: 1, close: () => undefined, send: () => undefined });
  const offTheTee = (order: 'ready' | 'turns') => { vi.useFakeTimers(); const r = new Room('READ', false, 'course', () => undefined, { finished: () => null, tally: () => undefined, did: () => null }, false, cleanRules({ bots: [11, 12, 13, 14], order }, PLAYERS_MAX)), f = r.flight!, hit = f.hit.bind(f), at: number[] = []; f.hit = (m, before, next, shot) => { if (before.hole === 0 && !before.strokes) at.push(Date.now()); return hit(m, before, next, shot); }; r.join(sock(), profile, null, true); for (let i = 0; i < 600 && at.length < 4; i++) vi.advanceTimersByTime(250); f.close(); vi.useRealTimers(); return at; };
  it('computer golfers tee off one after another without watching each ball land', () => { const ready = offTheTee('ready'), turns = offTheTee('turns'); expect(ready).toHaveLength(4); expect(turns).toHaveLength(4); expect(ready[3] - ready[0]).toBeLessThan(40_000); expect(ready[3] - ready[0]).toBeLessThan((turns[3] - turns[0]) * 0.7); }, 30_000);
});
describe('the yardage book', () => {
  it('works out the plans of a nine in slices, the hole being played first', () => { const all = plansFor(1, 20); expect(all.map((p) => p.key)).toEqual(['h20', 'headout', 'h21', 'h22', 'h23', 'h24', 'h25', 'h26', 'h18', 'h19']); prepare(all.slice(0, 1)); expect(ready(all[0])).toBe(false); let n = 0, got = null; while (!got && n++ < 5000) got = work(2); expect(got).toBe('h20'); expect(n).toBeGreaterThan(2); expect(ready(all[0])).toBe(true); });

  it('rings every green with fringe, broken only where a bunker cuts in', () => {
    for (const site of [0, 1, 2] as const) {
      const c = courseOf(site);
      c.PINS.forEach((p, i) => {
        let whole = 0; for (let a = 0; a < 72; a++) {
          const u = Math.cos(a * (Math.PI / 36)), v = Math.sin(a * (Math.PI / 36)); let r = 0; while (r < 40 && c.greenSdf(p.x + u * r, p.d + v * r) < 0.05) r += 0.1;
          if ([0.3, 0.7, FRINGE - 0.2].every((o) => { const on = c.surfaceAt(p.x + u * (r + o), -(p.d + v * (r + o))); if (on !== 'fairway' && on !== 'green') expect(on, `course ${site}, hole ${i + 1}`).toBe('sand'); return on !== 'sand'; })) whole++;
        }
        expect(whole / 72, `course ${site}, hole ${i + 1}`).toBeGreaterThan(0.7);
      });
    }
  });
});
