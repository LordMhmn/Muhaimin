import { HOLES, ROUTES, SITES, type Route, type SiteId } from '../../shared/course';

const W = 116, H = 58;
/** The holes of a course as a few strokes, drawn from the real ones: greens as dots, and the holes that are not being played fainter. */
const drawn = new Map<SiteId, { d: string; at: [number, number] }[]>();
function plan(site: SiteId) {
  const had = drawn.get(site); if (had) return had;
  const lines = HOLES.slice(site * 18, site * 18 + 18).map((h) => { if (h.line) return h.line; let [x, d] = h.start, a = (h.heading * Math.PI) / 180; const l: [number, number][] = [[x, d]];
    for (const [far, turn] of h.bends) for (let k = 0, n = Math.max(1, Math.ceil(far / 25)); k < n; k++) { a += ((turn / n) * Math.PI) / 180; x += (Math.sin(a) * far) / n; d += (Math.cos(a) * far) / n; l.push([x, d]); } return l; });
  // Turned so that the long way of the land lies across the card.
  const all = lines.flat(), span = (i: 0 | 1) => { const v = all.map((p) => p[i]); return [Math.min(...v), Math.max(...v)] as const; }, [x0, x1] = span(0), [d0, d1] = span(1), tall = d1 - d0 > x1 - x0, w = tall ? d1 - d0 : x1 - x0, h = tall ? x1 - x0 : d1 - d0, k = Math.min((W - 12) / w, (H - 12) / h);
  const put = ([x, d]: [number, number]): [number, number] => { const u = tall ? d - d0 : x - x0, v = tall ? x - x0 : d1 - d; return [Math.round(((W - w * k) / 2 + u * k) * 10) / 10, Math.round(((H - h * k) / 2 + v * k) * 10) / 10]; };
  const out = lines.map((l) => { const p = l.map(put); return { d: `M${p.map((q) => q.join(' ')).join('L')}`, at: p[p.length - 1] }; }); drawn.set(site, out); return out;
}
export function CourseArt({ site, route }: { site: SiteId; route?: Route }) {
  const r = route && ROUTES[route]; return <svg className="course-art" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">{plan(site).map((h, i) => { const n = site * 18 + i, off = r && (n < r.first || n > r.last); return <g key={i} className={off ? 'off' : ''}><path d={h.d} /><circle cx={h.at[0]} cy={h.at[1]} r="1.900" /></g>; })}</svg>;
}
/** The three courses to choose from. */
export function CourseCards({ site, route, pick }: { site: SiteId; /** The holes being played, if any. */ route?: Route; pick: (s: SiteId) => void }) {
  return <div className="course-cards" role="radiogroup" aria-label="Course">{SITES.map((s, i) => <button type="button" key={s.name} role="radio" aria-checked={site === i} onClick={() => pick(i as SiteId)}><CourseArt site={i as SiteId} route={site === i ? route : undefined} /><b>{s.name}</b></button>)}</div>;
}
