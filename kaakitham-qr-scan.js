/* Kaakitham QR Scanner & Smart Document QR Studio:
   Scan any QR code by live camera or image file to directly open Word (.docx), PowerPoint (.pptx),
   PDF, ZIP archives, or Smart-Scan links inside Kaakitham — plus generate & download GPay-style
   QR Posters or insert QR codes directly into active pages/slides.
   Load before </body>:
   <script src="kaakitham-qr-scan.js"></script> */
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const JSQR_CDN = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js';
  const QRCODE_LOCAL = './vendor-qrcode.min.js';
  const QRCODE_CDN = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js';
  const FILE_EXT_RE = /\.(docx?|pdf|pptx?|zip|png|jpe?g|webp|txt|md|json|ktdoc)(?:$|[?#])/i;
  const DOWNLOAD_PATH_RE = /\/download\/[A-Za-z0-9_~%-]+$/i;
  const IS_DOWNLOAD_SEGMENT_RE = /\/download\//i;
  const DEFAULT_SHARE_RELAY = (typeof window.KAAKITHAM_SHARE_ORIGIN === 'string' && window.KAAKITHAM_SHARE_ORIGIN)
    ? window.KAAKITHAM_SHARE_ORIGIN.replace(/\/+$/, '')
    : 'https://kaakitham.onrender.com';
  const shareUploadCache = new Map();
  let qrRenderSeq = 0;
  let qrRenderTimer = null;
  let activeQrUploadCtrl = null;
  let lastRemoteFileError = '';

  let modal = null;
  let stream = null;
  let facingMode = 'environment';
  let scanTimer = null;
  let scanningBusy = false;
  let lastScannedValue = '';
  let qrGenSourceMode = 'create'; // 'browse' | 'create'
  let qrSelectedFile = null;
  let qrSelectedFileText = '';
  let jsqrPromise = null;
  let qrcodePromise = null;
  let detector = null;
  let detectorChecked = false;

  function notify(msg) {
    if (typeof showToast === 'function') showToast(msg);
  }

  function esc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str || '').replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function safeHttpUrl(raw) {
    const s = String(raw || '').trim();
    if (!s) return null;
    try {
      const u = new URL(s);
      if (u.protocol === 'http:' || u.protocol === 'https:') return u;
    } catch (_) {}
    return null;
  }

  function sanitizeFragmentHtml(raw) {
    const doc = new DOMParser().parseFromString(String(raw || ''), 'text/html');
    const root = doc && doc.body;
    if (!root) return '';
    root.querySelectorAll('script,iframe,object,embed,link,meta,style,base,form').forEach(n => n.remove());
    root.querySelectorAll('*').forEach(el => {
      Array.from(el.attributes).forEach(attr => {
        const name = attr.name.toLowerCase();
        const val = String(attr.value || '').replace(/[\u0000-\u0020]+/g, '');
        if (/^on/i.test(name) || name === 'srcdoc' || /^(?:javascript|vbscript|data:text\/html):?/i.test(val)) {
          el.removeAttribute(attr.name);
        }
      });
    });
    return root.innerHTML;
  }

  function encodePayloadBase64Url(obj) {
    const json = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function decodePayloadBase64Url(b64u) {
    const pad = b64u.replace(/-/g, '+').replace(/_/g, '/');
    const padded = pad + '==='.slice((pad.length + 3) % 4);
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  /* =================== STYLES =================== */
  const style = document.createElement('style');
  style.textContent = [
    '.kt-qr-card{width:min(560px,96vw);max-height:92vh;overflow-y:auto;display:flex;flex-direction:column;gap:12px;}',
    '.kt-qr-tabs{display:grid;grid-template-columns:1fr 1fr;gap:6px;background:var(--bg-subtle);padding:4px;border-radius:var(--radius-md);border:1px solid var(--border);}',
    '.kt-qr-tab{border:0;background:transparent;color:var(--text-secondary);font:700 0.8rem inherit;padding:8px 10px;border-radius:var(--radius-sm);cursor:pointer;}',
    '.kt-qr-tab.active{background:var(--brand);color:#fff;}',
    '.kt-qr-stage{position:relative;width:100%;min-height:240px;max-height:42vh;background:#0f172a;border-radius:var(--radius-md);overflow:hidden;display:flex;align-items:center;justify-content:center;border:1px solid var(--border);}',
    '.kt-qr-video{width:100%;max-height:42vh;object-fit:cover;display:block;}',
    '.kt-qr-reticle{position:absolute;width:188px;height:188px;border:2.5px solid #38bdf8;border-radius:16px;box-shadow:0 0 0 9999px rgba(15,23,42,0.38);pointer-events:none;}',
    '.kt-qr-result{display:none;flex-direction:column;gap:8px;padding:10px 12px;background:var(--bg-subtle);border:1px solid var(--border-strong);border-radius:var(--radius-md);}',
    '.kt-qr-result.open{display:flex;}',
    '.kt-qr-form{display:grid;gap:9px;}',
    '.kt-qr-row2{display:grid;grid-template-columns:1fr 1fr;gap:8px;}',
    '.kt-qr-field{display:flex;flex-direction:column;gap:4px;font-size:0.75rem;font-weight:600;color:var(--text-secondary);}',
    '.kt-qr-source-box{display:flex;flex-direction:column;gap:7px;padding:9px 11px;border:1px solid var(--border);border-radius:var(--radius-md);background:var(--bg-subtle);}',
    '.kt-qr-subtabs{display:grid;grid-template-columns:1fr 1fr;gap:5px;background:var(--bg-panel,#fff);padding:3px;border-radius:var(--radius-sm);border:1px solid var(--border);}',
    '.kt-qr-subtab{border:0;background:transparent;color:var(--text-secondary);font:700 0.74rem inherit;padding:6px 8px;border-radius:6px;cursor:pointer;}',
    '.kt-qr-subtab.active{background:var(--brand);color:#fff;}',
    '.kt-qr-poster{background:#ffffff;color:#0f172a;border:1px solid #cbd5e1;border-radius:14px;overflow:hidden;text-align:center;max-width:300px;margin:2px auto 0;box-shadow:var(--shadow-sm);}',
    '.kt-qr-poster-hdr{background:#1b244d;color:#fff;padding:8px 12px;font:800 0.72rem/1.2 inherit;letter-spacing:0.08em;display:flex;justify-content:space-between;}',
    '.kt-qr-poster-body{padding:12px;}',
    '.kt-qr-canvas-box{display:inline-flex;padding:8px;border:2px solid #e2e8f0;border-radius:12px;background:#fff;}',
    '@media(max-width:520px){.kt-qr-row2{grid-template-columns:1fr;}}'
  ].join('');
  document.head.appendChild(style);

  /* =================== LIBRARIES (LAZY) =================== */
  function loadScriptOnce(url, globalName) {
    if (window[globalName]) return Promise.resolve(window[globalName]);
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = url;
      s.onload = () => (window[globalName] ? resolve(window[globalName]) : reject(new Error(`${globalName} unavailable`)));
      s.onerror = () => reject(new Error(`Failed to load ${globalName}`));
      document.head.appendChild(s);
    });
  }

  function ensureJsQr() {
    if (window.jsQR) return Promise.resolve(window.jsQR);
    if (!jsqrPromise) jsqrPromise = loadScriptOnce(JSQR_CDN, 'jsQR').catch(err => { jsqrPromise = null; throw err; });
    return jsqrPromise;
  }

  function ensureQrCodeLib() {
    if (typeof window.qrcode === 'function') return Promise.resolve(window.qrcode);
    if (!qrcodePromise) {
      qrcodePromise = loadScriptOnce(QRCODE_LOCAL, 'qrcode')
        .catch(() => loadScriptOnce(QRCODE_CDN, 'qrcode'))
        .catch(err => { qrcodePromise = null; throw err; });
    }
    return qrcodePromise;
  }

  function drawQrToCanvas(qrcodeFn, canvas, text, size) {
    const px = size || 200;
    const payload = String(text || '');
    let qr = null;
    try {
      qr = qrcodeFn(0, 'M');
      qr.addData(payload);
      qr.make();
    } catch (_) {
      qr = qrcodeFn(0, 'L');
      qr.addData(payload);
      qr.make();
    }
    const count = qr.getModuleCount();
    const quiet = 2;
    const total = count + quiet * 2;
    const scale = Math.max(1, Math.floor(px / total));
    const drawSize = total * scale;
    canvas.width = drawSize;
    canvas.height = drawSize;
    canvas.style.width = px + 'px';
    canvas.style.height = px + 'px';
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, drawSize, drawSize);
    ctx.fillStyle = '#0f172a';
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qr.isDark(r, c)) {
          ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
        }
      }
    }
    return true;
  }

  async function getDetector() {
    if (detectorChecked) return detector;
    detectorChecked = true;
    if ('BarcodeDetector' in window) {
      try {
        const supported = typeof window.BarcodeDetector.getSupportedFormats === 'function'
          ? await window.BarcodeDetector.getSupportedFormats()
          : ['qr_code'];
        if (supported.includes('qr_code')) {
          detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        }
      } catch (_) { detector = null; }
    }
    return detector;
  }

  async function decodeQrFromSource(source, width, height) {
    const det = await getDetector();
    if (det) {
      try {
        const codes = await det.detect(source);
        if (codes && codes.length && codes[0].rawValue) return codes[0].rawValue;
      } catch (_) {}
    }
    const jsQR = await ensureJsQr();
    const w = Math.max(64, Math.min(960, Math.round(width || 640)));
    const h = Math.max(64, Math.min(960, Math.round(height || 480)));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(source, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    const decoded = jsQR(imgData.data, w, h, { inversionAttempts: 'attemptBoth' });
    return decoded && decoded.data ? decoded.data : null;
  }

  /* =================== DOCUMENT OPENING / DISPATCH =================== */
  function openStructuredDocument(docData) {
    if (!docData || !Array.isArray(docData.pages) || !docData.pages.length) return false;
    const mode = docData.docMode === 'ppt' ? 'ppt' : (docData.docMode === 'pdf' ? 'pdf' : 'word');
    if (typeof flushAutosave === 'function') flushAutosave();
    if (typeof pages !== 'undefined') {
      pages = docData.pages.slice(0, 60).map(p => ({
        html: sanitizeFragmentHtml(p && p.html ? p.html : '<p></p>') || '<p></p>',
        isSlide: mode === 'ppt' ? true : !!(p && p.isSlide),
        importedPptx: !!(p && p.importedPptx),
        slideBg: (p && typeof p.slideBg === 'string') ? p.slideBg : undefined,
        slideSize: (p && p.slideSize && p.slideSize.width && p.slideSize.height) ? p.slideSize : undefined,
        notes: (p && typeof p.notes === 'string') ? p.notes : undefined,
        theme: (p && p.theme) || 'clean',
        drawing: null,
        boxes: [],
        pageSetup: !p?.isSlide ? (p?.pageSetup || { size: 'A4', orientation: 'portrait' }) : undefined
      }));
    }
    if (typeof docMode !== 'undefined') docMode = mode;
    if (typeof activePageIndex !== 'undefined') activePageIndex = 0;
    if (typeof currentDocId !== 'undefined' && typeof generateId === 'function') currentDocId = generateId();
    if ($('docTitle')) $('docTitle').value = String(docData.title || `Kaakitham_${mode.toUpperCase()}`).slice(0, 90);
    if (typeof setViewMode === 'function') setViewMode('editor');
    if (typeof setEditRibbon === 'function') setEditRibbon(true);
    if (typeof renderPages === 'function') renderPages();
    if (typeof autoFitOnNarrowViewport === 'function') autoFitOnNarrowViewport();
    if (typeof resetHistory === 'function') resetHistory();
    if (typeof scheduleAutosave === 'function') scheduleAutosave();
    notify(`Opened ${mode.toUpperCase()}: ${docData.title || 'QR Document'}`);
    return true;
  }

  function filenameFromContentDisposition(headerVal) {
    if (!headerVal) return '';
    const mStar = String(headerVal).match(/filename\*\s*=\s*(?:UTF-8''|utf-8'')?([^;\r\n]+)/i);
    if (mStar && mStar[1]) {
      try { return decodeURIComponent(mStar[1].trim().replace(/^["']|["']$/g, '')); } catch (_) {}
    }
    const mPlain = String(headerVal).match(/filename\s*=\s*"([^"]+)"|filename\s*=\s*([^;\r\n]+)/i);
    if (mPlain) return (mPlain[1] || mPlain[2] || '').trim().replace(/^["']|["']$/g, '');
    return '';
  }

  async function uploadExactFileForQr(blobOrFile, fileName, cacheKey) {
    if (activeQrUploadCtrl) {
      try { activeQrUploadCtrl.abort(); } catch (_) {}
      activeQrUploadCtrl = null;
    }
    if (cacheKey && shareUploadCache.has(cacheKey)) {
      return shareUploadCache.get(cacheKey);
    }
    if (!blobOrFile || blobOrFile.size > 20 * 1024 * 1024) {
      throw new Error('File exceeds 20 MB QR relay limit.');
    }
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    activeQrUploadCtrl = ctrl;
    let timedOut = false;
    const timer = ctrl ? setTimeout(() => { timedOut = true; ctrl.abort(); }, 45000) : null;
    try {
      const endpoint = `${DEFAULT_SHARE_RELAY}/api/qr-share?fileName=${encodeURIComponent(fileName)}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': blobOrFile.type || 'application/octet-stream' },
        body: blobOrFile,
        signal: ctrl ? ctrl.signal : undefined
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data || !data.downloadUrl) {
        throw new Error(data.error || `Relay returned HTTP ${res.status}`);
      }
      if (cacheKey) shareUploadCache.set(cacheKey, data);
      return data;
    } catch (err) {
      if (timedOut) throw new Error('Relay upload timed out after 45s.');
      throw err;
    } finally {
      if (timer) clearTimeout(timer);
      if (activeQrUploadCtrl === ctrl) activeQrUploadCtrl = null;
    }
  }

  async function openRemoteFileUrl(urlObj) {
    lastRemoteFileError = '';
    if (!urlObj) return false;
    const isDownloadRelay = IS_DOWNLOAD_SEGMENT_RE.test(urlObj.pathname || '');
    if (typeof handleSingleOpen !== 'function') {
      lastRemoteFileError = 'File opener is not ready yet.';
      notify(lastRemoteFileError);
      return false;
    }
    notify(`Fetching ${urlObj.pathname.split('/').pop() || 'document'}...`);
    let res;
    try {
      res = await fetch(urlObj.href);
    } catch (_) {
      if (isDownloadRelay) {
        lastRemoteFileError = 'Could not reach the temporary download server. Check your connection and try again.';
        if ($('ktQrStatus')) $('ktQrStatus').textContent = lastRemoteFileError;
        notify(lastRemoteFileError);
        return false;
      }
      if (typeof window.openKaakithamWebBrowser === 'function') {
        window.openKaakithamWebBrowser(urlObj.href);
        notify('Opened file link in Online Browser (remote host blocked direct CORS read)');
        return true;
      }
      window.open(urlObj.href, '_blank', 'noopener');
      return true;
    }

    if (!res.ok) {
      if (res.status === 404 || res.status === 410 || isDownloadRelay) {
        lastRemoteFileError = `This temporary QR download link has expired or is no longer available (HTTP ${res.status}).`;
      } else {
        lastRemoteFileError = `Unable to open file: server returned HTTP ${res.status}.`;
      }
      if ($('ktQrStatus')) $('ktQrStatus').textContent = lastRemoteFileError;
      notify(lastRemoteFileError);
      return false;
    }

    try {
      const cdName = filenameFromContentDisposition(res.headers.get('content-disposition'));
      const blob = await res.blob();
      const urlName = decodeURIComponent((urlObj.pathname.split('/').pop() || '').trim());
      const rawName = (cdName && FILE_EXT_RE.test(cdName)) ? cdName : urlName;
      const mime = String(blob.type || '').toLowerCase();

      // Never treat an HTML web page (e.g., viewer link or app index) as a PDF file
      if (mime.includes('text/html') || mime.includes('application/xhtml')) {
        if (typeof window.openKaakithamWebBrowser === 'function') {
          window.openKaakithamWebBrowser(urlObj.href);
          notify('Opened link in Online Browser (URL returned a web page, not a direct file).');
          return true;
        }
        window.open(urlObj.href, '_blank', 'noopener');
        return true;
      }

      // Exact Kaakitham editor snapshot (.ktdoc / .ktdoc.json / application/json)
      if (/\.ktdoc(?:\.json)?$/i.test(rawName) || mime.includes('application/json')) {
        try {
          const parsed = JSON.parse(await blob.text());
          if (openStructuredDocument(parsed)) return true;
        } catch (_) {}
      }

      const head = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
      const headAscii = String.fromCharCode(...head).toLowerCase();
      if (/^\s*(<!doctype|<html|<head|<body)/.test(headAscii)) {
        if (typeof window.openKaakithamWebBrowser === 'function') {
          window.openKaakithamWebBrowser(urlObj.href);
          notify('Opened link in Online Browser (URL returned HTML, not a direct file).');
          return true;
        }
        window.open(urlObj.href, '_blank', 'noopener');
        return true;
      }

      const isPdfMagic = headAscii.startsWith('%pdf');
      const isZipMagic = head.length >= 2 && head[0] === 0x50 && head[1] === 0x4b;
      const extFromMime = mime.includes('pdf') || isPdfMagic ? 'pdf'
        : mime.includes('wordprocessingml') ? 'docx'
          : mime.includes('presentationml') ? 'pptx'
            : (mime.includes('zip') || isZipMagic) ? 'zip' : '';
      if (!extFromMime && !(rawName && FILE_EXT_RE.test(rawName))) {
        if (typeof window.openKaakithamWebBrowser === 'function') {
          window.openKaakithamWebBrowser(urlObj.href);
          notify('Opened link in Online Browser (unsupported direct file type).');
          return true;
        }
        window.open(urlObj.href, '_blank', 'noopener');
        return true;
      }
      const name = rawName && FILE_EXT_RE.test(rawName) ? rawName : (`Kaakitham_QR.${extFromMime}`);
      const file = new File([blob], name, { type: blob.type || 'application/octet-stream' });
      await handleSingleOpen(file);
      return true;
    } catch (err) {
      lastRemoteFileError = `Unable to open downloaded file: ${err && err.message ? err.message : 'Unsupported or corrupted file.'}`;
      if ($('ktQrStatus')) $('ktQrStatus').textContent = lastRemoteFileError;
      notify(lastRemoteFileError);
      return false;
    }
  }

  function createStarterDocFromQr(mode, title, bodyText) {
    const validMode = mode === 'ppt' ? 'ppt' : (mode === 'pdf' ? 'pdf' : 'word');
    if (typeof createNewDocument === 'function') {
      createNewDocument(validMode);
    }
    const cleanTitle = String(title || `Scanned_${validMode.toUpperCase()}`).trim().slice(0, 90);
    if ($('docTitle')) $('docTitle').value = cleanTitle;
    if (Array.isArray(pages) && pages[0]) {
      const safeBody = bodyText
        ? bodyText.split(/\n+/).map(l => `<p>${esc(l)}</p>`).join('')
        : (validMode === 'ppt' ? '<p>Opened via Kaakitham QR Scan.</p>' : '<p>Opened via Kaakitham QR Scan. Start editing here.</p>');
      pages[0].html = `<h1>${esc(cleanTitle)}</h1>${safeBody}`;
      if (typeof renderPages === 'function') renderPages();
      if (typeof resetHistory === 'function') resetHistory();
      if (typeof scheduleAutosave === 'function') scheduleAutosave();
    }
    notify(`Opened ${validMode.toUpperCase()}: ${cleanTitle}`);
    return true;
  }

  async function dispatchQrPayload(rawText) {
    lastRemoteFileError = '';
    const trimmed = String(rawText || '').trim();
    if (!trimmed) return false;

    // 1. Direct prefixed Kaakitham doc JSON
    if (trimmed.startsWith('KAAKITHAM_DOC:')) {
      try {
        const docObj = decodePayloadBase64Url(trimmed.slice('KAAKITHAM_DOC:'.length));
        if (openStructuredDocument(docObj)) return true;
      } catch (_) {}
    }
    if (trimmed.startsWith('KAAKITHAM_ID:')) {
      const id = trimmed.slice('KAAKITHAM_ID:'.length).trim();
      if (id && typeof loadSavedDoc === 'function') {
        const lib = typeof getLibrary === 'function' ? getLibrary() : [];
        if (lib.some(d => d.id === id)) {
          await loadSavedDoc(id);
          return true;
        }
      }
    }

    // 2. HTTP(S) URL or web+kaakitham link
    if (/^web\+kaakitham:/i.test(trimmed)) {
      const act = trimmed.replace(/^web\+kaakitham:\/*/i, '').toLowerCase();
      if (act === 'word' || act === 'pdf' || act === 'ppt') {
        return createStarterDocFromQr(act, `New ${act.toUpperCase()}`, '');
      }
      if ((act === 'compress' || act === 'combine' || act === 'zip') && typeof openStudioTool === 'function') {
        openStudioTool(act);
        return true;
      }
    }

    const urlObj = safeHttpUrl(trimmed);
    if (urlObj) {
      const p = urlObj.searchParams;
      // Direct embedded serialized doc (?kt=...)
      if (p.get('kt')) {
        try {
          const docObj = decodePayloadBase64Url(p.get('kt'));
          if (openStructuredDocument(docObj)) return true;
        } catch (_) {}
      }
      // Saved doc ID (?docId=...)
      if (p.get('docId') && typeof loadSavedDoc === 'function') {
        const lib = typeof getLibrary === 'function' ? getLibrary() : [];
        if (lib.some(d => d.id === p.get('docId'))) {
          await loadSavedDoc(p.get('docId'));
          return true;
        }
      }
      // Linked downloadable document file (?file=... or direct .docx/.pdf/.pptx/.zip or /download/<id> URL)
      const isSelfAppUrl = (u) => u && u.origin === location.origin && !FILE_EXT_RE.test(u.pathname) && !DOWNLOAD_PATH_RE.test(u.pathname) && /^\/?(kaakitham\/)?(index\.html|scan\.html)?$/i.test(u.pathname);
      const isRemoteFileOrDownload = (u) => !!(u && (FILE_EXT_RE.test(u.pathname) || DOWNLOAD_PATH_RE.test(u.pathname) || IS_DOWNLOAD_SEGMENT_RE.test(u.pathname)));
      const linkedFile = p.get('file') ? safeHttpUrl(p.get('file')) : null;
      if (linkedFile && !isSelfAppUrl(linkedFile)) return await openRemoteFileUrl(linkedFile);
      if (FILE_EXT_RE.test(urlObj.pathname) || DOWNLOAD_PATH_RE.test(urlObj.pathname)) return await openRemoteFileUrl(urlObj);

      // Kaakitham / Smart-Scan parameter route (?action= / ?t= / ?w= / ?m= / ?open= / ?url=)
      const modeRaw = (p.get('action') || p.get('t') || p.get('type') || '').toLowerCase();
      const normalizedMode = modeRaw === 'pptx' ? 'ppt' : (modeRaw === 'docx' ? 'word' : modeRaw);
      const openParam = p.get('open') ? safeHttpUrl(p.get('open')) : null;
      if (openParam && isRemoteFileOrDownload(openParam)) {
        return await openRemoteFileUrl(openParam);
      }
      const urlParam = p.get('url') ? safeHttpUrl(p.get('url')) : null;
      if (urlParam && isRemoteFileOrDownload(urlParam)) {
        return await openRemoteFileUrl(urlParam);
      }
      if (normalizedMode === 'compress' || normalizedMode === 'combine' || normalizedMode === 'zip') {
        if (typeof openStudioTool === 'function') {
          openStudioTool(normalizedMode);
          return true;
        }
      }
      if (normalizedMode === 'word' || normalizedMode === 'pdf' || normalizedMode === 'ppt' || p.has('w')) {
        const wordTitle = p.get('w') || 'QR Document';
        const wordMsg = p.get('m') || '';
        return createStarterDocFromQr(normalizedMode || 'word', wordTitle, wordMsg);
      }

      // Generic web link -> open in Online Browser or new tab
      if (openParam && openParam.origin !== location.origin) {
        if (typeof window.openKaakithamWebBrowser === 'function') {
          window.openKaakithamWebBrowser(openParam.href);
          return true;
        }
        window.open(openParam.href, '_blank', 'noopener');
        return true;
      }
      return false;
    }

    return false;
  }

  /* =================== CAMERA SCANNER LOOP =================== */
  function stopCamera() {
    if (scanTimer) {
      clearInterval(scanTimer);
      scanTimer = null;
    }
    if (stream) {
      stream.getTracks().forEach(t => { try { t.stop(); } catch (_) {} });
      stream = null;
    }
    const v = $('ktQrVideo');
    if (v) v.srcObject = null;
  }

  async function startCamera() {
    const v = $('ktQrVideo');
    const st = $('ktQrStatus');
    if (!v) return;
    stopCamera();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (st) st.textContent = 'Camera stream unavailable here. Use "Scan QR Image" below.';
      return;
    }
    if (st) st.textContent = 'Starting camera... Point at any Kaakitham or document QR code.';
    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });
      if (!modal || !modal.classList.contains('open')) {
        nextStream.getTracks().forEach(t => { try { t.stop(); } catch (_) {} });
        return;
      }
      stream = nextStream;
      v.srcObject = stream;
      await v.play().catch(() => {});
      if (st) st.textContent = 'Scanning live... Hold QR steady inside the frame.';
      scanTimer = setInterval(async () => {
        if (scanningBusy || !stream || !modal || !modal.classList.contains('open') || !v.videoWidth || !v.videoHeight) return;
        scanningBusy = true;
        try {
          const val = await decodeQrFromSource(v, v.videoWidth, v.videoHeight);
          if (!stream || !modal || !modal.classList.contains('open')) return;
          if (val) {
            await handleDecodedText(val);
          }
        } catch (_) {}
        finally { scanningBusy = false; }
      }, 280);
    } catch (_) {
      if (st) st.textContent = 'Camera access blocked. Choose a QR screenshot image below.';
    }
  }

  async function handleDecodedText(raw) {
    lastScannedValue = String(raw || '').trim();
    if (!lastScannedValue) return;
    stopCamera();

    const handled = await dispatchQrPayload(lastScannedValue);
    if (handled) {
      closeQrModal();
      return;
    }

    if (lastRemoteFileError) {
      const box = $('ktQrResultBox');
      const st = $('ktQrStatus');
      if (box) box.classList.remove('open');
      if (st) st.textContent = lastRemoteFileError;
      return;
    }

    // Not an auto-launch Kaakitham doc: let user pick Word / PPT / PDF / Link directly!
    const box = $('ktQrResultBox');
    const valEl = $('ktQrResultText');
    const linkBtn = $('ktQrOpenUrlBtn');
    const st = $('ktQrStatus');
    if (st) st.textContent = 'QR decoded! Choose how to open it:';
    if (valEl) valEl.textContent = lastScannedValue;
    if (linkBtn) {
      const u = safeHttpUrl(lastScannedValue);
      linkBtn.hidden = !u;
      linkBtn.onclick = async () => {
        if (!u) return;
        const sp = u.searchParams;
        const fileParam = sp.get('file') ? safeHttpUrl(sp.get('file')) : null;
        const openParam = sp.get('open') ? safeHttpUrl(sp.get('open')) : null;
        const urlParam = sp.get('url') ? safeHttpUrl(sp.get('url')) : null;
        const isDownloadOrFile =
          IS_DOWNLOAD_SEGMENT_RE.test(u.pathname) ||
          FILE_EXT_RE.test(u.pathname) ||
          Boolean(fileParam) ||
          Boolean(openParam && (IS_DOWNLOAD_SEGMENT_RE.test(openParam.pathname) || FILE_EXT_RE.test(openParam.pathname))) ||
          Boolean(urlParam && (IS_DOWNLOAD_SEGMENT_RE.test(urlParam.pathname) || FILE_EXT_RE.test(urlParam.pathname)));
        if (isDownloadOrFile) {
          const ok = await dispatchQrPayload(u.href);
          if (ok) closeQrModal();
          return;
        }
        closeQrModal();
        if (typeof window.openKaakithamWebBrowser === 'function') window.openKaakithamWebBrowser(u.href);
        else window.open(u.href, '_blank', 'noopener');
      };
    }
    if (box) box.classList.add('open');
  }

  /* =================== QR GENERATOR & POSTER =================== */
  function formatQrBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1048576).toFixed(2) + ' MB';
  }

  function detectFileTypeFromName(name) {
    const lower = String(name || '').toLowerCase();
    if (/\.pptx?$/.test(lower)) return 'ppt';
    if (/\.pdf$/.test(lower)) return 'pdf';
    if (/\.zip$/.test(lower)) return 'zip';
    return 'word';
  }

  function setQrGenSourceMode(mode) {
    qrGenSourceMode = mode === 'browse' ? 'browse' : 'create';
    const isBrowse = qrGenSourceMode === 'browse';
    if ($('ktQrSrcBrowse')) $('ktQrSrcBrowse').classList.toggle('active', isBrowse);
    if ($('ktQrSrcCreate')) $('ktQrSrcCreate').classList.toggle('active', !isBrowse);
    if ($('ktQrSrcBrowsePane')) $('ktQrSrcBrowsePane').style.display = isBrowse ? 'flex' : 'none';
    if ($('ktQrSrcCreatePane')) $('ktQrSrcCreatePane').style.display = isBrowse ? 'none' : 'flex';
    const embedRow = $('ktQrEmbedRow');
    if (embedRow) embedRow.style.display = isBrowse ? 'none' : 'flex';
    const createOpenBtn = $('ktQrCreateOpenBtn');
    if (createOpenBtn) createOpenBtn.hidden = isBrowse;
    const openFileBtn = $('ktQrOpenBrowsedBtn');
    if (openFileBtn) openFileBtn.hidden = !(isBrowse && qrSelectedFile);
    renderGeneratedQr();
  }

  function serializeFullActiveDocument(titleVal, fallbackMode) {
    return {
      title: titleVal,
      docMode: typeof docMode !== 'undefined' ? docMode : fallbackMode,
      pages: (Array.isArray(pages) ? pages : []).slice(0, 60).map(p => ({
        html: String(p.html || '<p></p>'),
        isSlide: !!p.isSlide,
        importedPptx: !!p.importedPptx,
        slideBg: p.slideBg || undefined,
        slideSize: p.slideSize || undefined,
        notes: p.notes || undefined,
        theme: p.theme || 'clean',
        pageSetup: !p.isSlide ? p.pageSetup : undefined
      }))
    };
  }

  function buildCurrentShareQrData() {
    const typeVal = ($('ktQrGenType') && $('ktQrGenType').value) || 'word';
    const titleVal = (($('ktQrGenTitle') && $('ktQrGenTitle').value) || 'Kaakitham Document').trim();
    const msgVal = (($('ktQrGenMsg') && $('ktQrGenMsg').value) || '').trim();
    const fileUrlRaw = (($('ktQrGenFileUrl') && $('ktQrGenFileUrl').value) || '').trim();
    const useCur = !!($('ktQrGenUseCurrent') && $('ktQrGenUseCurrent').checked);

    const PUBLIC_BASE_URL = 'https://vishnu212007.github.io/kaakitham/index.html';
    const isLocalHost = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])$/i.test(location.hostname || '');
    const baseAppUrl = (location.protocol.startsWith('http') && !isLocalHost)
      ? new URL('./index.html', location.href)
      : new URL(PUBLIC_BASE_URL);

    if (qrGenSourceMode === 'browse' && qrSelectedFile) {
      const validFile = safeHttpUrl(fileUrlRaw);
      const scanUrl = new URL('./scan.html', baseAppUrl);
      scanUrl.searchParams.set('t', typeVal);
      scanUrl.searchParams.set('w', titleVal);
      scanUrl.searchParams.set('m', msgVal || `Open ${titleVal} in Kaakitham`);
      scanUrl.searchParams.set('open', baseAppUrl.href);
      scanUrl.hash = 'kk=1';
      if (validFile) {
        scanUrl.searchParams.set('file', validFile.href);
        return { url: scanUrl.toString(), note: 'QR links directly to your hosted file URL and opens in Kaakitham.' };
      }
      const cacheKey = `file:${qrSelectedFile.name}:${qrSelectedFile.size}:${qrSelectedFile.lastModified}`;
      const cached = shareUploadCache.get(cacheKey);
      if (cached && cached.downloadUrl) {
        scanUrl.searchParams.set('file', cached.downloadUrl);
        return { url: scanUrl.toString(), note: `Exact ${qrSelectedFile.name} linked via Kaakitham Relay (${cached.ttlMinutes || 60} min TTL).` };
      }
      if (qrSelectedFileText) {
        const encoded = encodePayloadBase64Url({
          title: titleVal,
          docMode: typeVal === 'ppt' ? 'ppt' : (typeVal === 'pdf' ? 'pdf' : 'word'),
          pages: [{
            html: `<h1>${esc(titleVal)}</h1>` + qrSelectedFileText.split(/\n+/).slice(0, 60).map(l => `<p>${esc(l)}</p>`).join(''),
            isSlide: typeVal === 'ppt',
            theme: 'clean'
          }]
        });
        if (encoded.length <= 1650) {
          baseAppUrl.searchParams.set('kt', encoded);
          return { url: baseAppUrl.toString(), note: 'Browsed text file embedded directly inside QR (opens offline/online).' };
        }
      }
      return {
        url: scanUrl.toString(),
        pendingUpload: {
          blob: qrSelectedFile,
          fileName: qrSelectedFile.name,
          cacheKey
        },
        note: `Uploading exact file (${qrSelectedFile.name}) to Kaakitham Relay for phone sharing...`
      };
    }

    if (useCur && Array.isArray(pages) && pages.length > 0) {
      const validFile = safeHttpUrl(fileUrlRaw);
      if (!validFile) {
        const fullDoc = serializeFullActiveDocument(titleVal, typeVal);
        const fullJson = JSON.stringify(fullDoc);
        const encoded = encodePayloadBase64Url(fullDoc);
        if (encoded.length <= 1650) {
          baseAppUrl.searchParams.set('kt', encoded);
          return { url: baseAppUrl.toString(), note: 'Exact document embedded directly in QR (opens anywhere offline/online).' };
        }
        const safeTitle = titleVal.replace(/[^\w.-]+/g, '_').slice(0, 50) || 'document';
        const ktdocName = `${safeTitle}.ktdoc.json`;
        const cacheKey = `doc:${ktdocName}:${fullJson.length}:${fullJson.slice(0, 80)}:${fullJson.slice(-80)}`;
        const cached = shareUploadCache.get(cacheKey);
        const scanUrl = new URL('./scan.html', baseAppUrl);
        scanUrl.searchParams.set('t', typeVal);
        scanUrl.searchParams.set('w', titleVal);
        scanUrl.searchParams.set('m', msgVal || `Open ${titleVal} in Kaakitham`);
        scanUrl.searchParams.set('open', baseAppUrl.href);
        scanUrl.hash = 'kk=1';
        if (cached && cached.downloadUrl) {
          scanUrl.searchParams.set('file', cached.downloadUrl);
          return { url: scanUrl.toString(), note: `Exact ${pages.length}-page ${typeVal.toUpperCase()} linked via Kaakitham Relay (${cached.ttlMinutes || 60} min TTL).` };
        }
        return {
          url: scanUrl.toString(),
          pendingUpload: {
            blob: new Blob([fullJson], { type: 'application/json' }),
            fileName: ktdocName,
            cacheKey
          },
          note: `Uploading exact ${pages.length}-page ${typeVal.toUpperCase()} to Kaakitham Relay for phone sharing...`
        };
      }
    }

    const scanUrl = new URL('./scan.html', baseAppUrl);
    scanUrl.searchParams.set('t', typeVal);
    scanUrl.searchParams.set('w', titleVal);
    scanUrl.searchParams.set('m', msgVal || `Open ${titleVal} in Kaakitham`);
    scanUrl.searchParams.set('open', baseAppUrl.href);
    const validFile = safeHttpUrl(fileUrlRaw);
    if (validFile) scanUrl.searchParams.set('file', validFile.href);
    scanUrl.hash = 'kk=1';
    return {
      url: scanUrl.toString(),
      note: validFile ? 'QR links directly to hosted file and opens in Kaakitham.' : 'Smart-Scan QR launches Kaakitham Studio + WhatsApp/SMS poster actions.'
    };
  }

  async function renderGeneratedQr() {
    const mySeq = ++qrRenderSeq;
    const canvas = $('ktQrGenCanvas');
    const urlOut = $('ktQrGenUrlOut');
    const wordOut = $('ktQrPosterWord');
    const typeOut = $('ktQrPosterType');
    if (!canvas) return;
    const typeVal = ($('ktQrGenType') && $('ktQrGenType').value) || 'word';
    const titleVal = (($('ktQrGenTitle') && $('ktQrGenTitle').value) || 'Kaakitham').trim();
    const built = buildCurrentShareQrData();
    if (wordOut) wordOut.textContent = titleVal;
    if (typeOut) typeOut.textContent = `${typeVal.toUpperCase()} QR`;
    if (urlOut) urlOut.textContent = built.pendingUpload ? built.note : `${built.note} (${built.url.length} chars)`;
    try {
      const qrcodeFn = await ensureQrCodeLib();
      drawQrToCanvas(qrcodeFn, canvas, built.url, 200);
      canvas.dataset.qrReady = built.pendingUpload ? '0' : '1';
      canvas.style.opacity = built.pendingUpload ? '0.45' : '1';
      if (built.pendingUpload) {
        try {
          const uploaded = await uploadExactFileForQr(
            built.pendingUpload.blob,
            built.pendingUpload.fileName,
            built.pendingUpload.cacheKey
          );
          if (mySeq !== qrRenderSeq || !modal || !modal.classList.contains('open')) return;
          const nextBuilt = buildCurrentShareQrData();
          drawQrToCanvas(qrcodeFn, canvas, nextBuilt.url, 200);
          canvas.dataset.qrReady = '1';
          canvas.style.opacity = '1';
          if (urlOut) urlOut.textContent = `${nextBuilt.note} (${nextBuilt.url.length} chars)`;
          if ($('ktQrPickedDocInfo') && uploaded && uploaded.downloadUrl) {
            notify(`Exact QR link ready (${uploaded.ttlMinutes || 60} min)`);
          }
        } catch (upErr) {
          if (mySeq !== qrRenderSeq || !modal || !modal.classList.contains('open') || (upErr && upErr.name === 'AbortError')) return;
          canvas.dataset.qrReady = '1';
          canvas.style.opacity = '1';
          const msg = upErr && upErr.message ? upErr.message : 'Relay unreachable';
          if (urlOut) urlOut.textContent = `Could not auto-upload exact file (${msg}) — deploy/wake mcp-server or paste a Hosted File URL.`;
        }
      }
    } catch (err) {
      canvas.dataset.qrReady = '0';
      if (urlOut) urlOut.textContent = err && err.message ? err.message : 'Could not render QR canvas.';
    }
  }

  function wrapCanvasText(ctx, text, maxWidth, maxLines) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return ['Kaakitham'];
    const lines = [];
    let line = words[0];
    for (let i = 1; i < words.length; i++) {
      const test = line + ' ' + words[i];
      if (ctx.measureText(test).width <= maxWidth) {
        line = test;
      } else {
        lines.push(line);
        line = words[i];
        if (lines.length === maxLines - 1) {
          const rest = words.slice(i).join(' ');
          let clipped = rest;
          while (clipped.length > 3 && ctx.measureText(clipped + '…').width > maxWidth) {
            clipped = clipped.slice(0, -1);
          }
          line = clipped === rest ? rest : clipped + '…';
          break;
        }
      }
    }
    lines.push(line);
    return lines;
  }

  function downloadQrPosterPng() {
    const qrCanvas = $('ktQrGenCanvas');
    if (!qrCanvas || qrCanvas.dataset.qrReady !== '1') {
      return notify('QR code is not ready yet — wait a moment and try again');
    }
    const titleVal = (($('ktQrGenTitle') && $('ktQrGenTitle').value) || 'Kaakitham').trim();
    const typeVal = (($('ktQrGenType') && $('ktQrGenType').value) || 'word').toUpperCase();
    const out = document.createElement('canvas');
    out.width = 680;
    out.height = 880;
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.fillStyle = '#1b244d';
    ctx.fillRect(0, 0, out.width, 130);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 36px system-ui, sans-serif';
    ctx.fillText('KAAKITHAM', 36, 78);
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${typeVal} QR`, out.width - 36, 78);
    ctx.textAlign = 'left';
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 4;
    ctx.strokeRect(110, 175, 460, 460);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(qrCanvas, 125, 190, 430, 430);
    ctx.imageSmoothingEnabled = true;
    ctx.fillStyle = '#0f172a';
    ctx.font = '800 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const titleLines = wrapCanvasText(ctx, titleVal, 600, 2);
    titleLines.forEach((ln, idx) => ctx.fillText(ln, out.width / 2, 702 + idx * 42));
    ctx.fillStyle = '#475569';
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillText('Scan with Kaakitham or any camera QR scanner', out.width / 2, titleLines.length > 1 ? 806 : 768);
    const a = document.createElement('a');
    a.download = `kaakitham-qr-${titleVal.toLowerCase().replace(/\W+/g, '-') || 'doc'}.png`;
    a.href = out.toDataURL('image/png');
    a.click();
  }

  function insertQrIntoCurrentPage() {
    const qrCanvas = $('ktQrGenCanvas');
    if (!qrCanvas || qrCanvas.dataset.qrReady !== '1') {
      return notify('QR code is not ready yet — wait a moment and try again');
    }
    if (!Array.isArray(pages) || pages.length === 0) {
      if (typeof createNewDocument === 'function') createNewDocument('word');
    }
    if (typeof viewMode !== 'undefined' && viewMode !== 'editor' && typeof setViewMode === 'function') {
      setViewMode('editor');
    }
    const dataUrl = qrCanvas.toDataURL('image/png');
    if (typeof execCmd === 'function') {
      execCmd('insertHTML', `<img src="${dataUrl}" alt="Document QR Code" style="width:160px;max-width:100%;height:auto;border:1px solid #cbd5e1;border-radius:8px;padding:6px;background:#fff;" />`);
      closeQrModal();
      notify('Inserted QR code into active document');
    }
  }

  /* =================== MODAL SETUP =================== */
  function setQrTab(mode) {
    const isScan = mode === 'scan';
    $('ktQrTabScan').classList.toggle('active', isScan);
    $('ktQrTabGen').classList.toggle('active', !isScan);
    $('ktQrScanPane').style.display = isScan ? 'flex' : 'none';
    $('ktQrGenPane').style.display = isScan ? 'none' : 'flex';
    if (isScan) {
      $('ktQrResultBox').classList.remove('open');
      startCamera();
    } else {
      stopCamera();
      renderGeneratedQr();
    }
  }

  function ensureModal() {
    if (modal) return modal;
    modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.id = 'qrScanModal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Kaakitham QR Scanner and Generator');
    modal.innerHTML = [
      '<div class="modal-card kt-qr-card">',
      '  <div style="display:flex;justify-content:space-between;align-items:center;">',
      '    <strong>Kaakitham Smart QR (Word · PPT · PDF)</strong>',
      '    <button type="button" class="tool-btn" id="ktQrCloseBtn" aria-label="Close">✕</button>',
      '  </div>',
      '  <div class="kt-qr-tabs">',
      '    <button type="button" class="kt-qr-tab active" id="ktQrTabScan">Scan QR to Open</button>',
      '    <button type="button" class="kt-qr-tab" id="ktQrTabGen">Create Doc QR Poster</button>',
      '  </div>',
      '  <div id="ktQrScanPane" style="display:flex;flex-direction:column;gap:10px;">',
      '    <div class="kt-qr-stage">',
      '      <video id="ktQrVideo" class="kt-qr-video" autoplay playsinline muted></video>',
      '      <div class="kt-qr-reticle"></div>',
      '    </div>',
      '    <div id="ktQrStatus" style="font-size:0.76rem;color:var(--text-muted);">Initializing QR scanner...</div>',
      '    <div style="display:flex;gap:8px;flex-wrap:wrap;">',
      '      <button type="button" class="btn btn-sm" id="ktQrFlipBtn">Switch Camera</button>',
      '      <button type="button" class="btn btn-sm" id="ktQrPickImgBtn">Scan QR Image File</button>',
      '      <button type="button" class="btn btn-sm" id="ktQrRetryBtn">Scan Again</button>',
      '    </div>',
      '    <div class="kt-qr-result" id="ktQrResultBox">',
      '      <div style="font-size:0.72rem;font-weight:700;color:var(--text-muted);">Decoded QR Data:</div>',
      '      <div id="ktQrResultText" style="font-size:0.78rem;word-break:break-all;font-family:\'JetBrains Mono\',monospace;"></div>',
      '      <div style="display:flex;gap:6px;flex-wrap:wrap;">',
      '        <button type="button" class="btn btn-sm btn-primary" id="ktQrOpenWordBtn">Open as Word</button>',
      '        <button type="button" class="btn btn-sm" id="ktQrOpenPptBtn">Open as PPT</button>',
      '        <button type="button" class="btn btn-sm" id="ktQrOpenPdfBtn">Open as PDF</button>',
      '        <button type="button" class="btn btn-sm" id="ktQrOpenUrlBtn" hidden>Open Link</button>',
      '      </div>',
      '    </div>',
      '    <input type="file" id="ktQrImageInput" accept="image/*" hidden />',
      '  </div>',
      '  <div id="ktQrGenPane" style="display:none;flex-direction:column;gap:10px;">',
      '    <div class="kt-qr-source-box">',
      '      <div class="kt-qr-subtabs">',
      '        <button type="button" class="kt-qr-subtab" id="ktQrSrcBrowse">Browse File</button>',
      '        <button type="button" class="kt-qr-subtab active" id="ktQrSrcCreate">Create / Current Doc</button>',
      '      </div>',
      '      <div id="ktQrSrcBrowsePane" style="display:none;flex-direction:column;gap:6px;">',
      '        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">',
      '          <button type="button" class="btn btn-sm btn-primary" id="ktQrPickDocBtn">Choose File</button>',
      '          <button type="button" class="btn btn-sm" id="ktQrOpenBrowsedBtn" hidden>Open in Kaakitham</button>',
      '          <span id="ktQrPickedDocInfo" style="font-size:0.74rem;color:var(--text-muted);overflow-wrap:anywhere;">No file selected (.pdf, .docx, .pptx, .zip, .txt, image)</span>',
      '        </div>',
      '        <input type="file" id="ktQrDocFileInput" accept=".pdf,.doc,.docx,.ppt,.pptx,.zip,.txt,.md,image/*" hidden />',
      '      </div>',
      '      <div id="ktQrSrcCreatePane" style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">',
      '        <span id="ktQrCurDocInfo" style="font-size:0.74rem;color:var(--text-secondary);">Create a new QR poster or embed your open document.</span>',
      '        <button type="button" class="btn btn-sm" id="ktQrCreateOpenBtn">Create &amp; Open Doc</button>',
      '      </div>',
      '    </div>',
      '    <div class="kt-qr-form">',
      '      <div class="kt-qr-row2">',
      '        <label class="kt-qr-field">Open Type<select class="input-sm" id="ktQrGenType"><option value="word">Word (.docx)</option><option value="ppt">PowerPoint (.pptx)</option><option value="pdf">PDF Document</option><option value="zip">ZIP Studio</option></select></label>',
      '        <label class="kt-qr-field">Document Title<input class="input-sm" id="ktQrGenTitle" value="My Document" /></label>',
      '      </div>',
      '      <label class="kt-qr-field">Prefilled Content / Message<input class="input-sm" id="ktQrGenMsg" placeholder="Optional note or opening body text..." /></label>',
      '      <label class="kt-qr-field">Hosted File URL (optional direct .docx / .pdf / .pptx link)<input class="input-sm" id="ktQrGenFileUrl" placeholder="https://example.com/report.docx" /></label>',
      '      <label id="ktQrEmbedRow" style="display:flex;align-items:center;gap:7px;font-size:0.76rem;font-weight:600;color:var(--text-secondary);">',
      '        <input type="checkbox" id="ktQrGenUseCurrent" checked /> Embed currently open document into QR (when size allows)',
      '      </label>',
      '    </div>',
      '    <div class="kt-qr-poster">',
      '      <div class="kt-qr-poster-hdr"><span>KAAKITHAM</span><span id="ktQrPosterType">WORD QR</span></div>',
      '      <div class="kt-qr-poster-body">',
      '        <div class="kt-qr-canvas-box"><canvas id="ktQrGenCanvas" width="200" height="200"></canvas></div>',
      '        <div id="ktQrPosterWord" style="margin-top:8px;font-weight:800;font-size:0.95rem;">My Document</div>',
      '        <div style="font-size:0.68rem;color:#64748b;margin-top:2px;">Scan with Kaakitham or camera scanner</div>',
      '      </div>',
      '    </div>',
      '    <div id="ktQrGenUrlOut" style="font-size:0.7rem;color:var(--text-muted);text-align:center;"></div>',
      '    <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">',
      '      <button type="button" class="btn btn-sm" id="ktQrInsertDocBtn">Insert QR on Page</button>',
      '      <button type="button" class="btn btn-sm btn-primary" id="ktQrDownloadPosterBtn">Save QR Poster PNG</button>',
      '    </div>',
      '  </div>',
      '</div>'
    ].join('');

    document.body.appendChild(modal);

    $('ktQrCloseBtn').addEventListener('click', closeQrModal);
    modal.addEventListener('click', e => { if (e.target === modal) closeQrModal(); });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && modal && modal.classList.contains('open')) closeQrModal();
    });
    $('ktQrTabScan').addEventListener('click', () => setQrTab('scan'));
    $('ktQrTabGen').addEventListener('click', () => setQrTab('gen'));

    $('ktQrFlipBtn').addEventListener('click', () => {
      facingMode = facingMode === 'environment' ? 'user' : 'environment';
      startCamera();
    });
    $('ktQrRetryBtn').addEventListener('click', () => {
      $('ktQrResultBox').classList.remove('open');
      startCamera();
    });
    $('ktQrPickImgBtn').addEventListener('click', () => $('ktQrImageInput').click());
    $('ktQrImageInput').addEventListener('change', e => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = async () => {
          try {
            const val = await decodeQrFromSource(img, img.naturalWidth || img.width, img.naturalHeight || img.height);
            if (!val) {
              $('ktQrStatus').textContent = 'No QR code detected in that image.';
              return notify('No QR code found in image');
            }
            await handleDecodedText(val);
          } catch (_) {
            $('ktQrStatus').textContent = 'Could not decode QR image.';
          }
        };
        img.onerror = () => {
          $('ktQrStatus').textContent = 'Could not load selected image.';
          notify('Could not load selected image');
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(f);
    });

    $('ktQrOpenWordBtn').addEventListener('click', () => {
      closeQrModal();
      createStarterDocFromQr('word', 'QR Content', lastScannedValue);
    });
    $('ktQrOpenPptBtn').addEventListener('click', () => {
      closeQrModal();
      createStarterDocFromQr('ppt', 'QR Slide', lastScannedValue);
    });
    $('ktQrOpenPdfBtn').addEventListener('click', () => {
      closeQrModal();
      createStarterDocFromQr('pdf', 'QR PDF', lastScannedValue);
    });

    $('ktQrSrcBrowse').addEventListener('click', () => setQrGenSourceMode('browse'));
    $('ktQrSrcCreate').addEventListener('click', () => setQrGenSourceMode('create'));
    $('ktQrPickDocBtn').addEventListener('click', () => $('ktQrDocFileInput').click());
    $('ktQrDocFileInput').addEventListener('change', async e => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!f) return;
      qrSelectedFile = f;
      qrSelectedFileText = '';
      const detected = detectFileTypeFromName(f.name);
      const baseTitle = f.name.replace(/\.[^.]+$/, '').trim() || 'Document';
      if ($('ktQrGenType')) $('ktQrGenType').value = detected;
      if ($('ktQrGenTitle')) $('ktQrGenTitle').value = baseTitle;
      if ($('ktQrPickedDocInfo')) {
        $('ktQrPickedDocInfo').textContent = `${f.name} (${formatQrBytes(f.size)})`;
      }
      if (/\.(txt|md)$/i.test(f.name) || /^text\//i.test(f.type || '')) {
        try { qrSelectedFileText = (await f.text()).slice(0, 1200); } catch (_) {}
      }
      setQrGenSourceMode('browse');
    });
    $('ktQrOpenBrowsedBtn').addEventListener('click', async () => {
      if (!qrSelectedFile) return;
      const f = qrSelectedFile;
      closeQrModal();
      if (typeof handleSingleOpen === 'function') await handleSingleOpen(f);
    });
    $('ktQrCreateOpenBtn').addEventListener('click', () => {
      const typeVal = ($('ktQrGenType') && $('ktQrGenType').value) || 'word';
      const titleVal = (($('ktQrGenTitle') && $('ktQrGenTitle').value) || 'New Document').trim();
      const msgVal = (($('ktQrGenMsg') && $('ktQrGenMsg').value) || '').trim();
      closeQrModal();
      createStarterDocFromQr(typeVal === 'zip' ? 'word' : typeVal, titleVal, msgVal);
    });

    const scheduleRenderGeneratedQr = (delayMs = 280) => {
      clearTimeout(qrRenderTimer);
      qrRenderTimer = setTimeout(() => {
        qrRenderTimer = null;
        renderGeneratedQr();
      }, delayMs);
    };

    ['ktQrGenType', 'ktQrGenTitle', 'ktQrGenMsg', 'ktQrGenFileUrl', 'ktQrGenUseCurrent'].forEach(id => {
      const el = $(id);
      if (!el) return;
      const isTextInput = el.tagName === 'INPUT' && el.type !== 'checkbox';
      el.addEventListener(
        isTextInput ? 'input' : 'change',
        isTextInput ? () => scheduleRenderGeneratedQr(300) : renderGeneratedQr
      );
    });
    $('ktQrInsertDocBtn').addEventListener('click', insertQrIntoCurrentPage);
    $('ktQrDownloadPosterBtn').addEventListener('click', downloadQrPosterPng);

    return modal;
  }

  function closeQrModal() {
    clearTimeout(qrRenderTimer);
    qrRenderTimer = null;
    if (activeQrUploadCtrl) {
      try { activeQrUploadCtrl.abort(); } catch (_) {}
      activeQrUploadCtrl = null;
    }
    stopCamera();
    if (modal) modal.classList.remove('open');
  }

  function openQrModal(initialTab = 'scan') {
    ensureModal();
    const hasOpen = Array.isArray(pages) && pages.length > 0;
    if ($('ktQrCurDocInfo')) {
      $('ktQrCurDocInfo').textContent = hasOpen
        ? `Using active doc (${pages.length} page${pages.length === 1 ? '' : 's'}). Edit fields or create a new doc.`
        : 'No document open yet. Fill fields below or click Create & Open Doc.';
    }
    if (initialTab === 'gen' && hasOpen) {
      $('ktQrGenType').value = typeof docMode !== 'undefined' && (docMode === 'ppt' || docMode === 'pdf') ? docMode : 'word';
      if ($('docTitle') && $('docTitle').value.trim()) $('ktQrGenTitle').value = $('docTitle').value.trim();
    }
    modal.classList.add('open');
    setQrTab(initialTab === 'gen' ? 'gen' : 'scan');
  }

  if (typeof window.buildPaletteCommands === 'function') {
    const prevPalette = window.buildPaletteCommands;
    window.buildPaletteCommands = function () {
      prevPalette.apply(this, arguments);
      [
        { label: 'QR Scanner (Scan to Open Word / PPT / PDF)', run: () => openQrModal('scan') },
        { label: 'Create Smart QR Poster for Document', run: () => openQrModal('gen') }
      ].forEach(cmd => {
        if (!paletteItems.some(i => i && i.label === cmd.label)) paletteItems.push({ kbd: '', ...cmd });
      });
    };
  }

  window.openKaakithamQrModal = openQrModal;
  window.openKaakithamQrPayload = dispatchQrPayload;
  window.createKaakithamStarterFromQr = createStarterDocFromQr;

  // Handle QR deep-link launch params after all importer/editor scripts finish initializing
  document.addEventListener('DOMContentLoaded', () => {
    try {
      const p = new URLSearchParams(window.location.search);
      const qrTab = (p.get('qr') || '').toLowerCase();
      if (qrTab === 'scan' || qrTab === 'gen') {
        openQrModal(qrTab);
        return;
      }
      if (p.has('kt') || p.has('docId') || p.has('file') || p.has('open') || p.has('url') || p.has('action') || p.has('type') || p.has('t') || p.has('w') || p.has('m')) {
        dispatchQrPayload(window.location.href);
      }
    } catch (_) {}
  });
})();
