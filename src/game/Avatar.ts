import * as THREE from 'three';
import { getClub, type ClubId } from '../../shared/clubs';
import { DEG, clamp, lerp, smoothstep } from '../../shared/math';
import type { PlayerState } from '../../shared/protocol';
import { ClubModel, LEAD_WRIST, TRAIL_WRIST, buildHands, lieAngle } from './ClubModel';
import { Sculpt, bone, clothMaterial, loft, orient, rgb, shade, solveJoint } from './body';
import { SwingAnimator, handsAhead, wristHinge } from './SwingAnimator';

const UPPER = 0.295, FORE = 0.262, THIGH = 0.435, SHIN = 0.42;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/**
 * A golfer posed procedurally from one swing value. Authored right-handed: ball at the origin,
 * target along -Z, golfer on the -X side facing +X. Left-handers are a true mirror image.
 */
export class Avatar extends THREE.Group {
  readonly anim = new SwingAnimator();
  private rig = new THREE.Group();
  private pelvis: THREE.Mesh; private torso: THREE.Mesh; private head: THREE.Mesh; private hands: THREE.Mesh;
  private upper: THREE.Mesh[]; private fore: THREE.Mesh[]; private thigh: THREE.Mesh[]; private shin: THREE.Mesh[]; private shoe: THREE.Mesh[];
  private club: ClubModel;
  private label: THREE.Sprite;
  private mat = clothMaterial();
  /** Draws nothing but still casts a shadow. */
  private ghost: THREE.Material | null = null;
  private phase = Math.random() * 10;
  private time = 0;

