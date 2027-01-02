import * as THREE from 'three';

import { HAZE, SUN, lightKey, skyLook } from './Light';
export { HAZE, SUN };

const frag = /* glsl */ `
varying vec3 vDir;
uniform vec3 uSun; uniform vec3 uHaze, uZenith, uMid, uDisc, uHalo, uLit, uDark, uLining, uCirrus; uniform float uStars, uMoon, uCover, uBank; uniform vec2 uPuffs, uStreaks;
float uClear;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; mat2 m=mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<6;i++){ s+=a*noise(p); p=m*p; a*=.5; } return s; }
// Cumulus as piles of overlapping spheres scattered on a jittered grid: round tops, flat shared base.
// Returns the height of the cloud top above point p, 0 where the sky is clear.
float puff(vec2 p){
  vec2 w=p+(vec2(noise(p*3.1),noise(p*3.1+9.))-.5)*.22;
  float top=0.;
  for(int o=0;o<2;o++){
    float s=o==0?1.:2.3; vec2 q=w*s+float(o)*7.7, c=floor(q);
    for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
      vec2 g=c+vec2(i,j); vec2 at=g+.5+(vec2(hash(g+1.7),hash(g+8.3))-.5)*.8;
      // Neighbouring cells share a weather field, so clouds gather in groups with clear blue between.
      float field=noise(at/s*.55+vec2(2.3,6.1))-uClear, r=(.30+.42*hash(g+4.1))*smoothstep(.50+uPuffs.y,.74+uPuffs.y,field);
      vec2 d=q-at; float k=r*r-dot(d,d);
      if(k>0.) top=max(top,sqrt(k)/s*(o==0?1.05:1.25));
    }
  }
  if(top>0.) top+=(fbm(w*6.)-.52)*.5*smoothstep(0.,.3,top)+(fbm(w*13.)-.5)*.05;
  return top;
}
void main(){
  vec3 d=normalize(vDir);
  float h=max(d.y,0.);
  uClear=smoothstep(.0,.1,uPuffs.y)*smoothstep(.3,.75,h)*.3;
  vec3 col=mix(uMid,uZenith,smoothstep(.04,.6,h));
  col=mix(uHaze,col,1.-exp(-h*11.));
  float sd=max(dot(d,uSun),0.);
  // High range: the sun itself is many times brighter than the sky, so it dazzles and glints as it should.
  vec3 sunny=uHalo*(pow(sd,7.)*.15+pow(sd,90.)*.55+pow(sd,900.)*2.2)+uDisc*smoothstep(.99985,.99993,sd);
  
  if(uStars>0.&&d.y>0.){ // a few bright stars among many faint ones, thinning toward the horizon
    vec2 q=d.xz/(d.y+.55)*150.; for(int o=0;o<2;o++){ vec2 g=floor(q), f=fract(q)-.5, at=(vec2(hash(g+3.1),hash(g+9.7))-.5)*.7; float r=hash(g+5.3); if(r>.90) col+=mix(vec3(.75,.85,1.2),vec3(1.2,1.,.8),hash(g+2.2))*pow((r-.90)*10.,4.)*1.5*smoothstep(.12,.0,length(f-at))*smoothstep(.05,.4,d.y)*uStars; q=q*.53+17.; } }
  if(uMoon>0.){ // the moon, a little larger than life, with its seas
    vec3 a=normalize(cross(vec3(0.,1.,0.),uSun)), b=cross(uSun,a); vec2 m=vec2(dot(d,a),dot(d,b))/.021; float r=length(m); if(dot(d,uSun)>0.) { col=mix(col,vec3(1.75,1.72,1.55)*(.62+.5*smoothstep(.35,.7,noise(m*2.3+4.)*.7+noise(m*6.)*.3)),smoothstep(1.,.94,r)); col+=vec3(.11,.12,.15)*exp(-max(r-1.,0.)*.55); } }
  col+=sunny; vec2 high=d.xz/(d.y+.16); float cirrus=smoothstep(.48,.78,fbm(high*vec2(.55,2.1)*mat2(.8,.6,-.6,.8)+4.))*fbm(high*7.)*.5*smoothstep(.06,.3,h);
  if(uStreaks.y>0.){ // ripples, as wind leaves in sand, in patches with clear sky between
    vec2 q=high*mat2(.93,.37,-.37,.93); float bend=fbm(q*1.3)*2.4, comb=.5+.5*sin(q.y*17.+bend*4.+noise(q*3.)*2.); cirrus+=uStreaks.y*.34*smoothstep(.46,.72,fbm(q*vec2(.7,1.5)+2.))*mix(.25,1.,comb)*(.55+.6*noise(q*9.))*smoothstep(.05,.28,h); }
  col=mix(col,uCirrus,min(.85,cirrus*.7*uStreaks.x));
  if(d.y>0.004){
    vec2 ray=d.xz/(d.y+.11), sunStep=uSun.xz*.22;
    float wisps=smoothstep(.45,.9,fbm(ray*vec2(.5,1.7)+11.))*.16*min(1.,uStreaks.x)*smoothstep(.1,.5,h);
    col=mix(col,uCirrus,wisps);
    // Climb through the cloud layer from its base: flat grey undersides, bright billowing flanks.
    float grain=hash(d.xy*917.+d.z*311.);
    float through=1.; vec3 sum=vec3(0.);
    for(int i=0;i<30;i++){
      float t=(float(i)+.25+.5*grain)/30., up=t*.72;
      vec2 p=ray*(1.+up*.5)*1.9*uPuffs.x+vec2(5.3,1.9)+uPuffs.y*vec2(61.,37.);
      float top=puff(p)/uPuffs.x*mix(1.,uPuffs.x,.75), a=smoothstep(0.,.2,top-up);
      if(a>.01){
        float facing=clamp(.5+(top-puff(p+normalize(uSun.xz)*.12))*3.4,0.,1.);
        float light=clamp(-.06+t*1.25+facing*(.30+.5*t),0.,1.);
        vec3 c=mix(uDark,uLit,light*light*(3.-2.*light));
        a*=.4; sum+=through*a*c; through*=1.-a;
        if(through<.03) break;
      }
    }
    vec3 cc=sum/max(1.-through,.001);
    cc+=uLining*(pow(sd,10.)*.7*through+pow(sd,14.)*.35); // silver linings
    cc=mix(cc,uHaze*1.06,exp(-h*9.)*.55);
    col=mix(col,cc,(1.-through)*smoothstep(.004,.05,h));
  }
  if(uBank>0.&&d.y>-.01){ // fog lying far out on the sea: a soft low wall with a slow uneven top
    vec2 way=normalize(d.xz+1e-5); /* round a circle, so that it meets itself due west */ float top=.06+.05*noise(way*2.2+31.)+.02*fbm(way*11.+57.); col=mix(col,mix(uHaze*1.05,uLit*.72,.35),uBank*.8*smoothstep(top+.045,top-.04,h)); }
  if(uCover>0.){ // one grey layer from edge to edge, with darker and lighter folds in it, thickest toward the horizon
    vec2 q=d.xz/(max(d.y,0.)+.2)*.9; float fold=fbm(q*1.5+3.)*.65+fbm(q*vec2(4.2,3.1)+9.)*.35, gap=smoothstep(.30,.30+.55*(1.001-uCover),fold+uCover*.35);
    vec3 sheet=mix(uDark*1.15,uLit*.92,smoothstep(.28,.72,fold)); sheet=mix(sheet,uHaze,exp(-h*7.)*.92); col=mix(col,sheet,gap*smoothstep(-.02,.05,d.y)*min(1.,uCover*1.25)); }
  gl_FragColor=vec4(col,1.);
}`;

