import { describe, expect, it } from 'vitest';
import { CLUBS, type ClubId } from '../shared/clubs';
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
    const d = CLUBS.map((c) => CLUB_DISTANCE[c.id]);
    for (let i = 1; i < d.length; i++) expect(d[i]).toBeLessThan(d[i - 1]);
    expect(CLUB_DISTANCE.DR).toBeGreaterThan(245); expect(CLUB_DISTANCE.DR).toBeLessThan(295);
    expect(CLUB_DISTANCE['7I']).toBeGreaterThan(150); expect(CLUB_DISTANCE['7I']).toBeLessThan(185);
    expect(CLUB_DISTANCE.SW).toBeLessThan(105);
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
  it('the same mistake mirrors between right and left handers', () => {
    const r = hit('5I', { path: 12 }, 'right'), l = hit('5I', { path: 12 }, 'left');
    expect(r.grade.launch.azimuthDeg).toBeGreaterThan(1);
    expect(l.grade.launch.azimuthDeg).toBeCloseTo(-r.grade.launch.azimuthDeg, 10);
    expect(l.grade.launch.sidespin).toBeCloseTo(-r.grade.launch.sidespin, 10);
  });
  it('the driver punishes a crooked swing more than a wedge', () =>
    expect(evaluateSwing({ ...pureSwing(), path: 14 }, 'DR', 'right', 0).launch.azimuthDeg).toBeGreaterThan(evaluateSwing({ ...pureSwing(), path: 14 }, 'SW', 'right', 0).launch.azimuthDeg * 1.5));
  it('aim turns the shot', () => expect(hit('7I', {}, 'right', 15).rest.x).toBeGreaterThan(30));
});

describe('range', () => {
  it('every flag stands on its own green', () => { for (const t of TARGETS) expect(surfaceAt(t.x, -t.d)).toBe('green'); });
  it('nothing grows on greens or in bunkers', () => { for (const p of PALMS) expect(['green', 'sand', 'water', 'tee']).not.toContain(surfaceAt(p.x, p.z)); });
});
