interface Point { x: number; y: number }
/** The CSS transform that lays a page element of `w` by `h` over four points of the picture: left top, right top, right bottom, left bottom. */
export function ontoQuad(w: number, h: number, p: readonly Point[]): string {
  const [a, b, c, d] = p, dx1 = b.x - c.x, dx2 = d.x - c.x, dy1 = b.y - c.y, dy2 = d.y - c.y, sx = a.x - b.x + c.x - d.x, sy = a.y - b.y + c.y - d.y, det = dx1 * dy2 - dx2 * dy1 || 1e-9, g = (sx * dy2 - dx2 * sy) / det, k = (dx1 * sy - sx * dy1) / det;
  const m = [(b.x - a.x + g * b.x) / w, (b.y - a.y + g * b.y) / w, 0, g / w, (d.x - a.x + k * d.x) / h, (d.y - a.y + k * d.y) / h, 0, k / h, 0, 0, 1, 0, a.x, a.y, 0, 1]; return `matrix3d(${m.map((v) => +v.toFixed(9)).join()})`;
}
