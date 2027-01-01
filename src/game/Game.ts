import { hear } from '../net/notes';
import { TRICKS, tricked } from '../../shared/trick';
import type { Hour } from '../../shared/hours';
import { SKIES, lawOf, raining, settled, type Sky } from '../../shared/sky';
import { LIGHT, setLight } from './world/Light';
import * as THREE from 'three';
import { CLUBS, getClub, type ClubId, type ClubKind } from '../../shared/clubs';
import { lerp, DEG, clamp } from '../../shared/math';
import { FRINGE, POND, PRACTICE, type Surface, type Target } from '../../shared/range';
import { BALL_RADIUS, FLIGHT_PACE, finishResult, simulateShot, type Launch, type ShotResult, windPush } from '../../shared/physics';
import { type ClientMessage, EMOTES, EMOTE_GAP_MS, MIN_SHOT_GAP_MS, type Emote, type Look, wrapAim, type JoinMode, type PlayerState, type Profile, type ServerMessage, type ShotEvent, type Spot } from '../../shared/protocol';
import { ClipMaker, CLIP, deliver } from './ClipMaker';
import { Replay } from './Replay';
import { STILL, against, weather, windAt, type Wind } from '../../shared/wind';
import { Tracks } from './Tracks';
import { parkByTee } from '../../shared/route';
import { CART_REACH, CART_SPEED, bagOn, loadBag, drive, parkNear, parked, seatAt, stepOut, type CartPose } from '../../shared/cart';
import { pickClub } from '../../shared/bot';
import { mustWait, tuneTitle, type Music, type Rules, type Tune } from '../../shared/game';
import { Speaker } from './Speaker';
import { edgeOf, CARDS, GIMME, pinOf, ROUTES, courseOf, lineOfPlay, nearestTee, poolAt, siteOf, siteOn } from '../../shared/course';
import { afterShot, besideLie, canConcede, concede, newRound, pickUp, UNDO_MS, played, scoreName, toPar, type Outcome, type Round } from '../../shared/round';
import { box, clearance, type VenueId } from '../../shared/venue';
import { venueOf } from '../../shared/venues';
import { range as laser, type Reading, playsLike, playsTo } from '../../shared/yardage';
import { BODY_RADIUS, PLACE_REACH, RUN_SPEED, canStand, floorAt, onGrid, placeProblem, standing, walk } from '../../shared/walk';
import { CLUB_DISTANCE, distanceOf, SHAPES, SHAPE_PATH, ballAt, LEVEL_GREEN, evaluateSwing, fromLie, grabbed, handSign, lieAt, loftFor, loftStep, measured, pegAt, pureSwing, puttRoll, puttSize, type PlannedShape, type Sample, type SwingGrade, type SwingInput } from '../../shared/swing';
import { NetClient } from '../net/client';
import { getState, type Resting, isTurned, persist, setState, toast, type Settings, type RosterEntry, type ShotCard } from '../store';
import { carried, modelOf, type Kit as Clubs } from '../../shared/gear';
import { ballOf, paintOf, partsOf, playsMusic, CART_PARTS } from '../../shared/stuff';
import { Studio } from './Studio';
import { Flyer } from './Flyer';
import { ask, flush, keep, lookOf } from '../net/account';
import { meetGolfer } from '../net/golfers';
import { AimGuide, PlaceMarker } from './AimGuide';
import { Avatar, strideLength, type Gait } from './Avatar';
import { Flight, LandedBalls, dyeBall, dyeTee, makeBall, shineBalls, teePeg } from './BallView';
import { BallCam, LINGER, type CamState } from './BallCam';
import { CameraRig, SCOPE_MAX, SCOPE_MIN } from './CameraRig';
import { Divots, divotSize } from './Divots';
import { Effects } from './Effects';
import { GameAudio } from './sound/Audio';
import { GreenGrid } from './GreenGrid';
import { SwipeInput, type Gesture } from './SwipeInput';
import { ViewModel } from './ViewModel';
import { YardageBook } from './YardageBook';
import { plansFor, type BookData, type OwnDistance } from './bookPages';
import { prepare, waiting, work } from './charts';
import { lighten, lightnessAt, type Lightness } from './lighter';
import { AdaptiveResolution, qualityOf, detectQuality, afterLoss, isPhone, isPocket, learnLighter, type Quality, type QualityLevel } from './quality';
import './world/looks';
import { Gallery } from './world/Gallery';
import { Staff } from './world/Staff';
import { Wildlife, type Animals } from './world/Wildlife';
import { HeadLife } from './world/HeadLife';
import { postScores } from './world/ScoreBoard';
import { SandsLife } from './world/SandsLife';
import { SteelLife } from './world/SteelLife';
import { LagoonLife } from './world/LagoonLife';
import { LinksLife } from './world/LinksLife';
import { PineLife } from './world/PineLife';
import type { Around } from './sound/Audio';
import { Post } from './Post';
import { PUSHERS } from './world/Vegetation';
import { LOUNGE, Showroom, type Room } from './world/Showroom';
import { World, type Kit } from './world/World';
import { BagModel } from './BagModel';
import { ClubModel } from './ClubModel';
import { headcover, ironTrio, putterSleeve } from './covers';
import { ontoQuad } from './onto';
import { SEATS, SEAT_REACH, houseAt } from '../../shared/houses';
import { CartModel, cartTitle } from './CartModel';
import { Marker, metresText } from './Marker';
import { farText, gapText, nearText } from '../units';
import { NotNow, opened } from '../net/door';
import { Pointer } from './Pointer';
import { here, floorOf as groundHeight } from './here';

/** A ball played from further than this from where it stopped has been dropped or moved to somewhere else. */
const MOVED = 6;
/** People who follow a tournament round. Each is a whole golfer to draw, so a phone gets a small group. */
const SPECTATORS = { desk: { low: 6, medium: 10, high: 15 }, phone: { low: 2, medium: 4, high: 6 } } as const;
interface Remote { state: PlayerState; /** When the club comes back down after a shot. */ lower: number; /** Looking at the target from over the ball. */ eyeing: boolean; /** Since when they have been over it. */ over: number; /** Which way they stand at their ball while reading something. */ turn: number | null; avatar: Avatar; ball: THREE.Mesh; tee: THREE.Mesh; shadow: THREE.Mesh; last: string | null; /** Their ball in the air, and whether the one at their feet has been hit away. */ flight: Flight | null; gone: boolean; cart: CartModel; /** The last ball of theirs seen hit, whether it is still on its way, and where the one waiting for them is drawn. */ lastShot: string; hitting: boolean; lies: string; /** Where their ball really came to rest, until they play it. */ rest: Spot | null; /** The last flight of the ball, while it still has the say over it. */ aloft: Flight | null; /** Height of the ball at its true size. */ sits: number; /** Their name over it. */ tag: Marker; /** Holds their finish until this moment, though the server says they have moved on. */ holdTill: number; released: boolean; /** Where they are drawn, easing toward where the server says. */ at: { x: number; z: number; lift: number; yaw: number; vx: number; vz: number; vy: number }; gait: Gait; }
interface MyShot { n: number; card: ShotCard; flight: Flight | null; launch: Launch; aim: number; official: ShotResult | null; round: Round | null; settledAt: number | null; hitAt: number; origin: { x: number; y: number; z: number }; wind: Wind; /** What the server was told, to tell it again if the line dropped before it heard. */ sent: ShotSent; from: Spot }
type ShotSent = Extract<ClientMessage, { t: 'shot' }>;

const RESULT_HOLD = 2.1, SIZE = new THREE.Vector2();
/** Mouse turn per pixel, in radians. */
const TURN = 0.0022;
const UP = new THREE.Vector3(0, 1, 0);
const spinTo = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;
/** Eyes stay on the turf for a heartbeat after contact. */
const EYES_DOWN = 0.16;
const STEP_BACK = 0.5;
const ARC: Record<ClubKind, number> = { putter: 0.24, wedge: 0.92, iron: 1, hybrid: 1, wood: 1, driver: 1 };

/** The practice hole somebody beside the tees is playing at: the one they look most nearly toward, or else the nearest. */
function drillAt(at: Spot, look?: number): Target | null {
  if (here.venue.id !== 'range' || Math.abs(at.x) < 27 || at.z < -6) return null; let best: Target | null = null, least = Infinity;
  for (const t of PRACTICE) { if (Math.sign(t.x) !== Math.sign(at.x)) continue; const gap = Math.hypot(t.x - at.x, t.d + at.z), turn = Math.atan2(t.x - at.x, t.d + at.z) - (look ?? 0), off = look === undefined || gap < 0.5 ? gap : gap * 0.02 + Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) * 10; if (off < least) { least = off; best = t; } } return best;
}
function describe(r: ShotResult): string | null {
  if (r.surface === 'water') return r.rest.y > here.venue.waterLevel(r.rest.x + 9999, r.rest.z) + 1 ? 'In the pond' : 'In the sea';
  if (r.holed) return 'In the hole!';
  const drill = drillAt(r.rest); if (drill && r.surface === 'green') return `${gapText(Math.hypot(r.rest.x - drill.x, r.rest.z + drill.d))} from the hole`;
  for (const t of here.venue.targets) {
    if (t.on) continue; const gap = Math.hypot(r.rest.x - t.x, -r.rest.z - t.d);
    if (gap < 0.4) return `Stone dead at the ${farText(t.distance)} flag!`;
    if (r.surface === 'green' && gap < Math.max(t.rx, t.rd) * 1.3) return `On the ${farText(t.distance)} green, ${nearText(gap)} from the flag`;
  }
  return r.surface === 'sand' ? 'Found the bunker' : r.surface === 'rough' ? 'In the rough' : r.surface === 'beach' ? 'On the beach' : null;
}
const PLACES: Record<Surface, Resting> = { tee: 'Tee', fairway: 'Fairway', rough: 'Rough', green: 'Green', sand: 'Bunker', water: 'Hazard', beach: 'Beach', path: 'Cart path', jungle: 'Trees' };
/** Where the ball ended up, and one line about it, for the pop-up. */
function resting(r: ShotResult, outcome: Outcome | null, before: Round | null, note: string | null, lie?: Spot): { place: Resting; note: string } {
  const place = r.holed ? 'Holed' : outcome === 'out' ? 'Out of bounds' : r.surface === 'fairway' && here.venue.greenSdf(r.rest.x, -r.rest.z) < FRINGE ? 'Fringe' : PLACES[r.surface];
  if (!before || outcome !== 'play') return { place, note: (note ?? '').replace(/^(In the water|Down the cliff|Out of bounds)\. /, '') };
  const pin = pinOf(before.hole), gap = Math.hypot(r.rest.x - pin.x, -r.rest.z - pin.d), moved = lie ? Math.hypot(lie.x - r.rest.x, lie.z - r.rest.z) : 0;
  return { place, note: `${moved > 0.3 ? `Free drop ${gapText(moved)} away, ${edgeOf(r.rest.x, -r.rest.z) > -0.05 ? 'off the edge' : 'clear of what it was against'}. ` : ''}${gapText(gap)} to the flag` };
}
/** The wind's share of a shot, in words. Nothing if it hardly mattered. */
function gust(shot: { launch: Launch; aim: number; wind: Wind }): string | null {
  const { along, across } = windPush(shot.launch, shot.aim, weather(shot.wind)), a = Math.round(Math.abs(along)), c = Math.round(Math.abs(across)), said = [c ? `${farText(c)} ${across > 0 ? 'right' : 'left'}` : '', a ? `${farText(a)} ${along > 0 ? 'longer' : 'shorter'}` : ''].filter(Boolean);
  return said.length ? `Wind: ${said.join(', ')}` : null;
}
/** What a shot means to the round. */
function verdict(before: Round, r: ShotResult, outcome: Outcome): string {
  const h = CARDS[before.hole], pin = pinOf(before.hole), gap = Math.hypot(r.rest.x - pin.x, -r.rest.z - pin.d);
  if (outcome === 'holed') return `${scoreName(before.strokes + 1, h.par)} on hole ${h.n}!`;
  if (outcome === 'water') return r.surface === 'water' ? 'In the water. One stroke, and a drop on the bank' : 'Down the cliff. One stroke, and a drop up on top';
  if (outcome === 'out') return 'Out of bounds. One stroke, and play again from there';
  const left = `${gapText(gap)} to the flag`;
  return r.surface === 'green' ? `On the green, ${left}` : r.surface === 'sand' ? `In a bunker, ${left}` : r.surface === 'rough' ? `In the rough, ${left}` : r.surface === 'path' ? `On the cart path, ${left}` : r.surface === 'jungle' ? `In the trees, ${left}` : `${left[0].toUpperCase()}${left.slice(1)}`;
}

/** The longest the drone records in one go, in seconds: it is all kept in memory until it is saved. */ const REEL_MAX = 300;
const LENS = new THREE.Vector3(), stampNow = () => new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
export class Game {
  readonly net = new NetClient();
  readonly audio = new GameAudio();
  /** Imperative hook for the swing guide, so dragging never re-renders React. */
  onGesture: ((g: Gesture | null) => void) | null = null;
  onLive: ((metres: number | null) => void) | null = null;

  /** Rangefinder display: null while still measuring. */
  onRange: ((r: Reading | null) => void) | null = null;
  onZoom: ((times: number) => void) | null = null;
  /** The little window that follows the ball. */
  onBallCam: ((c: CamState) => void) | null = null;

  /** Takes the pictures for the shop. */ readonly studio: Studio;
  private renderer: THREE.WebGLRenderer; private post: Post | null;
  private cam = new THREE.PerspectiveCamera(64, 1.6, 0.06, 9000);
  private rig = new CameraRig(this.cam);
  private quality: Quality;
  private world!: World;
  /** Things that go from venue to venue: the ball, the players, the effects. */
  private stage = new THREE.Group(); private scars = new THREE.Group(); private kit: Partial<Kit> = {};
  readonly pointer: Pointer;
  private view = new ViewModel();
  private effects!: Effects;
  private divots!: Divots; private tracks!: Tracks;
  private book!: YardageBook;
  private body: Avatar | null = null;
  private own: BookData['own'] = loadOwn();
  private landed!: LandedBalls;
  private input: SwipeInput;
  private adaptive: AdaptiveResolution;
  private ball = makeBall();
  private tee!: THREE.Mesh;
  private contact!: THREE.Mesh;
  private flights = new Set<Flight>();
  private remotes = new Map<string, Remote>();
  private mine: MyShot | null = null;
  /** Our own ball while it is still moving, even after walking away from the shot. */
  private up: MyShot | null = null;
  private ballCam!: BallCam; private replay!: Replay; private actorKey = ''; private making: ClipMaker | null = null; private ending = false; private grid!: GreenGrid; private wash = 0;
  private meId = '';
  private bay = 4;
  private round: Round | null = null; private cart: CartPose = { x: 0, z: 0, yaw: 0, v: 0, steer: 0 }; private cartModel!: CartModel; private cartYaw = 0; private cartSent = 0; private cartKey = ''; private bumped = 0;
  private ping!: Marker; private lieMark!: Marker; /** Over the flag while the player looks at it. */ private pinMark!: Marker; private pinged: Extract<Reading, { at: unknown }> | null = null; private pickedFor = ''; /** Over a place marked on the course map. */ private goalMark!: Marker; goal: (Spot & { name: string }) | null = null;
  private wheel = 0; private wheelAt = 0;
  private counter = 0;
  private lastShotAt = -1e9;
  private clock = 0; private lastFrame = 0;
  private res = new THREE.Vector2(1, 1);
  private poseSent = 0; private poseValue = 0;
  private aimTimer = 0;
  private menuAngle = 0;
  // On foot
  private me = standing(0, 1.2); private bodyYaw = 0; private gait: Gait = { speed: 0, stride: 0, lift: 0 };
  private held = new Set<string>(); private jump = false; private holdAim = false;
  /** On-screen stick, -1..1 each way. */
  private stick = { x: 0, y: 0 };
  private spot: Spot = { x: 0, z: 0 };
  private wanted: Spot = { x: 0, z: 0 };
  private marker!: PlaceMarker; private guide!: AimGuide;
  private size = 1; private planKey = '';
  private moveSent = 0; private moveKey = '';
  private lastLive = -1;
  private disposed = false;
  private sized = new ResizeObserver(() => { if (!this.disposed) this.resize(); });
  private wantsNext = false;
  /** The day's weather: a number it grows from, and when it began. */
  private day: { seed: number; dawn: number; sky?: Sky } = { seed: Math.floor(Math.random() * 1e6), dawn: performance.now(), sky: 'sunny' };
  private get second() { return Math.max(0, Math.floor((performance.now() - this.day.dawn) / 1000)); }
  /** The range is calm, so that is where the true distances are learnt. */
  /** Every ball that is waiting to be played, and which way it will go. */
  private awaited(): { x: number; z: number; yaw: number }[] { const l: { x: number; z: number; yaw: number }[] = []; for (const r of [this.round, ...[...this.remotes.values()].map((o) => o.state.round)]) if (r && !r.done) l.push({ ...r.lie, yaw: this.shotWay(r.hole, r.lie) }); return l; }
  private ways = new Map<string, number>();
  private shotWay(hole: number, at: { x: number; z: number }): number { const k = `${hole}:${at.x}:${at.z}`; let y = this.ways.get(k); if (y === undefined) { if (this.ways.size > 60) this.ways.clear(); this.ways.set(k, (y = lineOfPlay(hole, at.x, at.z) * DEG)); } return y; }
  private windNow(at = this.second): Wind { return here.venue.id === 'course' ? windAt(this.day.seed, at, this.day.sky, this.round?.hole ?? [...this.remotes.values()].find((r) => r.state.round && !r.state.round.done)?.state.round?.hole) : STILL; }
  private forward = false;
  private estimates = new Map<string, number>();

