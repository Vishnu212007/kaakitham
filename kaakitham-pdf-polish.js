/*!
 * Kaakitham PDF Polish Studio (kaakitham-pdf-polish.js) — Milestone 2
 *   1. Headers, Footers & Page Numbers:
 *      - Left / Center / Right header & footer slots with {page}, {total}, {date}, {filename}.
 *      - One-click presets (Page 1 of N, 1 / N, Confidential), skip cover page, custom ranges.
 *      - Live page preview + crisp vector export via pdf-lib.
 *   2. Bates Numbering (Legal & Enterprise Indexing):
 *      - Prefix, suffix, start number, zero-padding digits (e.g., KAAK-0001).
 *      - 6-position placement, optional high-contrast background pill, live preview.
 *   3. 1-Click Flatten PDF:
 *      - Vector Form Flatten (locks fillable AcroForm fields while keeping text selectable).
 *      - Full Visual Raster Flatten (150/200/300 DPI print-safe lock for forms, annotations & layers).
 *   100% client-side, offline-first, zero file uploads.
 */
(function (global) {
  'use strict';

  if (global.__kaakithamPdfPolishLoaded) return;
  global.__kaakithamPdfPolishLoaded = true;

  const state = {
    tab: 'headers', // 'headers' | 'bates' | 'flatten'
    pdfBytes: null,
    pdfDoc: null,
    fileName: '',
    numPages: 0,
    page: 1,
    formFieldCount: null,
    busy: false,
    status: '',
    lastOutSize: null,

    // Headers & Footers
    hf: {
      hLeft: '',
      hCenter: '',
      hRight: '',
      fLeft: '',
      fCenter: 'Page {page} of {total}',
      fRight: '',
      startNum: 1,
      skipFirst: false,
      pageRange: '',
      fontName: 'Helvetica',
      fontSize: 10,
      margin: 28,
      color: '#334155',
      opacity: 0.9
    },

    // Bates Numbering
    bates: {
      prefix: 'KAAK-',
      suffix: '',
      startNum: 1,
      digits: 4,
      position: 'bottom-right', // top-left | top-center | top-right | bottom-left | bottom-center | bottom-right
      fontSize: 10,
      margin: 24,
      color: '#0f172a',
      bgPill: true,
      skipFirst: false
    },

    // Flatten PDF
    flatten: {
      mode: 'raster', // 'vector' | 'raster'
      dpi: 200,
      jpegQuality: 0.9
    }
  };

  let modalEl = null;

  // =========================================================================
  // 1. STYLES
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('kk-pdfpolish-styles')) return;
    const style = document.createElement('style');
    style.id = 'kk-pdfpolish-styles';
    style.textContent = `
      #kk-pdfpolish-modal {
        position: fixed; inset: 0; z-index: 999996;
        background: rgba(15, 23, 42, 0.78); backdrop-filter: blur(6px);
        display: none; align-items: center; justify-content: center;
        padding: 14px; font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
      }
      #kk-pdfpolish-modal.open { display: flex; }
      .kk-pl-dialog {
        width: min(1220px, 97vw); max-height: 94vh;
        background: #ffffff; border-radius: 18px; overflow: hidden;
        box-shadow: 0 28px 84px rgba(2, 6, 23, 0.5);
        display: flex; flex-direction: column; color: #0f172a;
      }
      .kk-pl-head {
        display: flex; align-items: center; justify-content: space-between;
        padding: 13px 20px; background: linear-gradient(135deg, #0f172a, #1e3a8a);
        color: #f8fafc; gap: 10px; flex-wrap: wrap;
      }
      .kk-pl-title { font-size: 16px; font-weight: 800; display: flex; align-items: center; gap: 8px; }
      .kk-pl-tabs { display: flex; gap: 6px; background: rgba(255,255,255,0.12); padding: 4px; border-radius: 10px; flex-wrap: wrap; }
      .kk-pl-tab {
        border: none; background: transparent; color: #cbd5e1; padding: 7px 13px;
        border-radius: 7px; font-size: 12.5px; font-weight: 700; cursor: pointer;
      }
      .kk-pl-tab.active { background: #2563eb; color: #fff; box-shadow: 0 2px 10px rgba(37,99,235,0.45); }
      .kk-pl-close {
        border: none; background: rgba(255,255,255,0.14); color: #fff;
        width: 32px; height: 32px; border-radius: 8px; font-size: 18px; cursor: pointer;
      }
      .kk-pl-close:hover { background: #ef4444; }
      .kk-pl-body {
        display: grid; grid-template-columns: 355px 1fr; flex: 1; min-height: 0; overflow: hidden;
      }
      @media (max-width: 900px) {
        .kk-pl-body { grid-template-columns: 1fr; overflow-y: auto; }
      }
      .kk-pl-side {
        padding: 15px; overflow-y: auto; border-right: 1px solid #e2e8f0;
        background: #f8fafc; display: flex; flex-direction: column; gap: 11px;
      }
      .kk-pl-stage {
        padding: 16px; overflow: auto; background: #cbd5e1;
        display: flex; flex-direction: column; align-items: center; gap: 12px;
      }
      .kk-pl-card {
        background: #fff; border: 1px solid #e2e8f0; border-radius: 12px;
        padding: 11px 12px; display: flex; flex-direction: column; gap: 8px;
      }
      .kk-pl-card-title { font-size: 11.5px; font-weight: 800; color: #1e293b; text-transform: uppercase; letter-spacing: 0.4px; }
      .kk-pl-field { display: flex; flex-direction: column; gap: 4px; }
      .kk-pl-field label { font-size: 11.5px; font-weight: 700; color: #334155; }
      .kk-pl-field input[type="text"],
      .kk-pl-field input[type="number"],
      .kk-pl-field select {
        width: 100%; box-sizing: border-box; padding: 7px 9px;
        border: 1px solid #cbd5e1; border-radius: 8px; font-size: 12.5px; background: #fff; color: #0f172a;
      }
      .kk-pl-row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .kk-pl-row3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6px; }
      .kk-pl-chips { display: flex; flex-wrap: wrap; gap: 6px; }
      .kk-pl-chip {
        border: 1px solid #cbd5e1; background: #fff; color: #1e293b;
        border-radius: 999px; padding: 4px 10px; font-size: 11px; font-weight: 700; cursor: pointer;
      }
      .kk-pl-chip:hover { background: #eff6ff; border-color: #3b82f6; color: #1d4ed8; }
      .kk-pl-btn {
        border: none; border-radius: 9px; padding: 9px 13px; font-size: 12.5px;
        font-weight: 700; cursor: pointer; display: inline-flex; align-items: center;
        justify-content: center; gap: 6px;
      }
      .kk-pl-btn:disabled { opacity: 0.55; cursor: not-allowed; }
      .kk-pl-btn-primary { background: linear-gradient(135deg, #2563eb, #1d4ed8); color: #fff; }
      .kk-pl-btn-dark { background: #0f172a; color: #fff; }
      .kk-pl-btn-soft { background: #e2e8f0; color: #0f172a; }
      .kk-pl-drop {
        border: 2px dashed #94a3b8; border-radius: 12px; padding: 14px;
        text-align: center; cursor: pointer; background: #fff; transition: 0.15s;
      }
      .kk-pl-drop:hover { border-color: #2563eb; background: #eff6ff; }
      .kk-pl-pos-grid {
        display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px;
      }
      .kk-pl-pos-btn {
        border: 1px solid #cbd5e1; background: #fff; border-radius: 7px;
        padding: 7px 4px; font-size: 11px; font-weight: 700; color: #334155; cursor: pointer;
      }
      .kk-pl-pos-btn.active {
        background: #2563eb; border-color: #1d4ed8; color: #fff;
      }
      .kk-pl-radio-card {
        border: 2px solid #e2e8f0; border-radius: 10px; padding: 10px; cursor: pointer; background: #fff;
      }
      .kk-pl-radio-card.active {
        border-color: #2563eb; background: #eff6ff;
      }
      .kk-pl-status {
        font-size: 12px; padding: 8px 10px; border-radius: 8px;
        background: #e0f2fe; color: #0369a1; font-weight: 600;
      }
      .kk-pl-pager {
        display: flex; align-items: center; gap: 8px; background: #0f172a;
        color: #fff; padding: 6px 12px; border-radius: 999px; font-size: 12px; font-weight: 700;
      }
      .kk-pl-pager button {
        border: none; background: rgba(255,255,255,0.18); color: #fff;
        padding: 4px 10px; border-radius: 999px; cursor: pointer; font-weight: 700;
      }
      .kk-pl-canvas-wrap {
        position: relative; background: #fff;
        box-shadow: 0 12px 36px rgba(15, 23, 42, 0.25);
        border-radius: 6px; overflow: hidden; line-height: 0;
      }
      .kk-pl-canvas-wrap canvas { display: block; max-width: 100%; height: auto; }
      .kk-pl-stat-grid {
        display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; width: 100%; max-width: 680px;
      }
      .kk-pl-stat {
        background: #fff; border-radius: 12px; padding: 12px; text-align: center;
        box-shadow: 0 4px 14px rgba(15, 23, 42, 0.08);
      }
      .kk-pl-stat-val { font-size: 20px; font-weight: 800; color: #0f172a; }
      .kk-pl-stat-lbl { font-size: 11px; font-weight: 700; color: #64748b; margin-top: 2px; }
      .kk-pl-empty {
        background: #fff; border-radius: 14px; padding: 34px 28px;
        text-align: center; max-width: 440px; box-shadow: 0 8px 24px rgba(15, 23, 42, 0.12);
      }
    `;
    document.head.appendChild(style);
  }

  // =========================================================================
  // 2. HELPERS (PDF.JS, PDF-LIB, PARSING, COLORS)
  // =========================================================================
  function getPdfJs() {
    return global.pdfjsLib || global['pdfjs-dist/build/pdf'] || null;
  }

  function hexToRgb01(hex) {
    const clean = String(hex || '#0f172a').replace('#', '');
    const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean.padEnd(6, '0');
    const r = parseInt(full.slice(0, 2), 16) / 255;
    const g = parseInt(full.slice(2, 4), 16) / 255;
    const b = parseInt(full.slice(4, 6), 16) / 255;
    return { r: isNaN(r) ? 0 : r, g: isNaN(g) ? 0 : g, b: isNaN(b) ? 0 : b };
  }

  function formatBytes(bytes) {
    if (!bytes && bytes !== 0) return '--';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function parsePageRange(rangeStr, totalPages, skipFirst) {
    const set = new Set();
    const raw = String(rangeStr || '').trim();
    if (!raw) {
      for (let i = 1; i <= totalPages; i++) set.add(i);
    } else {
      for (const part of raw.split(',')) {
        const trimmed = part.trim();
        if (!trimmed) continue;
        if (trimmed.includes('-')) {
          const [aStr, bStr] = trimmed.split('-');
          const a = Math.max(1, parseInt(aStr, 10) || 1);
          const b = Math.min(totalPages, parseInt(bStr, 10) || totalPages);
          for (let i = Math.min(a, b); i <= Math.max(a, b); i++) set.add(i);
        } else {
          const n = parseInt(trimmed, 10);
          if (n >= 1 && n <= totalPages) set.add(n);
        }
      }
    }
    if (skipFirst) set.delete(1);
    return set;
  }

  function expandTokens(template, pageIndex1, totalPages, startNum) {
    if (!template) return '';
    const displayNum = pageIndex1 - 1 + (parseInt(startNum, 10) || 1);
    const today = new Date().toLocaleDateString();
    const baseName = (state.fileName || 'Document').replace(/\.pdf$/i, '');
    return String(template)
      .replace(/\{page\}/gi, String(displayNum))
      .replace(/\{total\}/gi, String(totalPages))
      .replace(/\{date\}/gi, today)
      .replace(/\{filename\}/gi, baseName);
  }

  function formatBates(pageIndex1) {
    const start = Math.max(0, parseInt(state.bates.startNum, 10) || 1);
    const digits = Math.max(1, Math.min(10, parseInt(state.bates.digits, 10) || 4));
    const offset = state.bates.skipFirst ? (pageIndex1 - 2) : (pageIndex1 - 1);
    const num = start + Math.max(0, offset);
    const padded = String(num).padStart(digits, '0');
    return `${state.bates.prefix || ''}${padded}${state.bates.suffix || ''}`;
  }

  function triggerDownload(bytes, filename) {
    const blob = new Blob([bytes], { type: 'application/pdf' });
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

  async function loadPdfFile(file) {
    const pdfjs = getPdfJs();
    if (!pdfjs) {
      state.status = 'pdf.js is not loaded on this page.';
      renderModal();
      return;
    }
    state.busy = true;
    state.status = 'Loading PDF...';
    state.lastOutSize = null;
    renderModal();

    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      const doc = await pdfjs.getDocument({ data: bytes.slice(0) }).promise;
      state.pdfBytes = bytes;
      state.pdfDoc = doc;
      state.fileName = file.name;
      state.numPages = doc.numPages;
      state.page = 1;
      state.formFieldCount = null;

      if (global.PDFLib && global.PDFLib.PDFDocument) {
        try {
          const libDoc = await global.PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
          const form = libDoc.getForm();
          state.formFieldCount = form.getFields().length;
        } catch (_) {
          state.formFieldCount = 0;
        }
      }
      state.status = `Loaded "${file.name}" (${doc.numPages} page${doc.numPages === 1 ? '' : 's'}, ${formatBytes(bytes.length)}).`;
    } catch (err) {
      console.error(err);
      state.status = 'Failed to load PDF: ' + (err.message || err);
    } finally {
      state.busy = false;
      renderModal();
    }
  }

  // =========================================================================
  // 3. LIVE PREVIEW RENDERER (PDF.JS + OVERLAY DRAWING)
  // =========================================================================
  async function renderPreviewCanvas(canvas) {
    if (!state.pdfDoc || !canvas) return;
    const page = await state.pdfDoc.getPage(state.page);
    const baseVp = page.getViewport({ scale: 1.0 });
    const targetWidth = Math.min(700, Math.max(420, (modalEl ? modalEl.clientWidth - 430 : 620)));
    const scale = targetWidth / baseVp.width;
    const vp = page.getViewport({ scale });

    canvas.width = Math.round(vp.width);
    canvas.height = Math.round(vp.height);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;

    if (state.tab === 'headers') {
      const activePages = parsePageRange(state.hf.pageRange, state.numPages, state.hf.skipFirst);
      if (!activePages.has(state.page)) return;

      const fsPx = Math.max(8, (Number(state.hf.fontSize) || 10) * scale);
      const mPx = Math.max(6, (Number(state.hf.margin) || 28) * scale);
      const fontFamily = state.hf.fontName.includes('Times')
        ? 'Georgia, serif'
        : state.hf.fontName.includes('Courier')
          ? 'Consolas, monospace'
          : 'Helvetica, Arial, sans-serif';
      const weight = state.hf.fontName.includes('Bold') ? '700' : '400';

      ctx.save();
      ctx.globalAlpha = Number(state.hf.opacity) || 0.9;
      ctx.fillStyle = state.hf.color || '#334155';
      ctx.font = `${weight} ${fsPx}px ${fontFamily}`;

      const drawSlot = (text, align, isTop) => {
        if (!text) return;
        const resolved = expandTokens(text, state.page, state.numPages, state.hf.startNum);
        ctx.textAlign = align;
        ctx.textBaseline = isTop ? 'top' : 'bottom';
        const x = align === 'left' ? mPx : align === 'right' ? canvas.width - mPx : canvas.width / 2;
        const y = isTop ? mPx : canvas.height - mPx;
        ctx.fillText(resolved, x, y);
      };

      drawSlot(state.hf.hLeft, 'left', true);
      drawSlot(state.hf.hCenter, 'center', true);
      drawSlot(state.hf.hRight, 'right', true);
      drawSlot(state.hf.fLeft, 'left', false);
      drawSlot(state.hf.fCenter, 'center', false);
      drawSlot(state.hf.fRight, 'right', false);
      ctx.restore();
    } else if (state.tab === 'bates') {
      if (state.bates.skipFirst && state.page === 1) return;
      const label = formatBates(state.page);
      const fsPx = Math.max(8, (Number(state.bates.fontSize) || 10) * scale);
      const mPx = Math.max(6, (Number(state.bates.margin) || 24) * scale);

      ctx.save();
      ctx.font = `700 ${fsPx}px Consolas, "Courier New", monospace`;
      const metrics = ctx.measureText(label);
      const textW = metrics.width;
      const textH = fsPx;
      const padX = 6 * scale;
      const padY = 3 * scale;

      const pos = state.bates.position || 'bottom-right';
      const isTop = pos.startsWith('top');
      let x = mPx;
      if (pos.endsWith('center')) x = (canvas.width - textW) / 2;
      else if (pos.endsWith('right')) x = canvas.width - mPx - textW;
      const y = isTop ? mPx + textH : canvas.height - mPx;

      if (state.bates.bgPill) {
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.strokeStyle = 'rgba(148,163,184,0.6)';
        ctx.lineWidth = Math.max(1, 0.8 * scale);
        ctx.fillRect(x - padX, y - textH - padY + 2, textW + padX * 2, textH + padY * 2);
        ctx.strokeRect(x - padX, y - textH - padY + 2, textW + padX * 2, textH + padY * 2);
      }

      ctx.fillStyle = state.bates.color || '#0f172a';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(label, x, y);
      ctx.restore();
    }
  }

  // =========================================================================
  // 4. EXPORTS (HEADERS/FOOTERS, BATES, FLATTEN)
  // =========================================================================
  function getStandardFontEnum(StandardFonts, name) {
    switch (name) {
      case 'HelveticaBold': return StandardFonts.HelveticaBold;
      case 'TimesRoman': return StandardFonts.TimesRoman;
      case 'Courier': return StandardFonts.Courier;
      default: return StandardFonts.Helvetica;
    }
  }

  async function exportHeadersFooters() {
    if (!state.pdfBytes) return;
    if (!global.PDFLib || !global.PDFLib.PDFDocument) {
      alert('pdf-lib is required to export. Please make sure PDFLib is loaded.');
      return;
    }
    state.busy = true;
    state.status = 'Stamping vector headers, footers & page numbers...';
    renderModal();

    try {
      const { PDFDocument, StandardFonts, rgb } = global.PDFLib;
      const pdfDoc = await PDFDocument.load(state.pdfBytes, { ignoreEncryption: true });
      const font = await pdfDoc.embedFont(getStandardFontEnum(StandardFonts, state.hf.fontName));
      const pages = pdfDoc.getPages();
      const total = pages.length;
      const activeSet = parsePageRange(state.hf.pageRange, total, state.hf.skipFirst);
      const c = hexToRgb01(state.hf.color);
      const color = rgb(c.r, c.g, c.b);
      const fontSize = Math.max(6, Number(state.hf.fontSize) || 10);
      const margin = Math.max(8, Number(state.hf.margin) || 28);
      const opacity = Math.max(0.1, Math.min(1, Number(state.hf.opacity) || 0.9));

      for (let i = 0; i < total; i++) {
        const pageNum = i + 1;
        if (!activeSet.has(pageNum)) continue;
        const page = pages[i];
        const { width, height } = page.getSize();

        const drawSlot = (tpl, align, isTop) => {
          if (!tpl) return;
          const text = expandTokens(tpl, pageNum, total, state.hf.startNum);
          if (!text) return;
          const tw = font.widthOfTextAtSize(text, fontSize);
          let x = margin;
          if (align === 'center') x = (width - tw) / 2;
          else if (align === 'right') x = width - margin - tw;
          const y = isTop ? (height - margin - fontSize) : margin;
          page.drawText(text, { x, y, size: fontSize, font, color, opacity });
        };

        drawSlot(state.hf.hLeft, 'left', true);
        drawSlot(state.hf.hCenter, 'center', true);
        drawSlot(state.hf.hRight, 'right', true);
        drawSlot(state.hf.fLeft, 'left', false);
        drawSlot(state.hf.fCenter, 'center', false);
        drawSlot(state.hf.fRight, 'right', false);
      }

      const outBytes = await pdfDoc.save();
      state.lastOutSize = outBytes.length;
      const outName = (state.fileName || 'document.pdf').replace(/\.pdf$/i, '') + '-numbered.pdf';
      triggerDownload(outBytes, outName);
      state.status = `Exported "${outName}" (${formatBytes(outBytes.length)}).`;
    } catch (err) {
      console.error(err);
      state.status = 'Export failed: ' + (err.message || err);
    } finally {
      state.busy = false;
      renderModal();
    }
  }

  async function exportBatesPdf() {
    if (!state.pdfBytes) return;
    if (!global.PDFLib || !global.PDFLib.PDFDocument) {
      alert('pdf-lib is required to export Bates numbering.');
      return;
    }
    state.busy = true;
    state.status = 'Applying Bates numbers across pages...';
    renderModal();

    try {
      const { PDFDocument, StandardFonts, rgb } = global.PDFLib;
      const pdfDoc = await PDFDocument.load(state.pdfBytes, { ignoreEncryption: true });
      const font = await pdfDoc.embedFont(StandardFonts.CourierBold);
      const pages = pdfDoc.getPages();
      const c = hexToRgb01(state.bates.color);
      const textColor = rgb(c.r, c.g, c.b);
      const fontSize = Math.max(6, Number(state.bates.fontSize) || 10);
      const margin = Math.max(8, Number(state.bates.margin) || 24);
      const pos = state.bates.position || 'bottom-right';
      const isTop = pos.startsWith('top');

      for (let i = 0; i < pages.length; i++) {
        const pageNum = i + 1;
        if (state.bates.skipFirst && pageNum === 1) continue;
        const page = pages[i];
        const { width, height } = page.getSize();
        const label = formatBates(pageNum);
        const tw = font.widthOfTextAtSize(label, fontSize);

        let x = margin;
        if (pos.endsWith('center')) x = (width - tw) / 2;
        else if (pos.endsWith('right')) x = width - margin - tw;
        const y = isTop ? (height - margin - fontSize) : margin;

        if (state.bates.bgPill) {
          page.drawRectangle({
            x: x - 5,
            y: y - 3,
            width: tw + 10,
            height: fontSize + 6,
            color: rgb(1, 1, 1),
            opacity: 0.92,
            borderColor: rgb(0.58, 0.64, 0.72),
            borderWidth: 0.6
          });
        }
        page.drawText(label, { x, y, size: fontSize, font, color: textColor });
      }

      const outBytes = await pdfDoc.save();
      state.lastOutSize = outBytes.length;
      const outName = (state.fileName || 'document.pdf').replace(/\.pdf$/i, '') + '-bates.pdf';
      triggerDownload(outBytes, outName);
      state.status = `Exported "${outName}" (${formatBytes(outBytes.length)}).`;
    } catch (err) {
      console.error(err);
      state.status = 'Bates export failed: ' + (err.message || err);
    } finally {
      state.busy = false;
      renderModal();
    }
  }

  async function exportFlattenedPdf() {
    if (!state.pdfBytes || !state.pdfDoc) return;
    if (!global.PDFLib || !global.PDFLib.PDFDocument) {
      alert('pdf-lib is required to flatten the PDF.');
      return;
    }
    state.busy = true;
    state.status = state.flatten.mode === 'vector'
      ? 'Flattening interactive form fields (vector)...'
      : `Raster-flattening all ${state.numPages} page(s) at ${state.flatten.dpi} DPI...`;
    renderModal();

    try {
      const { PDFDocument } = global.PDFLib;
      let outBytes;

      if (state.flatten.mode === 'vector') {
        const pdfDoc = await PDFDocument.load(state.pdfBytes, { ignoreEncryption: true });
        try {
          pdfDoc.getForm().flatten();
        } catch (_) {
          // Document has no AcroForm fields; still re-save cleanly
        }
        outBytes = await pdfDoc.save();
      } else {
        const outPdf = await PDFDocument.create();
        const scale = (Number(state.flatten.dpi) || 200) / 72;
        const offCanvas = document.createElement('canvas');
        const ctx = offCanvas.getContext('2d');

        for (let p = 1; p <= state.numPages; p++) {
          state.status = `Flattening page ${p} of ${state.numPages} (${state.flatten.dpi} DPI)...`;
          const statusEl = modalEl && modalEl.querySelector('.kk-pl-status');
          if (statusEl) statusEl.textContent = state.status;

          const pdfPage = await state.pdfDoc.getPage(p);
          const baseVp = pdfPage.getViewport({ scale: 1.0 });
          const renderVp = pdfPage.getViewport({ scale });
          offCanvas.width = Math.round(renderVp.width);
          offCanvas.height = Math.round(renderVp.height);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, offCanvas.width, offCanvas.height);
          await pdfPage.render({ canvasContext: ctx, viewport: renderVp }).promise;

          const dataUrl = offCanvas.toDataURL('image/jpeg', Number(state.flatten.jpegQuality) || 0.9);
          const jpgBytes = await fetch(dataUrl).then(r => r.arrayBuffer());
          const jpgImg = await outPdf.embedJpg(jpgBytes);
          const newPage = outPdf.addPage([baseVp.width, baseVp.height]);
          newPage.drawImage(jpgImg, { x: 0, y: 0, width: baseVp.width, height: baseVp.height });
        }
        outBytes = await outPdf.save();
      }

      state.lastOutSize = outBytes.length;
      const outName = (state.fileName || 'document.pdf').replace(/\.pdf$/i, '') + '-flattened.pdf';
      triggerDownload(outBytes, outName);
      state.status = `Flattened & saved "${outName}" (${formatBytes(outBytes.length)}).`;
    } catch (err) {
      console.error(err);
      state.status = 'Flatten failed: ' + (err.message || err);
    } finally {
      state.busy = false;
      renderModal();
    }
  }

  // =========================================================================
  // 5. MODAL UI RENDERING
  // =========================================================================
  function renderSidebar(side) {
    side.innerHTML = '';

    // Shared PDF Uploader
    const drop = document.createElement('div');
    drop.className = 'kk-pl-drop';
    drop.innerHTML = state.pdfDoc
      ? `<div style="font-weight:800;font-size:12.5px;color:#0f172a;">\u{1F4C4} ${state.fileName}</div>
         <div style="font-size:11px;color:#64748b;margin-top:2px;">${state.numPages} page(s) \u2022 ${formatBytes(state.pdfBytes.length)} \u2022 Click to switch PDF</div>`
      : `<div style="font-weight:800;font-size:13px;color:#1e293b;">\u{1F4C2} Drop or Choose a PDF</div>
         <div style="font-size:11px;color:#64748b;margin-top:3px;">100% offline in your browser</div>`;
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'application/pdf,.pdf';
    fileInput.style.display = 'none';
    fileInput.onchange = e => { if (e.target.files && e.target.files[0]) loadPdfFile(e.target.files[0]); };
    drop.onclick = () => fileInput.click();
    drop.ondragover = e => { e.preventDefault(); drop.style.borderColor = '#2563eb'; };
    drop.ondragleave = () => { drop.style.borderColor = '#94a3b8'; };
    drop.ondrop = e => {
      e.preventDefault();
      drop.style.borderColor = '#94a3b8';
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) loadPdfFile(f);
    };
    side.appendChild(drop);
    side.appendChild(fileInput);

    if (state.status) {
      const st = document.createElement('div');
      st.className = 'kk-pl-status';
      st.textContent = state.status;
      side.appendChild(st);
    }

    if (state.tab === 'headers') {
      const presets = document.createElement('div');
      presets.className = 'kk-pl-card';
      presets.innerHTML = `<div class="kk-pl-card-title">Quick Presets</div><div class="kk-pl-chips"></div>`;
      const chips = presets.querySelector('.kk-pl-chips');
      [
        { label: 'Page 1 of N', apply: () => { state.hf.hLeft = ''; state.hf.hCenter = ''; state.hf.hRight = ''; state.hf.fLeft = ''; state.hf.fCenter = 'Page {page} of {total}'; state.hf.fRight = ''; } },
        { label: '1 / N (Right)', apply: () => { state.hf.fLeft = '{filename}'; state.hf.fCenter = ''; state.hf.fRight = '{page} / {total}'; } },
        { label: 'Confidential + Date', apply: () => { state.hf.hLeft = 'CONFIDENTIAL'; state.hf.hRight = '{date}'; state.hf.fCenter = 'Page {page} of {total}'; } },
        { label: 'Clear All', apply: () => { state.hf.hLeft = state.hf.hCenter = state.hf.hRight = state.hf.fLeft = state.hf.fCenter = state.hf.fRight = ''; } }
      ].forEach(p => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'kk-pl-chip';
        b.textContent = p.label;
        b.onclick = () => { p.apply(); renderModal(); };
        chips.appendChild(b);
      });
      side.appendChild(presets);

      const slots = document.createElement('div');
      slots.className = 'kk-pl-card';
      slots.innerHTML = `
        <div class="kk-pl-card-title">Header & Footer Text</div>
        <div style="font-size:10.5px;color:#64748b;">Tokens: <code>{page}</code> <code>{total}</code> <code>{date}</code> <code>{filename}</code></div>
        <div class="kk-pl-row3">
          <div class="kk-pl-field"><label>Header L</label><input type="text" data-hf="hLeft" placeholder="Left"></div>
          <div class="kk-pl-field"><label>Header C</label><input type="text" data-hf="hCenter" placeholder="Center"></div>
          <div class="kk-pl-field"><label>Header R</label><input type="text" data-hf="hRight" placeholder="Right"></div>
        </div>
        <div class="kk-pl-row3">
          <div class="kk-pl-field"><label>Footer L</label><input type="text" data-hf="fLeft" placeholder="Left"></div>
          <div class="kk-pl-field"><label>Footer C</label><input type="text" data-hf="fCenter" placeholder="Page {page} of {total}"></div>
          <div class="kk-pl-field"><label>Footer R</label><input type="text" data-hf="fRight" placeholder="Right"></div>
        </div>`;
      slots.querySelectorAll('input[data-hf]').forEach(inp => {
        const k = inp.dataset.hf;
        inp.value = state.hf[k] || '';
        inp.oninput = () => { state.hf[k] = inp.value; updatePreviewOnly(); };
      });
      side.appendChild(slots);

      const opts = document.createElement('div');
      opts.className = 'kk-pl-card';
      opts.innerHTML = `
        <div class="kk-pl-card-title">Style & Pages</div>
        <div class="kk-pl-row2">
          <div class="kk-pl-field"><label>Font</label>
            <select data-hf="fontName">
              <option value="Helvetica">Helvetica</option>
              <option value="HelveticaBold">Helvetica Bold</option>
              <option value="TimesRoman">Times Roman</option>
              <option value="Courier">Courier Mono</option>
            </select>
          </div>
          <div class="kk-pl-field"><label>Font Size (pt)</label><input type="number" min="6" max="28" data-hf="fontSize"></div>
        </div>
        <div class="kk-pl-row3">
          <div class="kk-pl-field"><label>Start #</label><input type="number" min="0" data-hf="startNum"></div>
          <div class="kk-pl-field"><label>Margin</label><input type="number" min="8" max="80" data-hf="margin"></div>
          <div class="kk-pl-field"><label>Color</label><input type="color" data-hf="color" style="height:32px;width:100%;border:1px solid #cbd5e1;border-radius:8px;cursor:pointer;"></div>
        </div>
        <div class="kk-pl-field"><label>Page Range (blank = all, e.g. 2-5, 8)</label><input type="text" data-hf="pageRange" placeholder="All pages"></div>
        <label style="display:flex;align-items:center;gap:7px;font-size:12px;font-weight:600;color:#334155;cursor:pointer;">
          <input type="checkbox" data-hf-chk="skipFirst"> Skip Page 1 (Cover Page)
        </label>`;
      opts.querySelectorAll('[data-hf]').forEach(el => {
        const k = el.dataset.hf;
        el.value = state.hf[k];
        el.oninput = () => { state.hf[k] = el.value; updatePreviewOnly(); };
      });
      const skipChk = opts.querySelector('[data-hf-chk="skipFirst"]');
      skipChk.checked = !!state.hf.skipFirst;
      skipChk.onchange = () => { state.hf.skipFirst = skipChk.checked; updatePreviewOnly(); };
      side.appendChild(opts);

      const expBtn = document.createElement('button');
      expBtn.type = 'button';
      expBtn.className = 'kk-pl-btn kk-pl-btn-primary';
      expBtn.disabled = !state.pdfDoc || state.busy;
      expBtn.textContent = '\u2B07\uFE0F Export Numbered PDF';
      expBtn.onclick = exportHeadersFooters;
      side.appendChild(expBtn);

    } else if (state.tab === 'bates') {
      const sampleEnd = state.numPages ? formatBates(state.numPages) : formatBates(10);
      const sampleStart = formatBates(state.bates.skipFirst ? 2 : 1);

      const bCard = document.createElement('div');
      bCard.className = 'kk-pl-card';
      bCard.innerHTML = `
        <div class="kk-pl-card-title">Bates Stamp Format</div>
        <div style="background:#0f172a;color:#38bdf8;font-family:Consolas,monospace;font-size:12px;font-weight:700;padding:8px 10px;border-radius:8px;text-align:center;" id="kk-bates-sample">
          ${sampleStart} \u2192 ${sampleEnd}
        </div>
        <div class="kk-pl-row2">
          <div class="kk-pl-field"><label>Prefix</label><input type="text" data-bt="prefix" placeholder="KAAK-"></div>
          <div class="kk-pl-field"><label>Suffix</label><input type="text" data-bt="suffix" placeholder="Optional"></div>
        </div>
        <div class="kk-pl-row2">
          <div class="kk-pl-field"><label>Start Number</label><input type="number" min="0" data-bt="startNum"></div>
          <div class="kk-pl-field"><label>Zero-Pad Digits</label><input type="number" min="1" max="10" data-bt="digits"></div>
        </div>`;
      bCard.querySelectorAll('[data-bt]').forEach(el => {
        const k = el.dataset.bt;
        el.value = state.bates[k];
        el.oninput = () => {
          state.bates[k] = el.value;
          const sm = bCard.querySelector('#kk-bates-sample');
          if (sm) sm.textContent = `${formatBates(state.bates.skipFirst ? 2 : 1)} \u2192 ${formatBates(state.numPages || 10)}`;
          updatePreviewOnly();
        };
      });
      side.appendChild(bCard);

      const pCard = document.createElement('div');
      pCard.className = 'kk-pl-card';
      pCard.innerHTML = `
        <div class="kk-pl-card-title">Position & Style</div>
        <div class="kk-pl-pos-grid"></div>
        <div class="kk-pl-row3" style="margin-top:4px;">
          <div class="kk-pl-field"><label>Size (pt)</label><input type="number" min="6" max="24" data-bt2="fontSize"></div>
          <div class="kk-pl-field"><label>Margin</label><input type="number" min="8" max="72" data-bt2="margin"></div>
          <div class="kk-pl-field"><label>Color</label><input type="color" data-bt2="color" style="height:32px;width:100%;border:1px solid #cbd5e1;border-radius:8px;cursor:pointer;"></div>
        </div>
        <label style="display:flex;align-items:center;gap:7px;font-size:12px;font-weight:600;color:#334155;cursor:pointer;">
          <input type="checkbox" data-bt-chk="bgPill"> High-contrast white badge behind stamp
        </label>
        <label style="display:flex;align-items:center;gap:7px;font-size:12px;font-weight:600;color:#334155;cursor:pointer;">
          <input type="checkbox" data-bt-chk="skipFirst"> Skip Page 1 (Cover Page)
        </label>`;
      const grid = pCard.querySelector('.kk-pl-pos-grid');
      [
        ['top-left', 'Top Left'], ['top-center', 'Top Center'], ['top-right', 'Top Right'],
        ['bottom-left', 'Bot Left'], ['bottom-center', 'Bot Center'], ['bottom-right', 'Bot Right']
      ].forEach(([val, lbl]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'kk-pl-pos-btn' + (state.bates.position === val ? ' active' : '');
        b.textContent = lbl;
        b.onclick = () => { state.bates.position = val; renderModal(); };
        grid.appendChild(b);
      });
      pCard.querySelectorAll('[data-bt2]').forEach(el => {
        const k = el.dataset.bt2;
        el.value = state.bates[k];
        el.oninput = () => { state.bates[k] = el.value; updatePreviewOnly(); };
      });
      pCard.querySelectorAll('[data-bt-chk]').forEach(chk => {
        const k = chk.dataset.btChk;
        chk.checked = !!state.bates[k];
        chk.onchange = () => { state.bates[k] = chk.checked; renderModal(); };
      });
      side.appendChild(pCard);

      const expBtn = document.createElement('button');
      expBtn.type = 'button';
      expBtn.className = 'kk-pl-btn kk-pl-btn-primary';
      expBtn.disabled = !state.pdfDoc || state.busy;
      expBtn.textContent = '\u2B07\uFE0F Export Bates-Stamped PDF';
      expBtn.onclick = exportBatesPdf;
      side.appendChild(expBtn);

    } else if (state.tab === 'flatten') {
      const fCard = document.createElement('div');
      fCard.className = 'kk-pl-card';
      fCard.innerHTML = `<div class="kk-pl-card-title">Choose Flatten Mode</div>`;

      const modes = [
        {
          id: 'raster',
          title: '\u{1F512} Full Visual Flatten (Recommended)',
          desc: 'Bakes forms, annotations, comments, stamps & layers into print-safe page images. Cannot be edited.'
        },
        {
          id: 'vector',
          title: '\u26A1 Fast Form-Only Flatten (Vector)',
          desc: 'Locks interactive AcroForm fields permanently while keeping text selectable and file size small.'
        }
      ];
      modes.forEach(m => {
        const rc = document.createElement('div');
        rc.className = 'kk-pl-radio-card' + (state.flatten.mode === m.id ? ' active' : '');
        rc.innerHTML = `<div style="font-size:12.5px;font-weight:800;color:#0f172a;">${m.title}</div>
                        <div style="font-size:11px;color:#475569;margin-top:3px;line-height:1.4;">${m.desc}</div>`;
        rc.onclick = () => { state.flatten.mode = m.id; renderModal(); };
        fCard.appendChild(rc);
      });

      if (state.flatten.mode === 'raster') {
        const dpiWrap = document.createElement('div');
        dpiWrap.className = 'kk-pl-field';
        dpiWrap.style.marginTop = '4px';
        dpiWrap.innerHTML = `<label>Output Resolution (DPI)</label>
          <select id="kk-flat-dpi">
            <option value="150">150 DPI — Compact & Fast</option>
            <option value="200">200 DPI — Sharp Balanced (Default)</option>
            <option value="300">300 DPI — High-Res Print Ready</option>
          </select>`;
        const sel = dpiWrap.querySelector('#kk-flat-dpi');
        sel.value = String(state.flatten.dpi);
        sel.onchange = () => { state.flatten.dpi = Number(sel.value); };
        fCard.appendChild(dpiWrap);
      }
      side.appendChild(fCard);

      const expBtn = document.createElement('button');
      expBtn.type = 'button';
      expBtn.className = 'kk-pl-btn kk-pl-btn-primary';
      expBtn.disabled = !state.pdfDoc || state.busy;
      expBtn.textContent = '\u{1F5DC}\uFE0F Flatten & Download PDF';
      expBtn.onclick = exportFlattenedPdf;
      side.appendChild(expBtn);
    }
  }

  function renderStage(stage) {
    stage.innerHTML = '';

    if (!state.pdfDoc) {
      const empty = document.createElement('div');
      empty.className = 'kk-pl-empty';
      empty.innerHTML = `
        <div style="font-size:36px;margin-bottom:8px;">\u{1F4D1}</div>
        <div style="font-size:16px;font-weight:800;color:#0f172a;">Load a PDF to Preview & Polish</div>
        <div style="font-size:12.5px;color:#475569;margin-top:6px;line-height:1.5;">
          Add custom Headers, Footers & Page Numbers, stamp sequential Legal Bates Numbers, or 1-Click Flatten forms and annotations completely offline.
        </div>`;
      stage.appendChild(empty);
      return;
    }

    if (state.tab === 'flatten') {
      const stats = document.createElement('div');
      stats.className = 'kk-pl-stat-grid';
      stats.innerHTML = `
        <div class="kk-pl-stat">
          <div class="kk-pl-stat-val">${state.numPages}</div>
          <div class="kk-pl-stat-lbl">Total Pages</div>
        </div>
        <div class="kk-pl-stat">
          <div class="kk-pl-stat-val">${state.formFieldCount === null ? '--' : state.formFieldCount}</div>
          <div class="kk-pl-stat-lbl">Interactive Form Fields</div>
        </div>
        <div class="kk-pl-stat">
          <div class="kk-pl-stat-val">${state.lastOutSize ? formatBytes(state.lastOutSize) : formatBytes(state.pdfBytes.length)}</div>
          <div class="kk-pl-stat-lbl">${state.lastOutSize ? 'Flattened Output Size' : 'Original File Size'}</div>
        </div>`;
      stage.appendChild(stats);
    }

    // Page navigation bar
    const pager = document.createElement('div');
    pager.className = 'kk-pl-pager';
    pager.innerHTML = `
      <button type="button" id="kk-pl-prev">\u25C0 Prev</button>
      <span>Page ${state.page} of ${state.numPages}</span>
      <button type="button" id="kk-pl-next">Next \u25B6</button>`;
    pager.querySelector('#kk-pl-prev').onclick = () => {
      if (state.page > 1) { state.page--; renderModal(); }
    };
    pager.querySelector('#kk-pl-next').onclick = () => {
      if (state.page < state.numPages) { state.page++; renderModal(); }
    };
    stage.appendChild(pager);

    // Live Canvas Preview
    const wrap = document.createElement('div');
    wrap.className = 'kk-pl-canvas-wrap';
    const canvas = document.createElement('canvas');
    canvas.id = 'kk-pl-preview-canvas';
    wrap.appendChild(canvas);
    stage.appendChild(wrap);

    renderPreviewCanvas(canvas);
  }

  function updatePreviewOnly() {
    if (!modalEl || !state.pdfDoc) return;
    const canvas = modalEl.querySelector('#kk-pl-preview-canvas');
    if (canvas) renderPreviewCanvas(canvas);
  }

  function renderModal() {
    if (!modalEl) return;
    modalEl.querySelectorAll('.kk-pl-tab').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === state.tab);
    });
    const side = modalEl.querySelector('.kk-pl-side');
    const stage = modalEl.querySelector('.kk-pl-stage');
    renderSidebar(side);
    renderStage(stage);
  }

  function ensureModal() {
    if (modalEl) return modalEl;
    injectStyles();
    modalEl = document.createElement('div');
    modalEl.id = 'kk-pdfpolish-modal';
    modalEl.innerHTML = `
      <div class="kk-pl-dialog" role="dialog" aria-label="Kaakitham PDF Polish Studio">
        <div class="kk-pl-head">
          <div class="kk-pl-title">\u{1F4D1} Kaakitham PDF Polish</div>
          <div class="kk-pl-tabs">
            <button type="button" class="kk-pl-tab active" data-tab="headers">\u{1F522} Headers & Page #</button>
            <button type="button" class="kk-pl-tab" data-tab="bates">\u{1F3F7}\uFE0F Bates Numbering</button>
            <button type="button" class="kk-pl-tab" data-tab="flatten">\u{1F5DC}\uFE0F Flatten PDF</button>
          </div>
          <button type="button" class="kk-pl-close" aria-label="Close">\u00D7</button>
        </div>
        <div class="kk-pl-body">
          <div class="kk-pl-side"></div>
          <div class="kk-pl-stage"></div>
        </div>
      </div>`;

    modalEl.addEventListener('click', e => { if (e.target === modalEl) closeModal(); });
    modalEl.querySelector('.kk-pl-close').onclick = closeModal;
    modalEl.querySelectorAll('.kk-pl-tab').forEach(btn => {
      btn.onclick = () => { state.tab = btn.dataset.tab; renderModal(); };
    });
    document.body.appendChild(modalEl);
    return modalEl;
  }

  function openModal(tab) {
    ensureModal();
    if (tab === 'bates' || tab === 'flatten' || tab === 'headers') {
      state.tab = tab;
    }
    modalEl.classList.add('open');
    renderModal();
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('open');
  }

  global.KaakithamPdfPolish = {
    open: openModal,
    openHeaders: () => openModal('headers'),
    openBates: () => openModal('bates'),
    openFlatten: () => openModal('flatten'),
    close: closeModal
  };
})(window);