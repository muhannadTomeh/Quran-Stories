import * as THREE from 'three';
import { U, GLSL } from './common.js';

export function makeSky() {
  const m = new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false, depthTest: false,
    vertexShader: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`,
    fragmentShader: `${GLSL}
    varying vec3 vD;
    void main(){
      vec3 d=normalize(vD); vec3 c=d.y<.0?haze(d):skyBase(d);
      float s=max(dot(d,uSunDir),0.);
      if(d.y>.005){
        // two layers of wind-drawn cloud projected on a plane
        vec2 q=d.xz/(d.y+.09);
        float a=texture2D(uNoise,q*vec2(.05,.10)+vec2(uTime*.0012,0.)).b;
        float b=texture2D(uNoise,q*vec2(.16,.30)-vec2(uTime*.002,.3)).b;
        float e=texture2D(uNoise,q*vec2(.5,.8)+.1).b;
        float n=a*.6+b*.28+e*.12;
        float k=smoothstep(.50-uStorm*.14,.74-uStorm*.1,n)*smoothstep(.01,.16,d.y);
        float thin=smoothstep(.75,.5,n);
        vec3 lit=mix(uHorizon*.62+uZenith*.35,uHorizon*1.05+uSunCol*(.25+1.6*pow(s,6.)),thin);
        c=mix(c,lit*(1.-uStorm*.35),k*.82);
      }
      c+=uSunCol*(smoothstep(.99965,.9998,s)*14.+pow(s,900.)*2.2)*(1.-uStorm*.4);
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), m);
  mesh.frustumCulled = false; mesh.renderOrder = -10;
  return mesh;
}
