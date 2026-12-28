import * as THREE from 'three';
import { getClub, type ClubId } from '../../shared/clubs';
import { DEG } from '../../shared/math';
import type { Profile } from '../../shared/protocol';
import { ClubModel, faceAt, lieAngle } from './ClubModel';
import { cuffOf, glovesOn } from './gloves';
import { LEAD_WRIST, TRAIL_WRIST, buildHands } from './hands';
import { paintOf } from '../../shared/stuff';
import { garment } from '../../shared/wardrobe';
import { printed, wrapSleeve } from './print';
import { Sculpt, bone, clothMaterial, loft, rgb, shade, solveJoint } from './body';
import { SwingAnimator, handsAhead, wristHinge } from './SwingAnimator';

/** Arm bones are longer than life: the first-person view stands a step back so ball and horizon share the frame. */
const UP = 0.5, LOW = 0.44;

type P3 = [number, number, number];
/** Swing keyframes seen from the golfer's own eyes. head: clubhead, hands: grip end, relative to the ball. */
interface Key { s: number; hands: P3; dir: P3; face: P3 }
const KEYS: Key[] = [
  { s: -1, hands: [-0.1, 1.62, 1.6], dir: [0.25, 0.42, 0.35], face: [0.5, 0.6, -0.3] },
  { s: -0.72, hands: [0.12, 1.12, 0.66], dir: [0.55, 0.78, 0.2], face: [0.1, 0.45, -0.9] },
  { s: -0.42, hands: [-0.12, 0.84, 0.56], dir: [0.9, 0.12, 0.2], face: [0.35, 0.35, -0.85] },
  { s: -0.18, hands: [-0.3, 0.64, 0.6], dir: [0.66, -0.66, -0.1], face: [0.2, 0.02, -1] },
  { s: 0, hands: [0, 0, 0], dir: [0, 0, 0], face: [0, 0, -1] }, // filled in from the address position
  { s: 0.2, hands: [-0.68, 0.68, 0.46], dir: [0.1, -0.72, -0.66], face: [-0.3, 0.2, -0.9] },
  { s: 0.48, hands: [-1.16, 0.96, 0.16], dir: [-0.62, 0.2, -0.7], face: [-0.8, 0.3, 0.2] },
  { s: 0.75, hands: [-1.52, 1.4, 0.66], dir: [-0.6, 0.8, -0.05], face: [-0.6, -0.2, 0.7] },
  { s: 1, hands: [-1.38, 1.66, 1.5], dir: [0.1, 0.6, 0.75], face: [-0.6, 0.6, 0.4] },
];

/** The player's own arms and club, as they see them. The clubhead always starts exactly behind the ball. */
export class ViewModel extends THREE.Group {
  readonly anim = new SwingAnimator();
  private rig = new THREE.Group();
  private club = new ClubModel(false);
  private hands: THREE.Mesh;
  private upper: THREE.Mesh[] = []; private fore: THREE.Mesh[] = [];
  private mat = clothMaterial(); private sleeves: THREE.MeshStandardMaterial = this.mat;
  private curve: { hands: THREE.CatmullRomCurve3; dir: THREE.CatmullRomCurve3; face: THREE.CatmullRomCurve3 } | null = null;
  private eye = new THREE.Vector3(-0.72, 1.5, 0.8);
  private time = 0;

  constructor() {
    super();
    this.add(this.rig);
    this.rig.add(this.club);
    this.hands = new THREE.Mesh(undefined, this.mat);
    this.club.add(this.hands);
    for (let i = 0; i < 2; i++) {
      this.upper.push(new THREE.Mesh(undefined, this.mat)); this.fore.push(new THREE.Mesh(undefined, this.mat));
      this.rig.add(this.upper[i], this.fore[i]);
    }
    this.traverse((o) => { o.frustumCulled = false; });
  }

