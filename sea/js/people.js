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

function peopleMaterial(isArmy) {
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

const ROBES = [0x86705a, 0x64503f, 0xa39079, 0x54473c, 0x74503f, 0x474e54, 0x8c775a, 0xb5a68e, 0x55574a, 0x624038].map((c) => new THREE.Color(c));
const CLOTH = [0xc4b69c, 0x978368, 0x5b4a3d, 0x3d454d, 0x744a3c, 0xcfc4ae, 0x4a3d34, 0x87775a].map((c) => new THREE.Color(c));

export class Crowd {
  constructor(geos, q) {
    this.group = new THREE.Group(); this.mat = peopleMaterial(false);
    const r = rng(11); this.r = r; this.list = [];
    const share = [0.42, 0.38, 0.2]; this.meshes = geos.map((g, k) => {
      const n = Math.round(q.people * share[k]), geo = g.clone(), m = new THREE.InstancedMesh(geo, this.mat, n);
      const an = new Float32Array(n * 4), a = new Float32Array(n * 3), b = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const child = k < 2 && r() < 0.17;
        const p = { m, i, scale: child ? 0.58 + r() * 0.2 : 0.93 + r() * 0.13, an, ph: r() * 6.28, sp: 0.88 + r() * 0.26, fast: child ? 0.25 : 0, seed: r(), seed2: r(), seed3: r() };
        this.list.push(p); an.set([p.ph, 1, 1, r()], i * 4);
        const j = 0.75 + r() * 0.4; ROBES[r() * ROBES.length | 0].toArray(a, i * 3); CLOTH[r() * CLOTH.length | 0].toArray(b, i * 3);
        for (let c = 0; c < 3; c++) { a[i * 3 + c] *= j; b[i * 3 + c] *= j; }
      }
      geo.setAttribute('aAnim', new THREE.InstancedBufferAttribute(an, 4).setUsage(THREE.DynamicDrawUsage));
      geo.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 3)); geo.setAttribute('aB', new THREE.InstancedBufferAttribute(b, 3));
      m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); return m;
    });
    this.o = new THREE.Object3D(); this.reset();
  }
  reset() {
    for (const p of this.list) {
      const s = p.seed < 0.5 ? -1 : 1;
      p.x = s * (2.6 + Math.pow(p.seed2, 1.5) * 26); p.z = 64 + p.seed3 * 118;
      p.gx = s * (3 + p.seed2 * 34); p.gz = 3.2 + Math.pow(p.seed3, 1.7) * 36;
      p.lx = s * (2.1 + p.seed2 * 8.6); p.ex = s * (5 + p.seed2 * 42); p.ez = -L - 22 - p.seed3 * 60;
      p.yaw = 0; p.v = 0; p.wait = 0;
    }
    this.mode = 'journey';
  }
  setMode(m) {
    this.mode = m; const slot = (p) => { // keep shore places clear of the light and of the view to it
      for (let i = 0; i < 12; i++) { const k = (p.gz - 1.2) / 15, cx = -7.5 * (1 - k); if (Math.abs(p.gx - cx) < 3 && p.gz < 17) p.gx += p.gx < cx ? -1.3 : 1.3; else break; } };
    if (m === 'panic') for (const p of this.list) { const s = p.x < 0 ? -1 : 1; p.x = s * (1.8 + Math.pow(p.seed2, 1.1) * 11); p.z = 58 + p.seed3 * 44; p.gx = s * (4 + p.seed2 * 24); p.gz = 4.2 + Math.pow(p.seed3, 1.5) * 24; p.v = 5; p.there = 0; slot(p); }
    if (m === 'panic') for (let k = 0; k < 8; k++) for (const a of this.list) for (const b of this.list) { if (a === b) continue; const dx = b.gx - a.gx, dz = b.gz - a.gz, d = Math.hypot(dx, dz) || .01; if (d < 1.35) { const q = (1.35 - d) / d * .5; b.gx += (dx || a.seed - .5) * q; b.gz = Math.max(3.4, b.gz + dz * q); } } // room to stand
    if (m === 'cross') for (const p of this.list) p.wait = 0.4 + Math.max(0, p.z - 5) * 0.09 + p.seed * 2.2;
    if (m === 'menu') for (const p of this.list) { p.x = p.lx; p.z = -82 - p.seed3 * 170; }
    if (m === 'saved') for (const p of this.list) { p.x = p.ex * 0.8; p.z = -L - 11 - p.seed3 * 26; p.yaw = Math.PI; p.v = 0; }
  }
  update(dt, t, pl, light) {
    const o = this.o;
    for (const p of this.list) {
      let tx = p.x, tz = p.z, sp = 0, face = null;
      if (this.mode === 'journey') { tx = p.gx; tz = p.gz; sp = 2.35 * p.sp; }
      else if (this.mode === 'panic') { // panic is flight: run for the shore, then stand still facing the sea
        tx = p.gx; tz = p.gz; sp = (p.fast ? 4.9 : 5.7) * p.sp; if (Math.hypot(tx - p.x, tz - p.z) < .7) p.there = 1; if (p.there) { tx = p.x; tz = p.z; sp = 0; } face = (p.seed - .5) * .35;
      }
      else if (this.mode === 'cross' || this.mode === 'menu') {
        if ((p.wait -= dt) <= 0) {
          if (p.z > -L - 4) { tx = p.lx; tz = p.z - 8; sp = (this.mode === 'menu' ? 1.5 : 4.15) * p.sp; } else { tx = p.ex; tz = p.ez; sp = 2.4 * p.sp; }
          if (this.mode === 'menu' && p.z < -255) p.z = -82;
        }
      } else face = Math.PI;
      let dx = tx - p.x, dz = tz - p.z; const dist = Math.hypot(dx, dz);
      const v = dist < 0.6 ? 0 : Math.min(sp, dist * 1.2); p.v += (v - p.v) * Math.min(1, dt * 3);
      if (dist > 0.05) { p.x += dx / dist * p.v * dt; p.z += dz / dist * p.v * dt; }
      if (pl) { const ax = p.x - pl.x, az = p.z - pl.z, r = Math.hypot(ax, az); if (r < 1.5 && r > 0.001) { p.x += (ax / r || p.seed - 0.5) * (1.5 - r) * Math.min(1, dt * 7); p.z += az / r * (1.5 - r) * Math.min(1, dt * 3); } }
      if (light && light.on > .05) {
        // nobody may stand between the viewer and the light: a lit silhouette could be mistaken for a person of light
        if (light.eye && p.v > .4 && p.z > light.z - 2 && p.z < light.eye.z) { const k = (p.z - light.z) / Math.max(1, light.eye.z - light.z), cx = light.x + (light.eye.x - light.x) * k, a = p.x - cx, w = 3.4 - k * 1.6; if (Math.abs(a) < w) p.x += (a < 0 ? -1 : 1) * (w - Math.abs(a)) * Math.min(1, dt * 3.5); }
 const ax = p.x - light.x, az = p.z - light.z, r = Math.hypot(ax, az) || 1; if (r < 3.2) { p.x += ax / r * (3.2 - r) * Math.min(1, dt * 3); p.z += az / r * (3.2 - r) * Math.min(1, dt * 3); } }
      let want = p.v > 0.3 ? Math.atan2(-dx, -dz) : face ?? (p.seed2 < 0.2 && this.mode === 'journey' ? Math.PI * (0.75 + p.seed) : (p.seed - 0.5) * 0.9);
      let da = want - p.yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); p.yaw += da * Math.min(1, dt * 3);
      const go = clamp(p.v / 2) + clamp((p.v - 3.6) / 1.4);  p.ph += dt * (p.v * ((p.v > 3.6 ? 1.95 : 2.45) / p.scale ** 0.5) + 0.15);
      o.position.set(p.x, groundY(p.x, p.z), p.z); o.rotation.set(0, p.yaw, 0); o.scale.setScalar(p.scale); o.updateMatrix(); p.m.setMatrixAt(p.i, o.matrix);
      p.an[p.i * 4] = p.ph; p.an[p.i * 4 + 1] = 0; p.an[p.i * 4 + 2] = go;
    }
    for (const m of this.meshes) { m.instanceMatrix.needsUpdate = true; m.geometry.attributes.aAnim.needsUpdate = true; }
  }
}

