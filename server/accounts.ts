/** Accounts: who someone is, what they have played, and who their friends are. */
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { PASSWORD_MIN, USERNAME, cleanName, type Look } from '../shared/account';
import { differential, handicapFrom, type PlayedRound } from '../shared/handicap';
import type { Store } from './store';

export interface Account {
  id: string; username: string; name: string; since: number;
  /** scrypt: salt and hash. The password itself is never kept. */ pass: string;
  /** Hashes of the tokens of browsers that are signed in, and when each lapses. */ sessions: Record<string, number>;
  look: Look | null; settings: Record<string, unknown> | null;
  /** Newest last. */ rounds: PlayedRound[]; stats: { shots: number; longest: number; rounds: number }; index: number | null;
  friends: string[]; /** Ids of people who asked to be friends. */ asking: string[];
}
const SESSION_MS = 90 * 86_400_000, KEEP = 200;
const hash = (t: string) => createHash('sha256').update(t).digest('hex');
const stretch = (password: string, salt: string) => new Promise<Buffer>((ok, no) => scrypt(password.normalize('NFKC'), salt, 32, { N: 16384, r: 8, p: 1 }, (e, k) => (e ? no(e) : ok(k))));
/** A mistake the player can put right, in words for them. */
export class Refusal extends Error { constructor(message: string, readonly status = 400) { super(message); } }

/** Slows down guessing: so many tries in a quarter of an hour, then a wait. */
class Tries {
  private seen = new Map<string, { n: number; until: number }>();
  constructor(private most: number) {}
  check(key: string) { const s = this.seen.get(key), now = Date.now(); if (s && s.until < now) this.seen.delete(key); else if (s && s.n >= this.most) throw new Refusal('Too many tries. Wait a few minutes and try again.', 429); }
  count(key: string) { const s = this.seen.get(key); if (s) s.n++; else this.seen.set(key, { n: 1, until: Date.now() + 900_000 }); if (this.seen.size > 20_000) this.seen.clear(); }
  clear(key: string) { this.seen.delete(key); }
}

export class Accounts {
  readonly byId = new Map<string, Account>(); private byUser = new Map<string, Account>(); private byToken = new Map<string, Account>();
  private wrong = new Tries(10); private fresh = new Tries(12);
  constructor(readonly store: Store<Account>) {}
  async open() { for (const a of await this.store.load()) { this.byId.set(a.id, a); this.byUser.set(a.username, a); for (const t of Object.keys(a.sessions)) this.byToken.set(t, a); } }
  save(a: Account) { this.store.put(a); }
  find(username: unknown): Account | undefined { return typeof username === 'string' ? this.byUser.get(username.trim().toLowerCase().replace(/^@/, '')) : undefined; }

  private check(password: unknown): string { if (typeof password !== 'string' || [...password].length < PASSWORD_MIN) throw new Refusal(`Use at least ${PASSWORD_MIN} characters for the password.`); if (password.length > 200) throw new Refusal('That password is too long.'); return password; }
  private async seal(password: string) { const salt = randomBytes(16).toString('hex'); return `${salt}:${(await stretch(password, salt)).toString('hex')}`; }
  private async matches(a: Account | undefined, password: unknown) {
    const [salt, want] = (a?.pass ?? `${'0'.repeat(32)}:${'0'.repeat(64)}`).split(':'); // as slow for a name that does not exist
    const got = await stretch(typeof password === 'string' ? password.slice(0, 200) : '', salt); return timingSafeEqual(got, Buffer.from(want, 'hex')) && !!a;
  }
  private start(a: Account): string {
    const token = randomBytes(32).toString('base64url'), now = Date.now(), all = Object.entries(a.sessions).filter(([, t]) => t > now).sort((x, y) => y[1] - x[1]).slice(0, 9);
    for (const t of Object.keys(a.sessions)) this.byToken.delete(t);
    a.sessions = Object.fromEntries([[hash(token), now + SESSION_MS], ...all]); for (const t of Object.keys(a.sessions)) this.byToken.set(t, a); this.save(a); return token;
  }
  who(token: string | undefined): Account | null {
    if (!token) return null; const h = hash(token), a = this.byToken.get(h); if (!a) return null;
    if ((a.sessions[h] ?? 0) < Date.now()) { this.byToken.delete(h); delete a.sessions[h]; this.save(a); return null; } return a;
  }

