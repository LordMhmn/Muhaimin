/** Saved bags. Kept on this device, and with the account for whoever has one. */
import { cleanBags, type SavedBag } from '../../shared/copybag';
import { getState, persist, setState } from '../store';
import { keep } from './account';

const put = (bags: SavedBag[]) => { setState({ bags }); persist('palmera.bags', bags); };
export function saveBags(l: SavedBag[]): void { const bags = cleanBags(l); put(bags); keep({ bags }); }
/** On signing in. A new account takes along what was saved on the device. */
export function takeBags(theirs: SavedBag[] | null | undefined): void { if (theirs) put(cleanBags(theirs)); else { const { bags } = getState(); if (bags.length) keep({ bags }); } }
