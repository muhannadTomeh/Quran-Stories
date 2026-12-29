// The sea. One continuous sheet per side: it is a flat sea at uFront=0 and folds into a
// towering wall as the parting front passes. Nothing is swapped, so the motion is seamless.
import * as THREE from 'three';
import { U, GLSL, L } from './common.js';

const VERT = `${GLSL}
attribute vec2 aUV; uniform float uSide;
varying vec3 vP,vN; varying float vWall,vDepth,vCrest,vPart,vO;
float waves(vec2 p,float d){
  float a=.12+.88*smoothstep(0.,40.,edge(d));
  return a*(.34*sin(p.y*.11+p.x*.05+uTime*.9)+.22*sin(p.x*.19-p.y*.07+uTime*1.25)+.13*sin(p.y*.36+p.x*.29+uTime*1.9)+.5*uStorm*sin(p.y*.06-p.x*.03+uTime*.7));
}
vec3 pos(vec2 q){
  float u=q.x,z=q.y,d=-z,p=part(d),w=halfW(uSide,z),rise=riseAt(z);
  float turb=4.*p*(1.-p);
  float over=p*(1.9+.8*sin(z*.17+uTime*.5))*smoothstep(10.,60.,edge(d));
  float xt=w-over;
  float hTop=SEA+rise+waves(vec2(uSide*xt,z),d)+turb*(1.6+1.6*sin(z*.4+uTime*3.));
  if(u<.4){
    float t=u/.4,y=mix(bed(z)-1.2,hTop,t);
    float x=w-over*pow(t,3.)-p*1.6*pow(1.-t,4.);
    y=mix(hTop,y,smoothstep(0.,.03,p));
    x+=p*smoothstep(0.,.2,1.-t)*(.42*sin(z*.33+y*.22+uTime*.9)+.26*sin(z*.71-y*.45-uTime*1.6)+turb*(1.5*sin(z*.6+y*.5+uTime*4.)+1.1*sin(z*1.3-y*.9+uTime*5.5)));
    return vec3(uSide*max(x,0.),y,z);
  }
  float s=(u-.4)/.6,o=s*7.+1300.*pow(s,3.4),x=xt+o;
  float y=SEA+rise*exp(-o/42.)+waves(vec2(uSide*x,z),d)+turb*exp(-o/16.)*(1.6+1.6*sin(z*.4+uTime*3.+o*.3));
  return vec3(uSide*x,y,z);
}
void main(){
  vec3 P=pos(aUV),A=pos(aUV+vec2(.006,0.)),B=pos(aUV+vec2(0.,.8));
  vec3 n=cross(A-P,B-P); float l=length(n); n=l>1e-6?n/l:vec3(0.,1.,0.);
  if(dot(n,vec3(-uSide*.8,1.,0.))<0.) n=-n;
  vP=P; vN=n; vPart=part(-aUV.y);
  vWall=1.-smoothstep(.38,.43,aUV.x);
  float o=max(0.,abs(P.x)-halfW(uSide,P.z)); vO=o;
  vCrest=SEA+riseAt(P.z); vDepth=P.y-bed(P.z+wob(P.x))-max(0.,P.z+wob(P.x))*.04-max(0.,-L-P.z-wob(P.x))*.045;
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`;

