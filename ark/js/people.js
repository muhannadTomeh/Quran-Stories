// Anonymous crowd. Nobody here is singled out, leads or carries a staff; the staff belongs only to the light (light.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch, groundY, L, part, clamp, sstep, lerp } from './common.js';
import { rng } from './textures.js';

// part ids: 0 robe, 1 mantle/headcloth, 2 skin, 3 leather, 4 beard | limb: 0 body, 1 left leg, 2 right leg, 3 left arm, 4 right arm, 5 rigid prop
function tag(g, col, limb = 0) {
  const n = g.attributes.position.count; g.deleteAttribute('uv');
  g.setAttribute('aTag', new THREE.BufferAttribute(new Float32Array(n * 2).map((_, i) => i % 2 ? limb : col), 2));
  return g.index ? g.toNonIndexed() : g;
}
function lathe(pts, seg, zs, folds = 0, open = 0) {
  // resample the profile through a spline so the silhouette is smooth
  const sp = new THREE.SplineCurve(pts.map((p) => new THREE.Vector2(p[0], p[1]))).getPoints(Math.round(pts.length * seg / 26));
  const g = new THREE.LatheGeometry(sp, seg, Math.PI + open / 2, Math.PI * 2 - open);
  const p = g.attributes.position, y0 = pts[0][1], y1 = pts[pts.length - 1][1];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(x, z), k = 1 - (y - y0) / (y1 - y0);
    const f = 1 + folds * Math.max(0, k) ** 1.3 * (Math.sin(a * 7 + y * 2.4) * 0.6 + Math.sin(a * 4 + 1.3 - y) * 0.55);
    p.setXYZ(i, x * f, y, z * f * zs);
  }
  g.computeVertexNormals(); return g;
}
const ell = (rx, ry, rz, x, y, z, s = 12) => new THREE.SphereGeometry(1, s, Math.max(6, s * 0.7 | 0)).scale(rx, ry, rz).translate(x, y, z);
function tube(pts, r0, r1, seg = 6, rad = 8) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(c, seg, 1, rad), p = g.attributes.position;
  for (let i = 0; i <= seg; i++) { const o = c.getPointAt(i / seg), r = r0 + (r1 - r0) * i / seg; for (let j = 0; j <= rad; j++) { const k = i * (rad + 1) + j; p.setXYZ(k, o.x + (p.getX(k) - o.x) * r, o.y + (p.getY(k) - o.y) * r, o.z + (p.getZ(k) - o.z) * r); } }
  g.computeVertexNormals(); return g;
}

// ---- limbs: profiled, with room for a working elbow and knee ----
const prof = (pts, seg, zs = 1) => { const sp = new THREE.SplineCurve(pts.map((p) => new THREE.Vector2(p[0], p[1]))).getPoints(pts.length * 3); return new THREE.LatheGeometry(sp, seg).scale(1, 1, zs); };
const shear = (g, s) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + s * (.205 + (1.37 - p.getY(i)) * .115)); g.computeVertexNormals(); return g; };
function legParts(s, l, n = 11) { // thigh, knee, calf, ankle, sandalled foot
  const x = s * .092, P = [];
  P.push(tag(prof([[.034, .055], [.036, .11], [.047, .20], [.057, .31], [.050, .41], [.054, .48], [.060, .56], [.076, .74], [.084, .93]], n, 1.08).translate(x, 0, .012), 2, l));
  P.push(tag(ell(.037, .034, .10, x + s * .006, .048, -.05, 10), 2, l), tag(ell(.043, .024, .045, x + s * .008, .036, -.125, 9), 2, l), tag(ell(.034, .036, .036, x, .045, .032, 8), 2, l));
  P.push(tag(ell(.050, .013, .125, x + s * .006, .013, -.052, 12), 3, l), tag(new THREE.TorusGeometry(.040, .0075, 5, 14).rotateX(Math.PI / 2 - .9).scale(1.02, 1, 1.05).translate(x + s * .004, .052, -.072), 3, l), tag(new THREE.TorusGeometry(.039, .007, 5, 14).rotateX(Math.PI / 2).translate(x, .105, .012), 3, l));
  return P;
}
function relaxedHand(s, a) { // palm, four softly curled fingers, thumb; hanging from the wrist
  const g = [ell(.0165, .043, .036, 0, -.045, 0, 10)];
  for (let i = 0; i < 4; i++) { const z = -.026 + i * .0175, l = [.066, .075, .070, .055][i]; g.push(tube([[0, -.075, z], [-s * .004, -.075 - l * .55, z * .95 - .004], [-s * .016, -.075 - l, z * .85 - .010]], .0092, .0066, 4, 6)); }
  g.push(tube([[0, -.022, -.028], [-s * .006, -.055, -.052], [-s * .010, -.088, -.054]], .011, .0075, 4, 6));
  return g.map((q) => tag(q.translate(s * (.205 + (1.37 - .80) * .115), .805, 0), 2, a));
}
function armParts(s, a, sleeve = true, n = 11) {
  const P = [tag(shear(prof([[.0235, .795], [.029, .86], [.039, .97], [.041, 1.05], [.038, 1.10], [.046, 1.2], [.052, 1.3], [.03, 1.39]], n), s), 2, a), ...relaxedHand(s, a)];
  if (sleeve) { const g = shear(prof([[.074, .925], [.070, .99], [.062, 1.09], [.066, 1.2], [.076, 1.32], [.058, 1.395], [.015, 1.43]], n + 5), s), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, p.getZ(i) * (1 + .10 * Math.sin(y * 46 + p.getX(i) * 20))); } g.computeVertexNormals(); P.push(tag(g, 0, a)); }
  return P;
}

