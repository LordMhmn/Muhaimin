/** Accounts: who someone is, what they have played, and who their friends are. */
import type { SavedBag } from '../shared/copybag';
import { createHash, randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { KEYS_MOST, type Gift, type Office, type SignKey, EMAIL, PASSWORD_MIN, USERNAME, cleanName, type Look } from '../shared/account';
import { differential, handicapFrom, type Nine, type PlayedRound } from '../shared/handicap';
import { advance, payNow, today, type Bests, type Daily, type Deed, type Earned } from '../shared/rewards';
import { CARDS, ROUTES } from '../shared/course';
import { BOARD_ROWS, ahead, better, type Best, type Records } from '../shared/records';
import type { Route } from '../shared/course';
import type { Post } from './mail';
import { EVERYTHING, isPrivate, needsBag, priceFor, allowed, allowedKit, allowedStuff, cleanStuff, isFirst, itemId, itemOf, owns, wearing } from '../shared/shop';
import { dressed } from '../shared/wardrobe';
import { setHosted, setTourBook, type Hosted } from '../shared/tour';
import { type Change, type Values, applyBalance, cleanValues, knobOf } from '../shared/balance';
import { OWNER_ITEMS } from '../shared/gear';
import { OLD_PAINT } from './clean';
import type { Store } from './store';
import type { Entry } from './tour';

export interface Account {
  id: string; username: string; name: string; since: number;
  /** scrypt: salt and hash. The password itself is never kept. */ pass: string;
  /** Hashes of the tokens of browsers that are signed in, and when each lapses. */ sessions: Record<string, number>;
  /** Confirmed by a code sent to it. Older accounts have none. */ email?: string | null;
  look: Look | null; settings: Record<string, unknown> | null; /** Computer golfers they saved. */ golfers?: number[]; /** Bags put away under a name. */ bags?: SavedBag[];
  /** Newest last. */ rounds: PlayedRound[]; stats: { shots: number; longest: number; rounds: number }; index: number | null;
  /** Won by playing; accounts from before there were any have none. */ coins?: number; /** Best to par over nine holes and eighteen. */ bests?: Bests; daily?: Daily; /** Their lowest score on each course and nine, and the day of it. */ cards?: Partial<Record<Route, Best>>;
  /** What they bought or were given. Accounts from before there was a shop have none until `belongings` has seen them. */ items?: string[]; gifts?: Gift[]; /** On the owner's account: every key made for signing up, newest last. */ keys?: SignKey[]; /** The key this account was made with. */ key?: string; /** What the owner of the game has handed out, newest last. */ handed?: Office['log']; /** The numbers the owner has changed, and when. */ balance?: { values: Values; log: Change[]; /** The tournament numbers since each time they changed: those already open go on with the ones they opened with. */ tours?: { at: number; v: Values }[] };
  /** On the owner's account: the tournaments they host, newest last. */ hosted?: Hosted[];
  /** Their cards in tournaments, by the tournament's id. */ tours?: Record<string, Entry>;
  /** Who accepted them as a friend, until they have been told. */ news?: { at: number; who: string }[];
  friends: string[]; /** Ids of people who asked to be friends. */ asking: string[];
}
const SESSION_MS = 90 * 86_400_000, KEEP = 200;
const CODE_MS = 30 * 60_000, LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** Eight letters and numbers that cannot be mistaken for each other. */
const newCode = () => { const c = Array.from({ length: 8 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); return `${c.slice(0, 4)}-${c.slice(4)}`; };
const plain = (code: unknown) => (typeof code === 'string' ? code.slice(0, 40).toUpperCase().replace(/[^A-Z0-9]/g, '') : '');
interface Code { hash: string; email: string; until: number; tries: number }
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
  private wrong = new Tries(10); private fresh = new Tries(12); private asked = new Tries(3); private askedFrom = new Tries(10);
  /** Codes sent out and not used yet, by account. Kept in memory only, and only as hashes. */ private confirms = new Map<string, Code>(); private resets = new Map<string, Code>();
  constructor(readonly store: Store<Account>, readonly post: Post, private owner?: string) {}
  async open() { for (const a of await this.store.load()) { this.byId.set(a.id, a); this.byUser.set(a.username, a); for (const t of Object.keys(a.sessions)) this.byToken.set(t, a); } this.weigh(); }
  /** While a new version of the server takes over, the old one still saves for a moment. Picks up what it wrote. */
  async catchUp() { for (const n of await this.store.news()) { const a = this.byId.get(n.id); if (a) { for (const t of Object.keys(a.sessions)) this.byToken.delete(t); Object.assign(a, n); } const now = a ?? n; if (!a) { if (this.byUser.has(n.username)) continue; this.byId.set(n.id, n); this.byUser.set(n.username, n); } for (const t of Object.keys(now.sessions)) this.byToken.set(t, now); if (now.id === this.owner) this.weigh(); } }
  save(a: Account) { this.store.put(a); }
  find(username: unknown): Account | undefined { return typeof username === 'string' ? this.byUser.get(username.trim().toLowerCase().replace(/^@/, '')) : undefined; }

  private cards = new Map<string, string>();
  /** A member's public number: enough to look at their profile, and nothing else. */
  cardOf(id: string): string { const c = hash(`card ${id}`).slice(0, 16); this.cards.set(c, id); return c; }
  byCard(card: unknown): Account | undefined { if (typeof card !== 'string') return undefined; const had = this.cards.get(card); if (had) return this.byId.get(had); for (const id of this.byId.keys()) if (this.cardOf(id) === card) return this.byId.get(id); return undefined; }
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

  async signUp(ip: string, username: unknown, password: unknown, name: unknown, key?: unknown): Promise<string> {
    this.fresh.check(ip); this.fits(ip, key); const user = typeof username === 'string' ? username.trim().toLowerCase() : '';
    if (!USERNAME.test(user)) throw new Refusal('A username is 3 to 20 letters, numbers, dots or underscores.');
    const pass = await this.seal(this.check(password)); if (this.byUser.has(user)) throw new Refusal('That username is taken. Try another.', 409);
    const ticket = this.fits(ip, key); // looked at again: somebody else may have used it while the password was being sealed
    const a: Account = { id: randomUUID(), username: user, name: cleanName(name) || user.slice(0, 16), since: Date.now(), pass, sessions: {}, look: null, settings: null, rounds: [], stats: { shots: 0, longest: 0, rounds: 0 }, index: null, items: [], friends: [], asking: [], ...(ticket ? { key: ticket.code } : {}) };
    if (ticket) { ticket.used = { at: Date.now(), username: user }; this.save(this.byId.get(this.owner!)!); }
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

  // ------------------------------------------------------------ email, and forgotten passwords
  waitingEmail(a: Account): string | null { const c = this.confirms.get(a.id); return c && c.until > Date.now() ? c.email : null; }
  private keep(book: Map<string, Code>, a: Account, email: string): string { const now = Date.now(); for (const [id, c] of book) if (c.until < now) book.delete(id); const code = newCode(); book.set(a.id, { hash: hash(plain(code)), email, until: now + CODE_MS, tries: 0 }); return code; }
  private use(book: Map<string, Code>, a: Account, code: unknown): string | null {
    const c = book.get(a.id); if (!c || c.until < Date.now()) return null; if (++c.tries > 6) { book.delete(a.id); return null; }
    if (!timingSafeEqual(Buffer.from(hash(plain(code))), Buffer.from(c.hash))) return null; book.delete(a.id); return c.email;
  }
  /** Sends a code to a new address. The account keeps its old one until the code comes back. */
  async setEmail(ip: string, a: Account, email: unknown, password: unknown): Promise<string> {
    if (!this.post.works) throw new Refusal('This server cannot send email yet.', 503);
    const to = typeof email === 'string' ? email.trim().toLowerCase() : ''; if (to.length > 200 || !EMAIL.test(to)) throw new Refusal('That does not look like an email address.');
    const key = `user ${a.username}`; this.wrong.check(key); if (!(await this.matches(a, password))) { this.wrong.count(key); throw new Refusal('The password is not right.', 401); }
    return this.sendConfirm(ip, a, to);
  }
  private async sendConfirm(ip: string, a: Account, to: string): Promise<string> {
    const keys = [`mail ${a.id}`, `to ${to}`]; for (const k of keys) this.asked.check(k); this.askedFrom.check(ip); for (const k of keys) this.asked.count(k); this.askedFrom.count(ip);
    if (!(await this.post.send({ kind: 'confirm', to, username: a.username, code: this.keep(this.confirms, a, to) }))) { this.confirms.delete(a.id); throw new Refusal('The email could not be sent. Please try again later.', 503); }
    return `We sent a code to ${to}`;
  }
  /** At sign-up a mistake with the email must not lose the account that was just made. */
  async welcome(ip: string, a: Account, email: unknown): Promise<string | null> { const to = typeof email === 'string' ? email.trim().toLowerCase() : ''; if (!to || !this.post.works) return null; if (to.length > 200 || !EMAIL.test(to)) return 'Your account is ready, but that email address does not look right. Add it again on the Account tab.'; return this.sendConfirm(ip, a, to).catch(() => 'Your account is ready, but the email could not be sent. Add it again on the Account tab.'); }
  confirm(a: Account, code: unknown): string {
    const to = this.use(this.confirms, a, code); if (!to) throw new Refusal('That code is not right, or it has run out. Check it, or send a new one.');
    const was = a.email; a.email = to; this.resets.delete(a.id); this.save(a); if (was && was !== to) void this.post.send({ kind: 'changed', to: was, username: a.username }); return 'Your email is confirmed';
  }
  async dropEmail(a: Account, password: unknown) {
    const key = `user ${a.username}`; this.wrong.check(key); if (!(await this.matches(a, password))) { this.wrong.count(key); throw new Refusal('The password is not right.', 401); }
    const was = a.email; a.email = null; this.confirms.delete(a.id); this.resets.delete(a.id); this.save(a); if (was) void this.post.send({ kind: 'changed', to: was, username: a.username });
  }
  /** Accounts someone may mean by a username or an address. An address can serve a whole family. */
  private meant(who: unknown): Account[] { const w = typeof who === 'string' ? who.trim().toLowerCase().slice(0, 200) : ''; if (!w) return []; if (w.includes('@') && !w.startsWith('@')) return [...this.byId.values()].filter((a) => a.email === w).slice(0, 5); const a = this.find(w); return a?.email ? [a] : []; }
  /** Says the same whether or not there is such an account, and at once, so nobody can find out who plays here. */
  forgot(ip: string, who: unknown): string {
    if (!this.post.works) throw new Refusal('This server cannot send email yet.', 503); this.askedFrom.check(ip); this.askedFrom.count(ip);
    for (const a of this.meant(who)) { const key = `reset ${a.id}`; try { this.asked.check(key); } catch { continue; } this.asked.count(key); void this.post.send({ kind: 'reset', to: a.email!, username: a.username, code: this.keep(this.resets, a, a.email!) }); }
    return 'If that account has a confirmed email, a code is on its way. Look in spam too.';
  }
  async reset(ip: string, who: unknown, code: unknown, next: unknown): Promise<string> {
    const key = `reset ${ip}`; this.wrong.check(key); const word = this.check(next), a = this.meant(who).find((x) => { const c = this.resets.get(x.id), good = !!c && c.hash === hash(plain(code)); return good ? this.use(this.resets, x, code) !== null : (c && this.use(this.resets, x, ''), false); });
    if (!a) { this.wrong.count(key); throw new Refusal('That code is not right, or it has run out. Check it, or ask for a new one.'); }
    a.pass = await this.seal(word); for (const t of Object.keys(a.sessions)) this.byToken.delete(t); a.sessions = {}; this.wrong.clear(`user ${a.username}`); return this.start(a);
  }
  async remove(a: Account, password: unknown) {
    const key = `user ${a.username}`; this.wrong.check(key); if (!(await this.matches(a, password))) { this.wrong.count(key); throw new Refusal('The password is not right.', 401); }
    for (const t of Object.keys(a.sessions)) this.byToken.delete(t); this.byId.delete(a.id); this.byUser.delete(a.username); this.boards = null; this.confirms.delete(a.id); this.resets.delete(a.id); this.store.remove(a.id);
    for (const o of this.byId.values()) if (o.friends.includes(a.id) || o.asking.includes(a.id)) { o.friends = o.friends.filter((x) => x !== a.id); o.asking = o.asking.filter((x) => x !== a.id); this.save(o); }
  }

  /** Writes a finished nine into the record and works out the handicap again. */
  finished(id: string, scores: number[], others: string[], nine: Nine = 'front'): number | null {
    const a = this.byId.get(id); if (!a) return null;
    a.rounds.push({ id: randomUUID().slice(0, 8), at: Date.now(), nine, scores, diff: differential(scores, a.index, nine), with: others.slice(0, 9), index: a.index });
    this.lowest(a, nine, scores.reduce((s, v) => s + v, 0)); if (a.rounds.length > KEEP) a.rounds.splice(0, a.rounds.length - KEEP); a.stats.rounds++; a.index = handicapFrom(a.rounds.slice(-40).map((r) => r.diff)); this.save(a); return a.index;
  }
  /** The best to par so far. Nines played before records were kept are read from the card. */
  bests(a: Account): Bests { return a.bests ?? [a.rounds.length ? Math.min(...a.rounds.map((r) => { const { first } = ROUTES[r.nine ?? 'front']; return r.scores.reduce((s, v, i) => s + v - CARDS[first + i].par, 0); })) : null, null]; }
  // ------------------------------------------------------------ course records
  /** Their best scores. Rounds from before there were leaderboards are read from their history. */
  private cardsOf(a: Account): Partial<Record<Route, Best>> {
    if (a.cards) return a.cards; const out: Partial<Record<Route, Best>> = {}, sum = (r: PlayedRound) => r.scores.reduce((s, v) => s + v, 0);
    a.rounds.forEach((r, i) => {
      const nine = r.nine ?? 'front', best = { strokes: sum(r), at: r.at }; out[nine] = better(out[nine], best);
      // Two nines one after the other that add up to their best eighteen were that eighteen.
      const last = a.rounds[i - 1]; if (nine !== 'back' || last?.nine !== 'front' || r.at - last.at > 6 * 3_600_000) return; const strokes = sum(last) + sum(r), par = CARDS.slice(0, 18).reduce((s, c) => s + c.par, 0); if (a.bests?.[1] === strokes - par) out.full = better(out.full, { strokes, at: r.at });
    });
    return (a.cards = out);
  }
  private lowest(a: Account, route: Route, strokes: number): void { const cards = this.cardsOf(a); cards[route] = better(cards[route], { strokes, at: Date.now() }); this.boards = null; }
  /** Would nobody have done better, or as well before? */
  beaten(route: Route, strokes: number): boolean { const top = this.records()[route]?.[0]; return !top || strokes < top.strokes; }
  eighteen(id: string, route: Route, strokes: number): boolean { const a = this.byId.get(id); if (!a) return false; const top = this.beaten(route, strokes); this.lowest(a, route, strokes); this.save(a); return top; }
  /** The leaderboard of every course and nine, worked out again when somebody has played one and at least once a minute. */
  private boards: { at: number; rows: Records } | null = null;
  records(): Records {
    if (this.boards && Date.now() - this.boards.at < 60_000) return this.boards.rows; const all = [...this.byId.values()], rows: Records = {};
    for (const route of Object.keys(ROUTES) as Route[]) { const l = all.flatMap((a) => { const b = this.cardsOf(a)[route]; return b ? [{ ...b, a }] : []; }).sort(ahead).slice(0, BOARD_ROWS); if (l.length) rows[route] = l.map(({ a, strokes, at }) => ({ strokes, at, name: a.name, card: this.cardOf(a.id) })); }
    this.boards = { at: Date.now(), rows }; return rows;
  }
  /** Counts toward the goals of the day and pays out. */
  did(id: string, deeds: Deed[], pay?: (best: Bests) => Earned[], best?: { eighteen: boolean; par: number }): { items: Earned[]; coins: number; daily: Daily } | null {
    const a = this.byId.get(id); if (!a) return null; let daily = today(a.daily, Date.now()); const was = JSON.stringify(daily.done), bests = a.bests ??= this.bests(a), items = pay ? pay(bests) : [];
    for (const d of deeds) { const n = advance(daily, d); daily = n.daily; items.push(...n.paid); }
    if (pay && !daily.round && !deeds.some((d) => d.t === 'win')) { daily = { ...daily, round: true }; items.push({ what: 'First round of the day', coins: payNow().first }); }
    if (best) { const k = best.eighteen ? 1 : 0; bests[k] = Math.min(bests[k] ?? Infinity, best.par); }
    a.daily = daily; a.coins = (a.coins ?? 0) + items.reduce((s, i) => s + i.coins, 0); if (!items.length && !best && JSON.stringify(daily.done) === was) return null; this.save(a); return { items, coins: a.coins, daily };
  }
  /** What an account owns. Whoever dressed their golfer before there was a shop keeps what they were wearing. */
  belongings(a: Account): string[] { return (a.items ??= a.look ? [...wearing(dressed(a.look.outfit)), ...(a.look.cartColour === 'green' || a.look.cartColour === 'navy' ? [itemId('paint', 'paint', OLD_PAINT[a.look.cartColour])] : [])] : []); }
  /** With the clubs that are the owner's alone. */
  things(a: Account): string[] { return this.isOwner(a) ? [...this.belongings(a), ...OWNER_ITEMS] : this.belongings(a); }
  /** The owner's numbers, put to work when the server starts and each time they change. */
  weigh(): void { applyBalance(this.numbers()); setTourBook((this.owner && this.byId.get(this.owner)?.balance?.tours) || []); setHosted((this.owner && this.byId.get(this.owner)?.hosted) || []); }
  numbers(): Values { return (this.owner && this.byId.get(this.owner)?.balance?.values) || {}; }
  /** `null` puts a number back to how the game was made. */
  retune(a: Account, change: unknown): string {
    if (!this.isOwner(a)) throw new Refusal('Nothing here.', 404); if (typeof change !== 'object' || !change) throw new Refusal('Nothing was changed.');
    const was = a.balance?.values ?? {}, next: Record<string, unknown> = { ...was }; for (const [k, v] of Object.entries(change)) if (v === null) delete next[k]; else next[k] = v;
    const values = cleanValues(next), what = [...new Set([...Object.keys(was), ...Object.keys(values)])].flatMap((key) => { const base = knobOf(key)?.base ?? 0, from = was[key] ?? base, to = values[key] ?? base; return from === to ? [] : [{ key, from, to }]; });
    if (!what.length) throw new Refusal('Nothing was changed.'); const at = Date.now(), old = a.balance?.tours ?? [], v = Object.fromEntries(Object.entries(values).filter(([k]) => k.startsWith('tour:'))), first = old.filter((b) => b.at < at - 30 * 86_400_000).length - 1;
    const tours = what.some((w) => w.key.startsWith('tour:')) ? [...old.slice(Math.max(0, first)).filter((b) => b.at !== at), { at, v }].slice(-200) : old;
    a.balance = { values, log: [...(a.balance?.log ?? []), { at, what: what.slice(0, 40), ...(what.length > 40 ? { more: what.length - 40 } : {}) }].slice(-60), ...(tours.length ? { tours } : {}) }; this.save(a); this.weigh(); return `Saved for everybody. ${what.length} ${what.length === 1 ? 'number' : 'numbers'} changed`;
  }
  /** The price is the shop's own, never the browser's. */
  buy(a: Account, id: unknown): string {
    const item = itemOf(id), items = this.belongings(a); if (!item || isPrivate(item.id)) throw new Refusal('The shop does not have that.', 404); if (owns(items, item.id)) throw new Refusal('You already have that.', 409);
    if (needsBag(items, item.id)) throw new Refusal('Buy the bag first, in any colour.'); const left = (a.coins ?? 0) - priceFor(items, item.id); if (left < 0) throw new Refusal(`That is ${-left} coins more than you have.`, 402); a.coins = left; items.push(item.id); this.save(a); return item.slot === 'panel' || item.slot === 'trim' ? 'That colour is yours' : `${item.name} is yours`;
  }

  // ------------------------------------------------------------ the owner of the game
  /** One account, by its id: the name alone would pass to whoever took it next. */
  isOwner(a: Account | null): boolean { return !!a && !!this.owner && a.id === this.owner; }
  hand(by: Account, to: Account, coins: unknown, given: unknown, taken: unknown, note: unknown): string {
    if (!this.isOwner(by)) throw new Refusal('Nothing here.', 404);
    const n = coins === undefined || coins === null || coins === '' ? 0 : Number(coins); if (!Number.isSafeInteger(n) || Math.abs(n) > 1_000_000) throw new Refusal('Give a whole number of coins, a million at most.');
    const ids = (v: unknown) => [...new Set((Array.isArray(v) ? v : []).filter((i): i is string => i === EVERYTHING || (itemOf(i) !== null && !isPrivate(i as string))))], had = this.belongings(to), more = ids(given).filter((i) => !had.includes(i) && !isFirst(i)), less = ids(taken).filter((i) => had.includes(i)); if (!n && !more.length && !less.length) throw new Refusal('Choose something to give.');
    const words = typeof note === 'string' ? [...note.replace(/[\p{C}]/gu, ' ').trim()].slice(0, 120).join('') : '', was = to.coins ?? 0; to.coins = Math.max(0, was + n); to.items = [...had.filter((i) => !less.includes(i)), ...more]; if (less.length && to.look) to.look = { ...to.look, outfit: allowed(dressed(to.look.outfit), to.items), kit: allowedKit(to.look.kit ?? {}, to.items), stuff: allowedStuff(cleanStuff(to.look.stuff), to.items) };
    if (n > 0 || more.length) to.gifts = [...(to.gifts ?? []), { at: Date.now(), coins: Math.max(0, n), items: more, note: words }].slice(-20);
    const at = Date.now(), log = (coins: number, items: string[], gone: boolean) => { if (coins || items.length) (by.handed ??= []).push({ at, to: to.username, coins, items, taken: gone, note: words }); }; log(Math.max(0, n), more, false); log(Math.max(0, was - to.coins), less, true); by.handed = by.handed?.slice(-100);
    this.save(to); if (by !== to) this.save(by); return `${to.name} now has ${to.coins} coins`;
  }
  /** Whether the club is closed: new accounts need a key from the owner, and guests stay on the range. Without an owner nobody could hand out keys. */
  get closed(): boolean { return !!this.owner; }
  /** The unused key somebody holds; null where none is needed. */
  private fits(ip: string, key: unknown): SignKey | null {
    if (!this.closed) return null; const k = plain(key), who = `key ${ip}`; if (!k) throw new Refusal('You need a key to create an account. Ask the club for one.', 403); this.wrong.check(who);
    const found = this.byId.get(this.owner!)?.keys?.find((q) => !q.used && plain(q.code) === k);
    // The account itself remembers its key too, so that a key stays used whatever happens to the list.
    if (!found || [...this.byId.values()].some((a) => a.key === found.code)) { this.wrong.count(who); throw new Refusal('That key is not right, or somebody has already used it.', 403); } return found;
  }
  makeKeys(by: Account, count: unknown, note: unknown): string {
    if (!this.isOwner(by)) throw new Refusal('Nothing here.', 404); const n = count === undefined ? 1 : Number(count); if (!Number.isInteger(n) || n < 1 || n > 20) throw new Refusal('Make 1 to 20 keys at a time.');
    const had = by.keys ?? [], open = had.filter((k) => !k.used).length; if (open + n > KEYS_MOST) throw new Refusal(`There are ${open} keys nobody has used yet. Use or remove some first.`);
    const words = typeof note === 'string' ? [...note.replace(/[\p{C}]/gu, ' ').trim()].slice(0, 40).join('') : '', all = new Set(had.map((k) => k.code)), made: SignKey[] = [];
    while (made.length < n) { const code = newCode(); if (!all.has(code)) { all.add(code); made.push({ code, at: Date.now(), note: words }); } }
    const used = had.filter((k) => k.used).slice(-1000); by.keys = [...had.filter((k) => !k.used || used.includes(k)), ...made]; this.save(by); return n === 1 ? 'Key made' : `${n} keys made`;
  }
  dropKey(by: Account, code: unknown): string {
    if (!this.isOwner(by)) throw new Refusal('Nothing here.', 404); const k = by.keys?.find((q) => q.code === code); if (!k) throw new Refusal('That key is gone already.', 404); if (k.used) throw new Refusal('Somebody has used that key already.', 409);
    by.keys = by.keys!.filter((q) => q !== k); this.save(by); return 'Key removed. It no longer works';
  }
  tally(id: string, shots: number, longest: number) { const a = this.byId.get(id); if (!a || !shots) return; a.stats.shots += shots; a.stats.longest = Math.max(a.stats.longest, Math.round(longest * 10) / 10); this.save(a); }

  befriend(a: Account, username: unknown): string {
    const b = this.find(username); if (!b) throw new Refusal('Nobody has that username.', 404); if (b === a) throw new Refusal('That is your own username.');
    if (a.friends.includes(b.id)) throw new Refusal(`${b.name} is already a friend.`); if (a.friends.length >= 200) throw new Refusal('Your list of friends is full.');
    if (a.asking.includes(b.id)) { this.accept(a, b.id); return `You and ${b.name} are now friends`; }
    if (!b.asking.includes(a.id)) { if (b.asking.length >= 100) throw new Refusal(`${b.name} has too many requests waiting.`); b.asking.push(a.id); this.save(b); } return `Asked ${b.name}`;
  }
  accept(a: Account, id: string) { const b = this.byId.get(id); if (!b || !a.asking.includes(id)) return; a.asking = a.asking.filter((x) => x !== id); b.asking = b.asking.filter((x) => x !== a.id); if (!a.friends.includes(id)) a.friends.push(id); if (!b.friends.includes(a.id)) { b.friends.push(a.id); b.news = [...(b.news ?? []).filter((n) => n.who !== a.id), { at: Date.now(), who: a.id }].slice(-20); } this.save(a); this.save(b); }
  decline(a: Account, id: string) { a.asking = a.asking.filter((x) => x !== id); this.save(a); }
  cancel(a: Account, b: Account) { b.asking = b.asking.filter((x) => x !== a.id); this.save(b); }
  unfriend(a: Account, b: Account) { a.friends = a.friends.filter((x) => x !== b.id); b.friends = b.friends.filter((x) => x !== a.id); a.news = a.news?.filter((n) => n.who !== b.id); b.news = b.news?.filter((n) => n.who !== a.id); this.save(a); this.save(b); }
}
