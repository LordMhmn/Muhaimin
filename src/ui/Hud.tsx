import { useEffect, useRef, useState } from 'react';
import { CLUBS, getClub } from '../../shared/clubs';
import { CLUB_DISTANCE } from '../../shared/swing';
import type { Game } from '../game/Game';
import { setState, toast, useStore, type ShotCard } from '../store';
import { SettingsSheet } from './SettingsSheet';
import { SwingGuide } from './SwingGuide';
import { Book, Close, Exit, Eye, Gear, Left, Link, People, Rehearse, Right, Scope } from './icons';

export function Hud({ game }: { game: Game }) {
  const [bag, setBag] = useState(false), [settings, setSettings] = useState(false);
  const phase = useStore((s) => s.phase), tool = useStore((s) => s.tool), practice = useStore((s) => s.practice);
  return (
    <div className={`hud phase-${phase} tool-${tool} ${practice ? 'practising' : ''}`}>
      {tool === 'scope' && <Rangefinder game={game} />}
      <SwingGuide game={game} />
      <Roster game={game} />
      <div className="corner">
        <button className="icon" aria-label="Settings" onClick={() => setSettings(true)}><Gear /></button>
        <button className="icon" aria-label="Leave the range" onClick={() => game.leave()}><Exit /></button>
      </div>
      <Tools game={game} />
      <Aim game={game} />
      <FlightReadout game={game} />
      <ClubCard game={game} open={() => setBag(true)} />
      {practice ? <PracticePanel /> : <ShotPanel />}
      <Toast />
      {bag && <Bag game={game} close={() => setBag(false)} />}
      {settings && <SettingsSheet game={game} close={() => setSettings(false)} />}
    </div>
  );
}

