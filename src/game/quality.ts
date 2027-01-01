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

/**
 * The three levels as phones and tablets draw them. They heat up and slow down, and have far less memory, so nothing is drawn twice
 * a frame; what sets the levels apart there is how sharp the picture is, how much grows, and the shade and sunbeams.
 */
const POCKET: Record<QualityLevel, Quality> = {
  low: { ...QUALITY.low, maxPixelRatio: 1.1, shadowMap: 768, grassBlades: 1500, shrubs: 0.35, canopy: 0.25, motes: 50 },
  medium: { ...QUALITY.medium, maxPixelRatio: 1.5, shadowMap: 1024, grassBlades: 4000, shrubs: 0.5, canopy: 0.4, post: { samples: 2, taps: 5 }, mirror: null, softShadow: 6, motes: 120 },
  high: { ...QUALITY.high, maxPixelRatio: 2.2, terrainStep: 1.5, shadowMap: 1536, treeShadow: 2048, grassBlades: 8000, shrubs: 0.8, canopy: 0.7, skySize: 768, post: { samples: 4, taps: 10 }, mirror: { every: 4, scale: 0.35 }, softShadow: 10, motes: 220 },
};
export const isPocket = () => matchMedia('(pointer: coarse)').matches;
/** A phone, whichever way it is held, rather than a tablet. */
export const isPhone = () => isPocket() && Math.min(innerWidth, innerHeight) <= 500;
export const qualityOf = (level: QualityLevel, touch = isPocket()): Quality => (touch ? POCKET : QUALITY)[level];

const LEARNED = 'palmera.tier.3';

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

/**
 * After a phone or tablet has lost its graphics: one step lighter for next time, whether the level was found or chosen. Gives what the
 * setting becomes, or null where nothing changes: a computer, or a device already on the lightest. Any level can still be chosen again.
 */
export function afterLoss(setting: QualityLevel | 'auto', level: QualityLevel, touch = isPocket()): QualityLevel | 'auto' | null {
  if (!touch || level === 'low') return null; if (setting === 'auto') return learnLighter(level) ? 'auto' : null; return level === 'high' ? 'medium' : 'low';
}

/**
 * Trades sharpness for frame rate while playing. Changing the size of the picture costs a skipped frame by itself, so it is done in
 * two bold steps rather than many small ones, never in the middle of a swing, and it is taken back where it turns out not to help:
 * on a phone that shows no more than 30 pictures a second to save its battery, or when it is not the picture that takes the time.
 */
export class AdaptiveResolution {
  scale = 1;
  /** As far as it may go. Higher when the player chose the level themselves. */ floor = 0.62;
  private ema = 16.7; private jitter = 0; private rest = 2.5; private from: { ema: number } | null = null; private settling = 0; private locked = 0; private calm = 0; private patience = 12; private struggling = 0; private fails = 0;
  /** `giveUp` fires once if nothing brings it over ~35 pictures a second. */
  constructor(private apply: (scale: number) => void, private giveUp: () => void) {}
  /** A different level: start again from full sharpness. */
  reset(): void { this.scale = 1; this.ema = 16.7; this.jitter = 0; this.rest = 2.5; this.from = null; this.locked = this.calm = this.struggling = this.fails = 0; this.patience = 12; }
  private get steps() { return [1, (1 + this.floor) / 2, this.floor]; }
  /** Held to 30 a second by the device itself: every frame takes the same 33 ms. */
  private get capped() { return Math.abs(this.ema - 33.3) < 1.2 && this.jitter < 1.6; }
  tick(dt: number, /** Not now: a swing, or a ride. */ hold = false): void {
    if (dt > 0.25) return; // tab switch, not a slow frame
    this.ema += (dt * 1000 - this.ema) * 0.05; this.jitter += (Math.abs(dt * 1000 - this.ema) - this.jitter) * 0.05; this.rest -= dt; this.locked -= dt;
    const slow = this.ema > 28 && !this.capped, low = this.scale <= this.floor + 0.01;
    if (slow && (low || this.locked > 0)) { this.struggling += dt; if (this.struggling > 10) { this.struggling = -1e9; this.giveUp(); } }
    if (this.rest > 0 || hold) return;
    if (low && this.from) { // all the way down: was it worth it?
      this.settling += dt; if (this.settling < 1) return; const helped = this.ema < this.from.ema * 0.9; this.from = null;
      if (!helped) { this.locked = 90 * ++this.fails; this.set(1); } return;
    }
    if (this.ema > 21.5 && !low && this.locked <= 0) { this.from ??= { ema: this.ema }; if (this.calm < 0) this.patience = Math.min(120, this.patience * 2); this.settling = 0; this.set(this.steps.find((s) => s < this.scale - 0.01)!); this.calm = 0; return; }
    if (this.ema > 18.5) { this.calm = Math.min(0, this.calm); return; }
    this.from = null; this.calm += dt * (this.ema < 12 ? 4 : 1); if (this.scale < 1 && this.calm > this.patience) { this.set([...this.steps].reverse().find((s) => s > this.scale + 0.01)!); this.calm = -10; }
  }
  private set(s: number) { this.scale = s; this.rest = 1.6; this.apply(s); }
}
