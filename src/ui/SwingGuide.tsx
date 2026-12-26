import { useEffect, useRef } from 'react';
import type { Game } from '../game/Game';
import { useStore } from '../store';

/** Follows the drag: a level track, a full-backswing mark, and the size of the swing so far. Updated directly for zero lag. */
export function SwingGuide({ game }: { game: Game }) {
  const root = useRef<SVGSVGElement>(null), fill = useRef<SVGLineElement>(null), track = useRef<SVGLineElement>(null), dot = useRef<SVGCircleElement>(null), full = useRef<SVGGElement>(null), text = useRef<SVGTextElement>(null);
  const watching = useStore((s) => s.watching), shots = useStore((s) => s.shots), phase = useStore((s) => s.phase), tool = useStore((s) => s.tool), practice = useStore((s) => s.practice), rehearsal = useStore((s) => s.rehearsal), hand = useStore((s) => s.profile.hand);

  useEffect(() => {
    const line = (el: SVGLineElement | null, x1: number, y1: number, x2: number, y2: number) => { el?.setAttribute('x1', `${x1}`); el?.setAttribute('y1', `${y1}`); el?.setAttribute('x2', `${x2}`); el?.setAttribute('y2', `${y2}`); };
    game.onGesture = (g) => {
      const svg = root.current; if (!svg) return;
      svg.dataset.on = g ? '1' : '0';
      if (!g) return;
      // The ball is where the drag began; the mark is a full backswing.
      const dir = hand === 'right' ? 1 : -1, end = g.x0 + dir * g.full, p = Math.round(g.size * 100);
      line(track.current, g.x0, g.y0, end, g.y0);
      line(fill.current, g.x0, g.y0, g.x, g.y);
      dot.current?.setAttribute('cx', `${g.x}`); dot.current?.setAttribute('cy', `${g.y}`);
      full.current?.setAttribute('transform', `translate(${end} ${g.y0})`);
      svg.dataset.zone = g.struck ? 'hit' : p > 106 ? 'over' : g.forward ? 'in' : 'back';
      if (g.struck) return;
      const t = text.current!;
      t.textContent = p < 4 ? '' : practice ? `${p}%  ·  about ${Math.round(game.estimate(g.size))} m` : `${p}%`;
// A fixed spot in the eye line, clear of the ball, the club and the hand.
      t.setAttribute('x', `${svg.clientWidth / 2}`); t.setAttribute('y', `${Math.max(100, svg.clientHeight * 0.24)}`);
    };
    return () => { game.onGesture = null; };
  }, [game, hand, practice]);

  return (
    <>
      <svg ref={root} className="guide" aria-hidden="true">
        <line ref={track} className="g-track" />
        <line ref={fill} className="g-fill" />
        <g ref={full}><line y1="-16" y2="16" className="g-mark" /><text y="-24" className="g-label">Full</text></g>
        <circle ref={dot} r="15" className="g-dot" />
        <text ref={text} className="g-power" />
      </svg>
      {(practice ? !rehearsal : shots < 2) && !watching && tool === 'none' && phase === 'address' && (
        <div className={`hint ${hand}`}>
          <div className="hint-track"><i /></div>
          {practice
            ? <p><b>Practice swing.</b> Pull back {hand === 'right' ? 'right' : 'left'} and swipe through. Nothing is hit; you see the path and how far it would go.</p>
            : <p><b>Pull back {hand === 'right' ? 'right' : 'left'} for power, then swipe {hand === 'right' ? 'left' : 'right'} through the ball.</b> It is hit as you pass through. Let go early to start again. Drag the view above to aim.</p>}
        </div>
      )}
    </>
  );
}