  setProfile(p: Profile): void {
    const top = garment(p.outfit.top).cut, skin = rgb(p.outfit.skin), dyed = rgb(p.outfit.shirt), gloves = glovesOn(p.outfit, p.hand), long = top === 'longpolo' || top === 'longtee' || top === 'sweater' || top === 'zip', k = top === 'sweater' ? 1.08 : 1;
    const shirt: P3 = top !== 'vest' ? dyed : dyed[0] + dyed[1] + dyed[2] > 1.5 ? [0.05, 0.07, 0.16] : [0.82, 0.82, 0.8], edge = p.outfit.shirtTrim && top !== 'vest' ? rgb(p.outfit.shirtTrim) : null; // sleeves of the shirt under the vest
    this.rig.scale.x = p.hand === 'right' ? 1 : -1; this.club.set(this.club.clubId, p.kit ?? {}, paintOf(p.stuff));
    if (this.sleeves !== this.mat) this.sleeves.dispose(); this.sleeves = printed(p.outfit, false, p.hand === 'left') ?? this.mat; for (const m of [...this.upper, ...this.fore]) m.material = this.sleeves;
    this.hands.geometry?.dispose(); this.hands.geometry = buildHands(p.outfit.skin, true, gloves);
    for (let i = 0; i < 2; i++) {
      this.upper[i].geometry?.dispose(); this.fore[i].geometry?.dispose();
      const u = new Sculpt(), f = new Sculpt()
        .add(loft([[0, 0.039, 0.04], [-0.08, 0.043, 0.043], [-0.2, 0.033, 0.035], [-0.3, 0.025, 0.029]], 18), skin)
        .add(loft([[-0.262, 0.0285, 0.0325], [-0.302, 0.028, 0.032]], 18), gloves[i] ? cuffOf(gloves[i]!) : skin);
      if (long) { u.add(loft([[0, 0.062 * k, 0.062 * k], [-0.19, 0.056 * k, 0.057 * k], [-0.34, 0.047 * k, 0.049 * k]], 18), shirt).add(new THREE.SphereGeometry(0.048 * k, 14, 10), shirt, [0, -0.34, 0]); f.add(loft([[0, 0.047 * k, 0.049 * k], [-0.08, 0.05 * k, 0.051 * k], [-0.2, 0.042 * k, 0.044 * k], [-0.262, 0.036 * k, 0.039 * k]], 18), shirt).add(loft([[-0.246, 0.0385 * k, 0.0415 * k], [-0.284, 0.034, 0.037]], 18), edge ?? shade(shirt, top === 'sweater' ? 0.78 : 0.62)); }
      else u.add(loft([[0, 0.062, 0.062], [-0.19, 0.062, 0.062]], 18), shirt).add(loft([[-0.18, 0.064, 0.064], [-0.2, 0.064, 0.064]], 18), edge ?? shade(shirt, 0.62))
        .add(loft([[-0.15, 0.045, 0.046], [-0.34, 0.038, 0.04]], 16), skin).add(new THREE.SphereGeometry(0.0395, 14, 10), skin, [0, -0.34, 0]);
      this.upper[i].geometry = u.geometry().scale(0.84, UP / 0.34, 0.84); this.fore[i].geometry = f.geometry().scale(0.86, LOW / 0.3, 0.86); if (this.sleeves !== this.mat) { wrapSleeve(this.upper[i].geometry, top === 'vest' ? [-1, -1, -1] : shirt, 0); wrapSleeve(this.fore[i].geometry, top === 'vest' ? [-1, -1, -1] : shirt, UP); }
    }
  }
  setEye(eye: THREE.Vector3): void { this.eye.copy(eye); this.curve = null; }
  setClub(id: ClubId): void { this.club.set(id); this.curve = null; }

  private buildCurve() {
    const L = getClub(this.club.clubId).length;
    // Grip end lies on the line from the ball toward the golfer's hands, just below the eyes.
    const toward = new THREE.Vector3(this.eye.x * 0.6 - 0.13, 0.66 + (this.eye.y - 1.5) * 0.6, this.eye.z * 0.57).normalize();
    const headAt = new THREE.Vector3(-0.036, 0.0, 0.036);
    const h0 = headAt.clone().addScaledVector(toward, L);
    const drop = (1.0 - L) * 0.55;
    const pts = KEYS.map((k) => (k.s === 0 ? h0.clone() : new THREE.Vector3(...k.hands).add(new THREE.Vector3(0, -drop * (1 - Math.abs(k.s)), 0))));
    const dirs = KEYS.map((k) => (k.s === 0 ? toward.clone().negate() : new THREE.Vector3(...k.dir).normalize()));
    const faces = KEYS.map((k) => new THREE.Vector3(...k.face).normalize());
    this.curve = { hands: new THREE.CatmullRomCurve3(pts, false, 'centripetal'), dir: new THREE.CatmullRomCurve3(dirs, false, 'centripetal'), face: new THREE.CatmullRomCurve3(faces, false, 'centripetal') };
  }

