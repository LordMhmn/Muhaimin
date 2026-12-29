import { far, inYards, riseText } from '../units';
import { CLUBS, getClub, type ClubId } from '../../shared/clubs';
import { clamp } from '../../shared/math';
import { houseAt } from '../../shared/houses';
import { CARDS, SEA, SITES, cardOf, courseOf, onHole, pinOf, placeOn, type Route, type SiteId } from '../../shared/course';
import type { Course } from '../../shared/layout';
import { RANGE, type VenueId } from '../../shared/venue';
import { BUNKERS, PALMS, POND, TARGETS, bunkerSdf, fairwayHalfWidth, greenSdf, groundNormal, type Ellipse } from '../../shared/range';
import { carried, type Kit } from '../../shared/gear';
import { distanceOf } from '../../shared/swing';
import { greenYardage, type GreenYardage } from '../../shared/yardage';

export const PAGE_W = 1024, PAGE_H = 1420;
export interface OwnDistance { average: number; shots: number }
/** `from` is where the distances are measured from: the ball, or the player's feet. */
export interface BookData { venue: VenueId; /** Which course, where there is one. */ site: SiteId; /** The hole being played, numbered through both courses. */ hole: number | null; from: { x: number; z: number }; atBall: boolean; own: Partial<Record<ClubId, OwnDistance>>; /** The spot tapped on a map. */ mark?: Spot | null; /** Whose clubs they are. */ kit?: Kit; /** How wet the ground is. */ wet?: number }
type Spot = { x: number; z: number };
/** A map on the page, so a tap on the paper can be turned into a place on the ground. */
export interface PageMap { x: number; y: number; w: number; h: number; /** Page pixels in a metre. */ k: number; at(px: number, py: number): Spot; /** Where its distances start, and the flag it is about. */ from: Spot; tee: boolean; pin: Spot | null }
let maps: PageMap[] = [];
export const pageCount = (v: VenueId) => (v === 'course' ? 19 : TARGETS.length) + 2;
/** The page a hole is on: each nine has a plan of its own in front of its holes. */
export const holePage = (hole: number) => (hole % 18) + 1 + Math.floor((hole % 18) / 9);

type G = CanvasRenderingContext2D;
const INK = '#23231d', FAINT = '#7a7460', RED = '#8d2f24', PENCIL = '#4b4a55', SAND = '#d9c795', WATER = '#a9c0c4', LAWN = '#c9d0a5', GREEN = '#9dba86', PAPER = '#efe6cd';
const SANS = (px: number, w = 600) => `${w} ${px}px Barlow, sans-serif`, SERIF = (px: number) => `400 ${px}px Marcellus, Georgia, serif`, HAND = (px: number) => `600 ${px}px Caveat, cursive`;
const FLAG_NAME: Record<string, string> = { '#f2b632': 'Gold', '#f4f1e6': 'White', '#e4573d': 'Red', '#3f7fd0': 'Blue' };
export const flagName = (color: string) => FLAG_NAME[color] ?? 'Flag';
const m = (v: number) => String(Math.round(far(v))), unit = () => (inYards() ? 'yards' : 'metres');

/** Pages: 0 is the whole range, then one for each green, then the player's own club distances. */
export function drawPage(g: G, page: number, data: BookData): PageMap[] {
  maps = []; g.save();
  g.fillStyle = PAPER; g.fillRect(0, 0, PAGE_W, PAGE_H);
  // Paper tooth and slight ageing at the edges.
  for (let i = 0; i < 1400; i++) { g.fillStyle = i % 2 ? 'rgba(120,96,50,.045)' : 'rgba(255,255,255,.09)'; g.fillRect((i * 7919) % PAGE_W, (i * 104729) % PAGE_H, 3, 2); }
  const v = g.createRadialGradient(512, 700, 420, 512, 700, 960); v.addColorStop(0, 'rgba(150,120,60,0)'); v.addColorStop(1, 'rgba(150,120,60,.2)'); g.fillStyle = v; g.fillRect(0, 0, PAGE_W, PAGE_H);
  g.fillStyle = 'rgba(40,32,20,.75)';
  for (let i = 0; i < 12; i++) { g.beginPath(); g.arc(70 + i * 80.4, 34, 12, 0, 7); g.fill(); }
  const PAGE_COUNT = pageCount(data.venue);
  if (page === PAGE_COUNT - 1) clubs(g, data); else if (data.venue === 'course') { const back = page > 9 ? 1 : 0, at = page - back * 10; if (at === 0) nine(g, data, SITES[data.site].nines[back]); else hole(g, data.site * 18 + back * 9 + at - 1, data); } else if (page === 0) overview(g, data); else green(g, TARGETS[page - 1].distance, data);
  g.textAlign = 'right'; g.fillStyle = FAINT; g.font = SANS(24, 500); g.fillText(`${page + 1} / ${PAGE_COUNT}`, PAGE_W - 44, PAGE_H - 34);
  g.restore(); return maps;
}

