/*!
 * Kaakitham Offline PDF & Image OCR Studio (kaakitham-pdf-ocr.js) — Milestone 3
 *   1. Offline Multi-Language OCR (Tesseract.js v5 — cached in browser IndexedDB):
 *      - Supports English, Tamil, Hindi, Telugu, Malayalam, Kannada, and bilingual
 *        combos (English + Tamil, English + Hindi).
 *      - Works on both scanned PDFs and direct image uploads (PNG/JPG/WebP).
 *   2. Drag-to-Select Area OCR:
 *      - Draw a box over any region of a PDF page (tables, stamps, totals, paragraphs)
 *        to crop at high DPI and extract text instantly.
 *   3. Export Searchable PDF:
 *      - Embeds an invisible selectable text layer (word-level bounding boxes via pdf-lib)
 *        over scanned pages so Ctrl+F search and copy-paste work in any PDF reader.
 *   100% client-side, zero file uploads.
 */
(function (global) {
  'use strict';

  if (global.__kaakithamPdfOcrLoaded) return;
  global.__kaakithamPdfOcrLoaded = true;

  const TESSERACT_CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';

  const LANGUAGES = [
    { code: 'eng', label: 'English' },
    { code: 'eng+tam', label: 'English + Tamil' },
    { code: 'tam', label: 'Tamil Only' },
    { code: 'eng+hin', label: 'English + Hindi' },
    { code: 'hin', label: 'Hindi Only' },
    { code: 'eng+tel', label: 'English + Telugu' },
    { code: 'eng+mal', label: 'English + Malayalam' },
    { code: 'eng+kan', label: 'English + Kannada' }
  ];

  const state = {
    mode: 'full', // 'full' | 'area' | 'searchable'
    sourceType: null, // 'pdf' | 'image'
    pdfBytes: null,
    pdfDoc: null,
    imgEl: null,
    fileName: '',
    numPages: 0,
    page: 1,
    lang: 'eng',
    scope: 'current', // 'current' | 'all'
    dpiScale: 2.2,
    areaBox: null, // { x, y, w, h } normalized 0..1
    busy: false,
    progress: 0,
    status: '',
    extractedText: '',
    lastWordsByPage: {}, // { [pageNum]: { width, height, words: [{ text, bbox }] } }
    confidence: null
  };

  let modalEl = null;
  let dragStart = null;
  let tesseractLoadPromise = null;

  // =========================================================================
  // 1. STYLES
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('kk-pdfocr-styles')) return;
    const style = document.createElement('style');
    style.id = 'kk-pdfocr-styles';
    style.textContent = `
      #kk-pdfocr-modal {
        position: fixed; inset: 0; z-index: 999997;
        background: rgba(15, 23, 42, 0.78); backdrop-filter: blur(6px);
        display: none; align-items: center; justify-content: center;
        padding: 14px; font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
      }
      #kk-pdfocr-modal.open { display: flex; }
      .kk-oc-dialog {
        width: min(1240px, 97vw); max-height: 94vh;
        background: #ffffff; border-radius: 18px; overflow: hidden;
        box-shadow: 0 28px 84px rgba(2, 6, 23, 0.5);
        display: flex; flex-direction: column; color: #0f172a;
      }
      .kk-oc-head {
        display: flex; align-items: center; justify-content: space-between;
        padding: 13px 20px; background: linear-gradient(135deg, #0f172a, #065f46);
        color: #f8fafc; gap: 10px; flex-wrap: wrap;
      }
      .kk-oc-title { font-size: 16px; font-weight: 800; display: flex; align-items: center; gap: 8px; }
      .kk-oc-tabs { display: flex; gap: 6px; background: rgba(255,255,255,0.12); padding: 4px; border-radius: 10px; flex-wrap: wrap; }
      .kk-oc-tab {
        border: none; background: transparent; color: #cbd5e1; padding: 7px 13px;
        border-radius: 7px; font-size: 12.5px; font-weight: 700; cursor: pointer;
      }
      .kk-oc-tab.active { background: #10b981; color: #fff; box-shadow: 0 2px 10px rgba(16,185,129,0.45); }
      .kk-oc-close {
        border: none; background: rgba(255,255,255,0.14); color: #fff;
        width: 32px; height: 32px; border-radius: 8px; font-size: 18px; cursor: pointer;
      }
      .kk-oc-close:hover { background: #ef4444; }
      .kk-oc-body {
        display: grid; grid-template-columns: 350px 1fr; flex: 1; min-height: 0; overflow: hidden;
      }
      @media (max-width: 900px) {
        .kk-oc-body { grid-template-columns: 1fr; overflow-y: auto; }
      }
      .kk-oc-side {
        padding: 15px; overflow-y: auto; border-right: 1px solid #e2e8f0;
        background: #f8fafc; display: flex; flex-direction: column; gap: 11px;
      }
      .kk-oc-stage {
        padding: 16px; overflow: auto; background: #cbd5e1;
        display: flex; flex-direction: column; align-items: center; gap: 12px;
      }
      .kk-oc-card {
        background: #fff; border: 1px solid #e2e8f0; border-radius: 12px;
        padding: 11px 12px; display: flex; flex-direction: column; gap: 8px;
      }
      .kk-oc-card-title { font-size: 11.5px; font-weight: 800; color: #1e293b; text-transform: uppercase; letter-spacing: 0.4px; }
      .kk-oc-field { display: flex; flex-direction: column; gap: 4px; }
      .kk-oc-field label { font-size: 11.5px; font-weight: 700; color: #334155; }
      .kk-oc-field select {
        width: 100%; box-sizing: border-box; padding: 7px 9px;
        border: 1px solid #cbd5e1; border-radius: 8px; font-size: 12.5px; background: #fff; color: #0f172a;
      }
      .kk-oc-drop {
        border: 2px dashed #94a3b8; border-radius: 12px; padding: 14px;
        text-align: center; cursor: pointer; background: #fff; transition: 0.15s;
      }
      .kk-oc-drop:hover { border-color: #10b981; background: #ecfdf5; }
      .kk-oc-btn {
        border: none; border-radius: 9px; padding: 9px 13px; font-size: 12.5px;
        font-weight: 700; cursor: pointer; display: inline-flex; align-items: center;
        justify-content: center; gap: 6px;
      }
      .kk-oc-btn:disabled { opacity: 0.55; cursor: not-allowed; }
      .kk-oc-btn-primary { background: linear-gradient(135deg, #10b981, #059669); color: #fff; }
      .kk-oc-btn-dark { background: #0f172a; color: #fff; }
      .kk-oc-btn-soft { background: #e2e8f0; color: #0f172a; }
      .kk-oc-row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .kk-oc-progress-wrap {
        background: #e2e8f0; border-radius: 999px; height: 8px; overflow: hidden;
      }
      .kk-oc-progress-bar {
        height: 100%; background: linear-gradient(90deg, #10b981, #34d399);
        transition: width 0.15s ease;
      }
      .kk-oc-status {
        font-size: 12px; padding: 8px 10px; border-radius: 8px;
        background: #ecfdf5; color: #065f46; font-weight: 600;
      }
      .kk-oc-textarea {
        width: 100%; box-sizing: border-box; min-height: 165px; resize: vertical;
        padding: 10px; border: 1px solid #cbd5e1; border-radius: 9px;
        font-family: "Segoe UI", "Nirmala UI", system-ui, sans-serif;
        font-size: 12.5px; line-height: 1.5; color: #0f172a; background: #fff;
      }
      .kk-oc-pager {
        display: flex; align-items: center; gap: 8px; background: #0f172a;
        color: #fff; padding: 6px 12px; border-radius: 999px; font-size: 12px; font-weight: 700;
      }
      .kk-oc-pager button {
        border: none; background: rgba(255,255,255,0.18); color: #fff;
        padding: 4px 10px; border-radius: 999px; cursor: pointer; font-weight: 700;
      }
      .kk-oc-canvas-wrap {
        position: relative; background: #fff;
        box-shadow: 0 12px 36px rgba(15, 23, 42, 0.25);
        border-radius: 6px; overflow: hidden; line-height: 0; user-select: none;
      }
      .kk-oc-canvas-wrap.area-mode { cursor: crosshair; }
      .kk-oc-canvas-wrap canvas { display: block; max-width: 100%; height: auto; }
      .kk-oc-sel-rect {
        position: absolute; border: 2px solid #059669;
        background: rgba(16, 185, 129, 0.18); pointer-events: none;
        box-shadow: 0 0 0 9999px rgba(15, 23, 42, 0.28);
      }
      .kk-oc-empty {
        background: #fff; border-radius: 14px; padding: 34px 28px;
        text-align: center; max-width: 460px; box-shadow: 0 8px 24px rgba(15, 23, 42, 0.12);
      }
    `;
    document.head.appendChild(style);
  }

  // =========================================================================
  // 2. LAZY LOADERS & HELPERS
  // =========================================================================
  function getPdfJs() {
    return global.pdfjsLib || global['pdfjs-dist/build/pdf'] || null;
  }

  function ensureTesseract() {
    if (global.Tesseract && typeof global.Tesseract.createWorker === 'function') {
      return Promise.resolve(global.Tesseract);
    }
    if (tesseractLoadPromise) return tesseractLoadPromise;
    tesseractLoadPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = TESSERACT_CDN;
      script.async = true;
      script.onload = () => {
        if (global.Tesseract) resolve(global.Tesseract);
        else reject(new Error('Tesseract.js loaded but global Tesseract is missing.'));
      };
      script.onerror = () => {
        tesseractLoadPromise = null;
        reject(new Error('Could not load Tesseract.js OCR engine. Connect to the internet once to cache it offline.'));
      };
      document.head.appendChild(script);
    });
    return tesseractLoadPromise;
  }

  function updateProgressUI(statusText, pct) {
    state.status = statusText;
    if (typeof pct === 'number') state.progress = Math.max(0, Math.min(100, Math.round(pct)));
    if (!modalEl) return;
    const st = modalEl.querySelector('#kk-oc-status');
    const bar = modalEl.querySelector('#kk-oc-bar');
    if (st) st.textContent = state.status;
    if (bar) bar.style.width = state.progress + '%';
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 600);
  }

  // Keep only WinAnsi-safe characters for pdf-lib StandardFonts.Helvetica
  function toWinAnsiSafe(str) {
    if (!str) return '';
    let out = '';
    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      if (code >= 32 && code <= 126) out += str[i];
      else if (code >= 160 && code <= 255) out += str[i];
    }
    return out.trim();
  }

  async function loadSourceFile(file) {
    state.busy = true;
    state.areaBox = null;
    state.extractedText = '';
    state.lastWordsByPage = {};
    state.confidence = null;
    state.progress = 0;
    state.status = 'Loading file...';
    renderModal();

    try {
      const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
      if (isPdf) {
        const pdfjs = getPdfJs();
        if (!pdfjs) throw new Error('pdf.js is not loaded on this page.');
        const buf = await file.arrayBuffer();
        const bytes = new Uint8Array(buf);
        const doc = await pdfjs.getDocument({ data: bytes.slice(0) }).promise;
        state.sourceType = 'pdf';
        state.pdfBytes = bytes;
        state.pdfDoc = doc;
        state.imgEl = null;
        state.fileName = file.name;
        state.numPages = doc.numPages;
        state.page = 1;
        state.status = `Loaded PDF "${file.name}" (${doc.numPages} page${doc.numPages === 1 ? '' : 's'}).`;
      } else {
        const url = URL.createObjectURL(file);
        const img = await new Promise((res, rej) => {
          const el = new Image();
          el.onload = () => res(el);
          el.onerror = () => rej(new Error('Failed to decode image file.'));
          el.src = url;
        });
        state.sourceType = 'image';
        state.pdfBytes = null;
        state.pdfDoc = null;
        state.imgEl = img;
        state.fileName = file.name;
        state.numPages = 1;
        state.page = 1;
        state.status = `Loaded image "${file.name}" (${img.naturalWidth}x${img.naturalHeight}).`;
      }
    } catch (err) {
      console.error(err);
      state.status = 'Load failed: ' + (err.message || err);
    } finally {
      state.busy = false;
      renderModal();
    }
  }

  // Render high-DPI source page/image to an offscreen canvas (optional crop box 0..1)
  async function renderSourceCanvas(pageNum, scale, cropBox) {
    const full = document.createElement('canvas');
    const ctx = full.getContext('2d');

    if (state.sourceType === 'pdf' && state.pdfDoc) {
      const page = await state.pdfDoc.getPage(pageNum);
      const vp = page.getViewport({ scale: scale || 2.2 });
      full.width = Math.round(vp.width);
      full.height = Math.round(vp.height);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, full.width, full.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
    } else if (state.sourceType === 'image' && state.imgEl) {
      full.width = state.imgEl.naturalWidth;
      full.height = state.imgEl.naturalHeight;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, full.width, full.height);
      ctx.drawImage(state.imgEl, 0, 0);
    } else {
      throw new Error('No document loaded.');
    }

    if (!cropBox || cropBox.w < 0.01 || cropBox.h < 0.01) {
      return full;
    }

    const sx = Math.max(0, Math.round(cropBox.x * full.width));
    const sy = Math.max(0, Math.round(cropBox.y * full.height));
    const sw = Math.max(10, Math.round(cropBox.w * full.width));
    const sh = Math.max(10, Math.round(cropBox.h * full.height));
    const cropped = document.createElement('canvas');
    cropped.width = sw;
    cropped.height = sh;
    cropped.getContext('2d').drawImage(full, sx, sy, sw, sh, 0, 0, sw, sh);
    return cropped;
  }

  // =========================================================================
  // 3. OCR EXECUTION ENGINE
  // =========================================================================
  async function runOcr(onlyArea) {
    if (!state.sourceType || state.busy) return;
    if (onlyArea && (!state.areaBox || state.areaBox.w < 0.01 || state.areaBox.h < 0.01)) {
      state.status = 'Drag a rectangle on the page first to select an area.';
      renderModal();
      return;
    }

    state.busy = true;
    state.progress = 5;
    state.status = 'Loading offline OCR engine (first run caches language data)...';
    renderModal();

    let worker = null;
    try {
      const Tesseract = await ensureTesseract();
      worker = await Tesseract.createWorker(state.lang, 1, {
        logger: m => {
          if (m && m.status) {
            const p = typeof m.progress === 'number' ? Math.round(m.progress * 100) : state.progress;
            updateProgressUI(`${m.status} (${p}%)`, p);
          }
        }
      });

      const pagesToRun = (!onlyArea && state.scope === 'all' && state.sourceType === 'pdf')
        ? Array.from({ length: state.numPages }, (_, i) => i + 1)
        : [state.page];

      const chunks = [];
      let confSum = 0;

      for (let idx = 0; idx < pagesToRun.length; idx++) {
        const pNum = pagesToRun[idx];
        updateProgressUI(`Recognizing page ${pNum} (${idx + 1}/${pagesToRun.length})...`, Math.round((idx / pagesToRun.length) * 100));
        const canvas = await renderSourceCanvas(pNum, state.dpiScale, onlyArea ? state.areaBox : null);
        const result = await worker.recognize(canvas);
        const text = (result && result.data && result.data.text ? result.data.text : '').trim();
        confSum += (result && result.data && typeof result.data.confidence === 'number') ? result.data.confidence : 0;

        if (!onlyArea) {
          state.lastWordsByPage[pNum] = {
            width: canvas.width,
            height: canvas.height,
            words: (result && result.data && Array.isArray(result.data.words)) ? result.data.words : []
          };
        }

        if (pagesToRun.length > 1) {
          chunks.push(`--- Page ${pNum} ---\n${text}`);
        } else {
          chunks.push(text);
        }
      }

      state.extractedText = chunks.join('\n\n');
      state.confidence = pagesToRun.length ? Math.round(confSum / pagesToRun.length) : null;
      state.progress = 100;
      state.status = `OCR complete (${pagesToRun.length} page${pagesToRun.length === 1 ? '' : 's'}, avg confidence ${state.confidence}%).`;
    } catch (err) {
      console.error(err);
      state.status = 'OCR failed: ' + (err.message || err);
    } finally {
      if (worker) {
        try { await worker.terminate(); } catch (_) {}
      }
      state.busy = false;
      renderModal();
    }
  }

  // =========================================================================
  // 4. SEARCHABLE PDF EXPORT (INVISIBLE WORD LAYER VIA PDF-LIB)
  // =========================================================================
  async function exportSearchablePdf() {
    if (!state.sourceType || state.busy) return;
    if (!global.PDFLib || !global.PDFLib.PDFDocument) {
      alert('pdf-lib is required to build a Searchable PDF.');
      return;
    }

    state.busy = true;
    state.progress = 5;
    state.status = 'Running OCR & building Searchable PDF...';
    renderModal();

    let worker = null;
    try {
      const Tesseract = await ensureTesseract();
      worker = await Tesseract.createWorker(state.lang, 1, {
        logger: m => {
          if (m && m.status && typeof m.progress === 'number') {
            updateProgressUI(`${m.status} (${Math.round(m.progress * 100)}%)`, Math.round(m.progress * 100));
          }
        }
      });

      const { PDFDocument, StandardFonts, rgb } = global.PDFLib;
      const outPdf = await PDFDocument.create();
      const font = await outPdf.embedFont(StandardFonts.Helvetica);
      const total = state.sourceType === 'pdf' ? state.numPages : 1;
      const allTextParts = [];

      for (let p = 1; p <= total; p++) {
        updateProgressUI(`OCR + embedding searchable text: page ${p} of ${total}...`, Math.round(((p - 1) / total) * 100));
        const canvas = await renderSourceCanvas(p, 2.0, null);
        const ocrRes = await worker.recognize(canvas);
        const words = (ocrRes && ocrRes.data && Array.isArray(ocrRes.data.words)) ? ocrRes.data.words : [];
        if (ocrRes && ocrRes.data && ocrRes.data.text) {
          allTextParts.push(ocrRes.data.text.trim());
        }

        // Page dimensions in PDF points (72 DPI)
        let pageW = canvas.width * (72 / 144);
        let pageH = canvas.height * (72 / 144);
        if (state.sourceType === 'pdf' && state.pdfDoc) {
          const pdfPage = await state.pdfDoc.getPage(p);
          const baseVp = pdfPage.getViewport({ scale: 1.0 });
          pageW = baseVp.width;
          pageH = baseVp.height;
        }

        const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
        const jpgBytes = await fetch(dataUrl).then(r => r.arrayBuffer());
        const jpgImg = await outPdf.embedJpg(jpgBytes);
        const outPage = outPdf.addPage([pageW, pageH]);
        outPage.drawImage(jpgImg, { x: 0, y: 0, width: pageW, height: pageH });

        const scaleX = pageW / canvas.width;
        const scaleY = pageH / canvas.height;

        for (const w of words) {
          const safeWord = toWinAnsiSafe(w && w.text ? w.text : '');
          if (!safeWord || !w.bbox) continue;
          const x = w.bbox.x0 * scaleX;
          const boxH = Math.max(4, (w.bbox.y1 - w.bbox.y0) * scaleY);
          const y = Math.max(0, pageH - (w.bbox.y1 * scaleY));
          try {
            outPage.drawText(safeWord, {
              x,
              y,
              size: Math.min(36, Math.max(5, boxH * 0.85)),
              font,
              color: rgb(0, 0, 0),
              opacity: 0
            });
          } catch (_) {
            // Skip any unsupported glyph safely
          }
        }
      }

      state.extractedText = allTextParts.join('\n\n');
      outPdf.setProducer('Kaakitham Offline OCR Studio');
      const outBytes = await outPdf.save();
      const outName = (state.fileName || 'scanned.pdf').replace(/\.(pdf|png|jpe?g|webp)$/i, '') + '-searchable.pdf';
      triggerDownload(new Blob([outBytes], { type: 'application/pdf' }), outName);
      state.progress = 100;
      state.status = `Saved Searchable PDF "${outName}" (${total} page${total === 1 ? '' : 's'}).`;
    } catch (err) {
      console.error(err);
      state.status = 'Searchable PDF failed: ' + (err.message || err);
    } finally {
      if (worker) {
        try { await worker.terminate(); } catch (_) {}
      }
      state.busy = false;
      renderModal();
    }
  }

  // =========================================================================
  // 5. PREVIEW & AREA SELECTION RENDERING
  // =========================================================================
  async function renderPreview(canvas) {
    if (!canvas || !state.sourceType) return;
    const targetWidth = Math.min(680, Math.max(400, (modalEl ? modalEl.clientWidth - 430 : 600)));

    if (state.sourceType === 'pdf' && state.pdfDoc) {
      const page = await state.pdfDoc.getPage(state.page);
      const baseVp = page.getViewport({ scale: 1.0 });
      const scale = targetWidth / baseVp.width;
      const vp = page.getViewport({ scale });
      canvas.width = Math.round(vp.width);
      canvas.height = Math.round(vp.height);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
    } else if (state.sourceType === 'image' && state.imgEl) {
      const scale = Math.min(1, targetWidth / state.imgEl.naturalWidth);
      canvas.width = Math.round(state.imgEl.naturalWidth * scale);
      canvas.height = Math.round(state.imgEl.naturalHeight * scale);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(state.imgEl, 0, 0, canvas.width, canvas.height);
    }
  }

  function updateSelectionOverlay(wrap) {
    let rect = wrap.querySelector('.kk-oc-sel-rect');
    if (!state.areaBox || state.mode !== 'area') {
      if (rect) rect.remove();
      return;
    }
    if (!rect) {
      rect = document.createElement('div');
      rect.className = 'kk-oc-sel-rect';
      wrap.appendChild(rect);
    }
    rect.style.left = (state.areaBox.x * 100) + '%';
    rect.style.top = (state.areaBox.y * 100) + '%';
    rect.style.width = (state.areaBox.w * 100) + '%';
    rect.style.height = (state.areaBox.h * 100) + '%';
  }

  // =========================================================================
  // 6. MODAL UI
  // =========================================================================
  function renderSidebar(side) {
    side.innerHTML = '';

    // Upload box
    const drop = document.createElement('div');
    drop.className = 'kk-oc-drop';
    drop.innerHTML = state.sourceType
      ? `<div style="font-weight:800;font-size:12.5px;color:#0f172a;">\u{1F4C4} ${state.fileName}</div>
         <div style="font-size:11px;color:#64748b;margin-top:2px;">${state.numPages} page(s) \u2022 Click to switch PDF or Image</div>`
      : `<div style="font-weight:800;font-size:13px;color:#1e293b;">\u{1F4C2} Drop PDF or Scanned Image</div>
         <div style="font-size:11px;color:#64748b;margin-top:3px;">PDF, PNG, JPG, WebP \u2022 100% private</div>`;
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'application/pdf,.pdf,image/png,image/jpeg,image/webp';
    fileInput.style.display = 'none';
    fileInput.onchange = e => { if (e.target.files && e.target.files[0]) loadSourceFile(e.target.files[0]); };
    drop.onclick = () => fileInput.click();
    drop.ondragover = e => { e.preventDefault(); drop.style.borderColor = '#10b981'; };
    drop.ondragleave = () => { drop.style.borderColor = '#94a3b8'; };
    drop.ondrop = e => {
      e.preventDefault();
      drop.style.borderColor = '#94a3b8';
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) loadSourceFile(f);
    };
    side.appendChild(drop);
    side.appendChild(fileInput);

    // Language & Scope Card
    const cfg = document.createElement('div');
    cfg.className = 'kk-oc-card';
    cfg.innerHTML = `
      <div class="kk-oc-card-title">OCR Settings</div>
      <div class="kk-oc-field">
        <label>Language</label>
        <select id="kk-oc-lang"></select>
      </div>
      ${state.mode === 'full' && state.sourceType === 'pdf' && state.numPages > 1 ? `
      <div class="kk-oc-field">
        <label>Page Scope</label>
        <select id="kk-oc-scope">
          <option value="current">Current Page Only (Page ${state.page})</option>
          <option value="all">All Pages (1 to ${state.numPages})</option>
        </select>
      </div>` : ''}`;
    const langSel = cfg.querySelector('#kk-oc-lang');
    LANGUAGES.forEach(l => {
      const opt = document.createElement('option');
      opt.value = l.code;
      opt.textContent = l.label;
      if (l.code === state.lang) opt.selected = true;
      langSel.appendChild(opt);
    });
    langSel.onchange = () => { state.lang = langSel.value; };
    const scopeSel = cfg.querySelector('#kk-oc-scope');
    if (scopeSel) {
      scopeSel.value = state.scope;
      scopeSel.onchange = () => { state.scope = scopeSel.value; };
    }
    side.appendChild(cfg);

    // Primary Action Button
    if (state.mode === 'full') {
      const runBtn = document.createElement('button');
      runBtn.type = 'button';
      runBtn.className = 'kk-oc-btn kk-oc-btn-primary';
      runBtn.disabled = !state.sourceType || state.busy;
      runBtn.textContent = state.busy ? 'Running OCR...' : '\u{1F50D} Extract Text (OCR)';
      runBtn.onclick = () => runOcr(false);
      side.appendChild(runBtn);
    } else if (state.mode === 'area') {
      const tip = document.createElement('div');
      tip.style.cssText = 'font-size:11.5px;color:#334155;background:#fef3c7;padding:8px 10px;border-radius:8px;font-weight:600;';
      tip.textContent = state.areaBox
        ? '\u2705 Area selected! Click below to extract text from that box.'
        : '\u{1F5B1}\uFE0F Click and drag a box on the page preview to select text.';
      side.appendChild(tip);

      const row = document.createElement('div');
      row.className = 'kk-oc-row2';
      const runBtn = document.createElement('button');
      runBtn.type = 'button';
      runBtn.className = 'kk-oc-btn kk-oc-btn-primary';
      runBtn.disabled = !state.sourceType || !state.areaBox || state.busy;
      runBtn.textContent = '\u2702\uFE0F OCR Area';
      runBtn.onclick = () => runOcr(true);
      const clrBtn = document.createElement('button');
      clrBtn.type = 'button';
      clrBtn.className = 'kk-oc-btn kk-oc-btn-soft';
      clrBtn.disabled = !state.areaBox || state.busy;
      clrBtn.textContent = 'Clear Box';
      clrBtn.onclick = () => { state.areaBox = null; renderModal(); };
      row.appendChild(runBtn);
      row.appendChild(clrBtn);
      side.appendChild(row);
    } else if (state.mode === 'searchable') {
      const info = document.createElement('div');
      info.style.cssText = 'font-size:11.5px;color:#334155;background:#e0f2fe;padding:9px 10px;border-radius:8px;line-height:1.45;';
      info.textContent = 'Creates a Searchable PDF with an invisible selectable text layer over every scanned page so Ctrl+F and Copy work anywhere.';
      side.appendChild(info);

      const expBtn = document.createElement('button');
      expBtn.type = 'button';
      expBtn.className = 'kk-oc-btn kk-oc-btn-primary';
      expBtn.disabled = !state.sourceType || state.busy;
      expBtn.textContent = state.busy ? 'Building Searchable PDF...' : '\u2B07\uFE0F Build & Download Searchable PDF';
      expBtn.onclick = exportSearchablePdf;
      side.appendChild(expBtn);
    }

    // Progress & Status
    if (state.busy || state.status) {
      const pWrap = document.createElement('div');
      pWrap.className = 'kk-oc-progress-wrap';
      pWrap.innerHTML = `<div class="kk-oc-progress-bar" id="kk-oc-bar" style="width:${state.progress}%"></div>`;
      side.appendChild(pWrap);

      const st = document.createElement('div');
      st.className = 'kk-oc-status';
      st.id = 'kk-oc-status';
      st.textContent = state.status;
      side.appendChild(st);
    }

    // Extracted Text Output
    const outCard = document.createElement('div');
    outCard.className = 'kk-oc-card';
    outCard.innerHTML = `
      <div class="kk-oc-card-title">Extracted Text ${state.confidence !== null ? `(${state.confidence}% conf)` : ''}</div>
      <textarea class="kk-oc-textarea" id="kk-oc-output" placeholder="Recognized text will appear here..."></textarea>
      <div class="kk-oc-row2">
        <button type="button" class="kk-oc-btn kk-oc-btn-dark" id="kk-oc-copy">\u{1F4CB} Copy Text</button>
        <button type="button" class="kk-oc-btn kk-oc-btn-soft" id="kk-oc-txt">\u2B07\uFE0F Save .TXT</button>
      </div>`;
    const ta = outCard.querySelector('#kk-oc-output');
    ta.value = state.extractedText;
    ta.oninput = () => { state.extractedText = ta.value; };

    outCard.querySelector('#kk-oc-copy').onclick = async () => {
      if (!state.extractedText) return;
      try {
        await navigator.clipboard.writeText(state.extractedText);
        updateProgressUI('Copied extracted text to clipboard!', 100);
      } catch (_) {
        ta.select();
        document.execCommand('copy');
        updateProgressUI('Copied extracted text!', 100);
      }
    };
    outCard.querySelector('#kk-oc-txt').onclick = () => {
      if (!state.extractedText) return;
      const outName = (state.fileName || 'ocr-output').replace(/\.(pdf|png|jpe?g|webp)$/i, '') + '-ocr.txt';
      triggerDownload(new Blob([state.extractedText], { type: 'text/plain;charset=utf-8' }), outName);
    };
    side.appendChild(outCard);
  }

  function renderStage(stage) {
    stage.innerHTML = '';

    if (!state.sourceType) {
      const empty = document.createElement('div');
      empty.className = 'kk-oc-empty';
      empty.innerHTML = `
        <div style="font-size:36px;margin-bottom:8px;">\u{1F50D}</div>
        <div style="font-size:16px;font-weight:800;color:#0f172a;">Offline PDF & Image OCR</div>
        <div style="font-size:12.5px;color:#475569;margin-top:6px;line-height:1.5;">
          Extract editable text from scanned PDFs and photos in <strong>English, Tamil, Hindi</strong> & more — drag to OCR any region or export a <strong>Searchable PDF</strong> with zero cloud uploads.
        </div>`;
      stage.appendChild(empty);
      return;
    }

    if (state.numPages > 1) {
      const pager = document.createElement('div');
      pager.className = 'kk-oc-pager';
      pager.innerHTML = `
        <button type="button" id="kk-oc-prev">\u25C0 Prev</button>
        <span>Page ${state.page} of ${state.numPages}</span>
        <button type="button" id="kk-oc-next">Next \u25B6</button>`;
      pager.querySelector('#kk-oc-prev').onclick = () => {
        if (state.page > 1) { state.page--; state.areaBox = null; renderModal(); }
      };
      pager.querySelector('#kk-oc-next').onclick = () => {
        if (state.page < state.numPages) { state.page++; state.areaBox = null; renderModal(); }
      };
      stage.appendChild(pager);
    }

    const wrap = document.createElement('div');
    wrap.className = 'kk-oc-canvas-wrap' + (state.mode === 'area' ? ' area-mode' : '');
    const canvas = document.createElement('canvas');
    wrap.appendChild(canvas);
    stage.appendChild(wrap);

    if (state.mode === 'area') {
      const getNorm = e => {
        const r = canvas.getBoundingClientRect();
        return {
          x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
          y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))
        };
      };
      wrap.onmousedown = e => {
        if (state.busy) return;
        dragStart = getNorm(e);
        state.areaBox = { x: dragStart.x, y: dragStart.y, w: 0, h: 0 };
        updateSelectionOverlay(wrap);
      };
      wrap.onmousemove = e => {
        if (!dragStart) return;
        const cur = getNorm(e);
        state.areaBox = {
          x: Math.min(dragStart.x, cur.x),
          y: Math.min(dragStart.y, cur.y),
          w: Math.abs(cur.x - dragStart.x),
          h: Math.abs(cur.y - dragStart.y)
        };
        updateSelectionOverlay(wrap);
      };
      const finishDrag = () => {
        if (!dragStart) return;
        dragStart = null;
        if (state.areaBox && (state.areaBox.w < 0.015 || state.areaBox.h < 0.015)) {
          state.areaBox = null;
        }
        renderModal();
      };
      wrap.onmouseup = finishDrag;
      wrap.onmouseleave = finishDrag;
    }

    renderPreview(canvas).then(() => updateSelectionOverlay(wrap));
  }

  function renderModal() {
    if (!modalEl) return;
    modalEl.querySelectorAll('.kk-oc-tab').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.mode === state.mode);
    });
    renderSidebar(modalEl.querySelector('.kk-oc-side'));
    renderStage(modalEl.querySelector('.kk-oc-stage'));
  }

  function ensureModal() {
    if (modalEl) return modalEl;
    injectStyles();
    modalEl = document.createElement('div');
    modalEl.id = 'kk-pdfocr-modal';
    modalEl.innerHTML = `
      <div class="kk-oc-dialog" role="dialog" aria-label="Kaakitham Offline OCR Studio">
        <div class="kk-oc-head">
          <div class="kk-oc-title">\u{1F50D} Kaakitham Offline OCR Studio</div>
          <div class="kk-oc-tabs">
            <button type="button" class="kk-oc-tab active" data-mode="full">\u{1F4DD} Full Page OCR</button>
            <button type="button" class="kk-oc-tab" data-mode="area">\u2702\uFE0F Drag-Area OCR</button>
            <button type="button" class="kk-oc-tab" data-mode="searchable">\u{1F4C4} Searchable PDF</button>
          </div>
          <button type="button" class="kk-oc-close" aria-label="Close">\u00D7</button>
        </div>
        <div class="kk-oc-body">
          <div class="kk-oc-side"></div>
          <div class="kk-oc-stage"></div>
        </div>
      </div>`;

    modalEl.addEventListener('click', e => { if (e.target === modalEl) closeModal(); });
    modalEl.querySelector('.kk-oc-close').onclick = closeModal;
    modalEl.querySelectorAll('.kk-oc-tab').forEach(btn => {
      btn.onclick = () => { state.mode = btn.dataset.mode; renderModal(); };
    });
    document.body.appendChild(modalEl);
    return modalEl;
  }

  function openModal(mode) {
    ensureModal();
    if (mode === 'full' || mode === 'area' || mode === 'searchable') {
      state.mode = mode;
    }
    modalEl.classList.add('open');
    renderModal();
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('open');
  }

  global.KaakithamPdfOcr = {
    open: openModal,
    openFull: () => openModal('full'),
    openAreaOcr: () => openModal('area'),
    openSearchablePdf: () => openModal('searchable'),
    close: closeModal
  };
})(window);