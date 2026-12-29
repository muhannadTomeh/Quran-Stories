import * as THREE from 'three';
import { L, groundY, patch } from './common.js';

export function makeTerrain(q) {
  const xs = [], zs = [], n = q.terrainX;
  for (let i = -n; i <= n; i++) { const s = i / n; xs.push(Math.sign(s) * (Math.abs(s) * 60 + 1040 * Math.pow(Math.abs(s), 3.2))); }
  for (let z = 760; z > 170; z -= 14) zs.push(z);
  for (let z = 170; z > -L - 50; z -= q.terrainZ) zs.push(z);
  for (let z = -L - 50; z > -L - 760; z -= 9) zs.push(z);
  const pos = [], idx = [], w = xs.length;
  for (const z of zs) for (const x of xs) pos.push(x, groundY(x, z), z);
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i, b = a + w; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const mat = patch(new THREE.MeshStandardMaterial({ roughness: 0.96, metalness: 0 }), {
    fHead: `float gWet,gBed,gRip;vec3 gN;
      // wind ripples: long windward slope, short lee; crests wander, fork and die out
      vec2 rip(vec2 p,float w,float amp){ float a=p.y*w+p.x*w*.27+amp; float b=a+.55*sin(a), fw=fwidth(a); return mix(vec2(.5+.5*cos(b),-sin(b)*(1.+.55*cos(a))),vec2(.5,0.),smoothstep(.9,2.8,fw)); }`,
    fColor: `
      float d_=-(vW.z+wob(vW.x)), dist_=length(vW-cameraPosition);
      vec4 n1=texture2D(uNoise,vW.xz*.013), n2=texture2D(uNoise,vW.xz*.11), n3=texture2D(uNoise,vW.xz*.9);
      gBed=smoothstep(-1.,5.,d_)*(1.-smoothstep(L-5.,L+1.,d_));
      float sideX=sign(vW.x), hw=halfW(sideX,vW.z);
      // 20:77 - the path itself is dry; only the margins under the walls stay wet
      float margin=smoothstep(hw-8.5,hw-2.5,abs(vW.x)+(n2.b-.5)*7.+(n1.b-.5)*5.);
      float shoreWet=smoothstep(-5.5-1.2*sin(uTime*.55+vW.x*.05),-1.,d_)*(1.-gBed)*step(d_,20.)+smoothstep(L+6.,L+1.,d_)*step(L-20.,d_)*(1.-gBed);
      gWet=clamp(gBed*margin+shoreWet*(1.-smoothstep(0.,40.,uFront)*.4),0.,1.);
      vec3 dry=mix(vec3(.50,.315,.17),vec3(.66,.45,.26),n1.b);
      dry*=vec3(.96,1.,1.04)*(.82+.36*n2.b); dry*=.90+.20*n3.b;
      vec4 n4=texture2D(uNoise,vW.xz*3.7); vec2 rA=rip(vW.xz,8.6,n2.b*6.+n1.b*16.), rB=rip(vW.xz,2.1,n1.b*9.+n2.b*2.2+sin(vW.x*.05)*2.);
      float where_=smoothstep(.30,.60,n1.b+.12); gRip=rA.x*where_;
      dry*=mix(1.,.87+.22*rA.x,where_)*mix(1.,.93+.13*rB.x,.8); // troughs hold darker, coarser grains
      dry=mix(dry,dry*vec3(1.05,.97,.88),smoothstep(.48,.72,n2.b)); dry*=.90+.20*n4.b;
      { // the way the people take: trodden, broken by feet and wheels
        float way=(1.-smoothstep(5.,24.,abs(vW.x+6.*(n1.b-.5))))*smoothstep(6.,22.,vW.z)*exp(-dist_*.012); float foot=smoothstep(.56,.68,texture2D(uNoise,vW.xz*vec2(.62,.40)+.3).b);
        dry*=1.-.20*way*foot; gRip*=1.-.75*way; }
      vec3 bedC=mix(vec3(.40,.31,.205),vec3(.56,.46,.33),n2.b)*(.84+.3*n1.b);
      bedC=mix(bedC,vec3(.24,.23,.15),smoothstep(.62,.78,n2.b*.5+n1.b*.5)*.55);
      vec3 sand=mix(dry,bedC,gBed);
      sand=mix(sand,sand*vec3(.36,.38,.42),gWet);
      // exposed rock on steep faces and the far mountains
      vec3 gn=normalize(cross(dFdx(vW),dFdy(vW))); float slope=1.-abs(gn.y);
      float far_=smoothstep(L+50.,L+200.,d_);
      float strata=.5+.5*sin(vW.y*.5+n1.b*9.+n2.b*3.);
      vec3 rock=mix(vec3(.20,.12,.085),vec3(.40,.255,.17),strata*.7+n2.b*.3);
      sand=mix(sand,rock,clamp(smoothstep(.12,.42,slope)*far_+far_*.35,0.,1.));
      diffuseColor.rgb=sand;`,
    fNormal: `{
      float fade=exp(-dist_*.03), f2=exp(-dist_*.009);
      vec2 s=(texture2D(uNoise,vW.xz*.55).rg-.5)*.55*fade+(texture2D(uNoise,vW.xz*.09).rg-.5)*.5*f2;
      vec2 rA=rip(vW.xz,8.6,n2.b*6.+n1.b*16.), rB=rip(vW.xz,2.1,n1.b*9.+n2.b*2.2+sin(vW.x*.05)*2.); float where_=smoothstep(.30,.60,n1.b+.12)*(1.-gWet)*(1.-.45*gBed);
      s+=vec2(.27,.96)*(rA.y*.17*where_*fade+rB.y*.085*(1.-gBed)*(1.-gWet)*f2);
      s+=(texture2D(uNoise,vW.xz*2.9).rg-.5)*.34*exp(-dist_*.09)*(1.-gWet);
      s*=1.-.75*gWet;
      gN=normalize(vec3(-s.x,1.,-s.y));
      normal=normalize(normal+(viewMatrix*vec4(-s.x,0.,-s.y,0.)).xyz);
    }`,
    fEmissive: `{
      vec3 I=normalize(vW-cameraPosition);
      float pud=smoothstep(.40,.66,n2.b*.6+n1.b*.4+gWet*.22)*gWet;
      vec3 rn=normalize(vec3(gN.x*.22+.02*sin(uTime*1.3+vW.z*2.),1.,gN.z*.22)); vec3 r=reflect(I,rn); r.y=abs(r.y);
      vec3 rc=skyBase(r);
      float sx=r.x>0.?1.:-1.;
      float tw=(sx*halfW(sx,vW.z)-vW.x)/(abs(r.x)<.01?.01*sx:r.x);
      float hz=vW.z+r.z*tw, hy=vW.y+r.y*tw, cr=SEA+riseAt(hz);
      rc=mix(rc,waterBody(max(cr-hy,0.))*1.15,(1.-smoothstep(cr-1.5,cr+.5,hy))*step(0.,tw)*step(.05,part(-hz)));
      float fr=.05+.95*pow(clamp(1.-dot(-I,rn),0.,1.),4.);
      totalEmissiveRadiance+=rc*fr*mix(.22,1.,pud)*gWet;
      // grains of quartz answer the low sun; skylight warms on its way back out of the sand, so shade is never cold
      { vec3 hv=normalize(uSunDir-I); float g=fract(sin(dot(floor(vW.xz*85.),vec2(12.9898,78.233)))*43758.5453); totalEmissiveRadiance+=uSunCol*smoothstep(.985,1.,g)*pow(max(dot(gN,hv),0.),6.)*.8*exp(-dist_*.30)*(1.-gWet)*(1.-gBed)*(1.-uStorm*.7); }
      totalEmissiveRadiance+=diffuseColor.rgb*mix(vec3(dot(uHorizon,vec3(.33))),uHorizon,.45)*vec3(.24,.19,.15)*(1.-gBed);
      // light filtered through the walls dances on the floor
      float ca=texture2D(uNoise,vW.xz*.07+uTime*.012).a*texture2D(uNoise,vW.xz*.09-uTime*.015).a;
      totalEmissiveRadiance+=vec3(.16,.42,.36)*ca*gBed*part(d_)*(.18+.9*margin)*(1.-exp(-riseAt(vW.z)*.2));
    }`,
  }, 'terrain');
  const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; mesh.frustumCulled = false;
  return mesh;
}
