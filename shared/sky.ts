/** The weather of a round. It is chosen with the tee time, the same for everybody in the game, and unlike the tee time it does change the ball: through the wind, and through wet ground. */
export const SKIES = [['sunny', 'Sunny', 'A light breeze and firm, quick turf.'], ['cloudy', 'Cloudy', 'Soft light and a steady breeze.'], ['misty', 'Misty', 'Hardly any wind, and not much to see.'], ['windy', 'Windy', 'A strong wind. Allow for it on every shot.'], ['rain', 'Rain', 'Wet turf: a little less carry, less run, slower greens.'], ['storm', 'Rain and wind', 'Strong wind, wet turf and slow greens.']] as const;
export type Sky = (typeof SKIES)[number][0];
/** `blow` is how much stronger the wind is than on an ordinary day; `wet` is how wet the ground and the air are, 0 to 1. */
const LAWS: Record<Sky, { blow: number; wet: number }> = { sunny: { blow: 1, wet: 0 }, cloudy: { blow: 1.15, wet: 0 }, misty: { blow: 0.5, wet: 0.35 }, windy: { blow: 1.8, wet: 0 }, rain: { blow: 1.15, wet: 1 }, storm: { blow: 1.7, wet: 1 } };
export const lawOf = (s: Sky) => LAWS[s];
export const cleanSky = (s: unknown): Sky | 'any' => (s === 'any' ? 'any' : SKIES.find(([k]) => k === s)?.[0] ?? 'sunny');
export const skyName = (s: Sky): string => SKIES.find(([k]) => k === s)![1];
export const raining = (s: Sky): boolean => s === 'rain' || s === 'storm';
/** Turns "surprise me" into some weather. */
export const settled = (s: Sky | 'any', r: () => number = Math.random): Sky => (s === 'any' ? SKIES[Math.floor(r() * SKIES.length)][0] : s);
/** Cobble Cove: the cliffs from the 4th to the 10th, and the 17th and 18th, stand open to the ocean. */
const HEAD = [1.05, 1.05, 1.08, 1.2, 1.18, 1.34, 1.5, 1.42, 1.38, 1.32, 1.15, 1.1, 1.12, 1.14, 1.05, 1.08, 1.34, 1.4];
/** Magnolia National: sheltered by the pines, but the wind swirls down the valley at the creek. */
/** Auldhaven: flat and bare from end to end, worst round the loop by the estuary, a little shelter by the town. */
const AULD = [1.1, 1.14, 1.2, 1.22, 1.25, 1.28, 1.36, 1.4, 1.34, 1.36, 1.44, 1.32, 1.26, 1.24, 1.2, 1.18, 1.14, 1.08];
/** Heron Lagoon: the breeze comes and goes among the trees, and swirls where the water opens up, most of all round the island. */
const LAGOON = [1, 1.06, 1, 1.02, 1.04, 0.95, 1.08, 1, 0.96, 1.04, 1.06, 1, 1.12, 1.08, 0.96, 1.16, 1.24, 1.2];
/** Longleaf Sands: the wind is up in the needles; only the high ground in the middle feels it. */
const SANDS = [1, 0.98, 0.96, 0.94, 1, 0.94, 0.98, 1.02, 0.96, 1, 0.98, 1, 1.04, 1.02, 0.98, 1.06, 1, 1.04];
const PINES = [1, 1.02, 0.98, 1.05, 0.96, 1, 0.92, 1, 1, 0.94, 1.08, 1.24, 1.06, 1, 1.05, 1.08, 1, 0.92];
/** How exposed a hole is: the front nine lies between the hills, the back nine along the sea, and its last three holes out on the point catch the most. */
/** Steelmoor: bare hilltops, so the wind gets at every hole. */
const STEEL = [1.02, 1.04, 1.1, 1.08, 1.04, 1.04, 1.02, 1.02, 1.08, 1.08, 1.02, 1.08, 1, 1.08, 1.12, 1.1, 1.08, 1.12];
export const exposed = (hole: number): number => (hole >= 108 ? STEEL[hole - 108] : hole >= 90 ? SANDS[hole - 90] : hole >= 72 ? LAGOON[hole - 72] : hole >= 54 ? AULD[hole - 54] : hole >= 36 ? PINES[hole - 36] : hole >= 18 ? HEAD[hole - 18] : hole < 9 ? 1 : 1.08 + [0, 0, 0.02, 0.04, 0.06, 0.12, 0.22, 0.3, 0.38][Math.min(8, hole - 9)]);
