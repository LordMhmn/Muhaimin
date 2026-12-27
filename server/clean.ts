/** Nothing from a browser is taken at its word. */
import { cleanName, type Look } from '../shared/account';
import { CART_COLOURS, type Profile } from '../shared/protocol';
import { dressed, plain } from '../shared/wardrobe';

export function cleanLook(v: unknown): Look {
  const o = (v ?? {}) as Partial<Look>;
  return { hand: o.hand === 'left' ? 'left' : 'right', cartColour: CART_COLOURS.find((c) => c === o.cartColour) ?? 'white', outfit: dressed(o.outfit) };
}
/** Guests choose only whether they play as a man or a woman; the wardrobe comes with an account. */
export const cleanProfile = (v: unknown, member: boolean): Profile => {
  const look = cleanLook(v), { figure, shirt, skin } = look.outfit;
  return { ...look, ...(member ? {} : { outfit: plain(figure, shirt, skin), cartColour: 'white' as const }), name: cleanName((v as Partial<Profile> | null)?.name) || 'Golfer' };
};
