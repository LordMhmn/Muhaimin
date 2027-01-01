import { TRICKS, trickOf } from '../../shared/trick';
import { useCallback, useEffect, useRef, useState } from 'react';
import { brandOf, carried, modelOf } from '../../shared/gear';
import { CLUBS, getClub } from '../../shared/clubs';
import { CARDS, cardOf, isEighteen, ROUTES } from '../../shared/course';
import { parText, played, strokesTotal, toPar } from '../../shared/round';
import { BALL_RADIUS, simulateShot } from '../../shared/physics';
import { LEVEL_GREEN, LIE_LOSS, LOFT_MAX, LOFT_MIN, carryAt, distanceOf, flightAt, launchAngle, measured } from '../../shared/swing';
import { EMOTE_NAMES, type Game } from '../game/Game';
import type { CamState } from '../game/BallCam';
import { getState, isTurned, setState, toast, useStore, type ShotCard } from '../store';
import { EMOTES, wrapAim, type Emote } from '../../shared/protocol';
import { indexText } from '../../shared/handicap';
import { PLAYERS_MAX, matchScore, mustWait } from '../../shared/game';
import { botPerson } from '../../shared/bot';
import { Keep } from './Golfers';
import { openProfile } from './Profile';
import { MusicSheet, Tube } from './Music';
import { Scorecard } from './Scorecard';
import { SettingsSheet } from './SettingsSheet';
import { SwingGuide } from './SwingGuide';
import { Ball, Bars, Book, Card, Cart, Chair, Check, Cheer, Clap, Close, Crash, Sad, Smile, Minus, Plus, Save, Curve, Exit, Eye, Flag, Gear, Hurry, Leap, Goal, Left, Link, Loft, Note, People, Person, Rehearse, Right, Scope, Step, Target, MapIcon, Quad, Camera } from './icons';
import { far, farText, farUnit, inYards, inchText, near, nearText, nearUnit, riseText, speedText } from '../units';
import { EarnedCard, GoalSheet } from './Goals';
import { TourBoard } from './Tours';
import { useSnug } from './snug';
import { useUndo } from './undo';
import { CourseMap } from './CourseMap';
import { shortOrPast } from '../game/AimGuide';

const SOLO = import.meta.env.VITE_SOLO === '1';
/** An angle in whole degrees, or to the tenth where a club's own is not a whole one. */
export const degrees = (d: number) => `${Math.abs(d - Math.round(d)) < 0.05 ? Math.round(d) : d.toFixed(1)}°`;
/** What a golfer calls a shot hit that much lower or higher than the club is made for. */
const loftWord = (k: number) => (k < 0.62 ? 'a stinger' : k < 0.97 ? 'kept low' : k <= 1.03 ? '' : k < 1.38 ? 'hit high' : 'a flop');
export function Hud({ game }: { game: Game }) {
  useStore((s) => s.settings.units); // everything below shows distances, so all of it is drawn again when they change
  const online = useStore((s) => (s.net !== 'solo' && !s.privately) || s.roster.length > 1); // alone on the course the tracker already says it all
  const tour = useStore((s) => s.tour !== null), spectating = useStore((s) => s.spectating), [goals, setGoals] = useState(false), [quitting, setQuitting] = useState(false);
  // A tournament round that is left in the middle is lost, so the browser asks as well before the page goes.
  const atStake = useStore((s) => !!s.tour?.strict && !s.tour.done && !s.tour.out && !s.round?.done);
  useEffect(() => { if (!atStake) return; const stop = (e: BeforeUnloadEvent) => { e.preventDefault(); }; addEventListener('beforeunload', stop); return () => removeEventListener('beforeunload', stop); }, [atStake]);
  const [bag, setBag] = useState(false), [settings, setSettings] = useState(false), [card, setCard] = useState(false), [music, setMusic] = useState(false);
  const [map, setMap] = useState(false); useEffect(() => { game.onMap = () => setMap((o) => !o); return () => { game.onMap = null; }; }, [game]);
  useEffect(() => { game.onMusic = () => setMusic(true); return () => { game.onMusic = null; }; }, [game]);
  const course = useStore((s) => s.round !== null), done = useStore((s) => s.round?.done ?? false), seat = useStore((s) => s.seat), over = useStore((s) => s.phase === 'address');
  useEffect(() => { game.onCard = () => setCard((o) => !o); return () => { game.onCard = null; }; }, [game]);
  // The card comes out by itself when the last putt has dropped.
  useEffect(() => { if (done && over) setCard(true); }, [done, over]);
  useEffect(() => { game.carding = card && (course || spectating); return () => { game.carding = false; }; }, [game, card, course, spectating]);
  const phase = useStore((s) => s.phase), tool = useStore((s) => s.tool), practice = useStore((s) => s.practice);
  const snug = useSnug(), mode = useStore((s) => s.mode), aiming = useStore((s) => s.aiming), [touch] = useState(() => matchMedia('(pointer: coarse)').matches);
  return (
    <div className={`hud mode-${mode} ${aiming ? 'aiming' : ''} ${touch ? 'touch' : ''} phase-${phase} tool-${tool} ${course ? 'on-course' : ''} ${seat ? 'riding' : ''} ${practice ? 'practising' : ''}`}
      // After a click or tap the page keeps the keyboard, so Space never presses the last button again.
      onClick={(e) => { if (e.detail > 0) { const b = document.activeElement; if (b instanceof HTMLButtonElement && !b.closest('[role=dialog]')) b.blur(); } }}>
      {tool === 'scope' && <Rangefinder game={game} />}
      <SwingGuide game={game} />
      {tour ? <TourBoard /> : (!course || online) && <Roster game={game} />}
      <div className="corner">
        <Signal />
        {snug ? <More game={game} card={course || spectating ? () => setCard(true) : null} goals={() => setGoals(true)} settings={() => setSettings(true)} leave={() => setQuitting(true)} /> : <div className="plate">
          {!SOLO && <button className="icon" aria-label="Goals of the day" title="Goals of the day" onClick={() => setGoals(true)}><Goal /></button>}
          <button className="icon" aria-label="Settings" title="Settings" onClick={() => setSettings(true)}><Gear /></button>
          <button className="icon" aria-label="Leave the game" title="Leave the game" onClick={() => setQuitting(true)}><Exit /></button>
        </div>}
      </div>
      <Tools game={game} />
      {course && <Tracker open={() => setCard(true)} />}
      {course && tool !== 'book' && <HoleBanner />}
      <TurnSign />
      {mode === 'ball' && tool === 'none' && <Aim game={game} />}
      <Sight />
      <DroneDesk game={game} touch={touch} />
      <Actions game={game} touch={touch} music={() => setMusic(true)} />
      {touch && (tool === 'drone' || (mode === 'walk' && tool === 'none')) && <Pad game={game} air={tool === 'drone'} />}
      <FlightReadout game={game} />
      <Finished />
      <BallCamWindow game={game} touch={touch} />
      {!spectating && <><ClubCard game={game} open={() => setBag(true)} />{practice ? <PracticePanel /> : <ShotPanel />}</>}
      {spectating && <Gallery game={game} touch={touch} card={() => setCard(true)} />}
      <Toast />
      {!card && <UndoPickUp game={game} touch={touch} />}
      <Lost />
      {bag && <Bag game={game} close={() => setBag(false)} />}
      {card && (course || spectating) && <Scorecard game={game} close={() => setCard(false)} />}
      <Tube game={game} />
      {music && <MusicSheet game={game} close={() => setMusic(false)} />}
      {map && <CourseMap game={game} close={() => setMap(false)} />}
      {goals && <GoalSheet game={game} close={() => setGoals(false)} />}
      {quitting && <QuitSheet game={game} strict={atStake} close={() => setQuitting(false)} />}
      <EarnedCard />
      {settings && <SettingsSheet game={game} close={() => setSettings(false)} />}
    </div>
  );
}

