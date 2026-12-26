import { useEffect, useRef, useState } from 'react';
import { CLUBS, getClub } from '../../shared/clubs';
import { CLUB_DISTANCE } from '../../shared/swing';
import type { Game } from '../game/Game';
import { isTurned, setState, toast, useStore, type ShotCard } from '../store';
import { SettingsSheet } from './SettingsSheet';
import { SwingGuide } from './SwingGuide';
import { Ball, Book, Close, Exit, Eye, Gear, Jump, Left, Link, People, Person, Rehearse, Right, Scope, Step, Target } from './icons';

export function Hud({ game }: { game: Game }) {
  const [bag, setBag] = useState(false), [settings, setSettings] = useState(false);
  const phase = useStore((s) => s.phase), tool = useStore((s) => s.tool), practice = useStore((s) => s.practice);
  const mode = useStore((s) => s.mode), aiming = useStore((s) => s.aiming), [touch] = useState(() => matchMedia('(pointer: coarse)').matches);
  return (
    <div className={`hud mode-${mode} ${aiming ? 'aiming' : ''} ${touch ? 'touch' : ''} phase-${phase} tool-${tool} ${practice ? 'practising' : ''}`}
      // After a click or tap the page keeps the keyboard, so Space never presses the last button again.
      onClick={(e) => { if (e.detail > 0) { const b = document.activeElement; if (b instanceof HTMLButtonElement && !b.closest('[role=dialog]')) b.blur(); } }}>
      {tool === 'scope' && <Rangefinder game={game} />}
      <SwingGuide game={game} />
      <Roster game={game} />
      <div className="corner">
        <button className="icon" aria-label="Settings" onClick={() => setSettings(true)}><Gear /></button>
        <button className="icon" aria-label="Leave the range" onClick={() => game.leave()}><Exit /></button>
      </div>
      <Tools game={game} />
      {mode === 'ball' && tool === 'none' && <Aim game={game} />}
      <Actions game={game} touch={touch} />
      {touch && mode === 'walk' && tool === 'none' && <Pad game={game} />}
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
  const tool = useStore((s) => s.tool), phase = useStore((s) => s.phase), third = useStore((s) => s.settings.third);
  const btn = (id: 'book' | 'scope', label: string, key: string, icon: React.ReactNode) => (
    <button className="tool" aria-pressed={tool === id} aria-label={label} title={`${label} (${key})`} onClick={() => game.setTool(id)}>{tool === id ? <Close /> : icon}<span>{tool === id ? 'Put away' : label}</span></button>
  );
  return (
    <>
      {phase !== 'swinging' && <div className="tools">{btn('book', 'Yardage book', 'Y', <Book />)}{btn('scope', 'Rangefinder', 'R', <Scope />)}
        <button className="tool" aria-pressed={third} aria-label={third ? 'First person view' : 'Third person view'} title="First or third person (V)" onClick={() => game.toggleView()}><Person /><span>{third ? 'Third person' : 'First person'}</span></button>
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

/** What the player can do right now, with its key. */
function Actions({ game, touch }: { game: Game; touch: boolean }) {
  const mode = useStore((s) => s.mode), tool = useStore((s) => s.tool), phase = useStore((s) => s.phase), practice = useStore((s) => s.practice), aiming = useStore((s) => s.aiming), problem = useStore((s) => s.placeProblem), plan = useStore((s) => s.plan), club = useStore((s) => s.club);
  const last = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => () => game.setAimHeld(false), [game]);
  if (tool !== 'none') return null;
  const key = (k: string) => !touch && <kbd>{k}</kbd>;
  // On a phone the same thumb that holds the button moves the target.
  const at = (e: React.PointerEvent) => (isTurned() ? { x: e.clientY, y: -e.clientX } : { x: e.clientX, y: e.clientY });
  const release = () => { if (last.current) { last.current = null; game.setAimHeld(false); } };
  if (mode === 'walk') return (
    <div className="actions">
      <button className={`act main ${problem ? 'bad' : ''}`} aria-label="Put a ball down" onClick={() => game.placeHere()}><Ball />{problem ?? 'Put a ball down'}{key('E')}</button>
    </div>
  );
  return (
    <>
      {aiming && plan && <div className="plan" aria-live="off"><b>{Math.round(plan.metres)}<small> m</small></b><span>{club === 'PT' ? 'Rolls' : 'Lands'} here with a {Math.round(plan.size * 100)}% swing</span><small>Left and right turns the shot. Up and down changes the swing.</small></div>}
      <div className="actions">
        {phase === 'address'
          ? <>
            <button className="act main hold" aria-label="Hold to aim" aria-pressed={aiming}
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); last.current = at(e); game.setAimHeld(true); }}
              onPointerMove={(e) => { const p = at(e), l = last.current; if (!l) return; last.current = p; game.aimBy((p.x - l.x) * (touch ? 2 : 1), (p.y - l.y) * (touch ? 2 : 1)); }}
              onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release} onContextMenu={(e) => e.preventDefault()}><Target />{aiming ? 'Drag to aim' : 'Hold to aim'}{key('Space')}</button>
            <button className="act" aria-pressed={practice} aria-label={practice ? 'Back to the ball' : 'Practice swing'} onClick={() => game.setPractice(!practice)}><Rehearse />{practice ? 'Back to the ball' : 'Practice'}{key('P')}</button>
          </>
          : <button className="act main" onClick={() => game.nextBall()}><Ball />Next ball{key('N')}</button>}
        <button className="act" aria-label="Step away" onClick={() => game.stepAway()}><Step />Step away{key('E')}</button>
      </div>
    </>
  );
}

/** Thumb stick and jump for touch screens. Push the stick to its edge to run. */
function Pad({ game }: { game: Game }) {
  const base = useRef<HTMLDivElement>(null), knob = useRef<HTMLElement>(null), id = useRef<number | null>(null);
  useEffect(() => () => game.setStick(0, 0), [game]);
  const move = (e: React.PointerEvent) => {
    if (e.pointerId !== id.current) return;
    const b = base.current!.getBoundingClientRect(), half = b.width / 2, px = e.clientX - b.left - half, py = e.clientY - b.top - b.height / 2;
    let x = (isTurned() ? py : px) / (half * 0.72), y = (isTurned() ? -px : py) / (half * 0.72);
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    knob.current!.style.transform = `translate(${x * half * 0.6}px, ${y * half * 0.6}px)`;
    if (l < 0.12) x = y = 0;
    game.setStick(x, y);
  };
  const stop = (e: React.PointerEvent) => { if (e.pointerId !== id.current) return; id.current = null; knob.current!.style.transform = ''; game.setStick(0, 0); };
  return (
    <>
      <div className="stick" ref={base} role="application" aria-label="Walk" onPointerDown={(e) => { if (id.current !== null) return; id.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); move(e); }} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}><i ref={knob} /></div>
      <button className="jump" aria-label="Jump" onPointerDown={() => game.pressJump()} onClick={(e) => { if (e.detail === 0) game.pressJump(); }}><Jump /></button>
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
      {done ? <p>{shot.note ?? `${getClub(shot.club).name}, ${side(shot.offline!)}`}</p> : <p className="skip">Click or tap for the next ball</p>}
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