/** The tapped spot in red pencil: how far it is, and what that leaves. */
function drawMark(g: G, data: BookData, to: (x: number, d: number) => [number, number], from: Spot | null, pin: Spot | null): void {
  const p = data.mark; if (!p) return; const [x, y] = to(p.x, -p.z), ink = '#b3261e';
  const leg = (o: Spot, dash: number[]) => {
    const [ox, oy] = to(o.x, -o.z), l = Math.hypot(ox - x, oy - y); if (l < 26) return;
    g.setLineDash(dash); g.lineCap = 'round'; g.strokeStyle = PAPER; g.lineWidth = 9; g.beginPath(); g.moveTo(ox, oy); g.lineTo(x, y); g.stroke(); g.strokeStyle = ink; g.lineWidth = 4.5; g.stroke(); g.setLineDash([]); g.lineCap = 'butt';
    if (l < 90) return; const s = m(Math.hypot(o.x - p.x, o.z - p.z)), mx = (ox + x) / 2, my = (oy + y) / 2; g.font = SANS(34, 700); const tw = g.measureText(s).width + 18;
    g.fillStyle = PAPER; g.beginPath(); g.roundRect(mx - tw / 2, my - 21, tw, 42, 8); g.fill(); g.strokeStyle = ink; g.lineWidth = 2; g.stroke(); text(g, s, mx, my + 12, SANS(34, 700), ink, 'center');
  };
  if (from) leg(from, []); if (pin && Math.hypot(pin.x - p.x, pin.z - p.z) > 1) leg(pin, [2, 11]);
  g.lineWidth = 9; g.strokeStyle = PAPER; g.beginPath(); g.arc(x, y, 15, 0, 7); g.stroke(); g.lineWidth = 5; g.strokeStyle = ink; g.stroke(); g.fillStyle = ink; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill();
}

function text(g: G, s: string, x: number, y: number, font: string, color = INK, align: CanvasTextAlign = 'left'): void {
  g.font = font; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillText(s, x, y);
}

/** Exact outline of a wobbled ellipse: the same shape the ball physics uses. */
function outline(g: G, e: Ellipse & { line?: number[] }, wobble: number, to: (x: number, d: number) => [number, number]): void {
  if (e.line) { g.beginPath(); for (let i = 0; i < e.line.length; i += 2) g.lineTo(...to(e.line[i], e.line[i + 1])); g.closePath(); return; }
  const c = Math.cos(e.rot), s = Math.sin(e.rot);
  g.beginPath();
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2, w = 1 + wobble * (Math.sin(a * 2 + e.x) * 0.6 + Math.sin(a * 3 + e.d) * 0.55);
    const px = Math.cos(a) * w * e.rx, pd = Math.sin(a) * w * e.rd;
    g.lineTo(...to(e.x + px * c - pd * s, e.d + px * s + pd * c));
  }
  g.closePath();
}

