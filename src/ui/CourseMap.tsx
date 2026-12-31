import { useEffect, useRef, useState } from 'react';
import { CARDS, ROUTES, SITES, courseOf, nearestTee, pinOf, siteOn } from '../../shared/course';
import type { Game } from '../game/Game';
import { useStore } from '../store';
import { useDialog } from './Hud';
import { farText } from '../units';
import { Close, MapPin, Minus, Plus } from './icons';

/** Inks for the ground: the sea and lakes, woods, rough, fairway, green, sand, paths. */
const INK = [
  { wood: [58, 104, 62], rough: [96, 143, 78], fair: [143, 187, 99], green: [190, 222, 132], sand: [240, 221, 172], sea: [84, 158, 176], path: [214, 205, 184] },
  { wood: [104, 124, 80], rough: [140, 156, 94], fair: [167, 190, 104], green: [201, 222, 135], sand: [243, 230, 196], sea: [72, 122, 150], path: [216, 210, 196] },
  { wood: [44, 84, 54], rough: [82, 130, 72], fair: [128, 180, 92], green: [186, 220, 130], sand: [250, 247, 238], sea: [92, 134, 148], path: [212, 200, 176] },
  { wood: [126, 128, 66], rough: [184, 172, 108], fair: [172, 182, 104], green: [196, 214, 130], sand: [246, 236, 208], sea: [88, 122, 140], path: [206, 200, 188] },
  { wood: [64, 104, 56], rough: [112, 160, 82], fair: [142, 196, 92], green: [192, 228, 132], sand: [250, 242, 218], sea: [70, 134, 150], path: [222, 208, 180] },
  { wood: [122, 118, 66], rough: [216, 190, 140], fair: [146, 176, 94], green: [188, 216, 126], sand: [250, 238, 208], sea: [96, 118, 112], path: [184, 150, 112] },
  { wood: [92, 112, 64], rough: [186, 172, 112], fair: [112, 158, 84], green: [180, 214, 124], sand: [246, 239, 220], sea: [84, 112, 126], path: [150, 150, 148] },
] as const;
interface Sheet { canvas: HTMLCanvasElement; /** The same, a quarter turn clockwise: a long course fills a wide screen that way. */ lying: HTMLCanvasElement; x0: number; d1: number; w: number; h: number }
const sheets = new WeakMap<object, Sheet>();
/** Everything on this map was measured when the course was built, so it costs a moment once and nothing after that. */
function sheetOf(game: Game): Sheet | null {
  const c = game.chart; if (!c) return null; const site = siteOn(game.routeNow), had = sheets.get(c); if (had) return had;
  const course = courseOf(site), ink = INK[site], a = (c.a.image as { data: Uint8Array; width: number; height: number }), b = c.b.image as { data: Uint8Array }, W = a.width, H = a.height, step = Math.max(1, Math.ceil(Math.max(W, H) / 900));
  // Only the ground the holes cover, with a little round it.
  const w = Math.floor(W / step), h = Math.floor(H / step), canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h; const g = canvas.getContext('2d')!, img = g.createImageData(w, h), mx = (c.x1 - c.x0) / w, md = (c.d1 - c.d0) / h, coarse = 6, cw = Math.ceil(w / coarse) + 1, shore = new Float32Array(cw * (Math.ceil(h / coarse) + 1));
  for (let j = 0; j * coarse < h + coarse; j++) for (let i = 0; i < cw; i++) if (j * cw + i < shore.length) { const v = course.shoreAt(c.x0 + i * coarse * mx, c.d0 + j * coarse * md); shore[j * cw + i] = Math.abs(v) < 48 ? v : Infinity; }
  // The shore is only measured near it: what lies further out goes with the nearest ground that is known.
  const ch = Math.floor(shore.length / cw); let edge: number[] = []; for (let m = 0; m < shore.length; m++) if (Number.isFinite(shore[m])) edge.push(m);
  while (edge.length) { const next: number[] = []; for (const m of edge) { const i = m % cw, j = (m - i) / cw; for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const e = i + p, f = j + q, o = f * cw + e; if (e >= 0 && f >= 0 && e < cw && f < ch && !Number.isFinite(shore[o])) { shore[o] = shore[m] < 0 ? -30 : 30; next.push(o); } } } edge = next; }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = (j * step * W + i * step) * 4, u = i / coarse, v = j / coarse, m = Math.floor(v) * cw + Math.floor(u), fu = u % 1, fv = v % 1, land = (shore[m] * (1 - fu) + shore[m + 1] * fu) * (1 - fv) + (shore[m + cw] * (1 - fu) + shore[m + cw + 1] * fu) * fv, pond = b.data[k + 3] < 64;
    const rgb = pond || (land < 0 && a.data[k] > 127) ? ink.sea : a.data[k] < 128 ? ink.green : a.data[k + 1] < 128 ? ink.sand : b.data[k] < 132 ? ink.path : a.data[k + 3] < 128 ? ink.green : a.data[k + 2] < 128 ? ink.fair : b.data[k + 1] > 150 ? ink.wood : ink.rough, o = ((h - 1 - j) * w + i) * 4, grain = rgb === ink.wood ? ((i * 7 + j * 13) % 5) * 2 - 4 : 0;
    img.data[o] = rgb[0] + grain; img.data[o + 1] = rgb[1] + grain; img.data[o + 2] = rgb[2] + grain; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0); const lying = document.createElement('canvas'); lying.width = h; lying.height = w; const t = lying.getContext('2d')!; t.translate(h, 0); t.rotate(Math.PI / 2); t.drawImage(canvas, 0, 0); const s = { canvas, lying, x0: c.x0, d1: c.d1, w: c.x1 - c.x0, h: c.d1 - c.d0 }; sheets.set(c, s); return s;
}

