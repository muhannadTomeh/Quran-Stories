// Anonymous crowd. Nobody here is singled out, leads or carries a staff; the staff belongs only to the light (light.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch, groundY, L, part, clamp, sstep, lerp } from './common.js';
import { rng } from './textures.js';

// part ids: 0 robe, 1 mantle, 2 skin, 3 leather, 4 hair, 5 gold, 6 sash, 7 sacking, 8 headcloth, 9 royal headcloth | limb: 0 body, 1 left leg, 2 right leg, 3 left arm, 4 right arm, 5 rigid prop
// aFold: x fold depth (0 valley, 1 crest), y metres to the nearest cloth edge, z how freely it flies, w distance around the body
function tag(g, col, limb = 0) {
  const p = g.attributes.position, n = p.count; g.deleteAttribute('uv');
  g.setAttribute('aTag', new THREE.BufferAttribute(new Float32Array(n * 2).map((_, i) => i % 2 ? limb : col), 2));
  if (!g.attributes.aFold) { const f = new Float32Array(n * 4); for (let i = 0; i < n; i++) f.set([.8, 1, 0, p.getX(i) + p.getZ(i)], i * 4); g.setAttribute('aFold', new THREE.BufferAttribute(f, 4)); }
  return g.index ? g.toNonIndexed() : g;
}

