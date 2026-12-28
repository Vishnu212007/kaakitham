/*!
 * Kaakitham PDF Security, Metadata Stripper & Certificate Signing (kaakitham-pdf-security.js)
 *   1. Visual Digital Certificate Signature Stamp:
 *      - Computes a real SHA-256 cryptographic fingerprint of the PDF via Web Crypto API.
 *      - Combines an optional drawn ink signature with a formal certificate block
 *        (Signer Name, Organization, Reason, Location, Timestamp, SHA-256 Digest).
 *      - Live page preview with 6-position snap or click-to-place + vector pdf-lib export.
 *   2. Metadata Inspector & 1-Click Privacy Stripper:
 *      - Inspects hidden Author, Creator, Producer, Title, Subject, Keywords & Dates.
 *      - Edit fields or wipe all hidden metadata traces in 1 click.
 *   3. Real AES-256-GCM Password-Locked PDF Vault:
 *      - Encrypts the PDF with PBKDF2 (200,000 iterations, SHA-256) + AES-256-GCM using
 *        the browser's native Web Crypto API into a standalone offline locked HTML viewer.
 *   100% client-side, offline-first, zero file uploads.
 */
(function (global) {
  'use strict';

  if (global.__kaakithamPdfSecurityLoaded) return;
  global.__kaakithamPdfSecurityLoaded = true;

  const state = {
    tab: 'sign', // 'sign' | 'metadata' | 'protect'
    pdfBytes: null,
    pdfDoc: null,
    fileName: '',
    numPages: 0,
    page: 1,
    sha256: '',
    busy: false,
    status: '',

    // Certificate Signature state
    sig: {
      name: '',
      org: '',
      reason: 'I approve this document',
      location: '',
      position: 'bottom-right', // top-left | top-right | bottom-left | bottom-center | bottom-right | custom
      customX: 0.58,
      customY: 0.82,
      inkDataUrl: '',
      borderColor: '#1e3a8a',
      allPages: false
    },

    // Metadata state
    meta: {
      title: '',
      author: '',
      subject: '',
      keywords: '',
      creator: '',
      producer: '',
      creationDate: '',
      modDate: '',
      hasXmp: false,
      scrubbed: false
    },

    // Password Vault state
    protect: {
      password: '',
      confirm: '',
      hint: '',
      allowDownload: true
    }
  };

  let modalEl = null;

  // =========================================================================
  // 1. STYLES
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('kk-pdfsec-styles')) return;
    const style = document.createElement('style');
    style.id = 'kk-pdfsec-styles';
    style.textContent = `
      #kk-pdfsec-modal {
        position: fixed; inset: 0; z-index: 999998;
        background: rgba(15, 23, 42, 0.78); backdrop-filter: blur(6px);
        display: none; align-items: center; justify-content: center;
        padding: 14px; font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
      }
      #kk-pdfsec-modal.open { display: flex; }
      .kk-sc-dialog {
        width: min(1240px, 97vw); max-height: 94vh;
        background: #ffffff; border-radius: 18px; overflow: hidden;
        box-shadow: 0 28px 84px rgba(2, 6, 23, 0.5);
        display: flex; flex-direction: column; color: #0f172a;
      }
      .kk-sc-head {
        display: flex; align-items: center; justify-content: space-between;
        padding: 13px 20px; background: linear-gradient(135deg, #0f172a, #1e293b);
        color: #f8fafc; gap: 10px; flex-wrap: wrap;
      }
      .kk-sc-title { font-size: 16px; font-weight: 800; display: flex; align-items: center; gap: 8px; }
      .kk-sc-tabs { display: flex; gap: 6px; background: rgba(255,255,255,0.12); padding: 4px; border-radius: 10px; flex-wrap: wrap; }
      .kk-sc-tab {
        border: none; background: transparent; color: #cbd5e1; padding: 7px 13px;
        border-radius: 7px; font-size: 12.5px; font-weight: 700; cursor: pointer;
      }
      .kk-sc-tab.active { background: #0ea5e9; color: #fff; box-shadow: 0 2px 10px rgba(14,165,233,0.45); }
      .kk-sc-close {
        border: none; background: rgba(255,255,255,0.14); color: #fff;
        width: 32px; height: 32px; border-radius: 8px; font-size: 18px; cursor: pointer;
      }
      .kk-sc-close:hover { background: #ef4444; }
      .kk-sc-body {
        display: grid; grid-template-columns: 370px 1fr; flex: 1; min-height: 0; overflow: hidden;
      }
      @media (max-width: 900px) {
        .kk-sc-body { grid-template-columns: 1fr; overflow-y: auto; }
      }
      .kk-sc-side {
        padding: 15px; overflow-y: auto; border-right: 1px solid #e2e8f0;
        background: #f8fafc; display: flex; flex-direction: column; gap: 10px;
      }
      .kk-sc-stage {
        padding: 16px; overflow: auto; background: #cbd5e1;
        display: flex; flex-direction: column; align-items: center; gap: 12px;
      }
      .kk-sc-drop {
        border: 2px dashed #94a3b8; border-radius: 12px; padding: 13px;
        text-align: center; cursor: pointer; background: #fff; transition: 0.15s;
      }
      .kk-sc-drop:hover { border-color: #0ea5e9; background: #f0f9ff; }
      .kk-sc-card {
        background: #fff; border: 1px solid #e2e8f0; border-radius: 12px;
        padding: 11px 12px; display: flex; flex-direction: column; gap: 8px;
      }
      .kk-sc-card-title { font-size: 11.5px; font-weight: 800; color: #1e293b; text-transform: uppercase; letter-spacing: 0.4px; }
      .kk-sc-field { display: flex; flex-direction: column; gap: 3px; }
      .kk-sc-field label { font-size: 11px; font-weight: 700; color: #334155; }
      .kk-sc-input, .kk-sc-select {
        width: 100%; box-sizing: border-box; padding: 7px 9px;
        border: 1px solid #cbd5e1; border-radius: 8px; font-size: 12.5px; background: #fff; color: #0f172a;
      }
      .kk-sc-row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .kk-sc-btn {
        border: none; border-radius: 9px; padding: 9px 13px; font-size: 12.5px;
        font-weight: 700; cursor: pointer; display: inline-flex; align-items: center;
        justify-content: center; gap: 6px;
      }
      .kk-sc-btn:disabled { opacity: 0.55; cursor: not-allowed; }
      .kk-sc-btn-primary { background: linear-gradient(135deg, #0284c7, #0369a1); color: #fff; }
      .kk-sc-btn-danger { background: linear-gradient(135deg, #dc2626, #b91c1c); color: #fff; }
      .kk-sc-btn-soft { background: #e2e8f0; color: #0f172a; }
      .kk-sc-status {
        font-size: 12px; padding: 8px 10px; border-radius: 8px;
        background: #e0f2fe; color: #0369a1; font-weight: 600;
      }
      .kk-sc-hash {
        font-family: Consolas, monospace; font-size: 10.5px; word-break: break-all;
        background: #0f172a; color: #38bdf8; padding: 7px 9px; border-radius: 8px;
      }
      .kk-sc-sigpad {
        width: 100%; height: 84px; background: #fff; border: 1.5px dashed #94a3b8;
        border-radius: 8px; cursor: crosshair; touch-action: none; display: block;
      }
      .kk-sc-pager {
        display: flex; align-items: center; gap: 8px; background: #0f172a;
        color: #fff; padding: 6px 12px; border-radius: 999px; font-size: 12px; font-weight: 700;
      }
      .kk-sc-pager button {
        border: none; background: rgba(255,255,255,0.18); color: #fff;
        padding: 4px 10px; border-radius: 999px; cursor: pointer; font-weight: 700;
      }
      .kk-sc-canvas-wrap {
        position: relative; background: #fff;
        box-shadow: 0 12px 36px rgba(15, 23, 42, 0.25);
        border-radius: 6px; overflow: hidden; line-height: 0;
      }
      .kk-sc-canvas-wrap.click-place { cursor: crosshair; }
      .kk-sc-canvas-wrap canvas { display: block; max-width: 100%; height: auto; }
      .kk-sc-empty {
        background: #fff; border-radius: 14px; padding: 34px 28px;
        text-align: center; max-width: 460px; box-shadow: 0 8px 24px rgba(15, 23, 42, 0.12);
      }
    `;
    document.head.appendChild(style);
  }

  // =========================================================================
  // 2. HELPERS (CRYPTO SHA-256, BASE64, PDF-LIB, DOWNLOAD)
  // =========================================================================
  function getPdfJs() {
    return global.pdfjsLib || global['pdfjs-dist/build/pdf'] || null;
  }

  function hexToRgb01(hex) {
    const clean = String(hex || '#1e3a8a').replace('#', '');
    const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean.padEnd(6, '0');
    return {
      r: (parseInt(full.slice(0, 2), 16) || 0) / 255,
      g: (parseInt(full.slice(2, 4), 16) || 0) / 255,
      b: (parseInt(full.slice(4, 6), 16) || 0) / 255
    };
  }

  async function computeSha256Hex(bytes) {
    if (!global.crypto || !global.crypto.subtle) return 'unavailable-in-http';
    const digest = await global.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  function bytesToBase64(bytes) {
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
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

  function getStampRect(pageW, pageH) {
    const boxW = Math.min(250, pageW * 0.42);
    const boxH = state.sig.inkDataUrl ? 86 : 68;
    const m = 24;
    let x = pageW - boxW - m;
    let y = m; // PDF y=0 is bottom
    const pos = state.sig.position;
    if (pos === 'top-left') { x = m; y = pageH - boxH - m; }
    else if (pos === 'top-right') { x = pageW - boxW - m; y = pageH - boxH - m; }
    else if (pos === 'bottom-left') { x = m; y = m; }
    else if (pos === 'bottom-center') { x = (pageW - boxW) / 2; y = m; }
    else if (pos === 'custom') {
      x = Math.max(8, Math.min(pageW - boxW - 8, state.sig.customX * pageW - boxW / 2));
      y = Math.max(8, Math.min(pageH - boxH - 8, (1 - state.sig.customY) * pageH - boxH / 2));
    }
    return { x, y, w: boxW, h: boxH };
  }

  async function loadPdfFile(file) {
    const pdfjs = getPdfJs();
    if (!pdfjs) {
      state.status = 'pdf.js is not loaded on this page.';
      renderModal();
      return;
    }
    state.busy = true;
    state.status = 'Inspecting PDF security & metadata...';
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
      state.sha256 = await computeSha256Hex(bytes);

      if (global.PDFLib && global.PDFLib.PDFDocument) {
        try {
          const libDoc = await global.PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
          const cDate = libDoc.getCreationDate();
          const mDate = libDoc.getModificationDate();
          let hasXmp = false;
          try {
            if (libDoc.catalog && global.PDFLib.PDFName && libDoc.catalog.has(global.PDFLib.PDFName.of('Metadata'))) {
              hasXmp = true;
            }
          } catch (_) {}
          if (!hasXmp && bytes && bytes.length) {
            try {
              const sample = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(bytes.length, 250000)));
              if (sample.includes('<?xpacket') || sample.includes('<x:xmpmeta')) hasXmp = true;
            } catch (_) {}
          }
          state.meta = {
            title: libDoc.getTitle() || '',
            author: libDoc.getAuthor() || '',
            subject: libDoc.getSubject() || '',
            keywords: libDoc.getKeywords() || '',
            creator: libDoc.getCreator() || '',
            producer: libDoc.getProducer() || '',
            creationDate: cDate ? cDate.toISOString() : '',
            modDate: mDate ? mDate.toISOString() : '',
            hasXmp,
            scrubbed: false
          };
        } catch (_) {}
      }
      state.status = `Loaded "${file.name}" (${doc.numPages} page${doc.numPages === 1 ? '' : 's'}).`;
    } catch (err) {
      console.error(err);
      state.status = 'Failed to load PDF: ' + (err.message || err);
    } finally {
      state.busy = false;
      renderModal();
    }
  }

  // =========================================================================
  // 3. ACTIONS: CERTIFICATE SIGN, METADATA STRIP/SAVE, AES-256 VAULT EXPORT
  // =========================================================================
  async function exportCertificateSignedPdf() {
    if (!state.pdfBytes) return;
    if (!state.sig.name.trim()) {
      state.status = 'Enter your Signer Name first.';
      renderModal();
      return;
    }
    if (!global.PDFLib || !global.PDFLib.PDFDocument) {
      alert('pdf-lib is required to sign the PDF.');
      return;
    }
    state.busy = true;
    state.status = 'Embedding digital certificate signature block...';
    renderModal();

    try {
      const { PDFDocument, StandardFonts, rgb } = global.PDFLib;
      const pdfDoc = await PDFDocument.load(state.pdfBytes, { ignoreEncryption: true });
      const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
      const fontReg = await pdfDoc.embedFont(StandardFonts.Helvetica);
      const fontMono = await pdfDoc.embedFont(StandardFonts.Courier);

      let inkImg = null;
      if (state.sig.inkDataUrl) {
        const pngBytes = await fetch(state.sig.inkDataUrl).then(r => r.arrayBuffer());
        inkImg = await pdfDoc.embedPng(pngBytes);
      }

      const pages = pdfDoc.getPages();
      const targetIndices = state.sig.allPages
        ? pages.map((_, i) => i)
        : [Math.max(0, Math.min(pages.length - 1, state.page - 1))];

      const bc = hexToRgb01(state.sig.borderColor);
      const borderRgb = rgb(bc.r, bc.g, bc.b);
      const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
      const shortHash = (state.sha256 || '').slice(0, 16).toUpperCase();

      for (const idx of targetIndices) {
        const pg = pages[idx];
        const { width, height } = pg.getSize();
        const box = getStampRect(width, height);

        // White certificate card with colored accent border
        pg.drawRectangle({
          x: box.x,
          y: box.y,
          width: box.w,
          height: box.h,
          color: rgb(0.985, 0.99, 1),
          opacity: 0.96,
          borderColor: borderRgb,
          borderWidth: 1.4
        });
        pg.drawRectangle({
          x: box.x,
          y: box.y,
          width: 5,
          height: box.h,
          color: borderRgb
        });

        let textX = box.x + 11;
        if (inkImg) {
          const sigW = 78;
          const sigH = Math.min(box.h - 14, 46);
          pg.drawImage(inkImg, { x: box.x + 10, y: box.y + (box.h - sigH) / 2, width: sigW, height: sigH });
          textX = box.x + sigW + 16;
        }

        const topY = box.y + box.h - 15;
        const signerLine = state.sig.name.trim().slice(0, 32);
        const orgLine = state.sig.org.trim().slice(0, 34);
        const reasonLine = (state.sig.reason.trim() || 'Signed electronically').slice(0, 36);
        const locLine = state.sig.location.trim().slice(0, 34);

        pg.drawText('DIGITALLY SIGNED BY:', { x: textX, y: topY, size: 6.5, font: fontBold, color: borderRgb });
        pg.drawText(signerLine, { x: textX, y: topY - 12, size: 10, font: fontBold, color: rgb(0.06, 0.09, 0.16) });
        let curY = topY - 22;
        if (orgLine) {
          pg.drawText(orgLine, { x: textX, y: curY, size: 7.5, font: fontReg, color: rgb(0.28, 0.33, 0.41) });
          curY -= 10;
        }
        pg.drawText(`Reason: ${reasonLine}`, { x: textX, y: curY, size: 7, font: fontReg, color: rgb(0.28, 0.33, 0.41) });
        curY -= 9.5;
        if (locLine) {
          pg.drawText(`Location: ${locLine}`, { x: textX, y: curY, size: 7, font: fontReg, color: rgb(0.28, 0.33, 0.41) });
          curY -= 9.5;
        }
        pg.drawText(`Date: ${nowStr}`, { x: textX, y: curY, size: 6.8, font: fontReg, color: rgb(0.39, 0.45, 0.55) });
        pg.drawText(`SHA-256: ${shortHash}`, { x: textX, y: box.y + 6, size: 6.2, font: fontMono, color: rgb(0.39, 0.45, 0.55) });
      }

      pdfDoc.setKeywords([`Kaakitham-Signed-By:${state.sig.name.trim()}`, `Source-SHA256:${state.sha256}`]);
      const outBytes = await pdfDoc.save();
      const outName = (state.fileName || 'document.pdf').replace(/\.pdf$/i, '') + '-signed.pdf';
      triggerDownload(new Blob([outBytes], { type: 'application/pdf' }), outName);
      state.status = `Exported signed PDF "${outName}" with SHA-256 stamp.`;
    } catch (err) {
      console.error(err);
      state.status = 'Signing failed: ' + (err.message || err);
    } finally {
      state.busy = false;
      renderModal();
    }
  }

  async function saveOrStripMetadata(stripAll) {
    if (!state.pdfBytes) return;
    if (!global.PDFLib || !global.PDFLib.PDFDocument) {
      alert('pdf-lib is required to edit metadata.');
      return;
    }
    state.busy = true;
    state.status = stripAll ? 'Stripping all hidden metadata...' : 'Saving updated metadata...';
    renderModal();

    try {
      const { PDFDocument, PDFName } = global.PDFLib;
      const pdfDoc = await PDFDocument.load(state.pdfBytes, { ignoreEncryption: true, updateMetadata: false });

      if (stripAll) {
        pdfDoc.setTitle('');
        pdfDoc.setAuthor('');
        pdfDoc.setSubject('');
        pdfDoc.setKeywords([]);
        pdfDoc.setCreator('');
        pdfDoc.setProducer('');
        const epoch = new Date(0);
        pdfDoc.setCreationDate(epoch);
        pdfDoc.setModificationDate(epoch);
        try {
          if (pdfDoc.catalog && PDFName) {
            pdfDoc.catalog.delete(PDFName.of('Metadata'));
          }
        } catch (_) {}
        state.meta = {
          title: '', author: '', subject: '', keywords: '',
          creator: '', producer: '', creationDate: '', modDate: '',
          hasXmp: false, scrubbed: true
        };
      } else {
        pdfDoc.setTitle(state.meta.title || '');
        pdfDoc.setAuthor(state.meta.author || '');
        pdfDoc.setSubject(state.meta.subject || '');
        const kw = String(state.meta.keywords || '').split(',').map(s => s.trim()).filter(Boolean);
        pdfDoc.setKeywords(kw);
        pdfDoc.setCreator(state.meta.creator || '');
        pdfDoc.setProducer(state.meta.producer || '');
      }

      const outBytes = await pdfDoc.save({ updateFieldAppearances: false });
      if (stripAll) {
        state.pdfBytes = new Uint8Array(outBytes);
        state.sha256 = await computeSha256Hex(state.pdfBytes);
      }
      const suffix = stripAll ? '-sanitized-meta.pdf' : '-updated-meta.pdf';
      const outName = (state.fileName || 'document.pdf').replace(/\.pdf$/i, '') + suffix;
      triggerDownload(new Blob([outBytes], { type: 'application/pdf' }), outName);
      state.status = stripAll
        ? `Deep-scrubbed /Info + XMP metadata (0 B uploaded) & saved "${outName}".`
        : `Updated metadata & saved "${outName}".`;
    } catch (err) {
      console.error(err);
      state.status = 'Metadata export failed: ' + (err.message || err);
    } finally {
      state.busy = false;
      renderModal();
    }
  }

  async function exportPasswordLockedVault() {
    if (!state.pdfBytes) return;
    const pw = state.protect.password || '';
    if (pw.length < 4) {
      state.status = 'Enter a password of at least 4 characters.';
      renderModal();
      return;
    }
    if (pw !== state.protect.confirm) {
      state.status = 'Passwords do not match.';
      renderModal();
      return;
    }
    if (!global.crypto || !global.crypto.subtle) {
      state.status = 'Web Crypto API requires HTTPS or localhost.';
      renderModal();
      return;
    }

    state.busy = true;
    state.status = 'Encrypting PDF with AES-256-GCM (PBKDF2 200,000 rounds)...';
    renderModal();

    try {
      const enc = new TextEncoder();
      const salt = global.crypto.getRandomValues(new Uint8Array(16));
      const iv = global.crypto.getRandomValues(new Uint8Array(12));
      const keyMat = await global.crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveKey']);
      const aesKey = await global.crypto.subtle.deriveKey(
        { name: 'PBKDF2', salt, iterations: 200000, hash: 'SHA-256' },
        keyMat,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt']
      );
      const cipherBuf = await global.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, state.pdfBytes);
      const payload = {
        fileName: state.fileName || 'Protected.pdf',
        hint: state.protect.hint || '',
        allowDownload: !!state.protect.allowDownload,
        salt: bytesToBase64(salt),
        iv: bytesToBase64(iv),
        data: bytesToBase64(new Uint8Array(cipherBuf))
      };

      const safeTitle = (payload.fileName).replace(/[<>&"]/g, '');
      const vaultHtml = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Locked PDF — ${safeTitle}</title>
<style>
  body{margin:0;font-family:system-ui,-apple-system,Segoe UI,sans-serif;background:#0f172a;color:#f8fafc;min-height:100vh;display:flex;flex-direction:column;}
  .gate{margin:auto;width:min(420px,92vw);background:#1e293b;border:1px solid #334155;border-radius:16px;padding:24px;box-shadow:0 24px 60px rgba(0,0,0,.45);}
  h1{margin:0 0 6px;font-size:18px;} p{margin:0 0 14px;font-size:12.5px;color:#94a3b8;}
  input{width:100%;box-sizing:border-box;padding:10px 12px;border-radius:9px;border:1px solid #475569;background:#0f172a;color:#fff;font-size:14px;margin-bottom:10px;}
  button{width:100%;padding:10px;border:none;border-radius:9px;background:#0ea5e9;color:#fff;font-size:14px;font-weight:700;cursor:pointer;}
  .err{color:#fda4af;font-size:12px;margin-top:8px;min-height:16px;}
  .bar{display:none;align-items:center;justify-content:space-between;padding:10px 16px;background:#1e293b;border-bottom:1px solid #334155;}
  .bar button{width:auto;padding:6px 12px;font-size:12px;}
  iframe{display:none;flex:1;width:100%;border:none;background:#334155;}
</style></head><body>
<div class="gate" id="gate">
  <h1>\u{1F512} Password-Protected PDF</h1>
  <p><strong>${safeTitle}</strong> is encrypted locally with AES-256-GCM.${payload.hint ? ' Hint: ' + payload.hint.replace(/[<>&"]/g, '') : ''}</p>
  <input type="password" id="pw" placeholder="Enter password to unlock..." autofocus>
  <button id="go">Unlock PDF</button>
  <div class="err" id="err"></div>
</div>
<div class="bar" id="bar">
  <strong>${safeTitle}</strong>
  <div>${payload.allowDownload ? '<button id="dl">Download PDF</button>' : '<span style="font-size:12px;color:#94a3b8;">View-Only Mode</span>'}</div>
</div>
<iframe id="frame"></iframe>
<script>
const P = ${JSON.stringify(payload)};
function b64(s){const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u;}
async function unlock(){
  const err=document.getElementById('err'); err.textContent='Decrypting...';
  try{
    const pw=document.getElementById('pw').value;
    const km=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']);
    const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt:b64(P.salt),iterations:200000,hash:'SHA-256'},km,{name:'AES-GCM',length:256},false,['decrypt']);
    const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:b64(P.iv)},key,b64(P.data));
    const url=URL.createObjectURL(new Blob([plain],{type:'application/pdf'}));
    document.getElementById('gate').style.display='none';
    document.getElementById('bar').style.display='flex';
    const f=document.getElementById('frame'); f.style.display='block'; f.src=url;
    const dl=document.getElementById('dl');
    if(dl){dl.onclick=()=>{const a=document.createElement('a');a.href=url;a.download=P.fileName;a.click();};}
  }catch(e){err.textContent='Incorrect password or corrupted file.';}
}
document.getElementById('go').onclick=unlock;
document.getElementById('pw').onkeydown=e=>{if(e.key==='Enter')unlock();};
<\/script></body></html>`;

      const outName = (state.fileName || 'document.pdf').replace(/\.pdf$/i, '') + '-locked.html';
      triggerDownload(new Blob([vaultHtml], { type: 'text/html;charset=utf-8' }), outName);
      state.status = `Encrypted & saved "${outName}" (AES-256-GCM offline vault).`;
    } catch (err) {
      console.error(err);
      state.status = 'Encryption failed: ' + (err.message || err);
    } finally {
      state.busy = false;
      renderModal();
    }
  }

  // =========================================================================
  // 4. PREVIEW CANVAS WITH LIVE CERTIFICATE STAMP OVERLAY
  // =========================================================================
  async function renderPreview(canvas) {
    if (!state.pdfDoc || !canvas) return;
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

    if (state.tab === 'sign') {
      const box = getStampRect(baseVp.width, baseVp.height);
      const sx = box.x * scale;
      const sy = (baseVp.height - box.y - box.h) * scale;
      const sw = box.w * scale;
      const sh = box.h * scale;

      ctx.save();
      ctx.fillStyle = 'rgba(248, 250, 252, 0.96)';
      ctx.strokeStyle = state.sig.borderColor || '#1e3a8a';
      ctx.lineWidth = Math.max(1.5, 1.4 * scale);
      ctx.fillRect(sx, sy, sw, sh);
      ctx.strokeRect(sx, sy, sw, sh);
      ctx.fillStyle = state.sig.borderColor || '#1e3a8a';
      ctx.fillRect(sx, sy, 5 * scale, sh);

      let textX = sx + 11 * scale;
      if (state.sig.inkDataUrl) {
        const img = new Image();
        img.src = state.sig.inkDataUrl;
        try {
          await new Promise(res => { img.onload = res; img.onerror = res; });
          const iw = 78 * scale;
          const ih = Math.min(sh - 12 * scale, 46 * scale);
          ctx.drawImage(img, sx + 10 * scale, sy + (sh - ih) / 2, iw, ih);
          textX = sx + (78 + 16) * scale;
        } catch (_) {}
      }

      ctx.fillStyle = state.sig.borderColor || '#1e3a8a';
      ctx.font = `700 ${Math.max(7, 6.5 * scale)}px Segoe UI, sans-serif`;
      ctx.fillText('DIGITALLY SIGNED BY:', textX, sy + 14 * scale);

      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${Math.max(9, 10 * scale)}px Segoe UI, sans-serif`;
      ctx.fillText((state.sig.name || 'Your Name').slice(0, 30), textX, sy + 26 * scale);

      ctx.fillStyle = '#475569';
      ctx.font = `400 ${Math.max(7, 7 * scale)}px Segoe UI, sans-serif`;
      ctx.fillText(`Reason: ${(state.sig.reason || 'Approved').slice(0, 32)}`, textX, sy + 38 * scale);
      ctx.fillText(`SHA-256: ${(state.sha256 || '').slice(0, 16).toUpperCase()}`, textX, sy + sh - 7 * scale);
      ctx.restore();
    }
  }

  function wireMiniSigPad(pad) {
    const ctx = pad.getContext('2d');
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#0f172a';
    let drawing = false;
    const pt = e => {
      const r = pad.getBoundingClientRect();
      return { x: (e.clientX - r.left) * (pad.width / r.width), y: (e.clientY - r.top) * (pad.height / r.height) };
    };
    pad.onpointerdown = e => {
      drawing = true;
      pad.setPointerCapture(e.pointerId);
      const p = pt(e);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
    };
    pad.onpointermove = e => {
      if (!drawing) return;
      const p = pt(e);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    };
    pad.onpointerup = () => {
      if (!drawing) return;
      drawing = false;
      state.sig.inkDataUrl = pad.toDataURL('image/png');
      updatePreviewOnly();
    };
  }

  function updatePreviewOnly() {
    const c = modalEl && modalEl.querySelector('#kk-sc-preview');
    if (c && state.pdfDoc) renderPreview(c);
  }

  // =========================================================================
  // 5. MODAL UI RENDERING
  // =========================================================================
  function renderSidebar(side) {
    side.innerHTML = '';

    // Shared PDF Uploader
    const drop = document.createElement('div');
    drop.className = 'kk-sc-drop';
    drop.innerHTML = state.pdfDoc
      ? `<div style="font-weight:800;font-size:12.5px;color:#0f172a;">\u{1F4C4} ${state.fileName}</div>
         <div style="font-size:11px;color:#64748b;margin-top:2px;">${state.numPages} page(s) \u2022 Click to switch PDF</div>`
      : `<div style="font-weight:800;font-size:13px;color:#1e293b;">\u{1F4C2} Drop or Choose a PDF</div>
         <div style="font-size:11px;color:#64748b;margin-top:3px;">100% client-side Web Crypto & pdf-lib</div>`;
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'application/pdf,.pdf';
    fileInput.style.display = 'none';
    fileInput.onchange = e => { if (e.target.files && e.target.files[0]) loadPdfFile(e.target.files[0]); };
    drop.onclick = () => fileInput.click();
    drop.ondragover = e => { e.preventDefault(); drop.style.borderColor = '#0ea5e9'; };
    drop.ondragleave = () => { drop.style.borderColor = '#94a3b8'; };
    drop.ondrop = e => {
      e.preventDefault();
      drop.style.borderColor = '#94a3b8';
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) loadPdfFile(f);
    };
    side.appendChild(drop);
    side.appendChild(fileInput);

    if (state.sha256) {
      const h = document.createElement('div');
      h.className = 'kk-sc-hash';
      h.textContent = `SHA-256: ${state.sha256}`;
      side.appendChild(h);
    }

    if (state.status) {
      const st = document.createElement('div');
      st.className = 'kk-sc-status';
      st.textContent = state.status;
      side.appendChild(st);
    }

    if (state.tab === 'sign') {
      const c = document.createElement('div');
      c.className = 'kk-sc-card';
      c.innerHTML = `
        <div class="kk-sc-card-title">Certificate Signature Details</div>
        <div class="kk-sc-row2">
          <div class="kk-sc-field"><label>Signer Name *</label><input class="kk-sc-input" data-s="name" placeholder="e.g. Vishnu Kumar"></div>
          <div class="kk-sc-field"><label>Organization</label><input class="kk-sc-input" data-s="org" placeholder="Optional"></div>
        </div>
        <div class="kk-sc-row2">
          <div class="kk-sc-field"><label>Reason</label><input class="kk-sc-input" data-s="reason" placeholder="I approve this document"></div>
          <div class="kk-sc-field"><label>Location</label><input class="kk-sc-input" data-s="location" placeholder="e.g. Chennai, IN"></div>
        </div>
        <div class="kk-sc-row2">
          <div class="kk-sc-field"><label>Placement</label>
            <select class="kk-sc-select" data-s="position">
              <option value="bottom-right">Bottom Right</option>
              <option value="bottom-left">Bottom Left</option>
              <option value="bottom-center">Bottom Center</option>
              <option value="top-right">Top Right</option>
              <option value="top-left">Top Left</option>
              <option value="custom">Click on Page to Place</option>
            </select>
          </div>
          <div class="kk-sc-field"><label>Accent Color</label><input type="color" data-s="borderColor" style="height:32px;width:100%;border:1px solid #cbd5e1;border-radius:8px;cursor:pointer;"></div>
        </div>
        <div class="kk-sc-field">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <label>Optional Drawn Ink Signature</label>
            <button type="button" id="kk-sc-clr-ink" style="border:none;background:none;color:#dc2626;font-size:11px;font-weight:700;cursor:pointer;">Clear</button>
          </div>
          <canvas class="kk-sc-sigpad" id="kk-sc-sigpad" width="320" height="84"></canvas>
        </div>
        <label style="display:flex;align-items:center;gap:7px;font-size:12px;font-weight:600;color:#334155;cursor:pointer;">
          <input type="checkbox" id="kk-sc-allpages"> Stamp on all pages
        </label>`;
      c.querySelectorAll('[data-s]').forEach(el => {
        const k = el.dataset.s;
        el.value = state.sig[k] || '';
        el.oninput = () => { state.sig[k] = el.value; updatePreviewOnly(); };
      });
      const pad = c.querySelector('#kk-sc-sigpad');
      wireMiniSigPad(pad);
      c.querySelector('#kk-sc-clr-ink').onclick = () => {
        pad.getContext('2d').clearRect(0, 0, pad.width, pad.height);
        state.sig.inkDataUrl = '';
        updatePreviewOnly();
      };
      const allChk = c.querySelector('#kk-sc-allpages');
      allChk.checked = !!state.sig.allPages;
      allChk.onchange = () => { state.sig.allPages = allChk.checked; };
      side.appendChild(c);

      const expBtn = document.createElement('button');
      expBtn.type = 'button';
      expBtn.className = 'kk-sc-btn kk-sc-btn-primary';
      expBtn.disabled = !state.pdfDoc || state.busy;
      expBtn.textContent = '\u270D\uFE0F Sign & Download PDF';
      expBtn.onclick = exportCertificateSignedPdf;
      side.appendChild(expBtn);

    } else if (state.tab === 'metadata') {
      const traceKeys = ['title', 'author', 'subject', 'keywords', 'creator', 'producer', 'creationDate', 'modDate'];
      const traceCount = traceKeys.filter(k => Boolean(String(state.meta[k] || '').trim())).length + (state.meta.hasXmp ? 1 : 0);
      const auditBox = document.createElement('div');
      auditBox.className = 'kk-sc-card';
      auditBox.style.background = traceCount === 0 ? '#ecfdf5' : '#fffbeb';
      auditBox.style.borderColor = traceCount === 0 ? '#6ee7b7' : '#fcd34d';
      auditBox.innerHTML = state.pdfDoc
        ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <strong style="font-size:12.5px;color:${traceCount === 0 ? '#065f46' : '#92400e'};">
              ${traceCount === 0 ? '🛡️ Clean · 0 Hidden Traces' : `⚠️ ${traceCount} Hidden Trace${traceCount === 1 ? '' : 's'} Found`}
            </strong>
            <span style="font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:999px;background:${traceCount === 0 ? '#d1fae5' : '#fef3c7'};color:${traceCount === 0 ? '#047857' : '#b45309'};">
              ${state.meta.hasXmp ? 'XMP XML Present' : (state.meta.scrubbed ? 'XMP Purged' : 'No XMP')}
            </span>
          </div>
          <div style="font-size:11px;color:#475569;margin-top:4px;">
            ${traceCount === 0 ? 'All /Info fields and XMP metadata streams are wiped locally.' : '1-Click Deep Scrub wipes /Info fields, timestamps, and embedded XMP XML locally.'}
          </div>`
        : `<div style="font-size:12px;font-weight:700;color:#065f46;">🛡️ Offline Privacy Scrubber Ready</div>
           <div style="font-size:11px;color:#475569;margin-top:3px;">Load any PDF to audit hidden Author, Creator, dates, and XMP XML traces with 0 bytes uploaded.</div>`;
      side.appendChild(auditBox);

      const mCard = document.createElement('div');
      mCard.className = 'kk-sc-card';
      mCard.innerHTML = `
        <div class="kk-sc-card-title">Hidden PDF Metadata</div>
        <div class="kk-sc-field"><label>Title</label><input class="kk-sc-input" data-m="title"></div>
        <div class="kk-sc-field"><label>Author</label><input class="kk-sc-input" data-m="author"></div>
        <div class="kk-sc-field"><label>Subject</label><input class="kk-sc-input" data-m="subject"></div>
        <div class="kk-sc-field"><label>Keywords (comma-separated)</label><input class="kk-sc-input" data-m="keywords"></div>
        <div class="kk-sc-row2">
          <div class="kk-sc-field"><label>Creator App</label><input class="kk-sc-input" data-m="creator"></div>
          <div class="kk-sc-field"><label>Producer</label><input class="kk-sc-input" data-m="producer"></div>
        </div>
        ${state.meta.creationDate ? `<div style="font-size:11px;color:#64748b;">Created: ${state.meta.creationDate}</div>` : ''}`;
      mCard.querySelectorAll('[data-m]').forEach(el => {
        const k = el.dataset.m;
        el.value = state.meta[k] || '';
        el.oninput = () => { state.meta[k] = el.value; };
      });
      side.appendChild(mCard);

      const row = document.createElement('div');
      row.className = 'kk-sc-row2';
      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'kk-sc-btn kk-sc-btn-primary';
      saveBtn.disabled = !state.pdfDoc || state.busy;
      saveBtn.textContent = '\u{1F4BE} Save Metadata';
      saveBtn.onclick = () => saveOrStripMetadata(false);

      const stripBtn = document.createElement('button');
      stripBtn.type = 'button';
      stripBtn.className = 'kk-sc-btn kk-sc-btn-danger';
      stripBtn.disabled = !state.pdfDoc || state.busy;
      stripBtn.textContent = '\u{1F9F9} Strip All Metadata';
      stripBtn.onclick = () => saveOrStripMetadata(true);
      row.appendChild(saveBtn);
      row.appendChild(stripBtn);
      side.appendChild(row);

    } else if (state.tab === 'protect') {
      const pCard = document.createElement('div');
      pCard.className = 'kk-sc-card';
      pCard.innerHTML = `
        <div class="kk-sc-card-title">AES-256-GCM Password Vault</div>
        <div style="font-size:11.5px;color:#475569;line-height:1.45;">
          Encrypts your PDF locally using <strong>AES-256-GCM + PBKDF2 (200k rounds)</strong> into a single offline locked HTML file that opens on any device once the password is entered.
        </div>
        <div class="kk-sc-field"><label>Password (min 4 chars)</label><input type="password" class="kk-sc-input" data-p="password" placeholder="Enter strong password"></div>
        <div class="kk-sc-field"><label>Confirm Password</label><input type="password" class="kk-sc-input" data-p="confirm" placeholder="Re-enter password"></div>
        <div class="kk-sc-field"><label>Optional Password Hint</label><input type="text" class="kk-sc-input" data-p="hint" placeholder="Optional hint"></div>
        <label style="display:flex;align-items:center;gap:7px;font-size:12px;font-weight:600;color:#334155;cursor:pointer;">
          <input type="checkbox" id="kk-sc-dlchk"> Allow recipient to download unlocked PDF
        </label>`;
      pCard.querySelectorAll('[data-p]').forEach(el => {
        const k = el.dataset.p;
        el.value = state.protect[k] || '';
        el.oninput = () => { state.protect[k] = el.value; };
      });
      const dlChk = pCard.querySelector('#kk-sc-dlchk');
      dlChk.checked = !!state.protect.allowDownload;
      dlChk.onchange = () => { state.protect.allowDownload = dlChk.checked; };
      side.appendChild(pCard);

      const encBtn = document.createElement('button');
      encBtn.type = 'button';
      encBtn.className = 'kk-sc-btn kk-sc-btn-primary';
      encBtn.disabled = !state.pdfDoc || state.busy;
      encBtn.textContent = '\u{1F510} Encrypt & Download Locked Vault';
      encBtn.onclick = exportPasswordLockedVault;
      side.appendChild(encBtn);
    }
  }

  function renderStage(stage) {
    stage.innerHTML = '';

    if (!state.pdfDoc) {
      const empty = document.createElement('div');
      empty.className = 'kk-sc-empty';
      empty.innerHTML = `
        <div style="font-size:36px;margin-bottom:8px;">\u{1F6E1}\uFE0F</div>
        <div style="font-size:16px;font-weight:800;color:#0f172a;">PDF Security, Metadata & Signing</div>
        <div style="font-size:12.5px;color:#475569;margin-top:6px;line-height:1.5;">
          Stamp verifiable <strong>SHA-256 Certificate Signatures</strong>, strip hidden <strong>Author & Software Metadata</strong>, or lock PDFs with <strong>AES-256-GCM Password Encryption</strong> offline.
        </div>`;
      stage.appendChild(empty);
      return;
    }

    const pager = document.createElement('div');
    pager.className = 'kk-sc-pager';
    pager.innerHTML = `
      <button type="button" id="kk-sc-prev">\u25C0 Prev</button>
      <span>Page ${state.page} of ${state.numPages}</span>
      <button type="button" id="kk-sc-next">Next \u25B6</button>`;
    pager.querySelector('#kk-sc-prev').onclick = () => { if (state.page > 1) { state.page--; renderModal(); } };
    pager.querySelector('#kk-sc-next').onclick = () => { if (state.page < state.numPages) { state.page++; renderModal(); } };
    stage.appendChild(pager);

    const wrap = document.createElement('div');
    wrap.className = 'kk-sc-canvas-wrap' + (state.tab === 'sign' ? ' click-place' : '');
    const canvas = document.createElement('canvas');
    canvas.id = 'kk-sc-preview';
    wrap.appendChild(canvas);
    stage.appendChild(wrap);

    if (state.tab === 'sign') {
      wrap.onclick = e => {
        const r = canvas.getBoundingClientRect();
        state.sig.position = 'custom';
        state.sig.customX = Math.max(0.05, Math.min(0.95, (e.clientX - r.left) / r.width));
        state.sig.customY = Math.max(0.05, Math.min(0.95, (e.clientY - r.top) / r.height));
        renderModal();
      };
    }

    renderPreview(canvas);
  }

  function renderModal() {
    if (!modalEl) return;
    modalEl.querySelectorAll('.kk-sc-tab').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === state.tab);
    });
    renderSidebar(modalEl.querySelector('.kk-sc-side'));
    renderStage(modalEl.querySelector('.kk-sc-stage'));
  }

  function ensureModal() {
    if (modalEl) return modalEl;
    injectStyles();
    modalEl = document.createElement('div');
    modalEl.id = 'kk-pdfsec-modal';
    modalEl.innerHTML = `
      <div class="kk-sc-dialog" role="dialog" aria-label="Kaakitham PDF Security & Signing">
        <div class="kk-sc-head">
          <div class="kk-sc-title">\u{1F6E1}\uFE0F Kaakitham PDF Security & Signing <span style="font-size:10.5px;font-weight:700;padding:3px 8px;border-radius:999px;background:rgba(16,185,129,0.2);color:#6ee7b7;border:1px solid rgba(110,231,183,0.35);">100% Local · 0 B Uploaded</span></div>
          <div class="kk-sc-tabs">
            <button type="button" class="kk-sc-tab active" data-tab="sign">\u270D\uFE0F Certificate Sign</button>
            <button type="button" class="kk-sc-tab" data-tab="metadata">\u{1F9F9} Strip Metadata</button>
            <button type="button" class="kk-sc-tab" data-tab="protect">\u{1F510} Password Lock</button>
          </div>
          <button type="button" class="kk-sc-close" aria-label="Close">\u00D7</button>
        </div>
        <div class="kk-sc-body">
          <div class="kk-sc-side"></div>
          <div class="kk-sc-stage"></div>
        </div>
      </div>`;

    modalEl.addEventListener('click', e => { if (e.target === modalEl) closeModal(); });
    modalEl.querySelector('.kk-sc-close').onclick = closeModal;
    modalEl.querySelectorAll('.kk-sc-tab').forEach(btn => {
      btn.onclick = () => { state.tab = btn.dataset.tab; renderModal(); };
    });
    document.body.appendChild(modalEl);
    return modalEl;
  }

  function openModal(tab) {
    ensureModal();
    if (tab === 'sign' || tab === 'metadata' || tab === 'protect') state.tab = tab;
    modalEl.classList.add('open');
    renderModal();
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('open');
  }

  async function openWithFile(file, tab) {
    openModal(tab || 'metadata');
    if (file) await loadPdfFile(file);
  }

  global.KaakithamPdfSecurity = {
    open: openModal,
    openSign: () => openModal('sign'),
    openMetadata: () => openModal('metadata'),
    openProtect: () => openModal('protect'),
    openWithFile: openWithFile,
    close: closeModal
  };
})(window);