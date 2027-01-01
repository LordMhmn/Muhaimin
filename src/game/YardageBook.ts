import * as THREE from 'three';
import { glovesOn } from './gloves';
import { clamp, lerp, smoothstep } from '../../shared/math';
import type { Profile } from '../../shared/protocol';
import { holePage, pageCount, unfinished, PAGE_H, PAGE_W, drawPage, type BookData, type PageMap } from './bookPages';
import { Sculpt, clothMaterial, loft, rgb, shade } from './body';

const W = 0.15, H = (W * PAGE_H) / PAGE_W, /** Page units to a metre. */ UNITS = PAGE_W / W;
/** How close the player can look. */ const CLOSEST = 4;

/** A ring-bound yardage book held up in the golfer's hand. Rides with the camera. */
export class YardageBook extends THREE.Group {
  page = 0;
  private open = 0; private want = false;
  private book = new THREE.Group();
  private hand = new THREE.Mesh(undefined, clothMaterial());
  private sheets: { ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture }[] = [];
  private cover: THREE.Mesh; private front: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; private turning = new THREE.Group(); private leaf: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private turn = 1; private turnDir = 1;

  constructor(maxAnisotropy: number) {
    super();
    for (let i = 0; i < 2; i++) {
      const c = document.createElement('canvas'); c.width = PAGE_W; c.height = PAGE_H;
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAnisotropy;
      this.sheets.push({ ctx: c.getContext('2d')!, tex });
    }
    const paper = (i: number) => new THREE.MeshStandardMaterial({ map: this.sheets[i].tex, color: 0xb6b2a8, roughness: 0.95, side: THREE.DoubleSide, envMapIntensity: 0.9 });
    const page = new THREE.PlaneGeometry(W, H).translate(0, -H / 2, 0);
    this.front = new THREE.Mesh(page, paper(0)); this.front.position.set(0, H / 2, 0.0032);
    const fine = paper(0); fine.map = null; this.lens = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), fine); this.lens.visible = false;
    this.leaf = new THREE.Mesh(page, paper(1)); this.turning.position.set(0, H / 2, 0.0036); this.turning.add(this.leaf); this.turning.visible = false;

    const leather: [number, number, number] = [0.035, 0.04, 0.042], s = new Sculpt();
    s.add(new THREE.BoxGeometry(W + 0.009, H + 0.007, 0.004), leather, [0, -0.001, -0.002]);
    s.add(new THREE.BoxGeometry(W - 0.001, H - 0.001, 0.003), [0.62, 0.57, 0.46], [0, 0, 0.0014]);
    for (let i = 0; i < 12; i++) s.add(new THREE.TorusGeometry(0.0052, 0.00075, 6, 18), [0.6, 0.6, 0.6], [(70 / PAGE_W - 0.5 + (i * 80.4) / PAGE_W) * W, H / 2 - 0.0005, 0], [0, Math.PI / 2, 0]);
    // Pencil in its loops, and a ribbon marker.
    const px = -W / 2 - 0.0085;
    s.add(new THREE.CylinderGeometry(0.0034, 0.0034, 0.1, 6), [0.03, 0.12, 0.09], [px, 0.012, 0.001]).add(new THREE.CylinderGeometry(0.0009, 0.0034, 0.013, 6), [0.62, 0.42, 0.22], [px, 0.0685, 0.001]);
    s.add(new THREE.CylinderGeometry(0.0035, 0.0035, 0.006, 8), [0.65, 0.5, 0.2], [px, -0.041, 0.001]).add(new THREE.CylinderGeometry(0.0033, 0.0033, 0.008, 8), [0.72, 0.3, 0.28], [px, -0.048, 0.001]);
    for (const y of [0.042, -0.012]) s.add(new THREE.BoxGeometry(0.013, 0.007, 0.0085), leather, [px + 0.002, y, 0]);
    s.add(new THREE.BoxGeometry(0.006, 0.03, 0.0006), [0.36, 0.02, 0.05], [-0.022, -H / 2 - 0.013, -0.001], [0, 0, 0.08]);
    const cover = this.cover = new THREE.Mesh(s.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }));
    this.book.add(cover, this.front, this.lens, this.turning, this.hand);
    this.add(this.book);
    this.traverse((o) => { o.frustumCulled = false; });
    this.visible = false;
  }

  setProfile(p: Profile): void {
    // The book is held in the trail hand, on the outer side: the right for a right-hander, which as a rule has no glove on.
    const glove = glovesOn(p.outfit, p.hand)[1], flesh = rgb(p.outfit.skin), skin = glove?.base ?? flesh, k = p.hand === 'right' ? 1 : -1, s = new Sculpt();
    // The free hand grips the outer edge: palm and fingers behind, thumb resting on the page.
    s.add(new THREE.SphereGeometry(1, 20, 14), skin, [W / 2 + 0.012, -0.052, -0.022], [0, 0.35, -0.3], [0.03, 0.045, 0.019]);
    for (let i = 0; i < 4; i++) s.add(new THREE.CapsuleGeometry(0.0085, 0.05, 5, 10), shade(skin, 0.94), [W / 2 - 0.02, -0.02 - i * 0.0185, -0.0145], [0, 0, Math.PI / 2 - 0.12]);
    s.add(new THREE.CapsuleGeometry(0.0098, 0.03, 6, 12), skin, [W / 2 + 0.004, -0.045, 0.0075], [0, 0.25, 0.75]).add(new THREE.CapsuleGeometry(0.0108, 0.024, 6, 12), skin, [W / 2 + 0.021, -0.063, -0.002], [0.35, 0.5, 0.95]);
    s.add(new THREE.SphereGeometry(1, 10, 8), glove ? skin : shade(skin, 1.25), [W / 2 - 0.0095, -0.0335, 0.0155], [0, 0.25, 0.75], [0.0058, 0.0078, 0.0024]);
    s.add(loft([[0, 0.027, 0.02], [-0.05, 0.029, 0.024], [-0.2, 0.039, 0.037], [-0.36, 0.044, 0.043]], 18), flesh, [W / 2 + 0.024, -0.075, -0.03], [0.5, 0, 0.32]);
    this.hand.geometry?.dispose(); this.hand.geometry = s.geometry();
    this.hand.scale.x = this.cover.scale.x = k; // mirrored for left-handers
  }

  get isOpen() { return this.want; }
  private place = '';
  /** Opens at the hole being played, unless it was left open somewhere else since. */
  turnTo(data: BookData): void { const key = `${data.site}${data.venue}${data.hole}`; if (key === this.place) return; if (data.hole !== null) this.page = holePage(data.hole); else if (this.place.slice(0, 6) !== key.slice(0, 6)) this.page = 0; this.place = key; }
  /** The open page drawn and on the graphics card before anybody asks for it. */
  warm(r: THREE.WebGLRenderer, data: BookData): void { this.paint(0, this.page, data); for (const { tex } of this.sheets) r.initTexture(tex); }
  show(on: boolean, data?: BookData): void { this.want = on; this.closer = 1; if (on && data) { this.turn = 1; this.turning.visible = false; this.paint(0, this.page, data); this.visible = true; } }

  flip(step: number, data: BookData): void {
    if (this.turn < 0.6) return;
    const next = (this.page + step + pageCount(data.venue)) % pageCount(data.venue);
    // Forward: the old page lifts away. Back: the earlier page comes down on top.
    this.closer = 1; this.lens.visible = false; if (step > 0) this.swap(); this.page = next; this.paint(step > 0 ? 0 : 1, next, data); this.turn = 0; this.turnDir = step > 0 ? 1 : -1; this.turning.visible = true; this.data = data;
  }
  private data: BookData | null = null; /** The plan still missing from the open page. */ private missing: string | null = null;
  /** The maps on the page lying open. */ private maps: PageMap[] = []; private ray = new THREE.Raycaster();
  private paint(i: number, page: number, data: BookData): void { this.data = data; const m = drawPage(this.sheets[i].ctx, page, data); if (page === this.page) { this.maps = m; this.missing = unfinished; } this.sheets[i].tex.needsUpdate = true; this.sharp = ''; }
  /** What was drawn on the one sheet is now on the other, without drawing it again. */
  private swap(): void { this.sheets.reverse(); this.front.material.map = this.sheets[0].tex; this.leaf.material.map = this.sheets[1].tex; }
  /** A plan is ready: put it on the page if it was waiting for it. */
  finished(key: string, data: BookData): void { if (key !== this.missing) return; this.paint(this.turn < 1 && this.turnDir < 0 ? 1 : 0, this.page, data); }
  /** Draw the open page again, with whatever has been marked on it. */
  redraw(data: BookData): void { this.paint(0, this.page, data); }

  // ---------------------------------------------------------------- looking closer
  /** Times larger than life, wanted and as shown now, and the middle of what is looked at, in metres from the middle of the page. */
  private closer = 1; private near = 1; private look = new THREE.Vector2(); private seen = new THREE.Vector2(); private rest = new THREE.Vector2(); private half = new THREE.Vector2(1, 1);
  /** Only the part in view, drawn afresh at the size it is seen. */ private lens: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; private glass: { ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture } | null = null; private sharp = ''; private still = 0;
  get zoomed() { return this.closer > 1.01; }
  private keepOn(): void { for (const [k, edge] of [['x', W / 2], ['y', H / 2]] as const) { const most = Math.max(0, edge + 0.008 - this.half[k] / this.closer); this.look[k] = clamp(this.look[k], -most, most); } }
  /** Closer or further, keeping what is under (x, y) of the view (-1 to 1 each way) where it is. */
  zoom(by: number, x = 0, y = 0): void {
    if (this.turn < 1 || !this.want) return; const was = this.closer, now = clamp(was * by, 1, CLOSEST), fx = x * this.half.x - this.rest.x, fy = y * this.half.y - this.rest.y;
    this.look.x += fx / was - fx / now; this.look.y += fy / was - fy / now; this.closer = now; this.keepOn(); this.still = 0;
  }
  /** Slides the page under the finger by a share of the view. */
  slide(dx: number, dy: number): void { this.look.x -= (dx * this.half.x) / this.closer; this.look.y -= (dy * this.half.y) / this.closer; this.keepOn(); this.still = 0; }
  private sharpen(tall: number): void {
    const page = (v: number, edge: number) => clamp((v + edge) * UNITS, 0, edge * 2 * UNITS), hw = this.half.x / this.closer * 1.12, hh = this.half.y / this.closer * 1.12, mx = this.look.x - this.rest.x / this.closer, my = this.look.y - this.rest.y / this.closer;
    const x0 = page(mx - hw, W / 2), x1 = page(mx + hw, W / 2), y0 = page(-my - hh, H / 2), y1 = page(-my + hh, H / 2), k = Math.min(tall / ((this.half.y * 2 * UNITS) / this.closer), 1700 / (x1 - x0), 1700 / (y1 - y0)), w = Math.round((x1 - x0) * k), h = Math.round((y1 - y0) * k);
    const key = [x0, y0, w, h].map(Math.round).join(); if (key === this.sharp || !this.data || w < 2 || h < 2) return; this.sharp = key; let g = this.glass;
    if (!g || g.ctx.canvas.width !== w || g.ctx.canvas.height !== h) { g?.tex.dispose(); const c = g?.ctx.canvas ?? document.createElement('canvas'); c.width = w; c.height = h; const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter; this.glass = g = { ctx: g?.ctx ?? c.getContext('2d')!, tex }; const fresh = !this.lens.material.map; this.lens.material.map = tex; if (fresh) this.lens.material.needsUpdate = true; }
    g.ctx.setTransform(k, 0, 0, k, -x0 * k, -y0 * k); drawPage(g.ctx, this.page, this.data); g.tex.needsUpdate = true;
    this.lens.position.set((x0 + x1) / 2 / UNITS - W / 2, H / 2 - (y0 + y1) / 2 / UNITS, 0.0034); this.lens.scale.set((x1 - x0) / UNITS, (y1 - y0) / UNITS, 1); this.lens.visible = true;
  }

  /** The place on the ground under a point of the view (-1 to 1 each way), if it falls on a map. */
  touch(x: number, y: number, cam: THREE.Camera): { map: PageMap; x: number; z: number } | null {
    if (this.turn < 1 || !this.want) return null;
    this.updateMatrixWorld(true); this.ray.setFromCamera(new THREE.Vector2(x, y), cam); const uv = this.ray.intersectObject(this.front, false)[0]?.uv; if (!uv) return null;
    const px = uv.x * PAGE_W, py = (1 - uv.y) * PAGE_H, map = this.maps.find((m) => px >= m.x && px <= m.x + m.w && py >= m.y && py <= m.y + m.h); return map ? { map, ...map.at(px, py) } : null;
  }

  update(dt: number, cam: THREE.PerspectiveCamera, side: number, time: number, tall: number): void {
    this.open = lerp(this.open, this.want ? 1 : 0, 1 - Math.exp(-dt * (this.want ? 9 : 13)));
    if (!this.want && this.open < 0.02) { this.visible = false; return; }
    if (!this.visible) return;
    if (this.turn < 1) {
      this.turn = Math.min(1, this.turn + dt / 0.42);
      const e = this.turn * this.turn * (3 - 2 * this.turn), k = this.turnDir > 0 ? e : 1 - e;
      this.turning.rotation.x = -k * 2.9;
      if (this.turn === 1) { this.turning.visible = false; if (this.turnDir < 0) this.swap(); }
    }
    // Fill most of the view whatever its shape, leaving the range visible around it.
    const tan = Math.tan((cam.fov * Math.PI) / 360), d = Math.max(H / (2 * tan * 0.8), (W + 0.035) / (2 * tan * cam.aspect * 0.94)), c = 1 - this.open;
    const wide = clamp((cam.aspect - 0.8) / 0.6, 0, 1);
    this.position.copy(cam.position); this.quaternion.copy(cam.quaternion);
    // Looking closer, the page comes up square to the eye and is held still.
    const e = 1 - Math.exp(-dt * 20); this.near = Math.abs(this.near - this.closer) < 0.003 ? this.closer : lerp(this.near, this.closer, e); this.half.set(tan * cam.aspect * d, tan * d); this.rest.set(side * 0.045 * wide, wide ? -0.012 : 0.004); if (!this.zoomed) this.look.set(0, 0); this.seen.lerp(this.look, this.near === this.closer && this.zoomed ? 1 : e);
    const z = this.near, free = 1 - smoothstep(1, 1.5, z); this.book.scale.setScalar(z);
    this.book.position.set(this.rest.x + side * c * 0.12 - this.seen.x * z, this.rest.y - c * 0.3 + Math.sin(time * 1.3) * 0.0009 * free - this.seen.y * z, -d - 0.0032 * (z - 1));
    if (this.zoomed) { if ((this.still += dt) > 0.12) this.sharpen(tall); } else if (z < 1.05) this.lens.visible = false;
    this.book.rotation.set((-0.1 + Math.sin(time * 0.9) * 0.004) * free - c * 0.9, side * (-0.09 * free - c * 0.7), side * (-0.02 * free - c * 0.3));
  }
}