// ---- cloth ----
// Hanging cloth gathers into round crests and sharp valleys, never evenly spaced.
const pleat = (a, n, s = 0) => { const t = a + .20 * Math.sin(2 * a + s) + .12 * Math.sin(3 * a + s * 1.7), c = Math.cos(n * t / 2 + s); return Math.sqrt(c * c + .015); };
// A cloth surface around the vertical axis. keys: [y, half width, half depth, z shift?, half opening?] from top to hem; the opening faces -Z.
// folds(a, v, y) -> [radial change, depth 0..1]; hem(a) lowers or raises the lower edge. Free edges are turned in, so the cloth has thickness.
function drape(keys, seg, rows, { folds = () => [0, .8], hem = () => 0, open = false, fly = 0, edge = true, side: sw = 1 } = {}) {
  const C = new THREE.CatmullRomCurve3(keys.map((k) => new THREE.Vector3(k[1], k[0], k[2])), false, 'catmullrom', .5), E = new THREE.CatmullRomCurve3(keys.map((k) => new THREE.Vector3(k[3] || 0, k[4] || 0, 0)), false, 'catmullrom', .5);
  const cols = seg + 1 + (open && edge ? 2 : 0), rn = rows + 1 + (edge ? 1 : 0), P = [], F = [], I = [], y1 = keys[keys.length - 1][0], y0 = keys[0][0], arc = keys[keys.length >> 1][1] * 1.05;
  for (let j = 0; j < rn; j++) {
    const lip = j > rows, v = Math.min(1, j / rows), c = C.getPoint(v), e = E.getPoint(v), op = open ? Math.max(0, e.y) : 0;
    for (let i = 0; i < cols; i++) {
      const k = open && edge ? i - 1 : i, u = clamp(k / seg), side = k < 0 || k > seg, a = (open ? Math.PI : 0) + op + u * (Math.PI * 2 - op * 2);
      const [d, cav] = folds(a, v, c.y), inn = side || lip ? .013 : 0, r = 1 + d, w = v * v * v;
      const x = (Math.max(.001, c.x * r - inn)) * Math.sin(a), z = (Math.max(.001, c.z * r - inn)) * Math.cos(a) + e.x, y = c.y + hem(a) * w + (lip ? .006 : 0);
      P.push(x, y, z); F.push(inn ? .25 : cav, edge ? Math.min((c.y - y1) * 1.02, open ? Math.min(u, 1 - u) * (Math.PI * 2 - op * 2) * c.x * sw : 9, 1) : 1, fly * sstep(.0, .5, (y0 - c.y) / Math.max(.3, y0 - y1)), a * arc);
    }
  }
  for (let j = 0; j < rn - 1; j++) for (let i = 0; i < cols - 1; i++) { const q = j * cols + i; I.push(q, q + cols, q + 1, q + 1, q + cols, q + cols + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setIndex(I); g.computeVertexNormals(); g.setAttribute('aFold', new THREE.Float32BufferAttribute(F, 4));
  if (!open) { const n = g.attributes.normal, t = new THREE.Vector3(); for (let j = 0; j < rn; j++) { const p = j * cols, q = p + cols - 1; t.set(n.getX(p) + n.getX(q), n.getY(p) + n.getY(q), n.getZ(p) + n.getZ(q)).normalize(); n.setXYZ(p, t.x, t.y, t.z); n.setXYZ(q, t.x, t.y, t.z); } }
  return g;
}
// A free strip: sash tails. pts: centre line, w: width at each point.
function strip(pts, w, tw = .012) {
  const P = [], F = [], I = [], n = pts.length;
  pts.forEach(([x, y, z], j) => { for (let i = 0; i < 4; i++) { const u = i / 3 - .5; P.push(x + u * w[j], y, z - (i % 2 ? tw : 0) * (j / n)); F.push(i % 2 ? 1 : .45, (n - 1 - j) / n * .25, 0, u * w[j]); } });
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < 3; i++) { const q = j * 4 + i; I.push(q, q + 1, q + 4, q + 1, q + 5, q + 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 8), 2)); g.setIndex(I); g.computeVertexNormals(); g.setAttribute('aFold', new THREE.Float32BufferAttribute(F, 4)); return g;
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
const prof = (pts, seg, zs = 1) => { const sp = new THREE.SplineCurve(pts.map((p) => new THREE.Vector2(p[0], p[1]))).getPoints(Math.round(pts.length * 1.7)); return new THREE.LatheGeometry(sp, seg).scale(1, 1, zs); };
const shear = (g, s) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + s * (.205 + (1.37 - p.getY(i)) * .115)); g.computeVertexNormals(); return g; };
function legParts(s, l, n = 11) { // thigh, knee, calf, ankle, sandalled foot
  const x = s * .092, P = [];
  P.push(tag(prof([[.034, .055], [.036, .11], [.047, .20], [.057, .31], [.050, .41], [.054, .48], [.060, .56], [.076, .74], [.084, .93]], n, 1.08).translate(x, 0, .012), 2, l));
  P.push(tag(ell(.037, .034, .10, x + s * .006, .048, -.05, 10), 2, l), tag(ell(.043, .024, .045, x + s * .008, .036, -.125, 9), 2, l), tag(ell(.034, .036, .036, x, .045, .032, 8), 2, l));
  P.push(tag(ell(.050, .013, .125, x + s * .006, .013, -.052, 12), 3, l), tag(new THREE.TorusGeometry(.040, .0075, 4, 11).rotateX(Math.PI / 2 - .9).scale(1.02, 1, 1.05).translate(x + s * .004, .052, -.072), 3, l), tag(new THREE.TorusGeometry(.039, .007, 4, 11).rotateX(Math.PI / 2).translate(x, .105, .012), 3, l));
  return P;
}
function relaxedHand(s, a) { // palm, four softly curled fingers, thumb; hanging from the wrist
  const g = [ell(.0165, .043, .036, 0, -.045, 0, 10)];
  for (let i = 0; i < 4; i++) { const z = -.026 + i * .0175, l = [.066, .075, .070, .055][i]; g.push(tube([[0, -.075, z], [-s * .004, -.075 - l * .55, z * .95 - .004], [-s * .016, -.075 - l, z * .85 - .010]], .0092, .0066, 4, 6)); }
  g.push(tube([[0, -.022, -.028], [-s * .006, -.055, -.052], [-s * .010, -.088, -.054]], .011, .0075, 4, 6));
  return g.map((q) => tag(q.translate(s * (.205 + (1.37 - .80) * .115), .805, 0), 2, a));
}
function armParts(s, a, sleeve = true, n = 11) {
  const P = [tag(shear(prof([[.014, .782], [.0235, .80], [.029, .86], [.039, .97], [.041, 1.05], [.038, 1.10], [.046, 1.2], [.052, 1.3], [.03, 1.39]], n), s), 2, a), ...relaxedHand(s, a)];
  if (sleeve) { // wide sleeve: gathered at the elbow, open and turned in at the cuff
    const g = shear(drape([[1.412, .012, .012], [1.395, .038, .040], [1.34, .058, .060], [1.24, .062, .066], [1.12, .063, .070], [1.02, .073, .084], [.915, .090, .108]], n + 6, 9, { folds: (q, v, y) => { const k = .10 + .16 * v * v, f = pleat(q, 5, s * 2 + 1), b = .5 + .5 * Math.sin(y * 30 + q * 2); return [k * (f - .62) + .05 * b * Math.exp(-(((y - 1.1) / .09) ** 2)), .15 + .85 * f * (.6 + .4 * b)]; } }), s);
    P.push(tag(g, 0, a));
  }
  return P;
}

