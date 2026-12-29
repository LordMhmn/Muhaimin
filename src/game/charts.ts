/**
 * The plans of the land printed in the yardage book, worked out point by point from the very shapes the ball plays on. That is close to
 * a second's work for each on a phone, so it is done ahead of time in slices of a few milliseconds. A page opened before its plan is
 * ready gets a rough one at once, and the finished one as soon as there is one.
 */
import { SEA, courseOf, type SiteId } from '../../shared/course';
import type { Course } from '../../shared/layout';

/** What the land is, as ink colours. The first is an outline. */
const INKS: [number, number, number][] = [[88, 86, 62], [226, 220, 185], [201, 208, 165], [157, 186, 134], [174, 194, 136], [217, 199, 149], [169, 192, 196]];
const ROUGH = 1, FAIRWAY = 2, GREEN = 3, TEE = 4, SAND = 5, WATER = 6;
/** Beyond the coast. That is slow to work out, and away from the waterline it is the same for metres around, so there it is asked once for every 8 m square. */
const atSea = (c: Course, x: number, d: number, shore: number, seen: Map<number, boolean>): boolean => {
  if (!c.plan.site) return x < -200; if (Math.abs(shore) < 12) return c.capeSdf(x, d) > 0;
  const key = (Math.floor(x / 8) + 2048) * 4096 + Math.floor(d / 8) + 2048; let v = seen.get(key); if (v === undefined) seen.set(key, v = c.capeSdf(x, d) > 0); return v;
};
function kindAt(c: Course, x: number, d: number, seen: Map<number, boolean>): number {
  const shore = c.shoreAt(x, d); if (shore < 6 || atSea(c, x, d, shore, seen)) { const h = c.groundHeight(x, -d); if (h < SEA) return WATER; if (h < SEA + 1.5 && shore < 6) return SAND; }
  const w = c.poolAt(x, d); if (w && w.sdf < 0.3) return WATER; if (c.bunkerSdf(x, d) < 0) return SAND; if (c.greenSdf(x, d) < 0) return GREEN; if (c.teeSdf(x, d) < 0) return TEE; return c.fairwaySdf(x, d) < 0 ? FAIRWAY : ROUGH;
}

/** `w` by `h` in page units, and where on the ground a point of it is. `k`: page units in a metre. */
export interface Plan { key: string; site: SiteId; w: number; h: number; k: number; at(px: number, py: number): [number, number] }
/** Drawn at twice the size of the page, so it stays crisp when the player looks closer. */
const FINE = 2, KEPT = 12, SHEETS = 3;
const done = new Map<string, Uint8Array>(), sheets = new Map<string, HTMLCanvasElement>(), rough = new Map<string, HTMLCanvasElement>();
let queue: Plan[] = [], job: { plan: Plan; steps: Generator<undefined, Uint8Array> } | null = null;

/** Big empty squares are settled by their corners and middle; only the edges of things are looked at point by point. */
function* survey(p: Plan, fine: number): Generator<undefined, Uint8Array> {
  const land = courseOf(p.site), w = Math.round(p.w * fine), h = Math.round(p.h * fine), kinds = new Uint8Array(w * h), seen = new Map<number, boolean>();
  const look = (i: number, j: number): number => { const o = j * w + i; if (kinds[o]) return kinds[o]; const [x, d] = p.at((i + 0.5) / fine, (j + 0.5) / fine); return (kinds[o] = kindAt(land, x, d, seen)); };
  const fill = (x: number, y: number, s: number): void => {
    const X = Math.min(w - 1, x + s), Y = Math.min(h - 1, y + s), a = look(x, y);
    if (s === 1) return; const m = s >> 1;
    if (look(X, y) === a && look(x, Y) === a && look(X, Y) === a && look(Math.min(w - 1, x + m), Math.min(h - 1, y + m)) === a) { for (let j = y; j < Math.min(h, y + s); j++) kinds.fill(a, j * w + x, j * w + Math.min(w, x + s)); return; }
    for (const [u, v] of [[0, 0], [m, 0], [0, m], [m, m]]) if (x + u < w && y + v < h) fill(x + u, y + v, m);
  };
  // No square wider than about three metres is taken on trust: a stream is hardly more.
  let big = 1; while (big < 16 && (big * 2) / (p.k * fine) < 3) big *= 2;
  for (let y = 0; y < h; y += big) for (let x = 0; x < w; x += big) { if (x + y) yield; fill(x, y, big); } // one square a step: along a coast even that is a few milliseconds on a phone
  return kinds;
}
function paint(kinds: Uint8Array, w: number, h: number, line: number): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!, img = g.createImageData(w, h), px = new Uint32Array(img.data.buffer), ink = INKS.map(([r, gr, b]) => (255 << 24) | (b << 16) | (gr << 8) | r);
  for (let j = 0, o = 0; j < h; j++) for (let i = 0; i < w; i++, o++) { const k = kinds[o]; px[o] = ink[(i >= line && kinds[o - line] !== k) || (j >= line && kinds[o - line * w] !== k) ? 0 : k]; }
  g.putImageData(img, 0, 0); return c;
}
const keep = <T>(m: Map<string, T>, key: string, v: T, most: number): T => { m.delete(key); m.set(key, v); while (m.size > most) m.delete(m.keys().next().value!); return v; };

/** The plan as it can be shown now. One that is not finished goes to the head of the queue. */
export function chart(p: Plan): HTMLCanvasElement {
  const had = sheets.get(p.key); if (had) return keep(sheets, p.key, had, SHEETS); const k = done.get(p.key); if (k) return keep(sheets, p.key, paint(k, Math.round(p.w * FINE), Math.round(p.h * FINE), FINE), SHEETS);
  if (job?.plan.key !== p.key) { if (job) queue.unshift(job.plan); job = null; queue = [p, ...queue.filter((o) => o.key !== p.key)]; }
  const draft = rough.get(p.key); if (draft) return draft; const g = survey(p, 0.2); let r = g.next(); while (!r.done) r = g.next(); return keep(rough, p.key, paint(r.value, Math.round(p.w * 0.2), Math.round(p.h * 0.2), 9e9), 4);
}
/** These will be wanted, the soonest first. Whatever was still waiting is forgotten. */
export function prepare(plans: Plan[]): void { queue = plans.filter((p) => !done.has(p.key) && job?.plan.key !== p.key); }
/** Works on whatever is waiting for up to `ms`. Returns the key of a plan that was finished. */
export function work(ms: number): string | null {
  const until = performance.now() + ms; if (!job) { const plan = queue.shift(); if (!plan) return null; job = { plan, steps: survey(plan, FINE) }; }
  while (performance.now() < until) { const r = job.steps.next(); if (r.done) { const { key } = job.plan; keep(done, key, r.value, KEPT); rough.delete(key); job = null; return key; } }
  return null;
}
export const waiting = (): boolean => !!job || queue.length > 0;
export const ready = (p: Plan): boolean => done.has(p.key) || sheets.has(p.key);
