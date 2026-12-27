import * as THREE from 'three';
import { rng } from '../../../shared/math';

export function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
}

/** Tileable close-mown turf, painted blade by blade. Returned with its average colour for tinting. */
export function grassTexture(size: number, anisotropy: number): { map: THREE.Texture; mean: THREE.Color } {
  const [c, g] = canvas(size, size);
  const r = rng(7);
  g.fillStyle = 'rgb(58,86,30)';
  g.fillRect(0, 0, size, size);
  g.lineCap = 'round';
  const blades = Math.round((size * size) / 34);
  for (let i = 0; i < blades; i++) {
    const depth = i / blades; // later strokes sit on top and catch more light
    const x = r() * size, y = r() * size;
    const len = (0.008 + r() * 0.02) * size;
    const a = -Math.PI / 2 + (r() - 0.5) * 2.6;
    const L = 20 + depth * 24 + r() * 12;
    g.strokeStyle = `hsl(${82 + r() * 22} ${42 + r() * 18}% ${L}%)`;
    g.lineWidth = size * (0.0011 + r() * 0.0013);
    const dx = Math.cos(a) * len, dy = Math.sin(a) * len, bend = (r() - 0.5) * len * 0.5;
    // Redraw strokes that cross an edge on the opposite side, so the tile has no seam.
    const m = len * 1.3;
    const xs = x < m ? [0, size] : x > size - m ? [0, -size] : [0], ys = y < m ? [0, size] : y > size - m ? [0, -size] : [0];
    for (const ox of xs) for (const oy of ys) {
      g.beginPath();
      g.moveTo(x + ox, y + oy);
      g.quadraticCurveTo(x + ox + dx * 0.5 + bend, y + oy + dy * 0.5, x + ox + dx, y + oy + dy);
      g.stroke();
    }
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = anisotropy;
  // Average over a coarse grid; a 1x1 blit alone is not a true mean in every browser.
  const data = g.getImageData(0, 0, size, size).data;
  let R = 0, G = 0, B = 0, n = 0;
  for (let i = 0; i < data.length; i += 4 * 97) { R += data[i]; G += data[i + 1]; B += data[i + 2]; n++; }
  const mean = new THREE.Color().setRGB((R / n) / 255, (G / n) / 255, (B / n) / 255, THREE.SRGBColorSpace);
  return { map, mean };
}

/**
 * Tileable noise for everything natural: R broad drifting patches, G fine clumped detail, B grain, A soft cells like tufts.
 * Gradient noise pushed around by more of itself, so patches flow and tear instead of showing a grid of squares.
 */
export function noiseTexture(size: number): THREE.Texture {
  const r = rng(99), field = (n: number) => { const g = Float32Array.from({ length: n * n * 2 }, () => 0); for (let i = 0; i < n * n; i++) { const a = r() * 6.2832; g[i * 2] = Math.cos(a); g[i * 2 + 1] = Math.sin(a); } return { n, g }; };
  type Field = ReturnType<typeof field>; const wrap = (a: number, n: number) => ((a % n) + n) % n;
  const at = ({ n, g }: Field, u: number, v: number) => {
    const x = u * n, y = v * n, ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, sx = fx * fx * fx * (fx * (fx * 6 - 15) + 10), sy = fy * fy * fy * (fy * (fy * 6 - 15) + 10), dot = (a: number, b: number) => { const i = (wrap(iy + b, n) * n + wrap(ix + a, n)) * 2; return g[i] * (fx - a) + g[i + 1] * (fy - b); };
    return (dot(0, 0) * (1 - sx) + dot(1, 0) * sx) * (1 - sy) + (dot(0, 1) * (1 - sx) + dot(1, 1) * sx) * sy;
  };
  const warp = [field(3), field(3), field(7), field(7)], low = [4, 8, 16, 32, 64].map(field), high = [14, 29, 58, 116].map(field), cells = 26, seeds = Float32Array.from({ length: cells * cells * 2 }, () => r());
  const R = new Float32Array(size * size), G = new Float32Array(size * size), A = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u0 = x / size, v0 = y / size, u = u0 + at(warp[0], u0, v0) * 0.09 + at(warp[2], u0, v0) * 0.035, v = v0 + at(warp[1], u0, v0) * 0.09 + at(warp[3], u0, v0) * 0.035; let l = 0, h = 0, a = 1;
    for (const f of low) { l += at(f, u, v) * a; a *= 0.52; } a = 1; for (const f of high) { h += at(f, u, v) * a; a *= 0.62; }
    const cx = u * cells, cy = v * cells, ix = Math.floor(cx), iy = Math.floor(cy); let near = 9; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const k = (wrap(iy + j, cells) * cells + wrap(ix + i, cells)) * 2; near = Math.min(near, (ix + i + seeds[k] - cx) ** 2 + (iy + j + seeds[k + 1] - cy) ** 2); }
    const i = y * size + x; R[i] = l; G[i] = h; A[i] = Math.sqrt(near);
  }
  // The same brightness and spread as each other, whatever the pattern, so the colours painted with them stay put.
  const level = (d: Float32Array, mean: number, spread: number) => { let m = 0, q = 0; for (const v of d) m += v; m /= d.length; for (const v of d) q += (v - m) ** 2; const k = spread / Math.sqrt(q / d.length); for (let i = 0; i < d.length; i++) d[i] = Math.max(0, Math.min(1, mean + (d[i] - m) * k)); };
  level(R, 0.5, 0.155); level(G, 0.29, 0.085); level(A, 0.5, 0.2);
  const data = new Uint8Array(size * size * 4); for (let i = 0; i < size * size; i++) { data[i * 4] = R[i] * 255; data[i * 4 + 1] = G[i] * 255; data[i * 4 + 2] = r() * 255; data[i * 4 + 3] = A[i] * 255; }
  const t = new THREE.DataTexture(data, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
