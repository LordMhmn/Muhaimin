import type { Outfit } from '../shared/protocol';

export const SHIRTS = ['#e4573d', '#f4f1e6', '#2f6fb5', '#1f7a63', '#f0a93b', '#33343c'];
export const SKINS = ['#f0c9a6', '#d9a57c', '#c68e64', '#9a6743', '#6b4429'];
/** Trousers and cap that suit each shirt. */
const MATCH: Record<string, [string, string]> = {
  '#e4573d': ['#efe7d6', '#fbf8f0'], '#f4f1e6': ['#2c3a4a', '#1f7a63'], '#2f6fb5': ['#efe7d6', '#fbf8f0'],
  '#1f7a63': ['#d8c7a3', '#fbf8f0'], '#f0a93b': ['#2c3a4a', '#fbf8f0'], '#33343c': ['#8d9196', '#e4573d'],
};
export const outfit = (shirt: string, skin: string): Outfit => ({ shirt, skin, trousers: MATCH[shirt][0], cap: MATCH[shirt][1] });
const any = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
/** First-time visitors arrive in different colours, so a new group is easy to tell apart. */
export const randomOutfit = () => outfit(any(SHIRTS), any(SKINS));
