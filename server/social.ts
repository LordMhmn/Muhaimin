/** Parties, and who is where. Kept only in memory: a party lasts an evening, not a lifetime. */
import { hostedAt, toldOf, type Hosted } from '../shared/tour';
import type { ServerMessage } from '../shared/protocol';
import { randomUUID } from 'node:crypto';
import type { Office, Friend, LiveGame, Me, PartyView, Whereabouts } from '../shared/account';
import { CARDS } from '../shared/course';
import { figuresOf, lastOf, type GolferCard } from '../shared/golfer';
import { plainKit } from '../shared/copybag';
import { today } from '../shared/rewards';
import { Refusal, type Account, type Accounts } from './accounts';
import type { Room } from './room';

interface Party { id: string; leader: string; members: string[]; invited: string[] }
/** Someone counts as online for this long after their browser last asked for news. */
const ONLINE_MS = 25_000, PARTY_MAX = 10;

export class Social {
  private parties = new Map<string, Party>(); private seen = new Map<string, number>();
  constructor(private accounts: Accounts, private rooms: Map<string, Room>) {}
  touch(a: Account) { this.seen.set(a.id, Date.now()); }
  partyOf(id: string): Party | undefined { for (const p of this.parties.values()) if (p.members.includes(id)) return p; return undefined; }
  together(a: string, b: string): boolean { return this.partyOf(a)?.members.includes(b) ?? false; }

  private roomOf(id: string) { for (const r of this.rooms.values()) for (const m of r.members.values()) if (m.account === id && m.state.connected) return { room: r, member: m }; return null; }
  private where(id: string, viewer: string): Whereabouts {
    const at = this.roomOf(id), online = !!at || Date.now() - (this.seen.get(id) ?? 0) < ONLINE_MS; if (!at) return { online, playing: null };
    const { room, member } = at, open = !(room.full && room.packed) && (room.isPublic || this.together(id, viewer));
    return { online, playing: { venue: room.place, route: room.route, kind: room.isPublic ? 'public' : room.alone ? 'alone' : 'private', room: open ? room.code : null, hole: member.state.round && !member.state.round.done ? CARDS[member.state.round.hole].n : null, players: room.people.length } };
  }
  private person(id: string, viewer: string): Friend[] { const a = this.accounts.byId.get(id); return a ? [{ username: a.username, name: a.name, index: a.index, outfit: a.look?.outfit ?? null, ...this.where(id, viewer) }] : []; }

  create(a: Account): Party { const had = this.partyOf(a.id); if (had) return had; const p: Party = { id: randomUUID().slice(0, 8), leader: a.id, members: [a.id], invited: [] }; this.parties.set(p.id, p); return p; }
  invite(a: Account, username: unknown): string {
    const b = this.accounts.find(username); if (!b || !a.friends.includes(b.id)) throw new Refusal('Only friends can be invited to a party.'); const p = this.create(a);
    if (p.members.includes(b.id)) throw new Refusal(`${b.name} is already in the party.`); if (p.members.length + p.invited.length >= PARTY_MAX) throw new Refusal('The party is full: ten players at most.');
    if (!p.invited.includes(b.id)) p.invited.push(b.id); return `Invited ${b.name}`;
  }
  join(a: Account, id: unknown) { const p = this.parties.get(String(id)); if (!p || !p.invited.includes(a.id)) throw new Refusal('That invitation is no longer open.', 404); this.leave(a); p.invited = p.invited.filter((x) => x !== a.id); p.members.push(a.id); }
  refuse(a: Account, id: unknown) { const p = this.parties.get(String(id)); if (p) p.invited = p.invited.filter((x) => x !== a.id); }
  leave(a: Account) { const p = this.partyOf(a.id); if (!p) return; p.members = p.members.filter((x) => x !== a.id); if (!p.members.length) this.parties.delete(p.id); else if (p.leader === a.id) p.leader = p.members[0]; }
  forget(a: Account) { this.leave(a); for (const p of this.parties.values()) p.invited = p.invited.filter((x) => x !== a.id); this.seen.delete(a.id); }

