/* Kaakitham Stamps & Redaction: Rubber Stamps (APPROVED, CONFIDENTIAL, DRAFT, PAID, REVIEWED, Custom) & Black-out Redact boxes.
   Load just before the closing body tag:
   <script src="kaakitham-stamps.js"></script> */
(function () {
  const PRESET_STAMPS = [
    { label: 'APPROVED', color: '#059669' },
    { label: 'CONFIDENTIAL', color: '#dc2626' },
    { label: 'DRAFT', color: '#475569' },
    { label: 'PAID', color: '#2563eb' },
    { label: 'REVIEWED', color: '#7c3aed' }
  ];

  const $ = id => document.getElementById(id);

  function needDoc() {
    if (!Array.isArray(pages) || pages.length === 0) {
      if (typeof showToast === 'function') showToast('Create or open a document first');
      return false;
    }
    if (typeof viewMode !== 'undefined' && viewMode !== 'editor' && typeof setViewMode === 'function') {
      setViewMode('editor');
      if (typeof renderPages === 'function') renderPages();
    }
    return true;
  }

  function normalizeRotation(deg) {
    const n = Number(deg) || 0;
    const mod = ((n % 360) + 360) % 360;
    return mod === 90 || mod === 180 || mod === 270 ? mod : 0;
  }

  function mapScreenDelta(dx, dy, rot, curZoom) {
    const z = curZoom || 1;
    const sx = dx / z;
    const sy = dy / z;
    if (rot === 90) return { x: sy, y: -sx };
    if (rot === 180) return { x: -sx, y: -sy };
    if (rot === 270) return { x: -sy, y: sx };
    return { x: sx, y: sy };
  }

  /* =================== STYLES =================== */
  const style = document.createElement('style');
  style.textContent = [
    '.kaakitham-stamp-item{position:absolute;box-sizing:border-box;z-index:22;cursor:move;user-select:none;-webkit-user-select:none;}',
    '.kaakitham-stamp-item:hover,.kaakitham-stamp-item:focus-within,.kaakitham-stamp-item.active-overlay{outline:1.5px dashed var(--brand);outline-offset:2px;}',
    '.kaakitham-stamp-badge{width:100%;height:100%;display:flex;align-items:center;justify-content:center;padding:4px 10px;border:3px solid currentColor;box-shadow:inset 0 0 0 1.5px currentColor;border-radius:6px;background:rgba(255,255,255,0.06);font-family:"Plus Jakarta Sans","Inter",sans-serif;font-weight:800;letter-spacing:0.1em;text-transform:uppercase;text-align:center;line-height:1.1;overflow:hidden;word-break:break-word;pointer-events:none;}',
    '.kaakitham-redact-box{width:100%;height:100%;background:#000000;border-radius:2px;pointer-events:none;}',
    '.kaakitham-whiteout-box{width:100%;height:100%;background:#ffffff;border:1px dashed rgba(148,163,184,0.75);border-radius:2px;pointer-events:none;box-sizing:border-box;}',
    'body.kaakitham-capturing .kaakitham-whiteout-box{border-color:transparent!important;}',
    '.kaakitham-stamp-del{position:absolute;top:-10px;right:-10px;width:20px;height:20px;border-radius:999px;border:1px solid var(--border-strong);background:var(--bg-surface);color:#ef4444;font-weight:800;font-size:13px;line-height:1;display:flex;align-items:center;justify-content:center;cursor:pointer;opacity:0;transition:opacity 0.12s ease;box-shadow:var(--shadow-sm);z-index:2;}',
    '.kaakitham-stamp-resize{position:absolute;right:-6px;bottom:-6px;width:13px;height:13px;border-radius:3px;border:1.5px solid #ffffff;background:var(--brand);cursor:nwse-resize;opacity:0;transition:opacity 0.12s ease;box-shadow:var(--shadow-sm);z-index:2;}',
    '.kaakitham-stamp-item:hover .kaakitham-stamp-del,.kaakitham-stamp-item:focus-within .kaakitham-stamp-del,.kaakitham-stamp-item.active-overlay .kaakitham-stamp-del,.kaakitham-stamp-item:hover .kaakitham-stamp-resize,.kaakitham-stamp-item:focus-within .kaakitham-stamp-resize,.kaakitham-stamp-item.active-overlay .kaakitham-stamp-resize{opacity:1;}',
    '.kaakitham-stamps-menu{position:fixed;min-width:190px;background:var(--bg-surface);border:1px solid var(--border-strong);border-radius:var(--radius-md);box-shadow:var(--shadow-md);padding:5px;display:none;flex-direction:column;gap:2px;z-index:95;}',
    '.kaakitham-stamps-menu.open{display:flex;}',
    '.kaakitham-stamp-swatch{width:10px;height:10px;border-radius:3px;flex-shrink:0;}',
    '.kaakitham-field{display:flex;flex-direction:column;gap:5px;}',
    '.kaakitham-label{font-size:0.78rem;font-weight:600;color:var(--text-secondary);}',
    'body.kaakitham-capturing .kaakitham-export-hide{display:none!important;}',
    'body.kaakitham-capturing .kaakitham-stamp-item{outline:none!important;}',
    '@media print{.kaakitham-export-hide{display:none!important;}.kaakitham-stamp-item{outline:none!important;}.kaakitham-whiteout-box{border-color:transparent!important;}}'
  ].join('');
  document.head.appendChild(style);

  /* =================== RENDERING & INTERACTION =================== */
  function createOverlayElement(pageIdx, itemData, interactive) {
    const isRedact = itemData.kind === 'redact';
    const isWhiteout = itemData.kind === 'whiteout';
    const isBox = isRedact || isWhiteout;
    const el = document.createElement('div');
    el.className = 'kaakitham-stamp-item';
    el.dataset.stampId = itemData.id;
    el.dataset.kind = isWhiteout ? 'whiteout' : (isRedact ? 'redact' : 'stamp');

    const left = Math.max(0, Number(itemData.left) || 0);
    const top = Math.max(0, Number(itemData.top) || 0);
    const width = Math.max(isBox ? 40 : 80, Number(itemData.width) || (isBox ? 220 : 190));
    const height = Math.max(isBox ? 18 : 34, Number(itemData.height) || (isBox ? 34 : 54));

    el.style.left = left + 'px';
    el.style.top = top + 'px';
    el.style.width = width + 'px';
    el.style.height = height + 'px';
    if (interactive) el.tabIndex = 0;

    if (isBox) {
      const box = document.createElement('div');
      box.className = isWhiteout ? 'kaakitham-whiteout-box' : 'kaakitham-redact-box';
      el.appendChild(box);
    } else {
      const badge = document.createElement('div');
      badge.className = 'kaakitham-stamp-badge';
      badge.style.color = itemData.color || '#dc2626';
      const rot = Number.isFinite(Number(itemData.rotate)) ? Number(itemData.rotate) : -12;
      badge.style.transform = `rotate(${rot}deg)`;
      const fontSize = Math.max(11, Math.min(28, Math.round(height * 0.36)));
      badge.style.fontSize = fontSize + 'px';
      badge.textContent = itemData.label || 'STAMP';
      el.appendChild(badge);
    }

    if (!interactive) return el;

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'kaakitham-stamp-del kaakitham-export-hide';
    delBtn.textContent = '×';
    delBtn.title = isWhiteout ? 'Remove whiteout' : (isRedact ? 'Remove redaction' : 'Remove stamp');
    delBtn.setAttribute('aria-label', delBtn.title);
    delBtn.addEventListener('mousedown', e => e.stopPropagation());
    delBtn.addEventListener('click', e => {
      e.stopPropagation();
      const pageObj = pages[pageIdx];
      if (pageObj && Array.isArray(pageObj.stamps)) {
        pageObj.stamps = pageObj.stamps.filter(s => s.id !== itemData.id);
        el.remove();
        pushHistorySnapshot();
        scheduleAutosave();
        if (typeof window.refreshKaakithamAnnotationReview === 'function') window.refreshKaakithamAnnotationReview();
      }
    });

    const resizeHandle = document.createElement('div');
    resizeHandle.className = 'kaakitham-stamp-resize kaakitham-export-hide';
    resizeHandle.title = 'Resize';

    el.appendChild(delBtn);
    el.appendChild(resizeHandle);

    // Dragging
    el.addEventListener('mousedown', e => {
      if (e.target === delBtn || e.target === resizeHandle) return;
      e.preventDefault();
      e.stopPropagation();
      el.focus();
      el.classList.add('active-overlay');

      const startX = e.clientX;
      const startY = e.clientY;
      const origLeft = el.offsetLeft;
      const origTop = el.offsetTop;
      const card = el.closest('.doc-page');
      const maxW = card ? card.clientWidth : 794;
      const maxH = card ? card.clientHeight : 1123;
      const curW = el.offsetWidth;
      const curH = el.offsetHeight;
      const rot = normalizeRotation(pages[pageIdx] && pages[pageIdx].rotation);
      let moved = false;

      const onMove = ev => {
        const d = mapScreenDelta(ev.clientX - startX, ev.clientY - startY, rot, typeof zoom === 'number' ? zoom : 1);
        const nl = Math.max(0, Math.min(Math.max(0, maxW - curW), Math.round(origLeft + d.x)));
        const nt = Math.max(0, Math.min(Math.max(0, maxH - curH), Math.round(origTop + d.y)));
        if (nl !== itemData.left || nt !== itemData.top) moved = true;
        el.style.left = nl + 'px';
        el.style.top = nt + 'px';
        itemData.left = nl;
        itemData.top = nt;
      };

      const onUp = () => {
        el.classList.remove('active-overlay');
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        if (moved) {
          pushHistorySnapshot();
          scheduleAutosave();
        }
      };

      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });

    // Resizing
    resizeHandle.addEventListener('mousedown', e => {
      e.preventDefault();
      e.stopPropagation();
      el.classList.add('active-overlay');

      const startX = e.clientX;
      const startY = e.clientY;
      const origW = el.offsetWidth;
      const origH = el.offsetHeight;
      const minW = isBox ? 40 : 90;
      const minH = isBox ? 18 : 34;
      const rot = normalizeRotation(pages[pageIdx] && pages[pageIdx].rotation);
      const badge = el.querySelector('.kaakitham-stamp-badge');
      let resized = false;

      const onMove = ev => {
        const d = mapScreenDelta(ev.clientX - startX, ev.clientY - startY, rot, typeof zoom === 'number' ? zoom : 1);
        const nw = Math.max(minW, Math.round(origW + d.x));
        const nh = Math.max(minH, Math.round(origH + d.y));
        if (nw !== itemData.width || nh !== itemData.height) resized = true;
        el.style.width = nw + 'px';
        el.style.height = nh + 'px';
        itemData.width = nw;
        itemData.height = nh;
        if (badge) {
          badge.style.fontSize = Math.max(11, Math.min(28, Math.round(nh * 0.36))) + 'px';
        }
      };

      const onUp = () => {
        el.classList.remove('active-overlay');
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        if (resized) {
          pushHistorySnapshot();
          scheduleAutosave();
        }
      };

      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });

    // Keyboard delete when selected
    el.addEventListener('keydown', e => {
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        delBtn.click();
      }
    });

    return el;
  }

  function renderStampsOnEditorPages() {
    if (!Array.isArray(pages)) return;
    const cards = document.querySelectorAll('#pagesWrapper .doc-page');
    cards.forEach((card, idx) => {
      card.querySelectorAll('.kaakitham-stamp-item').forEach(n => n.remove());
      const p = pages[idx];
      if (!p || !Array.isArray(p.stamps)) return;
      p.stamps.forEach(item => {
        card.appendChild(createOverlayElement(idx, item, true));
      });
    });
  }

  /* =================== ADD STAMP / REDACT =================== */
  function makeStampId() {
    return typeof generateId === 'function'
      ? generateId()
      : 'stp_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function addStampToActivePage(label, color) {
    if (!needDoc()) return;
    const p = pages[activePageIndex];
    if (!p) return;
    if (!Array.isArray(p.stamps)) p.stamps = [];
    const offset = (p.stamps.length % 6) * 22;
    const cleanLabel = String(label || 'APPROVED').trim().toUpperCase().slice(0, 32) || 'APPROVED';
    const estWidth = Math.max(150, Math.min(280, cleanLabel.length * 14 + 44));
    const item = {
      id: makeStampId(),
      kind: 'stamp',
      label: cleanLabel,
      color: color || '#059669',
      left: 90 + offset,
      top: 110 + offset,
      width: estWidth,
      height: 54,
      rotate: -12
    };
    p.stamps.push(item);

    const cards = document.querySelectorAll('#pagesWrapper .doc-page');
    if (cards[activePageIndex]) {
      cards[activePageIndex].appendChild(createOverlayElement(activePageIndex, item, true));
    }
    pushHistorySnapshot();
    scheduleAutosave();
    if (typeof window.refreshKaakithamAnnotationReview === 'function') window.refreshKaakithamAnnotationReview();
    if (typeof showToast === 'function') showToast(`Added "${cleanLabel}" stamp`);
  }

  function addCoverageBox(kind) {
    if (!needDoc()) return;
    const p = pages[activePageIndex];
    if (!p) return;
    if (!Array.isArray(p.stamps)) p.stamps = [];
    const isWhiteout = kind === 'whiteout';
    const offset = (p.stamps.length % 6) * 20;
    const item = {
      id: makeStampId(),
      kind: isWhiteout ? 'whiteout' : 'redact',
      label: '',
      color: isWhiteout ? '#ffffff' : '#000000',
      left: 80 + offset,
      top: 130 + offset,
      width: 220,
      height: 34,
      rotate: 0
    };
    p.stamps.push(item);

    const cards = document.querySelectorAll('#pagesWrapper .doc-page');
    if (cards[activePageIndex]) {
      cards[activePageIndex].appendChild(createOverlayElement(activePageIndex, item, true));
    }
    pushHistorySnapshot();
    scheduleAutosave();
    if (typeof window.refreshKaakithamAnnotationReview === 'function') window.refreshKaakithamAnnotationReview();
    if (typeof showToast === 'function') {
      showToast(isWhiteout ? 'Added Whiteout eraser box — drag & resize over text' : 'Added redaction box — drag & resize over text');
    }
  }
  function addRedactToActivePage() { addCoverageBox('redact'); }
  function addWhiteoutToActivePage() { addCoverageBox('whiteout'); }

  /* =================== CUSTOM STAMP MODAL =================== */
  function ensureCustomStampModal() {
    if ($('customStampModal')) return;
    const m = document.createElement('div');
    m.className = 'modal-backdrop';
    m.id = 'customStampModal';
    m.setAttribute('role', 'dialog');
    m.setAttribute('aria-modal', 'true');
    m.setAttribute('aria-label', 'Custom Stamp');
    m.innerHTML =
      '<div class="modal-card">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;">' +
      '<strong>Custom Stamp</strong>' +
      '<button class="tool-btn" id="customStampClose" aria-label="Close">✕</button>' +
      '</div>' +
      '<div class="kaakitham-field">' +
      '<label class="kaakitham-label" for="customStampText">Stamp Text</label>' +
      '<input type="text" class="input-sm" id="customStampText" maxlength="32" placeholder="e.g. FINAL COPY, URGENT" style="width:100%;" />' +
      '</div>' +
      '<div class="kaakitham-field">' +
      '<label class="kaakitham-label" for="customStampColor">Stamp Color</label>' +
      '<div style="display:flex;align-items:center;gap:10px;">' +
      '<input type="color" id="customStampColor" value="#dc2626" style="width:36px;height:30px;border:1px solid var(--border-strong);border-radius:var(--radius-sm);background:var(--bg-subtle);padding:2px;cursor:pointer;" />' +
      '<span class="mono" id="customStampColorHex" style="font-size:0.78rem;color:var(--text-muted);">#dc2626</span>' +
      '</div>' +
      '</div>' +
      '<div style="display:flex;justify-content:flex-end;gap:8px;">' +
      '<button class="btn" id="customStampCancel">Cancel</button>' +
      '<button class="btn btn-primary" id="customStampAdd">Place Stamp</button>' +
      '</div>' +
      '</div>';
    document.body.appendChild(m);

    const close = () => m.classList.remove('open');
    $('customStampClose').onclick = close;
    $('customStampCancel').onclick = close;
    $('customStampColor').addEventListener('input', () => {
      $('customStampColorHex').textContent = $('customStampColor').value;
    });
    m.addEventListener('click', e => { if (e.target === m) close(); });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && m.classList.contains('open')) close();
    });

    const submit = () => {
      const txt = ($('customStampText').value || '').trim();
      if (!txt) {
        if (typeof showToast === 'function') showToast('Enter stamp text');
        $('customStampText').focus();
        return;
      }
      const col = $('customStampColor').value || '#dc2626';
      close();
      addStampToActivePage(txt, col);
    };

    $('customStampAdd').onclick = submit;
    $('customStampText').addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submit();
      }
    });
  }

  function openCustomStampModal() {
    if (!needDoc()) return;
    ensureCustomStampModal();
    $('customStampText').value = '';
    $('customStampColor').value = '#dc2626';
    $('customStampColorHex').textContent = '#dc2626';
    $('customStampModal').classList.add('open');
    $('customStampText').focus();
  }

  /* =================== EDIT RIBBON UI =================== */
  let stampsMenu = null;
  let stampsBtn = null;

  function closeStampsMenu() {
    if (stampsMenu) stampsMenu.classList.remove('open');
  }

  function ensureStampsMenu() {
    if (stampsMenu) return stampsMenu;
    stampsMenu = document.createElement('div');
    stampsMenu.className = 'kaakitham-stamps-menu';
    stampsMenu.id = 'stampsDropdownMenu';
    stampsMenu.setAttribute('role', 'menu');

    PRESET_STAMPS.forEach(s => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'dropdown-item';
      item.setAttribute('role', 'menuitem');
      item.innerHTML =
        `<span style="display:flex;align-items:center;gap:8px;">` +
        `<span class="kaakitham-stamp-swatch" style="background:${s.color};"></span>` +
        `<span style="font-weight:700;letter-spacing:0.04em;color:${s.color};">${s.label}</span>` +
        `</span>` +
        `<span class="dropdown-ext">Stamp</span>`;
      item.addEventListener('mousedown', e => e.preventDefault());
      item.addEventListener('click', () => {
        closeStampsMenu();
        addStampToActivePage(s.label, s.color);
      });
      stampsMenu.appendChild(item);
    });

    const sep = document.createElement('div');
    sep.style.cssText = 'height:1px;background:var(--border);margin:3px 4px;';
    stampsMenu.appendChild(sep);

    const customItem = document.createElement('button');
    customItem.type = 'button';
    customItem.className = 'dropdown-item';
    customItem.setAttribute('role', 'menuitem');
    customItem.innerHTML = '<span>Custom Stamp…</span><span class="dropdown-ext">Text</span>';
    customItem.addEventListener('mousedown', e => e.preventDefault());
    customItem.addEventListener('click', () => {
      closeStampsMenu();
      openCustomStampModal();
    });
    stampsMenu.appendChild(customItem);

    document.body.appendChild(stampsMenu);
    return stampsMenu;
  }

  function toggleStampsMenu(e) {
    if (e) e.stopPropagation();
    const menu = ensureStampsMenu();
    const willOpen = !menu.classList.contains('open');
    if (!willOpen) {
      closeStampsMenu();
      return;
    }
    if (stampsBtn) {
      const rect = stampsBtn.getBoundingClientRect();
      menu.style.top = Math.round(rect.bottom + 4) + 'px';
      menu.style.left = Math.min(window.innerWidth - 205, Math.max(8, Math.round(rect.left))) + 'px';
    }
    menu.classList.add('open');
  }

  document.addEventListener('click', e => {
    if (stampsMenu && stampsMenu.classList.contains('open')) {
      if (!stampsMenu.contains(e.target) && (!stampsBtn || !stampsBtn.contains(e.target))) {
        closeStampsMenu();
      }
    }
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeStampsMenu();
  });
  window.addEventListener('resize', closeStampsMenu);

  const ribbon = $('editRibbon');
  if (ribbon) {
    const sep = document.createElement('div');
    sep.className = 'ribbon-sep';

    stampsBtn = document.createElement('button');
    stampsBtn.type = 'button';
    stampsBtn.className = 'tool-btn';
    stampsBtn.id = 'stampsMenuBtn';
    stampsBtn.title = 'Insert Rubber Stamp';
    stampsBtn.setAttribute('onmousedown', 'event.preventDefault()');
    stampsBtn.innerHTML = 'Stamps ▾';
    stampsBtn.addEventListener('click', toggleStampsMenu);

    const redactBtn = document.createElement('button');
    redactBtn.type = 'button';
    redactBtn.className = 'tool-btn';
    redactBtn.id = 'redactToolBtn';
    redactBtn.title = 'Insert Black-out Redact Box';
    redactBtn.setAttribute('onmousedown', 'event.preventDefault()');
    redactBtn.innerHTML = '<span style="display:inline-block;width:11px;height:9px;background:#000000;border-radius:2px;"></span> Redact';
    redactBtn.addEventListener('click', () => {
      closeStampsMenu();
      addRedactToActivePage();
    });

    const whiteoutBtn = document.createElement('button');
    whiteoutBtn.type = 'button';
    whiteoutBtn.className = 'tool-btn';
    whiteoutBtn.id = 'whiteoutToolBtn';
    whiteoutBtn.title = 'Insert Whiteout Eraser Box (cover PDF text cleanly)';
    whiteoutBtn.setAttribute('onmousedown', 'event.preventDefault()');
    whiteoutBtn.innerHTML = '<span style="display:inline-block;width:11px;height:9px;background:#ffffff;border:1px solid #94a3b8;border-radius:2px;"></span> Whiteout';
    whiteoutBtn.addEventListener('click', () => {
      closeStampsMenu();
      addWhiteoutToActivePage();
    });

    const slideBar = $('slideThemeBar');
    if (slideBar && slideBar.parentElement === ribbon) {
      ribbon.insertBefore(sep, slideBar);
      ribbon.insertBefore(stampsBtn, slideBar);
      ribbon.insertBefore(redactBtn, slideBar);
      ribbon.insertBefore(whiteoutBtn, slideBar);
    } else {
      ribbon.appendChild(sep);
      ribbon.appendChild(stampsBtn);
      ribbon.appendChild(redactBtn);
      ribbon.appendChild(whiteoutBtn);
    }
    ribbon.addEventListener('scroll', closeStampsMenu);
  }

  /* =================== WRAPPED CORE GLOBALS =================== */
  if (typeof window.clonePages === 'function') {
    const origClonePages = window.clonePages;
    window.clonePages = function (src) {
      const cloned = origClonePages.call(this, src);
      if (Array.isArray(src) && Array.isArray(cloned)) {
        for (let i = 0; i < cloned.length; i++) {
          if (src[i] && Array.isArray(src[i].stamps)) {
            cloned[i].stamps = src[i].stamps.map(s => Object.assign({}, s));
          }
        }
      }
      return cloned;
    };
  }

  if (typeof window.renderPages === 'function') {
    const origRenderPages = window.renderPages;
    window.renderPages = function () {
      origRenderPages.apply(this, arguments);
      renderStampsOnEditorPages();
    };
  }

  if (typeof window.renderPresentSlide === 'function') {
    const origRenderPresentSlide = window.renderPresentSlide;
    window.renderPresentSlide = function () {
      origRenderPresentSlide.apply(this, arguments);
      if (!Array.isArray(pages)) return;
      const p = pages[presentIndex];
      const wrap = $('presentSlideWrap');
      const card = wrap ? wrap.querySelector('.doc-page') : null;
      if (!p || !card || !Array.isArray(p.stamps)) return;
      p.stamps.forEach(item => {
        card.appendChild(createOverlayElement(presentIndex, item, false));
      });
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
      }
    };
  }

  /* =================== COMMAND PALETTE (Ctrl+K) =================== */
  const origPalette = window.buildPaletteCommands;
  window.buildPaletteCommands = function () {
    if (typeof origPalette === 'function') origPalette();
    if (typeof paletteItems === 'undefined' || !Array.isArray(paletteItems)) return;
    const additions = PRESET_STAMPS.map(s => ({
      label: `Add Stamp: ${s.label}`,
      kbd: '',
      run: () => addStampToActivePage(s.label, s.color)
    })).concat([
      { label: 'Add Custom Stamp…', kbd: '', run: openCustomStampModal },
      { label: 'Add Redact Box (Black-out)', kbd: '', run: addRedactToActivePage },
      { label: 'Add Whiteout Eraser Box', kbd: '', run: addWhiteoutToActivePage }
    ]);
    additions.forEach(cmd => {
      if (!paletteItems.some(item => item && item.label === cmd.label)) {
        paletteItems.push(cmd);
      }
    });
  };

  /* =================== VECTOR / CANVAS PDF EXPORT HELPERS =================== */
  function parseHexRgb01(hex, fallback) {
    const m = String(hex || '').trim().match(/^#?([0-9a-f]{6})$/i);
    if (!m) return fallback || { r: 0.1, g: 0.1, b: 0.1 };
    const n = parseInt(m[1], 16);
    return {
      r: ((n >> 16) & 255) / 255,
      g: ((n >> 8) & 255) / 255,
      b: (n & 255) / 255
    };
  }

  function hasRedactions(pageObj) {
    return !!(pageObj && Array.isArray(pageObj.stamps) &&
      pageObj.stamps.some(s => s && (s.kind === 'redact' || s.kind === 'whiteout')));
  }

  function drawStampsOnPdfLibPage(pdfLibPage, pageObj, dims, boldFont, pdfLib) {
    if (!pdfLibPage || !pageObj || !Array.isArray(pageObj.stamps) || !pdfLib) return;
    const { rgb, degrees } = pdfLib;
    const size = typeof pdfLibPage.getSize === 'function' ? pdfLibPage.getSize() : { width: 595.28, height: 841.89 };
    const baseW = (dims && dims.width) || 794;
    const baseH = (dims && dims.height) || 1123;
    const sx = size.width / Math.max(1, baseW);
    const sy = size.height / Math.max(1, baseH);

    pageObj.stamps.forEach(item => {
      if (!item) return;
      const isRedact = item.kind === 'redact';
      const isWhiteout = item.kind === 'whiteout';
      const isBox = isRedact || isWhiteout;
      const left = Math.max(0, Number(item.left) || 0) * sx;
      const top = Math.max(0, Number(item.top) || 0) * sy;
      const width = Math.max(isBox ? 40 : 80, Number(item.width) || (isBox ? 220 : 190)) * sx;
      const height = Math.max(isBox ? 18 : 34, Number(item.height) || (isBox ? 34 : 54)) * sy;
      const y = size.height - top - height;

      if (isBox) {
        pdfLibPage.drawRectangle({
          x: left,
          y,
          width,
          height,
          color: isWhiteout ? rgb(1, 1, 1) : rgb(0, 0, 0),
          borderWidth: 0
        });
        return;
      }

      const c = parseHexRgb01(item.color || '#dc2626', { r: 0.86, g: 0.15, b: 0.15 });
      const col = rgb(c.r, c.g, c.b);
      const rotDeg = Number.isFinite(Number(item.rotate)) ? Number(item.rotate) : -12;
      const pdfAngle = degrees(-rotDeg);
      const cx = left + width / 2;
      const cy = y + height / 2;
      const rad = (-rotDeg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const rotPt = (lx, ly) => ({
        x: cx + lx * cos - ly * sin,
        y: cy + lx * sin + ly * cos
      });

      const bl = rotPt(-width / 2, -height / 2);
      pdfLibPage.drawRectangle({
        x: bl.x,
        y: bl.y,
        width,
        height,
        rotate: pdfAngle,
        borderColor: col,
        borderWidth: Math.max(1.5, 2.2 * Math.min(sx, sy)),
        color: rgb(1, 1, 1),
        opacity: 0.06,
        borderOpacity: 0.95
      });

      const label = String(item.label || 'STAMP').trim().toUpperCase();
      if (boldFont && label) {
        const fontSize = Math.max(8, Math.min(22, Math.round(height * 0.36)));
        const textW = boldFont.widthOfTextAtSize(label, fontSize);
        const pt = rotPt(-Math.min(textW, width - 8) / 2, -fontSize * 0.34);
        pdfLibPage.drawText(label, {
          x: pt.x,
          y: pt.y,
          size: fontSize,
          font: boldFont,
          color: col,
          rotate: pdfAngle,
          maxWidth: Math.max(20, width - 8)
        });
      }
    });
  }

  window.getKaakithamPageStamps = p => (p && Array.isArray(p.stamps) ? p.stamps : []);
  window.hasKaakithamRedactions = hasRedactions;
  window.drawKaakithamStampsOnPdfLibPage = drawStampsOnPdfLibPage;

  if (Array.isArray(pages) && pages.length > 0) {
    renderStampsOnEditorPages();
  }
})();
