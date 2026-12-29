import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { U, L, SEA, groundY, sstep, clamp, lerp, HALF } from './common.js';
import { makeNoiseTexture } from './textures.js';
import { makeSky } from './sky.js';
import { makeWater } from './water.js';
import { makeTerrain } from './terrain.js';
import { makeProps } from './props.js';
import { makeParticles } from './particles.js';
import { Crowd, Army, Helper, Pharaoh, Beads } from './people.js';
import { makeLight } from './light.js';
import { asset } from './assets.js';
import { Sound } from './audio.js';
import { Controls } from './controls.js';
import { QUALITY, SHOW_LIGHT } from './config.js';

const START_Z = 118, EYE = 1.68, V = THREE.Vector3;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
// Light keyframes: s = storm, f = fog density, el = sun height
const LOOK = {
  dawn:  { el: .13, hor: [.86, .50, .30], zen: [.10, .20, .38], sun: [1.0, .48, .20], f: .0042, s: .12, key: 3.0, amb: 1.05 },
  tense: { el: .15, hor: [.66, .43, .32], zen: [.08, .15, .27], sun: [1.0, .47, .20], f: .0052, s: .75, key: 2.5, amb: .95 },
  path:  { el: .25, hor: [.56, .40, .29], zen: [.06, .18, .35], sun: [1.0, .56, .28], f: .0029, s: .2, key: 3.0, amb: .95 },
  safe:  { el: .42, hor: [.60, .54, .46], zen: [.07, .25, .52], sun: [1.0, .74, .48], f: .0026, s: 0,   key: 3.8, amb: 1.5 },
};

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uSun: { value: new THREE.Vector3(.5, .5, 0) }, uT: { value: 0 }, uAsp: { value: 1 }, uHurt: { value: 0 }, uWarm: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec3 uSun; uniform float uT,uAsp,uHurt,uWarm; varying vec2 vUv;
  float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
  void main(){ vec3 c=max(texture2D(tDiffuse,vUv).rgb,0.);
    if(uHurt>.01){ float o=uHurt*.011; vec2 sw=vec2(sin(uT*2.1),cos(uT*1.7))*o; vec3 b=vec3(0.); for(int i=0;i<8;i++){ float a=float(i)*.785; b+=texture2D(tDiffuse,vUv+sw*(i<4?1.:-1.)+vec2(cos(a),sin(a))*o*.8).rgb; } c=mix(c,max(b/8.,0.),min(1.,uHurt*1.2)); c=mix(c,vec3(dot(c,vec3(.3,.6,.1))),uHurt*.45); }
    #ifdef RAYS
    if(uSun.z>.01){ vec2 dl=(uSun.xy-vUv)/22.; vec2 p=vUv+dl*h(vUv+fract(uT)); vec3 a=vec3(0.); float w=1.; for(int i=0;i<20;i++){ vec3 s=texture2D(tDiffuse,clamp(p,0.,1.)).rgb; a+=min(max(s-.95,0.),vec3(2.))*w; w*=.94; p+=dl; } c+=a*.030*uSun.z; }
    #endif
    c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.14); c=pow(max(c,0.)/.18,vec3(1.13))*.18; { float l=dot(c,vec3(.2126,.7152,.0722)); c+=vec3(.0055,.0025,-.0005)*(1.-smoothstep(0.,.16,l))*uWarm; }
    vec2 q=(vUv-.5)*vec2(min(uAsp,1.4),1.); c*=1.-.55*smoothstep(.25,1.05,length(q));
    c*=1.+(h(vUv*913.+fract(uT*7.))-.5)*.05; gl_FragColor=vec4(c,1.); }`,
};

export class Game {
  constructor(canvas, emit) {
    this.emit = emit; this.canvas = canvas; this.sound = new Sound(); this.controls = new Controls(canvas);
    this.coarse = this.controls.touch; this.tier = this.coarse ? 'medium' : 'high';
    this.t = 0; this.phase = 'menu'; this.pt = 0; this.look = { ...structuredClone(LOOK.path) }; this.lookTo = LOOK.path;
    this.player = new V(0, 0, START_Z); this.yaw = 0; this.pitch = 0; this.vel = new V(); this.bob = 0; this.shake = 0; this.fade = 1; this.fadeTo = 0; this.fov = 62;
    this.camP = new V(); this.camL = new V(0, 0, -1); this.verse = null; this.queue = []; this.paused = false; this.goalT = 0;
  }
  async init(progress) {
    const r = this.r = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    const info = r.getContext().getExtension('WEBGL_debug_renderer_info'), gpu = info ? r.getContext().getParameter(info.UNMASKED_RENDERER_WEBGL) : '';
    if (/swiftshader|llvmpipe|software/i.test(gpu)) this.tier = 'low';
    const q = this.q = QUALITY[this.tier];
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(this.fov, 1, 0.12, 2600);
    const wait = (p) => { progress(p); return new Promise((s) => setTimeout(s, 16)); };
    await wait(.08); U.uNoise.value = makeNoiseTexture(256);
    await wait(.25); this.scene.add(makeSky(), makeTerrain(q));
    await wait(.45); this.scene.add(makeWater(q)); this.uPx = { value: 800 }; this.parts = makeParticles(q, this.uPx); this.scene.add(this.parts);
    await wait(.58); this.crowd = new Crowd([await asset('man', q), await asset('woman', q), await asset('bearer', q)], q); this.army = new Army(await asset('chariot'), await asset('soldier', q), q); this.helper = new Helper(await asset('helper'), await asset('reach'), await asset('ownArm')); this.king = new Pharaoh({ car: await asset('royalChariot'), man: await asset('pharaoh'), wheel: await asset('wheel'), shield: await asset('shield'), spear: await asset('spear') }); this.beads = new Beads(); this.scene.add(this.king.group, this.beads.m); this.light = makeLight(); this.scene.add(this.helper.group, this.light); this.scene.add(this.crowd.group, this.army.group);
    await wait(.72); this.scene.add(makeProps({ rocks: await asset('rocks'), palms: await asset('palms'), block: await asset('block'), tuft: await asset('tuft'), egypt: await asset('egypt') }, q));
    const s = this.sun = new THREE.DirectionalLight(0xffffff, 3); s.castShadow = true; s.shadow.mapSize.set(q.shadow, q.shadow); const c = s.shadow.camera; c.left = c.bottom = -34; c.right = c.top = 34; c.near = 1; c.far = 240; s.shadow.bias = -.0006; s.shadow.normalBias = .05; s.shadow.radius = 3;
    this.hemi = new THREE.HemisphereLight(0x88aacc, 0x7a5a3a, 1.2); this.scene.add(s, s.target, this.hemi);
    this.makeComposer(); this.resize(); addEventListener('resize', () => this.resize()); addEventListener('keydown', (e) => { if (/^(KeyE|Space|Enter)$/.test(e.code)) this.grab(); });
    this.toMenu(); this.step(0.016); await wait(.86); this.render(); progress(1);
    this.last = performance.now(); this.slow = 0; this.frames = 0; this.auto = true;
    const loop = (n) => { requestAnimationFrame(loop); if (!this.auto) return; const raw = (n - this.last) / 1000, dt = Math.min(.05, raw); this.last = n; if (document.hidden) return; if (!this.paused) this.step(dt); this.render(); this.adapt(raw); };
    requestAnimationFrame(loop);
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

  // ---------- story ----------
  set(phase) { this.phase = phase; this.pt = 0; this.said = new Set(); this.emit({ phase }); }
  say(key, dur = 9) { this.queue.push([key, dur]); }
  once(id, f) { if (this.said.has(id)) return; this.said.add(id); f(); }
  toMenu() { this.crowd.reset(); this.crowd.setMode('menu'); U.uFront.value = L + 90; U.uClose.value = -1; this.clearFall(); this.lightTo = 0; U.uLight.value.w = 0; this.army.mesh.visible = false; this.parts.userData.army.uDust.value = 0; this.snapLook('path'); this.set('menu'); this.fadeTo = 0; }
  begin() {
    this.sound.start(); this.controls.enabled = false; this.controls.clear(); this.queue = []; this.verse = null; this.clearFall(); this.emit({ verse: null });
    this.cut(() => {
      this.clearFall(); this.lightTo = 0; U.uLight.value.set(this.lx(), 1, 1.2, 0);
      this.crowd.reset(); U.uFront.value = 0; U.uClose.value = -1; this.army.z = 330; this.army.mesh.visible = false; this.parts.userData.army.uDust.value = 0;
      this.player.set(0, 0, START_Z); this.yaw = 0; this.pitch = .02; this.vel.set(0, 0, 0); this.snapLook('dawn'); this.set('intro'); this.say('26:52', 9);
    });
  }
  lx() { return this.cam.aspect < 1 ? -2.2 : -7.5; } // keep the light inside a portrait frame
  shoreCam(u) { return [new V(lerp(2, 7, u), groundY(0, -L - 40) + lerp(2.3, 6.5, u), -L - lerp(38, 47, u)), new V(0, lerp(3, -2, u), -L + 60)]; }
  setFlash(v) { const r = Math.round(v * 25) / 25; if (r !== this.flash) { this.flash = r; this.emit({ flash: r }); } }
  clearFall() { this.light.userData.strike = 0; this.under = false; this.flash = 0; this.king.under = -1; this.king.group.visible = false; Object.assign(this.king.p, { go: 1, fear: 0, yaw: 0, rear: 0 }); this.army.run = 1; this.beads.stop(); this.emit({ flash: 0 }); this.roll = 0; this.lens = 0; this.hurt = 0; this.low = false; this.held = false; this.F = null; this.helper.group.visible = false; this.helper.p.lean = this.helper.p.reach = 0; this.sound.muffle(0); this.emit({ grab: false, hurt: 0 }); }
  grab() { if (this.phase === 'fall' && !this.held && this.pt > 6) { this.held = this.pt; this.sound.grab(); this.sound.breath(true, .13); this.emit({ grab: false }); } }
  cut(f) { this.fadeTo = 1; this.onBlack = () => { f(); this.fadeTo = 0; }; }
  skip() {
    if (this.phase === 'pursuit') this.pt = Math.max(this.pt, 11.4);
    if (this.phase === 'drown') this.pt = Math.max(this.pt, 17.2);
    if (this.phase === 'fall') { this.pt = Math.max(this.pt, 6.2); this.grab(); this.held = Math.min(this.held, this.pt - 3.2); }
    if (this.phase === 'intro') this.pt = Math.max(this.pt, 9.4); if (this.phase === 'miracle') { this.pt = Math.max(this.pt, 15.5); } }
  snapLook(n) { this.lookTo = LOOK[n]; this.look = structuredClone(LOOK[n]); }
  goto(phase) { // used by tests and for quick review of a scene
    U.uClose.value = -1;
    this.queue = []; this.verse = null; this.emit({ verse: null }); this.fade = this.fadeTo = 0; this.onBlack = null; const c = this.crowd;
    this.clearFall(); U.uLight.value.set(this.lx(), 1, 1.2, SHOW_LIGHT && phase !== 'journey' ? .8 : 0); this.lightTo = phase === 'journey' ? 0 : .8;
    if (phase === 'pursuit' || phase === 'flee' || phase === 'fall') { c.reset(); c.setMode('panic'); U.uFront.value = 0; this.player.set(0, 0, phase === 'fall' ? 44 : 78); this.yaw = 0; this.pitch = 0; this.set(phase); this.snapLook('tense'); this.army.mesh.visible = true; this.army.z = 205; this.controls.enabled = phase === 'flee'; }
    if (phase === 'journey') { c.reset(); this.player.set(0, 0, START_Z); this.set('journey'); this.controls.enabled = true; this.snapLook('dawn'); }
    if (phase === 'sea' || phase === 'miracle') { for (const p of c.list) { p.x = p.gx; p.z = p.gz; } c.mode = 'journey'; U.uFront.value = 0; this.player.set(0, 0, 11); this.set(phase); this.snapLook('tense'); this.army.mesh.visible = true; this.army.z = 150; }
    if (phase === 'crossing') { c.reset(); c.setMode('cross'); for (const p of c.list) { p.x = p.lx; p.z = -10 - p.seed3 * 240; p.wait = 0; } U.uFront.value = L + 90; this.player.set(0, 0, -60); this.snapLook('path'); this.set('crossing'); this.controls.enabled = true; }
    if (phase === 'drown') { U.uFront.value = L + 90; this.player.set(0, 0, -L - 14); this.crowd.setMode('saved'); this.snapLook('path'); this.army.mesh.visible = true; U.uLight.value.set(-4.5, 0, -L - 24, .95); this.set('drown'); }
    if (phase === 'salvation') { U.uFront.value = L + 90; this.player.set(0, 0, -L - 14); this.salvation(); }
  }
  salvation() {
    this.controls.enabled = false; this.controls.clear(); this.controls.unlock(); this.set('salvation');
    this.cut(() => { this.crowd.setMode('saved'); this.army.mesh.visible = true; this.army.z = -205; this.pt = 0; U.uLight.value.set(-4.5, 0, -L - 24, .95); this.lightTo = .95; this.lookTo = LOOK.safe; this.say('26:65', 7); });
  }

  step(dt) {
    this.t += dt; this.pt += dt; U.uTime.value = this.t; let pt = this.pt; const P = this.player, c = this.controls;
    // fades and verses
    const fs = dt * (this.fadeTo > this.fade ? 1.7 : .8); this.fade = Math.abs(this.fadeTo - this.fade) < fs ? this.fadeTo : this.fade + Math.sign(this.fadeTo - this.fade) * fs;
    if (this.fade >= 1 && this.onBlack) { const f = this.onBlack; this.onBlack = null; f(); pt = this.pt; } // a cut may start a new scene
    if (this.verse && (this.verse.left -= dt) <= 0) { this.verse = null; this.emit({ verse: null }); this.gap = 1; }
    if ((this.gap = (this.gap || 0) - dt) <= 0 && !this.verse && this.queue.length) { const [k, d] = this.queue.shift(); this.verse = { left: d }; this.emit({ verse: k }); }
    // light
    const k = 1 - Math.exp(-dt * .35), a = this.look, b = this.lookTo;
    for (const n in b) if (Array.isArray(b[n])) b[n].forEach((v, i) => { a[n][i] += (v - a[n][i]) * k; }); else a[n] += (b[n] - a[n]) * k;
    U.uSunDir.value.set(.13, a.el, -1).normalize(); U.uSunCol.value.setRGB(...a.sun); U.uHorizon.value.setRGB(...a.hor); U.uZenith.value.setRGB(...a.zen); U.uFog.value = a.f; U.uStorm.value = a.s;

    if (this.under) { U.uHorizon.value.setRGB(.008, .075, .092); U.uZenith.value.setRGB(.03, .20, .22); U.uSunCol.value.setRGB(.05, .24, .22); U.uFog.value = .062; U.uStorm.value = 0; }
    let cine = null, blend = 0; const army = this.army, dust = this.parts.userData.army;
    switch (this.phase) {
      case 'menu': { const z = -52 - 14 * Math.sin(this.t * .045); cine = [new V(-4.2 + Math.sin(this.t * .07), groundY(0, z) + 2.3, z), new V(1.5, groundY(0, z) + 7.4, z - 40)]; blend = 1; break; }
      case 'intro': {
        if (pt < 4.6) { const u = pt / 4.6; cine = [new V(lerp(44, 34, u), 15 + u * 2, lerp(190, 180, u)), new V(-30, 15, 330)]; blend = 1; if (pt > 3.9) this.fadeTo = 1; }
        else { this.fadeTo = 0; const u = sstep(4.6, 11, pt); cine = [new V(lerp(-17, 0, u), lerp(15, groundY(0, START_Z) + EYE, u), lerp(156, START_Z, u)), new V(lerp(6, 0, u), lerp(2, groundY(0, START_Z) + EYE + .3, u), lerp(40, START_Z - 40, u))]; blend = 1 - sstep(10.6, 11.4, pt); }
        if (pt > 11.4) { this.set('journey'); c.enabled = true; } break;
      }
      case 'journey':
        if (P.z < 96) this.warn = Math.min(1, (this.warn || 0) + dt * .25);
        if (P.z < 80) { c.enabled = false; c.clear(); this.queue = []; this.set('pursuit'); this.lookTo = LOOK.tense; army.mesh.visible = true; army.z = 262; dust.uDust.value = .8; this.say('26:60', 8); this.warn = 0; } break;
      case 'pursuit': { // shot 1: the army at wheel height. shot 2: the people running at the lens
        blend = 1; this.lightTo = .8;
        if (pt < 5.8) { this.fov = this.lens = this.baseFov * lerp(.36, .62, pt / 5.8); army.z = 262 - pt * 12.4; const z = 179 - pt * .5, y = Math.max(groundY(1, z), groundY(1, z + 8), groundY(1, z + 16)) + .95; cine = [new V(1 + pt * .15, y, z), new V(-.4, groundY(0, army.z + 6) + lerp(2.6, 2.1, pt / 5.8), army.z + 8)]; this.shake = .35 + .1 * pt; }
        else {
          this.once('panic', () => { this.crowd.setMode('panic'); army.z = 140; P.set(0, 0, 76); this.yaw = 0; this.pitch = 0; this.sound.cry(.07); });
          const u = (pt - 5.8) / 5.6, z = lerp(50, 33, u); cine = [new V(-1.2 + u * .8, groundY(0, z) + 1.25, z), new V(0, groundY(0, z + 30) + 2.2, z + 30)]; this.shake = .35; this.fov = this.lens = this.baseFov * .6; army.z = 140 - (pt - 5.8) * 4.5;
        }
        if (pt > 11.4) { this.shake = 0; this.lens = 0; this.fov = this.baseFov; this.set('flee'); c.enabled = true; army.z = 140; } break;
      }
      case 'flee': this.lightTo = .8; if (P.z < 46) { c.enabled = false; c.clear(); this.F = { x: P.x, z: P.z, yaw: this.yaw, pitch: this.pitch }; this.set('fall'); this.sound.burst({ buf: 'brown', type: 'lowpass', f0: 300, f1: 70, dur: .25, vol: 1.2, near: true }); } break;
      case 'fall': {
        const F = this.F ||= { x: P.x, z: P.z, yaw: 0, pitch: 0 }, h = this.helper, hp = h.p, g0 = groundY(F.x, F.z - 1.4), z1 = F.z - 1.4, hd = this.held ? pt - this.held : 0; blend = 1; this.low = true;
        this.once('extras', () => { let k = 0; for (const p of this.crowd.list) { if (k > 17) break; if (p.fast) continue; const s = k % 2 ? 1 : -1; p.x = F.x + s * (1.7 + (k % 5) * .75); p.z = F.z + 3 + k * 1.9; p.gx = p.x + s * 2; p.gz = 5 + (k % 7) * 3; p.there = 0; p.v = 5.5; k++; } });
        const drop = sstep(.05, .78, pt), up = sstep(.35, 2.5, hd);
        if (pt > .72) this.once('thud', () => { this.sound.fall(); this.kick = 1; this.sound.muffle(1); });
        if (pt > 1.6) this.once('b1', () => this.sound.breath(false, .16)); if (pt > 3) this.once('b2', () => this.sound.breath(true, .13)); if (pt > 4.4) this.once('b3', () => this.sound.breath(false, .11));
        this.kick = (this.kick || 0) * Math.exp(-dt * 3.2);
        // the stranger: runs past, stops, turns back against the current, bends down
        h.group.visible = pt > 2.4; const t1 = sstep(2.4, 3.7, pt), t2 = sstep(3.9, 5.4, pt), tall = this.cam.aspect < 1, tx = F.x + (tall ? .1 : .32), tz = z1 - 1.62;
        if (!this.held || hd < 3.3) { hp.x = lerp(lerp(F.x + 1.5, F.x + 1.1, t1), tx, t2); hp.z = lerp(lerp(z1 + 1.5, z1 - 6.2, t1), tz, t2); hp.yaw = lerp(0, Math.PI + .12, sstep(3.5, 4.2, pt)); hp.go = pt < 3.6 || (pt > 4 && pt < 5.2) ? 1 : 0; hp.lean = .5 * sstep(5, 6, pt) * (1 - sstep(.5, 2.2, hd)); hp.reach = sstep(5, 6.1, pt) * (1 - sstep(2.3, 3.1, hd)); }
        else { const o = hd - 3.3; hp.yaw = lerp(Math.PI + .12, 0, sstep(0, .6, o)); hp.go = sstep(.3, .8, o); hp.z = tz - Math.max(0, o - .4) * 5.2; hp.reach = hp.lean = 0; }
        if (pt > 6.2 && !this.held) { this.once('ask', () => this.emit({ grab: true })); if (pt > 14) this.grab(); }
        const s0 = 1 - up, eyeY = lerp(lerp(groundY(F.x, F.z) + EYE, g0 + .36, drop), groundY(F.x, z1) + EYE, up) + Math.sin(pt * 1.9) * .012 * drop - Math.sin(Math.min(1, hd / .5) * Math.PI) * .03;
        const pos = new V(F.x, eyeY, lerp(F.z, z1, drop)), fy = lerp(F.yaw, 0, drop), fp = lerp(F.pitch, -.12, drop);
        const ahead = new V(-Math.sin(fy) * Math.cos(fp), Math.sin(fp) - Math.sin(Math.min(1, pt / .78) * Math.PI) * .75, -Math.cos(fy) * Math.cos(fp)).normalize();
        const man = new V(hp.x - .05, groundY(hp.x, hp.z) + lerp(tall ? 1.0 : 1.2, 1.5, up), hp.z).sub(pos).normalize(), away = sstep(3.5, 4.4, hd);
        ahead.lerp(man, sstep(3.4, 5.2, pt) * (1 - away)).normalize(); ahead.lerp(new V(0, 0, -1), away).normalize(); cine = [pos, pos.clone().add(ahead)];
        this.roll = (tall ? .5 : 1) * (.62 * drop - .30 * sstep(1.4, 4.8, pt)) * s0 + Math.sin(hd * 5) * .035 * up * s0; this.hurt = Math.max(drop * (1 - .55 * sstep(2, 5.6, pt)) * (1 - sstep(.2, 2.2, hd)), 0); this.emitHurt(this.hurt);
        this.shake = this.kick * 2.2 + .12; this.sound.muffle(pt < .72 ? 0 : 1 - .3 * sstep(3, 6, pt) - .7 * sstep(.2, 1.9, hd)); if (hd > 1.9) this.once('b4', () => this.sound.breath(false, .15));
        h.update(0); this.armU = this.held ? sstep(-.6, .1, hd) : .72 * sstep(6, 7, pt); this.armD = sstep(2.0, 2.9, hd);
        if (hd > 4.6) { P.set(F.x, 0, z1); this.yaw = 0; this.pitch = 0; const hz = hp.z; this.clearFall(); h.group.visible = true; hp.z = hz; hp.go = 1; hp.yaw = 0; this.shake = 0; this.set('rise'); c.enabled = true; } break;
      }
      case 'rise': { const hp = this.helper.p; if (hp.z > 17) { hp.z -= dt * (hp.z > P.z - 4.5 ? 6.2 : 4.2); } else { hp.go *= Math.exp(-dt * 4); hp.x += (2.6 - hp.x) * dt * .5; } if (P.z < 21) { this.set('sea'); this.say('26:61', 9); this.say('26:62', 9); } break; }
      case 'sea': { const quiet = this.said.has('hush'); this.lightTo = quiet ? 1.05 : .7; if (pt > 5) this.once('still', () => { for (const p of this.crowd.list) p.there = 1; }); if (pt > 10.2) this.once('hush', () => { this.lookTo = LOOK.dawn; }); }
        if (pt > 21.5 && !this.queue.length && !this.verse) { this.set('miracle'); c.enabled = false; c.clear(); this.m0 = P.clone(); } break;
      case 'miracle': {
        this.m0 ||= P.clone(); const l = U.uLight.value, S = 3.2; // S: length of the strike shot
        if (this.cam.aspect >= 1 && pt > S) l.x += (-11.5 - l.x) * dt * .8; // step clear of the verse
        this.light.userData.strike = pt < S ? clamp((pt - .5) / 1.7) : 1 - sstep(S, S + 1.6, pt);
        if (pt > 1.75) this.once('hit', () => { this.sound.burst({ buf: 'brown', type: 'lowpass', f0: 240, f1: 45, dur: .9, vol: 1.7 }); this.sound.splash(-.1, .3); this.beads.splash(l.x + .41, SEA + .25, l.z - .85); this.say('26:63', 12); this.gap = 1.6; });
        if (pt > 2.5) this.once('boom', () => { this.sound.boom(); this.lookTo = LOOK.path; });
        const f = clamp((pt - 2.6) / 12.6); U.uFront.value = Math.max(U.uFront.value, (L + 82) * (f * f * (1.7 - .7 * f)));
        const e = groundY(0, 9) + EYE, up = sstep(S, S + 4, pt) * (1 - sstep(11.5, 16, pt));
        if (pt < S) { const d = this.cam.aspect < 1 ? 6.2 : 4.9; cine = [new V(l.x + 1.9, groundY(l.x, 6) + 1.55, l.z + d - pt * .12), new V(l.x + .55, .95, l.z - 1.5)]; this.lens = this.baseFov * .72; this.fov = this.lens; blend = 1; }
        else { if (this.lens) { this.lens = 0; this.fov = this.baseFov; } cine = [new V(0, e + up * 7.5, 9 + up * 10), new V(0, lerp(e + .4, 3.5, up), -40)]; blend = 1 - sstep(15.6, 16.6, pt); }
        this.shake = sstep(2.4, 4, pt) * (1 - sstep(9, 14.5, pt));
        if (pt > 3 && Math.random() < dt * 5) this.sound.splash(undefined, .16);
        if (pt > 5) this.once('mv', () => { P.set(0, 0, 9); this.yaw = 0; this.pitch = .03; });
        if (pt > 2 && Math.random() < dt * 5) this.sound.splash(undefined, .16);
        if (pt > 16.6) { P.set(0, 0, 9); U.uFront.value = L + 90; this.m0 = null; this.shake = 0; this.set('crossing'); c.enabled = true; this.crowd.setMode('cross'); this.helper.group.visible = false; } break;
      }
      case 'crossing':
        this.lightTo = .95; { const l = U.uLight.value, v = pt < 1 ? 0 : l.z > P.z - 17 ? 11 : 5; l.z = Math.max(-L - 24, l.z - dt * v, Math.min(l.z, P.z - 30)); } U.uLight.value.x *= Math.exp(-dt * .4);
        if (P.z < -34) this.once('v1', () => this.say('20:77', 13));
        if (P.z < -190) this.once('v2', () => this.say('26:64', 8));
        if (P.z < -L - 9) this.salvation(); break;
      case 'salvation': { // the people are safe; the road is still open behind them
        if (this.onBlack) break; const u = sstep(0, 9, pt); cine = this.shoreCam(u * .5); blend = 1; U.uClose.value = -1; army.z = -150; if (pt > 8.4) this.fadeTo = 1; if (pt > 9.1) { this.set('drown'); this.fadeTo = 0; this.fade = Math.min(this.fade, .9); } break;
      }
      case 'drown': {
        blend = 1; const K = this.king, k = K.p; K.group.visible = true; army.mesh.visible = true; this.once('go', () => { this.say('20:78', 10); this.lookTo = LOOK.path; k.z = -128; k.yaw = 0; k.fear = k.rear = 0; });
        const T1 = 5.6, T2 = 10.6, T3 = 16.8; // ride | the sea folds | under water
        const go = 1 - sstep(T1 - .6, T1 + 1.2, pt); k.go = go; army.run = Math.max(.02, go); k.z -= dt * 8.4 * go; army.z = k.z + 8;
        if (pt < T2) {
          k.rear = sstep(T1, T1 + 1, pt) * (.7 + .5 * Math.sin(pt * 6)); k.yaw = Math.PI * .8 * sstep(T1 + .7, T1 + 1.7, pt) * (1 - sstep(T1 + 2.9, T1 + 3.6, pt)); k.fear = sstep(T1 + 3, T1 + 4, pt);
          const dK = -k.z, c1 = clamp((pt - 4.2) / (T2 - 4.2)); if (pt > 4.2) U.uClose.value = lerp(20, dK + 64, Math.pow(c1, 1.15));
          const by = groundY(0, k.z - 10), v = sstep(T1 - .4, T1 + 1.4, pt); this.fov = this.lens = this.baseFov * lerp(.62, .92, v);
          const tl = this.cam.aspect < 1 ? 1.35 : 1; cine = [new V(lerp(-4.7, -3.3, v) * (tl > 1 ? .9 : 1), by + lerp(1.75, 2.7, v), k.z - lerp(5.4, 5.8, v) * tl), new V(lerp(-.5, -.3, v), groundY(0, k.z) + lerp(1.75, 2.7, v), k.z + lerp(1.5, 4, v))];
          if (pt > 4.2) this.once('boom', () => { this.sound.boom(); }); if (pt > T1) this.once('neigh', () => { this.sound.neigh(.12); setTimeout(() => this.sound.neigh(.09), 500); }); if (pt > T1 + 3.2) this.once('roar', () => { this.sound.burst({ f0: 380, f1: 2400, dur: 2.2, vol: 1.1, q: .35, attack: 1.5 }); });
          this.shake = .3 + 1.3 * sstep(4.2, T2, pt); if (pt > 4.6 && Math.random() < dt * 8) this.sound.splash(undefined, .22); this.setFlash(sstep(T2 - 1.05, T2 - .5, pt));
        } else if (pt < T3) {
          this.once('under', () => { this.under = true; U.uClose.value = L + 70; K.at = { x: 9, y: -7.2, z: -176 }; army.mesh.visible = false; this.beads.bubbles(K.at); this.emitHurt(.7); this.sound.muffle(.94); this.sound.fall(); this.lens = 0; this.fov = this.baseFov; });
          const u = pt - T2; K.under = u; this.shake = 0; this.setFlash(1 - sstep(0, 1.3, u)); cine = [new V(K.at.x + Math.sin(u * .5) * .12, K.at.y - .1 - u * .05, K.at.z + .6), new V(K.at.x + .25, K.at.y + .55 - u * .07, K.at.z - 4)];
          if (Math.random() < dt * 5) this.sound.bubble(); if (u > T3 - T2 - .8) this.fadeTo = 1;
        } else {
          this.under = false; this.beads.stop(); this.emitHurt(0); this.setFlash(0); K.group.visible = false; K.under = -1; army.mesh.visible = false; army.run = 1; this.sound.muffle(0); this.lens = 0; this.fov = this.baseFov; this.queue = []; if (this.verse) { this.verse = null; this.emit({ verse: null }); }
          U.uClose.value = 210; this.fade = 1; this.fadeTo = 0; this.snapLook('safe'); this.set('after'); this.say('26:66', 7);
        } break;
      }
      case 'after': { // the last of the fold runs out, and the sea is one again
        const u = sstep(0, 11, pt); cine = this.shoreCam(.5 + u * .5); blend = 1; U.uClose.value = lerp(210, L + 66, clamp(pt / 6.5)); this.shake = .35 * (1 - sstep(3, 7, pt)); if (pt < 5 && Math.random() < dt * 3) this.sound.splash(undefined, .12);
        if (pt > 11) this.once('end', () => this.emit({ phase: 'end' })); break;
      }
    }
    // pursuers stay distant: the pressure is felt, never fought
    if (army.mesh.visible) {
      if (this.phase === 'journey') army.z = Math.max(205, army.z - dt * 6); else if (this.phase === 'flee' || this.phase === 'fall' || this.phase === 'rise') army.z = Math.max(118, army.z - dt * 3); else if (this.phase === 'sea' || this.phase === 'miracle') army.z = Math.max(104, army.z - dt * 1.2); else if (this.phase === 'crossing') army.z = Math.max(-190, Math.min(army.z - dt * 2.6, 150), P.z + 125);
      dust.uArmy.value = army.z; const w = this.phase === 'drown' ? .25 : this.phase === 'after' ? 0 : 1; dust.uDust.value += (w - dust.uDust.value) * dt * .5;
    }

    // player
    if (c.enabled) {
      this.yaw -= c.dx; this.pitch = clamp(this.pitch - c.dy, -1.25, 1.35); const m = c.move(), sp = (m.run ? 7.6 : 4.4) * (this.phase === 'flee' || this.phase === 'rise' ? 1.22 : 1), s = Math.sin(this.yaw), o = Math.cos(this.yaw), e = 1 - Math.exp(-dt * 9);
      this.vel.x += ((m.x * o - m.y * s) * sp - this.vel.x) * e; this.vel.z += ((-m.x * s - m.y * o) * sp - this.vel.z) * e;
      P.x += this.vel.x * dt; P.z += this.vel.z * dt;
      if (this.phase in { journey: 1, flee: 1, rise: 1, sea: 1 }) { P.z = clamp(P.z, 10, 168); P.x = clamp(P.x, -46, 46); }
      else { P.z = clamp(P.z, -L - 40, 40); const inSea = sstep(8, -14, P.z) * sstep(-L - 8, -L + 14, P.z), lim = lerp(40, HALF - 4.4, inSea); P.x = clamp(P.x, -lim, lim); }
      const v = Math.hypot(this.vel.x, this.vel.z), pb = this.bob; if (v > .4) { this.bob += dt * v * (m.run ? 1.55 : 2.0); if (Math.floor(pb / Math.PI) !== Math.floor(this.bob / Math.PI)) this.sound.step(P.z < 0 && P.z > -L && Math.abs(P.x) > 7, m.run); }
      this.bv = lerp(this.bv || 0, v > .4 ? 1 : 0, Math.min(1, dt * 6)); if (v > .4) this.once('moved', () => this.emit({ moved: true }));
    } else { this.vel.multiplyScalar(Math.exp(-dt * 6)); this.bv = 0; }
    c.dx = c.dy = 0; P.y = lerp(P.y || groundY(P.x, P.z), groundY(P.x, P.z), 1 - Math.exp(-dt * 12)); if (cine) P.y = groundY(P.x, P.z);
    const amp = calm ? 0 : this.bv || 0, eye = new V(P.x + Math.cos(this.bob) * .025 * amp, P.y + EYE + Math.abs(Math.sin(this.bob)) * .05 * amp, P.z);
    const cp = Math.cos(this.pitch), dir = new V(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
    if (cine) { eye.lerp(cine[0], blend); const cd = cine[1].clone().sub(cine[0]).normalize(); dir.lerp(cd, blend).normalize(); }
    const g = groundY(eye.x, eye.z) + (this.low ? .24 : .5); if (eye.y < g) eye.y = g;
    if (this.shake > .01 && !calm) { const s = this.shake * .055, t = this.t; eye.x += s * Math.sin(t * 31) * Math.sin(t * 5.3); eye.y += s * Math.sin(t * 37 + 1) * Math.sin(t * 6.1); }
    this.cam.position.copy(eye); this.cam.lookAt(eye.clone().add(dir)); if (this.roll) this.cam.rotateZ(this.roll); const wantF = this.lens || this.baseFov + (this.phase === 'miracle' ? 6 : 0) + (Math.hypot(this.vel.x, this.vel.z) > 6 ? 4 : 0); this.fov += (wantF - this.fov) * Math.min(1, dt * 2); this.cam.fov = this.fov; this.cam.updateProjectionMatrix();

    { // the light: rests on the ground's contour, dims if approached so that it is never seen up close
      const l = U.uLight.value, near = this.phase === 'miracle' ? 1 : sstep(4, 7.5, Math.hypot(eye.x - l.x, eye.z - l.z)); l.w += ((SHOW_LIGHT ? (this.lightTo || 0) : 0) * near - l.w) * Math.min(1, dt * 1.1); l.y += (Math.max(groundY(l.x, l.z), -20) + 1 - l.y) * Math.min(1, dt * 4); this.light.userData.apply(this.cam); this.lightAt = { x: l.x, z: l.z, on: l.w, eye: this.phase in { salvation: 1, drown: 1, after: 1 } ? { x: 4, z: -L - 43 } : eye };
    }
    const block = c.enabled ? P : this.phase === 'fall' ? { x: this.cam.position.x, z: this.cam.position.z - .6 } : this.phase === 'pursuit' && pt > 5.8 ? eye : null;
    this.crowd.update(dt, this.t, block, this.lightAt, this.cam); if (this.phase in { pursuit: 1, flee: 1, fall: 1, rise: 1, sea: 1, crossing: 1, salvation: 1 }) { this.king.group.visible = army.mesh.visible && !(this.phase === 'pursuit' && pt > 5.8); this.king.p.z = army.z - 6; this.king.p.x = 0; } else if (this.phase !== 'drown') this.king.group.visible = false;
    army.update(dt, this.cam); this.king.update(dt); this.kick_(dt, eye); this.beads.update(dt); this.helper.update(dt);
    if (this.phase === 'fall' && this.armU > .01) { const h = this.helper.hand, r = new V(1, 0, 0).applyQuaternion(this.cam.quaternion), dn = new V(0, -1, 0).applyQuaternion(this.cam.quaternion), fw = this.cam.getWorldDirection(new V()), tgt = h.clone().lerp(eye.clone().addScaledVector(fw, .7).addScaledVector(dn, .16), this.held ? 0 : .35), dirA = tgt.clone().sub(eye.clone().addScaledVector(r, .16).addScaledVector(dn, .30)).normalize(); const el = tgt.clone().addScaledVector(dirA, -.40).addScaledVector(dn, (1 - this.armU) * .45 + this.armD * .7).addScaledVector(fw, -(1 - this.armU) * .15); this.helper.reachFrom(el, el.clone().add(dirA), this.armD < .98); } else this.helper.own.visible = false;
    // shadow camera follows, snapped to texels so shadows do not swim
    const tx = 68 / this.q.shadow, fx = Math.round((eye.x + dir.x * 20) / tx) * tx, fz = Math.round((eye.z + dir.z * 20) / tx) * tx; this.sun.target.position.set(fx, groundY(fx, fz), fz); this.sun.position.copy(this.sun.target.position).addScaledVector(U.uSunDir.value, 120);
    this.sun.color.setRGB(1, a.sun[1] * .75 + .28, a.sun[2] * .8 + .2); this.sun.intensity = a.key * 1.22 * (1 - .40 * a.s); this.hemi.intensity = a.amb; this.hemi.color.setRGB(...a.zen.map((v, i) => v * [1.15, .95, .78][i] + a.hor[i] * .40)); this.hemi.groundColor.setRGB(a.hor[0] * .56, a.hor[1] * .47, a.hor[2] * .40);
    if (this.under) { this.sun.color.setRGB(.95, 1, .72); this.sun.intensity = 3.4; this.hemi.color.setRGB(.22, .5, .48); this.hemi.groundColor.setRGB(.02, .10, .12); this.hemi.intensity = 2.2; }
    this.mix(eye); this.fx(dt); this.report(P);
  }
  // feet and wheels near the lens lift a little sand; the rate is capped, so a crowd costs no more than a few people
  kick_(dt, eye) {
    if (this.under) return; const puff = this.parts.userData.puff, near = (p, r) => Math.abs(p.x - eye.x) < r && Math.abs(p.z - eye.z) < r, dry = (z) => z > 3 || z < -L - 4; let left = this.q.puffs * dt * .55 + (this.kr || 0);
    const L0 = this.crowd.list, A = this.army; for (let i = 0; i < 40 && left >= 1; i++) {
      const p = L0[Math.random() * L0.length | 0]; if (p.v > .8 && dry(p.z) && near(p, 65) && Math.random() < p.v / 5) { puff(p.x + (Math.random() - .5) * .4, groundY(p.x, p.z), p.z + .2, .45 + p.v * .13); left--; }
      if (A.mesh.visible && A.run > .3 && left >= 1) { const c = Math.random() < .7 ? A.s : A.f, a = c[Math.random() * c.length | 0]; if (near(a, 110)) { const w = c === A.s; puff(a.x + (Math.random() - .5) * (w ? 1.6 : .4), groundY(a.x, a.z), a.z + (w ? .6 : .2), w ? 1.7 : .9); left--; } }
    }
    this.kr = Math.min(3, left);
  }
  emitHurt(v) { const r = Math.round(v * 20) / 20; if (r !== this.lh) { this.lh = r; this.emit({ hurt: r }); } }
  // moment-to-moment effects: hooves, wheels, cries, heartbeat
  fx(dt) {
    const p = this.phase, pt = this.pt, hush = p === 'sea' && this.said.has('hush'); let hoof = 0, panic = 0, heart = 0;
    if (p === 'journey') hoof = (this.warn || 0) * .35;
    else if (p === 'pursuit') { hoof = pt < 5.8 ? .35 + .65 * sstep(0, 4.5, pt) : .4; panic = pt < 5.8 ? 0 : 1; }
    else if (p === 'flee' || p === 'rise') { hoof = .42; panic = .8; heart = .28; } else if (p === 'fall') { hoof = .5; panic = .8; heart = this.held ? .5 : .8; }
    else if (p === 'sea') { hoof = hush ? .06 : .4; panic = hush ? 0 : .22; heart = hush ? .14 : .22; } else if (p === 'crossing') hoof = .07; else if (p === 'drown' && !this.under) { hoof = pt < 5.6 ? .85 : .4; heart = pt > 5.6 ? .2 : 0; } else if (p === 'drown') heart = 0;
    this.sound.tick(dt, { hoof, panic, heart }); this.lvl = { hoof, panic, hush };
  }
  mix(e) {
    if ((this.at = (this.at || 0) + 1) % 12) return; const f = U.uFront.value, land = Math.max(sstep(-20, 30, e.z), sstep(-L + 10, -L - 30, e.z)), nearSea = Math.max(1 - sstep(0, 95, e.z), .12), inP = this.phase === 'drown' ? .9 : f > 60 ? sstep(6, -40, e.z) * sstep(-L - 10, -L + 40, e.z) : 0, l = clamp(.5 - e.x / 24);
    const act = this.phase === 'miracle' || (this.phase === 'drown' && this.pt > 4.2 && !this.under) || this.phase === 'after' ? Math.min(1.2, this.shake) : 0, quiet = this.phase === 'menu' ? .5 : 1;
    this.sound.set({ wind: (.10 + .16 * land + .08 * U.uStorm.value) * quiet * (this.lvl?.hush ? .35 : 1), windHi: .012 + .02 * land, surf: .5 * nearSea * (1 - inP * .75), surfHi: .035 * nearSea * (1 - inP * .6), wallL: inP * (.05 + .14 * l) + act * .22, wallR: inP * (.05 + .14 * (1 - l)) + act * .22, rumble: .12 + inP * .4 + act * 1.3 + (this.army.mesh.visible && !inP ? .22 : 0), wet: .05 + inP * .4, murmur: (this.lvl?.panic || 0) * .62, crowdHi: (this.lvl?.panic || 0) * .10, wheels: (this.lvl?.hoof || 0) * 1.1 });
    if (inP > .5 && Math.random() < .09) this.sound.splash(undefined, .05);
  }
  report(P) {
    if (!(this.phase in { journey: 1, flee: 1, rise: 1, sea: 1, crossing: 1 })) return; const v = this.phase === 'crossing' ? clamp((9 - P.z) / (L + 18)) : clamp((START_Z - P.z) / (START_Z - 19)); const p = Math.round(v * 100); if (p !== this.lastP) { this.lastP = p; this.emit({ progress: p }); }
  }
  render() {
    const f = 1 - this.fade; this.r.toneMappingExposure = 1.02 * f * f; if (this.fade >= 1) { this.r.toneMappingExposure = 0; }
    if (!this.composer) { this.r.render(this.scene, this.cam); return; }
    const s = U.uSunDir.value.clone().multiplyScalar(1000).add(this.cam.position).project(this.cam), g = this.grade.uniforms; const fwd = this.cam.getWorldDirection(new V()).dot(U.uSunDir.value);
    g.uSun.value.set(s.x * .5 + .5, s.y * .5 + .5, sstep(.45, .9, fwd)); g.uT.value = this.t % 10; g.uHurt.value = this.hurt || 0; g.uAsp.value = this.cam.aspect; g.uWarm.value = this.under ? 0 : 1; this.composer.render();
  }
}
