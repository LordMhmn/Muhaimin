import { useState } from 'react';
import type { Office } from '../../shared/account';
import { KNOBS, knobText, makerPages, valueOf, type Knob, type Page } from '../../shared/balance';
import { KINDS, OWNER_BRAND, brandOf, modelOf } from '../../shared/gear';
import { useStore } from '../store';
import { coinText } from './Goals';
import { Room, type Group } from './Room';

export type BalanceTab = Page | 'changes';
const SAYS: Record<Page, string> = {
  clubs: 'From 3 to 10, and up to 15 for your own set. Rounds already being played keep the clubs they started with.', shop: 'In coins. Everything of one kind costs the same in every colour.',
  earn: 'In coins. Rounds already being played pay what they did when they began.', tour: 'Tournaments already open keep their numbers. New ones begin tomorrow, and on Monday for the Weekly Cup, at midnight world time.',
};
const TITLE: Record<BalanceTab, string> = { clubs: 'Club stats', shop: 'Prices', earn: 'What golf pays', tour: 'Tournaments', changes: 'Changes' };
const SHOPS = [...new Set(KNOBS.filter((k) => k.page === 'shop').map((k) => k.part))];
const when = (t: number) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const nice = (n: number) => (Number.isInteger(n) ? coinText(n) : String(n));

/** One number: typed in, or a step at a time. */
function Row({ k, v, set }: { k: Knob; v: number; set: (n: number) => void }) {
  const [text, setText] = useState<string | null>(null), to = (n: number) => { setText(null); set(Math.min(k.max, Math.max(k.min, Math.round(n * 100) / 100))); };
  const write = (t: string) => { const n = Number(t); setText(t); if (t.trim() && Number.isFinite(n) && n >= k.min && n <= k.max) set(n); };
  const jump = k.page === 'shop' ? Math.max(k.step, Math.round(k.base / 200) * 10) : k.page === 'tour' ? k.step : k.page === 'earn' ? 10 : 1;
  return (
    <li className={v !== valueOf(k.key) ? 'drafted' : ''}><span>{k.name}{v !== k.base && <button type="button" className="textlink" onClick={() => to(k.base)}>Originally {nice(k.base)}</button>}</span>
      <button type="button" aria-label={`Less: ${k.name}`} disabled={v <= k.min} onClick={() => to(v - jump)}>−</button>
      <input inputMode="decimal" aria-label={k.name} value={text ?? String(v)} onChange={(e) => write(e.target.value.replace(/[^\d.-]/g, '').slice(0, 7))} onBlur={() => setText(null)} />
      <button type="button" aria-label={`More: ${k.name}`} disabled={v >= k.max} onClick={() => to(v + jump)}>+</button></li>
  );
}
/** The owner's own page for the numbers of the game. What is changed here waits until it is saved, and then counts for everybody. */
export function Balance({ groups, at, go, office, said, bad, busy, send }: { groups: Group<string>[]; at: BalanceTab; go: (k: string) => void; office: Office | null; said: string | null; bad: boolean; busy: boolean; send: (body: Record<string, unknown>) => Promise<boolean> }) {
  useStore((s) => s.balance); const [draft, setDraft] = useState<Record<string, number>>({}), [kind, setKind] = useState('driver'), [maker, setMaker] = useState(''), [shelf, setShelf] = useState(SHOPS[0]);
  const val = (k: Knob) => draft[k.key] ?? valueOf(k.key), set = (k: Knob, n: number) => setDraft((d) => { const { [k.key]: _, ...rest } = d; return n === valueOf(k.key) ? rest : { ...rest, [k.key]: n }; });
  const page = at === 'changes' ? null : at, all = page ? KNOBS.filter((k) => k.page === page) : [], shown = all.filter((k) => { if (page === 'shop') return k.part === shelf; if (page !== 'clubs') return true; const m = modelOf(k.part)!; return m.kind === kind && (!maker || m.brand === maker); });
  const parts = [...new Set(shown.map((k) => k.part))], n = Object.keys(draft).length, moved = shown.some((k) => val(k) !== k.base);
  const save = async () => { const values = Object.fromEntries(Object.entries(draft).map(([key, v]) => [key, KNOBS.find((k) => k.key === key)!.base === v ? null : v])); if (await send({ do: 'balance', values })) setDraft({}); };
  const scale = (by: number) => setDraft((d) => { const out = { ...d }; for (const k of shown) { const v = Math.min(k.max, Math.round((val(k) * by) / 5) * 5); if (v === valueOf(k.key)) delete out[k.key]; else out[k.key] = v; } return out; });
  return (
    <Room name="Balance" groups={groups} at={at as string} go={go} title={TITLE[at]} side={page && moved ? <button type="button" className="textlink" onClick={() => shown.forEach((k) => set(k, k.base))}>Back to original</button> : undefined}
      foot={n || said ? <><div className="foot-words">{n > 0 ? <><b>{n} {n === 1 ? 'number' : 'numbers'} changed</b><small className="soft">Not saved yet</small></> : <p className={bad ? 'error' : 'soft'} role="status">{said}</p>}{n > 0 && bad && said && <p className="error" role="alert">{said}</p>}</div>{n > 0 && <div className="row"><button type="button" className="btn" disabled={busy} onClick={() => setDraft({})}>Undo</button><button type="button" className="btn primary" disabled={busy} onClick={() => void save()}>Save for everybody</button></div>}</> : undefined}>
      <div className="office balance">
        {page && <p className="soft">{SAYS[page]}</p>}
        {page === 'clubs' && <div className="sum"><select value={kind} aria-label="Kind of club" onChange={(e) => setKind(e.target.value)}>{KINDS.map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select><select value={maker} aria-label="Maker" onChange={(e) => setMaker(e.target.value)}><option value="">Every maker</option>{makerPages.map((b) => <option key={b.id} value={b.id}>{b.id === OWNER_BRAND.id ? 'Your own set' : b.name}</option>)}</select></div>}
        {page === 'shop' && <div className="sum"><select value={shelf} aria-label="Shelf" onChange={(e) => setShelf(e.target.value)}>{SHOPS.map((s) => <option key={s}>{s}</option>)}</select><button type="button" className="btn" onClick={() => scale(0.9)}>All 10% less</button><button type="button" className="btn" onClick={() => scale(1.1)}>All 10% more</button></div>}
        {parts.map((p) => { const m = page === 'clubs' ? modelOf(p)! : null; return <section key={p}>{page !== 'shop' && <h3>{m ? <>{brandOf(m.brand).name} {m.name}</> : p}</h3>}<ul className="dials">{shown.filter((k) => k.part === p).map((k) => <Row key={k.key} k={k} v={val(k)} set={(v) => set(k, v)} />)}</ul></section>; })}
        {at === 'changes' && (office?.changes.length ? <ul className="log">{office.changes.map((c) => <li key={c.at}><span>{c.what.slice(0, 12).map((w) => <small key={w.key}><b>{knobText(w.key)}</b> from {nice(w.from)} to {nice(w.to)}</small>)}{c.what.length + (c.more ?? 0) > 12 && <small>and {c.what.length + (c.more ?? 0) - 12} more</small>}</span><time>{when(c.at)}</time></li>)}</ul> : <p className="soft">Nothing changed yet. The game is as it was made.</p>)}
      </div>
    </Room>
  );
}