/** Everything that is not needed for the next shot, behind one button where the screen is small. */
function More({ game, card, goals, settings, leave }: { game: Game; card: (() => void) | null; goals: () => void; settings: () => void; leave: () => void }) {
  const [open, setOpen] = useState(false), third = useStore((s) => s.settings.third), box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!open) return; const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }, key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); }; addEventListener('pointerdown', away, true); addEventListener('keydown', key); return () => { removeEventListener('pointerdown', away, true); removeEventListener('keydown', key); }; }, [open]);
  const row = (name: string, Icon: () => React.ReactNode, go: () => void, says = name) => <button aria-label={name} onClick={() => { setOpen(false); go(); }}><Icon /><span>{says}</span></button>;
  return <div className="more" ref={box}><button className="icon plate" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <Close /> : <Bars />}</button>
    {open && <div className="more-list panel">{card && row('Scorecard', Card, card)}{game.chart && row('Course map', MapIcon, () => game.onMap?.())}{row(third ? 'First person view' : 'Third person view', Person, () => game.toggleView())}{!SOLO && row('Goals of the day', Goal, goals)}{row('Settings', Gear, settings)}{row('Leave the game', Exit, leave, 'Leave')}</div>}</div>;
}
/** Here to watch: catch up with the golfers, or take a place if one is free. */
function Gallery({ game, touch, card }: { game: Game; touch: boolean; card: () => void }) {
  const { hole, first, later } = useTheirHole(), tour = useStore((s) => s.tour !== null);
  const free = useStore((s) => s.roster.filter((p) => p.round).length < PLAYERS_MAX), seat = useStore((s) => s.seat), ahead = useStore((s) => s.roster.some((p) => p.round && !p.round.done));
  const over = useStore((s) => s.roster.some((p) => p.round) && s.roster.every((p) => !p.round || (p.bot && p.round.done)));
  if (over) return <div className="group-wait gallery"><Flag /><span>The round is over</span><button className="btn" onClick={card}>Scorecard{!touch && <kbd>T</kbd>}</button><button className="btn primary" onClick={() => game.playAgain()}>Watch them again</button></div>;
  return <div className="group-wait gallery"><Eye /><span>You are watching</span>{ahead && <button className="btn" onClick={card}>Scorecard{!touch && <kbd>T</kbd>}</button>}{ahead && !seat && <button className="btn" onClick={() => game.goToBall()}>Go to the golfers{!touch && <kbd>G</kbd>}</button>}{free && !tour && <>{later && <button className="btn" onClick={() => game.enter(true)}>Start at hole {CARDS[first].n}</button>}<button className="btn primary" onClick={() => game.enter()}>{hole > first ? `Play from hole ${CARDS[hole].n}` : 'Play too'}</button></>}</div>;
}
/** The hole the others are playing: the group's, or the one furthest back. */
function useTheirHole(): { hole: number; first: number; /** Whether it is allowed to begin at the first instead. */ later: boolean } {
  const g = useStore((s) => s.game), route = useStore((s) => s.route), roster = useStore((s) => s.roster), first = ROUTES[g?.route ?? route].first, on = roster.filter((p) => !p.you && p.round && !p.round.done).map((p) => p.round!.hole), hole = g?.together ? g.hole : on.length ? Math.min(...on) : first;
  return { hole, first, later: hole > first && !g?.together };
}
/** Whose turn it is, for everybody to see, when a group plays in turn. */
function TurnSign() {
  const g = useStore((s) => s.game), id = useStore((s) => s.myId), roster = useStore((s) => s.roster), third = useStore((s) => s.tool !== 'none'), flying = useStore((s) => s.phase === 'flight');
  if (!g || g.order !== 'turns' || roster.filter((p) => p.round).length < 2 || third || flying) return null;
  const on = roster.filter((p) => p.round && !p.round.done), who = roster.find((p) => (p.you ? id : p.id) === g.turn), mine = !!who?.you; if (!who || !on.length) return g.moving && on.length ? <div className="turn-sign soft" role="status"><span>Ball in play</span></div> : null;
  return <div className={`turn-sign ${mine ? 'mine' : ''}`} role="status"><i style={{ background: who.color }} /><b>{mine ? 'Your turn' : `${who.name}’s turn`}</b>{who.round && <span>{who.round.strokes ? `Shot ${who.round.strokes + 1}` : 'Tee shot'}</span>}</div>;
}
const clockText = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
/** The owner's drone: its controls while it is flown, and a small window while it hangs there by itself. */
function DroneDesk({ game, touch }: { game: Game; touch: boolean }) {
  const d = useStore((s) => s.drone), flying = useStore((s) => s.tool === 'drone'), busy = useStore((s) => s.tool !== 'none' && s.tool !== 'drone'), mount = useCallback((c: HTMLCanvasElement | null) => game.setDroneCanvas(c), [game]); if (!d || busy) return null;
  const key = (k: string) => !touch && flying && <kbd>{k}</kbd>, rec = <button className={`act ${d.rec === null ? '' : 'rec'}`} disabled={d.saving} onClick={() => void game.record()}><i className="dot" />{d.saving ? 'Saving' : d.rec === null ? 'Record' : `Stop ${clockText(d.rec)}`}{key('R')}</button>, snap = <button className="act" onClick={() => void game.photo()}><Camera />Photo{key('F')}</button>;
  if (!flying) return <section className="drone-dock panel" aria-label="Drone">{d.rec !== null && <canvas ref={mount} />}<p><i className={d.rec === null ? '' : 'on'} />{d.rec === null ? 'Drone hovering' : `Recording ${clockText(d.rec)}`}</p><div className="row">{rec}{snap}<button className="act" onClick={() => game.setTool('drone')}><Quad />Fly{!touch && <kbd>I</kbd>}</button><button className="icon" aria-label="Call the drone back" title="Call the drone back" onClick={() => game.recallDrone()}><Close /></button></div></section>;
  return <>
    <div className="drone-frame" aria-hidden="true"><i /><i /><i /><i /></div>
    {d.rec !== null && <div className="drone-rec" role="status"><i />{clockText(d.rec)}</div>}
    <div className="actions drone-actions">{rec}{snap}<button className="act" aria-pressed={d.track} onClick={() => game.trackMe()}><Target />{d.track ? 'Following you' : 'Follow me'}{key('T')}</button><button className="act main" onClick={() => game.setTool('none')}><Check />Leave it here{key('I')}</button><button className="act" onClick={() => game.recallDrone()}><Close />Call it back{key('X')}</button></div>
    {!touch && <p className="drone-keys"><kbd>W A S D</kbd> move <kbd>E</kbd><kbd>Q</kbd> up and down <kbd>Shift</kbd> faster <kbd>Wheel</kbd> zoom</p>}
  </>;
}
/** Why the player has to wait for the others, if they do. */
function useHold(): string | null {
  const g = useStore((s) => s.game), id = useStore((s) => s.myId), round = useStore((s) => s.round), roster = useStore((s) => s.roster);
  return mustWait(g, id, round, (who) => roster.find((p) => p.id === who)?.name ?? 'someone else');
}
function useMatch() { const g = useStore((s) => s.game), id = useStore((s) => s.myId), side = g?.sides?.[id]; return g?.sides && side !== undefined ? { ...matchScore(g.won, side, cardOf(g.route).holes.length), side, sides: g.sides } : null; }
function Roster({ game }: { game: Game }) {
  const g = useStore((s) => s.game), myId = useStore((s) => s.myId), match = useMatch(), me = useStore((s) => s.account);
  const roster = useStore((s) => s.roster), net = useStore((s) => s.net), room = useStore((s) => s.room), pub = useStore((s) => s.isPublic), watching = useStore((s) => s.watching), privately = useStore((s) => s.privately);
  const [open, setOpen] = useState(() => Math.min(innerWidth, innerHeight) > 440);
  const share = async () => {
    const url = `${location.origin}${location.pathname}?room=${room}`;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'Concede', url });
      else { await navigator.clipboard.writeText(url); toast('Invite link copied'); }
    } catch (e) { if ((e as Error).name !== 'AbortError') toast(`Room code: ${room}`); }
  };
  return (
    <section className="roster panel" aria-label="Players">
      <div className="roster-head">
        <button className="roster-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
          <People /><b>{roster.filter((p) => !p.watcher).length}</b>
          <span className={match || g?.format === 'scramble' ? 'keep-on' : ''}>{match ? match.text : g?.format === 'scramble' ? 'Scramble' : net === 'online' ? (privately ? (roster.length > 1 ? 'Your group' : 'Playing alone') : pub ? 'Public game' : 'Private game') : net === 'reconnecting' ? 'Reconnecting…' : 'Playing solo'}</span>
        </button>
        {room && net !== 'solo' && !privately && <button className="room" onClick={share} aria-label={`Copy invite link for room ${room}`}>{room}<Link /></button>}
      </div>
      {open && (
        <ul>
          {roster.map((p) => (
            <li key={p.id} className={`${p.connected ? '' : 'away'} ${g?.turn && g.turn === (p.you ? myId : p.id) ? 'turn' : ''}`}>
              <i style={{ background: p.color }} />
              <span className="name"><button className="name-link" title={`Profile of ${p.name}`} onClick={() => openProfile(p.you ? (me ? { username: me.username } : { guest: p.name }) : p.seed !== null ? { seed: p.seed } : p.card ? { card: p.card } : { guest: p.name })}>{p.name}</button>{p.you && <em> (you)</em>}{p.bot && p.handicap !== null && <em> {indexText(p.handicap)}</em>}{match && !p.you && match.sides[p.id] === match.side && <em> partner</em>}</span>
              <span className="stat">{!p.connected ? 'reconnecting' : p.watcher ? 'Watching' : p.round ? (p.round.done ? `Done, ${strokesTotal(p.round)}` : `Hole ${CARDS[p.round.hole].n}, shot ${p.round.strokes + 1}${played(p.round) ? `, ${parText(toPar(p.round))}` : ''}`) : p.last ?? (p.shots ? `${p.shots} shot${p.shots > 1 ? 's' : ''}` : `Bay ${p.bay + 1}`)}</span>
              {p.seed !== null && <Keep seed={p.seed} name={botPerson(p.seed).name} />}
              {!p.you && <button className="watch" aria-pressed={watching === p.id} aria-label={`Look at ${p.name}`} onClick={() => game.watch(p.id)}><Eye /></button>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const FACES: Record<Emote, () => React.ReactNode> = { clap: Clap, cheer: Cheer, sad: Sad, crash: Crash };
/** Clap, cheer, sulk or lose it: a small row that opens from one button. */
function Emotes({ game }: { game: Game }) {
  const open = useStore((s) => s.emoting), setOpen = (emoting: boolean) => setState({ emoting }), seat = useStore((s) => s.seat), [touch] = useState(() => matchMedia('(pointer: coarse)').matches); useEffect(() => () => setState({ emoting: false }), []); if (seat) return null;
  return (
    <div className="emotes">
      {open && <div className="emote-row panel" role="group" aria-label="Emotes">{EMOTES.map((e, i) => { const Icon = FACES[e]; return <button key={e} aria-label={EMOTE_NAMES[e]} onClick={() => { game.emote(e); setOpen(false); }}><Icon /><span>{EMOTE_NAMES[e]}</span>{!touch && <kbd>{i + 1}</kbd>}</button>; })}</div>}
      <button className="tool" aria-expanded={open} aria-label="Emotes" title="Emotes (H)" onClick={() => setOpen(!open)}>{open ? <Close /> : <Smile />}<span>Emotes{!touch && <kbd>H</kbd>}</span></button>
    </div>
  );
}
function Tools({ game }: { game: Game }) {
  const snug = useSnug(), tool = useStore((s) => s.tool), phase = useStore((s) => s.phase), third = useStore((s) => s.settings.third), [touch] = useState(() => matchMedia('(pointer: coarse)').matches);
  const btn = (id: 'book' | 'scope', label: string, key: string, icon: React.ReactNode) => (
    <button className="tool" aria-pressed={tool === id} aria-label={label} title={`${label} (${key})`} onClick={() => game.setTool(id)}>{tool === id ? <Close /> : icon}<span>{tool === id ? 'Put away' : label}{!touch && <kbd>{key}</kbd>}</span></button>
  );
  return (
    <>
      {phase !== 'swinging' && tool !== 'drone' && <div className="tools">{game.pilot && tool === 'none' && <button className="tool" aria-label="Drone" title="Drone (I)" onClick={() => game.setTool('drone')}><Quad /><span>Drone{!touch && <kbd>I</kbd>}</span></button>}{btn('book', 'Yardage book', 'Y', <Book />)}{btn('scope', 'Rangefinder', 'R', <Scope />)}
        {!snug && <button className="tool" aria-pressed={third} aria-label={third ? 'First person view' : 'Third person view'} title="First or third person (V)" onClick={() => game.toggleView()}><Person /><span>{third ? 'Third person' : 'First person'}{!touch && <kbd>V</kbd>}</span></button>}
        {!snug && tool === 'none' && game.chart && <button className="tool" aria-label="Course map" title="Course map (O)" onClick={() => game.onMap?.()}><MapIcon /><span>Course map{!touch && <kbd>O</kbd>}</span></button>}
        {tool === 'none' && <Emotes game={game} />}
      </div>}
      {tool === 'book' && (
        <div className="pager panel">
          <BookNote game={game} />
          <button className="icon" aria-label="Previous page" onClick={() => game.turnPage(-1)}><Left /></button>
          <button className="icon" aria-label="Next page" onClick={() => game.turnPage(1)}><Right /></button>
          <button className="icon" aria-label="Look closer" onClick={() => game.zoomBook(1.6)}><Plus /></button>
          <button className="icon" aria-label="Look from further off" onClick={() => game.zoomBook(1 / 1.6)}><Minus /></button>
        </div>
      )}
    </>
  );
}

const ON: Record<string, string> = { flag: 'the flag', tee: 'the tee', fairway: 'the fairway', rough: 'the rough', green: 'the green', sand: 'the bunker', water: 'the water', beach: 'the beach', path: 'the cart path', jungle: 'the trees' };
/** The shot to the spot tapped in the yardage book. */
function BookNote({ game }: { game: Game }) {
  const n = useStore((s) => s.note), page = useStore((s) => s.tool === 'book');
  if (!page) return null;
  if (!n) return <p className="book-tip">{matchMedia('(pointer: coarse)').matches ? 'Tap a map to see how far it is. Pinch to look closer' : 'Click a map to see how far it is'}</p>;
  const putt = n.club === 'PT', adjust = Math.round(n.plays) !== Math.round(n.metres);
  return (
    <div className="book-note" aria-live="polite">
      <b>{putt ? near(n.metres) : Math.round(far(n.metres))}<small> {putt ? nearUnit() : farUnit()}</small></b>
      <span><strong>{n.short ? `${getClub(n.club).name}, ${farText(n.short)} short` : `${getClub(n.club).name}, ${Math.round(n.size * 100)}% swing`}</strong>
        <small>To {ON[n.surface] ?? 'there'}{n.mine ? '' : ' from the tee'}{adjust && !putt ? `, plays ${farText(n.plays)}${n.rise > 0.9 ? ' uphill' : n.rise < -0.9 ? ' downhill' : ' with the run'}${windy()}` : ''}{n.left !== null ? `. Leaves ${putt || n.left < 10 ? nearText(n.left) : farText(n.left)}` : ''}</small></span>
      {n.mine && <button className="act main" onClick={() => game.playMark()}><Target />Aim here</button>}
    </div>
  );
}

/** What the player can do right now, with its key. */
function Actions({ game, touch, music }: { game: Game; touch: boolean; music: () => void }) {
  const watcher = useStore((s) => s.spectating);
  const { first, later } = useTheirHole(), myWait = useStore((s) => s.game?.order === 'turns' && !s.game.moving && !!s.game.turn && s.game.turn !== s.myId);
  const why = useHold(), bots = useStore((s) => s.roster.every((p) => p.you || p.bot)), tunable = useStore((s) => s.tunable);
  const mode = useStore((s) => s.mode), tool = useStore((s) => s.tool), phase = useStore((s) => s.phase), practice = useStore((s) => s.practice), aiming = useStore((s) => s.aiming), problem = useStore((s) => s.placeProblem), plan = useStore((s) => s.plan), club = useStore((s) => s.club);
  const tour = useStore((s) => s.tour !== null), round = useStore((s) => s.round), toBall = useStore((s) => s.toBall), seat = useStore((s) => s.seat), beside = useStore((s) => s.cartNear), resting = useStore((s) => s.resting), chairNear = useStore((s) => s.chairNear !== null), shape = useStore((s) => s.shape), loft = useStore((s) => s.loft), kit = useStore((s) => s.profile.kit), [tilting, setTilting] = useState(false);
  const given = useStore((s) => s.green?.given ?? false), alone = useStore((s) => s.roster.every((p) => p.you || p.bot));
  const last = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => () => game.setAimHeld(false), [game]);
  if (tool !== 'none') return null;
  const key = (k: string) => !touch && <kbd>{k}</kbd>;
  // On a phone the same thumb that holds the button moves the target.
  const at = (e: React.PointerEvent) => (isTurned() ? { x: e.clientY, y: -e.clientX } : { x: e.clientX, y: e.clientY });
  const release = () => { if (last.current) { last.current = null; game.setAimHeld(false); } };
  const concede = given && <button className="act main" aria-label="Take the putt as given" onClick={() => game.concede()}><Check />Putt given, pick up{key('K')}</button>;
  const waiting = why && (bots || !myWait) && <div className="group-wait" role="status"><span>{myWait ? 'Waiting for your turn' : why}</span>{bots && <button className="act" aria-label="Skip ahead" onClick={() => game.hurry()}><Hurry />Skip ahead{mode === 'walk' && key('N')}</button>}</div>;
  const tune = tunable && <button className="act" aria-label="Cart music" onClick={music}><Note />Music{key('M')}</button>;
  if (mode === 'walk') {
    const start = round && !round.strokes, far = round && toBall > 3;
    const ride = seat ? <button className={`act ${far || !round ? '' : 'main'}`} aria-label="Get out of the cart" onClick={() => game.toggleCart()}><Cart />Get out{key('C')}</button>
      : resting ? <button className="act" aria-label="Stand up" onClick={() => game.toggleCart()}><Chair />Stand up{key('C')}</button> : chairNear && !beside ? <button className="act" aria-label="Sit down" onClick={() => game.toggleCart()}><Chair />Sit down{key('C')}</button>
      : beside && <button className="act" aria-label={`Get in ${beside.name}`} onClick={() => game.toggleCart()}><Cart />{beside.id === 'me' ? 'Drive' : `Ride in ${beside.name}`}{key('C')}</button>;
    if (round?.done && tour) return <div className="actions"><button className="act main" onClick={() => game.leave()}><Exit />Back to the clubhouse</button>{ride}{tune}</div>;
    if (round?.done) return <div className="actions"><button className="act main" onClick={() => game.playAgain()}><Flag />Play the {isEighteen(round.route) ? 'eighteen' : 'nine'} again</button>{ride}{tune}</div>;
    return (
      <>{waiting}<div className="actions">
        {concede}
        {round?.wait ? null : round && far
          ? <button className="act main" aria-label={start ? 'Go to the tee' : 'Go to your ball'} onClick={() => game.goToBall()}><Flag />{start ? `Go to tee ${CARDS[round.hole].n}` : 'Go to your ball'}{key('G')}</button>
          : !seat && !watcher && <button className={`act ${concede ? '' : 'main'} ${problem ? 'bad' : ''}`} aria-label={round ? 'Play your shot' : 'Put a ball down'} onClick={() => game.placeHere()}><Ball />{problem ?? (round ? (start ? 'Tee it here' : concede ? 'Putt it out' : `Play shot ${round.strokes + 1}`) : 'Put a ball down')}{key('F')}</button>}
        {start && later && !tour && !played(round) && round.hole > first && !bots && <button className="act" onClick={() => game.playAgain()}><Flag />Start at hole {CARDS[first].n}</button>}
        {ride}{tune}
      </div></>
    );
  }
  return (
    <>
      {aiming && plan && club === 'PT' && <div className="plan" aria-live="off"><b>{near(plan.metres)}<small> {nearUnit()}</small></b><span>A {Math.round(plan.size * 100)}% stroke on a level green{plan.past === null ? '' : `, ${shortOrPast(plan.past)}`}</span></div>}
      {aiming && plan && club !== 'PT' && <div className="plan" aria-live="off"><b>{Math.round(far(plan.metres))}<small> {farUnit()}</small></b><span>Lands here with a {Math.round(plan.size * 100)}%{shape === 'Straight' ? '' : ` ${shape.toLowerCase()}`} swing{loftWord(loft) && `, ${loftWord(loft)}`}{plan.rise ? `, ${riseText(plan.rise)} ${plan.rise < 0 ? 'downhill' : 'uphill'}` : ''}</span><small>Left and right turns the shot. Up and down changes the swing.</small></div>}
      {phase === 'address' && !practice && waiting}
      {phase === 'address' && tilting && !aiming && club !== 'PT' && <Angle game={game} close={() => setTilting(false)} />}
      <div className="actions">
        {phase === 'address' && concede}
        {phase === 'address'
          ? <>
            <button className="act main hold" aria-label="Hold to aim" aria-pressed={aiming}
              onPointerDown={(e) => { hold(e); last.current = at(e); game.setAimHeld(true); }}
              onPointerMove={(e) => { const p = at(e), l = last.current; if (!l) return; last.current = p; game.aimBy((p.x - l.x) * (touch ? 2 : 1), (p.y - l.y) * (touch ? 2 : 1)); }}
              onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release} onContextMenu={(e) => e.preventDefault()}><Target />{aiming ? 'Drag to aim' : 'Hold to aim'}{key('Space')}</button>
            {club !== 'PT' && <button className="act shape" aria-label={`Shot shape: ${shape}`} aria-pressed={shape !== 'Straight'} onClick={() => game.cycleShape()}><Curve /><span className="lbl">{shape}</span>{key('X')}</button>}
            {club !== 'PT' && <button className="act angle" aria-label={`Launch angle ${degrees(launchAngle(club, loft, kit))}`} aria-expanded={tilting} aria-pressed={loft !== 1} onClick={() => setTilting(!tilting)}><Loft /><span>{degrees(launchAngle(club, loft, kit))}</span>{key('U J')}</button>}
            {!concede && <button className="act rehearse" aria-pressed={practice} aria-label={practice ? 'Back to the ball' : 'Practice swing'} onClick={() => game.setPractice(!practice)}><Rehearse /><span className="lbl">{practice ? 'Back to the ball' : 'Practice'}</span>{key('P')}</button>}
          </>
          : (alone || phase === 'result') && <button className="act main" onClick={() => game.nextBall()}><Ball />{phase === 'flight' ? 'Skip to the end' : round ? 'Carry on' : 'Next ball'}{key('N')}</button>}
        <button className="act" aria-label="Step away" onClick={() => game.stepAway()}><Step />Step away{key('F')}</button>
      </div>
    </>
  );
}

/** Keep getting this pointer's movements. The game's own pointer already does. */
const hold = (e: React.PointerEvent) => { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not a real pointer */ } };

/** Faster for as long as it is held. */
function Boost({ game }: { game: Game }) {
  useEffect(() => () => game.setBoost(false), [game]); const off = () => game.setBoost(false);
  return <button className="jump boost" aria-label="Boost" onPointerDown={(e) => { hold(e); game.setBoost(true); }} onPointerUp={off} onPointerCancel={off} onLostPointerCapture={off}><Hurry /><span>Boost</span></button>;
}
/** Thumb stick and jump for touch screens. Push the stick to its edge to run. */
function Pad({ game, air }: { game: Game; air: boolean }) {
  const seat = useStore((s) => s.seat);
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
      <div className="stick" ref={base} role="application" aria-label="Walk" onPointerDown={(e) => { if (id.current !== null) return; id.current = e.pointerId; hold(e); move(e); }} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}><i ref={knob} /></div>
      {air && <div className="lift">{([[1, 'Up'], [-1, 'Down']] as const).map(([n, name]) => <button key={name} aria-label={name} onPointerDown={(e) => { hold(e); game.setRise(n); }} onPointerUp={() => game.setRise(0)} onPointerCancel={() => game.setRise(0)} onLostPointerCapture={() => game.setRise(0)}>{name}</button>)}</div>}
      {!seat && !air && <button className="jump" aria-label="Jump" onPointerDown={() => game.pressJump()} onClick={(e) => { if (e.detail === 0) game.pressJump(); }}><Leap /><span>Jump</span></button>}
      {seat === 'me' && !air && <Boost game={game} />}
    </>
  );
}

const SURFACE = { tee: 'Tee', fairway: 'Fairway', rough: 'Rough', green: 'Green', sand: 'Bunker', water: 'Water', beach: 'Beach', palm: 'Palm', tree: 'Tree', path: 'Cart path', jungle: 'Woods' } as const;

/** The view through the eyepiece. Numbers are written straight to the page so the scope never waits for React. */
/** The reading counts the slope and the run. What the wind does is for the golfer to judge, and that has to be said. */
const windy = () => ((getState().wind?.mph ?? 0) >= 3 ? ', before wind' : '');
function Rangefinder({ game }: { game: Game }) {
  const [touch] = useState(() => matchMedia('(pointer: coarse)').matches);
  const root = useRef<HTMLDivElement>(null), value = useRef<HTMLSpanElement>(null), status = useRef<HTMLParagraphElement>(null), times = useRef<HTMLParagraphElement>(null), plays = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    game.onRange = (r) => {
      if (!root.current) return;
      root.current.dataset.lock = r?.kind === 'flag' ? '1' : '0';
      value.current!.textContent = r && r.kind !== 'none' ? String(Math.round(far(r.distance))) : '- - -';
      status.current!.textContent = !r ? (touch ? 'Tap to measure' : 'Click to measure') : r.kind === 'flag' ? 'Pin locked' : r.kind === 'none' ? 'Out of range' : SURFACE[r.surface];
      plays.current!.firstChild!.textContent = r && r.kind !== 'none' ? `Plays ${farText(r.plays)} carry` : ''; plays.current!.lastChild!.textContent = r && r.kind !== 'none' ? windy().slice(2) : '';
    };
    game.onZoom = (t) => { if (times.current) times.current.textContent = `${t.toFixed(t < 9.95 ? 1 : 0)}×`; };
    game.zoomScope(1);
    return () => { game.onRange = null; game.onZoom = null; };
  }, [game, touch]);
  return (
    <div className="scope" ref={root} data-lock="0">
      <div className="scope-tube" />
      <div className="scope-lens">
        <p className="scope-mode" ref={times} />
        <svg viewBox="-50 -50 100 100" aria-hidden="true"><circle r="4.500" /><circle className="ring" r="20" /><path d="M0-9v-7M0 9v7M-9 0h-7M9 0h7" /></svg>
        <div className="scope-read" aria-live="polite">
          <div className="scope-value"><i>⚑</i><span ref={value}>- - -</span><small>{farUnit()}</small></div>
          <p ref={status}>{touch ? 'Tap to measure' : 'Click to measure'}</p><p ref={plays} className="scope-plays"><span /><small /></p>
        </div>
      </div>
      <div className="scope-zoom">
        <button className="icon" aria-label="Zoom in" onClick={() => game.zoomScope(1.35)}><Plus /></button>
        <button className="icon" aria-label="Zoom out" onClick={() => game.zoomScope(1 / 1.35)}><Minus /></button>
      </div>
      <p className="scope-help">{touch ? 'Drag to look around, pinch to zoom. Tap anything to measure it.' : 'Look around with the mouse, scroll to zoom. Click to measure what is in the ring.'}</p>
    </div>
  );
}

