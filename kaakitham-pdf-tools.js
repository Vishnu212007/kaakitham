/* Page organizer, PDF unlock, and document comparison tools. */
(function () {
  const $ = id => document.getElementById(id);
  const style = document.createElement('style');
  style.textContent = [
    '.pdf-tools-section{display:flex;flex-direction:column;gap:7px;}',
    '.pdf-tools-modal{position:fixed;inset:10px;z-index:2000;display:none;flex-direction:column;gap:12px;padding:14px;background:var(--bg-surface);color:var(--text-main);border:1px solid var(--border-strong);border-radius:var(--radius-lg);box-shadow:0 20px 70px rgba(0,0,0,.32);}',
    '.pdf-tools-modal.open{display:flex;}',
    '.pdf-tools-modal-head{display:flex;align-items:center;justify-content:space-between;gap:12px;}',
    '.pdf-tools-scroll{overflow:auto;min-height:0;flex:1;}',
    '.pdf-tools-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:12px;padding:4px;}',
    '.pdf-tools-organizer-card{position:relative;min-width:0;padding:8px;border:1px solid var(--border);border-radius:var(--radius-md);background:var(--bg-subtle);cursor:grab;overflow:hidden;transition:border-color .12s,background .12s;}',
    '.pdf-tools-organizer-card.selected{border-color:var(--brand);background:var(--brand-soft);outline:2px solid var(--brand);}',
    '.pdf-tools-select-badge{position:absolute;top:12px;left:12px;z-index:3;width:20px;height:20px;border-radius:5px;border:1.5px solid #94a3b8;background:rgba(255,255,255,0.92);color:#fff;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:800;cursor:pointer;}',
    '.pdf-tools-organizer-card.selected .pdf-tools-select-badge{background:var(--brand);border-color:var(--brand);}',
    '.pdf-tools-bulk-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border:1px solid var(--border);border-radius:var(--radius-md);background:var(--bg-subtle);font-size:.78rem;}',
    '.pdf-tools-organizer-card.dragging{opacity:.45;}',
    '.pdf-tools-organizer-card.drag-over{outline:2px solid var(--brand);}',
    '.pdf-tools-thumb{height:205px;overflow:hidden;display:flex;align-items:center;justify-content:center;padding:18px;background:#fff;color:#0f172a;border:1px solid #d5dbe5;box-shadow:0 2px 6px rgba(15,23,42,.08);text-align:left;white-space:pre-wrap;word-break:break-word;font:10px/1.35 Inter,system-ui,sans-serif;}',
    '.pdf-tools-organizer-actions{display:flex;align-items:center;justify-content:space-between;gap:4px;margin-top:8px;}',
    '.pdf-tools-organizer-actions .btn{padding:4px 7px;font-size:.72rem;}',
    '.pdf-tools-dialog-content{display:flex;flex-direction:column;gap:12px;max-width:620px;width:100%;margin:auto;}',
    '.pdf-tools-error{min-height:1.2em;color:var(--danger,#dc2626);font-size:.82rem;}',
    '.pdf-tools-diff{display:grid;grid-template-columns:1fr 1fr;gap:10px;min-height:0;flex:1;}',
    '.pdf-tools-diff-pane{min-width:0;overflow:auto;border:1px solid var(--border);border-radius:var(--radius-md);background:var(--bg-surface);}',
    '.pdf-tools-diff-title{position:sticky;top:0;padding:9px 12px;background:var(--bg-subtle);border-bottom:1px solid var(--border);font-weight:700;font-size:.82rem;}',
    '.pdf-tools-diff-line{min-height:1.5em;padding:3px 10px;border-bottom:1px solid var(--border);font:12px/1.5 ui-monospace,Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere;}',
    '.pdf-tools-diff-line.add{background:rgba(34,197,94,.14);}',
    '.pdf-tools-diff-line.remove{background:rgba(239,68,68,.14);}',
    '.pdf-tools-diff-line.empty{color:transparent;}',
    '@media(max-width:650px){.pdf-tools-modal{inset:4px;padding:9px;}.pdf-tools-grid{grid-template-columns:repeat(auto-fill,minmax(132px,1fr));}.pdf-tools-diff{grid-template-columns:1fr;grid-template-rows:1fr 1fr;}}'
  ].join('');
  document.head.appendChild(style);

  const rightSidebar = $('rightSidebar');
  if (rightSidebar) {
    const section = document.createElement('div');
    section.className = 'right-section';
    section.innerHTML = [
      '<div class="sidebar-heading">PDF Suite</div>',
      '<div class="inspector-box pdf-tools-section">',
      '<button class="btn btn-sm" type="button" id="pdfToolsOrganizer">Organize Pages</button>',
      '<button class="btn btn-sm" type="button" id="pdfToolsUnlock">Unlock PDF</button>',
      '<button class="btn btn-sm" type="button" id="pdfToolsCompare">Compare Documents</button>',
      '<button class="btn btn-sm" type="button" id="pdfToolsBates">Bates Numbering</button>',
      '</div>'
    ].join('');
    rightSidebar.insertBefore(section, rightSidebar.firstChild);
    $('pdfToolsOrganizer').addEventListener('click', openOrganizer);
    $('pdfToolsUnlock').addEventListener('click', openUnlock);
    $('pdfToolsCompare').addEventListener('click', openCompare);
    $('pdfToolsBates').addEventListener('click', openBatesModal);
  }

  function makeModal(id, label) {
    const modal = document.createElement('div');
    modal.className = 'pdf-tools-modal';
    modal.id = id;
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', label);
    document.body.appendChild(modal);
    modal.addEventListener('click', event => { if (event.target === modal) modal.classList.remove('open'); });
    return modal;
  }

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      document.querySelectorAll('.pdf-tools-modal.open').forEach(modal => modal.classList.remove('open'));
    }
  });

  const organizerModal = makeModal('pdfToolsOrganizerModal', 'Visual Page Organizer');
  organizerModal.innerHTML = [
    '<div class="pdf-tools-modal-head"><strong>Visual Page Organizer</strong>',
    '<button class="tool-btn" type="button" data-close aria-label="Close">✕</button></div>',
    '<div class="word-pro-dialog-note">Drag pages to reorder. Click or Shift+click pages for multi-select bulk actions, or rotate, duplicate, or delete individually.</div>',
    '<div class="pdf-tools-bulk-bar" id="pdfToolsBulkBar">',
    '<span id="pdfToolsSelectionCount">0 selected</span>',
    '<div style="display:flex;flex-wrap:wrap;gap:6px;">',
    '<button class="btn btn-sm" type="button" id="pdfToolsSelectAll">Select All</button>',
    '<button class="btn btn-sm" type="button" id="pdfToolsClearSelection">Clear</button>',
    '<button class="btn btn-sm" type="button" id="pdfToolsBulkRotate">Rotate Selected</button>',
    '<button class="btn btn-sm" type="button" id="pdfToolsBulkDuplicate">Duplicate Selected</button>',
    '<button class="btn btn-sm btn-danger" type="button" id="pdfToolsBulkDelete">Delete Selected</button>',
    '</div></div>',
    '<div class="pdf-tools-scroll"><div class="pdf-tools-grid" id="pdfToolsOrganizerGrid"></div></div>',
    '<div style="display:flex;justify-content:flex-end;gap:8px;"><button class="btn" type="button" data-close>Cancel</button>',
    '<button class="btn btn-primary" type="button" id="pdfToolsOrganizerApply">Apply Changes</button></div>'
  ].join('');
  organizerModal.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => organizerModal.classList.remove('open')));
  $('pdfToolsOrganizerApply').addEventListener('click', applyOrganizer);

  let organizerPages = [];
  let organizerDragIndex = null;
  let organizerSelected = new Set();
  let organizerLastClicked = null;

  function updateBulkSelectionUI() {
    const count = organizerSelected.size;
    const countEl = $('pdfToolsSelectionCount');
    if (countEl) countEl.textContent = `${count} selected`;
    const hasSel = count > 0;
    ['pdfToolsClearSelection', 'pdfToolsBulkRotate', 'pdfToolsBulkDuplicate', 'pdfToolsBulkDelete'].forEach(id => {
      const btn = $(id);
      if (btn) btn.disabled = !hasSel;
    });
  }

  function handleOrganizerSelect(index, event) {
    if (event && event.shiftKey && organizerLastClicked !== null) {
      const start = Math.min(organizerLastClicked, index);
      const end = Math.max(organizerLastClicked, index);
      if (!event.ctrlKey && !event.metaKey) organizerSelected.clear();
      for (let i = start; i <= end; i++) organizerSelected.add(i);
    } else if (event && (event.ctrlKey || event.metaKey)) {
      if (organizerSelected.has(index)) organizerSelected.delete(index);
      else organizerSelected.add(index);
      organizerLastClicked = index;
    } else {
      if (organizerSelected.has(index) && organizerSelected.size === 1) {
        organizerSelected.clear();
      } else {
        organizerSelected.clear();
        organizerSelected.add(index);
      }
      organizerLastClicked = index;
    }
    renderOrganizerGrid();
  }

  $('pdfToolsSelectAll').addEventListener('click', () => {
    organizerSelected = new Set(organizerPages.map((_, i) => i));
    organizerLastClicked = organizerPages.length ? organizerPages.length - 1 : null;
    renderOrganizerGrid();
  });

  $('pdfToolsClearSelection').addEventListener('click', () => {
    organizerSelected.clear();
    organizerLastClicked = null;
    renderOrganizerGrid();
  });

  $('pdfToolsBulkRotate').addEventListener('click', () => {
    if (!organizerSelected.size) return;
    organizerSelected.forEach(idx => {
      if (organizerPages[idx]) {
        organizerPages[idx].rotation = ((Number(organizerPages[idx].rotation) || 0) + 90) % 360;
      }
    });
    renderOrganizerGrid();
  });

  $('pdfToolsBulkDuplicate').addEventListener('click', () => {
    if (!organizerSelected.size) return;
    const indices = Array.from(organizerSelected).sort((a, b) => a - b);
    const nextSelected = new Set();
    let offset = 0;
    indices.forEach(origIdx => {
      const insertAt = origIdx + 1 + offset;
      organizerPages.splice(insertAt, 0, clonePages([organizerPages[origIdx + offset]])[0]);
      nextSelected.add(insertAt);
      offset++;
    });
    organizerSelected = nextSelected;
    renderOrganizerGrid();
  });

  $('pdfToolsBulkDelete').addEventListener('click', () => {
    if (!organizerSelected.size) return;
    if (organizerPages.length - organizerSelected.size < 1) {
      return showToast('Keep at least one page in the document');
    }
    organizerPages = organizerPages.filter((_, idx) => !organizerSelected.has(idx));
    organizerSelected.clear();
    organizerLastClicked = null;
    renderOrganizerGrid();
  });

  function openOrganizer() {
    if (!Array.isArray(pages) || pages.length === 0) return showToast('Open a document before organizing pages');
    if (typeof syncAllEditablesToState === 'function') syncAllEditablesToState();
    if (viewMode !== 'editor') setViewMode('editor');
    organizerPages = clonePages(pages);
    organizerSelected.clear();
    organizerLastClicked = null;
    renderOrganizerGrid();
    organizerModal.classList.add('open');
  }

  function renderOrganizerGrid() {
    const grid = $('pdfToolsOrganizerGrid');
    grid.replaceChildren();
    organizerPages.forEach((page, index) => {
      const isSelected = organizerSelected.has(index);
      const card = document.createElement('div');
      card.className = 'pdf-tools-organizer-card' + (isSelected ? ' selected' : '');
      card.draggable = true;
      card.dataset.index = String(index);

      const selBadge = document.createElement('button');
      selBadge.type = 'button';
      selBadge.className = 'pdf-tools-select-badge';
      selBadge.textContent = isSelected ? '✓' : '';
      selBadge.title = 'Select page (Shift+click for range)';
      selBadge.setAttribute('aria-label', `Select page ${index + 1}`);
      selBadge.addEventListener('click', event => {
        event.stopPropagation();
        if (event.shiftKey || event.ctrlKey || event.metaKey) {
          handleOrganizerSelect(index, event);
        } else {
          if (organizerSelected.has(index)) organizerSelected.delete(index);
          else organizerSelected.add(index);
          organizerLastClicked = index;
          renderOrganizerGrid();
        }
      });
      card.appendChild(selBadge);

      const thumb = document.createElement('div');
      thumb.className = 'pdf-tools-thumb';
      const rot = Number(page.rotation) || 0;
      const swap = rot === 90 || rot === 270;
      thumb.style.transform = swap ? `rotate(${rot}deg) scale(0.75)` : (rot ? `rotate(${rot}deg)` : '');
      if (page.pdfBg) {
        thumb.style.padding = '4px';
        const img = document.createElement('img');
        img.src = page.pdfBg;
        img.alt = `Page ${index + 1}`;
        img.style.cssText = 'width:100%;height:100%;object-fit:contain;display:block;';
        thumb.appendChild(img);
      } else {
        thumb.textContent = pageText(page.html) || (page.isSlide ? 'Blank slide' : 'Blank page');
      }
      card.appendChild(thumb);
      const actions = document.createElement('div');
      actions.className = 'pdf-tools-organizer-actions';
      const label = document.createElement('span');
      label.textContent = `${page.isSlide ? 'Slide' : 'Page'} ${index + 1}`;
      const actionGroup = document.createElement('span');
      [
        ['Rotate', () => { page.rotation = ((Number(page.rotation) || 0) + 90) % 360; renderOrganizerGrid(); }],
        ['Duplicate', () => {
          organizerPages.splice(index + 1, 0, clonePages([page])[0]);
          organizerSelected.clear();
          organizerLastClicked = null;
          renderOrganizerGrid();
        }],
        ['Delete', () => {
          if (organizerPages.length <= 1) return showToast('Keep at least one page in the document');
          organizerPages.splice(index, 1);
          organizerSelected.clear();
          organizerLastClicked = null;
          renderOrganizerGrid();
        }]
      ].forEach(([text, action]) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `btn${text === 'Delete' ? ' btn-danger' : ''}`;
        button.textContent = text;
        button.addEventListener('click', ev => {
          ev.stopPropagation();
          action();
        });
        actionGroup.appendChild(button);
      });
      actions.append(label, actionGroup);
      card.appendChild(actions);
      card.addEventListener('click', event => handleOrganizerSelect(index, event));
      card.addEventListener('dragstart', event => {
        organizerDragIndex = index;
        card.classList.add('dragging');
        if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
      });
      card.addEventListener('dragend', () => {
        organizerDragIndex = null;
        card.classList.remove('dragging');
        grid.querySelectorAll('.drag-over').forEach(item => item.classList.remove('drag-over'));
      });
      card.addEventListener('dragover', event => {
        event.preventDefault();
        card.classList.add('drag-over');
      });
      card.addEventListener('dragleave', () => card.classList.remove('drag-over'));
      card.addEventListener('drop', event => {
        event.preventDefault();
        card.classList.remove('drag-over');
        if (organizerDragIndex === null || organizerDragIndex === index) return;
        const moved = organizerPages.splice(organizerDragIndex, 1)[0];
        organizerPages.splice(index, 0, moved);
        organizerSelected.clear();
        organizerLastClicked = null;
        renderOrganizerGrid();
      });
      grid.appendChild(card);
    });
    updateBulkSelectionUI();
  }

  function applyOrganizer() {
    if (typeof syncAllEditablesToState === 'function') syncAllEditablesToState();
    pages = clonePages(organizerPages);
    activePageIndex = Math.max(0, Math.min(activePageIndex, pages.length - 1));
    renderPages();
    pushHistorySnapshot();
    scheduleAutosave();
    organizerModal.classList.remove('open');
    showToast('Page changes applied');
  }

  function pageText(html) {
    const node = document.createElement('div');
    node.innerHTML = String(html || '');
    return (node.innerText || node.textContent || '').trim().slice(0, 360);
  }

  const unlockModal = makeModal('pdfToolsUnlockModal', 'Unlock PDF');
  unlockModal.innerHTML = [
    '<div class="pdf-tools-dialog-content"><div class="pdf-tools-modal-head"><strong>Unlock PDF</strong>',
    '<button class="tool-btn" type="button" data-close aria-label="Close">✕</button></div>',
    '<label>Select a password-protected PDF<input class="input-sm" id="pdfToolsUnlockFile" type="file" accept=".pdf,application/pdf"></label>',
    '<label>Password (leave blank for an unprotected PDF)<input class="input-sm" id="pdfToolsUnlockPassword" type="password" autocomplete="current-password"></label>',
    '<div class="word-pro-dialog-note">Pages are rendered into a new PDF. The output will be unlocked but text will not be selectable.</div>',
    '<div class="pdf-tools-error" id="pdfToolsUnlockError" role="status"></div>',
    '<div style="display:flex;justify-content:flex-end;"><button class="btn btn-primary" type="button" id="pdfToolsUnlockRun">Render &amp; Export</button></div></div>'
  ].join('');
  unlockModal.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => unlockModal.classList.remove('open')));
  $('pdfToolsUnlockRun').addEventListener('click', unlockPdf);

  function openUnlock() {
    $('pdfToolsUnlockFile').value = '';
    $('pdfToolsUnlockPassword').value = '';
    $('pdfToolsUnlockError').textContent = '';
    unlockModal.classList.add('open');
  }

  async function unlockPdf() {
    const file = $('pdfToolsUnlockFile').files[0];
    if (!file) return $('pdfToolsUnlockError').textContent = 'Choose a PDF file first.';
    if (!window.pdfjsLib || !window.jspdf) return $('pdfToolsUnlockError').textContent = 'PDF libraries are unavailable. Reload the page and try again.';
    const button = $('pdfToolsUnlockRun');
    button.disabled = true;
    $('pdfToolsUnlockError').textContent = 'Rendering PDF pages...';
    let pdfDocument = null;
    try {
      const data = new Uint8Array(await file.arrayBuffer());
      const password = $('pdfToolsUnlockPassword').value || undefined;
      pdfDocument = await pdfjsLib.getDocument({ data, password }).promise;
      const { jsPDF } = window.jspdf;
      let output = null;
      for (let pageNumber = 1; pageNumber <= pdfDocument.numPages; pageNumber++) {
        const pdfPage = await pdfDocument.getPage(pageNumber);
        const viewport = pdfPage.getViewport({ scale: 1 });
        const renderViewport = pdfPage.getViewport({ scale: 1.6 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(renderViewport.width);
        canvas.height = Math.ceil(renderViewport.height);
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Could not create a canvas to render this PDF.');
        await pdfPage.render({ canvasContext: context, viewport: renderViewport }).promise;
        const format = [viewport.width, viewport.height];
        const orientation = viewport.width > viewport.height ? 'l' : 'p';
        if (!output) output = new jsPDF({ orientation, unit: 'pt', format, compress: true });
        else output.addPage(format, orientation);
        output.addImage(canvas.toDataURL('image/jpeg', 0.94), 'JPEG', 0, 0, viewport.width, viewport.height);
        canvas.width = 0;
        canvas.height = 0;
        $('pdfToolsUnlockError').textContent = `Rendered ${pageNumber} of ${pdfDocument.numPages} pages...`;
      }
      if (!output) throw new Error('The PDF contained no pages to export.');
      const filename = file.name.replace(/\.pdf$/i, '') + '_unlocked.pdf';
      triggerBlobDownload(output.output('blob'), filename);
      $('pdfToolsUnlockError').textContent = '';
      unlockModal.classList.remove('open');
      showToast('Unlocked PDF exported');
    } catch (error) {
      const passwordError = error && error.name === 'PasswordException';
      const incorrectPassword = passwordError && Number(error.code) === 2;
      $('pdfToolsUnlockError').textContent = passwordError
        ? (incorrectPassword ? 'Incorrect password. Check it and try again.' : 'This PDF requires a password.')
        : (error && error.message ? `Could not unlock this PDF: ${error.message}` : 'Could not unlock this PDF.');
    } finally {
      if (pdfDocument && typeof pdfDocument.destroy === 'function') {
        await pdfDocument.destroy().catch(() => {});
      }
      button.disabled = false;
    }
  }

  const compareModal = makeModal('pdfToolsCompareModal', 'Compare Documents');
  compareModal.innerHTML = [
    '<div class="pdf-tools-modal-head"><strong>Compare Documents</strong>',
    '<button class="tool-btn" type="button" data-close aria-label="Close">✕</button></div>',
    '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;">',
    '<label>First document<select class="input-sm" id="pdfToolsCompareMode"><option value="current">Current document</option><option value="file">Choose two files</option></select></label>',
    '<label id="pdfToolsCompareFirstWrap" hidden>First file<input class="input-sm" id="pdfToolsCompareFirst" type="file" accept=".docx,.pdf,.txt"></label>',
    '<label><span id="pdfToolsCompareSecondLabel">Compare current document against</span><input class="input-sm" id="pdfToolsCompareSecond" type="file" accept=".docx,.pdf,.txt"></label>',
    '<button class="btn btn-primary" type="button" id="pdfToolsCompareRun">Compare</button>',
    '<button class="btn" type="button" id="pdfToolsCompareAsWord" hidden title="Open diff inside Word editor with Accept/Reject Track Changes">Open Tracked Word Diff</button></div>',
    '<div class="pdf-tools-error" id="pdfToolsCompareError" role="status"></div>',
    '<div class="pdf-tools-diff" id="pdfToolsCompareResult" aria-label="Line-by-line comparison"></div>'
  ].join('');
  compareModal.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => compareModal.classList.remove('open')));
  $('pdfToolsCompareMode').addEventListener('change', () => {
    const useFiles = $('pdfToolsCompareMode').value === 'file';
    $('pdfToolsCompareFirstWrap').hidden = !useFiles;
    $('pdfToolsCompareSecondLabel').textContent = useFiles ? 'Second file' : 'Compare current document against';
  });
  let lastCompareRows = [];
  let lastCompareTitle = 'Compared Document';

  $('pdfToolsCompareRun').addEventListener('click', compareDocuments);
  $('pdfToolsCompareAsWord').addEventListener('click', openCompareAsTrackedWordDoc);

  function openCompare() {
    $('pdfToolsCompareMode').value = 'current';
    $('pdfToolsCompareFirstWrap').hidden = true;
    $('pdfToolsCompareFirst').value = '';
    $('pdfToolsCompareSecond').value = '';
    $('pdfToolsCompareError').textContent = '';
    $('pdfToolsCompareAsWord').hidden = true;
    lastCompareRows = [];
    $('pdfToolsCompareResult').replaceChildren();
    compareModal.classList.add('open');
  }

  function currentDocumentText() {
    if (!Array.isArray(pages) || pages.length === 0) throw new Error('Open a document or choose two files.');
    return pages.map(page => pageText(page.html) || String((page && page.pdfExtractedText) || '')).join('\n\n');
  }

  async function readDocumentText(file) {
    const name = file.name.toLowerCase();
    if (name.endsWith('.txt')) return file.text();
    const buffer = await file.arrayBuffer();
    if (name.endsWith('.docx')) {
      if (!window.mammoth) throw new Error('DOCX text extraction is unavailable. Reload the page and try again.');
      const result = await mammoth.extractRawText({ arrayBuffer: buffer });
      return result.value;
    }
    if (name.endsWith('.pdf')) {
      if (!window.pdfjsLib) throw new Error('PDF text extraction is unavailable. Reload the page and try again.');
      const documentProxy = await pdfjsLib.getDocument({ data: new Uint8Array(buffer) }).promise;
      const lines = [];
      try {
        for (let pageNumber = 1; pageNumber <= documentProxy.numPages; pageNumber++) {
          const page = await documentProxy.getPage(pageNumber);
          const content = await page.getTextContent();
          let line = '';
          content.items.forEach(item => {
            if (!item || typeof item.str !== 'string') return;
            line += item.str;
            if (item.hasEOL) {
              lines.push(line);
              line = '';
            } else {
              line += ' ';
            }
          });
          if (line.trim()) lines.push(line);
          lines.push('');
        }
      } finally {
        if (documentProxy && typeof documentProxy.destroy === 'function') {
          await documentProxy.destroy().catch(() => {});
        }
      }
      return lines.join('\n');
    }
    throw new Error('Choose a .docx, .pdf, or .txt file.');
  }

  function lineDiff(leftText, rightText) {
    const left = leftText.split(/\r?\n/);
    const right = rightText.split(/\r?\n/);
    const rows = [];
    if ((left.length + 1) * (right.length + 1) <= 1500000) {
      const table = Array.from({ length: left.length + 1 }, () => new Uint32Array(right.length + 1));
      for (let i = left.length - 1; i >= 0; i--) {
        for (let j = right.length - 1; j >= 0; j--) {
          table[i][j] = left[i] === right[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
        }
      }
      let i = 0;
      let j = 0;
      while (i < left.length && j < right.length) {
        if (left[i] === right[j]) {
          rows.push({ type: 'same', left: left[i++], right: right[j++] });
        } else if (table[i + 1][j] >= table[i][j + 1]) {
          rows.push({ type: 'remove', left: left[i++], right: '' });
        } else {
          rows.push({ type: 'add', left: '', right: right[j++] });
        }
      }
      while (i < left.length) rows.push({ type: 'remove', left: left[i++], right: '' });
      while (j < right.length) rows.push({ type: 'add', left: '', right: right[j++] });
    } else {
      let rightIndex = 0;
      const positions = new Map();
      right.forEach((line, index) => {
        if (!positions.has(line)) positions.set(line, []);
        positions.get(line).push(index);
      });
      left.forEach(line => {
        const matches = positions.get(line) || [];
        const match = matches.find(index => index >= rightIndex);
        if (match === undefined) {
          rows.push({ type: 'remove', left: line, right: '' });
          return;
        }
        while (rightIndex < match) rows.push({ type: 'add', left: '', right: right[rightIndex++] });
        rows.push({ type: 'same', left: line, right: right[rightIndex++] });
      });
      while (rightIndex < right.length) rows.push({ type: 'add', left: '', right: right[rightIndex++] });
    }
    return rows;
  }

  async function compareDocuments() {
    const useFiles = $('pdfToolsCompareMode').value === 'file';
    const firstFile = $('pdfToolsCompareFirst').files[0];
    const secondFile = $('pdfToolsCompareSecond').files[0];
    const errorBox = $('pdfToolsCompareError');
    const result = $('pdfToolsCompareResult');
    errorBox.textContent = '';
    result.replaceChildren();
    try {
      if (!secondFile) throw new Error('Choose a second document to compare.');
      if (useFiles && !firstFile) throw new Error('Choose the first document to compare.');
      const firstText = useFiles ? await readDocumentText(firstFile) : currentDocumentText();
      const secondText = await readDocumentText(secondFile);
      const rows = lineDiff(firstText, secondText);
      const leftTitle = useFiles ? firstFile.name : (document.getElementById('docTitle').value || 'Current document');
      renderDiff(rows, leftTitle, secondFile.name, result);
      lastCompareRows = rows;
      lastCompareTitle = `${leftTitle} vs ${secondFile.name}`;
      $('pdfToolsCompareAsWord').hidden = rows.length === 0;
      const additions = rows.filter(row => row.type === 'add').length;
      const removals = rows.filter(row => row.type === 'remove').length;
      errorBox.textContent = `${additions} added line(s), ${removals} removed line(s).`;
    } catch (error) {
      errorBox.textContent = error && error.message ? error.message : 'Could not compare these documents.';
    }
  }

  function escapeDiffHtml(text) {
    return String(text || '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function openCompareAsTrackedWordDoc() {
    if (!lastCompareRows.length || typeof pages === 'undefined') return;
    if (typeof flushAutosave === 'function') flushAutosave();
    const linesHtml = lastCompareRows.map(row => {
      if (row.type === 'add') return `<p><ins class="kt-ins">${escapeDiffHtml(row.right)}</ins></p>`;
      if (row.type === 'remove') return `<p><del class="kt-del">${escapeDiffHtml(row.left)}</del></p>`;
      return `<p>${escapeDiffHtml(row.left)}</p>`;
    }).join('');
    if (typeof generateId === 'function') currentDocId = generateId();
    pages = [{
      html: `<h1>Document Comparison</h1>${linesHtml || '<p>No differences found.</p>'}`,
      isSlide: false,
      theme: 'clean',
      drawing: null,
      boxes: [],
      pageSetup: { size: 'A4', orientation: 'portrait' }
    }];
    if (typeof docMode !== 'undefined') docMode = 'word';
    activePageIndex = 0;
    if ($('docTitle')) $('docTitle').value = `Compare_${lastCompareTitle}`.slice(0, 64);
    compareModal.classList.remove('open');
    if (typeof setViewMode === 'function') setViewMode('editor');
    if (typeof setEditRibbon === 'function') setEditRibbon(true);
    if (typeof renderPages === 'function') renderPages();
    if (typeof resetHistory === 'function') resetHistory();
    if (typeof scheduleAutosave === 'function') scheduleAutosave();
    if (typeof showToast === 'function') showToast('Opened redlined Track Changes comparison in Word');
  }

  /* ---- BATES NUMBERING (PDFgear / Legal Suite parity) ---- */
  const batesModal = makeModal('pdfToolsBatesModal', 'Bates Numbering');
  batesModal.innerHTML = [
    '<div class="pdf-tools-modal-head"><strong>Bates Stamp Numbering</strong>',
    '<button class="tool-btn" type="button" data-close aria-label="Close">✕</button></div>',
    '<div class="pdf-tools-dialog-content">',
    '<label>Prefix <input class="input-sm" id="pdfBatesPrefix" value="DOC-" placeholder="e.g. EXH- or CASE-"></label>',
    '<label>Start Number <input class="input-sm" type="number" id="pdfBatesStart" min="1" value="1"></label>',
    '<label>Zero Padding Digits <select class="input-sm" id="pdfBatesDigits"><option value="3">3 (001)</option><option value="4" selected>4 (0001)</option><option value="5">5 (00001)</option><option value="6">6 (000001)</option></select></label>',
    '<label>Position <select class="input-sm" id="pdfBatesPos"><option value="bottom-right">Bottom Right</option><option value="bottom-left">Bottom Left</option><option value="top-right">Top Right</option></select></label>',
    '<div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">',
    '<button class="btn" type="button" id="pdfBatesClear">Remove Existing Bates</button>',
    '<button class="btn btn-primary" type="button" id="pdfBatesApply">Apply Bates Numbers</button>',
    '</div></div>'
  ].join('');
  batesModal.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => batesModal.classList.remove('open')));

  function openBatesModal() {
    if (!Array.isArray(pages) || !pages.length) {
      if (typeof showToast === 'function') showToast('Create or open a document first');
      return;
    }
    batesModal.classList.add('open');
  }

  $('pdfBatesClear').addEventListener('click', () => {
    if (!Array.isArray(pages)) return;
    pages.forEach(p => {
      if (p && Array.isArray(p.stamps)) {
        p.stamps = p.stamps.filter(s => !String(s.id || '').startsWith('bates_'));
      }
    });
    if (typeof renderPages === 'function') renderPages();
    if (typeof pushHistorySnapshot === 'function') pushHistorySnapshot();
    if (typeof scheduleAutosave === 'function') scheduleAutosave();
    batesModal.classList.remove('open');
    if (typeof showToast === 'function') showToast('Removed Bates stamps');
  });

  $('pdfBatesApply').addEventListener('click', () => {
    if (!Array.isArray(pages) || !pages.length) return;
    if (typeof viewMode !== 'undefined' && viewMode !== 'editor' && typeof setViewMode === 'function') {
      setViewMode('editor');
    }
    const prefix = String($('pdfBatesPrefix').value || '').slice(0, 24);
    const start = Math.max(1, parseInt($('pdfBatesStart').value, 10) || 1);
    const digits = Math.max(1, Math.min(8, parseInt($('pdfBatesDigits').value, 10) || 4));
    const pos = $('pdfBatesPos').value || 'bottom-right';

    pages.forEach((p, idx) => {
      if (!p) return;
      if (!Array.isArray(p.stamps)) p.stamps = [];
      p.stamps = p.stamps.filter(s => !String(s.id || '').startsWith('bates_'));
      const baseDims = typeof window.getKaakithamPageDimensions === 'function'
        ? window.getKaakithamPageDimensions(p)
        : (p.isSlide ? { width: 960, height: 540 } : { width: 794, height: 1123 });
      const dims = {
        width: p.pdfBgWidth || baseDims.width,
        height: p.pdfBgHeight || baseDims.height
      };
      const label = prefix + String(start + idx).padStart(digits, '0');
      const w = Math.max(110, Math.min(220, label.length * 12 + 32));
      const left = pos === 'bottom-left' ? 36 : Math.max(36, dims.width - w - 36);
      const top = pos === 'top-right' ? 24 : Math.max(36, dims.height - 54);
      p.stamps.push({
        id: `bates_${idx + 1}`,
        kind: 'stamp',
        label,
        color: '#1e293b',
        left,
        top,
        width: w,
        height: 34,
        rotate: 0
      });
    });

    if (typeof renderPages === 'function') renderPages();
    if (typeof pushHistorySnapshot === 'function') pushHistorySnapshot();
    if (typeof scheduleAutosave === 'function') scheduleAutosave();
    batesModal.classList.remove('open');
    if (typeof showToast === 'function') showToast(`Applied Bates numbers across ${pages.length} page(s)`);
  });

  function renderDiff(rows, leftTitle, rightTitle, container) {
    container.replaceChildren();
    const panes = [leftTitle, rightTitle].map(title => {
      const pane = document.createElement('div');
      pane.className = 'pdf-tools-diff-pane';
      const heading = document.createElement('div');
      heading.className = 'pdf-tools-diff-title';
      heading.textContent = title;
      pane.appendChild(heading);
      container.appendChild(pane);
      return pane;
    });
    rows.forEach(row => {
      [row.left, row.right].forEach((text, index) => {
        const line = document.createElement('div');
        line.className = `pdf-tools-diff-line ${row.type === 'same' ? '' : row.type}${text ? '' : ' empty'}`;
        line.textContent = text || ' ';
        panes[index].appendChild(line);
      });
    });
  }

  if (typeof window.buildPaletteCommands === 'function') {
    const previousBuildPalette = window.buildPaletteCommands;
    window.buildPaletteCommands = function () {
      previousBuildPalette.apply(this, arguments);
      if (typeof paletteItems === 'undefined' || !Array.isArray(paletteItems)) return;
      const commands = [
        { label: 'Organize Pages', run: openOrganizer },
        { label: 'Unlock PDF', run: openUnlock },
        { label: 'Compare Documents', run: openCompare },
        { label: 'Bates Numbering (PDF Legal Stamp)', run: openBatesModal }
      ];
      commands.forEach(command => {
        if (!paletteItems.some(item => item && item.label === command.label)) paletteItems.push({ kbd: '', ...command });
      });
    };
  }

  window.openKaakithamPageOrganizer = openOrganizer;
  window.openKaakithamBatesModal = openBatesModal;
})();