// One sculpted head: brow, sockets, nose, jaw, and a beard that grows out of the same surface. No individual likeness.
function headParts(beard, seg = 44) {
  const nx = seg > 34 ? 28 : 20, ny = seg > 34 ? 20 : 15, P = [], I = [], T = [], G = (d, w) => Math.exp(-(d * d) / (w * w));
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const w = i / nx * 2 - 1, a = Math.PI + Math.sign(w) * Math.pow(Math.abs(w), 1.35) * Math.PI, b = j / ny * Math.PI, dy = Math.cos(b), sb = Math.sin(b), low = Math.max(0, -dy);
    let x = .080 * sb * Math.sin(a) * (1 - .20 * low * low), y = 1.628 + .108 * dy, z = .100 * sb * Math.cos(a); const f = sstep(.02, -.06, z);
    z -= f * (.016 * low * low - .010 * (G(Math.abs(x) - .031, .017) * G(y - 1.642, .014)) + .006 * G(y - 1.664, .010) * G(x, .05) + .005 * G(y - 1.578, .010) * G(x, .022));
    z -= f * .024 * G(x, .0125) * sstep(1.665, 1.602, y) * sstep(1.586, 1.598, y);
    const m = beard ? sstep(.045, -.015, z) * sstep(1.597 + .035 * sstep(.045, .075, Math.abs(x)), 1.583 + .035 * sstep(.045, .075, Math.abs(x)), y) : 0;
    x *= 1 + .10 * m; z -= .014 * m * f; y -= .040 * m * low * f;
    P.push(x, y, z - .006); T.push(m > .5 ? 4 : 2, 0);
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = j * (nx + 1) + i; I.push(q, q + nx + 1, q + 1, q + 1, q + nx + 1, q + nx + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(T.length), 2)); g.setIndex(I); g.computeVertexNormals();
  const h = tag(g.clone(), 2), t = []; for (const q of I) t.push(T[q * 2], 0); h.setAttribute('aTag', new THREE.Float32BufferAttribute(t, 2));
  return [h, tag(new THREE.CylinderGeometry(.046, .060, .15, 10, 1, true).translate(0, 1.485, .004), 2)];
}
const ring = (r, t, y, sz = 1, tilt = 0, m = 4, n = 20) => new THREE.TorusGeometry(r, t, m, n).rotateX(Math.PI / 2 + tilt).scale(1, 1, sz).translate(0, y, 0);
// Sash wound three times about the waist, knotted off centre, two loose ends.
function sashParts(seg, rx = .186, rz = .142, y = 1.03) {
  const P = [tag(drape([[y + .050, rx - .004, rz - .004], [y + .030, rx + .008, rz + .008], [y, rx + .012, rz + .012], [y - .030, rx + .011, rz + .011], [y - .054, rx - .001, rz - .001]], Math.round(seg * .7), 8, { edge: false, folds: (a, v) => { const w = Math.abs(Math.sin((v * 3 + .13 * Math.sin(a * 2 + 1)) * Math.PI)); return [.055 * (w - .5), .15 + .85 * w]; } }), 6)];
  const x = -.062, z = -rz - .012;
  P.push(tag(ell(.030, .034, .021, x, y - .004, z, 9), 6));
  P.push(tag(strip([[x - .008, y - .02, z - .006], [x - .022, y - .14, z - .030], [x - .030, y - .27, z - .046], [x - .034, y - .40, z - .062]], [.030, .052, .058, .062]), 6), tag(strip([[x + .010, y - .02, z - .010], [x + .024, y - .12, z - .034], [x + .030, y - .29, z - .054]], [.028, .046, .054]), 6));
  return P;
}
// Long tunic: bloused over the sash, gathered under it, folds widening to the hem.
function tunic(seg, few, bottom = .16) {
  const n = few ? 7 : 10, B = 1.03;
  return drape([[1.502, .058, .056], [1.468, .098, .080], [1.42, .165, .112], [1.36, .200, .136], [1.24, .202, .150], [1.12, .198, .152], [1.06, .186, .143], [B, .178, .136], [.98, .184, .141], [.84, .206, .160], [.62, .232, .180], [.38, .262, .202], [bottom, .284, .216]], Math.round(seg * 1.45), few ? 13 : 16, {
    folds: (a, v, y) => {
      if (y > B) { const k = Math.exp(-(y - B) / .16) * .085 + .018, f = pleat(a + (y - B) * .35 * Math.sin(a), n + 2, 1.1); return [k * (f - .62), .30 + .70 * f]; }
      const q = clamp((B - y) / .85), f = pleat(a + q * .10 * Math.sin(a * 2 + 1), n, .4), g = pleat(a, n * 2 + 1, 2.2);
      return [(.03 + .20 * Math.pow(q, .8)) * (f - .62) + .035 * q * (g - .62), .06 + .94 * f * (.75 + .25 * g)];
    }, hem: (a) => .012 * Math.sin(a * 3 + 1) });
}
// Sleeveless open mantle: sits on the shoulders, falls clear of the arms, flares below the hip.
function mantle(seg, few, bottom = .42) {
  const n = few ? 7 : 9;
  return drape([[1.490, .078, .062, .006, .95], [1.462, .122, .084, .004, .85], [1.425, .192, .116, .004, .74], [1.385, .246, .150, .006, .68], [1.325, .272, .168, .004, .64], [1.20, .254, .182, .004, .62], [1.03, .240, .186, .006, .64], [.82, .256, .210, .010, .66], [.62, .304, .248, .014, .66], [bottom, .346, .282, .020, .64]], Math.round(seg * 1.25), few ? 11 : 13, {
    open: true, fly: 1, folds: (a, v, y) => { const q = clamp((1.42 - y) / 1.0), f = pleat(a + .06 * Math.sin(y * 5), n, 2.0), g = pleat(a, n * 2 + 1, .7), k = .012 + .17 * Math.pow(q, .9); return [k * (f - .55) + .03 * q * (g - .6), .10 + .90 * f * (.72 + .28 * g)]; },
    hem: (a) => -.05 * Math.cos(a) + .010 * Math.sin(a * 4) });
}
// Headcloth: a cap to the brow, a cord, then a fall that follows the skull, draws in at the neck and only then spreads on the shoulders.
function headcloth(seg, few, col = 8) {
  const S = Math.round(seg * .95);
  return [
    tag(drape([[1.764, .006, .006], [1.757, .045, .052], [1.735, .078, .090], [1.705, .097, .112], [1.676, .101, .116]], Math.round(seg * .6), 5, { edge: false, folds: (a, v) => { const f = pleat(a, 9, .5); return [.05 * v * (f - .6), .45 + .55 * f]; } }), col),
    tag(drape([[1.704, .104, .119, .002, .74], [1.655, .110, .124, .004, .84], [1.590, .111, .122, .006, .92], [1.530, .104, .113, .010, .90], [1.488, .110, .118, .016, .80], [1.455, .152, .144, .018, .70], [1.422, .212, .158, .018, .60], [1.372, .258, .186, .022, .54], [1.285, .272, .206, .028, .50]], S, few ? 10 : 13, {
      open: true, fly: .35, side: 2.4, folds: (a, v, y) => { const q = sstep(1.68, 1.36, y), f = pleat(a, few ? 6 : 9, 1.3); return [(.03 + .10 * q) * (f - .5), .12 + .88 * f]; }, hem: (a) => -.10 * Math.max(0, Math.cos(a)) - .07 * Math.max(0, -Math.cos(a)) ** 3 }), col)];
}
// Wound turban with one loose end behind the neck.
function turban(seg) {
  const P = [tag(drape([[1.800, .006, .006], [1.794, .040, .045], [1.772, .074, .084], [1.72, .094, .106]], Math.round(seg * .55), 4, { edge: false }), 8)];
  for (const [r, t, y, k, q] of [[.098, .026, 1.690, .16, .4], [.101, .027, 1.712, -.14, 2.2], [.088, .025, 1.742, .10, 4]]) {
    const g = ring(r, t, 0, 1.13, 0, 7, 24), p = g.attributes.position, f = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getX(i), p.getZ(i)), w = .5 + .5 * Math.sin(a * 11 + p.getY(i) * 170 + q), e = 1 + .035 * (w - .5); p.setXYZ(i, p.getX(i) * e, p.getY(i) * (1 + .18 * Math.sin(a * 2 + q)) + y - k * p.getZ(i), p.getZ(i) * e); f.set([.25 + .75 * w * sstep(-.024, .006, p.getY(i) - y + k * p.getZ(i)), 1, 0, a * .16 + y], i * 4); }
    g.computeVertexNormals(); g.setAttribute('aFold', new THREE.BufferAttribute(f, 4)); P.push(tag(g, 8));
  }
  P.push(tag(strip([[.02, 1.68, .128], [.02, 1.58, .136], [.015, 1.49, .160]], [.05, .075, .085], -.02), 8)); // hangs outside the mantle
  for (const s of [-1, 1]) P.push(tag(ell(.010, .024, .017, s * .081, 1.622, .008, 7), 2));
  return P;
}
// Long veil over a close under-cap: frames the face, closes at the throat, falls past the elbows, longest behind.
function veil(seg, few) {
  return [
    tag(drape([[1.745, .02, .02], [1.725, .074, .086], [1.695, .090, .107], [1.664, .094, .112]], Math.round(seg * .55), 4, { edge: false, hem: (a) => -.03 * Math.sin(a) ** 2 }), 8),
    tag(drape([[1.784, .005, .005, 0, 0], [1.775, .052, .058, 0, .05], [1.742, .094, .106, 0, .42], [1.690, .115, .126, 0, .80], [1.625, .120, .130, .002, .92], [1.555, .114, .124, .004, .84], [1.500, .112, .122, .006, .50], [1.458, .152, .138, .008, .30], [1.415, .232, .172, .008, .28], [1.345, .296, .206, .010, .32], [1.22, .324, .230, .012, .42], [1.08, .338, .246, .016, .56], [.97, .345, .256, .020, .72]], Math.round(seg * 1.25), few ? 14 : 18, {
      open: true, fly: .8, folds: (a, v, y) => { const q = sstep(1.52, 1.0, y), f = pleat(a, few ? 7 : 10, .9), g = pleat(a, 19, .2); return [(.012 + .15 * q) * (f - .55) + .02 * q * (g - .6), .14 + .86 * f * (.75 + .25 * g)]; }, hem: (a) => -.24 * Math.max(0, Math.cos(a)) ** 1.5 + .05 * Math.max(0, -Math.cos(a)) }), 1)];
}

