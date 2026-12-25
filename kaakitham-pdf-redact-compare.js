/*!
 * Kaakitham PDF Pro Tools (kaakitham-pdf-redact-compare.js) — Milestone 1
 *   1. True Permanent PDF Redaction (Sanitize & Burn-In):
 *      - Draw redaction boxes over sensitive text/images on any page of a PDF
 *        (with optional stamp text like "REDACTED" and custom color).
 *      - Permanently rasterizes redacted pages at crisp 2x DPI and burns solid
 *        redaction boxes into the pixels so underlying text CANNOT be selected
 *        or copied out, then exports a sanitized PDF via pdf-lib.
 *   2. Side-by-Side PDF Compare (Visual Pixel Diff + Text Line Diff):
 *      - Load PDF A (Original) and PDF B (Updated).
 *      - Visual Mode: Side-by-side page viewer + Highlight Diff Canvas that
 *        marks every changed pixel in bright magenta and calculates % changed.
 *      - Text Mode: Extracts text via pdf.js and shows a clean Added (green) /
 *        Removed (red) line-by-line diff report.
 *   100% client-side, offline-first, zero file uploads.
 */
(function (global) {
  'use strict';

  if (global.__kaakithamPdfRedactCompareLoaded) return;
  global.__kaakithamPdfRedactCompareLoaded = true;

  const state = {
    tab: 'redact', // 'redact' | 'compare'
    // Redaction state
    rPdfBytes: null,
    rPdfDoc: null,
    rFileName: '',
    rPage: 1,
    rNumPages: 0,
    rBoxes: {}, // { [pageNum]: [{ x, y, w, h, label, color }] } normalized 0..1
    rColor: '#000000',
    rLabel: 'REDACTED',
    rBusy: false,
    rStatus: '',
    // Compare state
    cDocA: null, cNameA: '',
    cDocB: null, cNameB: '',
    cPage: 1, cMaxPages: 0,
    cView: 'visual', // 'visual' | 'text'
    cDiffPct: null,
    cTextDiff: null,
    cStatus: ''
  };

  let modalEl = null;

  // =========================================================================
  // 1. STYLES
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('kk-pdfpro-styles')) return;
    const style = document.createElement('style');
    style.id = 'kk-pdfpro-styles';
    style.textContent = `
      #kk-pdfpro-modal {
        position: fixed; inset: 0; z-index: 999995;
        background: rgba(15, 23, 42, 0.78); backdrop-filter: blur(6px);
        display: none; align-items: center; justify-content: center;
        padding: 14px; font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
      }
      #kk-pdfpro-modal.open { display: flex; }
      .kk-pp-dialog {
        width: min(1220px, 97vw); max-height: 94vh;
        background: #ffffff; border-radius: 18px; overflow: hidden;
        box-shadow: 0 28px 84px rgba(2, 6, 23, 0.5);
        display: flex; flex-direction: column; color: #0f172a;
      }
      .kk-pp-head {
        display: flex; align-items: center; justify-content: space-between;
        padding: 13px 20px; background: linear-gradient(135deg, #0f172a, #1e293b);
        color: #f8fafc; gap: 10px; flex-wrap: wrap;
      }
      .kk-pp-title { font-size: 16px; font-weight: 800; display: flex; align-items: center; gap: 8px; }
      .kk-pp-tabs { display: flex; gap: 6px; background: rgba(255,255,255,0.12); padding: 4px; border-radius: 10px; }
      .kk-pp-tab {
        border: none; background: transparent; color: #cbd5e1; padding: 7px 14px;
        border-radius: 7px; font-size: 12.5px; font-weight: 700; cursor: pointer;
      }
      .kk-pp-tab.active { background: #dc2626; color: #fff; box-shadow: 0 2px 10px rgba(220,38,38,0.45); }
      .kk-pp-close {
        border: none; background: rgba(255,255,255,0.14); color: #fff;
        width: 32px; height: 32px; border-radius: 8px; font-size: 18px; cursor: pointer;
      }
      .kk-pp-close:hover { background: #ef4444; }
      .kk-pp-body {
        display: grid; grid-template-columns: 315px 1fr; flex: 1; min-height: 0; overflow: hidden;
      }
      @media (max-width: 880px) {
        .kk-pp-body { grid-template-columns: 1fr; overflow-y: auto; }
      }
      .kk-pp-side {
        padding: 15px; overflow-y: auto; border-right: 1px solid #e2e8f0;
        background: #f8fafc; display: flex; flex-direction: column; gap: 11px;
      }
      .kk-pp-stage {
        padding: 16px; overflow: auto; background: #cbd5e1;
        display: flex; flex-direction: column; align-items: center; gap: 12px;
      }
      .kk-pp-field { display: flex; flex-direction: column; gap: 4px; }
      .kk-pp-field label { font-size: 11.5px; font-weight: 700; color: #334155; }
      .kk-pp-field input[type="text"], .kk-pp-field select {
        width: 100%; box-sizing: border-box; padding: 7px 10px;
        border: 1px solid #cbd5e1; border-radius: 8px; font-size: 12.5px; background: #fff; color: #0f172a;
      }
      .kk-pp-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .kk-pp-btn {
        border: none; border-radius: 9px; padding: 9px 13px; font-size: 12.5px;
        font-weight: 700; cursor: pointer; display: inline-flex; align-items: center;
        justify-content: center; gap: 6px;
      }
      .kk-pp-btn:disabled { opacity: 0.55; cursor: not-allowed; }
      .kk-pp-btn.danger  { background: linear-gradient(135deg, #dc2626, #991b1b); color: #fff; }
      .kk-pp-btn.primary { background: linear-gradient(135deg, #2563eb, #4f46e5); color: #fff; }
      .kk-pp-btn.ghost   { background: #fff; color: #1e293b; border: 1px solid #cbd5e1; }
      .kk-pp-tip {
        font-size: 11.5px; color: #334155; background: #fef2f2; border: 1px solid #fecaca;
        padding: 8px 10px; border-radius: 8px; line-height: 1.4;
      }
      .kk-pp-status {
        font-size: 11.5px; color: #1e293b; background: #eff6ff; border: 1px solid #bfdbfe;
        padding: 7px 10px; border-radius: 8px; line-height: 1.4;
      }
      .kk-pp-canvas-wrap {
        position: relative; display: inline-block; background: #fff;
        box-shadow: 0 14px 36px rgba(15,23,42,0.28); border-radius: 6px; overflow: hidden;
        cursor: crosshair; user-select: none; touch-action: none;
      }
      .kk-pp-canvas-wrap canvas { display: block; max-width: 100%; height: auto; }
      .kk-pp-box {
        position: absolute; box-sizing: border-box; border: 2px dashed #ef4444;
        display: flex; align-items: center; justify-content: center;
        color: #ffffff; font-weight: 900; font-size: 11px; letter-spacing: 1px;
        pointer-events: auto;
      }
      .kk-pp-box button {
        position: absolute; top: -10px; right: -10px; width: 20px; height: 20px;
        border-radius: 50%; border: none; background: #ef4444; color: #fff;
        font-size: 12px; font-weight: 800; cursor: pointer; line-height: 1;
      }
      .kk-pp-cmp-grid {
        display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; width: 100%;
      }
      @media (max-width: 980px) { .kk-pp-cmp-grid { grid-template-columns: 1fr; } }
      .kk-pp-cmp-card {
        background: #fff; border-radius: 10px; padding: 10px;
        box-shadow: 0 8px 24px rgba(15,23,42,0.16); display: flex; flex-direction: column; gap: 6px;
      }
      .kk-pp-cmp-card canvas { width: 100%; height: auto; border: 1px solid #e2e8f0; border-radius: 6px; }
      .kk-pp-diff-list {
        width: 100%; max-width: 820px; background: #fff; border-radius: 12px; padding: 14px;
        box-shadow: 0 10px 28px rgba(15,23,42,0.16); font-family: ui-monospace, Consolas, monospace;
        font-size: 12px; line-height: 1.55; display: flex; flex-direction: column; gap: 3px;
      }
      .kk-diff-add { background: #dcfce7; color: #14532d; padding: 2px 6px; border-radius: 4px; }
      .kk-diff-del { background: #fee2e2; color: #7f1d1d; padding: 2px 6px; border-radius: 4px; text-decoration: line-through; }
      .kk-diff-eq  { color: #64748b; padding: 2px 6px; }
    `;
    document.head.appendChild(style);
  }

  function esc(s) {
    return String(s || '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // =========================================================================
  // 2. PDF.JS & PDF-LIB HELPERS
  // =========================================================================
  function getPdfJs() {
    return global.pdfjsLib || global['pdfjs-dist/build/pdf'] || null;
  }

  async function loadPdfFromFile(file) {
    const pdfjs = getPdfJs();
    if (!pdfjs) throw new Error('pdf.js is not loaded on this page.');
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    const doc = await pdfjs.getDocument({ data: bytes.slice(0) }).promise;
    return { doc, bytes, name: file.name };
  }

  async function renderPdfPageToCanvas(pdfDoc, pageNum, canvas, scale) {
    const page = await pdfDoc.getPage(pageNum);
    const vp = page.getViewport({ scale: scale || 1.35 });
    canvas.width = Math.round(vp.width);
    canvas.height = Math.round(vp.height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    return vp;
  }

  async function extractPageLines(pdfDoc, pageNum) {
    if (!pdfDoc || pageNum > pdfDoc.numPages) return [];
    const page = await pdfDoc.getPage(pageNum);
    const content = await page.getTextContent();
    const rows = new Map();
    for (const item of content.items || []) {
      const str = (item.str || '').trim();
      if (!str) continue;
      const y = Math.round((item.transform?.[5] || 0) / 4) * 4;
      if (!rows.has(y)) rows.set(y, []);
      rows.get(y).push({ x: item.transform?.[4] || 0, str });
    }
    return Array.from(rows.entries())
      .sort((a, b) => b[0] - a[0])
      .map(([, parts]) => parts.sort((a, b) => a.x - b.x).map(p => p.str).join(' '));
  }

  // =========================================================================
  // 3. PERMANENT PIXEL-BURNED REDACTION EXPORT
  // =========================================================================
  async function exportRedactedPdf() {
    if (!state.rPdfDoc || !state.rPdfBytes) return;
    if (!global.PDFLib || !global.PDFLib.PDFDocument) {
      alert('pdf-lib is required to save the redacted PDF. Make sure PDFLib is loaded.');
      return;
    }
    state.rBusy = true;
    state.rStatus = 'Burning permanent redactions into PDF pages...';
    renderModal();

    try {
      const { PDFDocument } = global.PDFLib;
      const outPdf = await PDFDocument.create();
      const srcPdf = await PDFDocument.load(state.rPdfBytes);

      for (let p = 1; p <= state.rNumPages; p++) {
        const boxes = state.rBoxes[p] || [];
        if (!boxes.length) {
          // Untouched page: copy verbatim to keep vector sharpness & speed
          const [copied] = await outPdf.copyPages(srcPdf, [p - 1]);
          outPdf.addPage(copied);
          continue;
        }
        // Redacted page: rasterize at 2.0x DPI and permanently burn boxes into pixels
        const off = document.createElement('canvas');
        await renderPdfPageToCanvas(state.rPdfDoc, p, off, 2.0);
        const ctx = off.getContext('2d');
        for (const b of boxes) {
          const rx = b.x * off.width;
          const ry = b.y * off.height;
          const rw = b.w * off.width;
          const rh = b.h * off.height;
          ctx.fillStyle = b.color || '#000000';
          ctx.fillRect(rx, ry, rw, rh);
          if (b.label) {
            ctx.fillStyle = b.color === '#ffffff' ? '#0f172a' : '#ffffff';
            const fontPx = Math.max(12, Math.min(26, Math.round(rh * 0.45)));
            ctx.font = `900 ${fontPx}px "Segoe UI", Arial, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(b.label, rx + rw / 2, ry + rh / 2, Math.max(20, rw - 8));
          }
        }
        const pngDataUrl = off.toDataURL('image/png');
        const pngBytes = await fetch(pngDataUrl).then(r => r.arrayBuffer());
        const pngImg = await outPdf.embedPng(pngBytes);

        // Preserve original page physical dimensions in points
        const origPage = srcPdf.getPage(p - 1);
        const { width, height } = origPage.getSize();
        const newPage = outPdf.addPage([width, height]);
        newPage.drawImage(pngImg, { x: 0, y: 0, width, height });
      }

      const finalBytes = await outPdf.save();
      const blob = new Blob([finalBytes], { type: 'application/pdf' });
      const a = document.createElement('a');
      const base = (state.rFileName || 'document.pdf').replace(/\.pdf$/i, '');
      a.download = `${base}-REDACTED.pdf`;
      a.href = URL.createObjectURL(blob);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      state.rStatus = `Exported ${base}-REDACTED.pdf! Underlying text on redacted pages is permanently stripped.`;
    } catch (err) {
      state.rStatus = `Redaction export failed: ${err.message}`;
    } finally {
      state.rBusy = false;
      renderModal();
    }
  }

  // =========================================================================
  // 4. SIDE-BY-SIDE VISUAL & TEXT DIFF ENGINE
  // =========================================================================
  function computeLineDiff(linesA, linesB) {
    const setA = new Set(linesA);
    const setB = new Set(linesB);
    const out = [];
    let added = 0, removed = 0;
    const maxLen = Math.max(linesA.length, linesB.length);
    for (let i = 0; i < maxLen; i++) {
      const a = linesA[i];
      const b = linesB[i];
      if (a === b && a !== undefined) {
        out.push({ kind: 'eq', text: a });
      } else {
        if (a !== undefined && !setB.has(a)) { out.push({ kind: 'del', text: a }); removed++; }
        else if (a !== undefined) { out.push({ kind: 'eq', text: a }); }
        if (b !== undefined && !setA.has(b)) { out.push({ kind: 'add', text: b }); added++; }
      }
    }
    return { rows: out, added, removed };
  }

  async function runComparePage(stageEl) {
    if (!state.cDocA || !state.cDocB) return;
    const p = state.cPage;

    if (state.cView === 'text') {
      const [la, lb] = await Promise.all([
        extractPageLines(state.cDocA, p),
        extractPageLines(state.cDocB, p)
      ]);
      const diff = computeLineDiff(la, lb);
      state.cTextDiff = diff;
      const list = stageEl.querySelector('#kkc-diff-list');
      if (list) {
        list.innerHTML = `
          <div style="display:flex;gap:12px;margin-bottom:8px;font-family:'Segoe UI',sans-serif;font-weight:700;font-size:12.5px;">
            <span style="color:#15803d;">+${diff.added} Added lines</span>
            <span style="color:#b91c1c;">-${diff.removed} Removed lines</span>
            <span style="color:#475569;">Page ${p} of ${state.cMaxPages}</span>
          </div>` +
          (diff.rows.length
            ? diff.rows.map(r => `<div class="kk-diff-${r.kind}">${r.kind === 'add' ? '+ ' : r.kind === 'del' ? '- ' : '  '}${esc(r.text)}</div>`).join('')
            : '<div class="kk-diff-eq">No text layer detected on this page (try Visual Pixel Diff).</div>');
      }
      return;
    }

    const canA = stageEl.querySelector('#kkc-can-a');
    const canB = stageEl.querySelector('#kkc-can-b');
    const canD = stageEl.querySelector('#kkc-can-d');
    if (!canA || !canB || !canD) return;

    if (p <= state.cDocA.numPages) await renderPdfPageToCanvas(state.cDocA, p, canA, 1.15);
    else { canA.width = 400; canA.height = 520; canA.getContext('2d').clearRect(0, 0, 400, 520); }

    if (p <= state.cDocB.numPages) await renderPdfPageToCanvas(state.cDocB, p, canB, 1.15);
    else { canB.width = 400; canB.height = 520; canB.getContext('2d').clearRect(0, 0, 400, 520); }

    const w = Math.max(canA.width, canB.width);
    const h = Math.max(canA.height, canB.height);
    canD.width = w; canD.height = h;
    const ctxD = canD.getContext('2d');

    const tmpA = document.createElement('canvas'); tmpA.width = w; tmpA.height = h;
    tmpA.getContext('2d').drawImage(canA, 0, 0);
    const tmpB = document.createElement('canvas'); tmpB.width = w; tmpB.height = h;
    tmpB.getContext('2d').drawImage(canB, 0, 0);

    const dA = tmpA.getContext('2d').getImageData(0, 0, w, h).data;
    const dB = tmpB.getContext('2d').getImageData(0, 0, w, h).data;
    const out = ctxD.createImageData(w, h);
    let diffPixels = 0;

    for (let i = 0; i < dA.length; i += 4) {
      const dr = Math.abs(dA[i] - dB[i]);
      const dg = Math.abs(dA[i + 1] - dB[i + 1]);
      const db = Math.abs(dA[i + 2] - dB[i + 2]);
      if (dr + dg + db > 42) {
        diffPixels++;
        out.data[i] = 225;     // Bright crimson/magenta highlight
        out.data[i + 1] = 29;
        out.data[i + 2] = 72;
        out.data[i + 3] = 255;
      } else {
        // Muted grayscale ghost of page B so changes pop visually
        const gray = Math.round(dB[i] * 0.299 + dB[i + 1] * 0.587 + dB[i + 2] * 0.114);
        const soft = Math.min(255, Math.round(gray * 0.45 + 140));
        out.data[i] = soft;
        out.data[i + 1] = soft;
        out.data[i + 2] = soft;
        out.data[i + 3] = 255;
      }
    }
    ctxD.putImageData(out, 0, 0);
    const pct = ((diffPixels / (w * h)) * 100).toFixed(2);
    const badge = stageEl.querySelector('#kkc-diff-badge');
    if (badge) {
      badge.textContent = diffPixels === 0
        ? 'Identical page (0.00% difference)'
        : `${pct}% pixels changed (${diffPixels.toLocaleString()} px highlighted in red)`;
    }
  }

  // =========================================================================
  // 5. REDACTION CANVAS INTERACTION (DRAG TO DRAW BOXES)
  // =========================================================================
  function mountRedactionOverlay(wrapEl) {
    wrapEl.querySelectorAll('.kk-pp-box').forEach(n => n.remove());
    const boxes = state.rBoxes[state.rPage] || [];
    boxes.forEach((b, idx) => {
      const div = document.createElement('div');
      div.className = 'kk-pp-box';
      div.style.cssText = `left:${b.x * 100}%;top:${b.y * 100}%;width:${b.w * 100}%;height:${b.h * 100}%;background:${b.color};color:${b.color === '#ffffff' ? '#0f172a' : '#fff'};`;
      div.innerHTML = `<span>${esc(b.label)}</span><button type="button" title="Remove">×</button>`;
      div.querySelector('button').onclick = e => {
        e.stopPropagation();
        boxes.splice(idx, 1);
        mountRedactionOverlay(wrapEl);
        renderSidebarOnly();
      };
      wrapEl.appendChild(div);
    });
  }

  function bindRedactionDrawing(wrapEl) {
    let startX = 0, startY = 0, draft = null;
    wrapEl.onpointerdown = e => {
      if (e.target.closest('button')) return;
      const r = wrapEl.getBoundingClientRect();
      startX = (e.clientX - r.left) / r.width;
      startY = (e.clientY - r.top) / r.height;
      draft = document.createElement('div');
      draft.className = 'kk-pp-box';
      draft.style.background = state.rColor;
      draft.style.opacity = '0.75';
      wrapEl.appendChild(draft);
      wrapEl.setPointerCapture(e.pointerId);
    };
    wrapEl.onpointermove = e => {
      if (!draft) return;
      const r = wrapEl.getBoundingClientRect();
      const curX = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      const curY = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
      const x = Math.min(startX, curX), y = Math.min(startY, curY);
      const w = Math.abs(curX - startX), h = Math.abs(curY - startY);
      draft.style.left = (x * 100) + '%';
      draft.style.top = (y * 100) + '%';
      draft.style.width = (w * 100) + '%';
      draft.style.height = (h * 100) + '%';
      draft._rect = { x, y, w, h };
    };
    wrapEl.onpointerup = () => {
      if (!draft) return;
      const rect = draft._rect;
      draft.remove();
      draft = null;
      if (rect && rect.w > 0.01 && rect.h > 0.01) {
        if (!state.rBoxes[state.rPage]) state.rBoxes[state.rPage] = [];
        state.rBoxes[state.rPage].push({
          x: rect.x, y: rect.y, w: rect.w, h: rect.h,
          color: state.rColor, label: state.rLabel
        });
        mountRedactionOverlay(wrapEl);
        renderSidebarOnly();
      }
    };
  }

  // =========================================================================
  // 6. MODAL RENDERING
  // =========================================================================
  function countTotalRedactions() {
    return Object.values(state.rBoxes).reduce((sum, arr) => sum + (arr ? arr.length : 0), 0);
  }

  function renderSidebarOnly() {
    if (!modalEl) return;
    const sb = modalEl.querySelector('.kk-pp-side');
    if (state.tab === 'redact') {
      const total = countTotalRedactions();
      const onPage = (state.rBoxes[state.rPage] || []).length;
      sb.innerHTML = `
        <div class="kk-pp-tip">
          <strong>True Permanent Redaction:</strong> Drag boxes over sensitive info (IDs, phone numbers, prices). When exported, redacted pages are burned into pixels so hidden text can never be copied.
        </div>
        <div class="kk-pp-field">
          <label>1. Open PDF to Redact</label>
          <input type="file" id="kkr-pdf-in" accept="application/pdf" style="font-size:11.5px;" />
        </div>
        <div class="kk-pp-row">
          <div class="kk-pp-field">
            <label>Box Color</label>
            <select id="kkr-col">
              <option value="#000000" ${state.rColor === '#000000' ? 'selected' : ''}>Solid Black</option>
              <option value="#1e293b" ${state.rColor === '#1e293b' ? 'selected' : ''}>Dark Slate</option>
              <option value="#ffffff" ${state.rColor === '#ffffff' ? 'selected' : ''}>White-Out</option>
            </select>
          </div>
          <div class="kk-pp-field">
            <label>Overlay Stamp</label>
            <input type="text" id="kkr-lbl" value="${esc(state.rLabel)}" placeholder="REDACTED" />
          </div>
        </div>
        ${state.rNumPages ? `
          <div class="kk-pp-row">
            <button type="button" class="kk-pp-btn ghost" id="kkr-prev" ${state.rPage <= 1 ? 'disabled' : ''}>← Prev</button>
            <button type="button" class="kk-pp-btn ghost" id="kkr-next" ${state.rPage >= state.rNumPages ? 'disabled' : ''}>Next →</button>
          </div>
          <div style="font-size:12px;font-weight:700;color:#334155;text-align:center;">
            Page ${state.rPage} of ${state.rNumPages} • ${onPage} box(es) here (${total} total)
          </div>
          <button type="button" class="kk-pp-btn ghost" id="kkr-clr" ${onPage === 0 ? 'disabled' : ''}>Clear Boxes on This Page</button>
          <button type="button" class="kk-pp-btn danger" id="kkr-exp" ${state.rBusy || total === 0 ? 'disabled' : ''}>
            ${state.rBusy ? 'Sanitizing PDF...' : '\u{1F512} Burn & Export Redacted PDF'}
          </button>
        ` : ''}
        ${state.rStatus ? `<div class="kk-pp-status">${esc(state.rStatus)}</div>` : ''}
      `;

      sb.querySelector('#kkr-pdf-in').onchange = async e => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        try {
          const loaded = await loadPdfFromFile(f);
          state.rPdfDoc = loaded.doc;
          state.rPdfBytes = loaded.bytes;
          state.rFileName = loaded.name;
          state.rNumPages = loaded.doc.numPages;
          state.rPage = 1;
          state.rBoxes = {};
          state.rStatus = `Loaded "${loaded.name}" (${loaded.doc.numPages} pages). Drag on the page to draw redaction boxes.`;
          renderModal();
        } catch (err) {
          state.rStatus = `Could not open PDF: ${err.message}`;
          renderModal();
        }
      };
      sb.querySelector('#kkr-col').onchange = e => { state.rColor = e.target.value; };
      sb.querySelector('#kkr-lbl').oninput = e => { state.rLabel = e.target.value; };
      const prev = sb.querySelector('#kkr-prev'); if (prev) prev.onclick = () => { state.rPage--; renderModal(); };
      const next = sb.querySelector('#kkr-next'); if (next) next.onclick = () => { state.rPage++; renderModal(); };
      const clr = sb.querySelector('#kkr-clr'); if (clr) clr.onclick = () => { state.rBoxes[state.rPage] = []; renderModal(); };
      const exp = sb.querySelector('#kkr-exp'); if (exp) exp.onclick = exportRedactedPdf;
      return;
    }

    // Tab 2: PDF Compare
    sb.innerHTML = `
      <div class="kk-pp-tip" style="background:#eff6ff;border-color:#bfdbfe;">
        <strong>Side-by-Side PDF Compare:</strong> Load an Original PDF and an Updated PDF to spot changed numbers, edits, or layout shifts visually and line-by-line.
      </div>
      <div class="kk-pp-field">
        <label>Original PDF (Version A)</label>
        <input type="file" id="kkc-file-a" accept="application/pdf" style="font-size:11.5px;" />
        ${state.cNameA ? `<span style="font-size:11px;color:#0f766e;font-weight:700;">Loaded: ${esc(state.cNameA)}</span>` : ''}
      </div>
      <div class="kk-pp-field">
        <label>Updated PDF (Version B)</label>
        <input type="file" id="kkc-file-b" accept="application/pdf" style="font-size:11.5px;" />
        ${state.cNameB ? `<span style="font-size:11px;color:#0f766e;font-weight:700;">Loaded: ${esc(state.cNameB)}</span>` : ''}
      </div>
      <div class="kk-pp-field">
        <label>Comparison Mode</label>
        <select id="kkc-mode">
          <option value="visual" ${state.cView === 'visual' ? 'selected' : ''}>Visual Pixel Diff (Side-by-Side + Red Highlight)</option>
          <option value="text"   ${state.cView === 'text' ? 'selected' : ''}>Text Line Diff (Added Green / Removed Red)</option>
        </select>
      </div>
      ${state.cMaxPages ? `
        <div class="kk-pp-row">
          <button type="button" class="kk-pp-btn ghost" id="kkc-prev" ${state.cPage <= 1 ? 'disabled' : ''}>← Prev Page</button>
          <button type="button" class="kk-pp-btn ghost" id="kkc-next" ${state.cPage >= state.cMaxPages ? 'disabled' : ''}>Next Page →</button>
        </div>
        <div style="font-size:12px;font-weight:700;color:#334155;text-align:center;">
          Comparing Page ${state.cPage} of ${state.cMaxPages}
        </div>
      ` : ''}
      ${state.cStatus ? `<div class="kk-pp-status">${esc(state.cStatus)}</div>` : ''}
    `;

    sb.querySelector('#kkc-file-a').onchange = async e => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      const loaded = await loadPdfFromFile(f);
      state.cDocA = loaded.doc; state.cNameA = loaded.name;
      state.cMaxPages = Math.max(state.cDocA.numPages, state.cDocB ? state.cDocB.numPages : 0);
      state.cPage = 1;
      renderModal();
    };
    sb.querySelector('#kkc-file-b').onchange = async e => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      const loaded = await loadPdfFromFile(f);
      state.cDocB = loaded.doc; state.cNameB = loaded.name;
      state.cMaxPages = Math.max(state.cDocA ? state.cDocA.numPages : 0, state.cDocB.numPages);
      state.cPage = 1;
      renderModal();
    };
    sb.querySelector('#kkc-mode').onchange = e => { state.cView = e.target.value; renderModal(); };
    const cp = sb.querySelector('#kkc-prev'); if (cp) cp.onclick = () => { state.cPage--; renderModal(); };
    const cn = sb.querySelector('#kkc-next'); if (cn) cn.onclick = () => { state.cPage++; renderModal(); };
  }

  async function renderModal() {
    if (!modalEl) return;
    modalEl.querySelectorAll('.kk-pp-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === state.tab));
    renderSidebarOnly();
    const stage = modalEl.querySelector('.kk-pp-stage');

    if (state.tab === 'redact') {
      if (!state.rPdfDoc) {
        stage.innerHTML = `<div style="margin:auto;text-align:center;color:#334155;max-width:420px;padding:32px;background:#fff;border-radius:14px;box-shadow:0 12px 30px rgba(15,23,42,0.12);">
          <div style="font-size:38px;margin-bottom:8px;">\u{1F512}</div>
          <div style="font-size:16px;font-weight:800;margin-bottom:6px;">Permanent PDF Redaction</div>
          <div style="font-size:13px;color:#64748b;line-height:1.5;">Choose a PDF on the left, drag solid redaction boxes over private data, and export a sanitized PDF with underlying text permanently erased.</div>
        </div>`;
        return;
      }
      stage.innerHTML = `<div class="kk-pp-canvas-wrap" id="kkr-wrap"><canvas id="kkr-canvas"></canvas></div>`;
      const wrap = stage.querySelector('#kkr-wrap');
      const canvas = stage.querySelector('#kkr-canvas');
      await renderPdfPageToCanvas(state.rPdfDoc, state.rPage, canvas, 1.35);
      mountRedactionOverlay(wrap);
      bindRedactionDrawing(wrap);
      return;
    }

    // Compare Stage
    if (!state.cDocA || !state.cDocB) {
      stage.innerHTML = `<div style="margin:auto;text-align:center;color:#334155;max-width:440px;padding:32px;background:#fff;border-radius:14px;box-shadow:0 12px 30px rgba(15,23,42,0.12);">
        <div style="font-size:38px;margin-bottom:8px;">\u{1F50D}</div>
        <div style="font-size:16px;font-weight:800;margin-bottom:6px;">Side-by-Side PDF Compare</div>
        <div style="font-size:13px;color:#64748b;line-height:1.5;">Upload both <strong>Original PDF (A)</strong> and <strong>Updated PDF (B)</strong> on the left to inspect visual pixel differences and text line changes.</div>
      </div>`;
      return;
    }

    if (state.cView === 'text') {
      stage.innerHTML = `<div class="kk-pp-diff-list" id="kkc-diff-list">Extracting text diff...</div>`;
    } else {
      stage.innerHTML = `
        <div id="kkc-diff-badge" style="background:#0f172a;color:#fff;padding:6px 14px;border-radius:99px;font-size:12px;font-weight:700;">Computing visual diff...</div>
        <div class="kk-pp-cmp-grid">
          <div class="kk-pp-cmp-card"><strong style="font-size:12px;">Original (A)</strong><canvas id="kkc-can-a"></canvas></div>
          <div class="kk-pp-cmp-card"><strong style="font-size:12px;">Updated (B)</strong><canvas id="kkc-can-b"></canvas></div>
          <div class="kk-pp-cmp-card"><strong style="font-size:12px;color:#dc2626;">Differences Highlighted</strong><canvas id="kkc-can-d"></canvas></div>
        </div>`;
    }
    await runComparePage(stage);
  }

  function ensureModal() {
    if (modalEl) return modalEl;
    injectStyles();
    modalEl = document.createElement('div');
    modalEl.id = 'kk-pdfpro-modal';
    modalEl.innerHTML = `
      <div class="kk-pp-dialog" role="dialog" aria-label="Kaakitham PDF Pro Tools">
        <div class="kk-pp-head">
          <div class="kk-pp-title">\u{1F6E1}\uFE0F Kaakitham PDF Pro</div>
          <div class="kk-pp-tabs">
            <button type="button" class="kk-pp-tab active" data-tab="redact">\u{1F512} Permanent Redaction</button>
            <button type="button" class="kk-pp-tab" data-tab="compare">\u{1F50D} Compare Two PDFs</button>
          </div>
          <button type="button" class="kk-pp-close" aria-label="Close">×</button>
        </div>
        <div class="kk-pp-body">
          <div class="kk-pp-side"></div>
          <div class="kk-pp-stage"></div>
        </div>
      </div>`;

    modalEl.addEventListener('click', e => { if (e.target === modalEl) closeModal(); });
    modalEl.querySelector('.kk-pp-close').onclick = closeModal;
    modalEl.querySelectorAll('.kk-pp-tab').forEach(b => {
      b.onclick = () => { state.tab = b.dataset.tab; renderModal(); };
    });
    document.body.appendChild(modalEl);
    return modalEl;
  }

  function openModal(tab) {
    ensureModal();
    state.tab = tab === 'compare' ? 'compare' : 'redact';
    modalEl.classList.add('open');
    renderModal();
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('open');
  }

  global.KaakithamPdfRedactCompare = {
    open: openModal,
    openRedact: () => openModal('redact'),
    openCompare: () => openModal('compare'),
    close: closeModal
  };
})(window);