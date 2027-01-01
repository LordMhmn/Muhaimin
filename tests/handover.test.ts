import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { SAVED, Room, type Ledger, type SavedRoom } from '../server/room';
import { openShelf } from '../server/store';
import { PROTOCOL, type ClientMessage, type ServerMessage } from '../shared/protocol';
import { pureSwing } from '../shared/swing';

/** An update of the game must not end the rounds being played: the old server puts them away and the new one carries on. */
const DIR = mkdtempSync(join(tmpdir(), 'concede-handover-')), PORT = 18990 + (process.pid % 90), running = new Set<ChildProcess>();
const env = { ...process.env, PORT: String(PORT), DATABASE_URL: '', DATA_FILE: join(DIR, 'accounts.json'), GAMES_DIR: join(DIR, 'games') };
const start = async (more = {}) => {
  const p = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { env: { ...env, ...more }, stdio: ['ignore', 'pipe', 'inherit'] }); running.add(p); p.on('exit', () => running.delete(p));
  await new Promise<void>((ok, no) => { p.stdout!.on('data', (d) => String(d).includes('listening') && ok()); p.on('exit', () => no(new Error('server exited'))); }); return p;
};
const stop = (p: ChildProcess) => new Promise<void>((r) => { p.on('exit', () => r()); p.kill('SIGTERM'); });
afterAll(async () => { await Promise.all([...running].map((p) => stop(p))); rmSync(DIR, { recursive: true, force: true }); });

const PROFILE = { name: 'Ann', hand: 'right', outfit: { shirt: '#112233', trousers: '#112233', cap: '#112233', skin: '#112233', hair: '#112233', figure: 'male' } };
type Of<T extends ServerMessage['t']> = Extract<ServerMessage, { t: T }>;
class Line {
  log: ServerMessage[] = []; ws = new WebSocket(`ws://localhost:${PORT}/ws`); shut: number | null = null;
  constructor() { this.ws.on('message', (raw) => { const m = JSON.parse(String(raw)) as ServerMessage; if (m.t === 'beat') this.send({ t: 'beat' }); else this.log.push(m); }); this.ws.on('close', (c) => { this.shut = c; }); this.ws.on('error', () => { this.shut ??= 0; }); }
  send(m: ClientMessage) { this.ws.send(JSON.stringify(m)); }
  async join(name: string, more: object) { if (this.ws.readyState !== WebSocket.OPEN) await new Promise((r) => this.ws.once('open', r)); this.send({ t: 'join', v: PROTOCOL, venue: 'course', profile: { ...PROFILE, name }, ...more } as never); return this; }
  async next<T extends ServerMessage['t']>(t: T, ok: (m: Of<T>) => boolean = () => true, ms = 6000): Promise<Of<T>> {
    for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 15))) { const i = this.log.findIndex((m) => m.t === t && ok(m as Of<T>)); if (i >= 0) return this.log.splice(i, 1)[0] as Of<T>; }
    throw new Error(`no "${t}"`);
  }
}

describe('changing over to a new version', () => {
  it('two people and a computer golfer carry on where they were', async () => {
    const old = await start(), rules = { format: 'stroke', order: 'ready', bots: [11] };
    const a = await new Line().join('Ann', { mode: 'create', rules }), wa = await a.next('welcome'), b = await new Line().join('Ben', { mode: 'code', code: wa.room }), wb = await b.next('welcome');
    // Ann is taken to the tee.
    a.send({ t: 'round', do: 'go' }); const tee = wb.game; expect(tee).toBeTruthy();
    await stop(old); expect(a.shut).toBe(1001); expect(b.shut).toBe(1001);
    await start();
    const a2 = new Line(), b2 = new Line(); await Promise.all([a2.join('Ann', { mode: 'code', code: wa.room, token: wa.token }), b2.join('Ben', { mode: 'code', code: wa.room, token: wb.token })]);
    const na = await a2.next('welcome'), nb = await b2.next('welcome');
    expect(na).toMatchObject({ you: wa.you, room: wa.room, isPublic: false, hour: wa.hour, route: wa.route }); expect(nb.you).toBe(wb.you); expect(na.day.seed).toBe(wa.day.seed); expect(Math.abs(na.day.at - wa.day.at)).toBeLessThan(20);
    expect(na.players.map((p) => p.id).sort()).toEqual(wb.players.map((p) => p.id).sort()); expect(na.players.every((p) => p.connected)).toBe(true); expect(na.players.some((p) => p.bot)).toBe(true); expect(na.game).toBeTruthy();
    // Nobody was told that anybody left, and a stranger cannot come in with a code the next server may still be handed.
    expect(b2.log.some((m) => m.t === 'left')).toBe(false);
    const c = await new Line().join('Cat', { mode: 'code', code: 'ZZZZ' }); expect(JSON.stringify(await c.next('error'))).toContain('being updated'); const d = await new Line().join('Dan', { mode: 'code', code: 'ZZZZ', token: 'x'.repeat(20) }); await new Promise((r) => setTimeout(r, 400)); expect(d.shut).toBe(1013);
    // The computer golfer plays on.
    expect((await a2.next('move', (m) => na.players.some((p) => p.bot && p.id === m.id), 20000)).id).toBeTruthy();
  }, 40000);
});

