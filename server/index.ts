/** One process serves the built game and runs the multiplayer rooms. */
import { cleanRoute, courseOf, type Route } from '../shared/course';
import { cleanHour, type Hour } from '../shared/hours';
import { cleanSky, settled, type Sky } from '../shared/sky';
import { randomInt } from 'node:crypto';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import { PROTOCOL, type ClientMessage, type ServerMessage } from '../shared/protocol';
import type { VenueId } from '../shared/venue';
import { venueId } from '../shared/venues';
import { Accounts, Refusal, type Account } from './accounts';
import { api, tokenOf } from './api';
import { cleanProfile } from './clean';
import { Post } from './mail';
import { PLAYERS_MAX, cleanRules, type Rules } from '../shared/game';
import { Room, dispatch, oldPages, send, type Ledger, type Member, type SavedRoom } from './room';
import { Social } from './social';
import { KINDS, isOwners, modelOf } from '../shared/gear';
import { Tours } from './tour';
import { skyOf } from '../shared/tour';
import { openShelf, openStore } from './store';

const PORT = Number(process.env.PORT ?? 8787);
const MAX_ROOMS = Number(process.env.MAX_ROOMS ?? 500);
const DIST = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'dist');

// ---------------------------------------------------------------- moved
/** Set on an old address: everyone who comes here is sent on to the new one, room codes and all. The accounts are left alone, so two servers never write to them at once. */
const MOVED_TO = process.env.MOVED_TO;
if (MOVED_TO) {
  const to = new URL(MOVED_TO).origin, sign = createServer((req, res) => {
    if (req.url === '/health') { res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ok: true, movedTo: to })); return; }
    if (req.url?.startsWith('/api/')) { res.writeHead(410, { 'content-type': 'application/json' }).end(JSON.stringify({ error: `The game has moved to ${to}` })); return; }
    res.writeHead(302, { location: to + (req.url?.startsWith('/') ? req.url : '/'), 'cache-control': 'no-store' }).end();
  });
  // Pages that were open during the move ask for their game back over the socket.
  new WebSocketServer({ server: sign, path: '/ws', maxPayload: 4096 }).on('connection', (ws) => { ws.on('error', () => ws.terminate()); send(ws, { t: 'error', code: 'version', message: 'The game has a new address. Refresh the page to go there.' }); });
  sign.listen(PORT, () => console.log(`Moved to ${to}`));
  await new Promise(() => undefined); // nothing below runs
}

// ---------------------------------------------------------------- rooms
const rooms = new Map<string, Room>();
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no look-alikes

const closed = (r: Room) => { rooms.delete(r.code); };
const ledger: Ledger = { finished: (id, scores, others, nine) => accounts.finished(id, scores, others, nine), tally: (id, shots, longest) => accounts.tally(id, shots, longest), did: (id, deeds, pay, best) => accounts.did(id, deeds, pay, best),
  owner: (id) => accounts.isOwner(accounts.byId.get(id) ?? null),
  beaten: (route, strokes) => accounts.beaten(route, strokes), eighteen: (id, route, strokes) => accounts.eighteen(id, route, strokes),
  tour: (id, event, round, keep, out) => tours.played(id, event, round, keep, out), standing: (id, event) => tours.standing(event, id), adrift: (id, event, away) => tours.adrift(id, event, away) };

