import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { U, DRAFT, PEAK, valleyY, judiY, groundY, world, seaY, sstep, clamp, lerp } from './common.js';
import { makeNoiseTexture } from './textures.js';
import { makeSky } from './sky.js';
import { makeTerrain, heightMap, makeRocks, makeGrass } from './terrain.js';
import { makeSea } from './water.js';
import { makeArk, makeYard, makePiles, makeOven, plankGeometry, woodMaterial, beam, deckY, HOUSE, RAMP, rampY, onRamp } from './ark.js';
import { Animals, Birds } from './animals.js';
import { makeWeather, SPRINGS } from './weather.js';
import { Folk, personGeometry } from './people.js';
import { makeLight } from './light.js';
import { Sound } from './audio.js';
import { Controls } from './controls.js';
import { QUALITY, SHOW_LIGHT } from './config.js';

const EYE = 1.66, V = THREE.Vector3, START = { x: 84, z: 24 }, PILE = { x: 47, z: 33 }, DROP = { x: 12.5, z: -9 }, OVEN = { x: 35, z: 20 };
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
// s storm, f fog, sd sun direction, key/amb light strength
const LOOK = {
  dawn:   { sd: [-1, .24, -.42], hor: [.78, .53, .36], zen: [.10, .21, .38], sun: [1, .56, .28], f: .0023, s: .05, key: 3.1, amb: 1.1 },
  gather: { sd: [-1, .26, -.42], hor: [.27, .27, .27], zen: [.06, .08, .11], sun: [.5, .36, .24], f: .0052, s: .72, key: 1.0, amb: 1.5 },
  storm:  { sd: [-1, .30, -.42], hor: [.125, .145, .165], zen: [.045, .058, .075], sun: [.10, .10, .10], f: .0088, s: 1, key: .6, amb: 3.8 },
  sea:    { sd: [-.55, .20, -1], hor: [.165, .20, .225], zen: [.040, .056, .078], sun: [.30, .25, .18], f: .0058, s: .92, key: 1.1, amb: 4.6 },
  clear:  { sd: [-.35, .22, -1], hor: [.74, .57, .42], zen: [.10, .25, .44], sun: [1, .60, .32], f: .0019, s: .14, key: 3.0, amb: 1.5 },
  land:   { sd: [.45, .42, -1], hor: [.47, .48, .45], zen: [.06, .22, .50], sun: [1, .80, .56], f: .0012, s: 0, key: 4.2, amb: 2.0 },
};
// where the herd walks: across the valley, up the ramp, into the dark door
const PATH = [[150, -26], [92, -20], [60, -13], [42, -4], [30, 3.5], [RAMP.x1, RAMP.z], [RAMP.x0, RAMP.z], [3.5, RAMP.z]].map(([x, z]) => new V(x, 0, z));
const LEN = PATH.map((p, i) => i ? p.distanceTo(PATH[i - 1]) : 0).reduce((a, d) => (a.push((a.at(-1) || 0) + d), a), []), TOTAL = LEN.at(-1), RAMP_AT = LEN[5];
function along(s, out) { s = clamp(s, 0, TOTAL); let i = 1; while (i < LEN.length - 1 && LEN[i] < s) i++; const k = (s - LEN[i - 1]) / (LEN[i] - LEN[i - 1]); return out.lerpVectors(PATH[i - 1], PATH[i], k); }

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uSun: { value: new THREE.Vector3(.5, .5, 0) }, uT: { value: 0 }, uAsp: { value: 1 }, uHurt: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec3 uSun; uniform float uT,uAsp,uHurt; varying vec2 vUv;
  float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
  void main(){ vec3 c=max(texture2D(tDiffuse,vUv).rgb,0.);
    if(uHurt>.01){ float o=uHurt*.011; vec2 sw=vec2(sin(uT*2.1),cos(uT*1.7))*o; vec3 b=vec3(0.); for(int i=0;i<8;i++){ float a=float(i)*.785; b+=texture2D(tDiffuse,vUv+sw*(i<4?1.:-1.)+vec2(cos(a),sin(a))*o*.8).rgb; } c=mix(c,max(b/8.,0.),min(1.,uHurt*1.2)); c=mix(c,vec3(dot(c,vec3(.3,.6,.1))),uHurt*.45); }
    #ifdef RAYS
    if(uSun.z>.01){ vec2 dl=(uSun.xy-vUv)/22.; vec2 p=vUv+dl*h(vUv+fract(uT)); vec3 a=vec3(0.); float w=1.; for(int i=0;i<20;i++){ vec3 s=texture2D(tDiffuse,clamp(p,0.,1.)).rgb; a+=min(max(s-.95,0.),vec3(2.))*w*smoothstep(.30,.02,distance(p,uSun.xy)); w*=.94; p+=dl; } c+=a*.030*uSun.z; }
    #endif
    c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.14); c=pow(max(c,0.)/.18,vec3(1.1))*.18;
    vec2 q=(vUv-.5)*vec2(min(uAsp,1.4),1.); c*=1.-.55*smoothstep(.25,1.05,length(q));
    c*=1.+(h(vUv*913.+fract(uT*7.))-.5)*.05; gl_FragColor=vec4(c,1.); }`,
};

export class Game {
  constructor(canvas, emit) {
    this.emit = emit; this.canvas = canvas; this.sound = new Sound(); this.controls = new Controls(canvas); this.coarse = this.controls.touch; this.tier = this.coarse ? 'medium' : 'high';
    this.t = 0; this.pt = 0; this.phase = 'menu'; this.look = structuredClone(LOOK.sea); this.lookTo = LOOK.sea; this.player = new V(START.x, 0, START.z); this.yaw = Math.PI / 2; this.pitch = 0; this.vel = new V(); this.bob = 0; this.shake = 0; this.fade = 1; this.fadeTo = 0; this.fov = 62; this.queue = []; this.verse = null; this.paused = false; this.said = new Set(); this.rainTo = 0; this.flash = 0; this.nextBolt = 3; this.lit = 0;
    this.arkQ = new THREE.Quaternion(); this.arkY = 0; this.arkP = { y: 0, sx: 0, sz: 0 }; this.onDeck = false; this.tmp = new V();
  }
  async init(progress) {
    const r = this.r = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' }), info = r.getContext().getExtension('WEBGL_debug_renderer_info'), gpu = info ? r.getContext().getParameter(info.UNMASKED_RENDERER_WEBGL) : ''; if (/swiftshader|llvmpipe|software/i.test(gpu)) this.tier = 'low';
    const q = this.q = QUALITY[this.tier]; r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    const S = this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(62, 1, .1, 3200); S.add(this.cam); const wait = (p) => { progress(p); return new Promise((s) => setTimeout(s, 16)); };
    await wait(.06); U.uNoise.value = makeNoiseTexture(256); S.add(makeSky());
    await wait(.16); this.hm = [heightMap(valleyY), null]; const yard = (x, z) => Math.abs(x) < 12 && Math.abs(z) < 36 || onRamp(x, z) || x > 8 && x < 95 && Math.abs(z - 14) < 24 && Math.hypot(x - 50, z - 14) < 40;
    this.valley = new THREE.Group(); this.valley.add(makeTerrain(valleyY, q), makeRocks(valleyY, 5, yard), makeGrass(valleyY, 6, q.grass, (x, z) => Math.abs(x) < 26 && Math.abs(z) < 38, 'vec3(.34,.33,.13)'));
    await wait(.34); this.hm[1] = heightMap(judiY); this.judi = new THREE.Group(); this.judi.add(makeTerrain(judiY, q), makeRocks(judiY, 15, (x, z) => Math.abs(x) < 13 && Math.abs(z) < 36 || x > 0 && x < 60 && Math.abs(z - 4) < 9), makeGrass(judiY, 16, Math.round(q.grass * 1.5), (x, z) => Math.abs(x) < 8 && Math.abs(z) < 33, 'vec3(.17,.34,.075)'));
    await wait(.50); this.ark = makeArk(); const y0 = this.yard = makeYard(valleyY), y1 = makeYard(judiY); this.judi.add(y1.ramp); this.valley.add(y0.ramp, y0.stocks, makePiles(valleyY, [[PILE.x, PILE.z, 14, .5], [PILE.x + 3.4, PILE.z - 1.5, 10, .9], [16, -14, 12, 1.5], [15, 22, 9, 1.3]]), makeOven(OVEN.x, valleyY(OVEN.x, OVEN.z), OVEN.z));
    this.sea = makeSea(q); this.uPx = { value: 800 }; this.weather = makeWeather(q, this.uPx); S.add(this.valley, this.judi, this.ark, this.sea, this.weather); this.weather.userData.springs.forEach((v, i) => v.set(SPRINGS[i][0], valleyY(...SPRINGS[i]), SPRINGS[i][1], 0)); this.weather.userData.oven.set(OVEN.x, valleyY(OVEN.x, OVEN.z) + 1.1, OVEN.z, 0);
    await wait(.66); this.animals = new Animals(); this.birds = new Birds(); S.add(this.animals.group, this.birds.m);
    await wait(.78); const man = personGeometry('man', q.cloth), woman = personGeometry('woman', q.cloth); this.few = new Folk([man, woman], 12, 3); this.chiefs = new Folk([man, man], 10, 8); this.crew = new Folk([man, woman], 8, 5); S.add(this.few.group, this.chiefs.group); this.ark.add(this.crew.group);
    this.light = makeLight(); S.add(this.light); this.plank = new THREE.Mesh(plankGeometry(2.5), woodMaterial('wood')); this.plank.position.set(.50, -.24, -.55); this.plank.rotation.set(.06, Math.PI / 2 - .10, .05); this.plank.visible = false; this.cam.add(this.plank);
    const s = this.sun = new THREE.DirectionalLight(0xffffff, 3); s.castShadow = true; s.shadow.mapSize.set(q.shadow, q.shadow); const c = s.shadow.camera; c.left = c.bottom = -42; c.right = c.top = 42; c.near = 1; c.far = 320; s.shadow.bias = -.0006; s.shadow.normalBias = .06; s.shadow.radius = 3; this.hemi = new THREE.HemisphereLight(0x88aacc, 0x7a5a3a, 1.2); S.add(s, s.target, this.hemi);
    this.makeComposer(); this.resize(); addEventListener('resize', () => this.resize()); this.toMenu(); this.step(.016); await wait(.9);
    this.valley.visible = this.judi.visible = true; this.render(); this.setWorld(false); progress(1);
    this.last = performance.now(); this.slow = this.frames = 0; this.auto = true; const loop = (n) => { requestAnimationFrame(loop); if (!this.auto) return; const raw = (n - this.last) / 1000, dt = Math.min(.05, raw); this.last = n; if (document.hidden) return; if (!this.paused) this.step(dt); this.render(); this.adapt(raw); }; requestAnimationFrame(loop);
    document.addEventListener('visibilitychange', () => { const c = this.sound.ctx; if (c) document.hidden ? c.suspend() : c.resume(); });
  }
  makeComposer() {
    this.composer?.dispose(); this.composer = null; if (!this.q.bloom) return;
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: this.tier === 'high' ? 4 : 2 }), c = this.composer = new EffectComposer(this.r, rt);
    c.addPass(new RenderPass(this.scene, this.cam)); c.addPass(this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .34, .7, .92));
    const g = this.grade = new ShaderPass(GradeShader); if (this.q.rays) g.material.defines.RAYS = 1; c.addPass(g); c.addPass(new OutputPass());
  }
  resize() {
    const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, this.q.dpr) * (this.scale || 1); if (!w || !h) return;
    this.r.setPixelRatio(d); this.r.setSize(w, h, false); if (this.composer) { this.composer.setPixelRatio(d); this.composer.setSize(w, h); }
    this.cam.aspect = w / h; this.baseFov = w < h ? 74 : 62; this.uPx.value = h * d / (2 * Math.tan(this.baseFov * Math.PI / 360));
  }
  // Lower the resolution, then drop effects, if the device cannot keep up.
  adapt(raw) {
    if (raw > .5) return; this.frames++; this.slow += raw; if (this.frames < 50) return;
    const avg = this.slow / this.frames; this.frames = this.slow = 0;
    if (avg > 1 / 34) { if ((this.scale || 1) > .62) this.scale = (this.scale || 1) - .13; else if (this.composer) { this.q = { ...this.q, bloom: false }; this.makeComposer(); this.scale = .75; } else return; this.resize(); }
    else if (avg < 1 / 57 && (this.scale || 1) < 1 && !this.settled) { this.scale = Math.min(1, this.scale + .06); this.settled = true; this.resize(); }
  }


  // ---------- staging ----------
  setWorld(j) { world.judi = j; U.uWorld.value = j ? 1 : 0; U.uHM.value = this.hm[j ? 1 : 0]; this.valley.visible = !j; this.judi.visible = j; }
  set(phase) { this.phase = phase; this.pt = 0; this.said = new Set(); this.lens = 0; this.shake = 0; this.emit({ phase }); }
  say(key, dur = 9) { this.queue.push([key, dur]); }
  once(id, f) { if (!this.said.has(id)) { this.said.add(id); f(); } }
  hush() { this.queue = []; this.verse = null; this.emit({ verse: null }); }
  cut(f) { this.fadeTo = 1; this.onBlack = () => { f(); this.fadeTo = 0; }; }
  snap(n) { this.lookTo = LOOK[n]; this.look = structuredClone(LOOK[n]); }
  free(on) { this.controls.enabled = on; if (!on) { this.controls.clear(); this.vel.set(0, 0, 0); } }
  ocean(level, amp, mud = 0) { U.uLevel.value = level; U.uAmp.value = amp; U.uMud.value = mud; U.uSurge.value.set(-900, 0, 40); }
  floating(on) { U.uArkP.value.w = on ? 1 : 0; if (on) { this.settle(); } else { this.arkY = 0; this.ark.position.set(0, 0, 0); this.ark.quaternion.identity(); } this.crew.group.visible = on; }
  settle() { const b = this.buoy(); Object.assign(this.arkP, b); }
  buoy() { const h = (x, z) => seaY(x, z), a = h(0, -26), b = h(0, 26), c = h(-14, 0), d = h(14, 0), m = h(0, 0); return { y: (a + b + c + d + m * 2) / 6, sz: (b - a) / 52 * .85, sx: (d - c) / 28 * .42 }; }
  yardFolk() { // builders at the hull, chiefs standing apart
    this.few.list.forEach((p, i) => { const s = [[8.6, -20], [8.6, -16.5], [8.4, -12.5], [8.4, 16], [8.6, 19.5], [8.6, 24], [16.5, -10], [30, -13], [27, 20], [44, 30.5], [17.6, -12.6], [27, -3]][i] || [20 + i, 16]; p.x = p.tx = s[0]; p.z = p.tz = s[1]; p.face = i < 6 ? Math.PI / 2 : i === 9 ? .9 : p.r * 6.28; p.yaw = p.face; p.work = i < 6 && i !== 1; p.show = true; p.sp = 5.4; p.v = 0; });
    this.chiefs.list.forEach((p, i) => { p.x = p.tx = 38 + (i % 5) * 1.35 + p.r * .5; p.z = p.tz = 4.5 + (i / 5 | 0) * 1.6 + p.r2 * .6; p.face = Math.PI / 2 + (p.r - .5) * .8; p.yaw = p.face; p.show = true; p.sp = 5.4; p.v = 0; p.work = false; });
    this.crew.list.forEach((p, i) => { const s = [[-2.7, -6.8], [-3.6, -7.8], [2.8, -6.6], [3.5, -7.6], [-4.7, 14], [-4.8, 9], [-4.7, 3], [-3.2, -10.8]][i]; p.x = p.tx = s[0]; p.z = p.tz = s[1]; p.face = i < 4 || i === 7 ? (p.r - .5) * .6 : Math.PI / 2; p.yaw = p.face; });
  }
  herd(mode) { this.herdMode = mode; const L = this.animals.list; if (mode === 'walk') { this.herdS = TOTAL - 2; for (const a of L) { a.s0 = a.k * 6.6 + a.i * .9; a.fix = false; a.tilt = 0; a.show = true; along(this.herdS - 60 - a.s0, this.tmp); a.x = this.tmp.x; a.z = this.tmp.z + a.side; } }
    if (mode === 'graze') { const at = [[30, -20], [38, 17], [24, 19], [46, 6], [33, 28], [52, -14], [18, -16], [16, 15]]; for (const a of L) { a.gx = at[a.k][0] + a.side * 1.6; a.gz = at[a.k][1] + a.side * 1.2; const near = a.k > 4; a.x = near ? RAMP.x1 + 1 + a.i * 2 : a.gx; a.z = near ? RAMP.z + a.side : a.gz; a.yaw = a.k * 1.7 + a.i; a.tilt = 0; a.show = true; } } }
  toMenu() { this.hush(); this.setWorld(false); this.ocean(80, 11); this.floating(true); this.yardFolk(); this.herd('hide'); this.few.group.visible = this.chiefs.group.visible = false; this.snap('sea'); this.rainTo = U.uRain.value = .55; U.uWet.value = 1; this.onDeck = false; this.set('menu'); this.fadeTo = 0; }
  begin() {
    this.sound.start(); this.free(false); this.hush(); this.cut(() => {
      this.setWorld(false); this.ocean(-3, .06, 1); this.floating(false); this.yardFolk(); this.few.group.visible = this.chiefs.group.visible = true; this.herd('hide'); this.weather.userData.springs.forEach((s) => { s.w = 0; }); this.weather.userData.oven.w = 0; this.rainTo = U.uRain.value = U.uWet.value = 0; this.yard.ramp.visible = this.yard.stocks.visible = true; this.onDeck = false; this.carry = false; this.done = 0; this.plank.visible = false; this.emit({ count: 0, carry: false, progress: 0 });
      this.player.set(START.x, 0, START.z); this.yaw = Math.PI / 2 - .1; this.pitch = .03; this.snap('dawn'); this.lightAt(16, 13); U.uLight.value.w = 0; this.set('intro'); this.say('11:37', 10);
    });
  }
  lightAt(x, z, y) { const l = U.uLight.value; l.x = x; l.z = z; l.y = y ?? groundY(x, z) + 1.25; this.lit = 1; }
  goto(p) { // tests and quick review of a scene
    this.fade = this.fadeTo = 0; this.onBlack = null; this.hush(); this.setWorld(false); this.floating(false); this.yardFolk(); this.few.group.visible = this.chiefs.group.visible = true; this.herd('hide'); this.plank.visible = false; this.onDeck = false; this.yard.ramp.visible = this.yard.stocks.visible = true; const w = this.weather.userData;
    const early = p === 'build' || p === 'sign'; w.springs.forEach((s) => { s.w = p === 'board' ? .8 : 0; }); w.oven.w = p === 'board' ? 1 : 0; this.rainTo = U.uRain.value = early ? 0 : 1; U.uWet.value = early ? 0 : 1; this.ocean(p === 'board' ? -.4 : -3, .06, 1); this.snap(early ? 'dawn' : 'storm'); this.lightAt(16, 13);
    if (p === 'build') { this.player.set(START.x, 0, START.z); this.yaw = Math.PI / 2; this.done = 0; this.carry = false; this.set('build'); this.free(true); return; }
    if (p === 'sign') this.sign(); else if (p === 'board') { this.herd('walk'); this.herdS = TOTAL + 26; this.player.set(58, 0, 22); this.yaw = Math.PI / 2; this.set('board'); this.free(true); } else if (p === 'lift') this.lift(); else if (p === 'voyage') this.voyage(); else if (p === 'son') { this.voyage(); this.player.set(1.5, 0, -22); this.set('son'); this.free(false); } else if (p === 'calm') { this.voyage(); this.free(false); this.set('calm'); } else if (p === 'judi') this.judiShot(); else if (p === 'land') { this.judiShot(); this.landing(); } else if (p === 'rest') { this.judiShot(); this.landing(); this.player.set(45, 0, 6); }
  }
  skip() { const at = { intro: 10.6, sign: 13.4, lift: 12.6, son: 17.4, calm: 13.4, judi: 11.6 }[this.phase]; if (at && this.pt < at) this.pt = at; if (at) { this.hush(); } }
  sign() { this.free(false); this.hush(); this.set('sign'); this.plank.visible = false; this.carry = false; this.lookTo = LOOK.gather; this.herd('walk'); this.herdS = TOTAL - 18; this.say('11:40', 12.6); }
  lift() { this.free(false); const left = this.queue.filter(([k]) => k[0] === '5').map(([k]) => [k, 5.5]); this.queue = left; this.few.group.visible = this.chiefs.group.visible = false; this.herd('hide'); this.weather.userData.springs.forEach((s) => { s.w = 1; }); this.yard.stocks.visible = true; this.yard.ramp.visible = false; this.lit = 0; U.uLight.value.w = 0; this.snap('storm'); this.rainTo = 1; U.uWet.value = 1; this.ocean(.8, .22, 1); U.uArkP.value.w = 0; this.set('lift'); this.say('11:41', 9); }
  voyage() { this.setWorld(false); this.ocean(80, 13); this.floating(true); this.weather.userData.springs.forEach((s) => { s.w = 0; }); this.weather.userData.oven.w = 0; this.yard.ramp.visible = this.yard.stocks.visible = false; this.few.group.visible = this.chiefs.group.visible = false; this.herd('hide'); this.snap('sea'); this.rainTo = U.uRain.value = .9; U.uWet.value = 1; this.onDeck = true; this.player.set(4.6, 0, 25); this.yaw = 0; this.pitch = .02; this.set('voyage'); this.free(true); this.say('54:13', 5.5); this.say('54:14', 5.5); this.say('11:42', 12); }
  judiShot() { this.setWorld(true); this.ocean(-9, .5, .25); this.floating(false); this.onDeck = false; this.few.group.visible = true; this.chiefs.group.visible = false; this.rainTo = U.uRain.value = 0; U.uWet.value = .85; this.snap('land'); this.herd('graze'); this.few.list.forEach((p, i) => { const s = [[26, 3], [28, 10], [24, -4], [33, 1], [36, 9], [30, -9], [30, 17], [40, -2], [34, 12], [23, 2.5], [26, 7.4], [29, 4.6]][i]; p.x = s[0]; p.z = s[1]; p.tx = i > 8 ? 37 + (i - 9) * 2.2 : p.x; p.tz = i > 8 ? -3 + (i - 9) * 5 : p.z; p.sp = 1.5; p.v = 0; p.work = false; p.show = true; p.face = -1.9 + p.r * .8; p.yaw = p.face; }); this.lightAt(20, 14); this.set('judi'); }
  landing() { this.player.set(RAMP.x0 + .9, 0, RAMP.z); this.yaw = -Math.PI / 2 + .1; this.pitch = -.04; this.set('land'); this.free(true); this.emit({ progress: 0 }); }
  bolt(ang, near = 1) { this.flash = .7 + Math.random() * .5; this.flick = .12; const e = this.cam.position; this.weather.userData.strike(e, ang ?? Math.random() * 6.28); const d = .5 + Math.random() * 1.6 * (1.4 - near); setTimeout(() => this.sound.thunder(near, Math.random() * 1.4 - .7), d * 1000); }
  yAt(x, z) { return onRamp(x, z) ? Math.max(rampY(x, groundY(RAMP.x1, RAMP.z)), groundY(x, z)) : groundY(x, z); }

  step(dt) {
    this.t += dt; this.pt += dt; U.uTime.value = this.t; let pt = this.pt; const P = this.player, c = this.controls, W = this.weather.userData, lvl = U.uLevel;
    const fs = dt * (this.fadeTo > this.fade ? 1.7 : .8); this.fade = Math.abs(this.fadeTo - this.fade) < fs ? this.fadeTo : this.fade + Math.sign(this.fadeTo - this.fade) * fs; if (this.fade >= 1 && this.onBlack) { const f = this.onBlack; this.onBlack = null; f(); pt = this.pt; } // a cut may start a new scene
    if (this.verse && (this.verse.left -= dt) <= 0) { this.verse = null; this.emit({ verse: null }); this.gap = .9; } if ((this.gap = (this.gap || 0) - dt) <= 0 && !this.verse && this.queue.length) { const [k, d] = this.queue.shift(); this.verse = { left: d, k }; this.emit({ verse: k }); }
    const k = 1 - Math.exp(-dt * .42), a = this.look, b = this.lookTo; for (const n in b) if (Array.isArray(b[n])) b[n].forEach((v, i) => { a[n][i] += (v - a[n][i]) * k; }); else a[n] += (b[n] - a[n]) * k;
    U.uSunDir.value.set(...a.sd).normalize(); U.uSunCol.value.setRGB(...a.sun); U.uHorizon.value.setRGB(...a.hor); U.uZenith.value.setRGB(...a.zen); U.uFog.value = a.f; U.uStorm.value = a.s; U.uRain.value += (this.rainTo - U.uRain.value) * Math.min(1, dt * .8); if (U.uRain.value > .1) U.uWet.value = Math.min(1, U.uWet.value + dt * .16);
    // lightning
    if (a.s > .8 && this.phase !== 'calm' && (this.nextBolt -= dt) < 0) { this.nextBolt = 4 + Math.random() * 7; this.bolt(Math.random() < .6 ? -this.yaw + (Math.random() - .5) * 1.4 : undefined, .5 + Math.random() * .5); }
    this.flick = (this.flick || 0) - dt; if (this.flick < 0 && this.flash > .25 && Math.random() < .5) this.flick = .06; this.flash *= Math.exp(-dt * 5.5); U.uFlash.value = this.flash * (.75 + .25 * Math.sin(this.t * 70)); if (this.flash < .3) W.bolt.visible = false;

    // the ark rides the sea
    const afloat = U.uArkP.value.w > .5; if (afloat) { const h = this.buoy(), q = this.arkP, s = 1 - Math.exp(-dt * 1.9); q.y += (h.y - q.y) * s; q.sx += (h.sx - q.sx) * s; q.sz += (h.sz * (this.phase === 'son' ? .35 : 1) - q.sz) * s; U.uArkP.value.set(q.y, q.sx, q.sz, 1); this.ark.position.y = q.y - DRAFT; this.ark.rotation.set(-Math.atan(q.sz), 0, Math.atan(q.sx)); }
    this.ark.updateMatrixWorld(); this.ark.userData.lamp.intensity = a.s > .5 ? 26 * (.9 + .1 * Math.sin(this.t * 9) * Math.sin(this.t * 5.3)) : 0;

    let cine = null, blend = 0; const eyeG = (x, z) => groundY(x, z) + EYE;
    switch (this.phase) {
      case 'menu': { const g = this.t * .035 + .5, x = 60 * Math.sin(g) + 18, z = -46 * Math.cos(g) * .9, sy = seaY(x, z); this.menuY = lerp(this.menuY ?? sy, sy, Math.min(1, dt * 1.2)); cine = [new V(x, Math.max(this.menuY + 6, sy + 2.5), z), new V(this.cam.aspect < 1 ? 0 : 12, this.ark.position.y + 9, 4)]; blend = 1; break; }
      case 'intro': {
        if (pt < 5.2) { const u = pt / 5.2; cine = [new V(lerp(66, 50, u), lerp(20, 13, u), lerp(-62, -50, u)), new V(0, 6, lerp(0, 4, u))]; blend = 1; if (pt > 4.6) this.fadeTo = 1; }
        else { this.fadeTo = 0; const u = sstep(5.2, 10.4, pt); cine = [new V(lerp(98, P.x, u), lerp(9, eyeG(P.x, P.z), u), lerp(44, P.z, u)), new V(0, lerp(8, 6, u), 0)]; this.yaw = Math.atan2(P.x, P.z); this.pitch = .05; blend = 1 - sstep(10.4, 11, pt); } if (pt > 11) { this.set('build'); this.free(true); } break; }
      case 'build': {
        const near = (p, r) => Math.hypot(P.x - p.x, P.z - p.z) < r; if (!this.carry && near(PILE, 3.4)) { this.carry = true; this.plank.visible = true; this.sound.hammer(.12); this.emit({ carry: true }); if (!this.done) this.say('11:38', 13); }
        if (this.carry && near(DROP, 6)) { this.carry = false; this.plank.visible = false; this.done++; this.sound.hammer(.35); this.sound.fall(); this.emit({ carry: false, count: this.done }); if (this.done >= 2) this.ready = pt; }
        if (this.done >= 2 && pt > this.ready + 1.4 && !this.verse) this.cutTo('sign'); if (this.done >= 2 && pt > this.ready + 16) this.cutTo('sign'); break; }
      case 'sign': {
        if (pt < 5.4) { const y = groundY(OVEN.x, OVEN.z); cine = [new V(OVEN.x + 4.1 - pt * .12, y + 1.5, OVEN.z + 2.6), new V(OVEN.x - .4, y + 1.35 + sstep(1.4, 3, pt) * .8, OVEN.z - .5)]; this.fov = this.lens = this.baseFov * .8; if (pt > 1.5) this.once('boil', () => { this.sound.boom(); this.sound.splash(0, .3); }); W.oven.w = sstep(1.4, 2.6, pt); this.shake = .8 * sstep(1.3, 2, pt); U.uWet.value = Math.max(U.uWet.value, .5 * sstep(2, 5, pt)); }
        else { this.lens = 0; const u = (pt - 5.4) / 8; this.fov = this.lens = this.baseFov * .85; cine = [new V(lerp(33, 30, u), groundY(31, 13) + lerp(1.3, 1.9, u), lerp(13.6, 12.4, u)), new V(lerp(27, 13, u), lerp(2, 4.4, u), 5)]; this.shake = .12; if (Math.random() < dt * 1.1) this.sound.animal(['elephant', 'camel', 'cow', 'sheep', 'lion', 'horse'][Math.random() * 6 | 0], .9); }
        blend = 1; if (pt > 9) this.rainTo = .25; this.herdS += dt * 1.55; if (pt > 13.6) { this.set('board'); this.player.set(Math.max(P.x, 50), 0, clamp(P.z, 14, 30)); this.player.set(58, 0, 24); this.yaw = Math.PI / 2 - .25; this.pitch = 0; this.free(true); this.lookTo = LOOK.storm; this.rainTo = 1; this.bolt(-this.yaw, 1); this.herdS = Math.max(this.herdS, TOTAL + 14); lvl.value = -.6; this.hush(); this.gap = .3; this.say('54:11', 6); this.say('54:12', 7); this.flee(); } break; }
      case 'board': {
        W.springs.forEach((s, i) => { const go = pt > .8 + i * 1.15 ? 1 : 0; if (go && !s.w) { this.sound.splash(Math.random() - .5, .28); this.sound.fall(); } s.w = go ? Math.min(1, (s.w || .06) + dt * .9) : s.w; }); lvl.value = Math.min(.85, lvl.value + dt * .09); U.uAmp.value = lerp(.05, .12, sstep(-1, .8, lvl.value)); this.herdS += dt * 2.6;
        if (P.x < 8.6 && onRamp(P.x, P.z)) { this.free(false); this.cutTo('lift'); } break; }
      case 'lift': {
        const u = pt / 13, r = sstep(.5, 9.5, pt); lvl.value = lerp(.8, 15, r * r); U.uAmp.value = lerp(.2, 1.7, r); if (lvl.value > DRAFT + .9 && !afloat) { U.uArkP.value.w = 1; Object.assign(this.arkP, { y: DRAFT, sx: 0, sz: 0 }); this.crew.group.visible = true; this.sound.creak(.3); this.yard.stocks.visible = false; }
        const cx = lerp(40, 31, u), cz = lerp(-34, -42, u); cine = [new V(cx, Math.max(lvl.value + 2.6, 4) + lerp(1, 5, u), cz), new V(0, this.ark.position.y + 6.5, 2)]; blend = 1; this.shake = .3; if (Math.random() < dt * .9) this.sound.creak(.22); if (pt > 6) U.uMud.value = 1 - .6 * sstep(6, 13, pt); if (pt > 12.4) this.fadeTo = 1; if (pt > 13.1) { this.fadeTo = 0; this.voyage(); } break; }
      case 'voyage': if (P.z < -20 && !this.queue.length && (!this.verse || this.verse.left < 2)) { this.free(false); this.v0 = P.clone(); this.hush(); this.set('son'); this.say('11:43', 16); } break;
      case 'son': { // only the mountain and the wave: the verse says the rest
        this.v0 ||= P.clone(); const s = sstep(.5, 3.5, pt); this.lookTo.f; U.uFog.value = lerp(a.f, .0032, s); const cr = clamp((pt - 5.2) / 7.4); U.uSurge.value.set(lerp(-330, -150, cr), 40 * sstep(0, .30, cr) * (1 - sstep(.72, 1, cr)), 34); lvl.value = lerp(80, 92, sstep(7.4, 11, pt)); this.flash = Math.max(this.flash, pt > 4.4 && pt < 4.5 ? 1.1 : 0); if (pt > 4.4) this.once('b', () => this.bolt(.12, 1)); if (pt > 7) this.once('roar', () => { this.sound.boom(); this.sound.burst({ f0: 260, f1: 1600, dur: 5, vol: .7, q: .35, attack: 3 }); });
        const e = this.deckPoint(lerp(this.v0.x, 3.4, s), lerp(this.v0.z, -23, s), lerp(EYE, 4.3, s)), t = new V(PEAK.x, lerp(98, 101, s), PEAK.z); this.fov = this.lens = this.baseFov * lerp(1, .52, s); cine = [e, t]; blend = s; this.shake = .5 * sstep(6, 9, pt); if (pt > 17.6) { this.v0 = null; this.set('calm'); this.say('11:44', 17); } break; }
      case 'calm': {
        this.lookTo = LOOK.clear; const u = sstep(0, 9, pt); if (pt > 1.2) this.rainTo = 0; if (pt < .1) { this.look = structuredClone(LOOK.sea); this.onDeck = false; U.uSurge.value.y = 0; lvl.value = 80; } U.uAmp.value = lerp(6, .55, u); const g = 1.0 + pt * .022, R = lerp(56, 74, u); const x = R * Math.cos(g), z = R * Math.sin(g) + 6, sy = seaY(x, z); cine = [new V(x, Math.max(sy + 2.2, lvl.value + lerp(7, 9, u)), z), new V(0, this.ark.position.y + 8, 0)]; blend = 1; if (pt > 13.2) this.fadeTo = 1; if (pt > 13.9) { this.fadeTo = 0; const v = this.verse, q = this.queue; this.judiShot(); this.verse = v; this.queue = q; } break; }
      case 'judi': { const u = pt / 12; lvl.value = lerp(-7, -92, Math.pow(sstep(0, 13, pt), 1.3)); const g = lerp(1.35, .62, sstep(0, 12, pt)), R = lerp(98, 72, u); cine = [new V(R * Math.cos(g), lerp(30, 17, u), R * Math.sin(g)), new V(0, 6, 0)]; blend = 1; if (pt > 11.7) this.fadeTo = 1; if (pt > 12.4) { this.fadeTo = 0; this.hush(); lvl.value = -92; this.landing(); } break; }
      case 'land': lvl.value = Math.max(-120, lvl.value - dt); if (Math.random() < dt * .16) this.sound.animal(['sheep', 'cow', 'camel', 'horse'][Math.random() * 4 | 0], .5); if (P.x > 42) { this.free(false); this.set('rest'); this.say('11:48', 14); this.v0 = P.clone(); this.v1 = this.cam.position.clone(); } break;
      case 'rest': { const s = sstep(0, 6, pt), e = this.v1 || new V(44, 3, 6); cine = [new V(lerp(e.x, 58, s), lerp(e.y, 11, s), lerp(e.z, 30, s)), new V(lerp(60, 6, s), lerp(-2, 5, s), lerp(-60, -4, s))]; blend = sstep(0, 1.2, pt); if (pt > 14.5) this.once('end', () => this.emit({ phase: 'end' })); break; }
    }

    // player
    const m = c.enabled ? c.move() : { x: 0, y: 0, run: false }; this.yaw -= c.enabled ? c.dx : 0; this.pitch = clamp(this.pitch - (c.enabled ? c.dy : 0), -1.25, 1.35); c.dx = c.dy = 0;
    const depth = this.onDeck ? 0 : clamp(lvl.value - this.yAt(P.x, P.z), 0, 1.2), sp = (m.run ? 7.4 : 4.3) * (this.phase === 'board' ? 1.2 : 1) * (this.carry ? .86 : 1) * (1 - .42 * depth) * (this.onDeck ? .72 : 1), sn = Math.sin(this.yaw), cs = Math.cos(this.yaw), e = 1 - Math.exp(-dt * 9);
    this.vel.x += ((m.x * cs - m.y * sn) * sp - this.vel.x) * e; this.vel.z += ((-m.x * sn - m.y * cs) * sp - this.vel.z) * e; let nx = P.x + this.vel.x * dt, nz = P.z + this.vel.z * dt;
    if (this.onDeck) { nz = clamp(nz, -27.5, 27); const w = Math.max(.3, beam(nz) - .75); nx = clamp(nx, -w, w); const H = HOUSE, r = .45; if (Math.abs(nx) < H.x + r && nz > H.z0 - r && nz < H.z1 + r) { if (Math.abs(P.x) >= H.x + r - .01) nx = Math.sign(P.x) * (H.x + r); else nz = P.z < H.z0 ? H.z0 - r : H.z1 + r; } }
    else { const wasRamp = onRamp(P.x, P.z); if (wasRamp && P.x < RAMP.x1 - 2.5) { nz = clamp(nz, RAMP.z - RAMP.w + .35, RAMP.z + RAMP.w - .35); nx = Math.max(nx, RAMP.x0 + .5); } else { const wall = Math.abs(nz) < 33 ? beam(clamp(nz, -31.9, 31.9)) + 2.6 : 0; if (nx < wall && !(onRamp(nx, nz) && P.x > RAMP.x1 - 3)) nx = Math.max(P.x > wall ? wall : P.x, nx); if (onRamp(nx, nz) && !wasRamp && nx < RAMP.x1 - 2.5) { nz = P.z; if (onRamp(nx, nz)) nx = P.x; } } const R = Math.hypot(nx - 45, nz - 8); if (R > 62) { nx = 45 + (nx - 45) * 62 / R; nz = 8 + (nz - 8) * 62 / R; } }
    P.x = nx; P.z = nz; const v = Math.hypot(this.vel.x, this.vel.z), pb = this.bob; if (v > .4 && c.enabled) { this.bob += dt * v * (m.run ? 1.55 : 2.0); if (Math.floor(pb / Math.PI) !== Math.floor(this.bob / Math.PI)) { if (this.onDeck || onRamp(P.x, P.z)) this.sound.burst({ buf: 'brown', type: 'lowpass', f0: 420, f1: 110, dur: .12, vol: .55 }); this.sound.step(depth > .03 || U.uWet.value > .6, m.run); if (depth > .12) this.sound.splash(0, .10); } this.once('moved', () => this.emit({ moved: true })); } this.bv = lerp(this.bv || 0, v > .4 && c.enabled ? 1 : 0, Math.min(1, dt * 6));
    const amp = calm ? 0 : this.bv, bx = Math.cos(this.bob) * .025 * amp, by = Math.abs(Math.sin(this.bob)) * .05 * amp, cp = Math.cos(this.pitch); let eye, dir = new V(-sn * cp, Math.sin(this.pitch), -cs * cp), up = new V(0, 1, 0);
    if (this.onDeck) { eye = this.deckPoint(P.x + bx, P.z, EYE + by); const q = new THREE.Quaternion().slerp(this.ark.quaternion, calm ? .2 : .72); dir.applyQuaternion(q); up.applyQuaternion(q); }
    else { const gy = this.yAt(P.x, P.z); P.y = lerp(P.y || gy, gy, 1 - Math.exp(-dt * 12)); eye = new V(P.x + bx, P.y + EYE + by, P.z); }
    if (cine) { eye.lerp(cine[0], blend); dir.lerp(cine[1].clone().sub(cine[0]).normalize(), blend).normalize(); up.lerp(new V(0, 1, 0), this.phase === 'son' ? 0 : blend).normalize(); if (!this.onDeck) { const g = groundY(eye.x, eye.z) + .5; if (eye.y < g) eye.y = g; } }
    if (this.shake > .01 && !calm) { const s = this.shake * .05, t = this.t; eye.x += s * Math.sin(t * 31) * Math.sin(t * 5.3); eye.y += s * Math.sin(t * 37 + 1) * Math.sin(t * 6.1); }
    this.cam.position.copy(eye); this.cam.up.copy(up); this.cam.lookAt(eye.clone().add(dir)); const want = this.lens || this.baseFov + (v > 6 ? 4 : 0); this.fov += (want - this.fov) * Math.min(1, dt * 2.4); this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld(); if (this.plank.visible) this.plank.position.y = -.24 + by * .5;

    // the living
    if (this.few.group.visible) this.few.update(dt, (x, z) => this.yAt(x, z)); if (this.chiefs.group.visible) this.chiefs.update(dt, groundY); if (this.crew.group.visible) this.crew.update(dt, (x, z) => deckY(z) + .05);
    if (this.phase === 'board') this.few.list.forEach((p) => { if (p.tx > 20 && Math.hypot(p.x - p.tx, p.z - p.tz) < .8) { p.tx = 7; p.tz = RAMP.z + (p.r - .5) * 1.8; } if (p.x < 7.6) p.show = false; });
    const hv = this.herdMode; this.animals.group.visible = hv === 'walk' || hv === 'graze'; if (this.animals.group.visible) this.animals.update(dt, (q, d) => {
      if (hv === 'walk') { const s = this.herdS - q.s0; along(s, this.tmp); const on = s > RAMP_AT; const w = on ? .72 : 1.15; q.x = this.tmp.x; q.z = this.tmp.z + q.side * w * (q.name === 'elephant' ? .95 : .8); q.y = this.yAt(q.x, q.z); q.tilt = on && s < TOTAL - 3 ? .25 : 0; q.show = s < TOTAL - 2.4; }
      else { const dx = q.gx - q.x, dz = q.gz - q.z, l = Math.hypot(dx, dz); if (l > .4) { q.x += dx / l * d * 1.25; q.z += dz / l * d * 1.25; } q.y = this.yAt(q.x, q.z); q.show = true; } });
    const sky = hv === 'walk' || hv === 'graze' || this.phase === 'calm'; this.birds.m.visible = sky; if (sky) this.birds.update(this.t, { x: 0, y: this.ark.position.y, z: 0 }, this.phase === 'board' ? .6 : 1);

    // the small white glow
    { const l = U.uLight.value; if (this.onDeck || this.phase === 'son') { const p = this.deckPoint(0, -5.0, 1.45); l.x = p.x; l.y = p.y; l.z = p.z; this.lit = 1; } else if (this.phase === 'board' && pt > 2) { l.x = Math.max(12, l.x - dt * .8); l.z = lerp(l.z, 11.4, dt * .5); l.y = groundY(l.x, l.z) + 1.4; } else if (this.phase === 'calm' || this.phase === 'menu' || this.phase === 'lift') this.lit = 0; const nearF = sstep(2.2, 4.5, Math.hypot(eye.x - l.x, eye.z - l.z)); l.w += ((SHOW_LIGHT ? this.lit * .85 : 0) * nearF - l.w) * Math.min(1, dt * 1.4); this.light.userData.apply(this.cam); }

    const dx = dir.x * 22, dz = dir.z * 22, tx = 84 / this.q.shadow, wide = cine && blend > .5 && !(this.phase === 'sign' && pt < 5.4) && this.phase !== 'son', cx = wide ? 6 : eye.x + dx, cz = wide ? 0 : eye.z + dz, fx = Math.round(cx / tx) * tx, fz = Math.round(cz / tx) * tx; this.sun.target.position.set(fx, afloat ? this.ark.position.y + 6 : groundY(fx, fz), fz); this.sun.position.copy(this.sun.target.position).addScaledVector(U.uSunDir.value, 160);
    const F = U.uFlash.value; this.sun.color.setRGB(1, a.sun[1] * .75 + .28, a.sun[2] * .8 + .2); if (a.s > .7) this.sun.color.setRGB(.8, .9, 1); this.sun.intensity = a.key + F * 1.2; this.hemi.intensity = a.amb + F * 5; this.hemi.color.setRGB(...a.zen.map((v, i) => v * 1.3 + a.hor[i] * .45)); this.hemi.groundColor.setRGB(...a.hor.map((v) => v * .42));
    this.mix(dt, eye); this.report(P);
  }
  cutTo(what) { if (this.pending) return; this.pending = true; this.cut(() => { this.pending = false; this[what](); }); }
  flee() { this.few.list.forEach((p) => { p.work = false; p.sp = 5.2 + p.r; if (p.x < 21) { p.tx = 23; p.tz = RAMP.z + (p.r - .5) * 3; } else { p.tx = 22.4; p.tz = RAMP.z + (p.r - .5) * 2; } }); this.chiefs.list.forEach((p) => { p.sp = 5 + p.r; p.tx = 118; p.tz = -46 + p.r2 * 30; }); }
  deckPoint(x, z, h) { return new V(x, deckY(z) + .05 + h, z).applyMatrix4(this.ark.matrixWorld); }
  mix(dt, e) {
    const p = this.phase, pt = this.pt, storm = U.uStorm.value, rain = U.uRain.value, big = sstep(.6, 6, U.uAmp.value), S = this.sound, afloat = U.uArkP.value.w > .5, quiet = p === 'menu' ? .6 : 1;
    if ((p === 'build' || p === 'intro') && (this.ham = (this.ham || 0) - dt) < 0) { this.ham = .2 + Math.random() * .42; const d = clamp(1.25 - Math.hypot(e.x - 9, e.z) / 95, .12, 1); S.hammer(.26 * d * d, clamp(-e.z / 60 + (Math.random() - .5) * .7, -1, 1)); }
    if (afloat && big > .2 && Math.random() < dt * .55 * quiet) S.creak(this.onDeck ? .26 : .12); if (big > .4 && Math.random() < dt * 1.1) S.splash(undefined, .10 + .12 * big);
    if (this.onDeck && p === 'voyage' && Math.random() < dt * .09) S.animal(['elephant', 'cow', 'sheep', 'horse', 'lion'][Math.random() * 5 | 0], .35);
    if ((this.at = (this.at || 0) + 1) % 12) return; const chief = p === 'build' ? clamp(1 - Math.hypot(e.x - 41, e.z - 5) / 26) : 0, flood = p === 'board' ? sstep(-1, .8, U.uLevel.value) : p === 'lift' ? 1 : 0;
    S.set({ wind: (.10 + .16 * storm + .08 * big) * quiet, windHi: .012 + .05 * storm, surf: (.55 * big + .1 * (afloat ? 1 : 0)) * quiet, surfHi: .06 * big, wallL: .13 * big * quiet, wallR: .13 * big * quiet, rainLo: .10 * rain * quiet, rainHi: .055 * rain * quiet, torrent: (.9 * flood + (p === 'sign' ? .5 * this.weather.userData.oven.w : 0) + (p === 'judi' ? .5 : 0)), rumble: .10 + .5 * big + .3 * storm + this.shake * .4, murmur: chief * .55, crowdHi: chief * .05, wet: .06 + .08 * storm });
  }
  report(P) { const f = { build: () => this.carry ? 1 - (Math.hypot(P.x - DROP.x, P.z - DROP.z) - 6) / 48 : 1 - (Math.hypot(P.x - PILE.x, P.z - PILE.z) - 3.4) / 38, board: () => (60 - P.x) / 51, voyage: () => (25 - P.z) / 45, land: () => (P.x - 7) / 35 }[this.phase]; if (!f) return; const p = Math.round(clamp(f()) * 100); if (p !== this.lastP) { this.lastP = p; this.emit({ progress: p }); } }
  render() {
    const f = 1 - this.fade; this.r.toneMappingExposure = 1.02 * f * f; if (this.fade >= 1) { this.r.toneMappingExposure = 0; }
    if (!this.composer) { this.r.render(this.scene, this.cam); return; }
    const s = U.uSunDir.value.clone().multiplyScalar(1000).add(this.cam.position).project(this.cam), g = this.grade.uniforms; const fwd = this.cam.getWorldDirection(new V()).dot(U.uSunDir.value);
    g.uSun.value.set(s.x * .5 + .5, s.y * .5 + .5, sstep(.45, .9, fwd)); g.uT.value = this.t % 10; g.uHurt.value = this.hurt || 0; g.uAsp.value = this.cam.aspect; this.composer.render();
  }
}