// Faces -Z, about 1.72 m tall.
export function personGeometry(type, seg = 44) {
  const w = type === 'woman', P = [];
  P.push(tag(lathe([[.275, .22], [.262, .38], [.235, .62], [.208, .88], [.182, 1.05], [.208, 1.24], [.205, 1.37], [.10, 1.465], [.056, 1.5]], seg, .74, .16), 0));
  if (w) P.push(tag(lathe([[.335, .46], [.315, .66], [.285, .95], [.272, 1.2], [.25, 1.38], [.15, 1.5], [.135, 1.62], [.10, 1.74], [.02, 1.785]], seg, .9, .12, .8), 1));
  else {
    P.push(tag(lathe([[.325, .56], [.305, .74], [.275, .98], [.268, 1.22], [.245, 1.39], [.12, 1.485]], seg, .80, .14, 1.25), 1));
    P.push(tag(lathe([[.20, 1.33], [.165, 1.42], [.128, 1.52], [.128, 1.64], [.10, 1.73], [.02, 1.77]], seg * .7 | 0, 1.2, .08, 1.12).translate(0, 0, -.004), 1));
    P.push(tag(new THREE.TorusGeometry(.126, .016, 6, 24).rotateX(Math.PI / 2 + .12).scale(1, 1, 1.16).translate(0, 1.668, -.004), 3));
    P.push(tag(ell(.07, .085, .05, 0, 1.51, -.066, 10), 4));
  }
  P.push(tag(new THREE.CylinderGeometry(.05, .06, .14, 10).translate(0, 1.48, 0), 2));
  P.push(tag(ell(.083, .108, .102, 0, 1.628, -.006, 16), 2), tag(ell(.060, .062, .070, 0, 1.553, -.040, 12), 2), tag(ell(.066, .030, .040, 0, 1.612, -.068, 12), 2));
  P.push(tag(ell(.0105, .022, .016, 0, 1.6, -.106, 9), 2));
  P.push(tag(new THREE.TorusGeometry(.20, .02, 6, 22).rotateX(Math.PI / 2).scale(1.02, 1.6, .78).translate(0, 1.04, 0), 3));
  for (const s of [-1, 1]) {
    const l = s < 0 ? 1 : 2, a = s < 0 ? 3 : 4; P.push(...legParts(s, l));
    if (type === 'bearer' && s > 0) { // arm raised to steady the bundle
      P.push(tag(tube([[.2, 1.36, 0], [.30, 1.22, -.07], [.275, 1.29, -.16]], .070, .062, 7, 12), 0), tag(tube([[.285, 1.25, -.13], [.25, 1.36, -.185], [.2, 1.45, -.165]], .040, .025, 6, 10), 2));
      const g = [ell(.036, .043, .017, .185, 1.49, -.150, 10)]; for (let i = 0; i < 4; i++) g.push(tube([[.158 + i * .018, 1.52, -.148], [.155 + i * .018, 1.565, -.128], [.153 + i * .018, 1.59, -.095]], .009, .0065, 4, 6)); P.push(...g.map((q) => tag(q, 2)));
    } else if (!(type === 'helper' && s > 0)) P.push(...armParts(s, a));
  }
  if (type === 'bearer') { const b = ell(.27, .2, .2, .1, 1.62, .2, 14), p = b.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + .02 * Math.sin(p.getY(i) * 40)); b.computeVertexNormals(); P.push(tag(b, 3)); }
  return mergeGeometries(P);
}

