/*!
 * Kaakitham Packet Studio v2.0.0 — 100% Offline Smart PDF Dossier & Portfolio Binder
 * Assemble mixed PDFs & image scans into one indexed, A4-normalized, numbered,
 * metadata-scrubbed PDF Packet with:
 *   - Vector Cover Page & 4 Blueprint Presets
 *   - Exact Auto-Calculated Table of Contents with Clickable PDF Jump Links
 *   - Native PDF Outlines / Bookmarks Sidebar Tree (/PageMode /UseOutlines)
 *   - Per-PDF Page-Range Slicing (e.g. "1-3, 5") & HTML5 Drag-to-Reorder Cards
 *   - Optional Diagonal Watermark Stamp (CONFIDENTIAL / OFFICIAL COPY / custom)
 *   - Saved Personal Branding (localStorage)
 *   - Built-in Target-KB Auto-Compressor (via local pdf.js + canvas binary search)
 * Completely local in your browser — 0 B uploaded.
 */
(function (global) {
  'use strict';

  if (global.__KAAKITHAM_PACKET_STUDIO_LOADED__) return;
  global.__KAAKITHAM_PACKET_STUDIO_LOADED__ = true;

  const A4_W = 595.28;
  const A4_H = 841.89;
  const BRANDING_KEY = 'kk_packet_branding_v2';

  const PALETTES = {
    indigo: {
      name: 'Indigo Executive',
      hex: '#4f46e5',
      soft: '#eef2ff',
      rgb: [0.31, 0.275, 0.898],
      darkRgb: [0.118, 0.106, 0.294],
      softRgb: [0.933, 0.949, 1.0]
    },
    emerald: {
      name: 'Emerald Academic',
      hex: '#059669',
      soft: '#ecfdf5',
      rgb: [0.02, 0.588, 0.412],
      darkRgb: [0.024, 0.306, 0.231],
      softRgb: [0.925, 0.992, 0.961]
    },
    slate: {
      name: 'Slate Minimal',
      hex: '#0f172a',
      soft: '#f1f5f9',
      rgb: [0.059, 0.09, 0.165],
      darkRgb: [0.059, 0.09, 0.165],
      softRgb: [0.945, 0.961, 0.976]
    },
    crimson: {
      name: 'Crimson Official',
      hex: '#dc2626',
      soft: '#fef2f2',
      rgb: [0.863, 0.149, 0.149],
      darkRgb: [0.498, 0.114, 0.114],
      softRgb: [0.996, 0.949, 0.949]
    },
    amber: {
      name: 'Amber Creative',
      hex: '#d97706',
      soft: '#fffbeb',
      rgb: [0.851, 0.467, 0.024],
      darkRgb: [0.471, 0.208, 0.059],
      softRgb: [1.0, 0.984, 0.922]
    }
  };

  const PRESETS = {
    job: {
      label: 'Job Application',
      badge: 'APPLICATION DOSSIER',
      title: 'Candidate Application Portfolio',
      subtitle: 'Resume, Academic Transcripts & Supporting Certificates',
      org: 'Prepared for Hiring Committee',
      palette: 'indigo',
      cover: true,
      toc: true,
      dividers: false,
      normalizeA4: true,
      pageNumbers: true,
      bookmarks: true,
      scrubMeta: true
    },
    visa: {
      label: 'University / Visa',
      badge: 'OFFICIAL DOSSIER',
      title: 'Admissions & Verification Dossier',
      subtitle: 'Identity, Academic Records & Financial Documentation',
      org: 'Ref ID: DOC-2026-001',
      palette: 'emerald',
      cover: true,
      toc: true,
      dividers: true,
      normalizeA4: true,
      pageNumbers: true,
      bookmarks: true,
      scrubMeta: true
    },
    project: {
      label: 'Project Report',
      badge: 'TECHNICAL SUBMISSION',
      title: 'Engineering Project Compilation',
      subtitle: 'Design Architecture, Test Logs & Final Appendices',
      org: 'Department of Engineering',
      palette: 'slate',
      cover: true,
      toc: true,
      dividers: true,
      normalizeA4: true,
      pageNumbers: true,
      bookmarks: true,
      scrubMeta: true
    },
    proposal: {
      label: 'Client Proposal',
      badge: 'EXECUTIVE BRIEF',
      title: 'Project Proposal & Invoice Bundle',
      subtitle: 'Scope of Work, Deliverables & Billing Schedule',
      org: 'Confidential Client Copy',
      palette: 'crimson',
      cover: true,
      toc: true,
      dividers: false,
      normalizeA4: true,
      pageNumbers: true,
      bookmarks: true,
      scrubMeta: true
    }
  };

  const state = {
    isOpen: false,
    building: false,
    preset: 'job',
    badge: PRESETS.job.badge,
    title: PRESETS.job.title,
    subtitle: PRESETS.job.subtitle,
    org: PRESETS.job.org,
    date: new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
    palette: 'indigo',
    cover: true,
    toc: true,
    dividers: false,
    normalizeA4: true,
    pageNumbers: true,
    bookmarks: true,
    scrubMeta: true,
    watermarkOn: false,
    watermarkText: 'CONFIDENTIAL',
    targetKb: 0, // 0 = Off
    rememberBranding: true,
    items: [], // { id, file, name, title, kind: 'pdf'|'image', pageCount, rangeSpec, size, bytes }
    lastBuiltFile: null,
    lastBuiltUrl: null
  };

  let idSeq = 1;
  let dragFromIdx = -1;

  const PDFLIB_CDNS = [
    'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js',
    'https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js'
  ];
  let pdfLibLoadPromise = null;

  function ensurePdfLib() {
    if (global.PDFLib && global.PDFLib.PDFDocument) return Promise.resolve(global.PDFLib);
    if (pdfLibLoadPromise) return pdfLibLoadPromise;
    pdfLibLoadPromise = (async () => {
      for (const url of PDFLIB_CDNS) {
        try {
          await new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = url;
            s.async = true;
            s.onload = () => (global.PDFLib && global.PDFLib.PDFDocument) ? resolve() : reject(new Error('PDFLib missing after load'));
            s.onerror = () => reject(new Error('Failed to load ' + url));
            document.head.appendChild(s);
          });
          if (global.PDFLib && global.PDFLib.PDFDocument) return global.PDFLib;
        } catch (_) {}
      }
      pdfLibLoadPromise = null;
      return null;
    })();
    return pdfLibLoadPromise;
  }

  function loadBranding() {
    try {
      const raw = global.localStorage && global.localStorage.getItem(BRANDING_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (!saved || typeof saved !== 'object') return;
      if (saved.preset && PRESETS[saved.preset]) state.preset = saved.preset;
      if (typeof saved.badge === 'string') state.badge = saved.badge;
      if (typeof saved.title === 'string' && saved.title.trim()) state.title = saved.title;
      if (typeof saved.subtitle === 'string') state.subtitle = saved.subtitle;
      if (typeof saved.org === 'string') state.org = saved.org;
      if (saved.palette && PALETTES[saved.palette]) state.palette = saved.palette;
      ['cover', 'toc', 'dividers', 'normalizeA4', 'pageNumbers', 'bookmarks', 'scrubMeta', 'watermarkOn', 'rememberBranding'].forEach((k) => {
        if (typeof saved[k] === 'boolean') state[k] = saved[k];
      });
      if (typeof saved.watermarkText === 'string') state.watermarkText = saved.watermarkText;
      if (typeof saved.targetKb === 'number' && saved.targetKb >= 0) state.targetKb = saved.targetKb;
    } catch (_) {}
  }

  function saveBranding() {
    if (!state.rememberBranding) return;
    try {
      const payload = {
        preset: state.preset,
        badge: state.badge,
        title: state.title,
        subtitle: state.subtitle,
        org: state.org,
        palette: state.palette,
        cover: state.cover,
        toc: state.toc,
        dividers: state.dividers,
        normalizeA4: state.normalizeA4,
        pageNumbers: state.pageNumbers,
        bookmarks: state.bookmarks,
        scrubMeta: state.scrubMeta,
        watermarkOn: state.watermarkOn,
        watermarkText: state.watermarkText,
        targetKb: state.targetKb,
        rememberBranding: state.rememberBranding
      };
      global.localStorage && global.localStorage.setItem(BRANDING_KEY, JSON.stringify(payload));
    } catch (_) {}
  }

  function clearBranding() {
    try { global.localStorage && global.localStorage.removeItem(BRANDING_KEY); } catch (_) {}
    const p = PRESETS.job;
    state.preset = 'job';
    state.badge = p.badge;
    state.title = p.title;
    state.subtitle = p.subtitle;
    state.org = p.org;
    state.palette = p.palette;
    state.cover = p.cover;
    state.toc = p.toc;
    state.dividers = p.dividers;
    state.normalizeA4 = p.normalizeA4;
    state.pageNumbers = p.pageNumbers;
    state.bookmarks = p.bookmarks;
    state.scrubMeta = p.scrubMeta;
    state.watermarkOn = false;
    state.watermarkText = 'CONFIDENTIAL';
    state.targetKb = 0;
    syncInputsFromState();
    renderAll();
    setStatus('Personal branding reset to defaults.');
  }

  /**
   * Parse human page-range spec like "1-3, 5, 7-" into sorted 0-based unique page indices.
   * Empty/blank string returns all pages [0..totalPages-1].
   */
  function parsePageRange(spec, totalPages) {
    const max = Math.max(1, Number(totalPages) || 1);
    const cleaned = String(spec || '').trim();
    if (!cleaned) {
      return { indices: Array.from({ length: max }, (_, i) => i), valid: true, isSubset: false };
    }
    const out = new Set();
    const parts = cleaned.split(/[,\s]+/).filter(Boolean);
    let anyValid = false;
    for (const part of parts) {
      const m = part.match(/^(\d+)(?:-(\d*))?$/);
      if (!m) return { indices: Array.from({ length: max }, (_, i) => i), valid: false, isSubset: false };
      let start = parseInt(m[1], 10);
      let end = m[2] === undefined ? start : (m[2] === '' ? max : parseInt(m[2], 10));
      if (isNaN(start) || isNaN(end) || start < 1 || end < 1) {
        return { indices: Array.from({ length: max }, (_, i) => i), valid: false, isSubset: false };
      }
      if (start > end) { const t = start; start = end; end = t; }
      for (let p = start; p <= Math.min(end, max); p++) {
        out.add(p - 1);
        anyValid = true;
      }
    }
    if (!anyValid) return { indices: Array.from({ length: max }, (_, i) => i), valid: false, isSubset: false };
    const indices = Array.from(out).sort((a, b) => a - b);
    return { indices, valid: true, isSubset: indices.length < max };
  }

  function toWinAnsiSafe(str) {
    return String(str || '')
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/\u2022/g, '*')
      .replace(/\u2026/g, '...')
      .replace(/[^\x20-\x7E\xA0-\xFF]/g, '')
      .trim();
  }

  function formatBytes(bytes) {
    if (!bytes || bytes < 1024) return (bytes || 0) + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function cleanFileTitle(filename) {
    return String(filename || 'Untitled Document')
      .replace(/\.[^.]+$/, '')
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function escHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function wrapLines(text, font, fontSize, maxWidth) {
    const clean = toWinAnsiSafe(text);
    if (!clean) return [];
    const words = clean.split(/\s+/);
    const lines = [];
    let current = '';
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const test = current ? current + ' ' + w : w;
      if (font.widthOfTextAtSize(test, fontSize) <= maxWidth) {
        current = test;
      } else {
        if (current) lines.push(current);
        current = w;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  function computePagePlan() {
    const coverPages = state.cover ? 1 : 0;
    const tocEntriesPerPage = 16;
    const tocPages = (state.toc && state.items.length > 0)
      ? Math.max(1, Math.ceil(state.items.length / tocEntriesPerPage))
      : 0;
    let cursor = coverPages + tocPages + 1;
    const sections = state.items.map((item, idx) => {
      const parsed = item.kind === 'pdf'
        ? parsePageRange(item.rangeSpec, item.pageCount)
        : { indices: [0], valid: true, isSubset: false };
      const count = Math.max(1, parsed.indices.length);
      const dividerPage = state.dividers ? cursor : null;
      if (state.dividers) cursor += 1;
      const startPage = cursor;
      cursor += count;
      return {
        index: idx + 1,
        item,
        selectedIndices: parsed.indices,
        rangeValid: parsed.valid,
        isSubset: parsed.isSubset,
        selectedCount: count,
        dividerPage,
        startPage,
        endPage: startPage + count - 1
      };
    });
    const totalPages = Math.max(coverPages + tocPages, cursor - 1);
    return { coverPages, tocPages, sections, totalPages };
  }

  /**
   * Build native PDF /Outlines bookmark tree directly via pdf-lib low-level context objects.
   * Safe no-op if a mock/stub PDFLib lacks context.obj / context.register.
   */
  function attachNativeBookmarks(outDoc, entries) {
    try {
      const { PDFName, PDFString } = global.PDFLib;
      if (!outDoc || !outDoc.context || !outDoc.context.obj || !outDoc.context.register || !PDFName || !PDFString) return false;
      if (!entries || !entries.length) return false;
      const allPages = outDoc.getPages();
      const ctx = outDoc.context;

      const rootRef = ctx.nextRef();
      const itemRefs = entries.map(() => ctx.nextRef());

      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        const targetPage = allPages[e.pageIndex];
        if (!targetPage || !targetPage.ref) continue;
        const dictMap = {
          Title: PDFString.of(toWinAnsiSafe(e.title || 'Section').slice(0, 120)),
          Parent: rootRef,
          Dest: ctx.obj([targetPage.ref, PDFName.of('Fit')])
        };
        if (i > 0) dictMap.Prev = itemRefs[i - 1];
        if (i < entries.length - 1) dictMap.Next = itemRefs[i + 1];
        ctx.assign(itemRefs[i], ctx.obj(dictMap));
      }

      ctx.assign(rootRef, ctx.obj({
        Type: PDFName.of('Outlines'),
        First: itemRefs[0],
        Last: itemRefs[itemRefs.length - 1],
        Count: entries.length
      }));

      outDoc.catalog.set(PDFName.of('Outlines'), rootRef);
      outDoc.catalog.set(PDFName.of('PageMode'), PDFName.of('UseOutlines'));
      return true;
    } catch (err) {
      console.warn('[PacketStudio] Bookmark outline skipped:', err);
      return false;
    }
  }

  /**
   * Add a clickable /Link annotation over a TOC row pointing to the target page ref.
   */
  function addTocLinkAnnotation(outDoc, page, rect, targetPage) {
    try {
      const { PDFName, PDFArray } = global.PDFLib;
      if (!outDoc || !outDoc.context || !outDoc.context.obj || !outDoc.context.register || !page || !targetPage || !targetPage.ref) return false;
      const ctx = outDoc.context;
      const linkDict = ctx.obj({
        Type: PDFName.of('Annot'),
        Subtype: PDFName.of('Link'),
        Rect: rect,
        Border: [0, 0, 0],
        Dest: [targetPage.ref, PDFName.of('Fit')]
      });
      const linkRef = ctx.register(linkDict);
      let annots = page.node.lookup(PDFName.of('Annots'));
      if (annots && typeof annots.push === 'function') {
        annots.push(linkRef);
      } else {
        page.node.set(PDFName.of('Annots'), PDFArray ? ctx.obj([linkRef]) : ctx.obj([linkRef]));
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  /**
   * Built-in local Target-KB PDF compressor using pdf.js -> offscreen canvas -> binary search JPEG quality.
   */
  async function compressPdfBytesToTargetKb(inputBytes, targetKb) {
    const targetBytes = Math.max(20, Number(targetKb) || 0) * 1024;
    if (!inputBytes || inputBytes.byteLength <= targetBytes) {
      return { bytes: inputBytes, compressed: false, note: 'already-under' };
    }
    if (!global.pdfjsLib || !global.pdfjsLib.getDocument || !global.PDFLib || !global.PDFLib.PDFDocument) {
      return { bytes: inputBytes, compressed: false, note: 'engine-unavailable' };
    }
    const { PDFDocument } = global.PDFLib;
    const src = await global.pdfjsLib.getDocument({ data: inputBytes.slice() }).promise;
    const numPages = src.numPages;

    const scales = [1.35, 1.05, 0.82];
    let bestBytes = inputBytes;

    for (const baseScale of scales) {
      // Render all pages once per scale
      const canvases = [];
      for (let p = 1; p <= numPages; p++) {
        const pg = await src.getPage(p);
        const vp = pg.getViewport({ scale: baseScale });
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(vp.width));
        c.height = Math.max(1, Math.round(vp.height));
        const cx = c.getContext('2d');
        cx.fillStyle = '#ffffff';
        cx.fillRect(0, 0, c.width, c.height);
        await pg.render({ canvasContext: cx, viewport: vp }).promise;
        canvases.push({ canvas: c, w: vp.width / baseScale, h: vp.height / baseScale });
      }

      let lo = 0.28, hi = 0.86;
      for (let step = 0; step < 5; step++) {
        const q = (lo + hi) / 2;
        const doc = await PDFDocument.create();
        for (const entry of canvases) {
          const dataUrl = entry.canvas.toDataURL('image/jpeg', q);
          const bin = atob(dataUrl.split(',')[1]);
          const arr = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
          const jpg = await doc.embedJpg(arr);
          const pg = doc.addPage([entry.w, entry.h]);
          pg.drawImage(jpg, { x: 0, y: 0, width: entry.w, height: entry.h });
        }
        const out = await doc.save({ updateMetadata: false });
        if (out.byteLength < bestBytes.byteLength) bestBytes = out;
        if (out.byteLength <= targetBytes) {
          lo = q;
          if (out.byteLength >= targetBytes * 0.78) {
            return { bytes: out, compressed: true, note: 'target-met' };
          }
        } else {
          hi = q;
        }
      }
      if (bestBytes.byteLength <= targetBytes) {
        return { bytes: bestBytes, compressed: true, note: 'target-met' };
      }
    }
    return { bytes: bestBytes, compressed: bestBytes.byteLength < inputBytes.byteLength, note: 'best-effort' };
  }

  function injectStyles() {
    if (document.getElementById('kk-packet-style')) return;
    const style = document.createElement('style');
    style.id = 'kk-packet-style';
    style.textContent = `
      #kk-packet-backdrop {
        position: fixed;
        inset: 0;
        z-index: 100060;
        background: rgba(15, 23, 42, 0.62);
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
        display: none;
        align-items: center;
        justify-content: center;
        padding: 18px;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      }
      #kk-packet-backdrop.open {
        display: flex;
        animation: kkPacketFade 0.18s ease-out;
      }
      @keyframes kkPacketFade {
        from { opacity: 0; transform: scale(0.985); }
        to { opacity: 1; transform: scale(1); }
      }
      .kk-packet-modal {
        width: min(1180px, 96vw);
        height: min(850px, 93vh);
        background: #ffffff;
        color: #0f172a;
        border-radius: 18px;
        box-shadow: 0 28px 80px rgba(15, 23, 42, 0.35), 0 0 0 1px rgba(148, 163, 184, 0.22);
        display: flex;
        flex-direction: column;
        overflow: hidden;
      }
      body.dark .kk-packet-modal,
      html.dark .kk-packet-modal,
      [data-theme="dark"] .kk-packet-modal {
        background: #0f172a;
        color: #f1f5f9;
        box-shadow: 0 28px 80px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(148, 163, 184, 0.18);
      }
      .kk-pkt-hdr {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 14px 20px;
        border-bottom: 1px solid rgba(148, 163, 184, 0.22);
        background: linear-gradient(135deg, rgba(79, 70, 229, 0.06), rgba(16, 185, 129, 0.04));
        flex-shrink: 0;
      }
      .kk-pkt-hdr-left { display: flex; align-items: center; gap: 12px; min-width: 0; }
      .kk-pkt-logo {
        width: 38px; height: 38px; border-radius: 11px;
        background: linear-gradient(135deg, #4f46e5, #7c3aed);
        color: #fff; display: grid; place-items: center; font-size: 19px; flex-shrink: 0;
        box-shadow: 0 6px 16px rgba(79, 70, 229, 0.32);
      }
      .kk-pkt-title-wrap h2 { margin: 0; font-size: 16px; font-weight: 700; letter-spacing: -0.01em; display:flex; align-items:center; gap:8px; }
      .kk-pkt-ver { font-size: 10px; font-weight: 700; padding: 2px 7px; border-radius: 999px; background: rgba(79,70,229,0.12); color:#4f46e5; }
      .kk-pkt-title-wrap p { margin: 2px 0 0; font-size: 12px; color: #64748b; }
      body.dark .kk-pkt-title-wrap p, html.dark .kk-pkt-title-wrap p { color: #94a3b8; }
      .kk-pkt-hdr-right { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
      .kk-pkt-pill {
        font-size: 11px; font-weight: 600; padding: 5px 10px; border-radius: 999px;
        background: rgba(16, 185, 129, 0.12); color: #059669;
        border: 1px solid rgba(16, 185, 129, 0.28); white-space: nowrap;
      }
      .kk-pkt-stat-pill {
        font-size: 11.5px; font-weight: 600; padding: 5px 11px; border-radius: 999px;
        background: rgba(79, 70, 229, 0.1); color: #4f46e5;
        border: 1px solid rgba(79, 70, 229, 0.22); white-space: nowrap;
      }
      body.dark .kk-pkt-stat-pill, html.dark .kk-pkt-stat-pill { color: #a5b4fc; background: rgba(99, 102, 241, 0.18); }
      .kk-pkt-close {
        width: 34px; height: 34px; border-radius: 9px;
        border: 1px solid rgba(148, 163, 184, 0.28); background: transparent;
        color: inherit; font-size: 18px; cursor: pointer; display: grid; place-items: center;
      }
      .kk-pkt-close:hover { background: rgba(148, 163, 184, 0.16); }

      .kk-pkt-body {
        flex: 1 1 auto; min-height: 0;
        display: grid; grid-template-columns: 355px 1fr; overflow: hidden;
      }
      .kk-pkt-sidebar {
        border-right: 1px solid rgba(148, 163, 184, 0.22);
        padding: 15px 18px; overflow-y: auto;
        display: flex; flex-direction: column; gap: 14px;
        background: rgba(248, 250, 252, 0.65);
      }
      body.dark .kk-pkt-sidebar, html.dark .kk-pkt-sidebar { background: rgba(15, 23, 42, 0.55); }
      .kk-pkt-sec-lbl {
        font-size: 10.5px; font-weight: 700; text-transform: uppercase;
        letter-spacing: 0.06em; color: #64748b; margin: 0 0 7px;
        display: flex; align-items: center; justify-content: space-between;
      }
      body.dark .kk-pkt-sec-lbl, html.dark .kk-pkt-sec-lbl { color: #94a3b8; }
      .kk-pkt-link-btn {
        background: none; border: none; padding: 0; font-size: 10.5px; font-weight: 600;
        color: #4f46e5; cursor: pointer; text-transform: none; letter-spacing: 0;
      }
      .kk-pkt-link-btn:hover { text-decoration: underline; }

      .kk-pkt-presets { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; }
      .kk-pkt-preset-btn {
        padding: 8px 10px; border-radius: 10px;
        border: 1px solid rgba(148, 163, 184, 0.28); background: #ffffff;
        color: inherit; font-size: 12px; font-weight: 600; text-align: left;
        cursor: pointer; transition: all 0.14s ease;
      }
      body.dark .kk-pkt-preset-btn, html.dark .kk-pkt-preset-btn { background: #1e293b; }
      .kk-pkt-preset-btn:hover { border-color: #4f46e5; transform: translateY(-1px); }
      .kk-pkt-preset-btn.active { border-color: #4f46e5; background: rgba(79, 70, 229, 0.1); color: #4f46e5; }
      body.dark .kk-pkt-preset-btn.active, html.dark .kk-pkt-preset-btn.active { color: #a5b4fc; background: rgba(99, 102, 241, 0.22); }

      .kk-pkt-field { display: flex; flex-direction: column; gap: 4px; margin-bottom: 8px; }
      .kk-pkt-field label { font-size: 11.5px; font-weight: 600; color: #475569; }
      body.dark .kk-pkt-field label, html.dark .kk-pkt-field label { color: #cbd5e1; }
      .kk-pkt-field input, .kk-pkt-field select {
        padding: 7px 10px; border-radius: 9px;
        border: 1px solid rgba(148, 163, 184, 0.32); background: #ffffff;
        color: inherit; font-size: 12.5px; font-family: inherit; outline: none;
      }
      body.dark .kk-pkt-field input, body.dark .kk-pkt-field select,
      html.dark .kk-pkt-field input, html.dark .kk-pkt-field select { background: #1e293b; }
      .kk-pkt-field input:focus, .kk-pkt-field select:focus { border-color: #4f46e5; box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.14); }

      .kk-pkt-swatches { display: flex; gap: 8px; align-items: center; }
      .kk-pkt-swatch {
        width: 25px; height: 25px; border-radius: 50%; border: 2px solid transparent;
        cursor: pointer; transition: transform 0.12s ease;
        box-shadow: inset 0 0 0 2px rgba(255,255,255,0.45);
      }
      .kk-pkt-swatch:hover { transform: scale(1.12); }
      .kk-pkt-swatch.active { border-color: #0f172a; transform: scale(1.14); box-shadow: 0 0 0 2px #fff, 0 0 0 4px #4f46e5; }

      .kk-pkt-toggles { display: flex; flex-direction: column; gap: 6px; }
      .kk-pkt-toggle {
        display: flex; align-items: center; justify-content: space-between; gap: 10px;
        padding: 6.5px 10px; border-radius: 9px;
        border: 1px solid rgba(148, 163, 184, 0.22); background: #ffffff;
        font-size: 12px; font-weight: 500; cursor: pointer;
      }
      body.dark .kk-pkt-toggle, html.dark .kk-pkt-toggle { background: #1e293b; }
      .kk-pkt-toggle input[type="checkbox"] { width: 15px; height: 15px; accent-color: #4f46e5; cursor: pointer; }

      .kk-pkt-inline-box {
        padding: 8px 10px; border-radius: 9px;
        border: 1px solid rgba(79, 70, 229, 0.22); background: rgba(79, 70, 229, 0.04);
        display: flex; flex-direction: column; gap: 6px;
      }
      .kk-pkt-kb-row { display: flex; gap: 5px; flex-wrap: wrap; }
      .kk-pkt-kb-chip {
        padding: 4px 8px; border-radius: 7px; font-size: 11px; font-weight: 600;
        border: 1px solid rgba(148, 163, 184, 0.32); background: #fff; color: inherit; cursor: pointer;
      }
      body.dark .kk-pkt-kb-chip, html.dark .kk-pkt-kb-chip { background: #1e293b; }
      .kk-pkt-kb-chip.active { background: #4f46e5; border-color: #4f46e5; color: #fff; }

      .kk-pkt-main {
        padding: 16px 20px; overflow-y: auto;
        display: flex; flex-direction: column; gap: 13px;
      }
      .kk-pkt-top-grid { display: grid; grid-template-columns: 1.05fr 0.95fr; gap: 14px; }
      .kk-pkt-dropzone {
        border: 2px dashed rgba(79, 70, 229, 0.38); border-radius: 14px; padding: 16px;
        background: linear-gradient(135deg, rgba(79, 70, 229, 0.04), rgba(124, 58, 237, 0.03));
        display: flex; flex-direction: column; align-items: center; justify-content: center;
        text-align: center; gap: 7px; cursor: pointer; transition: all 0.16s ease; min-height: 152px;
      }
      .kk-pkt-dropzone.dragover { border-color: #4f46e5; background: rgba(79, 70, 229, 0.12); transform: scale(1.01); }
      .kk-pkt-dropzone h4 { margin: 0; font-size: 14px; font-weight: 700; }
      .kk-pkt-dropzone p { margin: 0; font-size: 12px; color: #64748b; }
      body.dark .kk-pkt-dropzone p, html.dark .kk-pkt-dropzone p { color: #94a3b8; }
      .kk-pkt-drop-btns { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; margin-top: 3px; }
      .kk-pkt-mini-btn {
        padding: 6px 12px; border-radius: 8px;
        border: 1px solid rgba(79, 70, 229, 0.32); background: #ffffff; color: #4f46e5;
        font-size: 12px; font-weight: 600; cursor: pointer;
      }
      body.dark .kk-pkt-mini-btn, html.dark .kk-pkt-mini-btn { background: #1e293b; color: #a5b4fc; }
      .kk-pkt-mini-btn:hover { background: #4f46e5; color: #fff; }

      .kk-pkt-preview-card {
        border: 1px solid rgba(148, 163, 184, 0.24); border-radius: 14px; padding: 12px;
        background: rgba(248, 250, 252, 0.72); display: flex; flex-direction: column; gap: 8px;
      }
      body.dark .kk-pkt-preview-card, html.dark .kk-pkt-preview-card { background: #1e293b; }
      .kk-pkt-preview-sheets { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; flex: 1; }
      .kk-pkt-sheet {
        background: #ffffff; color: #0f172a; border-radius: 7px;
        border: 1px solid rgba(148, 163, 184, 0.28); padding: 10px; min-height: 120px;
        display: flex; flex-direction: column; position: relative; overflow: hidden;
        box-shadow: 0 4px 12px rgba(15, 23, 42, 0.06);
      }
      .kk-pkt-sheet-bar { position: absolute; top: 0; left: 0; right: 0; height: 5px; }
      .kk-pkt-sheet-badge { font-size: 7.5px; font-weight: 800; letter-spacing: 0.08em; margin-top: 4px; text-transform: uppercase; }
      .kk-pkt-sheet-title { font-size: 10.5px; font-weight: 800; line-height: 1.25; margin-top: 5px; color: #0f172a; }
      .kk-pkt-sheet-sub { font-size: 8px; color: #64748b; margin-top: 3px; line-height: 1.3; }
      .kk-pkt-sheet-meta {
        margin-top: auto; padding-top: 6px; border-top: 1px solid #e2e8f0;
        font-size: 7.5px; color: #475569; display: flex; justify-content: space-between;
      }
      .kk-pkt-wm-preview {
        position: absolute; inset: 0; display: grid; place-items: center;
        pointer-events: none; font-size: 10px; font-weight: 800; letter-spacing: 0.14em;
        color: rgba(15, 23, 42, 0.09); transform: rotate(-28deg); white-space: nowrap;
      }
      .kk-pkt-toc-row {
        display: flex; justify-content: space-between; gap: 6px; font-size: 8px;
        padding: 2.5px 0; border-bottom: 1px dotted #cbd5e1; color: #334155;
      }
      .kk-pkt-toc-row span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

      .kk-pkt-queue-hdr { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
      .kk-pkt-queue { display: flex; flex-direction: column; gap: 8px; }
      .kk-pkt-item {
        display: flex; align-items: center; gap: 9px; padding: 10px 12px;
        border-radius: 12px; border: 1px solid rgba(148, 163, 184, 0.24);
        background: #ffffff; transition: border-color 0.14s ease, box-shadow 0.14s ease, transform 0.12s ease;
        cursor: grab;
      }
      body.dark .kk-pkt-item, html.dark .kk-pkt-item { background: #1e293b; }
      .kk-pkt-item:active { cursor: grabbing; }
      .kk-pkt-item.dragging { opacity: 0.48; transform: scale(0.99); }
      .kk-pkt-item.drag-over { border-color: #4f46e5; box-shadow: 0 0 0 2px rgba(79, 70, 229, 0.35); }
      .kk-pkt-item:hover { border-color: rgba(79, 70, 229, 0.42); box-shadow: 0 4px 14px rgba(15, 23, 42, 0.06); }
      .kk-pkt-drag-handle {
        font-size: 14px; color: #94a3b8; cursor: grab; user-select: none; padding: 0 2px; flex-shrink: 0;
      }
      .kk-pkt-idx {
        width: 28px; height: 28px; border-radius: 8px; font-size: 11.5px; font-weight: 800;
        display: grid; place-items: center; flex-shrink: 0; color: #fff;
      }
      .kk-pkt-item-info { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
      .kk-pkt-item-title-inp {
        width: 100%; border: 1px solid transparent; border-radius: 6px; padding: 2px 6px; margin-left: -6px;
        font-size: 13px; font-weight: 700; background: transparent; color: inherit; font-family: inherit;
      }
      .kk-pkt-item-title-inp:hover, .kk-pkt-item-title-inp:focus {
        border-color: rgba(79, 70, 229, 0.35); background: rgba(79, 70, 229, 0.05); outline: none;
      }
      .kk-pkt-item-meta { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; font-size: 11px; color: #64748b; }
      body.dark .kk-pkt-item-meta, html.dark .kk-pkt-item-meta { color: #94a3b8; }
      .kk-pkt-chip { padding: 2px 7px; border-radius: 6px; font-size: 10.5px; font-weight: 700; background: rgba(148, 163, 184, 0.16); }
      .kk-pkt-chip.pg { background: rgba(79, 70, 229, 0.12); color: #4f46e5; }
      body.dark .kk-pkt-chip.pg, html.dark .kk-pkt-chip.pg { color: #a5b4fc; }
      .kk-pkt-range-inp {
        width: 82px; padding: 2px 6px; border-radius: 6px;
        border: 1px solid rgba(148, 163, 184, 0.35); background: transparent;
        color: inherit; font-size: 11px; font-family: inherit;
      }
      .kk-pkt-range-inp.invalid { border-color: #dc2626; background: rgba(220, 38, 38, 0.08); }
      .kk-pkt-item-acts { display: flex; gap: 4px; flex-shrink: 0; }
      .kk-pkt-icon-btn {
        width: 27px; height: 27px; border-radius: 7px;
        border: 1px solid rgba(148, 163, 184, 0.28); background: transparent;
        color: inherit; cursor: pointer; font-size: 13px; display: grid; place-items: center;
      }
      .kk-pkt-icon-btn:hover { background: rgba(79, 70, 229, 0.12); border-color: #4f46e5; }
      .kk-pkt-icon-btn.del:hover { background: rgba(220, 38, 38, 0.14); border-color: #dc2626; color: #dc2626; }

      .kk-pkt-empty {
        text-align: center; padding: 26px 18px; border-radius: 12px;
        border: 1px dashed rgba(148, 163, 184, 0.35); color: #64748b; font-size: 13px;
      }

      .kk-pkt-ftr {
        padding: 12px 20px; border-top: 1px solid rgba(148, 163, 184, 0.22);
        display: flex; align-items: center; justify-content: space-between;
        gap: 12px; flex-wrap: wrap; background: rgba(248, 250, 252, 0.8); flex-shrink: 0;
      }
      body.dark .kk-pkt-ftr, html.dark .kk-pkt-ftr { background: rgba(15, 23, 42, 0.82); }
      .kk-pkt-status { display: flex; flex-direction: column; gap: 5px; min-width: 220px; flex: 1 1 240px; }
      .kk-pkt-status-txt { font-size: 12px; font-weight: 600; color: #475569; }
      body.dark .kk-pkt-status-txt, html.dark .kk-pkt-status-txt { color: #cbd5e1; }
      .kk-pkt-prog { height: 6px; border-radius: 999px; background: rgba(148, 163, 184, 0.22); overflow: hidden; display: none; }
      .kk-pkt-prog.show { display: block; }
      .kk-pkt-prog-fill { height: 100%; width: 0%; background: linear-gradient(90deg, #4f46e5, #059669); transition: width 0.2s ease; }
      .kk-pkt-ftr-acts { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
      .kk-pkt-btn-primary {
        padding: 10px 18px; border-radius: 11px; border: none;
        background: linear-gradient(135deg, #4f46e5, #6366f1); color: #ffffff;
        font-size: 13px; font-weight: 700; cursor: pointer;
        box-shadow: 0 8px 20px rgba(79, 70, 229, 0.3); transition: transform 0.14s ease, box-shadow 0.14s ease;
      }
      .kk-pkt-btn-primary:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 10px 24px rgba(79, 70, 229, 0.4); }
      .kk-pkt-btn-primary:disabled { opacity: 0.55; cursor: not-allowed; }
      .kk-pkt-handoff-btn {
        padding: 8px 12px; border-radius: 10px;
        border: 1px solid rgba(79, 70, 229, 0.32); background: rgba(79, 70, 229, 0.08);
        color: #4f46e5; font-size: 12px; font-weight: 600; cursor: pointer;
      }
      body.dark .kk-pkt-handoff-btn, html.dark .kk-pkt-handoff-btn { color: #a5b4fc; background: rgba(99, 102, 241, 0.18); }
      .kk-pkt-handoff-btn:hover { background: #4f46e5; color: #fff; }

      @media (max-width: 860px) {
        .kk-pkt-body { grid-template-columns: 1fr; overflow-y: auto; }
        .kk-pkt-sidebar { border-right: none; border-bottom: 1px solid rgba(148, 163, 184, 0.22); overflow-y: visible; }
        .kk-pkt-main { overflow-y: visible; }
        .kk-pkt-top-grid { grid-template-columns: 1fr; }
      }
    `;
    document.head.appendChild(style);
  }

  function ensureModal() {
    loadBranding();
    injectStyles();
    let backdrop = document.getElementById('kk-packet-backdrop');
    if (backdrop) return backdrop;

    backdrop = document.createElement('div');
    backdrop.id = 'kk-packet-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-label', 'Kaakitham Packet Studio');

    backdrop.innerHTML = `
      <div class="kk-packet-modal">
        <div class="kk-pkt-hdr">
          <div class="kk-pkt-hdr-left">
            <div class="kk-pkt-logo">&#x1F4DA;</div>
            <div class="kk-pkt-title-wrap">
              <h2>Kaakitham Packet Studio <span class="kk-pkt-ver">v2.0</span></h2>
              <p>Clickable TOC Links &middot; Native Bookmarks &middot; Page Ranges &middot; Watermark &middot; Auto Target-KB</p>
            </div>
          </div>
          <div class="kk-pkt-hdr-right">
            <span class="kk-pkt-pill">&#x1F6E1;&#xFE0F; 100% Local &middot; 0 B Uploaded</span>
            <span class="kk-pkt-stat-pill" id="kkPktSummaryPill">0 Files &middot; 1 Page</span>
            <button type="button" class="kk-pkt-close" id="kkPktCloseBtn" aria-label="Close Packet Studio">&times;</button>
          </div>
        </div>

        <div class="kk-pkt-body">
          <aside class="kk-pkt-sidebar">
            <div>
              <div class="kk-pkt-sec-lbl">1. Blueprint Presets</div>
              <div class="kk-pkt-presets" id="kkPktPresets">
                <button type="button" class="kk-pkt-preset-btn active" data-preset="job">&#x1F4BC; Job Application</button>
                <button type="button" class="kk-pkt-preset-btn" data-preset="visa">&#x1F393; College / Visa</button>
                <button type="button" class="kk-pkt-preset-btn" data-preset="project">&#x1F4D0; Project Report</button>
                <button type="button" class="kk-pkt-preset-btn" data-preset="proposal">&#x1F9FE; Client Proposal</button>
              </div>
            </div>

            <div>
              <div class="kk-pkt-sec-lbl">
                <span>2. Cover Page &amp; Branding</span>
                <button type="button" class="kk-pkt-link-btn" id="kkPktResetBrandBtn">Reset</button>
              </div>
              <div class="kk-pkt-field">
                <label for="kkPktTitle">Packet Title</label>
                <input id="kkPktTitle" type="text" maxlength="90" />
              </div>
              <div class="kk-pkt-field">
                <label for="kkPktSubtitle">Subtitle / Applicant Name</label>
                <input id="kkPktSubtitle" type="text" maxlength="110" />
              </div>
              <div class="kk-pkt-field">
                <label for="kkPktOrg">Organization / Reference ID</label>
                <input id="kkPktOrg" type="text" maxlength="80" />
              </div>
              <div class="kk-pkt-field">
                <label for="kkPktDate">Date</label>
                <input id="kkPktDate" type="text" maxlength="40" />
              </div>
              <div class="kk-pkt-field">
                <label>Accent Theme</label>
                <div class="kk-pkt-swatches" id="kkPktSwatches">
                  ${Object.keys(PALETTES).map((k) => `<button type="button" class="kk-pkt-swatch ${k === 'indigo' ? 'active' : ''}" data-pal="${k}" title="${PALETTES[k].name}" style="background:${PALETTES[k].hex};"></button>`).join('')}
                </div>
              </div>
            </div>

            <div>
              <div class="kk-pkt-sec-lbl">3. Smart Assembly Options</div>
              <div class="kk-pkt-toggles">
                <label class="kk-pkt-toggle"><span>&#x2728; Vector Cover Page</span><input type="checkbox" id="kkPktOptCover" checked /></label>
                <label class="kk-pkt-toggle"><span>&#x1F4D1; Clickable Table of Contents</span><input type="checkbox" id="kkPktOptToc" checked /></label>
                <label class="kk-pkt-toggle"><span>&#x1F516; Native PDF Bookmarks</span><input type="checkbox" id="kkPktOptBookmarks" checked /></label>
                <label class="kk-pkt-toggle"><span>&#x1F4C4; Section Divider Pages</span><input type="checkbox" id="kkPktOptDividers" /></label>
                <label class="kk-pkt-toggle"><span>&#x1F4D0; Normalize All Pages to A4</span><input type="checkbox" id="kkPktOptA4" checked /></label>
                <label class="kk-pkt-toggle"><span>&#x1F522; Header &amp; Page X of Y</span><input type="checkbox" id="kkPktOptNums" checked /></label>
                <label class="kk-pkt-toggle"><span>&#x1F6E1;&#xFE0F; Scrub Hidden XMP Metadata</span><input type="checkbox" id="kkPktOptScrub" checked /></label>
                <label class="kk-pkt-toggle"><span>&#x1F4BE; Remember My Branding</span><input type="checkbox" id="kkPktOptRemember" checked /></label>
              </div>
            </div>

            <div class="kk-pkt-inline-box">
              <label class="kk-pkt-toggle" style="padding:2px 0;border:none;background:transparent;">
                <span><strong>&#x1F3F7;&#xFE0F; Watermark Stamp</strong></span>
                <input type="checkbox" id="kkPktOptWatermark" />
              </label>
              <div class="kk-pkt-field" id="kkPktWmWrap" style="display:none;margin-bottom:0;">
                <input id="kkPktWmText" type="text" maxlength="40" placeholder="CONFIDENTIAL / OFFICIAL COPY" />
              </div>
            </div>

            <div class="kk-pkt-inline-box">
              <div class="kk-pkt-sec-lbl" style="margin-bottom:2px;">&#x1F4C9; Keep Output Under (Target-KB)</div>
              <div class="kk-pkt-kb-row" id="kkPktKbChips">
                <button type="button" class="kk-pkt-kb-chip active" data-kb="0">Off</button>
                <button type="button" class="kk-pkt-kb-chip" data-kb="200">200 KB</button>
                <button type="button" class="kk-pkt-kb-chip" data-kb="500">500 KB</button>
                <button type="button" class="kk-pkt-kb-chip" data-kb="1024">1 MB</button>
                <button type="button" class="kk-pkt-kb-chip" data-kb="2048">2 MB</button>
              </div>
            </div>
          </aside>

          <main class="kk-pkt-main">
            <div class="kk-pkt-top-grid">
              <div class="kk-pkt-dropzone" id="kkPktDropzone">
                <div style="font-size:26px;">&#x1F4C2;</div>
                <h4>Drop PDFs &amp; Image Scans Here</h4>
                <p>Supports .pdf, .png, .jpg, .webp &mdash; drag cards below to reorder</p>
                <div class="kk-pkt-drop-btns">
                  <button type="button" class="kk-pkt-mini-btn" id="kkPktPickBtn">+ Add Files</button>
                  <button type="button" class="kk-pkt-mini-btn" id="kkPktDemoBtn">&#x26A1; Load Demo Packet</button>
                </div>
                <input type="file" id="kkPktFileInput" accept=".pdf,image/png,image/jpeg,image/webp" multiple style="display:none;" />
              </div>

              <div class="kk-pkt-preview-card">
                <div class="kk-pkt-sec-lbl" style="margin-bottom:2px;">Live Blueprint Preview</div>
                <div class="kk-pkt-preview-sheets" id="kkPktPreviewSheets"></div>
              </div>
            </div>

            <div class="kk-pkt-queue-hdr">
              <div class="kk-pkt-sec-lbl" style="margin:0;">Packet Sections (Drag &#x283F; to Reorder &middot; Slice Page Ranges e.g. 1-3, 5)</div>
              <button type="button" class="kk-pkt-mini-btn" id="kkPktClearBtn" style="display:none;">Clear All</button>
            </div>
            <div class="kk-pkt-queue" id="kkPktQueue"></div>
          </main>
        </div>

        <div class="kk-pkt-ftr">
          <div class="kk-pkt-status">
            <div class="kk-pkt-status-txt" id="kkPktStatusTxt">Add PDFs or images (or load the 3-doc demo) to assemble your unified dossier.</div>
            <div class="kk-pkt-prog" id="kkPktProg"><div class="kk-pkt-prog-fill" id="kkPktProgFill"></div></div>
          </div>
          <div class="kk-pkt-ftr-acts">
            <span id="kkPktHandoffWrap" style="display:none;gap:8px;align-items:center;flex-wrap:wrap;">
              <button type="button" class="kk-pkt-handoff-btn" id="kkPktToCompressBtn">&#x1F4C9; Compress More</button>
              <button type="button" class="kk-pkt-handoff-btn" id="kkPktToLockBtn">&#x1F510; Password Lock</button>
            </span>
            <button type="button" class="kk-pkt-btn-primary" id="kkPktBuildBtn" disabled>&#x1F680; Assemble Unified PDF</button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(backdrop);
    bindModalEvents(backdrop);
    syncInputsFromState();
    renderAll();
    return backdrop;
  }

  function syncInputsFromState() {
    const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
    const setChk = (id, val) => { const el = document.getElementById(id); if (el) el.checked = !!val; };
    setVal('kkPktTitle', state.title);
    setVal('kkPktSubtitle', state.subtitle);
    setVal('kkPktOrg', state.org);
    setVal('kkPktDate', state.date);
    setVal('kkPktWmText', state.watermarkText);
    setChk('kkPktOptCover', state.cover);
    setChk('kkPktOptToc', state.toc);
    setChk('kkPktOptBookmarks', state.bookmarks);
    setChk('kkPktOptDividers', state.dividers);
    setChk('kkPktOptA4', state.normalizeA4);
    setChk('kkPktOptNums', state.pageNumbers);
    setChk('kkPktOptScrub', state.scrubMeta);
    setChk('kkPktOptRemember', state.rememberBranding);
    setChk('kkPktOptWatermark', state.watermarkOn);

    const wmWrap = document.getElementById('kkPktWmWrap');
    if (wmWrap) wmWrap.style.display = state.watermarkOn ? 'flex' : 'none';

    document.querySelectorAll('#kkPktPresets .kk-pkt-preset-btn').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-preset') === state.preset);
    });
    document.querySelectorAll('#kkPktSwatches .kk-pkt-swatch').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-pal') === state.palette);
    });
    document.querySelectorAll('#kkPktKbChips .kk-pkt-kb-chip').forEach((b) => {
      b.classList.toggle('active', Number(b.getAttribute('data-kb')) === state.targetKb);
    });
  }

  function bindModalEvents(backdrop) {
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeModal(); });
    document.getElementById('kkPktCloseBtn').addEventListener('click', closeModal);
    document.getElementById('kkPktResetBrandBtn').addEventListener('click', clearBranding);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && state.isOpen) closeModal(); });

    document.getElementById('kkPktPresets').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-preset]');
      if (!btn) return;
      const key = btn.getAttribute('data-preset');
      const p = PRESETS[key];
      if (!p) return;
      state.preset = key;
      state.badge = p.badge;
      state.title = p.title;
      state.subtitle = p.subtitle;
      state.org = p.org;
      state.palette = p.palette;
      state.cover = p.cover;
      state.toc = p.toc;
      state.bookmarks = p.bookmarks;
      state.dividers = p.dividers;
      state.normalizeA4 = p.normalizeA4;
      state.pageNumbers = p.pageNumbers;
      state.scrubMeta = p.scrubMeta;
      saveBranding();
      syncInputsFromState();
      renderAll();
    });

    document.getElementById('kkPktSwatches').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-pal]');
      if (!btn) return;
      state.palette = btn.getAttribute('data-pal');
      saveBranding();
      syncInputsFromState();
      renderAll();
    });

    document.getElementById('kkPktKbChips').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-kb]');
      if (!btn) return;
      state.targetKb = Number(btn.getAttribute('data-kb')) || 0;
      saveBranding();
      syncInputsFromState();
    });

    const bindText = (id, key) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('input', () => { state[key] = el.value; saveBranding(); renderPreviewAndSummary(); });
    };
    bindText('kkPktTitle', 'title');
    bindText('kkPktSubtitle', 'subtitle');
    bindText('kkPktOrg', 'org');
    bindText('kkPktDate', 'date');
    bindText('kkPktWmText', 'watermarkText');

    const bindToggle = (id, key) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', () => {
        state[key] = el.checked;
        if (key === 'watermarkOn') {
          const wmWrap = document.getElementById('kkPktWmWrap');
          if (wmWrap) wmWrap.style.display = state.watermarkOn ? 'flex' : 'none';
        }
        if (key === 'rememberBranding' && state.rememberBranding) saveBranding();
        if (key !== 'rememberBranding') saveBranding();
        renderAll();
      });
    };
    bindToggle('kkPktOptCover', 'cover');
    bindToggle('kkPktOptToc', 'toc');
    bindToggle('kkPktOptBookmarks', 'bookmarks');
    bindToggle('kkPktOptDividers', 'dividers');
    bindToggle('kkPktOptA4', 'normalizeA4');
    bindToggle('kkPktOptNums', 'pageNumbers');
    bindToggle('kkPktOptScrub', 'scrubMeta');
    bindToggle('kkPktOptRemember', 'rememberBranding');
    bindToggle('kkPktOptWatermark', 'watermarkOn');

    const fileInput = document.getElementById('kkPktFileInput');
    const dropzone = document.getElementById('kkPktDropzone');

    document.getElementById('kkPktPickBtn').addEventListener('click', (e) => { e.stopPropagation(); fileInput.click(); });
    document.getElementById('kkPktDemoBtn').addEventListener('click', (e) => { e.stopPropagation(); loadSampleDemoPacket(); });
    dropzone.addEventListener('click', (e) => { if (!e.target.closest('button')) fileInput.click(); });
    fileInput.addEventListener('change', () => {
      if (fileInput.files && fileInput.files.length) {
        addFiles(fileInput.files);
        fileInput.value = '';
      }
    });

    ['dragenter', 'dragover'].forEach((ev) => {
      dropzone.addEventListener(ev, (e) => { e.preventDefault(); dropzone.classList.add('dragover'); });
    });
    ['dragleave', 'drop'].forEach((ev) => {
      dropzone.addEventListener(ev, (e) => { e.preventDefault(); dropzone.classList.remove('dragover'); });
    });
    dropzone.addEventListener('drop', (e) => {
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
    });

    document.getElementById('kkPktClearBtn').addEventListener('click', () => {
      state.items = [];
      state.lastBuiltFile = null;
      document.getElementById('kkPktHandoffWrap').style.display = 'none';
      renderAll();
      setStatus('Queue cleared. Add PDFs or images to start a new packet.');
    });

    document.getElementById('kkPktBuildBtn').addEventListener('click', assemblePacketPdf);

    document.getElementById('kkPktToCompressBtn').addEventListener('click', () => {
      if (!state.lastBuiltFile) return;
      const f = state.lastBuiltFile;
      closeModal();
      if (typeof global.openStudioTool === 'function') global.openStudioTool('compress');
      setTimeout(() => {
        const inp = document.getElementById('compressFilesInput');
        if (inp) {
          try {
            const dt = new DataTransfer();
            dt.items.add(f);
            inp.files = dt.files;
            inp.dispatchEvent(new Event('change', { bubbles: true }));
          } catch (_) {}
        }
      }, 100);
    });

    document.getElementById('kkPktToLockBtn').addEventListener('click', () => {
      if (!state.lastBuiltFile) return;
      const f = state.lastBuiltFile;
      closeModal();
      if (global.KaakithamPdfSecurity && typeof global.KaakithamPdfSecurity.openWithFile === 'function') {
        global.KaakithamPdfSecurity.openWithFile(f, 'lock');
      } else if (global.KaakithamPdfSecurity && typeof global.KaakithamPdfSecurity.open === 'function') {
        global.KaakithamPdfSecurity.open('lock');
      }
    });
  }

  function setStatus(msg, pct) {
    const txt = document.getElementById('kkPktStatusTxt');
    const prog = document.getElementById('kkPktProg');
    const fill = document.getElementById('kkPktProgFill');
    if (txt) txt.textContent = msg;
    if (prog && fill) {
      if (typeof pct === 'number') {
        prog.classList.add('show');
        fill.style.width = Math.max(0, Math.min(100, pct)) + '%';
      } else {
        prog.classList.remove('show');
      }
    }
  }

  async function addFiles(fileList) {
    const arr = Array.from(fileList || []);
    if (!arr.length) return;
    setStatus('Inspecting ' + arr.length + ' file(s) locally...', 20);

    for (let i = 0; i < arr.length; i++) {
      const file = arr[i];
      const name = file.name || ('Document_' + idSeq);
      const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(name);
      const isImg = /^image\/(png|jpeg|jpg|webp)$/i.test(file.type) || /\.(png|jpe?g|webp)$/i.test(name);
      if (!isPdf && !isImg) continue;

      try {
        const buf = await file.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let pageCount = 1;
        if (isPdf) await ensurePdfLib();
        if (isPdf && global.PDFLib && global.PDFLib.PDFDocument) {
          try {
            const doc = await global.PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
            pageCount = doc.getPageCount();
          } catch (_) { pageCount = 1; }
        }
        state.items.push({
          id: 'pkt_' + (idSeq++),
          file,
          name,
          title: cleanFileTitle(name),
          kind: isPdf ? 'pdf' : 'image',
          pageCount,
          rangeSpec: '',
          size: file.size || bytes.byteLength,
          bytes
        });
      } catch (err) {
        console.warn('[PacketStudio] Skipping unreadable file:', name, err);
      }
    }

    renderAll();
    setStatus('Ready! ' + state.items.length + ' section(s) loaded locally. Drag to reorder or slice page ranges.');
  }

  async function loadSampleDemoPacket() {
    if (!global.PDFLib || !global.PDFLib.PDFDocument) {
      setStatus('Loading local PDF engine (pdf-lib)...', 15);
      await ensurePdfLib();
    }
    if (!global.PDFLib || !global.PDFLib.PDFDocument) {
      setStatus('PDF engine could not load while offline without cache. Connect once to cache pdf-lib.');
      return;
    }
    setStatus('Generating 3-document local demo packet...', 35);
    const { PDFDocument, StandardFonts, rgb } = global.PDFLib;

    async function makeMiniPdf(filename, heading, lines, accentRgb) {
      const doc = await PDFDocument.create();
      const page = doc.addPage([A4_W, A4_H]);
      const bold = await doc.embedFont(StandardFonts.HelveticaBold);
      const reg = await doc.embedFont(StandardFonts.Helvetica);
      page.drawRectangle({ x: 48, y: A4_H - 96, width: A4_W - 96, height: 6, color: rgb(...accentRgb) });
      page.drawText(heading, { x: 48, y: A4_H - 134, size: 22, font: bold, color: rgb(0.08, 0.1, 0.18) });
      let y = A4_H - 176;
      lines.forEach((ln) => {
        page.drawText(ln, { x: 48, y, size: 12, font: reg, color: rgb(0.24, 0.29, 0.38) });
        y -= 24;
      });
      const bytes = await doc.save();
      const file = new File([bytes], filename, { type: 'application/pdf' });
      return {
        id: 'pkt_' + (idSeq++),
        file,
        name: filename,
        title: cleanFileTitle(filename),
        kind: 'pdf',
        pageCount: 1,
        rangeSpec: '',
        size: bytes.byteLength,
        bytes
      };
    }

    const demoDocs = [
      await makeMiniPdf('01_Executive_Resume.pdf', 'Executive Resume & Profile', [
        'Full-Stack & Systems Engineer — Offline-First Software Architecture',
        'Core Skills: JavaScript, WebAssembly, Embedded Systems, VLSI, UI/UX Craft',
        'Key Achievement: Built Kaakitham Studio (PWA, Desktop & Android TWA).'
      ], [0.31, 0.275, 0.898]),
      await makeMiniPdf('02_Academic_Transcript_Summary.pdf', 'Academic Transcript Summary', [
        'B.E. Electronics & Computer Engineering — Cumulative Honors',
        'Highlighted Coursework: Digital VLSI Design, Embedded RTOS, Algorithms',
        'Verified local demo sheet generated 100% offline inside Kaakitham.'
      ], [0.02, 0.588, 0.412]),
      await makeMiniPdf('03_Project_Portfolio_Certificate.pdf', 'Project & Achievement Certificate', [
        'Awarded for Excellence in Local-First Privacy Engineering',
        'Includes clickable TOC links, native PDF bookmarks & XMP scrubbing',
        'Try dragging cards to reorder or turning on Watermark Stamp!'
      ], [0.851, 0.467, 0.024])
    ];

    state.items.push(...demoDocs);
    renderAll();
    setStatus('Loaded 3 local demo documents! Click "Assemble Unified PDF" to test-drive.');
  }

  function renderPreviewAndSummary() {
    const plan = computePagePlan();
    const pal = PALETTES[state.palette] || PALETTES.indigo;
    const summaryPill = document.getElementById('kkPktSummaryPill');
    if (summaryPill) {
      summaryPill.textContent = `${state.items.length} File${state.items.length === 1 ? '' : 's'} · ${plan.totalPages} Page${plan.totalPages === 1 ? '' : 's'}${state.normalizeA4 ? ' · A4' : ''}`;
    }

    const sheets = document.getElementById('kkPktPreviewSheets');
    if (!sheets) return;

    const wmOverlay = (state.watermarkOn && state.watermarkText.trim())
      ? `<div class="kk-pkt-wm-preview">${escHtml(state.watermarkText.trim().toUpperCase())}</div>`
      : '';

    const coverHtml = state.cover ? `
      <div class="kk-pkt-sheet">
        <div class="kk-pkt-sheet-bar" style="background:${pal.hex};"></div>
        <div class="kk-pkt-sheet-badge" style="color:${pal.hex};">${escHtml(state.badge)}</div>
        <div class="kk-pkt-sheet-title">${escHtml(state.title || 'Untitled Packet')}</div>
        <div class="kk-pkt-sheet-sub">${escHtml(state.subtitle || '')}</div>
        <div class="kk-pkt-sheet-meta">
          <span>${escHtml(state.org || 'Kaakitham')}</span>
          <span>${plan.totalPages} pp.</span>
        </div>
      </div>
    ` : `
      <div class="kk-pkt-sheet" style="justify-content:center;align-items:center;color:#94a3b8;font-size:10px;text-align:center;">
        ${wmOverlay}Cover Page OFF<br/>Starts directly on content
      </div>
    `;

    const tocRows = plan.sections.slice(0, 5).map((s) => `
      <div class="kk-pkt-toc-row">
        <span>${String(s.index).padStart(2, '0')}. ${escHtml(s.item.title)}</span>
        <strong style="color:${pal.hex};">p.${s.startPage}</strong>
      </div>
    `).join('');

    const tocHtml = state.toc ? `
      <div class="kk-pkt-sheet">
        ${wmOverlay}
        <div class="kk-pkt-sheet-bar" style="background:${pal.hex};opacity:0.45;"></div>
        <div class="kk-pkt-sheet-badge" style="color:${pal.hex};">CLICKABLE TOC${state.bookmarks ? ' + BOOKMARKS' : ''}</div>
        <div style="margin-top:5px;">
          ${tocRows || '<div style="font-size:8.5px;color:#94a3b8;margin-top:10px;">Add files to auto-calculate exact page numbers.</div>'}
          ${plan.sections.length > 5 ? `<div style="font-size:7.5px;color:#64748b;margin-top:4px;">+ ${plan.sections.length - 5} more section(s)...</div>` : ''}
        </div>
      </div>
    ` : `
      <div class="kk-pkt-sheet" style="justify-content:center;align-items:center;color:#94a3b8;font-size:10px;text-align:center;">
        ${wmOverlay}Table of Contents OFF
      </div>
    `;

    sheets.innerHTML = coverHtml + tocHtml;
  }

  function renderAll() {
    renderPreviewAndSummary();
    const plan = computePagePlan();
    const pal = PALETTES[state.palette] || PALETTES.indigo;
    const queue = document.getElementById('kkPktQueue');
    const clearBtn = document.getElementById('kkPktClearBtn');
    const buildBtn = document.getElementById('kkPktBuildBtn');
    if (!queue) return;

    if (clearBtn) clearBtn.style.display = state.items.length ? 'inline-block' : 'none';
    if (buildBtn) buildBtn.disabled = state.building || state.items.length === 0;

    if (!state.items.length) {
      queue.innerHTML = `<div class="kk-pkt-empty">No documents queued yet. Drop PDFs or images above, or click <strong>&#x26A1; Load Demo Packet</strong> to try it right now.</div>`;
      return;
    }

    queue.innerHTML = plan.sections.map((sec, idx) => {
      const it = sec.item;
      const pageLabel = sec.selectedCount > 1
        ? `Starts p.${sec.startPage}–${sec.endPage}`
        : `Starts p.${sec.startPage}`;
      return `
        <div class="kk-pkt-item" draggable="true" data-drag-idx="${idx}" data-id="${it.id}">
          <span class="kk-pkt-drag-handle" title="Drag to reorder">&#x283F;</span>
          <div class="kk-pkt-idx" style="background:${pal.hex};">${String(sec.index).padStart(2, '0')}</div>
          <div class="kk-pkt-item-info">
            <input type="text" class="kk-pkt-item-title-inp" data-title-idx="${idx}" value="${escHtml(it.title)}" aria-label="Section Title" />
            <div class="kk-pkt-item-meta">
              <span class="kk-pkt-chip">${it.kind === 'pdf' ? 'PDF' : 'IMG'}</span>
              <span class="kk-pkt-chip pg">${pageLabel}</span>
              <span>${sec.selectedCount}${sec.isSubset ? '/' + it.pageCount : ''} pg</span>
              ${it.kind === 'pdf' ? `<input type="text" class="kk-pkt-range-inp ${sec.rangeValid ? '' : 'invalid'}" data-range-idx="${idx}" value="${escHtml(it.rangeSpec || '')}" placeholder="All (1-${it.pageCount})" title="Page range slice, e.g. 1-3, 5" />` : ''}
              <span>&middot; ${formatBytes(it.size)}</span>
            </div>
          </div>
          <div class="kk-pkt-item-acts">
            <button type="button" class="kk-pkt-icon-btn" data-act="up" data-idx="${idx}" title="Move Up" ${idx === 0 ? 'disabled style="opacity:0.35"' : ''}>&uarr;</button>
            <button type="button" class="kk-pkt-icon-btn" data-act="down" data-idx="${idx}" title="Move Down" ${idx === state.items.length - 1 ? 'disabled style="opacity:0.35"' : ''}>&darr;</button>
            <button type="button" class="kk-pkt-icon-btn del" data-act="del" data-idx="${idx}" title="Remove">&times;</button>
          </div>
        </div>
      `;
    }).join('');

    // Edit title live
    queue.querySelectorAll('.kk-pkt-item-title-inp').forEach((inp) => {
      inp.addEventListener('input', () => {
        const i = Number(inp.getAttribute('data-title-idx'));
        if (state.items[i]) {
          state.items[i].title = inp.value;
          renderPreviewAndSummary();
        }
      });
    });

    // Page-range slicing live
    queue.querySelectorAll('.kk-pkt-range-inp').forEach((inp) => {
      inp.addEventListener('input', () => {
        const i = Number(inp.getAttribute('data-range-idx'));
        if (!state.items[i]) return;
        state.items[i].rangeSpec = inp.value;
        const parsed = parsePageRange(inp.value, state.items[i].pageCount);
        inp.classList.toggle('invalid', !parsed.valid);
        renderPreviewAndSummary();
        // Update page badge inline without losing focus
        const card = inp.closest('.kk-pkt-item');
        if (card) {
          const updatedPlan = computePagePlan();
          const sec = updatedPlan.sections[i];
          const pgBadge = card.querySelector('.kk-pkt-chip.pg');
          if (pgBadge && sec) {
            pgBadge.textContent = sec.selectedCount > 1 ? `Starts p.${sec.startPage}–${sec.endPage}` : `Starts p.${sec.startPage}`;
          }
        }
      });
      inp.addEventListener('blur', () => renderAll());
    });

    // Button actions
    queue.querySelectorAll('[data-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.getAttribute('data-act');
        const idx = Number(btn.getAttribute('data-idx'));
        if (act === 'up' && idx > 0) {
          const tmp = state.items[idx - 1]; state.items[idx - 1] = state.items[idx]; state.items[idx] = tmp; renderAll();
        } else if (act === 'down' && idx < state.items.length - 1) {
          const tmp = state.items[idx + 1]; state.items[idx + 1] = state.items[idx]; state.items[idx] = tmp; renderAll();
        } else if (act === 'del') {
          state.items.splice(idx, 1); renderAll();
        }
      });
    });

    // HTML5 Drag-to-Reorder
    queue.querySelectorAll('.kk-pkt-item').forEach((card) => {
      card.addEventListener('dragstart', (e) => {
        if (e.target.tagName === 'INPUT') { e.preventDefault(); return; }
        dragFromIdx = Number(card.getAttribute('data-drag-idx'));
        card.classList.add('dragging');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          try { e.dataTransfer.setData('text/plain', String(dragFromIdx)); } catch (_) {}
        }
      });
      card.addEventListener('dragend', () => {
        card.classList.remove('dragging');
        queue.querySelectorAll('.kk-pkt-item').forEach((c) => c.classList.remove('drag-over'));
        dragFromIdx = -1;
      });
      card.addEventListener('dragover', (e) => {
        if (dragFromIdx === -1) return;
        e.preventDefault();
        card.classList.add('drag-over');
      });
      card.addEventListener('dragleave', () => card.classList.remove('drag-over'));
      card.addEventListener('drop', (e) => {
        if (dragFromIdx === -1) return;
        e.preventDefault();
        card.classList.remove('drag-over');
        const toIdx = Number(card.getAttribute('data-drag-idx'));
        if (dragFromIdx !== toIdx && toIdx >= 0 && toIdx < state.items.length) {
          const moved = state.items.splice(dragFromIdx, 1)[0];
          state.items.splice(toIdx, 0, moved);
          renderAll();
        }
        dragFromIdx = -1;
      });
    });
  }

  async function imageBytesToEmbeddable(item, outDoc) {
    const mime = (item.file && item.file.type) || '';
    if (/png/i.test(mime) || /\.png$/i.test(item.name)) return await outDoc.embedPng(item.bytes);
    if (/jpe?g/i.test(mime) || /\.jpe?g$/i.test(item.name)) return await outDoc.embedJpg(item.bytes);
    const blob = new Blob([item.bytes], { type: mime || 'image/webp' });
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise((resolve, reject) => {
        const im = new Image(); im.onload = () => resolve(im); im.onerror = reject; im.src = url;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || 1200;
      canvas.height = img.naturalHeight || 1600;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      const bin = atob(canvas.toDataURL('image/jpeg', 0.92).split(',')[1]);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      return await outDoc.embedJpg(arr);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function assemblePacketPdf() {
    if (state.building || !state.items.length) return;
    if (!global.PDFLib || !global.PDFLib.PDFDocument) {
      setStatus('Loading local PDF engine (pdf-lib)...', 10);
      await ensurePdfLib();
    }
    if (!global.PDFLib || !global.PDFLib.PDFDocument) {
      setStatus('PDF engine (PDFLib) could not load. Connect once so your browser caches it offline.');
      return;
    }

    state.building = true;
    const buildBtn = document.getElementById('kkPktBuildBtn');
    if (buildBtn) buildBtn.disabled = true;

    try {
      const { PDFDocument, StandardFonts, rgb, PDFName, degrees } = global.PDFLib;
      const pal = PALETTES[state.palette] || PALETTES.indigo;
      const plan = computePagePlan();
      const outDoc = await PDFDocument.create();
      const fontBold = await outDoc.embedFont(StandardFonts.HelveticaBold);
      const fontReg = await outDoc.embedFont(StandardFonts.Helvetica);

      const tocPageRefs = []; // { page, entries: [{ rect, targetPageIndex }] }
      const bookmarkEntries = [];

      setStatus('Drawing vector cover & table of contents...', 12);

      // 1. Vector Cover Page
      if (state.cover) {
        const page = outDoc.addPage([A4_W, A4_H]);
        bookmarkEntries.push({ title: 'Cover Page', pageIndex: 0 });
        page.drawRectangle({ x: 0, y: 0, width: 22, height: A4_H, color: rgb(...pal.rgb) });
        page.drawRectangle({ x: 22, y: A4_H - 180, width: A4_W - 22, height: 180, color: rgb(...pal.softRgb) });

        const badgeTxt = toWinAnsiSafe(state.badge || 'DOCUMENT PACKET').toUpperCase();
        const badgeW = fontBold.widthOfTextAtSize(badgeTxt, 10) + 24;
        page.drawRectangle({ x: 64, y: A4_H - 108, width: badgeW, height: 24, color: rgb(...pal.rgb) });
        page.drawText(badgeTxt, { x: 76, y: A4_H - 100, size: 10, font: fontBold, color: rgb(1, 1, 1) });

        const titleLines = wrapLines(state.title || 'Unified Document Packet', fontBold, 32, A4_W - 128);
        let ty = A4_H - 250;
        titleLines.forEach((ln) => {
          page.drawText(ln, { x: 64, y: ty, size: 32, font: fontBold, color: rgb(...pal.darkRgb) });
          ty -= 40;
        });

        page.drawRectangle({ x: 64, y: ty + 14, width: 84, height: 4, color: rgb(...pal.rgb) });
        ty -= 18;

        const subLines = wrapLines(state.subtitle || '', fontReg, 14, A4_W - 128);
        subLines.forEach((ln) => {
          page.drawText(ln, { x: 64, y: ty, size: 14, font: fontReg, color: rgb(0.32, 0.38, 0.48) });
          ty -= 22;
        });

        const cardY = 130;
        page.drawRectangle({
          x: 64, y: cardY, width: A4_W - 128, height: 124,
          color: rgb(0.975, 0.982, 0.992),
          borderColor: rgb(0.86, 0.89, 0.94),
          borderWidth: 1
        });
        const metaRows = [
          ['ORGANIZATION / REF', toWinAnsiSafe(state.org || 'Prepared via Kaakitham Studio')],
          ['DATE PREPARED', toWinAnsiSafe(state.date || '')],
          ['PACKET CONTENTS', `${state.items.length} Section${state.items.length === 1 ? '' : 's'}  |  ${plan.totalPages} Total Pages`]
        ];
        let my = cardY + 92;
        metaRows.forEach(([k, v]) => {
          page.drawText(k, { x: 84, y: my, size: 8.5, font: fontBold, color: rgb(...pal.rgb) });
          page.drawText(v, { x: 220, y: my, size: 10.5, font: fontReg, color: rgb(0.12, 0.16, 0.24) });
          my -= 30;
        });

        page.drawText('Assembled 100% locally in Kaakitham Packet Studio v2.0', {
          x: 64, y: 54, size: 9, font: fontReg, color: rgb(0.55, 0.6, 0.68)
        });
      }

      // 2. Auto Table of Contents (record row rectangles to attach clickable /Link annotations after pages exist)
      if (state.toc && plan.sections.length > 0) {
        const perPage = 16;
        bookmarkEntries.push({ title: 'Table of Contents', pageIndex: outDoc.getPageCount() });
        for (let pIdx = 0; pIdx < plan.tocPages; pIdx++) {
          const page = outDoc.addPage([A4_W, A4_H]);
          const linkRows = [];
          page.drawRectangle({ x: 0, y: A4_H - 10, width: A4_W, height: 10, color: rgb(...pal.rgb) });
          page.drawText(pIdx === 0 ? 'Table of Contents' : 'Table of Contents (Continued)', {
            x: 56, y: A4_H - 76, size: 22, font: fontBold, color: rgb(...pal.darkRgb)
          });
          page.drawRectangle({ x: 56, y: A4_H - 88, width: 64, height: 3, color: rgb(...pal.rgb) });
          page.drawText('Tip: Click any section row below to jump directly to that page.', {
            x: 56, y: A4_H - 106, size: 9, font: fontReg, color: rgb(0.52, 0.57, 0.65)
          });

          const slice = plan.sections.slice(pIdx * perPage, (pIdx + 1) * perPage);
          let y = A4_H - 140;
          slice.forEach((sec) => {
            const numStr = String(sec.index).padStart(2, '0');
            const titleStr = toWinAnsiSafe(sec.item.title || sec.item.name).slice(0, 62);
            const pgStr = String(sec.startPage);

            page.drawRectangle({ x: 56, y: y - 4, width: 26, height: 20, color: rgb(...pal.softRgb) });
            page.drawText(numStr, { x: 63, y: y + 2, size: 10, font: fontBold, color: rgb(...pal.rgb) });
            page.drawText(titleStr, { x: 94, y: y + 2, size: 11.5, font: fontBold, color: rgb(0.12, 0.16, 0.24) });
            const pgW = fontBold.widthOfTextAtSize(pgStr, 11.5);
            page.drawText(pgStr, { x: A4_W - 56 - pgW, y: y + 2, size: 11.5, font: fontBold, color: rgb(...pal.rgb) });
            page.drawRectangle({ x: 56, y: y - 12, width: A4_W - 112, height: 0.7, color: rgb(0.88, 0.9, 0.94) });

            linkRows.push({
              rect: [56, y - 10, A4_W - 56, y + 18],
              targetPageIndex: (sec.dividerPage ? sec.dividerPage : sec.startPage) - 1
            });
            y -= 40;
          });
          tocPageRefs.push({ page, entries: linkRows });
        }
      }

      // 3. Append Each Document (+ Optional Section Divider + Page-Range Slicing)
      for (let i = 0; i < plan.sections.length; i++) {
        const sec = plan.sections[i];
        const item = sec.item;
        const pct = 20 + Math.round(((i + 0.5) / plan.sections.length) * 60);
        setStatus(`Merging section ${sec.index}/${plan.sections.length}: ${item.title}...`, pct);

        const sectionBookmarkIndex = outDoc.getPageCount();
        bookmarkEntries.push({
          title: `${String(sec.index).padStart(2, '0')}. ${item.title || item.name}`,
          pageIndex: sectionBookmarkIndex
        });

        if (state.dividers) {
          const divPage = outDoc.addPage([A4_W, A4_H]);
          divPage.drawRectangle({ x: 0, y: 0, width: A4_W, height: A4_H, color: rgb(...pal.softRgb) });
          divPage.drawRectangle({ x: 0, y: 0, width: 16, height: A4_H, color: rgb(...pal.rgb) });
          divPage.drawText(`SECTION ${String(sec.index).padStart(2, '0')}`, {
            x: 72, y: A4_H / 2 + 64, size: 12, font: fontBold, color: rgb(...pal.rgb)
          });
          const divLines = wrapLines(item.title || item.name, fontBold, 28, A4_W - 144);
          let dy = A4_H / 2 + 24;
          divLines.forEach((ln) => {
            divPage.drawText(ln, { x: 72, y: dy, size: 28, font: fontBold, color: rgb(...pal.darkRgb) });
            dy -= 36;
          });
          divPage.drawRectangle({ x: 72, y: dy + 10, width: 72, height: 4, color: rgb(...pal.rgb) });
          divPage.drawText(`${sec.selectedCount} page${sec.selectedCount === 1 ? '' : 's'}  |  Starts on Page ${sec.startPage}`, {
            x: 72, y: dy - 18, size: 11, font: fontReg, color: rgb(0.38, 0.44, 0.54)
          });
        }

        if (item.kind === 'pdf') {
          const srcDoc = await PDFDocument.load(item.bytes, { ignoreEncryption: true });
          const allSrcPages = srcDoc.getPages();
          const chosenIndices = sec.selectedIndices.filter((k) => k >= 0 && k < allSrcPages.length);
          const safeIndices = chosenIndices.length ? chosenIndices : srcDoc.getPageIndices();

          if (state.normalizeA4) {
            const chosenPages = safeIndices.map((k) => allSrcPages[k]);
            const embeddedPages = await outDoc.embedPages(chosenPages);
            const marginX = 24;
            const marginTop = state.pageNumbers ? 36 : 24;
            const marginBot = state.pageNumbers ? 36 : 24;
            const availW = A4_W - marginX * 2;
            const availH = A4_H - marginTop - marginBot;
            embeddedPages.forEach((ep) => {
              const target = outDoc.addPage([A4_W, A4_H]);
              const scale = Math.min(availW / ep.width, availH / ep.height);
              const drawW = ep.width * scale;
              const drawH = ep.height * scale;
              target.drawPage(ep, {
                x: (A4_W - drawW) / 2,
                y: marginBot + (availH - drawH) / 2,
                width: drawW,
                height: drawH
              });
            });
          } else {
            const copied = await outDoc.copyPages(srcDoc, safeIndices);
            copied.forEach((cp) => outDoc.addPage(cp));
          }
        } else {
          const img = await imageBytesToEmbeddable(item, outDoc);
          const target = outDoc.addPage([A4_W, A4_H]);
          const availW = A4_W - 64;
          const availH = A4_H - 88;
          const scale = Math.min(availW / img.width, availH / img.height);
          const drawW = img.width * scale;
          const drawH = img.height * scale;
          target.drawImage(img, { x: (A4_W - drawW) / 2, y: (A4_H - drawH) / 2, width: drawW, height: drawH });
        }
      }

      const allPages = outDoc.getPages();
      const total = allPages.length;

      // 4. Attach Clickable TOC Jump Links
      let linkedCount = 0;
      if (tocPageRefs.length) {
        tocPageRefs.forEach(({ page, entries }) => {
          entries.forEach((e) => {
            const targetPg = allPages[e.targetPageIndex];
            if (targetPg && addTocLinkAnnotation(outDoc, page, e.rect, targetPg)) linkedCount++;
          });
        });
      }

      // 5. Attach Native PDF Bookmarks (/Outlines)
      let bookmarksAttached = false;
      if (state.bookmarks && bookmarkEntries.length) {
        bookmarksAttached = attachNativeBookmarks(outDoc, bookmarkEntries);
      }

      // 6. Stamp Diagonal Watermark (skips cover page)
      if (state.watermarkOn && state.watermarkText.trim()) {
        setStatus('Stamping diagonal watermark...', 84);
        const wmStr = toWinAnsiSafe(state.watermarkText.trim()).toUpperCase().slice(0, 36);
        const wmFontSize = 44;
        const wmWidth = fontBold.widthOfTextAtSize(wmStr, wmFontSize);
        allPages.forEach((pg, idx) => {
          if (state.cover && idx === 0) return;
          const { width, height } = pg.getSize();
          const diagOpts = {
            x: Math.max(40, width * 0.5 - wmWidth * 0.36),
            y: Math.max(80, height * 0.5 - wmWidth * 0.24),
            size: wmFontSize,
            font: fontBold,
            color: rgb(0.45, 0.48, 0.55),
            opacity: 0.14
          };
          if (typeof degrees === 'function') diagOpts.rotate = degrees(38);
          pg.drawText(wmStr, diagOpts);
        });
      }

      // 7. Stamp Running Header & Page X of Y Footer
      if (state.pageNumbers) {
        setStatus('Stamping running headers & page numbers...', 88);
        const headerText = toWinAnsiSafe(state.title || 'Kaakitham Packet').slice(0, 58);
        allPages.forEach((pg, idx) => {
          if (state.cover && idx === 0) return;
          const { width, height } = pg.getSize();
          const numTxt = `Page ${idx + 1} of ${total}`;
          const numW = fontReg.widthOfTextAtSize(numTxt, 9);
          pg.drawText(headerText, { x: 36, y: height - 22, size: 8.5, font: fontReg, color: rgb(0.52, 0.57, 0.65) });
          pg.drawText(numTxt, { x: width - 36 - numW, y: 18, size: 9, font: fontReg, color: rgb(0.45, 0.5, 0.58) });
        });
      }

      // 8. Privacy Metadata Scrubbing
      if (state.scrubMeta) {
        setStatus('Scrubbing hidden XMP metadata streams...', 92);
        outDoc.setTitle(''); outDoc.setAuthor(''); outDoc.setSubject('');
        outDoc.setKeywords([]); outDoc.setCreator(''); outDoc.setProducer('');
        try { if (outDoc.catalog && PDFName) outDoc.catalog.delete(PDFName.of('Metadata')); } catch (_) {}
      } else {
        outDoc.setTitle(toWinAnsiSafe(state.title || 'Kaakitham Packet'));
        outDoc.setProducer('Kaakitham Packet Studio v2.0');
      }

      let pdfBytes = await outDoc.save({ updateMetadata: !state.scrubMeta });
      let compressNote = '';

      // 9. Optional Built-in Target-KB Compression
      if (state.targetKb > 0 && pdfBytes.byteLength > state.targetKb * 1024) {
        const beforeSz = formatBytes(pdfBytes.byteLength);
        setStatus(`Compressing packet toward ${state.targetKb} KB...`, 96);
        const cRes = await compressPdfBytesToTargetKb(pdfBytes, state.targetKb);
        if (cRes.compressed) {
          pdfBytes = cRes.bytes;
          compressNote = ` · Compressed ${beforeSz} → ${formatBytes(pdfBytes.byteLength)}`;
        } else if (cRes.note === 'engine-unavailable') {
          compressNote = ' · Use "Compress More" button for KB targeting';
        }
      }

      const safeName = (toWinAnsiSafe(state.title || 'Kaakitham_Packet')
        .replace(/[^a-zA-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'Kaakitham_Packet') + '.pdf';

      const builtFile = new File([pdfBytes], safeName, { type: 'application/pdf' });
      state.lastBuiltFile = builtFile;

      if (state.lastBuiltUrl) URL.revokeObjectURL(state.lastBuiltUrl);
      const url = URL.createObjectURL(builtFile);
      state.lastBuiltUrl = url;
      const a = document.createElement('a');
      a.href = url; a.download = safeName;
      document.body.appendChild(a); a.click(); a.remove();

      const handoffWrap = document.getElementById('kkPktHandoffWrap');
      if (handoffWrap) handoffWrap.style.display = 'inline-flex';

      const metaBadges = [
        `${total} pages`,
        formatBytes(pdfBytes.byteLength),
        linkedCount ? `${linkedCount} TOC links` : '',
        bookmarksAttached ? 'Bookmarks ON' : ''
      ].filter(Boolean).join(' · ');

      setStatus(`Done! Assembled "${safeName}" (${metaBadges})${compressNote}`, 100);
      setTimeout(() => {
        const prog = document.getElementById('kkPktProg');
        if (prog) prog.classList.remove('show');
      }, 1600);
    } catch (err) {
      console.error('[PacketStudio] Build failed:', err);
      setStatus('Assembly error: ' + (err && err.message ? err.message : 'Unable to process one of the files.'));
    } finally {
      state.building = false;
      if (buildBtn) buildBtn.disabled = state.items.length === 0;
    }
  }

  function openModal(initialFiles) {
    const backdrop = ensureModal();
    state.isOpen = true;
    backdrop.classList.add('open');
    if (initialFiles && initialFiles.length) addFiles(initialFiles);
    else renderAll();
  }

  function closeModal() {
    const backdrop = document.getElementById('kk-packet-backdrop');
    if (backdrop) backdrop.classList.remove('open');
    state.isOpen = false;
  }

  global.KaakithamPacketStudio = {
    version: '2.0.0',
    open: openModal,
    close: closeModal,
    addFiles,
    parsePageRange
  };
})(window);