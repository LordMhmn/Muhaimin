import type { ReactNode } from 'react';

export interface Group<K extends string> { name: string; kinds: readonly (readonly [K, string])[] }
/** One room of the menu: a list down the side, a heading, what it holds, and what is picked at the foot. The shop, the wardrobe, the bag, the cart and the office are all laid out by it. */
export function Room<K extends string>({ name, groups, at, go, title, side, bar, foot, children, scroll }: { name: string; groups: Group<K>[]; at: K; go: (k: K) => void; title: string; /** Beside the heading. */ side?: ReactNode; /** A row under it that stays as the rest is scrolled. */ bar?: ReactNode; foot?: ReactNode; children: ReactNode; scroll?: React.RefObject<HTMLDivElement | null> }) {
  return (
    <section className="room-card" aria-label={name}>
      <nav className="rail" aria-label={name}>{groups.map((g) => { const open = g.kinds.some(([k]) => k === at), one = groups.length === 1, lone = g.kinds.length === 1; return (
        <div key={g.name} className={open ? 'open' : ''}>
          {!one && <button type="button" className="rail-group" aria-expanded={lone ? undefined : open} aria-current={lone && open ? 'page' : undefined} onClick={() => go(g.kinds[0][0])}>{g.name}</button>}
          {(one || (open && !lone)) && g.kinds.map(([k, label]) => <button type="button" key={k} className={one ? 'rail-group' : 'rail-kind'} aria-current={at === k ? 'page' : undefined} onClick={() => go(k)}>{label}</button>)}
        </div>); })}</nav>
      <div className="room-main"><header><h2>{title}</h2>{side}</header>{bar}<div className="room-body" ref={scroll}>{children}</div></div>
      {foot && <footer className="room-foot" aria-live="polite">{foot}</footer>}
    </section>
  );
}