  private party(a: Account): PartyView | null { const p = this.partyOf(a.id), n = (id: string) => this.accounts.byId.get(id); return p ? { id: p.id, leader: n(p.leader)?.username ?? '', members: p.members.flatMap((id) => this.person(id, a.id)), invited: p.invited.flatMap((id) => n(id)?.name ?? []) } : null; }
  private live(a: Account | null): LiveGame[] {
    const out: LiveGame[] = [];
    for (const r of this.rooms.values()) {
      const on = [...r.members.values()].filter((m) => m.state.connected && !m.state.bot), mates = a ? on.some((m) => m.account && m.account !== a.id && a.friends.includes(m.account)) : false, party = a ? on.some((m) => m.account && this.together(m.account, a.id)) : false;
      if (!on.length || (!r.isPublic && !mates && !party)) continue;
      out.push({ room: !(r.full && r.packed) && (r.isPublic || party) ? r.code : null, venue: r.place, route: r.route, kind: r.isPublic ? 'public' : 'friends', full: r.full, players: on.map((m) => ({ name: m.state.name, card: m.state.card, friend: !!a && !!m.account && a.friends.includes(m.account), status: m.state.watcher ? 'Watching' : m.state.round ? (m.state.round.done ? 'Finished' : `Hole ${CARDS[m.state.round.hole].n}`) : `${m.state.shots} shot${m.state.shots === 1 ? '' : 's'}` })) });
    }
    return out.sort((x, y) => y.players.length - x.players.length).slice(0, 40);
  }
  games() { return this.live(null); }
  /** Everybody with an account, for the owner of the game alone. */
  office(a: Account): Office {
    if (!this.accounts.isOwner(a)) throw new Refusal('Nothing here.', 404);
    const players = [...this.accounts.byId.values()].map((p) => ({ username: p.username, name: p.name, since: p.since, coins: p.coins ?? 0, items: this.accounts.belongings(p), rounds: p.rounds.length, index: p.index, online: this.where(p.id, a.id).online }));
    return { players: players.sort((x, y) => Number(y.online) - Number(x.online) || y.since - x.since).slice(0, 2000), log: [...(a.handed ?? [])].reverse(), keys: [...(a.keys ?? [])].reverse(), changes: [...(a.balance?.log ?? [])].reverse(), hosted: [] };
  }
  /** What anybody may see of a member: their golf, never their address, and their username only between friends. */
  card(a: Account | null, b: Account): GolferCard {
    const friend = !!a && a.friends.includes(b.id), you = a?.id === b.id, at = this.where(b.id, a?.id ?? ''), look = b.look;
    return { name: b.name, computer: false, username: you || friend || this.accounts.isOwner(a) ? b.username : null, since: b.since, index: b.index, last: lastOf(b.rounds), outfit: look?.outfit ?? null, kit: plainKit(look?.kit), stuff: look?.stuff ?? {}, online: you || at.online, tie: !a ? null : you ? 'you' : friend ? 'friend' : b.asking.includes(a.id) ? 'asked' : a.asking.includes(b.id) ? 'asking' : 'none',
      figures: figuresOf(b.rounds, { nines: b.stats.rounds, bests: this.accounts.bests(b), longest: b.stats.longest, shots: b.stats.shots }) };
  }
  /** Tells everybody who is playing something. */
  announce(a: Account, text: unknown): string {
    if (!this.accounts.isOwner(a)) throw new Refusal('Nothing here.', 404); const t = typeof text === 'string' ? [...text.replace(/[\p{C}]/gu, ' ').trim()].slice(0, 140).join('') : ''; if (!t) throw new Refusal('Write something to say.');
    return this.proclaim(t);
  }
  /** What was said to everybody lately, for those in the menu. */ private words: { at: number; text: string }[] = [];
  /** A word to everybody: at once to those playing, and within seconds to members in the menu. */
  proclaim(text: string): string { const at = Math.max(Date.now(), (this.words.at(-1)?.at ?? 0) + 1); this.words = [...this.words, { at, text }].slice(-5); return this.spread({ t: 'say', text, word: at }); }
  /** News of a hosted tournament. Members in the menu hear of it by asking who they are. */
  herald(h: Hosted): string { const d = toldOf(h, Date.now()); return this.spread({ t: 'say', text: d.on ? `The ${h.name} is open` : `New tournament: the ${h.name}`, told: d }); }
  private spread(m: Extract<ServerMessage, { t: 'say' }>): string {
    let n = 0; for (const r of this.rooms.values()) { r.tell(m); n += r.people.length; } const menu = [...this.accounts.byId.keys()].filter((id) => { const w = this.where(id, ''); return w.online && !w.playing; }).length, people = (k: number) => `${k} ${k === 1 ? 'player' : 'players'}`;
    return n || menu ? `Shown to ${[n ? `${people(n)} on a course` : '', menu ? `${people(menu)} in the menu` : ''].filter(Boolean).join(' and ')}` : 'Nobody is here just now';
  }
  me(a: Account): Me {
    const small = (id: string) => { const b = this.accounts.byId.get(id); return b ? [{ username: b.username, name: b.name }] : []; };
    return {
      username: a.username, name: a.name, email: a.email ?? null, emailWaiting: this.accounts.waitingEmail(a), since: a.since, index: a.index, nines: a.rounds.length, rounds: a.rounds.slice(-40).reverse(), stats: a.stats, look: a.look, settings: a.settings, golfers: a.golfers ?? null, bags: a.bags ?? null, coins: a.coins ?? 0, items: this.accounts.things(a), gifts: a.gifts ?? [], news: (a.news ?? []).flatMap((n) => small(n.who).map((p) => ({ at: n.at, ...p }))), ...(this.accounts.isOwner(a) ? { owner: true } : {}), bests: this.accounts.bests(a), daily: today(a.daily, Date.now()),
      hosted: hostedAt(Date.now()).flatMap((e) => (e.closes > Date.now() && !a.tours?.[e.id] ? [toldOf(e.host!, Date.now())] : [])), words: this.words.filter((w) => w.at > Date.now() - 15 * 60_000),
      friends: a.friends.flatMap((id) => this.person(id, a.id)).sort((x, y) => Number(!!y.playing) - Number(!!x.playing) || Number(y.online) - Number(x.online) || x.name.localeCompare(y.name)),
      asking: a.asking.flatMap(small), asked: [...this.accounts.byId.values()].filter((b) => b.asking.includes(a.id)).map((b) => ({ username: b.username, name: b.name })),
      party: this.party(a), invites: [...this.parties.values()].filter((p) => p.invited.includes(a.id)).map((p) => ({ id: p.id, from: this.accounts.byId.get(p.leader)?.name ?? 'A friend' })), live: this.live(a),
    };
  }
}
