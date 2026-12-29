import * as THREE from 'three';
import { valleyY, judiY, patch } from './common.js';
import { rng } from './textures.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm, noise } from './textures.js';

const FRAG = {
  fHead: 'float gW; vec3 gN;',
  fColor: `
    float dist_=length(vW-cameraPosition);
    vec4 n1=texture2D(uNoise,vW.xz*.011), n2=texture2D(uNoise,vW.xz*.09), n3=texture2D(uNoise,vW.xz*.8);
    vec3 gn=normalize(cross(dFdx(vW),dFdy(vW))); float slope=1.-abs(gn.y);
    vec3 soil=mix(vec3(.30,.205,.125),vec3(.47,.35,.22),n1.b*.6+n2.b*.4)*(.84+.3*n3.b);
    vec3 grass=mix(vec3(.13,.16,.055),vec3(.27,.28,.10),n2.b)*(.75+.5*n3.b);
    vec3 fresh=mix(vec3(.075,.17,.045),vec3(.20,.33,.085),n2.b)*(.75+.5*n3.b);
    float strata=.5+.5*sin(vW.y*.42+n1.b*9.+n2.b*3.);
    vec3 rock=mix(vec3(.15,.135,.125),vec3(.33,.295,.26),strata*.6+n2.b*.4);
    float gv=smoothstep(.42,.62,n1.b*.65+n2.b*.35);
    vec3 a=mix(soil,grass,gv*.75); vec3 b=mix(mix(soil*vec3(.72,.72,.70),rock,.45),fresh,smoothstep(.18,.62,n1.b*.4+n2.b*.4+texture2D(uNoise,vW.xz*.031+.4).b*.2)*.95);
    vec3 col=mix(a,b,uWorld); col=mix(col,rock,smoothstep(.10,.34,slope+(n2.b-.5)*.12));
    // trodden earth around the building site
    col=mix(col,soil*.86,(1.-uWorld)*(1.-smoothstep(14.,52.,length(vW.xz*vec2(.7,1.))+n2.b*12.))*.85);
    float band=smoothstep(uLevel+3.,uLevel+.1,vW.y+(n2.b-.5)*1.2);
    gW=clamp(max(uWet,band),0.,1.); diffuseColor.rgb=col*mix(1.,.46,gW);`,
  fNormal: `{ float f1=exp(-dist_*.03), f2=exp(-dist_*.008);
    vec2 s=(texture2D(uNoise,vW.xz*.5).rg-.5)*.75*f1+(texture2D(uNoise,vW.xz*.08).rg-.5)*.6*f2+(texture2D(uNoise,vW.xz*.018).rg-.5)*.5;
    float pud=smoothstep(.44,.60,n2.b*.55+n1.b*.45)*gW*smoothstep(.10,.03,slope); s*=1.-.85*pud;
    s+=(texture2D(uNoise,vW.xz*1.3+vec2(uTime*.9,-uTime*1.1)).rg-.5)*uRain*pud*.5*f1;
    gN=normalize(vec3(-s.x,1.,-s.y)); normal=normalize(normal+(viewMatrix*vec4(-s.x,0.,-s.y,0.)).xyz); }`,
  fEmissive: `{ vec3 I=normalize(vW-cameraPosition); vec3 nn=normalize(vec3(gN.x*.4,1.,gN.z*.4)); vec3 r=reflect(I,nn); r.y=abs(r.y);
    float pud=smoothstep(.44,.60,n2.b*.55+n1.b*.45)*smoothstep(.10,.03,slope); float fr=.03+.97*pow(clamp(1.-dot(-I,nn),0.,1.),4.5);
    totalEmissiveRadiance+=skyBase(r)*fr*gW*mix(.10,.95,pud); }`,
};
export function makeTerrain(fn, q, key) {
  const xs = [], n = q.terrain; for (let i = -n; i <= n; i++) { const s = i / n; xs.push(Math.sign(s) * (Math.abs(s) * 95 + 640 * Math.pow(Math.abs(s), 2.6))); }
  const pos = [], idx = [], w = xs.length; for (const z of xs) for (const x of xs) pos.push(x, fn(x, z), z);
  for (let j = 0; j < w - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i, b = a + w; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, patch(new THREE.MeshStandardMaterial({ roughness: .95 }), FRAG, 'terrain')); m.receiveShadow = true; m.frustumCulled = false; return m;
}
// Height map read by the water shader for shallows and foam.
export function heightMap(fn, n = 256) {
  const d = new Uint16Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) d[j * n + i] = THREE.DataUtils.toHalfFloat(fn(((i + .5) / n - .5) * 1400, ((j + .5) / n - .5) * 1400));
  const t = new THREE.DataTexture(d, n, n, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
export function makeRocks(fn, seed, clear) {
  let g = new THREE.IcosahedronGeometry(1, 4); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g); const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(.62 + .62 * fbm(v.x * 1.3 + 9 + v.z, v.y * 1.3 + 4 - v.z * .7, 4) + .12 * noise(v.x * 6 + 40, v.z * 6 + v.y * 5 + 40)); v.x = Math.sign(v.x) * Math.min(Math.abs(v.x), .82); v.y = Math.min(v.y, .62) * .85; p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals();
  const r = rng(seed), N = 190, m = new THREE.InstancedMesh(g, patch(new THREE.MeshStandardMaterial({ roughness: .92 }), { fColor: 'vec4 a=texture2D(uNoise,vW.xz*.07+vW.y*.05),b=texture2D(uNoise,vec2(vW.x+vW.z,vW.y)*.35); diffuseColor.rgb=mix(vec3(.15,.13,.115),vec3(.36,.32,.275),a.b*.5+b.b*.5)*mix(vec3(1.),vec3(.75,1.,.6),smoothstep(.55,.72,a.b)*.6)*mix(1.,.55,uWet);', fNormal: '{vec2 s=texture2D(uNoise,vec2(vW.x+vW.z,vW.y)*.4).rg-.5; normal=normalize(normal+vec3(s,0.)*1.6);}', fEmissive: '{ vec3 I=normalize(vW-cameraPosition); vec3 nn=inverseTransformDirection(normal,viewMatrix); vec3 rr=reflect(I,nn); rr.y=abs(rr.y); totalEmissiveRadiance+=skyBase(rr)*uWet*.16; }' }, 'rock'), N), o = new THREE.Object3D();
  for (let i = 0; i < N; i++) { let x, z; do { const a = r() * 6.283, d = 16 + Math.pow(r(), .7) * 130; x = Math.cos(a) * d; z = Math.sin(a) * d; } while (clear(x, z)); const s = .14 + Math.pow(r(), 3.4) * 2.4; o.position.set(x, fn(x, z) + s * .1, z); o.rotation.set((r() - .5) * .5, r() * 6.3, (r() - .5) * .5); o.scale.set(s * (.8 + r() * .6), s * (.7 + r() * .5), s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }
  m.castShadow = m.receiveShadow = true; m.frustumCulled = false; return m;
}
// Grass and scrub tufts
export function makeGrass(fn, seed, n, clear, color) {
  const pos = [], nor = [], r = rng(seed); for (let b = 0; b < 9; b++) { const a = r() * 6.28, d = r() * .13, h = .22 + r() * .30, x = Math.cos(a) * d, z = Math.sin(a) * d, l = .05 + r() * .13, c = Math.cos(a) * l, s = Math.sin(a) * l; pos.push(x - s * .12, 0, z + c * .12, x + s * .12, 0, z - c * .12, x + c, h, z + s); for (let k = 0; k < 3; k++) nor.push(0, 1, 0); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const m = new THREE.InstancedMesh(g, patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .9 }), { vHead: 'varying float vH;', vBegin: 'vH=position.y; vec3 ip=instanceMatrix[3].xyz; float w_=position.y*position.y*1.6; transformed.x+=w_*sin(uTime*2.3+ip.x*.35+ip.z*.2); transformed.z+=w_*.6*sin(uTime*1.9+ip.z*.4);', fHead: 'varying float vH;', fColor: `vec4 a=texture2D(uNoise,vW.xz*.05); diffuseColor.rgb=${color}*(.45+1.9*vH)*(.7+.6*a.b)*mix(1.,.62,uWet);`, fEmissive: 'totalEmissiveRadiance+=diffuseColor.rgb*uSunCol*pow(max(dot(normalize(vW-cameraPosition),uSunDir),0.),3.)*.9*(1.-uStorm);' }, 'grass' + seed), n), o = new THREE.Object3D();
  for (let i = 0; i < n; i++) { let x, z, k = 0; do { const a = r() * 6.283, d = 12 + Math.pow(r(), .75) * 92; x = Math.cos(a) * d; z = Math.sin(a) * d; } while ((clear(x, z) || fbm(x * .05 + 3, z * .05, 3) < .43) && k++ < 9); o.position.set(x, fn(x, z) - .02, z); o.rotation.y = r() * 6.3; const s = .7 + r() * 1.3; o.scale.set(s, s * (.7 + r() * .6), s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }
  m.frustumCulled = false; m.receiveShadow = true; return m;
}
