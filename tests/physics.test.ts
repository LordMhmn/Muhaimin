import { describe, expect, it } from 'vitest';
import { CORE, CLUBS, type ClubId } from '../shared/clubs';
import { BallSim, simulateShot, type BallEvent, type Launch } from '../shared/physics';
import { BUNKERS, PALMS, POND, SEA_LEVEL, TARGETS, groundHeight, surfaceAt } from '../shared/range';
import { CLUB_DISTANCE, ballOrigin, evaluateSwing, pureSwing, type Hand, type SwingInput } from '../shared/swing';

const hit = (club: ClubId, o: Partial<SwingInput> = {}, hand: Hand = 'right', aim = 0, bay = 4) => {
  const grade = evaluateSwing({ ...pureSwing(), ...o }, club, hand, aim);
  return { grade, ...simulateShot(grade.launch, ballOrigin(bay, club), aim) };
};

describe('ball flight', () => {
  const launch: Launch = { speed: 60, launchDeg: 14, azimuthDeg: 0, backspin: 4000, sidespin: 0 };
  const at = (l: Partial<Launch>) => simulateShot({ ...launch, ...l }, ballOrigin(4, '7I'), 0);

  it('is deterministic, so every player sees the same shot', () => expect(at({})).toEqual(at({})));
  it('air resistance keeps the ball well short of the vacuum distance', () => {
    const vacuum = (60 ** 2 * Math.sin((28 * Math.PI) / 180)) / 9.81;
    const noLift = at({ backspin: 0 });
    expect(noLift.carry).toBeLessThan(vacuum * 0.85);
  });
  it('backspin lifts the ball higher', () => expect(at({ backspin: 6000 }).apex).toBeGreaterThan(at({ backspin: 500 }).apex + 5));
  it('sidespin curves it the right way', () => {
    expect(at({ sidespin: 1500 }).offline).toBeGreaterThan(8);
    expect(at({ sidespin: -1500 }).offline).toBeLessThan(-8);
  });
  it('bounces with less energy each time, then rolls to rest on the ground', () => {
    const sim = new BallSim(evaluateSwing(pureSwing(), 'DR', 'right', 0).launch, ballOrigin(4, 'DR'));
    const bounces: BallEvent[] = []; let rolled = false;
    sim.onEvent = (e) => { if (e.type === 'bounce') bounces.push(e); };
    while (!sim.done) { sim.step(); rolled ||= sim.phase === 'roll'; }
    expect(bounces.length).toBeGreaterThanOrEqual(3);
    expect(bounces[1].speed).toBeLessThan(bounces[0].speed * 0.6);
    expect(rolled).toBe(true);
    expect(sim.phase).toBe('rest');
    expect(sim.pos.y - groundHeight(sim.pos.x, sim.pos.z)).toBeCloseTo(0.021, 2);
  });
  it('never falls through or comes to rest off the ground, from any bay in any direction', () => {
    for (const c of CLUBS) for (const aim of [-35, -12, 0, 17, 35]) for (const bay of [0, 9]) {
      const r = hit(c.id, {}, 'right', aim, bay);
      expect(Number.isFinite(r.total)).toBe(true);
      expect(r.duration).toBeLessThan(40);
      if (r.surface !== 'water') expect(Math.abs(r.rest.y - groundHeight(r.rest.x, r.rest.z))).toBeLessThan(0.05);
      else expect(r.rest.y).toBeGreaterThanOrEqual(SEA_LEVEL);
    }
  });
  it('really bounces: visible hops on turf, higher on a cart path, a thud in sand, and wedges check up', () => {
    const on = (surface: 'fairway' | 'green' | 'path' | 'sand' | 'rough', club: 'DR' | '7I' | 'SW') => {
      const g = { height: () => 0, normal: () => ({ x: 0, y: 1, z: 0 }), surface: () => surface, waterLevel: () => -99, trunks: [], trunksNear: () => [] }, s = new BallSim(evaluateSwing(pureSwing(), club, 'right', 0).launch, { x: 0, y: 0.02, z: 0 }, g);
      let hops = 0, top = 0; s.onEvent = (e) => { if (e.type === 'bounce') hops++; }; while (!s.done) { s.step(); if (hops === 1) top = Math.max(top, s.pos.y); } return { top, hops, run: s.distance - s.carry! };
    };
    for (const s of ['fairway', 'green'] as const) for (const c of ['DR', '7I', 'SW'] as const) { const r = on(s, c); expect(r.top).toBeGreaterThan(0.5); expect(r.top).toBeLessThan(3); expect(r.hops).toBeGreaterThanOrEqual(3); }
    expect(on('path', '7I').top).toBeGreaterThan(on('fairway', '7I').top * 2); expect(on('rough', '7I').top).toBeLessThan(on('fairway', '7I').top * 0.5); expect(on('sand', '7I').top).toBeLessThan(0.12);
    expect(on('fairway', 'DR').run).toBeGreaterThan(15); expect(on('fairway', 'DR').run).toBeLessThan(32); expect(on('green', 'SW').run).toBeLessThan(4);
  });
  it('sand kills the roll', () => {
    const b = BUNKERS[3];
    const o = { x: b.x, y: groundHeight(b.x, -b.d) + 6, z: -b.d };
    const r = simulateShot({ speed: 6, launchDeg: -80, azimuthDeg: 0, backspin: 0, sidespin: 0 }, o, 0);
    expect(r.surface).toBe('sand');
    expect(r.total).toBeLessThan(2.2);
  });
  it('the pond swallows balls', () => {
    const o = { x: POND.x, y: 5, z: -POND.d };
    expect(simulateShot({ speed: 3, launchDeg: -80, azimuthDeg: 0, backspin: 0, sidespin: 0 }, o, 0).surface).toBe('water');
  });
  it('palm trunks are solid', () => {
    const p = PALMS[4], y = p.y + 1.2, o = { x: p.x, y, z: p.z + 3 };
    const sim = new BallSim({ speed: 30, launchDeg: 0, azimuthDeg: 0, backspin: 0, sidespin: 0 }, o);
    let hitTrunk = false; sim.onEvent = (e) => { hitTrunk ||= e.type === 'trunk'; };
    while (!sim.done) sim.step();
    expect(hitTrunk).toBe(true);
  });
});

