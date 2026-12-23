/* Kaakitham High-Fidelity PDF Viewer/Editor Layer:
   Renders opened PDFs at exact visual fidelity (preserving tables, borders, fonts, bullets)
   using the pdfBg canvas layer while leaving PDF-to-Word text extraction intact. */
(function () {
  'use strict';

  function injectPdfFidelityStyles() {
    if (typeof document === 'undefined' || document.getElementById('ktPdfFidelityStyles')) return;
    const style = document.createElement('style');
    style.id = 'ktPdfFidelityStyles';
    style.textContent = [
      '.kaakitham-pdf-bg{position:absolute;inset:0;width:100%;height:100%;object-fit:fill;pointer-events:none;user-select:none;z-index:1;}',
      '.doc-page.kt-visual-pdf .page-editable{background:transparent;position:relative;z-index:2;}',
      '.thumb-preview.kt-visual-pdf-thumb{padding:0;overflow:hidden;background:#ffffff;}',
      '.thumb-preview.kt-visual-pdf-thumb img{width:100%;height:100%;object-fit:contain;display:block;}'
    ].join('');
    document.head.appendChild(style);
  }

  function registerPdfSource(docId, bufOrBytes) {
    if (!docId || !bufOrBytes) return;
    if (!(window.__ktPdfSourceCache instanceof Map)) {
      window.__ktPdfSourceCache = new Map();
    }
    const bytes = bufOrBytes instanceof Uint8Array ? bufOrBytes : new Uint8Array(bufOrBytes);
    window.__ktPdfSourceCache.delete(docId);
    window.__ktPdfSourceCache.set(docId, bytes);
    while (window.__ktPdfSourceCache.size > 5) {
      const oldestKey = window.__ktPdfSourceCache.keys().next().value;
      window.__ktPdfSourceCache.delete(oldestKey);
    }
  }

  function getPdfSource(docId) {
    if (!docId || !(window.__ktPdfSourceCache instanceof Map)) return null;
    return window.__ktPdfSourceCache.get(docId) || null;
  }

  window.__ktRegisterPdfSource = registerPdfSource;
  window.__ktGetPdfSource = getPdfSource;

  async function renderPdfPagesVisual(file, sourceDocId) {
    if (typeof pdfjsLib === 'undefined' || !file) return null;
    const buf = await file.arrayBuffer();
    const rawBytes = new Uint8Array(buf);
    if (sourceDocId) registerPdfSource(sourceDocId, rawBytes);
    const pdf = await pdfjsLib.getDocument({ data: rawBytes.slice() }).promise;
    const out = [];

    try {
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const baseVp = page.getViewport({ scale: 1 });
        const isLandscape = baseVp.width > baseVp.height;
        const targetW = isLandscape ? 1123 : 794;
        const cssScale = targetW / Math.max(1, baseVp.width);
        const cssVp = page.getViewport({ scale: cssScale });
        const renderScale = cssScale * 1.8;
        const renderVp = page.getViewport({ scale: renderScale });

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(renderVp.width));
        canvas.height = Math.max(1, Math.round(renderVp.height));
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: renderVp }).promise;
        const pdfBg = canvas.toDataURL('image/jpeg', 0.92);
        canvas.width = 0;
        canvas.height = 0;

        const textContent = await page.getTextContent().catch(() => ({ items: [] }));
        const plainText = (textContent.items || [])
          .map(it => it.str || '')
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();

        out.push({
          html: '',
          isSlide: false,
          theme: 'clean',
          drawing: null,
          boxes: [],
          pdfBg,
          pdfBgWidth: Math.round(cssVp.width),
          pdfBgHeight: Math.round(cssVp.height),
          pdfExtractedText: plainText,
          sourceDocId: sourceDocId || null,
          sourcePageIndex: i - 1,
          pageSetup: {
            size: 'A4',
            orientation: isLandscape ? 'landscape' : 'portrait'
          }
        });
      }
    } finally {
      if (pdf && typeof pdf.destroy === 'function') {
        await pdf.destroy().catch(() => {});
      }
    }
    return out;
  }

  /* Preserve pdfBg & extracted text across undo/redo and autosave clones */
  if (typeof window.clonePages === 'function' && !window.clonePages.__ktPdfFidelityWrapped) {
    const origClone = window.clonePages;
    const wrappedClone = function (src) {
      const cloned = origClone.call(this, src);
      if (Array.isArray(src) && Array.isArray(cloned)) {
        for (let i = 0; i < cloned.length; i++) {
          const s = src[i];
          if (!s) continue;
          if (s.pdfBg) {
            cloned[i].pdfBg = s.pdfBg;
            if (s.pdfBgWidth) cloned[i].pdfBgWidth = s.pdfBgWidth;
            if (s.pdfBgHeight) cloned[i].pdfBgHeight = s.pdfBgHeight;
          }
          if (s.pdfExtractedText) cloned[i].pdfExtractedText = s.pdfExtractedText;
          if (s.sourceDocId) cloned[i].sourceDocId = s.sourceDocId;
          if (Number.isInteger(s.sourcePageIndex)) cloned[i].sourcePageIndex = s.sourcePageIndex;
          if (s.pageSetup) cloned[i].pageSetup = Object.assign({}, s.pageSetup);
        }
      }
      return cloned;
    };
    wrappedClone.__ktPdfFidelityWrapped = true;
    window.clonePages = wrappedClone;
  }

  /* Ensure pdfBg renders cleanly on pages and left-sidebar thumbnails */
  if (typeof window.renderPages === 'function' && !window.renderPages.__ktPdfFidelityWrapped) {
    const origRender = window.renderPages;
    const wrappedRender = function () {
      const res = origRender.apply(this, arguments);
      try {
        const list = typeof pages !== 'undefined' && Array.isArray(pages) ? pages : (Array.isArray(window.pages) ? window.pages : []);
        const cards = document.querySelectorAll('#pagesWrapper .doc-page');
        let resized = false;
        cards.forEach((card, idx) => {
          const p = list[idx];
          if (!p || !p.pdfBg) return;
          card.classList.add('kt-visual-pdf');
          if (!card.querySelector('.kaakitham-pdf-bg')) {
            const bgImg = document.createElement('img');
            bgImg.className = 'kaakitham-pdf-bg';
            bgImg.src = p.pdfBg;
            bgImg.alt = '';
            card.insertBefore(bgImg, card.firstChild);
          }
          if (p.pdfBgWidth) {
            card.style.width = `${p.pdfBgWidth}px`;
            resized = true;
          }
          if (p.pdfBgHeight) {
            card.style.minHeight = `${p.pdfBgHeight}px`;
            card.style.height = `${p.pdfBgHeight}px`;
            resized = true;
          }
          const thumbEl = document.getElementById(`thumb-text-${idx}`);
          if (thumbEl) {
            thumbEl.classList.add('kt-visual-pdf-thumb');
            const thumbImg = document.createElement('img');
            thumbImg.src = p.pdfBg;
            thumbImg.alt = `Page ${idx + 1}`;
            thumbEl.replaceChildren(thumbImg);
          }
        });
        if (resized && typeof window.applyZoomLayout === 'function') {
          window.applyZoomLayout();
        }
      } catch (_) {}
      return res;
    };
    wrappedRender.__ktPdfFidelityWrapped = true;
    window.renderPages = wrappedRender;
  }

  /* Preserve accurate word/character stats for visual PDF pages */
  if (typeof window.updateStats === 'function' && !window.updateStats.__ktPdfStatsWrapped) {
    const origStats = window.updateStats;
    const wrappedStats = function () {
      origStats.apply(this, arguments);
      const list = typeof pages !== 'undefined' && Array.isArray(pages) ? pages : [];
      if (!list.some(p => p && p.pdfBg && p.pdfExtractedText)) return;

      const chunks = [];
      list.forEach(p => {
        if (!p) return;
        if (p.pdfExtractedText) chunks.push(p.pdfExtractedText);
        if (p.html) {
          const tmp = document.createElement('div');
          tmp.innerHTML = p.html;
          const extra = (tmp.textContent || '').replace(/\s+/g, ' ').trim();
          if (extra) chunks.push(extra);
        }
      });

      const full = chunks.join(' ').trim();
      const words = full ? full.split(/\s+/).filter(Boolean).length : 0;
      const chars = full.replace(/\s+/g, '').length;
      const mins = words === 0 ? 0 : Math.max(1, Math.ceil(words / 200));

      const sw = document.getElementById('statWords');
      const sc = document.getElementById('statChars');
      const sr = document.getElementById('statReadTime');
      if (sw) sw.textContent = words.toLocaleString();
      if (sc) sc.textContent = chars.toLocaleString();
      if (sr) sr.textContent = `${mins}m`;

      document.querySelectorAll('[id*="status" i] span, [class*="status" i] span, [id*="wordcount" i]').forEach(el => {
        if (el.children.length === 0 && /^Words:\s*[\d,]+$/i.test((el.textContent || '').trim())) {
          el.textContent = `Words: ${words.toLocaleString()}`;
        }
      });
    };
    wrappedStats.__ktPdfStatsWrapped = true;
    window.updateStats = wrappedStats;
  }

  /* Route Open PDF (and PDF drag-and-drop) to high-fidelity visual rendering without affecting PDF-to-Word */
  if (typeof window.handleSingleOpenContents === 'function' && !window.handleSingleOpenContents.__ktPdfFidelityWrapped) {
    const origOpen = window.handleSingleOpenContents;
    const wrappedOpen = async function (file, forcedType = null) {
      if (!file || !file.name || !file.name.toLowerCase().endsWith('.pdf') || (forcedType && forcedType !== 'pdf')) {
        return origOpen.apply(this, arguments);
      }
      if (typeof showToast === 'function') showToast(`Opening ${file.name}...`);
      try {
        if (typeof flushAutosave === 'function') flushAutosave();
        const nextDocId = typeof generateId === 'function' ? generateId() : ('doc_' + Date.now());
        const loaded = await renderPdfPagesVisual(file, nextDocId);
        if (!loaded || loaded.length === 0) {
          return origOpen.apply(this, arguments);
        }
        currentDocId = nextDocId;
        docMode = forcedType || 'pdf';
        pages = loaded;
        activePageIndex = 0;
        const titleInput = document.getElementById('docTitle');
        if (titleInput) titleInput.value = file.name.replace(/\.[^/.]+$/, '');
        if (typeof setViewMode === 'function') setViewMode('editor');
        if (typeof setEditRibbon === 'function') setEditRibbon(true);
        if (typeof renderPages === 'function') renderPages();
        if (typeof autoFitOnNarrowViewport === 'function') autoFitOnNarrowViewport();
        if (typeof resetHistory === 'function') resetHistory();
        if (typeof scheduleAutosave === 'function') scheduleAutosave();
        if (typeof showToast === 'function') showToast(`Loaded ${file.name} (${loaded.length} pages, exact layout)`);
      } catch (err) {
        console.error('[Kaakitham PDF Fidelity] Falling back to text extractor:', err);
        return origOpen.apply(this, arguments);
      }
    };
    wrappedOpen.__ktPdfFidelityWrapped = true;
    window.handleSingleOpenContents = wrappedOpen;
  }

  injectPdfFidelityStyles();
  window.renderKaakithamPdfPagesVisual = renderPdfPagesVisual;
})();