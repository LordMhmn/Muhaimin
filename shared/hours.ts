/** Tee times. A room has one, so everybody in it plays under the same sky. The light only changes what is seen, never the ball. */
export const HOURS = [['dawn', 'Dawn'], ['day', 'Day'], ['dusk', 'Dusk'], ['night', 'Night']] as const;
export type Hour = (typeof HOURS)[number][0];
export const cleanHour = (h: unknown): Hour => HOURS.find(([k]) => k === h)?.[0] ?? 'day';

/** A floodlight mast: where it stands, the ground there, how tall it is and which way its lamps look (degrees, 0 is down -z). */
export interface Flood { x: number; z: number; y: number; h: number; yaw: number; /** Stronger lamps throw this many times further. */ far?: number }
export const MAST_RADIUS = 0.16;
/** How far a mast throws useful light. */
export const FLOOD_REACH = 66;
/** Light from one mast at a spot, 0 to 1: a wide even pool in front, a little spill behind. */
export function throwOf(f: Flood, x: number, z: number): number {
  const k0 = f.far ?? 1, dx = (x - f.x) / k0, dz = (z - f.z) / k0, d = Math.hypot(dx, dz); if (d >= FLOOD_REACH) return 0;
  const a = (f.yaw * Math.PI) / 180, front = d < 0.01 ? 1 : (dx * Math.sin(a) - dz * Math.cos(a)) / d, k = Math.min(1, Math.max(0, (front + 0.55) / 1.1)), near = Math.min(1, d / 14), edge = 1 - (d / FLOOD_REACH) ** 2;
  return ((0.3 + 0.7 * k * k * (3 - 2 * k)) * near + 0.8 * (1 - near)) * Math.pow(1 + (d / 30) ** 2, -1.15) * edge;
}
export const litAt = (all: Flood[], x: number, z: number): number => all.reduce((s, f) => s + throwOf(f, x, z), 0);