const FRAG = `${GLSL}
uniform float uSide; uniform vec4 uLight; varying vec3 vP,vN; varying float vWall,vDepth,vCrest,vPart,vO;
void main(){
  vec3 V=normalize(cameraPosition-vP); float dist=length(cameraPosition-vP);
  float t=uTime, wall=vWall*smoothstep(.02,.2,vPart);
  // ripple slopes: horizontal sheet and vertical sheet (falling)
  vec2 q=vP.xz;
  vec2 r1=texture2D(uNoise,q*.021+vec2(t*.006,t*.004)).rg-.5, r2=texture2D(uNoise,q*.083-vec2(t*.012,-t*.017)).rg-.5, r3=texture2D(uNoise,q*.31+vec2(-t*.03,t*.026)).rg-.5;
  vec2 hs=(r1*.9+r2*.7+r3*.45*exp(-dist*.02));
  vec2 g=vec2(vP.z,vP.y);
  // sampled from softer mip levels: smooth, rounded, liquid ripples
  vec2 w1=texture2D(uNoise,g*vec2(.030,.034)+vec2(t*.007,t*.020),2.6).rg-.5, w2=texture2D(uNoise,g*vec2(.085,.105)+vec2(-t*.014,t*.045),2.2).rg-.5, w3=texture2D(uNoise,g*vec2(.30,.27)+vec2(t*.03,t*.11),1.6).rg-.5;
  vec2 ws=w1*1.5+w2*1.25+w3*.42*exp(-dist*.03);
  vec3 N=normalize(vec3(0.,1e-4,0.)+vN+mix(vec3(hs.x,0.,hs.y)*.55,vec3(0.,ws.y*.5,ws.x*.8),wall));
  float nv=clamp(dot(N,V),0.,1.); float F=.02+.98*pow(1.-nv,5.);
  vec3 R=reflect(-V,N);
  vec3 refl=skyBase(vec3(R.x,abs(R.y),R.z));
  // inside the corridor the opposite wall blocks low reflections
  float dd=max(vCrest-vP.y,0.);
  refl=mix(refl,mix(waterBody(dd+4.)*1.3,refl,smoothstep(.05,.6,R.y+.25*max(-R.z,0.))),wall);
  // body colour, lit from above and through from the sun
  float day=.5+.6*smoothstep(.1,.42,uSunDir.y);
  float thru=pow(max(dot(-V,uSunDir),0.),3.);
  vec3 surf=mix(vec3(.012,.085,.115),vec3(.03,.20,.215),smoothstep(-.1,.5,hs.x+hs.y+.15))*day;
  float shallow=exp(-max(vDepth,0.)*.42)*(1.-wall);
  surf=mix(surf,vec3(.16,.40,.36)*day,shallow*.8);
  vec3 body=waterBody(dd)*day;
  // volumetric feel: three parallax layers sampled deeper inside the wall
  vec2 pv=vec2(V.z,V.y)/max(abs(V.x),.25);
  float sh=0.,ca=0.;
  for(int i=1;i<4;i++){ float k=float(i);
    vec2 gp=g-pv*k*2.2;
    sh+=smoothstep(.42,.72,texture2D(uNoise,vec2(gp.x*.026+gp.y*.010,k*.37+t*.003)).b)/k;
    ca+=texture2D(uNoise,gp*vec2(.055,.04)+vec2(t*.008*k,t*.012)).a/k; }
  float up=exp(-dd*.075);
  body+=vec3(.10,.36,.34)*sh*up*.55*day+vec3(.20,.50,.44)*ca*up*.26*day;
  body+=uSunCol*vec3(.35,.72,.55)*thru*(.18+.8*exp(-dd*.16));
  body*=.55+.95*clamp(ws.x+ws.y+.5,0.,1.);
  vec3 c=mix(surf,body,wall);
  c=mix(c,refl,clamp(F,0.,1.)*mix(.92,.7,wall));
  // sun glitter
  vec3 H=normalize(V+uSunDir); float nh=max(dot(N,H),0.);
  c+=uSunCol*(pow(nh,mix(420.,120.,wall))*mix(9.,1.5,wall)+pow(nh,40.)*.07)*(1.-uStorm*.5);
  vec3 lv=uLight.xyz-vP; float ld=length(lv); lv/=ld; c+=vec3(1.)*uLight.w*(pow(max(dot(R,lv),0.),90.)*.7*exp(-ld*.05)+.10*max(dot(N,lv),0.)/(1.+ld*ld*.05));
  // foam: falling veils on the wall, a torn lip at the crest, boil at the foot, surf on the beach
  float n1=texture2D(uNoise,g*vec2(.09,.016)+vec2(0.,t*.055)).b, n2=texture2D(uNoise,g*vec2(.33,.05)+vec2(.3,t*.14)).b, n3=texture2D(uNoise,q*.12+vec2(t*.01)).b;
  float bub=texture2D(uNoise,g*vec2(.21,.17)+vec2(t*.02,-t*.05)).b*.6+texture2D(uNoise,g*vec2(.7,.6)+vec2(-t*.03,-t*.09)).b*.4;
  float veil=smoothstep(.58,.84,n1*.5+n2*.5+.2*exp(-dd*.4))*(.07+.85*exp(-dd*.24));
  float foot=smoothstep(2.6,.0,vP.y-bed(vP.z)-(bub-.5)*5.)*(.45+.8*bub);
  float turb=4.*vPart*(1.-vPart);
  float fw=clamp(veil+foot*.75+turb*smoothstep(.36,.62,bub+.10*n2)*.95,0.,1.);
  float lip=exp(-vO*.32)*vPart*smoothstep(.3,.62,n3+.32)*smoothstep(4.,16.,edge(-vP.z));
  float crestY=smoothstep(.62,.8,n3*.6+texture2D(uNoise,q*.4).b*.4)*uStorm*.5;
  float beach=(smoothstep(.55,.0,abs(vDepth-.30-.14*sin(t*.55+q.x*.05)+n3*.35))*.9+smoothstep(.5,.62,n3)*exp(-max(vDepth,0.)*1.1)*.7);
  float fs=clamp(lip+crestY+beach+turb*exp(-vO*.09)*smoothstep(.35,.62,n3)*1.1,0.,1.);
  float foam=mix(fs,fw,wall);
  vec3 foamCol=(uHorizon*.42+uZenith*.55+uSunCol*(.16+.5*thru))*mix(1.,.45+.55*up,wall);
  foamCol*=.55+.75*mix(n3,bub,wall)+.5*clamp(dot(N,uSunDir),0.,1.);
  c=mix(c,foamCol,foam*.85);
  float a=mix(smoothstep(.0,.16+.25*n3,vDepth)*mix(.35+.65*smoothstep(.05,.9,vDepth),1.,foam),1.,max(wall,smoothstep(3.,8.,edge(-vP.z-wob(vP.x)))));
  gl_FragColor=vec4(fogged(c,vP),a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function makeWater(q) {
  const nu = q.waterU, nz = q.waterZ, wallN = Math.round(nu * 0.42), uv = [], idx = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nu; i++) {
    const u = i <= wallN ? 0.4 * i / wallN : 0.4 + 0.6 * (i - wallN) / (nu - wallN);
    uv.push(u, 16 - (L + 32) * j / nz);
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const group = new THREE.Group();
  for (const side of [-1, 1]) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('aUV', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(uv.length / 2 * 3), 3));
    g.setIndex(idx);
    const m = new THREE.ShaderMaterial({ uniforms: { ...U, uSide: { value: side } }, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, transparent: true });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 1; group.add(mesh);
  }
  return group;
}