// Pharaoh's army: only ever seen far off, in dust. It is covered by water before it can be seen closely.
export class Army {
  constructor(geo, foot, q) {
    this.group = new THREE.Group(); const n = q.army, r = rng(5), an = new Float32Array(n * 4), a = new Float32Array(n * 3), b = new Float32Array(n * 3);
    this.mesh = new THREE.InstancedMesh(geo, peopleMaterial(true), n); this.mesh.frustumCulled = false; this.mesh.visible = false; this.n = n;
    this.s = []; this.an = an;
    for (let i = 0; i < n; i++) { an.set([r() * 6, 1, 1, r()], i * 4); new THREE.Color(0xb7a27c).toArray(a, i * 3); new THREE.Color(i % 3 ? 0x7c2c20 : 0x8d6b2e).toArray(b, i * 3); this.s.push([r(), r()]); }
    geo.setAttribute('aAnim', new THREE.InstancedBufferAttribute(an, 4)); geo.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 3)); geo.setAttribute('aB', new THREE.InstancedBufferAttribute(b, 3));
    this.z = 330; this.o = new THREE.Object3D(); this.run = 1;
    const m = this.nf = q.foot, fa = new Float32Array(m * 4), f1 = new Float32Array(m * 3), f2 = new Float32Array(m * 3); this.fa = fa;
    this.foot = new THREE.InstancedMesh(foot, peopleMaterial(false), m); this.foot.frustumCulled = false; this.f = [];
    for (let i = 0; i < m; i++) { fa.set([r() * 6, 0, 1.6, r()], i * 4); new THREE.Color(0xc9bb9c).multiplyScalar(.8 + r() * .3).toArray(f1, i * 3); new THREE.Color([0x7c2c20, 0x2f4a63, 0x8d6b2e][i % 3]).toArray(f2, i * 3); this.f.push([r(), r(), .95 + r() * .12]); }
    this.fAnim = new THREE.InstancedBufferAttribute(fa, 4); foot.setAttribute('aAnim', this.fAnim); foot.setAttribute('aA', new THREE.InstancedBufferAttribute(f1, 3)); foot.setAttribute('aB', new THREE.InstancedBufferAttribute(f2, 3));
    this.mesh.castShadow = this.foot.castShadow = true; this.group.add(this.mesh, this.foot);
  }
  update(dt = 0) {
    this.foot.visible = this.mesh.visible;
    if (!this.mesh.visible) return; const o = this.o;
    for (let i = 0; i < this.n; i++) {
      const row = i / 4 | 0, c = i % 4, z = this.z + row * 9 + this.s[i][0] * 5, spread = 1 + 1.0 * sstep(0, 80, z);
      const x = ((c - 1.5) * 4.6 + (this.s[i][1] - 0.5) * 2) * spread;
      o.position.set(x, groundY(x, z), z); const k = z < -2 ? sstep(0.04, 0.16, part(-z)) : 1; o.scale.setScalar(Math.max(0.0001, k)); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix); if (this.run < 1) { this.an[i * 4 + 2] = this.run; }
    }
    if (this.run !== this.lr) { for (let i = 0; i < this.n; i++) this.an[i * 4 + 2] = this.run; this.mesh.geometry.attributes.aAnim.needsUpdate = true; this.lr = this.run; }
    this.mesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < this.nf; i++) { // infantry runs between and behind the chariots
      const [a, b, s] = this.f[i], row = i / 8 | 0, z = this.z + 3 + row * 7 + a * 5, spread = 1 + 1.15 * sstep(0, 80, z), x = ((i % 8 - 3.5) * 2.5 + (b - .5) * 1.6) * spread;
      const k = z < -2 ? sstep(0.04, 0.16, part(-z)) : 1; this.fa[i * 4] += dt * 11.5 * this.run; this.fa[i * 4 + 2] = 1.85 * this.run; o.position.set(x, groundY(x, z), z); o.scale.setScalar(Math.max(.0001, k * s)); o.updateMatrix(); this.foot.setMatrixAt(i, o.matrix);
    }
    this.fAnim.needsUpdate = true; this.foot.instanceMatrix.needsUpdate = true;
  }
}

