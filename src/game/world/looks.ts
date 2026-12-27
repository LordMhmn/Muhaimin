/**
 * The look every material shares, written once into three's own shader pieces so it costs no extra pass and works on every
 * phone: the colour grade, air that glows toward the sun, and soft shadow edges. Import before any material is made.
 */
import * as THREE from 'three';
import { SUN } from './Sky';

const C = THREE.ShaderChunk, sun = `vec3(${SUN.toArray().map((v) => v.toFixed(4)).join(', ')})`;

/** Filmic curve, then a grade: cool shadows, warm highlights, a little more contrast and colour in the greens. */
export const GRADE = /* glsl */ `
vec3 grade( vec3 c ) {
  float l = dot( c, vec3( .2126, .7152, .0722 ) );
  c = mix( vec3( l ), c, 1.13 );
  c *= mix( vec3( .94, 1.0, 1.05 ), vec3( 1.035, 1.0, .945 ), smoothstep( .02, .62, l ) );
  c = max( c, 0. ); vec3 s = c * c * ( 3. - 2. * min( c, 1. ) );
  return clamp( mix( c, s, .16 ) + vec3( .0015, .002, .004 ), 0., 1. );
}`;
C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `${GRADE}\nvec3 CustomToneMapping( vec3 color ) { return grade( ACESFilmicToneMapping( color ) ); }`);

C.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogRay;\n#endif';
C.fog_vertex = '#ifdef USE_FOG\n vFogDepth = - mvPosition.z; vFogRay = ( vec4( mvPosition.xyz, 0. ) * viewMatrix ).xyz;\n#endif';
C.fog_pars_fragment = C.fog_pars_fragment.replace('varying float vFogDepth;', 'varying float vFogDepth; varying vec3 vFogRay;');
C.fog_fragment = C.fog_fragment.replace('gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );', `float toSun = max( dot( normalize( vFogRay ), ${sun} ), 0. );
	gl_FragColor.rgb = mix( gl_FragColor.rgb, mix( fogColor, vec3( 1.05, .88, .64 ), pow( toSun, 5. ) * .6 ), fogFactor );`);

/** Wider, smoother shadow edges: more samples in a turning spiral. */
export function softShadows(samples: number): void {
  C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.replace(/shadow = \(\s*texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( 0, 5, phi \)[\s\S]*?\) \* 0\.2;/, `shadow = 0.;
				for ( int i = 0; i < ${samples}; i ++ ) shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, ${samples}, phi ) * radius, shadowCoord.z ) );
				shadow /= ${samples}.;`);
}

/** Light coming through leaves and blades when they stand between the eye and the sun. Goes just before the colour is written. */
export const through = (strength: number): string => /* glsl */ `
  #if NUM_DIR_LIGHTS > 0
  { float into = max( dot( normalize( vViewPosition ), - directionalLights[ 0 ].direction ), 0. );
    outgoingLight += diffuseColor.rgb * directionalLights[ 0 ].color * vec3( 1.1, 1.05, .45 ) * ( .035 + .34 * into * into * into ) * ${strength.toFixed(3)}; }
  #endif
  #include <opaque_fragment>`;