/** Plan of the range from the tee (bottom) up to `far` metres. */
function plan(g: G, box: [number, number, number, number], far: number, mid: number, data: BookData, only: number | null): void {
  const [x0, y0, w, h] = box, k = h / (far + 14), cx = x0 + w / 2;
  const to = (x: number, d: number): [number, number] => [cx + (x - mid) * k, y0 + h - (d + 7) * k];
  const shape = (e: Ellipse, wob: number, fill: string) => { outline(g, e, wob, to); g.fillStyle = fill; g.fill(); g.lineWidth = 2.5; g.strokeStyle = INK; g.stroke(); };
  g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip();
  g.fillStyle = '#e2dcb9'; g.fillRect(x0, y0, w, h);
  g.beginPath();
  for (let d = 0; d <= Math.min(320, far + 20); d += 4) g.lineTo(...to(-fairwayHalfWidth(d), d));
  for (let d = Math.min(320, far + 20); d >= 0; d -= 4) g.lineTo(...to(fairwayHalfWidth(d), d));
  g.closePath(); g.fillStyle = LAWN; g.fill(); g.lineWidth = 2; g.strokeStyle = 'rgba(70,80,40,.6)'; g.stroke();
  shape(POND, 0.2, WATER);
  for (const b of BUNKERS) shape(b, 0.24, SAND);
  for (const t of TARGETS) { shape(t, 0.1, GREEN); }
  g.strokeStyle = 'rgba(60,82,44,.75)'; g.lineWidth = 1.8;
  for (const p of PALMS) {
    if (-p.z < -4 || -p.z > far + 12) continue;
    const [px, py] = to(p.x, -p.z), r = clamp(k * 2.1, 5, 13);
    g.beginPath(); for (let i = 0; i < 6; i++) { const a = p.spin + (i * Math.PI) / 3; g.moveTo(px, py); g.lineTo(px + Math.cos(a) * r, py + Math.sin(a) * r); } g.stroke();
  }
  const [bx, by] = to(data.from.x, -data.from.z);
  // Distance arcs from where the player is.
  const every = far > 170 ? 50 : far > 70 ? 25 : 10;
  g.setLineDash([3, 9]); g.strokeStyle = 'rgba(35,35,29,.55)'; g.lineWidth = 2;
  for (let r = every; r <= far; r += every) { g.beginPath(); g.arc(bx, by, r * k, -Math.PI * 0.82, -Math.PI * 0.18); g.stroke(); }
  g.setLineDash([]);
  for (let r = every; r <= far - 4; r += every) { const a = -Math.PI / 2 - Math.min(0.42, (w * 0.4) / (r * k)); text(g, m(r), bx + Math.cos(a) * r * k, by + Math.sin(a) * r * k - 5, SANS(21), FAINT, 'center'); }
  for (const t of TARGETS) {
    if (only !== null && t.distance !== only) continue;
    const [tx, ty] = to(t.x, t.d);
    g.setLineDash([10, 9]); g.strokeStyle = only ? RED : 'rgba(35,35,29,.4)'; g.lineWidth = only ? 3 : 1.6; g.beginPath(); g.moveTo(bx, by); g.lineTo(tx, ty); g.stroke(); g.setLineDash([]);
    g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx, ty - 32); g.stroke();
    g.fillStyle = t.color; g.beginPath(); g.moveTo(tx, ty - 34); g.lineTo(tx + 24, ty - 25); g.lineTo(tx, ty - 15); g.closePath(); g.fill(); g.lineWidth = 1.6; g.stroke();
  }
  const aim = only === null ? null : TARGETS.find((t) => t.distance === only)!, pin = aim && { x: aim.x, z: -aim.d };
  maps.push({ x: x0, y: y0, w, h, k, at: (px, py) => ({ x: mid + (px - cx) / k, z: -((y0 + h - py) / k - 7) }), from: data.from, tee: false, pin }); drawMark(g, data, to, data.from, pin);
  g.fillStyle = INK; g.fillRect(bx - 11, by - 7, 22, 14); g.strokeStyle = PAPER; g.lineWidth = 2.5; g.beginPath(); g.moveTo(bx - 5, by - 4); g.lineTo(bx + 5, by + 4); g.moveTo(bx + 5, by - 4); g.lineTo(bx - 5, by + 4); g.stroke();
  g.restore();
  g.strokeStyle = 'rgba(35,35,29,.7)'; g.lineWidth = 2; g.strokeRect(x0, y0, w, h);
}

function footer(g: G, big: string, title: string, sub: string): void {
  g.fillStyle = INK; g.fillRect(44, PAGE_H - 176, PAGE_W - 88, 3);
  const font = '600 124px "Barlow Condensed", sans-serif';
  g.font = font; const w = g.measureText(big).width;
  text(g, big, 48, PAGE_H - 62, font);
  text(g, title, 48 + w + 30, PAGE_H - 114, SANS(42, 600)); text(g, sub, 48 + w + 30, PAGE_H - 64, SANS(33, 500), RED);
}

function overview(g: G, data: BookData): void {
  plan(g, [44, 86, 520, 1130], 318, 0, data, null);
  text(g, 'Flags', 604, 142, SERIF(58));
  text(g, 'To the flag from', 604, 184, SANS(27, 500), FAINT); text(g, data.atBall ? `your ball, in ${unit()}` : `here, in ${unit()}`, 604, 217, SANS(27, 500), FAINT);
  let y = 296;
  for (const t of TARGETS) {
    const q = greenYardage(RANGE, t, data.from, { kit: data.kit });
    g.fillStyle = t.color; g.strokeStyle = INK; g.lineWidth = 2.5; g.beginPath(); g.moveTo(610, y - 40); g.lineTo(650, y - 25); g.lineTo(610, y - 10); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(610, y - 42); g.lineTo(610, y + 8); g.stroke();
    text(g, m(q.flag), 676, y, SANS(54, 600)); text(g, `plays ${m(q.plays)}`, 802, y, SANS(31, 500), RED);
    y += 92;
  }
  text(g, 'Turn over for each', 604, y + 40, HAND(46), PENCIL); text(g, 'green, clubs at back', 604, y + 86, HAND(46), PENCIL);
  footer(g, 'C', 'CONCEDE  ·  Driving range', 'Ten bays  ·  seven greens');
}

