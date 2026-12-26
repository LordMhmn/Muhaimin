import * as THREE from 'three';

/** A small label standing on a spot in the world, the same size on screen however far away it is. */
export class Marker {
  readonly group = new THREE.Group();
  private c = document.createElement('canvas'); private tex: THREE.CanvasTexture; private sprite: THREE.Sprite; private shown = ''; private color: string;
  constructor(parent: THREE.Object3D, color: string, private size = 0.08) {
    this.color = color; this.c.width = 320; this.c.height = 176; this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, depthTest: false, transparent: true, toneMapped: false, fog: false })); this.sprite.center.set(0.5, 0.02); this.sprite.renderOrder = 6;
    this.group.add(this.sprite); this.group.visible = false; parent.add(this.group);
  }
  text(big: string, small = ''): void {
    const key = `${big}|${small}`; if (key === this.shown) return; this.shown = key;
    const g = this.c.getContext('2d')!, font = (px: number) => `600 ${px}px "Barlow Condensed", "Arial Narrow", sans-serif`; g.clearRect(0, 0, 320, 176);
    g.font = font(66); const w = Math.max(g.measureText(big).width, (g.font = font(34), g.measureText(small).width)) + 44, h = small ? 122 : 84, x = 160 - w / 2;
    g.fillStyle = 'rgba(9,35,30,.86)'; g.beginPath(); g.roundRect(x, 138 - h, w, h, 18); g.fill(); g.fillStyle = this.color; g.beginPath(); g.moveTo(142, 136); g.lineTo(178, 136); g.lineTo(160, 172); g.closePath(); g.fill(); g.fillRect(x + 18, 130, w - 36, 8);
    g.textAlign = 'center'; g.fillStyle = '#fbf6ea'; g.font = font(66); g.fillText(big, 160, small ? 74 : 120); if (small) { g.fillStyle = this.color; g.font = font(34); g.fillText(small, 160, 114); } this.tex.needsUpdate = true;
  }
  put(x: number, y: number, z: number): void { this.group.position.set(x, y, z); this.group.visible = true; }
  hide(): void { this.group.visible = false; }
  update(cam: THREE.PerspectiveCamera): void { if (!this.group.visible) return; const k = cam.position.distanceTo(this.group.position) * Math.tan((cam.fov * Math.PI) / 360) * this.size; this.sprite.scale.set(k * 3.9, k * 2.145, 1); }
}