  /** Club position when looking straight down: a true swing arc around the golfer's shoulders. */
  private overPose(s: number, open: number): { butt: THREE.Vector3; D: THREE.Vector3; F: THREE.Vector3 } {
    const club = getClub(this.club.clubId), L = club.length, lie = lieAngle(club) * DEG;
    const head = new THREE.Vector3(0.018 - faceAt(club.id), 0, 0.042), target = new THREE.Vector3(0, 0, -1);
    const D0 = new THREE.Vector3(Math.cos(lie), -Math.sin(lie), 0);
    const mid0 = head.clone().addScaledVector(D0, 0.09 - L), centre = new THREE.Vector3(-0.66, 1.3, 0);
    const arm = mid0.clone().sub(centre), r = arm.length(); arm.divideScalar(r);
    const th = s * 118 * DEG, hinge = wristHinge(s, open), c = th + hinge;
    const mid = centre.addScaledVector(arm, Math.cos(th) * r).addScaledVector(target, Math.sin(th) * r);
    const D = D0.clone().multiplyScalar(Math.cos(c)).addScaledVector(target, Math.sin(c)).normalize();
    const F = D0.clone().multiplyScalar(-Math.sin(c)).addScaledVector(target, Math.cos(c));
    const lean = handsAhead(s, open);
    if (lean > 0.001) { const sole = mid.clone().addScaledVector(D, L - 0.09); mid.z -= lean; D.copy(sole).sub(mid).normalize(); }
    return { butt: mid.addScaledVector(D, -0.09), D, F };
  }

  /** `down` blends from the down-range view (0) to standing over the ball (1). */
  update(dt: number, aimDeg: number, down: number): void {
    this.time += dt;
    this.anim.update(dt);
    if (!this.curve) this.buildCurve();
    this.rotation.y = -aimDeg * DEG;
    const breathe = this.anim.busy ? 0 : Math.sin(this.time * 1.4) * 0.004;
    const s = Math.max(-1, Math.min(1, this.anim.s + breathe - (this.anim.busy ? 0 : 0.004)));
    let i = 0;
    while (i < KEYS.length - 2 && KEYS[i + 1].s <= s) i++;
    const u = (i + (s - KEYS[i].s) / (KEYS[i + 1].s - KEYS[i].s)) / (KEYS.length - 1);
    const { hands, dir, face } = this.curve!;
    const butt = hands.getPoint(u), D = dir.getPoint(u).normalize(), F = face.getPoint(u);
    if (down > 0.001) {
      const o = this.overPose(s, this.anim.open);
      butt.lerp(o.butt, down); D.lerp(o.D, down).normalize(); F.lerp(o.F, down);
    }
    const y = D.negate(), z = F.negate();
    z.addScaledVector(y, -z.dot(y)).normalize();
    this.club.position.copy(butt);
    this.club.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z));

    const turn = s * 0.5, c = Math.cos(0.75 + turn), sn = Math.sin(0.75 + turn);
    const chest = new THREE.Vector3(this.eye.x - 0.08, this.eye.y - 0.42, this.eye.z + 0.16);
    const across = new THREE.Vector3(-sn * 0.19, 0, -c * 0.19); // toward the lead shoulder
    const fwd = new THREE.Vector3(c, 0, -sn);
    chest.lerp(new THREE.Vector3(-0.7, 1.16, 0), down);
    across.lerp(new THREE.Vector3(0, 0, -0.18), down); fwd.lerp(new THREE.Vector3(1, 0, 0), down);
    [LEAD_WRIST, TRAIL_WRIST].forEach((w, k) => {
      const wrist = w.clone().applyQuaternion(this.club.quaternion).add(butt);
      const sh = chest.clone().addScaledVector(across, k ? -1 : 1);
      // Shoulders turn with the reach (they are out of frame), so hands and forearms never part.
      const stretch = sh.distanceTo(wrist) - (UP + LOW) * 0.96;
      if (stretch > 0) sh.addScaledVector(wrist.clone().sub(sh).normalize(), stretch);
      const fit = Math.min(1, (sh.distanceTo(wrist) * 1.07) / (UP + LOW));
      const elbow = solveJoint(sh, wrist, UP * fit, LOW * fit, new THREE.Vector3(0, -1, 0).addScaledVector(across, k ? -2.5 : 2.5), new THREE.Vector3());
      this.upper[k].scale.y = this.fore[k].scale.y = fit;
      bone(this.upper[k], sh, elbow, fwd); bone(this.fore[k], elbow, wrist, fwd);
    });
  }
}
