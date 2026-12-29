// Procedural animals, two of each kind. Swap any species for a professional model through SPECIES[name].
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch } from './common.js';
import { rng } from './textures.js';

const C = (h) => new THREE.Color(h);
// aLimb = (phase group, hipY, hipZ, kneeY); group -1 = body
function paint(g, col, limb = [-1, 0, 0, 0]) { g.deleteAttribute('uv'); const n = g.attributes.position.count, c = new Float32Array(n * 3), l = new Float32Array(n * 4), k = C(col); for (let i = 0; i < n; i++) { k.toArray(c, i * 3); l.set(limb, i * 4); } g.setAttribute('aCol', new THREE.BufferAttribute(c, 3)); g.setAttribute('aLimb', new THREE.BufferAttribute(l, 4)); return g.index ? g.toNonIndexed() : g; }
// tube with a radius at every control point; sx narrows it sideways
function limb(pts, rad, seg = 12, side = 12, sx = 1) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal'), g = new THREE.TubeGeometry(c, seg, 1, side), p = g.attributes.position, R = new THREE.SplineCurve(rad.map((r, i) => new THREE.Vector2(i / (rad.length - 1), r)));
  for (let i = 0; i <= seg; i++) { const t = i / seg, o = c.getPointAt(t), r = Math.max(.002, R.getPoint(t).y); for (let j = 0; j <= side; j++) { const k = i * (side + 1) + j; p.setXYZ(k, o.x + (p.getX(k) - o.x) * r * sx, o.y + (p.getY(k) - o.y) * r, o.z + (p.getZ(k) - o.z) * r); } } g.computeVertexNormals(); return g;
}
const ell = (rx, ry, rz, x, y, z, s = 12) => new THREE.SphereGeometry(1, s, s * .7 | 0).scale(rx, ry, rz).translate(x, y, z);