  /** `self` makes the player's own body: seen only as a shadow on the grass, plus their feet when they look down. */
  constructor(p: PlayerState, shadows: boolean, private self = false) {
    super();
    const o = p.outfit, shirt = rgb(o.shirt), trousers = rgb(o.trousers), cap = rgb(o.cap), skin = rgb(o.skin);
    const mesh = (s: Sculpt) => { const m = new THREE.Mesh(s.geometry(), this.mat); m.castShadow = shadows; m.receiveShadow = true; this.rig.add(m); return m; };
    const pair = (f: (side: 0 | 1) => Sculpt) => [mesh(f(0)), mesh(f(1))];

    this.pelvis = mesh(new Sculpt()
      .add(loft([[-0.13, 0.085, 0.13], [-0.08, 0.112, 0.165], [0, 0.12, 0.172], [0.07, 0.112, 0.16], [0.115, 0.108, 0.152]], 20), trousers)
      .add(loft([[0.082, 0.114, 0.159], [0.118, 0.112, 0.156]], 20), [0.05, 0.03, 0.02])
      .add(new THREE.BoxGeometry(0.012, 0.034, 0.042), [0.62, 0.6, 0.55], [0.113, 0.1, 0]));

    const trim = shade(shirt, 0.62);
    this.torso = mesh(new Sculpt()
      .add(loft([[0.015, 0.123, 0.172], [0.06, 0.122, 0.17], [0.1, 0.122, 0.165], [0.2, 0.113, 0.158], [0.32, 0.12, 0.176, 0.006], [0.41, 0.118, 0.187, 0.006], [0.47, 0.098, 0.182], [0.515, 0.072, 0.135, -0.004], [0.54, 0.056, 0.07, 0]], 24), shirt)
      .add(loft([[0.53, 0.062, 0.066, 0.004], [0.572, 0.066, 0.068, -0.006], [0.566, 0.056, 0.058, -0.004]], 18), trim)
      .add(new THREE.BoxGeometry(0.006, 0.12, 0.03), trim, [0.115, 0.45, 0], [0, 0, 0.17])
      .add(loft([[0.52, 0.047, 0.049], [0.62, 0.046, 0.047, 0.01]], 14), skin));

    this.head = mesh(new Sculpt()
      .add(loft([[-0.118, 0.03, 0.028, 0.045], [-0.105, 0.05, 0.044, 0.034], [-0.07, 0.075, 0.062, 0.016], [-0.02, 0.093, 0.073, 0.002], [0.035, 0.097, 0.077, -0.002], [0.085, 0.09, 0.073, -0.004], [0.118, 0.06, 0.05, -0.004]], 20), skin)
      .add(new THREE.SphereGeometry(0.018, 10, 8), shade(skin, 0.96), [0.096, -0.028, 0], [0, 0, 0.3], [0.9, 1.35, 0.85])
      .add(new THREE.SphereGeometry(0.02, 10, 8), shade(skin, 0.9), [-0.005, -0.012, 0.075], [0, 0, 0], [0.8, 1.35, 0.45])
      .add(new THREE.SphereGeometry(0.02, 10, 8), shade(skin, 0.9), [-0.005, -0.012, -0.075], [0, 0, 0], [0.8, 1.35, 0.45])
      .add(new THREE.BoxGeometry(0.008, 0.007, 0.036), shade(skin, 0.62), [0.083, -0.067, 0])
      // Wrap-around sunglasses.
      .add(new THREE.CylinderGeometry(0.097, 0.092, 0.03, 20, 1, false, Math.PI / 2 - 0.98, 1.96), [0.012, 0.014, 0.018], [0.004, 0.012, 0], [0, 0, 0], [1, 1, 0.84])
      // Hair below the cap line.
      .add(loft([[-0.055, 0.055, 0.062, -0.042], [-0.01, 0.084, 0.079, -0.018], [0.05, 0.096, 0.082, -0.008]], 18), [0.045, 0.028, 0.018])
      // Cap: crown, panel button, curved peak.
      .add(loft([[0.036, 0.107, 0.088, -0.002], [0.068, 0.106, 0.087, -0.003], [0.108, 0.088, 0.073, -0.004], [0.136, 0.052, 0.044, -0.004], [0.144, 0.012, 0.01, -0.004]], 22), cap)
      .add(new THREE.SphereGeometry(0.009, 8, 6), shade(cap, 0.7), [-0.004, 0.146, 0])
      .add(peak(), shade(cap, 0.86), [0.07, 0.045, 0]));

    this.upper = pair(() => new Sculpt()
      .add(new THREE.SphereGeometry(0.062, 14, 10), shirt, [0, -0.012, 0])
      .add(loft([[0, 0.058, 0.06], [-0.09, 0.058, 0.06], [-0.17, 0.061, 0.063]], 14), shirt)
      .add(loft([[-0.163, 0.062, 0.064], [-0.18, 0.062, 0.064]], 14), trim)
      .add(loft([[-0.15, 0.044, 0.046], [-0.24, 0.041, 0.042], [-UPPER, 0.036, 0.038]], 12), skin)
      .add(new THREE.SphereGeometry(0.0375, 10, 8), skin, [0, -UPPER, 0]));
    this.fore = pair((side) => new Sculpt()
      .add(loft([[0, 0.037, 0.038], [-0.07, 0.041, 0.041], [-0.17, 0.032, 0.034], [-FORE, 0.025, 0.028]], 12), skin)
      .add(loft([[-FORE + 0.035, 0.0275, 0.0305], [-FORE - 0.004, 0.0275, 0.0305]], 12), side === 0 ? [0.8, 0.8, 0.77] : skin));

    this.thigh = pair(() => new Sculpt()
      .add(loft([[0.05, 0.075, 0.075], [-0.03, 0.09, 0.089], [-0.2, 0.079, 0.078], [-THIGH, 0.062, 0.06]], 16), trousers)
      .add(new THREE.SphereGeometry(0.0625, 12, 10), trousers, [0, -THIGH, 0]));
    this.shin = pair(() => new Sculpt()
      .add(loft([[0, 0.061, 0.06], [-0.12, 0.066, 0.061, -0.01], [-0.3, 0.056, 0.054], [-SHIN - 0.03, 0.059, 0.055]], 14), trousers));
    this.shoe = pair(() => new Sculpt()
      .add(loft([[-0.085, 0.135, 0.047, 0.055], [-0.068, 0.14, 0.05, 0.055], [-0.062, 0.137, 0.048, 0.055]], 20), [0.9, 0.9, 0.87])
      .add(loft([[-0.064, 0.132, 0.045, 0.054], [-0.035, 0.125, 0.045, 0.05], [-0.005, 0.085, 0.042, 0.018], [0.03, 0.05, 0.041, -0.012]], 20), [0.78, 0.77, 0.73])
      .add(new THREE.BoxGeometry(0.05, 0.006, 0.034), shirt, [0.095, -0.012, 0], [0, 0, -0.42]));

    this.hands = new THREE.Mesh(buildHands(o.skin), this.mat);
    this.club = new ClubModel(shadows);
    this.club.add(this.hands);
    this.rig.add(this.club);
    this.add(this.rig);
    this.label = nameTag(p.name, p.outfit.shirt);
    this.add(this.label);
    if (self) {
      this.label.visible = false;
      this.ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
      this.traverse((o) => { if (o instanceof THREE.Mesh) { o.material = this.ghost!; o.castShadow = true; } });
    }
    this.setHand(p.hand); this.setClub(p.club); this.setAim(p.aim); this.setConnected(p.connected);
    this.pose(0);
  }