function Roster({ game }: { game: Game }) {
  const roster = useStore((s) => s.roster), net = useStore((s) => s.net), room = useStore((s) => s.room), pub = useStore((s) => s.isPublic), watching = useStore((s) => s.watching);
  const [open, setOpen] = useState(() => Math.min(innerWidth, innerHeight) > 440);
  const share = async () => {
    const url = `${location.origin}${location.pathname}?room=${room}`;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'Palmera Driving Range', url });
      else { await navigator.clipboard.writeText(url); toast('Invite link copied'); }
    } catch (e) { if ((e as Error).name !== 'AbortError') toast(`Room code: ${room}`); }
  };
  return (
    <section className="roster panel" aria-label="Players">
      <div className="roster-head">
        <button className="roster-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
          <People /><b>{roster.length}</b>
          <span>{net === 'online' ? (pub ? 'Public range' : 'Private range') : net === 'reconnecting' ? 'Reconnecting…' : 'Solo practice'}</span>
        </button>
        {room && net !== 'solo' && <button className="room" onClick={share} aria-label={`Copy invite link for room ${room}`}>{room}<Link /></button>}
      </div>
      {open && (
        <ul>
          {roster.map((p) => (
            <li key={p.id} className={p.connected ? '' : 'away'}>
              <i style={{ background: p.color }} />
              <span className="name">{p.name}{p.you && <em> (you)</em>}</span>
              <span className="stat">{!p.connected ? 'reconnecting' : p.last ?? (p.shots ? `${p.shots} shot${p.shots > 1 ? 's' : ''}` : `Bay ${p.bay + 1}`)}</span>
              {!p.you && <button className="watch" aria-pressed={watching === p.id} aria-label={`Look at ${p.name}`} onClick={() => game.watch(p.id)}><Eye /></button>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Tools({ game }: { game: Game }) {
  const tool = useStore((s) => s.tool), phase = useStore((s) => s.phase), practice = useStore((s) => s.practice);
  // Keep focus on the page so the keyboard still drives the game.
  const btn = (id: 'book' | 'scope', label: string, key: string, icon: React.ReactNode) => (
    <button className="tool" aria-pressed={tool === id} aria-label={label} title={`${label} (${key})`} onClick={(e) => { game.setTool(id); e.currentTarget.blur(); }}>{tool === id ? <Close /> : icon}<span>{tool === id ? 'Put away' : label}</span></button>
  );
  return (
    <>
      {phase !== 'swinging' && <div className="tools">{btn('book', 'Yardage book', 'Y', <Book />)}{btn('scope', 'Rangefinder', 'R', <Scope />)}
        <button className="tool" aria-pressed={practice} aria-label={practice ? 'Back to the ball' : 'Practice swing'} title="Practice swing (P)" onClick={(e) => { game.setPractice(!practice); e.currentTarget.blur(); }}>{practice ? <Close /> : <Rehearse />}<span>{practice ? 'Back to the ball' : 'Practice swing'}</span></button>
      </div>}
      {tool === 'book' && (
        <div className="pager panel">
          <button className="icon" aria-label="Previous page" onClick={() => game.turnPage(-1)}><Left /></button>
          <button className="icon" aria-label="Next page" onClick={() => game.turnPage(1)}><Right /></button>
        </div>
      )}
    </>
  );
}

const SURFACE = { tee: 'Tee', fairway: 'Fairway', rough: 'Rough', green: 'Green', sand: 'Bunker', water: 'Water', beach: 'Beach', palm: 'Palm' } as const;

/** The view through the eyepiece. Numbers are written straight to the page so the scope never waits for React. */
function Rangefinder({ game }: { game: Game }) {
  const root = useRef<HTMLDivElement>(null), value = useRef<HTMLSpanElement>(null), status = useRef<HTMLParagraphElement>(null), plays = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    game.onRange = (r) => {
      if (!root.current) return;
      root.current.dataset.lock = r?.kind === 'flag' ? '1' : '0';
      value.current!.textContent = r && r.kind !== 'none' ? String(Math.round(r.distance)) : '- - -';
      status.current!.textContent = !r ? 'Measuring' : r.kind === 'flag' ? 'Pin locked' : r.kind === 'none' ? 'Out of range' : SURFACE[r.surface];
      plays.current!.textContent = r && r.kind !== 'none' ? `Plays ${Math.round(r.plays)}` : '';
    };
    return () => { game.onRange = null; };
  }, [game]);
  return (
    <div className="scope" ref={root} data-lock="0">
      <div className="scope-tube" />
      <div className="scope-lens">
        <p className="scope-mode">6× &nbsp; Pin lock</p>
        <svg viewBox="-50 -50 100 100" aria-hidden="true"><circle r="4.500" /><circle className="ring" r="20" /><path d="M0-9v-7M0 9v7M-9 0h-7M9 0h7" /></svg>
        <div className="scope-read" aria-live="polite">
          <div className="scope-value"><i>⚑</i><span ref={value}>- - -</span><small>m</small></div>
          <p ref={status}>Measuring</p><p ref={plays} className="scope-plays" />
        </div>
      </div>
      <p className="scope-help">Drag to look around. Tap for the next flag.</p>
    </div>
  );
}

function Aim({ game }: { game: Game }) {
  const aim = useStore((s) => s.aim);
  const hold = useRef(0);
  const nudge = (d: number) => {
    const step = () => game.setAim(Math.round((aimNow() + d) * 2) / 2);
    step(); clearInterval(hold.current);
    let n = 0; hold.current = window.setInterval(() => { if (++n > 4) step(); }, 70);
  };
  const aimNow = () => game.aim;
  const stop = () => clearInterval(hold.current);
  useEffect(() => stop, []);
  const btn = (d: number, label: string, icon: React.ReactNode) => (
    <button className="icon" aria-label={label} onPointerDown={(e) => { e.preventDefault(); nudge(d); }} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); game.setAim(aimNow() + d); } }}>{icon}</button>
  );
  return (
    <div className="aim panel">
      {btn(-0.5, 'Aim left', <Left />)}
      <button className="aim-value" onClick={() => game.setAim(0)} aria-label="Aim straight">{Math.abs(aim) < 0.05 ? 'Straight' : `${Math.abs(aim).toFixed(1)}° ${aim < 0 ? 'left' : 'right'}`}</button>
      {btn(0.5, 'Aim right', <Right />)}
    </div>
  );
}

function ClubCard({ game, open }: { game: Game; open: () => void }) {
  const id = useStore((s) => s.club), c = getClub(id);
  return (
    <section className="club panel" aria-label="Selected club">
      <button className="icon" aria-label="Longer club" onClick={() => game.cycleClub(-1)}><Left /></button>
      <button className="club-main" onClick={open} aria-label={`${c.name}. Open bag`}>
        <span className="club-name">{c.name}</span>
        <span className="club-dist">{Math.round(CLUB_DISTANCE[id])}<small> m full swing</small></span>
      </button>
      <button className="icon" aria-label="Shorter club" onClick={() => game.cycleClub(1)}><Right /></button>
    </section>
  );
}

function Bag({ game, close }: { game: Game; close: () => void }) {
  const selected = useStore((s) => s.club);
  const ref = useDialog(close);
  return (
    <div className="scrim" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="bag panel" role="dialog" aria-label="Golf bag" ref={ref} tabIndex={-1}>
        <h2>Your bag</h2>
        <ul>
          {CLUBS.map((c) => (
            <li key={c.id}>
              <button aria-pressed={c.id === selected} onClick={() => { game.setClub(c.id); close(); }}>
                <b>{c.short}</b>
                <span><strong>{c.name}</strong><small>{c.trait}</small></span>
                <em>{Math.round(CLUB_DISTANCE[c.id])}<small> m</small></em>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function useDialog(close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close();
    addEventListener('keydown', key);
    return () => { removeEventListener('keydown', key); before?.focus?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return ref;
}

const side = (m: number) => (Math.abs(m) < 1 ? 'on line' : `${Math.abs(m).toFixed(0)} m ${m < 0 ? 'left' : 'right'}`);

/** Live distance while the ball travels, then the verdict. */
function FlightReadout({ game }: { game: Game }) {
  const phase = useStore((s) => s.phase), shot = useStore((s) => s.current);
  const live = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    game.onLive = (m) => { if (live.current && m !== null) live.current.textContent = String(m); };
    return () => { game.onLive = null; };
  }, [game]);
  if (!shot || (phase !== 'flight' && phase !== 'result')) return null;
  const done = phase === 'result' && shot.total !== null;
  return (
    <div className={`readout ${done ? 'done' : ''}`} aria-live="polite">
      {done && <span className={`grade g-${shot.grade.toLowerCase()}`}>{shot.grade}</span>}
      <div className="metres">{done ? shot.total!.toFixed(1) : <span ref={live}>0</span>}<small>m</small></div>
      {done ? <p>{shot.note ?? `${getClub(shot.club).name}, ${side(shot.offline!)}`}</p> : <p className="skip">Tap or press space for the next ball</p>}
    </div>
  );
}

/** The result of a practice swing: its size, what it would do, and the line the club took. */
function PracticePanel() {
  const r = useStore((s) => s.rehearsal), hand = useStore((s) => s.profile.hand);
  if (!r) return null;
  const pt = (t: [number, number][]) => t.map(([x, y]) => `${(x * 100).toFixed(1)},${(y * 100).toFixed(1)}`).join(' ');
  let top = 0; r.trace.forEach(([x], i) => { if (Math.abs(x) >= Math.abs(r.trace[top][0])) top = i; });
  const bent = Math.abs(r.bend) > 6 ? ', bending' : '';
  return (
    <section className="practice panel" aria-label="Practice swing" aria-live="polite">
      <div className="practice-head"><b>{Math.round(r.power * 100)}%</b><span>about <strong>{Math.round(r.metres)} m</strong><small>{getClub(r.club).name}</small></span><em className={`g-${r.grade.toLowerCase()}`}>{r.grade}</em></div>
      <svg viewBox={hand === 'right' ? '-16 -20 132 40' : '-116 -20 132 40'} aria-hidden="true">
        <line className="p-ideal" x1={hand === 'right' ? 112 : -112} x2={hand === 'right' ? -12 : 12} y1="0" y2="0" />
        <polyline className="p-back" points={pt(r.trace.slice(0, top + 1))} /><polyline className="p-fwd" points={pt(r.trace.slice(top))} />
        <circle r="3.400" className="p-ball" />
      </svg>
      <dl>
        <div><dt>Path</dt><dd>{Math.abs(r.path) < 2 ? `Level${bent}` : `${Math.abs(r.path).toFixed(0)}° ${r.path > 0 ? 'outward' : 'inward'}${bent}`}</dd></div>
        <div><dt>Tempo</dt><dd>{r.tempo}</dd></div>
        <div><dt>Would finish</dt><dd>{side(r.offline)}</dd></div>
      </dl>
    </section>
  );
}

function ShotPanel() {
  const history = useStore((s) => s.history), shots = useStore((s) => s.shots), best = useStore((s) => s.best);
  const [open, setOpen] = useState(false);
  const s: ShotCard | undefined = history[0], prev = history[1];
  return (
    <section className={`shot panel ${open ? 'open' : ''}`} aria-label="Last shot">
      <button className="shot-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>{s ? getClub(s.club).name : 'No shots yet'}</span>
        {s && <b>{s.total!.toFixed(1)}<small> m</small></b>}
        {s && <em className={`g-${s.grade.toLowerCase()}`}>{s.grade}</em>}
      </button>
      {s && (
        <dl>
          <div><dt>Ball speed</dt><dd>{s.ballSpeedKmh.toFixed(0)} km/h</dd></div>
          <div><dt>Power</dt><dd>{Math.round(s.power * 100)}%</dd></div>
          <div><dt>Carry</dt><dd>{s.carry!.toFixed(1)} m</dd></div>
          <div><dt>Height</dt><dd>{s.apex!.toFixed(1)} m</dd></div>
          <div><dt>Launch</dt><dd>{s.launchDeg.toFixed(1)}°</dd></div>
          <div><dt>Finish</dt><dd>{side(s.offline!)}</dd></div>
          <div><dt>Tempo</dt><dd>{s.tempo}</dd></div>
          <div><dt>Line</dt><dd>{s.line}</dd></div>
        </dl>
      )}
      <footer>
        {prev && <span>Before that <b>{getClub(prev.club).short} {prev.total!.toFixed(0)} m</b></span>}
        <span>Shots <b>{shots}</b></span>
        {best > 0 && <span>Longest <b>{best.toFixed(0)} m</b></span>}
      </footer>
    </section>
  );
}

function Toast() {
  const t = useStore((s) => s.toast);
  useEffect(() => {
    if (!t) return;
    const id = setTimeout(() => setState((s) => (s.toast?.id === t.id ? { toast: null } : {})), 3200);
    return () => clearTimeout(id);
  }, [t]);
  return <div className="toast" role="status">{t && <span key={t.id}>{t.text}</span>}</div>;
}
