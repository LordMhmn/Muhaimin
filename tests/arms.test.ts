import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { Avatar } from '../src/game/Avatar';
import { starter } from '../shared/wardrobe';
import { CLUBS } from '../shared/clubs';

beforeAll(() => { const pen: unknown = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 80 }) : () => undefined), set: () => true }); (globalThis as Record<string, unknown>).document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) }; });

type Inside = { upper: THREE.Object3D[]; fore: THREE.Object3D[]; club: THREE.Object3D; pose(s: number, w: number): void };
const UP = new THREE.Vector3(0, 1, 0), axis = (o: THREE.Object3D) => UP.clone().applyQuaternion(o.quaternion);
/** 180 is a straight arm; 0 is the lead arm, 1 the trail arm. */
const elbow = (a: Inside, i: number) => 180 - axis(a.upper[i]).angleTo(axis(a.fore[i])) * 57.3;

describe('the arms in a swing', () => {
  for (const figure of ['male', 'female'] as const) for (const club of CLUBS) it(`${figure}, ${club.id}`, () => {
    const a = new Avatar({ id: 'x', name: 'x', club: club.id, hand: 'right', aim: 0, connected: true, outfit: starter(figure) } as never, false) as unknown as Inside;
    const at = (s: number, w: number) => { a.pose(s, w); return { lead: elbow(a, 0), trail: elbow(a, 1) }; };
    const putt = club.kind === 'putter', set = at(0, 0); /* a putter goes back a quarter as far as the rest, with the elbows a little bent */ expect(set.lead, 'lead at address').toBeGreaterThan(163); expect(set.trail, 'trail at address').toBeGreaterThan(160);
    for (let s = putt ? -0.24 : -0.95; s < 0; s += putt ? 0.02 : 0.05) expect(at(s, 0).lead, `lead at ${s.toFixed(2)}`).toBeGreaterThan(putt ? 126 : 155);
    expect(at(0, 1).lead, 'lead at impact').toBeGreaterThan(158); for (const s of putt ? [0.1, 0.2] : [0.2, 0.3]) { const p = at(s, 0); expect(p.lead, `lead at ${s}`).toBeGreaterThan(putt ? 145 : 150); expect(p.trail).toBeGreaterThan(160); }
    // The head of the club never digs in (bar the turf it takes through the ball), and neither it nor the hands jump from one moment to the next.
    const head = (s: number, w: number) => { a.pose(s, w); return [new THREE.Vector3(0, -club.length, 0).applyQuaternion(a.club.quaternion).add(a.club.position), a.club.position.clone()]; }; let low = 1, jump = 0;
    for (const w of [0, 1]) { let was: THREE.Vector3[] | null = null; for (let s = w ? -0.9 : -1; s <= (w ? 0.05 : 1); s += 0.005) { const now = head(s, w); low = Math.min(low, now[0].y + (w && Math.abs(s) < 0.15 ? 0.06 : 0)); if (was) jump = Math.max(jump, now[1].distanceTo(was[1])); was = now; } }
    expect(low, 'club head').toBeGreaterThan(-0.01); expect(jump, 'hands').toBeLessThan(0.03);
  });
});
describe('riding in a cart', () => {
  for (const figure of ['male', 'female'] as const) for (const hand of ['right', 'left'] as const) it(`${figure}, ${hand}-handed: both arms end at the hands, however far the wheel is turned`, () => {
    const a = new Avatar({ id: 'x', name: 'x', club: '7I', hand, aim: 0, connected: true, outfit: starter(figure) } as never, false) as unknown as Inside & { palms: THREE.Object3D[]; poseSit(s: number | null): void; b: { fore: number } };
    for (const steer of [null, -1, -0.6, -0.2, 0, 0.3, 0.7, 1]) { a.poseSit(steer); for (const i of [0, 1]) {
      const f = a.fore[i], end = [1, -1].map((s) => axis(f).multiplyScalar(s * a.b.fore).add(f.position)), gap = Math.min(...end.map((e) => e.distanceTo(a.palms[i].position)), f.position.distanceTo(a.palms[i].position)); expect(gap, `steer ${steer}, arm ${i}`).toBeLessThan(0.015); } }
  });
});