const LAND = {
  range: { sands: BUNKERS as Ellipse[], greenSdf, sandSdf: bunkerSdf, normal: groundNormal, wobble: 0.1, green: (t: Ellipse) => t },
};
const landOf = (site: SiteId): typeof LAND.range => { const c = courseOf(site); return { sands: c.SANDS as Ellipse[], greenSdf: c.greenSdf, sandSdf: c.bunkerSdf, normal: c.groundNormal, wobble: 0.09, green: (t: Ellipse) => c.GREENS[c.PINS.indexOf(t as (typeof c.PINS)[number])] }; };
/** Bird's-eye view of the green with the way the ground falls. */
function greenDetail(g: G, box: [number, number, number, number], q: GreenYardage, data: BookData, from: Spot, tee: boolean, land: typeof LAND.range = LAND.range): void {
  const t = q.target, [x0, y0, w, h] = box, span = Math.max(t.rx, t.rd) * 1.22, k = Math.min(w - 90, h - 90) / 2 / span;
  const cx = x0 + (w - 34) / 2, cy = y0 + 38 + (h - 74) / 2, to = (x: number, d: number): [number, number] => [cx + (x - t.x) * k, cy - (d - t.d) * k];
  g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip();
  g.fillStyle = '#f5eeda'; g.fillRect(x0, y0, w, h);
  for (const b of land.sands) { outline(g, b, 0.24, to); g.fillStyle = SAND; g.fill(); g.strokeStyle = INK; g.lineWidth = 2; g.stroke(); }
  outline(g, land.green(t), land.wobble, to); g.fillStyle = GREEN; g.fill(); g.lineWidth = 4; g.strokeStyle = INK; g.stroke();
  const step = (span * 2) / 8.5;
  for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) {
    const x = t.x + i * step, d = t.d + j * step;
    if (land.greenSdf(x, d) > -step * 0.35 || land.sandSdf(x, d) < 0 || Math.hypot(i, j) < 0.6) continue;
    const n = land.normal(x, -d), slope = Math.hypot(n.x, n.z) / n.y; if (slope < 0.004) continue;
    const l = clamp(12 + slope * 260, 13, 27), ux = n.x / Math.hypot(n.x, n.z), uy = n.z / Math.hypot(n.x, n.z), [px, py] = to(x, d);
    arrow(g, px - (ux * l) / 2, py - (uy * l) / 2, ux, uy, l, slopeColor(slope));
  }
  const [fx, fy] = to(t.x, t.d); g.fillStyle = RED; g.beginPath(); g.arc(fx, fy, 8, 0, 7); g.fill(); g.strokeStyle = PAPER; g.lineWidth = 2; g.stroke();
  const pin = { x: t.x, z: -t.d }; maps.push({ x: x0, y: y0, w, h, k, at: (px, py) => ({ x: t.x + (px - cx) / k, z: -(t.d - (py - cy) / k) }), from, tee, pin }); drawMark(g, data, to, null, pin);
  g.restore();
  g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(x0, y0, w, h);
  text(g, 'GREEN', x0 + 14, y0 + 32, SANS(23, 600));
  // Width along the bottom, depth up the side.
  const hw = (q.width / 2) * k, hd = (q.depth / 2) * k, by = y0 + h - 20, rx = x0 + w - 22;
  g.lineWidth = 2; g.beginPath(); g.moveTo(cx - hw, by); g.lineTo(cx + hw, by); g.moveTo(rx, cy - hd); g.lineTo(rx, cy + hd); g.stroke();
  const tag = (s: string, x: number, y: number) => { g.font = SANS(25); const tw = g.measureText(s).width + 10; g.fillStyle = '#f5eeda'; g.fillRect(x - tw / 2, y - 14, tw, 28); text(g, s, x, y + 9, SANS(25), INK, 'center'); };
  tag(m(q.width), cx, by); tag(m(q.depth), rx - 4, cy);
}
const slopeColor = (s: number) => (s < 0.028 ? '#3f6b46' : s < 0.05 ? '#b0741d' : RED);
function arrow(g: G, x: number, y: number, ux: number, uy: number, l: number, color: string): void {
  const ex = x + ux * l, ey = y + uy * l; g.strokeStyle = g.fillStyle = color; g.lineWidth = 3;
  g.beginPath(); g.moveTo(x, y); g.lineTo(ex - ux * 5, ey - uy * 5); g.stroke();
  g.beginPath(); g.moveTo(ex + ux * 3, ey + uy * 3); g.lineTo(ex - ux * 8 - uy * 6, ey - uy * 8 + ux * 6); g.lineTo(ex - ux * 8 + uy * 6, ey - uy * 8 - ux * 6); g.closePath(); g.fill();
}