function openRoom(isPublic: boolean, venue: VenueId, alone = false, rules?: Rules, hour: Hour = 'day', route: Route = 'front', sky?: Sky): Room | null {
  if (rooms.size >= MAX_ROOMS) return null;
  let code: string;
  do code = Array.from({ length: 4 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join(''); while (rooms.has(code));
  const room = new Room(code, isPublic, venue, closed, ledger, alone, rules, hour, route);
  room.sky = sky; room.park = (s) => put(code, s); rooms.set(code, room);
  return room;
}

/** Busiest public range or course at that tee time that still has a free place. */
function bestPublicRoom(venue: VenueId, hour: Hour, route: Route, sky?: Sky): Room | null {
  let best: Room | null = null;
  for (const r of rooms.values()) if (r.isPublic && r.place === venue && r.hour === hour && (venue !== 'course' || r.route === route) && !r.full && (!best || r.size > best.size)) best = r;
  return best ?? openRoom(true, venue, false, undefined, hour, route, sky);
}

// ---------------------------------------------------------------- accounts
const accounts = new Accounts(openStore<Account>(process.env.DATABASE_URL, process.env.DATA_FILE ?? join(DIST, '..', 'data', 'accounts.json')), new Post(process.env.MAIL_URL), process.env.OWNER_ID);
await accounts.open();
{ let left = 12; const t = setInterval(() => { accounts.catchUp().catch(() => undefined); if (--left <= 0) clearInterval(t); }, Number(process.env.CATCH_UP_MS ?? 15_000)); t.unref(); }
const social = new Social(accounts, rooms), tours = new Tours(accounts);
const answer = api(accounts, social, tours, (a) => { for (const r of rooms.values()) r.rename(a.id, a.name); });

// ---------------------------------------------------------------- changing over to a new version
/**
 * An update starts the new server beside the old one. The old one then puts every game away and closes the lines; the players'
 * pages ring again by themselves, reach the new server, and it takes their game off the shelf. They miss a second or so.
 */
const shelf = openShelf<SavedRoom>(process.env.DATABASE_URL, process.env.GAMES_DIR ?? join(DIST, '..', 'data', 'games')), started = Date.now(), fetching = new Map<string, Promise<void>>(); let closing = false;
/** For this long after starting, the server before this one may still be running games. */
const OVERLAP_MS = Number(process.env.OVERLAP_MS ?? 150_000);
const settlingIn = () => Date.now() - started < OVERLAP_MS;
/** Games being put away because everybody's browser went away in the middle. They can be taken up again for a day. */
const putting = new Map<string, Promise<void>>();
function put(code: string, game: SavedRoom): void { const job = shelf.leave([[code, game]]).catch((e) => console.error('Could not keep a round:', (e as Error).message)).finally(() => { if (putting.get(code) === job) putting.delete(code); }); putting.set(code, job); }
/** A tournament's clock does not stop for long. */ const TOUR_MS = 10 * 60_000;
/** Looks for a game the last server left. Everybody in it asks at the same moment, and it is only there once. */
function recover(code: string): Promise<void> {
  if (rooms.has(code) || !/^[A-Z0-9]{4}$/.test(code)) return Promise.resolve();
  let job = fetching.get(code); if (job) return job;
  job = (async () => {
    try {
      await putting.get(code); const saved = await shelf.take(code); if (!saved || rooms.has(code) || (saved.tour && saved.at && Date.now() - saved.at > TOUR_MS)) return; await accounts.catchUp().catch(() => undefined); // scores written while this server was starting
      const room = Room.unpack(saved, closed, ledger); if (room) { room.park = (s) => put(code, s); rooms.set(code, room); setTimeout(() => { if (rooms.get(code) === room && !room.people.length) room.shut(); }, 60_000).unref(); }
    } catch (e) { console.error('Could not look for a saved game:', (e as Error).message); } finally { fetching.delete(code); }
  })(); fetching.set(code, job); return job;
}

// Prizes. Not while the server before this one may still be paying them.
setInterval(() => { if (!settlingIn() && !closing) for (const d of tours.settle()) social.proclaim(`${d.winners.join(' and ')} won the ${d.name}, and ${d.coins.toLocaleString('en')} coins${d.winners.length > 1 ? ' each' : ''}`); }, Number(process.env.SETTLE_MS) || 60_000).unref();

// Everybody hears it when a hosted tournament opens.
setInterval(() => { for (const h of tours.opened()) social.herald(h); }, 10_000).unref();

// ---------------------------------------------------------------- http
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
};

const http = createServer((req, res) => {
  let path: string;
  try { path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  if (path === '/health') {
    let players = 0;
    for (const r of rooms.values()) players += r.people.length;
    // Open to every page: the front door asks here whether the game is awake.
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*' }).end(JSON.stringify({ ok: true, rooms: rooms.size, players }));
    return;
  }
  if (path.startsWith('/api/')) { void answer(req, res, path); return; }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
  let file = normalize(join(DIST, path));
  if (file !== DIST && !file.startsWith(DIST + sep)) { res.writeHead(403).end(); return; }
  if (!existsSync(file) || statSync(file).isDirectory()) {
    if (extname(path)) { res.writeHead(404).end('Not found'); return; }
    file = join(DIST, 'index.html');
  }
  if (!existsSync(file)) { res.writeHead(404).end('Game not built yet. Run: npm run build'); return; }
  res.writeHead(200, {
    'content-type': MIME[extname(file)] ?? 'application/octet-stream',
    'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    'x-content-type-options': 'nosniff', 'x-concede': '1', // tells sw.js that this is the game, and not what the host shows while it sleeps
  });
  if (req.method === 'HEAD') { res.end(); return; }
  createReadStream(file).on('error', () => res.destroy()).pipe(res);
});

// ---------------------------------------------------------------- sockets
const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 4096 });

