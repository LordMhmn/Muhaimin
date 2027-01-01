/** Runs the tournaments: who has entered, how their cards stand, and who is paid. The cards live with the accounts. */
import { today, type Daily, type Earned } from '../shared/rewards';
import { ROUTES, SITES, siteOn, type Route } from '../shared/course';
import { cleanSky, settled } from '../shared/sky';
import { afterEvent, HOSTED_MOST, HOST_AHEAD, HOST_LEAST, HOST_MOST, hostedAt, type Hosted, BACK_IN, DAY, award, ENTRANTS_MIN, beforeEvent, cardKey, cutOf, eventOf, eventsAt, holesDone, npcBoard, paidPlaces, placeText, poolOf, prizes, rank, rulesFor, skyOf, stillOpen, tryOf, type Standing, type TourEvent, type TourNow, type TourView } from '../shared/tour';
import { newRound, parText, strokesTotal, toPar, type Round } from '../shared/round';
import { Refusal, type Account, type Accounts } from './accounts';

/** One member's card for one try in one tournament. */
export interface Entry { at: number; round: Round; /** What the room remembers about picked-up holes and the record, so that carrying on later changes nothing. */ keep?: unknown; /** What it cost to enter. */ fee?: number; /** Picked up on too many holes to be placed. */ out?: true; /** Coins won, once it is settled. */ paid?: number;
  /** Begun under the rule that leaving ends it. Cards from before could be put away and carried on with. */ strict?: true; /** Since when its player has been out of reach. */ gone?: number; /** Left in the middle. */ void?: true }
/** Settled cards are kept a while, for the last winners. */ const KEEP = 16 * DAY;