/** Club whose usual distance is closest: the player's own average once they have one. */
export function suggestClub(plays: number, data: BookData): { id: ClubId; distance: number } {
  let id: ClubId = 'SW', distance = Infinity, gap = Infinity;
  for (const c of CLUBS) {
    if (c.id === 'PT' || !carried(data.kit).includes(c.id)) continue;
    const own = data.own[c.id], d = own && own.shots >= 3 ? own.average : distanceOf(c.id, data.kit);
    if (Math.abs(d - plays) < gap) { gap = Math.abs(d - plays); id = c.id; distance = d; }
  }
  return { id, distance };
}

function green(g: G, distance: number, data: BookData): void {
  const q = greenYardage(RANGE, TARGETS.find((t) => t.distance === distance)!, data.from, { kit: data.kit }), t = q.target;
  plan(g, [44, 86, 440, 1130], t.d + Math.max(16, t.rd * 1.4), (t.x + clamp(data.from.x, -30, 30)) / 2, data, distance);
  greenDetail(g, [516, 86, 464, 470], q, data, data.from, false);
  const rows: [number, string][] = [[q.back, 'back'], [q.flag, 'flag'], [q.front, 'front']];
  rows.forEach(([v, s], i) => { const y = 646 + i * 76; text(g, m(v), 520, y, SANS(i === 1 ? 72 : 60, 600), i === 1 ? RED : INK); text(g, s, 660, y, SANS(31, 500), FAINT); });
  text(g, data.atBall ? `${unit()} from your ball` : `${unit()} from here`, 520, 842, SANS(26, 500), FAINT);
  const drop = Math.round(Math.abs(q.rise));
  text(g, drop ? `${riseText(q.rise)} ${q.rise < 0 ? 'downhill' : 'uphill'}` : 'Level', 520, 908, SANS(33, 600)); text(g, `Plays ${m(q.plays)} carry`, 520, 952, SANS(33, 600), RED);
  [['gentle', 0.02], ['firm', 0.04], ['severe', 0.06]].forEach(([s, v], i) => { arrow(g, 790, 886 + i * 34, 1, 0, 40, slopeColor(v as number)); text(g, s as string, 846, 895 + i * 34, SANS(25, 500)); });
  const c = suggestClub(q.plays, data);
  g.save(); g.translate(520, 1046); g.rotate(-0.035);
  if (q.plays < 55) { text(g, 'soft wedge, let it', 0, 0, HAND(56), PENCIL); text(g, 'land short & run', 0, 54, HAND(56), PENCIL); }
  else {
    const gap = q.plays - c.distance;
    text(g, `${getClub(c.id).name.toLowerCase()}, ${Math.abs(gap) < 5 ? 'full swing' : gap < 0 ? 'take a bit off' : 'all of it'}`, 0, 0, HAND(54), PENCIL);
    text(g, `goes about ${m(c.distance)}`, 0, 54, HAND(54), PENCIL);
  }
  g.restore();
  const name = flagName(t.color);
  footer(g, m(t.distance), `${name.toUpperCase()} FLAG  ·  ${m(q.flag)} ${unit()}`, `Green ${m(q.depth)} deep  ·  ${m(q.width)} wide`);
}

function clubs(g: G, data: BookData): void {
  text(g, 'My clubs', 60, 156, SERIF(74));
  text(g, 'Carries', 640, 150, SANS(27, 500), FAINT, 'right'); text(g, 'My average', 936, 150, SANS(27, 500), FAINT, 'right');
  let y = 226;
  for (const c of CLUBS) {
    if (!carried(data.kit).includes(c.id)) continue;
    g.fillStyle = 'rgba(35,35,29,.25)'; g.fillRect(56, y + 20, PAGE_W - 112, 2);
    text(g, c.name, 60, y, SANS(41, 500)); text(g, m(distanceOf(c.id, data.kit)), 640, y, SANS(47, 600), INK, 'right');
    const own = data.own[c.id];
    if (own) text(g, m(own.average), 936, y + 4, HAND(68), PENCIL, 'right');
    y += 69;
  }
  text(g, Object.keys(data.own).length ? 'Pencil marks are your good full swings.' : 'Hit some good full swings and', 60, y + 4, HAND(44), PENCIL);
  if (!Object.keys(data.own).length) text(g, 'your averages get pencilled in here.', 60, y + 48, HAND(44), PENCIL);
}

