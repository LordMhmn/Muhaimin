import type { Route } from '../../shared/course';
import type { Hour } from '../../shared/hours';
import { settled, type Sky } from '../../shared/sky';
import type { VenueId } from '../../shared/venue';
import type { Rules } from '../../shared/game';
import type { Member, Room } from '../../server/room';
import { PROTOCOL, type ClientMessage, type JoinMode, type Profile, type ServerMessage } from '../../shared/protocol';

export type NetStatus = 'solo' | 'connecting' | 'online' | 'reconnecting';
interface Saved { room: string; token: string }
const KEY = 'palmera.session', ROUND = 'palmera.round';
/** A round that was still going on when this browser last heard of it. */
export interface Unfinished extends Saved { route: Route; hole: number; par: number; at: number }
const DAY_MS = 24 * 3_600_000;
export const unfinished = (): Unfinished | null => { try { const u = JSON.parse(localStorage.getItem(ROUND) ?? 'null') as Unfinished | null; return u && u.room && u.token && Date.now() - u.at < DAY_MS ? u : null; } catch { return null; } };
export const forgetRound = () => { try { localStorage.removeItem(ROUND); } catch { /* private mode */ } };

const load = (): Saved | null => { try { return JSON.parse(sessionStorage.getItem(KEY) ?? 'null'); } catch { return null; } };
const save = (s: Saved | null) => { try { if (s) sessionStorage.setItem(KEY, JSON.stringify(s)); else sessionStorage.removeItem(KEY); } catch { /* private mode */ } };