// Egyptian foot soldier: linen kilt, corselet, striped headcloth, hide shield and spear.
export function soldierGeometry(seg = 36) {
  const P = [], k = Math.max(16, seg * .7 | 0);
  P.push(tag(lathe([[.27, .5], [.235, .72], [.195, .95], [.17, 1.04]], k, .78, .10), 0));
  P.push(tag(lathe([[.165, 1.0], [.185, 1.15], [.225, 1.32], [.20, 1.41], [.08, 1.48], [.055, 1.5]], k, .72), 1));
  P.push(tag(new THREE.TorusGeometry(.172, .024, 6, 22).rotateX(Math.PI / 2).scale(1, 1.4, .8).translate(0, 1.03, 0), 3));
  P.push(tag(new THREE.TorusGeometry(.135, .034, 6, 22).rotateX(Math.PI / 2).scale(1.15, .7, .95).translate(0, 1.43, 0), 0));
  P.push(tag(new THREE.BoxGeometry(.11, .42, .02).translate(0, .78, -.2), 1));
  P.push(tag(new THREE.CylinderGeometry(.052, .062, .14, 10).translate(0, 1.49, 0), 2), tag(ell(.088, .122, .105, 0, 1.61, -.012, 14), 2), tag(ell(.0105, .022, .016, 0, 1.6, -.106, 9), 2));
  P.push(tag(lathe([[.215, 1.38], [.19, 1.5], [.145, 1.62], [.118, 1.7], [.02, 1.755]], k, 1.02, 0, 1.35).translate(0, 0, .008), 1));
  for (const s of [-1, 1]) {
    const l = s < 0 ? 1 : 2;
    P.push(...legParts(s, l));
  }
  // left arm behind the shield, right arm holding the spear
  for (const [sh, el, wr] of [[[-.205, 1.36, 0], [-.30, 1.13, -.03], [-.25, 1.09, -.27]], [[.205, 1.36, 0], [.315, 1.13, .05], [.332, 1.12, -.2]]]) { // upper arm, elbow, forearm
    const mid = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k); P.push(tag(ell(.058, .062, .058, ...sh, 10), 2), tag(tube([sh, mid(sh, el, .5), el], .054, .040, 6, 10), 2), tag(ell(.041, .041, .041, ...el, 9), 2), tag(tube([el, mid(el, wr, .35), wr], .044, .026, 6, 10), 2), tag(new THREE.TorusGeometry(.031, .012, 6, 14).translate(...mid(el, wr, .85)), 5));
  }
  P.push(tag(ell(.030, .044, .034, .335, 1.12, -.236, 10), 2)); for (let i = 0; i < 4; i++) P.push(tag(tube([[.362, 1.148 - i * .019, -.238], [.352, 1.148 - i * .019, -.272], [.322, 1.148 - i * .019, -.270]], .0105, .009, 4, 6), 2));
  const sh = new THREE.Shape(); sh.moveTo(-.25, 0); sh.lineTo(.25, 0); sh.lineTo(.27, .62); sh.absarc(0, .62, .27, 0, Math.PI); sh.closePath();
  const rim = new THREE.ExtrudeGeometry(sh, { depth: .03, bevelEnabled: true, bevelSize: .012, bevelThickness: .01, bevelSegments: 1, curveSegments: 14 }); P.push(tag(rim.translate(-.24, .58, -.36), 3, 5));
  const inner = new THREE.ExtrudeGeometry(sh, { depth: .01, bevelEnabled: false, curveSegments: 14 }); P.push(tag(inner.scale(.8, .84, 1).translate(-.24, .66, -.385), 0, 5), tag(ell(.06, .06, .025, -.24, 1.12, -.39, 10), 3, 5));
  P.push(tag(tube([[.335, .32, -.16], [.335, 1.3, -.262], [.335, 2.2, -.355]], .015, .012, 3, 6), 3, 5), tag(new THREE.ConeGeometry(.036, .2, 4).scale(1, 1, .4).rotateX(-.1).translate(.335, 2.3, -.365), 5, 5));
  return mergeGeometries(P);
}
// Pharaoh: linen, broad gold collar, blue-striped royal headcloth. Dignified, no caricature.
export function pharaohGeometry(seg = 44) {
  const P = [], k = seg;
  P.push(tag(lathe([[.29, .12], [.27, .5], [.22, .85], [.175, 1.04]], k, .78, .12), 0));
  P.push(tag(lathe([[.17, 1.0], [.19, 1.15], [.228, 1.32], [.20, 1.41], [.08, 1.48], [.055, 1.5]], k, .72), 2));
  P.push(tag(lathe([[.242, 1.27], [.24, 1.34], [.205, 1.42], [.10, 1.49]], k, .78), 5), tag(new THREE.TorusGeometry(.176, .026, 6, 28).rotateX(Math.PI / 2).scale(1, 1.4, .8).translate(0, 1.03, 0), 5), tag(new THREE.BoxGeometry(.12, .5, .02).translate(0, .76, -.215), 5));
  P.push(tag(new THREE.CylinderGeometry(.052, .062, .14, 12).translate(0, 1.49, 0), 2), tag(ell(.088, .122, .105, 0, 1.61, -.012, 18), 2), tag(ell(.013, .022, .018, 0, 1.6, -.118, 8), 2), tag(new THREE.CylinderGeometry(.016, .024, .12, 8).translate(0, 1.44, -.10), 4));
  P.push(...crownParts());
  for (const s of [-1, 1]) { const a = s < 0 ? 3 : 4; P.push(tag(ell(.057, .06, .057, s * .205, 1.36, 0, 10), 2, a), tag(tube([[s * .205, 1.36, 0], [s * .265, 1.2, -.01], [s * .27, 1.09, -.05], [s * .25, 1.0, -.16], [s * .235, .93, -.25]], .053, .028, 12, 12), 2, a), tag(new THREE.TorusGeometry(.05, .016, 6, 14).rotateX(1.1).translate(s * .245, .975, -.185), 5, a), tag(ell(.034, .04, .05, s * .23, .92, -.285, 9), 2, a)); }
  return mergeGeometries(P);
}
function crownParts() {
  const P = [tag(lathe([[.215, 1.36], [.205, 1.48], [.165, 1.6], [.128, 1.69], [.02, 1.765]], 44, 1.04, 0, 1.2).translate(0, 0, .008), 1)];
  for (let i = 0; i < 6; i++) { const y = 1.40 + i * .055, r = [.215, .21, .198, .182, .165, .148][i]; P.push(tag(new THREE.TorusGeometry(r, .014, 5, 34, Math.PI * 2 - 1.3).rotateX(Math.PI / 2).rotateY(-Math.PI / 2 - .65 + Math.PI).scale(1, 1, 1.04).translate(0, y, .008), 5)); }
  for (const s of [-1, 1]) { const at = (k) => [s * (.140 - .022 * k), 1.50 - .29 * k, -.075 - .085 * k]; P.push(tag(tube([at(0), at(.5), at(1)], .040, .046, 8, 12), 1)); for (let i = 0; i < 6; i++) { const k = .12 + i * .165; P.push(tag(new THREE.TorusGeometry(.0415 + .004 * k, .0065, 5, 18).rotateX(Math.PI / 2 + .28).translate(...at(k)), 5)); } } // front lappets
  P.push(tag(new THREE.TorusGeometry(.126, .014, 6, 28).rotateX(Math.PI / 2).scale(1, 1.2, 1.04).translate(0, 1.692, 0), 5), tag(tube([[0, 1.69, -.128], [0, 1.74, -.158], [0, 1.775, -.135]], .012, .018, 5, 7), 5));
  return P;
}
// limb id 5 is rigid: it keeps cloth sway off rigid props
const rigid = (g) => { const a = g.attributes.aTag; for (let i = 0; i < a.count; i++) a.setY(i, 5); return g; };
export function wheelGeometry() { // gilded six-spoked chariot wheel
  const P = [new THREE.TorusGeometry(.45, .038, 10, 48), new THREE.TorusGeometry(.40, .014, 8, 44), new THREE.CylinderGeometry(.075, .075, .17, 18).rotateX(Math.PI / 2), new THREE.CylinderGeometry(.035, .035, .30, 12).rotateX(Math.PI / 2)];
  for (let i = 0; i < 6; i++) P.push(new THREE.CylinderGeometry(.017, .024, .37, 8).translate(0, .24, 0).rotateZ(i * Math.PI / 3));
  return rigid(mergeGeometries(P.map((g) => tag(g, 5))));
}
export function shieldGeometry() { return rigid(shieldParts()); }
function shieldParts() { const sh = new THREE.Shape(); sh.moveTo(-.25, 0); sh.lineTo(.25, 0); sh.lineTo(.27, .62); sh.absarc(0, .62, .27, 0, Math.PI); sh.closePath(); return mergeGeometries([tag(new THREE.ExtrudeGeometry(sh, { depth: .03, bevelEnabled: true, bevelSize: .012, bevelThickness: .01, bevelSegments: 1, curveSegments: 14 }).translate(0, -.45, 0), 3), tag(new THREE.ExtrudeGeometry(sh, { depth: .012, bevelEnabled: false, curveSegments: 14 }).scale(.8, .84, 1).translate(0, -.37, -.022), 0), tag(ell(.06, .06, .03, 0, .09, -.03, 10), 5)]); }
export const spearGeometry = () => rigid(mergeGeometries([tag(tube([[0, -1, 0], [0, 0, .005], [0, 1, 0]], .015, .012, 4, 7), 3), tag(new THREE.ConeGeometry(.036, .2, 4).scale(1, 1, .4).translate(0, 1.1, 0), 5)]));