describe('clubs', () => {
  it('full swings are ordered from driver to putter at believable distances', () => {
    // The seven wood and the hybrids overlap, as they do in real bags.
    const d = CORE.map((c) => CLUB_DISTANCE[c.id]);
    for (let i = 1; i < d.length; i++) expect(d[i]).toBeLessThan(d[i - 1]);
    expect(CLUB_DISTANCE.DR).toBeGreaterThan(215); expect(CLUB_DISTANCE.DR).toBeLessThan(250);
    expect(CLUB_DISTANCE['7I']).toBeGreaterThan(145); expect(CLUB_DISTANCE['7I']).toBeLessThan(165);
    expect(CLUB_DISTANCE.SW).toBeLessThan(95);
  });
  it('the distance on a club is what it carries on level ground, without any roll', () => {
    const flat = { height: () => 0, normal: () => ({ x: 0, y: 1, z: 0 }), surface: () => 'fairway' as const, waterLevel: () => -99, trunks: [], trunksNear: () => [] };
    for (const c of CLUBS) if (c.kind !== 'putter') {
      const r = simulateShot(evaluateSwing(pureSwing(), c.id, 'right', 0).launch, ballOrigin(4, c.id), 0, flat);
      expect(CLUB_DISTANCE[c.id]).toBeCloseTo(r.carry, 6); if (c.id !== 'LW') expect(r.total).toBeGreaterThan(r.carry); // a lob wedge may spin back
    }
  });
  it('wedges fly higher relative to distance and roll less than woods', () => {
    const sw = hit('SW'), w = hit('3W');
    expect(sw.apex / sw.carry).toBeGreaterThan(w.apex / w.carry);
  });
  it('the putter rolls and never flies', () => { const p = hit('PT'); expect(p.apex).toBeLessThan(0.1); expect(p.total).toBeGreaterThan(8); });
});

