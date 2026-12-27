import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import type { Me } from '../shared/account';
import { CARDS, RATING } from '../shared/course';
import { counted, differential, handicapFrom } from '../shared/handicap';
import { PROTOCOL, type ClientMessage, type ServerMessage } from '../shared/protocol';
import { pureSwing } from '../shared/swing';

const PORT = 18788, HOST = `http://localhost:${PORT}`, FILE = join(mkdtempSync(join(tmpdir(), 'palmera-')), 'accounts.json');
let server: ChildProcess;
const start = async () => { server = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { env: { ...process.env, PORT: String(PORT), DATA_FILE: FILE, DATABASE_URL: process.env.TEST_DATABASE_URL ?? '' }, stdio: 'pipe' }); await new Promise<void>((ok, no) => { server.stdout!.on('data', (d) => String(d).includes('listening') && ok()); server.on('exit', () => no(new Error('server exited'))); }); };
const stop = () => new Promise<void>((ok) => { server.removeAllListeners('exit'); server.on('exit', () => ok()); server.kill(); });
beforeAll(start, 20000); afterAll(stop);

class Browser {
  cookie = '';
  async ask(path: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await fetch(`${HOST}/api/${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', cookie: this.cookie, ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    const set = res.headers.get('set-cookie'); if (set) { expect(set).toContain('HttpOnly'); expect(set).toContain('SameSite=Lax'); this.cookie = set.split(';')[0]; }
    return { status: res.status, ...(await res.json()) as { me: Me; said?: string; error?: string } };
  }
}
const fresh = async (username: string, name: string) => { const b = new Browser(), r = await b.ask('signup', { username, password: 'correct horse', name }); expect(r.status).toBe(200); return b; };
const play = async (b: Browser | null, mode: string, code?: string) => {
  const ws = new WebSocket(`ws://localhost:${PORT}/ws`, b ? { headers: { cookie: b.cookie } } : {}), log: ServerMessage[] = []; ws.on('message', (d) => log.push(JSON.parse(String(d)))); await new Promise((r) => ws.once('open', r));
  const send = (m: unknown) => ws.send(JSON.stringify(m as ClientMessage)); send({ t: 'join', v: PROTOCOL, mode, venue: 'course', code, profile: { name: 'Impostor', hand: 'right', outfit: {}, cartColour: 'white', handicap: 2 } });
  const next = async <T extends ServerMessage['t']>(t: T) => { for (let i = 0; i < 300; i++) { const k = log.findIndex((m) => m.t === t); if (k >= 0) return log.splice(k, 1)[0] as Extract<ServerMessage, { t: T }>; await new Promise((r) => setTimeout(r, 10)); } throw new Error(`no ${t}`); };
  return { ws, send, next };
};

describe('handicaps', () => {
  it('need six nines, and then follow the best of them', () => {
    expect(handicapFrom([9, 9, 9, 9, 9])).toBeNull();
    expect(handicapFrom([10, 10, 8, 8, 12, 12])).toBe(14); // three eighteens: the best one, less two
    expect(handicapFrom([30, 10, 10, 8, 8, 12, 12])).toBe(14); // an odd nine at the start waits
    expect(handicapFrom(Array(40).fill(5))).toBe(10); expect(handicapFrom(Array(6).fill(60))).toBe(54);
  });
  it('cap a disaster on one hole and allow for how hard the course is', () => {
    const par = CARDS.map((c) => c.par), bad = [...par]; bad[0] = 30;
    expect(counted(bad, null)).toBe(36 + 5); expect(counted(bad, 0)).toBe(36 + 2); expect(differential(par, null)).toBeCloseTo((113 / RATING.slope) * (36 - RATING.course), 2);
  });
});

describe('accounts', () => {
  it('sign up, in and out, keep the password safe and outlast a restart', async () => {
    const a = await fresh('Ann.One', 'Ann'); expect((await a.ask('me')).me).toMatchObject({ username: 'ann.one', name: 'Ann', index: null });
    const other = new Browser(); expect((await other.ask('signup', { username: 'ann.one', password: 'something else' })).status).toBe(409); expect((await other.ask('signup', { username: 'x', password: 'something else' })).status).toBe(400); expect((await other.ask('signup', { username: 'short', password: '1234' })).error).toContain('8');
    expect((await other.ask('signin', { username: 'ann.one', password: 'wrong horse' })).status).toBe(401); expect((await other.ask('signin', { username: 'ANN.ONE', password: 'correct horse' })).me.name).toBe('Ann');
    await a.ask('me', { name: 'Annie', settings: { sound: false, evil: 'x' } }); await stop(); if (!process.env.TEST_DATABASE_URL) { const kept = readFileSync(FILE, 'utf8'); expect(kept).not.toContain('correct horse'); expect(kept).not.toContain(a.cookie.split('=')[1]); } await start();
    expect((await a.ask('me')).me).toMatchObject({ name: 'Annie', settings: { sound: false } });
    expect((await a.ask('password', { old: 'nope nope', next: 'battery staple' })).status).toBe(401); expect((await a.ask('password', { old: 'correct horse', next: 'battery staple' })).status).toBe(200);
    expect((await other.ask('me')).me).toBeNull(); expect((await a.ask('me')).me).toBeTruthy(); // changing it signs every other browser out
    expect((await a.ask('me', { name: 'Eve' }, { origin: 'https://evil.example' })).status).toBe(403); expect((await new Browser().ask('friends', { do: 'ask', username: 'ann.one' })).status).toBe(401);
    await a.ask('signout', {}); expect((await a.ask('me')).me).toBeNull();
  }, 20000);
  it('slows down guessing', async () => { await fresh('guessed', 'G'); const b = new Browser(); let last = 0; for (let i = 0; i < 12; i++) last = (await b.ask('signin', { username: 'guessed', password: `guess ${i}` }, { 'x-forwarded-for': `10.0.0.${i}` })).status; expect(last).toBe(429); }, 20000);
  it('make friends, gather in a party and join its private game', async () => {
    const a = await fresh('kay', 'Kay'), b = await fresh('lee', 'Lee'), c = await fresh('moe', 'Moe');
    expect((await a.ask('party', { do: 'invite', username: 'lee' })).status).toBe(400); expect((await a.ask('friends', { do: 'ask', username: '@Lee' })).said).toBe('Asked Lee'); expect((await b.ask('me')).me.asking).toEqual([{ username: 'kay', name: 'Kay' }]);
    expect((await b.ask('friends', { do: 'accept', username: 'moe' })).me.friends).toHaveLength(0); expect((await b.ask('friends', { do: 'accept', username: 'kay' })).me.friends[0]).toMatchObject({ username: 'kay', online: true });
    const at = await play(a, 'create'), w = await at.next('welcome'); expect(w.players[0]).toMatchObject({ name: 'Kay', handicap: null }); // not the name or handicap the browser claimed
    expect((await b.ask('me')).me.friends[0].playing).toMatchObject({ kind: 'private', room: null }); await a.ask('party', { do: 'invite', username: 'lee' }); const inv = (await b.ask('me')).me.invites[0]; expect(inv.from).toBe('Kay');
    expect((await c.ask('party', { do: 'join', id: inv.id })).status).toBe(404); expect((await b.ask('party', { do: 'join', id: inv.id })).me.party!.members).toHaveLength(2);
    const me = (await b.ask('me')).me; expect(me.friends[0].playing!.room).toBe(w.room); expect(me.live).toHaveLength(1); expect((await c.ask('me')).me.live).toHaveLength(0);
    const bt = await play(b, 'code', w.room); expect((await bt.next('welcome')).players).toHaveLength(2); a.ask('me', { name: 'Kayla' }); expect((await bt.next('player')).name).toBe('Kayla');
    at.ws.close(); bt.ws.close(); await b.ask('friends', { do: 'remove', username: 'kay' }); expect((await a.ask('me')).me.friends).toHaveLength(0);
  }, 20000);
  it('write finished nines into the record, but not empty ones, and keep a round alone private', async () => {
    const a = await fresh('solo', 'Solo'), g = await play(a, 'alone'), w = await g.next('welcome'); expect(w.alone).toBe(true);
    const nosy = await play(null, 'code', w.room); expect((await nosy.next('error')).code).toBe('not-found'); nosy.ws.close();
    for (let i = 0; i < 9; i++) { g.send({ t: 'round', do: 'pickup' }); await g.next('round'); } await new Promise((r) => setTimeout(r, 100)); expect((await a.ask('me')).me.nines).toBe(0);
    g.send({ t: 'round', do: 'again' }); await g.next('moved'); let n = 0;
    for (let i = 0; i < 9; i++) { g.send({ t: 'round', do: 'go' }); const m = await g.next('moved'); g.send({ t: 'move', x: m.x, z: m.z, yaw: 0, lift: 0, ball: { x: m.round!.lie.x, z: m.round!.lie.z } }); g.send({ t: 'shot', n: ++n, club: 'SW', aim: 0, at: 0, swing: { ...pureSwing(), length: 0.3 } }); await g.next('shot'); await new Promise((r) => setTimeout(r, 1500)); g.send({ t: 'round', do: 'pickup' }); await g.next('round'); }
    const p = await g.next('player'); expect(p.handicap).toBeNull(); const me = (await a.ask('me')).me; expect(me.nines).toBe(1); expect(me.rounds[0].scores).toEqual(CARDS.map((c) => c.par * 2)); g.send({ t: 'leave' }); await new Promise((r) => setTimeout(r, 100)); expect((await a.ask('me')).me.stats).toMatchObject({ shots: 9, rounds: 1 });
    expect((await a.ask('delete', { password: 'wrong wrong' })).status).toBe(401); await a.ask('delete', { password: 'correct horse' }); expect((await a.ask('signin', { username: 'solo', password: 'correct horse' })).status).toBe(401);
  }, 40000);
});
