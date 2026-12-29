// Shared world state: two landscapes (the valley, Mount Judi), one sea, one sky.
import * as THREE from 'three';
import { fbm, noise, ridge } from './textures.js';

export const DRAFT = 3.6;            // how deep the ark sits
export const PEAK = { x: -34, z: -215, h: 112 };   // the last mountain
const tex = () => ({ value: null });
export const U = {
  uTime: { value: 0 }, uNoise: tex(), uHM: tex(),
  uSunDir: { value: new THREE.Vector3(-1, .2, -.35).normalize() }, uSunCol: { value: new THREE.Color(1, .6, .3) },
  uHorizon: { value: new THREE.Color(.9, .6, .4) }, uZenith: { value: new THREE.Color(.1, .24, .45) },
  uFog: { value: .004 }, uStorm: { value: 0 }, uFlash: { value: 0 }, uRain: { value: 0 }, uWet: { value: 0 },
  uLevel: { value: -4 }, uAmp: { value: .1 }, uMud: { value: 1 }, uArkP: { value: new THREE.Vector4(0, 0, 0, 0) }, uSurge: { value: new THREE.Vector3(-900, 0, 40) },
  uLight: { value: new THREE.Vector4(0, 2, 0, 0) }, uWorld: { value: 0 },
};
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const part = () => 1; export const L = 1e6;   // kept for the shared people module

export function valleyY(x, z) {
  const r = Math.hypot(x, z), d = Math.hypot(x - PEAK.x, z - PEAK.z);
  let y = 1.5 * (fbm(x * .028 + 4, z * .028, 3) - .45) * sstep(14, 46, r) + .22 * (fbm(x * .16, z * .16, 2) - .4);
  y += sstep(92, 300, r) * (6 + 66 * ridge(x * .0085 + 5, z * .0085 + 1, 5)) + sstep(300, 640, r) * 120 * ridge(x * .0036 + 2, z * .0036 + 7, 5);
  const w = d + 26 * (fbm(x * .02 + 7, z * .02, 3) - .45), p = PEAK.h * Math.exp(-Math.pow(Math.max(0, w) / 66, 1.7)) * (.62 + .62 * ridge(x * .026, z * .026, 6));
  return Math.max(y, p) + .12 * Math.min(y, p) * sstep(0, 30, Math.min(y, p));
}
export function judiY(x, z) {
  const r = Math.hypot(x * .8, z), a = Math.atan2(z, x);
  const top = .7 * (fbm(x * .03, z * .03, 3) - .45) * sstep(16, 40, r) + .15 * (fbm(x * .18, z * .18, 2) - .4);
  const fall = sstep(46 + 14 * Math.sin(a * 2 + 1), 330, r);
  return top - fall * 150 + sstep(60, 200, r) * 62 * ridge(x * .010 + 2, z * .010 + 6, 5) + sstep(330, 700, r) * 190 * ridge(x * .0038 + 9, z * .0038 + 3, 5);
}
export const world = { judi: false };
export const groundY = (x, z) => world.judi ? judiY(x, z) : valleyY(x, z);

// The sea surface, identical on the CPU (for the ark) and the GPU.
const W = [[.0088, .0563, .62, .50], [-.040, .088, .86, .27], [.140, .125, 1.25, .12], [.29, -.17, 1.9, .055]];
const crest = (s) => 2 * Math.pow(s * .5 + .5, 1.7) - .9;
export function seaY(x, z, t = U.uTime.value) { let h = 0; for (const [a, b, w, m] of W) h += m * crest(Math.sin(a * x + b * z + w * t)); return U.uLevel.value + U.uAmp.value * h; }

export const GLSL = /* glsl */`
uniform sampler2D uNoise,uHM; uniform float uTime,uFog,uStorm,uFlash,uRain,uWet,uLevel,uAmp,uMud,uWorld;
uniform vec3 uSunDir,uSunCol,uHorizon,uZenith,uSurge; uniform vec4 uArkP;
vec3 skyBase(vec3 d){
  float h=max(d.y,0.); vec3 c=mix(uHorizon,uZenith,1.-exp(-h*3.6)); float s=max(dot(d,uSunDir),0.);
  c+=uSunCol*(pow(s,5.)*.26*exp(-h*3.)+pow(s,40.)*.42)*(1.-.8*uStorm);
  return c+uFlash*vec3(.34,.40,.55)*(.35+.9*h);
}
vec3 haze(vec3 d){ return skyBase(normalize(vec3(d.x,max(d.y,0.)*.6+.03,d.z))); }
vec3 safe(vec3 c){ return (c.x>=0.&&c.y>=0.&&c.z>=0.)?min(c,vec3(40.)):vec3(0.); }
vec3 fogged(vec3 c,vec3 wp){ c=safe(c); vec3 v=wp-cameraPosition; float dist=length(v); float f=1.-exp(-pow(dist*uFog,1.35)); return mix(c,haze(v/dist),f); }
float groundAt(vec2 p){ return texture2D(uHM,p/1400.+.5).r; }
`;

export function patch(mat, { vHead = '', vBegin = '', fHead = '', fColor = '', fNormal = '', fRough = '', fEmissive = '', uniforms = {} } = {}, key = '') {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${/uTime/.test(vHead + vBegin) ? 'uniform float uTime;' : ''}varying vec3 vW;\n${vHead}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${vBegin}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 _w=vec4(transformed,1.);
        #ifdef USE_INSTANCING
        _w=instanceMatrix*_w;
        #endif
        vW=(modelMatrix*_w).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${GLSL}\nvarying vec3 vW;\n${fHead}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${fColor}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${fRough}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${fNormal}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${fEmissive}`)
      .replace('#include <opaque_fragment>', `outgoingLight=fogged(outgoingLight,vW);\n#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => key; return mat;
}
