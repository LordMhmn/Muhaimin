export type QualityLevel = 'low' | 'medium' | 'high';

export interface Quality {
  level: QualityLevel;
  maxPixelRatio: number;
  terrainStep: number;
  shadowMap: number;
  treeShadow: number;
  grassBlades: number;
  shrubs: number;
  canopy: number;
  skySize: number;
  avatarShadows: boolean;
  /** Shade in corners, sunbeams and a high-range picture: samples per pixel and looks per spot. */ post: { samples: number; taps: number } | null;
  /** Mirrored lakes: how often redrawn, and at what share of the size. */ mirror: { every: number; scale: number } | null;
  softShadow: number; motes: number;
}

export const QUALITY: Record<QualityLevel, Quality> = {
  low: { level: 'low', maxPixelRatio: 1.5, terrainStep: 2, shadowMap: 1024, treeShadow: 1024, grassBlades: 2600, shrubs: 0.45, canopy: 0.35, skySize: 512, avatarShadows: true, post: null, mirror: null, softShadow: 5, motes: 90 },
  medium: { level: 'medium', maxPixelRatio: 1.75, terrainStep: 1.5, shadowMap: 1536, treeShadow: 2048, grassBlades: 6000, shrubs: 0.62, canopy: 0.5, skySize: 768, avatarShadows: true, post: { samples: 2, taps: 8 }, mirror: { every: 3, scale: 0.35 }, softShadow: 8, motes: 200 },
  high: { level: 'high', maxPixelRatio: 2, terrainStep: 1, shadowMap: 2048, treeShadow: 4096, grassBlades: 12000, shrubs: 1, canopy: 1, skySize: 1024, avatarShadows: true, post: { samples: 4, taps: 14 }, mirror: { every: 1, scale: 0.5 }, softShadow: 14, motes: 380 },
};

/** The middle level as phones and tablets draw it: they heat up and slow down, so no second drawing of the scene in the lakes, and a lighter finish. */
const POCKET: Quality = { ...QUALITY.medium, maxPixelRatio: 1.5, shadowMap: 1024, grassBlades: 4000, shrubs: 0.5, canopy: 0.4, post: { samples: 2, taps: 5 }, mirror: null, softShadow: 6, motes: 120 };
export const qualityOf = (level: QualityLevel, touch = matchMedia('(pointer: coarse)').matches): Quality => (level === 'medium' && touch ? POCKET : QUALITY[level]);

const LEARNED = 'palmera.tier.2';

/**
 * How much a device can take, from the name of its graphics chip. Real graphics cards and Apple's computer chips get
 * everything; chips built into ordinary laptops and most phones get the middle; old or weak ones the lightest.
 */
export function rate(gpu: string, touch: boolean, cores: number, memory: number): QualityLevel {
  const g = gpu.toLowerCase(), n = (r: RegExp) => Number(g.match(r)?.[1] ?? 0);
  if (/swiftshader|llvmpipe|software|basic render/.test(g)) return 'low';
  if (touch) {
    const adreno = n(/adreno[^0-9]*(\d{3})/), mali = n(/mali-g(\d+)/); // phones heat up, so even the best start in the middle
    if (adreno) return adreno >= 640 ? 'medium' : 'low'; if (/immortalis|xclipse/.test(g)) return 'medium'; if (mali) return (mali >= 76 && mali < 100) || mali >= 610 ? 'medium' : 'low'; if (/mali|powervr/.test(g)) return 'low';
    if (/apple/.test(g)) return 'medium'; return cores >= 6 && memory > 4 ? 'medium' : 'low';
  }
  if (/apple/.test(g)) return 'high';
  if (/geforce|nvidia|quadro|rtx/.test(g)) { const c = n(/(?:rtx|gtx|geforce)[^0-9]*(\d{3,4})/); if (/rtx|quadro/.test(g)) return 'high'; if (/ mx ?\d/.test(g)) return 'medium'; return c >= 1050 || (c >= 970 && c < 1000) ? 'high' : c >= 700 || !c ? 'medium' : 'low'; }
  if (/arc\b.*\b[ab]\d{3}/.test(g)) return 'high';
  if (/radeon|amd/.test(g)) { const c = n(/rx (?:vega )?(\d{2,4})/); return c >= 5000 || (c >= 470 && c < 1000) || /rx vega (56|64)|radeon pro|radeon vii/.test(g) ? 'high' : 'medium'; }
  if (/intel/.test(g)) return /iris|xe\b|arc/.test(g) || (/uhd/.test(g) && cores >= 8) ? 'medium' : 'low';
  return cores >= 8 && memory >= 8 ? 'medium' : 'low';
}
function chip(): string {
  try {
    const gl = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' }); if (!gl) return ''; const ext = /firefox/i.test(navigator.userAgent) ? null : gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); gl.getExtension('WEBGL_lose_context')?.loseContext(); return name;
  } catch { return ''; }
}
let found: QualityLevel | null = null;
/** The level this device starts on when graphics are left on Auto. */
export function detectQuality(): QualityLevel {
  if (found) return found;
  try { const l = localStorage.getItem(LEARNED); if (l === 'low' || l === 'medium') return found = l; } catch { /* private mode */ }
  return found = rate(chip(), matchMedia('(pointer: coarse)').matches, navigator.hardwareConcurrency || 4, (navigator as { deviceMemory?: number }).deviceMemory ?? 8);
}
/** Remember that this device needs a lighter scene. Returns false if it is already on the lightest. */
export function learnLighter(from: QualityLevel): boolean {
  if (from === 'low') return false;
  try { localStorage.setItem(LEARNED, from === 'high' ? 'medium' : 'low'); } catch { return false; }
  return true;
}

/** Trades resolution for frame rate while playing, so slower devices stay smooth. */
export class AdaptiveResolution {
  private ema = 16.7;
  private cooldown = 2.5;
  scale = 1;
  private struggling = 0;
  /** `giveUp` fires once if even the lowest resolution stays under ~35 fps. */
  constructor(private apply: (scale: number) => void, private giveUp: () => void) {}
  /** `moving`: riding a cart. Changing the size of the picture costs a skipped frame, so then it only goes down, and rarely. */
  tick(dt: number, moving = false): void {
    if (dt > 0.25) return; // tab switch, not a slow frame
    this.ema += (dt * 1000 - this.ema) * 0.05;
    this.cooldown -= dt;
    if (this.scale < 0.6 && this.ema > 28) { this.struggling += dt; if (this.struggling > 8) { this.struggling = -1e9; this.giveUp(); } }
    if (this.cooldown > 0) return;
    if (this.ema > 21 && this.scale > 0.55) this.set(this.scale - (moving ? 0.2 : 0.12), moving ? 5 : 1.5);
    else if (!moving && this.ema < 14 && this.scale < 1) this.set(this.scale + 0.06);
  }
  private set(s: number, rest = 1.5) {
    this.scale = Math.min(1, Math.max(0.5, s));
    this.cooldown = rest;
    this.apply(this.scale);
  }
}
