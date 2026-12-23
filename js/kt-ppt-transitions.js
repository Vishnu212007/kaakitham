(() => {
  if (window.__kttLoaded) return;
  window.__kttLoaded = true;

  const PPT_TABS = ['Home','Insert','Design','Transitions','Animations','Slide Show'];
  const STORE_KEY = 'kaakitham_ppt_transitions_v1';
  const DEFAULT_PHOTO = 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?w=1400';

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
  const isVis = el => {
    if (!el || !document.body.contains(el)) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const safeUrl = (raw, allowData = false) => {
    const v = String(raw || '').trim();
    if (!v) return '';
    if (allowData && /^data:image\/[a-zA-Z0-9+.-]+;base64,/i.test(v)) return v;
    try {
      const u = new URL(v, location.href);
      return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : '';
    } catch { return ''; }
  };

  /* Transition Catalog (first 12 match PowerPoint's visible strip) */
  const TRANSITIONS = [
    { id:'none', name:'None', cat:'Subtle', opts:['Default'],
      ico:`<rect x="4" y="4" width="20" height="12" fill="#f1f5f9" stroke="#64748b" stroke-width="1"/>` },
    { id:'morph', name:'Morph', cat:'Subtle', opts:['Objects','Words','Characters'],
      ico:`<rect x="3" y="4" width="11" height="12" rx="1.5" fill="#bfdbfe" stroke="#156082" stroke-width="1.2"/><circle cx="19" cy="10" r="5" fill="#bae6fd" stroke="#0284c7" stroke-width="1.2"/><path d="M12 10h3" stroke="#ea580c" stroke-width="1.4"/>` },
    { id:'fade', name:'Fade', cat:'Subtle', opts:['Smoothly','Through Black'],
      ico:`<rect x="2" y="3" width="24" height="14" fill="url(#kttFG)"/><defs><linearGradient id="kttFG" x1="0" x2="1"><stop offset="0" stop-color="#38bdf8" stop-opacity=".18"/><stop offset="1" stop-color="#0284c7" stop-opacity=".95"/></linearGradient></defs>` },
    { id:'push', name:'Push', cat:'Subtle', opts:['From Bottom','From Left','From Right','From Top'],
      ico:`<rect x="3" y="10" width="22" height="8" fill="#bae6fd"/><path d="M14 15V4m0 0l-4 4m4-4l4 4" stroke="#156082" stroke-width="1.8" fill="none" stroke-linecap="round"/>` },
    { id:'wipe', name:'Wipe', cat:'Subtle', opts:['From Right','From Left','From Top','From Bottom'],
      ico:`<rect x="13" y="3" width="12" height="14" fill="#93c5fd"/><path d="M21 10H6m0 0l4-3.5M6 10l4 3.5" stroke="#156082" stroke-width="1.6" fill="none" stroke-linecap="round"/>` },
    { id:'split', name:'Split', cat:'Subtle', opts:['Vertical Out','Vertical In','Horizontal Out','Horizontal In'],
      ico:`<rect x="2" y="3" width="9" height="14" fill="#bae6fd"/><rect x="17" y="3" width="9" height="14" fill="#bae6fd"/><path d="M11 10H6m11 0h5" stroke="#156082" stroke-width="1.5" stroke-linecap="round"/>` },
    { id:'reveal', name:'Reveal', cat:'Subtle', opts:['Smoothly from Right','Smoothly from Left','Through Black from Right','Through Black from Left'],
      ico:`<rect x="2" y="3" width="12" height="14" fill="#e2e8f0"/><rect x="14" y="3" width="12" height="14" fill="#38bdf8" opacity=".65"/><path d="M9 10h10" stroke="#156082" stroke-width="1.4" stroke-dasharray="2 1.5"/>` },
    { id:'cut', name:'Cut', cat:'Subtle', opts:['Normal','Through Black'],
      ico:`<rect x="3" y="4" width="10" height="12" fill="#e2e8f0" stroke="#64748b" stroke-width="1"/><rect x="15" y="4" width="10" height="12" fill="#38bdf8" stroke="#156082" stroke-width="1"/>` },
    { id:'randomBars', name:'Random Bars', cat:'Subtle', opts:['Vertical','Horizontal'],
      ico:`<rect x="3" y="3" width="3" height="14" fill="#0284c7"/><rect x="8" y="3" width="2" height="14" fill="#38bdf8"/><rect x="12" y="3" width="4" height="14" fill="#156082"/><rect x="18" y="3" width="2" height="14" fill="#0284c7"/><rect x="22" y="3" width="3" height="14" fill="#7dd3fc"/>` },
    { id:'shape', name:'Shape', cat:'Subtle', opts:['Circle','Diamond','Plus'],
      ico:`<circle cx="14" cy="10" r="6.5" fill="#bae6fd" stroke="#156082" stroke-width="1.6"/>` },
    { id:'uncover', name:'Uncover', cat:'Subtle', opts:['From Right','From Left','From Top','From Bottom'],
      ico:`<rect x="3" y="3" width="22" height="14" fill="#e0f2fe"/><rect x="3" y="3" width="13" height="14" fill="#bae6fd" stroke="#156082" stroke-width="1"/><path d="M16 10h7m0 0l-3-2.5m3 2.5l-3 2.5" stroke="#156082" stroke-width="1.4" fill="none"/>` },
    { id:'cover', name:'Cover', cat:'Subtle', opts:['From Right','From Left','From Top','From Bottom'],
      ico:`<rect x="3" y="3" width="22" height="14" fill="#f1f5f9"/><rect x="11" y="3" width="14" height="14" fill="#93c5fd" stroke="#156082" stroke-width="1"/><path d="M12 10H5m0 0l3-2.5M5 10l3 2.5" stroke="#156082" stroke-width="1.4" fill="none"/>` },
    { id:'dissolve', name:'Dissolve', cat:'Exciting', opts:['Smooth'],
      ico:`<rect x="4" y="4" width="4" height="4" fill="#0284c7"/><rect x="11" y="4" width="4" height="4" fill="#7dd3fc"/><rect x="19" y="4" width="4" height="4" fill="#156082"/><rect x="8" y="11" width="4" height="4" fill="#38bdf8"/><rect x="15" y="11" width="4" height="4" fill="#0284c7"/>` },
    { id:'flash', name:'Flash', cat:'Exciting', opts:['White Flash','Dark Flash'],
      ico:`<polygon points="15,2 7,11 13,11 11,18 20,8 14,8" fill="#f59e0b" stroke="#b45309" stroke-width="0.9"/>` },
    { id:'zoom', name:'Zoom', cat:'Exciting', opts:['In','Out'],
      ico:`<rect x="6" y="5" width="16" height="10" fill="#bae6fd" stroke="#156082" stroke-width="1.3"/><rect x="10" y="7.5" width="8" height="5" fill="#fff" stroke="#0284c7" stroke-width="1"/>` },
    { id:'blinds', name:'Blinds', cat:'Exciting', opts:['Horizontal','Vertical'],
      ico:`<rect x="2" y="3" width="24" height="2.4" fill="#0284c7"/><rect x="2" y="7.4" width="24" height="2.4" fill="#38bdf8"/><rect x="2" y="11.8" width="24" height="2.4" fill="#0284c7"/><rect x="2" y="16" width="24" height="1.5" fill="#38bdf8"/>` },
    { id:'clock', name:'Clock', cat:'Exciting', opts:['Clockwise','Counterclockwise'],
      ico:`<circle cx="14" cy="10" r="6.5" fill="#e0f2fe" stroke="#156082" stroke-width="1.4"/><path d="M14 10V5.5M14 10l4 2" stroke="#156082" stroke-width="1.6" stroke-linecap="round"/>` },
    { id:'flip', name:'Flip', cat:'Dynamic Content', opts:['From Right','From Left'],
      ico:`<polygon points="5,4 23,2 23,18 5,16" fill="#bae6fd" stroke="#156082" stroke-width="1.3"/>` },
    { id:'cube', name:'Cube', cat:'Dynamic Content', opts:['From Right','From Left','From Top','From Bottom'],
      ico:`<polygon points="14,3 23,7 23,14 14,18 5,14 5,7" fill="#bae6fd" stroke="#156082" stroke-width="1.2"/><path d="M14 10v8M14 10l9-3M14 10L5 7" stroke="#156082" stroke-width="1"/>` },
    { id:'gallery', name:'Gallery', cat:'Dynamic Content', opts:['From Right','From Left'],
      ico:`<rect x="3" y="5" width="7" height="10" fill="#cbd5e1"/><rect x="11" y="3" width="8" height="14" fill="#38bdf8" stroke="#156082" stroke-width="1"/><rect x="20" y="5" width="5" height="10" fill="#cbd5e1"/>` }
  ];

  const SOUNDS = [
    ['none','[No Sound]'],
    ['click','Click'],
    ['chime','Chime'],
    ['whoosh','Whoosh'],
    ['bell','Bell'],
    ['laser','Laser'],
    ['camera','Camera'],
    ['drum','Drum Roll'],
    ['applause','Applause'],
    ['custom','Custom Audio...']
  ];

  const defaultCfg = () => ({
    id: 'none',
    effect: 'Default',
    sound: 'none',
    duration: 2.0,
    onClick: true,
    afterEnabled: false,
    afterSec: 0
  });

  let store = {};
  try { store = JSON.parse(localStorage.getItem(STORE_KEY) || '{}'); } catch { store = {}; }
  let customAudioUrl = '';
  let customAudioName = '';
  let galleryOffset = 0;
  let collapsed = false;
  let renderedKey = '';
  let lastTab = 'Home';
  let activeMenuBtn = null;
  let activeAutoTimer = null;

  const saveStore = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch {} };
  const getDef = id => TRANSITIONS.find(t => t.id === id) || TRANSITIONS[0];

  function getSlideIdx() {
    if (typeof activePageIndex === 'number') return activePageIndex;
    if (typeof currentPageIndex === 'number') return currentPageIndex;
    const eds = Array.from(document.querySelectorAll('.page-editable'));
    const act = document.querySelector('.doc-page.active-page .page-editable, .page-card.active .page-editable, .slide.active .page-editable, .page.active .page-editable');
    if (act) { const i = eds.indexOf(act); if (i >= 0) return i; }
    const vis = eds.findIndex(isVis);
    return vis >= 0 ? vis : 0;
  }
  function getAllCards() {
    const eds = Array.from(document.querySelectorAll('.page-editable'));
    return Array.from(new Set(eds.map(ed => ed.closest('.doc-page, .page-card, .slide-card, .slide-canvas, .page-wrapper, .page') || ed.parentElement).filter(Boolean)));
  }
  function getActiveCard() {
    const act = document.querySelector('.doc-page.active-page, .page-card.active, .slide.active, .page.active');
    if (act && isVis(act)) return act;
    return getAllCards().find(isVis) || getAllCards()[0] || null;
  }
  function getCfg(idx = getSlideIdx()) {
    const cur = store[idx];
    if (!cur) return defaultCfg();
    return Object.assign(defaultCfg(), cur);
  }
  function setCfg(patch, idx = getSlideIdx()) {
    const next = Object.assign(getCfg(idx), patch);
    store[idx] = next;
    saveStore();
    syncNativeControls(next, idx);
    return next;
  }

  function formatAfterSec(sec) {
    const totalCs = Math.max(0, Math.round((Number(sec) || 0) * 100));
    const mins = Math.floor(totalCs / 6000);
    const whole = Math.floor((totalCs % 6000) / 100);
    const centi = totalCs % 100;
    return String(mins).padStart(2, '0') + ':' + String(whole).padStart(2, '0') + '.' + String(centi).padStart(2, '0');
  }
  function parseAfterStr(str) {
    const v = String(str || '').trim();
    if (!v) return 0;
    if (v.includes(':')) {
      const p = v.split(':');
      return Math.max(0, (parseFloat(p[0]) || 0) * 60 + (parseFloat(p[1]) || 0));
    }
    return Math.max(0, parseFloat(v) || 0);
  }

  function toast(msg) {
    let t = document.getElementById('ktt-toast');
    if (!t) { t = document.createElement('div'); t.id = 'ktt-toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(t._tm); t._tm = setTimeout(() => t.classList.remove('show'), 2200);
  }

  /* Synthesized Offline Web Audio Transition Sounds */
  function playNoise(ctx, dur, gainVal, filterFreq) {
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = filterFreq;
    const g = ctx.createGain(); g.gain.setValueAtTime(gainVal, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    src.connect(f); f.connect(g); g.connect(ctx.destination);
    src.start(); src.stop(ctx.currentTime + dur + 0.02);
  }
  function playSound(id) {
    if (!id || id === 'none') return;
    if (id === 'custom' && customAudioUrl) {
      try { new Audio(customAudioUrl).play().catch(() => {}); } catch {}
      return;
    }
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const t = ctx.currentTime;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.connect(g); g.connect(ctx.destination);
      if (id === 'click') { o.frequency.setValueAtTime(720, t); g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05); o.start(t); o.stop(t + 0.06); }
      else if (id === 'chime') { o.type = 'sine'; o.frequency.setValueAtTime(523, t); o.frequency.setValueAtTime(784, t + 0.12); o.frequency.setValueAtTime(1046, t + 0.24); g.gain.setValueAtTime(0.07, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.65); o.start(t); o.stop(t + 0.68); }
      else if (id === 'whoosh') { playNoise(ctx, 0.42, 0.09, 650); }
      else if (id === 'bell') { o.type = 'sine'; o.frequency.setValueAtTime(880, t); g.gain.setValueAtTime(0.09, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.85); o.start(t); o.stop(t + 0.88); }
      else if (id === 'laser') { o.type = 'sawtooth'; o.frequency.setValueAtTime(1100, t); o.frequency.exponentialRampToValueAtTime(120, t + 0.28); g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3); o.start(t); o.stop(t + 0.32); }
      else if (id === 'camera') { playNoise(ctx, 0.07, 0.12, 2200); setTimeout(() => { try { playNoise(ctx, 0.06, 0.09, 1800); } catch {} }, 80); }
      else if (id === 'drum') { for (let i = 0; i < 6; i++) { setTimeout(() => { try { playNoise(ctx, 0.08, 0.07, 180 + i * 25); } catch {} }, i * 75); } }
      else if (id === 'applause') { playNoise(ctx, 0.9, 0.06, 1400); }
    } catch {}
  }

  /* Sync Kaakitham's native transition <select> and global pages array if accessible */
  function syncNativeControls(cfg, idx) {
    try {
      if (typeof pages !== 'undefined' && Array.isArray(pages) && pages[idx]) {
        pages[idx].transition = cfg.id;
        pages[idx].transitionEffect = cfg.effect;
        pages[idx].transitionDuration = cfg.duration;
        pages[idx].transitionSound = cfg.sound;
        pages[idx].advanceOnClick = cfg.onClick;
        pages[idx].advanceAfter = cfg.afterEnabled ? cfg.afterSec : 0;
      }
    } catch {}
    document.querySelectorAll('select').forEach(sel => {
      if (sel.closest('#ktt-bar, #ktd-bar, #ktp-bar')) return;
      const opts = Array.from(sel.options);
      const looksTr = opts.some(o => /^transition:\s*none|fade/i.test(o.text.trim())) && !opts.some(o => /anim:|stagger/i.test(o.text));
      if (!looksTr) return;
      const hasVal = opts.some(o => o.value.toLowerCase() === cfg.id.toLowerCase() || o.text.toLowerCase().includes(cfg.name?.toLowerCase?.() || cfg.id.toLowerCase()));
      if (!hasVal) {
        const def = getDef(cfg.id);
        const opt = document.createElement('option');
        opt.value = cfg.id;
        opt.textContent = opts.some(o => /transition:/i.test(o.text)) ? `Transition: ${def.name}` : def.name;
        sel.appendChild(opt);
      }
      const match = Array.from(sel.options).find(o => o.value.toLowerCase() === cfg.id.toLowerCase() || o.text.toLowerCase().includes(getDef(cfg.id).name.toLowerCase()));
      if (match && sel.value !== match.value) {
        sel.value = match.value;
      }
    });
  }

  /* Live Preview Engine directly on the active slide card */
  function previewOnSlide(cfg = getCfg()) {
    const card = getActiveCard();
    if (!card) return toast('Open a slide first.');
    playSound(cfg.sound);
    if (cfg.id === 'none') { toast('Transition: None'); return; }
    const ms = Math.max(150, Math.min(8000, Math.round((Number(cfg.duration) || 1.2) * 1000)));
    const eff = String(cfg.effect || '').toLowerCase();
    const ease = 'cubic-bezier(0.22, 1, 0.36, 1)';

    // Cleanup any earlier FX overlays
    card.querySelectorAll('.ktt-fx-ov').forEach(x => x.remove());
    const addOv = bg => {
      if (getComputedStyle(card).position === 'static') card.style.position = 'relative';
      const d = document.createElement('div'); d.className = 'ktt-fx-ov'; d.style.background = bg;
      card.appendChild(d);
      setTimeout(() => d.remove(), ms + 120);
      return d;
    };

    if (cfg.id === 'morph') {
      const children = Array.from(card.querySelectorAll('[data-morph-key], .ktp-obj, .kth2-obj, h1, h2, p')).slice(0, 8);
      if (children.length) {
        children.forEach((el, i) => {
          const dx = i % 2 === 0 ? -24 : 24;
          el.animate([
            { transform: `translate(${dx}px, 16px) scale(0.92)`, opacity: 0.45 },
            { transform: 'translate(0, 0) scale(1)', opacity: 1 }
          ], { duration: ms, easing: ease, delay: eff === 'characters' ? i * 70 : eff === 'words' ? i * 90 : 0 });
        });
      } else {
        card.animate([{ transform: 'scale(0.94)', opacity: 0.5 }, { transform: 'scale(1)', opacity: 1 }], { duration: ms, easing: ease });
      }
      return;
    }
    if (cfg.id === 'fade') {
      if (eff.includes('black')) {
        const ov = addOv('#000');
        ov.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: 'ease' });
      } else card.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms, easing: 'ease' });
      return;
    }
    if (cfg.id === 'push') {
      const kf = eff.includes('left') ? ['translateX(-100%)','translateX(0)']
        : eff.includes('right') ? ['translateX(100%)','translateX(0)']
        : eff.includes('top') ? ['translateY(-100%)','translateY(0)']
        : ['translateY(100%)','translateY(0)'];
      card.animate([{ transform: kf[0], opacity: 0.7 }, { transform: kf[1], opacity: 1 }], { duration: ms, easing: ease });
      return;
    }
    if (cfg.id === 'wipe') {
      const cp = eff.includes('left') ? ['inset(0 100% 0 0)','inset(0 0 0 0)']
        : eff.includes('top') ? ['inset(0 0 100% 0)','inset(0 0 0 0)']
        : eff.includes('bottom') ? ['inset(100% 0 0 0)','inset(0 0 0 0)']
        : ['inset(0 0 0 100%)','inset(0 0 0 0)'];
      card.animate([{ clipPath: cp[0] }, { clipPath: cp[1] }], { duration: ms, easing: 'ease-in-out' });
      return;
    }
    if (cfg.id === 'split') {
      const cp = eff.includes('horizontal in') ? ['inset(0 0 0 0)','inset(49% 0 49% 0)','inset(0 0 0 0)']
        : eff.includes('horizontal') ? ['inset(50% 0 50% 0)','inset(0 0 0 0)']
        : eff.includes('in') ? ['inset(0 0 0 0)','inset(0 49% 0 49%)','inset(0 0 0 0)']
        : ['inset(0 50% 0 50%)','inset(0 0 0 0)'];
      card.animate(cp.map(v => ({ clipPath: v })), { duration: ms, easing: ease });
      return;
    }
    if (cfg.id === 'reveal') {
      const dir = eff.includes('left') ? -28 : 28;
      if (eff.includes('black')) addOv('#000').animate([{ opacity: 0.9 }, { opacity: 0 }], { duration: ms, easing: 'ease' });
      card.animate([{ opacity: 0, transform: `translateX(${dir}px) scale(1.04)` }, { opacity: 1, transform: 'translateX(0) scale(1)' }], { duration: ms, easing: ease });
      return;
    }
    if (cfg.id === 'cut') {
      if (eff.includes('black')) addOv('#000').animate([{ opacity: 1 }, { opacity: 1 }, { opacity: 0 }], { duration: Math.min(260, ms), easing: 'steps(2)' });
      else card.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: 'steps(1)' });
      return;
    }
    if (cfg.id === 'randomBars') {
      const bg = eff.includes('horiz')
        ? 'repeating-linear-gradient(0deg,#0f172a 0 12px,transparent 12px 24px)'
        : 'repeating-linear-gradient(90deg,#0f172a 0 12px,transparent 12px 24px)';
      addOv(bg).animate([{ opacity: 0.95 }, { opacity: 0 }], { duration: ms, easing: 'ease-out' });
      return;
    }
    if (cfg.id === 'shape') {
      const cp = eff.includes('diamond')
        ? ['polygon(50% 50%,50% 50%,50% 50%,50% 50%)','polygon(50% -40%,140% 50%,50% 140%,-40% 50%)']
        : eff.includes('plus')
        ? ['inset(46% 46% 46% 46%)','inset(0 0 0 0)']
        : ['circle(0% at 50% 50%)','circle(85% at 50% 50%)'];
      card.animate([{ clipPath: cp[0] }, { clipPath: cp[1] }], { duration: ms, easing: ease });
      return;
    }
    if (cfg.id === 'uncover') {
      const x = eff.includes('left') ? '-65%' : eff.includes('top') ? '0,-65%' : eff.includes('bottom') ? '0,65%' : '65%';
      const trEnd = (eff.includes('top') || eff.includes('bottom')) ? `translate(${x})` : `translateX(${x})`;
      addOv('#e2e8f0').animate([{ transform: 'translate(0,0)', opacity: 0.95 }, { transform: trEnd, opacity: 0.15 }], { duration: ms, easing: ease });
      return;
    }
    if (cfg.id === 'cover') {
      const x = eff.includes('left') ? 'translateX(-100%)' : eff.includes('top') ? 'translateY(-100%)' : eff.includes('bottom') ? 'translateY(100%)' : 'translateX(100%)';
      card.animate([{ transform: x }, { transform: 'translate(0,0)' }], { duration: ms, easing: ease });
      return;
    }
    if (cfg.id === 'dissolve') {
      addOv('radial-gradient(#0f172a 1.8px,transparent 1.8px)').style.backgroundSize = '10px 10px';
      card.querySelector('.ktt-fx-ov')?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: 'ease-out' });
      card.animate([{ filter: 'blur(4px)', opacity: 0.35 }, { filter: 'blur(0px)', opacity: 1 }], { duration: ms, easing: 'ease-out' });
      return;
    }
    if (cfg.id === 'flash') {
      addOv(eff.includes('dark') ? '#000' : '#fff').animate([{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }], { duration: Math.min(700, ms), easing: 'ease' });
      return;
    }
    if (cfg.id === 'zoom') {
      const s = eff.includes('out') ? 1.25 : 0.72;
      card.animate([{ transform: `scale(${s})`, opacity: 0.35 }, { transform: 'scale(1)', opacity: 1 }], { duration: ms, easing: ease });
      return;
    }
    if (cfg.id === 'blinds') {
      const bg = eff.includes('vert')
        ? 'repeating-linear-gradient(90deg,#0f172a 0 18px,transparent 18px 28px)'
        : 'repeating-linear-gradient(0deg,#0f172a 0 18px,transparent 18px 28px)';
      addOv(bg).animate([{ opacity: 0.95, transform: 'scaleY(1)' }, { opacity: 0, transform: 'scaleY(0.15)' }], { duration: ms, easing: 'ease-in-out' });
      return;
    }
    if (cfg.id === 'clock') {
      const dir = eff.includes('counter') ? -360 : 360;
      addOv('conic-gradient(rgba(15,23,42,.55) 0 360deg)').animate([{ opacity: 0.9, transform: `rotate(${dir}deg) scale(1.2)` }, { opacity: 0, transform: 'rotate(0deg) scale(1)' }], { duration: ms, easing: 'ease' });
      return;
    }
    if (cfg.id === 'flip') {
      const deg = eff.includes('left') ? -90 : 90;
      card.animate([{ transform: `perspective(900px) rotateY(${deg}deg)`, opacity: 0.4 }, { transform: 'perspective(900px) rotateY(0deg)', opacity: 1 }], { duration: ms, easing: ease });
      return;
    }
    if (cfg.id === 'cube') {
      const rot = eff.includes('top') ? 'rotateX(75deg)' : eff.includes('bottom') ? 'rotateX(-75deg)' : eff.includes('left') ? 'rotateY(-75deg)' : 'rotateY(75deg)';
      card.animate([{ transform: `perspective(900px) ${rot} scale(0.86)`, opacity: 0.35 }, { transform: 'perspective(900px) rotateX(0) rotateY(0) scale(1)', opacity: 1 }], { duration: ms, easing: ease });
      return;
    }
    if (cfg.id === 'gallery') {
      const x = eff.includes('left') ? '-40%' : '40%';
      card.animate([{ transform: `perspective(900px) translateX(${x}) scale(0.82) rotateY(14deg)`, opacity: 0.45 }, { transform: 'perspective(900px) translateX(0) scale(1) rotateY(0)', opacity: 1 }], { duration: ms, easing: ease });
    }
  }

  /* Full-Screen Text-Mask Morph Reveal Modal (YouTube Short C0GPZgncTnc) */
  function openMorphModal(word, imgUrl, initialMode) {
    const safeImg = safeUrl(imgUrl, true) || DEFAULT_PHOTO;
    const label = String(word || 'PARIS').trim().toUpperCase();
    const cfg = getCfg();
    let mode = initialMode || (['Objects','Words','Characters'].includes(cfg.effect) ? cfg.effect : 'Objects');
    let step = 1;

    let modal = document.getElementById('ktt-morph-modal');
    if (!modal) {
      modal = document.createElement('div'); modal.id = 'ktt-morph-modal';
      modal.innerHTML = `
        <div class="ktt-mstage">
          <div class="ktt-mbg" id="kttMBg"></div>
          <div class="ktt-mword-wrap" id="kttMWord"></div>
          <div class="ktt-mcap" id="kttMCap"></div>
        </div>
        <div class="ktt-mhud">
          <button type="button" id="kttMS1">1. Cutout Mask</button>
          <button type="button" id="kttMS2">2. Morph Reveal</button>
          <select id="kttMMode">
            <option value="Objects">Morph: Objects</option>
            <option value="Words">Morph: Words</option>
            <option value="Characters">Morph: Characters</option>
          </select>
          <button type="button" id="kttMClose">Close</button>
        </div>`;
      document.body.appendChild(modal);
      document.getElementById('kttMClose').onclick = () => { clearTimeout(activeAutoTimer); modal.classList.remove('open'); };
      modal.addEventListener('click', e => { if (e.target === modal) { clearTimeout(activeAutoTimer); modal.classList.remove('open'); } });
    }

    const bg = document.getElementById('kttMBg');
    const wrap = document.getElementById('kttMWord');
    const cap = document.getElementById('kttMCap');
    const modeSel = document.getElementById('kttMMode');
    modeSel.value = mode;
    bg.style.backgroundImage = `url("${safeImg}")`;

    const buildUnits = () => {
      wrap.innerHTML = '';
      let parts = [label];
      if (mode === 'Words') parts = label.split(/\s+/).filter(Boolean);
      if (mode === 'Characters') parts = Array.from(label);
      parts.forEach(p => {
        const sp = document.createElement('span');
        sp.className = 'ktt-munit';
        sp.textContent = p === ' ' ? '\u00A0' : p;
        sp.style.backgroundImage = `url("${safeImg}")`;
        if (mode === 'Words') sp.style.marginRight = '0.28em';
        wrap.appendChild(sp);
      });
    };
    buildUnits();

    const applyStep = (nextStep, animate) => {
      step = nextStep;
      const dur = Math.max(350, Math.round((Number(getCfg().duration) || 1.2) * 1000));
      const tr = animate ? `all ${dur}ms cubic-bezier(0.22, 1, 0.36, 1)` : 'none';
      const units = Array.from(wrap.querySelectorAll('.ktt-munit'));

      document.getElementById('kttMS1').classList.toggle('on', step === 1);
      document.getElementById('kttMS2').classList.toggle('on', step === 2);

      if (step === 1) {
        bg.style.transition = tr;
        bg.style.opacity = '0.10';
        bg.style.transform = 'scale(1.12)';
        wrap.style.transition = tr;
        wrap.style.left = '0'; wrap.style.top = '0';
        wrap.style.width = '100%'; wrap.style.height = '100%';
        wrap.style.justifyContent = 'center'; wrap.style.alignItems = 'center';
        units.forEach((u, i) => {
          u.style.transition = animate ? `all ${dur}ms cubic-bezier(0.22,1,0.36,1) ${i * 35}ms` : 'none';
          u.style.fontSize = 'clamp(64px, 14vw, 158px)';
          u.style.transform = 'translate(0, 0) scale(1)';
          u.style.webkitTextStroke = '2px rgba(255,255,255,0.28)';
          u.style.opacity = '1';
        });
        cap.style.transition = tr;
        cap.style.opacity = '0.88';
        cap.style.transform = 'translateY(0)';
        cap.innerHTML = `<div style="font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:#cbd5e1">Slide 1 · Text-Mask Cutout (${esc(mode)}) — Click “2. Morph Reveal”</div>`;
      } else {
        if (animate) playSound(getCfg().sound === 'none' ? 'whoosh' : getCfg().sound);
        bg.style.transition = tr;
        bg.style.opacity = '1';
        bg.style.transform = 'scale(1)';
        wrap.style.transition = tr;
        wrap.style.left = '44px'; wrap.style.top = '26px';
        wrap.style.width = '70%'; wrap.style.height = '90px';
        wrap.style.justifyContent = 'flex-start'; wrap.style.alignItems = 'flex-start';
        units.forEach((u, i) => {
          u.style.transition = animate ? `all ${dur}ms cubic-bezier(0.22,1,0.36,1) ${i * 45}ms` : 'none';
          u.style.fontSize = 'clamp(34px, 4.8vw, 56px)';
          u.style.transform = mode === 'Characters' ? `translateY(${i % 2 === 0 ? 0 : 2}px) scale(1)` : 'scale(1)';
          u.style.webkitTextStroke = '1.5px rgba(255,255,255,0.92)';
          u.style.opacity = '0.96';
        });
        cap.style.transition = tr;
        cap.style.opacity = '1';
        cap.style.transform = 'translateY(0)';
        cap.innerHTML = `<div style="font-size:clamp(22px,3vw,36px);font-weight:800;text-shadow:0 4px 18px rgba(0,0,0,.78)">${esc(label)}</div><div style="font-size:14px;opacity:.92;margin-top:4px;text-shadow:0 2px 10px rgba(0,0,0,.8)">Slide 2 · Full-bleed Morph Reveal (${esc(mode)})</div>`;
      }
    };

    document.getElementById('kttMS1').onclick = () => applyStep(1, true);
    document.getElementById('kttMS2').onclick = () => applyStep(2, true);
    modeSel.onchange = () => { mode = modeSel.value; buildUnits(); applyStep(step, false); };

    modal.classList.add('open');
    applyStep(1, false);
    if (getCfg().afterEnabled && getCfg().afterSec > 0) {
      clearTimeout(activeAutoTimer);
      activeAutoTimer = setTimeout(() => applyStep(2, true), Math.max(400, getCfg().afterSec * 1000));
    }
  }

  function addMorphRevealPair() {
    const word = (prompt('Hero Reveal Word (e.g. PARIS, KAAKITHAM):', 'PARIS') || 'PARIS').trim().toUpperCase();
    const raw = prompt('Background Photo URL:', DEFAULT_PHOTO) || DEFAULT_PHOTO;
    const imgUrl = safeUrl(raw, true) || DEFAULT_PHOTO;
    const idx = getSlideIdx();
    setCfg({ id: 'morph', effect: 'Objects', duration: 1.5, sound: getCfg(idx).sound }, idx + 1);

    const s1Html = `<div data-morph-key="hero-bg" style="background:#0f172a;padding:38px 24px;border-radius:12px;text-align:center;min-height:280px;display:flex;flex-direction:column;justify-content:center;align-items:center"><div data-morph-key="mask-word" class="ktt-mask-text" style="font-size:108px;background-image:url('${esc(imgUrl)}')">${esc(word)}</div><p data-morph-key="hero-cap" style="color:#94a3b8;font-size:12px;letter-spacing:.12em;text-transform:uppercase;margin-top:12px">Slide 1 · Text-Mask Cutout → Morph to Slide 2</p></div>`;
    const s2Html = `<div data-morph-key="hero-bg" style="background:linear-gradient(to top,rgba(2,6,23,.82),rgba(2,6,23,.14)),url('${esc(imgUrl)}') center/cover no-repeat;padding:28px 34px;border-radius:12px;min-height:280px;display:flex;flex-direction:column;justify-content:space-between;color:#fff"><div data-morph-key="mask-word" style="font-size:38px;font-weight:900;letter-spacing:.06em;text-transform:uppercase">${esc(word)}</div><div data-morph-key="hero-cap"><h2 style="margin:0;color:#fff;font-size:28px">${esc(word)} — Morph Reveal</h2><p style="margin:6px 0 0;color:#e2e8f0;font-size:14px">Matched data-morph-key objects animate seamlessly in Morph.</p></div></div>`;

    let added = false;
    try {
      if (typeof pages !== 'undefined' && Array.isArray(pages)) {
        const base = pages[idx] || {};
        const mk = (html, tr) => ({ ...base, id: 'sl_' + Math.random().toString(36).slice(2, 8), isSlide: true, transition: tr, html });
        pages.splice(idx + 1, 0, mk(s1Html, 'fade'), mk(s2Html, 'morph'));
        if (typeof renderPages === 'function') renderPages();
        else if (typeof renderAll === 'function') renderAll();
        else if (typeof render === 'function') render();
        added = true;
      }
    } catch {}
    if (!added) {
      const ed = getActiveCard()?.querySelector('.page-editable');
      if (ed) { ed.insertAdjacentHTML('beforeend', s1Html); ed.dispatchEvent(new Event('input', { bubbles: true })); }
    }
    toast(added ? `Inserted 2-slide Morph pair for "${word}"` : `Inserted "${word}" mask & opened Morph Preview`);
    openMorphModal(word, imgUrl);
  }

  /* Dropdown Menu Helper */
  function closeMenu() {
    const m = document.getElementById('ktt-menu');
    if (m) m.classList.remove('open');
    activeMenuBtn = null;
  }
  function openMenu(anchor, builder) {
    let m = document.getElementById('ktt-menu');
    if (!m) { m = document.createElement('div'); m.id = 'ktt-menu'; document.body.appendChild(m); }
    if (activeMenuBtn === anchor && m.classList.contains('open')) { closeMenu(); return; }
    m.innerHTML = ''; builder(m);
    const r = anchor.getBoundingClientRect();
    m.style.left = Math.min(window.innerWidth - 235, Math.max(8, r.left)) + 'px';
    m.style.top = Math.min(window.innerHeight - 120, r.bottom + 4) + 'px';
    m.classList.add('open'); activeMenuBtn = anchor;
  }
  function addMi(m, label, fn, active = false) {
    const b = document.createElement('button'); b.type = 'button';
    b.className = 'ktt-mi' + (active ? ' ktt-active' : '');
    b.textContent = label;
    b.onmousedown = e => e.preventDefault();
    b.onclick = () => { closeMenu(); fn(); };
    m.appendChild(b);
  }
  const addMhdr = (m, t) => { const d = document.createElement('div'); d.className = 'ktt-mhdr'; d.textContent = t; m.appendChild(d); };
  const addMsep = m => { const d = document.createElement('div'); d.className = 'ktt-msep'; m.appendChild(d); };

  /* Ribbon UI Builder */
  function renderRibbon() {
    const bar = document.getElementById('ktt-bar');
    if (!bar) return;
    const cfg = getCfg();
    const def = getDef(cfg.id);
    bar.innerHTML = '';
    bar.classList.toggle('ktt-collapsed', collapsed);

    if (collapsed) {
      const sp = document.createElement('span');
      sp.style.cssText = 'font-size:11px;font-weight:700;color:#64748b';
      sp.textContent = `MS PowerPoint Transitions Tools (hidden) - ${def.name}`;
      bar.appendChild(sp);
      const edge = document.createElement('div'); edge.className = 'ktt-edge';
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'ktt-btn-sm'; btn.textContent = 'Show +';
      btn.onclick = () => { collapsed = false; renderedKey = ''; renderRibbon(); syncBar(); };
      edge.appendChild(btn); bar.appendChild(edge);
      return;
    }

    // 1. PREVIEW GROUP
    const pGrp = document.createElement('div'); pGrp.className = 'ktt-grp';
    const pRow = document.createElement('div'); pRow.className = 'ktt-row';
    const pvBtn = document.createElement('button'); pvBtn.type = 'button'; pvBtn.className = 'ktt-btn';
    pvBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="#156082" stroke-width="1.8"><rect x="3" y="4" width="18" height="14" rx="2" fill="#e0f2fe"/><polygon points="10,8 16,11 10,14" fill="#ea580c" stroke="#c2410c"/></svg><span>Preview</span>`;
    pvBtn.onclick = () => previewOnSlide(getCfg());
    const mpBtn = document.createElement('button'); mpBtn.type = 'button'; mpBtn.className = 'ktt-btn ktt-magic';
    mpBtn.title = 'Insert 2-slide Text-Mask Morph Reveal pair and preview';
    mpBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="#c2410c" stroke-width="1.8"><rect x="2" y="5" width="9" height="14" rx="1.5" fill="#ffedd5"/><rect x="13" y="5" width="9" height="14" rx="1.5" fill="#fed7aa"/><path d="M9 12h6m0 0l-2-2m2 2l-2 2" stroke="#ea580c"/></svg><span>Morph Pair</span>`;
    mpBtn.onclick = addMorphRevealPair;
    pRow.append(pvBtn, mpBtn);
    const pLbl = document.createElement('div'); pLbl.className = 'ktt-lbl'; pLbl.textContent = 'Preview';
    pGrp.append(pRow, pLbl);

    // 2. TRANSITION TO THIS SLIDE GALLERY + EFFECT OPTIONS
    const gGrp = document.createElement('div'); gGrp.className = 'ktt-grp';
    const gRow = document.createElement('div'); gRow.className = 'ktt-row';
    const gal = document.createElement('div'); gal.className = 'ktt-gallery';
    const maxOff = Math.max(0, TRANSITIONS.length - 12);
    TRANSITIONS.slice(galleryOffset, galleryOffset + 12).forEach(t => {
      const b = document.createElement('button'); b.type = 'button';
      b.className = 'ktt-tile' + (cfg.id === t.id ? ' ktt-active' : '');
      b.title = t.name;
      b.innerHTML = `<span class="ktt-tile-ico"><svg viewBox="0 0 28 20">${t.ico}</svg></span><span class="ktt-tile-lbl">${esc(t.name)}</span>`;
      b.onmousedown = e => e.preventDefault();
      b.onclick = () => {
        const next = setCfg({ id: t.id, effect: t.opts[0] || 'Default' });
        renderedKey = ''; renderRibbon();
        previewOnSlide(next);
      };
      gal.appendChild(b);
    });

    const gNav = document.createElement('div'); gNav.className = 'ktt-gnav';
    const up = document.createElement('button'); up.innerHTML = '▲'; up.title = 'Previous';
    up.onclick = () => { galleryOffset = Math.max(0, galleryOffset - 6); renderedKey = ''; renderRibbon(); };
    const dn = document.createElement('button'); dn.innerHTML = '▼'; dn.title = 'More';
    dn.onclick = () => { galleryOffset = Math.min(maxOff, galleryOffset + 6); renderedKey = ''; renderRibbon(); };
    const mr = document.createElement('button'); mr.innerHTML = '▾'; mr.title = 'All transitions';
    mr.onclick = () => openMenu(mr, m => {
      ['Subtle','Exciting','Dynamic Content'].forEach((cat, ci) => {
        if (ci > 0) addMsep(m);
        addMhdr(m, cat);
        TRANSITIONS.filter(t => t.cat === cat).forEach(t => addMi(m, t.name, () => {
          const next = setCfg({ id: t.id, effect: t.opts[0] || 'Default' });
          renderedKey = ''; renderRibbon(); previewOnSlide(next);
        }, cfg.id === t.id));
      });
    });
    gNav.append(up, dn, mr);
    gal.appendChild(gNav);

    const effBtn = document.createElement('button'); effBtn.type = 'button'; effBtn.className = 'ktt-btn';
    effBtn.disabled = def.opts.length <= 1;
    effBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="#156082" stroke-width="1.8"><rect x="3" y="4" width="18" height="16" rx="2" fill="#e0f2fe"/><path d="M8 12h8m0 0l-3-3m3 3l-3 3" stroke="#156082"/></svg><span>Effect<br>Options ▾</span>`;
    effBtn.onclick = () => openMenu(effBtn, m => {
      addMhdr(m, `${def.name} Options`);
      def.opts.forEach(opt => addMi(m, opt, () => {
        const next = setCfg({ effect: opt });
        renderedKey = ''; renderRibbon(); previewOnSlide(next);
        toast(`${def.name}: ${opt}`);
      }, cfg.effect === opt));
    });

    gRow.append(gal, effBtn);
    const gLbl = document.createElement('div'); gLbl.className = 'ktt-lbl'; gLbl.textContent = 'Transition to This Slide';
    gGrp.append(gRow, gLbl);

    // 3. TIMING GROUP
    const tGrp = document.createElement('div'); tGrp.className = 'ktt-grp';
    const tRow = document.createElement('div'); tRow.className = 'ktt-row';

    const col1 = document.createElement('div'); col1.className = 'ktt-tcol';
    const sndSel = document.createElement('select'); sndSel.className = 'ktt-sel';
    SOUNDS.forEach(([v, l]) => {
      const o = document.createElement('option'); o.value = v; o.textContent = (v === 'custom' && customAudioName) ? customAudioName : l;
      sndSel.appendChild(o);
    });
    sndSel.value = cfg.sound;
    sndSel.onchange = () => {
      if (sndSel.value === 'custom') {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'audio/*';
        inp.onchange = () => {
          if (inp.files && inp.files[0]) {
            customAudioUrl = URL.createObjectURL(inp.files[0]);
            customAudioName = inp.files[0].name.slice(0, 14);
            setCfg({ sound: 'custom' }); renderedKey = ''; renderRibbon(); playSound('custom');
          } else { sndSel.value = getCfg().sound; }
        };
        inp.click();
      } else { setCfg({ sound: sndSel.value }); playSound(sndSel.value); }
    };
    const fSnd = document.createElement('div'); fSnd.className = 'ktt-tfield';
    fSnd.innerHTML = '<span>Sound:</span>'; fSnd.appendChild(sndSel);

    const durIn = document.createElement('input'); durIn.type = 'number'; durIn.className = 'ktt-in';
    durIn.step = '0.25'; durIn.min = '0.10'; durIn.max = '10.00'; durIn.value = Number(cfg.duration || 2).toFixed(2);
    durIn.onchange = () => setCfg({ duration: Math.max(0.1, Math.min(10, parseFloat(durIn.value) || 2)) });
    const fDur = document.createElement('div'); fDur.className = 'ktt-tfield';
    fDur.innerHTML = '<span>Duration:</span>'; fDur.appendChild(durIn);

    const applyAll = document.createElement('button'); applyAll.type = 'button'; applyAll.className = 'ktt-btn-sm';
    applyAll.textContent = 'Apply To All';
    applyAll.onclick = () => {
      const snap = getCfg();
      const total = Math.max(1, getAllCards().length);
      for (let i = 0; i < total; i++) setCfg({ ...snap }, i);
      toast(`Applied "${getDef(snap.id).name}" to all ${total} slide(s)`);
    };
    col1.append(fSnd, fDur, applyAll);

    const col2 = document.createElement('div'); col2.className = 'ktt-tcol';
    const advLbl = document.createElement('div');
    advLbl.style.cssText = 'font-size:10px;font-weight:700;color:#64748b';
    advLbl.textContent = 'Advance Slide';

    const clkLab = document.createElement('label'); clkLab.className = 'ktt-chk';
    const clkCb = document.createElement('input'); clkCb.type = 'checkbox'; clkCb.checked = !!cfg.onClick;
    clkCb.onchange = () => setCfg({ onClick: clkCb.checked });
    clkLab.append(clkCb, 'On Mouse Click');

    const aftLab = document.createElement('label'); aftLab.className = 'ktt-chk';
    const aftCb = document.createElement('input'); aftCb.type = 'checkbox'; aftCb.checked = !!cfg.afterEnabled;
    const aftIn = document.createElement('input'); aftIn.type = 'text'; aftIn.className = 'ktt-in';
    aftIn.value = formatAfterSec(cfg.afterSec); aftIn.title = 'Format mm:ss.cc or seconds';
    aftCb.onchange = () => setCfg({ afterEnabled: aftCb.checked });
    aftIn.onchange = () => {
      const secs = parseAfterStr(aftIn.value);
      aftIn.value = formatAfterSec(secs);
      setCfg({ afterSec: secs, afterEnabled: secs > 0 ? true : aftCb.checked });
      aftCb.checked = getCfg().afterEnabled;
    };
    aftLab.append(aftCb, 'After:', aftIn);
    col2.append(advLbl, clkLab, aftLab);

    tRow.append(col1, col2);
    const tLbl = document.createElement('div'); tLbl.className = 'ktt-lbl'; tLbl.textContent = 'Timing';
    tGrp.append(tRow, tLbl);

    const edge = document.createElement('div'); edge.className = 'ktt-edge';
    const hb = document.createElement('button'); hb.type = 'button'; hb.className = 'ktt-btn-sm'; hb.textContent = 'Hide -';
    hb.onclick = () => { collapsed = true; renderedKey = ''; renderRibbon(); syncBar(); };
    edge.appendChild(hb);

    bar.append(pGrp, gGrp, tGrp, edge);
  }

  /* Tab Detection & Mounting */
  function findPptTabStrip() {
    const btns = Array.from(document.querySelectorAll('button, [role="tab"]')).filter(b =>
      !b.closest('#ktt-bar, #ktt-menu, #ktd-bar, #ktp-bar, #ktt-morph-modal') && PPT_TABS.includes(norm(b.textContent)) && isVis(b)
    );
    if (btns.length < 4) return null;
    const map = new Map();
    btns.forEach(b => {
      let cur = b.parentElement;
      for (let d = 0; cur && cur !== document.body && d < 4; d++, cur = cur.parentElement) {
        const arr = map.get(cur) || [];
        if (!arr.includes(b)) arr.push(b);
        map.set(cur, arr);
      }
    });
    let best = null, bestScore = 1e9;
    map.forEach((arr, el) => {
      const names = arr.map(x => norm(x.textContent));
      if (arr.length >= 4 && names.includes('Transitions') && names.includes('Home') && names.includes('Design')) {
        const sc = el.querySelectorAll('*').length;
        if (sc < bestScore) { bestScore = sc; best = { el, btns: arr }; }
      }
    });
    return best;
  }

  function parseRgb(s) {
    const m = String(s || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
    return m ? { r:+m[1], g:+m[2], b:+m[3], a:m[4] === undefined ? 1 : +m[4] } : null;
  }
  function detectActiveTab(strip) {
    for (const b of strip.btns) {
      if (b.getAttribute('aria-selected') === 'true' || b.getAttribute('data-active') === 'true' || /\b(active|selected|current)\b/i.test(b.className)) {
        return norm(b.textContent);
      }
    }
    let best = null, max = 0;
    for (const b of strip.btns) {
      const cs = getComputedStyle(b);
      let sc = 0;
      const bc = parseRgb(cs.borderBottomColor); const bw = parseFloat(cs.borderBottomWidth) || 0;
      if (bc && bc.a > 0.2 && bw >= 1.5) sc += (bc.r - bc.b) + bw * 20;
      const fc = parseRgb(cs.color);
      if (fc && fc.a > 0.2) sc += Math.max(0, fc.r - fc.b) * 0.8;
      if (sc > max) { max = sc; best = norm(b.textContent); }
    }
    return (max > 25 && best) ? best : lastTab;
  }

  function findRibbonRow(stripEl) {
    const sr = stripEl.getBoundingClientRect();
    let best = stripEl;
    let p = stripEl;
    for (let i = 0; i < 3 && p && p !== document.body; i++, p = p.parentElement) {
      let sib = p.nextElementSibling;
      while (sib) {
        if (!['ktt-bar','ktd-bar','ktp-bar'].includes(sib.id) && isVis(sib)) {
          const r = sib.getBoundingClientRect();
          if (r.top >= sr.bottom - 6 && r.top <= sr.bottom + 12 && r.height >= 28 && r.height <= 125 && r.width >= window.innerWidth * 0.5) {
            best = sib; break;
          }
        }
        sib = sib.nextElementSibling;
      }
      if (best !== stripEl) break;
    }
    return best;
  }

  function isPptAddonAllowed() {
    const ribbon = document.getElementById('mspptRibbon');
    if (!ribbon || ribbon.hidden) return false;
    if (!document.body.classList.contains('msppt-active')) return false;
    if (document.getElementById('kkt-ppt-root')) return false;
    if (window.KaakithamPptWorkspace && typeof window.KaakithamPptWorkspace.isActive === 'function' && window.KaakithamPptWorkspace.isActive()) return false;
    return true;
  }

  function hideAuxiliaryPanes() {
    closeMenu();
    document.querySelectorAll('[data-kt-offset-owner="ktt"]').forEach(el => {
      el.style.marginTop = '';
      delete el.dataset.ktOffsetOwner;
    });
  }

  function attachModeObservers() {
    if (typeof MutationObserver !== 'function') return;
    if (!document.body.dataset.kttBodyObs) {
      document.body.dataset.kttBodyObs = '1';
      new MutationObserver(() => syncBar()).observe(document.body, {
        attributes: true,
        attributeFilter: ['class'],
        childList: true
      });
    }
    const rib = document.getElementById('mspptRibbon');
    if (rib && !rib.dataset.kttRibObs) {
      rib.dataset.kttRibObs = '1';
      new MutationObserver(() => syncBar()).observe(rib, {
        attributes: true,
        attributeFilter: ['hidden', 'class', 'style']
      });
    }
  }

  function syncBar() {
    attachModeObservers();
    const allowed = isPptAddonAllowed();
    const strip = allowed ? findPptTabStrip() : null;
    let bar = document.getElementById('ktt-bar');
    if (!allowed || !strip) {
      if (bar) bar.classList.remove('ktt-open');
      if (!allowed) hideAuxiliaryPanes();
      else closeMenu();
      return;
    }
    const active = detectActiveTab(strip);
    if (active !== 'Transitions') {
      if (bar) bar.classList.remove('ktt-open');
      closeMenu();
      renderedKey = '';
      return;
    }
    if (!bar) { bar = document.createElement('div'); bar.id = 'ktt-bar'; }
    const row = findRibbonRow(strip.el);
    const parent = row.parentElement;
    const ps = parent ? getComputedStyle(parent) : null;
    const canInline = ps && (ps.display === 'block' || (ps.display === 'flex' && ps.flexDirection === 'column')) && ps.overflowY !== 'hidden';
    if (canInline) {
      bar.classList.remove('ktt-fixed'); bar.style.top = '';
      if (bar.previousElementSibling !== row) row.insertAdjacentElement('afterend', bar);
    } else {
      if (bar.parentElement !== document.body) document.body.appendChild(bar);
      bar.classList.add('ktt-fixed');
      bar.style.top = Math.round(row.getBoundingClientRect().bottom) + 'px';
    }
    const idx = getSlideIdx();
    const cfg = getCfg(idx);
    const key = `${idx}|${cfg.id}|${cfg.effect}|${cfg.sound}|${galleryOffset}|${collapsed}`;
    if (renderedKey !== key) { renderedKey = key; renderRibbon(); }
    bar.classList.add('ktt-open');
    const br = bar.getBoundingClientRect();
    if (!bar.classList.contains('ktt-fixed') && (br.width < window.innerWidth * 0.65 || br.height < (collapsed ? 20 : 50))) {
      document.body.appendChild(bar);
      bar.classList.add('ktt-fixed');
      bar.style.top = Math.round(row.getBoundingClientRect().bottom) + 'px';
    } else if (bar.classList.contains('ktt-fixed')) {
      bar.style.top = Math.round(row.getBoundingClientRect().bottom) + 'px';
    }
  }

  window.__kttStatus = () => {
    const s = isPptAddonAllowed() ? findPptTabStrip() : null;
    const b = document.getElementById('ktt-bar');
    const r = b ? b.getBoundingClientRect() : null;
    return { allowed: isPptAddonAllowed(), hasStrip: !!s, activeTab: s ? detectActiveTab(s) : null, slideIdx: getSlideIdx(), config: getCfg(), barOpen: b ? b.classList.contains('ktt-open') : false, rect: r ? { top:Math.round(r.top), w:Math.round(r.width), h:Math.round(r.height) } : null };
  };

  document.addEventListener('click', e => {
    const b = e.target.closest('button, [role="tab"]');
    if (b && !b.closest('#ktt-bar, #ktt-menu, #ktt-morph-modal')) {
      const t = norm(b.textContent);
      if (PPT_TABS.includes(t)) lastTab = t;
    }
    setTimeout(syncBar, 60);
  }, true);
  document.addEventListener('mousedown', e => {
    if (!e.target.closest('#ktt-menu, #ktt-bar')) closeMenu();
  });
  document.addEventListener('keydown', e => {
    const m = document.getElementById('ktt-morph-modal');
    if (m && m.classList.contains('open')) {
      if (e.key === 'ArrowRight' || e.key === ' ') document.getElementById('kttMS2')?.click();
      if (e.key === 'ArrowLeft') document.getElementById('kttMS1')?.click();
      if (e.key === 'Escape') document.getElementById('kttMClose')?.click();
    }
  });
  window.addEventListener('resize', () => { renderedKey = ''; syncBar(); });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', syncBar);
  else syncBar();
  document.addEventListener('kaakitham:tabchange', () => { syncBar(); setTimeout(syncBar, 30); });
  document.addEventListener('kaakitham:modechange', () => { syncBar(); setTimeout(syncBar, 30); });
})();