// Faces -Z, about 1.72 m tall.
export function personGeometry(type, seg = 44) {
  const w = type === 'woman', few = seg < 30, P = [tag(tunic(seg, few, w ? .12 : .17), 0), ...headParts(!w, seg), ...sashParts(seg)];
  if (w) P.push(...veil(seg, few));
  else { P.push(tag(mantle(seg, few, type === 'bearer' ? .60 : .42), 1)); P.push(...(type === 'bearer' ? turban(seg) : [...headcloth(seg, few), tag(ring(.109, .0085, 1.700, 1.14, .10), 4), tag(ring(.108, .0085, 1.683, 1.14, .10), 4)])); }
  for (const s of [-1, 1]) {
    const l = s < 0 ? 1 : 2, a = s < 0 ? 3 : 4; P.push(...legParts(s, l, 9));
    if (type === 'bearer' && s > 0) { // arm raised, holding the rope of the bundle
      P.push(tag(tube([[.2, 1.36, 0], [.30, 1.22, -.07], [.275, 1.29, -.16]], .070, .074, 8, 12), 0), tag(tube([[.285, 1.25, -.13], [.25, 1.36, -.185], [.2, 1.45, -.165]], .040, .025, 6, 10), 2));
      const g = [ell(.036, .043, .017, .185, 1.49, -.150, 10)]; for (let i = 0; i < 4; i++) g.push(tube([[.158 + i * .018, 1.52, -.148], [.155 + i * .018, 1.553, -.160], [.153 + i * .018, 1.535, -.182]], .009, .0075, 4, 6)); P.push(...g.map((q) => tag(q, 2)));
      P.push(tag(tube([[.16, 1.40, -.185], [.175, 1.53, -.168], [.19, 1.66, -.07], [.20, 1.74, .10], [.20, 1.72, .30]], .0085, .0085, 12, 5), 3));
    } else if (!(type === 'helper' && s > 0)) P.push(...armParts(s, a));
  }
  if (type === 'bearer') { // tied sack resting on the back of the shoulder
    const b = new THREE.SphereGeometry(1, 20, 13), p = b.attributes.position, f = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(y, z), c = Math.exp(-(((x - .1) / .13) ** 2)), k = pleat(a, 9, 1), r = 1 - .20 * c + .09 * (k - .6); p.setXYZ(i, x * .255, y * r * .185 - .03 * (1 - x * x), z * r * .185); f.set([.2 + .8 * k * (1 - .5 * c), 1, 0, x * .3 + a * .05], i * 4); }
    b.computeVertexNormals(); b.setAttribute('aFold', new THREE.BufferAttribute(f, 4)); P.push(tag(b.rotateZ(.12).translate(.205, 1.565, .235), 7), tag(new THREE.TorusGeometry(.153, .010, 5, 22).rotateY(Math.PI / 2).rotateZ(.12).translate(.23, 1.54, .235), 3));
  }
  return mergeGeometries(P);
}