// The stranger who turns back: an ordinary man from the crowd (imagined, and labelled so on screen).
export class Helper {
  constructor(body, reach, own) {
    this.group = new THREE.Group(); this.o = new THREE.Object3D(); this.mat = peopleMaterial(false);
    const mk = (g, a, b) => { const m = new THREE.InstancedMesh(g, this.mat, 1), an = new THREE.InstancedBufferAttribute(new Float32Array([0, 0, 0, .55]), 4); g.setAttribute('aAnim', an); g.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(new THREE.Color(a).toArray()), 3)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(new THREE.Color(b).toArray()), 3)); m.frustumCulled = false; m.castShadow = true; m.userData.an = an; this.group.add(m); return m; };
    this.body = mk(body, 0x6b5442, 0x94805f); this.arm = mk(reach, 0x6b5442, 0x94805f); this.own = mk(own, 0x7d6a55, 0x7d6a55); this.own.castShadow = false;
    this.group.visible = false; this.p = { x: 0, z: 0, yaw: 0, lean: 0, reach: 0, go: 0, ph: 0 }; this.hand = new THREE.Vector3(); this.M = new THREE.Matrix4(); this.R = new THREE.Matrix4();
  }
  update(dt) {
    if (!this.group.visible) return; const p = this.p, o = this.o; p.ph += dt * p.go * 9;
    o.position.set(p.x, groundY(p.x, p.z) - p.lean * .3, p.z); o.rotation.set(-p.lean, p.yaw, 0, 'YXZ'); o.scale.setScalar(1.02); o.updateMatrix(); this.body.setMatrixAt(0, o.matrix); this.body.instanceMatrix.needsUpdate = true;
    const a = lerp(-1.42 + Math.sin(p.ph) * .5 * p.go, -.22, p.reach); this.R.makeTranslation(.2, 1.36, 0).multiply(this.M.makeRotationX(a)).multiply(this.M.makeTranslation(-.2, -1.36, 0));
    this.R.premultiply(o.matrix); this.arm.setMatrixAt(0, this.R); this.arm.instanceMatrix.needsUpdate = true; this.hand.set(.21, 1.32, -.56).applyMatrix4(this.R);
    for (const m of [this.body]) { m.userData.an.setXYZW(0, p.ph, 0, p.go * 1.9, .55); m.userData.an.needsUpdate = true; }
  }
  // the player's forearm: from an elbow point toward a target
  reachFrom(elbow, target, show) { this.own.visible = show; if (!show) return; const o = this.o; o.position.copy(elbow); o.scale.setScalar(1); o.up.set(0, 1, 0); this.M.lookAt(elbow, target, o.up); o.quaternion.setFromRotationMatrix(this.M); o.updateMatrix(); this.own.setMatrixAt(0, o.matrix); this.own.instanceMatrix.needsUpdate = true; }
}

