/** Nothing from a browser is taken at its word. */
import { cleanName, type Look } from '../shared/account';
import { CART_COLOURS, type Outfit, type Profile } from '../shared/protocol';

const colour = (v: unknown, fallback: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : fallback);
export function cleanLook(v: unknown): Look {
  const o = (v ?? {}) as Partial<Look>, outfit = (o.outfit ?? {}) as Partial<Outfit>;
  return {
    hand: o.hand === 'left' ? 'left' : 'right', cartColour: CART_COLOURS.find((c) => c === o.cartColour) ?? 'white',
    outfit: {
      shirt: colour(outfit.shirt, '#f4f1e6'), trousers: colour(outfit.trousers, '#2c3a4a'), cap: colour(outfit.cap, '#f4f1e6'), skin: colour(outfit.skin, '#c68e64'),
      figure: outfit.figure === 'female' ? 'female' : 'male', hair: colour(outfit.hair, '#2b1d17'),
    },
  };
}
export const cleanProfile = (v: unknown): Profile => ({ ...cleanLook(v), name: cleanName((v as Partial<Profile> | null)?.name) || 'Golfer' });