const BEAT_MS = Number(process.env.BEAT_MS) || 10_000;
interface Session { room: Room; member: Member }

wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
  // Another site may open a socket with the player's cookie, so the cookie only counts when the page is ours.
  const ours = !req.headers.origin || new URL(req.headers.origin).host === req.headers.host, account = ours ? accounts.who(tokenOf(req)) : null;
  let session: Session | null = null, joining = false, gone = false;
  if (closing) { ws.close(1012, 'server restarting'); return; }
  let heard = Date.now();
  // Token bucket: generous for real play, stops floods.
  let tokens = 60, stamp = Date.now();

  const beat = setInterval(() => {
    if (Date.now() - heard > BEAT_MS * 2.5) { ws.terminate(); return; }
    send(ws, { t: 'beat' });
  }, BEAT_MS);
  ws.on('error', () => ws.terminate());

  const fail = (code: Extract<ServerMessage, { t: 'error' }>['code'], message: string) => send(ws, { t: 'error', code, message });

  ws.on('message', (raw) => {
    if (closing) return; // the game is already packed
    const now = heard = Date.now();
    tokens = Math.min(60, tokens + ((now - stamp) / 1000) * 30);
    stamp = now;
    if (--tokens < 0) return;
    let msg: ClientMessage;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (typeof msg !== 'object' || msg === null) return;

    if (msg.t === 'ping') { send(ws, { t: 'pong', c: Number(msg.c) || 0 }); return; }
    if (msg.t === 'join') {
      if (session || joining) return;
      if (msg.v !== PROTOCOL) return fail('version', 'The game was updated. Please refresh the page.');
      const code = typeof msg.code === 'string' ? msg.code.trim().toUpperCase() : '';
      const token = typeof msg.token === 'string' ? msg.token : undefined;
      if (code && !rooms.has(code)) { joining = true; void recover(code).finally(() => { joining = false; if (!gone) join(msg, code, token); }); return; }
      join(msg, code, token); return;
    }
    act(msg);
  });
  const join = (msg: Extract<ClientMessage, { t: 'join' }>, code: string, token: string | undefined) => {
      if (closing) { ws.close(1012, 'server restarting'); return; }
      const who = account && accounts.byId.has(account.id) ? account : null, profile = cleanProfile(msg.profile, who && accounts.things(who)); if (msg.page !== 2) oldPages.add(ws); if (who) profile.name = who.name; const seat = who && { id: who.id, index: who.index, card: accounts.cardOf(who.id) };
      const known = rooms.get(code);
      const returning = known?.byToken(token);
      if (known && returning) {
        known.resume(returning, ws, profile, seat);
        session = { room: known, member: returning };
        return;
      }
      if (known && token && known.holds(token, who?.id ?? null)) { session = { room: known, member: known.back(token, ws, profile, seat) }; return; }
      // Guests of a closed club stay on the range. Whoever was playing already came back above.
      const kept = accounts.closed && !who, MEMBERS = 'The courses are for members. Guests can play on the driving range.'; if (kept && msg.mode !== 'code' && msg.mode !== 'tour' && venueId(msg.venue) === 'course') return fail('bad-request', MEMBERS);
      const sky = msg.page === 2 && venueId(msg.venue) === 'course' ? settled(cleanSky(msg.sky)) : undefined; let room: Room | null | undefined; /** Computer golfers only, and whoever opened it watching. */ const show = msg.watch === true && (msg.mode === 'create' || msg.mode === 'alone') && cleanRules(msg.rules).bots.length > 0;
      if (msg.mode === 'quick') room = bestPublicRoom(venueId(msg.venue), cleanHour(msg.hour), cleanRoute(msg.route), sky);
      else if (msg.mode === 'create' || msg.mode === 'alone') room = openRoom(false, venueId(msg.venue), msg.mode === 'alone', cleanRules(msg.rules, show ? PLAYERS_MAX : undefined), cleanHour(msg.hour), cleanRoute(msg.route), sky);
      else if (msg.mode === 'code') {
        room = known;
        if (!room && settlingIn()) { if (token) { ws.close(1013, 'not here yet'); return; } return fail('busy', 'The game is being updated. Try that code again in a minute or two.'); }
        if (!room) return fail('not-found', `No game is open with code ${code.slice(0, 8) || '(blank)'}.`);
        if (kept && room.place === 'course') return fail('bad-request', MEMBERS);
        if (room.alone && !(who && [...room.members.values()].some((m) => m.account && social.together(m.account, who.id)))) return fail('not-found', 'That player is playing alone.');
        if (room.packed && (room.full || msg.watch)) return fail('full', room.place === 'course' ? 'That round is full, and so is the gallery.' : 'All ten places in that game are taken.');
      } else if (msg.mode === 'tour') {
        if (!who) return fail('bad-request', 'Sign in to play in tournaments.');
        for (const r of rooms.values()) if (r.tour && r.tour.split('~')[0] === msg.tour) for (const m of r.members.values()) if (m.account === who.id && !m.state.watcher && !m.state.round?.done) { r.resume(m, ws, profile, seat); session = { room: r, member: m }; return; }
        if (KINDS.some(([k]) => isOwners(modelOf(profile.kit?.[k])))) return fail('bad-request', 'Your own clubs are not allowed in tournaments. Put others in your bag first.');
        let card: ReturnType<Tours['enter']>; try { card = tours.enter(who, msg.tour, msg.page === 2); } catch (e) { return fail('not-found', e instanceof Refusal ? e.message : 'That tournament could not be opened.'); }
        room = openRoom(false, 'course', true, undefined, cleanHour(msg.hour), card.event.route, msg.page === 2 ? skyOf(card.event) : undefined); if (!room) return fail('busy', 'The server is full right now. Please try again shortly.');
        room.tour = card.key; session = { room, member: room.join(ws, profile, seat, false, card.entry) }; return;
      } else return fail('bad-request', 'Unknown join request.');
      if (!room) return fail('busy', 'The server is full right now. Please try again shortly.');
      session = { room, member: room.join(ws, profile, seat, show || (msg.mode === 'code' && (msg.watch === true || !!room.tour))) };
  };
  const act = (msg: Exclude<ClientMessage, { t: 'join' | 'ping' }>) => {
    if (!session) return;
    const { room, member } = session;
    switch (msg.t) {
      case 'leave': room.settled(member); if (room.tour && member.account && !member.state.watcher) tours.quit(member.account, room.tour); room.remove(member); session = null; break;
      case 'away': session = null; room.disconnected(member, ws); ws.close(); break;
      default: dispatch(room, member, msg);
    }
  };

  ws.on('close', () => {
    clearInterval(beat); gone = true;
    if (!closing && session && session.room.members.has(session.member.state.id)) session.room.disconnected(session.member, ws);
  });
});

courseOf(1); courseOf(2); // laid out before the doors open, so no game waits for it
http.listen(PORT, () => console.log(`Concede server listening on http://localhost:${PORT}`, `(${Math.round(performance.now())} ms, courses ${(globalThis as { laid?: unknown }).laid ? 'ready' : 'laid out as they are asked for'})`));

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    if (closing) return; closing = true;
    // First the games are safe, and only then do the players look for the next server.
    const games = [...rooms.values()].filter((r) => r.people.length).map((r): [string, SavedRoom] => [r.code, r.pack()]), wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
    const leave = async () => { for (let i = 0; i < 4; i++) { try { await shelf.leave(games); return; } catch (e) { console.error('Could not put the games away:', (e as Error).message); await wait(300); } } };
    void (async () => {
      await Promise.race([Promise.all([leave(), ...putting.values()]), wait(9000)]); for (const c of wss.clients) c.close(1001, 'server restarting');
      await Promise.race([accounts.store.flush(), wait(8000)]); await Promise.race([shelf.close(), wait(1000)]); http.close(() => process.exit(0)); setTimeout(() => process.exit(0), 1200).unref();
    })();
  });
}
