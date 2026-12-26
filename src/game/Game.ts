import * as THREE from 'three';
import { CLUBS, getClub, type ClubId } from '../../shared/clubs';
import { DEG, clamp } from '../../shared/math';
import { finishResult, simulateShot, type Launch, type ShotResult } from '../../shared/physics';
import { MAX_AIM, MIN_SHOT_GAP_MS, type JoinMode, type PlayerState, type Profile, type ServerMessage, type ShotEvent } from '../../shared/protocol';
import { SEA_LEVEL, TARGETS, bayPosition, groundHeight } from '../../shared/range';
import { range as laser, type Reading } from '../../shared/yardage';
import { ballOrigin, evaluateSwing, handSign, pureSwing, type Sample, type SwingGrade, type SwingInput } from '../../shared/swing';
import { NetClient } from '../net/client';
import { getState, isTurned, persist, setState, toast, type Settings, type ShotCard } from '../store';
import { Avatar } from './Avatar';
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

interface Remote { state: PlayerState; avatar: Avatar; ball: THREE.Mesh; tee: THREE.Mesh; shadow: THREE.Mesh; last: string | null; idleBallAt: number }
interface MyShot { n: number; card: ShotCard; flight: Flight | null; launch: Launch; aim: number; official: ShotResult | null; settledAt: number | null; hitAt: number; origin: { x: number; y: number; z: number } }

