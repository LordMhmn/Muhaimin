import * as THREE from 'three';
import { GROUNDS, type Ground, type OwnKind } from './grounds';
import {
  PINS, SEA_LEVEL, POND_LEVEL, pathSdf, bunkerSdf, fairwaySdf, greenSdf, groundHeight, teeSdf, FRINGE,
} from '../../../shared/range';
import { HOLE_RADIUS } from '../../../shared/physics';
import type { Quality } from '../quality';
import { through } from './looks';

export const SDF = { x0: -64, x1: 64, d0: -40, d1: 344, w: 256, h: 768, range: 4 };

/** Signed distances to every mown shape: gives razor-clean edges at any zoom from a tiny texture. */
function shapeMap(): THREE.DataTexture {
  const { x0, x1, d0, d1, w, h, range } = SDF;
  const data = new Uint8Array(w * h * 4);
  const enc = (s: number) => Math.max(0, Math.min(255, Math.round((s / range) * 127.5 + 127.5)));
  for (let j = 0; j < h; j++) {
    const d = d0 + ((j + 0.5) / h) * (d1 - d0);
    for (let i = 0; i < w; i++) {
      const x = x0 + ((i + 0.5) / w) * (x1 - x0), k = (j * w + i) * 4;
      data[k] = enc(greenSdf(x, d)); data[k + 1] = enc(bunkerSdf(x, d));
      data[k + 2] = enc(fairwaySdf(x, d)); data[k + 3] = enc(teeSdf(x, d));
    }
  }
  const t = new THREE.DataTexture(data, w, h);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** The paths behind the tees, the same way. */
function pathMap(): THREE.DataTexture {
  const { x0, x1, w } = SDF, n = 96, data = new Uint8Array(w * n * 4); // from d -40 to 8
  for (let j = 0; j < n; j++) for (let i = 0; i < w; i++) data[(j * w + i) * 4] = Math.max(0, Math.min(255, Math.round((pathSdf(x0 + ((i + 0.5) / w) * (x1 - x0), -40 + (j + 0.5) / 2) / SDF.range) * 127.5 + 127.5)));
  const t = new THREE.DataTexture(data, w, n); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
/** How far from the middle of the nearest hole, for the holes that are really cut out of the ground. */
const lips = (near: boolean) => PINS.filter((p) => near === p.d < 12).map((p) => `lip = min(lip, distance(p, vec2(${p.x.toFixed(3)}, ${(-p.d).toFixed(3)})));`).join(' ');
/** Grid lines: dense where the ball plays, stretching out toward the horizon. */
function gridLines(inner0: number, inner1: number, step: number, outer0: number, outer1: number): number[] {
  const out: number[] = [];
  for (let v = inner0; v <= inner1 + 1e-6; v += step) out.push(v);
  let s = step;
  for (let v = inner1; v < outer1;) { s *= 1.18; v += s; out.push(v); }
  s = step;
  for (let v = inner0; v > outer0;) { s *= 1.18; v -= s; out.unshift(v); }
  return out;
}

/** Two maps of signed distances and ground character for a whole course, and the area they cover. */
export interface CourseMaps { a: THREE.Texture; b: THREE.Texture; x0: number; x1: number; d0: number; d1: number }
export interface TreeShadow { texture: { value: THREE.Texture | null }; matrix: { value: THREE.Matrix4 }; old?: THREE.WebGLRenderTarget }

export type Kind = 'hills' | 'links' | 'pines' | OwnKind;
/** The turf: mown patterns, sand, paths, mud and jungle floor, all decided per pixel so edges stay sharp. */
export function turf(grass: { map: THREE.Texture; mean: THREE.Color }, noise: THREE.Texture, shadow: TreeShadow, course?: CourseMaps, cup?: { value: THREE.Vector3 }, /** The ground of a rainforest, of cliffs over a cold sea, or of pine woods; or one of the newer kinds. */ kind: Kind = 'hills', /** Pot bunkers are built apart from the land: `open` leaves room for them in it, `made` is for the turf and sand of the bunkers themselves. */ pots?: 'open' | 'lip' | 'floor'): THREE.MeshStandardMaterial {
  const links = kind === 'links', pines = kind === 'pines', own: Ground | null = kind in GROUNDS ? GROUNDS[kind as OwnKind] : null;
  const R = course ?? SDF;
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.94, metalness: 0, envMapIntensity: 0.55 });
  mat.customProgramCacheKey = () => `turf ${course ? 'course' : 'range'} ${cup ? 'cup' : ''}${kind}${pots ?? ''}`;
  mat.onBeforeCompile = (sh) => {
    if (cup) sh.uniforms.uCup = cup;
    Object.assign(sh.uniforms, {
      uShape: { value: course ? course.a : shapeMap() }, uExtra: { value: course ? course.b : pathMap() }, uGrass: { value: grass.map }, uMean: { value: grass.mean }, uNoise: { value: noise },
      uTree: shadow.texture, uTreeM: shadow.matrix,
    });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vW;${links ? ' varying float vUp;' : ''}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;' + (links ? ' vUp = normal.y;' : ''));
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        varying vec3 vW;${links ? ' varying float vUp;' : ''}
        uniform sampler2D uShape, uExtra, uGrass, uNoise, uTree; uniform vec3 uMean; uniform mat4 uTreeM;
        float gSand; ${cup ? 'uniform vec3 uCup;' : ''}
        vec2 mapAt(vec2 p){ return vec2((p.x - ${R.x0.toFixed(1)}) / ${(R.x1 - R.x0).toFixed(1)}, (-p.y - ${R.d0.toFixed(1)}) / ${(R.d1 - R.d0).toFixed(1)}); }
        vec4 shapes(vec2 p){
          vec2 uv = mapAt(p);
          return (texture2D(uShape, uv) * 2. - 1.) * ${SDF.range.toFixed(1)};
        }
        float treeShade(){
          vec4 c = uTreeM * vec4(vW, 1.);
          vec2 uv = c.xy * .5 + .5;
          vec2 f = smoothstep(vec2(0.), vec2(.02), uv) * smoothstep(vec2(0.), vec2(.02), 1. - uv);
          vec2 e = vec2(${course ? '.0001, .000065' : '.0007, .00035'});
          float s = texture2D(uTree, uv).r * .4 + (texture2D(uTree, uv + e).r + texture2D(uTree, uv - e).r
            + texture2D(uTree, uv + vec2(e.x, -e.y)).r + texture2D(uTree, uv + vec2(-e.x, e.y)).r) * .15;
          return mix(1., s, f.x * f.y);
        }`)
      .replace('#include <map_fragment>', /* glsl */ `
        {
          vec2 p = vW.xz; float d = -p.y;
          ${cup ? '// The hole is really cut out of the ground; what is down it is a mesh of its own.\n          float lip = distance(p, uCup.xy); if (lip < uCup.z) discard;' : ''}
          float dist = distance(cameraPosition, vW);
          vec3 n1 = texture2D(uNoise, p * .021).rgb;
          vec3 n2 = texture2D(uNoise, p * .0043 + .37).rgb;
          vec4 s = shapes(p);
          ${course ? '' : `// Only on a green is there a hole to look for.
          float lip = 9.; if (s.r < 0. && dist < 60.) { if (d < 12.) { ${lips(true)} } else { ${lips(false)} } if (lip < ${HOLE_RADIUS.toFixed(4)}) discard; }`}
          ${pots === 'open' ? 'if (s.g < .25) discard; s.g = max(s.g, 9.);' : pots === 'lip' ? 's.g = max(s.g, 9.);' : pots === 'floor' ? 's.g = -9.;' : ''}
          s += (n1.g - .5) * .35 * smoothstep(3., 20., dist);
          float w = clamp(fwidth(p.x) + fwidth(p.y), .03, 1.2);
          // Turf detail at two scales so it never visibly repeats.
          vec3 blades = mix(vec3(1.), texture2D(uGrass, p * .92).rgb / uMean, .55);
          vec3 blades2 = texture2D(uGrass, p.yx * .173 + .31).rgb / uMean;
          vec3 detail = mix(blades, vec3(1.), smoothstep(6., 45., dist) * .75) * mix(vec3(1.), blades2, .4);

          float macro = n2.r * .7 + n1.r * .3;
          vec3 rough = mix(${own ? own.rough : pines ? 'vec3(.028,.090,.020), vec3(.048,.128,.028)' : 'vec3(.036,.086,.018), vec3(.068,.128,.028)'}, macro) * mix(vec3(1.), detail, .9);
          rough *= .72 + n1.g * .75;
          ${links ? `// Golden fescue through the green, more of it where the ground dries out.
          rough = mix(rough, vec3(.205,.158,.055) * (.62 + n1.g * .8) * mix(vec3(1.), detail, .8), smoothstep(.42, .7, n2.g * .55 + n1.r * .45) * .62 * smoothstep(1.2, 4., s.b));` : own?.through ?? ''}
          // Tufts, each with a lit crown and a dark foot, melting into plain colour far off.
          { float tuft = texture2D(uNoise, p * .052).a * .6 + texture2D(uNoise, p.yx * .137 + .2).a * .4; rough *= 1. + (.5 - tuft) * .62 * (1. - smoothstep(25., 130., dist)); }
          // The first cut: a tidy step between the fairway and the long grass.
          rough = mix(mix(${own ? own.cut : 'vec3(.052,.112,.022), vec3(.066,.134,.029)'}, macro) * detail, rough, smoothstep(1.5 - w, 1.7 + w, s.b));
          // Jungle floor on the hills and berms.
          ${course ? `vec4 x = texture2D(uExtra, mapAt(p)); float wild = x.g, path = (x.r * 2. - 1.) * 4.; vec2 way = vec2((x.b - .5) * 100., 0.);` : 'float wild = smoothstep(16., 40., abs(p.x) - 44.); vec2 way = vec2(p.x, d);'}
          rough = mix(rough, ${own ? own.wild : links ? 'mix(vec3(.072,.075,.028), vec3(.215,.165,.062), smoothstep(.35, .68, n2.r * .6 + n1.g * .4))' : pines ? 'mix(vec3(.15,.072,.034), vec3(.30,.155,.075), smoothstep(.3, .72, n1.g * .5 + texture2D(uNoise, p * .31).b * .5)) * mix(vec3(1.), vec3(dot(detail, vec3(.333))), .5)' : 'vec3(.035,.075,.018)'} * (.6 + n1.r), wild * ${pines ? '1.' : own?.still ? '.45 * smoothstep(2.6, 3.9, s.b)' : course ? '.9' : '.7'});

          // Mown stripes: long down-range passes on the fairway, a tight checker on the greens.
          float stripe = smoothstep(-.12, .12, sin(way.x * .785 + sin(way.y * .012) * .8));
          vec3 fair = ${own ? `mix(${own.fair}, stripe)` : pines ? 'mix(vec3(.050,.138,.026), vec3(.055,.147,.028), stripe)' : 'mix(vec3(.060,.128,.026), vec3(.078,.160,.034), stripe)'};
          fair *= (.80 + macro * .42) * detail; ${own?.onFair ?? ''}
          ${course ? '' : 'float line = abs(mod(d + 25., 50.) - 25.); fair *= 1. + .20 * (1. - smoothstep(.35, .35 + w + .15, line)) * step(30., d);'}

          float ca = smoothstep(-.15, .15, sin(p.x * 1.9 + p.y * .5)), cb = smoothstep(-.15, .15, sin(p.y * 1.9 - p.x * .5));
          vec3 green = mix(${own ? own.green : 'vec3(.105,.215,.054), vec3(.126,.248,.064)'}, abs(ca - cb));
          green *= mix(vec3(1.), detail, .45) * (.9 + macro * .2);
          // The fringe: a clear ring a little longer than the green, cut one way round, with a step down to it and another out of it.
          vec3 collar = ${own ? own.collar : 'vec3(.092,.192,.046)'} * detail * (.94 + .12 * texture2D(uNoise, p * .9).b);

          float ts = smoothstep(-.1, .1, sin(way.x * 1.57)); 
          vec3 tee = mix(${own ? own.tee : 'vec3(.062,.128,.026), vec3(.075,.150,.031)'}, ts) * detail * (.86 + macro * .28);

          vec3 sand = ${own ? own.sand : links ? 'vec3(.80,.76,.665)' : pines ? 'vec3(.93,.925,.90)' : 'vec3(.80,.715,.565)'} * (.90 + .14 * n1.g + .08 * (texture2D(uNoise, p * 1.7).b - .5));
          sand *= .93 + .09 * sin(d * 9. + n1.g * 26.) * (1. - smoothstep(8., 40., dist));

          vec3 c = mix(rough, fair, 1. - smoothstep(-w, w, s.b));
          c = mix(c, collar, 1. - smoothstep(-w, w, s.r - ${FRINGE.toFixed(2)}));
          c *= 1. - .26 * (1. - smoothstep(.03, .16 + w * .5, abs(s.r - ${FRINGE.toFixed(2)}))) * (1. - smoothstep(.25, 1.2, w));
          c = mix(c, green, 1. - smoothstep(-w, w, s.r));
          c *= 1. - .15 * (1. - smoothstep(.02, .1 + w * .5, abs(s.r))) * (1. - smoothstep(.2, .9, w));
          ${course ? '' : 'float path = d < 6. ? (texture2D(uExtra, vec2((p.x + 64.) / 128., (d + 40.) / 48.)).r * 2. - 1.) * 4. : 4.;'}
          ${`vec3 slab = ${own ? own.slab : pines ? 'vec3(.40,.335,.255)' : 'vec3(.50,.475,.425)'} * (.9 + .16 * n1.g) * (.97 + .06 * texture2D(uNoise, p * vec2(.9, 2.3)).b); slab *= 1. - .16 * smoothstep(-.34, -.05, path) * (.6 + .4 * n1.g); c *= 1. - .34 * (1. - smoothstep(0., .34, abs(path))); c = mix(c, slab, 1. - smoothstep(-w, w, path));`}
          c = mix(c, tee, 1. - smoothstep(-w, w, s.a));
          // Shaded lip where turf rolls over into the bunker.
          c *= 1. - .35 * (1. - smoothstep(0., .55, abs(s.g - .05)));
          gSand = 1. - smoothstep(-w, w, s.g);
          ${own?.still ? 'sand *= 1. - .34 * smoothstep(-.55, -.05, s.g);' : ''} c = mix(c, sand, gSand);

          ${course ? `
          float wet = x.a * 16. - 4.; c = mix(c, ${own ? own.bank : pines ? 'vec3(.085,.10,.042)' : 'vec3(.15,.125,.07)'} * (.7 + n1.g * .5), (1. - ${pines ? 'smoothstep(-.35, .3, wet + (n1.r - .5) * .35)' : 'smoothstep(.15, 1.1, wet + (n1.r - .5) * .9)'}) * (1. - gSand));
          float beach = 1. - ${links ? 'smoothstep(1.3, 2.4, vW.y + (n1.r - .5) * .9)' : 'smoothstep(1.1, 2., vW.y + (n1.r - .5) * .9)'}; wild *= 1. - beach;
          // From afar the woods read as a rough canopy, not a lawn.
          vec3 leaf = mix(${own ? own.leaf : links ? 'vec3(.016,.036,.017), vec3(.088,.092,.036)' : pines ? 'vec3(.020,.045,.018), vec3(.050,.086,.028)' : 'vec3(.018,.048,.014), vec3(.055,.105,.026)'}, smoothstep(.3, .75, texture2D(uNoise, p * .013).g * .6 + n2.g * .5)); c = mix(c, leaf, wild * smoothstep(70., 260., dist));
          ${links ? `// Bare rock wherever it is too steep for grass: bands of brown stone, darker and wet at the foot.
          { float steep = (1. - smoothstep(.80, .915, vUp + (n1.r - .5) * .16)) * smoothstep(3., 5., min(s.r, min(s.g, s.a))); float band = texture2D(uNoise, vec2(p.x * .03 + p.y * .021, vW.y * .19)).g, crack = texture2D(uNoise, vec2(p.x * .11 - p.y * .09, vW.y * .05)).b;
            vec3 stone = mix(vec3(.16,.118,.078), vec3(.47,.37,.25), smoothstep(.25, .75, band * .65 + crack * .35)) * (.72 + .5 * n1.b); stone *= mix(.42, 1., smoothstep(.3, 2.4, vW.y + n1.g)); c = mix(c, stone, steep); beach *= 1. - steep * .8; }` : ''}
          ${links ? `// Cobbles along the water, sand above them.
          { vec2 q = p * .21; float peb = texture2D(uNoise, q).b * .6 + texture2D(uNoise, q.yx * 2.7 + .3).g * .4, low = 1. - smoothstep(.9, 1.9, vW.y + (n1.g - .5) * 1.1); vec3 cob = mix(vec3(.10,.095,.09), vec3(.42,.39,.35), smoothstep(.3, .72, peb)); sand = mix(sand, mix(cob, vec3(.25,.232,.21), smoothstep(15., 70., dist)), low * .92); }` : ''}
          c = mix(c, sand * mix(.62, 1., smoothstep(0., .8, vW.y)), beach);` : `
          float inRange = step(-40., d) * step(d, 345.) * step(abs(p.x), 66.);
          float pondBank = inRange * (1. - smoothstep(${(POND_LEVEL + 0.1).toFixed(2)}, ${(POND_LEVEL + 0.55).toFixed(2)}, vW.y));
          c = mix(c, vec3(.16,.135,.075) * (.7 + n1.g * .5), pondBank * (1. - gSand));
          float beach = (1. - inRange) * (1. - smoothstep(${(SEA_LEVEL + 1.6).toFixed(1)}, ${(SEA_LEVEL + 3.2).toFixed(1)}, vW.y + (n1.r - .5) * 1.5));
          c = mix(c, sand * mix(.62, 1., smoothstep(${SEA_LEVEL.toFixed(1)}, ${(SEA_LEVEL + 0.8).toFixed(1)}, vW.y)), beach);`}
          ${cup ? 'c *= mix(.55, 1., smoothstep(uCup.z, uCup.z + .012, lip));' : course ? '' : `c *= mix(.55, 1., smoothstep(${HOLE_RADIUS.toFixed(4)}, ${(HOLE_RADIUS + 0.012).toFixed(4)}, lip));`}
          diffuseColor.rgb = c;
        }`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        ${own?.still ? `normal = normalize(mix(normal, normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz), gSand * ${own.still.toFixed(2)}));` : ''}`)
      .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
        { float ts = treeShade(); if (uLamps.z > 0.) { vec2 drift = vW.xz * .0026 + uLamps.w * vec2(.00025, .00016); ts *= 1. - uLamps.z * smoothstep(.46, .66, texture2D(uNoise, drift).r * .72 + texture2D(uNoise, drift * 2.7).g * .28); } // clouds passing over
          reflectedLight.directDiffuse *= ts; reflectedLight.directSpecular *= ts;
          reflectedLight.indirectDiffuse *= mix(.72, 1., ts); }`);
  };
  return mat;
}

export function buildTerrain(
  q: Quality, grass: { map: THREE.Texture; mean: THREE.Color }, noise: THREE.Texture, shadow: TreeShadow,
): THREE.Mesh {
  const xs = gridLines(-62, 62, q.terrainStep, -520, 700);
  const ds = gridLines(-38, 330, q.terrainStep, -420, 820);
  const nx = xs.length, nd = ds.length;
  const pos = new Float32Array(nx * nd * 3);
  for (let j = 0; j < nd; j++) for (let i = 0; i < nx; i++) {
    const k = (j * nx + i) * 3;
    pos[k] = xs[i]; pos[k + 1] = groundHeight(xs[i], -ds[j]); pos[k + 2] = -ds[j];
  }
  const index = new Uint32Array((nx - 1) * (nd - 1) * 6);
  let n = 0;
  for (let j = 0; j < nd - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, b = a + 1, c = a + nx, e = c + 1;
    index[n++] = a; index[n++] = b; index[n++] = e; index[n++] = a; index[n++] = e; index[n++] = c;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.computeVertexNormals();

  const mat = turf(grass, noise, shadow);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'terrain';
  return mesh;
}

/** Short 3D blades around the player's own ball, so the lie looks real from eye height. */
export function buildLieGrass(count: number): THREE.InstancedMesh {
  const g = new THREE.BufferGeometry();
  const v: number[] = [], col: number[] = [], nor: number[] = [], idx: number[] = [];
  for (let b = 0; b < 4; b++) {
    const a = (b / 4) * Math.PI * 2 + b, r = 0.007 * (1 + b), lean = 0.006 + b * 0.002;
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r, wx = -Math.sin(a) * 0.0016, wz = Math.cos(a) * 0.0016;
    const h = 0.016 + b * 0.0025, i = v.length / 3;
    v.push(cx - wx, 0, cz - wz, cx + wx, 0, cz + wz, cx + Math.cos(a) * lean, h, cz + Math.sin(a) * lean);
    col.push(0.68, 0.68, 0.68, 0.68, 0.68, 0.68, 1.2, 1.18, 1.1);
    for (let k = 0; k < 3; k++) nor.push(0, 1, 0);
    idx.push(i, i + 1, i + 2);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, envMapIntensity: 0.55 });
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;').replace('#include <opaque_fragment>', through(0.7)); };
  const mesh = new THREE.InstancedMesh(g, m, count);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const o = new THREE.Object3D(), c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const r = Math.pow(Math.random(), 0.62) * 2.5, a = Math.random() * Math.PI * 2;
    o.position.set(Math.cos(a) * r, -0.002, Math.sin(a) * r);
    o.rotation.y = Math.random() * 6.3;
    const s = (0.75 + Math.random() * 0.6) * (1 - 0.5 * (r / 2.5));
    o.scale.set(1.2 * s, s, 1.2 * s);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    const t = Math.random();
    mesh.setColorAt(i, c.setRGB(0.050 + t * 0.040, 0.108 + t * 0.060, 0.021 + t * 0.014));
  }
  return mesh;
}