function handGeo(x, y, z, k = 1) { // open palm reaching along -Z, thumb up
  const P = [ell(.021, .043, .052, 0, 0, -.045, 12)];
  for (let i = 0; i < 4; i++) { const h = .031 - i * .0205, l = [.074, .083, .078, .06][i]; P.push(tube([[0, h, -.08], [.006, h * 1.08, -.08 - l * .55], [-.008, h * 1.05, -.08 - l]], .0108, .0078, 6, 8), ell(.008, .008, .009, -.008, h * 1.05, -.08 - l, 6)); }
  P.push(tube([[0, .03, -.02], [-.006, .062, -.055], [-.012, .07, -.092]], .0135, .009, 6, 8), ell(.009, .009, .011, -.012, .07, -.093, 6));
  return P.map((g) => tag(g.scale(k, k, k).translate(x, y, z), 2));
}
// Reaching arm, shoulder at the figure's right shoulder; and the player's own forearm, origin at the elbow.
export const reachGeometry = () => mergeGeometries([tag(tube([[.19, 1.37, .02], [.235, 1.33, -.14], [.225, 1.32, -.30], [.215, 1.32, -.40]], .078, .092, 9, 14), 0), tag(tube([[.215, 1.32, -.30], [.21, 1.32, -.5]], .04, .029, 5, 10), 2), ...handGeo(.21, 1.32, -.49, 1.08)]);
export const ownArmGeometry = () => mergeGeometries([tag(tube([[0, 0, .3], [0, .004, .05], [0, 0, -.16]], .07, .064, 9, 16), 0), tag(tube([[0, 0, -.05], [0, 0, -.31]], .038, .028, 6, 12), 2), ...handGeo(0, 0, -.30, 1.05)]);