// Pharaoh leading his army, and the few things that sink after the sea closes. No bodies are ever shown.
export class Pharaoh {
  constructor(g) {
    this.group = new THREE.Group(); this.o = new THREE.Object3D(); this.army = peopleMaterial(true); this.mat = peopleMaterial(false); this.p = { x: 0, z: 0, go: 1, ph: 0, fear: 0, yaw: 0, rear: 0 };
    const mk = (geo, mat, a, b, w) => { const m = new THREE.InstancedMesh(geo, mat, 1); m.userData.an = new THREE.InstancedBufferAttribute(new Float32Array([0, 0, 0, w]), 4); geo.setAttribute('aAnim', m.userData.an); geo.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(new THREE.Color(a).toArray()), 3)); geo.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(new THREE.Color(b).toArray()), 3)); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; this.group.add(m); return m; };
    this.car = mk(g.car, this.army, 0xd8c9a4, 0x1f4a86, .5); this.man = mk(g.man, this.mat, 0xe4dac0, 0x1f4a86, .07);
    this.sunk = [mk(g.wheel, this.mat, 0xd8c9a4, 0x2458a0, .3), mk(g.shield, this.mat, 0xcbbd9c, 0x7c2c20, .3), mk(g.spear, this.mat, 0xcbbd9c, 0x7c2c20, .3), mk(g.shield.clone(), this.mat, 0xb7a27c, 0x2f4a63, .3)];
    this.group.visible = false; this.under = -1;
  }
  update(dt) {
    if (!this.group.visible) return; const p = this.p, o = this.o, under = this.under >= 0; this.car.visible = this.man.visible = !under; this.sunk.forEach((m) => { m.visible = under; });
    if (under) { // slow sinking, each with its own drift
      const t = this.under, put = (m, x, y, z, rx, ry, rz, s = 1) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.setScalar(s); o.updateMatrix(); m.setMatrixAt(0, o.matrix); m.instanceMatrix.needsUpdate = true; }, a = this.at;
      put(this.sunk[0], a.x + .1 + Math.sin(t * .8) * .12, a.y + .72 - t * .20, a.z - 2.0, .35 + Math.sin(t * .8) * .25, -.75 + t * .13, .3 + t * .22, 1.1);
      put(this.sunk[1], a.x - 1.7 + Math.sin(t * .6) * .2, a.y + 1.3 - t * .24, a.z - 3.6, .5 + t * .22, t * .3, .7 + Math.sin(t) * .2); put(this.sunk[2], a.x + 1.9, a.y + 1.5 - t * .30, a.z - 4.0, .6 - t * .06, .4, .9 + t * .07); put(this.sunk[3], a.x + 3.2, a.y + 2.4 - t * .22, a.z - 6.5, 1 - t * .15, 1 + t * .2, -.5 + t * .12); return;
    }
    const y = groundY(p.x, p.z), k = p.z < -2 ? sstep(.04, .16, part(-p.z)) : 1; p.ph += dt * p.go * 9;
    o.position.set(p.x, y + Math.abs(Math.sin(p.ph)) * .03 * p.go, p.z); o.rotation.set(-p.rear * .10, 0, Math.sin(p.ph * .7) * .012 * p.go); o.scale.setScalar(Math.max(.0001, k)); o.updateMatrix(); this.car.setMatrixAt(0, o.matrix); this.car.instanceMatrix.needsUpdate = true;
    this.car.userData.an.setXYZW(0, 0, 1, p.go + p.rear * .5, .5); this.car.userData.an.needsUpdate = true;
    const M = o.matrix.clone(); o.position.set(0, .5, .22); o.rotation.set(0, p.yaw, 0); o.scale.setScalar(1.06); o.updateMatrix(); this.man.setMatrixAt(0, M.multiply(o.matrix)); this.man.instanceMatrix.needsUpdate = true; this.man.userData.an.setXYZW(0, p.ph * .3 + p.fear * 2, p.fear, 0, .07); this.man.userData.an.needsUpdate = true;
  }
}

