import { useEffect, useMemo, useState } from 'react';
import type { Known, Office } from '../../shared/account';
import { ALL_ITEMS, EVERYTHING, STUFF_SLOTS, SLOTS, itemOf } from '../../shared/shop';
import { ask } from '../net/account';
import { coinText } from './Goals';
import { itemText } from './Goods';
import { openProfile } from './Profile';
import { Host } from './Host';
import { Balance, type BalanceTab } from './Balance';
import { Room, type Group } from './Room';
import { Close, Coin, Plus } from './icons';

const KINDS = [['', 'All'], ['club', 'Clubs'], ...[...SLOTS, ...STUFF_SLOTS].map(([k, name]) => [k, name] as const)] as const;
const NAMED = ALL_ITEMS.map((id) => ({ id, text: itemText(id), slot: itemOf(id)!.slot as string }));
const day = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const GROUPS: Group<string>[] = [{ name: 'Players', kinds: [['give', 'Give'], ['keys', 'Sign-up keys'], ['log', 'History']] }, { name: 'Everybody', kinds: [['host', 'Tournament'], ['say', 'Announce']] }, { name: 'Balance', kinds: [['clubs', 'Clubs'], ['shop', 'Shop'], ['earn', 'Earnings'], ['tour', 'Tournaments'], ['changes', 'Changes']] }];
/** For the owner of the game: coins and things to give, players to look up, and a word to everybody. The server checks every request. */
export function Owner() {
  const [office, setOffice] = useState<Office | null>(null), [who, setWho] = useState<string | null>(null), [find, setFind] = useState(''), [coins, setCoins] = useState(''), [kind, setKind] = useState(''), [seek, setSeek] = useState(''), [give, setGive] = useState<string[]>([]), [note, setNote] = useState(''), [word, setWord] = useState(''), [said, setSaid] = useState<string | null>(null), [bad, setBad] = useState(false), [busy, setBusy] = useState(false), [tab, setTab] = useState<string>('give');
  const send = async (body?: Record<string, unknown>) => { setBusy(true); try { const r = await ask('office', body) as { office?: Office; said?: string }; if (r.office) setOffice(r.office); setBad(false); if (r.said) setSaid(r.said); return true; } catch (e) { setBad(true); setSaid((e as Error).message); return false; } finally { setBusy(false); } };
  useEffect(() => { void send(); }, []);
  const players = (office?.players ?? []).filter((q) => `${q.name} ${q.username}`.toLowerCase().includes(find.trim().toLowerCase())), to: Known | undefined = office?.players.find((q) => q.username === who);
  const found = useMemo(() => { const w = seek.trim().toLowerCase().split(/\s+/); return NAMED.filter((i) => (!kind || i.slot === kind) && w.every((k) => i.text.toLowerCase().includes(k))); }, [kind, seek]), n = Math.trunc(Number(coins)) || 0;
  const hand = async (sign: 1 | -1) => { if (await send({ username: who, coins: sign * Math.abs(n), give: sign > 0 ? give : [], note })) { setCoins(''); setGive([]); setNote(''); } };
  const go = (k: string) => { setTab(k); setSaid(null); };
  if (GROUPS[2].kinds.some(([k]) => k === tab)) return <Balance groups={GROUPS} at={tab as BalanceTab} go={go} office={office} said={said} bad={bad} busy={busy} send={send} />;
  return (
    <Room name="Owner's office" groups={GROUPS} at={tab} go={go} title={tab === 'give' ? (to ? 'Give' : 'Players') : tab === 'keys' ? 'Sign-up keys' : tab === 'say' ? 'Tell everybody' : tab === 'host' ? 'Host a tournament' : 'What was given'}
      side={tab === 'give' && to ? <button type="button" className="textlink" onClick={() => setWho(null)}>All players</button> : office && tab === 'give' ? <span className="soft">{office.players.length} {office.players.length === 1 ? 'player' : 'players'}</span> : undefined}
      foot={said || (tab === 'give' && to) ? <>{said && <p className={bad ? 'error' : 'soft'} role="status">{said}</p>}{tab === 'give' && to && <div className="row"><button type="button" className="btn primary" disabled={busy || (!n && !give.length)} onClick={() => void hand(1)}>Give</button><button type="button" className="btn" disabled={busy || !n} onClick={() => void hand(-1)}>Take coins away</button></div>}</> : undefined}>
      <div className="office">
        {tab === 'give' && !to && <>
          <label className="field"><span>Find a player</span><input value={find} placeholder="Name or username" autoComplete="off" onChange={(e) => setFind(e.target.value)} /></label>
          <ul className="players">{players.slice(0, 80).map((q) => <li key={q.username}><button type="button" onClick={() => { setWho(q.username); setSaid(null); }}><i className={q.online ? 'on' : ''} /><span><b>{q.name}</b><small>{q.username}, {q.rounds} {q.rounds === 1 ? 'round' : 'rounds'}, since {day(q.since)}</small></span><em><Coin />{coinText(q.coins)}</em></button></li>)}</ul>
          {office && !players.length && <p className="soft">Nobody by that name.</p>}
        </>}
        {tab === 'give' && to && <>
          <div className="to"><span><b>{to.name}</b><small>{to.username}, {coinText(to.coins)} coins, {to.items.includes(EVERYTHING) ? 'everything in the shop' : `${to.items.length} ${to.items.length === 1 ? 'item' : 'items'}`}</small></span><button type="button" className="textlink" onClick={() => openProfile({ username: to.username })}>Profile</button></div>
          <div className="field"><span>Coins</span><div className="sum"><input inputMode="numeric" value={coins} placeholder="0" aria-label="Coins" onChange={(e) => setCoins(e.target.value.replace(/\D/g, '').slice(0, 7))} />{[500, 1000, 5000, 25000].map((k) => <button type="button" className="btn" key={k} onClick={() => setCoins(String(Math.min(1_000_000, n + k)))}>+{coinText(k)}</button>)}</div></div>
          <div className="field"><span>Items</span>
            {give.length > 0 && <ul className="given">{give.map((id) => <li key={id}>{itemText(id)}<button type="button" aria-label={`Leave out ${itemText(id)}`} onClick={() => setGive(give.filter((g) => g !== id))}><Close /></button></li>)}</ul>}
            <div className="sum"><select value={kind} aria-label="Kind of item" onChange={(e) => setKind(e.target.value)}>{KINDS.map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select><input value={seek} placeholder="Search, such as navy cap" aria-label="Search items" autoComplete="off" onChange={(e) => setSeek(e.target.value)} />{!to.items.includes(EVERYTHING) && !give.includes(EVERYTHING) && <button type="button" className="btn" onClick={() => setGive([EVERYTHING])}>Everything</button>}</div>
            <ul className="finds">{found.slice(0, 40).map((i) => { const had = to.items.includes(i.id), in_ = give.includes(i.id); return <li key={i.id}><span>{i.text}</span>{had ? <button type="button" className="textlink" disabled={busy} onClick={() => void send({ username: who, take: [i.id] })}>Take away</button> : <button type="button" className="icon" aria-label={`Add ${i.text}`} disabled={in_} onClick={() => setGive([...give, i.id])}><Plus /></button>}</li>; })}</ul>
            {found.length > 40 && <small className="soft">{found.length - 40} more. Search to narrow it down.</small>}{to.items.includes(EVERYTHING) && <button type="button" className="textlink" disabled={busy} onClick={() => void send({ username: who, take: [EVERYTHING] })}>Take away everything in the shop</button>}
          </div>
          <label className="field"><span>Note with the gift</span><input value={note} maxLength={120} placeholder="Optional" autoComplete="off" onChange={(e) => setNote(e.target.value)} /></label>
        </>}
        {tab === 'keys' && <Keys office={office} busy={busy} send={send} />}
        {tab === 'host' && <Host office={office} busy={busy} send={send} />}
        {tab === 'say' && <><label className="field"><span>Shown on screen to everybody playing, and to members in the menu</span><input value={word} maxLength={140} placeholder="Tournament starts in ten minutes" autoComplete="off" onChange={(e) => setWord(e.target.value)} /></label><button type="button" className="btn primary" disabled={busy || !word.trim()} onClick={() => void send({ do: 'say', text: word }).then((ok) => { if (ok) setWord(''); })}>Send</button></>}
        {tab === 'log' && (office?.log.length ? <ul className="log">{office.log.map((l, i) => <li key={i}><span><b>{l.taken ? 'Taken from' : 'Given to'} {l.to}</b><small>{[l.coins ? `${coinText(l.coins)} coins` : '', ...l.items.slice(0, 4).map(itemText), l.items.length > 4 ? `${l.items.length - 4} more` : ''].filter(Boolean).join(' · ')}{l.note ? ` “${l.note}”` : ''}</small></span><time>{day(l.at)}</time></li>)}</ul> : <p className="soft">Nothing given yet.</p>)}
      </div>
    </Room>
  );
}

/** Keys for new members: made here, given to somebody, and good for one account each. */
function Keys({ office, busy, send }: { office: Office | null; busy: boolean; send: (b: Record<string, unknown>) => Promise<boolean> }) {
  const [note, setNote] = useState(''), [many, setMany] = useState(1), [done, setDone] = useState(''), [sure, setSure] = useState(''), open = (office?.keys ?? []).filter((k) => !k.used), used = (office?.keys ?? []).filter((k) => k.used);
  const copy = async (mark: string, text: string) => { try { await navigator.clipboard.writeText(text); } catch { const t = document.createElement('textarea'); t.value = text; document.body.append(t); t.select(); document.execCommand('copy'); t.remove(); } setDone(mark); };
  return <>
    <p className="soft">Nobody can create an account without a key. Each key makes one account, then it stops working. Members who already have an account are not affected.</p>
    <form className="ask" onSubmit={(e) => { e.preventDefault(); void send({ do: 'keys', count: many, note }).then((ok) => { if (ok) setNote(''); }); }}>
      <label className="field"><span>Who it is for</span><input value={note} maxLength={40} placeholder="Optional" autoComplete="off" onChange={(e) => setNote(e.target.value)} /></label>
      <label className="field"><span>How many</span><select value={many} onChange={(e) => setMany(Number(e.target.value))}>{[1, 2, 3, 5, 10, 20].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
      <button className="btn primary" disabled={busy || !office}>{many === 1 ? 'Make a key' : 'Make keys'}</button>
    </form>
    <h3>Not used yet</h3>
    {open.length ? <ul className="log keys">{open.map((k) => <li key={k.code}><span><b className="key-code">{k.code}</b><small>{k.note ? `${k.note}, made` : 'Made'} {day(k.at)}</small></span>
      <button type="button" className="btn" onClick={() => void copy(k.code, k.code)}>{done === k.code ? 'Copied' : 'Copy key'}</button><button type="button" className="btn" onClick={() => void copy(`${k.code}/`, `${location.origin}/?key=${k.code}`)}>{done === `${k.code}/` ? 'Copied' : 'Copy link'}</button>
      {sure === k.code ? <button type="button" className="btn danger" disabled={busy} onClick={() => { setSure(''); void send({ do: 'dropkey', code: k.code }); }}>Remove it?</button> : <button type="button" className="btn" onClick={() => setSure(k.code)}>Remove</button>}</li>)}</ul> : <p className="soft">{office ? 'No keys waiting. Make one above and send it to somebody.' : 'One moment…'}</p>}
    {used.length > 0 && <><h3>Used</h3><ul className="log keys">{used.slice(0, 100).map((k) => <li key={k.code}><span><b>{k.used!.username}</b><small>{k.code}{k.note ? `, ${k.note}` : ''}</small></span><time>{day(k.used!.at)}</time></li>)}</ul></>}
  </>;
}
