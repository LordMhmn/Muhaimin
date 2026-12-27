/** One process serves the built game and runs the multiplayer rooms. */
import { randomInt } from 'node:crypto';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import { CART_COLOURS, PROTOCOL, type ClientMessage, type Outfit, type Profile, type ServerMessage } from '../shared/protocol';
import type { VenueId } from '../shared/venue';
import { venueId } from '../shared/venues';
import { Room, cleanHandicap, send, type Member } from './room';

const PORT = Number(process.env.PORT ?? 8787);
const MAX_ROOMS = Number(process.env.MAX_ROOMS ?? 500);
const DIST = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'dist');

// ---------------------------------------------------------------- rooms
const rooms = new Map<string, Room>();
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no look-alikes

function openRoom(isPublic: boolean, venue: VenueId): Room | null {
  if (rooms.size >= MAX_ROOMS) return null;
  let code: string;
  do code = Array.from({ length: 4 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join(''); while (rooms.has(code));
  const room = new Room(code, isPublic, venue, (r) => rooms.delete(r.code));
  rooms.set(code, room);
  return room;
}

/** Busiest public range or course that still has a free place. */
function bestPublicRoom(venue: VenueId): Room | null {
  let best: Room | null = null;
  for (const r of rooms.values()) if (r.isPublic && r.place === venue && !r.full && (!best || r.size > best.size)) best = r;
  return best ?? openRoom(true, venue);
}

// ---------------------------------------------------------------- input cleaning
const colour = (v: unknown, fallback: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : fallback);

function cleanProfile(v: unknown): Profile {
  const o = (v ?? {}) as Partial<Profile>;
  const outfit = (o.outfit ?? {}) as Partial<Outfit>;
  // eslint-disable-next-line no-control-regex
  const name = typeof o.name === 'string' ? o.name.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, '').trim() : '';
  return {
    name: [...name].slice(0, 16).join('') || 'Golfer',
    hand: o.hand === 'left' ? 'left' : 'right', handicap: cleanHandicap(o.handicap) ?? 18, cartColour: CART_COLOURS.find((c) => c === o.cartColour) ?? 'white',
    outfit: {
      shirt: colour(outfit.shirt, '#f4f1e6'), trousers: colour(outfit.trousers, '#2c3a4a'),
      cap: colour(outfit.cap, '#f4f1e6'), skin: colour(outfit.skin, '#c68e64'),
      figure: outfit.figure === 'female' ? 'female' : 'male', hair: colour(outfit.hair, '#2b1d17'),
    },
  };
}

// ---------------------------------------------------------------- http
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
};

const http = createServer((req, res) => {
  let path: string;
  try { path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  if (path === '/health') {
    let players = 0;
    for (const r of rooms.values()) players += r.size;
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ok: true, rooms: rooms.size, players }));
    return;
  }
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
    'x-content-type-options': 'nosniff',
  });
  if (req.method === 'HEAD') { res.end(); return; }
  createReadStream(file).on('error', () => res.destroy()).pipe(res);
});

// ---------------------------------------------------------------- sockets
const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 4096 });

const BEAT_MS = Number(process.env.BEAT_MS) || 10_000;
interface Session { room: Room; member: Member }

wss.on('connection', (ws: WebSocket) => {
  let session: Session | null = null;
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
    const now = heard = Date.now();
    tokens = Math.min(60, tokens + ((now - stamp) / 1000) * 30);
    stamp = now;
    if (--tokens < 0) return;
    let msg: ClientMessage;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (typeof msg !== 'object' || msg === null) return;

    if (msg.t === 'ping') { send(ws, { t: 'pong', c: Number(msg.c) || 0 }); return; }
    if (msg.t === 'join') {
      if (session) return;
      if (msg.v !== PROTOCOL) return fail('version', 'The game was updated. Please refresh the page.');
      const profile = cleanProfile(msg.profile);
      const code = typeof msg.code === 'string' ? msg.code.trim().toUpperCase() : '';
      const known = rooms.get(code);
      const token = typeof msg.token === 'string' ? msg.token : undefined;
      const returning = known?.byToken(token);
      if (known && returning) {
        known.resume(returning, ws, profile);
        session = { room: known, member: returning };
        return;
      }
      let room: Room | null | undefined;
      if (msg.mode === 'quick') room = bestPublicRoom(venueId(msg.venue));
      else if (msg.mode === 'create') room = openRoom(false, venueId(msg.venue));
      else if (msg.mode === 'code') {
        room = known;
        if (!room) return fail('not-found', `No game is open with code ${code.slice(0, 8) || '(blank)'}.`);
        if (room.full) return fail('full', 'All ten places in that game are taken.');
      } else return fail('bad-request', 'Unknown join request.');
      if (!room) return fail('busy', 'The server is full right now. Please try again shortly.');
      session = { room, member: room.join(ws, profile) };
      return;
    }
    if (!session) return;
    const { room, member } = session;
    switch (msg.t) {
      case 'set': room.update(member, msg.club, msg.aim, msg.hand, msg.handicap); break;
      case 'move': room.move(member, msg); break;
      case 'pose': room.pose(member, msg.s); break;
      case 'shot': room.shot(member, msg.n, msg.club, msg.aim, msg.swing); break;
      case 'seat': room.seat(member, msg.cart); break;
      case 'drive': room.drive(member, msg); break;
      case 'round': room.round(member, msg.do); break;
      case 'leave': room.remove(member); session = null; break;
      case 'away': session = null; room.disconnected(member, ws); ws.close(); break;
    }
  });

  ws.on('close', () => {
    clearInterval(beat);
    if (session && session.room.members.has(session.member.state.id)) session.room.disconnected(session.member, ws);
  });
});

http.listen(PORT, () => console.log(`Palmera server listening on http://localhost:${PORT}`));

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    for (const c of wss.clients) c.close(1001, 'server restarting');
    http.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1500).unref();
  });
}