function beast({ H, L, w, body, leg, col, legCol, hoof = 0x1b1512, neck, neckR, head, muzzle, ear, tail, extra = () => [] }) {
  const P = [], legC = legCol ?? col;
  P.push(paint(ell(w * .5, w * .55, w * .35, 0, body[0][0], L / 2 - .02, 14), col)); P.push(paint(limb(body.map(([y], i) => [0, y, L / 2 - L * i / (body.length - 1)]), body.map((b) => b[1]), 20, 18, w * 2 / Math.max(...body.map((b) => b[1])) * .5), col));
  P.push(paint(ell(w * .82, body.at(-1)[1] * .98, w * .7, 0, body.at(-1)[0], -L / 2 + .02, 14), col));
  let i = 0; for (const f of [-1, 1]) for (const s of [-1, 1]) { // f -1 = front
    const x = s * w * .62, z = f * L * .40, hy = H, ky = H * .50, b = f > 0 ? 1 : -1, id = (f < 0) === (s < 0) ? 0 : 1, lm = [id + (f > 0 ? 2 : 0), hy, z, ky]; i++;
    P.push(paint(limb([[x * .92, hy + leg[0] * .6, z], [x, hy * .78, z + b * .03 * H], [x, ky, z - b * .035 * H * (f > 0 ? -1.6 : 1)], [x, hy * .22, z + (f > 0 ? .05 : .01) * H], [x, .05, z]], [leg[0] * 1.15, leg[0], leg[1], leg[2], leg[2] * 1.12], 14, 10), legC, lm)); P.push(paint(ell(leg[2] * 1.35, .055 + leg[2] * .25, leg[2] * 1.55, x, .05, z - leg[2] * .35, 9), hoof, lm));
  }
  P.push(paint(limb(neck, neckR, 14, 14), col)); const h = neck.at(-1);
  P.push(paint(ell(head[0], head[1], head[2], h[0], h[1], h[2] - head[2] * .35, 14).rotateX(0), col), paint(limb([[h[0], h[1], h[2] - head[2] * .4], [0, h[1] - muzzle[2] * .5, h[2] - head[2] - muzzle[0] * .45], [0, h[1] - muzzle[2], h[2] - head[2] - muzzle[0]]], [head[0] * .92, muzzle[1] * 1.1, muzzle[1]], 8, 12), col), paint(ell(muzzle[1] * .98, muzzle[1] * .82, muzzle[1] * .8, 0, h[1] - muzzle[2], h[2] - head[2] - muzzle[0], 10), hoof === 0x1b1512 ? 0x2b201a : col));
  for (const s of [-1, 1]) { P.push(paint(ell(.018 + head[0] * .08, .02 + head[0] * .1, .02 + head[0] * .1, s * head[0] * .86, h[1] + head[1] * .28, h[2] - head[2] * .95, 8), 0x080605)); if (ear) P.push(paint(new THREE.ConeGeometry(ear[0], ear[1], 7).scale(1, 1, .45).rotateZ(-s * ear[2]).translate(s * head[0] * .95, h[1] + head[1] * .85, h[2] + .01), col)); }
  if (tail) P.push(paint(limb(tail.p, tail.r, 10, 7), tail.c ?? col)); P.push(...extra(h)); return mergeGeometries(P);
}
export const SPECIES = {
  elephant: () => beast({ H: 1.55, L: 2.5, w: .78, body: [[2.0, .78], [2.12, .98], [2.05, 1.02], [2.15, .86]], leg: [.34, .26, .25], col: 0x6b625c, hoof: 0x58504b, neck: [[0, 2.15, -1.1], [0, 2.38, -1.6], [0, 2.5, -1.85]], neckR: [.78, .62, .5], head: [.46, .55, .46], muzzle: [.18, .30, .28], tail: { p: [[0, 2.2, 1.4], [0, 1.6, 1.62], [0, .9, 1.55]], r: [.07, .04, .06] },
    extra: (h) => [paint(limb([[0, h[1] - .22, h[2] - .55], [0, h[1] - .85, h[2] - .98], [0, h[1] - 1.55, h[2] - 1.02], [0, h[1] - 2.05, h[2] - .9], [0, h[1] - 2.2, h[2] - 1.12]], [.27, .19, .135, .10, .085], 22, 12), 0x6b625c), ...[-1, 1].flatMap((s) => [paint(ell(.09, .62, .50, 0, 0, 0, 16).rotateY(s * .55).rotateZ(-s * .14).translate(s * .62, h[1] - .10, h[2] + .28), 0x5f5650), paint(limb([[s * .24, h[1] - .38, h[2] - .5], [s * .32, h[1] - .72, h[2] - .92], [s * .30, h[1] - .68, h[2] - 1.32]], [.06, .05, .012], 10, 8), 0xd9ccb0)])] }),
  giraffe: () => beast({ H: 1.95, L: 1.7, w: .42, body: [[2.2, .42], [2.35, .52], [2.48, .55], [2.62, .48]], leg: [.17, .10, .075], col: 0xb98543, legCol: 0xc7a066, neck: [[0, 2.7, -.75], [0, 3.6, -1.15], [0, 4.45, -1.5]], neckR: [.38, .22, .15], head: [.15, .16, .22], muzzle: [.28, .085, .13], ear: [.045, .2, 1.1], tail: { p: [[0, 2.35, .9], [0, 1.7, 1.02], [0, 1.15, 1.0]], r: [.04, .02, .06], c: 0x3a2413 }, extra: (h) => [-1, 1].map((s) => paint(new THREE.CylinderGeometry(.02, .025, .2, 6).translate(s * .07, h[1] + .24, h[2] - .03), 0x4a2f1a)) }),
  camel: () => beast({ H: 1.35, L: 1.65, w: .42, body: [[1.55, .38], [1.62, .50], [1.60, .54], [1.62, .44]], leg: [.17, .095, .07], col: 0xa87f52, hoof: 0x7a5a3a, neck: [[0, 1.55, -.78], [0, 1.42, -1.25], [0, 1.78, -1.62], [0, 2.18, -1.72]], neckR: [.36, .23, .16, .14], head: [.14, .15, .2], muzzle: [.26, .095, .09], ear: [.04, .11, .5], tail: { p: [[0, 1.6, .88], [0, 1.2, 1.0], [0, .85, .98]], r: [.045, .025, .05] }, extra: () => [paint(ell(.30, .42, .44, 0, 2.02, .02, 16), 0x94693f)] }),
  horse: () => beast({ H: 1.08, L: 1.4, w: .34, body: [[1.32, .36], [1.30, .39], [1.28, .40], [1.34, .38]], leg: [.15, .075, .052], col: 0x5a331d, neck: [[0, 1.42, -.62], [0, 1.72, -.95], [0, 1.98, -1.16]], neckR: [.32, .20, .135], head: [.12, .15, .2], muzzle: [.33, .085, .22], ear: [.035, .13, .15], tail: { p: [[0, 1.45, .75], [0, 1.15, .98], [0, .6, .98]], r: [.05, .085, .03], c: 0x150d09 }, extra: () => [paint(limb([[0, 2.14, -1.14], [0, 1.95, -.90], [0, 1.62, -.60]], [.05, .085, .05], 10, 8, .5), 0x150d09)] }),
  cow: () => beast({ H: .92, L: 1.55, w: .43, body: [[1.18, .40], [1.14, .48], [1.12, .50], [1.20, .43]], leg: [.16, .09, .062], col: 0x8a6a4c, neck: [[0, 1.25, -.7], [0, 1.30, -1.0], [0, 1.36, -1.2]], neckR: [.38, .28, .2], head: [.16, .19, .2], muzzle: [.28, .12, .20], ear: [.05, .19, 1.35], tail: { p: [[0, 1.45, .85], [0, 1.0, .98], [0, .5, .96]], r: [.04, .022, .055], c: 0x2a1c12 }, extra: (h) => [-1, 1].map((s) => paint(limb([[s * .12, h[1] + .16, h[2] - .04], [s * .32, h[1] + .24, h[2] - .06], [s * .38, h[1] + .46, h[2] - .12]], [.036, .028, .008], 8, 7), 0xcbbd9e)) }),
  lion: () => beast({ H: .72, L: 1.2, w: .27, body: [[.88, .26], [.86, .28], [.88, .31], [.94, .31]], leg: [.13, .078, .065], col: 0xa9803f, hoof: 0x8e6a35, neck: [[0, 1.0, -.55], [0, 1.12, -.78], [0, 1.18, -.92]], neckR: [.29, .23, .18], head: [.155, .16, .17], muzzle: [.14, .085, .07], ear: [.05, .08, .5], tail: { p: [[0, .98, .65], [0, .7, .95], [0, .5, 1.25], [0, .62, 1.45]], r: [.035, .022, .02, .055] }, extra: (h) => { const r = rng(6), P = []; for (let i = 0; i < 34; i++) { const a = i / 34 * 6.283 * 3, k = i / 34; P.push(paint(ell(.10, .13, .10, Math.cos(a) * (.17 + k * .06), h[1] - .04 - k * .10 + Math.sin(a) * (.19 + k * .08), h[2] + .02 + k * .30, 7), r() < .5 ? 0x5a3517 : 0x6f4520)); } return P; } }),
  gazelle: () => beast({ H: .72, L: .8, w: .165, body: [[.86, .16], [.85, .185], [.84, .19], [.89, .175]], leg: [.075, .034, .022], col: 0xa87443, neck: [[0, .95, -.35], [0, 1.15, -.5], [0, 1.32, -.58]], neckR: [.15, .085, .065], head: [.065, .075, .1], muzzle: [.14, .034, .07], ear: [.028, .14, .8], tail: { p: [[0, .95, .42], [0, .85, .52], [0, .74, .5]], r: [.022, .02, .01], c: 0x1f150e }, extra: (h) => [paint(ell(.12, .10, .36, 0, .755, 0, 12), 0xd8cbb2), ...[-1, 1].map((s) => paint(limb([[s * .03, h[1] + .06, h[2]], [s * .075, h[1] + .22, h[2] + .1], [s * .05, h[1] + .40, h[2] + .06]], [.016, .012, .004], 10, 6), 0x1c1511))] }),
  sheep: () => beast({ H: .46, L: .72, w: .27, body: [[.62, .25], [.64, .30], [.64, .31], [.64, .26]], leg: [.07, .042, .03], col: 0xc9bda6, legCol: 0x3a2c22, neck: [[0, .72, -.34], [0, .82, -.46], [0, .88, -.53]], neckR: [.2, .13, .09], head: [.075, .085, .1], muzzle: [.12, .045, .07], ear: [.03, .11, 1.5], tail: { p: [[0, .72, .4], [0, .6, .48], [0, .48, .47]], r: [.05, .05, .03] }, extra: () => { const r = rng(2), P = []; for (let i = 0; i < 46; i++) { const a = r() * 6.28, z = (r() - .5) * .78; P.push(paint(ell(.085, .08, .085, Math.cos(a) * .235, .64 + Math.sin(a) * .245, z, 7), r() < .5 ? 0xd2c7b0 : 0xbdb097)); } return P; } }),
};
const GAIT = { elephant: 1.9, giraffe: 1.7, camel: 2.1, horse: 2.7, cow: 2.9, lion: 3.5, gazelle: 4.2, sheep: 5 };
export class Animals {
  constructor() {
    this.group = new THREE.Group(); this.list = []; this.o = new THREE.Object3D();
    this.mat = patch(new THREE.MeshStandardMaterial({ roughness: .9 }), {
      vHead: 'attribute vec3 aCol; attribute vec4 aLimb; attribute vec2 aAnim; attribute float aKind; varying vec3 vC,vO; varying float vK;',
      vBegin: `{ vC=aCol; vO=position; vK=aKind; float ph=aAnim.x,go=aAnim.y,A_=0.;
        #define ROT(P,Q,A) { float a_=A; A_+=a_; vec2 v_=vec2(transformed.y-(P),transformed.z-(Q)); float c_=cos(a_),s_=sin(a_); transformed.y=(P)+v_.x*c_-v_.y*s_; transformed.z=(Q)+v_.x*s_+v_.y*c_; }
        if(aLimb.x>-.5){ float g=mod(aLimb.x,2.); float p=ph+g*3.14159+(aLimb.x>1.5?.9:0.); float s=sin(p),c=cos(p); float lift=max(0.,c); float w=1.-smoothstep(aLimb.w*.86,aLimb.w*1.12,transformed.y); float back=aLimb.x>1.5?1.:-1.;
          ROT(aLimb.w,aLimb.z,-w*.95*lift*go) ROT(aLimb.y,aLimb.z,s*.36*go*smoothstep(aLimb.y*1.05,aLimb.y*.8,position.y)) }
        else { transformed.y+=sin(ph*2.)*.018*go; if(position.z<-.4) transformed.y+=sin(ph*2.+.8)*.03*go*(-position.z-.4); }
        vec3 n_=objectNormal; n_.yz=vec2(n_.y*cos(A_)-n_.z*sin(A_),n_.y*sin(A_)+n_.z*cos(A_)); n_=mat3(instanceMatrix)*n_; vNormal=normalize(normalMatrix*n_); }`,
      fHead: 'varying vec3 vC,vO; varying float vK;',
      fColor: `vec4 a=texture2D(uNoise,vec2(vO.z,vO.y)*.55+vO.x*.2), b=texture2D(uNoise,vec2(vO.z*2.2,vO.y*4.5)); vec3 c_=vC*(.66+.36*a.b+.34*b.b);
        if(vK>.5&&vK<1.5&&vC.r>vC.b*2.2){ vec2 g=vec2(vO.z*4.2+vO.x*1.5,vO.y*3.6); vec2 e=texture2D(uNoise,g*.12).rg*1.1; vec2 f=fract(g+e)-.5; float sp=smoothstep(.46,.36,max(abs(f.x),abs(f.y))); c_=mix(vec3(.62,.46,.27),vec3(.27,.125,.045),sp)*(.8+.4*b.b); }
        if(vK>1.5&&vK<2.5) c_=mix(c_,vec3(.60,.54,.46),smoothstep(.52,.60,a.b));
        diffuseColor.rgb=c_*mix(1.,.62,uWet)*smoothstep(-.3,.5,vO.y+.2);`,
      fNormal: '{ vec2 s=texture2D(uNoise,vec2(vO.z*1.4,vO.y*1.4)+vO.x).rg-.5; normal=normalize(normal+vec3(s,0.)*.45); }',
      fEmissive: '{ vec3 I=normalize(vW-cameraPosition); float r=pow(clamp(1.-abs(dot(normal,normalize(vViewPosition))),0.,1.),3.); totalEmissiveRadiance+=diffuseColor.rgb*(uSunCol*pow(max(dot(I,uSunDir),0.),2.)*1.6*(1.-uStorm)+skyBase(vec3(0.,1.,0.))*.5)*r; }',
    }, 'beast');
    let k = 0; for (const name in SPECIES) { const g = SPECIES[name](), an = new THREE.InstancedBufferAttribute(new Float32Array(4), 2); g.setAttribute('aAnim', an); g.setAttribute('aKind', new THREE.InstancedBufferAttribute(new Float32Array(2).fill(name === 'giraffe' ? 1 : name === 'cow' ? 2 : 0), 1)); const m = new THREE.InstancedMesh(g, this.mat, 2); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); for (let i = 0; i < 2; i++) this.list.push({ name, m, an, i, k, side: i ? 1 : -1, x: 0, z: 0, y: 0, yaw: 0, v: 0, ph: k + i * 1.7, s: i ? .93 : 1, show: true }); k++; }
  }
  // positions come from a callback so that the same herd can board, stand or graze
  update(dt, place) {
    for (const a of this.list) { const px = a.x, pz = a.z; place(a, dt); const v = dt > 0 ? Math.hypot(a.x - px, a.z - pz) / dt : 0; a.v += (Math.min(v, 6) - a.v) * Math.min(1, dt * 5); if (v > .15 && v < 12 && !a.fix) { let d = Math.atan2(-(a.x - px), -(a.z - pz)) - a.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); a.yaw += d * Math.min(1, dt * 3.5); } a.ph += dt * a.v * GAIT[a.name];
      this.o.position.set(a.x, a.y, a.z); this.o.rotation.set(a.tilt || 0, a.yaw, 0, 'YXZ'); this.o.scale.setScalar(a.show ? a.s : .0001); this.o.updateMatrix(); a.m.setMatrixAt(a.i, this.o.matrix); a.m.instanceMatrix.needsUpdate = true; a.an.setXY(a.i, a.ph, Math.min(1, a.v / .9)); a.an.needsUpdate = true; }
  }
}
export class Birds {
  constructor(n = 26) {
    const P = []; const tri = (a, w) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a.flat(), 3)); g.setAttribute('aWing', new THREE.Float32BufferAttribute(w, 1)); g.computeVertexNormals(); return g; };
    for (const s of [-1, 1]) P.push(tri([[0, 0, -.07], [s * .22, 0, -.10], [0, 0, .10], [s * .22, 0, -.10], [s * .24, 0, .07], [0, 0, .10], [s * .22, 0, -.10], [s * .52, 0, .06], [s * .24, 0, .07]], [0, 1, 0, 1, 1, 0, 1, 2, 1])); const b = new THREE.SphereGeometry(1, 8, 6).scale(.045, .045, .17).toNonIndexed(); b.deleteAttribute('uv'); b.setAttribute('aWing', new THREE.BufferAttribute(new Float32Array(b.attributes.position.count), 1)); P.push(b, tri([[0, 0, .13], [-.06, 0, .3], [.06, 0, .3]], [0, 0, 0]));
    const g = mergeGeometries(P), r = rng(8), ph = new Float32Array(n); for (let i = 0; i < n; i++) ph[i] = r() * 6.28; g.setAttribute('aPh', new THREE.InstancedBufferAttribute(ph, 1));
    this.m = new THREE.InstancedMesh(g, patch(new THREE.MeshStandardMaterial({ color: 0xb9b0a2, side: THREE.DoubleSide }), { vHead: 'attribute float aWing,aPh;', vBegin: 'float f_=sin(uTime*11.+aPh); transformed.y+=(aWing>.5?.13*f_:0.)+(aWing>1.5?.17*sin(uTime*11.+aPh-.7):0.);' }, 'bird'), n); this.m.frustumCulled = false; this.b = Array.from({ length: n }, (_, i) => ({ a: r() * 6.28, r: 12 + r() * 22, h: 13 + r() * 9, s: .32 + r() * .25, i })); this.o = new THREE.Object3D();
  }
  update(t, c, k = 1) { for (const b of this.b) { const a = b.a + t * b.s, r = b.r * k; this.o.position.set(c.x + Math.cos(a) * r, c.y + b.h * (.4 + .6 * k) + Math.sin(t * .9 + b.a) * 1.1, c.z + Math.sin(a) * r * 1.4); this.o.rotation.set(0, -a + Math.PI, .25); this.o.scale.setScalar(1.25); this.o.updateMatrix(); this.m.setMatrixAt(b.i, this.o.matrix); } this.m.instanceMatrix.needsUpdate = true; }
}
