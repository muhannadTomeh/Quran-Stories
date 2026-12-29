// Shared world constants, uniforms and GLSL. Every material reads the same uniform objects.
import * as THREE from 'three';
import { fbm, noise, ridge } from './textures.js';

export const L = 340;          // length of the crossing (m)
export const SEA = -0.4;       // resting sea level
export const HALF = 15;        // half width of the opened path
export const U = {
  uTime: { value: 0 }, uNoise: { value: null },
  uFront: { value: 0 }, uClose: { value: -1 },         // parting / closing fronts, metres from the first shore
  uSunDir: { value: new THREE.Vector3(0.16, 0.2, -1).normalize() },
  uSunCol: { value: new THREE.Color(1, 0.6, 0.3) },
  uHorizon: { value: new THREE.Color(0.9, 0.6, 0.4) },
  uZenith: { value: new THREE.Color(0.1, 0.24, 0.45) },
  uLight: { value: new THREE.Vector4(0, 2, 0, 0) },  // white light: xyz, strength
  uFog: { value: 0.004 }, uStorm: { value: 0 },
};

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export { clamp };

export const wob = (x) => (1.3 * Math.sin(x * .13) + .7 * Math.sin(x * .31 + .4) + .35 * Math.sin(x * .83 + 2)) * sstep(0, 7, Math.abs(x)) + sstep(24, 90, Math.abs(x)) * (6 * Math.sin(x * 0.021) + 3 * Math.sin(x * 0.047 + 1));
export const bed = (z) => -13 * Math.pow(Math.max(0, Math.sin(Math.PI * clamp(-z / L))), 0.8);
export const part = (d) => sstep(0, 70, U.uFront.value - Math.max(d, 0)) * (1 - sstep(0, 60, U.uClose.value - d));

// Ground height everywhere: shore, sea bed, far shore. Used by the mesh, the player and the crowd.
export function groundY(x, z) {
  const zz = z + wob(x), ax = Math.abs(x);
  if (zz > 0) {
    const flat = 0.04 * Math.min(zz, 60) + 0.35 * (fbm(x * 0.06, z * 0.06, 3) - 0.45) * sstep(4, 22, zz);
    const m = Math.max(sstep(34, 130, ax) * sstep(18, 80, zz), sstep(200, 330, zz) * 0.5);
    const dune = 24 * Math.pow(ridge(x * 0.0075 + 3, z * 0.0095, 3), 1.6) + 2.2 * fbm(x * 0.03, z * 0.03, 3);
    return flat + m * dune;
  }
  if (zz < -L) {
    const q = -L - zz;
    const flat = 0.045 * Math.min(q, 60) + 0.35 * (fbm(x * 0.06, z * 0.06, 3) - 0.45) * sstep(4, 22, q);
    const m = Math.max(sstep(95, 420, q), sstep(60, 320, ax) * sstep(20, 200, q) * 0.7);
    return flat + m * (165 * ridge(x * 0.0042 + 8, z * 0.0046 + 2, 6) - 18);
  }
  return bed(zz) + 0.5 * (fbm(x * 0.12, z * 0.12, 3) - 0.45) * sstep(0, 12, Math.min(-zz, L + zz));
}

export const GLSL = /* glsl */`
uniform sampler2D uNoise; uniform float uTime,uFront,uClose,uFog,uStorm;
uniform vec3 uSunDir,uSunCol,uHorizon,uZenith;
const float L=${L.toFixed(1)}; const float SEA=${SEA.toFixed(2)};
vec3 skyBase(vec3 d){
  float h=max(d.y,0.);
  vec3 c=mix(uHorizon,uZenith,1.-exp(-h*3.6));
  float s=max(dot(d,uSunDir),0.);
  c+=uSunCol*(pow(s,5.)*.26*exp(-h*3.)+pow(s,40.)*.42);
  return c*(1.-.45*uStorm*(1.-pow(s,8.)));
}
vec3 haze(vec3 d){ return skyBase(normalize(vec3(d.x,max(d.y,0.)*.6+.03,d.z))); }
vec3 safe(vec3 c){ return (c.x>=0.&&c.y>=0.&&c.z>=0.)?min(c,vec3(40.)):vec3(0.); }
// Haze lies low: it thickens near the ground and separates one plane of the scene from the next.
vec3 foggedK(vec3 c,vec3 wp,float k){ c=safe(c);
  vec3 v=wp-cameraPosition; float dist=length(v), low=exp(-max(wp.y-1.,0.)*.055)*smoothstep(25.,140.,dist);
  float f=1.-exp(-pow(dist*uFog*k*(1.+.34*low),1.35));
  return mix(c,haze(v/dist),f);
}
vec3 fogged(vec3 c,vec3 wp){ return foggedK(c,wp,1.); }
float wob(float x){ return (1.3*sin(x*.13)+.7*sin(x*.31+.4)+.35*sin(x*.83+2.))*smoothstep(0.,7.,abs(x))+smoothstep(24.,90.,abs(x))*(6.*sin(x*.021)+3.*sin(x*.047+1.)); }
float bed(float z){ return -13.*pow(max(0.,sin(3.14159265*clamp(-z/L,0.,1.))),.8); }
float part(float d){ return smoothstep(0.,70.,uFront-max(d,0.))*(1.-smoothstep(0.,60.,uClose-d)); }
float edge(float d){ return min(d,L-d); }
float halfW(float side,float z){
  float p=part(-z);
  return p*(${HALF.toFixed(1)}+1.5*sin(z*.09+side*2.)+.9*sin(z*.23+side*4.)+9.*(1.-smoothstep(0.,34.,edge(-z))));
}
float riseAt(float z){ return 16.*smoothstep(0.,85.,edge(-z))*part(-z); }
vec3 waterBody(float depth){
  vec3 c=mix(vec3(.07,.36,.37),vec3(.010,.105,.15),1.-exp(-depth*.16));
  return mix(c,vec3(.003,.030,.055),1.-exp(-depth*.06));
}`;

// Injects the shared GLSL + aerial perspective into a standard (lit, shadowed) material.
export function patch(mat, { vHead = '', vBegin = '', fHead = '', fColor = '', fNormal = '', fRough = '', fEmissive = '', fog = 1, uniforms = {} } = {}, key = '') {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${vHead.includes('uTime') || vBegin.includes('uTime') ? 'uniform float uTime;' : ''}varying vec3 vW;\n${vHead}`)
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
      .replace('#include <opaque_fragment>', `outgoingLight=foggedK(outgoingLight,vW,${fog.toFixed(2)});\n#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}