export function chariotGeometry(royal) {
  const P = [];
  for (const s of [-1, 1]) {
    const x = s * .45;
    P.push(tag(ell(.31, .36, .82, x, 1.17, -1.7, 14), 3), tag(ell(.24, .3, .32, x, 1.22, -1.15, 10), 3));
    P.push(tag(tube([[x, 1.22, -2.1], [x, 1.45, -2.46], [x, 1.66, -2.72]], .29, .155, 6, 10), 3), tag(ell(.115, .15, .34, 0, 0, 0, 10).rotateX(-.62).translate(x, 1.6, -2.93), 3));
    P.push(tag(ell(.22, .30, .30, x, 1.2, -2.2, 10), 3), tag(ell(.285, .2, .34, x, 1.31, -1.62, 10), 1), tag(ell(.085, .09, .11, x, 1.44, -3.15, 8), 4), tag(tube([[x, 1.80, -2.74], [x, 1.70, -2.44], [x, 1.47, -2.08]], .045, .075, 5, 6).scale(1, 1, 1), 4));
    for (const e of [-1, 1]) P.push(tag(new THREE.ConeGeometry(.03, .12, 5).translate(x + e * .06, 1.85, -2.76), 3));
    P.push(tag(tube([[x, 1.80, -2.82], [x, 1.98, -2.80], [x, 2.05, -2.70]], .03, .05, 4, 6), 1));
    P.push(tag(tube([[x, 1.35, -.95], [x, 1.2, -.72], [x, .75, -.66]], .06, .03, 4, 5), 4));
    for (const f of [0, 1]) for (const t of [-1, 1]) P.push(tag(tube([[x + t * .13, 1.0, f ? -2.2 : -1.2], [x + t * .13, .55, f ? -2.23 : -1.13], [x + t * .13, .04, f ? -2.2 : -1.2]], .1, .045, 4, 6), 3, (t > 0) === !!f ? 1 : 2));
    P.push(tag(new THREE.TorusGeometry(.45, .035, 6, 22).rotateY(Math.PI / 2).translate(s * .62, .47, .2), 4));
    for (let k = 0; k < 3; k++) P.push(tag(new THREE.BoxGeometry(.03, .88, .04).rotateX(k * Math.PI / 3).translate(s * .62, .47, .2), 4));
  }
  P.push(tag(new THREE.BoxGeometry(1.3, .06, .06).translate(0, .47, .2), 4), tag(new THREE.BoxGeometry(.06, .06, 2.1).translate(0, .85, -1.1), 4));
  P.push(tag(new THREE.CylinderGeometry(.52, .5, .72, 14, 1, true, Math.PI / 2, Math.PI).translate(0, .95, .15), royal ? 5 : 1));
  if (royal) { // gilded car with solar disc, no riders: Pharaoh is a separate figure
    P.push(tag(new THREE.TorusGeometry(.53, .035, 6, 24, Math.PI).rotateX(Math.PI / 2).rotateY(Math.PI).translate(0, 1.31, .15), 5), tag(ell(.17, .17, .03, 0, 1.0, -.38, 14), 5));
    for (const s of [-1, 1]) { P.push(tag(new THREE.TorusGeometry(.45, .05, 6, 24).rotateY(Math.PI / 2).translate(s * .62, .47, .2), 5), tag(ell(.30, .08, .5, s * .45, 1.5, -1.6, 12), 1), tag(tube([[s * .45, 1.82, -2.82], [s * .45, 1.99, -2.80], [s * .45, 2.05, -2.68]], .035, .06, 5, 8), 1)); }
    return mergeGeometries(P);
  }
  for (const x of [-.2, .24]) P.push(tag(lathe([[.2, .6], [.17, 1.2], [.2, 1.55], [.08, 1.75]], 12, .7).translate(x, 0, .2), 0), tag(ell(.09, .12, .1, x, 1.88, .2, 9), 2), tag(ell(.115, .11, .125, x, 1.94, .22, 9), 1));
  P.push(tag(tube([[.44, .9, .25], [.46, 2.0, .3], [.47, 2.95, .34]], .016, .013, 3, 6), 3), tag(new THREE.ConeGeometry(.04, .24, 4).scale(1, 1, .4).translate(.472, 3.06, .345), 5));
  P.push(tag(tube([[-.24, 1.5, .15], [-.36, 1.3, -.05], [-.3, 1.28, -.32]], .06, .04, 5, 7), 2), tag(tube([[.28, 1.5, .15], [.42, 1.3, .1], [.44, 1.42, .22]], .06, .04, 5, 7), 2));
  return mergeGeometries(P);
}

