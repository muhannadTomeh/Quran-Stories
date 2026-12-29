// Procedural, tileable noise. R,G = wave slopes, B = soft fbm height, A = caustic web.
import * as THREE from 'three';

function rng(seed) {
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export { rng };

export function makeNoiseTexture(size = 256) {
  const r = rng(7), lat = new Float32Array(256 * 256);
  for (let i = 0; i < lat.length; i++) lat[i] = r();
  const vn = (x, y, per, o) => {
    const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi;
    fx = fx * fx * fx * (fx * (fx * 6 - 15) + 10); fy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const at = (a, b) => lat[((((b % per) + per) % per + o * 37) % 256) * 256 + (((a % per) + per) % per + o * 11) % 256];
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fy;
  };
  const H = new Float32Array(size * size), S = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let h = 0, s = 0, a = 0.5, per = 4;
    for (let o = 0; o < 6; o++) {
      const n = vn(x / size * per, y / size * per, per, o);
      h += n * a; s += (1 - Math.abs(n * 2 - 1)) * a; a *= 0.5; per *= 2;
    }
    H[y * size + x] = h; S[y * size + x] = s;
  }
  // tileable worley for caustics
  const C = 9, px = [], py = [];
  for (let i = 0; i < C * C; i++) { px.push(r()); py.push(r()); }
  const data = new Uint8Array(size * size * 4), w = (v) => (v + size) % size;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, u = x / size * C, v = y / size * C, ci = Math.floor(u), cj = Math.floor(v);
    let f1 = 9, f2 = 9;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const k = ((cj + b + C) % C) * C + (ci + a + C) % C;
      const d = Math.hypot(ci + a + px[k] - u, cj + b + py[k] - v);
      if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
    }
    const sx = S[y * size + w(x + 1)] - S[y * size + w(x - 1)], sy = S[w(y + 1) * size + x] - S[w(y - 1) * size + x];
    data[i * 4] = Math.max(0, Math.min(255, 127.5 + sx * 900));
    data[i * 4 + 1] = Math.max(0, Math.min(255, 127.5 + sy * 900));
    data[i * 4 + 2] = Math.max(0, Math.min(255, (H[i] - 0.2) / 0.6 * 255));
    data[i * 4 + 3] = Math.pow(1 - Math.min(1, (f2 - f1) * 1.6), 3) * 255;
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

// CPU value noise for terrain and props
const rr = rng(42), P = new Float32Array(65536); for (let i = 0; i < 65536; i++) P[i] = rr();
export function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const g = (a, b) => P[((b & 255) << 8) | (a & 255)];
  const a = g(xi, yi), b = g(xi + 1, yi), c = g(xi, yi + 1), d = g(xi + 1, yi + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
export function fbm(x, y, o = 4) { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * noise(x, y); x = x * 2.03 + 17; y = y * 2.03 + 9; a *= 0.5; } return s; }
export function ridge(x, y, o = 5) { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { const n = 1 - Math.abs(noise(x, y) * 2 - 1); s += a * n * n; x = x * 2.07 + 31; y = y * 2.07 + 5; a *= 0.48; } return s; }
