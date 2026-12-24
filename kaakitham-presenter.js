/*!
 * Kaakitham Cinema Presenter & Interactive HTML Exporter (Phase 1)
 * Dual-Engine Fullscreen Slideshow for:
 *   1) Uploaded PPTX Workspace (#kkt-ppt-root .kkt-ppt-fit-box > .kkt-ppt-fit-inner)
 *   2) Native Kaakitham PPT / Document Editor (#pagesWrapper .doc-page)
 *
 * Features:
 *   - Preserves live DOM layers: Slide Effects (.kk-fx-layer), Animated Templates,
 *     Brush Shape Masks, drawings, themes, and inline SVG animations.
 *   - 6 Live Transitions: Morph Zoom, Airplane Curtain, Page Curl, Flashlight Sweep,
 *     Slide Push, and Instant Cut.
 *   - Laser Pointer (L) with smooth glowing trail, Auto-Play (A) with progress bar,
 *     Slide Overview Grid (G), Black/White Screen (B/W), Presenter Timer, Auto-Hide HUD.
 *   - 1-Click Export to Standalone Interactive HTML (offline playable animated deck).
 *   - Auto-docks into Kaakitham ribbon & right sidebar + Shift+F5 / F5 shortcut.
 */
(function (global) {
  'use strict';

  if (global.__kaakithamPresenterLoaded) return;
  global.__kaakithamPresenterLoaded = true;

  const TRANSITIONS = [
    { id: 'morph',      label: 'Morph Zoom' },
    { id: 'curtain',    label: 'Airplane Curtain' },
    { id: 'pagecurl',   label: 'Page Curl' },
    { id: 'flashlight', label: 'Flashlight Sweep' },
    { id: 'push',       label: 'Slide Push' },
    { id: 'none',       label: 'Instant Cut' }
  ];

  const state = {
    open: false,
    engine: 'native',
    slides: [], // { html, width, height, bg, title }
    idx: 0,
    transition: 'morph',
    laser: false,
    autoPlay: false,
    autoSec: 5,
    gridOpen: false,
    screenMode: null, // null | 'black' | 'white'
    timerStart: 0,
    timerId: null,
    autoId: null,
    hudTimer: null
  };

  let overlayEl = null;
  let stageEl = null;
  let laserCanvas = null;
  let laserCtx = null;
  let laserTrail = [];
  let laserRaf = null;
  let dockTimer = null;

  // =========================================================================
  // 1. STYLES
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('kk-pres-styles')) return;
    const style = document.createElement('style');
    style.id = 'kk-pres-styles';
    style.textContent = `
      .kk-pres-ribbon-btn {
        display: inline-flex; align-items: center; gap: 5px;
        padding: 5px 11px; margin-left: 6px; border-radius: 7px;
        border: 1px solid #059669;
        background: linear-gradient(135deg, #10b981, #047857);
        color: #fff; font-size: 12px; font-weight: 600; cursor: pointer;
        box-shadow: 0 2px 6px rgba(5,150,105,0.28);
        transition: transform .15s, box-shadow .15s; white-space: nowrap;
      }
      .kk-pres-ribbon-btn:hover { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(5,150,105,0.4); }

      .kk-pres-side-card {
        margin-top: 8px; padding: 10px; border-radius: 10px;
        background: linear-gradient(135deg, #ecfdf5, #d1fae5);
        border: 1px solid #6ee7b7; display: flex; flex-direction: column; gap: 6px;
      }
      .kk-pres-side-row { display: flex; gap: 6px; }
      .kk-pres-side-card button {
        flex: 1; padding: 7px 8px; border-radius: 7px; border: none;
        background: linear-gradient(135deg, #10b981, #047857);
        color: #fff; font-size: 11px; font-weight: 600; cursor: pointer;
      }
      .kk-pres-side-card button.sec {
        background: #fff; color: #065f46; border: 1px solid #6ee7b7;
      }
      .kk-pres-side-card button:hover { filter: brightness(1.05); }

      /* Fullscreen Cinema Overlay */
      #kk-pres-overlay {
        position: fixed; inset: 0; z-index: 999995;
        background: radial-gradient(circle at 50% 45%, #111827 0%, #030712 100%);
        display: none; flex-direction: column; align-items: center; justify-content: center;
        overflow: hidden; user-select: none;
        font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      }
      #kk-pres-overlay.open { display: flex; }
      #kk-pres-overlay.laser-on { cursor: none; }

      .kk-pres-progress {
        position: absolute; top: 0; left: 0; right: 0; height: 3px;
        background: rgba(255,255,255,0.08); z-index: 40;
      }
      .kk-pres-progress-fill {
        height: 100%; width: 0%;
        background: linear-gradient(90deg, #34d399, #6366f1);
        transition: width .3s ease;
      }

      .kk-pres-stage {
        position: relative; width: 100vw; height: 100vh;
        display: flex; align-items: center; justify-content: center;
        perspective: 1600px; overflow: hidden;
      }

      .kk-pres-slide-holder {
        position: absolute;
        transform-origin: center center;
        box-shadow: 0 28px 90px rgba(0,0,0,0.72);
        border-radius: 6px; overflow: hidden;
        background: #ffffff;
        will-change: transform, opacity, clip-path;
      }
      .kk-pres-slide-holder .kk-fx-slide-bar,
      .kk-pres-slide-holder [data-kk-editor-only],
      .kk-pres-slide-holder .kkt-ppt-obj-handles,
      .kk-pres-slide-holder .resize-handle,
      .kk-pres-slide-holder .page-footer-bar {
        display: none !important;
      }
      .kk-pres-slide-holder * {
        outline: none !important;
      }

      /* Cinema Transitions */
      @keyframes kkPresMorphIn {
        0%   { opacity: 0; transform: var(--kk-scale) scale(0.92); filter: blur(4px); }
        100% { opacity: 1; transform: var(--kk-scale) scale(1); filter: blur(0); }
      }
      @keyframes kkPresMorphOut {
        0%   { opacity: 1; transform: var(--kk-scale) scale(1); }
        100% { opacity: 0; transform: var(--kk-scale) scale(1.06); filter: blur(3px); }
      }
      @keyframes kkPresCurtainIn {
        0%   { clip-path: inset(0 50% 0 50%); opacity: 0.4; }
        100% { clip-path: inset(0 0% 0 0%); opacity: 1; }
      }
      @keyframes kkPresPageCurlIn {
        0%   { opacity: 0; transform: var(--kk-scale) rotateY(-58deg) translateX(8%); transform-origin: left center; }
        100% { opacity: 1; transform: var(--kk-scale) rotateY(0deg) translateX(0); transform-origin: left center; }
      }
      @keyframes kkPresPageCurlOut {
        0%   { opacity: 1; transform: var(--kk-scale) rotateY(0deg); transform-origin: left center; }
        100% { opacity: 0; transform: var(--kk-scale) rotateY(45deg); transform-origin: left center; }
      }
      @keyframes kkPresFlashlightIn {
        0%   { clip-path: circle(0% at 15% 50%); opacity: 0.6; }
        55%  { clip-path: circle(52% at 62% 48%); opacity: 1; }
        100% { clip-path: circle(145% at 50% 50%); opacity: 1; }
      }
      @keyframes kkPresPushInRight {
        0%   { opacity: 0.25; transform: var(--kk-scale) translateX(100%); }
        100% { opacity: 1; transform: var(--kk-scale) translateX(0); }
      }
      @keyframes kkPresPushInLeft {
        0%   { opacity: 0.25; transform: var(--kk-scale) translateX(-100%); }
        100% { opacity: 1; transform: var(--kk-scale) translateX(0); }
      }
      @keyframes kkPresPushOutLeft {
        0%   { opacity: 1; transform: var(--kk-scale) translateX(0); }
        100% { opacity: 0.15; transform: var(--kk-scale) translateX(-100%); }
      }
      @keyframes kkPresPushOutRight {
        0%   { opacity: 1; transform: var(--kk-scale) translateX(0); }
        100% { opacity: 0.15; transform: var(--kk-scale) translateX(100%); }
      }

      .kk-tr-morph-in      { animation: kkPresMorphIn 0.55s cubic-bezier(.22,1,.36,1) both; }
      .kk-tr-morph-out     { animation: kkPresMorphOut 0.42s ease both; }
      .kk-tr-curtain-in    { animation: kkPresCurtainIn 0.65s cubic-bezier(.22,1,.36,1) both; }
      .kk-tr-pagecurl-in   { animation: kkPresPageCurlIn 0.68s cubic-bezier(.22,1,.36,1) both; }
      .kk-tr-pagecurl-out  { animation: kkPresPageCurlOut 0.5s ease both; }
      .kk-tr-flashlight-in { animation: kkPresFlashlightIn 0.72s cubic-bezier(.22,1,.36,1) both; }
      .kk-tr-push-in-r     { animation: kkPresPushInRight 0.48s cubic-bezier(.22,1,.36,1) both; }
      .kk-tr-push-in-l     { animation: kkPresPushInLeft 0.48s cubic-bezier(.22,1,.36,1) both; }
      .kk-tr-push-out-l    { animation: kkPresPushOutLeft 0.45s ease both; }
      .kk-tr-push-out-r    { animation: kkPresPushOutRight 0.45s ease both; }

      /* Laser Canvas */
      #kk-pres-laser {
        position: fixed; inset: 0; z-index: 45; pointer-events: none;
        display: none;
      }
      #kk-pres-overlay.laser-on #kk-pres-laser { display: block; }

      /* Screen Blackout / Whiteout */
      #kk-pres-curtain-blank {
        position: fixed; inset: 0; z-index: 48; display: none;
        align-items: center; justify-content: center; font-size: 13px;
      }
      #kk-pres-curtain-blank.black { display: flex; background: #000; color: rgba(255,255,255,0.35); }
      #kk-pres-curtain-blank.white { display: flex; background: #fff; color: rgba(15,23,42,0.35); }

      /* Floating Control HUD */
      .kk-pres-hud {
        position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%);
        z-index: 60; display: flex; align-items: center; gap: 6px; flex-wrap: nowrap;
        padding: 8px 12px; border-radius: 999px;
        background: rgba(15, 23, 42, 0.86);
        backdrop-filter: blur(12px);
        border: 1px solid rgba(148, 163, 184, 0.22);
        box-shadow: 0 14px 40px rgba(0,0,0,0.55);
        color: #f8fafc; font-size: 12px;
        transition: opacity .35s ease, transform .35s ease;
      }
      .kk-pres-hud.hidden {
        opacity: 0; pointer-events: none; transform: translate(-50%, 16px);
      }
      .kk-pres-hud button, .kk-pres-hud select {
        background: rgba(255,255,255,0.08); color: #f8fafc;
        border: 1px solid rgba(255,255,255,0.14);
        border-radius: 999px; padding: 5px 10px;
        font-size: 12px; font-weight: 600; cursor: pointer;
        white-space: nowrap; transition: background .15s, border-color .15s;
      }
      .kk-pres-hud button:hover, .kk-pres-hud select:hover {
        background: rgba(255,255,255,0.18);
      }
      .kk-pres-hud button.active {
        background: #10b981; border-color: #34d399; color: #fff;
      }
      .kk-pres-hud button.danger {
        background: rgba(239,68,68,0.85); border-color: #f87171; color: #fff;
      }
      .kk-pres-hud select option { background: #0f172a; color: #f8fafc; }
      .kk-pres-sep { width: 1px; height: 18px; background: rgba(255,255,255,0.16); margin: 0 2px; }
      .kk-pres-counter {
        font-variant-numeric: tabular-nums; font-weight: 700;
        padding: 0 6px; color: #e2e8f0; min-width: 64px; text-align: center;
      }
      .kk-pres-timer {
        font-variant-numeric: tabular-nums; font-size: 11px;
        color: #94a3b8; padding: 0 6px; cursor: pointer;
      }

      /* Side Click Nav Zones */
      .kk-pres-nav-zone {
        position: fixed; top: 0; bottom: 80px; width: 72px; z-index: 35;
        display: flex; align-items: center; justify-content: center;
        color: rgba(255,255,255,0.0); font-size: 30px; cursor: pointer;
        transition: color .2s, background .2s;
      }
      .kk-pres-nav-zone:hover { color: rgba(255,255,255,0.85); background: rgba(0,0,0,0.18); }
      .kk-pres-nav-zone.left  { left: 0; }
      .kk-pres-nav-zone.right { right: 0; }

      /* Slide Overview Grid */
      #kk-pres-grid {
        position: fixed; inset: 0; z-index: 55;
        background: rgba(3, 7, 18, 0.94); backdrop-filter: blur(10px);
        display: none; flex-direction: column; padding: 24px 32px 92px;
        overflow-y: auto;
      }
      #kk-pres-grid.open { display: flex; }
      .kk-pres-grid-head {
        display: flex; align-items: center; justify-content: space-between;
        margin-bottom: 18px; color: #f8fafc;
      }
      .kk-pres-grid-head h3 { margin: 0; font-size: 16px; }
      .kk-pres-grid-list {
        display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
        gap: 16px;
      }
      .kk-pres-thumb {
        background: #0f172a; border: 2px solid #334155; border-radius: 10px;
        overflow: hidden; cursor: pointer; transition: transform .15s, border-color .15s;
      }
      .kk-pres-thumb:hover { transform: translateY(-2px); border-color: #818cf8; }
      .kk-pres-thumb.active { border-color: #10b981; box-shadow: 0 0 0 3px rgba(16,185,129,0.28); }
      .kk-pres-thumb-stage {
        position: relative; width: 100%; aspect-ratio: 16 / 9;
        background: #1e293b; overflow: hidden;
      }
      .kk-pres-thumb-inner {
        position: absolute; top: 0; left: 0; transform-origin: top left;
        pointer-events: none;
      }
      .kk-pres-thumb-cap {
        padding: 7px 10px; font-size: 12px; font-weight: 600; color: #e2e8f0;
        display: flex; justify-content: space-between; align-items: center;
      }

      .kk-pres-toast {
        position: fixed; top: 20px; left: 50%; transform: translateX(-50%);
        z-index: 999999; background: rgba(15,23,42,0.92); color: #fff;
        padding: 8px 16px; border-radius: 999px; font-size: 12px; font-weight: 600;
        border: 1px solid rgba(255,255,255,0.16);
        box-shadow: 0 10px 30px rgba(0,0,0,0.4); pointer-events: none;
      }
    `;
    document.head.appendChild(style);
  }

  function toast(msg) {
    const t = document.createElement('div');
    t.className = 'kk-pres-toast';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2200);
  }

  function isVis(el) {
    if (!el || !document.body.contains(el)) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  // =========================================================================
  // 2. DUAL-ENGINE LIVE DOM SLIDE COLLECTOR
  // =========================================================================
  function sanitizeClone(sourceEl) {
    const clone = sourceEl.cloneNode(true);
    // Remove editor-only controls/handles
    const removeSel = [
      '.kk-fx-slide-bar',
      '.kkt-ppt-obj-handles',
      '.resize-handle',
      '.floating-box-del',
      '.page-footer-bar',
      '[data-kk-editor-only]'
    ].join(',');
    clone.querySelectorAll(removeSel).forEach(n => n.remove());

    // Disable contenteditable & strip active editor borders
    clone.querySelectorAll('[contenteditable]').forEach(n => n.removeAttribute('contenteditable'));
    clone.removeAttribute('contenteditable');
    clone.style.margin = '0';
    clone.style.boxShadow = 'none';
    clone.style.transform = 'none';
    clone.style.position = 'relative';
    clone.style.top = '0';
    clone.style.left = '0';

    // Copy canvas drawings as images if any live <canvas> exists inside slide
    const origCanvases = sourceEl.querySelectorAll('canvas');
    const cloneCanvases = clone.querySelectorAll('canvas');
    origCanvases.forEach((c, i) => {
      if (!cloneCanvases[i]) return;
      try {
        const img = document.createElement('img');
        img.src = c.toDataURL('image/png');
        img.style.cssText = c.style.cssText || 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
        cloneCanvases[i].replaceWith(img);
      } catch (_) {}
    });

    return clone;
  }

  function collectDeckSlides() {
    const slides = [];
    let startIdx = 0;

    // Engine A: Uploaded PPTX Workspace (#kkt-ppt-root)
    const pptRoot = document.getElementById('kkt-ppt-root');
    if (pptRoot && isVis(pptRoot)) {
      const boxes = Array.from(pptRoot.querySelectorAll('.kkt-ppt-fit-box'));
      const inners = boxes
        .map(b => b.querySelector('.kkt-ppt-fit-inner'))
        .filter(Boolean);

      if (inners.length > 0) {
        state.engine = 'pptx';
        // Detect currently active slide from thumbnail highlight
        const thumbs = Array.from(pptRoot.querySelectorAll('.kkt-ppt-thumb'));
        const activeThumbIdx = thumbs.findIndex(t => t.classList.contains('kkt-ppt-thumb-active'));
        if (activeThumbIdx >= 0 && activeThumbIdx < inners.length) startIdx = activeThumbIdx;

        inners.forEach((el, i) => {
          const w = el.offsetWidth || parseFloat(el.style.width) || 960;
          const h = el.offsetHeight || parseFloat(el.style.height) || 540;
          const bg = getComputedStyle(el).background || '#ffffff';
          const clone = sanitizeClone(el);
          clone.style.width = w + 'px';
          clone.style.height = h + 'px';
          slides.push({
            html: clone.outerHTML,
            width: w,
            height: h,
            bg,
            title: `Slide ${i + 1}`
          });
        });
        return { slides, startIdx };
      }
    }

    // Engine B: Native Kaakitham PPT / Document Editor (#pagesWrapper .doc-page)
    const nativeSlides = Array.from(
      document.querySelectorAll('#pagesWrapper .doc-page.ppt-slide, #pagesWrapper .doc-page, .doc-page.ppt-slide')
    ).filter(isVis);

    if (nativeSlides.length > 0) {
      state.engine = 'native';
      if (typeof global.activePageIndex === 'number' && nativeSlides[global.activePageIndex]) {
        startIdx = global.activePageIndex;
      } else {
        const activeIdx = nativeSlides.findIndex(el => el.classList.contains('active'));
        if (activeIdx >= 0) startIdx = activeIdx;
      }

      nativeSlides.forEach((el, i) => {
        const w = el.offsetWidth || 960;
        const h = el.offsetHeight || 540;
        const bg = getComputedStyle(el).background || '#ffffff';
        const clone = sanitizeClone(el);
        clone.style.width = w + 'px';
        clone.style.height = h + 'px';
        clone.style.minHeight = h + 'px';
        slides.push({
          html: clone.outerHTML,
          width: w,
          height: h,
          bg,
          title: `Slide ${i + 1}`
        });
      });
      return { slides, startIdx };
    }

    return { slides: [], startIdx: 0 };
  }

  // =========================================================================
  // 3. BUILD PRESENTER OVERLAY UI
  // =========================================================================
  function buildOverlay() {
    if (overlayEl) return overlayEl;

    overlayEl = document.createElement('div');
    overlayEl.id = 'kk-pres-overlay';
    overlayEl.innerHTML = `
      <div class="kk-pres-progress"><div class="kk-pres-progress-fill" id="kkPresProg"></div></div>
      <div class="kk-pres-stage" id="kkPresStage"></div>

      <div class="kk-pres-nav-zone left" id="kkPresZonePrev" title="Previous Slide (←)">‹</div>
      <div class="kk-pres-nav-zone right" id="kkPresZoneNext" title="Next Slide (→)">›</div>

      <canvas id="kk-pres-laser"></canvas>
      <div id="kk-pres-curtain-blank">Press B, W, or Space to return to slide</div>

      <div id="kk-pres-grid">
        <div class="kk-pres-grid-head">
          <h3>Slide Overview — Click any slide to jump</h3>
          <button type="button" id="kkPresGridClose" style="background:#1e293b;color:#fff;border:1px solid #475569;border-radius:8px;padding:6px 12px;cursor:pointer;font-weight:600;">Close Grid (G)</button>
        </div>
        <div class="kk-pres-grid-list" id="kkPresGridList"></div>
      </div>

      <div class="kk-pres-hud" id="kkPresHud">
        <button type="button" id="kkPresPrev" title="Previous (←)">◀</button>
        <span class="kk-pres-counter" id="kkPresCounter">1 / 1</span>
        <button type="button" id="kkPresNext" title="Next (→)">▶</button>
        <span class="kk-pres-sep"></span>
        <select id="kkPresTrans" title="Slide Transition">
          ${TRANSITIONS.map(t => `<option value="${t.id}">${t.label}</option>`).join('')}
        </select>
        <button type="button" id="kkPresLaserBtn" title="Laser Pointer (L)">🔴 Laser</button>
        <button type="button" id="kkPresAutoBtn" title="Auto-Play Slideshow (A)">▶ Auto</button>
        <button type="button" id="kkPresGridBtn" title="Slide Overview Grid (G)">⊞ Grid</button>
        <button type="button" id="kkPresExportBtn" title="Export Standalone Animated HTML">⬇ HTML</button>
        <span class="kk-pres-sep"></span>
        <span class="kk-pres-timer" id="kkPresTimer" title="Click to reset timer">00:00</span>
        <button type="button" id="kkPresFsBtn" title="Toggle Fullscreen (F)">⛶</button>
        <button type="button" class="danger" id="kkPresExit" title="Exit Presenter (Esc)">✕ Exit</button>
      </div>
    `;
    document.body.appendChild(overlayEl);

    stageEl = overlayEl.querySelector('#kkPresStage');
    laserCanvas = overlayEl.querySelector('#kk-pres-laser');
    laserCtx = laserCanvas.getContext('2d');

    // Navigation buttons & click zones
    overlayEl.querySelector('#kkPresPrev').addEventListener('click', () => stepSlide(-1));
    overlayEl.querySelector('#kkPresNext').addEventListener('click', () => stepSlide(1));
    overlayEl.querySelector('#kkPresZonePrev').addEventListener('click', () => stepSlide(-1));
    overlayEl.querySelector('#kkPresZoneNext').addEventListener('click', () => stepSlide(1));

    // Transition selector
    const trSel = overlayEl.querySelector('#kkPresTrans');
    trSel.value = state.transition;
    trSel.addEventListener('change', e => {
      state.transition = e.target.value;
      toast('Transition: ' + trSel.options[trSel.selectedIndex].text);
    });

    // Controls
    overlayEl.querySelector('#kkPresLaserBtn').addEventListener('click', toggleLaser);
    overlayEl.querySelector('#kkPresAutoBtn').addEventListener('click', toggleAutoPlay);
    overlayEl.querySelector('#kkPresGridBtn').addEventListener('click', toggleGrid);
    overlayEl.querySelector('#kkPresGridClose').addEventListener('click', toggleGrid);
    overlayEl.querySelector('#kkPresExportBtn').addEventListener('click', () => exportInteractiveHtml());
    overlayEl.querySelector('#kkPresFsBtn').addEventListener('click', toggleFullscreen);
    overlayEl.querySelector('#kkPresExit').addEventListener('click', closePresenter);
    overlayEl.querySelector('#kkPresTimer').addEventListener('click', () => {
      state.timerStart = Date.now();
      updateTimer();
      toast('Timer reset');
    });

    // Auto-hide HUD on idle
    overlayEl.addEventListener('mousemove', e => {
      wakeHud();
      if (state.laser) {
        laserTrail.push({ x: e.clientX, y: e.clientY, t: performance.now() });
        if (laserTrail.length > 26) laserTrail.shift();
      }
    });

    // Click blackout curtain to dismiss
    overlayEl.querySelector('#kk-pres-curtain-blank').addEventListener('click', () => setScreenMode(null));

    return overlayEl;
  }

  function wakeHud() {
    if (!overlayEl) return;
    const hud = overlayEl.querySelector('#kkPresHud');
    if (hud) hud.classList.remove('hidden');
    clearTimeout(state.hudTimer);
    if (!state.gridOpen) {
      state.hudTimer = setTimeout(() => {
        if (state.open && hud && !hud.matches(':hover')) hud.classList.add('hidden');
      }, 2800);
    }
  }

  // =========================================================================
  // 4. SLIDE RENDERING & TRANSITIONS
  // =========================================================================
  function calcScale(w, h) {
    const padX = window.innerWidth * 0.94;
    const padY = window.innerHeight * 0.88;
    return Math.min(padX / (w || 960), padY / (h || 540));
  }

  function renderCurrentSlide(dir) {
    if (!stageEl || !state.slides.length) return;
    const s = state.slides[state.idx];
    if (!s) return;

    const scale = calcScale(s.width, s.height);
    const prevHolder = stageEl.querySelector('.kk-pres-slide-holder.current');

    const holder = document.createElement('div');
    holder.className = 'kk-pres-slide-holder current';
    holder.style.width = s.width + 'px';
    holder.style.height = s.height + 'px';
    holder.style.setProperty('--kk-scale', `scale(${scale.toFixed(4)})`);
    holder.style.transform = `scale(${scale.toFixed(4)})`;
    holder.innerHTML = s.html;

    // Apply chosen transition
    const tr = dir === 0 ? 'none' : state.transition;
    if (tr === 'morph') {
      holder.classList.add('kk-tr-morph-in');
      if (prevHolder) prevHolder.classList.add('kk-tr-morph-out');
    } else if (tr === 'curtain') {
      holder.classList.add('kk-tr-curtain-in');
    } else if (tr === 'pagecurl') {
      holder.classList.add('kk-tr-pagecurl-in');
      if (prevHolder) prevHolder.classList.add('kk-tr-pagecurl-out');
    } else if (tr === 'flashlight') {
      holder.classList.add('kk-tr-flashlight-in');
    } else if (tr === 'push') {
      holder.classList.add(dir >= 0 ? 'kk-tr-push-in-r' : 'kk-tr-push-in-l');
      if (prevHolder) prevHolder.classList.add(dir >= 0 ? 'kk-tr-push-out-l' : 'kk-tr-push-out-r');
    }

    stageEl.appendChild(holder);

    if (prevHolder) {
      prevHolder.classList.remove('current');
      const cleanupDelay = tr === 'none' ? 0 : 720;
      setTimeout(() => prevHolder.remove(), cleanupDelay);
    }

    // Update counter & progress bar
    overlayEl.querySelector('#kkPresCounter').textContent = `${state.idx + 1} / ${state.slides.length}`;
    const pct = state.slides.length > 1 ? ((state.idx + 1) / state.slides.length) * 100 : 100;
    overlayEl.querySelector('#kkPresProg').style.width = pct.toFixed(1) + '%';
  }

  function refitCurrentSlide() {
    if (!state.open || !stageEl) return;
    const s = state.slides[state.idx];
    const holder = stageEl.querySelector('.kk-pres-slide-holder.current');
    if (s && holder) {
      const scale = calcScale(s.width, s.height);
      holder.style.setProperty('--kk-scale', `scale(${scale.toFixed(4)})`);
      holder.style.transform = `scale(${scale.toFixed(4)})`;
    }
    if (laserCanvas) {
      laserCanvas.width = window.innerWidth;
      laserCanvas.height = window.innerHeight;
    }
  }

  function stepSlide(dir) {
    if (!state.open || !state.slides.length) return;
    setScreenMode(null);
    const next = state.idx + dir;
    if (next < 0) {
      toast('First slide');
      return;
    }
    if (next >= state.slides.length) {
      if (state.autoPlay) {
        state.idx = 0;
        renderCurrentSlide(1);
        return;
      }
      toast('End of presentation');
      return;
    }
    state.idx = next;
    renderCurrentSlide(dir);
  }

  function jumpToSlide(idx) {
    if (idx < 0 || idx >= state.slides.length) return;
    const dir = idx >= state.idx ? 1 : -1;
    state.idx = idx;
    if (state.gridOpen) toggleGrid();
    renderCurrentSlide(dir);
  }

  // =========================================================================
  // 5. LASER POINTER, AUTO-PLAY, GRID, BLACKOUT & TIMER
  // =========================================================================
  function renderLaserFrame(now) {
    if (!state.laser || !state.open || !laserCtx) return;
    laserCtx.clearRect(0, 0, laserCanvas.width, laserCanvas.height);

    // Prune points older than 320ms
    laserTrail = laserTrail.filter(p => now - p.t < 320);

    if (laserTrail.length > 1) {
      for (let i = 1; i < laserTrail.length; i++) {
        const p0 = laserTrail[i - 1];
        const p1 = laserTrail[i];
        const age = 1 - (now - p1.t) / 320;
        laserCtx.beginPath();
        laserCtx.moveTo(p0.x, p0.y);
        laserCtx.lineTo(p1.x, p1.y);
        laserCtx.strokeStyle = `rgba(239, 68, 68, ${(age * 0.65).toFixed(2)})`;
        laserCtx.lineWidth = Math.max(2, age * 8);
        laserCtx.lineCap = 'round';
        laserCtx.stroke();
      }
    }

    if (laserTrail.length > 0) {
      const head = laserTrail[laserTrail.length - 1];
      // Outer glow
      const grad = laserCtx.createRadialGradient(head.x, head.y, 1, head.x, head.y, 20);
      grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
      grad.addColorStop(0.25, 'rgba(239, 68, 68, 0.95)');
      grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
      laserCtx.fillStyle = grad;
      laserCtx.beginPath();
      laserCtx.arc(head.x, head.y, 20, 0, Math.PI * 2);
      laserCtx.fill();
    }

    laserRaf = requestAnimationFrame(renderLaserFrame);
  }

  function toggleLaser() {
    state.laser = !state.laser;
    overlayEl.classList.toggle('laser-on', state.laser);
    overlayEl.querySelector('#kkPresLaserBtn').classList.toggle('active', state.laser);
    laserTrail = [];
    if (state.laser) {
      laserCanvas.width = window.innerWidth;
      laserCanvas.height = window.innerHeight;
      laserRaf = requestAnimationFrame(renderLaserFrame);
      toast('Laser pointer ON (press L to toggle)');
    } else if (laserRaf) {
      cancelAnimationFrame(laserRaf);
      laserRaf = null;
    }
  }

  function toggleAutoPlay() {
    state.autoPlay = !state.autoPlay;
    const btn = overlayEl.querySelector('#kkPresAutoBtn');
    btn.classList.toggle('active', state.autoPlay);
    btn.textContent = state.autoPlay ? `⏸ Auto (${state.autoSec}s)` : '▶ Auto';
    clearInterval(state.autoId);
    if (state.autoPlay) {
      state.autoId = setInterval(() => stepSlide(1), state.autoSec * 1000);
      toast(`Auto-play ON (${state.autoSec}s per slide)`);
    } else {
      toast('Auto-play paused');
    }
  }

  function toggleGrid() {
    state.gridOpen = !state.gridOpen;
    const gridEl = overlayEl.querySelector('#kk-pres-grid');
    const listEl = overlayEl.querySelector('#kkPresGridList');
    overlayEl.querySelector('#kkPresGridBtn').classList.toggle('active', state.gridOpen);
    gridEl.classList.toggle('open', state.gridOpen);

    if (state.gridOpen) {
      listEl.innerHTML = '';
      state.slides.forEach((s, i) => {
        const card = document.createElement('div');
        card.className = 'kk-pres-thumb' + (i === state.idx ? ' active' : '');
        card.innerHTML = `
          <div class="kk-pres-thumb-stage">
            <div class="kk-pres-thumb-inner"></div>
          </div>
          <div class="kk-pres-thumb-cap">
            <span>Slide ${i + 1}</span>
            <span style="font-size:10px;color:#94a3b8;">${s.width}×${s.height}</span>
          </div>
        `;
        const inner = card.querySelector('.kk-pres-thumb-inner');
        inner.style.width = s.width + 'px';
        inner.style.height = s.height + 'px';
        inner.innerHTML = s.html;
        card.addEventListener('click', () => jumpToSlide(i));
        listEl.appendChild(card);

        requestAnimationFrame(() => {
          const stg = card.querySelector('.kk-pres-thumb-stage');
          if (!stg) return;
          const sc = Math.min(stg.clientWidth / (s.width || 960), stg.clientHeight / (s.height || 540));
          inner.style.transform = `scale(${sc.toFixed(4)})`;
        });
      });
    }
  }

  function setScreenMode(mode) {
    state.screenMode = state.screenMode === mode ? null : mode;
    const el = overlayEl.querySelector('#kk-pres-curtain-blank');
    el.className = state.screenMode || '';
  }

  function updateTimer() {
    if (!overlayEl) return;
    const sec = Math.max(0, Math.floor((Date.now() - state.timerStart) / 1000));
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    overlayEl.querySelector('#kkPresTimer').textContent = `${m}:${s}`;
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      (overlayEl.requestFullscreen || document.documentElement.requestFullscreen)?.call(overlayEl)?.catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  // =========================================================================
  // 6. OPEN / CLOSE PRESENTER
  // =========================================================================
  function openPresenter(customStartIdx) {
    const collected = collectDeckSlides();
    if (!collected.slides.length) {
      toast('Open a PPT presentation or uploaded .pptx first.');
      return;
    }

    buildOverlay();
    state.slides = collected.slides;
    state.idx = typeof customStartIdx === 'number' ? customStartIdx : collected.startIdx;
    state.open = true;
    state.gridOpen = false;
    state.screenMode = null;
    state.timerStart = Date.now();

    overlayEl.classList.add('open');
    overlayEl.querySelector('#kk-pres-grid').classList.remove('open');
    overlayEl.querySelector('#kk-pres-curtain-blank').className = '';
    stageEl.innerHTML = '';

    renderCurrentSlide(0);
    wakeHud();
    updateTimer();
    clearInterval(state.timerId);
    state.timerId = setInterval(updateTimer, 1000);

    // Attempt fullscreen politely
    if (!document.fullscreenElement && overlayEl.requestFullscreen) {
      overlayEl.requestFullscreen().catch(() => {});
    }
  }

  function closePresenter() {
    if (!state.open) return;
    state.open = false;
    clearInterval(state.timerId);
    clearInterval(state.autoId);
    clearTimeout(state.hudTimer);
    if (laserRaf) { cancelAnimationFrame(laserRaf); laserRaf = null; }
    state.autoPlay = false;
    state.laser = false;

    if (overlayEl) {
      overlayEl.classList.remove('open', 'laser-on');
      overlayEl.querySelector('#kkPresLaserBtn')?.classList.remove('active');
      overlayEl.querySelector('#kkPresAutoBtn')?.classList.remove('active');
      overlayEl.querySelector('#kkPresAutoBtn').textContent = '▶ Auto';
      stageEl.innerHTML = '';
    }
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  // =========================================================================
  // 7. STANDALONE INTERACTIVE HTML EXPORTER (OFFLINE ANIMATED DECK)
  // =========================================================================
  function exportInteractiveHtml() {
    const collected = state.open && state.slides.length ? { slides: state.slides } : collectDeckSlides();
    if (!collected.slides.length) {
      toast('Open a presentation before exporting.');
      return;
    }

    // Collect relevant animation/theme CSS from current page
    const extraCss = [];
    ['kk-fx-styles', 'kk-pres-styles'].forEach(id => {
      const el = document.getElementById(id);
      if (el) extraCss.push(el.textContent);
    });
    // Also grab slide theme rules from inline style tags
    Array.from(document.querySelectorAll('style')).forEach(st => {
      if (st.textContent && st.textContent.includes('.slide-theme-')) {
        extraCss.push(st.textContent);
      }
    });

    const slidesJson = JSON.stringify(collected.slides).replace(/<\//g, '<\\/');
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Kaakitham Animated Presentation</title>
<style>
  * { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden;
    background: radial-gradient(circle at 50% 45%, #111827 0%, #030712 100%);
    font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
  }
  ${extraCss.join('\n')}
  #stage {
    width: 100vw; height: 100vh; display: flex; align-items: center; justify-content: center;
    perspective: 1600px; position: relative; overflow: hidden;
  }
  .hud {
    position: fixed; bottom: 18px; left: 50%; transform: translateX(-50%);
    display: flex; gap: 8px; align-items: center; padding: 8px 14px; border-radius: 999px;
    background: rgba(15,23,42,0.88); color: #fff; border: 1px solid rgba(255,255,255,0.16);
    z-index: 99; font-size: 12px;
  }
  .hud button, .hud select {
    background: rgba(255,255,255,0.1); color: #fff; border: 1px solid rgba(255,255,255,0.18);
    border-radius: 999px; padding: 5px 11px; cursor: pointer; font-weight: 600;
  }
  .hud select option { background: #0f172a; }
</style>
</head>
<body>
  <div id="stage"></div>
  <div class="hud">
    <button onclick="step(-1)">◀ Prev</button>
    <span id="cnt" style="min-width:54px;text-align:center;font-weight:700;">1 / 1</span>
    <button onclick="step(1)">Next ▶</button>
    <select id="trSel" onchange="tr=this.value">
      <option value="morph">Morph Zoom</option>
      <option value="curtain">Airplane Curtain</option>
      <option value="pagecurl">Page Curl</option>
      <option value="flashlight">Flashlight Sweep</option>
      <option value="push">Slide Push</option>
      <option value="none">Instant Cut</option>
    </select>
    <button onclick="document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()">⛶ Fullscreen</button>
  </div>
<script>
  const SLIDES = ${slidesJson};
  let idx = 0, tr = 'morph';
  const stage = document.getElementById('stage');
  function render(dir) {
    const s = SLIDES[idx]; if (!s) return;
    const sc = Math.min((window.innerWidth * 0.94) / (s.width || 960), (window.innerHeight * 0.88) / (s.height || 540));
    const prev = stage.querySelector('.kk-pres-slide-holder.current');
    const h = document.createElement('div');
    h.className = 'kk-pres-slide-holder current';
    h.style.width = s.width + 'px'; h.style.height = s.height + 'px';
    h.style.setProperty('--kk-scale', 'scale(' + sc.toFixed(4) + ')');
    h.style.transform = 'scale(' + sc.toFixed(4) + ')';
    h.innerHTML = s.html;
    if (dir !== 0) {
      if (tr === 'morph') { h.classList.add('kk-tr-morph-in'); if (prev) prev.classList.add('kk-tr-morph-out'); }
      else if (tr === 'curtain') h.classList.add('kk-tr-curtain-in');
      else if (tr === 'pagecurl') { h.classList.add('kk-tr-pagecurl-in'); if (prev) prev.classList.add('kk-tr-pagecurl-out'); }
      else if (tr === 'flashlight') h.classList.add('kk-tr-flashlight-in');
      else if (tr === 'push') { h.classList.add(dir > 0 ? 'kk-tr-push-in-r' : 'kk-tr-push-in-l'); if (prev) prev.classList.add(dir > 0 ? 'kk-tr-push-out-l' : 'kk-tr-push-out-r'); }
    }
    stage.appendChild(h);
    if (prev) { prev.classList.remove('current'); setTimeout(() => prev.remove(), tr === 'none' ? 0 : 720); }
    document.getElementById('cnt').textContent = (idx + 1) + ' / ' + SLIDES.length;
  }
  function step(d) {
    const n = idx + d; if (n < 0 || n >= SLIDES.length) return;
    idx = n; render(d);
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); step(1); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); step(-1); }
  });
  window.addEventListener('resize', () => render(0));
  render(0);
</script>
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kaakitham-animated-presentation.html';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    toast('Exported standalone interactive HTML deck!');
  }

  // =========================================================================
  // 8. KEYBOARD HANDLER & AUTO-DOCK INTO KAAKITHAM UI
  // =========================================================================
  function onKeyDown(e) {
    if (state.open) {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (state.gridOpen) toggleGrid();
        else if (state.screenMode) setScreenMode(null);
        else closePresenter();
        return;
      }
      if (state.gridOpen) {
        if (e.key.toLowerCase() === 'g') { e.preventDefault(); toggleGrid(); }
        return;
      }
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter' || e.key === 'PageDown') {
        e.preventDefault(); stepSlide(1);
      } else if (e.key === 'ArrowLeft' || e.key === 'Backspace' || e.key === 'PageUp') {
        e.preventDefault(); stepSlide(-1);
      } else if (e.key === 'Home') {
        e.preventDefault(); jumpToSlide(0);
      } else if (e.key === 'End') {
        e.preventDefault(); jumpToSlide(state.slides.length - 1);
      } else if (e.key.toLowerCase() === 'l') {
        e.preventDefault(); toggleLaser();
      } else if (e.key.toLowerCase() === 'a') {
        e.preventDefault(); toggleAutoPlay();
      } else if (e.key.toLowerCase() === 'g') {
        e.preventDefault(); toggleGrid();
      } else if (e.key.toLowerCase() === 'b') {
        e.preventDefault(); setScreenMode('black');
      } else if (e.key.toLowerCase() === 'w') {
        e.preventDefault(); setScreenMode('white');
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault(); toggleFullscreen();
      }
      return;
    }

    // Launch shortcuts when editor is active: Shift+F5 always, or F5 in PPTX Workspace
    if (e.key === 'F5' && (e.shiftKey || isVis(document.getElementById('kkt-ppt-root')))) {
      e.preventDefault();
      openPresenter();
    }
  }

  function dockUI() {
    try {
      // 1) Top Ribbon Button right after Slide Effects & Templates
      const fxBtn = document.querySelector('[data-kk-fx-trigger="1"]') ||
        document.querySelector('[data-kk-mask-trigger="1"]') ||
        document.getElementById('presentBtn');
      if (fxBtn && fxBtn.parentElement && !fxBtn.parentElement.querySelector('[data-kk-pres-trigger]')) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'kk-pres-ribbon-btn';
        btn.setAttribute('data-kk-pres-trigger', '1');
        btn.title = 'Cinema Fullscreen Presenter (Shift+F5)';
        btn.textContent = '▶ Cinema Present';
        btn.addEventListener('click', e => {
          e.preventDefault(); e.stopPropagation();
          openPresenter();
        });
        fxBtn.insertAdjacentElement('afterend', btn);
      }

      // 2) Right Sidebar Card below Slide Effects card
      const fxCard = document.querySelector('.kk-fx-side-card') || document.querySelector('.kk-side-mask-card');
      if (fxCard && fxCard.parentElement && !fxCard.parentElement.querySelector('.kk-pres-side-card')) {
        const card = document.createElement('div');
        card.className = 'kk-pres-side-card';
        card.innerHTML = `
          <div style="font-size:11px;font-weight:700;color:#065f46;">Cinema Presenter & Offline Export</div>
          <div class="kk-pres-side-row">
            <button type="button" data-act="present">▶ Present</button>
            <button type="button" class="sec" data-act="html">⬇ HTML Deck</button>
          </div>
        `;
        card.querySelector('[data-act="present"]').addEventListener('click', () => openPresenter());
        card.querySelector('[data-act="html"]').addEventListener('click', () => exportInteractiveHtml());
        fxCard.insertAdjacentElement('afterend', card);
      }
    } catch (err) {
      console.warn('[KaakithamPresenter] Dock error:', err);
    }
  }

  function init() {
    injectStyles();
    dockUI();
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', refitCurrentSlide);

    const obs = new MutationObserver(() => {
      if (dockTimer) clearTimeout(dockTimer);
      dockTimer = setTimeout(dockUI, 220);
    });
    obs.observe(document.body, { childList: true, subtree: true });
    console.info('[KaakithamPresenter] Loaded Cinema Presenter + Standalone HTML Exporter.');
  }

  global.KaakithamPresenter = {
    open: openPresenter,
    close: closePresenter,
    exportHtml: exportInteractiveHtml,
    dock: dockUI
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);