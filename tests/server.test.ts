import { spawn, type ChildProcess } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { PROTOCOL, type ClientMessage, type Profile, type ServerMessage } from '../shared/protocol';
import { pureSwing } from '../shared/swing';
import { nearestTee, onHole } from '../shared/course';

const PORT = 18787;
let server: ChildProcess;
beforeAll(async () => {
  server = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { env: { ...process.env, PORT: String(PORT), BEAT_MS: '500', OVERLAP_MS: '0', DATABASE_URL: '', DATA_FILE: join(tmpdir(), `palmera-rooms-${process.pid}.json`) }, stdio: 'pipe' });
  await new Promise<void>((ok, no) => { server.stdout!.on('data', (d) => String(d).includes('listening') && ok()); server.on('exit', () => no(new Error('server exited'))); });
}, 20000);
afterAll(() => { server.removeAllListeners('exit'); server.kill(); });

type Of<T extends ServerMessage['t']> = Extract<ServerMessage, { t: T }>;
class Client {
  log: ServerMessage[] = []; private wake = new Set<() => void>(); ws = new WebSocket(`ws://localhost:${PORT}/ws`);
  answers = true;
  constructor() { this.ws.on('message', (raw) => { const m = JSON.parse(String(raw)) as ServerMessage; if (m.t === 'beat') { if (this.answers) this.send({ t: 'beat' }); return; } this.log.push(m); this.wake.forEach((w) => w()); }); }
  async join(name: string, mode: 'quick' | 'create' | 'code', code?: string, token?: string, venue: 'range' | 'course' = 'range') {
    if (this.ws.readyState !== WebSocket.OPEN) await new Promise((r) => this.ws.once('open', r));
    this.send({ t: 'join', v: PROTOCOL, mode, venue, code, token, profile: { name, hand: 'right', outfit: { shirt: '#112233', trousers: '#112233', cap: '#112233', skin: '#112233', hair: '#112233', figure: 'female' } as Profile['outfit'], cartColour: 'navy' } });
    return this;
  }
  send(m: ClientMessage) { this.ws.send(JSON.stringify(m)); }
  /** Waits for (and consumes) the next message of a type. */
  next<T extends ServerMessage['t']>(t: T, ms = 3000): Promise<Of<T>> {
    return new Promise((ok, no) => {
      const look = () => { const i = this.log.findIndex((m) => m.t === t); if (i < 0) return; clearTimeout(timer); this.wake.delete(look); ok(this.log.splice(i, 1)[0] as Of<T>); };
      const timer = setTimeout(() => { this.wake.delete(look); no(new Error(`no "${t}" message`)); }, ms);
      this.wake.add(look); look();
    });
  }
  close() { this.ws.close(); }
}
describe('the door', () => {
  it('tells any page that the game is awake, and marks its own page as the game', async () => {
    const h = await fetch(`http://localhost:${PORT}/health`); expect(h.headers.get('access-control-allow-origin')).toBe('*'); expect((await h.json()).ok).toBe(true);
    const p = await fetch(`http://localhost:${PORT}/`); if (p.ok) expect(p.headers.get('x-concede')).toBe('1');
    expect((await fetch(`http://localhost:${PORT}/api/me`)).headers.get('access-control-allow-origin')).toBeNull();
  });
});
const shot = (n: number): ClientMessage => ({ t: 'shot', n, club: 'DR', aim: 0, swing: pureSwing(), at: 0 });
/** Puts a ball down on the player's own bay. */
const tee = (c: Client, w: Of<'welcome'>) => { const p = w.players.find((x) => x.id === w.you)!; c.send({ t: 'move', x: p.x, z: p.z, yaw: 0, lift: 0, ball: { x: p.x, z: 0 } }); };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('multiplayer server', () => {
  it('shares presence, club changes, poses and shots, then departures', async () => {
    const a = await new Client().join('Ann', 'create'), wa = await a.next('welcome');
    expect(wa.isPublic).toBe(false);
    const b = await new Client().join('Ann', 'code', wa.room.toLowerCase()), wb = await b.next('welcome');
    expect(wb.players).toHaveLength(2);
    expect(new Set(wb.players.map((p) => p.bay)).size).toBe(2);
    expect((await a.next('joined')).player.name).toBe('Ann 2'); // duplicate names stay distinguishable

    b.send({ t: 'set', club: 'SW', aim: 90 });
    expect(await a.next('player')).toMatchObject({ id: wb.you, club: 'SW', aim: 90 });
    b.send({ t: 'pose', s: -0.5 });
    expect((await a.next('pose')).s).toBe(-0.5);

    tee(b, wb); expect(await a.next('move')).toMatchObject({ id: wb.you, ball: { z: 0 } });
    b.send(shot(1));
    const [sa, sb] = [await a.next('shot'), await b.next('shot')];
    expect(sa).toEqual(sb);
    expect(sa.shot).toMatchObject({ playerId: wb.you, clientShot: 1, shots: 1, club: 'DR' });
    expect(sa.shot.result.total).toBeGreaterThan(220);

    b.send({ t: 'leave' });
    expect((await a.next('left')).id).toBe(wb.you);
    a.close(); b.close();
  });

  it('refuses duplicate, rapid and forged shots', async () => {
    const a = await new Client().join('Cheat', 'create'), w = await a.next('welcome');
    a.send(shot(1)); expect((await a.next('rejected')).reason).toBe('no-ball'); tee(a, w);
    a.send(shot(1)); await a.next('shot');
    a.send(shot(1)); expect((await a.next('rejected')).reason).toBe('duplicate');
    a.send(shot(2)); expect((await a.next('rejected')).reason).toBe('too-soon');
    a.send({ t: 'shot', n: 3, club: 'XX', aim: 0, swing: { length: 'far' } } as unknown as ClientMessage);
    expect((await a.next('rejected')).reason).toBe('invalid');
    a.ws.send('not json'); a.ws.send('null'); a.ws.send('[]');
    a.send({ t: 'ping', c: 7 }); expect((await a.next('pong')).c).toBe(7);
    a.close();
  });

  it('shares walking, and refuses teleporting, walls and bad ball spots', async () => {
    const a = await new Client().join('Walker', 'create'), w = await a.next('welcome'), b = await new Client().join('Other', 'code', w.room), wb = await b.next('welcome');
    const me = w.players[0], at = { yaw: 10, lift: 0, ball: null };
    a.send({ t: 'move', ...at, x: me.x + 1, z: me.z - 3, lift: 0.4 }); expect(await b.next('move')).toMatchObject({ id: w.you, x: me.x + 1, z: me.z - 3, yaw: 10, lift: 0.4 });
    a.send({ t: 'move', ...at, x: me.x, z: -200 }); expect(await a.next('placed')).toMatchObject({ reason: 'too-far', x: me.x + 1 });
    a.send({ t: 'move', ...at, x: me.x + 1.12, z: -1 }); expect((await a.next('placed')).reason).toBe('blocked');
    a.send({ t: 'move', ...at, x: me.x + 1, z: me.z - 3, ball: { x: me.x + 1, z: -30 } }); expect((await a.next('placed')).reason).toBe('Too far away');
    tee(b, wb); await a.next('move'); const other = wb.players.find((p) => p.id === wb.you)!;
    a.send({ t: 'move', ...at, x: other.x - 1, z: 1, ball: { x: other.x + 0.5, z: 0 } }); expect((await a.next('placed')).reason).toMatch(/another ball|too-far/);
    a.send({ t: 'move', x: 'here' } as unknown as ClientMessage); a.send({ t: 'ping', c: 1 }); await a.next('pong');
    a.close(); b.close();
  });

  it('holds the bay through a dropped connection', async () => {
    const a = await new Client().join('Host', 'create'), w = await a.next('welcome');
    const b = await new Client().join('Drop', 'code', w.room), wb = await b.next('welcome');
    tee(b, wb); b.send(shot(1)); await b.next('shot');
    b.ws.terminate();
    expect(await a.next('player')).toMatchObject({ id: wb.you, connected: false });
    const c = await new Client().join('Drop', 'code', w.room, wb.token), wc = await c.next('welcome');
    expect(wc.you).toBe(wb.you);
    expect(wc.players).toHaveLength(2);
    expect(wc.players.find((p) => p.id === wc.you)).toMatchObject({ shots: 1, connected: true, bay: wb.players.find((p) => p.id === wb.you)!.bay });
    expect(wc.live).toHaveLength(1); // still in the air
    // Opening the same seat twice retires the older tab instead of cloning the player.
    const d = await new Client().join('Drop', 'code', w.room, wb.token); await d.next('welcome');
    expect((await c.next('error')).code).toBe('replaced');
    await wait(150);
    d.send({ t: 'pose', s: -1 }); expect((await a.next('pose')).id).toBe(wb.you);
    for (const x of [a, c, d]) x.close();
  });

  it('notices players who have gone even when the line still looks open', async () => {
    const a = await new Client().join('Ann', 'create'), wa = await a.next('welcome');
    const b = await new Client().join('Bo', 'code', wa.room), wb = await b.next('welcome');
    b.answers = false; // as when a proxy holds the connection: open, and still answering WebSocket pings
    expect(await a.next('player', 4000)).toMatchObject({ id: wb.you, connected: false });
    const c = await new Client().join('Cy', 'code', wa.room), wc = await c.next('welcome');
    c.send({ t: 'away' });
    expect(await a.next('player', 400)).toMatchObject({ id: wc.you, connected: false });
    const d = await new Client().join('Cy', 'code', wa.room, wc.token); // a refresh comes straight back
    expect((await d.next('welcome')).you).toBe(wc.you);
    await wait(1600); expect(a.ws.readyState).toBe(WebSocket.OPEN); // a quiet player who answers is left alone
    a.close(); d.close();
  });

  it('drives carts, carries one passenger, and refuses leaps and thieves', async () => {
    const a = await new Client().join('Driver', 'create', undefined, undefined, 'course'), wa = await a.next('welcome');
    const b = await new Client().join('Rider', 'code', wa.room), wb = await b.next('welcome'), c = await new Client().join('Third', 'code', wa.room), wc = await c.next('welcome');
    expect(wb.venue).toBe('course'); const me = wa.players[0], cart = me.cart;
    /** The next word on where one player sits, skipping news of the others. */
    const seatOf = async (at: Client, id: string) => { for (;;) { const m = await at.next('seat'); if (m.id === id) return m.cart; } };
    // Too far from it to get in.
    const far = Math.hypot(me.x - cart.x, me.z - cart.z); if (far > 5) { a.send({ t: 'seat', cart: wa.you }); expect((await a.next('seat')).cart).toBeNull(); }
    const reach = async (p: Client, from: { x: number; z: number }) => { const n = Math.ceil(Math.hypot(cart.x - from.x, cart.z - from.z) / 0.5); for (let i = 1; i <= n; i++) { p.send({ t: 'move', x: from.x + ((cart.x - from.x) * (i - 1)) / n, z: from.z + ((cart.z - from.z) * (i - 1)) / n, yaw: 0, lift: 0, ball: null }); await wait(75); } };
    const pb = wb.players.find((p) => p.id === wb.you)!, pc = wc.players.find((p) => p.id === wc.you)!; await Promise.all([reach(a, me), reach(b, pb), reach(c, pc)]);
    a.send({ t: 'seat', cart: wa.you }); expect(await b.next('seat')).toMatchObject({ id: wa.you, cart: wa.you });
    b.send({ t: 'seat', cart: wa.you }); expect(await seatOf(a, wb.you)).toBe(wa.you);
    c.send({ t: 'seat', cart: wa.you }); expect(await seatOf(c, wc.you)).toBeNull(); // full
    const dx = Math.sin(cart.yaw), dz = -Math.cos(cart.yaw);
    a.send({ t: 'drive', ...cart, x: cart.x + dx * 0.5, z: cart.z + dz * 0.5, v: 4 }); expect((await b.next('drive')).v).toBe(4);
    a.send({ t: 'drive', ...cart, x: cart.x + 90, z: cart.z, v: 4 }); expect((await a.next('drive')).x).toBeCloseTo(cart.x + dx * 0.5, 3); // put back
    b.send({ t: 'drive', ...cart, v: 1 }); await expect(a.next('drive', 300)).rejects.toThrow(); // passengers do not drive
    b.send({ t: 'seat', cart: null }); expect(await seatOf(a, wb.you)).toBeNull(); const d = await new Client().join('Late', 'code', wa.room), wd = await d.next('welcome'); expect(wd.players.find((p) => p.id === wb.you)!.bag).toBe(wa.you); d.close(); // the bag stays on, for latecomers too
    a.close(); b.close(); c.close();
  }, 15000);

  it('keeps score on the course and only lets the ball be played where it lies', async () => {
    const a = await new Client().join('Player', 'create', undefined, undefined, 'course'), w = await a.next('welcome'), r = w.players[0].round!;
    expect(r).toMatchObject({ hole: 0, strokes: 0 });
    a.send({ t: 'round', do: 'go' }); const at = await a.next('moved');
    a.send({ t: 'move', x: at.x, z: at.z, yaw: 0, lift: 0, ball: { x: r.lie.x, z: r.lie.z - 12 } }); a.send(shot(1)); await expect(a.next('shot', 300)).rejects.toThrow(); // a better lie is not on offer
    a.send({ t: 'move', x: at.x, z: at.z, yaw: 0, lift: 0, ball: r.lie }); a.send({ ...shot(2), club: '8I' } as ClientMessage); const s = (await a.next('shot')).shot; expect(s.round!.strokes).toBeGreaterThan(0); expect(s.round!.lie).not.toEqual(r.lie);
    a.send({ t: 'round', do: 'concede' }); await expect(a.next('round', 250)).rejects.toThrow(); // miles away: not given
    a.send({ t: 'round', do: 'pickup' }); const p = (await a.next('round')).round!; expect(p.scores[0]).toBe(10); expect(p.hole).toBe(1);
    a.close();
  });

  it('passes emotes on to everyone else, but not a flood of them or made-up ones', async () => {
    const a = await new Client().join('Ann', 'create'), wa = await a.next('welcome'), b = await new Client().join('Ben', 'code', wa.room), wb = await b.next('welcome');
    b.send({ t: 'emote', e: 'clap' }); expect(await a.next('emote')).toEqual({ t: 'emote', id: wb.you, e: 'clap' });
    b.send({ t: 'emote', e: 'cheer' }); await wait(1500); b.send({ t: 'emote', e: 'nonsense' as never }); b.send({ t: 'emote', e: 'crash' }); expect((await a.next('emote')).e).toBe('crash');
    await wait(100); expect(a.log.some((m) => m.t === 'emote') || b.log.some((m) => m.t === 'emote')).toBe(false); a.close(); b.close();
  });
  it('tees the ball anywhere behind the markers until the first stroke, and takes nobody at their word about a handicap', async () => {
    const a = await new Client().join('Player', 'create', undefined, undefined, 'course'), w = await a.next('welcome'), b = await new Client().join('Two', 'code', w.room), wb = await b.next('welcome');
    expect(wb.players[0]).toMatchObject({ handicap: null, cartColour: 'white' }); a.send({ t: 'set', club: 'PW', handicap: 3 } as ClientMessage); expect((await b.next('player')).handicap).toBeUndefined();
    a.send({ t: 'round', do: 'go' }); const at = await a.next('moved'), l = w.players[0].round!.lie, spot = nearestTee(0, l.x + 1.2, l.z + 0.8); expect(spot).not.toEqual(l);
    const ahead = onHole(0, 5, 0); a.send({ t: 'move', x: at.x, z: at.z, yaw: 0, lift: 0, ball: { x: ahead.x, z: -ahead.d } }); a.send(shot(1)); await expect(a.next('shot', 300)).rejects.toThrow(); // in front of the markers
    a.send({ t: 'move', x: at.x, z: at.z, yaw: 0, lift: 0, ball: spot }); a.send(shot(2)); const s = (await a.next('shot')).shot; expect(s.from).toMatchObject(spot); const on = s.round!.lie;
    a.send({ t: 'move', x: at.x, z: at.z, yaw: 0, lift: 0, ball: spot }); await wait(1600); a.send(shot(3)); await expect(a.next('shot', 300)).rejects.toThrow(); expect(on).not.toEqual(spot); // once away, it is played where it lies
    a.close(); b.close();
  }, 10000);

  it('gives ten players ten bays and turns the eleventh away', async () => {
    const host = await new Client().join('P0', 'create'), w = await host.next('welcome');
    const all = [host], bays = new Set([w.players[0].bay]);
    for (let i = 1; i < 10; i++) { const c = await new Client().join(`P${i}`, 'code', w.room), x = await c.next('welcome'); bays.add(x.players.find((p) => p.id === x.you)!.bay); all.push(c); }
    expect(bays.size).toBe(10);
    const extra = await new Client().join('Late', 'code', w.room);
    expect((await extra.next('error')).code).toBe('full');
    [...all, extra].forEach((c) => c.close());
  });

  it('puts quick-play strangers together but keeps private rooms private', async () => {
    const p = await new Client().join('Private', 'create'), wp = await p.next('welcome');
    const a = await new Client().join('A', 'quick'), b = await new Client().join('B', 'quick');
    const [wa, wb] = [await a.next('welcome'), await b.next('welcome')];
    expect(wa.room).toBe(wb.room); expect(wa.room).not.toBe(wp.room);
    const lost = await new Client().join('L', 'code', 'ZZZZ'); expect((await lost.next('error')).code).toBe('not-found');
    [p, a, b, lost].forEach((c) => c.close());
  });
});