function Aim({ game }: { game: Game }) {
  const aim = useStore((s) => s.aim), line = useStore((s) => s.line), off = wrapAim(aim - line);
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
      <button className="aim-value" onClick={() => game.aimStraight()} aria-label="Aim straight">{Math.abs(off) < 0.05 ? 'Straight' : `${Math.abs(off).toFixed(1)}° ${off < 0 ? 'left' : 'right'}`}</button>
      {btn(0.5, 'Aim right', <Right />)}
    </div>
  );
}

/** The player's own score as it stands, laid out like a television caption. Opens the full card. */
function Tracker({ open }: { open: () => void }) {
  const r = useStore((s) => s.round), name = useStore((s) => s.profile.name) || 'Golfer', blank = useStore((s) => s.phase === 'address' && !!s.round?.scores.some((v, i) => v !== null && s.written[i] === null));
  if (!r) return null;
  const h = CARDS[r.hole], score = parText(toPar(r)), shot = r.strokes + 1;
  // One box for every stroke of par. A hole that runs over keeps the latest six in view.
  const last = Math.max(h.par, shot), first = Math.max(1, last - 5), boxes = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  return (
    <button className="tracker" onClick={open} aria-label={r.done ? `Score: ${name}, round finished, ${strokesTotal(r)} strokes, ${score}. Open the scorecard` : `Score: ${name}, hole ${h.n}, par ${h.par}, shot ${shot}, ${score}. Open the scorecard`}>
      <span className="t-body">
        <strong>{name}</strong>
        <span className="t-hole">{r.done ? <><b>Finished</b> · {strokesTotal(r)} strokes</> : <><b>Hole {h.n}</b> · Par {h.par}<span className="t-long"> · {farText(h.length)}</span></>}</span>
      </span>
      {!r.done && !blank && <span className="t-shots" aria-hidden="true"><small>Shot</small>{boxes.map((n) => <i key={n} className={n < shot ? 'hit' : n === shot ? 'now' : n > h.par ? 'over' : ''}>{n}</i>)}</span>}
      {blank && <span className="t-write">Write score<kbd>T</kbd></span>}
      <span className={`t-score ${score.length > 2 ? 'long' : ''}`}>{score}</span>
    </button>
  );
}