/** What the land is at a point, as an ink colour. Null is rough. */
const TINT: Record<string, [number, number, number]> = { green: [157, 186, 134], sand: [217, 199, 149], fairway: [201, 208, 165], tee: [174, 194, 136], water: [169, 192, 196], rough: [226, 220, 185] };
function tint(c: Course, x: number, d: number): string {
  const { bunkerSdf: courseSand, greenSdf: courseGreen, groundHeight: courseHeight, fairwaySdf, poolAt, shoreAt, teeSdf } = c;
  if (shoreAt(x, d) < 6 || (c.plan.site ? c.capeSdf(x, d) > 0 : x < -200)) { const h = courseHeight(x, -d); if (h < SEA) return 'water'; if (h < SEA + 1.5 && shoreAt(x, d) < 6) return 'sand'; }
  const w = poolAt(x, d); if (w && w.sdf < 0.3) return 'water'; if (courseSand(x, d) < 0) return 'sand'; if (courseGreen(x, d) < 0) return 'green'; if (teeSdf(x, d) < 0) return 'tee'; return fairwaySdf(x, d) < 0 ? 'fairway' : 'rough';
}
/** Plans of the land, drawn once from the same shapes the ball plays on. */
const drawn = new Map<string, HTMLCanvasElement>();
function chart(key: string, site: SiteId, w: number, h: number, at: (px: number, py: number) => [number, number]): HTMLCanvasElement {
  const land = courseOf(site), had = drawn.get(key); if (had) return had; const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!, img = g.createImageData(w, h), kinds: string[] = new Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const [x, d] = at(i + 0.5, j + 0.5), k = (kinds[j * w + i] = tint(land, x, d)), edge = (i > 0 && kinds[j * w + i - 1] !== k) || (j > 0 && kinds[(j - 1) * w + i] !== k), t = edge ? [88, 86, 62] : TINT[k], o = (j * w + i) * 4; img.data[o] = t[0]; img.data[o + 1] = t[1]; img.data[o + 2] = t[2]; img.data[o + 3] = 255; }
  g.putImageData(img, 0, 0); drawn.set(key, c); return c;
}
const flag = (g: G, x: number, y: number, k = 1) => { g.strokeStyle = INK; g.lineWidth = 3 * k; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 32 * k); g.stroke(); g.fillStyle = '#e4573d'; g.beginPath(); g.moveTo(x, y - 34 * k); g.lineTo(x + 24 * k, y - 25 * k); g.lineTo(x, y - 15 * k); g.closePath(); g.fill(); };
const youAreHere = (g: G, x: number, y: number) => { g.fillStyle = INK; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); g.strokeStyle = PAPER; g.lineWidth = 3; g.stroke(); };

/** A whole nine and its card. */
function nine(g: G, data: BookData, which: Route): void {
  const { STRIPS } = courseOf(data.site), first = data.site * 18;
  const card = cardOf(which), on = (i: number | null) => i !== null && i >= card.first && i <= card.last, mine = (i: number | null) => i !== null && on(i + first);
  let x0 = 1e9, x1 = -1e9, d0 = 1e9, d1 = -1e9; for (const s of STRIPS) if (mine(s.hole)) for (let i = 0; i < s.x.length; i++) { x0 = Math.min(x0, s.x[i]); x1 = Math.max(x1, s.x[i]); d0 = Math.min(d0, s.d[i]); d1 = Math.max(d1, s.d[i]); }
  const W = 560, H = 1040, k = Math.min(W / (x1 - x0 + 70), H / (d1 - d0 + 70)), w = Math.round((x1 - x0 + 70) * k), h = Math.round((d1 - d0 + 70) * k), ox = 44, oy = 90, to = (x: number, d: number): [number, number] => [ox + (x - x0 + 35) * k, oy + h - (d - d0 + 35) * k];
  g.drawImage(chart(which, data.site, w, h, (px, py) => [x0 - 35 + px / k, d0 - 35 + (h - py) / k]), ox, oy); g.strokeStyle = 'rgba(35,35,29,.7)'; g.lineWidth = 2; g.strokeRect(ox, oy, w, h);
  { const own = houseAt(data.site), [cx, cy] = to(own.x, -own.z); if (cx > ox + 12 && cx < ox + w - 12 && cy > oy + 12 && cy < oy + h - 12) { const left = cx > ox + w - 130; g.fillStyle = RED; g.fillRect(cx - 9, cy - 5, 18, 10); text(g, 'Clubhouse', cx + (left ? -14 : 14), cy + 8, SANS(20, 600), INK, left ? 'right' : 'left'); } }
  card.holes.forEach((c) => { const i = first + c.n - 1, p = onHole(i, c.length * 0.48, 0), [a, b] = to(p.x, p.d), [fx, fy] = to(pinOf(i).x, pinOf(i).d); g.fillStyle = PAPER; g.beginPath(); g.arc(a, b, 17, 0, 7); g.fill(); g.strokeStyle = INK; g.lineWidth = 2; g.stroke(); text(g, String(c.n), a, b + 9, SANS(26, 700), INK, 'center'); flag(g, fx, fy, 0.5); });
  const pin = on(data.hole) ? { x: pinOf(data.hole!).x, z: -pinOf(data.hole!).d } : null;
  maps.push({ x: ox, y: oy, w, h, k, at: (px, py) => ({ x: x0 - 35 + (px - ox) / k, z: -(d0 - 35 + (oy + h - py) / k) }), from: data.from, tee: false, pin }); drawMark(g, data, to, data.from, pin);
  youAreHere(g, ...to(data.from.x, -data.from.z));
  const L = 640; text(g, card.name, L, 142, SERIF(52)); let y = 212; text(g, 'Hole', L, y, SANS(24, 500), FAINT); text(g, 'Par', L + 128, y, SANS(24, 500), FAINT, 'right'); text(g, inYards() ? 'Yards' : 'Metres', L + 250, y, SANS(24, 500), FAINT, 'right'); text(g, 'Index', L + 340, y, SANS(24, 500), FAINT, 'right');
  for (const c of card.holes) { y += 74; g.fillStyle = 'rgba(35,35,29,.22)'; g.fillRect(L, y - 52, 340, 2); const now = data.hole === first + c.n - 1; text(g, String(c.n), L, y, SANS(44, 600), now ? RED : INK); text(g, String(c.par), L + 128, y, SANS(40, 500), INK, 'right'); text(g, m(c.length), L + 250, y, SANS(40, 600), INK, 'right'); text(g, String(c.index), L + 340, y, SANS(34, 500), FAINT, 'right'); }
  y += 74; g.fillStyle = INK; g.fillRect(L, y - 52, 340, 3); text(g, card.first % 18 ? 'In' : 'Out', L, y, SANS(40, 600)); text(g, String(card.par), L + 128, y, SANS(40, 600), INK, 'right'); text(g, m(card.length), L + 250, y, SANS(40, 600), INK, 'right');
  text(g, 'A page for every hole,', L, y + 90, HAND(44), PENCIL); text(g, 'clubs at the back', L, y + 134, HAND(44), PENCIL);
  footer(g, 'P', `${SITES[data.site].name.toUpperCase()}  \u00b7  ${card.name}  \u00b7  Par ${card.par}`, data.site ? 'Map data \u00a9 OpenStreetMap contributors' : 'Modelled on Damai Golf & Country Club, Sarawak');
}

