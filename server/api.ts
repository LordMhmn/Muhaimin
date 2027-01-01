/** The small web API behind the sign-in screen and the clubhouse. Everything is JSON, and who is asking comes from a cookie scripts cannot read. */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { cleanName } from '../shared/account';
import { cleanGolfers } from '../shared/bot';
import { cleanBags } from '../shared/copybag';
import { Refusal, type Account, type Accounts } from './accounts';
import type { Social } from './social';
import type { Tours } from './tour';
import { cleanLook } from './clean';

/** The game's first name. Players' browsers know their sign-in and settings by it, so it stays. */
const COOKIE = 'palmera', MOST = 16_384;
export const tokenOf = (req: IncomingMessage): string | undefined => req.headers.cookie?.split(';').map((c) => c.trim().split('=')).find(([k]) => k === COOKIE)?.[1];
const read = (req: IncomingMessage) => new Promise<Record<string, unknown>>((ok, no) => {
  let text = ''; req.setEncoding('utf8');
  req.on('data', (d) => { text += d; if (text.length > MOST) { no(new Refusal('Too much at once.', 413)); req.pause(); } });
  req.on('end', () => { try { const v = text ? JSON.parse(text) : {}; ok(v && typeof v === 'object' && !Array.isArray(v) ? v : {}); } catch { no(new Refusal('That could not be read.')); } }); req.on('error', no);
});
const SETTINGS = { sound: 'boolean', clip: 'boolean', ballCam: 'boolean', third: 'boolean', height: 'number', mouse: 'number', quality: 'string', ambience: 'number', music: 'number', units: 'string' } as Record<string, string>;
const cleanSettings = (v: unknown) => Object.fromEntries(Object.entries((v ?? {}) as Record<string, unknown>).filter(([k, x]) => SETTINGS[k] === typeof x && (typeof x !== 'string' || x.length < 12) && (typeof x !== 'number' || Number.isFinite(x))));

