import * as THREE from 'three';
import { DEG, lerp } from '../../shared/math';
import type { Avatar } from './Avatar';
import { Drone, LINGER, pace, type Take } from './BallCam';
import { ballOf, type Stuff } from '../../shared/stuff';
import { Flight, dyeBall, dyeTee, makeBall } from './BallView';
import { Effects } from './Effects';
import { floorOf } from './here';
import { weather } from '../../shared/wind';

/** Plays a shot again on its own little stage: its own golfer, ball and flying turf, seen only by the ball cam. */
export class Replay {
  readonly group = new THREE.Group(); readonly drone = new Drone();
  private ball = makeBall(); private effects = new Effects(this.group);
  private t = 0; private beat = 0; private flight: Flight | null = null; private take: Take | null = null; actor: Avatar | null = null; private struck = false;

  constructor(scene: THREE.Object3D, private tee: THREE.Mesh, private res: THREE.Vector2) { this.group.visible = false; this.group.add(this.ball, tee); scene.add(this.group); }
  /** Who swings. The last one is let go. */
  cast(a: Avatar): void { if (this.actor) { this.group.remove(this.actor); this.actor.dispose(); } this.actor = a; this.group.add(a); }

  private stuff: Stuff = {};
  dye(s: Stuff = {}): void { this.stuff = s; dyeBall(this.ball, ballOf(s)); dyeTee(this.tee, s.tee); }
  load(take: Take): void { this.take = take; this.rewind(); }
  rewind(): void {
    const k = this.take; if (!k) return; this.flight?.dispose(); this.flight = null; this.struck = false; this.t = k.from; this.beat = 0;
    this.ball.position.set(k.origin.x, k.origin.y, k.origin.z); this.ball.visible = true; this.tee.visible = k.peg > 0; const g = floorOf(k.origin.x, k.origin.z); this.tee.position.set(k.origin.x, g + k.peg - 0.042, k.origin.z);
    this.drone.hover(k.origin, k.aim, k.putt, k.side);
    const a = this.actor; if (a) { a.setHand(k.side > 0 ? 'right' : 'left'); a.setClub(k.club); a.stand(); a.setGait(null); a.setAim(k.aim); a.position.set(k.origin.x, g, k.origin.z); a.show('all'); a.tag(false); }
  }
  /** Where the ball is. */ get at(): THREE.Vector3 { return this.flight?.position ?? this.ball.position; }
  /** Seconds from impact. */ get now() { return this.t; }
  /** Moves on by `dt` seconds of watching, which is less of the shot around impact; false once it has all been shown. Long steps are taken in short ones, so any picture rate shows the same shot. */
  step(dt: number, height: number): boolean {
    let on = true; const n = Math.max(1, Math.ceil(dt * 25)); for (let i = 0; i < n && on; i++) on = this.advance(dt / n, height); return on;
  }
  private advance(dt: number, height: number): boolean {
    const k = this.take, a = this.actor; if (!k || !a) return false; dt *= pace(this.t, k.putt); this.t += dt; const b = k.beats;
    while (this.beat < b.length - 2 && b[this.beat + 1][0] <= this.t) this.beat++;
    const [t0, s0, o0] = b[this.beat], [t1, s1, o1] = b[Math.min(this.beat + 1, b.length - 1)], f = t1 > t0 ? Math.min(1, Math.max(0, (this.t - t0) / (t1 - t0))) : 1;
    a.anim.s = lerp(s0, s1, f); a.anim.open = lerp(o0, o1, f);
    if (!this.struck && this.t >= 0) {
      this.struck = true; this.ball.visible = this.tee.visible = false;
      this.flight = new Flight(this.group, k.launch, k.origin, '#ffd873', 2.6 * (height / 720), (e) => this.effects.ball(e), weather(k.wind), undefined, ballOf(this.stuff));
      if (!k.putt) this.effects.strike({ ...k.origin, y: floorOf(k.origin.x, k.origin.z) }, [Math.sin(k.path * DEG), -Math.cos(k.path * DEG)], k.peg > 0.03, k.power);
    }
    if (this.flight) { this.flight.update(dt, this.drone.cam, this.res); this.drone.fly(dt, this.flight.position, this.flight.finished); }
    a.update(dt, this.drone.cam); this.effects.update(dt, height / (2 * Math.tan((this.drone.cam.fov * DEG) / 2)));
    return this.drone.stopped < LINGER;
  }
  /** Size the ball for the picture about to be taken. */
  focus(): void { this.flight?.seenBy(this.drone.cam, this.res); }
  clear(): void { this.flight?.dispose(); this.flight = null; this.take = null; this.group.visible = false; }
}
