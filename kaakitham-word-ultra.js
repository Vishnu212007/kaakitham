/* Kaakitham Word Ultra: Interactive Ruler Markers, Overflow Badge, Multi-Level Lists,
   Headings Navigation, KaTeX Equation Editor, Footnotes, Margin Comments,
   Contextual Draw/Table Ribbon, and Saved Signature Profiles.
   Load LAST before </body>:
   <script src="kaakitham-word-ultra.js"></script> */
(function () {
  'use strict';

  const SIG_STORE = 'kaakitham_signatures_v1';
  const KATEX_CSS = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css';
  const KATEX_JS = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js';
  const $ = id => document.getElementById(id);

  let katexPromise = null;
  let eqModal = null;
  let editingEqChip = null;
  let savedRange = null;
  let activeParagraph = null;
  let syncingMarkers = false;
  let rulerMo = null;
  let pageResizeRo = null;

  function notify(msg) {
    if (typeof showToast === 'function') showToast(msg);
  }

  function getPages() {
    if (typeof pages !== 'undefined' && Array.isArray(pages)) return pages;
    if (Array.isArray(window.pages)) return window.pages;
    return [];
  }

  function getZoom() {
    return (typeof zoom === 'number' && zoom > 0) ? zoom : 1;
  }

  function makeId(prefix) {
    if (typeof generateId === 'function') return generateId();
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function commitDoc() {
    if (typeof syncAllEditablesToState === 'function') syncAllEditablesToState();
    if (typeof pushHistorySnapshot === 'function') pushHistorySnapshot();
    if (typeof scheduleAutosave === 'function') scheduleAutosave();
  }

  function saveEditorSelection() {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    const node = range.commonAncestorContainer;
    const el = node.nodeType === 1 ? node : node.parentElement;
    if (el && el.closest('#pagesWrapper .page-editable')) {
      savedRange = range.cloneRange();
      const blk = el.closest('p,div,blockquote,li,h1,h2,h3');
      if (blk && blk.closest('.page-editable') && blk !== blk.closest('.page-editable')) {
        activeParagraph = blk;
      }
    }
  }

  function getActiveEditable() {
    const cards = document.querySelectorAll('#pagesWrapper .doc-page');
    const idx = typeof activePageIndex === 'number' ? activePageIndex : 0;
    const card = cards[idx] || cards[0];
    return card ? card.querySelector('.page-editable') : null;
  }

  function restoreOrDefaultRange() {
    const sel = window.getSelection();
    if (sel && sel.rangeCount) {
      const r = sel.getRangeAt(0);
      const n = r.commonAncestorContainer;
      const el = n.nodeType === 1 ? n : n.parentElement;
      if (el && el.closest('#pagesWrapper .page-editable')) return r.cloneRange();
    }
    if (savedRange && savedRange.startContainer && savedRange.startContainer.isConnected) {
      const n = savedRange.startContainer;
      const el = n.nodeType === 1 ? n : n.parentElement;
      if (el && el.closest('#pagesWrapper .page-editable')) {
        if (sel) {
          sel.removeAllRanges();
          sel.addRange(savedRange);
        }
        return savedRange.cloneRange();
      }
    }
    const ed = getActiveEditable();
    if (!ed) return null;
    const r = document.createRange();
    r.selectNodeContents(ed);
    r.collapse(false);
    ed.focus();
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(r);
    }
    return r;
  }

  /* =================== STYLES =================== */
  const style = document.createElement('style');
  style.textContent = [
    /* Ruler Markers */
    '#mswRuler{overflow:visible!important;}',
    '.kt-ruler-marker{position:absolute;width:12px;height:12px;cursor:ew-resize;z-index:5;transform:translateX(-50%);user-select:none;touch-action:none;}',
    '.kt-ruler-marker-first{top:1px;border-left:6px solid transparent;border-right:6px solid transparent;border-top:9px solid var(--brand);width:0;height:0;}',
    '.kt-ruler-marker-left{bottom:1px;border-left:6px solid transparent;border-right:6px solid transparent;border-bottom:9px solid var(--brand);width:0;height:0;}',
    '.kt-ruler-marker-right{bottom:1px;border-left:6px solid transparent;border-right:6px solid transparent;border-bottom:9px solid #ea580c;width:0;height:0;}',
    '.kt-ruler-tip{position:absolute;top:-22px;transform:translateX(-50%);background:var(--text-main);color:var(--bg-surface);font:600 10px "JetBrains Mono",monospace;padding:2px 5px;border-radius:4px;white-space:nowrap;pointer-events:none;z-index:30;}',
    /* Overflow Badge */
    '.kt-overflow-badge{align-self:flex-end;margin-top:4px;padding:3px 9px;border-radius:999px;border:1px solid rgba(245,158,11,0.45);background:rgba(245,158,11,0.14);color:#b45309;font:600 0.7rem Inter,system-ui,sans-serif;cursor:pointer;display:none;}',
    '[data-theme="dark"] .kt-overflow-badge{color:#fbbf24;}',
    '.kt-overflow-badge.visible{display:inline-flex;align-items:center;gap:5px;}',
    '.kt-overflow-badge:hover{background:rgba(245,158,11,0.24);}',
    /* Multi-level lists */
    '.page-editable ol{list-style-type:decimal;}',
    '.page-editable ol ol{list-style-type:lower-alpha;}',
    '.page-editable ol ol ol{list-style-type:lower-roman;}',
    '.page-editable ul:not(.kt-checklist){list-style-type:disc;}',
    '.page-editable ul:not(.kt-checklist) ul:not(.kt-checklist){list-style-type:circle;}',
    '.page-editable ul:not(.kt-checklist) ul:not(.kt-checklist) ul:not(.kt-checklist){list-style-type:square;}',
    /* KaTeX Equations */
    '.page-editable .kt-equation{display:inline-flex;align-items:center;padding:2px 7px;margin:0 2px;border-radius:5px;background:rgba(79,70,229,0.08);border:1px solid rgba(79,70,229,0.22);cursor:pointer;vertical-align:middle;user-select:none;}',
    '.page-editable .kt-equation:hover{border-color:var(--brand);background:rgba(79,70,229,0.14);}',
    '.kt-eq-tpl-bar{display:flex;flex-wrap:wrap;gap:5px;}',
    '.kt-eq-preview{min-height:68px;display:flex;align-items:center;justify-content:center;padding:12px;border-radius:var(--radius-md);border:1px solid var(--border);background:var(--bg-subtle);color:var(--text-main);overflow-x:auto;}',
    /* Footnotes */
    '.page-editable sup.kt-footnote-ref{color:var(--brand);font-weight:700;cursor:pointer;padding:0 1px;}',
    '.page-editable .kt-footnotes{margin-top:26px;padding-top:10px;border-top:1px solid #cbd5e1;font-size:12.5px;line-height:1.45;color:#334155;}',
    '.page-editable .kt-footnote-item{display:flex;align-items:flex-start;gap:6px;margin:4px 0;}',
    '.page-editable .kt-footnote-num{font-weight:700;color:var(--brand);user-select:none;flex-shrink:0;}',
    '.page-editable .kt-footnote-text{flex:1;min-width:40px;outline:none;}',
    /* Margin Comments */
    '.page-editable mark.kt-comment-anchor{background:rgba(250,204,21,0.38);color:inherit;border-bottom:2px solid #eab308;border-radius:2px;padding:0 1px;}',
    '.page-editable mark.kt-comment-anchor.is-resolved{background:transparent;border-bottom-color:rgba(148,163,184,0.45);}',
    '.kt-margin-comments{position:absolute;top:52px;right:10px;width:196px;display:flex;flex-direction:column;gap:8px;z-index:24;pointer-events:auto;}',
    '.kt-comment-card{background:var(--bg-surface);color:var(--text-main);border:1px solid #eab308;border-radius:8px;padding:7px 8px;box-shadow:var(--shadow-md);font-size:0.72rem;display:flex;flex-direction:column;gap:5px;}',
    '.kt-comment-card.is-resolved{opacity:0.65;border-color:var(--success);}',
    '.kt-comment-quote{font-size:0.66rem;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-style:italic;}',
    '.kt-comment-input{width:100%;min-height:42px;resize:vertical;border:1px solid var(--border);border-radius:5px;background:var(--bg-subtle);color:var(--text-main);font:inherit;padding:4px 6px;outline:none;}',
    '.kt-comment-actions{display:flex;justify-content:flex-end;gap:4px;}',
    'body.kaakitham-capturing .kt-comment-card.is-resolved,body.kaakitham-capturing .kt-comment-actions,body.kaakitham-capturing .kt-overflow-badge{display:none!important;}',
    '@media print{.kt-comment-card.is-resolved,.kt-comment-actions,.kt-overflow-badge{display:none!important;}}',
    /* Saved Signatures */
    '.kt-sig-strip{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px;background:var(--bg-subtle);border:1px solid var(--border);border-radius:var(--radius-md);}',
    '.kt-sig-thumb{position:relative;width:78px;height:38px;border:1px solid var(--border-strong);border-radius:6px;background:#ffffff;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:2px;}',
    '.kt-sig-thumb:hover{border-color:var(--brand);}',
    '.kt-sig-thumb img{max-width:100%;max-height:100%;object-fit:contain;pointer-events:none;}',
    '.kt-sig-del{position:absolute;top:-6px;right:-6px;width:16px;height:16px;border-radius:999px;border:1px solid var(--border-strong);background:var(--bg-surface);color:#ef4444;font-size:11px;font-weight:700;line-height:1;display:flex;align-items:center;justify-content:center;cursor:pointer;}'
  ].join('');
  document.head.appendChild(style);

  /* =================== 1. INTERACTIVE HORIZONTAL RULER =================== */
  function syncRulerMarkers() {
    const ruler = $('mswRuler');
    if (!ruler || ruler.hidden) return;
    const card = document.querySelectorAll('#pagesWrapper .doc-page')[typeof activePageIndex === 'number' ? activePageIndex : 0];
    if (!card || card.classList.contains('ppt-slide')) return;
    const ed = card.querySelector('.page-editable');
    if (!ed) return;

    const rulerW = Math.max(100, parseFloat(ruler.style.width) || card.offsetWidth || 794);
    const cs = window.getComputedStyle(card);
    const padL = parseFloat(cs.paddingLeft) || 64;
    const edCs = window.getComputedStyle(ed);
    const curPadR = parseFloat(ed.style.paddingRight || edCs.paddingRight || '0') || 0;
    const para = (activeParagraph && activeParagraph.isConnected && ed.contains(activeParagraph))
      ? activeParagraph
      : ed.querySelector('p,h1,h2,h3,blockquote,li');
    const paraPadL = para ? (parseFloat(para.style.paddingLeft || '0') || 0) : 0;
    const paraIndent = para ? (parseFloat(para.style.textIndent || '0') || 0) : 0;

    const leftX = Math.max(8, Math.min(rulerW - 60, padL + paraPadL));
    const firstX = Math.max(8, Math.min(rulerW - 60, leftX + paraIndent));
    const rightX = Math.max(leftX + 40, Math.min(rulerW - 8, rulerW - (parseFloat(cs.paddingRight) || 64) - curPadR));

    syncingMarkers = true;
    try {
      let mFirst = ruler.querySelector('.kt-ruler-marker-first');
      let mLeft = ruler.querySelector('.kt-ruler-marker-left');
      let mRight = ruler.querySelector('.kt-ruler-marker-right');
      if (!mFirst) {
        mFirst = document.createElement('div');
        mFirst.className = 'kt-ruler-marker kt-ruler-marker-first';
        mFirst.title = 'Drag First-Line Indent';
        mFirst.addEventListener('pointerdown', e => startRulerDrag(e, 'first'));
        ruler.appendChild(mFirst);
      }
      if (!mLeft) {
        mLeft = document.createElement('div');
        mLeft.className = 'kt-ruler-marker kt-ruler-marker-left';
        mLeft.title = 'Drag Left Indent';
        mLeft.addEventListener('pointerdown', e => startRulerDrag(e, 'left'));
        ruler.appendChild(mLeft);
      }
      if (!mRight) {
        mRight = document.createElement('div');
        mRight.className = 'kt-ruler-marker kt-ruler-marker-right';
        mRight.title = 'Drag Right Margin';
        mRight.addEventListener('pointerdown', e => startRulerDrag(e, 'right'));
        ruler.appendChild(mRight);
      }
      mFirst.style.left = `${Math.round(firstX)}px`;
      mLeft.style.left = `${Math.round(leftX)}px`;
      mRight.style.left = `${Math.round(rightX)}px`;
    } finally {
      syncingMarkers = false;
    }
  }

  function startRulerDrag(e, kind) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const ruler = $('mswRuler');
    const card = document.querySelectorAll('#pagesWrapper .doc-page')[typeof activePageIndex === 'number' ? activePageIndex : 0];
    const ed = card ? card.querySelector('.page-editable') : null;
    if (!ruler || !card || !ed) return;

    const z = getZoom();
    const rulerW = Math.max(100, parseFloat(ruler.style.width) || card.offsetWidth || 794);
    const cs = window.getComputedStyle(card);
    const padL = parseFloat(cs.paddingLeft) || 64;
    const padR = parseFloat(cs.paddingRight) || 64;
    const para = (activeParagraph && activeParagraph.isConnected && ed.contains(activeParagraph))
      ? activeParagraph
      : ed.querySelector('p,h1,h2,h3,blockquote,li');

    const marker = e.currentTarget;
    const startX = e.clientX;
    const pointerId = e.pointerId;
    const origMarkerX = parseFloat(marker.style.left) || padL;
    if (marker.setPointerCapture && Number.isFinite(pointerId)) {
      try { marker.setPointerCapture(pointerId); } catch (_) {}
    }

    const tip = document.createElement('div');
    tip.className = 'kt-ruler-tip';
    ruler.appendChild(tip);

    let changed = false;
    const onMove = ev => {
      if (Number.isFinite(pointerId) && ev.pointerId !== pointerId) return;
      const dx = (ev.clientX - startX) / z;
      const nextX = Math.max(8, Math.min(rulerW - 8, Math.round(origMarkerX + dx)));
      marker.style.left = `${nextX}px`;
      tip.style.left = `${nextX}px`;
      changed = true;

      if (kind === 'left' && para) {
        const val = Math.max(0, Math.round(nextX - padL));
        para.style.paddingLeft = `${val}px`;
        tip.textContent = `Indent: ${val}px`;
      } else if (kind === 'first' && para) {
        const baseLeft = padL + (parseFloat(para.style.paddingLeft || '0') || 0);
        const val = Math.round(nextX - baseLeft);
        para.style.textIndent = `${val}px`;
        tip.textContent = `1st Line: ${val}px`;
      } else if (kind === 'right') {
        const val = Math.max(0, Math.round((rulerW - padR) - nextX));
        ed.style.paddingRight = `${val}px`;
        tip.textContent = `Right: ${val}px`;
      }
    };

    const onUp = ev => {
      if (ev && Number.isFinite(pointerId) && ev.pointerId !== pointerId) return;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      tip.remove();
      if (changed) commitDoc();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  function observeRuler() {
    const ruler = $('mswRuler');
    if (!ruler || rulerMo || typeof MutationObserver !== 'function') return;
    rulerMo = new MutationObserver(() => {
      if (!syncingMarkers) syncRulerMarkers();
    });
    rulerMo.observe(ruler, { childList: true, attributes: true, attributeFilter: ['hidden', 'style'] });
    syncRulerMarkers();
  }

  /* =================== 2. AUTO PAGE-OVERFLOW BADGE =================== */
  function updateOverflowBadges() {
    const frames = document.querySelectorAll('#pagesWrapper .page-frame');
    const list = getPages();
    const isWeb = document.body.classList.contains('msw-web-layout');

    frames.forEach((frame, idx) => {
      const card = frame.querySelector('.doc-page');
      const ed = card ? card.querySelector('.page-editable') : null;
      const p = list[idx];
      let badge = frame.querySelector('.page-overflow-btn');
      if (!card || !ed || !p || p.isSlide || isWeb) {
        if (badge) badge.classList.remove('visible');
        return;
      }
      const padB = parseFloat(window.getComputedStyle(card).paddingBottom) || 56;
      const isOverflow = ed.scrollHeight > (card.clientHeight - padB + 12) && ed.children.length > 1;
      if (!badge && isOverflow) {
        badge = document.createElement('button');
        badge.type = 'button';
        badge.className = 'page-overflow-btn kaakitham-export-hide';
        badge.textContent = 'Split overflow';
        badge.title = 'Move overflowing content to a new page';
        badge.addEventListener('click', () => {
          if (typeof window.splitPageOverflow === 'function') window.splitPageOverflow(idx);
        });
        const actionBar = frame.querySelector('.page-chip-actions');
        if (actionBar) actionBar.prepend(badge);
        else frame.appendChild(badge);
      }
      if (badge) badge.classList.toggle('visible', isOverflow);
    });
  }

  function observePageHeights() {
    if (typeof ResizeObserver !== 'function') return;
    if (!pageResizeRo) {
      pageResizeRo = new ResizeObserver(updateOverflowBadges);
    }
    pageResizeRo.disconnect();
    document.querySelectorAll('#pagesWrapper .page-editable').forEach(ed => pageResizeRo.observe(ed));
    updateOverflowBadges();
  }

  let overflowUpdatePending = false;
  function scheduleOverflowUpdate() {
    if (overflowUpdatePending) return;
    overflowUpdatePending = true;
    requestAnimationFrame(() => {
      overflowUpdatePending = false;
      updateOverflowBadges();
    });
  }

  /* =================== 3. SMART MULTI-LEVEL LISTS =================== */
  function listNestingDepth(li) {
    let d = 0;
    let cur = li.parentElement;
    while (cur && cur.closest('.page-editable')) {
      if (cur.tagName === 'UL' || cur.tagName === 'OL') d++;
      cur = cur.parentElement;
    }
    return d;
  }

  function handleListTab(e) {
    if (e.key !== 'Tab' || e.ctrlKey || e.metaKey || e.altKey) return;
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const node = sel.anchorNode;
    const el = node ? (node.nodeType === 1 ? node : node.parentElement) : null;
    if (!el || !el.closest('#pagesWrapper .page-editable')) return;
    if (el.closest('td, th')) return;
    const li = el.closest('li');
    if (!li || li.classList.contains('kt-checklist-item')) return;
    const parentList = li.parentElement;
    if (!parentList || (parentList.tagName !== 'UL' && parentList.tagName !== 'OL')) return;

    e.preventDefault();
    e.stopImmediatePropagation();

    const beforeDepth = listNestingDepth(li);
    if (e.shiftKey && beforeDepth === 1) return;
    document.execCommand(e.shiftKey ? 'outdent' : 'indent', false, null);

    if (!e.shiftKey && li.isConnected && listNestingDepth(li) === beforeDepth) {
      const prevLi = li.previousElementSibling;
      if (prevLi && prevLi.tagName === 'LI') {
        const listTag = parentList.tagName.toLowerCase();
        let sub = Array.from(prevLi.children).find(c => c.tagName === parentList.tagName);
        if (!sub) {
          sub = document.createElement(listTag);
          prevLi.appendChild(sub);
        }
        sub.appendChild(li);
        const r = document.createRange();
        r.selectNodeContents(li);
        r.collapse(false);
        sel.removeAllRanges();
        sel.addRange(r);
      }
    } else if (e.shiftKey && li.isConnected && listNestingDepth(li) === beforeDepth) {
      const containingItem = parentList.parentElement;
      const outerList = containingItem && containingItem.parentElement;
      if (containingItem && containingItem.tagName === 'LI' &&
          outerList && /^(UL|OL)$/.test(outerList.tagName)) {
        containingItem.after(li);
        const r = document.createRange();
        r.selectNodeContents(li);
        r.collapse(false);
        sel.removeAllRanges();
        sel.addRange(r);
      }
    }
    commitDoc();
  }

  /* =================== 4. HEADINGS NAVIGATION PANE =================== */
  function upgradeOutlineTabLabel() {
    const btn = $('mswNavOutlineBtn');
    if (btn && btn.textContent.trim() === 'Outline') {
      btn.textContent = 'Headings';
    }
  }

  /* =================== 5. MATH EQUATION EDITOR (KaTeX) =================== */
  function ensureKatex() {
    if (window.katex) return Promise.resolve(window.katex);
    if (katexPromise) return katexPromise;
    katexPromise = new Promise((resolve, reject) => {
      if (!document.querySelector(`link[href="${KATEX_CSS}"]`)) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = KATEX_CSS;
        document.head.appendChild(link);
      }
      const script = document.createElement('script');
      script.src = KATEX_JS;
      script.onload = () => {
        if (window.katex) resolve(window.katex);
        else { katexPromise = null; reject(new Error('KaTeX failed to initialize')); }
      };
      script.onerror = () => {
        katexPromise = null;
        reject(new Error('Failed to load KaTeX (offline or CDN blocked)'));
      };
      document.head.appendChild(script);
    });
    return katexPromise;
  }

  function renderEquationChip(chip, latex) {
    chip.setAttribute('data-latex', latex);
    if (window.katex) {
      try {
        window.katex.render(latex, chip, { throwOnError: false, displayMode: false });
        return;
      } catch (_) {}
    }
    chip.textContent = latex;
  }

  function ensureEquationModal() {
    if (eqModal) return;
    eqModal = document.createElement('div');
    eqModal.className = 'modal-backdrop';
    eqModal.id = 'ktEquationModal';
    eqModal.setAttribute('role', 'dialog');
    eqModal.setAttribute('aria-modal', 'true');
    eqModal.setAttribute('aria-label', 'Math Equation Editor');

    const templates = [
      ['a/b', '\\frac{a}{b}'],
      ['∫', '\\int_{a}^{b} f(x)\\,dx'],
      ['∑', '\\sum_{i=1}^{n} x_i'],
      ['√', '\\sqrt{x^2 + y^2}'],
      ['Matrix', '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}'],
      ['α', '\\alpha'],
      ['β', '\\beta'],
      ['θ', '\\theta'],
      ['π', '\\pi'],
      ['Δ', '\\Delta'],
      ['∞', '\\infty']
    ];

    eqModal.innerHTML =
      '<div class="modal-card" style="max-width:480px;">' +
      '  <div style="display:flex;justify-content:space-between;align-items:center;">' +
      '    <strong>Math Equation (KaTeX)</strong>' +
      '    <button type="button" class="tool-btn" id="ktEqClose" aria-label="Close">✕</button>' +
      '  </div>' +
      '  <div class="kt-eq-tpl-bar" id="ktEqTemplates"></div>' +
      '  <textarea class="input-sm" id="ktEqInput" rows="3" placeholder="Enter LaTeX e.g. \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}" style="width:100%;height:auto;padding:8px;font-family:\'JetBrains Mono\',monospace;"></textarea>' +
      '  <div class="kt-eq-preview" id="ktEqPreview">Loading KaTeX...</div>' +
      '  <div style="display:flex;justify-content:flex-end;gap:8px;">' +
      '    <button type="button" class="btn" id="ktEqCancel">Cancel</button>' +
      '    <button type="button" class="btn btn-primary" id="ktEqInsert">Insert Equation</button>' +
      '  </div>' +
      '</div>';
    document.body.appendChild(eqModal);

    const tplBar = $('ktEqTemplates');
    templates.forEach(([label, snippet]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-sm';
      b.textContent = label;
      b.title = snippet;
      b.addEventListener('click', () => {
        const inp = $('ktEqInput');
        const start = inp.selectionStart ?? inp.value.length;
        const end = inp.selectionEnd ?? inp.value.length;
        inp.value = inp.value.slice(0, start) + snippet + inp.value.slice(end);
        inp.focus();
        inp.setSelectionRange(start + snippet.length, start + snippet.length);
        updateEqPreview();
      });
      tplBar.appendChild(b);
    });

    const close = () => {
      eqModal.classList.remove('open');
      editingEqChip = null;
    };
    $('ktEqClose').addEventListener('click', close);
    $('ktEqCancel').addEventListener('click', close);
    eqModal.addEventListener('click', e => { if (e.target === eqModal) close(); });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && eqModal.classList.contains('open')) close();
    });

    const updateEqPreview = () => {
      const prev = $('ktEqPreview');
      const latex = ($('ktEqInput').value || '').trim();
      if (!latex) {
        prev.textContent = 'Enter a LaTeX expression above';
        return;
      }
      if (window.katex) {
        try {
          window.katex.render(latex, prev, { throwOnError: false, displayMode: true });
          return;
        } catch (_) {}
      }
      prev.textContent = latex;
    };

    $('ktEqInput').addEventListener('input', updateEqPreview);

    $('ktEqInsert').addEventListener('click', () => {
      const latex = ($('ktEqInput').value || '').trim();
      if (!latex) {
        notify('Enter a LaTeX equation');
        $('ktEqInput').focus();
        return;
      }
      if (editingEqChip && editingEqChip.isConnected) {
        renderEquationChip(editingEqChip, latex);
        commitDoc();
        close();
        notify('Equation updated');
        return;
      }

      const range = restoreOrDefaultRange();
      if (!range) {
        close();
        return notify('Open a document page first');
      }
      const chip = document.createElement('span');
      chip.className = 'kt-equation';
      chip.contentEditable = 'false';
      renderEquationChip(chip, latex);

      const space = document.createTextNode('\u00A0');
      range.deleteContents();
      range.insertNode(space);
      range.insertNode(chip);
      range.setStartAfter(space);
      range.collapse(true);
      const sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(range);
      }
      savedRange = range.cloneRange();
      commitDoc();
      close();
      notify('Equation inserted');
    });
  }

  async function openEquationModal(existingChip) {
    if (!getPages().length) return notify('Create or open a document first');
    saveEditorSelection();
    ensureEquationModal();
    editingEqChip = existingChip || null;
    $('ktEqInput').value = existingChip ? (existingChip.getAttribute('data-latex') || '') : '\\frac{a}{b}';
    $('ktEqInsert').textContent = existingChip ? 'Update Equation' : 'Insert Equation';
    eqModal.classList.add('open');
    $('ktEqInput').focus();
    try {
      await ensureKatex();
    } catch (err) {
      notify(err.message || 'KaTeX unavailable — falling back to raw LaTeX');
    }
    const prev = $('ktEqPreview');
    const latex = ($('ktEqInput').value || '').trim();
    if (window.katex && latex) {
      window.katex.render(latex, prev, { throwOnError: false, displayMode: true });
    } else {
      prev.textContent = latex;
    }
  }

  function hydrateEquationsInDom() {
    const chips = document.querySelectorAll('#pagesWrapper .page-editable .kt-equation[data-latex]');
    if (!chips.length) return;
    if (window.katex) {
      chips.forEach(c => renderEquationChip(c, c.getAttribute('data-latex') || ''));
    } else {
      ensureKatex().then(() => {
        document.querySelectorAll('#pagesWrapper .page-editable .kt-equation[data-latex]').forEach(c => {
          renderEquationChip(c, c.getAttribute('data-latex') || '');
        });
      }).catch(() => {});
    }
  }

  /* =================== 6. FOOTNOTES =================== */
  function renumberFootnotes() {
    let counter = 0;
    const refs = document.querySelectorAll('#pagesWrapper .page-editable sup.kt-footnote-ref');
    const idToNum = new Map();
    refs.forEach(ref => {
      counter++;
      const id = ref.getAttribute('data-fn-id');
      if (id) idToNum.set(id, counter);
      ref.textContent = String(counter);
    });
    document.querySelectorAll('#pagesWrapper .page-editable .kt-footnote-item').forEach(item => {
      const id = item.getAttribute('data-fn-id');
      if (id && !idToNum.has(id)) {
        item.remove();
        return;
      }
      const numEl = item.querySelector('.kt-footnote-num');
      if (numEl && id) numEl.textContent = `${idToNum.get(id)}.`;
    });
    document.querySelectorAll('#pagesWrapper .page-editable .kt-footnotes').forEach(box => {
      if (!box.querySelector('.kt-footnote-item')) box.remove();
    });
  }

  function insertFootnote() {
    const range = restoreOrDefaultRange();
    if (!range) return notify('Place cursor inside a document page first');
    const anc = range.startContainer && (range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement);
    if (anc && anc.closest && anc.closest('.kt-footnotes')) {
      return notify('Cannot insert a footnote inside another footnote');
    }
    const ed = getActiveEditable();
    if (!ed) return;

    const fnId = makeId('fn');
    const ref = document.createElement('sup');
    ref.className = 'kt-footnote-ref';
    ref.contentEditable = 'false';
    ref.setAttribute('data-fn-id', fnId);
    ref.textContent = '?';

    range.deleteContents();
    range.insertNode(ref);
    range.setStartAfter(ref);
    range.collapse(true);

    let box = ed.querySelector('.kt-footnotes');
    if (!box) {
      box = document.createElement('div');
      box.className = 'kt-footnotes';
      box.setAttribute('data-kt-footnotes', 'true');
      ed.appendChild(box);
    }

    const item = document.createElement('div');
    item.className = 'kt-footnote-item';
    item.setAttribute('data-fn-id', fnId);
    item.innerHTML = `<span class="kt-footnote-num" contenteditable="false">1.</span><span class="kt-footnote-text" contenteditable="true">Footnote text</span>`;
    box.appendChild(item);

    renumberFootnotes();
    const txt = item.querySelector('.kt-footnote-text');
    if (txt) {
      const r = document.createRange();
      r.selectNodeContents(txt);
      const sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(r);
      }
      txt.focus();
    }
    commitDoc();
    notify('Footnote inserted');
  }

  /* =================== 7. MARGIN COMMENTS =================== */
  function renderMarginCommentsOnPages() {
    const list = getPages();
    const cards = document.querySelectorAll('#pagesWrapper .doc-page');
    cards.forEach((card, idx) => {
      card.querySelectorAll('.kt-margin-comments').forEach(n => n.remove());
      const p = list[idx];
      if (!p || !Array.isArray(p.comments) || !p.comments.length) return;

      const panel = document.createElement('div');
      panel.className = 'kt-margin-comments';
      p.comments.forEach(cmt => {
        const box = document.createElement('div');
        box.className = `kt-comment-card${cmt.resolved ? ' is-resolved' : ''}`;
        box.dataset.commentId = cmt.id;

        const quote = document.createElement('div');
        quote.className = 'kt-comment-quote';
        quote.textContent = cmt.quote ? `“${cmt.quote}”` : 'Comment';

        const ta = document.createElement('textarea');
        ta.className = 'kt-comment-input';
        ta.placeholder = 'Write comment...';
        ta.value = cmt.text || '';
        ta.addEventListener('input', () => {
          cmt.text = ta.value;
          if (typeof scheduleAutosave === 'function') scheduleAutosave();
        });
        ta.addEventListener('change', () => {
          if (typeof pushHistorySnapshot === 'function') pushHistorySnapshot();
        });

        const acts = document.createElement('div');
        acts.className = 'kt-comment-actions';

        const resBtn = document.createElement('button');
        resBtn.type = 'button';
        resBtn.className = 'btn btn-sm';
        resBtn.textContent = cmt.resolved ? 'Reopen' : 'Resolve';
        resBtn.addEventListener('click', () => {
          cmt.resolved = !cmt.resolved;
          const anchor = card.querySelector(`mark.kt-comment-anchor[data-comment-id="${cmt.id}"]`);
          if (anchor) anchor.classList.toggle('is-resolved', cmt.resolved);
          renderMarginCommentsOnPages();
          commitDoc();
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn-sm';
        delBtn.style.color = 'var(--danger)';
        delBtn.textContent = 'Delete';
        delBtn.addEventListener('click', () => {
          p.comments = p.comments.filter(c => c.id !== cmt.id);
          const anchor = card.querySelector(`mark.kt-comment-anchor[data-comment-id="${cmt.id}"]`);
          if (anchor) {
            const parent = anchor.parentNode;
            while (anchor.firstChild) parent.insertBefore(anchor.firstChild, anchor);
            anchor.remove();
          }
          renderMarginCommentsOnPages();
          commitDoc();
        });

        acts.append(resBtn, delBtn);
        box.append(quote, ta, acts);
        panel.appendChild(box);
      });
      card.appendChild(panel);
    });
  }

  function addMarginComment() {
    const list = getPages();
    if (!list.length) return notify('Create or open a document first');
    const range = restoreOrDefaultRange();
    if (!range) return notify('Select text in a document page first');
    const ed = getActiveEditable();
    if (!ed) return;
    const cards = Array.from(document.querySelectorAll('#pagesWrapper .doc-page'));
    const idx = cards.indexOf(ed.closest('.doc-page'));
    const pageObj = list[idx >= 0 ? idx : 0];
    if (!pageObj) return;

    const cmtId = makeId('cmt');
    let quoteText = range.toString().trim();

    const mark = document.createElement('mark');
    mark.className = 'kt-comment-anchor';
    mark.setAttribute('data-comment-id', cmtId);

    if (!range.collapsed) {
      try {
        mark.appendChild(range.extractContents());
        range.insertNode(mark);
      } catch (_) {
        mark.textContent = quoteText || 'Note';
        range.insertNode(mark);
      }
    } else {
      quoteText = 'Comment';
      mark.textContent = '💬';
      range.insertNode(mark);
    }

    if (!Array.isArray(pageObj.comments)) pageObj.comments = [];
    pageObj.comments.push({
      id: cmtId,
      quote: quoteText.slice(0, 60),
      text: '',
      resolved: false,
      createdAt: Date.now()
    });

    renderMarginCommentsOnPages();
    commitDoc();
    const ta = document.querySelector(`.kt-comment-card[data-comment-id="${cmtId}"] .kt-comment-input`);
    if (ta) ta.focus();
    notify('Margin comment added');
  }

  /* =================== 8. COMPACT CONTEXTUAL RIBBON =================== */
  function wireDrawAndTableContext() {
    if (typeof window.toggleDrawMode === 'function') {
      const origToggleDraw = window.toggleDrawMode;
      window.toggleDrawMode = function () {
        const res = origToggleDraw.apply(this, arguments);
        if (typeof drawMode !== 'undefined' && drawMode && $('mswTableTools')) {
          $('mswTableTools').hidden = true;
        }
        return res;
      };
    }

    document.addEventListener('mousedown', e => {
      const target = e.target instanceof Element ? e.target : null;
      if (!target) return;
      if (target.closest('#pagesWrapper .page-editable table')) {
        if (typeof drawMode !== 'undefined' && drawMode && typeof window.toggleDrawMode === 'function') {
          window.toggleDrawMode();
        }
      }
    }, true);
  }

  /* =================== 9. SAVED SIGNATURE PROFILES =================== */
  function loadSavedSignatures() {
    try {
      const parsed = JSON.parse(localStorage.getItem(SIG_STORE) || '[]');
      return Array.isArray(parsed)
        ? parsed.filter(u => typeof u === 'string' && /^data:image\/(png|jpe?g|webp);base64,/i.test(u)).slice(0, 4)
        : [];
    } catch (_) {
      return [];
    }
  }

  function saveSignaturesList(arr) {
    try {
      localStorage.setItem(SIG_STORE, JSON.stringify(arr.slice(0, 4)));
      return true;
    } catch (_) {
      return false;
    }
  }

  function renderSavedSigStrip() {
    const strip = $('ktSavedSigStrip');
    if (!strip) return;
    const list = loadSavedSignatures();
    strip.innerHTML = '';
    if (!list.length) {
      strip.innerHTML = '<span style="font-size:0.72rem;color:var(--text-muted);">No saved signatures yet (up to 4 saved locally)</span>';
      return;
    }
    list.forEach((dataUrl, i) => {
      const thumb = document.createElement('div');
      thumb.className = 'kt-sig-thumb';
      thumb.title = 'Click to insert saved signature';
      const img = document.createElement('img');
      img.src = dataUrl;
      img.alt = `Saved signature ${i + 1}`;
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'kt-sig-del';
      del.textContent = '×';
      del.title = 'Remove saved signature';
      del.addEventListener('click', e => {
        e.stopPropagation();
        const next = loadSavedSignatures().filter((_, idx) => idx !== i);
        if (saveSignaturesList(next)) renderSavedSigStrip();
        else notify('Could not update saved signatures. Check browser storage availability.');
      });
      thumb.addEventListener('click', () => {
        if (typeof closeSignatureModal === 'function') closeSignatureModal();
        if (typeof execCmd === 'function') {
          execCmd('insertHTML', `<img src="${dataUrl}" alt="Signature" style="max-height:70px;display:inline-block;" />`);
        }
      });
      thumb.append(img, del);
      strip.appendChild(thumb);
    });
  }

  function enhanceSignatureModal() {
    const modal = $('sigModal');
    const card = modal ? modal.querySelector('.modal-card') : null;
    const pad = $('sigPad');
    if (!card || !pad || $('ktSavedSigStrip')) return;

    const strip = document.createElement('div');
    strip.id = 'ktSavedSigStrip';
    strip.className = 'kt-sig-strip';
    pad.insertAdjacentElement('afterend', strip);

    const actionsRow = card.querySelector('div[style*="justify-content:flex-end"]');
    if (actionsRow) {
      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'btn';
      saveBtn.id = 'ktSaveSigBtn';
      saveBtn.textContent = 'Save Signature';
      saveBtn.addEventListener('click', () => {
        let dataUrl;
        try {
          dataUrl = pad.toDataURL();
          const blank = document.createElement('canvas');
          blank.width = pad.width;
          blank.height = pad.height;
          if (dataUrl === blank.toDataURL()) {
            notify('Draw a signature before saving it');
            return;
          }
        } catch (_) {
          notify('Could not read the signature canvas');
          return;
        }
        const list = loadSavedSignatures().filter(u => u !== dataUrl);
        list.unshift(dataUrl);
        if (!saveSignaturesList(list.slice(0, 4))) {
          notify('Could not save signature. Check browser storage availability.');
          return;
        }
        renderSavedSigStrip();
        notify('Signature saved locally');
      });
      actionsRow.insertBefore(saveBtn, actionsRow.firstChild);
    }
    renderSavedSigStrip();
  }

  /* =================== RIBBON BUTTONS & WRAPPERS =================== */
  function mountRibbonButtons() {
    const insertPanel = $('mswPanelInsert');
    if (insertPanel && !$('ktEquationBtn')) {
      const grp = document.createElement('div');
      grp.className = 'msw-control-group msw-word-only';
      grp.innerHTML = '<span class="msw-group-label">Academic</span>';

      const eqBtn = document.createElement('button');
      eqBtn.type = 'button';
      eqBtn.className = 'tool-btn msw-action msw-word-only';
      eqBtn.id = 'ktEquationBtn';
      eqBtn.title = 'Insert Math Equation (KaTeX)';
      eqBtn.textContent = 'Equation';
      eqBtn.addEventListener('mousedown', e => e.preventDefault());
      eqBtn.addEventListener('click', () => openEquationModal(null));

      const fnBtn = document.createElement('button');
      fnBtn.type = 'button';
      fnBtn.className = 'tool-btn msw-action msw-word-only';
      fnBtn.id = 'ktFootnoteBtn';
      fnBtn.title = 'Insert Footnote';
      fnBtn.textContent = 'Footnote';
      fnBtn.addEventListener('mousedown', e => e.preventDefault());
      fnBtn.addEventListener('click', insertFootnote);

      grp.append(eqBtn, fnBtn);
      insertPanel.appendChild(grp);
    }

    const reviewPanel = $('mswPanelReview');
    if (reviewPanel && !$('ktNewCommentBtn')) {
      const grp = document.createElement('div');
      grp.className = 'msw-control-group';
      grp.innerHTML = '<span class="msw-group-label">Comments</span>';

      const cmtBtn = document.createElement('button');
      cmtBtn.type = 'button';
      cmtBtn.className = 'tool-btn msw-action';
      cmtBtn.id = 'ktNewCommentBtn';
      cmtBtn.title = 'Add Margin Comment on selection';
      cmtBtn.textContent = 'New Comment';
      cmtBtn.addEventListener('mousedown', e => e.preventDefault());
      cmtBtn.addEventListener('click', addMarginComment);

      grp.appendChild(cmtBtn);
      reviewPanel.appendChild(grp);
    }
  }

  if (typeof window.clonePages === 'function') {
    const origClone = window.clonePages;
    window.clonePages = function (src) {
      const cloned = origClone.call(this, src);
      if (Array.isArray(src) && Array.isArray(cloned)) {
        for (let i = 0; i < cloned.length; i++) {
          if (src[i] && Array.isArray(src[i].comments)) {
            cloned[i].comments = src[i].comments.map(c => Object.assign({}, c));
          }
        }
      }
      return cloned;
    };
  }

  if (typeof window.renderPages === 'function') {
    const origRender = window.renderPages;
    window.renderPages = function () {
      const res = origRender.apply(this, arguments);
      observeRuler();
      syncRulerMarkers();
      observePageHeights();
      hydrateEquationsInDom();
      renumberFootnotes();
      renderMarginCommentsOnPages();
      return res;
    };
  }

  const origPalette = window.buildPaletteCommands;
  if (typeof origPalette === 'function') {
    window.buildPaletteCommands = function () {
      origPalette.apply(this, arguments);
      if (!Array.isArray(paletteItems)) return;
      [
        { label: 'Insert Math Equation (KaTeX)', run: () => openEquationModal(null) },
        { label: 'Insert Footnote', run: insertFootnote },
        { label: 'Add Margin Comment', run: addMarginComment }
      ].forEach(cmd => {
        if (!paletteItems.some(i => i && i.label === cmd.label)) paletteItems.push({ kbd: '', ...cmd });
      });
    };
  }

  document.addEventListener('selectionchange', () => {
    saveEditorSelection();
    syncRulerMarkers();
  });

  let fnRenumberPending = false;
  document.addEventListener('input', e => {
    const target = e.target instanceof Element ? e.target : null;
    if (target && target.closest('#pagesWrapper .page-editable')) {
      scheduleOverflowUpdate();
      if (!fnRenumberPending && document.querySelector('#pagesWrapper .kt-footnote-ref, #pagesWrapper .kt-footnote-item')) {
        fnRenumberPending = true;
        requestAnimationFrame(() => {
          fnRenumberPending = false;
          renumberFootnotes();
        });
      }
    }
  }, true);
  window.addEventListener('resize', scheduleOverflowUpdate);

  document.addEventListener('dblclick', e => {
    const target = e.target instanceof Element ? e.target : null;
    const eq = target && target.closest('#pagesWrapper .page-editable .kt-equation');
    if (eq) {
      e.preventDefault();
      openEquationModal(eq);
    }
  });

  document.addEventListener('keydown', handleListTab, true);

  function boot() {
    upgradeOutlineTabLabel();
    mountRibbonButtons();
    enhanceSignatureModal();
    wireDrawAndTableContext();
    observeRuler();
    observePageHeights();
    hydrateEquationsInDom();
    renumberFootnotes();
    renderMarginCommentsOnPages();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
