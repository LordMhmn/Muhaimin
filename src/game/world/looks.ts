/**
 * The look every material shares, written once into three's own shader pieces so it costs no extra pass and works on every
 * phone: the colour grade, air that glows toward the sun, and soft shadow edges. Import before any material is made.
 */
import * as THREE from 'three';
import { FLOOD, GRADING, LIGHT, SUN } from './Light';

const C = THREE.ShaderChunk;
/** Every built-in material gets these, so a new tee time or a passing headlight reaches all of them at once. */
for (const l of Object.values(THREE.ShaderLib) as { uniforms: Record<string, THREE.IUniform> }[]) Object.assign(l.uniforms, { uSunTo: { value: SUN }, uGlow: LIGHT.glow, uLamps: LIGHT.lamps, uFlood: FLOOD.map, uFloodBox: FLOOD.box, uHouse: FLOOD.house, uBeam: FLOOD.beam, ...GRADING });

/** Filmic curve, then the grade of the place (`GRADING`). A shader of our own that asks for tone mapping needs those uniforms too. */
export const GRADE = /* glsl */ `
uniform mat3 uMix; uniform vec4 uShade; uniform vec3 uShine;
vec3 grade( vec3 c ) {
  float l = dot( c, vec3( .2126, .7152, .0722 ) );
  c = uMix * c;
  c *= mix( uShade.rgb, uShine, smoothstep( .02, .62, l ) );
  c = max( c, 0. ); vec3 s = c * c * ( 3. - 2. * min( c, 1. ) );
  return clamp( mix( c, s, uShade.w ) + vec3( .0015, .002, .004 ), 0., 1. );
}`;
C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `${GRADE}\nvec3 CustomToneMapping( vec3 color ) { return grade( ACESFilmicToneMapping( color ) ); }`);

C.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogRay;\n#endif';
C.fog_vertex = '#ifdef USE_FOG\n vFogDepth = - mvPosition.z; vFogRay = ( vec4( mvPosition.xyz, 0. ) * viewMatrix ).xyz;\n#endif';
C.fog_pars_fragment = C.fog_pars_fragment.replace('varying float vFogDepth;', 'varying float vFogDepth; varying vec3 vFogRay; uniform vec3 uSunTo, uGlow;');
C.fog_fragment = C.fog_fragment.replace('gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );', `float toSun = max( dot( normalize( vFogRay ), uSunTo ), 0. );
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor * ( 1. - .6 * pow( toSun, 5. ) ) + uGlow * pow( toSun, 5. ), fogFactor );`);

/**
 * Floodlights without the cost of floodlights: ninety masts would be ninety lamps for every pixel, so their light is painted once
 * into a map of the venue and read back here. The crisp shadow map, turned to the brightest mast nearby, gives everyone near the
 * player a real shadow in it. The lamps of the clubhouse and the headlights of the player's cart are worked out on the spot.
 */
C.lights_pars_begin = `uniform vec4 uLamps, uFloodBox, uHouse, uBeam; uniform sampler2D uFlood; float gShade = 1.;\n${C.lights_pars_begin}`;
C.lights_fragment_begin = C.lights_fragment_begin.replace(/directLight\.color \*= (\( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap[^;]*);/, 'gShade = $1; directLight.color *= gShade;');
C.aomap_fragment = /* glsl */ `
#if defined( RE_Direct ) || defined( RE_IndirectDiffuse )
if ( uLamps.x + uLamps.y + uBeam.w > 0. ) {
  vec3 at = cameraPosition - ( vec4( vViewPosition, 0. ) * viewMatrix ).xyz, up = inverseTransformDirection( normal, viewMatrix ), sum = vec3( 0. );
  vec2 fuv = ( at.xz - uFloodBox.xy ) * uFloodBox.zw;
  if ( uLamps.x > 0. && fuv.x > 0. && fuv.y > 0. && fuv.x < 1. && fuv.y < 1. ) {
    vec4 f = texture2D( uFlood, fuv ); vec3 from = normalize( vec3( f.g, max( .3, 1. - length( f.gb ) ), f.b ) );
    sum += vec3( 1.05, .97, .95 ) * uLamps.x * 2.5 * f.r * ( .26 + .74 * max( dot( up, from ), 0. ) ) * ( 1. - smoothstep( 9., 17., at.y - f.a ) ) * mix( .22, 1., gShade );
  }
  vec3 h = at - uHouse.xzy; float hd = dot( h.xz, h.xz ) / ( uHouse.w * uHouse.w + .01 );
  if ( hd < 1. ) sum += vec3( 1., .70, .38 ) * uLamps.y * .62 * ( 1. - hd ) * ( 1. - hd ) * ( .55 + .45 * up.y ) * ( 1. - smoothstep( 7.4, 8.4, h.y ) );
  if ( uBeam.w > 0. ) { vec2 b = at.xz - uBeam.xy, dir = vec2( sin( uBeam.z ), - cos( uBeam.z ) ); float ahead = dot( b, dir ), off = b.x * dir.y - b.y * dir.x, wide = .5 + max( ahead, 0. ) * .34; sum += vec3( 1., .93, .78 ) * uBeam.w * .9 * smoothstep( .9, 3.5, ahead ) * exp( - off * off / ( wide * wide ) ) / ( 1. + ahead * ahead * .012 ); }
  reflectedLight.directDiffuse += sum * diffuseColor.rgb;
}
#endif
${C.aomap_fragment}`;

/**
 * Wider, smoother shadow edges: more samples, always in the same places. Turning them from pixel to pixel hides the steps a little
 * better but leaves a grain that crawls over the grass whenever the eye moves. Shadows fade out before the edge of the map, so
 * nothing's shadow appears or vanishes at a line that travels with the player.
 */
export function softShadows(samples: number): void {
  C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.replace(/shadow = \(\s*texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( 0, 5, phi \)[\s\S]*?\) \* 0\.2;/, `shadow = 0.;
				for ( int i = 0; i < ${samples}; i ++ ) shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, ${samples}, .7 ) * radius, shadowCoord.z ) );
				vec2 rim = abs( shadowCoord.xy - .5 ); shadow = mix( shadow / ${samples}., 1., smoothstep( .4, .49, max( rim.x, rim.y ) ) );`);
}

/** Light coming through leaves and blades when they stand between the eye and the sun. Goes just before the colour is written. */
export const through = (strength: number): string => /* glsl */ `
  #if NUM_DIR_LIGHTS > 0
  { float into = max( dot( normalize( vViewPosition ), - directionalLights[ 0 ].direction ), 0. );
    outgoingLight += diffuseColor.rgb * directionalLights[ 0 ].color * vec3( 1.1, 1.05, .45 ) * ( .035 + .34 * into * into * into ) * ${strength.toFixed(3)}; }
  #endif
  #include <opaque_fragment>`;
