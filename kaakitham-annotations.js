/* Kaakitham Annotations & Reader Mode:
   Sticky Notes/Comments, SVG Shapes (Rectangle, Circle, Arrow, Line),
   Insert/Edit Hyperlink (Ctrl+Shift+K), 1-Click Annotations Visibility Toggle,
   and Distraction-Free Reader Mode (Single Page / Two-Page Spread).
   Load AFTER kaakitham-forms.js, before kaakitham-batch.js:
   <script src="kaakitham-annotations.js"></script> */
(function () {
  'use strict';

  const SHAPE_COLORS = [
    { label: 'Indigo', value: '#4f46e5' },
    { label: 'Red', value: '#dc2626' },
    { label: 'Emerald', value: '#059669' },
    { label: 'Amber', value: '#d97706' },
    { label: 'Slate', value: '#0f172a' }
  ];

  let shapeStrokeColor = '#4f46e5';
  let shapeFillEnabled = true;
  let activeShapeId = null;

  let annotateMenu = null;
  let annotateBtn = null;
  let toggleAnnotBtn = null;
  let linkBtn = null;

  let linkTargetAnchor = null;
  let readerOpen = false;
  let readerLayout = 'single'; // 'single' | 'spread'
  let readerZoom = 0.85;
  let readerTheme = null; // null -> follow document theme, or 'light' | 'dark'

  const $ = id => document.getElementById(id);

  function notify(msg) {
    if (typeof showToast === 'function') showToast(msg);
  }

  function safeEscape(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function makeAnnotId(prefix) {
    if (typeof generateId === 'function') return generateId();
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function getPagesList() {
    if (typeof pages !== 'undefined' && Array.isArray(pages)) return pages;
    if (Array.isArray(window.pages)) return window.pages;
    return [];
  }

  function getActiveIdx() {
    const list = getPagesList();
    if (!list.length) return 0;
    const raw = typeof activePageIndex !== 'undefined' ? activePageIndex : (window.activePageIndex || 0);
    return Math.min(Math.max(0, Number(raw) || 0), list.length - 1);
  }

  function needDoc() {
    const list = getPagesList();
    if (!list.length) {
      notify('Create or open a document first');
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

  function hexToSoftRgba(hex, alpha) {
    const m = String(hex || '').trim().match(/^#?([0-9a-f]{6})$/i);
    if (!m) return `rgba(79, 70, 229, ${alpha})`;
    const num = parseInt(m[1], 16);
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function commitHistoryAndSave() {
    if (typeof pushHistorySnapshot === 'function') pushHistorySnapshot();
    if (typeof scheduleAutosave === 'function') scheduleAutosave();
  }

  /* =================== STYLES =================== */
  const style = document.createElement('style');
  style.textContent = [
    /* Annotate Dropdown Menu */
    '.kaakitham-annot-menu{position:fixed;min-width:230px;background:var(--bg-surface);border:1px solid var(--border-strong);border-radius:var(--radius-md);box-shadow:var(--shadow-md);padding:6px;display:none;flex-direction:column;gap:2px;z-index:96;}',
    '.kaakitham-annot-menu.open{display:flex;}',
    '.kaakitham-annot-menu-sec{padding:5px 8px;display:flex;flex-direction:column;gap:6px;}',
    '.kaakitham-annot-menu-label{font-size:0.68rem;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:var(--text-muted);}',
    '.kaakitham-color-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}',
    '.kaakitham-color-dot{width:18px;height:18px;border-radius:999px;border:2px solid transparent;cursor:pointer;padding:0;transition:transform 0.12s;}',
    '.kaakitham-color-dot:hover{transform:scale(1.12);}',
    '.kaakitham-color-dot.active{border-color:var(--text-main);box-shadow:0 0 0 2px var(--bg-surface) inset;}',
    '.kaakitham-comment-badge{display:inline-flex;align-items:center;justify-content:center;min-width:16px;height:16px;padding:0 4px;border-radius:999px;font-family:"JetBrains Mono",monospace;font-size:0.65rem;font-weight:700;background:var(--bg-subtle);color:var(--text-muted);border:1px solid var(--border);margin-left:2px;}',
    '.kaakitham-comment-badge.has-items{background:var(--brand-soft);color:var(--brand);border-color:rgba(79,70,229,0.3);}',

    /* Sticky Notes */
    '.kaakitham-note-item{position:absolute;z-index:24;user-select:none;-webkit-user-select:none;}',
    '.kaakitham-note-pin{width:28px;height:28px;border-radius:8px 8px 8px 2px;background:#f59e0b;color:#ffffff;border:2px solid #ffffff;box-shadow:0 4px 12px rgba(15,23,42,0.28);display:flex;align-items:center;justify-content:center;font-family:"JetBrains Mono",monospace;font-size:0.7rem;font-weight:800;cursor:move;transition:transform 0.14s ease;}',
    '.kaakitham-note-pin:hover{transform:scale(1.08);}',
    '.kaakitham-note-popover{position:absolute;left:34px;top:-4px;width:236px;background:var(--bg-surface);color:var(--text-main);border:1px solid var(--border-strong);border-radius:var(--radius-md);box-shadow:var(--shadow-md);padding:9px;display:none;flex-direction:column;gap:7px;z-index:30;cursor:default;}',
    '.kaakitham-note-item.is-open .kaakitham-note-popover{display:flex;}',
    '.kaakitham-note-pop-head{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:0.74rem;font-weight:700;color:var(--text-secondary);border-bottom:1px solid var(--border);padding-bottom:5px;}',
    '.kaakitham-note-textarea{width:100%;min-height:76px;resize:vertical;border:1px solid var(--border-strong);border-radius:var(--radius-sm);background:var(--bg-subtle);color:var(--text-main);font-family:inherit;font-size:0.77rem;line-height:1.45;padding:6px 8px;outline:none;user-select:text;}',
    '.kaakitham-note-textarea:focus{border-color:var(--brand);}',
    '.kaakitham-note-pop-actions{display:flex;justify-content:space-between;align-items:center;gap:6px;}',

    /* SVG Shapes */
    '.kaakitham-shape-item{position:absolute;box-sizing:border-box;z-index:21;cursor:move;user-select:none;-webkit-user-select:none;}',
    '.kaakitham-shape-item:hover,.kaakitham-shape-item:focus-within,.kaakitham-shape-item.active-overlay{outline:1.5px dashed var(--brand);outline-offset:2px;}',
    '.kaakitham-shape-svg{display:block;width:100%;height:100%;overflow:visible;pointer-events:none;}',
    '.kaakitham-shape-ctrl{position:absolute;top:-10px;right:-10px;display:flex;gap:4px;opacity:0;transition:opacity 0.12s ease;z-index:2;}',
    '.kaakitham-shape-btn{width:20px;height:20px;border-radius:999px;border:1px solid var(--border-strong);background:var(--bg-surface);color:var(--text-main);font-weight:700;font-size:12px;line-height:1;display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:var(--shadow-sm);}',
    '.kaakitham-shape-btn.del{color:#ef4444;}',
    '.kaakitham-shape-resize{position:absolute;right:-6px;bottom:-6px;width:13px;height:13px;border-radius:3px;border:1.5px solid #ffffff;background:var(--brand);cursor:nwse-resize;opacity:0;transition:opacity 0.12s ease;box-shadow:var(--shadow-sm);z-index:2;}',
    '.kaakitham-shape-item:hover .kaakitham-shape-ctrl,.kaakitham-shape-item:focus-within .kaakitham-shape-ctrl,.kaakitham-shape-item.active-overlay .kaakitham-shape-ctrl,.kaakitham-shape-item:hover .kaakitham-shape-resize,.kaakitham-shape-item:focus-within .kaakitham-shape-resize,.kaakitham-shape-item.active-overlay .kaakitham-shape-resize{opacity:1;}',

    /* 1-Click Toggle Annotations Visibility (never hide redactions/whiteout) */
    'body.kaakitham-hide-annotations .draw-canvas,body.kaakitham-hide-annotations .kaakitham-note-item,body.kaakitham-hide-annotations .kaakitham-shape-item,body.kaakitham-hide-annotations .kaakitham-stamp-item:not([data-kind="redact"]):not([data-kind="whiteout"]){display:none!important;}',

    /* Capture / Print Cleanliness */
    'body.kaakitham-capturing .kaakitham-export-hide,body.kaakitham-capturing .kaakitham-note-popover{display:none!important;}',
    'body.kaakitham-capturing .kaakitham-shape-item{outline:none!important;}',
    '@media print{.kaakitham-export-hide,.kaakitham-note-popover{display:none!important;}.kaakitham-shape-item{outline:none!important;}}',

    /* Link Modal */
    '.kaakitham-annot-field{display:flex;flex-direction:column;gap:5px;}',
    '.kaakitham-annot-label{font-size:0.76rem;font-weight:600;color:var(--text-secondary);}',
    '.page-editable a{color:var(--brand);text-decoration:underline;cursor:pointer;}',

    /* Reader Mode Overlay */
    '.kaakitham-reader-overlay{position:fixed;inset:0;z-index:145;display:none;flex-direction:column;background:var(--bg-app);color:var(--text-main);}',
    '.kaakitham-reader-overlay.open{display:flex;}',
    '.kaakitham-reader-overlay[data-reader-theme="dark"]{background:#090d16;color:#f1f5f9;}',
    '.kaakitham-reader-overlay[data-reader-theme="light"]{background:#e9eef6;color:#0f172a;}',
    '.kaakitham-reader-bar{height:52px;padding:0 16px;display:flex;align-items:center;justify-content:space-between;gap:12px;background:var(--bg-surface);border-bottom:1px solid var(--border);box-shadow:var(--shadow-sm);flex-shrink:0;}',
    '.kaakitham-reader-overlay[data-reader-theme="dark"] .kaakitham-reader-bar{background:#111827;border-color:rgba(148,163,184,0.16);color:#f1f5f9;}',
    '.kaakitham-reader-overlay[data-reader-theme="light"] .kaakitham-reader-bar{background:#ffffff;border-color:rgba(15,23,42,0.1);color:#0f172a;}',
    '.kaakitham-reader-group{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}',
    '.kaakitham-reader-stage{flex:1;overflow:auto;padding:24px;display:flex;flex-direction:column;align-items:center;gap:24px;}',
    '.kaakitham-reader-grid{display:flex;flex-direction:column;align-items:center;gap:24px;margin:0 auto;}',
    '.kaakitham-reader-row{display:flex;align-items:flex-start;justify-content:center;gap:22px;}',
    '.kaakitham-reader-slot{position:relative;flex-shrink:0;overflow:visible;}',
    '.kaakitham-reader-slot .doc-page{transform-origin:top left;pointer-events:auto;box-shadow:0 16px 42px rgba(0,0,0,0.22);}',
    '.kaakitham-reader-slot .doc-page.active-page{box-shadow:0 16px 42px rgba(0,0,0,0.22);}',
    '.kaakitham-reader-slot .kaakitham-export-hide,.kaakitham-reader-slot .floating-box-handle,.kaakitham-reader-slot .floating-box-del{display:none!important;}',
    '.kaakitham-reader-pill{font-size:0.75rem;font-weight:600;padding:4px 10px;border-radius:999px;background:var(--bg-subtle);border:1px solid var(--border);color:var(--text-secondary);}',

    /* Annotation Review Drawer */
    '.kaakitham-review-drawer{position:fixed;top:56px;right:12px;bottom:12px;width:min(340px,92vw);z-index:135;background:var(--bg-surface);color:var(--text-main);border:1px solid var(--border-strong);border-radius:var(--radius-lg);box-shadow:0 20px 60px rgba(0,0,0,0.28);display:none;flex-direction:column;overflow:hidden;}',
    '.kaakitham-review-drawer.open{display:flex;}',
    '.kaakitham-review-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border-bottom:1px solid var(--border);background:var(--bg-subtle);}',
    '.kaakitham-review-filters{display:flex;flex-wrap:wrap;gap:6px;padding:8px 10px;border-bottom:1px solid var(--border);background:var(--bg-surface);}',
    '.kaakitham-review-list{flex:1;overflow:auto;padding:8px 10px;display:flex;flex-direction:column;gap:7px;}',
    '.kaakitham-review-item{border:1px solid var(--border);border-radius:var(--radius-md);padding:8px 9px;background:var(--bg-subtle);display:flex;flex-direction:column;gap:5px;cursor:pointer;transition:border-color 0.12s;}',
    '.kaakitham-review-item:hover{border-color:var(--brand);}',
    '.kaakitham-review-item.is-resolved{opacity:0.65;}',
    '.kaakitham-review-item-top{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:0.72rem;}',
    '.kaakitham-review-tag{display:inline-flex;align-items:center;padding:1px 6px;border-radius:999px;font-weight:700;font-size:0.66rem;background:var(--brand-soft);color:var(--brand);}',
    '.kaakitham-review-tag.redact{background:rgba(15,23,42,0.14);color:var(--text-main);}',
    '.kaakitham-review-tag.stamp{background:rgba(5,150,105,0.14);color:#059669;}',
    '.kaakitham-review-tag.note{background:rgba(245,158,11,0.16);color:#b45309;}',
    '.kaakitham-review-body{font-size:0.76rem;color:var(--text-main);line-height:1.35;word-break:break-word;}',
    '.kaakitham-review-foot{display:flex;align-items:center;justify-content:flex-end;gap:6px;padding:8px 10px;border-top:1px solid var(--border);background:var(--bg-subtle);}'
  ].join('');
  document.head.appendChild(style);

  /* =================== COMMENTS COUNTER =================== */
  function getStickyNotes(p, create) {
    if (!p) return [];
    if (Array.isArray(p.stickyNotes)) return p.stickyNotes;
    if (Array.isArray(p.notes)) return p.notes;
    if (!create) return [];
    // Preserve PPT slide speaker notes strings by storing sticky notes on p.stickyNotes
    if (p.isSlide || typeof p.notes === 'string') {
      p.stickyNotes = [];
      return p.stickyNotes;
    }
    p.notes = [];
    return p.notes;
  }

  function setStickyNotes(p, nextArr) {
    if (!p) return;
    if (Array.isArray(p.stickyNotes) || p.isSlide || typeof p.notes === 'string') {
      p.stickyNotes = nextArr;
    } else {
      p.notes = nextArr;
    }
  }

  function getTotalCommentCount() {
    return getPagesList().reduce((sum, p) => sum + getStickyNotes(p, false).length, 0);
  }

  function updateCommentsBadge() {
    const badge = $('annotCommentCount');
    if (!badge) return;
    const total = getTotalCommentCount();
    badge.textContent = String(total);
    badge.classList.toggle('has-items', total > 0);
    badge.title = `${total} comment${total === 1 ? '' : 's'} in document`;
  }

  /* =================== STICKY NOTES =================== */
  function createNoteElement(pageIdx, noteData, interactive) {
    const wrap = document.createElement('div');
    wrap.className = 'kaakitham-annot-item kaakitham-note-item' + (interactive && noteData.open ? ' is-open' : '');
    wrap.dataset.noteId = noteData.id;
    wrap.style.left = Math.max(0, Number(noteData.left) || 0) + 'px';
    wrap.style.top = Math.max(0, Number(noteData.top) || 0) + 'px';

    const pin = document.createElement('div');
    pin.className = 'kaakitham-note-pin';
    pin.style.background = noteData.color || '#f59e0b';
    const notesArr = getStickyNotes(getPagesList()[pageIdx], false);
    const num = Math.max(1, notesArr.findIndex(n => n.id === noteData.id) + 1);
    pin.textContent = String(num);
    pin.title = noteData.text ? noteData.text.slice(0, 80) : `Comment #${num} (click to open, drag to move)`;
    wrap.appendChild(pin);

    if (!interactive) return wrap;

    const pop = document.createElement('div');
    pop.className = 'kaakitham-note-popover kaakitham-export-hide';
    pop.addEventListener('mousedown', e => e.stopPropagation());
    pop.addEventListener('click', e => e.stopPropagation());

    const head = document.createElement('div');
    head.className = 'kaakitham-note-pop-head';
    head.innerHTML = `<span style="display:flex;align-items:center;gap:6px;"><span style="width:9px;height:9px;border-radius:999px;background:${safeEscape(noteData.color || '#f59e0b')};display:inline-block;"></span>Comment #${num}</span>`;

    const closePopBtn = document.createElement('button');
    closePopBtn.type = 'button';
    closePopBtn.className = 'tool-btn';
    closePopBtn.style.cssText = 'height:22px;padding:0 6px;font-size:0.72rem;';
    closePopBtn.textContent = '✕';
    closePopBtn.title = 'Collapse note';
    closePopBtn.addEventListener('click', () => {
      noteData.open = false;
      wrap.classList.remove('is-open');
    });
    head.appendChild(closePopBtn);

    const ta = document.createElement('textarea');
    ta.className = 'kaakitham-note-textarea';
    ta.placeholder = 'Write a comment or review note…';
    ta.value = noteData.text || '';
    let noteInputTimer = null;
    ta.addEventListener('input', () => {
      noteData.text = ta.value;
      pin.title = ta.value ? ta.value.slice(0, 80) : `Comment #${num}`;
      clearTimeout(noteInputTimer);
      noteInputTimer = setTimeout(() => {
        commitHistoryAndSave();
      }, 350);
    });
    ta.addEventListener('blur', () => {
      clearTimeout(noteInputTimer);
      commitHistoryAndSave();
    });

    const actions = document.createElement('div');
    actions.className = 'kaakitham-note-pop-actions';

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn-sm';
    delBtn.style.color = 'var(--danger)';
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', () => {
      clearTimeout(noteInputTimer);
      const p = getPagesList()[pageIdx];
      const existing = getStickyNotes(p, false);
      if (p && existing.length) {
        setStickyNotes(p, existing.filter(n => n.id !== noteData.id));
        renderAnnotationsOnEditorPages();
        commitHistoryAndSave();
        notify('Comment deleted');
      }
    });

    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'btn btn-sm btn-primary';
    doneBtn.textContent = 'Done';
    doneBtn.addEventListener('click', () => {
      clearTimeout(noteInputTimer);
      noteData.open = false;
      wrap.classList.remove('is-open');
      commitHistoryAndSave();
    });

    actions.appendChild(delBtn);
    actions.appendChild(doneBtn);

    pop.appendChild(head);
    pop.appendChild(ta);
    pop.appendChild(actions);
    wrap.appendChild(pop);

    // Drag or toggle pin
    pin.addEventListener('mousedown', e => {
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      const startY = e.clientY;
      const origLeft = wrap.offsetLeft;
      const origTop = wrap.offsetTop;
      const card = wrap.closest('.doc-page');
      const maxW = card ? card.clientWidth : 794;
      const maxH = card ? card.clientHeight : 1123;
      const rot = normalizeRotation(pages[pageIdx] && pages[pageIdx].rotation);
      let moved = false;

      const onMove = ev => {
        if (Math.abs(ev.clientX - startX) > 3 || Math.abs(ev.clientY - startY) > 3) {
          moved = true;
        }
        if (!moved) return;
        const d = mapScreenDelta(ev.clientX - startX, ev.clientY - startY, rot, typeof zoom === 'number' ? zoom : 1);
        const nl = Math.max(4, Math.min(Math.max(4, maxW - 34), Math.round(origLeft + d.x)));
        const nt = Math.max(4, Math.min(Math.max(4, maxH - 34), Math.round(origTop + d.y)));
        wrap.style.left = nl + 'px';
        wrap.style.top = nt + 'px';
        noteData.left = nl;
        noteData.top = nt;
      };

      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        if (moved) {
          commitHistoryAndSave();
        } else {
          noteData.open = !noteData.open;
          wrap.classList.toggle('is-open', !!noteData.open);
          if (noteData.open) {
            setTimeout(() => ta.focus(), 10);
          }
        }
      };

      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });

    return wrap;
  }

  function addStickyNoteToActivePage() {
    if (!needDoc()) return;
    const idx = getActiveIdx();
    const p = getPagesList()[idx];
    if (!p) return;
    const stickyList = getStickyNotes(p, true);
    const offset = (stickyList.length % 6) * 24;
    const note = {
      id: makeAnnotId('note'),
      left: 72 + offset,
      top: 90 + offset,
      text: '',
      color: '#f59e0b',
      open: true
    };
    stickyList.push(note);
    renderAnnotationsOnEditorPages();
    commitHistoryAndSave();
    const ta = document.querySelector(`.kaakitham-note-item[data-note-id="${note.id}"] .kaakitham-note-textarea`);
    if (ta) ta.focus();
    notify('Added sticky note — drag pin or type comment');
  }

  /* =================== SVG SHAPES =================== */
  function buildShapeSvgMarkup(shapeData, width, height) {
    const w = Math.max(24, width);
    const h = Math.max(18, height);
    const sw = Math.max(2, Number(shapeData.strokeWidth) || 3);
    const pad = Math.max(4, sw + 2);
    const stroke = safeEscape(shapeData.stroke || '#4f46e5');
    const fill = safeEscape(shapeData.fill || 'transparent');
    const kind = shapeData.kind || 'rect';

    let inner = '';
    if (kind === 'circle') {
      const rx = Math.max(4, (w - pad * 2) / 2);
      const ry = Math.max(4, (h - pad * 2) / 2);
      inner = `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${rx}" ry="${ry}" stroke="${stroke}" stroke-width="${sw}" fill="${fill}" />`;
    } else if (kind === 'line') {
      inner = `<line x1="${pad}" y1="${h / 2}" x2="${Math.max(pad + 6, w - pad)}" y2="${h / 2}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" />`;
    } else if (kind === 'arrow') {
      const headLen = Math.min(18, Math.max(10, sw * 3.5));
      const headHalf = Math.min(10, Math.max(5, sw * 2));
      const tipX = Math.max(pad + headLen + 4, w - pad);
      const midY = h / 2;
      const shaftEndX = tipX - headLen + 2;
      inner =
        `<line x1="${pad}" y1="${midY}" x2="${shaftEndX}" y2="${midY}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" />` +
        `<polygon points="${tipX},${midY} ${tipX - headLen},${midY - headHalf} ${tipX - headLen},${midY + headHalf}" fill="${stroke}" />`;
    } else {
      const rw = Math.max(6, w - pad * 2);
      const rh = Math.max(6, h - pad * 2);
      inner = `<rect x="${pad}" y="${pad}" width="${rw}" height="${rh}" rx="4" stroke="${stroke}" stroke-width="${sw}" fill="${fill}" />`;
    }

    return `<svg class="kaakitham-shape-svg" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;
  }

  function createShapeElement(pageIdx, shapeData, interactive) {
    const kind = shapeData.kind || 'rect';
    const isLinear = kind === 'line' || kind === 'arrow';
    const el = document.createElement('div');
    el.className = 'kaakitham-annot-item kaakitham-shape-item';
    el.dataset.shapeId = shapeData.id;

    const left = Math.max(0, Number(shapeData.left) || 0);
    const top = Math.max(0, Number(shapeData.top) || 0);
    const width = Math.max(28, Number(shapeData.width) || (isLinear ? 180 : 160));
    const height = Math.max(isLinear ? 22 : 28, Number(shapeData.height) || (isLinear ? 28 : 100));

    el.style.left = left + 'px';
    el.style.top = top + 'px';
    el.style.width = width + 'px';
    el.style.height = height + 'px';
    if (interactive) el.tabIndex = 0;

    const svgHolder = document.createElement('div');
    svgHolder.style.cssText = 'width:100%;height:100%;pointer-events:none;';
    const rotDeg = Number(shapeData.rotate) || 0;
    if (rotDeg) {
      svgHolder.style.transform = `rotate(${rotDeg}deg)`;
      svgHolder.style.transformOrigin = 'center center';
    }
    svgHolder.innerHTML = buildShapeSvgMarkup(shapeData, width, height);
    el.appendChild(svgHolder);

    if (!interactive) return el;

    const ctrl = document.createElement('div');
    ctrl.className = 'kaakitham-shape-ctrl kaakitham-export-hide';

    const rotBtn = document.createElement('button');
    rotBtn.type = 'button';
    rotBtn.className = 'kaakitham-shape-btn';
    rotBtn.textContent = '↻';
    rotBtn.title = 'Rotate shape 45°';
    rotBtn.addEventListener('mousedown', e => e.stopPropagation());
    rotBtn.addEventListener('click', e => {
      e.stopPropagation();
      shapeData.rotate = ((Number(shapeData.rotate) || 0) + 45) % 360;
      svgHolder.style.transform = shapeData.rotate ? `rotate(${shapeData.rotate}deg)` : '';
      svgHolder.style.transformOrigin = 'center center';
      commitHistoryAndSave();
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'kaakitham-shape-btn del';
    delBtn.textContent = '×';
    delBtn.title = 'Delete shape';
    delBtn.setAttribute('aria-label', 'Delete shape');
    delBtn.addEventListener('mousedown', e => e.stopPropagation());
    delBtn.addEventListener('click', e => {
      e.stopPropagation();
      const p = pages[pageIdx];
      if (p && Array.isArray(p.shapes)) {
        p.shapes = p.shapes.filter(s => s.id !== shapeData.id);
        if (activeShapeId === shapeData.id) activeShapeId = null;
        el.remove();
        commitHistoryAndSave();
      }
    });

    ctrl.appendChild(rotBtn);
    ctrl.appendChild(delBtn);

    const resizeHandle = document.createElement('div');
    resizeHandle.className = 'kaakitham-shape-resize kaakitham-export-hide';
    resizeHandle.title = 'Resize shape';

    el.appendChild(ctrl);
    el.appendChild(resizeHandle);

    el.addEventListener('mousedown', e => {
      if (e.target === delBtn || e.target === rotBtn || e.target === resizeHandle) return;
      e.preventDefault();
      e.stopPropagation();
      activeShapeId = shapeData.id;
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
        if (nl !== shapeData.left || nt !== shapeData.top) moved = true;
        el.style.left = nl + 'px';
        el.style.top = nt + 'px';
        shapeData.left = nl;
        shapeData.top = nt;
      };

      const onUp = () => {
        el.classList.remove('active-overlay');
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        if (moved) commitHistoryAndSave();
      };

      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });

    resizeHandle.addEventListener('mousedown', e => {
      e.preventDefault();
      e.stopPropagation();
      activeShapeId = shapeData.id;
      el.classList.add('active-overlay');

      const startX = e.clientX;
      const startY = e.clientY;
      const origW = el.offsetWidth;
      const origH = el.offsetHeight;
      const minW = 36;
      const minH = isLinear ? 22 : 28;
      const rot = normalizeRotation(pages[pageIdx] && pages[pageIdx].rotation);
      let resized = false;

      const onMove = ev => {
        const d = mapScreenDelta(ev.clientX - startX, ev.clientY - startY, rot, typeof zoom === 'number' ? zoom : 1);
        const nw = Math.max(minW, Math.round(origW + d.x));
        const nh = Math.max(minH, Math.round(origH + d.y));
        if (nw !== shapeData.width || nh !== shapeData.height) resized = true;
        el.style.width = nw + 'px';
        el.style.height = nh + 'px';
        shapeData.width = nw;
        shapeData.height = nh;
        svgHolder.innerHTML = buildShapeSvgMarkup(shapeData, nw, nh);
      };

      const onUp = () => {
        el.classList.remove('active-overlay');
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        if (resized) commitHistoryAndSave();
      };

      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });

    el.addEventListener('keydown', e => {
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        delBtn.click();
      }
    });

    return el;
  }

  function addShapeToActivePage(kind) {
    if (!needDoc()) return;
    const idx = getActiveIdx();
    const p = getPagesList()[idx];
    if (!p) return;
    if (!Array.isArray(p.shapes)) p.shapes = [];
    const offset = (p.shapes.length % 6) * 22;
    const isLinear = kind === 'line' || kind === 'arrow';
    const fill = (!isLinear && shapeFillEnabled) ? hexToSoftRgba(shapeStrokeColor, 0.14) : 'transparent';

    const shape = {
      id: makeAnnotId('shp'),
      kind,
      left: 100 + offset,
      top: 140 + offset,
      width: isLinear ? 200 : 170,
      height: isLinear ? 28 : 105,
      stroke: shapeStrokeColor,
      fill,
      strokeWidth: 3,
      rotate: 0
    };
    p.shapes.push(shape);
    activeShapeId = shape.id;

    const cards = document.querySelectorAll('#pagesWrapper .doc-page');
    if (cards[idx]) {
      cards[idx].appendChild(createShapeElement(idx, shape, true));
    }
    commitHistoryAndSave();
    const names = { rect: 'Rectangle', circle: 'Circle', arrow: 'Arrow', line: 'Line' };
    notify(`Added ${names[kind] || 'Shape'} — drag or resize`);
  }

  function renderAnnotationsOnEditorPages() {
    const cards = document.querySelectorAll('#pagesWrapper .doc-page');
    const list = getPagesList();
    cards.forEach((card, idx) => {
      card.querySelectorAll('.kaakitham-annot-item').forEach(n => n.remove());
      const p = list[idx];
      if (!p) return;
      if (Array.isArray(p.shapes)) {
        p.shapes.forEach(s => card.appendChild(createShapeElement(idx, s, true)));
      }
      getStickyNotes(p, false).forEach(n => card.appendChild(createNoteElement(idx, n, true)));
    });
    updateCommentsBadge();
    renderReviewDrawer();
  }

  /* =================== INSERT / EDIT LINK MODAL =================== */
  function findAnchorInSelection() {
    const sel = window.getSelection();
    let range = null;
    if (typeof lastSelectionRange !== 'undefined' && lastSelectionRange &&
        lastSelectionRange.commonAncestorContainer && lastSelectionRange.commonAncestorContainer.isConnected) {
      range = lastSelectionRange;
    } else if (sel && sel.rangeCount > 0) {
      range = sel.getRangeAt(0);
    }
    if (!range) return { anchor: null, selectedText: '' };

    const container = range.commonAncestorContainer;
    const el = container.nodeType === 3 ? container.parentElement : container;
    const anchor = el && el.closest ? el.closest('a') : null;
    const insideEditor = el && el.closest && (el.closest('#pagesWrapper .page-editable') || el.closest('#pagesWrapper .floating-box-content'));
    return {
      anchor: insideEditor ? anchor : null,
      selectedText: range.toString()
    };
  }

  function normalizeHref(raw) {
    const val = String(raw || '').trim();
    if (!val || /^https?:\/\/?$/i.test(val)) return '';
    if (/^(https?:|mailto:|tel:|#|\/)/i.test(val)) return val;
    if (/^[a-z][a-z0-9+.-]*:/i.test(val)) return '';
    return 'https://' + val;
  }

  function ensureLinkModal() {
    if ($('annotLinkModal')) return;
    const m = document.createElement('div');
    m.className = 'modal-backdrop';
    m.id = 'annotLinkModal';
    m.setAttribute('role', 'dialog');
    m.setAttribute('aria-modal', 'true');
    m.setAttribute('aria-label', 'Insert or Edit Link');
    m.innerHTML =
      '<div class="modal-card">' +
      '  <div style="display:flex;justify-content:space-between;align-items:center;">' +
      '    <strong id="annotLinkModalTitle">Insert Link</strong>' +
      '    <button type="button" class="tool-btn" id="annotLinkClose" aria-label="Close">✕</button>' +
      '  </div>' +
      '  <div class="kaakitham-annot-field">' +
      '    <label class="kaakitham-annot-label" for="annotLinkText">Display Text</label>' +
      '    <input type="text" class="input-sm" id="annotLinkText" placeholder="Text to display (optional)" style="width:100%;" />' +
      '  </div>' +
      '  <div class="kaakitham-annot-field">' +
      '    <label class="kaakitham-annot-label" for="annotLinkUrl">URL</label>' +
      '    <input type="url" class="input-sm" id="annotLinkUrl" placeholder="https://example.com" style="width:100%;" />' +
      '  </div>' +
      '  <label style="display:flex;align-items:center;gap:8px;font-size:0.78rem;color:var(--text-secondary);cursor:pointer;">' +
      '    <input type="checkbox" id="annotLinkBlank" checked style="accent-color:var(--brand);" /> Open link in new tab' +
      '  </label>' +
      '  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">' +
      '    <button type="button" class="btn btn-sm" id="annotLinkRemove" style="color:var(--danger);display:none;">Remove Link</button>' +
      '    <div style="display:flex;gap:8px;margin-left:auto;">' +
      '      <button type="button" class="btn" id="annotLinkCancel">Cancel</button>' +
      '      <button type="button" class="btn btn-primary" id="annotLinkApply">Apply Link</button>' +
      '    </div>' +
      '  </div>' +
      '</div>';

    document.body.appendChild(m);

    const close = () => {
      m.classList.remove('open');
      linkTargetAnchor = null;
    };

    $('annotLinkClose').addEventListener('click', close);
    $('annotLinkCancel').addEventListener('click', close);
    m.addEventListener('click', e => { if (e.target === m) close(); });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && m.classList.contains('open')) close();
    });

    $('annotLinkRemove').addEventListener('click', () => {
      if (linkTargetAnchor && linkTargetAnchor.isConnected) {
        const txt = document.createTextNode(linkTargetAnchor.textContent || '');
        linkTargetAnchor.replaceWith(txt);
        if (typeof syncAllEditablesToState === 'function') syncAllEditablesToState();
        commitHistoryAndSave();
        notify('Link removed');
      }
      close();
    });

    const submit = () => {
      const href = normalizeHref($('annotLinkUrl').value);
      if (!href) {
        notify('Enter a valid URL');
        $('annotLinkUrl').focus();
        return;
      }
      const textVal = ($('annotLinkText').value || '').trim();
      const openBlank = !!$('annotLinkBlank').checked;

      if (linkTargetAnchor && linkTargetAnchor.isConnected) {
        linkTargetAnchor.setAttribute('href', href);
        if (textVal) linkTargetAnchor.textContent = textVal;
        if (openBlank) {
          linkTargetAnchor.setAttribute('target', '_blank');
          linkTargetAnchor.setAttribute('rel', 'noopener noreferrer');
        } else {
          linkTargetAnchor.removeAttribute('target');
          linkTargetAnchor.removeAttribute('rel');
        }
        if (typeof syncAllEditablesToState === 'function') syncAllEditablesToState();
        commitHistoryAndSave();
        notify('Link updated');
        close();
        return;
      }

      if (typeof restoreSavedSelection === 'function') {
        restoreSavedSelection();
      }
      const sel = window.getSelection();
      const a = document.createElement('a');
      a.setAttribute('href', href);
      if (openBlank) {
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener noreferrer');
      }

      if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        const selectedTxt = range.toString();
        a.textContent = textVal || selectedTxt || href;
        range.deleteContents();
        range.insertNode(a);

        const after = document.createRange();
        after.setStartAfter(a);
        after.collapse(true);
        sel.removeAllRanges();
        sel.addRange(after);
        if (typeof saveCurrentSelection === 'function') saveCurrentSelection();
      } else {
        const activeEd = document.querySelectorAll('#pagesWrapper .page-editable')[getActiveIdx()];
        if (activeEd) {
          a.textContent = textVal || href;
          activeEd.appendChild(a);
        }
      }

      if (typeof syncAllEditablesToState === 'function') syncAllEditablesToState();
      commitHistoryAndSave();
      notify('Link inserted');
      close();
    };

    $('annotLinkApply').addEventListener('click', submit);
    $('annotLinkUrl').addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); submit(); }
    });
    $('annotLinkText').addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); $('annotLinkUrl').focus(); }
    });
  }

  function openLinkModal() {
    if (!needDoc()) return;
    ensureLinkModal();
    const { anchor, selectedText } = findAnchorInSelection();
    linkTargetAnchor = anchor;

    $('annotLinkModalTitle').textContent = anchor ? 'Edit Link' : 'Insert Link';
    $('annotLinkText').value = anchor ? (anchor.textContent || '') : (selectedText || '');
    $('annotLinkUrl').value = anchor ? (anchor.getAttribute('href') || '') : 'https://';
    $('annotLinkBlank').checked = anchor ? anchor.getAttribute('target') === '_blank' : true;
    $('annotLinkRemove').style.display = anchor ? 'inline-flex' : 'none';

    $('annotLinkModal').classList.add('open');
    setTimeout(() => {
      const urlInp = $('annotLinkUrl');
      urlInp.focus();
      urlInp.select();
    }, 10);
  }

  // Ctrl+Click on links inside editor opens them safely
  document.addEventListener('click', e => {
    const a = e.target && e.target.closest ? e.target.closest('#pagesWrapper .page-editable a') : null;
    if (a && (e.ctrlKey || e.metaKey)) {
      const href = (a.getAttribute('href') || '').trim();
      if (href && /^(https?:|mailto:|tel:|#|\/)/i.test(href)) {
        e.preventDefault();
        window.open(href, '_blank', 'noopener,noreferrer');
      }
    }
  });

  /* =================== 1-CLICK TOGGLE ANNOTATIONS VISIBILITY =================== */
  function syncToggleAnnotationsUI() {
    if (!toggleAnnotBtn) return;
    const hidden = document.body.classList.contains('kaakitham-hide-annotations');
    toggleAnnotBtn.classList.toggle('active', hidden);
    toggleAnnotBtn.innerHTML = hidden ? 'Show Annotations' : 'Hide Annotations';
    toggleAnnotBtn.title = hidden
      ? 'Show ink, sticky notes, shapes & stamps'
      : 'Hide ink, sticky notes, shapes & stamps';
  }

  function toggleAnnotationsVisibility() {
    const hidden = document.body.classList.toggle('kaakitham-hide-annotations');
    syncToggleAnnotationsUI();
    notify(hidden ? 'Annotations hidden (not deleted)' : 'Annotations visible');
  }

  /* =================== READER MODE (SINGLE / TWO-PAGE SPREAD) =================== */
  function getEffectiveReaderTheme() {
    if (readerTheme === 'dark' || readerTheme === 'light') return readerTheme;
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  function renderReaderPages() {
    const grid = $('annotReaderGrid');
    const stage = $('annotReaderStage');
    const counter = $('annotReaderCounter');
    const zoomLbl = $('annotReaderZoomLbl');
    if (!grid || !stage) return;

    grid.innerHTML = '';
    const list = getPagesList();
    if (counter) counter.textContent = `${list.length} ${list.length === 1 ? 'page' : 'pages'}`;
    if (zoomLbl) zoomLbl.textContent = `${Math.round(readerZoom * 100)}%`;

    const singleBtn = $('annotReaderSingleBtn');
    const spreadBtn = $('annotReaderSpreadBtn');
    if (singleBtn) singleBtn.classList.toggle('btn-primary', readerLayout === 'single');
    if (spreadBtn) spreadBtn.classList.toggle('btn-primary', readerLayout === 'spread');

    const themeBtn = $('annotReaderThemeBtn');
    const rTheme = getEffectiveReaderTheme();
    const overlay = $('annotReaderOverlay');
    if (overlay) overlay.setAttribute('data-reader-theme', rTheme);
    if (themeBtn) themeBtn.textContent = rTheme === 'dark' ? 'Light Backdrop' : 'Dark Backdrop';

    const domCards = Array.from(document.querySelectorAll('#pagesWrapper .doc-page'));
    const cols = readerLayout === 'spread' && list.length > 1 ? 2 : 1;

    for (let i = 0; i < list.length; i += cols) {
      const row = document.createElement('div');
      row.className = 'kaakitham-reader-row';

      for (let c = 0; c < cols && i + c < list.length; c++) {
        const pageIdx = i + c;
        const p = list[pageIdx];
        const origCard = domCards[pageIdx];
        if (!p) continue;

        const baseW = (origCard && origCard.offsetWidth) || (p.isSlide ? 960 : 794);
        const baseH = (origCard && origCard.offsetHeight) || (p.isSlide ? 540 : 1123);
        const rot = normalizeRotation(p.rotation);
        const swap = rot === 90 || rot === 270;
        const visW = swap ? baseH : baseW;
        const visH = swap ? baseW : baseH;

        const slot = document.createElement('div');
        slot.className = 'kaakitham-reader-slot';
        slot.style.width = Math.ceil(visW * readerZoom) + 'px';
        slot.style.height = Math.ceil(visH * readerZoom) + 'px';

        let cardClone;
        if (origCard) {
          cardClone = origCard.cloneNode(true);
          cardClone.classList.remove('active-page');
          // Reset any rotation-slot CSS from pdf-pro before applying reader transform
          cardClone.style.position = 'absolute';
          cardClone.style.top = '0';
          cardClone.style.left = '0';
          cardClone.style.margin = '0';
          cardClone.style.width = baseW + 'px';

          // Copy freehand ink canvas pixels
          const origCanvas = origCard.querySelector('.draw-canvas');
          const cloneCanvas = cardClone.querySelector('.draw-canvas');
          if (origCanvas && cloneCanvas && origCanvas.width > 0 && origCanvas.height > 0) {
            cloneCanvas.width = origCanvas.width;
            cloneCanvas.height = origCanvas.height;
            const ctx = cloneCanvas.getContext('2d');
            if (ctx) ctx.drawImage(origCanvas, 0, 0);
          }

          cardClone.querySelectorAll('.kaakitham-note-item.is-open').forEach(n => n.classList.remove('is-open'));
          cardClone.querySelectorAll('.kaakitham-note-popover').forEach(pop => pop.remove());

          cardClone.querySelectorAll('[contenteditable]').forEach(ed => {
            ed.setAttribute('contenteditable', 'false');
          });
          cardClone.querySelectorAll('input, select, textarea').forEach(ctrl => {
            if (!ctrl.closest('.kaakitham-note-popover')) {
              ctrl.setAttribute('tabindex', '-1');
            }
          });
        } else {
          cardClone = document.createElement('div');
          const themeCls = p.isSlide ? `slide-theme-${p.theme || 'clean'}` : '';
          cardClone.className = `doc-page ${p.isSlide ? 'ppt-slide' : ''} ${themeCls}`;
          cardClone.style.position = 'absolute';
          cardClone.style.top = '0';
          cardClone.style.left = '0';
          cardClone.innerHTML = `<div class="page-editable">${p.html || ''}</div>`;
        }

        if (rot) {
          cardClone.style.transformOrigin = 'center center';
          cardClone.style.top = '50%';
          cardClone.style.left = '50%';
          cardClone.style.transform = `translate(-50%, -50%) scale(${readerZoom}) rotate(${rot}deg)`;
        } else {
          cardClone.style.transformOrigin = 'top left';
          cardClone.style.transform = `scale(${readerZoom})`;
        }

        slot.appendChild(cardClone);
        row.appendChild(slot);
      }

      grid.appendChild(row);
    }
  }

  function fitReaderZoom() {
    const stage = $('annotReaderStage');
    const list = getPagesList();
    if (!stage || !list.length) return;
    const domCards = document.querySelectorAll('#pagesWrapper .doc-page');
    let maxVisW = 0;
    list.forEach((p, idx) => {
      if (!p) return;
      const c = domCards[idx];
      const dims = (p.pdfBgWidth && p.pdfBgHeight)
        ? { width: Number(p.pdfBgWidth), height: Number(p.pdfBgHeight) }
        : (typeof window.getKaakithamPageDimensions === 'function'
            ? window.getKaakithamPageDimensions(p)
            : (p.isSlide ? { width: 960, height: 540 } : { width: 794, height: 1123 }));
      const baseW = (c && c.offsetWidth) || dims.width;
      const baseH = (c && c.offsetHeight) || dims.height;
      const rot = normalizeRotation(p.rotation);
      const visW = (rot === 90 || rot === 270) ? baseH : baseW;
      if (visW > maxVisW) maxVisW = visW;
    });
    const pageW = maxVisW || 794;
    const cols = readerLayout === 'spread' && list.length > 1 ? 2 : 1;
    const gap = cols === 2 ? 22 : 0;
    const avail = Math.max(260, stage.clientWidth - 64 - gap);
    readerZoom = Math.min(1.4, Math.max(0.3, +(avail / (pageW * cols)).toFixed(2)));
    renderReaderPages();
  }

  function ensureReaderOverlay() {
    if ($('annotReaderOverlay')) return;
    const ov = document.createElement('div');
    ov.className = 'kaakitham-reader-overlay';
    ov.id = 'annotReaderOverlay';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.setAttribute('aria-label', 'Reader Mode');

    ov.innerHTML =
      '<div class="kaakitham-reader-bar">' +
      '  <div class="kaakitham-reader-group">' +
      '    <strong id="annotReaderTitle" style="font-size:0.9rem;">Reader Mode</strong>' +
      '    <span class="kaakitham-reader-pill mono" id="annotReaderCounter">0 pages</span>' +
      '  </div>' +
      '  <div class="kaakitham-reader-group">' +
      '    <button type="button" class="btn btn-sm btn-primary" id="annotReaderSingleBtn">Single Page</button>' +
      '    <button type="button" class="btn btn-sm" id="annotReaderSpreadBtn">Two-Page Spread</button>' +
      '    <div class="ribbon-sep"></div>' +
      '    <button type="button" class="btn btn-sm" id="annotReaderZoomOut" aria-label="Zoom out">-</button>' +
      '    <button type="button" class="btn btn-sm mono" id="annotReaderZoomLbl" title="Fit width">85%</button>' +
      '    <button type="button" class="btn btn-sm" id="annotReaderZoomIn" aria-label="Zoom in">+</button>' +
      '    <div class="ribbon-sep"></div>' +
      '    <button type="button" class="btn btn-sm" id="annotReaderThemeBtn">Dark Backdrop</button>' +
      '    <button type="button" class="btn btn-sm" id="annotReaderExitBtn">Exit Reader (Esc)</button>' +
      '  </div>' +
      '</div>' +
      '<div class="kaakitham-reader-stage" id="annotReaderStage">' +
      '  <div class="kaakitham-reader-grid" id="annotReaderGrid"></div>' +
      '</div>';

    document.body.appendChild(ov);

    $('annotReaderSingleBtn').addEventListener('click', () => {
      readerLayout = 'single';
      fitReaderZoom();
    });
    $('annotReaderSpreadBtn').addEventListener('click', () => {
      readerLayout = 'spread';
      fitReaderZoom();
    });
    $('annotReaderZoomOut').addEventListener('click', () => {
      readerZoom = Math.max(0.3, +(readerZoom - 0.1).toFixed(2));
      renderReaderPages();
    });
    $('annotReaderZoomIn').addEventListener('click', () => {
      readerZoom = Math.min(2.0, +(readerZoom + 0.1).toFixed(2));
      renderReaderPages();
    });
    $('annotReaderZoomLbl').addEventListener('click', fitReaderZoom);
    $('annotReaderThemeBtn').addEventListener('click', () => {
      readerTheme = getEffectiveReaderTheme() === 'dark' ? 'light' : 'dark';
      renderReaderPages();
    });
    $('annotReaderExitBtn').addEventListener('click', closeReaderMode);
  }

  function openReaderMode() {
    if (!needDoc()) return;
    if (typeof closeAllDrawers === 'function') closeAllDrawers();
    if (typeof syncAllEditablesToState === 'function') syncAllEditablesToState();
    ensureReaderOverlay();

    const titleEl = $('docTitle');
    if ($('annotReaderTitle')) {
      $('annotReaderTitle').textContent = (titleEl && titleEl.value.trim()) || 'Reader Mode';
    }
    readerTheme = null;
    readerOpen = true;
    $('annotReaderOverlay').classList.add('open');
    fitReaderZoom();
  }

  function closeReaderMode() {
    readerOpen = false;
    const ov = $('annotReaderOverlay');
    if (ov) ov.classList.remove('open');
  }

  /* =================== ANNOTATE DROPDOWN & RIBBON UI =================== */
  function closeAnnotateMenu() {
    if (annotateMenu) annotateMenu.classList.remove('open');
  }

  function ensureAnnotateMenu() {
    if (annotateMenu) return annotateMenu;
    annotateMenu = document.createElement('div');
    annotateMenu.className = 'kaakitham-annot-menu';
    annotateMenu.id = 'annotateDropdownMenu';
    annotateMenu.setAttribute('role', 'menu');

    const noteItem = document.createElement('button');
    noteItem.type = 'button';
    noteItem.className = 'dropdown-item';
    noteItem.setAttribute('role', 'menuitem');
    noteItem.innerHTML = '<span>Sticky Note / Comment</span><span class="dropdown-ext">Pin</span>';
    noteItem.addEventListener('mousedown', e => e.preventDefault());
    noteItem.addEventListener('click', () => {
      closeAnnotateMenu();
      addStickyNoteToActivePage();
    });
    annotateMenu.appendChild(noteItem);

    const sep1 = document.createElement('div');
    sep1.style.cssText = 'height:1px;background:var(--border);margin:4px;';
    annotateMenu.appendChild(sep1);

    const colorSec = document.createElement('div');
    colorSec.className = 'kaakitham-annot-menu-sec';
    colorSec.innerHTML = '<div class="kaakitham-annot-menu-label">Shape Color &amp; Fill</div>';

    const colorRow = document.createElement('div');
    colorRow.className = 'kaakitham-color-row';
    SHAPE_COLORS.forEach(c => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'kaakitham-color-dot' + (c.value === shapeStrokeColor ? ' active' : '');
      dot.style.background = c.value;
      dot.title = c.label;
      dot.addEventListener('mousedown', e => e.preventDefault());
      dot.addEventListener('click', e => {
        e.stopPropagation();
        shapeStrokeColor = c.value;
        colorRow.querySelectorAll('.kaakitham-color-dot').forEach(d => d.classList.remove('active'));
        dot.classList.add('active');
        if ($('annotShapeColorInput')) $('annotShapeColorInput').value = c.value;
        applyColorToActiveShape();
      });
      colorRow.appendChild(dot);
    });

    const customCol = document.createElement('input');
    customCol.type = 'color';
    customCol.id = 'annotShapeColorInput';
    customCol.value = shapeStrokeColor;
    customCol.title = 'Custom stroke color';
    customCol.style.cssText = 'width:24px;height:20px;border:1px solid var(--border-strong);border-radius:4px;background:transparent;padding:0;cursor:pointer;';
    customCol.addEventListener('input', () => {
      shapeStrokeColor = customCol.value;
      colorRow.querySelectorAll('.kaakitham-color-dot').forEach(d => d.classList.remove('active'));
      applyColorToActiveShape();
    });
    colorRow.appendChild(customCol);

    const fillLabel = document.createElement('label');
    fillLabel.style.cssText = 'display:flex;align-items:center;gap:6px;font-size:0.74rem;color:var(--text-secondary);cursor:pointer;';
    const fillCheck = document.createElement('input');
    fillCheck.type = 'checkbox';
    fillCheck.checked = shapeFillEnabled;
    fillCheck.style.accentColor = 'var(--brand)';
    fillCheck.addEventListener('change', () => {
      shapeFillEnabled = fillCheck.checked;
      applyColorToActiveShape();
    });
    fillLabel.appendChild(fillCheck);
    fillLabel.appendChild(document.createTextNode('Soft shape fill'));

    colorSec.appendChild(colorRow);
    colorSec.appendChild(fillLabel);
    annotateMenu.appendChild(colorSec);

    const sep2 = document.createElement('div');
    sep2.style.cssText = 'height:1px;background:var(--border);margin:4px;';
    annotateMenu.appendChild(sep2);

    [
      { kind: 'rect', label: 'Shape: Rectangle', ext: 'Rect' },
      { kind: 'circle', label: 'Shape: Circle', ext: 'Oval' },
      { kind: 'arrow', label: 'Shape: Arrow', ext: '→' },
      { kind: 'line', label: 'Shape: Line', ext: '—' }
    ].forEach(s => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dropdown-item';
      btn.setAttribute('role', 'menuitem');
      btn.innerHTML = `<span>${s.label}</span><span class="dropdown-ext">${s.ext}</span>`;
      btn.addEventListener('mousedown', e => e.preventDefault());
      btn.addEventListener('click', () => {
        closeAnnotateMenu();
        addShapeToActivePage(s.kind);
      });
      annotateMenu.appendChild(btn);
    });

    document.body.appendChild(annotateMenu);
    return annotateMenu;
  }

  function applyColorToActiveShape() {
    if (!activeShapeId) return;
    const list = getPagesList();
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (!p || !Array.isArray(p.shapes)) continue;
      const found = p.shapes.find(s => s.id === activeShapeId);
      if (found) {
        found.stroke = shapeStrokeColor;
        const isLinear = found.kind === 'line' || found.kind === 'arrow';
        found.fill = (!isLinear && shapeFillEnabled) ? hexToSoftRgba(shapeStrokeColor, 0.14) : 'transparent';
        renderAnnotationsOnEditorPages();
        commitHistoryAndSave();
        break;
      }
    }
  }

  function toggleAnnotateMenu(e) {
    if (e) e.stopPropagation();
    const menu = ensureAnnotateMenu();
    const willOpen = !menu.classList.contains('open');
    if (!willOpen) {
      closeAnnotateMenu();
      return;
    }
    if (annotateBtn) {
      const rect = annotateBtn.getBoundingClientRect();
      menu.style.top = Math.round(rect.bottom + 4) + 'px';
      menu.style.left = Math.min(window.innerWidth - 240, Math.max(8, Math.round(rect.left))) + 'px';
    }
    menu.classList.add('open');
  }

  function mountRibbonAndSidebar() {
    const ribbon = $('editRibbon');
    if (ribbon && !$('annotateMenuBtn')) {
      const sep = document.createElement('div');
      sep.className = 'ribbon-sep';

      annotateBtn = document.createElement('button');
      annotateBtn.type = 'button';
      annotateBtn.className = 'tool-btn';
      annotateBtn.id = 'annotateMenuBtn';
      annotateBtn.title = 'Sticky Notes & Shapes';
      annotateBtn.setAttribute('onmousedown', 'event.preventDefault()');
      annotateBtn.innerHTML = 'Annotate <span class="kaakitham-comment-badge" id="annotCommentCount">0</span> ▾';
      annotateBtn.addEventListener('click', toggleAnnotateMenu);

      linkBtn = document.createElement('button');
      linkBtn.type = 'button';
      linkBtn.className = 'tool-btn';
      linkBtn.id = 'linkToolBtn';
      linkBtn.title = 'Insert / Edit Link (Ctrl+Shift+K)';
      linkBtn.setAttribute('onmousedown', 'event.preventDefault()');
      linkBtn.textContent = 'Link';
      linkBtn.addEventListener('click', () => {
        closeAnnotateMenu();
        openLinkModal();
      });

      toggleAnnotBtn = document.createElement('button');
      toggleAnnotBtn.type = 'button';
      toggleAnnotBtn.className = 'tool-btn';
      toggleAnnotBtn.id = 'toggleAnnotationsBtn';
      toggleAnnotBtn.setAttribute('onmousedown', 'event.preventDefault()');
      toggleAnnotBtn.addEventListener('click', () => {
        closeAnnotateMenu();
        toggleAnnotationsVisibility();
      });
      syncToggleAnnotationsUI();

      const slideBar = $('slideThemeBar');
      if (slideBar && slideBar.parentElement === ribbon) {
        ribbon.insertBefore(sep, slideBar);
        ribbon.insertBefore(annotateBtn, slideBar);
        ribbon.insertBefore(linkBtn, slideBar);
        ribbon.insertBefore(toggleAnnotBtn, slideBar);
      } else {
        ribbon.appendChild(sep);
        ribbon.appendChild(annotateBtn);
        ribbon.appendChild(linkBtn);
        ribbon.appendChild(toggleAnnotBtn);
      }
      ribbon.addEventListener('scroll', closeAnnotateMenu);
    }

    const side = $('rightSidebar');
    if (side && !$('annotReaderSidebarSection')) {
      const sec = document.createElement('div');
      sec.className = 'right-section';
      sec.id = 'annotReaderSidebarSection';
      sec.innerHTML =
        '<div class="sidebar-heading">Reader &amp; Review</div>' +
        '<div class="inspector-box">' +
        '  <button type="button" class="btn btn-sm" style="justify-content:center;" id="annotReaderModeBtn">Reader Mode (Single / Spread)</button>' +
        '  <button type="button" class="btn btn-sm" style="justify-content:center;" id="annotReviewDrawerBtn">Annotation Review Panel…</button>' +
        '</div>';
      const zoomSection = Array.from(side.querySelectorAll('.right-section'))
        .find(el => el.querySelector('#zoomLabel')) || side.lastElementChild;
      side.insertBefore(sec, zoomSection);
      $('annotReaderModeBtn').addEventListener('click', openReaderMode);
      $('annotReviewDrawerBtn').addEventListener('click', toggleReviewDrawer);
    }

    updateCommentsBadge();
    renderReviewDrawer();
  }

  /* =================== ANNOTATION REVIEW SIDEBAR =================== */
  let reviewTypeFilter = 'all';
  let reviewStatusFilter = 'all';

  function cssEscapeId(val) {
    const str = String(val || '');
    if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') return CSS.escape(str);
    return str.replace(/["\\]/g, '\\$&');
  }

  function collectReviewEntries() {
    const entries = [];
    const list = getPagesList();
    list.forEach((p, pageIdx) => {
      if (!p) return;
      getStickyNotes(p, false).forEach((n, idx) => {
        if (!n) return;
        entries.push({
          type: 'note',
          typeLabel: `Note #${idx + 1}`,
          pageIdx,
          id: n.id,
          item: n,
          text: (n.text || '').trim() || '(Empty comment)',
          resolved: !!n.resolved,
          selector: `.kaakitham-note-item[data-note-id="${cssEscapeId(n.id)}"]`
        });
      });
      if (Array.isArray(p.stamps)) {
        p.stamps.forEach(s => {
          if (!s) return;
          const isRedact = s.kind === 'redact' || s.kind === 'whiteout';
          entries.push({
            type: isRedact ? 'redact' : 'stamp',
            typeLabel: s.kind === 'whiteout' ? 'Whiteout' : (s.kind === 'redact' ? 'Redaction' : 'Stamp'),
            pageIdx,
            id: s.id,
            item: s,
            text: isRedact ? `${s.kind === 'whiteout' ? 'Whiteout' : 'Redact'} (${Math.round(Number(s.width) || 0)}×${Math.round(Number(s.height) || 0)})` : (s.label || 'STAMP'),
            resolved: !!s.resolved,
            selector: `.kaakitham-stamp-item[data-stamp-id="${cssEscapeId(s.id)}"]`
          });
        });
      }
      if (Array.isArray(p.shapes)) {
        p.shapes.forEach(sh => {
          if (!sh) return;
          const kindNames = { rect: 'Rectangle', circle: 'Circle', arrow: 'Arrow', line: 'Line' };
          entries.push({
            type: 'shape',
            typeLabel: 'Shape',
            pageIdx,
            id: sh.id,
            item: sh,
            text: `${kindNames[sh.kind] || 'Shape'} (${Math.round(Number(sh.width) || 0)}×${Math.round(Number(sh.height) || 0)})`,
            resolved: !!sh.resolved,
            selector: `.kaakitham-shape-item[data-shape-id="${cssEscapeId(sh.id)}"]`
          });
        });
      }
    });
    return entries;
  }

  function jumpToReviewEntry(entry) {
    if (!entry) return;
    if (!needDoc()) return;
    const list = getPagesList();
    if (entry.pageIdx < 0 || entry.pageIdx >= list.length) return;
    if (typeof activePageIndex !== 'undefined') activePageIndex = entry.pageIdx;
    window.activePageIndex = entry.pageIdx;
    if (typeof highlightActivePage === 'function') highlightActivePage();
    if (typeof updateModeUI === 'function') updateModeUI();

    if (entry.type !== 'redact' && document.body.classList.contains('kaakitham-hide-annotations')) {
      document.body.classList.remove('kaakitham-hide-annotations');
      syncToggleAnnotationsUI();
    }

    const cards = document.querySelectorAll('#pagesWrapper .doc-page');
    const card = cards[entry.pageIdx];
    const target = card && entry.selector ? card.querySelector(entry.selector) : null;
    if (target && target.offsetParent !== null) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (entry.type === 'note') {
        entry.item.open = true;
        target.classList.add('is-open');
      } else if (typeof target.focus === 'function') {
        target.focus();
      }
    } else if (card) {
      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  function renderReviewDrawer() {
    const drawer = $('annotReviewDrawer');
    if (!drawer || !drawer.classList.contains('open')) return;
    const listEl = $('annotReviewList');
    const countEl = $('annotReviewCountPill');
    if (!listEl) return;

    const all = collectReviewEntries();
    const filtered = all.filter(e => {
      if (reviewTypeFilter !== 'all' && e.type !== reviewTypeFilter) return false;
      if (reviewStatusFilter === 'open' && e.resolved) return false;
      if (reviewStatusFilter === 'resolved' && !e.resolved) return false;
      return true;
    });

    if (countEl) {
      const openCount = all.filter(e => !e.resolved).length;
      countEl.textContent = `${openCount} open / ${all.length}`;
    }

    listEl.replaceChildren();
    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.style.cssText = 'font-size:0.78rem;color:var(--text-muted);text-align:center;padding:24px 10px;';
      empty.textContent = all.length ? 'No annotations match current filters.' : 'No sticky notes, stamps, redactions, or shapes yet.';
      listEl.appendChild(empty);
      return;
    }

    filtered.forEach(entry => {
      const card = document.createElement('div');
      card.className = 'kaakitham-review-item' + (entry.resolved ? ' is-resolved' : '');

      const top = document.createElement('div');
      top.className = 'kaakitham-review-item-top';

      const leftMeta = document.createElement('span');
      leftMeta.style.cssText = 'display:flex;align-items:center;gap:6px;';
      const tag = document.createElement('span');
      tag.className = `kaakitham-review-tag ${entry.type}`;
      tag.textContent = entry.typeLabel;
      const pg = document.createElement('span');
      pg.style.cssText = 'font-weight:700;color:var(--text-secondary);';
      pg.textContent = `Page ${entry.pageIdx + 1}`;
      leftMeta.append(tag, pg);

      const resBtn = document.createElement('button');
      resBtn.type = 'button';
      resBtn.className = 'btn btn-sm';
      resBtn.style.cssText = 'padding:2px 7px;font-size:0.68rem;';
      resBtn.textContent = entry.resolved ? '✓ Resolved' : '○ Open';
      resBtn.title = entry.resolved ? 'Mark as open' : 'Mark as resolved';
      resBtn.addEventListener('click', ev => {
        ev.stopPropagation();
        entry.item.resolved = !entry.item.resolved;
        commitHistoryAndSave();
        renderReviewDrawer();
      });

      top.append(leftMeta, resBtn);

      const body = document.createElement('div');
      body.className = 'kaakitham-review-body';
      body.textContent = entry.text;

      card.append(top, body);
      card.addEventListener('click', () => jumpToReviewEntry(entry));
      listEl.appendChild(card);
    });
  }

  function exportAnnotationsMarkdown() {
    const entries = collectReviewEntries();
    if (!entries.length) {
      notify('No annotations to export');
      return;
    }
    const rawTitle = ($('docTitle') && $('docTitle').value ? $('docTitle').value : '').trim() || 'Kaakitham';
    const safeTitle = rawTitle.replace(/[\\/:*?"<>|]/g, '_');
    const openCount = entries.filter(e => !e.resolved).length;
    const resolvedCount = entries.length - openCount;

    const lines = [
      `# Annotation Review: ${rawTitle}`,
      ``,
      `- **Exported:** ${new Date().toISOString()}`,
      `- **Total Annotations:** ${entries.length} (${openCount} open, ${resolvedCount} resolved)`,
      ``
    ];

    const byPage = new Map();
    entries.forEach(e => {
      if (!byPage.has(e.pageIdx)) byPage.set(e.pageIdx, []);
      byPage.get(e.pageIdx).push(e);
    });

    Array.from(byPage.keys()).sort((a, b) => a - b).forEach(pageIdx => {
      lines.push(`## Page ${pageIdx + 1}`);
      byPage.get(pageIdx).forEach(e => {
        const box = e.resolved ? '[x]' : '[ ]';
        const cleanText = String(e.text || '').replace(/\r?\n/g, ' ');
        lines.push(`- ${box} **${e.typeLabel}**: ${cleanText}`);
      });
      lines.push('');
    });

    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const filename = `${safeTitle}_annotations_review.md`;
    if (typeof triggerBlobDownload === 'function') {
      triggerBlobDownload(blob, filename);
    } else {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    notify(`Exported ${entries.length} annotation(s) (.md)`);
  }

  function ensureReviewDrawer() {
    if ($('annotReviewDrawer')) return $('annotReviewDrawer');
    const drawer = document.createElement('aside');
    drawer.className = 'kaakitham-review-drawer';
    drawer.id = 'annotReviewDrawer';
    drawer.setAttribute('role', 'region');
    drawer.setAttribute('aria-label', 'Annotation Review Panel');
    drawer.innerHTML =
      '<div class="kaakitham-review-head">' +
      '  <div style="display:flex;align-items:center;gap:8px;">' +
      '    <strong style="font-size:0.86rem;">Annotation Review</strong>' +
      '    <span class="kaakitham-reader-pill mono" id="annotReviewCountPill">0 open / 0</span>' +
      '  </div>' +
      '  <button type="button" class="tool-btn" id="annotReviewCloseBtn" aria-label="Close Review Panel">✕</button>' +
      '</div>' +
      '<div class="kaakitham-review-filters">' +
      '  <select class="input-sm" id="annotReviewTypeFilter" aria-label="Filter by annotation type" style="flex:1;min-width:110px;">' +
      '    <option value="all">All Types</option>' +
      '    <option value="note">Sticky Notes</option>' +
      '    <option value="stamp">Stamps</option>' +
      '    <option value="redact">Redactions</option>' +
      '    <option value="shape">Shapes</option>' +
      '  </select>' +
      '  <select class="input-sm" id="annotReviewStatusFilter" aria-label="Filter by status" style="flex:1;min-width:100px;">' +
      '    <option value="all">All Status</option>' +
      '    <option value="open">Open Only</option>' +
      '    <option value="resolved">Resolved Only</option>' +
      '  </select>' +
      '</div>' +
      '<div class="kaakitham-review-list" id="annotReviewList"></div>' +
      '<div class="kaakitham-review-foot">' +
      '  <button type="button" class="btn btn-sm" id="annotReviewExportMdBtn">Export Summary (.md)</button>' +
      '</div>';

    document.body.appendChild(drawer);
    $('annotReviewCloseBtn').addEventListener('click', () => drawer.classList.remove('open'));
    $('annotReviewTypeFilter').addEventListener('change', e => {
      reviewTypeFilter = e.target.value || 'all';
      renderReviewDrawer();
    });
    $('annotReviewStatusFilter').addEventListener('change', e => {
      reviewStatusFilter = e.target.value || 'all';
      renderReviewDrawer();
    });
    $('annotReviewExportMdBtn').addEventListener('click', exportAnnotationsMarkdown);
    return drawer;
  }

  function toggleReviewDrawer() {
    if (typeof closeAllDrawers === 'function') closeAllDrawers();
    const drawer = ensureReviewDrawer();
    const opening = !drawer.classList.contains('open');
    drawer.classList.toggle('open', opening);
    if (opening) renderReviewDrawer();
  }

  /* =================== GLOBAL EVENTS & SHORTCUTS =================== */
  document.addEventListener('click', e => {
    if (annotateMenu && annotateMenu.classList.contains('open')) {
      if (!annotateMenu.contains(e.target) && (!annotateBtn || !annotateBtn.contains(e.target))) {
        closeAnnotateMenu();
      }
    }
  });

  window.addEventListener('resize', () => {
    closeAnnotateMenu();
    if (readerOpen) fitReaderZoom();
  });

  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      e.stopPropagation();
      openLinkModal();
      return;
    }
    if (e.key === 'Escape') {
      closeAnnotateMenu();
      const linkModal = $('annotLinkModal');
      if (linkModal && linkModal.classList.contains('open')) {
        e.preventDefault();
        e.stopPropagation();
        linkModal.classList.remove('open');
        linkTargetAnchor = null;
        return;
      }
      const reviewDrawer = $('annotReviewDrawer');
      if (reviewDrawer && reviewDrawer.classList.contains('open')) {
        e.preventDefault();
        e.stopPropagation();
        reviewDrawer.classList.remove('open');
        return;
      }
      const palette = $('paletteModal');
      if (readerOpen && !(palette && palette.classList.contains('open'))) {
        e.preventDefault();
        e.stopPropagation();
        closeReaderMode();
      }
    }
  }, true);

  /* =================== WRAPPED CORE GLOBALS =================== */
  if (typeof window.clonePages === 'function') {
    const origClonePages = window.clonePages;
    window.clonePages = function (src) {
      const cloned = origClonePages.call(this, src);
      if (Array.isArray(src) && Array.isArray(cloned)) {
        for (let i = 0; i < cloned.length; i++) {
          if (!src[i]) continue;
          if (Array.isArray(src[i].stickyNotes)) {
            cloned[i].stickyNotes = src[i].stickyNotes.map(n => Object.assign({}, n));
          }
          if (Array.isArray(src[i].notes)) {
            cloned[i].notes = src[i].notes.map(n => Object.assign({}, n));
          }
          if (Array.isArray(src[i].shapes)) {
            cloned[i].shapes = src[i].shapes.map(s => Object.assign({}, s));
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
      renderAnnotationsOnEditorPages();
      renderReviewDrawer();
    };
  }

  if (typeof window.renderPresentSlide === 'function') {
    const origRenderPresentSlide = window.renderPresentSlide;
    window.renderPresentSlide = function () {
      origRenderPresentSlide.apply(this, arguments);
      const list = getPagesList();
      const idx = typeof presentIndex !== 'undefined' ? presentIndex : 0;
      const p = list[idx];
      const wrap = $('presentSlideWrap');
      const card = wrap ? wrap.querySelector('.doc-page') : null;
      if (!p || !card) return;
      if (Array.isArray(p.shapes)) {
        p.shapes.forEach(s => card.appendChild(createShapeElement(idx, s, false)));
      }
      getStickyNotes(p, false).forEach(n => card.appendChild(createNoteElement(idx, n, false)));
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

  if (typeof window.html2canvas === 'function') {
    const origHtml2Canvas = window.html2canvas;
    window.html2canvas = async function (targetEl) {
      const isPageCapture = !!(targetEl && targetEl.classList && targetEl.classList.contains('doc-page'));
      const had = document.body.classList.contains('kaakitham-capturing');
      if (isPageCapture) document.body.classList.add('kaakitham-capturing');
      try {
        return await origHtml2Canvas.apply(this, arguments);
      } finally {
        if (isPageCapture && !had) document.body.classList.remove('kaakitham-capturing');
      }
    };
  }

  /* =================== COMMAND PALETTE (Ctrl+K) =================== */
  const prevBuildPalette = window.buildPaletteCommands;
  window.buildPaletteCommands = function () {
    if (typeof prevBuildPalette === 'function') {
      prevBuildPalette.apply(this, arguments);
    }
    if (typeof paletteItems !== 'undefined' && Array.isArray(paletteItems)) {
      const commands = [
        { label: 'Add Sticky Note / Comment', kbd: '', run: addStickyNoteToActivePage },
        { label: 'Add Shape: Rectangle', kbd: '', run: () => addShapeToActivePage('rect') },
        { label: 'Add Shape: Circle', kbd: '', run: () => addShapeToActivePage('circle') },
        { label: 'Add Shape: Arrow', kbd: '', run: () => addShapeToActivePage('arrow') },
        { label: 'Add Shape: Line', kbd: '', run: () => addShapeToActivePage('line') },
        { label: 'Insert / Edit Link', kbd: 'Ctrl+Shift+K', run: openLinkModal },
        { label: 'Show / Hide Annotations', kbd: '', run: toggleAnnotationsVisibility },
        { label: 'Annotation Review Panel…', kbd: '', run: toggleReviewDrawer },
        { label: 'Export Annotations Summary (.md)', kbd: '', run: exportAnnotationsMarkdown },
        { label: 'Open Reader Mode (Single / Two-Page Spread)', kbd: '', run: openReaderMode }
      ];
      commands.forEach(cmd => {
        if (!paletteItems.some(item => item && item.label === cmd.label)) {
          paletteItems.push(cmd);
        }
      });
    }
  };

  function parseHexRgb01(hex, fallback) {
    const m = String(hex || '').trim().match(/^#?([0-9a-f]{6})$/i);
    if (!m) return fallback || { r: 0.31, g: 0.27, b: 0.9 };
    const n = parseInt(m[1], 16);
    return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
  }

  function drawAnnotationsOnPdfLibPage(pdfLibPage, pageObj, dims, boldFont, pdfLib) {
    if (!pdfLibPage || !pageObj || !pdfLib) return;
    const { rgb } = pdfLib;
    const size = typeof pdfLibPage.getSize === 'function' ? pdfLibPage.getSize() : { width: 595.28, height: 841.89 };
    const baseW = (dims && dims.width) || 794;
    const baseH = (dims && dims.height) || 1123;
    const sx = size.width / Math.max(1, baseW);
    const sy = size.height / Math.max(1, baseH);

    if (Array.isArray(pageObj.shapes)) {
      pageObj.shapes.forEach(sh => {
        if (!sh) return;
        const kind = sh.kind || 'rect';
        const isLinear = kind === 'line' || kind === 'arrow';
        const left = Math.max(0, Number(sh.left) || 0) * sx;
        const top = Math.max(0, Number(sh.top) || 0) * sy;
        const w = Math.max(24, Number(sh.width) || (isLinear ? 180 : 160)) * sx;
        const h = Math.max(isLinear ? 16 : 22, Number(sh.height) || (isLinear ? 28 : 100)) * sy;
        const y = size.height - top - h;
        const stroke = parseHexRgb01(sh.stroke || '#4f46e5');
        const col = rgb(stroke.r, stroke.g, stroke.b);
        const sw = Math.max(1.2, (Number(sh.strokeWidth) || 3) * Math.min(sx, sy));
        const hasFill = !isLinear && sh.fill && sh.fill !== 'transparent';

        if (kind === 'circle') {
          pdfLibPage.drawEllipse({
            x: left + w / 2,
            y: y + h / 2,
            xScale: Math.max(4, w / 2 - sw),
            yScale: Math.max(4, h / 2 - sw),
            borderColor: col,
            borderWidth: sw,
            color: hasFill ? col : undefined,
            opacity: hasFill ? 0.14 : undefined
          });
        } else if (kind === 'line' || kind === 'arrow') {
          const midY = y + h / 2;
          const pad = Math.min(8, sw * 2);
          const x1 = left + pad;
          const x2 = Math.max(x1 + 6, left + w - pad);
          const headLen = kind === 'arrow' ? Math.min(14, Math.max(7, sw * 3.5)) : 0;
          pdfLibPage.drawLine({
            start: { x: x1, y: midY },
            end: { x: Math.max(x1 + 2, x2 - headLen * 0.7), y: midY },
            thickness: sw,
            color: col
          });
          if (kind === 'arrow') {
            const hh = Math.max(3.5, headLen * 0.55);
            pdfLibPage.drawLine({ start: { x: x2 - headLen, y: midY + hh }, end: { x: x2, y: midY }, thickness: sw, color: col });
            pdfLibPage.drawLine({ start: { x: x2 - headLen, y: midY - hh }, end: { x: x2, y: midY }, thickness: sw, color: col });
          }
        } else {
          pdfLibPage.drawRectangle({
            x: left + sw,
            y: y + sw,
            width: Math.max(4, w - sw * 2),
            height: Math.max(4, h - sw * 2),
            borderColor: col,
            borderWidth: sw,
            color: hasFill ? col : undefined,
            opacity: hasFill ? 0.14 : undefined
          });
        }
      });
    }

    const notes = getStickyNotes(pageObj, false);
    notes.forEach((n, idx) => {
      if (!n) return;
      const pinSize = 18;
      const left = Math.max(0, Number(n.left) || 0) * sx;
      const top = Math.max(0, Number(n.top) || 0) * sy;
      const y = size.height - top - pinSize;
      const nc = parseHexRgb01(n.color || '#f59e0b', { r: 0.96, g: 0.62, b: 0.04 });
      pdfLibPage.drawRectangle({
        x: left,
        y,
        width: pinSize,
        height: pinSize,
        color: rgb(nc.r, nc.g, nc.b),
        borderColor: rgb(1, 1, 1),
        borderWidth: 1.5
      });
      if (boldFont) {
        pdfLibPage.drawText(String(idx + 1), {
          x: left + 5.5,
          y: y + 5,
          size: 9,
          font: boldFont,
          color: rgb(1, 1, 1)
        });
      }
    });
  }

  window.openReaderMode = openReaderMode;
  window.openLinkModal = openLinkModal;
  window.toggleAnnotationsVisibility = toggleAnnotationsVisibility;
  window.toggleKaakithamAnnotationReview = toggleReviewDrawer;
  window.refreshKaakithamAnnotationReview = renderReviewDrawer;
  window.exportKaakithamAnnotationsMarkdown = exportAnnotationsMarkdown;
  window.drawKaakithamAnnotationsOnPdfLibPage = drawAnnotationsOnPdfLibPage;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      mountRibbonAndSidebar();
      if (getPagesList().length > 0) renderAnnotationsOnEditorPages();
    });
  } else {
    mountRibbonAndSidebar();
    if (getPagesList().length > 0) renderAnnotationsOnEditorPages();
  }
})();
