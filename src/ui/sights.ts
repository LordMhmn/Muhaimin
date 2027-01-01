/** Pictures of every course, taken in the game itself. The first is the one a course is known by. */
import { CARDS, SITES, type SiteId } from '../../shared/course';

/** The holes to show, by their number on the card. */
const SHOWN: readonly (readonly number[])[] = [[17, 5, 3, 18, 12, 15], [18, 7, 4, 5, 8, 10], [13, 12, 16, 11, 15, 1], [18, 17, 14, 11, 5, 1], [17, 18, 13, 16, 12, 2], [2, 18, 9, 5, 16, 14], [3, 2, 18, 4, 8, 15]];
const pics = import.meta.glob<string>('../assets/sights/*-s.webp', { eager: true, query: '?url', import: 'default' }), MID = import.meta.glob<string>('../assets/sights/*-m.webp', { eager: true, query: '?url', import: 'default' });
/** The preview is one file, so it makes do without the largest. */
const LARGE: Record<string, string> = import.meta.env.VITE_SOLO === '1' ? {} : import.meta.glob<string>('../assets/sights/*-l.webp', { eager: true, query: '?url', import: 'default' });
export interface Sight { hole: number; name: string; par: number; length: number; /** 960, 1920 and 3200 across: for the row of courses, for phones and plain screens, and for large sharp ones. */ small: string; mid: string; large: string }
export const sightsOf = (site: SiteId): Sight[] => SHOWN[site].map((n) => { const c = CARDS[SITES[site].first + n - 1], at = `../assets/sights/${site}-${n}`, mid = MID[`${at}-m.webp`]; return { hole: n, name: c.name, par: c.par, length: c.length, small: pics[`${at}-s.webp`], mid, large: LARGE[`${at}-l.webp`] ?? mid }; });
/** Whether a screen this big, with this many dots to the point, would show the middle picture stretched. Pictures cover the screen, so a tall one counts by its height. Phones never need more. */
export const wantsLarge = (w: number, h: number, dots: number, phone: boolean): boolean => !phone && Math.max(w, (h * 16) / 9) * Math.min(dots, 2) > 2050;