const RESULT_HOLD = 2.1;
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
  private lastLive = -1;
  private disposed = false;
  private sized = new ResizeObserver(() => { if (!this.disposed) this.resize(); });
  private wantsNext = false;
  private forward = false;
  private riseAt = Infinity;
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
      cancel: () => { this.view.anim.lower(); this.rig.press(false); this.sendPose(0); this.onGesture?.(null); },
      strike: (sw, trace) => { if (getState().practice) this.rehearse(sw, trace); else this.takeShot(sw); },
      finish: () => { this.rig.press(false, getState().practice); this.onGesture?.(null); },
      holdingTool: () => getState().tool !== 'none',
      tap: (x) => this.toolTap(x),
      look: (dx, dy) => { if (getState().screen === 'playing' && this.rig.mode !== 'intro') this.setAim(this.rig.look(dx, dy, MAX_AIM)); if (getState().watching) setState({ watching: null }); },
      lookEnd: () => this.rig.lookEnd(),
    });
    this.net.onStatus = (net) => {
      setState({ net });
      if (net === 'reconnecting') toast('Connection lost. Reconnecting…');
      if (net === 'solo') this.clearRemotes();
    };
    this.net.onMessage = (m) => this.onServer(m);
    this.sized.observe(canvas);
    addEventListener('keydown', this.onKey);
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); setState({ fatal: 'The graphics device was reset. Reload the page to keep playing.' }); });
  }

  // ------------------------------------------------------------ lifecycle
  async load(): Promise<void> {
    await Promise.all(['600 60px "Barlow Condensed"', '500 30px Barlow', '600 30px Barlow', '400 60px Marcellus', '600 60px Caveat'].map((f) => document.fonts?.load(f))).catch(() => undefined);
    await this.world.build((progress, label) => setState({ loading: { progress, label } }));
    const { scene } = this.world;
    this.effects = new Effects(scene); this.divots = new Divots(scene);
    this.book = new YardageBook(Math.min(8, this.renderer.capabilities.getMaxAnisotropy())); scene.add(this.book);
    this.landed = new LandedBalls(scene);
    this.tee = teePeg(); this.contact = contactShadow();
    scene.add(this.view, this.ball, this.tee, this.contact);
    this.dress(getState().profile);
    this.applySettings(getState().settings);
    this.placeAtBay(this.bay);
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
    this.sized.disconnect(); removeEventListener('keydown', this.onKey);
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
    setState({ joining: false, screen: 'playing', phase: 'address', current: null, history: [] });
    this.refreshRoster();
    if (isTurned()) toast('Turn your phone sideways to play');
    this.rig.intro();
  }
  leave(): void {
    if (getState().room) history.replaceState(null, '', location.pathname);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    this.net.leave(); this.clearRemotes(); this.mine = null;
    setState({ screen: 'menu', room: null, roster: [], current: null, history: [], shots: 0, best: 0, phase: 'address', watching: null, tool: 'none', practice: false, rehearsal: null });
    this.rig.stepBack = 0; this.book.show(false); this.rig.address(); this.setAim(0); this.ball.visible = true;
    this.onLive?.(null);
  }

  // ------------------------------------------------------------ player options
  setClub(id: ClubId): void {
    if (getState().phase === 'swinging') return;
    if (getState().phase !== 'address') this.nextBall();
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
    const aim = clamp(Math.round(deg * 10) / 10, -MAX_AIM, MAX_AIM);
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
    this.rig.zoom = s.ballCam; this.rig.headDown = s.headDown; this.rig.height = s.height; this.rig.stand = s.stand;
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
  private stopWatching(): void { if (getState().watching) setState({ watching: null }); if (this.rig.mode === 'watch') this.rig.address(); }

  // ------------------------------------------------------------ yardage book and rangefinder
  /** Dress the first-person arms and the body that casts the player's own shadow. */
  private dress(p: Profile): void {
    this.view.setProfile(p); this.book.setProfile(p);
    if (this.body) { this.world.scene.remove(this.body); this.body.dispose(); }
    this.body = new Avatar({ id: 'me', name: p.name || 'Golfer', hand: p.hand, outfit: p.outfit, bay: this.bay, club: getState().club, aim: getState().aim, shots: 0, best: 0, connected: true }, true, true);
    this.body.position.copy(this.view.position);
    this.body.visible = false;
    this.world.scene.add(this.body);
  }
  private get bookData(): BookData { return { bay: this.bay, own: this.own }; }
  setTool(tool: 'none' | 'book' | 'scope'): void {
    const s = getState();
    if (s.screen !== 'playing' || this.rig.mode === 'intro' || s.phase === 'swinging' || (s.phase === 'address' && this.rig.pressing)) return;
    if (tool === s.tool) tool = 'none';
    if (tool === s.tool) return;
    if (tool !== 'none') { this.setPractice(false); this.stopWatching(); if (s.phase !== 'address') { this.nextBall(); if (getState().phase !== 'address') return; } }
    setState({ tool });
    this.book.show(tool === 'book', this.bookData);
    this.resize();
    if (tool !== 'none') this.audio.page();
    if (tool === 'scope') {
      // Raise it at the height of whichever flag is closest to where the player is already looking.
      const from = this.cam.position, a = s.aim * DEG;
      let pitch = -0.05, off = Infinity;
      for (const t of TARGETS) {
        const dx = t.x - from.x, dz = -t.d - from.z, gap = Math.abs(Math.atan2(dx, -dz) - a);
        if (gap < off && t.distance >= 50) { off = gap; pitch = Math.atan2(groundHeight(t.x, -t.d) + 1.4 - from.y, Math.hypot(dx, dz)); }
      }
      this.laserKey = ''; this.laserShown = null; this.onRange?.(null);
      this.rig.scope(pitch);
    } else if (this.rig.mode === 'scope') this.rig.address();
  }
  /** Tap the book to turn the page, or the rangefinder to jump to the next flag. */
  private toolTap(x: number): void {
    if (getState().tool === 'book') { this.turnPage(x < this.canvas.clientWidth * 0.4 ? -1 : 1); return; }
    const from = this.cam.position, look = (t: (typeof TARGETS)[number]) => Math.atan2(t.x - from.x, t.d + from.z);
    const i = this.laserKey.startsWith('flag') ? TARGETS.findIndex((t) => `flag${t.distance}` === this.laserKey) : -1, t = TARGETS[(i + 1) % TARGETS.length];
    this.setAim(look(t) / DEG);
    this.rig.scope(Math.atan2(groundHeight(t.x, -t.d) + 1.5 - from.y, Math.hypot(t.x - from.x, t.d + from.z)));
  }
  turnPage(step: number): void { if (getState().tool === 'book') { this.book.flip(step, this.bookData); this.audio.page(); } }

  private updateScope(dt: number): void {
    const dir = this.cam.getWorldDirection(new THREE.Vector3()), b = this.view.position;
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
    return s.screen === 'playing' && s.tool === 'none' && s.phase === 'address' && this.rig.mode !== 'intro' && performance.now() - this.lastShotAt > MIN_SHOT_GAP_MS + 150;
  }
  /** Step away from the ball to rehearse, or back in to hit. */
  setPractice(on: boolean): void {
    const s = getState();
    if (s.screen !== 'playing' || this.rig.mode === 'intro' || this.rig.pressing) return;
    if (on && s.phase !== 'address') { this.nextBall(); if (getState().phase !== 'address') return; }
    if (on) { if (s.tool !== 'none') this.setTool('none'); this.stopWatching(); }
    this.view.anim.lower(); this.view.anim.ready(); this.riseAt = Infinity; this.rig.address();
    this.rig.stepBack = on ? STEP_BACK : 0;
    setState({ practice: on, rehearsal: null });
  }
  /** Expected distance of a clean swing of this size, for distance control. */
  estimate(size: number): number {
    const { club } = getState(), k = Math.round(clamp(size, 0.05, 1.05) * 50) / 50, key = `${club}${k}`;
    let m = this.estimates.get(key);
    if (m === undefined) {
      const grade = evaluateSwing({ ...pureSwing(), length: k, speed: 2.2 + 2.4 * Math.min(1, k) }, club, 'right', 0);
      this.estimates.set(key, m = simulateShot(grade.launch, ballOrigin(this.bay, club), 0).total);
    }
    return m;
  }
  private rehearse(swing: SwingInput, trace: Sample[]): void {
    const { club, aim, profile } = getState(), g = evaluateSwing(swing, club, profile.hand, aim), r = simulateShot(g.launch, ballOrigin(this.bay, club), aim);
    this.audio.brush(g.power); this.view.anim.strike(g.power, ARC[getClub(club).kind]); this.sendPose(0);
    this.riseAt = this.clock + 1.1;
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
      this.riseAt = Infinity;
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
    const online = this.net.send({ t: 'shot', n, club, aim, swing });
    const card = this.card(n, club, grade);
    const shot: MyShot = this.mine = { n, card, flight: null, launch: grade.launch, aim, official: null, settledAt: null, hitAt: this.clock, origin: ballOrigin(this.bay, club) };
    setState({ watching: null });
    if (!online) setState((s) => ({ shots: s.shots + 1 }));
    this.rig.holdDown();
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
  nextBall(): void {
    const { phase } = getState();
    if (phase === 'address') return;
    if (phase === 'swinging' || performance.now() - this.lastShotAt < 900) { this.wantsNext = true; return; }
    this.wantsNext = false; this.mine = null;
    this.view.anim.ready();
    this.rig.address();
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
        this.placeAtBay(me.bay);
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
        if (m.aim !== undefined) r.avatar.setAim(m.aim);
        if (m.hand) r.avatar.setHand(m.hand);
        if (m.connected !== undefined) r.avatar.setConnected(m.connected);
        break;
      }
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
    r.avatar.setClub(s.club); r.avatar.setAim(s.aim); r.avatar.setHand(s.hand);
    const origin = ballOrigin(s.bay, s.club);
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
    const avatar = new Avatar(p, this.quality.avatarShadows), b = bayPosition(p.bay);
    avatar.position.set(b.x, groundHeight(b.x, b.z), b.z);
    const r: Remote = { state: { ...p }, avatar, ball: makeBall(), tee: teePeg(), shadow: contactShadow(), last: null, idleBallAt: 0 };
    this.world.scene.add(avatar, r.ball, r.tee, r.shadow);
    this.remotes.set(p.id, r);
    this.placeRemoteBall(r);
  }
  private placeRemoteBall(r: Remote): void { setBall(r.ball, r.tee, r.shadow, r.state.bay, r.state.club, 2.2); }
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
  private placeAtBay(bay: number): void {
    this.bay = bay;
    const p = bayPosition(bay), y = groundHeight(p.x, p.z);
    this.world.focus(p.x, y, p.z);
    this.view.position.set(p.x, y, p.z); this.body?.position.set(p.x, y, p.z);
    this.rig.setBall(p.x, y, p.z);
    this.placeBall();
  }
  /** The golfer's own body stands at the ball, or half a step back from it. */
  private place(aim: number): void {
    const p = bayPosition(this.bay), a = aim * DEG, d = -this.rig.stepped * this.rig.side;
    this.view.position.set(p.x + d * Math.cos(a), groundHeight(p.x, p.z), p.z + d * Math.sin(a));
    this.body?.position.copy(this.view.position);
  }
  private placeBall(): void { if (this.tee) setBall(this.ball, this.tee, this.contact, this.bay, getState().club, 1); }

  private resize = (): void => {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    const ratio = Math.min(devicePixelRatio || 1, this.quality.maxPixelRatio) * (getState().tool === 'book' ? Math.max(0.9, this.adaptive.scale) : this.adaptive.scale); // small print must stay readable
    this.renderer.setPixelRatio(ratio); this.renderer.setSize(w, h, false);
    this.renderer.getDrawingBufferSize(this.res);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    this.view.setEye(this.rig.layout(this.cam.aspect));
  };
  private onKey = (e: KeyboardEvent): void => {
    if (getState().screen !== 'playing' || (e.target as HTMLElement)?.closest?.('input,[role=dialog]')) return;
    const fine = e.shiftKey ? 0.2 : 1;
    switch (e.key) {
      case 'ArrowLeft': case 'a': case 'A': this.setAim(getState().aim - fine); break;
      case 'ArrowRight': case 'd': case 'D': this.setAim(getState().aim + fine); break;
      case 'ArrowUp': case 'w': case 'W': this.cycleClub(-1); break;
      case 'ArrowDown': case 's': case 'S': this.cycleClub(1); break;
      case ' ': this.nextBall(); break;
      case 'y': case 'Y': this.setTool('book'); break;
      case 'r': case 'R': this.setTool('scope'); break;
      case 'e': case 'E': case 'PageDown': this.turnPage(1); break;
      case 'q': case 'Q': case 'PageUp': this.turnPage(-1); break;
      case 'p': case 'P': this.setPractice(!getState().practice); break;
      case 'Escape': this.setTool('none'); this.setPractice(false); break;
      default: return;
    }
    e.preventDefault();
  };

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
    if (this.clock > this.riseAt && !this.rig.pressing) { this.riseAt = Infinity; this.rig.address(); }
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
      if (!r.ball.visible && this.clock > r.idleBallAt) this.placeRemoteBall(r);
      r.avatar.update(dt, this.cam);
    }
    this.place(aim);
    this.view.update(dt, aim, this.rig.down);
    this.divots.update(dt);
    this.effects.update(dt, this.res.y / (2 * Math.tan((this.cam.fov * DEG) / 2)));

    if (screen === 'playing') this.rig.update(dt, this.view.anim.s);
    else this.menuCamera(dt);
    this.view.visible = screen === 'playing' && this.rig.mode !== 'intro' && this.rig.mode !== 'watch' && this.rig.mode !== 'scope';
    this.book.update(dt, this.cam, this.rig.side, this.clock);
    if (this.rig.mode === 'scope') this.updateScope(dt);
    if (this.body) {
      this.body.visible = screen === 'playing' && this.rig.mode !== 'intro';
      if (this.body.visible) { const { anim } = this.body; anim.s = this.view.anim.s; anim.open = this.view.anim.open; this.body.setAim(aim); this.body.showFeet(this.rig.down > 0.55); this.body.update(dt, this.cam); }
    }
    this.renderer.render(this.world.scene, this.cam);
  };

  /** Slow drift over the range behind the menu. */
  private menuCamera(dt: number): void {
    this.menuAngle += dt * 0.035;
    const a = Math.sin(this.menuAngle) * 0.22;
    this.cam.position.set(9 + a * 14, 6.2, 9.5);
    this.cam.rotation.set(-0.13, 0.12 + a, 0);
    const fov = this.cam.aspect < 1 ? 66 : 50;
    if (this.cam.fov !== fov) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); }
  }

  get aim(): number { return getState().aim; }

  /** Read-only numbers for the automated tests. */
  stats() {
    const i = this.renderer.info;
    return {
      bay: this.bay, phase: getState().phase, flights: this.flights.size, remotes: this.remotes.size, calls: i.render.calls, triangles: i.render.triangles,
      tool: getState().tool, practice: getState().practice, down: this.rig.down, swing: this.view.anim.s, overBall: Math.hypot(this.cam.position.x - this.ball.position.x, this.cam.position.z - this.ball.position.z), page: this.book.page, scars: this.divots.scarTotal, turf: this.divots.flying, reading: this.laserShown, fov: this.cam.fov, scale: this.adaptive.scale, quality: this.quality.level, cameraMode: this.rig.mode, eyeHeight: this.cam.position.y - groundHeight(this.cam.position.x, this.cam.position.z),
      flightPositions: [...this.flights].map((f) => ({ x: f.position.x, y: f.position.y, z: f.position.z, phase: f.sim.phase })),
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
function setBall(ball: THREE.Mesh, tee: THREE.Mesh, shadow: THREE.Mesh, bay: number, club: ClubId, scale: number): void {
  const o = ballOrigin(bay, club), lift = getClub(club).tee, ground = groundHeight(o.x, o.z);
  ball.position.set(o.x, o.y, o.z); ball.scale.setScalar(scale); ball.visible = true;
  tee.position.set(o.x, ground + lift - 0.042, o.z); tee.visible = lift > 0;
  shadow.position.set(o.x + lift * 0.6, ground + 0.006, o.z - lift * 0.35); shadow.visible = true;
}
