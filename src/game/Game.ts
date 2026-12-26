import * as THREE from 'three';
import { CLUBS, getClub, type ClubId } from '../../shared/clubs';
import { DEG, clamp } from '../../shared/math';
import { finishResult, simulateShot, type Launch, type ShotResult } from '../../shared/physics';
import { MIN_SHOT_GAP_MS, wrapAim, type JoinMode, type PlayerState, type Profile, type ServerMessage, type ShotEvent, type Spot } from '../../shared/protocol';
import { SEA_LEVEL, TARGETS, bayPosition, groundHeight, groundNormal, surfaceAt } from '../../shared/range';
import { range as laser, type Reading } from '../../shared/yardage';
import { canStand, floorAt, onGrid, placeProblem, standing, walk, RUN_SPEED } from '../../shared/walk';
import { ballAt, evaluateSwing, fromLie, handSign, pureSwing, type Sample, type SwingGrade, type SwingInput } from '../../shared/swing';
import { NetClient } from '../net/client';
import { getState, isTurned, persist, setState, toast, type Settings, type ShotCard } from '../store';
import { AimGuide, PlaceMarker } from './AimGuide';
import { Avatar, strideLength, type Gait } from './Avatar';
import { Flight, LandedBalls, makeBall } from './BallView';
import { CameraRig } from './CameraRig';
import { Divots, divotSize } from './Divots';
import { Effects } from './Effects';
import { GameAudio } from './Audio';
import { SwipeInput, type Gesture } from './SwipeInput';
import { ViewModel } from './ViewModel';
import { YardageBook } from './YardageBook';
import type { BookData, OwnDistance } from './bookPages';
import { AdaptiveResolution, QUALITY, detectQuality, learnLighter, type Quality } from './quality';
import { World } from './world/World';

interface Remote { state: PlayerState; avatar: Avatar; ball: THREE.Mesh; tee: THREE.Mesh; shadow: THREE.Mesh; last: string | null; idleBallAt: number; /** Where they are drawn, easing toward where the server says. */ at: { x: number; z: number; lift: number; yaw: number }; gait: Gait }
interface MyShot { n: number; card: ShotCard; flight: Flight | null; launch: Launch; aim: number; official: ShotResult | null; settledAt: number | null; hitAt: number; origin: { x: number; y: number; z: number } }

const RESULT_HOLD = 2.1;
/** Mouse turn per pixel, in radians. */
const TURN = 0.0022;
const spinTo = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;
/** Eyes stay on the turf for a heartbeat after contact. */
const EYES_DOWN = 0.16;
const STEP_BACK = 0.5;
const ARC: Record<string, number> = { putter: 0.24, wedge: 0.92, iron: 1, wood: 1, driver: 1 };

function describe(r: ShotResult): string | null {
  if (r.surface === 'water') return r.rest.y > SEA_LEVEL + 1 ? 'In the pond' : 'In the sea';
  for (const t of TARGETS) {
    const gap = Math.hypot(r.rest.x - t.x, -r.rest.z - t.d);
    if (gap < 0.4) return `Stone dead at the ${t.distance} m flag!`;
    if (r.surface === 'green' && gap < Math.max(t.rx, t.rd) * 1.3) return `On the ${t.distance} m green, ${gap.toFixed(1)} m from the flag`;
  }
  return r.surface === 'sand' ? 'Found the bunker' : r.surface === 'rough' ? 'In the rough' : r.surface === 'beach' ? 'On the beach' : null;
}

export class Game {
  readonly net = new NetClient();
  readonly audio = new GameAudio();
  /** Imperative hook for the swing guide, so dragging never re-renders React. */
  onGesture: ((g: Gesture | null) => void) | null = null;
  onLive: ((metres: number | null) => void) | null = null;

  /** Rangefinder display: null while still measuring. */
  onRange: ((r: Reading | null) => void) | null = null;

  private renderer: THREE.WebGLRenderer;
  private cam = new THREE.PerspectiveCamera(64, 1.6, 0.06, 9000);
  private rig = new CameraRig(this.cam);
  private quality: Quality;
  private world: World;
  private view = new ViewModel();
  private effects!: Effects;
  private divots!: Divots;
  private book!: YardageBook;
  private body: Avatar | null = null;
  private own: BookData['own'] = loadOwn();
  private laserKey = ''; private laserHeld = 0; private laserShown: string | null = null;
  private landed!: LandedBalls;
  private input: SwipeInput;
  private adaptive: AdaptiveResolution;
  private ball = makeBall();
  private tee!: THREE.Mesh;
  private contact!: THREE.Mesh;
  private flights = new Set<Flight>();
  private remotes = new Map<string, Remote>();
  private mine: MyShot | null = null;
  private meId = '';
  private bay = 4;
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
  private forward = false;
  private estimates = new Map<string, number>();

