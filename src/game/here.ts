import { RANGE, type Venue } from '../../shared/venue';
/** The venue on screen. One at a time, so everything drawn can ask without passing it around. */
export const here: { venue: Venue } = { venue: RANGE };
export const floorOf = (x: number, z: number) => here.venue.height(x, z);
