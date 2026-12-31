import { useEffect, useRef, useState } from 'react';
import { SITES, cardOf, type SiteId } from '../../shared/course';
import type { Game } from '../game/Game';
import { useStore } from '../store';
import { far, farText, farUnit } from '../units';
import { Crest } from './Crest';
import { RecordLine, RecordSheet, useRecords } from './Records';
import { sightsOf, wantsLarge, type Sight } from './sights';
import { useSnug } from './snug';
import { Left } from './icons';

const STAY = 6500;
/** Where to play today: the holes of a course over the whole screen, one after the other. Everything else is settled in its clubhouse. */
export function Choose({ game, site: first, pick }: { game: Game; site: SiteId; pick: (s: SiteId) => void }) {
  const snug = useSnug(), [site, setSite] = useState(first), [n, setN] = useState(0), [still, setStill] = useState(false), [board, setBoard] = useState(false), records = useRecords(), s = SITES[site], sights = sightsOf(site), now = sights[n % sights.length], card = cardOf(s.eighteen); useStore((q) => q.settings.units);
  const go = (to: SiteId) => { if (to === site) return; setSite(to); setN(0); }, turn = (by: number) => go(((site + by + SITES.length) % SITES.length) as SiteId), page = (by: number) => { setN((k) => (k + by + sights.length) % sights.length); }, url = (q: Sight) => (wantsLarge(innerWidth, innerHeight, devicePixelRatio, snug) ? q.large : q.mid);
  // What is on show and what it replaces, laid over one another; the new one comes up once it has arrived.
  const [shown, setShown] = useState<{ key: string; url: string; way: number }[]>([]), key = `${site}-${now.hole}`, count = useRef(0);
  useEffect(() => { let on = true; const src = url(now), i = new Image(); i.src = src; const up = () => { if (on) setShown((l) => [...l.slice(-1), { key: `${key}/${count.current}`, url: src, way: count.current++ % 4 }]); }; i.decode().then(up, up); return () => { on = false; }; }, [key, snug]);
  useEffect(() => { if (still || board || !shown.length) return; const next = new Image(); next.src = url(sights[(n + 1) % sights.length]); const t = setTimeout(() => page(1), STAY); return () => clearTimeout(t); }, [shown, still, board]);
  // Nothing of the clubhouse can be seen behind the pictures, so it need not be drawn.
  useEffect(() => { game.covered = shown.length > 0; return () => { game.covered = false; }; }, [game, shown.length > 0]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (board || e.target instanceof HTMLInputElement || document.querySelector('.scrim')) return; if (e.key === 'ArrowRight') turn(1); else if (e.key === 'ArrowLeft') turn(-1); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  // One row to swipe, however many courses there are; the one chosen is always in sight.
  const row = useRef<HTMLDivElement>(null); useEffect(() => { const l = row.current, b = l?.children[site] as HTMLElement | undefined; if (l && b) l.scrollTo({ left: b.offsetLeft - (l.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' }); }, [site]);
  const from = useRef<number | null>(null);
  return <><div className="choose" onPointerDown={(e) => { from.current = (e.target as Element).closest('button, .choose-card') ? null : e.clientX; }} onPointerUp={(e) => { const d = from.current === null ? 0 : e.clientX - from.current; from.current = null; if (Math.abs(d) > 46) { setStill(true); page(d < 0 ? 1 : -1); } }}>
    <div className="sights" aria-hidden="true">{shown.map((q) => <img key={q.key} src={q.url} alt="" draggable={false} className={`way-${q.way}`} />)}</div>
    <section className="choose-card" aria-label={s.name} key={site}>
      <Crest site={site} /><div className="choose-name"><h1>{s.name}</h1><p>{s.about}</p></div>
      <dl><div><dt>Holes</dt><dd>18</dd></div><div><dt>Par</dt><dd>{card.par}</dd></div><div><dt>Length</dt><dd>{Math.round(far(card.length)).toLocaleString('en')} {farUnit()}</dd></div></dl>
      <RecordLine records={records} site={site} open={() => setBoard(true)} />
      <button type="button" className="btn primary big" onClick={() => pick(site)}>Play {s.name}</button>
    </section>
    <div className="sight-note"><div aria-live="off"><small>Hole {now.hole}</small><b>{now.name}</b><span>Par {now.par}, {farText(now.length)}</span></div>
      <div className="sight-turn"><button type="button" aria-label="Previous picture" onClick={() => { setStill(true); page(-1); }}><Left /></button><ul>{sights.map((q, i) => <li key={q.hole}><button type="button" aria-label={`Hole ${q.hole}, ${q.name}`} aria-current={i === n % sights.length} onClick={() => { setStill(true); setN(i); }} /></li>)}</ul><button type="button" className="next" aria-label="Next picture" onClick={() => { setStill(true); page(1); }}><Left /></button></div></div>
    <div className="choose-row" ref={row} role="radiogroup" aria-label="Course">{SITES.map((c, i) => <button type="button" key={c.name} role="radio" aria-checked={site === i} onClick={() => go(i as SiteId)}><img src={sightsOf(i as SiteId)[0].small} alt="" draggable={false} /><span><Crest site={i as SiteId} /><b>{c.name}</b></span></button>)}</div>
  </div>{board && <RecordSheet records={records} site={site} close={() => setBoard(false)} />}</>;
}
/** The course that was chosen, with the way back to the pictures. */
export function Chosen({ site, change }: { site: SiteId; change: () => void }) {
  return <div className="chosen"><Crest site={site} /><div><b>{SITES[site].name}</b><small>{SITES[site].club}</small></div><button type="button" className="textlink" onClick={change}>Change course</button></div>;
}