  async signUp(ip: string, username: unknown, password: unknown, name: unknown): Promise<string> {
    this.fresh.check(ip); const user = typeof username === 'string' ? username.trim().toLowerCase() : '';
    if (!USERNAME.test(user)) throw new Refusal('A username is 3 to 20 letters, numbers, dots or underscores.');
    const pass = await this.seal(this.check(password)); if (this.byUser.has(user)) throw new Refusal('That username is taken. Try another.', 409);
    const a: Account = { id: randomUUID(), username: user, name: cleanName(name) || user.slice(0, 16), since: Date.now(), pass, sessions: {}, look: null, settings: null, rounds: [], stats: { shots: 0, longest: 0, rounds: 0 }, index: null, friends: [], asking: [] };
    this.fresh.count(ip); this.byId.set(a.id, a); this.byUser.set(user, a); return this.start(a);
  }
  async signIn(ip: string, username: unknown, password: unknown): Promise<string> {
    const a = this.find(username), keys = [`ip ${ip}`, `user ${String(username).toLowerCase().slice(0, 40)}`]; for (const k of keys) this.wrong.check(k);
    if (!(await this.matches(a, password))) { for (const k of keys) this.wrong.count(k); throw new Refusal('That username and password do not match.', 401); }
    this.wrong.clear(keys[1]); return this.start(a!);
  }
  signOut(token: string | undefined) { const a = this.who(token); if (!a || !token) return; const h = hash(token); delete a.sessions[h]; this.byToken.delete(h); this.save(a); }
  async changePassword(a: Account, old: unknown, next: unknown): Promise<string> {
    const key = `user ${a.username}`; this.wrong.check(key); if (!(await this.matches(a, old))) { this.wrong.count(key); throw new Refusal('The old password is not right.', 401); }
    a.pass = await this.seal(this.check(next)); for (const t of Object.keys(a.sessions)) this.byToken.delete(t); a.sessions = {}; return this.start(a); // everyone else is signed out
  }
  async remove(a: Account, password: unknown) {
    const key = `user ${a.username}`; this.wrong.check(key); if (!(await this.matches(a, password))) { this.wrong.count(key); throw new Refusal('The password is not right.', 401); }
    for (const t of Object.keys(a.sessions)) this.byToken.delete(t); this.byId.delete(a.id); this.byUser.delete(a.username); this.store.remove(a.id);
    for (const o of this.byId.values()) if (o.friends.includes(a.id) || o.asking.includes(a.id)) { o.friends = o.friends.filter((x) => x !== a.id); o.asking = o.asking.filter((x) => x !== a.id); this.save(o); }
  }

  /** Writes a finished nine into the record and works out the handicap again. */
  finished(id: string, scores: number[], others: string[]): number | null {
    const a = this.byId.get(id); if (!a) return null;
    a.rounds.push({ id: randomUUID().slice(0, 8), at: Date.now(), scores, diff: differential(scores, a.index), with: others.slice(0, 9), index: a.index });
    if (a.rounds.length > KEEP) a.rounds.splice(0, a.rounds.length - KEEP); a.stats.rounds++; a.index = handicapFrom(a.rounds.slice(-40).map((r) => r.diff)); this.save(a); return a.index;
  }
  tally(id: string, shots: number, longest: number) { const a = this.byId.get(id); if (!a || !shots) return; a.stats.shots += shots; a.stats.longest = Math.max(a.stats.longest, Math.round(longest * 10) / 10); this.save(a); }

  befriend(a: Account, username: unknown): string {
    const b = this.find(username); if (!b) throw new Refusal('Nobody has that username.', 404); if (b === a) throw new Refusal('That is your own username.');
    if (a.friends.includes(b.id)) throw new Refusal(`${b.name} is already a friend.`); if (a.friends.length >= 200) throw new Refusal('Your list of friends is full.');
    if (a.asking.includes(b.id)) { this.accept(a, b.id); return `You and ${b.name} are now friends`; }
    if (!b.asking.includes(a.id)) { if (b.asking.length >= 100) throw new Refusal(`${b.name} has too many requests waiting.`); b.asking.push(a.id); this.save(b); } return `Asked ${b.name}`;
  }
  accept(a: Account, id: string) { const b = this.byId.get(id); if (!b || !a.asking.includes(id)) return; a.asking = a.asking.filter((x) => x !== id); b.asking = b.asking.filter((x) => x !== a.id); if (!a.friends.includes(id)) a.friends.push(id); if (!b.friends.includes(a.id)) b.friends.push(a.id); this.save(a); this.save(b); }
  decline(a: Account, id: string) { a.asking = a.asking.filter((x) => x !== id); this.save(a); }
  cancel(a: Account, b: Account) { b.asking = b.asking.filter((x) => x !== a.id); this.save(b); }
  unfriend(a: Account, b: Account) { a.friends = a.friends.filter((x) => x !== b.id); b.friends = b.friends.filter((x) => x !== a.id); this.save(a); this.save(b); }
}
