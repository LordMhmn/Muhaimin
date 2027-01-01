import { botGear } from '../shared/bot';
import { playsMusic } from '../shared/stuff';
import { carried, weighed } from '../shared/gear';
import { isOwners, modelOf } from '../shared/gear';
import { isTrick, trickOf, tricked } from '../shared/trick';
import { getClub } from '../shared/clubs';
import { garment } from '../shared/wardrobe';
import { dressed } from '../shared/wardrobe';
import { isClubId, type ClubId } from '../shared/clubs';
import { clamp } from '../shared/math';
import { FLIGHT_PACE, simulateShot } from '../shared/physics';
import { EMOTES, EMOTE_GAP_MS, type Emote,
  MIN_SHOT_GAP_MS, RECONNECT_GRACE_MS,
  wrapAim, type Place, type PlayerState, type Profile, type ServerMessage, type ShotEvent,
} from '../shared/protocol';
import { BAY_COUNT } from '../shared/range';
import { SEATS, SEAT_REACH, cleanSeat } from '../shared/houses';
import { parkByTee } from '../shared/route';
import { loadBag, CART_BOOST, CART_REACH, CART_SPEED, cartFits, cartGap, cartRoom, parkNear, parked, seatAt, stepOut, type CartPose } from '../shared/cart';
import { afterShot, besideLie, canConcede, concede, newRound, pickUp, played, UNDO_MS, strokesTotal, toPar, type Round } from '../shared/round';
import { CARDS, ROUTES, courseOf, isEighteen, siteOn, teeOk, type Route } from '../shared/course';
import { NINES, type Nine } from '../shared/handicap';
import { STILL, weather, windAt } from '../shared/wind';
import type { TourNow } from '../shared/tour';
import type { Venue, VenueId } from '../shared/venue';
import { venueOf } from '../shared/venues';
import type { Hour } from '../shared/hours';
import type { Sky } from '../shared/sky';
import { PLACE_REACH, RUN_SPEED, canStand, safeSpot, onGrid, placeProblem } from '../shared/walk';
import { PLAIN_RULES, PLAYERS_MAX, WATCHERS_MAX, cleanTune, type Rules } from '../shared/game';
import { LOOKS, type ClientMessage, type Look, type Outfit, type Spot } from '../shared/protocol';
import { Flight, type Before, type SavedFlight } from './flight';
import { PICKUPS_MAX, beats, nineIsDone, nineToPar, payFor, payForWin, payNow, shotDeed, type Bests, type Daily, type Deed, type Earned, type Pay } from '../shared/rewards';
import { ballAt, cleanLoft, evaluateSwing, fromLie, grabbed, measured, sanitiseSwing, type Hand } from '../shared/swing';