/** Which way the wind blows, seen from where the player faces. Up is straight away from them. */
function WindRose() {
  const w = useStore((s) => s.wind); if (!w) return null;
  return (
    <span className="wind" aria-label={`Wind ${w.mph} miles an hour, ${w.words}`}>
      <svg viewBox="-12 -12 24 24" aria-hidden="true"><circle r="11" /><path style={{ transform: `rotate(${w.turn}deg)` }} d="M0-8 5 2H1.600V8h-3.200V2H-5Z" /></svg>
      <span><strong>{w.mph} mph</strong><small>{w.words}</small></span>
    </span>
  );
}
/** How good the line to the server is: three bars and the time there and back. */
function Signal() {
  const net = useStore((s) => s.net), ping = useStore((s) => s.ping), solo = useStore((s) => s.privately && s.roster.length < 2); if (net === 'solo') return null; const lost = net !== 'online', bars = lost || ping === null ? 0 : ping < 90 ? 3 : ping < 200 ? 2 : 1;
  if (solo && ping === null && !lost) return null; const says = lost ? 'Reconnecting' : ping === null ? 'Measuring the connection' : `${bars === 3 ? 'Good' : bars === 2 ? 'Fair' : 'Slow'} connection, ${ping} milliseconds`;
  return <div className={`signal bars-${bars} ${lost ? 'lost' : ''}`} role="img" aria-label={says} title={says}><svg viewBox="0 0 18 14" aria-hidden="true">{[0, 1, 2].map((i) => <rect key={i} x={1 + i * 6} y={9 - i * 4} width="4" height={4 + i * 4} rx="1" />)}</svg><b>{lost ? 'Lost' : ping ?? '…'}</b>{!lost && ping !== null && <small>ms</small>}</div>;
}
/** How far it is to the flag, the name of the hole, and the wind. */
function HoleBanner() {
  const r = useStore((s) => s.round), pin = useStore((s) => s.pin);
  if (!r || r.done || !pin) return null;
  return (
    <div className="hole panel">
      <Flag /><span className="to"><strong>{farText(pin.m)}</strong></span>
      <span><strong>{CARDS[r.hole].name}</strong><small>{pin.rise ? `Flag ${riseText(pin.rise)} ${pin.rise > 0 ? 'up' : 'down'}` : 'Level with the flag'}</small></span>
      <WindRose />
    </div>
  );
}

