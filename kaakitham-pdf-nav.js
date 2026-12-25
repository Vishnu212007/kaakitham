/*!
 * Kaakitham PDF Bookmarks & Form Filler Studio (kaakitham-pdf-nav.js) — Milestone 4
 *   1. Interactive PDF Bookmarks / Outline Tree:
 *      - Reads embedded PDF outline/bookmarks via pdf.js and resolves exact page targets.
 *      - Searchable nested tree + 1-click Auto-Detect Headings for PDFs without bookmarks.
 *      - Add custom page bookmarks and copy/export Table of Contents.
 *   2. Auto-Detect & Fill PDF Forms (AcroForm):
 *      - Automatically detects PDFTextField, PDFCheckBox, PDFDropdown, PDFOptionList,
 *        and PDFRadioGroup fields via pdf-lib.
 *      - Highlights interactive Widget fields directly on the live page preview (click to focus).
 *      - Export as an editable filled PDF or locked flattened PDF (100% offline).
 */
(function (global) {
  'use strict';

  if (global.__kaakithamPdfNavLoaded) return;
  global.__kaakithamPdfNavLoaded = true;

  const state = {
    tab: 'bookmarks', // 'bookmarks' | 'forms'
    pdfBytes: null,
    pdfDoc: null,
    fileName: '',
    numPages: 0,
    page: 1,
    busy: false,
    status: '',

    // Bookmarks state
    outline: [], // [{ title, page, level, custom }]
    bookmarkQuery: '',

    // Forms state
    fields: [], // [{ name, type, value, options }]
    flattenOnSave: false,
    highlightWidgets: true,
    activeFieldName: ''
  };

  let modalEl = null;

  // =========================================================================
  // 1. STYLES
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('kk-pdfnav-styles')) return;
    const style = document.createElement('style');
    style.id = 'kk-pdfnav-styles';
    style.textContent = `
      #kk-pdfnav-modal {
        position: fixed; inset: 0; z-index: 999998;
        background: rgba(15, 23, 42, 0.78); backdrop-filter: blur(6px);
        display: none; align-items: center; justify-content: center;
        padding: 14px; font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
      }
      #kk-pdfnav-modal.open { display: flex; }
      .kk-nv-dialog {
        width: min(1240px, 97vw); max-height: 94vh;
        background: #ffffff; border-radius: 18px; overflow: hidden;
        box-shadow: 0 28px 84px rgba(2, 6, 23, 0.5);
        display: flex; flex-direction: column; color: #0f172a;
      }
      .kk-nv-head {
        display: flex; align-items: center; justify-content: space-between;
        padding: 13px 20px; background: linear-gradient(135deg, #0f172a, #4c1d95);
        color: #f8fafc; gap: 10px; flex-wrap: wrap;
      }
      .kk-nv-title { font-size: 16px; font-weight: 800; display: flex; align-items: center; gap: 8px; }
      .kk-nv-tabs { display: flex; gap: 6px; background: rgba(255,255,255,0.12); padding: 4px; border-radius: 10px; }
      .kk-nv-tab {
        border: none; background: transparent; color: #cbd5e1; padding: 7px 13px;
        border-radius: 7px; font-size: 12.5px; font-weight: 700; cursor: pointer;
      }
      .kk-nv-tab.active { background: #7c3aed; color: #fff; box-shadow: 0 2px 10px rgba(124,58,237,0.45); }
      .kk-nv-close {
        border: none; background: rgba(255,255,255,0.14); color: #fff;
        width: 32px; height: 32px; border-radius: 8px; font-size: 18px; cursor: pointer;
      }
      .kk-nv-close:hover { background: #ef4444; }
      .kk-nv-body {
        display: grid; grid-template-columns: 360px 1fr; flex: 1; min-height: 0; overflow: hidden;
      }
      @media (max-width: 900px) {
        .kk-nv-body { grid-template-columns: 1fr; overflow-y: auto; }
      }
      .kk-nv-side {
        padding: 15px; overflow-y: auto; border-right: 1px solid #e2e8f0;
        background: #f8fafc; display: flex; flex-direction: column; gap: 10px;
      }
      .kk-nv-stage {
        padding: 16px; overflow: auto; background: #cbd5e1;
        display: flex; flex-direction: column; align-items: center; gap: 12px;
      }
      .kk-nv-drop {
        border: 2px dashed #94a3b8; border-radius: 12px; padding: 14px;
        text-align: center; cursor: pointer; background: #fff; transition: 0.15s;
      }
      .kk-nv-drop:hover { border-color: #7c3aed; background: #f5f3ff; }
      .kk-nv-card {
        background: #fff; border: 1px solid #e2e8f0; border-radius: 12px;
        padding: 11px 12px; display: flex; flex-direction: column; gap: 8px;
      }
      .kk-nv-card-title { font-size: 11.5px; font-weight: 800; color: #1e293b; text-transform: uppercase; letter-spacing: 0.4px; }
      .kk-nv-input, .kk-nv-select {
        width: 100%; box-sizing: border-box; padding: 7px 9px;
        border: 1px solid #cbd5e1; border-radius: 8px; font-size: 12.5px; background: #fff; color: #0f172a;
      }
      .kk-nv-btn {
        border: none; border-radius: 9px; padding: 9px 12px; font-size: 12.5px;
        font-weight: 700; cursor: pointer; display: inline-flex; align-items: center;
        justify-content: center; gap: 6px;
      }
      .kk-nv-btn:disabled { opacity: 0.55; cursor: not-allowed; }
      .kk-nv-btn-primary { background: linear-gradient(135deg, #7c3aed, #6d28d9); color: #fff; }
      .kk-nv-btn-dark { background: #0f172a; color: #fff; }
      .kk-nv-btn-soft { background: #e2e8f0; color: #0f172a; }
      .kk-nv-row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .kk-nv-status {
        font-size: 12px; padding: 8px 10px; border-radius: 8px;
        background: #f5f3ff; color: #5b21b6; font-weight: 600;
      }
      .kk-nv-bm-list {
        display: flex; flex-direction: column; gap: 4px; max-height: 360px; overflow-y: auto;
      }
      .kk-nv-bm-item {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        border: 1px solid #e2e8f0; background: #fff; border-radius: 8px;
        padding: 7px 9px; cursor: pointer; text-align: left; font-size: 12px; color: #0f172a;
      }
      .kk-nv-bm-item:hover { border-color: #7c3aed; background: #f5f3ff; }
      .kk-nv-bm-item.active { border-color: #7c3aed; background: #ede9fe; font-weight: 700; }
      .kk-nv-bm-pg {
        flex-shrink: 0; font-size: 10.5px; font-weight: 700; color: #6d28d9;
        background: #ede9fe; padding: 2px 7px; border-radius: 999px;
      }
      .kk-nv-field-row {
        display: flex; flex-direction: column; gap: 4px;
        padding: 8px; border: 1px solid #e2e8f0; border-radius: 9px; background: #fff;
      }
      .kk-nv-field-row.active {
        border-color: #7c3aed; box-shadow: 0 0 0 2px rgba(124, 58, 237, 0.2);
      }
      .kk-nv-field-lbl {
        font-size: 11.5px; font-weight: 700; color: #334155;
        display: flex; align-items: center; justify-content: space-between; gap: 6px;
      }
      .kk-nv-badge {
        font-size: 10px; font-weight: 700; color: #475569;
        background: #f1f5f9; padding: 2px 6px; border-radius: 6px;
      }
      .kk-nv-pager {
        display: flex; align-items: center; gap: 8px; background: #0f172a;
        color: #fff; padding: 6px 12px; border-radius: 999px; font-size: 12px; font-weight: 700;
      }
      .kk-nv-pager button {
        border: none; background: rgba(255,255,255,0.18); color: #fff;
        padding: 4px 10px; border-radius: 999px; cursor: pointer; font-weight: 700;
      }
      .kk-nv-canvas-wrap {
        position: relative; background: #fff;
        box-shadow: 0 12px 36px rgba(15, 23, 42, 0.25);
        border-radius: 6px; overflow: hidden; line-height: 0;
      }
      .kk-nv-canvas-wrap canvas { display: block; max-width: 100%; height: auto; }
      .kk-nv-widget-box {
        position: absolute; border: 2px solid #2563eb;
        background: rgba(59, 130, 246, 0.16); border-radius: 3px;
        cursor: pointer; box-sizing: border-box; transition: 0.12s;
      }
      .kk-nv-widget-box:hover, .kk-nv-widget-box.active {
        border-color: #7c3aed; background: rgba(124, 58, 237, 0.25);
      }
      .kk-nv-empty {
        background: #fff; border-radius: 14px; padding: 34px 28px;
        text-align: center; max-width: 460px; box-shadow: 0 8px 24px rgba(15, 23, 42, 0.12);
      }
    `;
    document.head.appendChild(style);
  }

  // =========================================================================
  // 2. HELPERS: OUTLINE EXTRACTION, AUTO-HEADINGS, ACROFORM DISCOVERY
  // =========================================================================
  function getPdfJs() {
    return global.pdfjsLib || global['pdfjs-dist/build/pdf'] || null;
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

  async function resolveDestPage(pdfDoc, dest) {
    if (!dest) return null;
    try {
      let resolved = dest;
      if (typeof dest === 'string') {
        resolved = await pdfDoc.getDestination(dest);
      }
      if (Array.isArray(resolved) && resolved[0]) {
        const ref = resolved[0];
        if (typeof ref === 'number') return ref + 1;
        const idx = await pdfDoc.getPageIndex(ref);
        return idx + 1;
      }
    } catch (_) {}
    return null;
  }

  async function flattenOutline(pdfDoc, items, level, acc) {
    if (!Array.isArray(items)) return;
    for (const item of items) {
      const pageNum = await resolveDestPage(pdfDoc, item.dest);
      acc.push({
        title: (item.title || 'Untitled').trim(),
        page: pageNum || 1,
        level,
        custom: false
      });
      if (Array.isArray(item.items) && item.items.length) {
        await flattenOutline(pdfDoc, item.items, level + 1, acc);
      }
    }
  }

  async function autoDetectHeadings() {
    if (!state.pdfDoc || state.busy) return;
    state.busy = true;
    state.status = 'Scanning pages for headings...';
    renderModal();

    try {
      const scanLimit = Math.min(state.numPages, 60);
      const detected = [];
      for (let p = 1; p <= scanLimit; p++) {
        const page = await state.pdfDoc.getPage(p);
        const tc = await page.getTextContent();
        const items = (tc && tc.items) || [];
        if (!items.length) continue;

        const heights = items
          .map(it => Math.abs((it.transform && it.transform[3]) || it.height || 0))
          .filter(h => h > 4);
        if (!heights.length) continue;
        heights.sort((a, b) => a - b);
        const median = heights[Math.floor(heights.length / 2)] || 10;
        const threshold = median * 1.24;

        // Group large-font spans by y-coordinate
        const lines = new Map();
        for (const it of items) {
          const str = (it.str || '').trim();
          const h = Math.abs((it.transform && it.transform[3]) || it.height || 0);
          if (!str || h < threshold) continue;
          const yKey = Math.round(((it.transform && it.transform[5]) || 0) / 5) * 5;
          if (!lines.has(yKey)) lines.set(yKey, []);
          lines.get(yKey).push(str);
        }
        const sorted = Array.from(lines.entries()).sort((a, b) => b[0] - a[0]);
        for (const [, parts] of sorted.slice(0, 3)) {
          const title = parts.join(' ').replace(/\s+/g, ' ').trim();
          if (title.length >= 3 && title.length <= 95 && !/^\d+$/.test(title)) {
            detected.push({ title, page: p, level: 0, custom: false });
          }
        }
      }
      state.outline = detected;
      state.status = detected.length
        ? `Auto-detected ${detected.length} heading(s) across ${scanLimit} page(s).`
        : 'No larger-font headings found (this PDF may be a scanned image).';
    } catch (err) {
      console.error(err);
      state.status = 'Heading scan failed: ' + (err.message || err);
    } finally {
      state.busy = false;
      renderModal();
    }
  }

  async function inspectFormFields(bytes) {
    const list = [];
    if (!global.PDFLib || !global.PDFLib.PDFDocument) return list;
    const {
      PDFDocument, PDFTextField, PDFCheckBox,
      PDFDropdown, PDFOptionList, PDFRadioGroup
    } = global.PDFLib;

    try {
      const libDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
      const form = libDoc.getForm();
      const fields = form.getFields();
      for (const f of fields) {
        const name = f.getName();
        if (PDFTextField && f instanceof PDFTextField) {
          let val = '';
          try { val = f.getText() || ''; } catch (_) {}
          list.push({ name, type: 'text', value: val, options: [] });
        } else if (PDFCheckBox && f instanceof PDFCheckBox) {
          let checked = false;
          try { checked = f.isChecked(); } catch (_) {}
          list.push({ name, type: 'checkbox', value: checked, options: [] });
        } else if (PDFDropdown && f instanceof PDFDropdown) {
          let opts = [];
          let sel = '';
          try { opts = f.getOptions() || []; } catch (_) {}
          try { const s = f.getSelected(); sel = Array.isArray(s) ? (s[0] || '') : (s || ''); } catch (_) {}
          list.push({ name, type: 'dropdown', value: sel, options: opts });
        } else if (PDFOptionList && f instanceof PDFOptionList) {
          let opts = [];
          let sel = '';
          try { opts = f.getOptions() || []; } catch (_) {}
          try { const s = f.getSelected(); sel = Array.isArray(s) ? (s[0] || '') : (s || ''); } catch (_) {}
          list.push({ name, type: 'dropdown', value: sel, options: opts });
        } else if (PDFRadioGroup && f instanceof PDFRadioGroup) {
          let opts = [];
          let sel = '';
          try { opts = f.getOptions() || []; } catch (_) {}
          try { sel = f.getSelected() || ''; } catch (_) {}
          list.push({ name, type: 'radio', value: sel, options: opts });
        }
      }
    } catch (err) {
      console.warn('Form inspection note:', err);
    }
    return list;
  }

  async function loadPdfFile(file) {
    const pdfjs = getPdfJs();
    if (!pdfjs) {
      state.status = 'pdf.js is not loaded on this page.';
      renderModal();
      return;
    }
    state.busy = true;
    state.status = 'Reading PDF bookmarks & form fields...';
    state.outline = [];
    state.fields = [];
    state.activeFieldName = '';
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

      const rawOutline = await doc.getOutline();
      const flat = [];
      if (rawOutline && rawOutline.length) {
        await flattenOutline(doc, rawOutline, 0, flat);
      }
      state.outline = flat;
      state.fields = await inspectFormFields(bytes);

      state.status = `Loaded "${file.name}" — ${flat.length} bookmark(s), ${state.fields.length} fillable form field(s).`;
    } catch (err) {
      console.error(err);
      state.status = 'Failed to load PDF: ' + (err.message || err);
    } finally {
      state.busy = false;
      renderModal();
    }
  }

  async function exportFilledPdf() {
    if (!state.pdfBytes || !state.fields.length) return;
    if (!global.PDFLib || !global.PDFLib.PDFDocument) {
      alert('pdf-lib is required to save the filled PDF.');
      return;
    }
    state.busy = true;
    state.status = state.flattenOnSave ? 'Saving & flattening filled PDF form...' : 'Saving filled PDF form...';
    renderModal();

    try {
      const { PDFDocument } = global.PDFLib;
      const pdfDoc = await PDFDocument.load(state.pdfBytes, { ignoreEncryption: true });
      const form = pdfDoc.getForm();

      for (const f of state.fields) {
        try {
          if (f.type === 'text') {
            form.getTextField(f.name).setText(String(f.value || ''));
          } else if (f.type === 'checkbox') {
            const cb = form.getCheckBox(f.name);
            if (f.value) cb.check();
            else cb.uncheck();
          } else if (f.type === 'dropdown') {
            if (f.value) {
              try { form.getDropdown(f.name).select(f.value); }
              catch (_) { form.getOptionList(f.name).select(f.value); }
            }
          } else if (f.type === 'radio') {
            if (f.value) form.getRadioGroup(f.name).select(f.value);
          }
        } catch (fieldErr) {
          console.warn('Could not update field:', f.name, fieldErr);
        }
      }

      if (state.flattenOnSave) {
        form.flatten();
      }
      const outBytes = await pdfDoc.save();
      const suffix = state.flattenOnSave ? '-filled-flat.pdf' : '-filled.pdf';
      const outName = (state.fileName || 'form.pdf').replace(/\.pdf$/i, '') + suffix;
      triggerDownload(outBytes, outName);
      state.status = `Saved "${outName}" successfully!`;
    } catch (err) {
      console.error(err);
      state.status = 'Save failed: ' + (err.message || err);
    } finally {
      state.busy = false;
      renderModal();
    }
  }

  // =========================================================================
  // 3. PREVIEW CANVAS + INTERACTIVE FORM WIDGET HIGHLIGHTS
  // =========================================================================
  async function renderPreview(wrap, canvas) {
    if (!state.pdfDoc || !canvas) return;
    wrap.querySelectorAll('.kk-nv-widget-box').forEach(el => el.remove());

    const page = await state.pdfDoc.getPage(state.page);
    const baseVp = page.getViewport({ scale: 1.0 });
    const targetWidth = Math.min(700, Math.max(420, (modalEl ? modalEl.clientWidth - 440 : 620)));
    const scale = targetWidth / baseVp.width;
    const vp = page.getViewport({ scale });

    canvas.width = Math.round(vp.width);
    canvas.height = Math.round(vp.height);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;

    if (state.tab === 'forms' && state.highlightWidgets) {
      try {
        const annots = await page.getAnnotations();
        for (const a of annots || []) {
          if (a.subtype !== 'Widget' || !Array.isArray(a.rect) || a.rect.length < 4) continue;
          const r = vp.convertToViewportRectangle(a.rect);
          const left = Math.min(r[0], r[2]);
          const top = Math.min(r[1], r[3]);
          const width = Math.abs(r[2] - r[0]);
          const height = Math.abs(r[3] - r[1]);
          if (width < 4 || height < 4) continue;

          const box = document.createElement('div');
          const fname = a.fieldName || '';
          box.className = 'kk-nv-widget-box' + (fname && fname === state.activeFieldName ? ' active' : '');
          box.title = fname ? `Field: ${fname}` : 'Form Field';
          box.style.left = (left / canvas.width * 100) + '%';
          box.style.top = (top / canvas.height * 100) + '%';
          box.style.width = (width / canvas.width * 100) + '%';
          box.style.height = (height / canvas.height * 100) + '%';
          box.onclick = () => {
            if (!fname) return;
            state.activeFieldName = fname;
            renderModal();
            const target = modalEl && modalEl.querySelector(`[data-field-row="${CSS.escape(fname)}"]`);
            if (target) {
              target.scrollIntoView({ behavior: 'smooth', block: 'center' });
              const inp = target.querySelector('input, select');
              if (inp) inp.focus();
            }
          };
          wrap.appendChild(box);
        }
      } catch (_) {}
    }
  }

  // =========================================================================
  // 4. MODAL UI RENDERING
  // =========================================================================
  function renderSidebar(side) {
    side.innerHTML = '';

    // Shared PDF loader
    const drop = document.createElement('div');
    drop.className = 'kk-nv-drop';
    drop.innerHTML = state.pdfDoc
      ? `<div style="font-weight:800;font-size:12.5px;color:#0f172a;">\u{1F4C4} ${state.fileName}</div>
         <div style="font-size:11px;color:#64748b;margin-top:2px;">${state.numPages} page(s) \u2022 Click to switch PDF</div>`
      : `<div style="font-weight:800;font-size:13px;color:#1e293b;">\u{1F4C2} Drop or Choose a PDF</div>
         <div style="font-size:11px;color:#64748b;margin-top:3px;">Inspect Bookmarks & Fillable Forms offline</div>`;
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'application/pdf,.pdf';
    fileInput.style.display = 'none';
    fileInput.onchange = e => { if (e.target.files && e.target.files[0]) loadPdfFile(e.target.files[0]); };
    drop.onclick = () => fileInput.click();
    drop.ondragover = e => { e.preventDefault(); drop.style.borderColor = '#7c3aed'; };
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
      st.className = 'kk-nv-status';
      st.textContent = state.status;
      side.appendChild(st);
    }

    if (state.tab === 'bookmarks') {
      const bar = document.createElement('div');
      bar.className = 'kk-nv-card';
      bar.innerHTML = `
        <div class="kk-nv-card-title">Outline & Bookmarks (${state.outline.length})</div>
        <input type="text" class="kk-nv-input" id="kk-bm-search" placeholder="Search bookmarks...">
        <div class="kk-nv-row2">
          <button type="button" class="kk-nv-btn kk-nv-btn-soft" id="kk-bm-detect" ${!state.pdfDoc || state.busy ? 'disabled' : ''}>\u2728 Auto-Detect</button>
          <button type="button" class="kk-nv-btn kk-nv-btn-soft" id="kk-bm-add" ${!state.pdfDoc ? 'disabled' : ''}>\u2795 Add Page ${state.page}</button>
        </div>`;
      const searchInp = bar.querySelector('#kk-bm-search');
      searchInp.value = state.bookmarkQuery;
      searchInp.oninput = () => { state.bookmarkQuery = searchInp.value; renderBookmarkList(bmList); };
      bar.querySelector('#kk-bm-detect').onclick = autoDetectHeadings;
      bar.querySelector('#kk-bm-add').onclick = () => {
        const label = prompt(`Bookmark title for Page ${state.page}:`, `Section on Page ${state.page}`);
        if (label && label.trim()) {
          state.outline.push({ title: label.trim(), page: state.page, level: 0, custom: true });
          state.outline.sort((a, b) => a.page - b.page);
          renderModal();
        }
      };

      const bmList = document.createElement('div');
      bmList.className = 'kk-nv-bm-list';
      renderBookmarkList(bmList);
      bar.appendChild(bmList);

      if (state.outline.length) {
        const copyToc = document.createElement('button');
        copyToc.type = 'button';
        copyToc.className = 'kk-nv-btn kk-nv-btn-dark';
        copyToc.textContent = '\u{1F4CB} Copy Table of Contents';
        copyToc.onclick = async () => {
          const toc = state.outline.map(b => `${'  '.repeat(b.level)}- ${b.title} (p. ${b.page})`).join('\n');
          try { await navigator.clipboard.writeText(toc); } catch (_) {}
          state.status = 'Copied Table of Contents to clipboard!';
          renderModal();
        };
        bar.appendChild(copyToc);
      }
      side.appendChild(bar);

    } else if (state.tab === 'forms') {
      const fCard = document.createElement('div');
      fCard.className = 'kk-nv-card';
      fCard.innerHTML = `
        <div class="kk-nv-card-title">Detected Form Fields (${state.fields.length})</div>
        <label style="display:flex;align-items:center;gap:7px;font-size:12px;font-weight:600;color:#334155;cursor:pointer;">
          <input type="checkbox" id="kk-fm-hl"> Highlight fillable boxes on page
        </label>
        <label style="display:flex;align-items:center;gap:7px;font-size:12px;font-weight:600;color:#334155;cursor:pointer;">
          <input type="checkbox" id="kk-fm-flat"> Flatten (lock) fields when saving
        </label>`;
      const hlChk = fCard.querySelector('#kk-fm-hl');
      hlChk.checked = state.highlightWidgets;
      hlChk.onchange = () => { state.highlightWidgets = hlChk.checked; renderModal(); };
      const flChk = fCard.querySelector('#kk-fm-flat');
      flChk.checked = state.flattenOnSave;
      flChk.onchange = () => { state.flattenOnSave = flChk.checked; };
      side.appendChild(fCard);

      if (state.pdfDoc && !state.fields.length) {
        const noF = document.createElement('div');
        noF.className = 'kk-nv-card';
        noF.innerHTML = `<div style="font-size:12px;color:#475569;line-height:1.45;">
          No interactive AcroForm fields were found in this PDF. Tip: Use Kaakitham's main PDF Editor or Watermark/Sign tools to place text on non-fillable PDFs.
        </div>`;
        side.appendChild(noF);
      } else if (state.fields.length) {
        const listWrap = document.createElement('div');
        listWrap.style.cssText = 'display:flex;flex-direction:column;gap:7px;';
        state.fields.forEach(f => {
          const row = document.createElement('div');
          row.className = 'kk-nv-field-row' + (state.activeFieldName === f.name ? ' active' : '');
          row.dataset.fieldRow = f.name;
          row.innerHTML = `<div class="kk-nv-field-lbl"><span>${f.name}</span><span class="kk-nv-badge">${f.type}</span></div>`;

          if (f.type === 'text') {
            const inp = document.createElement('input');
            inp.type = 'text';
            inp.className = 'kk-nv-input';
            inp.value = f.value || '';
            inp.placeholder = `Enter ${f.name}...`;
            inp.onfocus = () => { state.activeFieldName = f.name; };
            inp.oninput = () => { f.value = inp.value; };
            row.appendChild(inp);
          } else if (f.type === 'checkbox') {
            const lbl = document.createElement('label');
            lbl.style.cssText = 'display:flex;align-items:center;gap:7px;font-size:12px;cursor:pointer;';
            const cb = document.createElement('input');
            cb.type = 'checkbox';
            cb.checked = !!f.value;
            cb.onchange = () => { f.value = cb.checked; };
            lbl.appendChild(cb);
            lbl.appendChild(document.createTextNode(f.value ? 'Checked' : 'Unchecked'));
            cb.addEventListener('change', () => { lbl.lastChild.textContent = cb.checked ? 'Checked' : 'Unchecked'; });
            row.appendChild(lbl);
          } else if (f.type === 'dropdown' || f.type === 'radio') {
            const sel = document.createElement('select');
            sel.className = 'kk-nv-select';
            const blank = document.createElement('option');
            blank.value = '';
            blank.textContent = '-- Select --';
            sel.appendChild(blank);
            (f.options || []).forEach(o => {
              const opt = document.createElement('option');
              opt.value = o;
              opt.textContent = o;
              if (o === f.value) opt.selected = true;
              sel.appendChild(opt);
            });
            sel.onchange = () => { f.value = sel.value; };
            row.appendChild(sel);
          }
          listWrap.appendChild(row);
        });
        side.appendChild(listWrap);

        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'kk-nv-btn kk-nv-btn-primary';
        saveBtn.disabled = state.busy;
        saveBtn.textContent = '\u2B07\uFE0F Save Filled PDF';
        saveBtn.onclick = exportFilledPdf;
        side.appendChild(saveBtn);
      }
    }
  }

  function renderBookmarkList(container) {
    container.innerHTML = '';
    const q = (state.bookmarkQuery || '').trim().toLowerCase();
    const filtered = state.outline.filter(b => !q || b.title.toLowerCase().includes(q));
    if (!filtered.length) {
      const msg = document.createElement('div');
      msg.style.cssText = 'font-size:11.5px;color:#64748b;padding:8px 2px;';
      msg.textContent = state.pdfDoc
        ? (state.outline.length ? 'No matching bookmarks.' : 'No embedded bookmarks found. Click Auto-Detect above.')
        : 'Load a PDF to inspect its bookmarks.';
      container.appendChild(msg);
      return;
    }
    filtered.forEach(b => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'kk-nv-bm-item' + (b.page === state.page ? ' active' : '');
      btn.style.paddingLeft = (9 + Math.min(4, b.level) * 14) + 'px';
      btn.innerHTML = `<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${b.custom ? '\u{1F516} ' : ''}${b.title}</span><span class="kk-nv-bm-pg">p. ${b.page}</span>`;
      btn.onclick = () => { state.page = Math.max(1, Math.min(state.numPages, b.page)); renderModal(); };
      container.appendChild(btn);
    });
  }

  function renderStage(stage) {
    stage.innerHTML = '';

    if (!state.pdfDoc) {
      const empty = document.createElement('div');
      empty.className = 'kk-nv-empty';
      empty.innerHTML = `
        <div style="font-size:36px;margin-bottom:8px;">\u{1F4D6}</div>
        <div style="font-size:16px;font-weight:800;color:#0f172a;">PDF Bookmarks & Form Filler</div>
        <div style="font-size:12.5px;color:#475569;margin-top:6px;line-height:1.5;">
          Navigate long PDFs with an interactive <strong>Bookmark Outline Tree</strong> (or auto-detect headings) and <strong>auto-highlight & fill AcroForm fields</strong> completely offline.
        </div>`;
      stage.appendChild(empty);
      return;
    }

    const pager = document.createElement('div');
    pager.className = 'kk-nv-pager';
    pager.innerHTML = `
      <button type="button" id="kk-nv-prev">\u25C0 Prev</button>
      <span>Page ${state.page} of ${state.numPages}</span>
      <button type="button" id="kk-nv-next">Next \u25B6</button>`;
    pager.querySelector('#kk-nv-prev').onclick = () => {
      if (state.page > 1) { state.page--; renderModal(); }
    };
    pager.querySelector('#kk-nv-next').onclick = () => {
      if (state.page < state.numPages) { state.page++; renderModal(); }
    };
    stage.appendChild(pager);

    const wrap = document.createElement('div');
    wrap.className = 'kk-nv-canvas-wrap';
    const canvas = document.createElement('canvas');
    wrap.appendChild(canvas);
    stage.appendChild(wrap);

    renderPreview(wrap, canvas);
  }

  function renderModal() {
    if (!modalEl) return;
    modalEl.querySelectorAll('.kk-nv-tab').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === state.tab);
    });
    renderSidebar(modalEl.querySelector('.kk-nv-side'));
    renderStage(modalEl.querySelector('.kk-nv-stage'));
  }

  function ensureModal() {
    if (modalEl) return modalEl;
    injectStyles();
    modalEl = document.createElement('div');
    modalEl.id = 'kk-pdfnav-modal';
    modalEl.innerHTML = `
      <div class="kk-nv-dialog" role="dialog" aria-label="Kaakitham PDF Bookmarks & Forms">
        <div class="kk-nv-head">
          <div class="kk-nv-title">\u{1F4D6} Kaakitham PDF Navigator & Forms</div>
          <div class="kk-nv-tabs">
            <button type="button" class="kk-nv-tab active" data-tab="bookmarks">\u{1F516} Bookmarks & Outline</button>
            <button type="button" class="kk-nv-tab" data-tab="forms">\u{1F4DD} Auto-Fill Forms</button>
          </div>
          <button type="button" class="kk-nv-close" aria-label="Close">\u00D7</button>
        </div>
        <div class="kk-nv-body">
          <div class="kk-nv-side"></div>
          <div class="kk-nv-stage"></div>
        </div>
      </div>`;

    modalEl.addEventListener('click', e => { if (e.target === modalEl) closeModal(); });
    modalEl.querySelector('.kk-nv-close').onclick = closeModal;
    modalEl.querySelectorAll('.kk-nv-tab').forEach(btn => {
      btn.onclick = () => { state.tab = btn.dataset.tab; renderModal(); };
    });
    document.body.appendChild(modalEl);
    return modalEl;
  }

  function openModal(tab) {
    ensureModal();
    if (tab === 'bookmarks' || tab === 'forms') state.tab = tab;
    modalEl.classList.add('open');
    renderModal();
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('open');
  }

  global.KaakithamPdfNav = {
    open: openModal,
    openBookmarks: () => openModal('bookmarks'),
    openForms: () => openModal('forms'),
    close: closeModal
  };
})(window);