export class Tours {
  constructor(private accounts: Accounts, private now: () => number = Date.now) {}
  /** All a member's tries in one tournament, first to last. */
  private tries(a: Account, e: TourEvent): { key: string; t: Entry }[] { const l = []; for (let n = 1; n <= 9; n++) { const key = cardKey(e.id, n), t = a.tours?.[key]; if (!t) break; l.push({ key, t }); } return l; }
  /** Left, or out of reach for too long. */
  private dead(t: Entry): boolean { return !t.round.done && (!!t.void || (!!t.strict && t.gone !== undefined && this.now() - t.gone > BACK_IN)); }
  /** The one that speaks for a member: the one asked for, or their best finished one, or the one being played. */
  private best(a: Account, e: TourEvent, only: boolean, key?: string): Entry | undefined {
    const l = this.tries(a, e).filter(({ t }) => !t.out && !this.dead(t)), own = key && l.find((x) => x.key === key && !x.t.round.done); if (own) return own.t;
    return l.filter(({ t }) => t.round.done).sort((x, y) => toPar(x.t.round) - toPar(y.t.round))[0]?.t ?? (only ? undefined : l.at(-1)?.t);
  }
  /** Opens a card, or finds the one being played. */
  enter(a: Account, id: unknown, strict = true): { event: TourEvent; entry: Entry; key: string } {
    const event = eventOf(id), l = event ? this.tries(a, event) : [], had = l.find(({ t }) => !t.round.done && !this.dead(t)); if (event && event.opens > this.now()) throw new Refusal(`The ${event.name} has not opened yet.`, 409); if (!event || !stillOpen(event, this.now(), !!had)) throw new Refusal('That tournament has closed. The next one is already open.', 410);
    if (had) { if (had.t.gone) { delete had.t.gone; this.accounts.save(a); } return { event, entry: had.t, key: had.key }; }
    const { fee, tries } = rulesFor(event); if (l.length >= tries) throw new Refusal(tries === 1 ? 'You have had your one try at this one.' : `You have had your ${tries} tries at this one.`);
    const left = (a.coins ?? 0) - fee; if (left < 0) throw new Refusal(`It costs ${fee} coins to enter, and you have ${a.coins ?? 0}. Rounds and daily goals earn more.`, 402); if (fee) a.coins = left;
    const key = cardKey(event.id, l.length + 1), entry: Entry = { at: this.now(), round: newRound(0, event.route), ...(fee ? { fee } : {}), ...(strict ? { strict } : {}) }; (a.tours ??= {})[key] = entry; this.accounts.save(a); return { event, entry, key };
  }
  private find(accountId: string, key: string) { const a = this.accounts.byId.get(accountId), t = a?.tours?.[key]; return a && t && !t.round.done && t.strict && !this.dead(t) ? { a, t } : null; }
  /** Left on purpose, in the middle: that try is over. */
  quit(accountId: string, key: string): void { const f = this.find(accountId, key); if (f) { f.t.void = true; this.accounts.save(f.a); } }
  /** The line dropped or the page was closed, or they are back. */
  adrift(accountId: string, key: string, away: boolean): void { const f = this.find(accountId, key); if (!f || (f.t.gone !== undefined) === away) return; if (away) f.t.gone = this.now(); else delete f.t.gone; this.accounts.save(f.a); }
  /** Members who have entered, best first; those still out there included. `key` is the card the one looking is playing. */
  private members(e: TourEvent, you?: Account, only = false, key?: string): Standing[] {
    const l = []; for (const a of this.accounts.byId.values()) { const t = this.best(a, e, only, a === you ? key : undefined); if (!t || (only ? !t.round.done : !holesDone(t.round) && a !== you)) continue; l.push({ name: a.name, par: toPar(t.round), thru: holesDone(t.round), card: this.accounts.cardOf(a.id), ...(a === you ? { you: true as const } : {}) }); } return rank(l);
  }
  /** How many members have entered, and what they have paid between them. */
  private entered(e: TourEvent): { players: number; taken: number } { let players = 0, taken = 0; if (e.kind !== 'npc') for (const a of this.accounts.byId.values()) { const l = this.tries(a, e); if (l.length) players++; for (const { t } of l) taken += t.fee ?? 0; } return { players, taken }; }
  board(e: TourEvent, a: Account | null, key?: string): Standing[] {
    if (e.kind !== 'npc') return this.members(e, a ?? undefined, false, key);
    const l = a ? this.tries(a, e) : [], it = l.find((x) => x.key === key) ?? l.at(-1), n = it ? tryOf(it.key) : 1, on = npcBoard(e, it && a && !it.t.out && !this.dead(it.t) ? { name: a.name, round: it.t.round } : null, n); return it?.t.round.done ? award(e, on) : on;
  }
  /** After every stroke. Returns the leaderboard to show, and what was won if that is already certain. */
  played(accountId: string, key: string, round: Round, keep: unknown, out = false): { now: TourNow; earned: Earned[]; coins: number; daily: Daily } | null {
    const a = this.accounts.byId.get(accountId), e = eventOf(key), t = a && e && a.tours?.[key]; if (!a || !e || !t || t.paid !== undefined || t.round.done || this.dead(t) || !stillOpen(e, this.now(), true)) return null;
    // A card only ever goes forward, whatever else may still be holding an older copy of it.
    const count = (r: Round) => strokesTotal(r) + r.strokes; if (count(round) <= count(t.round)) return null; if (out) t.out = true;
    t.round = round; t.keep = keep; delete t.gone; let earned: Earned[] = [];
    if (round.done && e.kind === 'npc') { const me = award(e, npcBoard(e, { name: a.name, round }, tryOf(key))).find((s) => s.you)!; t.paid = t.out ? 0 : me.coins!; if (t.paid) { a.coins = (a.coins ?? 0) + t.paid; earned = [{ what: `${placeText(me.place)} in the ${e.name}`, coins: t.paid }]; } }
    this.accounts.save(a); return { now: this.at(e, a, key), earned, coins: a.coins ?? 0, daily: today(a.daily, this.now()) };
  }
  at(e: TourEvent, a: Account, key: string): TourNow { const t = a.tours?.[key], board = this.board(e, a, key), more = rulesFor(e).tries - this.tries(a, e).length; return { id: e.id, kind: e.kind, name: e.name, closes: e.closes, board: board.filter((s, i) => i < 60 || s.you), players: board.length, places: paidPlaces(e, board.length), cut: cutOf(e, board), ...(t?.out ? { out: true } : {}), ...(t?.round.done ? { done: true, paid: t.paid ?? null } : {}), ...(more > 0 && e.closes > this.now() ? { more } : {}), ...(t?.strict ? { strict: true } : {}) }; }
  standing(id: string, accountId: string): TourNow | null { const e = eventOf(id), a = this.accounts.byId.get(accountId); return e && a ? this.at(e, a, id) : null; }
  /** What is on, and how this member stands in each. A card begun in one that has just closed can still be finished. */
  list(a: Account | null): TourView[] {
    const ms = this.now(), open = [...eventsAt(ms), ...hostedAt(ms)], late = a ? Object.entries(a.tours ?? {}).flatMap(([id, t]) => { const e = eventOf(id); return e && !t.round.done && !this.dead(t) && !open.some((o) => o.id === e.id) && stillOpen(e, ms, true) ? [e] : []; }) : [];
    return [...open, ...late].map((e) => {
      const l = a ? this.tries(a, e) : [], going = l.find((x) => !x.t.round.done && !this.dead(x.t)), top = e.kind === 'npc' ? undefined : a && this.best(a, e, true), t = going?.t ?? top ?? l.at(-1)?.t, board = this.board(e, a, going?.key), { fee, tries } = rulesFor(e), { players: entered, taken } = this.entered(e), least = Math.max(ENTRANTS_MIN, entered), me = board.find((s) => s.you), alone = e.kind === 'npc' || e.kind === 'host', won = alone ? [] : this.members(beforeEvent(e), undefined, true).slice(0, 3);
      return { id: e.id, kind: e.kind, level: e.level, ...(e.site === undefined ? {} : { site: e.site }), name: e.name, route: e.route, ...(alone ? {} : { next: afterEvent(e).route }), ...(e.host ? { winners: e.host.winners, ...(e.host.word ? { word: e.host.word } : {}) } : {}), sky: skyOf(e), opens: e.opens, closes: e.closes, tries, used: l.length, pool: poolOf(e, taken), fee, entered,
        // With hardly anybody in yet, it shows what the least number would share.
        prizes: prizes(e, least, least, taken + (least - entered) * fee), players: board.length, places: paidPlaces(e, board.length), board: board.slice(0, 100), last: won.map((s) => ({ name: s.name, par: s.par })),
        mine: t ? { thru: holesDone(t.round), par: toPar(t.round), done: t.round.done, place: me?.place ?? 0, coins: t.paid ?? null, ...(t.out ? { out: true } : {}), ...(this.dead(t) ? { void: true } : {}) } : null };
    });
  }
  // ---------------------------------------------------------------- hosted by the owner
  private hosting(a: Account): Hosted[] { if (!this.accounts.isOwner(a)) throw new Refusal('Nothing here.', 404); return a.hosted ?? []; }
  /** Everything they set up, newest first. */
  hosted(a: Account) { return [...this.hosting(a)].reverse().map((h) => { const e = eventOf(h.id), { players, taken } = e ? this.entered(e) : { players: 0, taken: 0 }; return { ...h, entered: players, taken }; }); }
  /** Sets one up. Nothing about it changes afterwards, because people pay to enter on these terms. */
  host(a: Account, b: Record<string, unknown>): Hosted {
    const ms = this.now(), had = this.hosting(a), line = (v: unknown, most: number) => (typeof v === 'string' ? [...v.replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, most).join('').trim() : ''), whole = (v: unknown, least: number, most: number, what: string) => { const n = Number(v ?? NaN); if (!Number.isInteger(n) || n < least || n > most) throw new Refusal(`${what} has to be from ${least} to ${most.toLocaleString('en')}.`); return n; };
    const name = line(b.name, 32), word = line(b.word, 140); if (name.length < 3) throw new Refusal('Give the tournament a name.'); if (typeof b.route !== 'string' || !Object.hasOwn(ROUTES, b.route)) throw new Refusal('Choose a course.');
    const prizes = whole(b.prizes, 0, 1_000_000, 'The prize money'), fee = whole(b.fee, 0, 100_000, 'The entry fee'), tries = whole(b.tries, 1, 5, 'The number of tries'), winners = whole(b.winners, 1, 5, 'The number of winners'); if (!prizes && !fee) throw new Refusal('Put up some prize money, or ask for an entry fee.');
    const closes = Number(b.closes), opens = Math.max(ms, Number(b.opens)); if (!Number.isFinite(opens) || !Number.isFinite(closes)) throw new Refusal('Choose when it starts and ends.');
    if (closes - opens < HOST_LEAST) throw new Refusal('It has to be open for at least half an hour.'); if (closes - opens > HOST_MOST) throw new Refusal('It can be open for a month at most.'); if (opens > ms + HOST_AHEAD) throw new Refusal('It can start three months from now at the latest.');
    if (had.filter((h) => !h.off && h.closes > ms).length >= HOSTED_MOST) throw new Refusal(`There can be ${HOSTED_MOST} at a time.`);
    const h: Hosted = { id: `host-${ms.toString(36)}${Math.random().toString(36).slice(2, 5)}`, at: ms, name, route: b.route as Route, opens, closes, prizes, fee, tries, winners, sky: settled(cleanSky(b.sky ?? 'any')), ...(word ? { word } : {}) };
    a.hosted = [...had.filter((x) => x.closes > ms - 60 * DAY), h]; this.accounts.save(a); this.accounts.weigh(); return h;
  }
  /** The words for telling everybody once more. */
  again(a: Account, id: unknown): string { const ms = this.now(), h = this.hosting(a).find((x) => x.id === id && !x.off && x.closes > ms); if (!h) throw new Refusal('That tournament is not there.', 404); const left = Math.round(((h.opens > ms ? h.opens : h.closes) - ms) / 60_000), span = left < 120 ? `${Math.max(1, left)} minutes` : left < 2880 ? `${Math.round(left / 60)} hours` : `${Math.round(left / 1440)} days`; return `The ${h.name} at ${SITES[siteOn(h.route)].name} ${h.opens > ms ? `opens in ${span}` : `is open for another ${span}`}. ${(h.prizes + this.entered(eventOf(h.id)!).taken).toLocaleString('en')} coins to play for`; }
  /** Calls one off before it closes: every fee goes back, and the cards are thrown away. */
  callOff(a: Account, id: unknown): Hosted {
    const ms = this.now(), h = this.hosting(a).find((x) => x.id === id), e = h && eventOf(h.id); if (!h || !e) throw new Refusal('That tournament is not there.', 404); if (ms >= h.closes) throw new Refusal('It has already closed.', 409);
    for (const m of this.accounts.byId.values()) {
      const l = this.tries(m, e), back = l.reduce((s, { t }) => s + (t.fee ?? 0), 0); if (!l.length) continue; for (const { key } of l) delete m.tours![key];
      if (back) { m.coins = (m.coins ?? 0) + back; m.gifts = [...(m.gifts ?? []), { at: ms, coins: back, items: [], note: `Your fee for the ${h.name} is back: it was called off`, prize: true }].slice(-20); } this.accounts.save(m);
    }
    h.off = ms; this.accounts.save(a); this.accounts.weigh(); return h;
  }
  /** Since when openings have been watched for. */ private watched = Date.now();
  /** Hosted ones that have opened since the last time this was asked. Those open from the start were told of when they were made. */
  opened(): Hosted[] { const from = this.watched, ms = (this.watched = this.now()); return hostedAt(ms).map((e) => e.host!).filter((h) => h.opens > from && h.opens <= ms && h.opens > h.at); }
  /** Pays the members' tournaments that have closed. Returns the hosted ones just decided. Working it out twice gives the same answer, and each card is paid once. */
  settle(): { name: string; winners: string[]; coins: number }[] {
    const told: { name: string; winners: string[]; coins: number }[] = [], ms = this.now(), due = new Map<string, TourEvent>();
    for (const a of this.accounts.byId.values()) for (const [id, t] of Object.entries(a.tours ?? {})) { const e = eventOf(id); if (!e || ms > e.closes + KEEP) { delete a.tours![id]; this.accounts.save(a); } else if (t.paid === undefined && !stillOpen(e, ms, true)) due.set(e.id, e); }
    for (const e of due.values()) {
      const { players: entered, taken } = this.entered(e), l = e.kind === 'npc' ? [] : award(e, this.members(e, undefined, true), entered, taken), by = new Map(l.map((s) => [s.card, s])), field = l.length; if (e.host && l[0]?.coins) told.push({ name: e.name, winners: l.filter((s) => s.place === 1).map((s) => s.name), coins: l[0].coins });
      for (const a of this.accounts.byId.values()) {
        const l = this.tries(a, e).map((x) => x.t), top = this.best(a, e, true); if (!l.length || l.every((t) => t.paid !== undefined)) continue; const s = by.get(this.accounts.cardOf(a.id)); let back = 0;
        // Nobody to play against, or nobody who finished: the fees go back, but not for a round that was left.
        for (const t of l) { if (t.fee && t.paid === undefined && !this.dead(t) && (t.round.done || !t.strict) && (entered < ENTRANTS_MIN || !field)) back += t.fee; t.paid = t === top ? (s?.coins ?? 0) : (t.paid ?? 0); }
        if (back) { a.coins = (a.coins ?? 0) + back; a.gifts = [...(a.gifts ?? []), { at: ms, coins: back, items: [], note: `Your fee for the ${e.name} is back: ${entered < ENTRANTS_MIN ? 'nobody else entered' : 'nobody finished'}`, prize: true }].slice(-20); }
        if (s?.coins) { a.coins = (a.coins ?? 0) + s.coins; a.gifts = [...(a.gifts ?? []), { at: ms, coins: s.coins, items: [], note: `${placeText(s.place)} of ${field} in the ${e.name}, at ${parText(s.par)}`, prize: true }].slice(-20); } this.accounts.save(a);
      }
    }
    return told;
  }
}
