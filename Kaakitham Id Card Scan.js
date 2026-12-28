/*!
 * Kaakitham ID-Card Studio v1.0.0 — 1-Tap Front + Back ID Card to Single A4 PDF
 * Camera/Upload capture, shadow & glare cleanup filters, cut guides,
 * self-attestation/verification watermark, and Target-KB export.
 * Built on KaakithamCore — 100% client-side (0 B uploaded).
 */
(function (global) {
  'use strict';

  if (global.KaakithamIdCard && global.KaakithamIdCard.__LOADED__) return;

  const A4_W = 595.28;
  const A4_H = 841.89;
  const CARD_RATIO = 1.586; // Standard ISO/IEC 7810 ID-1 (85.6mm x 53.98mm)

  const FILTERS = {
    original: { label: 'Original', css: 'none' },
    magic: { label: 'Magic Clean', css: 'contrast(1.16) brightness(1.06) saturate(1.08)' },
    glare: { label: 'Glare Soften', css: 'contrast(1.08) brightness(0.96) saturate(0.92)' },
    bw: { label: 'Xerox B&W', css: 'grayscale(1) contrast(1.42) brightness(1.08)' }
  };

  const state = {
    isOpen: false,
    building: false,
    layout: 'stacked', // 'stacked' | 'side'
    filter: 'magic',
    cutGuides: true,
    wmOn: false,
    wmText: 'FOR VERIFICATION ONLY',
    targetKb: 200, // 0 = Off
    frontDataUrl: null,
    backDataUrl: null,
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

  function formatBytes(b) {
    const core = getCore();
    if (core && typeof core.formatBytes === 'function') return core.formatBytes(b);
    if (!b || b < 1024) return (b || 0) + ' B';
    if (b < 1024 * 1024) return (b / 1024).toFixed(1) + ' KB';
    return (b / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function toWinAnsiSafe(s) {
    const core = getCore();
    if (core && typeof core.toWinAnsiSafe === 'function') return core.toWinAnsiSafe(s);
    return String(s || '').replace(/[^\x20-\x7E\xA0-\xFF]/g, '').trim();
  }

  async function renderFilteredJpegBytes(dataUrl, filterKey, quality, maxWidth) {
    const img = await new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = reject;
      im.src = dataUrl;
    });
    const w0 = img.naturalWidth || 960;
    const h0 = img.naturalHeight || 605;
    const scale = maxWidth && w0 > maxWidth ? maxWidth / w0 : 1;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w0 * scale));
    c.height = Math.max(1, Math.round(h0 * scale));
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    const fInfo = FILTERS[filterKey] || FILTERS.original;
    if (fInfo.css !== 'none') ctx.filter = fInfo.css;
    ctx.drawImage(img, 0, 0, c.width, c.height);

    const b64 = c.toDataURL('image/jpeg', quality).split(',')[1];
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return { bytes: arr, w: c.width, h: c.height };
  }

  async function buildIdCardPdf(quality, maxWidth) {
    const lib = await ensurePdfLibSafe();
    if (!lib || !lib.PDFDocument) throw new Error('pdf-lib engine unavailable. Connect once to cache it.');
    const { PDFDocument, StandardFonts, rgb, degrees } = lib;

    const doc = await PDFDocument.create();
    const page = doc.addPage([A4_W, A4_H]);
    const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
    const fontReg = await doc.embedFont(StandardFonts.Helvetica);

    const slots = [];
    if (state.frontDataUrl) slots.push({ label: 'FRONT SIDE', dataUrl: state.frontDataUrl });
    if (state.backDataUrl) slots.push({ label: 'BACK SIDE', dataUrl: state.backDataUrl });

    const padX = 48;
    const topLabelY = A4_H - 64;
    page.drawText('ID Card Copy — Prepared Locally in Kaakitham Studio', {
      x: padX, y: topLabelY, size: 11, font: fontBold, color: rgb(0.25, 0.3, 0.4)
    });

    if (state.layout === 'side' && slots.length === 2) {
      const gap = 22;
      const boxW = (A4_W - padX * 2 - gap) / 2;
      const boxH = boxW / CARD_RATIO;
      const baseY = A4_H - 120 - boxH;
      for (let i = 0; i < slots.length; i++) {
        const s = slots[i];
        const x = padX + i * (boxW + gap);
        const imgData = await renderFilteredJpegBytes(s.dataUrl, state.filter, quality, maxWidth);
        const jpg = await doc.embedJpg(imgData.bytes);
        const scale = Math.min(boxW / imgData.w, boxH / imgData.h);
        const dw = imgData.w * scale;
        const dh = imgData.h * scale;
        const dx = x + (boxW - dw) / 2;
        const dy = baseY + (boxH - dh) / 2;
        page.drawImage(jpg, { x: dx, y: dy, width: dw, height: dh });
        if (state.cutGuides) {
          page.drawRectangle({ x: x - 4, y: baseY - 4, width: boxW + 8, height: boxH + 8, borderColor: rgb(0.58, 0.64, 0.72), borderWidth: 0.9, borderDashArray: [4, 3] });
          page.drawText(s.label, { x, y: baseY - 18, size: 8.5, font: fontReg, color: rgb(0.45, 0.5, 0.58) });
        }
      }
    } else {
      const boxW = Math.min(A4_W - padX * 2, 340);
      const boxH = boxW / CARD_RATIO;
      const startY = A4_H - 118 - boxH;
      const gapY = 58;
      for (let i = 0; i < slots.length; i++) {
        const s = slots[i];
        const x = (A4_W - boxW) / 2;
        const y = startY - i * (boxH + gapY);
        const imgData = await renderFilteredJpegBytes(s.dataUrl, state.filter, quality, maxWidth);
        const jpg = await doc.embedJpg(imgData.bytes);
        const scale = Math.min(boxW / imgData.w, boxH / imgData.h);
        const dw = imgData.w * scale;
        const dh = imgData.h * scale;
        const dx = x + (boxW - dw) / 2;
        const dy = y + (boxH - dh) / 2;
        page.drawImage(jpg, { x: dx, y: dy, width: dw, height: dh });
        if (state.cutGuides) {
          page.drawRectangle({ x: x - 6, y: y - 6, width: boxW + 12, height: boxH + 12, borderColor: rgb(0.58, 0.64, 0.72), borderWidth: 0.9, borderDashArray: [5, 4] });
          page.drawText(s.label, { x, y: y - 20, size: 8.5, font: fontReg, color: rgb(0.45, 0.5, 0.58) });
        }
      }
    }

    if (state.wmOn && state.wmText.trim()) {
      const wm = toWinAnsiSafe(state.wmText).toUpperCase().slice(0, 40);
      const wmSize = 30;
      const wmW = fontBold.widthOfTextAtSize(wm, wmSize);
      const opts = {
        x: Math.max(48, A4_W * 0.5 - wmW * 0.34),
        y: A4_H * 0.56,
        size: wmSize,
        font: fontBold,
        color: rgb(0.5, 0.12, 0.12),
        opacity: 0.22
      };
      if (typeof degrees === 'function') opts.rotate = degrees(24);
      page.drawText(wm, opts);
    }

    doc.setTitle(''); doc.setAuthor(''); doc.setSubject('');
    doc.setKeywords([]); doc.setCreator(''); doc.setProducer('');
    return await doc.save({ updateMetadata: false });
  }

  async function generateTargetKbIdPdf() {
    const targetBytes = state.targetKb > 0 ? state.targetKb * 1024 : 0;
    if (!targetBytes) {
      return await buildIdCardPdf(0.9, 1400);
    }
    const presets = [
      [0.88, 1300],
      [0.74, 1100],
      [0.58, 920],
      [0.44, 780],
      [0.32, 660]
    ];
    let best = null;
    for (const [q, mw] of presets) {
      const candidate = await buildIdCardPdf(q, mw);
      best = candidate;
      if (candidate.byteLength <= targetBytes) return candidate;
    }
    return best;
  }

  function makeSampleCardDataUrl(side) {
    const c = document.createElement('canvas');
    c.width = 760; c.height = 480;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 760, 480);
    if (side === 'front') {
      grad.addColorStop(0, '#eef2ff');
      grad.addColorStop(1, '#dbeafe');
    } else {
      grad.addColorStop(0, '#ecfdf5');
      grad.addColorStop(1, '#d1fae5');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 760, 480);

    ctx.fillStyle = side === 'front' ? '#4f46e5' : '#059669';
    ctx.fillRect(0, 0, 760, 68);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(side === 'front' ? 'SAMPLE IDENTITY CARD — FRONT' : 'SAMPLE IDENTITY CARD — BACK', 30, 43);

    if (side === 'front') {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(36, 108, 152, 186);
      ctx.fillStyle = '#64748b';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('PHOTO', 78, 208);

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText('Alex Sample', 224, 146);
      ctx.font = '20px sans-serif';
      ctx.fillStyle = '#334155';
      ctx.fillText('ID NO: KK-2026-00421', 224, 192);
      ctx.fillText('DOB: 01 Jan 2000', 224, 232);
      ctx.fillText('VALID THRU: 12 / 2030', 224, 272);
    } else {
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText('Address & Emergency Contact', 36, 134);
      ctx.font = '20px sans-serif';
      ctx.fillStyle = '#334155';
      ctx.fillText('42 Offline Avenue, Privacy Park', 36, 182);
      ctx.fillText('Tamil Nadu, India — 600001', 36, 218);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(36, 300, 688, 54);
      ctx.fillStyle = '#ffffff';
      ctx.font = '18px monospace';
      ctx.fillText('IDKK<<<202600421<<<<<<<<<<SAMPLE<<<<<<<<<<<', 56, 333);
    }
    return c.toDataURL('image/png');
  }

  function injectStyles() {
    if (document.getElementById('kk-idcard-style')) return;
    const style = document.createElement('style');
    style.id = 'kk-idcard-style';
    style.textContent = `
      #kk-idcard-backdrop {
        position: fixed; inset: 0; z-index: 100064;
        background: rgba(15, 23, 42, 0.64); backdrop-filter: blur(10px);
        display: none; align-items: center; justify-content: center; padding: 18px;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      }
      #kk-idcard-backdrop.open { display: flex; }
      .kk-idc-modal {
        width: min(920px, 95vw); max-height: 92vh;
        background: #ffffff; color: #0f172a; border-radius: 18px;
        box-shadow: 0 28px 80px rgba(15,23,42,0.35), 0 0 0 1px rgba(148,163,184,0.22);
        display: flex; flex-direction: column; overflow: hidden;
      }
      body.dark .kk-idc-modal, html.dark .kk-idc-modal { background: #0f172a; color: #f1f5f9; }
      .kk-idc-hdr {
        display: flex; align-items: center; justify-content: space-between; gap: 12px;
        padding: 14px 20px; border-bottom: 1px solid rgba(148,163,184,0.22);
        background: linear-gradient(135deg, rgba(16,185,129,0.08), rgba(79,70,229,0.05));
      }
      .kk-idc-hdr-left { display: flex; align-items: center; gap: 12px; }
      .kk-idc-logo {
        width: 38px; height: 38px; border-radius: 11px;
        background: linear-gradient(135deg, #059669, #0284c7); color: #fff;
        display: grid; place-items: center; font-size: 19px;
      }
      .kk-idc-hdr h2 { margin: 0; font-size: 16px; font-weight: 700; }
      .kk-idc-hdr p { margin: 2px 0 0; font-size: 12px; color: #64748b; }
      .kk-idc-close {
        width: 34px; height: 34px; border-radius: 9px;
        border: 1px solid rgba(148,163,184,0.3); background: transparent; color: inherit; font-size: 18px; cursor: pointer;
      }
      .kk-idc-body { padding: 18px 20px; overflow-y: auto; display: flex; flex-direction: column; gap: 14px; }
      .kk-idc-slots { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
      .kk-idc-slot {
        border: 2px dashed rgba(5,150,105,0.4); border-radius: 14px; padding: 14px;
        background: rgba(16,185,129,0.03); display: flex; flex-direction: column;
        align-items: center; justify-content: center; gap: 8px; min-height: 196px; text-align: center;
      }
      .kk-idc-slot img {
        max-width: 100%; max-height: 138px; border-radius: 8px;
        box-shadow: 0 6px 18px rgba(15,23,42,0.12);
      }
      .kk-idc-slot-btns { display: flex; gap: 7px; flex-wrap: wrap; justify-content: center; }
      .kk-idc-sec-btn {
        padding: 6px 11px; border-radius: 8px; border: 1px solid rgba(5,150,105,0.35);
        background: #fff; color: #059669; font-size: 11.5px; font-weight: 600; cursor: pointer;
      }
      body.dark .kk-idc-sec-btn, html.dark .kk-idc-sec-btn { background: #1e293b; color: #6ee7b7; }
      .kk-idc-controls {
        display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px;
        padding: 13px; border-radius: 13px; border: 1px solid rgba(148,163,184,0.22);
        background: rgba(248,250,252,0.72);
      }
      body.dark .kk-idc-controls, html.dark .kk-idc-controls { background: #1e293b; }
      .kk-idc-lbl { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; margin-bottom: 6px; }
      .kk-idc-chips { display: flex; gap: 6px; flex-wrap: wrap; }
      .kk-idc-chip {
        padding: 5px 10px; border-radius: 8px; font-size: 11.5px; font-weight: 600;
        border: 1px solid rgba(148,163,184,0.3); background: #fff; color: inherit; cursor: pointer;
      }
      body.dark .kk-idc-chip, html.dark .kk-idc-chip { background: #0f172a; }
      .kk-idc-chip.active { background: #059669; border-color: #059669; color: #fff; }
      .kk-idc-ftr {
        padding: 13px 20px; border-top: 1px solid rgba(148,163,184,0.22);
        display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
      }
      .kk-idc-btn {
        padding: 10px 18px; border-radius: 11px; border: none;
        background: linear-gradient(135deg, #059669, #0284c7); color: #fff;
        font-size: 13px; font-weight: 700; cursor: pointer;
      }
      .kk-idc-btn:disabled { opacity: 0.5; cursor: not-allowed; }
      .kk-idc-wm-inp {
        width: 100%; padding: 6px 9px; border-radius: 8px;
        border: 1px solid rgba(148,163,184,0.32); background: #fff; color: inherit; font-size: 12px; margin-top: 6px;
      }
      body.dark .kk-idc-wm-inp, html.dark .kk-idc-wm-inp { background: #0f172a; }
      @media (max-width: 720px) {
        .kk-idc-slots, .kk-idc-controls { grid-template-columns: 1fr; }
      }
    `;
    document.head.appendChild(style);
  }

  function ensureModal() {
    injectStyles();
    let el = document.getElementById('kk-idcard-backdrop');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'kk-idcard-backdrop';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'Kaakitham ID-Card Studio');
    el.innerHTML = `
      <div class="kk-idc-modal">
        <div class="kk-idc-hdr">
          <div class="kk-idc-hdr-left">
            <div class="kk-idc-logo">&#x1FAAA;</div>
            <div>
              <h2>ID-Card Front + Back Studio</h2>
              <p>1-Tap Aadhaar / PAN / Student ID &rarr; Single A4 PDF &middot; 0 B Uploaded</p>
            </div>
          </div>
          <button type="button" class="kk-idc-close" id="kkIdcClose">&times;</button>
        </div>
        <div class="kk-idc-body">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <span style="font-size:12px;color:#64748b;font-weight:600;">Upload or capture Front &amp; Back photos — auto-aligned to ISO card ratio.</span>
            <button type="button" class="kk-idc-sec-btn" id="kkIdcDemoBtn">&#x26A1; Load Sample ID</button>
          </div>
          <div class="kk-idc-slots">
            <div class="kk-idc-slot" id="kkIdcFrontSlot">
              <div id="kkIdcFrontPreview"><strong>FRONT SIDE</strong><div style="font-size:11.5px;color:#64748b;margin-top:4px;">Camera or gallery image</div></div>
              <div class="kk-idc-slot-btns">
                <button type="button" class="kk-idc-sec-btn" id="kkIdcFrontPick">&#x1F4C2; Upload</button>
                <button type="button" class="kk-idc-sec-btn" id="kkIdcFrontCam">&#x1F4F7; Camera</button>
              </div>
              <input type="file" id="kkIdcFrontFile" accept="image/*" style="display:none;" />
              <input type="file" id="kkIdcFrontCamInp" accept="image/*" capture="environment" style="display:none;" />
            </div>
            <div class="kk-idc-slot" id="kkIdcBackSlot">
              <div id="kkIdcBackPreview"><strong>BACK SIDE</strong><div style="font-size:11.5px;color:#64748b;margin-top:4px;">Camera or gallery image</div></div>
              <div class="kk-idc-slot-btns">
                <button type="button" class="kk-idc-sec-btn" id="kkIdcBackPick">&#x1F4C2; Upload</button>
                <button type="button" class="kk-idc-sec-btn" id="kkIdcBackCam">&#x1F4F7; Camera</button>
              </div>
              <input type="file" id="kkIdcBackFile" accept="image/*" style="display:none;" />
              <input type="file" id="kkIdcBackCamInp" accept="image/*" capture="environment" style="display:none;" />
            </div>
          </div>
          <div class="kk-idc-controls">
            <div>
              <div class="kk-idc-lbl">Cleanup Filter</div>
              <div class="kk-idc-chips" id="kkIdcFilters">
                ${Object.keys(FILTERS).map((k) => `<button type="button" class="kk-idc-chip ${k === state.filter ? 'active' : ''}" data-flt="${k}">${FILTERS[k].label}</button>`).join('')}
              </div>
            </div>
            <div>
              <div class="kk-idc-lbl">A4 Layout</div>
              <div class="kk-idc-chips" id="kkIdcLayouts">
                <button type="button" class="kk-idc-chip active" data-lay="stacked">Stacked Vertical</button>
                <button type="button" class="kk-idc-chip" data-lay="side">Side-by-Side</button>
              </div>
            </div>
            <div>
              <div class="kk-idc-lbl">Target File Size</div>
              <div class="kk-idc-chips" id="kkIdcKb">
                <button type="button" class="kk-idc-chip" data-idkb="0">Best</button>
                <button type="button" class="kk-idc-chip" data-idkb="100">100 KB</button>
                <button type="button" class="kk-idc-chip active" data-idkb="200">200 KB</button>
                <button type="button" class="kk-idc-chip" data-idkb="500">500 KB</button>
              </div>
            </div>
            <div>
              <label style="display:flex;align-items:center;justify-content:space-between;font-size:12px;font-weight:600;cursor:pointer;margin-bottom:6px;">
                <span>Dashed cut guides</span>
                <input type="checkbox" id="kkIdcGuides" checked />
              </label>
              <label style="display:flex;align-items:center;justify-content:space-between;font-size:12px;font-weight:600;cursor:pointer;">
                <span>Verification watermark</span>
                <input type="checkbox" id="kkIdcWmOn" />
              </label>
              <input type="text" id="kkIdcWmText" class="kk-idc-wm-inp" value="FOR VERIFICATION ONLY" style="display:none;" maxlength="40" />
            </div>
          </div>
        </div>
        <div class="kk-idc-ftr">
          <span id="kkIdcStatus" style="font-size:12px;color:#64748b;font-weight:600;">Add Front and/or Back image to export a single A4 PDF.</span>
          <div style="display:flex;gap:8px;align-items:center;">
            <button type="button" class="kk-idc-sec-btn" id="kkIdcToLock" style="display:none;">&#x1F510; Lock PDF</button>
            <button type="button" class="kk-idc-btn" id="kkIdcBuildBtn" disabled>&#x1F4C4; Export A4 ID PDF</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(el);
    bindEvents(el);
    return el;
  }

  function refreshPreviews() {
    const fInfo = FILTERS[state.filter] || FILTERS.original;
    const drawSlot = (id, url, label) => {
      const box = document.getElementById(id);
      if (!box) return;
      if (url) {
        box.innerHTML = `<img src="${url}" alt="${label}" style="filter:${fInfo.css};" />`;
      } else {
        box.innerHTML = `<strong>${label}</strong><div style="font-size:11.5px;color:#64748b;margin-top:4px;">Camera or gallery image</div>`;
      }
    };
    drawSlot('kkIdcFrontPreview', state.frontDataUrl, 'FRONT SIDE');
    drawSlot('kkIdcBackPreview', state.backDataUrl, 'BACK SIDE');
    const buildBtn = document.getElementById('kkIdcBuildBtn');
    if (buildBtn) buildBtn.disabled = state.building || (!state.frontDataUrl && !state.backDataUrl);
  }

  function readFileAsDataUrl(file, side) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (side === 'front') state.frontDataUrl = reader.result;
      else state.backDataUrl = reader.result;
      refreshPreviews();
      const st = document.getElementById('kkIdcStatus');
      if (st) st.textContent = `Loaded ${side.toUpperCase()} side locally.`;
    };
    reader.readAsDataURL(file);
  }

  function bindEvents(el) {
    el.addEventListener('click', (e) => { if (e.target === el) closeModal(); });
    document.getElementById('kkIdcClose').addEventListener('click', closeModal);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && state.isOpen) closeModal(); });

    const wirePick = (btnId, inpId, side) => {
      document.getElementById(btnId).addEventListener('click', () => document.getElementById(inpId).click());
      document.getElementById(inpId).addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) readFileAsDataUrl(e.target.files[0], side);
        e.target.value = '';
      });
    };
    wirePick('kkIdcFrontPick', 'kkIdcFrontFile', 'front');
    wirePick('kkIdcFrontCam', 'kkIdcFrontCamInp', 'front');
    wirePick('kkIdcBackPick', 'kkIdcBackFile', 'back');
    wirePick('kkIdcBackCam', 'kkIdcBackCamInp', 'back');

    document.getElementById('kkIdcDemoBtn').addEventListener('click', () => {
      state.frontDataUrl = makeSampleCardDataUrl('front');
      state.backDataUrl = makeSampleCardDataUrl('back');
      refreshPreviews();
      const st = document.getElementById('kkIdcStatus');
      if (st) st.textContent = 'Sample Front & Back ID loaded! Click Export A4 ID PDF.';
    });

    document.getElementById('kkIdcFilters').addEventListener('click', (e) => {
      const b = e.target.closest('[data-flt]'); if (!b) return;
      state.filter = b.getAttribute('data-flt');
      document.querySelectorAll('#kkIdcFilters .kk-idc-chip').forEach((x) => x.classList.toggle('active', x.getAttribute('data-flt') === state.filter));
      refreshPreviews();
    });

    document.getElementById('kkIdcLayouts').addEventListener('click', (e) => {
      const b = e.target.closest('[data-lay]'); if (!b) return;
      state.layout = b.getAttribute('data-lay');
      document.querySelectorAll('#kkIdcLayouts .kk-idc-chip').forEach((x) => x.classList.toggle('active', x.getAttribute('data-lay') === state.layout));
    });

    document.getElementById('kkIdcKb').addEventListener('click', (e) => {
      const b = e.target.closest('[data-idkb]'); if (!b) return;
      state.targetKb = Number(b.getAttribute('data-idkb')) || 0;
      document.querySelectorAll('#kkIdcKb .kk-idc-chip').forEach((x) => x.classList.toggle('active', Number(x.getAttribute('data-idkb')) === state.targetKb));
    });

    document.getElementById('kkIdcGuides').addEventListener('change', (e) => { state.cutGuides = e.target.checked; });
    document.getElementById('kkIdcWmOn').addEventListener('change', (e) => {
      state.wmOn = e.target.checked;
      document.getElementById('kkIdcWmText').style.display = state.wmOn ? 'block' : 'none';
    });
    document.getElementById('kkIdcWmText').addEventListener('input', (e) => { state.wmText = e.target.value; });

    document.getElementById('kkIdcBuildBtn').addEventListener('click', async () => {
      if (state.building || (!state.frontDataUrl && !state.backDataUrl)) return;
      state.building = true;
      const btn = document.getElementById('kkIdcBuildBtn');
      const st = document.getElementById('kkIdcStatus');
      btn.disabled = true;
      if (st) st.textContent = 'Building single A4 ID-Card PDF locally...';
      try {
        const bytes = await generateTargetKbIdPdf();
        const outName = `ID_Card_${state.layout}_A4.pdf`;
        const file = new File([bytes], outName, { type: 'application/pdf' });
        state.lastFile = file;
        const core = getCore();
        if (core && core.downloadFile) core.downloadFile(bytes, outName, 'application/pdf');
        else {
          const url = URL.createObjectURL(file);
          const a = document.createElement('a'); a.href = url; a.download = outName;
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 4000);
        }
        document.getElementById('kkIdcToLock').style.display = 'inline-block';
        if (st) st.textContent = `Done! Saved "${outName}" (${formatBytes(bytes.byteLength)}) locally.`;
      } catch (err) {
        if (st) st.textContent = 'Export error: ' + (err.message || err);
      } finally {
        state.building = false;
        btn.disabled = false;
      }
    });

    document.getElementById('kkIdcToLock').addEventListener('click', () => {
      if (!state.lastFile) return;
      const f = state.lastFile; closeModal();
      const core = getCore(); if (core) core.handoff(f, 'lock');
    });
  }

  function openModal(initialFiles) {
    const el = ensureModal();
    state.isOpen = true;
    el.classList.add('open');
    if (initialFiles && initialFiles[0]) readFileAsDataUrl(initialFiles[0], 'front');
    if (initialFiles && initialFiles[1]) readFileAsDataUrl(initialFiles[1], 'back');
    refreshPreviews();
  }

  function closeModal() {
    const el = document.getElementById('kk-idcard-backdrop');
    if (el) el.classList.remove('open');
    state.isOpen = false;
  }

  global.KaakithamIdCard = {
    __LOADED__: true,
    version: '1.0.0',
    open: openModal,
    close: closeModal
  };

  if (global.KaakithamCore && typeof global.KaakithamCore.registerTool === 'function') {
    global.KaakithamCore.registerTool('id-card', {
      label: 'ID-Card Front + Back Studio',
      group: 'Scanner Pro',
      open: openModal
    });
  }
})(window);