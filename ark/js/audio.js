// Everything heard is synthesised from filtered noise: wind, surf, rushing walls, rumble, steps. No music, no voices.
export class Sound {
  constructor() { this.ctx = null; this.muted = false; this.stepSide = 1; }
  start() {
    if (this.ctx) { this.ctx.resume?.().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC(); c.resume?.().catch(() => {});
    this.master = c.createGain(); this.master.gain.value = 0.9;
    this.tone = c.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 20000; this.tone.Q.value = .4; this.close = c.createGain(); // close: body sounds that stay clear while the world is muffled
    const comp = c.createDynamicsCompressor(); this.master.connect(this.tone).connect(comp); this.close.connect(comp); this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : 1; comp.connect(this.out).connect(c.destination);
    this.lv = { hoof: 0, panic: 0, heart: 0 }; this.acc = { hoof: 0, panic: 0, heart: 0 };
    const n = c.sampleRate * 6; this.white = c.createBuffer(1, n, c.sampleRate); this.brown = c.createBuffer(1, n, c.sampleRate);
    const w = this.white.getChannelData(0), b = this.brown.getChannelData(0); let l = 0;
    for (let i = 0; i < n; i++) { w[i] = Math.random() * 2 - 1; l = (l + 0.02 * w[i]) / 1.02; b[i] = l * 3.5; }
    for (const d of [w, b]) for (let i = 0; i < 4000; i++) { const k = i / 4000; d[i] = d[i] * k + d[n - 4000 + i] * (1 - k); }
    const ir = c.createBuffer(2, c.sampleRate * 2.6, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3.2); }
    this.verb = c.createConvolver(); this.verb.buffer = ir; this.wet = c.createGain(); this.wet.gain.value = 0.05; this.verb.connect(this.wet).connect(this.master);
    this.wind = this.layer(this.white, 'bandpass', 420, 0.7, 0, [0.09, 220]);
    this.windHi = this.layer(this.white, 'bandpass', 1500, 2.5, 0.4, [0.13, 500]);
    this.surf = this.layer(this.brown, 'lowpass', 900, 0.4, 0, null, [0.11, 0.5]);
    this.surfHi = this.layer(this.white, 'highpass', 2600, 0.3, -0.2, null, [0.11, 0.8]);
    this.wallL = this.layer(this.white, 'bandpass', 760, 0.45, -0.85, [0.21, 160]);
    this.wallR = this.layer(this.white, 'bandpass', 640, 0.45, 0.85, [0.17, 140]);
    this.rainLo = this.layer(this.white, 'bandpass', 900, .35, -.3); this.rainHi = this.layer(this.white, 'highpass', 4200, .4, .3); this.torrent = this.layer(this.brown, 'bandpass', 420, .5, 0, [.31, 120]);
    this.murmur = this.layer(this.brown, 'bandpass', 620, 1.1, 0.1, [2.3, 190], [3.1, .6]); this.crowdHi = this.layer(this.white, 'bandpass', 1150, 3.2, -0.15, [3.7, 260], [4.3, .8]);
    this.wheels = this.layer(this.brown, 'bandpass', 210, .8, 0, [5.1, 60], [7.7, .7]);
    this.rumble = this.layer(this.brown, 'lowpass', 95, 0.8, 0, null, [0.07, 0.25]);
  }
  layer(buf, type, f, q, pan, fm, am) {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = buf; s.loop = true;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = c.createGain(); g.gain.value = 0; let out = fl;
    const lfo = (rate, depth, param) => { const o = c.createOscillator(), k = c.createGain(); o.frequency.value = rate; k.gain.value = depth; o.connect(k).connect(param); o.start(); };
    if (fm) lfo(fm[0], fm[1], fl.frequency);
    if (am) { const a = c.createGain(); a.gain.value = 1 - am[1] / 2; lfo(am[0], am[1] / 2, a.gain); fl.connect(a); out = a; }
    const p = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); if (p.pan) p.pan.value = pan;
    s.connect(fl); out.connect(g).connect(p); p.connect(this.master); p.connect(this.verb); s.start(0, Math.random() * 5); return g.gain;
  }
  set(m) { if (!this.ctx) return; const t = this.ctx.currentTime; for (const k in m) (k === 'wet' ? this.wet.gain : this[k])?.setTargetAtTime(m[k], t, 0.5); }
  burst({ buf = 'white', f0, f1, q = 0.8, dur, vol, pan = 0, type = 'bandpass', attack = 0.01, near = false }) {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(); s.buffer = this[buf];
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const p = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); if (p.pan) p.pan.value = pan;
    s.connect(f).connect(g).connect(p); if (near) p.connect(this.close); else { p.connect(this.master); p.connect(this.verb); } s.start(t, Math.random() * 4, dur + 0.1);
  }
  step(wet, run) {
    this.stepSide *= -1; const v = (run ? 0.3 : 0.19) * (0.8 + Math.random() * 0.4);
    this.burst({ f0: wet ? 900 : 1500, f1: wet ? 260 : 480, dur: wet ? 0.2 : 0.15, vol: v, pan: this.stepSide * 0.15, q: 0.7 });
    this.burst({ buf: 'brown', type: 'lowpass', f0: 170, f1: 60, dur: 0.12, vol: v * 1.5 });
  }
  splash(pan = Math.random() * 2 - 1, vol = 0.12) { this.burst({ f0: 2600, f1: 500, dur: 0.6 + Math.random() * 0.7, vol, pan, q: 0.5, attack: 0.05 }); }
  boom() { this.burst({ buf: 'brown', type: 'lowpass', f0: 210, f1: 34, dur: 5, vol: 1.6, attack: 0.15, q: 1 }); this.burst({ f0: 260, f1: 2300, dur: 6, vol: 0.4, attack: 2.2, q: 0.4 }); }
  // wordless human cry: a gliding voice source through two vowel formants, far back in the reverb
  cry(vol = .05) {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return; const c = this.ctx, t = c.currentTime, k = Math.random(), f = k < .4 ? 150 + Math.random() * 60 : k < .8 ? 270 + Math.random() * 110 : 400 + Math.random() * 120, d = .45 + Math.random() * .9;
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * .8, t); o.frequency.linearRampToValueAtTime(f * (1.25 + Math.random() * .3), t + d * .28); o.frequency.linearRampToValueAtTime(f * .72, t + d);
    const v = c.createOscillator(), vg = c.createGain(); v.frequency.value = 5.5 + Math.random() * 2.5; vg.gain.value = f * .035; v.connect(vg).connect(o.frequency);
    const g = c.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .07); g.gain.setValueAtTime(vol, t + d * .5); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    const open = Math.random() * 180; for (const [fr, q, a] of [[720 + open, 6, 1], [1180 + open, 8, .7], [2650, 9, .22]]) { const b = c.createBiquadFilter(), bg = c.createGain(); b.type = 'bandpass'; b.frequency.value = fr * (f > 260 ? 1.14 : 1); b.Q.value = q; bg.gain.value = a; o.connect(b).connect(bg).connect(g); }
    const p = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); if (p.pan) p.pan.value = Math.random() * 1.7 - .85; const dry = c.createGain(), wet = c.createGain(); dry.gain.value = .45; wet.gain.value = 1; g.connect(p); p.connect(dry).connect(this.master); p.connect(wet).connect(this.cryVerb ||= this.space()); o.start(t); v.start(t); o.stop(t + d + .05); v.stop(t + d + .05);
  }
  space() { const c = this.ctx, v = c.createConvolver(), g = c.createGain(); v.buffer = this.verb.buffer; g.gain.value = .55; v.connect(g).connect(this.master); return v; }
  neigh(vol = .06) {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return; const c = this.ctx, t = c.currentTime, d = 1.25, o = c.createOscillator(), v = c.createOscillator(), vg = c.createGain(), b = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : c.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(620, t); o.frequency.linearRampToValueAtTime(1050, t + .18); o.frequency.exponentialRampToValueAtTime(330, t + d); v.frequency.setValueAtTime(17, t); v.frequency.linearRampToValueAtTime(9, t + d); vg.gain.value = 110; v.connect(vg).connect(o.frequency); b.type = 'bandpass'; b.frequency.value = 1500; b.Q.value = 1.6;
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .09); g.gain.exponentialRampToValueAtTime(.0001, t + d); if (p.pan) p.pan.value = Math.random() * 1.4 - .7; o.connect(b).connect(g).connect(p); p.connect(this.master); p.connect(this.cryVerb ||= this.space()); o.start(t); v.start(t); o.stop(t + d); v.stop(t + d);
  }
  hoofbeat(v) { this.burst({ buf: 'brown', type: 'lowpass', f0: 190 + Math.random() * 90, f1: 55, dur: .13, vol: v * (.7 + Math.random() * .6), pan: Math.random() * 1.6 - .8 }); if (Math.random() < .35) this.burst({ f0: 1900 + Math.random() * 1500, f1: 900, dur: .05, vol: v * .12, q: 3, pan: Math.random() * 1.6 - .8 }); }
  heartbeat(v) { this.burst({ buf: 'brown', type: 'lowpass', f0: 105, f1: 42, dur: .19, vol: v * 1.9, near: true, attack: .015 }); setTimeout(() => this.burst({ buf: 'brown', type: 'lowpass', f0: 88, f1: 38, dur: .17, vol: v * 1.3, near: true, attack: .015 }), 190); }
  breath(inn, v = .1) { this.burst({ f0: inn ? 700 : 1300, f1: inn ? 1700 : 480, dur: inn ? .75 : 1.0, vol: v, q: .9, attack: inn ? .4 : .12, near: true }); }
  bubble() { const c = this.ctx; if (!c || this.muted || c.state !== 'running') return; const t = c.currentTime, o = c.createOscillator(), g = c.createGain(), f = 220 + Math.random() * 420, d = .05 + Math.random() * .09; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 2.1, t + d); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.05, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(this.close); o.start(t); o.stop(t + d + .02); }
  fall() { this.burst({ buf: 'brown', type: 'lowpass', f0: 260, f1: 36, dur: .75, vol: 2.4, near: true }); this.burst({ f0: 2100, f1: 320, dur: .8, vol: .36, q: .5, near: true }); }
  grab() { this.burst({ f0: 1500, f1: 600, dur: .09, vol: .3, near: true }); this.burst({ f0: 2600, f1: 800, dur: .55, vol: .09, q: .5, attack: .15, near: true }); }
  muffle(k) { if (!this.ctx || Math.abs(k - (this.mk ?? 0)) < .01) return; this.mk = k; this.tone.frequency.setTargetAtTime(20000 * Math.pow(240 / 20000, k), this.ctx.currentTime, .07); }
  tick(dt, lv) {
    if (!this.ctx) return; const a = this.acc, l = this.lv; for (const k in l) l[k] += ((lv[k] || 0) - l[k]) * Math.min(1, dt * 2.5);
    if (l.hoof > .02 && (a.hoof += dt * 17) > 1) { a.hoof = Math.random() * .5; this.hoofbeat(l.hoof * .62); if (Math.random() < .016 * l.hoof) this.neigh(.07 * l.hoof); }
    if (l.panic > .05 && (a.panic += dt * 3.4 * l.panic) > 1) { a.panic = Math.random() * .7; this.cry(.05 * l.panic); }
    if (lv.heart > .05 && (a.heart += dt * 1.55) > 1) { a.heart = 0; this.heartbeat(lv.heart); }
  }
  mute(m) { this.muted = m; if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, 0.08); }
  hammer(v = .3, pan = 0) { this.burst({ f0: 1900 + Math.random() * 500, f1: 700, dur: .07, vol: v, q: 5, pan }); this.burst({ buf: 'brown', type: 'lowpass', f0: 520, f1: 150, dur: .14, vol: v * 1.7, pan }); }
  thunder(v = 1, pan = 0) { if (v > .7) this.burst({ f0: 2600, f1: 260, dur: .55, vol: v * .55, q: .4, pan }); this.burst({ buf: 'brown', type: 'lowpass', f0: 330, f1: 38, dur: 4.6, vol: v * 1.9, attack: .05, pan }); setTimeout(() => this.burst({ buf: 'brown', type: 'lowpass', f0: 160, f1: 34, dur: 4, vol: v * 1.1, attack: .7, pan: -pan }), 650); }
  voice({ type = 'sawtooth', f, d, vol, form, trem = 0, noise = 0 }) { // simple animal voice: gliding source, vowel filters, tremolo
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return; const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); o.type = type; f.forEach((x, i) => i ? o.frequency.linearRampToValueAtTime(x, t + d * i / (f.length - 1)) : o.frequency.setValueAtTime(x, t));
    const a = c.createGain(); a.gain.value = 1; const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = trem || 1; lg.gain.value = trem ? .45 : 0; l.connect(lg).connect(a.gain); for (const [fr, q, k] of form) { const b = c.createBiquadFilter(), bg = c.createGain(); b.type = 'bandpass'; b.frequency.value = fr; b.Q.value = q; bg.gain.value = k; o.connect(b).connect(bg).connect(a); }
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + d * .15); g.gain.setValueAtTime(vol, t + d * .6); g.gain.exponentialRampToValueAtTime(.0001, t + d); if (p.pan) p.pan.value = Math.random() * 1.4 - .7; a.connect(g).connect(p); p.connect(this.master); p.connect(this.verb); o.start(t); l.start(t); o.stop(t + d + .05); l.stop(t + d + .05); if (noise) this.burst({ buf: 'brown', f0: 260, f1: 120, dur: d, vol: noise, attack: d * .25, q: .8 });
  }
  animal(n, v = 1) { const k = .9 + Math.random() * .2; ({ elephant: () => this.voice({ f: [380 * k, 620 * k, 560 * k, 300 * k], d: 1.3, vol: .05 * v, form: [[900, 2, 1], [1900, 3, .6]], trem: 28 }), lion: () => this.voice({ f: [95 * k, 130 * k, 70 * k], d: 1.7, vol: .16 * v, form: [[260, 2, 1], [520, 3, .5]], trem: 24, noise: .5 * v }), sheep: () => this.voice({ f: [330 * k, 350 * k, 290 * k], d: .85, vol: .045 * v, form: [[700, 4, 1], [1500, 5, .6]], trem: 11 }), cow: () => this.voice({ f: [125 * k, 165 * k, 150 * k, 105 * k], d: 1.6, vol: .11 * v, form: [[320, 3, 1], [760, 4, .5]] }), camel: () => this.voice({ f: [110 * k, 140 * k, 95 * k], d: 1.4, vol: .09 * v, form: [[420, 3, 1], [980, 4, .4]], trem: 16 }), horse: () => this.neigh(.05 * v) }[n] || (() => {}))(); }
  creak(v = .1) { const f = 90 + Math.random() * 120, pan = Math.random() * 1.6 - .8; for (let i = 0; i < 7; i++) setTimeout(() => this.burst({ f0: f * (4 + i * .25), f1: f * 3.4, dur: .06, vol: v * (.4 + Math.random() * .6), q: 9, pan }), i * (38 + Math.random() * 26)); this.burst({ buf: 'brown', type: 'lowpass', f0: 190, f1: 70, dur: .7, vol: v * 1.6, pan, attack: .1 }); }
}
