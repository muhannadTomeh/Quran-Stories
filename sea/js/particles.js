import * as THREE from 'three';
import { U, GLSL, L } from './common.js';
import { rng } from './textures.js';

function points(n, seed, uniforms, vert, frag, blending) {
  const r = rng(seed), a = new Float32Array(n * 4), g = new THREE.BufferGeometry();
  for (let i = 0; i < a.length; i++) a[i] = r();
  g.setAttribute('aS', new THREE.BufferAttribute(a, 4)); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const m = new THREE.ShaderMaterial({ uniforms: { ...U, ...uniforms }, transparent: true, depthWrite: false, blending, vertexShader: `${GLSL}\nattribute vec4 aS; uniform float uPx; varying float vA; varying vec3 vP; varying float vR;\n${vert}`,
    fragmentShader: `${GLSL}\nvarying float vA; varying vec3 vP; varying float vR;\nvoid main(){ vec2 q=gl_PointCoord-.5; float r=length(q)*2.; if(r>1.||vA<.003) discard; ${frag}\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 3; return p;
}
const PUFF = `float ca=cos(vR),sa=sin(vR); vec2 k=mat2(ca,-sa,sa,ca)*q; float n=texture2D(uNoise,k*.42+vR).b; float e=1.-r; float a=e*e*(3.-2.*e)*smoothstep(.12,.75,n+.35*e)*vA;`;
const WRAP = (span) => `float z=mod(aS.x*${span}.-cameraPosition.z,${span}.)-${span / 2}.+cameraPosition.z;`;

export function makeParticles(q, uPx) {
  const g = new THREE.Group(), px = { uPx };
  // mist hanging at the foot and pouring off the crest of each wall
  g.add(points(q.mist, 1, px, `void main(){
    ${WRAP(230)} float d=-z,p=part(d),turb=4.*p*(1.-p); float side=aS.y<.5?-1.:1.; float life=fract(uTime*(.05+.07*aS.w)+aS.z);
    float w=halfW(side,z), top=SEA+riseAt(z), bt=bed(z); float crest=step(.52,aS.w);
    float x=mix(w-life*4.5, w-1.6-life*2., crest); float y=mix(bt+.3+life*3.4, top+1.2+life*2.5-life*life*7., crest);
    y+=turb*life*(4.+13.*aS.x*aS.z); x+=turb*(aS.z-.5)*10.; x+=sin(uTime*.4+aS.x*40.)*.6;
    vP=vec3(side*x,y,z); vR=aS.x*50.+uTime*.12*(aS.y-.5);
    float inside=step(0.,d)*step(d,L);
    vA=inside*sin(3.1416*life)*(p*mix(.12,.17,crest)+turb*.5)*smoothstep(1.,7.,distance(vP,cameraPosition));
    vec4 mv=viewMatrix*vec4(vP,1.); gl_Position=projectionMatrix*mv; gl_PointSize=min(uPx*(1.7+3.6*life+turb*6.)/max(.5,-mv.z),420.);
  }`, `${PUFF} vec3 v=normalize(vP-cameraPosition); float s=pow(max(dot(v,uSunDir),0.),4.); vec3 c=uHorizon*.5+uZenith*.5+uSunCol*(.12+.6*s); gl_FragColor=vec4(fogged(c,vP),a);`, THREE.NormalBlending));
  // droplets
  g.add(points(q.drops, 2, px, `void main(){
    ${WRAP(90)} float d=-z,p=part(d),turb=4.*p*(1.-p); float side=aS.y<.5?-1.:1.; float life=fract(uTime*(.35+.4*aS.w)+aS.z);
    float w=halfW(side,z), top=SEA+riseAt(z), bt=bed(z); float crest=step(.6,aS.w);
    float x=w-.8-life*(1.+3.5*aS.z)-turb*6.*aS.x; float y=mix(bt+life*4.*aS.z*2.-life*life*7.+.4, top+life*2.-life*life*11., crest)+turb*(8.*life-6.*life*life);
    vP=vec3(side*x,y,z); vR=0.; vA=step(0.,d)*step(d,L)*(p*.55+turb)*(1.-life)*.9;
    vec4 mv=viewMatrix*vec4(vP,1.); gl_Position=projectionMatrix*mv; gl_PointSize=clamp(uPx*(.035+.05*aS.x)/max(.5,-mv.z),1.,16.);
  }`, `vec3 v=normalize(vP-cameraPosition); float s=pow(max(dot(v,uSunDir),0.),3.); gl_FragColor=vec4((uHorizon+uSunCol*(.4+2.*s))*.9,vA*smoothstep(1.,.3,r));`, THREE.NormalBlending));
  // wind-blown sand, on land only
  g.add(points(Math.round(q.mist * 0.35), 3, px, `void main(){
    ${WRAP(120)} float x=mod(aS.y*90.+uTime*(2.4+2.*aS.w)-cameraPosition.x,90.)-45.+cameraPosition.x; float land=max(smoothstep(-2.,14.,z+wob(x)),smoothstep(L+2.,L+18.,-z));
    float gy=z>0.?.04*min(z,60.):.045*min(max(-L-z,0.),60.);
    vP=vec3(x,gy+.2+aS.z*aS.z*3.2,z); vR=aS.x*40.; vA=land*.075*smoothstep(1.5,8.,distance(vP,cameraPosition))*(1.-smoothstep(40.,60.,distance(vP,cameraPosition)));
    vec4 mv=viewMatrix*vec4(vP,1.); gl_Position=projectionMatrix*mv; gl_PointSize=min(uPx*(2.5+4.*aS.w)/max(.5,-mv.z),360.);
  }`, `${PUFF} gl_FragColor=vec4(fogged(vec3(.55,.37,.22)*.7+uSunCol*.18,vP),a);`, THREE.NormalBlending));
  // the dust raised by the pursuing army
  const army = { uArmy: { value: 330 }, uDust: { value: 0 }, uPx };
  const dust = points(90, 4, army, `uniform float uArmy,uDust; void main(){
    float z=uArmy-6.+aS.x*110.; float land=smoothstep(-10.,40.,z); float life=fract(uTime*.035+aS.z); float x=(aS.y-.5)*mix(20.,190.,land);
    vP=vec3(x,mix(bed(z),.04*min(max(z,0.),60.),step(0.,z))+1.+life*mix(4.,20.,land)*aS.w,z); vR=aS.x*60.+uTime*.03; vA=uDust*sin(3.1416*life)*mix(.14,.42,land);
    vec4 mv=viewMatrix*vec4(vP,1.); gl_Position=projectionMatrix*mv; gl_PointSize=min(uPx*mix(6.,24.,land)*(.5+life)/max(.5,-mv.z),500.);
  }`, `${PUFF} gl_FragColor=vec4(fogged(vec3(.42,.27,.16),vP),a);`, THREE.NormalBlending);
  g.add(dust); g.userData.army = army;
  // low dust kicked up by feet, hooves and wheels: a ring buffer of puffs, each born where a foot fell
  { const n = q.puffs, P = new Float32Array(n * 4).fill(-1e3), S = new Float32Array(n * 4), geo = new THREE.BufferGeometry(), a = new THREE.BufferAttribute(P, 4).setUsage(THREE.DynamicDrawUsage), b = new THREE.BufferAttribute(S, 4).setUsage(THREE.DynamicDrawUsage); let k = 0;
    const src = points(1, 5, px, `attribute vec4 aP,aV; void main(){ float t=(uTime-aP.w)/aV.z; vA=0.; vR=aV.w; vP=aP.xyz; if(t<0.||t>1.){ gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=0.; return; }
      float e=1.-exp(-t*3.); vP+=vec3(aV.x*e+uTime*0.+t*.5,.10+aV.y*e*.55,.35*e*sin(aV.w)); float dc=distance(vP,cameraPosition); vA=smoothstep(0.,.10,t)*pow(1.-t,1.6)*.30*smoothstep(1.2,5.,dc)*(1.-smoothstep(70.,130.,dc)); vR=aV.w+t*.7;
      vec4 mv=viewMatrix*vec4(vP,1.); gl_Position=projectionMatrix*mv; gl_PointSize=min(uPx*aV.y*(.7+1.7*e)/max(.5,-mv.z),300.); }`,
      `${PUFF} vec3 v=normalize(vP-cameraPosition); float s=pow(max(dot(v,uSunDir),0.),4.); gl_FragColor=vec4(fogged(vec3(.50,.335,.20)*(.55+.45*uHorizon.r)+uSunCol*(.05+.30*s),vP),a);`, THREE.NormalBlending);
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); geo.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(n * 4), 4)); geo.setAttribute('aP', a); geo.setAttribute('aV', b); src.geometry = geo; src.renderOrder = 4; g.add(src);
    g.userData.puff = (x, y, z, size) => { P.set([x, y, z, U.uTime.value], k * 4); S.set([(Math.random() - .5) * size, size, 1.5 + Math.random() * 1.6, Math.random() * 6.28], k * 4); k = (k + 1) % n; a.needsUpdate = b.needsUpdate = true; }; }
  return g;
}
