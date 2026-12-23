/* PowerPoint ribbon and slide-show tools for Kaakitham. */
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const LAYOUTS = [
    ['title', 'Title Slide'],
    ['content', 'Title & Content'],
    ['columns', 'Two Columns'],
    ['comparison', 'Comparison'],
    ['kpi', 'Big Number / KPI'],
    ['section', 'Section Header'],
    ['blank', 'Blank']
  ];
  const THEMES = [
    ['clean', 'Clean', '#ffffff'],
    ['midnight', 'Midnight', '#0f172a'],
    ['indigo', 'Indigo', '#4338ca'],
    ['sunset', 'Sunset', '#fff7ed'],
    ['emerald', 'Emerald', '#047857'],
    ['cream', 'Cream', '#fefce8']
  ];
  const SHAPES = [
    ['rectangle', 'Rectangle'],
    ['rounded-card', 'Rounded Card'],
    ['circle', 'Circle / Oval'],
    ['semi-circle', 'Semi-Circle'],
    ['triangle', 'Triangle'],
    ['diamond', 'Diamond'],
    ['pentagon', 'Pentagon'],
    ['hexagon', 'Hexagon'],
    ['star', 'Star (5-Pt)'],
    ['plus', 'Plus / Cross'],
    ['arrow-right', 'Arrow Right'],
    ['callout', 'Callout'],
    ['divider', 'Divider Line']
  ];
  const SLIDE_ANIMATIONS = [
    ['none', 'None'],
    ['fade-in', 'Fade In'],
    ['fly-in', 'Fly In'],
    ['zoom-in', 'Zoom In'],
    ['wipe', 'Wipe'],
    ['bounce', 'Bounce']
  ];
  const SLIDE_TRANSITIONS = [
    ['none', 'None'],
    ['fade', 'Fade'],
    ['push', 'Push (Left)'],
    ['wipe', 'Wipe (Right)'],
    ['slide-left', 'Cover / Slide'],
    ['split', 'Split'],
    ['dissolve', 'Dissolve'],
    ['zoom', 'Zoom'],
    ['flip', 'Flip 3D']
  ];
  const ANIMATION_CLASS_PREFIX = 'msppt-anim-';
  const ANIMATION_CLASSES = [
    'msppt-anim-fade-in',
    'msppt-anim-fly-in',
    'msppt-anim-zoom-in',
    'msppt-anim-wipe',
    'msppt-anim-bounce'
  ];
  const PAGE_W = 960;
  const WIDE_H = 540;
  const STANDARD_H = 720;
  const PRESET_GRADIENTS = [
    ['Indigo to Blue', '#312e81', '#4f46e5'],
    ['Ocean', '#0f766e', '#38bdf8'],
    ['Warm', '#9a3412', '#fbbf24']
  ];

  let activeTab = 'Home';
  let ribbon;
  let tabButtons = {};
  let panels = {};
  let selectedObject = null;
  let selectedBoxes = [];
  let shapePopover;
  let mergePopover;
  let shapesButtonRef;
  let mergeButtonRef;
  let chartModal;
  let smartArtModal;
  let masterModal;
  let sorterModal;
  let backgroundInput;
  let noteHistoryTimer = null;
  let selectedDragBox = null;
  let animationTargets = [];
  let animationStep = 0;
  let presentationSlides = [];
  let presenterView = false;
  let presenterNotesVisible = true;
  let presenterTimer = null;
  let autoAdvanceTimer = null;
  let presenterStartedAt = 0;
  let presenterElapsed = 0;
  let presenterPaused = false;
  let restoreRibbonAfterPresentation = false;
  let laserEnabled = false;
  let penEnabled = false;
  let penDrawing = false;
  let blankMode = null;
  let rehearseMode = false;
  let rehearseSlideEnteredAt = 0;
  let showGridlines = false;
  let slidePictureInput = null;
  let lastRenderedSlide = null;
  let draggedSorterIndex = null;

  function notify(message) {
    if (typeof showToast === 'function') showToast(message);
  }

  function currentPage() {
    return Array.isArray(pages) ? pages[activePageIndex] : null;
  }

  function isSlidePage(page) {
    return !!(page && page.isSlide === true);
  }

  function inSlideEditor() {
    return typeof viewMode === 'undefined'
      || (viewMode === 'editor' && isSlidePage(currentPage()));
  }

  function escapeHtml(value) {
    const element = document.createElement('span');
    element.textContent = String(value == null ? '' : value);
    return element.innerHTML;
  }

  function safeColor(value, fallback) {
    const color = String(value || '');
    return /^#[0-9a-f]{6}$/i.test(color) ? color : fallback;
  }

  function normalizeAnimName(value) {
    const raw = String(value || '').trim().toLowerCase();
    if (raw === 'fade' || raw === 'appear') return 'fade-in';
    if (raw === 'fly-up') return 'fly-in';
    if (raw === 'zoom') return 'zoom-in';
    if (['none', 'fade-in', 'fly-in', 'zoom-in', 'wipe', 'bounce'].includes(raw)) return raw;
    return 'none';
  }

  const MASTER_STORAGE_KEY = 'kaakitham_ppt_master_v1';
  function getMasterConfig() {
    let raw = null;
    try {
      raw = JSON.parse(localStorage.getItem(MASTER_STORAGE_KEY) || 'null');
    } catch (_) {
      raw = null;
    }
    const cfg = raw && typeof raw === 'object' ? raw : {};
    const validTheme = THEMES.some(item => item[0] === cfg.theme) ? cfg.theme : 'clean';
    return {
      theme: validTheme,
      accentColor: safeColor(cfg.accentColor, '#4f46e5'),
      footerText: typeof cfg.footerText === 'string' ? cfg.footerText.slice(0, 140) : '',
      showSlideNumbers: !!cfg.showSlideNumbers
    };
  }

  function saveMasterConfig(next, applyThemeToAll) {
    const validTheme = THEMES.some(item => item[0] === next.theme) ? next.theme : 'clean';
    const normalized = {
      theme: validTheme,
      accentColor: safeColor(next.accentColor, '#4f46e5'),
      footerText: String(next.footerText || '').trim().slice(0, 140),
      showSlideNumbers: !!next.showSlideNumbers
    };
    try {
      localStorage.setItem(MASTER_STORAGE_KEY, JSON.stringify(normalized));
    } catch (_) {}
    if (applyThemeToAll && Array.isArray(pages)) {
      pages.filter(isSlidePage).forEach(page => {
        page.theme = normalized.theme;
        delete page.bgStyle;
      });
      commitDocument(true);
    } else {
      applySlideStyles();
    }
    return normalized;
  }

  function slideDimensions(page) {
    return {
      width: PAGE_W,
      height: page && page.slideSize === 'standard' ? STANDARD_H : WIDE_H
    };
  }

  function commitDocument(render) {
    if (render && typeof renderPages === 'function') renderPages();
    if (typeof pushHistorySnapshot === 'function') pushHistorySnapshot();
    if (typeof scheduleAutosave === 'function') scheduleAutosave();
  }

  function group(parent, label) {
    const element = document.createElement('div');
    element.className = 'msppt-group';
    const title = document.createElement('span');
    title.className = 'msppt-group-label';
    title.textContent = label;
    element.appendChild(title);
    parent.appendChild(element);
    return element;
  }

  function button(parent, label, action, title) {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = 'tool-btn msppt-button';
    element.textContent = label;
    if (title) element.title = title;
    element.addEventListener('click', action);
    parent.appendChild(element);
    return element;
  }

  function select(parent, label, choices, value) {
    const element = document.createElement('select');
    element.className = 'ribbon-select input-sm msppt-select';
    element.setAttribute('aria-label', label);
    element.title = label;
    choices.forEach(choice => {
      const option = document.createElement('option');
      option.value = choice[0];
      option.textContent = choice[1];
      element.appendChild(option);
    });
    if (value !== undefined) element.value = value;
    parent.appendChild(element);
    return element;
  }

  function textInput(parent, label, value, type) {
    const input = document.createElement('input');
    input.className = 'input-sm msppt-input';
    input.type = type || 'text';
    input.value = value;
    input.setAttribute('aria-label', label);
    input.title = label;
    parent.appendChild(input);
    return input;
  }

  function makeRibbon() {
    const editRibbon = $('editRibbon');
    if (!editRibbon || !editRibbon.parentNode) return;

    ribbon = document.createElement('section');
    ribbon.id = 'mspptRibbon';
    ribbon.className = 'msppt-ribbon';
    ribbon.hidden = true;
    ribbon.setAttribute('aria-label', 'PowerPoint ribbon');

    const tabs = document.createElement('div');
    tabs.className = 'msppt-tabs';
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', 'PowerPoint ribbon tabs');
    ribbon.appendChild(tabs);

    const panelHost = document.createElement('div');
    panelHost.className = 'msppt-panel-host';
    ribbon.appendChild(panelHost);

    ['Home', 'Insert', 'Design', 'Transitions', 'Animations', 'Slide Show', 'Record', 'Review', 'View'].forEach((name, index) => {
      const key = name.toLowerCase().replace(/\s/g, '-');
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'msppt-tab';
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', index === 0 ? 'true' : 'false');
      tab.setAttribute('aria-controls', `msppt-panel-${key}`);
      tab.textContent = name;
      tab.addEventListener('click', () => setTab(name));
      tabs.appendChild(tab);
      tabButtons[name] = tab;

      const panel = document.createElement('div');
      panel.id = `msppt-panel-${key}`;
      panel.className = `msppt-panel${index === 0 ? ' active' : ''}`;
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-label', `${name} slide tools`);
      panelHost.appendChild(panel);
      panels[name] = panel;
    });

    editRibbon.parentNode.insertBefore(ribbon, editRibbon);
    buildHomePanel();
    buildInsertPanel();
    buildDesignPanel();
    buildTransitionsPanel();
    buildAnimationsPanel();
    buildSlideShowPanel();
    buildRecordPanel();
    buildReviewPanel();
    buildViewPanel();
    buildOverlays();
  }

  function setTab(name) {
    if (!panels[name]) return;
    activeTab = name;
    Object.keys(tabButtons).forEach(key => {
      const active = key === name;
      tabButtons[key].classList.toggle('active', active);
      tabButtons[key].setAttribute('aria-selected', String(active));
    });
    Object.keys(panels).forEach(key => panels[key].classList.toggle('active', key === name));
    document.dispatchEvent(new CustomEvent('kaakitham:tabchange', { detail: { tab: name, source: 'msppt' } }));
  }

  function layoutMarkup(layout, title) {
    const safeTitle = escapeHtml(title || 'Slide Title');
    switch (layout) {
      case 'title':
        return `<div class="msppt-layout msppt-layout-title"><h1>${escapeHtml(title || 'Presentation Title')}</h1><p>Subtitle</p></div>`;
      case 'columns':
        return `<div class="msppt-layout msppt-layout-columns"><h1>${safeTitle}</h1><section><h2>First point</h2><p>Add supporting details.</p></section><section><h2>Second point</h2><p>Add supporting details.</p></section></div>`;
      case 'comparison':
        return `<div class="msppt-layout msppt-layout-comparison"><h1>${safeTitle}</h1><section><h2>Option A</h2><p>Key details</p></section><section><h2>Option B</h2><p>Key details</p></section></div>`;
      case 'kpi':
        return `<div class="msppt-layout msppt-layout-kpi"><h2>${safeTitle}</h2><strong>72%</strong><p>Key performance indicator</p></div>`;
      case 'section':
        return `<div class="msppt-layout msppt-layout-section"><h1>${safeTitle}</h1><p>Section subtitle</p></div>`;
      case 'blank':
        return '<p><br></p>';
      case 'content':
      default:
        return `<div class="msppt-layout msppt-layout-content"><h1>${safeTitle}</h1><ul><li>Key point</li><li>Supporting detail</li></ul></div>`;
    }
  }

  function firstTitle(html) {
    const holder = document.createElement('div');
    holder.innerHTML = html || '';
    const title = holder.querySelector('h1,h2,h3');
    return title ? title.textContent.trim() : 'Slide Title';
  }

  function applyLayout(layout, preserveTitle) {
    const page = currentPage();
    if (!isSlidePage(page)) return notify('Select a slide first');
    if (!LAYOUTS.some(item => item[0] === layout)) return;
    const title = preserveTitle ? firstTitle(page.html) : undefined;
    page.html = layoutMarkup(layout, title);
    page.slideLayout = layout;
    const layoutSelect = $('mspptCurrentLayout');
    if (layoutSelect) layoutSelect.value = layout;
    selectedObject = null;
    commitDocument(true);
    notify('Slide layout updated');
  }

  function addSlide(layout) {
    if (!Array.isArray(pages)) return;
    const source = currentPage();
    const page = {
      html: layoutMarkup(layout),
      isSlide: true,
      theme: source && source.theme ? source.theme : 'clean',
      slideLayout: layout,
      slideSize: source && source.slideSize === 'standard' ? 'standard' : 'wide',
      bgStyle: source && source.bgStyle ? { ...source.bgStyle } : undefined,
      notes: '',
      drawing: null,
      boxes: []
    };
    pages.splice(activePageIndex + 1, 0, page);
    activePageIndex += 1;
    selectedObject = null;
    commitDocument(true);
    const card = document.querySelectorAll('#pagesWrapper .doc-page')[activePageIndex];
    if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    notify('New slide added');
  }

  function buildHomePanel() {
    const panel = panels.Home;
    const slideGroup = group(panel, 'Slides');
    const newSlideLayout = select(slideGroup, 'New slide layout', LAYOUTS, 'content');
    button(slideGroup, 'New Slide', () => addSlide(newSlideLayout.value), 'Add a slide after the active slide');
    button(slideGroup, 'Duplicate', duplicateActiveSlide, 'Duplicate the current slide');
    const delSlideBtn = button(slideGroup, 'Delete', deleteActiveSlide, 'Delete the current slide');
    delSlideBtn.classList.add('msppt-danger');

    const layoutGroup = group(panel, 'Layout');
    const currentLayout = select(layoutGroup, 'Current slide layout', LAYOUTS, 'content');
    currentLayout.id = 'mspptCurrentLayout';
    currentLayout.addEventListener('change', () => applyLayout(currentLayout.value, true));
    button(layoutGroup, 'Reset Slide', () => applyLayout(currentLayout.value, false), 'Restore this slide layout');

    const format = group(panel, 'Font');
    const fontFamily = select(format, 'Font family', [
      ['Inter,system-ui,sans-serif', 'Aptos / Inter'],
      ['Calibri,sans-serif', 'Calibri'],
      ['Georgia,serif', 'Georgia'],
      ['"Courier New",monospace', 'Courier New'],
      ['"Noto Sans Tamil",Inter,sans-serif', 'Noto Sans Tamil']
    ], 'Inter,system-ui,sans-serif');
    fontFamily.addEventListener('change', () => {
      if (typeof restoreSavedSelection === 'function') restoreSavedSelection();
      document.execCommand('fontName', false, fontFamily.value);
      if (typeof saveCurrentSelection === 'function') saveCurrentSelection();
    });
    [
      ['B', 'bold', 'Bold'],
      ['I', 'italic', 'Italic'],
      ['U', 'underline', 'Underline'],
      ['S', 'strikeThrough', 'Strikethrough']
    ].forEach(([label, command, desc]) => {
      const btn = button(format, label, () => {
        if (typeof restoreSavedSelection === 'function') restoreSavedSelection();
        document.execCommand(command, false);
        if (typeof saveCurrentSelection === 'function') saveCurrentSelection();
      }, `${desc} selected slide text`);
      btn.style.minWidth = '28px';
      btn.style.fontWeight = command === 'bold' ? '700' : '600';
      if (command === 'italic') btn.style.fontStyle = 'italic';
      if (command === 'underline') btn.style.textDecoration = 'underline';
      if (command === 'strikeThrough') btn.style.textDecoration = 'line-through';
    });
    const size = textInput(format, 'Font size in points', '24', 'number');
    size.min = '8';
    size.max = '72';
    size.step = '1';
    size.addEventListener('change', () => {
      const value = Math.max(8, Math.min(72, Number(size.value) || 24));
      if (typeof restoreSavedSelection === 'function') restoreSavedSelection();
      document.execCommand('fontSize', false, '7');
      const editor = document.querySelectorAll('#pagesWrapper .page-editable')[activePageIndex];
      if (editor) {
        editor.querySelectorAll('font[size="7"]').forEach(node => {
          node.removeAttribute('size');
          node.style.fontSize = `${value}pt`;
        });
        editor.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
    const color = textInput(format, 'Text color', '#0f172a', 'color');
    color.addEventListener('input', () => {
      if (typeof restoreSavedSelection === 'function') restoreSavedSelection();
      document.execCommand('foreColor', false, color.value);
    });
    const hilite = textInput(format, 'Highlight color', '#fef08a', 'color');
    hilite.addEventListener('input', () => {
      if (typeof restoreSavedSelection === 'function') restoreSavedSelection();
      if (!document.execCommand('hiliteColor', false, hilite.value)) {
        document.execCommand('backColor', false, hilite.value);
      }
    });

    const paraGroup = group(panel, 'Paragraph');
    [
      ['• Bullets', 'insertUnorderedList', 'Toggle bulleted list'],
      ['1. List', 'insertOrderedList', 'Toggle numbered list'],
      ['Left', 'justifyLeft', 'Align Left'],
      ['Center', 'justifyCenter', 'Align Center'],
      ['Right', 'justifyRight', 'Align Right'],
      ['Justify', 'justifyFull', 'Justify text']
    ].forEach(([label, command, desc]) => {
      button(paraGroup, label, () => {
        if (typeof restoreSavedSelection === 'function') restoreSavedSelection();
        document.execCommand(command, false);
        if (typeof saveCurrentSelection === 'function') saveCurrentSelection();
      }, desc);
    });
  }

  function createShapePopover() {
    const popover = document.createElement('div');
    popover.className = 'msppt-popover msppt-shape-popover';
    popover.hidden = true;
    const colors = group(popover, 'Appearance');
    const fill = textInput(colors, 'Shape fill color', '#eef2ff', 'color');
    const border = textInput(colors, 'Shape border color', '#4f46e5', 'color');
    const text = textInput(colors, 'Shape text', 'Text');
    const list = document.createElement('div');
    list.className = 'msppt-shape-grid msppt-shape-grid-3';
    SHAPES.forEach(([type, label]) => {
      const choice = document.createElement('button');
      choice.type = 'button';
      choice.className = 'tool-btn msppt-shape-choice';
      choice.textContent = label;
      choice.addEventListener('click', () => insertShape(type, fill.value, border.value, text.value));
      list.appendChild(choice);
    });
    popover.appendChild(list);
    return popover;
  }

  function createMergePopover() {
    const popover = document.createElement('div');
    popover.className = 'msppt-popover msppt-merge-popover';
    popover.hidden = true;
    const note = document.createElement('div');
    note.style.cssText = 'font-size:.7rem;color:var(--text-muted);line-height:1.35;';
    note.textContent = 'Hold Shift & click 2+ shapes on the slide, then choose a boolean operation:';
    popover.appendChild(note);
    const grid = document.createElement('div');
    grid.className = 'msppt-shape-grid';
    [
      ['union', 'Union'],
      ['combine', 'Combine (XOR)'],
      ['fragment', 'Fragment'],
      ['intersect', 'Intersect'],
      ['subtract', 'Subtract']
    ].forEach(([op, label]) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tool-btn msppt-shape-choice';
      btn.textContent = label;
      btn.addEventListener('click', () => mergeSelectedShapes(op));
      grid.appendChild(btn);
    });
    const selAll = document.createElement('button');
    selAll.type = 'button';
    selAll.className = 'tool-btn msppt-shape-choice';
    selAll.textContent = 'Select All Shapes';
    selAll.addEventListener('click', selectAllSlideShapes);
    grid.appendChild(selAll);
    popover.appendChild(grid);
    return popover;
  }

  function positionPopover(popover, anchor) {
    if (!popover || !anchor) return;
    const rect = anchor.getBoundingClientRect();
    const popW = Math.max(270, popover.offsetWidth || 350);
    const left = Math.max(8, Math.min(window.innerWidth - popW - 8, rect.left));
    const top = Math.min(window.innerHeight - 80, rect.bottom + 6);
    popover.style.left = `${Math.round(left)}px`;
    popover.style.top = `${Math.round(top)}px`;
  }

  function buildInsertPanel() {
    const panel = panels.Insert;
    const objectGroup = group(panel, 'Objects');
    const shapesButton = button(objectGroup, 'Shapes', () => {
      if (mergePopover) mergePopover.hidden = true;
      if (mergeButtonRef) mergeButtonRef.setAttribute('aria-expanded', 'false');
      shapePopover.hidden = !shapePopover.hidden;
      if (!shapePopover.hidden) positionPopover(shapePopover, shapesButton);
      shapesButton.setAttribute('aria-expanded', String(!shapePopover.hidden));
    }, 'Insert a draggable slide shape (including Semi-Circle, Star, Polygon, Arrow)');
    shapesButton.id = 'mspptShapesBtn';
    shapesButton.setAttribute('aria-expanded', 'false');
    shapesButtonRef = shapesButton;
    shapePopover = createShapePopover();
    document.body.appendChild(shapePopover);

    const mergeButton = button(objectGroup, 'Merge Shapes', () => {
      if (shapePopover) shapePopover.hidden = true;
      if (shapesButtonRef) shapesButtonRef.setAttribute('aria-expanded', 'false');
      mergePopover.hidden = !mergePopover.hidden;
      if (!mergePopover.hidden) positionPopover(mergePopover, mergeButton);
      mergeButton.setAttribute('aria-expanded', String(!mergePopover.hidden));
    }, 'Boolean shape operations: Union, Combine, Fragment, Intersect, Subtract');
    mergeButton.id = 'mspptMergeShapesBtn';
    mergeButton.setAttribute('aria-expanded', 'false');
    mergeButtonRef = mergeButton;
    mergePopover = createMergePopover();
    document.body.appendChild(mergePopover);

    document.addEventListener('pointerdown', event => {
      if (shapePopover && !shapePopover.hidden && !shapePopover.contains(event.target) && event.target !== shapesButton) {
        shapePopover.hidden = true;
        shapesButton.setAttribute('aria-expanded', 'false');
      }
      if (mergePopover && !mergePopover.hidden && !mergePopover.contains(event.target) && event.target !== mergeButton) {
        mergePopover.hidden = true;
        mergeButton.setAttribute('aria-expanded', 'false');
      }
    });
    button(objectGroup, 'Text Box', insertFloatingTextBox, 'Insert a draggable text box onto this slide');
    button(objectGroup, 'Picture', () => slidePictureInput && slidePictureInput.click(), 'Insert an image file onto this slide');
    slidePictureInput = document.createElement('input');
    slidePictureInput.type = 'file';
    slidePictureInput.accept = 'image/*';
    slidePictureInput.hidden = true;
    slidePictureInput.addEventListener('change', () => {
      const file = slidePictureInput.files && slidePictureInput.files[0];
      slidePictureInput.value = '';
      if (file) readSlidePictureFile(file);
    });
    panel.appendChild(slidePictureInput);
    button(objectGroup, 'Chart', openChartModal, 'Create a bar, line, or pie chart');
    button(objectGroup, 'SmartArt', openSmartArtModal, 'Insert a Process or Timeline SmartArt graphic');
    button(objectGroup, 'Table', insertStyledSlideTable, 'Insert a styled data table');

    const arrange = group(panel, 'Arrange');
    button(arrange, 'Forward', () => changeZOrder(1), 'Bring selected object forward');
    button(arrange, 'Backward', () => changeZOrder(-1), 'Send selected object backward');
    button(arrange, 'Align L', () => alignSelected('left'), 'Align object left');
    button(arrange, 'Center H', () => alignSelected('horizontal'), 'Center horizontally on slide');
    button(arrange, 'Align R', () => alignSelected('right'), 'Align object right');
    button(arrange, 'Align T', () => alignSelected('top'), 'Align object top');
    button(arrange, 'Center V', () => alignSelected('vertical'), 'Center vertically on slide');
    button(arrange, 'Align B', () => alignSelected('bottom'), 'Align object bottom');
    button(arrange, 'Duplicate', duplicateSelectedObject, 'Duplicate selected floating object');
    const delObj = button(arrange, 'Delete', deleteSelectedObject, 'Delete selected floating object');
    delObj.classList.add('msppt-danger');
  }

  function buildDesignPanel() {
    const panel = panels.Design;
    const themeGroup = group(panel, 'Themes');
    const gallery = document.createElement('div');
    gallery.className = 'msppt-theme-gallery';
    THEMES.forEach(([key, name, color]) => {
      const choice = document.createElement('button');
      choice.type = 'button';
      choice.className = 'msppt-theme-choice';
      choice.dataset.theme = key;
      choice.title = `Apply ${name} theme`;
      choice.innerHTML = `<span class="msppt-theme-swatch" style="background:${color}"></span><span>${name}</span>`;
      choice.addEventListener('click', () => applyTheme(key, false));
      gallery.appendChild(choice);
    });
    themeGroup.appendChild(gallery);
    button(themeGroup, 'Apply to All Slides', () => applyTheme(currentPage() && currentPage().theme || 'clean', true));

    const backgroundGroup = group(panel, 'Background');
    const color = textInput(backgroundGroup, 'Slide background color', '#ffffff', 'color');
    color.id = 'mspptBackgroundColor';
    color.addEventListener('change', () => setBackground({ type: 'solid', color: color.value }));
    const gradient = select(backgroundGroup, 'Gradient background', [
      ['none', 'Solid color'],
      ...PRESET_GRADIENTS.map((item, index) => [String(index), item[0]])
    ], 'none');
    gradient.addEventListener('change', () => {
      if (gradient.value === 'none') {
        setBackground({ type: 'solid', color: color.value });
        return;
      }
      const preset = PRESET_GRADIENTS[Number(gradient.value)];
      if (preset) setBackground({ type: 'gradient', from: preset[1], to: preset[2], angle: 135 });
    });
    const upload = button(backgroundGroup, 'Upload Image', () => backgroundInput.click(), 'Set a slide background image');
    upload.id = 'mspptUploadBackground';
    backgroundInput = document.createElement('input');
    backgroundInput.type = 'file';
    backgroundInput.accept = 'image/*';
    backgroundInput.hidden = true;
    backgroundInput.addEventListener('change', () => {
      const file = backgroundInput.files && backgroundInput.files[0];
      backgroundInput.value = '';
      if (file) readBackgroundFile(file);
    });
    panel.appendChild(backgroundInput);

    const sizeGroup = group(panel, 'Slide Size');
    const sizeButton = button(sizeGroup, '16:9 Widescreen', toggleSlideSize);
    sizeButton.id = 'mspptSlideSize';

    const masterGroup = group(panel, 'Master & Guides');
    const masterBtn = button(masterGroup, 'Slide Master', openMasterModal, 'Configure global theme, accent, footer, and slide numbers');
    masterBtn.id = 'mspptSlideMaster';
    const gridBtn = button(masterGroup, 'Gridlines', toggleSlideGridlines, 'Show/hide alignment gridlines on slides');
    gridBtn.id = 'mspptGridToggle';
  }

  function buildTransitionsPanel() {
    const panel = panels.Transitions;
    const transitionGroup = group(panel, 'Transition Effect');
    const transition = select(transitionGroup, 'Slide transition', SLIDE_TRANSITIONS, 'none');
    transition.id = 'mspptTransition';
    transition.addEventListener('change', () => setTransition(transition.value));
    const previewBtn = button(transitionGroup, 'Preview', previewSlideTransition, 'Preview slide transition in editor');
    previewBtn.id = 'mspptPreviewTransition';
    previewBtn.classList.add('msppt-primary');

    const timingGroup = group(panel, 'Timing & Advance');
    const duration = textInput(timingGroup, 'Transition duration in seconds', '0.5', 'range');
    duration.id = 'mspptTransitionDuration';
    duration.min = '0.2';
    duration.max = '2.0';
    duration.step = '0.1';
    duration.addEventListener('input', () => setTransitionDuration(duration.value, false));
    duration.addEventListener('change', () => setTransitionDuration(duration.value, true));
    const durationLabel = document.createElement('output');
    durationLabel.id = 'mspptTransitionDurationValue';
    durationLabel.textContent = '0.5s';
    timingGroup.appendChild(durationLabel);

    const advWrap = document.createElement('label');
    advWrap.className = 'msppt-stagger-toggle';
    advWrap.title = 'Automatically advance slide after set seconds during presentation';
    const advCheck = document.createElement('input');
    advCheck.type = 'checkbox';
    advCheck.id = 'mspptAdvanceToggle';
    const advText = document.createElement('span');
    advText.textContent = 'After (s):';
    advWrap.append(advCheck, advText);
    timingGroup.appendChild(advWrap);

    const advSecs = textInput(timingGroup, 'Auto-advance delay in seconds', '5', 'number');
    advSecs.id = 'mspptAdvanceSeconds';
    advSecs.min = '1';
    advSecs.max = '120';
    advSecs.step = '1';
    advSecs.style.width = '54px';
    const syncAdvance = () => setSlideAdvanceAfter(advCheck.checked ? Number(advSecs.value || 5) : 0);
    advCheck.addEventListener('change', syncAdvance);
    advSecs.addEventListener('change', () => {
      if (advCheck.checked) syncAdvance();
    });

    button(timingGroup, 'Apply to All Slides', applyTransitionToAll);
  }

  function buildAnimationsPanel() {
    const panel = panels.Animations;
    const slideGroup = group(panel, 'Slide Animation');
    const slideAnim = select(slideGroup, 'Slide entrance animation', SLIDE_ANIMATIONS, 'none');
    slideAnim.id = 'mspptSlideAnimation';
    slideAnim.addEventListener('change', () => setSlideAnimation(slideAnim.value));

    const staggerWrap = document.createElement('label');
    staggerWrap.className = 'msppt-stagger-toggle';
    staggerWrap.title = 'Reveal bullets & elements click-by-click in Presenter View instead of all-at-once';
    const staggerInput = document.createElement('input');
    staggerInput.type = 'checkbox';
    staggerInput.id = 'mspptStaggerBullets';
    staggerInput.addEventListener('change', () => setSlideStagger(staggerInput.checked));
    const staggerText = document.createElement('span');
    staggerText.textContent = 'Stagger Bullets';
    staggerWrap.append(staggerInput, staggerText);
    slideGroup.appendChild(staggerWrap);

    const previewBtn = button(slideGroup, 'Preview Animation', previewSlideAnimations, 'Preview slide animation in editor');
    previewBtn.id = 'mspptPreviewAnimation';
    previewBtn.classList.add('msppt-primary');

    button(slideGroup, 'Apply to All Slides', () => {
      if (!Array.isArray(pages)) return;
      const cur = currentPage();
      const anim = normalizeAnimName(cur && cur.animation);
      const stagger = !!(cur && cur.staggerBullets);
      pages.filter(isSlidePage).forEach(page => {
        page.animation = anim;
        page.staggerBullets = stagger;
      });
      commitDocument(false);
      notify('Slide animation applied to all slides');
    });

    const groupElement = group(panel, 'Element Entrance');
    const animation = select(groupElement, 'Element entrance animation', SLIDE_ANIMATIONS, 'fade-in');
    animation.id = 'mspptAnimation';
    const order = select(groupElement, 'Animation step order', [
      ['1', 'Step 1'],
      ['2', 'Step 2'],
      ['3', 'Step 3']
    ], '1');
    order.id = 'mspptAnimationOrder';
    button(groupElement, 'Apply to Selection', () => setAnimation(animation.value, Number(order.value)));
  }

  function buildSidebarAnimationInspector() {
    const side = $('rightSidebar');
    if (!side || $('mspptSidebarAnimSection')) return;
    const sec = document.createElement('div');
    sec.className = 'right-section';
    sec.id = 'mspptSidebarAnimSection';
    sec.hidden = true;
    sec.innerHTML =
      '<div class="sidebar-heading">Slide Animation</div>' +
      '<div class="inspector-box">' +
      '<select class="ribbon-select input-sm" id="mspptSidebarAnimSelect" aria-label="Slide entrance animation" style="width:100%;">' +
      SLIDE_ANIMATIONS.map(([k, l]) => `<option value="${k}">Anim: ${escapeHtml(l)}</option>`).join('') +
      '</select>' +
      '<label class="msppt-stagger-toggle" style="font-size:.76rem;"><input type="checkbox" id="mspptSidebarStagger"><span>Stagger Bullets (click-by-click)</span></label>' +
      '<button type="button" class="btn btn-sm" id="mspptSidebarPreviewBtn" style="justify-content:center;">Preview Animation</button>' +
      '</div>';
    const firstChild = side.firstChild;
    side.insertBefore(sec, firstChild || null);
    $('mspptSidebarAnimSelect').addEventListener('change', e => setSlideAnimation(e.target.value));
    $('mspptSidebarStagger').addEventListener('change', e => setSlideStagger(e.target.checked));
    $('mspptSidebarPreviewBtn').addEventListener('click', previewSlideAnimations);

    const transSec = document.createElement('div');
    transSec.className = 'right-section';
    transSec.id = 'mspptSidebarTransSection';
    transSec.hidden = true;
    transSec.innerHTML =
      '<div class="sidebar-heading">Slide Transition</div>' +
      '<div class="inspector-box">' +
      '<select class="ribbon-select input-sm" id="mspptSidebarTransSelect" aria-label="Slide transition" style="width:100%;">' +
      SLIDE_TRANSITIONS.map(([k, l]) => `<option value="${k}">Transition: ${escapeHtml(l)}</option>`).join('') +
      '</select>' +
      '<div style="display:flex;gap:5px;align-items:center;">' +
      '<select class="ribbon-select input-sm" id="mspptSidebarTransSpeed" aria-label="Transition speed" style="flex:1;">' +
      '<option value="0.3">Fast (0.3s)</option><option value="0.5">Medium (0.5s)</option><option value="1">Slow (1.0s)</option>' +
      '</select>' +
      '<input type="number" class="input-sm" id="mspptSidebarAdvance" min="0" max="120" step="1" placeholder="Auto s" title="Auto-advance seconds (0 = manual)" style="width:62px;">' +
      '</div>' +
      '<div style="display:flex;gap:5px;">' +
      '<button type="button" class="btn btn-sm" id="mspptSidebarTransPreview" style="flex:1;justify-content:center;">Preview</button>' +
      '<button type="button" class="btn btn-sm" id="mspptSidebarTransApplyAll" style="flex:1;justify-content:center;">Apply All</button>' +
      '</div>' +
      '</div>';
    side.insertBefore(transSec, sec || null);
    $('mspptSidebarTransSelect').addEventListener('change', e => setTransition(e.target.value));
    $('mspptSidebarTransSpeed').addEventListener('change', e => setTransitionDuration(e.target.value, true));
    $('mspptSidebarAdvance').addEventListener('change', e => setSlideAdvanceAfter(Number(e.target.value || 0)));
    $('mspptSidebarTransPreview').addEventListener('click', previewSlideTransition);
    $('mspptSidebarTransApplyAll').addEventListener('click', applyTransitionToAll);

    const shapesSec = document.createElement('div');
    shapesSec.className = 'right-section';
    shapesSec.id = 'mspptSidebarShapesSection';
    shapesSec.hidden = true;
    shapesSec.innerHTML =
      '<div class="sidebar-heading">Shapes &amp; Merge</div>' +
      '<div class="inspector-box">' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;">' +
      '<button type="button" class="btn btn-sm" id="mspptSideSemi">Semi-Circle</button>' +
      '<button type="button" class="btn btn-sm" id="mspptSideCircle">Circle</button>' +
      '<button type="button" class="btn btn-sm" id="mspptSideStar">Star</button>' +
      '<button type="button" class="btn btn-sm" id="mspptSideMoreShapes">All Shapes…</button>' +
      '</div>' +
      '<button type="button" class="btn btn-sm" id="mspptSideSelAll" style="justify-content:center;">Select All Shapes</button>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;">' +
      '<button type="button" class="btn btn-sm" id="mspptSideUnion">Union</button>' +
      '<button type="button" class="btn btn-sm" id="mspptSideCombine">Combine</button>' +
      '<button type="button" class="btn btn-sm" id="mspptSideSubtract">Subtract</button>' +
      '<button type="button" class="btn btn-sm" id="mspptSideIntersect">Intersect</button>' +
      '<button type="button" class="btn btn-sm" id="mspptSideFragment" style="grid-column:1/-1;justify-content:center;">Fragment</button>' +
      '</div>' +
      '</div>';
    side.insertBefore(shapesSec, transSec || null);
    $('mspptSideSemi').addEventListener('click', () => insertShape('semi-circle', '#eef2ff', '#4f46e5', ''));
    $('mspptSideCircle').addEventListener('click', () => insertShape('circle', '#eef2ff', '#4f46e5', ''));
    $('mspptSideStar').addEventListener('click', () => insertShape('star', '#fef3c7', '#d97706', ''));
    $('mspptSideMoreShapes').addEventListener('click', openShapePopover);
    $('mspptSideSelAll').addEventListener('click', selectAllSlideShapes);
    $('mspptSideUnion').addEventListener('click', () => mergeSelectedShapes('union'));
    $('mspptSideCombine').addEventListener('click', () => mergeSelectedShapes('combine'));
    $('mspptSideSubtract').addEventListener('click', () => mergeSelectedShapes('subtract'));
    $('mspptSideIntersect').addEventListener('click', () => mergeSelectedShapes('intersect'));
    $('mspptSideFragment').addEventListener('click', () => mergeSelectedShapes('fragment'));
  }

  function buildSlideShowPanel() {
    const panel = panels['Slide Show'];
    const play = group(panel, 'Start Slide Show');
    button(play, 'From Beginning (F5)', startFromStart);
    button(play, 'From Current (Shift+F5)', startFromCurrent);
    const rehearse = button(play, 'Rehearse Timings', startRehearseTimings, 'Practice presentation and record auto-advance seconds per slide');
    rehearse.id = 'mspptRehearseBtn';
    const view = group(panel, 'Setup & Monitors');
    const presenter = button(view, 'Presenter View', togglePresenterView);
    presenter.id = 'mspptPresenterRibbonToggle';
    const hideBtn = button(view, 'Hide Slide', toggleHideCurrentSlide, 'Skip/include current slide in Slide Show');
    hideBtn.id = 'mspptHideSlideBtn';
    button(view, 'Slide Sorter', openSorter);
  }

  function buildRecordPanel() {
    const panel = panels.Record;
    if (!panel) return;
    const cap = group(panel, 'Capture');
    button(cap, 'Record Screen', async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
        return notify('Screen recording is not supported in this browser');
      }
      try {
        notify('Select a screen/window to record (stop sharing when done)...');
        const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
        const rec = new MediaRecorder(stream);
        const chunks = [];
        rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
        rec.onstop = () => {
          stream.getTracks().forEach(t => { try { t.stop(); } catch (_) {} });
          const blob = new Blob(chunks, { type: rec.mimeType || 'video/webm' });
          const url = URL.createObjectURL(blob);
          const page = currentPage();
          if (isSlidePage(page)) {
            if (!Array.isArray(page.boxes)) page.boxes = [];
            page.boxes.push({
              id: `msppt-rec-${Date.now().toString(36)}`,
              kind: 'textbox',
              left: 180,
              top: 110,
              width: 360,
              height: 220,
              html: `<video src="${url}" controls style="width:100%;height:100%;border-radius:8px;background:#000;"></video>`,
              zIndex: 20
            });
            commitDocument(true);
            notify('Screen recording inserted onto slide');
          }
        };
        stream.getVideoTracks()[0].addEventListener('ended', () => { if (rec.state !== 'inactive') rec.stop(); });
        rec.start();
      } catch (_) {
        notify('Screen recording cancelled');
      }
    }, 'Record your screen or tab and insert onto the active slide');

    let audioRec = null;
    let audioStream = null;
    const audBtn = button(cap, 'Record Audio', async () => {
      if (audioRec && audioRec.state === 'recording') {
        audioRec.stop();
        audBtn.textContent = 'Record Audio';
        return;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        return notify('Microphone recording is unavailable');
      }
      try {
        audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const chunks = [];
        audioRec = new MediaRecorder(audioStream);
        audioRec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
        audioRec.onstop = () => {
          if (audioStream) audioStream.getTracks().forEach(t => { try { t.stop(); } catch (_) {} });
          const blob = new Blob(chunks, { type: audioRec.mimeType || 'audio/webm' });
          const url = URL.createObjectURL(blob);
          const page = currentPage();
          if (isSlidePage(page)) {
            if (!Array.isArray(page.boxes)) page.boxes = [];
            page.boxes.push({
              id: `msppt-aud-${Date.now().toString(36)}`,
              kind: 'textbox',
              left: 40,
              top: 440,
              width: 300,
              height: 54,
              html: `<audio src="${url}" controls style="width:100%;"></audio>`,
              zIndex: 20
            });
            commitDocument(true);
            notify('Voice narration inserted onto slide');
          }
        };
        audioRec.start();
        audBtn.textContent = 'Stop Audio';
        notify('Recording audio... click Stop Audio when finished');
      } catch (_) {
        notify('Microphone access denied');
      }
    }, 'Record microphone narration and attach to current slide');

    button(cap, 'Cameo (Camera)', async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        return notify('Camera unavailable');
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        const card = document.querySelector('#pagesWrapper .doc-page.active-page') || document.querySelector('#pagesWrapper .doc-page.ppt-slide');
        if (!card) { stream.getTracks().forEach(t => t.stop()); return; }
        const wrap = document.createElement('div');
        wrap.className = 'msppt-cameo-live';
        wrap.style.cssText = 'position:absolute;right:24px;bottom:24px;width:160px;height:160px;border-radius:50%;overflow:hidden;border:3px solid #4f46e5;box-shadow:0 8px 24px rgba(0,0,0,0.28);z-index:25;cursor:pointer;';
        wrap.title = 'Click to remove Cameo';
        const vid = document.createElement('video');
        vid.autoplay = true;
        vid.muted = true;
        vid.playsInline = true;
        vid.style.cssText = 'width:100%;height:100%;object-fit:cover;';
        vid.srcObject = stream;
        wrap.appendChild(vid);
        wrap.onclick = () => {
          stream.getTracks().forEach(t => { try { t.stop(); } catch (_) {} });
          wrap.remove();
        };
        card.appendChild(wrap);
        notify('Live Cameo added (click it to close)');
      } catch (_) {
        notify('Camera permission denied');
      }
    }, 'Add live circular webcam Cameo overlay');

    const exp = group(panel, 'Save & Export');
    button(exp, 'Export PPTX', () => {
      if (typeof window.exportToPPTX === 'function') window.exportToPPTX();
      else notify('Open Export menu to save .pptx');
    });
    button(exp, 'Export PDF', () => {
      if (typeof window.exportToPDF === 'function') window.exportToPDF();
      else $('exportPdfBtn')?.click();
    });
  }

  function extractSlidePlainText(slide) {
    if (!slide) return '';
    const parts = [];
    const collectHtml = html => {
      if (!html) return;
      const tmp = document.createElement('div');
      tmp.innerHTML = String(html);
      tmp.querySelectorAll('p,li,h1,h2,h3,h4,h5,h6,tr,div,br').forEach(node => {
        if (node.tagName === 'BR') node.replaceWith('\n');
      });
      const txt = (tmp.innerText || tmp.textContent || '')
        .replace(/\r\n/g, '\n')
        .split('\n')
        .map(line => line.replace(/\s+/g, ' ').trim())
        .filter(Boolean)
        .join('\n');
      if (txt) parts.push(txt);
    };
    collectHtml(slide.html);
    if (Array.isArray(slide.boxes)) {
      slide.boxes.forEach(box => {
        if (box && box.html) collectHtml(box.html);
      });
    }
    return parts.join('\n').trim();
  }

  function computeLineDiffSummary(baseText, otherText) {
    const aLines = String(baseText || '').split('\n').map(s => s.trim()).filter(Boolean);
    const bLines = String(otherText || '').split('\n').map(s => s.trim()).filter(Boolean);
    const aSet = new Set(aLines);
    const bSet = new Set(bLines);
    const removed = aLines.filter(line => !bSet.has(line));
    const added = bLines.filter(line => !aSet.has(line));
    return { removed, added };
  }

  function showDeckCompareModal(comparedSlides, fileName) {
    const activeSlides = Array.isArray(pages) ? pages.filter(isSlidePage) : [];
    const otherSlides = Array.isArray(comparedSlides) ? comparedSlides : [];
    const maxCount = Math.max(activeSlides.length, otherSlides.length);
    const rows = [];
    let modifiedCount = 0;
    let addedCount = 0;
    let removedCount = 0;
    let unchangedCount = 0;

    for (let i = 0; i < maxCount; i++) {
      const a = activeSlides[i] || null;
      const b = otherSlides[i] || null;
      const aTitle = a ? firstTitle(a.html) : '';
      const bTitle = b ? firstTitle(b.html) : '';
      const aText = a ? extractSlidePlainText(a) : '';
      const bText = b ? extractSlidePlainText(b) : '';
      let status = 'unchanged';
      let diff = { removed: [], added: [] };
      if (!a && b) {
        status = 'added';
        addedCount++;
        diff.added = bText ? bText.split('\n').slice(0, 4) : [];
      } else if (a && !b) {
        status = 'removed';
        removedCount++;
        diff.removed = aText ? aText.split('\n').slice(0, 4) : [];
      } else if (aTitle !== bTitle || aText !== bText) {
        status = 'modified';
        modifiedCount++;
        diff = computeLineDiffSummary(aText, bText);
      } else {
        unchangedCount++;
      }
      rows.push({ index: i + 1, status, aTitle, bTitle, aText, bText, diff });
    }

    let modal = $('mspptCompareModal');
    if (modal) modal.remove();
    modal = document.createElement('div');
    modal.id = 'mspptCompareModal';
    modal.className = 'msppt-modal-backdrop open';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Deck comparison summary');

    const card = document.createElement('div');
    card.className = 'msppt-modal-card';
    card.style.width = 'min(760px, 96vw)';

    const statusBadge = status => {
      const styles = {
        unchanged: 'background:#dcfce7;color:#166534;',
        modified: 'background:#fef3c7;color:#92400e;',
        added: 'background:#dbeafe;color:#1e40af;',
        removed: 'background:#fee2e2;color:#991b1b;'
      };
      const labels = {
        unchanged: 'Unchanged',
        modified: 'Modified',
        added: 'Added in Compared',
        removed: 'Only in Active'
      };
      return `<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:.7rem;font-weight:700;${styles[status] || ''}">${labels[status] || status}</span>`;
    };

    const rowsHtml = rows.length
      ? rows.map(row => {
        const titleLine = row.status === 'modified' && row.aTitle !== row.bTitle
          ? `<div style="font-size:.78rem;margin-top:4px;"><strong>Title:</strong> <span style="text-decoration:line-through;opacity:.75;">${escapeHtml(row.aTitle || '(Untitled)')}</span> → <span>${escapeHtml(row.bTitle || '(Untitled)')}</span></div>`
          : `<div style="font-size:.78rem;margin-top:4px;"><strong>Title:</strong> ${escapeHtml(row.bTitle || row.aTitle || '(Untitled)')}</div>`;
        let diffHtml = '';
        if (row.status === 'modified') {
          const remHtml = row.diff.removed.slice(0, 3).map(l => `<div style="color:#b91c1c;">− ${escapeHtml(l)}</div>`).join('');
          const addHtml = row.diff.added.slice(0, 3).map(l => `<div style="color:#15803d;">+ ${escapeHtml(l)}</div>`).join('');
          diffHtml = (remHtml || addHtml)
            ? `<div style="margin-top:6px;padding:6px 8px;border-radius:6px;background:var(--bg-subtle);font-size:.74rem;line-height:1.45;">${remHtml}${addHtml}</div>`
            : `<div style="margin-top:4px;font-size:.74rem;color:var(--text-muted);">Formatting or whitespace differences detected.</div>`;
        } else if (row.status === 'added' && row.diff.added.length) {
          diffHtml = `<div style="margin-top:6px;padding:6px 8px;border-radius:6px;background:#eff6ff;font-size:.74rem;color:#1e3a8a;">${row.diff.added.map(l => `+ ${escapeHtml(l)}`).join('<br>')}</div>`;
        } else if (row.status === 'removed' && row.diff.removed.length) {
          diffHtml = `<div style="margin-top:6px;padding:6px 8px;border-radius:6px;background:#fef2f2;font-size:.74rem;color:#991b1b;">${row.diff.removed.map(l => `− ${escapeHtml(l)}`).join('<br>')}</div>`;
        }
        return `<div style="padding:10px 12px;border:1px solid var(--border);border-radius:8px;margin-top:8px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <strong style="font-size:.84rem;">Slide ${row.index}</strong>
            ${statusBadge(row.status)}
          </div>
          ${titleLine}
          ${diffHtml}
        </div>`;
      }).join('')
      : '<div style="padding:12px;color:var(--text-muted);">No slides to compare.</div>';

    card.innerHTML =
      '<div class="msppt-modal-header"><h2>Compare Decks</h2>' +
      '<button type="button" class="tool-btn msppt-button msppt-close" id="mspptCompareClose">Close</button></div>' +
      `<div style="font-size:.8rem;color:var(--text-secondary);margin-bottom:8px;">Comparing active deck (<strong>${activeSlides.length}</strong> slide${activeSlides.length === 1 ? '' : 's'}) against <strong>${escapeHtml(fileName || 'Selected Deck')}</strong> (<strong>${otherSlides.length}</strong> slide${otherSlides.length === 1 ? '' : 's'})</div>` +
      `<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px;font-size:.76rem;">` +
      `<span style="padding:4px 9px;border-radius:6px;background:#fef3c7;color:#92400e;">Modified: <strong>${modifiedCount}</strong></span>` +
      `<span style="padding:4px 9px;border-radius:6px;background:#dbeafe;color:#1e40af;">Added: <strong>${addedCount}</strong></span>` +
      `<span style="padding:4px 9px;border-radius:6px;background:#fee2e2;color:#991b1b;">Removed: <strong>${removedCount}</strong></span>` +
      `<span style="padding:4px 9px;border-radius:6px;background:#dcfce7;color:#166534;">Unchanged: <strong>${unchangedCount}</strong></span>` +
      `</div>` +
      `<div style="max-height:52vh;overflow:auto;padding-right:2px;">${rowsHtml}</div>` +
      '<div class="msppt-modal-actions"><button type="button" class="tool-btn msppt-button msppt-primary" id="mspptCompareDone">Done</button></div>';

    modal.appendChild(card);
    document.body.appendChild(modal);
    const close = () => modal.remove();
    $('mspptCompareClose').addEventListener('click', close);
    $('mspptCompareDone').addEventListener('click', close);
    modal.addEventListener('click', e => { if (e.target === modal) close(); });
    modal.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    $('mspptCompareClose').focus();
  }

  async function compareDecksWithFile(file) {
    if (!file) return null;
    try {
      let comparedSlides = [];
      if (/\.pptx$/i.test(file.name)) {
        const buf = await file.arrayBuffer();
        comparedSlides = await extractKaakithamPptxSlides(buf, file.name);
      } else {
        const raw = JSON.parse(await file.text());
        const list = Array.isArray(raw)
          ? raw
          : (Array.isArray(raw && raw.pages) ? raw.pages : (Array.isArray(raw && raw.slides) ? raw.slides : []));
        const slideOnly = list.some(isSlidePage) ? list.filter(isSlidePage) : list;
        comparedSlides = slideOnly.map((item, idx) => ({
          html: typeof item?.html === 'string' ? item.html : `<h1>${escapeHtml(item?.title || `Slide ${idx + 1}`)}</h1>`,
          boxes: Array.isArray(item?.boxes) ? item.boxes : [],
          isSlide: true
        }));
      }
      showDeckCompareModal(comparedSlides, file.name);
      return comparedSlides;
    } catch (err) {
      notify(`Could not compare deck: ${err && err.message ? err.message : 'invalid file'}`);
      return null;
    }
  }

  function openCompareDecksPicker() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.pptx,.ktdoc,.json';
    input.hidden = true;
    const cleanup = () => {
      if (input.parentNode) input.remove();
    };
    input.addEventListener('cancel', () => {
      cleanup();
    });
    input.addEventListener('change', async () => {
      const file = input.files && input.files[0];
      cleanup();
      if (!file) return;
      await compareDecksWithFile(file);
    });
    document.body.appendChild(input);
    input.click();
  }

  function buildReviewPanel() {
    const panel = panels.Review;
    if (!panel) return;
    const proof = group(panel, 'Proofing');
    button(proof, 'Check Slides', () => {
      const slides = Array.isArray(pages) ? pages.filter(isSlidePage) : [];
      if (!slides.length) return notify('No slides to check');
      let words = 0;
      let issues = 0;
      slides.forEach(s => {
        const tmp = document.createElement('div');
        tmp.innerHTML = s.html || '';
        const txt = (tmp.innerText || '').trim();
        const w = txt ? txt.split(/\s+/).length : 0;
        words += w;
        if (!txt || /click to add|untitled/i.test(txt)) issues++;
        if (/\b(\w+)\s+\1\b/i.test(txt)) issues++;
      });
      notify(`Checked ${slides.length} slides (${words} words) · ${issues ? issues + ' placeholder/repeat note(s)' : 'Looks clean!'}`);
    }, 'Check slides for word count, placeholders, and repeated words');

    button(proof, 'Slide Count & Words', () => {
      const slides = Array.isArray(pages) ? pages.filter(isSlidePage) : [];
      const words = slides.reduce((sum, s) => {
        const tmp = document.createElement('div');
        tmp.innerHTML = s.html || '';
        const txt = (tmp.innerText || '').trim();
        return sum + (txt ? txt.split(/\s+/).length : 0);
      }, 0);
      notify(`Deck: ${slides.length} slide${slides.length === 1 ? '' : 's'} · ${words} total words`);
    });

    const comments = group(panel, 'Comments');
    button(comments, 'New Comment', () => {
      const page = currentPage();
      if (!isSlidePage(page)) return notify('Select a slide first');
      const note = (prompt('Add slide comment:', 'Review this section') || '').trim();
      if (!note) return;
      if (!Array.isArray(page.boxes)) page.boxes = [];
      page.boxes.push({
        id: `msppt-cmt-${Date.now().toString(36)}`,
        kind: 'textbox',
        left: 24,
        top: 24,
        width: 210,
        height: 76,
        fill: '#fef3c7',
        border: '#f59e0b',
        html: `<p style="font-size:12px;color:#78350f;"><strong>Comment:</strong> ${escapeHtml(note)}</p>`,
        zIndex: 28
      });
      commitDocument(true);
      notify('Comment added to slide');
    });

    button(comments, 'Speaker Notes', () => {
      const notesInput = $('mspptNotesInput') || document.querySelector('[data-msppt-notes]');
      if (notesInput) {
        if (notesInput.hidden) {
          notesInput.hidden = false;
          const toggle = notesInput.closest('#mspptSpeakerNotes')?.querySelector('.msppt-notes-head button');
          if (toggle) {
            toggle.textContent = 'Collapse';
            toggle.setAttribute('aria-expanded', 'true');
          }
        }
        notesInput.focus();
        notesInput.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } else {
        notify('Speaker notes panel is below the slide');
      }
    });

    const cmp = group(panel, 'Compare');
    button(cmp, 'Compare Decks', openCompareDecksPicker, 'Compare active deck against a .pptx, .ktdoc, or .json deck');
  }

  function buildViewPanel() {
    const panel = panels.View;
    if (!panel) return;
    if (!document.getElementById('mspptViewGuidesStyle')) {
      const st = document.createElement('style');
      st.id = 'mspptViewGuidesStyle';
      st.textContent = [
        'body.msppt-view-grid #pagesWrapper .doc-page.ppt-slide::after{content:"";position:absolute;inset:0;pointer-events:none;z-index:22;background-image:linear-gradient(to right,rgba(79,70,229,0.14) 1px,transparent 1px),linear-gradient(to bottom,rgba(79,70,229,0.14) 1px,transparent 1px);background-size:24px 24px;}',
        'body.msppt-view-guides #pagesWrapper .doc-page.ppt-slide::before{content:"";position:absolute;inset:0;pointer-events:none;z-index:23;background:linear-gradient(to right,transparent calc(50% - 0.5px),rgba(234,88,12,0.55) 50%,transparent calc(50% + 0.5px)),linear-gradient(to bottom,transparent calc(50% - 0.5px),rgba(234,88,12,0.55) 50%,transparent calc(50% + 0.5px));}'
      ].join('');
      document.head.appendChild(st);
    }

    const views = group(panel, 'Presentation Views');
    button(views, 'Normal', () => {
      document.body.classList.remove('msppt-reading-view');
      if (typeof setViewMode === 'function') setViewMode('editor');
      notify('Normal view');
    });
    button(views, 'Slide Sorter', openSorter);
    button(views, 'Reading View', startFromCurrent);

    const showGrp = group(panel, 'Show');
    const gridBtn = button(showGrp, 'Gridlines', () => {
      const on = document.body.classList.toggle('msppt-view-grid');
      gridBtn.classList.toggle('active', on);
    }, 'Toggle 24px alignment gridlines on slides');
    const guideBtn = button(showGrp, 'Guides', () => {
      const on = document.body.classList.toggle('msppt-view-guides');
      guideBtn.classList.toggle('active', on);
    }, 'Toggle center alignment crosshairs on slides');

    const zoomGrp = group(panel, 'Zoom');
    button(zoomGrp, 'Fit to Window', () => {
      if (typeof fitZoomToPage === 'function') fitZoomToPage();
      else if (typeof fitZoomToStage === 'function') fitZoomToStage();
    });
    button(zoomGrp, '100%', () => { if (typeof setZoom === 'function') setZoom(1); });
    button(zoomGrp, 'Zoom +', () => { if (typeof changeZoom === 'function') changeZoom(0.1); });
    button(zoomGrp, 'Zoom −', () => { if (typeof changeZoom === 'function') changeZoom(-0.1); });
  }

  function applyTheme(theme, allSlides) {
    const target = currentPage();
    if (!isSlidePage(target)) return notify('Select a slide first');
    const slides = allSlides ? pages.filter(isSlidePage) : [target];
    slides.forEach(page => { page.theme = theme; });
    commitDocument(true);
    notify(allSlides ? 'Theme applied to all slides' : 'Slide theme updated');
  }

  function setBackground(background) {
    const page = currentPage();
    if (!isSlidePage(page)) return notify('Select a slide first');
    page.bgStyle = { ...background };
    commitDocument(true);
  }

  function readBackgroundFile(file) {
    if (!file.type || !file.type.startsWith('image/')) return notify('Choose an image file for the slide background');
    const reader = new FileReader();
    reader.onerror = () => notify('Could not read that background image');
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => notify('That image could not be decoded');
      image.onload = () => {
        const maxWidth = 1920;
        const maxHeight = 1440;
        const scale = Math.min(1, maxWidth / image.width, maxHeight / image.height);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext('2d');
        if (!context) return notify('Your browser could not process that background image');
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        setBackground({ type: 'image', dataUrl: canvas.toDataURL('image/jpeg', 0.84) });
      };
      image.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  }

  function toggleSlideSize() {
    if (!Array.isArray(pages)) return;
    const standard = !(currentPage() && currentPage().slideSize === 'standard');
    pages.filter(isSlidePage).forEach(page => { page.slideSize = standard ? 'standard' : 'wide'; });
    commitDocument(true);
    updateRibbonState();
    notify(standard ? 'All slides set to 4:3 Standard' : 'All slides set to 16:9 Widescreen');
  }

  function setTransition(value) {
    const page = currentPage();
    if (!isSlidePage(page)) return notify('Select a slide first');
    const valid = SLIDE_TRANSITIONS.some(([k]) => k === value) ? value : 'none';
    page.transition = valid;
    updateRibbonState();
    commitDocument(false);
    if (valid !== 'none') previewSlideTransition();
    else notify('Slide transition removed');
  }

  function setTransitionDuration(value, push) {
    const page = currentPage();
    if (!isSlidePage(page)) return;
    page.transitionDuration = Math.max(0.2, Math.min(2.0, Number(value) || 0.5));
    const output = $('mspptTransitionDurationValue');
    if (output) output.textContent = `${page.transitionDuration.toFixed(1)}s`;
    const sbSpeed = $('mspptSidebarTransSpeed');
    if (sbSpeed) sbSpeed.value = String(page.transitionDuration <= 0.35 ? 0.3 : (page.transitionDuration >= 0.85 ? 1 : 0.5));
    if (push) commitDocument(false);
    else if (typeof scheduleAutosave === 'function') scheduleAutosave();
  }

  function setSlideAdvanceAfter(seconds) {
    const page = currentPage();
    if (!isSlidePage(page)) return notify('Select a slide first');
    const secs = Number(seconds);
    page.advanceAfter = Number.isFinite(secs) && secs > 0 ? Math.min(120, Math.round(secs)) : 0;
    updateRibbonState();
    commitDocument(false);
    notify(page.advanceAfter > 0 ? `Auto-advance set to ${page.advanceAfter}s` : 'Manual slide advance restored');
  }

  function applyTransitionToAll() {
    if (!Array.isArray(pages)) return;
    const cur = currentPage();
    const value = (cur && cur.transition) || ($('mspptTransition') && $('mspptTransition').value) || 'none';
    const seconds = Math.max(0.2, Math.min(2.0, Number((cur && cur.transitionDuration) || ($('mspptTransitionDuration') && $('mspptTransitionDuration').value) || 0.5)));
    const adv = Number(cur && cur.advanceAfter) || 0;
    pages.filter(isSlidePage).forEach(page => {
      page.transition = value;
      page.transitionDuration = seconds;
      page.advanceAfter = adv;
    });
    commitDocument(false);
    notify('Transition applied to all slides');
  }

  function previewSlideTransition() {
    const page = currentPage();
    if (!isSlidePage(page)) return notify('Select a slide first');
    const card = Array.from(document.querySelectorAll('#pagesWrapper .doc-page'))[activePageIndex];
    if (!card) return notify('Open slide in Editor view first');
    if (!page.transition || page.transition === 'none') {
      return notify('Choose a transition effect first');
    }
    transitionSlide(card, page, true);
    notify(`Previewing ${page.transition} transition`);
  }

  function updateRibbonState() {
    const page = currentPage();
    const slideAnimVal = normalizeAnimName(page && page.animation);
    const staggerVal = !!(page && page.staggerBullets);
    const slideTransVal = page && SLIDE_TRANSITIONS.some(([k]) => k === page.transition) ? page.transition : 'none';
    const transDurVal = Math.max(0.2, Math.min(2.0, Number((page && page.transitionDuration) || 0.5)));
    const advVal = Math.max(0, Number((page && page.advanceAfter) || 0));
    const inSlide = typeof viewMode !== 'undefined' && viewMode === 'editor' && isSlidePage(page);

    const sbSection = $('mspptSidebarAnimSection');
    if (sbSection) sbSection.hidden = !inSlide;
    const sbSelect = $('mspptSidebarAnimSelect');
    if (sbSelect) sbSelect.value = slideAnimVal;
    const sbStagger = $('mspptSidebarStagger');
    if (sbStagger) sbStagger.checked = staggerVal;

    const sbTransSec = $('mspptSidebarTransSection');
    if (sbTransSec) sbTransSec.hidden = !inSlide;
    const sbShapesSec = $('mspptSidebarShapesSection');
    if (sbShapesSec) sbShapesSec.hidden = !inSlide;
    const sbTransSel = $('mspptSidebarTransSelect');
    if (sbTransSel) sbTransSel.value = slideTransVal;
    const sbSpeed = $('mspptSidebarTransSpeed');
    if (sbSpeed) sbSpeed.value = String(transDurVal <= 0.35 ? 0.3 : (transDurVal >= 0.85 ? 1 : 0.5));
    const sbAdv = $('mspptSidebarAdvance');
    if (sbAdv) sbAdv.value = advVal > 0 ? String(advVal) : '';

    if (!ribbon) return;
    const layout = $('mspptCurrentLayout');
    const transition = $('mspptTransition');
    const duration = $('mspptTransitionDuration');
    const advToggle = $('mspptAdvanceToggle');
    const advSecs = $('mspptAdvanceSeconds');
    const size = $('mspptSlideSize');
    const slideAnim = $('mspptSlideAnimation');
    const stagger = $('mspptStaggerBullets');
    if (layout) layout.value = page && page.slideLayout || 'content';
    if (transition) transition.value = slideTransVal;
    if (slideAnim) slideAnim.value = slideAnimVal;
    if (stagger) stagger.checked = staggerVal;
    if (duration) {
      duration.value = String(transDurVal);
      const output = $('mspptTransitionDurationValue');
      if (output) output.textContent = `${Number(duration.value).toFixed(1)}s`;
    }
    if (advToggle) advToggle.checked = advVal > 0;
    if (advSecs && advVal > 0) advSecs.value = String(advVal);
    const hideBtn = $('mspptHideSlideBtn');
    if (hideBtn) {
      const isHidden = !!(page && page.hiddenSlide);
      hideBtn.classList.toggle('active', isHidden);
      hideBtn.textContent = isHidden ? 'Unhide Slide' : 'Hide Slide';
    }
    const gridBtn = $('mspptGridToggle');
    if (gridBtn) gridBtn.classList.toggle('active', showGridlines);
    if (size) size.textContent = page && page.slideSize === 'standard' ? '4:3 Standard' : '16:9 Widescreen';
    document.querySelectorAll('.msppt-theme-choice').forEach(choice => {
      choice.classList.toggle('active', !!page && choice.dataset.theme === page.theme);
    });
    const bg = $('mspptBackgroundColor');
    if (bg && page && page.bgStyle && page.bgStyle.type === 'solid') bg.value = safeColor(page.bgStyle.color, '#ffffff');
  }

  function updateRibbonVisibility() {
    const page = currentPage();
    const editingSlide = typeof viewMode !== 'undefined' && viewMode === 'editor' && isSlidePage(page);
    const ribbonOpen = !!($('editRibbon') && $('editRibbon').classList.contains('open'));
    const prevActive = document.body.classList.contains('msppt-active');
    const prevHidden = ribbon ? ribbon.hidden : true;
    document.body.classList.toggle('msppt-active', editingSlide);
    if (ribbon) ribbon.hidden = !(editingSlide && ribbonOpen);
    updateRibbonState();
    const nextHidden = ribbon ? ribbon.hidden : true;
    if (prevActive !== editingSlide || prevHidden !== nextHidden) {
      document.dispatchEvent(new CustomEvent('kaakitham:modechange', {
        detail: { mspptActive: editingSlide, ribbonVisible: !nextHidden }
      }));
    }
  }

  function applyBackground(element, page) {
    if (!element || !page || !page.bgStyle) return;
    const background = page.bgStyle;
    if (background.type === 'solid') {
      element.style.background = safeColor(background.color, '#ffffff');
    } else if (background.type === 'gradient') {
      const from = safeColor(background.from, '#312e81');
      const to = safeColor(background.to, '#4f46e5');
      const angle = Math.max(0, Math.min(360, Number(background.angle) || 135));
      element.style.background = `linear-gradient(${angle}deg, ${from}, ${to})`;
    } else if (background.type === 'image' && /^data:image\//i.test(background.dataUrl || '')) {
      element.style.background = `center / cover no-repeat url("${background.dataUrl}")`;
    }
  }

  function applySlideStyles() {
    if (!Array.isArray(pages)) return;
    const master = getMasterConfig();
    const allCards = Array.from(document.querySelectorAll('#pagesWrapper .doc-page'));
    let slideCounter = 0;
    document.querySelectorAll('#pagesWrapper .doc-page.ppt-slide').forEach(card => {
      const pageIndex = allCards.indexOf(card);
      const page = pages[pageIndex];
      if (!page || !page.isSlide) return;
      slideCounter += 1;
      applyBackground(card, page);
      card.style.setProperty('--msppt-accent', master.accentColor);
      card.dataset.slideSize = page.slideSize === 'standard' ? 'standard' : 'wide';
      if (!card.querySelector('.msppt-guide-x')) {
        const vertical = document.createElement('div');
        vertical.className = 'msppt-guide-x';
        const horizontal = document.createElement('div');
        horizontal.className = 'msppt-guide-y';
        card.append(vertical, horizontal);
      }
      const darkThemes = ['midnight', 'indigo', 'emerald'];
      const isDark = darkThemes.includes(page.theme);
      let footerEl = card.querySelector('.msppt-master-footer');
      if (master.footerText || master.showSlideNumbers) {
        if (!footerEl) {
          footerEl = document.createElement('div');
          footerEl.className = 'msppt-master-footer';
          footerEl.contentEditable = 'false';
          card.appendChild(footerEl);
        }
        footerEl.style.color = isDark ? 'rgba(241,245,249,0.78)' : '#64748b';
        footerEl.style.borderTopColor = isDark ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.08)';
        const leftSpan = `<span class="msppt-master-footer-text">${escapeHtml(master.footerText)}</span>`;
        const rightSpan = master.showSlideNumbers ? `<span class="msppt-master-footer-num">${slideCounter}</span>` : '';
        footerEl.innerHTML = `${leftSpan}${rightSpan}`;
      } else if (footerEl) {
        footerEl.remove();
      }
      const boxElements = Array.from(card.querySelectorAll('.floating-box'));
      const boxes = Array.isArray(page.boxes) ? page.boxes : [];
      boxElements.forEach((element, boxIndex) => {
        const boxData = boxes[boxIndex];
        if (boxData) decorateBox(element, boxData, pageIndex);
      });
      card.querySelectorAll('[data-msppt-animation]:not([data-msppt-animation="none"])').forEach(element => {
        element.classList.add('msppt-animation-target');
      });
    });
  }

  function decorateBox(element, boxData, pageIndex) {
    if (!element || !boxData || !isSlidePage(pages[pageIndex])) return;
    element.dataset.mspptId = boxData.id || '';
    element.classList.add('msppt-object');
    if (Number.isFinite(Number(boxData.width))) element.style.width = `${Math.max(48, Number(boxData.width))}px`;
    if (Number.isFinite(Number(boxData.height))) element.style.height = `${Math.max(32, Number(boxData.height))}px`;
    if (boxData.zIndex !== undefined) element.style.zIndex = String(Number(boxData.zIndex) || 15);

    const content = element.querySelector('.floating-box-content');
    if (content && boxData.kind === 'chart' && boxData.chart) {
      content.innerHTML = renderChartSvg(boxData.chart);
      content.contentEditable = 'false';
      content.classList.add('msppt-chart-content');
    }
    if (content && boxData.kind === 'smartart' && boxData.smartart) {
      content.innerHTML = renderSmartArtSvg(boxData.smartart);
      content.contentEditable = 'false';
      content.classList.add('msppt-chart-content');
    }
    if (boxData.kind === 'shape') {
      element.classList.add('msppt-shape', `msppt-shape-${boxData.shapeType || 'rectangle'}`);
      const fill = safeColor(boxData.fill, '#eef2ff');
      const border = safeColor(boxData.border, '#4f46e5');
      const vectorBacked = boxData.shapeType === 'merged' || isVectorOnlyShape(boxData.shapeType);
      if (vectorBacked) {
        element.style.background = 'transparent';
        element.style.border = '0';
        element.style.borderRadius = '0';
        element.style.boxShadow = 'none';
        const svgMarkup = boxData.shapeType === 'merged' && boxData.mergedSvg
          ? boxData.mergedSvg
          : renderVectorShapeSvg(boxData);
        let backdrop = element.querySelector('.msppt-vector-bg');
        if (!backdrop) {
          backdrop = document.createElement('div');
          backdrop.className = 'msppt-vector-bg';
          element.insertBefore(backdrop, element.firstChild);
        }
        backdrop.innerHTML = svgMarkup;
      } else {
        element.style.background = boxData.shapeType === 'divider' ? 'transparent' : fill;
        element.style.border = boxData.shapeType === 'divider' ? '0' : `1.5px solid ${border}`;
        element.style.borderRadius = boxData.shapeType === 'circle' ? '50%' : (boxData.shapeType === 'rounded-card' || boxData.shapeType === 'callout' ? '16px' : '3px');
        if (boxData.shapeType === 'arrow-right') element.style.clipPath = 'polygon(0 18%, 70% 18%, 70% 0, 100% 50%, 70% 100%, 70% 82%, 0 82%)';
      }
      if (content) {
        content.style.position = 'relative';
        content.style.zIndex = '2';
        content.style.display = 'grid';
        content.style.placeItems = 'center';
        content.style.width = '100%';
        content.style.height = 'calc(100% - 14px)';
        content.style.minWidth = '0';
        content.style.textAlign = 'center';
        content.style.color = safeColor(boxData.textColor, '#0f172a');
        content.contentEditable = boxData.shapeType === 'divider' ? 'false' : 'true';
        if (boxData.shapeType === 'divider') content.innerHTML = '';
      }
    }
    if (boxData.animation && boxData.animation !== 'none') {
      element.dataset.mspptAnimation = boxData.animation;
      element.dataset.mspptOrder = String(boxData.animationOrder || 1);
      element.classList.add('msppt-animation-target');
    }
    if (!element.querySelector('.msppt-resize-handle')) {
      const resize = document.createElement('button');
      resize.type = 'button';
      resize.className = 'msppt-resize-handle';
      resize.setAttribute('aria-label', 'Resize slide object');
      resize.title = 'Drag to resize';
      resize.addEventListener('pointerdown', event => beginResize(event, element, boxData));
      element.appendChild(resize);
    }
  }

  function beginResize(event, element, boxData) {
    event.preventDefault();
    event.stopPropagation();
    const scale = typeof zoom === 'number' && zoom > 0 ? zoom : 1;
    const startX = event.clientX;
    const startY = event.clientY;
    const startWidth = element.offsetWidth;
    const startHeight = element.offsetHeight;
    const onMove = moveEvent => {
      boxData.width = Math.max(48, Math.round(startWidth + (moveEvent.clientX - startX) / scale));
      boxData.height = Math.max(32, Math.round(startHeight + (moveEvent.clientY - startY) / scale));
      element.style.width = `${boxData.width}px`;
      element.style.height = `${boxData.height}px`;
      if (boxData.shapeType === 'circle') element.style.height = element.style.width;
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      pushHistorySnapshot();
      if (typeof scheduleAutosave === 'function') scheduleAutosave();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp, { once: true });
  }

  function isVectorOnlyShape(type) {
    return ['semi-circle', 'triangle', 'diamond', 'pentagon', 'hexagon', 'star', 'plus'].includes(type);
  }

  function shapePathAt(type, x, y, w, h) {
    const r = x + w;
    const b = y + h;
    const cx = x + w / 2;
    const cy = y + h / 2;
    switch (type) {
      case 'circle':
      case 'oval':
      case 'ellipse': {
        const rx = w / 2;
        const ry = h / 2;
        return `M ${cx} ${y} A ${rx} ${ry} 0 1 0 ${cx} ${b} A ${rx} ${ry} 0 1 0 ${cx} ${y} Z`;
      }
      case 'semi-circle': {
        const rx = w / 2;
        const ry = h;
        return `M ${x} ${b} A ${rx} ${ry} 0 0 1 ${r} ${b} Z`;
      }
      case 'rounded-card':
      case 'roundrect':
      case 'rounded-rect':
      case 'callout': {
        const rad = Math.min(18, w * 0.16, h * 0.2);
        return `M ${x + rad} ${y} H ${r - rad} Q ${r} ${y} ${r} ${y + rad} V ${b - rad} Q ${r} ${b} ${r - rad} ${b} H ${x + rad} Q ${x} ${b} ${x} ${b - rad} V ${y + rad} Q ${x} ${y} ${x + rad} ${y} Z`;
      }
      case 'triangle':
        return `M ${cx} ${y} L ${r} ${b} L ${x} ${b} Z`;
      case 'diamond':
        return `M ${cx} ${y} L ${r} ${cy} L ${cx} ${b} L ${x} ${cy} Z`;
      case 'pentagon':
        return `M ${cx} ${y} L ${r} ${y + h * 0.38} L ${x + w * 0.81} ${b} L ${x + w * 0.19} ${b} L ${x} ${y + h * 0.38} Z`;
      case 'hexagon':
        return `M ${x + w * 0.25} ${y} L ${x + w * 0.75} ${y} L ${r} ${cy} L ${x + w * 0.75} ${b} L ${x + w * 0.25} ${b} L ${x} ${cy} Z`;
      case 'star': {
        const pts = [];
        for (let i = 0; i < 10; i++) {
          const ang = -Math.PI / 2 + (i * Math.PI) / 5;
          const radX = i % 2 === 0 ? w * 0.5 : w * 0.21;
          const radY = i % 2 === 0 ? h * 0.5 : h * 0.21;
          pts.push(`${i === 0 ? 'M' : 'L'} ${(cx + Math.cos(ang) * radX).toFixed(2)} ${(cy + Math.sin(ang) * radY).toFixed(2)}`);
        }
        return `${pts.join(' ')} Z`;
      }
      case 'plus': {
        const t1 = x + w * 0.34;
        const t2 = x + w * 0.66;
        const v1 = y + h * 0.34;
        const v2 = y + h * 0.66;
        return `M ${t1} ${y} H ${t2} V ${v1} H ${r} V ${v2} H ${t2} V ${b} H ${t1} V ${v2} H ${x} V ${v1} H ${t1} Z`;
      }
      case 'arrow-right':
      case 'rarrow':
        return `M ${x} ${y + h * 0.2} H ${x + w * 0.68} V ${y} L ${r} ${cy} L ${x + w * 0.68} ${b} V ${y + h * 0.8} H ${x} Z`;
      case 'arrow-left':
      case 'larrow':
        return `M ${r} ${y + h * 0.2} H ${x + w * 0.32} V ${y} L ${x} ${cy} L ${x + w * 0.32} ${b} V ${y + h * 0.8} H ${r} Z`;
      case 'arrow-down':
      case 'darrow':
        return `M ${x + w * 0.2} ${y} H ${x + w * 0.8} V ${y + h * 0.62} H ${r} L ${cx} ${b} L ${x} ${y + h * 0.62} H ${x + w * 0.2} Z`;
      case 'arrow-up':
      case 'uarrow':
        return `M ${x + w * 0.2} ${b} H ${x + w * 0.8} V ${y + h * 0.38} H ${r} L ${cx} ${y} L ${x} ${y + h * 0.38} H ${x + w * 0.2} Z`;
      case 'chevron':
        return `M ${x} ${y} H ${x + w * 0.72} L ${r} ${cy} L ${x + w * 0.72} ${b} H ${x} L ${x + w * 0.28} ${cy} Z`;
      case 'parallelogram':
        return `M ${x + w * 0.2} ${y} H ${r} L ${x + w * 0.8} ${b} H ${x} Z`;
      case 'trapezoid':
        return `M ${x + w * 0.18} ${y} H ${x + w * 0.82} L ${r} ${b} H ${x} Z`;
      default:
        return `M ${x} ${y} H ${r} V ${b} H ${x} Z`;
    }
  }

  function renderVectorShapeSvg(boxData) {
    const w = Math.max(48, Number(boxData.width) || 180);
    const h = Math.max(32, Number(boxData.height) || 116);
    const fill = safeColor(boxData.fill, '#eef2ff');
    const border = safeColor(boxData.border, '#4f46e5');
    const d = shapePathAt(boxData.shapeType, 2, 2, w - 4, h - 4);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="none"><path d="${d}" fill="${fill}" stroke="${border}" stroke-width="2" stroke-linejoin="round"/></svg>`;
  }

  function resolveBoxRelPaths(box, minX, minY) {
    const bx = (Number(box.left) || 0) - minX;
    const by = (Number(box.top) || 0) - minY;
    const bw = Math.max(24, Number(box.width) || 160);
    const bh = Math.max(20, Number(box.height) || 100);
    if (box.shapeType === 'merged' && Array.isArray(box.rawPaths) && box.rawPaths.length) {
      const sx = bw / Math.max(1, box.origW || bw);
      const sy = bh / Math.max(1, box.origH || bh);
      return box.rawPaths.map(item => ({
        d: item.d,
        tx: bx,
        ty: by,
        sx,
        sy
      }));
    }
    return [{ d: shapePathAt(box.shapeType || 'rectangle', bx, by, bw, bh), tx: 0, ty: 0, sx: 1, sy: 1 }];
  }

  function pathNodeMarkup(item) {
    const tf = (item.tx || item.ty || item.sx !== 1 || item.sy !== 1)
      ? ` transform="translate(${item.tx.toFixed(2)},${item.ty.toFixed(2)}) scale(${item.sx.toFixed(4)},${item.sy.toFixed(4)})"`
      : '';
    return `<path d="${item.d}"${tf}/>`;
  }

  function buildBooleanMergedSvg(op, itemsA, itemsB, spanW, spanH, fill, border, uid) {
    const allItems = [...itemsA, ...itemsB];
    if (op === 'union') {
      const nodes = allItems.map(pathNodeMarkup).join('');
      return (
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${spanW} ${spanH}" width="100%" height="100%">` +
        `<g fill="${border}" stroke="${border}" stroke-width="4" stroke-linejoin="round">${nodes}</g>` +
        `<g fill="${fill}" stroke="none">${nodes}</g>` +
        `</svg>`
      );
    }
    if (op === 'combine') {
      const nodes = allItems.map(pathNodeMarkup).join('');
      return (
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${spanW} ${spanH}" width="100%" height="100%">` +
        `<g fill="${fill}" fill-rule="evenodd" stroke="${border}" stroke-width="2" stroke-linejoin="round">${nodes}</g>` +
        `</svg>`
      );
    }
    if (op === 'intersect') {
      const clipNodes = itemsB.map(pathNodeMarkup).join('');
      const baseNodes = itemsA.map(pathNodeMarkup).join('');
      return (
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${spanW} ${spanH}" width="100%" height="100%">` +
        `<defs><clipPath id="mc-${uid}">${clipNodes}</clipPath></defs>` +
        `<g clip-path="url(#mc-${uid})" fill="${fill}" stroke="${border}" stroke-width="2" stroke-linejoin="round">${baseNodes}</g>` +
        `</svg>`
      );
    }
    /* subtract: A minus B */
    const holeNodes = itemsB.map(pathNodeMarkup).join('');
    const baseNodes = itemsA.map(pathNodeMarkup).join('');
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${spanW} ${spanH}" width="100%" height="100%">` +
      `<defs><mask id="mm-${uid}"><rect x="0" y="0" width="${spanW}" height="${spanH}" fill="#ffffff"/>` +
      `<g fill="#000000">${holeNodes}</g></mask></defs>` +
      `<g mask="url(#mm-${uid})" fill="${fill}" stroke="${border}" stroke-width="2" stroke-linejoin="round">${baseNodes}</g>` +
      `</svg>`
    );
  }

  function selectAllSlideShapes() {
    const page = currentPage();
    if (!isSlidePage(page) || !Array.isArray(page.boxes)) return notify('No shapes on this slide');
    const shapeBoxes = page.boxes.filter(b => b && b.kind === 'shape' && b.shapeType !== 'divider');
    if (shapeBoxes.length < 2) return notify('Insert at least 2 shapes on this slide to merge');
    document.querySelectorAll('.msppt-object-selected').forEach(el => el.classList.remove('msppt-object-selected'));
    selectedBoxes = [];
    shapeBoxes.forEach(b => {
      const el = document.querySelector(`.msppt-object[data-msppt-id="${b.id}"]`);
      if (el) {
        el.classList.add('msppt-object-selected');
        selectedBoxes.push({ element: el, boxData: b });
      }
    });
    if (selectedBoxes.length) selectedObject = selectedBoxes[0];
    notify(`${selectedBoxes.length} shapes selected — pick Union, Combine, Fragment, Intersect, or Subtract`);
  }

  function drawBoxMaskToCanvas(box, minX, minY, spanW, spanH, scale) {
    const c = document.createElement('canvas');
    c.width = Math.max(2, Math.round(spanW * scale));
    c.height = Math.max(2, Math.round(spanH * scale));
    const ctx = c.getContext('2d');
    const bx = (Number(box.left) || 0) - minX;
    const by = (Number(box.top) || 0) - minY;
    const bw = Math.max(24, Number(box.width) || 160);
    const bh = Math.max(20, Number(box.height) || 100);

    // If box is already a merged raster shape, draw its exact silhouette (supports chained merges!)
    if (box.shapeType === 'merged' && box.maskDataUrl) {
      return new Promise(resolve => {
        const img = new Image();
        img.onload = () => {
          ctx.drawImage(img, bx * scale, by * scale, bw * scale, bh * scale);
          resolve(c);
        };
        img.onerror = () => resolve(c);
        img.src = box.maskDataUrl;
      });
    }

    // Standard vector shape (or legacy merged box with rawPaths)
    ctx.save();
    ctx.scale(scale, scale);
    ctx.fillStyle = '#000000';
    const items = resolveBoxRelPaths(box, minX, minY);
    items.forEach(item => {
      ctx.save();
      if (item.tx || item.ty) ctx.translate(item.tx, item.ty);
      if (item.sx !== 1 || item.sy !== 1) ctx.scale(item.sx, item.sy);
      try {
        const p2d = new Path2D(item.d);
        ctx.fill(p2d, 'evenodd');
      } catch (_) {}
      ctx.restore();
    });
    ctx.restore();
    return Promise.resolve(c);
  }

  function trimMaskBounds(canvas) {
    const w = canvas.width;
    const h = canvas.height;
    const data = canvas.getContext('2d').getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) {
      const row = y * w * 4;
      for (let x = 0; x < w; x++) {
        if (data[row + x * 4 + 3] > 16) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    if (x1 < x0 || y1 < y0) return null;
    return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }

  function composeStyledShapeCanvas(maskCanvas, fill, border, scale) {
    const bounds = trimMaskBounds(maskCanvas);
    if (!bounds) return null;
    const pad = Math.ceil(3 * scale);
    const outW = bounds.w + pad * 2;
    const outH = bounds.h + pad * 2;

    // Crop tight mask silhouette for chained merges
    const croppedMask = document.createElement('canvas');
    croppedMask.width = outW;
    croppedMask.height = outH;
    croppedMask.getContext('2d').drawImage(maskCanvas, bounds.x, bounds.y, bounds.w, bounds.h, pad, pad, bounds.w, bounds.h);

    // Build filled layer
    const fillLayer = document.createElement('canvas');
    fillLayer.width = outW;
    fillLayer.height = outH;
    const fCtx = fillLayer.getContext('2d');
    fCtx.drawImage(croppedMask, 0, 0);
    fCtx.globalCompositeOperation = 'source-in';
    fCtx.fillStyle = fill;
    fCtx.fillRect(0, 0, outW, outH);

    // Build crisp outer border layer using 8-direction alpha dilation
    const borderLayer = document.createElement('canvas');
    borderLayer.width = outW;
    borderLayer.height = outH;
    const bCtx = borderLayer.getContext('2d');
    const bw = Math.max(1, Math.round(2 * scale));
    const dirs = [
      [-bw, 0], [bw, 0], [0, -bw], [0, bw],
      [-bw, -bw], [bw, -bw], [-bw, bw], [bw, bw]
    ];
    dirs.forEach(([dx, dy]) => bCtx.drawImage(croppedMask, dx, dy));
    bCtx.globalCompositeOperation = 'source-in';
    bCtx.fillStyle = border;
    bCtx.fillRect(0, 0, outW, outH);

    const finalCanvas = document.createElement('canvas');
    finalCanvas.width = outW;
    finalCanvas.height = outH;
    const outCtx = finalCanvas.getContext('2d');
    outCtx.drawImage(borderLayer, 0, 0);
    outCtx.drawImage(fillLayer, 0, 0);

    const dataUrl = finalCanvas.toDataURL('image/png');
    const maskDataUrl = croppedMask.toDataURL('image/png');
    const cssW = Math.max(16, Math.round(outW / scale));
    const cssH = Math.max(16, Math.round(outH / scale));
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cssW} ${cssH}" width="100%" height="100%" preserveAspectRatio="none">` +
      `<image href="${dataUrl}" x="0" y="0" width="${cssW}" height="${cssH}" preserveAspectRatio="none"/>` +
      `</svg>`;
    return {
      svg,
      maskDataUrl,
      leftOffset: (bounds.x - pad) / scale,
      topOffset: (bounds.y - pad) / scale,
      width: cssW,
      height: cssH
    };
  }

  function applyCanvasOp(op, masks) {
    const w = masks[0].width;
    const h = masks[0].height;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (op === 'union') {
      ctx.globalCompositeOperation = 'source-over';
      masks.forEach(m => ctx.drawImage(m, 0, 0));
    } else if (op === 'combine') {
      ctx.drawImage(masks[0], 0, 0);
      ctx.globalCompositeOperation = 'xor';
      masks.slice(1).forEach(m => ctx.drawImage(m, 0, 0));
    } else if (op === 'intersect') {
      ctx.drawImage(masks[0], 0, 0);
      ctx.globalCompositeOperation = 'destination-in';
      masks.slice(1).forEach(m => ctx.drawImage(m, 0, 0));
    } else {
      /* subtract: A minus union(B, C, ...) */
      ctx.drawImage(masks[0], 0, 0);
      ctx.globalCompositeOperation = 'destination-out';
      masks.slice(1).forEach(m => ctx.drawImage(m, 0, 0));
    }
    return c;
  }

  async function mergeSelectedShapes(op) {
    const page = currentPage();
    if (!isSlidePage(page) || !Array.isArray(page.boxes)) return notify('Select a slide first');
    const targets = selectedBoxes.filter(item => item && item.boxData && item.boxData.kind === 'shape' && item.boxData.shapeType !== 'divider');
    if (targets.length < 2) {
      return notify('Shift+Click at least 2 shapes (or click Select All Shapes) first');
    }
    const boxes = targets.map(t => t.boxData);
    const minX = Math.min(...boxes.map(b => Number(b.left) || 0));
    const minY = Math.min(...boxes.map(b => Number(b.top) || 0));
    const maxX = Math.max(...boxes.map(b => (Number(b.left) || 0) + (Number(b.width) || 160)));
    const maxY = Math.max(...boxes.map(b => (Number(b.top) || 0) + (Number(b.height) || 100)));
    const spanW = Math.max(48, Math.round(maxX - minX));
    const spanH = Math.max(32, Math.round(maxY - minY));
    const scale = 2;

    const first = boxes[0];
    const fill = safeColor(first.fill, '#eef2ff');
    const border = safeColor(first.border, '#4f46e5');
    const masks = await Promise.all(boxes.map(b => drawBoxMaskToCanvas(b, minX, minY, spanW, spanH, scale)));

    const makeMergedBox = (composed, labelText, zIdx, fillClr, borderClr, extraOffset = 0) => ({
      id: `msppt-merged-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      kind: 'shape',
      shapeType: 'merged',
      mergeOp: op,
      mergedSvg: composed.svg,
      maskDataUrl: composed.maskDataUrl,
      origW: composed.width,
      origH: composed.height,
      left: Math.round(minX + composed.leftOffset + extraOffset),
      top: Math.round(minY + composed.topOffset + extraOffset),
      width: composed.width,
      height: composed.height,
      fill: fillClr,
      border: borderClr,
      textColor: first.textColor || '#0f172a',
      html: labelText ? `<p>${escapeHtml(labelText)}</p>` : '',
      zIndex: zIdx
    });

    const baseZ = Math.max(...boxes.map(b => Number(b.zIndex) || 16));
    const created = [];

    if (op === 'fragment') {
      const mA = applyCanvasOp('subtract', masks);
      const mBoth = applyCanvasOp('intersect', masks.slice(0, 2));
      const mB = applyCanvasOp('subtract', [masks[1], masks[0]]);
      const cA = composeStyledShapeCanvas(mA, fill, border, scale);
      const cBoth = composeStyledShapeCanvas(mBoth, '#ddd6fe', border, scale);
      const cB = composeStyledShapeCanvas(mB, safeColor(boxes[1]?.fill, '#e0f2fe'), safeColor(boxes[1]?.border, '#0284c7'), scale);
      if (cA) created.push(makeMergedBox(cA, '', baseZ, fill, border, 0));
      if (cBoth) created.push(makeMergedBox(cBoth, '', baseZ + 1, '#ddd6fe', border, 4));
      if (cB) created.push(makeMergedBox(cB, '', baseZ + 2, safeColor(boxes[1]?.fill, '#e0f2fe'), safeColor(boxes[1]?.border, '#0284c7'), 8));
    } else {
      const resultMask = applyCanvasOp(op, masks);
      const composed = composeStyledShapeCanvas(resultMask, fill, border, scale);
      if (!composed) {
        return notify(op === 'intersect'
          ? 'Selected shapes do not overlap — move them together and try Intersect again'
          : 'Merge result is empty (shapes completely cancelled out)');
      }
      created.push(makeMergedBox(composed, boxTextContent(first.html), baseZ, fill, border, 0));
    }

    if (!created.length) {
      return notify('No overlapping region found to merge');
    }

    boxes.forEach(b => {
      const idx = page.boxes.indexOf(b);
      if (idx >= 0) page.boxes.splice(idx, 1);
    });
    created.forEach(c => page.boxes.push(c));
    selectedBoxes = [];
    selectedObject = null;
    if (mergePopover) mergePopover.hidden = true;
    commitDocument(true);
    if (created[0]) selectBoxById(created[0].id);
    notify(`Merged ${boxes.length} shapes (${op})`);
  }

  function boxTextContent(html) {
    const tmp = document.createElement('div');
    tmp.innerHTML = html || '';
    return (tmp.textContent || '').trim();
  }

  function insertShape(type, fill, border, text) {
    const page = currentPage();
    if (!isSlidePage(page)) return notify('Select a slide first');
    if (!Array.isArray(page.boxes)) page.boxes = [];
    const dimensions = slideDimensions(page);
    const count = page.boxes.length;
    const squareTypes = ['circle', 'diamond', 'star', 'plus'];
    const size = squareTypes.includes(type)
      ? { width: 132, height: 132 }
      : (type === 'semi-circle'
        ? { width: 180, height: 96 }
        : (type === 'divider' ? { width: 300, height: 12 } : { width: 220, height: 116 }));
    const boxData = {
      id: `msppt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'shape',
      shapeType: type,
      left: Math.max(24, Math.round((dimensions.width - size.width) / 2 + (count % 4) * 18)),
      top: Math.max(24, Math.round((dimensions.height - size.height) / 2 + (count % 4) * 18)),
      width: size.width,
      height: size.height,
      fill: safeColor(fill, '#eef2ff'),
      border: safeColor(border, '#4f46e5'),
      textColor: '#0f172a',
      html: type === 'divider' ? '' : `<p>${escapeHtml(text || 'Text')}</p>`,
      zIndex: 16 + count
    };
    page.boxes.push(boxData);
    shapePopover.hidden = true;
    commitDocument(true);
    selectBoxById(boxData.id);
    notify(`${SHAPES.find(item => item[0] === type)?.[1] || 'Shape'} inserted`);
  }

  function selectBoxById(id) {
    const element = document.querySelector(`.msppt-object[data-msppt-id="${id}"]`);
    if (!element) return;
    selectObject(element, false);
  }

  function selectObject(element, additive) {
    if (!additive) {
      document.querySelectorAll('.msppt-object-selected').forEach(item => item.classList.remove('msppt-object-selected'));
      selectedBoxes = [];
      selectedObject = null;
    }
    if (!element) return;
    const box = element.closest('.floating-box');
    const target = box || element;
    const id = target.dataset.mspptId;
    const data = id && currentPage() && Array.isArray(currentPage().boxes)
      ? currentPage().boxes.find(item => item.id === id)
      : null;
    if (additive && data && selectedBoxes.some(item => item.boxData === data)) {
      target.classList.remove('msppt-object-selected');
      selectedBoxes = selectedBoxes.filter(item => item.boxData !== data);
      selectedObject = selectedBoxes[selectedBoxes.length - 1] || null;
      return;
    }
    target.classList.add('msppt-object-selected');
    const entry = { element: target, boxData: data || null };
    if (data) selectedBoxes.push(entry);
    selectedObject = entry;
    const animation = $('mspptAnimation');
    const order = $('mspptAnimationOrder');
    if (animation) {
      const normalized = normalizeAnimName(data && data.animation || target.dataset.mspptAnimation);
      animation.value = normalized === 'none' ? 'fade-in' : normalized;
    }
    if (order) order.value = String(data && data.animationOrder || target.dataset.mspptOrder || 1);
  }

  function bindSelection() {
    const wrapper = $('pagesWrapper');
    if (!wrapper) return;
    wrapper.addEventListener('click', event => {
      if (!document.body.classList.contains('msppt-active')) return;
      const card = event.target.closest('.doc-page.ppt-slide');
      if (!card) return;
      const object = event.target.closest('.floating-box') || event.target.closest('.page-editable h1,.page-editable h2,.page-editable h3,.page-editable p,.page-editable li,.page-editable img,.page-editable table');
      if (object) selectObject(object, !!(event.shiftKey || event.ctrlKey || event.metaKey));
    });
    wrapper.addEventListener('mousedown', event => {
      if (!document.body.classList.contains('msppt-active')) return;
      if ((event.shiftKey || event.ctrlKey || event.metaKey) && event.target.closest('.floating-box')) {
        event.preventDefault();
      }
      const handle = event.target.closest('.floating-box-handle');
      if (!handle) return;
      selectedDragBox = handle.closest('.floating-box');
    });
    window.addEventListener('mousemove', updateAlignmentGuides);
    window.addEventListener('mouseup', finishBoxDrag);
    wrapper.addEventListener('input', event => {
      if (!document.body.classList.contains('msppt-active')) return;
      const target = event.target.closest('.page-editable');
      if (target) target.querySelectorAll('[data-msppt-animation]').forEach(item => item.classList.add('msppt-animation-target'));
    });
  }

  function updateAlignmentGuides() {
    if (!selectedDragBox || !selectedDragBox.isConnected) return;
    const card = selectedDragBox.closest('.doc-page');
    if (!card) return;
    const rect = card.getBoundingClientRect();
    const boxRect = selectedDragBox.getBoundingClientRect();
    const nearX = Math.abs((boxRect.left + boxRect.width / 2) - (rect.left + rect.width / 2)) < 12;
    const nearY = Math.abs((boxRect.top + boxRect.height / 2) - (rect.top + rect.height / 2)) < 12;
    card.classList.toggle('msppt-guide-center-x', nearX);
    card.classList.toggle('msppt-guide-center-y', nearY);
  }

  function finishBoxDrag() {
    if (!selectedDragBox) return;
    const box = selectedDragBox;
    const pageIndex = Number(box.closest('.doc-page') && Array.from(document.querySelectorAll('#pagesWrapper .doc-page')).indexOf(box.closest('.doc-page')));
    const id = box.dataset.mspptId;
    const page = pages[pageIndex];
    const data = page && Array.isArray(page.boxes) ? page.boxes.find(item => item.id === id) : null;
    if (data) {
      data.left = box.offsetLeft;
      data.top = box.offsetTop;
      pushHistorySnapshot();
      if (typeof scheduleAutosave === 'function') scheduleAutosave();
    }
    const card = box.closest('.doc-page');
    if (card) card.classList.remove('msppt-guide-center-x', 'msppt-guide-center-y');
    selectedDragBox = null;
  }

  function changeZOrder(direction) {
    if (!selectedObject || !selectedObject.element || !selectedObject.element.isConnected) return notify('Select a slide object first');
    const element = selectedObject.element;
    const current = Number(element.style.zIndex || (selectedObject.boxData && selectedObject.boxData.zIndex) || 15);
    const next = Math.max(1, current + direction);
    element.style.zIndex = String(next);
    if (selectedObject.boxData) selectedObject.boxData.zIndex = next;
    else {
      element.style.position = 'relative';
      element.dataset.mspptZ = String(next);
      element.style.zIndex = String(next);
      const editor = element.closest('.page-editable');
      if (editor) editor.dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (typeof scheduleAutosave === 'function') scheduleAutosave();
  }

  function alignSelected(axis) {
    if (!selectedObject || !selectedObject.element || !selectedObject.element.isConnected) return notify('Select a slide object first');
    const element = selectedObject.element;
    const card = element.closest('.doc-page');
    if (!card) return;
    if (selectedObject.boxData) {
      const dimensions = slideDimensions(currentPage());
      const box = selectedObject.boxData;
      const w = element.offsetWidth || box.width || 160;
      const h = element.offsetHeight || box.height || 80;
      const margin = 24;
      if (axis === 'left') box.left = margin;
      else if (axis === 'right') box.left = Math.max(margin, dimensions.width - w - margin);
      else if (axis === 'horizontal') box.left = Math.round((dimensions.width - w) / 2);
      else if (axis === 'top') box.top = margin;
      else if (axis === 'bottom') box.top = Math.max(margin, dimensions.height - h - margin);
      else if (axis === 'vertical') box.top = Math.round((dimensions.height - h) / 2);
      element.style.left = `${box.left}px`;
      element.style.top = `${box.top}px`;
      pushHistorySnapshot();
      if (typeof scheduleAutosave === 'function') scheduleAutosave();
      return;
    }
    element.style.position = 'relative';
    element.style.display = 'block';
    if (axis === 'horizontal') {
      element.style.marginLeft = 'auto';
      element.style.marginRight = 'auto';
    } else if (axis === 'left' || axis === 'right') {
      element.style.textAlign = axis;
    } else if (axis === 'vertical') {
      element.style.transform = 'translateY(50%)';
    }
    const editor = element.closest('.page-editable');
    if (editor) editor.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function duplicateActiveSlide() {
    if (!Array.isArray(pages) || !isSlidePage(currentPage())) return notify('Select a slide first');
    if (typeof duplicatePage === 'function') {
      duplicatePage(activePageIndex);
      notify('Slide duplicated');
    }
  }

  function deleteActiveSlide() {
    if (!Array.isArray(pages) || !isSlidePage(currentPage())) return notify('Select a slide first');
    if (pages.filter(isSlidePage).length <= 1) return notify('Presentation must keep at least 1 slide');
    if (typeof deletePage === 'function') {
      deletePage(activePageIndex);
      notify('Slide deleted');
    }
  }

  function insertFloatingTextBox() {
    const page = currentPage();
    if (!isSlidePage(page)) return notify('Select a slide first');
    if (!Array.isArray(page.boxes)) page.boxes = [];
    const dimensions = slideDimensions(page);
    const offset = (page.boxes.length % 5) * 18;
    const boxData = {
      id: `msppt-box-${Date.now().toString(36)}`,
      kind: 'textbox',
      left: Math.round((dimensions.width - 280) / 2) + offset,
      top: Math.round((dimensions.height - 96) / 2) + offset,
      width: 280,
      height: 96,
      html: '<p>Double-click or edit text</p>',
      zIndex: 25 + page.boxes.length
    };
    page.boxes.push(boxData);
    commitDocument(true);
    selectBoxById(boxData.id);
    notify('Text box inserted');
  }

  function readSlidePictureFile(file) {
    if (!file || !file.type || !file.type.startsWith('image/')) return notify('Select an image file');
    const reader = new FileReader();
    reader.onload = () => {
      const page = currentPage();
      if (!isSlidePage(page)) return;
      const editor = document.querySelectorAll('#pagesWrapper .page-editable')[activePageIndex];
      if (!editor) return notify('Open slide in Editor view first');
      const img = document.createElement('img');
      img.src = String(reader.result || '');
      img.alt = file.name || 'Slide picture';
      img.style.maxWidth = '420px';
      img.style.maxHeight = '280px';
      img.style.borderRadius = '8px';
      img.style.margin = '8px auto';
      img.style.display = 'block';
      editor.appendChild(img);
      page.html = editor.innerHTML;
      commitDocument(false);
      notify('Picture inserted onto slide');
    };
    reader.onerror = () => notify('Could not read image file');
    reader.readAsDataURL(file);
  }

  function duplicateSelectedObject() {
    const page = currentPage();
    if (!isSlidePage(page) || !selectedObject || !selectedObject.boxData) {
      return notify('Select a floating shape, chart, SmartArt, or text box first');
    }
    const copy = {
      ...selectedObject.boxData,
      id: `msppt-copy-${Date.now().toString(36)}`,
      left: (Number(selectedObject.boxData.left) || 40) + 22,
      top: (Number(selectedObject.boxData.top) || 40) + 22,
      zIndex: (Number(selectedObject.boxData.zIndex) || 20) + 1
    };
    if (copy.chart) copy.chart = JSON.parse(JSON.stringify(copy.chart));
    if (copy.smartart) copy.smartart = JSON.parse(JSON.stringify(copy.smartart));
    page.boxes.push(copy);
    commitDocument(true);
    selectBoxById(copy.id);
    notify('Slide object duplicated');
  }

  function deleteSelectedObject() {
    const page = currentPage();
    if (!isSlidePage(page) || !selectedObject) return notify('Select a slide object first');
    if (selectedObject.boxData && Array.isArray(page.boxes)) {
      const idx = page.boxes.indexOf(selectedObject.boxData);
      if (idx >= 0) {
        page.boxes.splice(idx, 1);
        selectedObject = null;
        commitDocument(true);
        notify('Slide object deleted');
        return;
      }
    }
    if (selectedObject.element && selectedObject.element.isConnected) {
      const editor = selectedObject.element.closest('.page-editable');
      selectedObject.element.remove();
      selectedObject = null;
      if (editor && pages[activePageIndex]) {
        pages[activePageIndex].html = editor.innerHTML;
        commitDocument(false);
      }
      notify('Element removed');
    }
  }

  function toggleSlideGridlines() {
    showGridlines = !showGridlines;
    document.body.classList.toggle('msppt-show-grid', showGridlines);
    updateRibbonState();
    notify(showGridlines ? 'Slide gridlines shown' : 'Slide gridlines hidden');
  }

  function toggleHideCurrentSlide() {
    const page = currentPage();
    if (!isSlidePage(page)) return notify('Select a slide first');
    page.hiddenSlide = !page.hiddenSlide;
    commitDocument(true);
    notify(page.hiddenSlide ? 'Slide hidden from Slide Show' : 'Slide included in Slide Show');
  }

  function startRehearseTimings() {
    const indices = slideShowIndices();
    if (!indices.length) return notify('Open a presentation with visible slides first');
    rehearseMode = true;
    rehearseSlideEnteredAt = performance.now();
    presentationSlides = indices;
    if (!presenterView) togglePresenterView();
    startShowAt(indices[0]);
    notify('Rehearse Timings started — advance slides to record timing');
  }

  function recordRehearseDurationForCurrentSlide() {
    if (!rehearseMode || !pages[presentIndex]) return;
    const elapsedSec = Math.max(1, Math.round((performance.now() - rehearseSlideEnteredAt) / 1000));
    pages[presentIndex].advanceAfter = elapsedSec;
    rehearseSlideEnteredAt = performance.now();
  }

  function setSlideAnimation(value) {
    const page = currentPage();
    if (!isSlidePage(page)) return notify('Select a slide first');
    page.animation = normalizeAnimName(value);
    updateRibbonState();
    commitDocument(false);
    notify(page.animation === 'none' ? 'Slide animation cleared' : `Slide animation: ${page.animation}`);
  }

  function setSlideStagger(enabled) {
    const page = currentPage();
    if (!isSlidePage(page)) return notify('Select a slide first');
    page.staggerBullets = !!enabled;
    updateRibbonState();
    commitDocument(false);
    notify(page.staggerBullets ? 'Stagger Bullets enabled (click-by-click reveal)' : 'Slide elements animate all-at-once');
  }

  function collectSlideStaggerElements(card) {
    if (!card) return [];
    const editable = card.querySelector('.page-editable');
    const bodyNodes = editable
      ? Array.from(editable.querySelectorAll('h2,h3,li,p,blockquote,table')).filter(el => {
        if (el.closest('li') && el.tagName !== 'LI') return false;
        if (el.closest('table') && el.tagName !== 'TABLE') return false;
        return (el.textContent || '').trim().length > 0 || !!el.querySelector('img,svg');
      })
      : [];
    const h1 = editable ? Array.from(editable.querySelectorAll('h1')).filter(el => (el.textContent || '').trim()) : [];
    const boxes = Array.from(card.querySelectorAll('.floating-box'));
    const combined = [...bodyNodes, ...boxes];
    if (!combined.length && h1.length) return h1;
    return combined.length ? combined : (editable ? Array.from(editable.children) : []);
  }

  function triggerElementCssAnimation(element, animName, delayMs) {
    const normalized = normalizeAnimName(animName);
    if (!element || normalized === 'none') return;
    element.classList.remove(...ANIMATION_CLASSES);
    void element.offsetWidth;
    element.style.animationDelay = delayMs > 0 ? `${delayMs}ms` : '';
    element.classList.add(`${ANIMATION_CLASS_PREFIX}${normalized}`);
  }

  function previewSlideAnimations() {
    const page = currentPage();
    if (!isSlidePage(page)) return notify('Select a slide first');
    const cards = Array.from(document.querySelectorAll('#pagesWrapper .doc-page'));
    const card = cards[activePageIndex];
    if (!card) return notify('Open slide in Editor view first');
    const slideAnim = normalizeAnimName(page.animation);
    const stagger = !!page.staggerBullets;
    const explicitTargets = Array.from(card.querySelectorAll('[data-msppt-animation]:not([data-msppt-animation="none"])'));
    const slideTargets = slideAnim !== 'none' ? collectSlideStaggerElements(card) : [];
    const targets = [];
    explicitTargets.forEach(el => targets.push({ el, anim: el.dataset.mspptAnimation, order: Number(el.dataset.mspptOrder || 1) }));
    slideTargets.forEach((el, idx) => {
      if (!explicitTargets.includes(el)) targets.push({ el, anim: slideAnim, order: stagger ? idx + 1 : 1 });
    });
    if (!targets.length) {
      return notify('Choose a slide or element animation first');
    }
    targets.sort((a, b) => a.order - b.order);
    targets.forEach((item, idx) => {
      const delay = stagger || item.order > 1 ? idx * 170 : 0;
      triggerElementCssAnimation(item.el, item.anim, delay);
    });
    notify(`Previewing ${stagger ? 'staggered ' : ''}animation`);
  }

  function setAnimation(value, order) {
    if (!selectedObject || !selectedObject.element || !selectedObject.element.isConnected) return notify('Select text, a shape, or an image first');
    const element = selectedObject.element;
    const animation = normalizeAnimName(value);
    if (selectedObject.boxData) {
      selectedObject.boxData.animation = animation;
      selectedObject.boxData.animationOrder = Math.max(1, Math.min(3, order || 1));
      decorateBox(element, selectedObject.boxData, activePageIndex);
    } else {
      if (animation === 'none') {
        delete element.dataset.mspptAnimation;
        delete element.dataset.mspptOrder;
        element.classList.remove('msppt-animation-target');
      } else {
        element.dataset.mspptAnimation = animation;
        element.dataset.mspptOrder = String(Math.max(1, Math.min(3, order || 1)));
        element.classList.add('msppt-animation-target');
        element.style.position = 'relative';
      }
      const editor = element.closest('.page-editable');
      if (editor) editor.dispatchEvent(new Event('input', { bubbles: true }));
    }
    pushHistorySnapshot();
    if (typeof scheduleAutosave === 'function') scheduleAutosave();
    notify(animation === 'none' ? 'Entrance animation removed' : `Animation set to ${animation} (step ${order})`);
  }

  function chartDataToSvg(spec) {
    const type = ['bar', 'line', 'pie'].includes(spec.type) ? spec.type : 'bar';
    const rows = Array.isArray(spec.data) ? spec.data.slice(0, 8) : [];
    const values = rows.map(row => Math.max(0, Number(row.value) || 0));
    const maxValue = Math.max(1, ...values);
    const width = 720;
    const height = 420;
    const accent = '#4f46e5';
    const secondary = '#0ea5e9';
    const label = (value, x, y, anchor) => `<text x="${x}" y="${y}" text-anchor="${anchor || 'middle'}" fill="#334155" font-size="16" font-family="Inter,Arial,sans-serif">${escapeHtml(value)}</text>`;
    const common = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" rx="18" fill="#ffffff"/><g stroke="#e2e8f0" stroke-width="1"><path d="M66 48V344H690"/><path d="M66 270H690M66 196H690M66 122H690"/></g>`;
    let markup = common;

    if (type === 'bar') {
      const slot = rows.length ? 600 / rows.length : 600;
      rows.forEach((row, index) => {
        const barHeight = values[index] / maxValue * 250;
        const x = 82 + index * slot + slot * 0.2;
        const y = 344 - barHeight;
        markup += `<rect x="${x}" y="${y}" width="${slot * 0.58}" height="${barHeight}" rx="7" fill="${index % 2 ? secondary : accent}"/>`;
        markup += label(row.label, x + slot * 0.29, 374, 'middle');
        markup += label(String(values[index]), x + slot * 0.29, Math.max(64, y - 10), 'middle');
      });
    } else if (type === 'line') {
      const points = rows.map((row, index) => {
        const x = rows.length <= 1 ? 366 : 76 + index * (604 / (rows.length - 1));
        const y = 344 - values[index] / maxValue * 250;
        markup += `<circle cx="${x}" cy="${y}" r="8" fill="${accent}" stroke="#fff" stroke-width="3"/>`;
        markup += label(row.label, x, 374, 'middle');
        return `${x},${y}`;
      }).join(' ');
      if (points) markup += `<polyline points="${points}" fill="none" stroke="${secondary}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`;
      rows.forEach((row, index) => {
        const x = rows.length <= 1 ? 366 : 76 + index * (604 / (rows.length - 1));
        const y = 344 - values[index] / maxValue * 250;
        markup += `<circle cx="${x}" cy="${y}" r="8" fill="${accent}" stroke="#fff" stroke-width="3"/>`;
      });
    } else {
      const total = values.reduce((sum, item) => sum + item, 0) || 1;
      const colors = [accent, '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#14b8a6', '#64748b'];
      let angle = -Math.PI / 2;
      rows.forEach((row, index) => {
        const sweep = values[index] / total * Math.PI * 2;
        const end = angle + sweep;
        const x1 = 360 + Math.cos(angle) * 142;
        const y1 = 210 + Math.sin(angle) * 142;
        const x2 = 360 + Math.cos(end) * 142;
        const y2 = 210 + Math.sin(end) * 142;
        const large = sweep > Math.PI ? 1 : 0;
        markup += `<path d="M360 210 L${x1} ${y1} A142 142 0 ${large} 1 ${x2} ${y2} Z" fill="${colors[index % colors.length]}" stroke="#fff" stroke-width="3"/>`;
        const lx = 540 + (index % 2) * 80;
        const ly = 100 + Math.floor(index / 2) * 36;
        markup += `<rect x="${lx - 18}" y="${ly - 14}" width="12" height="12" rx="3" fill="${colors[index % colors.length]}"/>`;
        markup += label(`${row.label} ${values[index]}`, lx + 34, ly - 2, 'start');
        angle = end;
      });
    }
    return `${markup}</svg>`;
  }

  function renderChartSvg(spec) {
    return chartDataToSvg(spec || {});
  }

  function openChartModal() {
    if (!isSlidePage(currentPage())) return notify('Select a slide first');
    if (!chartModal) return;
    chartModal.classList.add('open');
    chartModal.querySelector('[aria-label="Chart type"]').focus();
  }

  function buildChartModal() {
    chartModal = document.createElement('div');
    chartModal.id = 'mspptChartModal';
    chartModal.className = 'msppt-modal-backdrop';
    chartModal.setAttribute('role', 'dialog');
    chartModal.setAttribute('aria-modal', 'true');
    chartModal.setAttribute('aria-label', 'Insert chart');
    const card = document.createElement('div');
    card.className = 'msppt-modal-card';
    const header = document.createElement('div');
    header.className = 'msppt-modal-header';
    const title = document.createElement('h2');
    title.textContent = 'Insert Chart';
    const close = button(header, 'Close', () => chartModal.classList.remove('open'), 'Close chart editor');
    close.classList.add('msppt-close');
    header.append(title, close);
    const type = select(card, 'Chart type', [['bar', 'Bar chart'], ['line', 'Line chart'], ['pie', 'Pie chart']], 'bar');
    type.classList.add('msppt-modal-select');
    const table = document.createElement('div');
    table.className = 'msppt-data-editor';
    const rows = [];
    function addRow(labelValue, dataValue) {
      const row = document.createElement('div');
      row.className = 'msppt-data-row';
      const labelInput = textInput(row, 'Chart label', labelValue, 'text');
      const valueInput = textInput(row, 'Chart value', dataValue, 'number');
      valueInput.min = '0';
      valueInput.step = 'any';
      const remove = button(row, 'Remove', () => {
        if (rows.length <= 2) return notify('A chart needs at least two data points');
        row.remove();
        rows.splice(rows.indexOf(row), 1);
      }, 'Remove data row');
      remove.classList.add('msppt-remove-row');
      table.appendChild(row);
      rows.push(row);
    }
    addRow('North', '24');
    addRow('South', '38');
    addRow('West', '31');
    const rowActions = document.createElement('div');
    rowActions.className = 'msppt-modal-actions';
    button(rowActions, 'Add Data Row', () => addRow(`Label ${rows.length + 1}`, '10'));
    const insert = button(rowActions, 'Insert Chart', () => {
      const data = rows.map(row => ({
        label: row.querySelector('input[type="text"]').value.trim() || 'Item',
        value: Math.max(0, Number(row.querySelector('input[type="number"]').value) || 0)
      }));
      insertChart(type.value, data);
      chartModal.classList.remove('open');
    });
    insert.classList.add('msppt-primary');
    card.append(header, table, rowActions);
    chartModal.appendChild(card);
    document.body.appendChild(chartModal);
    chartModal.addEventListener('click', event => {
      if (event.target === chartModal) chartModal.classList.remove('open');
    });
    chartModal.addEventListener('keydown', event => {
      if (event.key === 'Escape') chartModal.classList.remove('open');
    });
  }

  function insertChart(type, data) {
    const page = currentPage();
    if (!isSlidePage(page)) return notify('Select a slide first');
    if (!Array.isArray(page.boxes)) page.boxes = [];
    const dimensions = slideDimensions(page);
    const chart = { type, data };
    const boxData = {
      id: `msppt-chart-${Date.now().toString(36)}`,
      kind: 'chart',
      chart,
      html: chartDataToSvg(chart),
      left: Math.round((dimensions.width - 440) / 2),
      top: Math.round((dimensions.height - 260) / 2),
      width: 440,
      height: 260,
      zIndex: 30 + page.boxes.length
    };
    page.boxes.push(boxData);
    commitDocument(true);
    selectBoxById(boxData.id);
    notify('Chart inserted');
  }

  function smartArtToSvg(spec) {
    const type = spec && spec.type === 'timeline' ? 'timeline' : 'process';
    const items = Array.isArray(spec && spec.items) ? spec.items.slice(0, 5) : [];
    const safeItems = items.length ? items : [
      { title: 'Step 1', detail: 'Plan' },
      { title: 'Step 2', detail: 'Build' },
      { title: 'Step 3', detail: 'Launch' }
    ];
    const accent = safeColor((spec && spec.accentColor) || getMasterConfig().accentColor, '#4f46e5');
    const width = 760;
    const height = 280;
    let body = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" rx="16" fill="#ffffff" stroke="#e2e8f0" stroke-width="2"/>`;
    if (type === 'process') {
      const count = safeItems.length;
      const gap = 22;
      const cardW = (width - 48 - gap * (count - 1)) / count;
      safeItems.forEach((item, idx) => {
        const x = 24 + idx * (cardW + gap);
        const y = 44;
        const h = 192;
        body += `<rect x="${x}" y="${y}" width="${cardW}" height="${h}" rx="12" fill="#f8fafc" stroke="${accent}" stroke-width="2.5"/>`;
        body += `<rect x="${x}" y="${y}" width="${cardW}" height="42" rx="10" fill="${accent}"/>`;
        body += `<rect x="${x}" y="${y + 30}" width="${cardW}" height="12" fill="${accent}"/>`;
        body += `<text x="${x + cardW / 2}" y="${y + 27}" text-anchor="middle" fill="#ffffff" font-size="16" font-weight="700" font-family="Inter,Arial,sans-serif">${escapeHtml(String(item.title || `Step ${idx + 1}`).slice(0, 22))}</text>`;
        body += `<text x="${x + cardW / 2}" y="${y + 112}" text-anchor="middle" fill="#334155" font-size="14" font-family="Inter,Arial,sans-serif">${escapeHtml(String(item.detail || '').slice(0, 28))}</text>`;
        if (idx < count - 1) {
          const ax = x + cardW + 4;
          const ay = y + h / 2;
          body += `<path d="M${ax} ${ay} H${ax + gap - 10} L${ax + gap - 16} ${ay - 7} M${ax + gap - 10} ${ay} L${ax + gap - 16} ${ay + 7}" stroke="${accent}" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
        }
      });
    } else {
      const count = safeItems.length;
      const startX = 76;
      const endX = width - 76;
      const trackY = 136;
      body += `<line x1="${startX}" y1="${trackY}" x2="${endX}" y2="${trackY}" stroke="${accent}" stroke-width="5" stroke-linecap="round"/>`;
      safeItems.forEach((item, idx) => {
        const cx = count <= 1 ? width / 2 : startX + idx * ((endX - startX) / (count - 1));
        const above = idx % 2 === 0;
        const boxY = above ? 28 : 164;
        const cardW = Math.min(176, (width - 80) / Math.max(2, count) + 12);
        body += `<circle cx="${cx}" cy="${trackY}" r="12" fill="${accent}" stroke="#ffffff" stroke-width="4"/>`;
        body += `<line x1="${cx}" y1="${above ? trackY - 12 : trackY + 12}" x2="${cx}" y2="${above ? boxY + 86 : boxY}" stroke="${accent}" stroke-width="2" stroke-dasharray="4 3"/>`;
        body += `<rect x="${cx - cardW / 2}" y="${boxY}" width="${cardW}" height="86" rx="10" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.8"/>`;
        body += `<text x="${cx}" y="${boxY + 32}" text-anchor="middle" fill="${accent}" font-size="15" font-weight="700" font-family="Inter,Arial,sans-serif">${escapeHtml(String(item.title || `Q${idx + 1}`).slice(0, 20))}</text>`;
        body += `<text x="${cx}" y="${boxY + 58}" text-anchor="middle" fill="#334155" font-size="13" font-family="Inter,Arial,sans-serif">${escapeHtml(String(item.detail || '').slice(0, 26))}</text>`;
      });
    }
    return `${body}</svg>`;
  }

  function renderSmartArtSvg(spec) {
    return smartArtToSvg(spec || {});
  }

  function openSmartArtModal() {
    if (!isSlidePage(currentPage())) return notify('Select a slide first');
    if (!smartArtModal) return;
    smartArtModal.classList.add('open');
    const sel = smartArtModal.querySelector('select');
    if (sel) sel.focus();
  }

  function buildSmartArtModal() {
    smartArtModal = document.createElement('div');
    smartArtModal.id = 'mspptSmartArtModal';
    smartArtModal.className = 'msppt-modal-backdrop';
    smartArtModal.setAttribute('role', 'dialog');
    smartArtModal.setAttribute('aria-modal', 'true');
    smartArtModal.setAttribute('aria-label', 'Insert SmartArt diagram');
    const card = document.createElement('div');
    card.className = 'msppt-modal-card';
    const header = document.createElement('div');
    header.className = 'msppt-modal-header';
    const title = document.createElement('h2');
    title.textContent = 'Insert SmartArt Graphic';
    const close = button(header, 'Close', () => smartArtModal.classList.remove('open'), 'Close SmartArt editor');
    close.classList.add('msppt-close');
    header.append(title, close);
    const kind = select(card, 'SmartArt layout', [['process', 'Process Flow'], ['timeline', 'Milestone Timeline']], 'process');
    kind.classList.add('msppt-modal-select');
    const rowsHost = document.createElement('div');
    rowsHost.className = 'msppt-data-editor';
    const stepRows = [];
    function addStep(stepTitle, stepDetail) {
      if (stepRows.length >= 5) return notify('Up to 5 SmartArt steps supported');
      const row = document.createElement('div');
      row.className = 'msppt-data-row';
      const tInput = textInput(row, 'Step title', stepTitle, 'text');
      const dInput = textInput(row, 'Step summary', stepDetail, 'text');
      const remove = button(row, 'Remove', () => {
        if (stepRows.length <= 2) return notify('Need at least 2 steps');
        row.remove();
        stepRows.splice(stepRows.indexOf(row), 1);
      });
      remove.classList.add('msppt-remove-row');
      row.dataset.kind = 'step';
      rowsHost.appendChild(row);
      stepRows.push(row);
      return { tInput, dInput };
    }
    addStep('1. Discover', 'Gather requirements');
    addStep('2. Design', 'Prototype & review');
    addStep('3. Deliver', 'Ship & measure');
    const actions = document.createElement('div');
    actions.className = 'msppt-modal-actions';
    button(actions, 'Add Step', () => addStep(`Step ${stepRows.length + 1}`, 'Key outcome'));
    const insertBtn = button(actions, 'Insert SmartArt', () => {
      const items = stepRows.map((row, idx) => {
        const inputs = row.querySelectorAll('input');
        return {
          title: (inputs[0] && inputs[0].value.trim()) || `Step ${idx + 1}`,
          detail: (inputs[1] && inputs[1].value.trim()) || ''
        };
      });
      insertSmartArt(kind.value, items);
      smartArtModal.classList.remove('open');
    });
    insertBtn.classList.add('msppt-primary');
    card.append(header, rowsHost, actions);
    smartArtModal.appendChild(card);
    document.body.appendChild(smartArtModal);
    smartArtModal.addEventListener('click', e => { if (e.target === smartArtModal) smartArtModal.classList.remove('open'); });
    smartArtModal.addEventListener('keydown', e => { if (e.key === 'Escape') smartArtModal.classList.remove('open'); });
  }

  function insertSmartArt(type, items) {
    const page = currentPage();
    if (!isSlidePage(page)) return notify('Select a slide first');
    if (!Array.isArray(page.boxes)) page.boxes = [];
    const dimensions = slideDimensions(page);
    const smartart = {
      type: type === 'timeline' ? 'timeline' : 'process',
      items,
      accentColor: getMasterConfig().accentColor
    };
    const boxData = {
      id: `msppt-smartart-${Date.now().toString(36)}`,
      kind: 'smartart',
      smartart,
      html: smartArtToSvg(smartart),
      left: Math.round((dimensions.width - 680) / 2),
      top: Math.round((dimensions.height - 250) / 2),
      width: 680,
      height: 250,
      zIndex: 28 + page.boxes.length
    };
    page.boxes.push(boxData);
    commitDocument(true);
    selectBoxById(boxData.id);
    notify('SmartArt diagram inserted');
  }

  function insertStyledSlideTable() {
    const page = currentPage();
    if (!isSlidePage(page)) return notify('Select a slide first');
    const editor = document.querySelectorAll('#pagesWrapper .doc-page')[activePageIndex]?.querySelector('.page-editable');
    if (!editor) return notify('Open a slide in Editor view first');
    const accent = getMasterConfig().accentColor;
    const html = `<table class="msppt-styled-table" style="width:100%;border-collapse:collapse;margin:12px 0;font-size:.92rem;"><thead><tr style="background:${accent};color:#ffffff;"><th style="padding:8px 10px;text-align:left;border:1px solid #cbd5e1;">Metric</th><th style="padding:8px 10px;text-align:left;border:1px solid #cbd5e1;">Q1</th><th style="padding:8px 10px;text-align:left;border:1px solid #cbd5e1;">Q2</th></tr></thead><tbody><tr><td style="padding:8px 10px;border:1px solid #cbd5e1;">Adoption</td><td style="padding:8px 10px;border:1px solid #cbd5e1;">78%</td><td style="padding:8px 10px;border:1px solid #cbd5e1;">91%</td></tr><tr><td style="padding:8px 10px;border:1px solid #cbd5e1;">Satisfaction</td><td style="padding:8px 10px;border:1px solid #cbd5e1;">4.5 / 5</td><td style="padding:8px 10px;border:1px solid #cbd5e1;">4.8 / 5</td></tr></tbody></table>`;
    editor.focus();
    try {
      document.execCommand('insertHTML', false, html);
    } catch (_) {
      editor.insertAdjacentHTML('beforeend', html);
    }
    page.html = editor.innerHTML;
    commitDocument(false);
    notify('Styled slide table inserted');
  }

  function openMasterModal() {
    if (!isSlidePage(currentPage())) return notify('Select a slide first');
    if (!masterModal) return;
    const cfg = getMasterConfig();
    $('mspptMasterTheme').value = cfg.theme;
    $('mspptMasterAccent').value = cfg.accentColor;
    $('mspptMasterFooter').value = cfg.footerText;
    $('mspptMasterNumbers').checked = !!cfg.showSlideNumbers;
    $('mspptMasterApplyTheme').checked = true;
    masterModal.classList.add('open');
    $('mspptMasterTheme').focus();
  }

  function buildMasterModal() {
    masterModal = document.createElement('div');
    masterModal.id = 'mspptMasterModal';
    masterModal.className = 'msppt-modal-backdrop';
    masterModal.setAttribute('role', 'dialog');
    masterModal.setAttribute('aria-modal', 'true');
    masterModal.setAttribute('aria-label', 'Slide Master settings');
    const card = document.createElement('div');
    card.className = 'msppt-modal-card';
    card.innerHTML =
      '<div class="msppt-modal-header"><h2>Slide Master Settings</h2>' +
      '<button type="button" class="tool-btn msppt-button msppt-close" id="mspptMasterClose">Close</button></div>' +
      '<div class="msppt-master-form">' +
      '<label class="msppt-master-field"><span>Default Slide Theme</span><select id="mspptMasterTheme" class="ribbon-select msppt-select">' +
      THEMES.map(([k, n]) => `<option value="${k}">${escapeHtml(n)}</option>`).join('') +
      '</select></label>' +
      '<label class="msppt-master-field"><span>Master Accent Color</span><input id="mspptMasterAccent" type="color" class="msppt-input" value="#4f46e5"></label>' +
      '<label class="msppt-master-field"><span>Global Slide Footer</span><input id="mspptMasterFooter" type="text" class="msppt-input" style="width:100%" placeholder="e.g., Q4 Strategy Deck — Confidential"></label>' +
      '<label class="msppt-master-check"><input id="mspptMasterNumbers" type="checkbox"><span>Show slide numbers on all slides</span></label>' +
      '<label class="msppt-master-check"><input id="mspptMasterApplyTheme" type="checkbox" checked><span>Apply selected theme to all existing slides</span></label>' +
      '</div>' +
      '<div class="msppt-modal-actions"><button type="button" class="tool-btn msppt-button" id="mspptMasterCancel">Cancel</button>' +
      '<button type="button" class="tool-btn msppt-button msppt-primary" id="mspptMasterSave">Apply Slide Master</button></div>';
    masterModal.appendChild(card);
    document.body.appendChild(masterModal);
    const close = () => masterModal.classList.remove('open');
    $('mspptMasterClose').addEventListener('click', close);
    $('mspptMasterCancel').addEventListener('click', close);
    masterModal.addEventListener('click', e => { if (e.target === masterModal) close(); });
    masterModal.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    $('mspptMasterSave').addEventListener('click', () => {
      saveMasterConfig({
        theme: $('mspptMasterTheme').value,
        accentColor: $('mspptMasterAccent').value,
        footerText: $('mspptMasterFooter').value,
        showSlideNumbers: $('mspptMasterNumbers').checked
      }, $('mspptMasterApplyTheme').checked);
      close();
      notify('Slide Master settings applied');
    });
  }

  function buildOverlays() {
    buildChartModal();
    buildSmartArtModal();
    buildMasterModal();
    buildSorterModal();
    buildPresenterView();
  }

  function buildSorterModal() {
    sorterModal = document.createElement('div');
    sorterModal.id = 'mspptSorterModal';
    sorterModal.className = 'msppt-modal-backdrop msppt-sorter-backdrop';
    sorterModal.setAttribute('role', 'dialog');
    sorterModal.setAttribute('aria-modal', 'true');
    sorterModal.setAttribute('aria-label', 'Slide sorter');
    const card = document.createElement('div');
    card.className = 'msppt-modal-card msppt-sorter-card';
    const head = document.createElement('div');
    head.className = 'msppt-modal-header';
    const heading = document.createElement('h2');
    heading.textContent = 'Slide Sorter';
    const close = button(head, 'Done', () => sorterModal.classList.remove('open'));
    close.classList.add('msppt-primary');
    head.append(heading, close);
    const grid = document.createElement('div');
    grid.id = 'mspptSorterGrid';
    grid.className = 'msppt-sorter-grid';
    card.append(head, grid);
    sorterModal.appendChild(card);
    document.body.appendChild(sorterModal);
    sorterModal.addEventListener('click', event => {
      if (event.target === sorterModal) sorterModal.classList.remove('open');
    });
    sorterModal.addEventListener('keydown', event => {
      if (event.key === 'Escape') sorterModal.classList.remove('open');
    });
  }

  function openSorter() {
    if (!Array.isArray(pages) || !pages.some(isSlidePage)) return notify('Open a presentation first');
    renderSorter();
    sorterModal.classList.add('open');
  }

  function renderSorter() {
    const grid = $('mspptSorterGrid');
    if (!grid) return;
    grid.replaceChildren();
    pages.forEach((page, index) => {
      if (!isSlidePage(page)) return;
      const tile = document.createElement('article');
      tile.className = `msppt-sorter-item${page.hiddenSlide ? ' is-hidden' : ''}${index === activePageIndex ? ' is-active' : ''}`;
      tile.draggable = true;
      tile.dataset.pageIndex = String(index);
      const preview = document.createElement('div');
      preview.className = `msppt-sorter-preview slide-theme-${page.theme || 'clean'}`;
      preview.innerHTML = page.html || '<p>Blank slide</p>';
      applyBackground(preview, page);
      const number = document.createElement('span');
      number.className = 'msppt-sorter-number';
      number.textContent = `${index + 1}`;
      const title = document.createElement('span');
      title.className = 'msppt-sorter-title';
      title.textContent = firstTitle(page.html);
      const actions = document.createElement('div');
      actions.className = 'msppt-sorter-actions';
      button(actions, 'Move Earlier', () => moveSlide(index, -1), 'Move this slide earlier');
      button(actions, 'Move Later', () => moveSlide(index, 1), 'Move this slide later');
      const activate = button(actions, 'Edit', () => {
        activePageIndex = index;
        renderPages();
        sorterModal.classList.remove('open');
      }, 'Edit this slide');
      const duplicate = button(actions, 'Duplicate', () => {
        if (typeof duplicatePage === 'function') duplicatePage(index);
        renderSorter();
      }, 'Duplicate this slide');
      const hide = button(actions, page.hiddenSlide ? 'Show' : 'Hide', () => {
        page.hiddenSlide = !page.hiddenSlide;
        commitDocument(true);
        renderSorter();
      }, page.hiddenSlide ? 'Show slide during presentation' : 'Hide slide during presentation');
      const remove = button(actions, 'Delete', () => {
        if (pages.filter(isSlidePage).length <= 1) return notify('A presentation must keep at least one slide');
        if (typeof deletePage === 'function') deletePage(index);
        renderSorter();
      }, 'Delete this slide');
      remove.classList.add('msppt-danger');
      tile.append(number, preview, title, actions);
      tile.addEventListener('dragstart', () => {
        draggedSorterIndex = index;
        tile.classList.add('dragging');
      });
      tile.addEventListener('dragend', () => {
        draggedSorterIndex = null;
        tile.classList.remove('dragging');
        grid.querySelectorAll('.drag-over').forEach(item => item.classList.remove('drag-over'));
      });
      tile.addEventListener('dragover', event => {
        event.preventDefault();
        tile.classList.add('drag-over');
      });
      tile.addEventListener('dragleave', () => tile.classList.remove('drag-over'));
      tile.addEventListener('drop', event => {
        event.preventDefault();
        tile.classList.remove('drag-over');
        const target = Number(tile.dataset.pageIndex);
        if (draggedSorterIndex === null || draggedSorterIndex === target) return;
        const active = pages[activePageIndex];
        const targetPage = pages[target];
        const [moved] = pages.splice(draggedSorterIndex, 1);
        const targetIndex = pages.indexOf(targetPage);
        pages.splice(targetIndex + (draggedSorterIndex < target ? 1 : 0), 0, moved);
        activePageIndex = Math.max(0, pages.indexOf(active));
        commitDocument(true);
        renderSorter();
      });
      grid.appendChild(tile);
    });
  }

  function moveSlide(pageIndex, direction) {
    const slideIndexes = pages.map((page, index) => isSlidePage(page) ? index : -1).filter(index => index >= 0);
    const position = slideIndexes.indexOf(pageIndex);
    const targetIndex = slideIndexes[position + direction];
    if (position < 0 || targetIndex === undefined) return;
    const active = pages[activePageIndex];
    const targetPage = pages[targetIndex];
    const [moved] = pages.splice(pageIndex, 1);
    const insertAt = pages.indexOf(targetPage);
    pages.splice(insertAt + (direction > 0 ? 1 : 0), 0, moved);
    activePageIndex = Math.max(0, pages.indexOf(active));
    commitDocument(true);
    renderSorter();
  }

  function buildSpeakerNotes() {
    document.querySelectorAll('.ppt-pro-notes').forEach(panel => panel.remove());
    document.querySelectorAll('.ppt-pro-present-notes-toggle,.ppt-pro-present-notes').forEach(node => node.remove());
    document.querySelectorAll('.msppt-notes-drawer').forEach(node => node.remove());
    const page = currentPage();
    if (!inSlideEditor() || !isSlidePage(page)) return;
    const frame = document.querySelectorAll('#pagesWrapper .page-frame')[activePageIndex];
    if (!frame) return;
    const drawer = document.createElement('section');
    drawer.id = 'mspptSpeakerNotes';
    drawer.className = 'msppt-notes-drawer';
    const head = document.createElement('div');
    head.className = 'msppt-notes-head';
    const title = document.createElement('strong');
    title.textContent = 'Speaker Notes';
    const toggle = button(head, 'Collapse', () => {
      const area = drawer.querySelector('textarea');
      area.hidden = !area.hidden;
      toggle.textContent = area.hidden ? 'Expand' : 'Collapse';
      toggle.setAttribute('aria-expanded', String(!area.hidden));
    }, 'Collapse or expand speaker notes');
    toggle.setAttribute('aria-expanded', 'true');
    const textarea = document.createElement('textarea');
    textarea.id = 'mspptNotesInput';
    textarea.dataset.mspptNotes = '1';
    textarea.value = typeof page.notes === 'string' ? page.notes : '';
    textarea.placeholder = 'Add private presenter notes for this slide…';
    textarea.setAttribute('aria-label', 'Speaker notes for active slide');
    textarea.addEventListener('input', () => {
      page.notes = textarea.value;
      if (typeof scheduleAutosave === 'function') scheduleAutosave();
      clearTimeout(noteHistoryTimer);
      noteHistoryTimer = setTimeout(() => {
        if (typeof pushHistorySnapshot === 'function') pushHistorySnapshot();
      }, 450);
    });
    head.appendChild(title);
    drawer.append(head, textarea);
    frame.appendChild(drawer);
  }

  function togglePresenterView() {
    presenterView = !presenterView;
    const overlay = $('presentOverlay');
    if (overlay) overlay.classList.toggle('msppt-presenter-view', presenterView);
    document.querySelectorAll('#mspptPresenterRibbonToggle,#mspptPresenterOverlayToggle').forEach(buttonElement => {
      buttonElement.classList.toggle('active', presenterView);
      buttonElement.setAttribute('aria-pressed', String(presenterView));
    });
    renderPresenterPanel();
    if (overlay && overlay.classList.contains('open')) fitPresenterSlide();
  }

  function startPresenterView() {
    if (!presenterView) togglePresenterView();
    startFromCurrent();
  }

  function openShapePopover() {
    if (!isSlidePage(currentPage())) return notify('Select a slide first');
    setTab('Insert');
    if (mergePopover) mergePopover.hidden = true;
    shapePopover.hidden = false;
    positionPopover(shapePopover, shapesButtonRef);
  }

  function buildPresenterView() {
    const overlay = $('presentOverlay');
    if (!overlay) return;
    const controls = overlay.querySelector('.present-controls');
    const exit = controls && controls.querySelector('button:last-child');
    const notesButton = document.createElement('button');
    notesButton.type = 'button';
    notesButton.id = 'mspptPresenterNotesToggle';
    notesButton.className = 'btn btn-sm';
    notesButton.textContent = 'Notes';
    notesButton.setAttribute('aria-pressed', 'true');
    notesButton.addEventListener('click', () => {
      presenterNotesVisible = !presenterNotesVisible;
      notesButton.setAttribute('aria-pressed', String(presenterNotesVisible));
      const panel = $('mspptPresenterNotes');
      if (panel) panel.hidden = !presenterNotesVisible;
    });
    const presenterToggle = document.createElement('button');
    presenterToggle.type = 'button';
    presenterToggle.id = 'mspptPresenterOverlayToggle';
    presenterToggle.className = 'btn btn-sm';
    presenterToggle.textContent = 'Presenter View';
    presenterToggle.setAttribute('aria-pressed', 'false');
    presenterToggle.addEventListener('click', togglePresenterView);
    if (controls) {
      controls.insertBefore(notesButton, exit || null);
      controls.insertBefore(presenterToggle, exit || null);
    }

    const side = document.createElement('aside');
    side.id = 'mspptPresenterPanel';
    side.className = 'msppt-presenter-panel';
    side.innerHTML = [
      '<section class="msppt-presenter-next"><h2>Next Slide</h2><div id="mspptNextPreview"></div></section>',
      '<section class="msppt-presenter-notes-section"><h2>Speaker Notes</h2><div id="mspptPresenterNotes" class="msppt-presenter-notes"></div></section>',
      '<section class="msppt-presenter-timer-section"><h2>Elapsed</h2><output id="mspptTimer">00:00</output><div class="msppt-presenter-actions"><button type="button" class="btn btn-sm" id="mspptTimerPause">Pause</button><button type="button" class="btn btn-sm" id="mspptTimerReset">Reset</button><button type="button" class="btn btn-sm" id="mspptLaserToggle" aria-pressed="false">Laser</button><button type="button" class="btn btn-sm" id="mspptPenToggle" aria-pressed="false">Pen</button><button type="button" class="btn btn-sm" id="mspptPenClear">Clear Ink</button><button type="button" class="btn btn-sm" id="mspptBlackScreenBtn" aria-pressed="false">Black (B)</button><button type="button" class="btn btn-sm" id="mspptWhiteScreenBtn" aria-pressed="false">White (W)</button></div></section>'
    ].join('');
    overlay.appendChild(side);
    $('mspptTimerPause').addEventListener('click', toggleTimerPause);
    $('mspptTimerReset').addEventListener('click', resetTimer);
    $('mspptLaserToggle').addEventListener('click', toggleLaser);
    $('mspptPenToggle').addEventListener('click', toggleShowPen);
    $('mspptPenClear').addEventListener('click', clearShowInk);
    $('mspptBlackScreenBtn').addEventListener('click', () => toggleScreenBlank('black'));
    $('mspptWhiteScreenBtn').addEventListener('click', () => toggleScreenBlank('white'));
    const laser = document.createElement('div');
    laser.id = 'mspptLaserDot';
    laser.className = 'msppt-laser-dot';
    laser.hidden = true;
    overlay.appendChild(laser);

    const blankCurtain = document.createElement('div');
    blankCurtain.id = 'mspptBlankCurtain';
    blankCurtain.className = 'msppt-blank-curtain';
    blankCurtain.hidden = true;
    blankCurtain.addEventListener('click', () => toggleScreenBlank(null));
    overlay.appendChild(blankCurtain);

    const penCanvas = document.createElement('canvas');
    penCanvas.id = 'mspptShowInkCanvas';
    penCanvas.className = 'msppt-show-ink-canvas';
    penCanvas.hidden = true;
    $('presentStage').appendChild(penCanvas);
    bindShowInkCanvas(penCanvas);

    $('presentStage').addEventListener('mousemove', moveLaser);
    $('presentStage').addEventListener('click', event => {
      if (penEnabled) return;
      if (event.target.closest('.present-controls') || event.target.closest('#mspptPresenterPanel')) return;
      window.presentStep(1);
    });
    renderPresenterPanel();
  }

  function slideShowIndices() {
    return pages.map((page, index) => ({ page, index }))
      .filter(item => isSlidePage(item.page) && !item.page.hiddenSlide)
      .map(item => item.index);
  }

  function startFromStart() {
    const indices = slideShowIndices();
    if (!indices.length) return notify('Open a presentation with visible slides first');
    presentationSlides = indices;
    startShowAt(indices[0]);
  }

  function startFromCurrent() {
    const indices = slideShowIndices();
    if (!indices.length) return notify('Open a presentation with visible slides first');
    presentationSlides = indices;
    const start = indices.find(index => index >= activePageIndex);
    startShowAt(start === undefined ? indices[0] : start);
  }

  function startShowAt(index) {
    const editRibbon = $('editRibbon');
    restoreRibbonAfterPresentation = !!(editRibbon && editRibbon.classList.contains('open'));
    if (typeof setEditRibbon === 'function') setEditRibbon(false);
    presentIndex = index;
    animationStep = 0;
    animationTargets = [];
    lastRenderedSlide = null;
    const overlay = $('presentOverlay');
    if (!overlay) return;
    overlay.classList.add('open');
    presenterStartedAt = performance.now();
    presenterElapsed = 0;
    presenterPaused = false;
    clearInterval(presenterTimer);
    presenterTimer = setInterval(updatePresenterTimer, 250);
    const pause = $('mspptTimerPause');
    if (pause) pause.textContent = 'Pause';
    window.renderPresentSlide();
  }

  function stopShow() {
    if (rehearseMode) {
      recordRehearseDurationForCurrentSlide();
      rehearseMode = false;
      commitDocument(false);
      notify('Rehearsed slide timings saved');
    }
    clearInterval(presenterTimer);
    clearTimeout(autoAdvanceTimer);
    autoAdvanceTimer = null;
    presenterTimer = null;
    presenterPaused = false;
    penEnabled = false;
    blankMode = null;
    const curtain = $('mspptBlankCurtain');
    if (curtain) curtain.hidden = true;
    const ink = $('mspptShowInkCanvas');
    if (ink) ink.hidden = true;
    const overlay = $('presentOverlay');
    if (overlay) overlay.classList.remove('msppt-presenter-view');
    presenterView = false;
    document.querySelectorAll('#mspptPresenterRibbonToggle,#mspptPresenterOverlayToggle').forEach(toggle => {
      toggle.classList.remove('active');
      toggle.setAttribute('aria-pressed', 'false');
    });
    const restoreRibbon = restoreRibbonAfterPresentation;
    restoreRibbonAfterPresentation = false;
    if (typeof originalStopPresentation === 'function') originalStopPresentation();
    if (restoreRibbon && typeof viewMode !== 'undefined' && viewMode === 'editor' && typeof setEditRibbon === 'function') {
      setEditRibbon(true);
    }
    const laser = $('mspptLaserDot');
    if (laser) laser.hidden = true;
  }

  function stepPresentation(direction) {
    if (!presentationSlides.length) presentationSlides = slideShowIndices();
    if (direction > 0 && animationStep < animationTargets.length) {
      revealNextAnimation();
      return;
    }
    if (direction < 0 && animationStep > 0) {
      animationStep -= 1;
      const target = animationTargets[animationStep];
      if (target) {
        target.classList.remove(...ANIMATION_CLASSES);
        target.classList.add('msppt-awaiting-animation');
      }
      renderPresenterPanel();
      return;
    }
    const position = presentationSlides.indexOf(presentIndex);
    const nextPosition = position + (direction < 0 ? -1 : 1);
    if (nextPosition < 0 || nextPosition >= presentationSlides.length) {
      if (rehearseMode && direction > 0) stopShow();
      return;
    }
    if (rehearseMode && direction > 0) recordRehearseDurationForCurrentSlide();
    presentIndex = presentationSlides[nextPosition];
    animationStep = 0;
    clearShowInk();
    window.renderPresentSlide();
  }

  function prepareAnimations(card, page) {
    const explicit = card ? Array.from(card.querySelectorAll('[data-msppt-animation]:not([data-msppt-animation="none"])')) : [];
    explicit.sort((a, b) => Number(a.dataset.mspptOrder || 1) - Number(b.dataset.mspptOrder || 1));
    animationTargets = [...explicit];
    const slideAnim = normalizeAnimName(page && page.animation);
    const stagger = !!(page && page.staggerBullets);
    if (card && slideAnim !== 'none') {
      const slideNodes = collectSlideStaggerElements(card).filter(el => !explicit.includes(el));
      if (stagger) {
        slideNodes.forEach(el => {
          el.dataset.mspptSlideAnim = slideAnim;
          animationTargets.push(el);
        });
      } else {
        slideNodes.forEach((el, idx) => triggerElementCssAnimation(el, slideAnim, idx * 45));
      }
    }
    animationStep = 0;
    animationTargets.forEach(target => {
      target.classList.remove(...ANIMATION_CLASSES);
      target.classList.add('msppt-awaiting-animation');
    });
  }

  function revealNextAnimation() {
    const target = animationTargets[animationStep];
    if (!target) return;
    animationStep += 1;
    target.classList.remove('msppt-awaiting-animation');
    const animType = normalizeAnimName(target.dataset.mspptAnimation || target.dataset.mspptSlideAnim || 'fade-in');
    triggerElementCssAnimation(target, animType === 'none' ? 'fade-in' : animType, 0);
    renderPresenterPanel();
  }

  function transitionSlide(card, page, forcePreview) {
    if (!card || (!forcePreview && lastRenderedSlide === presentIndex) || typeof card.animate !== 'function') return;
    if (!forcePreview) lastRenderedSlide = presentIndex;
    const duration = Math.max(200, Math.min(2000, Number(page.transitionDuration || 0.5) * 1000));
    const key = page.transition === 'slide' ? 'slide-left' : page.transition;
    const frames = {
      fade: [{ opacity: 0 }, { opacity: 1 }],
      push: [{ opacity: 0.4, transform: 'translateX(100px)' }, { opacity: 1, transform: 'translateX(0)' }],
      'slide-left': [{ opacity: 0, transform: 'translateX(64px)' }, { opacity: 1, transform: 'translateX(0)' }],
      wipe: [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }],
      split: [{ opacity: 0.3, clipPath: 'inset(0 50% 0 50%)' }, { opacity: 1, clipPath: 'inset(0 0 0 0)' }],
      dissolve: [{ opacity: 0, filter: 'blur(6px)' }, { opacity: 1, filter: 'blur(0px)' }],
      zoom: [{ opacity: 0, transform: 'scale(.88)' }, { opacity: 1, transform: 'scale(1)' }],
      flip: [{ opacity: 0, transform: 'perspective(900px) rotateY(-70deg)' }, { opacity: 1, transform: 'perspective(900px) rotateY(0)' }]
    }[key];
    if (frames) card.animate(frames, { duration, easing: 'cubic-bezier(.16,1,.3,1)' });
    if (!forcePreview) {
      clearTimeout(autoAdvanceTimer);
      autoAdvanceTimer = null;
      const adv = Number(page && page.advanceAfter);
      if (Number.isFinite(adv) && adv > 0) {
        autoAdvanceTimer = setTimeout(() => {
          const overlay = $('presentOverlay');
          if (overlay && overlay.classList.contains('open')) stepPresentation(1);
        }, adv * 1000);
      }
    }
  }

  function renderPresenterPanel() {
    const panel = $('mspptPresenterPanel');
    if (!panel) return;
    const currentPosition = presentationSlides.indexOf(presentIndex);
    const nextIndex = currentPosition >= 0 ? presentationSlides[currentPosition + 1] : undefined;
    const nextPreview = $('mspptNextPreview');
    const notes = $('mspptPresenterNotes');
    if (nextPreview) {
      nextPreview.replaceChildren();
      if (nextIndex !== undefined) {
        const nextPage = pages[nextIndex];
        const preview = document.createElement('div');
        preview.className = `msppt-next-slide slide-theme-${nextPage.theme || 'clean'}`;
        preview.innerHTML = nextPage.html || '';
        applyBackground(preview, nextPage);
        nextPreview.appendChild(preview);
      } else {
        const end = document.createElement('div');
        end.className = 'msppt-next-empty';
        end.textContent = 'End of presentation';
        nextPreview.appendChild(end);
      }
    }
    if (notes) {
      const page = pages[presentIndex];
      notes.textContent = page && page.notes ? page.notes : 'No speaker notes for this slide.';
      notes.hidden = !presenterNotesVisible;
    }
    const counter = $('presentCounter');
    if (counter && currentPosition >= 0) counter.textContent = `Slide ${currentPosition + 1} / ${presentationSlides.length}`;
    if (presenterView) fitPresenterSlide();
  }

  function fitPresenterSlide() {
    const page = pages[presentIndex];
    const wrap = $('presentSlideWrap');
    const stage = $('presentStage');
    if (!page || !wrap || !stage) return;
    const dimensions = slideDimensions(page);
    const scale = Math.min((stage.clientWidth * 0.94) / dimensions.width, (stage.clientHeight * 0.9) / dimensions.height);
    wrap.style.transform = `scale(${scale})`;
  }

  function toggleTimerPause() {
    const buttonElement = $('mspptTimerPause');
    if (!presenterPaused) {
      presenterElapsed += performance.now() - presenterStartedAt;
      presenterPaused = true;
      if (buttonElement) buttonElement.textContent = 'Resume';
    } else {
      presenterStartedAt = performance.now();
      presenterPaused = false;
      if (buttonElement) buttonElement.textContent = 'Pause';
    }
    updatePresenterTimer();
  }

  function resetTimer() {
    presenterElapsed = 0;
    presenterStartedAt = performance.now();
    presenterPaused = false;
    const buttonElement = $('mspptTimerPause');
    if (buttonElement) buttonElement.textContent = 'Pause';
    updatePresenterTimer();
  }

  function updatePresenterTimer() {
    const output = $('mspptTimer');
    if (!output) return;
    const elapsed = presenterElapsed + (presenterPaused ? 0 : performance.now() - presenterStartedAt);
    const seconds = Math.floor(elapsed / 1000);
    const minutes = Math.floor(seconds / 60);
    output.textContent = `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  }

  function toggleLaser() {
    laserEnabled = !laserEnabled;
    if (laserEnabled && penEnabled) toggleShowPen();
    const buttonElement = $('mspptLaserToggle');
    const dot = $('mspptLaserDot');
    if (buttonElement) {
      buttonElement.classList.toggle('active', laserEnabled);
      buttonElement.setAttribute('aria-pressed', String(laserEnabled));
    }
    if (dot) dot.hidden = !laserEnabled;
  }

  function toggleShowPen() {
    penEnabled = !penEnabled;
    if (penEnabled && laserEnabled) toggleLaser();
    const btn = $('mspptPenToggle');
    const canvas = $('mspptShowInkCanvas');
    if (btn) {
      btn.classList.toggle('active', penEnabled);
      btn.setAttribute('aria-pressed', String(penEnabled));
    }
    if (canvas) {
      canvas.hidden = !penEnabled && !canvas.dataset.hasInk;
      canvas.style.pointerEvents = penEnabled ? 'auto' : 'none';
      resizeShowInkCanvas(canvas);
    }
  }

  function resizeShowInkCanvas(canvas) {
    const stage = $('presentStage');
    if (!canvas || !stage) return;
    const w = Math.max(1, stage.clientWidth);
    const h = Math.max(1, stage.clientHeight);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function bindShowInkCanvas(canvas) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let lastPt = null;
    const pt = e => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    canvas.addEventListener('pointerdown', e => {
      if (!penEnabled) return;
      e.stopPropagation();
      resizeShowInkCanvas(canvas);
      penDrawing = true;
      lastPt = pt(e);
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', e => {
      if (!penDrawing || !lastPt) return;
      const next = pt(e);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(lastPt.x, lastPt.y);
      ctx.lineTo(next.x, next.y);
      ctx.stroke();
      canvas.dataset.hasInk = '1';
      lastPt = next;
    });
    canvas.addEventListener('pointerup', () => { penDrawing = false; lastPt = null; });
    canvas.addEventListener('pointercancel', () => { penDrawing = false; lastPt = null; });
  }

  function clearShowInk() {
    const canvas = $('mspptShowInkCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    delete canvas.dataset.hasInk;
    if (!penEnabled) canvas.hidden = true;
  }

  function toggleScreenBlank(mode) {
    blankMode = blankMode === mode ? null : mode;
    const curtain = $('mspptBlankCurtain');
    if (curtain) {
      curtain.hidden = !blankMode;
      curtain.style.background = blankMode === 'white' ? '#ffffff' : '#020617';
      curtain.style.color = blankMode === 'white' ? '#334155' : '#94a3b8';
    }
    const bBtn = $('mspptBlackScreenBtn');
    const wBtn = $('mspptWhiteScreenBtn');
    if (bBtn) {
      bBtn.classList.toggle('active', blankMode === 'black');
      bBtn.setAttribute('aria-pressed', String(blankMode === 'black'));
    }
    if (wBtn) {
      wBtn.classList.toggle('active', blankMode === 'white');
      wBtn.setAttribute('aria-pressed', String(blankMode === 'white'));
    }
  }

  function moveLaser(event) {
    if (!laserEnabled) return;
    const dot = $('mspptLaserDot');
    if (!dot) return;
    dot.style.left = `${event.clientX}px`;
    dot.style.top = `${event.clientY}px`;
  }

  function decoratePresentation() {
    const page = pages[presentIndex];
    const card = $('presentSlideWrap') && $('presentSlideWrap').querySelector('.doc-page');
    if (!page || !card) return;
    applyBackground(card, page);
    const boxes = Array.isArray(page.boxes) ? page.boxes : [];
    Array.from(card.querySelectorAll('.floating-box')).forEach((element, index) => {
      const box = boxes[index];
      if (!box) return;
      element.dataset.mspptId = box.id || '';
      element.style.width = `${Number(box.width) || 190}px`;
      element.style.height = `${Number(box.height) || 80}px`;
      element.style.zIndex = String(Number(box.zIndex) || 16);
      const content = element.querySelector('.floating-box-content');
      if (box.kind === 'chart' && box.chart && content) {
        content.innerHTML = chartDataToSvg(box.chart);
        content.classList.add('msppt-chart-content');
      }
      if (box.kind === 'smartart' && box.smartart && content) {
        content.innerHTML = smartArtToSvg(box.smartart);
        content.classList.add('msppt-chart-content');
      }
      if (box.kind === 'shape') {
        element.classList.add('msppt-shape', `msppt-shape-${box.shapeType || 'rectangle'}`);
        if (box.shapeType === 'merged' || isVectorOnlyShape(box.shapeType)) {
          element.style.background = 'transparent';
          element.style.border = '0';
          element.style.boxShadow = 'none';
          const bgDiv = document.createElement('div');
          bgDiv.className = 'msppt-vector-bg';
          bgDiv.innerHTML = box.shapeType === 'merged' && box.mergedSvg ? box.mergedSvg : renderVectorShapeSvg(box);
          element.insertBefore(bgDiv, element.firstChild);
        } else {
          element.style.background = box.shapeType === 'divider' ? 'transparent' : safeColor(box.fill, '#eef2ff');
          element.style.border = box.shapeType === 'divider' ? '0' : `1.5px solid ${safeColor(box.border, '#4f46e5')}`;
          element.style.borderRadius = box.shapeType === 'circle' ? '50%' : (box.shapeType === 'rounded-card' || box.shapeType === 'callout' ? '16px' : '3px');
          if (box.shapeType === 'arrow-right') element.style.clipPath = 'polygon(0 18%, 70% 18%, 70% 0, 100% 50%, 70% 100%, 70% 82%, 0 82%)';
        }
        if (content) {
          content.style.position = 'relative';
          content.style.zIndex = '2';
          content.style.display = 'grid';
          content.style.placeItems = 'center';
          content.style.textAlign = 'center';
          content.style.color = safeColor(box.textColor, '#0f172a');
        }
      }
      if (box.animation && box.animation !== 'none') {
        element.dataset.mspptAnimation = box.animation;
        element.dataset.mspptOrder = String(box.animationOrder || 1);
      }
    });
    card.querySelectorAll('.msppt-animation-target').forEach(element => {
      element.classList.remove('msppt-animation-target');
    });
    card.querySelectorAll('[data-msppt-animation]:not([data-msppt-animation="none"])').forEach(element => {
      element.classList.add('msppt-animation-target');
    });
    prepareAnimations(card, page);
    transitionSlide(card, page);
    renderPresenterPanel();
  }

  function wrapRenderers() {
    if (typeof window.renderPages === 'function') {
      const renderPages = window.renderPages;
      window.renderPages = function () {
        const result = renderPages.apply(this, arguments);
        updateRibbonVisibility();
        applySlideStyles();
        buildSpeakerNotes();
        return result;
      };
    }
    if (typeof window.updateModeUI === 'function') {
      const updateModeUI = window.updateModeUI;
      window.updateModeUI = function () {
        const result = updateModeUI.apply(this, arguments);
        updateRibbonVisibility();
        buildSpeakerNotes();
        return result;
      };
    }
    if (typeof window.setEditRibbon === 'function') {
      const setEditRibbon = window.setEditRibbon;
      window.setEditRibbon = function () {
        const result = setEditRibbon.apply(this, arguments);
        updateRibbonVisibility();
        return result;
      };
    }
  }

  function installGlobalHooks() {
    const previousDimensions = window.getKaakithamPageDimensions;
    window.getKaakithamPageDimensions = function (page) {
      if (isSlidePage(page)) return slideDimensions(page);
      return typeof previousDimensions === 'function' ? previousDimensions(page) : { width: 794, height: 1123 };
    };
    const previousPdfOptions = window.getKaakithamPdfOptions;
    if (typeof previousPdfOptions === 'function') {
      window.getKaakithamPdfOptions = function (page, rotation) {
        if (isSlidePage(page) && page.slideSize === 'standard') return { orientation: 'l', format: [720, 540] };
        return previousPdfOptions(page, rotation);
      };
    }

  }

  function installStyles() {
    const style = document.createElement('style');
    style.textContent = [
      '.msppt-ribbon{display:flex;flex-direction:column;flex:0 0 auto;background:var(--bg-surface);border-bottom:1px solid var(--border);z-index:36;}',
      '.msppt-ribbon[hidden]{display:none!important;}',
      '.msppt-tabs{display:flex;align-items:center;gap:4px;min-height:36px;padding:0 14px;border-bottom:1px solid var(--border);overflow-x:auto;scrollbar-width:thin;}',
      '.msppt-tab{height:34px;padding:0 14px;border:0;border-bottom:2px solid transparent;background:transparent;color:var(--text-secondary);font:600 .78rem Inter,system-ui,sans-serif;white-space:nowrap;cursor:pointer;}',
      '.msppt-tab:hover{background:var(--bg-hover);color:var(--text-main);}.msppt-tab.active{color:var(--ppt);border-bottom-color:var(--ppt);}',
      '.msppt-panel-host{min-height:64px;}.msppt-panel{display:none;align-items:stretch;gap:10px;overflow-x:auto;padding:7px 12px;scrollbar-width:thin;}',
      '.msppt-panel.active{display:flex;}.msppt-group{position:relative;display:flex;align-items:center;gap:5px;min-height:44px;padding:0 9px;border-right:1px solid var(--border);flex-shrink:0;}',
      '.msppt-group:last-child{border-right:0;}.msppt-group-label{position:absolute;left:8px;bottom:0;color:var(--text-muted);font-size:.59rem;line-height:1;text-transform:uppercase;letter-spacing:.04em;white-space:nowrap;}',
      '.msppt-button{height:30px;white-space:nowrap;font-size:.73rem;}.msppt-button.active{background:var(--ppt-soft);color:var(--ppt);}',
      '.msppt-select{max-width:175px;min-width:105px;height:30px;}.msppt-input{width:76px;height:30px;padding:4px 6px;border:1px solid var(--border-strong);border-radius:var(--radius-sm);background:var(--bg-subtle);color:var(--text-main);font:500 .75rem Inter,system-ui,sans-serif;}',
      '.msppt-input[type=color]{width:34px;padding:2px;}.msppt-input[type=range]{width:110px;padding:0;}.msppt-theme-gallery{display:flex;gap:5px;align-items:center;}',
      '.msppt-theme-choice{display:flex;align-items:center;gap:4px;padding:4px 6px;border:1px solid var(--border);border-radius:6px;background:var(--bg-subtle);color:var(--text-secondary);font:500 .68rem Inter,system-ui,sans-serif;cursor:pointer;}',
      '.msppt-theme-choice.active{border-color:var(--ppt);background:var(--ppt-soft);color:var(--text-main);}.msppt-theme-swatch{display:block;width:28px;height:18px;border:1px solid var(--border-strong);border-radius:3px;}',
      '.msppt-popover{position:fixed;z-index:2250;top:120px;left:24px;display:grid;gap:9px;min-width:270px;max-width:calc(100vw - 16px);max-height:min(70vh,520px);overflow:auto;padding:12px;border:1px solid var(--border-strong);border-radius:var(--radius-md);background:var(--bg-surface);box-shadow:var(--shadow-md);}',
      '.msppt-popover[hidden]{display:none!important;}.msppt-shape-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;}.msppt-shape-grid-3{grid-template-columns:repeat(3,minmax(0,1fr));min-width:340px;}.msppt-shape-choice{height:32px;font-size:.71rem;}.msppt-vector-bg{position:absolute;inset:0;pointer-events:none;z-index:1;overflow:visible;}.msppt-vector-bg svg{display:block;width:100%;height:100%;}',
      '.msppt-notes-drawer{width:min(960px,100%);margin:10px auto 24px;padding:10px 12px;border:1px solid var(--border);border-radius:var(--radius-md);background:var(--bg-surface);color:var(--text-main);}',
      '.msppt-notes-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:7px;font-size:.8rem;color:var(--text-secondary);}.msppt-notes-head .msppt-button{height:26px;}',
      '.msppt-notes-drawer textarea{width:100%;min-height:82px;resize:vertical;padding:9px 10px;border:1px solid var(--border);border-radius:var(--radius-sm);background:var(--bg-subtle);color:var(--text-main);font:400 .82rem/1.5 Inter,system-ui,sans-serif;}',
      '.msppt-object{box-sizing:border-box;min-width:48px;min-height:32px;overflow:visible;}.msppt-object-selected{outline:2px solid #f97316!important;outline-offset:3px;}',
      '.msppt-master-footer{position:absolute;left:28px;right:28px;bottom:10px;display:flex;align-items:center;justify-content:space-between;gap:12px;padding-top:5px;border-top:1px solid rgba(15,23,42,.08);font-size:11px;pointer-events:none;z-index:12;}',
      '.msppt-master-footer-text{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}.msppt-master-footer-num{font-weight:700;flex-shrink:0;}',
      '.msppt-master-form{display:grid;gap:11px;}.msppt-master-field{display:grid;gap:5px;font-size:.8rem;font-weight:600;color:var(--text-secondary);}',
      '.msppt-master-check{display:flex;align-items:center;gap:8px;font-size:.82rem;color:var(--text-main);}',
      '.msppt-shape{display:block!important;padding:0!important;min-width:0!important;min-height:0!important;box-shadow:var(--shadow-sm);}.msppt-shape .floating-box-handle{position:absolute;top:-22px;left:0;right:0;margin:0;background:var(--bg-surface);border:1px solid var(--border);border-radius:5px;padding:2px 6px;z-index:30;}.msppt-shape.msppt-object-selected .floating-box-handle{opacity:1;}.msppt-shape .floating-box-content{position:relative;z-index:2;display:grid!important;place-items:center;width:100%!important;height:100%!important;min-width:0!important;padding:8px;overflow:hidden;word-break:break-word;}',
      '.msppt-shape-arrow-right .floating-box-content{padding-right:28px;}.msppt-shape-divider{border-top:3px solid var(--ppt)!important;box-shadow:none;}.msppt-shape-divider .floating-box-content{height:0!important;}',
      '.msppt-chart-content{display:block!important;width:100%;height:100%;min-width:0!important;padding:0!important;overflow:hidden;}.msppt-chart-content svg{display:block;width:100%;height:100%;}',
      '.msppt-resize-handle{position:absolute;right:-5px;bottom:-5px;width:12px;height:12px;padding:0;border:1px solid var(--bg-surface);border-radius:2px;background:var(--ppt);cursor:nwse-resize;z-index:20;}',
      '.msppt-guide-x,.msppt-guide-y{position:absolute;z-index:50;display:none;pointer-events:none;background:rgba(234,88,12,.78);}.msppt-guide-x{top:0;bottom:0;left:50%;width:1px;}.msppt-guide-y{left:0;right:0;top:50%;height:1px;}',
      '.doc-page.msppt-guide-center-x .msppt-guide-x,.doc-page.msppt-guide-center-y .msppt-guide-y{display:block;}',
      '.msppt-animation-target{position:relative;}.msppt-animation-target::after{content:attr(data-msppt-order);position:absolute;top:-8px;right:-10px;display:grid;place-items:center;width:18px;height:18px;border-radius:50%;background:#4f46e5;color:#fff;font:700 10px Inter,system-ui,sans-serif;box-shadow:0 1px 3px rgba(15,23,42,.25);}',
      '.msppt-awaiting-animation{visibility:hidden!important;opacity:0!important;}',
      '.msppt-stagger-toggle{display:inline-flex;align-items:center;gap:6px;font-size:.74rem;font-weight:600;color:var(--text-main);cursor:pointer;white-space:nowrap;}',
      '@keyframes mspptFadeIn{from{opacity:0;}to{opacity:1;}}',
      '@keyframes mspptFlyIn{from{opacity:0;transform:translate3d(0,30px,0);}to{opacity:1;transform:translate3d(0,0,0);}}',
      '@keyframes mspptZoomIn{from{opacity:0;transform:scale(.78);}to{opacity:1;transform:scale(1);}}',
      '@keyframes mspptWipe{from{opacity:0;clip-path:inset(0 100% 0 0);}to{opacity:1;clip-path:inset(0 0 0 0);}}',
      '@keyframes mspptBounce{0%{opacity:0;transform:scale(.72) translateY(18px);}60%{opacity:1;transform:scale(1.06) translateY(-5px);}82%{transform:scale(.98) translateY(2px);}100%{opacity:1;transform:scale(1) translateY(0);}}',
      '.msppt-anim-fade-in{animation:mspptFadeIn .48s cubic-bezier(.16,1,.3,1) both;}',
      '.msppt-anim-fly-in{animation:mspptFlyIn .52s cubic-bezier(.16,1,.3,1) both;}',
      '.msppt-anim-zoom-in{animation:mspptZoomIn .5s cubic-bezier(.16,1,.3,1) both;}',
      '.msppt-anim-wipe{animation:mspptWipe .54s cubic-bezier(.22,1,.36,1) both;}',
      '.msppt-anim-bounce{animation:mspptBounce .62s cubic-bezier(.34,1.56,.64,1) both;}',
      '.msppt-modal-backdrop{position:fixed;inset:0;z-index:2400;display:none;place-items:center;padding:18px;background:rgba(15,23,42,.54);}',
      '.msppt-modal-backdrop.open{display:grid;}.msppt-modal-card{width:min(620px,96vw);max-height:min(86vh,760px);overflow:auto;padding:18px;background:var(--bg-surface);color:var(--text-main);border:1px solid var(--border-strong);border-radius:var(--radius-lg);box-shadow:var(--shadow-md);}',
      '.msppt-modal-header{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px;}.msppt-modal-header h2{font-size:1.04rem;}.msppt-close{height:28px;}',
      '.msppt-modal-select{margin-bottom:10px;}.msppt-data-editor{display:grid;gap:6px;}.msppt-data-row{display:grid;grid-template-columns:minmax(0,1fr) 120px auto;gap:7px;align-items:center;}.msppt-data-row .msppt-input{width:100%;}.msppt-remove-row{height:28px;color:var(--danger);}',
      '.msppt-modal-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:16px;}.msppt-primary{background:var(--ppt-soft)!important;color:var(--ppt)!important;border-color:rgba(234,88,12,.3)!important;}.msppt-danger{color:var(--danger)!important;}',
      '.msppt-sorter-card{width:min(1120px,96vw);height:min(88vh,820px);display:flex;flex-direction:column;}.msppt-sorter-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:14px;overflow:auto;padding:4px 2px 10px;}',
      '.msppt-sorter-item{position:relative;display:flex;flex-direction:column;gap:7px;padding:9px;border:1px solid var(--border);border-radius:var(--radius-md);background:var(--bg-subtle);cursor:grab;}.msppt-sorter-item.is-active{border-color:var(--ppt);box-shadow:0 0 0 2px var(--ppt-soft);}.msppt-sorter-item.is-hidden{opacity:.62;}',
      '.msppt-sorter-item.dragging{opacity:.4;}.msppt-sorter-item.drag-over{outline:2px dashed var(--ppt);}.msppt-sorter-preview{position:relative;display:block;aspect-ratio:16/9;overflow:hidden;padding:7%;border:1px solid var(--border);border-radius:4px;background:#fff;color:#0f172a;font-size:7px;}',
      '.msppt-sorter-preview h1,.msppt-sorter-preview h2{font-size:1.7em;margin:0 0 5px;}.msppt-sorter-preview p,.msppt-sorter-preview li{font-size:1em;}.msppt-sorter-number{position:absolute;top:12px;left:12px;z-index:2;padding:2px 6px;border-radius:9px;background:var(--bg-surface);color:var(--text-main);font:600 .65rem Inter,system-ui,sans-serif;}',
      '.msppt-sorter-title{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:.78rem;font-weight:600;}.msppt-sorter-actions{display:flex;flex-wrap:wrap;gap:4px;}.msppt-sorter-actions .msppt-button{height:26px;padding:0 7px;font-size:.66rem;}',
      '.msppt-layout-columns{display:grid;grid-template-columns:1fr 1fr;gap:10px 28px;}.msppt-layout-columns h1{grid-column:1/-1;}.msppt-layout-comparison{display:grid;grid-template-columns:1fr 1fr;gap:16px;}.msppt-layout-comparison h1{grid-column:1/-1;}.msppt-layout-comparison section{padding:18px;border:1px solid currentColor;border-radius:10px;}',
      '.msppt-layout-kpi{display:grid;place-content:center;text-align:center;min-height:360px;}.msppt-layout-kpi strong{font-size:6rem;line-height:1.1;color:var(--ppt);}.msppt-layout-section{display:flex;min-height:360px;flex-direction:column;justify-content:center;}',
      '.msppt-presenter-panel{display:none;position:absolute;top:18px;right:18px;bottom:74px;width:min(330px,30vw);overflow:auto;flex-direction:column;gap:12px;padding:14px;border:1px solid rgba(255,255,255,.2);border-radius:12px;background:#111827;color:#f8fafc;}',
      '.msppt-presenter-panel h2{margin-bottom:7px;font-size:.74rem;letter-spacing:.04em;text-transform:uppercase;color:#cbd5e1;}.msppt-presenter-next,.msppt-presenter-notes-section,.msppt-presenter-timer-section{padding-bottom:10px;border-bottom:1px solid rgba(255,255,255,.12);}',
      '.msppt-next-slide{aspect-ratio:16/9;overflow:hidden;padding:7%;border:1px solid rgba(255,255,255,.18);border-radius:5px;background:#fff;color:#0f172a;font-size:8px;}.msppt-next-slide h1,.msppt-next-slide h2{font-size:1.7em;margin:0 0 5px;}.msppt-next-empty{display:grid;place-items:center;aspect-ratio:16/9;border:1px dashed rgba(255,255,255,.24);color:#cbd5e1;font-size:.75rem;}',
      '.msppt-presenter-notes{min-height:56px;max-height:24vh;overflow:auto;white-space:pre-wrap;color:#e2e8f0;font-size:.78rem;line-height:1.5;}.msppt-presenter-notes[hidden]{display:none;}',
      '.msppt-presenter-timer-section output{display:block;margin:4px 0 8px;font:600 1.65rem "JetBrains Mono",monospace;font-variant-numeric:tabular-nums;}.msppt-presenter-actions{display:flex;flex-wrap:wrap;gap:5px;}.msppt-presenter-actions .btn{font-size:.66rem;}',
      '.present-overlay.msppt-presenter-view{display:grid!important;grid-template-columns:minmax(0,1fr) min(330px,30vw);grid-template-rows:minmax(0,1fr) auto;gap:12px;padding:16px;}',
      '.present-overlay.msppt-presenter-view .present-stage{position:relative;grid-column:1;grid-row:1;min-width:0;width:100%;height:100%;display:grid;place-items:center;}',
      '.present-overlay.msppt-presenter-view .present-controls{grid-column:1/-1;grid-row:2;position:relative;left:auto;bottom:auto;transform:none;justify-content:center;}',
      '.present-overlay.msppt-presenter-view .msppt-presenter-panel{display:flex;position:relative;inset:auto;grid-column:2;grid-row:1;width:100%;max-height:100%;}',
      '.msppt-laser-dot{position:fixed;z-index:2500;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;background:#ef4444;box-shadow:0 0 0 3px rgba(239,68,68,.22),0 0 14px rgba(239,68,68,.8);pointer-events:none;}',
      '.msppt-laser-dot[hidden]{display:none!important;}',
      '.msppt-show-ink-canvas{position:absolute;inset:0;width:100%;height:100%;z-index:45;cursor:crosshair;}',
      '.msppt-blank-curtain{position:fixed;inset:0;z-index:2480;display:grid;place-items:center;font:600 .9rem Inter,system-ui,sans-serif;cursor:pointer;}',
      '.msppt-blank-curtain[hidden]{display:none!important;}',
      'body.msppt-show-grid .doc-page.ppt-slide{background-image:linear-gradient(to right,rgba(79,70,229,.09) 1px,transparent 1px),linear-gradient(to bottom,rgba(79,70,229,.09) 1px,transparent 1px)!important;background-size:48px 48px!important;}',
      'body.msppt-active #mswTabs,body.msppt-active #editRibbon{display:none!important;}body.msppt-active .msppt-ribbon{display:flex;}',
      '@media(max-width:900px){.msppt-panel{gap:4px;padding:6px 8px;}.msppt-group{gap:4px;padding:0 6px;}.msppt-theme-choice{padding:3px;}.msppt-theme-choice>span:last-child{display:none;}}',
      '@media(max-width:700px){.msppt-tabs{padding:0 7px;}.msppt-tab{padding:0 10px;font-size:.7rem;}.msppt-panel{max-height:100px;}.msppt-group{max-width:100%;}.msppt-popover{position:fixed;top:130px;left:8px;right:8px;max-width:calc(100vw - 16px);}.msppt-notes-drawer{width:100%;margin:8px auto 16px;}',
      '.msppt-sorter-grid{grid-template-columns:repeat(auto-fill,minmax(145px,1fr));gap:8px;}.msppt-sorter-actions{gap:3px;}.msppt-sorter-actions .msppt-button{padding:0 5px;font-size:.6rem;}.msppt-data-row{grid-template-columns:minmax(0,1fr) 80px auto;}',
      '.present-overlay.msppt-presenter-view{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr) minmax(100px,28vh) auto;padding:8px;gap:6px;}.present-overlay.msppt-presenter-view .present-stage{grid-column:1;grid-row:1;}.present-overlay.msppt-presenter-view .msppt-presenter-panel{grid-column:1;grid-row:2;width:100%;display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:8px;}.msppt-presenter-timer-section{grid-column:1/-1;}.msppt-presenter-panel h2{font-size:.62rem;}.msppt-presenter-notes{max-height:12vh;font-size:.68rem;}.present-overlay.msppt-presenter-view .present-controls{grid-column:1;grid-row:3;gap:4px;}.present-overlay.msppt-presenter-view .present-controls .btn{padding:5px 7px;font-size:.68rem;}}'
    ].join('');
    document.head.appendChild(style);
  }

  function installCommands() {
    const previous = window.buildPaletteCommands;
    window.buildPaletteCommands = function () {
      if (typeof previous === 'function') previous.apply(this, arguments);
      if (typeof paletteItems === 'undefined' || !Array.isArray(paletteItems)) return;
      [
        { label: 'Slide Sorter', run: openSorter },
        { label: 'Duplicate Slide', run: duplicateActiveSlide },
        { label: 'Delete Slide', run: deleteActiveSlide },
        { label: 'Hide / Unhide Current Slide', run: toggleHideCurrentSlide },
        { label: 'Rehearse Slide Timings', run: startRehearseTimings },
        { label: 'Toggle Slide Gridlines', run: toggleSlideGridlines },
        { label: 'Slide Master Settings', run: openMasterModal },
        { label: 'Preview Slide Transition', run: previewSlideTransition },
        { label: 'Apply Transition to All Slides', run: applyTransitionToAll },
        { label: 'Preview Slide Animation', run: previewSlideAnimations },
        { label: 'Toggle Stagger Bullets', run: () => setSlideStagger(!(currentPage() && currentPage().staggerBullets)) },
        { label: 'Presenter View', run: startPresenterView },
        { label: 'Insert Slide Text Box', run: insertFloatingTextBox },
        { label: 'Insert Slide Picture', run: () => slidePictureInput && slidePictureInput.click() },
        { label: 'Insert Shape', run: openShapePopover },
        { label: 'Merge Shapes: Union', run: () => mergeSelectedShapes('union') },
        { label: 'Merge Shapes: Combine', run: () => mergeSelectedShapes('combine') },
        { label: 'Merge Shapes: Fragment', run: () => mergeSelectedShapes('fragment') },
        { label: 'Merge Shapes: Intersect', run: () => mergeSelectedShapes('intersect') },
        { label: 'Merge Shapes: Subtract', run: () => mergeSelectedShapes('subtract') },
        { label: 'Select All Slide Shapes', run: selectAllSlideShapes },
        { label: 'Insert Chart', run: openChartModal },
        { label: 'Insert SmartArt Diagram', run: openSmartArtModal },
        { label: 'Insert Styled Slide Table', run: insertStyledSlideTable },
        { label: 'Toggle Speaker Notes', run: () => {
          const notes = $('mspptSpeakerNotes');
          if (!notes) return notify('Select a slide first');
          const area = notes.querySelector('textarea');
          area.hidden = !area.hidden;
        } }
      ].forEach(command => {
        if (!paletteItems.some(item => item && item.label === command.label)) paletteItems.push({ kbd: '', ...command });
      });
    };
  }

  async function extractKaakithamPptxSlides(arrayBuffer, fileName) {
    if (typeof window.JSZip !== 'function') {
      throw new Error('JSZip library is not loaded');
    }
    const zip = await window.JSZip.loadAsync(arrayBuffer);
    const parser = new DOMParser();
    const parseXml = text => parser.parseFromString(String(text || ''), 'text/xml');
    const byLocal = (root, name) => {
      if (!root) return [];
      const out = [];
      const walk = node => {
        const kids = node.children || [];
        for (let i = 0; i < kids.length; i++) {
          if (kids[i].localName === name) out.push(kids[i]);
          walk(kids[i]);
        }
      };
      walk(root);
      return out;
    };
    const firstChildLocal = (root, name) => {
      if (!root || !root.children) return null;
      for (let i = 0; i < root.children.length; i++) {
        if (root.children[i].localName === name) return root.children[i];
      }
      return null;
    };
    const resolveRelPath = (baseFile, target) => {
      const cleanT = String(target || '').replace(/\\/g, '/');
      if (!cleanT) return '';
      if (cleanT.startsWith('/')) return cleanT.replace(/^\/+/, '');
      const dir = baseFile.split('/').slice(0, -1);
      cleanT.split('/').forEach(part => {
        if (!part || part === '.') return;
        if (part === '..') dir.pop();
        else dir.push(part);
      });
      return dir.join('/');
    };
    const readRelsMap = async (partPath) => {
      const idx = partPath.lastIndexOf('/');
      const relPath = `${partPath.slice(0, idx + 1)}_rels/${partPath.slice(idx + 1)}.rels`;
      const relFile = zip.file(relPath);
      const map = new Map();
      if (!relFile) return map;
      const relDoc = parseXml(await relFile.async('string'));
      byLocal(relDoc.documentElement, 'Relationship').forEach(rel => {
        map.set(rel.getAttribute('Id') || '', {
          type: rel.getAttribute('Type') || '',
          target: resolveRelPath(partPath, rel.getAttribute('Target') || '')
        });
      });
      return map;
    };
    const readZipImageDataUrl = async (imgPath) => {
      if (!imgPath) return '';
      const entry = zip.file(imgPath);
      if (!entry) return '';
      const ext = (imgPath.split('.').pop() || 'png').toLowerCase();
      const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg'
        : ext === 'webp' ? 'image/webp'
          : ext === 'gif' ? 'image/gif'
            : ext === 'svg' ? 'image/svg+xml'
              : 'image/png';
      const b64 = await entry.async('base64');
      return b64 ? `data:${mime};base64,${b64}` : '';
    };

    /* 1. Slide dimensions */
    let sldW = 12192000;
    let sldH = 6858000;
    const presEntry = zip.file('ppt/presentation.xml');
    if (presEntry) {
      const presDoc = parseXml(await presEntry.async('string'));
      const sldSz = byLocal(presDoc.documentElement, 'sldSz')[0];
      if (sldSz) {
        const cx = Number(sldSz.getAttribute('cx'));
        const cy = Number(sldSz.getAttribute('cy'));
        if (cx > 0 && cy > 0) { sldW = cx; sldH = cy; }
      }
    }
    const isStandard = (sldW / sldH) < 1.5;
    const canvasW = PAGE_W;
    const canvasH = isStandard ? STANDARD_H : WIDE_H;

    /* 2. Theme colors (ppt/theme/theme1.xml) */
    const themeColors = {
      dk1: '#0f172a', lt1: '#ffffff', dk2: '#1e293b', lt2: '#f8fafc',
      accent1: '#4f46e5', accent2: '#0ea5e9', accent3: '#10b981',
      accent4: '#f59e0b', accent5: '#ef4444', accent6: '#8b5cf6',
      hlink: '#2563eb', folHlink: '#7c3aed'
    };
    const themePath = Object.keys(zip.files).find(k => /^ppt\/theme\/theme\d*\.xml$/i.test(k));
    if (themePath) {
      const themeDoc = parseXml(await zip.file(themePath).async('string'));
      const clrScheme = byLocal(themeDoc.documentElement, 'clrScheme')[0];
      if (clrScheme && clrScheme.children) {
        Array.from(clrScheme.children).forEach(slot => {
          const srgb = byLocal(slot, 'srgbClr')[0];
          const sys = byLocal(slot, 'sysClr')[0];
          const hex = srgb ? srgb.getAttribute('val') : (sys ? sys.getAttribute('lastClr') : '');
          if (hex && /^[0-9a-f]{6}$/i.test(hex)) {
            themeColors[slot.localName] = `#${hex.toLowerCase()}`;
          }
        });
      }
    }
    themeColors.tx1 = themeColors.dk1;
    themeColors.bg1 = themeColors.lt1;
    themeColors.tx2 = themeColors.dk2;
    themeColors.bg2 = themeColors.lt2;

    const hexToLuma = hex => {
      const c = String(hex || '').replace('#', '');
      if (c.length !== 6) return 255;
      const r = parseInt(c.slice(0, 2), 16);
      const g = parseInt(c.slice(2, 4), 16);
      const b = parseInt(c.slice(4, 6), 16);
      return 0.299 * r + 0.587 * g + 0.114 * b;
    };

    const resolveColorEl = (container) => {
      if (!container) return null;
      const srgb = firstChildLocal(container, 'srgbClr') || byLocal(container, 'srgbClr')[0];
      if (srgb) {
        const v = srgb.getAttribute('val');
        if (v && /^[0-9a-f]{6}$/i.test(v)) return `#${v.toLowerCase()}`;
      }
      const scheme = firstChildLocal(container, 'schemeClr') || byLocal(container, 'schemeClr')[0];
      if (scheme) {
        const base = themeColors[scheme.getAttribute('val')] || null;
        if (!base) return null;
        const lumMod = byLocal(scheme, 'lumMod')[0];
        const lumOff = byLocal(scheme, 'lumOff')[0];
        if (!lumMod && !lumOff) return base;
        const c = base.replace('#', '');
        const mod = lumMod ? (Number(lumMod.getAttribute('val')) || 100000) / 100000 : 1;
        const off = lumOff ? (Number(lumOff.getAttribute('val')) || 0) / 100000 : 0;
        const clamp = n => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
        const r = clamp(parseInt(c.slice(0, 2), 16) * mod + 255 * off);
        const g = clamp(parseInt(c.slice(2, 4), 16) * mod + 255 * off);
        const b = clamp(parseInt(c.slice(4, 6), 16) * mod + 255 * off);
        return `#${r}${g}${b}`;
      }
      return null;
    };

    const parseBackgroundFromXml = async (docRoot, relsMap) => {
      const bgNode = firstChildLocal(firstChildLocal(docRoot, 'cSld') || docRoot, 'bg');
      if (!bgNode) return null;
      const bgPr = firstChildLocal(bgNode, 'bgPr');
      if (bgPr) {
        const solid = firstChildLocal(bgPr, 'solidFill');
        if (solid) {
          const c = resolveColorEl(solid);
          if (c) return { type: 'solid', color: c };
        }
        const grad = firstChildLocal(bgPr, 'gradFill');
        if (grad) {
          const gsList = byLocal(grad, 'gs');
          const c1 = gsList[0] ? resolveColorEl(gsList[0]) : null;
          const c2 = gsList[gsList.length - 1] ? resolveColorEl(gsList[gsList.length - 1]) : null;
          if (c1 && c2) return { type: 'gradient', from: c1, to: c2, angle: 135 };
        }
        const blipFill = firstChildLocal(bgPr, 'blipFill');
        if (blipFill) {
          const blip = byLocal(blipFill, 'blip')[0];
          const rId = blip ? (blip.getAttribute('r:embed') || blip.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed')) : '';
          const rel = rId ? relsMap.get(rId) : null;
          if (rel && rel.target) {
            const dataUrl = await readZipImageDataUrl(rel.target);
            if (dataUrl) return { type: 'image', dataUrl };
          }
        }
      }
      const bgRef = firstChildLocal(bgNode, 'bgRef');
      if (bgRef) {
        const c = resolveColorEl(bgRef);
        if (c) return { type: 'solid', color: c };
      }
      return null;
    };

    const parseTransition = (slideRoot) => {
      const tr = firstChildLocal(slideRoot, 'transition');
      if (!tr) return { transition: 'none', transitionDuration: 0.5, advanceAfter: 0 };
      let effect = 'none';
      if (firstChildLocal(tr, 'fade')) effect = 'fade';
      else if (firstChildLocal(tr, 'push')) effect = 'push';
      else if (firstChildLocal(tr, 'wipe')) effect = 'wipe';
      else if (firstChildLocal(tr, 'zoom')) effect = 'zoom';
      else if (firstChildLocal(tr, 'split')) effect = 'split';
      else if (firstChildLocal(tr, 'cover')) effect = 'slide-left';
      else if (firstChildLocal(tr, 'dissolve')) effect = 'dissolve';
      else if (firstChildLocal(tr, 'wedge')) effect = 'flip';
      const spd = tr.getAttribute('spd') || 'med';
      const dur = spd === 'fast' ? 0.3 : (spd === 'slow' ? 1.0 : 0.5);
      const advTm = Number(tr.getAttribute('advTm'));
      const adv = Number.isFinite(advTm) && advTm > 0 ? Math.max(1, Math.round(advTm / 1000)) : 0;
      return { transition: effect, transitionDuration: dur, advanceAfter: adv };
    };

    const parseAnimation = (slideRoot) => {
      const timing = firstChildLocal(slideRoot, 'timing');
      if (!timing) return { animation: 'none', staggerBullets: false };
      const ctnNodes = byLocal(timing, 'cTn');
      const entrNode = ctnNodes.find(n => n.getAttribute('presetClass') === 'entr');
      const presetId = entrNode ? entrNode.getAttribute('presetID') : '';
      const effects = byLocal(timing, 'animEffect');
      const filter = effects[0] ? (effects[0].getAttribute('filter') || '') : '';
      const blds = byLocal(timing, 'bldP');
      const clickNodes = ctnNodes.filter(n => n.getAttribute('nodeType') === 'clickEffect');
      const stagger = blds.some(b => {
        const build = b.getAttribute('build') || '';
        return build === 'byParagraph' || build === 'byLevel' || build === 'p';
      }) || clickNodes.length > 1;
      let animation = 'fade-in';
      const presetSubtype = entrNode ? entrNode.getAttribute('presetSubtype') : '';
      if (filter.includes('wipe(up)') || presetId === '2' || (presetId === '22' && presetSubtype === '4')) animation = 'fly-in';
      else if (filter.includes('box(') || presetId === '16' || presetId === '23' || filter.includes('dissolve')) animation = 'zoom-in';
      else if (filter.includes('wipe(right)') || presetId === '22') animation = 'wipe';
      else if (filter.includes('plus(') || presetId === '18' || presetId === '26') animation = 'bounce';
      return { animation, staggerBullets: stagger };
    };

    const mapOoxmlShape = (prst) => {
      const key = String(prst || '').toLowerCase();
      if (key === 'roundrect') return 'rounded-card';
      if (key === 'ellipse') return 'circle';
      if (key === 'chord' || key === 'pie') return 'semi-circle';
      if (key === 'triangle' || key === 'isotriangle') return 'triangle';
      if (key === 'diamond') return 'diamond';
      if (key === 'pentagon') return 'pentagon';
      if (key === 'hexagon') return 'hexagon';
      if (key.startsWith('star')) return 'star';
      if (key === 'mathplus' || key === 'plus') return 'plus';
      if (key === 'rightarrow') return 'arrow-right';
      if (key.includes('callout')) return 'callout';
      if (key === 'line') return 'divider';
      return 'rectangle';
    };

    const readXfrmBox = (container) => {
      const xfrm = byLocal(container, 'xfrm')[0];
      if (!xfrm) return null;
      const off = firstChildLocal(xfrm, 'off');
      const ext = firstChildLocal(xfrm, 'ext');
      if (!off || !ext) return null;
      const x = Number(off.getAttribute('x')) || 0;
      const y = Number(off.getAttribute('y')) || 0;
      const cx = Number(ext.getAttribute('cx')) || 0;
      const cy = Number(ext.getAttribute('cy')) || 0;
      return {
        left: Math.round(x * (canvasW / sldW)),
        top: Math.round(y * (canvasH / sldH)),
        width: Math.max(24, Math.round(cx * (canvasW / sldW))),
        height: Math.max(16, Math.round(cy * (canvasH / sldH)))
      };
    };

    const renderParagraphsHtml = (parentNode, fallbackColor) => {
      const pNodes = byLocal(parentNode, 'p');
      const out = [];
      let listOpen = false;
      pNodes.forEach(pn => {
        const pPr = firstChildLocal(pn, 'pPr');
        const hasBullet = !!(pPr && (firstChildLocal(pPr, 'buChar') || firstChildLocal(pPr, 'buAutoNum')) && !firstChildLocal(pPr, 'buNone'));
        const algn = pPr ? pPr.getAttribute('algn') : '';
        const alignCss = algn === 'ctr' ? 'center' : (algn === 'r' ? 'right' : (algn === 'just' ? 'justify' : ''));
        const runs = [];
        let maxSz = 0;
        Array.from(pn.children || []).forEach(child => {
          if (child.localName === 'r') {
            const rPr = firstChildLocal(child, 'rPr');
            const tNode = firstChildLocal(child, 't');
            const txt = tNode ? (tNode.textContent || '') : '';
            if (!txt) return;
            const szAttr = rPr ? Number(rPr.getAttribute('sz')) : 0;
            const szPt = szAttr > 0 ? Math.round(szAttr / 100) : 0;
            if (szPt > maxSz) maxSz = szPt;
            const bold = !!(rPr && rPr.getAttribute('b') === '1');
            const italic = !!(rPr && rPr.getAttribute('i') === '1');
            const underline = !!(rPr && rPr.getAttribute('u') && rPr.getAttribute('u') !== 'none');
            const solid = rPr ? firstChildLocal(rPr, 'solidFill') : null;
            const col = resolveColorEl(solid) || null;
            let span = escapeHtml(txt);
            if (bold) span = `<strong>${span}</strong>`;
            if (italic) span = `<em>${span}</em>`;
            if (underline) span = `<u>${span}</u>`;
            const st = [];
            if (col) st.push(`color:${col}`);
            if (szPt >= 8 && szPt < 22) st.push(`font-size:${szPt}pt`);
            if (st.length) span = `<span style="${st.join(';')}">${span}</span>`;
            runs.push(span);
          } else if (child.localName === 'br') {
            runs.push('<br>');
          }
        });
        const joined = runs.join('').trim();
        if (!joined) return;
        const pStyle = [];
        if (alignCss) pStyle.push(`text-align:${alignCss}`);
        if (fallbackColor && !joined.includes('color:')) pStyle.push(`color:${fallbackColor}`);
        const stAttr = pStyle.length ? ` style="${pStyle.join(';')}"` : '';
        if (hasBullet) {
          if (!listOpen) { out.push('<ul>'); listOpen = true; }
          out.push(`<li${stAttr}>${joined}</li>`);
        } else {
          if (listOpen) { out.push('</ul>'); listOpen = false; }
          out.push({ html: joined, maxSz, stAttr });
        }
      });
      if (listOpen) out.push('</ul>');
      return out;
    };

    const slideFiles = Object.keys(zip.files)
      .filter(k => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
      .sort((a, b) => {
        const ma = a.match(/\d+/);
        const mb = b.match(/\d+/);
        return (ma ? parseInt(ma[0], 10) : 0) - (mb ? parseInt(mb[0], 10) : 0);
      });

    /* Check fallback master background once */
    let masterBg = null;
    const masterPath = Object.keys(zip.files).find(k => /^ppt\/slideMasters\/slideMaster\d*\.xml$/i.test(k));
    if (masterPath) {
      const mRels = await readRelsMap(masterPath);
      const mDoc = parseXml(await zip.file(masterPath).async('string'));
      masterBg = await parseBackgroundFromXml(mDoc.documentElement, mRels);
    }

    const slides = [];
    for (let i = 0; i < slideFiles.length; i++) {
      const slidePath = slideFiles[i];
      const xmlText = await zip.files[slidePath].async('string');
      const xmlDoc = parseXml(xmlText);
      const slideRoot = xmlDoc.documentElement;
      const relsMap = await readRelsMap(slidePath);

      let bgStyle = await parseBackgroundFromXml(slideRoot, relsMap);
      if (!bgStyle && masterBg) bgStyle = { ...masterBg };
      const isDarkBg = !!(bgStyle && bgStyle.type === 'solid' && hexToLuma(bgStyle.color) < 128)
        || !!(bgStyle && bgStyle.type === 'gradient' && hexToLuma(bgStyle.from) < 128);
      const themeName = isDarkBg ? 'midnight' : 'clean';
      const { transition, transitionDuration, advanceAfter } = parseTransition(slideRoot);
      const { animation, staggerBullets } = parseAnimation(slideRoot);

      const cSld = firstChildLocal(slideRoot, 'cSld');
      const spTree = cSld ? firstChildLocal(cSld, 'spTree') : null;
      const htmlParts = [];
      const boxes = [];
      let hasTitle = false;

      const children = spTree ? Array.from(spTree.children || []) : [];
      for (let cIdx = 0; cIdx < children.length; cIdx++) {
        const node = children[cIdx];
        const tag = node.localName;

        if (tag === 'pic') {
          const blip = byLocal(node, 'blip')[0];
          const rId = blip ? (blip.getAttribute('r:embed') || blip.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed')) : '';
          const rel = rId ? relsMap.get(rId) : null;
          if (rel && rel.target) {
            const dataUrl = await readZipImageDataUrl(rel.target);
            if (dataUrl) {
              const rect = readXfrmBox(node);
              if (rect && rect.width >= canvasW * 0.92 && rect.height >= canvasH * 0.9 && rect.left <= 30 && rect.top <= 30 && !bgStyle) {
                bgStyle = { type: 'image', dataUrl };
              } else {
                const wPx = rect ? Math.min(480, Math.max(80, rect.width)) : 320;
                const alignFloat = rect && rect.left > canvasW * 0.45 ? 'float:right;margin:4px 0 12px 16px;' : 'display:block;margin:8px 0;';
                htmlParts.push(`<img src="${dataUrl}" alt="Slide picture" style="width:${wPx}px;max-width:100%;height:auto;border-radius:6px;${alignFloat}" />`);
              }
            }
          }
          continue;
        }

        if (tag === 'graphicFrame') {
          const tbl = byLocal(node, 'tbl')[0];
          if (tbl) {
            const trs = byLocal(tbl, 'tr');
            const rowsHtml = trs.map((tr, rIdx) => {
              const cells = byLocal(tr, 'tc').map(tc => {
                const tcPr = firstChildLocal(tc, 'tcPr');
                const fill = tcPr ? resolveColorEl(firstChildLocal(tcPr, 'solidFill')) : null;
                const text = byLocal(tc, 't').map(t => t.textContent || '').join('').trim();
                const cellTag = rIdx === 0 ? 'th' : 'td';
                const cellColor = fill && hexToLuma(fill) < 128 ? '#ffffff' : '';
                const bgAttr = fill ? `background:${fill};` : '';
                const cAttr = cellColor ? `color:${cellColor};` : '';
                return `<${cellTag} style="padding:7px 9px;border:1px solid #cbd5e1;text-align:left;${bgAttr}${cAttr}">${escapeHtml(text)}</${cellTag}>`;
              }).join('');
              return `<tr>${cells}</tr>`;
            }).join('');
            htmlParts.push(`<table style="width:100%;border-collapse:collapse;margin:10px 0;font-size:.92rem;">${rowsHtml}</table>`);
          }
          continue;
        }

        if (tag !== 'sp') continue;
        const nvSpPr = firstChildLocal(node, 'nvSpPr');
        const nvPr = nvSpPr ? firstChildLocal(nvSpPr, 'nvPr') : null;
        const ph = nvPr ? firstChildLocal(nvPr, 'ph') : null;
        const phType = ph ? (ph.getAttribute('type') || '') : '';
        if (phType === 'sldNum') continue;

        const spPr = firstChildLocal(node, 'spPr');
        const rect = readXfrmBox(spPr || node);
        const solidFill = spPr ? firstChildLocal(spPr, 'solidFill') : null;
        const ln = spPr ? firstChildLocal(spPr, 'ln') : null;
        const prstGeom = spPr ? firstChildLocal(spPr, 'prstGeom') : null;
        const prst = prstGeom ? prstGeom.getAttribute('prst') : '';
        const fillHex = solidFill ? resolveColorEl(solidFill) : null;
        const lineHex = ln ? resolveColorEl(firstChildLocal(ln, 'solidFill')) : null;

        /* Skip tiny decorative accent bar / divider line chrome so imported slides stay clean */
        const txBody = firstChildLocal(node, 'txBody');
        const plainTxt = txBody ? byLocal(txBody, 't').map(t => t.textContent || '').join('').trim() : '';
        if (!plainTxt && rect && (rect.width <= 24 || rect.height <= 12)) continue;
        if (rect && rect.top >= canvasH * 0.86 && plainTxt && plainTxt.length < 120) continue;

        /* Colored decorative shape or standalone shape box (without being main text slide body) */
        const isCalloutOrCard = fillHex && rect && (!phType || phType === 'body' && rect.height < canvasH * 0.45 && rect.left > 0) && prst && prst !== 'rect' || (fillHex && !plainTxt);
        if (isCalloutOrCard && rect) {
          boxes.push({
            id: `msppt-imp-${i}-${cIdx}-${Date.now().toString(36)}`,
            kind: 'shape',
            shapeType: mapOoxmlShape(prst),
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
            fill: fillHex || '#eef2ff',
            border: lineHex || fillHex || '#4f46e5',
            textColor: fillHex && hexToLuma(fillHex) < 128 ? '#ffffff' : '#0f172a',
            html: plainTxt ? `<p>${escapeHtml(plainTxt)}</p>` : '',
            zIndex: 16 + boxes.length
          });
          continue;
        }

        if (!txBody || !plainTxt) continue;
        const defaultRunColor = isDarkBg ? '#f8fafc' : null;
        const items = renderParagraphsHtml(txBody, defaultRunColor);
        items.forEach(item => {
          if (typeof item === 'string') {
            htmlParts.push(item);
          } else {
            const isTitle = !hasTitle && (phType === 'title' || phType === 'ctrTitle' || item.maxSz >= 22);
            if (isTitle) {
              hasTitle = true;
              htmlParts.push(`<h1${item.stAttr}>${item.html}</h1>`);
            } else {
              const cardBg = fillHex ? `background:${fillHex};padding:12px 16px;border-radius:8px;` : '';
              const extraStyle = cardBg ? ` style="${cardBg}${fillHex && hexToLuma(fillHex) < 128 ? 'color:#ffffff;' : ''}"` : item.stAttr;
              htmlParts.push(`<p${extraStyle}>${item.html}</p>`);
            }
          }
        });
      }

      /* 3. Speaker Notes */
      let notes = '';
      for (const rel of relsMap.values()) {
        if (/notesSlide/i.test(rel.type) && rel.target && zip.file(rel.target)) {
          const nDoc = parseXml(await zip.file(rel.target).async('string'));
          const noteParas = [];
          byLocal(nDoc.documentElement, 'sp').forEach(sp => {
            const ph = byLocal(sp, 'ph')[0];
            if (ph && ph.getAttribute('type') === 'sldNum') return;
            byLocal(sp, 'p').forEach(pn => {
              const txt = byLocal(pn, 't').map(t => t.textContent || '').join('').trim();
              if (txt) noteParas.push(txt);
            });
          });
          notes = noteParas.join('\n');
          break;
        }
      }

      if (htmlParts.some(h => h.includes('float:right'))) {
        htmlParts.push('<div style="clear:both;"></div>');
      }

      slides.push({
        html: htmlParts.join('') || `<h1>Slide ${i + 1}</h1><p></p>`,
        isSlide: true,
        theme: themeName,
        slideSize: isStandard ? 'standard' : 'wide',
        ...(bgStyle ? { bgStyle } : {}),
        transition,
        transitionDuration,
        ...(advanceAfter > 0 ? { advanceAfter } : {}),
        animation,
        staggerBullets,
        notes,
        drawing: null,
        boxes
      });
    }

    return slides.length ? slides : [{ html: `<h1>${escapeHtml(fileName || 'Presentation')}</h1><p></p>`, isSlide: true, theme: 'clean', drawing: null, boxes: [] }];
  }

  function installPresentations() {
    const previousStop = window.stopPresentation;
    window.startPresentation = startFromStart;
    window.startPresentationFromCurrent = startFromCurrent;
    window.stopPresentation = stopShow;
    window.presentStep = stepPresentation;
    window.extractKaakithamPptxSlides = extractKaakithamPptxSlides;
    window.KaakithamMsPpt = {
      renderChartSvg,
      renderSmartArtSvg,
      renderVectorShapeSvg,
      mergeSelectedShapes,
      getMasterConfig,
      previewSlideAnimations,
      previewSlideTransition,
      setTransition,
      setTransitionDuration,
      applyTransitionToAll,
      setSlideAnimation,
      setSlideStagger,
      getVisibleSlideIndexes: slideShowIndices,
      applyLayout,
      compareDecks: openCompareDecksPicker,
      compareDecksWithFile,
      compareDecksWithSlides: showDeckCompareModal
    };
    if (typeof window.renderPresentSlide === 'function') {
      const render = window.renderPresentSlide;
      window.renderPresentSlide = function () {
        const result = render.apply(this, arguments);
        decoratePresentation();
        return result;
      };
    }
    if (typeof previousStop === 'function') originalStopPresentation = previousStop;
  }

  let originalStopPresentation = null;

  function installKeyboard() {
    document.addEventListener('keydown', event => {
      if (event.key === 'F5' && typeof viewMode !== 'undefined' && viewMode === 'editor' && pages.some(isSlidePage)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (event.shiftKey) startFromCurrent();
        else startFromStart();
        return;
      }
      const overlay = $('presentOverlay');
      if (overlay && overlay.classList.contains('open')) {
        if (event.key === 'b' || event.key === 'B') {
          event.preventDefault();
          toggleScreenBlank('black');
        } else if (event.key === 'w' || event.key === 'W') {
          event.preventDefault();
          toggleScreenBlank('white');
        }
      }
    }, true);
  }

  function init() {
    installStyles();
    makeRibbon();
    buildSidebarAnimationInspector();
    bindSelection();
    wrapRenderers();
    installGlobalHooks();
    installCommands();
    installPresentations();
    installKeyboard();
    updateRibbonVisibility();
    applySlideStyles();
    buildSpeakerNotes();
    if ($('editRibbon') && typeof MutationObserver === 'function') {
      const observer = new MutationObserver(updateRibbonVisibility);
      observer.observe($('editRibbon'), { attributes: true, attributeFilter: ['class'] });
    }
  }

  init();
})();
