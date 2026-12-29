import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch, groundY, L, HALF } from './common.js';
import { fbm, noise, rng } from './textures.js';

// Three characters of stone: rounded boulder, split slab, wind-cut fin.
export function rockGeometry(kind = 0) {
  let g = new THREE.IcosahedronGeometry(1, 5); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g);
  const p = g.attributes.position, v = new THREE.Vector3(), o = kind * 17.3, cap = [.62, .34, .95][kind], wide = [.82, .95, .55][kind];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const n = 0.62 + 0.62 * fbm(v.x * 1.3 + 9 + v.z + o, v.y * 1.3 + 4 - v.z * 0.7 + o, 4) + 0.12 * noise(v.x * 6 + 40 + o, v.z * 6 + v.y * 5 + 40); v.multiplyScalar(n);
    v.x = Math.sign(v.x) * Math.min(Math.abs(v.x), wide); v.y = Math.min(v.y, cap) * 0.85; const bed = Math.floor(v.y * 7 + noise(v.x * 2 + o, v.z * 2) * 1.5); v.x *= 1 - .055 * (bed & 1); v.z *= 1 - .045 * (bed & 1); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); return g;
}
// Date palms: 0 tall and leaning, 1 young and full, 2 two trunks from one root.
export function palmGeometry(kind = 0) {
  const P = [], r = rng(3 + kind * 7);
  const paint = (g, col, j = 0) => { g.deleteAttribute('uv'); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = 1 + (((i / 3 | 0) * 7919 % 13) / 13 - .5) * j; a.set([col[0] * k, col[1] * k, col[2] * k], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g.index ? g.toNonIndexed() : g; };
  const tree = (tx, h, tz, fronds, size, seed) => {
    const top = new THREE.Vector3(tx, h, tz), c = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.4, 0), new THREE.Vector3(tx * .14, h * .33, 0), new THREE.Vector3(tx * .5, h * .68, tz * .5), top]), S = Math.round(h * 5), t = new THREE.TubeGeometry(c, S, 1, 8), p = t.attributes.position;
    for (let i = 0; i <= S; i++) { const o = c.getPointAt(i / S), rad = (0.27 - 0.12 * i / S + .13 * Math.exp(-i * .5)) * (i % 2 ? 1.16 : 0.92) * (.8 + size * .2); for (let j = 0; j <= 8; j++) { const k = i * 9 + j, b = 1 + .10 * Math.sin(j * 2.36 + i * 1.7); p.setXYZ(k, o.x + (p.getX(k) - o.x) * rad * b, o.y + (p.getY(k) - o.y) * rad, o.z + (p.getZ(k) - o.z) * rad * b); } }
    t.computeVertexNormals(); P.push(paint(t, [0.2, 0.135, 0.085], .5));
    for (let f = 0; f < fronds; f++) {
      const u = f / fronds, az = f * 2.4 + seed + r() * 0.4, el = 1.2 - u * 2.15 + (r() - .5) * .25, len = (2.5 + r() * 0.9) * size, dir = new THREE.Vector3(Math.cos(az), 0, Math.sin(az)), sd = new THREE.Vector3(-dir.z, 0, dir.x), pos = [], twist = (r() - .5) * .5, dead = el < -.55;
      const at = (s) => top.clone().addScaledVector(dir, len * s * Math.cos(el * (1 - s * 0.5)) * (dead ? .62 : 1)).add(new THREE.Vector3(0, len * (s * Math.sin(el) - s * s * 0.95) * (dead ? .7 : 1), 0));
      for (let k = 1; k < 24; k++) for (const e of [-1, 1]) {
        if (r() < (dead ? .3 : .05)) continue; const s = k / 24, a = at(s), b = at(Math.min(1, s + 0.05)), l = (0.62 * Math.sin(Math.PI * Math.min(1, s * 0.86 + 0.12)) + 0.05) * size * (.8 + r() * .35) * (dead ? .6 : 1);
        pos.push(...a.toArray(), ...b.toArray(), ...at(Math.min(1.08, s + 0.13)).addScaledVector(sd, e * l).add(new THREE.Vector3(0, -l * (0.42 + e * twist), 0)).toArray());
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); P.push(paint(g, dead ? [0.27, 0.19, 0.095] : u > .55 ? [0.135, 0.150, 0.055] : [0.085, 0.140, 0.052], .45));
    }
    for (let f = 0; f < 4; f++) { const a = seed + f * 1.7; for (let k = 0; k < 7; k++) { const g = new THREE.OctahedronGeometry(.085 * size, 0); g.translate(top.x + Math.cos(a) * (.34 + .03 * k), top.y - .25 - k * .10, top.z + Math.sin(a) * (.34 + .03 * k)); P.push(paint(g, [.24, .095, .035], .4)); } } // dates
  };
  if (kind === 0) tree(1.1, 7.6, .3, 30, 1, 0); else if (kind === 1) tree(-.25, 3.6, .2, 26, .95, 1); else { tree(1.5, 6.4, -.5, 24, .92, 0); tree(-1.1, 5.0, .7, 22, .85, 2); }
  return mergeGeometries(P);
}
// A dressed block with worn corners.
export function blockGeometry() {
  let g = new THREE.BoxGeometry(1, 1, 1, 5, 4, 4); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), e = Math.max(0, Math.abs(x) + Math.abs(y) - .82) + Math.max(0, Math.abs(z) + Math.abs(y) - .82) + Math.max(0, Math.abs(x) + Math.abs(z) - .82), k = 1 - .16 * e * (.4 + 1.2 * noise(x * 4 + 11, y * 4 + z * 3 + 7)) - .02 * noise(x * 9 + 3, z * 9 + y * 5 + 3); p.setXYZ(i, x * k, y * k, z * k); }
  g.computeVertexNormals(); return g;
}
// Dry desert scrub.
export function tuftGeometry() {
  const r = rng(9), pos = [], c = []; for (let i = 0; i < 22; i++) { const a = r() * 6.28, l = .22 + r() * .34, o = .10 + r() * .42, b = r() * .05, w = .008 + r() * .008, x = Math.cos(a), z = Math.sin(a); pos.push(x * b - z * w, 0, z * b + x * w, x * b + z * w, 0, z * b - x * w, x * (b + o), l, z * (b + o)); const k = .7 + r() * .5; for (let j = 0; j < 3; j++) c.push(.27 * k, .20 * k, .095 * k); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); return g;
}
// Distant temple precinct and pyramids, positioned in world space behind the player's starting point.
// Stone courses set back one on another, corners worn, the smooth casing surviving only near the summit.
function pyramid(h) {
  const N = 46, C = 14, B = h * .79, pos = [], half = (y) => B * (1 - y / h), jag = (s, j, i) => (noise(i * .9 + s * 31 + 7, j * .55 + h) - .5) * h * .018 + (noise(i * .23 + s * 9, j * .12 + h) - .5) * h * .03;
  const pt = (s, u, y, r, d) => { const a = (u * 2 - 1) * r, q = r - d; return s === 0 ? [a, y, q] : s === 1 ? [q, y, -a] : s === 2 ? [-a, y, -q] : [-q, y, a]; };
  for (let s = 0; s < 4; s++) for (let j = 0; j < N; j++) { const y0 = h * j / N, y1 = h * (j + 1) / N, cased = j > N * .80, r0 = half(y0), r1 = half(y1); for (let i = 0; i < C; i++) {
    const d = (k) => cased || k === 0 || k === C ? 0 : Math.max(0, jag(s, j, k)), u0 = i / C, u1 = (i + 1) / C, top = cased ? r1 : r0; const a = pt(s, u0, y0, r0, d(i)), b = pt(s, u1, y0, r0, d(i + 1)), c = pt(s, u1, y1, top, d(i + 1)), e = pt(s, u0, y1, top, d(i)); pos.push(...a, ...b, ...c, ...a, ...c, ...e);
    if (!cased) { const f = pt(s, u1, y1, r1, 0), g = pt(s, u0, y1, r1, 0); pos.push(...e, ...c, ...f, ...e, ...f, ...g); }
  } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.computeVertexNormals(); return g;
}
export function egyptGeometry() {
  const P = [], push = (g, x, y, z, ry = 0) => { g.rotateY(ry); g.translate(x, y, z); g.deleteAttribute('uv'); P.push(g.index ? g.toNonIndexed() : g); };
  const slab = (w, h, d, tw, td) => { const g = new THREE.BoxGeometry(w, h, d, 1, 6, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = (p.getY(i) + h / 2) / h; p.setX(i, p.getX(i) * (1 - (1 - tw) * k)); p.setZ(i, p.getZ(i) * (1 - (1 - td) * k)); } g.computeVertexNormals(); return g; };
  const temple = (X, Z, s, ry) => {
    const c = Math.cos(ry), n = Math.sin(ry), at = (x, z) => [X + (x * c + z * n) * s, Z + (-x * n + z * c) * s], Y = groundY(X, Z) - 3;
    const add = (g, x, y, z) => { g.scale(s, s, s); const [a, b] = at(x, z); push(g, a, Y + y * s, b, ry); };
    for (const e of [-1, 1]) {
      add(slab(25, 29, 9, .86, .6), e * 17.5, 14.5, 0); add(new THREE.BoxGeometry(23, 1.4, 7), e * 17.5, 29.6, 0); add(slab(21.8, 1.2, 6, 1.09, 1.25), e * 17.5, 28.6, 0);
      add(slab(2.6, 25, 2.6, .62, .62), e * 11, 12.5, -13); add(new THREE.ConeGeometry(1.15, 2.4, 4).rotateY(Math.PI / 4), e * 11, 26.2, -13);
      add(slab(2.8, 15, 72, .7, 1), e * 27, 7.5, 40); add(new THREE.BoxGeometry(3, .9, 72.6), e * 27, 15.3, 40);
      for (let k = 0; k < 14; k++) if ((k * 7 + (e > 0 ? 3 : 0)) % 9) add(new THREE.BoxGeometry(2.2, 1.5, 3), e * 27, 16.3, 6.5 + k * 5.2); // battlements, some fallen
      for (const w of [-1, 1]) add(new THREE.CylinderGeometry(.55, .6, 28, 8), e * 17.5 + w * 12.2, 14.4, -4.4); // corner mouldings
      for (const w of [-1, 1]) add(new THREE.CylinderGeometry(.22, .34, 36, 6), e * 17.5 + w * 6, 18, -5.6); // flag masts
      for (let k = 0; k < 6; k++) { add(new THREE.CylinderGeometry(1.35, 1.6, 15, 12), e * 13, 7.5, 12 + k * 7); add(new THREE.CylinderGeometry(2.3, 1.35, 2.2, 12), e * 13, 15.8, 12 + k * 7); add(new THREE.BoxGeometry(3.6, 1.6, 7.2), e * 13, 17.6, 12 + k * 7); }
    }
    add(new THREE.BoxGeometry(11, 3, 7), 0, 17, 0); add(new THREE.BoxGeometry(46, 19, 26), 0, 9.5, 74); add(new THREE.BoxGeometry(49, 1.6, 28), 0, 19.6, 74);
  };
  temple(-62, 330, 1, 0.22); temple(130, 420, 0.85, -0.3);
  for (const [x, z, h] of [[-250, 610, 120], [-60, 690, 150], [170, 660, 95]]) push(pyramid(h), x, groundY(x, z) - 12, z);
  return mergeGeometries(P);
}

// Dressed limestone: joints, chipped arrises, stains, sand banked at the foot. far = built masses, whose joints are drawn; otherwise real blocks.
const stone2 = (far) => patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), { fog: far ? .40 : 1, fHead: 'float gJ;', fColor: `
    vec3 fn=normalize(cross(dFdx(vW),dFdy(vW))); float u=abs(fn.x)>abs(fn.z)?vW.z:vW.x; vec2 w=vec2(u,vW.y);
    float n=texture2D(uNoise,w*.021).b, m=texture2D(uNoise,w*vec2(.17,.21)).b, f=texture2D(uNoise,w*.9).b, run_=texture2D(uNoise,vec2(u*.11,vW.y*.012)).b;
    vec3 c=mix(vec3(.38,.245,.145),vec3(.66,.49,.31),n*.65+m*.45); gJ=0.;
    ${far ? `float R=vW.z>520.?h_(1.):h_(0.); vec2 k=vec2(u/(R*2.3),vW.y/R); float row=floor(k.y); k.x+=.5*mod(row,2.)+.21*sin(row*4.7); vec2 q=fract(k), fw=fwidth(k)*1.1+.012; float wob_=(m-.5)*.05;
    float j=smoothstep(0.,.035+fw.x,min(q.x,1.-q.x)+wob_)*smoothstep(0.,.06+fw.y,min(q.y,1.-q.y)+wob_), fade=1.-smoothstep(.45,1.1,max(fw.x,fw.y)); gJ=(j-1.)*fade; c*=mix(.90,.66+.34*j,fade); c*=mix(1.,.88+.24*texture2D(uNoise,(floor(k)+.5)*.173).b,fade);` : ''}
    c*=.80+.36*smoothstep(.25,.62,m)*(.6+.5*f); c=mix(c,c*vec3(.60,.52,.48),smoothstep(.52,.74,run_)*.45); // water stains and soot
    c=mix(c,vec3(.60,.42,.255),.55*smoothstep(.4,.9,fn.y)); // sand on ledges
    ${far ? '' : `c=mix(c,vec3(.56,.38,.225)*(.85+.3*f),smoothstep(1.7,.2,vW.y-.04*min(max(vW.z,0.),60.)+m)*.7);
    #ifdef USE_INSTANCING_COLOR
    c*=vColor;
    #endif`}
    diffuseColor.rgb=c;`.replace(/h_\((\d)\.\)/g, (_, a) => a === '1' ? '3.4' : '1.5'),
  fNormal: `{ vec2 s=(texture2D(uNoise,vec2(vW.x+vW.z,vW.y)*.35).rg-.5)*${far ? '.8' : '1.5'}; normal=normalize(normal+vec3(s,0.)); }`,
  fEmissive: 'totalEmissiveRadiance+=diffuseColor.rgb*uHorizon*vec3(.40,.27,.18);' }, far ? 'temple' : 'block');

export function makeProps(g, q) {
  const grp = new THREE.Group(), r = rng(21), o = new THREE.Object3D();
  const stone = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), { fColor: `vec4 a=texture2D(uNoise,vW.xz*.07+vW.y*.05),b=texture2D(uNoise,vec2(vW.x+vW.z,vW.y)*.35); float sb=smoothstep(.5,2.,-(vW.z+wob(vW.x)))*step(-(vW.z+wob(vW.x)),L);
    vec3 c=mix(vec3(.26,.17,.11),vec3(.46,.32,.21),a.b*.6+b.b*.5); vec3 s=mix(vec3(.10,.095,.075),vec3(.27,.25,.19),b.b)*mix(vec3(1.),vec3(.7,1.,.62),smoothstep(.5,.7,a.b)); float lay=.5+.5*sin(vW.y*9.+a.b*14.+b.b*5.); c*=.78+.34*lay; c=mix(c,vec3(.55,.38,.23),.55*smoothstep(.35,.85,inverseTransformDirection(normalize(vNormal),viewMatrix).y)*(1.-sb)); float cr_=texture2D(uNoise,vec2(vW.x-vW.z,vW.y*1.4)*.9).b; c*=.72+.5*smoothstep(.30,.52,cr_);
    #ifdef USE_INSTANCING_COLOR
    c*=vColor;
    #endif
    diffuseColor.rgb=mix(c,s,sb);`,
    fNormal: `{vec2 s=texture2D(uNoise,vec2(vW.x+vW.z,vW.y)*.4).rg-.5; normal=normalize(normal+vec3(s,0.)*1.7);}`,
    fEmissive: `{ float sb=smoothstep(.5,2.,-vW.z)*step(-vW.z,L); vec3 I=normalize(vW-cameraPosition); vec3 nn=inverseTransformDirection(normal,viewMatrix); vec3 rr=reflect(I,nn); rr.y=abs(rr.y); totalEmissiveRadiance+=skyBase(rr)*sb*.13*(.3+pow(clamp(1.-dot(-I,nn),0.,1.),3.)); }` }, 'stone');
  const N = 260, rocks = [];
  const col = new THREE.Color(), tint = (h, s, l) => col.setHSL(.075 + (r() - .5) * h, s, 1).multiplyScalar(l * (.72 + r() * .5));
  // draws one list of placements as an instanced mesh per variant
  const scatter = (geos, mat, list, hue = .02) => geos.map((geo, k) => { const L_ = list.filter((_, i) => i % geos.length === k), m = new THREE.InstancedMesh(geo, mat, L_.length); L_.forEach(([x, y, z, rx, ry, rz, sx, sy, sz], i) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.set(sx, sy, sz); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, col.setRGB(1, 1 - r() * hue * 6, 1 - r() * hue * 12).multiplyScalar(.74 + r() * .44)); }); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); grp.add(m); return m; });
  // natural scatter: a place is kept if the ground noise favours it, so things gather and thin out
  const place = (n, f, k = .5, sc = .045) => { const out = []; for (let t = 0; t < n * 14 && out.length < n; t++) { const [x, z] = f(); if (noise(x * sc + 90, z * sc + 40) > k + (r() - .5) * .3) out.push([x, z]); } return out; };
  const side = () => r() < .5 ? -1 : 1;
  const rock = (x, z, s) => rocks.push([x, groundY(x, z) + s * .06, z, (r() - .5) * .5, r() * 6.3, (r() - .5) * .5, s * (.8 + r() * .6), s * (.7 + r() * .5), s]);
  for (let i = 0; i < 165; i++) { const z = -14 - r() * (L - 28), s = .14 + Math.pow(r(), 4) * 1.5, e = side(); rock(e * (s > .6 ? HALF - .6 - r() * 1.6 : HALF - .3 - Math.pow(r(), 2.2) * 6.5), z, s); }
  for (const [x, z] of place(120, () => [side() * (12 + r() * 100), 8 + r() * 190])) rock(x, z, .12 + Math.pow(r(), 3) * (Math.abs(x) > 48 ? 3.4 : 1.2));
  for (const [x, z] of place(80, () => [side() * (8 + r() * 90), -L - 8 - r() * 130])) rock(x, z, .15 + Math.pow(r(), 3) * 3);
  scatter(g.rocks, stone, rocks);
  { const list = []; for (const [x, z] of place(Math.round(q.people * 2.6), () => { const far = r() < .25; return [(r() - .5) * 100, far ? -L - 6 - r() * 70 : 6 + r() * 150]; }, .52, .11)) { const s = .025 + Math.pow(r(), 3) * .10; list.push([x, groundY(x, z) + s * .2, z, r() * 3, r() * 6, r() * 3, s * 1.3, s * .8, s]); } // gravel
    const gm = scatter([new THREE.IcosahedronGeometry(1, 1)], stone, list); gm[0].castShadow = false; }

  const leaf = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), {
    vHead: ' ', vBegin: 'float _k=smoothstep(4.,8.,position.y); transformed.x+=_k*.16*sin(uTime*1.3+position.z*1.2+position.y); transformed.y+=_k*.10*sin(uTime*2.1+position.x*2.);',
    fEmissive: 'totalEmissiveRadiance+=diffuseColor.rgb*uHorizon*.35+diffuseColor.rgb*uSunCol*pow(max(dot(normalize(vW-cameraPosition),uSunDir),0.),3.)*.8;' }, 'palm');
  const spots = [[-13, 24], [-17, 31], [-15.5, 38], [21, 20], [25, 27], [38, 44], [-34, 58], [19, 74], [-22, 92], [30, 104], [-27, 128], [17, 146], [-18, -L - 30], [-24, -L - 38], [20, -L - 34], [27, -L - 45], [23, -L - 52], [-40, -L - 60], [44, -L - 66]];
  for (const [x, z] of place(46, () => [side() * (34 + Math.pow(r(), 1.4) * 120), 12 + r() * 250], .5, .028)) spots.push([x, z]);
  for (const [x, z] of place(22, () => [side() * (26 + r() * 110), -L - 26 - r() * 110], .5, .028)) spots.push([x, z]);
  scatter(g.palms, leaf, spots.map(([x, z]) => { const s = .78 + r() * .55; return [x, groundY(x, z) - .1, z, (r() - .5) * .10, r() * 6.3, (r() - .5) * .10, s, s * (.88 + r() * .28), s]; }), .03);
  const near = spots.flatMap(([x, z]) => [0, 1, 2].map(() => [x + (r() - .5) * 7, z + (r() - .5) * 7])), scrub = [...near, ...place(q.people, () => [side() * (9 + r() * 80), r() < .3 ? -L - 14 - r() * 80 : 14 + r() * 160], .54, .06)].map(([x, z]) => { const s = .6 + r() * 1.1; return [x, groundY(x, z) - .02, z, 0, r() * 6.3, 0, s, s * (.7 + r() * .6), s]; });
  scatter([g.tuft], leaf, scrub)[0].castShadow = false;

  // Ruined precinct walls either side of the road out of Egypt: one worn block, laid course by course
  { const list = []; let k = 0; const wall = (x0, z0, ang, len, top) => { const c = Math.cos(ang), s = Math.sin(ang), W = 1.9, H = .82; for (let j = 0; j < top; j++) for (let i = 0; i < len / W; i++) {
      const u = i * W + (j & 1) * W * .5, ruin = top * (.30 + .85 * noise(u * .16 + x0, z0 * .1 + 5)); if (j > ruin || (j > ruin - 1.6 && r() < .4)) continue; const x = x0 + c * u, z = z0 + s * u, b = groundY(x0 + c * len * .5, z0 + s * len * .5) - .9;
      list.push([x + (r() - .5) * .05, b + H * (j + .5), z + (r() - .5) * .07, 0, -ang + (r() - .5) * .025, (r() - .5) * .012, W * (.95 + r() * .035), H * (.955 + r() * .03), 1.5 - j * .035 + r() * .10]); k++; }
      for (let i = 0; i < len / 3; i++) { const u = r() * len, d = (1.4 + r() * 3) * side(), x = x0 + c * u - s * d, z = z0 + s * u + c * d, q_ = .5 + r() * .5; list.push([x, groundY(x, z) + .12, z, (r() - .5) * .9, r() * 6, (r() - .5) * .9, 1.6 * q_, .8 * q_, 1.2 * q_]); } }; // fallen blocks
    wall(31, 176, .10, 40, 9); wall(-31, 176, Math.PI - .10, 40, 9); wall(33, 178, 1.35, 46, 8); wall(-33, 178, Math.PI - 1.35, 46, 8); wall(56, 128, 1.15, 26, 5); wall(-58, 112, Math.PI - 1.0, 24, 5);
    scatter([g.block], stone2(), list, .015); }

  const temple = stone2(true);
  const e = new THREE.Mesh(g.egypt, temple); e.frustumCulled = false; grp.add(e);
  return grp;
}
