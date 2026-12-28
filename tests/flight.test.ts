import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { botPerson, planShot } from '../shared/bot';
import { pinOf, TWO_CLUBS, MARKERS, nearestTee, onHole, teeOk } from '../shared/course';
import { PALMERA } from '../shared/palmera';
import { cleanRules, cleanTune, matchScore, speakerLoudness, tuneFrom, type GameState, type Rules } from '../shared/game';
import type { ServerMessage } from '../shared/protocol';
import { canConcede, strokesTotal } from '../shared/round';
import { randomGuest } from '../shared/wardrobe';
import { cleanProfile } from '../server/clean';
import { Room, dispatch, type Member } from '../server/room';
const { TEES } = PALMERA;

const sock = () => { const log: ServerMessage[] = []; return { log, readyState: 1, OPEN: 1, send: (t: string) => { log.push(JSON.parse(t)); }, close() { /* nothing */ } }; };
const open = (rules: Partial<Rules>, closed = () => { /* nothing */ }) => new Room('TEST', false, 'course', closed, { finished: () => null, tally: () => undefined, did: () => null }, false, cleanRules(rules));
const person = (room: Room, name: string) => { const s = sock(), m = room.join(s, { name, hand: 'right', cartColour: 'white', outfit: randomGuest() }); return { s, m }; };
/** Plays for a person: goes to the ball, puts it down and hits it whenever the group lets them. */
function play(room: Room, m: Member) {
  const r = m.state.round!; if (r.done || room.flight!.mayPlay(m)) return;
  if (canConcede(r)) { dispatch(room, m, { t: 'round', do: 'concede' }); return; }
  if (r.strokes > 9) { dispatch(room, m, { t: 'round', do: 'pickup' }); return; }
  if (Math.hypot(r.lie.x - m.state.x, r.lie.z - m.state.z) > 2.5) dispatch(room, m, { t: 'round', do: 'go' });
  dispatch(room, m, { t: 'move', x: m.state.x, z: m.state.z, yaw: 0, lift: 0, ball: { ...r.lie } }); if (!m.state.ball) throw new Error('ball refused');
  const p = planShot(r.hole, r.lie, 8, room.windNow()); dispatch(room, m, { t: 'shot', n: m.lastClientShot + 1, club: p.club, aim: p.aim, swing: p.swing, at: room.second });
}
/** Runs the clock until everyone has finished the nine. */
function through(room: Room, people: Member[], each?: () => void, max = 7000) {
  for (let t = 0; t < max; t++) { vi.advanceTimersByTime(1000); each?.(); if ([...room.members.values()].every((m) => m.state.round!.done)) { vi.advanceTimersByTime(12_000); return t; } for (const m of people) play(room, m); }
  throw new Error(`stuck: ${JSON.stringify(room.flight!.state)} ${[...room.members.values()].map((m) => `${m.state.name} ${m.state.round!.hole}/${m.state.round!.strokes}${m.state.round!.wait ? 'w' : ''}`).join(', ')}`);
}
beforeEach(() => { vi.useFakeTimers(); }); afterEach(() => { vi.useRealTimers(); });

