import { useEffect, useState } from 'react';
import { ROUTES, SITES, cardOf, siteOn, type Route } from '../../shared/course';
import { SKIES } from '../../shared/sky';
import { Crest } from './Crest';
import { getState } from '../store';
import { far, farUnit } from '../units';

const TIPS = [
  '“Plays” counts the climb or the drop for you. The wind is left to you.',
  'The fringe round a green is mown short. From there you can putt.',
  'Turn the loft down to keep the ball under the wind.',
  'Look at a putt from behind the hole as well. The slope shows better from there.',
  'The yardage book gives the front and the back of the green, not only the flag.',
];

/** What shows while a course is made ready, so that nothing is left to make during play. */
export function Loading({ progress, label, route }: { progress: number; label: string; route?: Route }) {
  const [tip, setTip] = useState(() => Math.floor(Math.random() * TIPS.length));
  useEffect(() => { if (!route) return; const t = setInterval(() => setTip((n) => (n + 1) % TIPS.length), 5000); return () => clearInterval(t); }, [route]);
  const bar = <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}><i style={{ transform: `scaleX(${progress})` }} /></div>;
  if (!route) return <div className="loading"><h1 className="wordmark">Concede</h1>{bar}<p>{label}</p></div>;
  const site = siteOn(route), card = cardOf(route), name = ROUTES[route].name, sky = SKIES.find(([k]) => k === getState().sky)?.[1];
  return (
    <div className={`loading to-course site-${site}`}>
      <div className="go-going"><Crest site={site} /><h1 className="wordmark">{SITES[site].name}</h1><p className="nine">{name === SITES[site].name ? '18 holes' : name}</p>
        <p className="go-facts">Par {card.par}<i />{Math.round(far(card.length)).toLocaleString('en')} {farUnit()}{sky && <><i />{sky}</>}</p></div>
      <div className="go-making">{bar}<p>{label}</p></div>
      <p className="go-tip" key={tip}>{TIPS[tip]}</p>
    </div>
  );
}