/** The whole course from above, and everybody on it where they are now. */
export function CourseMap({ game, close }: { game: Game; close: () => void }) {
  const ref = useDialog(close, game), paper = useRef<HTMLDivElement>(null), view = useRef<HTMLDivElement>(null), roster = useStore((s) => s.roster), round = useStore((s) => s.round), [near, setNear] = useState(1), [now, setNow] = useState(() => game.whereabouts()), [room, setRoom] = useState({ w: 1, h: 1 });
  const s = sheetOf(game), route = game.routeNow, r = ROUTES[route];
  useEffect(() => { const id = setInterval(() => setNow(game.whereabouts()), 400); return () => clearInterval(id); }, [game]);
  useEffect(() => { const key = (e: KeyboardEvent) => { if (e.code === 'KeyO' && !e.repeat) { e.stopImmediatePropagation(); close(); } }; addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true); });
  useEffect(() => { const v = view.current!, look = () => setRoom({ w: v.clientWidth, h: v.clientHeight }), o = new ResizeObserver(look); look(); o.observe(v); return () => o.disconnect(); }, []);
  const turn = !!s && s.h > s.w * 1.1 && room.w > room.h, spot = (x: number, z: number): [number, number] => { const u = (x - s!.x0) / s!.w, v = (s!.d1 + z) / s!.h; return turn ? [1 - v, u] : [u, v]; };
  useEffect(() => { const p = paper.current; if (!s || !p) return; const c = turn ? s.lying : s.canvas; p.prepend(c); return () => c.remove(); }, [s, turn]);
  // Closer in, the map opens on the player.
  const me = now.find((p) => p.you); useEffect(() => { const v = view.current; if (!v || !s || !me) return; const [a, b] = spot(me.x, me.z); v.scrollLeft = a * v.scrollWidth - v.clientWidth / 2; v.scrollTop = b * v.scrollHeight - v.clientHeight / 2; }, [near, room]); // eslint-disable-line react-hooks/exhaustive-deps
  const others = roster.filter((p) => !p.you), [going, setGoing] = useState(false), [goal, setGoal] = useState(game.goal), boss = game.pilot, mine = round && !round.done ? round : null;
  const mark = (g: typeof goal) => { game.setGoal(g); setGoal(g); };
  if (!s) return null;
  // Where on the ground a click on the map is.
  const click = (e: React.MouseEvent) => {
    const el = e.target as HTMLElement; if (!(el instanceof HTMLCanvasElement)) return; const a = e.nativeEvent.offsetX / el.clientWidth, b = e.nativeEvent.offsetY / el.clientHeight, u = turn ? b : a, v = turn ? 1 - a : b, p = { x: s.x0 + u * s.w, z: v * s.h - s.d1 };
    if (going) { game.warp({ to: p }); close(); } else mark({ ...p, name: 'Your pin' });
  };
  const w = turn ? s.h : s.w, h = turn ? s.w : s.h, fit = Math.min(room.w / w, room.h / h) * near, at = (x: number, z: number) => { const [a, b] = spot(x, z); return { left: `${a * 100}%`, top: `${b * 100}%` }; }, color = (id: string, you: boolean) => roster.find((p) => (you ? p.you : p.id === id))?.color ?? '#fff', nameOf = (id: string) => roster.find((p) => p.id === id)?.name ?? '';
  return (
    <div className="scrim map-scrim" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="course-map panel" role="dialog" aria-label="Course map" ref={ref} tabIndex={-1}>
        <header><h2>{SITES[siteOn(route)].name}</h2><div className="row"><button className="icon" aria-label="Look from further off" disabled={near <= 1} onClick={() => setNear(Math.max(1, near / 1.7))}><Minus /></button><button className="icon" aria-label="Look closer" disabled={near > 4} onClick={() => setNear(near * 1.7)}><Plus /></button><button className="icon" aria-label="Close" onClick={close}><Close /></button></div></header>
        <div className="map-view" ref={view}><div className={`map-paper ${going ? 'going' : ''}`} onClick={click} ref={paper} style={{ width: w * fit, height: h * fit }}>
          {Array.from({ length: r.last - r.first + 1 }, (_, i) => r.first + i).map((i) => { const p = pinOf(i); return <button type="button" key={i} aria-label={going ? `Go to hole ${CARDS[i].n}` : `Pin hole ${CARDS[i].n}`} onClick={() => { const t = nearestTee(i, p.x, -p.d); if (going) { game.warp({ to: t }); close(); } else mark({ ...t, name: `Tee ${CARDS[i].n}` }); }} className={`map-hole ${round && !round.done && round.hole === i ? 'now' : ''}`} style={at(p.x, -p.d)}>{CARDS[i].n}</button>; })}
          {goal && <span className="map-goal" style={at(goal.x, goal.z)} title={goal.name}><MapPin /></span>}
          {me?.ball && <span className="map-ball" style={at(me.ball.x, me.ball.z)} title="Your ball" />}
          {[...now].sort((a, b) => +a.you - +b.you).map((p) => <span key={p.id} className={`map-who ${p.you ? 'you' : ''}`} style={at(p.x, p.z)}><i style={{ background: color(p.id, p.you), transform: `rotate(${p.yaw + (turn ? 90 : 0)}deg)` }} />{(p.you || !me || Math.hypot(p.x - me.x, p.z - me.z) * fit > 30) && <b>{p.you ? 'You' : nameOf(p.id)}</b>}</span>)}
        </div></div>
        <footer className="map-foot">
          <p>{going ? 'Click anywhere to go there. You are always set down on safe ground.' : goal ? <><b>{goal.name}</b>, {farText(Math.hypot(goal.x - (me?.x ?? 0), goal.z - (me?.z ?? 0)))} away. Follow the yellow mark.</> : 'Click the map or a hole number to pin it. A yellow mark then shows the way.'}</p>
          <div className="row">{goal && !going && <button className="btn" onClick={() => mark(null)}>Remove the pin</button>}{mine && !going && <button className="btn" onClick={() => mark(mine.strokes ? { ...mine.lie, name: 'Your ball' } : { ...nearestTee(mine.hole, me?.x ?? 0, me?.z ?? 0), name: `Tee ${CARDS[mine.hole].n}` })}>Pin {mine.strokes ? 'my ball' : `hole ${CARDS[mine.hole].n}`}</button>}{boss && <button className="btn" aria-pressed={going} onClick={() => setGoing(!going)}>{going ? 'Back to pinning' : 'Teleport'}</button>}</div>
          {boss && going && others.length > 0 && <ul className="warps">{others.map((p) => <li key={p.id}><i style={{ background: p.color }} /><b>{p.name}</b><button className="btn" onClick={() => { game.warp({ who: p.id }); close(); }}>Go to them</button><button className="btn" onClick={() => { game.warp({ bring: p.id }); close(); }}>Bring here</button></li>)}</ul>}
        </footer>
      </div>
    </div>
  );
}