export function api(accounts: Accounts, social: Social, tours: Tours, renamed: (a: Account) => void) {
  const out = (res: ServerResponse, status: number, body: unknown, cookie?: string) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...(cookie ? { 'set-cookie': cookie } : {}) }).end(JSON.stringify(body)); };
  return async (req: IncomingMessage, res: ServerResponse, path: string): Promise<void> => {
    const safe = req.headers['x-forwarded-proto'] === 'https', ip = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '').split(',')[0].trim();
    const pass = (token: string) => `${COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${token ? 7_776_000 : 0}${safe ? '; Secure' : ''}`;
    try {
      const from = req.headers.origin; if (from && new URL(from).host !== req.headers.host) throw new Refusal('Not from here.', 403);
      const token = tokenOf(req), what = `${req.method} ${path}`;
      if (what === 'GET /api/live') { out(res, 200, { live: social.games() }); return; }
      if (req.method === 'POST' && !String(req.headers['content-type']).startsWith('application/json')) throw new Refusal('Send JSON.', 415);
      const b = req.method === 'POST' ? await read(req) : {};
      const about = { lasting: accounts.store.lasting, mail: accounts.post.works, balance: accounts.numbers(), keyed: accounts.closed };
      const enter = (t: string, said: string | null = null) => { const a = accounts.who(t)!; social.touch(a); out(res, 200, { me: social.me(a), said, ...about }, pass(t)); };
      if (what === 'POST /api/signup') { const t = await accounts.signUp(ip, b.username, b.password, b.name, b.key); enter(t, await accounts.welcome(ip, accounts.who(t)!, b.email)); return; }
      if (what === 'POST /api/signin') { enter(await accounts.signIn(ip, b.username, b.password)); return; }
      if (what === 'POST /api/forgot') { out(res, 200, { said: accounts.forgot(ip, b.who) }); return; }
      if (what === 'POST /api/reset') { enter(await accounts.reset(ip, b.who, b.code, b.next)); return; }
      if (what === 'POST /api/signout') { const a = accounts.who(token); if (a) social.forget(a); accounts.signOut(token); out(res, 200, { me: null }, pass('')); return; }
      const a = accounts.who(token);
      if (what === 'GET /api/balance') { out(res, 200, { balance: accounts.numbers() }); return; }
      if (what === 'GET /api/records') { const mine = a && accounts.cardOf(a.id); out(res, 200, { records: Object.fromEntries(Object.entries(accounts.records()).map(([k, l]) => [k, l.map((r) => (r.card === mine ? { ...r, you: true } : r))])) }); return; }
      if (what === 'GET /api/tours') { out(res, 200, { tours: tours.list(a) }); return; }
      if (what === 'GET /api/me') { if (a) social.touch(a); out(res, 200, { me: a && social.me(a), ...about }); return; }
      if (what === 'POST /api/profile') { const o = b.card !== undefined ? accounts.byCard(b.card) : a ? accounts.find(b.username) : undefined; if (!o) throw new Refusal('That golfer has left the club.', 404); out(res, 200, { golfer: social.card(a, o) }); return; }
      if (!a) throw new Refusal('Sign in first.', 401); social.touch(a); let said: string | null = null;
      const other = () => { const o = accounts.find(b.username); if (!o) throw new Refusal('Nobody has that username.', 404); return o; };
      switch (what) {
        case 'POST /api/me': {
          if (b.name !== undefined) { const n = cleanName(b.name); if (!n) throw new Refusal('Write a name to play under.'); if (n !== a.name) { a.name = n; renamed(a); } }
          if (b.look !== undefined) a.look = cleanLook(b.look, accounts.things(a)); if (b.thanks === true) a.gifts = []; const heard = b.heard; if (Array.isArray(heard)) a.news = a.news?.filter((n) => !heard.includes(n.at)); if (b.settings !== undefined) a.settings = cleanSettings(b.settings); if (b.golfers !== undefined) a.golfers = cleanGolfers(b.golfers); if (b.bags !== undefined) a.bags = cleanBags(b.bags); accounts.save(a); break;
        }
        case 'POST /api/shop': said = accounts.buy(a, b.item); break;
        // For the owner of the game. Anybody else is told there is nothing here.
        case 'GET /api/office': out(res, 200, { office: { ...social.office(a), hosted: tours.hosted(a) } }); return;
        case 'POST /api/office': if (!accounts.isOwner(a)) throw new Refusal('Nothing here.', 404); said = b.do === 'host' ? `It is set. ${social.herald(tours.host(a, b))}` : b.do === 'retell' ? social.proclaim(tours.again(a, b.id)) : b.do === 'calloff' ? `Called off. ${social.proclaim(`The ${tours.callOff(a, b.id).name} has been called off. Every fee is back`)}` : b.do === 'say' ? social.announce(a, b.text) : b.do === 'balance' ? accounts.retune(a, b.values) : b.do === 'keys' ? accounts.makeKeys(a, b.count, b.note) : b.do === 'dropkey' ? accounts.dropKey(a, b.code) : accounts.hand(a, other(), b.coins, b.give, b.take, b.note); out(res, 200, { me: social.me(a), said, office: { ...social.office(a), hosted: tours.hosted(a) }, balance: accounts.numbers() }); return;
        case 'POST /api/password': enter(await accounts.changePassword(a, b.old, b.next)); return;
        case 'POST /api/email': switch (b.do) {
          case 'set': said = await accounts.setEmail(ip, a, b.email, b.password); break; case 'confirm': said = accounts.confirm(a, b.code); break; case 'remove': await accounts.dropEmail(a, b.password); break; default: throw new Refusal('Unknown request.');
        } break;
        case 'POST /api/delete': await accounts.remove(a, b.password); social.forget(a); out(res, 200, { me: null }, pass('')); return;
        case 'POST /api/friends': switch (b.do) {
          case 'ask': said = accounts.befriend(a, b.card !== undefined ? accounts.byCard(b.card)?.username : b.username); break; case 'accept': accounts.accept(a, other().id); break; case 'decline': accounts.decline(a, other().id); break;
          case 'cancel': accounts.cancel(a, other()); break; case 'remove': accounts.unfriend(a, other()); break; default: throw new Refusal('Unknown request.');
        } break;
        case 'POST /api/party': switch (b.do) {
          case 'create': social.create(a); break; case 'invite': said = social.invite(a, b.username); break; case 'join': social.join(a, b.id); break; case 'refuse': social.refuse(a, b.id); break; case 'leave': social.leave(a); break; default: throw new Refusal('Unknown request.');
        } break;
        default: throw new Refusal('Nothing here.', 404);
      }
      out(res, 200, { me: social.me(a), said });
    } catch (e) {
      if (e instanceof Refusal) { out(res, e.status, { error: e.message }); return; }
      console.error(e); out(res, 500, { error: 'Something went wrong. Please try again.' });
    }
  };
}