// Egyptian foot soldier: linen kilt, corselet, striped headcloth, hide shield and spear.
const kilt = (seg, y, rx, rz) => drape([[1.045, .172, .134], [1.0, .180, .140], [.88, .206, .160], [(y + .88) / 2, (rx + .206) / 2, (rz + .16) / 2], [y, rx, rz]], Math.round(seg * 1.3), 9, { folds: (a, v) => { const f = pleat(a, seg < 30 ? 9 : 15, .3); return [(.02 + .12 * v) * (f - .6), .12 + .88 * f]; } });
// Stiff linen headcloth: smooth over the skull, standing clear of the shoulders.
const stiffCloth = (seg, col) => [
  tag(drape([[1.762, .006, .006], [1.755, .046, .052], [1.732, .080, .092], [1.700, .099, .114], [1.672, .102, .117]], Math.round(seg * .6), 5, { edge: false }), col),
  tag(drape([[1.700, .102, .117, .002, .80], [1.640, .128, .124, .006, .92], [1.570, .152, .124, .012, 1.0], [1.500, .168, .124, .018, 1.02], [1.440, .182, .136, .034, 1.04], [1.385, .192, .150, .046, 1.06]], Math.round(seg * .7), 9, { open: true, hem: (a) => -.05 * Math.max(0, Math.cos(a)) }), col)];
