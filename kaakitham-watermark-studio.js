/*!
 * Kaakitham Watermark Remover, Watermark Studio & Signature Pad (Phase A)
 * 100% Local-First Browser Document & Image Cleanup Suite:
 *   1. Watermark Remover:
 *      - Smart Inpaint / Patch Brush (radial boundary-aware interpolation + feather blend)
 *        for removing stamps, logos, dates, or watermarks from images & PDF pages.
 *      - Document Light-Watermark Cleaner (preserves dark text, strips faint gray/colored
 *        diagonal watermarks on white-background scans & PDFs).
 *      - Undo history, Before/After toggle, Export clean PNG, or Insert into Document/Slide.
 *   2. Add Custom Watermark:
 *      - Diagonal or Tiled text watermark (opacity, angle, size, color) applied to
 *        current page/slide or entire deck, with 1-click Remove Watermark.
 *   3. Signature Pad:
 *      - Smooth canvas drawing, cursive typed signature, or image upload -> insert as
 *        draggable transparent PNG onto any page/slide or download.
 */
(function (global) {
  'use strict';

  if (global.__kaakithamWatermarkStudioLoaded) return;
  global.__kaakithamWatermarkStudioLoaded = true;

  let overlayEl = null;
  let activeTab = 'remove'; // remove | add | sign
  let dockTimer = null;

  // Watermark Remover Canvas State
  const rem = {
    canvas: null,
    ctx: null,
    origImageData: null,
    history: [],
    painting: false,
    brushSize: 24,
    mode: 'brush', // brush | docclean
    threshold: 185,
    showOrig: false,
    maskCanvas: null,
    maskCtx: null,
    hasImage: false
  };

  // Signature Pad State
  const sig = {
    canvas: null,
    ctx: null,
    drawing: false,
    color: '#0f172a',
    size: 3,
    lastX: 0,
    lastY: 0
  };

  // =========================================================================
  // 1. STYLES
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('kk-wm-styles')) return;
    const style = document.createElement('style');
    style.id = 'kk-wm-styles';
    style.textContent = `
      .kk-wm-nav-btn {
        display: inline-flex; align-items: center; gap: 5px;
        padding: 5px 11px; margin-left: 6px; border-radius: 7px;
        border: 1px solid #0d9488;
        background: linear-gradient(135deg, #14b8a6, #0f766e);
        color: #fff; font-size: 12px; font-weight: 600; cursor: pointer;
        box-shadow: 0 2px 6px rgba(13,148,136,0.28);
        transition: transform .15s, box-shadow .15s; white-space: nowrap;
      }
      .kk-wm-nav-btn:hover { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(13,148,136,0.42); }

      #kk-wm-overlay {
        position: fixed; inset: 0; z-index: 999994;
        background: rgba(15, 23, 42, 0.74); backdrop-filter: blur(5px);
        display: none; align-items: center; justify-content: center;
        padding: 16px;
        font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      }
      #kk-wm-overlay.open { display: flex; }

      .kk-wm-modal {
        width: min(1100px, 96vw); height: min(740px, 92vh);
        background: #ffffff; border-radius: 14px; overflow: hidden;
        display: flex; flex-direction: column;
        box-shadow: 0 24px 64px rgba(0,0,0,0.42);
        border: 1px solid #e2e8f0;
      }
      .kk-wm-head {
        display: flex; align-items: center; justify-content: space-between;
        padding: 12px 18px; border-bottom: 1px solid #e2e8f0;
        background: linear-gradient(90deg, #f0fdfa, #ffffff); gap: 10px; flex-wrap: wrap;
      }
      .kk-wm-title { font-size: 15px; font-weight: 700; color: #0f172a; }
      .kk-wm-tabs { display: flex; gap: 6px; flex-wrap: wrap; }
      .kk-wm-tab {
        padding: 6px 13px; border-radius: 8px; border: 1px solid #cbd5e1;
        background: #fff; color: #334155; font-size: 12px; font-weight: 600; cursor: pointer;
      }
      .kk-wm-tab.active { background: #0f766e; border-color: #0f766e; color: #fff; }
      .kk-wm-close {
        width: 30px; height: 30px; border-radius: 8px; border: 1px solid #e2e8f0;
        background: #fff; color: #475569; font-size: 18px; cursor: pointer;
      }
      .kk-wm-close:hover { background: #fee2e2; color: #dc2626; }

      .kk-wm-body { flex: 1; min-height: 0; overflow: hidden; display: flex; }
      .kk-wm-pane { display: none; width: 100%; height: 100%; }
      .kk-wm-pane.active { display: flex; }

      .kk-wm-stage-col {
        flex: 1; min-width: 0; background: #0f172a;
        display: flex; flex-direction: column; align-items: center; justify-content: center;
        padding: 16px; gap: 10px; overflow: hidden; position: relative;
      }
      .kk-wm-canvas-wrap {
        position: relative; max-width: 100%; max-height: 100%;
        display: flex; align-items: center; justify-content: center;
        border-radius: 8px; overflow: hidden;
        box-shadow: 0 16px 40px rgba(0,0,0,0.5);
        background: repeating-conic-gradient(#1e293b 0% 25%, #0f172a 0% 50%) 50% / 18px 18px;
      }
      #kkWmCanvas {
        display: block; max-width: 100%; max-height: 520px;
        cursor: crosshair; touch-action: none;
      }
      .kk-wm-empty {
        color: #94a3b8; text-align: center; padding: 36px; font-size: 13px;
        border: 2px dashed #334155; border-radius: 12px; max-width: 420px;
      }

      .kk-wm-side {
        width: 320px; flex-shrink: 0; border-left: 1px solid #e2e8f0;
        background: #f8fafc; overflow-y: auto; padding: 14px 16px;
        display: flex; flex-direction: column; gap: 11px;
      }
      .kk-wm-field label {
        display: block; font-size: 11px; font-weight: 700; color: #475569;
        margin-bottom: 4px; text-transform: uppercase; letter-spacing: .03em;
      }
      .kk-wm-field input[type="text"],
      .kk-wm-field input[type="number"],
      .kk-wm-field select {
        width: 100%; box-sizing: border-box; padding: 7px 9px;
        border: 1px solid #cbd5e1; border-radius: 8px; font-size: 12.5px;
        background: #fff; color: #0f172a;
      }
      .kk-wm-field input[type="range"] { width: 100%; accent-color: #0f766e; }
      .kk-wm-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
      .kk-wm-row > * { flex: 1; min-width: 90px; }

      .kk-wm-btn {
        padding: 8px 12px; border-radius: 8px; font-size: 12px; font-weight: 600;
        cursor: pointer; border: 1px solid #cbd5e1; background: #fff; color: #0f172a;
        display: inline-flex; align-items: center; justify-content: center; gap: 5px;
      }
      .kk-wm-btn:hover { background: #f1f5f9; }
      .kk-wm-btn.primary {
        background: linear-gradient(135deg, #14b8a6, #0f766e);
        border-color: #0f766e; color: #fff;
      }
      .kk-wm-btn.danger { color: #dc2626; border-color: #fecaca; background: #fef2f2; }

      #kkSigCanvas {
        background: #ffffff; border: 2px dashed #cbd5e1; border-radius: 10px;
        width: 100%; max-width: 620px; height: 240px; cursor: crosshair; touch-action: none;
      }

      .kk-wm-toast {
        position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%);
        z-index: 999999; background: #0f172a; color: #fff; padding: 9px 16px;
        border-radius: 999px; font-size: 12px; font-weight: 600;
        box-shadow: 0 10px 28px rgba(0,0,0,0.35);
      }
    `;
    document.head.appendChild(style);
  }

  function toast(msg) {
    const t = document.createElement('div');
    t.className = 'kk-wm-toast';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2400);
  }

  function isVis(el) {
    if (!el || !document.body.contains(el)) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  function getActivePages(scope) {
    const pptRoot = document.getElementById('kkt-ppt-root');
    if (pptRoot && isVis(pptRoot)) {
      const inners = Array.from(pptRoot.querySelectorAll('.kkt-ppt-fit-box'))
        .map(b => b.querySelector('.kkt-ppt-fit-inner')).filter(Boolean);
      if (inners.length) {
        if (scope === 'current') {
          const thumbs = Array.from(pptRoot.querySelectorAll('.kkt-ppt-thumb'));
          const idx = Math.max(0, thumbs.findIndex(t => t.classList.contains('kkt-ppt-thumb-active')));
          return [inners[idx] || inners[0]];
        }
        return inners;
      }
    }
    const native = Array.from(document.querySelectorAll('#pagesWrapper .doc-page')).filter(isVis);
    if (!native.length) return [];
    if (scope === 'current') {
      if (typeof global.activePageIndex === 'number' && native[global.activePageIndex]) {
        return [native[global.activePageIndex]];
      }
      return [native.find(el => el.classList.contains('active')) || native[0]];
    }
    return native;
  }

  // =========================================================================
  // 2. WATERMARK REMOVER ENGINE (INPAINT BRUSH + LIGHT WATERMARK CLEANER)
  // =========================================================================
  function pushHistory() {
    if (!rem.ctx || !rem.hasImage) return;
    const snap = rem.ctx.getImageData(0, 0, rem.canvas.width, rem.canvas.height);
    rem.history.push(snap);
    if (rem.history.length > 20) rem.history.shift();
  }

  function loadImageOntoRemover(img) {
    const maxDim = 1400;
    let w = img.naturalWidth || img.width;
    let h = img.naturalHeight || img.height;
    if (w > maxDim || h > maxDim) {
      const sc = Math.min(maxDim / w, maxDim / h);
      w = Math.round(w * sc);
      h = Math.round(h * sc);
    }
    rem.canvas.width = w;
    rem.canvas.height = h;
    rem.ctx.clearRect(0, 0, w, h);
    rem.ctx.drawImage(img, 0, 0, w, h);

    rem.maskCanvas = document.createElement('canvas');
    rem.maskCanvas.width = w;
    rem.maskCanvas.height = h;
    rem.maskCtx = rem.maskCanvas.getContext('2d');

    rem.origImageData = rem.ctx.getImageData(0, 0, w, h);
    rem.history = [rem.ctx.getImageData(0, 0, w, h)];
    rem.hasImage = true;

    overlayEl.querySelector('#kkWmEmpty').style.display = 'none';
    overlayEl.querySelector('#kkWmCanvasWrap').style.display = 'flex';
  }

  async function handleRemoverFile(file) {
    if (!file) return;
    if (file.name.toLowerCase().endsWith('.pdf') && global.pdfjsLib) {
      try {
        toast('Rendering PDF page 1 for cleanup…');
        const buf = await file.arrayBuffer();
        const pdf = await global.pdfjsLib.getDocument({ data: buf }).promise;
        const page = await pdf.getPage(1);
        const vp = page.getViewport({ scale: 1.8 });
        const tmp = document.createElement('canvas');
        tmp.width = vp.width;
        tmp.height = vp.height;
        await page.render({ canvasContext: tmp.getContext('2d'), viewport: vp }).promise;
        const img = new Image();
        img.onload = () => loadImageOntoRemover(img);
        img.src = tmp.toDataURL('image/png');
      } catch (err) {
        toast('Could not load PDF page: ' + err.message);
      }
      return;
    }

    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { loadImageOntoRemover(img); URL.revokeObjectURL(url); };
    img.onerror = () => { URL.revokeObjectURL(url); toast('Invalid image file.'); };
    img.src = url;
  }

  // Radial boundary-aware inpainting for a brushed region
  function inpaintMaskedRegion() {
    if (!rem.hasImage || !rem.maskCtx) return;
    const w = rem.canvas.width, h = rem.canvas.height;
    const imgData = rem.ctx.getImageData(0, 0, w, h);
    const maskData = rem.maskCtx.getImageData(0, 0, w, h).data;
    const d = imgData.data;

    // Collect masked pixels
    let minX = w, minY = h, maxX = 0, maxY = 0, count = 0;
    const isMasked = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        if (maskData[idx * 4 + 3] > 20) {
          isMasked[idx] = 1;
          count++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (!count) return;

    // Iterative inward boundary diffusion (fast & smooth for stamps/watermarks)
    const remaining = new Uint8Array(isMasked);
    const dirs = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
    let passLeft = count;
    let safety = 0;

    while (passLeft > 0 && safety < 220) {
      safety++;
      const filledThisPass = [];
      for (let y = Math.max(1, minY); y <= Math.min(h - 2, maxY); y++) {
        for (let x = Math.max(1, minX); x <= Math.min(w - 2, maxX); x++) {
          const idx = y * w + x;
          if (!remaining[idx]) continue;
          let r = 0, g = 0, b = 0, n = 0;
          for (let k = 0; k < dirs.length; k++) {
            const nx = x + dirs[k][0], ny = y + dirs[k][1];
            const nIdx = ny * w + nx;
            if (!remaining[nIdx]) {
              const p = nIdx * 4;
              r += d[p]; g += d[p + 1]; b += d[p + 2]; n++;
            }
          }
          if (n > 0) {
            filledThisPass.push([idx, Math.round(r / n), Math.round(g / n), Math.round(b / n)]);
          }
        }
      }
      if (!filledThisPass.length) break;
      for (let i = 0; i < filledThisPass.length; i++) {
        const [idx, r, g, b] = filledThisPass[i];
        const p = idx * 4;
        d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = 255;
        remaining[idx] = 0;
        passLeft--;
      }
    }

    // Light 1-pass smoothing across healed area for seamless feathering
    const copy = new Uint8ClampedArray(d);
    for (let y = Math.max(1, minY); y <= Math.min(h - 2, maxY); y++) {
      for (let x = Math.max(1, minX); x <= Math.min(w - 2, maxX); x++) {
        const idx = y * w + x;
        if (!isMasked[idx]) continue;
        let r = 0, g = 0, b = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const p = ((y + dy) * w + (x + dx)) * 4;
            r += copy[p]; g += copy[p + 1]; b += copy[p + 2];
          }
        }
        const p = idx * 4;
        d[p] = Math.round(r / 9);
        d[p + 1] = Math.round(g / 9);
        d[p + 2] = Math.round(b / 9);
      }
    }

    rem.ctx.putImageData(imgData, 0, 0);
    rem.maskCtx.clearRect(0, 0, w, h);
    pushHistory();
  }

  // Light-watermark cleaner for white-background documents & scanned PDFs
  function runDocumentWatermarkClean(threshold) {
    if (!rem.hasImage) return toast('Upload an image or PDF page first.');
    const w = rem.canvas.width, h = rem.canvas.height;
    const base = new ImageData(new Uint8ClampedArray(rem.origImageData.data), w, h);
    const d = base.data;
    const t = Number(threshold) || 185;

    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
      const sat = maxC > 0 ? (maxC - minC) / maxC : 0;

      // Strip light gray or pastel colored watermarks while keeping dark body text crisp
      if (lum >= t || (lum >= t - 28 && sat > 0.14 && lum > 135)) {
        d[i] = 255; d[i + 1] = 255; d[i + 2] = 255;
      }
    }
    rem.ctx.putImageData(base, 0, 0);
    pushHistory();
    toast('Cleaned light document watermark!');
  }

  function canvasCoords(canvas, e) {
    const r = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: (clientX - r.left) * (canvas.width / r.width),
      y: (clientY - r.top) * (canvas.height / r.height)
    };
  }

  // =========================================================================
  // 3. ADD / REMOVE CUSTOM PAGE WATERMARK
  // =========================================================================
  function applyPageWatermark(scope) {
    const pages = getActivePages(scope);
    if (!pages.length) return toast('Open a document or PPT presentation first.');
    const text = (overlayEl.querySelector('#kkWmAddText').value || 'CONFIDENTIAL').trim();
    const color = overlayEl.querySelector('#kkWmAddColor').value || '#64748b';
    const opacity = Number(overlayEl.querySelector('#kkWmAddOp').value) / 100;
    const angle = Number(overlayEl.querySelector('#kkWmAddAngle').value) || -32;
    const tiled = overlayEl.querySelector('#kkWmAddStyle').value === 'tiled';

    pages.forEach(p => {
      p.querySelectorAll('.kk-custom-watermark').forEach(n => n.remove());
      if (getComputedStyle(p).position === 'static') p.style.position = 'relative';
      const layer = document.createElement('div');
      layer.className = 'kk-custom-watermark';
      layer.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:22;display:flex;align-items:center;justify-content:center;';

      if (tiled) {
        const items = [];
        for (let i = 0; i < 9; i++) {
          items.push(`<span style="transform:rotate(${angle}deg);font-size:28px;font-weight:900;letter-spacing:.14em;color:${color};opacity:${opacity};white-space:nowrap;">${text.replace(/</g,'&lt;')}</span>`);
        }
        layer.style.display = 'grid';
        layer.style.gridTemplateColumns = 'repeat(3, 1fr)';
        layer.style.placeItems = 'center';
        layer.innerHTML = items.join('');
      } else {
        layer.innerHTML = `<span style="transform:rotate(${angle}deg);font-size:68px;font-weight:900;letter-spacing:.16em;color:${color};opacity:${opacity};white-space:nowrap;">${text.replace(/</g,'&lt;')}</span>`;
      }
      p.appendChild(layer);
    });
    toast(`Applied watermark to ${scope === 'all' ? pages.length + ' page(s)' : 'current page'}!`);
  }

  function clearPageWatermarks() {
    document.querySelectorAll('.kk-custom-watermark').forEach(n => n.remove());
    toast('Removed all Kaakitham page watermarks.');
  }

  // =========================================================================
  // 4. SIGNATURE PAD
  // =========================================================================
  function renderTypedSignature() {
    const txt = (overlayEl.querySelector('#kkSigText').value || '').trim();
    if (!txt || !sig.ctx) return;
    sig.ctx.clearRect(0, 0, sig.canvas.width, sig.canvas.height);
    sig.ctx.fillStyle = sig.color;
    sig.ctx.font = 'italic 68px "Brush Script MT", "Segoe Script", Georgia, cursive';
    sig.ctx.textAlign = 'center';
    sig.ctx.textBaseline = 'middle';
    sig.ctx.fillText(txt, sig.canvas.width / 2, sig.canvas.height / 2);
  }

  function insertImageToActivePage(dataUrl, widthPx) {
    const pages = getActivePages('current');
    if (!pages.length) return toast('Open a document or PPT slide first.');
    const target = pages[0];
    if (getComputedStyle(target).position === 'static') target.style.position = 'relative';
    const box = document.createElement('div');
    box.className = 'floating-box';
    box.style.cssText = `position:absolute;right:48px;bottom:48px;width:${widthPx}px;padding:4px;z-index:26;cursor:move;`;
    box.innerHTML = `<img src="${dataUrl}" alt="Inserted Graphic" style="width:100%;height:auto;display:block;pointer-events:none;">`;
    target.appendChild(box);
    toast('Inserted onto active page/slide!');
    closeModal();
  }

  // =========================================================================
  // 5. MODAL UI
  // =========================================================================
  function switchTab(tab) {
    activeTab = tab;
    overlayEl.querySelectorAll('.kk-wm-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    overlayEl.querySelectorAll('.kk-wm-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === tab));
  }

  function buildModal() {
    if (overlayEl) return overlayEl;
    overlayEl = document.createElement('div');
    overlayEl.id = 'kk-wm-overlay';
    overlayEl.innerHTML = `
      <div class="kk-wm-modal">
        <div class="kk-wm-head">
          <div class="kk-wm-title">🧹 Watermark Remover, Watermark &amp; Signature Studio</div>
          <div class="kk-wm-tabs">
            <button type="button" class="kk-wm-tab active" data-tab="remove">1. Watermark Remover</button>
            <button type="button" class="kk-wm-tab" data-tab="add">2. Add Watermark</button>
            <button type="button" class="kk-wm-tab" data-tab="sign">3. Signature Pad</button>
          </div>
          <button type="button" class="kk-wm-close" id="kkWmClose">×</button>
        </div>

        <div class="kk-wm-body">
          <!-- TAB 1: WATERMARK REMOVER -->
          <div class="kk-wm-pane active" data-pane="remove">
            <div class="kk-wm-stage-col">
              <div class="kk-wm-empty" id="kkWmEmpty">
                <div style="font-size:30px;margin-bottom:8px;">🧹</div>
                <strong style="color:#f8fafc;">Upload an Image or PDF Page to Clean</strong><br>
                Paint directly over stamps, dates, or watermarks to erase them cleanly—or use Document Cleaner for faint background watermarks.
              </div>
              <div class="kk-wm-canvas-wrap" id="kkWmCanvasWrap" style="display:none;">
                <canvas id="kkWmCanvas"></canvas>
              </div>
            </div>
            <div class="kk-wm-side">
              <div class="kk-wm-field">
                <label>1. Load Image or PDF Page</label>
                <input type="file" id="kkWmFile" accept="image/*,.pdf">
              </div>

              <div class="kk-wm-field">
                <label>2. Smart Erase Brush Size: <span id="kkWmBrushVal">24</span>px</label>
                <input type="range" id="kkWmBrush" min="8" max="70" value="24">
                <div style="font-size:11px;color:#64748b;">Paint over any watermark or logo; release mouse to auto-heal.</div>
              </div>

              <div class="kk-wm-field" style="border-top:1px solid #e2e8f0;padding-top:10px;">
                <label>3. Document Light-Watermark Cleaner (<span id="kkWmThrVal">185</span>)</label>
                <input type="range" id="kkWmThr" min="130" max="235" value="185">
                <button type="button" class="kk-wm-btn" id="kkWmAutoClean" style="width:100%;margin-top:6px;">✨ Auto-Strip Light Document Watermark</button>
              </div>

              <div class="kk-wm-row" style="border-top:1px solid #e2e8f0;padding-top:10px;">
                <button type="button" class="kk-wm-btn" id="kkWmUndo">↶ Undo</button>
                <button type="button" class="kk-wm-btn" id="kkWmCompare">👁 Hold Before</button>
                <button type="button" class="kk-wm-btn danger" id="kkWmReset">Reset</button>
              </div>

              <div class="kk-wm-row" style="margin-top:auto;">
                <button type="button" class="kk-wm-btn" id="kkWmInsertClean">➕ Insert to Page</button>
                <button type="button" class="kk-wm-btn primary" id="kkWmDownload">⬇ Save Clean PNG</button>
              </div>
            </div>
          </div>

          <!-- TAB 2: ADD / REMOVE PAGE WATERMARK -->
          <div class="kk-wm-pane" data-pane="add">
            <div class="kk-wm-stage-col" style="background:#f1f5f9;">
              <div id="kkWmPreviewPage" style="width:520px;max-width:92%;aspect-ratio:16/9;background:#fff;border-radius:10px;box-shadow:0 12px 32px rgba(0,0,0,0.14);position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center;">
                <span id="kkWmPreviewSpan" style="font-size:48px;font-weight:900;letter-spacing:.14em;color:#64748b;opacity:0.18;transform:rotate(-32deg);">CONFIDENTIAL</span>
              </div>
            </div>
            <div class="kk-wm-side">
              <div class="kk-wm-field"><label>Watermark Text</label><input type="text" id="kkWmAddText" value="CONFIDENTIAL"></div>
              <div class="kk-wm-field"><label>Layout Style</label>
                <select id="kkWmAddStyle"><option value="single">Single Center Diagonal</option><option value="tiled">3×3 Tiled Grid</option></select>
              </div>
              <div class="kk-wm-row">
                <div class="kk-wm-field"><label>Color</label><input type="color" id="kkWmAddColor" value="#64748b" style="width:100%;height:34px;border:1px solid #cbd5e1;border-radius:7px;"></div>
                <div class="kk-wm-field"><label>Angle (°)</label><input type="number" id="kkWmAddAngle" value="-32"></div>
              </div>
              <div class="kk-wm-field"><label>Opacity: <span id="kkWmAddOpVal">18</span>%</label><input type="range" id="kkWmAddOp" min="5" max="60" value="18"></div>
              <div class="kk-wm-row" style="margin-top:auto;">
                <button type="button" class="kk-wm-btn" id="kkWmApplyOne">Current Page</button>
                <button type="button" class="kk-wm-btn primary" id="kkWmApplyAll">All Pages/Slides</button>
              </div>
              <button type="button" class="kk-wm-btn danger" id="kkWmClearAll">🗑 Remove Watermarks from Deck</button>
            </div>
          </div>

          <!-- TAB 3: SIGNATURE PAD -->
          <div class="kk-wm-pane" data-pane="sign">
            <div class="kk-wm-stage-col" style="background:#f1f5f9;">
              <canvas id="kkSigCanvas" width="620" height="240"></canvas>
              <div style="font-size:12px;color:#475569;">Draw with mouse/touch above, or type your name on the right.</div>
            </div>
            <div class="kk-wm-side">
              <div class="kk-wm-field"><label>Ink Color</label><input type="color" id="kkSigColor" value="#0f172a" style="width:100%;height:34px;border:1px solid #cbd5e1;border-radius:7px;"></div>
              <div class="kk-wm-field"><label>Pen Thickness</label><input type="range" id="kkSigSize" min="1" max="8" value="3"></div>
              <div class="kk-wm-field">
                <label>Or Type Signature</label>
                <input type="text" id="kkSigText" placeholder="e.g. Vishnu Kumar">
                <button type="button" class="kk-wm-btn" id="kkSigRenderText" style="width:100%;margin-top:6px;">✒ Render Cursive Signature</button>
              </div>
              <div class="kk-wm-row" style="margin-top:auto;">
                <button type="button" class="kk-wm-btn danger" id="kkSigClear">Clear</button>
                <button type="button" class="kk-wm-btn" id="kkSigDl">⬇ PNG</button>
              </div>
              <button type="button" class="kk-wm-btn primary" id="kkSigInsert">➕ Insert Signature to Page</button>
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(overlayEl);

    overlayEl.addEventListener('click', e => { if (e.target === overlayEl) closeModal(); });
    overlayEl.querySelector('#kkWmClose').addEventListener('click', closeModal);
    overlayEl.querySelectorAll('.kk-wm-tab').forEach(b => b.addEventListener('click', () => switchTab(b.dataset.tab)));

    // --- Tab 1: Watermark Remover Bindings ---
    rem.canvas = overlayEl.querySelector('#kkWmCanvas');
    rem.ctx = rem.canvas.getContext('2d', { willReadFrequently: true });

    overlayEl.querySelector('#kkWmFile').addEventListener('change', e => handleRemoverFile(e.target.files[0]));
    overlayEl.querySelector('#kkWmBrush').addEventListener('input', e => {
      rem.brushSize = Number(e.target.value);
      overlayEl.querySelector('#kkWmBrushVal').textContent = e.target.value;
    });
    overlayEl.querySelector('#kkWmThr').addEventListener('input', e => {
      rem.threshold = Number(e.target.value);
      overlayEl.querySelector('#kkWmThrVal').textContent = e.target.value;
    });
    overlayEl.querySelector('#kkWmAutoClean').addEventListener('click', () => runDocumentWatermarkClean(rem.threshold));

    const startPaint = e => {
      if (!rem.hasImage) return;
      rem.painting = true;
      const pt = canvasCoords(rem.canvas, e);
      rem.maskCtx.fillStyle = 'rgba(239,68,68,0.8)';
      rem.maskCtx.beginPath();
      rem.maskCtx.arc(pt.x, pt.y, rem.brushSize / 2, 0, Math.PI * 2);
      rem.maskCtx.fill();
      rem.ctx.fillStyle = 'rgba(239,68,68,0.45)';
      rem.ctx.beginPath();
      rem.ctx.arc(pt.x, pt.y, rem.brushSize / 2, 0, Math.PI * 2);
      rem.ctx.fill();
    };
    const movePaint = e => {
      if (!rem.painting || !rem.hasImage) return;
      const pt = canvasCoords(rem.canvas, e);
      rem.maskCtx.fillStyle = 'rgba(239,68,68,0.8)';
      rem.maskCtx.beginPath();
      rem.maskCtx.arc(pt.x, pt.y, rem.brushSize / 2, 0, Math.PI * 2);
      rem.maskCtx.fill();
      rem.ctx.fillStyle = 'rgba(239,68,68,0.45)';
      rem.ctx.beginPath();
      rem.ctx.arc(pt.x, pt.y, rem.brushSize / 2, 0, Math.PI * 2);
      rem.ctx.fill();
    };
    const endPaint = () => {
      if (!rem.painting) return;
      rem.painting = false;
      // Restore clean pre-stroke pixels then run inpaint on masked region
      if (rem.history.length) {
        rem.ctx.putImageData(rem.history[rem.history.length - 1], 0, 0);
      }
      inpaintMaskedRegion();
    };

    rem.canvas.addEventListener('mousedown', startPaint);
    rem.canvas.addEventListener('mousemove', movePaint);
    window.addEventListener('mouseup', endPaint);
    rem.canvas.addEventListener('touchstart', e => { e.preventDefault(); startPaint(e); }, { passive: false });
    rem.canvas.addEventListener('touchmove', e => { e.preventDefault(); movePaint(e); }, { passive: false });
    window.addEventListener('touchend', endPaint);

    overlayEl.querySelector('#kkWmUndo').addEventListener('click', () => {
      if (rem.history.length <= 1) return toast('Nothing to undo.');
      rem.history.pop();
      rem.ctx.putImageData(rem.history[rem.history.length - 1], 0, 0);
    });
    overlayEl.querySelector('#kkWmReset').addEventListener('click', () => {
      if (!rem.origImageData) return;
      rem.ctx.putImageData(rem.origImageData, 0, 0);
      rem.history = [rem.ctx.getImageData(0, 0, rem.canvas.width, rem.canvas.height)];
      toast('Reset to original image.');
    });
    const cmpBtn = overlayEl.querySelector('#kkWmCompare');
    cmpBtn.addEventListener('mousedown', () => { if (rem.origImageData) rem.ctx.putImageData(rem.origImageData, 0, 0); });
    cmpBtn.addEventListener('mouseup', () => { if (rem.history.length) rem.ctx.putImageData(rem.history[rem.history.length - 1], 0, 0); });
    cmpBtn.addEventListener('mouseleave', () => { if (rem.history.length) rem.ctx.putImageData(rem.history[rem.history.length - 1], 0, 0); });

    overlayEl.querySelector('#kkWmDownload').addEventListener('click', () => {
      if (!rem.hasImage) return toast('Load an image first.');
      rem.canvas.toBlob(b => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(b);
        a.download = 'kaakitham-cleaned.png';
        a.click();
        toast('Saved cleaned PNG!');
      }, 'image/png');
    });
    overlayEl.querySelector('#kkWmInsertClean').addEventListener('click', () => {
      if (!rem.hasImage) return toast('Load an image first.');
      insertImageToActivePage(rem.canvas.toDataURL('image/png'), 420);
    });

    // --- Tab 2: Add Watermark Bindings ---
    const updateWmPrev = () => {
      const sp = overlayEl.querySelector('#kkWmPreviewSpan');
      sp.textContent = overlayEl.querySelector('#kkWmAddText').value || 'CONFIDENTIAL';
      sp.style.color = overlayEl.querySelector('#kkWmAddColor').value;
      const op = overlayEl.querySelector('#kkWmAddOp').value;
      overlayEl.querySelector('#kkWmAddOpVal').textContent = op;
      sp.style.opacity = Number(op) / 100;
      sp.style.transform = `rotate(${overlayEl.querySelector('#kkWmAddAngle').value || -32}deg)`;
    };
    ['#kkWmAddText', '#kkWmAddColor', '#kkWmAddOp', '#kkWmAddAngle'].forEach(s => {
      overlayEl.querySelector(s).addEventListener('input', updateWmPrev);
    });
    overlayEl.querySelector('#kkWmApplyOne').addEventListener('click', () => applyPageWatermark('current'));
    overlayEl.querySelector('#kkWmApplyAll').addEventListener('click', () => applyPageWatermark('all'));
    overlayEl.querySelector('#kkWmClearAll').addEventListener('click', clearPageWatermarks);

    // --- Tab 3: Signature Pad Bindings ---
    sig.canvas = overlayEl.querySelector('#kkSigCanvas');
    sig.ctx = sig.canvas.getContext('2d');
    overlayEl.querySelector('#kkSigColor').addEventListener('input', e => { sig.color = e.target.value; });
    overlayEl.querySelector('#kkSigSize').addEventListener('input', e => { sig.size = Number(e.target.value); });
    overlayEl.querySelector('#kkSigRenderText').addEventListener('click', renderTypedSignature);
    overlayEl.querySelector('#kkSigClear').addEventListener('click', () => sig.ctx.clearRect(0, 0, sig.canvas.width, sig.canvas.height));
    overlayEl.querySelector('#kkSigDl').addEventListener('click', () => {
      sig.canvas.toBlob(b => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(b);
        a.download = 'kaakitham-signature.png';
        a.click();
      }, 'image/png');
    });
    overlayEl.querySelector('#kkSigInsert').addEventListener('click', () => {
      insertImageToActivePage(sig.canvas.toDataURL('image/png'), 210);
    });

    const sigStart = e => {
      sig.drawing = true;
      const pt = canvasCoords(sig.canvas, e);
      sig.lastX = pt.x; sig.lastY = pt.y;
    };
    const sigMove = e => {
      if (!sig.drawing) return;
      const pt = canvasCoords(sig.canvas, e);
      sig.ctx.strokeStyle = sig.color;
      sig.ctx.lineWidth = sig.size;
      sig.ctx.lineCap = 'round';
      sig.ctx.lineJoin = 'round';
      sig.ctx.beginPath();
      sig.ctx.moveTo(sig.lastX, sig.lastY);
      sig.ctx.lineTo(pt.x, pt.y);
      sig.ctx.stroke();
      sig.lastX = pt.x; sig.lastY = pt.y;
    };
    const sigEnd = () => { sig.drawing = false; };
    sig.canvas.addEventListener('mousedown', sigStart);
    sig.canvas.addEventListener('mousemove', sigMove);
    window.addEventListener('mouseup', sigEnd);
    sig.canvas.addEventListener('touchstart', e => { e.preventDefault(); sigStart(e); }, { passive: false });
    sig.canvas.addEventListener('touchmove', e => { e.preventDefault(); sigMove(e); }, { passive: false });
    window.addEventListener('touchend', sigEnd);

    return overlayEl;
  }

  function openModal(tab) {
    buildModal();
    overlayEl.classList.add('open');
    switchTab(tab || 'remove');
  }

  function closeModal() {
    if (overlayEl) overlayEl.classList.remove('open');
  }

  // =========================================================================
  // 6. AUTO-DOCK INTO TOP BAR
  // =========================================================================
  function dockUI() {
    try {
      const navCompress = document.getElementById('navBtnCompress');
      if (navCompress && navCompress.parentElement && !navCompress.parentElement.querySelector('[data-kk-wm-trigger]')) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'kk-wm-nav-btn';
        btn.setAttribute('data-kk-wm-trigger', '1');
        btn.textContent = '🧹 Watermark & Sign';
        btn.title = 'Watermark Remover, Custom Watermark & Signature Pad';
        btn.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); openModal('remove'); });
        navCompress.insertAdjacentElement('afterend', btn);
      }
    } catch (err) {
      console.warn('[KaakithamWatermarkStudio] Dock error:', err);
    }
  }

  function init() {
    injectStyles();
    dockUI();
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && overlayEl && overlayEl.classList.contains('open')) closeModal();
    });
    const obs = new MutationObserver(() => {
      if (dockTimer) clearTimeout(dockTimer);
      dockTimer = setTimeout(dockUI, 260);
    });
    obs.observe(document.body, { childList: true, subtree: true });
    console.info('[KaakithamWatermarkStudio] Loaded Watermark Remover, Add Watermark & Signature Pad.');
  }

  global.KaakithamWatermarkStudio = { open: openModal, close: closeModal, dock: dockUI };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);