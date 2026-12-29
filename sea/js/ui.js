import htm from 'htm';
import { Game } from './game.js';
import { TEXT, VERSES, SURAH } from './config.js';

const { createElement, useEffect, useRef, useState } = window.React;
const h = htm.bind(createElement);
const ar = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
const T = TEXT;

function Verse({ id }) {
  const [s, v] = id.split(':');
  return h`<figure class="verse" key=${id}><blockquote lang="ar">﴿${VERSES[id]}﴾</blockquote><figcaption>سورة ${SURAH[s]}، الآية ${ar(v)}</figcaption></figure>`;
}
const Icon = ({ d }) => h`<svg viewBox="0 0 24 24" aria-hidden="true"><path d=${d}/></svg>`;
const I = { on: 'M4 9.5v5h3.5L12 19V5L7.5 9.5zM15.5 9a4 4 0 010 6M18 6.5a8 8 0 010 11', off: 'M4 9.5v5h3.5L12 19V5L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5', info: 'M12 11v6M12 7.2v.1M3.5 12a8.5 8.5 0 1017 0 8.5 8.5 0 10-17 0', re: 'M19.5 12a7.5 7.5 0 11-2.4-5.5M19.5 3.5v4h-4' };

function Facts({ close }) {
  const ref = useRef(); useEffect(() => { ref.current.focus(); const k = (e) => e.key === 'Escape' && close(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  return h`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="ft"><div class="card">
    <h2 id="ft">${T.about}</h2>
    <div class="cols"><section><h3>ثابت بنص القرآن</h3><ul>${T.facts.quran.map((x) => h`<li key=${x}>${x}</li>`)}</ul></section>
    <section><h3>تصوّر فني وتفاعلي</h3><ul>${T.facts.art.map((x) => h`<li key=${x}>${x}</li>`)}</ul></section></div>
    <p>${T.facts.note}</p><button class="main" ref=${ref} onClick=${close}>رجوع</button></div></div>`;
}

function App() {
  const cv = useRef(), game = useRef(), [s, set] = useState({ phase: 'loading', load: 0, progress: 0, verse: null, moved: false }), [info, setInfo] = useState(false), [mute, setMute] = useState(false), [stick, setStick] = useState(null);
  useEffect(() => {
    const g = game.current = window.bahr = new Game(cv.current, (p) => set((o) => ({ ...o, ...p }))); g.controls.onStick = (x) => setStick(x && { ...x });
    g.init((p) => set((o) => ({ ...o, load: p }))).then(() => set((o) => ({ ...o, ready: true, phase: 'menu' }))).catch((e) => { console.error(e); set((o) => ({ ...o, error: true })); });
  }, []);
  const g = () => game.current, start = () => { g().sound.start(); set((o) => ({ ...o, moved: false, progress: 0 })); g().begin(); };
  const openInfo = (v) => { setInfo(v); g().paused = v; g().controls.clear(); if (v) g().controls.unlock(); };
  const p = s.phase, sc = T.scenes[p], play = !!sc, cine = ['intro', 'pursuit', 'fall', 'miracle', 'salvation', 'drown', 'after'].includes(p), touch = matchMedia('(pointer:coarse)').matches;
  return h`<div class=${'app ' + p + (cine ? ' cine' : '')}>
    <canvas ref=${cv} aria-label="مشهد ثلاثي الأبعاد: الصحراء والبحر"></canvas>
    <i class="flash" style=${{ opacity: s.flash || 0 }}/><i class="hurt" style=${{ opacity: s.hurt || 0 }}/><i class="bar top"/><i class="bar bot"/>
    ${(p === 'menu' || p === 'loading') && h`<main class="p-menu"><div>
      <h1>${T.title}</h1><p class="lead">${T.lead}</p>
      ${s.error ? h`<p class="err">تعذّر تشغيل العرض ثلاثي الأبعاد. فعّل تسريع الرسوميات أو جرّب متصفحًا أحدث.</p>` : s.ready ? h`<div class="row"><button class="main" onClick=${start}>${T.start}</button><button class="ghost" onClick=${() => openInfo(true)}>${T.about}</button><a class="ghost home" href="../">كل القصص</a></div>`
        : h`<div class="load" role="progressbar" aria-valuenow=${Math.round(s.load * 100)}><b style=${{ width: s.load * 100 + '%' }}/></div>`}
      <p class="keys">${touch ? 'الإبهام الأيسر للمشي، والأيمن للنظر' : 'الحركة: W A S D أو الأسهم، النظر: الفأرة، الإسراع: Shift'}. الصوت جزء من التجربة.</p>
    </div></main>`}
    ${play && h`<div class="goal"><small>مهمة تفاعلية متخيَّلة</small><strong>${sc.goal}</strong>
      <div class="track"><span>${sc.from}</span><i><b style=${{ width: s.progress + '%' }}/></i><span>${sc.to}</span></div></div>`}
    ${(play || cine) && h`<nav class="tools"><button aria-label=${mute ? 'تشغيل الصوت' : 'كتم الصوت'} aria-pressed=${mute} onClick=${() => { setMute(!mute); g().sound.mute(!mute); }}><${Icon} d=${mute ? I.off : I.on}/></button>
      <button aria-label=${T.about} onClick=${() => openInfo(true)}><${Icon} d=${I.info}/></button><button aria-label="إعادة البداية" onClick=${start}><${Icon} d=${I.re}/></button></nav>`}
    ${p === 'journey' && !s.moved && h`<p class="hint">${touch ? 'اسحب من يسار الشاشة للمشي، ومن يمينها للنظر' : 'اضغط W أو ↑ للمشي، وانقر المشهد ثم حرّك الفأرة للنظر'}</p>`}
    ${s.verse && p !== 'end' && p !== 'menu' && h`<${Verse} id=${s.verse} key=${s.verse}/>`}
    ${['intro', 'pursuit', 'fall', 'miracle', 'drown'].includes(p) && !(p === 'fall' && s.grab) && h`<button class="skip" onClick=${() => g().skip()}>تخطَّ المشهد</button>`}
    ${(p === 'fall' || p === 'drown') && h`<p class="art">${p === 'fall' ? T.art : T.artDrown}</p>`}
    ${p === 'fall' && s.grab && h`<button class="main grab" onClick=${() => g().grab()}>${T.grab}${touch ? '' : h` <kbd>E</kbd>`}</button>`}
    ${stick && h`<div class="stick" style=${{ left: stick.x0, top: stick.y0 }}><b style=${{ transform: `translate(${stick.x * 44}px,${stick.y * 44}px)` }}/></div>`}
    ${p === 'end' && h`<main class="p-end"><div><blockquote lang="ar">﴿${VERSES['26:65']}﴾</blockquote><cite>سورة ${SURAH[26]}، الآية ${ar(65)}</cite>
      <h2>${T.end.title}</h2><p>${T.end.body}</p>
      <blockquote class="small" lang="ar">﴿${VERSES['26:67']}﴾ ﴿${VERSES['26:68']}﴾</blockquote><cite>سورة ${SURAH[26]}، الآيتان ${ar(67)} و${ar(68)}</cite>
      <div class="row"><button class="main" onClick=${start}>${T.end.again}</button><button class="ghost" onClick=${() => openInfo(true)}>${T.about}</button><a class="ghost home" href="../">كل القصص</a></div></div></main>`}
    ${info && h`<${Facts} close=${() => openInfo(false)}/>`}
  </div>`;
}
document.getElementById('boot')?.remove();
window.ReactDOM.createRoot(document.getElementById('root')).render(h`<${App}/>`);