  constructor(private canvas: HTMLCanvasElement) {
    Marker.sheet = canvas.nextElementSibling as HTMLElement;
    const s = getState().settings;
    this.quality = qualityOf(s.quality === 'auto' ? detectQuality() : s.quality); this.smooth = !this.quality.post;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.smooth, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.CustomToneMapping;
    setLight(getState().hour, getState().sky); this.renderer.toneMappingExposure = LIGHT.exposure;
    this.renderer.shadowMap.enabled = true; this.studio = new Studio(this.renderer);
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.post = this.finish();
    here.venue = LOUNGE;
    this.pointer = new Pointer(canvas, () => getState().screen === 'playing', (captured) => setState({ captured }));
    this.adaptive = new AdaptiveResolution(() => this.resize(), () => {
      if (getState().settings.quality === 'auto' && learnLighter(this.quality.level)) toast('Lighter graphics will load next time to keep play smooth');
    });
    this.input = new SwipeInput(canvas, {
      hand: () => getState().profile.hand,
      turned: () => isTurned(),
      point: (e) => this.pointer.at(e),
      canSwing: () => this.canSwing(),
      skip: () => this.nextBall(),
      move: (g) => this.onDrag(g),
      mode: () => {
        const st = getState();
        if (st.screen !== 'playing' || this.rig.mode === 'intro' || st.aiming) return 'none';
        return st.tool !== 'none' || st.mode === 'walk' ? 'look' : 'swing';
      },
      free: (dx, dy) => {
        const st = getState();
        const k = st.settings.mouse;
        if (st.aiming && !this.holdAim) { this.aimBy(dx * k, dy * k); return true; }
        if (!this.pointer.locked || this.pointer.steering) return false;
        this.turn(dx * TURN * k, dy * TURN * k); return true;
      },
      grab: () => { const was = this.pointer.locked; this.pointer.grab(); return !was && !this.pointer.refused && getState().mode === 'walk' && getState().tool === 'none'; },
      cancel: () => { this.view.anim.lower(); this.rig.press(false); this.sendPose(0); this.onGesture?.(null); },
      strike: (sw, trace) => { if (getState().practice) this.rehearse(sw, trace); else this.takeShot(sw); },
      finish: () => { this.rig.press(false); this.onGesture?.(null); },
      holdingTool: () => getState().tool !== 'none',
      tap: (x, y) => this.toolTap(x, y),
      pinch: (k, x, y, dx, dy) => { if (getState().tool === 'drone') { this.flyer.zoom(k); return; } if (getState().tool !== 'book') { this.zoomScope(k); return; } const w = this.canvas.clientWidth / 2, h = this.canvas.clientHeight / 2; this.book.zoom(k, x / w - 1, 1 - y / h); if (this.book.zoomed) this.book.slide(dx / w, -dy / h); },
      look: (dx, dy, touch) => { if (getState().tool === 'book' && this.book.zoomed) { this.book.slide((dx * 2) / this.canvas.clientWidth, (-dy * 2) / this.canvas.clientHeight); return; } const k = touch ? 0.0055 : 0.0036; this.turn(dx * k, dy * k); },
    });
    this.net.onStatus = (net) => {
      setState({ net }); if (net === 'reconnecting') this.lostAt = performance.now();
      if (net === 'solo') this.clearRemotes();
    };
    this.net.onMessage = (m) => this.onServer(m); this.net.onPing = (ms) => setState({ ping: Math.round(ms) });
    this.adaptive.floor = s.quality === 'auto' ? 0.62 : 0.78; this.sized.observe(canvas);
    addEventListener('wheel', this.onWheel, { passive: false }); addEventListener('keydown', this.onKey); addEventListener('keyup', this.onKeyUp); addEventListener('blur', this.letGo);
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); const set = getState().settings, next = document.hidden ? null : afterLoss(set.quality, this.quality.level), lighter = next ? ' Graphics will be one step lighter from now on, and you can change that in the settings.' : ''; if (next && next !== set.quality) persist('palmera.settings', { ...set, quality: next }); if (getState().round && !getState().spectating) { try { sessionStorage.setItem('palmera.back', '1'); } catch { /* private mode */ } } setState({ fatal: (getState().round && getState().account ? 'Your device ran short of graphics memory. Your round is kept: reload to go on from the same hole.' : 'Your device ran short of graphics memory. Reload the page to keep playing.') + lighter }); });
  }

  // ------------------------------------------------------------ lifecycle
  async load(): Promise<void> {
    await Promise.all(['600 60px "Barlow Condensed"', '500 30px Barlow', '600 30px Barlow', 'italic 700 60px Barlow', '400 60px Marcellus', '600 60px Caveat'].map((f) => document.fonts?.load(f))).catch(() => undefined);
    this.effects = new Effects(this.stage);
    this.book = new YardageBook(Math.min(8, this.renderer.capabilities.getMaxAnisotropy()));
    this.landed = new LandedBalls(this.stage); this.guide = new AimGuide(this.stage); this.marker = new PlaceMarker(this.stage);
    this.flyer = new Flyer(this.stage); this.grid = new GreenGrid(this.stage); this.ballCam = new BallCam(this.quality.level, (c) => this.onBallCam?.(c), this.pocket);
    this.goalMark = new Marker(this.stage, 'arrow'); this.ping = new Marker(this.stage, 'arrow'); this.lieMark = new Marker(this.stage, 'arrow', 0.9); this.pinMark = new Marker(this.stage, 'flag');
    this.tee = teePeg(); this.replay = new Replay(this.stage, teePeg(), this.res); this.contact = contactShadow();
    this.stage.add(this.book, this.view, this.ball, this.tee, this.contact, this.scars);
    this.lounge = new Showroom(this.renderer, this.quality, this.kit, siteOn(getState().route)); await this.lounge.build((progress, label) => setState({ loading: { progress, label } })); this.lounge.scene.add(this.stage); this.world = this.lounge; this.wipe(); this.nightfall();
    this.dress(getState().profile); this.warmFades();
    this.applySettings(getState().settings);
    this.startAt(this.bay);
    this.setClub(getState().club);
    this.resize(); this.rig.snap();
    setState({ screen: 'menu', loading: { progress: 1, label: 'Ready' } });
    this.lastFrame = performance.now();
    this.renderer.setAnimationLoop(this.frame);
  }
  /** See-through paint is its own program on the graphics card. Built now, so the first fade does not stutter. */
  private warmFades(): void {
    const all = [this.cartModel.fader, this.body!.fader]; for (const f of all) f.set(0.5);
    this.post?.prepare(this.world.scene, this.cam); if (!this.post) this.renderer.compile(this.world.scene, this.cam); for (const f of all) f.set(1);
  }
  /** Dawn, day, dusk or night. In the menu it is the player's own choice and is remembered; in a room it is the room's. */
  setHour(hour: Hour, mine = true): void {
    if (mine) persist('palmera.hour', hour); setState({ hour }); this.relight();
  }
  /** The weather: the player's own choice in the menu, and the game's own while playing. "Surprise me" shows fair weather until it is known. */
  setSky(sky: Sky | 'any', mine = true): void {
    if (mine) { persist('palmera.sky', sky); setState({ skyWanted: sky }); } setState({ sky: sky === 'any' ? 'sunny' : sky }); this.relight();
  }
  private relight(): void { const { hour, sky } = getState(); if (this.world) this.world.setHour(hour, sky); else setLight(hour, sky); this.nightfall(); }
  private nightfall(): void { const dark = getState().hour === 'night', wet = raining(getState().sky); this.audio.night = dark; this.audio.rain = wet; this.wild?.sleep(dark || wet); shineBalls(dark ? 0.16 : 0); }
  /** Spectators, while a tournament round is played and they are wanted. */ private crowd: Gallery | null = null; /** The ball they are watching: in the air, and for a few seconds after it has stopped. */ private sight: { x: number; y: number; z: number; till: number } | null = null;
  private watchers(dt: number): void {
    const s = getState(), want = s.screen === 'playing' && !!s.tour && s.settings.crowd && !!this.round && !!this.world;
    if (!want) { this.crowd?.dispose(); this.crowd = null; return; } if (!this.crowd) { let h = 5; for (const c of s.tour!.id) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0; this.crowd = new Gallery(here.venue, SPECTATORS[this.pocket ? 'phone' : 'desk'][this.quality.level], h, this.audio, this.pocket); this.world!.scene.add(this.crowd.group); }
    const r = this.round!, f = this.mine?.flight && s.phase !== 'address' ? this.mine.flight : null, over = s.mode === 'ball' && s.phase === 'address', up = [f, ...(over ? [] : [...this.remotes.values()].map((o) => (o.flight && Math.hypot(o.state.x - this.me.x, o.state.z - this.me.z) < 90 ? o.flight : null)))].find((o) => o && !o.sim.done), on = here.venue.surface(r.lie.x, r.lie.z);
    if (up) this.sight = { x: up.position.x, y: up.position.y, z: up.position.z, till: this.clock + 4 }; else if (over || (this.sight && this.clock > this.sight.till)) this.sight = null; const eyes = this.sight ?? this.me;
    this.crowd.update(dt, this.cam, { hole: r.hole, lie: r.lie, tee: !r.strokes, putting: on === 'green', hush: over, eyes: { x: eyes.x, z: eyes.z }, ball: this.sight?.y ?? null, flying: !!f, me: this.me, riding: !!s.seat }, [this.me, ...this.others, this.cart]);
  }
  /** A phone or tablet. */ private pocket = isPocket(); /** The canvas itself smooths edges, as it was made to at the start. */ private smooth: boolean;
  private regrading = false;
  /** Another graphics level, there and then: the club, and the course with everyone on it, are built again around the player. */
  private async regrade(): Promise<void> {
    const s = getState(), auto = s.settings.quality === 'auto', level = auto ? detectQuality() : s.settings.quality as QualityLevel; this.adaptive.floor = auto ? 0.62 : 0.78;
    if (!this.lounge || this.regrading || level === this.quality.level || s.screen === 'loading') return; this.regrading = true; const at = this.world === this.lounge ? null : here.venue, screen = s.screen;
    setState({ screen: 'loading', loading: { progress: 0.02, label: `Setting graphics to ${level}` } }); await new Promise((r) => setTimeout(r, 60));
    try {
      this.dropClip(); this.pack(); this.stand?.o.removeFromParent(); this.stand = null; this.lounge.scene.remove(this.stage); this.lounge.dispose(); const { grass, noise, sky } = this.kit; grass?.map.dispose(); noise?.dispose(); sky?.cube.dispose(); sky?.env.dispose(); this.kit = {};
      this.quality = qualityOf(level); this.post?.dispose(); this.post = this.finish(); this.ballCam.grade(level); this.adaptive.reset();
      const part = (from: number, to: number) => (f: number) => setState({ loading: { progress: from + (to - from) * f, label: `Setting graphics to ${level}` } });
      here.venue = LOUNGE; this.lounge = new Showroom(this.renderer, this.quality, this.kit, siteOn(getState().route)); await this.lounge.build(part(0.02, at ? 0.25 : 1));
      if (at) { here.venue = at; await this.construct(part(0.25, 1)); this.focus(); } else { this.lounge.scene.add(this.stage); this.world = this.lounge; this.walkInto(this.room); this.nightfall(); this.warm(); }
    } catch (e) { console.error(e); setState({ fatal: 'The scenery could not be built. Reload the page to try again.' }); return; } finally { this.regrading = false; }
    if (this.disposed) return; this.resize(); this.lastFrame = performance.now(); setState({ screen }); void this.regrade(); // in case it was changed again meanwhile
  }
  private finish(): Post | null { const p = this.quality.post; return p ? new Post(this.renderer, p.samples, p.taps) : this.smooth ? null : new Post(this.renderer, 2, 1, true); }
  /**
   * Draws everything there is once, very small and behind the loading screen, whether in view or not. Shapes and pictures only go to the
   * graphics card when first drawn, and a phone that has to take a dozen golfers the first time the player turns round stops for a fifth of a second.
   */
  private warm(): void {
    const { scene } = this.world, culled: THREE.Object3D[] = [], hidden: THREE.Object3D[] = [], r = this.renderer;
    scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
    try { if (this.post) this.post.render(scene, this.cam, 64, 36, 'drone'); else { r.setViewport(0, 0, 64, 36); r.render(scene, this.cam); } } finally { for (const o of culled) o.frustumCulled = true; for (const o of hidden) o.visible = false; }
  }
  private thin = new WeakMap<THREE.Object3D, { level: Lightness; done: boolean }>(); private round12 = 0;
  /** Everybody and every cart in a shape that suits how large they are on the screen. `until`: how long new shapes may be made, in the clock of the page. */
  private lightenAll(until: number): void {
    if (this.world === this.lounge) return; const cam = this.cam, tall = this.renderer.getDrawingBufferSize(SIZE).y / (2 * Math.tan((cam.fov * Math.PI) / 360)); this.round12 = (this.round12 + 1) % 12; let i = 0;
    const one = (o: THREE.Object3D | null | undefined, fixed?: Lightness) => {
      if (!o || (!o.visible && fixed === undefined)) return; let t = this.thin.get(o); if (!t) this.thin.set(o, t = { level: 0, done: true });
      const level = fixed ?? lightnessAt(tall / Math.max(0.3, o.getWorldPosition(THERE).distanceTo(cam.position)), t.level); if (level === t.level && t.done && i++ % 12 !== this.round12) return; // looked over now and then, for a hand that closed or a club that was changed
      t.level = level; t.done = lighten(o, level, until);
    };
    for (const r of this.remotes.values()) { one(r.avatar); one(r.cart); } one(this.cartModel); for (const o of this.staff?.group.children ?? []) one(o); for (const o of this.crowd?.group.children ?? []) one(o);
    // On a phone the player's own shadow, and the golfer in the small window, need no more than this either.
    if (this.pocket && this.body) { one(this.body, { all: undefined, feet: 0, shadow: 1 }[this.body.shown] as Lightness | undefined); if (this.replay.actor) one(this.replay.actor, 1); }
  }
  private staff: Staff | null = null; private wild: Animals | null = null;
  /** Where the menu lives. */ private lounge!: Showroom; /** The course or range last played on. It is not drawn from the menu. */ private out: World | null = null;
  /** Which room of the clubhouse the menu is in. A cart is always shown outside, under the porch. */ private room: Room = 'lobby';
  walkInto(room: Room): void { this.room = room; this.lounge?.enter(this.stand?.key.startsWith('["cart"') ? 'porch' : room); }
  private wipe(): void {
    for (const f of this.flights) f.dispose(); this.flights.clear(); this.up = null; this.closeClip(); this.grid.hide(); this.landed.clear(); this.ping.hide(); this.pinged = null; this.scars.clear(); this.divots = new Divots(this.scars); this.tracks = new Tracks(this.scars);
  }
  /** Throws the course away. */
  private pack(): void { this.crowd?.dispose(); this.crowd = null; if (this.staff) this.staff.dispose(); if (this.out) { this.out.scene.remove(this.stage); this.out.dispose(); } this.staff = this.wild = this.out = null; }
  /** Back in the club. A phone gives the memory of the course back; a computer keeps it, so the next round there starts at once. */
  private goHome(): void { this.wipe(); this.crowd?.dispose(); this.crowd = null; here.venue = LOUNGE; if (this.quality.level === 'low') this.pack(); this.lounge.scene.add(this.stage); this.world = this.lounge; this.lounge.back(); this.nightfall(); }
  /** Build a venue and move everyone into it. The one before is thrown away: a phone cannot hold both. */
  private async openVenue(id: VenueId): Promise<void> {
    here.venue = venueOf(id, this.round?.route ?? getState().route);
    const route = id === 'course' ? this.round?.route ?? getState().route : undefined, tell = (progress: number, label: string) => setState({ screen: 'loading', loading: { progress, label, route } });
    if (this.world !== this.lounge && this.world?.venue === here.venue) { await this.stockUp(tell, 0); return; }
    if (this.out?.venue === here.venue) { const { hour, sky } = getState(); this.out.scene.add(this.stage); this.world = this.out; this.out.setHour(hour, sky, true); this.nightfall(); if (await this.stockUp(tell, 0)) this.warm(); return; }
    tell(0.02, here.venue.site === 1 ? 'Heading for the cliffs' : here.venue.site === 2 ? 'Heading for the pines' : here.venue.site === 3 ? 'Heading for the links' : here.venue.site === 4 ? 'Heading for the lagoon' : here.venue.site === 5 ? 'Heading for the sandhills' : here.venue.site === 6 ? 'Heading over the railway' : id === 'course' ? 'Heading for the hills' : 'Warming up'); await new Promise((r) => setTimeout(r, 0));
    this.pack(); this.wipe(); await this.construct((progress, label) => tell(progress * 0.62, label), tell);
  }
  /** The nine that is about to be played, first hole first. */
  private nine(): number[] { const from = this.round && !this.round.done ? this.round.hole : ROUTES[getState().route].first, first = from - (from % 9); return Array.from({ length: 9 }, (_, i) => first + ((from - first + i) % 9)); }
  /** Makes all the land and every page of the yardage book for that nine, so that none of it has to be made during play. Says whether there was anything to do. */
  private async stockUp(tell: (f: number, label: string) => void, from: number): Promise<boolean> {
    if (here.venue.id !== 'course') return false; const holes = this.nine(), world = this.world, breathe = () => new Promise((r) => setTimeout(r, 0)); let did = false;
    for (const [i, h] of holes.entries()) for (let f = world.stock(h, 90); f < 1; f = world.stock(h, 90)) { did = true; tell(from + (0.92 - from) * ((i + f) / 9), `Walking hole ${(h % 18) + 1}`); await breathe(); if (this.disposed) return did; }
    this.print(0); for (let n = 0; waiting(); n++) { work(90); if (did || n > 1) { did = true; tell(0.92 + 0.05 * (1 - 0.94 ** n), 'Printing the yardage book'); } await breathe(); if (this.disposed) return did; }
    return did;
  }
  private async construct(progress: (f: number, label: string) => void, after = progress): Promise<void> {
    const world = new World(this.renderer, this.quality, here.venue, this.kit); await world.build(progress);
    this.staff = new Staff(here.venue, this.quality.avatarShadows, this.audio); postScores(getState().roster); this.wild = here.venue.site === 6 ? new SteelLife(here.venue, this.audio, this.quality.level === 'low') : here.venue.site === 5 ? new SandsLife(here.venue, this.audio, this.quality.level === 'low') : here.venue.site === 4 ? new LagoonLife(here.venue, this.audio, this.quality.level === 'low') : here.venue.site === 3 ? new LinksLife(here.venue, this.audio, this.quality.level === 'low') : here.venue.site === 2 ? new PineLife(here.venue, this.audio, this.quality.level === 'low') : here.venue.site ? new HeadLife(here.venue, this.audio, this.quality.level === 'low') : new Wildlife(here.venue, this.audio, this.quality.level === 'low');
    world.scene.add(this.stage, this.staff.group, this.wild.group); this.world = this.out = world; this.nightfall();
    if (!this.regrading) { const p = here.venue.start(this.bay, this.round ? ROUTES[this.round.route].first : 0); this.cam.position.set(p.x, here.venue.height(p.x, p.z) + 1.7, p.z); this.cam.rotation.set(-0.1, -p.yaw * DEG, 0); this.cam.updateMatrixWorld(); } world.settle(this.cam);
    await this.stockUp(after, after === progress ? 0.92 : 0.62); if (this.disposed) return; after(0.97, 'Setting the flags'); await new Promise((r) => setTimeout(r, 0)); world.settle(this.cam);
    this.recast(); this.post?.prepare(world.scene, this.cam); if (!this.post) this.renderer.compile(world.scene, this.cam); this.lightenAll(Infinity); this.warm();
    this.book.turnTo(this.bookData); this.book.warm(this.renderer, this.bookData);
    // One look through the rangefinder, so that the first one in play finds everything far off already on the graphics card.
    { const { fov } = this.cam; this.cam.fov = 14; this.cam.updateProjectionMatrix(); world.settle(this.cam); this.warm(); this.cam.fov = fov; this.cam.updateProjectionMatrix(); world.settle(this.cam); }
    // Last, the first view at its real size, a few times over and still out of sight, until the device draws it at an even pace.
    after(0.98, 'Teeing it up'); this.resize(); const until = performance.now() + 1500; let even = 0; for (let i = 0, last = Infinity; i < 14 && even < 3 && performance.now() < until && !this.disposed; i++) {
      const t = performance.now(); if (this.post) this.post.render(world.scene, this.cam, this.res.x, this.res.y, 'main', true); else this.renderer.render(world.scene, this.cam);
      await new Promise<void>((r) => { let once = () => { once = () => undefined; r(); }; requestAnimationFrame(() => once()); setTimeout(() => once(), 120); }); const took = performance.now() - t; even = took < last * 1.35 && took < 90 ? even + 1 : 0; last = Math.max(took, 12);
    }
    after(1, 'Teeing it up');
  }
  // ------------------------------------------------------------ feelings
  private felt = -1e9;
  /** Clap, cheer, sulk or crash out. Everyone near sees and hears it; on foot you step back to see yourself. */
  emote(e: Emote): void {
    const s = getState(); if (s.screen !== 'playing' || this.rig.mode === 'intro' || this.rig.pressing || s.practice) return; this.audio.unlock();
    if (s.seat) { toast('Get out of the cart first'); return; } this.getUp(); if (s.tool !== 'none') this.setTool('none'); if (this.clock - this.felt < EMOTE_GAP_MS / 1000) return;
    this.felt = this.clock; this.net.send({ t: 'emote', e }); this.letGo(); this.stopWatching(); this.sound(e, null, s.profile.outfit.figure === 'female'); this.body?.perform(e); if (s.mode === 'ball') toast(EMOTE_NAMES[e]);
  }
  private sound(e: Emote, at: Spot | null, her: boolean): void { if (e === 'clap') this.audio.applaud(at, 1, 2.4); else if (e === 'cheer') this.audio.hooray(at, her); else if (e === 'sad') this.audio.voice('aww', at, 0.3, 0.35); }
  /** A club brought down on the turf in temper leaves its mark. */
  private slam(a: Avatar): void {
    const p = a.slamSpot(new THREE.Vector3()), on = here.venue.surface(p.x, p.z), y = groundHeight(p.x, p.z), at = { x: p.x, y, z: p.z }, d = p.clone().sub(a.position).setY(0).normalize(), sand = on === 'sand' || on === 'beach', hard = on === 'path' || on === 'water';
    this.audio.play(sand ? 'sand' : hard ? 'trunk' : 'slam', { at, gain: 0.5, air: 0.08, carry: 9, reach: 45 }); this.audio.voice('grunt', a.position, 0.24);
    if (sand) this.effects.strike(at, [d.x, d.z], false, 0.7, true); else if (!hard) { this.effects.slam(at); this.divots.dent(at, [d.x, d.z]); }
  }
  /** People working nearby enjoy a good one. */
  private applause(card: { quality: number; club: ClubId }, from: Spot, who: () => Spot): void { if (card.quality > 0.83 && card.club !== 'PT') this.claps.push({ at: this.clock + 1.1, x: from.x, z: from.z, who }); }
  private claps: { at: number; x: number; z: number; who: () => Spot }[] = [];
  /** What the player hears depends on where they are. */
  private around: Around = { water: 1e3, sea: 1e3, wind: 0, trees: 0.5 }; private aroundNext = 0;
  private listen(): void {
    const c = this.cam.position; if (this.clock > this.aroundNext) {
      this.aroundNext = this.clock + 0.6; const v = here.venue; let sea = 1e3; for (const r of [25, 60, 120, 220, 360]) for (let a = 0; a < 6.2 && sea > r; a += 0.785) if (v.height(c.x + Math.sin(a) * r, c.z + Math.cos(a) * r) < (v.id === 'course' ? 0 : -15)) sea = r;
      this.around = v === LOUNGE ? { water: 1e3, sea: this.lounge.room === 'porch' ? 130 : 1e3, wind: 0, trees: 0 } : { water: v.id === 'course' ? poolAt(c.x, -c.z)?.sdf ?? 1e3 : Math.hypot(c.x - POND.x, c.z + POND.d) - Math.min(POND.rx, POND.rd), sea, wind: this.windNow().speed, trees: Math.min(1, v.trunksNear(c.x, c.z).length / 5), place: v.site ?? 0 };
    }
    this.audio.listen(c.x, c.z, -this.yawOf(), this.around);
  }
  private yawOf(): number { const d = this.cam.getWorldDirection(LOOK); return Math.abs(d.y) > 0.97 ? -getState().aim * DEG : Math.atan2(-d.x, -d.z); }

  dispose(): void {
    Marker.clear();
    this.disposed = true;
    this.renderer.setAnimationLoop(null); this.input.dispose(); this.pointer.dispose(); removeEventListener('wheel', this.onWheel); this.net.leave();
    this.sized.disconnect(); removeEventListener('keydown', this.onKey); removeEventListener('keyup', this.onKeyUp); removeEventListener('blur', this.letGo);
    this.post?.dispose(); this.renderer.dispose();
  }

  async play(mode: JoinMode | 'solo', profile: Profile, venue: VenueId, code?: string, rules?: Rules, watch = false, tour?: string): Promise<void> {
    // Signed in, even a round alone goes through the server, so that it counts.
    const me = getState().account; if (mode === 'solo' && me) mode = 'alone';
    if (getState().keyed && !me && mode !== 'code' && venue === 'course') { setState({ menuError: 'The courses are for members. Guests can play on the driving range.' }); return; }
    if (me) { keep({ look: lookOf(profile), ...(profile.name !== me.name ? { name: profile.name } : {}) }); await flush().catch(() => undefined); }
    persist('palmera.profile', profile);
    setState({ profile, joining: true, menuError: null });
    this.audio.unlock(); void goSideways();
    this.dress(profile);
    this.rig.side = handSign(profile.hand);
    this.net.sky = getState().skyWanted;
    try {
      if (mode !== 'solo') { await opened(); await this.net.join(mode, profile, venue, getState().hour, getState().route, code, rules, watch, tour); }
      else if (rules && venue === 'course' && (rules.bots.length || rules.format !== 'stroke')) await this.net.joinLocal(profile, venue, getState().hour, getState().route, rules, watch);
      else { here.venue = venueOf(venue, getState().route); this.day.sky = settled(getState().skyWanted); this.setSky(venue === 'course' ? this.day.sky! : 'sunny', false); this.setRound(venue === 'course' ? newRound(this.bay, getState().route) : null); setState({ spectating: false, room: null, shots: 0, best: 0, roster: [] }); }
    } catch (e) { setState({ joining: false, menuError: e instanceof NotNow ? null : (e as Error).message }); return; }
    if (this.disposed) return;
    const at = here.venue.id, choice = mode === 'code' ? at : venue; if (!tour) { persist('palmera.venue', choice); persist('palmera.route', getState().route); }
    try { await this.openVenue(at); } catch (e) { console.error(e); setState({ fatal: 'The scenery could not be built. Reload the page to try again.' }); return; }
    if (this.disposed) return;
    this.lastFrame = performance.now(); this.resize();
    setState({ venue: at, seat: null, shape: 'Straight', loft: 1, loose: false, joining: false, screen: 'playing', phase: 'address', mode: 'walk', aiming: false, current: null, history: [] });
    this.startAt(this.bay);
    this.refreshRoster();
    if (isTurned()) toast('Turn your phone sideways to play'); const went = this.round && !this.round.done && (this.round.strokes || played(this.round)); if (getState().spectating || went) this.goToBall();
    if (went && this.round) setState({ written: [...this.round.scores] }); // holes from an earlier sitting are already on the card
    this.showcase(null); this.showOff(false); this.rig.intro(); this.pointer.grab(); if (at === 'range') toast('Putting green on your right, chipping green on your left'); if (at === 'course' && this.day.sky && this.day.sky !== 'sunny') { const [, name, note] = SKIES.find(([k]) => k === this.day.sky)!; toast(`${name}. ${note}`); }
  }
  leave(): void {
    if (getState().room) history.replaceState(null, '', location.pathname);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    this.setGoal(null); this.recallDrone(); setState({ lifted: null }); this.setSky(getState().skyWanted); this.net.leave(); this.clearRemotes(); this.mine = this.up = null; this.closeClip(); this.setRound(null); this.ping.hide(); this.pinged = null; this.music = null; this.speaker.stop(); this.pending = null;
    setState({ screen: 'menu', spectating: false, tour: null, earned: null, game: null, myId: 'me', tunable: null, privately: false, seat: null, cartNear: null, loose: false, room: null, roster: [], current: null, history: [], shots: 0, best: 0, phase: 'address', watching: null, tool: 'none', practice: false, rehearsal: null, mode: 'walk', aiming: false });
    this.pointer.let(); this.letGo(); this.getUp(false); setState({ chairNear: null }); this.rig.riding = false; this.body?.stand(); this.rig.stepBack = 0; this.book.show(false); this.goHome(); this.setAim(0); this.startAt(this.bay); this.showOff(true);
    this.onLive?.(null); void this.refresh();
  }
  /** An update never interrupts a game. Back at the menu, a page from before it starts afresh. */
  private async refresh(): Promise<void> {
    if (import.meta.env.VITE_SOLO === '1' || !import.meta.env.PROD) return; const mine = document.querySelector<HTMLScriptElement>('script[type=module][src]')?.src; if (!mine) return;
    try { const now = /assets\/index-[\w-]+\.js/.exec(await (await fetch(location.pathname, { cache: 'no-store' })).text())?.[0]; if (now && !mine.endsWith(now) && getState().screen === 'menu' && !getState().joining) location.reload(); } catch { /* offline: next time */ }
  }

  // ------------------------------------------------------------ player options
  setClub(want: ClubId, magnet = false): void {
    const id = magnet ? want : this.nearest(want);
    if (getState().phase === 'swinging') return;
    if (getState().phase === 'result') this.nextBall(true);
    setState({ club: id, magnet, rehearsal: null });
    this.view.setClub(id); this.body?.setClub(id);
    this.placeBall(); this.planKey = '';
    this.net.send({ t: 'set', club: id });
  }
  /** This club, or if it was left at home the one that goes most nearly as far. */
  private nearest(id: ClubId): ClubId { const mine = carried(this.myClubs); return mine.includes(id) ? id : mine.filter((c) => c !== 'PT').reduce((a, b) => (Math.abs(CLUB_DISTANCE[b] - CLUB_DISTANCE[id]) < Math.abs(CLUB_DISTANCE[a] - CLUB_DISTANCE[id]) ? b : a)); }
  /** The owner's trick clubs are in the bag, and this is a round it may be used in. */ get tricky(): boolean { return !!this.myClubs?.magnet && !!this.round && !getState().tour; }
  cycleClub(step: number): void {
    const trick = this.tricky ? TRICKS.map((t) => `${t.club}!`) : [], mine: string[] = [...carried(this.myClubs), ...trick], i = mine.indexOf(getState().club + (getState().magnet ? '!' : '')), to = mine[(i + step + mine.length) % mine.length];
    this.setClub(to.replace('!', '') as ClubId, to.endsWith('!'));
  }
  /** Whether the trick clubs hole out, or put the ball where it is wanted most. */
  setIntoHole(on: boolean): void { setState({ intoHole: on }); try { localStorage.setItem('palmera.intoHole', JSON.stringify({ on })); } catch { /* private mode */ } }
  /** Back to the sensible line: down the range, or along the hole. */
  aimStraight(): void { this.setAim(getState().line); }
  /** Plan a curve: the aim shows it, and the swing track tilts to the line that makes it. */
  setShape(shape: PlannedShape): void { if (getState().phase !== 'swinging') setState({ shape, rehearsal: null }); }
  cycleShape(step = 1): void { const n = SHAPES.length; this.setShape(SHAPES[(SHAPES.indexOf(getState().shape) + step + n) % n]); }
  /** The angle the ball is sent off at, as a share of the club's own: lower for a stinger under the wind, higher for a shot that stops where it lands. */
  setLoft(loft: number): void { if (getState().phase !== 'swinging' && loft !== getState().loft) { setState({ loft, rehearsal: null }); this.planKey = ''; } }
  /** Set it in degrees. */
  /** The player's own clubs. */ private get myClubs(): Clubs | undefined { return getState().profile.kit; }
  setAngle(deg: number): void { this.setLoft(loftFor(getState().club, deg, this.myClubs)); }
  /** A degree up or down. */
  tiltBy(step: number): void { const { club, loft } = getState(); if (club === 'PT') { toast('A putt stays on the ground'); return; } this.setLoft(loftStep(club, loft, step, this.myClubs)); }
  setAim(deg: number): void {
    const aim = wrapAim(Math.round(deg * 10) / 10);
    this.rig.aim = aim;
    if (aim === getState().aim) return;
    setState({ aim });
    // Batch while turning; others only need a few updates a second.
    if (!this.aimTimer) this.aimTimer = window.setTimeout(() => { this.aimTimer = 0; this.net.send({ t: 'set', aim: getState().aim }); }, 150);
  }
  applySettings(s: Settings): void {
    const relabel = getState().settings.units !== s.units; persist('palmera.settings', s);
    setState({ settings: s }); keep({ settings: s }); if (relabel) { this.out?.relabel(); this.planKey = ''; if (this.pinged) this.ping.text(farText(this.pinged.distance), this.pinged.kind === 'flag' ? 'Flag' : ''); if (getState().tool === 'book') this.book.redraw(this.bookData); }
    void this.regrade(); this.audio.setMuted(!s.sound); this.audio.setAmbience(s.ambience);
    this.pointer.sensitivity = s.mouse; this.rig.zoom = s.ballCam; this.rig.third = s.third; this.rig.height = s.height;
    this.view.setEye(this.rig.layout(this.cam.aspect));
  }
  setHand(hand: 'left' | 'right'): void {
    if (getState().phase === 'swinging') return;
    const profile = { ...getState().profile, hand };
    persist('palmera.profile', profile);
    setState({ profile }); keep({ look: lookOf(profile) });
    this.dress(profile); this.rig.side = handSign(hand);
    this.net.send({ t: 'set', hand });
  }
  watch(id: string): void {
    const r = this.remotes.get(id);
    if (!r || getState().watching === id) { this.stopWatching(); return; }
    this.setTool('none');
    if (this.rig.mode === 'follow') this.nextBall();
    this.rig.watch(r.avatar.focusPoint(new THREE.Vector3()));
    setState({ watching: id });
  }
  private stopWatching(): void { if (getState().watching) setState({ watching: null }); if (this.rig.mode === 'watch') this.rig.rest(); }

  // ------------------------------------------------------------ yardage book and rangefinder
  private asPlayer(p: Profile): PlayerState { return { ...p, id: 'me', name: p.name || 'Golfer', bay: this.bay, club: getState().club, aim: getState().aim, shots: 0, best: 0, connected: true, handicap: null, cart: this.cart, seat: null, round: null, x: 0, z: 0, yaw: 0, lift: 0, ball: null, music: null }; }
  /** Dress the first-person arms and the body that casts the player's own shadow. */
  private dress(p: Profile): void {
    this.view.setProfile(p); this.book.setProfile(p); dyeBall(this.ball, ballOf(p.stuff)); dyeTee(this.tee, p.stuff?.tee); this.replay.dye(p.stuff);
    if (this.body) { this.stage.remove(this.body); this.body.dispose(); }
    if (this.cartModel) this.cartModel.recolor(p.cartColour, p.kit, p.stuff); else { this.cartModel = new CartModel(p.cartColour, this.cart, this.quality.avatarShadows, p.kit, p.stuff); this.stage.add(this.cartModel); }
    this.body = new Avatar(this.asPlayer(p), true, true); this.body.onBeat = () => this.slam(this.body!);
    this.body.visible = false; this.showOff(getState().screen !== 'playing');
    this.stage.add(this.body);
  }
  private get bookData(): BookData { const atBall = getState().mode === 'ball'; return { venue: here.venue.id, site: here.venue.site ?? 0, hole: this.round && !this.round.done ? this.round.hole : null, from: atBall ? this.spot : this.round && !this.round.done ? this.round.lie : { x: this.me.x, z: this.me.z }, atBall: atBall || !!(this.round && !this.round.done), own: this.own, mark: this.mark, kit: this.myClubs, wet: this.wet }; }
  /** Marked in the yardage book. */ private mark: Spot | null = null; /** To be aimed at when the next ball goes down. */ private planned: Spot | null = null;
  private unmark(): void { this.mark = null; if (getState().note) setState({ note: null }); }
  setTool(tool: 'none' | 'book' | 'scope' | 'drone'): void {
    const s = getState(); if (tool === 'drone' && !this.pilot) return;
    if (s.screen !== 'playing' || this.rig.mode === 'intro' || s.phase === 'swinging' || (s.phase === 'address' && this.rig.pressing)) return;
    if (tool === s.tool) tool = 'none';
    if (tool === s.tool) return;
    if (tool !== 'none') { this.setPractice(false); this.stopWatching(); if (s.phase !== 'address') { this.nextBall(); if (getState().phase !== 'address') return; } this.letGo(); }
    if (s.tool === 'scope') this.lowerScope();
    setState({ tool, aiming: false });
    this.unmark(); if (tool === 'book') this.book.turnTo(this.bookData); this.book.show(tool === 'book', this.bookData);
    if (tool === 'drone' && !this.flyer.up) { const from = s.seat ? this.cart : this.me; this.flyer.launch(from.x, from.z, s.mode === 'ball' ? s.aim * DEG : this.rig.walkYaw); setState({ drone: { rec: null, saving: false, track: false } }); }
    if (s.tool === 'drone') { this.rig.snap(); this.world.light(this.me.x, this.me.z); }
    this.resize();
    if (tool === 'book' || tool === 'scope') this.audio.page();
    if (tool === 'scope') {
      // Raise it at the height of whichever flag is closest to where the player is already looking.
      const from = this.rig.standing(new THREE.Vector3()), a = s.mode === 'walk' ? this.rig.walkYaw : s.aim * DEG;
      let pitch = -0.05, off = Infinity;
      for (const t of this.round ? [pinOf(this.round.hole)] : here.venue.targets) {
        const dx = t.x - from.x, dz = -t.d - from.z, turn = Math.atan2(dx, -dz) - a, gap = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
        if (gap < off && (this.round || t.distance >= 50)) { off = gap; pitch = Math.atan2(groundHeight(t.x, -t.d) + 1.4 - from.y, Math.hypot(dx, dz)); }
      }
      this.pinged = null; this.onRange?.(null);
      this.rig.scope(a, pitch); this.zoomScope(1);
    }
  }
  /** Hold the yardage book closer (above 1) or further off. */
  zoomBook(by: number): void { if (getState().tool === 'book') this.book.zoom(by, 0, 0); }
  /** The plans in the yardage book for the hole being played and its nine, worked out ahead of time so that the book opens at once. */
  private printed = -1;
  private print(ms: number): void {
    if (here.venue.id !== 'course') return; const site = here.venue.site ?? 0, hole = this.round && !this.round.done ? this.round.hole : this.printed >= 0 && siteOf(this.printed) === site ? this.printed : ROUTES[getState().route].first;
    if (hole !== this.printed && siteOf(hole) === site) { this.printed = hole; prepare(plansFor(site, hole)); }
    const key = work(ms); if (key && getState().tool === 'book') this.book.finished(key, this.bookData);
  }
  /** In quiet moments: the pages of the book, and the land of the hole after this one if it was not made before play. */
  private ahead(): void {
    this.print(getState().tool === 'book' ? 7 : 1.5); const r = this.round; if (waiting() || !r || r.done || this.world === this.lounge || getState().tool !== 'none' || this.up) return;
    if (this.world.stock(r.hole, 1.5) === 1 && r.hole < ROUTES[r.route].last) this.world.stock(r.hole + 1, 1.5);
  }
  /** Zoom the rangefinder in (above 1) or out. */
  zoomScope(by: number): void { if (getState().tool !== 'scope') return; this.rig.times = clamp(this.rig.times * by, SCOPE_MIN, SCOPE_MAX); this.onZoom?.(this.rig.times); }
  /** Put the rangefinder away, facing whatever was pinged last. */
  private lowerScope(): void {
    const at = this.pinged?.at, bearing = (x: number, z: number) => (at ? Math.atan2(at.x - x, z - at.z) : this.rig.scopeYaw);
    if (getState().mode === 'ball') this.setAim(bearing(this.spot.x, this.spot.z) / DEG); else { this.rig.walkYaw = bearing(this.me.x, this.me.z); this.rig.walkPitch = -0.1; }
    this.rig.rest();
  }
  /** Pencil a spot on the open map and work out the shot to it. */
  private markBook(hit: NonNullable<ReturnType<YardageBook['touch']>>): void {
    const { map, x, z } = hit, pin = map.pin, onFlag = pin && Math.hypot(pin.x - x, pin.z - z) * map.k < 20, p = onFlag ? { ...pin } : { x, z }, from = map.from, v = here.venue;
    const metres = Math.hypot(p.x - from.x, p.z - from.z), rise = v.height(p.x, p.z) - v.height(from.x, from.z), plays = onFlag || v.surface(p.x, p.z) === 'green' ? playsTo(v, from, p.x, p.z, { kit: this.myClubs, wet: this.wet }) : playsLike(metres, rise), on = map.tee ? 'tee' : v.surface(from.x, from.z), putt = on === 'green' && v.surface(p.x, p.z) === 'green';
    let club: ClubId = 'PT', size = 1, short = 0;
    if (putt) size = clamp(puttSize(metres + 0.3, this.myClubs, this.wet), 0.05, 1);
    else {
      const reach = (c: ClubId) => distanceOf(c, this.myClubs) * (1 - (map.tee ? 0 : lieAt(v, from.x, from.z, c)?.loss ?? 0) / 100);
      // The shortest club that gets there, or the longest one that can be used from here.
      const can = CLUBS.filter((c) => carried(this.myClubs).includes(c.id) && c.kind !== 'putter' && (c.kind !== 'driver' || on === 'tee' || !this.round) && (c.kind !== 'wood' || !this.round || on === 'tee' || on === 'fairway')).sort((a, b) => reach(a.id) - reach(b.id)), best = can.find((c) => reach(c.id) >= plays - 2) ?? can[can.length - 1];
      club = best.id; size = clamp(plays / reach(club), 0.05, 1); short = Math.max(0, plays - reach(club) - 2);
    }
    this.mark = p; this.book.redraw(this.bookData); this.audio.lock();
    setState({ note: { metres, plays, rise, club, size, short, left: pin && !onFlag ? Math.hypot(pin.x - p.x, pin.z - p.z) : null, surface: onFlag ? 'flag' : v.surface(p.x, p.z), mine: !map.tee } });
  }
  /** Close the book ready to play the shot marked in it. */
  playMark(): void {
    const n = getState().note, p = this.mark; if (!n?.mine || !p) return; this.setTool('none'); if (getState().tool !== 'none') return;
    if (getState().mode === 'ball') this.takeAim(p, n.club, n.size); else { this.planned = p; this.plannedShot = { club: n.club, size: n.size }; this.setClub(n.club); toast(`${getClub(n.club).name} ready. It is aimed there when you play your shot`); }
  }
  private plannedShot: { club: ClubId; size: number } | null = null;
  private takeAim(p: Spot, club: ClubId, size: number): void { this.setClub(club); this.size = size; this.planKey = ''; this.setAim(Math.atan2(p.x - this.spot.x, this.spot.z - p.z) / DEG); }
  /** Tap a map in the book to measure a shot, or elsewhere to turn the page. Click with the rangefinder up to measure exactly what was clicked. */
  private toolTap(x: number, y: number): void {
    if (getState().tool === 'book') {
      const hit = this.book.touch((x / this.canvas.clientWidth) * 2 - 1, 1 - (y / this.canvas.clientHeight) * 2, this.cam); if (hit) { this.markBook(hit); return; }
      this.turnPage(x < this.canvas.clientWidth * 0.4 ? -1 : 1); return;
    }
    const centred = this.pointer.locked, dir = this.cam.getWorldDirection(new THREE.Vector3());
    if (!centred) dir.set((x / this.canvas.clientWidth) * 2 - 1, 1 - (y / this.canvas.clientHeight) * 2, 0.5).unproject(this.cam).sub(this.cam.position).normalize();
    this.measure(dir);
    if (!centred) this.rig.scope(Math.atan2(dir.x, -dir.z), Math.asin(dir.y));
  }
  /** Fire the laser along `dir`. The reading stays up, and stays marked out there, until the next one. */
  private measure(dir: THREE.Vector3): void {
    const atBall = getState().mode === 'ball', from = atBall ? this.ball.position : new THREE.Vector3(this.me.x, floorAt(here.venue, this.me.x, this.me.z), this.me.z), r = laser(here.venue, this.cam.position, dir, from, { kit: this.myClubs, wet: this.wet });
    this.onRange?.(r); this.audio.lock();
    if (r.kind === 'none') { this.pinged = null; this.ping.hide(); return; }
    this.pinged = r; this.ping.text(farText(r.distance), r.kind === 'flag' ? 'Flag' : ''); this.ping.put(r.at.x, r.at.y + (r.kind === 'flag' ? r.target.stick + 0.2 : 0.1), r.at.z);
    try { navigator.vibrate?.(35); } catch { /* not allowed here */ }
  }
  turnPage(step: number): void { if (getState().tool === 'book') { this.unmark(); this.book.flip(step, this.bookData); this.audio.page(); } }

  /** Good full swings feed the pencilled averages in the yardage book. */
  private pencil(card: ShotCard): void {
    if (card.club === 'PT' || card.carry === null || (this.round && !['tee', 'fairway'].includes(here.venue.surface(this.spot.x, this.spot.z))) || card.power < 0.88 || card.quality < 0.6) return;
    const o: OwnDistance = this.own[card.club] ?? { average: 0, shots: 0 }, n = Math.min(o.shots + 1, 20);
    this.own = { ...this.own, [card.club]: { average: o.average + (card.carry - o.average) / n, shots: n } };
    persist('palmera.distances', this.own);
  }

  // ------------------------------------------------------------ playing as a group
  /** Why the player has to wait before hitting, if they do. */
  hold(): string | null { const s = getState(); return this.net.status === 'online' ? mustWait(s.game, this.meId, this.round, (id) => this.remotes.get(id)?.state.name ?? 'someone else') : null; }
  /** With only computer golfers for company there is no need to watch every ball land. */
  hurry(): void { if (!this.alone || !this.hold()) return; for (const f of this.flights) f.fastForward(60); this.net.send({ t: 'skip', ahead: true }); }
  // ------------------------------------------------------------ the music in the carts
  private speaker = new Speaker(this.audio, () => (performance.now() - this.day.dawn) / 1000); private music: Music | null = null;
  /**
   * From a seat in a cart with a television the video is laid over its screen; YouTube lets nobody draw it into the picture. It is the
   * same window as ever, only moved, so it costs nothing more. Whenever the screen is out of sight, or too small to be allowed, it goes back.
   */
  /** The glass of a cart's TV is too small on a phone for YouTube, and a picture that follows the drive is hard work for it: there the window keeps still. */
  private phone = isPhone(); private riding: boolean | null = null; foldTube(on: boolean): void { setState({ tubeFolded: on }); }
  private screened: HTMLElement | null = null; private offTv = 0; private glass = [0, 1, 2, 3].map(() => new THREE.Vector3());
  private pinVideo(dt: number): void {
    const s = getState(), ride = s.screen === 'playing' && s.seat && s.heard?.key.startsWith(`${s.seat === 'me' ? this.meId ?? 'me' : s.seat}|`) ? (s.seat === 'me' ? this.cartModel : this.remotes.get(s.seat)?.cart) : null, aboard = !!ride?.tv, car = !s.settings.third && s.tool === 'none' && !this.phone ? ride : null, el = car?.tv ? this.speaker.window : null; let m: string | null = null;
    if (el && car?.tv) {
      const w = this.canvas.clientWidth, h = this.canvas.clientHeight, p = car.tv.corners(this.glass), front = p.every((v) => LOOK.copy(v).applyMatrix4(this.cam.matrixWorldInverse).z < -0.05); for (const v of p) { v.project(this.cam); v.set(((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h, 0); }
      const mx = (p[0].x + p[2].x) / 2, my = (p[0].y + p[2].y) / 2; if (front && p[0].distanceTo(p[1]) >= 200 && mx > 0 && mx < w && my > 0 && my < h) m = ontoQuad(480, 270, p);
    }
    if (this.phone && !!ride !== this.riding) { this.riding = !!ride; setState({ tubeFolded: !ride }); }
    this.offTv = m ? 0 : this.offTv + dt; const tv = m ? car!.tv! : null; if (this.screened && (this.screened !== el ? true : !m && (!aboard || this.offTv > 0.5))) { delete this.screened.dataset.tv; this.screened = null; }
    if (m && el) { if (this.screened !== el) { el.dataset.tv = ''; this.screened = el; } el.style.setProperty('--tv', m); } for (const c of [this.cartModel, ...[...this.remotes.values()].map((r) => r.cart)]) if (c?.tv) c.tv.covered = c.tv === tv; if (s.tubeAboard !== aboard) setState({ tubeAboard: aboard });
  }
  private get booms() { return [{ id: this.meId ?? 'me', name: 'Your cart', own: true, radio: playsMusic(getState().profile.stuff), music: this.music, x: this.cart.x, z: this.cart.z }, ...[...this.remotes.values()].filter((r) => !r.state.gone).map((r) => ({ id: r.state.id, name: `${r.state.name}’s cart`, own: false, radio: playsMusic(r.state.stuff), music: r.state.music, x: r.cart.at.x, z: r.cart.at.z }))]; }
  private noRadio(): void { const s = getState(), own = s.seat ? s.seat === 'me' : Math.hypot(this.cart.x - this.me.x, this.cart.z - this.me.z) < 4.5; toast(own && !playsMusic(s.profile.stuff) ? 'Your cart has no radio or TV yet. The shop can fit one' : s.seat ? 'This cart has no radio or TV' : 'Get in a cart with a radio, or stand by your own, to choose the music'); }
  tune(play: Tune | null): void {
    const t = getState().tunable; if (!t) { this.noRadio(); return; } this.audio.unlock(); this.speaker.retry();
    if (!this.net.send({ t: 'music', cart: t.id, play })) this.music = play && { ...play, since: (performance.now() - this.day.dawn) / 1000 };
  }
  setTube(box: HTMLElement | null): void { this.speaker.attach(box); } /** A smaller window for the music, remembered. */ shrinkTube(on: boolean): void { persist('palmera.tubeSmall', { on }); setState({ tubeSmall: on }); } hushMusic(): void { this.speaker.hush(); }
  private listenToCarts(): void {
    const s = getState(), all = this.booms.filter((c) => c.radio), on = s.screen === 'playing', t = !on || s.mode !== 'walk' ? null : s.seat ? all.find((c) => (s.seat === 'me' ? c.own : c.id === s.seat)) : Math.hypot(this.cart.x - this.me.x, this.cart.z - this.me.z) < 4.5 ? all.find((c) => c.own) : null;
    if (t?.id !== s.tunable?.id || t?.music !== (s.tunable?.music ?? undefined) && (t?.music ?? null) !== (s.tunable?.music ?? null)) setState({ tunable: t ? { id: t.id, name: t.name, own: t.own, music: t.music } : null });
    if (on) this.speaker.update(this.cam.position, all);
    this.cartModel.play(this.music && tuneTitle(this.music), this.clock); for (const r of this.remotes.values()) r.cart.play(r.state.music && tuneTitle(r.state.music), this.clock);
  }
  /** Opens the music. */ onMusic: (() => void) | null = null;

  // ------------------------------------------------------------ swinging
  private canSwing(): boolean {
    const s = getState();
    if (this.round && this.lieKey(this.spot) !== this.lieKey(this.round.lie)) return false; if (!s.practice && this.hold()) return false;
    return s.screen === 'playing' && s.tool === 'none' && s.mode === 'ball' && !s.aiming && s.phase === 'address' && this.rig.mode !== 'intro' && performance.now() - this.lastShotAt > MIN_SHOT_GAP_MS + 150;
  }
  /** Step away from the ball to rehearse, or back in to hit. */
  setPractice(on: boolean): void {
    const s = getState();
    if (s.screen !== 'playing' || s.mode !== 'ball' || this.rig.mode === 'intro' || this.rig.pressing) return;
    if (on && s.phase !== 'address') { this.nextBall(); if (getState().phase !== 'address') return; }
    if (on) { if (s.tool !== 'none') this.setTool('none'); this.stopWatching(); }
    this.view.anim.lower(); this.view.anim.ready(); this.rig.address();
    this.rig.stepBack = on ? STEP_BACK : 0;
    setState({ practice: on, rehearsal: null });
  }
  /** How wet the greens are, which slows a putt. */ private get wet(): number { return here.venue.id === 'course' && this.day.sky ? lawOf(this.day.sky).wet : 0; }
  /** Expected distance of a clean swing of this size, for distance control. */
  estimate(size: number): number {
    const { club, aim } = getState(), k = Math.round(clamp(size, 0.05, 1.05) * 50) / 50, key = `${club}${k}|${aim}|${this.spot.x}|${this.spot.z}|${getState().shape}|${getState().loft}|${this.wet}`;
    let m = this.estimates.get(key);
    if (m === undefined) {
      if (this.estimates.size > 400) this.estimates.clear();
      this.estimates.set(key, m = club === 'PT' ? puttRoll(k, undefined, this.wet) : measured(club, simulateShot(this.clean(k), this.origin, aim, here.venue)));
    }
    return m;
  }
  /** The launch of a clean swing of this size from where the ball lies. */
  private clean(size: number): Launch {
    const { club, aim, shape, loft, profile } = getState();
    return fromLie(here.venue, evaluateSwing({ ...pureSwing(), length: size, speed: 2.2 + 2.4 * Math.min(1, size), path: club === 'PT' ? 0 : SHAPE_PATH[shape] }, club, profile.hand, aim, loft, profile.kit).launch, this.spot.x, this.spot.z, aim, club);
  }
  private get origin() { return ballAt(here.venue, this.spot.x, this.spot.z, getState().club); }
  private rehearse(swing: SwingInput, trace: Sample[]): void {
    const { club, aim, profile, loft } = getState(), g = evaluateSwing(swing, club, profile.hand, aim, loft, profile.kit), r = club === 'PT' ? simulateShot(g.launch, { x: 0, y: BALL_RADIUS, z: 0 }, aim, LEVEL_GREEN, weather({ ...STILL, wet: this.wet })) : simulateShot(fromLie(here.venue, g.launch, this.spot.x, this.spot.z, aim, club), this.origin, aim, here.venue);
    this.audio.brush(g.power); this.view.anim.pose = 1.3; this.view.anim.strike(g.power, ARC[getClub(club).kind]); this.sendPose(0);
    const o = trace[0], full = Math.max(1, Math.max(...trace.map((p) => Math.abs(p.x - o.x))) / Math.max(swing.length, 0.01)), step = Math.max(1, Math.floor(trace.length / 60));
    setState({ rehearsal: {
      id: ++this.counter, club, power: g.power, metres: measured(club, r), offline: r.offline, path: swing.path, bend: swing.bend, tempo: g.tempo, shape: g.shape, grade: g.label,
      trace: trace.filter((_, i) => i % step === 0 || i === trace.length - 1).map((p) => [(p.x - o.x) / full, (p.y - o.y) / full]),
    } });
  }

  private onDrag(g: Gesture): void {
    this.audio.unlock();
    if (!g.struck) { this.stopWatching(); if (!this.rig.pressing && !getState().practice) this.ballCam.begin(); this.rig.press(true); }
    const arc = ARC[getClub(getState().club).kind];
    if (g.struck) this.view.anim.through(g.through / 0.9);
    else {
      if (g.back > 0.05 && getState().rehearsal) setState({ rehearsal: null });
      // The clubhead is wherever the hand is, all the way back and all the way down.
      const s = -clamp(g.back, 0, 1) * arc;
      this.view.anim.follow(s); this.sendPose(s);
      if (g.forward && !this.forward && g.size > 0.25) this.audio.whoosh(g.size);
    }
    this.forward = g.forward;
    this.onGesture?.(g);
  }
  private sendPose(s: number): void {
    const now = performance.now();
    if (s !== 0 && (now - this.poseSent < 100 || Math.abs(s - this.poseValue) < 0.03)) return;
    if (s === 0 && this.poseValue === 0) return;
    this.poseSent = now; this.poseValue = s;
    this.net.send({ t: 'pose', s: Math.round(s * 100) / 100 });
  }

  private takeShot(swing: SwingInput): void {
    const { club, aim, profile, loft } = getState();
    if (!this.canSwing()) { this.view.anim.lower(); return; }
    const n = ++this.counter;
    this.lastShotAt = performance.now(); this.poseValue = 0;
    const grade = evaluateSwing(swing, club, profile.hand, aim, loft, profile.kit);
    const magnet = getState().magnet && !!this.round && !getState().tour, place = magnet && club !== 'PT' && !getState().intoHole; grade.launch = fromLie(here.venue, grade.launch, this.spot.x, this.spot.z, aim, club); if (!magnet) grade.launch = grabbed(here.venue, grade.launch, this.spot.x, this.spot.z, club);
    this.sendMove(true); // the server must know about the ball before the shot
    const at = this.second, wind = this.windNow(at); if (magnet) grade.launch = tricked(here.venue, grade.launch, club, this.spot.x, this.spot.z, this.round!.hole, !place, this.myClubs);
    const sent: ShotSent = { t: 'shot', n, club, aim, swing, height: loft, at, ...(magnet ? { magnet } : {}), ...(place ? { place } : {}) }, online = this.net.send(sent); if (getState().lifted) setState({ lifted: null });
    const card = this.card(n, club, grade);
    const shot: MyShot = this.mine = { n, card, flight: null, launch: grade.launch, aim, official: null, round: null, settledAt: null, hitAt: this.clock, origin: this.origin, wind, sent, from: { ...this.spot } };
    this.unheard = this.net.status === 'solo' ? null : shot; setState({ watching: null });
    if (!online) setState((s) => ({ shots: s.shots + 1 }));
    this.view.anim.pose = 60; // hold the finish until the next ball
    this.view.anim.strike(grade.power, ARC[getClub(club).kind]);
    this.impact(shot, grade, swing); setState({ loft: 1, shape: 'Straight' }); // the angle and the curve were for that shot; the next starts plain
  }
  private card(id: number, club: ClubId, g: SwingGrade): ShotCard {
    return {
      id, club, grade: g.label, quality: g.quality, power: g.power, tempo: g.tempo, shape: g.shape,
      ballSpeedKmh: g.launch.speed * 3.6, launchDeg: g.launch.launchDeg, total: null, carry: null, apex: null, offline: null, note: null,
    };
  }

  private sandy(p: Spot): boolean { const on = here.venue.surface(p.x, p.z); return on === 'sand' || on === 'beach'; }
  private impact(shot: MyShot, grade: SwingGrade, swing: SwingInput): void {
    const kind = getClub(shot.card.club).kind;
    this.audio.strike(kind, grade.power, null, grade.quality, this.sandy(shot.origin)); this.applause(shot.card, shot.origin, () => this.me);
    this.turf(shot.card.club, shot.origin, shot.aim + swing.path * this.rig.side, grade.power);
    this.ball.visible = this.tee.visible = this.contact.visible = false;
    const f = this.launch(shot.launch, shot.origin, '#ffb52b', 4, shot.wind, undefined, ballOf(getState().profile.stuff));
    shot.flight = f; this.up = shot; this.grid.hide();
    if (getState().settings.clip) { this.dropClip(); this.ballCam.strike({ origin: { ...shot.origin }, aim: shot.aim, putt: shot.card.club === 'PT', side: this.rig.side, launch: shot.launch, wind: shot.wind, club: shot.card.club, peg: pegAt(here.venue, shot.origin.x, shot.origin.z, shot.card.club), power: grade.power, path: shot.aim + swing.path * this.rig.side, cart: this.cartModel.visible && this.cartModel.fader.value >= 1 ? { at: this.cartModel.position.clone(), turn: this.cartModel.quaternion.toArray() } : null }); } else this.closeClip();
    f.onRest = () => this.settled(shot);
    setState({ phase: 'flight', current: shot.card });
  }
  /** What the clubhead does to the ground: a divot, a brush of grass, or a broken tee. */
  private turf(club: ClubId, at: MyShot['origin'], path: number, power: number): void {
    const { kind, tee } = getClub(club), a = path * DEG, dir: [number, number] = [Math.sin(a), -Math.cos(a)];
    if (kind === 'putter') return;
    const on = here.venue.surface(at.x, at.z); this.effects.strike({ ...at, y: at.y - tee }, dir, tee > 0.03, power, on === 'sand' || on === 'beach'); 
    const size = divotSize(kind, tee, power);
    if (!size || on === 'sand' || on === 'beach' || on === 'path') return;
    const cut = this.divots.take(at, dir, size, power);
    this.world.cutGrass(cut.x, cut.z, dir[0], dir[1], cut.length, cut.width);
  }
  private launch(launch: Launch, origin: MyShot['origin'], color: string, width: number, wind: Wind, ball?: THREE.Mesh, item?: string): Flight {
    const f = new Flight(this.stage, launch, origin, color, width * Math.min(this.renderer.getPixelRatio(), 2), (e) => {
      this.effects.ball(e);
      this.audio.ball(e); if (e.type === 'splash') this.wild?.startle(e.pos.x, e.pos.z);
    }, weather(wind), ball, item);
    this.flights.add(f);
    return f;
  }

  private settled(shot: MyShot): void {
    const r = shot.official ?? finishResult(shot.flight!.sim, shot.aim), wet = r.surface === 'water', before = this.round, club = shot.card.club;
    const next = before ? afterShot(before, this.bay, r) : null;
    if (!wet && !before && !r.holed) this.landed.add(r.rest, ballOf(getState().profile.stuff));
    const card: ShotCard = { ...shot.card, total: r.total, carry: r.carry, apex: r.apex, offline: r.offline, note: before && next ? verdict(before, r, next.outcome) : describe(r) };
    shot.card = card; shot.settledAt = this.clock; if (this.up === shot) this.up = null;
    this.ballCam.caption(`${getClub(club).name}  ${club === 'PT' ? nearText(measured(club, r)) : farText(measured(club, r))}${before ? `  Hole ${CARDS[before.hole].n}` : ''}`);
    if (!wet) this.pencil(card);
    if (next) this.setRound(this.pending ?? shot.round ?? next.round); this.pending = null; this.planned = null;
    setState((s) => ({
      history: [card, ...s.history.filter((h) => h.id !== card.id)].slice(0, 12),
      best: wet || club === 'PT' ? s.best : Math.max(s.best, r.carry),
      current: this.mine === shot ? card : s.current,
      phase: this.mine === shot && s.phase === 'flight' ? 'result' : s.phase,
      finished: { id: card.id, club, total: r.total, carry: r.carry, gust: club === 'PT' ? null : gust(shot), ...resting(r, next?.outcome ?? null, before, card.note, next?.round.lie) },
    }));
    if (this.mine === shot) { if (r.holed && (!next || next.outcome === 'holed')) this.audio.cup(r.rest); this.audio.chime(next?.outcome === 'holed' || (r.holed && !before) || (card.quality > 0.83 && next?.outcome !== 'water' && next?.outcome !== 'out')); }
    if (before && this.mine === shot && this.crowd) { const near = next && r.surface === 'green' && Math.hypot(r.rest.x - pinOf(next.round.hole).x, r.rest.z + pinOf(next.round.hole).d) < 6; if (next?.outcome === 'holed') this.crowd.applaud(r.rest, before.strokes + 1 < CARDS[before.hole].par ? 2 : 1); else if (club !== 'PT' && (near || (r.surface === 'green' && r.carry > 60) || (r.surface === 'fairway' && r.carry > 170))) this.crowd.applaud(r.rest, 1); }
    if (next?.outcome === 'holed' || (r.surface === 'green' && club !== 'PT')) this.staff?.admire(r.rest.x, r.rest.z, () => this.me, 45);
    this.refreshRoster();
  }

  /** The round as the server has it, when that changed while the player's own ball was still going. */ private pending: Round | null = null;
  /** Nobody else is here to wait for. */
  private get alone() { return !getState().spectating && [...this.remotes.values()].every((r) => r.state.bot || r.state.watcher); }
  /** Bring a fresh ball. The previous one keeps flying and still gets measured. */
  nextBall(now = false): void {
    const { phase } = getState();
    if (phase === 'address') return;
    if (!now && (phase === 'swinging' || performance.now() - this.lastShotAt < 900)) { this.wantsNext = true; return; }
    if (phase === 'flight' && !now) { this.wantsNext = false; if (this.alone) { this.mine?.flight?.fastForward(60); this.net.send({ t: 'skip' }); } return; } // see where it finishes first; with company, everyone waits for the ball
    this.wantsNext = false; this.mine = null;
    this.view.anim.ready();
    if (this.round) { this.onLive?.(null); setState({ phase: 'address' }); this.stepAway(); return; }
    this.view.anim.reset(); // the eyes come down to a club that is there already; the arms do not cross the picture on the way
    this.rig.address(); this.planKey = '';
    this.placeBall();
    this.onLive?.(null);
    setState({ phase: 'address' });
  }

  // ------------------------------------------------------------ multiplayer
  /** When the line dropped. */ private lostAt = 0; /** A shot the server has not answered yet. */ private unheard: MyShot | null = null;
  private onServer(m: ServerMessage): void {
    switch (m.t) {
      case 'welcome': {
        // Back after the line dropped, in the same game: everything already here carries on, so nobody and nothing jumps.
        const again = getState().screen === 'playing' && this.meId === m.you && getState().room === m.room, was = getState().seat; this.meId = m.you; const card = !again && getState().tour !== null; // a tournament card, carried on with in a new room
        if (again) { for (const id of [...this.remotes.keys()]) if (!m.players.some((p) => p.id === id)) this.removeRemote(id); } else this.clearRemotes();
        this.lookSent = null; const me = m.players.find((p) => p.id === m.you)!; this.day = { seed: m.day.seed, dawn: performance.now() - m.day.at * 1000, sky: m.day.sky }; { const sky = m.day.sky ?? 'sunny'; if (sky !== getState().sky) this.setSky(sky, false); }
        // The clubs as the server has weighed them for this round.
        if (JSON.stringify(me.kit ?? {}) !== JSON.stringify(getState().profile.kit ?? {})) setState((s) => ({ profile: { ...s.profile, kit: me.kit } }));
        this.bay = me.bay; this.bagLeft = me.bag ?? null; this.moveKey = ''; here.venue = venueOf(m.venue, m.route); const seat = me.seat === m.you ? 'me' : me.seat; if (!(again && was === 'me' && seat === 'me')) this.cart = { ...me.cart }; if (again) { if (was !== seat) this.sitIn(seat); } else setState({ seat }); this.getUp(false); if (me.chair != null) this.sitDown(me.chair, false);
        const lost = again && this.unheard && this.clock - this.unheard.hitAt < 12 ? this.unheard : null, reached = !!lost && (m.heard ?? 0) >= lost.n;
        this.pending = null; if (!lost || reached) { if (!this.up && (!this.mine || getState().phase === 'address')) this.setRound(me.round); else this.pending = me.round; } setState({ ...(again ? {} : { tour: null }), spectating: !!me.watcher, earned: again ? getState().earned : null });
        this.music = me.music; setState({ game: m.game, myId: m.you, route: m.route }); if (m.hour !== getState().hour) this.setHour(m.hour, false);
        // A shot hit while nobody was listening is sent again, from where it was hit.
        if (lost && !reached) { this.net.send({ t: 'move', x: this.me.x, z: this.me.z, yaw: wrapAim(this.bodyYaw / DEG), lift: 0, ball: lost.from }); this.net.send({ ...lost.sent, at: Math.max(lost.sent.at, this.second - 4) }); }
        if (getState().screen === 'playing') { if (card) this.net.send({ t: 'round', do: 'go' }); else this.sendMove(true); } else this.startAt(me.bay);
        for (const p of m.players) if (p.id !== m.you) this.addRemote(p, again);
        setState((s) => ({ room: m.room, isPublic: m.isPublic, shots: Math.max(s.screen === 'playing' ? s.shots : 0, me.shots), best: Math.max(s.screen === 'playing' ? s.best : 0, me.best) }));
        if (!m.alone) history.replaceState(null, '', `${location.pathname}?room=${m.room}`); setState({ privately: m.alone });
        for (const s of m.live) if (s.playerId !== m.you) { if (this.remotes.get(s.playerId)?.lastShot !== s.shotId) this.remoteShot(s); } else if (lost && s.clientShot === lost.n) this.confirm(s);
        const { club, aim, screen } = getState();
        this.net.send({ t: 'set', club, aim });
        if (screen === 'playing' && performance.now() - this.lostAt > 5000) toast('Connected again');
        break;
      }
      case 'joined':
        if (m.player.id === this.meId) { this.bay = m.player.bay; this.pending = null; this.setRound(m.player.round); setState({ spectating: !!m.player.watcher }); if (m.player.watcher) { this.letGo(); if (getState().mode === 'ball') this.stepAway(); this.placeBall(); toast('You are watching now. Play again whenever you like'); } this.refreshRoster(); break; }
        { const known = this.remotes.get(m.player.id)?.state.connected; this.addRemote(m.player, true); if (known) break; } toast(m.player.watcher ? `${m.player.name} came to watch` : `${m.player.name} is here`); break;
      case 'left': { const r = this.remotes.get(m.id); if (r) { toast(`${r.state.name} left`); this.removeRemote(m.id); } break; }
      case 'player': {
        if (m.id === this.meId) { if (m.handicap !== undefined || m.name) void ask('me').catch(() => undefined); break; }
        const r = this.remotes.get(m.id); if (!r) break;
        const { t: _t, id: _id, ...change } = m; Object.assign(r.state, change);
        if (m.club) { r.avatar.setClub(m.club); this.placeRemoteBall(r); }
        if (m.aim !== undefined && r.state.ball) r.avatar.setAim(m.aim);
        if (m.hand) r.avatar.setHand(m.hand); if (m.name) r.avatar.rename(m.name);
        if (m.connected !== undefined) r.avatar.setConnected(m.connected);
        break;
      }
      case 'move': {
        const r = this.remotes.get(m.id); if (!r) return;
        const { t: _t, id: _id, ...at } = m, had = r.state.ball, was = r.released;
        if (!at.ball && this.clock < r.holdTill) { at.ball = had; r.released = true; } else r.released = false; // let them admire the shot
        const fresh = at.ball && r.gone && (was || had?.x !== at.ball.x || had?.z !== at.ball.z); if (fresh) r.gone = false;
        Object.assign(r.state, at);
        if (fresh || had?.x !== at.ball?.x || had?.z !== at.ball?.z) this.placeRemoteBall(r);
        return;
      }
      case 'placed':
        // The server disagrees about where we are, or where the ball can go. It decides.
        if (getState().mode === 'ball' && !m.ball) { this.stepAway(); toast(m.reason === 'too-far' || m.reason === 'blocked' ? 'Put the ball down again' : m.reason); }
        this.getUp(false); this.me = standing(m.x, m.z); this.moveKey = '';
        return;
      case 'seat': {
        if (m.cart) this.loadBag(m.id, m.cart); if (m.id === this.meId) { const to = m.cart === this.meId ? 'me' : m.cart; if (to !== getState().seat) this.sitIn(to); return; }
        const r = this.remotes.get(m.id); if (r) { r.state.seat = m.cart; if (m.cart) r.state.ball = null; this.placeRemoteBall(r); } break;
      }
      case 'rest': { if (m.id === this.meId) { if (m.chair === null) this.getUp(false); else if (m.chair !== this.chair) this.sitDown(m.chair, false); return; } const r = this.remotes.get(m.id); if (r) { r.state.chair = m.chair; if (m.chair !== null) r.state.ball = null; this.placeRemoteBall(r); } return; }
      case 'drive': { const { t: _t, id, ...pose } = m; if (id === this.meId) { this.cart = pose; this.cartYaw = pose.yaw; } else { const r = this.remotes.get(id); if (r) r.state.cart = pose; } return; }
      case 'lifted': setState({ lifted: m.ms && this.liftedFrom ? { until: Date.now() + m.ms, hole: this.liftedFrom.hole } : null }); return;
      case 'round': if (m.id === this.meId) { if (this.up) this.pending = m.round; else { this.setRound(m.round); this.pickedFor = ''; if (getState().mode === 'ball' && getState().phase === 'address') this.stepAway(); } } else { const r = this.remotes.get(m.id); if (r) r.state.round = m.round; } break;
      case 'moved': {
        if (m.id === this.meId) { this.setRound(m.round); if (m.round) setState({ spectating: false }); this.arrive(m, m.cart); break; }
        const r = this.remotes.get(m.id); if (r) { Object.assign(r.state, { x: m.x, z: m.z, yaw: m.yaw, lift: 0, seat: null, ball: null, cart: m.cart, round: m.round }); this.placeRemoteBall(r); } break;
      }
      case 'game': { const was = getState().game; setState({ game: m.game }); if (m.game.turn === this.meId && was?.turn !== m.game.turn && this.remotes.size) toast('Your turn'); break; }
      case 'say': if (m.word || m.told) hear(m.text, m.word, m.told); else toast(m.text); return;
      case 'tour': setState({ tour: m.tour }); return;
      case 'earned': setState((s) => ({ coins: m.coins, daily: m.daily, earned: m.items.length ? [...(s.earned ?? []), ...m.items] : s.earned, ...(s.account ? { account: { ...s.account, coins: m.coins, daily: m.daily } } : {}) })); if (m.items.length) this.audio.coins(); return;
      case 'music': if (m.id === this.meId) this.music = m.music; else { const r = this.remotes.get(m.id); if (r) r.state.music = m.music; } return;
      case 'pose': this.remotes.get(m.id)?.avatar.anim.follow(m.s); return;
      case 'look': { const r = this.remotes.get(m.id); if (r) r.state.look = m.at; return; }
      case 'gaze': { const r = this.remotes.get(m.id); if (r) r.eyeing = m.on; return; }
      case 'emote': { const r = this.remotes.get(m.id); if (r) { r.avatar.perform(m.e); this.sound(m.e, r.avatar.position, r.state.outfit.figure === 'female'); } return; }
      case 'shot': if (m.shot.playerId === this.meId) this.confirm(m.shot); else this.remoteShot(m.shot); break;
      case 'rejected':
        if (this.unheard?.n === m.n) this.unheard = null;
        if (this.mine?.n === m.n) { this.mine.card.note = 'Not counted by the server'; this.mine.round = this.round; if (m.reason) toast(m.reason); }
        break;
      case 'error': if (getState().screen === 'playing') toast(m.message); return;
    }
    this.refreshRoster();
  }

  /** The server's version of my own shot. Normally identical to the prediction. */
  private confirm(s: ShotEvent): void {
    setState((st) => ({ shots: Math.max(st.shots, s.shots) }));
    if (this.unheard?.n === s.clientShot) this.unheard = null;
    const shot = this.mine ?? this.up;
    if (!shot || shot.n !== s.clientShot) return;
    shot.official = s.result; shot.round = s.round;
    const a = shot.launch, b = s.grade.launch;
    if (Math.abs(a.speed - b.speed) + Math.abs(a.azimuthDeg - b.azimuthDeg) + Math.abs(a.launchDeg - b.launchDeg) + Math.abs(a.backspin - b.backspin) + Math.abs(a.sidespin - b.sidespin) + Math.abs(s.wind.speed - shot.wind.speed) + Math.abs(s.wind.to - shot.wind.to) > 1e-6) {
      shot.launch = b; shot.wind = s.wind; shot.flight?.correct(b, weather(s.wind)); if (this.up === shot) this.ballCam.correct(b, s.wind);
      shot.card = this.card(shot.n, s.club, s.grade);
    }
    if (!s.result.holed && s.result.surface !== 'water') shot.flight?.endsAt(s.result.rest);
    // Down already, before the answer came: the server's card is the one that counts.
    if (shot.settledAt !== null && s.round && this.round && (this.round.hole !== s.round.hole || this.round.strokes !== s.round.strokes || Math.hypot(this.round.lie.x - s.round.lie.x, this.round.lie.z - s.round.lie.z) > 0.01)) { if (getState().mode === 'ball' && getState().phase === 'address') this.stepAway(); this.setRound(s.round); }
  }

  private remoteShot(s: ShotEvent): void {
    const r = this.remotes.get(s.playerId); if (!r) return; r.lastShot = s.shotId; r.hitting = true; r.rest = null;
    r.state.shots = s.shots; r.state.best = s.best; r.state.round = s.round; r.holdTill = this.clock + (r.state.bot ? 2.3 : 2.8); r.lower = Infinity; r.eyeing = false; r.avatar.anim.pose = 60; r.state.club = s.club; r.state.aim = s.aim;
    r.avatar.setClub(s.club); r.avatar.setHand(s.hand); r.state.ball ??= s.from; this.poseRemote(r, 1);
    const origin = ballAt(here.venue, s.from.x, s.from.z, s.club);
    const go = (skip: number) => {
      r.aloft?.release();
      const f = this.launch(s.grade.launch, origin, r.state.outfit.shirt, 3.6, s.wind, s.round ? r.ball : undefined, ballOf(r.state.stuff)); // on the course they have the one ball, which stays where it stops
      if (skip > 0) f.fastForward(skip * FLIGHT_PACE);
      r.flight = f; r.aloft = s.round ? f : null; r.gone = true; this.placeRemoteBall(r);
      f.onRest = () => {
        if (r.flight === f) {
          r.flight = null; r.hitting = false; /* the finish is theirs until the ball has stopped */ r.lower = this.clock + 1.4; const { phase, pos } = f.sim;
          if (r.aloft === f && phase !== 'holed') { r.rest = phase === 'water' ? null : { x: pos.x, z: pos.z }; this.placeRemoteBall(r); }
        }
        if (!s.round) { r.gone = false; this.placeRemoteBall(r); } // on the range there is always another ball
        if (s.result.surface !== 'water' && !s.result.holed && !s.round) this.landed.add(s.result.rest, ballOf(r.state.stuff));
        r.last = `${getClub(s.club).short} ${s.club === 'PT' ? nearText(measured(s.club, s.result)) : farText(measured(s.club, s.result))}`;
        this.refreshRoster();
      };
    };
    if (s.elapsed > 400) { go(s.elapsed / 1000); return; }
    r.avatar.anim.swing(s.grade.power, ARC[getClub(s.club).kind], () => {
      this.audio.strike(getClub(s.club).kind, s.grade.power, r.avatar.position, s.grade.quality, this.sandy(s.from)); this.applause({ quality: s.grade.quality, club: s.club }, s.from, () => r.at);
      this.turf(s.club, origin, s.aim + pathOf(s.grade.launch.azimuthDeg - s.aim), s.grade.power);
      go(0);
    });
  }

  /** `keep` leaves somebody who is here already as they are, and only brings what is known of them up to date. */
  private addRemote(p: PlayerState, keep = false): void {
    if (p.bot && p.seed !== undefined) meetGolfer(p.seed);
    const had = keep ? this.remotes.get(p.id) : undefined;
    if (had && JSON.stringify([had.state.outfit, had.state.cartColour, had.state.hand, had.state.name, had.state.kit, had.state.stuff]) === JSON.stringify([p.outfit, p.cartColour, p.hand, p.name, p.kit, p.stuff])) { Object.assign(had.state, p, { ball: p.ball }); had.avatar.setConnected(p.connected); had.avatar.setClub(p.club); this.placeRemoteBall(had); return; }
    this.removeRemote(p.id);
    const avatar = new Avatar(p, this.quality.avatarShadows, false, undefined, this.quality.level !== 'low'); avatar.onBeat = () => this.slam(avatar);
    const r: Remote = { turn: null, state: { ...p }, avatar, ball: makeBall(ballOf(p.stuff)), tee: teePeg(partsOf(p.stuff?.tee)?.colour), shadow: contactShadow(), last: null, flight: null, gone: false, cart: new CartModel(p.cartColour, p.cart, this.quality.avatarShadows, p.kit, p.stuff), holdTill: 0, lower: Infinity, eyeing: false, over: 0, released: false, lastShot: '', hitting: false, lies: '', rest: null, aloft: null, sits: 0, tag: new Marker(this.stage, 'name'), at: { x: p.x, z: p.z, lift: 0, yaw: p.yaw * DEG, vx: 0, vz: 0, vy: 0 }, gait: { speed: 0, stride: 0, lift: 0 } };
    this.stage.add(avatar, r.ball, r.tee, r.shadow, r.cart);
    this.remotes.set(p.id, r);
    this.placeRemoteBall(r); this.poseRemote(r, 1);
  }
  private placeRemoteBall(r: Remote): void {
    const up = r.gone || r.flight ? null : r.state.ball, lie = up ? null : this.lying(r); r.lies = lie ? `${lie.x}|${lie.z}` : '';
    if (r.aloft && (r.flight || (!up && !lie && this.flights.has(r.aloft)))) { r.tee.visible = r.shadow.visible = false; r.tag.hide(); return; } // in the air, or just dropped into the hole
    r.aloft?.release(); r.aloft = null; setBall(r.ball, r.tee, r.shadow, up ?? lie, lie ? '7I' : r.state.club, 1); r.sits = r.ball.position.y;
    if (lie) { r.tag.text(r.state.name, '', r.state.outfit.shirt); r.tag.put(lie.x, groundHeight(lie.x, lie.z) + 0.16, lie.z); } else r.tag.hide();
  }
  /** Where somebody's ball is waiting for them on the course, once it has stopped. The ball a whole team plays from is the player's own. */
  private lying(r: Remote): Spot | null {
    const o = r.state.round, mine = this.round; if (!o || o.done || !o.strokes || r.hitting || r.flight || r.state.gone) return null;
    return mine && !mine.done && Math.hypot(mine.lie.x - o.lie.x, mine.lie.z - o.lie.z) < 0.15 ? null : r.rest && Math.hypot(r.rest.x - o.lie.x, r.rest.z - o.lie.z) < MOVED ? r.rest : o.lie;
  }
  /** Always its true size, like the ball in the air. Its marker shows where it lies. */
  private sizeRemoteBall(r: Remote): void {
    if (!r.ball.visible || (r.aloft && this.flights.has(r.aloft))) return;
    const b = r.ball.position; b.y = Math.max(r.sits, groundHeight(b.x, b.z) + BALL_RADIUS * 0.9);
  }
  /** Put another player where they are: over their ball, or walking smoothly toward their latest position. */
  private poseRemote(r: Remote, dt: number): void {
    const { state: p, at, avatar, gait } = r, look = p.look ?? null; avatar.look(gait.speed > 0.6 ? null : look);
    const lift = p.seat ? (p.seat === this.meId ? this.cartModel : this.remotes.get(p.seat)?.cart) : undefined;
    if (lift) { avatar.sit(lift.seat(p.seat !== p.id, new THREE.Vector3()), lift.quaternion, p.seat === p.id ? lift.at.steer : null); at.x = lift.at.x; at.z = lift.at.z; return; }
    const q = p.chair != null ? SEATS[p.chair] : null; if (q) { avatar.sit(new THREE.Vector3(q.x, q.y, q.z), new THREE.Quaternion().setFromAxisAngle(UP, -q.yaw), null, true); Object.assign(at, { x: q.x, z: q.z, yaw: q.yaw, vx: 0, vz: 0, vy: 0, lift: 0 }); gait.speed = 0; return; }
    avatar.stand();
    if (!p.ball) { r.over = this.clock; r.eyeing = false; if (avatar.anim.busy) avatar.anim.reset(); }
    // Computer golfers take a look at the target too, before they settle.
    avatar.bare = !!p.watcher || !!p.round?.done; avatar.eyeing = r.eyeing || (!!p.bot && this.clock - r.over > 0.3 && this.clock - r.over < 1.7); if (this.clock > r.lower) { r.lower = Infinity; avatar.anim.ready(); }
    if (p.ball) {
      avatar.position.set(p.ball.x, groundHeight(p.ball.x, p.ball.z), p.ball.z); avatar.setGait(null); avatar.setAim(p.aim);
      // Their feet are beside the ball, and that is where they walk off from.
      const a = p.aim * DEG, side = handSign(p.hand); at.x = p.ball.x - Math.cos(a) * 0.85 * side; at.z = p.ball.z - Math.sin(a) * 0.85 * side; at.yaw = a + (Math.PI / 2) * side; at.vx = at.vz = at.vy = at.lift = 0; gait.speed = 0;
      // With something to read they stand up straight beside it, the rangefinder toward whatever they are measuring.
      if (look) { r.turn = spinTo(r.turn ?? at.yaw, look === 'scope' ? p.yaw * DEG : at.yaw, 1 - Math.exp(-dt * 7)); avatar.position.set(at.x, floorAt(here.venue, at.x, at.z), at.z); avatar.setGait(gait, r.turn); } else r.turn = null; return;
    }
    // Word comes ten times a second. In between they glide on a spring that never jerks: its speed changes smoothly, and the legs keep time with it.
    const far = Math.hypot(p.x - at.x, p.z - at.z);
    if (far > 8) { at.x = p.x; at.z = p.z; at.yaw = p.yaw * DEG; at.vx = at.vz = 0; }
    else if (dt > 0) {
      const top = RUN_SPEED * 1.15, w = 2 / 0.17, f = 1 / (1 + w * dt + 0.48 * (w * dt) ** 2 + 0.235 * (w * dt) ** 3), one = (now: number, to: number, v: number): [number, number] => { const d = now - to, t = (v + w * d) * dt; return [to + (d + t) * f, (v - w * t) * f]; };
      const x0 = at.x, z0 = at.z; [at.x, at.vx] = one(at.x, p.x, at.vx); [at.z, at.vz] = one(at.z, p.z, at.vz);
      const gone = Math.hypot(at.x - x0, at.z - z0); if (gone > top * dt) { const k = (top * dt) / gone; at.x = x0 + (at.x - x0) * k; at.z = z0 + (at.z - z0) * k; at.vx *= k; at.vz *= k; }
    }
    const speed = far > 8 ? 0 : Math.hypot(at.vx, at.vz);
    // They face where they are going; standing, they turn to whatever they are looking at.
    const to = speed > 0.5 && far < 8 ? Math.atan2(at.vx, -at.vz) : p.yaw * DEG; at.lift += (p.lift - at.lift) * (1 - Math.exp(-dt * 18)); at.yaw = spinTo(at.yaw, to, 1 - Math.exp(-dt * (speed > 0.5 ? 9 : 5)));
    gait.speed = speed < 0.06 ? 0 : speed; gait.lift = at.lift; gait.stride += (gait.speed * dt * Math.PI) / (2 * strideLength(gait.speed));
    avatar.position.set(at.x, floorAt(here.venue, at.x, at.z) + at.lift, at.z); avatar.setGait(gait, at.yaw);
  }
  private removeRemote(id: string): void {
    const r = this.remotes.get(id); if (!r) return;
    if (getState().seat === id) this.sitIn(null);
    this.stage.remove(r.avatar, r.ball, r.tee, r.shadow, r.cart); r.avatar.dispose(); r.tag.dispose();
    this.remotes.delete(id);
    if (getState().watching === id) this.stopWatching();
  }
  private clearRemotes(): void { for (const id of [...this.remotes.keys()]) this.removeRemote(id); this.refreshRoster(); }

  private refreshRoster(): void {
    const s = getState();
    const me = { id: 'me', name: s.profile.name || 'You', you: true, bay: this.bay, shots: s.shots, best: s.best, connected: s.net !== 'reconnecting', color: s.profile.outfit.shirt, last: null, round: this.round, handicap: s.account?.index ?? null, bot: false, seed: null, watcher: s.spectating };
    setState({
      roster: (s.spectating ? (l: RosterEntry[]) => [...l.slice(1), l[0]] : (l: RosterEntry[]) => l)([me, ...[...this.remotes.values()].filter((r) => !r.state.gone).map((r) => ({
        id: r.state.id, name: r.state.name, you: false, bay: r.state.bay, shots: r.state.shots, best: r.state.best,
        connected: r.state.connected, color: r.state.outfit.shirt, last: r.last, round: r.state.round, handicap: r.state.handicap, bot: !!r.state.bot, seed: r.state.seed ?? null, watcher: !!r.state.watcher, card: r.state.card,
      }))]),
    }); postScores(getState().roster);
  }

  // ------------------------------------------------------------ scene upkeep
  /** On foot at a bay, facing down the range with the tee just ahead. */
  private startAt(bay: number): void {
    this.bay = bay; const tee = this.round ? ROUTES[this.round.route].first : 0, p = here.venue.start(bay, tee), yaw = p.yaw * DEG;
    this.me = standing(p.x, p.z); this.bodyYaw = yaw; this.spot = this.round ? { ...this.round.lie } : { x: p.x, z: p.z - 1.2 };
    this.rig.walkYaw = yaw; this.rig.walkPitch = -0.12; this.rig.feet.set(p.x, floorAt(here.venue, p.x, p.z), p.z); this.rig.walk(); this.pickedFor = '';
    if (this.net.status !== 'online') this.cart = parked(here.venue.parking(bay, tee)); this.cartYaw = this.cart.yaw;
    this.drill = null; this.setAim(p.yaw); this.focus(); this.placeBall();
  }
  private focus(): void {
    const { x, z } = this.spot, y = groundHeight(x, z);
    this.world.focus(x, y, z); this.rig.setBall(x, y, z);
  }
  /** The golfer's own body stands at the ball, or half a step back from it. */
  private standAt(aim: number): void {
    const { x, z } = this.spot, a = aim * DEG, d = -this.rig.stepped * this.rig.side;
    this.view.position.set(x + d * Math.cos(a), groundHeight(x, z), z + d * Math.sin(a));
  }
  /** The ball at the player's feet, or on the course wherever their last shot left it. */
  private placeBall(): void { if (this.tee) setBall(this.ball, this.tee, this.contact, this.up ? null : getState().mode === 'ball' ? this.spot : this.round && !this.round.done ? this.round.lie : null, getState().club, 1); }

  // ------------------------------------------------------------ the round
  private lieKey(s: Spot): string { return `${s.x.toFixed(3)},${s.z.toFixed(3)}`; }
  private setRound(round: Round | null): void { const scored = String(round?.scores) !== String(this.round?.scores); this.round = round; setState((s) => ({ round, written: s.written.map((w, i) => (round?.scores[i] == null ? null : w)) })); if (getState().mode === 'walk') this.placeBall(); if (scored) this.refreshRoster(); this.noteRound(); }
  /** So that a page loaded again can go back to it. A tournament keeps its own card. */
  private noteRound(): void { const r = this.round; if (!r || getState().tour || getState().spectating) return; if (r.done) this.net.note(null); else if (r.strokes || played(r)) this.net.note({ route: r.route, hole: r.hole, par: toPar(r) }); }
  /** Straight to the next shot, cart and all, instead of walking or driving there. */
  goToBall(): void {
    const s = getState(), r = this.round; if (s.spectating && s.screen === 'playing' && s.mode === 'walk') { this.net.send({ t: 'round', do: 'go' }); return; } if (!r || r.done || r.wait || s.screen !== 'playing' || s.mode !== 'walk' || s.phase !== 'address' || this.rig.mode === 'intro') return;
    if (this.up) { toast('Your ball is still moving'); return; }
    if (this.net.send({ t: 'round', do: 'go' })) return;
    const at = besideLie(r, (x, z) => canStand(here.venue, x, z)); this.arrive(at, (r.strokes ? parkNear(here.venue, r.lie, at.yaw * DEG, this.others) : parkByTee(here.venue, courseOf(siteOf(r.hole)).PATHS, r.lie, at.yaw * DEG, this.others)) ?? this.cart);
  }
  /** Watching: ask for a place in the game. */
  enter(fresh = false): void { if (getState().spectating) this.net.send({ t: 'enter', ...(fresh ? { fresh } : {}) }); }
  /** Stop playing but stay, watching the others. The card is kept for whoever comes back to it. */
  sitOut(): void {
    if (!this.round || getState().spectating) return; if (this.up || getState().phase !== 'address') this.nextBall(true); this.setTool('none'); if (getState().mode === 'ball') this.stepAway();
    this.pending = null; this.net.send({ t: 'sitout' });
  }
  private arrive(at: { x: number; z: number; yaw: number }, cart: CartPose): void {
    if (getState().tool !== 'none') this.setTool('none'); if (getState().mode === 'ball') this.stepAway();
    this.sitIn(null, false); this.cart = { ...cart }; this.cartYaw = cart.yaw;
    this.me = standing(at.x, at.z); this.bodyYaw = this.rig.walkYaw = at.yaw * DEG; this.rig.walkPitch = -0.22; this.rig.feet.set(at.x, floorAt(here.venue, at.x, at.z), at.z); this.moveKey = ''; this.placeBall(); this.rig.snap();
    this.world.settle(this.cam); this.refreshRoster();
  }
  /** Take double par and move on, or start the nine again once it is finished. */
  pickUp(): void { const r = this.round; if (!r || this.up || getState().phase !== 'address') return; if (getState().mode === 'ball') this.stepAway(); this.liftedFrom = r; if (!this.net.send({ t: 'round', do: 'pickup' })) { this.setRound(pickUp(r, this.bay)); setState({ lifted: { until: Date.now() + UNDO_MS, hole: r.hole } }); } this.refreshRoster(); }
  private liftedFrom: Round | null = null;
  /** That was not meant: back on the hole, with the ball where it was. */
  undoPickUp(): void {
    if (!getState().lifted || !this.liftedFrom || this.up) return; const r = this.liftedFrom; setState({ lifted: null }); this.pickedFor = ''; if (getState().mode === 'ball') this.stepAway();
    if (!this.net.send({ t: 'round', do: 'undo' })) { this.setRound(r); if (Math.hypot(this.me.x - r.lie.x, this.me.z - r.lie.z) > 12) this.goToBall(); } toast(`Back on hole ${CARDS[r.hole].n}, ${r.strokes ? `after ${r.strokes} ${r.strokes === 1 ? 'stroke' : 'strokes'}` : 'on the tee'}`); this.refreshRoster();
  }
  /** Inside the circle round the hole the putt is given: one more stroke, and on to the next tee. */
  concede(): void {
    const r = this.round; if (!r || this.up || !canConcede(r) || getState().phase === 'swinging' || this.rig.pressing) return;
    if (getState().phase !== 'address') this.nextBall(true); if (getState().mode === 'ball') this.stepAway();
    const h = CARDS[r.hole]; if (!this.net.send({ t: 'round', do: 'concede' })) this.setRound(concede(r, this.bay));
    this.audio.cup(); toast(`Putt given. ${scoreName(r.strokes + 1, h.par)} on hole ${h.n}`); this.refreshRoster();
  }
  playAgain(): void { if (!this.round && !getState().spectating) return; if (this.net.send({ t: 'round', do: 'again' })) return; if (this.round) this.setRound(newRound(this.bay, this.round.route)); this.refreshRoster(); this.goToBall(); }
  /** The club most people would reach for from here. */
  private suggest(): void {
    const r = this.round; if (!r) return; const key = `${r.hole}|${r.strokes}`; if (key === this.pickedFor) return; this.pickedFor = key;
    const { club, size } = pickClub(r.hole, r.lie), mine = this.nearest(club); if (mine !== getState().club) this.setClub(mine); this.size = mine === club ? size : clamp((size * CLUB_DISTANCE[club]) / CLUB_DISTANCE[mine], 0.3, 1);
  }

  // ------------------------------------------------------------ the cart
  /** Get in the nearest cart, or out of the one we are in. */
  toggleCart(): void {
    const s = getState(); if (s.screen !== 'playing' || s.mode !== 'walk' || s.tool !== 'none' || this.rig.mode === 'intro') return;
    if (this.chair !== null) { this.getUp(); return; } if (!s.seat && !s.cartNear && s.chairNear !== null) { this.sitDown(s.chairNear); return; }
    const to = s.seat ? null : s.cartNear?.id ?? null; if (!s.seat && !to) { toast('Walk up to a cart or a chair first'); return; }
    if (!to) { const c = s.seat === 'me' ? this.cart : this.remotes.get(s.seat!)?.cart.at; if (c && !stepOut(c, s.seat !== 'me', (x, z) => canStand(here.venue, x, z))) { toast('Nowhere dry to step out here'); return; } }
    this.audio.unlock(); this.net.send({ t: 'seat', cart: to === 'me' ? this.meId : to }); this.sitIn(to);
  }
  /** The seat of the clubhouse they are in. Their feet stay where they sat down from, and that is where they get up. */ private chair: number | null = null;
  private sitDown(n: number, tell = true): void {
    this.letGo(); this.stopWatching(); this.audio.unlock(); this.chair = n; this.rig.resting = true; this.rig.walkYaw = this.bodyYaw = SEATS[n].yaw; this.rig.walkPitch = -0.05; this.marker.mesh.visible = false; if (tell) { this.sendMove(true); this.net.send({ t: 'rest', chair: n }); } setState({ resting: true, chairNear: null, cartNear: null });
  }
  private getUp(tell = true): void { if (this.chair === null) return; this.chair = null; this.rig.resting = false; this.body?.stand(); if (tell) this.net.send({ t: 'rest', chair: null }); setState({ resting: false }); }
  /** In a chair: free to look about, and up again at the first step. */
  private lounging(): void {
    const s = getState(), q = SEATS[this.chair!]; if (s.tool === 'none' && (['KeyW', 'KeyA', 'KeyS', 'KeyD'].some((k) => this.held.has(k)) || Math.hypot(this.stick.x, this.stick.y) > 0.4 || this.jump)) { this.jump = false; this.held.delete('Space'); this.getUp(); return; }
    this.rig.feet.set(q.x, q.y, q.z); this.rig.bob = 0; this.gait.speed = 0; this.world.light(q.x, q.z); const m = this.me; m.vx = m.vz = m.vy = m.lift = 0;
  }
  private sitIn(to: string | null, step = true): void {
    this.getUp(false); const was = getState().seat; if (to === was) return; this.letGo(); this.audio.motor(0);
    if (to === null) {
      const own = was === 'me', c = own ? this.cart : was ? this.remotes.get(was)?.cart.at : null; if (own) this.cart.v = this.cart.steer = 0;
      if (c && step) { const p = stepOut(c, !own, (x, z) => canStand(here.venue, x, z), true)!; this.me = standing(p.x, p.z); } this.body?.stand(); this.bodyYaw = this.rig.walkYaw; this.moveKey = '';
    } else { const c = to === 'me' ? this.cart : this.remotes.get(to)?.cart.at; if (c) { this.cartYaw = c.yaw; this.rig.walkYaw = c.yaw; this.rig.walkPitch = -0.12; } this.marker.mesh.visible = false; }
    this.rig.riding = to !== null; if (to === null) this.world.headlights(null); setState({ seat: to, cartNear: null });
  }
  private ride(dt: number): void {
    const seat = getState().seat!, own = seat === 'me', free = getState().tool === 'none' && this.rig.mode !== 'intro', on = (...k: string[]) => (k.some((c) => this.held.has(c)) ? 1 : 0), model = own ? this.cartModel : this.remotes.get(seat)?.cart;
    if (!model) { this.sitIn(null); return; }
    if (own) {
      const go = clamp(on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown') - this.stick.y, -1, 1), turn = clamp(on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft') + this.stick.x, -1, 1);
      const hit = drive(here.venue, this.cart, free ? { go, turn, brake: this.held.has('Space'), boost: this.boost || on('ShiftLeft', 'ShiftRight') > 0 } : { go: 0, turn: 0, brake: true }, dt, this.others);
      if (hit > 1.4 && this.clock - this.bumped > 0.4) { this.bumped = this.clock; this.audio.bump(hit / 8); }
      if (go || turn) this.stopWatching(); this.sendCart(); model.follow(this.cart, dt, true);
    }
    this.spray(model.at, dt); this.world.headlights({ x: model.at.x, z: model.at.z, yaw: model.at.yaw });
    const yaw = own ? this.cart.yaw : model.at.yaw, d = Math.atan2(Math.sin(yaw - this.cartYaw), Math.cos(yaw - this.cartYaw)); this.cartYaw = yaw; this.rig.walkYaw += d; this.bodyYaw = yaw;
    { const on = here.venue.surface(model.at.x, model.at.z); this.audio.motor(Math.abs(model.at.v) / CART_SPEED, dt, on === 'path' ? 'path' : on === 'sand' || on === 'beach' ? 'sand' : on === 'water' ? 'water' : 'grass'); }
    const p = model.seat(!own, new THREE.Vector3()), a = seatAt(model.at, !own); this.me = standing(a.x, a.z); this.rig.feet.copy(p); this.rig.bob = 0; this.world.light(a.x, a.z);
  }
  /** Bushes bend out of the way of whoever is nearest. */
  private part(): void {
    const near = [...this.carts().map((c) => ({ x: c.at.x, z: c.at.z, r: 2.1 })), { x: this.me.x, z: this.me.z, r: 0.75 }, ...(getState().mode === 'ball' ? [{ x: this.spot.x, z: this.spot.z, r: 1.5 }] : [])].sort((a, b) => Math.hypot(a.x - this.me.x, a.z - this.me.z) - Math.hypot(b.x - this.me.x, b.z - this.me.z));
    PUSHERS.value.forEach((p, i) => { const n = near[i]; if (n) p.set(n.x, n.z, n.r, 1); else p.w = 0; });
  }
  /** Water, sand and leaves thrown up by the wheels. */
  private spray(c: CartPose, dt: number): void {
    const v = here.venue, on = v.surface(c.x, c.z), wet = on === 'water' && v.deck(c.x, c.z) === null;
    const nx = c.x + Math.sin(c.yaw) * 1.1 * Math.sign(c.v), nz = c.z - Math.cos(c.yaw) * 1.1 * Math.sign(c.v);
    if (!wet && Math.abs(c.v) > 0.8 && this.world.bush(nx, nz)) {
      this.wash -= dt * Math.abs(c.v); if (this.wash > 0) return; this.wash = 0.7; const k = Math.min(1, Math.abs(c.v) / 5);
      this.effects.leaves({ x: nx, y: groundHeight(nx, nz) + 0.6, z: nz }, k); this.audio.rustle(k, { x: nx, z: nz }); return;
    }
    if ((!wet && on !== 'sand') || Math.abs(c.v) < 0.8) { this.wash = 0; return; }
    this.wash -= dt * Math.abs(c.v); if (this.wash > 0) return; this.wash = 0.5;
    const side = Math.random() < 0.5 ? -0.55 : 0.55, x = c.x + Math.cos(c.yaw) * side - Math.sin(c.yaw) * 0.6, z = c.z + Math.sin(c.yaw) * side + Math.cos(c.yaw) * 0.6;
    this.effects.wheel({ x, y: wet ? v.waterLevel(c.x, c.z) + 0.05 : groundHeight(x, z) + 0.05, z }, wet, Math.min(1, Math.abs(c.v) / 4));
  }
  private sendCart(): void {
    const t = performance.now(); if (t - this.cartSent < 95) return; const r = (v: number) => Math.round(v * 1000) / 1000, c = this.cart, msg = { x: r(c.x), z: r(c.z), yaw: r(c.yaw), v: r(c.v), steer: r(c.steer) }, key = JSON.stringify(msg);
    if (key !== this.cartKey && this.net.send({ t: 'drive', ...msg })) { this.cartKey = key; this.cartSent = t; }
  }
  /** The other carts out there: nothing drives through them. */
  private get others(): CartPose[] { return [...this.remotes.values()].filter((r) => !r.state.gone).map((r) => r.cart.at); }
  /** Every cart someone could get into. */
  private carts(): { id: string; name: string; at: CartPose; full: boolean }[] {
    const riders = (id: string) => [...this.remotes.values()].some((r) => r.state.seat === id && r.state.id !== id);
    return [{ id: 'me', name: 'your cart', at: this.cart, full: false }, ...[...this.remotes.values()].filter((r) => !r.state.gone).map((r) => ({ id: r.state.id, name: `${r.state.name}’s cart`, at: r.cart.at, full: riders(r.state.id) }))];
  }

  /** Whose cart the player's own bag was left on. */ private bagLeft: string | null = null;
  private loadBag(id: string, cart: string): void { const mine = { id: this.meId ?? 'me', bag: this.bagLeft }; loadBag([mine, ...[...this.remotes.values()].map((r) => r.state)], id, cart); this.bagLeft = mine.bag; }
  /** A rider's bag goes on the back of the cart they ride in, and stays there until they get into another one. */
  private loadBags(dt: number): void {
    const me = this.meId ?? 'me', seat = getState().seat, all = [{ id: me, seat: seat === 'me' ? me : seat, bag: this.bagLeft, kit: getState().profile.kit, stuff: getState().profile.stuff }, ...[...this.remotes.values()].filter((r) => !r.state.gone).map((r) => r.state)];
    const on = new Map(all.map((o) => { const c = bagOn(o); return [o.id, all.some((p) => p.id === c) ? c : o.id]; })); // a cart that has gone leaves the bag with its owner
    for (const o of all) (o.id === me ? this.cartModel : this.remotes.get(o.id)!.cart).carry(on.get(o.id) === o.id, all.find((p) => p !== o && p.seat === o.id) ?? all.find((p) => p !== o && on.get(p.id) === o.id) ?? null, dt);
  }
  /** Carts fade out while they stand near a ball being addressed or between it and the target, and when the eyes are right up against one. Golfers who have driven home fade with theirs. */
  private clearView(dt: number): void {
    const s = getState(), over = s.screen === 'playing' && s.mode === 'ball', a = s.aim * DEG, eye = this.cam.position, on = s.screen === 'playing' && this.rig.mode !== 'intro';
    const hide = (c: CartPose, seat: string): boolean => {
      if (over) { const x = c.x - this.spot.x, z = c.z - this.spot.z, ahead = x * Math.sin(a) - z * Math.cos(a), across = Math.abs(x * Math.cos(a) + z * Math.sin(a)); return Math.hypot(x, z) < 8 || (ahead > 0 && ahead < 45 && across < 2.2 + ahead * 0.12); }
      return on && s.seat !== seat && clearance(box(c.x, c.z, 0.62, 1.2, 1, -c.yaw), eye.x, eye.z).gap < 0.3 && eye.y - groundHeight(c.x, c.z) < 2.2;
    };
    this.cartModel.fader.toward(hide(this.cartModel.at, 'me') ? 0 : 1, dt);
    const plate = cartTitle(here.venue); this.cartModel.label(plate);
    for (const r of this.remotes.values()) { r.cart.label(plate); const to = r.state.gone || hide(r.cart.at, r.state.id) ? 0 : 1; r.cart.fader.toward(to, dt, r.state.gone ? 1.8 : 0.35); }
    for (const r of this.remotes.values()) { const c = r.state.seat && (r.state.seat === this.meId ? this.cartModel : this.remotes.get(r.state.seat)?.cart); r.avatar.fader.toward(r.state.gone ? 0 : c ? c.fader.value : 1, dt, r.state.gone ? 1.8 : 0.35); }
  }
  // ------------------------------------------------------------ on foot
  /** Turn the head. */
  private turn(yaw: number, down: number): void {
    const s = getState();
    if (s.screen !== 'playing' || this.rig.mode === 'intro') return;
    const k = Math.tan((this.cam.fov * DEG) / 2) / Math.tan(32 * DEG); // through the rangefinder the same movement turns less
    this.stopWatching(); if (s.tool === 'drone') { this.flyer.look(yaw, -down); return; }
    this.rig.look(yaw * (s.tool === 'scope' ? k : 1), -down * (s.tool === 'scope' ? k : 1));
  }
  /** On-screen stick: x right, y back, each -1..1. */
  setStick(x: number, y: number): void { this.stick.x = x; this.stick.y = y; }
  private boost = false; /** The boost button, held. */ setBoost(on: boolean): void { this.boost = on; }
  /** The drone's own two buttons for going up and down, on a touch screen. */ private rise = 0; setRise(n: number): void { this.rise = n; }
  pressJump(): void { this.audio.unlock(); this.jump = true; }
  toggleUnits(): void { const s = getState().settings, units = s.units === 'm' ? 'yd' : 'm'; this.applySettings({ ...s, units }); toast(units === 'm' ? 'Distances in metres' : 'Distances in yards'); }
  toggleView(): void { const s = getState().settings; this.applySettings({ ...s, third: !s.third }); toast(s.third ? 'First person' : 'Third person'); }
  /** The practice hole they are playing at, and the club they had before it. */ private drill: Target | null = null; private drilled: ClubId | null = null;
  /** Put a ball down on the marked spot and step up to it. */
  placeHere(): void {
    const s = getState();
    if (s.screen !== 'playing' || s.mode !== 'walk' || s.tool !== 'none' || s.seat || this.rig.mode === 'intro') return; this.getUp();
    this.audio.unlock(); if (s.spectating) return;
    const why = this.problem(this.wanted);
    if (why) { toast(why); return; }
    this.stopWatching(); this.letGo(); this.ping.hide(); this.pinged = null;
    this.spot = { ...this.wanted }; this.lastShotAt = -1e9; this.size = 1;
    if (this.round && !this.round.strokes) this.setRound({ ...this.round, lie: { ...this.spot } }); // teed where the player chose
    this.suggest(); setState({ mode: 'ball', phase: 'address', rehearsal: null, loose: false, cartNear: null });
    const drill = this.round ? null : drillAt(this.spot, this.rig.walkYaw); this.drill = drill;
    const line = drill ? wrapAim(Math.round((Math.atan2(drill.x - this.spot.x, drill.d + this.spot.z) / DEG) * 10) / 10) : this.round ? wrapAim(Math.round(lineOfPlay(this.round.hole, this.spot.x, this.spot.z) * 10) / 10) : 0; setState({ line });
    if (drill) { const putt = drill.on === 'putting' || here.venue.surface(this.spot.x, this.spot.z) === 'green', near = getClub(getState().club).kind; if (putt ? near !== 'putter' : near !== 'wedge') { this.drilled ??= getState().club; this.setClub(putt ? 'PT' : 'SW'); } const far = Math.hypot(drill.x - this.spot.x, drill.d + this.spot.z); this.size = putt ? clamp(puttSize(far + 0.3, this.myClubs, this.wet), 0.05, 1) : clamp(far / CLUB_DISTANCE[getState().club], 0.2, 1); } else if (this.drilled) { this.setClub(this.drilled); this.drilled = null; }
    this.setAim(this.round || drill ? line : this.rig.walkYaw / DEG);
    if (this.planned && this.plannedShot) this.takeAim(this.planned, this.plannedShot.club, this.plannedShot.size); this.planned = null;
    // Stand to the ball's side, or stay put if something is in the way there.
    const a = this.rig.aim * DEG, side = this.rig.side * 0.85, x = this.spot.x - side * Math.cos(a), z = this.spot.z - side * Math.sin(a);
    this.me = canStand(here.venue, x, z) ? standing(x, z) : standing(this.me.x, this.me.z);
    this.focus(); this.placeBall(); this.rig.address(); this.view.anim.lower(); this.audio.brush(0.1); this.sendMove(true);
  }
  /** Pick the ball up and walk off. A ball already in the air carries on and is still measured. */
  stepAway(): void {
    const s = getState();
    if (s.mode !== 'ball' || this.rig.pressing) return;
    if (s.practice) this.setPractice(false);
    if (s.tool !== 'none') this.setTool('none');
    this.stopWatching(); this.mine = null; this.wantsNext = false; this.onLive?.(null); this.letGo();
    this.view.anim.ready(); this.rig.stepBack = 0;
    const a = getState().aim * DEG;
    this.rig.walkYaw = this.bodyYaw = a; this.rig.walkPitch = -0.12;
    setState({ mode: 'walk', phase: 'address', aiming: false, plan: null });
    this.rig.walk(); this.placeBall(); this.guide.show(false); this.sendMove(true);
  }
  private problem(at: Spot): string | null {
    const r = this.round; if (this.up && !this.alone) return 'Your ball is still moving';
    if (r) {
      if (r.done) return 'Round finished'; if (r.wait) return 'Waiting for your partners'; if (this.up) return 'Your ball is still moving';
      const d = this.toLie(r); if (!r.strokes && d <= PLACE_REACH && [...this.remotes.values()].some((o) => o.state.ball && Math.hypot(o.state.ball.x - at.x, o.state.ball.z - at.z) < 0.35)) return 'Too close to another ball';
      return d <= PLACE_REACH ? null : `${r.strokes ? 'Your ball' : `Tee ${CARDS[r.hole].n}`}: ${farText(d)} away`; }
    return placeProblem(here.venue, at.x, at.z, [...this.remotes.values()].flatMap((o) => (o.state.ball ? [o.state.ball] : [])));
  }
  /** How far the next shot is: to the ball, or to the nearest place it may be teed. */
  private toLie(r: Round): number { const l = r.strokes ? r.lie : nearestTee(r.hole, this.me.x, this.me.z); return Math.hypot(l.x - this.me.x, l.z - this.me.z); }
  /** The free seat they are nearest to, counting those in front of their eyes as nearer. */
  private seatNear(): number | null {
    let best: number | null = null, close = SEAT_REACH; const a = this.rig.walkYaw, floor = floorAt(here.venue, this.me.x, this.me.z);
    SEATS.forEach((q, i) => { const dx = q.x - this.me.x, dz = q.z - this.me.z, d = Math.hypot(dx, dz); if (d > SEAT_REACH || Math.abs(q.y - floor) > 0.3) return; const k = d - ((dx * Math.sin(a) - dz * Math.cos(a)) / (d || 1)) * 0.35; if (k < close && ![...this.remotes.values()].some((r) => r.state.chair === i)) { close = k; best = i; } }); return best;
  }
  private walkAbout(dt: number): void {
    const s = getState(), on = (...k: string[]) => (k.some((c) => this.held.has(c)) ? 1 : 0), free = s.screen === 'playing' && s.tool === 'none' && this.rig.mode !== 'intro';
    let x = on('KeyD') - on('KeyA') + this.stick.x, y = on('KeyS') - on('KeyW') + this.stick.y;
    const push = Math.hypot(x, y); if (push > 1) { x /= push; y /= push; }
    if (!free) x = y = 0;
    if (x || y) this.stopWatching();
    const a = this.rig.walkYaw, c = Math.cos(a), n = Math.sin(a), run = on('ShiftLeft', 'ShiftRight') > 0 || Math.hypot(this.stick.x, this.stick.y) > 0.96, before = this.me.lift;
    walk(here.venue, this.me, { x: x * c - y * n, z: x * n + y * c, run, jump: free && (this.jump || this.held.has('Space')) }, dt);
    this.jump = false;
    let near: { id: string; name: string } | null = null, close = CART_REACH;
    for (const o of this.carts()) {
      const d = Math.hypot(o.at.x - this.me.x, o.at.z - this.me.z); if (d < close && !o.full) { close = d; near = { id: o.id, name: o.name }; }
      if (d < 2 && this.me.lift < 0.9) { const b = clearance(box(o.at.x, o.at.z, 0.58, 1.15, 1, -o.at.yaw), this.me.x, this.me.z), push = BODY_RADIUS - b.gap, x = this.me.x + b.nx * push, z = this.me.z + b.nz * push; if (push > 0 && canStand(here.venue, x, z)) { this.me.x = x; this.me.z = z; } }
    }
    if (near?.id !== s.cartNear?.id) setState({ cartNear: near });
    const chair = near || here.venue.id !== 'course' || Math.hypot(this.me.x - houseAt(here.venue.site ?? 0).x, this.me.z - houseAt(here.venue.site ?? 0).z) > 18 ? null : this.seatNear(); if (chair !== s.chairNear) setState({ chairNear: chair });
    const m = this.me, speed = Math.hypot(m.vx, m.vz), step = this.gait.stride, floor = floorAt(here.venue, m.x, m.z);
    // The body turns the way it walks; standing still it faces where the eyes do.
    if (!this.body?.doing) this.bodyYaw = spinTo(this.bodyYaw, speed > 0.4 ? Math.atan2(m.vx, -m.vz) : a, 1 - Math.exp(-dt * (speed > 0.4 ? 11 : 6)));
    this.gait.speed = speed < 0.05 ? 0 : speed; this.gait.lift = m.lift; this.gait.stride += (speed * dt * Math.PI) / (2 * strideLength(speed));
    const ground = here.venue.surface(m.x, m.z);
    { const off = this.staff?.bump(m.x, m.z) ?? this.crowd?.bump(m.x, m.z); if (off && canStand(here.venue, m.x + off.x, m.z + off.z)) { m.x += off.x; m.z += off.z; } }
    if (speed > 0.6 && this.body?.doing) this.body.perform(null);
    if (m.lift === 0 && (before > 0 || (speed > 0.6 && Math.floor(this.gait.stride / Math.PI) !== Math.floor(step / Math.PI)))) { this.audio.step(speed > 3.4 || before > 0, ground); if (here.venue.bush?.(m.x, m.z)) this.audio.rustle(0.25); }
    const f = this.rig.feet, ease = 1 - Math.exp(-dt * 16);
    f.set(m.x, f.y + (floor + m.lift - f.y) * (m.lift > 0 || before > 0 ? 1 : ease), m.z);
    this.rig.bob = m.lift ? 0 : -Math.cos(this.gait.stride * 2 - (speed > 3.6 ? 1.75 : 0.9)) * 0.016 * Math.min(1, speed / 2.5);
    this.world.light(m.x, m.z);
    if (free && !s.spectating) this.markSpot(speed); else this.marker.mesh.visible = false;
    this.sendMove(false);
  }
  /** The spot a ball would go: where the player is looking, if that is within reach, or just ahead of their feet. */
  private markSpot(speed: number): void {
    const a = this.rig.walkYaw, eye = this.cam.position, d = this.cam.getWorldDirection(new THREE.Vector3());
    let reach = 1.2;
    if (this.rig.out < 0.5 && d.y < -0.05) reach = clamp(((eye.y - floorAt(here.venue, this.me.x, this.me.z)) / -d.y) * Math.hypot(d.x, d.z), 0.75, 3);
    const look = { x: onGrid(this.me.x + Math.sin(a) * reach), z: onGrid(this.me.z - Math.cos(a) * reach) }, r = this.round, teeing = r && !r.done && !r.strokes && !this.up;
    // On the tee the ball goes wherever the player looks, as long as it is behind the markers.
    const at = this.wanted = !r ? look : teeing ? nearestTee(r.hole, look.x, look.z) : { ...r.lie };
    const why = this.problem(at);
    if (teeing) setBall(this.ball, this.tee, this.contact, why ? r.lie : at, getState().club, 1);
    this.marker.mesh.visible = speed < 3.4 && this.me.lift === 0 && (!this.round || !why); this.marker.set(at.x, at.z, here.venue.normal(at.x, at.z), !why);
    if (why !== getState().placeProblem) setState({ placeProblem: why });
  }
  /** The scorecard is open. */ carding = false; private lookSent: Look | null = null;
  /** Everyone sees what this player is reading. */
  private showLook(): void {
    const s = getState(), flying = s.tool === 'drone', at: Look | null = s.screen !== 'playing' ? null : s.tool === 'book' || s.tool === 'scope' ? s.tool : this.carding ? 'card' : null; this.body?.look(s.mode === 'walk' || s.seat ? (flying ? 'remote' : at) : null);
    if (at !== this.lookSent && this.net.send({ t: 'look', at })) this.lookSent = at;
  }
  private sendMove(now: boolean): void {
    if (getState().screen !== 'playing' || getState().seat) return;
    const t = performance.now(), m = this.me, ball = getState().mode === 'ball' && (!this.round || getState().phase === 'address') ? this.spot : null, r = (v: number, k: number) => Math.round(v * k) / k;
    const msg = { x: r(m.x, 1000), z: r(m.z, 1000), yaw: r(wrapAim((getState().tool === 'scope' ? this.rig.scopeYaw : this.bodyYaw) / DEG), 10), lift: r(m.lift, 100), ball }, key = JSON.stringify(msg);
    if (key === this.moveKey || (!now && t - this.moveSent < 95)) return;
    if (this.net.send({ t: 'move', ...msg })) { this.moveKey = key; this.moveSent = t; }
  }

  // ------------------------------------------------------------ aiming
  /** Hold-to-aim button. The keyboard uses Space. */
  setAimHeld(on: boolean): void { this.holdAim = on; if (on && getState().phase !== 'address') this.nextBall(); }
  /** Move the target: sideways turns the shot, up and down changes how big a swing is planned. */
  aimBy(dx: number, dy: number): void {
    if (!getState().aiming) return;
    this.setAimFine(this.rig.aim + dx * 0.05);
    this.size = clamp(this.size - dy * 0.0022, 0.1, 1);
  }
  private aimExact = 0;
  /** Keeps the fraction the display rounds off, so slow movements still add up. */
  private setAimFine(deg: number): void {
    if (Math.abs(this.aimExact - this.rig.aim) > 0.06) this.aimExact = this.rig.aim;
    this.aimExact = wrapAim(this.aimExact + (deg - this.rig.aim)); this.setAim(this.aimExact);
  }
  private updatePlan(): void {
    const s = getState(), ready = s.mode === 'ball' && s.phase === 'address' && s.tool === 'none';
    const aiming = ready && !this.rig.pressing && (this.holdAim || this.held.has('Space')) && this.rig.mode !== 'intro';
    if (aiming !== s.aiming) { if (aiming) this.stopWatching(); setState({ aiming }); this.net.send({ t: 'gaze', on: aiming }); this.guide.show(aiming); this.view.anim.lower(); }
    this.rig.aiming = aiming;
    if (!ready) return;
    const size = Math.round(this.size * 100) / 100, key = `${s.club}|${s.aim}|${size}|${this.spot.x}|${this.spot.z}|${s.shape}|${s.loft}`;
    if (key === this.planKey) return;
    this.planKey = key;
    const roll = s.club === 'PT' ? puttRoll(size, undefined, this.wet) : 0, pin = this.round ? this.pinSpot() : this.drill && { x: this.drill.x, z: -this.drill.d }, past = roll && pin ? roll - Math.hypot(pin.x - this.spot.x, pin.z - this.spot.z) : null;
    const p = roll ? this.guide.putt(this.origin, s.aim, roll) : this.guide.plan(this.clean(size), this.origin, s.aim);
    // Over a putt the eyes stay on the hole's distance, so the mark can be seen to fall short of it or run past.
    const eye = past === null ? p.land : { x: this.origin.x + Math.sin(s.aim * DEG) * (roll - past), y: -99, z: this.origin.z - Math.cos(s.aim * DEG) * (roll - past) };
    this.rig.aimPoint.set(eye.x, Math.max(eye.y, groundHeight(eye.x, eye.z)), eye.z);
    setState({ plan: { size, past, metres: p.metres, offline: p.offline, rise: Math.round(groundHeight(p.land.x, p.land.z) - groundHeight(this.spot.x, this.spot.z)) } });
  }

  private resize = (): void => {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    const enough = this.reel ? Math.max((this.pocket ? 1280 : CLIP.w) / w, (this.pocket ? 720 : CLIP.h) / h) : 0; // what is being filmed is filmed sharp
    const ratio = Math.max(enough, 0) || Math.min(devicePixelRatio || 1, this.quality.maxPixelRatio) * (getState().tool === 'book' ? Math.max(0.9, this.adaptive.scale) : this.adaptive.scale); // small print must stay readable
    this.renderer.setPixelRatio(ratio); this.renderer.setSize(w, h, false);
    this.renderer.getDrawingBufferSize(this.res);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    this.view.setEye(this.rig.layout(this.cam.aspect));
  };
  /** Each situation answers only to its own keys; everything else is ignored until it is over. */
  private onKey = (e: KeyboardEvent): void => {
    const s = getState(), at = e.target as HTMLElement | null;
    if (s.screen !== 'playing' || e.ctrlKey || e.metaKey || e.altKey || at?.closest?.('input,[role=dialog]')) return;
    // Someone moving through the buttons with the keyboard keeps normal button behaviour.
    if (at?.closest?.('button') && ['Space', 'Enter'].includes(e.code)) return;
    const first = !e.repeat, k = e.code, once = (f: () => void) => { if (first) f(); };
    if (this.rig.mode === 'intro') return;
    let used = true;
    if (this.ballCam.stage === 'keep' && (k === 'KeyB' || k === 'KeyZ')) { once(() => { if (k === 'KeyB') void this.saveClip(); else this.closeClip(); }); e.preventDefault(); return; }
    if (s.lifted && k === 'KeyZ') { once(() => this.undoPickUp()); e.preventDefault(); return; }
    if (s.emoting && k === 'Escape') { setState({ emoting: false }); e.preventDefault(); return; }
    if (k === 'Tab') { once(() => { if (s.mode === 'walk' && s.tool === 'none') setState({ loose: !s.loose }); }); e.preventDefault(); return; }
    if (s.tool === 'book') {
      if (k === 'KeyE' || k === 'ArrowRight' || k === 'PageDown') once(() => this.turnPage(1));
      else if (k === 'KeyQ' || k === 'ArrowLeft' || k === 'PageUp') once(() => this.turnPage(-1));
      else if (k === 'KeyY' || k === 'Escape') once(() => this.setTool('none'));
      else if (k === 'KeyR') once(() => this.setTool('scope')); else if (k === 'Equal' || k === 'NumpadAdd') this.zoomBook(1.4); else if (k === 'Minus' || k === 'NumpadSubtract') this.zoomBook(1 / 1.4); else used = false;
    } else if (s.tool === 'scope') {
      if (k === 'KeyR' || k === 'Escape') once(() => this.setTool('none'));
      else if (k === 'KeyF' || k === 'Enter') once(() => this.measure(this.cam.getWorldDirection(new THREE.Vector3())));
      else if (['KeyE', 'Equal', 'NumpadAdd', 'ArrowUp'].includes(k)) this.zoomScope(1.15); else if (['KeyQ', 'Minus', 'NumpadSubtract', 'ArrowDown'].includes(k)) this.zoomScope(1 / 1.15);
      else if (k === 'KeyY') once(() => this.setTool('book')); else used = false;
    } else if (s.tool === 'drone') {
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'Space', 'ShiftLeft', 'ShiftRight'].includes(k)) this.held.add(k);
      else if (k === 'KeyI' || k === 'Escape') once(() => this.setTool('none')); else if (k === 'KeyR') once(() => void this.record()); else if (k === 'KeyF' || k === 'Enter') once(() => void this.photo());
      else if (k === 'KeyT') once(() => this.trackMe()); else if (k === 'KeyX') once(() => this.recallDrone()); else if (k === 'Equal' || k === 'NumpadAdd') this.flyer.zoom(1.15); else if (k === 'Minus' || k === 'NumpadSubtract') this.flyer.zoom(1 / 1.15); else used = false;
    } else if (s.mode === 'walk') {
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight', 'Space'].includes(k) || (s.seat && k.startsWith('Arrow'))) { this.held.add(k); if (k === 'Space' && first) this.jump = true; }
      else if (k === 'KeyF') once(() => this.placeHere()); else if (k === 'KeyC') once(() => this.toggleCart()); else if (k === 'KeyG') once(() => this.goToBall()); else if (k === 'KeyN') once(() => this.hurry()); else used = false;
    } else if (k === 'Space') { if (first && s.phase !== 'address') this.nextBall(); this.held.add(k); }
    else if (k === 'KeyF') once(() => this.stepAway());
    else if (k === 'KeyN') once(() => this.nextBall());
    else if (k === 'KeyX') once(() => this.cycleShape(e.shiftKey ? -1 : 1));
    else if (k === 'KeyU' || k === 'KeyJ') { if (first || s.club !== 'PT') this.tiltBy(k === 'KeyU' ? 1 : -1); } // held down, it keeps going
    else if (k === 'KeyP') once(() => this.setPractice(!getState().practice));
    else if (k === 'Escape') this.setPractice(false);
    else if (k === 'ArrowLeft' || k === 'ArrowRight') this.setAim(s.aim + (k === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 0.2 : 1));
    else used = false;
    if (!used && s.tool === 'none') {
      used = true;
      if (k === 'ArrowUp' || k === 'KeyQ') this.cycleClub(-1); else if (k === 'ArrowDown' || k === 'KeyE') this.cycleClub(1);
      else if (k === 'KeyY') once(() => this.setTool('book')); else if (k === 'KeyR') once(() => this.setTool('scope')); else if (k === 'KeyI' && this.pilot) once(() => this.setTool('drone'));
      else if (k === 'Digit0' && s.magnet && s.club !== 'PT') once(() => { this.setIntoHole(!s.intoHole); toast(s.intoHole ? 'Into the hole: off' : 'Into the hole: on'); }); else if (/^Digit[1-4]$/.test(k)) once(() => { this.emote(EMOTES[+k[5] - 1]); setState({ emoting: false }); }); else if (k === 'KeyH') once(() => { if (s.seat) toast('Get out of the cart first'); else setState({ emoting: !s.emoting }); }); else if (k === 'KeyL') once(() => this.toggleUnits()); else if (k === 'KeyT') once(() => { if (this.round || s.spectating) this.onCard?.(); else toast('The scorecard is for the course'); }); else if (k === 'KeyK' && canConcede(this.round)) once(() => this.concede()); else if (k === 'KeyO' && this.chart) once(() => this.onMap?.()); else if (k === 'KeyV') once(() => this.toggleView()); else if (k === 'KeyM') once(() => { if (s.tunable) this.onMusic?.(); else this.noRadio(); }); else used = false;
    }
    if (used) e.preventDefault();
  };
  /** Opens the map of the course. */ onMap: (() => void) | null = null;
  /** The course seen from above, worked out when it was built. */ get chart(): World['chart'] { return here.venue.id === 'course' ? this.out?.chart ?? null : null; }
  /** The holes being played. */ get routeNow() { return this.round?.route ?? getState().game?.route ?? getState().route; }
  /** Where everybody is, for the map: on foot, or wherever the cart they sit in has got to. */
  whereabouts(): { id: string; x: number; z: number; yaw: number; you: boolean; ball: Spot | null }[] {
    const seated = (s: string | null, own: Spot & { yaw: number }) => { const c = s === null ? null : s === 'me' || s === this.meId ? this.cart : this.remotes.get(s)?.cart.at; return c ? { x: c.x, z: c.z, yaw: c.yaw / DEG } : own; }, l = [...this.remotes.values()].map((r) => ({ id: r.state.id, you: false, ball: r.state.round && !r.state.round.done ? r.state.round.lie : null, ...seated(r.state.seat, { x: r.state.x, z: r.state.z, yaw: r.state.yaw }) }));
    return [...l, { id: this.meId || 'me', you: true, ball: this.round && !this.round.done ? this.round.lie : null, ...seated(getState().seat, { x: this.me.x, z: this.me.z, yaw: this.rig.yaw / DEG }) }];
  }
  /** Opens the scorecard. */ onCard: (() => void) | null = null;
  /** Scroll up for a longer club, down for a shorter one; with the book open it turns the pages. */
  private onWheel = (e: WheelEvent): void => {
    const s = getState(); if (s.screen !== 'playing' || (e.target as HTMLElement | null)?.closest?.('[role=dialog],.roster ul')) return;
    e.preventDefault(); if (this.rig.mode === 'intro' || this.rig.pressing) return;
    const now = performance.now(), dy = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1); if (s.tool === 'scope') { this.zoomScope(Math.exp(clamp(-dy, -150, 150) * 0.0016)); return; } if (s.tool === 'drone') { this.flyer.zoom(Math.exp(clamp(-dy, -150, 150) * 0.0012)); return; } if (now - this.wheelAt > 260 || Math.sign(dy) !== Math.sign(this.wheel)) this.wheel = 0;
    // One notch of a wheel is one club; a trackpad has to travel about as far.
    this.wheel += dy; if (Math.abs(this.wheel) < 60 || now - this.wheelStep < (s.tool === 'book' ? 420 : 85)) { this.wheelAt = now; return; }
    this.wheelAt = this.wheelStep = now; const step = Math.sign(this.wheel); this.wheel = 0; if (s.tool === 'book') this.turnPage(step); else this.cycleClub(step);
  };
  private wheelStep = 0;
  /** Until the distances are worked out again. On a cart they change too fast to read, and each change is drawn afresh. */ private toldIn = 0;
  private onKeyUp = (e: KeyboardEvent): void => { this.held.delete(e.code); };
  /** Drop every held control, so nothing sticks when the window loses focus or the situation changes. */
  private letGo = (): void => { this.held.clear(); this.stick.x = this.stick.y = 0; this.jump = this.holdAim = false; };

  private frame = (now: number): void => {
    const dt = Math.min((now - this.lastFrame) / 1000, 0.25);
    this.lastFrame = now;
    if (dt <= 0) return;
    this.clock += dt;
    const { screen, aim, phase } = getState();
    if (screen === 'loading') return;
    if (getState().tool !== 'book') this.adaptive.tick(dt, getState().seat !== null || this.rig.pressing || getState().phase === 'swinging' || !!this.up);
    this.audio.update(dt);

    if (this.wantsNext) this.nextBall();
    const onFoot = getState().mode === 'walk';
    { const s = getState(); this.pointer.steer(screen === 'playing' && !s.aiming && (s.tool === 'book' || (s.tool === 'none' && (s.mode === 'ball' || s.loose))), true); }
    if (getState().seat !== 'me' || !onFoot || screen !== 'playing') this.cartModel.follow(this.cart, dt, true);
    if (onFoot && screen === 'playing') { if (getState().seat) this.ride(dt); else if (this.chair !== null) this.lounging(); else this.walkAbout(dt); } else this.marker.mesh.visible = false;
    if ((this.toldIn -= dt) <= 0 || !getState().seat) { this.toldIn = 0.4; this.markLie(); this.showGoal(); this.toFlag(); } this.readGreen(); this.readWind(); this.tracks.update(this.clock, this.carts());
    this.updatePlan();
    const shot = this.mine;
    if (shot?.flight && phase !== 'address') {
      if (shot.settledAt !== null && this.clock - shot.settledAt > RESULT_HOLD) this.nextBall();
      else {
        if (this.clock - shot.hitAt > EYES_DOWN) this.rig.follow(shot.flight.position);
        const sim = shot.flight.sim, live = Math.floor(shot.card.club === 'PT' ? sim.distance : sim.carry ?? sim.distance);
        if (live !== this.lastLive) { this.lastLive = live; this.onLive?.(live); }
      }
    }
    for (const f of this.flights) if (!f.update(dt, this.res)) { f.dispose(); this.flights.delete(f); }
    for (const r of this.remotes.values()) {
      { const on = r.gone || r.flight || !r.state.ball ? this.lying(r) : null; if (r.lies !== (on ? `${on.x}|${on.z}` : '')) this.placeRemoteBall(r); }
      if (r.released && this.clock > r.holdTill) { r.released = false; r.state.ball = null; this.placeRemoteBall(r); }
      r.cart.follow(r.state.cart, dt, false); this.poseRemote(r, dt); r.avatar.update(dt, this.cam);
      this.sizeRemoteBall(r);
      if (getState().watching === r.state.id) this.rig.watch(r.avatar.focusPoint(new THREE.Vector3()));
    }
    this.loadBags(dt); this.clearView(dt);
    this.standAt(aim);
    this.showLook(); this.rig.show = !!this.body?.doing;
    for (const r of this.remotes.values()) if (r.avatar.doing && r.gait.speed > 0.6) r.avatar.perform(null);
    this.claps = this.claps.filter((c) => c.at > this.clock || (this.staff?.admire(c.x, c.z, c.who), false));
    if (this.world === this.lounge) this.lounge.visit(siteOn(getState().route)); // the clubhouse is that of the course that is picked
    else { this.staff?.update(dt, this.cam, screen === 'playing' ? this.me : { x: 1e6, z: 1e6 }, [...this.remotes.values()].map((r) => r.at), this.awaited()); this.watchers(dt); this.wild?.update(dt, this.cam, this.cam.position); }
    this.listen(); this.listenToCarts();
    this.view.update(dt, aim, this.rig.down);
    this.divots.update(dt); this.part();
    this.effects.update(dt, this.res.y / (2 * Math.tan((this.cam.fov * DEG) / 2)));

    if (screen === 'playing') this.rig.update(dt, this.view.anim.s);
    else this.menuCamera(dt);
    const air = this.fly(dt); this.lightenAll(performance.now() + 3); this.guide.update(this.cam, this.res);
    const { mode, out } = this.rig;
    this.view.visible = screen === 'playing' && getState().mode === 'ball' && out < 0.06 && mode !== 'watch' && mode !== 'scope';
    this.book.update(dt, this.cam, this.rig.side, this.clock, this.res.y); if (screen === 'playing' && phase !== 'swinging' && !this.rig.pressing && !this.flights.size) this.ahead();
    if (air) this.view.visible = false; this.flagMark(); Marker.draw(this.cam, getState().tool !== 'book' && !air);
    if (this.body) {
      const b = this.body, { anim } = b, playing = screen === 'playing';
      b.visible = playing ? mode !== 'intro' : true;
      const ride = playing && getState().seat, car = ride ? (ride === 'me' ? this.cartModel : this.remotes.get(ride)?.cart) : undefined;
      if (car) { b.sit(car.seat(ride !== 'me', new THREE.Vector3()), car.quaternion, ride === 'me' ? this.cart.steer : null); b.show(out > 0.25 ? 'all' : 'shadow'); }
      else if (playing && onFoot && this.chair !== null) { const q = SEATS[this.chair]; b.sit(new THREE.Vector3(q.x, q.y, q.z), new THREE.Quaternion().setFromAxisAngle(UP, -q.yaw), null, true); b.show(out > 0.25 ? 'all' : 'shadow'); }
      else if (playing && !onFoot) { b.stand(); b.position.copy(this.view.position); b.setGait(null); b.setAim(aim); b.show(out >= 0.06 ? 'all' : this.rig.down > 0.55 ? 'feet' : 'shadow'); }
      else {
        const y = playing ? this.rig.feet.y : floorAt(here.venue, this.me.x, this.me.z); b.stand();
        b.position.set(this.me.x, y, this.me.z); b.setGait(this.gait, playing ? this.bodyYaw : this.menuYaw); b.show(!playing || out > 0.25 ? 'all' : 'shadow');
      }
      if (air) b.show('all'); b.bare = air || !playing || getState().spectating || !!this.round?.done; b.eyeing = playing && getState().aiming; anim.watching = this.view.anim.watching; anim.s = this.view.anim.s; anim.open = this.view.anim.open; b.update(dt, this.cam);
    }
    if (screen !== 'playing') this.turnStand(dt);
    this.cam.updateMatrixWorld(); this.pinVideo(dt); if (screen === 'playing') { this.film(dt); this.airwork(dt); }
    this.world.update(this.clock, this.cam, this.res.y / (2 * Math.tan((this.cam.fov * DEG) / 2)));
    const back = this.tuck();
    if (getState().tool !== 'book') this.world.reflect(this.cam, this.res.x, this.res.y, this.privately);
    // A phone redraws the crisp shadows every other frame; a half step behind cannot be seen, and it is a tenth of the work.
    if (this.pocket) { const r = this.renderer.shadowMap; r.autoUpdate = false; if ((this.beat = !this.beat) || this.stale) r.needsUpdate = true; this.stale = false; }
    this.studio.work(); const away = air ? this.unseen() : null;
    if (this.covered && screen === 'menu') { /* pictures lie over all of it */ } else if (this.post) this.post.render(this.world.scene, this.cam, this.res.x, this.res.y, 'main', this.rig.mode !== 'scope'); else this.renderer.render(this.world.scene, this.cam);
    if (away) { this.keepFrame(); away(); } back();
  };
  /** Over a putt, and until the player steps away, nobody else's ball is there to bother them. */
  private get tucked(): boolean { const s = getState(); if (s.screen !== 'playing' || s.mode !== 'ball' || s.spectating || s.tool === 'drone') return false; const at = this.mine?.origin ?? this.spot; return here.venue.surface(at.x, at.z) === 'green'; }
  /** Leaves the balls of the others out of the next picture. What it gives back puts them where they were. */
  private tuck(): () => void {
    if (!this.tucked) return () => {};
    const own = this.mine?.flight ?? this.up?.flight, air = [...this.flights].filter((f) => f !== own), was = [...this.remotes.values()].flatMap((r) => [r.ball, r.tee, r.shadow, r.tag.group]).map((o) => [o, o.visible] as const);
    for (const f of air) f.show(false); for (const [o] of was) o.visible = false;
    return () => { for (const f of air) f.show(true); for (const [o, on] of was) o.visible = on; };
  }
  /** Draw the ball cam's picture first, copy it to its window, then let the main view paint over it. */
  private film(dt: number): void {
    const cam = this.ballCam, s = getState(), up = this.up, anim = this.view.anim;
    cam.remember(dt, anim.s, anim.open);
    if (cam.stage === 'flight') {
      if (up?.flight) cam.drone.fly(dt, up.flight.position, up.flight.finished); else { this.lingering ??= this.mine?.flight ?? null; cam.drone.fly(dt, this.lingering?.position ?? cam.drone.cam.position, true); }
      if (cam.drone.stopped > LINGER) { this.lingering = null; this.offerClip(); return; }
    } else if (s.settings.clip && s.mode === 'ball' && s.phase === 'address' && s.tool === 'none') cam.address(this.origin, s.aim, s.club === 'PT', this.rig.side); else if (s.mode !== 'ball') cam.leave();
    if (this.making) { this.produce(); return; }
    if (cam.stage === 'keep' && cam.open && !this.ending && !this.replay.step(Math.min(dt, 0.1), cam.size.y)) this.replay.rewind();
    if (!cam.wants(dt, Math.abs(anim.s) > 0.002 || s.aiming) || !cam.open) return;
    const { x: w, y: h } = cam.size; if (cam.stage === 'keep') this.shootReplay(w, h); else this.shootLive(w, h);
    cam.copy(this.canvas, this.res.y);
  }
  // ------------------------------------------------------------ the owner's drone
  private flyer!: Flyer; private reel: { maker: ClipMaker; t: number; due: number; told: number } | null = null; private droneCanvas: HTMLCanvasElement | null = null;
  /** Only the owner of the game has one. The private preview has nobody to sign in, and is theirs alone. */
  get pilot(): boolean { return import.meta.env.VITE_SOLO === '1' || !!getState().account?.owner; }
  /** Moves it, and looks through it while the remote is in hand. */
  private fly(dt: number): boolean {
    const f = this.flyer, s = getState(); if (!f.up) return false; if (s.screen !== 'playing' || !this.pilot) { this.recallDrone(); return false; }
    const on = (...k: string[]) => (k.some((c) => this.held.has(c)) ? 1 : 0), air = s.tool === 'drone', seat = s.seat && (s.seat === 'me' ? this.cartModel : this.remotes.get(s.seat)?.cart), at = seat ? seat.at : this.me, eyes = LENS.set(at.x, floorAt(here.venue, at.x, at.z) + 1.25, at.z);
    f.update(dt, air ? { x: clamp(on('KeyD') - on('KeyA') + this.stick.x, -1, 1), y: clamp(on('KeyW') - on('KeyS') - this.stick.y, -1, 1), rise: clamp(on('KeyE', 'Space') - on('KeyQ') + this.rise, -1, 1), fast: on('ShiftLeft', 'ShiftRight') > 0 || Math.hypot(this.stick.x, this.stick.y) > 0.97 } : null, at, eyes);
    if (!air) return false; const { aspect } = this.cam; this.cam.position.copy(f.cam.position); this.cam.quaternion.copy(f.cam.quaternion); this.cam.aspect = aspect; this.cam.fov = f.cam.fov; this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
    const p = f.focus(LOOK); this.world.light(p.x, p.z); f.group.visible = false; return true;
  }
  /** Out of the drone's sight goes whatever only the player's own eyes see, and every name. Call the answer to bring it back. */
  private unseen(): () => void {
    const own = [...this.privately, this.flyer.group].map((o) => [o, o.visible] as const), b = this.body, was = b && ([b.visible, b.shown] as const); for (const [o] of own) o.visible = false;
    if (b) { b.visible = true; b.show('all'); b.tag(false); } for (const r of this.remotes.values()) r.avatar.tag(false);
    return () => { for (const [o, on] of own) o.visible = on; if (b && was) { b.visible = was[0]; b.show(was[1]!); b.tag(true); } for (const r of this.remotes.values()) r.avatar.tag(true); };
  }
  /** Filming while it hangs there by itself: a picture of its own thirty times a second, drawn before the player's. */
  private airwork(dt: number): void {
    const r = this.reel; if (!r) return; if (r.maker.broken) { this.dropReel(); toast('This browser could not make the video'); return; }
    r.t += Math.min(dt, 0.1); r.due -= dt; const secs = Math.floor(r.t); if (secs !== r.told) { r.told = secs; setState((s) => ({ drone: s.drone && { ...s.drone, rec: secs } })); } if (r.t > REEL_MAX) { void this.record(); return; }
    if (getState().tool === 'drone' || r.due > 0 || r.maker.busy || this.making) return; r.due = Math.max(r.due + 1 / 30, 0);
    const h = Math.min(this.res.y, CLIP.h, Math.floor((this.res.x * 9) / 16)), w = Math.round((h * 16) / 9); this.shootAir(w, h); r.maker.add(this.canvas, r.t, [0, this.res.y - h, w, h]); this.showFrame(0, this.res.y - h, w, h);
  }
  private shootAir(w: number, h: number, land = 4): void {
    const back = this.unseen(), { cam } = this.flyer, size = new THREE.Vector2(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); for (const f of this.flights) f.seenBy(size);
    const p = this.flyer.focus(LOOK), far = Math.hypot(p.x - this.me.x, p.z - this.me.z) > 14, sun = far ? this.world.shine() : null; if (sun) this.world.light(p.x, p.z);
    this.expose(cam, w, h, far, land, true); if (sun) this.world.shine(sun); for (const f of this.flights) f.seenBy(this.res); back();
  }
  /** While the player flies it, what they see is what it films. */
  private keepFrame(): void {
    const r = this.reel; if (!r || r.due > 0 || r.maker.busy || r.maker.broken) return; r.due = Math.max(r.due + 1 / r.maker.fps, 0); const { x: W, y: H } = this.res, w = Math.min(W, (H * 16) / 9), h = (w * 9) / 16; r.maker.add(this.canvas, r.t, [(W - w) / 2, (H - h) / 2, w, h]);
  }
  private showFrame(x: number, y: number, w: number, h: number): void { const c = this.droneCanvas; if (c) c.getContext('2d', { alpha: false })!.drawImage(this.canvas, x, y, w, h, 0, 0, c.width, c.height); }
  setDroneCanvas(c: HTMLCanvasElement | null): void { this.droneCanvas = c; if (c) { c.width = 480; c.height = 270; } }
  /** Starts recording, or stops and saves it. */
  async record(): Promise<void> {
    const s = getState(); if (!s.drone || s.drone.saving) return; const r = this.reel, tell = (d: Partial<NonNullable<typeof s.drone>>) => setState((n) => ({ drone: n.drone && { ...n.drone, ...d } }));
    if (r) {
      this.reel = null; this.resize(); tell({ rec: null, saving: true });
      try { const said = await deliver(await r.maker.finish(), 'Video saved to your downloads'); if (said) toast(said); } catch { toast('This browser could not make the video'); } tell({ saving: false }); this.post?.drop('clip'); return;
    }
    tell({ saving: true }); const maker = await ClipMaker.open(this.quality.level === 'high' && !this.pocket ? 60 : 30, `drone ${stampNow()}`, true).catch(() => null); tell({ saving: false }); if (!this.flyer.up) { maker?.drop(); return; }
    if (!maker) { toast('This browser cannot save video. Try the latest Chrome, Edge or Safari'); return; } this.reel = { maker, t: 0, due: 0, told: 0 }; tell({ rec: 0 }); this.resize();
  }
  private dropReel(): void { this.reel?.maker.drop(); if (this.reel) { this.reel = null; this.resize(); setState((s) => ({ drone: s.drone && { ...s.drone, rec: null } })); } }
  /** One picture from the drone, in 4K where the machine can. */
  async photo(): Promise<void> {
    const s = getState(); if (!s.drone) return; const [w, h] = this.pocket || this.quality.level === 'low' ? [1920, 1080] : [3840, 2160], paper = document.createElement('canvas'); paper.width = w; paper.height = h;
    this.renderer.setPixelRatio(1); this.renderer.setSize(w, h, false); this.res.set(w, h); this.shootAir(w, h, 60); paper.getContext('2d', { alpha: false })!.drawImage(this.canvas, 0, 0); this.post?.drop('photo'); this.resize(); this.audio.page();
    const blob = await new Promise<Blob | null>((ok) => paper.toBlob(ok, 'image/jpeg', 0.95)); if (!blob) { toast('The picture could not be saved'); return; }
    const said = await deliver(new File([blob], `concede-drone-${stampNow()}.jpg`, { type: 'image/jpeg' }), 'Picture saved to your downloads'); if (said) toast(said);
  }
  trackMe(): void { const f = this.flyer; if (!f.up) return; f.track = !f.track; setState((s) => ({ drone: s.drone && { ...s.drone, track: f.track } })); toast(f.track ? 'The drone keeps its lens on you' : 'The drone looks where you left it'); }
  /** Back in its case. What was being recorded is saved. */
  recallDrone(): void { if (!this.flyer.up) return; if (this.reel) void this.record(); if (getState().tool === 'drone') this.setTool('none'); this.flyer.land(); setState({ drone: null }); }
  private lingering: Flight | null = null;
  /** The shot is over: play it again in the window for as long as the player might want to keep it. */
  private offerClip(): void { this.recast(); this.ballCam.offer(); if (this.ballCam.take) this.replay.load(this.ballCam.take); }
  /** Who plays the shot again: a second golfer just like the player's own. Made before the round, as it takes a third of a second on a phone. */
  private recast(): void {
    const { profile } = getState(), key = JSON.stringify([profile.outfit, profile.hand, profile.kit, paintOf(profile.stuff)]); if (this.actorKey !== key) { this.actorKey = key; this.replay.cast(new Avatar(this.asPlayer(profile), true, true)); }
  }
  /** Everything that belongs to the player's own eyes, which no other camera may see. */
  private get privately(): THREE.Object3D[] { return [this.view, this.book, this.marker.mesh, this.ping.group, this.lieMark.group, this.pinMark.group, this.goalMark.group, this.grid.group, ...this.guide.parts]; }
  private shootLive(w: number, h: number): void {
    const shown = this.privately.map((o) => [o, o.visible] as const), b = this.body, seen = b?.visible, part = b?.shown, f = this.up?.flight ?? this.lingering; for (const [o] of shown) o.visible = false;
    if (b) { b.visible = true; b.show('all'); b.tag(false); } f?.seenBy(this.ballCam.size); this.names(this.ballCam.drone.cam); const back = this.tuck();
    this.expose(this.ballCam.drone.cam, w, h, false); back(); this.names(this.cam);
    f?.seenBy(this.res); for (const [o, on] of shown) o.visible = on; if (b) { b.visible = seen!; b.show(part!); b.tag(true); }
  }
  /** Names over heads are sized for one camera at a time. */
  private names(cam: THREE.PerspectiveCamera): void { for (const r of this.remotes.values()) r.avatar.sizeTag(cam); }
  private shootReplay(w: number, h: number, land = 2): void {
    const r = this.replay, hide = [...this.privately, this.ball, this.tee, this.contact, ...(this.body ? [this.body] : [])], shown = hide.map((o) => [o, o.visible] as const), near = r.now < 2.4, take = this.ballCam.take!, o = near ? take.origin : r.at, sun = this.world.shine();
    // The player and their cart have moved on since. The cart goes back to where it stood, and the shadows are drawn anew wherever theirs would otherwise lie without them.
    const c = this.cartModel, was = [c.visible, c.position.clone(), c.quaternion.clone()] as const, far = (p: { x: number; z: number }) => Math.hypot(p.x - o.x, p.z - o.z), fresh = near || !!this.making || far(this.me) < 75 || far(c.at) < 75;
    c.visible = !!take.cart && c.fader.value >= 1; if (take.cart) { c.position.copy(take.cart.at as THREE.Vector3); c.quaternion.fromArray(take.cart.turn); }
    for (const [x] of shown) x.visible = false; this.scars.visible = r.now >= 0;
    for (const f of this.flights) f.show(false); r.group.visible = true; r.focus(); if (fresh) this.world.light(o.x, o.z); this.names(r.drone.cam);
    this.expose(r.drone.cam, w, h, fresh, land);
    if (fresh) this.world.shine(sun); this.names(this.cam); [c.visible] = was; c.position.copy(was[1]); c.quaternion.copy(was[2]); c.updateMatrixWorld(); r.group.visible = false; this.scars.visible = true; for (const f of this.flights) f.show(true); for (const [x, on] of shown) x.visible = on;
  }
  /** One picture in the corner of the canvas. */
  private expose(cam: THREE.PerspectiveCamera, w: number, h: number, shadows: boolean, land = 2, /** As good as it gets, whatever its size. */ fine = w === CLIP.w): void {
    const r = this.renderer, ratio = r.getPixelRatio(), auto = r.shadowMap.autoUpdate; this.world.drone(cam, land, this.pocket && !fine); r.shadowMap.autoUpdate = shadows;
    r.setViewport(0, 0, w / ratio, h / ratio); r.setScissor(0, 0, w / ratio, h / ratio); r.setScissorTest(true);
    if (this.post) this.post.render(this.world.scene, cam, w, h, w > CLIP.w ? 'photo' : fine ? 'clip' : 'drone', !this.pocket || fine); else r.render(this.world.scene, cam); this.drawn = this.post?.drawn.calls ?? r.info.render.calls; if (shadows) this.stale = true;
    r.setScissorTest(false); r.getDrawingBufferSize(SIZE); r.setViewport(0, 0, SIZE.x / ratio, SIZE.y / ratio); r.shadowMap.autoUpdate = auto; this.world.drone(null, 0, this.pocket && !fine);
  }
  /** Full HD pictures, a few at a time between frames, so the game goes on while the clip is made. */
  private produce(): void {
    const m = this.making!; if (this.ending) return;
    const until = performance.now() + (this.quality.level === 'high' ? 24 : 34); this.renderer.setPixelRatio(1); this.renderer.setSize(CLIP.w, CLIP.h, false); let going = true;
    do { if (m.busy) break; this.res.set(CLIP.w, CLIP.h); going = this.replay.step(1 / m.fps, CLIP.h); this.shootReplay(CLIP.w, CLIP.h, 20); m.add(this.canvas); } while (going && !m.broken && performance.now() < until);
    this.resize(); const done = this.replay.now - (this.ballCam.take?.from ?? 0); this.ballCam.progress(Math.min(0.99, done / this.clipLength));
    if (m.broken) { this.dropClip(); toast('This browser could not make the clip'); this.ballCam.progress(null); return; }
    if (!going) { this.ending = true; void m.finish().then(deliver).then((said) => { this.post?.drop('clip'); this.making = null; this.ending = false; if (said) toast(said); this.ballCam.close(); }, () => { this.dropClip(); toast('This browser could not make the clip'); this.ballCam.close(); }); }
  }
  private clipLength = 1; /** Pictures a second, when not left to the quality level. */ clipRate: number | null = null;
  private dropClip(): void { this.post?.drop('clip'); this.making?.drop(); this.making = null; this.ending = false; }
  private drawn = 0; private beat = false; /** The shadows are those of the replay. */ private stale = false;
  /** The window for the ball cam, while it is on the page. */
  setBallCamCanvas(c: HTMLCanvasElement | null): void { this.ballCam?.attach(c); }
  closeClip(): void { this.dropClip(); this.ballCam?.close(); this.replay?.clear(); }
  async saveClip(): Promise<void> {
    const k = this.ballCam.take; if (this.ballCam.stage !== 'keep' || !k || this.making) return; this.ballCam.progress(0);
    const m = await ClipMaker.open(this.clipRate ?? (this.quality.level === 'low' ? 30 : 60), k.caption).catch(() => null); if (this.ballCam.take !== k) { m?.drop(); return; }
    if (!m) { toast('This browser cannot save video. Try the latest Chrome, Edge or Safari'); this.ballCam.progress(null); return; }
    // How much of the shot there is to show, on the shot's own clock: the slow motion does not count.
    const f = simulateShot(k.launch, k.origin, k.aim, here.venue, weather(k.wind)); this.clipLength = f.duration / (k.putt ? 1 : FLIGHT_PACE + 0.05) - k.from + LINGER;
    this.replay.rewind(); this.making = m;
  }
  /** The slope grid on the green being played. */
  private readGreen(): void {
    const s = getState(), r = this.round, v = here.venue, ball = s.mode === 'ball' ? this.spot : r && !r.done ? r.lie : null;
    if (r) this.grid.circle(r.done ? null : pinOf(r.hole), GIMME); else this.grid.circle(null, 0);
    const on = s.screen === 'playing' && !!ball && !this.up && s.phase === 'address' && (!r || r.strokes > 0) && v.greenSdf(ball.x, -ball.z) < (s.club === 'PT' ? 4 : 0) && Math.hypot(this.me.x - ball.x, this.me.z - ball.z) < 45 && s.tool === 'none';
    if (!on) { this.grid.hide(); if (s.green) setState({ green: null }); return; }
    const pin = r ? pinOf(r.hole) : s.mode === 'ball' && this.drill ? this.drill : v.targets.reduce((b, t) => (Math.hypot(t.x - ball.x, t.d + ball.z) < Math.hypot(b.x - ball.x, b.d + ball.z) ? t : b));
    this.grid.show(pin, ball, this.clock);
    const m = Math.round(Math.hypot(pin.x - ball.x, pin.d + ball.z) * 10) / 10, rise = Math.round((groundHeight(pin.x, -pin.d) - groundHeight(ball.x, ball.z)) * 100);
    if (s.green?.m !== m || s.green.rise !== rise) setState({ green: { m, rise, given: canConcede(r) } });
  }
  /** The wind, seen from where the player is looking, a few times a second. */
  private windAtNext = 0;
  private readWind(): void {
    if (this.clock < this.windAtNext) return; this.windAtNext = this.clock + 0.2;
    if (here.venue.id !== 'course') { if (getState().wind) setState({ wind: null }); return; }
    const w = this.windNow(), s = getState(), facing = s.mode === 'ball' ? s.aim : this.rig.heading, mph = Math.round(w.speed * 2.237), turn = Math.round(wrapAim(w.to - facing) / 3) * 3, { words } = against(w, facing);
    this.world.wind = w; if (s.wind?.mph !== mph || s.wind.turn !== turn || s.wind.words !== words) setState({ wind: { mph, turn, words } });
  }
  /** Distance and climb to the flag from the ball being played, or from where the player is. */
  private toFlag(): void {
    const s = getState(), r = this.round, ball = s.mode === 'ball' ? this.spot : r && r.strokes ? r.lie : null, bad = ball && !this.up ? lieAt(here.venue, ball.x, ball.z, s.club) : null;
    if (s.badLie?.name !== bad?.name) setState({ badLie: bad && { name: bad.name, lie: bad.lie } });
    if (!r) { if (s.pin) setState({ pin: null }); return; }
    const t = pinOf(r.hole), from = s.mode === 'ball' ? this.spot : this.me, m = Math.round(Math.hypot(t.x - from.x, t.d + from.z)), rise = Math.round(groundHeight(t.x, -t.d) - groundHeight(from.x, from.z));
    if (!s.pin || s.pin.m !== m || s.pin.rise !== rise) setState({ pin: { m, rise } });
  }
  /** Marks a place, so that it can be found on foot or in the cart; null takes the mark away. */
  setGoal(at: (Spot & { name?: string }) | null): void { this.goal = at && { x: at.x, z: at.z, name: at.name ?? 'Your pin' }; if (!at) this.goalMark.hide(); }
  private showGoal(): void {
    const g = this.goal, s = getState(); if (!g || s.screen !== 'playing' || here.venue.id !== 'course' || s.mode !== 'walk') { this.goalMark.hide(); return; } const me = s.seat === 'me' ? this.cart : this.me, d = Math.hypot(g.x - me.x, g.z - me.z);
    if (d < (s.seat ? 9 : 4)) { this.setGoal(null); toast('You are at your pin'); return; } this.goalMark.text(farText(d), g.name, '#ffd257'); this.goalMark.put(g.x, groundHeight(g.x, g.z) + 0.5 + Math.min(7, d * 0.016), g.z);
  }
  /** The owner of the game goes anywhere, or has a player brought over. */
  warp(to: { to: Spot } | { who: string } | { bring: string }): void { if (this.pilot) { if (this.up) { toast('Wait for the ball to stop'); return; } this.net.send({ t: 'warp', ...to }); } }
  /** Points out where the next shot is played from, from anywhere on the course. */
  private markLie(): void {
    const s = getState(), r = this.round; if (!r || r.done || r.wait || s.screen !== 'playing' || s.mode !== 'walk' || s.phase !== 'address' || this.up) { this.lieMark?.hide(); if (this.up && s.toBall) setState({ toBall: 0 }); return; }
    const d = this.toLie(r), m = Math.round(d); if (m !== s.toBall) setState({ toBall: m });
    if (d < 3.5) { this.lieMark.hide(); return; }
    this.lieMark.text(farText(m), r.strokes ? 'Your ball' : `Tee ${CARDS[r.hole].n}`); this.lieMark.put(r.lie.x, groundHeight(r.lie.x, r.lie.z) + 0.35 + Math.min(3, d * 0.01), r.lie.z);
  }

  private menuYaw = 0; /** Trying on hats and faces calls for a closer look. */ closeUp: 'face' | 'feet' | 'hands' | null = null; private near = 0; private low = 0;
  /** In the menu the player's golfer stands on the tee, so clothes can be tried on. */
  private showOff(on: boolean): void { if (on) { const p = here.venue.start(this.bay); this.me = standing(p.x, p.z - 0.8); this.gait = { speed: 0, stride: 0, lift: 0 }; } }
  /** Try on a different golfer, hand or outfit in the menu. */
  preview(p: Profile): void { if (getState().screen === 'menu') this.dress(p); }
  private stand: { o: THREE.Object3D; key: string; size: number; ground: boolean; /** Turns to and fro instead of round, for what is seen from one side only. */ sway: boolean; yaw: number } | null = null; private standTurn = 0;
  /** Puts something from the shop in the golfer's place, turning slowly: an item, their bag or their cart. Clothes stay on the golfer. */
  showcase(what: string | null, at: string = '', p: Profile = getState().profile): void {
    const slot = what === 'bag' || what === 'cart' ? what : what?.split(':')[0], cart = slot === 'cart' || (CART_PARTS as readonly string[]).includes(slot ?? ''), kind = cart ? 'cart' : slot === 'club' || slot?.startsWith('head') ? what! : slot === 'panel' || slot === 'trim' ? 'bag' : slot === 'ball' || slot === 'tee' || slot === 'grip' || slot === 'shaft' ? what! : slot === 'bag' ? 'bag' : null;
    const shown = what === 'bag' && (at === 'ball' || at === 'tee' || at === 'grip' || at === 'shaft') ? at : kind, key = shown ? JSON.stringify([shown, slot === 'cart' ? at : slot, p.kit, p.stuff, p.cartColour]) : ''; if (key === (this.stand?.key ?? '')) return; if (!this.stand || !shown || this.stand.key.split(':')[0] !== key.split(':')[0]) { this.spun = this.standTurn = this.tilt = this.flick = 0; }
    if (this.stand) { this.stand.o.removeFromParent(); this.stand.o.traverse((m) => { if (m instanceof THREE.Mesh) m.geometry.dispose(); }); this.stand = null; } this.lounge?.enter(shown === 'cart' ? 'porch' : this.room); if (!shown) return; const o = new THREE.Group(); let size = 1, ground = false, sway = false, yaw = 2.6;
    if (cart) { const c = new CartModel(p.cartColour, { x: 0, z: 0, yaw: 0, v: 0, steer: 0 }, this.quality.avatarShadows, p.kit, p.stuff); c.label(cartTitle(venueOf('course', getState().route))); o.add(c); const part = slot === 'cart' ? at : slot; size = part === 'seat' ? 2.3 : part === 'radio' ? 2.3 : part === 'tv' ? 2.3 : part === 'camera' ? 0.8 : part === 'helm' ? 1.5 : part === 'rim' || part === 'tyre' ? 2.5 : 3.1; const inside = part === 'camera' || part === 'radio' || part === 'tv' || part === 'helm'; if (inside) c.position.z = 0.6; sway = inside; yaw = part === 'radio' ? 0.72 : part === 'tv' ? 0.5 : part === 'camera' ? 0.35 : part === 'helm' ? 0.4 : part === 'seat' || part === 'rim' || part === 'tyre' ? 1.9 : 2.6; ground = true; }
    else if (shown === 'bag') { const b = new BagModel(this.quality.avatarShadows, true); b.pack(p.stuff, p.kit); b.scale.setScalar(1.25); o.add(b); size = 1.5; ground = true; yaw = -0.4; }
    else if (shown === 'ball' || shown.startsWith('ball:')) { const b = makeBall(ballOf(shown === 'ball' ? p.stuff : { ...p.stuff, ball: shown })); b.scale.setScalar(6); o.add(b); size = 0.42; }
    else if (shown === 'tee' || shown.startsWith('tee:')) { const t = teePeg(partsOf(shown === 'tee' ? p.stuff?.tee : shown)?.colour); t.scale.setScalar(7); t.position.y = -0.08; o.add(t); size = 0.5; }
    else if (shown.startsWith('grip') || shown.startsWith('shaft')) { const near = shown.startsWith('grip'), c = new ClubModel(this.quality.avatarShadows, p.kit, paintOf(p.stuff)), t = new THREE.Group(); c.set(near ? '7I' : 'DR'); c.position.y = near ? 0.15 : c.length / 2; t.add(c); t.rotation.z = near ? 0.62 : 0.42; if (near) t.scale.setScalar(2.6); o.add(t); size = near ? 0.95 : 1.25; }
    else if (shown.startsWith('headiron')) { const q = partsOf(shown)!, t = ironTrio(q.style, q.colour); t.traverse((m) => { m.castShadow = this.quality.avatarShadows; }); t.scale.setScalar(2.3); o.add(t); size = 0.62; }
    else if (shown.startsWith('head')) { const q = partsOf(shown)!, putter = shown.startsWith('headputter'), v = putter ? putterSleeve(q.style, q.colour, modelOf(p.kit?.putter)) : headcover(shown.split(':')[0].slice(4) as 'driver', q.style, q.colour, 0.2), m = new THREE.Mesh(v.geo, v.mat), t = new THREE.Group(); m.castShadow = this.quality.avatarShadows; if (putter) { m.position.set(-0.03, -0.0135, 0); const flat = modelOf(p.kit?.putter)?.cut === 'max', h = new THREE.Group(); h.add(m); h.rotation.set(flat ? 1.05 : 0.18, flat ? 0 : Math.PI, 0, 'XYZ'); t.add(h); } else { m.position.y = 0.03; m.rotation.y = -0.5; } t.add(putter ? t.children[0] : m); t.scale.setScalar(putter ? 2.9 : 2.4); o.add(t); size = 0.6; }
    else { const m = modelOf(shown.split(':')[1])!, id = ({ driver: 'DR', wood: '3W', hybrid: '4H', iron: '7I', wedge: 'SW', putter: 'PT' } as const)[m.kind], c = new ClubModel(false, { [m.kind]: m.id }, paintOf(p.stuff)), t = new THREE.Group(), woods = ['driver', 'wood', 'hybrid'].includes(m.kind); c.set(id); c.position.set(-0.025, c.length - 0.03, -0.02); t.add(c); t.scale.setScalar(3); if (woods) t.rotation.x = -1.25; else t.rotation.x = 0.35; o.add(t); size = m.kind === 'driver' ? 0.62 : 0.5; }
    this.stand = { o, key, size, ground, sway, yaw }; this.world.scene.add(o);
  }
 
  /** How far the golfer, or whatever is held up, has been turned by hand; it goes on a little after a flick. */ private spun = 0; private tilt = 0; private flick = 0; private turning = false; private turnedAt = -1e9;
  turnShow(on: boolean, dx = 0, dy = 0): void { if (on && !this.turning) this.flick = 0; this.turning = on; this.turnedAt = performance.now(); if (dx) { this.spun += dx; this.flick = dx * 30; } if (dy) this.tilt = clamp(this.tilt + dy, -1.1, 1.1); }
  private coast(dt: number): void { if (this.turning) { this.flick *= Math.exp(-dt * 8); return; } if (Math.abs(this.flick) > 0.02) { this.spun += clamp(this.flick, -7, 7) * dt; this.flick *= Math.exp(-dt * 3.4); } }
  private turnStand(dt: number): void {
    const s = this.stand; if (this.body) this.body.visible = !s; if (!s) return; const free = !this.turning && performance.now() - this.turnedAt > 6000; if (free) this.standTurn += dt * 0.14; this.coast(dt); const c = this.cam, wide = c.aspect > 1.1, half = Math.tan((c.fov * DEG) / 2), d = Math.max(0.5, (s.size * 0.5) / (half * (wide ? 0.52 : 0.4)) / Math.min(1, wide ? c.aspect * 0.62 : c.aspect * 1.1)), yaw = c.rotation.y, side = (wide ? 0.46 : 0) * half * c.aspect * d;
    const x = c.position.x - Math.sin(yaw) * d + Math.cos(yaw) * side, z = c.position.z - Math.cos(yaw) * d - Math.sin(yaw) * side; s.o.position.set(x, s.ground ? floorAt(here.venue, x, z) : c.position.y - d * 0.075 + (wide ? 0 : 0.12 * half * d), z); s.o.rotation.set(s.ground ? 0 : this.tilt, (s.ground ? s.yaw : 0) + (s.sway ? Math.sin(this.standTurn * 2.2) * 0.38 : this.standTurn) + this.spun, 0, 'XYZ');
  }
  /** On an upright screen the panel fills the lower half, so what is being looked at goes above it. */
  /** The menu shows pictures over the whole window. */ covered = false;
  raise(on: boolean): void { this.raised = on; if (!on && this.cam.view?.enabled) this.cam.clearViewOffset(); }
  private raised = false; private lifted = 0;
  private menuCamera(dt: number): void {
    const up = !this.raised ? 0 : this.cam.aspect <= 1.1 ? 25 : innerHeight < 560 && getState().footed ? (this.closeUp ? 24 : 15) : 0; this.lifted = Math.abs(up - this.lifted) < 0.05 || up === 25 ? up : this.lifted + (up - this.lifted) * (1 - Math.exp(-dt * 6));
    if (this.lifted) this.cam.setViewOffset(100 * this.cam.aspect, 100, 0, this.lifted, 100 * this.cam.aspect, 100); else if (this.cam.view?.enabled) this.cam.clearViewOffset();
    this.menuAngle += dt * 0.3;
    const wide = this.cam.aspect > 1.1, a = Math.sin(this.menuAngle * 0.5) * 0.05, x = this.me.x - (wide ? 1.05 : 0) + a * 3, y = floorAt(here.venue, this.me.x, this.me.z);
    this.near += ((this.closeUp ? 1 : 0) - this.near) * (1 - Math.exp(-dt * 5)); if (this.closeUp) this.low += ((this.closeUp === 'feet' ? 1 : this.closeUp === 'hands' ? 0.52 : 0) - this.low) * (1 - Math.exp(-dt * 6)); const n = this.near, tall = getState().profile.outfit.figure === 'female' ? 1.6 : 1.72;
    if (!this.stand) this.coast(dt); this.menuYaw = Math.PI - 0.35 + this.spun;
    this.cam.position.set(lerp(x, this.me.x - (wide ? 0.42 : 0) + a, n), y + lerp(1.35, lerp(tall, wide ? 0.62 : 0.8, this.low), n), this.me.z + lerp(3.5, wide ? lerp(1.35, 1.0, this.low) : lerp(1.9, 1.35, this.low), n));
    this.cam.rotation.set(-0.075 * (1 - n) - 0.52 * this.low * n, a, 0);
    const fov = wide ? 46 : 60;
    if (this.cam.fov !== fov) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); }
  }

  get aim(): number { return getState().aim; }

  private flagMark(): void {
    const s = getState(), r = this.round, drill = r ? null : this.drill; if (!(r ? !r.done : drill) || !s.aiming || s.mode !== 'ball' || s.tool !== 'none') { this.pinMark.hide(); return; }
    const p = drill ? { x: drill.x, z: -drill.d } : this.pinSpot(), m = Math.hypot(p.x - this.spot.x, p.z - this.spot.z); this.pinMark.text(metresText(m)); this.pinMark.put(p.x, groundHeight(p.x, p.z) + (drill ?? pinOf(r!.hole)).stick + 0.12, p.z);
  }
  /** Where the hole being played is cut. */
  pinSpot(): Spot { const t = pinOf(this.round?.hole ?? 0); return { x: t.x, z: -t.d }; }

  /** Read-only numbers for the automated tests. */
  /** The ground being played on, for the tests. */ get venue() { return here.venue; }
  stats() {
    const i = this.renderer.info, seen = this.post?.drawn ?? i.render;
    return {
      bay: this.bay, venue: here.venue.id, round: this.round, seat: getState().seat, chair: this.chair, chairNear: getState().chairNear, cart: { ...this.cart }, cartNear: getState().cartNear, shape: getState().shape, ping: this.pinged && { kind: this.pinged.kind, distance: this.pinged.distance, at: this.pinged.at }, pointer: { x: this.pointer.x, y: this.pointer.y, locked: this.pointer.locked, steering: this.pointer.steering }, mode: getState().mode, aiming: getState().aiming, plan: getState().plan, club: getState().club, aim: getState().aim, me: { x: this.me.x, z: this.me.z, lift: this.me.lift }, spot: this.spot, walkYaw: this.rig.walkYaw / DEG, out: this.rig.out, others: [...this.remotes.values()].map((o) => ({ x: o.at.x, z: o.at.z, lift: o.at.lift, ball: o.state.ball, speed: o.gait.speed })), phase: getState().phase, flights: this.flights.size, remotes: this.remotes.size, calls: seen.calls, triangles: seen.triangles,
      up: !!this.up, own: { ball: this.ball.visible, tee: this.tee.visible, at: { x: this.ball.position.x, z: this.ball.position.z } }, tucked: this.tucked, remoteBalls: [...this.remotes.values()].map((r) => r.ball.visible), film: this.ballCam.stage, making: !!this.making, droneCalls: this.drawn, droneAt: this.ballCam.drone.cam.position.toArray(), grid: this.grid.group.visible, times: this.rig.times, green: getState().green,
      tool: getState().tool, loft: getState().loft, practice: getState().practice, down: this.rig.down, swing: this.view.anim.s, overBall: Math.hypot(this.cam.position.x - this.ball.position.x, this.cam.position.z - this.ball.position.z), page: this.book.page, scars: this.divots.scarTotal, turf: this.divots.flying, fov: this.cam.fov, scale: this.adaptive.scale, quality: this.quality.level, cameraMode: this.rig.mode, eyeHeight: this.cam.position.y - groundHeight(this.cam.position.x, this.cam.position.z),
      flightPositions: [...this.flights].map((f) => ({ x: f.position.x, y: f.position.y, z: f.position.z, phase: f.sim.phase, from: f.sim.origin })),
    };
  }
}

