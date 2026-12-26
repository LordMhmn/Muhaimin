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
  medium: { level: 'medium', maxPixelRatio: 1.75, terrainStep: 1.5, shadowMap: 1536, treeShadow: 2048, grassBlades: 6000, shrubs: 0.75, canopy: 0.65, skySize: 768, avatarShadows: true },
  high: { level: 'high', maxPixelRatio: 2, terrainStep: 1, shadowMap: 2048, treeShadow: 4096, grassBlades: 12000, shrubs: 1, canopy: 1, skySize: 1024, avatarShadows: true },
};

export function detectQuality(): QualityLevel {
  const touch = matchMedia('(pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency || 4;
  if (touch) return cores >= 6 ? 'medium' : 'low';
  return cores >= 8 ? 'high' : 'medium';
}

/** Trades resolution for frame rate while playing, so slower devices stay smooth. */
export class AdaptiveResolution {
  private ema = 16.7;
  private cooldown = 2.5;
  scale = 1;
  constructor(private apply: (scale: number) => void) {}
  tick(dt: number): void {
    if (dt > 0.25) return; // tab switch, not a slow frame
    this.ema += (dt * 1000 - this.ema) * 0.05;
    this.cooldown -= dt;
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