export const serverUrl = (): string =>
  (import.meta.env.VITE_SERVER_URL as string | undefined) || `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;

/** Owns the socket: joins, heartbeats, and quietly reclaims the same bay after a dropped connection. */
export class NetClient {
  status: NetStatus = 'solo';
  onStatus?: (s: NetStatus) => void;
  onMessage?: (m: ServerMessage) => void;
  /** Milliseconds there and back. */ onPing?: (ms: number) => void;
  private ws: WebSocket | null = null;
  private profile!: Profile;
  private session: Saved | null = null;
  private isPublic = true; private venue: VenueId = 'range'; private hour: Hour = 'day'; private route: Route = 'front'; /** The weather asked for. */ sky: Sky | 'any' = 'sunny';
  private rules: Rules | undefined; /** A game run by this browser, when nobody else needs to reach it. */ private local: { room: Room; me: Member; say: (m: ClientMessage) => void } | null = null;
  private tour: string | undefined; private wanted = false; private watching = false;
  private tries = 0;
  private retry = 0; private beat = 0; private lastSeen = 0;
  rtt = 0;

  constructor() { window.addEventListener('online', () => { if (this.status === 'reconnecting' && !this.ws) { this.tries = 0; this.scheduleRetry(); } }); window.addEventListener('pagehide', () => { if (this.status === 'online') this.raw({ t: 'away' }); }); }

  private set(s: NetStatus) { if (s !== this.status) { this.status = s; this.onStatus?.(s); } }

  /** Resolves once inside a room, or rejects with a readable reason. */
  join(mode: JoinMode, profile: Profile, venue: VenueId, hour: Hour, route: Route, code?: string, rules?: Rules, watch = false, tour?: string): Promise<void> {
    this.tour = tour; this.profile = profile; this.watching = watch; this.rules = rules; this.venue = venue; this.hour = hour; this.route = route; this.wanted = true; this.tries = 0;
    const kept = unfinished(), here = load(), old = here && here.room === code?.toUpperCase() ? here : kept;
    // Refreshing the page puts you back in your own bay.
    const token = old && mode === 'code' && old.room === code?.toUpperCase() ? old.token : undefined;
    this.set('connecting');
    return this.open(mode, code, token).catch((e) => { if (token && /No game is open|playing alone/.test(String(e))) { save(null); forgetRound(); e = new Error('That round is no longer kept. You can start a new one.'); } this.wanted = false; this.close(); this.set('solo'); throw e; });
  }

  /** The same game, computer golfers and all, without a server. */
  async joinLocal(profile: Profile, venue: VenueId, hour: Hour, route: Route, rules: Rules, watch = false): Promise<void> {
    const { Room, dispatch } = await import('../../server/room'), room = new Room('LOCAL', false, venue, () => undefined, { finished: () => null, tally: () => undefined, did: () => null }, true, rules, hour, route);
    room.sky = venue === 'course' ? settled(this.sky) : undefined; const socket = { readyState: 1, OPEN: 1, close: () => undefined, send: (text: string) => { queueMicrotask(() => { if (this.local?.room === room) this.onMessage?.(JSON.parse(text)); }); } };
    this.close(); const me = room.join(socket, profile, null, watch); this.local = { room, me, say: (m) => dispatch(room, me, m) }; this.set('online'); await Promise.resolve();
  }
  private open(mode: JoinMode, code?: string, token?: string): Promise<void> {
    return new Promise((resolve, reject) => {
      let settled = false, ws: WebSocket;
      const fail = (m: string) => { if (!settled) { settled = true; clearTimeout(timer); reject(new Error(m)); } };
      try { ws = new WebSocket(serverUrl()); } catch { reject(new Error('Could not reach the multiplayer server.')); return; }
      this.close();
      this.ws = ws;
      const late = () => { fail('The multiplayer server did not respond.'); ws.close(); }; let timer = window.setTimeout(late, 12000);
      // Once it has picked up it is there, if busy: it may be laying out the course.
      ws.onopen = () => { clearTimeout(timer); timer = window.setTimeout(late, 45000); this.raw({ t: 'join', v: PROTOCOL, mode, venue: this.venue, hour: this.hour, sky: this.sky, route: this.route, code, token, profile: this.profile, rules: this.rules, watch: this.watching || undefined, tour: mode === 'tour' ? this.tour : undefined, page: 2 }); };
      ws.onmessage = (e) => {
        if (this.ws !== ws) return;
        this.lastSeen = performance.now();
        const m = JSON.parse(e.data) as ServerMessage;
        if (m.t === 'beat') { this.raw({ t: 'beat' }); return; } // answered here, not on a timer: browsers slow timers in hidden tabs
        if (m.t === 'pong') { this.rtt = performance.now() - m.c; this.onPing?.(this.rtt); return; }
        if (m.t === 'error') {
          if (m.code === 'replaced') { this.wanted = false; this.session = null; }
          fail(m.message);
          this.onMessage?.(m);
          return;
        }
        if (m.t === 'welcome') {
          this.session = { room: m.room, token: m.token }; this.isPublic = m.isPublic; this.venue = m.venue; this.hour = m.hour; this.route = m.route; save(this.session);
          this.tries = 0; settled = true; clearTimeout(timer);
          this.set('online'); this.startBeat();
          this.onMessage?.(m); resolve(); return;
        }
        this.onMessage?.(m);
      };
      ws.onclose = () => {
        fail('Could not reach the multiplayer server.');
        if (this.ws !== ws) return;
        this.ws = null; clearInterval(this.beat);
        if (this.wanted && this.session) this.scheduleRetry(); else this.set('solo');
      };
    });
  }

  private scheduleRetry(): void {
    this.set('reconnecting');
    clearTimeout(this.retry);
    this.retry = window.setTimeout(async () => {
      const s = this.session; if (!s || !this.wanted) return;
      try { await this.open('code', s.room, s.token); }
      catch (e) {
        if (!this.wanted) return;
        if (/No game is open|taken|round is full/.test(String(e))) {
          // The room ended while we were away. Public players move on; private players choose again.
          this.session = null; save(null); forgetRound();
          // A tournament card is kept by the server, so it can be carried on with in a new room.
          if (this.tour) { try { await this.open('tour'); return; } catch { /* fall through */ } }
          if (this.isPublic) { try { await this.open('quick'); return; } catch { /* fall through */ } }
          this.wanted = false; this.close(); this.set('solo');
          this.onMessage?.({ t: 'error', code: 'not-found', message: 'That game has closed. You are playing solo.' });
          return;
        }
        this.tries++; this.scheduleRetry();
      }
    }, Math.min(8000, 500 * 2 ** this.tries) * (0.8 + Math.random() * 0.4));
  }

  private startBeat(): void {
    clearInterval(this.beat); this.lastSeen = performance.now();
    this.beat = window.setInterval(() => {
      // Phones can lose the network without closing the socket; notice and recover.
      if (performance.now() - this.lastSeen > 14_000) { const w = this.ws; this.ws = null; w?.close(); clearInterval(this.beat); this.scheduleRetry(); return; }
      this.raw({ t: 'ping', c: performance.now() });
    }, 5000); setTimeout(() => this.raw({ t: 'ping', c: performance.now() }), 400);
  }
  private raw(m: ClientMessage): boolean { if (this.local) { this.local.say(JSON.parse(JSON.stringify(m))); return true; } if (this.ws?.readyState !== WebSocket.OPEN) return false; this.ws.send(JSON.stringify(m)); return true; }
  /** Notes how far the round has got, for when the page has to be loaded again. */
  note(at: { route: Route; hole: number; par: number } | null): void { if (this.local || this.watching || this.tour || !this.session) return; if (!at) { forgetRound(); return; } try { localStorage.setItem(ROUND, JSON.stringify({ ...this.session, ...at, at: Date.now() })); } catch { /* private mode */ } }
  /** False when offline, so the caller can carry on locally. */
  send(m: ClientMessage): boolean { return this.status === 'online' && this.raw(m); }
  private close(): void { const w = this.ws; this.ws = null; clearInterval(this.beat); if (w) { w.onclose = null; w.close(); } }
  leave(): void { if (this.local) { const l = this.local; this.local = null; l.room.remove(l.me); this.set('solo'); return; } this.raw({ t: 'leave' }); this.note(null); this.wanted = false; this.session = null; save(null); clearTimeout(this.retry); this.close(); this.set('solo'); }
}
