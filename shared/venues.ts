import { COURSE } from './course';
import { RANGE, type Venue, type VenueId } from './venue';
export const VENUES: Record<VenueId, Venue> = { range: RANGE, course: COURSE };
export const venueId = (v: unknown): VenueId => (v === 'course' ? 'course' : 'range');
