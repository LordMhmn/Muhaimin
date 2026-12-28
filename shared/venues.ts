import { COURSE, courseOf, siteOn, type Route } from './course';
import { RANGE, type Venue, type VenueId } from './venue';
export const VENUES: Record<VenueId, Venue> = { range: RANGE, course: COURSE };
/** The very course a round over these holes is played on. */
export const venueOf = (id: VenueId, route: Route): Venue => (id === 'course' ? courseOf(siteOn(route)).COURSE : RANGE);
export const venueId = (v: unknown): VenueId => (v === 'course' ? 'course' : 'range');
