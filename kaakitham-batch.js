/* Kaakitham Batch & Print Tools: Export Page Images, Batch Convert (.docx/.pptx/.pdf/img -> PDF/PNG ZIP), Page Margins & Grayscale Mode.
   Load AFTER kaakitham-annotations.js, before </body>:
   <script src="kaakitham-batch.js"></script> */
(function () {
  'use strict';

  const STORAGE_MARGINS_KEY = 'kaakitham_batch_margins_v1';
  const STORAGE_GRAYSCALE_KEY = 'kaakitham_batch_grayscale_v1';
  const STORAGE_IMG_SCALE_KEY = 'kaakitham_batch_img_scale_v1';

  const $ = id => document.getElementById(id);
  const raf2 = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

  let currentMargins = loadMargins();
  let grayscaleEnabled = loadGrayscale();
  let currentImageScale = loadImageScale();
  let batchQueue = []; // [{ id, file, status, detail }]
  let batchRunning = false;
  let batchCancelRequested = false;
  let batchItemSeq = 0;

  function loadMargins() {
    try {
      const v = localStorage.getItem(STORAGE_MARGINS_KEY);
      return v === 'narrow' || v === 'wide' ? v : 'normal';
    } catch (_) {
      return 'normal';
    }
  }

  function loadGrayscale() {
    try {
      return localStorage.getItem(STORAGE_GRAYSCALE_KEY) === '1';
    } catch (_) {
      return false;
    }
  }

  function normalizeImageScale(val) {
    const str = String(val || '');
    if (str === '1' || str === '1.0') return 1;
    if (str === '2.2') return 2.2;
    return 1.5;
  }

  function loadImageScale() {
    try {
      return normalizeImageScale(localStorage.getItem(STORAGE_IMG_SCALE_KEY));
    } catch (_) {
      return 1.5;
    }
  }

  function applyImageScale(scaleVal, showNotice) {
    const normalized = normalizeImageScale(scaleVal);
    currentImageScale = normalized;
    try { localStorage.setItem(STORAGE_IMG_SCALE_KEY, String(normalized)); } catch (_) {}
    const sel = $('batchImageScaleSelect');
    if (sel && sel.value !== String(normalized)) sel.value = String(normalized);
    if (showNotice) {
      const label = normalized === 2.2 ? 'HD (2.2x)' : normalized === 1 ? 'Web (1.0x)' : 'Standard (1.5x)';
      notify(`Page image resolution set to ${label}`);
    }
  }

  function notify(msg) {
    if (typeof showToast === 'function') showToast(msg);
  }

  function getPagesList() {
    if (typeof pages !== 'undefined' && Array.isArray(pages)) return pages;
    if (Array.isArray(window.pages)) return window.pages;
    return [];
  }

  function getDocTitle() {
    const el = $('docTitle');
    const raw = (el && el.value ? el.value : '').trim() || 'Kaakitham';
    return raw.replace(/[\\/:*?"<>|]/g, '_');
  }

  function downloadBlob(blob, filename) {
    if (typeof triggerBlobDownload === 'function') {
      triggerBlobDownload(blob, filename);
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function escapeStr(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtSize(bytes) {
    if (typeof formatBytes === 'function') return formatBytes(bytes);
    if (!bytes || bytes <= 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
    return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
  }

  /* =================== STYLES =================== */
  const style = document.createElement('style');
  style.textContent = [
    'body[data-page-margins="narrow"] .doc-page:not(.ppt-slide):not(.kt-imported-docx){padding:28px 32px!important;}',
    'body[data-page-margins="narrow"] .doc-page.ppt-slide{padding:24px 30px!important;}',
    'body[data-page-margins="narrow"] .pdfpro-hf-band{left:32px!important;right:32px!important;}',
    'body[data-page-margins="wide"] .doc-page:not(.ppt-slide):not(.kt-imported-docx){padding:84px 96px!important;}',
    'body[data-page-margins="wide"] .doc-page.ppt-slide{padding:68px 86px!important;}',
    'body[data-page-margins="wide"] .pdfpro-hf-band{left:96px!important;right:96px!important;}',
    'body.kaakitham-grayscale #pagesWrapper .doc-page{filter:grayscale(100%);}',
    '@media print{body.kaakitham-grayscale #printArea img{filter:grayscale(100%);}}',
    '.batch-box{background:var(--bg-subtle);border:1px solid var(--border);border-radius:var(--radius-md);padding:9px 10px;display:flex;flex-direction:column;gap:7px;}',
    '.batch-row{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:0.78rem;font-weight:600;color:var(--text-main);}',
    '.batch-check{display:flex;align-items:center;gap:8px;font-size:0.78rem;font-weight:600;color:var(--text-main);cursor:pointer;user-select:none;}',
    '.batch-check input{accent-color:var(--brand);cursor:pointer;}',
    '.batch-modal-card{width:min(560px,95vw);max-height:88vh;display:flex;flex-direction:column;gap:12px;}',
    '.batch-dropzone{border:1.5px dashed var(--border-strong);border-radius:var(--radius-md);padding:18px 14px;text-align:center;cursor:pointer;background:var(--bg-subtle);transition:border-color .15s,background .15s;}',
    '.batch-dropzone:hover,.batch-dropzone.dragover{border-color:var(--brand);background:var(--brand-soft);}',
    '.batch-queue{display:flex;flex-direction:column;gap:6px;max-height:220px;overflow-y:auto;}',
    '.batch-item{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border:1px solid var(--border);border-radius:var(--radius-sm);background:var(--bg-surface);font-size:0.78rem;flex-wrap:wrap;}',
    '.batch-item-meta{display:flex;align-items:center;gap:8px;min-width:0;flex:1;}',
    '.batch-range-input{width:96px;font-size:0.7rem;padding:3px 6px;height:24px;}',
    '.batch-item-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600;color:var(--text-main);}',
    '.batch-status{font-size:0.7rem;font-weight:700;padding:2px 7px;border-radius:999px;white-space:nowrap;flex-shrink:0;}',
    '.batch-status-pending{background:var(--bg-subtle);color:var(--text-muted);}',
    '.batch-status-working{background:var(--brand-soft);color:var(--brand);}',
    '.batch-status-done{background:rgba(16,185,129,0.14);color:#059669;}',
    '.batch-status-error{background:rgba(239,68,68,0.14);color:#dc2626;}',
    '.batch-progress-wrap{display:flex;flex-direction:column;gap:4px;}',
    '.batch-progress-track{height:7px;border-radius:999px;background:var(--bg-subtle);border:1px solid var(--border);overflow:hidden;}',
    '.batch-progress-fill{height:100%;width:0%;background:var(--brand);transition:width .2s ease;}'
  ].join('');
  document.head.appendChild(style);

  /* =================== MARGINS & GRAYSCALE =================== */
  function applyMarginsPreset(preset, showNotice) {
    const normalized = preset === 'narrow' || preset === 'wide' ? preset : 'normal';
    currentMargins = normalized;
    document.body.setAttribute('data-page-margins', normalized);
    try { localStorage.setItem(STORAGE_MARGINS_KEY, normalized); } catch (_) {}
    const sel = $('batchMarginsSelect');
    if (sel && sel.value !== normalized) sel.value = normalized;
    if (typeof window.applyZoomLayout === 'function') {
      requestAnimationFrame(() => window.applyZoomLayout());
    }
    if (showNotice) {
      const label = normalized.charAt(0).toUpperCase() + normalized.slice(1);
      notify(`Page margins set to ${label}`);
    }
  }

  function applyGrayscaleState(enabled, showNotice) {
    grayscaleEnabled = !!enabled;
    document.body.classList.toggle('kaakitham-grayscale', grayscaleEnabled);
    try { localStorage.setItem(STORAGE_GRAYSCALE_KEY, grayscaleEnabled ? '1' : '0'); } catch (_) {}
    const chk = $('batchGrayscaleToggle');
    if (chk && chk.checked !== grayscaleEnabled) chk.checked = grayscaleEnabled;
    if (showNotice) {
      notify(grayscaleEnabled ? 'Grayscale Print / PDF enabled' : 'Grayscale Print / PDF disabled');
    }
  }

  function toggleGrayscaleMode() {
    applyGrayscaleState(!grayscaleEnabled, true);
  }

  function toGrayscaleCanvas(src) {
    if (!src || src.width <= 0 || src.height <= 0) return src;
    const out = document.createElement('canvas');
    out.width = src.width;
    out.height = src.height;
    const ctx = out.getContext('2d');
    if (!ctx) return src;

    if ('filter' in ctx) {
      ctx.filter = 'grayscale(100%)';
      ctx.drawImage(src, 0, 0);
      ctx.filter = 'none';
      return out;
    }

    ctx.drawImage(src, 0, 0);
    try {
      const imgData = ctx.getImageData(0, 0, out.width, out.height);
      const d = imgData.data;
      for (let i = 0; i < d.length; i += 4) {
        const lum = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
        d[i] = lum;
        d[i + 1] = lum;
        d[i + 2] = lum;
      }
      ctx.putImageData(imgData, 0, 0);
    } catch (_) {
      /* ignore tainted canvas */
    }
    return out;
  }

  function rotateCanvasIfNeeded(src, deg) {
    const mod = (((Number(deg) || 0) % 360) + 360) % 360;
    if (mod !== 90 && mod !== 180 && mod !== 270) return src;
    const out = document.createElement('canvas');
    const swap = mod === 90 || mod === 270;
    out.width = swap ? src.height : src.width;
    out.height = swap ? src.width : src.height;
    const ctx = out.getContext('2d');
    if (mod === 90) {
      ctx.translate(out.width, 0);
      ctx.rotate(Math.PI / 2);
    } else if (mod === 180) {
      ctx.translate(out.width, out.height);
      ctx.rotate(Math.PI);
    } else {
      ctx.translate(0, out.height);
      ctx.rotate(-Math.PI / 2);
    }
    ctx.drawImage(src, 0, 0);
    return out;
  }

  function canvasToPngBlob(canvas) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(blob => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode PNG image'));
      }, 'image/png');
    });
  }

  /* Wrap exportToPDF so Grayscale Mode applies to html2canvas captures cleanly */
  if (typeof window.exportToPDF === 'function') {
    const origExportToPDF = window.exportToPDF;
    window.exportToPDF = async function () {
      if (!grayscaleEnabled || typeof window.html2canvas !== 'function') {
        return origExportToPDF.apply(this, arguments);
      }
      const origH2C = window.html2canvas;
      window.html2canvas = async function () {
        const canvas = await origH2C.apply(this, arguments);
        return toGrayscaleCanvas(canvas);
      };
      try {
        return await origExportToPDF.apply(this, arguments);
      } finally {
        window.html2canvas = origH2C;
      }
    };
  }

  /* =================== 1. EXPORT PAGES AS IMAGES (.PNG / .ZIP) =================== */
  async function exportPagesAsImages() {
    const currentPages = getPagesList();
    if (!currentPages.length) {
      notify('Create or open a document first');
      return;
    }
    if (typeof window.html2canvas !== 'function') {
      notify('Image capture library (html2canvas) unavailable');
      return;
    }

    if (typeof clearFindMarks === 'function') clearFindMarks();
    if (typeof viewMode !== 'undefined' && viewMode !== 'editor' && typeof setViewMode === 'function') {
      setViewMode('editor');
      if (typeof renderPages === 'function') renderPages();
    }

    notify('Rendering page images...');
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

    const activeMarked = document.querySelector('#pagesWrapper .doc-page.active-page');
    if (activeMarked) activeMarked.classList.remove('active-page');
    const hadCapturing = document.body.classList.contains('kaakitham-capturing');
    const hadFormsCapturing = document.body.classList.contains('kaakitham-forms-capturing');
    document.body.classList.add('kaakitham-capturing', 'kaakitham-forms-capturing');

    const domPages = Array.from(document.querySelectorAll('#pagesWrapper .doc-page'));
    const hasRotated = currentPages.some(p => p && (((Number(p.rotation) || 0) % 360) + 360) % 360 !== 0);
    if (hasRotated) {
      domPages.forEach((card, idx) => {
        const p = currentPages[idx];
        const dims = (p && p.pdfBgWidth && p.pdfBgHeight)
          ? { width: Number(p.pdfBgWidth), height: Number(p.pdfBgHeight) }
          : (p && typeof window.getKaakithamPageDimensions === 'function'
              ? window.getKaakithamPageDimensions(p)
              : (p && p.isSlide ? { width: 960, height: 540 } : { width: 794, height: 1123 }));
        card.style.position = '';
        card.style.top = '';
        card.style.left = '';
        card.style.width = dims.width + 'px';
        card.style.height = dims.height + 'px';
        card.style.minHeight = dims.height + 'px';
        card.style.transformOrigin = '';
        card.style.transform = '';
      });
    }

    await raf2();

    try {
      const blobs = [];
      for (let i = 0; i < domPages.length; i++) {
        const el = domPages[i];
        const p = currentPages[i] || {};
        if (!el) continue;

        let canvas = await window.html2canvas(el, {
          scale: currentImageScale,
          useCORS: true,
          logging: false,
          scrollX: 0,
          scrollY: 0,
          backgroundColor: p.isSlide ? null : '#ffffff'
        });
        if (!canvas || canvas.width <= 0 || canvas.height <= 0) continue;

        if (p.rotation) {
          const rotCanvas = rotateCanvasIfNeeded(canvas, p.rotation);
          if (rotCanvas !== canvas) {
            canvas.width = 0;
            canvas.height = 0;
          }
          canvas = rotCanvas;
        }
        if (grayscaleEnabled) {
          const grayCanvas = toGrayscaleCanvas(canvas);
          if (grayCanvas !== canvas) {
            canvas.width = 0;
            canvas.height = 0;
          }
          canvas = grayCanvas;
        }

        const pngBlob = await canvasToPngBlob(canvas);
        canvas.width = 0;
        canvas.height = 0;
        blobs.push(pngBlob);
      }

      if (!blobs.length) {
        throw new Error('No pages captured');
      }

      const title = getDocTitle();
      if (blobs.length === 1) {
        downloadBlob(blobs[0], `${title}.png`);
        notify('Exported page image (.png)');
        return;
      }

      if (typeof window.JSZip !== 'function') {
        throw new Error('JSZip unavailable for ZIP packaging');
      }

      const zip = new window.JSZip();
      const pad = Math.max(2, String(blobs.length).length);
      blobs.forEach((blob, idx) => {
        zip.file(`page_${String(idx + 1).padStart(pad, '0')}.png`, blob);
      });

      const zipBlob = await zip.generateAsync({
        type: 'blob',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 }
      });
      downloadBlob(zipBlob, `${title}_images.zip`);
      notify(`Exported ${blobs.length} page images (.zip)`);
    } catch (err) {
      console.error('[Kaakitham Page Images]', err);
      notify(err && err.message ? err.message : 'Failed to export page images');
    } finally {
      if (!hadCapturing) document.body.classList.remove('kaakitham-capturing');
      if (!hadFormsCapturing) document.body.classList.remove('kaakitham-forms-capturing');
      if (activeMarked) activeMarked.classList.add('active-page');
      if (hasRotated && typeof window.renderPages === 'function') {
        window.renderPages();
      } else if (typeof window.applyZoomLayout === 'function') {
        window.applyZoomLayout();
      }
    }
  }

  /* =================== 2. BATCH CONVERT TOOL =================== */
  function loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error(`Unable to decode image ${file.name}`));
      };
      img.src = url;
    });
  }

  async function renderHtmlOffscreenToCanvases(html, isSlide, themeName) {
    if (typeof window.html2canvas !== 'function') {
      throw new Error('html2canvas unavailable');
    }

    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-99999px;top:0;z-index:-1;pointer-events:none;';
    const card = document.createElement('div');
    const themeCls = isSlide ? `slide-theme-${themeName || 'clean'}` : '';
    card.className = `doc-page ${isSlide ? 'ppt-slide' : ''} ${themeCls}`;
    card.style.boxShadow = 'none';
    card.style.margin = '0';
    if (!isSlide) {
      card.style.width = '794px';
      card.style.minHeight = '1123px';
      card.style.height = 'auto';
    }

    const ed = document.createElement('div');
    ed.className = 'page-editable';
    ed.innerHTML = html || '<p></p>';
    card.appendChild(ed);
    host.appendChild(card);
    document.body.appendChild(host);

    await Promise.all(Array.from(ed.querySelectorAll('img')).map(img => new Promise(resolve => {
      img.style.maxWidth = '100%';
      img.style.height = 'auto';
      if (img.complete && img.naturalWidth > 0) return resolve();
      const done = () => resolve();
      img.addEventListener('load', done, { once: true });
      img.addEventListener('error', done, { once: true });
      setTimeout(done, 1200);
    })));
    await raf2();

    try {
      let fullCanvas = await window.html2canvas(card, {
        scale: currentImageScale,
        useCORS: true,
        logging: false,
        scrollX: 0,
        scrollY: 0,
        backgroundColor: isSlide ? null : '#ffffff'
      });

      if (grayscaleEnabled) {
        const grayCanvas = toGrayscaleCanvas(fullCanvas);
        if (grayCanvas !== fullCanvas) {
          fullCanvas.width = 0;
          fullCanvas.height = 0;
        }
        fullCanvas = grayCanvas;
      }

      if (isSlide) {
        return [{ canvas: fullCanvas, isSlide: true }];
      }

      const pageH = Math.round(fullCanvas.width * (1123 / 794));
      if (fullCanvas.height <= pageH + 12) {
        return [{ canvas: fullCanvas, isSlide: false }];
      }

      const slices = [];
      let y = 0;
      while (y < fullCanvas.height) {
        const sliceH = Math.min(pageH, fullCanvas.height - y);
        const sliceCanvas = document.createElement('canvas');
        sliceCanvas.width = fullCanvas.width;
        sliceCanvas.height = pageH;
        const ctx = sliceCanvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
        ctx.drawImage(fullCanvas, 0, y, fullCanvas.width, sliceH, 0, 0, fullCanvas.width, sliceH);
        slices.push({ canvas: sliceCanvas, isSlide: false });
        y += sliceH;
      }
      fullCanvas.width = 0;
      fullCanvas.height = 0;
      return slices;
    } finally {
      host.remove();
    }
  }

  function parsePageRangeFilter(raw, totalPages) {
    const cleaned = String(raw || '').trim();
    if (!cleaned) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const chosen = new Set();
    const parts = cleaned.split(',').map(s => s.trim()).filter(Boolean);
    for (const part of parts) {
      const rangeMatch = part.match(/^(\d+)\s*-\s*(\d+)$/);
      if (rangeMatch) {
        const a = parseInt(rangeMatch[1], 10);
        const b = parseInt(rangeMatch[2], 10);
        const start = Math.max(1, Math.min(a, b));
        const end = Math.min(totalPages, Math.max(a, b));
        for (let p = start; p <= end; p++) chosen.add(p);
      } else if (/^\d+$/.test(part)) {
        const num = parseInt(part, 10);
        if (num >= 1 && num <= totalPages) chosen.add(num);
      } else {
        throw new Error(`Invalid page range "${cleaned}"`);
      }
    }
    const sorted = Array.from(chosen).sort((a, b) => a - b);
    if (!sorted.length) {
      throw new Error(`Page range "${cleaned}" out of bounds (1-${totalPages})`);
    }
    return sorted;
  }

  async function renderFileToCanvases(file, pageRangeStr = '') {
    const lower = file.name.toLowerCase();

    if (file.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(lower)) {
      parsePageRangeFilter(pageRangeStr, 1);
      const img = await loadImageFromFile(file);
      let c = document.createElement('canvas');
      c.width = img.naturalWidth || 800;
      c.height = img.naturalHeight || 600;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      if (grayscaleEnabled) c = toGrayscaleCanvas(c);
      return [{ canvas: c, isSlide: c.width > c.height, customPt: [c.width, c.height] }];
    }

    if (lower.endsWith('.pdf')) {
      if (typeof pdfjsLib === 'undefined') throw new Error('PDF.js unavailable');
      const buf = await file.arrayBuffer();
      const pdfDoc = await pdfjsLib.getDocument({ data: buf }).promise;
      const pagesOut = [];
      try {
        const selectedNums = parsePageRangeFilter(pageRangeStr, pdfDoc.numPages);
        for (const pNum of selectedNums) {
          const page = await pdfDoc.getPage(pNum);
          const vp = page.getViewport({ scale: currentImageScale });
          let c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(vp.width));
          c.height = Math.max(1, Math.round(vp.height));
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, c.width, c.height);
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
          if (grayscaleEnabled) {
            const gray = toGrayscaleCanvas(c);
            if (gray !== c) {
              c.width = 0;
              c.height = 0;
            }
            c = gray;
          }
          pagesOut.push({ canvas: c, isSlide: vp.width > vp.height, customPt: [vp.width, vp.height] });
        }
      } finally {
        if (pdfDoc && typeof pdfDoc.destroy === 'function') {
          await pdfDoc.destroy().catch(() => {});
        }
      }
      return pagesOut;
    }

    if (lower.endsWith('.docx')) {
      if (typeof mammoth === 'undefined') throw new Error('Mammoth (.docx) parser unavailable');
      const buf = await file.arrayBuffer();
      const res = await mammoth.convertToHtml({ arrayBuffer: buf });
      const allSlices = await renderHtmlOffscreenToCanvases(res.value || `<p>${escapeStr(file.name)}</p>`, false, 'clean');
      if (!String(pageRangeStr || '').trim()) return allSlices;
      const keep = new Set(parsePageRangeFilter(pageRangeStr, allSlices.length));
      return allSlices.filter((slice, idx) => {
        if (keep.has(idx + 1)) return true;
        if (slice && slice.canvas) { slice.canvas.width = 0; slice.canvas.height = 0; }
        return false;
      });
    }

    if (lower.endsWith('.pptx')) {
      let slides = null;
      if (typeof extractPagesFromFile === 'function') {
        slides = await extractPagesFromFile(file);
      } else {
        throw new Error('PPTX parser unavailable');
      }
      const selectedNums = parsePageRangeFilter(pageRangeStr, slides.length);
      const out = [];
      for (const sNum of selectedNums) {
        const s = slides[sNum - 1];
        if (!s) continue;
        const rendered = await renderHtmlOffscreenToCanvases(s.html, true, s.theme || 'clean');
        out.push(...rendered);
      }
      return out;
    }

    throw new Error('Unsupported format');
  }

  function appendRenderedPagesToJsPdf(existingPdf, renderedPages) {
    if (!window.jspdf || typeof window.jspdf.jsPDF !== 'function') {
      throw new Error('jsPDF library unavailable');
    }
    const { jsPDF } = window.jspdf;
    let pdf = existingPdf || null;

    renderedPages.forEach(item => {
      const c = item.canvas;
      if (!c || c.width <= 0 || c.height <= 0) return;
      const orient = item.customPt
        ? (item.customPt[0] > item.customPt[1] ? 'l' : 'p')
        : (item.isSlide ? 'l' : 'p');
      const format = item.customPt
        ? item.customPt
        : (item.isSlide ? [960, 540] : 'a4');

      if (!pdf) {
        pdf = new jsPDF({ orientation: orient, unit: 'pt', format });
      } else {
        pdf.addPage(format, orient);
      }

      const w = pdf.internal.pageSize.getWidth();
      const h = pdf.internal.pageSize.getHeight();
      const ratio = Math.min(w / c.width, h / c.height);
      const dw = Math.max(1, +(c.width * ratio).toFixed(2));
      const dh = Math.max(1, +(c.height * ratio).toFixed(2));
      const x = Math.max(0, +((w - dw) / 2).toFixed(2));
      const y = Math.max(0, +((h - dh) / 2).toFixed(2));
      pdf.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', x, y, dw, dh);
      c.width = 0;
      c.height = 0;
    });
    return pdf;
  }

  function buildPdfBlobFromRenderedPages(renderedPages) {
    const pdf = appendRenderedPagesToJsPdf(null, renderedPages);
    if (!pdf) throw new Error('No pages rendered');
    return pdf.output('blob');
  }

  async function convertFilesToPdfBlob(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) throw new Error('Choose at least one file to convert');
    const renderedPages = [];
    for (const file of files) {
      renderedPages.push(...await renderFileToCanvases(file));
    }
    return buildPdfBlobFromRenderedPages(renderedPages);
  }

  async function convertFileToPngZip(file) {
    if (!file) throw new Error('Choose a PDF to convert');
    if (!/\.pdf$/i.test(file.name)) throw new Error('Choose a PDF to convert');
    if (typeof window.JSZip !== 'function') throw new Error('JSZip unavailable for PNG packaging');
    const renderedPages = await renderFileToCanvases(file);
    if (!renderedPages.length) throw new Error('No pages rendered from this PDF');

    const zip = new window.JSZip();
    const pad = Math.max(2, String(renderedPages.length).length);
    for (let index = 0; index < renderedPages.length; index++) {
      const c = renderedPages[index].canvas;
      const blob = await canvasToPngBlob(c);
      c.width = 0;
      c.height = 0;
      zip.file(`page_${String(index + 1).padStart(pad, '0')}.png`, blob);
    }
    return zip.generateAsync({
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 }
    });
  }

  function uniqueZipEntryName(usedSet, desiredName) {
    if (!usedSet.has(desiredName)) {
      usedSet.add(desiredName);
      return desiredName;
    }
    const dot = desiredName.lastIndexOf('.');
    const base = dot >= 0 ? desiredName.slice(0, dot) : desiredName;
    const ext = dot >= 0 ? desiredName.slice(dot) : '';
    let n = 2;
    while (usedSet.has(`${base}_${n}${ext}`)) n++;
    const candidate = `${base}_${n}${ext}`;
    usedSet.add(candidate);
    return candidate;
  }

  function renderBatchQueue() {
    const list = $('batchQueueList');
    const startBtn = $('batchStartBtn');
    const clearBtn = $('batchClearBtn');
    if (!list) return;

    list.innerHTML = '';
    if (startBtn) startBtn.disabled = batchRunning || batchQueue.length === 0;
    if (clearBtn) clearBtn.disabled = batchRunning || batchQueue.length === 0;

    if (batchQueue.length === 0) {
      list.innerHTML = '<div style="font-size:0.76rem;color:var(--text-muted);text-align:center;padding:10px;">No files queued yet.</div>';
      return;
    }

    batchQueue.forEach(item => {
      const ext = (item.file.name.split('.').pop() || '').toLowerCase();
      const pillCls = ext === 'docx' ? 'pill-word' : ext === 'pdf' ? 'pill-pdf' : ext === 'pptx' ? 'pill-ppt' : 'pill-img';
      const statusCls = `batch-status batch-status-${item.status}`;
      const statusLabel = item.detail || (
        item.status === 'pending' ? 'Pending'
          : item.status === 'working' ? 'Converting…'
            : item.status === 'done' ? 'Done' : 'Error'
      );

      const row = document.createElement('div');
      row.className = 'batch-item';
      const isMultiPage = /\.(pdf|docx|pptx)$/i.test(item.file.name);
      row.innerHTML = `
        <div class="batch-item-meta">
          <span class="file-pill ${pillCls}">${escapeStr(ext || 'file')}</span>
          <span class="batch-item-name" title="${escapeStr(item.file.name)}">${escapeStr(item.file.name)}</span>
          <span class="mono" style="font-size:0.68rem;color:var(--text-muted);">${escapeStr(fmtSize(item.file.size))}</span>
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
          ${isMultiPage ? `<input type="text" class="input-sm batch-range-input" data-range-id="${item.id}" value="${escapeStr(item.pageRange || '')}" placeholder="Pages: all" title="Optional page filter (e.g. 1-3,5)" aria-label="Page range filter for ${escapeStr(item.file.name)}" ${batchRunning ? 'disabled' : ''} />` : ''}
          <span class="${statusCls}">${escapeStr(statusLabel)}</span>
          <button type="button" class="tool-btn" data-remove-id="${item.id}" style="height:24px;color:var(--danger);" ${batchRunning ? 'disabled' : ''} aria-label="Remove">✕</button>
        </div>
      `;
      const rangeInp = row.querySelector('[data-range-id]');
      if (rangeInp) {
        rangeInp.addEventListener('input', () => {
          item.pageRange = rangeInp.value;
        });
      }
      const rmBtn = row.querySelector('[data-remove-id]');
      if (rmBtn) {
        rmBtn.addEventListener('click', () => {
          if (batchRunning) return;
          batchQueue = batchQueue.filter(q => q.id !== item.id);
          renderBatchQueue();
        });
      }
      list.appendChild(row);
    });
  }

  function addBatchFiles(fileList) {
    const allowed = /\.(docx|pptx|pdf|png|jpe?g|webp)$/i;
    let added = 0;
    for (const f of fileList) {
      if (allowed.test(f.name) || (f.type && f.type.startsWith('image/'))) {
        batchQueue.push({
          id: ++batchItemSeq,
          file: f,
          pageRange: '',
          status: 'pending',
          detail: ''
        });
        added++;
      }
    }
    if (added === 0 && fileList && fileList.length > 0) {
      notify('Supported batch files: .docx, .pptx, .pdf, .png, .jpg, .webp');
    }
    renderBatchQueue();
  }

  async function runBatchConversion() {
    if (batchRunning || batchQueue.length === 0) return;
    const target = ($('batchTargetSelect') && $('batchTargetSelect').value) || 'pdf';
    if (target !== 'merged-pdf' && typeof window.JSZip !== 'function') {
      notify('JSZip unavailable');
      return;
    }

    batchRunning = true;
    batchCancelRequested = false;

    const progressWrap = $('batchProgressWrap');
    const progressFill = $('batchProgressFill');
    const progressText = $('batchProgressText');
    if (progressWrap) progressWrap.hidden = false;

    const zip = target !== 'merged-pdf' ? new window.JSZip() : null;
    let mergedJsPdf = null;
    let mergedPdfLibDoc = null;
    const canUsePdfLibMerge = target === 'merged-pdf' && !grayscaleEnabled && window.PDFLib && typeof window.PDFLib.PDFDocument?.create === 'function';
    const usedNames = new Set();
    let successCount = 0;
    let errorCount = 0;

    batchQueue.forEach(item => {
      item.status = 'pending';
      item.detail = '';
    });
    renderBatchQueue();

    for (let i = 0; i < batchQueue.length; i++) {
      if (batchCancelRequested) break;
      const item = batchQueue[i];
      item.status = 'working';
      item.detail = 'Converting…';
      renderBatchQueue();

      if (progressText) {
        progressText.textContent = `Processing ${i + 1} / ${batchQueue.length}: ${item.file.name}`;
      }
      if (progressFill) {
        progressFill.style.width = `${Math.round((i / batchQueue.length) * 100)}%`;
      }

      try {
        const baseName = item.file.name.replace(/\.[^/.]+$/, '').replace(/[\\/:*?"<>|]/g, '_') || `file_${i + 1}`;
        const lower = item.file.name.toLowerCase();
        const rangeStr = String(item.pageRange || '').trim();

        if (target === 'merged-pdf') {
          if (canUsePdfLibMerge && lower.endsWith('.pdf')) {
            if (!mergedPdfLibDoc) mergedPdfLibDoc = await window.PDFLib.PDFDocument.create();
            const srcBuf = await item.file.arrayBuffer();
            const srcDoc = await window.PDFLib.PDFDocument.load(srcBuf, { ignoreEncryption: true });
            const indices = parsePageRangeFilter(rangeStr, srcDoc.getPageCount()).map(n => n - 1);
            const copied = await mergedPdfLibDoc.copyPages(srcDoc, indices);
            copied.forEach(p => mergedPdfLibDoc.addPage(p));
            item.status = 'done';
            item.detail = `${indices.length}p merged`;
            successCount++;
          } else {
            const rendered = await renderFileToCanvases(item.file, rangeStr);
            if (canUsePdfLibMerge) {
              if (!mergedPdfLibDoc) mergedPdfLibDoc = await window.PDFLib.PDFDocument.create();
              for (const rItem of rendered) {
                const c = rItem.canvas;
                if (!c || c.width <= 0 || c.height <= 0) continue;
                const jpgDataUrl = c.toDataURL('image/jpeg', 0.92);
                const bin = atob(jpgDataUrl.slice(jpgDataUrl.indexOf(',') + 1));
                const jpgBytes = new Uint8Array(bin.length);
                for (let b = 0; b < bin.length; b++) jpgBytes[b] = bin.charCodeAt(b);
                const jpgImg = await mergedPdfLibDoc.embedJpg(jpgBytes);
                const ptW = rItem.customPt ? rItem.customPt[0] * 0.75 : (rItem.isSlide ? 960 : 595.28);
                const ptH = rItem.customPt ? rItem.customPt[1] * 0.75 : (rItem.isSlide ? 540 : 841.89);
                const page = mergedPdfLibDoc.addPage([ptW, ptH]);
                const ratio = Math.min(ptW / c.width, ptH / c.height);
                const dw = Math.max(1, c.width * ratio);
                const dh = Math.max(1, c.height * ratio);
                const dx = Math.max(0, (ptW - dw) / 2);
                const dy = Math.max(0, (ptH - dh) / 2);
                page.drawImage(jpgImg, { x: dx, y: dy, width: dw, height: dh });
                c.width = 0;
                c.height = 0;
              }
            } else {
              mergedJsPdf = appendRenderedPagesToJsPdf(mergedJsPdf, rendered);
            }
            item.status = 'done';
            item.detail = `${rendered.length}p merged`;
            successCount++;
          }
        } else if (target === 'pdf' && lower.endsWith('.pdf') && !grayscaleEnabled && !rangeStr) {
          const rawBuf = await item.file.arrayBuffer();
          zip.file(uniqueZipEntryName(usedNames, `${baseName}.pdf`), rawBuf);
          item.status = 'done';
          item.detail = 'PDF ready';
          successCount++;
        } else {
          const rendered = await renderFileToCanvases(item.file, rangeStr);
          if (target === 'pdf') {
            const pdfBlob = buildPdfBlobFromRenderedPages(rendered);
            zip.file(uniqueZipEntryName(usedNames, `${baseName}.pdf`), pdfBlob);
            item.status = 'done';
            item.detail = `${rendered.length}p PDF`;
            successCount++;
          } else {
            const pad = Math.max(2, String(rendered.length).length);
            for (let pIdx = 0; pIdx < rendered.length; pIdx++) {
              const c = rendered[pIdx].canvas;
              const pngBlob = await canvasToPngBlob(c);
              c.width = 0;
              c.height = 0;
              const entryName = rendered.length === 1
                ? `${baseName}.png`
                : `${baseName}_page_${String(pIdx + 1).padStart(pad, '0')}.png`;
              zip.file(uniqueZipEntryName(usedNames, entryName), pngBlob);
            }
            item.status = 'done';
            item.detail = `${rendered.length} PNG`;
            successCount++;
          }
        }
      } catch (err) {
        console.error('[Kaakitham Batch Convert]', item.file.name, err);
        item.status = 'error';
        item.detail = (err && err.message) ? err.message.slice(0, 28) : 'Failed';
        errorCount++;
      }

      renderBatchQueue();
      if (progressFill) {
        progressFill.style.width = `${Math.round(((i + 1) / batchQueue.length) * 100)}%`;
      }
    }

    if (batchCancelRequested) {
      if (progressText) progressText.textContent = 'Cancelled.';
    } else if (successCount > 0) {
      if (target === 'merged-pdf') {
        if (progressText) progressText.textContent = 'Finalizing merged PDF…';
        try {
          let mergedBlob = null;
          if (mergedPdfLibDoc && mergedPdfLibDoc.getPageCount() > 0) {
            const bytes = await mergedPdfLibDoc.save();
            mergedBlob = new Blob([bytes], { type: 'application/pdf' });
          } else if (mergedJsPdf) {
            mergedBlob = mergedJsPdf.output('blob');
          }
          if (!mergedBlob) throw new Error('No pages merged');
          downloadBlob(mergedBlob, 'Kaakitham_Batch_Merged.pdf');
          if (progressText) {
            progressText.textContent = `Done: merged ${successCount} file(s)${errorCount ? `, ${errorCount} failed` : ''}`;
          }
          notify(`Merged ${successCount} file(s) into single PDF`);
        } catch (mergeErr) {
          console.error(mergeErr);
          notify('Failed to build merged PDF');
        }
      } else {
        if (progressText) progressText.textContent = 'Packaging ZIP archive…';
        try {
          const zipBlob = await zip.generateAsync({
            type: 'blob',
            compression: 'DEFLATE',
            compressionOptions: { level: 6 }
          });
          const zipName = target === 'pdf' ? 'Kaakitham_Batch_PDFs.zip' : 'Kaakitham_Batch_Images.zip';
          downloadBlob(zipBlob, zipName);
          if (progressText) {
            progressText.textContent = `Done: ${successCount} converted${errorCount ? `, ${errorCount} failed` : ''}`;
          }
          notify(`Batch converted ${successCount} file(s)`);
        } catch (zipErr) {
          console.error(zipErr);
          notify('Failed to build batch ZIP');
        }
      }
    } else if (successCount === 0 && !batchCancelRequested) {
      if (progressText) progressText.textContent = 'No files succeeded.';
      notify('Batch conversion failed');
    }

    batchRunning = false;
    renderBatchQueue();
  }

  function ensureBatchModal() {
    if ($('batchModal')) return;
    const m = document.createElement('div');
    m.className = 'modal-backdrop';
    m.id = 'batchModal';
    m.setAttribute('role', 'dialog');
    m.setAttribute('aria-modal', 'true');
    m.setAttribute('aria-label', 'Batch Convert Files');
    m.innerHTML =
      '<div class="modal-card batch-modal-card">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;">' +
      '<strong>Batch Convert Files</strong>' +
      '<button type="button" class="tool-btn" id="batchCloseBtn" aria-label="Close">✕</button>' +
      '</div>' +
      '<input type="file" id="batchFilesInput" multiple accept=".docx,.pptx,.pdf,.png,.jpg,.jpeg,.webp,image/*" hidden />' +
      '<div class="batch-dropzone" id="batchDropzone">' +
      '<div style="font-weight:700;font-size:0.86rem;color:var(--text-main);">Click to choose files or drag &amp; drop here</div>' +
      '<div style="font-size:0.74rem;color:var(--text-muted);margin-top:3px;">Supports .DOCX, .PPTX, .PDF, .PNG, .JPG, .WEBP</div>' +
      '</div>' +
      '<div class="batch-row">' +
      '<label for="batchTargetSelect">Target Output</label>' +
      '<select class="input-sm" id="batchTargetSelect" style="min-width:210px;">' +
      '<option value="pdf">Convert all to PDF (ZIP)</option>' +
      '<option value="merged-pdf">Merge all into single PDF</option>' +
      '<option value="png">Convert all to PNG (ZIP)</option>' +
      '</select>' +
      '</div>' +
      '<div class="batch-queue" id="batchQueueList"></div>' +
      '<div class="batch-progress-wrap" id="batchProgressWrap" hidden>' +
      '<div style="display:flex;justify-content:space-between;font-size:0.72rem;color:var(--text-muted);"><span id="batchProgressText">Ready</span></div>' +
      '<div class="batch-progress-track"><div class="batch-progress-fill" id="batchProgressFill"></div></div>' +
      '</div>' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">' +
      '<button type="button" class="btn" id="batchClearBtn">Clear Queue</button>' +
      '<div style="display:flex;gap:8px;">' +
      '<button type="button" class="btn" id="batchCancelBtn">Close</button>' +
      '<button type="button" class="btn btn-primary" id="batchStartBtn">Convert &amp; Download</button>' +
      '</div>' +
      '</div>' +
      '</div>';

    document.body.appendChild(m);

    const closeModal = () => {
      if (batchRunning) {
        batchCancelRequested = true;
      }
      m.classList.remove('open');
    };

    $('batchCloseBtn').addEventListener('click', closeModal);
    $('batchCancelBtn').addEventListener('click', closeModal);
    m.addEventListener('click', e => { if (e.target === m) closeModal(); });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && m.classList.contains('open')) closeModal();
    });

    const dz = $('batchDropzone');
    const inp = $('batchFilesInput');
    dz.addEventListener('click', () => { if (!batchRunning) inp.click(); });
    inp.addEventListener('change', () => {
      if (inp.files && inp.files.length) addBatchFiles(inp.files);
      inp.value = '';
    });

    dz.addEventListener('dragover', e => {
      e.preventDefault();
      dz.classList.add('dragover');
    });
    dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
    dz.addEventListener('drop', e => {
      e.preventDefault();
      dz.classList.remove('dragover');
      if (!batchRunning && e.dataTransfer && e.dataTransfer.files) {
        addBatchFiles(e.dataTransfer.files);
      }
    });

    $('batchClearBtn').addEventListener('click', () => {
      if (batchRunning) return;
      batchQueue = [];
      if ($('batchProgressWrap')) $('batchProgressWrap').hidden = true;
      renderBatchQueue();
    });

    $('batchStartBtn').addEventListener('click', runBatchConversion);
  }

  function openBatchModal() {
    if (typeof closeAllDrawers === 'function') closeAllDrawers();
    ensureBatchModal();
    renderBatchQueue();
    $('batchModal').classList.add('open');
  }

  /* =================== UI WIRING: #exportMenu, #rightSidebar, Ctrl+K =================== */
  function mountExportMenuItem() {
    const menu = $('exportMenu');
    if (!menu || $('imagesExportMenuItem')) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'imagesExportMenuItem';
    btn.className = 'dropdown-item';
    btn.innerHTML = '<span>Page Images (.zip)</span><span class="dropdown-ext">.png/.zip</span>';
    btn.addEventListener('click', () => {
      if (typeof closeExportMenu === 'function') closeExportMenu();
      exportPagesAsImages();
    });
    menu.appendChild(btn);
  }

  function mountSidebarSection() {
    const side = $('rightSidebar');
    if (!side || $('batchSidebarSection')) return;

    const sec = document.createElement('div');
    sec.className = 'right-section';
    sec.id = 'batchSidebarSection';
    sec.innerHTML =
      '<div class="sidebar-heading">Batch &amp; Print Tools</div>' +
      '<div class="inspector-box">' +
      '<button type="button" class="btn btn-sm" style="justify-content:center;" id="batchOpenModalBtn">Batch Convert Files…</button>' +
      '<button type="button" class="btn btn-sm" style="justify-content:center;" id="batchExportImagesBtn">Export Page Images (.zip)</button>' +
      '<div class="batch-box">' +
      '<div class="batch-row">' +
      '<label for="batchImageScaleSelect">Image Quality</label>' +
      '<select class="input-sm" id="batchImageScaleSelect" aria-label="Image Resolution">' +
      '<option value="1.5">Standard (1.5x)</option>' +
      '<option value="2.2">HD (2.2x)</option>' +
      '<option value="1">Web (1.0x)</option>' +
      '</select>' +
      '</div>' +
      '<div class="batch-row">' +
      '<label for="batchMarginsSelect">Page Margins</label>' +
      '<select class="input-sm" id="batchMarginsSelect" aria-label="Page Margins">' +
      '<option value="normal">Normal</option>' +
      '<option value="narrow">Narrow</option>' +
      '<option value="wide">Wide</option>' +
      '</select>' +
      '</div>' +
      '<label class="batch-check"><input type="checkbox" id="batchGrayscaleToggle" /> Grayscale Print / PDF</label>' +
      '</div>' +
      '</div>';

    const zoomSection = Array.from(side.querySelectorAll('.right-section'))
      .find(el => el.querySelector('#zoomLabel')) || side.lastElementChild;
    side.insertBefore(sec, zoomSection);

    $('batchOpenModalBtn').addEventListener('click', openBatchModal);
    $('batchExportImagesBtn').addEventListener('click', exportPagesAsImages);

    const scaleSel = $('batchImageScaleSelect');
    scaleSel.value = String(currentImageScale);
    scaleSel.addEventListener('change', () => applyImageScale(scaleSel.value, true));

    const marginsSel = $('batchMarginsSelect');
    marginsSel.value = currentMargins;
    marginsSel.addEventListener('change', () => applyMarginsPreset(marginsSel.value, true));

    const grayChk = $('batchGrayscaleToggle');
    grayChk.checked = grayscaleEnabled;
    grayChk.addEventListener('change', () => applyGrayscaleState(grayChk.checked, true));
  }

  const prevBuildPaletteCommands = window.buildPaletteCommands;
  window.buildPaletteCommands = function () {
    if (typeof prevBuildPaletteCommands === 'function') {
      prevBuildPaletteCommands.apply(this, arguments);
    }
    if (typeof paletteItems !== 'undefined' && Array.isArray(paletteItems)) {
      const additions = [
        { label: 'Export Page Images (.zip / .png)', kbd: '', run: () => exportPagesAsImages() },
        { label: 'Batch Convert Files…', kbd: '', run: () => openBatchModal() },
        { label: 'Image Resolution: Standard (1.5x)', kbd: '', run: () => applyImageScale(1.5, true) },
        { label: 'Image Resolution: HD (2.2x)', kbd: '', run: () => applyImageScale(2.2, true) },
        { label: 'Image Resolution: Web (1.0x)', kbd: '', run: () => applyImageScale(1, true) },
        { label: 'Page Margins: Normal', kbd: '', run: () => applyMarginsPreset('normal', true) },
        { label: 'Page Margins: Narrow', kbd: '', run: () => applyMarginsPreset('narrow', true) },
        { label: 'Page Margins: Wide', kbd: '', run: () => applyMarginsPreset('wide', true) },
        { label: 'Toggle Grayscale Print / PDF', kbd: '', run: () => toggleGrayscaleMode() }
      ];
      additions.forEach(cmd => {
        if (!paletteItems.some(item => item && item.label === cmd.label)) {
          paletteItems.push(cmd);
        }
      });
    }
  };

  window.exportPagesAsImages = exportPagesAsImages;
  window.openBatchConvertModal = openBatchModal;
  window.convertFilesToPdfBlob = convertFilesToPdfBlob;
  window.convertFileToPngZip = convertFileToPngZip;

  function init() {
    applyImageScale(currentImageScale, false);
    applyMarginsPreset(currentMargins, false);
    applyGrayscaleState(grayscaleEnabled, false);
    mountExportMenuItem();
    mountSidebarSection();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
