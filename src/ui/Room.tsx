import { useEffect, useRef, type ReactNode } from 'react';
import { setState } from '../store';
import { useSnug } from './snug';

export interface Group<K extends string> { name: string; kinds: readonly (readonly [K, string])[] }
interface RoomProps<K extends string> { name: string; groups: Group<K>[]; at: K; go: (k: K) => void; title: string; /** Beside the heading. */ side?: ReactNode; /** A row under it that stays as the rest is scrolled. */ bar?: ReactNode; foot?: ReactNode; children: ReactNode; scroll?: React.RefObject<HTMLDivElement | null> }
/** One room of the menu: a list down the side, a heading, what it holds, and what is picked at the foot. The shop, the wardrobe, the bag, the cart and the office are all laid out by it. */
export function Room<K extends string>({ name, groups, at, go, title, side, bar, foot, children, scroll }: RoomProps<K>) {
  const snug = useSnug(), said = groups.some((g) => g.kinds.some(([k, label]) => k === at && label === title));
  useEffect(() => { setState({ footed: snug && !!foot }); return () => setState({ footed: false }); }, [snug, !!foot]);
  return (
    <section className="room-card" aria-label={name}>
      {snug ? <Tabs name={name} groups={groups} at={at} go={go} /> : <nav className="rail" aria-label={name}>{groups.map((g) => { const open = g.kinds.some(([k]) => k === at), one = groups.length === 1, lone = g.kinds.length === 1; return (
        <div key={g.name} className={open ? 'open' : ''}>
          {!one && <button type="button" className="rail-group" aria-expanded={lone ? undefined : open} aria-current={lone && open ? 'page' : undefined} onClick={() => go(g.kinds[0][0])}>{g.name}</button>}
          {(one || (open && !lone)) && g.kinds.map(([k, label]) => <button type="button" key={k} className={one ? 'rail-group' : 'rail-kind'} aria-current={at === k ? 'page' : undefined} onClick={() => go(k)}>{label}</button>)}
        </div>); })}</nav>}
      {snug ? <div className="room-main"><div className="room-body" key={at} ref={scroll}><header><h2 className={said ? 'hide' : ''}>{title}</h2>{side}</header>{bar}{children}</div></div>
        : <div className="room-main"><header><h2>{title}</h2>{side}</header>{bar}<div className="room-body" ref={scroll}>{children}</div></div>}
      {foot && <footer className="room-foot" aria-live="polite">{foot}</footer>}
    </section>
  );
}
/** The same list along the top, where there is no room for it at the side. */
function Tabs<K extends string>({ name, groups, at, go }: Pick<RoomProps<K>, 'name' | 'groups' | 'at' | 'go'>) {
  const ref = useRef<HTMLElement>(null), one = groups.length === 1, now = groups.find((g) => g.kinds.some(([k]) => k === at));
  useEffect(() => { ref.current?.querySelectorAll<HTMLElement>('[aria-current], [aria-expanded=true]').forEach((b) => { const row = b.parentElement!; row.scrollTo({ left: b.offsetLeft - (row.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' }); }); }, [at]);
  const row = (kinds: Group<K>['kinds'], as: string) => <div className={as}>{kinds.map(([k, label]) => <button type="button" key={k} aria-current={at === k ? 'page' : undefined} onClick={() => go(k)}>{label}</button>)}</div>;
  if (one) return <nav className="rail along" aria-label={name} ref={ref}>{row(groups[0].kinds, 'along-main')}</nav>;
  return <nav className="rail along" aria-label={name} ref={ref}>
    <div className="along-main">{groups.map((g) => <button type="button" key={g.name} aria-expanded={g.kinds.length > 1 ? g === now : undefined} aria-current={g === now && g.kinds.length === 1 ? 'page' : undefined} onClick={() => g !== now && go(g.kinds[0][0])}>{g.name}</button>)}</div>
    {now && now.kinds.length > 1 && row(now.kinds, 'along-kinds')}
  </nav>;
}