describe('playing as a group', () => {
  it('ready golf with computer golfers: they finish the nine and never run ahead of the person', () => {
    const room = open({ bots: [1, 2, 3] }), { m } = person(room, 'Ann'); expect(room.size).toBe(4); let ahead = 0;
    through(room, [m], () => { if (!m.state.round!.done) for (const o of room.members.values()) if (o.state.bot && !o.state.round!.done && o.state.round!.hole > m.state.round!.hole && o.state.round!.strokes) ahead++; });
    expect(ahead).toBe(0); for (const o of room.members.values()) expect(strokesTotal(o.state.round!)).toBeGreaterThan(24);
    dispatch(room, m, { t: 'round', do: 'again' }); for (const o of room.members.values()) expect(o.state.round).toMatchObject({ hole: 0, strokes: 0, done: false });
    room.remove(m); expect(room.size).toBe(0); expect(vi.getTimerCount()).toBeLessThan(12); vi.advanceTimersByTime(20_000); expect(vi.getTimerCount()).toBe(0);
  }, 40_000);

  it('in turn: nobody can hit out of order, and nobody tees off before the hole is finished', () => {
    const room = open({ order: 'turns', bots: [11, 12] }), { m, s } = person(room, 'Ann'), real = room.shot.bind(room); let wrong = 0, shots = 0;
    room.shot = (who: Member, ...a: Parameters<typeof room.shot> extends [unknown, ...infer R] ? R : never) => { const g = room.flight!.state; shots++; if (g.moving || (g.turn && g.turn !== who.state.id) || who.state.round!.hole !== g.hole) wrong++; real(who, ...a); };
    through(room, [m]); expect(wrong).toBe(0); expect(shots).toBeGreaterThan(80);
    // Asking anyway is refused, with the reason.
    dispatch(room, m, { t: 'round', do: 'again' }); vi.advanceTimersByTime(200); const g = room.flight!.state, other = [...room.members.values()].find((o) => o.state.id !== g.turn && !o.state.bot) ?? null;
    if (other) { const r = other.state.round!; dispatch(room, m, { t: 'round', do: 'go' }); dispatch(room, m, { t: 'move', x: m.state.x, z: m.state.z, yaw: 0, lift: 0, ball: r.lie }); real(m, m.lastClientShot + 1, '7I', 0, planShot(0, r.lie, 5).swing, 0); expect(s.log.at(-1)).toMatchObject({ t: 'rejected' }); }
    room.remove(m);
  }, 40_000);

  it('in turn: a computer golfer whose ball lies beside somebody already standing over theirs still plays', () => {
    const room = open({ order: 'turns', bots: [11] }), { m } = person(room, 'Ann'), bot = [...room.members.values()].find((o) => o.state.bot)!, p = pinOf(0), at = (back: number) => ({ x: p.x, z: -p.d + back });
    const near = [70, 76].map(at).map((q) => ({ x: q.x, z: q.z })); [m, bot].forEach((o, i) => { o.state.round = { ...o.state.round!, strokes: 1, lie: near[i] }; }); room.whisk(m, { x: near[0].x + 1, z: near[0].z, yaw: 0 }, m.state.cart); m.state.ball = { ...near[0] }; room.flight!.settle();
    expect(room.flight!.state.turn).toBe(bot.state.id); vi.advanceTimersByTime(90_000); expect(bot.state.round!.strokes + bot.state.round!.hole * 10).toBeGreaterThan(1); room.remove(m);
  });

  it('match play: two sides, a winner or a half on every hole', () => {
    const room = open({ format: 'match', bots: [21] }), { m } = person(room, 'Ann'); through(room, [m]); const g = room.flight!.state;
    expect(Object.values(g.sides!).sort()).toEqual([0, 1]); const them = [...room.members.values()].find((o) => o.state.bot)!, mine = g.sides![m.state.id];
    expect(g.won.filter((w) => w !== null)).toHaveLength(9); g.won.slice(0, 9).forEach((w, h) => { const a = m.state.round!.scores[h]!, b = them.state.round!.scores[h]!; expect(w).toBe(a === b ? 2 : a < b ? mine : 1 - mine); }); room.remove(m);
  }, 40_000);

  it('scramble: the team always has one score, and beats what each would have made alone', () => {
    for (const order of ['ready', 'turns'] as const) {
      const room = open({ format: 'scramble', order, bots: [31, 32, 33] }), { m, s } = person(room, 'Ann'); through(room, [m]);
      const cards = [...room.members.values()].map((o) => JSON.stringify(o.state.round!.scores)); expect(new Set(cards).size).toBe(1); expect(strokesTotal(m.state.round!)).toBeLessThan(38);
      expect(s.log.some((x) => x.t === 'say' && /ball|holed/.test(x.text))).toBe(true); room.remove(m);
    }
  }, 50_000);

  it('somebody who stops playing, leaves or joins late does not break the game', () => {
    const room = open({ order: 'turns' }), a = person(room, 'Ann'), b = person(room, 'Ben'); vi.advanceTimersByTime(100);
    for (let t = 0; t < 400 && a.m.state.round!.hole < 1; t++) { vi.advanceTimersByTime(1000); play(room, a.m); } // Ben never hits
    expect(a.m.state.round!.hole).toBeGreaterThanOrEqual(1); expect(a.s.log.some((x) => x.t === 'say' && x.text.includes('Ben'))).toBe(true);
    const c = person(room, 'Cat'); expect(c.m.state.round!.hole).toBe(room.flight!.state.hole); room.remove(b.m); for (let t = 0; t < 900 && c.m.state.round!.hole < 3; t++) { vi.advanceTimersByTime(1000); play(room, a.m); play(room, c.m); }
    expect(c.m.state.round!.hole).toBeGreaterThanOrEqual(3); room.remove(a.m); room.remove(c.m); expect(room.size).toBe(0);
  }, 40_000);

  it('the match score reads the way golfers say it', () => {
    const N = null; expect(matchScore([0, 0, 2, N, N, N, N, N, N], 0).text).toBe('2 up'); expect(matchScore([0, 0, 2, N, N, N, N, N, N], 1).text).toBe('2 down'); expect(matchScore([2, 2, N, N, N, N, N, N, N], 0).text).toBe('All square');
    expect(matchScore([0, 0, 0, 2, 0, 0, N, N, N], 0)).toMatchObject({ over: true, text: 'Won 5 & 3' }); expect(matchScore([0, 1, 2, 2, 2, 2, 2, 2, 2], 1).text).toBe('Match halved'); expect(matchScore([0, 1, 2, 2, 2, 2, 2, 2, 1], 0).text).toBe('Lost 1 up');
  });
});

describe('computer golfers', () => {
  it('are the same person for the same number, and come in every standard', () => {
    expect(botPerson(77)).toEqual(botPerson(77)); const h = Array.from({ length: 300 }, (_, i) => botPerson(i * 7919).handicap); expect(h.filter((v) => v < 9.5).length).toBeGreaterThan(60); expect(h.filter((v) => v > 20).length).toBeGreaterThan(60); expect(Math.max(...h)).toBeLessThanOrEqual(36); expect(Math.min(...h)).toBeGreaterThanOrEqual(0);
  });
});