  showFeet(on: boolean): void { if (this.ghost) for (const m of [...this.shoe, ...this.shin, ...this.thigh]) m.material = on ? this.mat : this.ghost; }
  setHand(h: 'left' | 'right') { this.rig.scale.x = h === 'right' ? 1 : -1; this.label.position.set(h === 'right' ? -0.8 : 0.8, 2.12, 0); }
  setClub(c: ClubId) { this.club.set(c); }
  setAim(deg: number) { this.rotation.y = -deg * DEG; }
  setConnected(on: boolean) { this.label.material.opacity = on ? 1 : 0.4; }
  /** Point other players look at when they choose to watch this golfer. */
  focusPoint(out: THREE.Vector3) { return out.copy(this.position).add(v3(this.rig.scale.x * -0.6, 1.0, 0)); }

  update(dt: number, camera: THREE.PerspectiveCamera): void {
    this.time += dt;
    if (!this.self) this.anim.update(dt); // the player's own body copies the first-person swing
    this.pose(this.anim.s, this.anim.open);
    if (this.self) return;
    // Constant on-screen size, faded in from arm's length.
    const dist = camera.position.distanceTo(this.position);
    const k = Math.max(0.34, dist * Math.tan((camera.fov * DEG) / 2) * 0.07);
    this.label.scale.set(k * 4, k, 1);
  }

