import * as THREE from 'three';
import { squares } from '../src/game/world/split';
import { describe, expect, it } from 'vitest';
import { AdaptiveResolution, qualityOf, rate } from '../src/game/quality';

describe('starting graphics level', () => {
  const pc = (g: string, cores = 8, mem = 8) => rate(g, false, cores, mem), phone = (g: string, cores = 8, mem = 8) => rate(g, true, cores, mem);
  it('gives strong computers everything', () => {
    for (const g of ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x2182) Direct3D11)', 'NVIDIA GeForce GTX 980, or similar', 'ANGLE (AMD, AMD Radeon RX 6700 XT Direct3D11)', 'ANGLE (AMD, Radeon RX 580 Series Direct3D11)', 'ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)', 'Apple GPU', 'ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics Direct3D11)']) expect(pc(g), g).toBe('high');
  });
  it('starts ordinary laptops in the middle, however many cores they have', () => {
    for (const g of ['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)', 'ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11)', 'ANGLE (NVIDIA, NVIDIA GeForce MX450 Direct3D11)', 'ANGLE (Intel, Intel(R) UHD Graphics 770 Direct3D11)', '']) expect(pc(g, 16), g).toBe('medium');
  });
  it('starts weak machines on the lightest', () => {
    for (const g of ['ANGLE (Intel, Intel(R) HD Graphics 520 Direct3D11)', 'ANGLE (Intel, Intel(R) UHD Graphics 600 Direct3D11)', 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device), SwiftShader driver)', 'ANGLE (NVIDIA, NVIDIA GeForce GT 610 Direct3D11)', '']) expect(pc(g, 4, 4), g).toBe('low');
  });
  it('sorts phones', () => {
    for (const g of ['Adreno (TM) 740', 'Adreno (TM) 830', 'Apple GPU', 'Mali-G78', 'Mali-G715']) expect(phone(g), g).toBe('medium');
    for (const g of ['Adreno (TM) 610', 'Mali-G57', 'Mali-G52 MC2', 'PowerVR Rogue GE8320']) expect(phone(g), g).toBe('low');
  });
});
describe('ground cut into squares', () => {
  it('keeps every triangle where it was', () => {
    const g = new THREE.PlaneGeometry(300, 200, 30, 20).rotateX(-Math.PI / 2), area = (q: THREE.BufferGeometry) => { const p = q.attributes.position, x = q.index!, v = [0, 1, 2].map(() => new THREE.Vector3()); let sum = 0; for (let i = 0; i < x.count; i += 3) { v.forEach((o, k) => o.fromBufferAttribute(p, x.getX(i + k))); sum += new THREE.Triangle(v[0], v[1], v[2]).getArea(); } return sum; };
    const parts = squares(g.clone(), 60); expect(parts.length).toBeGreaterThan(15); expect(parts.reduce((s, q) => s + q.index!.count, 0)).toBe(g.index!.count); expect(parts.reduce((s, q) => s + area(q), 0)).toBeCloseTo(60000, 0);
    for (const q of parts) { expect(q.boundingSphere!.radius).toBeLessThan(65); expect(Object.keys(q.attributes)).toEqual(Object.keys(g.attributes)); }
  });
});

describe('sharpness while playing', () => {
  /** A device that needs `work` milliseconds a frame at full sharpness, `fixed` of them whatever the size of the picture, on a 60 Hz screen that may be held to 30. */
  const play = (work: number, fixed: number, floor = 0.62, cap = 16.7, seconds = 60) => {
    let changes = 0, gave = 0; const a = new AdaptiveResolution(() => changes++, () => gave++); a.floor = floor; const seen: number[] = [];
    for (let t = 0, i = 0; t < seconds; i++) { const ms = Math.max(cap, fixed + (work - fixed) * a.scale ** 2) + (cap > 20 ? 0 : Math.sin(i * 2.4) * 1.5); a.tick(ms / 1000); t += ms / 1000; seen.push(a.scale); } return { scale: a.scale, changes, gave, lowest: Math.min(...seen) };
  };
  it('leaves a device alone that keeps up', () => expect(play(12, 3)).toMatchObject({ scale: 1, changes: 0, gave: 0 }));
  it('takes two steps at most where that helps, and stays there', () => { const r = play(30, 4); expect(r.scale).toBeLessThan(0.85); expect(r.changes).toBeLessThanOrEqual(3); expect(r.gave).toBe(0); });
  it('gives the sharpness back where it does not help', () => { const cpu = play(27, 25); expect(cpu.scale).toBe(1); expect(cpu.changes).toBeLessThan(5); const saver = play(20, 3, 0.62, 33.3); expect(saver).toMatchObject({ scale: 1, gave: 0 }); });
  it('keeps a level the player chose sharper than one chosen for them', () => expect(play(60, 5, 0.78).lowest).toBeCloseTo(0.78));
  it('says so when nothing is enough', () => expect(play(70, 40).gave).toBe(1));
});
describe('levels on a phone', () => {
  it('are clearly apart, in sharpness and in what grows', () => { const [l, m, h] = (['low', 'medium', 'high'] as const).map((q) => qualityOf(q, true)); for (const [a, b] of [[l, m], [m, h]]) { expect(b.maxPixelRatio / a.maxPixelRatio).toBeGreaterThan(1.3); expect(b.grassBlades).toBeGreaterThan(a.grassBlades * 1.8); expect(b.canopy).toBeGreaterThan(a.canopy * 1.4); } expect(l.post).toBeNull(); expect(h.treeShadow).toBeLessThan(qualityOf('high', false).treeShadow); });
});

describe('after the graphics were lost', () => {
  it('goes one step lighter on a phone or tablet, and never on a computer', async () => {
    const { afterLoss } = await import('../src/game/quality'); expect(afterLoss('high', 'high', true)).toBe('medium'); expect(afterLoss('medium', 'medium', true)).toBe('low'); expect(afterLoss('low', 'low', true)).toBeNull(); expect(afterLoss('high', 'high', false)).toBeNull();
    const kept: Record<string, string> = {}, had = globalThis.localStorage; Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { setItem: (k: string, v: string) => { kept[k] = v; }, getItem: () => null } });
    try { expect(afterLoss('auto', 'medium', true)).toBe('auto'); expect(Object.values(kept)).toEqual(['low']); } finally { Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: had }); }
  });
});
