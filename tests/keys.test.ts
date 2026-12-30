import { spawn, type ChildProcess } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { PROTOCOL } from '../shared/protocol';
import { Accounts, type Account } from '../server/accounts';
import { Post } from '../server/mail';
import type { Store } from '../server/store';

const store = { lasting: false, load: async () => [], news: async () => [], put: () => undefined, remove: () => undefined, flush: async () => undefined } as unknown as Store<Account>;
const club = async () => {
  const open = new Accounts(store, new Post(undefined)); expect(open.closed).toBe(false); await open.signUp('1', 'jon', 'password1', 'Jon'); await open.signUp('1', 'pat', 'password1', 'Pat');
  const all = new Accounts(store, new Post(undefined), open.find('jon')!.id); for (const a of open.byId.values()) { all.byId.set(a.id, a); all["byUser"].set(a.username, a); } return { all, jon: all.find('jon')!, pat: all.find('pat')! };
};
describe('sign-up keys', () => {
  it('make one account each, and nobody signs up without one', async () => {
    const { all, jon } = await club(); await expect(all.signUp('2', 'sam', 'password1', 'Sam')).rejects.toThrow('need a key'); await expect(all.signUp('2', 'sam', 'password1', 'Sam', 'ABCD-EFGH')).rejects.toThrow('not right');
    all.makeKeys(jon, 1, 'For Sam'); const k = jon.keys![0]; expect(k).toMatchObject({ note: 'For Sam' }); expect(k.code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    await expect(all.signUp('2', 'jon', 'password1', 'x', k.code)).rejects.toThrow('taken'); await expect(all.signUp('2', 'sam', 'short', 'x', k.code)).rejects.toThrow(); expect(k.used).toBeUndefined();
    await all.signUp('2', 'sam', 'password1', 'Sam', ` ${k.code.toLowerCase().replace('-', '')} `); expect(k.used!.username).toBe('sam'); await expect(all.signUp('2', 'kim', 'password1', 'Kim', k.code)).rejects.toThrow('already used');
  });
  it('let only one of two people through who use the same key at once', async () => {
    const { all, jon } = await club(); all.makeKeys(jon, 1, ''); const k = jon.keys![0].code, r = await Promise.allSettled([all.signUp('3', 'one', 'password1', 'a', k), all.signUp('4', 'two', 'password1', 'b', k)]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']); expect(all.byId.size).toBe(3);
  });
  it('stay used even if the list is lost, and can be taken back before that', async () => {
    const { all, jon } = await club(); all.makeKeys(jon, 3, ''); const [a, b, c] = jon.keys!.map((k) => k.code); await all.signUp('5', 'one', 'password1', 'a', a); delete jon.keys![0].used; await expect(all.signUp('5', 'two', 'password1', 'b', a)).rejects.toThrow('not right'); jon.keys![0].used = { at: 1, username: 'one' };
    all.dropKey(jon, b); await expect(all.signUp('5', 'two', 'password1', 'b', b)).rejects.toThrow('not right'); expect(() => all.dropKey(jon, a)).toThrow('used'); await all.signUp('5', 'two', 'password1', 'b', c);
  });
  it('are made by the owner alone, cannot be guessed, and members sign in as before', async () => {
    const { all, pat, jon } = await club(); expect(() => all.makeKeys(pat, 1, '')).toThrow('Nothing here'); expect(() => all.dropKey(pat, 'x')).toThrow('Nothing here'); expect(() => all.makeKeys(jon, 21, '')).toThrow('1 to 20'); all.makeKeys(jon, 20, ''); expect(new Set(jon.keys!.map((k) => k.code)).size).toBe(20);
    for (let i = 0; i < 10; i++) await expect(all.signUp('6', 'sam', 'password1', 'Sam', `AAAA-AAA${i}`)).rejects.toThrow('not right'); await expect(all.signUp('6', 'sam', 'password1', 'Sam', jon.keys![0].code)).rejects.not.toThrow('not right');
    expect(await all.signIn('7', 'pat', 'password1')).toBeTruthy();
  });
});

const PORT = 27000 + (process.pid % 900), FILE = join(tmpdir(), `keys-${process.pid}.json`); let server: ChildProcess | undefined;
const boot = async (OWNER_ID = '') => { server = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { env: { ...process.env, PORT: String(PORT), DATA_FILE: FILE, CATCH_UP_MS: '300', DATABASE_URL: '', OWNER_ID }, stdio: 'pipe' }); await new Promise<void>((ok) => server!.stdout!.on('data', (d) => String(d).includes('listening') && ok())); };
const stop = () => new Promise<void>((ok) => { server!.on('exit', () => ok()); server!.kill(); });
const post = async (path: string, body: unknown, cookie = '') => { const r = await fetch(`http://localhost:${PORT}/api/${path}`, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(body) }); return { status: r.status, cookie: (r.headers.get('set-cookie') ?? '').split(';')[0], ...(await r.json()) as { office?: { keys: { code: string }[] }; error?: string } }; };
const enter = (join: object, cookie = '') => new Promise<{ t: string; code?: string; message?: string; room?: string; ws: WebSocket }>((ok) => { const ws = new WebSocket(`ws://localhost:${PORT}/ws`, cookie ? { headers: { cookie } } : {}); ws.on('open', () => ws.send(JSON.stringify({ t: 'join', v: PROTOCOL, page: 2, profile: { name: 'G', hand: 'right', outfit: {}, cartColour: 'white', handicap: 2 }, ...join }))); ws.on('message', (d) => { const m = JSON.parse(String(d)); if (m.t === 'welcome' || m.t === 'error') ok({ ...m, ws }); }); });
afterAll(async () => { if (server) await stop(); rmSync(FILE, { force: true }); });
describe('a closed club', () => {
  it('keeps guests on the range, and lets members and new members with a key everywhere', async () => {
    await boot(); const boss = (await post('signup', { username: 'boss', password: 'password1', name: 'Boss' })).cookie; await new Promise((r) => setTimeout(r, 600)); await stop();
    const kept = JSON.parse(readFileSync(FILE, 'utf8')), list = (Array.isArray(kept) ? kept : Object.values(kept.accounts ?? kept)) as Account[]; await boot(list.find((a) => a.username === 'boss')!.id);
    for (const mode of ['quick', 'create', 'alone']) expect(await enter({ mode, venue: 'course', route: 'front' }), mode).toMatchObject({ t: 'error' });
    const range = await enter({ mode: 'quick', venue: 'range' }); expect(range.t).toBe('welcome'); const mine = await enter({ mode: 'create', venue: 'course', route: 'front' }, boss); expect(mine.t).toBe('welcome');
    for (const watch of [undefined, true]) expect(await enter({ mode: 'code', venue: 'range', code: mine.room, watch })).toMatchObject({ t: 'error', message: expect.stringContaining('members') });
    expect((await post('signup', { username: 'new', password: 'password1' })).status).toBe(403); const code = (await post('office', { do: 'keys', count: 1 }, boss)).office!.keys[0].code, fresh = await post('signup', { username: 'new', password: 'password1', key: code }); expect(fresh.status).toBe(200);
    expect((await enter({ mode: 'code', venue: 'course', code: mine.room }, fresh.cookie)).t).toBe('welcome'); expect((await post('signup', { username: 'new2', password: 'password1', key: code })).status).toBe(403); expect((await post('office', { do: 'keys' }, fresh.cookie)).status).toBe(404); range.ws.close(); mine.ws.close();
  }, 30000);
});
