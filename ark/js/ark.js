// The ark. Its size and shape are imagined: the Quran says only "planks and nails" (54:13).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch, lerp } from './common.js';
import { rng } from './textures.js';

const HL = 32, a_ = (z) => Math.min(1, Math.abs(z) / HL);
export const beam = (z) => 6.6 * Math.pow(Math.max(0, 1 - Math.pow(a_(z), 3)), .62) + .12;
export const deckY = (z) => 8.2 + 2.5 * Math.pow(a_(z), 2.6);
const keel = (z) => 6.2 * Math.pow(a_(z), 5), rail = (z) => deckY(z) + 1.15 + .9 * Math.pow(a_(z), 6);
export const HOUSE = { x: 3.1, z0: -4, z1: 17, h: 3.0 };
export const RAMP = { x0: 6.3, x1: 21.5, z: 6, w: 1.9, y: 3.9 };
export const rampY = (x, g) => lerp(RAMP.y, g, Math.min(1, Math.max(0, (x - RAMP.x0) / (RAMP.x1 - RAMP.x0))));
export const onRamp = (x, z) => x < RAMP.x1 && x > RAMP.x0 - 1 && Math.abs(z - RAMP.z) < RAMP.w;

// attributes: aP = (along, across, kind)  kind 0 hull, 1 deck, 2 beam/post, 3 dark, 4 lamp
const put = (g, kind, fn) => { const p = g.attributes.position, n = p.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const [u, v] = fn(p.getX(i), p.getY(i), p.getZ(i), i); a.set([u, v, kind], i * 3); } g.deleteAttribute('uv'); g.setAttribute('aP', new THREE.BufferAttribute(a, 3)); return g.index ? g.toNonIndexed() : g; };
const box = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0, kind = 2) => { const g = new THREE.BoxGeometry(w, h, d); const long = w >= h && w >= d ? 0 : h >= d ? 1 : 2; const q = put(g, kind, (a, b, c) => long === 0 ? [a, b + c] : long === 1 ? [b, a + c] : [c, a + b]); return q.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z); };
const beamBetween = (a, b, r = .11, kind = 2) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), l = A.distanceTo(B), g = put(new THREE.CylinderGeometry(r * .92, r, l, 7), kind, (x, y, z) => [y, x + z]); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())); const m = A.add(B).multiplyScalar(.5); return g.translate(m.x, m.y, m.z); };

