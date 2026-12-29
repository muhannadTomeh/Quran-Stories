import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch, groundY, L, HALF } from './common.js';
import { fbm, noise, rng } from './textures.js';

export function rockGeometry() {
  let g = new THREE.IcosahedronGeometry(1, 4); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = 0.62 + 0.62 * fbm(v.x * 1.3 + 9 + v.z, v.y * 1.3 + 4 - v.z * 0.7, 4) + 0.12 * noise(v.x * 6 + 40, v.z * 6 + v.y * 5 + 40); v.multiplyScalar(n); v.x = Math.sign(v.x) * Math.min(Math.abs(v.x), 0.82); v.y = Math.min(v.y, 0.62) * 0.85; p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return g;
}
export function palmGeometry() {
  const P = [], r = rng(3), top = new THREE.Vector3(1.1, 7.6, 0.3);
  const c = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.4, 0), new THREE.Vector3(0.15, 2.5, 0), new THREE.Vector3(0.55, 5.2, 0.15), top]);
  const t = new THREE.TubeGeometry(c, 46, 1, 9), p = t.attributes.position;
  for (let i = 0; i <= 46; i++) { const o = c.getPointAt(i / 46), rad = (0.27 - 0.12 * i / 46) * (i % 2 ? 1.13 : 0.95); for (let j = 0; j <= 9; j++) { const k = i * 10 + j; p.setXYZ(k, o.x + (p.getX(k) - o.x) * rad, o.y + (p.getY(k) - o.y) * rad, o.z + (p.getZ(k) - o.z) * rad); } }
  t.computeVertexNormals(); const paint = (g, col) => { g.deleteAttribute('uv'); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(col, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g.index ? g.toNonIndexed() : g; };
  P.push(paint(t, [0.2, 0.135, 0.085]));
  for (let f = 0; f < 26; f++) {
    const az = f * 2.4 + r() * 0.3, el = 1.15 - f / 26 * 1.75, len = 2.7 + r() * 0.7, dir = new THREE.Vector3(Math.cos(az), 0, Math.sin(az)), sd = new THREE.Vector3(-dir.z, 0, dir.x), pos = [];
    const at = (s) => top.clone().addScaledVector(dir, len * s * Math.cos(el * (1 - s * 0.5))).add(new THREE.Vector3(0, len * (s * Math.sin(el) - s * s * 0.95), 0));
    for (let k = 1; k < 24; k++) for (const e of [-1, 1]) {
      const s = k / 24, a = at(s), b = at(Math.min(1, s + 0.05)), l = 0.62 * Math.sin(Math.PI * Math.min(1, s * 0.86 + 0.12)) + 0.05;
      const tip = at(Math.min(1.08, s + 0.13)).addScaledVector(sd, e * l).add(new THREE.Vector3(0, -l * 0.42, 0));
      pos.push(...a.toArray(), ...b.toArray(), ...tip.toArray());
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    P.push(paint(g, el < -0.35 ? [0.27, 0.2, 0.1] : [0.10, 0.145, 0.055]));
  }
  return mergeGeometries(P);
}
// Distant temple precinct and pyramids, positioned in world space behind the player's starting point.
export function egyptGeometry() {
  const P = [], push = (g, x, y, z, ry = 0) => { g.rotateY(ry); g.translate(x, y, z); g.deleteAttribute('uv'); P.push(g.index ? g.toNonIndexed() : g); };
  const slab = (w, h, d, tw, td) => { const g = new THREE.BoxGeometry(w, h, d, 1, 6, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = (p.getY(i) + h / 2) / h; p.setX(i, p.getX(i) * (1 - (1 - tw) * k)); p.setZ(i, p.getZ(i) * (1 - (1 - td) * k)); } g.computeVertexNormals(); return g; };
  const temple = (X, Z, s, ry) => {
    const c = Math.cos(ry), n = Math.sin(ry), at = (x, z) => [X + (x * c + z * n) * s, Z + (-x * n + z * c) * s], Y = groundY(X, Z) - 3;
    const add = (g, x, y, z) => { g.scale(s, s, s); const [a, b] = at(x, z); push(g, a, Y + y * s, b, ry); };
    for (const e of [-1, 1]) {
      add(slab(25, 29, 9, .86, .6), e * 17.5, 14.5, 0); add(new THREE.BoxGeometry(23, 1.4, 7), e * 17.5, 29.6, 0); add(slab(21.8, 1.2, 6, 1.09, 1.25), e * 17.5, 28.6, 0);
      add(slab(2.6, 25, 2.6, .62, .62), e * 11, 12.5, -13); add(new THREE.ConeGeometry(1.15, 2.4, 4).rotateY(Math.PI / 4), e * 11, 26.2, -13);
      add(new THREE.BoxGeometry(2.4, 15, 72), e * 27, 7.5, 40);
      for (let k = 0; k < 6; k++) { add(new THREE.CylinderGeometry(1.35, 1.6, 15, 12), e * 13, 7.5, 12 + k * 7); add(new THREE.CylinderGeometry(2.3, 1.35, 2.2, 12), e * 13, 15.8, 12 + k * 7); add(new THREE.BoxGeometry(3.6, 1.6, 7.2), e * 13, 17.6, 12 + k * 7); }
    }
    add(new THREE.BoxGeometry(11, 3, 7), 0, 17, 0); add(new THREE.BoxGeometry(46, 19, 26), 0, 9.5, 74); add(new THREE.BoxGeometry(49, 1.6, 28), 0, 19.6, 74);
  };
  temple(-62, 330, 1, 0.22); temple(130, 420, 0.85, -0.3);
  for (const [x, z, h] of [[-250, 610, 120], [-60, 690, 150], [170, 660, 95]]) push(new THREE.ConeGeometry(h * 1.12, h, 4, 24).rotateY(Math.PI / 4), x, groundY(x, z) + h / 2 - 12, z);
  return mergeGeometries(P);
}

export function makeProps(g, q) {
  const grp = new THREE.Group(), r = rng(21), o = new THREE.Object3D();
  const stone = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), { fColor: `vec4 a=texture2D(uNoise,vW.xz*.07+vW.y*.05),b=texture2D(uNoise,vec2(vW.x+vW.z,vW.y)*.35); float sb=smoothstep(.5,2.,-(vW.z+wob(vW.x)))*step(-(vW.z+wob(vW.x)),L);
    vec3 c=mix(vec3(.26,.17,.11),vec3(.46,.32,.21),a.b*.6+b.b*.5); vec3 s=mix(vec3(.10,.095,.075),vec3(.27,.25,.19),b.b)*mix(vec3(1.),vec3(.7,1.,.62),smoothstep(.5,.7,a.b)); diffuseColor.rgb=mix(c,s,sb);`,
    fNormal: `{vec2 s=texture2D(uNoise,vec2(vW.x+vW.z,vW.y)*.4).rg-.5; normal=normalize(normal+vec3(s,0.)*1.7);}`,
    fEmissive: `{ float sb=smoothstep(.5,2.,-vW.z)*step(-vW.z,L); vec3 I=normalize(vW-cameraPosition); vec3 nn=inverseTransformDirection(normal,viewMatrix); vec3 rr=reflect(I,nn); rr.y=abs(rr.y); totalEmissiveRadiance+=skyBase(rr)*sb*.13*(.3+pow(clamp(1.-dot(-I,nn),0.,1.),3.)); }` }, 'stone');
  const N = 260, rocks = new THREE.InstancedMesh(g.rock, stone, N);
  for (let i = 0; i < N; i++) {
    let x, z, s; const e = r() < 0.5 ? -1 : 1;
    if (i < 165) { z = -14 - r() * (L - 28); x = e * (HALF - 0.3 - Math.pow(r(), 2.2) * 6.5); s = 0.14 + Math.pow(r(), 4) * 1.5; if (s > 0.6) x = e * (HALF - 0.6 - r() * 1.6); }
    else if (i < 215) { z = 8 + r() * 165; x = e * (9 + r() * 90); s = 0.15 + Math.pow(r(), 3) * 1.9; }
    else { z = -L - 8 - r() * 120; x = e * (8 + r() * 80); s = 0.2 + Math.pow(r(), 3) * 3; }
    o.position.set(x, groundY(x, z) + s * 0.12, z); o.rotation.set((r() - 0.5) * 0.5, r() * 6.3, (r() - 0.5) * 0.5); o.scale.set(s * (0.8 + r() * 0.6), s * (0.7 + r() * 0.5), s); o.updateMatrix(); rocks.setMatrixAt(i, o.matrix);
  }
  rocks.castShadow = rocks.receiveShadow = true; rocks.frustumCulled = false; grp.add(rocks);

  const leaf = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), {
    vHead: ' ', vBegin: 'float _k=smoothstep(4.,8.,position.y); transformed.x+=_k*.16*sin(uTime*1.3+position.z*1.2+position.y); transformed.y+=_k*.10*sin(uTime*2.1+position.x*2.);',
    fEmissive: 'totalEmissiveRadiance+=diffuseColor.rgb*uSunCol*pow(max(dot(normalize(vW-cameraPosition),uSunDir),0.),3.)*.8;' }, 'palm');
  const spots = [[-13, 24], [-17, 31], [-15.5, 38], [21, 20], [25, 27], [38, 44], [-34, 58], [19, 74], [-22, 92], [30, 104], [-27, 128], [17, 146], [-18, -L - 30], [-24, -L - 38], [20, -L - 34], [27, -L - 45], [23, -L - 52], [-40, -L - 60], [44, -L - 66]];
  const palms = new THREE.InstancedMesh(g.palm, leaf, spots.length);
  spots.forEach(([x, z], i) => { o.position.set(x, groundY(x, z), z); o.rotation.set(0, r() * 6.3, 0); o.scale.setScalar(0.85 + r() * 0.5); o.updateMatrix(); palms.setMatrixAt(i, o.matrix); });
  palms.castShadow = true; palms.frustumCulled = false; grp.add(palms);

  const temple = patch(new THREE.MeshStandardMaterial({ roughness: 0.95 }), { fColor: `vec3 fn=normalize(cross(dFdx(vW),dFdy(vW))); float u=abs(fn.x)>abs(fn.z)?vW.z:vW.x; float row=vW.y/1.5; float br=fract(u/3.4+floor(row)*.5); float j=smoothstep(.0,.05,br)*smoothstep(.0,.09,fract(row)); float n=texture2D(uNoise,vec2(u,vW.y)*.03).b, m=texture2D(uNoise,vec2(u,vW.y)*.2).b;
    diffuseColor.rgb=mix(vec3(.40,.27,.16),vec3(.62,.46,.29),n*.7+m*.4)*mix(.7,1.,j);` }, 'temple');
  const e = new THREE.Mesh(g.egypt, temple); e.frustumCulled = false; grp.add(e);
  return grp;
}
