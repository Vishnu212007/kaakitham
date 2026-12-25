/*!
 * Kaakitham PPT Mask & Merge Shapes Studio v2 (MS PowerPoint-Style Docked Right Sidebar)
 * Fixes & Upgrades:
 *   1. Strict Right-Sidebar Docking: verifies right-side coordinates (rect.left > 55% viewport)
 *      so the card NEVER injects into the left ribbon.
 *   2. Ultra-compact Top Bar Toggle Button ("🔥 Mask") so Export & Present never clip.
 *   3. MS PowerPoint Right-Click Context Menu on slide shapes/tables/masks:
 *      Send to Back, Bring to Front, Merge Shapes, Video-Text Mask, Duplicate, Delete.
 *   4. Live-sync edits directly onto the active slide + clean drag/resize without text highlight.
 *   5. Hooks ribbon "Forward" / "Backward" buttons so z-index layering actually works on shapes.
 */
(function (global) {
  'use strict';

  if (global.__kaakithamPptMaskStudioLoaded) return;
  global.__kaakithamPptMaskStudioLoaded = true;

  let paneEl = null;
  let ctxMenuEl = null;
  let lastSelectedEl = null;
  let activeTab = 'videotext';
  let previewRaf = null;
  let slideAnimations = new WeakMap();
  let maskUidCounter = 1;
  let dockTimer = null;

  const state = {
    text: 'FIRE',
    subtitle: '',
    coverStyle: 'full',       // 'full' | 'card' | 'strip' | 'circle'
    coverColor: '#09090b',
    coverOpacity: 1.0,
    fontFamily: 'Impact, "Arial Black", system-ui, sans-serif',
    fontSize: 150,
    letterSpacing: 8,
    vPos: 'center',
    mediaType: 'preset',      // 'preset' | 'video' | 'image'
    preset: 'fire',           // 'fire' | 'ocean' | 'aurora' | 'gold' | 'plasma'
    customUrl: '',
    customName: '',
    startMode: 'auto',        // 'auto' | 'click' | 'sequence'
    loop: true,
    muted: true,
    speed: 1.0,
    playing: true,
    zLayer: 'front'           // 'back' | 'front'
  };

  const mergeState = {
    op: 'subtract',           // 'subtract' | 'union' | 'combine' | 'fragment' | 'intersect'
    shapeA: 'rect',
    shapeB: 'text',
    textB: 'FIRE',
    colorA: '#0f172a',
    colorB: '#f97316',
    offsetX: 0,
    offsetY: 0,
    scaleB: 1.0
  };

  // =========================================================================
  // 1. STYLES
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('kk-pptmask-styles')) return;
    const style = document.createElement('style');
    style.id = 'kk-pptmask-styles';
    style.textContent = `
      /* Ultra-compact Top Bar Toggle Button (never clips Export) */
      .kk-pptmask-topbtn {
        display: inline-flex; align-items: center; gap: 4px;
        padding: 4px 9px; margin-left: 4px; border-radius: 7px;
        border: 1px solid #ea580c;
        background: linear-gradient(135deg, #ea580c, #dc2626);
        color: #fff; font-size: 11.5px; font-weight: 700; cursor: pointer;
        box-shadow: 0 2px 6px rgba(234,88,12,0.28);
        transition: transform .15s, box-shadow .15s; white-space: nowrap;
        flex-shrink: 0;
      }
      .kk-pptmask-topbtn:hover { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(234,88,12,0.42); }
      .kk-pptmask-topbtn.active { box-shadow: 0 0 0 2px #fed7aa, 0 4px 12px rgba(234,88,12,0.48); }
      @media (max-width: 1540px) {
        .kk-pptmask-topbtn { padding: 3px 7px !important; font-size: 11px !important; margin-left: 3px !important; }
      }

      /* Right Sidebar Card Button (Strictly docked inside Right Sidebar) */
      .kk-pptmask-sidecard {
        margin: 0 0 10px 0; padding: 10px; border-radius: 10px;
        background: linear-gradient(135deg, #fff7ed, #fef2f2);
        border: 1px solid #fdba74;
        font-family: "Segoe UI", system-ui, sans-serif;
        width: 100%; box-sizing: border-box;
      }
      .kk-pptmask-sidecard-title {
        font-size: 10.5px; font-weight: 800; color: #9a3412;
        text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 6px;
        display: flex; align-items: center; gap: 5px;
      }
      .kk-pptmask-sidebtn {
        width: 100%; border: none; border-radius: 8px; padding: 8px 10px;
        background: linear-gradient(135deg, #ea580c, #dc2626); color: #fff;
        font-size: 12px; font-weight: 700; cursor: pointer;
        display: flex; align-items: center; justify-content: center; gap: 6px;
        box-shadow: 0 2px 8px rgba(234,88,12,0.28);
        transition: filter .15s, transform .12s;
      }
      .kk-pptmask-sidebtn:hover { filter: brightness(1.06); transform: translateY(-1px); }

      /* Prevent accidental text highlight while resizing shapes */
      body.kk-no-select, body.kk-no-select * {
        user-select: none !important;
        -webkit-user-select: none !important;
      }

      /* MS PowerPoint-style Right-Click Context Menu */
      #kk-ppt-ctxmenu {
        position: fixed; z-index: 999998; min-width: 220px;
        background: #ffffff; border: 1px solid #cbd5e1; border-radius: 10px;
        box-shadow: 0 14px 38px rgba(15,23,42,0.24);
        padding: 5px; display: none; flex-direction: column; gap: 2px;
        font-family: "Segoe UI", system-ui, sans-serif;
      }
      #kk-ppt-ctxmenu.open { display: flex; }
      .kk-ctx-item {
        display: flex; align-items: center; gap: 9px; width: 100%;
        border: none; background: transparent; color: #1e293b;
        padding: 7px 10px; border-radius: 7px; font-size: 12.5px; font-weight: 600;
        cursor: pointer; text-align: left;
      }
      .kk-ctx-item:hover { background: #fff7ed; color: #c2410c; }
      .kk-ctx-item.danger:hover { background: #fef2f2; color: #dc2626; }
      .kk-ctx-sep { height: 1px; background: #e2e8f0; margin: 3px 6px; }

      /* Docked MS PowerPoint-Style Right Sidebar Pane */
      #kk-ppt-mask-pane {
        position: fixed; top: 52px; right: 0; bottom: 0; width: 344px;
        max-width: 94vw; z-index: 999850;
        background: #ffffff; color: #0f172a;
        border-left: 1px solid #cbd5e1;
        box-shadow: -12px 0 36px rgba(15,23,42,0.18);
        display: flex; flex-direction: column;
        transform: translateX(104%);
        transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
        font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
      }
      #kk-ppt-mask-pane.open { transform: translateX(0); }

      .kk-pm-head {
        display: flex; align-items: center; justify-content: space-between;
        padding: 12px 14px; border-bottom: 1px solid #e2e8f0;
        background: linear-gradient(90deg, #fff7ed, #ffffff);
      }
      .kk-pm-head-title {
        font-size: 14px; font-weight: 800; color: #0f172a;
        display: flex; align-items: center; gap: 7px;
      }
      .kk-pm-head-sub { font-size: 11px; color: #64748b; margin-top: 1px; }
      .kk-pm-close {
        width: 28px; height: 28px; border-radius: 7px; border: 1px solid #e2e8f0;
        background: #f8fafc; color: #334155; font-size: 16px; font-weight: 700;
        cursor: pointer; display: flex; align-items: center; justify-content: center;
      }
      .kk-pm-close:hover { background: #fee2e2; color: #b91c1c; border-color: #fecaca; }

      .kk-pm-tabs {
        display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px;
        padding: 8px 10px; background: #f8fafc; border-bottom: 1px solid #e2e8f0;
      }
      .kk-pm-tab {
        border: 1px solid transparent; background: transparent; color: #475569;
        border-radius: 7px; padding: 6px 4px; font-size: 11.5px; font-weight: 700;
        cursor: pointer; transition: all .15s; text-align: center;
      }
      .kk-pm-tab:hover { background: #e2e8f0; color: #0f172a; }
      .kk-pm-tab.active {
        background: #ea580c; color: #ffffff;
        box-shadow: 0 2px 6px rgba(234,88,12,0.3);
      }

      .kk-pm-body {
        flex: 1; overflow-y: auto; padding: 12px 14px 20px;
        display: flex; flex-direction: column; gap: 12px;
      }
      .kk-pm-section {
        background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px;
        padding: 10px; display: flex; flex-direction: column; gap: 8px;
      }
      .kk-pm-label {
        font-size: 11px; font-weight: 800; color: #334155;
        text-transform: uppercase; letter-spacing: 0.05em;
        display: flex; align-items: center; justify-content: space-between;
      }
      .kk-pm-input, .kk-pm-select {
        width: 100%; box-sizing: border-box; padding: 7px 9px;
        border: 1px solid #cbd5e1; border-radius: 7px;
        font-size: 12.5px; font-weight: 600; color: #0f172a; background: #fff;
      }
      .kk-pm-input:focus, .kk-pm-select:focus {
        outline: none; border-color: #ea580c; box-shadow: 0 0 0 2px rgba(234,88,12,0.16);
      }
      .kk-pm-row { display: flex; gap: 6px; align-items: center; }
      .kk-pm-row > * { flex: 1; }

      .kk-pm-preview {
        position: relative; width: 100%; aspect-ratio: 16 / 9;
        border-radius: 9px; overflow: hidden; background: #09090b;
        border: 1px solid #cbd5e1; box-shadow: inset 0 0 0 1px rgba(255,255,255,0.06);
      }
      .kk-pm-preview canvas, .kk-pm-preview video, .kk-pm-preview img {
        position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover;
      }
      .kk-pm-preview svg {
        position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none;
      }

      .kk-pm-swatches { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
      .kk-pm-swatch {
        width: 24px; height: 24px; border-radius: 6px; border: 2px solid #cbd5e1;
        cursor: pointer; transition: transform .12s, border-color .12s;
      }
      .kk-pm-swatch.active { border-color: #ea580c; transform: scale(1.1); }

      .kk-pm-presets { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; }
      .kk-pm-preset {
        border: 1px solid #cbd5e1; background: #fff; color: #1e293b;
        border-radius: 8px; padding: 7px 8px; font-size: 11.5px; font-weight: 700;
        cursor: pointer; text-align: left; display: flex; align-items: center; gap: 6px;
        transition: all .12s;
      }
      .kk-pm-preset:hover { border-color: #ea580c; background: #fff7ed; }
      .kk-pm-preset.active {
        border-color: #ea580c; background: #ffedd5; color: #9a3412;
        box-shadow: 0 0 0 1px #ea580c;
      }

      .kk-pm-ops { display: flex; flex-direction: column; gap: 5px; }
      .kk-pm-op {
        display: flex; align-items: center; gap: 10px; padding: 8px 10px;
        border-radius: 8px; border: 1px solid #e2e8f0; background: #fff;
        color: #1e293b; font-size: 12.5px; font-weight: 700; cursor: pointer;
        transition: all .12s; text-align: left;
      }
      .kk-pm-op:hover { background: #fff7ed; border-color: #fdba74; }
      .kk-pm-op.active {
        background: #ea580c; border-color: #ea580c; color: #fff;
        box-shadow: 0 2px 8px rgba(234,88,12,0.28);
      }
      .kk-pm-op-desc { font-size: 10.5px; font-weight: 500; opacity: 0.82; display: block; }

      .kk-pm-primary {
        width: 100%; border: none; border-radius: 9px; padding: 10px 12px;
        background: linear-gradient(135deg, #ea580c, #dc2626); color: #fff;
        font-size: 13px; font-weight: 800; cursor: pointer;
        box-shadow: 0 4px 12px rgba(234,88,12,0.32); transition: filter .15s;
      }
      .kk-pm-primary:hover { filter: brightness(1.07); }
      .kk-pm-secondary {
        width: 100%; border: 1px solid #cbd5e1; border-radius: 8px; padding: 7px 10px;
        background: #fff; color: #334155; font-size: 12px; font-weight: 700; cursor: pointer;
      }
      .kk-pm-secondary:hover { background: #f1f5f9; border-color: #94a3b8; }
      .kk-pm-danger {
        width: 100%; border: 1px solid #fecaca; border-radius: 8px; padding: 7px 10px;
        background: #fef2f2; color: #b91c1c; font-size: 12px; font-weight: 700; cursor: pointer;
      }
      .kk-pm-danger:hover { background: #fee2e2; }

      .kk-pm-dropzone {
        border: 1.5px dashed #cbd5e1; border-radius: 8px; padding: 10px;
        text-align: center; font-size: 11.5px; color: #475569; background: #fff;
        cursor: pointer; transition: border-color .15s, background .15s;
      }
      .kk-pm-dropzone:hover, .kk-pm-dropzone.drag {
        border-color: #ea580c; background: #fff7ed; color: #9a3412;
      }

      /* Mounted Slide Video-Text Knockout Layer */
      .kk-vtm-layer {
        position: absolute; inset: 0; z-index: 62; overflow: hidden;
        pointer-events: auto; user-select: none;
      }
      .kk-vtm-layer.is-back { z-index: 1; }
      .kk-vtm-layer.is-card {
        inset: 10% 8%; border-radius: 18px;
        box-shadow: 0 20px 50px rgba(0,0,0,0.45);
      }
      .kk-vtm-layer.is-strip {
        top: 24%; bottom: 24%; left: 0; right: 0;
      }
      .kk-vtm-layer.is-circle {
        width: 58%; aspect-ratio: 1 / 1; inset: auto;
        top: 50%; left: 50%; transform: translate(-50%, -50%);
        border-radius: 50%;
      }
      .kk-vtm-media {
        position: absolute; inset: 0; width: 100%; height: 100%;
        object-fit: cover; pointer-events: none;
      }
      .kk-vtm-mask-svg {
        position: absolute; inset: 0; width: 100%; height: 100%;
        pointer-events: none;
      }
      .kk-vtm-bar {
        position: absolute; top: 8px; right: 8px; z-index: 10;
        display: flex; gap: 4px; opacity: 0.9; transition: opacity .15s;
      }
      .kk-vtm-bar button {
        border: 1px solid rgba(255,255,255,0.28); border-radius: 6px;
        background: rgba(15,23,42,0.85); color: #fff; font-size: 11px; font-weight: 700;
        padding: 4px 8px; cursor: pointer; backdrop-filter: blur(6px);
      }
      .kk-vtm-bar button:hover { background: #ea580c; border-color: #ea580c; }
      .kk-vtm-bar button.del:hover { background: #dc2626; border-color: #dc2626; }

      /* Mounted Draggable/Resizable Merged Shape Element */
      .kk-mshape-el {
        position: absolute; left: 26%; top: 22%; width: 320px; height: 200px;
        z-index: 65; cursor: move; user-select: none;
        border: 1.5px dashed transparent; border-radius: 6px;
        transition: border-color .12s;
      }
      .kk-mshape-el:hover, .kk-mshape-el.selected { border-color: #ea580c; }
      .kk-mshape-el svg { width: 100%; height: 100%; display: block; pointer-events: none; }
      .kk-mshape-handle {
        position: absolute; right: -6px; bottom: -6px; width: 14px; height: 14px;
        border-radius: 50%; background: #ea580c; border: 2px solid #fff;
        cursor: nwse-resize; opacity: 0; transition: opacity .12s;
        box-shadow: 0 1px 4px rgba(0,0,0,0.35);
      }
      .kk-mshape-el:hover .kk-mshape-handle,
      .kk-mshape-el.selected .kk-mshape-handle { opacity: 1; }
      .kk-mshape-tools {
        position: absolute; top: -30px; right: 0; display: flex; gap: 4px;
        opacity: 0; transition: opacity .12s;
      }
      .kk-mshape-el:hover .kk-mshape-tools,
      .kk-mshape-el.selected .kk-mshape-tools { opacity: 1; }
      .kk-mshape-tools button {
        border: none; border-radius: 5px; padding: 3px 7px; font-size: 10.5px;
        font-weight: 700; background: #0f172a; color: #fff; cursor: pointer;
      }
      .kk-mshape-tools button.del { background: #dc2626; }

      #kk-pm-toast {
        position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%) translateY(20px);
        z-index: 999999; background: #0f172a; color: #fff; padding: 9px 16px;
        border-radius: 10px; font-size: 12.5px; font-weight: 700; opacity: 0;
        pointer-events: none; transition: all .2s;
        box-shadow: 0 10px 28px rgba(15,23,42,0.35);
      }
      #kk-pm-toast.show { opacity: 1; transform: translateX(-50%) translateY(0); }
    `;
    document.head.appendChild(style);
  }

  function toast(msg) {
    let el = document.getElementById('kk-pm-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'kk-pm-toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 2600);
  }

  // =========================================================================
  // 2. DUAL-ENGINE ACTIVE SLIDE RESOLVER & LAYERING HELPERS
  // =========================================================================
  function getActiveSlideHost() {
    const pptRoot = document.getElementById('kkt-ppt-root');
    if (pptRoot && pptRoot.offsetParent !== null) {
      const inner = pptRoot.querySelector('.kkt-ppt-fit-box > .kkt-ppt-fit-inner') ||
                    pptRoot.querySelector('.kkt-ppt-slide-stage') ||
                    pptRoot.querySelector('.kkt-ppt-fit-inner');
      if (inner) return inner;
    }
    const slides = Array.from(document.querySelectorAll('#pagesWrapper .doc-page.ppt-slide'));
    if (slides.length) {
      const active = slides.find(s => s.classList.contains('active'));
      if (active) return active;
      const idx = typeof global.activePageIndex === 'number' ? global.activePageIndex : 0;
      return slides[Math.max(0, Math.min(idx, slides.length - 1))] || slides[0];
    }
    return document.querySelector('#pagesWrapper .doc-page.active') ||
           document.querySelector('#pagesWrapper .doc-page') || null;
  }

  function ensurePptSlideOrHint() {
    let host = getActiveSlideHost();
    if (!host && typeof global.createNewDocument === 'function') {
      global.createNewDocument('ppt');
      host = getActiveSlideHost();
    }
    if (!host) {
      toast('Open or create a PPT presentation first to apply this effect.');
      return null;
    }
    if (getComputedStyle(host).position === 'static') {
      host.style.position = 'relative';
    }
    return host;
  }

  function sendElementToBack(el) {
    if (!el) return;
    if (el.classList.contains('kk-vtm-layer')) {
      el.classList.add('is-back');
      state.zLayer = 'back';
    } else {
      if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
      el.style.zIndex = '1';
      // Ensure sibling tables/text boxes stay above it
      const parent = el.parentElement;
      if (parent) {
        Array.from(parent.children).forEach(ch => {
          if (ch !== el && !ch.classList.contains('kk-vtm-layer')) {
            const curZ = parseInt(getComputedStyle(ch).zIndex, 10);
            if (!curZ || curZ <= 1) {
              if (getComputedStyle(ch).position === 'static') ch.style.position = 'relative';
              ch.style.zIndex = '5';
            }
          }
        });
      }
    }
    toast('Sent element to back.');
  }

  function bringElementToFront(el) {
    if (!el) return;
    if (el.classList.contains('kk-vtm-layer')) {
      el.classList.remove('is-back');
      state.zLayer = 'front';
    } else {
      if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
      let maxZ = 10;
      const parent = el.parentElement;
      if (parent) {
        Array.from(parent.children).forEach(ch => {
          const z = parseInt(getComputedStyle(ch).zIndex, 10);
          if (!isNaN(z) && z < 9000) maxZ = Math.max(maxZ, z);
        });
      }
      el.style.zIndex = String(maxZ + 2);
    }
    toast('Brought element to front.');
  }

  // =========================================================================
  // 3. MS POWERPOINT RIGHT-CLICK CONTEXT MENU & RIBBON ARRANGE HOOK
  // =========================================================================
  function findSlideObjectTarget(target) {
    if (!target) return null;
    const slide = target.closest('.doc-page.ppt-slide, .kkt-ppt-fit-inner');
    if (!slide) return null;
    const direct = target.closest('.kk-vtm-layer, .kk-mshape-el, .floating-shape, .ppt-shape, .shape-box, .draggable-box, table, [style*="position: absolute"]');
    if (direct && slide.contains(direct) && direct !== slide) return direct;
    return null;
  }

  function closeContextMenu() {
    if (ctxMenuEl) ctxMenuEl.classList.remove('open');
  }

  function openContextMenu(x, y, targetEl) {
    if (!ctxMenuEl) {
      ctxMenuEl = document.createElement('div');
      ctxMenuEl.id = 'kk-ppt-ctxmenu';
      document.body.appendChild(ctxMenuEl);
    }
    lastSelectedEl = targetEl;
    ctxMenuEl.innerHTML = `
      <button type="button" class="kk-ctx-item" data-act="back">\u2B07 Send to Back</button>
      <button type="button" class="kk-ctx-item" data-act="front">\u2B06 Bring to Front</button>
      <div class="kk-ctx-sep"></div>
      <button type="button" class="kk-ctx-item" data-act="vtext">\u{1F525} Video-Through-Text Mask...</button>
      <button type="button" class="kk-ctx-item" data-act="merge">\u25D0 Merge Shapes (Subtract / Union)...</button>
      <button type="button" class="kk-ctx-item" data-act="playback">\u25B6 Video Playback Settings...</button>
      <div class="kk-ctx-sep"></div>
      <button type="button" class="kk-ctx-item" data-act="dup">\u{1F4CB} Duplicate</button>
      <button type="button" class="kk-ctx-item danger" data-act="del">\u{1F5D1} Delete Element</button>
    `;

    ctxMenuEl.querySelectorAll('.kk-ctx-item').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const act = btn.dataset.act;
        closeContextMenu();
        if (act === 'back') sendElementToBack(targetEl);
        else if (act === 'front') bringElementToFront(targetEl);
        else if (act === 'vtext') openPane('videotext');
        else if (act === 'merge') openPane('merge');
        else if (act === 'playback') openPane('playback');
        else if (act === 'dup' && targetEl && targetEl.parentElement) {
          const clone = targetEl.cloneNode(true);
          if (clone.style.left) clone.style.left = (parseFloat(clone.style.left) + 24) + 'px';
          if (clone.style.top) clone.style.top = (parseFloat(clone.style.top) + 24) + 'px';
          targetEl.parentElement.appendChild(clone);
          toast('Duplicated element.');
        } else if (act === 'del' && targetEl) {
          if (targetEl.classList.contains('kk-vtm-layer')) {
            removeSlideMask(targetEl.parentElement);
          } else {
            targetEl.remove();
          }
          toast('Deleted element.');
        }
      });
    });

    const menuW = 230;
    const menuH = 270;
    const px = Math.min(x, window.innerWidth - menuW - 10);
    const py = Math.min(y, window.innerHeight - menuH - 10);
    ctxMenuEl.style.left = Math.max(8, px) + 'px';
    ctxMenuEl.style.top = Math.max(8, py) + 'px';
    ctxMenuEl.classList.add('open');
  }

  // =========================================================================
  // 4. OFFLINE 60FPS PROCEDURAL CANVAS VIDEO SHADERS
  // =========================================================================
  function startProceduralCanvas(canvas, preset, opts) {
    if (!canvas) return () => {};
    const ctx = canvas.getContext('2d');
    let running = true;
    let rafId = null;
    let t = Math.random() * 100;

    const particles = [];
    for (let i = 0; i < 95; i++) {
      particles.push({
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.0025,
        vy: -(0.004 + Math.random() * 0.011),
        r: 18 + Math.random() * 54,
        life: Math.random(),
        hue: 12 + Math.random() * 34
      });
    }

    function drawFrame() {
      if (!running) return;
      const w = canvas.width;
      const h = canvas.height;
      const isPlaying = opts.getPlaying ? opts.getPlaying() : true;
      const speed = opts.getSpeed ? opts.getSpeed() : 1.0;

      if (isPlaying) t += 0.025 * speed;

      if (preset === 'fire') {
        const bg = ctx.createLinearGradient(0, h, 0, 0);
        bg.addColorStop(0, '#450a0a');
        bg.addColorStop(0.45, '#9a1c1c');
        bg.addColorStop(0.8, '#ea580c');
        bg.addColorStop(1, '#1c0505');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          if (isPlaying) {
            p.y += p.vy * speed;
            p.x += (p.vx + Math.sin(t * 2.1 + i) * 0.0018) * speed;
            p.life += 0.012 * speed;
            if (p.y < -0.25 || p.life > 1) {
              p.y = 1.05 + Math.random() * 0.2;
              p.x = Math.random();
              p.life = 0;
            }
          }
          const px = p.x * w;
          const py = p.y * h;
          const rad = (p.r * (w / 480)) * (1.15 - p.life * 0.55);
          const grad = ctx.createRadialGradient(px, py, 0, px, py, Math.max(4, rad));
          const alpha = Math.max(0, (1 - p.life) * 0.65);
          grad.addColorStop(0, `hsla(${48 - p.life * 28}, 100%, 72%, ${alpha})`);
          grad.addColorStop(0.45, `hsla(${p.hue}, 100%, 50%, ${alpha * 0.7})`);
          grad.addColorStop(1, 'hsla(8, 100%, 30%, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(px, py, Math.max(4, rad), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
      } else if (preset === 'ocean') {
        const bg = ctx.createLinearGradient(0, 0, w, h);
        bg.addColorStop(0, '#021b3a');
        bg.addColorStop(0.5, '#0369a1');
        bg.addColorStop(1, '#06b6d4');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'screen';
        for (let i = 0; i < 8; i++) {
          const cx = w * (0.15 + 0.7 * (0.5 + 0.5 * Math.sin(t * 0.7 + i * 1.3)));
          const cy = h * (0.2 + 0.6 * (0.5 + 0.5 * Math.cos(t * 0.9 + i * 0.9)));
          const r = w * (0.22 + 0.1 * Math.sin(t + i));
          const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
          g.addColorStop(0, 'rgba(125, 211, 252, 0.55)');
          g.addColorStop(0.5, 'rgba(14, 165, 233, 0.25)');
          g.addColorStop(1, 'rgba(2, 132, 199, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
      } else if (preset === 'aurora') {
        ctx.fillStyle = '#030712';
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'screen';
        const hues = [158, 192, 276, 316];
        for (let i = 0; i < 6; i++) {
          const cx = w * (0.5 + 0.42 * Math.sin(t * 0.6 + i * 1.4));
          const cy = h * (0.5 + 0.35 * Math.cos(t * 0.5 + i * 1.1));
          const r = w * 0.44;
          const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
          g.addColorStop(0, `hsla(${hues[i % hues.length]}, 92%, 58%, 0.65)`);
          g.addColorStop(1, 'hsla(240, 80%, 10%, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
      } else if (preset === 'gold') {
        const bg = ctx.createLinearGradient(0, h, w, 0);
        bg.addColorStop(0, '#1c1917');
        bg.addColorStop(0.5, '#78350f');
        bg.addColorStop(1, '#d97706');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          if (isPlaying) {
            p.y += p.vy * 0.65 * speed;
            p.x += Math.sin(t + i) * 0.0012 * speed;
            if (p.y < -0.15) { p.y = 1.1; p.x = Math.random(); }
          }
          const px = p.x * w, py = p.y * h;
          const rad = (p.r * 0.55) * (w / 480);
          const g = ctx.createRadialGradient(px, py, 0, px, py, rad);
          g.addColorStop(0, 'rgba(254, 240, 138, 0.85)');
          g.addColorStop(0.5, 'rgba(245, 158, 11, 0.35)');
          g.addColorStop(1, 'rgba(180, 83, 9, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(px, py, rad, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
      } else {
        ctx.fillStyle = '#0f0720';
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 7; i++) {
          const cx = w * (0.5 + 0.45 * Math.cos(t * 0.85 + i * 1.2));
          const cy = h * (0.5 + 0.4 * Math.sin(t * 1.05 + i * 0.8));
          const r = w * 0.36;
          const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
          const hue = (i * 55 + t * 25) % 360;
          g.addColorStop(0, `hsla(${hue}, 96%, 60%, 0.65)`);
          g.addColorStop(1, 'hsla(260, 80%, 10%, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
      }

      rafId = requestAnimationFrame(drawFrame);
    }

    rafId = requestAnimationFrame(drawFrame);
    return () => {
      running = false;
      if (rafId) cancelAnimationFrame(rafId);
    };
  }

  // =========================================================================
  // 5. SVG KNOCKOUT MASK & LIVE SLIDE UPDATE
  // =========================================================================
  function escXml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function buildKnockoutMaskSvg(cfg, uid) {
    const W = 960;
    const H = 540;
    const maskId = `kk-vtm-mask-${uid}`;
    const yPct = cfg.vPos === 'top' ? 32 : cfg.vPos === 'bottom' ? 72 : 54;
    const yPx = Math.round((H * yPct) / 100);
    const lines = String(cfg.text || 'FIRE').split(/\n/).slice(0, 3);
    const fontSize = Number(cfg.fontSize) || 150;
    const lineH = fontSize * 1.04;
    const startY = yPx - ((lines.length - 1) * lineH) / 2;

    const textEls = lines.map((line, i) => `
      <text x="${W / 2}" y="${Math.round(startY + i * lineH)}"
        text-anchor="middle" dominant-baseline="central"
        fill="#000000"
        font-family="${escXml(cfg.fontFamily)}"
        font-weight="900"
        font-size="${fontSize}"
        letter-spacing="${Number(cfg.letterSpacing) || 0}">${escXml(line)}</text>
    `).join('');

    const subTextEl = cfg.subtitle && cfg.subtitle.trim()
      ? `<text x="${W / 2}" y="${Math.round(startY + (lines.length - 1) * lineH + fontSize * 0.68)}"
          text-anchor="middle" dominant-baseline="central"
          fill="#000000"
          font-family="${escXml(cfg.fontFamily)}"
          font-weight="800"
          font-size="${Math.max(22, Math.round(fontSize * 0.22))}"
          letter-spacing="4">${escXml(cfg.subtitle.trim())}</text>`
      : '';

    return `
      <svg class="kk-vtm-mask-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <mask id="${maskId}" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}">
            <rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff" />
            ${textEls}
            ${subTextEl}
          </mask>
        </defs>
        <rect x="0" y="0" width="${W}" height="${H}"
          fill="${escXml(cfg.coverColor)}"
          fill-opacity="${cfg.coverOpacity}"
          mask="url(#${maskId})" />
      </svg>
    `;
  }

  function removeSlideMask(host) {
    if (!host) return;
    const existing = host.querySelector('.kk-vtm-layer');
    if (existing) {
      const stop = slideAnimations.get(existing);
      if (typeof stop === 'function') stop();
      slideAnimations.delete(existing);
      existing.remove();
    }
  }

  function liveUpdateMountedMaskIfPresent() {
    const host = getActiveSlideHost();
    const layer = host?.querySelector('.kk-vtm-layer');
    if (!layer) return;
    const svgWrap = layer.querySelector('[data-kk-vtm-svgwrap]');
    if (svgWrap) {
      svgWrap.innerHTML = buildKnockoutMaskSvg(state, maskUidCounter++);
    }
    layer.classList.remove('is-card', 'is-strip', 'is-circle');
    if (state.coverStyle === 'card') layer.classList.add('is-card');
    else if (state.coverStyle === 'strip') layer.classList.add('is-strip');
    else if (state.coverStyle === 'circle') layer.classList.add('is-circle');
  }

  function applyVideoTextToSlide(silent) {
    const host = ensurePptSlideOrHint();
    if (!host) return;

    removeSlideMask(host);

    const layer = document.createElement('div');
    layer.className = 'kk-vtm-layer';
    if (state.coverStyle === 'card') layer.classList.add('is-card');
    else if (state.coverStyle === 'strip') layer.classList.add('is-strip');
    else if (state.coverStyle === 'circle') layer.classList.add('is-circle');
    if (state.zLayer === 'back') layer.classList.add('is-back');

    layer.setAttribute('data-kk-vtm-start', state.startMode);
    layer.setAttribute('data-kk-vtm-preset', state.preset);
    layer._kkPlaying = state.startMode === 'auto' ? state.playing : false;
    layer._kkSpeed = state.speed;

    if (state.mediaType === 'video' && state.customUrl) {
      const vid = document.createElement('video');
      vid.className = 'kk-vtm-media';
      vid.src = state.customUrl;
      vid.loop = state.loop;
      vid.muted = state.muted;
      vid.playsInline = true;
      vid.playbackRate = state.speed;
      if (state.startMode === 'auto' && state.playing) {
        vid.autoplay = true;
        vid.play().catch(() => {});
      }
      layer.appendChild(vid);
    } else if (state.mediaType === 'image' && state.customUrl) {
      const img = document.createElement('img');
      img.className = 'kk-vtm-media';
      img.src = state.customUrl;
      img.alt = 'Masked Media';
      layer.appendChild(img);
    } else {
      const cv = document.createElement('canvas');
      cv.className = 'kk-vtm-media';
      cv.width = 640;
      cv.height = 360;
      layer.appendChild(cv);
      const stopFn = startProceduralCanvas(cv, state.preset, {
        getPlaying: () => layer._kkPlaying,
        getSpeed: () => layer._kkSpeed
      });
      slideAnimations.set(layer, stopFn);
    }

    const svgWrap = document.createElement('div');
    svgWrap.setAttribute('data-kk-vtm-svgwrap', '1');
    svgWrap.style.cssText = 'position:absolute;inset:0;pointer-events:none;';
    svgWrap.innerHTML = buildKnockoutMaskSvg(state, maskUidCounter++);
    layer.appendChild(svgWrap);

    layer.addEventListener('click', (e) => {
      if (e.target.closest('.kk-vtm-bar')) return;
      if (state.startMode !== 'auto') toggleLayerPlayback(layer);
    });

    const bar = document.createElement('div');
    bar.className = 'kk-vtm-bar';

    const btnPlay = document.createElement('button');
    btnPlay.type = 'button';
    btnPlay.textContent = layer._kkPlaying ? '\u23F8 Pause' : '\u25B6 Play';
    btnPlay.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleLayerPlayback(layer, btnPlay);
    });

    const btnLayer = document.createElement('button');
    btnLayer.type = 'button';
    btnLayer.textContent = layer.classList.contains('is-back') ? '\u2B06 Front' : '\u2B07 Back';
    btnLayer.addEventListener('click', (e) => {
      e.stopPropagation();
      layer.classList.toggle('is-back');
      state.zLayer = layer.classList.contains('is-back') ? 'back' : 'front';
      btnLayer.textContent = layer.classList.contains('is-back') ? '\u2B06 Front' : '\u2B07 Back';
    });

    const btnEdit = document.createElement('button');
    btnEdit.type = 'button';
    btnEdit.textContent = '\u270F\uFE0F Edit';
    btnEdit.addEventListener('click', (e) => {
      e.stopPropagation();
      openPane('videotext');
    });

    const btnDel = document.createElement('button');
    btnDel.type = 'button';
    btnDel.className = 'del';
    btnDel.textContent = '\u2715 Remove';
    btnDel.addEventListener('click', (e) => {
      e.stopPropagation();
      removeSlideMask(host);
      toast('Removed Video-Text mask from slide.');
    });

    bar.append(btnPlay, btnLayer, btnEdit, btnDel);
    layer.appendChild(bar);

    host.appendChild(layer);
    if (!silent) toast(`Applied "${state.text || 'FIRE'}" Video-Text knockout to active slide!`);
  }

  function toggleLayerPlayback(layer, btnEl) {
    if (!layer) return;
    layer._kkPlaying = !layer._kkPlaying;
    const vid = layer.querySelector('video');
    if (vid) {
      if (layer._kkPlaying) vid.play().catch(() => {});
      else vid.pause();
    }
    if (btnEl) btnEl.textContent = layer._kkPlaying ? '\u23F8 Pause' : '\u25B6 Play';
  }

  // =========================================================================
  // 6. MS POWERPOINT MERGE SHAPES (5 BOOLEAN OPS)
  // =========================================================================
  function shapePathMarkup(kind, cx, cy, rx, ry, fill) {
    if (kind === 'rect') return `<rect x="${cx - rx}" y="${cy - ry}" width="${rx * 2}" height="${ry * 2}" fill="${fill}" />`;
    if (kind === 'roundrect') return `<rect x="${cx - rx}" y="${cy - ry}" width="${rx * 2}" height="${ry * 2}" rx="28" fill="${fill}" />`;
    if (kind === 'circle') return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" />`;
    if (kind === 'triangle') return `<polygon points="${cx},${cy - ry} ${cx + rx},${cy + ry} ${cx - rx},${cy + ry}" fill="${fill}" />`;
    if (kind === 'hex') {
      const pts = [];
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 6;
        pts.push(`${(cx + rx * Math.cos(a)).toFixed(1)},${(cy + ry * Math.sin(a)).toFixed(1)}`);
      }
      return `<polygon points="${pts.join(' ')}" fill="${fill}" />`;
    }
    if (kind === 'star') {
      const pts = [];
      for (let i = 0; i < 10; i++) {
        const rX = i % 2 === 0 ? rx : rx * 0.45;
        const rY = i % 2 === 0 ? ry : ry * 0.45;
        const a = (Math.PI / 5) * i - Math.PI / 2;
        pts.push(`${(cx + rX * Math.cos(a)).toFixed(1)},${(cy + rY * Math.sin(a)).toFixed(1)}`);
      }
      return `<polygon points="${pts.join(' ')}" fill="${fill}" />`;
    }
    return `<rect x="${cx - rx}" y="${cy - ry}" width="${rx * 2}" height="${ry * 2}" fill="${fill}" />`;
  }

  function buildMergedShapeSvg(cfg, uid) {
    const W = 400, H = 250, cxA = 200, cyA = 125;
    const cxB = 200 + Number(cfg.offsetX || 0);
    const cyB = 125 + Number(cfg.offsetY || 0);
    const s = Number(cfg.scaleB || 1);

    const shapeA = (fill) => shapePathMarkup(cfg.shapeA, cxA, cyA, 170, 102, fill);
    const shapeB = (fill) => {
      if (cfg.shapeB === 'text') {
        return `<text x="${cxB}" y="${cyB}" text-anchor="middle" dominant-baseline="central"
          fill="${fill}" font-family="Impact, 'Arial Black', sans-serif" font-weight="900"
          font-size="${Math.round(88 * s)}" letter-spacing="4">${escXml(cfg.textB || 'FIRE')}</text>`;
      }
      return shapePathMarkup(cfg.shapeB, cxB, cyB, 92 * s, 72 * s, fill);
    };

    const idSub = `kk-ms-sub-${uid}`, idInt = `kk-ms-int-${uid}`;
    const idXorA = `kk-ms-xa-${uid}`, idXorB = `kk-ms-xb-${uid}`;

    if (cfg.op === 'subtract') {
      return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
        <defs><mask id="${idSub}"><rect width="${W}" height="${H}" fill="#ffffff" />${shapeB('#000000')}</mask></defs>
        <g mask="url(#${idSub})">${shapeA(cfg.colorA)}</g>
      </svg>`;
    }
    if (cfg.op === 'union') {
      return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">${shapeA(cfg.colorA)}${shapeB(cfg.colorA)}</svg>`;
    }
    if (cfg.op === 'intersect') {
      return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
        <defs><mask id="${idInt}"><rect width="${W}" height="${H}" fill="#000000" />${shapeB('#ffffff')}</mask></defs>
        <g mask="url(#${idInt})">${shapeA(cfg.colorA)}</g>
      </svg>`;
    }
    if (cfg.op === 'combine') {
      return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <mask id="${idXorA}"><rect width="${W}" height="${H}" fill="#ffffff" />${shapeB('#000000')}</mask>
          <mask id="${idXorB}"><rect width="${W}" height="${H}" fill="#ffffff" />${shapeA('#000000')}</mask>
        </defs>
        <g mask="url(#${idXorA})">${shapeA(cfg.colorA)}</g>
        <g mask="url(#${idXorB})">${shapeB(cfg.colorA)}</g>
      </svg>`;
    }
    return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <mask id="${idXorA}"><rect width="${W}" height="${H}" fill="#ffffff" />${shapeB('#000000')}</mask>
        <mask id="${idXorB}"><rect width="${W}" height="${H}" fill="#ffffff" />${shapeA('#000000')}</mask>
        <mask id="${idInt}"><rect width="${W}" height="${H}" fill="#000000" />${shapeB('#ffffff')}</mask>
      </defs>
      <g mask="url(#${idXorA})" stroke="#ffffff" stroke-width="2">${shapeA(cfg.colorA)}</g>
      <g mask="url(#${idXorB})" stroke="#ffffff" stroke-width="2">${shapeB(cfg.colorB)}</g>
      <g mask="url(#${idInt})" stroke="#ffffff" stroke-width="2">${shapeA('#f59e0b')}</g>
    </svg>`;
  }

  function insertMergedShapeOnSlide() {
    const host = ensurePptSlideOrHint();
    if (!host) return;

    const uid = maskUidCounter++;
    const el = document.createElement('div');
    el.className = 'kk-mshape-el selected';
    el.innerHTML = buildMergedShapeSvg(mergeState, uid);

    const tools = document.createElement('div');
    tools.className = 'kk-mshape-tools';

    const btnBack = document.createElement('button');
    btnBack.type = 'button';
    btnBack.textContent = '\u2B07 Back';
    btnBack.addEventListener('click', (e) => {
      e.stopPropagation();
      const curZ = parseInt(getComputedStyle(el).zIndex, 10) || 65;
      if (curZ > 2) { sendElementToBack(el); btnBack.textContent = '\u2B06 Front'; }
      else { bringElementToFront(el); btnBack.textContent = '\u2B07 Back'; }
    });

    const btnDel = document.createElement('button');
    btnDel.type = 'button';
    btnDel.className = 'del';
    btnDel.textContent = '\u2715';
    btnDel.addEventListener('click', (e) => { e.stopPropagation(); el.remove(); });

    tools.append(btnBack, btnDel);
    el.appendChild(tools);

    const handle = document.createElement('div');
    handle.className = 'kk-mshape-handle';
    el.appendChild(handle);

    el.addEventListener('pointerdown', (e) => {
      if (e.target === handle || e.target.closest('.kk-mshape-tools')) return;
      e.preventDefault();
      e.stopPropagation();
      lastSelectedEl = el;
      host.querySelectorAll('.kk-mshape-el').forEach(n => n.classList.remove('selected'));
      el.classList.add('selected');
      document.body.classList.add('kk-no-select');
      const startX = e.clientX, startY = e.clientY;
      const startLeft = el.offsetLeft, startTop = el.offsetTop;
      el.setPointerCapture(e.pointerId);

      const onMove = (ev) => {
        el.style.left = (startLeft + ev.clientX - startX) + 'px';
        el.style.top = (startTop + ev.clientY - startY) + 'px';
      };
      const onUp = () => {
        document.body.classList.remove('kk-no-select');
        el.removeEventListener('pointermove', onMove);
        el.removeEventListener('pointerup', onUp);
      };
      el.addEventListener('pointermove', onMove);
      el.addEventListener('pointerup', onUp);
    });

    handle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      document.body.classList.add('kk-no-select');
      const startX = e.clientX, startY = e.clientY;
      const startW = el.offsetWidth, startH = el.offsetHeight;
      handle.setPointerCapture(e.pointerId);

      const onMove = (ev) => {
        el.style.width = Math.max(80, startW + ev.clientX - startX) + 'px';
        el.style.height = Math.max(60, startH + ev.clientY - startY) + 'px';
      };
      const onUp = () => {
        document.body.classList.remove('kk-no-select');
        handle.removeEventListener('pointermove', onMove);
        handle.removeEventListener('pointerup', onUp);
      };
      handle.addEventListener('pointermove', onMove);
      handle.addEventListener('pointerup', onUp);
    });

    host.appendChild(el);
    lastSelectedEl = el;
    toast(`Inserted "${mergeState.op.toUpperCase()}" merged shape onto slide!`);
  }

  // =========================================================================
  // 7. SIDEBAR UI RENDERING
  // =========================================================================
  function stopPreviewAnim() {
    if (typeof previewRaf === 'function') {
      previewRaf();
      previewRaf = null;
    }
  }

  function renderPaneBody() {
    if (!paneEl) return;
    stopPreviewAnim();
    const body = paneEl.querySelector('.kk-pm-body');
    if (!body) return;
    paneEl.querySelectorAll('.kk-pm-tab').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === activeTab);
    });
    if (activeTab === 'videotext') renderVideoTextTab(body);
    else if (activeTab === 'merge') renderMergeShapesTab(body);
    else renderPlaybackTab(body);
  }

  function renderVideoTextTab(body) {
    body.innerHTML = `
      <div class="kk-pm-preview" id="kk-pm-live-prev"></div>

      <div class="kk-pm-section">
        <div class="kk-pm-label"><span>Cutout Text (Subtract Mask)</span></div>
        <input class="kk-pm-input" id="kk-pm-text" type="text" value="${escXml(state.text)}" placeholder="e.g. FIRE, LAUNCH, 2026" />
        <input class="kk-pm-input" id="kk-pm-sub" type="text" value="${escXml(state.subtitle)}" placeholder="Optional subtitle (e.g. PRESENTATION)" />
        <div class="kk-pm-row">
          <select class="kk-pm-select" id="kk-pm-font">
            <option value='Impact, "Arial Black", system-ui, sans-serif'>Impact / Bold</option>
            <option value='"Segoe UI Black", "Arial Black", sans-serif'>Heavy Sans</option>
            <option value='Georgia, "Times New Roman", serif'>Editorial Serif</option>
            <option value='"Consolas", "Courier New", monospace'>Tech Mono</option>
          </select>
          <select class="kk-pm-select" id="kk-pm-style">
            <option value="full">Full Slide Cover</option>
            <option value="card">Rounded Card</option>
            <option value="strip">Cinema Strip</option>
            <option value="circle">Circle Badge</option>
          </select>
        </div>
        <div class="kk-pm-label"><span>Text Size</span><span id="kk-pm-fs-val">${state.fontSize}px</span></div>
        <input type="range" id="kk-pm-fs" min="56" max="240" value="${state.fontSize}" />
        <div class="kk-pm-label"><span>Letter Spacing</span><span id="kk-pm-ls-val">${state.letterSpacing}px</span></div>
        <input type="range" id="kk-pm-ls" min="-4" max="32" value="${state.letterSpacing}" />
      </div>

      <div class="kk-pm-section">
        <div class="kk-pm-label"><span>Matte Cover Color</span></div>
        <div class="kk-pm-swatches">
          ${['#09090b', '#111827', '#ffffff', '#0f172a', '#1c1917', '#450a0a'].map(c =>
            `<button type="button" class="kk-pm-swatch ${state.coverColor === c ? 'active' : ''}" data-color="${c}" style="background:${c};" title="${c}"></button>`
          ).join('')}
          <input type="color" id="kk-pm-custom-color" value="${state.coverColor}" style="width:28px;height:24px;border:none;background:none;cursor:pointer;" title="Custom Cover Color" />
        </div>
      </div>

      <div class="kk-pm-section">
        <div class="kk-pm-label"><span>Video / Motion Behind Text</span></div>
        <div class="kk-pm-presets">
          <button type="button" class="kk-pm-preset ${state.mediaType === 'preset' && state.preset === 'fire' ? 'active' : ''}" data-preset="fire">\u{1F525} Roaring Fire</button>
          <button type="button" class="kk-pm-preset ${state.mediaType === 'preset' && state.preset === 'ocean' ? 'active' : ''}" data-preset="ocean">\u{1F30A} Ocean Glow</button>
          <button type="button" class="kk-pm-preset ${state.mediaType === 'preset' && state.preset === 'aurora' ? 'active' : ''}" data-preset="aurora">\u{1F30C} Aurora</button>
          <button type="button" class="kk-pm-preset ${state.mediaType === 'preset' && state.preset === 'gold' ? 'active' : ''}" data-preset="gold">\u2728 Gold Sparks</button>
          <button type="button" class="kk-pm-preset ${state.mediaType === 'preset' && state.preset === 'plasma' ? 'active' : ''}" data-preset="plasma">\u26A1 Cyber Plasma</button>
        </div>
        <div class="kk-pm-dropzone" id="kk-pm-dropzone">
          \u{1F3AC} <b>Drop or Click to Upload Video (.mp4/.webm) or Image/GIF</b>
          ${state.customName ? `<div style="margin-top:4px;color:#ea580c;font-weight:700;">Loaded: ${escXml(state.customName)}</div>` : ''}
          <input type="file" id="kk-pm-file" accept="video/*,image/*" style="display:none;" />
        </div>
      </div>

      <button type="button" class="kk-pm-primary" id="kk-pm-apply">\u{1F525} Apply Video-Text to Slide</button>
      <button type="button" class="kk-pm-danger" id="kk-pm-remove">\u2715 Remove Mask from Active Slide</button>
    `;

    body.querySelector('#kk-pm-font').value = state.fontFamily;
    body.querySelector('#kk-pm-style').value = state.coverStyle;

    const prevHost = body.querySelector('#kk-pm-live-prev');
    function updatePreview() {
      stopPreviewAnim();
      prevHost.innerHTML = '';
      if (state.mediaType === 'video' && state.customUrl) {
        const v = document.createElement('video');
        v.src = state.customUrl;
        v.autoplay = true; v.loop = true; v.muted = true; v.playsInline = true;
        prevHost.appendChild(v);
      } else if (state.mediaType === 'image' && state.customUrl) {
        const img = document.createElement('img');
        img.src = state.customUrl;
        prevHost.appendChild(img);
      } else {
        const cv = document.createElement('canvas');
        cv.width = 320; cv.height = 180;
        prevHost.appendChild(cv);
        previewRaf = startProceduralCanvas(cv, state.preset, {
          getPlaying: () => state.playing,
          getSpeed: () => state.speed
        });
      }
      const maskWrap = document.createElement('div');
      maskWrap.style.cssText = 'position:absolute;inset:0;pointer-events:none;';
      maskWrap.innerHTML = buildKnockoutMaskSvg(state, 'prev-' + (maskUidCounter++));
      prevHost.appendChild(maskWrap);
      liveUpdateMountedMaskIfPresent();
    }

    updatePreview();

    body.querySelector('#kk-pm-text').addEventListener('input', (e) => { state.text = e.target.value; updatePreview(); });
    body.querySelector('#kk-pm-sub').addEventListener('input', (e) => { state.subtitle = e.target.value; updatePreview(); });
    body.querySelector('#kk-pm-font').addEventListener('change', (e) => { state.fontFamily = e.target.value; updatePreview(); });
    body.querySelector('#kk-pm-style').addEventListener('change', (e) => { state.coverStyle = e.target.value; liveUpdateMountedMaskIfPresent(); });
    body.querySelector('#kk-pm-fs').addEventListener('input', (e) => {
      state.fontSize = Number(e.target.value);
      body.querySelector('#kk-pm-fs-val').textContent = state.fontSize + 'px';
      updatePreview();
    });
    body.querySelector('#kk-pm-ls').addEventListener('input', (e) => {
      state.letterSpacing = Number(e.target.value);
      body.querySelector('#kk-pm-ls-val').textContent = state.letterSpacing + 'px';
      updatePreview();
    });

    body.querySelectorAll('.kk-pm-swatch').forEach(sw => {
      sw.addEventListener('click', () => {
        state.coverColor = sw.dataset.color;
        body.querySelector('#kk-pm-custom-color').value = state.coverColor;
        body.querySelectorAll('.kk-pm-swatch').forEach(s => s.classList.toggle('active', s === sw));
        updatePreview();
      });
    });
    body.querySelector('#kk-pm-custom-color').addEventListener('input', (e) => {
      state.coverColor = e.target.value;
      updatePreview();
    });

    body.querySelectorAll('.kk-pm-preset').forEach(btn => {
      btn.addEventListener('click', () => {
        state.mediaType = 'preset';
        state.preset = btn.dataset.preset;
        body.querySelectorAll('.kk-pm-preset').forEach(b => b.classList.toggle('active', b === btn));
        updatePreview();
        if (getActiveSlideHost()?.querySelector('.kk-vtm-layer')) applyVideoTextToSlide(true);
      });
    });

    const dz = body.querySelector('#kk-pm-dropzone');
    const fileInp = body.querySelector('#kk-pm-file');
    function handleFile(file) {
      if (!file) return;
      if (state.customUrl && state.customUrl.startsWith('blob:')) {
        try { URL.revokeObjectURL(state.customUrl); } catch (_) {}
      }
      state.customUrl = URL.createObjectURL(file);
      state.customName = file.name;
      state.mediaType = file.type.startsWith('video/') ? 'video' : 'image';
      renderVideoTextTab(body);
      if (getActiveSlideHost()?.querySelector('.kk-vtm-layer')) applyVideoTextToSlide(true);
    }
    dz.addEventListener('click', () => fileInp.click());
    fileInp.addEventListener('change', (e) => handleFile(e.target.files?.[0]));
    dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('drag'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('drag'));
    dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('drag'); handleFile(e.dataTransfer?.files?.[0]); });

    body.querySelector('#kk-pm-apply').addEventListener('click', () => applyVideoTextToSlide(false));
    body.querySelector('#kk-pm-remove').addEventListener('click', () => {
      const host = getActiveSlideHost();
      if (host) { removeSlideMask(host); toast('Removed mask from active slide.'); }
    });
  }

  function renderMergeShapesTab(body) {
    const ops = [
      { id: 'union', icon: '\u25EF', name: 'Union', desc: 'Combine both shapes into one silhouette' },
      { id: 'combine', icon: '\u2295', name: 'Combine', desc: 'Cut out the overlapping center (XOR)' },
      { id: 'fragment', icon: '\u25EB', name: 'Fragment', desc: 'Split into distinct overlapping regions' },
      { id: 'intersect', icon: '\u2229', name: 'Intersect', desc: 'Keep only where both shapes overlap' },
      { id: 'subtract', icon: '\u25D0', name: 'Subtract', desc: 'Punch Shape B / Text out of Shape A (Video Effect)' }
    ];

    body.innerHTML = `
      <div class="kk-pm-preview" id="kk-pm-merge-prev" style="background:repeating-conic-gradient(#e2e8f0 0% 25%, #f8fafc 0% 50%) 50% / 16px 16px;"></div>

      <div class="kk-pm-section">
        <div class="kk-pm-label"><span>MS PowerPoint Merge Shapes</span></div>
        <div class="kk-pm-ops">
          ${ops.map(o => `
            <button type="button" class="kk-pm-op ${mergeState.op === o.id ? 'active' : ''}" data-op="${o.id}">
              <span style="font-size:18px;width:22px;text-align:center;">${o.icon}</span>
              <span>${o.name}<span class="kk-pm-op-desc">${o.desc}</span></span>
            </button>
          `).join('')}
        </div>
      </div>

      <div class="kk-pm-section">
        <div class="kk-pm-label"><span>Shapes & Cutout Inputs</span></div>
        <div class="kk-pm-row">
          <div>
            <div style="font-size:10.5px;font-weight:700;color:#64748b;margin-bottom:3px;">Base Shape A</div>
            <select class="kk-pm-select" id="kk-ms-a">
              <option value="rect">Rectangle</option>
              <option value="roundrect">Rounded Rect</option>
              <option value="circle">Circle / Oval</option>
              <option value="hex">Hexagon</option>
              <option value="star">Star</option>
            </select>
          </div>
          <div>
            <div style="font-size:10.5px;font-weight:700;color:#64748b;margin-bottom:3px;">Cutout / Shape B</div>
            <select class="kk-pm-select" id="kk-ms-b">
              <option value="text">Text Cutout</option>
              <option value="circle">Circle</option>
              <option value="rect">Rectangle</option>
              <option value="triangle">Triangle</option>
              <option value="star">Star</option>
            </select>
          </div>
        </div>
        <input class="kk-pm-input" id="kk-ms-text" type="text" value="${escXml(mergeState.textB)}" placeholder="Cutout Text (when Shape B = Text)" />
        <div class="kk-pm-row">
          <label style="font-size:11px;font-weight:700;display:flex;align-items:center;gap:6px;">
            Color A <input type="color" id="kk-ms-colA" value="${mergeState.colorA}" />
          </label>
          <label style="font-size:11px;font-weight:700;display:flex;align-items:center;gap:6px;">
            Scale B <input type="range" id="kk-ms-scale" min="0.5" max="1.6" step="0.05" value="${mergeState.scaleB}" style="flex:1;" />
          </label>
        </div>
      </div>

      <button type="button" class="kk-pm-primary" id="kk-ms-insert">+ Insert Merged Shape onto Slide</button>
    `;

    body.querySelector('#kk-ms-a').value = mergeState.shapeA;
    body.querySelector('#kk-ms-b').value = mergeState.shapeB;

    const prevHost = body.querySelector('#kk-pm-merge-prev');
    function updateMergePrev() {
      prevHost.innerHTML = buildMergedShapeSvg(mergeState, 'mprev-' + (maskUidCounter++));
    }
    updateMergePrev();

    body.querySelectorAll('.kk-pm-op').forEach(btn => {
      btn.addEventListener('click', () => {
        mergeState.op = btn.dataset.op;
        body.querySelectorAll('.kk-pm-op').forEach(b => b.classList.toggle('active', b === btn));
        updateMergePrev();
      });
    });
    body.querySelector('#kk-ms-a').addEventListener('change', (e) => { mergeState.shapeA = e.target.value; updateMergePrev(); });
    body.querySelector('#kk-ms-b').addEventListener('change', (e) => { mergeState.shapeB = e.target.value; updateMergePrev(); });
    body.querySelector('#kk-ms-text').addEventListener('input', (e) => { mergeState.textB = e.target.value; updateMergePrev(); });
    body.querySelector('#kk-ms-colA').addEventListener('input', (e) => { mergeState.colorA = e.target.value; updateMergePrev(); });
    body.querySelector('#kk-ms-scale').addEventListener('input', (e) => { mergeState.scaleB = Number(e.target.value); updateMergePrev(); });
    body.querySelector('#kk-ms-insert').addEventListener('click', insertMergedShapeOnSlide);
  }

  function renderPlaybackTab(body) {
    body.innerHTML = `
      <div class="kk-pm-section">
        <div class="kk-pm-label"><span>Video Playback (MS PPT Playback Tab)</span></div>
        <div style="font-size:11px;font-weight:700;color:#475569;">Start Mode</div>
        <select class="kk-pm-select" id="kk-pb-start">
          <option value="auto">Automatically (Recommended)</option>
          <option value="click">When Clicked On</option>
          <option value="sequence">In Click Sequence</option>
        </select>

        <label style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:700;cursor:pointer;margin-top:4px;">
          <input type="checkbox" id="kk-pb-loop" ${state.loop ? 'checked' : ''} /> Loop until Stopped
        </label>
        <label style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:700;cursor:pointer;">
          <input type="checkbox" id="kk-pb-mute" ${state.muted ? 'checked' : ''} /> Mute Video Audio
        </label>

        <div class="kk-pm-label" style="margin-top:4px;"><span>Playback Speed</span><span id="kk-pb-spd-val">${state.speed.toFixed(1)}x</span></div>
        <input type="range" id="kk-pb-speed" min="0.5" max="2.0" step="0.1" value="${state.speed}" />

        <div class="kk-pm-row" style="margin-top:4px;">
          <button type="button" class="kk-pm-secondary" id="kk-pb-play">\u25B6 Play</button>
          <button type="button" class="kk-pm-secondary" id="kk-pb-pause">\u23F8 Pause</button>
        </div>
      </div>

      <div class="kk-pm-section">
        <div class="kk-pm-label"><span>Arrange & Layer Order</span></div>
        <div class="kk-pm-row">
          <button type="button" class="kk-pm-secondary" id="kk-pb-back">\u2B07 Send to Back</button>
          <button type="button" class="kk-pm-secondary" id="kk-pb-front">\u2B06 Bring to Front</button>
        </div>
        <button type="button" class="kk-pm-danger" id="kk-pb-clear">\u2715 Remove Video-Text Mask</button>
      </div>
    `;

    body.querySelector('#kk-pb-start').value = state.startMode;

    function syncLiveLayer() {
      const host = getActiveSlideHost();
      const layer = host?.querySelector('.kk-vtm-layer');
      if (!layer) return;
      layer.setAttribute('data-kk-vtm-start', state.startMode);
      layer._kkSpeed = state.speed;
      layer.classList.toggle('is-back', state.zLayer === 'back');
      const vid = layer.querySelector('video');
      if (vid) {
        vid.loop = state.loop;
        vid.muted = state.muted;
        vid.playbackRate = state.speed;
      }
    }

    body.querySelector('#kk-pb-start').addEventListener('change', (e) => { state.startMode = e.target.value; syncLiveLayer(); });
    body.querySelector('#kk-pb-loop').addEventListener('change', (e) => { state.loop = e.target.checked; syncLiveLayer(); });
    body.querySelector('#kk-pb-mute').addEventListener('change', (e) => { state.muted = e.target.checked; syncLiveLayer(); });
    body.querySelector('#kk-pb-speed').addEventListener('input', (e) => {
      state.speed = Number(e.target.value);
      body.querySelector('#kk-pb-spd-val').textContent = state.speed.toFixed(1) + 'x';
      syncLiveLayer();
    });

    body.querySelector('#kk-pb-play').addEventListener('click', () => {
      state.playing = true;
      const layer = getActiveSlideHost()?.querySelector('.kk-vtm-layer');
      if (layer) { layer._kkPlaying = true; layer.querySelector('video')?.play().catch(() => {}); }
    });
    body.querySelector('#kk-pb-pause').addEventListener('click', () => {
      state.playing = false;
      const layer = getActiveSlideHost()?.querySelector('.kk-vtm-layer');
      if (layer) { layer._kkPlaying = false; layer.querySelector('video')?.pause(); }
    });
    body.querySelector('#kk-pb-back').addEventListener('click', () => {
      const target = lastSelectedEl || getActiveSlideHost()?.querySelector('.kk-vtm-layer');
      if (target) sendElementToBack(target);
    });
    body.querySelector('#kk-pb-front').addEventListener('click', () => {
      const target = lastSelectedEl || getActiveSlideHost()?.querySelector('.kk-vtm-layer');
      if (target) bringElementToFront(target);
    });
    body.querySelector('#kk-pb-clear').addEventListener('click', () => {
      const host = getActiveSlideHost();
      if (host) { removeSlideMask(host); toast('Removed mask from active slide.'); }
    });
  }

  function buildPane() {
    if (paneEl) return paneEl;
    paneEl = document.createElement('aside');
    paneEl.id = 'kk-ppt-mask-pane';
    paneEl.setAttribute('aria-label', 'MS PPT Merge Shapes & Video Text Sidebar');
    paneEl.innerHTML = `
      <div class="kk-pm-head">
        <div>
          <div class="kk-pm-head-title">\u{1F525} Merge Shapes & Video Text</div>
          <div class="kk-pm-head-sub">MS PowerPoint-style Subtract Mask & Playback</div>
        </div>
        <button type="button" class="kk-pm-close" title="Close Sidebar">&times;</button>
      </div>
      <div class="kk-pm-tabs">
        <button type="button" class="kk-pm-tab active" data-tab="videotext">\u{1F525} Video Text</button>
        <button type="button" class="kk-pm-tab" data-tab="merge">\u25D0 Merge Shapes</button>
        <button type="button" class="kk-pm-tab" data-tab="playback">\u25B6 Playback</button>
      </div>
      <div class="kk-pm-body"></div>
    `;

    paneEl.querySelector('.kk-pm-close').addEventListener('click', closePane);
    paneEl.querySelectorAll('.kk-pm-tab').forEach(btn => {
      btn.addEventListener('click', () => { activeTab = btn.dataset.tab; renderPaneBody(); });
    });

    document.body.appendChild(paneEl);
    return paneEl;
  }

  function openPane(tab) {
    if (tab) activeTab = tab;
    buildPane();
    paneEl.classList.add('open');
    document.querySelectorAll('[data-kk-pptmask-trigger]').forEach(b => b.classList.add('active'));
    renderPaneBody();
  }

  function closePane() {
    stopPreviewAnim();
    if (paneEl) paneEl.classList.remove('open');
    document.querySelectorAll('[data-kk-pptmask-trigger]').forEach(b => b.classList.remove('active'));
  }

  function togglePane(tab) {
    if (paneEl && paneEl.classList.contains('open') && (!tab || tab === activeTab)) closePane();
    else openPane(tab || activeTab);
  }

  // =========================================================================
  // 8. STRICT RIGHT-SIDEBAR & COMPACT TOP-BAR DOCKING
  // =========================================================================
  function isPptModeActive() {
    return !!(
      document.querySelector('#pagesWrapper .doc-page.ppt-slide') ||
      document.querySelector('#kkt-ppt-root:not([style*="display: none"])')
    );
  }

  function dockButtons() {
    try {
      const isPpt = isPptModeActive();

      // A. Compact Top Bar Toggle Button (beside Pro Studio / #navBtnCompress)
      const anchor = document.querySelector('[data-kk-hub-trigger]') || document.getElementById('navBtnCompress');
      if (anchor && anchor.parentElement) {
        let topBtn = anchor.parentElement.querySelector('[data-kk-pptmask-trigger="top"]');
        if (!topBtn) {
          topBtn = document.createElement('button');
          topBtn.type = 'button';
          topBtn.className = 'kk-pptmask-topbtn';
          topBtn.setAttribute('data-kk-pptmask-trigger', 'top');
          topBtn.textContent = '\u{1F525} Mask';
          topBtn.title = 'Open MS PPT Merge Shapes & Video-Through-Text Sidebar';
          topBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            togglePane('videotext');
          });
          anchor.insertAdjacentElement('afterend', topBtn);
        }
        topBtn.style.display = isPpt ? 'inline-flex' : 'none';
      }

      // B. Right Sidebar Card — STRICTLY verify it is on the right side of viewport (rect.left > 55% width)
      const existingSide = document.getElementById('kk-pptmask-sidecard');
      if (existingSide) {
        const r = existingSide.getBoundingClientRect();
        if (r.width > 0 && r.left < window.innerWidth * 0.55) {
          // Misplaced into left ribbon — remove immediately!
          existingSide.remove();
        }
      }

      if (!document.getElementById('kk-pptmask-sidecard') && isPpt) {
        const refBtn = Array.from(document.querySelectorAll('button')).find(b => {
          const t = (b.textContent || '').trim();
          if (!t.includes('Open 96 Shapes & Masks')) return false;
          const rect = b.getBoundingClientRect();
          return rect.width > 0 && rect.left > window.innerWidth * 0.55;
        });
        if (refBtn && refBtn.parentElement && refBtn.parentElement.parentElement) {
          const refCard = refBtn.parentElement;
          const card = document.createElement('div');
          card.id = 'kk-pptmask-sidecard';
          card.className = 'kk-pptmask-sidecard';
          card.innerHTML = `
            <div class="kk-pptmask-sidecard-title">\u{1F525} MS PPT Mask & Merge</div>
            <button type="button" class="kk-pptmask-sidebtn" data-kk-pptmask-trigger="side">
              \u25D0 Video Text & Merge Shapes
            </button>
          `;
          card.querySelector('button').addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            togglePane('videotext');
          });
          refCard.insertAdjacentElement('beforebegin', card);
        }
      }

      const sideCard = document.getElementById('kk-pptmask-sidecard');
      if (sideCard) sideCard.style.display = isPpt ? '' : 'none';
    } catch (_) {}
  }

  function init() {
    injectStyles();
    dockButtons();

    // Track selected slide object & provide MS PowerPoint Right-Click menu
    document.addEventListener('pointerdown', (e) => {
      if (ctxMenuEl && !ctxMenuEl.contains(e.target)) closeContextMenu();
      const obj = findSlideObjectTarget(e.target);
      if (obj) lastSelectedEl = obj;
    }, true);

    document.addEventListener('contextmenu', (e) => {
      const obj = findSlideObjectTarget(e.target);
      if (!obj) return;
      e.preventDefault();
      e.stopPropagation();
      openContextMenu(e.clientX, e.clientY, obj);
    }, true);

    // Hook existing ribbon "Forward" / "Backward" buttons so z-index layering actually works
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const t = (btn.textContent || '').trim();
      if (t === 'Backward' && lastSelectedEl && document.body.contains(lastSelectedEl)) {
        sendElementToBack(lastSelectedEl);
      } else if (t === 'Forward' && lastSelectedEl && document.body.contains(lastSelectedEl)) {
        bringElementToFront(lastSelectedEl);
      }
    }, true);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeContextMenu();
        if (paneEl && paneEl.classList.contains('open')) closePane();
      }
    });

    const obs = new MutationObserver(() => {
      clearTimeout(dockTimer);
      dockTimer = setTimeout(dockButtons, 240);
    });
    obs.observe(document.body, { childList: true, subtree: true });

    console.info('[KaakithamPptMaskStudio] v2 Loaded (Strict Right-Sidebar Dock + Context Menu + Live Sync).');
  }

  global.KaakithamPptMaskStudio = {
    open: openPane,
    close: closePane,
    toggle: togglePane,
    openMergeShapes: () => openPane('merge'),
    openPlayback: () => openPane('playback'),
    dock: dockButtons
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);