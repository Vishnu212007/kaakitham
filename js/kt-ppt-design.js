(() => {
  if (window.__ktdLoaded) return;
  window.__ktdLoaded = true;

  const PPT_TABS = ['Home','Insert','Design','Transitions','Animations','Slide Show'];
  const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
  const safeCssColor = v => {
    const s = String(v || '').trim();
    return /^[#a-zA-Z0-9(),.% \-_]+$/.test(s) && !/url\s*\(|expression\s*\(/i.test(s) ? s : '#64748b';
  };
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

  /* 12 PowerPoint Themes (first 9 match the visible ribbon strip) */
  const THEMES = [
    { id:'office', name:'Office', bg:'#ffffff', fg:'#0f172a', sub:'#475569', font:'"Aptos","Segoe UI",sans-serif',
      sw:['#156082','#e97132','#196b24','#0f9ed5','#a02b93','#4ea72e'], gfx:'' },
    { id:'aptos', name:'Classic Light', bg:'#ffffff', fg:'#1e293b', sub:'#475569', font:'"Calibri","Segoe UI",sans-serif',
      sw:['#0f4761','#e97132','#2563eb','#10b981','#7c3aed','#eab308'], gfx:'accent-bar' },
    { id:'facet', name:'Facet', bg:'#ffffff', fg:'#1e293b', sub:'#4d7c0f', font:'"Trebuchet MS","Segoe UI",sans-serif',
      sw:['#90c226','#54a021','#e6b91e','#e76618','#c42f1a','#4f81bd'], gfx:'facet' },
    { id:'gallery', name:'Gallery', bg:'linear-gradient(180deg,#f5f2f3 0%,#e9e2e4 82%,#d8cfd2 82%)', fg:'#292524', sub:'#78716c', font:'"Georgia","Segoe UI",serif',
      sw:['#831843','#9f1239','#a855f7','#4338ca','#2563eb','#0f766e'], gfx:'gallery' },
    { id:'blue-tile', name:'Geometric Blue', bg:'repeating-linear-gradient(45deg,#2b88b8 0 14px,#3798c9 14px 28px)', fg:'#ffffff', sub:'#e0f2fe', font:'"Segoe UI",sans-serif',
      sw:['#0284c7','#38bdf8','#06b6d4','#0d9488','#10b981','#6366f1'], gfx:'tile' },
    { id:'ion-teal', name:'Dark Teal', bg:'radial-gradient(circle at 25% 25%,#1e5c5c 0%,#0f353b 58%,#081f24 100%)', fg:'#f8fafc', sub:'#99f6e4', font:'"Segoe UI",sans-serif',
      sw:['#b01513','#ea6312','#e6b729','#6aac90','#54849a','#9e5e9b'], gfx:'ion-teal' },
    { id:'plum-glow', name:'Deep Plum', bg:'radial-gradient(circle at 22% 22%,#6d2870 0%,#3d194d 58%,#220e2e 100%)', fg:'#faf5ff', sub:'#f0abfc', font:'"Segoe UI",sans-serif',
      sw:['#e11d74','#ec4899','#f97316','#eab308','#a855f7','#38bdf8'], gfx:'plum-glow' },
    { id:'slate-min', name:'Minimal Slate', bg:'#f8fafc', fg:'#0f172a', sub:'#64748b', font:'"Segoe UI",sans-serif',
      sw:['#1d4ed8','#94a3b8','#eab308','#3b82f6','#14b8a6','#22c55e'], gfx:'' },
    { id:'wood-frame', name:'Framed Paper', bg:'#d8b36a', fg:'#1f2937', sub:'#6b7280', font:'"Georgia","Segoe UI",serif',
      sw:['#78350f','#b45309','#d97706','#65a30d','#0f766e','#334155'], gfx:'wood-frame' },
    { id:'midnight', name:'Midnight Navy', bg:'linear-gradient(135deg,#0f172a 0%,#1e3a8a 100%)', fg:'#f8fafc', sub:'#cbd5e1', font:'"Segoe UI",sans-serif',
      sw:['#38bdf8','#f59e0b','#10b981','#818cf8','#f43f5e','#a3e635'], gfx:'accent-bar' },
    { id:'sunset', name:'Warm Sunset', bg:'linear-gradient(135deg,#fff7ed 0%,#fed7aa 100%)', fg:'#431407', sub:'#9a3412', font:'"Segoe UI",sans-serif',
      sw:['#ea580c','#f97316','#eab308','#db2777','#7c3aed','#0284c7'], gfx:'facet' },
    { id:'emerald', name:'Emerald Paper', bg:'linear-gradient(135deg,#ecfdf5 0%,#d1fae5 100%)', fg:'#064e3b', sub:'#047857', font:'"Segoe UI",sans-serif',
      sw:['#059669','#10b981','#0d9488','#0284c7','#f59e0b','#6366f1'], gfx:'accent-bar' }
  ];

  const PALETTES = [
    ['Office',        ['#156082','#e97132','#196b24','#0f9ed5','#a02b93','#4ea72e']],
    ['Blue Warm',     ['#1d4ed8','#3b82f6','#f97316','#f59e0b','#0ea5e9','#64748b']],
    ['Green',         ['#15803d','#22c55e','#65a30d','#0d9488','#84cc16','#0f766e']],
    ['Red Orange',    ['#b91c1c','#ea580c','#f97316','#eab308','#f43f5e','#78350f']],
    ['Violet',        ['#6d28d9','#9333ea','#c026d3','#ec4899','#2563eb','#64748b']],
    ['Teal Gold',     ['#0f766e','#14b8a6','#d97706','#facc15','#0284c7','#475569']],
    ['High Contrast', ['#000000','#dc2626','#16a34a','#2563eb','#eab308','#9333ea']],
    ['Slate',         ['#0f172a','#334155','#475569','#64748b','#94a3b8','#ea580c']]
  ];

  const FONTS = [
    ['Aptos / Segoe UI', '"Segoe UI", system-ui, sans-serif'],
    ['Calibri Clean',    '"Calibri", "Segoe UI", sans-serif'],
    ['Georgia Editorial','"Georgia", serif'],
    ['Trebuchet Modern', '"Trebuchet MS", "Segoe UI", sans-serif'],
    ['Verdana Wide',     '"Verdana", "Segoe UI", sans-serif'],
    ['Consolas Tech',    '"Consolas", "Courier New", monospace']
  ];

  const EFFECTS = [
    ['Subtle Shadow', 'ktd-fx-subtle'],
    ['Flat Crisp',    'ktd-fx-flat'],
    ['Elevated 3D',   'ktd-fx-elev'],
    ['Warm Glow',     'ktd-fx-glow']
  ];

  const TEXTURES = [
    ['Paper Grain', 'repeating-radial-gradient(circle at 0 0,#fafaf9 0,#f5f5f4 2px,#e7e5e4 3px)'],
    ['Linen Canvas','repeating-linear-gradient(0deg,rgba(148,163,184,.16) 0 1px,transparent 1px 4px),repeating-linear-gradient(90deg,rgba(148,163,184,.16) 0 1px,transparent 1px 4px),#f8fafc'],
    ['Soft Marble', 'radial-gradient(ellipse at 20% 30%,#e2e8f0 0%,transparent 45%),radial-gradient(ellipse at 75% 70%,#cbd5e1 0%,transparent 40%),linear-gradient(125deg,#f8fafc 0%,#f1f5f9 50%,#e2e8f0 100%)'],
    ['Warm Wood',   'repeating-linear-gradient(90deg,#d6a874 0 8px,#c89660 8px 18px,#dfba8b 18px 26px)'],
    ['Blueprint',   'repeating-linear-gradient(0deg,rgba(255,255,255,.16) 0 1px,transparent 1px 20px),repeating-linear-gradient(90deg,rgba(255,255,255,.16) 0 1px,transparent 1px 20px),#1e40af'],
    ['Halftone',    'radial-gradient(#cbd5e1 1.2px,transparent 1.2px),#ffffff']
  ];

  const PATTERNS = [
    ['dots','Dots'], ['hstripe','H-Lines'], ['vstripe','V-Lines'], ['diagUp','Diag /'],
    ['diagDown','Diag \\'], ['grid','Grid'], ['cross','Cross'], ['checker','Checker']
  ];

  function patternCss(id, fg, bg) {
    if (id === 'dots')     return { css: `radial-gradient(${fg} 1.5px, transparent 1.5px), ${bg}`, size: '12px 12px' };
    if (id === 'hstripe')  return { css: `repeating-linear-gradient(0deg, ${fg} 0 2px, ${bg} 2px 10px)`, size: 'auto' };
    if (id === 'vstripe')  return { css: `repeating-linear-gradient(90deg, ${fg} 0 2px, ${bg} 2px 10px)`, size: 'auto' };
    if (id === 'diagUp')   return { css: `repeating-linear-gradient(45deg, ${fg} 0 2px, ${bg} 2px 10px)`, size: 'auto' };
    if (id === 'diagDown') return { css: `repeating-linear-gradient(-45deg, ${fg} 0 2px, ${bg} 2px 10px)`, size: 'auto' };
    if (id === 'grid')     return { css: `linear-gradient(${fg} 1px, transparent 1px), linear-gradient(90deg, ${fg} 1px, transparent 1px), ${bg}`, size: '18px 18px' };
    if (id === 'cross')    return { css: `repeating-linear-gradient(45deg, ${fg} 0 1px, transparent 1px 9px), repeating-linear-gradient(-45deg, ${fg} 0 1px, ${bg} 1px 9px)`, size: 'auto' };
    return { css: `conic-gradient(${fg} 90deg, ${bg} 90deg 180deg, ${fg} 180deg 270deg, ${bg} 270deg)`, size: '18px 18px' };
  }

  function themeGfxHtml(gfx, sw) {
    const c1 = sw[0] || '#54a021', c2 = sw[1] || '#90c226';
    if (gfx === 'facet') {
      return `<svg viewBox="0 0 100 56" preserveAspectRatio="none" style="width:100%;height:100%"><polygon points="78,0 100,0 100,44" fill="${c1}" opacity=".85"/><polygon points="86,0 100,0 100,26" fill="${c2}" opacity=".9"/><polygon points="94,34 100,20 100,56 76,56" fill="${c2}" opacity=".62"/></svg>`;
    }
    if (gfx === 'gallery') {
      return `<div style="position:absolute;left:0;right:0;bottom:0;height:14%;background:repeating-linear-gradient(90deg,#9c7b59 0 36px,#8b6c4c 36px 70px);border-top:2px solid rgba(255,255,255,.45)"></div><div style="position:absolute;left:8%;right:8%;top:42%;height:2px;background:rgba(159,18,57,.28)"></div>`;
    }
    if (gfx === 'ion-teal') {
      return `<div style="position:absolute;top:0;right:4%;width:3.2%;height:9%;background:#e11d48"></div><div style="position:absolute;bottom:0;left:0;right:0;height:2px;background:rgba(106,172,144,.4)"></div>`;
    }
    if (gfx === 'plum-glow') {
      return `<div style="position:absolute;top:0;right:4%;width:3.2%;height:9%;background:#ec4899"></div><div style="position:absolute;right:-6%;bottom:-14%;width:32%;height:60%;border-radius:50%;background:radial-gradient(circle,rgba(236,72,153,.28),transparent 70%)"></div>`;
    }
    if (gfx === 'wood-frame') {
      return `<div style="position:absolute;inset:6% 5%;background:#ffffff;border:1px solid rgba(120,53,15,.22);box-shadow:0 4px 14px rgba(0,0,0,.18)"></div><div style="position:absolute;right:5%;top:6%;bottom:6%;width:1.4%;background:${c2};opacity:.55"></div>`;
    }
    if (gfx === 'accent-bar') {
      return `<div style="position:absolute;left:0;top:0;bottom:0;width:1.2%;background:${c1}"></div><div style="position:absolute;left:1.2%;top:0;bottom:0;width:0.5%;background:${c2}"></div>`;
    }
    if (gfx === 'tile') {
      return `<div style="position:absolute;inset:0;background:radial-gradient(circle,rgba(255,255,255,.16) 16%,transparent 17%);background-size:26px 26px"></div>`;
    }
    return '';
  }

  const state = {
    themeIdx: 0,
    themeOffset: 0,
    variantIdx: 0,
    palette: [...THEMES[0].sw],
    font: THEMES[0].font,
    effect: 'ktd-fx-subtle',
    collapsed: false,
    bg: {
      mode: 'solid',
      solidColor: '#ffffff',
      gradType: 'linear',
      gradAngle: 135,
      grad1: '#ffffff',
      grad2: '#dbeafe',
      grad3On: false,
      grad3: '#fed7aa',
      imgUrl: '',
      imgFit: 'cover',
      texIdx: -1,
      patId: 'dots',
      patFg: '#94a3b8',
      patBg: '#ffffff',
      transparency: 0,
      hideGfx: false
    },
    size: { mode: '16:9', w: 13.333, h: 7.5, unit: 'in' }
  };
  let renderedKey = '';
  let lastTab = 'Home';
  let activeMenuBtn = null;
  let shiftedTarget = null;

  function toast(msg) {
    let t = document.getElementById('ktd-toast');
    if (!t) { t = document.createElement('div'); t.id = 'ktd-toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(t._tm); t._tm = setTimeout(() => t.classList.remove('show'), 2200);
  }

  function getAllCards() {
    const eds = Array.from(document.querySelectorAll('.page-editable'));
    const cards = eds.map(ed => ed.closest('.doc-page, .page-card, .slide-card, .slide-canvas, .page-wrapper, .page') || ed.parentElement).filter(Boolean);
    return Array.from(new Set(cards));
  }
  function getActiveCard() {
    const active = document.querySelector('.doc-page.active-page, .page-card.active, .slide.active, .page.active');
    if (active && isVis(active)) return active;
    return getAllCards().find(isVis) || getAllCards()[0] || null;
  }

  function ensureBgLayer(card) {
    if (!card) return null;
    if (getComputedStyle(card).position === 'static') card.style.position = 'relative';
    card.classList.add('ktd-has-bg');
    if (!card.dataset.ktdOrigBg) card.dataset.ktdOrigBg = card.style.background || '';
    card.style.background = 'transparent';
    const ed = card.querySelector('.page-editable');
    if (ed && getComputedStyle(ed).position === 'static') ed.classList.add('ktd-fg');
    let layer = card.querySelector(':scope > .ktd-bg-layer');
    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'ktd-bg-layer';
      layer.innerHTML = `<div class="ktd-bg-fill"></div><div class="ktd-theme-gfx"></div>`;
      card.insertBefore(layer, card.firstChild);
    }
    return layer;
  }

  function getVariantsForTheme(t) {
    return [
      { id:0, bg: t.bg.includes('gradient') && /^#0|^#1|^#2|^#3/.test(t.fg) ? '#ffffff' : t.bg, fg: t.fg, sw: t.sw, label: 'Variant 1 (Default)' },
      { id:1, bg: t.bg.includes('#0') || t.bg.includes('#1') || t.bg.includes('#220') ? '#f8fafc' : '#f1f5f9', fg: '#0f172a', sw: ['#15803d','#0f766e','#0284c7','#2563eb','#7c3aed','#db2777'], label: 'Variant 2 (Cool Light)' },
      { id:2, bg: '#070b12', fg: '#f8fafc', sw: ['#0f766e','#f97316','#38bdf8','#a855f7','#eab308','#22c55e'], label: 'Variant 3 (Midnight Warm)' },
      { id:3, bg: '#071412', fg: '#f8fafc', sw: ['#22c55e','#14b8a6','#0ea5e9','#6366f1','#a855f7','#f43f5e'], label: 'Variant 4 (Dark Emerald)' }
    ];
  }

  function applyThemeToCards(allSlides) {
    const t = THEMES[state.themeIdx] || THEMES[0];
    const vars = getVariantsForTheme(t);
    const v = vars[state.variantIdx] || vars[0];
    const activeBg = state.variantIdx === 0 ? t.bg : v.bg;
    const activeFg = state.variantIdx === 0 ? t.fg : v.fg;
    state.palette = [...v.sw];
    state.font = t.font;

    const cards = allSlides ? getAllCards() : [getActiveCard()].filter(Boolean);
    cards.forEach(card => {
      const layer = ensureBgLayer(card);
      if (!layer) return;
      const fill = layer.querySelector('.ktd-bg-fill');
      const gfx  = layer.querySelector('.ktd-theme-gfx');
      fill.style.background = activeBg;
      fill.style.backgroundSize = '';
      fill.style.opacity = '1';
      gfx.innerHTML = themeGfxHtml(t.gfx, state.palette);
      card.classList.remove('ktd-fx-subtle','ktd-fx-flat','ktd-fx-elev','ktd-fx-glow');
      card.classList.add(state.effect);
      card.classList.toggle('ktd-hide-gfx', !!state.bg.hideGfx);
      const ed = card.querySelector('.page-editable');
      if (ed) {
        ed.style.color = activeFg;
        ed.style.fontFamily = state.font;
      }
      card.style.setProperty('--ktd-accent', state.palette[0] || '#ea580c');
      card.style.setProperty('--ktd-accent-2', state.palette[1] || '#2563eb');
    });
    if (activeBg.startsWith('#')) state.bg.solidColor = activeBg;
    syncPaneFields();
    renderRibbonContents();
  }

  function applyBgToCards(allSlides) {
    const b = state.bg;
    const cards = allSlides ? getAllCards() : [getActiveCard()].filter(Boolean);
    cards.forEach(card => {
      const layer = ensureBgLayer(card);
      if (!layer) return;
      const fill = layer.querySelector('.ktd-bg-fill');
      fill.style.opacity = String(Math.max(0.08, 1 - (Number(b.transparency) || 0) / 100));
      fill.style.backgroundRepeat = 'repeat';
      fill.style.backgroundPosition = 'center';
      fill.style.backgroundSize = 'auto';

      if (b.mode === 'solid') {
        fill.style.background = b.solidColor || '#ffffff';
      } else if (b.mode === 'gradient') {
        const stops = b.grad3On ? `${b.grad1}, ${b.grad2}, ${b.grad3}` : `${b.grad1}, ${b.grad2}`;
        fill.style.background = b.gradType === 'radial'
          ? `radial-gradient(circle, ${stops})`
          : `linear-gradient(${Number(b.gradAngle) || 135}deg, ${stops})`;
      } else if (b.mode === 'image') {
        if (b.texIdx >= 0 && TEXTURES[b.texIdx]) {
          fill.style.background = TEXTURES[b.texIdx][1];
          if (TEXTURES[b.texIdx][0] === 'Halftone') fill.style.backgroundSize = '12px 12px';
        } else {
          const u = safeUrl(b.imgUrl, true);
          if (u) {
            fill.style.background = `url("${u.replace(/"/g, '%22')}")`;
            fill.style.backgroundPosition = 'center';
            fill.style.backgroundRepeat = b.imgFit === 'tile' ? 'repeat' : 'no-repeat';
            fill.style.backgroundSize = b.imgFit === 'tile' ? '220px auto' : b.imgFit;
          }
        }
      } else if (b.mode === 'pattern') {
        const p = patternCss(b.patId, b.patFg, b.patBg);
        fill.style.background = p.css;
        fill.style.backgroundSize = p.size;
      }
      card.classList.toggle('ktd-hide-gfx', !!b.hideGfx);
    });
  }

  function resetBackground(allSlides) {
    const cards = allSlides ? getAllCards() : [getActiveCard()].filter(Boolean);
    cards.forEach(card => {
      const layer = card.querySelector(':scope > .ktd-bg-layer');
      if (layer) layer.remove();
      card.style.background = card.dataset.ktdOrigBg || '';
      delete card.dataset.ktdOrigBg;
      card.classList.remove('ktd-has-bg','ktd-hide-gfx');
    });
    state.bg.transparency = 0; state.bg.hideGfx = false; state.bg.mode = 'solid';
    syncPaneFields();
    toast(allSlides ? 'Reset all backgrounds' : 'Background reset');
  }

  function applySlideSize(mode, w, h, unit, allSlides = true) {
    state.size = { mode, w: Number(w) || 13.333, h: Number(h) || 7.5, unit: unit || 'in' };
    const ratio = state.size.w / Math.max(0.1, state.size.h);
    const cards = allSlides ? getAllCards() : [getActiveCard()].filter(Boolean);
    cards.forEach(card => {
      card.style.aspectRatio = `${state.size.w} / ${state.size.h}`;
      if (Math.abs(ratio - 4 / 3) < 0.08) {
        card.style.maxWidth = '760px'; card.style.marginLeft = 'auto'; card.style.marginRight = 'auto';
      } else if (ratio < 1) {
        card.style.maxWidth = '500px'; card.style.marginLeft = 'auto'; card.style.marginRight = 'auto';
      } else {
        card.style.maxWidth = '';
      }
    });
    toast(`Slide size: ${mode} (${state.size.w} x ${state.size.h} ${state.size.unit})`);
  }

  /* Dropdown & Modal */
  function closeMenu() {
    const m = document.getElementById('ktd-menu');
    if (m) m.classList.remove('open');
    activeMenuBtn = null;
  }
  function openMenu(anchor, builder) {
    let m = document.getElementById('ktd-menu');
    if (!m) { m = document.createElement('div'); m.id = 'ktd-menu'; document.body.appendChild(m); }
    if (activeMenuBtn === anchor && m.classList.contains('open')) { closeMenu(); return; }
    m.innerHTML = ''; builder(m);
    const r = anchor.getBoundingClientRect();
    m.style.left = Math.min(window.innerWidth - 245, Math.max(8, r.left)) + 'px';
    m.style.top = Math.min(window.innerHeight - 120, r.bottom + 4) + 'px';
    m.classList.add('open'); activeMenuBtn = anchor;
  }
  function addMi(m, label, fn, rightHtml = '') {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'ktd-mi';
    b.innerHTML = `<span>${label}</span>${rightHtml ? `<span style="display:inline-flex;align-items:center;font-size:10px;color:#64748b">${rightHtml}</span>` : ''}`;
    b.onmousedown = e => e.preventDefault();
    b.onclick = () => { closeMenu(); fn(); };
    m.appendChild(b);
  }
  const addMhdr = (m, t) => { const d = document.createElement('div'); d.className = 'ktd-mhdr'; d.textContent = t; m.appendChild(d); };
  const addMsep = m => { const d = document.createElement('div'); d.className = 'ktd-msep'; m.appendChild(d); };

  function openSizeModal() {
    let mod = document.getElementById('ktd-modal');
    if (!mod) { mod = document.createElement('div'); mod.id = 'ktd-modal'; document.body.appendChild(mod); }
    mod.innerHTML = `
      <div class="ktd-mcard">
        <div class="ktd-phdr"><span>Slide Size</span><button class="ktd-btn-sm" id="ktdSzX">X</button></div>
        <div class="ktd-pbody">
          <label class="ktd-field">Slides sized for
            <select class="ktd-sel" id="ktdSzPre">
              <option value="16:9">Widescreen (16:9)</option>
              <option value="4:3">Standard (4:3)</option>
              <option value="a4">A4 Paper (29.7 x 21 cm)</option>
              <option value="letter">Letter (11 x 8.5 in)</option>
              <option value="banner">Banner (8 x 1 in)</option>
              <option value="custom">Custom</option>
            </select>
          </label>
          <div class="ktd-prow">
            <label class="ktd-field" style="flex:1">Width <input type="number" step="0.1" class="ktd-in" id="ktdSzW" value="${state.size.w}" /></label>
            <label class="ktd-field" style="flex:1">Height <input type="number" step="0.1" class="ktd-in" id="ktdSzH" value="${state.size.h}" /></label>
            <label class="ktd-field" style="width:68px">Unit <select class="ktd-sel" id="ktdSzU"><option value="in">in</option><option value="cm">cm</option><option value="px">px</option></select></label>
          </div>
          <div class="ktd-prow">
            <label style="display:flex;gap:5px;align-items:center"><input type="radio" name="ktdOri" value="land" checked/> Landscape</label>
            <label style="display:flex;gap:5px;align-items:center"><input type="radio" name="ktdOri" value="port"/> Portrait</label>
          </div>
          <div class="ktd-prow">
            <button class="ktd-pbtn" id="ktdSzOne">Current Slide</button>
            <button class="ktd-pbtn primary" id="ktdSzAll">Apply to All</button>
          </div>
        </div>
      </div>`;
    mod.classList.add('open');
    document.getElementById('ktdSzU').value = state.size.unit;
    const pre = document.getElementById('ktdSzPre');
    pre.onchange = () => {
      const m = { '16:9':[13.333,7.5,'in'], '4:3':[10,7.5,'in'], 'a4':[29.7,21,'cm'], 'letter':[11,8.5,'in'], 'banner':[8,1,'in'] }[pre.value];
      if (m) { document.getElementById('ktdSzW').value = m[0]; document.getElementById('ktdSzH').value = m[1]; document.getElementById('ktdSzU').value = m[2]; }
    };
    const commit = all => {
      let w = parseFloat(document.getElementById('ktdSzW').value) || 13.333;
      let h = parseFloat(document.getElementById('ktdSzH').value) || 7.5;
      const u = document.getElementById('ktdSzU').value;
      const isPort = mod.querySelector('input[name="ktdOri"]:checked')?.value === 'port';
      if (isPort && w > h) [w, h] = [h, w];
      if (!isPort && h > w) [w, h] = [h, w];
      applySlideSize(pre.value, w, h, u, all);
      mod.classList.remove('open');
    };
    document.getElementById('ktdSzX').onclick = () => mod.classList.remove('open');
    document.getElementById('ktdSzOne').onclick = () => commit(false);
    document.getElementById('ktdSzAll').onclick = () => commit(true);
    mod.onclick = e => { if (e.target === mod) mod.classList.remove('open'); };
  }

  /* Format Background Pane */
  function buildPane() {
    let p = document.getElementById('ktd-pane');
    if (p) return p;
    p = document.createElement('aside');
    p.id = 'ktd-pane';
    p.innerHTML = `
      <div class="ktd-phdr"><span>Format Background</span><button class="ktd-btn-sm" id="ktdPaneX">X</button></div>
      <div class="ktd-pbody">
        <div class="ktd-radio-list">
          <label><input type="radio" name="ktdBgMode" value="solid"/> Solid fill</label>
          <label><input type="radio" name="ktdBgMode" value="gradient"/> Gradient fill</label>
          <label><input type="radio" name="ktdBgMode" value="image"/> Picture or texture fill</label>
          <label><input type="radio" name="ktdBgMode" value="pattern"/> Pattern fill</label>
        </div>

        <div class="ktd-sec-box" id="ktdSecSolid">
          <div class="ktd-prow"><span style="flex:1;font-weight:600">Color</span><input type="color" class="ktd-color" id="ktdSolidCol"/></div>
        </div>

        <div class="ktd-sec-box" id="ktdSecGrad" style="display:none">
          <label class="ktd-field">Type <select class="ktd-sel" id="ktdGradType"><option value="linear">Linear</option><option value="radial">Radial</option></select></label>
          <label class="ktd-field">Angle (<span id="ktdGradAngLbl">135</span> deg) <input type="range" min="0" max="360" id="ktdGradAng"/></label>
          <div class="ktd-prow">
            <label class="ktd-field" style="flex:1">Stop 1 <input type="color" class="ktd-color" style="width:100%" id="ktdGrad1"/></label>
            <label class="ktd-field" style="flex:1">Stop 2 <input type="color" class="ktd-color" style="width:100%" id="ktdGrad2"/></label>
            <label class="ktd-field" style="flex:1">Stop 3 <input type="color" class="ktd-color" style="width:100%" id="ktdGrad3"/></label>
          </div>
          <label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="ktdGrad3On"/> Enable 3rd stop</label>
          <div class="ktd-bg-grid" id="ktdGradPresets"></div>
        </div>

        <div class="ktd-sec-box" id="ktdSecImg" style="display:none">
          <div class="ktd-prow">
            <button type="button" class="ktd-pbtn" id="ktdImgFileBtn">Insert File...</button>
            <select class="ktd-sel" id="ktdImgFit" style="width:94px"><option value="cover">Cover</option><option value="contain">Contain</option><option value="tile">Tile</option></select>
          </div>
          <input class="ktd-in" id="ktdImgUrl" placeholder="Or paste https:// image URL"/>
          <div class="ktd-field">Built-in Textures<div class="ktd-pat-grid" id="ktdTexGrid"></div></div>
        </div>

        <div class="ktd-sec-box" id="ktdSecPat" style="display:none">
          <div class="ktd-pat-grid" id="ktdPatGrid"></div>
          <div class="ktd-prow">
            <label class="ktd-field" style="flex:1">Foreground <input type="color" class="ktd-color" style="width:100%" id="ktdPatFg"/></label>
            <label class="ktd-field" style="flex:1">Background <input type="color" class="ktd-color" style="width:100%" id="ktdPatBg"/></label>
          </div>
        </div>

        <div class="ktd-sec-box">
          <label class="ktd-field">Transparency (<span id="ktdTrLbl">0</span>%) <input type="range" min="0" max="90" id="ktdBgTrans"/></label>
          <label style="display:flex;gap:6px;align-items:center;font-weight:600"><input type="checkbox" id="ktdHideGfx"/> Hide background graphics</label>
        </div>
      </div>
      <div class="ktd-pfoot">
        <button type="button" class="ktd-pbtn" id="ktdBgReset">Reset</button>
        <button type="button" class="ktd-pbtn primary" id="ktdBgAll">Apply to All</button>
      </div>`;
    document.body.appendChild(p);

    const gp = document.getElementById('ktdGradPresets');
    [['#ffffff','#dbeafe'],['#0f172a','#1e3a8a'],['#fff7ed','#fed7aa'],['#ecfdf5','#a7f3d0'],['#4c1d95','#db2777'],['#134e4a','#0f766e'],['#fef9c3','#fdba74'],['#1e293b','#475569']].forEach(([a, b]) => {
      const d = document.createElement('button'); d.type = 'button'; d.className = 'ktd-bg-tile';
      d.style.background = `linear-gradient(135deg,${a},${b})`;
      d.onclick = () => { state.bg.mode = 'gradient'; state.bg.grad1 = a; state.bg.grad2 = b; state.bg.grad3On = false; syncPaneFields(); applyBgToCards(false); };
      gp.appendChild(d);
    });
    const tg = document.getElementById('ktdTexGrid');
    TEXTURES.forEach(([name, css], i) => {
      const d = document.createElement('button'); d.type = 'button'; d.className = 'ktd-pat-btn'; d.title = name;
      d.style.background = css; if (name === 'Halftone') d.style.backgroundSize = '8px 8px';
      d.onclick = () => { state.bg.texIdx = i; state.bg.imgUrl = ''; state.bg.mode = 'image'; syncPaneFields(); applyBgToCards(false); };
      tg.appendChild(d);
    });
    const pg = document.getElementById('ktdPatGrid');
    PATTERNS.forEach(([id, lbl]) => {
      const d = document.createElement('button'); d.type = 'button'; d.className = 'ktd-pat-btn'; d.dataset.pat = id; d.title = lbl;
      const pc = patternCss(id, '#64748b', '#ffffff');
      d.style.background = pc.css; d.style.backgroundSize = pc.size;
      d.onclick = () => { state.bg.patId = id; state.bg.mode = 'pattern'; syncPaneFields(); applyBgToCards(false); };
      pg.appendChild(d);
    });

    document.getElementById('ktdPaneX').onclick = () => p.classList.remove('open');
    p.querySelectorAll('input[name="ktdBgMode"]').forEach(r => r.onchange = () => { state.bg.mode = r.value; syncPaneFields(); applyBgToCards(false); });
    document.getElementById('ktdSolidCol').oninput = e => { state.bg.solidColor = e.target.value; applyBgToCards(false); };
    document.getElementById('ktdGradType').onchange = e => { state.bg.gradType = e.target.value; applyBgToCards(false); };
    document.getElementById('ktdGradAng').oninput = e => { state.bg.gradAngle = Number(e.target.value); document.getElementById('ktdGradAngLbl').textContent = e.target.value; applyBgToCards(false); };
    document.getElementById('ktdGrad1').oninput = e => { state.bg.grad1 = e.target.value; applyBgToCards(false); };
    document.getElementById('ktdGrad2').oninput = e => { state.bg.grad2 = e.target.value; applyBgToCards(false); };
    document.getElementById('ktdGrad3').oninput = e => { state.bg.grad3 = e.target.value; applyBgToCards(false); };
    document.getElementById('ktdGrad3On').onchange = e => { state.bg.grad3On = e.target.checked; applyBgToCards(false); };
    document.getElementById('ktdImgFit').onchange = e => { state.bg.imgFit = e.target.value; applyBgToCards(false); };
    document.getElementById('ktdImgUrl').onchange = e => { state.bg.texIdx = -1; state.bg.imgUrl = e.target.value.trim(); applyBgToCards(false); };
    document.getElementById('ktdImgFileBtn').onclick = () => {
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
      inp.onchange = () => {
        if (!inp.files || !inp.files[0]) return;
        const r = new FileReader();
        r.onload = () => { state.bg.texIdx = -1; state.bg.imgUrl = r.result; state.bg.mode = 'image'; syncPaneFields(); applyBgToCards(false); };
        r.readAsDataURL(inp.files[0]);
      };
      inp.click();
    };
    document.getElementById('ktdPatFg').oninput = e => { state.bg.patFg = e.target.value; applyBgToCards(false); };
    document.getElementById('ktdPatBg').oninput = e => { state.bg.patBg = e.target.value; applyBgToCards(false); };
    document.getElementById('ktdBgTrans').oninput = e => { state.bg.transparency = Number(e.target.value); document.getElementById('ktdTrLbl').textContent = e.target.value; applyBgToCards(false); };
    document.getElementById('ktdHideGfx').onchange = e => { state.bg.hideGfx = e.target.checked; applyBgToCards(false); };
    document.getElementById('ktdBgAll').onclick = () => { applyBgToCards(true); toast('Background applied to all slides'); };
    document.getElementById('ktdBgReset').onclick = () => resetBackground(false);
    syncPaneFields();
    return p;
  }

  function syncPaneFields() {
    const p = document.getElementById('ktd-pane'); if (!p) return;
    const b = state.bg;
    p.querySelectorAll('input[name="ktdBgMode"]').forEach(r => { r.checked = r.value === b.mode; });
    document.getElementById('ktdSecSolid').style.display = b.mode === 'solid' ? 'grid' : 'none';
    document.getElementById('ktdSecGrad').style.display  = b.mode === 'gradient' ? 'grid' : 'none';
    document.getElementById('ktdSecImg').style.display   = b.mode === 'image' ? 'grid' : 'none';
    document.getElementById('ktdSecPat').style.display   = b.mode === 'pattern' ? 'grid' : 'none';
    document.getElementById('ktdSolidCol').value = /^#[0-9a-f]{6}$/i.test(b.solidColor) ? b.solidColor : '#ffffff';
    document.getElementById('ktdGradType').value = b.gradType;
    document.getElementById('ktdGradAng').value = b.gradAngle;
    document.getElementById('ktdGradAngLbl').textContent = b.gradAngle;
    document.getElementById('ktdGrad1').value = b.grad1;
    document.getElementById('ktdGrad2').value = b.grad2;
    document.getElementById('ktdGrad3').value = b.grad3;
    document.getElementById('ktdGrad3On').checked = b.grad3On;
    document.getElementById('ktdImgFit').value = b.imgFit;
    document.getElementById('ktdPatFg').value = b.patFg;
    document.getElementById('ktdPatBg').value = b.patBg;
    document.getElementById('ktdBgTrans').value = b.transparency;
    document.getElementById('ktdTrLbl').textContent = b.transparency;
    document.getElementById('ktdHideGfx').checked = b.hideGfx;
    p.querySelectorAll('#ktdPatGrid .ktd-pat-btn').forEach(x => x.classList.toggle('active', x.dataset.pat === b.patId));
  }

  /* Ribbon UI */
  function makeThemeCard(t, idx, isActive) {
    const c = document.createElement('button');
    c.type = 'button';
    c.className = 'ktd-card' + (isActive ? ' ktd-active' : '');
    c.title = t.name;
    c.style.background = t.bg;
    c.style.color = t.fg;
    c.style.fontFamily = t.font;
    c.innerHTML = `<div class="ktd-theme-gfx">${themeGfxHtml(t.gfx, (t.sw || []).map(safeCssColor))}</div><span class="ktd-card-aa">Aa</span><span class="ktd-card-sw">${(t.sw || []).map(s => `<i style="background:${safeCssColor(s)}"></i>`).join('')}</span>`;
    c.onmousedown = e => e.preventDefault();
    c.onclick = () => {
      state.themeIdx = idx;
      state.variantIdx = 0;
      applyThemeToCards(true);
      toast(`Theme applied: ${t.name}`);
    };
    return c;
  }

  function renderRibbonContents() {
    const bar = document.getElementById('ktd-bar');
    if (!bar) return;
    bar.innerHTML = '';
    bar.classList.toggle('ktd-collapsed', state.collapsed);
    if (state.collapsed) {
      const sp = document.createElement('span');
      sp.style.cssText = 'font-size:11px;font-weight:700;color:#64748b';
      sp.textContent = 'MS PowerPoint Design Tools (hidden)';
      bar.appendChild(sp);
      const edge = document.createElement('div'); edge.className = 'ktd-edge';
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'ktd-btn-sm'; btn.textContent = 'Show +';
      btn.onclick = () => { state.collapsed = false; renderedKey = ''; renderRibbonContents(); syncBar(); };
      edge.appendChild(btn); bar.appendChild(edge);
      return;
    }

    // 1. THEMES
    const tGrp = document.createElement('div'); tGrp.className = 'ktd-grp';
    const tRow = document.createElement('div'); tRow.className = 'ktd-row';
    const tGal = document.createElement('div'); tGal.className = 'ktd-gallery';
    const maxOff = Math.max(0, THEMES.length - 9);
    THEMES.slice(state.themeOffset, state.themeOffset + 9).forEach((t, k) =>
      tGal.appendChild(makeThemeCard(t, state.themeOffset + k, state.themeIdx === state.themeOffset + k))
    );
    const tNav = document.createElement('div'); tNav.className = 'ktd-gnav';
    const tUp = document.createElement('button'); tUp.innerHTML = '▲'; tUp.title = 'Previous themes';
    tUp.onclick = () => { state.themeOffset = Math.max(0, state.themeOffset - 3); renderRibbonContents(); };
    const tDn = document.createElement('button'); tDn.innerHTML = '▼'; tDn.title = 'More themes';
    tDn.onclick = () => { state.themeOffset = Math.min(maxOff, state.themeOffset + 3); renderRibbonContents(); };
    const tMr = document.createElement('button'); tMr.innerHTML = '▾'; tMr.title = 'Theme options';
    tMr.onclick = () => openMenu(tMr, m => {
      addMhdr(m, 'Apply Active Theme');
      addMi(m, 'Apply to All Slides', () => { applyThemeToCards(true); toast('Theme applied to all'); });
      addMi(m, 'Apply to This Slide Only', () => { applyThemeToCards(false); toast('Theme applied to current slide'); });
      addMsep(m); addMhdr(m, 'Custom Themes');
      addMi(m, 'Save Current Theme (.json)', () => {
        const blob = new Blob([JSON.stringify({ theme: THEMES[state.themeIdx], variantIdx: state.variantIdx, palette: state.palette, font: state.font, effect: state.effect, bg: state.bg }, null, 2)], { type: 'application/json' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'kaakitham-theme.json'; a.click();
      });
      addMi(m, 'Browse for Theme (.json)...', () => {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json';
        inp.onchange = () => {
          if (!inp.files || !inp.files[0]) return;
          inp.files[0].text().then(txt => {
            try {
              const d = JSON.parse(txt);
              if (d.theme && typeof d.theme.bg === 'string') {
                const cleanSw = Array.isArray(d.theme.sw) ? d.theme.sw.slice(0, 6).map(safeCssColor) : ['#156082', '#e97132', '#196b24', '#0f9ed5', '#a02b93', '#4ea72e'];
                THEMES.push({
                  id: String(d.theme.id || `custom-${Date.now()}`).replace(/[^\w-]/g, ''),
                  name: norm(d.theme.name || 'Custom Theme').slice(0, 48),
                  bg: safeCssColor(d.theme.bg),
                  fg: safeCssColor(d.theme.fg || '#0f172a'),
                  sub: safeCssColor(d.theme.sub || '#475569'),
                  font: String(d.theme.font || 'sans-serif').replace(/[<>;"']/g, ''),
                  sw: cleanSw,
                  gfx: ''
                });
                state.themeIdx = THEMES.length - 1;
                state.variantIdx = Number.isInteger(d.variantIdx) ? Math.max(0, Math.min(3, d.variantIdx)) : 0;
              }
              if (d.bg) Object.assign(state.bg, d.bg);
              applyThemeToCards(true);
              if (d.bg) applyBgToCards(true);
              toast('Custom theme loaded');
            } catch { toast('Invalid theme JSON.'); }
          });
        };
        inp.click();
      });
      addMsep(m);
      addMi(m, 'Reset to Office Theme', () => { state.themeIdx = 0; state.variantIdx = 0; applyThemeToCards(true); toast('Reset to Office theme'); });
    });
    tNav.append(tUp, tDn, tMr); tGal.appendChild(tNav); tRow.appendChild(tGal);
    const tLbl = document.createElement('div'); tLbl.className = 'ktd-lbl'; tLbl.textContent = 'Themes';
    tGrp.append(tRow, tLbl);

    // 2. VARIANTS
    const vGrp = document.createElement('div'); vGrp.className = 'ktd-grp';
    const vRow = document.createElement('div'); vRow.className = 'ktd-row';
    const vGal = document.createElement('div'); vGal.className = 'ktd-gallery';
    const curT = THEMES[state.themeIdx] || THEMES[0];
    getVariantsForTheme(curT).forEach((v, i) => {
      const c = document.createElement('button');
      c.type = 'button';
      c.className = 'ktd-card' + (state.variantIdx === i ? ' ktd-active' : '');
      c.title = v.label;
      c.style.background = v.bg;
      c.innerHTML = `<span class="ktd-card-aa" style="font-size:10px;opacity:0">A</span><span class="ktd-card-sw">${(v.sw || []).map(s => `<i style="background:${safeCssColor(s)}"></i>`).join('')}</span>`;
      c.onmousedown = e => e.preventDefault();
      c.onclick = () => { state.variantIdx = i; applyThemeToCards(true); toast(v.label); };
      vGal.appendChild(c);
    });
    const vNav = document.createElement('div'); vNav.className = 'ktd-gnav';
    const vUp = document.createElement('button'); vUp.innerHTML = '▲'; vUp.onclick = () => { state.variantIdx = (state.variantIdx + 3) % 4; applyThemeToCards(true); };
    const vDn = document.createElement('button'); vDn.innerHTML = '▼'; vDn.onclick = () => { state.variantIdx = (state.variantIdx + 1) % 4; applyThemeToCards(true); };
    const vMr = document.createElement('button'); vMr.innerHTML = '▾'; vMr.title = 'Colors, Fonts, Effects, Background Styles';
    vMr.onclick = () => openMenu(vMr, m => {
      addMhdr(m, 'Colors');
      PALETTES.forEach(([name, arr]) => addMi(m, name, () => {
        state.palette = [...arr];
        getAllCards().forEach(card => {
          card.style.setProperty('--ktd-accent', arr[0]);
          card.style.setProperty('--ktd-accent-2', arr[1]);
          const gfx = card.querySelector('.ktd-theme-gfx');
          if (gfx) gfx.innerHTML = themeGfxHtml(curT.gfx, arr);
        });
        toast('Palette: ' + name);
      }, `<span class="ktd-pal-dots">${arr.slice(0,5).map(x => `<i style="background:${x}"></i>`).join('')}</span>`));
      addMsep(m); addMhdr(m, 'Fonts');
      FONTS.forEach(([name, css]) => addMi(m, name, () => {
        state.font = css;
        getAllCards().forEach(c => { const ed = c.querySelector('.page-editable'); if (ed) ed.style.fontFamily = css; });
        toast('Font pairing: ' + name);
      }));
      addMsep(m); addMhdr(m, 'Effects');
      EFFECTS.forEach(([name, cls]) => addMi(m, name, () => {
        state.effect = cls;
        getAllCards().forEach(c => { c.classList.remove('ktd-fx-subtle','ktd-fx-flat','ktd-fx-elev','ktd-fx-glow'); c.classList.add(cls); });
        toast('Effects: ' + name);
      }));
      addMsep(m); addMhdr(m, 'Background Styles');
      const g = document.createElement('div'); g.className = 'ktd-bg-grid';
      ['#ffffff','#f1f5f9','#e2e8f0','#cbd5e1','#dbeafe','#fef3c7','#dcfce7','#fce7f3','#334155','#1e293b','#0f172a','#020617'].forEach(col => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'ktd-bg-tile'; b.style.background = col;
        b.onclick = () => {
          closeMenu(); state.bg.mode = 'solid'; state.bg.solidColor = col; applyBgToCards(true);
          const isDark = ['#334155','#1e293b','#0f172a','#020617'].includes(col);
          getAllCards().forEach(c => { const ed = c.querySelector('.page-editable'); if (ed) ed.style.color = isDark ? '#f8fafc' : '#0f172a'; });
          syncPaneFields();
        };
        g.appendChild(b);
      });
      m.appendChild(g);
    });
    vNav.append(vUp, vDn, vMr); vGal.appendChild(vNav); vRow.appendChild(vGal);
    const vLbl = document.createElement('div'); vLbl.className = 'ktd-lbl'; vLbl.textContent = 'Variants';
    vGrp.append(vRow, vLbl);

    // 3. CUSTOMIZE
    const cGrp = document.createElement('div'); cGrp.className = 'ktd-grp';
    const cRow = document.createElement('div'); cRow.className = 'ktd-row';
    const szBtn = document.createElement('button'); szBtn.type = 'button'; szBtn.className = 'ktd-btn';
    szBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="#156082" stroke-width="1.8"><rect x="3" y="6" width="18" height="12" rx="1.5" fill="#e0f2fe"/><path d="M8 10H6v2M16 14h2v-2"/></svg><span>Slide<br>Size ▾</span>`;
    szBtn.onclick = () => openMenu(szBtn, m => {
      addMi(m, 'Standard (4:3)', () => applySlideSize('4:3', 10, 7.5, 'in', true));
      addMi(m, 'Widescreen (16:9)', () => applySlideSize('16:9', 13.333, 7.5, 'in', true));
      addMsep(m);
      addMi(m, 'Custom Slide Size...', openSizeModal);
    });

    const fbBtn = document.createElement('button'); fbBtn.type = 'button'; fbBtn.className = 'ktd-btn';
    if (document.getElementById('ktd-pane')?.classList.contains('open')) fbBtn.classList.add('ktd-active');
    fbBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="#1e293b" stroke-width="1.6"><path d="M6 3h9l4 4v14H6z" fill="#f8fafc"/><path d="M12 10l5 5-5 4-3-3z" fill="#93c5fd" stroke="#156082"/></svg><span>Format<br>Background</span>`;
    fbBtn.onclick = () => {
      const pane = buildPane();
      const open = pane.classList.toggle('open');
      fbBtn.classList.toggle('ktd-active', open);
    };
    cRow.append(szBtn, fbBtn);
    const cLbl = document.createElement('div'); cLbl.className = 'ktd-lbl'; cLbl.textContent = 'Customize';
    cGrp.append(cRow, cLbl);

    const edge = document.createElement('div'); edge.className = 'ktd-edge';
    const hb = document.createElement('button'); hb.type = 'button'; hb.className = 'ktd-btn-sm'; hb.textContent = 'Hide -';
    hb.onclick = () => { state.collapsed = true; renderRibbonContents(); syncBar(); };
    edge.appendChild(hb);

    bar.append(tGrp, vGrp, cGrp, edge);
  }

  /* Tab Detection & Non-Clipping Fixed Docking */
  function findPptTabStrip() {
    const btns = Array.from(document.querySelectorAll('button, [role="tab"]')).filter(b =>
      !b.closest('#ktd-bar, #ktd-menu, #ktd-pane, #ktd-modal, #ktp-bar, #ktt-bar') && PPT_TABS.includes(norm(b.textContent)) && isVis(b)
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
      if (arr.length >= 4 && names.includes('Design') && names.includes('Home') && names.includes('Insert')) {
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
        if (!['ktd-bar','ktp-bar','ktt-bar'].includes(sib.id) && isVis(sib)) {
          const r = sib.getBoundingClientRect();
          if (r.top >= sr.bottom - 6 && r.top <= sr.bottom + 14 && r.height >= 26 && r.height <= 130 && r.width >= window.innerWidth * 0.5) {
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
    const pane = document.getElementById('ktd-pane');
    if (pane) pane.classList.remove('open');
  }

  function attachModeObservers() {
    if (typeof MutationObserver !== 'function') return;
    if (!document.body.dataset.ktdBodyObs) {
      document.body.dataset.ktdBodyObs = '1';
      new MutationObserver(() => syncBar()).observe(document.body, {
        attributes: true,
        attributeFilter: ['class'],
        childList: true
      });
    }
    const rib = document.getElementById('mspptRibbon');
    if (rib && !rib.dataset.ktdRibObs) {
      rib.dataset.ktdRibObs = '1';
      new MutationObserver(() => syncBar()).observe(rib, {
        attributes: true,
        attributeFilter: ['hidden', 'class', 'style']
      });
    }
  }

  /* Shift the main workspace container down by bar height so nothing is covered */
  function setWorkspaceOffset(ribbonBottom, heightPx) {
    if (shiftedTarget && document.body.contains(shiftedTarget) && shiftedTarget.dataset.ktOffsetOwner === 'ktd') {
      shiftedTarget.style.marginTop = '';
      delete shiftedTarget.dataset.ktOffsetOwner;
    }
    if (!heightPx) {
      document.querySelectorAll('[data-kt-offset-owner="ktd"]').forEach(el => {
        el.style.marginTop = '';
        delete el.dataset.ktOffsetOwner;
      });
    }
    shiftedTarget = null;
    if (!heightPx) return;
    const slidesHdr = Array.from(document.querySelectorAll('div, aside, section, main')).find(el => {
      if (!isVis(el) || el.id === 'ktd-bar') return false;
      const r = el.getBoundingClientRect();
      return r.top >= ribbonBottom - 4 && r.top <= ribbonBottom + 18 && r.width >= window.innerWidth * 0.75 && r.height >= 220;
    });
    if (slidesHdr && (!slidesHdr.dataset.ktOffsetOwner || slidesHdr.dataset.ktOffsetOwner === 'ktd')) {
      slidesHdr.dataset.ktOffsetOwner = 'ktd';
      slidesHdr.style.marginTop = heightPx + 'px';
      shiftedTarget = slidesHdr;
    }
  }

  function syncBar() {
    attachModeObservers();
    const allowed = isPptAddonAllowed();
    const strip = allowed ? findPptTabStrip() : null;
    let bar = document.getElementById('ktd-bar');
    if (!allowed || !strip) {
      if (bar) bar.classList.remove('ktd-open');
      if (!allowed) hideAuxiliaryPanes();
      else closeMenu();
      setWorkspaceOffset(0, 0);
      return;
    }
    const active = detectActiveTab(strip);
    if (active !== 'Design') {
      if (bar) bar.classList.remove('ktd-open');
      closeMenu();
      renderedKey = '';
      setWorkspaceOffset(0, 0);
      return;
    }
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'ktd-bar';
      document.body.appendChild(bar);
    } else if (bar.parentElement !== document.body) {
      document.body.appendChild(bar);
    }
    const row = findRibbonRow(strip.el);
    const bottom = Math.round(row.getBoundingClientRect().bottom);
    bar.style.top = bottom + 'px';

    const k = `${state.themeIdx}|${state.themeOffset}|${state.variantIdx}|${state.collapsed}`;
    if (renderedKey !== k) { renderedKey = k; renderRibbonContents(); }
    bar.classList.add('ktd-open');
    const barH = Math.round(bar.getBoundingClientRect().height);
    setWorkspaceOffset(bottom, barH);
    const pane = document.getElementById('ktd-pane');
    if (pane) pane.style.top = (bottom + barH + 8) + 'px';
  }

  window.__ktdStatus = () => {
    const s = isPptAddonAllowed() ? findPptTabStrip() : null;
    const b = document.getElementById('ktd-bar');
    const r = b ? b.getBoundingClientRect() : null;
    return { allowed: isPptAddonAllowed(), hasStrip: !!s, activeTab: s ? detectActiveTab(s) : null, barOpen: b ? b.classList.contains('ktd-open') : false, rect: r ? { top:Math.round(r.top), w:Math.round(r.width), h:Math.round(r.height) } : null };
  };

  document.addEventListener('click', e => {
    const b = e.target.closest('button, [role="tab"]');
    if (b && !b.closest('#ktd-bar, #ktd-menu, #ktd-pane, #ktd-modal')) {
      const t = norm(b.textContent);
      if (PPT_TABS.includes(t)) lastTab = t;
    }
    setTimeout(syncBar, 60);
  }, true);
  document.addEventListener('mousedown', e => {
    if (!e.target.closest('#ktd-menu, #ktd-bar')) closeMenu();
  });
  window.addEventListener('resize', () => { renderedKey = ''; syncBar(); });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', syncBar);
  else syncBar();
  document.addEventListener('kaakitham:tabchange', () => { syncBar(); setTimeout(syncBar, 30); });
  document.addEventListener('kaakitham:modechange', () => { syncBar(); setTimeout(syncBar, 30); });
})();