  private pose(s: number, w = 0): void {
    const club = getClub(this.club.clubId), L = club.length, lie = lieAngle(club) * DEG;
    const idle = this.anim.busy ? 0 : Math.sin(this.time * 1.5 + this.phase);
    const back = Math.max(0, -s), fin = smoothstep(0.35, 1, s);

    // Address geometry from the club: butt of the grip, then the body behind it.
    const butt = v3(-L * Math.cos(lie), L * Math.sin(lie), 0);
    const dist = L * Math.cos(lie) + 0.36;
    // A small squat into the downswing, then the legs push up through the ball.
    const squat = w * smoothstep(0.02, 0.4, back) * 0.028;
    const hipY = 0.865 - 0.01 * back - squat + 0.035 * fin + idle * 0.0015;
    const P = v3(-dist + fin * 0.05, hipY, 0.035 * back - 0.065 * w * (1 - fin) - 0.13 * fin);
    const tilt = lerp(lerp(40, 31, clamp((L - 0.87) / 0.27, 0, 1)), 3, fin) * DEG;
    const spine = v3(Math.sin(tilt), Math.cos(tilt), 0.03 + 0.05 * fin + 0.11 * w * (1 - fin)).normalize();
    // Hips lead, chest follows: both are already opening while the arms are still coming down.
    const hipLead = 38 * w, chestLead = 15 * w;
    const hipTurn = (s < 0 ? s * 45 + hipLead : hipLead + s * (88 - hipLead)) * DEG, turn = (s < 0 ? s * 94 + chestLead : chestLead + s * (106 - chestLead)) * DEG;

    const front = v3(Math.cos(tilt), -Math.sin(tilt), 0);
    const facing = (a: number, axis: THREE.Vector3) => front.clone().applyAxisAngle(axis, a);
    const pelvisUp = v3(Math.sin(tilt * 0.45), Math.cos(tilt * 0.45), 0);
    this.pelvis.position.copy(P); orient(this.pelvis, pelvisUp.lerp(spine, fin), facing(hipTurn, pelvisUp));
    this.torso.position.copy(P); orient(this.torso, spine, facing(turn, spine));
    const chestFront = v3(1, 0, 0).applyQuaternion(this.torso.quaternion), right = v3(0, 0, 1).applyQuaternion(this.torso.quaternion);
    const C = P.clone().addScaledVector(spine, 0.465);
    const lead = C.clone().addScaledVector(right, -0.178), trail = C.clone().addScaledVector(right, 0.178);

    // Double pendulum: arms swing in a tilted plane, wrists hinge the club against them.
    const target = v3(0, 0, -1);
    const D0 = butt.clone().negate().normalize();
    const C0 = v3(-dist + Math.sin(tilt) * 0.465, 0.865 + Math.cos(tilt) * 0.465, 0);
    const mid0 = butt.clone().addScaledVector(D0, 0.09);
    const arm = mid0.clone().sub(fin > 0 ? C0.lerp(v3(-dist + 0.24, 1.265, 0), 0.6) : C0), r0 = arm.length();
    arm.normalize();
    const th = s * 122 * DEG, hinge = wristHinge(s, w);
    const reach = r0 * (1 - 0.06 * back - 0.18 * fin);
    const base = s === 0 && !fin ? mid0.clone().sub(arm.clone().multiplyScalar(r0)) : C.clone().lerp(mid0.clone().sub(arm.clone().multiplyScalar(r0)), 1 - smoothstep(0.02, 0.5, Math.abs(s)));
    const mid = base.addScaledVector(arm, Math.cos(th) * reach).addScaledVector(target, Math.sin(th) * reach);
    if (s < 0) mid.x += back * back * 0.05;
    const ca = th + hinge;
    const D = D0.clone().multiplyScalar(Math.cos(ca)).addScaledVector(target, Math.sin(ca)).normalize();
    const face = D0.clone().multiplyScalar(-Math.sin(ca)).addScaledVector(target, Math.cos(ca));
    const lean = handsAhead(s, w);
    if (lean > 0.001) { const sole = mid.clone().addScaledVector(D, L - 0.09); mid.z -= lean; D.copy(sole).sub(mid).normalize(); }
    this.placeClub(mid.clone().addScaledVector(D, -0.09), D, face);

    // Arms reach for the wrists on the grip.
    const wrists = [LEAD_WRIST, TRAIL_WRIST].map((w) => w.clone().applyQuaternion(this.club.quaternion).add(this.club.position));
    const down = v3(0, -1, 0).addScaledVector(chestFront, -0.25);
    [lead, trail].forEach((sh, i) => {
      const hint = down.clone().addScaledVector(right, i ? 0.55 : -0.55);
      const elbow = solveJoint(sh, wrists[i], UPPER, FORE, hint, v3());
      bone(this.upper[i], sh, elbow, chestFront); bone(this.fore[i], elbow, wrists[i], chestFront);
    });

    // Head stays on the ball through impact, then turns to watch it go.
    const watch = smoothstep(0.15, 0.7, s);
    const hp = C.clone().addScaledVector(spine, 0.225).add(v3(0.035, 0.05, 0));
    this.head.position.copy(hp);
    const look = v3(-hp.x * 0.9, -hp.y * 0.72, 0).normalize().lerp(v3(0.12, 0.08, -1), watch).normalize();
    const headUp = v3(0, 1, 0).addScaledVector(spine, 0.6);
    headUp.addScaledVector(look, -headUp.dot(look));
    orient(this.head, headUp, look);

    // Legs: lead foot planted, trail heel rolls up through the finish.
    const width = club.kind === 'driver' ? 0.23 : club.kind === 'putter' ? 0.13 : 0.18;
    const hipRight = v3(0, 0, 1).applyQuaternion(this.pelvis.quaternion);
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      const hip = P.clone().addScaledVector(hipRight, side * 0.092).add(v3(0, -0.06, 0));
      // The trail foot rolls onto its toe, which stays put; the lead foot stays planted.
      const roll = i ? Math.max(fin, w * 0.22 * (1 - smoothstep(0.1, 0.6, back))) : 0, up = roll * 1.12;
      const yaw0 = i ? -0.12 : 0.3, yaw = yaw0 + roll * 1.15, f = v3(Math.cos(yaw), 0, -Math.sin(yaw));
      const toe = v3(-dist + 0.045 + Math.cos(yaw0) * 0.15, 0, side * width - Math.sin(yaw0) * 0.15);
      const ankle = toe.addScaledVector(f, -0.15 * Math.cos(up)).add(v3(0, 0.09 * Math.cos(up) + 0.15 * Math.sin(up), 0));
      const knee = solveJoint(hip, ankle, THIGH, SHIN, v3(Math.cos(yaw) + 0.2, 0.1, -Math.sin(yaw) * (0.4 + roll)), v3());
      bone(this.thigh[i], hip, knee, f); bone(this.shin[i], knee, ankle, f);
      this.shoe[i].position.copy(ankle);
      orient(this.shoe[i], v3(0, Math.cos(up), 0).addScaledVector(f, Math.sin(up)), f.clone().multiplyScalar(Math.cos(up)).add(v3(0, -Math.sin(up), 0)));
    }
  }

  private placeClub(butt: THREE.Vector3, dir: THREE.Vector3, face: THREE.Vector3): void {
    const y = dir.clone().negate(), z = face.clone().negate();
    z.addScaledVector(y, -z.dot(y)).normalize();
    this.club.position.copy(butt);
    this.club.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z));
  }

  dispose(): void {
    this.rig.traverse((o) => { if (o instanceof THREE.Mesh && o.material === this.mat) o.geometry.dispose(); });
    this.mat.dispose(); this.ghost?.dispose(); this.label.material.map?.dispose(); this.label.material.dispose();
  }
}

