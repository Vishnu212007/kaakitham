/* Word-style layout and formatting add-on for Kaakitham. */
(function () {
  const $ = id => document.getElementById(id);
  const sizes = {
    A4: [794, 1123, 595.28, 841.89],
    Letter: [816, 1056, 612, 792],
    Legal: [816, 1344, 612, 1008],
    A5: [559, 794, 419.53, 595.28]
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
    'body[data-word-style-preset="clean-report"] .doc-page:not(.ppt-slide):not(.kt-imported-docx) .page-editable{font-family:Calibri,Inter,"Noto Sans Tamil","Noto Sans Devanagari",system-ui,sans-serif;line-height:1.45;color:#1e293b;}',
    'body[data-word-style-preset="clean-report"] .doc-page:not(.ppt-slide):not(.kt-imported-docx) .page-editable h1{color:#312e81;border-bottom:2px solid #4f46e5;padding-bottom:6px;margin-bottom:12px;}',
    'body[data-word-style-preset="clean-report"] .doc-page:not(.ppt-slide):not(.kt-imported-docx) .page-editable h2{color:#4338ca;margin-top:16px;}',
    '.doc-page.kt-imported-docx .page-editable p,.doc-page.kt-imported-docx .page-editable h1,.doc-page.kt-imported-docx .page-editable h2,.doc-page.kt-imported-docx .page-editable h3{margin-top:0;margin-bottom:2pt;}',
    '.doc-page.kt-imported-docx .page-editable h1,.doc-page.kt-imported-docx .page-editable h2,.doc-page.kt-imported-docx .page-editable h3{color:#0f172a;font-size:inherit;}',
    'body[data-word-style-preset="academic-ieee"] .doc-page:not(.ppt-slide) .page-editable{font-family:"Times New Roman",Georgia,"Noto Serif",serif;line-height:1.5;color:#0f172a;text-align:justify;}',
    'body[data-word-style-preset="academic-ieee"] .doc-page:not(.ppt-slide) .page-editable h1{text-align:center;font-size:1.55rem;letter-spacing:.01em;color:#0f172a;border-bottom:1px solid #94a3b8;padding-bottom:8px;}',
    'body[data-word-style-preset="academic-ieee"] .doc-page:not(.ppt-slide) .page-editable h2{font-size:1.15rem;text-transform:uppercase;letter-spacing:.04em;color:#1e293b;margin-top:14px;}',
    'body[data-word-style-preset="executive-memo"] .doc-page:not(.ppt-slide) .page-editable{font-family:"Segoe UI",Inter,"Noto Sans Tamil","Noto Sans Devanagari",system-ui,sans-serif;line-height:1.55;color:#1e293b;}',
    'body[data-word-style-preset="executive-memo"] .doc-page:not(.ppt-slide) .page-editable h1{color:#0f766e;border-left:4px solid #0d9488;padding-left:10px;}',
    'body[data-word-style-preset="executive-memo"] .doc-page:not(.ppt-slide) .page-editable h2{color:#0f766e;margin-top:16px;}',
    'body[data-word-style-preset="classic-letter"] .doc-page:not(.ppt-slide) .page-editable{font-family:"Times New Roman",Tinos,Georgia,serif;font-size:16px;line-height:1.55;color:#111827;}',
    'body[data-word-style-preset="classic-letter"] .doc-page:not(.ppt-slide) .page-editable h1{font-family:"Times New Roman",Tinos,Georgia,serif;font-size:24px;color:#0f172a;letter-spacing:.01em;}',
    'body[data-word-style-preset="classic-letter"] .doc-page:not(.ppt-slide) .page-editable h2{font-family:"Times New Roman",Tinos,Georgia,serif;font-size:18px;color:#1e293b;margin-top:14px;}',
    'body[data-word-doc-font] .doc-page:not(.ppt-slide) .page-editable,body[data-word-doc-font] .doc-page:not(.ppt-slide) .page-editable p:not([style*="font-family"]),body[data-word-doc-font] .doc-page:not(.ppt-slide) .page-editable li:not([style*="font-family"]),body[data-word-doc-font] .doc-page:not(.ppt-slide) .page-editable h1:not([style*="font-family"]),body[data-word-doc-font] .doc-page:not(.ppt-slide) .page-editable h2:not([style*="font-family"]),body[data-word-doc-font] .doc-page:not(.ppt-slide) .page-editable h3:not([style*="font-family"]){font-family:var(--word-doc-font)!important;}',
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
      '<option value="clean-report">Style: Clean Report</option><option value="classic-letter">Style: Classic Letter (Times New Roman)</option><option value="academic-ieee">Style: Academic / IEEE</option><option value="executive-memo">Style: Executive Memo</option></select>'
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

  const VALID_WORD_STYLE_PRESETS = ['clean-report', 'classic-letter', 'academic-ieee', 'executive-memo'];
  const PRESET_DEFAULT_FONTS = {
    'clean-report': 'Calibri, Inter, sans-serif',
    'classic-letter': 'Times New Roman, Tinos, Georgia, serif',
    'academic-ieee': 'Times New Roman, Tinos, Georgia, serif',
    'executive-memo': 'Inter, sans-serif'
  };

  function primaryFontName(fontVal) {
    return String(fontVal || '').split(',')[0].replace(/['"]/g, '').trim();
  }

  function matchSelectByFont(sel, fontVal) {
    if (!sel) return '';
    const raw = String(fontVal || '').trim();
    if (!raw || raw === 'auto') {
      return sel.querySelector('option[value="auto"]') ? 'auto' : '';
    }
    const direct = Array.from(sel.options).find(opt => opt.value === raw);
    if (direct) return direct.value;
    const target = primaryFontName(raw).toLowerCase();
    if (!target) return '';
    const matched = Array.from(sel.options).find(opt => primaryFontName(opt.value).toLowerCase() === target);
    return matched ? matched.value : '';
  }

  function syncFontFamilySelectFromDoc(docFontStack, preset) {
    const famSel = $('fontFamilySelect');
    if (!famSel || document.activeElement === famSel) return;
    const activePreset = VALID_WORD_STYLE_PRESETS.includes(preset)
      ? preset
      : ((document.body && document.body.getAttribute('data-word-style-preset')) || 'clean-report');
    const targetFont = (docFontStack && docFontStack !== 'auto')
      ? docFontStack
      : (PRESET_DEFAULT_FONTS[activePreset] || 'Calibri, Inter, sans-serif');
    const matchedVal = matchSelectByFont(famSel, targetFont);
    if (matchedVal) famSel.value = matchedVal;
  }

  function setWordDocFont(fontValue, notifyUser, options) {
    const opts = options || {};
    const val = String(fontValue || '').trim();
    const primary = primaryFontName(val);
    const isAuto = !val || val === 'auto' || primary.toLowerCase() === 'auto';
    const canonicalVal = isAuto ? 'auto' : (matchSelectByFont($('wordProDocFont') || $('fontFamilySelect'), val) || val);
    if (isAuto) {
      document.documentElement.style.removeProperty('--word-doc-font');
      if (document.body) document.body.removeAttribute('data-word-doc-font');
    } else {
      document.documentElement.style.setProperty('--word-doc-font', canonicalVal);
      if (document.body) document.body.setAttribute('data-word-doc-font', canonicalVal);
    }
    if ($('wordProDocFont')) {
      const m = matchSelectByFont($('wordProDocFont'), canonicalVal);
      $('wordProDocFont').value = m || 'auto';
    }
    if ($('mswDocFont')) {
      const m = matchSelectByFont($('mswDocFont'), canonicalVal);
      $('mswDocFont').value = m || 'auto';
    }
    syncFontFamilySelectFromDoc(isAuto ? null : canonicalVal);
    let pageChanged = false;
    if (!opts.skipPageUpdate && typeof pages !== 'undefined' && Array.isArray(pages)) {
      pages.forEach(p => {
        if (p && !p.isSlide) {
          p.pageSetup = Object.assign({ size: 'A4', orientation: 'portrait' }, p.pageSetup || {});
          if (isAuto) {
            if (p.pageSetup.fontFamily) { delete p.pageSetup.fontFamily; pageChanged = true; }
            if (p.pageSetup.baseFontCss) { delete p.pageSetup.baseFontCss; pageChanged = true; }
          } else {
            if (p.pageSetup.fontFamily !== primary) {
              p.pageSetup.fontFamily = primary;
              pageChanged = true;
            }
            if (p.pageSetup.baseFontCss) {
              p.pageSetup.baseFontCss = canonicalVal;
            }
          }
        }
      });
      if (pageChanged && !opts.skipHistory) {
        if (typeof pushHistorySnapshot === 'function') pushHistorySnapshot();
        if (typeof scheduleAutosave === 'function') scheduleAutosave();
      }
    }
    if (notifyUser) {
      const label = isAuto ? 'Style Preset Default' : primary;
      showToast(`Document font: ${label}`);
    }
    return isAuto ? 'auto' : canonicalVal;
  }

  function setWordStylePreset(preset, notifyUser, options) {
    const opts = options || {};
    const normalized = VALID_WORD_STYLE_PRESETS.includes(preset) ? preset : 'clean-report';
    if (document.body) document.body.setAttribute('data-word-style-preset', normalized);
    const sel = $('wordProStylePreset');
    if (sel && sel.value !== normalized) sel.value = normalized;
    const hasExplicitDocFont = !!(document.body && document.body.getAttribute('data-word-doc-font'));
    if (!hasExplicitDocFont) {
      syncFontFamilySelectFromDoc(null, normalized);
    }
    let pageChanged = false;
    if (!opts.skipPageUpdate && typeof pages !== 'undefined' && Array.isArray(pages)) {
      pages.forEach(p => {
        if (p && !p.isSlide) {
          p.pageSetup = Object.assign({ size: 'A4', orientation: 'portrait' }, p.pageSetup || {});
          if (p.pageSetup.stylePreset !== normalized) {
            p.pageSetup.stylePreset = normalized;
            pageChanged = true;
          }
        }
      });
      if (pageChanged && !opts.skipHistory) {
        if (typeof pushHistorySnapshot === 'function') pushHistorySnapshot();
        if (typeof scheduleAutosave === 'function') scheduleAutosave();
      }
    }
    if (notifyUser) {
      const labelMap = {
        'clean-report': 'Clean Report',
        'classic-letter': 'Classic Letter (Times New Roman)',
        'academic-ieee': 'Academic / IEEE',
        'executive-memo': 'Executive Memo'
      };
      showToast(`Document style: ${labelMap[normalized] || 'Clean Report'}`);
    }
    return normalized;
  }

  function syncWordDocStateFromPages() {
    const isEditor = typeof viewMode === 'undefined' || viewMode === 'editor';
    const hasPages = typeof pages !== 'undefined' && Array.isArray(pages) && pages.length > 0;
    const isPpt = (typeof docMode !== 'undefined' && docMode === 'ppt') ||
      (hasPages && pages[activePageIndex] && pages[activePageIndex].isSlide);
    if (!isEditor || !hasPages || isPpt) {
      setWordStylePreset('clean-report', false, { skipPageUpdate: true, skipHistory: true });
      setWordDocFont('auto', false, { skipPageUpdate: true, skipHistory: true });
      return;
    }
    const active = (pages[activePageIndex] && !pages[activePageIndex].isSlide)
      ? pages[activePageIndex]
      : pages.find(p => p && !p.isSlide);
    const setup = active && active.pageSetup && typeof active.pageSetup === 'object' ? active.pageSetup : {};
    const preset = VALID_WORD_STYLE_PRESETS.includes(setup.stylePreset) ? setup.stylePreset : 'clean-report';
    setWordStylePreset(preset, false, { skipPageUpdate: true, skipHistory: true });
    const pageFont = setup.fontFamily || setup.baseFontCss || '';
    if (pageFont && pageFont !== 'auto') {
      setWordDocFont(pageFont, false, { skipPageUpdate: true, skipHistory: true });
    } else {
      setWordDocFont('auto', false, { skipPageUpdate: true, skipHistory: true });
    }
  }

  try {
    localStorage.removeItem('kaakitham_word_doc_font_v1');
    localStorage.removeItem('kaakitham_word_style_preset_v1');
  } catch (_) {}
  setWordStylePreset('clean-report', false, { skipPageUpdate: true, skipHistory: true });
  setWordDocFont('auto', false, { skipPageUpdate: true, skipHistory: true });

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

  function applySpacingStyle(styleProp, cssAttrName, value, labelPrefix, scope) {
    const raw = String(value == null ? '' : value).trim();
    const isReset = !raw || raw === 'normal' || raw === '0' || raw === '0px' || raw === '0em';
    const cssVal = isReset ? '' : raw;

    if (scope === 'document' && Array.isArray(pages)) {
      if (typeof syncAllEditablesToState === 'function') syncAllEditablesToState();
      pages.forEach(p => {
        if (!p || p.isSlide) return;
        const holder = document.createElement('div');
        holder.innerHTML = p.html || '';
        const blocks = holder.querySelectorAll('p,h1,h2,h3,h4,h5,h6,li,blockquote,pre,div.kt-callout');
        blocks.forEach(b => { b.style[styleProp] = cssVal; });
        p.html = holder.innerHTML;
      });
      if (typeof renderPages === 'function') renderPages();
      if (typeof pushHistorySnapshot === 'function') pushHistorySnapshot();
      if (typeof scheduleAutosave === 'function') scheduleAutosave();
      showToast(`${labelPrefix} (all pages): ${isReset ? 'Normal' : cssVal}`);
      return;
    }

    const editable = activeEditable();
    if (!editable) return showToast('Open a document page first');
    const selection = window.getSelection();
    const hasCursor = selection && selection.rangeCount > 0 && editable.contains(selection.anchorNode);

    if (hasCursor && !selection.isCollapsed) {
      const range = selection.getRangeAt(0);
      const fragment = range.extractContents();
      Array.from(fragment.querySelectorAll(`[style*="${cssAttrName}"]`)).forEach(el => {
        el.style[styleProp] = '';
      });
      if (isReset) {
        range.insertNode(fragment);
      } else {
        const span = document.createElement('span');
        span.style[styleProp] = cssVal;
        span.appendChild(fragment);
        range.insertNode(span);
        const nextRange = document.createRange();
        nextRange.selectNodeContents(span);
        selection.removeAllRanges();
        selection.addRange(nextRange);
      }
      saveChange(editable);
      showToast(`${labelPrefix}: ${isReset ? 'Normal' : cssVal}`);
      return;
    }

    const blocks = Array.from(editable.querySelectorAll('p,h1,h2,h3,h4,h5,h6,li,blockquote,pre,div.kt-callout'));
    let targets = [];
    if (hasCursor) {
      const anchorEl = selection.anchorNode.nodeType === 1 ? selection.anchorNode : selection.anchorNode.parentElement;
      const closest = anchorEl && anchorEl.closest('p,h1,h2,h3,h4,h5,h6,li,blockquote,pre,div.kt-callout');
      if (closest && editable.contains(closest)) targets = [closest];
    }
    if (!targets.length) targets = blocks;
    (targets.length ? targets : [editable]).forEach(block => { block.style[styleProp] = cssVal; });
    saveChange(editable);
    showToast(`${labelPrefix}: ${isReset ? 'Normal' : cssVal}`);
  }

  function setWordSpacing(value, scope) {
    applySpacingStyle('wordSpacing', 'word-spacing', value, 'Word spacing', scope);
  }

  function setLetterSpacing(value, scope) {
    applySpacingStyle('letterSpacing', 'letter-spacing', value, 'Letter spacing', scope);
  }

  function setPageFormatQuick(size, orientation, notifyUser) {
    if (!Array.isArray(pages) || !pages.some(p => !p.isSlide)) {
      if (notifyUser) showToast('Page format applies to document pages');
      return;
    }
    if (typeof syncAllEditablesToState === 'function') syncAllEditablesToState();
    const validSize = Object.prototype.hasOwnProperty.call(sizes, size) ? size : 'A4';
    const validOrient = orientation === 'landscape' ? 'landscape' : 'portrait';
    pages.forEach(page => {
      if (page && !page.isSlide) {
        const prev = page.pageSetup && typeof page.pageSetup === 'object' ? page.pageSetup : {};
        page.pageSetup = Object.assign({}, prev, { size: validSize, orientation: validOrient });
      }
    });
    if (typeof renderPages === 'function') renderPages();
    if (typeof window.applyZoomLayout === 'function') window.applyZoomLayout();
    document.dispatchEvent(new CustomEvent('kaakitham:pagesetup', { detail: { size: validSize, orientation: validOrient } }));
    if (typeof pushHistorySnapshot === 'function') pushHistorySnapshot();
    if (typeof scheduleAutosave === 'function') scheduleAutosave();
    if (notifyUser) showToast(`${validSize} ${validOrient} view applied`);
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
    const fontField = $('wordProDocFont');
    if (fontField) {
      const pageFont = activePage && activePage.pageSetup && (activePage.pageSetup.fontFamily || activePage.pageSetup.baseFontCss);
      const matched = pageFont ? matchSelectByFont(fontField, pageFont) : 'auto';
      fontField.value = matched || 'auto';
    }
    $('wordProPageSetupModal').classList.add('open');
  }

  function closePageSetup() {
    $('wordProPageSetupModal').classList.remove('open');
  }

  function applyPageSetup() {
    if (typeof syncAllEditablesToState === 'function') syncAllEditablesToState();
    const fontField = $('wordProDocFont');
    const setup = {
      size: $('wordProPageSize').value,
      orientation: $('wordProOrientation').value
    };
    const nextFontVal = fontField ? fontField.value : 'auto';
    const nextFontPrimary = nextFontVal && nextFontVal !== 'auto' ? primaryFontName(nextFontVal) : '';
    pages.forEach(page => {
      if (!page.isSlide) {
        const next = Object.assign({}, page.pageSetup || {}, setup);
        if (nextFontPrimary) {
          next.fontFamily = nextFontPrimary;
        } else {
          delete next.fontFamily;
          delete next.baseFontCss;
        }
        page.pageSetup = next;
      }
    });
    if (fontField) setWordDocFont(nextFontVal, false, { skipPageUpdate: true, skipHistory: true });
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
    '<label class="word-pro-field">Page Size<select class="input-sm" id="wordProPageSize"><option value="A4">A4 (210 × 297 mm)</option><option value="Letter">Letter (8.5 × 11 in)</option><option value="Legal">Legal (8.5 × 14 in)</option><option value="A5">A5 (148 × 210 mm)</option></select></label>',
    '<label class="word-pro-field">Orientation<select class="input-sm" id="wordProOrientation"><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select></label>',
    '<label class="word-pro-field">Margins<select class="input-sm" id="wordProPageMargins"><option value="normal">Normal</option><option value="narrow">Narrow</option><option value="wide">Wide</option></select></label>',
    '<label class="word-pro-field">Document Letter Type (Default Font)<select class="input-sm" id="wordProDocFont"><option value="auto">Auto (Preset Default)</option><option value="Times New Roman, Tinos, Georgia, serif">Times New Roman</option><option value="Book Antiqua, Palatino Linotype, Palatino, Georgia, serif">Book Antiqua</option><option value="Baskerville, Libre Baskerville, Georgia, serif">Baskerville</option><option value="Cambria, Georgia, serif">Cambria</option><option value="Georgia, serif">Georgia</option><option value="Garamond, Noto Serif, serif">Garamond</option><option value="Lora, Noto Serif, Georgia, serif">Lora</option><option value="Merriweather, Georgia, serif">Merriweather</option><option value="Century Schoolbook, Noto Serif, Georgia, serif">Century Schoolbook</option><option value="Calibri, Inter, sans-serif">Calibri</option><option value="Arial, Helvetica, sans-serif">Arial</option><option value="Inter, sans-serif">Inter</option><option value="Verdana, sans-serif">Verdana</option><option value="Tahoma, Geneva, sans-serif">Tahoma</option><option value="Trebuchet MS, Helvetica, sans-serif">Trebuchet MS</option><option value="Courier New, JetBrains Mono, monospace">Courier New</option></select></label>',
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
        { label: 'Page Format: A4 Portrait', run: () => setPageFormatQuick('A4', 'portrait', true) },
        { label: 'Page Format: A4 Landscape', run: () => setPageFormatQuick('A4', 'landscape', true) },
        { label: 'Document Font: Times New Roman', run: () => setWordDocFont('Times New Roman, Tinos, Georgia, serif', true) },
        { label: 'Word Spacing: Normal', run: () => setWordSpacing('normal') },
        { label: 'Word Spacing: Relaxed (+2px)', run: () => setWordSpacing('2px') },
        { label: 'Word Spacing: Wide (+5px)', run: () => setWordSpacing('5px') },
        { label: 'Letter Spacing: Normal', run: () => setLetterSpacing('normal') },
        { label: 'Letter Spacing: Expanded (+0.04em)', run: () => setLetterSpacing('0.04em') },
        { label: 'Insert Table of Contents', run: insertTableOfContents },
        { label: 'Document Style: Clean Report', run: () => setWordStylePreset('clean-report', true) },
        { label: 'Document Style: Classic Letter (Times New Roman)', run: () => setWordStylePreset('classic-letter', true) },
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

  if (typeof window.renderPages === 'function') {
    const origRenderPages = window.renderPages;
    window.renderPages = function () {
      syncWordDocStateFromPages();
      return origRenderPages.apply(this, arguments);
    };
  }

  if (typeof window.setViewMode === 'function') {
    const origSetViewMode = window.setViewMode;
    window.setViewMode = function () {
      const res = origSetViewMode.apply(this, arguments);
      syncWordDocStateFromPages();
      return res;
    };
  }

  window.insertKaakithamTableOfContents = insertTableOfContents;
  window.setKaakithamParagraphSpacing = setParagraphSpacing;
  window.setParagraphSpacing = setParagraphSpacing;
  window.getKaakithamPageSetup = pageSetup;
  window.syncKaakithamPageMargins = syncMarginsPreset;
  window.setKaakithamWordStylePreset = setWordStylePreset;
  window.setKaakithamWordSpacing = setWordSpacing;
  window.setKaakithamLetterSpacing = setLetterSpacing;
  window.setKaakithamDocFont = setWordDocFont;
  window.syncKaakithamWordDocState = syncWordDocStateFromPages;
  window.setKaakithamPageFormat = setPageFormatQuick;
})();
