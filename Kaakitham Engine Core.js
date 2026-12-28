/*!
 * Kaakitham Engine Core v1.0.0 — Shared Offline Runtime Bus for v1.8.0+ Modules
 * Centralizes PDF/Canvas helpers, lazy module loading, security sanitization,
 * metadata scrubbing, Target-KB compression, tool registry, and handoff routing.
 * 100% client-side — 0 B uploaded.
 */
(function (global) {
  'use strict';

  if (global.KaakithamCore && global.KaakithamCore.__LOADED__) return;

  const PDFLIB_CDNS = [
    'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js',
    'https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js'
  ];

  const PDFJS_CDNS = [
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
    'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js'
  ];

  const loadedScripts = new Map();
  const toolRegistry = new Map();
  let pdfLibPromise = null;
  let pdfJsPromise = null;

  function lazyLoadScript(src) {
    if (!src) return Promise.reject(new Error('Missing script src'));
    if (loadedScripts.has(src)) return loadedScripts.get(src);
    const p = new Promise((resolve, reject) => {
      const existing = Array.from(document.scripts || []).find((s) => {
        const attr = s.getAttribute('src') || '';
        return attr === src || s.src === src;
      });
      if (existing && existing.dataset && existing.dataset.kkLoaded === '1') {
        resolve(true);
        return;
      }
      const el = document.createElement('script');
      el.src = src;
      el.async = true;
      el.onload = () => {
        el.dataset.kkLoaded = '1';
        resolve(true);
      };
      el.onerror = () => {
        loadedScripts.delete(src);
        reject(new Error('Failed to load ' + src));
      };
      document.head.appendChild(el);
    });
    loadedScripts.set(src, p);
    return p;
  }

  function ensurePdfLib() {
    if (global.PDFLib && global.PDFLib.PDFDocument) return Promise.resolve(global.PDFLib);
    if (pdfLibPromise) return pdfLibPromise;
    pdfLibPromise = (async () => {
      for (const url of PDFLIB_CDNS) {
        try {
          await lazyLoadScript(url);
          if (global.PDFLib && global.PDFLib.PDFDocument) return global.PDFLib;
        } catch (_) {}
      }
      pdfLibPromise = null;
      return null;
    })();
    return pdfLibPromise;
  }

  function ensurePdfJs() {
    if (global.pdfjsLib && global.pdfjsLib.getDocument) return Promise.resolve(global.pdfjsLib);
    if (pdfJsPromise) return pdfJsPromise;
    pdfJsPromise = (async () => {
      for (const url of PDFJS_CDNS) {
        try {
          await lazyLoadScript(url);
          if (global.pdfjsLib && global.pdfjsLib.getDocument) return global.pdfjsLib;
        } catch (_) {}
      }
      pdfJsPromise = null;
      return null;
    })();
    return pdfJsPromise;
  }

  function formatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / (1024 * 1024)).toFixed(2) + ' MB';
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

  function downloadFile(bytesOrBlob, filename, mime) {
    const blob = bytesOrBlob instanceof Blob
      ? bytesOrBlob
      : new Blob([bytesOrBlob], { type: mime || 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename || 'kaakitham-output.pdf';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return blob;
  }

  function toUint8(input) {
    if (input instanceof Uint8Array) return input;
    if (input instanceof ArrayBuffer) return new Uint8Array(input);
    if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
    return new Uint8Array(0);
  }

  /**
   * Deeply scrub /Info metadata fields and catalog /Metadata XMP XML stream.
   */
  async function scrubMetadata(inputBytes) {
    const lib = await ensurePdfLib();
    if (!lib || !lib.PDFDocument) throw new Error('pdf-lib engine unavailable');
    const { PDFDocument, PDFName } = lib;
    const doc = await PDFDocument.load(toUint8(inputBytes), { ignoreEncryption: true });
    let removed = 0;

    const getters = [
      ['Title', doc.getTitle()],
      ['Author', doc.getAuthor()],
      ['Subject', doc.getSubject()],
      ['Keywords', doc.getKeywords()],
      ['Creator', doc.getCreator()],
      ['Producer', doc.getProducer()]
    ];
    getters.forEach(([, val]) => {
      if (val && String(val).trim().length) removed++;
    });

    doc.setTitle('');
    doc.setAuthor('');
    doc.setSubject('');
    doc.setKeywords([]);
    doc.setCreator('');
    doc.setProducer('');

    try {
      if (doc.catalog && PDFName) {
        const hasXmp = doc.catalog.has ? doc.catalog.has(PDFName.of('Metadata')) : !!doc.catalog.get(PDFName.of('Metadata'));
        if (hasXmp) {
          doc.catalog.delete(PDFName.of('Metadata'));
          removed++;
        }
      }
    } catch (_) {}

    const bytes = await doc.save({ updateMetadata: false });
    return { bytes, removedCount: removed };
  }

  /**
   * Security sanitize: remove /OpenAction, /AA (additional actions), /Names/JavaScript,
   * page /AA actions, and active /JavaScript or /Launch or /URI link actions.
   */
  async function sanitizePdf(inputBytes, opts) {
    const options = Object.assign({ stripLinks: false, scrubMeta: true }, opts || {});
    const lib = await ensurePdfLib();
    if (!lib || !lib.PDFDocument) throw new Error('pdf-lib engine unavailable');
    const { PDFDocument, PDFName } = lib;
    const doc = await PDFDocument.load(toUint8(inputBytes), { ignoreEncryption: true });

    const report = {
      openAction: false,
      catalogAA: false,
      javascriptNames: false,
      pageActions: 0,
      linkAnnotsRemoved: 0,
      xmpRemoved: false
    };

    const safeDel = (dict, key) => {
      if (!dict || !PDFName) return false;
      const n = PDFName.of(key);
      const exists = typeof dict.has === 'function' ? dict.has(n) : !!dict.get(n);
      if (exists && typeof dict.delete === 'function') {
        dict.delete(n);
        return true;
      }
      return false;
    };

    try {
      if (safeDel(doc.catalog, 'OpenAction')) report.openAction = true;
      if (safeDel(doc.catalog, 'AA')) report.catalogAA = true;
      if (options.scrubMeta && safeDel(doc.catalog, 'Metadata')) report.xmpRemoved = true;

      // Remove /Names -> /JavaScript & /EmbeddedFiles (optional keep safe)
      const namesDict = typeof doc.catalog.lookup === 'function' ? doc.catalog.lookup(PDFName.of('Names')) : null;
      if (namesDict && safeDel(namesDict, 'JavaScript')) {
        report.javascriptNames = true;
      }
    } catch (_) {}

    const pages = doc.getPages();
    for (let i = 0; i < pages.length; i++) {
      const pg = pages[i];
      if (!pg || !pg.node) continue;
      if (safeDel(pg.node, 'AA')) report.pageActions++;

      if (options.stripLinks && typeof pg.node.lookup === 'function') {
        try {
          const annots = pg.node.lookup(PDFName.of('Annots'));
          if (annots && typeof annots.size === 'function' && typeof annots.get === 'function') {
            const total = annots.size();
            let removedHere = 0;
            for (let k = total - 1; k >= 0; k--) {
              const ref = annots.get(k);
              const annot = doc.context.lookup(ref);
              if (!annot || typeof annot.get !== 'function') continue;
              const subtype = annot.get(PDFName.of('Subtype'));
              const subStr = subtype ? subtype.toString() : '';
              if (subStr === '/Link') {
                annots.remove(k);
                removedHere++;
              }
            }
            report.linkAnnotsRemoved += removedHere;
          }
        } catch (_) {}
      }
    }

    if (options.scrubMeta) {
      doc.setTitle('');
      doc.setAuthor('');
      doc.setSubject('');
      doc.setKeywords([]);
      doc.setCreator('');
      doc.setProducer('');
    }

    const bytes = await doc.save({ updateMetadata: !options.scrubMeta });
    const removedCount =
      (report.openAction ? 1 : 0) +
      (report.catalogAA ? 1 : 0) +
      (report.javascriptNames ? 1 : 0) +
      (report.xmpRemoved ? 1 : 0) +
      report.pageActions +
      report.linkAnnotsRemoved;

    return { bytes, removedCount, report };
  }

  /**
   * Stamp a diagonal text watermark across all (or non-cover) pages of a PDF.
   */
  async function stampWatermark(inputBytes, text, opts) {
    const label = toWinAnsiSafe(text || 'CONFIDENTIAL').toUpperCase().slice(0, 42);
    if (!label) return { bytes: toUint8(inputBytes), stamped: 0 };
    const options = Object.assign({ skipFirst: false, opacity: 0.15, fontSize: 42, angle: 38 }, opts || {});
    const lib = await ensurePdfLib();
    if (!lib || !lib.PDFDocument) throw new Error('pdf-lib engine unavailable');
    const { PDFDocument, StandardFonts, rgb, degrees } = lib;

    const doc = await PDFDocument.load(toUint8(inputBytes), { ignoreEncryption: true });
    const font = await doc.embedFont(StandardFonts.HelveticaBold);
    const wText = font.widthOfTextAtSize(label, options.fontSize);
    const pages = doc.getPages();
    let stamped = 0;

    pages.forEach((pg, idx) => {
      if (options.skipFirst && idx === 0) return;
      const { width, height } = pg.getSize();
      const drawOpts = {
        x: Math.max(32, width * 0.5 - wText * 0.36),
        y: Math.max(60, height * 0.5 - wText * 0.24),
        size: options.fontSize,
        font,
        color: rgb(0.45, 0.48, 0.55),
        opacity: options.opacity
      };
      if (typeof degrees === 'function') drawOpts.rotate = degrees(options.angle);
      pg.drawText(label, drawOpts);
      stamped++;
    });

    const bytes = await doc.save({ updateMetadata: false });
    return { bytes, stamped };
  }

  /**
   * Shared Target-KB PDF compressor via pdf.js canvas rendering + binary-search JPEG quality.
   */
  async function compressToTargetKb(inputBytes, targetKb) {
    const bytes = toUint8(inputBytes);
    const targetBytes = Math.max(20, Number(targetKb) || 0) * 1024;
    if (!bytes.byteLength || bytes.byteLength <= targetBytes) {
      return { bytes, compressed: false, note: 'already-under' };
    }
    const pdfjs = await ensurePdfJs();
    const lib = await ensurePdfLib();
    if (!pdfjs || !lib || !lib.PDFDocument) {
      return { bytes, compressed: false, note: 'engine-unavailable' };
    }

    const { PDFDocument } = lib;
    const src = await pdfjs.getDocument({ data: bytes.slice() }).promise;
    const numPages = src.numPages;
    const scales = [1.35, 1.05, 0.82];
    let bestBytes = bytes;

    for (const baseScale of scales) {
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
        const outDoc = await PDFDocument.create();
        for (const entry of canvases) {
          const bin = atob(entry.canvas.toDataURL('image/jpeg', q).split(',')[1]);
          const arr = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
          const jpg = await outDoc.embedJpg(arr);
          const pg = outDoc.addPage([entry.w, entry.h]);
          pg.drawImage(jpg, { x: 0, y: 0, width: entry.w, height: entry.h });
        }
        const candidate = await outDoc.save({ updateMetadata: false });
        if (candidate.byteLength < bestBytes.byteLength) bestBytes = candidate;
        if (candidate.byteLength <= targetBytes) {
          lo = q;
          if (candidate.byteLength >= targetBytes * 0.78) {
            return { bytes: candidate, compressed: true, note: 'target-met' };
          }
        } else {
          hi = q;
        }
      }
      if (bestBytes.byteLength <= targetBytes) {
        return { bytes: bestBytes, compressed: true, note: 'target-met' };
      }
    }
    return { bytes: bestBytes, compressed: bestBytes.byteLength < bytes.byteLength, note: 'best-effort' };
  }

  /**
   * Placeholder hook for future optional WASM native AES-256 PDF encryption (e.g. qpdf-wasm).
   */
  async function encryptNative(inputBytes, password) {
    if (global.KaakithamPdfSecurity && typeof global.KaakithamPdfSecurity.encryptBytes === 'function') {
      return await global.KaakithamPdfSecurity.encryptBytes(inputBytes, password);
    }
    return { bytes: toUint8(inputBytes), encrypted: false, note: 'native-wasm-not-bundled' };
  }

  function registerTool(id, spec) {
    if (!id || !spec) return;
    toolRegistry.set(String(id), Object.assign({ id: String(id) }, spec));
  }

  function getTool(id) {
    return toolRegistry.get(String(id)) || null;
  }

  function listTools() {
    return Array.from(toolRegistry.values());
  }

  function injectFileToInput(inputId, file) {
    const inp = document.getElementById(inputId);
    if (!inp || !file) return false;
    try {
      const dt = new DataTransfer();
      dt.items.add(file);
      inp.files = dt.files;
      inp.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    } catch (_) {
      return false;
    }
  }

  function handoff(file, targetId) {
    const id = String(targetId || '').toLowerCase();
    if (id === 'compress') {
      if (typeof global.openStudioTool === 'function') global.openStudioTool('compress');
      setTimeout(() => injectFileToInput('compressFilesInput', file), 100);
      return true;
    }
    if (id === 'combine') {
      if (typeof global.openStudioTool === 'function') global.openStudioTool('combine');
      setTimeout(() => injectFileToInput('combineFilesInput', file), 100);
      return true;
    }
    if (id === 'zip') {
      if (typeof global.openStudioTool === 'function') global.openStudioTool('zip');
      setTimeout(() => injectFileToInput('zipCreateFilesInput', file), 100);
      return true;
    }
    if (id === 'lock' || id === 'scrub') {
      const tab = id === 'lock' ? 'lock' : 'metadata';
      if (global.KaakithamPdfSecurity && typeof global.KaakithamPdfSecurity.openWithFile === 'function') {
        global.KaakithamPdfSecurity.openWithFile(file, tab);
        return true;
      }
    }
    if (id === 'packet' && global.KaakithamPacketStudio && typeof global.KaakithamPacketStudio.open === 'function') {
      global.KaakithamPacketStudio.open(file ? [file] : undefined);
      return true;
    }
    const tool = getTool(id);
    if (tool && typeof tool.open === 'function') {
      tool.open(file ? [file] : undefined);
      return true;
    }
    return false;
  }

  // Register core built-in pipeline steps so Kaakitham Pipelines can invoke them directly
  registerTool('core-scrub', {
    label: 'Scrub Hidden Metadata (XMP)',
    group: 'Privacy',
    runStep: async (bytes) => {
      const res = await scrubMetadata(bytes);
      return res.bytes;
    }
  });
  registerTool('core-sanitize', {
    label: 'Sanitize PDF (Strip JS & Actions)',
    group: 'Security',
    runStep: async (bytes, cfg) => {
      const res = await sanitizePdf(bytes, cfg);
      return res.bytes;
    }
  });
  registerTool('core-watermark', {
    label: 'Diagonal Watermark Stamp',
    group: 'Branding',
    runStep: async (bytes, cfg) => {
      const res = await stampWatermark(bytes, (cfg && cfg.text) || 'CONFIDENTIAL', cfg);
      return res.bytes;
    }
  });
  registerTool('core-compress', {
    label: 'Compress to Target-KB',
    group: 'Optimize',
    runStep: async (bytes, cfg) => {
      const res = await compressToTargetKb(bytes, (cfg && cfg.targetKb) || 500);
      return res.bytes;
    }
  });

  global.KaakithamCore = {
    __LOADED__: true,
    version: '1.0.0',
    lazyLoadScript,
    ensurePdfLib,
    ensurePdfJs,
    formatBytes,
    toWinAnsiSafe,
    downloadFile,
    scrubMetadata,
    sanitizePdf,
    stampWatermark,
    compressToTargetKb,
    encryptNative,
    registerTool,
    getTool,
    listTools,
    handoff
  };
})(window);