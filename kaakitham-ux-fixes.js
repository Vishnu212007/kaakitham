/*!
 * Kaakitham UX Fixes (kaakitham-ux-fixes.js) — Phase 2 + Phase 3 Polish
 *   1. True Free-Drag & Resize for Signatures & Images on Word/PDF/PPT Pages:
 *      - Automatically makes inserted signatures freely draggable anywhere on the page.
 *      - Blocks empty/blank signature insertion by inspecting canvas pixels first.
 *      - Auto-hides the legacy inline image toolbar when free-drag activates.
 *   2. PPT Slide Layering & Active-Slide Sync Fix:
 *      - Ensures full-bleed Cinema/3D effects (.kk-fx-layer) sit cleanly above old slide
 *        charts/placeholders (z-index: 60) and adds a 1-click "Remove" button next to Edit.
 *      - Syncs .active and window.activePageIndex whenever you click any slide or thumbnail.
 *   3. Clean Blank Pages Utility:
 *      - Removes empty blank pages from imported .docx reports in 1 click.
 *   4. Direct AI-to-Kaakitham Paste + Context-Aware Labels + Ollama Fallback Helper.
 */
(function (global) {
  'use strict';

  if (global.__kaakithamUxFixesLoaded) return;
  global.__kaakithamUxFixesLoaded = true;

  let recentlyClosedSigModal = 0;

  // =========================================================================
  // 1. STYLES
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('kk-uxfix-styles')) return;
    const style = document.createElement('style');
    style.id = 'kk-uxfix-styles';
    style.textContent = `
      .doc-page { position: relative !important; }

      /* Ensure full-bleed 3D & Cinema effects cover underlying charts/placeholders cleanly */
      .kk-fx-layer { z-index: 60 !important; }
      .kk-fx-slide-bar { z-index: 70 !important; }

      .kk-fx-remove-btn {
        border: none; background: rgba(239, 68, 68, 0.92); color: #fff;
        font-size: 11px; font-weight: 700; padding: 4px 9px; border-radius: 7px;
        cursor: pointer; margin-left: 5px;
      }
      .kk-fx-remove-btn:hover { background: #dc2626; }

      .kk-free-drag {
        position: absolute !important;
        z-index: 45;
        cursor: grab;
        user-select: none;
        -webkit-user-select: none;
        touch-action: none;
        display: inline-block;
        padding: 3px;
        border: 1.5px dashed transparent;
        border-radius: 6px;
        transition: border-color 0.12s;
      }
      .kk-free-drag:hover,
      .kk-free-drag.kk-selected {
        border-color: #4f46e5;
        background: rgba(79, 70, 229, 0.04);
      }
      .kk-free-drag.kk-dragging {
        cursor: grabbing;
        border-color: #2563eb;
        box-shadow: 0 8px 24px rgba(15, 23, 42, 0.18);
      }
      .kk-free-drag img {
        display: block;
        width: 100%;
        height: auto;
        pointer-events: none;
        user-select: none;
        -webkit-user-drag: none;
      }
      .kk-fd-badge {
        position: absolute; top: -24px; left: 0;
        background: #0f172a; color: #fff; font-size: 10px; font-weight: 700;
        padding: 2px 7px; border-radius: 5px; white-space: nowrap;
        opacity: 0; pointer-events: none; transition: opacity 0.12s;
      }
      .kk-free-drag:hover .kk-fd-badge,
      .kk-free-drag.kk-selected .kk-fd-badge { opacity: 1; }
      .kk-fd-del {
        position: absolute; top: -10px; right: -10px;
        width: 22px; height: 22px; border-radius: 50%;
        border: 2px solid #fff; background: #ef4444; color: #fff;
        font-size: 13px; font-weight: 800; line-height: 1;
        cursor: pointer; display: none; align-items: center; justify-content: center;
        box-shadow: 0 2px 6px rgba(0,0,0,0.25); z-index: 4;
      }
      .kk-free-drag:hover .kk-fd-del,
      .kk-free-drag.kk-selected .kk-fd-del { display: flex; }
      .kk-fd-resize {
        position: absolute; right: -7px; bottom: -7px;
        width: 15px; height: 15px; border-radius: 4px;
        background: #4f46e5; border: 2px solid #fff;
        cursor: nwse-resize; display: none;
        box-shadow: 0 2px 6px rgba(0,0,0,0.25); z-index: 4;
      }
      .kk-free-drag:hover .kk-fd-resize,
      .kk-free-drag.kk-selected .kk-fd-resize { display: block; }
      .kk-toast {
        position: fixed; bottom: 22px; left: 50%; transform: translateX(-50%);
        background: #0f172a; color: #f8fafc; padding: 9px 16px;
        border-radius: 999px; font-size: 12.5px; font-weight: 700;
        box-shadow: 0 10px 28px rgba(2, 6, 23, 0.35);
        z-index: 1000000; pointer-events: none;
        font-family: "Segoe UI", system-ui, sans-serif;
      }
    `;
    document.head.appendChild(style);
  }

  function showToast(msg) {
    const t = document.createElement('div');
    t.className = 'kk-toast';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => { if (t.parentNode) t.parentNode.removeChild(t); }, 2600);
  }

  // =========================================================================
  // 2. EMPTY SIGNATURE GUARD & LEGACY TOOLBAR CLEANUP
  // =========================================================================
  function isCanvasBlank(canvas) {
    if (!canvas || !canvas.width || !canvas.height) return true;
    try {
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      // Check if any pixel is non-transparent and non-pure-white
      for (let i = 0; i < data.length; i += 16) {
        const a = data[i + 3];
        if (a > 12) {
          const r = data[i], g = data[i + 1], b = data[i + 2];
          if (r < 248 || g < 248 || b < 248) return false;
        }
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function hideLegacyImageToolbars() {
    document.querySelectorAll('[id*="imgToolbar" i], .img-toolbar, .image-toolbar, #floatingImgToolbar').forEach(el => {
      el.style.display = 'none';
    });
    // Also hide any floating bar containing "Size:" and "Float"
    document.querySelectorAll('div').forEach(el => {
      if (el.children.length >= 4 && el.children.length <= 20) {
        const txt = el.textContent || '';
        if (txt.includes('Size:') && txt.includes('Opacity:') && txt.includes('Float')) {
          const cs = getComputedStyle(el);
          if (cs.position === 'fixed' || cs.position === 'absolute') {
            el.style.display = 'none';
          }
        }
      }
    });
  }

  // =========================================================================
  // 3. TRUE FREE-DRAG & RESIZE FOR SIGNATURES AND FLOATING IMAGES
  // =========================================================================
  function getContainingPage(el) {
    if (!el) return null;
    return el.closest('.doc-page') || el.closest('.page-content') || el.closest('#pagesWrapper');
  }

  function makeFreeDraggable(imgEl, initialLeft, initialTop) {
    if (!imgEl || imgEl.closest('.kk-free-drag')) return;
    const page = getContainingPage(imgEl);
    if (!page) return;

    const pageRect = page.getBoundingClientRect();
    const imgRect = imgEl.getBoundingClientRect();
    const startW = Math.max(80, Math.min(pageRect.width * 0.85, imgRect.width || imgEl.naturalWidth || 180));
    const left = typeof initialLeft === 'number'
      ? initialLeft
      : Math.max(12, Math.min(pageRect.width - startW - 12, (imgRect.left - pageRect.left) || 40));
    const top = typeof initialTop === 'number'
      ? initialTop
      : Math.max(12, Math.min(pageRect.height - 60, (imgRect.top - pageRect.top) || 120));

    const oldParent = imgEl.parentElement;

    const box = document.createElement('div');
    box.className = 'kk-free-drag kk-selected';
    box.setAttribute('contenteditable', 'false');
    box.setAttribute('draggable', 'false');
    box.style.left = Math.round(left) + 'px';
    box.style.top = Math.round(top) + 'px';
    box.style.width = Math.round(startW) + 'px';

    imgEl.setAttribute('draggable', 'false');
    imgEl.style.position = 'static';
    imgEl.style.float = 'none';
    imgEl.style.margin = '0';
    imgEl.style.width = '100%';
    imgEl.style.height = 'auto';
    imgEl.style.maxWidth = 'none';

    const badge = document.createElement('div');
    badge.className = 'kk-fd-badge';
    badge.textContent = '\u2725 Drag anywhere \u2022 Corner to resize';

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'kk-fd-del';
    delBtn.title = 'Remove';
    delBtn.textContent = '\u00D7';
    delBtn.onpointerdown = e => e.stopPropagation();
    delBtn.onclick = e => {
      e.preventDefault();
      e.stopPropagation();
      box.remove();
    };

    const resizer = document.createElement('div');
    resizer.className = 'kk-fd-resize';
    resizer.title = 'Drag to resize';

    box.appendChild(badge);
    box.appendChild(imgEl);
    box.appendChild(delBtn);
    box.appendChild(resizer);
    page.appendChild(box);

    if (oldParent && oldParent !== page && oldParent.childNodes.length === 0 &&
        /img|sig|float|wrap/i.test(oldParent.className || '')) {
      oldParent.remove();
    }

    attachPointerHandlers(box, page, resizer);
    selectBox(box);
    setTimeout(hideLegacyImageToolbars, 30);
  }

  function selectBox(targetBox) {
    document.querySelectorAll('.kk-free-drag.kk-selected').forEach(b => {
      if (b !== targetBox) b.classList.remove('kk-selected');
    });
    if (targetBox) targetBox.classList.add('kk-selected');
  }

  function attachPointerHandlers(box, page, resizer) {
    box.addEventListener('pointerdown', e => {
      if (e.target === resizer || e.target.classList.contains('kk-fd-del')) return;
      e.preventDefault();
      e.stopPropagation();
      selectBox(box);
      hideLegacyImageToolbars();
      box.classList.add('kk-dragging');

      const startX = e.clientX;
      const startY = e.clientY;
      const origLeft = parseFloat(box.style.left) || 0;
      const origTop = parseFloat(box.style.top) || 0;
      const pageW = page.clientWidth || 800;
      const pageH = page.clientHeight || 1100;
      const rect = page.getBoundingClientRect();
      const zoom = rect.width ? (rect.width / pageW) : 1;

      try { box.setPointerCapture(e.pointerId); } catch (_) {}

      const onMove = ev => {
        ev.preventDefault();
        const dx = (ev.clientX - startX) / zoom;
        const dy = (ev.clientY - startY) / zoom;
        const maxLeft = Math.max(0, pageW - box.offsetWidth);
        const maxTop = Math.max(0, pageH - box.offsetHeight);
        box.style.left = Math.round(Math.max(0, Math.min(maxLeft, origLeft + dx))) + 'px';
        box.style.top = Math.round(Math.max(0, Math.min(maxTop, origTop + dy))) + 'px';
      };

      const onUp = ev => {
        box.classList.remove('kk-dragging');
        try { box.releasePointerCapture(ev.pointerId); } catch (_) {}
        box.removeEventListener('pointermove', onMove);
        box.removeEventListener('pointerup', onUp);
        box.removeEventListener('pointercancel', onUp);
      };

      box.addEventListener('pointermove', onMove);
      box.addEventListener('pointerup', onUp);
      box.addEventListener('pointercancel', onUp);
    });

    resizer.addEventListener('pointerdown', e => {
      e.preventDefault();
      e.stopPropagation();
      selectBox(box);

      const startX = e.clientX;
      const origW = box.offsetWidth || 180;
      const pageW = page.clientWidth || 800;
      const rect = page.getBoundingClientRect();
      const zoom = rect.width ? (rect.width / pageW) : 1;

      try { resizer.setPointerCapture(e.pointerId); } catch (_) {}

      const onMove = ev => {
        ev.preventDefault();
        const dx = (ev.clientX - startX) / zoom;
        const nextW = Math.max(48, Math.min(pageW - 16, origW + dx));
        box.style.width = Math.round(nextW) + 'px';
      };

      const onUp = ev => {
        try { resizer.releasePointerCapture(ev.pointerId); } catch (_) {}
        resizer.removeEventListener('pointermove', onMove);
        resizer.removeEventListener('pointerup', onUp);
        resizer.removeEventListener('pointercancel', onUp);
      };

      resizer.addEventListener('pointermove', onMove);
      resizer.addEventListener('pointerup', onUp);
      resizer.addEventListener('pointercancel', onUp);
    });
  }

  let lastClickedDocImg = null;

  document.addEventListener('click', e => {
    const btn = e.target && e.target.closest ? e.target.closest('button') : null;
    if (btn) {
      const txt = (btn.textContent || '').trim().toLowerCase();
      if (txt.includes('insert signature')) {
        // Guard: block inserting a completely blank signature canvas
        const modal = btn.closest('[role="dialog"], .modal, [id*="sig" i], [id*="wm" i]') || btn.parentElement?.parentElement;
        const sigCanvas = modal ? modal.querySelector('canvas') : null;
        if (sigCanvas && isCanvasBlank(sigCanvas)) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          showToast('\u270D\uFE0F Draw or type your signature first before inserting.');
          return;
        }
        recentlyClosedSigModal = Date.now();
      } else if (txt === 'float' && lastClickedDocImg && document.body.contains(lastClickedDocImg)) {
        setTimeout(() => {
          if (lastClickedDocImg && !lastClickedDocImg.closest('.kk-free-drag')) {
            makeFreeDraggable(lastClickedDocImg);
            showToast('\u2725 Free-Drag enabled! Drag anywhere on the page.');
          }
        }, 30);
      }
    }

    // Sync active slide when clicking any .doc-page so SmartArt/Charts land on the clicked slide
    const clickedPage = e.target && e.target.closest ? e.target.closest('#pagesWrapper .doc-page') : null;
    if (clickedPage) {
      const allPages = Array.from(document.querySelectorAll('#pagesWrapper .doc-page'));
      const idx = allPages.indexOf(clickedPage);
      if (idx >= 0) {
        allPages.forEach(p => p.classList.remove('active'));
        clickedPage.classList.add('active');
        global.activePageIndex = idx;
      }
    }

    if (e.target && e.target.tagName === 'IMG' && getContainingPage(e.target)) {
      lastClickedDocImg = e.target;
    }

    if (!e.target.closest || !e.target.closest('.kk-free-drag')) {
      selectBox(null);
    }
  }, true);

  function watchInsertedSignatures() {
    const target = document.getElementById('pagesWrapper') || document.body;
    const obs = new MutationObserver(mutations => {
      const isSigWindow = (Date.now() - recentlyClosedSigModal) < 2500;
      for (const m of mutations) {
        for (const node of m.addedNodes || []) {
          if (!node || node.nodeType !== 1) continue;
          const imgs = node.tagName === 'IMG' ? [node] : Array.from(node.querySelectorAll ? node.querySelectorAll('img') : []);
          for (const img of imgs) {
            if (!getContainingPage(img) || img.closest('.kk-free-drag')) continue;
            const isSigImg = isSigWindow ||
              /sig/i.test(img.alt || '') ||
              /sig/i.test(img.className || '') ||
              (img.src && img.src.startsWith('data:image/png') && (Date.now() - recentlyClosedSigModal) < 4000);
            if (isSigImg) {
              setTimeout(() => {
                if (document.body.contains(img) && !img.closest('.kk-free-drag')) {
                  makeFreeDraggable(img);
                  showToast('\u2725 Signature inserted! Drag anywhere or use corner to resize.');
                }
              }, 40);
            }
          }
        }
      }
    });
    obs.observe(target, { childList: true, subtree: true });
  }

  // =========================================================================
  // 4. ADD 1-CLICK "REMOVE" BUTTON TO .kk-fx-slide-bar & CLEAN BLANK PAGES
  // =========================================================================
  function enhanceFxSlideBars() {
    document.querySelectorAll('.kk-fx-slide-bar').forEach(bar => {
      if (bar.querySelector('.kk-fx-remove-btn')) return;
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'kk-fx-remove-btn';
      rm.textContent = '\u00D7 Remove';
      rm.title = 'Remove this slide effect overlay';
      rm.onclick = e => {
        e.preventDefault();
        e.stopPropagation();
        const layer = bar.closest('.kk-fx-layer');
        if (layer) layer.remove();
        else bar.remove();
        showToast('Removed slide effect.');
      };
      bar.appendChild(rm);
    });
  }

  function cleanBlankPages() {
    const pages = Array.from(document.querySelectorAll('#pagesWrapper .doc-page'));
    if (pages.length <= 1) {
      showToast('No extra blank pages to remove.');
      return 0;
    }
    let removed = 0;
    pages.forEach((p, idx) => {
      if (idx === 0) return; // keep at least page 1
      const hasMedia = p.querySelector('img, svg, canvas, table, .kk-fx-layer, .kk-free-drag');
      const txt = (p.innerText || '').replace(/Page\s*\d+\s*of\s*\d+/gi, '').replace(/^\d+$/, '').trim();
      if (!hasMedia && txt.length === 0) {
        p.remove();
        removed++;
      }
    });
    showToast(removed ? `\u{1F9F9} Removed ${removed} blank page${removed === 1 ? '' : 's'}!` : 'No blank pages found.');
    return removed;
  }

  function dockCleanBlankPagesButton() {
    const strip = document.querySelector('.kk-pdfpro-strip');
    if (!strip || strip.querySelector('[data-kk-clean-blank]')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'kk-pdfpro-pill';
    btn.dataset.kkCleanBlank = '1';
    btn.textContent = '\u{1F9F9} Clean Blank Pages';
    btn.title = 'Remove empty blank pages from imported Word or PDF documents';
    btn.onclick = e => { e.preventDefault(); e.stopPropagation(); cleanBlankPages(); };
    strip.appendChild(btn);
  }

  // =========================================================================
  // 5. DIRECT AI-TO-DOCUMENT PASTE + CONTEXT-AWARE COPILOT + OLLAMA HELPER
  // =========================================================================
  function getActiveEditablePage() {
    return document.querySelector('.doc-page.active [contenteditable="true"]') ||
      document.querySelector('.doc-page [contenteditable="true"]') ||
      document.querySelector('.doc-page.active') ||
      document.querySelector('.doc-page');
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function markdownToSimpleHtml(text) {
    const lines = String(text || '').split(/\r?\n/);
    const out = [];
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;
      if (line.startsWith('### ')) out.push(`<h3>${escapeHtml(line.slice(4))}</h3>`);
      else if (line.startsWith('## ')) out.push(`<h2>${escapeHtml(line.slice(3))}</h2>`);
      else if (line.startsWith('# ')) out.push(`<h2>${escapeHtml(line.slice(2))}</h2>`);
      else if (/^[-*]\s+/.test(line)) out.push(`<p style="margin:4px 0 4px 16px;">\u2022 ${escapeHtml(line.replace(/^[-*]\s+/, ''))}</p>`);
      else out.push(`<p style="margin:8px 0;line-height:1.6;">${escapeHtml(line).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')}</p>`);
    }
    return out.join('');
  }

  function insertTextIntoKaakitham(text) {
    const target = getActiveEditablePage();
    if (!target) {
      showToast('Open a Word or PDF page first to insert text.');
      return false;
    }
    const wrapper = document.createElement('div');
    wrapper.className = 'kk-ai-inserted-block';
    wrapper.style.margin = '10px 0';
    wrapper.innerHTML = markdownToSimpleHtml(text);
    target.appendChild(wrapper);
    wrapper.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    showToast('\u2705 Inserted directly into your Kaakitham document!');
    return true;
  }

  function enhanceAiCopilotPanel() {
    const isPpt = !!(document.querySelector('#pagesWrapper .doc-page.ppt-slide') ||
      document.querySelector('#kkt-ppt-root:not([style*="display: none"])'));

    const buttons = Array.from(document.querySelectorAll('button'));
    const applyBtn = buttons.find(b => (b.textContent || '').trim() === 'Apply Here');
    if (applyBtn && applyBtn.parentElement && !applyBtn.parentElement.querySelector('[data-kk-paste-btn]')) {
      const pasteBtn = document.createElement('button');
      pasteBtn.type = 'button';
      pasteBtn.dataset.kkPasteBtn = '1';
      pasteBtn.textContent = '\u{1F4CB} Paste to Page';
      pasteBtn.title = 'Paste copied text from ChatGPT, Gemini, or Copilot directly into your Kaakitham document';
      pasteBtn.style.cssText = 'padding:4px 9px;border-radius:7px;border:1px solid #4f46e5;background:#eef2ff;color:#3730a3;font-size:11px;font-weight:700;cursor:pointer;';
      pasteBtn.onclick = async () => {
        try {
          const clip = await navigator.clipboard.readText();
          if (!clip || !clip.trim()) {
            showToast('Clipboard is empty — copy text first, then click Paste to Page.');
            return;
          }
          insertTextIntoKaakitham(clip);
        } catch (_) {
          const manual = prompt('Paste your AI text here to insert directly into Kaakitham:');
          if (manual && manual.trim()) insertTextIntoKaakitham(manual);
        }
      };
      applyBtn.insertAdjacentElement('afterend', pasteBtn);
    }

    // Context-aware labels in Word/PDF mode ("+ New Slide" -> "+ New Page")
    buttons.forEach(b => {
      const t = (b.textContent || '').trim();
      if (!isPpt && t === '+ New Slide') b.textContent = '+ New Page';
      else if (isPpt && t === '+ New Page') b.textContent = '+ New Slide';
    });
  }

  function enhanceAiBridgeModal() {
    // 1. Add "Insert into Kaakitham Page" button on AI chat replies
    const log = document.getElementById('kk-ab-log');
    if (log) {
      log.querySelectorAll('.kk-ab-msg.bot').forEach(msg => {
        if (msg.dataset.kkInsertWired) return;
        msg.dataset.kkInsertWired = '1';
        const txt = msg.textContent || '';
        if (txt.length < 25 || txt.startsWith('\u2705 Launched') || txt.startsWith('\u26A0') || txt.startsWith('\u274C')) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = '\u{1F4C4} Insert into Kaakitham Page';
        btn.style.cssText = 'display:block;margin-top:8px;padding:5px 10px;border-radius:7px;border:none;background:#4f46e5;color:#fff;font-size:11px;font-weight:700;cursor:pointer;';
        btn.onclick = () => insertTextIntoKaakitham(txt);
        msg.appendChild(btn);
      });
    }

    // 2. Helpful 1-click Groq switch if Ollama fails to fetch
    const st = document.querySelector('#kk-aibridge-modal .kk-ab-status');
    if (st && st.textContent.includes('Failed to fetch') && !st.querySelector('[data-kk-switch-groq]')) {
      const helper = document.createElement('div');
      helper.style.cssText = 'margin-top:6px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-weight:500;';
      helper.innerHTML = `<span>Ollama isn't running locally yet.</span>`;
      const gBtn = document.createElement('button');
      gBtn.type = 'button';
      gBtn.dataset.kkSwitchGroq = '1';
      gBtn.textContent = '\u26A1 Switch to Free Groq Cloud';
      gBtn.style.cssText = 'border:none;background:#4f46e5;color:#fff;padding:4px 9px;border-radius:6px;font-size:11px;font-weight:700;cursor:pointer;';
      gBtn.onclick = () => {
        const groqTab = Array.from(document.querySelectorAll('#kk-aibridge-modal .kk-ab-pbtn'))
          .find(b => b.textContent.includes('Groq'));
        if (groqTab) groqTab.click();
      };
      helper.appendChild(gBtn);
      st.appendChild(helper);
    }
  }

  // =========================================================================
  // 6. INIT
  // =========================================================================
  function init() {
    injectStyles();
    watchInsertedSignatures();
    enhanceAiCopilotPanel();
    enhanceFxSlideBars();
    dockCleanBlankPagesButton();

    const obs = new MutationObserver(() => {
      enhanceAiCopilotPanel();
      enhanceAiBridgeModal();
      enhanceFxSlideBars();
      dockCleanBlankPagesButton();
    });
    if (document.body) obs.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  global.KaakithamUxFixes = {
    makeFreeDraggable,
    insertTextIntoKaakitham,
    cleanBlankPages
  };
})(window);