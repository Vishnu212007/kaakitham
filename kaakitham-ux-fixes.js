/*!
 * Kaakitham UX Fixes (kaakitham-ux-fixes.js)
 *   1. True Free-Drag & Resize for Signatures & Images on Word/PDF/PPT Pages:
 *      - Automatically makes inserted signatures freely draggable anywhere on the page
 *        (no more getting stuck inline inside headings or selecting text when dragging!).
 *      - Upgrades the existing "Float" button on the image toolbar so clicking Float
 *        immediately detaches any image/signature into smooth pointer-based free-drag
 *        with a bottom-right resize handle and delete button.
 *   2. Direct AI-to-Kaakitham Document Insertion:
 *      - Lets Kaakitham's built-in AI Copilot write & paste paragraphs directly into the
 *        active document page (using your connected Groq/Gemini/Ollama/OpenRouter key
 *        via KaakithamAiBridge, or a quick Paste-from-Clipboard button for external AI).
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
  // 2. TRUE FREE-DRAG & RESIZE FOR SIGNATURES AND FLOATING IMAGES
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

    // Clean up any existing inline wrapper if it only holds this image
    const oldParent = imgEl.parentElement;

    const box = document.createElement('div');
    box.className = 'kk-free-drag kk-selected';
    box.setAttribute('contenteditable', 'false');
    box.setAttribute('draggable', 'false');
    box.style.left = Math.round(left) + 'px';
    box.style.top = Math.round(top) + 'px';
    box.style.width = Math.round(startW) + 'px';

    // Reset inline styles on the image so it fills the draggable container cleanly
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

    // Remove empty residual wrapper if it was a dedicated image wrapper
    if (oldParent && oldParent !== page && oldParent.childNodes.length === 0 &&
        /img|sig|float|wrap/i.test(oldParent.className || '')) {
      oldParent.remove();
    }

    attachPointerHandlers(box, page, resizer);
    selectBox(box);
  }

  function selectBox(targetBox) {
    document.querySelectorAll('.kk-free-drag.kk-selected').forEach(b => {
      if (b !== targetBox) b.classList.remove('kk-selected');
    });
    if (targetBox) targetBox.classList.add('kk-selected');
  }

  function attachPointerHandlers(box, page, resizer) {
    // Move handler
    box.addEventListener('pointerdown', e => {
      if (e.target === resizer || e.target.classList.contains('kk-fd-del')) return;
      e.preventDefault();
      e.stopPropagation();
      selectBox(box);
      box.classList.add('kk-dragging');

      const startX = e.clientX;
      const startY = e.clientY;
      const origLeft = parseFloat(box.style.left) || 0;
      const origTop = parseFloat(box.style.top) || 0;
      const pageW = page.clientWidth || 800;
      const pageH = page.clientHeight || 1100;

      // Account for canvas zoom scale if page is CSS-transformed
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

    // Resize handler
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

  // Track last clicked image inside a document page so clicking "Float" detaches it cleanly
  let lastClickedDocImg = null;

  document.addEventListener('click', e => {
    // Track clicking "Insert Signature" button in Draw Signature modal
    const btn = e.target && e.target.closest ? e.target.closest('button') : null;
    if (btn) {
      const txt = (btn.textContent || '').trim().toLowerCase();
      if (txt.includes('insert signature')) {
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

    // Track clicking any image inside .doc-page
    if (e.target && e.target.tagName === 'IMG' && getContainingPage(e.target)) {
      lastClickedDocImg = e.target;
    }

    // Deselect free-drag box when clicking outside
    if (!e.target.closest || !e.target.closest('.kk-free-drag')) {
      selectBox(null);
    }
  }, true);

  // Auto-convert newly inserted signatures into free-drag boxes immediately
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
  // 3. DIRECT AI-TO-DOCUMENT PASTE & BUILT-IN AI WRITER
  // =========================================================================
  function getActiveEditablePage() {
    const active = document.querySelector('.doc-page.active [contenteditable="true"]') ||
      document.querySelector('.doc-page [contenteditable="true"]') ||
      document.querySelector('.doc-page.active') ||
      document.querySelector('.doc-page');
    return active;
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
    // Find the Kaakitham AI Copilot action row ("Apply Here", "Open Full", "Copilot"...)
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
  }

  // Upgrade KaakithamAiBridge modal (if loaded) to also have "Insert into Document" on bot replies
  function enhanceAiBridgeReplies() {
    const log = document.getElementById('kk-ab-log');
    if (!log) return;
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

  // =========================================================================
  // 4. INIT
  // =========================================================================
  function init() {
    injectStyles();
    watchInsertedSignatures();
    enhanceAiCopilotPanel();
    const obs = new MutationObserver(() => {
      enhanceAiCopilotPanel();
      enhanceAiBridgeReplies();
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
    insertTextIntoKaakitham
  };
})(window);