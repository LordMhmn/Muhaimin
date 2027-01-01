import { useEffect, useRef, useState } from 'react';
import { ROUTES, SITES, cardOf, type Route, type SiteId } from '../../shared/course';
import type { RecordRow, Records } from '../../shared/records';
import { parText } from '../../shared/round';
import { ask } from '../net/account';
import { SOLO } from './Goods';
import { Crest } from './Crest';
import { openProfile } from './Profile';
import { Close, Trophy } from './icons';

export const dayOf = (at: number) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
/** The best rounds on every course. Null until the server has answered. */
export function useRecords(): Records | null {
  const [r, setR] = useState<Records | null>(null);
  useEffect(() => { if (SOLO) return; let on = true; ask('records').then((x) => { if (on) setR(x.records ?? {}); }).catch(() => undefined); return () => { on = false; }; }, []);
  return r;
}
const against = (route: Route, strokes: number) => parText(strokes - cardOf(route).par);
/** The course record in one line, on the way to the leaderboard. */
export function RecordLine({ records, site, open }: { records: Records | null; site: SiteId; open: () => void }) {
  if (SOLO || !records) return null; const route = SITES[site].eighteen, top = records[route]?.[0];
  return <button type="button" className="record-line" onClick={open}><Trophy /><span>{top ? <><b>Course record {top.strokes} ({against(route, top.strokes)})</b><small>{top.name}, {dayOf(top.at)}</small></> : <><b>No course record yet</b><small>Finish the eighteen to set it</small></>}</span><em>Leaderboard</em></button>;
}
/** The leaderboard of a course: its eighteen and both nines, the record on top. */
export function RecordSheet({ records, site: at, close }: { records: Records | null; site: SiteId; close: () => void }) {
  const [site, setSite] = useState(at), [k, setK] = useState(0), s = SITES[site], routes: Route[] = [s.eighteen, ...s.nines], route = routes[k], rows = records?.[route] ?? [], top = rows[0], ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.focus(); const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); }; addEventListener('keydown', key); return () => removeEventListener('keydown', key); }, []);
  const line = (r: RecordRow, i: number) => <li key={r.card} className={r.you ? 'me' : ''}><b>{i + 1}</b><button type="button" className="name-link" onClick={() => openProfile({ card: r.card })}>{r.name}{r.you && ' (you)'}</button><small>{dayOf(r.at)}</small><strong>{r.strokes}</strong><em>{against(route, r.strokes)}</em></li>;
  return <div className="scrim" onPointerDown={(e) => e.target === e.currentTarget && close()}><div className="sheet panel records" role="dialog" aria-label="Leaderboards" ref={ref} tabIndex={-1}>
    <header><h2>Leaderboards</h2><button type="button" className="icon" aria-label="Close" onClick={close}><Close /></button></header>
    <div className="record-courses" role="tablist" aria-label="Course">{SITES.map((c, i) => <button type="button" role="tab" key={c.name} aria-selected={site === i} onClick={() => setSite(i as SiteId)}><Crest site={i as SiteId} /><span>{c.name}</span></button>)}</div>
    <div className="seg" role="radiogroup" aria-label="Holes">{routes.map((r, i) => <button type="button" key={r} role="radio" aria-checked={k === i} onClick={() => setK(i)}>{i ? ROUTES[r].name : '18 holes'}</button>)}</div>
    {top ? <div className="record-top"><Trophy /><div><small>Course record, par {cardOf(route).par}</small><b>{top.name}</b><span>{dayOf(top.at)}</span></div><strong>{top.strokes}<em>{against(route, top.strokes)}</em></strong></div> : <p className="soft record-none">{records ? 'Nobody has finished these holes yet. The first full card sets the record.' : 'Fetching the leaderboard…'}</p>}
    {rows.length > 1 && <ol className="record-rows" start={2}>{rows.slice(1).map((r, i) => line(r, i + 1))}</ol>}
    <p className="soft">Each member’s best round counts, over a whole nine or eighteen. Scrambles do not count, nor do rounds with the owner’s own clubs, or a nine where a hole was picked up before a shot was played.</p>
  </div></div>;
}
