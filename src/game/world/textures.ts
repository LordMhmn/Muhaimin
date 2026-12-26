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

/** Tileable grey noise used for macro variation, sand grain and water ripples. */
export function noiseTexture(size: number): THREE.Texture {
  const r = rng(99);
  const layers = [4, 8, 16, 32, 64].map((n) => ({ n, v: Float32Array.from({ length: n * n }, () => r()) }));
  const data = new Uint8Array(size * size * 4);
  const sample = (l: { n: number; v: Float32Array }, u: number, v: number) => {
    const x = u * l.n, y = v * l.n, ix = Math.floor(x), iy = Math.floor(y);
    let fx = x - ix, fy = y - iy;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const at = (a: number, b: number) => l.v[(b % l.n) * l.n + (a % l.n)];
    return (at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx) * (1 - fy) + (at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx) * fy;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      let low = 0, high = 0, a = 0.5;
      for (let i = 0; i < layers.length; i++) {
        const s = sample(layers[i], u, v);
        low += s * a; high += s * (i > 1 ? 0.33 : 0); a *= 0.5;
      }
      const i = (y * size + x) * 4;
      data[i] = (low / 0.97) * 255; data[i + 1] = high * 255; data[i + 2] = r() * 255; data[i + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
