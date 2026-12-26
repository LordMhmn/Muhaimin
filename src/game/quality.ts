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
}

export const QUALITY: Record<QualityLevel, Quality> = {
  low: { level: 'low', maxPixelRatio: 1.5, terrainStep: 2, shadowMap: 1024, treeShadow: 1024, grassBlades: 2600, shrubs: 0.45, canopy: 0.35, skySize: 512, avatarShadows: true },
  medium: { level: 'medium', maxPixelRatio: 1.75, terrainStep: 1.5, shadowMap: 1536, treeShadow: 2048, grassBlades: 6000, shrubs: 0.62, canopy: 0.5, skySize: 768, avatarShadows: true },
  high: { level: 'high', maxPixelRatio: 2, terrainStep: 1, shadowMap: 2048, treeShadow: 4096, grassBlades: 12000, shrubs: 1, canopy: 1, skySize: 1024, avatarShadows: true },
};

const LEARNED = 'palmera.tier';

export function detectQuality(): QualityLevel {
  try { const l = localStorage.getItem(LEARNED); if (l === 'low' || l === 'medium') return l; } catch { /* private mode */ }
  const cores = navigator.hardwareConcurrency || 4, memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
  if (matchMedia('(pointer: coarse)').matches) return cores >= 6 && memory > 4 ? 'medium' : 'low';
  return cores >= 8 && memory >= 8 ? 'high' : 'medium';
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
  tick(dt: number): void {
    if (dt > 0.25) return; // tab switch, not a slow frame
    this.ema += (dt * 1000 - this.ema) * 0.05;
    this.cooldown -= dt;
    if (this.scale < 0.6 && this.ema > 28) { this.struggling += dt; if (this.struggling > 8) { this.struggling = -1e9; this.giveUp(); } }
    if (this.cooldown > 0) return;
    if (this.ema > 21 && this.scale > 0.55) this.set(this.scale - 0.12);
    else if (this.ema < 14 && this.scale < 1) this.set(this.scale + 0.06);
  }
  private set(s: number) {
    this.scale = Math.min(1, Math.max(0.5, s));
    this.cooldown = 1.5;
    this.apply(this.scale);
  }
}