/** The drone's view from the moment the player steps up to the ball, and the offer to keep the shot afterwards. */
function BallCamWindow({ game, touch }: { game: Game; touch: boolean }) {
  const [cam, setCam] = useState<CamState>(null);
  useEffect(() => { game.onBallCam = setCam; return () => { game.onBallCam = null; }; }, [game]);
  const mount = useCallback((c: HTMLCanvasElement | null) => game.setBallCamCanvas(c), [game]);
  // Nobody has to deal with it: a clip that is not wanted goes away by itself.
  const idle = cam?.show === 'keep' && cam.making === null;
  useEffect(() => { if (!idle) return; const t = setTimeout(() => game.closeClip(), 18000); return () => clearTimeout(t); }, [idle, game]);
  if (!cam) return null;
  return (
    <section className={`ballcam is-${cam.show}`} aria-label="Ball cam">
      <canvas ref={mount} />
      <p><i />{cam.show === 'live' ? 'Ball cam' : 'Replay'}</p>
      {cam.show === 'keep' && (cam.making !== null
        ? <div className="keep"><span role="status">Making your clip</span><progress max={1} value={cam.making} aria-label="Making your clip" /></div>
        : <div className="keep"><span>Keep clip?</span>
          <button className="btn primary" onClick={() => void game.saveClip()}><Save />Save{!touch && <kbd>B</kbd>}</button>
          <button className="btn" onClick={() => game.closeClip()}>Close{!touch && <kbd>Z</kbd>}</button>
        </div>)}
    </section>
  );
}

