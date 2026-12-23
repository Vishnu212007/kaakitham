(() => {
  if (window.__kth1Loaded) return;
  window.__kth1Loaded = true;

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const uid = p => p + '_' + Math.random().toString(36).slice(2, 8);
  const SECTIONS_KEY = 'kaakitham_ppt_sections_v1';

  let lastEditable = null;
  let lastRange = null;
  let painterStyle = null;
  let selectedObjs = [];
  let activeMenuBtn = null;
  let freeformMode = false;
  let fillColor = '#2563eb';
  let strokeColor = '#1e3a8a';
  let strokeWidth = 2;
  let strokeDash = '';
  let sections = {};
  try { sections = JSON.parse(localStorage.getItem(SECTIONS_KEY) || '{}'); } catch { sections = {}; }

  const isVis = el => !!(el && el.offsetParent !== null && el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0);

  function toast(msg) {
    let t = document.getElementById('kth1-toast');
    if (!t) { t = document.createElement('div'); t.id = 'kth1-toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(t._tm); t._tm = setTimeout(() => t.classList.remove('show'), 2200);
  }

  /* Track active slide editable & selection */
  document.addEventListener('selectionchange', () => {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const node = sel.anchorNode;
    const el = node && (node.nodeType === 1 ? node : node.parentElement);
    if (!el || el.closest('#kth1-bar, #kth1-menu, .kth1-panel')) return;
    const ed = el.closest('.page-editable, [contenteditable="true"]');
    if (ed) {
      lastEditable = ed;
      try { lastRange = sel.getRangeAt(0).cloneRange(); } catch {}
    }
  });

  function getSlideIdx() {
    if (typeof activePageIndex === 'number') return activePageIndex;
    if (typeof currentPageIndex === 'number') return currentPageIndex;
    const eds = Array.from(document.querySelectorAll('.page-editable'));
    const ed = getActiveEditable();
    const i = eds.indexOf(ed);
    return i >= 0 ? i : 0;
  }

  function getActiveEditable() {
    if (lastEditable && document.body.contains(lastEditable) && isVis(lastEditable)) return lastEditable;
    return document.querySelector('.doc-page.active-page .page-editable, .page-card.active .page-editable, .slide.active .page-editable, .page.active .page-editable, .page-editable');
  }

  function getActiveSlideCard() {
    const ed = getActiveEditable();
    if (!ed) return null;
    const card = ed.closest('.doc-page, .page-card, .slide-card, .slide-canvas, .page-wrapper, .page') || ed.parentElement;
    if (card && getComputedStyle(card).position === 'static') card.style.position = 'relative';
    return card;
  }

  function restoreSel(fn) {
    const ed = getActiveEditable();
    if (!ed) { toast('Click inside a slide first.'); return; }
    ed.focus();
    const sel = window.getSelection();
    if (lastRange && ed.contains(lastRange.commonAncestorContainer)) {
      sel.removeAllRanges(); sel.addRange(lastRange);
    }
    fn(ed, sel);
    ed.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function applyTextStyle(styleObj) {
    restoreSel((ed, sel) => {
      if (sel && sel.rangeCount && !sel.isCollapsed) {
        const range = sel.getRangeAt(0);
        try {
          const span = document.createElement('span');
          Object.assign(span.style, styleObj);
          span.appendChild(range.extractContents());
          range.insertNode(span);
          const nr = document.createRange();
          nr.selectNodeContents(span);
          sel.removeAllRanges(); sel.addRange(nr);
          lastRange = nr.cloneRange();
        } catch {
          const html = sel.toString();
          const css = Object.entries(styleObj).map(([k, v]) => k.replace(/[A-Z]/g, m => '-' + m.toLowerCase()) + ':' + v).join(';');
          document.execCommand('insertHTML', false, `<span style="${css}">${esc(html)}</span>`);
        }
      } else {
        const node = sel && sel.anchorNode ? (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement) : ed;
        const target = (node && ed.contains(node)) ? node : ed;
        Object.assign(target.style, styleObj);
      }
    });
  }

  function stepFontSize(delta) {
    restoreSel((ed, sel) => {
      const node = sel && sel.anchorNode ? (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement) : ed;
      const cur = parseFloat(getComputedStyle(node || ed).fontSize) || 20;
      const next = Math.max(8, Math.min(160, Math.round(cur + delta))) + 'px';
      applyTextStyle({ fontSize: next });
    });
  }

  function clearFormatting() {
    restoreSel((ed, sel) => {
      try { document.execCommand('removeFormat', false, null); } catch {}
      if (sel && sel.rangeCount && !sel.isCollapsed) {
        const frag = sel.getRangeAt(0).cloneContents();
        const text = frag.textContent || '';
        document.execCommand('insertText', false, text);
      } else {
        ed.querySelectorAll('span[style], font').forEach(el => {
          el.removeAttribute('style');
          el.removeAttribute('color');
          el.removeAttribute('face');
        });
      }
      toast('Formatting cleared');
    });
  }

  function changeCase(mode) {
    restoreSel((ed, sel) => {
      if (!sel || sel.isCollapsed) { toast('Select text on the slide first.'); return; }
      const t = sel.toString();
      let out = t;
      if (mode === 'sentence') out = t.toLowerCase().replace(/(^\s*[a-z]|[.!?]\s+[a-z])/g, c => c.toUpperCase());
      else if (mode === 'lower') out = t.toLowerCase();
      else if (mode === 'upper') out = t.toUpperCase();
      else if (mode === 'title') out = t.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
      else if (mode === 'toggle') out = Array.from(t).map(ch => ch === ch.toUpperCase() ? ch.toLowerCase() : ch.toUpperCase()).join('');
      document.execCommand('insertText', false, out);
    });
  }

  function setListStyle(ordered, styleType) {
    restoreSel((ed, sel) => {
      if (styleType === 'none') {
        const cmd = ordered ? 'insertOrderedList' : 'insertUnorderedList';
        const curList = sel && sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement)?.closest('ul,ol');
        if (curList) document.execCommand(cmd, false, null);
        return;
      }
      const cmd = ordered ? 'insertOrderedList' : 'insertUnorderedList';
      let list = sel && sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement)?.closest('ul,ol');
      if (!list || (ordered && list.tagName !== 'OL') || (!ordered && list.tagName !== 'UL')) {
        document.execCommand(cmd, false, null);
        const s2 = window.getSelection();
        list = s2 && s2.anchorNode && (s2.anchorNode.nodeType === 1 ? s2.anchorNode : s2.anchorNode.parentElement)?.closest('ul,ol');
      }
      if (list) list.style.listStyleType = styleType;
    });
  }

  function setLineSpacing(val) {
    restoreSel((ed, sel) => {
      const node = sel && sel.anchorNode ? (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement) : ed;
      const blk = (node && node.closest('p,li,h1,h2,h3,div')) || ed;
      if (ed.contains(blk)) blk.style.lineHeight = String(val);
      toast(`Line spacing: ${val}`);
    });
  }

  function setColumns(n) {
    const ed = getActiveEditable(); if (!ed) return;
    ed.style.columnCount = n === 1 ? '' : String(n);
    ed.style.columnGap = n === 1 ? '' : '24px';
    ed.dispatchEvent(new Event('input', { bubbles: true }));
    toast(`Columns: ${n}`);
  }

  function setTextDir(mode) {
    restoreSel((ed, sel) => {
      const node = sel && sel.anchorNode ? (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement) : ed;
      const blk = (node && node.closest('p,li,h1,h2,h3,div')) || ed;
      if (!ed.contains(blk)) return;
      blk.style.writingMode = ''; blk.style.transform = ''; blk.style.textOrientation = '';
      if (mode === '90') { blk.style.writingMode = 'vertical-rl'; }
      else if (mode === '270') { blk.style.writingMode = 'vertical-rl'; blk.style.transform = 'rotate(180deg)'; }
      else if (mode === 'stacked') { blk.style.writingMode = 'vertical-rl'; blk.style.textOrientation = 'upright'; }
      toast(`Text direction: ${mode}`);
    });
  }

  function setAlignTextV(pos) {
    const ed = getActiveEditable(); if (!ed) return;
    ed.style.display = 'flex';
    ed.style.flexDirection = 'column';
    ed.style.justifyContent = pos === 'middle' ? 'center' : pos === 'bottom' ? 'flex-end' : 'flex-start';
    ed.dispatchEvent(new Event('input', { bubbles: true }));
    toast(`Align text: ${pos}`);
  }

  function convertToSmartArt(kind) {
    restoreSel((ed, sel) => {
      const raw = (sel && !sel.isCollapsed ? sel.toString() : '') || prompt('Items (comma or newline separated):', 'Plan, Build, Test, Launch') || '';
      const items = raw.split(/[\n,]+/).map(s => s.trim()).filter(Boolean).slice(0, 6);
      if (!items.length) return;
      const palette = ['#2563eb','#0891b2','#059669','#7c3aed','#ea580c','#db2777'];
      const html = `<div class="kth1-sa ${kind}">${items.map((it, i) => `<div class="kth1-sa-card" style="background:${palette[i % palette.length]}">${kind === 'process' && i > 0 ? '→ ' : ''}${esc(it)}</div>`).join('')}</div>`;
      if (sel && !sel.isCollapsed) document.execCommand('insertHTML', false, html);
      else ed.insertAdjacentHTML('beforeend', html);
      toast(`Converted to SmartArt (${kind})`);
    });
  }

  /* Dropdown Menu Helper */
  function closeMenu() {
    const m = document.getElementById('kth1-menu');
    if (m) m.classList.remove('open');
    activeMenuBtn = null;
  }

  function openMenu(anchor, builder) {
    let m = document.getElementById('kth1-menu');
    if (!m) { m = document.createElement('div'); m.id = 'kth1-menu'; document.body.appendChild(m); }
    if (activeMenuBtn === anchor && m.classList.contains('open')) { closeMenu(); return; }
    m.innerHTML = '';
    builder(m);
    const r = anchor.getBoundingClientRect();
    m.style.left = Math.min(window.innerWidth - 215, Math.max(8, r.left)) + 'px';
    m.style.top = Math.min(window.innerHeight - 80, r.bottom + 4) + 'px';
    m.classList.add('open');
    activeMenuBtn = anchor;
  }

  function addMi(menu, label, fn, extra = '') {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'kth1-mi';
    b.innerHTML = `<span>${esc(label)}</span>${extra ? `<span style="font-size:10px;color:#64748b">${esc(extra)}</span>` : ''}`;
    b.onmousedown = e => e.preventDefault();
    b.onclick = () => { closeMenu(); fn(); };
    menu.appendChild(b);
  }
  const addMsep = menu => { const d = document.createElement('div'); d.className = 'kth1-msep'; menu.appendChild(d); };
  const addMhdr = (menu, t) => { const d = document.createElement('div'); d.className = 'kth1-mhdr'; d.textContent = t; menu.appendChild(d); };

  document.addEventListener('mousedown', e => {
    if (!e.target.closest('#kth1-menu, #kth1-bar')) closeMenu();
  });

  /* Drawing Shapes Gallery */
  const SHAPES = [
    ['textbox','Text Box', `<rect x="10" y="15" width="80" height="70" fill="none" stroke="#334155" stroke-width="6" stroke-dasharray="12 6"/><text x="50" y="64" font-size="48" font-weight="800" text-anchor="middle" fill="#0f172a">A</text>`],
    ['line','Line', `<line x1="10" y1="88" x2="90" y2="12" stroke="#1e293b" stroke-width="8" stroke-linecap="round"/>`],
    ['arrowline','Arrow Line', `<polygon points="8,84 72,20 56,20 56,8 92,8 92,44 80,44 80,28 16,92" fill="#1e293b"/>`],
    ['rect','Rectangle', `<rect x="8" y="18" width="84" height="64" fill="FILL" stroke="STROKE" stroke-width="6"/>`],
    ['roundrect','Rounded Rect', `<rect x="8" y="18" width="84" height="64" rx="16" fill="FILL" stroke="STROKE" stroke-width="6"/>`],
    ['oval','Oval', `<ellipse cx="50" cy="50" rx="42" ry="34" fill="FILL" stroke="STROKE" stroke-width="6"/>`],
    ['triangle','Triangle', `<polygon points="50,10 92,88 8,88" fill="FILL" stroke="STROKE" stroke-width="6"/>`],
    ['rarrow','Right Arrow', `<polygon points="6,32 58,32 58,12 94,50 58,88 58,68 6,68" fill="FILL" stroke="STROKE" stroke-width="6"/>`],
    ['darrow','Down Arrow', `<polygon points="32,6 68,6 68,58 88,58 50,94 12,58 32,58" fill="FILL" stroke="STROKE" stroke-width="6"/>`],
    ['chevron','Chevron', `<polygon points="8,18 68,18 94,50 68,82 8,82 34,50" fill="FILL" stroke="STROKE" stroke-width="6"/>`],
    ['elbow','Connector', `<path d="M10,20 H50 V80 H90" fill="none" stroke="STROKE" stroke-width="8" stroke-linejoin="round"/>`],
    ['callout','Callout', `<path d="M8,10 H92 V68 H44 L22,92 L28,68 H8 Z" fill="FILL" stroke="STROKE" stroke-width="6"/>`],
    ['brace','Brace {', `<path d="M68,8 C48,8 48,22 48,36 C48,46 38,50 28,50 C38,50 48,54 48,64 C48,78 48,92 68,92" fill="none" stroke="STROKE" stroke-width="7" stroke-linecap="round"/>`],
    ['arc','Arc', `<path d="M10,82 A40,40 0 0,1 90,82" fill="none" stroke="STROKE" stroke-width="8" stroke-linecap="round"/>`],
    ['star','Star', `<polygon points="50,6 62,36 95,38 70,59 78,92 50,74 22,92 30,59 5,38 38,36" fill="FILL" stroke="STROKE" stroke-width="5"/>`],
    ['diamond','Diamond', `<polygon points="50,6 94,50 50,94 6,50" fill="FILL" stroke="STROKE" stroke-width="6"/>`],
    ['plus','Plus', `<path d="M36,10 H64 V36 H90 V64 H64 V90 H36 V64 H10 V36 H36 Z" fill="FILL" stroke="STROKE" stroke-width="5"/>`],
    ['scribble','Freeform / Scribble', `<path d="M12,72 C24,18 44,86 58,28 C68,60 78,40 90,62" fill="none" stroke="#1e293b" stroke-width="7" stroke-linecap="round"/>`]
  ];

  function selectObjs(list, append = false) {
    if (!append) selectedObjs.forEach(o => o.classList.remove('kth1-selected'));
    selectedObjs = append ? Array.from(new Set([...selectedObjs, ...list])) : [...list];
    selectedObjs.forEach(o => o.classList.add('kth1-selected'));
    refreshSelectionPane();
  }

  function wireObj(obj) {
    if (obj.dataset.kth1Wired) return;
    obj.dataset.kth1Wired = '1';
    const rz = obj.querySelector('.kth1-rz');
    obj.addEventListener('mousedown', e => {
      if (e.target === rz) return;
      if (e.target.isContentEditable && document.activeElement === e.target) return;
      e.stopPropagation();
      selectObjs([obj], e.shiftKey);
      const starts = selectedObjs.map(o => ({ o, x: parseFloat(o.style.left) || 0, y: parseFloat(o.style.top) || 0 }));
      const sx = e.clientX, sy = e.clientY;
      const move = ev => {
        const dx = ev.clientX - sx, dy = ev.clientY - sy;
        starts.forEach(it => { it.o.style.left = Math.round(it.x + dx) + 'px'; it.o.style.top = Math.round(it.y + dy) + 'px'; });
      };
      const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); };
      window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
    });
    obj.addEventListener('dblclick', e => {
      e.stopPropagation();
      const tx = obj.querySelector('.kth1-obj-text');
      if (tx) { tx.contentEditable = 'true'; tx.focus(); }
    });
    if (rz) {
      rz.addEventListener('mousedown', e => {
        e.stopPropagation(); e.preventDefault();
        const sx = e.clientX, sy = e.clientY, ow = obj.offsetWidth, oh = obj.offsetHeight;
        const move = ev => {
          obj.style.width = Math.max(28, Math.round(ow + (ev.clientX - sx))) + 'px';
          obj.style.height = Math.max(24, Math.round(oh + (ev.clientY - sy))) + 'px';
        };
        const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); };
        window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
      });
    }
  }

  function insertShape(type, label) {
    if (type === 'scribble') { toggleFreeform(); return; }
    const card = getActiveSlideCard();
    if (!card) { toast('Open a slide first.'); return; }
    const obj = document.createElement('div');
    obj.className = 'kth1-obj';
    obj.id = uid('kth1o');
    obj.dataset.kth1Type = type;
    obj.dataset.kth1Name = label;
    obj.dataset.kth1Rot = '0';
    obj.dataset.kth1FlipX = '1';
    obj.dataset.kth1FlipY = '1';
    const w = type === 'line' || type === 'arrowline' ? 180 : type === 'textbox' ? 220 : 140;
    const h = type === 'line' || type === 'arrowline' ? 36 : type === 'textbox' ? 70 : 110;
    obj.style.left = Math.max(24, Math.round((card.clientWidth - w) / 2)) + 'px';
    obj.style.top = Math.max(24, Math.round((card.clientHeight - h) / 2)) + 'px';
    obj.style.width = w + 'px';
    obj.style.height = h + 'px';

    if (type === 'textbox') {
      obj.innerHTML = `<div class="kth1-obj-text" contenteditable="true">Double-click to edit</div><div class="kth1-rz"></div>`;
    } else {
      const def = SHAPES.find(s => s[0] === type) || SHAPES[3];
      const inner = def[2].replace(/FILL/g, fillColor).replace(/STROKE/g, strokeColor);
      obj.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" data-kth1-shape="1">${inner}</svg><div class="kth1-obj-text" contenteditable="false"></div><div class="kth1-rz"></div>`;
    }
    card.appendChild(obj);
    wireObj(obj);
    selectObjs([obj]);
    toast(`Inserted ${label}`);
  }

  function toggleFreeform() {
    freeformMode = !freeformMode;
    const card = getActiveSlideCard();
    if (!card) { freeformMode = false; return; }
    document.querySelectorAll('.kth1-sh-btn[data-sh="scribble"]').forEach(b => b.classList.toggle('kth1-active', freeformMode));
    if (!freeformMode) { card.style.cursor = ''; return; }
    card.style.cursor = 'crosshair';
    toast('Drag on the slide to draw a freeform line');

    const startDraw = e => {
      if (!freeformMode) return;
      e.preventDefault(); e.stopPropagation();
      const rect = card.getBoundingClientRect();
      const pts = [{ x: e.clientX - rect.left, y: e.clientY - rect.top }];
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:25';
      const pl = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
      pl.setAttribute('fill', 'none'); pl.setAttribute('stroke', strokeColor); pl.setAttribute('stroke-width', String(strokeWidth + 1)); pl.setAttribute('stroke-linecap', 'round'); pl.setAttribute('stroke-linejoin', 'round');
      svg.appendChild(pl); card.appendChild(svg);

      const move = ev => {
        pts.push({ x: ev.clientX - rect.left, y: ev.clientY - rect.top });
        pl.setAttribute('points', pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '));
      };
      const up = () => {
        window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up);
        card.removeEventListener('mousedown', startDraw);
        card.style.cursor = ''; freeformMode = false;
        document.querySelectorAll('.kth1-sh-btn[data-sh="scribble"]').forEach(b => b.classList.remove('kth1-active'));
        svg.remove();
        if (pts.length < 3) return;
        const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
        const minX = Math.min(...xs) - 6, minY = Math.min(...ys) - 6;
        const w = Math.max(24, Math.max(...xs) - minX + 6), h = Math.max(24, Math.max(...ys) - minY + 6);
        const rel = pts.map(p => `${(p.x - minX).toFixed(1)},${(p.y - minY).toFixed(1)}`).join(' ');
        const obj = document.createElement('div');
        obj.className = 'kth1-obj'; obj.id = uid('kth1o');
        obj.dataset.kth1Type = 'scribble'; obj.dataset.kth1Name = 'Freeform';
        obj.dataset.kth1Rot = '0'; obj.dataset.kth1FlipX = '1'; obj.dataset.kth1FlipY = '1';
        obj.style.cssText = `left:${Math.round(minX)}px;top:${Math.round(minY)}px;width:${Math.round(w)}px;height:${Math.round(h)}px;`;
        obj.innerHTML = `<svg viewBox="0 0 ${w.toFixed(0)} ${h.toFixed(0)}" data-kth1-shape="1"><polyline points="${rel}" fill="none" stroke="${esc(strokeColor)}" stroke-width="${strokeWidth + 1}" stroke-linecap="round" stroke-linejoin="round"/></svg><div class="kth1-rz"></div>`;
        card.appendChild(obj); wireObj(obj); selectObjs([obj]);
      };
      window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
    };
    card.addEventListener('mousedown', startDraw);
  }

  function applyShapeFill(val) {
    if (!selectedObjs.length) return toast('Select a shape first.');
    selectedObjs.forEach(o => {
      if (o.dataset.kth1Type === 'textbox') { o.style.background = val === 'none' ? 'transparent' : val; return; }
      o.querySelectorAll('svg [fill]').forEach(el => {
        if (el.getAttribute('fill') !== 'none') el.setAttribute('fill', val === 'none' ? 'transparent' : val);
      });
    });
  }

  function applyShapeOutline(color, width = strokeWidth, dash = strokeDash) {
    if (!selectedObjs.length) return toast('Select a shape first.');
    strokeColor = color || strokeColor; strokeWidth = width; strokeDash = dash;
    selectedObjs.forEach(o => {
      if (o.dataset.kth1Type === 'textbox') {
        o.style.border = color === 'none' ? 'none' : `${width}px ${dash ? 'dashed' : 'solid'} ${strokeColor}`;
        return;
      }
      o.querySelectorAll('svg [stroke]').forEach(el => {
        el.setAttribute('stroke', color === 'none' ? 'none' : strokeColor);
        el.setAttribute('stroke-width', String(width * 2.5));
        if (dash) el.setAttribute('stroke-dasharray', dash); else el.removeAttribute('stroke-dasharray');
      });
    });
  }

  function applyShapeEffect(eff) {
    if (!selectedObjs.length) return toast('Select a shape first.');
    selectedObjs.forEach(o => {
      o.style.filter = ''; o.style.boxShadow = ''; o.style.webkitBoxReflect = '';
      if (eff === 'shadow-sm') o.style.filter = 'drop-shadow(0 4px 6px rgba(15,23,42,.28))';
      else if (eff === 'shadow-lg') o.style.filter = 'drop-shadow(0 12px 18px rgba(15,23,42,.42))';
      else if (eff === 'glow-blue') o.style.filter = 'drop-shadow(0 0 10px rgba(37,99,235,.85))';
      else if (eff === 'glow-orange') o.style.filter = 'drop-shadow(0 0 10px rgba(234,88,12,.85))';
      else if (eff === 'soft') o.style.filter = 'blur(1.2px)';
      else if (eff === 'bevel') o.style.filter = 'drop-shadow(-2px -2px 2px rgba(255,255,255,.7)) drop-shadow(3px 3px 4px rgba(15,23,42,.38))';
      else if (eff === 'reflect') o.style.webkitBoxReflect = 'below 2px linear-gradient(transparent, rgba(255,255,255,.35))';
    });
  }

  function applyQuickStyle(name) {
    const map = {
      blue:   ['#2563eb', '#1e3a8a', '#ffffff'],
      orange: ['#ea580c', '#9a3412', '#ffffff'],
      slate:  ['#0f172a', '#334155', '#ffffff'],
      soft:   ['#dbeafe', '#2563eb', '#1e3a8a'],
      amber:  ['#fef3c7', '#d97706', '#78350f'],
      green:  ['#059669', '#065f46', '#ffffff'],
      glass:  ['rgba(255,255,255,.65)', '#94a3b8', '#0f172a'],
      outline:['none', '#1e293b', '#0f172a']
    };
    const [f, st, tx] = map[name] || map.blue;
    if (!selectedObjs.length) return toast('Select a shape first.');
    applyShapeFill(f); applyShapeOutline(st, 2, '');
    selectedObjs.forEach(o => { const t = o.querySelector('.kth1-obj-text'); if (t) t.style.color = tx; });
  }

  function arrange(act) {
    const card = getActiveSlideCard();
    if (!card) return;
    if (!selectedObjs.length) return toast('Select a shape first.');
    const o = selectedObjs[0];
    const z = parseInt(getComputedStyle(o).zIndex, 10) || 15;
    if (act === 'front') o.style.zIndex = '40';
    else if (act === 'back') o.style.zIndex = '2';
    else if (act === 'fwd') o.style.zIndex = String(z + 2);
    else if (act === 'bwd') o.style.zIndex = String(Math.max(1, z - 2));
    else if (act === 'left') o.style.left = '24px';
    else if (act === 'hcenter') o.style.left = Math.round((card.clientWidth - o.offsetWidth) / 2) + 'px';
    else if (act === 'right') o.style.left = Math.max(0, card.clientWidth - o.offsetWidth - 24) + 'px';
    else if (act === 'top') o.style.top = '24px';
    else if (act === 'vcenter') o.style.top = Math.round((card.clientHeight - o.offsetHeight) / 2) + 'px';
    else if (act === 'bottom') o.style.top = Math.max(0, card.clientHeight - o.offsetHeight - 24) + 'px';
    else if (act === 'rot90' || act === 'rot-90' || act === 'fliph' || act === 'flipv') {
      let r = Number(o.dataset.kth1Rot || 0), fx = Number(o.dataset.kth1FlipX || 1), fy = Number(o.dataset.kth1FlipY || 1);
      if (act === 'rot90') r += 90;
      if (act === 'rot-90') r -= 90;
      if (act === 'fliph') fx *= -1;
      if (act === 'flipv') fy *= -1;
      o.dataset.kth1Rot = String(r); o.dataset.kth1FlipX = String(fx); o.dataset.kth1FlipY = String(fy);
      o.style.transform = `rotate(${r}deg) scale(${fx}, ${fy})`;
    } else if (act === 'group') {
      if (selectedObjs.length < 2) return toast('Hold Shift + click 2+ shapes to group.');
      const gid = uid('grp');
      selectedObjs.forEach(x => { x.dataset.kth1Group = gid; });
      toast(`Grouped ${selectedObjs.length} objects`);
    } else if (act === 'ungroup') {
      selectedObjs.forEach(x => delete x.dataset.kth1Group);
      toast('Ungrouped');
    } else if (act === 'delete') {
      selectedObjs.forEach(x => x.remove());
      selectedObjs = [];
      refreshSelectionPane();
    }
  }

  /* Sections */
  function saveSections() {
    try { localStorage.setItem(SECTIONS_KEY, JSON.stringify(sections)); } catch {}
    renderSectionBadge();
  }
  function renderSectionBadge() {
    const card = getActiveSlideCard();
    if (!card) return;
    card.querySelectorAll('.kth1-sec-badge').forEach(b => b.remove());
    const idx = getSlideIdx();
    if (sections[idx]) {
      const b = document.createElement('div');
      b.className = 'kth1-sec-badge';
      b.textContent = '§ ' + sections[idx];
      b.title = 'Click to rename/remove section';
      b.onclick = () => {
        const n = prompt('Rename section (leave blank to remove):', sections[idx]);
        if (n === null) return;
        if (n.trim()) sections[idx] = n.trim(); else delete sections[idx];
        saveSections();
      };
      card.appendChild(b);
    }
  }

  /* Find & Replace Panel */
  let findMatches = [], findCursor = -1;
  function clearHighlights() {
    document.querySelectorAll('mark.kth1-hit').forEach(m => {
      const parent = m.parentNode;
      parent.replaceChild(document.createTextNode(m.textContent), m);
      parent.normalize();
    });
    findMatches = []; findCursor = -1;
  }
  function openFindPanel(showReplace = false) {
    let p = document.getElementById('kth1-find-panel');
    if (!p) {
      p = document.createElement('div'); p.id = 'kth1-find-panel'; p.className = 'kth1-panel';
      p.innerHTML = `
        <div class="kth1-phdr"><span>Find &amp; Replace</span><button class="kth1-btn" id="kth1FClose">✕</button></div>
        <div class="kth1-pbody">
          <input class="kth1-pinput" id="kth1FindIn" placeholder="Find what..." />
          <input class="kth1-pinput" id="kth1RepIn" placeholder="Replace with..." />
          <div class="kth1-prow" style="font-size:11px">
            <label style="display:flex;align-items:center;gap:4px"><input type="checkbox" id="kth1FCase"/> Match case</label>
            <label style="display:flex;align-items:center;gap:4px"><input type="checkbox" id="kth1FAllSlides"/> All slides</label>
          </div>
          <div class="kth1-prow">
            <button class="kth1-pbtn" id="kth1FPrev">◀ Prev</button>
            <button class="kth1-pbtn primary" id="kth1FNext">Find Next ▶</button>
          </div>
          <div class="kth1-prow">
            <button class="kth1-pbtn" id="kth1RCurr">Replace</button>
            <button class="kth1-pbtn" id="kth1RAll">Replace All</button>
          </div>
          <div id="kth1FStatus" style="font-size:11px;color:#64748b"></div>
        </div>`;
      document.body.appendChild(p);
      document.getElementById('kth1FClose').onclick = () => { clearHighlights(); p.classList.remove('open'); };
      const status = document.getElementById('kth1FStatus');

      const runHighlight = () => {
        clearHighlights();
        const q = document.getElementById('kth1FindIn').value;
        if (!q) { status.textContent = ''; return; }
        const cs = document.getElementById('kth1FCase').checked;
        const all = document.getElementById('kth1FAllSlides').checked;
        const scopes = all ? Array.from(document.querySelectorAll('.page-editable')) : [getActiveEditable()].filter(Boolean);
        const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), cs ? 'g' : 'gi');
        scopes.forEach(ed => {
          const w = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT);
          const nodes = []; let n;
          while ((n = w.nextNode())) { if (n.nodeValue && rx.test(n.nodeValue)) { rx.lastIndex = 0; nodes.push(n); } }
          nodes.forEach(tn => {
            const frag = document.createDocumentFragment();
            let last = 0, m; rx.lastIndex = 0;
            while ((m = rx.exec(tn.nodeValue))) {
              if (m.index > last) frag.appendChild(document.createTextNode(tn.nodeValue.slice(last, m.index)));
              const mk = document.createElement('mark'); mk.className = 'kth1-hit'; mk.textContent = m[0];
              frag.appendChild(mk); findMatches.push(mk);
              last = m.index + m[0].length;
            }
            if (last < tn.nodeValue.length) frag.appendChild(document.createTextNode(tn.nodeValue.slice(last)));
            tn.parentNode.replaceChild(frag, tn);
          });
        });
        status.textContent = findMatches.length ? `Found ${findMatches.length} match(es)` : 'No matches found';
      };

      const jump = dir => {
        if (!findMatches.length) runHighlight();
        if (!findMatches.length) return;
        findMatches.forEach(m => m.classList.remove('cur'));
        findCursor = (findCursor + dir + findMatches.length) % findMatches.length;
        const cur = findMatches[findCursor]; cur.classList.add('cur');
        cur.scrollIntoView({ behavior: 'smooth', block: 'center' });
        status.textContent = `Match ${findCursor + 1} of ${findMatches.length}`;
      };
      document.getElementById('kth1FNext').onclick = () => jump(1);
      document.getElementById('kth1FPrev').onclick = () => jump(-1);
      document.getElementById('kth1FindIn').oninput = runHighlight;
      document.getElementById('kth1RCurr').onclick = () => {
        if (findCursor < 0 || !findMatches[findCursor]) { jump(1); return; }
        const rep = document.getElementById('kth1RepIn').value;
        const m = findMatches[findCursor];
        const ed = m.closest('.page-editable');
        m.parentNode.replaceChild(document.createTextNode(rep), m);
        if (ed) ed.dispatchEvent(new Event('input', { bubbles: true }));
        runHighlight();
      };
      document.getElementById('kth1RAll').onclick = () => {
        runHighlight();
        const rep = document.getElementById('kth1RepIn').value;
        const count = findMatches.length;
        const touched = new Set();
        findMatches.forEach(m => {
          const ed = m.closest('.page-editable'); if (ed) touched.add(ed);
          m.parentNode.replaceChild(document.createTextNode(rep), m);
        });
        touched.forEach(ed => ed.dispatchEvent(new Event('input', { bubbles: true })));
        clearHighlights();
        status.textContent = `Replaced ${count} occurrence(s)`;
      };
    }
    p.classList.add('open');
    setTimeout(() => document.getElementById(showReplace ? 'kth1RepIn' : 'kth1FindIn').focus(), 40);
  }

  /* Selection Pane */
  function refreshSelectionPane() {
    const p = document.getElementById('kth1-sel-panel');
    if (!p || !p.classList.contains('open')) return;
    const body = document.getElementById('kth1SelList');
    body.innerHTML = '';
    const card = getActiveSlideCard();
    if (!card) return;
    const items = Array.from(card.querySelectorAll('.kth1-obj, .floating-box'));
    if (!items.length) { body.innerHTML = '<div style="color:#64748b">No overlay objects on this slide yet.</div>'; return; }
    items.forEach((el, i) => {
      const row = document.createElement('div');
      row.className = 'kth1-sel-item' + (selectedObjs.includes(el) ? ' selected' : '');
      const name = document.createElement('span');
      name.textContent = el.dataset.kth1Name || `Object ${i + 1}`;
      name.onclick = () => selectObjs([el]);
      const eye = document.createElement('button');
      eye.className = 'kth1-btn'; eye.textContent = el.style.visibility === 'hidden' ? '🚫' : '👁';
      eye.onclick = () => { el.style.visibility = el.style.visibility === 'hidden' ? '' : 'hidden'; refreshSelectionPane(); };
      const del = document.createElement('button');
      del.className = 'kth1-btn'; del.textContent = '🗑';
      del.onclick = () => { el.remove(); selectedObjs = selectedObjs.filter(x => x !== el); refreshSelectionPane(); };
      row.append(name, eye, del);
      body.appendChild(row);
    });
  }
  function openSelectionPane() {
    let p = document.getElementById('kth1-sel-panel');
    if (!p) {
      p = document.createElement('div'); p.id = 'kth1-sel-panel'; p.className = 'kth1-panel';
      p.innerHTML = `<div class="kth1-phdr"><span>Selection Pane</span><button class="kth1-btn" id="kth1SClose">✕</button></div><div class="kth1-pbody" id="kth1SelList"></div>`;
      document.body.appendChild(p);
      document.getElementById('kth1SClose').onclick = () => p.classList.remove('open');
    }
    p.classList.add('open');
    refreshSelectionPane();
  }

  /* Build Ribbon DOM */
  function mkBtn(label, title, onClick, cls = '') {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'kth1-btn' + (cls ? ' ' + cls : '');
    b.innerHTML = label; b.title = title;
    b.onmousedown = e => e.preventDefault();
    b.onclick = onClick;
    return b;
  }
  function mkGrp(label, rows) {
    const g = document.createElement('div'); g.className = 'kth1-grp';
    const r = document.createElement('div'); r.className = 'kth1-rows';
    rows.forEach(x => r.appendChild(x));
    const l = document.createElement('div'); l.className = 'kth1-lbl'; l.textContent = label;
    g.append(r, l);
    return g;
  }
  function mkRow(items) {
    const r = document.createElement('div'); r.className = 'kth1-row';
    items.forEach(x => r.appendChild(x));
    return r;
  }

  function buildBar() {
    const bar = document.createElement('div'); bar.id = 'kth1-bar';

    // 1. CLIPBOARD
    const pasteBtn = mkBtn('<span style="font-size:16px">📋</span><span>Paste ▾</span>', 'Paste options', () => {
      openMenu(pasteBtn, m => {
        addMi(m, 'Paste (Keep Formatting)', async () => {
          try { const t = await navigator.clipboard.readText(); restoreSel(() => document.execCommand('insertText', false, t)); }
          catch { document.execCommand('paste'); }
        }, 'Ctrl+V');
        addMi(m, 'Paste Plain Text', async () => {
          try { const t = await navigator.clipboard.readText(); restoreSel(() => document.execCommand('insertText', false, t)); }
          catch { toast('Press Ctrl+Shift+V to paste plain text.'); }
        });
      });
    }, 'kth1-tall');
    const painterBtn = mkBtn('🖌 Painter', 'Format Painter (click text to copy style, click target to apply)', () => {
      if (!painterStyle) {
        const sel = window.getSelection();
        const node = sel && sel.anchorNode ? (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement) : null;
        if (!node) return toast('Click styled text first.');
        const cs = getComputedStyle(node);
        painterStyle = { color: cs.color, fontFamily: cs.fontFamily, fontSize: cs.fontSize, fontWeight: cs.fontWeight, fontStyle: cs.fontStyle, textDecoration: cs.textDecoration, letterSpacing: cs.letterSpacing, textShadow: cs.textShadow, backgroundColor: cs.backgroundColor };
        painterBtn.classList.add('kth1-active');
        toast('Format copied — select target text & click Painter');
      } else {
        applyTextStyle(painterStyle);
        painterStyle = null;
        painterBtn.classList.remove('kth1-active');
        toast('Format applied');
      }
    });
    const clipRows = document.createElement('div'); clipRows.className = 'kth1-row';
    clipRows.append(pasteBtn, mkRow([
      mkBtn('✂ Cut', 'Cut', () => { document.execCommand('cut'); toast('Cut'); }),
      mkBtn('⧉ Copy', 'Copy', () => { document.execCommand('copy'); toast('Copied'); }),
      painterBtn
    ]));
    clipRows.lastChild.style.flexDirection = 'column';
    clipRows.lastChild.style.alignItems = 'stretch';
    bar.appendChild(mkGrp('Clipboard', [clipRows]));

    // 2. SLIDES (Section)
    const secBtn = mkBtn('▤ Section ▾', 'Manage slide sections', () => {
      openMenu(secBtn, m => {
        const idx = getSlideIdx();
        addMi(m, 'Add Section Here', () => {
          const name = prompt('Section name:', `Section ${Object.keys(sections).length + 1}`);
          if (!name) return;
          sections[idx] = name.trim(); saveSections(); toast(`Added section: ${name}`);
        });
        if (sections[idx]) {
          addMi(m, 'Rename Current Section', () => {
            const name = prompt('New name:', sections[idx]);
            if (name && name.trim()) { sections[idx] = name.trim(); saveSections(); }
          });
          addMi(m, 'Remove Section', () => { delete sections[idx]; saveSections(); });
        }
        const keys = Object.keys(sections).map(Number).sort((a, b) => a - b);
        if (keys.length) {
          addMsep(m); addMhdr(m, 'Existing Sections');
          keys.forEach(k => addMi(m, `§ ${sections[k]}`, () => {
            const thumbs = document.querySelectorAll('.thumb-card, .slide-thumb, .thumb, [data-slide-idx]');
            if (thumbs[k]) thumbs[k].click();
          }, `Slide ${k + 1}`));
          addMsep(m);
          addMi(m, 'Remove All Sections', () => { sections = {}; saveSections(); });
        }
      });
    }, 'kth1-tall');
    bar.appendChild(mkGrp('Slides', [secBtn]));

    // 3. FONT EXTRAS
    const spBtn = mkBtn('AV↔ ▾', 'Character spacing', () => {
      openMenu(spBtn, m => {
        [['Very Tight','-1px'],['Tight','-0.5px'],['Normal','0px'],['Loose','1.5px'],['Very Loose','3.5px']].forEach(([n, v]) =>
          addMi(m, n, () => applyTextStyle({ letterSpacing: v }), v));
      });
    });
    const caseBtn = mkBtn('Aa ▾', 'Change case', () => {
      openMenu(caseBtn, m => {
        addMi(m, 'Sentence case.', () => changeCase('sentence'));
        addMi(m, 'lowercase', () => changeCase('lower'));
        addMi(m, 'UPPERCASE', () => changeCase('upper'));
        addMi(m, 'Capitalize Each Word', () => changeCase('title'));
        addMi(m, 'tOGGLE cASE', () => changeCase('toggle'));
      });
    });
    const hlBtn = mkBtn('🖍 ▾', 'Text Highlight Color', () => {
      openMenu(hlBtn, m => {
        addMhdr(m, 'Highlight Color');
        const row = document.createElement('div'); row.className = 'kth1-swatch-row';
        ['#fef08a','#bbf7d0','#bae6fd','#fbcfe8','#fed7aa','#e9d5ff','transparent'].forEach(c => {
          const s = document.createElement('div'); s.className = 'kth1-sw';
          s.style.background = c === 'transparent' ? 'linear-gradient(135deg,#fff 45%,#ef4444 48%,#ef4444 52%,#fff 55%)' : c;
          s.title = c === 'transparent' ? 'No Highlight' : c;
          s.onmousedown = e => e.preventDefault();
          s.onclick = () => { closeMenu(); applyTextStyle({ backgroundColor: c }); };
          row.appendChild(s);
        });
        m.appendChild(row);
      });
    });
    const fClr = document.createElement('input');
    fClr.type = 'color'; fClr.className = 'kth1-color'; fClr.value = '#ea580c'; fClr.title = 'Font Color';
    fClr.oninput = () => applyTextStyle({ color: fClr.value });

    bar.appendChild(mkGrp('Font', [
      mkRow([
        mkBtn('<b>A<sup>+</sup></b>', 'Increase Font Size', () => stepFontSize(2), 'kth1-boxed'),
        mkBtn('<b>A<sub>−</sub></b>', 'Decrease Font Size', () => stepFontSize(-2), 'kth1-boxed'),
        mkBtn('A⌫', 'Clear All Formatting', clearFormatting, 'kth1-boxed'),
        hlBtn, fClr
      ]),
      mkRow([
        mkBtn('<s>ab</s>', 'Strikethrough', () => restoreSel(() => document.execCommand('strikeThrough', false, null))),
        mkBtn('<span style="text-shadow:1px 1px 2px rgba(0,0,0,.45)">S</span>', 'Text Shadow', () => applyTextStyle({ textShadow: '1px 2px 4px rgba(15,23,42,0.38)' })),
        spBtn, caseBtn
      ])
    ]));

    // 4. PARAGRAPH EXTRAS
    const bulBtn = mkBtn('•≡ ▾', 'Bullet styles', () => {
      openMenu(bulBtn, m => {
        [['• Solid Disc','disc'],['◦ Hollow Circle','circle'],['▪ Square','square'],['None','none']].forEach(([l, v]) => addMi(m, l, () => setListStyle(false, v)));
      });
    });
    const numBtn = mkBtn('1≡ ▾', 'Numbering styles', () => {
      openMenu(numBtn, m => {
        [['1, 2, 3','decimal'],['a, b, c','lower-alpha'],['A, B, C','upper-alpha'],['i, ii, iii','lower-roman'],['I, II, III','upper-roman'],['None','none']].forEach(([l, v]) => addMi(m, l, () => setListStyle(true, v)));
      });
    });
    const lspBtn = mkBtn('↕ ▾', 'Line Spacing', () => {
      openMenu(lspBtn, m => [1.0, 1.15, 1.5, 2.0, 2.5, 3.0].forEach(v => addMi(m, `${v.toFixed(2).replace(/\.00$/, '.0')}`, () => setLineSpacing(v))));
    });
    const colBtn = mkBtn('⫴ ▾', 'Columns', () => {
      openMenu(colBtn, m => [1, 2, 3].forEach(n => addMi(m, `${n} Column${n > 1 ? 's' : ''}`, () => setColumns(n))));
    });
    const dirBtn = mkBtn('⇅ Dir ▾', 'Text Direction', () => {
      openMenu(dirBtn, m => {
        addMi(m, 'Horizontal', () => setTextDir('horiz'));
        addMi(m, 'Rotate 90°', () => setTextDir('90'));
        addMi(m, 'Rotate 270°', () => setTextDir('270'));
        addMi(m, 'Stacked', () => setTextDir('stacked'));
      });
    });
    const alvBtn = mkBtn('⊞ Align ▾', 'Align Text Vertically', () => {
      openMenu(alvBtn, m => {
        addMi(m, 'Top', () => setAlignTextV('top'));
        addMi(m, 'Middle', () => setAlignTextV('middle'));
        addMi(m, 'Bottom', () => setAlignTextV('bottom'));
      });
    });
    const saBtn = mkBtn('❖ SmartArt ▾', 'Convert to SmartArt', () => {
      openMenu(saBtn, m => {
        addMi(m, 'Process Flow', () => convertToSmartArt('process'));
        addMi(m, 'Accent Cards', () => convertToSmartArt('cards'));
        addMi(m, 'Cycle Pills', () => convertToSmartArt('cycle'));
        addMi(m, 'Vertical List', () => convertToSmartArt('list'));
      });
    });

    bar.appendChild(mkGrp('Paragraph', [
      mkRow([
        bulBtn, numBtn,
        mkBtn('⇤', 'Decrease List Level (Outdent)', () => restoreSel(() => document.execCommand('outdent', false, null))),
        mkBtn('⇥', 'Increase List Level (Indent)', () => restoreSel(() => document.execCommand('indent', false, null))),
        lspBtn, colBtn
      ]),
      mkRow([
        mkBtn('≣', 'Justify', () => restoreSel(() => document.execCommand('justifyFull', false, null))),
        dirBtn, alvBtn, saBtn
      ])
    ]));

    // 5. DRAWING (Shapes Gallery + Arrange + Quick Styles + Fill/Outline/Effects)
    const sg = document.createElement('div'); sg.className = 'kth1-shapes-grid';
    SHAPES.forEach(([key, label, svgInner]) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'kth1-sh-btn'; b.title = label; b.dataset.sh = key;
      b.innerHTML = `<svg viewBox="0 0 100 100">${svgInner.replace(/FILL/g, '#dbeafe').replace(/STROKE/g, '#1e3a8a')}</svg>`;
      b.onmousedown = e => e.preventDefault();
      b.onclick = () => insertShape(key, label);
      sg.appendChild(b);
    });

    const arrBtn = mkBtn('▤ Arrange ▾', 'Order, align, rotate, group', () => {
      openMenu(arrBtn, m => {
        addMhdr(m, 'Order');
        addMi(m, 'Bring to Front', () => arrange('front'));
        addMi(m, 'Send to Back', () => arrange('back'));
        addMi(m, 'Bring Forward', () => arrange('fwd'));
        addMi(m, 'Send Backward', () => arrange('bwd'));
        addMsep(m); addMhdr(m, 'Align');
        addMi(m, 'Align Left', () => arrange('left'));
        addMi(m, 'Center Horizontally', () => arrange('hcenter'));
        addMi(m, 'Align Right', () => arrange('right'));
        addMi(m, 'Align Top', () => arrange('top'));
        addMi(m, 'Middle Vertically', () => arrange('vcenter'));
        addMi(m, 'Align Bottom', () => arrange('bottom'));
        addMsep(m); addMhdr(m, 'Group & Rotate');
        addMi(m, 'Group Selected (Shift+Click)', () => arrange('group'));
        addMi(m, 'Ungroup', () => arrange('ungroup'));
        addMi(m, 'Rotate Right 90°', () => arrange('rot90'));
        addMi(m, 'Rotate Left 90°', () => arrange('rot-90'));
        addMi(m, 'Flip Horizontal', () => arrange('fliph'));
        addMi(m, 'Flip Vertical', () => arrange('flipv'));
        addMsep(m);
        addMi(m, 'Selection Pane...', openSelectionPane);
        addMi(m, 'Delete Selected Object', () => arrange('delete'));
      });
    }, 'kth1-tall');

    const qsBtn = mkBtn('✦ Styles ▾', 'Quick Styles', () => {
      openMenu(qsBtn, m => {
        [['Blue Accent','blue'],['Orange Brand','orange'],['Dark Slate','slate'],['Soft Blue','soft'],['Warm Amber','amber'],['Emerald','green'],['Glass Card','glass'],['Outline Only','outline']].forEach(([l, k]) => addMi(m, l, () => applyQuickStyle(k)));
      });
    }, 'kth1-tall');

    const fillBtn = mkBtn('◼ Fill ▾', 'Shape Fill', () => {
      openMenu(fillBtn, m => {
        addMhdr(m, 'Shape Fill');
        const row = document.createElement('div'); row.className = 'kth1-swatch-row';
        ['#2563eb','#ea580c','#059669','#7c3aed','#0f172a','#fef08a','#dbeafe','#ffffff','none'].forEach(c => {
          const s = document.createElement('div'); s.className = 'kth1-sw';
          s.style.background = c === 'none' ? 'linear-gradient(135deg,#fff 45%,#ef4444 48%,#ef4444 52%,#fff 55%)' : c;
          s.onclick = () => { fillColor = c === 'none' ? '#ffffff' : c; applyShapeFill(c); closeMenu(); };
          row.appendChild(s);
        });
        m.appendChild(row);
        const cp = document.createElement('input'); cp.type = 'color'; cp.value = fillColor; cp.style.cssText = 'width:calc(100% - 16px);margin:4px 8px;height:28px';
        cp.oninput = () => { fillColor = cp.value; applyShapeFill(cp.value); };
        m.appendChild(cp);
      });
    });

    const outBtn = mkBtn('▢ Outline ▾', 'Shape Outline', () => {
      openMenu(outBtn, m => {
        addMhdr(m, 'Outline Color');
        const row = document.createElement('div'); row.className = 'kth1-swatch-row';
        ['#1e3a8a','#ea580c','#0f172a','#059669','#64748b','#ffffff','none'].forEach(c => {
          const s = document.createElement('div'); s.className = 'kth1-sw';
          s.style.background = c === 'none' ? 'linear-gradient(135deg,#fff 45%,#ef4444 48%,#ef4444 52%,#fff 55%)' : c;
          s.onclick = () => { applyShapeOutline(c, strokeWidth, strokeDash); closeMenu(); };
          row.appendChild(s);
        });
        m.appendChild(row);
        addMsep(m); addMhdr(m, 'Weight & Dashes');
        addMi(m, 'Thin (1px)', () => applyShapeOutline(strokeColor, 1, ''));
        addMi(m, 'Medium (2px)', () => applyShapeOutline(strokeColor, 2, ''));
        addMi(m, 'Thick (4px)', () => applyShapeOutline(strokeColor, 4, ''));
        addMi(m, 'Dashed', () => applyShapeOutline(strokeColor, strokeWidth, '6,4'));
        addMi(m, 'Dotted', () => applyShapeOutline(strokeColor, strokeWidth, '2,3'));
      });
    });

    const fxBtn = mkBtn('◈ Effects ▾', 'Shape Effects', () => {
      openMenu(fxBtn, m => {
        addMi(m, 'Subtle Shadow', () => applyShapeEffect('shadow-sm'));
        addMi(m, 'Heavy Shadow', () => applyShapeEffect('shadow-lg'));
        addMi(m, 'Reflection', () => applyShapeEffect('reflect'));
        addMi(m, 'Glow (Blue)', () => applyShapeEffect('glow-blue'));
        addMi(m, 'Glow (Orange)', () => applyShapeEffect('glow-orange'));
        addMi(m, 'Soft Edges', () => applyShapeEffect('soft'));
        addMi(m, 'Bevel / 3D', () => applyShapeEffect('bevel'));
        addMsep(m);
        addMi(m, 'Clear Effects', () => applyShapeEffect('none'));
      });
    });

    const drawCol = document.createElement('div'); drawCol.className = 'kth1-rows';
    drawCol.append(fillBtn, outBtn);
    const drawRow = mkRow([sg, arrBtn, qsBtn, drawCol]);
    const drawFxWrap = document.createElement('div'); drawFxWrap.className = 'kth1-rows';
    drawFxWrap.append(fxBtn);
    drawRow.appendChild(drawFxWrap);
    bar.appendChild(mkGrp('Drawing', [drawRow]));

    // 6. EDITING
    const selMenuBtn = mkBtn('↖ Select ▾', 'Select tools', () => {
      openMenu(selMenuBtn, m => {
        addMi(m, 'Select All Slide Text', () => {
          const ed = getActiveEditable(); if (!ed) return;
          const r = document.createRange(); r.selectNodeContents(ed);
          const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
        });
        addMi(m, 'Select All Drawing Objects', () => {
          const card = getActiveSlideCard(); if (!card) return;
          selectObjs(Array.from(card.querySelectorAll('.kth1-obj')));
        });
        addMi(m, 'Selection Pane...', openSelectionPane);
      });
    });
    bar.appendChild(mkGrp('Editing', [
      mkRow([
        mkBtn('🔎 Find', 'Find text', () => openFindPanel(false)),
        mkBtn('⇄ Replace', 'Find & Replace', () => openFindPanel(true))
      ]),
      mkRow([selMenuBtn])
    ]));

    // 7. ADD-INS
    const addinBtn = mkBtn('<span style="font-size:15px">⊞</span><span>Add-ins ▾</span>', 'Kaakitham Add-ins', () => {
      openMenu(addinBtn, m => {
        addMhdr(m, 'Kaakitham Extensions');
        addMi(m, 'Open Smart-Scan QR Studio', () => window.open('./scan.html', '_blank', 'noopener'));
        addMi(m, 'Insert Date / Time Stamp', () => restoreSel(() => document.execCommand('insertText', false, new Date().toLocaleString())));
        addMi(m, 'Insert Quick Badge (New)', () => insertShape('roundrect', 'Badge'));
        addMi(m, 'Copy Active Slide HTML', async () => {
          const ed = getActiveEditable(); if (!ed) return;
          try { await navigator.clipboard.writeText(ed.innerHTML); toast('Slide HTML copied'); }
          catch { toast('Clipboard blocked by browser'); }
        });
      });
    }, 'kth1-tall');
    bar.appendChild(mkGrp('Add-ins', [addinBtn]));

    return bar;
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
    const fp = document.getElementById('kth1-find-panel');
    if (fp && fp.classList.contains('open')) {
      clearHighlights();
      fp.classList.remove('open');
    }
    const sp = document.getElementById('kth1-sel-panel');
    if (sp) sp.classList.remove('open');
    document.querySelectorAll('[data-kt-offset-owner="kth1"]').forEach(el => {
      el.style.marginTop = '';
      delete el.dataset.ktOffsetOwner;
    });
  }

  function attachModeObservers() {
    if (typeof MutationObserver !== 'function') return;
    if (!document.body.dataset.kth1BodyObs) {
      document.body.dataset.kth1BodyObs = '1';
      new MutationObserver(() => syncBar()).observe(document.body, {
        attributes: true,
        attributeFilter: ['class'],
        childList: true
      });
    }
    const rib = document.getElementById('mspptRibbon');
    if (rib && !rib.dataset.kth1RibObs) {
      rib.dataset.kth1RibObs = '1';
      new MutationObserver(() => syncBar()).observe(rib, {
        attributes: true,
        attributeFilter: ['hidden', 'class', 'style']
      });
    }
  }

  /* Mount directly below Kaakitham's native Home PPT ribbon strip */
  function findHomeRibbonAnchor() {
    if (!isPptAddonAllowed()) return null;
    const newSlideBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === 'New Slide' && isVis(b));
    if (!newSlideBtn) return null;
    // Walk up to the horizontal ribbon container that holds New Slide, Duplicate, Delete, Layout, Font, Paragraph
    let cur = newSlideBtn.parentElement;
    while (cur && cur !== document.body) {
      const txt = cur.textContent || '';
      if (txt.includes('Duplicate') && txt.includes('Reset Slide') && txt.includes('Bullets')) {
        return cur;
      }
      cur = cur.parentElement;
    }
    return newSlideBtn.parentElement;
  }

  function syncBar() {
    attachModeObservers();
    const allowed = isPptAddonAllowed();
    const anchor = allowed ? findHomeRibbonAnchor() : null;
    let bar = document.getElementById('kth1-bar');
    if (!allowed || !anchor) {
      if (bar) bar.classList.remove('kth1-show');
      if (!allowed) hideAuxiliaryPanes();
      else closeMenu();
      return;
    }
    if (!bar) bar = buildBar();
    if (bar.previousElementSibling !== anchor) {
      anchor.insertAdjacentElement('afterend', bar);
    }
    bar.classList.add('kth1-show');
    renderSectionBadge();
  }

  /* Deselect / Delete key for drawing objects */
  document.addEventListener('mousedown', e => {
    if (!e.target.closest('.kth1-obj, #kth1-bar, #kth1-menu, .kth1-panel')) {
      selectObjs([]);
    }
  });
  document.addEventListener('keydown', e => {
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    if ((e.key === 'Delete' || e.key === 'Backspace') && selectedObjs.length && tag !== 'INPUT' && tag !== 'TEXTAREA' && !(document.activeElement && document.activeElement.isContentEditable)) {
      e.preventDefault();
      selectedObjs.forEach(o => o.remove());
      selectedObjs = [];
      refreshSelectionPane();
    }
    if (e.ctrlKey && e.key.toLowerCase() === 'f') {
      const bar = document.getElementById('kth1-bar');
      if (bar && bar.classList.contains('kth1-show')) { e.preventDefault(); openFindPanel(false); }
    }
    if (e.ctrlKey && e.key.toLowerCase() === 'h') {
      const bar = document.getElementById('kth1-bar');
      if (bar && bar.classList.contains('kth1-show')) { e.preventDefault(); openFindPanel(true); }
    }
  });

  // Wire any pre-existing .kth1-obj elements after reload/render
  const wireExisting = () => document.querySelectorAll('.kth1-obj').forEach(wireObj);

  document.addEventListener('click', () => setTimeout(() => { syncBar(); wireExisting(); }, 50), true);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { syncBar(); wireExisting(); });
  else { syncBar(); wireExisting(); }
  document.addEventListener('kaakitham:tabchange', () => { syncBar(); wireExisting(); setTimeout(() => { syncBar(); wireExisting(); }, 30); });
  document.addEventListener('kaakitham:modechange', () => { syncBar(); wireExisting(); setTimeout(() => { syncBar(); wireExisting(); }, 30); });
})();