export function peopleMaterial(isArmy) {
  return patch(new THREE.MeshStandardMaterial({ roughness: 0.92, side: THREE.DoubleSide }), {
    vHead: 'attribute vec2 aTag; attribute vec4 aAnim; attribute vec3 aA; attribute vec3 aB; varying vec3 vC; varying vec3 vLocal; varying float vSkin;',
    vBegin: `{
      float ph=aAnim.x${isArmy ? '+uTime*aAnim.y*9.' : ''}, go=aAnim.z, pn=aAnim.y, L_=aTag.y, s=sin(ph), c0=cos(ph), run=clamp(go-1.,0.,1.), A_=0.;
      #define BEND(P,Q,A) { float a_=A; A_+=a_; vec2 v_=vec2(transformed.y-(P),transformed.z-(Q)); float c_=cos(a_),s_=sin(a_); transformed.y=(P)+v_.x*c_-v_.y*s_; transformed.z=(Q)+v_.x*s_+v_.y*c_; }
      if(L_>.5&&L_<2.5){ // hip and knee; a>0 swings forward
        float d=L_<1.5?1.:-1.; float amp=${isArmy ? '.55*go' : 'min(go,1.)*(.40+.42*run)'};
        float lift=max(0.,d*c0);
        ${isArmy ? 'float w_=1.-smoothstep(.44,.62,transformed.y); float q_=position.z<-1.65?-2.2:-1.2; BEND(.55,q_,w_*(-1.15*lift*go)) BEND(1.05,q_,s*d*amp)'
          : 'float w_=1.-smoothstep(.40,.54,transformed.y); BEND(.47,.0,w_*-(.10+(.75+.85*run)*lift)*min(go,1.)) BEND(.90,0.,s*d*amp+.10*run)'}
      }
      ${isArmy ? 'transformed.y+=abs(s)*.06*go;' : `
      if(L_>2.5&&L_<4.5){ // shoulder and elbow: arms bend and drive while running
        float d=L_<3.5?-1.:1.; float up=pn*step(.66,fract(aAnim.w*7.3+d*.21))*(1.9+.6*sin(ph*.7+d));
        float w_=1.-smoothstep(1.02,1.13,transformed.y); BEND(1.08,0.,w_*(.14+.16*min(go,1.)+1.15*run+.12*s*d*go))
        float a=mix(s*d*min(go,1.)*(.38+.38*run)-.12*run,-up,step(.05,up)); BEND(1.36,0.,a)
        transformed.x+=d*.10*step(.05,up)*max(0.,transformed.y-1.36);
      }
      if(L_<.5&&transformed.y<1.){ // the robe is carried by the legs: front follows the leading knee, back the trailing heel
        float amp=min(go,1.)*(.40+.42*run), k=.98-transformed.y, F=k*sin(amp*abs(s)), fr=smoothstep(.10,-.10,transformed.z), lead=smoothstep(-.12,.12,-transformed.x*sign(s));
        transformed.z+=mix(F*.62*mix(1.,.5,lead),-F*.92*mix(.5,1.,lead)-.06*run*k,fr);
        transformed.x+=k*.022*sin(uTime*2.1+aAnim.x*3.+position.y*5.); transformed.y+=.10*F*(1.-fr);
      }
      if(aTag.x>.5&&aTag.x<1.5&&position.z>0.&&L_<.5) transformed.z+=max(0.,1.6-transformed.y)*(.03+.03*sin(uTime*2.6+aAnim.x*2.+position.y*4.+position.x*6.)+run*(.16+.07*sin(ph*2.+position.y*5.)))*(.5+.6*min(go,1.));
      transformed.y+=(abs(c0)-.5)*(.035+.045*run)*min(go,1.); transformed.x+=s*.016*min(go,1.);
      if(L_<4.5||go>0.) transformed.z-=transformed.y*(.03*min(go,1.)+.15*run);`}
      vec3 skin=mix(vec3(.30,.175,.115),vec3(.50,.325,.225),aAnim.w);
      vSkin=step(1.5,aTag.x)*step(aTag.x,2.5); vC=aTag.x<.5?aA:aTag.x<1.5?aB:aTag.x<2.5?skin:aTag.x<3.5?vec3(.15,.085,.05):aTag.x<4.5?vec3(.045,.032,.027):vec3(.62,.40,.20);
      vLocal=position;
      vec3 n_=objectNormal; n_.yz=vec2(n_.y*cos(A_)-n_.z*sin(A_),n_.y*sin(A_)+n_.z*cos(A_));
      #ifdef USE_INSTANCING
      n_=mat3(instanceMatrix)*n_;
      #endif
      vNormal=normalize(normalMatrix*n_); // light the bent limb, not the rest pose
    }`,
    fHead: 'varying vec3 vC; varying vec3 vLocal; varying float vSkin; float vFace;',
    fColor: `float weave=texture2D(uNoise,vec2(vLocal.x+vLocal.z,vLocal.y)*vec2(2.4,.5)).b; float cr=texture2D(uNoise,vec2(atan(vLocal.x,vLocal.z)*.9,vLocal.y*.22)).b;
      diffuseColor.rgb=vC*mix((.40+.55*weave+.65*cr)*mix(.5,1.,smoothstep(0.,.55,vLocal.y)),1.,vSkin);
      // faces stay in the shade of the headcloth: the crowd is anonymous
      vFace=0.; float face=smoothstep(1.47,1.52,vLocal.y)*smoothstep(.115,.085,length(vec2(vLocal.x,vLocal.y-1.6)))*smoothstep(-.02,-.06,vLocal.z);
      vFace=face*${isArmy ? '0.' : '1.'}; diffuseColor.rgb*=1.-.68*vFace;`,
    fNormal: `{ vec2 s=texture2D(uNoise,vec2(atan(vLocal.x,vLocal.z)*.5,vLocal.y*.16),1.2).rg-.5; vec2 s2=texture2D(uNoise,vec2(vLocal.x+vLocal.z*1.3,vLocal.y)*1.7).rg-.5; normal=normalize(normal+vec3(s.x*1.5+s2.x*.35,s.y*.5+s2.y*.35,0.)); }`,
    fEmissive: `{ vec3 I=normalize(vW-cameraPosition); float r=pow(clamp(1.-abs(dot(normal,normalize(vViewPosition))),0.,1.),3.); totalEmissiveRadiance+=vC*uSunCol*r*pow(max(dot(I,uSunDir),0.),2.)*1.5*(1.-vFace); }`,
  }, isArmy ? 'army' : 'people');
}

