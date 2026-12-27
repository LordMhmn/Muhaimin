/** Where accounts are kept: a Postgres database when there is one, otherwise a file, which is only as lasting as the disk it is on. */
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import postgres from 'postgres';

export interface Store<T extends { id: string }> { readonly lasting: boolean; load(): Promise<T[]>; put(item: T): void; remove(id: string): void; /** What another copy of the server has written since the last look. */ news(): Promise<T[]>; /** Resolves once everything given to it is safe. */ flush(): Promise<void> }

class FileStore<T extends { id: string }> implements Store<T> {
  readonly lasting = false; private items = new Map<string, T>(); private timer: NodeJS.Timeout | null = null;
  constructor(private path: string) {}
  async load() { if (existsSync(this.path)) for (const i of JSON.parse(readFileSync(this.path, 'utf8')) as T[]) this.items.set(i.id, i); return [...this.items.values()]; }
  async news() { return []; }
  put(item: T) { this.items.set(item.id, item); this.soon(); }
  remove(id: string) { this.items.delete(id); this.soon(); }
  private soon() { this.timer ??= setTimeout(() => this.write(), 200); }
  private write() {
    this.timer = null; mkdirSync(dirname(this.path), { recursive: true });
    const tmp = `${this.path}.tmp`; writeFileSync(tmp, JSON.stringify([...this.items.values()]), { mode: 0o600 }); renameSync(tmp, this.path); // never half a file
  }
  async flush() { if (this.timer) { clearTimeout(this.timer); this.write(); } }
}

/** Some hosts add options to the address that the server itself would refuse. */
const tidy = (url: string) => { try { const u = new URL(url); u.searchParams.delete('channel_binding'); return u.toString(); } catch { return url; } };
class PostgresStore<T extends { id: string }> implements Store<T> {
  readonly lasting = true; private sql: ReturnType<typeof postgres>; private waiting = new Map<string, T | null>(); private busy: Promise<void> | null = null; private mine = new Set<string>(); private seen = new Map<string, string>();
  constructor(url: string) { this.sql = postgres(tidy(url), { max: 3, prepare: false, idle_timeout: 60, connect_timeout: 15, onnotice: () => {} }); }
  async load() { await this.sql`create table if not exists accounts (id text primary key, data jsonb not null, updated timestamptz not null default now())`; const rows = await this.sql<{ data: T; at: string }[]>`select data, updated::text as at from accounts`; for (const r of rows) this.seen.set(r.data.id, r.at); return rows.map((r) => r.data); }
  async news() { const rows = await this.sql<{ data: T; at: string }[]>`select data, updated::text as at from accounts where updated > now() - interval '10 minutes'`, out = rows.filter((r) => !this.mine.has(r.data.id) && this.seen.get(r.data.id) !== r.at); for (const r of out) this.seen.set(r.data.id, r.at); return out.map((r) => r.data); }
  put(item: T) { this.mine.add(item.id); this.waiting.set(item.id, item); void this.run(); }
  remove(id: string) { this.mine.add(id); this.waiting.set(id, null); void this.run(); }
  /** One write at a time; a change made meanwhile replaces the one still waiting. */
  private run(): Promise<void> {
    return (this.busy ??= (async () => {
      let wait = 500;
      while (this.waiting.size) {
        const [id, item] = this.waiting.entries().next().value!; this.waiting.delete(id);
        try {
          if (item) await this.sql`insert into accounts (id, data) values (${id}, ${this.sql.json(item as never)}) on conflict (id) do update set data = excluded.data, updated = now()`;
          else await this.sql`delete from accounts where id = ${id}`;
          wait = 500;
        } catch (e) { console.error('Could not save an account, trying again:', (e as Error).message); if (!this.waiting.has(id)) this.waiting.set(id, item); await new Promise((r) => setTimeout(r, wait)); wait = Math.min(wait * 2, 30_000); }
      }
      this.busy = null;
    })());
  }
  async flush() { await this.busy; }
}
export const openStore = <T extends { id: string }>(url: string | undefined, file: string): Store<T> => (url ? new PostgresStore<T>(url) : new FileStore<T>(file));

/** Where one copy of the server leaves the games in progress for the copy that takes over from it. */
export interface Shelf<G> { /** Puts them all away; resolves once they are safe. */ leave(games: [code: string, game: G][]): Promise<void>; /** Takes one, once: whoever asks next finds nothing. */ take(code: string): Promise<G | null>; close(): Promise<void> }
/** A game nobody came back for is not kept longer than this. */
const STALE_MS = 10 * 60_000;
class FileShelf<G> implements Shelf<G> {
  constructor(private dir: string) {}
  private path = (code: string) => join(this.dir, `${code}.json`);
  async leave(games: [string, G][]) { if (!games.length) return; mkdirSync(this.dir, { recursive: true }); for (const [code, game] of games) { const tmp = `${this.path(code)}.tmp`; writeFileSync(tmp, JSON.stringify({ at: Date.now(), game }), { mode: 0o600 }); renameSync(tmp, this.path(code)); } }
  async take(code: string) { if (!existsSync(this.path(code))) return null; const { at, game } = JSON.parse(readFileSync(this.path(code), 'utf8')) as { at: number; game: G }; rmSync(this.path(code)); return Date.now() - at < STALE_MS ? game : null; }
  async close() { /* nothing is held open */ }
}
class PostgresShelf<G> implements Shelf<G> {
  private sql: ReturnType<typeof postgres>; private ready: Promise<unknown> | null = null;
  constructor(url: string) { this.sql = postgres(tidy(url), { max: 2, prepare: false, idle_timeout: 20, connect_timeout: 10, onnotice: () => {} }); }
  private table() { return (this.ready ??= this.sql`create table if not exists games (code text primary key, data jsonb not null, updated timestamptz not null default now())`.catch((e) => { this.ready = null; throw e; })); }
  async leave(games: [string, G][]) {
    if (!games.length) return; await this.table(); await this.sql`delete from games where updated < now() - interval '10 minutes'`;
    await Promise.all(games.map(([code, game]) => this.sql`insert into games (code, data) values (${code}, ${this.sql.json(game as never)}) on conflict (code) do update set data = excluded.data, updated = now()`));
  }
  async take(code: string) { await this.table(); const rows = await this.sql<{ data: G }[]>`delete from games where code = ${code} and updated > now() - interval '10 minutes' returning data`; return rows[0]?.data ?? null; }
  async close() { await this.sql.end({ timeout: 2 }); }
}
export const openShelf = <G>(url: string | undefined, dir: string): Shelf<G> => (url ? new PostgresShelf<G>(url) : new FileShelf<G>(dir));