export function soldierGeometry(seg = 36) {
  const P = [], k = Math.max(16, seg * .7 | 0);
  P.push(tag(kilt(seg, .5, .27, .21), 0));
  P.push(tag(lathe([[.165, 1.0], [.185, 1.15], [.225, 1.32], [.20, 1.41], [.08, 1.48], [.055, 1.5]], k, .72), 1));
  P.push(tag(new THREE.TorusGeometry(.172, .024, 6, 22).rotateX(Math.PI / 2).scale(1, 1.4, .8).translate(0, 1.03, 0), 3));
  P.push(tag(new THREE.TorusGeometry(.135, .034, 6, 22).rotateX(Math.PI / 2).scale(1.15, .7, .95).translate(0, 1.43, 0), 0));
  P.push(tag(new THREE.BoxGeometry(.11, .42, .02).translate(0, .78, -.2), 1));
  P.push(...headParts(false, 30));
  P.push(...stiffCloth(seg, 1), tag(ring(.108, .009, 1.690, 1.14, .06, 5, 22), 3));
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
  P.push(tag(kilt(seg * 1.2, .16, .285, .215), 0));
  P.push(tag(lathe([[.17, 1.0], [.19, 1.15], [.228, 1.32], [.20, 1.41], [.08, 1.48], [.055, 1.5]], k, .72), 2));
  P.push(tag(lathe([[.242, 1.27], [.24, 1.34], [.205, 1.42], [.10, 1.49]], k, .78), 5), tag(new THREE.TorusGeometry(.176, .026, 6, 28).rotateX(Math.PI / 2).scale(1, 1.4, .8).translate(0, 1.03, 0), 5), tag(new THREE.BoxGeometry(.12, .5, .02).translate(0, .76, -.215), 5));
  P.push(...headParts(false, 44), tag(new THREE.CylinderGeometry(.016, .024, .12, 8).translate(0, 1.44, -.10), 4));
  P.push(...crownParts());
  for (const s of [-1, 1]) { const a = s < 0 ? 3 : 4; P.push(tag(ell(.057, .06, .057, s * .205, 1.36, 0, 10), 2, a), tag(tube([[s * .205, 1.36, 0], [s * .265, 1.2, -.01], [s * .27, 1.09, -.05], [s * .25, 1.0, -.16], [s * .235, .93, -.25]], .053, .028, 12, 12), 2, a), tag(new THREE.TorusGeometry(.05, .016, 6, 14).rotateX(1.1).translate(s * .245, .975, -.185), 5, a), tag(ell(.034, .04, .05, s * .23, .92, -.285, 9), 2, a)); }
  return mergeGeometries(P);
}
function crownParts() {
  const P = stiffCloth(44, 9);
  for (const s of [-1, 1]) { const x = s * .118; P.push(tag(drape([[1.52, .030, .022], [1.44, .038, .024], [1.32, .041, .022], [1.21, .044, .020]], 14, 6).translate(x, 0, -.135).applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0, s * .02, 0, 0)), 9)); } // front lappets
  P.push(tag(ring(.108, .012, 1.690, 1.14, .06, 6, 28), 5), tag(tube([[0, 1.69, -.128], [0, 1.735, -.150], [0, 1.765, -.130]], .010, .015, 5, 7), 5));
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
function sleeveTube(pts, r0, r1) { // sleeve seen close: soft rings of cloth, folds along the arm, cuff turned in
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), S = 22, R = 26, len = c.getLength(), g = new THREE.TubeGeometry(c, S, 1, R), p = g.attributes.position, f = new Float32Array(p.count * 4);
  for (let i = 0; i <= S; i++) { const u = i / S, o = c.getPointAt(u); for (let j = 0; j <= R; j++) { const k = i * (R + 1) + j, a = j / R * Math.PI * 2, w = Math.abs(Math.sin(u * 13 + .9 * Math.sin(a + 1) + .5 * Math.sin(a * 2))), q = pleat(a, 7, 1), r = (r0 + (r1 - r0) * u) * (1 + .085 * (w - .6) * (1 - u * .5) + .11 * u * (q - .6)) - (i === S ? .012 : 0); p.setXYZ(k, o.x + (p.getX(k) - o.x) * r, o.y + (p.getY(k) - o.y) * r, o.z + (p.getZ(k) - o.z) * r); f.set([.2 + .8 * w * (.5 + .5 * q), (1 - u) * len, 0, a * r0], k * 4); } }
  g.computeVertexNormals(); g.setAttribute('aFold', new THREE.BufferAttribute(f, 4)); return g;
}
// Reaching arm, shoulder at the figure's right shoulder; and the player's own forearm, origin at the elbow.
export const reachGeometry = () => mergeGeometries([tag(sleeveTube([[.19, 1.37, .02], [.235, 1.33, -.14], [.225, 1.32, -.30], [.215, 1.32, -.40]], .078, .094), 0), tag(tube([[.215, 1.32, -.30], [.21, 1.32, -.5]], .04, .029, 5, 10), 2), ...handGeo(.21, 1.32, -.49, 1.08)]);
export const ownArmGeometry = () => mergeGeometries([tag(sleeveTube([[0, 0, .3], [0, .004, .05], [0, 0, -.16]], .072, .070), 0), tag(tube([[0, 0, -.05], [0, 0, -.31]], .038, .028, 6, 12), 2), ...handGeo(0, 0, -.30, 1.05)]);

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
    vHead: 'attribute vec2 aTag; attribute vec4 aFold; varying vec4 vFold; varying vec3 vFab; varying vec4 vPart; attribute vec4 aAnim; attribute vec3 aA; attribute vec3 aB; varying vec3 vC; varying vec3 vLocal; varying float vSkin;',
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
      if(aFold.z>0.) transformed.z+=aFold.z*smoothstep(-.10,.06,position.z)*max(0.,1.6-transformed.y)*(.03+.03*sin(uTime*2.6+aAnim.x*2.+position.y*4.+position.x*6.)+run*(.16+.07*sin(ph*2.+position.y*5.)))*(.5+.6*min(go,1.));
      transformed.y+=(abs(c0)-.5)*(.035+.045*run)*min(go,1.); transformed.x+=s*.016*min(go,1.);
      if(L_<4.5||go>0.) transformed.z-=transformed.y*(.03*min(go,1.)+.15*run);`}
      vec3 skin=mix(vec3(.30,.175,.115),vec3(.50,.325,.225),aAnim.w);
      float id=aTag.x; vFab=fract(sin(vec3(dot(aA,vec3(91.7,37.3,63.1)),dot(aB,vec3(53.9,81.1,29.7)),dot(aA+aB,vec3(17.3,71.9,45.7))))*4375.85); // each person's cloth: weave, pattern, accent
      vSkin=step(1.5,id)*step(id,2.5); float cl=step(id,1.5)+step(5.5,id); vFold=aFold;
      vec3 lin=vec3(.60,.52,.40), sash=vFab.z<.24?vec3(.19,.062,.042):vFab.z<.46?vec3(.075,.095,.13):vFab.z<.66?vec3(.27,.17,.075):vFab.z<.82?vec3(.36,.30,.22):vec3(.11,.075,.05);
      vec3 hc=vFab.x<.5?mix(lin,aB,.25):vFab.x<.75?mix(aB*1.25,lin,.12):mix(aA*1.2,lin,.3);
      vC=id<.5?aA:id<1.5?aB:id<2.5?skin:id<3.5?vec3(.15,.085,.05):id<4.5?mix(vec3(.070,.050,.040),vec3(.17,.15,.135),step(.8,vFab.x)):id<5.5?vec3(.62,.40,.20):id<6.5?sash:id<7.5?vec3(.27,.185,.105):id<8.5?hc:aB;
      vPart=vec4(cl,step(.5,id)*step(id,1.5)*step(.01,aFold.z),step(8.5,id),step(4.5,id)*step(id,5.5)); // cloth, mantle, royal stripes, gold
      vLocal=position;
      vec3 n_=objectNormal; n_.yz=vec2(n_.y*cos(A_)-n_.z*sin(A_),n_.y*sin(A_)+n_.z*cos(A_));
      #ifdef USE_INSTANCING
      n_=mat3(instanceMatrix)*n_;
      #endif
      vNormal=normalize(normalMatrix*n_); // light the bent limb, not the rest pose
    }`,
    fHead: `varying vec3 vC; varying vec3 vLocal; varying float vSkin; varying vec4 vFold; varying vec3 vFab; varying vec4 vPart; float vFace,gCav,gH,gFine,gTrim;
      float band(float d,float a,float b){ float w=fwidth(d)+.0008; return smoothstep(a-w,a+w,d)*(1.-smoothstep(b-w,b+w,d)); }`,
    fColor: `float cloth=step(.5,vPart.x), y_=vLocal.y; vec2 q=vec2(vFold.w,y_);
      float slub=texture2D(uNoise,q*vec2(5.5,1.1)).b, thread=texture2D(uNoise,q*vec2(9.,13.)).b, dye=texture2D(uNoise,q*vec2(.42,.13)+vFab.xy).b, crease=texture2D(uNoise,q*vec2(2.6,.30)+vFab.yz).b;
      gFine=smoothstep(.55,.8,vFab.y); float wool=1.-smoothstep(.25,.45,vFab.y); gCav=mix(1.,vFold.x,cloth);
      gH=cloth*(crease*.011+slub*mix(.0022,.0050,wool)+thread*mix(.0010,.0028,wool)); gTrim=0.;
      vec3 c=vC;
      if(cloth>.5){
        // woven stripes on some mantles
        float st=step(.52,vFab.x)*vPart.y, p=fract(vFold.w*(vFab.z<.5?13.:8.)), wd=fwidth(vFold.w)*13.; vec3 alt=dot(c,vec3(.33))>.16?c*vec3(.42,.36,.33):mix(c,vec3(.55,.45,.32),.55);
        c=mix(c,alt,st*smoothstep(.62-wd,.62+wd,p)*(1.-smoothstep(.94-wd,.94+wd,p))*(1.-smoothstep(.3,1.2,wd))*.8);
        float rs=y_*24.; c=mix(c,vec3(.62,.40,.16),vPart.z*mix(.5,smoothstep(.40,.50,abs(fract(rs)-.5)*2.),1.-smoothstep(.4,1.,fwidth(rs))));
        // dye is never even: sun-bleached at the shoulder, deeper toward the hem, uneven bath, sand on the lowest hand's width
        c*=mix(vec3(.70,.66,.66),vec3(1.16,1.12,1.04),smoothstep(.15,1.5,y_)); c*=.78+.44*dye; c=mix(c,c*vec3(1.12,.98,.84),smoothstep(.45,.75,dye));
        c*=mix(1.,.62+.76*slub,mix(.35,.8,wool))*(.86+.28*thread);
        // edges: a woven border and a thin second line
        float e=vFold.y; gTrim=band(e,-.02,.020); vec3 tr=dot(vC,vec3(.33))>.17?mix(vC*.34,vec3(.17,.055,.035),step(.6,vFab.z)*.7):mix(vC,vec3(.50,.37,.20),.62); tr*=.75+.4*slub; c=mix(c,tr,min(1.,gTrim+.8*band(e,.030,.037))*step(e,.9)*(1.-vPart.z));
        c=mix(c,vec3(.40,.29,.19)*(.7+.5*slub),(1.-vPart.z)*.55*smoothstep(.42,.10,y_+.25*(dye-.5)));
        c*=mix(vec3(.30,.27,.28),vec3(1.10),smoothstep(0.,.9,gCav));
      } else if(vSkin<.5) c*=.7+.6*slub;
      diffuseColor.rgb=c;
      // faces stay in the shade of the headcloth: the crowd is anonymous
      float face=smoothstep(1.47,1.52,y_)*smoothstep(.115,.085,length(vec2(vLocal.x,y_-1.6)))*smoothstep(-.02,-.06,vLocal.z);
      vFace=face*(1.-cloth)*${isArmy ? '0.' : '1.'}; diffuseColor.rgb*=1.-.42*vFace;
      diffuseColor.rgb*=1.-.55*vSkin*smoothstep(1.55,1.49,y_)*step(1.42,y_)*step(length(vLocal.xz),.09); // shadow under the jaw parts head from shoulders`,
    fRough: `roughnessFactor=cloth>.5?mix(mix(.80,.97,wool),.56,gFine)+.12*(slub-.5)-.10*gTrim:vPart.w>.5?.36:vSkin>.5?.62:.70; roughnessFactor=clamp(roughnessFactor+.15*(1.-gCav),.3,1.);`,
    fNormal: `{ vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition), r1=cross(sy,normal), r2=cross(normal,sx); float det=dot(sx,r1)*faceDirection; vec3 gr=sign(det)*(dFdx(gH)*r1+dFdy(gH)*r2); normal=normalize(abs(det)*normal-gr*(1.-smoothstep(12.,45.,length(vViewPosition)))); }`,
    fEmissive: `{ vec3 I=normalize(vW-cameraPosition); float r=pow(clamp(1.-abs(dot(normal,normalize(vViewPosition))),0.,1.),3.); totalEmissiveRadiance+=vC*uSunCol*r*pow(max(dot(I,uSunDir),0.),2.)*1.5*(1.-vFace); float nv=clamp(1.-abs(dot(normal,normalize(vViewPosition))),0.,1.); totalEmissiveRadiance+=cloth*gCav*(diffuseColor.rgb*.7+.03)*uHorizon*nv*nv*nv*mix(.22,.75,gFine); totalEmissiveRadiance+=diffuseColor.rgb*uHorizon*vec3(1.05,.92,.78)*(.62-.20*smoothstep(0.,1.6,vLocal.y))*mix(.45,1.,gCav)*(1.-.45*vFace)*(.45+.55*max(dot(I,uSunDir),0.)); }`,
  }, isArmy ? 'army' : 'people');
}

export const ROBES = [0x86705a, 0x64503f, 0xa39079, 0x54473c, 0x74503f, 0x474e54, 0x8c775a, 0xb5a68e, 0x55574a, 0x624038].map((c) => new THREE.Color(c));
export const CLOTH = [0xc4b69c, 0x978368, 0x5b4a3d, 0x3d454d, 0x744a3c, 0xcfc4ae, 0x4a3d34, 0x87775a].map((c) => new THREE.Color(c));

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