export const ROBES = [0x86705a, 0x64503f, 0xa39079, 0x54473c, 0x74503f, 0x474e54, 0x8c775a, 0xb5a68e, 0x55574a, 0x624038].map((c) => new THREE.Color(c));
export const CLOTH = [0xc4b69c, 0x978368, 0x5b4a3d, 0x3d454d, 0x744a3c, 0xcfc4ae, 0x4a3d34, 0x87775a].map((c) => new THREE.Color(c));

// A small community: each person has a place to be and, sometimes, a task.
export class Folk {
  constructor(geos, n, seed) {
    this.group = new THREE.Group(); const mat = peopleMaterial(false), r = rng(seed), share = [.5, .5]; this.list = []; this.o = new THREE.Object3D();
    geos.forEach((geo, k) => { const c = Math.round(n * share[k]), g = geo.clone(), an = new Float32Array(c * 4), a = new Float32Array(c * 3), b = new Float32Array(c * 3), m = new THREE.InstancedMesh(g, mat, c);
      for (let i = 0; i < c; i++) { ROBES[r() * ROBES.length | 0].toArray(a, i * 3); CLOTH[r() * CLOTH.length | 0].toArray(b, i * 3); an.set([r() * 6, 0, 0, k ? .3 + r() * .1 : .07], i * 4); this.list.push({ m, i, an, attr: null, x: 0, z: 0, y: null, tx: 0, tz: 0, yaw: 0, face: 0, sp: 1.4, v: 0, ph: r() * 6, s: .95 + r() * .1, show: true, work: false, r: r(), r2: r() }); }
      g.setAttribute('aAnim', new THREE.InstancedBufferAttribute(an, 4)); g.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 3)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(b, 3)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); });
  }
  update(dt, yAt) {
    for (const p of this.list) { let dx = p.tx - p.x, dz = p.tz - p.z; const d = Math.hypot(dx, dz), v = d < .3 ? 0 : p.sp; p.v += (v - p.v) * Math.min(1, dt * 4); if (d > .02) { const k = Math.min(d, p.v * dt) / d; p.x += dx * k; p.z += dz * k; }
      let da = (p.v > .3 && d > .3 ? Math.atan2(-dx, -dz) : p.face) - p.yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); p.yaw += da * Math.min(1, dt * 5); const work = p.work && p.v < .3; p.ph += dt * (p.v * (p.v > 3.4 ? 1.95 : 2.45) + (work ? 8 : 0));
      this.o.position.set(p.x, yAt(p.x, p.z), p.z); this.o.rotation.set(0, p.yaw, 0); this.o.scale.setScalar(p.show ? p.s : .0001); this.o.updateMatrix(); p.m.setMatrixAt(p.i, this.o.matrix); p.an[p.i * 4] = p.ph; p.an[p.i * 4 + 1] = work ? 1 : 0; p.an[p.i * 4 + 2] = Math.min(1, p.v / 2) + Math.min(1, Math.max(0, (p.v - 3.4) / 1.4)); }
    for (const m of this.group.children) { m.instanceMatrix.needsUpdate = true; m.geometry.attributes.aAnim.needsUpdate = true; }
  }
}
