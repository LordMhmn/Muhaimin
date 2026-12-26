import * as THREE from 'three';

/** Direction toward the sun: high, behind the golfer's left shoulder. */
export const SUN = new THREE.Vector3(-0.62, 0.66, 0.36).normalize();
export const HAZE = new THREE.Color(0.50, 0.70, 0.88);

const frag = /* glsl */ `
varying vec3 vDir;
uniform vec3 uSun; uniform vec3 uHaze;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; mat2 m=mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<6;i++){ s+=a*noise(p); p=m*p; a*=.5; } return s; }
float cloud(vec2 p){ vec2 q=vec2(fbm(p*.7),fbm(p*.7+7.3)); return fbm(p+q*.9); }
void main(){
  vec3 d=normalize(vDir);
  float h=max(d.y,0.);
  vec3 zenith=vec3(.045,.19,.60), mid=vec3(.115,.36,.80);
  vec3 col=mix(mid,zenith,smoothstep(.04,.6,h));
  col=mix(uHaze,col,1.-exp(-h*13.));
  float sd=max(dot(d,uSun),0.);
  col+=vec3(1.,.85,.6)*(pow(sd,9.)*.12+pow(sd,120.)*.45);
  if(d.y>0.005){
    vec2 p=d.xz/(d.y+.16)*1.25+vec2(3.9,.4);
    float n=cloud(p);
    float cover=smoothstep(.47,.68,n);
    float toward=cloud(p+normalize(uSun.xz)*.16);
    float lit=clamp(.62+(n-toward)*3.2,0.,1.);
    vec3 cc=mix(vec3(.60,.69,.80),vec3(1.22,1.17,1.10),lit);
    cc=mix(cc,uHaze*1.08,exp(-h*12.)*.6);
    float wisps=smoothstep(.45,.9,fbm(p*vec2(.5,1.7)+11.))*.22*smoothstep(.1,.5,h);
    col=mix(col,vec3(1.),wisps);
    col=mix(col,cc,cover*.92*smoothstep(.01,.06,h));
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