function hull(ns, nv) {
  const pos = [], aP = [], idx = [];
  for (const s of [-1, 1]) { const base = pos.length / 3;
    for (let i = 0; i <= ns; i++) for (let j = 0; j <= nv; j++) { const z = lerp(-HL, HL, i / ns), v = j / nv, k = keel(z), t = rail(z); const bilge = Math.pow(1 - Math.pow(1 - Math.min(1, v * 1.02), 3.0), .62), flare = 1 + .07 * v; pos.push(s * (beam(z) * bilge * flare * (v < .001 ? .02 : 1)), lerp(k, t, v), z); aP.push(z, v * 26, 0); }
    for (let i = 0; i < ns; i++) for (let j = 0; j < nv; j++) { const a = base + i * (nv + 1) + j, b = a + nv + 1; s > 0 ? idx.push(a, a + 1, b, b, a + 1, b + 1) : idx.push(a, b, a + 1, b, b + 1, a + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aP', new THREE.Float32BufferAttribute(aP, 3)); g.setIndex(idx); g.computeVertexNormals(); return g.toNonIndexed();
}
function deck() {
  const pos = [], aP = [], idx = [], n = 60, m = 10; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const z = lerp(-HL + .8, HL - .8, i / n), x = lerp(-1, 1, j / m) * (beam(z) * 1.03 - .05); pos.push(x, deckY(z) + .06 * (1 - Math.pow(x / 6.6, 2)), z); aP.push(z, x * 3.2, 1); }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aP', new THREE.Float32BufferAttribute(aP, 3)); g.setIndex(idx); g.computeVertexNormals(); return g.toNonIndexed();
}
const hullX = (z, y) => { const v = Math.min(1, Math.max(0, (y - keel(z)) / (rail(z) - keel(z)))); return beam(z) * Math.pow(1 - Math.pow(1 - Math.min(1, v * 1.02), 3), .62) * (1 + .07 * v); };

export function woodMaterial(key = 'wood') {
  return patch(new THREE.MeshStandardMaterial({ roughness: .86, side: THREE.DoubleSide }), {
    vHead: 'attribute vec3 aP; varying vec3 vA; varying float vLy;', vBegin: 'vA=aP; vLy=position.y;', fHead: 'varying vec3 vA; varying float vLy; float gSeam; float gG;',
    fColor: `
      float kind=floor(vA.z+.5); float plank=kind<1.5?1.:0.; float row=floor(vA.y), fy=fract(vA.y);
      float rnd=fract(sin(row*127.1)*43758.5); float lx=vA.x/(kind<.5?5.2:4.1)+rnd*7., fx=fract(lx), cell=floor(lx); float r2=fract(sin((row*31.7+cell*17.3))*24634.63);
      float aw=clamp(length(vW-cameraPosition)*.018,.03,.3);
      gSeam=plank*max(1.-smoothstep(.0,.07+aw,min(fy,1.-fy)),(1.-smoothstep(0.,.008+aw*.05,min(fx,1.-fx)))*.9);
      gG=texture2D(uNoise,vec2(vA.x*.22+rnd*3.,vA.y*(kind<1.5?.55:2.6)+r2)).b; float fine=texture2D(uNoise,vec2(vA.x*.9,vA.y*3.1+r2*5.)).b;
      vec3 w=mix(vec3(.21,.115,.055),vec3(.50,.315,.165),gG*.75+fine*.35-.05)*(.74+.5*mix(.5,r2,plank));
      if(kind>1.5) w*=.86;
      // nails: pairs at every plank end
      float nd=length(vec2((min(fx,1.-fx)-.035)*4.6,(abs(fy-.5)-.24)*.42)); float nail=plank*(1.-smoothstep(.028,.045,nd))*exp(-aw*6.);
      // pitch: "coated" darker toward the keel, uneven
      float pitch=kind<.5?smoothstep(5.4,2.6,vLy+(gG-.5)*2.4):0.; w=mix(w,vec3(.045,.032,.024)*(.8+.6*fine),pitch*.82);
      w=mix(w,vec3(.03,.018,.01),gSeam*.8); w=mix(w,vec3(.10,.09,.085),nail);
      if(kind>2.5&&kind<3.5) w=vec3(.008,.006,.005);
      diffuseColor.rgb=w*mix(1.,.74,uWet);`,
    fNormal: `{ float gx=dFdx(gG),gy=dFdy(gG); normal=normalize(normal-normalize(vViewPosition)*0.+vec3(-gx,-gy,0.)*1.6-vec3(0.,gSeam*.12,0.)); }`,
    fEmissive: `{ vec3 I=normalize(vW-cameraPosition); vec3 nn=inverseTransformDirection(normal,viewMatrix); if(dot(nn,I)>0.) nn=-nn; vec3 r=reflect(I,nn); r.y=abs(r.y); float fr=.03+.6*pow(clamp(1.-dot(-I,nn),0.,1.),4.); totalEmissiveRadiance+=skyBase(r)*fr*uWet*(1.-gSeam*.6); if(vA.z>3.5) totalEmissiveRadiance+=vec3(3.2,1.55,.5); }`,
  }, key);
}

export function makeArk() {
  const P = [hull(76, 26), deck()], r = rng(9);
  // rail caps, wales and inner posts
  for (const s of [-1, 1]) {
    for (let i = 0; i < 44; i++) { const z0 = lerp(-HL + .3, HL - .3, i / 44), z1 = lerp(-HL + .3, HL - .3, (i + 1) / 44); P.push(beamBetween([s * hullX(z0, rail(z0)), rail(z0), z0], [s * hullX(z1, rail(z1)), rail(z1), z1], .13)); for (const h of [.52, .74]) { const y0 = lerp(keel(z0), rail(z0), h), y1 = lerp(keel(z1), rail(z1), h); P.push(beamBetween([s * (hullX(z0, y0) + .04), y0, z0], [s * (hullX(z1, y1) + .04), y1, z1], .11)); } }
    for (let z = -28; z <= 28; z += 2) { const x = s * (hullX(z, rail(z)) - .16); P.push(box(.14, 1.15, .18, x, deckY(z) + .55, z)); }
  }
  for (const z of [-HL, HL]) P.push(beamBetween([0, keel(z * .97) - .8, z * .955], [0, rail(z) + 1.7, z * 1.02], .30));
  for (let i = 0; i < 20; i++) { const z0 = lerp(-29, 29, i / 20), z1 = lerp(-29, 29, (i + 1) / 20); P.push(beamBetween([0, keel(z0) + .02, z0], [0, keel(z1) + .02, z1], .24)); }
  // deckhouse with a pitched roof
  const { x: hx, z0, z1, h } = HOUSE, y = 8.2, zc = (z0 + z1) / 2, len = z1 - z0; const wall = (w, hh, d, x, yy, z, along) => { const g = new THREE.BoxGeometry(w, hh, d); return put(g, 1, (a, b, c) => [(along ? c : a) + 20, b * 3.4 + 50]).translate(x, yy, z); };
  P.push(wall(.16, h, len, -hx, y + h / 2, zc, true), wall(.16, h, len, hx, y + h / 2, zc, true), wall(hx * 2, h, .16, 0, y + h / 2, z1, false)); P.push(wall(hx - .7, h, .16, -(hx + .7) / 2, y + h / 2, z0, false), wall(hx - .7, h, .16, (hx + .7) / 2, y + h / 2, z0, false), wall(1.4, h - 2.1, .16, 0, y + 2.1 + (h - 2.1) / 2, z0, false), box(1.4, 2.1, .1, 0, y + 1.05, z0 + .5, 0, 0, 0, 3));
  for (const s of [-1, 1]) { const g = new THREE.BoxGeometry(3.95, .12, len + 1.4); P.push(put(g, 1, (a, b, c) => [a * 1.3 + 9, c * 2.6 + 90]).rotateZ(-s * .42).translate(s * 1.72, y + h + .72, zc)); for (let k = 0; k <= 7; k++) P.push(box(.13, h, .15, s * (hx + .1), y + h / 2, lerp(z0, z1, k / 7))); for (let k = 0; k < 5; k++) P.push(box(.08, .5, .7, s * (hx + .06), y + 2, lerp(z0 + 2.5, z1 - 2.5, k / 4), 0, 0, 0, 3)); }
  for (const z of [z0, z1]) { const sh = new THREE.Shape(); sh.moveTo(-hx, 0); sh.lineTo(hx, 0); sh.lineTo(0, 1.42); sh.closePath(); const g = new THREE.ExtrudeGeometry(sh, { depth: .12, bevelEnabled: false }); P.push(put(g, 1, (a, b) => [a + 30, b * 3.4 + 70]).translate(0, y + h, z - .06)); }
  P.push(box(.2, .2, len + 1.5, 0, y + h + 1.52, zc));
  // side door, frame, hatch, stores, lamps
  P.push(box(.5, 2.9, 3.0, 6.26, 5.35, RAMP.z, 0, 0, 0, 3), box(.42, .3, 3.7, 6.62, 6.95, RAMP.z), box(.42, 3.2, .3, 6.55, 5.4, RAMP.z - 1.7), box(.42, 3.2, .3, 6.55, 5.4, RAMP.z + 1.7), box(.7, .3, 3.7, 6.5, 3.8, RAMP.z));
  P.push(box(2.6, .3, 2.2, 0, deckY(-13) + .2, -13), box(2.2, .08, 1.8, 0, deckY(-13) + .38, -13, 0, 0, 0, 3)); for (let k = 0; k < 5; k++) P.push(box(.09, .09, 2.1, -1 + k * .5, deckY(-13) + .42, -13));
  const barrel = (x, z) => put(new THREE.LatheGeometry([[0, 0], [.3, 0], [.37, .28], [.39, .48], [.37, .68], [.3, .95], [0, .95]].map((a) => new THREE.Vector2(...a)), 16), 1, (a, b, c) => [b * 2, Math.atan2(a, c) * 2.6 + 40]).translate(x, deckY(z) + .04, z); for (const [x, z] of [[-4.4, 20.5], [-3.6, 21], [-4.2, 21.6], [3.7, -8], [4.4, -8.5], [-4.6, -6.6]]) P.push(barrel(x, z));
  for (const [x, z, s, ry] of [[-3.2, 23, 1, .2], [3.4, 22.4, .9, -.3], [-4.0, -9, 1.0, .15], [-3.6, -9, .7, .5]]) P.push(put(new THREE.BoxGeometry(s, s * .8, s), 1, (a, b, c) => [(a + c) * 1.5, b * 5 + 60]).rotateY(ry).translate(x, deckY(z) + s * .4 + .04, z));
  for (const [x, z] of [[4.2, -17], [-3.6, -18.5], [-4.5, 13]]) for (let k = 0; k < 4; k++) { const g = new THREE.TorusGeometry(.42 - k * .05, .055, 6, 20).rotateX(Math.PI / 2); P.push(put(g, 2, (a, b, c) => [Math.atan2(a, c) * 6, b * 8]).translate(x, deckY(z) + .09 + k * .085, z)); }
  const lamps = [[-1.15, 10.35, -4.45], [1.15, 10.35, -4.45], [3.45, 10.3, 6.5], [-3.45, 10.3, 6.5]]; for (const [x, yy, z] of lamps) P.push(put(new THREE.SphereGeometry(.085, 10, 8), 4, () => [0, 0]).translate(x, yy, z), box(.2, .03, .2, x, yy + .15, z), box(.2, .03, .2, x, yy - .13, z));
  const g = mergeGeometries(P), mesh = new THREE.Mesh(g, woodMaterial('wood')); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  const ark = new THREE.Group(); ark.add(mesh); const lamp = new THREE.PointLight(0xffa04a, 0, 22, 1.7); lamp.position.set(0, 11.2, -6.5); ark.add(lamp); ark.userData.lamp = lamp; return ark;
}
// ramp, props under the hull, scaffolding: they stay behind when the water lifts her
export function makeYard(gy) {
  const P = [], len = Math.hypot(RAMP.x1 - RAMP.x0, RAMP.y), g0 = gy(RAMP.x1, RAMP.z), an = Math.atan2(RAMP.y - g0, RAMP.x1 - RAMP.x0), cx = (RAMP.x0 + RAMP.x1) / 2, cy = (RAMP.y + g0) / 2;
  P.push(put(new THREE.BoxGeometry(len, .16, RAMP.w * 2), 1, (a, b, c) => [c + 3, a * 2.8]).rotateZ(-an).translate(cx, cy - .06, RAMP.z)); for (let k = 0; k < 13; k++) { const t = (k + .5) / 13; P.push(box(.09, .07, RAMP.w * 2, lerp(RAMP.x0, RAMP.x1, t), lerp(RAMP.y, g0, t) + .05, RAMP.z, 0, 0, -an)); }
  for (const s of [-1, 1]) P.push(box(len, .24, .16, cx, cy - .1, RAMP.z + s * RAMP.w, 0, 0, -an)); for (const x of [9.5, 13, 16.5]) for (const s of [-1, 1]) P.push(beamBetween([x, gy(x, RAMP.z) - .3, RAMP.z + s * 1.6], [x, rampY(x, g0) - .1, RAMP.z + s * 1.6], .13));
  const stock = P.length;
  for (let z = -26; z <= 26; z += 4) for (const s of [-1, 1]) { if (s > 0 && Math.abs(z - RAMP.z) < 3.4) continue; const y = 4.6; P.push(beamBetween([s * (hullX(z, y) + 3.4), gy(s * 9, z) - .2, z], [s * hullX(z, y), y, z], .17)); }
  for (let z = -24; z <= 24; z += 3) P.push(box(2.4, .85, .7, 0, .25, z));
  for (const [zA, zB] of [[-27, -4], [12, 27]]) for (const s of [1, -1]) { const xo = 8.8; for (let z = zA; z <= zB; z += 3.8) { P.push(beamBetween([s * xo, gy(s * xo, z) - .2, z], [s * xo, 10.4, z], .09), beamBetween([s * (xo - 1.6), 0, z], [s * (xo - 1.6), 9.6, z], .08)); for (const y of [3.1, 6.3, 9]) P.push(beamBetween([s * (xo + .3), y, z], [s * (xo - 2.1), y, z], .06)); } for (const y of [3.18, 6.38]) P.push(put(new THREE.BoxGeometry(1.35, .07, zB - zA + 1), 1, (a, b, c) => [c, a * 3]).translate(s * (xo - .8), y, (zA + zB) / 2)); for (const y of [4.2, 7.4, 9.4]) P.push(beamBetween([s * (xo + .1), y, zA - .5], [s * (xo + .1), y, zB + .5], .06)); P.push(beamBetween([s * (xo + .1), .3, zA], [s * (xo + .1), 9, zA + 8], .06)); }
  const mk = (a) => { const m = new THREE.Mesh(mergeGeometries(a), woodMaterial('wood')); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; return m; };
  return { ramp: mk(P.slice(0, stock)), stocks: mk(P.slice(stock)) };
}
export function plankGeometry(l = 2.6) { return put(new THREE.BoxGeometry(l, .055, .24), 1, (a, b, c) => [a, c * 2.2 + .5 + (b > 0 ? 3 : 7)]); }
export function makePiles(gy, spots) {
  const P = [], r = rng(4); for (const [x, z, n, ry] of spots) for (let i = 0; i < n; i++) P.push(plankGeometry(2.6 + r() * 1.6).rotateY(ry + (r() - .5) * .16).translate(x + (i % 4 - 1.5) * .27 * Math.sin(ry), gy(x, z) + .06 + (i >> 2) * .062, z + (i % 4 - 1.5) * .27 * Math.cos(ry)));
  for (let i = 0; i < 7; i++) P.push(beamBetween([48 + i % 3 * .5, gy(50, -6) + .25 + (i / 3 | 0) * .42, -10], [48.2 + i % 3 * .5, gy(50, -6) + .25 + (i / 3 | 0) * .42, -3.5], .22));
  const m = new THREE.Mesh(mergeGeometries(P), woodMaterial('wood')); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; return m;
}
// The oven (tannur) from which the water first boiled: clay dome with an open mouth.
export function makeOven(x, y, z) {
  const g = new THREE.LatheGeometry([[1.0, -.1], [1.02, .25], [.92, .7], [.72, 1.05], [.47, 1.25], [.40, 1.27], [.38, 1.2], [.60, .95], [.74, .5], [.74, .1], [0, .05]].map((a) => new THREE.Vector2(...a)), 34);
  const m = new THREE.Mesh(g, patch(new THREE.MeshStandardMaterial({ roughness: .95, side: THREE.DoubleSide }), { fColor: 'vec4 a=texture2D(uNoise,vec2(vW.x+vW.z,vW.y)*.5),b=texture2D(uNoise,vec2(vW.x-vW.z,vW.y)*1.7); diffuseColor.rgb=mix(vec3(.30,.165,.10),vec3(.50,.31,.20),a.b*.6+b.b*.4)*mix(1.,.5,uWet)*mix(.35,1.,smoothstep(1.32,1.05,vW.y));', fNormal: '{vec2 s=texture2D(uNoise,vec2(vW.x+vW.z,vW.y)*.8).rg-.5; normal=normalize(normal+vec3(s,0.)*.9);}' }, 'clay')); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m;
}
