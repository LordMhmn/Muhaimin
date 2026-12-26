import type { Figure, Outfit } from '../shared/protocol';

export interface Look { name: string; shirt: string; /** Trousers for him, skirt for her. */ bottom: string }
const BURGUNDY = '#6a1634', NAVY = '#1b2850', BLACK = '#17171a', CREAM = '#ece4d6', GREY = '#8b8d91', WHITE = '#f6f5f1';
/** The outfits on the character sheet. */
export const LOOKS: Record<Figure, Look[]> = {
  male: [{ name: 'Burgundy', shirt: BURGUNDY, bottom: WHITE }, { name: 'Navy', shirt: NAVY, bottom: WHITE }, { name: 'Black', shirt: BLACK, bottom: WHITE }, { name: 'Cream', shirt: CREAM, bottom: WHITE }, { name: 'Grey', shirt: GREY, bottom: WHITE }],
  female: [{ name: 'Burgundy', shirt: BURGUNDY, bottom: BLACK }, { name: 'Navy', shirt: NAVY, bottom: WHITE }, { name: 'Cream', shirt: CREAM, bottom: BLACK }, { name: 'Black', shirt: BLACK, bottom: WHITE }, { name: 'Grey', shirt: GREY, bottom: BLACK }],
};
export const SKINS = ['#f0c9a6', '#d9a57c', '#bf8258', '#94603d', '#64402a'];
const HAIR = '#2a1b16', CAP = '#747a84';

export const outfit = (figure: Figure, shirt: string, skin: string): Outfit => {
  const look = LOOKS[figure].find((l) => l.shirt === shirt) ?? LOOKS[figure][0];
  return { figure, shirt: look.shirt, trousers: look.bottom, cap: figure === 'male' ? CAP : WHITE, skin: SKINS.includes(skin) ? skin : SKINS[2], hair: HAIR };
};
const any = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
/** First-time visitors arrive in different colours, so a new group is easy to tell apart. */
export const randomOutfit = () => { const f = any<Figure>(['male', 'female']); return outfit(f, any(LOOKS[f]).shirt, any(SKINS)); };
