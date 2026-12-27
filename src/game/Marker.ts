import * as THREE from 'three';

/** Distances beside a marker: to the tenth when it is short enough to matter. */
export { gapText as metresText } from '../units';
const v = new THREE.Vector3(), W = 640, H = 200, TIP = 74;
/**
 * A plain white mark standing on a spot in the world with the distance beside it, the way television golf shows them: an arrow for a
 * place on the ground, a small badge with a flag for the hole. It stays the same size on screen however far away it is.
 * Drawn over the picture rather than in it, so it is sharp at any picture quality.
 */
export class Marker {
  /** Where every marker is drawn: a sheet between the picture and the controls. */ static sheet: HTMLElement | null = null; private static all = new Set<Marker>();
  readonly group = new THREE.Group();
  private c = document.createElement('canvas'); private shown = ''; private on = false;
  constructor(parent: THREE.Object3D, private kind: 'arrow' | 'flag' | 'name', private size = 1) {
    this.c.width = W; this.c.height = H; this.c.className = 'mark'; this.c.setAttribute('aria-hidden', 'true'); this.c.style.display = 'none'; Marker.sheet?.append(this.c); Marker.all.add(this);
    this.group.visible = false; parent.add(this.group);
  }
  text(big: string, small = '', colour = '#fff'): void {
    const key = `${big}|${small}|${colour}`; if (key === this.shown) return; this.shown = key;
    const g = this.c.getContext('2d')!; g.clearRect(0, 0, W, H); g.lineJoin = 'round'; g.shadowColor = 'rgba(0, 0, 0, .55)'; g.shadowBlur = 9; g.shadowOffsetY = 3;
    const words = (s: string, px: number, y: number) => { g.font = `italic 700 ${px}px Barlow, sans-serif`; g.textAlign = 'left'; g.lineWidth = px * 0.13; g.strokeStyle = 'rgba(14, 20, 18, .85)'; g.strokeText(s, 138, y); g.fillStyle = '#fff'; g.fillText(s, 138, y); };
    const shape = (fill: string, path: () => void, line = 7) => { g.beginPath(); path(); g.closePath(); g.strokeStyle = 'rgba(14, 20, 18, .8)'; g.lineWidth = line; g.stroke(); g.fillStyle = fill; g.fill(); };
    if (this.kind === 'name') {
      // A small name over a ball, with a point in the colour of its owner's shirt.
      let px = 60; g.font = `600 ${px}px Barlow, sans-serif`; px = Math.floor(px * Math.min(1, 610 / g.measureText(big).width)); g.font = `600 ${px}px Barlow, sans-serif`; this.wide = g.measureText(big).width + 24;
      g.textAlign = 'center'; g.lineWidth = 9; g.strokeStyle = 'rgba(14, 20, 18, .85)'; g.strokeText(big, W / 2, 140); g.fillStyle = '#fff'; g.fillText(big, W / 2, 140); shape(colour, () => { g.moveTo(W / 2 - 17, 163); g.lineTo(W / 2 + 17, 163); g.lineTo(W / 2, 192); }, 6); return;
    }
    if (this.kind === 'arrow') { shape('#fff', () => { g.moveTo(TIP - 31, 108); g.quadraticCurveTo(TIP, 120, TIP + 31, 108); g.lineTo(TIP, 192); }); words(big, 82, small ? 150 : 172); if (small) words(small, 42, 192); }
    else {
      shape('#fff', () => { g.moveTo(TIP - 17, 152); g.lineTo(TIP + 17, 152); g.lineTo(TIP, 192); }); shape('#fff', () => g.roundRect(TIP - 45, 46, 90, 104, 17)); g.shadowColor = 'transparent';
      g.fillStyle = '#6f7a78'; g.beginPath(); g.roundRect(TIP - 37, 54, 74, 88, 11); g.fill();
      g.fillStyle = '#fff'; g.fillRect(TIP - 17, 68, 6, 62); g.beginPath(); g.moveTo(TIP - 11, 68); g.lineTo(TIP + 23, 82); g.lineTo(TIP - 11, 97); g.closePath(); g.fill(); g.shadowColor = 'rgba(0, 0, 0, .55)'; words(big, 82, 126);
    }
  }
  put(x: number, y: number, z: number): void { this.group.position.set(x, y, z); this.group.visible = true; }
  dispose(): void { this.c.remove(); Marker.all.delete(this); this.group.removeFromParent(); }
  private wide = 0;
  hide(): void { this.group.visible = false; }
  /** Once a frame, after everything has moved: puts each marker where its place in the world is on screen. */
  static draw(cam: THREE.PerspectiveCamera, show: boolean): void { const s = Marker.sheet; if (!s) return; const w = s.clientWidth, h = s.clientHeight; Marker.names.length = 0; for (const m of Marker.all) m.place(cam, w, h, show); }
  /** Names put up so far this frame: balls lying together have theirs one above the other. */ private static names: { x: number; y: number; w: number }[] = [];
  private place(cam: THREE.PerspectiveCamera, w: number, h: number, show: boolean): void {
    if (show && this.group.visible) v.copy(this.group.position).project(cam); const on = show && this.group.visible && v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.4;
    if (on !== this.on) { this.on = on; this.c.style.display = on ? '' : 'none'; } if (!on) return;
    const name = this.kind === 'name', tall = name ? 46 : Math.min(88, Math.max(58, h * 0.1)) * this.size, k = tall / H, tip = name ? W / 2 : TIP, x = (v.x / 2 + 0.5) * w; let y = (0.5 - v.y / 2) * h;
    if (name) { const wide = this.wide * k; for (let n = 0; n < 6 && Marker.names.some((o) => Math.abs(o.x - x) < (o.w + wide) / 2 && Math.abs(o.y - y) < 16); n++) y -= 16; Marker.names.push({ x, y, w: wide }); }
    if (this.kind === 'flag') y = Math.max(y, Math.min(112, h * 0.23) + tall); // close to the flag its top is behind the controls
    this.c.style.height = `${tall.toFixed(1)}px`; this.c.style.transform = `translate(${(x - tip * k).toFixed(1)}px, ${(y - 192 * k).toFixed(1)}px)`;
  }
  static clear(): void { for (const m of Marker.all) m.c.remove(); Marker.all.clear(); Marker.sheet = null; }
}
