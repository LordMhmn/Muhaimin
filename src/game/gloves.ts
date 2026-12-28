/** Gloves: which hand each is on, and the pattern sewn into it. */
import type { Outfit } from '../../shared/protocol';
import type { Hand } from '../../shared/swing';
import { rgb, type RGB } from './body';

export interface Glove { base: RGB; second: RGB; /** The tab that closes it over the wrist. */ tab: RGB; at: (along: number, x: number, y: number, z: number) => RGB }
type Paint = (p: { along: number; x: number; y: number; z: number }) => boolean;
const cell = (v: number, s: number) => v - Math.round(v / s) * s;
const PAINT: Record<Outfit['gloveStyle'], Paint> = {
  plain: () => false, cuff: ({ along }) => along < 0.03, stripe: ({ along }) => along > 0.012 && (along * 1000) % 17 < 6,
  // Fronds either side of a stalk.
  palm: ({ along, x, z }) => { const side = Math.abs(cell(x + z, 0.05)), v = (along + side * 0.7) * 1000; return side < 0.0022 || (v % 13 < 5 && side < 0.02); },
  dot: ({ x, y, z }) => { const s = 0.0125, row = Math.round(y / s), o = row % 2 ? s / 2 : 0; return Math.hypot(cell(x + o, s), cell(y, s), cell(z + o, s)) < 0.0043; },
};
/** What the lead hand (nearer the target) and the trail hand wear. A right-hander leads with the left. */
export function glovesOn(o: Outfit, hand: Hand): [Glove | null, Glove | null] {
  const lead = hand === 'right' ? 'left' : 'right'; if (o.glove === 'none' || !o.glove) return [null, null];
  const base = rgb(o.gloveColour), second: RGB = o.gloveTrim ? rgb(o.gloveTrim) : base[0] + base[1] + base[2] > 1 ? [0.035, 0.05, 0.075] : [0.82, 0.82, 0.79], style = PAINT[o.gloveStyle] ?? PAINT.plain, g: Glove = { base, second, tab: o.gloveTrim || o.gloveStyle !== 'plain' ? second : base.map((v) => v * 0.86) as RGB, at: (along, x, y, z) => (style({ along, x, y, z }) ? second : base) };
  return [o.glove === 'both' || o.glove === lead ? g : null, o.glove === 'both' || o.glove !== lead ? g : null];
}
/** Colour of the band at the wrist. */
export const cuffOf = (g: Glove): RGB => g.at(0.004, 0.02, 0.016, 0.02);