/** Android can go full screen and hold landscape itself. iPhones cannot, so there the page is drawn sideways instead. */
async function goSideways(): Promise<void> {
  if (!matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) > 600) return;
  try {
    await document.documentElement.requestFullscreen?.();
    await (screen.orientation as unknown as { lock?(o: string): Promise<void> })?.lock?.('landscape');
  } catch { /* refused: the sideways drawing covers it */ }
}

/** The swing line that starts a ball this far off its aim, for divots other players take. */
function pathOf(off: number): number { let d = ((off + 540) % 360) - 180; d = clamp(d, -7.8, 7.8); return Math.abs(d) < 0.2 ? 0 : Math.sign(d) * (2 - 3.2 * Math.log(1 - Math.abs(d) / 8)); }

function loadOwn(): BookData['own'] {
  try { const v = JSON.parse(localStorage.getItem('palmera.distances') ?? '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}

function contactShadow(): THREE.Mesh {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  r.addColorStop(0, 'rgba(6,14,4,.85)'); r.addColorStop(0.45, 'rgba(6,14,4,.5)'); r.addColorStop(1, 'rgba(6,14,4,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.085, 0.085).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.renderOrder = 1;
  return m;
}
/** Puts a ball on the ground at `at`, or hides it. */
function setBall(ball: THREE.Mesh, tee: THREE.Mesh, shadow: THREE.Mesh, at: Spot | null, club: ClubId, scale: number): void {
  if (!at) { ball.visible = tee.visible = shadow.visible = false; return; }
  const o = ballAt(here.venue, at.x, at.z, club), lift = pegAt(here.venue, at.x, at.z, club), ground = groundHeight(o.x, o.z);
  ball.position.set(o.x, o.y, o.z); ball.scale.setScalar(scale); ball.visible = true;
  tee.position.set(o.x, ground + lift - 0.042, o.z); tee.visible = lift > 0;
  shadow.position.set(o.x + lift * 0.6, ground + 0.006, o.z - lift * 0.35); shadow.visible = true;
}

export const EMOTE_NAMES: Record<Emote, string> = { clap: 'Clap', cheer: 'Cheer', sad: 'Sad', crash: 'Crash out' };
const LOOK = new THREE.Vector3(), THERE = new THREE.Vector3();