/** One hole: its plan from tee to green, how it climbs, and the green itself. */
function hole(g: G, i: number, data: BookData): void {
  const { BRIDGES, COURSE, PATHS, TEES, TREES, groundHeight: courseHeight } = courseOf(data.site), h = i % 18;
  const c = CARDS[i], pin = pinOf(i), playing = data.hole === i, tee = TEES.find((t) => t.hole === h && t.tee === 'blue')!, from = playing ? data.from : { x: tee.x, z: -tee.d }, q = greenYardage(COURSE, pin, from, { kit: data.kit, wet: data.wet });
  // Turned so the hole runs up the page.
  const a = onHole(i, 0, 0), b = onHole(i, c.length, 0), th = Math.atan2(b.x - a.x, b.d - a.d), ct = Math.cos(th), st = Math.sin(th), un = (x: number, d: number): [number, number] => [(x - a.x) * ct - (d - a.d) * st, (x - a.x) * st + (d - a.d) * ct];
  let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (let l = 0; l <= c.length; l += 10) { const p = onHole(i, l, 0), [u, v] = un(p.x, p.d); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  const X = 44, Y = 86, W = 470, H = 960, mid = (u0 + u1) / 2, k = Math.min(W / (u1 - u0 + 84), H / (v1 - v0 + 50)), low = (v0 + v1) / 2 - H / k / 2;
  const to = (x: number, d: number): [number, number] => { const [u, v] = un(x, d); return [X + W / 2 + (u - mid) * k, Y + H - (v - low) * k]; };
  g.drawImage(chart(`h${i}`, data.site, W, H, (px, py) => { const u = mid + (px - W / 2) / k, v = low + (H - py) / k; return [a.x + u * ct + v * st, a.d - u * st + v * ct]; }), X, Y);
  g.save(); g.beginPath(); g.rect(X, Y, W, H); g.clip();
  g.strokeStyle = 'rgba(120,108,84,.75)'; g.lineWidth = 3; g.beginPath(); PATHS[h].pts.forEach((p) => g.lineTo(...to(p.x, p.d))); g.stroke();
  g.fillStyle = 'rgba(74,98,56,.62)'; for (const t of TREES) { const [x, y] = to(t.x, -t.z); if (x < X || x > X + W || y < Y || y > Y + H) continue; g.beginPath(); g.arc(x, y, clamp(k * (t.crown ?? 1.7), 3, 9), 0, 7); g.fill(); }
  g.fillStyle = '#7c5b38'; for (const r of BRIDGES) { const [x, y] = to(r.x, r.d); g.save(); g.translate(x, y); g.rotate(r.hd - th); g.fillRect(-3.5 * k / 2, -r.half * k, 3.5 * k, r.half * 2 * k); g.restore(); }
  const [bx, by] = to(from.x, -from.z), [fx, fy] = to(pin.x, pin.d);
  // Distances to the flag, down the middle.
  for (let mark = 50, left = 0; (left = mark / far(1)) < c.length - 60; mark += 50) { const p = onHole(i, c.length - left, 0), l = onHole(i, c.length - left, -26), r = onHole(i, c.length - left, 26); g.setLineDash([3, 8]); g.strokeStyle = 'rgba(35,35,29,.5)'; g.lineWidth = 2; g.beginPath(); g.moveTo(...to(l.x, l.d)); g.lineTo(...to(r.x, r.d)); g.stroke(); g.setLineDash([]); const [x, y] = to(p.x, p.d); if (mark % 100 === 0 || mark === 150 || mark === 50) text(g, String(mark), x, y - 6, SANS(22), INK, 'center'); }
  g.setLineDash([10, 9]); g.strokeStyle = RED; g.lineWidth = 2.5; g.beginPath(); g.moveTo(bx, by); if (q.flag > 230) { const at = placeOn(i, from.x, from.z); for (let l = at.a + 60; l < c.length - 40; l += 20) { const p = onHole(i, l, 0); g.lineTo(...to(p.x, p.d)); } } g.lineTo(fx, fy); g.stroke(); g.setLineDash([]);
  const flagAt = { x: pin.x, z: -pin.d };
  maps.push({ x: X, y: Y, w: W, h: H, k, at: (px, py) => { const u = mid + (px - X - W / 2) / k, v = low + (Y + H - py) / k; return { x: a.x + u * ct + v * st, z: -(a.d - u * st + v * ct) }; }, from, tee: !playing, pin: flagAt }); drawMark(g, data, to, from, flagAt);
  flag(g, fx, fy); youAreHere(g, bx, by); g.restore(); g.strokeStyle = 'rgba(35,35,29,.7)'; g.lineWidth = 2; g.strokeRect(X, Y, W, H);

  // The climb, along the middle of the hole.
  const PX = X, PY = 1070, PW = W, PH = 130, hs: number[] = []; for (let l = 0; l <= c.length; l += 6) { const p = onHole(i, l, 0); hs.push(courseHeight(p.x, -p.d)); }
  const lo = Math.min(...hs), hi = Math.max(...hs), span = Math.max(12, hi - lo), py = (h: number) => PY + PH - 14 - ((h - lo) / span) * (PH - 44);
  g.fillStyle = '#e7dfc0'; g.fillRect(PX, PY, PW, PH); g.beginPath(); g.moveTo(PX, PY + PH); hs.forEach((h, n) => g.lineTo(PX + (n / (hs.length - 1)) * PW, py(h))); g.lineTo(PX + PW, PY + PH); g.closePath(); g.fillStyle = '#b9c495'; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.5; g.stroke(); g.lineWidth = 2; g.strokeRect(PX, PY, PW, PH);
  text(g, 'Tee', PX + 10, PY + 26, SANS(21, 600)); text(g, 'Green', PX + PW - 10, PY + 26, SANS(21, 600), INK, 'right'); const net = Math.round(hs[hs.length - 1] - hs[0]); text(g, net ? `${riseText(net)} ${net > 0 ? 'up' : 'down'}` : 'level', PX + PW / 2, PY + 26, SANS(21, 600), RED, 'center');

  greenDetail(g, [544, 86, 436, 440], q, data, from, !playing, landOf(data.site));
  const rows: [number, string][] = [[q.back, 'back'], [q.flag, 'flag'], [q.front, 'front']];
  rows.forEach(([v, s], n) => { const y = 612 + n * 74; text(g, m(v), 548, y, SANS(n === 1 ? 70 : 56, 600), n === 1 ? RED : INK); text(g, s, 700, y, SANS(30, 500), FAINT); });
  text(g, playing ? `${unit()} from your ball` : `${unit()} from the tee`, 548, 804, SANS(26, 500), FAINT);
  const drop = Math.round(Math.abs(q.rise)); text(g, drop ? `${riseText(q.rise)} ${q.rise < 0 ? 'downhill' : 'uphill'}` : 'Level', 548, 866, SANS(33, 600)); text(g, `Plays ${m(q.plays)} carry`, 548, 910, SANS(33, 600), RED);
  // The caddie's note.
  g.save(); g.translate(548, 990); g.rotate(-0.025); g.font = HAND(41); let line = '', n = 0; const put = () => { text(g, line, 0, n++ * 44, HAND(41), PENCIL); line = ''; }; for (const word of c.note.split(' ')) { g.font = HAND(41); if (g.measureText(`${line} ${word}`).width > 420) put(); line = line ? `${line} ${word}` : word; } put(); g.restore();
  footer(g, String(c.n), `${c.name.toUpperCase()}`, `Par ${c.par}  \u00b7  ${m(c.length)} ${unit()}  \u00b7  index ${c.index}`);
}
