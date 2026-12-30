import * as THREE from 'three';
import { parText } from '../../../shared/round';
import type { HoleCard } from '../../../shared/layout';
import type { Stand } from '../../../shared/venue';
import type { RosterEntry } from '../../store';
import { box, type Solids } from './Props';
import { canvas } from './textures';

/** The big white scoreboards beside the greens of Magnolia National: names down the side, the strokes on every hole just as the card has them, and the total against par: red under, green over. They show whoever is playing in the room. */
const W = 6.4, H = 3.5, GREEN: [number, number, number] = [0.018, 0.1, 0.05], WHITE: [number, number, number] = [0.8, 0.79, 0.74], ROWS = 8, X0 = 270, CELL = 35, END = X0 + 18 * CELL;
let art: { c: HTMLCanvasElement; g: CanvasRenderingContext2D; map: THREE.CanvasTexture; pars: number[]; first: number; said: string } | null = null;
const font = (w: number, s: number) => `${w} ${s}px "Barlow Condensed", "Arial Narrow", sans-serif`;

export interface Row { name: string; /** Strokes, null where nobody has finished yet. */ holes: (number | null)[]; played: number; toPar: number }
/** Everybody with a round, best against par first and the one further round ahead when level. */
export function standings(list: Pick<RosterEntry, 'name' | 'round'>[], pars: number[], first: number): Row[] {
  return list.filter((r) => r.round).map((r) => { const holes = pars.map((_, i) => r.round!.scores[first + i] ?? null), done = holes.flatMap((v, i) => (v === null ? [] : [v - pars[i]])); return { name: r.name, holes, played: done.length, toPar: done.reduce((t, v) => t + v, 0) }; }).sort((a, b) => a.toPar - b.toPar || b.played - a.played);
}
function draw(list: RosterEntry[]): void {
  const { g, map, pars, first } = art!, INK = '#16211b', LINE = '#1d5a37', top = 150, tall = 42; g.fillStyle = '#f8f6ee'; g.fillRect(0, 0, 1024, 560); g.textAlign = 'center'; g.fillStyle = '#0d4a2c'; g.font = font(700, 62); g.fillText('LEADERS', 512, 62, 900);
  const line = (x: number, y: number, w: number, h: number) => { g.fillStyle = LINE; g.fillRect(x, y, w, h); }, mid = (i: number) => X0 + (i + 0.5) * CELL, row = (k: number) => top + k * tall, text = (s: string, x: number, y: number, ink: string, size = 33) => { g.fillStyle = ink; g.font = font(700, size); g.fillText(s, x, y, CELL - 4); };
  const RED = '#c41e22', OVER = '#12713f', sum = (END + 1010) / 2, total = (s: string, y: number, ink: string, size: number) => { g.fillStyle = ink; g.font = font(700, size); g.fillText(s, sum, y, 1004 - END); };
  g.textAlign = 'left'; g.fillStyle = INK; g.font = font(700, 31); g.fillText('HOLE', 26, 102); g.fillText('PAR', 26, 140); g.textAlign = 'center'; pars.forEach((p, i) => { text(String(i + 1), mid(i), 102, INK, 29); text(String(p), mid(i), 140, INK, 29); }); total('TOTAL', 102, INK, 30); total(String(pars.reduce((t, p) => t + p, 0)), 140, INK, 29);
  standings(list, pars, first).slice(0, ROWS).forEach((r, k) => {
    const y = row(k) + 33; g.textAlign = 'left'; g.fillStyle = INK; g.font = font(700, 33); g.fillText(r.name.toUpperCase(), 26, y, X0 - 40); g.textAlign = 'center';
    r.holes.forEach((v, i) => { if (v !== null) text(String(v), mid(i), y, v < pars[i] ? RED : v > pars[i] ? OVER : INK, 33); }); if (r.played) total(parText(r.toPar), y, r.toPar < 0 ? RED : r.toPar > 0 ? OVER : INK, 36);
  });
  for (let k = 0; k <= ROWS; k++) line(14, row(k), 996, k ? 2 : 4); line(14, 72, 996, 4); line(14, 110, 996, 2); for (let i = 0; i <= 18; i++) line(X0 + i * CELL, 72, i % 9 === 0 ? 4 : 2, row(ROWS) - 72); line(1006, 72, 4, row(ROWS) - 72); line(14, 72, 4, row(ROWS) - 72); map.needsUpdate = true;
}
/** Hangs up the names and figures, only when one of them has changed. */
export function postScores(list: RosterEntry[]): void { if (!art) return; const said = JSON.stringify(list.map((r) => [r.name, r.round?.scores])); if (said === art.said) return; art.said = said; draw(list); }

export function scoreBoards(group: THREE.Group, s: Solids, at: Stand[], card: HoleCard[], first: number, ground: (x: number, z: number) => number): void {
  if (!at.length) return; const [c, g] = canvas(1024, 560), map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; art = { c, g, map, pars: card.map((h) => h.par), first, said: '' }; draw([]);
  const face = new THREE.MeshStandardMaterial({ map, roughness: 0.62, envMapIntensity: 0.6 });
  for (const p of at) {
    const y = ground(p.x, p.z), ry = (-p.yaw * Math.PI) / 180, on = (side: number, f = 0): [number, number] => [p.x + Math.cos(ry) * side + Math.sin(ry) * f, p.z - Math.sin(ry) * side + Math.cos(ry) * f], mid = y + 1.15 + H / 2;
    for (const k of [-W / 2 + 0.35, 0, W / 2 - 0.35]) { const [x, z] = on(k, -0.12); s.add(box(0.16, H + 1.9, 0.16), GREEN, x, y + (H + 1.9) / 2 - 0.6, z, 0, ry); }
    s.add(box(W, H, 0.1), WHITE, p.x, mid, p.z, 0, ry); for (const e of [-1, 1]) { s.add(box(W + 0.24, 0.13, 0.2), GREEN, p.x, mid + (e * H) / 2, p.z, 0, ry); const [x, z] = on((e * W) / 2 + e * 0.055); s.add(box(0.13, H, 0.2), GREEN, x, mid, z, 0, ry); }
    for (const k of [-1, 0, 1]) { const [x, z] = on(k * 1.9, 0.34); s.add(new THREE.IcosahedronGeometry(0.5, 1).scale(2.1, 0.75, 0.7), [0.03, 0.085, 0.022], x, y + 0.2, z, 0, ry); }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.12, H - 0.12), face), [x, z] = on(0, 0.056); m.position.set(x, mid, z); m.rotation.y = ry; group.add(m);
  }
}
