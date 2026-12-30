/** Pictures of every course, taken in the game itself. The first is the one a course is known by. */
import { CARDS, SITES, type SiteId } from '../../shared/course';

/** The holes to show, by their number on the card. */
const SHOWN: readonly (readonly number[])[] = [[17, 5, 3, 18, 12, 15], [18, 7, 4, 5, 8, 10], [13, 12, 16, 11, 15, 1]];
const SMALL = import.meta.glob<string>('../assets/sights/*-s.webp', { eager: true, query: '?url', import: 'default' });
/** The preview is one file, so it makes do with the small ones. */
const LARGE: Record<string, string> = import.meta.env.VITE_SOLO === '1' ? {} : import.meta.glob<string>(['../assets/sights/*.webp', '!../assets/sights/*-s.webp'], { eager: true, query: '?url', import: 'default' });
export interface Sight { hole: number; name: string; par: number; length: number; small: string; large: string }
export const sightsOf = (site: SiteId): Sight[] => SHOWN[site].map((n) => { const c = CARDS[SITES[site].first + n - 1], small = SMALL[`../assets/sights/${site}-${n}-s.webp`]; return { hole: n, name: c.name, par: c.par, length: c.length, small, large: LARGE[`../assets/sights/${site}-${n}.webp`] ?? small }; });
