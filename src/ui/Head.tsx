import type { Outfit } from '../../shared/protocol';
import type { Game } from '../game/Game';
import { Picture } from './Goods';
import { Person } from './icons';

/** Somebody's face in a round frame, as they are dressed now. A dot says they are here. */
export function Head({ game, outfit, size = 40, online }: { game: Game; outfit: Outfit | null | undefined; size?: number; online?: boolean }) {
  return <span className={`head${online === undefined ? '' : online ? ' here' : ' gone'}`} style={{ '--d': `${size}px` } as React.CSSProperties}><span>{outfit ? <Picture key={JSON.stringify(outfit)} game={game} id="portrait" outfit={outfit} /> : <Person />}</span></span>;
}
