/* Kaakitham PDF Pro: Watermark, Header/Footer & Page Numbers, Page Rotation.
   Load AFTER kaakitham-addon.js, just before the closing body tag:
   <script src="kaakitham-pdf-pro.js"></script> */
(function () {
  const STORAGE_WM_KEY = 'kaakitham_pdf_pro_wm_v1';
  const STORAGE_HF_KEY = 'kaakitham_pdf_pro_hf_v1';

  const DEFAULT_WM = {
    enabled: false,
    text: 'CONFIDENTIAL',
    opacity: 0.18,
    color: '#64748b',
    fontSize: 56
  };

  const DEFAULT_HF = {
    headerEnabled: false,
    headerText: '',
    headerAlign: 'center',
    footerEnabled: false,
    footerText: '',
    footerAlign: 'left',
    pageNumEnabled: false,
    pageNumAlign: 'right'
  };

  const $ = id => document.getElementById(id);
  const raf2 = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

  function normalizeRotation(deg) {
    const n = Number(deg) || 0;
    const mod = ((n % 360) + 360) % 360;
    return mod === 90 || mod === 180 || mod === 270 ? mod : 0;
  }

  function normalizeAlign(val, fallback) {
    return val === 'left' || val === 'center' || val === 'right' ? val : fallback;
  }

  function clamp(num, min, max, fallback) {
    const v = Number(num);
    if (!Number.isFinite(v)) return fallback;
    return Math.min(max, Math.max(min, v));
  }

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return Object.assign({}, fallback);
      const parsed = JSON.parse(raw);
      return Object.assign({}, fallback, parsed && typeof parsed === 'object' ? parsed : {});
    } catch (_) {
      return Object.assign({}, fallback);
    }
  }

  function saveJson(key, data) {
    try {
      localStorage.setItem(key, JSON.stringify(data));
    } catch (_) {}
  }

  let wmState = loadJson(STORAGE_WM_KEY, DEFAULT_WM);
  wmState.opacity = clamp(wmState.opacity, 0.05, 0.60, DEFAULT_WM.opacity);
  wmState.fontSize = Math.round(clamp(wmState.fontSize, 24, 96, DEFAULT_WM.fontSize));
  wmState.enabled = !!(wmState.enabled && String(wmState.text || '').trim());

  let hfState = loadJson(STORAGE_HF_KEY, DEFAULT_HF);
  hfState.headerAlign = normalizeAlign(hfState.headerAlign, DEFAULT_HF.headerAlign);
  hfState.footerAlign = normalizeAlign(hfState.footerAlign, DEFAULT_HF.footerAlign);
  hfState.pageNumAlign = normalizeAlign(hfState.pageNumAlign, DEFAULT_HF.pageNumAlign);

  /* =================== STYLES =================== */
  const style = document.createElement('style');
  style.textContent = [
    '.pdfpro-rotate-slot{position:relative;flex-shrink:0;margin:0 auto;}',
    '.pdfpro-wm-overlay{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;overflow:hidden;pointer-events:none;user-select:none;z-index:20;}',
    '.pdfpro-wm-text{display:inline-block;transform:rotate(-35deg);font-family:"Plus Jakarta Sans","Inter",sans-serif;font-weight:800;letter-spacing:0.08em;text-align:center;white-space:pre-wrap;max-width:120%;line-height:1.15;pointer-events:none;user-select:none;}',
    '.pdfpro-hf-band{position:absolute;left:64px;right:64px;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:12px;font-size:11px;font-weight:500;line-height:1.25;color:inherit;opacity:0.65;pointer-events:none;user-select:none;z-index:19;}',
    '.doc-page.ppt-slide .pdfpro-hf-band{left:58px;right:58px;}',
    '.pdfpro-hf-header{top:18px;}',
    '.doc-page.ppt-slide .pdfpro-hf-header{top:14px;}',
    '.pdfpro-hf-footer{bottom:18px;}',
    '.doc-page.ppt-slide .pdfpro-hf-footer{bottom:14px;}',
    '.pdfpro-hf-slot-left{text-align:left;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
    '.pdfpro-hf-slot-center{text-align:center;min-width:0;white-space:nowrap;}',
    '.pdfpro-hf-slot-right{text-align:right;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
    '.pdfpro-rot-badge{display:inline-flex;align-items:center;padding:1px 6px;border-radius:999px;background:var(--brand-soft);color:var(--brand);font-size:0.65rem;font-weight:700;margin-left:6px;}',
    '.pdfpro-field{display:flex;flex-direction:column;gap:5px;}',
    '.pdfpro-label-row{display:flex;justify-content:space-between;align-items:center;font-size:0.78rem;font-weight:600;color:var(--text-secondary);}',
    '.pdfpro-row{display:flex;align-items:center;gap:8px;}',
    '.pdfpro-range{flex:1;accent-color:var(--brand);cursor:pointer;}',
    '.pdfpro-color{width:34px;height:30px;border:1px solid var(--border-strong);border-radius:var(--radius-sm);background:var(--bg-subtle);padding:2px;cursor:pointer;}',
    '.pdfpro-preview{position:relative;height:86px;border-radius:var(--radius-md);border:1px solid var(--border);background:#ffffff;color:#0f172a;overflow:hidden;display:flex;align-items:center;justify-content:center;}',
    '.pdfpro-section-box{background:var(--bg-subtle);border:1px solid var(--border);border-radius:var(--radius-md);padding:10px;display:flex;flex-direction:column;gap:8px;}',
    '.pdfpro-check{display:flex;align-items:center;gap:8px;font-size:0.8rem;font-weight:600;color:var(--text-main);cursor:pointer;}'
  ].join('');
  document.head.appendChild(style);

  /* =================== OVERLAY & ROTATION HELPERS =================== */
  function formatTokens(text, pageNum, totalPages) {
    return String(text || '')
      .replace(/\{page\}/gi, String(pageNum))
      .replace(/\{total\}/gi, String(totalPages));
  }

  function applyOverlaysToCard(card, idx, totalPages) {
    if (!card) return;
    card.querySelectorAll('.pdfpro-wm-overlay, .pdfpro-hf-band').forEach(el => el.remove());

    const pageNum = idx + 1;
    const headerText = hfState.headerEnabled ? formatTokens(hfState.headerText, pageNum, totalPages).trim() : '';
    const footerText = hfState.footerEnabled ? formatTokens(hfState.footerText, pageNum, totalPages).trim() : '';
    const pageNumText = hfState.pageNumEnabled ? `Page ${pageNum} of ${totalPages}` : '';

    if (headerText) {
      const hBand = document.createElement('div');
      hBand.className = 'pdfpro-hf-band pdfpro-hf-header';
      hBand.setAttribute('aria-hidden', 'true');
      const align = normalizeAlign(hfState.headerAlign, 'center');
      const slots = { left: '', center: '', right: '' };
      slots[align] = headerText;
      hBand.appendChild(makeHfSlot('left', slots.left));
      hBand.appendChild(makeHfSlot('center', slots.center));
      hBand.appendChild(makeHfSlot('right', slots.right));
      card.appendChild(hBand);
    }

    if (footerText || pageNumText) {
      const fBand = document.createElement('div');
      fBand.className = 'pdfpro-hf-band pdfpro-hf-footer';
      fBand.setAttribute('aria-hidden', 'true');
      const slots = { left: [], center: [], right: [] };
      if (footerText) slots[normalizeAlign(hfState.footerAlign, 'left')].push(footerText);
      if (pageNumText) slots[normalizeAlign(hfState.pageNumAlign, 'right')].push(pageNumText);
      fBand.appendChild(makeHfSlot('left', slots.left.join(' · ')));
      fBand.appendChild(makeHfSlot('center', slots.center.join(' · ')));
      fBand.appendChild(makeHfSlot('right', slots.right.join(' · ')));
      card.appendChild(fBand);
    }

    if (wmState.enabled && String(wmState.text || '').trim()) {
      const wmEl = document.createElement('div');
      wmEl.className = 'pdfpro-wm-overlay';
      wmEl.setAttribute('aria-hidden', 'true');
      const span = document.createElement('span');
      span.className = 'pdfpro-wm-text';
      span.textContent = wmState.text;
      span.style.color = wmState.color || DEFAULT_WM.color;
      span.style.opacity = String(clamp(wmState.opacity, 0.05, 0.60, DEFAULT_WM.opacity));
      span.style.fontSize = Math.round(clamp(wmState.fontSize, 24, 96, DEFAULT_WM.fontSize)) + 'px';
      wmEl.appendChild(span);
      card.appendChild(wmEl);
    }
  }

  function makeHfSlot(align, text) {
    const span = document.createElement('span');
    span.className = `pdfpro-hf-slot-${align}`;
    span.textContent = text;
    return span;
  }

  function clearCardRotationLayout(card) {
    if (!card) return;
    card.style.position = '';
    card.style.top = '';
    card.style.left = '';
    card.style.width = '';
    card.style.transformOrigin = '';
    card.style.transform = '';
    const parent = card.parentElement;
    if (parent && parent.classList.contains('pdfpro-rotate-slot')) {
      parent.style.width = '';
      parent.style.height = '';
    }
  }

  function getPageDims(pageObj) {
    if (pageObj && pageObj.pdfBgWidth && pageObj.pdfBgHeight) {
      return { width: Number(pageObj.pdfBgWidth), height: Number(pageObj.pdfBgHeight) };
    }
    return pageObj && typeof window.getKaakithamPageDimensions === 'function'
      ? window.getKaakithamPageDimensions(pageObj)
      : (pageObj && pageObj.isSlide ? { width: 960, height: 540 } : { width: 794, height: 1123 });
  }

  function applyCardRotationLayout(card, pageObj) {
    if (!card || !pageObj) return;
    const rot = normalizeRotation(pageObj.rotation);
    clearCardRotationLayout(card);
    const dimensions = getPageDims(pageObj);
    card.style.width = dimensions.width + 'px';
    card.style.height = dimensions.height + 'px';
    card.style.minHeight = dimensions.height + 'px';
    const parent = card.parentElement;
    if (!rot) {
      if (parent && parent.classList.contains('pdfpro-rotate-slot') && parent.parentElement) {
        parent.parentElement.insertBefore(card, parent);
        parent.remove();
      }
      return;
    }

    const baseW = dimensions.width;
    const baseH = dimensions.height;

    if (rot === 180) {
      card.style.transformOrigin = 'center center';
      card.style.transform = 'rotate(180deg)';
      return;
    }

    let slot = parent && parent.classList.contains('pdfpro-rotate-slot') ? parent : null;
    if (!slot && parent) {
      slot = document.createElement('div');
      slot.className = 'pdfpro-rotate-slot';
      parent.insertBefore(slot, card);
      slot.appendChild(card);
    }
    if (slot) {
      slot.style.width = baseH + 'px';
      slot.style.height = baseW + 'px';
      card.style.position = 'absolute';
      card.style.top = '50%';
      card.style.left = '50%';
      card.style.width = baseW + 'px';
      card.style.transformOrigin = 'center center';
      card.style.transform = `translate(-50%, -50%) rotate(${rot}deg)`;
    }
  }

  let resizeObserver = null;
  if (typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(entries => {
      let changed = false;
      for (const entry of entries) {
        const card = entry.target;
        const rot = normalizeRotation(card.dataset.pdfproRot);
        if (rot !== 90 && rot !== 270) continue;
        const slot = card.parentElement;
        if (!slot || !slot.classList.contains('pdfpro-rotate-slot')) continue;
        const baseW = card.offsetWidth;
        const baseH = card.offsetHeight;
        if (baseW > 0 && baseH > 0) {
          const targetW = baseH + 'px';
          const targetH = baseW + 'px';
          if (slot.style.width !== targetW || slot.style.height !== targetH) {
            slot.style.width = targetW;
            slot.style.height = targetH;
            changed = true;
          }
        }
      }
      if (changed && typeof window.applyZoomLayout === 'function') {
        window.applyZoomLayout();
      }
    });
  }

  function enhanceRenderedPages() {
    if (resizeObserver) resizeObserver.disconnect();
    const cards = Array.from(document.querySelectorAll('#pagesWrapper .doc-page'));
    const total = pages.length;

    cards.forEach((card, idx) => {
      const p = pages[idx];
      if (!p) return;
      const rot = normalizeRotation(p.rotation);
      card.dataset.pdfproRot = String(rot);

      applyOverlaysToCard(card, idx, total);
      applyCardRotationLayout(card, p);

      const frame = card.closest('.page-frame');
      const labelSpan = frame ? frame.querySelector('.page-chip-bar > span') : null;
      if (labelSpan) {
        const existingBadge = labelSpan.querySelector('.pdfpro-rot-badge');
        if (existingBadge) existingBadge.remove();
        if (rot) {
          const badge = document.createElement('span');
          badge.className = 'pdfpro-rot-badge';
          badge.textContent = `${rot}°`;
          labelSpan.appendChild(badge);
        }
      }

      if (resizeObserver && (rot === 90 || rot === 270)) {
        resizeObserver.observe(card);
      }
    });

    if (typeof window.applyZoomLayout === 'function') {
      window.applyZoomLayout();
    }
  }

  /* =================== WRAPPED CORE GLOBALS =================== */
  if (typeof window.clonePages === 'function') {
    const origClonePages = window.clonePages;
    window.clonePages = function (src) {
      const cloned = origClonePages.call(this, src);
      if (Array.isArray(src) && Array.isArray(cloned)) {
        for (let i = 0; i < cloned.length; i++) {
          if (src[i] && src[i].rotation) {
            cloned[i].rotation = normalizeRotation(src[i].rotation);
          }
        }
      }
      return cloned;
    };
  }

  function computeMaxVisualPageWidth() {
    if (!Array.isArray(pages) || pages.length === 0) return 794;
    const cards = document.querySelectorAll('#pagesWrapper .doc-page');
    let maxW = 0;
    pages.forEach((p, idx) => {
      const rot = normalizeRotation(p && p.rotation);
      const card = cards[idx];
      const dimensions = getPageDims(p);
      const baseW = (card && card.offsetWidth) || dimensions.width;
      const baseH = (card && card.offsetHeight) || dimensions.height;
      const visualW = (rot === 90 || rot === 270) ? baseH : baseW;
      if (visualW > maxW) maxW = visualW;
    });
    return maxW || 794;
  }

  if (typeof window.applyZoomLayout === 'function') {
    const origApplyZoomLayout = window.applyZoomLayout;
    window.applyZoomLayout = function () {
      const viewport = $('pagesViewport');
      const wrap = $('pagesWrapper');
      if (!viewport || !wrap || pages.length === 0 || viewMode !== 'editor') {
        return origApplyZoomLayout.apply(this, arguments);
      }
      const maxPageW = computeMaxVisualPageWidth();
      wrap.style.width = maxPageW + 'px';
      wrap.style.transform = `scale(${zoom})`;
      viewport.style.width = Math.ceil(maxPageW * zoom) + 'px';
      viewport.style.height = Math.ceil(wrap.scrollHeight * zoom) + 'px';
    };
  }

  if (typeof window.fitZoomToStage === 'function') {
    window.fitZoomToStage = function () {
      const stage = $('middleStage');
      if (!stage) return;
      const targetWidth = computeMaxVisualPageWidth();
      const available = Math.max(240, stage.clientWidth - 48);
      setZoom(Math.min(1.15, available / targetWidth));
    };
  }

  if (typeof window.autoFitOnNarrowViewport === 'function') {
    window.autoFitOnNarrowViewport = function () {
      const stage = $('middleStage');
      const targetWidth = computeMaxVisualPageWidth();
      if (stage && stage.clientWidth - 48 < targetWidth) {
        window.fitZoomToStage();
      } else if (zoom < 1) {
        setZoom(1);
      }
    };
  }

  if (typeof window.renderPages === 'function') {
    const origRenderPages = window.renderPages;
    window.renderPages = function () {
      origRenderPages.apply(this, arguments);
      enhanceRenderedPages();
    };
  }

  if (typeof window.renderPresentSlide === 'function') {
    const origRenderPresentSlide = window.renderPresentSlide;
    window.renderPresentSlide = function () {
      origRenderPresentSlide.apply(this, arguments);
      const p = pages[presentIndex];
      const wrap = $('presentSlideWrap');
      const card = wrap ? wrap.querySelector('.doc-page') : null;
      if (!p || !wrap || !card) return;
      applyOverlaysToCard(card, presentIndex, pages.length);
      const rot = normalizeRotation(p.rotation);
      if (rot) {
        const dimensions = getPageDims(p);
        const baseW = dimensions.width;
        const baseH = dimensions.height;
        const swap = rot === 90 || rot === 270;
        const visW = swap ? baseH : baseW;
        const visH = swap ? baseW : baseH;
        const scale = Math.min((window.innerWidth * 0.9) / visW, (window.innerHeight * 0.84) / visH);
        card.style.transformOrigin = 'center center';
        card.style.transform = `rotate(${rot}deg)`;
        wrap.style.transform = `scale(${scale})`;
      }
    };
  }

  /* =================== ROTATED PDF EXPORT =================== */
  function rotateCanvas(src, deg) {
    const rot = normalizeRotation(deg);
    if (!rot) return src;
    const out = document.createElement('canvas');
    const swap = rot === 90 || rot === 270;
    out.width = swap ? src.height : src.width;
    out.height = swap ? src.width : src.height;
    const ctx = out.getContext('2d');
    if (rot === 90) {
      ctx.translate(out.width, 0);
      ctx.rotate(Math.PI / 2);
    } else if (rot === 180) {
      ctx.translate(out.width, out.height);
      ctx.rotate(Math.PI);
    } else if (rot === 270) {
      ctx.translate(0, out.height);
      ctx.rotate(-Math.PI / 2);
    }
    ctx.drawImage(src, 0, 0);
    return out;
  }

  function parseHexRgb01(hex, fallback) {
    const m = String(hex || '').trim().match(/^#?([0-9a-f]{6})$/i);
    if (!m) return fallback || { r: 0.39, g: 0.45, b: 0.55 };
    const n = parseInt(m[1], 16);
    return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
  }

  function dataUrlToUint8Array(dataUrl) {
    const idx = String(dataUrl || '').indexOf(',');
    if (idx < 0) return null;
    const bin = atob(dataUrl.slice(idx + 1));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function applyOverlaysToPdfLibPage(pdfLibPage, idx, totalPages, regFont, boldFont, pdfLib) {
    if (!pdfLibPage || !pdfLib || !regFont) return;
    const { rgb, degrees } = pdfLib;
    const size = pdfLibPage.getSize();
    const pageNum = idx + 1;
    const marginX = 48;

    const headerText = hfState.headerEnabled ? formatTokens(hfState.headerText, pageNum, totalPages).trim() : '';
    const footerText = hfState.footerEnabled ? formatTokens(hfState.footerText, pageNum, totalPages).trim() : '';
    const pageNumText = hfState.pageNumEnabled ? `Page ${pageNum} of ${totalPages}` : '';

    const drawAligned = (text, align, y) => {
      if (!text) return;
      const fontSize = 8.5;
      const w = regFont.widthOfTextAtSize(text, fontSize);
      let x = marginX;
      if (align === 'center') x = Math.max(marginX, (size.width - w) / 2);
      else if (align === 'right') x = Math.max(marginX, size.width - marginX - w);
      pdfLibPage.drawText(text, { x, y, size: fontSize, font: regFont, color: rgb(0.2, 0.25, 0.33), opacity: 0.72 });
    };

    if (headerText) drawAligned(headerText, normalizeAlign(hfState.headerAlign, 'center'), size.height - 22);
    if (footerText) drawAligned(footerText, normalizeAlign(hfState.footerAlign, 'left'), 16);
    if (pageNumText) drawAligned(pageNumText, normalizeAlign(hfState.pageNumAlign, 'right'), 16);

    if (wmState.enabled && String(wmState.text || '').trim()) {
      const wmText = String(wmState.text).trim();
      const fontSize = Math.round(clamp(wmState.fontSize, 24, 96, DEFAULT_WM.fontSize) * 0.75);
      const col = parseHexRgb01(wmState.color || DEFAULT_WM.color);
      const op = clamp(wmState.opacity, 0.05, 0.60, DEFAULT_WM.opacity);
      const font = boldFont || regFont;
      const tw = font.widthOfTextAtSize(wmText, fontSize);
      const angle = 35 * (Math.PI / 180);
      const cx = size.width / 2;
      const cy = size.height / 2;
      pdfLibPage.drawText(wmText, {
        x: cx - (tw / 2) * Math.cos(angle),
        y: cy - (tw / 2) * Math.sin(angle),
        size: fontSize,
        font,
        color: rgb(col.r, col.g, col.b),
        opacity: op,
        rotate: degrees(35)
      });
    }
  }

  async function exportWithPdfLib(subsetIndices = null, customFilename = null) {
    if (!window.PDFLib || typeof window.PDFLib.PDFDocument?.create !== 'function') return false;
    if (!Array.isArray(pages) || pages.length === 0) return false;
    const pdfLib = window.PDFLib;
    const { PDFDocument, StandardFonts, degrees } = pdfLib;

    clearFindMarks();
    if (viewMode !== 'editor') {
      setViewMode('editor');
      renderPages();
    }
    showToast('Exporting vector / flattened PDF...');

    const targetIndices = Array.isArray(subsetIndices) ? subsetIndices : pages.map((_, i) => i);
    const outPdf = await PDFDocument.create();
    const regFont = await outPdf.embedFont(StandardFonts.Helvetica);
    const boldFont = await outPdf.embedFont(StandardFonts.HelveticaBold);

    const loadedSources = new Map();
    const getSourceDoc = async docId => {
      if (!docId || typeof window.__ktGetPdfSource !== 'function') return null;
      if (loadedSources.has(docId)) return loadedSources.get(docId);
      const bytes = window.__ktGetPdfSource(docId);
      if (!bytes) { loadedSources.set(docId, null); return null; }
      try {
        const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
        // Write filled AcroForm values into source doc and flatten appearances before copyPages
        if (typeof window.applyKaakithamFormsToPdfLib === 'function' && typeof doc.getForm === 'function') {
          try {
            const srcForm = doc.getForm();
            const hasFields = srcForm.getFields().length > 0;
            if (hasFields) {
              const sFont = await doc.embedFont(StandardFonts.Helvetica);
              const sBold = await doc.embedFont(StandardFonts.HelveticaBold);
              pages.forEach(p => {
                if (p && p.sourceDocId === docId) {
                  window.applyKaakithamFormsToPdfLib(doc, null, p, getPageDims(p), sFont, sBold, pdfLib, true);
                }
              });
              srcForm.flatten();
              doc._ktFormFlattened = true;
            }
          } catch (_) {
            doc._ktFormFlattened = false;
          }
        }
        loadedSources.set(docId, doc);
        return doc;
      } catch (_) {
        loadedSources.set(docId, null);
        return null;
      }
    };

    const viewport = $('pagesViewport');
    const wrap = $('pagesWrapper');
    if (wrap) { wrap.style.transform = 'scale(1)'; wrap.style.width = ''; }
    if (viewport) { viewport.style.width = ''; viewport.style.height = ''; }

    const domPages = Array.from(document.querySelectorAll('#pagesWrapper .doc-page'));
    const activeMarked = document.querySelector('#pagesWrapper .doc-page.active-page');
    if (activeMarked) activeMarked.classList.remove('active-page');
    const hadCapturing = document.body.classList.contains('kaakitham-capturing');
    const hadFormsCapturing = document.body.classList.contains('kaakitham-forms-capturing');
    document.body.classList.add('kaakitham-capturing', 'kaakitham-forms-capturing');

    domPages.forEach((card, idx) => {
      clearCardRotationLayout(card);
      const pageObj = pages[idx];
      const dims = getPageDims(pageObj);
      card.style.width = dims.width + 'px';
      card.style.height = dims.height + 'px';
      card.style.minHeight = dims.height + 'px';
    });
    await raf2();

    try {
      const hideAnnot = document.body.classList.contains('kaakitham-hide-annotations');
      for (let k = 0; k < targetIndices.length; k++) {
        const i = targetIndices[k];
        const pageObj = pages[i];
        const el = domPages[i];
        if (!pageObj) continue;

        const dims = getPageDims(pageObj);
        const rot = normalizeRotation(pageObj.rotation);
        const hasRedact = typeof window.hasKaakithamRedactions === 'function'
          ? window.hasKaakithamRedactions(pageObj)
          : (Array.isArray(pageObj.stamps) && pageObj.stamps.some(s => s && (s.kind === 'redact' || s.kind === 'whiteout')));

        // Pages with redactions/whiteout MUST be raster-flattened so underlying PDF text/objects cannot be recovered.
        if (hasRedact && el && typeof window.html2canvas === 'function') {
          const rawCanvas = await window.html2canvas(el, {
            scale: 2,
            useCORS: true,
            logging: false,
            scrollX: 0,
            scrollY: 0,
            backgroundColor: pageObj.isSlide ? null : '#ffffff'
          });
          if (rawCanvas && rawCanvas.width > 0 && rawCanvas.height > 0) {
            const finalCanvas = rot ? rotateCanvas(rawCanvas, rot) : rawCanvas;
            const pngBytes = dataUrlToUint8Array(finalCanvas.toDataURL('image/png'));
            if (finalCanvas !== rawCanvas) { finalCanvas.width = 0; finalCanvas.height = 0; }
            rawCanvas.width = 0;
            rawCanvas.height = 0;
            if (pngBytes) {
              const pngImg = await outPdf.embedPng(pngBytes);
              const swap = rot === 90 || rot === 270;
              const ptW = (swap ? dims.height : dims.width) * 0.75;
              const ptH = (swap ? dims.width : dims.height) * 0.75;
              const p = outPdf.addPage([ptW, ptH]);
              p.drawImage(pngImg, { x: 0, y: 0, width: ptW, height: ptH });
              continue;
            }
          }
        }

        const srcDoc = await getSourceDoc(pageObj.sourceDocId);
        let pdfLibPage = null;
        if (srcDoc && Number.isInteger(pageObj.sourcePageIndex) && pageObj.sourcePageIndex >= 0 && pageObj.sourcePageIndex < srcDoc.getPageCount()) {
          const srcOrigPage = srcDoc.getPage(pageObj.sourcePageIndex);
          const origAngle = typeof srcOrigPage.getRotation === 'function' ? normalizeRotation(srcOrigPage.getRotation().angle) : 0;
          if (origAngle === 0) {
            const [copied] = await outPdf.copyPages(srcDoc, [pageObj.sourcePageIndex]);
            pdfLibPage = outPdf.addPage(copied);
            if (!hideAnnot) {
              if (typeof window.drawKaakithamStampsOnPdfLibPage === 'function') {
                window.drawKaakithamStampsOnPdfLibPage(pdfLibPage, pageObj, dims, boldFont, pdfLib);
              }
              if (typeof window.drawKaakithamAnnotationsOnPdfLibPage === 'function') {
                window.drawKaakithamAnnotationsOnPdfLibPage(pdfLibPage, pageObj, dims, boldFont, pdfLib);
              }
            }
            if (typeof window.applyKaakithamFormsToPdfLib === 'function') {
              window.applyKaakithamFormsToPdfLib(outPdf, pdfLibPage, pageObj, dims, regFont, boldFont, pdfLib, !srcDoc._ktFormFlattened, !!srcDoc._ktFormFlattened);
            }
            applyOverlaysToPdfLibPage(pdfLibPage, i, pages.length, regFont, boldFont, pdfLib);
            if (rot) {
              pdfLibPage.setRotation(degrees(rot));
            }
            continue;
          }
        }

        if (pageObj.pdfBg && !pageObj.html) {
          const ptW = dims.width * 0.75;
          const ptH = dims.height * 0.75;
          pdfLibPage = outPdf.addPage([ptW, ptH]);
          const bgBytes = dataUrlToUint8Array(pageObj.pdfBg);
          if (bgBytes) {
            const isPng = String(pageObj.pdfBg).startsWith('data:image/png');
            const img = isPng ? await outPdf.embedPng(bgBytes) : await outPdf.embedJpg(bgBytes);
            pdfLibPage.drawImage(img, { x: 0, y: 0, width: ptW, height: ptH });
          }
          if (!hideAnnot) {
            if (typeof window.drawKaakithamStampsOnPdfLibPage === 'function') {
              window.drawKaakithamStampsOnPdfLibPage(pdfLibPage, pageObj, dims, boldFont, pdfLib);
            }
            if (typeof window.drawKaakithamAnnotationsOnPdfLibPage === 'function') {
              window.drawKaakithamAnnotationsOnPdfLibPage(pdfLibPage, pageObj, dims, boldFont, pdfLib);
            }
          }
          if (typeof window.applyKaakithamFormsToPdfLib === 'function') {
            window.applyKaakithamFormsToPdfLib(outPdf, pdfLibPage, pageObj, dims, regFont, boldFont, pdfLib, false, false);
          }
          applyOverlaysToPdfLibPage(pdfLibPage, i, pages.length, regFont, boldFont, pdfLib);
          if (rot) {
            pdfLibPage.setRotation(degrees(rot));
          }
          continue;
        }

        if (el && typeof window.html2canvas === 'function') {
          const rawCanvas = await window.html2canvas(el, {
            scale: 1.5,
            useCORS: true,
            logging: false,
            scrollX: 0,
            scrollY: 0,
            backgroundColor: pageObj.isSlide ? null : '#ffffff'
          });
          if (rawCanvas && rawCanvas.width > 0 && rawCanvas.height > 0) {
            const finalCanvas = rot ? rotateCanvas(rawCanvas, rot) : rawCanvas;
            const pngBytes = dataUrlToUint8Array(finalCanvas.toDataURL('image/png'));
            if (finalCanvas !== rawCanvas) { finalCanvas.width = 0; finalCanvas.height = 0; }
            rawCanvas.width = 0;
            rawCanvas.height = 0;
            if (pngBytes) {
              const pngImg = await outPdf.embedPng(pngBytes);
              const swap = rot === 90 || rot === 270;
              const ptW = (swap ? dims.height : dims.width) * 0.75;
              const ptH = (swap ? dims.width : dims.height) * 0.75;
              const p = outPdf.addPage([ptW, ptH]);
              p.drawImage(pngImg, { x: 0, y: 0, width: ptW, height: ptH });
            }
          }
        }
      }

      if (outPdf.getPageCount() === 0) return false;
      const outBytes = await outPdf.save();
      const blob = new Blob([outBytes], { type: 'application/pdf' });
      const baseName = customFilename || ($('docTitle') && $('docTitle').value) || 'Kaakitham';
      if (typeof triggerBlobDownload === 'function') {
        triggerBlobDownload(blob, `${baseName}.pdf`);
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${baseName}.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      showToast('Exported vector / flattened PDF');
      return true;
    } finally {
      if (!hadCapturing) document.body.classList.remove('kaakitham-capturing');
      if (!hadFormsCapturing) document.body.classList.remove('kaakitham-forms-capturing');
      domPages.forEach((card, idx) => {
        if (pages[idx]) applyCardRotationLayout(card, pages[idx]);
      });
      applyZoomLayout();
      if (activeMarked) activeMarked.classList.add('active-page');
    }
  }

  window.exportToVectorPDF = exportWithPdfLib;

  if (typeof window.exportToPDF === 'function') {
    const origExportToPDF = window.exportToPDF;
    window.exportToPDF = async function (subsetIndices = null, customFilename = null) {
      if (!Array.isArray(pages) || pages.length === 0) {
        return origExportToPDF.apply(this, arguments);
      }

      const targetIndices = Array.isArray(subsetIndices) ? subsetIndices : pages.map((_, i) => i);
      const isGrayscale = document.body.classList.contains('kaakitham-grayscale');
      const isPdfBacked = targetIndices.some(i => pages[i] && (pages[i].sourceDocId || pages[i].pdfBg));
      if (!isGrayscale && isPdfBacked && window.PDFLib && typeof window.PDFLib.PDFDocument?.create === 'function') {
        try {
          const ok = await exportWithPdfLib(subsetIndices, customFilename);
          if (ok) return;
        } catch (err) {
          console.warn('[Kaakitham PDF Pro] PDFLib export failed, falling back:', err);
        }
      }

      const hasRotated = targetIndices.some(i => pages[i] && normalizeRotation(pages[i].rotation) !== 0);
      if (!hasRotated) {
        return origExportToPDF.apply(this, arguments);
      }

      clearFindMarks();
      if (viewMode !== 'editor') {
        setViewMode('editor');
        renderPages();
      }
      showToast('Generating PDF...');

      const viewport = $('pagesViewport');
      const wrap = $('pagesWrapper');
      if (wrap) {
        wrap.style.transform = 'scale(1)';
        wrap.style.width = '';
      }
      if (viewport) {
        viewport.style.width = '';
        viewport.style.height = '';
      }

      const domPages = Array.from(document.querySelectorAll('#pagesWrapper .doc-page'));
      const activeMarked = document.querySelector('#pagesWrapper .doc-page.active-page');
      if (activeMarked) activeMarked.classList.remove('active-page');
      const hadCapturing = document.body.classList.contains('kaakitham-capturing');
      const hadFormsCapturing = document.body.classList.contains('kaakitham-forms-capturing');
      document.body.classList.add('kaakitham-capturing', 'kaakitham-forms-capturing');

      // Temporarily render pages upright so html2canvas captures unclipped 0-deg sheets
      domPages.forEach((card, idx) => {
        clearCardRotationLayout(card);
        const pageObj = pages[idx];
        const dimensions = getPageDims(pageObj);
        card.style.width = dimensions.width + 'px';
        card.style.height = dimensions.height + 'px';
        card.style.minHeight = dimensions.height + 'px';
      });
      await raf2();

      try {
        const { jsPDF } = window.jspdf;
        let pdf = null;

        for (let k = 0; k < targetIndices.length; k++) {
          const i = targetIndices[k];
          const el = domPages[i];
          const pageObj = pages[i];
          if (!el || !pageObj) continue;

          const isSlide = !!pageObj.isSlide;
          const rot = normalizeRotation(pageObj.rotation);
          const rawCanvas = await html2canvas(el, {
            scale: 1.5,
            useCORS: true,
            logging: false,
            scrollX: 0,
            scrollY: 0,
            backgroundColor: isSlide ? null : '#ffffff'
          });
          if (!rawCanvas || rawCanvas.width <= 0 || rawCanvas.height <= 0) continue;

          const canvas = rot ? rotateCanvas(rawCanvas, rot) : rawCanvas;
          const imgData = canvas.toDataURL('image/png');
          const swap = rot === 90 || rot === 270;
          const fallback = {
            orientation: isSlide ? (swap ? 'p' : 'l') : (swap ? 'l' : 'p'),
            format: isSlide ? (swap ? [540, 960] : [960, 540]) : 'a4'
          };
          const pdfOptions = (pageObj.pdfBgWidth && pageObj.pdfBgHeight)
            ? {
                orientation: (swap ? pageObj.pdfBgHeight > pageObj.pdfBgWidth : pageObj.pdfBgWidth > pageObj.pdfBgHeight) ? 'l' : 'p',
                format: swap ? [pageObj.pdfBgHeight * 0.75, pageObj.pdfBgWidth * 0.75] : [pageObj.pdfBgWidth * 0.75, pageObj.pdfBgHeight * 0.75]
              }
            : (typeof window.getKaakithamPdfOptions === 'function'
                ? window.getKaakithamPdfOptions(pageObj, rot)
                : fallback);
          const orient = pdfOptions.orientation;
          const format = pdfOptions.format;

          if (!pdf) {
            pdf = new jsPDF({ orientation: orient, unit: 'pt', format });
          } else {
            pdf.addPage(format, orient);
          }

          const w = pdf.internal.pageSize.getWidth();
          const h = pdf.internal.pageSize.getHeight();
          const ratio = Math.min(w / canvas.width, h / canvas.height);
          const drawW = Math.max(1, +(canvas.width * ratio).toFixed(2));
          const drawH = Math.max(1, +(canvas.height * ratio).toFixed(2));
          const x = Math.max(0, +((w - drawW) / 2).toFixed(2));
          const y = Math.max(0, +((h - drawH) / 2).toFixed(2));
          pdf.addImage(imgData, 'PNG', x, y, drawW, drawH);
          if (canvas !== rawCanvas) {
            canvas.width = 0;
            canvas.height = 0;
          }
          rawCanvas.width = 0;
          rawCanvas.height = 0;
        }

        if (pdf) {
          const baseName = customFilename || ($('docTitle') && $('docTitle').value) || 'Kaakitham';
          pdf.save(`${baseName}.pdf`);
          showToast('PDF exported');
        } else {
          throw new Error('No printable pages captured');
        }
      } catch (err) {
        console.error(err);
        showToast('PDF export failed');
      } finally {
        if (!hadCapturing) document.body.classList.remove('kaakitham-capturing');
        if (!hadFormsCapturing) document.body.classList.remove('kaakitham-forms-capturing');
        domPages.forEach((card, idx) => {
          if (pages[idx]) applyCardRotationLayout(card, pages[idx]);
        });
        applyZoomLayout();
        if (activeMarked) activeMarked.classList.add('active-page');
      }
    };
  }

  /* =================== ACTIONS =================== */
  function rotateActivePage() {
    if (!Array.isArray(pages) || pages.length === 0) {
      showToast('Create or open a document first');
      return;
    }
    if (typeof viewMode !== 'undefined' && viewMode !== 'editor' && typeof setViewMode === 'function') {
      setViewMode('editor');
    }
    const p = pages[activePageIndex];
    if (!p) return;
    if (typeof syncAllEditablesToState === 'function') syncAllEditablesToState();
    p.rotation = (normalizeRotation(p.rotation) + 90) % 360;
    renderPages();
    pushHistorySnapshot();
    scheduleAutosave();
    showToast(`${p.isSlide ? 'Slide' : 'Page'} ${activePageIndex + 1} rotated to ${p.rotation}°`);
  }

  /* =================== WATERMARK MODAL (#wmModal) =================== */
  function ensureWatermarkModal() {
    if ($('wmModal')) return;
    const m = document.createElement('div');
    m.className = 'modal-backdrop';
    m.id = 'wmModal';
    m.setAttribute('role', 'dialog');
    m.setAttribute('aria-modal', 'true');
    m.setAttribute('aria-label', 'Watermark Settings');
    m.innerHTML =
      '<div class="modal-card">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;">' +
      '<strong>Watermark Settings</strong>' +
      '<button class="tool-btn" id="wmClose" aria-label="Close">✕</button>' +
      '</div>' +
      '<div class="pdfpro-field">' +
      '<label class="pdfpro-label-row" for="wmText"><span>Watermark Text</span></label>' +
      '<input type="text" class="input-sm" id="wmText" placeholder="e.g. CONFIDENTIAL, DRAFT" style="width:100%;" />' +
      '</div>' +
      '<div class="pdfpro-field">' +
      '<label class="pdfpro-label-row" for="wmOpacity"><span>Opacity</span><span class="mono" id="wmOpacityVal">18%</span></label>' +
      '<div class="pdfpro-row">' +
      '<input type="range" class="pdfpro-range" id="wmOpacity" min="0.05" max="0.60" step="0.01" />' +
      '</div>' +
      '</div>' +
      '<div class="pdfpro-row" style="gap:12px;">' +
      '<div class="pdfpro-field" style="flex:1;">' +
      '<label class="pdfpro-label-row" for="wmFontSize"><span>Font Size</span><span class="mono" id="wmFontSizeVal">56px</span></label>' +
      '<input type="range" class="pdfpro-range" id="wmFontSize" min="24" max="96" step="2" />' +
      '</div>' +
      '<div class="pdfpro-field">' +
      '<label class="pdfpro-label-row" for="wmColor"><span>Color</span></label>' +
      '<input type="color" class="pdfpro-color" id="wmColor" />' +
      '</div>' +
      '</div>' +
      '<div class="pdfpro-preview" aria-hidden="true">' +
      '<span id="wmPreviewText" style="transform:rotate(-35deg);font-family:\'Plus Jakarta Sans\',sans-serif;font-weight:800;letter-spacing:0.08em;white-space:nowrap;">CONFIDENTIAL</span>' +
      '</div>' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">' +
      '<button class="btn" id="wmClear">Clear Watermark</button>' +
      '<div style="display:flex;gap:8px;">' +
      '<button class="btn" id="wmCancel">Cancel</button>' +
      '<button class="btn btn-primary" id="wmApply">Apply</button>' +
      '</div>' +
      '</div>' +
      '</div>';
    document.body.appendChild(m);

    const close = () => m.classList.remove('open');
    const syncPreview = () => {
      const txt = ($('wmText').value || '').trim() || 'WATERMARK';
      const op = clamp($('wmOpacity').value, 0.05, 0.60, DEFAULT_WM.opacity);
      const size = Math.round(clamp($('wmFontSize').value, 24, 96, DEFAULT_WM.fontSize));
      const color = $('wmColor').value || DEFAULT_WM.color;
      $('wmOpacityVal').textContent = `${Math.round(op * 100)}%`;
      $('wmFontSizeVal').textContent = `${size}px`;
      const prev = $('wmPreviewText');
      prev.textContent = txt;
      prev.style.opacity = String(op);
      prev.style.color = color;
      prev.style.fontSize = Math.max(14, Math.round(size * 0.42)) + 'px';
    };

    $('wmClose').onclick = close;
    $('wmCancel').onclick = close;
    $('wmText').addEventListener('input', syncPreview);
    $('wmOpacity').addEventListener('input', syncPreview);
    $('wmFontSize').addEventListener('input', syncPreview);
    $('wmColor').addEventListener('input', syncPreview);
    m.addEventListener('click', e => { if (e.target === m) close(); });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && m.classList.contains('open')) close();
    });

    $('wmApply').onclick = () => {
      const text = ($('wmText').value || '').trim();
      if (!text) {
        showToast('Enter watermark text or click Clear Watermark');
        $('wmText').focus();
        return;
      }
      wmState = {
        enabled: true,
        text,
        opacity: clamp($('wmOpacity').value, 0.05, 0.60, DEFAULT_WM.opacity),
        color: $('wmColor').value || DEFAULT_WM.color,
        fontSize: Math.round(clamp($('wmFontSize').value, 24, 96, DEFAULT_WM.fontSize))
      };
      saveJson(STORAGE_WM_KEY, wmState);
      if (pages.length > 0) enhanceRenderedPages();
      close();
      showToast('Watermark applied');
    };

    $('wmClear').onclick = () => {
      wmState = Object.assign({}, wmState, { enabled: false });
      saveJson(STORAGE_WM_KEY, wmState);
      if (pages.length > 0) enhanceRenderedPages();
      close();
      showToast('Watermark cleared');
    };
  }

  function openWatermarkModal() {
    if (typeof closeAllDrawers === 'function') closeAllDrawers();
    ensureWatermarkModal();
    $('wmText').value = wmState.text || DEFAULT_WM.text;
    $('wmOpacity').value = String(clamp(wmState.opacity, 0.05, 0.60, DEFAULT_WM.opacity));
    $('wmFontSize').value = String(Math.round(clamp(wmState.fontSize, 24, 96, DEFAULT_WM.fontSize)));
    $('wmColor').value = wmState.color || DEFAULT_WM.color;
    $('wmText').dispatchEvent(new Event('input'));
    $('wmModal').classList.add('open');
    $('wmText').focus();
    $('wmText').select();
  }

  /* =================== HEADER / FOOTER & PAGE # MODAL (#hfModal) =================== */
  function ensureHeaderFooterModal() {
    if ($('hfModal')) return;
    const m = document.createElement('div');
    m.className = 'modal-backdrop';
    m.id = 'hfModal';
    m.setAttribute('role', 'dialog');
    m.setAttribute('aria-modal', 'true');
    m.setAttribute('aria-label', 'Header, Footer and Page Numbers');
    m.innerHTML =
      '<div class="modal-card">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;">' +
      '<strong>Header, Footer &amp; Page Numbers</strong>' +
      '<button class="tool-btn" id="hfClose" aria-label="Close">✕</button>' +
      '</div>' +
      '<div class="pdfpro-section-box">' +
      '<label class="pdfpro-check"><input type="checkbox" id="hfHeaderEnabled" /> Show Header</label>' +
      '<div class="pdfpro-row">' +
      '<input type="text" class="input-sm" id="hfHeaderText" placeholder="Header text (supports {page}, {total})" style="flex:1;min-width:0;" />' +
      '<select class="input-sm" id="hfHeaderAlign" aria-label="Header alignment">' +
      '<option value="left">Left</option><option value="center">Center</option><option value="right">Right</option>' +
      '</select>' +
      '</div>' +
      '</div>' +
      '<div class="pdfpro-section-box">' +
      '<label class="pdfpro-check"><input type="checkbox" id="hfFooterEnabled" /> Show Footer</label>' +
      '<div class="pdfpro-row">' +
      '<input type="text" class="input-sm" id="hfFooterText" placeholder="Footer text (supports {page}, {total})" style="flex:1;min-width:0;" />' +
      '<select class="input-sm" id="hfFooterAlign" aria-label="Footer alignment">' +
      '<option value="left">Left</option><option value="center">Center</option><option value="right">Right</option>' +
      '</select>' +
      '</div>' +
      '</div>' +
      '<div class="pdfpro-section-box">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">' +
      '<label class="pdfpro-check"><input type="checkbox" id="hfPageNumEnabled" /> Page X of Y numbering</label>' +
      '<select class="input-sm" id="hfPageNumAlign" aria-label="Page number alignment">' +
      '<option value="left">Left</option><option value="center">Center</option><option value="right">Right</option>' +
      '</select>' +
      '</div>' +
      '</div>' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">' +
      '<button class="btn" id="hfClear">Clear All</button>' +
      '<div style="display:flex;gap:8px;">' +
      '<button class="btn" id="hfCancel">Cancel</button>' +
      '<button class="btn btn-primary" id="hfApply">Apply</button>' +
      '</div>' +
      '</div>' +
      '</div>';
    document.body.appendChild(m);

    const close = () => m.classList.remove('open');
    $('hfClose').onclick = close;
    $('hfCancel').onclick = close;
    m.addEventListener('click', e => { if (e.target === m) close(); });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && m.classList.contains('open')) close();
    });

    $('hfApply').onclick = () => {
      const hEnabled = $('hfHeaderEnabled').checked;
      const fEnabled = $('hfFooterEnabled').checked;
      const hText = ($('hfHeaderText').value || '').trim();
      const fText = ($('hfFooterText').value || '').trim();
      if (hEnabled && !hText) {
        showToast('Enter header text or uncheck Show Header');
        $('hfHeaderText').focus();
        return;
      }
      if (fEnabled && !fText) {
        showToast('Enter footer text or uncheck Show Footer');
        $('hfFooterText').focus();
        return;
      }
      hfState = {
        headerEnabled: hEnabled && !!hText,
        headerText: hText,
        headerAlign: normalizeAlign($('hfHeaderAlign').value, 'center'),
        footerEnabled: fEnabled && !!fText,
        footerText: fText,
        footerAlign: normalizeAlign($('hfFooterAlign').value, 'left'),
        pageNumEnabled: $('hfPageNumEnabled').checked,
        pageNumAlign: normalizeAlign($('hfPageNumAlign').value, 'right')
      };
      saveJson(STORAGE_HF_KEY, hfState);
      if (pages.length > 0) enhanceRenderedPages();
      close();
      showToast('Header & footer updated');
    };

    $('hfClear').onclick = () => {
      hfState = Object.assign({}, DEFAULT_HF);
      saveJson(STORAGE_HF_KEY, hfState);
      if (pages.length > 0) enhanceRenderedPages();
      close();
      showToast('Header, footer & page numbers cleared');
    };
  }

  function openHeaderFooterModal() {
    if (typeof closeAllDrawers === 'function') closeAllDrawers();
    ensureHeaderFooterModal();
    $('hfHeaderEnabled').checked = !!hfState.headerEnabled;
    $('hfHeaderText').value = hfState.headerText || '';
    $('hfHeaderAlign').value = normalizeAlign(hfState.headerAlign, 'center');
    $('hfFooterEnabled').checked = !!hfState.footerEnabled;
    $('hfFooterText').value = hfState.footerText || '';
    $('hfFooterAlign').value = normalizeAlign(hfState.footerAlign, 'left');
    $('hfPageNumEnabled').checked = !!hfState.pageNumEnabled;
    $('hfPageNumAlign').value = normalizeAlign(hfState.pageNumAlign, 'right');
    $('hfModal').classList.add('open');
    $('hfHeaderText').focus();
  }

  /* =================== RIGHT SIDEBAR UI =================== */
  const side = $('rightSidebar');
  if (side) {
    const sec = document.createElement('div');
    sec.className = 'right-section';
    sec.id = 'pdfProSection';
    sec.innerHTML =
      '<div class="sidebar-heading">Page Styling &amp; Watermark</div>' +
      '<div class="inspector-box">' +
      '<button class="btn btn-sm" style="justify-content:center;" id="pdfProWmBtn">Watermark…</button>' +
      '<button class="btn btn-sm" style="justify-content:center;" id="pdfProHfBtn">Header / Footer &amp; Page #…</button>' +
      '<button class="btn btn-sm" style="justify-content:center;" id="pdfProRotateBtn">Rotate Page 90°</button>' +
      '</div>';
    const zoomSection = Array.from(side.querySelectorAll('.right-section'))
      .find(el => el.querySelector('#zoomLabel')) || side.lastElementChild;
    side.insertBefore(sec, zoomSection);

    $('pdfProWmBtn').onclick = openWatermarkModal;
    $('pdfProHfBtn').onclick = openHeaderFooterModal;
    $('pdfProRotateBtn').onclick = rotateActivePage;
  }

  /* =================== COMMAND PALETTE (Ctrl+K) =================== */
  const origPalette = window.buildPaletteCommands;
  window.buildPaletteCommands = function () {
    if (typeof origPalette === 'function') origPalette();
    if (typeof paletteItems === 'undefined' || !Array.isArray(paletteItems)) return;
    const additions = [
      { label: 'Watermark…', kbd: '', run: openWatermarkModal },
      { label: 'Header / Footer & Page #…', kbd: '', run: openHeaderFooterModal },
      { label: 'Rotate Page 90°', kbd: '', run: rotateActivePage }
    ];
    additions.forEach(cmd => {
      if (!paletteItems.some(item => item && item.label === cmd.label)) {
        paletteItems.push(cmd);
      }
    });
  };

  if (Array.isArray(pages) && pages.length > 0) {
    enhanceRenderedPages();
  }
})();
