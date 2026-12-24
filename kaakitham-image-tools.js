/* Kaakitham Image Tools: Click-to-select & auto-select adjustable images with 8 resize handles,
   floating toolbar (size presets, wrap/float mode, rotate 90 deg, flip, opacity, rounded/border, replace, delete),
   and free-move floating images persisted in pages[i].images.
   Load AFTER kaakitham-batch.js, before the closing body tag:
   <script src="kaakitham-image-tools.js"></script> */
(function () {
  'use strict';

  const $ = id => document.getElementById(id);

  let selectedImg = null;
  let selectedPageIdx = -1;
  let selectedFloatItem = null; // non-null when image is in pages[i].images (Float / Free Move)
  let isRenderingPages = false;
  let isMutatingInternally = false;
  let rafSyncId = null;

  let overlayBox = null;
  let toolbarEl = null;
  let replaceInput = null;
  let cropModal = null;
  const origImageSrcMap = new WeakMap();
  const origFloatSrcMap = new Map();

  function notify(msg) {
    if (typeof showToast === 'function') showToast(msg);
  }

  function makeImgId() {
    return typeof generateId === 'function'
      ? generateId()
      : 'img_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function getPages() {
    if (typeof pages !== 'undefined' && Array.isArray(pages)) return pages;
    if (Array.isArray(window.pages)) return window.pages;
    return [];
  }

  function getZoom() {
    return (typeof zoom === 'number' && zoom > 0) ? zoom : 1;
  }

  function normalizeRotation(deg) {
    const n = Number(deg) || 0;
    const mod = ((n % 360) + 360) % 360;
    return mod === 90 || mod === 180 || mod === 270 ? mod : 0;
  }

  function mapDelta(dx, dy, rot, curZoom) {
    const z = curZoom || 1;
    const sx = dx / z;
    const sy = dy / z;
    if (rot === 90) return { x: sy, y: -sx };
    if (rot === 180) return { x: -sx, y: -sy };
    if (rot === 270) return { x: -sy, y: sx };
    return { x: sx, y: sy };
  }

  function commitChanges() {
    if (typeof syncAllEditablesToState === 'function') syncAllEditablesToState();
    if (typeof pushHistorySnapshot === 'function') pushHistorySnapshot();
    if (typeof scheduleAutosave === 'function') scheduleAutosave();
  }

  function isSelectableContentImg(img) {
    if (!img || img.tagName !== 'IMG' || !img.isConnected) return false;
    if (img.classList.contains('kaakitham-pdf-bg')) return false;
    const page = img.closest('#pagesWrapper .doc-page');
    if (!page) return false;
    if (img.closest('.kaakitham-stamp-item, .kaakitham-form-item, .kaakitham-note-item, .kaakitham-shape-item')) {
      return false;
    }
    return !!(img.closest('.page-editable') || img.closest('.kaakitham-float-img-item'));
  }

  function findPageIndexForCard(card) {
    if (!card) return -1;
    const cards = Array.from(document.querySelectorAll('#pagesWrapper .doc-page'));
    return cards.indexOf(card);
  }

  /* =================== STYLES =================== */
  const style = document.createElement('style');
  style.textContent = [
    '.kaakitham-float-img-item{position:absolute;box-sizing:border-box;z-index:16;cursor:move;user-select:none;-webkit-user-select:none;line-height:0;}',
    '.kaakitham-float-img-item img{display:block;width:100%;height:100%;object-fit:fill;pointer-events:auto;}',
    '.kaakitham-img-sel-box{position:fixed;border:2px solid var(--brand);box-shadow:0 0 0 1px rgba(255,255,255,0.75);pointer-events:none;z-index:85;display:none;box-sizing:border-box;outline:none;}',
    '.kaakitham-img-sel-box.open{display:block;}',
    '.kaakitham-img-handle{position:absolute;width:10px;height:10px;background:#ffffff;border:2px solid var(--brand);border-radius:2px;pointer-events:auto;box-sizing:border-box;box-shadow:0 1px 3px rgba(15,23,42,0.25);}',
    '.kaakitham-img-handle[data-dir="nw"]{top:-5px;left:-5px;cursor:nwse-resize;}',
    '.kaakitham-img-handle[data-dir="n"]{top:-5px;left:50%;margin-left:-5px;cursor:ns-resize;}',
    '.kaakitham-img-handle[data-dir="ne"]{top:-5px;right:-5px;cursor:nesw-resize;}',
    '.kaakitham-img-handle[data-dir="e"]{top:50%;right:-5px;margin-top:-5px;cursor:ew-resize;}',
    '.kaakitham-img-handle[data-dir="se"]{bottom:-5px;right:-5px;cursor:nwse-resize;}',
    '.kaakitham-img-handle[data-dir="s"]{bottom:-5px;left:50%;margin-left:-5px;cursor:ns-resize;}',
    '.kaakitham-img-handle[data-dir="sw"]{bottom:-5px;left:-5px;cursor:nesw-resize;}',
    '.kaakitham-img-handle[data-dir="w"]{top:50%;left:-5px;margin-top:-5px;cursor:ew-resize;}',
    '.kaakitham-img-toolbar{position:fixed;z-index:88;display:none;flex-direction:column;gap:5px;padding:7px 9px;background:var(--bg-surface);border:1px solid var(--border-strong);border-radius:var(--radius-md);box-shadow:var(--shadow-md);max-width:calc(100vw - 20px);pointer-events:auto;}',
    '.kaakitham-img-toolbar.open{display:flex;}',
    '.kaakitham-img-tb-row{display:flex;align-items:center;gap:4px;flex-wrap:wrap;}',
    '.kaakitham-img-tb-sep{width:1px;height:18px;background:var(--border-strong);margin:0 2px;flex-shrink:0;}',
    '.kaakitham-img-tb-btn{height:25px;padding:0 7px;border-radius:6px;border:1px solid var(--border);background:var(--bg-subtle);color:var(--text-main);font-family:inherit;font-size:0.71rem;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:4px;white-space:nowrap;}',
    '.kaakitham-img-tb-btn:hover{background:var(--bg-hover);border-color:var(--border-strong);}',
    '.kaakitham-img-tb-btn.active{background:var(--brand-soft);color:var(--brand);border-color:rgba(79,70,229,0.35);}',
    '.kaakitham-img-tb-btn.danger{color:var(--danger);}',
    '.kaakitham-img-tb-btn.danger:hover{background:var(--danger-soft);border-color:rgba(220,38,38,0.3);}',
    '.kaakitham-img-tb-label{font-size:0.68rem;font-weight:700;color:var(--text-muted);white-space:nowrap;}',
    '.kaakitham-img-tb-range{width:68px;accent-color:var(--brand);cursor:pointer;}',
    '.kt-crop-stage{position:relative;display:inline-block;margin:0 auto;max-width:100%;max-height:54vh;background:#0f172a;border-radius:var(--radius-sm);overflow:hidden;touch-action:none;user-select:none;}',
    '.kt-crop-stage canvas{display:block;max-width:100%;max-height:54vh;}',
    '.kt-crop-controls{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;}',
    '.kt-crop-ratios{display:inline-flex;gap:4px;flex-wrap:wrap;}',
    'body.kaakitham-capturing .kaakitham-export-hide{display:none!important;}',
    '@media print{.kaakitham-export-hide{display:none!important;}}'
  ].join('');
  document.head.appendChild(style);

  /* =================== SELECTION OVERLAY & TOOLBAR =================== */
  function ensureUI() {
    if (!overlayBox) {
      overlayBox = document.createElement('div');
      overlayBox.className = 'kaakitham-img-sel-box kaakitham-export-hide';
      overlayBox.id = 'imgSelectionOverlay';
      overlayBox.tabIndex = -1;

      ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].forEach(dir => {
        const h = document.createElement('div');
        h.className = 'kaakitham-img-handle';
        h.dataset.dir = dir;
        h.title = 'Drag to resize';
        h.addEventListener('mousedown', e => startResizeDrag(e, dir));
        overlayBox.appendChild(h);
      });

      overlayBox.addEventListener('keydown', e => {
        if (!selectedImg) return;
        if (e.key === 'Delete' || e.key === 'Backspace') {
          e.preventDefault();
          deleteSelectedImage();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          deselectImage();
        }
      });

      document.body.appendChild(overlayBox);
    }

    if (!toolbarEl) {
      toolbarEl = document.createElement('div');
      toolbarEl.className = 'kaakitham-img-toolbar kaakitham-export-hide';
      toolbarEl.id = 'imgFloatToolbar';
      toolbarEl.setAttribute('role', 'toolbar');
      toolbarEl.setAttribute('aria-label', 'Image Adjustments');
      toolbarEl.addEventListener('mousedown', e => {
        if (e.target.tagName !== 'INPUT') e.preventDefault();
        e.stopPropagation();
      });

      toolbarEl.innerHTML =
        '<div class="kaakitham-img-tb-row">' +
        '<span class="kaakitham-img-tb-label">Size</span>' +
        '<button type="button" class="kaakitham-img-tb-btn" data-pct="25">25%</button>' +
        '<button type="button" class="kaakitham-img-tb-btn" data-pct="50">50%</button>' +
        '<button type="button" class="kaakitham-img-tb-btn" data-pct="75">75%</button>' +
        '<button type="button" class="kaakitham-img-tb-btn" data-pct="100">100%</button>' +
        '<span class="mono" id="imgToolWidthReadout" style="font-size:0.69rem;color:var(--text-muted);min-width:44px;text-align:right;">0px</span>' +
        '<div class="kaakitham-img-tb-sep"></div>' +
        '<span class="kaakitham-img-tb-label">Pos</span>' +
        '<button type="button" class="kaakitham-img-tb-btn" data-pos="inline">Inline</button>' +
        '<button type="button" class="kaakitham-img-tb-btn" data-pos="left">Left</button>' +
        '<button type="button" class="kaakitham-img-tb-btn" data-pos="center">Center</button>' +
        '<button type="button" class="kaakitham-img-tb-btn" data-pos="right">Right</button>' +
        '<button type="button" class="kaakitham-img-tb-btn" data-pos="float" title="Free move anywhere on page">Float</button>' +
        '</div>' +
        '<div class="kaakitham-img-tb-row">' +
        '<button type="button" class="kaakitham-img-tb-btn" id="imgTbRotL" title="Rotate -90°">↺ -90°</button>' +
        '<button type="button" class="kaakitham-img-tb-btn" id="imgTbRotR" title="Rotate +90°">↻ +90°</button>' +
        '<button type="button" class="kaakitham-img-tb-btn" id="imgTbFlip" title="Flip Horizontal">⇄ Flip</button>' +
        '<div class="kaakitham-img-tb-sep"></div>' +
        '<span class="kaakitham-img-tb-label">Opacity</span>' +
        '<input type="range" class="kaakitham-img-tb-range" id="imgTbOpacity" min="0.2" max="1" step="0.05" value="1" />' +
        '<span class="mono" id="imgTbOpacityVal" style="font-size:0.68rem;color:var(--text-muted);min-width:30px;">100%</span>' +
        '<button type="button" class="kaakitham-img-tb-btn" id="imgTbRounded" title="Toggle Rounded / Border">Rounded</button>' +
        '<button type="button" class="kaakitham-img-tb-btn" id="imgTbCrop" title="Crop & Compress Image">Crop / Quality</button>' +
        '<button type="button" class="kaakitham-img-tb-btn" id="imgTbReplace" title="Replace Image">Replace</button>' +
        '<button type="button" class="kaakitham-img-tb-btn danger" id="imgTbDelete" title="Delete Image (Del)">×</button>' +
        '</div>';

      document.body.appendChild(toolbarEl);

      toolbarEl.querySelectorAll('[data-pct]').forEach(btn => {
        btn.addEventListener('click', () => applyWidthPreset(Number(btn.dataset.pct)));
      });
      toolbarEl.querySelectorAll('[data-pos]').forEach(btn => {
        btn.addEventListener('click', () => setImagePositionMode(btn.dataset.pos));
      });
      $('imgTbRotL').addEventListener('click', () => rotateSelectedImage(-90));
      $('imgTbRotR').addEventListener('click', () => rotateSelectedImage(90));
      $('imgTbFlip').addEventListener('click', flipSelectedImage);
      $('imgTbOpacity').addEventListener('input', () => {
        setSelectedOpacity(Number($('imgTbOpacity').value), false);
      });
      $('imgTbOpacity').addEventListener('change', () => {
        setSelectedOpacity(Number($('imgTbOpacity').value), true);
      });
      $('imgTbRounded').addEventListener('click', toggleRoundedBorder);
      $('imgTbCrop').addEventListener('click', openCropModal);
      $('imgTbReplace').addEventListener('click', triggerReplaceSelectedImage);
      $('imgTbDelete').addEventListener('click', deleteSelectedImage);
    }

    if (!replaceInput) {
      replaceInput = document.createElement('input');
      replaceInput.type = 'file';
      replaceInput.id = 'imgToolReplaceInput';
      replaceInput.accept = 'image/*';
      replaceInput.hidden = true;
      document.body.appendChild(replaceInput);
      replaceInput.addEventListener('change', e => {
        const f = e.target.files && e.target.files[0];
        e.target.value = '';
        if (f) handleReplaceImageFile(f);
      });
    }
  }

  function detectInlinePosMode(img) {
    if (!img) return 'inline';
    const fl = (img.style.float || img.style.cssFloat || '').toLowerCase();
    if (fl === 'left') return 'left';
    if (fl === 'right') return 'right';
    if (img.style.display === 'block' && img.style.marginLeft === 'auto' && img.style.marginRight === 'auto') {
      return 'center';
    }
    return 'inline';
  }

  function updateToolbarState() {
    if (!toolbarEl || !selectedImg || !selectedImg.isConnected) return;
    const z = getZoom();
    const rect = selectedImg.getBoundingClientRect();
    const curW = Math.round(selectedFloatItem ? selectedFloatItem.width : (selectedImg.offsetWidth || (rect.width / z)));
    $('imgToolWidthReadout').textContent = `${curW}px`;

    const op = selectedFloatItem
      ? (Number.isFinite(Number(selectedFloatItem.opacity)) ? Number(selectedFloatItem.opacity) : 1)
      : (selectedImg.style.opacity !== '' ? Number(selectedImg.style.opacity) : 1);
    const clampedOp = Math.min(1, Math.max(0.2, Number.isFinite(op) ? op : 1));
    $('imgTbOpacity').value = String(clampedOp);
    $('imgTbOpacityVal').textContent = `${Math.round(clampedOp * 100)}%`;

    const isRounded = selectedFloatItem
      ? !!selectedFloatItem.rounded
      : (selectedImg.dataset.kaakithamRounded === '1' || parseFloat(selectedImg.style.borderRadius || '0') >= 10);
    $('imgTbRounded').classList.toggle('active', isRounded);

    const curPos = selectedFloatItem ? 'float' : detectInlinePosMode(selectedImg);
    toolbarEl.querySelectorAll('[data-pos]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.pos === curPos);
    });
  }

  function positionOverlayAndToolbar() {
    if (!overlayBox || !toolbarEl) return;
    if (!selectedImg || !selectedImg.isConnected || (typeof viewMode !== 'undefined' && viewMode !== 'editor')) {
      overlayBox.classList.remove('open');
      toolbarEl.classList.remove('open');
      return;
    }

    const r = selectedImg.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) {
      overlayBox.classList.remove('open');
      toolbarEl.classList.remove('open');
      return;
    }

    overlayBox.style.left = Math.round(r.left) + 'px';
    overlayBox.style.top = Math.round(r.top) + 'px';
    overlayBox.style.width = Math.round(r.width) + 'px';
    overlayBox.style.height = Math.round(r.height) + 'px';
    overlayBox.classList.add('open');

    toolbarEl.classList.add('open');
    const tbW = toolbarEl.offsetWidth || 420;
    const tbH = toolbarEl.offsetHeight || 68;
    let top = Math.round(r.top - tbH - 10);
    if (top < 64) {
      top = Math.min(window.innerHeight - tbH - 10, Math.round(r.bottom + 10));
    }
    const left = Math.max(10, Math.min(window.innerWidth - tbW - 10, Math.round(r.left)));
    toolbarEl.style.top = top + 'px';
    toolbarEl.style.left = left + 'px';
    updateToolbarState();
  }

  function schedulePositionSync() {
    if (rafSyncId) return;
    rafSyncId = requestAnimationFrame(() => {
      rafSyncId = null;
      positionOverlayAndToolbar();
    });
  }

  function selectImage(img) {
    if (!isSelectableContentImg(img)) return;
    ensureUI();
    selectedImg = img;
    const card = img.closest('.doc-page');
    selectedPageIdx = findPageIndexForCard(card);
    selectedFloatItem = null;

    const list = getPages();
    const floatWrap = img.closest('.kaakitham-float-img-item');
    if (floatWrap && list[selectedPageIdx] && Array.isArray(list[selectedPageIdx].images)) {
      selectedFloatItem = list[selectedPageIdx].images.find(im => im.id === floatWrap.dataset.floatImgId) || null;
    }

    // Upgrade index.html's max-width:340px cap so user can resize smoothly above 340px too
    if (!selectedFloatItem && img.style.maxWidth === '340px' && !img.style.width) {
      const w = Math.round(img.offsetWidth || Math.min(340, img.naturalWidth || 340));
      img.style.width = w + 'px';
      img.style.maxWidth = '100%';
    }

    positionOverlayAndToolbar();
  }

  function deselectImage() {
    selectedImg = null;
    selectedPageIdx = -1;
    selectedFloatItem = null;
    if (overlayBox) overlayBox.classList.remove('open');
    if (toolbarEl) toolbarEl.classList.remove('open');
  }

  /* =================== RESIZE HANDLES (8 DIRECTIONS) =================== */
  function startResizeDrag(e, dir) {
    if (!selectedImg || !selectedImg.isConnected) return;
    e.preventDefault();
    e.stopPropagation();

    const z = getZoom();
    const p = getPages()[selectedPageIdx];
    const rot = normalizeRotation(p && p.rotation);
    const startX = e.clientX;
    const startY = e.clientY;

    const rect = selectedImg.getBoundingClientRect();
    const origW = Math.max(24, selectedFloatItem ? selectedFloatItem.width : (selectedImg.offsetWidth || rect.width / z));
    const origH = Math.max(24, selectedFloatItem ? selectedFloatItem.height : (selectedImg.offsetHeight || rect.height / z));
    const origLeft = selectedFloatItem ? selectedFloatItem.left : 0;
    const origTop = selectedFloatItem ? selectedFloatItem.top : 0;
    const aspect = origW / Math.max(1, origH);
    const isCorner = dir.length === 2;
    let changed = false;

    const floatWrap = selectedFloatItem ? selectedImg.closest('.kaakitham-float-img-item') : null;

    const onMove = ev => {
      const d = mapDelta(ev.clientX - startX, ev.clientY - startY, rot, z);
      let nw = origW;
      let nh = origH;
      let nl = origLeft;
      let nt = origTop;

      if (dir.includes('e')) nw = Math.max(24, Math.round(origW + d.x));
      if (dir.includes('s')) nh = Math.max(24, Math.round(origH + d.y));
      if (dir.includes('w')) {
        nw = Math.max(24, Math.round(origW - d.x));
        if (selectedFloatItem) nl = Math.max(0, Math.round(origLeft + (origW - nw)));
      }
      if (dir.includes('n')) {
        nh = Math.max(24, Math.round(origH - d.y));
        if (selectedFloatItem) nt = Math.max(0, Math.round(origTop + (origH - nh)));
      }

      if (isCorner) {
        if (Math.abs(d.x) >= Math.abs(d.y)) {
          nh = Math.max(24, Math.round(nw / aspect));
        } else {
          nw = Math.max(24, Math.round(nh * aspect));
        }
        if (selectedFloatItem) {
          if (dir.includes('w')) {
            const rawLeft = Math.round(origLeft + (origW - nw));
            if (rawLeft < 0) {
              nl = 0;
              nw = Math.max(24, origLeft + origW);
              nh = Math.max(24, Math.round(nw / aspect));
            } else {
              nl = rawLeft;
            }
          }
          if (dir.includes('n')) {
            const rawTop = Math.round(origTop + (origH - nh));
            if (rawTop < 0) {
              nt = 0;
              nh = Math.max(24, origTop + origH);
              nw = Math.max(24, Math.round(nh * aspect));
              if (dir.includes('w')) nl = Math.max(0, Math.round(origLeft + (origW - nw)));
            } else {
              nt = rawTop;
            }
          }
        }
      }

      changed = true;
      if (selectedFloatItem && floatWrap) {
        selectedFloatItem.width = nw;
        selectedFloatItem.height = nh;
        selectedFloatItem.left = nl;
        selectedFloatItem.top = nt;
        floatWrap.style.width = nw + 'px';
        floatWrap.style.height = nh + 'px';
        floatWrap.style.left = nl + 'px';
        floatWrap.style.top = nt + 'px';
      } else {
        selectedImg.style.maxWidth = '100%';
        selectedImg.style.width = nw + 'px';
        selectedImg.style.height = isCorner ? 'auto' : (nh + 'px');
      }
      positionOverlayAndToolbar();
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      if (changed) commitChanges();
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  /* =================== IMAGE ADJUSTMENTS =================== */
  function applyWidthPreset(pct) {
    if (!selectedImg || !selectedImg.isConnected) return;
    const p = getPages()[selectedPageIdx];
    const printableW = (p && p.isSlide) ? 844 : 666;
    const targetW = Math.max(32, Math.round((printableW * pct) / 100));
    const curW = Math.max(1, selectedFloatItem ? selectedFloatItem.width : (selectedImg.offsetWidth || targetW));
    const curH = Math.max(1, selectedFloatItem ? selectedFloatItem.height : (selectedImg.offsetHeight || targetW));
    const ratio = (selectedImg.naturalWidth && selectedImg.naturalHeight)
      ? (selectedImg.naturalHeight / selectedImg.naturalWidth)
      : (curH / curW);

    if (selectedFloatItem) {
      const floatWrap = selectedImg.closest('.kaakitham-float-img-item');
      selectedFloatItem.width = targetW;
      selectedFloatItem.height = Math.max(24, Math.round(targetW * ratio));
      if (floatWrap) {
        floatWrap.style.width = selectedFloatItem.width + 'px';
        floatWrap.style.height = selectedFloatItem.height + 'px';
      }
    } else {
      selectedImg.style.maxWidth = '100%';
      selectedImg.style.width = targetW + 'px';
      selectedImg.style.height = 'auto';
    }
    commitChanges();
    positionOverlayAndToolbar();
  }

  function applyInlinePosStyle(img, mode) {
    img.style.float = '';
    img.style.cssFloat = '';
    if (mode === 'left') {
      img.style.display = 'inline-block';
      img.style.float = 'left';
      img.style.margin = '4px 14px 8px 0';
    } else if (mode === 'right') {
      img.style.display = 'inline-block';
      img.style.float = 'right';
      img.style.margin = '4px 0 8px 14px';
    } else if (mode === 'center') {
      img.style.display = 'block';
      img.style.margin = '10px auto';
    } else {
      img.style.display = 'inline-block';
      img.style.margin = '0 4px 0 0';
    }
  }

  function setImagePositionMode(mode) {
    if (!selectedImg || !selectedImg.isConnected) return;
    const list = getPages();
    const p = list[selectedPageIdx];
    const cards = document.querySelectorAll('#pagesWrapper .doc-page');
    const card = cards[selectedPageIdx];
    if (!p || !card) return;

    if (mode === 'float') {
      if (selectedFloatItem) return;
      const z = getZoom();
      const r = selectedImg.getBoundingClientRect();
      const cr = card.getBoundingClientRect();
      const w = Math.max(32, Math.round(selectedImg.offsetWidth || r.width / z || 240));
      const h = Math.max(24, Math.round(selectedImg.offsetHeight || r.height / z || 160));
      const rot = normalizeRotation(p.rotation);
      const left = rot ? 80 : Math.max(0, Math.min(Math.max(0, card.clientWidth - w), Math.round((r.left - cr.left) / z)));
      const top = rot ? 100 : Math.max(0, Math.min(Math.max(0, card.clientHeight - h), Math.round((r.top - cr.top) / z)));
      const opacity = selectedImg.style.opacity !== '' ? Number(selectedImg.style.opacity) : 1;
      const rounded = selectedImg.dataset.kaakithamRounded === '1' || parseFloat(selectedImg.style.borderRadius || '0') >= 10;

      const item = {
        id: makeImgId(),
        src: selectedImg.src,
        alt: selectedImg.alt || 'Image',
        left,
        top,
        width: w,
        height: h,
        opacity: Number.isFinite(opacity) ? opacity : 1,
        rounded
      };

      isMutatingInternally = true;
      try {
        selectedImg.remove();
        if (!Array.isArray(p.images)) p.images = [];
        p.images.push(item);
        const floatEl = createFloatingImageElement(selectedPageIdx, item, true);
        card.appendChild(floatEl);
        const newImg = floatEl.querySelector('img');
        commitChanges();
        selectImage(newImg);
      } finally {
        isMutatingInternally = false;
      }
      notify('Image set to Float (drag anywhere on page)');
      return;
    }

    // Inline / Left / Center / Right
    if (selectedFloatItem) {
      const floatWrap = selectedImg.closest('.kaakitham-float-img-item');
      const ed = card.querySelector('.page-editable');
      if (!ed) return;

      const newImg = document.createElement('img');
      newImg.src = selectedFloatItem.src;
      newImg.alt = selectedFloatItem.alt || 'Image';
      newImg.style.width = Math.round(selectedFloatItem.width || 280) + 'px';
      newImg.style.height = 'auto';
      newImg.style.maxWidth = '100%';
      newImg.style.opacity = String(selectedFloatItem.opacity ?? 1);
      applyRoundedStyle(newImg, !!selectedFloatItem.rounded);
      applyInlinePosStyle(newImg, mode);

      isMutatingInternally = true;
      try {
        p.images = (p.images || []).filter(im => im.id !== selectedFloatItem.id);
        if (floatWrap) floatWrap.remove();
        const para = document.createElement('p');
        para.appendChild(newImg);
        ed.appendChild(para);
        commitChanges();
        selectImage(newImg);
      } finally {
        isMutatingInternally = false;
      }
      return;
    }

    applyInlinePosStyle(selectedImg, mode);
    commitChanges();
    positionOverlayAndToolbar();
  }

  function applyRoundedStyle(img, rounded) {
    if (!img) return;
    if (rounded) {
      img.dataset.kaakithamRounded = '1';
      img.style.borderRadius = '12px';
      img.style.border = '2px solid #cbd5e1';
      img.style.boxShadow = '0 4px 12px rgba(15,23,42,0.12)';
    } else {
      delete img.dataset.kaakithamRounded;
      img.style.borderRadius = '6px';
      img.style.border = '';
      img.style.boxShadow = '';
    }
  }

  function toggleRoundedBorder() {
    if (!selectedImg || !selectedImg.isConnected) return;
    if (selectedFloatItem) {
      selectedFloatItem.rounded = !selectedFloatItem.rounded;
      applyRoundedStyle(selectedImg, selectedFloatItem.rounded);
    } else {
      const next = !(selectedImg.dataset.kaakithamRounded === '1' || parseFloat(selectedImg.style.borderRadius || '0') >= 10);
      applyRoundedStyle(selectedImg, next);
    }
    commitChanges();
    positionOverlayAndToolbar();
  }

  function setSelectedOpacity(val, commit) {
    if (!selectedImg || !selectedImg.isConnected) return;
    const op = Math.min(1, Math.max(0.2, Number(val) || 1));
    selectedImg.style.opacity = String(op);
    if (selectedFloatItem) selectedFloatItem.opacity = op;
    $('imgTbOpacityVal').textContent = `${Math.round(op * 100)}%`;
    if (commit) commitChanges();
  }

  function transformImageViaCanvas(img, mode, deg) {
    return new Promise((resolve, reject) => {
      const temp = new Image();
      if (!img.src.startsWith('data:') && !img.src.startsWith('blob:')) {
        temp.crossOrigin = 'anonymous';
      }
      temp.onload = () => {
        try {
          const w = temp.naturalWidth || img.naturalWidth || img.offsetWidth || 300;
          const h = temp.naturalHeight || img.naturalHeight || img.offsetHeight || 200;
          const canvas = document.createElement('canvas');
          const swap = mode === 'rotate' && (deg === 90 || deg === -90 || deg === 270 || deg === -270);
          canvas.width = swap ? h : w;
          canvas.height = swap ? w : h;
          const ctx = canvas.getContext('2d');
          ctx.translate(canvas.width / 2, canvas.height / 2);
          if (mode === 'rotate') {
            ctx.rotate((deg * Math.PI) / 180);
          } else if (mode === 'flipH') {
            ctx.scale(-1, 1);
          }
          ctx.drawImage(temp, -w / 2, -h / 2, w, h);
          resolve({ dataUrl: canvas.toDataURL('image/png'), swap });
        } catch (err) {
          reject(err);
        }
      };
      temp.onerror = () => reject(new Error('Image load failed'));
      temp.src = img.src;
    });
  }

  function applyCssFallbackTransform(img, floatItem) {
    const rot = Number((floatItem && floatItem.rot !== undefined) ? floatItem.rot : (img.dataset.kaakithamRot || 0)) || 0;
    const flip = (floatItem && floatItem.flip !== undefined) ? !!floatItem.flip : (img.dataset.kaakithamFlip === '1');
    const parts = [];
    if (rot) parts.push(`rotate(${rot}deg)`);
    if (flip) parts.push('scaleX(-1)');
    img.style.transform = parts.join(' ');
  }

  async function rotateSelectedImage(deg) {
    if (!selectedImg || !selectedImg.isConnected) return;
    const img = selectedImg;
    const floatItem = selectedFloatItem;
    const curW = Math.max(24, floatItem ? floatItem.width : (img.offsetWidth || 240));
    const curH = Math.max(24, floatItem ? floatItem.height : (img.offsetHeight || 180));

    try {
      const res = await transformImageViaCanvas(img, 'rotate', deg);
      isMutatingInternally = true;
      try {
        img.src = res.dataUrl;
        if (floatItem) {
          floatItem.src = res.dataUrl;
          delete floatItem.rot;
          if (res.swap) {
            floatItem.width = curH;
            floatItem.height = curW;
            const wrap = img.closest('.kaakitham-float-img-item');
            if (wrap) {
              wrap.style.width = curH + 'px';
              wrap.style.height = curW + 'px';
            }
          }
        } else if (res.swap) {
          img.style.maxWidth = '100%';
          img.style.width = curH + 'px';
          img.style.height = 'auto';
        }
        commitChanges();
      } finally {
        isMutatingInternally = false;
      }
      requestAnimationFrame(positionOverlayAndToolbar);
      notify(`Rotated image ${deg > 0 ? '+90°' : '-90°'}`);
    } catch (_) {
      // Fallback CSS rotation if cross-origin canvas is tainted
      const prev = Number((floatItem && floatItem.rot) || img.dataset.kaakithamRot || 0);
      const next = ((prev + deg) % 360 + 360) % 360;
      img.dataset.kaakithamRot = String(next);
      if (floatItem) floatItem.rot = next;
      applyCssFallbackTransform(img, floatItem);
      commitChanges();
      positionOverlayAndToolbar();
    }
  }

  async function flipSelectedImage() {
    if (!selectedImg || !selectedImg.isConnected) return;
    const img = selectedImg;
    const floatItem = selectedFloatItem;
    try {
      const res = await transformImageViaCanvas(img, 'flipH', 0);
      isMutatingInternally = true;
      try {
        img.src = res.dataUrl;
        if (floatItem) {
          floatItem.src = res.dataUrl;
          delete floatItem.flip;
        }
        commitChanges();
      } finally {
        isMutatingInternally = false;
      }
      notify('Flipped image horizontally');
    } catch (_) {
      const flipped = floatItem ? !!floatItem.flip : (img.dataset.kaakithamFlip === '1');
      const nextFlip = !flipped;
      img.dataset.kaakithamFlip = nextFlip ? '1' : '0';
      if (floatItem) floatItem.flip = nextFlip;
      applyCssFallbackTransform(img, floatItem);
      commitChanges();
    }
  }

  /* =================== INTERACTIVE CROP & QUALITY COMPRESSION =================== */
  let cropState = null;

  function getOriginalSrcForSelected(img, floatItem) {
    if (floatItem) {
      if (!origFloatSrcMap.has(floatItem.id)) origFloatSrcMap.set(floatItem.id, floatItem.src);
      return origFloatSrcMap.get(floatItem.id);
    }
    if (!origImageSrcMap.has(img)) origImageSrcMap.set(img, img.src);
    return origImageSrcMap.get(img);
  }

  function ensureCropModal() {
    if (cropModal) return cropModal;
    cropModal = document.createElement('div');
    cropModal.id = 'imgCropModal';
    cropModal.className = 'modal-backdrop';
    cropModal.setAttribute('role', 'dialog');
    cropModal.setAttribute('aria-modal', 'true');
    cropModal.setAttribute('aria-label', 'Crop and Compress Image');
    cropModal.innerHTML =
      '<div class="modal-card" style="width:min(720px,96vw);max-height:92vh;overflow-y:auto;display:flex;flex-direction:column;gap:10px;">' +
      '  <div style="display:flex;justify-content:space-between;align-items:center;">' +
      '    <strong>Crop &amp; Compress Image</strong>' +
      '    <button type="button" class="tool-btn" id="imgCropClose" aria-label="Close">✕</button>' +
      '  </div>' +
      '  <div class="kt-crop-controls">' +
      '    <div class="kt-crop-ratios" role="group" aria-label="Aspect Ratio">' +
      '      <button type="button" class="btn btn-sm active" data-crop-ratio="free">Free</button>' +
      '      <button type="button" class="btn btn-sm" data-crop-ratio="1">1:1</button>' +
      '      <button type="button" class="btn btn-sm" data-crop-ratio="1.3333">4:3</button>' +
      '      <button type="button" class="btn btn-sm" data-crop-ratio="1.7778">16:9</button>' +
      '    </div>' +
      '    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:0.75rem;font-weight:600;">' +
      '      <label>Format <select class="input-sm" id="imgCropFormat"><option value="image/jpeg">JPEG</option><option value="image/webp">WebP</option><option value="image/png">PNG</option></select></label>' +
      '      <label>Quality <input type="range" id="imgCropQuality" min="25" max="100" step="5" value="85" style="width:78px;" /> <span class="mono" id="imgCropQualityVal">85%</span></label>' +
      '    </div>' +
      '  </div>' +
      '  <div style="display:flex;justify-content:center;background:#0f172a;border-radius:var(--radius-md);padding:8px;">' +
      '    <div class="kt-crop-stage"><canvas id="imgCropCanvas"></canvas></div>' +
      '  </div>' +
      '  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">' +
      '    <span class="mono" id="imgCropStats" style="font-size:0.74rem;color:var(--text-muted);">Select crop area</span>' +
      '    <div style="display:flex;gap:6px;">' +
      '      <button type="button" class="btn btn-sm" id="imgCropResetBtn">Reset Original</button>' +
      '      <button type="button" class="btn btn-sm" id="imgCropCancelBtn">Cancel</button>' +
      '      <button type="button" class="btn btn-sm btn-primary" id="imgCropApplyBtn">Apply Crop &amp; Compress</button>' +
      '    </div>' +
      '  </div>' +
      '</div>';
    document.body.appendChild(cropModal);

    const close = () => {
      cropModal.classList.remove('open');
      cropState = null;
    };
    $('imgCropClose').addEventListener('click', close);
    $('imgCropCancelBtn').addEventListener('click', close);
    cropModal.addEventListener('click', e => { if (e.target === cropModal) close(); });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && cropModal.classList.contains('open')) close();
    });

    cropModal.querySelectorAll('[data-crop-ratio]').forEach(btn => {
      btn.addEventListener('click', () => {
        cropModal.querySelectorAll('[data-crop-ratio]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        if (!cropState) return;
        const val = btn.dataset.cropRatio;
        cropState.aspect = val === 'free' ? null : Number(val);
        enforceCropAspect();
        renderCropCanvas();
      });
    });

    $('imgCropQuality').addEventListener('input', () => {
      $('imgCropQualityVal').textContent = `${$('imgCropQuality').value}%`;
      updateCropStats();
    });
    $('imgCropFormat').addEventListener('change', () => {
      const isPng = $('imgCropFormat').value === 'image/png';
      $('imgCropQuality').disabled = isPng;
      updateCropStats();
    });
    $('imgCropResetBtn').addEventListener('click', () => {
      if (!cropState) return;
      cropState.rect = { x: 0, y: 0, w: 1, h: 1 };
      cropState.aspect = null;
      cropModal.querySelectorAll('[data-crop-ratio]').forEach(b => b.classList.toggle('active', b.dataset.cropRatio === 'free'));
      renderCropCanvas();
      updateCropStats();
    });
    $('imgCropApplyBtn').addEventListener('click', applyCropAndCompress);

    const canvas = $('imgCropCanvas');
    const rel = e => {
      const r = canvas.getBoundingClientRect();
      return {
        x: Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width))),
        y: Math.max(0, Math.min(1, (e.clientY - r.top) / Math.max(1, r.height)))
      };
    };
    const hitHandle = pt => {
      if (!cropState) return null;
      const rc = cropState.rect;
      const corners = [
        ['nw', rc.x, rc.y],
        ['ne', rc.x + rc.w, rc.y],
        ['sw', rc.x, rc.y + rc.h],
        ['se', rc.x + rc.w, rc.y + rc.h]
      ];
      for (const [name, cx, cy] of corners) {
        if (Math.hypot(pt.x - cx, pt.y - cy) < 0.06) return name;
      }
      if (pt.x >= rc.x && pt.x <= rc.x + rc.w && pt.y >= rc.y && pt.y <= rc.y + rc.h) return 'move';
      return null;
    };

    canvas.addEventListener('pointerdown', e => {
      if (!cropState) return;
      const pt = rel(e);
      const mode = hitHandle(pt);
      if (!mode) return;
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      cropState.drag = { mode, startPt: pt, orig: { ...cropState.rect } };
    });

    canvas.addEventListener('pointermove', e => {
      if (!cropState) return;
      const pt = rel(e);
      if (!cropState.drag) {
        const h = hitHandle(pt);
        canvas.style.cursor = h === 'move' ? 'move' : (h ? 'crosshair' : 'default');
        return;
      }
      const { mode, startPt, orig } = cropState.drag;
      const dx = pt.x - startPt.x;
      const dy = pt.y - startPt.y;
      const rc = cropState.rect;
      const minN = 0.08;

      if (mode === 'move') {
        rc.x = Math.max(0, Math.min(1 - orig.w, orig.x + dx));
        rc.y = Math.max(0, Math.min(1 - orig.h, orig.y + dy));
      } else {
        let x0 = orig.x, y0 = orig.y, x1 = orig.x + orig.w, y1 = orig.y + orig.h;
        if (mode.includes('w')) x0 = Math.max(0, Math.min(x1 - minN, orig.x + dx));
        if (mode.includes('e')) x1 = Math.min(1, Math.max(x0 + minN, orig.x + orig.w + dx));
        if (mode.includes('n')) y0 = Math.max(0, Math.min(y1 - minN, orig.y + dy));
        if (mode.includes('s')) y1 = Math.min(1, Math.max(y0 + minN, orig.y + orig.h + dy));
        rc.x = x0; rc.y = y0; rc.w = x1 - x0; rc.h = y1 - y0;
        enforceCropAspect(mode);
      }
      renderCropCanvas();
      scheduleCropStats();
    });

    const stopDrag = () => {
      if (cropState && cropState.drag) {
        cropState.drag = null;
        scheduleCropStats();
      }
    };
    canvas.addEventListener('pointerup', stopDrag);
    canvas.addEventListener('pointercancel', stopDrag);
    return cropModal;
  }

  function enforceCropAspect(anchorMode) {
    if (!cropState || !cropState.aspect || !cropState.img) return;
    const sw = cropState.img.naturalWidth || cropState.img.width;
    const sh = cropState.img.naturalHeight || cropState.img.height;
    const imgAspect = sw / Math.max(1, sh);
    const normRatio = cropState.aspect / imgAspect;
    const rc = cropState.rect;
    let nw = rc.w;
    let nh = nw / normRatio;
    if (rc.y + nh > 1) {
      nh = 1 - rc.y;
      nw = nh * normRatio;
    }
    if (rc.x + nw > 1) {
      nw = 1 - rc.x;
      nh = nw / normRatio;
    }
    if (anchorMode && anchorMode.includes('w')) rc.x = Math.max(0, rc.x + (rc.w - nw));
    if (anchorMode && anchorMode.includes('n')) rc.y = Math.max(0, rc.y + (rc.h - nh));
    rc.w = Math.max(0.05, Math.min(1 - rc.x, nw));
    rc.h = Math.max(0.05, Math.min(1 - rc.y, nh));
  }

  function renderCropCanvas() {
    if (!cropState || !cropState.img) return;
    const canvas = $('imgCropCanvas');
    if (!canvas) return;
    const img = cropState.img;
    const sw = img.naturalWidth || img.width;
    const sh = img.naturalHeight || img.height;
    const scale = Math.min(1, 640 / Math.max(1, sw), 380 / Math.max(1, sh));
    canvas.width = Math.max(120, Math.round(sw * scale));
    canvas.height = Math.max(120, Math.round(sh * scale));
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const rc = cropState.rect;
    const rx = rc.x * canvas.width;
    const ry = rc.y * canvas.height;
    const rw = rc.w * canvas.width;
    const rh = rc.h * canvas.height;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.58)';
    ctx.beginPath();
    ctx.rect(0, 0, canvas.width, canvas.height);
    ctx.rect(rx, ry, rw, rh);
    ctx.fill('evenodd');

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.strokeRect(rx, ry, rw, rh);

    [[rx, ry], [rx + rw, ry], [rx, ry + rh], [rx + rw, ry + rh]].forEach(([cx, cy]) => {
      ctx.beginPath();
      ctx.arc(cx, cy, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#0284c7';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    });
  }

  let cropStatsTimer = null;

  function scheduleCropStats() {
    if (!cropState || !cropState.img) return;
    const sw = cropState.img.naturalWidth || cropState.img.width;
    const sh = cropState.img.naturalHeight || cropState.img.height;
    const cw = Math.max(1, Math.round(cropState.rect.w * sw));
    const ch = Math.max(1, Math.round(cropState.rect.h * sh));
    const statsEl = $('imgCropStats');
    if (statsEl) statsEl.textContent = `${cw} × ${ch} px · estimating...`;
    clearTimeout(cropStatsTimer);
    cropStatsTimer = setTimeout(updateCropStats, 120);
  }

  function updateCropStats() {
    if (!cropState || !cropState.img) return;
    const sw = cropState.img.naturalWidth || cropState.img.width;
    const sh = cropState.img.naturalHeight || cropState.img.height;
    const cw = Math.max(1, Math.round(cropState.rect.w * sw));
    const ch = Math.max(1, Math.round(cropState.rect.h * sh));
    const fmt = $('imgCropFormat') ? $('imgCropFormat').value : 'image/jpeg';
    const q = ($('imgCropQuality') ? Number($('imgCropQuality').value) : 85) / 100;
    const out = document.createElement('canvas');
    out.width = cw;
    out.height = ch;
    const octx = out.getContext('2d');
    if (fmt === 'image/jpeg') {
      octx.fillStyle = '#ffffff';
      octx.fillRect(0, 0, cw, ch);
    }
    octx.drawImage(
      cropState.img,
      Math.round(cropState.rect.x * sw),
      Math.round(cropState.rect.y * sh),
      cw,
      ch,
      0,
      0,
      cw,
      ch
    );
    try {
      const dataUrl = fmt === 'image/png' ? out.toDataURL('image/png') : out.toDataURL(fmt, q);
      const kb = Math.max(1, Math.round((dataUrl.length * 0.75) / 1024));
      $('imgCropStats').textContent = `${cw} × ${ch} px · ~${kb} KB (${fmt.split('/')[1].toUpperCase()})`;
    } catch (_) {
      $('imgCropStats').textContent = `${cw} × ${ch} px (cross-origin preview restricted)`;
    } finally {
      out.width = 0;
      out.height = 0;
    }
  }

  function openCropModal() {
    if (!selectedImg || !selectedImg.isConnected) return;
    ensureCropModal();
    const targetImg = selectedImg;
    const targetFloat = selectedFloatItem;
    const origSrc = getOriginalSrcForSelected(targetImg, targetFloat);

    const loader = new Image();
    if (!origSrc.startsWith('data:') && !origSrc.startsWith('blob:')) {
      loader.crossOrigin = 'anonymous';
    }
    loader.onload = () => {
      cropState = {
        targetImg,
        targetFloat,
        img: loader,
        aspect: null,
        rect: { x: 0.05, y: 0.05, w: 0.9, h: 0.9 },
        drag: null
      };
      cropModal.querySelectorAll('[data-crop-ratio]').forEach(b => b.classList.toggle('active', b.dataset.cropRatio === 'free'));
      $('imgCropFormat').value = 'image/jpeg';
      $('imgCropQuality').value = '85';
      $('imgCropQuality').disabled = false;
      $('imgCropQualityVal').textContent = '85%';
      cropModal.classList.add('open');
      renderCropCanvas();
      updateCropStats();
    };
    loader.onerror = () => notify('Could not load image for cropping (cross-origin restriction)');
    loader.src = origSrc;
  }

  function applyCropAndCompress() {
    if (!cropState || !cropState.img || !cropState.targetImg || !cropState.targetImg.isConnected) return;
    const { targetImg, targetFloat, img, rect } = cropState;
    const sw = img.naturalWidth || img.width;
    const sh = img.naturalHeight || img.height;
    const sx = Math.max(0, Math.round(rect.x * sw));
    const sy = Math.max(0, Math.round(rect.y * sh));
    const cw = Math.max(2, Math.min(sw - sx, Math.round(rect.w * sw)));
    const ch = Math.max(2, Math.min(sh - sy, Math.round(rect.h * sh)));

    const fmt = $('imgCropFormat') ? $('imgCropFormat').value : 'image/jpeg';
    const q = Math.max(0.25, Math.min(1, (($('imgCropQuality') ? Number($('imgCropQuality').value) : 85) / 100)));

    const out = document.createElement('canvas');
    out.width = cw;
    out.height = ch;
    const octx = out.getContext('2d');
    if (fmt === 'image/jpeg') {
      octx.fillStyle = '#ffffff';
      octx.fillRect(0, 0, cw, ch);
    }
    octx.drawImage(img, sx, sy, cw, ch, 0, 0, cw, ch);

    try {
      const dataUrl = fmt === 'image/png' ? out.toDataURL('image/png') : out.toDataURL(fmt, q);
      isMutatingInternally = true;
      try {
        targetImg.src = dataUrl;
        if (targetFloat) {
          targetFloat.src = dataUrl;
          const newH = Math.max(24, Math.round(targetFloat.width * (ch / cw)));
          targetFloat.height = newH;
          const wrap = targetImg.closest('.kaakitham-float-img-item');
          if (wrap) wrap.style.height = newH + 'px';
        } else {
          targetImg.style.height = 'auto';
        }
        commitChanges();
      } finally {
        isMutatingInternally = false;
      }
      cropModal.classList.remove('open');
      cropState = null;
      requestAnimationFrame(positionOverlayAndToolbar);
      notify(`Cropped & compressed to ${cw}×${ch}px`);
    } catch (_) {
      notify('Cannot export cropped cross-origin image');
    }
  }

  function triggerReplaceSelectedImage() {
    if (!selectedImg || !selectedImg.isConnected) return;
    ensureUI();
    replaceInput.click();
  }

  function handleReplaceImageFile(file) {
    if (!selectedImg || !selectedImg.isConnected || !file) return;
    const targetImg = selectedImg;
    const targetFloat = selectedFloatItem;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      isMutatingInternally = true;
      try {
        targetImg.src = dataUrl;
        targetImg.alt = file.name;
        if (targetFloat) {
          targetFloat.src = dataUrl;
          targetFloat.alt = file.name;
          origFloatSrcMap.set(targetFloat.id, dataUrl);
        } else {
          origImageSrcMap.set(targetImg, dataUrl);
          if (targetImg.style.height && targetImg.style.height !== 'auto') {
            targetImg.style.height = 'auto';
          }
        }
        commitChanges();
      } finally {
        isMutatingInternally = false;
      }
      requestAnimationFrame(positionOverlayAndToolbar);
      notify(`Replaced image with ${file.name}`);
    };
    reader.onerror = () => notify('Could not read replacement image');
    reader.readAsDataURL(file);
  }

  function deleteSelectedImage() {
    if (!selectedImg || !selectedImg.isConnected) return;
    const list = getPages();
    const p = list[selectedPageIdx];
    isMutatingInternally = true;
    try {
      if (selectedFloatItem && p && Array.isArray(p.images)) {
        origFloatSrcMap.delete(selectedFloatItem.id);
        p.images = p.images.filter(im => im.id !== selectedFloatItem.id);
        const wrap = selectedImg.closest('.kaakitham-float-img-item');
        if (wrap) wrap.remove();
      } else {
        selectedImg.remove();
      }
      deselectImage();
      commitChanges();
    } finally {
      isMutatingInternally = false;
    }
    notify('Image deleted');
  }

  /* =================== FLOATING IMAGES RENDERING =================== */
  function createFloatingImageElement(pageIdx, itemData, interactive) {
    const wrap = document.createElement('div');
    wrap.className = 'kaakitham-float-img-item';
    wrap.dataset.floatImgId = itemData.id;
    wrap.style.left = Math.max(0, Number(itemData.left) || 0) + 'px';
    wrap.style.top = Math.max(0, Number(itemData.top) || 0) + 'px';
    wrap.style.width = Math.max(24, Number(itemData.width) || 240) + 'px';
    wrap.style.height = Math.max(24, Number(itemData.height) || 160) + 'px';

    const img = document.createElement('img');
    img.src = itemData.src;
    img.alt = itemData.alt || 'Image';
    img.style.opacity = String(itemData.opacity ?? 1);
    if (itemData.rot) img.dataset.kaakithamRot = String(itemData.rot);
    if (itemData.flip) img.dataset.kaakithamFlip = '1';
    if (itemData.rot || itemData.flip) applyCssFallbackTransform(img, itemData);
    applyRoundedStyle(img, !!itemData.rounded);
    wrap.appendChild(img);

    if (!interactive) return wrap;

    wrap.addEventListener('mousedown', e => {
      e.preventDefault();
      e.stopPropagation();
      selectImage(img);

      const startX = e.clientX;
      const startY = e.clientY;
      const origLeft = wrap.offsetLeft;
      const origTop = wrap.offsetTop;
      const card = wrap.closest('.doc-page');
      const maxW = card ? card.clientWidth : 794;
      const maxH = card ? card.clientHeight : 1123;
      const curW = wrap.offsetWidth;
      const curH = wrap.offsetHeight;
      const p = getPages()[pageIdx];
      const rot = normalizeRotation(p && p.rotation);
      let moved = false;

      const onMove = ev => {
        const d = mapDelta(ev.clientX - startX, ev.clientY - startY, rot, getZoom());
        const nl = Math.max(0, Math.min(Math.max(0, maxW - curW), Math.round(origLeft + d.x)));
        const nt = Math.max(0, Math.min(Math.max(0, maxH - curH), Math.round(origTop + d.y)));
        if (nl !== itemData.left || nt !== itemData.top) moved = true;
        wrap.style.left = nl + 'px';
        wrap.style.top = nt + 'px';
        itemData.left = nl;
        itemData.top = nt;
        positionOverlayAndToolbar();
      };

      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        if (moved) commitChanges();
      };

      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });

    return wrap;
  }

  function renderFloatingImagesOnEditor() {
    const list = getPages();
    const cards = document.querySelectorAll('#pagesWrapper .doc-page');
    cards.forEach((card, idx) => {
      card.querySelectorAll('.kaakitham-float-img-item').forEach(n => n.remove());
      const p = list[idx];
      if (!p || !Array.isArray(p.images)) return;
      p.images.forEach(item => {
        card.appendChild(createFloatingImageElement(idx, item, true));
      });
    });

    if (selectedImg && !selectedImg.isConnected) {
      deselectImage();
    } else {
      schedulePositionSync();
    }
  }

  /* =================== CLICK, PASTE & AUTO-SELECT OBSERVER =================== */
  document.addEventListener('click', e => {
    const targetImg = e.target && e.target.tagName === 'IMG' ? e.target : null;
    if (targetImg && isSelectableContentImg(targetImg)) {
      selectImage(targetImg);
      if (overlayBox) overlayBox.focus({ preventScroll: true });
      return;
    }
    if (overlayBox && (e.target === overlayBox || overlayBox.contains(e.target))) return;
    if (toolbarEl && (e.target === toolbarEl || toolbarEl.contains(e.target))) return;
    if (selectedImg) deselectImage();
  });

  const stage = $('middleStage');
  if (stage) stage.addEventListener('scroll', schedulePositionSync);
  window.addEventListener('scroll', schedulePositionSync, true);
  window.addEventListener('resize', schedulePositionSync);

  const pagesWrapper = $('pagesWrapper');
  if (pagesWrapper && typeof MutationObserver === 'function') {
    const mo = new MutationObserver(mutations => {
      if (isRenderingPages || isMutatingInternally) return;
      let newestImg = null;
      for (const m of mutations) {
        if (m.type === 'childList') {
          m.addedNodes.forEach(node => {
            if (!node || node.nodeType !== 1) return;
            if (node.tagName === 'IMG' && isSelectableContentImg(node)) {
              newestImg = node;
            } else if (node.querySelectorAll) {
              node.querySelectorAll('img').forEach(im => {
                if (isSelectableContentImg(im)) newestImg = im;
              });
            }
          });
        }
      }
      if (newestImg) {
        const pick = () => {
          if (newestImg.isConnected) {
            if (newestImg.style.maxWidth === '340px' && !newestImg.style.width) {
              const initW = Math.round(newestImg.offsetWidth || Math.min(340, newestImg.naturalWidth || 340));
              newestImg.style.width = initW + 'px';
              newestImg.style.maxWidth = '100%';
            }
            selectImage(newestImg);
            if (typeof syncAllEditablesToState === 'function') syncAllEditablesToState();
            if (typeof scheduleAutosave === 'function') scheduleAutosave();
          }
        };
        if (newestImg.complete) requestAnimationFrame(pick);
        else newestImg.addEventListener('load', () => requestAnimationFrame(pick), { once: true });
      }
      schedulePositionSync();
    });
    mo.observe(pagesWrapper, { childList: true, subtree: true });
  }

  /* =================== WRAPPED CORE GLOBALS =================== */
  if (typeof window.clonePages === 'function') {
    const origClonePages = window.clonePages;
    window.clonePages = function (src) {
      const cloned = origClonePages.call(this, src);
      if (Array.isArray(src) && Array.isArray(cloned)) {
        for (let i = 0; i < cloned.length; i++) {
          if (src[i] && Array.isArray(src[i].images)) {
            cloned[i].images = src[i].images.map(im => Object.assign({}, im));
          }
        }
      }
      return cloned;
    };
  }

  if (typeof window.renderPages === 'function') {
    const origRenderPages = window.renderPages;
    window.renderPages = function () {
      isRenderingPages = true;
      try {
        origRenderPages.apply(this, arguments);
        renderFloatingImagesOnEditor();
      } finally {
        isRenderingPages = false;
      }
    };
  }

  if (typeof window.applyZoomLayout === 'function') {
    const origApplyZoomLayout = window.applyZoomLayout;
    window.applyZoomLayout = function () {
      const res = origApplyZoomLayout.apply(this, arguments);
      schedulePositionSync();
      return res;
    };
  }

  if (typeof window.renderPresentSlide === 'function') {
    const origRenderPresentSlide = window.renderPresentSlide;
    window.renderPresentSlide = function () {
      origRenderPresentSlide.apply(this, arguments);
      const list = getPages();
      const idx = typeof presentIndex !== 'undefined' ? presentIndex : 0;
      const p = list[idx];
      const wrap = $('presentSlideWrap');
      const card = wrap ? wrap.querySelector('.doc-page') : null;
      if (!p || !card || !Array.isArray(p.images)) return;
      card.querySelectorAll('.kaakitham-float-img-item').forEach(n => n.remove());
      p.images.forEach(item => {
        card.appendChild(createFloatingImageElement(idx, item, false));
      });
    };
  }

  if (typeof window.html2canvas === 'function') {
    const origH2C = window.html2canvas;
    window.html2canvas = async function (targetEl) {
      const isPageCapture = !!(targetEl && targetEl.classList && targetEl.classList.contains('doc-page'));
      const had = document.body.classList.contains('kaakitham-capturing');
      if (isPageCapture) document.body.classList.add('kaakitham-capturing');
      try {
        return await origH2C.apply(this, arguments);
      } finally {
        if (isPageCapture && !had) document.body.classList.remove('kaakitham-capturing');
      }
    };
  }

  if (typeof window.exportToPDF === 'function') {
    const origExportToPDF = window.exportToPDF;
    window.exportToPDF = async function () {
      const had = document.body.classList.contains('kaakitham-capturing');
      document.body.classList.add('kaakitham-capturing');
      try {
        return await origExportToPDF.apply(this, arguments);
      } finally {
        if (!had) document.body.classList.remove('kaakitham-capturing');
        schedulePositionSync();
      }
    };
  }

  /* =================== COMMAND PALETTE (Ctrl+K) =================== */
  function adjustFirstOrSelectedImage() {
    if (selectedImg && selectedImg.isConnected) {
      positionOverlayAndToolbar();
      selectedImg.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const cards = document.querySelectorAll('#pagesWrapper .doc-page');
    const idx = typeof activePageIndex === 'number' ? activePageIndex : 0;
    const card = cards[idx] || cards[0];
    const candidate = card
      ? Array.from(card.querySelectorAll('img')).find(isSelectableContentImg)
      : null;
    if (candidate) {
      selectImage(candidate);
      candidate.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else {
      notify('Click an image on the page or insert one first');
    }
  }

  const origPalette = window.buildPaletteCommands;
  window.buildPaletteCommands = function () {
    if (typeof origPalette === 'function') origPalette.apply(this, arguments);
    if (typeof paletteItems === 'undefined' || !Array.isArray(paletteItems)) return;
    const entries = [
      { label: 'Adjust Selected Image', kbd: '', run: adjustFirstOrSelectedImage },
      { label: 'Insert Adjustable Image…', kbd: '', run: () => { if (typeof triggerInsertImage === 'function') triggerInsertImage(); } },
      {
        label: 'Rotate Selected Image 90°',
        kbd: '',
        run: () => {
          if (!selectedImg || !selectedImg.isConnected) return notify('Select an image first');
          rotateSelectedImage(90);
        }
      },
      {
        label: 'Delete Selected Image',
        kbd: '',
        run: () => {
          if (!selectedImg || !selectedImg.isConnected) return notify('Select an image first');
          deleteSelectedImage();
        }
      }
    ];
    entries.forEach(entry => {
      if (!paletteItems.some(item => item && item.label === entry.label)) {
        paletteItems.push(entry);
      }
    });
  };

  if (getPages().length > 0) {
    renderFloatingImagesOnEditor();
  }
})();
