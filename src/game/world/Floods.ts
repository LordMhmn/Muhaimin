import * as THREE from 'three';
import { inSquares, openCell } from './split';
import { houseAt } from '../../../shared/houses';
import { FLOOD_REACH, throwOf, type Flood } from '../../../shared/hours';
import type { Venue } from '../../../shared/venue';
import { FLOOD, GRADING, LIGHT } from './Light';
import { Solids, box, cyl } from './Props';

type V = [number, number, number];
const STEEL: V = [0.30, 0.33, 0.33], HEAD: V = [0.07, 0.08, 0.085];
const LAMPS = [-0.78, -0.26, 0.26, 0.78];

/** Paints where the light of every mast falls. */
function paint(floods: Flood[], house: ReturnType<typeof houseAt> | null): void {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const f of floods) { x0 = Math.min(x0, f.x); x1 = Math.max(x1, f.x); z0 = Math.min(z0, f.z); z1 = Math.max(z1, f.z); }
  const m = FLOOD_REACH * (floods[0].far ?? 1) + 6; x0 -= m; x1 += m; z0 -= m; z1 += m; const N = FLOOD.side, w = (x1 - x0) / N, h = (z1 - z0) / N, out = FLOOD.field; out.fill(0); const low = new Float32Array(N * N);
  for (const f of floods) {
    const R = FLOOD_REACH * (f.far ?? 1), i0 = Math.max(0, Math.floor((f.x - R - x0) / w)), i1 = Math.min(N - 1, Math.ceil((f.x + R - x0) / w)), j0 = Math.max(0, Math.floor((f.z - R - z0) / h)), j1 = Math.min(N - 1, Math.ceil((f.z + R - z0) / h));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = x0 + (i + 0.5) * w, z = z0 + (j + 0.5) * h, e = throwOf(f, x, z); if (e <= 0) continue; const k = (j * N + i) * 4, r = Math.hypot(f.x - x, f.z - z, f.h), s = e * e;
      out[k] += e; out[k + 1] += ((f.x - x) / r) * s; out[k + 2] += ((f.z - z) / r) * s; out[k + 3] += f.y * s; low[j * N + i] += s; // the nearest mast decides which way shadows fall
    }
  }
  const to = FLOOD.map.value.image.data as Uint16Array;
  for (let k = 0; k < N * N; k++) { const s = low[k]; if (s > 0) for (let c = 1; c < 4; c++) out[k * 4 + c] /= s; out[k * 4] /= 1 + 0.32 * out[k * 4]; for (let c = 0; c < 4; c++) to[k * 4 + c] = THREE.DataUtils.toHalfFloat(out[k * 4 + c]); }
  FLOOD.map.value.needsUpdate = true; FLOOD.box.value.set(x0, z0, 1 / (x1 - x0), 1 / (z1 - z0));
  if (house) FLOOD.house.value.set(house.x, house.z, house.ground, 27); else FLOOD.house.value.set(0, 0, 0, 0);
}

/** The masts, and after dark the glare of their lamps: one draw for all the steel, one for all the glow. */
export class Floods {
  readonly group = new THREE.Group(); private glass = new THREE.MeshStandardMaterial({ color: 0xaeb6b4, roughness: 0.25, emissive: new THREE.Color(1, 0.98, 0.9), emissiveIntensity: 0 }); private glow: THREE.Points; private u = { ...GRADING, uPx: { value: 600 }, uOn: { value: 0 } };
  /** Its light on the ground, painted again after another venue had the map. */ again(): void { paint(this.venue.floods, this.venue.site === undefined ? null : houseAt(this.venue.site)); }
  constructor(private venue: Venue) {
    const s = new Solids(), g = new Solids(), at: number[] = [], look: number[] = []; paint(venue.floods, venue.site === undefined ? null : houseAt(venue.site));
    for (const f of venue.floods) {
      const a = (f.yaw * Math.PI) / 180, fx = Math.sin(a), fz = -Math.cos(a), top = f.y + f.h, across = (u: number, ahead: number): [number, number] => [f.x + Math.cos(a) * u + fx * ahead, f.z + Math.sin(a) * u + fz * ahead];
      s.add(cyl(0.07, 0.15, f.h + 0.5, 10), STEEL, f.x, f.y + f.h / 2 - 0.25, f.z); s.add(cyl(0.24, 0.27, 0.36, 12), [0.42, 0.41, 0.38], f.x, f.y + 0.05, f.z); s.add(box(2.1, 0.09, 0.09), STEEL, f.x, top, f.z, 0, -a);
      for (const u of LAMPS) { const [x, z] = across(u, 0.17); s.add(box(0.42, 0.34, 0.15).rotateX(0.62), HEAD, x, top + 0.05, z, 0, -a + Math.PI); const [gx, gz] = across(u, 0.25); g.add(box(0.36, 0.28, 0.03).rotateX(0.62), [1, 1, 1], gx, top + 0.0, gz, 0, -a + Math.PI); }
      const [x, z] = across(0, 0.4); at.push(x, top - 0.05, z); look.push(fx, fz);
    }
    const steel = new THREE.Mesh(s.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3, envMapIntensity: 0.7 })); steel.castShadow = true; this.group.add(inSquares(steel, openCell(venue.site)), inSquares(new THREE.Mesh(g.geometry(), this.glass), openCell(venue.site)));
    const p = new THREE.BufferGeometry(); p.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); p.setAttribute('look', new THREE.Float32BufferAttribute(look, 2));
    this.glow = new THREE.Points(p, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec2 look; uniform float uPx; varying float vA; void main(){ vec4 v=viewMatrix*vec4(position,1.); vec3 e=normalize(cameraPosition-position); float f=dot(normalize(vec3(look.x,-.55,look.y)),e); vA=(.22+.78*smoothstep(-.35,.8,f))*exp(v.z*.0022); gl_Position=projectionMatrix*v; gl_Position.z-=.0004*gl_Position.w; gl_PointSize=clamp(9.*uPx/-v.z,9.,260.); }',
      fragmentShader: 'uniform float uOn; varying float vA; void main(){ vec2 q=(gl_PointCoord-.5)*2.; float r=length(q); if(r>1.) discard; float e=1.-r, s=exp(-abs(q.y)*26.)*exp(-abs(q.x)*3.2)*.35; gl_FragColor=vec4(vec3(1.,.97,.88)*(exp(-r*r*60.)*3.2+e*e*e*.5+s*e)*vA*uOn,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    })); this.glow.frustumCulled = false; this.glow.renderOrder = 5; this.group.add(this.glow);
  }
  /** Follows the tee time. */
  shine(): void { const on = LIGHT.lamps.value.x; this.glass.emissiveIntensity = on * 7; this.u.uOn.value = on; this.glow.visible = on > 0; }
  /** The height of the picture decides how large the glare is drawn. */
  update(px: number): void { this.u.uPx.value = px; }
}