/** Paints the sky once into a cube map: it then costs nothing per frame and also lights the scene. */
export interface Sky { target: THREE.WebGLCubeRenderTarget; cube: THREE.CubeTexture; env: THREE.Texture; hour: string }
export function bakeSky(renderer: THREE.WebGLRenderer, size: number, over?: Sky): Sky {
  const look = skyLook(), v = (c: [number, number, number]) => ({ value: new THREE.Vector3(...c) }), target = over?.target ?? new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const scene = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, toneMapped: false,
    uniforms: { uSun: { value: SUN }, uHaze: { value: HAZE }, uZenith: v(look.zenith), uMid: v(look.mid), uDisc: v(look.disc), uHalo: v(look.halo), uLit: v(look.lit), uDark: v(look.dark), uLining: v(look.lining), uCirrus: v(look.cirrus), uBank: { value: look.bank ?? 0 }, uPuffs: { value: new THREE.Vector2(...(look.puffs ?? [1, 0])) }, uStreaks: { value: new THREE.Vector2(...(look.streaks ?? [1, 0])) }, uStars: { value: look.stars }, uMoon: { value: look.moon }, uCover: { value: look.cover ?? 0 } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: frag,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), mat);
  scene.add(dome);
  const tone = renderer.toneMapping;
  renderer.toneMapping = THREE.NoToneMapping;
  const cam = new THREE.CubeCamera(0.1, 50, target);
  cam.update(renderer, scene);
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromCubemap(target.texture).texture;
  pm.dispose();
  renderer.toneMapping = tone;
  dome.geometry.dispose(); mat.dispose();
  over?.env.dispose(); return { target, cube: target.texture, env, hour: lightKey() };
}
