/* Kaakitham Adobe Scan–Style Document Scanner:
   Live camera + file capture, automatic document edge detection, 4-corner perspective deskew (homography),
   shadow-removing document filters (Magic Color, Clean B&W, Whiteboard, Grayscale, Original),
   multi-page batch scan queue, direct multi-page A4 PDF export, page insertion, and OCR.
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
    free: { label: 'Free Perspective Crop', ratio: null, pageSize: 'A4', orientation: 'portrait', outW: 1240, outH: 1754, wordFitW: 666 }
  };

  let modal = null;
  let stream = null;
  let cameraSessionId = 0;
  let torchOn = false;
  let facingMode = 'environment';
  let sourceImage = null;
  let rotationDeg = 0;
  // 4 independent normalized corners [NW, NE, SE, SW] in [0..1]
  let quad = [
    { x: 0.08, y: 0.08 },
    { x: 0.92, y: 0.08 },
    { x: 0.92, y: 0.92 },
    { x: 0.08, y: 0.92 }
  ];
  let previewEnhanced = false;
  let activeDrag = null;
  let batchPages = []; // [{ dataUrl, width, height, preset }]
  let tesseractLoadPromise = null;
  let steadyTimer = null;
  let prevSteadyFrame = null;
  let steadyCount = 0;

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
    '.kt-cam-card{width:min(860px,96vw);max-height:93vh;overflow-y:auto;display:flex;flex-direction:column;gap:10px;}',
    '.kt-cam-head{display:flex;align-items:center;justify-content:space-between;gap:10px;}',
    '.kt-cam-stage{position:relative;width:100%;min-height:280px;max-height:52vh;background:#090d16;border-radius:var(--radius-md);overflow:hidden;display:flex;align-items:center;justify-content:center;border:1px solid var(--border);}',
    '.kt-cam-video{width:100%;max-height:52vh;object-fit:contain;display:block;}',
    '.kt-cam-guide{position:absolute;inset:8% 18%;border:2px dashed rgba(56,189,248,0.88);border-radius:8px;box-shadow:0 0 0 9999px rgba(9,13,22,0.34);pointer-events:none;display:flex;align-items:flex-end;justify-content:center;padding-bottom:8px;}',
    '.kt-cam-guide span{font-size:0.7rem;font-weight:700;color:#fff;background:rgba(15,23,42,0.78);padding:2px 9px;border-radius:999px;}',
    '.kt-cam-crop-wrap{position:relative;display:none;max-width:100%;max-height:52vh;touch-action:none;user-select:none;-webkit-user-select:none;}',
    '.kt-cam-crop-wrap canvas{display:block;max-width:100%;max-height:50vh;border-radius:4px;}',
    '.kt-cam-controls{display:flex;flex-wrap:wrap;align-items:center;gap:8px;}',
    '.kt-cam-controls label{display:inline-flex;align-items:center;gap:6px;font-size:0.75rem;font-weight:600;color:var(--text-secondary);}',
    '.kt-cam-actions{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;padding-top:6px;border-top:1px solid var(--border);}',
    '.kt-cam-btn-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px;}',
    '.kt-cam-ocr-row{display:none;align-items:center;gap:8px;flex-wrap:wrap;background:var(--bg-subtle);padding:8px 10px;border-radius:var(--radius-sm);border:1px solid var(--border);}',
    '.kt-cam-ocr-row.open{display:flex;}',
    '.kt-cam-batch{display:none;align-items:center;gap:8px;overflow-x:auto;padding:7px 9px;background:var(--bg-subtle);border:1px solid var(--border);border-radius:var(--radius-sm);}',
    '.kt-cam-batch.open{display:flex;}',
    '.kt-cam-thumb{position:relative;flex:0 0 auto;width:54px;height:72px;border-radius:6px;overflow:hidden;border:2px solid var(--brand);background:#fff;box-shadow:0 2px 6px rgba(0,0,0,0.16);}',
    '.kt-cam-thumb img{width:100%;height:100%;object-fit:cover;display:block;}',
    '.kt-cam-thumb-num{position:absolute;left:3px;bottom:3px;background:rgba(15,23,42,0.8);color:#fff;font-size:9px;font-weight:800;padding:1px 4px;border-radius:4px;}',
    '.kt-cam-thumb-del{position:absolute;right:2px;top:2px;width:16px;height:16px;border:0;border-radius:999px;background:rgba(220,38,38,0.9);color:#fff;font-size:10px;line-height:1;cursor:pointer;display:grid;place-items:center;}',
    '.kt-cam-shutter{width:46px;height:46px;border-radius:999px;border:3px solid #fff;background:#0284c7;box-shadow:0 0 0 2px #0284c7;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;color:#fff;font-weight:800;font-size:0.75rem;}'
  ].join('');
  document.head.appendChild(style);

  /* =================== STREAM LIFECYCLE =================== */
  function stopSteadyMonitor() {
    if (steadyTimer) {
      clearInterval(steadyTimer);
      steadyTimer = null;
    }
    prevSteadyFrame = null;
    steadyCount = 0;
  }

  function startSteadyMonitor() {
    stopSteadyMonitor();
    const chk = $('ktCamAutoSteady');
    const vid = $('ktCamVideo');
    if (!chk || !chk.checked || !vid || !stream) return;

    const W = 64, H = 48;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d', { willReadFrequently: true });

    steadyTimer = setInterval(() => {
      if (!modal || !modal.classList.contains('open') || !stream || !chk.checked) {
        stopSteadyMonitor();
        return;
      }
      if (!vid.videoWidth || !vid.videoHeight || vid.style.display === 'none') return;
      ctx.drawImage(vid, 0, 0, W, H);
      const data = ctx.getImageData(0, 0, W, H).data;
      const cur = new Uint8Array(W * H);
      for (let i = 0; i < W * H; i++) {
        const p = i * 4;
        cur[i] = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
      }
      if (prevSteadyFrame) {
        let diff = 0;
        for (let i = 0; i < cur.length; i++) diff += Math.abs(cur[i] - prevSteadyFrame[i]);
        const avgDiff = diff / cur.length;
        const stEl = $('ktCamStatus');
        if (avgDiff < 5.5) {
          steadyCount++;
          if (stEl) stEl.textContent = `Hold steady... auto-capturing (${steadyCount}/4)`;
          if (steadyCount >= 4) {
            stopSteadyMonitor();
            captureVideoFrameToCrop(true);
            return;
          }
        } else {
          steadyCount = 0;
          if (stEl) stEl.textContent = 'Auto-capture active — hold camera steady over document.';
        }
      }
      prevSteadyFrame = cur;
    }, 260);
  }

  function captureVideoFrameToCrop(isAuto) {
    const vid = $('ktCamVideo');
    if (!vid || !vid.videoWidth || !vid.videoHeight) {
      if (!isAuto) notify('Camera stream not active — click Choose Photo');
      return;
    }
    const c = document.createElement('canvas');
    c.width = vid.videoWidth;
    c.height = vid.videoHeight;
    c.getContext('2d').drawImage(vid, 0, 0, c.width, c.height);
    const img = new Image();
    img.onload = () => {
      enterCropStage(img);
      if (isAuto) notify('Auto-captured steady document');
    };
    img.src = c.toDataURL('image/png');
  }

  function stopCameraStream() {
    cameraSessionId++;
    stopSteadyMonitor();
    torchOn = false;
    if (stream) {
      stream.getTracks().forEach(t => { try { t.stop(); } catch (_) {} });
      stream = null;
    }
    const vid = $('ktCamVideo');
    if (vid) vid.srcObject = null;
    const tb = $('ktCamTorchBtn');
    if (tb) { tb.hidden = true; tb.textContent = 'Flash'; }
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
    const mySession = cameraSessionId;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (status) status.textContent = 'Live camera unavailable here. Click "Take / Choose Photo" to scan an image.';
      return;
    }
    if (status) status.textContent = 'Starting camera...';
    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facingMode }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false
      });
      // Abort if modal was closed or user switched to photo import while awaiting permission
      if (mySession !== cameraSessionId || !modal || !modal.classList.contains('open')) {
        nextStream.getTracks().forEach(t => { try { t.stop(); } catch (_) {} });
        return;
      }
      stream = nextStream;
      vid.srcObject = stream;
      await vid.play().catch(() => {});
      if (mySession !== cameraSessionId || !modal || !modal.classList.contains('open')) {
        stopCameraStream();
        return;
      }
      updateGuideAspect();
      const track = stream.getVideoTracks()[0];
      const tb = $('ktCamTorchBtn');
      if (tb && track && typeof track.getCapabilities === 'function') {
        try {
          const caps = track.getCapabilities();
          tb.hidden = !(caps && caps.torch);
        } catch (_) { tb.hidden = true; }
      }
      if (status) status.textContent = 'Point camera at document — tap Shutter to capture & auto-detect corners.';
      startSteadyMonitor();
    } catch (_) {
      if (mySession === cameraSessionId && status) {
        status.textContent = 'Camera blocked or unavailable. Use "Take / Choose Photo" instead.';
      }
    }
  }

  function updateGuideAspect() {
    const guide = $('ktCamGuide');
    const presetSel = $('ktCamSizePreset');
    if (!guide || !presetSel) return;
    const p = SIZE_PRESETS[presetSel.value] || SIZE_PRESETS.a4_portrait;
    if (p.ratio && p.ratio > 1) guide.style.inset = '14% 8%';
    else if (p.ratio) guide.style.inset = '7% 22%';
    else guide.style.inset = '10% 14%';
    const badge = guide.querySelector('span');
    if (badge) badge.textContent = p.label;
  }

  /* =================== GEOMETRY, AUTO EDGE DETECTION & PERSPECTIVE WARP =================== */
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

  function fitQuadToPreset() {
    const rotC = getRotatedCanvas();
    const preset = SIZE_PRESETS[$('ktCamSizePreset').value] || SIZE_PRESETS.a4_portrait;
    if (!rotC || !preset.ratio) {
      quad = [
        { x: 0.06, y: 0.06 },
        { x: 0.94, y: 0.06 },
        { x: 0.94, y: 0.94 },
        { x: 0.06, y: 0.94 }
      ];
      return;
    }
    const imgAspect = rotC.width / Math.max(1, rotC.height);
    const normRatio = preset.ratio / imgAspect;
    let w = 0.86;
    let h = w / normRatio;
    if (h > 0.86) { h = 0.86; w = h * normRatio; }
    const x0 = Math.max(0.03, (1 - w) / 2);
    const y0 = Math.max(0.03, (1 - h) / 2);
    const x1 = Math.min(0.97, x0 + w);
    const y1 = Math.min(0.97, y0 + h);
    quad = [
      { x: x0, y: y0 },
      { x: x1, y: y0 },
      { x: x1, y: y1 },
      { x: x0, y: y1 }
    ];
  }

  // Fast Sobel-based paper boundary detection to snap 4 corners onto document edges
  function autoDetectDocumentQuad() {
    const rotC = getRotatedCanvas();
    if (!rotC) return;
    const S = 180;
    const tmp = document.createElement('canvas');
    tmp.width = S;
    tmp.height = S;
    const tctx = tmp.getContext('2d');
    tctx.drawImage(rotC, 0, 0, S, S);
    const d = tctx.getImageData(0, 0, S, S).data;
    const lum = new Float32Array(S * S);
    for (let i = 0; i < S * S; i++) {
      const p = i * 4;
      lum[i] = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
    }

    // Compute gradient energy & find bright paper-like inner bounding box
    const rowEnergy = new Float32Array(S);
    const colEnergy = new Float32Array(S);
    for (let y = 4; y < S - 4; y++) {
      for (let x = 4; x < S - 4; x++) {
        const gx = Math.abs(lum[y * S + x + 1] - lum[y * S + x - 1]);
        const gy = Math.abs(lum[(y + 1) * S + x] - lum[(y - 1) * S + x]);
        const e = gx + gy;
        if (e > 28) {
          rowEnergy[y] += e;
          colEnergy[x] += e;
        }
      }
    }

    const findPeak = (arr, start, end, fromEnd) => {
      let bestIdx = fromEnd ? end : start;
      let bestVal = 0;
      for (let i = start; i <= end; i++) {
        if (arr[i] > bestVal) { bestVal = arr[i]; bestIdx = i; }
      }
      return bestVal > 220 ? bestIdx : -1;
    };

    const top = findPeak(rowEnergy, 4, Math.floor(S * 0.4), false);
    const bot = findPeak(rowEnergy, Math.floor(S * 0.6), S - 5, true);
    const left = findPeak(colEnergy, 4, Math.floor(S * 0.4), false);
    const right = findPeak(colEnergy, Math.floor(S * 0.6), S - 5, true);

    if (top > 0 && bot > top + 30 && left > 0 && right > left + 30) {
      // Refine skewed 4-corner edges by scanning outer/inner halves independently
      const scanBandY = (xStart, xEnd, yMin, yMax) => {
        let bestY = -1, bestVal = 0;
        for (let y = yMin; y <= yMax; y++) {
          let sum = 0;
          for (let x = xStart; x < xEnd; x++) {
            const gy = Math.abs(lum[(y + 1) * S + x] - lum[(y - 1) * S + x]);
            if (gy > 24) sum += gy;
          }
          if (sum > bestVal) { bestVal = sum; bestY = y; }
        }
        return bestVal > 90 ? bestY : -1;
      };
      const scanBandX = (yStart, yEnd, xMin, xMax) => {
        let bestX = -1, bestVal = 0;
        for (let x = xMin; x <= xMax; x++) {
          let sum = 0;
          for (let y = yStart; y < yEnd; y++) {
            const gx = Math.abs(lum[y * S + x + 1] - lum[y * S + x - 1]);
            if (gx > 24) sum += gx;
          }
          if (sum > bestVal) { bestVal = sum; bestX = x; }
        }
        return bestVal > 90 ? bestX : -1;
      };
      const midX = Math.floor((left + right) / 2);
      const midY = Math.floor((top + bot) / 2);
      const clampN = v => Math.max(0.02, Math.min(0.98, v / S));

      const topL = scanBandY(left, midX, Math.max(4, top - 16), Math.min(midY - 8, top + 16));
      const topR = scanBandY(midX, right, Math.max(4, top - 16), Math.min(midY - 8, top + 16));
      const botL = scanBandY(left, midX, Math.max(midY + 8, bot - 16), Math.min(S - 5, bot + 16));
      const botR = scanBandY(midX, right, Math.max(midY + 8, bot - 16), Math.min(S - 5, bot + 16));
      const leftT = scanBandX(top, midY, Math.max(4, left - 16), Math.min(midX - 8, left + 16));
      const leftB = scanBandX(midY, bot, Math.max(4, left - 16), Math.min(midX - 8, left + 16));
      const rightT = scanBandX(top, midY, Math.max(midX + 8, right - 16), Math.min(S - 5, right + 16));
      const rightB = scanBandX(midY, bot, Math.max(midX + 8, right - 16), Math.min(S - 5, right + 16));

      quad = [
        { x: clampN(leftT > 0 ? leftT : left), y: clampN(topL > 0 ? topL : top) },
        { x: clampN(rightT > 0 ? rightT : right), y: clampN(topR > 0 ? topR : top) },
        { x: clampN(rightB > 0 ? rightB : right), y: clampN(botR > 0 ? botR : bot) },
        { x: clampN(leftB > 0 ? leftB : left), y: clampN(botL > 0 ? botL : bot) }
      ];
      notify('Auto-detected document corners');
    } else {
      fitQuadToPreset();
    }
  }

  // Solve 8x8 linear system for 3x3 homography mapping dst -> src
  function computeHomography(dst, src) {
    const A = [];
    const B = [];
    for (let i = 0; i < 4; i++) {
      const x = dst[i].x, y = dst[i].y;
      const u = src[i].x, v = src[i].y;
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
      B.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
      B.push(v);
    }
    // Gaussian elimination with partial pivoting
    const n = 8;
    for (let i = 0; i < n; i++) {
      let maxR = i;
      for (let r = i + 1; r < n; r++) {
        if (Math.abs(A[r][i]) > Math.abs(A[maxR][i])) maxR = r;
      }
      [A[i], A[maxR]] = [A[maxR], A[i]];
      [B[i], B[maxR]] = [B[maxR], B[i]];
      const piv = A[i][i] || 1e-12;
      for (let r = i + 1; r < n; r++) {
        const f = A[r][i] / piv;
        for (let c = i; c < n; c++) A[r][c] -= f * A[i][c];
        B[r] -= f * B[i];
      }
    }
    const h = new Array(9);
    for (let i = n - 1; i >= 0; i--) {
      let sum = B[i];
      for (let c = i + 1; c < n; c++) sum -= A[i][c] * h[c];
      h[i] = sum / (A[i][i] || 1e-12);
    }
    h[8] = 1;
    return h;
  }

  function warpQuadToCanvas(rotC, normQuad, outW, outH) {
    const srcW = rotC.width;
    const srcH = rotC.height;
    const safeOutW = Math.max(2, Math.round(outW));
    const safeOutH = Math.max(2, Math.round(outH));
    const out = document.createElement('canvas');
    out.width = safeOutW;
    out.height = safeOutH;
    const outCtx = out.getContext('2d');
    if (srcW < 2 || srcH < 2) {
      outCtx.drawImage(rotC, 0, 0, safeOutW, safeOutH);
      return out;
    }
    const srcPts = normQuad.map(p => ({ x: p.x * srcW, y: p.y * srcH }));
    const dstPts = [
      { x: 0, y: 0 },
      { x: safeOutW - 1, y: 0 },
      { x: safeOutW - 1, y: safeOutH - 1 },
      { x: 0, y: safeOutH - 1 }
    ];
    const H = computeHomography(dstPts, srcPts);
    const srcData = rotC.getContext('2d').getImageData(0, 0, srcW, srcH).data;
    const dstImg = outCtx.createImageData(safeOutW, safeOutH);
    const dstData = dstImg.data;

    for (let y = 0; y < safeOutH; y++) {
      for (let x = 0; x < safeOutW; x++) {
        const rawDenom = H[6] * x + H[7] * y + H[8];
        const denom = Math.abs(rawDenom) < 1e-9 ? (rawDenom < 0 ? -1e-9 : 1e-9) : rawDenom;
        const sx = (H[0] * x + H[1] * y + H[2]) / denom;
        const sy = (H[3] * x + H[4] * y + H[5]) / denom;
        const ix = Math.max(0, Math.min(srcW - 2, Math.floor(sx)));
        const iy = Math.max(0, Math.min(srcH - 2, Math.floor(sy)));
        const fx = Math.max(0, Math.min(1, sx - ix));
        const fy = Math.max(0, Math.min(1, sy - iy));
        const p00 = (iy * srcW + ix) * 4;
        const p10 = p00 + 4;
        const p01 = p00 + srcW * 4;
        const p11 = p01 + 4;
        const di = (y * safeOutW + x) * 4;
        const w00 = (1 - fx) * (1 - fy);
        const w10 = fx * (1 - fy);
        const w01 = (1 - fx) * fy;
        const w11 = fx * fy;
        dstData[di] = srcData[p00] * w00 + srcData[p10] * w10 + srcData[p01] * w01 + srcData[p11] * w11;
        dstData[di + 1] = srcData[p00 + 1] * w00 + srcData[p10 + 1] * w10 + srcData[p01 + 1] * w01 + srcData[p11 + 1] * w11;
        dstData[di + 2] = srcData[p00 + 2] * w00 + srcData[p10 + 2] * w10 + srcData[p01 + 2] * w01 + srcData[p11 + 2] * w11;
        dstData[di + 3] = 255;
      }
    }
    outCtx.putImageData(dstImg, 0, 0);
    return out;
  }

  /* =================== ADOBE SCAN SHADOW REMOVAL & FILTERS =================== */
  function applyDocumentFilter(canvas, filterMode, contrastBoost) {
    if (filterMode === 'original' && Math.abs(contrastBoost - 1) < 0.05) return;
    const w = canvas.width;
    const h = canvas.height;
    const ctx = canvas.getContext('2d');
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    const factor = contrastBoost || 1.25;

    // Fast downsampled illumination map to remove uneven desk shadows (Adobe Scan style!)
    let bgData = null;
    if (filterMode === 'magic_color' || filterMode === 'bw_scan' || filterMode === 'whiteboard') {
      const bw = Math.max(12, Math.round(w / 24));
      const bh = Math.max(12, Math.round(h / 24));
      const bgC = document.createElement('canvas');
      bgC.width = bw;
      bgC.height = bh;
      const bctx = bgC.getContext('2d');
      bctx.filter = 'blur(3px)';
      bctx.drawImage(canvas, 0, 0, bw, bh);
      const upC = document.createElement('canvas');
      upC.width = w;
      upC.height = h;
      upC.getContext('2d').drawImage(bgC, 0, 0, w, h);
      bgData = upC.getContext('2d').getImageData(0, 0, w, h).data;
    }

    for (let i = 0; i < d.length; i += 4) {
      let r = d[i];
      let g = d[i + 1];
      let b = d[i + 2];

      if (bgData) {
        const br = Math.max(65, bgData[i]);
        const bg = Math.max(65, bgData[i + 1]);
        const bb = Math.max(65, bgData[i + 2]);
        // Normalize paper illumination toward clean 248 white
        r = Math.min(255, (r / br) * 246);
        g = Math.min(255, (g / bg) * 246);
        b = Math.min(255, (b / bb) * 246);
      }

      if (filterMode === 'bw_scan') {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        let v = (lum - 132) * (factor * 1.55) + 152;
        if (v > 208) v = 255;
        else if (v < 70) v = Math.max(0, v * 0.65);
        v = Math.max(0, Math.min(255, v));
        d[i] = d[i + 1] = d[i + 2] = v;
      } else if (filterMode === 'whiteboard') {
        const maxC = Math.max(r, g, b);
        if (maxC > 195) {
          d[i] = d[i + 1] = d[i + 2] = 255;
        } else {
          d[i] = Math.max(0, Math.min(255, (r - 120) * (factor * 1.35) + 125));
          d[i + 1] = Math.max(0, Math.min(255, (g - 120) * (factor * 1.35) + 125));
          d[i + 2] = Math.max(0, Math.min(255, (b - 120) * (factor * 1.35) + 125));
        }
      } else if (filterMode === 'grayscale') {
        let lum = 0.299 * r + 0.587 * g + 0.114 * b;
        lum = Math.max(0, Math.min(255, (lum - 128) * factor + 136));
        d[i] = d[i + 1] = d[i + 2] = lum;
      } else {
        // magic_color or original+contrast
        const lift = filterMode === 'magic_color' ? 142 : 128;
        const mult = filterMode === 'magic_color' ? factor * 1.22 : factor;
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

    if (previewEnhanced) {
      const preset = SIZE_PRESETS[$('ktCamSizePreset').value] || SIZE_PRESETS.a4_portrait;
      const filterMode = $('ktCamFilter') ? $('ktCamFilter').value : 'magic_color';
      const contrast = $('ktCamContrast') ? Number($('ktCamContrast').value) || 1.25 : 1.25;
      let ratio = preset.ratio;
      if (!ratio) {
        const topW = Math.hypot((quad[1].x - quad[0].x) * rotC.width, (quad[1].y - quad[0].y) * rotC.height);
        const leftH = Math.hypot((quad[3].x - quad[0].x) * rotC.width, (quad[3].y - quad[0].y) * rotC.height);
        ratio = Math.max(0.25, Math.min(4, topW / Math.max(1, leftH)));
      }
      const prevW = ratio > 1 ? 520 : 370;
      const prevH = Math.max(120, Math.round(prevW / ratio));
      const warped = warpQuadToCanvas(rotC, quad, prevW, prevH);
      applyDocumentFilter(warped, filterMode, contrast);
      canvas.width = warped.width;
      canvas.height = warped.height;
      canvas.getContext('2d').drawImage(warped, 0, 0);
      return;
    }

    const maxW = 740;
    const maxH = 420;
    const scale = Math.min(1, maxW / rotC.width, maxH / rotC.height);
    canvas.width = Math.max(120, Math.round(rotC.width * scale));
    canvas.height = Math.max(120, Math.round(rotC.height * scale));
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(rotC, 0, 0, canvas.width, canvas.height);

    const pts = quad.map(p => ({ x: p.x * canvas.width, y: p.y * canvas.height }));

    // Dim outside polygon
    ctx.save();
    ctx.fillStyle = 'rgba(9, 13, 22, 0.54)';
    ctx.beginPath();
    ctx.rect(0, 0, canvas.width, canvas.height);
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[3].x, pts[3].y);
    ctx.lineTo(pts[2].x, pts[2].y);
    ctx.lineTo(pts[1].x, pts[1].y);
    ctx.closePath();
    ctx.fill('evenodd');
    ctx.restore();

    // Polygon border
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    pts.slice(1).forEach(p => ctx.lineTo(p.x, p.y));
    ctx.closePath();
    ctx.stroke();

    // 4 Draggable corner circles (Adobe Scan style)
    pts.forEach(p => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
      ctx.fillStyle = '#0284c7';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    });
  }

  function enterCropStage(img) {
    sourceImage = img;
    rotationDeg = 0;
    previewEnhanced = false;
    updatePreviewBtnLabel();
    stopCameraStream();
    if ($('ktCamVideo')) $('ktCamVideo').style.display = 'none';
    if ($('ktCamGuide')) $('ktCamGuide').style.display = 'none';
    $('ktCamCropWrap').style.display = 'block';
    $('ktCamLiveTools').style.display = 'none';
    $('ktCamCropTools').style.display = 'flex';
    $('ktCamOutputActions').style.display = 'flex';
    autoDetectDocumentQuad();
    renderCropPreview();
    $('ktCamStatus').textContent = 'Drag the 4 blue corners onto document corners, then click "Enhanced Preview" or export.';
  }

  function updatePreviewBtnLabel() {
    const b = $('ktCamPreviewModeBtn');
    if (b) b.textContent = previewEnhanced ? 'Adjust Corners' : 'Enhanced Preview';
  }

  function exportCroppedScanCanvas() {
    const rotC = getRotatedCanvas();
    if (!rotC) return null;
    const preset = SIZE_PRESETS[$('ktCamSizePreset').value] || SIZE_PRESETS.a4_portrait;
    const filterMode = $('ktCamFilter') ? $('ktCamFilter').value : 'magic_color';
    const contrast = $('ktCamContrast') ? Number($('ktCamContrast').value) || 1.25 : 1.25;

    let outW = preset.outW;
    let outH = preset.outH;
    if (!preset.ratio) {
      const topW = Math.hypot((quad[1].x - quad[0].x) * rotC.width, (quad[1].y - quad[0].y) * rotC.height);
      const leftH = Math.hypot((quad[3].x - quad[0].x) * rotC.width, (quad[3].y - quad[0].y) * rotC.height);
      const s = Math.min(1.5, 1240 / Math.max(topW, leftH, 100));
      outW = Math.max(160, Math.round(topW * s));
      outH = Math.max(160, Math.round(leftH * s));
    }

    const out = warpQuadToCanvas(rotC, quad, outW, outH);
    applyDocumentFilter(out, filterMode, contrast);
    return { canvas: out, preset };
  }

  /* =================== BATCH MULTI-PAGE QUEUE =================== */
  function renderBatchStrip() {
    const strip = $('ktCamBatchStrip');
    if (!strip) return;
    strip.innerHTML = '';
    strip.classList.toggle('open', batchPages.length > 0);
    if (!batchPages.length) return;
    batchPages.forEach((item, idx) => {
      const card = document.createElement('div');
      card.className = 'kt-cam-thumb';
      card.innerHTML = `<img src="${item.dataUrl}" alt="Scan ${idx + 1}" /><span class="kt-cam-thumb-num">${idx + 1}</span><button type="button" class="kt-cam-thumb-del" title="Remove">✕</button>`;
      card.querySelector('.kt-cam-thumb-del').onclick = () => {
        batchPages.splice(idx, 1);
        renderBatchStrip();
      };
      strip.appendChild(card);
    });
  }

  function addCurrentToBatchAndScanNext() {
    const res = exportCroppedScanCanvas();
    if (!res) return;
    batchPages.push({
      dataUrl: res.canvas.toDataURL('image/jpeg', 0.92),
      width: res.canvas.width,
      height: res.canvas.height,
      preset: res.preset
    });
    renderBatchStrip();
    sourceImage = null;
    startCameraStream();
    notify(`Saved Page ${batchPages.length} to scan batch — capture next page!`);
  }

  function collectAllScanItems() {
    const items = batchPages.slice();
    if (sourceImage) {
      const res = exportCroppedScanCanvas();
      if (res) {
        items.push({
          dataUrl: res.canvas.toDataURL('image/jpeg', 0.92),
          width: res.canvas.width,
          height: res.canvas.height,
          preset: res.preset
        });
      }
    }
    return items;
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
    const items = collectAllScanItems();
    if (!items.length) return;
    const firstSetup = { size: items[0].preset.pageSize || 'A4', orientation: items[0].preset.orientation || 'portrait' };
    const hadPages = Array.isArray(pages) && pages.length > 0;
    if (!ensureActiveDoc('pdf', firstSetup)) return;
    if (typeof syncAllEditablesToState === 'function') syncAllEditablesToState();

    items.forEach((it, idx) => {
      const setup = { size: it.preset.pageSize || 'A4', orientation: it.preset.orientation || 'portrait' };
      const html = `<p style="text-align:center;margin:0;"><img src="${it.dataUrl}" alt="Scanned Document" style="width:${it.preset.wordFitW}px;max-width:100%;height:auto;border-radius:4px;" /></p>`;
      if (!hadPages && idx === 0 && pages.length === 1) {
        pages[0].html = html;
        pages[0].pageSetup = { ...setup };
      } else {
        pages.push({ html, isSlide: false, theme: 'clean', drawing: null, boxes: [], pageSetup: { ...setup } });
      }
    });
    activePageIndex = pages.length - 1;
    batchPages = [];
    renderBatchStrip();
    if (typeof renderPages === 'function') renderPages();
    if (typeof pushHistorySnapshot === 'function') pushHistorySnapshot();
    if (typeof scheduleAutosave === 'function') scheduleAutosave();
    closeModal();
    notify(`Added ${items.length} scanned page${items.length === 1 ? '' : 's'} to document`);
  }

  function insertScanOnCurrentPage() {
    const res = exportCroppedScanCanvas();
    if (!res) return;
    const { canvas, preset } = res;
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    const setup = { size: preset.pageSize || 'A4', orientation: preset.orientation || 'portrait' };
    if (!ensureActiveDoc('word', setup)) return;
    const imgHtml = `<img src="${dataUrl}" alt="Scanned Document" style="width:${Math.min(540, preset.wordFitW)}px;max-width:100%;height:auto;border-radius:4px;display:block;margin:8px auto;" />`;
    if (typeof execCmd === 'function') execCmd('insertHTML', imgHtml);
    closeModal();
    notify('Inserted scanned document into active page');
  }

  function downloadScanPdf() {
    const items = collectAllScanItems();
    if (!items.length) return;
    if (!window.jspdf || typeof window.jspdf.jsPDF !== 'function') {
      return notify('jsPDF is still loading. Try again in a second.');
    }
    const { jsPDF } = window.jspdf;
    let pdf = null;
    items.forEach(it => {
      const orient = it.preset.orientation === 'landscape' ? 'l' : 'p';
      const format = it.preset.pageSize === 'Letter' ? 'letter' : 'a4';
      if (!pdf) pdf = new jsPDF({ orientation: orient, unit: 'pt', format });
      else pdf.addPage(format, orient);
      const pw = pdf.internal.pageSize.getWidth();
      const ph = pdf.internal.pageSize.getHeight();
      const ratio = Math.min(pw / it.width, ph / it.height);
      const dw = it.width * ratio;
      const dh = it.height * ratio;
      pdf.addImage(it.dataUrl, 'JPEG', (pw - dw) / 2, (ph - dh) / 2, dw, dh);
    });
    const base = ($('docTitle') && $('docTitle').value.trim()) || 'Kaakitham_Scan';
    pdf.save(`${base}_scan.pdf`);
    notify(`Saved ${items.length}-page ${items[0].preset.pageSize} PDF`);
  }

  function loadTesseract() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (tesseractLoadPromise) return tesseractLoadPromise;
    tesseractLoadPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = TESSERACT_CDN;
      s.onload = () => (window.Tesseract ? resolve(window.Tesseract) : reject(new Error('Tesseract unavailable')));
      s.onerror = () => { tesseractLoadPromise = null; reject(new Error('Failed to load OCR engine')); };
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

  /* =================== 4-CORNER POINTER EVENTS =================== */
  function setupCropPointerHandlers(canvas) {
    const getRel = (ev) => {
      const r = canvas.getBoundingClientRect();
      return {
        x: Math.max(0.01, Math.min(0.99, (ev.clientX - r.left) / Math.max(1, r.width))),
        y: Math.max(0.01, Math.min(0.99, (ev.clientY - r.top) / Math.max(1, r.height)))
      };
    };
    const hitCorner = (pt) => {
      let best = -1;
      let bestDist = 0.08;
      quad.forEach((c, idx) => {
        const d = Math.hypot(pt.x - c.x, pt.y - c.y);
        if (d < bestDist) { bestDist = d; best = idx; }
      });
      return best;
    };

    canvas.addEventListener('pointerdown', ev => {
      if (previewEnhanced) return;
      const pt = getRel(ev);
      const idx = hitCorner(pt);
      if (idx < 0) return;
      ev.preventDefault();
      canvas.setPointerCapture(ev.pointerId);
      activeDrag = { idx };
    });

    canvas.addEventListener('pointermove', ev => {
      if (previewEnhanced) { canvas.style.cursor = 'default'; return; }
      const pt = getRel(ev);
      if (!activeDrag) {
        canvas.style.cursor = hitCorner(pt) >= 0 ? 'grab' : 'default';
        return;
      }
      canvas.style.cursor = 'grabbing';
      quad[activeDrag.idx] = { x: pt.x, y: pt.y };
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
    modal.setAttribute('aria-label', 'Adobe-Style Document Scanner');

    modal.innerHTML = [
      '<div class="modal-card kt-cam-card">',
      '  <div class="kt-cam-head">',
      '    <strong>Smart Document Scanner (Auto-Crop · Deskew · Multi-Page)</strong>',
      '    <button type="button" class="tool-btn" id="ktCamClose" aria-label="Close">✕</button>',
      '  </div>',
      '  <div class="kt-cam-controls">',
      '    <label>Page Size <select class="input-sm" id="ktCamSizePreset">',
      '      <option value="a4_portrait">A4 Portrait (210 × 297 mm)</option>',
      '      <option value="a4_landscape">A4 Landscape (297 × 210 mm)</option>',
      '      <option value="letter_portrait">Letter (8.5 × 11 in)</option>',
      '      <option value="id_card">ID / Receipt Card</option>',
      '      <option value="free">Free Perspective Crop</option>',
      '    </select></label>',
      '    <label id="ktCamFilterWrap">Enhance <select class="input-sm" id="ktCamFilter">',
      '      <option value="magic_color">Auto Color (Shadow Remove)</option>',
      '      <option value="bw_scan">Crisp B&amp;W Document</option>',
      '      <option value="whiteboard">Whiteboard</option>',
      '      <option value="grayscale">Grayscale</option>',
      '      <option value="original">Original Photo</option>',
      '    </select></label>',
      '    <label>Boost <input type="range" id="ktCamContrast" min="0.8" max="2.0" step="0.05" value="1.25" style="width:74px;" /></label>',
      '  </div>',
      '  <div class="kt-cam-stage">',
      '    <video id="ktCamVideo" class="kt-cam-video" autoplay playsinline muted></video>',
      '    <div id="ktCamGuide" class="kt-cam-guide"><span>A4 Portrait (210 × 297 mm)</span></div>',
      '    <div id="ktCamCropWrap" class="kt-cam-crop-wrap"><canvas id="ktCamPreviewCanvas"></canvas></div>',
      '  </div>',
      '  <div id="ktCamBatchStrip" class="kt-cam-batch"></div>',
      '  <div id="ktCamStatus" style="font-size:0.76rem;color:var(--text-muted);">Ready to scan.</div>',
      '  <div id="ktCamOcrRow" class="kt-cam-ocr-row">',
      '    <label style="font-size:0.76rem;font-weight:600;">OCR Language <select class="input-sm" id="ktCamOcrLang">',
      '      <option value="eng">English</option><option value="tam">Tamil</option><option value="hin">Hindi</option><option value="eng+tam">English + Tamil</option><option value="eng+hin">English + Hindi</option>',
      '    </select></label>',
      '    <button type="button" class="btn btn-sm" id="ktCamRunOcrBtn">Extract Text (OCR)</button>',
      '  </div>',
      '  <div class="kt-cam-actions">',
      '    <div class="kt-cam-btn-row" id="ktCamLiveTools">',
      '      <button type="button" class="kt-cam-shutter" id="ktCamSnapBtn" title="Capture Document">SCAN</button>',
      '      <button type="button" class="btn btn-sm" id="ktCamFlipBtn">Flip Camera</button>',
      '      <button type="button" class="btn btn-sm" id="ktCamTorchBtn" hidden>Flash</button>',
      '      <button type="button" class="btn btn-sm" id="ktCamPickBtn">Choose Photo</button>',
      '      <label style="display:inline-flex;align-items:center;gap:5px;font-size:0.74rem;font-weight:600;color:var(--text-secondary);cursor:pointer;"><input type="checkbox" id="ktCamAutoSteady" /> Auto-Capture (Steady)</label>',
      '    </div>',
      '    <div class="kt-cam-btn-row" id="ktCamCropTools" style="display:none;">',
      '      <button type="button" class="btn btn-sm" id="ktCamRetakeBtn">Retake</button>',
      '      <button type="button" class="btn btn-sm" id="ktCamAutoEdgeBtn">Auto Edges</button>',
      '      <button type="button" class="btn btn-sm" id="ktCamRotateBtn">Rotate 90°</button>',
      '      <button type="button" class="btn btn-sm" id="ktCamPreviewModeBtn">Enhanced Preview</button>',
      '      <button type="button" class="btn btn-sm" id="ktCamToggleOcrBtn">OCR</button>',
      '    </div>',
      '    <div class="kt-cam-btn-row" id="ktCamOutputActions" style="display:none;">',
      '      <button type="button" class="btn btn-sm" id="ktCamNextPageBtn">+ Scan Next Page</button>',
      '      <button type="button" class="btn btn-sm" id="ktCamSavePdfBtn">Save PDF</button>',
      '      <button type="button" class="btn btn-sm" id="ktCamInsertBtn">Insert</button>',
      '      <button type="button" class="btn btn-sm btn-primary" id="ktCamAddPageBtn">Add to Doc</button>',
      '    </div>',
      '  </div>',
      '  <input type="file" id="ktCamFileInput" accept="image/*" capture="environment" hidden />',
      '</div>'
    ].join('');

    document.body.appendChild(modal);
    setupCropPointerHandlers($('ktCamPreviewCanvas'));

    $('ktCamClose').addEventListener('click', closeModal);
    modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && modal && modal.classList.contains('open')) closeModal();
    });
    window.addEventListener('pagehide', stopCameraStream);

    $('ktCamSizePreset').addEventListener('change', () => {
      updateGuideAspect();
      if (sourceImage && $('ktCamCropWrap').style.display !== 'none') renderCropPreview();
    });
    ['ktCamFilter', 'ktCamContrast'].forEach(id => {
      const el = $(id);
      if (el) el.addEventListener('input', () => { if (previewEnhanced) renderCropPreview(); });
    });

    $('ktCamSnapBtn').addEventListener('click', () => captureVideoFrameToCrop(false));
    $('ktCamAutoSteady').addEventListener('change', () => {
      if ($('ktCamAutoSteady').checked) startSteadyMonitor();
      else stopSteadyMonitor();
    });

    $('ktCamFlipBtn').addEventListener('click', () => {
      facingMode = facingMode === 'environment' ? 'user' : 'environment';
      startCameraStream();
    });

    $('ktCamTorchBtn').addEventListener('click', async () => {
      const track = stream && stream.getVideoTracks()[0];
      if (!track || typeof track.applyConstraints !== 'function') return;
      torchOn = !torchOn;
      try {
        await track.applyConstraints({ advanced: [{ torch: torchOn }] });
        $('ktCamTorchBtn').textContent = torchOn ? 'Flash On' : 'Flash';
      } catch (_) { torchOn = false; notify('Flash control unsupported on this device'); }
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
        img.onerror = () => notify('Could not decode selected image file');
        img.src = reader.result;
      };
      reader.onerror = () => notify('Could not read selected image file');
      reader.readAsDataURL(file);
    });

    $('ktCamRetakeBtn').addEventListener('click', () => {
      sourceImage = null;
      $('ktCamOcrRow').classList.remove('open');
      startCameraStream();
    });

    $('ktCamAutoEdgeBtn').addEventListener('click', () => {
      previewEnhanced = false;
      updatePreviewBtnLabel();
      autoDetectDocumentQuad();
      renderCropPreview();
    });

    $('ktCamRotateBtn').addEventListener('click', () => {
      rotationDeg = (rotationDeg + 90) % 360;
      fitQuadToPreset();
      renderCropPreview();
    });

    $('ktCamPreviewModeBtn').addEventListener('click', () => {
      previewEnhanced = !previewEnhanced;
      updatePreviewBtnLabel();
      renderCropPreview();
    });

    $('ktCamToggleOcrBtn').addEventListener('click', () => $('ktCamOcrRow').classList.toggle('open'));
    $('ktCamNextPageBtn').addEventListener('click', addCurrentToBatchAndScanNext);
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
    batchPages = [];
    renderBatchStrip();
    $('ktCamOcrRow').classList.remove('open');
    modal.classList.add('open');
    startCameraStream();
  }

  /* =================== COMMAND PALETTE WIRE =================== */
  if (typeof window.buildPaletteCommands === 'function') {
    const prevPalette = window.buildPaletteCommands;
    window.buildPaletteCommands = function () {
      prevPalette.apply(this, arguments);
      if (Array.isArray(paletteItems) && !paletteItems.some(i => i && i.label.includes('Scan Document with Camera'))) {
        paletteItems.push({
          label: 'Scan Document with Camera (Adobe Scan Style)',
          kbd: '',
          run: openCameraScanModal
        });
      }
    };
  }

  window.openKaakithamCameraScan = openCameraScanModal;
})();
