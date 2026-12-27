import * as THREE from 'three';

/** Direction toward the sun: a warm afternoon, over the golfer's left shoulder, low enough for long shadows. */
export const SUN = new THREE.Vector3(-0.60, 0.50, 0.56).normalize();
export const HAZE = new THREE.Color(0.52, 0.68, 0.80);

const frag = /* glsl */ `
varying vec3 vDir;
uniform vec3 uSun; uniform vec3 uHaze;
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
      float field=noise(at/s*.55+vec2(2.3,6.1)), r=(.30+.42*hash(g+4.1))*smoothstep(.50,.74,field);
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
  vec3 zenith=vec3(.050,.165,.44), mid=vec3(.12,.33,.66);
  vec3 col=mix(mid,zenith,smoothstep(.04,.6,h));
  col=mix(uHaze,col,1.-exp(-h*11.));
  float sd=max(dot(d,uSun),0.);
  // High range: the sun itself is many times brighter than the sky, so it dazzles and glints as it should.
  vec3 sunny=vec3(1.,.82,.55)*(pow(sd,7.)*.15+pow(sd,90.)*.55+pow(sd,900.)*2.2)+vec3(1.,.93,.8)*smoothstep(.99985,.99993,sd)*26.;
  col+=sunny*vec3(1.); float cirrus=smoothstep(.48,.78,fbm(d.xz/(d.y+.16)*vec2(.55,2.1)*mat2(.8,.6,-.6,.8)+4.))*fbm(d.xz/(d.y+.16)*7.)*.5*smoothstep(.06,.3,h); col=mix(col,vec3(1.02,1.01,1.),cirrus*.7);
  if(d.y>0.004){
    vec2 ray=d.xz/(d.y+.11), sunStep=uSun.xz*.22;
    float wisps=smoothstep(.45,.9,fbm(ray*vec2(.5,1.7)+11.))*.16*smoothstep(.1,.5,h);
    col=mix(col,vec3(1.),wisps);
    // Climb through the cloud layer from its base: flat grey undersides, bright billowing flanks.
    float grain=hash(d.xy*917.+d.z*311.);
    float through=1.; vec3 sum=vec3(0.);
    for(int i=0;i<30;i++){
      float t=(float(i)+.25+.5*grain)/30., up=t*.72;
      vec2 p=ray*(1.+up*.5)*1.9+vec2(5.3,1.9);
      float top=puff(p), a=smoothstep(0.,.2,top-up);
      if(a>.01){
        float facing=clamp(.5+(top-puff(p+normalize(uSun.xz)*.12))*3.4,0.,1.);
        float light=clamp(-.06+t*1.25+facing*(.30+.5*t),0.,1.);
        vec3 c=mix(vec3(.40,.47,.58),vec3(1.34,1.26,1.13),light*light*(3.-2.*light));
        a*=.4; sum+=through*a*c; through*=1.-a;
        if(through<.03) break;
      }
    }
    vec3 cc=sum/max(1.-through,.001);
    cc+=vec3(1.,.8,.5)*pow(sd,10.)*.7*through+vec3(1.,.8,.5)*pow(sd,14.)*.35; // silver linings
    cc=mix(cc,uHaze*1.06,exp(-h*9.)*.55);
    col=mix(col,cc,(1.-through)*smoothstep(.004,.05,h));
  }
  gl_FragColor=vec4(col,1.);
}`;

/** Paints the sky once into a cube map: it then costs nothing per frame and also lights the scene. */
export function bakeSky(renderer: THREE.WebGLRenderer, size: number): { cube: THREE.CubeTexture; env: THREE.Texture } {
  const target = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const scene = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, toneMapped: false,
    uniforms: { uSun: { value: SUN }, uHaze: { value: HAZE } },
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
  return { cube: target.texture, env };
}