/** This runs on the server, and inside the browser for a game that needs no server. Nothing here may depend on Node. */
export interface Socket { readonly readyState: number; readonly OPEN: number; send(text: string): void; close(code?: number, reason?: string): void }
const randomUUID = () => globalThis.crypto.randomUUID();
/** What a room tells the record books. */
export interface Ledger {
  finished(account: string, scores: number[], others: string[], nine: Nine): number | null; /** Whether this score on these holes would be the best ever. */ beaten?(route: Route, strokes: number): boolean; tally(account: string, shots: number, longest: number): void;
  /** Counts what a player did toward the goals of the day, and pays what they have earned. */ did(account: string, deeds: Deed[], pay?: (best: Bests) => Earned[], best?: { eighteen: boolean; par: number }): { items: Earned[]; coins: number; daily: Daily } | null;
  /** Whether this account is the owner of the game; an empty one is somebody who is not signed in. */ owner?(account: string): boolean;
  /** A whole eighteen without a hole missing. True if nobody has done better on it. */ eighteen?(account: string, route: Route, strokes: number): boolean;
  /** A card in a tournament has moved on. */ tour?(account: string, id: string, round: Round, keep: unknown, out: boolean): { now: TourNow; earned: Earned[]; coins: number; daily: Daily } | null; standing?(account: string, id: string): TourNow | null; /** A player in a tournament is out of reach, or back. */ adrift?(account: string, id: string, away: boolean): void;
}
type Who = { id: string; index: number | null; card?: string } | null;
export interface Member {
  /** Whose account they are signed in to. */ account: string | null;
  state: PlayerState;
  /** Secret that lets the same browser reclaim its bay after a dropped connection. */
  token: string;
  socket: Socket | null;
  lastShotAt: number;
  lastClientShot: number;
  dropTimer: ReturnType<typeof setTimeout> | null;
  /** Metres this player may still cover, topped up with time: nobody can outrun a sprint. */
  stride: number; strideAt: number;
  /** Picked up on a hole of these nines without playing a shot, so they are not a score. */ skipped?: Nine[];
  /** Nines on which the owner's own clubs or the trick putter were used: nothing on them counts. */ tricked?: Nine[]; /** Longest shot with honest clubs. */ far?: number;
  /** The card they had when they sat out. */ kept?: Round;
  /** The nines of this round already written into the record. */ logged?: Nine[]; earned?: { index: number | null };
  /** Holes picked up on each nine, and whether this round, and winning it, have been paid for. */ lifted?: number[]; paid?: boolean; won?: boolean;
}
/** A room put away while one server hands over to the next. A change to what is in here needs a new number: a game in an older form is let go rather than half understood. */
export const SAVED = 1;
/** The card of somebody whose browser went away in the middle of a round the others are still playing. */
export interface Held { account: string | null; round: Round; keep: Partial<Pick<Member, 'skipped' | 'tricked' | 'logged' | 'lifted' | 'paid'>> }
export interface SavedRoom { v: number; code: string; isPublic: boolean; place: VenueId; alone: boolean; rules: Rules; hour: Hour; route: Route; seed: number; dawn: number; shots: number; live: { event: ShotEvent; at: number }[]; sky?: Sky; pays?: Pay; tour?: string; /** When it was put away. */ at?: number; held?: [string, Held][]; members: Omit<Member, 'socket' | 'dropTimer'>[]; flight: SavedFlight | null }
/** After a change of server people have this long to come back before the others are told they have gone. */
const SETTLE_MS = 9000;
/** How long a line may be down before its player counts as gone. Tests are in a hurry. */
const GRACE_MS = Number((globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.GRACE_MS) || RECONNECT_GRACE_MS;
/** Steps saved up while messages are delayed. */
const STRIDE_MAX = 14;
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Pages opened before there were eighteen clubs to choose from: they are told it is the one next to it. */
const NEXT_TO: Record<string, string> = { '7W': '5W', '3H': '4H', '5H': '4H', GW: 'PW', LW: 'SW' };
/** And what their clothes were most like. */
const NEXT_CUT: Record<string, string> = { zip: 'longtee', mock: 'tee', joggers: 'trousers', rope: 'cap', trucker: 'cap' };
export const oldPages = new WeakSet<Socket>(), forPage = (ws: Socket, text: string) => (oldPages.has(ws) ? text.replace(/"(7W|3H|5H|GW|LW)"/g, (_, c: string) => `"${NEXT_TO[c]}"`).replace(/"(top|bottom|hat)":"([\w-]+)"/g, (_, s: 'top', k: string) => { const { cut } = garment(k, s); return `"${s}":"${NEXT_CUT[cut] ?? cut}"`; }) : text);
export const send = (ws: Socket | null, msg: ServerMessage) => {
  if (ws && ws.readyState === ws.OPEN) ws.send(forPage(ws, JSON.stringify(msg)));
};

export class Room {
  readonly members = new Map<string, Member>();
  private live: { event: ShotEvent; at: number }[] = [];
  private shotCounter = 0;

  readonly venue: Venue; /** The game being played, on the course. */ readonly flight: Flight | null;
  private seed = Math.floor(Math.random() * 1e6); private dawn = Date.now();
  /** The weather. Games opened by pages that know of none go on without. */ sky: Sky | undefined;
  /** What golf paid when this game began. */ private pays: Pay = payNow();
  /** The tournament this round belongs to. */ tour: string | null = null;
  get second() { return Math.floor((Date.now() - this.dawn) / 1000); }

  constructor(readonly code: string, readonly isPublic: boolean, readonly place: VenueId, private onEmpty: (r: Room) => void, private ledger: Ledger, readonly alone = false, rules: Rules = PLAIN_RULES, readonly hour: Hour = 'day', readonly route: Route = 'front') { this.venue = venueOf(place, route); this.flight = place === 'course' ? new Flight(this, rules) : null; }

  /** Stops the game where it is and gives everything another server needs to carry on with it. */
  pack(): SavedRoom {
    this.settled();
    const flight = this.flight?.pack() ?? null; this.flight?.close();
    return { v: SAVED, at: Date.now(), held: [...this.held], code: this.code, isPublic: this.isPublic, place: this.place, alone: this.alone, rules: this.flight?.rules ?? PLAIN_RULES, hour: this.hour, route: this.route, seed: this.seed, dawn: this.dawn, shots: this.shotCounter, live: this.live, pays: this.pays, ...(this.sky ? { sky: this.sky } : {}), ...(this.tour ? { tour: this.tour } : {}), flight,
      members: [...this.members.values()].map(({ socket: _s, dropTimer, ...m }) => { if (dropTimer) clearTimeout(dropTimer); return m; }) };
  }
  static unpack(s: SavedRoom, onEmpty: (r: Room) => void, ledger: Ledger): Room | null {
    if (s.v !== SAVED) return null; const r = new Room(s.code, s.isPublic, s.place, onEmpty, ledger, s.alone, s.rules, s.hour, s.route); r.seed = s.seed; r.dawn = s.dawn; r.shotCounter = s.shots; r.live = s.live; r.sky = s.sky; r.pays = s.pays ?? r.pays; r.tour = s.tour ?? null; r.held = new Map(s.held ?? []);
    for (const m of s.members) {
      m.state.outfit = dressed(m.state.outfit); const back: Member = { ...m, socket: null, dropTimer: null }; r.members.set(m.state.id, back); if (m.state.bot) continue;
      // For the others nobody has left, unless they are still missing in a few seconds.
      back.dropTimer = setTimeout(() => { back.state.connected = false; r.broadcast({ t: 'player', id: m.state.id, connected: false }); r.flight?.settle(); back.dropTimer = setTimeout(() => r.lapsed(back), GRACE_MS); }, SETTLE_MS);
    }
    if (s.flight) r.flight?.unpack(s.flight); return r;
  }

  get size() { return this.members.size; }
  get people() { return [...this.members.values()].filter((m) => !m.state.bot); }
  /** No place left to play in. A round is four people at most; on the range every bay may be taken. */
  get full() { return this.place === 'course' ? [...this.members.values()].filter((m) => !m.state.watcher).length >= PLAYERS_MAX : this.members.size >= BAY_COUNT; }
  /** No room even to watch. */
  get packed() { return this.place === 'course' ? [...this.members.values()].filter((m) => m.state.watcher).length >= WATCHERS_MAX : this.full; }

  byToken(token: string | undefined): Member | undefined {
    if (!token) return undefined;
    for (const m of this.members.values()) if (m.token === token) return m;
    return undefined;
  }

  /** `card` is one in a tournament begun earlier: play goes on from there. */
  join(ws: Socket, profile: Profile, who: Who = null, watch = false, card?: { round: Round; keep?: unknown }): Member {
    const member = this.seatNew(ws, profile, who, this.place === 'course' && (watch || this.full)); if (card) { Object.assign(member, card.keep ?? {}); member.state.round = card.round; }
    this.flight?.invite(); this.flight?.settle(); this.welcome(member); return member;
  }
  /** A computer golfer takes a place like anyone else, but nobody is listening at the other end. */
  addBot(name: string, outfit: Outfit, handicap: number, seed?: number): Member { const m = this.seatNew(null, { name, outfit, hand: 'right', cartColour: 'green', ...(seed === undefined ? {} : botGear(seed)) }, null); m.state.handicap = handicap; m.state.bot = true; if (seed !== undefined) m.state.seed = seed; return m; }
  private seatNew(ws: Socket | null, profile: Profile, who: Who, watcher = false): Member {
    const bay = this.freeBay(watcher), tee = ROUTES[this.route].first, home = this.venue.start(bay, tee), others = [...this.members.values()].map((o) => o.state.cart), spot = parked(this.venue.parking(bay, tee));
    const cart = this.place === 'range' || (cartFits(this.venue, spot.x, spot.z, spot.yaw) && others.every((o) => cartGap(spot, o) > 0.3)) ? spot : parkNear(this.venue, home, (home.yaw * Math.PI) / 180, others) ?? spot;
    const member: Member = {
      account: who?.id ?? null,
      stride: STRIDE_MAX, strideAt: Date.now(),
      token: randomUUID(), socket: ws, lastShotAt: 0, lastClientShot: 0, dropTimer: null,
      state: {
        ...profile, kit: weighed(profile.kit ?? {}), handicap: who?.index ?? null, name: this.uniqueName(profile.name), id: randomUUID().slice(0, 8), bay,
        x: home.x, z: home.z, yaw: home.yaw, lift: 0, ball: null, club: '7I', aim: 0, shots: 0, best: 0, connected: true,
        cart, seat: null, round: this.place === 'course' && !watcher ? newRound(bay, this.route) : null, music: null, ...(watcher ? { watcher } : {}), ...(who?.card ? { card: who.card } : {}),
      },
    };
    this.members.set(member.state.id, member); this.flight?.arrived(member);
    this.broadcast({ t: 'joined', player: member.state }, member);
    return member;
  }

  /** Same player, new socket: keep bay and stats, retire the old connection. */
  resume(member: Member, ws: Socket, profile: Profile, who: Who = null): void {
    if (member.dropTimer) { clearTimeout(member.dropTimer); member.dropTimer = null; }
    if (who?.card) member.state.card ??= who.card; const old = member.socket;
    member.socket = ws; this.adrift(member, false);
    if (old && old !== ws) {
      send(old, { t: 'error', code: 'replaced', message: 'You opened the range in another tab.' });
      old.close(4001, 'replaced');
    }
    const heard = member.lastClientShot; member.lastClientShot = 0;
    member.stride = 1000; // they kept walking while the line was down
    member.state.connected = true;
    member.state.hand = profile.hand;
    if (who) { member.state.outfit = profile.outfit; member.state.kit = weighed(profile.kit ?? {}, member.state.kit); member.state.stuff = profile.stuff; if (!playsMusic(profile.stuff)) member.state.music = null; } member.account = who?.id ?? null; member.state.handicap = who?.index ?? null; member.state.cartColour = profile.cartColour;
    if (profile.name !== member.state.name) member.state.name = this.uniqueName(profile.name, member);
    this.broadcast({ t: 'joined', player: member.state }, member); // "joined" is an upsert on the client
    this.flight?.settle(); this.welcome(member, heard);
  }

  private welcome(m: Member, heard = 0): void {
    const now = Date.now();
    this.live = this.live.filter((l) => now - l.at < (l.event.result.duration / FLIGHT_PACE) * 1000 + 2000);
    send(m.socket, {
      t: 'welcome', you: m.state.id, token: m.token, room: this.code, venue: this.place, hour: this.hour, route: this.route, isPublic: this.isPublic, alone: this.alone, day: { seed: this.seed, at: (Date.now() - this.dawn) / 1000, ...(this.sky ? { sky: this.sky } : {}) },
      players: [...this.members.values()].map((x) => x.state),
      live: this.live.map((l) => ({ ...l.event, elapsed: now - l.at })), game: this.flight?.state ?? null, heard,
    });
    const tour = this.tour && m.account && !m.state.watcher ? this.ledger.standing?.(m.account, this.tour) : null; if (tour) send(m.socket, { t: 'tour', tour });
  }

  /** The clock on a tournament round runs while its player is out of reach. */
  private adrift(m: Member, away: boolean): void { if (this.tour && m.account && !m.state.watcher) this.ledger.adrift?.(m.account, this.tour, away); }
  disconnected(m: Member, ws: Socket): void {
    if (m.socket !== ws) return; // an older, already replaced socket
    m.socket = null;
    this.look(m, null); m.state.connected = false; this.adrift(m, true);
    this.broadcast({ t: 'player', id: m.state.id, connected: false }); this.flight?.settle();
    m.dropTimer = setTimeout(() => this.lapsed(m), GRACE_MS);
  }
  /** Keeps the whole game for later, where the server has somewhere to put it. */ park: ((saved: SavedRoom) => void) | null = null;
  /** Cards kept for people whose browser went away, by the word they come back with. */ private held = new Map<string, Held>();
  /** Gone without saying goodbye: a tablet that had to load the page again, a flat battery. A round that was begun waits for them. Tournaments keep their own cards. */
  lapsed(m: Member): void {
    const r = m.state.round; if (!this.park || this.tour || m.state.watcher || !r || r.done || (!r.strokes && !played(r))) { this.remove(m); return; }
    this.settled(m); const now = m.state.round!; if (now.done) { this.remove(m); return; }
    if (this.people.length > 1) { const { skipped, tricked, logged, lifted, paid } = m; this.held.set(m.token, { account: m.account, round: now, keep: { skipped, tricked, logged, lifted, paid } }); this.remove(m); return; }
    if (m.account) this.ledger.tally(m.account, m.state.shots, m.far ?? 0); m.state.shots = 0; m.dropTimer = null; this.shut();
  }
  /** Nobody is left: put away if somebody may come back to it. */
  shut(): void { if (this.park) this.park(this.pack()); this.flight?.close(); this.members.clear(); this.onEmpty(this); }
  /** A card kept for whoever has this word, and is still who they were. */
  holds(token: string | undefined, account: string | null): boolean { const h = token ? this.held.get(token) : undefined; return !!h && h.account === account; }
  /** Back in the round with the card they had. Where everybody plays together they join at the hole being played. */
  back(token: string, ws: Socket, profile: Profile, who: Who): Member {
    const h = this.held.get(token)!; this.held.delete(token); const m = this.seatNew(ws, profile, who, this.full); if (m.state.watcher) { m.kept = h.round; } else if (this.flight?.state.together) { m.state.round = newRound(m.state.bay, this.route); this.flight.arrived(m, false, h.round); } else m.state.round = h.round;
    Object.assign(m, h.keep); this.broadcast({ t: 'joined', player: m.state }, m); this.flight?.invite(); this.flight?.settle(); this.welcome(m); return m;
  }

  remove(m: Member): void {
    this.settled(m);
    for (const o of this.members.values()) if (o !== m && o.state.seat === m.state.id) this.seat(o, null, true); // nobody is left sitting in a cart that has gone
    if (m.dropTimer) clearTimeout(m.dropTimer);
    if (!this.members.delete(m.state.id)) return;
    this.adrift(m, true); if (m.account) this.ledger.tally(m.account, m.state.shots, m.far ?? 0);
    this.broadcast({ t: 'left', id: m.state.id });
    if (!this.people.length) { if (this.held.size) this.shut(); else { this.flight?.close(); this.members.clear(); this.onEmpty(this); } } else this.flight?.gone(m);
  }

  update(m: Member, club: unknown, aim: unknown, hand: unknown): void {
    const change: { club?: ClubId; aim?: number; hand?: Hand } = {};
    if (isClubId(club)) change.club = m.state.club = club;
    if (typeof aim === 'number' && Number.isFinite(aim)) change.aim = m.state.aim = wrapAim(aim);
    if (hand === 'left' || hand === 'right') change.hand = m.state.hand = hand;
    if (Object.keys(change).length) this.broadcast({ t: 'player', id: m.state.id, ...change }, m);
  }

  move(m: Member, p: Partial<Place>): void {
    const v = this.venue; if (m.state.seat) return; // the cart moves them
    const { x, z, yaw, lift, ball } = p, st = m.state, ok = num;
    if (!ok(x) || !ok(z) || !ok(yaw) || !ok(lift)) return;
    const now = Date.now(), far = Math.hypot(x - st.x, z - st.z);
    m.stride = Math.max(m.stride > STRIDE_MAX ? m.stride : 0, Math.min(STRIDE_MAX, m.stride + ((now - m.strideAt) / 1000) * RUN_SPEED * 1.25)); m.strideAt = now;
    const refuse = (reason: string) => send(m.socket, { t: 'placed', reason, x: st.x, z: st.z, yaw: st.yaw, lift: 0, ball: st.ball });
    if (far > m.stride) return refuse('too-far');
    if (!canStand(v, x, z, clamp(lift, 0, 1))) return refuse('blocked');
    let spot: PlayerState['ball'] = null;
    if (ball && !st.watcher) {
      if (!ok(ball.x) || !ok(ball.z)) return;
      spot = st.round ? { x: ball.x, z: ball.z } : { x: onGrid(ball.x), z: onGrid(ball.z) };
      const same = st.ball && st.ball.x === spot.x && st.ball.z === spot.z;
      // On the course a ball is played from where it lies, and friends may stand close on the tee.
      if (st.round) { const l = st.round.lie; const s = spot;
        // Before the first stroke the ball may be teed anywhere behind the markers.
        const legal = !st.round.done && !st.round.wait && (Math.hypot(l.x - s.x, l.z - s.z) <= 1e-3 || (st.round.strokes === 0 && teeOk(st.round.hole, s.x, s.z)));
        if (!legal || Math.hypot(s.x - x, s.z - z) > PLACE_REACH + 1.5) { st.ball = null; return refuse('Not your ball'); }
        if (st.round.strokes === 0) st.round = { ...st.round, lie: s };
      }
      const others = [...this.members.values()].flatMap((o) => (o !== m && o.state.ball ? [o.state.ball] : []));
      const why = same || st.round ? null : Math.hypot(spot.x - x, spot.z - z) > PLACE_REACH + 0.3 ? 'Too far away' : placeProblem(v, spot.x, spot.z, others);
      if (why) { st.ball = null; return refuse(why); }
    }
    m.stride = Math.min(m.stride - far, STRIDE_MAX); if (far > 0.05 || spot) this.getUp(m);
    Object.assign(st, { x, z, yaw: wrapAim(yaw), lift: clamp(lift, 0, 1), ball: spot });
    this.broadcast({ t: 'move', id: st.id, x: st.x, z: st.z, yaw: st.yaw, lift: st.lift, ball: st.ball }, m);
  }

  /** Into a free seat at the clubhouse, or up out of it. They get up where they sat down from. */
  rest(m: Member, chair: unknown): void {
    const st = m.state, n = cleanSeat(chair); if (n === null) { this.getUp(m); return; }
    if (this.place !== 'course' || st.seat || st.ball || Math.hypot(SEATS[n].x - st.x, SEATS[n].z - st.z) > SEAT_REACH + 1.2 || [...this.members.values()].some((o) => o !== m && o.state.chair === n)) { send(m.socket, { t: 'rest', id: st.id, chair: st.chair ?? null }); return; }
    st.chair = n; this.broadcast({ t: 'rest', id: st.id, chair: n }, m);
  }
  private getUp(m: Member): void { if (m.state.chair == null) return; m.state.chair = null; this.broadcast({ t: 'rest', id: m.state.id, chair: null }, m); }
  /** Into a cart with a free seat within reach, or out of the one they are in. */
  seat(m: Member, cart: unknown, must = false): void {
    const st = m.state, was = st.seat, tell = () => this.broadcast({ t: 'seat', id: st.id, cart: st.seat });
    if (cart === null) {
      if (!was) return;
      const o = this.members.get(was)?.state; st.seat = null;
      if (o) {
        const at = stepOut(o.cart, was !== st.id, (x, z) => canStand(this.venue, x, z), must); if (!at) { st.seat = was; tell(); return; } // nowhere dry to stand
        Object.assign(st, at); if (was === st.id) o.cart.v = o.cart.steer = 0; }
      m.stride = STRIDE_MAX; tell(); return;
    }
    const owner = typeof cart === 'string' ? this.members.get(cart)?.state : undefined, own = owner?.id === st.id;
    const taken = owner && !own && [...this.members.values()].some((o) => o !== m && o.state.seat === owner.id && o.state.id !== owner.id);
    if (!owner || was || taken || Math.hypot(owner.cart.x - st.x, owner.cart.z - st.z) > CART_REACH + 1.5) { send(m.socket, { t: 'seat', id: st.id, cart: was }); return; }
    this.getUp(m); st.seat = owner.id; st.ball = null; loadBag([...this.members.values()].map((o) => o.state), st.id, owner.id); tell();
  }
  drive(m: Member, p: Partial<CartPose>): void {
    const { x, z, yaw, v, steer } = p, st = m.state, c = st.cart; if (st.seat !== st.id || !num(x) || !num(z) || !num(yaw) || !num(v) || !num(steer)) return;
    const now = Date.now(), far = Math.hypot(x - c.x, z - c.z);
    m.stride = Math.min(STRIDE_MAX * 2, m.stride + ((now - m.strideAt) / 1000) * CART_SPEED * CART_BOOST * 1.25); m.strideAt = now;
    if (far > m.stride || !cartRoom(this.venue, x, z)) { send(m.socket, { t: 'drive', id: st.id, ...c }); return; }
    // Two carts never share a place. A little overlap is only the delay between two screens.
    const to = { x, z, yaw }; for (const o of this.members.values()) if (o !== m && !o.state.gone) { const gap = cartGap(to, o.state.cart); if (gap < -0.3 && gap < cartGap(c, o.state.cart)) { send(m.socket, { t: 'drive', id: st.id, ...c, v: 0 }); return; } }
    m.stride -= far; st.cart = { x, z, yaw: clamp(yaw, -7, 7), v: clamp(v, -CART_SPEED, CART_SPEED * CART_BOOST * 1.2), steer: clamp(steer, -1, 1) };
    for (const o of this.members.values()) if (o.state.seat === st.id) Object.assign(o.state, seatAt(st.cart, o !== m), { lift: 0, yaw: wrapAim((yaw * 180) / Math.PI) });
    this.broadcast({ t: 'drive', id: st.id, ...st.cart }, m);
  }
  /** A computer golfer's cart moves on; it has already looked where it is going. */
  roll(m: Member, pose: CartPose): void {
    const st = m.state; st.cart = pose; for (const o of this.members.values()) if (o.state.seat === st.id) Object.assign(o.state, seatAt(pose, o !== m), { lift: 0, yaw: wrapAim((pose.yaw * 180) / Math.PI) });
    const r = (v: number) => Math.round(v * 1000) / 1000; this.broadcast({ t: 'drive', id: st.id, x: r(pose.x), z: r(pose.z), yaw: r(pose.yaw), v: r(pose.v), steer: r(pose.steer) }, m);
  }
  /** Gone home after the round, or back for another. */
  fade(m: Member, gone: boolean): void { if (gone) for (const o of this.members.values()) if (o !== m && o.state.seat === m.state.id) this.seat(o, null, true); m.state.gone = gone; this.broadcast({ t: 'player', id: m.state.id, gone }); }
  private carts(but: Member): CartPose[] { return [...this.members.values()].filter((o) => o !== but && !o.state.gone).map((o) => o.state.cart); }
  /** Somebody who came to watch takes a free place in the game. */
  enter(m: Member, fresh = false): void {
    const st = m.state; if (!st.watcher || !this.flight) return; if (this.full) { send(m.socket, { t: 'say', text: 'All four places are taken' }); return; }
    if (this.tour) { send(m.socket, { t: 'say', text: 'This is a tournament round: everyone plays their own card' }); return; }
    st.watcher = false; st.bay = this.freeBay(); const kept = m.kept; m.kept = undefined; st.round = newRound(st.bay, this.route); if (fresh || !kept) this.forget(m); this.flight.arrived(m, fresh, kept); this.broadcast({ t: 'joined', player: st }); this.round(m, 'go'); this.flight.settle();
  }
  /** Only for the owner: to a place on the map, to a player, or a player to them. Whoever is moved is set down on dry open ground. */
  warp(m: Member, to: unknown, who: unknown, bring: unknown): void {
    if (!this.ledger.owner?.(m.account ?? '')) return; const say = (o: Member, text: string) => send(o.socket, { t: 'say', text }), of = (id: unknown) => (typeof id === 'string' ? this.members.get(id) : undefined);
    const other = of(bring) ?? of(who), p = to as Spot | undefined, moved = bring !== undefined ? of(bring) : m; if (!moved || (other === m) || (!other && !(p && num(p.x) && num(p.z)))) return;
    const near = bring !== undefined ? m.state : other ? other.state : p!, at = safeSpot(this.venue, near.x, near.z, [...this.members.values()].filter((o) => o !== moved).map((o) => o.state), other ? 2 : 0); if (!at) { say(m, 'There is no safe ground there'); return; }
    const st = moved.state, yaw = other ? wrapAim((Math.atan2(near.x - at.x, at.z - near.z) * 180) / Math.PI) : st.yaw; for (const o of this.members.values()) if (o.state.seat === st.id && o !== moved) this.seat(o, null, true);
    this.getUp(moved); st.seat = null; st.ball = null; moved.stride = STRIDE_MAX; Object.assign(st, at, { yaw, lift: 0 }); if (this.place === 'course') st.cart = parkNear(this.venue, at, (yaw * Math.PI) / 180, this.carts(moved)) ?? st.cart;
    this.broadcast({ t: 'moved', id: st.id, ...at, yaw, cart: st.cart, round: st.round }); if (moved !== m) say(moved, `${m.state.name} brought you over`);
  }
  private forget(m: Member): void { m.skipped = m.tricked = m.logged = m.lifted = m.paid = m.won = undefined; }
  /** A player stops for now, or for good, and stays to watch. Their card is kept in case they come back. */
  sitOut(m: Member): void {
    const st = m.state; if (st.watcher || !st.round || !this.flight) return; if (this.tour) { send(m.socket, { t: 'say', text: 'A tournament card cannot be put down. Leave the round to end this try' }); return; }
    this.settled(m); m.kept = st.round.done ? undefined : { ...st.round, wait: false }; st.watcher = true; st.round = null; st.ball = null; st.bay = this.freeBay(true); this.flight.gone(m); this.broadcast({ t: 'joined', player: st });
    for (const o of this.members.values()) if (o !== m) send(o.socket, { t: 'say', text: `${st.name} has stopped playing and is watching` });
  }
  /** Where a spectator is taken: near whoever is playing, off to the side. */
  private gallery(m: Member): void {
    const on = [...this.members.values()].filter((o) => o.state.round && !o.state.gone && o.state.connected), g = this.flight?.state, who = on.find((o) => o.state.id === g?.turn) ?? on.find((o) => o.state.ball) ?? on.find((o) => !o.state.bot) ?? on[0]; if (!who) return;
    const st = m.state, r = who.state.round!, near = r.done ? who.state : r.lie, yaw = besideLie(r, () => true).yaw, a = (yaw * Math.PI) / 180;
    for (const d of [7, 9, 11, 14, 5]) for (const t of [2.2, -2.2, 2.6, -2.6, 1.8, -1.8, Math.PI]) {
      const x = near.x + Math.sin(a + t) * d, z = near.z - Math.cos(a + t) * d; if (!canStand(this.venue, x, z) || [...this.members.values()].some((o) => o !== m && Math.hypot(o.state.x - x, o.state.z - z) < 1)) continue;
      for (const o of this.members.values()) if (o.state.seat === st.id && o !== m) this.seat(o, null, true); this.getUp(m); st.seat = null; m.stride = STRIDE_MAX; const face = (Math.atan2(near.x - x, z - near.z) * 180) / Math.PI; Object.assign(st, { x, z, yaw: wrapAim(face), lift: 0 });
      st.cart = parkNear(this.venue, { x, z }, a, this.carts(m)) ?? st.cart; this.broadcast({ t: 'moved', id: st.id, x, z, yaw: st.yaw, cart: st.cart, round: null }); return;
    }
  }
  /** Holes picked up that can still be taken back. Until that is over nothing is paid for them or written in the record. */
  private lifts = new Map<Member, { was: Round; before: Before | null; skipped?: Nine[]; lifted?: number[]; timer: ReturnType<typeof setTimeout> }>();
  /** They stand now: this player's, or everybody's. */
  settled(only?: Member): void {
    for (const [m, l] of [...this.lifts]) {
      if (only && m !== only) continue; clearTimeout(l.timer); this.lifts.delete(m); send(m.socket, { t: 'lifted', ms: 0 });
      for (const [o, was] of l.before?.rounds ?? []) if (o !== m && this.members.has(o.state.id)) this.reward(o, was, []);
      this.reward(m, l.was, [], true); this.record(m); if (m.state.round?.done) this.scored(m);
    }
  }
  private lift(m: Member): void {
    const st = m.state, was = st.round!; if (was.done) return; this.settled(m); this.playedOn(was);
    const l = { was, before: this.flight?.before(m) ?? null, skipped: m.skipped && [...m.skipped], lifted: m.lifted && [...m.lifted], timer: setTimeout(() => this.settled(m), UNDO_MS + 1200) }, k = Math.floor(was.hole / 9);
    if (!was.strokes) (m.skipped ??= []).push(NINES[k]); m.lifted ??= []; m.lifted[k] = (m.lifted[k] ?? 0) + 1; st.round = pickUp(was, st.bay); st.ball = null; this.lifts.set(m, l);
    if (!st.round.done) this.scored(m); this.tellRound(m); this.flight?.ended(m, false); if (st.bot) this.settled(m); else send(m.socket, { t: 'lifted', ms: UNDO_MS });
  }
  /** Back on the hole as if it had never been picked up, and back at the ball if they have gone on from it. */
  private undo(m: Member): void {
    const l = this.lifts.get(m), st = m.state; if (!l || !st.round) { send(m.socket, { t: 'lifted', ms: 0 }); return; }
    clearTimeout(l.timer); this.lifts.delete(m); m.skipped = l.skipped; m.lifted = l.lifted; st.round = l.was; st.ball = null; if (l.before) this.flight?.takeBack(m, l.before);
    send(m.socket, { t: 'lifted', ms: 0 }); this.scored(m); if (Math.hypot(st.x - l.was.lie.x, st.z - l.was.lie.z) > 12) this.round(m, 'go'); else this.tellRound(m);
  }
  /** Somebody in a game played together has gone on to another hole: what was picked up before it stands. */
  private playedOn(by: Round | null): void { for (const [o, l] of [...this.lifts]) if (this.flight?.passed(l.was.hole, by)) this.settled(o); }
  round(m: Member, what: unknown): void {
    const st = m.state, was = st.round; if (!st.round) { if (st.watcher && what === 'go') this.gallery(m); else if (st.watcher && what === 'again' && this.flight?.show && this.flight.again()) for (const o of this.members.values()) if (o.state.watcher && o.state.connected) this.gallery(o); return; }
    if (what === 'again' && this.tour) return; // one card each
    if (what === 'pickup') { this.lift(m); return; } if (what === 'undo') { this.undo(m); return; } if (what === 'again') this.settled();
    if (what === 'again' && this.flight?.set) { if (!this.flight.again()) { send(m.socket, { t: 'say', text: 'Somebody is still playing' }); return; } }
    else if (what === 'again') { st.round = newRound(st.bay, this.route); this.forget(m); }
    else if (what === 'concede') { if (!canConcede(st.round)) return; this.settled(m); this.playedOn(st.round); st.round = concede(st.round, st.bay); st.ball = null; }
    else if (what !== 'go' || st.round.done) return;
    if (what === 'concede') { this.reward(m, was, []); this.record(m); this.scored(m); this.tellRound(m); this.flight?.ended(m); return; }
    // Taken to the next shot, cart and all. Anyone riding along is let out where they are.
    for (const o of this.members.values()) if (o.state.seat === st.id && o !== m) this.seat(o, null, true);
    this.getUp(m); st.seat = null; st.ball = null; m.stride = STRIDE_MAX;
    const at = besideLie(st.round, (x, z) => canStand(this.venue, x, z)); Object.assign(st, at, { lift: 0 });
    const aim = (at.yaw * Math.PI) / 180, lie = st.round.lie; st.cart = (st.round.strokes ? parkNear(this.venue, lie, aim, this.carts(m)) : parkByTee(this.venue, courseOf(siteOn(this.route)).PATHS, lie, aim, this.carts(m))) ?? st.cart;
    this.broadcast({ t: 'moved', id: st.id, ...at, cart: st.cart, round: st.round });
  }

  /** A nine just finished goes into the player's record, and may change their handicap. That waits for the end of the round to show. */
  private record(m: Member): void {
    const r = m.state.round; if (!r || !m.account || this.flight?.state.format === 'scramble') return; const others = [...this.members.values()].filter((o) => o !== m).map((o) => o.state.name);
    NINES.forEach((nine, k) => {
      const scores = r.scores.slice(k * 9, k * 9 + 9); if (m.logged?.includes(nine) || scores.some((s) => s === null)) return; (m.logged ??= []).push(nine);
      if (m.skipped?.includes(nine) || m.tricked?.includes(nine)) return; const total = (scores as number[]).reduce((a, b) => a + b, 0), top = this.ledger.beaten?.(nine, total); m.earned = { index: this.ledger.finished(m.account!, scores as number[], others, nine) }; if (top) this.fanfare(m, nine, total);
    });
    if (r.done && m.earned) { m.state.handicap = m.earned.index; m.earned = undefined; this.broadcast({ t: 'player', id: m.state.id, handicap: m.state.handicap }); }
  }
  /** Everybody there hears about a course record. */
  private fanfare(m: Member, route: Route, strokes: number): void { for (const o of this.members.values()) send(o.socket, { t: 'say', text: `${o === m ? 'You have' : `${m.state.name} has`} the course record: ${strokes} on ${ROUTES[route].name}` }); }
  /** Counts holes and rounds toward the day's goals and pays for them. In a scramble the score is the team's, so only finishing pays. */
  reward(m: Member, before: Round | null, deeds: Deed[], lifted = false): void {
    if (before && m.tricked?.includes(NINES[Math.floor(before.hole / 9)])) { deeds = []; lifted = true; }
    if (!m.account) { this.wins(); return; } const r = m.state.round, team = this.flight?.state.format === 'scramble', real = (k: number) => !m.skipped?.includes(NINES[k]) && !m.tricked?.includes(NINES[k]) && (m.lifted?.[k] ?? 0) <= PICKUPS_MAX;
    if (r && before && !team && r.scores[before.hole] !== null && before.scores[before.hole] === null) {
      if (!lifted) deeds.push({ t: 'hole', par: CARDS[before.hole].par, score: r.scores[before.hole]!, no: (before.hole % 18) + 1 });
      const k = Math.floor(before.hole / 9); if (nineIsDone(r, k) && real(k)) deeds.push({ t: 'nine', par: nineToPar(r, k) });
    }
    // Someone who joined part way round has holes missing, and is not paid for the whole.
    const whole = !!r?.done && !m.paid && r.scores.slice(ROUTES[r.route].first, ROUTES[r.route].last + 1).every((s) => s !== null) && NINES.every((_, k) => k * 9 < ROUTES[r.route].first || k * 9 > ROUTES[r.route].last || real(k)), full = !!r && isEighteen(r.route);
    if (whole) { m.paid = true; if (!team) deeds.push({ t: 'round', full, par: toPar(r!) }); }
    this.pay(m, deeds, whole ? (best) => payFor(r!, best[full ? 1 : 0], this.pays).slice(0, team ? 1 : 9) : undefined, whole && !team ? { eighteen: full, par: toPar(r!) } : undefined);
    if (whole && full && !team && this.ledger.eighteen?.(m.account, r!.route, strokesTotal(r!))) this.fanfare(m, r!.route, strokesTotal(r!)); this.wins();
  }
  /**
   * Beating every computer golfer is settled when the last of them has holed out. With none of those, it is about beating the
   * members who have finished, once nobody is still on the last hole. Only a round that counts is worth beating.
   */
  private wins(): void {
    if (this.flight?.state.format === 'scramble' || this.lifts.size) return; const all = [...this.members.values()], bots = all.filter((o) => o.state.bot && o.state.round).map((o) => o.state.round!);
    if (!bots.length) {
      const people = all.filter((o) => o.account && o.state.round); if (people.some((o) => !o.state.round!.done && o.state.round!.hole === ROUTES[o.state.round!.route].last)) return;
      for (const m of people) if (m.paid && !m.won && m.state.round!.done && beats(m.state.round!, people.filter((o) => o.account !== m.account && o.paid && o.state.round!.done).map((o) => o.state.round!))) { m.won = true; const r = m.state.round!; this.pay(m, [{ t: 'win' }], () => [payForWin(r, true)]); }
      return;
    }
    if (bots.some((b) => !b.done)) return;
    for (const m of all) { const r = m.state.round; if (!m.account || !m.paid || m.won !== undefined || !r?.done) continue; m.won = beats(r, bots); if (m.won) this.pay(m, [{ t: 'win' }], () => [payForWin(r, false, this.pays)]); }
  }
  /** Writes the stroke on the tournament card, and shows how things stand. */
  private scored(m: Member): void {
    if (!this.tour || !m.account || !m.state.round) return; const got = this.ledger.tour?.(m.account, this.tour, m.state.round, { skipped: m.skipped, logged: m.logged, lifted: m.lifted, paid: m.paid }, !!m.lifted?.some((n) => n > PICKUPS_MAX));
    if (!got) { this.tour = null; send(m.socket, { t: 'tour', tour: null }); send(m.socket, { t: 'say', text: 'This tournament has closed. The rest is an ordinary round' }); return; }
    send(m.socket, { t: 'tour', tour: got.now }); if (got.earned.length) send(m.socket, { t: 'earned', items: got.earned, coins: got.coins, daily: got.daily });
  }
  private pay(m: Member, deeds: Deed[], items?: (best: Bests) => Earned[], best?: { eighteen: boolean; par: number }): void { if (!deeds.length && !items) return; const got = this.ledger.did(m.account!, deeds, items, best); if (got) send(m.socket, { t: 'earned', ...got }); }
  tell(msg: ServerMessage): void { this.broadcast(msg); }
  tellRound(m: Member): void { if (m.state.round) this.broadcast({ t: 'round', id: m.state.id, round: m.state.round }); }
  /** A computer golfer takes a few steps, or is taken to a ball that is far away. */
  walk(m: Member, x: number, z: number, yaw: number): void { const st = m.state; x = Math.round(x * 1000) / 1000; z = Math.round(z * 1000) / 1000; Object.assign(st, { x, z, yaw: wrapAim(yaw), lift: 0 }); this.broadcast({ t: 'move', id: st.id, x, z, yaw: st.yaw, lift: 0, ball: st.ball }, m); }
  whisk(m: Member, at: { x: number; z: number; yaw: number }, cart: CartPose): void { const st = m.state; this.getUp(m); Object.assign(st, at, { lift: 0, ball: null }); for (const o of this.members.values()) if (o !== m && o.state.seat === st.id) this.seat(o, null, true); st.seat = null; st.cart = cart; this.broadcast({ t: 'moved', id: st.id, x: at.x, z: at.z, yaw: at.yaw, cart, round: st.round }); }
  windNow(hole = 0, second = this.second) { return this.place === 'course' ? windAt(this.seed, second, this.sky, hole) : STILL; }
  private tuned = new WeakMap<Member, number>();
  /** The speaker belongs to the cart: whoever is sitting in it may choose, and its owner from beside it. */
  music(m: Member, cart: unknown, play: unknown): void {
    const o = typeof cart === 'string' ? this.members.get(cart)?.state : undefined, st = m.state, now = Date.now(); if (!o || now - (this.tuned.get(m) ?? 0) < 400) return;
    if (st.seat !== o.id && !(o.id === st.id && Math.hypot(o.cart.x - st.x, o.cart.z - st.z) < 6)) return; this.tuned.set(m, now);
    const tune = play === null ? null : cleanTune(play); if (play !== null && (!tune || !playsMusic(o.stuff))) return; o.music = tune && { ...tune, since: (now - this.dawn) / 1000 }; this.broadcast({ t: 'music', id: o.id, music: o.music });
  }
  rename(account: string, name: string): void { for (const m of this.members.values()) if (m.account === account && m.state.name !== name) { m.state.name = this.uniqueName(name, m); this.broadcast({ t: 'player', id: m.state.id, name: m.state.name }); } }
  pose(m: Member, s: unknown): void {
    if (typeof s === 'number' && Number.isFinite(s)) this.broadcast({ t: 'pose', id: m.state.id, s: clamp(s, -1, 0) }, m);
  }

  gaze(m: Member, on: unknown): void { if (m.state.ball && typeof on === 'boolean') this.broadcast({ t: 'gaze', id: m.state.id, on }, m); }
  /** Somebody raises the rangefinder, opens the book or the card, or puts it away. */
  look(m: Member, at: unknown): void { const to = LOOKS.includes(at as Look) ? (at as Look) : null; if (to === (m.state.look ?? null)) return; m.state.look = to; this.broadcast({ t: 'look', id: m.state.id, at: to }, m); }
  private felt = new WeakMap<Member, number>();
  emote(m: Member, e: unknown): void {
    const now = Date.now(); if (!EMOTES.includes(e as Emote) || m.state.seat || now - (this.felt.get(m) ?? 0) < EMOTE_GAP_MS - 200) return;
    this.felt.set(m, now); this.broadcast({ t: 'emote', id: m.state.id, e: e as Emote }, m);
  }

  /** The server, not the client, decides what the swing produced. */
  shot(m: Member, n: unknown, club: unknown, aim: unknown, rawSwing: unknown, at: unknown = 0, tall: unknown = 1, trick: unknown = false, place: unknown = false): void {
    const count = typeof n === 'number' && Number.isSafeInteger(n) ? n : -1;
    const reject = (reason: string) => send(m.socket, { t: 'rejected', n: count, reason });
    if (count <= m.lastClientShot) return reject('duplicate');
    const swing = sanitiseSwing(rawSwing);
    if (!swing || !isClubId(club) || typeof aim !== 'number' || !Number.isFinite(aim)) return reject('invalid');
    const magnet = trick === true; if (magnet && (!isTrick(club) || !m.state.kit?.magnet || !m.state.round)) return reject('invalid');
    const own = !m.state.bot && isOwners(modelOf(m.state.kit?.[getClub(club).kind])), trickery = magnet || own; if (trickery && this.tour) return reject('Not in a tournament');
    if (!m.state.bot && !magnet && !carried(m.state.kit).includes(club)) return reject('That club is not in your bag');
    const spot = m.state.ball;
    if (!spot) return reject('no-ball');
    const now = Date.now();
    if (now - m.lastShotAt < MIN_SHOT_GAP_MS) return reject('too-soon');
    const held = this.flight?.mayPlay(m); if (held) return reject(held);
    m.lastClientShot = count;
    m.lastShotAt = now; this.settled(m); this.playedOn(m.state.round);

    const st = m.state;
    st.club = club;
    st.aim = wrapAim(aim);
    const grade = evaluateSwing(swing, club, st.hand, st.aim, cleanLoft(tall), st.bot ? undefined : st.kit);
    grade.launch = fromLie(this.venue, grade.launch, spot.x, spot.z, st.aim, club); if (!magnet) grade.launch = grabbed(this.venue, grade.launch, spot.x, spot.z, club);
    // The owner's own clubs and the trick putter are for fun: the nine is no record and earns nothing.
    if (trickery && st.round && !m.tricked?.includes(NINES[Math.floor(st.round.hole / 9)])) { (m.tricked ??= []).push(NINES[Math.floor(st.round.hole / 9)]); send(m.socket, { t: 'say', text: `${magnet ? trickOf(club).name : 'Your own clubs'}: this nine will not count for records, handicap or goals` }); }
    // The browser says which second it swung in, so that both feel the same wind; a second or two of delay is all it may differ by.
    const second = this.second, wind = this.windNow(st.round?.hole, num(at) ? clamp(at, second - 4, second + 2) : second);
    if (magnet) grade.launch = tricked(this.venue, grade.launch, club, spot.x, spot.z, st.round!.hole, place !== true, st.kit, weather(wind));
    const result = simulateShot(grade.launch, ballAt(this.venue, spot.x, spot.z, club), st.aim, this.venue, weather(wind));
    const before = st.round, deeds = [shotDeed(club, measured(club, result), before, spot, result, before && afterShot(before, st.bay, result).outcome)];
    if (st.round) { const was = st.round, next = afterShot(was, st.bay, result); st.round = this.flight ? this.flight.hit(m, was, next, result) : next.round; }
    st.shots += 1;
    if (result.surface !== 'water' && club !== 'PT') { st.best = Math.max(st.best, measured(club, result)); if (!trickery) m.far = Math.max(m.far ?? 0, measured(club, result)); }
    const event: ShotEvent = {
      shotId: `${this.code}-${++this.shotCounter}`, playerId: st.id, clientShot: count, club, hand: st.hand,
      aim: st.aim, from: { ...spot }, grade, result, shots: st.shots, best: st.best, round: st.round, wind, elapsed: 0,
    };
    // Off the ball now; on the course the next shot is somewhere else.
    if (st.round) st.ball = null;
    this.live = this.live.filter((l) => now - l.at < (l.event.result.duration / FLIGHT_PACE) * 1000);
    this.live.push({ event, at: now });
    this.broadcast({ t: 'shot', shot: event }); this.reward(m, before, trickery ? [] : deeds, trickery); this.record(m); this.scored(m); this.flight?.settle();
  }

  private broadcast(msg: ServerMessage, except?: Member): void {
    const text = JSON.stringify(msg);
    for (const m of this.members.values()) {
      if (m !== except && m.socket && m.socket.readyState === m.socket.OPEN) m.socket.send(forPage(m.socket, text));
    }
  }

  /** Fill from the middle outward so a small group stands together. */
  private freeBay(watcher = false): number {
    const taken = new Set([...this.members.values()].map((m) => m.state.bay));
    if (watcher) { let b = BAY_COUNT; while (taken.has(b)) b++; return b; }
    const mid = (BAY_COUNT - 1) / 2;
    const order = Array.from({ length: BAY_COUNT }, (_, i) => i).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid));
    return order.find((b) => !taken.has(b))!;
  }

  private uniqueName(name: string, self?: Member): string {
    const used = new Set([...this.members.values()].filter((m) => m !== self).map((m) => m.state.name));
    if (!used.has(name)) return name;
    for (let i = 2; ; i++) if (!used.has(`${name} ${i}`)) return `${name} ${i}`;
  }
}

/** What a player asks of the room they are in. */
export function dispatch(room: Room, member: Member, msg: ClientMessage): void {
  switch (msg.t) {
    case 'set': room.update(member, msg.club, msg.aim, msg.hand); break;
    case 'move': room.move(member, msg); break;
    case 'pose': room.pose(member, msg.s); break;
    case 'emote': room.emote(member, msg.e); break;
    case 'look': room.look(member, msg.at); break;
    case 'gaze': room.gaze(member, msg.on); break;
    case 'shot': room.shot(member, msg.n, msg.club, msg.aim, msg.swing, msg.at, msg.height, msg.magnet, msg.place); break;
    case 'seat': room.seat(member, msg.cart); break;
    case 'rest': room.rest(member, msg.chair); break;
    case 'drive': room.drive(member, msg); break;
    case 'round': room.round(member, msg.do); break;
    case 'enter': room.enter(member, msg.fresh === true); break;
    case 'warp': room.warp(member, msg.to, msg.who, msg.bring); break;
    case 'sitout': room.sitOut(member); break;
    case 'skip': room.flight?.skip(member, msg.ahead === true); break;
    case 'music': room.music(member, msg.cart, msg.play); break;
  }
}
