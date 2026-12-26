import { CLUBS, getClub, type ClubId } from '../../shared/clubs';
import { clamp } from '../../shared/math';
import { BUNKERS, PALMS, POND, TARGETS, bunkerSdf, fairwayHalfWidth, greenSdf, groundNormal, type Ellipse } from '../../shared/range';
import { CLUB_DISTANCE } from '../../shared/swing';
import { greenYardage, type GreenYardage } from '../../shared/yardage';

export const PAGE_W = 1024, PAGE_H = 1420;
export interface OwnDistance { average: number; shots: number }
/** `from` is where the distances are measured from: the ball, or the player's feet. */
export interface BookData { from: { x: number; z: number }; atBall: boolean; own: Partial<Record<ClubId, OwnDistance>> }
export const PAGE_COUNT = TARGETS.length + 2;

type G = CanvasRenderingContext2D;
const INK = '#23231d', FAINT = '#7a7460', RED = '#8d2f24', PENCIL = '#4b4a55', SAND = '#d9c795', WATER = '#a9c0c4', LAWN = '#c9d0a5', GREEN = '#9dba86', PAPER = '#efe6cd';
const SANS = (px: number, w = 600) => `${w} ${px}px Barlow, sans-serif`, SERIF = (px: number) => `400 ${px}px Marcellus, Georgia, serif`, HAND = (px: number) => `600 ${px}px Caveat, cursive`;
const FLAG_NAME: Record<string, string> = { '#f2b632': 'Gold', '#f4f1e6': 'White', '#e4573d': 'Red', '#3f7fd0': 'Blue' };
export const flagName = (color: string) => FLAG_NAME[color] ?? 'Flag';
const m = (v: number) => String(Math.round(v));

/** Pages: 0 is the whole range, then one for each green, then the player's own club distances. */
export function drawPage(g: G, page: number, data: BookData): void {
  g.save();
  g.fillStyle = PAPER; g.fillRect(0, 0, PAGE_W, PAGE_H);
  // Paper tooth and slight ageing at the edges.
  for (let i = 0; i < 1400; i++) { g.fillStyle = i % 2 ? 'rgba(120,96,50,.045)' : 'rgba(255,255,255,.09)'; g.fillRect((i * 7919) % PAGE_W, (i * 104729) % PAGE_H, 3, 2); }
  const v = g.createRadialGradient(512, 700, 420, 512, 700, 960); v.addColorStop(0, 'rgba(150,120,60,0)'); v.addColorStop(1, 'rgba(150,120,60,.2)'); g.fillStyle = v; g.fillRect(0, 0, PAGE_W, PAGE_H);
  g.fillStyle = 'rgba(40,32,20,.75)';
  for (let i = 0; i < 12; i++) { g.beginPath(); g.arc(70 + i * 80.4, 34, 12, 0, 7); g.fill(); }
  if (page === 0) overview(g, data); else if (page <= TARGETS.length) green(g, TARGETS[page - 1].distance, data); else clubs(g, data);
  g.textAlign = 'right'; g.fillStyle = FAINT; g.font = SANS(24, 500); g.fillText(`${page + 1} / ${PAGE_COUNT}`, PAGE_W - 44, PAGE_H - 34);
  g.restore();
}

function text(g: G, s: string, x: number, y: number, font: string, color = INK, align: CanvasTextAlign = 'left'): void {
  g.font = font; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillText(s, x, y);
}

/** Exact outline of a wobbled ellipse: the same shape the ball physics uses. */
function outline(g: G, e: Ellipse, wobble: number, to: (x: number, d: number) => [number, number]): void {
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
  text(g, 'To the flag from', 604, 184, SANS(27, 500), FAINT); text(g, data.atBall ? 'your ball, in metres' : 'here, in metres', 604, 217, SANS(27, 500), FAINT);
  let y = 296;
  for (const t of TARGETS) {
    const q = greenYardage(t, data.from);
    g.fillStyle = t.color; g.strokeStyle = INK; g.lineWidth = 2.5; g.beginPath(); g.moveTo(610, y - 40); g.lineTo(650, y - 25); g.lineTo(610, y - 10); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(610, y - 42); g.lineTo(610, y + 8); g.stroke();
    text(g, m(q.flag), 676, y, SANS(54, 600)); text(g, `plays ${m(q.plays)}`, 802, y, SANS(31, 500), RED);
    y += 92;
  }
  text(g, 'Turn over for each', 604, y + 40, HAND(46), PENCIL); text(g, 'green, clubs at back', 604, y + 86, HAND(46), PENCIL);
  footer(g, 'P', 'PALMERA  ·  Driving range', 'Ten bays  ·  seven greens');
}

