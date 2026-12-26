/*!
 * Kaakitham Adobe-Style Smart Document Scanner Pro (kaakitham-adobe-scanner.js v2.0)
 * Offline-first full-screen mobile & desktop document scanner inspired by Adobe Scan:
 *   - Foreground-vs-Background Color+Edge Segmentation (locks tightly onto documents/cards even on patterned surfaces!)
 *   - Full-screen dark viewfinder with Scan | AI Mode toggle (Summarize / Ask AI) + Document/Whiteboard/Book/ID Card modes
 *   - Smooth auto-capture stability lock ("Looking for document" -> "Capturing... hold steady")
 *   - Precision 8-handle Crop & Straighten editor + 2.5x Circular Magnifier Loupe with Crosshair
 *   - True 4-point Projective Homography warp + 5 natural filters (cached warp = instant filter switching!)
 *   - Multi-page batch ("+ Keep scanning"), Delete page, Rotate 90deg, Retake, Add to Doc, and offline Save PDF
 */
(function (global) {
  'use strict';

  if (global.__kaakithamAdobeScannerLoaded) return;
  global.__kaakithamAdobeScannerLoaded = true;

  const MODES = ['Whiteboard', 'Book', 'Document', 'ID Card'];
  const FILTERS = [
    { id: 'auto', label: 'Auto Color' },
    { id: 'original', label: 'Original' },
    { id: 'clean', label: 'Clean Doc' },
    { id: 'gray', label: 'Grayscale' },
    { id: 'bw', label: 'B&W Crisp' }
  ];

  // =========================================================================
  // 1. CSS INJECTION
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('kk-as-style')) return;
    const style = document.createElement('style');
    style.id = 'kk-as-style';
    style.textContent = `
      #kk-adobe-scan-ov {
        position: fixed;
        inset: 0;
        z-index: 100050;
        background: #0b0d12;
        color: #f8fafc;
        display: flex;
        flex-direction: column;
        width: 100vw;
        height: var(--kk-vh, 100dvh);
        font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
        user-select: none;
        -webkit-user-select: none;
        overflow: hidden;
      }
      .kk-as-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: calc(10px + env(safe-area-inset-top, 0px)) 14px 10px 14px;
        background: rgba(11, 13, 18, 0.94);
        border-bottom: 1px solid rgba(255, 255, 255, 0.08);
        gap: 8px;
        flex-shrink: 0;
      }
      .kk-as-title {
        font-size: 14.5px;
        font-weight: 700;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        flex: 1;
        text-align: center;
      }
      .kk-as-icon-btn {
        width: 38px;
        height: 38px;
        border-radius: 50%;
        border: 1px solid rgba(255, 255, 255, 0.16);
        background: rgba(255, 255, 255, 0.08);
        color: #fff;
        font-size: 16px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        flex-shrink: 0;
      }
      .kk-as-icon-btn.active { background: #2563eb; border-color: #60a5fa; }
      .kk-as-stage {
        position: relative;
        flex: 1 1 auto;
        width: 100%;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
        background: #06080c;
        touch-action: none;
      }
      .kk-as-stage video { width: 100%; height: 100%; object-fit: cover; }
      .kk-as-stage canvas.kk-as-overlay {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
      }
      .kk-as-stage canvas.kk-as-interactive {
        max-width: 100%;
        max-height: 100%;
        touch-action: none;
        display: block;
      }
      .kk-as-status-pill {
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        background: rgba(15, 23, 42, 0.84);
        color: #f8fafc;
        padding: 8px 16px;
        border-radius: 999px;
        font-size: 13px;
        font-weight: 600;
        border: 1px solid rgba(255, 255, 255, 0.16);
        pointer-events: none;
        white-space: nowrap;
      }
      .kk-as-seg-wrap {
        position: absolute;
        bottom: 14px;
        left: 50%;
        transform: translateX(-50%);
        display: inline-flex;
        background: rgba(15, 23, 42, 0.85);
        border: 1px solid rgba(255, 255, 255, 0.15);
        border-radius: 999px;
        padding: 3px;
        gap: 2px;
        z-index: 12;
      }
      .kk-as-seg-btn {
        padding: 6px 16px;
        border-radius: 999px;
        border: none;
        background: transparent;
        color: #cbd5e1;
        font-size: 12.5px;
        font-weight: 700;
        cursor: pointer;
      }
      .kk-as-seg-btn.active {
        background: #2563eb;
        color: #ffffff;
      }
      .kk-as-loupe {
        position: absolute;
        top: 14px;
        left: 14px;
        width: 118px;
        height: 118px;
        border-radius: 50%;
        border: 3px solid #3b82f6;
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.65);
        display: none;
        pointer-events: none;
        z-index: 20;
        background: #000;
      }
      .kk-as-loupe.right { left: auto; right: 14px; }
      .kk-as-modes {
        display: flex;
        align-items: center;
        justify-content: flex-start;
        gap: 6px;
        padding: 8px 14px 4px 14px;
        background: #0b0d12;
        overflow-x: auto;
        scrollbar-width: none;
        flex-shrink: 0;
      }
      @media (min-width: 440px) { .kk-as-modes { justify-content: center; } }
      .kk-as-modes::-webkit-scrollbar { display: none; }
      .kk-as-mode-pill {
        padding: 6px 12px;
        border-radius: 999px;
        border: none;
        background: transparent;
        color: #94a3b8;
        font-size: 12.5px;
        font-weight: 700;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .kk-as-mode-pill.active { background: rgba(59, 130, 246, 0.22); color: #60a5fa; }
      .kk-as-cam-bar {
        display: flex;
        align-items: center;
        justify-content: space-around;
        padding: 10px 16px calc(14px + env(safe-area-inset-bottom, 0px)) 16px;
        background: #0b0d12;
        flex-shrink: 0;
      }
      .kk-as-shutter-wrap {
        position: relative;
        width: 72px;
        height: 72px;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
      }
      .kk-as-shutter-ring {
        position: absolute;
        inset: 0;
        width: 72px;
        height: 72px;
        transform: rotate(-90deg);
      }
      .kk-as-shutter-core {
        width: 54px;
        height: 54px;
        border-radius: 50%;
        background: #ffffff;
        border: 3px solid #0b0d12;
        transition: transform 0.12s ease;
      }
      .kk-as-shutter-wrap:active .kk-as-shutter-core { transform: scale(0.9); }
      .kk-as-batch-thumb {
        position: relative;
        width: 44px;
        height: 52px;
        border-radius: 8px;
        border: 2px solid rgba(255, 255, 255, 0.3);
        background: rgba(255, 255, 255, 0.08);
        overflow: hidden;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .kk-as-batch-thumb img { width: 100%; height: 100%; object-fit: cover; }
      .kk-as-batch-badge {
        position: absolute;
        top: -5px;
        right: -5px;
        min-width: 20px;
        height: 20px;
        border-radius: 999px;
        background: #2563eb;
        color: #fff;
        font-size: 11px;
        font-weight: 800;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 0 5px;
      }
      .kk-as-subbar {
        display: flex;
        align-items: center;
        justify-content: flex-start;
        gap: 8px;
        padding: 10px 14px 6px 14px;
        background: #0f131b;
        overflow-x: auto;
        -webkit-overflow-scrolling: touch;
        scrollbar-width: none;
        flex-shrink: 0;
      }
      @media (min-width: 540px) { .kk-as-subbar { justify-content: center; } }
      .kk-as-subbar::-webkit-scrollbar { display: none; }
      .kk-as-chip {
        padding: 8px 13px;
        border-radius: 10px;
        border: 1px solid rgba(255, 255, 255, 0.16);
        background: rgba(255, 255, 255, 0.08);
        color: #f8fafc;
        font-size: 12.5px;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .kk-as-chip.active { background: #2563eb; border-color: #60a5fa; }
      .kk-as-bottom-actions {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 10px 12px calc(14px + env(safe-area-inset-bottom, 0px)) 12px;
        background: #0b0d12;
        border-top: 1px solid rgba(255, 255, 255, 0.08);
        flex-shrink: 0;
      }
      .kk-as-btn {
        padding: 10px 14px;
        border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.22);
        background: rgba(255, 255, 255, 0.08);
        color: #f8fafc;
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
        white-space: nowrap;
      }
      .kk-as-btn.primary { background: #2563eb; border-color: #3b82f6; color: #ffffff; }
      .kk-as-tool-strip {
        display: flex;
        align-items: center;
        justify-content: space-around;
        gap: 4px;
        padding: 8px 8px 4px 8px;
        background: #0f131b;
        border-top: 1px solid rgba(255, 255, 255, 0.08);
        flex-shrink: 0;
        overflow-x: auto;
      }
      .kk-as-tool-btn {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 3px;
        padding: 6px 8px;
        border-radius: 10px;
        border: none;
        background: transparent;
        color: #cbd5e1;
        font-size: 11px;
        font-weight: 600;
        cursor: pointer;
        min-width: 54px;
        flex-shrink: 0;
      }
      .kk-as-tool-btn span.ico { font-size: 17px; line-height: 1; }
    `;
    document.head.appendChild(style);
  }

  // =========================================================================
  // 2. FOREGROUND-SEGMENTED DOCUMENT DETECTOR (LOCKS ONTO ACTUAL DOCUMENT!)
  //    Ignores patterned bedsheets/tables by contrasting against outer border
  // =========================================================================
  const detCanvas = document.createElement('canvas');
  const detCtx = detCanvas.getContext('2d', { willReadFrequently: true });

  function detectDocumentQuad(srcCanvas) {
    const W = 120;
    const scale = W / srcCanvas.width;
    const H = Math.max(64, Math.round(srcCanvas.height * scale));
    if (detCanvas.width !== W || detCanvas.height !== H) {
      detCanvas.width = W;
      detCanvas.height = H;
    }
    detCtx.drawImage(srcCanvas, 0, 0, W, H);
    const data = detCtx.getImageData(0, 0, W, H).data;

    // 1. Sample outer border ring (6% margin) to model background color (e.g. bedsheet/desk)
    let bgR = 0, bgG = 0, bgB = 0, bgCnt = 0;
    const bx = Math.max(3, Math.round(W * 0.06));
    const by = Math.max(3, Math.round(H * 0.06));
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (x < bx || x >= W - bx || y < by || y >= H - by) {
          const p = (y * W + x) * 4;
          bgR += data[p]; bgG += data[p + 1]; bgB += data[p + 2];
          bgCnt++;
        }
      }
    }
    bgR /= bgCnt; bgG /= bgCnt; bgB /= bgCnt;

    // Compute border color variance (high on patterned bedsheets)
    let bgVar = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (x < bx || x >= W - bx || y < by || y >= H - by) {
          const p = (y * W + x) * 4;
          const dr = data[p] - bgR, dg = data[p + 1] - bgG, db = data[p + 2] - bgB;
          bgVar += Math.abs(dr) + Math.abs(dg) + Math.abs(db);
        }
      }
    }
    const bgSpread = bgVar / bgCnt;
    // Dynamic foreground contrast threshold
    const colorThresh = Math.max(58, Math.min(165, bgSpread * 1.75 + 28));

    // 2. Build foreground binary mask inside safe inner region
    const mask = new Uint8Array(W * H);
    const padX = Math.round(W * 0.05);
    const padY = Math.round(H * 0.05);
    for (let y = padY; y < H - padY; y++) {
      for (let x = padX; x < W - padX; x++) {
        const p = (y * W + x) * 4;
        const r = data[p], g = data[p + 1], b = data[p + 2];
        const sat = Math.max(r, g, b) - Math.min(r, g, b);
        const bgSat = Math.max(bgR, bgG, bgB) - Math.min(bgR, bgG, bgB);
        const dist = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB) + Math.abs(sat - bgSat) * 0.85;
        if (dist > colorThresh) mask[y * W + x] = 1;
      }
    }

    // 3. Find largest center-weighted connected component via fast BFS
    const visited = new Uint8Array(W * H);
    let bestScore = 0;
    let bestPixels = null;
    const queue = new Int32Array(W * H);
    const cx0 = W * 0.5, cy0 = H * 0.5;

    for (let y = padY; y < H - padY; y++) {
      for (let x = padX; x < W - padX; x++) {
        const start = y * W + x;
        if (!mask[start] || visited[start]) continue;

        let head = 0, tail = 0;
        queue[tail++] = start;
        visited[start] = 1;
        let sumX = 0, sumY = 0;
        const comp = [];

        while (head < tail) {
          const cur = queue[head++];
          const cx = cur % W;
          const cy = (cur - cx) / W;
          comp.push(cur);
          sumX += cx;
          sumY += cy;

          const n1 = cur - 1, n2 = cur + 1, n3 = cur - W, n4 = cur + W;
          if (cx > padX && mask[n1] && !visited[n1]) { visited[n1] = 1; queue[tail++] = n1; }
          if (cx < W - padX - 1 && mask[n2] && !visited[n2]) { visited[n2] = 1; queue[tail++] = n2; }
          if (cy > padY && mask[n3] && !visited[n3]) { visited[n3] = 1; queue[tail++] = n3; }
          if (cy < H - padY - 1 && mask[n4] && !visited[n4]) { visited[n4] = 1; queue[tail++] = n4; }
        }

        const areaFrac = comp.length / (W * H);
        if (areaFrac < 0.045 || areaFrac > 0.88) continue;

        const meanX = sumX / comp.length;
        const meanY = sumY / comp.length;
        const centerDist = Math.hypot((meanX - cx0) / W, (meanY - cy0) / H);
        // Prefer large, centered objects (like a document/card held in view)
        const score = areaFrac * Math.max(0.25, 1.25 - centerDist * 1.4);
        if (score > bestScore) {
          bestScore = score;
          bestPixels = comp;
        }
      }
    }

    const fallback = [
      { x: 0.16, y: 0.18 },
      { x: 0.84, y: 0.18 },
      { x: 0.84, y: 0.82 },
      { x: 0.16, y: 0.82 }
    ];

    if (!bestPixels) return { found: false, pts: fallback };

    // 4. Extract tight 4 corners from the winning foreground object
    let tl = null, tr = null, br = null, bl = null;
    let minSum = Infinity, maxSum = -Infinity, minDiff = Infinity, maxDiff = -Infinity;
    for (let i = 0; i < bestPixels.length; i++) {
      const idx = bestPixels[i];
      const x = idx % W;
      const y = (idx - x) / W;
      const s = x + y;
      const d = x - y;
      if (s < minSum) { minSum = s; tl = { x, y }; }
      if (s > maxSum) { maxSum = s; br = { x, y }; }
      if (d > maxDiff) { maxDiff = d; tr = { x, y }; }
      if (d < minDiff) { minDiff = d; bl = { x, y }; }
    }

    const pts = [
      { x: tl.x / W, y: tl.y / H },
      { x: tr.x / W, y: tr.y / H },
      { x: br.x / W, y: br.y / H },
      { x: bl.x / W, y: bl.y / H }
    ];
    return { found: true, pts };
  }

  function solveHomography(srcPts, dstPts) {
    const A = [], B = [];
    for (let i = 0; i < 4; i++) {
      const dx = dstPts[i].x, dy = dstPts[i].y, sx = srcPts[i].x, sy = srcPts[i].y;
      A.push([dx, dy, 1, 0, 0, 0, -sx * dx, -sx * dy]); B.push(sx);
      A.push([0, 0, 0, dx, dy, 1, -sy * dx, -sy * dy]); B.push(sy);
    }
    const n = 8;
    for (let i = 0; i < n; i++) {
      let maxRow = i;
      for (let k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[maxRow][i])) maxRow = k;
      [A[i], A[maxRow]] = [A[maxRow], A[i]];
      [B[i], B[maxRow]] = [B[maxRow], B[i]];
      const piv = A[i][i] || 1e-12;
      for (let j = i; j < n; j++) A[i][j] /= piv;
      B[i] /= piv;
      for (let k = 0; k < n; k++) {
        if (k === i) continue;
        const f = A[k][i];
        for (let j = i; j < n; j++) A[k][j] -= f * A[i][j];
        B[k] -= f * B[i];
      }
    }
    return [B[0], B[1], B[2], B[3], B[4], B[5], B[6], B[7], 1];
  }

  function warpPerspective(srcCanvas, normPts) {
    const sw = srcCanvas.width, sh = srcCanvas.height;
    const srcPts = normPts.map((p) => ({ x: p.x * sw, y: p.y * sh }));
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    let outW = Math.round(Math.max(dist(srcPts[0], srcPts[1]), dist(srcPts[3], srcPts[2])));
    let outH = Math.round(Math.max(dist(srcPts[0], srcPts[3]), dist(srcPts[1], srcPts[2])));
    const maxDim = 1280;
    if (Math.max(outW, outH) > maxDim) {
      const r = maxDim / Math.max(outW, outH);
      outW = Math.round(outW * r);
      outH = Math.round(outH * r);
    }
    outW = Math.max(240, outW);
    outH = Math.max(240, outH);

    const H = solveHomography(srcPts, [{ x: 0, y: 0 }, { x: outW, y: 0 }, { x: outW, y: outH }, { x: 0, y: outH }]);
    const sData = srcCanvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, sw, sh).data;
    const out = document.createElement('canvas');
    out.width = outW; out.height = outH;
    const oCtx = out.getContext('2d');
    const oImg = oCtx.createImageData(outW, outH);
    const oData = oImg.data;

    for (let y = 0; y < outH; y++) {
      for (let x = 0; x < outW; x++) {
        const w = H[6] * x + H[7] * y + 1;
        const sx = (H[0] * x + H[1] * y + H[2]) / w;
        const sy = (H[3] * x + H[4] * y + H[5]) / w;
        const x0 = Math.floor(sx), y0 = Math.floor(sy);
        const oi = (y * outW + x) * 4;
        if (x0 >= 0 && x0 < sw - 1 && y0 >= 0 && y0 < sh - 1) {
          const fx = sx - x0, fy = sy - y0;
          const i00 = (y0 * sw + x0) * 4, i10 = i00 + 4, i01 = i00 + sw * 4, i11 = i01 + 4;
          for (let c = 0; c < 3; c++) {
            const top = sData[i00 + c] * (1 - fx) + sData[i10 + c] * fx;
            const bot = sData[i01 + c] * (1 - fx) + sData[i11 + c] * fx;
            oData[oi + c] = Math.round(top * (1 - fy) + bot * fy);
          }
          oData[oi + 3] = 255;
        } else {
          oData[oi] = oData[oi + 1] = oData[oi + 2] = 255;
          oData[oi + 3] = 255;
        }
      }
    }
    oCtx.putImageData(oImg, 0, 0);
    return out;
  }

  function applyFilter(srcCanvas, filterId) {
    const out = document.createElement('canvas');
    out.width = srcCanvas.width; out.height = srcCanvas.height;
    const ctx = out.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(srcCanvas, 0, 0);
    if (filterId === 'original') return out;

    const img = ctx.getImageData(0, 0, out.width, out.height);
    const d = img.data, len = d.length;

    if (filterId === 'gray') {
      for (let i = 0; i < len; i += 4) {
        const g = Math.min(255, Math.max(0, Math.round((0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2] - 128) * 1.18 + 134)));
        d[i] = d[i + 1] = d[i + 2] = g;
      }
    } else if (filterId === 'bw') {
      let sum = 0;
      for (let i = 0; i < len; i += 4) sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const cut = Math.max(90, Math.min(185, (sum / (len / 4)) * 0.88));
      for (let i = 0; i < len; i += 4) {
        const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        d[i] = d[i + 1] = d[i + 2] = g > cut ? 255 : Math.max(0, Math.round(g * 0.35));
      }
    } else if (filterId === 'clean') {
      for (let i = 0; i < len; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
        const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
        if (lum > 165 && sat < 0.22) {
          const boost = Math.min(1, (lum - 165) / 65);
          d[i] = Math.round(r + (255 - r) * boost);
          d[i + 1] = Math.round(g + (255 - g) * boost);
          d[i + 2] = Math.round(b + (255 - b) * boost);
        } else {
          d[i] = Math.min(255, Math.max(0, Math.round((r - 128) * 1.18 + 132)));
          d[i + 1] = Math.min(255, Math.max(0, Math.round((g - 128) * 1.18 + 132)));
          d[i + 2] = Math.min(255, Math.max(0, Math.round((b - 128) * 1.18 + 132)));
        }
      }
    } else {
      for (let i = 0; i < len; i += 4) {
        for (let c = 0; c < 3; c++) {
          let v = Math.pow(d[i + c] / 255, 0.92);
          v = (v - 0.5) * 1.14 + 0.52;
          d[i + c] = Math.min(255, Math.max(0, Math.round(v * 255)));
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    return out;
  }

  function rotateCanvas90(srcCanvas) {
    const out = document.createElement('canvas');
    out.width = srcCanvas.height; out.height = srcCanvas.width;
    const ctx = out.getContext('2d');
    ctx.translate(out.width / 2, out.height / 2);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(srcCanvas, -srcCanvas.width / 2, -srcCanvas.height / 2);
    return out;
  }

  async function exportPagesToPdf(scanPages) {
    const filename = `Kaakitham_Scan_${new Date().toISOString().slice(0, 10)}.pdf`;
    if (global.PDFLib && global.PDFLib.PDFDocument) {
      const pdfDoc = await global.PDFLib.PDFDocument.create();
      for (const pg of scanPages) {
        const bytes = await (await fetch(pg.rendered.toDataURL('image/jpeg', 0.90))).arrayBuffer();
        const img = await pdfDoc.embedJpg(bytes);
        const isLand = pg.rendered.width > pg.rendered.height;
        const pw = isLand ? 841.89 : 595.28, ph = isLand ? 595.28 : 841.89;
        const page = pdfDoc.addPage([pw, ph]);
        const r = Math.min((pw - 24) / img.width, (ph - 24) / img.height);
        page.drawImage(img, { x: (pw - img.width * r) / 2, y: (ph - img.height * r) / 2, width: img.width * r, height: img.height * r });
      }
      triggerDownload(new Blob([await pdfDoc.save()], { type: 'application/pdf' }), filename);
      return;
    }
    const JsPDF = (global.jspdf && global.jspdf.jsPDF) || global.jsPDF;
    if (JsPDF) {
      const first = scanPages[0].rendered;
      const doc = new JsPDF({ orientation: first.width > first.height ? 'l' : 'p', unit: 'pt', format: 'a4' });
      scanPages.forEach((pg, idx) => {
        const isLand = pg.rendered.width > pg.rendered.height;
        if (idx > 0) doc.addPage('a4', isLand ? 'l' : 'p');
        const pw = doc.internal.pageSize.getWidth(), ph = doc.internal.pageSize.getHeight();
        const r = Math.min((pw - 24) / pg.rendered.width, (ph - 24) / pg.rendered.height);
        doc.addImage(pg.rendered.toDataURL('image/jpeg', 0.90), 'JPEG', (pw - pg.rendered.width * r) / 2, (ph - pg.rendered.height * r) / 2, pg.rendered.width * r, pg.rendered.height * r);
      });
      doc.save(filename);
      return;
    }
    triggerDownload(await new Promise((res) => scanPages[0].rendered.toBlob(res, 'image/jpeg', 0.92)), filename.replace('.pdf', '.jpg'));
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1000);
  }

  // =========================================================================
  // 3. UI CONTROLLER
  // =========================================================================
  let ov = null, stream = null, detectTimer = null;
  let facingMode = 'environment', torchOn = false, autoCapture = true;
  let activeMode = 'Document', scanTab = 'scan'; // 'scan' | 'ai'
  let pages = [], activePageIdx = -1, view = 'camera';
  let smoothPts = null, stableFrames = 0;

  function stopCamera() {
    if (detectTimer) { clearTimeout(detectTimer); detectTimer = null; }
    if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
    torchOn = false;
  }

  function close() {
    stopCamera();
    if (ov) { ov.remove(); ov = null; }
  }

  
  function handleBack() {
    if (!ov) return false;
    if (view === "crop") {
      if (pages.length > 0 && pages[activePageIdx] && pages[activePageIdx].rendered) {
        view = "review";
      } else {
        view = "camera";
      }
      renderView();
      return true;
    }
    if (view === "review") {
      view = "camera";
      renderView();
      return true;
    }
    close();
    return true;
  }

  function open() {
    injectStyles();
    close();
    pages = []; activePageIdx = -1; view = 'camera'; smoothPts = null; stableFrames = 0;
    ov = document.createElement('div');
    ov.id = 'kk-adobe-scan-ov';
    document.body.appendChild(ov);
    renderView();
  }

  function renderView() {
    if (!ov) return;
    stopCamera();
    if (view === 'camera') renderCameraView();
    else if (view === 'crop') renderCropView();
    else renderReviewView();
  }

  async function renderCameraView() {
    const todayStr = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    ov.innerHTML = `
      <div class="kk-as-top">
        <button type="button" class="kk-as-icon-btn" id="kkAsClose" title="Close">\u2715</button>
        <div class="kk-as-title">Kaakitham Scan ${todayStr}</div>
        <button type="button" class="kk-as-icon-btn" id="kkAsFlash" title="Flash / Torch">\u26A1</button>
        <button type="button" class="kk-as-icon-btn" id="kkAsFlip" title="Flip Camera">\u21C4</button>
      </div>
      <div class="kk-as-stage" id="kkAsCamStage">
        <video id="kkAsVideo" playsinline autoplay muted></video>
        <canvas class="kk-as-overlay" id="kkAsDetectCanvas"></canvas>
        <div class="kk-as-status-pill" id="kkAsStatus">Starting camera...</div>
        <div class="kk-as-seg-wrap">
          <button type="button" class="kk-as-seg-btn ${scanTab === 'scan' ? 'active' : ''}" data-tab="scan">Scan</button>
          <button type="button" class="kk-as-seg-btn ${scanTab === 'ai' ? 'active' : ''}" data-tab="ai">\u2728 AI Mode</button>
        </div>
      </div>
      <div class="kk-as-modes" id="kkAsModes">
        ${scanTab === 'ai'
          ? `<button type="button" class="kk-as-mode-pill active" data-ai="summarize">Summarize</button><button type="button" class="kk-as-mode-pill" data-ai="ask">Ask AI</button>`
          : MODES.map((m) => `<button type="button" class="kk-as-mode-pill ${m === activeMode ? 'active' : ''}" data-mode="${m}">${m}</button>`).join('')}
      </div>
      <div class="kk-as-cam-bar">
        <button type="button" class="kk-as-icon-btn" id="kkAsGallery" title="Import Photo">\u{1F5BC}</button>
        <button type="button" class="kk-as-icon-btn ${autoCapture ? 'active' : ''}" id="kkAsAutoBtn" title="Toggle Auto-Capture" style="font-size:11px;font-weight:800;">AUTO</button>
        <div class="kk-as-shutter-wrap" id="kkAsShutter" title="Capture">
          <svg class="kk-as-shutter-ring" viewBox="0 0 72 72">
            <circle cx="36" cy="36" r="32" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="4"/>
            <circle id="kkAsProgCircle" cx="36" cy="36" r="32" fill="none" stroke="#3b82f6" stroke-width="4" stroke-linecap="round" stroke-dasharray="201" stroke-dashoffset="201"/>
          </svg>
          <div class="kk-as-shutter-core"></div>
        </div>
        <div class="kk-as-batch-thumb" id="kkAsBatchBtn" title="Review Scanned Pages">
          ${pages.length ? `<img src="${pages[pages.length - 1].rendered.toDataURL('image/jpeg', 0.6)}" /><span class="kk-as-batch-badge">${pages.length}</span>` : `<span style="font-size:11px;color:#94a3b8;">0</span>`}
        </div>
        <input type="file" id="kkAsFileIn" accept="image/*" hidden />
      </div>
    `;

    ov.querySelector('#kkAsClose').onclick = close;
    ov.querySelector('#kkAsFlip').onclick = () => { facingMode = facingMode === 'environment' ? 'user' : 'environment'; renderCameraView(); };
    ov.querySelector('#kkAsAutoBtn').onclick = (e) => { autoCapture = !autoCapture; e.currentTarget.classList.toggle('active', autoCapture); stableFrames = 0; setShutterProgress(0); };
    ov.querySelectorAll('.kk-as-seg-btn').forEach((b) => {
      b.onclick = () => { scanTab = b.dataset.tab; renderCameraView(); };
    });
    ov.querySelector('#kkAsModes').onclick = (e) => {
      const btn = e.target.closest('[data-mode], [data-ai]');
      if (!btn) return;
      if (btn.dataset.mode) activeMode = btn.dataset.mode;
      ov.querySelectorAll('.kk-as-mode-pill').forEach((b) => b.classList.toggle('active', b === btn));
    };

    const fileIn = ov.querySelector('#kkAsFileIn');
    ov.querySelector('#kkAsGallery').onclick = () => fileIn.click();
    fileIn.onchange = () => {
      const f = fileIn.files && fileIn.files[0];
      if (!f) return;
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        const r = Math.min(1, 1600 / Math.max(img.width, img.height));
        c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        handleCapturedCanvas(c);
        URL.revokeObjectURL(img.src);
      };
      img.src = URL.createObjectURL(f);
    };

    ov.querySelector('#kkAsBatchBtn').onclick = () => {
      if (!pages.length) return;
      activePageIdx = pages.length - 1;
      view = 'review';
      renderView();
    };

    const video = ov.querySelector('#kkAsVideo');
    const overlay = ov.querySelector('#kkAsDetectCanvas');
    const statusEl = ov.querySelector('#kkAsStatus');
    const flashBtn = ov.querySelector('#kkAsFlash');

    const setShutterProgress = (frac) => {
      const c = ov && ov.querySelector('#kkAsProgCircle');
      if (c) c.style.strokeDashoffset = String(Math.round(201 * (1 - Math.max(0, Math.min(1, frac)))));
    };

    const captureNow = () => {
      if (!video.videoWidth || !video.videoHeight) return;
      const c = document.createElement('canvas');
      c.width = video.videoWidth; c.height = video.videoHeight;
      c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
      handleCapturedCanvas(c, smoothPts ? smoothPts.map((p) => ({ ...p })) : null);
    };
    ov.querySelector('#kkAsShutter').onclick = captureNow;

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facingMode }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false
      });
      video.srcObject = stream;
      await video.play();
      statusEl.textContent = 'Looking for document';

      const track = stream.getVideoTracks()[0];
      flashBtn.onclick = async () => {
        if (!track || !track.applyConstraints) return;
        try {
          torchOn = !torchOn;
          await track.applyConstraints({ advanced: [{ torch: torchOn }] });
          flashBtn.classList.toggle('active', torchOn);
        } catch (_) { torchOn = false; flashBtn.classList.remove('active'); }
      };

      const probe = document.createElement('canvas');
      const runDetectStep = () => {
        detectTimer = null;
        if (!ov || view !== 'camera') return;
        if (video.videoWidth) {
          const rect = overlay.getBoundingClientRect();
          if (overlay.width !== Math.round(rect.width) || overlay.height !== Math.round(rect.height)) {
            overlay.width = Math.round(rect.width); overlay.height = Math.round(rect.height);
          }
          probe.width = 240;
          probe.height = Math.round(240 * (video.videoHeight / video.videoWidth));
          probe.getContext('2d').drawImage(video, 0, 0, probe.width, probe.height);

          const res = detectDocumentQuad(probe);
          const oCtx = overlay.getContext('2d');
          oCtx.clearRect(0, 0, overlay.width, overlay.height);

          if (res.found) {
            if (!smoothPts) {
              smoothPts = res.pts;
            } else {
              let maxMove = 0;
              for (let i = 0; i < 4; i++) {
                maxMove = Math.max(maxMove, Math.hypot(res.pts[i].x - smoothPts[i].x, res.pts[i].y - smoothPts[i].y));
                smoothPts[i].x = smoothPts[i].x * 0.72 + res.pts[i].x * 0.28;
                smoothPts[i].y = smoothPts[i].y * 0.72 + res.pts[i].y * 0.28;
              }
              if (maxMove < 0.065) stableFrames++;
              else stableFrames = Math.max(0, stableFrames - 1);
            }

            const vAspect = video.videoWidth / video.videoHeight;
            const oAspect = overlay.width / overlay.height;
            let drawW = overlay.width, drawH = overlay.height, offX = 0, offY = 0;
            if (vAspect > oAspect) { drawW = overlay.height * vAspect; offX = (overlay.width - drawW) / 2; }
            else { drawH = overlay.width / vAspect; offY = (overlay.height - drawH) / 2; }

            const mapped = smoothPts.map((p) => ({ x: offX + p.x * drawW, y: offY + p.y * drawH }));
            oCtx.beginPath();
            oCtx.moveTo(mapped[0].x, mapped[0].y);
            for (let i = 1; i < 4; i++) oCtx.lineTo(mapped[i].x, mapped[i].y);
            oCtx.closePath();
            oCtx.fillStyle = 'rgba(59, 130, 246, 0.14)';
            oCtx.fill();
            oCtx.lineWidth = 2.5;
            oCtx.strokeStyle = '#3b82f6';
            oCtx.stroke();

            mapped.forEach((p) => {
              oCtx.beginPath();
              oCtx.arc(p.x, p.y, 10, 0, Math.PI * 2);
              oCtx.fillStyle = stableFrames >= 2 ? '#2563eb' : 'rgba(59, 130, 246, 0.5)';
              oCtx.fill();
              oCtx.lineWidth = 2.5;
              oCtx.strokeStyle = '#ffffff';
              oCtx.stroke();
            });

            if (autoCapture && stableFrames >= 2) {
              const prog = Math.min(1, (stableFrames - 1) / 4);
              setShutterProgress(prog);
              statusEl.textContent = 'Capturing... hold steady';
              if (prog >= 1) {
                stableFrames = 0;
                setShutterProgress(0);
                captureNow();
                return;
              }
            } else {
              setShutterProgress(0);
              statusEl.textContent = 'Looking for document';
            }
          } else {
            smoothPts = null; stableFrames = 0; setShutterProgress(0);
            statusEl.textContent = 'Looking for document';
          }
        }
        if (ov && view === 'camera') detectTimer = setTimeout(runDetectStep, 250);
      };
      detectTimer = setTimeout(runDetectStep, 250);
    } catch (_) {
      statusEl.textContent = 'Camera unavailable — tap Gallery (\u{1F5BC}) to scan a photo';
    }
  }

  function handleCapturedCanvas(rawCanvas, initialPts) {
    const pts = initialPts || detectDocumentQuad(rawCanvas).pts;
    const defaultFilter = activeMode === 'Whiteboard' ? 'clean' : 'auto';
    const warped = warpPerspective(rawCanvas, pts);
    const rendered = applyFilter(warped, defaultFilter);
    const pageObj = { rawCanvas, pts, filter: defaultFilter, rotation: 0, warped, rendered };

    if (activePageIdx >= 0 && activePageIdx < pages.length && pages[activePageIdx].__retake) {
      pages[activePageIdx] = pageObj;
    } else {
      pages.push(pageObj);
      activePageIdx = pages.length - 1;
    }

    // If auto-captured cleanly with detected quad, jump straight to Review (Adobe Scan flow!), else Crop
    view = initialPts ? 'review' : 'crop';
    renderView();
  }

  function renderCropView() {
    const pg = pages[activePageIdx];
    if (!pg) { view = 'camera'; renderView(); return; }

    ov.innerHTML = `
      <div class="kk-as-top">
        <button type="button" class="kk-as-icon-btn" id="kkAsCropBack" title="Back">\u2190</button>
        <div class="kk-as-title">Adjust Borders (Page ${activePageIdx + 1})</div>
        <button type="button" class="kk-as-icon-btn" id="kkAsCropClose" title="Close">\u2715</button>
      </div>
      <div class="kk-as-stage" id="kkAsCropStage">
        <canvas class="kk-as-interactive" id="kkAsCropCanvas"></canvas>
        <canvas class="kk-as-loupe" id="kkAsLoupe" width="118" height="118"></canvas>
      </div>
      <div class="kk-as-subbar">
        <button type="button" class="kk-as-chip" id="kkAsAutoDetect">\u26F6 Auto-detect</button>
        <button type="button" class="kk-as-chip" id="kkAsStraighten">\u25A2 Straighten</button>
        <button type="button" class="kk-as-chip" id="kkAsFullFrame">\u2922 Full Frame</button>
      </div>
      <div class="kk-as-bottom-actions">
        <button type="button" class="kk-as-btn" id="kkAsRetakeBtn">Retake</button>
        <button type="button" class="kk-as-btn primary" id="kkAsApplyCrop">Apply & Review \u2192</button>
      </div>
    `;

    ov.querySelector('#kkAsCropClose').onclick = close;
    ov.querySelector('#kkAsCropBack').onclick = () => { view = 'review'; renderView(); };
    ov.querySelector('#kkAsRetakeBtn').onclick = () => { pg.__retake = true; view = 'camera'; renderView(); };

    const stage = ov.querySelector('#kkAsCropStage');
    const canvas = ov.querySelector('#kkAsCropCanvas');
    const loupe = ov.querySelector('#kkAsLoupe');
    const ctx = canvas.getContext('2d');
    const lCtx = loupe.getContext('2d');
    const raw = pg.rawCanvas;
    const pts = pg.pts.map((p) => ({ x: p.x, y: p.y }));

    let dispW = 300, dispH = 400;
    function layoutCanvas() {
      const rect = stage.getBoundingClientRect();
      const r = Math.min((rect.width - 28) / raw.width, (rect.height - 28) / raw.height);
      dispW = Math.max(160, Math.round(raw.width * r));
      dispH = Math.max(160, Math.round(raw.height * r));
      canvas.width = dispW; canvas.height = dispH;
      drawCrop();
    }

    const getMidpoints = () => [
      { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 },
      { x: (pts[1].x + pts[2].x) / 2, y: (pts[1].y + pts[2].y) / 2 },
      { x: (pts[2].x + pts[3].x) / 2, y: (pts[2].y + pts[3].y) / 2 },
      { x: (pts[3].x + pts[0].x) / 2, y: (pts[3].y + pts[0].y) / 2 }
    ];

    function drawCrop(activeDrag) {
      ctx.clearRect(0, 0, dispW, dispH);
      ctx.drawImage(raw, 0, 0, dispW, dispH);
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.rect(0, 0, dispW, dispH);
      ctx.moveTo(pts[0].x * dispW, pts[0].y * dispH);
      for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x * dispW, pts[i].y * dispH);
      ctx.closePath();
      ctx.fill('evenodd');
      ctx.restore();

      ctx.beginPath();
      ctx.moveTo(pts[0].x * dispW, pts[0].y * dispH);
      for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x * dispW, pts[i].y * dispH);
      ctx.closePath();
      ctx.lineWidth = 2.5; ctx.strokeStyle = '#3b82f6'; ctx.stroke();

      getMidpoints().forEach((m, idx) => {
        const isSel = activeDrag && activeDrag.type === 'edge' && activeDrag.idx === idx;
        ctx.beginPath(); ctx.arc(m.x * dispW, m.y * dispH, isSel ? 10 : 7.5, 0, Math.PI * 2);
        ctx.fillStyle = isSel ? '#ffffff' : 'rgba(59, 130, 246, 0.9)'; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = '#ffffff'; ctx.stroke();
      });

      pts.forEach((p, idx) => {
        const isSel = activeDrag && activeDrag.type === 'corner' && activeDrag.idx === idx;
        ctx.beginPath(); ctx.arc(p.x * dispW, p.y * dispH, isSel ? 13 : 10, 0, Math.PI * 2);
        ctx.fillStyle = isSel ? '#ffffff' : 'rgba(37, 99, 235, 0.85)'; ctx.fill();
        ctx.lineWidth = 2.5; ctx.strokeStyle = isSel ? '#2563eb' : '#ffffff'; ctx.stroke();
      });
    }

    function drawLoupe(normX, normY) {
      loupe.style.display = 'block';
      loupe.classList.toggle('right', normX < 0.5);
      const L = 118, zoom = 2.6;
      const sx = normX * raw.width, sy = normY * raw.height;
      const srcBox = (L / zoom) * (raw.width / dispW);
      lCtx.clearRect(0, 0, L, L);
      lCtx.save();
      lCtx.beginPath(); lCtx.arc(L / 2, L / 2, L / 2, 0, Math.PI * 2); lCtx.clip();
      lCtx.fillStyle = '#000'; lCtx.fillRect(0, 0, L, L);
      lCtx.drawImage(raw, sx - srcBox / 2, sy - srcBox / 2, srcBox, srcBox, 0, 0, L, L);
      lCtx.strokeStyle = '#3b82f6'; lCtx.lineWidth = 1.6;
      lCtx.beginPath(); lCtx.moveTo(L / 2, 0); lCtx.lineTo(L / 2, L); lCtx.moveTo(0, L / 2); lCtx.lineTo(L, L / 2); lCtx.stroke();
      lCtx.beginPath(); lCtx.arc(L / 2, L / 2, 6, 0, Math.PI * 2); lCtx.stroke();
      lCtx.restore();
    }

    let drag = null;
    const clamp = (v) => Math.max(0.01, Math.min(0.99, v));
    const getPointerNorm = (ev) => {
      const rect = canvas.getBoundingClientRect();
      const cx = ev.touches ? ev.touches[0].clientX : ev.clientX;
      const cy = ev.touches ? ev.touches[0].clientY : ev.clientY;
      return { x: clamp((cx - rect.left) / rect.width), y: clamp((cy - rect.top) / rect.height) };
    };

    const onStart = (ev) => {
      ev.preventDefault();
      const p = getPointerNorm(ev);
      let best = null, bestDist = 0.095;
      pts.forEach((pt, idx) => { const d = Math.hypot(pt.x - p.x, pt.y - p.y); if (d < bestDist) { bestDist = d; best = { type: 'corner', idx }; } });
      if (!best) {
        getMidpoints().forEach((m, idx) => { if (Math.hypot(m.x - p.x, m.y - p.y) < 0.095) best = { type: 'edge', idx, lastX: p.x, lastY: p.y }; });
      }
      if (best) { drag = best; drawCrop(drag); drawLoupe(p.x, p.y); }
    };
    const onMove = (ev) => {
      if (!drag) return;
      ev.preventDefault();
      const p = getPointerNorm(ev);
      if (drag.type === 'corner') {
        pts[drag.idx].x = p.x; pts[drag.idx].y = p.y; drawLoupe(p.x, p.y);
      } else {
        const dx = p.x - drag.lastX, dy = p.y - drag.lastY;
        drag.lastX = p.x; drag.lastY = p.y;
        const a = drag.idx, b = (drag.idx + 1) % 4;
        if (drag.idx === 0 || drag.idx === 2) { pts[a].y = clamp(pts[a].y + dy); pts[b].y = clamp(pts[b].y + dy); }
        else { pts[a].x = clamp(pts[a].x + dx); pts[b].x = clamp(pts[b].x + dx); }
        const m = getMidpoints()[drag.idx]; drawLoupe(m.x, m.y);
      }
      drawCrop(drag);
    };
    const onEnd = () => { if (!drag) return; drag = null; loupe.style.display = 'none'; drawCrop(null); };

    canvas.addEventListener('mousedown', onStart);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onEnd);
    canvas.addEventListener('touchstart', onStart, { passive: false });
    canvas.addEventListener('touchmove', onMove, { passive: false });
    canvas.addEventListener('touchend', onEnd);

    ov.querySelector('#kkAsAutoDetect').onclick = () => {
      const det = detectDocumentQuad(raw).pts;
      for (let i = 0; i < 4; i++) { pts[i].x = det[i].x; pts[i].y = det[i].y; }
      drawCrop();
    };
    ov.querySelector('#kkAsStraighten').onclick = () => {
      const minX = Math.min(pts[0].x, pts[3].x), maxX = Math.max(pts[1].x, pts[2].x);
      const minY = Math.min(pts[0].y, pts[1].y), maxY = Math.max(pts[2].y, pts[3].y);
      pts[0] = { x: minX, y: minY }; pts[1] = { x: maxX, y: minY }; pts[2] = { x: maxX, y: maxY }; pts[3] = { x: minX, y: maxY };
      drawCrop();
    };
    ov.querySelector('#kkAsFullFrame').onclick = () => {
      pts[0] = { x: 0.02, y: 0.02 }; pts[1] = { x: 0.98, y: 0.02 }; pts[2] = { x: 0.98, y: 0.98 }; pts[3] = { x: 0.02, y: 0.98 };
      drawCrop();
    };
    ov.querySelector('#kkAsApplyCrop').onclick = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onEnd);
      pg.pts = pts.map((p) => ({ ...p }));
      let warped = warpPerspective(pg.rawCanvas, pg.pts);
      for (let r = 0; r < (pg.rotation % 4); r++) warped = rotateCanvas90(warped);
      pg.warped = warped;
      pg.rendered = applyFilter(warped, pg.filter);
      view = 'review';
      renderView();
    };
    requestAnimationFrame(layoutCanvas);
  }

  function renderReviewView() {
    const pg = pages[activePageIdx];
    if (!pg) { view = 'camera'; renderView(); return; }

    ov.innerHTML = `
      <div class="kk-as-top">
        <button type="button" class="kk-as-icon-btn" id="kkAsRevClose" title="Close">\u2715</button>
        <div class="kk-as-title">Page ${activePageIdx + 1} of ${pages.length}</div>
        ${pages.length > 1 ? `<button type="button" class="kk-as-icon-btn" id="kkAsPrevPg" title="Prev">\u25C0</button><button type="button" class="kk-as-icon-btn" id="kkAsNextPg" title="Next">\u25B6</button>` : ''}
      </div>
      <div class="kk-as-stage" style="padding:14px;">
        <img id="kkAsPreviewImg" src="${pg.rendered.toDataURL('image/jpeg', 0.92)}" style="max-width:100%;max-height:100%;object-fit:contain;border-radius:6px;box-shadow:0 12px 36px rgba(0,0,0,0.6);" />
      </div>
      <div class="kk-as-subbar" id="kkAsFilterBar">
        ${FILTERS.map((f) => `<button type="button" class="kk-as-chip ${f.id === pg.filter ? 'active' : ''}" data-filter="${f.id}">${f.label}</button>`).join('')}
      </div>
      <div class="kk-as-tool-strip">
        <button type="button" class="kk-as-tool-btn" id="kkAsGoCrop"><span class="ico">\u2702</span>Crop</button>
        <button type="button" class="kk-as-tool-btn" id="kkAsRotate"><span class="ico">\u27F3</span>Rotate</button>
        <button type="button" class="kk-as-tool-btn" id="kkAsRevRetake"><span class="ico">\u{1F4F7}</span>Retake</button>
        <button type="button" class="kk-as-tool-btn" id="kkAsDelPage"><span class="ico">\u{1F5D1}</span>Delete</button>
        <button type="button" class="kk-as-tool-btn" id="kkAsAddToDoc"><span class="ico">\u{1F4C4}</span>Add to Doc</button>
      </div>
      <div class="kk-as-bottom-actions">
        <button type="button" class="kk-as-btn" id="kkAsKeepScan">+ Keep scanning</button>
        <button type="button" class="kk-as-btn primary" id="kkAsSavePdf">Save PDF (${pages.length})</button>
      </div>
    `;

    ov.querySelector('#kkAsRevClose').onclick = close;
    const prevBtn = ov.querySelector('#kkAsPrevPg');
    const nextBtn = ov.querySelector('#kkAsNextPg');
    if (prevBtn) prevBtn.onclick = () => { activePageIdx = (activePageIdx - 1 + pages.length) % pages.length; renderReviewView(); };
    if (nextBtn) nextBtn.onclick = () => { activePageIdx = (activePageIdx + 1) % pages.length; renderReviewView(); };

    ov.querySelector('#kkAsFilterBar').onclick = (e) => {
      const btn = e.target.closest('[data-filter]');
      if (!btn) return;
      pg.filter = btn.dataset.filter;
      if (!pg.warped) {
        let w = warpPerspective(pg.rawCanvas, pg.pts);
        for (let r = 0; r < (pg.rotation % 4); r++) w = rotateCanvas90(w);
        pg.warped = w;
      }
      pg.rendered = applyFilter(pg.warped, pg.filter);
      renderReviewView();
    };

    ov.querySelector('#kkAsGoCrop').onclick = () => { view = 'crop'; renderView(); };
    ov.querySelector('#kkAsRotate').onclick = () => {
      pg.rotation = (pg.rotation + 1) % 4;
      if (pg.warped) pg.warped = rotateCanvas90(pg.warped);
      pg.rendered = rotateCanvas90(pg.rendered);
      renderReviewView();
    };
    ov.querySelector('#kkAsRevRetake').onclick = () => { pg.__retake = true; view = 'camera'; renderView(); };
    ov.querySelector('#kkAsDelPage').onclick = () => {
      pages.splice(activePageIdx, 1);
      if (!pages.length) { activePageIdx = -1; view = 'camera'; }
      else { activePageIdx = Math.min(activePageIdx, pages.length - 1); }
      renderView();
    };
    ov.querySelector('#kkAsKeepScan').onclick = () => { activePageIdx = -1; view = 'camera'; renderView(); };
    ov.querySelector('#kkAsSavePdf').onclick = async () => { await exportPagesToPdf(pages); };
    ov.querySelector('#kkAsAddToDoc').onclick = () => {
      insertScannedPagesIntoKaakitham(pages);
      close();
      if (scanTab === 'ai' && global.KaakithamAiBridge && global.KaakithamAiBridge.openCopilot) {
        setTimeout(() => global.KaakithamAiBridge.openCopilot(), 300);
      }
    };
  }

  function insertScannedPagesIntoKaakitham(scanPages) {
    const pagesWrap = document.getElementById('pagesWrapper');
    if (pagesWrap) {
      const newDocBtn = Array.from(document.querySelectorAll('button')).find((b) => /^\+\s*New Document$/i.test((b.textContent || '').trim()));
      const welcome = document.getElementById('welcomeView');
      if (welcome && window.getComputedStyle(welcome).display !== 'none' && newDocBtn) newDocBtn.click();
      setTimeout(() => {
        const target = document.querySelector('#pagesWrapper .doc-page:not(.ppt-slide) .page-content, #pagesWrapper .doc-page:not(.ppt-slide)') || pagesWrap;
        scanPages.forEach((pg, i) => {
          const wrap = document.createElement('div');
          wrap.style.cssText = 'margin:12px auto;text-align:center;page-break-after:always;';
          const img = document.createElement('img');
          img.src = pg.rendered.toDataURL('image/jpeg', 0.92);
          img.alt = `Scanned Page ${i + 1}`;
          img.style.cssText = 'max-width:100%;height:auto;border-radius:4px;box-shadow:0 2px 10px rgba(0,0,0,0.12);';
          wrap.appendChild(img);
          target.appendChild(wrap);
        });
      }, 150);
    } else {
      exportPagesToPdf(scanPages);
    }
  }

  function bindTriggers() {
    document.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest && e.target.closest('button, .tool-card, [role="button"], [onclick]');
      if (!btn || btn.closest('#kk-adobe-scan-ov')) return;
      const txt = (btn.textContent || '').replace(/\s+/g, ' ').trim();
      if (/^Camera Doc Scan/i.test(txt) || /^Doc Scan$/i.test(txt) || /^Smart Document Scanner/i.test(txt)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        open();
      }
    }, true);
  }

  global.KaakithamAdobeScanner = { open, close, handleBack };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindTriggers);
  else bindTriggers();
})(window);