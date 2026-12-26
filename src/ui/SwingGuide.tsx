import { useEffect, useRef } from 'react';
import type { Game } from '../game/Game';
import { useStore } from '../store';

/** Follows the drag: a level track, a full-swing mark, and the power reached so far. Updated directly for zero lag. */
export function SwingGuide({ game }: { game: Game }) {
  const root = useRef<SVGSVGElement>(null), fill = useRef<SVGLineElement>(null), track = useRef<SVGLineElement>(null), dot = useRef<SVGCircleElement>(null), full = useRef<SVGGElement>(null), text = useRef<SVGTextElement>(null);
  const watching = useStore((s) => s.watching), shots = useStore((s) => s.shots), phase = useStore((s) => s.phase), tool = useStore((s) => s.tool), hand = useStore((s) => s.profile.hand);

  useEffect(() => {
    const line = (el: SVGLineElement | null, x1: number, y1: number, x2: number, y2: number) => { el?.setAttribute('x1', `${x1}`); el?.setAttribute('y1', `${y1}`); el?.setAttribute('x2', `${x2}`); el?.setAttribute('y2', `${y2}`); };
    game.onGesture = (g) => {
      const svg = root.current; if (!svg) return;
      svg.dataset.on = g ? '1' : '0';
      if (!g) return;
      const dir = hand === 'right' ? -1 : 1, end = g.topX + dir * g.full;
      line(track.current, g.topX, g.y0, end, g.y0);
      line(fill.current, g.topX, g.y0, g.x, g.y);
      dot.current?.setAttribute('cx', `${g.x}`); dot.current?.setAttribute('cy', `${g.y}`);
      full.current?.setAttribute('transform', `translate(${end} ${g.y0})`);
      const p = Math.round(g.length * 100);
      svg.dataset.zone = !g.forward ? 'back' : p > 104 ? 'over' : 'in';
      const t = text.current!;
      t.textContent = g.forward ? `${Math.min(p, 115)}%` : g.back > 0.05 ? 'Now swipe through' : '';
      t.setAttribute('x', `${Math.min(Math.max(g.x, 70), innerWidth - 70)}`); t.setAttribute('y', `${Math.max(40, g.y - 44)}`);
    };
    return () => { game.onGesture = null; };
  }, [game, hand]);

  return (
    <>
      <svg ref={root} className="guide" aria-hidden="true">
        <line ref={track} className="g-track" />
        <line ref={fill} className="g-fill" />
        <g ref={full}><line y1="-16" y2="16" className="g-mark" /><text y="-24" className="g-label">Full</text></g>
        <circle ref={dot} r="15" className="g-dot" />
        <text ref={text} className="g-power" />
      </svg>
      {shots < 2 && !watching && tool === 'none' && phase === 'address' && (
        <div className={`hint ${hand}`}>
          <div className="hint-track"><i /></div>
          <p><b>Pull back {hand === 'right' ? 'right' : 'left'}, swipe through {hand === 'right' ? 'left' : 'right'}, let go.</b> Keep it level and smooth. Drag the view above to aim.</p>
        </div>
      )}
    </>
  );
}
