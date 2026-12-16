/* Word-style layout and formatting add-on for Kaakitham. */
(function () {
  const $ = id => document.getElementById(id);
  const sizes = {
    A4: [794, 1123, 595.28, 841.89],
    Letter: [816, 1056, 612, 792],
    Legal: [816, 1344, 612, 1008]
  };

  function pageSetup(page) {
    const setup = page && page.pageSetup && typeof page.pageSetup === 'object' ? page.pageSetup : {};
    return {
      size: Object.prototype.hasOwnProperty.call(sizes, setup.size) ? setup.size : 'A4',
      orientation: setup.orientation === 'landscape' ? 'landscape' : 'portrait'
    };
  }

  function dimensions(page) {
    if (page && page.isSlide) return { width: 960, height: 540 };
    const setup = pageSetup(page);
    const size = sizes[setup.size];
    const landscape = setup.orientation === 'landscape';
    return {
      width: landscape ? size[1] : size[0],
      height: landscape ? size[0] : size[1]
    };
  }

  function pdfOptions(page, rotation) {
    if (page && page.isSlide) {
      const rot = Number(rotation === undefined ? page.rotation : rotation) || 0;
      const swap = ((rot % 360) + 360) % 360 === 90 || ((rot % 360) + 360) % 360 === 270;
      return { orientation: swap ? 'p' : 'l', format: swap ? [540, 960] : [960, 540] };
    }
    const setup = pageSetup(page);
    const size = sizes[setup.size];
    let width = setup.orientation === 'landscape' ? size[3] : size[2];
    let height = setup.orientation === 'landscape' ? size[2] : size[3];
    const rot = Number(rotation === undefined ? page && page.rotation : rotation) || 0;
    const normalized = ((rot % 360) + 360) % 360;
    if (normalized === 90 || normalized === 270) [width, height] = [height, width];
    return { orientation: width > height ? 'l' : 'p', format: [width, height] };
  }

  window.getKaakithamPageDimensions = dimensions;
  window.getKaakithamPdfOptions = pdfOptions;

  const style = document.createElement('style');
  style.textContent = [
    '.word-pro-controls,.ppt-pro-controls{display:inline-flex;align-items:center;gap:5px;}',
    '.word-pro-dialog-note{font-size:.78rem;color:var(--text-muted);line-height:1.45;}',
    '.word-pro-field{display:flex;flex-direction:column;gap:6px;font-size:.82rem;font-weight:600;color:var(--text-secondary);}',
    '.page-editable{font-family:Inter,"Noto Sans Tamil","Noto Sans Devanagari",system-ui,sans-serif;}',
    'body[data-word-style-preset="clean-report"] .doc-page:not(.ppt-slide) .page-editable{font-family:Calibri,Inter,"Noto Sans Tamil","Noto Sans Devanagari",system-ui,sans-serif;line-height:1.45;color:#1e293b;}',
    'body[data-word-style-preset="clean-report"] .doc-page:not(.ppt-slide) .page-editable h1{color:#312e81;border-bottom:2px solid #4f46e5;padding-bottom:6px;margin-bottom:12px;}',
    'body[data-word-style-preset="clean-report"] .doc-page:not(.ppt-slide) .page-editable h2{color:#4338ca;margin-top:16px;}',
    'body[data-word-style-preset="academic-ieee"] .doc-page:not(.ppt-slide) .page-editable{font-family:"Times New Roman",Georgia,"Noto Serif",serif;line-height:1.5;color:#0f172a;text-align:justify;}',
    'body[data-word-style-preset="academic-ieee"] .doc-page:not(.ppt-slide) .page-editable h1{text-align:center;font-size:1.55rem;letter-spacing:.01em;color:#0f172a;border-bottom:1px solid #94a3b8;padding-bottom:8px;}',
    'body[data-word-style-preset="academic-ieee"] .doc-page:not(.ppt-slide) .page-editable h2{font-size:1.15rem;text-transform:uppercase;letter-spacing:.04em;color:#1e293b;margin-top:14px;}',
    'body[data-word-style-preset="executive-memo"] .doc-page:not(.ppt-slide) .page-editable{font-family:"Segoe UI",Inter,"Noto Sans Tamil","Noto Sans Devanagari",system-ui,sans-serif;line-height:1.55;color:#1e293b;}',
    'body[data-word-style-preset="executive-memo"] .doc-page:not(.ppt-slide) .page-editable h1{color:#0f766e;border-left:4px solid #0d9488;padding-left:10px;}',
    'body[data-word-style-preset="executive-memo"] .doc-page:not(.ppt-slide) .page-editable h2{color:#0f766e;margin-top:16px;}',
    '.kaakitham-toc{border:1px solid var(--border);border-radius:var(--radius-md);padding:16px 20px;margin:0 0 20px;background:var(--bg-subtle);color:var(--text-main);}',
    '.kaakitham-toc h2{margin:0 0 10px;font-size:1.2em;}',
    '.kaakitham-toc ul{margin:0;padding-left:22px;}',
    '.kaakitham-toc li{margin:5px 0;}',
    '.kaakitham-toc a{color:var(--brand);text-decoration:none;}',
    '.kaakitham-toc a:hover{text-decoration:underline;}',
    '@media(max-width:700px){.word-pro-controls{flex-wrap:wrap;}.word-pro-controls .tool-btn{padding:5px;}}'
  ].join('');
  document.head.appendChild(style);

  const ribbon = $('editRibbon');
  if (ribbon) {
    const controls = document.createElement('div');
    controls.className = 'word-pro-controls';
    controls.innerHTML = [
      '<div class="ribbon-sep"></div>',
      '<select class="ribbon-select input-sm" id="wordProLineSpacing" title="Line Spacing" aria-label="Line spacing">',
      '<option value="1">Line 1.0</option><option value="1.15">Line 1.15</option><option value="1.5">Line 1.5</option><option value="2">Line 2.0</option></select>',
      '<button class="tool-btn" type="button" id="wordProIndent" title="Indent">Indent</button>',
      '<button class="tool-btn" type="button" id="wordProOutdent" title="Outdent">Outdent</button>',
      '<button class="tool-btn" type="button" id="wordProClear" title="Clear Formatting">Clear Format</button>',
      '<button class="tool-btn" type="button" id="wordProPageSetup">Page Setup</button>',
      '<button class="tool-btn" type="button" id="wordProToc">Insert TOC</button>',
      '<select class="ribbon-select input-sm" id="wordProStylePreset" title="Document Style Preset" aria-label="Document style preset">',
      '<option value="clean-report">Style: Clean Report</option><option value="academic-ieee">Style: Academic / IEEE</option><option value="executive-memo">Style: Executive Memo</option></select>'
    ].join('');
    ribbon.appendChild(controls);
    $('wordProLineSpacing').addEventListener('change', event => applyLineSpacing(event.target.value));
    $('wordProIndent').addEventListener('mousedown', event => event.preventDefault());
    $('wordProIndent').addEventListener('click', () => applyCommand('indent'));
    $('wordProOutdent').addEventListener('mousedown', event => event.preventDefault());
    $('wordProOutdent').addEventListener('click', () => applyCommand('outdent'));
    $('wordProClear').addEventListener('mousedown', event => event.preventDefault());
    $('wordProClear').addEventListener('click', clearFormatting);
    $('wordProPageSetup').addEventListener('click', openPageSetup);
    $('wordProToc').addEventListener('click', insertTableOfContents);
    $('wordProStylePreset').addEventListener('change', event => setWordStylePreset(event.target.value, true));
  }

  const WORD_STYLE_STORAGE_KEY = 'kaakitham_word_style_preset_v1';
  const VALID_WORD_STYLE_PRESETS = ['clean-report', 'academic-ieee', 'executive-memo'];

  function setWordStylePreset(preset, notifyUser) {
    const normalized = VALID_WORD_STYLE_PRESETS.includes(preset) ? preset : 'clean-report';
    if (document.body) document.body.setAttribute('data-word-style-preset', normalized);
    try { localStorage.setItem(WORD_STYLE_STORAGE_KEY, normalized); } catch (_) {}
    const sel = $('wordProStylePreset');
    if (sel && sel.value !== normalized) sel.value = normalized;
    if (notifyUser) {
      const label = normalized === 'academic-ieee' ? 'Academic / IEEE' : (normalized === 'executive-memo' ? 'Executive Memo' : 'Clean Report');
      showToast(`Document style: ${label}`);
    }
    return normalized;
  }

  try {
    const savedStyle = localStorage.getItem(WORD_STYLE_STORAGE_KEY);
    setWordStylePreset(savedStyle || 'clean-report', false);
  } catch (_) {
    setWordStylePreset('clean-report', false);
  }

  function activeEditable() {
    const card = document.querySelectorAll('#pagesWrapper .doc-page')[activePageIndex];
    return card ? card.querySelector('.page-editable') : null;
  }

  function saveChange(editable) {
    if (editable && pages[activePageIndex]) pages[activePageIndex].html = stripFindMarks(editable.innerHTML);
    if (typeof pushHistorySnapshot === 'function') pushHistorySnapshot();
    if (typeof scheduleAutosave === 'function') scheduleAutosave();
    if (typeof updateStats === 'function') updateStats();
  }

  function applyLineSpacing(value) {
    const editable = activeEditable();
    if (!editable) return showToast('Open a document page first');
    const selection = window.getSelection();
    const hasSelection = selection && !selection.isCollapsed && editable.contains(selection.anchorNode);
    const blocks = Array.from(editable.querySelectorAll('p,h1,h2,h3,h4,h5,h6,li,blockquote,pre,div'));
    const targets = hasSelection
      ? blocks.filter(block => {
        try { return selection.getRangeAt(0).intersectsNode(block); } catch (_) { return false; }
      })
      : blocks;
    (targets.length ? targets : [editable]).forEach(block => { block.style.lineHeight = value; });
    saveChange(editable);
  }

  function clampPt(val, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(0, Math.min(72, Math.round(n * 10) / 10));
  }

  function setParagraphSpacing(beforePt, afterPt) {
    const editable = activeEditable();
    if (!editable) return showToast('Open a document page first');
    const selection = window.getSelection();
    const hasCursor = selection && selection.rangeCount > 0 && editable.contains(selection.anchorNode);
    const hasSelection = hasCursor && !selection.isCollapsed;
    const blocks = Array.from(editable.querySelectorAll('p,h1,h2,h3,h4,h5,h6,li,blockquote,pre'));
    let targets = [];
    if (hasSelection) {
      targets = blocks.filter(block => {
        try { return selection.getRangeAt(0).intersectsNode(block); } catch (_) { return false; }
      });
    } else if (hasCursor) {
      const anchorEl = selection.anchorNode.nodeType === 1 ? selection.anchorNode : selection.anchorNode.parentElement;
      const closest = anchorEl && anchorEl.closest('p,h1,h2,h3,h4,h5,h6,li,blockquote,pre');
      if (closest && editable.contains(closest)) targets = [closest];
    }
    if (!targets.length) targets = blocks;

    const hasBefore = beforePt !== null && beforePt !== undefined && beforePt !== '';
    const hasAfter = afterPt !== null && afterPt !== undefined && afterPt !== '';
    const beforeVal = hasBefore ? clampPt(beforePt, 0) : null;
    const afterVal = hasAfter ? clampPt(afterPt, 8) : null;

    (targets.length ? targets : [editable]).forEach(block => {
      if (beforeVal !== null) block.style.marginTop = `${beforeVal}pt`;
      if (afterVal !== null) block.style.marginBottom = `${afterVal}pt`;
    });
    saveChange(editable);
    return { before: beforeVal, after: afterVal, count: targets.length };
  }

  function syncMarginsPreset(preset) {
    const normalized = preset === 'narrow' || preset === 'wide' ? preset : 'normal';
    const batchSel = $('batchMarginsSelect');
    if (batchSel) {
      if (batchSel.value !== normalized) {
        batchSel.value = normalized;
        batchSel.dispatchEvent(new Event('change', { bubbles: true }));
      }
    } else {
      document.body.setAttribute('data-page-margins', normalized);
      try { localStorage.setItem('kaakitham_batch_margins_v1', normalized); } catch (_) {}
    }
    const mswMargins = $('mswMargins');
    if (mswMargins && mswMargins.querySelector(`option[value="${normalized}"]`)) {
      mswMargins.value = normalized;
    }
    if (typeof window.applyZoomLayout === 'function') {
      requestAnimationFrame(() => window.applyZoomLayout());
    }
  }

  function applyCommand(command) {
    const editable = activeEditable();
    if (!editable) return showToast('Open a document page first');
    const selection = window.getSelection();
    if (!selection) return showToast('Select text in the active page first');
    if (!selection || selection.isCollapsed || !editable.contains(selection.anchorNode)) {
      editable.focus();
      const range = document.createRange();
      range.selectNodeContents(editable);
      selection.removeAllRanges();
      selection.addRange(range);
    } else {
      editable.focus();
    }
    document.execCommand(command, false, null);
    saveChange(editable);
  }

  function clearFormatting() {
    applyCommand('removeFormat');
  }

  function openPageSetup() {
    if (!Array.isArray(pages) || !pages.some(page => !page.isSlide)) {
      return showToast('Page Setup is available for document pages');
    }
    const activePage = pages[activePageIndex] && !pages[activePageIndex].isSlide
      ? pages[activePageIndex]
      : pages.find(page => !page.isSlide);
    const current = pageSetup(activePage || {});
    $('wordProPageSize').value = current.size;
    $('wordProOrientation').value = current.orientation;
    const marginsField = $('wordProPageMargins');
    if (marginsField) {
      const m = document.body.getAttribute('data-page-margins');
      marginsField.value = m === 'narrow' || m === 'wide' ? m : 'normal';
    }
    $('wordProPageSetupModal').classList.add('open');
  }

  function closePageSetup() {
    $('wordProPageSetupModal').classList.remove('open');
  }

  function applyPageSetup() {
    if (typeof syncAllEditablesToState === 'function') syncAllEditablesToState();
    const setup = {
      size: $('wordProPageSize').value,
      orientation: $('wordProOrientation').value
    };
    pages.forEach(page => {
      if (!page.isSlide) page.pageSetup = { ...setup };
    });
    const marginsField = $('wordProPageMargins');
    if (marginsField) syncMarginsPreset(marginsField.value);
    if (typeof renderPages === 'function') renderPages();
    if (typeof window.applyZoomLayout === 'function') window.applyZoomLayout();
    document.dispatchEvent(new CustomEvent('kaakitham:pagesetup', { detail: setup }));
    if (typeof pushHistorySnapshot === 'function') pushHistorySnapshot();
    if (typeof scheduleAutosave === 'function') scheduleAutosave();
    closePageSetup();
    showToast(`${setup.size} ${setup.orientation} applied to document pages`);
  }

  function insertTableOfContents() {
    if (!Array.isArray(pages) || pages.length === 0) return showToast('Open a document first');
    if (typeof syncAllEditablesToState === 'function') syncAllEditablesToState();
    const entries = [];
    pages.forEach((page, pageIndex) => {
      const source = document.createElement('div');
      source.innerHTML = page.html || '';
      Array.from(source.querySelectorAll('h1,h2,h3')).forEach((heading, headingIndex) => {
        if (heading.closest('.kaakitham-toc')) return;
        const label = (heading.textContent || '').trim();
        if (!label) return;
        const id = `kaakitham-toc-p${pageIndex}-h${headingIndex}`;
        heading.id = id;
        entries.push({ label, level: Number(heading.tagName.slice(1)), pageIndex, id });
      });
      page.html = source.innerHTML;
    });
    if (entries.length === 0) return showToast('Add a Heading 1, 2, or 3 before inserting a table of contents');

    const toc = document.createElement('div');
    toc.className = 'kaakitham-toc';
    toc.contentEditable = 'false';
    toc.setAttribute('data-kaakitham-toc', 'true');
    const title = document.createElement('h2');
    title.textContent = 'Contents';
    const list = document.createElement('ul');
    entries.forEach(entry => {
      const item = document.createElement('li');
      item.style.marginLeft = `${(entry.level - 1) * 16}px`;
      const link = document.createElement('a');
      link.href = `#${entry.id}`;
      link.dataset.tocPage = String(entry.pageIndex);
      link.dataset.tocId = entry.id;
      link.textContent = entry.label;
      item.appendChild(link);
      list.appendChild(item);
    });
    toc.append(title, list);
    const first = document.createElement('div');
    first.innerHTML = pages[0].html || '<p></p>';
    first.querySelectorAll('.kaakitham-toc').forEach(existing => existing.remove());
    first.insertBefore(toc, first.firstChild);
    pages[0].html = first.innerHTML;
    if (typeof renderPages === 'function') renderPages();
    if (typeof pushHistorySnapshot === 'function') pushHistorySnapshot();
    if (typeof scheduleAutosave === 'function') scheduleAutosave();
    showToast('Clickable table of contents added to page 1');
  }

  document.addEventListener('click', event => {
    const target = event.target instanceof Element ? event.target : null;
    const link = target && target.closest('.kaakitham-toc a[data-toc-page]');
    if (!link) return;
    event.preventDefault();
    const heading = document.getElementById(link.dataset.tocId);
    const cards = Array.from(document.querySelectorAll('#pagesWrapper .doc-page'));
    const pageIndex = heading && heading.closest('.doc-page')
      ? cards.indexOf(heading.closest('.doc-page'))
      : Number(link.dataset.tocPage);
    if (!Number.isInteger(pageIndex) || !pages[pageIndex]) return;
    activePageIndex = pageIndex;
    if (typeof highlightActivePage === 'function') highlightActivePage();
    if (typeof updateModeUI === 'function') updateModeUI();
    if (heading) heading.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  const setupModal = document.createElement('div');
  setupModal.className = 'modal-backdrop';
  setupModal.id = 'wordProPageSetupModal';
  setupModal.setAttribute('role', 'dialog');
  setupModal.setAttribute('aria-modal', 'true');
  setupModal.setAttribute('aria-label', 'Page Setup');
  setupModal.innerHTML = [
    '<div class="modal-card" style="max-width:430px;display:flex;flex-direction:column;gap:14px;">',
    '<div style="display:flex;justify-content:space-between;align-items:center;"><strong>Page Setup</strong>',
    '<button class="tool-btn" type="button" id="wordProSetupClose" aria-label="Close">✕</button></div>',
    '<label class="word-pro-field">Page Size<select class="input-sm" id="wordProPageSize"><option>A4</option><option>Letter</option><option>Legal</option></select></label>',
    '<label class="word-pro-field">Orientation<select class="input-sm" id="wordProOrientation"><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select></label>',
    '<label class="word-pro-field">Margins<select class="input-sm" id="wordProPageMargins"><option value="normal">Normal</option><option value="narrow">Narrow</option><option value="wide">Wide</option></select></label>',
    '<p class="word-pro-dialog-note">This applies to all document pages and is included in PDF export. Slide dimensions are unchanged.</p>',
    '<div style="display:flex;justify-content:flex-end;gap:8px;"><button class="btn" type="button" id="wordProSetupCancel">Cancel</button>',
    '<button class="btn btn-primary" type="button" id="wordProSetupApply">Apply</button></div></div>'
  ].join('');
  document.body.appendChild(setupModal);
  $('wordProSetupClose').addEventListener('click', closePageSetup);
  $('wordProSetupCancel').addEventListener('click', closePageSetup);
  $('wordProSetupApply').addEventListener('click', applyPageSetup);
  setupModal.addEventListener('click', event => { if (event.target === setupModal) closePageSetup(); });

  if (typeof window.buildPaletteCommands === 'function') {
    const previousBuildPalette = window.buildPaletteCommands;
    window.buildPaletteCommands = function () {
      previousBuildPalette.apply(this, arguments);
      const commands = [
        { label: 'Line Spacing: 1.0', run: () => { $('wordProLineSpacing').value = '1'; applyLineSpacing('1'); } },
        { label: 'Line Spacing: 1.15', run: () => { $('wordProLineSpacing').value = '1.15'; applyLineSpacing('1.15'); } },
        { label: 'Line Spacing: 1.5', run: () => { $('wordProLineSpacing').value = '1.5'; applyLineSpacing('1.5'); } },
        { label: 'Line Spacing: 2.0', run: () => { $('wordProLineSpacing').value = '2'; applyLineSpacing('2'); } },
        { label: 'Paragraph Spacing: Compact (0 / 4pt)', run: () => setParagraphSpacing(0, 4) },
        { label: 'Paragraph Spacing: Standard (0 / 10pt)', run: () => setParagraphSpacing(0, 10) },
        { label: 'Paragraph Spacing: Relaxed (6 / 14pt)', run: () => setParagraphSpacing(6, 14) },
        { label: 'Indent Selection', run: () => applyCommand('indent') },
        { label: 'Outdent Selection', run: () => applyCommand('outdent') },
        { label: 'Clear Formatting', run: clearFormatting },
        { label: 'Page Setup', run: openPageSetup },
        { label: 'Insert Table of Contents', run: insertTableOfContents },
        { label: 'Document Style: Clean Report', run: () => setWordStylePreset('clean-report', true) },
        { label: 'Document Style: Academic / IEEE', run: () => setWordStylePreset('academic-ieee', true) },
        { label: 'Document Style: Executive Memo', run: () => setWordStylePreset('executive-memo', true) }
      ];
      commands.forEach(command => {
        if (!paletteItems.some(item => item && item.label === command.label)) paletteItems.push({ kbd: '', ...command });
      });
    };
  }

  if (typeof window.clonePages === 'function') {
    const origClonePages = window.clonePages;
    window.clonePages = function (src) {
      const cloned = origClonePages.apply(this, arguments);
      if (Array.isArray(src) && Array.isArray(cloned)) {
        for (let i = 0; i < cloned.length; i++) {
          if (src[i] && src[i].pageSetup && typeof src[i].pageSetup === 'object') {
            cloned[i].pageSetup = { ...src[i].pageSetup };
          }
        }
      }
      return cloned;
    };
  }

  window.insertKaakithamTableOfContents = insertTableOfContents;
  window.setKaakithamParagraphSpacing = setParagraphSpacing;
  window.setParagraphSpacing = setParagraphSpacing;
  window.getKaakithamPageSetup = pageSetup;
  window.syncKaakithamPageMargins = syncMarginsPreset;
  window.setKaakithamWordStylePreset = setWordStylePreset;
})();
