import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { Avatar, strideLength } from '../src/game/Avatar';
import { starter } from '../shared/wardrobe';
import { GRAVITY, JUMP_SPEED, RUN_SPEED, WALK_SPEED } from '../shared/walk';

// Name tags are drawn on a canvas, which does not exist here.
beforeAll(() => { const pen: unknown = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 80 }) : () => undefined), set: () => true }); (globalThis as Record<string, unknown>).document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) }; });

type Inside = { shoe: THREE.Object3D[]; pelvis: THREE.Object3D; head: THREE.Object3D; palms: THREE.Object3D[]; thigh: THREE.Object3D[] };
const cam = new THREE.PerspectiveCamera(), DT = 1 / 60;
const golfer = (figure: 'male' | 'female') => { const a = new Avatar({ id: 'x', name: 'x', club: '7I', hand: 'right', aim: 0, connected: true, outfit: starter(figure) } as never, false); return { a, in: a as unknown as Inside, g: { speed: 0, stride: 0, lift: 0 } }; };
/** The lowest point of a shoe, taking its toe and heel at ground level. */
const sole = (s: THREE.Object3D) => Math.min(...[-0.055, 0.16].map((x) => new THREE.Vector3(x, -0.092, 0).applyQuaternion(s.quaternion).add(s.position).y));

describe('walking, running and jumping', () => {
  for (const figure of ['male', 'female'] as const) for (const [name, speed] of [['strolls', 1.4], ['walks', WALK_SPEED], ['runs', RUN_SPEED]] as const) it(`${figure} ${name}: planted feet stay put, nothing sinks into the ground, and nothing jerks`, () => {
    const w = golfer(figure); w.g.speed = speed; let at = 0, slid = 0, planted = 0, low = 1, jerk = 0, bothUp = 0; const old: (THREE.Vector3 | null)[] = [null, null], hip: number[] = [], before: THREE.Vector3[] = [];
    for (let k = 0; k < 240; k++) {
      w.g.stride += (speed * DT * Math.PI) / (2 * strideLength(speed)); at += speed * DT; w.a.setGait(w.g, Math.PI / 2); w.a.update(DT, cam); if (k < 30) continue; let up = 0;
      w.in.shoe.forEach((s, i) => {
        const y = sole(s), flat = Math.abs(new THREE.Vector3(1, 0, 0).applyQuaternion(s.quaternion).y) < 0.03 && y < 0.004, here = s.position.clone().setX(s.position.x + at); low = Math.min(low, y); if (y > 0.012) up++;
        if (flat && old[i]) { slid = Math.max(slid, Math.abs(here.x - old[i]!.x)); planted++; } old[i] = flat ? here : null;
      });
      const parts = [...w.in.shoe, ...w.in.palms, w.in.head].map((o) => o.position.clone()); if (before.length) parts.forEach((p, i) => { jerk = Math.max(jerk, p.distanceTo(before[i]) / DT); }); before.splice(0, 9, ...parts); hip.push(w.in.pelvis.position.y); if (up === 2) bothUp++;
    }
    expect(planted).toBeGreaterThan(20); expect(slid, 'slide per frame').toBeLessThan(0.006); expect(low, 'under the ground').toBeGreaterThan(-0.012); expect(jerk, 'fastest part').toBeLessThan(speed * 3.4 + 1.5);
    const bounce = Math.max(...hip) - Math.min(...hip); expect(bounce).toBeGreaterThan(0.02); expect(bounce).toBeLessThan(0.13);
    if (speed === RUN_SPEED) expect(bothUp, 'both feet leave the ground').toBeGreaterThan(20); else expect(bothUp).toBe(0);
  });

  it('a jump draws the knees up, reaches for the ground and gives on landing, then stands straight again', () => {
    for (const figure of ['male', 'female'] as const) {
      const w = golfer(figure), step = (lift: number) => { w.g.lift = lift; w.a.setGait(w.g, 0); w.a.update(DT, cam); return { hip: w.in.pelvis.position.y, foot: Math.max(...w.in.shoe.map((s) => s.position.y)) }; }; let still = step(0); for (let k = 0; k < 30; k++) still = step(0);
      const air: ReturnType<typeof step>[] = []; for (let t = DT; JUMP_SPEED * t - (GRAVITY / 2) * t * t > 0; t += DT) air.push(step(JUMP_SPEED * t - (GRAVITY / 2) * t * t));
      const mid = air[Math.floor(air.length / 2)], end = air[air.length - 1]; expect(mid.foot).toBeGreaterThan(still.foot + 0.12); expect(end.foot).toBeLessThan(mid.foot - 0.05);
      const after = Array.from({ length: 60 }, () => step(0)); expect(Math.min(...after.map((s) => s.hip))).toBeLessThan(still.hip - 0.07); expect(after[59].hip).toBeCloseTo(still.hip, 2); expect(after[12].foot).toBeCloseTo(still.foot, 1);
    }
  });
});