/** Bird's-eye view of the green with the way the ground falls. */
function greenDetail(g: G, box: [number, number, number, number], q: GreenYardage): void {
  const t = q.target, [x0, y0, w, h] = box, span = Math.max(t.rx, t.rd) * 1.22, k = Math.min(w - 90, h - 90) / 2 / span;
  const cx = x0 + (w - 34) / 2, cy = y0 + 38 + (h - 74) / 2, to = (x: number, d: number): [number, number] => [cx + (x - t.x) * k, cy - (d - t.d) * k];
  g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip();
  g.fillStyle = '#f5eeda'; g.fillRect(x0, y0, w, h);
  for (const b of BUNKERS) { outline(g, b, 0.24, to); g.fillStyle = SAND; g.fill(); g.strokeStyle = INK; g.lineWidth = 2; g.stroke(); }
  outline(g, t, 0.1, to); g.fillStyle = GREEN; g.fill(); g.lineWidth = 4; g.strokeStyle = INK; g.stroke();
  const step = (span * 2) / 8.5;
  for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) {
    const x = t.x + i * step, d = t.d + j * step;
    if (greenSdf(x, d) > -step * 0.35 || bunkerSdf(x, d) < 0 || Math.hypot(i, j) < 0.6) continue;
    const n = groundNormal(x, -d), slope = Math.hypot(n.x, n.z) / n.y; if (slope < 0.004) continue;
    const l = clamp(12 + slope * 260, 13, 27), ux = n.x / Math.hypot(n.x, n.z), uy = n.z / Math.hypot(n.x, n.z), [px, py] = to(x, d);
    arrow(g, px - (ux * l) / 2, py - (uy * l) / 2, ux, uy, l, slopeColor(slope));
  }
  const [fx, fy] = to(t.x, t.d); g.fillStyle = RED; g.beginPath(); g.arc(fx, fy, 8, 0, 7); g.fill(); g.strokeStyle = PAPER; g.lineWidth = 2; g.stroke();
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
    if (c.id === 'PT') continue;
    const own = data.own[c.id], d = own && own.shots >= 3 ? own.average : CLUB_DISTANCE[c.id];
    if (Math.abs(d - plays) < gap) { gap = Math.abs(d - plays); id = c.id; distance = d; }
  }
  return { id, distance };
}

function green(g: G, distance: number, data: BookData): void {
  const q = greenYardage(TARGETS.find((t) => t.distance === distance)!, data.from), t = q.target;
  plan(g, [44, 86, 440, 1130], t.d + Math.max(16, t.rd * 1.4), (t.x + clamp(data.from.x, -30, 30)) / 2, data, distance);
  greenDetail(g, [516, 86, 464, 470], q);
  const rows: [number, string][] = [[q.back, 'back'], [q.flag, 'flag'], [q.front, 'front']];
  rows.forEach(([v, s], i) => { const y = 646 + i * 76; text(g, m(v), 520, y, SANS(i === 1 ? 72 : 60, 600), i === 1 ? RED : INK); text(g, s, 660, y, SANS(31, 500), FAINT); });
  text(g, data.atBall ? 'metres from your ball' : 'metres from here', 520, 842, SANS(26, 500), FAINT);
  const drop = Math.round(Math.abs(q.rise));
  text(g, drop ? `${drop} m ${q.rise < 0 ? 'downhill' : 'uphill'}` : 'Level', 520, 908, SANS(33, 600)); text(g, `Plays ${m(q.plays)}`, 520, 952, SANS(33, 600), RED);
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
  footer(g, m(t.distance), `${name.toUpperCase()} FLAG  ·  ${m(q.flag)} metres`, `Green ${m(q.depth)} deep  ·  ${m(q.width)} wide`);
}

function clubs(g: G, data: BookData): void {
  text(g, 'My clubs', 60, 156, SERIF(74));
  text(g, 'Full swing', 640, 150, SANS(27, 500), FAINT, 'right'); text(g, 'My average', 936, 150, SANS(27, 500), FAINT, 'right');
  let y = 236;
  for (const c of CLUBS) {
    g.fillStyle = 'rgba(35,35,29,.25)'; g.fillRect(56, y + 20, PAGE_W - 112, 2);
    text(g, c.name, 60, y, SANS(41, 500)); text(g, m(CLUB_DISTANCE[c.id]), 640, y, SANS(47, 600), INK, 'right');
    const own = data.own[c.id];
    if (own) text(g, m(own.average), 936, y + 4, HAND(68), PENCIL, 'right');
    y += 79;
  }
  text(g, Object.keys(data.own).length ? 'Pencil marks are your good full swings.' : 'Hit some good full swings and', 60, y + 4, HAND(44), PENCIL);
  if (!Object.keys(data.own).length) text(g, 'your averages get pencilled in here.', 60, y + 48, HAND(44), PENCIL);
}