describe('teeing up', () => {
  it('is allowed up to two club-lengths behind the markers and no further', () => {
    for (let h = 0; h < 9; h++) {
      const at = (a: number, s = 0) => { const p = onHole(h, a, s); return [p.x, -p.d] as const; }; void TEES;
      expect(teeOk(h, ...at(MARKERS.ahead - 0.1))).toBe(true); expect(teeOk(h, ...at(MARKERS.ahead - TWO_CLUBS + 0.05))).toBe(true); expect(teeOk(h, ...at(MARKERS.ahead - TWO_CLUBS - 0.1))).toBe(false); expect(teeOk(h, ...at(MARKERS.ahead + 0.1))).toBe(false);
      const back = nearestTee(h, ...at(-8)); expect(teeOk(h, back.x, back.z)).toBe(true);
    }
    expect(TWO_CLUBS).toBeGreaterThan(2.2); expect(TWO_CLUBS).toBeLessThan(2.4);
  });
});

describe('the speaker in the cart', () => {
  it('reads every kind of YouTube link and nothing else', () => {
    const id = 'dQw4w9WgXcQ'; for (const u of [id, `https://www.youtube.com/watch?v=${id}&t=30s`, `https://youtu.be/${id}?si=abc`, `youtube.com/shorts/${id}`, `https://music.youtube.com/watch?v=${id}&list=RDAMVM${id}`, `https://m.youtube.com/watch?v=${id}`]) expect(tuneFrom(u)).toEqual({ src: 'youtube', id });
    expect(tuneFrom('https://www.youtube.com/playlist?list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf')).toEqual({ src: 'list', id: 'PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf' });
    for (const u of ['', 'hello', 'https://evil.com/watch?v=dQw4w9WgXcQ', 'https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ', 'javascript:alert(1)']) expect(tuneFrom(u)).toBeNull(); expect(cleanTune({ src: 'youtube', id: '"><script>' })).toBeNull();
  });
  it('fades with distance to nothing', () => { let last = 2; for (let d = 0; d < 60; d += 1) { const v = speakerLoudness(d); expect(v).toBeLessThanOrEqual(last); last = v; } expect(speakerLoudness(0)).toBe(1); expect(speakerLoudness(10)).toBeLessThan(0.5); expect(speakerLoudness(47)).toBe(0); });
  it('answers to whoever sits in the cart, or its owner beside it, and to nobody else', () => {
    const room = open({}), a = person(room, 'Ann'), b = person(room, 'Ben'), on = () => a.m.state.music; const put = (m: Member, play: unknown) => { vi.advanceTimersByTime(500); room.music(m, a.m.state.id, play); };
    put(b.m, { src: 'radio', id: 'bossa' }); expect(on()).toBeNull(); a.m.state.x = a.m.state.cart.x + 1.5; a.m.state.z = a.m.state.cart.z; put(a.m, { src: 'radio', id: 'bossa' }); expect(on()).toBeNull(); // the standard cart has no radio
    a.m.state.stuff = { radio: 'radio:dash:#c9a24a' }; put(a.m, { src: 'radio', id: 'bossa' }); expect(on()).toMatchObject({ src: 'radio', id: 'bossa' }); expect(b.s.log.at(-1)).toMatchObject({ t: 'music', id: a.m.state.id });
    b.m.state.x = a.m.state.x; b.m.state.z = a.m.state.z; room.seat(b.m, a.m.state.id); put(b.m, null); expect(on()).toBeNull(); put(b.m, { src: 'youtube', id: 'nope' }); expect(on()).toBeNull(); room.remove(a.m); room.remove(b.m);
  });
});

describe('guests and members', () => {
  it('only members bring clothes from the wardrobe', () => {
    const look = { name: 'Zed', hand: 'left', cartColour: 'navy', outfit: { figure: 'female', shirt: '#e8b33f', trousers: '#4a5a3a', top: 'sweater', bottom: 'baggy', hat: 'beanie', hairstyle: 'afro', glasses: 'round', face: 'mad' } };
    expect(cleanProfile(look, ['*']).outfit).toMatchObject({ top: 'sweater', bottom: 'baggy', hat: 'beanie', hairstyle: 'afro', glasses: 'round', face: 'mad', shirt: '#e8b33f' }); const g = cleanProfile(look, null); expect(g).toMatchObject({ name: 'Zed', hand: 'left', cartColour: 'white' }); expect(g.outfit).toMatchObject({ figure: 'female', top: 'tee', shirt: '#f6f5f1', hat: 'none', glasses: 'none', glove: 'none', shoes: 'derby' }); expect(cleanProfile(look, []).outfit).toMatchObject({ hairstyle: 'afro', face: 'mad', top: 'tee', bottom: 'trousers', hat: 'none', glasses: 'none' });
    expect(cleanProfile({ outfit: { figure: 'male', bottom: 'skirt', hat: 'crown', top: 7 } }, ['*']).outfit).toMatchObject({ bottom: 'trousers', hat: 'flat', top: 'polo' });
  });
  const _g: GameState | null = null; void _g;
});