  constructor(private canvas: HTMLCanvasElement) {
    const s = getState().settings;
    this.quality = QUALITY[s.quality === 'auto' ? detectQuality() : s.quality];
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.world = new World(this.renderer, this.quality);
    this.adaptive = new AdaptiveResolution(() => this.resize(), () => {
      if (getState().settings.quality === 'auto' && learnLighter(this.quality.level)) toast('Lighter graphics will load next time to keep play smooth');
    });
    this.input = new SwipeInput(canvas, {
      hand: () => getState().profile.hand,
      turned: () => isTurned(),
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
        if (st.aiming && !this.holdAim) { this.aimBy(dx, dy); return true; }
        if (!document.pointerLockElement || st.tool === 'book') return false;
        this.turn(dx * TURN, dy * TURN); return true;
      },
      grab: () => { if (getState().mode === 'walk' && getState().tool === 'none') this.capture(true); },
      cancel: () => { this.view.anim.lower(); this.rig.press(false); this.sendPose(0); this.onGesture?.(null); },
      strike: (sw, trace) => { if (getState().practice) this.rehearse(sw, trace); else this.takeShot(sw); },
      finish: () => { this.rig.press(false); this.onGesture?.(null); },
      holdingTool: () => getState().tool !== 'none',
      tap: (x) => this.toolTap(x),
      look: (dx, dy, touch) => { const k = touch ? 0.0055 : 0.0036; this.turn(dx * k, dy * k); },
    });
    this.net.onStatus = (net) => {
      setState({ net });
      if (net === 'reconnecting') toast('Connection lost. Reconnecting…');
      if (net === 'solo') this.clearRemotes();
    };
    this.net.onMessage = (m) => this.onServer(m);
    this.sized.observe(canvas);
    addEventListener('keydown', this.onKey); addEventListener('keyup', this.onKeyUp); addEventListener('blur', this.letGo);
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); setState({ fatal: 'The graphics device was reset. Reload the page to keep playing.' }); });
  }

  // ------------------------------------------------------------ lifecycle
  async load(): Promise<void> {
    await Promise.all(['600 60px "Barlow Condensed"', '500 30px Barlow', '600 30px Barlow', '400 60px Marcellus', '600 60px Caveat'].map((f) => document.fonts?.load(f))).catch(() => undefined);
    await this.world.build((progress, label) => setState({ loading: { progress, label } }));
    const { scene } = this.world;
    this.effects = new Effects(scene); this.divots = new Divots(scene);
    this.book = new YardageBook(Math.min(8, this.renderer.capabilities.getMaxAnisotropy())); scene.add(this.book);
    this.landed = new LandedBalls(scene); this.guide = new AimGuide(scene); this.marker = new PlaceMarker(scene);
    this.tee = teePeg(); this.contact = contactShadow();
    scene.add(this.view, this.ball, this.tee, this.contact);
    this.dress(getState().profile);
    this.applySettings(getState().settings);
    this.startAt(this.bay);
    this.setClub(getState().club);
    this.resize(); this.rig.snap();
    this.renderer.compile(scene, this.cam);
    setState({ screen: 'menu', loading: { progress: 1, label: 'Ready' } });
    this.lastFrame = performance.now();
    this.renderer.setAnimationLoop(this.frame);
  }
  dispose(): void {
    this.disposed = true;
    this.renderer.setAnimationLoop(null); this.input.dispose(); this.net.leave();
    this.sized.disconnect(); removeEventListener('keydown', this.onKey); removeEventListener('keyup', this.onKeyUp); removeEventListener('blur', this.letGo);
    this.renderer.dispose();
  }

  async play(mode: JoinMode | 'solo', profile: Profile, code?: string): Promise<void> {
    persist('palmera.profile', profile);
    setState({ profile, joining: true, menuError: null });
    this.audio.unlock(); void goSideways();
    this.dress(profile);
    this.rig.side = handSign(profile.hand);
    try {
      if (mode !== 'solo') await this.net.join(mode, profile, code);
      else setState({ room: null, shots: 0, best: 0, roster: [] });
    } catch (e) { setState({ joining: false, menuError: (e as Error).message }); return; }
    if (this.disposed) return;
    this.resize();
    setState({ joining: false, screen: 'playing', phase: 'address', mode: 'walk', aiming: false, current: null, history: [] });
    this.startAt(this.bay);
    this.refreshRoster();
    if (isTurned()) toast('Turn your phone sideways to play');
    this.showOff(false); this.rig.intro();
  }
  leave(): void {
    if (getState().room) history.replaceState(null, '', location.pathname);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    this.net.leave(); this.clearRemotes(); this.mine = null;
    setState({ screen: 'menu', room: null, roster: [], current: null, history: [], shots: 0, best: 0, phase: 'address', watching: null, tool: 'none', practice: false, rehearsal: null, mode: 'walk', aiming: false });
    this.capture(false); this.letGo(); this.rig.stepBack = 0; this.book.show(false); this.setAim(0); this.startAt(this.bay); this.showOff(true);
    this.onLive?.(null);
  }

  // ------------------------------------------------------------ player options
  setClub(id: ClubId): void {
    if (getState().phase === 'swinging') return;
    if (getState().phase !== 'address') this.nextBall(true);
    setState({ club: id, rehearsal: null });
    this.view.setClub(id); this.body?.setClub(id);
    this.placeBall();
    this.net.send({ t: 'set', club: id });
  }
  cycleClub(step: number): void {
    const i = CLUBS.findIndex((c) => c.id === getState().club);
    this.setClub(CLUBS[(i + step + CLUBS.length) % CLUBS.length].id);
  }
  setAim(deg: number): void {
    const aim = wrapAim(Math.round(deg * 10) / 10);
    this.rig.aim = aim;
    if (aim === getState().aim) return;
    setState({ aim });
    // Batch while turning; others only need a few updates a second.
    if (!this.aimTimer) this.aimTimer = window.setTimeout(() => { this.aimTimer = 0; this.net.send({ t: 'set', aim: getState().aim }); }, 150);
  }
  applySettings(s: Settings): void {
    persist('palmera.settings', s);
    setState({ settings: s });
    this.audio.setMuted(!s.sound);
    this.rig.zoom = s.ballCam; this.rig.third = s.third; this.rig.height = s.height;
    this.view.setEye(this.rig.layout(this.cam.aspect));
  }
  setHand(hand: 'left' | 'right'): void {
    if (getState().phase === 'swinging') return;
    const profile = { ...getState().profile, hand };
    persist('palmera.profile', profile);
    setState({ profile });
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
  /** Dress the first-person arms and the body that casts the player's own shadow. */
  private dress(p: Profile): void {
    this.view.setProfile(p); this.book.setProfile(p);
    if (this.body) { this.world.scene.remove(this.body); this.body.dispose(); }
    this.body = new Avatar({ id: 'me', name: p.name || 'Golfer', hand: p.hand, outfit: p.outfit, bay: this.bay, club: getState().club, aim: getState().aim, shots: 0, best: 0, connected: true, x: 0, z: 0, yaw: 0, lift: 0, ball: null }, true, true);
    this.body.visible = false; this.showOff(getState().screen !== 'playing');
    this.world.scene.add(this.body);
  }
  private get bookData(): BookData { const atBall = getState().mode === 'ball'; return { from: atBall ? this.spot : { x: this.me.x, z: this.me.z }, atBall, own: this.own }; }
  setTool(tool: 'none' | 'book' | 'scope'): void {
    const s = getState();
    if (s.screen !== 'playing' || this.rig.mode === 'intro' || s.phase === 'swinging' || (s.phase === 'address' && this.rig.pressing)) return;
    if (tool === s.tool) tool = 'none';
    if (tool === s.tool) return;
    if (tool !== 'none') { this.setPractice(false); this.stopWatching(); if (s.phase !== 'address') { this.nextBall(); if (getState().phase !== 'address') return; } this.letGo(); }
    if (tool === 'book') this.capture(false);
    if (s.tool === 'scope') this.lowerScope();
    setState({ tool, aiming: false });
    this.book.show(tool === 'book', this.bookData);
    this.resize();
    if (tool !== 'none') this.audio.page();
    if (tool === 'scope') {
      // Raise it at the height of whichever flag is closest to where the player is already looking.
      const from = this.rig.standing(new THREE.Vector3()), a = s.mode === 'walk' ? this.rig.walkYaw : s.aim * DEG;
      let pitch = -0.05, off = Infinity;
      for (const t of TARGETS) {
        const dx = t.x - from.x, dz = -t.d - from.z, turn = Math.atan2(dx, -dz) - a, gap = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
        if (gap < off && t.distance >= 50) { off = gap; pitch = Math.atan2(groundHeight(t.x, -t.d) + 1.4 - from.y, Math.hypot(dx, dz)); }
      }
      this.laserKey = ''; this.laserShown = null; this.onRange?.(null);
      this.rig.scope(a, pitch);
    }
  }
  /** Put the rangefinder away, still facing whatever it was pointed at. */
  private lowerScope(): void {
    const t = this.laserShown?.startsWith('flag') ? TARGETS.find((f) => this.laserKey === `flag${f.distance}`) : undefined;
    const bearing = (x: number, z: number) => (t ? Math.atan2(t.x - x, t.d + z) : this.rig.scopeYaw);
    if (getState().mode === 'ball') this.setAim(bearing(this.spot.x, this.spot.z) / DEG); else { this.rig.walkYaw = bearing(this.me.x, this.me.z); this.rig.walkPitch = -0.1; }
    this.rig.rest();
  }
  /** Tap the book to turn the page, or the rangefinder to jump to the next flag. */
  private toolTap(x: number): void {
    if (getState().tool === 'book') { this.turnPage(x < this.canvas.clientWidth * 0.4 ? -1 : 1); return; }
    const from = this.cam.position, look = (t: (typeof TARGETS)[number]) => Math.atan2(t.x - from.x, t.d + from.z);
    const i = this.laserKey.startsWith('flag') ? TARGETS.findIndex((t) => `flag${t.distance}` === this.laserKey) : -1, t = TARGETS[(i + 1) % TARGETS.length];
    this.rig.scope(look(t), Math.atan2(groundHeight(t.x, -t.d) + 1.5 - from.y, Math.hypot(t.x - from.x, t.d + from.z)));
  }
  turnPage(step: number): void { if (getState().tool === 'book') { this.book.flip(step, this.bookData); this.audio.page(); } }

  private updateScope(dt: number): void {
    const dir = this.cam.getWorldDirection(new THREE.Vector3()), b = getState().mode === 'ball' ? this.ball.position : new THREE.Vector3(this.me.x, floorAt(this.me.x, this.me.z), this.me.z);
    const r = laser(this.cam.position, dir, b), key = r.kind === 'flag' ? `flag${r.target.distance}` : r.kind;
    // A real unit needs a moment to settle on something new.
    if (key !== this.laserKey) { this.laserKey = key; this.laserHeld = 0; }
    this.laserHeld += dt;
    if (this.laserHeld < (r.kind === 'flag' ? 0.45 : 0.25)) { if (this.laserShown !== '') { this.laserShown = ''; this.onRange?.(null); } return; }
    const shown = r.kind === 'none' ? key : `${key}${r.distance.toFixed(0)}${r.kind === 'ground' ? r.surface : ''}`;
    if (shown === this.laserShown) return;
    const locked = r.kind === 'flag' && !this.laserShown?.startsWith('flag');
    this.laserShown = shown; this.onRange?.(r);
    if (locked) { this.audio.lock(); try { navigator.vibrate?.(35); } catch { /* not allowed here */ } }
  }

  /** Good full swings feed the pencilled averages in the yardage book. */
  private pencil(card: ShotCard): void {
    if (card.club === 'PT' || card.total === null || card.power < 0.88 || card.quality < 0.6) return;
    const o: OwnDistance = this.own[card.club] ?? { average: 0, shots: 0 }, n = Math.min(o.shots + 1, 20);
    this.own = { ...this.own, [card.club]: { average: o.average + (card.total - o.average) / n, shots: n } };
    persist('palmera.distances', this.own);
  }

  // ------------------------------------------------------------ swinging
  private canSwing(): boolean {
    const s = getState();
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
  /** Expected distance of a clean swing of this size, for distance control. */
  estimate(size: number): number {
    const { club, aim } = getState(), k = Math.round(clamp(size, 0.05, 1.05) * 50) / 50, key = `${club}${k}|${aim}|${this.spot.x}|${this.spot.z}`;
    let m = this.estimates.get(key);
    if (m === undefined) {
      if (this.estimates.size > 400) this.estimates.clear();
      this.estimates.set(key, m = simulateShot(this.clean(k), this.origin, aim).total);
    }
    return m;
  }
  /** The launch of a clean swing of this size from where the ball lies. */
  private clean(size: number): Launch {
    const { club, aim } = getState();
    return fromLie(evaluateSwing({ ...pureSwing(), length: size, speed: 2.2 + 2.4 * Math.min(1, size) }, club, 'right', aim).launch, this.spot.x, this.spot.z, aim);
  }
  private get origin() { return ballAt(this.spot.x, this.spot.z, getState().club); }
  private rehearse(swing: SwingInput, trace: Sample[]): void {
    const { club, aim, profile } = getState(), g = evaluateSwing(swing, club, profile.hand, aim), r = simulateShot(fromLie(g.launch, this.spot.x, this.spot.z, aim), this.origin, aim);
    this.audio.brush(g.power); this.view.anim.pose = 1.3; this.view.anim.strike(g.power, ARC[getClub(club).kind]); this.sendPose(0);
    const o = trace[0], full = Math.max(1, Math.max(...trace.map((p) => Math.abs(p.x - o.x))) / Math.max(swing.length, 0.01)), step = Math.max(1, Math.floor(trace.length / 60));
    setState({ rehearsal: {
      id: ++this.counter, club, power: g.power, metres: r.total, offline: r.offline, path: swing.path, bend: swing.bend, tempo: g.tempo, grade: g.label,
      trace: trace.filter((_, i) => i % step === 0 || i === trace.length - 1).map((p) => [(p.x - o.x) / full, (p.y - o.y) / full]),
    } });
  }

  private onDrag(g: Gesture): void {
    this.audio.unlock();
    if (!g.struck) { this.stopWatching(); this.rig.press(true); }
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
    const { club, aim, profile } = getState();
    if (!this.canSwing()) { this.view.anim.lower(); return; }
    const n = ++this.counter;
    this.lastShotAt = performance.now(); this.poseValue = 0;
    const grade = evaluateSwing(swing, club, profile.hand, aim);
    grade.launch = fromLie(grade.launch, this.spot.x, this.spot.z, aim);
    this.sendMove(true); // the server must know about the ball before the shot
    const online = this.net.send({ t: 'shot', n, club, aim, swing });
    const card = this.card(n, club, grade);
    const shot: MyShot = this.mine = { n, card, flight: null, launch: grade.launch, aim, official: null, settledAt: null, hitAt: this.clock, origin: this.origin };
    setState({ watching: null });
    if (!online) setState((s) => ({ shots: s.shots + 1 }));
    this.view.anim.pose = 60; // hold the finish until the next ball
    this.view.anim.strike(grade.power, ARC[getClub(club).kind]);
    this.impact(shot, grade);
  }
  private card(id: number, club: ClubId, g: SwingGrade): ShotCard {
    return {
      id, club, grade: g.label, quality: g.quality, power: g.power, tempo: g.tempo, line: g.line,
      ballSpeedKmh: g.launch.speed * 3.6, launchDeg: g.launch.launchDeg, total: null, carry: null, apex: null, offline: null, note: null,
    };
  }

  private impact(shot: MyShot, grade: SwingGrade): void {
    const kind = getClub(shot.card.club).kind;
    this.audio.strike(kind, grade.power);
    this.turf(shot.card.club, shot.origin, shot.aim, grade.power);
    this.ball.visible = this.tee.visible = this.contact.visible = false;
    const f = this.launch(shot.launch, shot.origin, '#ffd873', 2.6);
    shot.flight = f;
    f.onRest = () => this.settled(shot);
    setState({ phase: 'flight', current: shot.card });
  }
  /** What the clubhead does to the ground: a divot, a brush of grass, or a broken tee. */
  private turf(club: ClubId, at: MyShot['origin'], aim: number, power: number): void {
    const { kind, tee } = getClub(club), a = aim * DEG, dir: [number, number] = [Math.sin(a), -Math.cos(a)];
    if (kind === 'putter') return;
    this.effects.strike({ ...at, y: at.y - tee }, dir, tee > 0.03);
    const size = divotSize(kind, tee, power);
    if (!size) return;
    const cut = this.divots.take(at, dir, size, power);
    this.world.cutGrass(cut.x, cut.z, dir[0], dir[1], cut.length, cut.width);
  }
  private launch(launch: Launch, origin: MyShot['origin'], color: string, width: number): Flight {
    const f = new Flight(this.world.scene, launch, origin, color, width * Math.min(this.renderer.getPixelRatio(), 2), (e) => {
      this.effects.ball(e);
      this.audio.ball(e, Math.hypot(e.pos.x - this.cam.position.x, e.pos.z - this.cam.position.z));
    });
    this.flights.add(f);
    return f;
  }

  private settled(shot: MyShot): void {
    const r = shot.official ?? finishResult(shot.flight!.sim, shot.aim);
    if (r.surface !== 'water') this.landed.add(r.rest);
    const card: ShotCard = { ...shot.card, total: r.total, carry: r.carry, apex: r.apex, offline: r.offline, note: describe(r) };
    shot.card = card; shot.settledAt = this.clock;
    if (r.surface !== 'water') this.pencil(card);
    setState((s) => ({
      history: [card, ...s.history.filter((h) => h.id !== card.id)].slice(0, 12),
      best: r.surface === 'water' ? s.best : Math.max(s.best, r.total),
      current: this.mine === shot ? card : s.current,
      phase: this.mine === shot && s.phase === 'flight' ? 'result' : s.phase,
    }));
    if (this.mine === shot) this.audio.chime(card.quality > 0.83);
    this.refreshRoster();
  }

  /** Bring a fresh ball. The previous one keeps flying and still gets measured. */
  nextBall(now = false): void {
    const { phase } = getState();
    if (phase === 'address') return;
    if (!now && (phase === 'swinging' || performance.now() - this.lastShotAt < 900)) { this.wantsNext = true; return; }
    this.wantsNext = false; this.mine = null;
    this.view.anim.ready();
    this.rig.address(); this.planKey = '';
    this.placeBall();
    this.onLive?.(null);
    setState({ phase: 'address' });
  }

  // ------------------------------------------------------------ multiplayer
  private onServer(m: ServerMessage): void {
    switch (m.t) {
      case 'welcome': {
        this.meId = m.you;
        this.clearRemotes();
        const me = m.players.find((p) => p.id === m.you)!;
        this.bay = me.bay; this.moveKey = '';
        if (getState().screen === 'playing') this.sendMove(true); else this.startAt(me.bay);
        for (const p of m.players) if (p.id !== m.you) this.addRemote(p);
        setState((s) => ({ room: m.room, isPublic: m.isPublic, shots: Math.max(s.screen === 'playing' ? s.shots : 0, me.shots), best: Math.max(s.screen === 'playing' ? s.best : 0, me.best) }));
        history.replaceState(null, '', `${location.pathname}?room=${m.room}`);
        for (const shot of m.live) if (shot.playerId !== m.you) this.remoteShot(shot);
        const { club, aim, screen } = getState();
        this.net.send({ t: 'set', club, aim });
        if (screen === 'playing') toast('Back on the range');
        break;
      }
      case 'joined': this.addRemote(m.player); toast(`${m.player.name} ${this.remotes.size ? 'is on the range' : 'joined'}`); break;
      case 'left': { const r = this.remotes.get(m.id); if (r) { toast(`${r.state.name} left`); this.removeRemote(m.id); } break; }
      case 'player': {
        const r = this.remotes.get(m.id); if (!r) break;
        const { t: _t, id: _id, ...change } = m; Object.assign(r.state, change);
        if (m.club) { r.avatar.setClub(m.club); this.placeRemoteBall(r); }
        if (m.aim !== undefined && r.state.ball) r.avatar.setAim(m.aim);
        if (m.hand) r.avatar.setHand(m.hand);
        if (m.connected !== undefined) r.avatar.setConnected(m.connected);
        break;
      }
      case 'move': {
        const r = this.remotes.get(m.id); if (!r) return;
        const { t: _t, id: _id, ...at } = m, had = r.state.ball; Object.assign(r.state, at);
        if (had?.x !== at.ball?.x || had?.z !== at.ball?.z) this.placeRemoteBall(r);
        return;
      }
      case 'placed':
        // The server disagrees about where we are, or where the ball can go. It decides.
        if (getState().mode === 'ball' && !m.ball) { this.stepAway(); toast(m.reason === 'too-far' || m.reason === 'blocked' ? 'Put the ball down again' : m.reason); }
        this.me = standing(m.x, m.z); this.moveKey = '';
        return;
      case 'pose': this.remotes.get(m.id)?.avatar.anim.follow(m.s); return;
      case 'shot': if (m.shot.playerId === this.meId) this.confirm(m.shot); else this.remoteShot(m.shot); break;
      case 'rejected':
        if (this.mine?.n === m.n) { this.mine.card.note = 'Not counted by the server'; }
        break;
      case 'error': if (getState().screen === 'playing') toast(m.message); return;
    }
    this.refreshRoster();
  }

  /** The server's version of my own shot. Normally identical to the prediction. */
  private confirm(s: ShotEvent): void {
    setState((st) => ({ shots: Math.max(st.shots, s.shots) }));
    const shot = this.mine;
    if (!shot || shot.n !== s.clientShot) return;
    shot.official = s.result;
    const a = shot.launch, b = s.grade.launch;
    if (Math.abs(a.speed - b.speed) + Math.abs(a.azimuthDeg - b.azimuthDeg) + Math.abs(a.launchDeg - b.launchDeg) > 1e-6) {
      shot.launch = b; shot.flight?.correct(b);
      shot.card = this.card(shot.n, s.club, s.grade);
    }
  }

  private remoteShot(s: ShotEvent): void {
    const r = this.remotes.get(s.playerId); if (!r) return;
    r.state.shots = s.shots; r.state.best = s.best; r.state.club = s.club; r.state.aim = s.aim;
    r.avatar.setClub(s.club); r.avatar.setHand(s.hand); r.state.ball ??= s.from; this.poseRemote(r, 1);
    const origin = ballAt(s.from.x, s.from.z, s.club);
    const go = (skip: number) => {
      const f = this.launch(s.grade.launch, origin, r.state.outfit.shirt, 2.4);
      if (skip > 0) f.fastForward(skip);
      r.ball.visible = r.tee.visible = r.shadow.visible = false; r.idleBallAt = this.clock + 2.6;
      f.onRest = () => {
        if (s.result.surface !== 'water') this.landed.add(s.result.rest);
        r.last = `${getClub(s.club).short} ${s.result.total.toFixed(0)} m`;
        this.refreshRoster();
      };
    };
    if (s.elapsed > 400) { go(s.elapsed / 1000); return; }
    r.avatar.anim.swing(s.grade.power, ARC[getClub(s.club).kind], () => {
      const dist = this.cam.position.distanceTo(r.avatar.position);
      this.audio.strike(getClub(s.club).kind, s.grade.power, 1 / (1 + dist / 6));
      this.turf(s.club, origin, s.aim, s.grade.power);
      go(0);
    });
  }

  private addRemote(p: PlayerState): void {
    this.removeRemote(p.id);
    const avatar = new Avatar(p, this.quality.avatarShadows);
    const r: Remote = { state: { ...p }, avatar, ball: makeBall(), tee: teePeg(), shadow: contactShadow(), last: null, idleBallAt: 0, at: { x: p.x, z: p.z, lift: 0, yaw: p.yaw * DEG }, gait: { speed: 0, stride: 0, lift: 0 } };
    this.world.scene.add(avatar, r.ball, r.tee, r.shadow);
    this.remotes.set(p.id, r);
    this.placeRemoteBall(r); this.poseRemote(r, 1);
  }
  private placeRemoteBall(r: Remote): void { setBall(r.ball, r.tee, r.shadow, r.state.ball, r.state.club, 2.2); }
  /** Put another player where they are: over their ball, or walking smoothly toward their latest position. */
  private poseRemote(r: Remote, dt: number): void {
    const { state: p, at, avatar, gait } = r;
    if (p.ball) {
      avatar.position.set(p.ball.x, groundHeight(p.ball.x, p.ball.z), p.ball.z); avatar.setGait(null); avatar.setAim(p.aim);
      at.x = p.x; at.z = p.z; at.yaw = p.yaw * DEG; at.lift = 0; gait.speed = 0; return;
    }
    const far = Math.hypot(p.x - at.x, p.z - at.z), k = far > 8 ? 1 : 1 - Math.exp(-dt * 9), step = Math.min(far * k, dt * 9);
    if (far > 1e-4) { const f = far > 8 ? 1 : step / far; at.x += (p.x - at.x) * f; at.z += (p.z - at.z) * f; }
    at.lift += (p.lift - at.lift) * (1 - Math.exp(-dt * 18)); at.yaw = spinTo(at.yaw, p.yaw * DEG, 1 - Math.exp(-dt * 10));
    gait.speed += (Math.min(RUN_SPEED, far > 8 ? 0 : step / dt) - gait.speed) * (1 - Math.exp(-dt * 10)); if (gait.speed < 0.05) gait.speed = 0;
    gait.lift = at.lift; gait.stride += (gait.speed * dt * Math.PI) / (2 * strideLength(gait.speed));
    avatar.position.set(at.x, floorAt(at.x, at.z) + at.lift, at.z); avatar.setGait(gait, at.yaw);
  }
  private removeRemote(id: string): void {
    const r = this.remotes.get(id); if (!r) return;
    this.world.scene.remove(r.avatar, r.ball, r.tee, r.shadow); r.avatar.dispose();
    this.remotes.delete(id);
    if (getState().watching === id) this.stopWatching();
  }
  private clearRemotes(): void { for (const id of [...this.remotes.keys()]) this.removeRemote(id); this.refreshRoster(); }

  private refreshRoster(): void {
    const s = getState();
    const me = { id: 'me', name: s.profile.name || 'You', you: true, bay: this.bay, shots: s.shots, best: s.best, connected: s.net !== 'reconnecting', color: s.profile.outfit.shirt, last: null };
    setState({
      roster: [me, ...[...this.remotes.values()].map((r) => ({
        id: r.state.id, name: r.state.name, you: false, bay: r.state.bay, shots: r.state.shots, best: r.state.best,
        connected: r.state.connected, color: r.state.outfit.shirt, last: r.last,
      }))],
    });
  }

  // ------------------------------------------------------------ scene upkeep
  /** On foot at a bay, facing down the range with the tee just ahead. */
  private startAt(bay: number): void {
    this.bay = bay; const p = bayPosition(bay);
    this.me = standing(p.x, 1.2); this.bodyYaw = 0; this.spot = { x: p.x, z: p.z };
    this.rig.walkYaw = 0; this.rig.walkPitch = -0.12; this.rig.feet.set(p.x, floorAt(p.x, 1.2), 1.2); this.rig.walk();
    this.focus(); this.placeBall();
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
  private placeBall(): void { if (this.tee) setBall(this.ball, this.tee, this.contact, getState().mode === 'ball' ? this.spot : null, getState().club, 1); }

  // ------------------------------------------------------------ on foot
  /** Turn the head. */
  private turn(yaw: number, down: number): void {
    const s = getState();
    if (s.screen !== 'playing' || this.rig.mode === 'intro') return;
    const k = Math.tan((this.cam.fov * DEG) / 2) / Math.tan(32 * DEG); // through the rangefinder the same movement turns less
    this.stopWatching();
    this.rig.look(yaw * (s.tool === 'scope' ? k : 1), -down * (s.tool === 'scope' ? k : 1));
  }
  /** Hide the pointer and let the mouse steer the head. Where that is refused, dragging does the same. */
  private capture(on: boolean): void {
    try {
      if (on && !document.pointerLockElement && matchMedia('(pointer: fine)').matches) { const p = this.canvas.requestPointerLock?.() as unknown as Promise<void> | undefined; p?.catch?.(() => undefined); }
      else if (!on && document.pointerLockElement) document.exitPointerLock();
    } catch { /* not available here */ }
  }
  /** On-screen stick: x right, y back, each -1..1. */
  setStick(x: number, y: number): void { this.stick.x = x; this.stick.y = y; }
  pressJump(): void { this.audio.unlock(); this.jump = true; }
  toggleView(): void { const s = getState().settings; this.applySettings({ ...s, third: !s.third }); toast(s.third ? 'First person' : 'Third person'); }
  /** Put a ball down on the marked spot and step up to it. */
  placeHere(): void {
    const s = getState();
    if (s.screen !== 'playing' || s.mode !== 'walk' || s.tool !== 'none' || this.rig.mode === 'intro') return;
    this.audio.unlock();
    const why = this.problem(this.wanted);
    if (why) { toast(why); return; }
    this.stopWatching(); this.capture(false); this.letGo();
    this.spot = { ...this.wanted }; this.lastShotAt = -1e9; this.size = 1;
    setState({ mode: 'ball', phase: 'address', rehearsal: null });
    this.setAim(this.rig.walkYaw / DEG);
    // Stand to the ball's side, or stay put if something is in the way there.
    const a = this.rig.aim * DEG, side = this.rig.side * 0.85, x = this.spot.x - side * Math.cos(a), z = this.spot.z - side * Math.sin(a);
    this.me = canStand(x, z) ? standing(x, z) : standing(this.me.x, this.me.z);
    this.focus(); this.placeBall(); this.rig.address(); this.view.anim.lower(); this.audio.brush(0.2); this.sendMove(true);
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
    return placeProblem(at.x, at.z, [...this.remotes.values()].flatMap((r) => (r.state.ball ? [r.state.ball] : [])));
  }
  private walkAbout(dt: number): void {
    const s = getState(), on = (...k: string[]) => (k.some((c) => this.held.has(c)) ? 1 : 0), free = s.screen === 'playing' && s.tool === 'none' && this.rig.mode !== 'intro';
    let x = on('KeyD') - on('KeyA') + this.stick.x, y = on('KeyS') - on('KeyW') + this.stick.y;
    const push = Math.hypot(x, y); if (push > 1) { x /= push; y /= push; }
    if (!free) x = y = 0;
    if (x || y) this.stopWatching();
    const a = this.rig.walkYaw, c = Math.cos(a), n = Math.sin(a), run = on('ShiftLeft', 'ShiftRight') > 0 || Math.hypot(this.stick.x, this.stick.y) > 0.96, before = this.me.lift;
    walk(this.me, { x: x * c - y * n, z: x * n + y * c, run, jump: free && (this.jump || this.held.has('Space')) }, dt);
    this.jump = false;
    const m = this.me, speed = Math.hypot(m.vx, m.vz), step = this.gait.stride, floor = floorAt(m.x, m.z);
    // The body turns the way it walks; standing still it faces where the eyes do.
    this.bodyYaw = spinTo(this.bodyYaw, speed > 0.4 ? Math.atan2(m.vx, -m.vz) : a, 1 - Math.exp(-dt * (speed > 0.4 ? 11 : 6)));
    this.gait.speed = speed < 0.05 ? 0 : speed; this.gait.lift = m.lift; this.gait.stride += (speed * dt * Math.PI) / (2 * strideLength(speed));
    const ground = surfaceAt(m.x, m.z), soft = ground !== 'sand' && ground !== 'beach';
    if (m.lift === 0 && (before > 0 || (speed > 0.6 && Math.floor(this.gait.stride / Math.PI) !== Math.floor(step / Math.PI)))) this.audio.step(speed > 3.4 || before > 0, soft);
    const f = this.rig.feet, ease = 1 - Math.exp(-dt * 16);
    f.set(m.x, f.y + (floor + m.lift - f.y) * (m.lift > 0 || before > 0 ? 1 : ease), m.z);
    this.rig.bob = m.lift ? 0 : Math.cos(this.gait.stride * 2) * 0.016 * Math.min(1, speed / 2.5);
    this.world.light(m.x, m.z);
    if (free) this.markSpot(speed); else this.marker.mesh.visible = false;
    this.sendMove(false);
  }
  /** The spot a ball would go: where the player is looking, if that is within reach, or just ahead of their feet. */
  private markSpot(speed: number): void {
    const a = this.rig.walkYaw, eye = this.cam.position, d = this.cam.getWorldDirection(new THREE.Vector3());
    let reach = 1.2;
    if (this.rig.out < 0.5 && d.y < -0.05) reach = clamp(((eye.y - floorAt(this.me.x, this.me.z)) / -d.y) * Math.hypot(d.x, d.z), 0.75, 3);
    const at = this.wanted = { x: onGrid(this.me.x + Math.sin(a) * reach), z: onGrid(this.me.z - Math.cos(a) * reach) };
    const why = this.problem(at);
    this.marker.mesh.visible = speed < 3.4 && this.me.lift === 0; this.marker.set(at.x, at.z, groundNormal(at.x, at.z), !why);
    if (why !== getState().placeProblem) setState({ placeProblem: why });
  }
  private sendMove(now: boolean): void {
    if (getState().screen !== 'playing') return;
    const t = performance.now(), m = this.me, ball = getState().mode === 'ball' ? this.spot : null, r = (v: number, k: number) => Math.round(v * k) / k;
    const msg = { x: r(m.x, 1000), z: r(m.z, 1000), yaw: r(wrapAim(this.bodyYaw / DEG), 10), lift: r(m.lift, 100), ball }, key = JSON.stringify(msg);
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
    if (aiming !== s.aiming) { if (aiming) this.stopWatching(); setState({ aiming }); this.guide.show(aiming); this.view.anim.lower(); }
    this.rig.aiming = aiming;
    if (!ready) return;
    const size = Math.round(this.size * 100) / 100, key = `${s.club}|${s.aim}|${size}|${this.spot.x}|${this.spot.z}`;
    if (key === this.planKey) return;
    this.planKey = key;
    const p = this.guide.plan(this.clean(size), this.origin, s.aim, s.club === 'PT');
    this.rig.aimPoint.set(p.land.x, Math.max(p.land.y, groundHeight(p.land.x, p.land.z)), p.land.z);
    setState({ plan: { size, metres: p.metres, offline: p.offline } });
  }

  private resize = (): void => {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    const ratio = Math.min(devicePixelRatio || 1, this.quality.maxPixelRatio) * (getState().tool === 'book' ? Math.max(0.9, this.adaptive.scale) : this.adaptive.scale); // small print must stay readable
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
    if (s.tool === 'book') {
      if (k === 'KeyE' || k === 'ArrowRight' || k === 'PageDown') once(() => this.turnPage(1));
      else if (k === 'KeyQ' || k === 'ArrowLeft' || k === 'PageUp') once(() => this.turnPage(-1));
      else if (k === 'KeyY' || k === 'Escape') once(() => this.setTool('none'));
      else if (k === 'KeyR') once(() => this.setTool('scope')); else used = false;
    } else if (s.tool === 'scope') {
      if (k === 'KeyR' || k === 'Escape') once(() => this.setTool('none'));
      else if (k === 'KeyY') once(() => this.setTool('book')); else used = false;
    } else if (s.mode === 'walk') {
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight', 'Space'].includes(k)) { this.held.add(k); if (k === 'Space' && first) this.jump = true; }
      else if (k === 'KeyE') once(() => this.placeHere()); else used = false;
    } else if (k === 'Space') { if (first && s.phase !== 'address') this.nextBall(); this.held.add(k); }
    else if (k === 'KeyE') once(() => this.stepAway());
    else if (k === 'KeyN') once(() => this.nextBall());
    else if (k === 'KeyP') once(() => this.setPractice(!getState().practice));
    else if (k === 'Escape') this.setPractice(false);
    else if (k === 'ArrowLeft' || k === 'ArrowRight') this.setAim(s.aim + (k === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 0.2 : 1));
    else used = false;
    if (!used && s.tool === 'none') {
      used = true;
      if (k === 'ArrowUp') this.cycleClub(-1); else if (k === 'ArrowDown') this.cycleClub(1);
      else if (k === 'KeyY') once(() => this.setTool('book')); else if (k === 'KeyR') once(() => this.setTool('scope'));
      else if (k === 'KeyV') once(() => this.toggleView()); else used = false;
    }
    if (used) e.preventDefault();
  };
  private onKeyUp = (e: KeyboardEvent): void => { this.held.delete(e.code); };
  /** Drop every held control, so nothing sticks when the window loses focus or the situation changes. */
  private letGo = (): void => { this.held.clear(); this.stick.x = this.stick.y = 0; this.jump = this.holdAim = false; };

  private frame = (now: number): void => {
    const dt = Math.min((now - this.lastFrame) / 1000, 0.25);
    this.lastFrame = now;
    if (dt <= 0) return;
    this.clock += dt;
    const { screen, aim, phase } = getState();
    if (getState().tool !== 'book') this.adaptive.tick(dt);
    this.world.update(this.clock);
    this.audio.update(dt);

    if (this.wantsNext) this.nextBall();
    const onFoot = getState().mode === 'walk';
    if (onFoot && screen === 'playing') this.walkAbout(dt); else this.marker.mesh.visible = false;
    this.updatePlan();
    const shot = this.mine;
    if (shot?.flight && phase !== 'address') {
      if (shot.settledAt !== null && this.clock - shot.settledAt > RESULT_HOLD) this.nextBall();
      else {
        if (this.clock - shot.hitAt > EYES_DOWN) this.rig.follow(shot.flight.position);
        const live = Math.floor(shot.flight.sim.distance);
        if (live !== this.lastLive) { this.lastLive = live; this.onLive?.(live); }
      }
    }
    for (const f of this.flights) if (!f.update(dt, this.cam, this.res)) { f.dispose(); this.flights.delete(f); }
    for (const r of this.remotes.values()) {
      if (r.state.ball && !r.ball.visible && this.clock > r.idleBallAt) this.placeRemoteBall(r);
      this.poseRemote(r, dt); r.avatar.update(dt, this.cam);
      if (getState().watching === r.state.id) this.rig.watch(r.avatar.focusPoint(new THREE.Vector3()));
    }
    this.standAt(aim);
    this.view.update(dt, aim, this.rig.down);
    this.divots.update(dt);
    this.effects.update(dt, this.res.y / (2 * Math.tan((this.cam.fov * DEG) / 2)));

    if (screen === 'playing') this.rig.update(dt, this.view.anim.s);
    else this.menuCamera(dt);
    this.guide.update(this.cam, this.res);
    const { mode, out } = this.rig;
    this.view.visible = screen === 'playing' && !onFoot && out < 0.4 && mode !== 'watch' && mode !== 'scope';
    this.book.update(dt, this.cam, this.rig.side, this.clock);
    if (this.rig.mode === 'scope') this.updateScope(dt);
    if (this.body) {
      const b = this.body, { anim } = b, playing = screen === 'playing';
      b.visible = playing ? mode !== 'intro' : true;
      if (playing && !onFoot) { b.position.copy(this.view.position); b.setGait(null); b.setAim(aim); b.show(out > 0.25 ? 'all' : this.rig.down > 0.55 ? 'feet' : 'shadow'); }
      else {
        const y = playing ? this.rig.feet.y : floorAt(this.me.x, this.me.z);
        b.position.set(this.me.x, y, this.me.z); b.setGait(this.gait, playing ? this.bodyYaw : this.menuYaw); b.show(!playing || out > 0.25 ? 'all' : 'shadow');
      }
      anim.s = this.view.anim.s; anim.open = this.view.anim.open; b.update(dt, this.cam);
    }
    this.renderer.render(this.world.scene, this.cam);
  };

  private menuYaw = 0;
  /** In the menu the player's golfer stands on the tee, so clothes can be tried on. */
  private showOff(on: boolean): void { if (on) { const p = bayPosition(this.bay); this.me = standing(p.x, 0.4); this.gait = { speed: 0, stride: 0, lift: 0 }; } }
  /** Try on a different golfer, hand or outfit in the menu. */
  preview(p: Profile): void { if (getState().screen === 'menu') this.dress(p); }
  private menuCamera(dt: number): void {
    this.menuAngle += dt * 0.3;
    const wide = this.cam.aspect > 1.1, a = Math.sin(this.menuAngle * 0.5) * 0.05, x = this.me.x - (wide ? 1.05 : 0) + a * 3, y = floorAt(this.me.x, this.me.z);
    this.menuYaw = Math.PI - 0.35 + Math.sin(this.menuAngle) * 0.5;
    this.cam.position.set(x, y + 1.35, this.me.z + 3.5);
    this.cam.rotation.set(-0.075, a, 0);
    const fov = wide ? 46 : 60;
    if (this.cam.fov !== fov) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); }
  }

  get aim(): number { return getState().aim; }

  /** Read-only numbers for the automated tests. */
  stats() {
    const i = this.renderer.info;
    return {
      bay: this.bay, mode: getState().mode, aiming: getState().aiming, plan: getState().plan, club: getState().club, aim: getState().aim, me: { x: this.me.x, z: this.me.z, lift: this.me.lift }, spot: this.spot, walkYaw: this.rig.walkYaw / DEG, out: this.rig.out, others: [...this.remotes.values()].map((o) => ({ x: o.at.x, z: o.at.z, lift: o.at.lift, ball: o.state.ball, speed: o.gait.speed })), phase: getState().phase, flights: this.flights.size, remotes: this.remotes.size, calls: i.render.calls, triangles: i.render.triangles,
      tool: getState().tool, practice: getState().practice, down: this.rig.down, swing: this.view.anim.s, overBall: Math.hypot(this.cam.position.x - this.ball.position.x, this.cam.position.z - this.ball.position.z), page: this.book.page, scars: this.divots.scarTotal, turf: this.divots.flying, reading: this.laserShown, fov: this.cam.fov, scale: this.adaptive.scale, quality: this.quality.level, cameraMode: this.rig.mode, eyeHeight: this.cam.position.y - groundHeight(this.cam.position.x, this.cam.position.z),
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

function loadOwn(): BookData['own'] {
  try { const v = JSON.parse(localStorage.getItem('palmera.distances') ?? '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}

function teePeg(): THREE.Mesh {
  const g = new THREE.LatheGeometry([[0.0022, -0.02], [0.0024, 0.028], [0.0062, 0.0385], [0.0066, 0.042], [0.005, 0.0405]].map(([x, y]) => new THREE.Vector2(x, y)), 14);
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#e8e0cc', roughness: 0.6, side: THREE.DoubleSide }));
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
  const o = ballAt(at.x, at.z, club), lift = getClub(club).tee, ground = groundHeight(o.x, o.z);
  ball.position.set(o.x, o.y, o.z); ball.scale.setScalar(scale); ball.visible = true;
  tee.position.set(o.x, ground + lift - 0.042, o.z); tee.visible = lift > 0;
  shadow.position.set(o.x + lift * 0.6, ground + 0.006, o.z - lift * 0.35); shadow.visible = true;
}
