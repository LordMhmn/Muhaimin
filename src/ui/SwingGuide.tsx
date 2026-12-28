import { useEffect, useRef, useState } from 'react';
import type { Game } from '../game/Game';
import { SHAPE_PATH, launchAngle } from '../../shared/swing';
import { getState, useStore } from '../store';
import { farText, nearText } from '../units';

/** Follows the drag: a level track, a full-backswing mark, and the size of the swing so far. Updated directly for zero lag. */
export function SwingGuide({ game }: { game: Game }) {
  const root = useRef<SVGSVGElement>(null), fill = useRef<SVGLineElement>(null), track = useRef<SVGLineElement>(null), dot = useRef<SVGCircleElement>(null), full = useRef<SVGGElement>(null), mark = useRef<SVGLineElement>(null), text = useRef<SVGTextElement>(null);
  const watching = useStore((s) => s.watching), shots = useStore((s) => s.shots), phase = useStore((s) => s.phase), tool = useStore((s) => s.tool), practice = useStore((s) => s.practice), rehearsal = useStore((s) => s.rehearsal), mode = useStore((s) => s.mode), aiming = useStore((s) => s.aiming), size = useStore((s) => s.plan?.size ?? 1), hand = useStore((s) => s.profile.hand), shape = useStore((s) => (s.club === 'PT' ? 'Straight' : s.shape)), loft = useStore((s) => (s.club === 'PT' ? 1 : s.loft)), course = useStore((s) => s.round !== null), watcher = useStore((s) => s.spectating), putt = useStore((s) => s.club === 'PT');

  const [touch] = useState(() => matchMedia('(pointer: coarse)').matches), [walked, setWalked] = useState(false);
  useEffect(() => { if (mode === 'ball') setWalked(true); }, [mode]);

  useEffect(() => {
    const line = (el: SVGLineElement | null, x1: number, y1: number, x2: number, y2: number) => { el?.setAttribute('x1', `${x1}`); el?.setAttribute('y1', `${y1}`); el?.setAttribute('x2', `${x2}`); el?.setAttribute('y2', `${y2}`); };
    game.onGesture = (raw) => {
      const svg = root.current; if (!svg) return;
      svg.dataset.on = raw ? '1' : '0';
      if (!raw) return;
      // Under a finger none of it could be seen, so all of it is drawn above the hand. The stroke itself is still measured where the finger is.
      const lift = raw.touch ? Math.min(92, Math.max(0, raw.y0 - (course ? 150 : 128))) : 0, g = { ...raw, y0: raw.y0 - lift, y: raw.y - lift }; svg.dataset.touch = raw.touch ? '1' : '0';
      // The ball is where the drag began; the mark is a full backswing.
      const dir = hand === 'right' ? 1 : -1, reach = g.full * Math.cos((SHAPE_PATH[shape] * Math.PI) / 180), end = g.x0 + dir * reach, p = Math.round(g.size * 100), shown = Math.min(p, 105);
      // A planned curve tilts the track: follow it back and through, and the club travels along the line that makes that shape.
      const tilt = Math.tan((SHAPE_PATH[shape] * Math.PI) / 180), ey = g.y0 + tilt * reach;
      line(track.current, g.x0 - dir * g.full * 0.45, g.y0 - tilt * g.full * 0.45, end, ey);
      // The size of swing chosen while aiming.
      const m = g.x0 + dir * reach * size; { const my = g.y0 + tilt * reach * size; line(mark.current, m, my - 11, m, my + 11); } mark.current!.style.display = size < 0.97 ? '' : 'none';
      line(fill.current, g.x0, g.y0, g.x, g.y);
      dot.current?.setAttribute('cx', `${g.x}`); dot.current?.setAttribute('cy', `${g.y}`);
      full.current?.setAttribute('transform', `translate(${end} ${ey})`);
      svg.dataset.zone = g.struck ? 'hit' : p > 106 ? 'over' : g.forward ? 'in' : 'back';
      if (g.struck) return;
      const t = text.current!;
      t.textContent = p < 4 ? '' : putt ? `${shown}%  ·  rolls ${nearText(game.estimate(g.size))}` : practice ? `${shown}%  ·  about ${farText(game.estimate(g.size))}` : [`${shown}%`, ...(shape === 'Straight' ? [] : [shape]), ...(loft === 1 ? [] : [`${Math.round(launchAngle(getState().club, loft))}°`])].join('  ·  ');
// A fixed spot in the eye line, clear of the ball, the club and the hand.
      if (raw.touch) { const half = t.getComputedTextLength() / 2 + 14; t.setAttribute('x', `${Math.min(svg.clientWidth - half, Math.max(half, g.x))}`); t.setAttribute('y', `${Math.max(30, Math.min(g.y, ey, g.y0) - 38)}`); return; }
      t.setAttribute('x', `${svg.clientWidth / 2}`); t.setAttribute('y', `${Math.max(course ? 142 : 100, svg.clientHeight * 0.24)}`);
    };
    return () => { game.onGesture = null; };
  }, [game, hand, practice, size, shape, loft, putt, course]);

  const driving = useStore((s) => s.seat) === 'me', [drove, setDrove] = useState(false);
  useEffect(() => { if (!driving || drove) return; const t = setTimeout(() => setDrove(true), 9000); return () => clearTimeout(t); }, [driving, drove]);

  return (
    <>
      <svg ref={root} className="guide" aria-hidden="true">
        <line ref={track} className="g-track" />
        <line ref={fill} className="g-fill" />
        <g ref={full}><line y1="-16" y2="16" className="g-mark" /><text y="-24" className="g-label">Full</text></g>
        <line ref={mark} className="g-target" />
        <circle ref={dot} r="15" className="g-dot" />
        <text ref={text} className="g-power" />
      </svg>
      {driving && !drove && !watching && tool === 'none' && (
        <div className="hint walk">{touch ? <p><b>Drive with the left thumb.</b> Hold Boost to go faster.</p> : <p><b>W A S D to drive, hold Shift for a boost.</b> Space brakes, C gets you out.</p>}</div>
      )}
      {mode === 'walk' && !driving && !walked && !watching && tool === 'none' && (
        <div className="hint walk">{touch
          ? <p><b>Walk with the left thumb, look around with the right.</b> {watcher ? 'You are here to watch.' : course ? 'Tap the button at your ball to play it.' : 'Put a ball down anywhere on the grass to start hitting.'}</p>
          : <p><b>W A S D to walk, mouse to look, C to drive a cart.</b> {watcher ? 'Press G to go to the golfers.' : course ? 'Press F at your ball to play it, or G to go straight there.' : 'Press F to put a ball down on the ring.'} Tab frees the pointer.</p>}</div>
      )}
      {mode === 'ball' && !aiming && (practice ? !rehearsal : shots < 2) && !watching && tool === 'none' && phase === 'address' && (
        <div className={`hint ${hand}`}>
          <div className="hint-track"><i /></div>
          {practice
            ? <p><b>Practice swing.</b> Pull back {hand === 'right' ? 'right' : 'left'} and swipe through. Nothing is hit; you see the path and how far it would go.</p>
            : <p><b>Pull back {hand === 'right' ? 'right' : 'left'} for power, then swipe {hand === 'right' ? 'left' : 'right'} through the ball.</b> It is hit as you pass through. Let go early to start again. {touch ? 'Hold the aim button' : 'Hold Space'} to look at the target and move it.{shape !== 'Straight' && ` Follow the tilted line to ${shape.toLowerCase()} it.`}</p>}
        </div>
      )}
    </>
  );
}