/** Curved cap peak. */
function peak(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), pos: number[] = [], idx: number[] = [], n = 14;
  for (const y of [0, -0.005]) for (let i = 0; i <= n; i++) {
    const a = (i / n - 0.5) * 2.3, arch = -0.02 * (1 - Math.cos(a * 0.9));
    pos.push(Math.cos(a) * 0.036 - 0.002, y + arch * 0.6, Math.sin(a) * 0.083);
    pos.push(Math.cos(a) * 0.115 + 0.0, y - 0.018 + arch * 1.6, Math.sin(a) * 0.078);
  }
  const row = (n + 1) * 2;
  for (let i = 0; i < n; i++) {
    const a = i * 2;
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    idx.push(row + a, row + a + 1, row + a + 2, row + a + 1, row + a + 3, row + a + 2);
    idx.push(a + 1, a + 3, row + a + 1, a + 3, row + a + 3, row + a + 1);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function nameTag(name: string, accent: string): THREE.Sprite {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d')!;
  g.font = '600 56px Barlow, sans-serif';
  const w = Math.min(480, g.measureText(name).width + 92), x = (512 - w) / 2;
  g.fillStyle = 'rgba(9,34,29,.74)'; g.beginPath(); g.roundRect(x, 20, w, 84, 42); g.fill();
  g.fillStyle = accent; g.beginPath(); g.arc(x + 38, 62, 11, 0, 7); g.fill();
  g.fillStyle = '#fbf6ea'; g.textBaseline = 'middle'; g.fillText(name, x + 62, 65, w - 84);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, fog: false }));
  s.renderOrder = 5;
  return s;
}
