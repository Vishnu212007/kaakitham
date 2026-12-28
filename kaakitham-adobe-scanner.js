/*!
 * Kaakitham Adobe-Style Smart Document Scanner Pro (kaakitham-adobe-scanner.js v3.6 (Natural Color Balance + Confidence-Filtered OCR + 12MP HD))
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
        background: #ffffff !important;
        border: 3px solid #0b0d12;
        box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.35);
        transition: transform 0.12s ease, background 0.15s ease;
      }
      .kk-as-shutter-wrap.is-auto .kk-as-shutter-core {
        background: rgba(255, 255, 255, 0.24) !important;
        box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.55);
      }
      .kk-as-thumb-strip {
        display: flex; align-items: center; gap: 8px; padding: 6px 14px 4px;
        overflow-x: auto; justify-content: center; background: #0b0d12;
      }
      .kk-as-thumb {
        position: relative; width: 46px; height: 60px; flex: 0 0 auto;
        border-radius: 6px; overflow: hidden; border: 2px solid rgba(255,255,255,0.18);
        cursor: pointer; background: #181c24; padding: 0;
      }
      .kk-as-thumb.active { border-color: #3b82f6; box-shadow: 0 0 0 2px rgba(59,130,246,0.35); }
      .kk-as-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
      .kk-as-thumb-num {
        position: absolute; bottom: 2px; right: 2px; min-width: 16px; height: 16px;
        padding: 0 4px; border-radius: 4px; background: rgba(0,0,0,0.75); color: #fff;
        font-size: 10px; font-weight: 700; display: flex; align-items: center; justify-content: center;
      }
      .kk-as-zoom-badge {
        position: absolute; top: 12px; right: 14px; padding: 4px 10px; border-radius: 999px;
        background: rgba(15,23,42,0.82); color: #e2e8f0; font-size: 11px; font-weight: 700;
        pointer-events: none; opacity: 0; transition: opacity 0.18s; z-index: 12;
      }
      .kk-as-zoom-badge.show { opacity: 1; }
      .kk-as-pager {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 14px;
        padding: 6px 14px 2px 14px;
        background: #0f131b;
        flex-shrink: 0;
      }
      .kk-as-pager-pill {
        font-size: 12.5px;
        font-weight: 700;
        color: #e2e8f0;
        background: rgba(255, 255, 255, 0.08);
        padding: 4px 12px;
        border-radius: 999px;
      }
      .kk-as-pager-btn {
        width: 30px;
        height: 30px;
        border-radius: 50%;
        border: 1px solid rgba(255, 255, 255, 0.18);
        background: rgba(255, 255, 255, 0.08);
        color: #ffffff;
        font-size: 13px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
      }
      .kk-as-share-btn {
        width: 44px;
        height: 44px;
        border-radius: 50%;
        border: 1px solid rgba(255, 255, 255, 0.2);
        background: rgba(255, 255, 255, 0.09);
        color: #ffffff;
        font-size: 17px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        flex-shrink: 0;
      }
      .kk-as-hd-badge {
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 0.04em;
        padding: 3px 7px;
        border-radius: 999px;
        background: rgba(37, 99, 235, 0.25);
        color: #93c5fd;
        border: 1px solid rgba(96, 165, 250, 0.45);
        white-space: nowrap;
        flex-shrink: 0;
      }
      .kk-as-flash-fx {
        position: absolute;
        inset: 0;
        background: #ffffff;
        opacity: 0;
        pointer-events: none;
        z-index: 30;
        transition: opacity 0.14s ease-out;
      }
      .kk-as-flash-fx.on { opacity: 0.72; transition: none; }
      .kk-as-focus-ring {
        position: absolute;
        width: 58px;
        height: 58px;
        border: 2px solid #60a5fa;
        border-radius: 50%;
        box-shadow: 0 0 14px rgba(59, 130, 246, 0.65);
        transform: translate(-50%, -50%) scale(1.25);
        opacity: 0;
        pointer-events: none;
        z-index: 25;
        transition: transform 0.22s ease-out, opacity 0.22s ease-out;
      }
      .kk-as-focus-ring.show { transform: translate(-50%, -50%) scale(1); opacity: 1; }
      .kk-as-compare-pill {
        position: absolute;
        top: 12px;
        left: 50%;
        transform: translateX(-50%);
        background: rgba(15, 23, 42, 0.86);
        color: #f8fafc;
        border: 1px solid rgba(255, 255, 255, 0.2);
        padding: 4px 12px;
        border-radius: 999px;
        font-size: 11.5px;
        font-weight: 700;
        pointer-events: none;
        z-index: 15;
        opacity: 0;
        transition: opacity 0.15s ease;
      }
      .kk-as-compare-pill.show { opacity: 1; }
      .kk-as-id-banner {
        position: absolute;
        top: 12px;
        left: 50%;
        transform: translateX(-50%);
        display: flex;
        align-items: center;
        gap: 8px;
        background: rgba(37, 99, 235, 0.92);
        color: #ffffff;
        padding: 6px 12px;
        border-radius: 999px;
        font-size: 12px;
        font-weight: 700;
        z-index: 26;
        white-space: nowrap;
        box-shadow: 0 6px 18px rgba(0, 0, 0, 0.45);
      }
      .kk-as-id-skip {
        background: rgba(255, 255, 255, 0.22);
        color: #fff;
        border: 1px solid rgba(255, 255, 255, 0.4);
        border-radius: 999px;
        padding: 2px 8px;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
      }
      .kk-as-ocr-sheet {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        max-height: 76%;
        background: #111827;
        border-top: 1px solid rgba(96, 165, 250, 0.35);
        border-radius: 18px 18px 0 0;
        z-index: 50;
        display: flex;
        flex-direction: column;
        padding: 14px 16px calc(16px + env(safe-area-inset-bottom, 0px)) 16px;
        gap: 10px;
        box-shadow: 0 -14px 40px rgba(0, 0, 0, 0.7);
      }
      .kk-as-ocr-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 14px;
        font-weight: 800;
        color: #f8fafc;
      }
      .kk-as-ocr-summary {
        background: rgba(37, 99, 235, 0.14);
        border: 1px solid rgba(96, 165, 250, 0.35);
        border-radius: 10px;
        padding: 10px 12px;
        font-size: 12.5px;
        line-height: 1.45;
        color: #dbeafe;
        max-height: 130px;
        overflow-y: auto;
      }
      .kk-as-ocr-text {
        width: 100%;
        min-height: 130px;
        max-height: 220px;
        background: #0b0f19;
        color: #f1f5f9;
        border: 1px solid rgba(255, 255, 255, 0.16);
        border-radius: 10px;
        padding: 10px 12px;
        font-size: 13px;
        line-height: 1.5;
        resize: vertical;
        box-sizing: border-box;
        font-family: inherit;
      }
      .kk-as-ocr-actions {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
      }
      .kk-as-ocr-bar-row {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .kk-as-ocr-lang {
        background: #0b0f19;
        color: #f8fafc;
        border: 1px solid rgba(96, 165, 250, 0.45);
        border-radius: 8px;
        padding: 5px 9px;
        font-size: 12px;
        font-weight: 700;
        outline: none;
      }
      .kk-as-ocr-pill {
        font-size: 11px;
        font-weight: 700;
        padding: 3px 8px;
        border-radius: 999px;
        background: rgba(16, 185, 129, 0.16);
        color: #6ee7b7;
        border: 1px solid rgba(16, 185, 129, 0.4);
      }
      .kk-as-ocr-pill.loading {
        background: rgba(59, 130, 246, 0.18);
        color: #93c5fd;
        border-color: rgba(96, 165, 250, 0.4);
      }
      .kk-as-ocr-mini-btn {
        margin-left: auto;
        background: rgba(37, 99, 235, 0.25);
        color: #dbeafe;
        border: 1px solid rgba(96, 165, 250, 0.45);
        border-radius: 8px;
        padding: 5px 10px;
        font-size: 11.5px;
        font-weight: 700;
        cursor: pointer;
      }
      .kk-as-ocr-progress {
        width: 100%;
        height: 5px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.12);
        overflow: hidden;
      }
      .kk-as-ocr-progress-fill {
        height: 100%;
        width: 0%;
        background: linear-gradient(90deg, #3b82f6, #10b981);
        transition: width 0.18s ease;
      }
      .kk-as-ocr-actions button {
        flex: 1 1 auto;
        padding: 10px 12px;
        border-radius: 10px;
        border: 1px solid rgba(255, 255, 255, 0.16);
        background: rgba(255, 255, 255, 0.08);
        color: #fff;
        font-size: 12.5px;
        font-weight: 700;
        cursor: pointer;
      }
      .kk-as-ocr-actions button.primary {
        background: #2563eb;
        border-color: #3b82f6;
      }
      .kk-as-toast {
        position: absolute;
        bottom: 16px;
        left: 50%;
        transform: translateX(-50%);
        background: rgba(15, 23, 42, 0.94);
        color: #f8fafc;
        border: 1px solid rgba(96, 165, 250, 0.45);
        padding: 8px 16px;
        border-radius: 999px;
        font-size: 12.5px;
        font-weight: 600;
        z-index: 40;
        pointer-events: none;
        white-space: nowrap;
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

  function detectDocumentQuad(srcCanvas, modeOverride) {
    if (global.KaakithamDocDetector && typeof global.KaakithamDocDetector.detectSmartQuad === 'function') {
      try {
        return global.KaakithamDocDetector.detectSmartQuad(srcCanvas, { mode: modeOverride || activeMode || 'Document' });
      } catch (_) {}
    }
    const W = 128;
    const scale = W / srcCanvas.width;
    const H = Math.max(64, Math.round(srcCanvas.height * scale));
    if (detCanvas.width !== W || detCanvas.height !== H) {
      detCanvas.width = W;
      detCanvas.height = H;
    }
    detCtx.drawImage(srcCanvas, 0, 0, W, H);
    const srcData = detCtx.getImageData(0, 0, W, H).data;

    // 0. Fast 3x3 box blur to suppress sensor noise & thin printed text lines
    const data = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++) {
      const y0 = Math.max(0, y - 1), y1 = Math.min(H - 1, y + 1);
      for (let x = 0; x < W; x++) {
        const x0 = Math.max(0, x - 1), x1 = Math.min(W - 1, x + 1);
        let sr = 0, sg = 0, sb = 0, cnt = 0;
        for (let yy = y0; yy <= y1; yy++) {
          for (let xx = x0; xx <= x1; xx++) {
            const idx = (yy * W + xx) * 4;
            sr += srcData[idx]; sg += srcData[idx + 1]; sb += srcData[idx + 2];
            cnt++;
          }
        }
        const o = (y * W + x) * 4;
        data[o] = sr / cnt; data[o + 1] = sg / cnt; data[o + 2] = sb / cnt; data[o + 3] = 255;
      }
    }

    function colorDist(r1, g1, b1, r2, g2, b2) {
      const dr = r1 - r2, dg = g1 - g2, db = b1 - b2;
      const sat1 = Math.max(r1, g1, b1) - Math.min(r1, g1, b1);
      const sat2 = Math.max(r2, g2, b2) - Math.min(r2, g2, b2);
      return Math.sqrt(0.30 * dr * dr + 0.59 * dg * dg + 0.11 * db * db) + Math.abs(sat1 - sat2) * 0.35;
    }

    const fallback = [
      { x: 0.16, y: 0.18 },
      { x: 0.84, y: 0.18 },
      { x: 0.84, y: 0.82 },
      { x: 0.16, y: 0.82 }
    ];

    // 1. Evenly sample ALL 4 border sides (6% ring) so shadows on one side never starve other sides
    const bx = Math.max(3, Math.round(W * 0.06));
    const by = Math.max(3, Math.round(H * 0.06));
    const bgSamples = [];
    const pushSide = (xStart, xEnd, yStart, yEnd, steps) => {
      for (let i = 0; i < steps; i++) {
        const t = (i + 0.5) / steps;
        const x = Math.min(W - 1, Math.max(0, Math.round(xStart + (xEnd - xStart) * t)));
        const y = Math.min(H - 1, Math.max(0, Math.round(yStart + (yEnd - yStart) * t)));
        const idx = (y * W + x) * 4;
        bgSamples.push([data[idx], data[idx + 1], data[idx + 2]]);
      }
    };
    pushSide(0, W - 1, Math.floor(by / 2), Math.floor(by / 2), 14);
    pushSide(0, W - 1, H - 1 - Math.floor(by / 2), H - 1 - Math.floor(by / 2), 14);
    pushSide(Math.floor(bx / 2), Math.floor(bx / 2), by, H - 1 - by, 14);
    pushSide(W - 1 - Math.floor(bx / 2), W - 1 - Math.floor(bx / 2), by, H - 1 - by, 14);

    const bgPalette = [];
    for (let i = 0; i < bgSamples.length; i++) {
      const [r, g, b] = bgSamples[i];
      let merged = false;
      for (let k = 0; k < bgPalette.length; k++) {
        const c = bgPalette[k];
        if (colorDist(r, g, b, c.r, c.g, c.b) < 20) {
          const n = c.n + 1;
          c.r = (c.r * c.n + r) / n; c.g = (c.g * c.n + g) / n; c.b = (c.b * c.n + b) / n; c.n = n;
          merged = true;
          break;
        }
      }
      if (!merged) bgPalette.push({ r, g, b, n: 1 });
    }

    // 2. Evaluate 5-point inner seed grid (center + up/down/left/right) so off-center documents never drop lock!
    const seedPoints = [
      { fx: 0.50, fy: 0.50, w: 1.15 },
      { fx: 0.50, fy: 0.37, w: 1.04 },
      { fx: 0.50, fy: 0.63, w: 1.00 },
      { fx: 0.38, fy: 0.50, w: 1.00 },
      { fx: 0.62, fy: 0.50, w: 1.00 }
    ];
    const rx = Math.max(4, Math.round(W * 0.06)), ry = Math.max(4, Math.round(H * 0.06));
    let bestSeed = null;

    for (let s = 0; s < seedPoints.length; s++) {
      const sp = seedPoints[s];
      const sx = Math.floor(W * sp.fx), sy = Math.floor(H * sp.fy);
      const sR = [], sG = [], sB = [];
      for (let y = sy - ry; y <= sy + ry; y += 2) {
        for (let x = sx - rx; x <= sx + rx; x += 2) {
          const idx = (y * W + x) * 4;
          sR.push(data[idx]); sG.push(data[idx + 1]); sB.push(data[idx + 2]);
        }
      }
      sR.sort((a, b) => a - b); sG.sort((a, b) => a - b); sB.sort((a, b) => a - b);
      const m = Math.floor(sR.length / 2);
      const mr = sR[m], mg = sG[m], mb = sB[m];

      let bgD = 9999;
      for (let k = 0; k < bgPalette.length; k++) {
        const c = bgPalette[k];
        const d = colorDist(mr, mg, mb, c.r, c.g, c.b);
        if (d < bgD) bgD = d;
      }
      if (bgD < 26) continue;

      const dList = [];
      for (let i = 0; i < sR.length; i++) dList.push(colorDist(sR[i], sG[i], sB[i], mr, mg, mb));
      dList.sort((a, b) => a - b);
      const spread = dList[Math.floor(dList.length * 0.75)] || 10;
      const seedScore = (bgD * sp.w) / (1 + spread * 0.045);

      if (!bestSeed || seedScore > bestSeed.score) {
        bestSeed = { cx0: sx, cy0: sy, fgR: mr, fgG: mg, fgB: mb, centerBgDist: bgD, fgSpread: spread, score: seedScore };
      }
    }

    if (!bestSeed) return { found: false, pts: fallback };
    const { cx0, cy0, fgR, fgG, fgB, centerBgDist, fgSpread } = bestSeed;
    const fgMaxTol = Math.max(40, Math.min(98, Math.max(fgSpread * 3.2, centerBgDist * 0.60)));

    // 3. Center-seeded foreground mask: pixel must be closer to center document color than to ANY border color
    const padX = Math.max(2, Math.round(W * 0.03));
    const padY = Math.max(2, Math.round(H * 0.03));
    const rawMask = new Uint8Array(W * H);

    for (let y = padY; y < H - padY; y++) {
      for (let x = padX; x < W - padX; x++) {
        const idx = (y * W + x) * 4;
        const r = data[idx], g = data[idx + 1], b = data[idx + 2];
        const dFG = colorDist(r, g, b, fgR, fgG, fgB);
        if (dFG > fgMaxTol) continue;
        let dBG = 9999;
        for (let k = 0; k < bgPalette.length; k++) {
          const c = bgPalette[k];
          const d = colorDist(r, g, b, c.r, c.g, c.b);
          if (d < dBG) dBG = d;
        }
        if (dFG < dBG * 0.88) rawMask[y * W + x] = 1;
      }
    }

    // Radius-2 Morphological Closing (bridges printed text lines & notebook seams) + Opening (removes specks)
    const dilate = (src) => {
      const dst = new Uint8Array(W * H);
      for (let y = padY + 1; y < H - padY - 1; y++) {
        for (let x = padX + 1; x < W - padX - 1; x++) {
          const i = y * W + x;
          if (src[i] || src[i - 1] || src[i + 1] || src[i - W] || src[i + W]) dst[i] = 1;
        }
      }
      return dst;
    };
    const erode = (src) => {
      const dst = new Uint8Array(W * H);
      for (let y = padY + 1; y < H - padY - 1; y++) {
        for (let x = padX + 1; x < W - padX - 1; x++) {
          const i = y * W + x;
          if (src[i] && src[i - 1] && src[i + 1] && src[i - W] && src[i + W]) dst[i] = 1;
        }
      }
      return dst;
    };
    const mask = dilate(erode(erode(erode(dilate(dilate(rawMask))))));

    // 4. Flood-fill strictly from the foreground pixel nearest to camera center
    let seedIdx = -1, bestSeedDist = Infinity;
    for (let y = cy0 - ry * 2; y <= cy0 + ry * 2; y++) {
      for (let x = cx0 - rx * 2; x <= cx0 + rx * 2; x++) {
        if (x < padX || x >= W - padX || y < padY || y >= H - padY) continue;
        const idx = y * W + x;
        if (mask[idx]) {
          const d = Math.hypot(x - cx0, y - cy0);
          if (d < bestSeedDist) { bestSeedDist = d; seedIdx = idx; }
        }
      }
    }
    if (seedIdx < 0) return { found: false, pts: fallback };

    const visited = new Uint8Array(W * H);
    const queue = new Int32Array(W * H);
    let head = 0, tail = 0;
    queue[tail++] = seedIdx;
    visited[seedIdx] = 1;
    let count = 0;
    const borderPts = [];

    while (head < tail) {
      const cur = queue[head++];
      const cx = cur % W, cy = (cur - cx) / W;
      count++;
      const n1 = cur - 1, n2 = cur + 1, n3 = cur - W, n4 = cur + W;
      const m1 = cx > padX && mask[n1];
      const m2 = cx < W - padX - 1 && mask[n2];
      const m3 = cy > padY && mask[n3];
      const m4 = cy < H - padY - 1 && mask[n4];
      if (!m1 || !m2 || !m3 || !m4) borderPts.push({ x: cx, y: cy });
      if (m1 && !visited[n1]) { visited[n1] = 1; queue[tail++] = n1; }
      if (m2 && !visited[n2]) { visited[n2] = 1; queue[tail++] = n2; }
      if (m3 && !visited[n3]) { visited[n3] = 1; queue[tail++] = n3; }
      if (m4 && !visited[n4]) { visited[n4] = 1; queue[tail++] = n4; }
    }

    const areaFrac = count / (W * H);
    if (areaFrac < 0.035 || areaFrac > 0.84) return { found: false, pts: fallback };

    // 5. Convex Hull -> 4-corner Quad with strict angle & solidity validation
    const ptsSorted = borderPts.slice().sort((a, b) => a.x - b.x || a.y - b.y);
    const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
    const lower = [], upper = [];
    for (let i = 0; i < ptsSorted.length; i++) {
      while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], ptsSorted[i]) <= 0) lower.pop();
      lower.push(ptsSorted[i]);
    }
    for (let i = ptsSorted.length - 1; i >= 0; i--) {
      while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], ptsSorted[i]) <= 0) upper.pop();
      upper.push(ptsSorted[i]);
    }
    lower.pop(); upper.pop();
    const hull = lower.concat(upper);
    if (hull.length < 4) return { found: false, pts: fallback };

    const poly = hull.slice();
    const triArea = (a, b, c) => Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) * 0.5;
    while (poly.length > 4) {
      let minLoss = Infinity, rem = 0, n = poly.length;
      for (let i = 0; i < n; i++) {
        const loss = triArea(poly[(i - 1 + n) % n], poly[i], poly[(i + 1) % n]);
        if (loss < minLoss) { minLoss = loss; rem = i; }
      }
      poly.splice(rem, 1);
    }

    const qcx = (poly[0].x + poly[1].x + poly[2].x + poly[3].x) / 4;
    const qcy = (poly[0].y + poly[1].y + poly[2].y + poly[3].y) / 4;
    const cw = poly.slice().sort((a, b) => Math.atan2(a.y - qcy, a.x - qcx) - Math.atan2(b.y - qcy, b.x - qcx));
    let tlIdx = 0, minSum = Infinity;
    for (let i = 0; i < 4; i++) {
      if (cw[i].x + cw[i].y < minSum) { minSum = cw[i].x + cw[i].y; tlIdx = i; }
    }
    const q = [cw[tlIdx], cw[(tlIdx + 1) % 4], cw[(tlIdx + 2) % 4], cw[(tlIdx + 3) % 4]];

    for (let i = 0; i < 4; i++) {
      const prev = q[(i + 3) % 4], cur = q[i], next = q[(i + 1) % 4];
      const v1x = prev.x - cur.x, v1y = prev.y - cur.y;
      const v2x = next.x - cur.x, v2y = next.y - cur.y;
      const l1 = Math.hypot(v1x, v1y), l2 = Math.hypot(v2x, v2y);
      if (l1 < 8 || l2 < 8) return { found: false, pts: fallback };
      const deg = Math.acos(Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (l1 * l2)))) * (180 / Math.PI);
      if (deg < 55 || deg > 125) return { found: false, pts: fallback };
    }

    const qArea = 0.5 * Math.abs(
      q[0].x * q[1].y - q[1].x * q[0].y + q[1].x * q[2].y - q[2].x * q[1].y +
      q[2].x * q[3].y - q[3].x * q[2].y + q[3].x * q[0].y - q[0].x * q[3].y
    );
    const solidity = count / (qArea || 1);
    if (solidity < 0.70 || solidity > 1.35) return { found: false, pts: fallback };

    // v3.6: Adaptive margin — small cards/IDs (<28% frame area) get a +1.5% outward safety buffer
    // so edges/text are never clipped; full-page A4 documents keep the crisp 0.992 inward trim.
    const areaRatio = qArea / Math.max(1, W * H);
    const marginScale = areaRatio < 0.28 ? 1.015 : 0.992;
    const pts = q.map((pt) => ({
      x: Math.max(0.008, Math.min(0.992, (qcx + (pt.x - qcx) * marginScale) / W)),
      y: Math.max(0.008, Math.min(0.992, (qcy + (pt.y - qcy) * marginScale) / H))
    }));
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

  function warpPerspective(srcCanvas, normPts, sizeInfo) {
    const sw = srcCanvas.width, sh = srcCanvas.height;
    const srcPts = normPts.map((p) => ({ x: p.x * sw, y: p.y * sh }));
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    let outW, outH;
    if (global.KaakithamDocDetector && typeof global.KaakithamDocDetector.computeWarpDimensions === 'function') {
      const dims = global.KaakithamDocDetector.computeWarpDimensions(normPts, sw, sh, sizeInfo, 2048);
      outW = dims.width; outH = dims.height;
    } else {
      outW = Math.round(Math.max(dist(srcPts[0], srcPts[1]), dist(srcPts[3], srcPts[2])));
      outH = Math.round(Math.max(dist(srcPts[0], srcPts[3]), dist(srcPts[1], srcPts[2])));
      const maxDim = 2048;
      if (Math.max(outW, outH) > maxDim) {
        const r = maxDim / Math.max(outW, outH);
        outW = Math.round(outW * r);
        outH = Math.round(outH * r);
      }
      outW = Math.max(240, outW);
      outH = Math.max(240, outH);
    }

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

    const w = out.width, h = out.height;
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;

    // v3.7 Adobe-Grade Morphological Per-Channel RGB Paper Background Map (64px scale)
    // Uses local 5x5 dilation (max) per channel so dark text strokes NEVER drag paper luminance down!
    function buildMorphBgMap() {
      const iw = 64, ih = Math.max(32, Math.round(64 * (h / w)));
      const ic = document.createElement('canvas');
      ic.width = iw; ic.height = ih;
      const ictx = ic.getContext('2d', { willReadFrequently: true });
      ictx.drawImage(srcCanvas, 0, 0, iw, ih);
      const id = ictx.getImageData(0, 0, iw, ih).data;
      const n = iw * ih;
      let bgR = new Float32Array(n), bgG = new Float32Array(n), bgB = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const p = i * 4;
        bgR[i] = id[p]; bgG[i] = id[p + 1]; bgB[i] = id[p + 2];
      }
      // Step 1: 3x3 Morphological Dilation + 0.94 true-paper calibration (erases text without over-brightening paper)
      const dilR = new Float32Array(n), dilG = new Float32Array(n), dilB = new Float32Array(n);
      for (let y = 0; y < ih; y++) {
        const y0 = Math.max(0, y - 1), y1 = Math.min(ih - 1, y + 1);
        for (let x = 0; x < iw; x++) {
          const x0 = Math.max(0, x - 1), x1 = Math.min(iw - 1, x + 1);
          let mR = 0, mG = 0, mB = 0;
          for (let yy = y0; yy <= y1; yy++) {
            const row = yy * iw;
            for (let xx = x0; xx <= x1; xx++) {
              const idx = row + xx;
              if (bgR[idx] > mR) mR = bgR[idx];
              if (bgG[idx] > mG) mG = bgG[idx];
              if (bgB[idx] > mB) mB = bgB[idx];
            }
          }
          const o = y * iw + x;
          dilR[o] = Math.max(50, mR * 0.94);
          dilG[o] = Math.max(50, mG * 0.94);
          dilB[o] = Math.max(50, mB * 0.94);
        }
      }
      bgR = dilR; bgG = dilG; bgB = dilB;

      // Step 2: 2-pass 3x3 smooth on dilated paper map for seamless illumination transitions
      for (let pass = 0; pass < 2; pass++) {
        const nR = new Float32Array(n), nG = new Float32Array(n), nB = new Float32Array(n);
        for (let y = 0; y < ih; y++) {
          const y0 = Math.max(0, y - 1), y1 = Math.min(ih - 1, y + 1);
          for (let x = 0; x < iw; x++) {
            const x0 = Math.max(0, x - 1), x1 = Math.min(iw - 1, x + 1);
            let sR = 0, sG = 0, sB = 0, cnt = 0;
            for (let yy = y0; yy <= y1; yy++) {
              const row = yy * iw;
              for (let xx = x0; xx <= x1; xx++) {
                const idx = row + xx;
                sR += bgR[idx]; sG += bgG[idx]; sB += bgB[idx]; cnt++;
              }
            }
            const o = y * iw + x;
            nR[o] = sR / cnt; nG[o] = sG / cnt; nB[o] = sB / cnt;
          }
        }
        bgR = nR; bgG = nG; bgB = nB;
      }
      return { bgR, bgG, bgB, iw, ih };
    }

    function unsharpMask(buf, amount) {
      const copy = new Uint8ClampedArray(buf);
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const i = (y * w + x) * 4;
          const up = i - w * 4, dn = i + w * 4, lf = i - 4, rt = i + 4;
          for (let c = 0; c < 3; c++) {
            const blur = (copy[i + c] * 4 + copy[up + c] + copy[dn + c] + copy[lf + c] + copy[rt + c]) * 0.125;
            const sharp = copy[i + c] + (copy[i + c] - blur) * amount;
            buf[i + c] = sharp < 0 ? 0 : sharp > 255 ? 255 : Math.round(sharp);
          }
        }
      }
    }

    const bg = buildMorphBgMap();
    const { bgR, bgG, bgB, iw, ih } = bg;
    const sampleBg = (x, y) => {
      const fx = (x / w) * (iw - 1), fy = (y / h) * (ih - 1);
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      const x1 = Math.min(iw - 1, x0 + 1), y1 = Math.min(ih - 1, y0 + 1);
      const tx = fx - x0, ty = fy - y0;
      const i00 = y0 * iw + x0, i10 = y0 * iw + x1, i01 = y1 * iw + x0, i11 = y1 * iw + x1;
      const r = (bgR[i00] * (1 - tx) + bgR[i10] * tx) * (1 - ty) + (bgR[i01] * (1 - tx) + bgR[i11] * tx) * ty;
      const g = (bgG[i00] * (1 - tx) + bgG[i10] * tx) * (1 - ty) + (bgG[i01] * (1 - tx) + bgG[i11] * tx) * ty;
      const b = (bgB[i00] * (1 - tx) + bgB[i10] * tx) * (1 - ty) + (bgB[i01] * (1 - tx) + bgB[i11] * tx) * ty;
      return [r, g, b];
    };

    if (filterId === 'bw') {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const [br, bgc, bb] = sampleBg(x, y);
          const bgLum = Math.max(55, 0.299 * br + 0.587 * bgc + 0.114 * bb);
          const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          const ratio = g / bgLum;
          const v = ratio > 0.84 ? 255 : ratio < 0.58 ? 10 : Math.round(((ratio - 0.58) / 0.26) * 245 + 10);
          d[i] = d[i + 1] = d[i + 2] = v;
        }
      }
    } else if (filterId === 'gray') {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const [br, bgc, bb] = sampleBg(x, y);
          const bgLum = Math.max(55, 0.299 * br + 0.587 * bgc + 0.114 * bb);
          const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          let ratio = Math.min(1.2, g / bgLum);
          let v;
          if (ratio >= 0.87) v = 255;
          else if (ratio < 0.62) v = Math.round(Math.pow(Math.max(0, ratio) / 0.62, 1.32) * 0.62 * 255);
          else {
            const t = (ratio - 0.62) / 0.25;
            v = Math.round((0.62 + (t * t * (3 - 2 * t)) * 0.38) * 255);
          }
          d[i] = d[i + 1] = d[i + 2] = v < 0 ? 0 : v > 255 ? 255 : v;
        }
      }
      unsharpMask(d, 0.45);
    } else if (filterId === 'clean') {
      // Adobe-grade Clean Doc: pure #FFFFFF paper, strong ink punch, preserves colored pen/stamps
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const [br, bgc, bb] = sampleBg(x, y);
          const nr = Math.min(1.3, d[i] / br);
          const ng = Math.min(1.3, d[i + 1] / bgc);
          const nb = Math.min(1.3, d[i + 2] / bb);
          const nl = 0.299 * nr + 0.587 * ng + 0.114 * nb;
          const nc = Math.max(nr, ng, nb) - Math.min(nr, ng, nb);
          let r, g, b;
          if (nl >= 0.79 && nc < 0.16) {
            r = g = b = 255;
          } else if (nl < 0.58) {
            const k = Math.pow(Math.max(0.001, nl) / 0.58, 1.55) * (0.58 / Math.max(0.001, nl));
            r = nr * k * 255; g = ng * k * 255; b = nb * k * 255;
          } else {
            const t = Math.min(1, (nl - 0.58) / 0.21);
            const s = t * t * (3 - 2 * t);
            const targetL = 0.58 + s * 0.42;
            const k = targetL / Math.max(0.001, nl);
            const blendWhite = nc < 0.14 ? s * 0.55 : 0;
            r = (nr * k * (1 - blendWhite) + blendWhite) * 255;
            g = (ng * k * (1 - blendWhite) + blendWhite) * 255;
            b = (nb * k * (1 - blendWhite) + blendWhite) * 255;
          }
          d[i] = r < 0 ? 0 : r > 255 ? 255 : Math.round(r);
          d[i + 1] = g < 0 ? 0 : g > 255 ? 255 : Math.round(g);
          d[i + 2] = b < 0 ? 0 : b > 255 ? 255 : Math.round(b);
        }
      }
      unsharpMask(d, 0.55);
    } else {
      // Auto Color (v3.7 Adobe-Grade): Pure #FFFFFF paper whitening for documents; vivid true-color leveling for ID cards/photos
      let satSum = 0, satSamples = 0;
      for (let i = 0; i < d.length; i += 32) {
        const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
        satSum += mx > 0 ? (mx - mn) / mx : 0;
        satSamples++;
      }
      const avgSat = satSum / Math.max(1, satSamples);
      const isColorObject = avgSat > 0.24;

      if (isColorObject) {
        // ID cards / colored covers: gentle illumination leveling + natural vibrancy
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 4;
            const [br, bgc, bb] = sampleBg(x, y);
            const bgLum = Math.max(60, 0.299 * br + 0.587 * bgc + 0.114 * bb);
            const gain = Math.max(0.95, Math.min(1.28, 224 / bgLum));
            for (let c = 0; c < 3; c++) {
              let v = d[i + c] * gain;
              v = (v - 128) * 1.12 + 132;
              d[i + c] = v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
            }
          }
        }
        unsharpMask(d, 0.45);
      } else {
        // White paper document: per-channel white-point division + smooth S-curve pure-white snap
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 4;
            const [br, bgc, bb] = sampleBg(x, y);
            const nr = Math.min(1.3, d[i] / br);
            const ng = Math.min(1.3, d[i + 1] / bgc);
            const nb = Math.min(1.3, d[i + 2] / bb);
            const nl = 0.299 * nr + 0.587 * ng + 0.114 * nb;
            const nc = Math.max(nr, ng, nb) - Math.min(nr, ng, nb);
            let r, g, b;
            if (nl >= 0.78 && nc < 0.16) {
              // Pure #FFFFFF paper background (matches Adobe Scan crisp white, zero warm cream cast)
              r = g = b = 255;
            } else if (nl < 0.56) {
              // Razor-sharp deep black ink while preserving colored pen/highlight hue
              const k = Math.pow(Math.max(0.001, nl) / 0.56, 1.48) * (0.56 / Math.max(0.001, nl));
              r = nr * k * 255; g = ng * k * 255; b = nb * k * 255;
            } else {
              // Smooth anti-aliased ramp from crisp ink into pure #FFFFFF paper
              const t = Math.min(1, (nl - 0.56) / 0.22);
              const s = t * t * (3 - 2 * t);
              const targetL = 0.56 + s * 0.44;
              const k = targetL / Math.max(0.001, nl);
              const blendWhite = nc < 0.15 ? s * 0.78 : 0;
              r = (nr * k * (1 - blendWhite) + blendWhite) * 255;
              g = (ng * k * (1 - blendWhite) + blendWhite) * 255;
              b = (nb * k * (1 - blendWhite) + blendWhite) * 255;
            }
            d[i] = r < 0 ? 0 : r > 255 ? 255 : Math.round(r);
            d[i + 1] = g < 0 ? 0 : g > 255 ? 255 : Math.round(g);
            d[i + 2] = b < 0 ? 0 : b > 255 ? 255 : Math.round(b);
          }
        }
        unsharpMask(d, 0.50);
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

  async function buildPagesPdfBlob(scanPages) {
    const filename = `Kaakitham_Scan_${new Date().toISOString().slice(0, 10)}.pdf`;
    if (global.PDFLib && global.PDFLib.PDFDocument) {
      const pdfDoc = await global.PDFLib.PDFDocument.create();
      for (const pg of scanPages) {
        const bytes = await (await fetch(pg.rendered.toDataURL('image/jpeg', 0.92))).arrayBuffer();
        const img = await pdfDoc.embedJpg(bytes);
        const isLand = pg.rendered.width > pg.rendered.height;
        let pw = isLand ? 841.89 : 595.28, ph = isLand ? 595.28 : 841.89;
        if (pg.sizeInfo && pg.sizeMode !== 'force_a4' && pg.sizeInfo.pdfW && pg.sizeInfo.pdfH) {
          const pLong = Math.max(pg.sizeInfo.pdfW, pg.sizeInfo.pdfH);
          const pShort = Math.min(pg.sizeInfo.pdfW, pg.sizeInfo.pdfH);
          pw = isLand ? pLong : pShort;
          ph = isLand ? pShort : pLong;
        }
        const pad = Math.min(20, Math.min(pw, ph) * 0.035);
        const page = pdfDoc.addPage([pw, ph]);
        const r = Math.min((pw - pad * 2) / img.width, (ph - pad * 2) / img.height);
        // v3.6: Embed invisible searchable text layer if OCR was run on this page
        if (pg.ocrText && global.PDFLib.StandardFonts) {
          try {
            const safeAscii = pg.ocrText.replace(/[^\x20-\x7E\n]/g, ' ').trim();
            if (safeAscii) {
              const font = await pdfDoc.embedFont(global.PDFLib.StandardFonts.Helvetica);
              const lines = safeAscii.split(/\r?\n/).filter((l) => l.trim()).slice(0, 80);
              const lineH = Math.max(8, Math.min(14, (ph - 48) / Math.max(1, lines.length)));
              lines.forEach((ln, li) => {
                page.drawText(ln.slice(0, 120), {
                  x: 18,
                  y: Math.max(14, ph - 24 - (li + 1) * lineH),
                  size: Math.min(10, lineH * 0.8),
                  font,
                  opacity: 0
                });
              });
            }
          } catch (_) {}
        }
        page.drawImage(img, { x: (pw - img.width * r) / 2, y: (ph - img.height * r) / 2, width: img.width * r, height: img.height * r });
      }
      return { blob: new Blob([await pdfDoc.save()], { type: 'application/pdf' }), filename };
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
        doc.addImage(pg.rendered.toDataURL('image/jpeg', 0.92), 'JPEG', (pw - pg.rendered.width * r) / 2, (ph - pg.rendered.height * r) / 2, pg.rendered.width * r, pg.rendered.height * r);
      });
      return { blob: doc.output('blob'), filename };
    }
    const jpgBlob = await new Promise((res) => scanPages[0].rendered.toBlob(res, 'image/jpeg', 0.92));
    return { blob: jpgBlob, filename: filename.replace('.pdf', '.jpg') };
  }

  async function exportPagesToPdf(scanPages) {
    const { blob, filename } = await buildPagesPdfBlob(scanPages);
    triggerDownload(blob, filename);
  }

  async function sharePagesPdf(scanPages) {
    const { blob, filename } = await buildPagesPdfBlob(scanPages);
    const file = new File([blob], filename, { type: blob.type || 'application/pdf' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ title: filename, files: [file] });
        return;
      } catch (_) {}
    }
    triggerDownload(blob, filename);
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
  let activeMode = 'Document', scanTab = 'scan', aiAction = 'summarize';
  let pendingIdFront = null;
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
    const ocrSheet = ov.querySelector('#kkAsOcrSheet');
    if (ocrSheet) { ocrSheet.remove(); return true; }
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
    pages = []; activePageIdx = -1; view = 'camera'; smoothPts = null; stableFrames = 0; pendingIdFront = null;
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
        <span class="kk-as-hd-badge" id="kkAsHdBadge">v3.9 AI</span>
        <button type="button" class="kk-as-icon-btn" id="kkAsFlash" title="Flash / Torch">\u26A1</button>
        <button type="button" class="kk-as-icon-btn" id="kkAsFlip" title="Flip Camera">\u21C4</button>
      </div>
      <div class="kk-as-stage" id="kkAsCamStage">
        <video id="kkAsVideo" playsinline autoplay muted></video>
        <canvas class="kk-as-overlay" id="kkAsDetectCanvas"></canvas>
        <div class="kk-as-flash-fx" id="kkAsFlashFx"></div>
        <div class="kk-as-focus-ring" id="kkAsFocusRing"></div>
        ${pendingIdFront ? `<div class="kk-as-id-banner" id="kkAsIdBanner"><span>Front captured — scan Back side</span><button type="button" class="kk-as-id-skip" id="kkAsIdSkip">1-Sided</button></div>` : ''}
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
        <div class="kk-as-shutter-wrap ${autoCapture ? 'is-auto' : ''}" id="kkAsShutter" title="Capture">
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
    ov.querySelector('#kkAsAutoBtn').onclick = (e) => { autoCapture = !autoCapture; e.currentTarget.classList.toggle('active', autoCapture); const sw = ov.querySelector('#kkAsShutter'); if (sw) sw.classList.toggle('is-auto', autoCapture); stableFrames = 0; setShutterProgress(0); };
    const modesBar = ov.querySelector('#kkAsModes');
    const syncModesBar = () => {
      if (!modesBar) return;
      modesBar.innerHTML = scanTab === 'ai'
        ? `<button type="button" class="kk-as-mode-pill ${aiAction === 'summarize' ? 'active' : ''}" data-ai="summarize">Summarize</button><button type="button" class="kk-as-mode-pill ${aiAction === 'ask' ? 'active' : ''}" data-ai="ask">Ask AI</button>`
        : MODES.map((m) => `<button type="button" class="kk-as-mode-pill ${m === activeMode ? 'active' : ''}" data-mode="${m}">${m}</button>`).join('');
    };
    ov.querySelectorAll('.kk-as-seg-btn').forEach((b) => {
      b.onclick = () => {
        if (scanTab === b.dataset.tab) return;
        scanTab = b.dataset.tab;
        ov.querySelectorAll('.kk-as-seg-btn').forEach((x) => x.classList.toggle('active', x.dataset.tab === scanTab));
        syncModesBar();
      };
    });
    ov.querySelector('#kkAsModes').onclick = (e) => {
      const btn = e.target.closest('[data-mode], [data-ai]');
      if (!btn) return;
      if (btn.dataset.mode) { activeMode = btn.dataset.mode; pendingIdFront = null; }
      if (btn.dataset.ai) aiAction = btn.dataset.ai;
      ov.querySelectorAll('.kk-as-mode-pill').forEach((b) => b.classList.toggle('active', b === btn));
      const idBan = ov.querySelector('#kkAsIdBanner');
      if (idBan) idBan.remove();
    };

    const fileIn = ov.querySelector('#kkAsFileIn');
    ov.querySelector('#kkAsGallery').onclick = () => fileIn.click();
    const idSkipBtn = ov.querySelector('#kkAsIdSkip');
    if (idSkipBtn) {
      idSkipBtn.onclick = () => {
        if (!pendingIdFront) return;
        const single = pendingIdFront;
        pendingIdFront = null;
        pages.push(single);
        activePageIdx = pages.length - 1;
        view = 'review';
        renderView();
      };
    }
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
    const hdBadge = ov.querySelector('#kkAsHdBadge');
    const flashFx = ov.querySelector('#kkAsFlashFx');
    const focusRing = ov.querySelector('#kkAsFocusRing');
    const camStage = ov.querySelector('#kkAsCamStage');

    let imageCapture = null;
    let activeTrack = null;
    let isCapturing = false;
    let focusTimer = null;

    const setShutterProgress = (frac) => {
      const c = ov && ov.querySelector('#kkAsProgCircle');
      if (c) c.style.strokeDashoffset = String(Math.round(201 * (1 - Math.max(0, Math.min(1, frac)))));
    };

    const triggerShutterFx = () => {
      try { if (navigator.vibrate) navigator.vibrate(25); } catch (_) {}
      if (flashFx) {
        flashFx.classList.add('on');
        setTimeout(() => { if (flashFx) flashFx.classList.remove('on'); }, 40);
      }
    };

    const mapVideoPtsToPhoto = (vPts, vw, vh, pw, ph) => {
      if (!vPts || !vw || !vh || !pw || !ph) return null;
      const vAspect = vw / vh, pAspect = pw / ph;
      let scaleX = 1, scaleY = 1, offX = 0, offY = 0;
      if (vAspect > pAspect) {
        scaleY = pAspect / vAspect;
        offY = (1 - scaleY) / 2;
      } else if (pAspect > vAspect) {
        scaleX = vAspect / pAspect;
        offX = (1 - scaleX) / 2;
      }
      return vPts.map((pt) => ({
        x: Math.max(0.01, Math.min(0.99, offX + pt.x * scaleX)),
        y: Math.max(0.01, Math.min(0.99, offY + pt.y * scaleY))
      }));
    };

    const captureNow = async () => {
      if (isCapturing || !video.videoWidth || !video.videoHeight) return;
      isCapturing = true;
      if (detectTimer) { clearTimeout(detectTimer); detectTimer = null; }
      triggerShutterFx();
      statusEl.textContent = 'Capturing HD photo...';

      const snapPts = smoothPts ? smoothPts.map((p) => ({ ...p })) : null;
      const vw = video.videoWidth, vh = video.videoHeight;

      // 1. Prefer full-resolution hardware still photo via ImageCapture API (8MP-12MP on Android!)
      if (imageCapture && typeof imageCapture.takePhoto === 'function') {
        try {
          const blob = await imageCapture.takePhoto();
          let bmp = null;
          let imgEl = null;
          if (typeof global.createImageBitmap === 'function') {
            bmp = await global.createImageBitmap(blob);
          } else {
            imgEl = await new Promise((resolve, reject) => {
              const im = new Image();
              im.onload = () => resolve(im);
              im.onerror = reject;
              im.src = URL.createObjectURL(blob);
            });
          }
          const srcObj = bmp || imgEl;
          const sw = srcObj.width, sh = srcObj.height;
          // Cap at 2600px max side to keep 300-DPI crispness while staying fast on mobile RAM
          const ratio = Math.min(1, 2600 / Math.max(sw, sh));
          const c = document.createElement('canvas');
          c.width = Math.round(sw * ratio);
          c.height = Math.round(sh * ratio);
          c.getContext('2d').drawImage(srcObj, 0, 0, c.width, c.height);
          if (bmp && bmp.close) bmp.close();
          if (imgEl && imgEl.src) URL.revokeObjectURL(imgEl.src);

          // Anchor to the locked viewfinder quad so wide 12MP floor tile grout lines can never twist or hijack the capture
          const mappedSnap = mapVideoPtsToPhoto(snapPts, vw, vh, c.width, c.height);
          let hiDet = null;
          if (global.KaakithamMLDoc && global.KaakithamMLDoc.isReady()) {
            hiDet = await global.KaakithamMLDoc.detectAsync(c, { mode: activeMode });
          }
          if (!hiDet) hiDet = detectDocumentQuad(c, activeMode);
          let finalPts = mappedSnap;
          if (hiDet.found) {
            if (!mappedSnap) {
              finalPts = hiDet.pts;
            } else {
              let maxDiff = 0;
              for (let k = 0; k < 4; k++) {
                maxDiff = Math.max(maxDiff, Math.hypot(hiDet.pts[k].x - mappedSnap[k].x, hiDet.pts[k].y - mappedSnap[k].y));
              }
              if (hiDet.engine === 'ml' ? (hiDet.confidence >= 0.45 && maxDiff <= 0.14) : ((hiDet.confidence || 0) >= 0.80 && maxDiff <= 0.08)) {
                finalPts = hiDet.pts;
              }
            }
          }
          isCapturing = false;
          handleCapturedCanvas(c, finalPts);
          return;
        } catch (_) {
          // Graceful fallback to high-res video frame below
        }
      }

      // 2. Fallback: capture highest-res live video frame
      const c = document.createElement('canvas');
      c.width = vw; c.height = vh;
      c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
      isCapturing = false;
      handleCapturedCanvas(c, snapPts);
    };
    ov.querySelector('#kkAsShutter').onclick = captureNow;

    // Tap-to-Focus with animated reticle
    if (camStage) {
      camStage.onclick = async (e) => {
        if (e.target.closest('.kk-as-seg-wrap')) return;
        const rect = camStage.getBoundingClientRect();
        const fx = e.clientX - rect.left, fy = e.clientY - rect.top;
        if (focusRing) {
          focusRing.style.left = fx + 'px';
          focusRing.style.top = fy + 'px';
          focusRing.classList.remove('show');
          void focusRing.offsetWidth;
          focusRing.classList.add('show');
          clearTimeout(focusTimer);
          focusTimer = setTimeout(() => { if (focusRing) focusRing.classList.remove('show'); }, 850);
        }
        if (activeTrack && activeTrack.applyConstraints) {
          try {
            const caps = activeTrack.getCapabilities ? activeTrack.getCapabilities() : {};
            if (caps.focusMode && caps.focusMode.includes('single-shot')) {
              await activeTrack.applyConstraints({ advanced: [{ focusMode: 'single-shot' }] });
              setTimeout(() => {
                if (activeTrack && caps.focusMode.includes('continuous')) {
                  activeTrack.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
                }
              }, 700);
            }
          } catch (_) {}
        }
      };
    }

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 3840 },
          height: { ideal: 2160 }
        },
        audio: false
      });
      video.srcObject = stream;
      await video.play();
      statusEl.textContent = 'Looking for document';

      const track = stream.getVideoTracks()[0];
      activeTrack = track;

      // Enable hardware continuous autofocus & sharpness if supported
      if (track && track.getCapabilities && track.applyConstraints) {
        try {
          const caps = track.getCapabilities();
          const adv = {};
          if (caps.focusMode && caps.focusMode.includes('continuous')) adv.focusMode = 'continuous';
          if (caps.exposureMode && caps.exposureMode.includes('continuous')) adv.exposureMode = 'continuous';
          if (Object.keys(adv).length) await track.applyConstraints({ advanced: [adv] });
        } catch (_) {}
      }

      // Initialize hardware ImageCapture for native still-photo clarity
      if (track && typeof global.ImageCapture === 'function') {
        try {
          imageCapture = new global.ImageCapture(track);
          if (imageCapture.getPhotoCapabilities) {
            imageCapture.getPhotoCapabilities().then((pc) => {
              if (!hdBadge) return;
              const mp = pc && pc.imageWidth && pc.imageHeight
                ? Math.round((pc.imageWidth.max * pc.imageHeight.max) / 1000000)
                : 0;
              hdBadge.textContent = mp >= 2 ? `${mp}MP v3.9` : 'v3.9 AI';
            }).catch(() => { if (hdBadge) hdBadge.textContent = 'v3.9 AI'; });
          }
        } catch (_) { imageCapture = null; }
      } else if (hdBadge && video.videoWidth) {
        hdBadge.textContent = video.videoWidth >= 1920 ? 'FHD' : `${video.videoHeight}p`;
      }
      flashBtn.onclick = async () => {
        if (!track || !track.applyConstraints) return;
        try {
          torchOn = !torchOn;
          await track.applyConstraints({ advanced: [{ torch: torchOn }] });
          flashBtn.classList.toggle('active', torchOn);
        } catch (_) { torchOn = false; flashBtn.classList.remove('active'); }
      };

      const probe = document.createElement('canvas');
      if (global.KaakithamMLDoc && typeof global.KaakithamMLDoc.init === 'function') { global.KaakithamMLDoc.init().catch(() => {}); }
      const runDetectStep = async () => {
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

          let res = null;
          if (global.KaakithamMLDoc && global.KaakithamMLDoc.isReady()) {
            res = await global.KaakithamMLDoc.detectAsync(probe, { mode: activeMode });
          }
          if (!res) res = detectDocumentQuad(probe, activeMode);
          if (hdBadge && res && res.engine === 'ml' && !hdBadge.textContent.includes('AI')) {
            hdBadge.textContent = hdBadge.textContent.replace(/v3\.\d+/i, 'AI');
          }
          const oCtx = overlay.getContext('2d');
          oCtx.clearRect(0, 0, overlay.width, overlay.height);
          if (activeMode === 'Book' && scanTab === 'scan') {
            oCtx.save();
            oCtx.setLineDash([8, 6]);
            oCtx.strokeStyle = 'rgba(96, 165, 250, 0.85)';
            oCtx.lineWidth = 2;
            oCtx.beginPath();
            oCtx.moveTo(overlay.width / 2, 24);
            oCtx.lineTo(overlay.width / 2, overlay.height - 56);
            oCtx.stroke();
            oCtx.restore();
          }

          if (!ov._cornerSmoother && global.KaakithamDocDetector && typeof global.KaakithamDocDetector.createCornerSmoother === 'function') {
            ov._cornerSmoother = global.KaakithamDocDetector.createCornerSmoother();
          }
          const conf = typeof res.confidence === 'number' ? res.confidence : 0.78;
          let isLocked = false;
          if (ov._cornerSmoother) {
            const sm = ov._cornerSmoother.update(res.found ? res.pts : null, conf);
            smoothPts = sm.pts;
            stableFrames = sm.stableCount;
            isLocked = sm.isLocked;
          } else if (res.found) {
            smoothPts = res.pts;
            stableFrames++;
            isLocked = stableFrames >= 3 && conf >= 0.68;
          } else {
            smoothPts = null; stableFrames = 0;
          }

          if (smoothPts) {
            const vAspect = video.videoWidth / video.videoHeight;
            const oAspect = overlay.width / overlay.height;
            let drawW = overlay.width, drawH = overlay.height, offX = 0, offY = 0;
            if (vAspect > oAspect) { drawW = overlay.height * vAspect; offX = (overlay.width - drawW) / 2; }
            else { drawH = overlay.width / vAspect; offY = (overlay.height - drawH) / 2; }

            const mapped = smoothPts.map((p) => ({ x: offX + p.x * drawW, y: offY + p.y * drawH }));
            const isAligning = conf >= 0.64;
            const dotColor = isLocked ? '#10b981' : (isAligning ? '#2563eb' : '#f59e0b');

            // Adobe-style clean viewfinder: 4 floating corner dots while aligning; subtle tint + border once locked
            if (isLocked) {
              oCtx.save();
              oCtx.beginPath();
              oCtx.moveTo(mapped[0].x, mapped[0].y);
              for (let i = 1; i < 4; i++) oCtx.lineTo(mapped[i].x, mapped[i].y);
              oCtx.closePath();
              oCtx.fillStyle = 'rgba(16, 185, 129, 0.08)';
              oCtx.fill();
              oCtx.lineWidth = 2.5;
              oCtx.strokeStyle = 'rgba(16, 185, 129, 0.85)';
              oCtx.stroke();
              oCtx.restore();
            }

            mapped.forEach((p) => {
              oCtx.save();
              oCtx.shadowColor = 'rgba(0,0,0,0.45)';
              oCtx.shadowBlur = 8;
              oCtx.beginPath();
              oCtx.arc(p.x, p.y, isLocked ? 11 : 10, 0, Math.PI * 2);
              oCtx.fillStyle = dotColor;
              oCtx.fill();
              oCtx.lineWidth = 3;
              oCtx.strokeStyle = '#ffffff';
              oCtx.stroke();
              oCtx.restore();
            });

            const szLabel = res.sizeInfo ? `${res.sizeInfo.label} · ${Math.round(conf * 100)}%` : 'Document detected';
            if (autoCapture && isLocked) {
              const prog = Math.min(1, (stableFrames - 1) / 3);
              setShutterProgress(prog);
              statusEl.textContent = `Capturing... hold steady · ${szLabel}`;
              if (prog >= 1) {
                if (navigator.vibrate) { try { navigator.vibrate(25); } catch (_) {} }
                if (ov._cornerSmoother) ov._cornerSmoother.reset();
                stableFrames = 0;
                setShutterProgress(0);
                captureNow();
                return;
              }
            } else {
              setShutterProgress(0);
              statusEl.textContent = res.hint ? `${res.hint} · ${Math.round(conf * 100)}%` : szLabel;
            }
          } else {
            setShutterProgress(0);
            statusEl.textContent = 'Looking for document';
          }
        }
        if (ov && view === 'camera') detectTimer = setTimeout(runDetectStep, 170);
      };
      detectTimer = setTimeout(runDetectStep, 170);
    } catch (_) {
      statusEl.textContent = 'Camera unavailable — tap Gallery (\u{1F5BC}) to scan a photo';
    }
  }

  function composeIdCardA4(frontCanvas, backCanvas) {
    const a4 = document.createElement('canvas');
    a4.width = 1240; a4.height = 1754;
    const ctx = a4.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, a4.width, a4.height);

    const drawCard = (card, centerY) => {
      const maxW = 920, maxH = 620;
      const r = Math.min(maxW / card.width, maxH / card.height);
      const dw = Math.round(card.width * r), dh = Math.round(card.height * r);
      const dx = Math.round((a4.width - dw) / 2), dy = Math.round(centerY - dh / 2);
      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.16)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;
      ctx.drawImage(card, dx, dy, dw, dh);
      ctx.restore();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(dx, dy, dw, dh);
    };
    drawCard(frontCanvas, 500);
    drawCard(backCanvas, 1254);
    return a4;
  }

  function splitBookSpread(warpedCanvas) {
    const halfW = Math.floor(warpedCanvas.width / 2);
    const h = warpedCanvas.height;
    const makeHalf = (sx, w) => {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      c.getContext('2d').drawImage(warpedCanvas, sx, 0, w, h, 0, 0, w, h);
      return c;
    };
    return [makeHalf(0, halfW), makeHalf(halfW, warpedCanvas.width - halfW)];
  }

  function handleCapturedCanvas(rawCanvas, initialPts) {
    const det = initialPts ? { pts: initialPts } : detectDocumentQuad(rawCanvas, activeMode);
    const pts = det.pts;
    const sizeInfo = det.sizeInfo || (global.KaakithamDocDetector
      ? global.KaakithamDocDetector.classifyPageSize(pts, rawCanvas.width, rawCanvas.height, activeMode)
      : null);
    const defaultFilter = activeMode === 'Whiteboard' ? 'clean' : 'auto';
    let warped = warpPerspective(rawCanvas, pts, sizeInfo);
    if (sizeInfo && sizeInfo.shouldAutoRotate && warped.height > warped.width) {
      warped = rotateCanvas90(warped);
    }
    const rendered = applyFilter(warped, defaultFilter);
    const isRetake = activePageIdx >= 0 && activePageIdx < pages.length && pages[activePageIdx].__retake;

    // 1. 2-Sided ID Card Mode: capture Front first, then composite Front + Back onto one A4 sheet
    if (activeMode === 'ID Card' && scanTab === 'scan' && !isRetake) {
      if (!pendingIdFront) {
        pendingIdFront = { rawCanvas, pts, filter: defaultFilter, rotation: 0, warped, rendered };
        smoothPts = null; stableFrames = 0;
        view = 'camera';
        renderView();
        return;
      } else {
        const mergedWarped = composeIdCardA4(pendingIdFront.warped, warped);
        const mergedRendered = composeIdCardA4(pendingIdFront.rendered, rendered);
        pendingIdFront = null;
        pages.push({ rawCanvas: mergedWarped, pts: [{ x: 0.01, y: 0.01 }, { x: 0.99, y: 0.01 }, { x: 0.99, y: 0.99 }, { x: 0.01, y: 0.99 }], filter: defaultFilter, rotation: 0, warped: mergedWarped, rendered: mergedRendered });
        activePageIdx = pages.length - 1;
        view = 'review';
        renderView();
        return;
      }
    }

    // 2. Book Mode: split wide spread cleanly into Left & Right pages
    if (activeMode === 'Book' && scanTab === 'scan' && !isRetake) {
      const [leftW, rightW] = splitBookSpread(warped);
      const leftPg = { rawCanvas: leftW, pts: [{ x: 0.01, y: 0.01 }, { x: 0.99, y: 0.01 }, { x: 0.99, y: 0.99 }, { x: 0.01, y: 0.99 }], filter: defaultFilter, rotation: 0, warped: leftW, rendered: applyFilter(leftW, defaultFilter) };
      const rightPg = { rawCanvas: rightW, pts: [{ x: 0.01, y: 0.01 }, { x: 0.99, y: 0.01 }, { x: 0.99, y: 0.99 }, { x: 0.01, y: 0.99 }], filter: defaultFilter, rotation: 0, warped: rightW, rendered: applyFilter(rightW, defaultFilter) };
      pages.push(leftPg, rightPg);
      activePageIdx = pages.length - 1;
      view = 'review';
      renderView();
      return;
    }

    const pageObj = { rawCanvas, pts, filter: defaultFilter, rotation: 0, warped, rendered, sizeInfo, sizeMode: "auto" };
    if (isRetake) {
      pages[activePageIdx] = pageObj;
    } else {
      pages.push(pageObj);
      activePageIdx = pages.length - 1;
    }

    view = initialPts ? 'review' : 'crop';
    renderView();

    // 3. If captured in AI Mode, automatically run Digitize OCR & Summarize/Ask AI sheet!
    if (scanTab === 'ai' && view === 'review') {
      setTimeout(() => runOcrAndShowSheet(pageObj, aiAction === 'summarize'), 180);
    }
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
        const a = pts[idx], b = pts[(idx + 1) % 4];
        const ang = Math.atan2((b.y - a.y) * dispH, (b.x - a.x) * dispW);
        const edgeLen = Math.hypot((b.x - a.x) * dispW, (b.y - a.y) * dispH);
        const pillW = Math.max(12, Math.min(24, edgeLen * 0.28));
        const pillH = 6;
        const isSel = activeDrag && activeDrag.type === 'edge' && activeDrag.idx === idx;
        ctx.save();
        ctx.translate(m.x * dispW, m.y * dispH);
        ctx.rotate(ang);
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(-pillW / 2, -pillH / 2, pillW, pillH, 3); else ctx.rect(-pillW / 2, -pillH / 2, pillW, pillH);
        ctx.fillStyle = isSel ? '#ffffff' : 'rgba(37, 99, 235, 0.92)';
        ctx.fill();
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = isSel ? '#2563eb' : '#ffffff';
        ctx.stroke();
        ctx.restore();
      });

      pts.forEach((p, idx) => {
        const isSel = activeDrag && activeDrag.type === 'corner' && activeDrag.idx === idx;
        ctx.beginPath(); ctx.arc(p.x * dispW, p.y * dispH, isSel ? 11.5 : 8.5, 0, Math.PI * 2);
        ctx.fillStyle = isSel ? '#ffffff' : 'rgba(37, 99, 235, 0.88)'; ctx.fill();
        ctx.lineWidth = 2.2; ctx.strokeStyle = isSel ? '#2563eb' : '#ffffff'; ctx.stroke();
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
    ov.querySelector('#kkAsStraighten').onclick = (e) => {
      const btn = e.currentTarget;
      if (!pg._preStraightenPts) {
        pg._preStraightenPts = pts.map((p) => ({ x: p.x, y: p.y }));
        if (global.KaakithamDocDetector && typeof global.KaakithamDocDetector.straightenQuad === 'function') {
          const sPts = global.KaakithamDocDetector.straightenQuad(pts, raw.width, raw.height, pg.sizeInfo && pg.sizeInfo.id);
          for (let i = 0; i < 4; i++) { pts[i].x = sPts[i].x; pts[i].y = sPts[i].y; }
        }
        btn.classList.add('active');
        btn.textContent = '▢ Straighten on';
      } else {
        for (let i = 0; i < 4; i++) { pts[i].x = pg._preStraightenPts[i].x; pts[i].y = pg._preStraightenPts[i].y; }
        pg._preStraightenPts = null;
        btn.classList.remove('active');
        btn.textContent = '▢ Straighten off';
      }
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
      if (global.KaakithamDocDetector && pg.sizeMode !== 'manual') {
        pg.sizeInfo = global.KaakithamDocDetector.classifyPageSize(pg.pts, pg.rawCanvas.width, pg.rawCanvas.height, activeMode);
      }
      let warped = warpPerspective(pg.rawCanvas, pg.pts, pg.sizeInfo);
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

    const todayStr = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    ov.innerHTML = `
      <div class="kk-as-top">
        <button type="button" class="kk-as-icon-btn" id="kkAsRevClose" title="Close">\u2715</button>
        <div class="kk-as-title">Kaakitham Scan ${todayStr}</div>
        <div style="width:38px;"></div>
      </div>
      <div class="kk-as-stage" id="kkAsReviewStage" style="padding:14px;overflow:hidden;touch-action:none;">
        <div class="kk-as-compare-pill" id="kkAsComparePill">Showing Original</div>
        <div class="kk-as-zoom-badge" id="kkAsZoomBadge">1.0x</div>
        <img id="kkAsPreviewImg" src="${pg.rendered.toDataURL('image/jpeg', 0.94)}" title="Double-tap or pinch to zoom · Hold to compare Original" style="max-width:100%;max-height:100%;object-fit:contain;border-radius:6px;box-shadow:0 12px 36px rgba(0,0,0,0.6);transform-origin:center center;transition:transform 0.12s ease-out;user-select:none;-webkit-user-drag:none;" />
      </div>
      <div class="kk-as-pager">
        ${pages.length > 1 ? `<button type="button" class="kk-as-pager-btn" id="kkAsPrevPg" title="Previous">\u2039</button>` : ''}
        <span class="kk-as-pager-pill">Page ${activePageIdx + 1} of ${pages.length}</span>
        <button type="button" class="kk-as-pager-pill" id="kkAsSizePill" title="Tap to switch page size" style="cursor:pointer;border:1px solid rgba(59,130,246,0.45);background:rgba(37,99,235,0.18);color:#93c5fd;">&#x1F4CF; ${pg.sizeMode === 'force_a4' ? 'A4 (Forced)' : (pg.sizeInfo ? `${pg.sizeInfo.shortLabel} (${pg.sizeInfo.mmW}×${pg.sizeInfo.mmH}mm)` : 'Auto Size')}</button>
        ${pages.length > 1 ? `<button type="button" class="kk-as-pager-btn" id="kkAsNextPg" title="Next">\u203A</button>` : ''}
      </div>
      ${pages.length > 1 ? `<div class="kk-as-thumb-strip" id="kkAsThumbStrip">${pages.map((pItem, idx) => `<button type="button" class="kk-as-thumb ${idx === activePageIdx ? 'active' : ''}" data-pg="${idx}" title="Page ${idx + 1}"><img src="${pItem.rendered.toDataURL('image/jpeg', 0.45)}" alt="Page ${idx + 1}" /><span class="kk-as-thumb-num">${idx + 1}</span></button>`).join('')}</div>` : ''}
      <div class="kk-as-subbar" id="kkAsFilterBar">
        ${FILTERS.map((f) => `<button type="button" class="kk-as-chip ${f.id === pg.filter ? 'active' : ''}" data-filter="${f.id}">${f.label}</button>`).join('')}
      </div>
      <div class="kk-as-tool-strip">
        <button type="button" class="kk-as-tool-btn" id="kkAsDigitize"><span class="ico">${pg.ocrText ? '\u2705' : '\uD83D\uDD0D'}</span>OCR Text</button>
        <button type="button" class="kk-as-tool-btn" id="kkAsGoCrop"><span class="ico">\u2702</span>Crop</button>
        <button type="button" class="kk-as-tool-btn" id="kkAsRotate"><span class="ico">\u27F3</span>Rotate</button>
        <button type="button" class="kk-as-tool-btn" id="kkAsRevRetake"><span class="ico">\u{1F4F7}</span>Retake</button>
        <button type="button" class="kk-as-tool-btn" id="kkAsDelPage"><span class="ico">\u{1F5D1}</span>Delete</button>
        <button type="button" class="kk-as-tool-btn" id="kkAsAddToDoc"><span class="ico">\u{1F4C4}</span>Add to Doc</button>
      </div>
      <div class="kk-as-bottom-actions">
        <button type="button" class="kk-as-btn" id="kkAsKeepScan">+ Keep scanning</button>
        <button type="button" class="kk-as-share-btn" id="kkAsSharePdf" title="Share PDF">\u2197</button>
        <button type="button" class="kk-as-btn primary" id="kkAsSavePdf">Save PDF (${pages.length})</button>
      </div>
    `;

    ov.querySelector('#kkAsRevClose').onclick = close;
    const sizePill = ov.querySelector('#kkAsSizePill');
    if (sizePill && global.KaakithamDocDetector) {
      sizePill.onclick = () => {
        const order = ['auto', 'a4', 'a5', 'id_card', 'letter', 'receipt', 'force_a4'];
        const cur = pg.sizeMode === 'force_a4' ? 'force_a4' : (pg.sizeMode === 'manual' && pg.sizeInfo ? pg.sizeInfo.id : 'auto');
        const next = order[(order.indexOf(cur) + 1) % order.length];
        if (next === 'auto') {
          pg.sizeMode = 'auto';
          pg.sizeInfo = global.KaakithamDocDetector.classifyPageSize(pg.pts, pg.rawCanvas.width, pg.rawCanvas.height, activeMode);
        } else if (next === 'force_a4') {
          pg.sizeMode = 'force_a4';
        } else {
          pg.sizeMode = 'manual';
          const base = global.KaakithamDocDetector.PAGE_SIZES[next];
          pg.sizeInfo = { ...base, targetRatio: base.ratio, orientation: pg.rendered.width >= pg.rendered.height ? 'landscape' : 'portrait' };
        }
        let w = warpPerspective(pg.rawCanvas, pg.pts, pg.sizeMode === 'force_a4' ? global.KaakithamDocDetector.PAGE_SIZES.a4 : pg.sizeInfo);
        for (let r = 0; r < (pg.rotation % 4); r++) w = rotateCanvas90(w);
        pg.warped = w;
        pg.rendered = applyFilter(w, pg.filter);
        renderReviewView();
      };
    }
    const prevImg = ov.querySelector('#kkAsPreviewImg');
    const cmpPill = ov.querySelector('#kkAsComparePill');
    if (prevImg && pg.warped && pg.filter !== 'original') {
      const enhUrl = prevImg.src;
      let origUrl = null;
      const showOrig = () => {
        if (!origUrl) origUrl = pg.warped.toDataURL('image/jpeg', 0.90);
        prevImg.src = origUrl;
        if (cmpPill) cmpPill.classList.add('show');
      };
      const showEnh = () => {
        prevImg.src = enhUrl;
        if (cmpPill) cmpPill.classList.remove('show');
      };
      prevImg.addEventListener('pointerdown', (e) => { if ((prevImg._kkScale || 1) <= 1.02 && !e.isPrimary === false) { prevImg._holdTimer = setTimeout(showOrig, 220); } });
      const cancelHold = () => { if (prevImg._holdTimer) { clearTimeout(prevImg._holdTimer); prevImg._holdTimer = null; } showEnh(); };
      prevImg.addEventListener('pointerup', cancelHold);
      prevImg.addEventListener('pointerleave', cancelHold);
      prevImg.addEventListener('pointercancel', cancelHold);
    }
    // v3.7 Adobe-style Double-Tap & Pinch-to-Zoom on Review Preview
    const revStage = ov.querySelector('#kkAsReviewStage');
    const zoomBadge = ov.querySelector('#kkAsZoomBadge');
    if (prevImg && revStage) {
      let scale = 1, tx = 0, ty = 0, lastTap = 0;
      const ptrs = new Map();
      let pinchStartDist = 0, pinchStartScale = 1, panStartX = 0, panStartY = 0, panOrigX = 0, panOrigY = 0;
      const applyZoom = () => {
        scale = Math.max(1, Math.min(3.5, scale));
        if (scale <= 1.02) { scale = 1; tx = 0; ty = 0; }
        prevImg._kkScale = scale;
        prevImg.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
        if (zoomBadge) {
          zoomBadge.textContent = `${scale.toFixed(1)}x`;
          zoomBadge.classList.toggle('show', scale > 1.05);
        }
      };
      revStage.addEventListener('pointerdown', (e) => {
        ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (ptrs.size === 1) {
          const now = Date.now();
          if (now - lastTap < 280) {
            if (prevImg._holdTimer) { clearTimeout(prevImg._holdTimer); prevImg._holdTimer = null; }
            scale = scale > 1.2 ? 1 : 2.3;
            tx = 0; ty = 0;
            applyZoom();
            lastTap = 0;
            return;
          }
          lastTap = now;
          panStartX = e.clientX; panStartY = e.clientY; panOrigX = tx; panOrigY = ty;
        } else if (ptrs.size === 2) {
          if (prevImg._holdTimer) { clearTimeout(prevImg._holdTimer); prevImg._holdTimer = null; }
          const arr = Array.from(ptrs.values());
          pinchStartDist = Math.hypot(arr[1].x - arr[0].x, arr[1].y - arr[0].y) || 1;
          pinchStartScale = scale;
        }
      });
      revStage.addEventListener('pointermove', (e) => {
        if (!ptrs.has(e.pointerId)) return;
        ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (ptrs.size === 2) {
          const arr = Array.from(ptrs.values());
          const dist = Math.hypot(arr[1].x - arr[0].x, arr[1].y - arr[0].y);
          scale = pinchStartScale * (dist / pinchStartDist);
          applyZoom();
        } else if (ptrs.size === 1 && scale > 1.05) {
          tx = panOrigX + (e.clientX - panStartX);
          ty = panOrigY + (e.clientY - panStartY);
          applyZoom();
        }
      });
      const endPtr = (e) => { ptrs.delete(e.pointerId); };
      revStage.addEventListener('pointerup', endPtr);
      revStage.addEventListener('pointercancel', endPtr);
      revStage.addEventListener('wheel', (e) => {
        e.preventDefault();
        scale = scale * (e.deltaY < 0 ? 1.15 : 0.87);
        applyZoom();
      }, { passive: false });
    }
    const thumbStrip = ov.querySelector('#kkAsThumbStrip');
    if (thumbStrip) {
      thumbStrip.onclick = (e) => {
        const btn = e.target.closest('[data-pg]');
        if (!btn) return;
        activePageIdx = Number(btn.dataset.pg) || 0;
        renderReviewView();
      };
    }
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

    ov.querySelector('#kkAsDigitize').onclick = () => { runOcrAndShowSheet(pg, true); };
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
    ov.querySelector('#kkAsSharePdf').onclick = async () => { await sharePagesPdf(pages); };
    ov.querySelector('#kkAsAddToDoc').onclick = () => {
      insertScannedPagesIntoKaakitham(pages);
      close();
      if (scanTab === 'ai' && global.KaakithamAiBridge && global.KaakithamAiBridge.openCopilot) {
        setTimeout(() => global.KaakithamAiBridge.openCopilot(), 300);
      }
    };
  }

  // =========================================================================
  // 4. OFFLINE MULTI-LANGUAGE OCR ENGINE (v3.6 — IndexedDB Cache + Batch + Searchable PDF)
  // =========================================================================
  const OCR_LANGS = [
    { id: 'eng', label: 'English (Offline)' },
    { id: 'tam+eng', label: 'Tamil + English' },
    { id: 'hin+eng', label: 'Hindi + English' }
  ];
  let activeOcrLang = (function () {
    try { return localStorage.getItem('kk_ocr_lang') || 'eng'; } catch (_) { return 'eng'; }
  })();
  const ocrWorkers = {};
  let activeOcrLogger = null;

  function isLangCachedOffline(lang) {
    try { return localStorage.getItem('kk_ocr_cached_' + lang) === '1'; } catch (_) { return false; }
  }
  function markLangCachedOffline(lang) {
    try { localStorage.setItem('kk_ocr_cached_' + lang, '1'); } catch (_) {}
  }

  function loadTesseractJs() {
    if (global.Tesseract && (global.Tesseract.createWorker || global.Tesseract.recognize)) {
      return Promise.resolve(global.Tesseract);
    }
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
      s.onload = () => (global.Tesseract ? resolve(global.Tesseract) : reject(new Error('OCR load failed')));
      s.onerror = () => reject(new Error('Offline or OCR CDN unavailable'));
      document.head.appendChild(s);
    });
  }

  async function getOcrWorker(lang, onStatus) {
    const T = await loadTesseractJs();
    if (ocrWorkers[lang]) return ocrWorkers[lang];

    if (typeof T.createWorker === 'function') {
      const worker = await T.createWorker(lang, 1, {
        cacheMethod: 'write',
        logger: (m) => { if (activeOcrLogger) activeOcrLogger(m); }
      });
      ocrWorkers[lang] = worker;
      markLangCachedOffline(lang);
      return worker;
    }
    // Fallback wrapper if only T.recognize is available
    return {
      recognize: (img) => T.recognize(img, lang, {
        logger: (m) => { if (activeOcrLogger) activeOcrLogger(m); }
      })
    };
  }

  function prepareCanvasForOcr(pg) {
    const base = pg.filter === 'original' ? applyFilter(pg.warped || pg.rendered, 'clean') : pg.rendered;
    const maxDim = 2200;
    const minDim = 1100;
    let scale = 1;
    const longest = Math.max(base.width, base.height);
    if (longest > maxDim) scale = maxDim / longest;
    else if (longest < minDim && longest > 0) scale = Math.min(2.0, minDim / longest);
    if (Math.abs(scale - 1) < 0.08) return base;
    const out = document.createElement('canvas');
    out.width = Math.round(base.width * scale);
    out.height = Math.round(base.height * scale);
    const ctx = out.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(base, 0, 0, out.width, out.height);
    return out;
  }

  function extractFormattedOcrText(result, lang) {
    const data = result && result.data ? result.data : {};
    const isIndic = /tam|hin/i.test(lang);
    const minConf = isIndic ? 32 : 44;

    // Preserve real line breaks and paragraphs from result.data.lines
    if (Array.isArray(data.lines) && data.lines.length) {
      const cleanLines = [];
      for (let i = 0; i < data.lines.length; i++) {
        const ln = data.lines[i];
        if (!ln || !ln.text) continue;
        const conf = typeof ln.confidence === 'number' ? ln.confidence : 60;
        const txt = ln.text.replace(/[\t ]+/g, ' ').replace(/\s+([.,;:!?])/g, '$1').trim();
        if (!txt) continue;
        if (conf >= minConf || (txt.length >= 6 && conf >= minConf - 10)) {
          cleanLines.push(txt);
        }
      }
      if (cleanLines.length) return cleanLines.join('\n');
    }

    const rawT = (data.text || '').replace(/\n{3,}/g, '\n\n').trim();
    const avgConf = typeof data.confidence === 'number' ? data.confidence : 0;
    if (rawT.length >= 3 && avgConf >= minConf) return rawT;
    return '';
  }

  async function recognizeSinglePage(pg, lang, onProgress) {
    activeOcrLogger = (m) => {
      if (!m || !onProgress) return;
      if (m.status === 'loading language traineddata') {
        onProgress('Caching ' + lang.toUpperCase() + ' model (one-time)...', Math.round((m.progress || 0) * 55));
      } else if (m.status === 'initializing api' || m.status === 'loading tesseract core') {
        onProgress('Starting offline OCR engine...', 20);
      } else if (m.status === 'recognizing text') {
        onProgress('Reading text...', Math.max(25, Math.round((m.progress || 0) * 100)));
      }
    };
    try {
      const worker = await getOcrWorker(lang);
      const ocrCanvas = prepareCanvasForOcr(pg);
      const result = await worker.recognize(ocrCanvas);
      markLangCachedOffline(lang);
      const text = extractFormattedOcrText(result, lang);
      pg.ocrText = text;
      pg.ocrLang = lang;
      return text;
    } finally {
      activeOcrLogger = null;
    }
  }

  function buildOfflineSummary(rawText) {
    const clean = (rawText || '').replace(/\s+/g, ' ').trim();
    if (!clean) return 'No readable text detected. Try Clean Doc filter or brighter lighting.';
    const sents = clean.split(/(?<=[.!?])\s+/).filter((s) => s.length > 24);
    if (sents.length <= 3) return clean;
    const stop = new Set(['the','and','for','that','with','this','from','have','are','was','were','not','but','you','your','can','will','into','about','their','which','when','what','where']);
    const freq = {};
    clean.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).forEach((w) => {
      if (w.length > 3 && !stop.has(w)) freq[w] = (freq[w] || 0) + 1;
    });
    const scored = sents.map((s, idx) => {
      const words = s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/);
      const score = words.reduce((acc, w) => acc + (freq[w] || 0), 0) / Math.max(4, words.length);
      return { s, idx, score };
    });
    const top = scored.sort((a, b) => b.score - a.score).slice(0, 3).sort((a, b) => a.idx - b.idx);
    return top.map((t) => '\u2022 ' + t.s).join('\n');
  }

  function ensureWordWorkspaceOpen() {
    const welcome = document.querySelector('.welcome-studio, #welcomeStudio, #welcomeView');
    const newDocBtn = Array.from(document.querySelectorAll('button')).find((b) => /^\+?\s*New Document$/i.test((b.textContent || '').trim()));
    if (welcome && window.getComputedStyle(welcome).display !== 'none' && newDocBtn) {
      newDocBtn.click();
    }
  }

  function insertTextIntoKaakithamDoc(text) {
    const pagesWrap = document.getElementById('pagesWrapper');
    if (!pagesWrap) return false;
    ensureWordWorkspaceOpen();
    setTimeout(() => {
      const target = document.querySelector('#pagesWrapper .doc-page:not(.ppt-slide) .page-content, #pagesWrapper .doc-page:not(.ppt-slide)') || pagesWrap;
      const div = document.createElement('div');
      div.style.cssText = 'margin:10px 0;line-height:1.65;white-space:pre-wrap;font-size:14px;';
      div.textContent = text;
      target.appendChild(div);
    }, 180);
    return true;
  }

  async function runOcrAndShowSheet(pg, showSummary) {
    if (!ov || !pg) return;
    const existing = ov.querySelector('#kkAsOcrSheet');
    if (existing) existing.remove();

    const cached = isLangCachedOffline(activeOcrLang);
    const sheet = document.createElement('div');
    sheet.id = 'kkAsOcrSheet';
    sheet.className = 'kk-as-ocr-sheet';
    sheet.innerHTML = `
      <div class="kk-as-ocr-head">
        <span id="kkAsOcrTitle">\uD83D\uDD0D Offline OCR</span>
        <button type="button" class="kk-as-icon-btn" id="kkAsOcrClose" style="width:30px;height:30px;font-size:13px;">\u2715</button>
      </div>
      <div class="kk-as-ocr-bar-row">
        <select class="kk-as-ocr-lang" id="kkAsOcrLang" aria-label="OCR Language">
          ${OCR_LANGS.map((l) => `<option value="${l.id}" ${l.id === activeOcrLang ? 'selected' : ''}>${l.label}</option>`).join('')}
        </select>
        <span class="kk-as-ocr-pill ${cached ? '' : 'loading'}" id="kkAsOcrPill">${cached ? '\u2713 Offline Ready' : '1st-Time Cache'}</span>
        ${pages.length > 1 ? `<button type="button" class="kk-as-ocr-mini-btn" id="kkAsOcrAll">Scan All (${pages.length})</button>` : ''}
      </div>
      <div class="kk-as-ocr-progress" id="kkAsOcrProgWrap"><div class="kk-as-ocr-progress-fill" id="kkAsOcrProgFill"></div></div>
      <div class="kk-as-ocr-summary" id="kkAsOcrSummary" style="display:none;"></div>
      <textarea class="kk-as-ocr-text" id="kkAsOcrText" placeholder="Extracting text from your scan..."></textarea>
      <div class="kk-as-ocr-actions">
        <button type="button" id="kkAsOcrCopy">Copy</button>
        <button type="button" id="kkAsOcrSaveTxt">Save .txt</button>
        <button type="button" id="kkAsOcrToWord">Insert Word</button>
        <button type="button" class="primary" id="kkAsOcrAskAi">\u2728 Ask AI</button>
      </div>
    `;
    ov.appendChild(sheet);

    const titleEl = sheet.querySelector('#kkAsOcrTitle');
    const pillEl = sheet.querySelector('#kkAsOcrPill');
    const progWrap = sheet.querySelector('#kkAsOcrProgWrap');
    const progFill = sheet.querySelector('#kkAsOcrProgFill');
    const sumEl = sheet.querySelector('#kkAsOcrSummary');
    const txtEl = sheet.querySelector('#kkAsOcrText');
    const langSel = sheet.querySelector('#kkAsOcrLang');
    sheet.querySelector('#kkAsOcrClose').onclick = () => sheet.remove();

    const setProgress = (label, pct) => {
      if (titleEl) titleEl.textContent = '\u2728 ' + label + (pct > 0 && pct < 100 ? ' ' + pct + '%' : '');
      if (progWrap) progWrap.style.display = 'block';
      if (progFill) progFill.style.width = Math.max(4, Math.min(100, pct)) + '%';
    };

    const runForCurrentPage = async (forceRescan) => {
      if (!forceRescan && pg.ocrText && pg.ocrLang === activeOcrLang) {
        if (progWrap) progWrap.style.display = 'none';
        txtEl.value = pg.ocrText;
        titleEl.textContent = `\u2705 Extracted (${pg.ocrText.split(/\s+/).filter(Boolean).length} words)`;
        if (showSummary) {
          sumEl.style.display = 'block';
          sumEl.innerHTML = '<strong>Quick Summary:</strong><br>' + buildOfflineSummary(pg.ocrText).replace(/\n/g, '<br>');
        }
        return;
      }
      sumEl.style.display = 'none';
      txtEl.value = '';
      setProgress('Loading offline engine...', 10);
      try {
        const text = await recognizeSinglePage(pg, activeOcrLang, setProgress);
        if (progWrap) progWrap.style.display = 'none';
        if (pillEl) { pillEl.textContent = '\u2713 Offline Ready'; pillEl.classList.remove('loading'); }
        txtEl.value = text || 'No clear readable text detected on this scan. Try Clean Doc filter or another language.';
        const wordCount = text ? text.split(/\s+/).filter(Boolean).length : 0;
        titleEl.textContent = text ? `\u2705 Extracted (${wordCount} words)` : '\u2728 No Clear Text Found';
        if (showSummary && text) {
          sumEl.style.display = 'block';
          sumEl.innerHTML = '<strong>Quick Summary:</strong><br>' + buildOfflineSummary(text).replace(/\n/g, '<br>');
        }
      } catch (err) {
        if (progWrap) progWrap.style.display = 'none';
        titleEl.textContent = '\u26A0 OCR Needs 1st-Time Online Cache';
        txtEl.value = 'Connect once to cache the offline OCR language model (' + activeOcrLang + '). After caching once, OCR works 100% offline.';
      }
    };

    langSel.onchange = () => {
      activeOcrLang = langSel.value;
      try { localStorage.setItem('kk_ocr_lang', activeOcrLang); } catch (_) {}
      const isC = isLangCachedOffline(activeOcrLang);
      if (pillEl) {
        pillEl.textContent = isC ? '\u2713 Offline Ready' : '1st-Time Cache';
        pillEl.classList.toggle('loading', !isC);
      }
      runForCurrentPage(true);
    };

    const scanAllBtn = sheet.querySelector('#kkAsOcrAll');
    if (scanAllBtn) {
      scanAllBtn.onclick = async () => {
        scanAllBtn.disabled = true;
        sumEl.style.display = 'none';
        const parts = [];
        try {
          for (let i = 0; i < pages.length; i++) {
            const p = pages[i];
            const text = await recognizeSinglePage(p, activeOcrLang, (lbl, pct) => {
              const overall = Math.round(((i + pct / 100) / pages.length) * 100);
              setProgress(`Page ${i + 1}/${pages.length}: ${lbl}`, overall);
            });
            parts.push(`=== Page ${i + 1} ===\n${text || '(No readable text)'}`);
          }
          if (progWrap) progWrap.style.display = 'none';
          if (pillEl) { pillEl.textContent = '\u2713 Offline Ready'; pillEl.classList.remove('loading'); }
          const combined = parts.join('\n\n');
          txtEl.value = combined;
          titleEl.textContent = `\u2705 All ${pages.length} Pages Extracted`;
        } catch (_) {
          if (progWrap) progWrap.style.display = 'none';
          titleEl.textContent = '\u26A0 Batch OCR Interrupted';
        } finally {
          scanAllBtn.disabled = false;
        }
      };
    }

    sheet.querySelector('#kkAsOcrCopy').onclick = async () => {
      try {
        await navigator.clipboard.writeText(txtEl.value);
        titleEl.textContent = '\u2713 Copied to clipboard';
      } catch (_) {}
    };
    sheet.querySelector('#kkAsOcrSaveTxt').onclick = () => {
      const content = txtEl.value.trim();
      if (!content) return;
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      triggerDownload(blob, `Kaakitham_OCR_${new Date().toISOString().slice(0, 10)}.txt`);
      titleEl.textContent = '\u2713 Saved .txt file';
    };
    sheet.querySelector('#kkAsOcrToWord').onclick = () => {
      if (txtEl.value.trim()) {
        insertTextIntoKaakithamDoc(txtEl.value.trim());
        close();
      }
    };
    sheet.querySelector('#kkAsOcrAskAi').onclick = () => {
      const content = txtEl.value.trim();
      if (content) {
        try { navigator.clipboard.writeText(content); } catch (_) {}
      }
      close();
      if (global.KaakithamAiBridge && global.KaakithamAiBridge.openCopilot) {
        setTimeout(() => global.KaakithamAiBridge.openCopilot(), 250);
      }
    };

    runForCurrentPage(false);
  }

  function insertScannedPagesIntoKaakitham(scanPages) {
    const pagesWrap = document.getElementById('pagesWrapper');
    if (pagesWrap) {
      ensureWordWorkspaceOpen();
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
      }, 180);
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