// A handful of water beads: a splash where the staff lands, bubbles under the sea.
export class Beads {
  constructor(n = 70) {
    this.n = n; this.m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .6, depthWrite: false }), n); this.m.frustumCulled = false; this.m.visible = false; this.m.renderOrder = 6;
    this.o = new THREE.Object3D(); this.b = Array.from({ length: n }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0 })); this.mode = null;
  }
  splash(x, y, z) { this.mode = 'splash'; this.t = 0; for (const b of this.b) { const a = Math.random() * 6.28, r = .3 + Math.random() * 1.5; Object.assign(b, { x, y, z, vx: Math.cos(a) * r, vz: Math.sin(a) * r - .4, vy: 1.6 + Math.random() * 3.4, s: .006 + Math.random() * .017 }); } }
  bubbles(at) { this.mode = 'bubbles'; this.t = 0; this.at = at; for (const b of this.b) Object.assign(b, { x: at.x + (Math.random() - .5) * 5, y: at.y - 2 + Math.random() * 5, z: at.z - 1.3 - Math.random() * 5, vx: Math.random() * 6, vy: .35 + Math.random() * .7, vz: 0, s: .005 + Math.random() ** 3 * .035 }); }
  stop() { this.mode = null; this.m.visible = false; }
  update(dt) {
    if (!this.mode) return; this.t += dt; this.m.visible = true; const sp = this.mode === 'splash'; if (sp && this.t > 1.8) return this.stop();
    this.m.material.color.setHex(sp ? 0xfff4e4 : 0x9fe6de); this.m.material.opacity = sp ? .85 * (1 - this.t / 1.8) : .45;
    this.b.forEach((b, i) => { if (sp) { b.vy -= 9.8 * dt; b.x += b.vx * dt; b.z += b.vz * dt; } else if (b.y > this.at.y + 3.4) b.y = this.at.y - 2; b.y += b.vy * dt; this.o.position.set(b.x + (sp ? 0 : Math.sin(this.t * 2.4 + b.vx) * .05), b.y, b.z); this.o.scale.setScalar(b.s); this.o.updateMatrix(); this.m.setMatrixAt(i, this.o.matrix); }); this.m.instanceMatrix.needsUpdate = true;
  }
}
