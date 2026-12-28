/** Runs the tournaments: who has entered, how their cards stand, and who is paid. The cards live with the accounts. */
import { today, type Daily, type Earned } from '../shared/rewards';
import { DAY, award, ENTRANTS_MIN, MEMBERS, beforeEvent, cutOf, eventOf, eventsAt, feeOf, holesDone, npcBoard, paidPlaces, placeText, poolOf, prizes, rank, stillOpen, type Standing, type TourEvent, type TourNow, type TourView } from '../shared/tour';
import { newRound, parText, strokesTotal, toPar, type Round } from '../shared/round';
import { Refusal, type Account, type Accounts } from './accounts';

/** One member's card in one tournament. */
export interface Entry { at: number; round: Round; /** What the room remembers about picked-up holes and the record, so that carrying on later changes nothing. */ keep?: unknown; /** What it cost to enter. */ fee?: number; /** Picked up on too many holes to be placed. */ out?: true; /** Coins won, once it is settled. */ paid?: number }
/** Settled cards are kept a while, for the last winners. */ const KEEP = 16 * DAY;

export class Tours {
  constructor(private accounts: Accounts, private now: () => number = Date.now) {}
  private entry(a: Account, id: string): Entry | undefined { return a.tours?.[id]; }
  /** Opens a card, or finds the one begun earlier. */
  enter(a: Account, id: unknown): { event: TourEvent; entry: Entry } {
    const event = eventOf(id), had = event && this.entry(a, event.id); if (!event || !stillOpen(event, this.now(), !!had)) throw new Refusal('That tournament has closed. The next one is already open.', 410);
    if (had?.round.done) throw new Refusal('You have already played this one.'); if (had) return { event, entry: had };
    const fee = feeOf(event.kind), left = (a.coins ?? 0) - fee; if (left < 0) throw new Refusal(`It costs ${fee} coins to enter, and you have ${a.coins ?? 0}. The tournaments against the computer are free.`, 402); if (fee) a.coins = left;
    const entry: Entry = { at: this.now(), round: newRound(0, event.route), ...(fee ? { fee } : {}) }; (a.tours ??= {})[event.id] = entry; this.accounts.save(a); return { event, entry };
  }
  /** Members who have entered, best first; those still out there included. */
  private members(e: TourEvent, you?: Account, only = false): Standing[] {
    const l = []; for (const a of this.accounts.byId.values()) { const t = this.entry(a, e.id); if (!t || t.out || (only ? !t.round.done : !holesDone(t.round) && a !== you)) continue; l.push({ name: a.name, par: toPar(t.round), thru: holesDone(t.round), card: this.accounts.cardOf(a.id), ...(a === you ? { you: true as const } : {}) }); } return rank(l);
  }
  private entered(e: TourEvent): number { let n = 0; for (const a of this.accounts.byId.values()) if (this.entry(a, e.id)) n++; return n; }
  board(e: TourEvent, a: Account | null): Standing[] {
    const t = a && this.entry(a, e.id), l = e.kind === 'npc' ? npcBoard(e, t && !t.out ? { name: a.name, round: t.round } : null) : this.members(e, a ?? undefined); return e.kind === 'npc' && t?.round.done ? award(e, l) : l;
  }
  /** After every stroke. Returns the leaderboard to show, and what was won if that is already certain. */
  played(accountId: string, id: string, round: Round, keep: unknown, out = false): { now: TourNow; earned: Earned[]; coins: number; daily: Daily } | null {
    const a = this.accounts.byId.get(accountId), e = eventOf(id), t = a && e && this.entry(a, e.id); if (!a || !e || !t || t.paid !== undefined || t.round.done || !stillOpen(e, this.now(), true)) return null;
    // A card only ever goes forward, whatever else may still be holding an older copy of it.
    const count = (r: Round) => strokesTotal(r) + r.strokes; if (count(round) <= count(t.round)) return null; if (out) t.out = true;
    t.round = round; t.keep = keep; let earned: Earned[] = [];
    if (round.done && e.kind === 'npc') { const me = award(e, npcBoard(e, { name: a.name, round })).find((s) => s.you)!; t.paid = t.out ? 0 : me.coins!; if (t.paid) { a.coins = (a.coins ?? 0) + t.paid; earned = [{ what: `${placeText(me.place)} in the ${e.name}`, coins: t.paid }]; } }
    this.accounts.save(a); return { now: this.at(e, a), earned, coins: a.coins ?? 0, daily: today(a.daily, this.now()) };
  }
  at(e: TourEvent, a: Account): TourNow { const t = this.entry(a, e.id), board = this.board(e, a); return { id: e.id, kind: e.kind, name: e.name, closes: e.closes, board: board.filter((s, i) => i < 60 || s.you), players: board.length, places: paidPlaces(e.kind, board.length), cut: cutOf(e.kind, board), ...(t?.out ? { out: true } : {}), ...(t?.round.done ? { done: true, paid: t.paid ?? null } : {}) }; }
  standing(id: string, accountId: string): TourNow | null { const e = eventOf(id), a = this.accounts.byId.get(accountId); return e && a ? this.at(e, a) : null; }
  /** What is on, and how this member stands in each. A card begun in one that has just closed can still be finished. */
  list(a: Account | null): TourView[] {
    const ms = this.now(), open = eventsAt(ms), late = a ? Object.entries(a.tours ?? {}).flatMap(([id, t]) => { const e = eventOf(id); return e && !t.round.done && e.closes <= ms && stillOpen(e, ms, true) ? [e] : []; }) : [];
    return [...open, ...late].map((e) => {
      const board = this.board(e, a), t = a && this.entry(a, e.id), me = board.find((s) => s.you), entered = e.kind === 'npc' ? 0 : this.entered(e), was = beforeEvent(e), won = e.kind === 'npc' ? [] : this.members(was, undefined, true).slice(0, 3);
      return { id: e.id, kind: e.kind, level: e.level, name: e.name, route: e.route, closes: e.closes, pool: poolOf(e, entered), fee: feeOf(e.kind), entered,
        // With hardly anybody in yet, it shows what the least number would share.
        prizes: e.kind === 'npc' ? prizes(e, 0, 0) : MEMBERS[e.kind].shares[paidPlaces(e.kind, Math.max(ENTRANTS_MIN, entered)) - 1].map((x) => Math.round((x * poolOf(e, Math.max(ENTRANTS_MIN, entered))) / 10) * 10), players: board.length, places: paidPlaces(e.kind, board.length), board: board.slice(0, 100), last: won.map((s) => ({ name: s.name, par: s.par })),
        mine: t ? { thru: holesDone(t.round), par: toPar(t.round), done: t.round.done, place: me?.place ?? 0, coins: t.paid ?? null, ...(t.out ? { out: true } : {}) } : null };
    });
  }
  /** Pays the members' tournaments that have closed. Working it out twice gives the same answer, and each card is paid once. */
  settle(): void {
    const ms = this.now(), due = new Map<string, TourEvent>();
    for (const a of this.accounts.byId.values()) for (const [id, t] of Object.entries(a.tours ?? {})) { const e = eventOf(id); if (!e || ms > e.closes + KEEP) { delete a.tours![id]; this.accounts.save(a); } else if (t.paid === undefined && !stillOpen(e, ms, true)) due.set(id, e); }
    for (const e of due.values()) {
      const entered = e.kind === 'npc' ? 0 : this.entered(e), l = e.kind === 'npc' ? [] : award(e, this.members(e, undefined, true), entered), by = new Map(l.map((s) => [s.card, s]));
      for (const a of this.accounts.byId.values()) {
        const t = this.entry(a, e.id); if (!t || t.paid !== undefined) continue; const s = by.get(this.accounts.cardOf(a.id)); t.paid = s?.coins ?? 0;
        // Nobody to play against, or nobody who finished: the fees go back.
        if (t.fee && (entered < ENTRANTS_MIN || !l.length)) { a.coins = (a.coins ?? 0) + t.fee; a.gifts = [...(a.gifts ?? []), { at: ms, coins: t.fee, items: [], note: `Your fee for the ${e.name} is back: ${entered < ENTRANTS_MIN ? 'nobody else entered' : 'nobody finished'}`, prize: true }].slice(-20); }
        if (s?.coins) { a.coins = (a.coins ?? 0) + s.coins; a.gifts = [...(a.gifts ?? []), { at: ms, coins: s.coins, items: [], note: `${placeText(s.place)} of ${l.length} in the ${e.name}, at ${parText(s.par)}`, prize: true }].slice(-20); } this.accounts.save(a);
      }
    }
  }
}
