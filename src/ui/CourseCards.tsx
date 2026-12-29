import { SITES, type SiteId } from '../../shared/course';
import { Crest } from './Crest';

/** The three courses to choose from, each under its own emblem. */
export function CourseCards({ site, pick }: { site: SiteId; pick: (s: SiteId) => void }) {
  return <div className="course-cards" role="radiogroup" aria-label="Course">{SITES.map((s, i) => <button type="button" key={s.name} role="radio" aria-checked={site === i} onClick={() => pick(i as SiteId)}><Crest site={i as SiteId} /><b>{s.name}</b></button>)}</div>;
}
