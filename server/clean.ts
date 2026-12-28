/** Nothing from a browser is taken at its word. */
import { cleanName, type Look } from '../shared/account';
import { CART_COLOURS, type Profile } from '../shared/protocol';
import { cleanKit } from '../shared/gear';
import { allowed, allowedKit, allowedStuff, cleanStuff, itemId, owns } from '../shared/shop';
import { dressed, starter } from '../shared/wardrobe';

/** The two colours carts came in before there was a shop. */
export const OLD_PAINT = { green: '#1d4a35', navy: '#20355e' } as const;
/** `items` is what the account owns; anything else goes back on the shelf. */
export function cleanLook(v: unknown, items: readonly string[]): Look {
  const o = (v ?? {}) as Partial<Look>;
  const paint = CART_COLOURS.find((c) => c === o.cartColour) ?? 'white';
  return { hand: o.hand === 'left' ? 'left' : 'right', cartColour: paint === 'white' || owns(items, itemId('paint', 'paint', OLD_PAINT[paint])) ? paint : 'white', stuff: allowedStuff(cleanStuff(o.stuff), items), outfit: allowed(dressed(o.outfit), items), kit: allowedKit(cleanKit(o.kit), items) };
}
/** Guests choose only whether they play as a man or a woman; the wardrobe and the shop come with an account. */
export const cleanProfile = (v: unknown, items: readonly string[] | null): Profile => {
  const look = cleanLook(v, items ?? []), { figure, skin } = look.outfit;
  return { ...look, ...(items ? {} : { outfit: starter(figure, skin), cartColour: 'white' as const, kit: {}, stuff: {} }), name: cleanName((v as Partial<Profile> | null)?.name) || 'Golfer' };
};
