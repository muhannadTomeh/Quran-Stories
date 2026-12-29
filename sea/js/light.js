// White light standing for the Prophet's presence. LIGHT_FORM 'figure': a featureless human-sized outline of light.
// LIGHT_FORM 'orb': a small shapeless glow. Neither has a face, limbs, detail, shadow or voice.
import * as THREE from 'three';
import { U, GLSL } from './common.js';
import { LIGHT_FORM } from './config.js';

export function makeLight() {
  const g = new THREE.Group();
  const m = new THREE.ShaderMaterial({ uniforms: { ...U, uForm: { value: LIGHT_FORM === 'figure' ? 1 : 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform vec4 uLight; varying vec2 q; void main(){
      q=position.xy*2.6; vec3 r=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0]));   // upright, turned to the viewer
      gl_Position=projectionMatrix*viewMatrix*vec4(uLight.xyz+r*q.x+vec3(0.,q.y,0.),1.); }`,
    fragmentShader: `${GLSL}
    uniform vec4 uLight; uniform float uForm; varying vec2 q;
    float smin(float a,float b,float k){ float h=clamp(.5+.5*(b-a)/k,0.,1.); return mix(b,a,h)-k*h*(1.-h); }
    void main(){
      // a robed outline 1.8 m tall made only of light: no face, no hands, no detail inside
      float y=q.y+1.,x=q.x+.012*sin(uTime*1.1+y*2.5)*smoothstep(1.2,0.,y);
      float w=mix(.30,.205,smoothstep(0.,.95,y)); w=mix(w,.235,smoothstep(.95,1.32,y)); w=mix(w,.07,smoothstep(1.34,1.52,y));
      float body=max(abs(x)-w,max(.02-y,y-1.52));
      float head=(length(vec2(x/.108,(y-1.645)/.140))-1.)*.115;
      vec2 aa=vec2(x-.17,y-1.27),ab=vec2(.40-.17,1.08-1.27); float arm=length(aa-ab*clamp(dot(aa,ab)/dot(ab,ab),0.,1.))-.055; // sleeve reaching to the staff
      float d=mix(length(q*vec2(1.,.9))-.30,smin(smin(body,head,.07),arm,.05),uForm);
      float fill=smoothstep(.035,-.05,d), n=texture2D(uNoise,vec2(x*.5,y*.35-uTime*.03)).b;
      float glow=exp(-max(d,0.)*9.)*.42+exp(-max(d,0.)*2.8)*.10;
      float edge=1.-smoothstep(1.5,2.5,length(q));
      float v=(fill*(2.1+.5*n)+glow)*edge*uLight.w*(.97+.03*sin(uTime*1.7));
      gl_FragColor=vec4(vec3(v),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const s = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); s.frustumCulled = false; s.renderOrder = 4; g.add(s);
  // a plain wooden staff (26:63), the only solid thing held by the light
  const wood = new THREE.CatmullRomCurve3([[0, -1.1, 0], [.012, -.5, .006], [-.008, 0, 0], [.014, .4, -.006], [.006, .66, 0]].map((a) => new THREE.Vector3(...a)));
  const staff = new THREE.Mesh(new THREE.TubeGeometry(wood, 24, .021, 8), new THREE.MeshStandardMaterial({ color: 0x5b3a20, roughness: .85, emissive: 0x2a180b, transparent: true })); staff.renderOrder = 5; staff.frustumCulled = false;
  const pivot = new THREE.Group(); pivot.add(staff); g.add(pivot); g.userData.strike = 0;
  const p = new THREE.PointLight(0xffffff, 0, 16, 1.8); g.add(p);
  g.userData.apply = (cam) => { const l = U.uLight.value; s.visible = l.w > .01; p.position.set(l.x, l.y + .3, l.z); p.intensity = l.w * 14;
    // strike 0..1: lift, then bring the foot of the staff down on the sea in front
    const k = g.userData.strike, up = Math.sin(Math.min(1, k / .55) * Math.PI / 2) * (1 - THREE.MathUtils.smoothstep(k, .62, .8)), fwd = THREE.MathUtils.smoothstep(k, .1, .75);
    pivot.visible = LIGHT_FORM === 'figure' && l.w > .06; staff.material.opacity = Math.min(1, l.w * 1.6);
    const r = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0).setY(0).normalize(); pivot.position.set(l.x + r.x * .41, l.y + .1 + up * .42 - fwd * (1 - up) * .26, l.z + r.z * .41); pivot.rotation.set(fwd * .78, 0, 0);
  };
  return g;
}