/** The middle of the view while the mouse is steering it. */
function Sight() {
  const on = useStore((s) => s.captured && !s.loose && s.mode === 'walk' && s.tool === 'none' && !s.watching);
  const tip = useStore((s) => !s.captured && s.mode === 'walk' && s.tool === 'none' && s.phase === 'address'), [mouse] = useState(() => matchMedia('(pointer: fine)').matches), loose = useStore((s) => s.loose && s.captured);
  return <>{on && <i className="sight" aria-hidden="true" />}{mouse && (tip || loose) && <p className="take">{loose ? 'Tab to look around again' : 'Click the view to look around'}</p>}</>;
}

/** The launch angle, set by hand: drag along the scale, or a degree at a time. */
function Angle({ game, close }: { game: Game; close: () => void }) {
  const club = useStore((s) => s.club), loft = useStore((s) => s.loft), bar = useRef<HTMLButtonElement>(null), held = useRef(false);
  const kit = useStore((s) => s.profile.kit), own = getClub(club, kit).launchDeg, lo = own * LOFT_MIN, hi = own * LOFT_MAX, now = launchAngle(club, loft, kit), f = flightAt(club, loft, kit), part = (d: number) => ((d - lo) / (hi - lo)) * 100;
  const go = (e: React.PointerEvent) => { const b = bar.current!.getBoundingClientRect(), side = isTurned(), k = Math.min(1, Math.max(0, ((side ? e.clientY - b.top : e.clientX - b.left) - 12) / ((side ? b.height : b.width) - 24))), d = Math.round((lo + (hi - lo) * k) * 2) / 2; game.setAngle(Math.abs(part(d) - part(own)) < 2.5 ? own : d); };
  const drop = () => { held.current = false; };
  return (
    <div className="tilt panel" role="group" aria-label="Launch angle">
      <svg viewBox="0 0 54 40" aria-hidden="true"><path d="M4 35h46" /><path className="own" d="M4 35h44" transform={`rotate(${-own} 4 35)`} /><path className="now" d="M4 35h44" transform={`rotate(${-now} 4 35)`} /><circle cx="4" cy="35" r="3" /></svg>
      <div className="tilt-words"><b>{degrees(now)}</b><small aria-live="off">{farText(f.carry)} carry, {nearText(f.apex)} high</small></div>
      <div className="tilt-scale">
        <button className="icon" aria-label="One degree lower" onClick={() => game.tiltBy(-1)}><Minus /></button>
        <button ref={bar} className="tilt-bar" role="slider" aria-label="Launch angle" aria-valuemin={Math.round(lo)} aria-valuemax={Math.round(hi)} aria-valuenow={Math.round(now)} aria-valuetext={degrees(now)}
          onPointerDown={(e) => { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* the game's own pointer needs none */ } held.current = true; go(e); }} onPointerMove={(e) => { if (held.current) go(e); }} onPointerUp={drop} onPointerCancel={drop}>
          <i className="own" style={{ left: `calc(12px + (100% - 24px) * ${part(own) / 100})` }} /><i className="knob" style={{ left: `calc(12px + (100% - 24px) * ${part(now) / 100})` }} /></button>
        <button className="icon" aria-label="One degree higher" onClick={() => game.tiltBy(1)}><Plus /></button>
      </div>
      <button className="tilt-reset" disabled={loft === 1} onClick={() => game.setLoft(1)}>Reset</button>
      <button className="icon tilt-close" aria-label="Close" onClick={close}><Close /></button>
    </div>
  );
}

const KIND_NAMES = { driver: 'Driver', wood: 'Wood', hybrid: 'Hybrid', iron: 'Iron', wedge: 'Wedge', putter: 'Putter' } as const;
function ClubCard({ game, open }: { game: Game; open: () => void }) {
  const magnet = useStore((s) => s.magnet), into = useStore((s) => s.intoHole), loft = useStore((s) => s.loft), id = useStore((s) => s.club), kit = useStore((s) => s.profile.kit), c = getClub(id), maker = modelOf(kit?.[c.kind]), bad = useStore((s) => s.badLie), loss = bad ? LIE_LOSS[bad.lie][id] : 0;
  return (
    <section className="club panel" aria-label="Selected club">
      <button className="icon" aria-label="Longer club" onClick={() => game.cycleClub(-1)}><Left /></button>
      <button className="club-main" onClick={open} aria-label={`${c.name}. Open bag`}>
        <span className="club-name">{magnet ? trickOf(id).name : c.name}</span>{maker && !magnet && <span className="club-make">{brandOf(maker.brand).name}</span>}
        {magnet ? <span className="club-lie">{into ? trickOf(id).says : trickOf(id).off}</span> : <span className="club-dist">{Math.round(far(carryAt(id, loft, kit) * (1 - loss / 100)))}<small> {farUnit()} {c.kind === 'putter' ? 'roll' : 'carry'}</small></span>}
        {loss > 0 && !magnet && <span className="club-lie">{bad!.name}, {loss}% shorter</span>}
      </button>
      <button className="icon" aria-label="Shorter club" onClick={() => game.cycleClub(1)}><Right /></button>
      {magnet && id !== 'PT' && <IntoHole game={game} />}
    </section>
  );
}
/** For the owner's trick clubs: in the hole, or somewhere that still looks like golf. */
function IntoHole({ game }: { game: Game }) { const on = useStore((s) => s.intoHole); return <button type="button" role="switch" aria-checked={on} className="into" title="Key 0" onClick={() => game.setIntoHole(!on)}><i /><span>Into the hole</span></button>; }

function Bag({ game, close }: { game: Game; close: () => void }) {
  const magnet = useStore((s) => s.magnet), into = useStore((s) => s.intoHole), selected = useStore((s) => s.club), bad = useStore((s) => s.badLie), kit = useStore((s) => s.profile.kit);
  const ref = useDialog(close, game);
  return (
    <div className="scrim" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="bag panel" role="dialog" aria-label="Golf bag" ref={ref} tabIndex={-1}>
        <h2>Your bag <small>carry in {inYards() ? 'yards' : 'metres'}{bad ? `, ${bad.lie === 'sand' ? 'from sand' : /in the|in a/i.test(bad.name) ? bad.name.toLowerCase() : `from ${bad.name.toLowerCase()}`}` : ''}</small></h2>
        <ul>
          {CLUBS.filter((c) => carried(kit).includes(c.id)).map((c) => (
            <li key={c.id}>
              <button aria-pressed={c.id === selected && !magnet} onClick={() => { game.setClub(c.id); close(); }}>
                <b>{c.short}</b>
                <span><strong>{c.name}</strong><small>{modelOf(kit?.[c.kind])?.name ?? c.trait}</small></span>
                <em>{Math.round(far(distanceOf(c.id, kit) * (1 - (bad ? LIE_LOSS[bad.lie][c.id] : 0) / 100)))}<small> {farUnit()}</small></em>
              </button>
            </li>
          ))}
{game.tricky && <><li className="tricks"><h3>Trick clubs<small>Yours alone</small></h3><IntoHole game={game} /></li>{TRICKS.map((t) => <li key={t.name}><button aria-pressed={magnet && t.club === selected} onClick={() => { game.setClub(t.club, true); close(); }}><b>{t.short}</b><span><strong>{t.name}</strong><small>{KIND_NAMES[t.kind]}</small></span><em className="says">{into ? t.says : t.off}</em></button></li>)}</>}
        </ul>
      </div>
    </div>
  );
}

/** One click must not end a round, so leaving is always asked twice. In a tournament it costs the entry as well. */
function QuitSheet({ game, close, strict }: { game: Game; close: () => void; strict: boolean }) {
  const ref = useDialog(close, game), more = useStore((s) => s.tour?.more ?? 0), name = useStore((s) => s.tour?.name), over = useStore((s) => s.round?.done ?? true), alone = useStore((s) => s.privately || s.net === 'solo'), watching = useStore((s) => s.spectating), stay = useStore((s) => !!s.round && !s.spectating && s.net === 'online' && s.roster.some((p) => !p.you && p.round && !p.round.done));
  if (!strict) return (
    <div className="scrim gift-scrim" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="sheet panel gift" role="dialog" aria-label="Leave the game" ref={ref} tabIndex={-1}>
        <h2>Leave the game?</h2><p>{over ? 'You will go back to the clubhouse.' : alone ? 'You will go back to the clubhouse, and this round ends here.' : 'You will go back to the clubhouse. The others play on without you.'}</p>
        {stay && <p className="soft">Or stop playing and stay to watch. Your card is kept, and you can come back in on the hole they are playing.</p>}
        <div className="row"><button className="btn" onClick={() => game.leave()}>Leave</button>{stay && <button className="btn" onClick={() => { close(); game.sitOut(); }}>Stop and watch</button>}<button className="btn primary" onClick={close}>{watching ? 'Keep watching' : 'Keep playing'}</button></div>
      </div>
    </div>
  );
  return (
    <div className="scrim gift-scrim" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="sheet panel gift" role="dialog" aria-label="Leave the tournament" ref={ref} tabIndex={-1}>
        <h2>Leave the {name}?</h2><p>This round will not count, and the entry fee is not returned. {more ? `You have ${more === 1 ? 'one more try' : `${more} more tries`} at this one, for another fee.` : 'You have no more tries at this one.'}</p>
        <div className="row"><button className="btn" onClick={() => game.leave()}>Leave and lose it</button><button className="btn primary" onClick={close}>Keep playing</button></div>
      </div>
    </div>
  );
}

export function useDialog(close: () => void, game: Game) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus(); game.pointer.suspend(true);
    const key = (e: KeyboardEvent) => { const open = document.querySelectorAll('[role=dialog]'); if (e.key === 'Escape' && open[open.length - 1] === ref.current) close(); };
    addEventListener('keydown', key);
    return () => { removeEventListener('keydown', key); before?.focus?.(); game.pointer.suspend(!!document.querySelector('[role=dialog]')); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return ref;
}

const side = (m: number) => (Math.abs(m) < 1 ? 'on line' : `${farText(Math.abs(m))} ${m < 0 ? 'left' : 'right'}`);

/** Live distance while the ball travels, then the verdict. */
function FlightReadout({ game }: { game: Game }) {
  const phase = useStore((s) => s.phase), shot = useStore((s) => s.current);
  const live = useRef<HTMLSpanElement>(null), alone = useStore((s) => s.roster.every((p) => p.you || p.bot));
  useEffect(() => {
    game.onLive = (m) => { if (live.current && m !== null) live.current.textContent = String(Math.floor(far(m))); };
    return () => { game.onLive = null; };
  }, [game]);
  if (!shot || phase !== 'flight') return null;
  return (
    <div className="readout">
      <div className="metres"><span ref={live}>0</span><small>{farUnit()}{shot.club === 'PT' ? '' : ' carry'}</small></div>
      {/* How it was struck is known at once; only where it ends has to wait. */}
      <p className="struck" role="status"><em className={`g-${shot.grade.toLowerCase()}`}>{shot.grade}</em><span>{shot.tempo} tempo</span>{shot.club !== 'PT' && <span>{shot.shape}</span>}</p>
      {alone && <p className="skip">Click or tap to skip to the end</p>}
    </div>
  );
}

/** How long the finished shot stays up, fading included. */
const POP_MS = 3800;
/** Total distance once the ball has stopped, with the carry in small print. Fades by itself. */
function Finished() {
  const f = useStore((s) => s.finished), phase = useStore((s) => s.phase), aiming = useStore((s) => s.aiming), tool = useStore((s) => s.tool);
  useEffect(() => {
    if (!f) return;
    const id = setTimeout(() => setState((s) => (s.finished?.id === f.id ? { finished: null } : {})), POP_MS);
    return () => clearTimeout(id);
  }, [f]);
  if (!f || phase === 'swinging' || phase === 'flight' || aiming || tool !== 'none') return null;
  return (
    <div className="readout finished" role="status" key={f.id}>
      <div className="metres">{f.club === 'PT' ? near(f.total) : Math.round(far(f.total))}<small>{f.club === 'PT' ? nearUnit() : farUnit()}</small></div>
      {f.club !== 'PT' && <p className="carry">Carry {farText(f.carry)}</p>}
      <p className="rest" data-place={f.place}>{f.place}</p>
      {f.note && <p className="skip">{f.note}</p>}
      {f.gust && <p className="skip">{f.gust}</p>}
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
      <div className="practice-head"><b>{Math.round(r.power * 100)}%</b><span>about <strong>{r.club === 'PT' ? nearText(r.metres) : farText(r.metres)}</strong><small>{r.club === 'PT' ? 'Putter roll' : `${getClub(r.club).name} carry`}</small></span><em className={`g-${r.grade.toLowerCase()}`}>{r.grade}</em></div>
      <svg viewBox={hand === 'right' ? '-16 -20 132 40' : '-116 -20 132 40'} aria-hidden="true">
        <line className="p-ideal" x1={hand === 'right' ? 112 : -112} x2={hand === 'right' ? -12 : 12} y1="0" y2="0" />
        <polyline className="p-back" points={pt(r.trace.slice(0, top + 1))} /><polyline className="p-fwd" points={pt(r.trace.slice(top))} />
        <circle r="3.400" className="p-ball" />
      </svg>
      <dl>
        <div><dt>Path</dt><dd>{Math.abs(r.path) < 2 ? `Level${bent}` : `${Math.abs(r.path).toFixed(0)}° ${r.path > 0 ? 'outward' : 'inward'}${bent}`}</dd></div>
        <div><dt>Tempo</dt><dd>{r.tempo}</dd></div>
        <div><dt>Shape</dt><dd>{r.shape}</dd></div>
        <div><dt>Would finish</dt><dd>{side(r.offline)}</dd></div>
      </dl>
    </section>
  );
}

/** How far a ball rolls off a stimpmeter on a level green, in feet, the way green speed is quoted. */
const STIMP = simulateShot({ speed: 1.83, launchDeg: 0, azimuthDeg: 0, backspin: -818, sidespin: 0 }, { x: 0, y: BALL_RADIUS, z: 0 }, 0, LEVEL_GREEN).total * 3.281;
const dist = (s: ShotCard) => measured(s.club, { carry: s.carry!, total: s.total! });
function ShotPanel() {
  const history = useStore((s) => s.history), shots = useStore((s) => s.shots), best = useStore((s) => s.best);
  const [open, setOpen] = useState(false), mode = useStore((s) => s.mode); useEffect(() => setOpen(false), [mode]); // read and done with: it folds up when they walk on
  const phase = useStore((s) => s.phase), now = useStore((s) => s.current), away = phase === 'flight' && now && now.total === null ? now : null; // a ball in the air: how it was struck is shown at once, how far it went once it is down
  const s: ShotCard | undefined = away ?? history[0], prev = away ? history[0] : history[1], green = useStore((s) => s.green), putter = useStore((s) => s.club === 'PT');
  // On the green the panel turns to the putt in hand.
  if (green && putter && !away) return (
    <section className="shot panel putt" aria-label="The putt">
      <div className="shot-head"><span>To the hole</span><b>{near(green.m)}<small> {nearUnit()}</small></b></div>
      <dl><div><dt>Hole is</dt><dd>{Math.abs(green.rise) < 2 ? 'level' : `${inchText(green.rise)} ${green.rise > 0 ? 'higher' : 'lower'}`}</dd></div><div><dt>Green speed</dt><dd>{STIMP.toFixed(1)}</dd></div></dl>
      <p className="key"><i className="low" />Lower<i className="same" />Level<i className="high" />Higher</p>
      <p className="note">Dots run downhill, faster on steeper ground.</p>
    </section>
  );
  return (
    <section className={`shot panel ${open ? 'open' : ''} ${away ? 'flying' : ''}`} aria-label="Last shot">
      <button className="shot-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>{s ? getClub(s.club).name : 'No shots yet'}</span>
        {s && away && <b className="away">In flight</b>}{s && !away && <b>{s.club === 'PT' ? near(dist(s)) : far(dist(s)).toFixed(1)}<small> {s.club === 'PT' ? nearUnit() : `${farUnit()} carry`}</small></b>}
        {s && <em className={`g-${s.grade.toLowerCase()}`}>{s.grade}</em>}
      </button>
      {s && (
        <dl>
          <div><dt>Ball speed</dt><dd>{speedText(s.ballSpeedKmh)}</dd></div>
          <div><dt>Power</dt><dd>{Math.round(s.power * 100)}%</dd></div>
          {!away && ['driver', 'wood'].includes(getClub(s.club).kind) && <div><dt>Then rolled</dt><dd>{farText(Math.max(0, s.total! - s.carry!))}</dd></div>}
          {!away && <div><dt>Height</dt><dd>{nearText(s.apex!)}</dd></div>}
          <div><dt>Launch</dt><dd>{s.launchDeg.toFixed(1)}°</dd></div>
          {!away && <div><dt>Finish</dt><dd>{side(s.offline!)}</dd></div>}
          <div><dt>Tempo</dt><dd>{s.tempo}</dd></div>
          <div><dt>Shape</dt><dd>{s.shape}</dd></div>
        </dl>
      )}
      <footer>
        {prev && <span>Before that <b>{getClub(prev.club).short} {prev.club === 'PT' ? nearText(dist(prev)) : farText(dist(prev))}</b></span>}
        <span>Shots <b>{shots}</b></span>
        {best > 0 && <span>Longest carry <b>{farText(best)}</b></span>}
      </footer>
    </section>
  );
}

/** The connection went. Play goes on, and this stays until it is back. An update of the game takes a second or so, which is not worth a word. */
function Lost() {
  const lost = useStore((s) => s.net === 'reconnecting'), [secs, setSecs] = useState(0), shown = lost && secs >= 4;
  useEffect(() => { if (!lost) { setSecs(0); return; } const t0 = performance.now(), t = setInterval(() => setSecs((performance.now() - t0) / 1000), 1000); return () => clearInterval(t); }, [lost]);
  if (!shown) return null; const off = !navigator.onLine;
  return <div className="gone-off" role="status"><i className="lost-ball" aria-hidden /><span><b>{off ? 'No internet connection' : secs > 20 ? 'Waking the server' : 'Reconnecting'}</b><small>{off ? 'You can keep playing. We rejoin when you are back.' : secs > 20 ? 'This can take a minute. You can keep playing.' : 'You can keep playing meanwhile'}</small></span></div>;
}

/** For a few seconds after a hole is picked up: that was not meant. */
function UndoPickUp({ game, touch }: { game: Game; touch: boolean }) {
  const [l, secs] = useUndo(); if (!l) return null;
  return <div className="undo" role="status"><span>Hole {CARDS[l.hole].n} picked up</span><button className="btn primary" onClick={() => game.undoPickUp()}>Undo{!touch && <kbd>Z</kbd>}<small>{secs}</small></button></div>;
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
