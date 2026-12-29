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
    fHead: 'float gWet,gBed;vec3 gN;',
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
      dry*=.86+.28*n2.b; dry*=.93+.14*n3.b;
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
      float ph=vW.z*8.6+vW.x*2.4+(n2.b*9.+n1.b*22.);
      float rip=cos(ph)*(1.-gWet)*fade*(.19-.09*gBed)*smoothstep(.35,.6,n1.b+.1);
      s+=vec2(.28,.95)*rip;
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
      // light filtered through the walls dances on the floor
      float ca=texture2D(uNoise,vW.xz*.07+uTime*.012).a*texture2D(uNoise,vW.xz*.09-uTime*.015).a;
      totalEmissiveRadiance+=vec3(.16,.42,.36)*ca*gBed*part(d_)*(.18+.9*margin)*(1.-exp(-riseAt(vW.z)*.2));
    }`,
  }, 'terrain');
  const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; mesh.frustumCulled = false;
  return mesh;
}
