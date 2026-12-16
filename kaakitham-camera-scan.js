/* Kaakitham Camera Document Scanner: Live camera / photo capture with A4/Letter/ID interactive crop,
   document scan enhancement filters, direct PDF export, page insertion at perfect size, and OCR.
   Load before </body>:
   <script src="kaakitham-camera-scan.js"></script> */
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const TESSERACT_CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';

  const SIZE_PRESETS = {
    a4_portrait: { label: 'A4 Portrait (210 × 297 mm)', ratio: 794 / 1123, pageSize: 'A4', orientation: 'portrait', outW: 1240, outH: 1754, wordFitW: 666 },
    a4_landscape: { label: 'A4 Landscape (297 × 210 mm)', ratio: 1123 / 794, pageSize: 'A4', orientation: 'landscape', outW: 1754, outH: 1240, wordFitW: 995 },
    letter_portrait: { label: 'Letter (8.5 × 11 in)', ratio: 816 / 1056, pageSize: 'Letter', orientation: 'portrait', outW: 1275, outH: 1650, wordFitW: 688 },
    id_card: { label: 'ID / Card (85 × 54 mm)', ratio: 85 / 54, pageSize: 'A4', orientation: 'portrait', outW: 1020, outH: 648, wordFitW: 360 },
    free: { label: 'Free Crop (Original Aspect)', ratio: null, pageSize: 'A4', orientation: 'portrait', outW: 1240, outH: 1754, wordFitW: 666 }
  };

  let modal = null;
  let stream = null;
  let facingMode = 'environment';
  let sourceImage = null; // HTMLImageElement of captured/loaded photo
  let rotationDeg = 0;
  let cropRect = { x: 0.08, y: 0.08, w: 0.84, h: 0.84 }; // normalized [0..1] in rotated image coordinates
  let activeDrag = null;
  let tesseractLoadPromise = null;

  function notify(msg) {
    if (typeof showToast === 'function') showToast(msg);
  }

  function escapeStr(s) {
    if (typeof escapeHtml === 'function') return escapeHtml(s);
    return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  /* =================== STYLES =================== */
  const style = document.createElement('style');
  style.textContent = [
    '.kt-cam-card{width:min(820px,96vw);max-height:92vh;overflow-y:auto;display:flex;flex-direction:column;gap:12px;}',
    '.kt-cam-head{display:flex;align-items:center;justify-content:space-between;gap:10px;}',
    '.kt-cam-stage{position:relative;width:100%;min-height:290px;max-height:54vh;background:#0f172a;border-radius:var(--radius-md);overflow:hidden;display:flex;align-items:center;justify-content:center;border:1px solid var(--border);}',
    '.kt-cam-video{width:100%;max-height:54vh;object-fit:contain;display:block;}',
    '.kt-cam-guide{position:absolute;inset:8% 18%;border:2px dashed rgba(255,255,255,0.82);border-radius:6px;box-shadow:0 0 0 9999px rgba(15,23,42,0.28);pointer-events:none;display:flex;align-items:flex-end;justify-content:center;padding-bottom:8px;}',
    '.kt-cam-guide span{font-size:0.7rem;font-weight:700;color:#fff;background:rgba(15,23,42,0.68);padding:2px 8px;border-radius:999px;}',
    '.kt-cam-crop-wrap{position:relative;display:none;max-width:100%;max-height:54vh;touch-action:none;user-select:none;-webkit-user-select:none;}',
    '.kt-cam-crop-wrap canvas{display:block;max-width:100%;max-height:52vh;}',
    '.kt-cam-controls{display:flex;flex-wrap:wrap;align-items:center;gap:8px;}',
    '.kt-cam-controls label{display:inline-flex;align-items:center;gap:6px;font-size:0.76rem;font-weight:600;color:var(--text-secondary);}',
    '.kt-cam-actions{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;padding-top:4px;border-top:1px solid var(--border);}',
    '.kt-cam-btn-row{display:flex;flex-wrap:wrap;align-items:center;gap:7px;}',
    '.kt-cam-ocr-row{display:none;align-items:center;gap:8px;flex-wrap:wrap;background:var(--bg-subtle);padding:8px 10px;border-radius:var(--radius-sm);border:1px solid var(--border);}',
    '.kt-cam-ocr-row.open{display:flex;}'
  ].join('');
  document.head.appendChild(style);

  /* =================== STREAM LIFECYCLE =================== */
  function stopCameraStream() {
    if (stream) {
      stream.getTracks().forEach(t => { try { t.stop(); } catch (_) {} });
      stream = null;
    }
    const vid = $('ktCamVideo');
    if (vid) vid.srcObject = null;
  }

  async function startCameraStream() {
    const vid = $('ktCamVideo');
    const guide = $('ktCamGuide');
    const status = $('ktCamStatus');
    const cropWrap = $('ktCamCropWrap');
    if (!vid) return;

    if (cropWrap) cropWrap.style.display = 'none';
    vid.style.display = 'block';
    if (guide) guide.style.display = 'flex';
    $('ktCamLiveTools').style.display = 'flex';
    $('ktCamCropTools').style.display = 'none';
    $('ktCamOutputActions').style.display = 'none';

    stopCameraStream();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (status) status.textContent = 'Live webcam unavailable in this context. Use "Take / Choose Photo" below.';
      return;
    }
    if (status) status.textContent = 'Starting camera...';
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facingMode }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false
      });
      vid.srcObject = stream;
      await vid.play().catch(() => {});
      updateGuideAspect();
      if (status) status.textContent = 'Align document inside the frame and capture.';
    } catch (err) {
      if (status) status.textContent = 'Camera permission denied or unavailable. Use "Take / Choose Photo" instead.';
    }
  }

  function updateGuideAspect() {
    const guide = $('ktCamGuide');
    const presetSel = $('ktCamSizePreset');
    if (!guide || !presetSel) return;
    const p = SIZE_PRESETS[presetSel.value] || SIZE_PRESETS.a4_portrait;
    if (p.ratio && p.ratio > 1) {
      guide.style.inset = '14% 8%';
    } else if (p.ratio) {
      guide.style.inset = '7% 22%';
    } else {
      guide.style.inset = '10% 14%';
    }
    const badge = guide.querySelector('span');
    if (badge) badge.textContent = p.label;
  }

  /* =================== IMAGE RENDERING & FILTERS =================== */
  function getRotatedCanvas() {
    if (!sourceImage) return null;
    const rot = ((rotationDeg % 360) + 360) % 360;
    const sw = sourceImage.naturalWidth || sourceImage.width;
    const sh = sourceImage.naturalHeight || sourceImage.height;
    const swap = rot === 90 || rot === 270;
    const c = document.createElement('canvas');
    c.width = swap ? sh : sw;
    c.height = swap ? sw : sh;
    const ctx = c.getContext('2d');
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.drawImage(sourceImage, -sw / 2, -sh / 2, sw, sh);
    return c;
  }

  function fitCropRectToPreset() {
    const rotC = getRotatedCanvas();
    const preset = SIZE_PRESETS[$('ktCamSizePreset').value] || SIZE_PRESETS.a4_portrait;
    if (!rotC || !preset.ratio) {
      cropRect = { x: 0.05, y: 0.05, w: 0.9, h: 0.9 };
      return;
    }
    const imgAspect = rotC.width / Math.max(1, rotC.height);
    // normalized w/h such that (w * imgW) / (h * imgH) = targetRatio => w / h = targetRatio / imgAspect
    const normRatio = preset.ratio / imgAspect;
    let w = 0.88;
    let h = w / normRatio;
    if (h > 0.88) {
      h = 0.88;
      w = h * normRatio;
    }
    cropRect = {
      x: Math.max(0.02, (1 - w) / 2),
      y: Math.max(0.02, (1 - h) / 2),
      w: Math.min(0.96, w),
      h: Math.min(0.96, h)
    };
  }

  function clampCropRect(r) {
    const w = Math.max(0.12, Math.min(1, r.w));
    const h = Math.max(0.12, Math.min(1, r.h));
    const x = Math.max(0, Math.min(1 - w, r.x));
    const y = Math.max(0, Math.min(1 - h, r.y));
    return { x, y, w, h };
  }

  function applyDocumentFilter(canvas, filterMode, contrastBoost) {
    if (filterMode === 'original' && Math.abs(contrastBoost - 1) < 0.05) return;
    const ctx = canvas.getContext('2d');
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imgData.data;
    const factor = contrastBoost || 1.25;

    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      if (filterMode === 'bw_scan') {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        // Boost paper background cleanly toward white while keeping ink dark & legible
        let v = (lum - 128) * (factor * 1.45) + 148;
        if (v > 205) v = 255;
        else if (v < 65) v = Math.max(0, v * 0.65);
        v = Math.max(0, Math.min(255, v));
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
      } else if (filterMode === 'grayscale') {
        let lum = 0.299 * r + 0.587 * g + 0.114 * b;
        lum = Math.max(0, Math.min(255, (lum - 128) * factor + 134));
        d[i] = lum;
        d[i + 1] = lum;
        d[i + 2] = lum;
      } else {
        // magic_color or original+contrast
        const lift = filterMode === 'magic_color' ? 142 : 128;
        const mult = filterMode === 'magic_color' ? factor * 1.25 : factor;
        d[i] = Math.max(0, Math.min(255, (r - 128) * mult + lift));
        d[i + 1] = Math.max(0, Math.min(255, (g - 128) * mult + lift));
        d[i + 2] = Math.max(0, Math.min(255, (b - 128) * mult + lift));
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }

  function renderCropPreview() {
    const wrap = $('ktCamCropWrap');
    const canvas = $('ktCamPreviewCanvas');
    const rotC = getRotatedCanvas();
    if (!wrap || !canvas || !rotC) return;

    const maxW = 740;
    const maxH = 420;
    const scale = Math.min(1, maxW / rotC.width, maxH / rotC.height);
    canvas.width = Math.max(120, Math.round(rotC.width * scale));
    canvas.height = Math.max(120, Math.round(rotC.height * scale));
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(rotC, 0, 0, canvas.width, canvas.height);

    // Dim area outside crop box
    const cx = cropRect.x * canvas.width;
    const cy = cropRect.y * canvas.height;
    const cw = cropRect.w * canvas.width;
    const ch = cropRect.h * canvas.height;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.48)';
    ctx.fillRect(0, 0, canvas.width, cy);
    ctx.fillRect(0, cy + ch, canvas.width, canvas.height - (cy + ch));
    ctx.fillRect(0, cy, cx, ch);
    ctx.fillRect(cx + cw, cy, canvas.width - (cx + cw), ch);

    // Crisp crop border & rule-of-thirds guides
    ctx.strokeStyle = '#6366f1';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx, cy, cw, ch);

    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx + cw / 3, cy); ctx.lineTo(cx + cw / 3, cy + ch);
    ctx.moveTo(cx + (2 * cw) / 3, cy); ctx.lineTo(cx + (2 * cw) / 3, cy + ch);
    ctx.moveTo(cx, cy + ch / 3); ctx.lineTo(cx + cw, cy + ch / 3);
    ctx.moveTo(cx, cy + (2 * ch) / 3); ctx.lineTo(cx + cw, cy + (2 * ch) / 3);
    ctx.stroke();

    // 4 Corner handles
    const corners = [
      [cx, cy],
      [cx + cw, cy],
      [cx, cy + ch],
      [cx + cw, cy + ch]
    ];
    corners.forEach(([hx, hy]) => {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#4f46e5';
      ctx.lineWidth = 2;
      ctx.fillRect(hx - 6, hy - 6, 12, 12);
      ctx.strokeRect(hx - 6, hy - 6, 12, 12);
    });
  }

  function enterCropStage(img) {
    sourceImage = img;
    rotationDeg = 0;
    stopCameraStream();
    if ($('ktCamVideo')) $('ktCamVideo').style.display = 'none';
    if ($('ktCamGuide')) $('ktCamGuide').style.display = 'none';
    $('ktCamCropWrap').style.display = 'block';
    $('ktCamLiveTools').style.display = 'none';
    $('ktCamCropTools').style.display = 'flex';
    $('ktCamOutputActions').style.display = 'flex';
    fitCropRectToPreset();
    renderCropPreview();
    const preset = SIZE_PRESETS[$('ktCamSizePreset').value] || SIZE_PRESETS.a4_portrait;
    $('ktCamStatus').textContent = `Drag corners to adjust crop. Output sized cleanly to ${preset.label}.`;
  }

  function exportCroppedScanCanvas() {
    const rotC = getRotatedCanvas();
    if (!rotC) return null;
    const preset = SIZE_PRESETS[$('ktCamSizePreset').value] || SIZE_PRESETS.a4_portrait;
    const filterMode = $('ktCamFilter') ? $('ktCamFilter').value : 'magic_color';
    const contrast = $('ktCamContrast') ? Number($('ktCamContrast').value) || 1.25 : 1.25;

    const sx = Math.round(cropRect.x * rotC.width);
    const sy = Math.round(cropRect.y * rotC.height);
    const sw = Math.max(24, Math.round(cropRect.w * rotC.width));
    const sh = Math.max(24, Math.round(cropRect.h * rotC.height));

    let outW = preset.outW;
    let outH = preset.outH;
    if (!preset.ratio) {
      const s = Math.min(1.5, 1240 / Math.max(sw, sh));
      outW = Math.max(120, Math.round(sw * s));
      outH = Math.max(120, Math.round(sh * s));
    }

    const out = document.createElement('canvas');
    out.width = outW;
    out.height = outH;
    const octx = out.getContext('2d');
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, outW, outH);
    octx.drawImage(rotC, sx, sy, sw, sh, 0, 0, outW, outH);
    applyDocumentFilter(out, filterMode, contrast);
    return { canvas: out, preset };
  }

  /* =================== OUTPUT HANDLERS =================== */
  function ensureActiveDoc(targetType, setup) {
    if (typeof pages === 'undefined' || !Array.isArray(pages)) return false;
    if (pages.length === 0) {
      if (typeof createNewDocument === 'function') {
        createNewDocument(targetType || 'word');
        if (setup && pages[0] && !pages[0].isSlide) pages[0].pageSetup = { ...setup };
        return true;
      }
      return false;
    }
    if (typeof viewMode !== 'undefined' && viewMode !== 'editor' && typeof setViewMode === 'function') {
      setViewMode('editor');
    }
    return true;
  }

  function addScanAsNewPage() {
    const res = exportCroppedScanCanvas();
    if (!res) return;
    const { canvas, preset } = res;
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    const setup = { size: preset.pageSize || 'A4', orientation: preset.orientation || 'portrait' };

    const hadPages = Array.isArray(pages) && pages.length > 0;
    if (!ensureActiveDoc('pdf', setup)) return;
    if (typeof syncAllEditablesToState === 'function') syncAllEditablesToState();

    const html = `<p style="text-align:center;margin:0;"><img src="${dataUrl}" alt="Scanned Document" style="width:${preset.wordFitW}px;max-width:100%;height:auto;border-radius:4px;" /></p>`;
    if (!hadPages && pages.length === 1) {
      pages[0].html = html;
      pages[0].pageSetup = { ...setup };
      activePageIndex = 0;
    } else {
      pages.push({
        html,
        isSlide: false,
        theme: 'clean',
        drawing: null,
        boxes: [],
        pageSetup: { ...setup }
      });
      activePageIndex = pages.length - 1;
    }

    if (typeof renderPages === 'function') renderPages();
    if (typeof pushHistorySnapshot === 'function') pushHistorySnapshot();
    if (typeof scheduleAutosave === 'function') scheduleAutosave();
    closeModal();
    notify(`Added scanned ${setup.size} ${setup.orientation} page`);
  }

  function insertScanOnCurrentPage() {
    const res = exportCroppedScanCanvas();
    if (!res) return;
    const { canvas, preset } = res;
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    const setup = { size: preset.pageSize || 'A4', orientation: preset.orientation || 'portrait' };
    if (!ensureActiveDoc('word', setup)) return;

    const imgHtml = `<img src="${dataUrl}" alt="Scanned Document" style="width:${Math.min(540, preset.wordFitW)}px;max-width:100%;height:auto;border-radius:4px;display:block;margin:8px auto;" />`;
    if (typeof execCmd === 'function') {
      execCmd('insertHTML', imgHtml);
    }
    closeModal();
    notify('Inserted scanned document into active page');
  }

  function downloadScanPdf() {
    const res = exportCroppedScanCanvas();
    if (!res) return;
    if (!window.jspdf || typeof window.jspdf.jsPDF !== 'function') {
      return notify('jsPDF is still loading. Try again in a second.');
    }
    const { canvas, preset } = res;
    const { jsPDF } = window.jspdf;
    const orient = preset.orientation === 'landscape' ? 'l' : 'p';
    const format = preset.pageSize === 'Letter' ? 'letter' : 'a4';
    const pdf = new jsPDF({ orientation: orient, unit: 'pt', format });
    const pw = pdf.internal.pageSize.getWidth();
    const ph = pdf.internal.pageSize.getHeight();
    const ratio = Math.min(pw / canvas.width, ph / canvas.height);
    const dw = canvas.width * ratio;
    const dh = canvas.height * ratio;
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', (pw - dw) / 2, (ph - dh) / 2, dw, dh);
    const base = ($('docTitle') && $('docTitle').value.trim()) || 'Kaakitham_Scan';
    pdf.save(`${base}_scan.pdf`);
    notify(`Saved ${preset.pageSize} scan PDF`);
  }

  function loadTesseract() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (tesseractLoadPromise) return tesseractLoadPromise;
    tesseractLoadPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = TESSERACT_CDN;
      s.onload = () => (window.Tesseract ? resolve(window.Tesseract) : reject(new Error('Tesseract unavailable')));
      s.onerror = () => {
        tesseractLoadPromise = null;
        reject(new Error('Failed to load OCR engine'));
      };
      document.head.appendChild(s);
    });
    return tesseractLoadPromise;
  }

  async function runOcrOnScan() {
    const res = exportCroppedScanCanvas();
    if (!res) return;
    const status = $('ktCamStatus');
    const langSel = $('ktCamOcrLang');
    const lang = (langSel && langSel.value) || 'eng';
    if (status) status.textContent = `Loading OCR (${lang})...`;
    try {
      const Tesseract = await loadTesseract();
      const result = await Tesseract.recognize(res.canvas, lang, {
        logger: m => {
          if (status && m && m.status) {
            const pct = Number.isFinite(m.progress) ? ` (${Math.round(m.progress * 100)}%)` : '';
            status.textContent = `OCR: ${m.status}${pct}`;
          }
        }
      });
      const text = (result && result.data && result.data.text || '').trim();
      if (!text) {
        if (status) status.textContent = 'No readable text detected in this crop.';
        return notify('No readable text detected');
      }
      if (!ensureActiveDoc('word', { size: res.preset.pageSize || 'A4', orientation: res.preset.orientation || 'portrait' })) return;
      const html = text.split(/\n{2,}/).map(p => `<p>${escapeStr(p).replace(/\n/g, '<br>')}</p>`).join('');
      if (typeof execCmd === 'function') execCmd('insertHTML', html);
      closeModal();
      notify('Extracted scanned text into document');
    } catch (err) {
      if (status) status.textContent = err && err.message ? err.message : 'OCR failed.';
      notify('OCR failed');
    }
  }

  /* =================== INTERACTIVE CROP POINTER EVENTS =================== */
  function setupCropPointerHandlers(canvas) {
    const getRel = (ev) => {
      const r = canvas.getBoundingClientRect();
      return {
        x: Math.max(0, Math.min(1, (ev.clientX - r.left) / Math.max(1, r.width))),
        y: Math.max(0, Math.min(1, (ev.clientY - r.top) / Math.max(1, r.height)))
      };
    };
    const hitCorner = (pt) => {
      const tol = 0.06;
      const pts = [
        ['nw', cropRect.x, cropRect.y],
        ['ne', cropRect.x + cropRect.w, cropRect.y],
        ['sw', cropRect.x, cropRect.y + cropRect.h],
        ['se', cropRect.x + cropRect.w, cropRect.y + cropRect.h]
      ];
      for (const [name, cx, cy] of pts) {
        if (Math.abs(pt.x - cx) <= tol && Math.abs(pt.y - cy) <= tol) return name;
      }
      if (pt.x >= cropRect.x && pt.x <= cropRect.x + cropRect.w && pt.y >= cropRect.y && pt.y <= cropRect.y + cropRect.h) {
        return 'move';
      }
      return null;
    };

    canvas.addEventListener('pointerdown', ev => {
      const pt = getRel(ev);
      const mode = hitCorner(pt);
      if (!mode) return;
      ev.preventDefault();
      canvas.setPointerCapture(ev.pointerId);
      activeDrag = { mode, startPt: pt, orig: { ...cropRect } };
    });

    canvas.addEventListener('pointermove', ev => {
      const pt = getRel(ev);
      if (!activeDrag) {
        const hover = hitCorner(pt);
        canvas.style.cursor = hover === 'move' ? 'move' : (hover === 'nw' || hover === 'se' ? 'nwse-resize' : (hover ? 'nesw-resize' : 'default'));
        return;
      }
      const dx = pt.x - activeDrag.startPt.x;
      const dy = pt.y - activeDrag.startPt.y;
      const o = activeDrag.orig;
      let next = { ...o };
      if (activeDrag.mode === 'move') {
        next.x = o.x + dx;
        next.y = o.y + dy;
      } else {
        if (activeDrag.mode.includes('w')) { next.x = o.x + dx; next.w = o.w - dx; }
        if (activeDrag.mode.includes('e')) { next.w = o.w + dx; }
        if (activeDrag.mode.includes('n')) { next.y = o.y + dy; next.h = o.h - dy; }
        if (activeDrag.mode.includes('s')) { next.h = o.h + dy; }
        const preset = SIZE_PRESETS[$('ktCamSizePreset').value] || SIZE_PRESETS.a4_portrait;
        const rotC = getRotatedCanvas();
        if (preset.ratio && rotC) {
          const normRatio = preset.ratio / (rotC.width / Math.max(1, rotC.height));
          next.h = Math.max(0.12, next.w / normRatio);
          if (activeDrag.mode.includes('n')) next.y = o.y + o.h - next.h;
        }
      }
      cropRect = clampCropRect(next);
      renderCropPreview();
    });

    const endDrag = () => { activeDrag = null; };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
  }

  /* =================== MODAL SETUP =================== */
  function ensureModal() {
    if (modal) return modal;
    modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.id = 'cameraScanModal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Camera Document Scanner');

    modal.innerHTML = [
      '<div class="modal-card kt-cam-card">',
      '  <div class="kt-cam-head">',
      '    <strong>Camera Document Scanner (Perfect A4 Size)</strong>',
      '    <button type="button" class="tool-btn" id="ktCamClose" aria-label="Close">✕</button>',
      '  </div>',
      '  <div class="kt-cam-controls">',
      '    <label>Page Size <select class="input-sm" id="ktCamSizePreset">',
      '      <option value="a4_portrait">A4 Portrait (210 × 297 mm)</option>',
      '      <option value="a4_landscape">A4 Landscape (297 × 210 mm)</option>',
      '      <option value="letter_portrait">Letter (8.5 × 11 in)</option>',
      '      <option value="id_card">ID / Receipt Card</option>',
      '      <option value="free">Free Crop</option>',
      '    </select></label>',
      '    <label id="ktCamFilterWrap">Scan Filter <select class="input-sm" id="ktCamFilter">',
      '      <option value="magic_color">Magic Color Scan</option>',
      '      <option value="bw_scan">Crisp B&amp;W Document</option>',
      '      <option value="grayscale">Grayscale</option>',
      '      <option value="original">Original Photo</option>',
      '    </select></label>',
      '    <label>Boost <input type="range" id="ktCamContrast" min="0.8" max="2.0" step="0.05" value="1.25" style="width:76px;" /></label>',
      '  </div>',
      '  <div class="kt-cam-stage">',
      '    <video id="ktCamVideo" class="kt-cam-video" autoplay playsinline muted></video>',
      '    <div id="ktCamGuide" class="kt-cam-guide"><span>A4 Portrait (210 × 297 mm)</span></div>',
      '    <div id="ktCamCropWrap" class="kt-cam-crop-wrap"><canvas id="ktCamPreviewCanvas"></canvas></div>',
      '  </div>',
      '  <div id="ktCamStatus" style="font-size:0.76rem;color:var(--text-muted);">Ready to scan.</div>',
      '  <div id="ktCamOcrRow" class="kt-cam-ocr-row">',
      '    <label style="font-size:0.76rem;font-weight:600;">OCR Language <select class="input-sm" id="ktCamOcrLang">',
      '      <option value="eng">English</option><option value="tam">Tamil</option><option value="hin">Hindi</option><option value="eng+tam">English + Tamil</option><option value="eng+hin">English + Hindi</option>',
      '    </select></label>',
      '    <button type="button" class="btn btn-sm" id="ktCamRunOcrBtn">Extract Text (OCR)</button>',
      '  </div>',
      '  <div class="kt-cam-actions">',
      '    <div class="kt-cam-btn-row" id="ktCamLiveTools">',
      '      <button type="button" class="btn btn-primary" id="ktCamSnapBtn">Capture Photo</button>',
      '      <button type="button" class="btn" id="ktCamFlipBtn">Switch Camera</button>',
      '      <button type="button" class="btn" id="ktCamPickBtn">Take / Choose Photo</button>',
      '    </div>',
      '    <div class="kt-cam-btn-row" id="ktCamCropTools" style="display:none;">',
      '      <button type="button" class="btn btn-sm" id="ktCamRetakeBtn">Retake</button>',
      '      <button type="button" class="btn btn-sm" id="ktCamRotateBtn">Rotate 90°</button>',
      '      <button type="button" class="btn btn-sm" id="ktCamFitBtn">Reset Frame</button>',
      '      <button type="button" class="btn btn-sm" id="ktCamToggleOcrBtn">OCR Options</button>',
      '    </div>',
      '    <div class="kt-cam-btn-row" id="ktCamOutputActions" style="display:none;">',
      '      <button type="button" class="btn" id="ktCamSavePdfBtn">Save A4 PDF</button>',
      '      <button type="button" class="btn" id="ktCamInsertBtn">Insert on Page</button>',
      '      <button type="button" class="btn btn-primary" id="ktCamAddPageBtn">Add as A4 Page</button>',
      '    </div>',
      '  </div>',
      '  <input type="file" id="ktCamFileInput" accept="image/*" capture="environment" hidden />',
      '</div>'
    ].join('');

    document.body.appendChild(modal);
    setupCropPointerHandlers($('ktCamPreviewCanvas'));

    $('ktCamClose').addEventListener('click', closeModal);
    modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });

    $('ktCamSizePreset').addEventListener('change', () => {
      updateGuideAspect();
      if (sourceImage && $('ktCamCropWrap').style.display !== 'none') {
        fitCropRectToPreset();
        renderCropPreview();
      }
    });

    $('ktCamSnapBtn').addEventListener('click', () => {
      const vid = $('ktCamVideo');
      if (!vid || !vid.videoWidth || !vid.videoHeight) {
        return notify('Camera stream not active — click Take / Choose Photo');
      }
      const c = document.createElement('canvas');
      c.width = vid.videoWidth;
      c.height = vid.videoHeight;
      c.getContext('2d').drawImage(vid, 0, 0, c.width, c.height);
      const img = new Image();
      img.onload = () => enterCropStage(img);
      img.src = c.toDataURL('image/png');
    });

    $('ktCamFlipBtn').addEventListener('click', () => {
      facingMode = facingMode === 'environment' ? 'user' : 'environment';
      startCameraStream();
    });

    $('ktCamPickBtn').addEventListener('click', () => $('ktCamFileInput').click());
    $('ktCamFileInput').addEventListener('change', e => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => enterCropStage(img);
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });

    $('ktCamRetakeBtn').addEventListener('click', () => {
      sourceImage = null;
      $('ktCamOcrRow').classList.remove('open');
      startCameraStream();
    });

    $('ktCamRotateBtn').addEventListener('click', () => {
      rotationDeg = (rotationDeg + 90) % 360;
      fitCropRectToPreset();
      renderCropPreview();
    });

    $('ktCamFitBtn').addEventListener('click', () => {
      fitCropRectToPreset();
      renderCropPreview();
    });

    $('ktCamToggleOcrBtn').addEventListener('click', () => {
      $('ktCamOcrRow').classList.toggle('open');
    });

    $('ktCamAddPageBtn').addEventListener('click', addScanAsNewPage);
    $('ktCamInsertBtn').addEventListener('click', insertScanOnCurrentPage);
    $('ktCamSavePdfBtn').addEventListener('click', downloadScanPdf);
    $('ktCamRunOcrBtn').addEventListener('click', runOcrOnScan);

    return modal;
  }

  function closeModal() {
    stopCameraStream();
    if (modal) modal.classList.remove('open');
  }

  function openCameraScanModal() {
    ensureModal();
    sourceImage = null;
    $('ktCamOcrRow').classList.remove('open');
    modal.classList.add('open');
    startCameraStream();
  }

  /* =================== COMMAND PALETTE & SIDEBAR WIRE =================== */
  if (typeof window.buildPaletteCommands === 'function') {
    const prevPalette = window.buildPaletteCommands;
    window.buildPaletteCommands = function () {
      prevPalette.apply(this, arguments);
      if (!paletteItems.some(i => i && i.label.includes('Camera Document Scanner'))) {
        paletteItems.push({
          label: 'Scan Document with Camera (Perfect A4 Size)',
          kbd: '',
          run: openCameraScanModal
        });
      }
    };
  }

  window.openKaakithamCameraScan = openCameraScanModal;
})();
