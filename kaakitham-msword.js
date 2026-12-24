/* Microsoft Word-inspired ribbon, navigation outline, review tools, ruler, PDF Studio hub, and status bar. */
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const STORE = 'kaakitham_msword_v1';
  const GOAL_STORE = 'kaakitham_word_goal_v1';
  const TABS = ['Home', 'Insert', 'Layout', 'Review', 'View', 'PDF Studio'];
  const SYMBOLS = ['©', '®', '™', '§', '°', '±', '×', '÷', '≤', '≥', '≠', '≈', '∞', '√', '∑', 'π', 'Ω', 'µ', '→', '←', '✓', '✗', '•', '—'];
  const trackedClass = { insert: 'kt-ins', delete: 'kt-del' };
  const PAGE_CM = {
    A4: [21, 29.7],
    Letter: [21.59, 27.94],
    Legal: [21.59, 35.56],
    A5: [14.8, 21]
  };

  let settings = readSettings();
  let activeTab = settings.tab;
  let navView = settings.navView;
  let savedRange = null;
  let formatPainterStyle = null;
  let formatPainterArmed = false;
  let pendingFontSize = null;
  let tablePicker = null;
  let symbolPicker = null;
  let tableTools = null;
  let tableToolCell = null;
  let columnResize = null;
  let resizeTargetCell = null;
  let ruler = null;
  let lastRulerKey = '';
  let rulerUnit = settings.rulerUnit;
  let wordCountModal = null;
  let preflightModal = null;
  let zenPill = null;
  let zenModeActive = false;
  let wordGoal = readWordGoal();
  let lastWordCount = 0;
  let changePopover = null;
  let activeChangeNode = null;
  let activeChangeCursor = -1;
  let outlineListEl = null;
  let outlineDebounce = null;
  let ribbonPanels = null;
  let tabButtons = {};

  // Read Aloud state
  let speechBlocks = [];
  let speechIndex = 0;
  let speechState = 'idle'; // 'idle' | 'playing' | 'paused'
  let speechUtterance = null;
  let speakingBlockEl = null;

  function readWordGoal() {
    try {
      const n = parseInt(localStorage.getItem(GOAL_STORE) || '0', 10);
      return Number.isFinite(n) && n > 0 ? n : 0;
    } catch (_) {
      return 0;
    }
  }

  function saveWordGoal(val) {
    wordGoal = Math.max(0, Math.round(Number(val) || 0));
    try {
      localStorage.setItem(GOAL_STORE, String(wordGoal));
    } catch (_) {}
    updateStatusWordCount();
  }

  function readSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) || '{}');
      const rawTab = saved.tab === 'JOPDF' ? 'PDF Studio' : saved.tab;
      return {
        tab: TABS.includes(rawTab) ? rawTab : 'Home',
        navView: saved.navView === 'outline' ? 'outline' : 'pages',
        spellcheck: saved.spellcheck !== false,
        trackChanges: !!saved.trackChanges,
        layout: saved.layout === 'web' ? 'web' : 'print',
        showRuler: saved.showRuler !== false,
        rulerUnit: saved.rulerUnit === 'in' ? 'in' : 'cm'
      };
    } catch (error) {
      console.warn('[Kaakitham MS Word] Could not read editor preferences', error);
      return { tab: 'Home', navView: 'pages', spellcheck: true, trackChanges: false, layout: 'print', showRuler: true, rulerUnit: 'cm' };
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(STORE, JSON.stringify(settings));
    } catch (error) {
      console.warn('[Kaakitham MS Word] Could not save editor preferences', error);
    }
  }

  function notify(message) {
    if (typeof showToast === 'function') showToast(message);
  }

  function inEditor() {
    return typeof viewMode === 'undefined' || viewMode === 'editor';
  }

  function currentPage() {
    return Array.isArray(pages) ? pages[activePageIndex] : null;
  }

  function isSlideMode() {
    const page = currentPage();
    return (typeof docMode !== 'undefined' && docMode === 'ppt') || !!(page && page.isSlide);
  }

  function wordModeVisible() {
    return inEditor() && Array.isArray(pages) && pages.length > 0 && !isSlideMode();
  }

  function activeEditable() {
    const card = document.querySelectorAll('#pagesWrapper .doc-page')[activePageIndex];
    return card ? card.querySelector('.page-editable') : null;
  }

  function getPagePhysicalCm(page) {
    const setup = page && page.pageSetup ? page.pageSetup : {};
    const pair = PAGE_CM[setup.size] || PAGE_CM.A4;
    return setup.orientation === 'landscape' ? pair[1] : pair[0];
  }

  function getActiveMargins() {
    const bodyAttr = document.body.dataset.pageMargins;
    if (bodyAttr === 'narrow' || bodyAttr === 'wide' || bodyAttr === 'normal') return bodyAttr;
    const sel = $('batchMarginsSelect');
    if (sel && sel.value) return sel.value;
    return 'normal';
  }

  function updateDrawerOffset() {
    const header = document.querySelector('.top-taskbar');
    const tabs = $('mswTabs');
    const ribbon = $('editRibbon');
    const h1 = header ? header.getBoundingClientRect().height : 56;
    const h2 = (tabs && tabs.classList.contains('open')) ? tabs.getBoundingClientRect().height : 0;
    const h3 = (ribbon && ribbon.classList.contains('open')) ? ribbon.getBoundingClientRect().height : 0;
    const topPx = Math.max(56, Math.ceil(h1 + h2 + h3));
    document.documentElement.style.setProperty('--msw-drawer-top', `${topPx}px`);
  }

  function syncFormattingControlsToSelection() {
    const selection = window.getSelection();
    if (!selection || !selection.rangeCount) return;
    const node = selection.anchorNode;
    const el = node ? (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement) : null;
    if (!el || !el.closest('#pagesWrapper .page-editable')) return;

    const cs = window.getComputedStyle(el);
    const sizeInput = $('mswFontSize');
    if (sizeInput && document.activeElement !== sizeInput && cs.fontSize) {
      const pt = Math.round(parseFloat(cs.fontSize) * 72 / 96);
      if (Number.isFinite(pt) && pt >= 8 && pt <= 72) {
        sizeInput.value = String(pt);
      }
    }

    const block = el.closest('h1,h2,h3,blockquote,pre,p,div');
    const blockSel = $('blockSelect');
    if (blockSel && block && document.activeElement !== blockSel) {
      const tag = block.tagName.toUpperCase();
      if (['H1', 'H2', 'H3', 'BLOCKQUOTE', 'PRE'].includes(tag)) {
        blockSel.value = tag;
      } else if (tag === 'P') {
        blockSel.value = 'P';
      }
    }

    const famSel = $('fontFamilySelect');
    if (famSel && document.activeElement !== famSel && cs.fontFamily) {
      const lower = cs.fontFamily.toLowerCase();
      const match = Array.from(famSel.options).find(opt => {
        const key = opt.value.split(',')[0].replace(/['"]/g, '').trim().toLowerCase();
        return key && lower.includes(key);
      });
      if (match) famSel.value = match.value;
    }

    const spaceBefore = $('mswSpaceBefore');
    const spaceAfter = $('mswSpaceAfter');
    if (block && spaceBefore && document.activeElement !== spaceBefore) {
      const mt = parseFloat(block.style.marginTop || '0');
      const pt = block.style.marginTop.endsWith('pt') ? Math.round(mt) : Math.round(mt * 72 / 96);
      const opt = Array.from(spaceBefore.options).find(o => Number(o.value) === pt);
      spaceBefore.value = opt ? opt.value : '';
    }
    if (block && spaceAfter && document.activeElement !== spaceAfter) {
      const mb = parseFloat(block.style.marginBottom || '0');
      const pt = block.style.marginBottom.endsWith('pt') ? Math.round(mb) : Math.round(mb * 72 / 96);
      const opt = Array.from(spaceAfter.options).find(o => Number(o.value) === pt);
      spaceAfter.value = opt ? opt.value : '';
    }

    const wsSel = $('mswWordSpacing');
    if (wsSel && document.activeElement !== wsSel) {
      const wsEl = el.closest('[style*="word-spacing"]') || block;
      const inlineWs = wsEl && wsEl.style ? wsEl.style.wordSpacing : '';
      wsSel.value = inlineWs && Array.from(wsSel.options).some(o => o.value === inlineWs) ? inlineWs : 'normal';
    }
    const lsSel = $('mswLetterSpacing');
    if (lsSel && document.activeElement !== lsSel) {
      const lsEl = el.closest('[style*="letter-spacing"]') || block;
      const inlineLs = lsEl && lsEl.style ? lsEl.style.letterSpacing : '';
      lsSel.value = inlineLs && Array.from(lsSel.options).some(o => o.value === inlineLs) ? inlineLs : 'normal';
    }
  }

  function saveRange() {
    const selection = window.getSelection();
    if (selection && selection.rangeCount) {
      const range = selection.getRangeAt(0);
      const node = range.commonAncestorContainer;
      const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
      if (element && element.closest('#pagesWrapper .page-editable')) savedRange = range.cloneRange();
    }
    updateTableTools();
    syncFormattingControlsToSelection();
  }

  function selectionHost(range) {
    if (!range) return null;
    const node = range.commonAncestorContainer;
    const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    return element ? element.closest('#pagesWrapper .page-editable') : null;
  }

  function getEditorRange(focusEnd) {
    const selection = window.getSelection();
    if (selection && selection.rangeCount) {
      const range = selection.getRangeAt(0);
      if (selectionHost(range)) return range.cloneRange();
    }
    if (savedRange && savedRange.startContainer.isConnected && selectionHost(savedRange)) return savedRange.cloneRange();
    const editor = activeEditable();
    if (!editor) return null;
    const range = document.createRange();
    range.selectNodeContents(editor);
    range.collapse(!focusEnd);
    editor.focus();
    const nextSelection = window.getSelection();
    nextSelection.removeAllRanges();
    nextSelection.addRange(range);
    savedRange = range.cloneRange();
    return range;
  }

  function restoreRange(range) {
    const selection = window.getSelection();
    if (!range || !selection) return false;
    const host = selectionHost(range);
    if (!host) return false;
    host.focus();
    selection.removeAllRanges();
    selection.addRange(range);
    savedRange = range.cloneRange();
    return true;
  }

  function rangeOutsideTrackedChanges(range, host) {
    const node = range.startContainer;
    const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    const deleted = element && element.closest('#pagesWrapper .page-editable del.kt-del');
    const insertion = element && element.closest('#pagesWrapper .page-editable ins.kt-ins');
    const target = insertion && host.contains(insertion) ? insertion : deleted;
    if (!target || !host.contains(target)) return range;
    const nextRange = document.createRange();
    nextRange.setStartAfter(target);
    nextRange.collapse(true);
    return nextRange;
  }

  function commitDocumentChange() {
    if (typeof syncAllEditablesToState === 'function') syncAllEditablesToState();
    if (typeof pushHistorySnapshot === 'function') pushHistorySnapshot();
    if (typeof scheduleAutosave === 'function') scheduleAutosave();
    updateStatusBar();
    scheduleOutlineRefresh();
  }

  function dispatchEditorInput(host) {
    if (host) host.dispatchEvent(new Event('input', { bubbles: true }));
    commitDocumentChange();
  }

  function insertHtmlAtSelection(html) {
    let range = getEditorRange(true);
    const host = selectionHost(range);
    if (!range || !host) return notify('Place the cursor in a document page first');
    range = rangeOutsideTrackedChanges(range, host);
    const template = document.createElement('template');
    template.innerHTML = html;
    const fragment = template.content;
    const lastNode = fragment.lastChild;
    range.deleteContents();
    range.insertNode(fragment);
    if (lastNode && lastNode.parentNode) {
      range.setStartAfter(lastNode);
      range.collapse(true);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      savedRange = range.cloneRange();
    }
    dispatchEditorInput(host);
  }

  function insertTextAtSelection(text) {
    let range = getEditorRange(true);
    const host = selectionHost(range);
    if (!range || !host) return notify('Place the cursor in a document page first');
    range = rangeOutsideTrackedChanges(range, host);
    range.deleteContents();
    const node = document.createTextNode(text);
    range.insertNode(node);
    range.setStartAfter(node);
    range.collapse(true);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    savedRange = range.cloneRange();
    dispatchEditorInput(host);
  }

  function selectedTextNodes(range, host) {
    const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let node;
    while ((node = walker.nextNode())) {
      if (!node.nodeValue || !range.intersectsNode(node)) continue;
      const start = range.startContainer === node ? range.startOffset : 0;
      const end = range.endContainer === node ? range.endOffset : node.nodeValue.length;
      if (end > start) nodes.push({ node, start, end });
    }
    return nodes;
  }

  function wrapSelectedText(range, wrapperFactory) {
    const host = selectionHost(range);
    if (!host || range.collapsed) return [];
    const selections = selectedTextNodes(range, host);
    const wrappers = [];
    for (let i = selections.length - 1; i >= 0; i--) {
      const part = selections[i];
      if (!part.node.parentNode) continue;
      if (part.end < part.node.nodeValue.length) part.node.splitText(part.end);
      const selected = part.node.splitText(part.start);
      const wrapper = wrapperFactory();
      selected.parentNode.replaceChild(wrapper, selected);
      wrapper.appendChild(selected);
      wrappers.push(wrapper);
    }
    wrappers.sort((a, b) => {
      const relation = a.compareDocumentPosition(b);
      return relation & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
    });
    if (wrappers.length) {
      const nextRange = document.createRange();
      nextRange.setStartBefore(wrappers[0]);
      nextRange.setEndAfter(wrappers[wrappers.length - 1]);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(nextRange);
      savedRange = nextRange.cloneRange();
    }
    return wrappers;
  }

  function applyTextStyle(styleMap, label) {
    const range = getEditorRange(false);
    const host = selectionHost(range);
    if (!range || !host) return notify('Select text in a document page first');
    if (range.collapsed) {
      if (styleMap.fontSize) {
        pendingFontSize = parseFloat(styleMap.fontSize);
        const input = $('mswFontSize');
        if (input) input.value = String(pendingFontSize);
        notify(`${pendingFontSize}pt will be used for new text`);
      } else {
        notify('Select text to apply formatting');
      }
      return;
    }
    pendingFontSize = null;
    const wrappers = wrapSelectedText(range, () => {
      const span = document.createElement('span');
      Object.keys(styleMap).forEach(key => { span.style[key] = styleMap[key]; });
      return span;
    });
    if (wrappers.length) {
      dispatchEditorInput(host);
      if (label) notify(`${label} applied`);
    }
  }

  function setFontSize(value) {
    const size = Math.round(Number(value));
    if (!Number.isFinite(size) || size < 8 || size > 72) {
      notify('Font size must be between 8pt and 72pt');
      return;
    }
    const input = $('mswFontSize');
    if (input) input.value = String(size);
    pendingFontSize = size;
    applyTextStyle({ fontSize: `${size}pt` }, `${size}pt font size`);
  }

  function stepFontSize(delta) {
    const input = $('mswFontSize');
    const current = Math.round(Number(input && input.value) || pendingFontSize || 12);
    setFontSize(Math.max(8, Math.min(72, current + delta)));
  }

  function toggleSemanticTag(tag) {
    const range = getEditorRange(false);
    const host = selectionHost(range);
    if (!range || !host || range.collapsed) return notify('Select text first');
    const selection = window.getSelection();
    const anchor = selection.anchorNode.nodeType === Node.ELEMENT_NODE
      ? selection.anchorNode
      : selection.anchorNode.parentElement;
    const existing = anchor && anchor.closest(tag);
    if (existing && host.contains(existing)) {
      const parent = existing.parentNode;
      while (existing.firstChild) parent.insertBefore(existing.firstChild, existing);
      existing.remove();
    } else {
      wrapSelectedText(range, () => document.createElement(tag));
    }
    dispatchEditorInput(host);
  }

  function transformCase(type) {
    const range = getEditorRange(false);
    const host = selectionHost(range);
    if (!range || !host || range.collapsed) return notify('Select text to change its case');
    const fragment = range.cloneContents();
    const walker = document.createTreeWalker(fragment, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    let node;
    while ((node = walker.nextNode())) textNodes.push(node);
    textNodes.forEach(textNode => {
      let value = textNode.nodeValue || '';
      if (type === 'lower') value = value.toLocaleLowerCase();
      else if (type === 'upper') value = value.toLocaleUpperCase();
      else if (type === 'title') value = value.toLocaleLowerCase().replace(/(^|[\s([{'"-])([\p{L}\p{N}])/gu, (_, prefix, letter) => prefix + letter.toLocaleUpperCase());
      else value = value.toLocaleLowerCase().replace(/(^\s*|[.!?]\s+)([\p{L}])/gu, (_, prefix, letter) => prefix + letter.toLocaleUpperCase());
      textNode.nodeValue = value;
    });
    range.deleteContents();
    const lastNode = fragment.lastChild;
    range.insertNode(fragment);
    if (lastNode) range.setStartAfter(lastNode);
    range.collapse(true);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    savedRange = range.cloneRange();
    dispatchEditorInput(host);
  }

  function applyQuickStyle(styleName) {
    const range = getEditorRange(false);
    const host = selectionHost(range);
    if (!host) return notify('Place the cursor in a document page first');
    restoreRange(range);
    const tags = { Normal: 'P', Title: 'H1', Subtitle: 'P', 'Heading 1': 'H1', 'Heading 2': 'H2', Quote: 'BLOCKQUOTE' };
    document.execCommand('formatBlock', false, tags[styleName] || 'P');
    const selection = window.getSelection();
    const anchor = selection && selection.anchorNode
      ? (selection.anchorNode.nodeType === Node.ELEMENT_NODE ? selection.anchorNode : selection.anchorNode.parentElement)
      : null;
    const block = anchor && anchor.closest('p,h1,h2,h3,blockquote');
    if (block) {
      block.classList.remove('msw-title', 'msw-subtitle', 'kt-dropcap');
      if (styleName === 'Title') block.classList.add('msw-title');
      if (styleName === 'Subtitle') block.classList.add('msw-subtitle');
    }
    commitDocumentChange();
  }

  function insertChecklist() {
    if (!wordModeVisible()) return notify('Checklists are available in document pages');
    const range = getEditorRange(true);
    const host = selectionHost(range);
    if (!host) return notify('Place the cursor in a document page first');
    const node = range.startContainer;
    const el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    const list = el && el.closest('ul.kt-checklist');
    if (list && host.contains(list)) {
      const li = document.createElement('li');
      li.className = 'kt-checklist-item';
      li.innerHTML = '<input type="checkbox" class="kt-check-box" /> <span>Task item</span>';
      list.appendChild(li);
      const span = li.querySelector('span');
      const r = document.createRange();
      r.selectNodeContents(span);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
      savedRange = r.cloneRange();
      dispatchEditorInput(host);
      return;
    }
    insertHtmlAtSelection('<ul class="kt-checklist"><li class="kt-checklist-item"><input type="checkbox" class="kt-check-box" /> <span>Task item</span></li></ul><p><br></p>');
  }

  function insertCalloutBox() {
    if (!wordModeVisible()) return notify('Callout boxes are available in document pages');
    insertHtmlAtSelection('<div class="kt-callout"><p><strong>Note:</strong> Add a key highlight, tip, or summary here.</p></div><p><br></p>');
  }

  function toggleDropCap() {
    if (!wordModeVisible()) return notify('Drop Cap is available in document pages');
    const range = getEditorRange(false);
    const host = selectionHost(range);
    if (!range || !host) return notify('Place the cursor in a paragraph first');
    const node = range.startContainer;
    const el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    const block = el && el.closest('p,div');
    if (!block || !host.contains(block) || block === host) return notify('Place cursor inside a paragraph');
    block.classList.toggle('kt-dropcap');
    dispatchEditorInput(host);
    notify(block.classList.contains('kt-dropcap') ? 'Drop Cap applied' : 'Drop Cap removed');
  }

  function setParagraphSpacing(which, ptValue) {
    if (ptValue === '') return;
    const pt = Math.max(0, Math.min(48, Number(ptValue) || 0));
    const editor = activeEditable();
    if (!editor) return notify('Open a document page first');
    const selection = window.getSelection();
    const blocks = Array.from(editor.querySelectorAll('p,h1,h2,h3,h4,h5,h6,li,blockquote,div.kt-callout'));
    let targets = [];
    if (selection && selection.rangeCount && editor.contains(selection.anchorNode)) {
      const range = selection.getRangeAt(0);
      if (range.collapsed) {
        const el = selection.anchorNode.nodeType === Node.ELEMENT_NODE ? selection.anchorNode : selection.anchorNode.parentElement;
        const b = el && el.closest('p,h1,h2,h3,h4,h5,h6,li,blockquote,div.kt-callout');
        if (b && editor.contains(b)) targets = [b];
      } else {
        targets = blocks.filter(b => {
          try { return range.intersectsNode(b); } catch (_) { return false; }
        });
      }
    }
    if (!targets.length) targets = blocks.slice(0, 1);
    targets.forEach(b => {
      if (which === 'before') b.style.marginTop = `${pt}pt`;
      else b.style.marginBottom = `${pt}pt`;
    });
    dispatchEditorInput(editor);
    notify(`Paragraph space ${which}: ${pt}pt`);
  }

  function copyFormat() {
    const range = getEditorRange(false);
    if (!range || range.collapsed) return notify('Select formatted text to copy its format');
    const selection = window.getSelection();
    const node = selection.anchorNode;
    const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    const target = element && element.closest('#pagesWrapper .page-editable');
    const styled = element && element.closest('span,b,strong,i,em,u,sub,sup');
    const computed = window.getComputedStyle(styled || element);
    formatPainterStyle = {
      fontFamily: computed.fontFamily,
      fontSize: computed.fontSize,
      color: computed.color,
      fontWeight: computed.fontWeight,
      fontStyle: computed.fontStyle,
      textDecoration: computed.textDecorationLine
    };
    formatPainterArmed = !!target;
    if (!formatPainterArmed) return notify('Select text inside a page first');
    if ($('mswFormatPainter')) $('mswFormatPainter').classList.add('active');
    notify('Format copied. Select text to apply it.');
  }

  function applyCopiedFormat() {
    if (!formatPainterArmed || !formatPainterStyle) return;
    const range = getEditorRange(false);
    const host = selectionHost(range);
    if (!range || !host || range.collapsed) return;
    const styleMap = {
      fontFamily: formatPainterStyle.fontFamily,
      fontSize: formatPainterStyle.fontSize,
      color: formatPainterStyle.color,
      fontWeight: formatPainterStyle.fontWeight,
      fontStyle: formatPainterStyle.fontStyle,
      textDecoration: formatPainterStyle.textDecoration === 'none' ? '' : formatPainterStyle.textDecoration
    };
    const wrappers = wrapSelectedText(range, () => {
      const span = document.createElement('span');
      Object.keys(styleMap).forEach(key => { if (styleMap[key]) span.style[key] = styleMap[key]; });
      return span;
    });
    if (wrappers.length) {
      formatPainterArmed = false;
      if ($('mswFormatPainter')) $('mswFormatPainter').classList.remove('active');
      dispatchEditorInput(host);
      notify('Format applied');
    }
  }

  function insertPageBreak() {
    if (!wordModeVisible()) return notify('Page Break is available in Word and PDF documents');
    const page = currentPage();
    const editor = activeEditable();
    if (!page || !editor) return notify('Open a document page first');
    const range = getEditorRange(true);
    if (!range || selectionHost(range) !== editor) {
      const endRange = document.createRange();
      endRange.selectNodeContents(editor);
      endRange.collapse(false);
      restoreRange(endRange);
    }
    const selection = window.getSelection();
    const splitRange = selection.getRangeAt(0).cloneRange();
    splitRange.setEndAfter(editor.lastChild || editor);
    const remainder = splitRange.extractContents();
    const clonedSetup = page.pageSetup ? {
      ...page.pageSetup,
      pageMarginsPx: page.pageSetup.pageMarginsPx ? { ...page.pageSetup.pageMarginsPx } : undefined
    } : undefined;
    const inserted = {
      ...page,
      pageSetup: clonedSetup,
      html: remainder.childNodes.length ? (() => {
        const wrap = document.createElement('div');
        wrap.appendChild(remainder);
        return wrap.innerHTML || '<p></p>';
      })() : '<p></p>',
      isSlide: false,
      pdfBg: null,
      sourceDocId: null,
      sourcePageIndex: null,
      rotation: 0,
      drawing: null,
      boxes: [],
      stamps: [],
      forms: [],
      notes: [],
      stickyNotes: [],
      shapes: [],
      images: []
    };
    page.html = editor.innerHTML || '<p></p>';
    pages.splice(activePageIndex + 1, 0, inserted);
    activePageIndex += 1;
    if (typeof renderPages === 'function') renderPages();
    if (typeof pushHistorySnapshot === 'function') pushHistorySnapshot();
    if (typeof scheduleAutosave === 'function') scheduleAutosave();
    const next = activeEditable();
    if (next) {
      next.focus();
      const caret = document.createRange();
      caret.selectNodeContents(next);
      caret.collapse(true);
      const nextSelection = window.getSelection();
      nextSelection.removeAllRanges();
      nextSelection.addRange(caret);
      savedRange = caret.cloneRange();
    }
    notify('Page break inserted');
  }

  function insertCoverPage() {
    if (!wordModeVisible()) return notify('Cover pages are available in Word and PDF documents');
    if (typeof syncAllEditablesToState === 'function') syncAllEditablesToState();
    const title = ($('docTitle') && $('docTitle').value.trim()) || 'Document Title';
    pages.unshift({
      html: `<div class="msw-cover-page"><p class="msw-cover-kicker">Kaakitham Studio</p><h1>${escapeHtml(title)}</h1><p class="msw-cover-subtitle">Subtitle</p><p class="msw-cover-date">${escapeHtml(new Date().toLocaleDateString())}</p></div>`,
      isSlide: false,
      theme: 'clean',
      drawing: null,
      boxes: [],
      pageSetup: currentPage() && currentPage().pageSetup ? {
        ...currentPage().pageSetup,
        pageMarginsPx: currentPage().pageSetup.pageMarginsPx ? { ...currentPage().pageSetup.pageMarginsPx } : undefined
      } : undefined
    });
    activePageIndex = 0;
    if (typeof renderPages === 'function') renderPages();
    if (typeof pushHistorySnapshot === 'function') pushHistorySnapshot();
    if (typeof scheduleAutosave === 'function') scheduleAutosave();
    notify('Cover page added');
  }

  /* =================== TABLES =================== */
  function insertTable(rows, columns) {
    let html = '<table class="msw-table"><tbody>';
    for (let row = 0; row < rows; row++) {
      html += '<tr>';
      for (let col = 0; col < columns; col++) html += '<td><p><br></p></td>';
      html += '</tr>';
    }
    html += '</tbody></table><p><br></p>';
    if (tablePicker) tablePicker.hidden = true;
    insertHtmlAtSelection(html);
  }

  function cellFromNode(node) {
    const element = node && node.nodeType === Node.ELEMENT_NODE ? node : node && node.parentElement;
    const cell = element && element.closest('#pagesWrapper td,#pagesWrapper th');
    return cell && cell.closest('.page-editable') ? cell : null;
  }

  function cellFromSelection() {
    const selection = window.getSelection();
    const selectedCell = selection && selection.rangeCount ? cellFromNode(selection.anchorNode) : null;
    if (selectedCell) {
      tableToolCell = selectedCell;
      return selectedCell;
    }
    if (tableTools && tableTools.contains(document.activeElement)) {
      if (tableToolCell && tableToolCell.isConnected) return tableToolCell;
      return savedRange ? cellFromNode(savedRange.startContainer) : null;
    }
    return null;
  }

  function getTableGrid(table) {
    const rows = Array.from(table.rows);
    const grid = rows.map(() => []);
    const positions = new Map();
    let columnCount = 0;
    rows.forEach((row, rowIndex) => {
      let columnIndex = 0;
      Array.from(row.cells).forEach(cell => {
        while (grid[rowIndex][columnIndex]) columnIndex++;
        const columnSpan = Math.max(1, cell.colSpan || 1);
        const rowSpan = cell.rowSpan === 0 ? rows.length - rowIndex : Math.max(1, cell.rowSpan || 1);
        positions.set(cell, { row: rowIndex, column: columnIndex, rowSpan, columnSpan });
        for (let r = rowIndex; r < Math.min(rows.length, rowIndex + rowSpan); r++) {
          for (let c = columnIndex; c < columnIndex + columnSpan; c++) grid[r][c] = cell;
        }
        columnIndex += columnSpan;
      });
      columnCount = Math.max(columnCount, columnIndex, grid[rowIndex].length);
    });
    return { rows, grid, positions, columnCount };
  }

  function isSimpleTable(table) {
    const model = getTableGrid(table);
    return model.rows.length > 0 && model.columnCount > 0 && model.rows.every(row =>
      row.cells.length === model.columnCount &&
      Array.from(row.cells).every(cell => cell.rowSpan === 1 && cell.colSpan === 1)
    );
  }

  function currentTableColumnWidths(table, model) {
    const storedWidths = readTableColumnWidths(table, model.columnCount);
    if (storedWidths) return storedWidths;
    if (isSimpleTable(table)) return Array.from(model.rows[0].cells, cell => cell.getBoundingClientRect().width);
    const tableWidth = table.offsetWidth;
    return tableWidth > 0 && model.columnCount
      ? Array(model.columnCount).fill(tableWidth / model.columnCount)
      : null;
  }

  function selectedCellRectangle() {
    const selection = window.getSelection();
    if (!selection || !selection.rangeCount || selection.isCollapsed) return null;
    const startCell = cellFromNode(selection.anchorNode);
    const endCell = cellFromNode(selection.focusNode);
    if (!startCell || !endCell || startCell.closest('table') !== endCell.closest('table')) return null;
    const table = startCell.closest('table');
    if (!isSimpleTable(table)) return null;
    const model = getTableGrid(table);
    const start = model.positions.get(startCell);
    const end = model.positions.get(endCell);
    if (!start || !end) return null;
    const top = Math.min(start.row, end.row);
    const bottom = Math.max(start.row, end.row);
    const left = Math.min(start.column, end.column);
    const right = Math.max(start.column, end.column);
    if (top === bottom && left === right) return null;
    if (!model.grid[top][left]) return null;
    return { table, model, top, bottom, left, right, cell: model.grid[top][left] };
  }

  function cellAttributes(cell) {
    return Array.from(cell.attributes)
      .filter(attribute => attribute.name !== 'rowspan' && attribute.name !== 'colspan')
      .map(attribute => [attribute.name, attribute.value]);
  }

  function restoreCellAttributes(cell, attributes) {
    Array.from(cell.attributes).forEach(attribute => cell.removeAttribute(attribute.name));
    attributes.forEach(([name, value]) => cell.setAttribute(name, value));
    cell.rowSpan = 1;
    cell.colSpan = 1;
  }

  function extendTableCellSelection(event) {
    if (!event.shiftKey || event.button !== 0) return false;
    const targetCell = cellFromNode(event.target);
    const selection = window.getSelection();
    if (!selection) return false;
    const anchorNode = selection && selection.rangeCount ? selection.anchorNode : savedRange && savedRange.startContainer;
    const anchorCell = cellFromNode(anchorNode);
    if (!targetCell || !anchorCell || targetCell.closest('table') !== anchorCell.closest('table')) return false;
    const table = targetCell.closest('table');
    if (!isSimpleTable(table)) return false;
    const model = getTableGrid(table);
    const targetPosition = model.positions.get(targetCell);
    const anchorPosition = model.positions.get(anchorCell);
    if (!targetPosition || !anchorPosition || targetCell === anchorCell) return false;
    const anchorFirst = anchorPosition.row < targetPosition.row ||
      (anchorPosition.row === targetPosition.row && anchorPosition.column < targetPosition.column);
    const firstCell = anchorFirst ? anchorCell : targetCell;
    const lastCell = anchorFirst ? targetCell : anchorCell;
    const range = document.createRange();
    range.setStart(firstCell, 0);
    range.setEnd(lastCell, lastCell.childNodes.length);
    selection.removeAllRanges();
    selection.addRange(range);
    savedRange = range.cloneRange();
    event.preventDefault();
    updateTableTools();
    return true;
  }

  function mergeSelectedCells() {
    const rectangle = selectedCellRectangle();
    if (!rectangle) {
      notify('Select adjacent cells in a table to merge them');
      return null;
    }
    const { model, top, bottom, left, right, cell } = rectangle;
    const rows = bottom - top + 1;
    const columns = right - left + 1;
    if (model.rows.slice(top, bottom + 1).some(row => row.parentElement !== model.rows[top].parentElement)) {
      notify('Merge cells within the same table section');
      return null;
    }
    const originalHtml = [];
    const originalAttributes = [];
    for (let row = top; row <= bottom; row++) {
      for (let column = left; column <= right; column++) {
        const selectedCell = model.grid[row][column];
        if (selectedCell.tagName !== cell.tagName) {
          notify('Merge cells with the same header or body style');
          return null;
        }
        originalHtml.push(selectedCell.innerHTML);
        originalAttributes.push(cellAttributes(selectedCell));
      }
    }
    cell.innerHTML = originalHtml.join('<br>');
    cell.dataset.mswMergeSnapshot = JSON.stringify({ rows, columns, html: originalHtml, attributes: originalAttributes });
    for (let row = bottom; row >= top; row--) {
      for (let column = right; column >= left; column--) {
        const mergedCell = model.grid[row][column];
        if (mergedCell !== cell) mergedCell.remove();
      }
    }
    cell.rowSpan = rows;
    cell.colSpan = columns;
    return cell;
  }

  function splitTableCell(cell) {
    const table = cell.closest('table');
    if (cell.dataset.mswMergeSnapshot) {
      let snapshot;
      try {
        snapshot = JSON.parse(cell.dataset.mswMergeSnapshot);
      } catch (error) {
        notify('This merged cell cannot be split because its saved cell data is invalid');
        return null;
      }
      if (!Number.isInteger(snapshot.rows) || !Number.isInteger(snapshot.columns) ||
          snapshot.rows < 1 || snapshot.columns < 1 ||
          !Array.isArray(snapshot.html) || snapshot.html.length !== snapshot.rows * snapshot.columns ||
          !Array.isArray(snapshot.attributes) || snapshot.attributes.length !== snapshot.html.length ||
          !snapshot.attributes.every(attributes => Array.isArray(attributes) &&
            attributes.every(attribute => Array.isArray(attribute) && attribute.length === 2 &&
              typeof attribute[0] === 'string' && typeof attribute[1] === 'string'))) {
        notify('This merged cell cannot be split because its saved cell data is incomplete');
        return null;
      }
      const model = getTableGrid(table);
      const position = model.positions.get(cell);
      if (!position || position.row + snapshot.rows > model.rows.length) {
        notify('Add back the affected table rows before splitting this cell');
        return null;
      }
      restoreCellAttributes(cell, snapshot.attributes[0]);
      cell.innerHTML = snapshot.html[0];
      for (let row = 0; row < snapshot.rows; row++) {
        for (let column = 0; column < snapshot.columns; column++) {
          if (row === 0 && column === 0) continue;
          const targetRow = model.rows[position.row + row];
          const restoredCell = document.createElement(cell.tagName.toLowerCase());
          restoreCellAttributes(restoredCell, snapshot.attributes[row * snapshot.columns + column]);
          restoredCell.innerHTML = snapshot.html[row * snapshot.columns + column];
          targetRow.insertBefore(restoredCell, targetRow.cells[position.column + column] || null);
        }
      }
      return cell;
    }
    if (!isSimpleTable(table)) {
      notify('Split this merged cell before changing the table structure');
      return null;
    }
    const model = getTableGrid(table);
    const position = model.positions.get(cell);
    if (!position) return null;
    const widths = currentTableColumnWidths(table, model);
    let newCell = null;
    model.rows.forEach(row => {
      const sourceCell = row.cells[position.column];
      const addedCell = document.createElement(sourceCell.tagName.toLowerCase());
      addedCell.innerHTML = '<p><br></p>';
      row.insertBefore(addedCell, row.cells[position.column + 1] || null);
      if (row === cell.parentElement) newCell = addedCell;
    });
    if (widths) {
      const splitWidth = widths[position.column] / 2;
      widths[position.column] = splitWidth;
      widths.splice(position.column + 1, 0, splitWidth);
      setTableColumnWidths(table, widths);
    }
    return newCell;
  }

  function handleTableTab(event) {
    if (event.key !== 'Tab' || event.ctrlKey || event.metaKey || event.altKey || isSlideMode()) return;
    const host = event.target && event.target.closest ? event.target.closest('#pagesWrapper .page-editable') : null;
    const cell = cellFromSelection();
    if (!host || !cell || !host.contains(cell)) return;
    const table = cell.closest('table');
    const model = getTableGrid(table);
    const cells = model.rows.flatMap(row => Array.from(row.cells));
    const cellIndex = cells.indexOf(cell);
    if (cellIndex < 0) return;
    if (event.shiftKey) {
      if (cellIndex === 0) return;
      event.preventDefault();
      focusCell(cells[cellIndex - 1]);
      return;
    }
    if (cellIndex < cells.length - 1) {
      event.preventDefault();
      focusCell(cells[cellIndex + 1]);
      return;
    }

    const nextRowIndex = model.rows.length;
    const occupiedColumns = new Set();
    for (const [mergedCell, position] of model.positions) {
      if (mergedCell.rowSpan === 0 || position.row + position.rowSpan > nextRowIndex) {
        for (let column = position.column; column < position.column + position.columnSpan; column++) {
          occupiedColumns.add(column);
        }
      }
    }
    const availableColumns = Array.from({ length: model.columnCount }, (_, column) => column)
      .filter(column => !occupiedColumns.has(column));
    if (!availableColumns.length) {
      event.preventDefault();
      return notify('Split a full-width merged cell before adding another row');
    }
    event.preventDefault();
    const lastRow = model.rows[model.rows.length - 1];
    const headerRow = lastRow && lastRow.cells.length && Array.from(lastRow.cells).every(item => item.tagName === 'TH');
    const newRow = table.insertRow(-1);
    let firstCell = null;
    availableColumns.forEach(() => {
      const newCell = document.createElement(headerRow ? 'th' : 'td');
      newCell.innerHTML = '<p><br></p>';
      newRow.appendChild(newCell);
      if (!firstCell) firstCell = newCell;
    });
    dispatchEditorInput(host);
    focusCell(firstCell);
  }

  function tableColumnGroup(table) {
    return Array.from(table.children).find(child => child.tagName === 'COLGROUP') || null;
  }

  function readTableColumnWidths(table, count) {
    const group = tableColumnGroup(table);
    if (!group || group.children.length !== count) return null;
    const tableWidth = table.offsetWidth;
    const widths = Array.from(group.children).map((column, index) => {
      const match = column.style.width.trim().match(/^([\d.]+)\s*(%|px)?$/);
      if (match) return match[2] === '%' ? tableWidth * Number(match[1]) / 100 : Number(match[1]);
      return table.rows[0] && table.rows[0].cells[index] ? table.rows[0].cells[index].offsetWidth : 0;
    });
    return widths.every(width => Number.isFinite(width) && width > 0) ? widths : null;
  }

  function setTableColumnWidths(table, widths) {
    const total = widths.reduce((sum, width) => sum + width, 0);
    if (!total) return false;
    let group = tableColumnGroup(table);
    if (!group) {
      group = document.createElement('colgroup');
      table.insertBefore(group, table.firstChild);
    }
    while (group.children.length < widths.length) group.appendChild(document.createElement('col'));
    while (group.children.length > widths.length) group.lastElementChild.remove();
    table.style.tableLayout = 'fixed';
    widths.forEach((width, index) => {
      group.children[index].style.width = `${width / total * 100}%`;
    });
    return true;
  }

  function tableBoundaryAt(event) {
    const target = event.target && event.target.closest
      ? event.target.closest('#pagesWrapper .page-editable table td,#pagesWrapper .page-editable table th')
      : null;
    if (!target) return null;
    const table = target.closest('table');
    if (!isSimpleTable(table)) return null;
    const rows = Array.from(table.rows);
    const count = getTableGrid(table).columnCount;
    if (!count) return null;
    const rect = target.getBoundingClientRect();
    const leftDistance = Math.abs(event.clientX - rect.left);
    const rightDistance = Math.abs(event.clientX - rect.right);
    if (Math.min(leftDistance, rightDistance) > 7) return null;
    const boundaryIndex = rightDistance <= leftDistance ? target.cellIndex : target.cellIndex - 1;
    if (boundaryIndex < 0 || boundaryIndex >= count - 1) return null;
    return { table, boundaryIndex, cell: rows[0].cells[boundaryIndex] };
  }

  function setResizeTargetCell(cell) {
    if (resizeTargetCell === cell) return;
    if (resizeTargetCell) resizeTargetCell.classList.remove('msw-column-resize-target');
    resizeTargetCell = cell;
    if (resizeTargetCell) resizeTargetCell.classList.add('msw-column-resize-target');
    document.body.classList.toggle('msw-column-resize-hover', !!resizeTargetCell);
  }

  function beginTableColumnResize(event) {
    if (event.button !== 0 || columnResize) return;
    const boundary = tableBoundaryAt(event);
    if (!boundary) return;
    const tableWidth = boundary.table.offsetWidth;
    if (!tableWidth) return;
    let widths = readTableColumnWidths(boundary.table, boundary.table.rows[0].cells.length);
    if (!widths) widths = Array.from(boundary.table.rows[0].cells, cell => cell.offsetWidth);
    if (!widths.every(width => width > 0)) return;
    event.preventDefault();
    columnResize = {
      table: boundary.table,
      editor: boundary.table.closest('.page-editable'),
      boundaryIndex: boundary.boundaryIndex,
      startX: event.clientX,
      startWidths: widths,
      tableWidth,
      rectWidth: boundary.table.getBoundingClientRect().width,
      pointerId: event.pointerId,
      changed: false
    };
    setResizeTargetCell(boundary.cell);
    document.body.classList.add('msw-column-resizing');
  }

  function updateTableColumnResize(event) {
    if (!columnResize) {
      const boundary = tableBoundaryAt(event);
      setResizeTargetCell(boundary ? boundary.cell : null);
      return;
    }
    if (event.pointerId !== columnResize.pointerId) return;
    event.preventDefault();
    const state = columnResize;
    const scale = state.rectWidth ? state.tableWidth / state.rectWidth : 1;
    const delta = (event.clientX - state.startX) * scale;
    const leftIndex = state.boundaryIndex;
    const rightIndex = leftIndex + 1;
    const pairWidth = state.startWidths[leftIndex] + state.startWidths[rightIndex];
    const minWidth = Math.min(36, pairWidth / 2);
    const leftWidth = Math.max(minWidth, Math.min(pairWidth - minWidth, state.startWidths[leftIndex] + delta));
    const widths = state.startWidths.slice();
    widths[leftIndex] = leftWidth;
    widths[rightIndex] = pairWidth - leftWidth;
    setTableColumnWidths(state.table, widths);
    state.changed = state.changed || Math.abs(leftWidth - state.startWidths[leftIndex]) > 0.1;
  }

  function endTableColumnResize(event) {
    if (!columnResize || event.pointerId !== columnResize.pointerId) return;
    const state = columnResize;
    columnResize = null;
    document.body.classList.remove('msw-column-resizing');
    setResizeTargetCell(null);
    if (state.changed) dispatchEditorInput(state.editor);
  }

  function updateTableTools() {
    if (!tableTools) return;
    const cell = cellFromSelection();
    tableTools.hidden = !cell;
    tableTools.classList.toggle('is-active', !!cell);
    if (tabButtons.Insert) tabButtons.Insert.classList.toggle('msw-tab-context', !!cell && activeTab !== 'Insert');
    if (!cell) return;
    const table = cell.closest('table');
    const model = getTableGrid(table);
    const simple = isSimpleTable(table);
    ['mswRowAbove', 'mswRowBelow', 'mswColumnLeft', 'mswColumnRight', 'mswDeleteRow', 'mswDeleteColumn', 'mswTableSortAsc', 'mswTableSortDesc']
      .forEach(id => { if ($(id)) $(id).disabled = !simple; });
    if ($('mswMergeCells')) $('mswMergeCells').disabled = !selectedCellRectangle();
    if ($('mswSplitCell')) $('mswSplitCell').disabled = !cell.dataset.mswMergeSnapshot && !simple;
    if ($('mswEqualColumns')) $('mswEqualColumns').disabled = model.columnCount < 2;
    if ($('mswTableHeaderRow')) {
      const firstRow = table.rows[0];
      const isHeader = !!(firstRow && firstRow.cells.length && Array.from(firstRow.cells).every(c => c.tagName === 'TH'));
      $('mswTableHeaderRow').classList.toggle('active', isHeader);
    }
    const widthInput = $('mswColumnWidth');
    if (widthInput) {
      const position = model.positions.get(cell);
      const widths = currentTableColumnWidths(table, model);
      widthInput.disabled = !simple || model.columnCount < 2 || !position || !widths;
      if (!widthInput.disabled && document.activeElement !== widthInput) {
        const neighbor = position.column < model.columnCount - 1 ? position.column + 1 : position.column - 1;
        const total = widths.reduce((sum, width) => sum + width, 0);
        const pairWidth = widths[position.column] + widths[neighbor];
        const minWidth = Math.min(36, pairWidth / 2);
        widthInput.min = String(Math.ceil(minWidth / total * 100));
        widthInput.max = String(Math.floor((pairWidth - minWidth) / total * 100));
        widthInput.value = String(Math.round(widths[position.column] / total * 100));
      }
    }
  }

  function focusCell(cell) {
    if (!cell) return;
    tableToolCell = cell;
    const editor = cell.closest('.page-editable');
    if (editor) editor.focus();
    const range = document.createRange();
    range.selectNodeContents(cell);
    range.collapse(true);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    savedRange = range.cloneRange();
    updateTableTools();
  }

  function applyColumnWidth(value) {
    const cell = cellFromSelection();
    if (!cell) return notify('Place the cursor inside a table cell');
    const table = cell.closest('table');
    const model = getTableGrid(table);
    const widths = currentTableColumnWidths(table, model);
    const position = model.positions.get(cell);
    const total = widths && widths.reduce((sum, width) => sum + width, 0);
    if (position && total && Math.round(widths[position.column] / total * 100) === Number(value)) return;
    mutateTable('column-width', value);
  }

  function mutateTable(action, value) {
    if (action === 'merge') {
      const mergedCell = mergeSelectedCells();
      if (!mergedCell) return;
      dispatchEditorInput(mergedCell.closest('.page-editable'));
      focusCell(mergedCell);
      return;
    }
    const cell = cellFromSelection();
    if (!cell) return notify('Place the cursor inside a table cell');
    if (action === 'split') {
      const splitCell = splitTableCell(cell);
      if (!splitCell) return;
      dispatchEditorInput(splitCell.closest('.page-editable'));
      focusCell(splitCell);
      return;
    }
    const row = cell.parentElement;
    const table = cell.closest('table');
    const colIndex = Array.from(row.cells).indexOf(cell);
    const rowIndex = row.rowIndex;
    const model = getTableGrid(table);
    const columnWidths = currentTableColumnWidths(table, model);
    let focusTarget = cell;

    if (action === 'equal-columns') {
      if (model.columnCount < 1 || !table.offsetWidth) return notify('The table must have a visible width to distribute columns');
      setTableColumnWidths(table, Array(model.columnCount).fill(table.offsetWidth / model.columnCount));
      dispatchEditorInput(cell.closest('.page-editable'));
      focusCell(cell);
      return;
    }

    if (action === 'column-width') {
      if (!isSimpleTable(table) || model.columnCount < 2 || !columnWidths) return notify('Split merged cells before setting an individual column width');
      const position = model.positions.get(cell);
      const neighbor = position.column < model.columnCount - 1 ? position.column + 1 : position.column - 1;
      const total = columnWidths.reduce((sum, width) => sum + width, 0);
      const pairWidth = columnWidths[position.column] + columnWidths[neighbor];
      const minWidth = Math.min(36, pairWidth / 2);
      const requested = Number(value) * total / 100;
      if (!Number.isFinite(requested)) return notify('Enter a valid column width percentage');
      const activeWidth = Math.max(minWidth, Math.min(pairWidth - minWidth, requested));
      columnWidths[position.column] = activeWidth;
      columnWidths[neighbor] = pairWidth - activeWidth;
      setTableColumnWidths(table, columnWidths);
      dispatchEditorInput(cell.closest('.page-editable'));
      focusCell(cell);
      return;
    }

    if (action === 'header-row') {
      const firstRow = table.rows[0];
      if (!firstRow) return;
      const makeHeader = !Array.from(firstRow.cells).every(c => c.tagName === 'TH');
      const parentSec = firstRow.parentElement;
      const newFirstRow = document.createElement('tr');
      let mappedTarget = null;
      Array.from(firstRow.cells).forEach(oldCell => {
        const nextCell = document.createElement(makeHeader ? 'th' : 'td');
        restoreCellAttributes(nextCell, cellAttributes(oldCell));
        nextCell.colSpan = oldCell.colSpan || 1;
        nextCell.rowSpan = oldCell.rowSpan || 1;
        nextCell.innerHTML = oldCell.innerHTML;
        if (makeHeader && !nextCell.style.backgroundColor) {
          nextCell.style.backgroundColor = 'rgba(79,70,229,0.08)';
        } else if (!makeHeader && nextCell.style.backgroundColor === 'rgba(79, 70, 229, 0.08)') {
          nextCell.style.backgroundColor = '';
        }
        newFirstRow.appendChild(nextCell);
        if (oldCell === cell) mappedTarget = nextCell;
      });
      parentSec.replaceChild(newFirstRow, firstRow);
      focusTarget = mappedTarget || newFirstRow.cells[0] || cell;
      dispatchEditorInput(focusTarget.closest('.page-editable'));
      focusCell(focusTarget);
      return;
    }

    if (action === 'sort-asc' || action === 'sort-desc') {
      if (!isSimpleTable(table)) return notify('Split merged cells before sorting rows');
      const allRows = Array.from(table.rows);
      if (allRows.length < 2) return notify('Need at least two rows to sort');
      const hasHeader = Array.from(allRows[0].cells).every(c => c.tagName === 'TH');
      const bodyRows = hasHeader ? allRows.slice(1) : allRows;
      if (bodyRows.length < 2) return notify('Need at least two data rows to sort');
      const dir = action === 'sort-asc' ? 1 : -1;
      const parentSec = bodyRows[0].parentElement;
      bodyRows.sort((a, b) => {
        const va = (a.cells[colIndex] ? a.cells[colIndex].textContent : '').trim();
        const vb = (b.cells[colIndex] ? b.cells[colIndex].textContent : '').trim();
        const na = Number(va.replace(/,/g, ''));
        const nb = Number(vb.replace(/,/g, ''));
        if (va !== '' && vb !== '' && Number.isFinite(na) && Number.isFinite(nb)) {
          return (na - nb) * dir;
        }
        return va.localeCompare(vb, undefined, { numeric: true, sensitivity: 'base' }) * dir;
      });
      bodyRows.forEach(r => parentSec.appendChild(r));
      dispatchEditorInput(cell.closest('.page-editable'));
      focusCell(cell);
      notify(`Sorted column ${colIndex + 1} (${action === 'sort-asc' ? 'A–Z' : 'Z–A'})`);
      return;
    }

    if (!isSimpleTable(table) && ['row-above', 'row-below', 'column-left', 'column-right', 'delete-row', 'delete-column'].includes(action)) {
      return notify('Split merged cells before adding or removing table rows or columns');
    }

    if (action === 'row-above' || action === 'row-below') {
      const targetIndex = rowIndex + (action === 'row-below' ? 1 : 0);
      const newRow = table.insertRow(targetIndex);
      const columns = Math.max(1, row.cells.length);
      for (let i = 0; i < columns; i++) {
        const newCell = newRow.insertCell();
        newCell.innerHTML = '<p><br></p>';
      }
      focusTarget = newRow.cells[Math.min(colIndex, newRow.cells.length - 1)];
    } else if (action === 'column-left' || action === 'column-right') {
      const targetIndex = colIndex + (action === 'column-right' ? 1 : 0);
      Array.from(table.rows).forEach(tableRow => {
        const newCell = tableRow.insertCell(Math.min(targetIndex, tableRow.cells.length));
        newCell.innerHTML = '<p><br></p>';
      });
      if (columnWidths) {
        const sourceIndex = Math.min(colIndex, columnWidths.length - 1);
        const insertedWidth = columnWidths[sourceIndex] / 2;
        columnWidths[sourceIndex] = insertedWidth;
        columnWidths.splice(targetIndex, 0, insertedWidth);
        setTableColumnWidths(table, columnWidths);
      }
      focusTarget = row.cells[targetIndex] || cell;
    } else if (action === 'delete-row') {
      if (table.rows.length <= 1) return notify('A table must keep at least one row');
      row.remove();
      focusTarget = table.rows[Math.min(rowIndex, table.rows.length - 1)].cells[Math.min(colIndex, table.rows[0].cells.length - 1)];
    } else if (action === 'delete-column') {
      if (!row.cells.length || row.cells.length <= 1) return notify('A table must keep at least one column');
      Array.from(table.rows).forEach(tableRow => {
        if (tableRow.cells[colIndex]) tableRow.deleteCell(colIndex);
      });
      if (columnWidths) {
        const removedWidth = columnWidths.splice(colIndex, 1)[0];
        const neighborIndex = Math.max(0, Math.min(colIndex - 1, columnWidths.length - 1));
        columnWidths[neighborIndex] += removedWidth;
        setTableColumnWidths(table, columnWidths);
      }
      focusTarget = table.rows[Math.min(rowIndex, table.rows.length - 1)].cells[Math.min(colIndex, table.rows[0].cells.length - 1)];
    } else if (action === 'cell-color') {
      cell.style.backgroundColor = $('mswCellColor').value;
    } else if (action === 'borders') {
      const hidden = table.dataset.mswBorders !== 'hidden';
      table.dataset.mswBorders = hidden ? 'hidden' : 'shown';
      table.querySelectorAll('td,th').forEach(item => { item.style.border = hidden ? 'none' : ''; });
    }
    const editor = focusTarget && focusTarget.closest('.page-editable');
    dispatchEditorInput(editor);
    focusCell(focusTarget);
  }

  /* =================== WORD COUNT & TRACKED CHANGES =================== */
  function openWordCount() {
    const result = { pages: Array.isArray(pages) ? pages.length : 0, words: 0, withSpaces: 0, withoutSpaces: 0, paragraphs: 0, lines: 0 };
    const editors = Array.from(document.querySelectorAll('#pagesWrapper .page-editable'));
    const textByPage = editors.length
      ? editors.map(editor => editor.innerText || '')
      : (Array.isArray(pages) ? pages.map(page => {
        const holder = document.createElement('div');
        holder.innerHTML = page.html || '';
        return holder.innerText || '';
      }) : []);
    const allText = textByPage.join('\n');
    result.words = allText.trim() ? allText.trim().split(/\s+/).length : 0;
    result.withSpaces = allText.length;
    result.withoutSpaces = allText.replace(/\s/g, '').length;
    result.lines = allText ? allText.split(/\r?\n/).length : 0;
    result.paragraphs = editors.reduce((count, editor) => count + editor.querySelectorAll('p,h1,h2,h3,h4,h5,h6,blockquote,li').length, 0);
    if (!editors.length) {
      result.paragraphs = pages.reduce((count, page) => {
        const holder = document.createElement('div');
        holder.innerHTML = page.html || '';
        return count + holder.querySelectorAll('p,h1,h2,h3,h4,h5,h6,blockquote,li').length;
      }, 0);
    }
    const fields = {
      mswCountPages: result.pages,
      mswCountWords: result.words,
      mswCountWithSpaces: result.withSpaces,
      mswCountWithoutSpaces: result.withoutSpaces,
      mswCountParagraphs: result.paragraphs,
      mswCountLines: result.lines
    };
    Object.keys(fields).forEach(id => { if ($(id)) $(id).textContent = fields[id].toLocaleString(); });
    lastWordCount = result.words;
    updateWordGoalUI();
    if ($('mswWordGoalInput')) $('mswWordGoalInput').value = wordGoal > 0 ? String(wordGoal) : '';
    if (wordCountModal) wordCountModal.classList.add('open');
  }

  /* =================== PAGE BORDER PRESETS =================== */
  function normalizeBorderPreset(val) {
    return val === 'classic' || val === 'double' || val === 'accent' ? val : 'none';
  }

  function applyPageBordersToDom() {
    const cards = document.querySelectorAll('#pagesWrapper .doc-page');
    const docDefault = (Array.isArray(pages) && (pages.find(p => p && !p.isSlide && p.pageBorder) || {}).pageBorder) || 'none';
    cards.forEach((card, idx) => {
      card.querySelectorAll('.msw-page-border-overlay').forEach(n => n.remove());
      const p = pages && pages[idx];
      if (!p || p.isSlide) return;
      const preset = normalizeBorderPreset(p.pageBorder || docDefault);
      if (preset === 'none') return;
      const overlay = document.createElement('div');
      overlay.className = `msw-page-border-overlay msw-border-${preset}`;
      overlay.setAttribute('aria-hidden', 'true');
      card.appendChild(overlay);
    });
  }

  function setPageBorderPreset(preset) {
    if (!Array.isArray(pages) || !pages.some(p => !p.isSlide)) {
      return notify('Page borders apply to document pages');
    }
    const clean = normalizeBorderPreset(preset);
    pages.forEach(p => {
      if (p && !p.isSlide) p.pageBorder = clean;
    });
    applyPageBordersToDom();
    if ($('mswPageBorder')) $('mswPageBorder').value = clean;
    if ($('mswPdfBorder')) $('mswPdfBorder').value = clean;
    commitDocumentChange();
    notify(`Page border: ${clean === 'none' ? 'None' : clean}`);
  }

  /* =================== FOCUS / ZEN MODE =================== */
  function setZenMode(active) {
    zenModeActive = !!active && inEditor() && Array.isArray(pages) && pages.length > 0;
    document.body.classList.toggle('msw-zen-mode', zenModeActive);
    if (zenPill) zenPill.hidden = !zenModeActive;
    if ($('mswViewZen')) $('mswViewZen').classList.toggle('active', zenModeActive);
    if ($('mswPdfZen')) $('mswPdfZen').classList.toggle('active', zenModeActive);
    updateWordGoalUI();
    if (typeof applyZoomLayout === 'function') requestAnimationFrame(applyZoomLayout);
    if (zenModeActive) notify('Zen Mode enabled (Esc to exit)');
  }

  function toggleZenMode() {
    if (!zenModeActive && (!Array.isArray(pages) || pages.length === 0)) {
      return notify('Create or open a document first');
    }
    setZenMode(!zenModeActive);
  }

  /* =================== DOCUMENT PREFLIGHT CHECK =================== */
  function runDocumentPreflight() {
    const issues = [];
    const titleVal = (($('docTitle') && $('docTitle').value) || '').trim();
    if (!titleVal || titleVal.toLowerCase() === 'untitled document') {
      issues.push({
        id: 'title',
        ok: false,
        title: 'Untitled document title',
        detail: 'Give the document a descriptive filename before exporting.',
        actionLabel: 'Rename',
        run: () => {
          if (preflightModal) preflightModal.classList.remove('open');
          if ($('docTitle')) { $('docTitle').focus(); $('docTitle').select(); }
        }
      });
    } else {
      issues.push({ id: 'title', ok: true, title: `Document title set ("${titleVal}")`, detail: 'Ready for export filenames.' });
    }

    const list = Array.isArray(pages) ? pages : [];
    const cards = Array.from(document.querySelectorAll('#pagesWrapper .doc-page'));
    const blankPages = [];
    const overflowPages = [];
    let trackedCount = 0;
    let noteCount = 0;
    const missingAltImgs = [];

    list.forEach((p, idx) => {
      const card = cards[idx];
      const ed = card ? card.querySelector('.page-editable') : null;
      const tmp = document.createElement('div');
      tmp.innerHTML = ed ? ed.innerHTML : (p.html || '');
      const text = (tmp.textContent || '').trim();
      const hasMedia = !!tmp.querySelector('img,table,hr,ul.kt-checklist,.kt-callout') ||
        !!p.drawing || !!p.pdfBg ||
        (Array.isArray(p.boxes) && p.boxes.length > 0) ||
        (Array.isArray(p.stamps) && p.stamps.length > 0) ||
        (Array.isArray(p.forms) && p.forms.length > 0) ||
        (Array.isArray(p.images) && p.images.length > 0);
      if (!text && !hasMedia) blankPages.push(idx + 1);

      if (settings.layout === 'print' && card && ed && !p.isSlide) {
        if (ed.scrollHeight > card.clientHeight + 4) overflowPages.push(idx);
      }

      trackedCount += tmp.querySelectorAll('ins.kt-ins, del.kt-del').length;
      if (Array.isArray(p.stickyNotes)) noteCount += p.stickyNotes.length;
      else if (Array.isArray(p.notes)) noteCount += p.notes.length;

      tmp.querySelectorAll('img').forEach(im => {
        if (!im.getAttribute('alt') || !im.getAttribute('alt').trim()) missingAltImgs.push(idx + 1);
      });
      if (Array.isArray(p.images)) {
        p.images.forEach(im => {
          if (!im.alt || !im.alt.trim()) missingAltImgs.push(idx + 1);
        });
      }
    });

    issues.push(blankPages.length
      ? { id: 'blank', ok: false, title: `${blankPages.length} blank page(s) detected`, detail: `Pages with no content: ${blankPages.join(', ')}.` }
      : { id: 'blank', ok: true, title: 'No blank pages', detail: `${list.length} page(s) contain content.` });

    issues.push(overflowPages.length
      ? {
          id: 'overflow',
          ok: false,
          title: `${overflowPages.length} overflowing Print-layout page(s)`,
          detail: `Content exceeds fixed page height on page(s): ${overflowPages.map(i => i + 1).join(', ')}.`,
          actionLabel: 'Split Overflow',
          run: () => {
            if (typeof window.splitPageOverflow === 'function') {
              for (let i = overflowPages.length - 1; i >= 0; i--) {
                window.splitPageOverflow(overflowPages[i]);
              }
              renderPreflightModal();
            } else {
              notify('Overflow splitter unavailable');
            }
          }
        }
      : { id: 'overflow', ok: true, title: 'No Print-layout page overflows', detail: 'All pages fit cleanly inside print bounds.' });

    issues.push(trackedCount > 0
      ? {
          id: 'tracked',
          ok: false,
          title: `${trackedCount} unaccepted tracked change(s)`,
          detail: 'Review or accept pending insertions/deletions before sharing.',
          actionLabel: 'Accept All',
          run: () => {
            applyAllTrackChanges('accept');
            renderPreflightModal();
          }
        }
      : { id: 'tracked', ok: true, title: 'No pending tracked changes', detail: 'Document markup is finalized.' });

    issues.push(noteCount > 0
      ? { id: 'notes', ok: false, title: `${noteCount} sticky note comment(s) present`, detail: 'Check or resolve sticky note annotations before final distribution.' }
      : { id: 'notes', ok: true, title: 'No unresolved sticky note comments', detail: 'Comment threads are clear.' });

    issues.push(missingAltImgs.length
      ? { id: 'alt', ok: false, title: `${missingAltImgs.length} image(s) missing alt text`, detail: `Images without alt descriptions on page(s): ${Array.from(new Set(missingAltImgs)).join(', ')}.` }
      : { id: 'alt', ok: true, title: 'All images have alt text', detail: 'Accessibility check passed.' });

    return issues;
  }

  function renderPreflightModal() {
    if (!preflightModal) return;
    const body = $('mswPreflightList');
    const summary = $('mswPreflightSummary');
    if (!body || !summary) return;
    const checks = runDocumentPreflight();
    const warnCount = checks.filter(c => !c.ok).length;
    summary.className = `msw-preflight-summary ${warnCount === 0 ? 'ok' : 'warn'}`;
    summary.textContent = warnCount === 0
      ? 'All 6 preflight checks passed — document is ready to export.'
      : `${warnCount} item(s) need attention before final export.`;

    body.replaceChildren();
    checks.forEach(item => {
      const row = document.createElement('div');
      row.className = `msw-preflight-row ${item.ok ? 'is-ok' : 'is-warn'}`;
      const badge = document.createElement('span');
      badge.className = 'msw-preflight-icon';
      badge.textContent = item.ok ? '✓' : '!';
      const info = document.createElement('div');
      info.className = 'msw-preflight-info';
      info.innerHTML = `<strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.detail)}</span>`;
      row.append(badge, info);
      if (!item.ok && typeof item.run === 'function') {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-sm btn-primary';
        btn.textContent = item.actionLabel || 'Fix';
        btn.addEventListener('click', item.run);
        row.appendChild(btn);
      }
      body.appendChild(row);
    });
  }

  function openPreflightModal() {
    if (!Array.isArray(pages) || pages.length === 0) return notify('Create or open a document first');
    renderPreflightModal();
    if (preflightModal) preflightModal.classList.add('open');
  }

  function applyTrackDecision(root, decision) {
    if (decision === 'accept') {
      root.querySelectorAll('del.kt-del').forEach(node => node.remove());
      root.querySelectorAll('ins.kt-ins').forEach(node => {
        const parent = node.parentNode;
        while (node.firstChild) parent.insertBefore(node.firstChild, node);
        node.remove();
      });
      return;
    }
    root.querySelectorAll('ins.kt-ins').forEach(node => node.remove());
    root.querySelectorAll('del.kt-del').forEach(node => {
      const parent = node.parentNode;
      while (node.firstChild) parent.insertBefore(node.firstChild, node);
      node.remove();
    });
  }

  function applyAllTrackChanges(decision) {
    hideChangePopover();
    if (typeof syncAllEditablesToState === 'function') syncAllEditablesToState();
    pages.forEach(page => {
      const holder = document.createElement('div');
      holder.innerHTML = page.html || '';
      applyTrackDecision(holder, decision);
      page.html = holder.innerHTML;
    });
    if (typeof renderPages === 'function') renderPages();
    commitDocumentChange();
    notify(decision === 'accept' ? 'All tracked changes accepted' : 'All tracked changes rejected');
  }

  function getTrackedChangeNodes() {
    return Array.from(document.querySelectorAll('#pagesWrapper .page-editable ins.kt-ins, #pagesWrapper .page-editable del.kt-del'));
  }

  function hideChangePopover() {
    if (activeChangeNode) activeChangeNode.classList.remove('msw-change-active');
    activeChangeNode = null;
    if (changePopover) changePopover.hidden = true;
  }

  function decideSingleChange(node, decision) {
    if (!node || !node.isConnected) return hideChangePopover();
    const host = node.closest('.page-editable');
    const isIns = node.tagName === 'INS';
    if ((decision === 'accept' && isIns) || (decision === 'reject' && !isIns)) {
      const parent = node.parentNode;
      while (node.firstChild) parent.insertBefore(node.firstChild, node);
      node.remove();
    } else {
      node.remove();
    }
    hideChangePopover();
    if (host) dispatchEditorInput(host);
    notify(decision === 'accept' ? 'Change accepted' : 'Change rejected');
  }

  function openChangePopoverFor(node) {
    if (!node || !node.isConnected || !changePopover) return;
    if (activeChangeNode && activeChangeNode !== node) activeChangeNode.classList.remove('msw-change-active');
    activeChangeNode = node;
    activeChangeNode.classList.add('msw-change-active');
    const label = node.tagName === 'INS' ? 'Insertion' : 'Deletion';
    $('mswChangePopoverLabel').textContent = label;
    changePopover.hidden = false;
    const rect = node.getBoundingClientRect();
    const popW = changePopover.offsetWidth || 220;
    const top = Math.max(64, Math.min(window.innerHeight - 48, Math.round(rect.bottom + 6)));
    const left = Math.max(10, Math.min(window.innerWidth - popW - 10, Math.round(rect.left)));
    changePopover.style.top = `${top}px`;
    changePopover.style.left = `${left}px`;
  }

  function navigateTrackedChange(dir) {
    const list = getTrackedChangeNodes();
    if (!list.length) {
      hideChangePopover();
      return notify('No tracked changes found');
    }
    if (activeChangeNode && list.includes(activeChangeNode)) {
      activeChangeCursor = (list.indexOf(activeChangeNode) + dir + list.length) % list.length;
    } else {
      activeChangeCursor = dir > 0 ? 0 : list.length - 1;
    }
    const target = list[activeChangeCursor];
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    requestAnimationFrame(() => openChangePopoverFor(target));
  }

  function markDeletedRange(host, range, backward) {
    if (range.collapsed) {
      const container = range.startContainer;
      let textNode = null;
      let start = 0;
      let end = 0;
      if (container.nodeType === Node.TEXT_NODE) {
        textNode = container;
        if (range.startOffset > 0 && backward) {
          start = range.startOffset - 1;
          end = range.startOffset;
        } else if (range.startOffset < textNode.nodeValue.length && !backward) {
          start = range.startOffset;
          end = range.startOffset + 1;
        } else {
          textNode = findAdjacentText(host, range, backward);
          start = backward && textNode ? textNode.nodeValue.length - 1 : 0;
          end = textNode ? start + 1 : 0;
        }
      } else {
        textNode = findAdjacentText(host, range, backward);
        start = backward && textNode ? textNode.nodeValue.length - 1 : 0;
        end = textNode ? start + 1 : 0;
      }
      if (!textNode || !host.contains(textNode) || end <= start) return false;
      const adjacent = document.createRange();
      adjacent.setStart(textNode, start);
      adjacent.setEnd(textNode, end);
      range = adjacent;
    }
    const wrappers = wrapSelectedText(range, () => {
      const del = document.createElement('del');
      del.className = trackedClass.delete;
      return del;
    });
    if (!wrappers.length) return false;
    const last = wrappers[wrappers.length - 1];
    const caret = document.createRange();
    caret.setStartAfter(last);
    caret.collapse(true);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(caret);
    savedRange = caret.cloneRange();
    return true;
  }

  function findAdjacentText(host, caretRange, backward) {
    const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
    const caret = caretRange.cloneRange();
    caret.collapse(true);
    let candidate = null;
    let textNode;
    while ((textNode = walker.nextNode())) {
      if (!textNode.nodeValue || (textNode.parentElement && textNode.parentElement.closest('del.kt-del'))) continue;
      const point = document.createRange();
      point.setStart(textNode, backward ? textNode.nodeValue.length : 0);
      point.collapse(true);
      const order = caret.compareBoundaryPoints(Range.START_TO_START, point);
      if (backward) {
        if (order >= 0) candidate = textNode;
      } else if (order <= 0) {
        return textNode;
      }
    }
    return candidate;
  }

  function handleBeforeInput(event) {
    const host = event.target && event.target.closest ? event.target.closest('#pagesWrapper .page-editable') : null;
    if (!host || !settings.trackChanges || event.isComposing) {
      if (host && !event.isComposing && pendingFontSize && !settings.trackChanges && (event.inputType === 'insertText' || event.inputType === 'insertFromPaste') && event.data) {
        event.preventDefault();
        const range = getEditorRange(false);
        if (!range || selectionHost(range) !== host) return;
        range.deleteContents();
        const span = document.createElement('span');
        span.style.fontSize = `${pendingFontSize}pt`;
        span.textContent = event.data;
        range.insertNode(span);
        if (span.firstChild) {
          range.setStart(span.firstChild, span.firstChild.textContent.length);
        } else {
          range.setStartAfter(span);
        }
        range.collapse(true);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        savedRange = range.cloneRange();
        pendingFontSize = null;
        host.dispatchEvent(new Event('input', { bubbles: true }));
      }
      return;
    }

    const selection = window.getSelection();
    if (!selection || !selection.rangeCount) return;
    const range = selection.getRangeAt(0).cloneRange();
    if (event.inputType === 'insertText' || event.inputType === 'insertFromPaste') {
      const text = event.data || (event.dataTransfer && event.dataTransfer.getData('text/plain'));
      if (!text) return;
      event.preventDefault();
      range.deleteContents();
      const ins = document.createElement('ins');
      ins.className = trackedClass.insert;
      ins.textContent = text;
      range.insertNode(ins);
      if (ins.firstChild) range.setStart(ins.firstChild, ins.firstChild.textContent.length);
      else range.setStartAfter(ins);
      range.collapse(true);
      selection.removeAllRanges();
      selection.addRange(range);
      savedRange = range.cloneRange();
      host.dispatchEvent(new Event('input', { bubbles: true }));
    } else if (event.inputType === 'deleteContentBackward' || event.inputType === 'deleteContentForward' || event.inputType === 'deleteByCut') {
      event.preventDefault();
      if (markDeletedRange(host, range, event.inputType !== 'deleteContentForward')) host.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }

  /* =================== READ ALOUD =================== */
  function clearSpeakingHighlight() {
    if (speakingBlockEl) speakingBlockEl.classList.remove('msw-speaking-block');
    speakingBlockEl = null;
  }

  function updateReadAloudUI() {
    const btn = $('mswReadAloudBtn');
    const stopBtn = $('mswReadStopBtn');
    if (btn) {
      btn.textContent = speechState === 'playing' ? 'Pause' : speechState === 'paused' ? 'Resume' : 'Read Aloud';
      btn.classList.toggle('active', speechState !== 'idle');
    }
    if (stopBtn) stopBtn.disabled = speechState === 'idle';
  }

  function stopReadAloud() {
    speechState = 'idle';
    speechBlocks = [];
    speechIndex = 0;
    speechUtterance = null;
    clearSpeakingHighlight();
    if (window.speechSynthesis) {
      try { window.speechSynthesis.cancel(); } catch (_) {}
    }
    updateReadAloudUI();
  }

  function speakNextBlock() {
    if (speechState !== 'playing' || !window.speechSynthesis) return;
    if (speechIndex >= speechBlocks.length) {
      stopReadAloud();
      notify('Finished reading');
      return;
    }
    const entry = speechBlocks[speechIndex];
    clearSpeakingHighlight();
    if (entry.el && entry.el.isConnected) {
      speakingBlockEl = entry.el;
      speakingBlockEl.classList.add('msw-speaking-block');
      speakingBlockEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    const utt = new SpeechSynthesisUtterance(entry.text);
    const rateSel = $('mswReadSpeed');
    utt.rate = rateSel ? (Number(rateSel.value) || 1) : 1;
    speechUtterance = utt;
    utt.onend = () => {
      if (speechState !== 'playing') return;
      speechIndex++;
      speakNextBlock();
    };
    utt.onerror = () => {
      if (speechState === 'playing') stopReadAloud();
    };
    window.speechSynthesis.speak(utt);
  }

  function toggleReadAloud() {
    if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') {
      return notify('Read Aloud is not supported in this browser');
    }
    if (speechState === 'playing') {
      speechState = 'paused';
      try { window.speechSynthesis.pause(); } catch (_) {}
      updateReadAloudUI();
      return;
    }
    if (speechState === 'paused') {
      speechState = 'playing';
      try { window.speechSynthesis.resume(); } catch (_) {}
      updateReadAloudUI();
      return;
    }

    const editor = activeEditable();
    if (!editor) return notify('Open a document page first');
    const candidates = Array.from(editor.querySelectorAll('h1,h2,h3,h4,p,li,blockquote'));
    const rawList = candidates.length ? candidates : [editor];
    speechBlocks = rawList.map(el => {
      const clone = el.cloneNode(true);
      clone.querySelectorAll('del.kt-del').forEach(d => d.remove());
      return { el, text: (clone.textContent || '').trim() };
    }).filter(b => b.text.length > 0);

    if (!speechBlocks.length) return notify('No readable text on this page');
    window.speechSynthesis.cancel();
    speechIndex = 0;
    speechState = 'playing';
    updateReadAloudUI();
    speakNextBlock();
  }

  /* =================== OUTLINE / NAVIGATION PANE =================== */
  function setNavView(mode) {
    navView = mode === 'outline' ? 'outline' : 'pages';
    settings.navView = navView;
    saveSettings();
    const thumbs = $('thumbnailList');
    if (thumbs) thumbs.style.display = navView === 'pages' ? 'flex' : 'none';
    if (outlineListEl) outlineListEl.style.display = navView === 'outline' ? 'flex' : 'none';
    if ($('mswNavPagesBtn')) $('mswNavPagesBtn').classList.toggle('active', navView === 'pages');
    if ($('mswNavOutlineBtn')) $('mswNavOutlineBtn').classList.toggle('active', navView === 'outline');
    if (navView === 'outline') refreshOutline();
  }

  function refreshOutline() {
    if (!outlineListEl) return;
    outlineListEl.innerHTML = '';
    const editors = Array.from(document.querySelectorAll('#pagesWrapper .page-editable'));
    const headings = [];

    if (editors.length) {
      editors.forEach((ed, pageIdx) => {
        ed.querySelectorAll('h1,h2,h3').forEach((h, hIdx) => {
          if (h.closest('.kaakitham-toc')) return;
          const text = (h.textContent || '').trim();
          if (!text) return;
          headings.push({ text, level: Number(h.tagName.slice(1)), pageIdx, el: h, hIdx });
        });
      });
    } else if (Array.isArray(pages)) {
      pages.forEach((p, pageIdx) => {
        const tmp = document.createElement('div');
        tmp.innerHTML = p.html || '';
        tmp.querySelectorAll('h1,h2,h3').forEach((h, hIdx) => {
          if (h.closest('.kaakitham-toc')) return;
          const text = (h.textContent || '').trim();
          if (text) headings.push({ text, level: Number(h.tagName.slice(1)), pageIdx, el: null, hIdx });
        });
      });
    }

    if (!headings.length) {
      outlineListEl.innerHTML = '<div style="font-size:0.74rem;color:var(--text-muted);padding:12px 6px;text-align:center;line-height:1.4;">Add Heading 1, 2, or 3 to navigate document sections here.</div>';
      return;
    }

    headings.forEach(item => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `msw-outline-item msw-outline-l${item.level}`;
      if (item.pageIdx === activePageIndex) btn.classList.add('active');
      btn.innerHTML = `<span class="msw-outline-text">${escapeHtml(item.text)}</span><span class="msw-outline-pg">P${item.pageIdx + 1}</span>`;
      btn.addEventListener('click', () => {
        if (typeof activePageIndex !== 'undefined') activePageIndex = item.pageIdx;
        if (typeof highlightActivePage === 'function') highlightActivePage();
        if (typeof updateModeUI === 'function') updateModeUI();
        if (item.el && item.el.isConnected) {
          item.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } else {
          const cards = document.querySelectorAll('#pagesWrapper .doc-page');
          if (cards[item.pageIdx]) cards[item.pageIdx].scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        if (typeof closeAllDrawers === 'function') closeAllDrawers();
        refreshOutline();
      });
      outlineListEl.appendChild(btn);
    });
  }

  function scheduleOutlineRefresh() {
    if (navView !== 'outline') return;
    clearTimeout(outlineDebounce);
    outlineDebounce = setTimeout(refreshOutline, 150);
  }

  function buildSidebarOutlineToggle() {
    const left = $('leftSidebar');
    const thumbs = $('thumbnailList');
    if (!left || !thumbs || $('mswNavModeBar')) return;
    const bar = document.createElement('div');
    bar.id = 'mswNavModeBar';
    bar.className = 'msw-nav-mode-bar';
    bar.innerHTML =
      '<button type="button" class="msw-nav-pill active" id="mswNavPagesBtn">Pages</button>' +
      '<button type="button" class="msw-nav-pill" id="mswNavOutlineBtn">Outline</button>';
    left.insertBefore(bar, thumbs);

    outlineListEl = document.createElement('div');
    outlineListEl.id = 'mswOutlineList';
    outlineListEl.className = 'msw-outline-list';
    outlineListEl.style.display = 'none';
    left.insertBefore(outlineListEl, thumbs.nextSibling);

    $('mswNavPagesBtn').addEventListener('click', () => setNavView('pages'));
    $('mswNavOutlineBtn').addEventListener('click', () => setNavView('outline'));
    setNavView(navView);
  }

  /* =================== VIEW, RULER & STATUS BAR =================== */
  function toggleSpellcheck() {
    settings.spellcheck = !settings.spellcheck;
    saveSettings();
    applyEditableSettings();
    updateStatusBar();
  }

  function toggleTrackChanges() {
    settings.trackChanges = !settings.trackChanges;
    saveSettings();
    document.body.classList.toggle('msw-track-enabled', settings.trackChanges);
    if ($('mswTrackToggle')) $('mswTrackToggle').classList.toggle('active', settings.trackChanges);
    updateStatusBar();
    notify(`Track Changes ${settings.trackChanges ? 'On' : 'Off'}`);
  }

  function applyEditableSettings() {
    document.querySelectorAll('#pagesWrapper .page-editable').forEach((editable, index) => {
      editable.setAttribute('spellcheck', settings.spellcheck ? 'true' : 'false');
      const page = pages && pages[index];
      const columns = page && Number(page.mswColumns);
      editable.style.columnCount = columns >= 1 && columns <= 3 ? String(columns) : '1';
      editable.style.columnGap = '36px';
    });
  }

  function setColumns(value) {
    const count = Math.max(1, Math.min(3, Number(value) || 1));
    const page = currentPage();
    const editor = activeEditable();
    if (!page || !editor || page.isSlide) return notify('Columns are available on document pages');
    page.mswColumns = count;
    editor.style.columnCount = String(count);
    editor.style.columnGap = '36px';
    commitDocumentChange();
  }

  function setLayout(mode) {
    settings.layout = mode === 'web' ? 'web' : 'print';
    saveSettings();
    document.body.classList.toggle('msw-web-layout', settings.layout === 'web');
    if ($('mswPrintLayout')) $('mswPrintLayout').classList.toggle('active', settings.layout === 'print');
    if ($('mswWebLayout')) $('mswWebLayout').classList.toggle('active', settings.layout === 'web');
    lastRulerKey = '';
    updateRuler();
    if (typeof applyZoomLayout === 'function') applyZoomLayout();
  }

  function setRulerVisible(show) {
    settings.showRuler = !!show;
    saveSettings();
    lastRulerKey = '';
    updateRuler();
    if ($('mswRulerToggle')) $('mswRulerToggle').classList.toggle('active', settings.showRuler);
  }

  function updateRuler() {
    if (!ruler) return;
    const shouldShow = wordModeVisible() && settings.layout === 'print' && settings.showRuler;
    ruler.hidden = !shouldShow;
    if (!shouldShow) return;

    const wrap = $('pagesWrapper');
    const card = document.querySelectorAll('#pagesWrapper .doc-page')[activePageIndex];
    if (!wrap || !card || card.classList.contains('ppt-slide')) {
      ruler.hidden = true;
      return;
    }

    if (ruler.parentElement !== wrap || wrap.firstElementChild !== ruler) {
      wrap.insertBefore(ruler, wrap.firstChild);
    }

    const page = currentPage();
    const dims = typeof window.getKaakithamPageDimensions === 'function' ? window.getKaakithamPageDimensions(page) : null;
    const width = Math.max(1, (dims && dims.width) || parseFloat(card.style.width) || card.offsetWidth || 794);
    const computed = window.getComputedStyle(card);
    const leftMargin = Math.max(0, parseFloat(computed.paddingLeft) || 64);
    const rightMargin = Math.max(0, parseFloat(computed.paddingRight) || 64);
    const physicalCm = getPagePhysicalCm(page);
    const key = `${activePageIndex}|${width}|${leftMargin}|${rightMargin}|${rulerUnit}|${physicalCm}`;
    if (key === lastRulerKey && ruler.childElementCount > 0) return;
    lastRulerKey = key;

    ruler.style.width = `${width}px`;
    ruler.replaceChildren();
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${width} 28`);
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', '28');
    svg.setAttribute('aria-label', `Horizontal ruler in ${rulerUnit === 'cm' ? 'centimetres' : 'inches'}`);

    const leftShade = document.createElementNS(svgNS, 'rect');
    leftShade.setAttribute('x', '0');
    leftShade.setAttribute('y', '0');
    leftShade.setAttribute('width', String(leftMargin));
    leftShade.setAttribute('height', '28');
    leftShade.setAttribute('fill', 'rgba(100,116,139,.14)');
    svg.appendChild(leftShade);

    const rightShade = document.createElementNS(svgNS, 'rect');
    rightShade.setAttribute('x', String(Math.max(leftMargin, width - rightMargin)));
    rightShade.setAttribute('y', '0');
    rightShade.setAttribute('width', String(rightMargin));
    rightShade.setAttribute('height', '28');
    rightShade.setAttribute('fill', 'rgba(100,116,139,.14)');
    svg.appendChild(rightShade);

    const unitWidth = rulerUnit === 'cm' ? (width / physicalCm) : (width / (physicalCm / 2.54));
    const stepsPerUnit = 8;
    const step = unitWidth / stepsPerUnit;
    for (let x = leftMargin, i = 0; x <= width - rightMargin; x += step, i++) {
      const remainder = i % stepsPerUnit;
      const tick = document.createElementNS(svgNS, 'line');
      const length = remainder === 0 ? 12 : remainder % 2 === 0 ? 7 : 4;
      tick.setAttribute('x1', String(x));
      tick.setAttribute('x2', String(x));
      tick.setAttribute('y1', '0');
      tick.setAttribute('y2', String(length));
      tick.setAttribute('stroke', 'var(--text-muted)');
      tick.setAttribute('stroke-width', remainder === 0 ? '1.2' : '0.7');
      svg.appendChild(tick);
      if (remainder === 0) {
        const label = document.createElementNS(svgNS, 'text');
        label.setAttribute('x', String(x + 2));
        label.setAttribute('y', '23');
        label.setAttribute('fill', 'var(--text-muted)');
        label.setAttribute('font-size', '9');
        label.textContent = String(Math.round((x - leftMargin) / unitWidth));
        svg.appendChild(label);
      }
    }
    ruler.appendChild(svg);
    const unitButton = document.createElement('button');
    unitButton.type = 'button';
    unitButton.className = 'msw-ruler-unit';
    unitButton.textContent = rulerUnit;
    unitButton.title = 'Switch ruler units';
    unitButton.addEventListener('mousedown', event => event.preventDefault());
    unitButton.addEventListener('click', () => {
      rulerUnit = rulerUnit === 'cm' ? 'in' : 'cm';
      settings.rulerUnit = rulerUnit;
      saveSettings();
      lastRulerKey = '';
      updateRuler();
    });
    ruler.appendChild(unitButton);
  }

  function updateStatusBar() {
    const bar = $('mswStatusBar');
    if (!bar) return;
    const total = Array.isArray(pages) ? pages.length : 0;
    const active = total ? Math.min(total, Math.max(1, activePageIndex + 1)) : 0;
    $('mswPageStatus').textContent = `Page ${active} of ${total}`;
    $('mswSpellStatus').textContent = `Spellcheck ${settings.spellcheck ? 'On' : 'Off'}`;
    if ($('mswSpellToggle')) {
      $('mswSpellToggle').textContent = settings.spellcheck ? 'Spellcheck: On' : 'Spellcheck: Off';
      $('mswSpellToggle').classList.toggle('active', settings.spellcheck);
    }
    if ($('mswTrackToggle')) $('mswTrackToggle').classList.toggle('active', settings.trackChanges);
    $('mswTrackStatus').textContent = settings.trackChanges ? 'Track Changes On' : 'Track Changes Off';
    $('mswTrackStatus').classList.toggle('msw-status-track-on', settings.trackChanges);

    const marginsSel = $('mswMargins');
    if (marginsSel) marginsSel.value = getActiveMargins();

    const colsSel = $('mswColumns');
    if ($('mswPdfToggleAnnots')) {
      const hidden = document.body.classList.contains('kaakitham-hide-annotations');
      $('mswPdfToggleAnnots').classList.toggle('active', hidden);
      $('mswPdfToggleAnnots').textContent = hidden ? 'Show Annots' : 'Hide Annots';
    }
    const cp = currentPage();
    if (colsSel && cp) colsSel.value = String(Math.max(1, Math.min(3, Number(cp.mswColumns) || 1)));
    const setup = cp && typeof window.getKaakithamPageSetup === 'function'
      ? window.getKaakithamPageSetup(cp)
      : ((cp && cp.pageSetup) || { size: 'A4', orientation: 'portrait' });
    if ($('mswPageSize') && document.activeElement !== $('mswPageSize')) {
      $('mswPageSize').value = setup.size || 'A4';
    }
    if ($('mswOrientation') && document.activeElement !== $('mswOrientation')) {
      $('mswOrientation').value = setup.orientation || 'portrait';
    }
    if ($('mswPaperStatus')) {
      const oText = setup.orientation === 'landscape' ? 'Landscape' : 'Portrait';
      $('mswPaperStatus').textContent = `${setup.size || 'A4'} · ${oText}`;
    }

    const activeBorder = normalizeBorderPreset(
      (cp && !cp.isSlide && cp.pageBorder) ||
      (Array.isArray(pages) && (pages.find(p => p && !p.isSlide && p.pageBorder) || {}).pageBorder) ||
      'none'
    );
    if ($('mswPageBorder')) $('mswPageBorder').value = activeBorder;
    if ($('mswPdfBorder')) $('mswPdfBorder').value = activeBorder;

    const label = $('zoomLabel');
    const slider = $('mswZoomSlider');
    const percent = label ? parseInt(label.textContent, 10) : 100;
    if (slider && Number.isFinite(percent)) slider.value = String(Math.min(160, Math.max(50, percent)));
    $('mswZoomValue').textContent = `${slider ? slider.value : percent}%`;

    const barVisible = wordModeVisible();
    bar.classList.toggle('visible', barVisible);
    document.body.classList.toggle('msw-editor-visible', barVisible);
    document.body.classList.toggle('msw-slide-mode', inEditor() && isSlideMode());
    document.body.classList.toggle('msw-track-enabled', settings.trackChanges);
    updateRuler();
    updateDrawerOffset();
  }

  function setActiveTab(tab) {
    if (!TABS.includes(tab)) return;
    activeTab = tab;
    settings.tab = tab;
    saveSettings();
    document.querySelectorAll('.msw-tab').forEach(button => {
      const active = button.dataset.mswTab === tab;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    document.querySelectorAll('.msw-ribbon-panel').forEach(panel => {
      panel.classList.toggle('active', panel.dataset.mswPanel === tab);
    });
    if (tableTools) updateTableTools();
    updateDrawerOffset();
  }

  function commitMode() {
    const editing = inEditor();
    const slide = editing && isSlideMode();
    const isWord = wordModeVisible();
    const strip = $('mswTabs');
    const editRibbonEl = $('editRibbon');
    if (strip) strip.classList.toggle('open', isWord && !!(editRibbonEl && editRibbonEl.classList.contains('open')));
    if (!inEditor() && zenModeActive) setZenMode(false);
    document.body.classList.toggle('msw-slide-mode', slide);
    document.body.classList.toggle('msw-editor-visible', isWord);
    if ($('mswStatusBar')) $('mswStatusBar').classList.toggle('visible', isWord);
    if (tableTools) updateTableTools();
    applyEditableSettings();
    applyPageBordersToDom();
    setActiveTab(activeTab);
    updateStatusBar();
    updateRuler();
    updateDrawerOffset();
    scheduleOutlineRefresh();
  }

  /* =================== RIBBON DISTRIBUTION (INCL. LATE DOMContentLoaded BUTTONS) =================== */
  function classifyRibbonElement(element) {
    const id = (element.id || '').toLowerCase();
    const label = `${element.textContent || ''} ${element.title || ''} ${element.getAttribute('aria-label') || ''}`.toLowerCase();
    if (element.classList.contains('ppt-pro-controls') || element.classList.contains('slide-theme-bar')) return 'Insert';
    if (element.classList.contains('draw-subbar') || id.includes('draw') || id.includes('pen')) return 'Insert';
    if (id === 'annotatemenubtn' || id === 'stampsmenubtn' || id === 'redacttoolbtn' || id === 'whiteouttoolbtn' || id === 'formsmenubtn') return 'PDF Studio';
    if (id === 'toggleannotationsbtn') return 'View';
    if (id === 'linktoolbtn') return 'Insert';
    if (id.includes('blockselect') || id.includes('fontfamily') || id.includes('fontsize') || element.hasAttribute('data-cmd') || element.classList.contains('color-picker-wrap')) return 'Home';
    if (id.includes('pagesetup')) return 'Layout';
    if (id.includes('toc') || /table|image|text box|sign|\+ page/.test(label)) return 'Insert';
    if (/find|replace/.test(label)) return 'Review';
    if (/annotation/.test(label)) return 'View';
    return 'Insert';
  }

  function distributeRibbonChildren(ribbon, panels) {
    const children = Array.from(ribbon.children).filter(element => !element.classList.contains('msw-ribbon-panel'));
    children.forEach(element => {
      if (element.classList.contains('ribbon-sep')) {
        element.remove();
        return;
      }
      if (element.classList.contains('word-pro-controls')) {
        Array.from(element.children).forEach(control => {
          if (control.classList.contains('ribbon-sep')) return;
          const id = control.id || '';
          const target = id === 'wordProPageSetup' ? 'Layout' : id === 'wordProToc' ? 'Insert' : 'Home';
          if (id === 'wordProPageSetup' || id === 'wordProToc') control.classList.add('msw-word-only');
          panels[target].appendChild(control);
        });
        element.remove();
        return;
      }
      if (element.id === 'fontSizeSelect') element.hidden = true;
      if (element.getAttribute('onclick') === 'insertTable()') {
        element.classList.add('msw-legacy-table-btn');
        element.hidden = true;
      }
      const targetTab = classifyRibbonElement(element);
      if (targetTab === 'PDF Studio' && panels.PDFStudioAnnotateGroup) {
        panels.PDFStudioAnnotateGroup.appendChild(element);
      } else {
        panels[targetTab].appendChild(element);
      }
    });
  }

  function makeButton(text, id, title, extraCls) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `tool-btn msw-action${extraCls ? ' ' + extraCls : ''}`;
    button.id = id;
    button.textContent = text;
    if (title) button.title = title;
    return button;
  }

  function group(parent, label, extraCls) {
    const container = document.createElement('div');
    container.className = `msw-control-group${extraCls ? ' ' + extraCls : ''}`;
    if (label) {
      const heading = document.createElement('span');
      heading.className = 'msw-group-label';
      heading.textContent = label;
      container.appendChild(heading);
    }
    parent.appendChild(container);
    return container;
  }

  function buildRibbon() {
    const ribbon = $('editRibbon');
    if (!ribbon) return;
    const tabs = document.createElement('div');
    tabs.id = 'mswTabs';
    tabs.className = 'msw-tabs';
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', 'Document ribbon tabs');
    tabButtons = {};
    TABS.forEach(tab => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'msw-tab';
      button.dataset.mswTab = tab;
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-selected', 'false');
      button.textContent = tab;
      button.addEventListener('click', () => setActiveTab(tab));
      tabs.appendChild(button);
      tabButtons[tab] = button;
    });
    ribbon.parentNode.insertBefore(tabs, ribbon);

    const panels = {};
    TABS.forEach(tab => {
      const panel = document.createElement('div');
      panel.className = 'msw-ribbon-panel';
      panel.dataset.mswPanel = tab;
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-label', `${tab} tools`);
      ribbon.appendChild(panel);
      panels[tab] = panel;
    });
    ribbonPanels = panels;
    distributeRibbonChildren(ribbon, panels);

    /* ---- HOME ---- */
    const home = panels.Home;
    const fontGroup = group(home, 'Font');
    const fontSize = document.createElement('input');
    fontSize.type = 'number';
    fontSize.id = 'mswFontSize';
    fontSize.className = 'ribbon-select msw-font-size';
    fontSize.min = '8';
    fontSize.max = '72';
    fontSize.step = '1';
    fontSize.value = '12';
    fontSize.setAttribute('list', 'mswFontSizeChoices');
    fontSize.setAttribute('aria-label', 'Font size in points');
    fontSize.title = 'Font size (8pt to 72pt)';
    const sizeList = document.createElement('datalist');
    sizeList.id = 'mswFontSizeChoices';
    [8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 32, 36, 48, 72].forEach(size => {
      const option = document.createElement('option');
      option.value = String(size);
      sizeList.appendChild(option);
    });
    const sizeDown = makeButton('A−', 'mswFontSmaller', 'Decrease font size');
    const sizeUp = makeButton('A+', 'mswFontLarger', 'Increase font size');
    const smallCapsBtn = makeButton('SmCaps', 'mswSmallCaps', 'Toggle Small Caps font style', 'msw-word-only');
    const applyDocFontBtn = makeButton('Doc Font', 'mswApplyFontDoc', 'Apply selected font as the whole document default font (e.g. Times New Roman)', 'msw-word-only');
    if ($('fontFamilySelect')) fontGroup.append($('fontFamilySelect'));
    fontGroup.append(fontSize, sizeList, sizeDown, sizeUp, smallCapsBtn, applyDocFontBtn);

    const scriptGroup = group(home, 'Script');
    scriptGroup.append(
      makeButton('X₂', 'mswSubscript', 'Subscript'),
      makeButton('X²', 'mswSuperscript', 'Superscript')
    );

    const alignGroup = group(home, 'Paragraph');
    alignGroup.append(
      makeButton('Justify', 'mswJustify', 'Justify text'),
      makeButton('Checklist', 'mswChecklistBtn', 'Insert interactive checklist item', 'msw-word-only')
    );

    const caseGroup = group(home, 'Case');
    const caseSelect = document.createElement('select');
    caseSelect.id = 'mswChangeCase';
    caseSelect.className = 'ribbon-select input-sm';
    caseSelect.setAttribute('aria-label', 'Change case');
    caseSelect.innerHTML = '<option value="">Change Case</option><option value="sentence">Sentence case</option><option value="lower">lowercase</option><option value="upper">UPPERCASE</option><option value="title">Capitalize Each Word</option>';
    caseGroup.appendChild(caseSelect);

    const painterGroup = group(home, 'Clipboard');
    painterGroup.appendChild(makeButton('Format Painter', 'mswFormatPainter', 'Copy formatting and apply it to the next text selection'));

    const textSpacingGroup = group(home, 'Text Spacing', 'msw-word-only');
    const wordSpacingSel = document.createElement('select');
    wordSpacingSel.id = 'mswWordSpacing';
    wordSpacingSel.className = 'ribbon-select input-sm';
    wordSpacingSel.setAttribute('aria-label', 'Word spacing');
    wordSpacingSel.title = 'Word Spacing (select words or active paragraph)';
    wordSpacingSel.innerHTML = [
      '<option value="normal">Word Space: Normal</option>',
      '<option value="-1px">Word: Tight (-1px)</option>',
      '<option value="-0.5px">Word: Compact (-0.5px)</option>',
      '<option value="1.5px">Word: Relaxed (+1.5px)</option>',
      '<option value="3px">Word: Wide (+3px)</option>',
      '<option value="6px">Word: Extra Wide (+6px)</option>',
      '<option value="10px">Word: Double (+10px)</option>'
    ].join('');
    const letterSpacingSel = document.createElement('select');
    letterSpacingSel.id = 'mswLetterSpacing';
    letterSpacingSel.className = 'ribbon-select input-sm';
    letterSpacingSel.setAttribute('aria-label', 'Letter spacing');
    letterSpacingSel.title = 'Letter / Character Spacing';
    letterSpacingSel.innerHTML = [
      '<option value="normal">Letter Space: Normal</option>',
      '<option value="-0.03em">Letter: Tight (-0.03em)</option>',
      '<option value="-0.015em">Letter: Compact (-0.015em)</option>',
      '<option value="0.03em">Letter: Expanded (+0.03em)</option>',
      '<option value="0.06em">Letter: Wide (+0.06em)</option>',
      '<option value="0.12em">Letter: Display (+0.12em)</option>'
    ].join('');
    textSpacingGroup.append(wordSpacingSel, letterSpacingSel);

    const stylesGroup = group(home, 'Quick Styles', 'msw-word-only');
    const styles = document.createElement('div');
    styles.className = 'msw-quick-styles';
    ['Normal', 'Title', 'Subtitle', 'Heading 1', 'Heading 2', 'Quote'].forEach(name => {
      const button = makeButton(name, `mswStyle${name.replace(/\W/g, '')}`, name);
      button.addEventListener('mousedown', event => event.preventDefault());
      button.addEventListener('click', () => applyQuickStyle(name));
      styles.appendChild(button);
    });
    const calloutBtn = makeButton('Callout', 'mswCalloutBtn', 'Insert styled Callout / Tip box', 'msw-word-only');
    const dropCapBtn = makeButton('Drop Cap', 'mswDropCapBtn', 'Toggle Drop Cap on active paragraph', 'msw-word-only');
    styles.append(calloutBtn, dropCapBtn);
    stylesGroup.appendChild(styles);

    /* ---- INSERT ---- */
    const insert = panels.Insert;
    const pageGroup = group(insert, 'Pages', 'msw-word-only');
    pageGroup.append(
      makeButton('Page Break', 'mswPageBreak', 'Insert page break (Ctrl+Enter)', 'msw-word-only'),
      makeButton('Cover Page', 'mswCoverPage', 'Insert a cover page', 'msw-word-only')
    );

    const blocksGroup = group(insert, 'Blocks', 'msw-word-only');
    blocksGroup.append(
      makeButton('Checklist', 'mswInsertChecklist', 'Insert interactive checklist', 'msw-word-only'),
      makeButton('Callout Box', 'mswInsertCallout', 'Insert styled Callout box', 'msw-word-only')
    );

    const tableGroup = group(insert, 'Table');
    const tableAnchor = document.createElement('div');
    tableAnchor.className = 'msw-popover-anchor';
    const tableButton = makeButton('Table Grid ▾', 'mswTableGridButton', 'Choose table rows and columns');
    tablePicker = document.createElement('div');
    tablePicker.className = 'msw-popover msw-table-picker';
    tablePicker.id = 'mswTableGridPicker';
    tablePicker.hidden = true;
    const pickerLabel = document.createElement('div');
    pickerLabel.className = 'msw-picker-label';
    pickerLabel.textContent = 'Select table size';
    const grid = document.createElement('div');
    grid.className = 'msw-grid-picker';
    for (let row = 1; row <= 6; row++) {
      for (let col = 1; col <= 6; col++) {
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.dataset.rows = String(row);
        cell.dataset.columns = String(col);
        cell.title = `${row} rows × ${col} columns`;
        cell.setAttribute('aria-label', cell.title);
        cell.addEventListener('mouseenter', () => updateGridPicker(row, col));
        cell.addEventListener('click', () => insertTable(row, col));
        grid.appendChild(cell);
      }
    }
    tablePicker.append(pickerLabel, grid);
    tableAnchor.appendChild(tableButton);
    document.body.appendChild(tablePicker);
    tableGroup.appendChild(tableAnchor);

    tableTools = document.createElement('div');
    tableTools.className = 'msw-table-tools';
    tableTools.id = 'mswTableTools';
    tableTools.hidden = true;
    tableTools.append(
      makeButton('Header Row', 'mswTableHeaderRow', 'Toggle first row as styled header row'),
      makeButton('Row ↑', 'mswRowAbove', 'Add row above'),
      makeButton('Row ↓', 'mswRowBelow', 'Add row below'),
      makeButton('Col ←', 'mswColumnLeft', 'Add column left'),
      makeButton('Col →', 'mswColumnRight', 'Add column right'),
      makeButton('Delete Row', 'mswDeleteRow', 'Delete current row'),
      makeButton('Delete Col', 'mswDeleteColumn', 'Delete current column'),
      makeButton('Merge Cells', 'mswMergeCells', 'Select adjacent cells by dragging or Shift-clicking, then merge them'),
      makeButton('Split Cell', 'mswSplitCell', 'Split into two columns, or restore a previously merged selection'),
      makeButton('Equal Width', 'mswEqualColumns', 'Distribute table columns evenly'),
      makeButton('Sort A–Z', 'mswTableSortAsc', 'Sort table rows ascending by active column'),
      makeButton('Sort Z–A', 'mswTableSortDesc', 'Sort table rows descending by active column')
    );
    const columnWidthLabel = document.createElement('label');
    columnWidthLabel.className = 'msw-column-width-control';
    columnWidthLabel.title = 'Set the active column width as a percentage of the table';
    columnWidthLabel.textContent = 'Col %';
    const columnWidth = document.createElement('input');
    columnWidth.type = 'number';
    columnWidth.id = 'mswColumnWidth';
    columnWidth.className = 'input-sm';
    columnWidth.min = '5';
    columnWidth.max = '95';
    columnWidth.step = '1';
    columnWidth.value = '50';
    columnWidth.setAttribute('aria-label', 'Active column width in percent');
    columnWidthLabel.appendChild(columnWidth);
    tableTools.appendChild(columnWidthLabel);
    const colorLabel = document.createElement('label');
    colorLabel.className = 'msw-cell-color';
    colorLabel.title = 'Cell background color';
    colorLabel.textContent = 'Cell';
    const cellColor = document.createElement('input');
    cellColor.type = 'color';
    cellColor.id = 'mswCellColor';
    cellColor.value = '#fff2cc';
    colorLabel.appendChild(cellColor);
    tableTools.append(colorLabel, makeButton('Borders', 'mswToggleBorders', 'Toggle table borders'));
    tableTools.addEventListener('mousedown', event => {
      if (event.target.type !== 'color' && event.target.id !== 'mswColumnWidth') event.preventDefault();
    });
    insert.appendChild(tableTools);

    const symbolsGroup = group(insert, 'Symbols');
    const symbolAnchor = document.createElement('div');
    symbolAnchor.className = 'msw-popover-anchor';
    const symbolButton = makeButton('Symbol ▾', 'mswSymbolsButton', 'Insert a symbol');
    symbolPicker = document.createElement('div');
    symbolPicker.className = 'msw-popover msw-symbol-picker';
    symbolPicker.id = 'mswSymbolPicker';
    symbolPicker.hidden = true;
    SYMBOLS.forEach(symbol => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'msw-symbol';
      button.textContent = symbol;
      button.title = `Insert ${symbol}`;
      button.addEventListener('click', () => {
        symbolPicker.hidden = true;
        insertTextAtSelection(symbol);
      });
      symbolPicker.appendChild(button);
    });
    symbolAnchor.appendChild(symbolButton);
    document.body.appendChild(symbolPicker);
    symbolsGroup.appendChild(symbolAnchor);

    const insertOther = group(insert, 'Other');
    insertOther.append(
      makeButton('Camera Scan', 'mswInsertCamera', 'Scan a paper document with camera and fit to exact A4/Letter size'),
      makeButton('QR Scan', 'mswInsertQr', 'Scan a QR code to open Word/PPT/PDF or create a QR poster'),
      makeButton('Horizontal Line', 'mswHorizontalLine', 'Insert horizontal line'),
      makeButton('Date & Time', 'mswDateTime', 'Insert current date and time')
    );

    /* ---- LAYOUT ---- */
    const layout = panels.Layout;
    const paperGroup = group(layout, 'A4 & Paper Format', 'msw-word-only');
    const pageSizeSel = document.createElement('select');
    pageSizeSel.id = 'mswPageSize';
    pageSizeSel.className = 'ribbon-select input-sm';
    pageSizeSel.setAttribute('aria-label', 'Page size');
    pageSizeSel.title = 'Paper Format (A4, Letter, Legal, A5)';
    pageSizeSel.innerHTML = '<option value="A4">A4 (210×297mm)</option><option value="Letter">Letter</option><option value="Legal">Legal</option><option value="A5">A5 (148×210mm)</option>';
    const orientSel = document.createElement('select');
    orientSel.id = 'mswOrientation';
    orientSel.className = 'ribbon-select input-sm';
    orientSel.setAttribute('aria-label', 'Page orientation');
    orientSel.title = 'Orientation';
    orientSel.innerHTML = '<option value="portrait">Portrait</option><option value="landscape">Landscape</option>';
    const docFontSel = document.createElement('select');
    docFontSel.id = 'mswDocFont';
    docFontSel.className = 'ribbon-select input-sm';
    docFontSel.setAttribute('aria-label', 'Document default letter type');
    docFontSel.title = 'Document Default Font / Letter Type';
    docFontSel.innerHTML = [
      '<option value="auto">Doc Font: Auto</option>',
      '<option value="Times New Roman, Tinos, Georgia, serif">Times New Roman</option>',
      '<option value="Book Antiqua, Palatino Linotype, Palatino, Georgia, serif">Book Antiqua</option>',
      '<option value="Baskerville, Libre Baskerville, Georgia, serif">Baskerville</option>',
      '<option value="Cambria, Georgia, serif">Cambria</option>',
      '<option value="Georgia, serif">Georgia</option>',
      '<option value="Garamond, Noto Serif, serif">Garamond</option>',
      '<option value="Lora, Noto Serif, Georgia, serif">Lora</option>',
      '<option value="Merriweather, Georgia, serif">Merriweather</option>',
      '<option value="Century Schoolbook, Noto Serif, Georgia, serif">Century Schoolbook</option>',
      '<option value="Calibri, Inter, sans-serif">Calibri</option>',
      '<option value="Arial, Helvetica, sans-serif">Arial</option>',
      '<option value="Inter, sans-serif">Inter</option>',
      '<option value="Verdana, sans-serif">Verdana</option>',
      '<option value="Tahoma, Geneva, sans-serif">Tahoma</option>',
      '<option value="Trebuchet MS, Helvetica, sans-serif">Trebuchet MS</option>',
      '<option value="Courier New, JetBrains Mono, monospace">Courier New</option>'
    ].join('');
    paperGroup.append(pageSizeSel, orientSel, docFontSel);

    const pageSetupGroup = group(layout, 'Margins & Columns');
    const margins = document.createElement('select');
    margins.id = 'mswMargins';
    margins.className = 'ribbon-select input-sm';
    margins.setAttribute('aria-label', 'Page margins');
    margins.innerHTML = '<option value="normal">Margins: Normal</option><option value="narrow">Margins: Narrow</option><option value="wide">Margins: Wide</option>';
    const columns = document.createElement('select');
    columns.id = 'mswColumns';
    columns.className = 'ribbon-select input-sm';
    columns.setAttribute('aria-label', 'Columns');
    columns.innerHTML = '<option value="1">1 Column</option><option value="2">2 Columns</option><option value="3">3 Columns</option>';
    pageSetupGroup.append(margins, columns);

    const spacingGroup = group(layout, 'Paragraph Spacing');
    const spaceBefore = document.createElement('select');
    spaceBefore.id = 'mswSpaceBefore';
    spaceBefore.className = 'ribbon-select input-sm';
    spaceBefore.setAttribute('aria-label', 'Space Before');
    spaceBefore.title = 'Paragraph Space Before';
    spaceBefore.innerHTML = '<option value="">Before</option><option value="0">Before: 0pt</option><option value="4">Before: 4pt</option><option value="8">Before: 8pt</option><option value="12">Before: 12pt</option><option value="18">Before: 18pt</option><option value="24">Before: 24pt</option>';
    const spaceAfter = document.createElement('select');
    spaceAfter.id = 'mswSpaceAfter';
    spaceAfter.className = 'ribbon-select input-sm';
    spaceAfter.setAttribute('aria-label', 'Space After');
    spaceAfter.title = 'Paragraph Space After';
    spaceAfter.innerHTML = '<option value="">After</option><option value="0">After: 0pt</option><option value="4">After: 4pt</option><option value="8">After: 8pt</option><option value="12">After: 12pt</option><option value="18">After: 18pt</option><option value="24">After: 24pt</option>';
    spacingGroup.append(spaceBefore, spaceAfter);

    const layoutActions = group(layout, 'Page Design');
    const pageBorderSelect = document.createElement('select');
    pageBorderSelect.id = 'mswPageBorder';
    pageBorderSelect.className = 'ribbon-select input-sm';
    pageBorderSelect.setAttribute('aria-label', 'Page border preset');
    pageBorderSelect.title = 'Page Border Preset';
    pageBorderSelect.innerHTML = '<option value="none">Border: None</option><option value="classic">Border: Classic</option><option value="double">Border: Double</option><option value="accent">Border: Accent Top</option>';
    layoutActions.append(
      pageBorderSelect,
      makeButton('Watermark', 'mswWatermark', 'Open watermark settings'),
      makeButton('Header / Footer', 'mswHeaderFooter', 'Open header and footer settings')
    );

    /* ---- REVIEW ---- */
    const review = panels.Review;
    const reviewGroup = group(review, 'Proofing');
    reviewGroup.append(
      makeButton('Spellcheck: On', 'mswSpellToggle', 'Toggle browser spellcheck'),
      makeButton('Word Count', 'mswWordCount', 'Show detailed word count'),
      makeButton('Document Check', 'mswReviewPreflight', 'Run document preflight checks'),
      makeButton('Compare Docs', 'mswReviewCompare', 'Compare two Word or PDF documents')
    );

    const speechGroup = group(review, 'Speech');
    const readSpeed = document.createElement('select');
    readSpeed.id = 'mswReadSpeed';
    readSpeed.className = 'ribbon-select input-sm';
    readSpeed.setAttribute('aria-label', 'Read aloud speed');
    readSpeed.innerHTML = '<option value="0.8">0.8x</option><option value="1" selected>1.0x</option><option value="1.25">1.25x</option><option value="1.5">1.5x</option>';
    const stopReadBtn = makeButton('Stop', 'mswReadStopBtn', 'Stop reading aloud');
    stopReadBtn.disabled = true;
    speechGroup.append(
      makeButton('Read Aloud', 'mswReadAloudBtn', 'Read active page aloud'),
      stopReadBtn,
      readSpeed
    );

    const trackGroup = group(review, 'Track Changes');
    trackGroup.append(
      makeButton('Track Changes', 'mswTrackToggle', 'Track inserted and deleted text'),
      makeButton('Prev Change', 'mswPrevChange', 'Jump to previous tracked change'),
      makeButton('Next Change', 'mswNextChange', 'Jump to next tracked change'),
      makeButton('Accept All', 'mswAcceptChanges', 'Accept all tracked changes'),
      makeButton('Reject All', 'mswRejectChanges', 'Reject all tracked changes')
    );

    /* ---- VIEW ---- */
    const view = panels.View;
    const viewGroup = group(view, 'Document Views');
    viewGroup.append(
      makeButton('Print Layout', 'mswPrintLayout', 'Fixed-size A4 pages for print and PDF'),
      makeButton('Web Layout', 'mswWebLayout', 'Continuous full-width editing'),
      makeButton('A4 Full Page', 'mswFitPageBtn', 'Zoom to fit the entire A4 sheet in view'),
      makeButton('Fit Width', 'mswFitWidthBtn', 'Zoom to fit page width'),
      makeButton('Show Ruler', 'mswRulerToggle', 'Show or hide the horizontal ruler'),
      makeButton('Outline Pane', 'mswOutlineToggle', 'Toggle Document Outline in left sidebar'),
      makeButton('Focus / Zen', 'mswViewZen', 'Distraction-free writing mode (Esc to exit)')
    );

    /* ---- PDF STUDIO ---- */
    const pdfStudio = panels['PDF Studio'];
    const pdfAnnot = group(pdfStudio, 'Annotate & Mark');
    panels.PDFStudioAnnotateGroup = pdfAnnot;
    ['annotateMenuBtn', 'stampsMenuBtn', 'redactToolBtn', 'whiteoutToolBtn', 'formsMenuBtn'].forEach(id => {
      if ($(id)) pdfAnnot.appendChild($(id));
    });
    pdfAnnot.appendChild(makeButton('Show / Hide Annots', 'mswPdfToggleAnnots', 'Toggle annotation visibility'));

    const pdfDesign = group(pdfStudio, 'Page & Organize');
    const pdfBorderSelect = document.createElement('select');
    pdfBorderSelect.id = 'mswPdfBorder';
    pdfBorderSelect.className = 'ribbon-select input-sm';
    pdfBorderSelect.setAttribute('aria-label', 'Page border');
    pdfBorderSelect.title = 'Page Border Preset';
    pdfBorderSelect.innerHTML = '<option value="none">Border: None</option><option value="classic">Border: Classic</option><option value="double">Border: Double</option><option value="accent">Border: Accent Top</option>';
    pdfDesign.append(
      makeButton('Camera Scan', 'mswPdfCamera', 'Capture document with camera and fit to A4/Letter page'),
      makeButton('Smart QR', 'mswPdfQr', 'Scan or generate a Smart QR code for this document'),
      makeButton('Watermark', 'mswPdfWm', 'Add watermark'),
      makeButton('Header / Footer', 'mswPdfHf', 'Header, footer & page numbers'),
      makeButton('Rotate 90°', 'mswPdfRotate', 'Rotate active page 90°'),
      makeButton('Reverse Pages', 'mswPdfReverse', 'Reverse page order'),
      makeButton('Organize Pages', 'mswPdfOrganize', 'Reorder, rotate & delete pages'),
      makeButton('Bates Number', 'mswPdfBates', 'Stamp sequential Bates numbers across pages'),
      pdfBorderSelect
    );

    const pdfWorkflow = group(pdfStudio, 'Workflow & Security');
    pdfWorkflow.append(
      makeButton('Print', 'mswPdfPrint', 'Print document'),
      makeButton('Split PDFs', 'mswPdfSplit', 'Split every page into a PDF ZIP'),
      makeButton('Combine Files', 'mswPdfCombine', 'Open Combine Documents Hub'),
      makeButton('Compress PDF', 'mswPdfCompress', 'Open Compress PDF & Images Tool'),
      makeButton('Batch Convert', 'mswPdfBatch', 'Batch convert files to PDF or PNG'),
      makeButton('Encrypt PDF', 'mswPdfEncrypt', 'Protect PDF with password'),
      makeButton('Unlock PDF', 'mswPdfUnlock', 'Unlock password-protected PDF')
    );

    const pdfReview = group(pdfStudio, 'Inspect & Views');
    pdfReview.append(
      makeButton('Compare Docs', 'mswPdfCompare', 'Compare two documents'),
      makeButton('Document Check', 'mswPdfPreflight', 'Run document preflight checks'),
      makeButton('Reader Mode', 'mswPdfReader', 'Distraction-free Single / Two-Page Reader'),
      makeButton('Focus / Zen', 'mswPdfZen', 'Distraction-free writing mode (Esc to exit)')
    );

    // Re-run distribution once on DOMContentLoaded so late-mounted buttons (e.g. from DOMContentLoaded listeners) are absorbed cleanly
    document.addEventListener('DOMContentLoaded', () => {
      distributeRibbonChildren(ribbon, panels);
      auditProxyButtons();
      commitMode();
    });

    if (typeof MutationObserver === 'function') {
      const ribbonMo = new MutationObserver(() => {
        const strays = Array.from(ribbon.children).filter(el => !el.classList.contains('msw-ribbon-panel'));
        if (strays.length) distributeRibbonChildren(ribbon, panels);
      });
      ribbonMo.observe(ribbon, { childList: true });
    }

    tabButtons.Home.setAttribute('aria-controls', panels.Home.id = 'mswPanelHome');
    tabButtons.Insert.setAttribute('aria-controls', panels.Insert.id = 'mswPanelInsert');
    tabButtons.Layout.setAttribute('aria-controls', panels.Layout.id = 'mswPanelLayout');
    tabButtons.Review.setAttribute('aria-controls', panels.Review.id = 'mswPanelReview');
    tabButtons.View.setAttribute('aria-controls', panels.View.id = 'mswPanelView');
    tabButtons['PDF Studio'].setAttribute('aria-controls', panels['PDF Studio'].id = 'mswPanelPDFStudio');
    setActiveTab(activeTab);
    wireRibbon();
  }

  function updateGridPicker(rows, columns) {
    if (!tablePicker) return;
    tablePicker.querySelector('.msw-picker-label').textContent = `${rows} × ${columns} Table`;
    tablePicker.querySelectorAll('[data-rows]').forEach(cell => {
      cell.classList.toggle('selected', Number(cell.dataset.rows) <= rows && Number(cell.dataset.columns) <= columns);
    });
  }

  const wiredProxies = [];
  function wireProxyClick(btnId, targetId, fallbackMsg) {
    const btn = $(btnId);
    if (!btn) return;
    wiredProxies.push({ btnId, targetId });
    btn.addEventListener('click', () => {
      const target = $(targetId);
      if (target) target.click();
      else notify(fallbackMsg || 'Tool is unavailable');
    });
  }

  function auditProxyButtons() {
    wiredProxies.forEach(({ btnId, targetId }) => {
      const btn = $(btnId);
      if (btn) btn.hidden = !$(targetId);
    });
    if ($('mswPdfCombine')) $('mswPdfCombine').hidden = typeof window.openStudioTool !== 'function';
    if ($('mswPdfCompress')) $('mswPdfCompress').hidden = typeof window.openStudioTool !== 'function';
  }

  function wireRibbon() {
    $('mswFontSize').addEventListener('change', event => setFontSize(event.target.value));
    $('mswFontSize').addEventListener('keydown', event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        setFontSize(event.target.value);
        event.target.blur();
      }
    });
    ['mswFontSmaller', 'mswFontLarger', 'mswSubscript', 'mswSuperscript', 'mswJustify',
     'mswChecklistBtn', 'mswInsertChecklist', 'mswCalloutBtn', 'mswInsertCallout',
     'mswDropCapBtn', 'mswFormatPainter', 'mswPageBreak', 'mswTableGridButton',
     'mswSymbolsButton', 'mswHorizontalLine', 'mswDateTime'].forEach(id => {
      if ($(id)) $(id).addEventListener('mousedown', event => event.preventDefault());
    });

    $('mswFontSmaller').addEventListener('click', () => stepFontSize(-1));
    $('mswFontLarger').addEventListener('click', () => stepFontSize(1));
    $('mswSubscript').addEventListener('click', () => toggleSemanticTag('sub'));
    $('mswSuperscript').addEventListener('click', () => toggleSemanticTag('sup'));
    $('mswJustify').addEventListener('click', () => {
      if (typeof execCmd === 'function') execCmd('justifyFull');
    });
    $('mswChecklistBtn').addEventListener('click', insertChecklist);
    $('mswInsertChecklist').addEventListener('click', insertChecklist);
    $('mswCalloutBtn').addEventListener('click', insertCalloutBox);
    $('mswInsertCallout').addEventListener('click', insertCalloutBox);
    $('mswDropCapBtn').addEventListener('click', toggleDropCap);

    $('mswChangeCase').addEventListener('change', event => {
      const value = event.target.value;
      if (value) transformCase(value);
      event.target.value = '';
    });
    $('mswFormatPainter').addEventListener('click', copyFormat);
    $('mswPageBreak').addEventListener('click', insertPageBreak);
    $('mswCoverPage').addEventListener('click', insertCoverPage);
    function placePopover(pop, anchor) {
      if (!pop || !anchor) return;
      const rect = anchor.getBoundingClientRect();
      pop.style.top = `${Math.round(rect.bottom + 6)}px`;
      pop.style.left = `${Math.max(8, Math.min(window.innerWidth - 245, Math.round(rect.left)))}px`;
    }
    $('mswTableGridButton').addEventListener('click', () => {
      if (!Array.isArray(pages) || pages.length === 0) return notify('Create or open a document first');
      tablePicker.hidden = !tablePicker.hidden;
      if (!tablePicker.hidden) placePopover(tablePicker, $('mswTableGridButton'));
    });
    $('mswSymbolsButton').addEventListener('click', () => {
      symbolPicker.hidden = !symbolPicker.hidden;
      if (!symbolPicker.hidden) placePopover(symbolPicker, $('mswSymbolsButton'));
    });
    $('mswHorizontalLine').addEventListener('click', () => insertHtmlAtSelection('<hr><p><br></p>'));
    $('mswDateTime').addEventListener('click', () => insertTextAtSelection(new Intl.DateTimeFormat(undefined, { dateStyle: 'long', timeStyle: 'short' }).format(new Date())));

    [
      ['mswTableHeaderRow', 'header-row'],
      ['mswRowAbove', 'row-above'], ['mswRowBelow', 'row-below'],
      ['mswColumnLeft', 'column-left'], ['mswColumnRight', 'column-right'],
      ['mswDeleteRow', 'delete-row'], ['mswDeleteColumn', 'delete-column'],
      ['mswToggleBorders', 'borders'], ['mswMergeCells', 'merge'],
      ['mswSplitCell', 'split'], ['mswEqualColumns', 'equal-columns'],
      ['mswTableSortAsc', 'sort-asc'], ['mswTableSortDesc', 'sort-desc']
    ].forEach(([id, action]) => { if ($(id)) $(id).addEventListener('click', () => mutateTable(action)); });

    $('mswCellColor').addEventListener('input', () => mutateTable('cell-color'));
    $('mswColumnWidth').addEventListener('change', event => applyColumnWidth(event.target.value));
    $('mswColumnWidth').addEventListener('keydown', event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        applyColumnWidth(event.target.value);
        event.target.blur();
      }
    });
    if ($('mswSmallCaps')) {
      $('mswSmallCaps').addEventListener('mousedown', event => event.preventDefault());
      $('mswSmallCaps').addEventListener('click', () => {
        const range = getEditorRange(false);
        const host = activeEditable();
        if (!range || !host) return notify('Open a document page first');
        if (!range.collapsed) {
          const frag = range.extractContents();
          const span = document.createElement('span');
          span.style.fontVariant = 'small-caps';
          span.appendChild(frag);
          range.insertNode(span);
          const nextRange = document.createRange();
          nextRange.selectNodeContents(span);
          const sel = window.getSelection();
          if (sel) { sel.removeAllRanges(); sel.addRange(nextRange); }
          dispatchEditorInput(host);
          notify('Small Caps applied');
          return;
        }
        const anchorEl = range.startContainer.nodeType === Node.ELEMENT_NODE ? range.startContainer : range.startContainer.parentElement;
        const block = anchorEl && anchorEl.closest('p,h1,h2,h3,h4,h5,h6,li,blockquote');
        if (block && host.contains(block)) {
          const next = block.style.fontVariant === 'small-caps' ? '' : 'small-caps';
          block.style.fontVariant = next;
          dispatchEditorInput(host);
          notify(next ? 'Small Caps enabled' : 'Small Caps removed');
        }
      });
    }
    if ($('mswApplyFontDoc')) {
      $('mswApplyFontDoc').addEventListener('click', () => {
        const famSel = $('fontFamilySelect');
        if (famSel && typeof window.setKaakithamDocFont === 'function') {
          window.setKaakithamDocFont(famSel.value, true);
        }
      });
    }
    if ($('mswWordSpacing')) {
      $('mswWordSpacing').addEventListener('change', event => {
        if (typeof window.setKaakithamWordSpacing === 'function') {
          window.setKaakithamWordSpacing(event.target.value);
        }
      });
    }
    if ($('mswLetterSpacing')) {
      $('mswLetterSpacing').addEventListener('change', event => {
        if (typeof window.setKaakithamLetterSpacing === 'function') {
          window.setKaakithamLetterSpacing(event.target.value);
        }
      });
    }
    const applyPaperFormatFromRibbon = () => {
      const sz = $('mswPageSize') ? $('mswPageSize').value : 'A4';
      const or = $('mswOrientation') ? $('mswOrientation').value : 'portrait';
      if (typeof window.setKaakithamPageFormat === 'function') {
        window.setKaakithamPageFormat(sz, or, true);
      }
      lastRulerKey = '';
      updateRuler();
    };
    if ($('mswPageSize')) $('mswPageSize').addEventListener('change', applyPaperFormatFromRibbon);
    if ($('mswOrientation')) $('mswOrientation').addEventListener('change', applyPaperFormatFromRibbon);
    if ($('mswDocFont')) {
      try {
        const savedDocFont = localStorage.getItem('kaakitham_word_doc_font_v1') || 'auto';
        if ($('mswDocFont').querySelector(`option[value="${savedDocFont}"]`)) {
          $('mswDocFont').value = savedDocFont;
        }
      } catch (_) {}
      $('mswDocFont').addEventListener('change', event => {
        if (typeof window.setKaakithamDocFont === 'function') {
          window.setKaakithamDocFont(event.target.value, true);
        }
      });
    }
    if ($('mswFitPageBtn')) {
      $('mswFitPageBtn').addEventListener('click', () => {
        setLayout('print');
        if (typeof window.fitZoomToPage === 'function') window.fitZoomToPage();
      });
    }
    if ($('mswFitWidthBtn')) {
      $('mswFitWidthBtn').addEventListener('click', () => {
        setLayout('print');
        if (typeof window.fitZoomToStage === 'function') window.fitZoomToStage();
      });
    }

    $('mswColumns').addEventListener('change', event => setColumns(event.target.value));

    if ($('wordProPageSetup')) {
      $('wordProPageSetup').addEventListener('click', () => setTimeout(() => { lastRulerKey = ''; updateRuler(); }, 0));
    }

    $('mswMargins').addEventListener('change', event => {
      const val = event.target.value;
      const marginsSelect = $('batchMarginsSelect');
      if (marginsSelect && val) {
        marginsSelect.value = val;
        marginsSelect.dispatchEvent(new Event('change', { bubbles: true }));
      } else if (val) {
        document.body.dataset.pageMargins = val;
      }
      lastRulerKey = '';
      updateRuler();
    });

    $('mswSpaceBefore').addEventListener('change', event => {
      setParagraphSpacing('before', event.target.value);
    });
    $('mswSpaceAfter').addEventListener('change', event => {
      setParagraphSpacing('after', event.target.value);
    });

    wireProxyClick('mswWatermark', 'pdfProWmBtn', 'Watermark tool is unavailable');
    wireProxyClick('mswHeaderFooter', 'pdfProHfBtn', 'Header and footer tool is unavailable');
    wireProxyClick('mswPdfWm', 'pdfProWmBtn', 'Watermark tool is unavailable');
    wireProxyClick('mswPdfHf', 'pdfProHfBtn', 'Header and footer tool is unavailable');
    wireProxyClick('mswPdfRotate', 'pdfProRotateBtn', 'Rotate tool is unavailable');
    wireProxyClick('mswPdfReverse', 'aoReverse', 'Reverse pages is unavailable');
    wireProxyClick('mswPdfOrganize', 'pdfToolsOrganizer', 'Page organizer is unavailable');
    wireProxyClick('mswPdfPrint', 'aoPrint', 'Print is unavailable');
    wireProxyClick('mswPdfSplit', 'aoSplit', 'Split PDFs is unavailable');
    wireProxyClick('mswPdfEncrypt', 'aoEncrypt', 'PDF encryption is unavailable');
    wireProxyClick('mswPdfUnlock', 'pdfToolsUnlock', 'Unlock PDF is unavailable');
    wireProxyClick('mswPdfCompare', 'pdfToolsCompare', 'Compare tool is unavailable');
    wireProxyClick('mswReviewCompare', 'pdfToolsCompare', 'Compare tool is unavailable');
    wireProxyClick('mswPdfBates', 'pdfToolsBates', 'Bates numbering is unavailable');
    const openCameraAction = () => {
      if (typeof window.openKaakithamCameraScan === 'function') window.openKaakithamCameraScan();
      else notify('Camera scanner is unavailable');
    };
    if ($('mswInsertCamera')) $('mswInsertCamera').addEventListener('click', openCameraAction);
    if ($('mswPdfCamera')) $('mswPdfCamera').addEventListener('click', openCameraAction);
    const openQrAction = () => {
      if (typeof window.openKaakithamQrModal === 'function') window.openKaakithamQrModal('scan');
      else notify('QR scanner is unavailable');
    };
    if ($('mswInsertQr')) $('mswInsertQr').addEventListener('click', openQrAction);
    if ($('mswPdfQr')) $('mswPdfQr').addEventListener('click', openQrAction);
    wireProxyClick('mswPdfBatch', 'batchOpenModalBtn', 'Batch converter is unavailable');
    wireProxyClick('mswPdfReader', 'annotReaderModeBtn', 'Reader mode is unavailable');
    wireProxyClick('mswPdfToggleAnnots', 'toggleAnnotationsBtn', 'Annotations toggle is unavailable');

    $('mswPdfCombine').addEventListener('click', () => {
      if (typeof window.openStudioTool === 'function') window.openStudioTool('combine');
      else notify('Combine Files is unavailable');
    });
    $('mswPdfCompress').addEventListener('click', () => {
      if (typeof window.openStudioTool === 'function') window.openStudioTool('compress');
      else notify('Compress PDF is unavailable');
    });
    $('mswPageBorder').addEventListener('change', event => setPageBorderPreset(event.target.value));
    $('mswPdfBorder').addEventListener('change', event => setPageBorderPreset(event.target.value));
    $('mswReviewPreflight').addEventListener('click', openPreflightModal);
    $('mswPdfPreflight').addEventListener('click', openPreflightModal);
    $('mswViewZen').addEventListener('click', toggleZenMode);
    $('mswPdfZen').addEventListener('click', toggleZenMode);
    auditProxyButtons();

    $('mswSpellToggle').addEventListener('click', toggleSpellcheck);
    $('mswWordCount').addEventListener('click', openWordCount);
    $('mswReadAloudBtn').addEventListener('click', toggleReadAloud);
    $('mswReadStopBtn').addEventListener('click', stopReadAloud);
    $('mswTrackToggle').addEventListener('click', toggleTrackChanges);
    $('mswPrevChange').addEventListener('click', () => navigateTrackedChange(-1));
    $('mswNextChange').addEventListener('click', () => navigateTrackedChange(1));
    $('mswAcceptChanges').addEventListener('click', () => applyAllTrackChanges('accept'));
    $('mswRejectChanges').addEventListener('click', () => applyAllTrackChanges('reject'));
    $('mswPrintLayout').addEventListener('click', () => setLayout('print'));
    $('mswWebLayout').addEventListener('click', () => setLayout('web'));
    $('mswRulerToggle').addEventListener('click', () => setRulerVisible(!settings.showRuler));
    $('mswOutlineToggle').addEventListener('click', () => {
      setNavView(navView === 'outline' ? 'pages' : 'outline');
      if (window.innerWidth <= 1100 && $('leftSidebar') && !$('leftSidebar').classList.contains('drawer-open') && typeof toggleDrawer === 'function') {
        toggleDrawer('left');
      }
    });

    $('mswPageStatus').addEventListener('click', () => {
      const page = document.querySelectorAll('#pagesWrapper .doc-page')[activePageIndex];
      if (page) page.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    if ($('mswPaperStatus')) {
      $('mswPaperStatus').addEventListener('click', () => {
        if ($('wordProPageSetup')) $('wordProPageSetup').click();
      });
    }
    $('mswWordsStatus').addEventListener('click', openWordCount);
    $('mswZoomSlider').addEventListener('input', event => {
      if (typeof setZoom === 'function') setZoom(Number(event.target.value) / 100);
      $('mswZoomValue').textContent = `${event.target.value}%`;
    });
    $('mswZoomValue').addEventListener('click', () => {
      if (typeof setZoom === 'function') setZoom(1);
    });

    // Checklist checkbox click & Enter key support
    document.addEventListener('change', event => {
      const cb = event.target && event.target.classList && event.target.classList.contains('kt-check-box') ? event.target : null;
      if (!cb || !cb.closest('#pagesWrapper .page-editable')) return;
      if (cb.checked) cb.setAttribute('checked', '');
      else cb.removeAttribute('checked');
      const li = cb.closest('.kt-checklist-item');
      if (li) li.classList.toggle('checked', cb.checked);
      dispatchEditorInput(cb.closest('.page-editable'));
    });

    document.addEventListener('click', event => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      const changeNode = target.closest('#pagesWrapper .page-editable ins.kt-ins, #pagesWrapper .page-editable del.kt-del');
      if (changeNode) {
        openChangePopoverFor(changeNode);
        return;
      }
      if (changePopover && !changePopover.hidden && !changePopover.contains(target)) {
        hideChangePopover();
      }
    });

    document.addEventListener('pointerdown', event => {
      if (!extendTableCellSelection(event)) beginTableColumnResize(event);
    });
    document.addEventListener('pointermove', updateTableColumnResize);
    document.addEventListener('pointerup', endTableColumnResize);
    document.addEventListener('pointercancel', endTableColumnResize);
    document.addEventListener('mousedown', event => {
      if (tablePicker && !event.target.closest('#mswTableGridPicker') && !event.target.closest('#mswTableGridButton')) tablePicker.hidden = true;
      if (symbolPicker && !event.target.closest('#mswSymbolPicker') && !event.target.closest('#mswSymbolsButton')) symbolPicker.hidden = true;
    });
    document.addEventListener('keydown', event => {
      handleTableTab(event);
      if (event.defaultPrevented) return;
      if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
        const sel = window.getSelection();
        const node = sel && sel.rangeCount ? sel.anchorNode : null;
        const el = node ? (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement) : null;
        const item = el && el.closest('#pagesWrapper .page-editable li.kt-checklist-item');
        if (item) {
          event.preventDefault();
          const newItem = document.createElement('li');
          newItem.className = 'kt-checklist-item';
          newItem.innerHTML = '<input type="checkbox" class="kt-check-box" /> <span></span>';
          item.parentNode.insertBefore(newItem, item.nextSibling);
          const span = newItem.querySelector('span');
          const r = document.createRange();
          r.selectNodeContents(span);
          r.collapse(true);
          sel.removeAllRanges();
          sel.addRange(r);
          savedRange = r.cloneRange();
          dispatchEditorInput(item.closest('.page-editable'));
          return;
        }
      }
      if (event.key === 'Escape') {
        if (tablePicker) tablePicker.hidden = true;
        if (symbolPicker) symbolPicker.hidden = true;
        hideChangePopover();
        if (preflightModal && preflightModal.classList.contains('open')) preflightModal.classList.remove('open');
        if (wordCountModal && wordCountModal.classList.contains('open')) wordCountModal.classList.remove('open');
        else if (zenModeActive && !document.querySelector('.modal-backdrop.open')) setZenMode(false);
      }
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        if (event.target && event.target.closest && event.target.closest('#pagesWrapper .page-editable')) {
          event.preventDefault();
          insertPageBreak();
        }
      }
    });
    document.addEventListener('selectionchange', saveRange);
    document.addEventListener('mouseup', event => {
      if (event.target.closest && event.target.closest('#pagesWrapper .page-editable')) applyCopiedFormat();
    });
    document.addEventListener('keyup', event => {
      if (event.target.closest && event.target.closest('#pagesWrapper .page-editable')) applyCopiedFormat();
    });
    document.addEventListener('beforeinput', handleBeforeInput);
    document.addEventListener('input', event => {
      if (event.target && event.target.closest && event.target.closest('#pagesWrapper .page-editable')) {
        updateStatusBar();
        scheduleOutlineRefresh();
      }
    });
  }

  function createAuxiliaryUI() {
    const stage = $('pagesWrapper');
    if (stage) {
      ruler = document.createElement('div');
      ruler.id = 'mswRuler';
      ruler.className = 'msw-ruler';
      ruler.hidden = true;
    }

    changePopover = document.createElement('div');
    changePopover.id = 'mswChangePopover';
    changePopover.className = 'msw-change-popover';
    changePopover.hidden = true;
    changePopover.innerHTML =
      '<span id="mswChangePopoverLabel" style="font-size:0.7rem;font-weight:700;color:var(--text-muted);margin-right:4px;">Change</span>' +
      '<button type="button" class="btn btn-sm btn-primary" id="mswSingleAccept">Accept</button>' +
      '<button type="button" class="btn btn-sm" id="mswSingleReject" style="color:var(--danger);">Reject</button>' +
      '<button type="button" class="tool-btn" id="mswSinglePrev" title="Previous">‹</button>' +
      '<button type="button" class="tool-btn" id="mswSingleNext" title="Next">›</button>';
    document.body.appendChild(changePopover);
    $('mswSingleAccept').addEventListener('click', () => decideSingleChange(activeChangeNode, 'accept'));
    $('mswSingleReject').addEventListener('click', () => decideSingleChange(activeChangeNode, 'reject'));
    $('mswSinglePrev').addEventListener('click', () => navigateTrackedChange(-1));
    $('mswSingleNext').addEventListener('click', () => navigateTrackedChange(1));

    const status = document.createElement('div');
    status.id = 'mswStatusBar';
    status.className = 'msw-statusbar';
    status.setAttribute('role', 'status');
    status.innerHTML = [
      '<button type="button" class="msw-status-item" id="mswPageStatus">Page 0 of 0</button>',
      '<button type="button" class="msw-status-item msw-word-only" id="mswPaperStatus" title="Paper format & orientation (click for Page Setup)">A4 · Portrait</button>',
      '<button type="button" class="msw-status-item" id="mswWordsStatus">Words: 0</button>',
      '<button type="button" class="msw-status-item msw-goal-pill" id="mswGoalPill" title="Click to set or update word count goal">Goal: Set</button>',
      '<span class="msw-status-item" id="mswSpellStatus">Spellcheck On</span>',
      '<span class="msw-status-item" id="mswTrackStatus">Track Changes Off</span>',
      '<span class="msw-status-spacer"></span>',
      '<button type="button" class="msw-status-icon" id="mswStatusPrint" title="Print Layout" aria-label="Print Layout">▤</button>',
      '<button type="button" class="msw-status-icon" id="mswStatusWeb" title="Web Layout" aria-label="Web Layout">▣</button>',
      '<input type="range" id="mswZoomSlider" min="50" max="160" step="1" value="100" aria-label="Zoom">',
      '<button type="button" class="msw-status-zoom" id="mswZoomValue" title="Reset zoom to 100%">100%</button>'
    ].join('');
    document.body.appendChild(status);
    $('mswStatusPrint').addEventListener('click', () => setLayout('print'));
    $('mswStatusWeb').addEventListener('click', () => setLayout('web'));

    wordCountModal = document.createElement('div');
    wordCountModal.className = 'msw-modal';
    wordCountModal.id = 'mswWordCountModal';
    wordCountModal.setAttribute('role', 'dialog');
    wordCountModal.setAttribute('aria-modal', 'true');
    wordCountModal.setAttribute('aria-label', 'Word Count');
    wordCountModal.innerHTML = [
      '<div class="msw-modal-card"><div class="msw-modal-head"><strong>Word Count &amp; Writing Goal</strong><button type="button" class="tool-btn" id="mswWordCountClose" aria-label="Close">✕</button></div>',
      '<dl class="msw-count-grid">',
      '<dt>Pages</dt><dd id="mswCountPages">0</dd><dt>Words</dt><dd id="mswCountWords">0</dd>',
      '<dt>Characters with spaces</dt><dd id="mswCountWithSpaces">0</dd><dt>Characters without spaces</dt><dd id="mswCountWithoutSpaces">0</dd>',
      '<dt>Paragraphs</dt><dd id="mswCountParagraphs">0</dd><dt>Lines</dt><dd id="mswCountLines">0</dd>',
      '</dl>',
      '<div class="msw-goal-box">',
      '<label for="mswWordGoalInput" style="font-size:0.78rem;font-weight:700;color:var(--text-secondary);">Word Goal Target</label>',
      '<div style="display:flex;gap:6px;align-items:center;">',
      '<input type="number" min="0" step="50" class="input-sm" id="mswWordGoalInput" placeholder="e.g. 500" style="flex:1;" />',
      '<button type="button" class="btn btn-sm btn-primary" id="mswWordGoalSave">Set Goal</button>',
      '<button type="button" class="btn btn-sm" id="mswWordGoalClear">Clear</button>',
      '</div>',
      '<div id="mswWordGoalProgress" style="font-size:0.74rem;color:var(--text-muted);">No active word goal</div>',
      '</div>',
      '<div class="msw-modal-actions"><button type="button" class="btn btn-primary" id="mswWordCountDone">Close</button></div></div>'
    ].join('');
    document.body.appendChild(wordCountModal);
    const closeCount = () => wordCountModal.classList.remove('open');
    $('mswWordCountClose').addEventListener('click', closeCount);
    $('mswWordCountDone').addEventListener('click', closeCount);
    wordCountModal.addEventListener('click', event => { if (event.target === wordCountModal) closeCount(); });
    $('mswWordGoalSave').addEventListener('click', () => {
      const val = parseInt($('mswWordGoalInput').value || '0', 10);
      saveWordGoal(Number.isFinite(val) && val > 0 ? val : 0);
      notify(wordGoal > 0 ? `Word goal set to ${wordGoal.toLocaleString()} words` : 'Word goal cleared');
    });
    $('mswWordGoalClear').addEventListener('click', () => {
      $('mswWordGoalInput').value = '';
      saveWordGoal(0);
      notify('Word goal cleared');
    });
    $('mswGoalPill').addEventListener('click', () => {
      openWordCount();
      if ($('mswWordGoalInput')) setTimeout(() => { $('mswWordGoalInput').focus(); $('mswWordGoalInput').select(); }, 20);
    });

    preflightModal = document.createElement('div');
    preflightModal.className = 'msw-modal';
    preflightModal.id = 'mswPreflightModal';
    preflightModal.setAttribute('role', 'dialog');
    preflightModal.setAttribute('aria-modal', 'true');
    preflightModal.setAttribute('aria-label', 'Document Preflight Check');
    preflightModal.innerHTML = [
      '<div class="msw-modal-card" style="width:min(520px,96vw);">',
      '<div class="msw-modal-head"><strong>Document Preflight Check</strong><button type="button" class="tool-btn" id="mswPreflightClose" aria-label="Close">✕</button></div>',
      '<div id="mswPreflightSummary" class="msw-preflight-summary"></div>',
      '<div id="mswPreflightList" class="msw-preflight-list"></div>',
      '<div class="msw-modal-actions" style="gap:8px;">',
      '<button type="button" class="btn" id="mswPreflightRerun">Re-run Check</button>',
      '<button type="button" class="btn btn-primary" id="mswPreflightDone">Close</button>',
      '</div></div>'
    ].join('');
    document.body.appendChild(preflightModal);
    const closePreflight = () => preflightModal.classList.remove('open');
    $('mswPreflightClose').addEventListener('click', closePreflight);
    $('mswPreflightDone').addEventListener('click', closePreflight);
    $('mswPreflightRerun').addEventListener('click', renderPreflightModal);
    preflightModal.addEventListener('click', event => { if (event.target === preflightModal) closePreflight(); });

    zenPill = document.createElement('div');
    zenPill.id = 'mswZenBar';
    zenPill.className = 'msw-zen-pill';
    zenPill.hidden = true;
    zenPill.innerHTML =
      '<span class="mono" id="mswZenWordStat">0 words</span>' +
      '<button type="button" class="btn btn-sm btn-primary" id="mswZenExitBtn">Exit Zen · Esc</button>';
    document.body.appendChild(zenPill);
    $('mswZenExitBtn').addEventListener('click', () => setZenMode(false));

    buildSidebarOutlineToggle();
  }

  function appendStyle() {
    const style = document.createElement('style');
    style.textContent = [
      '.msw-tabs{display:none;align-items:center;gap:4px;min-height:34px;padding:0 16px;background:var(--bg-surface);border-bottom:1px solid var(--border);flex-shrink:0;overflow-x:auto;scrollbar-width:thin;z-index:35;}',
      '.msw-tabs.open{display:flex;}',
      '.msw-tab{height:34px;min-width:58px;padding:0 12px;border:0;border-bottom:2px solid transparent;background:transparent;color:var(--text-secondary);font:600 .76rem Inter,system-ui,sans-serif;cursor:pointer;white-space:nowrap;flex-shrink:0;}',
      '.msw-tab:hover{background:var(--bg-hover);color:var(--text-main);}.msw-tab.active{color:var(--brand);border-bottom-color:var(--brand);}',
      '.msw-tab.msw-tab-context{color:var(--brand);background:var(--brand-soft);}',
      '.edit-ribbon.open{height:auto!important;min-height:50px;max-height:none;overflow:visible;align-items:flex-start;flex-wrap:wrap;padding:4px 12px;}',
      '.edit-ribbon .msw-ribbon-panel{display:none;align-items:center;align-content:flex-start;gap:6px;width:100%;min-width:0;height:auto;flex:1 1 100%;flex-wrap:wrap;padding:2px 0;}',
      '.edit-ribbon .msw-ribbon-panel.active{display:flex;}',
      '.msw-control-group{display:flex;align-items:center;gap:4px;position:relative;min-height:44px;height:auto;padding:0 6px 12px;border-right:1px solid var(--border);flex-shrink:0;}',
      '.msw-group-label{position:absolute;bottom:1px;left:4px;right:4px;margin:0;color:var(--text-muted);font-size:.58rem;font-weight:700;text-align:center;white-space:nowrap;display:block;}',
      '.msw-font-size{width:62px;padding:0 5px;}.msw-quick-styles{display:flex;align-items:center;gap:3px;overflow-x:auto;max-width:min(48vw,620px);}',
      '.msw-quick-styles .tool-btn{height:27px;padding:0 7px;font-size:.68rem;}.msw-action.active{background:var(--brand-soft);color:var(--brand);border-color:var(--border-strong);}',
      '.msw-popover-anchor{position:relative;}.msw-popover{position:fixed;z-index:120;background:var(--bg-surface);border:1px solid var(--border-strong);border-radius:var(--radius-md);padding:10px;box-shadow:var(--shadow-md);}',
      '.msw-popover[hidden],.msw-table-tools[hidden],.msw-ruler[hidden],.msw-change-popover[hidden]{display:none!important;}',
      '.msw-picker-label{font-size:.72rem;font-weight:700;margin-bottom:8px;white-space:nowrap;color:var(--text-main);}',
      '.msw-grid-picker{display:grid;grid-template-columns:repeat(6,20px);gap:3px;}.msw-grid-picker button{width:20px;height:20px;border:1px solid var(--border-strong);border-radius:2px;background:var(--bg-subtle);cursor:pointer;padding:0;}.msw-grid-picker button.selected{background:var(--brand-soft);border-color:var(--brand);}',
      '.msw-symbol-picker{display:grid;grid-template-columns:repeat(6,32px);gap:4px;max-width:230px;}.msw-symbol{height:30px;border:1px solid var(--border);border-radius:4px;background:var(--bg-subtle);color:var(--text-main);cursor:pointer;font:1rem system-ui;}.msw-symbol:hover{border-color:var(--brand);background:var(--brand-soft);}',
      '.msw-table-tools{display:flex;align-items:center;gap:3px;flex-wrap:wrap;flex-shrink:1;min-width:0;border-left:2px solid var(--brand);padding:3px 6px;border-radius:6px;background:var(--brand-soft);}.msw-table-tools .tool-btn{height:26px;padding:0 6px;font-size:.66rem;}.msw-table-tools .tool-btn:disabled{opacity:.45;cursor:not-allowed;}',
      '.msw-column-width-control{display:flex;align-items:center;gap:3px;font-size:.65rem;color:var(--text-muted);white-space:nowrap;}.msw-column-width-control input{width:48px;height:24px;padding:0 4px;border:1px solid var(--border);border-radius:4px;background:var(--bg-surface);color:var(--text-main);font:inherit;}.msw-column-width-control input:disabled{opacity:.55;}',
      '.page-editable table td,.page-editable table th{position:relative;}.page-editable table .msw-column-resize-target::after{content:"";position:absolute;top:2px;right:-2px;bottom:2px;width:3px;background:var(--brand);opacity:.75;pointer-events:none;z-index:3;}',
      'body.msw-column-resize-hover,body.msw-column-resize-hover *{cursor:col-resize!important;}body.msw-column-resizing,body.msw-column-resizing *{cursor:col-resize!important;user-select:none!important;}',
      '.msw-cell-color{display:flex;align-items:center;gap:3px;font-size:.65rem;color:var(--text-muted);}.msw-cell-color input{width:25px;height:22px;border:0;background:transparent;padding:0;cursor:pointer;}',
      '.msw-statusbar{display:none;position:fixed;left:0;right:0;bottom:0;height:28px;align-items:center;gap:6px;padding:0 12px;background:var(--bg-surface);border-top:1px solid var(--border);color:var(--text-secondary);font-size:.67rem;z-index:80;box-shadow:0 -1px 5px rgba(15,23,42,.06);}',
      '.msw-statusbar.visible{display:flex;}body.msw-editor-visible{padding-bottom:28px;}',
      '.msw-status-item,.msw-status-icon,.msw-status-zoom{height:23px;border:0;border-radius:4px;background:transparent;color:inherit;font:inherit;white-space:nowrap;display:inline-flex;align-items:center;padding:0 6px;}',
      'button.msw-status-item,.msw-status-icon,.msw-status-zoom{cursor:pointer;}button.msw-status-item:hover,.msw-status-icon:hover,.msw-status-zoom:hover{background:var(--bg-hover);}',
      '.msw-status-track-on{color:#2563eb;font-weight:700;}.msw-status-spacer{flex:1;}.msw-status-icon{font-size:1rem;}.msw-statusbar input[type=range]{width:118px;accent-color:var(--brand);}',
      '.msw-ruler{height:28px;position:sticky;top:0;z-index:25;background:var(--bg-surface);border:1px solid var(--border);border-radius:4px;overflow:hidden;flex-shrink:0;margin:0 auto 2px;box-shadow:var(--shadow-sm);}',
      '.msw-ruler svg{display:block;height:28px;}.msw-ruler-unit{position:absolute;right:3px;top:3px;border:1px solid var(--border);border-radius:3px;background:var(--bg-surface);color:var(--text-muted);font:600 .58rem Inter,system-ui;padding:1px 3px;cursor:pointer;}',
      '.page-editable ins.kt-ins{color:#2563eb;text-decoration:underline;text-decoration-color:#2563eb;text-decoration-thickness:1.5px;cursor:pointer;}',
      '.page-editable del.kt-del{color:#dc2626;text-decoration:line-through;text-decoration-color:#dc2626;text-decoration-thickness:1.5px;cursor:pointer;}',
      '.page-editable .msw-change-active{outline:2px solid var(--brand);border-radius:3px;background:rgba(79,70,229,0.10);}',
      '.msw-change-popover{position:fixed;z-index:130;display:flex;align-items:center;gap:5px;padding:6px 8px;background:var(--bg-surface);border:1px solid var(--border-strong);border-radius:var(--radius-md);box-shadow:var(--shadow-md);}',
      '.page-editable .msw-speaking-block{background:rgba(250,204,21,0.22);border-radius:4px;outline:1.5px solid rgba(234,179,8,0.65);}',
      '.page-editable ul.kt-checklist{list-style:none;margin:8px 0 12px 4px;padding:0;}',
      '.page-editable li.kt-checklist-item{display:flex;align-items:flex-start;gap:8px;margin:4px 0;}',
      '.page-editable li.kt-checklist-item input.kt-check-box{margin-top:5px;width:15px;height:15px;accent-color:var(--brand);cursor:pointer;flex-shrink:0;}',
      '.page-editable li.kt-checklist-item.checked > span{text-decoration:line-through;opacity:0.6;}',
      '.page-editable .kt-callout{border-left:4px solid var(--brand);background:rgba(79,70,229,0.08);padding:10px 14px;border-radius:0 8px 8px 0;margin:10px 0;}',
      '.page-editable .kt-callout p:last-child{margin-bottom:0;}',
      '.page-editable .kt-dropcap::first-letter{float:left;font-size:3.1em;line-height:0.85;font-weight:800;padding-right:8px;padding-top:4px;color:var(--brand);font-family:"Plus Jakarta Sans",Georgia,serif;}',
      '.msw-nav-mode-bar{display:grid;grid-template-columns:1fr 1fr;gap:4px;background:var(--bg-subtle);padding:3px;border-radius:var(--radius-sm);border:1px solid var(--border);margin-bottom:6px;}',
      '.msw-nav-pill{border:0;background:transparent;color:var(--text-secondary);font:600 .72rem Inter,system-ui,sans-serif;padding:4px 6px;border-radius:5px;cursor:pointer;}',
      '.msw-nav-pill.active{background:var(--bg-surface);color:var(--brand);box-shadow:var(--shadow-sm);}',
      '.msw-outline-list{display:flex;flex-direction:column;gap:3px;overflow-y:auto;}',
      '.msw-outline-item{display:flex;align-items:center;justify-content:space-between;gap:6px;width:100%;border:1px solid transparent;background:transparent;color:var(--text-main);font:500 .74rem Inter,system-ui,sans-serif;padding:5px 7px;border-radius:6px;cursor:pointer;text-align:left;}',
      '.msw-outline-item:hover{background:var(--bg-hover);}.msw-outline-item.active{background:var(--brand-soft);color:var(--brand);border-color:rgba(79,70,229,0.22);}',
      '.msw-outline-l1{font-weight:700;}.msw-outline-l2{padding-left:16px;}.msw-outline-l3{padding-left:26px;font-size:.7rem;color:var(--text-secondary);}',
      '.msw-outline-text{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      '.msw-outline-pg{font-family:"JetBrains Mono",monospace;font-size:.65rem;color:var(--text-muted);flex-shrink:0;}',
      '.page-editable h1.msw-title{font-size:32pt!important;line-height:1.15;text-align:center;margin:20vh 0 18px;font-family:"Plus Jakarta Sans",sans-serif;}',
      '.page-editable .msw-subtitle{font-size:18pt!important;color:#64748b;text-align:center;margin:0 0 24px;}',
      '.page-editable .msw-cover-page{min-height:880px;display:flex;flex-direction:column;justify-content:center;text-align:center;}',
      '.page-editable .msw-cover-kicker{font-size:11pt;letter-spacing:.18em;text-transform:uppercase;color:#4f46e5;font-weight:700;}',
      '.page-editable .msw-cover-page h1{font-size:34pt!important;line-height:1.15;margin:28px 0 12px;}',
      '.page-editable .msw-cover-subtitle{font-size:18pt;color:#64748b;}.page-editable .msw-cover-date{margin-top:42px;font-size:11pt;color:#64748b;}',
      '.page-editable[style*="column-count: 2"],.page-editable[style*="column-count: 3"]{column-rule:1px solid #e2e8f0;}',
      '.msw-modal{position:fixed;inset:0;z-index:2100;display:none;place-items:center;padding:16px;background:rgba(15,23,42,.42);}.msw-modal.open{display:grid;}',
      '.msw-modal-card{width:min(430px,96vw);padding:18px;background:var(--bg-surface);color:var(--text-main);border:1px solid var(--border);border-radius:var(--radius-lg);box-shadow:var(--shadow-md);}',
      '.msw-modal-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;}.msw-count-grid{display:grid;grid-template-columns:1fr auto;gap:10px 18px;font-size:.82rem;}.msw-count-grid dt{color:var(--text-secondary);}.msw-count-grid dd{font-weight:700;font-variant-numeric:tabular-nums;text-align:right;}',
      '.msw-modal-actions{display:flex;justify-content:flex-end;margin-top:18px;}',
      '.msw-goal-pill{font-weight:600;border-radius:999px;padding:0 8px!important;background:var(--bg-subtle);border:1px solid var(--border);}',
      '.msw-goal-pill.goal-met{background:var(--success-soft);color:var(--success);border-color:rgba(5,150,105,0.3);}',
      '.msw-goal-box{margin-top:14px;padding-top:12px;border-top:1px solid var(--border);display:flex;flex-direction:column;gap:7px;}',
      '.msw-preflight-summary{padding:9px 12px;border-radius:var(--radius-md);font-size:.8rem;font-weight:600;margin-bottom:10px;}',
      '.msw-preflight-summary.ok{background:var(--success-soft);color:var(--success);}.msw-preflight-summary.warn{background:rgba(245,158,11,0.14);color:#b45309;}',
      '[data-theme="dark"] .msw-preflight-summary.warn{color:#fbbf24;}',
      '.msw-preflight-list{display:flex;flex-direction:column;gap:7px;max-height:48vh;overflow-y:auto;}',
      '.msw-preflight-row{display:flex;align-items:center;gap:10px;padding:8px 10px;border:1px solid var(--border);border-radius:var(--radius-md);background:var(--bg-subtle);}',
      '.msw-preflight-icon{width:22px;height:22px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:.74rem;flex-shrink:0;}',
      '.msw-preflight-row.is-ok .msw-preflight-icon{background:var(--success-soft);color:var(--success);}',
      '.msw-preflight-row.is-warn .msw-preflight-icon{background:rgba(245,158,11,0.18);color:#d97706;}',
      '.msw-preflight-info{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;font-size:.76rem;}',
      '.msw-preflight-info span{color:var(--text-muted);font-size:.71rem;}',
      '.msw-page-border-overlay{position:absolute;inset:20px;pointer-events:none;user-select:none;z-index:18;border-radius:2px;}',
      '.msw-page-border-overlay.msw-border-classic{border:1.5px solid #334155;}',
      '.msw-page-border-overlay.msw-border-double{border:4px double #334155;}',
      '.msw-page-border-overlay.msw-border-accent{inset:0;border-top:6px solid var(--brand);border-bottom:2px solid var(--brand);}',
      '.msw-zen-pill{position:fixed;bottom:16px;right:18px;z-index:220;display:flex;align-items:center;gap:10px;padding:6px 10px 6px 14px;background:var(--bg-surface);border:1px solid var(--border-strong);border-radius:999px;box-shadow:var(--shadow-md);font-size:.76rem;color:var(--text-main);}',
      '.msw-zen-pill[hidden]{display:none!important;}',
      'body.msw-zen-mode .top-taskbar,body.msw-zen-mode #mswTabs,body.msw-zen-mode #editRibbon,body.msw-zen-mode #leftSidebar,body.msw-zen-mode #rightSidebar,body.msw-zen-mode #mswStatusBar,body.msw-zen-mode .page-chip-bar{display:none!important;}',
      'body.msw-zen-mode{padding-bottom:0!important;}',
      'body:not(.msw-slide-mode) .ppt-pro-controls,body:not(.msw-slide-mode) .slide-theme-bar{display:none!important;}',
      'body.msw-slide-mode .msw-word-only{display:none!important;}',
      'body.msw-web-layout #pagesViewport{width:100%!important;height:auto!important;overflow:visible!important;margin:0!important;}',
      'body.msw-web-layout #pagesWrapper{width:100%!important;transform:none!important;align-items:stretch;gap:12px;padding:0 0 28px;}',
      'body.msw-web-layout .page-frame{width:100%;align-items:center;gap:0;}body.msw-web-layout .page-chip-bar{width:min(100%,1080px);}',
      'body.msw-web-layout .doc-page{width:min(calc(100% - 24px),1080px)!important;height:auto!important;min-height:0!important;padding:40px 56px!important;border-radius:3px;box-shadow:0 1px 4px rgba(15,23,42,.12)!important;overflow:visible;}',
      'body.msw-web-layout .page-editable{min-height:0;}body.msw-web-layout .msw-ruler{display:none!important;}',
      'body.msw-slide-mode #mswTabs{display:none!important;}body.msw-slide-mode #editRibbon.open{height:auto!important;min-height:50px;flex-wrap:wrap;overflow-x:auto;overflow-y:visible;padding-top:5px;padding-bottom:5px;}',
      'body.msw-slide-mode #editRibbon .msw-ribbon-panel[data-msw-panel="Home"],body.msw-slide-mode #editRibbon .msw-ribbon-panel[data-msw-panel="Insert"]{display:flex;flex-wrap:wrap;min-width:0;width:100%;height:auto;}',
      'body.msw-slide-mode #editRibbon .msw-ribbon-panel[data-msw-panel="Layout"],body.msw-slide-mode #editRibbon .msw-ribbon-panel[data-msw-panel="Review"],body.msw-slide-mode #editRibbon .msw-ribbon-panel[data-msw-panel="View"],body.msw-slide-mode #editRibbon .msw-ribbon-panel[data-msw-panel="PDF Studio"]{display:none;}',
      '@media(max-width:1100px){.edit-ribbon.open{overflow-x:auto!important;overflow-y:hidden!important;flex-wrap:nowrap!important;padding:4px 10px;}.edit-ribbon .msw-ribbon-panel.active{flex-wrap:nowrap!important;width:max-content;}.msw-control-group{min-height:42px;padding:0 5px 11px;}.msw-quick-styles{max-width:none;}body.msw-editor-visible .left-sidebar,body.msw-editor-visible .right-taskbar{top:var(--msw-drawer-top,142px);bottom:28px;}body.msw-editor-visible .left-sidebar.drawer-open,body.msw-editor-visible .right-taskbar.drawer-open{z-index:60;}}',
      '@media(max-width:700px){.msw-statusbar{padding:0 5px;gap:2px;font-size:.59rem;}.msw-statusbar input[type=range]{width:70px;}.msw-status-item{padding:0 3px;}}',
      '@media(max-width:520px){.msw-statusbar #mswSpellStatus{display:none;}.msw-statusbar #mswTrackStatus{max-width:72px;overflow:hidden;text-overflow:ellipsis;}.msw-statusbar #mswPageStatus{max-width:70px;overflow:hidden;}.msw-statusbar input[type=range]{width:56px;}.msw-tab{min-width:54px;padding:0 8px;}.msw-font-size{width:54px;}}'
    ].join('');
    document.head.appendChild(style);
  }

  function updateWordGoalUI() {
    const pill = $('mswGoalPill');
    const pct = wordGoal > 0 ? Math.min(100, Math.round((lastWordCount / wordGoal) * 100)) : 0;
    const goalText = wordGoal > 0
      ? `${lastWordCount.toLocaleString()} / ${wordGoal.toLocaleString()} words · ${pct}%`
      : 'Goal: Set';
    if (pill) {
      pill.textContent = goalText;
      pill.classList.toggle('goal-met', wordGoal > 0 && lastWordCount >= wordGoal);
    }
    if ($('mswWordGoalProgress')) {
      $('mswWordGoalProgress').textContent = wordGoal > 0
        ? `Progress: ${lastWordCount.toLocaleString()} of ${wordGoal.toLocaleString()} words (${pct}%)`
        : 'No active word goal';
    }
    if ($('mswZenWordStat')) {
      $('mswZenWordStat').textContent = wordGoal > 0
        ? `${lastWordCount.toLocaleString()} / ${wordGoal.toLocaleString()} words (${pct}%)`
        : `${lastWordCount.toLocaleString()} words`;
    }
  }

  function updateStatusWordCount() {
    const status = $('mswWordsStatus');
    const text = Array.isArray(pages) ? pages.map(page => {
      const holder = document.createElement('div');
      holder.innerHTML = page.html || '';
      return holder.innerText || '';
    }).join(' ') : '';
    const count = text.trim() ? text.trim().split(/\s+/).length : 0;
    lastWordCount = count;
    if (status) status.textContent = `Words: ${count.toLocaleString()}`;
    updateWordGoalUI();
  }

  function wrapRenderFunctions() {
    if (typeof window.clonePages === 'function') {
      const origClonePages = window.clonePages;
      window.clonePages = function (src) {
        const cloned = origClonePages.call(this, src);
        if (Array.isArray(src) && Array.isArray(cloned)) {
          for (let i = 0; i < cloned.length; i++) {
            if (!src[i]) continue;
            if (src[i].mswColumns) cloned[i].mswColumns = src[i].mswColumns;
            if (src[i].pageBorder) cloned[i].pageBorder = src[i].pageBorder;
          }
        }
        return cloned;
      };
    }
    if (typeof window.renderPages === 'function') {
      const renderPages = window.renderPages;
      window.renderPages = function () {
        const result = renderPages.apply(this, arguments);
        lastRulerKey = '';
        applyEditableSettings();
        commitMode();
        return result;
      };
    }
    if (typeof window.updateModeUI === 'function') {
      const updateModeUI = window.updateModeUI;
      window.updateModeUI = function () {
        const result = updateModeUI.apply(this, arguments);
        commitMode();
        return result;
      };
    }
    if (typeof window.setEditRibbon === 'function') {
      const setEditRibbon = window.setEditRibbon;
      window.setEditRibbon = function () {
        const result = setEditRibbon.apply(this, arguments);
        commitMode();
        return result;
      };
    }
    if (typeof window.highlightActivePage === 'function') {
      const highlight = window.highlightActivePage;
      window.highlightActivePage = function () {
        const result = highlight.apply(this, arguments);
        lastRulerKey = '';
        commitMode();
        return result;
      };
    }
    if (typeof window.setZoom === 'function') {
      const setZoom = window.setZoom;
      window.setZoom = function () {
        const result = setZoom.apply(this, arguments);
        updateStatusBar();
        return result;
      };
    }
  }

  function wrapPdfExport() {
    if (typeof window.exportToPDF !== 'function') return;
    const exportToPDF = window.exportToPDF;
    window.exportToPDF = async function (subsetIndices = null) {
      const activeBridge = window.KaakithamCore && window.KaakithamCore.bridges && typeof window.KaakithamCore.bridges.getActiveWorkspace === 'function'
        ? window.KaakithamCore.bridges.getActiveWorkspace()
        : null;
      const overlay = activeBridge || (typeof window.isWorkspaceOverlayActive === 'function' ? window.isWorkspaceOverlayActive() : null);
      if (!subsetIndices && overlay) {
        if (window.KaakithamCore && window.KaakithamCore.bridges && typeof window.KaakithamCore.bridges.exportActive === 'function') {
          const res = await window.KaakithamCore.bridges.exportActive('pdf');
          if (res && res.handled) return;
        }
        if (window.KaakithamWordWorkspace && typeof window.KaakithamWordWorkspace.isActive === 'function' && window.KaakithamWordWorkspace.isActive()) {
          window.KaakithamWordWorkspace.printExact();
          return;
        }
        if (window.KaakithamPptWorkspace && typeof window.KaakithamPptWorkspace.isActive === 'function' && window.KaakithamPptWorkspace.isActive()) {
          window.KaakithamPptWorkspace.printExact();
          return;
        }
      }
      hideChangePopover();
      const editors = Array.from(document.querySelectorAll('#pagesWrapper .page-editable'));
      const originalHtml = editors.map(editor => editor.innerHTML);
      const webLayout = settings.layout === 'web';
      if (typeof syncAllEditablesToState === 'function') syncAllEditablesToState();
      editors.forEach(editor => {
        const holder = document.createElement('div');
        holder.innerHTML = editor.innerHTML;
        applyTrackDecision(holder, 'accept');
        editor.innerHTML = holder.innerHTML;
      });
      if (webLayout) document.body.classList.remove('msw-web-layout');
      if (ruler) ruler.hidden = true;
      try {
        return await exportToPDF.apply(this, arguments);
      } finally {
        editors.forEach((editor, index) => { if (editor.isConnected) editor.innerHTML = originalHtml[index]; });
        if (webLayout) document.body.classList.add('msw-web-layout');
        if (typeof applyZoomLayout === 'function') applyZoomLayout();
        lastRulerKey = '';
        updateStatusBar();
      }
    };
  }

  function registerPaletteCommands() {
    const previous = window.buildPaletteCommands;
    if (typeof previous !== 'function') return;
    window.buildPaletteCommands = function () {
      previous.apply(this, arguments);
      const commands = [
        { label: 'Insert Page Break', run: insertPageBreak },
        { label: 'Insert Cover Page', run: insertCoverPage },
        { label: 'Insert Checklist', run: insertChecklist },
        { label: 'Insert Callout Box', run: insertCalloutBox },
        { label: 'Toggle Drop Cap', run: toggleDropCap },
        { label: 'Toggle Document Outline', run: () => setNavView(navView === 'outline' ? 'pages' : 'outline') },
        { label: 'Toggle Spellcheck', run: toggleSpellcheck },
        { label: 'Show Word Count', run: openWordCount },
        { label: 'Document Preflight Check', run: openPreflightModal },
        { label: 'Toggle Focus / Zen Mode', run: toggleZenMode },
        { label: 'Page Border: None', run: () => setPageBorderPreset('none') },
        { label: 'Page Border: Classic', run: () => setPageBorderPreset('classic') },
        { label: 'Page Border: Double', run: () => setPageBorderPreset('double') },
        { label: 'Page Border: Accent Top', run: () => setPageBorderPreset('accent') },
        { label: 'Read Aloud (Start / Pause)', run: toggleReadAloud },
        { label: 'Stop Read Aloud', run: stopReadAloud },
        { label: 'Toggle Track Changes', run: toggleTrackChanges },
        { label: 'Next Tracked Change', run: () => navigateTrackedChange(1) },
        { label: 'Previous Tracked Change', run: () => navigateTrackedChange(-1) },
        { label: 'Accept All Tracked Changes', run: () => applyAllTrackChanges('accept') },
        { label: 'Reject All Tracked Changes', run: () => applyAllTrackChanges('reject') },
        { label: 'Print Layout', run: () => setLayout('print') },
        { label: 'Web Layout', run: () => setLayout('web') },
        { label: 'Toggle Horizontal Ruler', run: () => setRulerVisible(!settings.showRuler) },
        { label: 'Insert Current Date and Time', run: () => insertTextAtSelection(new Intl.DateTimeFormat(undefined, { dateStyle: 'long', timeStyle: 'short' }).format(new Date())) }
      ];
      if (Array.isArray(paletteItems)) {
        commands.forEach(command => {
          if (!paletteItems.some(item => item && item.label === command.label)) paletteItems.push({ kbd: '', ...command });
        });
      }
    };
  }

  function syncAfterSelection() {
    const selection = window.getSelection();
    const range = selection && selection.rangeCount ? selection.getRangeAt(0) : null;
    const editor = selectionHost(range);
    if (editor) {
      const pageIndex = Array.from(document.querySelectorAll('#pagesWrapper .page-editable')).indexOf(editor);
      if (pageIndex >= 0 && typeof activePageIndex !== 'undefined' && activePageIndex !== pageIndex) {
        activePageIndex = pageIndex;
        lastRulerKey = '';
      }
    }
    updateTableTools();
    syncFormattingControlsToSelection();
    updateStatusBar();
  }

  function init() {
    appendStyle();
    createAuxiliaryUI();
    buildRibbon();
    wrapRenderFunctions();
    wrapPdfExport();
    registerPaletteCommands();
    document.body.classList.toggle('msw-web-layout', settings.layout === 'web');
    document.body.classList.toggle('msw-track-enabled', settings.trackChanges);
    document.addEventListener('focusin', syncAfterSelection);
    window.addEventListener('resize', () => {
      lastRulerKey = '';
      updateRuler();
      updateDrawerOffset();
    });
    if (typeof ResizeObserver === 'function') {
      const header = document.querySelector('.top-taskbar');
      const ribbon = $('editRibbon');
      const ro = new ResizeObserver(updateDrawerOffset);
      if (header) ro.observe(header);
      if (ribbon) ro.observe(ribbon);
    }
    const originalUpdateStats = window.updateStats;
    if (typeof originalUpdateStats === 'function') {
      window.updateStats = function () {
        const result = originalUpdateStats.apply(this, arguments);
        updateStatusWordCount();
        updateStatusBar();
        return result;
      };
    }
    commitMode();
  }

  window.normalizeKaakithamTrackedHtml = function (html) {
    const holder = document.createElement('div');
    holder.innerHTML = String(html || '');
    applyTrackDecision(holder, 'accept');
    return holder.innerHTML;
  };
  window.openKaakithamWordCount = openWordCount;
  window.insertKaakithamPageBreak = insertPageBreak;
  window.insertKaakithamCoverPage = insertCoverPage;
  window.syncKaakithamFormattingControls = syncFormattingControlsToSelection;

  init();
})();
