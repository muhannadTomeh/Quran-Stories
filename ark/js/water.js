// One sea for the whole story: seeping pools, a rising flood, waves like mountains, the last receding shallows.
import * as THREE from 'three';
import { U, GLSL } from './common.js';
export function makeSea(q) {
  const nr = q.seaR, na = q.seaA, uv = [], idx = [];
  for (let j = 0; j <= nr; j++) for (let i = 0; i <= na; i++) { const r = 1.2 + 520 * Math.pow(j / nr, 2.05) + 1300 * Math.pow(j / nr, 14), a = i / na * Math.PI * 2; uv.push(Math.cos(a) * r, 0, Math.sin(a) * r); }
  for (let j = 0; j < nr; j++) for (let i = 0; i < na; i++) { const a = j * (na + 1) + i, b = a + na + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); } for (let i = 1; i < na - 1; i++) idx.push(0, i + 1, i);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(uv, 3)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({ uniforms: U, transparent: true, side: THREE.DoubleSide,
    vertexShader: `${GLSL}
    varying vec3 vP,vN; varying float vC,vHull;
    float cr(float s){ return 2.*pow(s*.5+.5,1.7)-.9; }
    float H(vec2 p){
      float t=uTime; float h=.50*cr(sin(.0088*p.x+.0563*p.y+.62*t))+.27*cr(sin(-.040*p.x+.088*p.y+.86*t))+.12*cr(sin(.140*p.x+.125*p.y+1.25*t))+.055*cr(sin(.29*p.x-.17*p.y+1.9*t));
      float y=uLevel+uAmp*h+.03*sin(p.x*1.3+t*2.)*sin(p.y*1.1-t*1.7)*min(1.,uAmp*4.);
      float dz=(p.y-uSurge.x)/uSurge.z; y+=uSurge.y*exp(-dz*dz)*exp(-pow((p.x+34.)/150.,2.));
      vec2 q=max(abs(p)-vec2(6.,31.),0.); float f=smoothstep(1.,30.,length(q)); f=mix(1.,f,uArkP.w); // the ark presses the sea flat beneath her
      return mix(uArkP.x+uArkP.y*p.x+uArkP.z*p.y+.10*uAmp*sin(p.y*.35+t*2.1)*sin(p.x*.4-t*1.6),y,f);
    }
    void main(){ vec2 p=position.xz+cameraPosition.xz; float e=.7+length(position.xz)*.008; float y=H(p),a=H(p+vec2(e,0.)),b=H(p+vec2(0.,e));
      vP=vec3(p.x,y,p.y); vN=normalize(vec3(y-a,e,y-b)); float sg=(p.y-uSurge.x)/uSurge.z; vC=(y-uLevel-uSurge.y*exp(-sg*sg)*exp(-pow((p.x+34.)/150.,2.))*.92)/max(uAmp,.2)+.5*smoothstep(8.,40.,uSurge.y)*exp(-sg*sg*2.); vec2 q=max(abs(p)-vec2(6.2,30.),0.); vHull=length(q); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
    fragmentShader: `${GLSL}
    varying vec3 vP,vN; varying float vC,vHull;
    void main(){
      vec3 V=normalize(cameraPosition-vP); float dist=length(cameraPosition-vP), t=uTime, big=smoothstep(.5,5.,uAmp);
      float depth=vP.y-groundAt(vP.xz);
      vec2 q=vP.xz+vec2(0.,t*3.*big); float k=mix(.5,1.,big);
      vec2 r1=texture2D(uNoise,q*.013+vec2(t*.010,t*.008),1.).rg-.5, r2=texture2D(uNoise,q*.055+vec2(-t*.016,t*.024)).rg-.5, r3=texture2D(uNoise,q*.24+vec2(t*.05,t*.04)).rg-.5;
      vec2 s=(r1*1.1*big+r2*.75*k+r3*.55*k*exp(-dist*.02));
      s+=(texture2D(uNoise,vP.xz*1.1+vec2(t*1.3,-t*1.7)).rg-.5)*uRain*.55*exp(-dist*.045);
      vec3 N=normalize(vN+vec3(s.x,0.,s.y)*.62); if(dot(N,V)<0.) N=normalize(N+V*(.02-dot(N,V)));
      float nv=clamp(dot(N,V),0.,1.),F=.02+.98*pow(1.-nv,5.); vec3 R=reflect(-V,N); R.y=abs(R.y);
      float sky=dot(uZenith+uHorizon,vec3(.333))*1.35; float thin=smoothstep(.15,1.15,vC)*big;
      vec3 deep=mix(vec3(.012,.055,.072),vec3(.035,.165,.165),thin*.8+.25*clamp(s.x+s.y+.2,0.,1.))*(.45+1.25*sky);
      vec3 mud=mix(vec3(.17,.115,.065),vec3(.26,.19,.115),r2.x+.5)*(.35+1.9*sky);
      vec3 c=mix(deep,mud,uMud); float sun=pow(max(dot(-V,uSunDir),0.),3.)*(1.-uStorm); c+=uSunCol*vec3(.25,.6,.5)*thin*sun*.6*(1.-uMud);
      c=mix(c,skyBase(R)*mix(1.,.8,big),F); vec3 h=normalize(V+uSunDir); float nh=max(dot(N,h),0.); c+=uSunCol*(pow(nh,380.)*8.+pow(nh,40.)*.12)*(1.-uStorm);
      // foam: breaking crests, wind streaks, wash along the hull, edges of the flood
      float n1=texture2D(uNoise,q*vec2(.045,.02)+vec2(t*.01)).b,n2=texture2D(uNoise,q*.16+vec2(-t*.02,t*.03)).b,n3=texture2D(uNoise,q*.62).b; { float fr=smoothstep(45.,150.,dist); n2=mix(n2,texture2D(uNoise,q*vec2(.031,.024)+vec2(t*.008)).b,fr); n3=mix(n3,texture2D(uNoise,q*vec2(.0137,.071)).b,fr); }
      float brk=smoothstep(.62,1.25,vC+(n1-.5)*1.5)*smoothstep(.34,.60,n2*.6+n3*.4)*big;
      float streak=smoothstep(.58,.74,n1*.5+texture2D(uNoise,q*vec2(.16,.012)).b*.5)*big*.38;
      float hull=uArkP.w*exp(-vHull*.42)*smoothstep(.32,.6,n2+.12)*min(1.,uAmp*.6+.15);
      float edgeF=(1.-smoothstep(.02,.35,depth+(n2-.5)*.25))*.55*smoothstep(.3,.6,n3+.1)*(1.-big);
      float foam=clamp(brk+streak+hull+edgeF,0.,1.); vec3 fc=(uHorizon*.75+uZenith*.6+uSunCol*.18*(1.-uStorm))*mix(vec3(1.),vec3(.85,.72,.55),uMud)*(.7+.5*n3)+uFlash*.3;
      c=mix(c,fc,foam*.88);
      float a=mix(smoothstep(.0,.22,depth)*mix(.72,.96,smoothstep(0.,1.4,depth)),1.,max(big,smoothstep(3.,9.,depth))); a=max(a,uArkP.w*step(vHull,.5));
      gl_FragColor=vec4(fogged(c,vP),a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 1; return mesh;
}
