/* Kaakitham Interactive Forms & PDF AcroForm Auto-Detect/Fill.
   Load AFTER kaakitham-stamps.js, before the closing body tag:
   <script src="kaakitham-forms.js"></script> */
(function () {
  const FORM_TYPES = [
    { kind: 'text', label: 'Text Field', ext: 'Input' },
    { kind: 'checkbox', label: 'Checkbox', ext: 'Check' },
    { kind: 'radio', label: 'Radio Group', ext: 'Radio' },
    { kind: 'select', label: 'Dropdown', ext: 'Select' },
    { kind: 'date', label: 'Date Field', ext: 'Date' }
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

  function makeFormId() {
    return typeof generateId === 'function'
      ? generateId()
      : 'frm_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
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
    '.kaakitham-pdf-bg{position:absolute;inset:0;width:100%;height:100%;object-fit:fill;pointer-events:none;user-select:none;z-index:1;}',
    '.kaakitham-form-item{position:absolute;box-sizing:border-box;z-index:23;cursor:move;user-select:none;-webkit-user-select:none;border-radius:6px;}',
    '.kaakitham-form-item.is-custom{background:rgba(255,255,255,0.94);border:1px solid #cbd5e1;padding:6px 8px;box-shadow:0 1px 3px rgba(15,23,42,0.08);display:flex;flex-direction:column;justify-content:center;gap:4px;}',
    '.kaakitham-form-item.is-pdf-acro{background:rgba(219,234,254,0.65);border:1px solid rgba(37,99,235,0.45);padding:1px 3px;display:flex;align-items:center;}',
    '.kaakitham-form-item:hover,.kaakitham-form-item:focus-within,.kaakitham-form-item.active-overlay{outline:1.5px dashed var(--brand);outline-offset:2px;}',
    '.kaakitham-form-label{font-size:11px;font-weight:600;color:#334155;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
    '.kaakitham-form-input{width:100%;box-sizing:border-box;border:1px solid #94a3b8;border-radius:4px;background:#ffffff;color:#0f172a;font-family:inherit;font-size:13px;padding:3px 6px;outline:none;cursor:text;}',
    '.kaakitham-form-input:focus{border-color:var(--brand);box-shadow:0 0 0 2px rgba(79,70,229,0.18);}',
    '.kaakitham-form-item.is-pdf-acro .kaakitham-form-input{height:100%;border:none;background:transparent;padding:0 2px;font-size:12px;}',
    '.kaakitham-form-check-row{display:flex;align-items:center;gap:7px;font-size:13px;color:#0f172a;cursor:pointer;}',
    '.kaakitham-form-check-row input{width:15px;height:15px;accent-color:var(--brand);cursor:pointer;flex-shrink:0;}',
    '.kaakitham-form-radio-list{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;}',
    '.kaakitham-form-radio-opt{display:inline-flex;align-items:center;gap:5px;font-size:12px;color:#0f172a;cursor:pointer;}',
    '.kaakitham-form-radio-opt input{accent-color:var(--brand);cursor:pointer;}',
    '.kaakitham-form-snapshot{display:none;width:100%;height:100%;color:#0f172a;font-family:inherit;font-size:13px;line-height:1.3;box-sizing:border-box;}',
    '.kaakitham-form-actions{position:absolute;top:-11px;right:-8px;display:flex;align-items:center;gap:3px;opacity:0;transition:opacity 0.12s ease;z-index:3;}',
    '.kaakitham-form-item:hover .kaakitham-form-actions,.kaakitham-form-item:focus-within .kaakitham-form-actions,.kaakitham-form-item.active-overlay .kaakitham-form-actions{opacity:1;}',
    '.kaakitham-form-act-btn{width:20px;height:20px;border-radius:999px;border:1px solid var(--border-strong);background:var(--bg-surface);color:var(--text-main);font-weight:700;font-size:11px;line-height:1;display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:var(--shadow-sm);}',
    '.kaakitham-form-act-btn.del{color:#ef4444;font-size:13px;}',
    '.kaakitham-form-resize{position:absolute;right:-6px;bottom:-6px;width:13px;height:13px;border-radius:3px;border:1.5px solid #ffffff;background:var(--brand);cursor:nwse-resize;opacity:0;transition:opacity 0.12s ease;box-shadow:var(--shadow-sm);z-index:3;}',
    '.kaakitham-form-item:hover .kaakitham-form-resize,.kaakitham-form-item:focus-within .kaakitham-form-resize,.kaakitham-form-item.active-overlay .kaakitham-form-resize{opacity:1;}',
    '.kaakitham-forms-menu{position:fixed;min-width:190px;background:var(--bg-surface);border:1px solid var(--border-strong);border-radius:var(--radius-md);box-shadow:var(--shadow-md);padding:5px;display:none;flex-direction:column;gap:2px;z-index:95;}',
    '.kaakitham-forms-menu.open{display:flex;}',
    'body.kaakitham-forms-capturing .kaakitham-export-hide{display:none!important;}',
    'body.kaakitham-forms-capturing .kaakitham-form-item{outline:none!important;}',
    'body.kaakitham-forms-capturing .kaakitham-form-item.is-pdf-acro{background:transparent!important;border-color:transparent!important;}',
    'body.kaakitham-forms-capturing .kaakitham-form-live{display:none!important;}',
    'body.kaakitham-forms-capturing .kaakitham-form-snapshot{display:flex!important;flex-direction:column;justify-content:center;gap:3px;}',
    '@media print{.kaakitham-export-hide{display:none!important;}.kaakitham-form-item{outline:none!important;}.kaakitham-form-item.is-pdf-acro{background:transparent!important;border-color:transparent!important;}.kaakitham-form-live{display:none!important;}.kaakitham-form-snapshot{display:flex!important;flex-direction:column;justify-content:center;gap:3px;}}'
  ].join('');
  document.head.appendChild(style);

  /* =================== SNAPSHOT MIRROR FOR EXPORT/PRINT =================== */
  function syncFormSnapshot(snapEl, itemData) {
    if (!snapEl) return;
    snapEl.innerHTML = '';

    if (itemData.kind === 'checkbox') {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;gap:6px;font-size:13px;';
      const box = document.createElement('span');
      box.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;border:1.5px solid #0f172a;border-radius:2px;font-size:11px;font-weight:800;line-height:1;background:#ffffff;color:#0f172a;flex-shrink:0;';
      box.textContent = itemData.checked ? '✓' : '';
      row.appendChild(box);
      if (!itemData.fromPdf && itemData.label) {
        const lbl = document.createElement('span');
        lbl.textContent = itemData.label;
        row.appendChild(lbl);
      }
      snapEl.appendChild(row);
      return;
    }

    if (itemData.kind === 'radio') {
      if (!itemData.fromPdf && itemData.label) {
        const lbl = document.createElement('div');
        lbl.className = 'kaakitham-form-label';
        lbl.textContent = itemData.label;
        snapEl.appendChild(lbl);
      }
      const list = document.createElement('div');
      list.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;';
      const opts = Array.isArray(itemData.options) && itemData.options.length ? itemData.options : ['Option 1', 'Option 2'];
      opts.forEach(opt => {
        const row = document.createElement('span');
        row.style.cssText = 'display:inline-flex;align-items:center;gap:4px;font-size:12px;';
        const dot = document.createElement('span');
        const active = itemData.value === opt;
        dot.style.cssText = `display:inline-flex;align-items:center;justify-content:center;width:12px;height:12px;border-radius:999px;border:1.5px solid #0f172a;background:#fff;flex-shrink:0;`;
        if (active) {
          const inner = document.createElement('span');
          inner.style.cssText = 'width:6px;height:6px;border-radius:999px;background:#0f172a;';
          dot.appendChild(inner);
        }
        row.appendChild(dot);
        if (!itemData.fromPdf || opts.length > 1) {
          const txt = document.createElement('span');
          txt.textContent = opt;
          row.appendChild(txt);
        }
        list.appendChild(row);
      });
      snapEl.appendChild(list);
      return;
    }

    if (!itemData.fromPdf && itemData.label) {
      const lbl = document.createElement('div');
      lbl.className = 'kaakitham-form-label';
      lbl.textContent = itemData.label;
      snapEl.appendChild(lbl);
    }
    const valBox = document.createElement('div');
    valBox.style.cssText = itemData.fromPdf
      ? 'font-size:12px;color:#0f172a;padding:0 2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;'
      : 'font-size:13px;color:#0f172a;background:#fff;border:1px solid #94a3b8;border-radius:4px;padding:3px 6px;min-height:24px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
    const displayVal = itemData.value || (itemData.fromPdf ? '' : (itemData.placeholder || ''));
    if (!itemData.value && !itemData.fromPdf) valBox.style.color = '#94a3b8';
    valBox.textContent = displayVal;
    snapEl.appendChild(valBox);
  }

  /* =================== RENDER FORM OVERLAYS =================== */
  let formInputHistoryTimer = null;
  function scheduleFormHistory() {
    clearTimeout(formInputHistoryTimer);
    formInputHistoryTimer = setTimeout(() => {
      if (typeof pushHistorySnapshot === 'function') pushHistorySnapshot();
    }, 350);
  }

  function createFormElement(pageIdx, itemData) {
    const el = document.createElement('div');
    el.className = `kaakitham-form-item ${itemData.fromPdf ? 'is-pdf-acro' : 'is-custom'}`;
    el.dataset.formId = itemData.id;
    el.dataset.kind = itemData.kind;

    const left = Math.max(0, Number(itemData.left) || 0);
    const top = Math.max(0, Number(itemData.top) || 0);
    const width = Math.max(itemData.fromPdf ? 14 : 90, Number(itemData.width) || 220);
    const height = Math.max(itemData.fromPdf ? 14 : 36, Number(itemData.height) || 56);

    el.style.left = left + 'px';
    el.style.top = top + 'px';
    el.style.width = width + 'px';
    el.style.height = height + 'px';

    const liveWrap = document.createElement('div');
    liveWrap.className = 'kaakitham-form-live';
    liveWrap.style.cssText = 'width:100%;display:flex;flex-direction:column;gap:3px;';

    const snapEl = document.createElement('div');
    snapEl.className = 'kaakitham-form-snapshot';

    if (itemData.kind === 'text' || itemData.kind === 'date') {
      if (!itemData.fromPdf && itemData.label) {
        const lbl = document.createElement('label');
        lbl.className = 'kaakitham-form-label';
        lbl.textContent = itemData.label;
        liveWrap.appendChild(lbl);
      }
      const inp = document.createElement('input');
      inp.type = itemData.kind === 'date' ? 'date' : 'text';
      inp.className = 'kaakitham-form-input';
      if (itemData.kind === 'text') inp.placeholder = itemData.placeholder || 'Type here...';
      inp.value = itemData.value || '';
      inp.setAttribute('value', inp.value);
      inp.addEventListener('input', () => {
        itemData.value = inp.value;
        inp.setAttribute('value', inp.value);
        syncFormSnapshot(snapEl, itemData);
        scheduleFormHistory();
        scheduleAutosave();
      });
      inp.addEventListener('change', () => {
        clearTimeout(formInputHistoryTimer);
        itemData.value = inp.value;
        inp.setAttribute('value', inp.value);
        syncFormSnapshot(snapEl, itemData);
        pushHistorySnapshot();
        scheduleAutosave();
      });
      liveWrap.appendChild(inp);
    } else if (itemData.kind === 'checkbox') {
      const row = document.createElement('label');
      row.className = 'kaakitham-form-check-row';
      if (itemData.fromPdf) row.style.justifyContent = 'center';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = !!itemData.checked;
      if (cb.checked) cb.setAttribute('checked', '');
      cb.addEventListener('change', () => {
        itemData.checked = cb.checked;
        if (cb.checked) cb.setAttribute('checked', '');
        else cb.removeAttribute('checked');
        syncFormSnapshot(snapEl, itemData);
        pushHistorySnapshot();
        scheduleAutosave();
      });
      row.appendChild(cb);
      if (!itemData.fromPdf) {
        const span = document.createElement('span');
        span.textContent = itemData.label || 'Check option';
        row.appendChild(span);
      }
      liveWrap.appendChild(row);
    } else if (itemData.kind === 'radio') {
      if (!itemData.fromPdf && itemData.label) {
        const lbl = document.createElement('div');
        lbl.className = 'kaakitham-form-label';
        lbl.textContent = itemData.label;
        liveWrap.appendChild(lbl);
      }
      const list = document.createElement('div');
      list.className = 'kaakitham-form-radio-list';
      const opts = Array.isArray(itemData.options) && itemData.options.length ? itemData.options : ['Option 1', 'Option 2'];
      const grpName = itemData.groupName || (`kaakitham_radio_${itemData.id}`);
      opts.forEach(opt => {
        const lbl = document.createElement('label');
        lbl.className = 'kaakitham-form-radio-opt';
        const rad = document.createElement('input');
        rad.type = 'radio';
        rad.name = grpName;
        rad.value = opt;
        rad.checked = itemData.value === opt;
        rad.addEventListener('change', () => {
          if (rad.checked) {
            itemData.value = opt;
            if (itemData.fromPdf && pages[pageIdx] && Array.isArray(pages[pageIdx].forms)) {
              const card = el.closest('.doc-page');
              pages[pageIdx].forms.forEach(other => {
                if (other !== itemData && other.kind === 'radio' && other.groupName === grpName) {
                  other.value = opt;
                  if (card) {
                    const otherEl = card.querySelector(`.kaakitham-form-item[data-form-id="${other.id}"]`);
                    const otherSnap = otherEl ? otherEl.querySelector('.kaakitham-form-snapshot') : null;
                    if (otherSnap) syncFormSnapshot(otherSnap, other);
                  }
                }
              });
            }
            syncFormSnapshot(snapEl, itemData);
            pushHistorySnapshot();
            scheduleAutosave();
          }
        });
        lbl.appendChild(rad);
        if (!itemData.fromPdf || opts.length > 1) {
          const span = document.createElement('span');
          span.textContent = opt;
          lbl.appendChild(span);
        }
        list.appendChild(lbl);
      });
      liveWrap.appendChild(list);
    } else if (itemData.kind === 'select') {
      if (!itemData.fromPdf && itemData.label) {
        const lbl = document.createElement('label');
        lbl.className = 'kaakitham-form-label';
        lbl.textContent = itemData.label;
        liveWrap.appendChild(lbl);
      }
      const sel = document.createElement('select');
      sel.className = 'kaakitham-form-input';
      const opts = Array.isArray(itemData.options) && itemData.options.length
        ? itemData.options
        : ['Option A', 'Option B', 'Option C'];
      if (itemData.value === '') {
        const blankOpt = document.createElement('option');
        blankOpt.value = '';
        blankOpt.textContent = '— Select —';
        blankOpt.selected = true;
        sel.appendChild(blankOpt);
      }
      opts.forEach(opt => {
        const o = document.createElement('option');
        o.value = opt;
        o.textContent = opt;
        if (itemData.value === opt) o.selected = true;
        sel.appendChild(o);
      });
      if (itemData.value === undefined && opts.length) itemData.value = sel.value;
      sel.addEventListener('change', () => {
        itemData.value = sel.value;
        syncFormSnapshot(snapEl, itemData);
        pushHistorySnapshot();
        scheduleAutosave();
      });
      liveWrap.appendChild(sel);
    }

    syncFormSnapshot(snapEl, itemData);
    el.appendChild(liveWrap);
    el.appendChild(snapEl);

    // Hover/Focus Action Buttons
    const actions = document.createElement('div');
    actions.className = 'kaakitham-form-actions kaakitham-export-hide';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'kaakitham-form-act-btn';
    editBtn.textContent = '✎';
    editBtn.title = 'Edit field properties';
    editBtn.setAttribute('aria-label', 'Edit field properties');
    editBtn.addEventListener('mousedown', e => e.stopPropagation());
    editBtn.addEventListener('click', e => {
      e.stopPropagation();
      openFormConfigModal(pageIdx, itemData);
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'kaakitham-form-act-btn del';
    delBtn.textContent = '×';
    delBtn.title = 'Delete field';
    delBtn.setAttribute('aria-label', 'Delete field');
    delBtn.addEventListener('mousedown', e => e.stopPropagation());
    delBtn.addEventListener('click', e => {
      e.stopPropagation();
      const pageObj = pages[pageIdx];
      if (pageObj && Array.isArray(pageObj.forms)) {
        pageObj.forms = pageObj.forms.filter(f => f.id !== itemData.id);
        el.remove();
        pushHistorySnapshot();
        scheduleAutosave();
      }
    });

    actions.appendChild(editBtn);
    actions.appendChild(delBtn);

    const resizeHandle = document.createElement('div');
    resizeHandle.className = 'kaakitham-form-resize kaakitham-export-hide';
    resizeHandle.title = 'Resize field';

    el.appendChild(actions);
    el.appendChild(resizeHandle);

    // Dragging (only when not interacting with form inputs/buttons)
    el.addEventListener('mousedown', e => {
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'OPTION' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
      if (e.target.closest('label.kaakitham-form-check-row') || e.target.closest('label.kaakitham-form-radio-opt')) return;
      if (e.target === resizeHandle || e.target.closest('.kaakitham-form-actions')) return;

      e.preventDefault();
      e.stopPropagation();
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
      const minW = itemData.fromPdf ? 16 : 90;
      const minH = itemData.fromPdf ? 16 : 36;
      const rot = normalizeRotation(pages[pageIdx] && pages[pageIdx].rotation);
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

    return el;
  }

  function renderFormsOnEditorPages() {
    const cards = document.querySelectorAll('#pagesWrapper .doc-page');
    cards.forEach((card, idx) => {
      card.querySelectorAll('.kaakitham-pdf-bg, .kaakitham-form-item').forEach(n => n.remove());
      const p = pages[idx];
      if (!p) return;

      if (p.pdfBg) {
        const bgImg = document.createElement('img');
        bgImg.className = 'kaakitham-pdf-bg';
        bgImg.src = p.pdfBg;
        bgImg.alt = '';
        card.insertBefore(bgImg, card.firstChild);
        if (p.pdfBgWidth) {
          card.style.width = p.pdfBgWidth + 'px';
        }
        if (p.pdfBgHeight) {
          card.style.minHeight = p.pdfBgHeight + 'px';
          card.style.height = p.pdfBgHeight + 'px';
        }
      }

      if (Array.isArray(p.forms)) {
        p.forms.forEach(item => {
          card.appendChild(createFormElement(idx, item));
        });
      }
    });
  }

  /* =================== ADD FORM FIELD =================== */
  function addFormField(kind) {
    if (!needDoc()) return;
    const p = pages[activePageIndex];
    if (!p) return;
    if (!Array.isArray(p.forms)) p.forms = [];
    const offset = (p.forms.length % 6) * 24;
    const id = makeFormId();

    const presets = {
      text: { label: 'Text Field', placeholder: 'Enter text...', value: '', width: 240, height: 60 },
      checkbox: { label: 'I agree to the terms', checked: false, width: 210, height: 38 },
      radio: { label: 'Choose an option', options: ['Option 1', 'Option 2', 'Option 3'], value: 'Option 1', groupName: 'grp_' + id, width: 270, height: 64 },
      select: { label: 'Select Option', options: ['Option A', 'Option B', 'Option C'], value: 'Option A', width: 230, height: 60 },
      date: { label: 'Date', value: '', width: 190, height: 60 }
    };

    const spec = presets[kind] || presets.text;
    const item = Object.assign({
      id,
      kind,
      left: 80 + offset,
      top: 110 + offset,
      fromPdf: false
    }, spec);

    p.forms.push(item);
    const cards = document.querySelectorAll('#pagesWrapper .doc-page');
    if (cards[activePageIndex]) {
      cards[activePageIndex].appendChild(createFormElement(activePageIndex, item));
    }
    pushHistorySnapshot();
    scheduleAutosave();
    if (typeof showToast === 'function') showToast(`Added ${spec.label || kind}`);
  }

  /* =================== CONFIGURE FORM FIELD MODAL =================== */
  let editingTarget = null;
  function ensureFormConfigModal() {
    if ($('formConfigModal')) return;
    const m = document.createElement('div');
    m.className = 'modal-backdrop';
    m.id = 'formConfigModal';
    m.setAttribute('role', 'dialog');
    m.setAttribute('aria-modal', 'true');
    m.setAttribute('aria-label', 'Edit Form Field');
    m.innerHTML =
      '<div class="modal-card">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;">' +
      '<strong>Edit Form Field</strong>' +
      '<button class="tool-btn" id="fcClose" aria-label="Close">✕</button>' +
      '</div>' +
      '<div style="display:flex;flex-direction:column;gap:5px;">' +
      '<label style="font-size:0.78rem;font-weight:600;color:var(--text-secondary);" for="fcLabel">Field Label</label>' +
      '<input type="text" class="input-sm" id="fcLabel" style="width:100%;" />' +
      '</div>' +
      '<div id="fcPlaceholderWrap" style="display:flex;flex-direction:column;gap:5px;">' +
      '<label style="font-size:0.78rem;font-weight:600;color:var(--text-secondary);" for="fcPlaceholder">Placeholder</label>' +
      '<input type="text" class="input-sm" id="fcPlaceholder" style="width:100%;" />' +
      '</div>' +
      '<div id="fcOptionsWrap" style="display:none;flex-direction:column;gap:5px;">' +
      '<label style="font-size:0.78rem;font-weight:600;color:var(--text-secondary);" for="fcOptions">Options (comma-separated)</label>' +
      '<input type="text" class="input-sm" id="fcOptions" placeholder="Option 1, Option 2, Option 3" style="width:100%;" />' +
      '</div>' +
      '<div style="display:flex;justify-content:flex-end;gap:8px;">' +
      '<button class="btn" id="fcCancel">Cancel</button>' +
      '<button class="btn btn-primary" id="fcSave">Save</button>' +
      '</div>' +
      '</div>';
    document.body.appendChild(m);

    const close = () => { m.classList.remove('open'); editingTarget = null; };
    $('fcClose').onclick = close;
    $('fcCancel').onclick = close;
    m.addEventListener('click', e => { if (e.target === m) close(); });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && m.classList.contains('open')) close();
    });

    $('fcSave').onclick = () => {
      if (!editingTarget) return close();
      const { itemData } = editingTarget;
      itemData.label = $('fcLabel').value.trim();
      if (itemData.kind === 'text') {
        itemData.placeholder = $('fcPlaceholder').value;
      }
      if (itemData.kind === 'radio' || itemData.kind === 'select') {
        const opts = $('fcOptions').value.split(',').map(s => s.trim()).filter(Boolean);
        if (opts.length) {
          itemData.options = opts;
          if (!opts.includes(itemData.value)) itemData.value = opts[0];
        }
      }
      renderPages();
      pushHistorySnapshot();
      scheduleAutosave();
      close();
    };
  }

  function openFormConfigModal(pageIdx, itemData) {
    ensureFormConfigModal();
    editingTarget = { pageIdx, itemData };
    $('fcLabel').value = itemData.label || '';
    $('fcPlaceholderWrap').style.display = itemData.kind === 'text' ? 'flex' : 'none';
    $('fcPlaceholder').value = itemData.placeholder || '';
    const hasOpts = itemData.kind === 'radio' || itemData.kind === 'select';
    $('fcOptionsWrap').style.display = hasOpts ? 'flex' : 'none';
    $('fcOptions').value = Array.isArray(itemData.options) ? itemData.options.join(', ') : '';
    $('formConfigModal').classList.add('open');
    $('fcLabel').focus();
  }

  /* =================== AUTO-DETECT / FILL PDF FORMS =================== */
  function toViewportBox(viewport, rect) {
    let vr;
    if (typeof viewport.convertToViewportRectangle === 'function') {
      vr = viewport.convertToViewportRectangle(rect);
    } else {
      vr = pdfjsLib.Util.transform(viewport.transform, rect);
    }
    const left = Math.min(vr[0], vr[2]);
    const top = Math.min(vr[1], vr[3]);
    const width = Math.abs(vr[2] - vr[0]);
    const height = Math.abs(vr[3] - vr[1]);
    return {
      left: Math.max(0, Math.round(left)),
      top: Math.max(0, Math.round(top)),
      width: Math.max(16, Math.round(width)),
      height: Math.max(16, Math.round(height))
    };
  }

  async function detectAndLoadPdfForms(file) {
    if (!file) return;
    if (typeof pdfjsLib === 'undefined') {
      if (typeof showToast === 'function') showToast('PDF.js library unavailable');
      return;
    }
    if (typeof showToast === 'function') showToast(`Detecting PDF form fields in ${file.name}...`);

    let pdf = null;
    try {
      const nextDocId = makeFormId();
      const buf = await file.arrayBuffer();
      const rawBytes = new Uint8Array(buf);
      if (typeof window.__ktRegisterPdfSource === 'function') {
        window.__ktRegisterPdfSource(nextDocId, rawBytes);
      }
      pdf = await pdfjsLib.getDocument({ data: rawBytes.slice() }).promise;
      const newPages = [];
      let totalFields = 0;

      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const baseVp = page.getViewport({ scale: 1 });
        const isLandscape = baseVp.width > baseVp.height;
        const targetW = isLandscape ? 1123 : 794;
        const cssScale = targetW / Math.max(1, baseVp.width);
        const cssVp = page.getViewport({ scale: cssScale });
        const renderScale = cssScale * 1.5;
        const renderVp = page.getViewport({ scale: renderScale });

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(renderVp.width));
        canvas.height = Math.max(1, Math.round(renderVp.height));
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: renderVp }).promise;
        const bgDataUrl = canvas.toDataURL('image/png');
        canvas.width = 0;
        canvas.height = 0;

        const annots = await page.getAnnotations();
        const forms = [];

        (annots || []).forEach(annot => {
          if (!annot || annot.subtype !== 'Widget' || !Array.isArray(annot.rect)) return;
          if (annot.pushButton) return;

          const box = toViewportBox(cssVp, annot.rect);
          const id = makeFormId();
          const fName = annot.fieldName || annot.alternativeText || '';

          if (annot.fieldType === 'Tx') {
            forms.push({
              id,
              kind: 'text',
              label: fName,
              placeholder: annot.alternativeText || annot.fieldName || '',
              value: annot.fieldValue ? String(annot.fieldValue) : '',
              left: box.left,
              top: box.top,
              width: box.width,
              height: box.height,
              fromPdf: true
            });
            totalFields++;
          } else if (annot.fieldType === 'Btn') {
            if (annot.radioButton) {
              const optVal = annot.buttonValue || `Option_${forms.length + 1}`;
              forms.push({
                id,
                kind: 'radio',
                label: fName,
                options: [optVal],
                value: (annot.fieldValue && annot.fieldValue !== 'Off' && annot.fieldValue === optVal) ? optVal : '',
                groupName: fName ? `pdf_rad_${fName}` : `pdf_rad_${id}`,
                left: box.left,
                top: box.top,
                width: box.width,
                height: box.height,
                fromPdf: true
              });
              totalFields++;
            } else {
              const checked = !!(annot.fieldValue && annot.fieldValue !== 'Off');
              forms.push({
                id,
                kind: 'checkbox',
                label: fName,
                checked,
                left: box.left,
                top: box.top,
                width: box.width,
                height: box.height,
                fromPdf: true
              });
              totalFields++;
            }
          } else if (annot.fieldType === 'Ch') {
            const opts = Array.isArray(annot.options)
              ? annot.options.map(o => (typeof o === 'object' && o !== null ? String(o.displayValue || o.exportValue || '') : String(o || ''))).filter(Boolean)
              : [];
            const val = Array.isArray(annot.fieldValue) ? (annot.fieldValue[0] || '') : (annot.fieldValue || '');
            forms.push({
              id,
              kind: 'select',
              label: fName,
              options: opts.length ? opts : [val || 'Option 1'],
              value: val || (opts[0] || ''),
              left: box.left,
              top: box.top,
              width: box.width,
              height: box.height,
              fromPdf: true
            });
            totalFields++;
          }
        });

        newPages.push({
          html: '',
          isSlide: false,
          theme: 'clean',
          drawing: null,
          boxes: [],
          pdfBg: bgDataUrl,
          pdfBgWidth: Math.round(cssVp.width),
          pdfBgHeight: Math.round(cssVp.height),
          sourceDocId: nextDocId,
          sourcePageIndex: i - 1,
          pageSetup: {
            size: 'A4',
            orientation: isLandscape ? 'landscape' : 'portrait'
          },
          forms
        });
      }

      if (typeof flushAutosave === 'function') flushAutosave();
      currentDocId = nextDocId;
      docMode = 'pdf';
      pages = newPages;
      activePageIndex = 0;
      if ($('docTitle')) $('docTitle').value = file.name.replace(/\.[^/.]+$/, '');
      setViewMode('editor');
      setEditRibbon(true);
      renderPages();
      if (typeof autoFitOnNarrowViewport === 'function') autoFitOnNarrowViewport();
      if (typeof resetHistory === 'function') resetHistory();
      scheduleAutosave();

      if (totalFields > 0) {
        showToast(`Detected ${totalFields} fillable field(s) across ${newPages.length} page(s)`);
      } else {
        showToast(`Loaded ${newPages.length} PDF page(s) (0 AcroForm widgets — use Forms ▾ to add fields)`);
      }
    } catch (err) {
      console.error(err);
      if (typeof showToast === 'function') showToast('Failed to inspect PDF form fields');
    } finally {
      if (pdf && typeof pdf.destroy === 'function') {
        await pdf.destroy().catch(() => {});
      }
    }
  }

  function triggerDetectPdfForms() {
    if (typeof closeAllDrawers === 'function') closeAllDrawers();
    let input = $('pdfFormsFileInput');
    if (!input) {
      input = document.createElement('input');
      input.type = 'file';
      input.id = 'pdfFormsFileInput';
      input.accept = '.pdf,application/pdf';
      input.hidden = true;
      document.body.appendChild(input);
      input.addEventListener('change', e => {
        const f = e.target.files && e.target.files[0];
        e.target.value = '';
        if (f) detectAndLoadPdfForms(f);
      });
    }
    input.click();
  }

  /* =================== EDIT RIBBON & RIGHT SIDEBAR UI =================== */
  let formsMenu = null;
  let formsBtn = null;

  function closeFormsMenu() {
    if (formsMenu) formsMenu.classList.remove('open');
  }

  function ensureFormsMenu() {
    if (formsMenu) return formsMenu;
    formsMenu = document.createElement('div');
    formsMenu.className = 'kaakitham-forms-menu';
    formsMenu.id = 'formsDropdownMenu';
    formsMenu.setAttribute('role', 'menu');

    FORM_TYPES.forEach(ft => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'dropdown-item';
      item.setAttribute('role', 'menuitem');
      item.innerHTML = `<span>${ft.label}</span><span class="dropdown-ext">${ft.ext}</span>`;
      item.addEventListener('mousedown', e => e.preventDefault());
      item.addEventListener('click', () => {
        closeFormsMenu();
        addFormField(ft.kind);
      });
      formsMenu.appendChild(item);
    });

    document.body.appendChild(formsMenu);
    return formsMenu;
  }

  function toggleFormsMenu(e) {
    if (e) e.stopPropagation();
    const menu = ensureFormsMenu();
    const willOpen = !menu.classList.contains('open');
    if (!willOpen) {
      closeFormsMenu();
      return;
    }
    if (formsBtn) {
      const rect = formsBtn.getBoundingClientRect();
      menu.style.top = Math.round(rect.bottom + 4) + 'px';
      menu.style.left = Math.min(window.innerWidth - 205, Math.max(8, Math.round(rect.left))) + 'px';
    }
    menu.classList.add('open');
  }

  document.addEventListener('click', e => {
    if (formsMenu && formsMenu.classList.contains('open')) {
      if (!formsMenu.contains(e.target) && (!formsBtn || !formsBtn.contains(e.target))) {
        closeFormsMenu();
      }
    }
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeFormsMenu();
  });
  window.addEventListener('resize', closeFormsMenu);

  const ribbon = $('editRibbon');
  if (ribbon) {
    const sep = document.createElement('div');
    sep.className = 'ribbon-sep';

    formsBtn = document.createElement('button');
    formsBtn.type = 'button';
    formsBtn.className = 'tool-btn';
    formsBtn.id = 'formsMenuBtn';
    formsBtn.title = 'Insert Interactive Form Field';
    formsBtn.setAttribute('onmousedown', 'event.preventDefault()');
    formsBtn.innerHTML = 'Forms ▾';
    formsBtn.addEventListener('click', toggleFormsMenu);

    const slideBar = $('slideThemeBar');
    if (slideBar && slideBar.parentElement === ribbon) {
      ribbon.insertBefore(sep, slideBar);
      ribbon.insertBefore(formsBtn, slideBar);
    } else {
      ribbon.appendChild(sep);
      ribbon.appendChild(formsBtn);
    }
    ribbon.addEventListener('scroll', closeFormsMenu);
  }

  function escapeXml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function downloadFormBlob(blob, filename) {
    if (typeof triggerBlobDownload === 'function') {
      triggerBlobDownload(blob, filename);
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function getSafeFormTitle() {
    const rawTitle = ($('docTitle') && $('docTitle').value ? $('docTitle').value : '').trim() || 'Kaakitham';
    return { rawTitle, safeTitle: rawTitle.replace(/[\\/:*?"<>|]/g, '_') };
  }

  function exportFormDataJson() {
    if (!Array.isArray(pages) || pages.length === 0) {
      if (typeof showToast === 'function') showToast('Create or open a document first');
      return;
    }
    const fields = [];
    pages.forEach((p, pageIdx) => {
      if (!p || !Array.isArray(p.forms)) return;
      p.forms.forEach(f => {
        if (!f) return;
        const entry = {
          page: pageIdx + 1,
          id: f.id || '',
          kind: f.kind || 'text',
          label: f.label || f.placeholder || f.kind || 'field',
          value: f.kind === 'checkbox' ? !!f.checked : (f.value ?? ''),
          fromPdf: !!f.fromPdf
        };
        if (f.groupName) entry.groupName = f.groupName;
        if (Array.isArray(f.options)) entry.options = f.options.slice();
        fields.push(entry);
      });
    });

    if (fields.length === 0) {
      if (typeof showToast === 'function') showToast('No interactive form fields to export');
      return;
    }

    const { rawTitle, safeTitle } = getSafeFormTitle();
    const payload = {
      documentTitle: rawTitle,
      exportedAt: new Date().toISOString(),
      totalFields: fields.length,
      fields
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    downloadFormBlob(blob, `${safeTitle}_form_data.json`);
    if (typeof showToast === 'function') showToast(`Exported ${fields.length} form field(s) (.json)`);
  }

  function exportFormDataXfdf() {
    if (!Array.isArray(pages) || pages.length === 0) {
      if (typeof showToast === 'function') showToast('Create or open a document first');
      return;
    }
    const entries = [];
    const seenRadioGroups = new Set();

    pages.forEach((p, pageIdx) => {
      if (!p || !Array.isArray(p.forms)) return;
      p.forms.forEach(f => {
        if (!f) return;
        const name = String(f.label || f.id || `${f.kind || 'field'}_${pageIdx + 1}`).trim();
        if (!name) return;
        if (f.kind === 'radio' && f.fromPdf && f.groupName) {
          const key = `${pageIdx}:${f.groupName}`;
          if (seenRadioGroups.has(key)) return;
          seenRadioGroups.add(key);
        }
        const val = f.kind === 'checkbox' ? (f.checked ? 'Yes' : 'Off') : String(f.value ?? '');
        entries.push({ name, val });
      });
    });

    if (entries.length === 0) {
      if (typeof showToast === 'function') showToast('No interactive form fields to export');
      return;
    }

    const { safeTitle } = getSafeFormTitle();
    const fieldsXml = entries.map(e =>
      `    <field name="${escapeXml(e.name)}">\n      <value>${escapeXml(e.val)}</value>\n    </field>`
    ).join('\n');
    const xfdf = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<xfdf xmlns="http://ns.adobe.com/xfdf/" xml:space="preserve">',
      `  <f href="${escapeXml(safeTitle)}.pdf"/>`,
      '  <fields>',
      fieldsXml,
      '  </fields>',
      '</xfdf>'
    ].join('\n');
    const blob = new Blob([xfdf], { type: 'application/vnd.adobe.xfdf+xml;charset=utf-8' });
    downloadFormBlob(blob, `${safeTitle}_form_data.xfdf`);
    if (typeof showToast === 'function') showToast(`Exported ${entries.length} form field(s) (.xfdf)`);
  }

  function applyImportedFormValues(records) {
    if (!Array.isArray(pages) || pages.length === 0) {
      if (typeof showToast === 'function') showToast('Open a document with form fields first');
      return 0;
    }
    const allFields = [];
    pages.forEach((p, pageIdx) => {
      if (!p || !Array.isArray(p.forms)) return;
      p.forms.forEach(f => {
        if (f) allFields.push({ pageIdx, field: f });
      });
    });
    if (!allFields.length) return 0;

    const updatedSet = new Set();
    const isTruthy = v => v === true || /^(true|yes|on|1|checked)$/i.test(String(v ?? '').trim());

    records.forEach(rec => {
      if (!rec) return;
      const recId = rec.id ? String(rec.id).trim() : '';
      const recName = String(rec.label || rec.name || '').trim().toLowerCase();
      const recPage = Number(rec.page);
      const matches = allFields.filter(({ pageIdx, field }) => {
        if (recId && field.id === recId) return true;
        const lbl = String(field.label || field.placeholder || '').trim().toLowerCase();
        const grp = String(field.groupName || '').trim().toLowerCase();
        const nameMatch = recName && (lbl === recName || grp === recName || `pdf_rad_${recName}` === grp);
        if (!nameMatch) return false;
        return !Number.isFinite(recPage) || recPage <= 0 || pageIdx + 1 === recPage;
      });

      matches.forEach(({ pageIdx, field }) => {
        if (field.kind === 'checkbox') {
          field.checked = isTruthy(rec.value);
          updatedSet.add(field);
        } else {
          const nextVal = rec.value === null || rec.value === undefined ? '' : String(rec.value);
          field.value = nextVal;
          updatedSet.add(field);
          if (field.kind === 'radio' && field.fromPdf && field.groupName && pages[pageIdx] && Array.isArray(pages[pageIdx].forms)) {
            pages[pageIdx].forms.forEach(other => {
              if (other && other.kind === 'radio' && other.groupName === field.groupName) {
                other.value = nextVal;
                updatedSet.add(other);
              }
            });
          } else if (field.kind === 'select' && nextVal && Array.isArray(field.options) && !field.options.includes(nextVal)) {
            field.options.push(nextVal);
          }
        }
      });
    });

    if (updatedSet.size > 0) {
      if (typeof renderPages === 'function') renderPages();
      if (typeof pushHistorySnapshot === 'function') pushHistorySnapshot();
      if (typeof scheduleAutosave === 'function') scheduleAutosave();
    }
    return updatedSet.size;
  }

  function parseXfdfFields(xmlText) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(String(xmlText || ''), 'application/xml');
    if (doc.getElementsByTagName('parsererror').length > 0) {
      throw new Error('Invalid XFDF XML file');
    }
    const out = [];
    function walk(node, prefix) {
      Array.from(node.children || []).forEach(child => {
        if (child.localName !== 'field') return;
        const name = (child.getAttribute('name') || '').trim();
        const fullName = prefix && name ? `${prefix}.${name}` : (name || prefix);
        const childFields = Array.from(child.children).filter(c => c.localName === 'field');
        const valueNodes = Array.from(child.children).filter(c => c.localName === 'value');
        if (valueNodes.length > 0 && fullName) {
          out.push({ name: fullName, value: valueNodes[0].textContent || '' });
        }
        if (childFields.length > 0) {
          walk(child, fullName);
        }
      });
    }
    const fieldsRoot = doc.getElementsByTagName('fields')[0] || doc.documentElement;
    if (fieldsRoot) walk(fieldsRoot, '');
    return out;
  }

  async function importFormDataFile(file) {
    if (!file) return;
    if (!Array.isArray(pages) || pages.length === 0) {
      if (typeof showToast === 'function') showToast('Create or open a document first');
      return;
    }
    try {
      const text = await file.text();
      const lower = file.name.toLowerCase();
      let records = [];
      if (lower.endsWith('.xfdf') || lower.endsWith('.xml') || text.trim().startsWith('<')) {
        records = parseXfdfFields(text);
      } else {
        const parsed = JSON.parse(text);
        if (parsed && Array.isArray(parsed.fields)) {
          records = parsed.fields;
        } else if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          records = Object.entries(parsed).map(([name, value]) => ({ name, value }));
        } else if (Array.isArray(parsed)) {
          records = parsed;
        }
      }
      if (!records.length) {
        if (typeof showToast === 'function') showToast('No form entries found in file');
        return;
      }
      const count = applyImportedFormValues(records);
      if (count > 0) {
        if (typeof showToast === 'function') showToast(`Imported values into ${count} form field(s)`);
      } else {
        if (typeof showToast === 'function') showToast('No matching form fields found on current document');
      }
    } catch (err) {
      console.error('[Kaakitham Forms Import]', err);
      if (typeof showToast === 'function') showToast(err && err.message ? err.message : 'Failed to import form data');
    }
  }

  function triggerImportFormData() {
    if (!Array.isArray(pages) || pages.length === 0) {
      if (typeof showToast === 'function') showToast('Create or open a document first');
      return;
    }
    if (typeof closeAllDrawers === 'function') closeAllDrawers();
    let input = $('formsImportDataInput');
    if (!input) {
      input = document.createElement('input');
      input.type = 'file';
      input.id = 'formsImportDataInput';
      input.accept = '.json,.xfdf,.xml,application/json,application/xml';
      input.hidden = true;
      document.body.appendChild(input);
      input.addEventListener('change', e => {
        const f = e.target.files && e.target.files[0];
        e.target.value = '';
        if (f) importFormDataFile(f);
      });
    }
    input.click();
  }

  function clearFormValues() {
    if (!Array.isArray(pages) || pages.length === 0) {
      if (typeof showToast === 'function') showToast('Create or open a document first');
      return;
    }
    let clearedCount = 0;
    pages.forEach(p => {
      if (!p || !Array.isArray(p.forms)) return;
      p.forms.forEach(f => {
        if (!f) return;
        if (f.kind === 'checkbox') {
          f.checked = false;
        } else {
          f.value = '';
        }
        clearedCount++;
      });
    });

    if (clearedCount === 0) {
      if (typeof showToast === 'function') showToast('No interactive form fields to clear');
      return;
    }

    if (typeof renderPages === 'function') renderPages();
    if (typeof pushHistorySnapshot === 'function') pushHistorySnapshot();
    if (typeof scheduleAutosave === 'function') scheduleAutosave();
    if (typeof showToast === 'function') showToast(`Cleared ${clearedCount} form field(s)`);
  }

  const side = $('rightSidebar');
  if (side) {
    const sec = document.createElement('div');
    sec.className = 'right-section';
    sec.id = 'formsSidebarSection';
    sec.innerHTML =
      '<div class="sidebar-heading">Interactive Forms</div>' +
      '<div class="inspector-box">' +
      '<button type="button" class="btn btn-sm btn-pdf" style="justify-content:center;" id="pdfFormsDetectBtn">Fill / Detect PDF Forms</button>' +
      '<button type="button" class="btn btn-sm" style="justify-content:center;" id="formsExportJsonBtn">Export Form Data (.json)</button>' +
      '<button type="button" class="btn btn-sm" style="justify-content:center;" id="formsExportXfdfBtn">Export Form Data (.xfdf)</button>' +
      '<button type="button" class="btn btn-sm" style="justify-content:center;" id="formsImportDataBtn">Import Form Data…</button>' +
      '<button type="button" class="btn btn-sm" style="justify-content:center;" id="formsClearValuesBtn">Clear Form Values</button>' +
      '</div>';
    const zoomSection = Array.from(side.querySelectorAll('.right-section'))
      .find(el => el.querySelector('#zoomLabel')) || side.lastElementChild;
    side.insertBefore(sec, zoomSection);
    $('pdfFormsDetectBtn').onclick = triggerDetectPdfForms;
    $('formsExportJsonBtn').onclick = exportFormDataJson;
    $('formsExportXfdfBtn').onclick = exportFormDataXfdf;
    $('formsImportDataBtn').onclick = triggerImportFormData;
    $('formsClearValuesBtn').onclick = clearFormValues;
  }

  /* =================== WRAPPED CORE GLOBALS =================== */
  if (typeof window.clonePages === 'function') {
    const origClonePages = window.clonePages;
    window.clonePages = function (src) {
      const cloned = origClonePages.call(this, src);
      if (Array.isArray(src) && Array.isArray(cloned)) {
        for (let i = 0; i < cloned.length; i++) {
          const s = src[i];
          if (!s) continue;
          if (s.pdfBg) {
            cloned[i].pdfBg = s.pdfBg;
            if (s.pdfBgWidth) cloned[i].pdfBgWidth = s.pdfBgWidth;
            if (s.pdfBgHeight) cloned[i].pdfBgHeight = s.pdfBgHeight;
          }
          if (s.sourceDocId) cloned[i].sourceDocId = s.sourceDocId;
          if (Number.isInteger(s.sourcePageIndex)) cloned[i].sourcePageIndex = s.sourcePageIndex;
          if (Array.isArray(s.forms)) {
            cloned[i].forms = s.forms.map(f => Object.assign({}, f, {
              options: Array.isArray(f.options) ? f.options.slice() : undefined
            }));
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
      renderFormsOnEditorPages();
    };
  }

  if (typeof window.exportToPDF === 'function') {
    const origExportToPDF = window.exportToPDF;
    window.exportToPDF = async function () {
      const had = document.body.classList.contains('kaakitham-forms-capturing');
      document.body.classList.add('kaakitham-forms-capturing');
      try {
        return await origExportToPDF.apply(this, arguments);
      } finally {
        if (!had) document.body.classList.remove('kaakitham-forms-capturing');
      }
    };
  }

  /* =================== COMMAND PALETTE (Ctrl+K) =================== */
  const origPalette = window.buildPaletteCommands;
  window.buildPaletteCommands = function () {
    if (typeof origPalette === 'function') origPalette();
    if (typeof paletteItems === 'undefined' || !Array.isArray(paletteItems)) return;
    const cmds = FORM_TYPES.map(ft => ({
      label: `Add Form Field: ${ft.label}`,
      kbd: '',
      run: () => addFormField(ft.kind)
    }));
    cmds.push(
      { label: 'Fill / Detect PDF Forms', kbd: '', run: triggerDetectPdfForms },
      { label: 'Export Form Data (.json)', kbd: '', run: exportFormDataJson },
      { label: 'Export Form Data (.xfdf)', kbd: '', run: exportFormDataXfdf },
      { label: 'Import Form Data (.json / .xfdf)', kbd: '', run: triggerImportFormData },
      { label: 'Clear Form Values', kbd: '', run: clearFormValues }
    );
    cmds.forEach(cmd => {
      if (!paletteItems.some(item => item && item.label === cmd.label)) {
        paletteItems.push(cmd);
      }
    });
  };

  function applyFormsToPdfLib(pdfDoc, pdfLibPage, pageObj, dims, regFont, boldFont, pdfLib, writeAcroForm, skipFlattenedPdfFields) {
    if (!pageObj || !Array.isArray(pageObj.forms) || !pdfLib) return;
    const { rgb } = pdfLib;
    const size = pdfLibPage && typeof pdfLibPage.getSize === 'function' ? pdfLibPage.getSize() : { width: 595.28, height: 841.89 };
    const baseW = (dims && dims.width) || 794;
    const baseH = (dims && dims.height) || 1123;
    const sx = size.width / Math.max(1, baseW);
    const sy = size.height / Math.max(1, baseH);

    let acroForm = null;
    if (writeAcroForm && pdfDoc && typeof pdfDoc.getForm === 'function') {
      try { acroForm = pdfDoc.getForm(); } catch (_) { acroForm = null; }
    }

    pageObj.forms.forEach(f => {
      if (!f) return;
      let wroteAcro = false;
      if (acroForm && f.fromPdf && f.label) {
        try {
          if (f.kind === 'text' || f.kind === 'date') {
            const tf = acroForm.getTextField(f.label);
            if (tf) { tf.setText(String(f.value ?? '')); wroteAcro = true; }
          } else if (f.kind === 'checkbox') {
            const cb = acroForm.getCheckBox(f.label);
            if (cb) { if (f.checked) cb.check(); else cb.uncheck(); wroteAcro = true; }
          } else if (f.kind === 'radio') {
            const rg = acroForm.getRadioGroup(f.label);
            if (rg && f.value) { rg.select(String(f.value)); wroteAcro = true; }
          } else if (f.kind === 'select') {
            const dd = acroForm.getDropdown(f.label);
            if (dd && f.value) { dd.select(String(f.value)); wroteAcro = true; }
          }
        } catch (_) {
          wroteAcro = false;
        }
      }
      if (wroteAcro || !pdfLibPage || (skipFlattenedPdfFields && f.fromPdf)) return;

      const left = Math.max(0, Number(f.left) || 0) * sx;
      const top = Math.max(0, Number(f.top) || 0) * sy;
      const width = Math.max(14, Number(f.width) || 220) * sx;
      const height = Math.max(14, Number(f.height) || 56) * sy;
      const y = size.height - top - height;

      if (!f.fromPdf) {
        pdfLibPage.drawRectangle({
          x: left,
          y,
          width,
          height,
          color: rgb(1, 1, 1),
          borderColor: rgb(0.79, 0.83, 0.88),
          borderWidth: 0.75
        });
      }

      if (f.kind === 'checkbox') {
        const boxSize = Math.min(11, Math.max(8, Math.min(width, height) * 0.7));
        const bx = f.fromPdf ? left + (width - boxSize) / 2 : left + 6;
        const by = y + (height - boxSize) / 2;
        pdfLibPage.drawRectangle({
          x: bx,
          y: by,
          width: boxSize,
          height: boxSize,
          color: rgb(1, 1, 1),
          borderColor: rgb(0.06, 0.09, 0.16),
          borderWidth: 1
        });
        if (f.checked) {
          pdfLibPage.drawLine({ start: { x: bx + 2, y: by + boxSize * 0.45 }, end: { x: bx + boxSize * 0.42, y: by + 2 }, thickness: 1.4, color: rgb(0.06, 0.09, 0.16) });
          pdfLibPage.drawLine({ start: { x: bx + boxSize * 0.42, y: by + 2 }, end: { x: bx + boxSize - 2, y: by + boxSize - 2 }, thickness: 1.4, color: rgb(0.06, 0.09, 0.16) });
        }
        if (!f.fromPdf && f.label && regFont) {
          pdfLibPage.drawText(String(f.label), { x: bx + boxSize + 5, y: by + 1, size: 9, font: regFont, color: rgb(0.06, 0.09, 0.16), maxWidth: Math.max(20, width - boxSize - 14) });
        }
        return;
      }

      if (f.kind === 'radio') {
        const opts = Array.isArray(f.options) && f.options.length ? f.options : ['Option 1'];
        if (f.fromPdf) {
          const r = Math.min(5.5, Math.min(width, height) * 0.38);
          const cx = left + width / 2;
          const cy = y + height / 2;
          pdfLibPage.drawEllipse({ x: cx, y: cy, xScale: r, yScale: r, borderColor: rgb(0.06, 0.09, 0.16), borderWidth: 1, color: rgb(1, 1, 1) });
          if (f.value && f.value === opts[0]) {
            pdfLibPage.drawEllipse({ x: cx, y: cy, xScale: r * 0.5, yScale: r * 0.5, color: rgb(0.06, 0.09, 0.16) });
          }
        } else if (regFont) {
          if (f.label) {
            pdfLibPage.drawText(String(f.label), { x: left + 6, y: y + height - 12, size: 8, font: boldFont || regFont, color: rgb(0.2, 0.25, 0.33), maxWidth: Math.max(20, width - 12) });
          }
          const selText = f.value ? `(*) ${f.value}` : opts.join(' / ');
          pdfLibPage.drawText(selText, { x: left + 6, y: y + 7, size: 9, font: regFont, color: rgb(0.06, 0.09, 0.16), maxWidth: Math.max(20, width - 12) });
        }
        return;
      }

      if (!f.fromPdf && f.label && regFont) {
        pdfLibPage.drawText(String(f.label), {
          x: left + 6,
          y: y + height - 12,
          size: 8,
          font: boldFont || regFont,
          color: rgb(0.2, 0.25, 0.33),
          maxWidth: Math.max(20, width - 12)
        });
      }
      const val = String(f.value || '').trim();
      if (val && regFont) {
        const textSize = f.fromPdf ? Math.max(8, Math.min(11, height * 0.6)) : 9.5;
        pdfLibPage.drawText(val, {
          x: left + (f.fromPdf ? 2 : 6),
          y: y + (f.fromPdf ? Math.max(2, (height - textSize) / 2) : 7),
          size: textSize,
          font: regFont,
          color: rgb(0.06, 0.09, 0.16),
          maxWidth: Math.max(16, width - (f.fromPdf ? 4 : 12))
        });
      }
    });
  }

  window.exportKaakithamFormDataJson = exportFormDataJson;
  window.exportKaakithamFormDataXfdf = exportFormDataXfdf;
  window.importKaakithamFormDataFile = importFormDataFile;
  window.applyKaakithamFormsToPdfLib = applyFormsToPdfLib;
  window.clearKaakithamFormValues = clearFormValues;

  if (Array.isArray(pages) && pages.length > 0) {
    renderFormsOnEditorPages();
  }
})();