describe('swing', () => {
  it('longer swipes hit further', () => {
    const t = [0.3, 0.5, 0.75, 1].map((length) => hit('7I', { length, speed: 2.2 + 2.4 * length }).carry);
    for (let i = 1; i < t.length; i++) expect(t[i]).toBeGreaterThan(t[i - 1] + 10);
  });
  it('swinging as hard as possible does not beat a controlled swing', () => {
    const wild = hit('DR', { length: 3, speed: 40 }), pure = hit('DR');
    expect(wild.grade.quality).toBeLessThan(0.5);
    expect(wild.carry).toBeLessThan(pure.carry);
    expect(Math.abs(wild.offline)).toBeGreaterThan(Math.abs(pure.offline) + 8);
  });
  it('a lazy swipe loses distance', () => expect(hit('7I', { speed: 0.9 }).total).toBeLessThan(hit('7I').total * 0.8));
  it('swinging out draws the ball, across fades it, and too much of either hooks or slices', () => {
    for (const club of ['DR', '5I', '7I'] as const) {
      const far = { Draw: 0, Hook: 0, Fade: 0, Slice: 0 };
      for (const [path, shape, side] of [[6.5, 'Draw', -1], [14, 'Hook', -1], [-6.5, 'Fade', 1], [-14, 'Slice', 1]] as const) {
        const r = hit(club, { path }); expect(r.grade.shape).toBe(shape);
        // Starts on one side of the line, comes back across it.
        expect(Math.sign(r.grade.launch.azimuthDeg)).toBe(-side); expect(Math.sign(r.grade.launch.sidespin)).toBe(side); far[shape] = r.offline * side;
      }
      expect(far.Draw).toBeLessThan(13); expect(far.Fade).toBeLessThan(13); expect(far.Hook).toBeGreaterThan(far.Draw + 3); expect(far.Slice).toBeGreaterThan(far.Fade + 3);
    }
    expect(hit('7I').grade.shape).toBe('Straight');
  });
  it('the curve can be seen: a draw bows several metres off a straight line, a hook further, and a draw ends near the target', () => {
    for (const club of ['DR', '5I', '7I'] as const) { const bow = (path: number) => { const sim = new BallSim(evaluateSwing({ ...pureSwing(), path }, club, 'right', 0).launch, ballOrigin(4, club)), o = { ...sim.pos }, pts: { x: number; z: number }[] = []; while (!sim.done && sim.carry === null) { sim.step(); pts.push({ ...sim.pos }); } const e = pts[pts.length - 1], l = Math.hypot(e.x - o.x, e.z - o.z); return { bow: Math.max(...pts.map((q) => Math.abs((q.x - o.x) * (e.z - o.z) - (q.z - o.z) * (e.x - o.x)) / l)), side: Math.abs(e.x - o.x) }; };
      expect(bow(6.5).bow).toBeGreaterThan(5); expect(bow(6.5).side).toBeLessThan(9); expect(bow(14).bow).toBeGreaterThan(bow(6.5).bow * 1.4); expect(bow(0).bow).toBeLessThan(0.2); }
  });
  it('a controlled draw or fade is still a pure strike; a hook is not', () => {
    expect(hit('DR', { path: 6.5 }).grade.quality).toBeGreaterThan(0.97); expect(hit('DR', { path: 14 }).grade.quality).toBeLessThan(hit('DR').grade.quality - 0.05);
  });
  it('shapes mirror between right and left handers', () => {
    const r = hit('5I', { path: 12 }, 'right'), l = hit('5I', { path: 12 }, 'left');
    expect(l.grade.shape).toBe(r.grade.shape);
    expect(l.grade.launch.azimuthDeg).toBeCloseTo(-r.grade.launch.azimuthDeg, 10);
    expect(l.grade.launch.sidespin).toBeCloseTo(-r.grade.launch.sidespin, 10);
  });
  it('the driver punishes a crooked swing more than a wedge', () =>
    expect(Math.abs(hit('DR', { path: 16 }).offline)).toBeGreaterThan(Math.abs(hit('SW', { path: 16 }).offline) * 3));
  it('aim turns the shot', () => expect(hit('7I', {}, 'right', 15).rest.x).toBeGreaterThan(30));
});

describe('range', () => {
  it('every flag stands on its own green', () => { for (const t of TARGETS) expect(surfaceAt(t.x, -t.d)).toBe('green'); });
  it('nothing grows on greens or in bunkers', () => { for (const p of PALMS) expect(['green', 'sand', 'water', 'tee']).not.toContain(surfaceAt(p.x, p.z)); });
});