describe('a game put away', () => {
  const ledger = { finished() {}, tally() {}, did() {} } as unknown as Ledger;
  const people = () => {
    const room = new Room('ABCD', false, 'range', () => {}, ledger); const sent: ServerMessage[] = [], socket = { readyState: 1, OPEN: 1, bufferedAmount: 0, send: (s: string) => sent.push(JSON.parse(s)) } as unknown as WebSocket;
    const m = room.join(socket, { ...PROFILE, cartColour: 'white' } as never); const p = m.state; room.move(m, { x: p.x, z: p.z, yaw: 0, lift: 0, ball: { x: p.x, z: 0 } }); return { room, m, sent, socket };
  };
  it('keeps place, ball, count and the last shot heard, and takes the shot swung in the gap', () => {
    const { room, m } = people(); room.shot(m, 7, 'DR', 0, pureSwing(), 0, 1.2); expect(m.state.shots).toBe(1); const was = structuredClone(m.state);
    const saved = JSON.parse(JSON.stringify(room.pack())) as SavedRoom; const back = Room.unpack(saved, () => {}, ledger)!; const again = back.members.get(m.state.id)!;
    expect(again.state).toMatchObject({ x: was.x, z: was.z, shots: 1, name: 'Ann', connected: true }); expect(back.code).toBe('ABCD');
    const sent: ServerMessage[] = []; back.resume(again, { readyState: 1, OPEN: 1, bufferedAmount: 0, send: (s: string) => sent.push(JSON.parse(s)) } as unknown as WebSocket, { ...PROFILE, cartColour: 'white' } as never);
    const w = sent.find((s) => s.t === 'welcome') as Of<'welcome'>; expect(w.heard).toBe(7); expect(w.live).toHaveLength(1);
    back.move(again, { x: was.x, z: was.z, yaw: 0, lift: 0, ball: { x: was.x, z: 0 } }); again.lastShotAt = 0; back.shot(again, 1, 'DR', 0, pureSwing(), 0, 1); expect(again.state.shots).toBe(2);
    for (const r of [room, back]) for (const x of [...r.members.values()]) r.remove(x);
  });
  it('is let go when it was written in an older form', () => { const { room, m } = people(), s = room.pack(); expect(Room.unpack({ ...s, v: SAVED + 1 }, () => {}, ledger)).toBeNull(); room.remove(m); });
  it('is on the shelf once', async () => { const shelf = openShelf<{ n: number }>(undefined, join(DIR, 'shelf')); await shelf.leave([['WXYZ', { n: 3 }]]); expect(await shelf.take('WXYZ')).toEqual({ n: 3 }); expect(await shelf.take('WXYZ')).toBeNull(); expect(await shelf.take('NONE')).toBeNull(); });
});

describe('a round whose player went away without a word', () => {
  const ledger = { finished: () => null, tally() {}, did: () => null } as unknown as Ledger, sock = (sent: ServerMessage[] = []) => ({ readyState: 1, OPEN: 1, bufferedAmount: 0, close() {}, send: (s: string) => sent.push(JSON.parse(s)) }) as unknown as WebSocket, who = (id: string) => ({ id, index: null, card: id }), P = { ...PROFILE, cartColour: 'white' } as never;
  const open = () => { const kept: SavedRoom[] = [], room = new Room('GOLF', false, 'course', () => { ended++; }, ledger, false, undefined, 'day', 'auld'); let ended = 0; room.park = (s) => kept.push(JSON.parse(JSON.stringify(s))); return { room, kept, ended: () => ended }; };
  const halfway = (m: { state: { round: unknown } }) => { const r = m.state.round as { scores: (number | null)[]; hole: number; strokes: number }; m.state.round = { ...r, scores: r.scores.map((s, i) => (i >= r.hole && i < r.hole + 11 ? 5 : s)), hole: r.hole + 11, strokes: 2 }; return structuredClone(m.state.round); };
  it('is put away whole when it was alone, and goes on as it was', () => {
    const { room, kept, ended } = open(), m = room.join(sock(), P, who('a')), was = halfway(m); room.lapsed(m); expect(ended()).toBe(1); expect(kept).toHaveLength(1);
    const again = Room.unpack(kept[0], () => {}, ledger)!, back = again.byToken(m.token)!; again.resume(back, sock(), P, who('a')); expect(back.state.round).toEqual(was); again.remove(back);
  });
  it('is kept as a card when others play on, for the same person only, even after they have all gone', () => {
    const { room, kept } = open(), a = room.join(sock(), P, who('a')), b = room.join(sock(), P, who('b')), was = halfway(a); a.skipped = ['auldout']; room.lapsed(a); expect(room.members.has(b.state.id)).toBe(true); expect(room.holds(a.token, 'b')).toBe(false); expect(room.holds(a.token, 'a')).toBe(true);
    room.remove(b); expect(kept).toHaveLength(1); const r = Room.unpack(kept[0], () => {}, ledger)!; expect(r.holds(a.token, 'a')).toBe(true); const back = r.back(a.token, sock(), P, who('a')); expect(back.state.round).toEqual(was); expect(back.skipped).toEqual(['auldout']); expect(r.holds(a.token, 'a')).toBe(false); r.remove(back);
  });
  it('is not kept when nothing was played, when it is over, or after saying goodbye', () => {
    const { room, kept } = open(), m = room.join(sock(), P, who('a')); room.lapsed(m); const two = open(), n = two.room.join(sock(), P, who('a')); halfway(n); two.room.remove(n); const three = open(), o = three.room.join(sock(), P, who('a')); halfway(o); (o.state.round as { done: boolean }).done = true; three.room.lapsed(o); expect([kept, two.kept, three.kept].map((k) => k.length)).toEqual([0, 0, 0]);
  });
});
