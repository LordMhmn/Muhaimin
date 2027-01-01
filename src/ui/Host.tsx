import { useState } from 'react';
import type { Office } from '../../shared/account';
import { ROUTES, SITES, isEighteen, siteOn, type Route } from '../../shared/course';
import { SKIES } from '../../shared/sky';
import { HOSTED_MOST } from '../../shared/tour';
import { coinText } from './Goals';
import { whenText } from './Tours';

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
/** A moment as the date field of a browser writes it, in the time of whoever is looking. */
const field = (ms: number) => new Date(ms - new Date(ms).getTimezoneOffset() * MIN).toISOString().slice(0, 16);
const LENGTHS = [['1 hour', HOUR], ['3 hours', 3 * HOUR], ['1 day', DAY], ['3 days', 3 * DAY], ['1 week', 7 * DAY]] as const;
const digits = (s: string) => s.replace(/\D/g, '').slice(0, 7), round5 = (ms: number) => Math.ceil(ms / (5 * MIN)) * 5 * MIN;

/** For the owner: a tournament on a chosen course, between chosen times, for a chosen sum. Everybody hears of it when it is set up and again when it opens. */
export function Host({ office, busy, send }: { office: Office | null; busy: boolean; send: (b: Record<string, unknown>) => Promise<boolean> }) {
  const [name, setName] = useState(''), [site, setSite] = useState(0), [part, setPart] = useState(0), [now, setNow] = useState(true), [from, setFrom] = useState(() => field(round5(Date.now() + HOUR))), [to, setTo] = useState(() => field(round5(Date.now() + DAY)));
  const [prizes, setPrizes] = useState('5000'), [fee, setFee] = useState(''), [tries, setTries] = useState(1), [winners, setWinners] = useState(3), [sky, setSky] = useState('any'), [word, setWord] = useState(''), [sure, setSure] = useState('');
  const routes: Route[] = [...SITES[site].nines, SITES[site].eighteen], route = routes[part], ms = Date.now(), start = now ? ms : Date.parse(from), on = (office?.hosted ?? []).filter((h) => !h.off && h.closes > ms), past = (office?.hosted ?? []).filter((h) => h.off || h.closes <= ms);
  const where = (r: Route) => `${SITES[siteOn(r)].name}, ${isEighteen(r) ? 'eighteen holes' : ROUTES[r].name}`, people = (n: number) => `${n} ${n === 1 ? 'player' : 'players'}`;
  return <>
    <form className="host" onSubmit={(e) => { e.preventDefault(); void send({ do: 'host', name, route, opens: now ? 0 : start, closes: Date.parse(to), prizes: Number(prizes) || 0, fee: Number(fee) || 0, tries, winners, sky, word }).then((ok) => { if (ok) { setName(''); setWord(''); } }); }}>
      <label className="field wide"><span>Name</span><input value={name} maxLength={32} placeholder="Saturday Night Shootout" autoComplete="off" onChange={(e) => setName(e.target.value)} /></label>
      <label className="field"><span>Course</span><select value={site} onChange={(e) => setSite(Number(e.target.value))}>{SITES.map((s, i) => <option key={i} value={i}>{s.name}</option>)}</select></label>
      <label className="field"><span>Holes</span><select value={part} onChange={(e) => setPart(Number(e.target.value))}>{routes.map((r, i) => <option key={r} value={i}>{isEighteen(r) ? 'Eighteen holes' : ROUTES[r].name}</option>)}</select></label>
      <label className="field"><span>Starts</span><select value={now ? 'now' : 'later'} onChange={(e) => setNow(e.target.value === 'now')}><option value="now">Straight away</option><option value="later">At a chosen time</option></select></label>
      {now ? <i /> : <label className="field"><span>Start, in your time</span><input type="datetime-local" required value={from} onChange={(e) => setFrom(e.target.value)} /></label>}
      <label className="field"><span>Ends, in your time</span><input type="datetime-local" required value={to} onChange={(e) => setTo(e.target.value)} /></label>
      <div className="field wide"><span>Or open for</span><div className="sum">{LENGTHS.map(([text, len]) => <button type="button" className="btn" key={text} onClick={() => setTo(field(round5((Number.isFinite(start) ? start : ms) + len)))}>{text}</button>)}</div></div>
      <div className="field wide"><span>Prize money, in coins</span><div className="sum"><input inputMode="numeric" value={prizes} placeholder="0" aria-label="Prize money" onChange={(e) => setPrizes(digits(e.target.value))} />{[1000, 5000, 10_000, 50_000].map((k) => <button type="button" className="btn" key={k} onClick={() => setPrizes(String(k))}>{coinText(k)}</button>)}</div></div>
      <label className="field"><span>Entry fee, added to the prizes</span><input inputMode="numeric" value={fee} placeholder="Free" onChange={(e) => setFee(digits(e.target.value))} /></label>
      <label className="field"><span>Who wins</span><select value={winners} onChange={(e) => setWinners(Number(e.target.value))}><option value={1}>The winner takes it all</option><option value={2}>First two</option><option value={3}>First three</option><option value={5}>First five</option></select></label>
      <label className="field"><span>Tries each</span><select value={tries} onChange={(e) => setTries(Number(e.target.value))}>{[1, 2, 3, 5].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
      <label className="field"><span>Weather</span><select value={sky} onChange={(e) => setSky(e.target.value)}><option value="any">Leave it to chance</option>{SKIES.map(([k, text]) => <option key={k} value={k}>{text}</option>)}</select></label>
      <label className="field wide"><span>Your own words, shown with it</span><input value={word} maxLength={140} placeholder="Optional" autoComplete="off" onChange={(e) => setWord(e.target.value)} /></label>
      <button className="btn primary wide" disabled={busy || !office || name.trim().length < 3}>Host it and tell everybody</button>
    </form>
    <p className="soft">Everybody hears of it now, again when it opens, and who won. It cannot be changed afterwards, because people enter on these terms, but you can call it off and every fee goes back. The prize money is made by the club, not taken from your coins. It needs two players for a prize to be paid.</p>
    <h3>Coming and open</h3>
    {on.length ? <ul className="log keys hosted">{on.map((h) => <li key={h.id}><span><b>{h.name}</b><small>{where(h.route)}. {h.opens > ms ? `Opens ${whenText(h.opens)}, closes ${whenText(h.closes)}` : `Open until ${whenText(h.closes)}`}. {coinText(h.prizes + h.taken)} coins, {people(h.entered)} in.</small></span>
      <button type="button" className="btn" disabled={busy} onClick={() => void send({ do: 'retell', id: h.id })}>Tell everybody again</button>
      {sure === h.id ? <button type="button" className="btn danger" disabled={busy} onClick={() => { setSure(''); void send({ do: 'calloff', id: h.id }); }}>Call it off?</button> : <button type="button" className="btn" onClick={() => setSure(h.id)}>Call off</button>}</li>)}</ul> : <p className="soft">{office ? `None at the moment. You can have ${HOSTED_MOST} at a time.` : 'One moment…'}</p>}
    {past.length > 0 && <><h3>Over</h3><ul className="log keys">{past.slice(0, 30).map((h) => <li key={h.id}><span><b>{h.name}</b><small>{where(h.route)}. {h.off ? 'Called off' : `${coinText(h.prizes + h.taken)} coins, ${people(h.entered)}`}</small></span><time>{whenText(h.closes)}</time></li>)}</ul></>}
  </>;
}
