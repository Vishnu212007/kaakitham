/*!
 * Kaakitham Print Lab v1.0.0 — 100% Offline N-Up, Booklet, Margin Crop,
 * Dark/Sepia Reading Mode & Security Sanitizer for Kaakitham Studio (v1.8.0).
 * Built on KaakithamCore (0 B uploaded).
 */
(function (global) {
  'use strict';

  if (global.KaakithamPrintLab && global.KaakithamPrintLab.__LOADED__) return;

  const A4_W = 595.28;
  const A4_H = 841.89;

  const MODES = [
    { id: '2up', icon: '📄', label: '2-Up', sub: '2 pages / sheet · -50% paper' },
    { id: '4up', icon: '⊞', label: '4-Up Grid', sub: '2×2 grid · -75% paper' },
    { id: 'booklet', icon: '📖', label: 'Booklet', sub: 'Foldable saddle-stitch order' },
    { id: 'crop', icon: '✂️', label: 'Crop Margin', sub: 'Trim excess white border' },
    { id: 'read', icon: '🌙', label: 'Read Mode', sub: 'Dark / Sepia / Crisp B&W' }
  ];

  const READ_FILTERS = {
    dark: { label: 'Dark Invert', css: 'invert(0.92) hue-rotate(180deg)', bg: '#0f172a' },
    sepia: { label: 'Warm Sepia', css: 'sepia(0.45) contrast(1.04) brightness(0.98)', bg: '#f5efe2' },
    bw: { label: 'Crisp B&W', css: 'grayscale(1) contrast(1.45) brightness(1.05)', bg: '#ffffff' }
  };

  const state = {
    isOpen: false,
    processing: false,
    mode: '2up',
    readFilter: 'dark',
    cropPct: 8,
    gutter: 12,
    drawBorders: true,
    sanitize: true,
    file: null,
    name: '',
    bytes: null,
    pageCount: 0,
    lastFile: null
  };

  function getCore() {
    return global.KaakithamCore || null;
  }

  async function ensurePdfLibSafe() {
    const core = getCore();
    if (core && typeof core.ensurePdfLib === 'function') return await core.ensurePdfLib();
    return (global.PDFLib && global.PDFLib.PDFDocument) ? global.PDFLib : null;
  }

  async function ensurePdfJsSafe() {
    const core = getCore();
    if (core && typeof core.ensurePdfJs === 'function') return await core.ensurePdfJs();
    return (global.pdfjsLib && global.pdfjsLib.getDocument) ? global.pdfjsLib : null;
  }

  function formatBytes(b) {
    const core = getCore();
    if (core && typeof core.formatBytes === 'function') return core.formatBytes(b);
    if (!b || b < 1024) return (b || 0) + ' B';
    if (b < 1024 * 1024) return (b / 1024).toFixed(1) + ' KB';
    return (b / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function calcOutputSheets(inputPages, mode) {
    const n = Math.max(0, Number(inputPages) || 0);
    if (!n) return 0;
    if (mode === '2up') return Math.ceil(n / 2);
    if (mode === '4up') return Math.ceil(n / 4);
    if (mode === 'booklet') {
      const padded = Math.ceil(n / 4) * 4;
      return padded / 2;
    }
    return n;
  }

  /**
   * Compute saddle-stitch booklet pairs [leftIdx, rightIdx] (0-based, -1 = blank).
   */
  function computeBookletPairs(totalPages) {
    const n = Math.max(1, Number(totalPages) || 1);
    const padded = Math.ceil(n / 4) * 4;
    const pairs = [];
    let left = padded - 1;
    let right = 0;
    while (right < left) {
      // Front side of sheet: [last, first]
      pairs.push([left < n ? left : -1, right < n ? right : -1]);
      right++;
      left--;
      if (right < left) {
        // Back side of sheet: [second, second-last]
        pairs.push([right < n ? right : -1, left < n ? left : -1]);
        right++;
        left--;
      }
    }
    return pairs;
  }

  async function processPdfBytes(inputBytes, opts) {
    const cfg = Object.assign({
      mode: '2up',
      readFilter: 'dark',
      cropPct: 8,
      gutter: 12,
      drawBorders: true,
      sanitize: true
    }, opts || {});

    const lib = await ensurePdfLibSafe();
    if (!lib || !lib.PDFDocument) throw new Error('pdf-lib engine unavailable. Connect once to cache it.');
    const { PDFDocument, rgb, PDFName } = lib;

    let workBytes = inputBytes instanceof Uint8Array ? inputBytes : new Uint8Array(inputBytes);
    const core = getCore();
    if (cfg.sanitize && core && typeof core.sanitizePdf === 'function') {
      try {
        const s = await core.sanitizePdf(workBytes, { scrubMeta: true });
        workBytes = s.bytes;
      } catch (_) {}
    }

    // Reading Mode (canvas filter pass)
    if (cfg.mode === 'read') {
      const pdfjs = await ensurePdfJsSafe();
      if (!pdfjs || !pdfjs.getDocument) throw new Error('pdf.js renderer unavailable for Reading Mode.');
      const filterInfo = READ_FILTERS[cfg.readFilter] || READ_FILTERS.dark;
      const src = await pdfjs.getDocument({ data: workBytes.slice() }).promise;
      const outDoc = await PDFDocument.create();
      for (let p = 1; p <= src.numPages; p++) {
        const pg = await src.getPage(p);
        const vp = pg.getViewport({ scale: 1.5 });
        const raw = document.createElement('canvas');
        raw.width = Math.max(1, Math.round(vp.width));
        raw.height = Math.max(1, Math.round(vp.height));
        const rctx = raw.getContext('2d');
        rctx.fillStyle = '#ffffff';
        rctx.fillRect(0, 0, raw.width, raw.height);
        await pg.render({ canvasContext: rctx, viewport: vp }).promise;

        const out = document.createElement('canvas');
        out.width = raw.width;
        out.height = raw.height;
        const octx = out.getContext('2d');
        octx.filter = filterInfo.css;
        octx.drawImage(raw, 0, 0);

        const bin = atob(out.toDataURL('image/jpeg', 0.88).split(',')[1]);
        const arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        const jpg = await outDoc.embedJpg(arr);
        const dst = outDoc.addPage([vp.width / 1.5, vp.height / 1.5]);
        dst.drawImage(jpg, { x: 0, y: 0, width: vp.width / 1.5, height: vp.height / 1.5 });
      }
      return await outDoc.save({ updateMetadata: false });
    }

    const srcDoc = await PDFDocument.load(workBytes, { ignoreEncryption: true });
    const srcPages = srcDoc.getPages();
    const outDoc = await PDFDocument.create();

    if (cfg.mode === 'crop') {
      const pct = Math.max(0, Math.min(22, Number(cfg.cropPct) || 0)) / 100;
      const copied = await outDoc.copyPages(srcDoc, srcDoc.getPageIndices());
      copied.forEach((pg) => {
        const { width, height } = pg.getSize();
        const mx = width * pct;
        const my = height * pct;
        if (typeof pg.setCropBox === 'function') {
          pg.setCropBox(mx, my, Math.max(50, width - mx * 2), Math.max(50, height - my * 2));
        }
        outDoc.addPage(pg);
      });
    } else if (cfg.mode === '2up' || cfg.mode === 'booklet') {
      const embedded = await outDoc.embedPages(srcPages);
      const sheetW = A4_H; // Landscape A4
      const sheetH = A4_W;
      const pad = Math.max(8, Number(cfg.gutter) || 12);
      const cellW = (sheetW - pad * 3) / 2;
      const cellH = sheetH - pad * 2;
      const pairs = cfg.mode === 'booklet'
        ? computeBookletPairs(embedded.length)
        : Array.from({ length: Math.ceil(embedded.length / 2) }, (_, i) => [i * 2, i * 2 + 1 < embedded.length ? i * 2 + 1 : -1]);

      pairs.forEach(([lIdx, rIdx]) => {
        const sheet = outDoc.addPage([sheetW, sheetH]);
        [lIdx, rIdx].forEach((srcIdx, slot) => {
          if (srcIdx < 0 || !embedded[srcIdx]) return;
          const ep = embedded[srcIdx];
          const scale = Math.min(cellW / ep.width, cellH / ep.height);
          const drawW = ep.width * scale;
          const drawH = ep.height * scale;
          const baseX = pad + slot * (cellW + pad);
          const x = baseX + (cellW - drawW) / 2;
          const y = pad + (cellH - drawH) / 2;
          sheet.drawPage(ep, { x, y, width: drawW, height: drawH });
          if (cfg.drawBorders) {
            sheet.drawRectangle({ x, y, width: drawW, height: drawH, borderColor: rgb(0.75, 0.78, 0.84), borderWidth: 0.7 });
          }
        });
      });
    } else if (cfg.mode === '4up') {
      const embedded = await outDoc.embedPages(srcPages);
      const sheetW = A4_H;
      const sheetH = A4_W;
      const pad = Math.max(8, Number(cfg.gutter) || 12);
      const cellW = (sheetW - pad * 3) / 2;
      const cellH = (sheetH - pad * 3) / 2;
      for (let i = 0; i < embedded.length; i += 4) {
        const sheet = outDoc.addPage([sheetW, sheetH]);
        for (let slot = 0; slot < 4; slot++) {
          const ep = embedded[i + slot];
          if (!ep) continue;
          const col = slot % 2;
          const row = Math.floor(slot / 2);
          const scale = Math.min(cellW / ep.width, cellH / ep.height);
          const drawW = ep.width * scale;
          const drawH = ep.height * scale;
          const baseX = pad + col * (cellW + pad);
          const baseY = sheetH - pad - (row + 1) * cellH - row * pad;
          const x = baseX + (cellW - drawW) / 2;
          const y = baseY + (cellH - drawH) / 2;
          sheet.drawPage(ep, { x, y, width: drawW, height: drawH });
          if (cfg.drawBorders) {
            sheet.drawRectangle({ x, y, width: drawW, height: drawH, borderColor: rgb(0.75, 0.78, 0.84), borderWidth: 0.7 });
          }
        }
      }
    }

    if (cfg.sanitize) {
      outDoc.setTitle(''); outDoc.setAuthor(''); outDoc.setSubject('');
      outDoc.setKeywords([]); outDoc.setCreator(''); outDoc.setProducer('');
      try { if (outDoc.catalog && PDFName) outDoc.catalog.delete(PDFName.of('Metadata')); } catch (_) {}
    }

    return await outDoc.save({ updateMetadata: !cfg.sanitize });
  }

  function injectStyles() {
    if (document.getElementById('kk-plab-style')) return;
    const style = document.createElement('style');
    style.id = 'kk-plab-style';
    style.textContent = `
      #kk-plab-backdrop {
        position: fixed; inset: 0; z-index: 100062;
        background: rgba(15, 23, 42, 0.62); backdrop-filter: blur(10px);
        display: none; align-items: center; justify-content: center; padding: 18px;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      }
      #kk-plab-backdrop.open { display: flex; }
      .kk-plab-modal {
        width: min(920px, 95vw); max-height: 90vh;
        background: #ffffff; color: #0f172a; border-radius: 18px;
        box-shadow: 0 28px 80px rgba(15, 23, 42, 0.35), 0 0 0 1px rgba(148,163,184,0.22);
        display: flex; flex-direction: column; overflow: hidden;
      }
      body.dark .kk-plab-modal, html.dark .kk-plab-modal { background: #0f172a; color: #f1f5f9; }
      .kk-plab-hdr {
        display: flex; align-items: center; justify-content: space-between; gap: 12px;
        padding: 14px 20px; border-bottom: 1px solid rgba(148,163,184,0.22);
        background: linear-gradient(135deg, rgba(14,165,233,0.08), rgba(79,70,229,0.05));
      }
      .kk-plab-hdr-left { display: flex; align-items: center; gap: 12px; }
      .kk-plab-logo {
        width: 38px; height: 38px; border-radius: 11px;
        background: linear-gradient(135deg, #0284c7, #4f46e5); color: #fff;
        display: grid; place-items: center; font-size: 19px;
      }
      .kk-plab-hdr h2 { margin: 0; font-size: 16px; font-weight: 700; }
      .kk-plab-hdr p { margin: 2px 0 0; font-size: 12px; color: #64748b; }
      .kk-plab-close {
        width: 34px; height: 34px; border-radius: 9px;
        border: 1px solid rgba(148,163,184,0.3); background: transparent; color: inherit; font-size: 18px; cursor: pointer;
      }
      .kk-plab-body { padding: 18px 20px; overflow-y: auto; display: flex; flex-direction: column; gap: 16px; }
      .kk-plab-modes { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; }
      .kk-plab-mode {
        padding: 10px 8px; border-radius: 12px; border: 1px solid rgba(148,163,184,0.28);
        background: #f8fafc; color: inherit; cursor: pointer; text-align: center; transition: all 0.14s ease;
      }
      body.dark .kk-plab-mode, html.dark .kk-plab-mode { background: #1e293b; }
      .kk-plab-mode.active { border-color: #0284c7; background: rgba(2,132,199,0.12); color: #0284c7; }
      body.dark .kk-plab-mode.active, html.dark .kk-plab-mode.active { color: #38bdf8; }
      .kk-plab-mode strong { display: block; font-size: 12.5px; margin-top: 4px; }
      .kk-plab-mode span { display: block; font-size: 10px; color: #64748b; margin-top: 2px; }
      .kk-plab-grid { display: grid; grid-template-columns: 1.05fr 0.95fr; gap: 14px; }
      .kk-plab-drop {
        border: 2px dashed rgba(2,132,199,0.4); border-radius: 14px; padding: 20px 14px;
        text-align: center; cursor: pointer; background: rgba(2,132,199,0.03);
        display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px;
      }
      .kk-plab-drop.dragover { border-color: #0284c7; background: rgba(2,132,199,0.12); }
      .kk-plab-opts {
        border: 1px solid rgba(148,163,184,0.24); border-radius: 14px; padding: 14px;
        background: rgba(248,250,252,0.7); display: flex; flex-direction: column; gap: 10px;
      }
      body.dark .kk-plab-opts, html.dark .kk-plab-opts { background: #1e293b; }
      .kk-plab-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 12.5px; }
      .kk-plab-pills { display: flex; gap: 6px; flex-wrap: wrap; }
      .kk-plab-pill-btn {
        padding: 5px 10px; border-radius: 8px; border: 1px solid rgba(148,163,184,0.3);
        background: #fff; color: inherit; font-size: 11.5px; font-weight: 600; cursor: pointer;
      }
      body.dark .kk-plab-pill-btn, html.dark .kk-plab-pill-btn { background: #0f172a; }
      .kk-plab-pill-btn.active { background: #0284c7; border-color: #0284c7; color: #fff; }
      .kk-plab-summary {
        padding: 10px 14px; border-radius: 11px; background: rgba(16,185,129,0.1);
        border: 1px solid rgba(16,185,129,0.25); color: #047857; font-size: 12.5px; font-weight: 600;
        display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
      }
      body.dark .kk-plab-summary, html.dark .kk-plab-summary { color: #6ee7b7; }
      .kk-plab-ftr {
        padding: 13px 20px; border-top: 1px solid rgba(148,163,184,0.22);
        display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
      }
      .kk-plab-btn {
        padding: 10px 18px; border-radius: 11px; border: none;
        background: linear-gradient(135deg, #0284c7, #4f46e5); color: #fff;
        font-size: 13px; font-weight: 700; cursor: pointer;
      }
      .kk-plab-btn:disabled { opacity: 0.5; cursor: not-allowed; }
      .kk-plab-sec-btn {
        padding: 8px 12px; border-radius: 9px; border: 1px solid rgba(2,132,199,0.35);
        background: rgba(2,132,199,0.08); color: #0284c7; font-size: 12px; font-weight: 600; cursor: pointer;
      }
      @media (max-width: 760px) {
        .kk-plab-modes { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .kk-plab-grid { grid-template-columns: 1fr; }
      }
    `;
    document.head.appendChild(style);
  }

  function ensureModal() {
    injectStyles();
    let el = document.getElementById('kk-plab-backdrop');
    if (el) return el;

    el = document.createElement('div');
    el.id = 'kk-plab-backdrop';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'Kaakitham Print Lab');

    el.innerHTML = `
      <div class="kk-plab-modal">
        <div class="kk-plab-hdr">
          <div class="kk-plab-hdr-left">
            <div class="kk-plab-logo">&#x1F5A8;&#xFE0F;</div>
            <div>
              <h2>Kaakitham Print Lab</h2>
              <p>N-Up (2-Up / 4-Up) &middot; Booklet Fold &middot; Margin Crop &middot; Reading Mode &middot; PDF Sanitizer</p>
            </div>
          </div>
          <button type="button" class="kk-plab-close" id="kkPlabClose">&times;</button>
        </div>
        <div class="kk-plab-body">
          <div class="kk-plab-modes" id="kkPlabModes">
            ${MODES.map((m) => `<button type="button" class="kk-plab-mode ${m.id === state.mode ? 'active' : ''}" data-mode="${m.id}"><div style="font-size:20px;">${m.icon}</div><strong>${m.label}</strong><span>${m.sub}</span></button>`).join('')}
          </div>
          <div class="kk-plab-grid">
            <div class="kk-plab-drop" id="kkPlabDrop">
              <div style="font-size:28px;">&#x1F4C4;</div>
              <strong id="kkPlabFileTitle">Drop a PDF Here</strong>
              <span id="kkPlabFileSub" style="font-size:12px;color:#64748b;">100% local · 0 B uploaded</span>
              <div style="display:flex;gap:8px;margin-top:4px;">
                <button type="button" class="kk-plab-sec-btn" id="kkPlabPickBtn">Choose PDF</button>
                <button type="button" class="kk-plab-sec-btn" id="kkPlabDemoBtn">&#x26A1; Demo 6-Pg PDF</button>
              </div>
              <input type="file" id="kkPlabInput" accept=".pdf,application/pdf" style="display:none;" />
            </div>
            <div class="kk-plab-opts">
              <div class="kk-plab-row" id="kkPlabGutterRow">
                <label>Margin Gutter (<span id="kkPlabGutterVal">12</span> pt)</label>
                <input type="range" id="kkPlabGutter" min="4" max="32" value="12" />
              </div>
              <div class="kk-plab-row" id="kkPlabCropRow" style="display:none;">
                <label>Trim White Border (<span id="kkPlabCropVal">8</span>%)</label>
                <input type="range" id="kkPlabCrop" min="2" max="20" value="8" />
              </div>
              <div id="kkPlabReadRow" style="display:none;">
                <div style="font-size:11.5px;font-weight:600;margin-bottom:6px;">Reading Filter</div>
                <div class="kk-plab-pills" id="kkPlabReadPills">
                  ${Object.keys(READ_FILTERS).map((k) => `<button type="button" class="kk-plab-pill-btn ${k === state.readFilter ? 'active' : ''}" data-rf="${k}">${READ_FILTERS[k].label}</button>`).join('')}
                </div>
              </div>
              <label class="kk-plab-row" style="cursor:pointer;">
                <span>Draw subtle page frames</span>
                <input type="checkbox" id="kkPlabBorders" checked />
              </label>
              <label class="kk-plab-row" style="cursor:pointer;">
                <span>&#x1F6E1;&#xFE0F; Sanitize (strip JS, OpenAction &amp; XMP)</span>
                <input type="checkbox" id="kkPlabSanitize" checked />
              </label>
            </div>
          </div>
          <div class="kk-plab-summary" id="kkPlabSummary">
            <span>Ready &mdash; load a PDF (or click Demo 6-Pg PDF) to preview paper savings.</span>
          </div>
        </div>
        <div class="kk-plab-ftr">
          <span id="kkPlabStatus" style="font-size:12px;color:#64748b;font-weight:600;">100% Local Processing</span>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <span id="kkPlabHandoff" style="display:none;gap:6px;">
              <button type="button" class="kk-plab-sec-btn" id="kkPlabToCompress">&#x1F4C9; Compress</button>
              <button type="button" class="kk-plab-sec-btn" id="kkPlabToLock">&#x1F510; Lock</button>
            </span>
            <button type="button" class="kk-plab-btn" id="kkPlabRunBtn" disabled>&#x2728; Generate PDF</button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(el);
    bindEvents(el);
    syncUi();
    return el;
  }

  function syncUi() {
    document.querySelectorAll('#kkPlabModes .kk-plab-mode').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-mode') === state.mode);
    });
    const showGutter = ['2up', '4up', 'booklet'].includes(state.mode);
    const gutterRow = document.getElementById('kkPlabGutterRow');
    const cropRow = document.getElementById('kkPlabCropRow');
    const readRow = document.getElementById('kkPlabReadRow');
    if (gutterRow) gutterRow.style.display = showGutter ? 'flex' : 'none';
    if (cropRow) cropRow.style.display = state.mode === 'crop' ? 'flex' : 'none';
    if (readRow) readRow.style.display = state.mode === 'read' ? 'block' : 'none';

    const titleEl = document.getElementById('kkPlabFileTitle');
    const subEl = document.getElementById('kkPlabFileSub');
    const sumEl = document.getElementById('kkPlabSummary');
    const runBtn = document.getElementById('kkPlabRunBtn');

    if (state.bytes && state.pageCount) {
      if (titleEl) titleEl.textContent = state.name;
      if (subEl) subEl.textContent = `${state.pageCount} pages · ${formatBytes(state.bytes.byteLength)}`;
      const outSheets = calcOutputSheets(state.pageCount, state.mode);
      const savedPct = state.pageCount > 0 ? Math.max(0, Math.round((1 - outSheets / state.pageCount) * 100)) : 0;
      if (sumEl) {
        sumEl.innerHTML = showGutter
          ? `<span>${state.pageCount} input pages &rarr; <strong>${outSheets} landscape sheet${outSheets === 1 ? '' : 's'}</strong></span><span>Saves ~${savedPct}% paper</span>`
          : `<span>${state.pageCount} pages &rarr; <strong>${state.mode === 'crop' ? 'Border-cropped' : READ_FILTERS[state.readFilter].label}</strong> PDF</span><span>${state.sanitize ? 'Sanitized + XMP Clean' : 'Original Metadata'}</span>`;
      }
      if (runBtn) runBtn.disabled = state.processing;
    } else if (runBtn) {
      runBtn.disabled = true;
    }
  }

  async function loadPdfFile(file) {
    if (!file) return;
    const status = document.getElementById('kkPlabStatus');
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const lib = await ensurePdfLibSafe();
      let count = 1;
      if (lib && lib.PDFDocument) {
        const doc = await lib.PDFDocument.load(bytes, { ignoreEncryption: true });
        count = doc.getPageCount();
      }
      state.file = file;
      state.name = file.name || 'document.pdf';
      state.bytes = bytes;
      state.pageCount = count;
      if (status) status.textContent = `Loaded ${state.name} (${count} pages).`;
      syncUi();
    } catch (err) {
      if (status) status.textContent = 'Could not read PDF: ' + (err.message || err);
    }
  }

  async function loadDemoPdf() {
    const status = document.getElementById('kkPlabStatus');
    const lib = await ensurePdfLibSafe();
    if (!lib || !lib.PDFDocument) {
      if (status) status.textContent = 'pdf-lib not cached yet. Connect once to cache it.';
      return;
    }
    const { PDFDocument, StandardFonts, rgb } = lib;
    const doc = await PDFDocument.create();
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    for (let i = 1; i <= 6; i++) {
      const pg = doc.addPage([A4_W, A4_H]);
      pg.drawRectangle({ x: 40, y: 40, width: A4_W - 80, height: A4_H - 80, borderColor: rgb(0.2, 0.45, 0.85), borderWidth: 2 });
      pg.drawText(`Demo Lecture Page ${i}`, { x: 150, y: A4_H / 2 + 20, size: 28, font: bold, color: rgb(0.1, 0.14, 0.24) });
      pg.drawText('Test 2-Up, 4-Up Grid, Booklet Fold, Crop or Dark Reading Mode!', { x: 96, y: A4_H / 2 - 20, size: 12, font: bold, color: rgb(0.38, 0.45, 0.55) });
    }
    const bytes = await doc.save();
    state.name = 'Demo_6_Page_Notes.pdf';
    state.bytes = bytes;
    state.pageCount = 6;
    state.file = new File([bytes], state.name, { type: 'application/pdf' });
    if (status) status.textContent = 'Loaded 6-page local demo PDF! Pick a layout and click Generate.';
    syncUi();
  }

  function bindEvents(el) {
    el.addEventListener('click', (e) => { if (e.target === el) closeModal(); });
    document.getElementById('kkPlabClose').addEventListener('click', closeModal);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && state.isOpen) closeModal(); });

    document.getElementById('kkPlabModes').addEventListener('click', (e) => {
      const b = e.target.closest('[data-mode]');
      if (!b) return;
      state.mode = b.getAttribute('data-mode');
      syncUi();
    });

    document.getElementById('kkPlabReadPills').addEventListener('click', (e) => {
      const b = e.target.closest('[data-rf]');
      if (!b) return;
      state.readFilter = b.getAttribute('data-rf');
      document.querySelectorAll('#kkPlabReadPills .kk-plab-pill-btn').forEach((x) => {
        x.classList.toggle('active', x.getAttribute('data-rf') === state.readFilter);
      });
      syncUi();
    });

    document.getElementById('kkPlabGutter').addEventListener('input', (e) => {
      state.gutter = Number(e.target.value) || 12;
      document.getElementById('kkPlabGutterVal').textContent = state.gutter;
    });
    document.getElementById('kkPlabCrop').addEventListener('input', (e) => {
      state.cropPct = Number(e.target.value) || 8;
      document.getElementById('kkPlabCropVal').textContent = state.cropPct;
    });
    document.getElementById('kkPlabBorders').addEventListener('change', (e) => { state.drawBorders = e.target.checked; });
    document.getElementById('kkPlabSanitize').addEventListener('change', (e) => { state.sanitize = e.target.checked; syncUi(); });

    const inp = document.getElementById('kkPlabInput');
    const drop = document.getElementById('kkPlabDrop');
    document.getElementById('kkPlabPickBtn').addEventListener('click', (e) => { e.stopPropagation(); inp.click(); });
    document.getElementById('kkPlabDemoBtn').addEventListener('click', (e) => { e.stopPropagation(); loadDemoPdf(); });
    drop.addEventListener('click', (e) => { if (!e.target.closest('button')) inp.click(); });
    inp.addEventListener('change', () => { if (inp.files && inp.files[0]) loadPdfFile(inp.files[0]); inp.value = ''; });
    ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('dragover'); }));
    ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('dragover'); }));
    drop.addEventListener('drop', (e) => { if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) loadPdfFile(e.dataTransfer.files[0]); });

    document.getElementById('kkPlabRunBtn').addEventListener('click', async () => {
      if (!state.bytes || state.processing) return;
      state.processing = true;
      const btn = document.getElementById('kkPlabRunBtn');
      const status = document.getElementById('kkPlabStatus');
      btn.disabled = true;
      if (status) status.textContent = 'Processing locally...';
      try {
        const outBytes = await processPdfBytes(state.bytes, state);
        const base = (state.name || 'document').replace(/\.pdf$/i, '');
        const outName = `${base}_${state.mode}.pdf`;
        const file = new File([outBytes], outName, { type: 'application/pdf' });
        state.lastFile = file;
        const core = getCore();
        if (core && typeof core.downloadFile === 'function') {
          core.downloadFile(outBytes, outName, 'application/pdf');
        } else {
          const url = URL.createObjectURL(file);
          const a = document.createElement('a'); a.href = url; a.download = outName;
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 4000);
        }
        document.getElementById('kkPlabHandoff').style.display = 'inline-flex';
        if (status) status.textContent = `Done! Saved "${outName}" (${formatBytes(outBytes.byteLength)}) locally.`;
      } catch (err) {
        if (status) status.textContent = 'Error: ' + (err.message || err);
      } finally {
        state.processing = false;
        btn.disabled = !state.bytes;
      }
    });

    document.getElementById('kkPlabToCompress').addEventListener('click', () => {
      if (!state.lastFile) return;
      const f = state.lastFile; closeModal();
      const core = getCore(); if (core) core.handoff(f, 'compress');
    });
    document.getElementById('kkPlabToLock').addEventListener('click', () => {
      if (!state.lastFile) return;
      const f = state.lastFile; closeModal();
      const core = getCore(); if (core) core.handoff(f, 'lock');
    });
  }

  function openModal(initialFiles) {
    const el = ensureModal();
    state.isOpen = true;
    el.classList.add('open');
    if (initialFiles && initialFiles[0]) loadPdfFile(initialFiles[0]);
    else syncUi();
  }

  function closeModal() {
    const el = document.getElementById('kk-plab-backdrop');
    if (el) el.classList.remove('open');
    state.isOpen = false;
  }

  const api = {
    __LOADED__: true,
    version: '1.0.0',
    open: openModal,
    close: closeModal,
    runStep: processPdfBytes,
    computeBookletPairs,
    calcOutputSheets
  };

  global.KaakithamPrintLab = api;

  if (global.KaakithamCore && typeof global.KaakithamCore.registerTool === 'function') {
    global.KaakithamCore.registerTool('print-lab', {
      label: 'Print Lab (N-Up / Booklet / Crop / Read Mode)',
      group: 'Layout & Print',
      open: openModal,
      runStep: processPdfBytes
    });
  }
})(window);