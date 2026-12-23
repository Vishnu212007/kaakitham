/* PowerPoint-style slide layouts, transitions, and speaker notes. */
(function () {
  const $ = id => document.getElementById(id);
  const style = document.createElement('style');
  style.textContent = [
    '.ppt-pro-controls{display:none;}',
    '.ppt-pro-notes{display:flex;flex-direction:column;gap:6px;margin:10px auto 24px;width:min(960px,100%);padding:10px 12px;border:1px solid var(--border);border-radius:var(--radius-md);background:var(--bg-surface);}',
    '.ppt-pro-notes label{font-size:.76rem;font-weight:700;color:var(--text-secondary);}',
    '.ppt-pro-notes textarea{width:100%;min-height:76px;resize:vertical;font:inherit;font-size:.84rem;color:var(--text-main);background:var(--bg-subtle);border:1px solid var(--border);border-radius:var(--radius-sm);padding:8px;}',
    '.ppt-pro-present-notes{position:fixed;left:8vw;right:8vw;bottom:76px;z-index:1001;max-height:28vh;overflow:auto;white-space:pre-wrap;padding:16px 20px;border:1px solid rgba(255,255,255,.2);border-radius:12px;background:rgba(15,23,42,.92);color:#fff;font-size:1rem;line-height:1.55;}',
    '.ppt-pro-present-notes[hidden]{display:none;}',
    '.ppt-pro-two-columns{display:grid;grid-template-columns:1fr 1fr;gap:28px;}',
    '.ppt-pro-comparison{display:grid;grid-template-columns:1fr 1fr;gap:18px;}',
    '.ppt-pro-comparison>div{border:1px solid currentColor;border-radius:12px;padding:20px;min-height:200px;}',
    '.ppt-pro-image-placeholder{height:250px;display:grid;place-items:center;border:2px dashed currentColor;border-radius:12px;opacity:.65;}',
    '@media(max-width:600px){.ppt-pro-controls{flex-wrap:wrap;}.ppt-pro-notes{width:100%;}.ppt-pro-present-notes{left:4vw;right:4vw;bottom:80px;}}'
  ].join('');
  document.head.appendChild(style);

  const ribbon = $('editRibbon');
  if (ribbon) {
    const controls = document.createElement('div');
    controls.className = 'ppt-pro-controls';
    controls.id = 'pptProControls';
    controls.innerHTML = [
      '<div class="ribbon-sep"></div>',
      '<select class="ribbon-select input-sm" id="pptProLayout" aria-label="Slide layout" title="Slide Layout">',
      '<option value="">Slide Layout</option><option value="title">Title Slide</option>',
      '<option value="content">Title &amp; Content</option><option value="columns">Two Columns</option>',
      '<option value="comparison">Comparison</option><option value="image-caption">Image + Caption</option>',
      '<option value="blank">Blank</option></select>',
      '<select class="ribbon-select input-sm" id="pptProTransition" aria-label="Slide transition" title="Slide Transition">',
      '<option value="none">Transition: None</option><option value="fade">Fade</option>',
      '<option value="slide">Slide</option><option value="zoom">Zoom</option></select>',
      '<button class="tool-btn" type="button" id="pptProNotesToggle">Speaker Notes</button>'
    ].join('');
    ribbon.appendChild(controls);
    $('pptProLayout').addEventListener('change', event => {
      if (event.target.value) applyLayout(event.target.value);
    });
    $('pptProTransition').addEventListener('change', event => setTransition(event.target.value));
    $('pptProNotesToggle').addEventListener('click', () => {
      const panel = document.querySelector('.ppt-pro-notes');
      if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
      else showToast('Speaker notes are available when a slide is active');
    });
  }

  function getPagesList() {
    if (typeof pages !== 'undefined' && Array.isArray(pages)) return pages;
    if (Array.isArray(window.pages)) return window.pages;
    return [];
  }

  function getActiveSlide() {
    const list = getPagesList();
    const idx = typeof activePageIndex === 'number' ? activePageIndex : 0;
    return list[idx] || null;
  }

  function applyLayout(layout) {
    const page = getActiveSlide();
    if (!page || !page.isSlide) return showToast('Select a slide first');
    if (!['title', 'content', 'columns', 'comparison', 'image-caption', 'blank'].includes(layout)) return;
    const source = document.createElement('div');
    source.innerHTML = page.html || '';
    const heading = source.querySelector('h1,h2,h3');
    const title = heading ? heading.innerHTML : 'Slide Title';
    if (heading) heading.remove();
    const blocks = Array.from(source.childNodes).filter(node => {
      return node.nodeType === Node.ELEMENT_NODE || (node.textContent || '').trim();
    });
    const serializeBlock = node => {
      if (node.nodeType === Node.ELEMENT_NODE) return node.outerHTML;
      const wrapper = document.createElement('div');
      wrapper.textContent = node.textContent || '';
      return wrapper.innerHTML;
    };
    const splitAt = Math.ceil(blocks.length / 2);
    const leftContent = blocks.slice(0, splitAt).map(serializeBlock).join('');
    const rightContent = blocks.slice(splitAt).map(serializeBlock).join('');
    const content = blocks.map(serializeBlock).join('');
    const hasImage = source.querySelector('img');
    const layouts = {
      title: `<h1>${title === 'Slide Title' ? 'Presentation Title' : title}</h1>${content || '<p style="font-size:1.4em">Subtitle</p>'}`,
      content: `<h1>${title}</h1><div class="ppt-pro-layout-content">${content || '<ul><li>Key point</li><li>Supporting detail</li></ul>'}</div>`,
      columns: `<h1>${title}</h1><div class="ppt-pro-two-columns"><div>${leftContent || '<h2>Left Column</h2><p>Content</p>'}</div><div>${rightContent || '<h2>Right Column</h2><p>Content</p>'}</div></div>`,
      comparison: `<h1>${title === 'Slide Title' ? 'Comparison' : title}</h1><div class="ppt-pro-comparison"><div><h2>Option A</h2>${leftContent || '<p>Details</p>'}</div><div><h2>Option B</h2>${rightContent || '<p>Details</p>'}</div></div>`,
      'image-caption': `<h1>${title === 'Slide Title' ? 'Image + Caption' : title}</h1>${hasImage ? content : `<div class="ppt-pro-image-placeholder">Insert an image here</div><p style="text-align:center">Caption</p>${content}`}`,
      blank: '<p></p>'
    };
    page.html = layouts[layout];
    page.slideLayout = layout;
    renderPages();
    pushHistorySnapshot();
    scheduleAutosave();
  }

  function setTransition(transition) {
    const page = getActiveSlide();
    if (!page || !page.isSlide) return showToast('Select a slide first');
    page.transition = ['none', 'fade', 'slide', 'zoom'].includes(transition) ? transition : 'none';
    pushHistorySnapshot();
    scheduleAutosave();
  }

  function renderSpeakerNotes() {
    document.querySelectorAll('.ppt-pro-notes').forEach(panel => {
      clearTimeout(panel._historyTimer);
      panel.remove();
    });
    const page = getActiveSlide();
    if (!page || !page.isSlide || viewMode !== 'editor') return;
    const idx = typeof activePageIndex === 'number' ? activePageIndex : 0;
    const card = document.querySelectorAll('#pagesWrapper .doc-page')[idx];
    const frame = card && card.closest('.page-frame');
    if (!frame) return;
    const panel = document.createElement('div');
    panel.className = 'ppt-pro-notes';
    const label = document.createElement('label');
    label.textContent = 'Speaker Notes';
    const textarea = document.createElement('textarea');
    textarea.value = typeof page.notes === 'string' ? page.notes : '';
    textarea.placeholder = 'Notes for this slide (not shown on the slide itself)';
    textarea.setAttribute('aria-label', 'Speaker notes for active slide');
    textarea.addEventListener('input', () => {
      page.notes = textarea.value;
      scheduleAutosave();
      clearTimeout(panel._historyTimer);
      panel._historyTimer = setTimeout(() => pushHistorySnapshot(), 500);
    });
    panel.append(label, textarea);
    frame.appendChild(panel);
  }

  if (typeof window.renderPages === 'function') {
    const previousRenderPages = window.renderPages;
    window.renderPages = function () {
      previousRenderPages.apply(this, arguments);
      syncSlideControls();
    };
  }

  function syncSlideControls() {
    const page = getActiveSlide();
    const controls = $('pptProControls');
    if (controls) controls.style.display = typeof viewMode !== 'undefined' && viewMode === 'editor' && page && page.isSlide ? 'inline-flex' : 'none';
    const layout = $('pptProLayout');
    const transition = $('pptProTransition');
    if (page && page.isSlide) {
      if (layout) layout.value = page.slideLayout || '';
      if (transition) transition.value = page.transition || 'none';
    }
    renderSpeakerNotes();
  }

  if (typeof window.updateModeUI === 'function') {
    const previousUpdateModeUI = window.updateModeUI;
    window.updateModeUI = function () {
      previousUpdateModeUI.apply(this, arguments);
      syncSlideControls();
    };
  }

  const presentOverlay = $('presentOverlay');
  if (presentOverlay) {
    const controls = presentOverlay.querySelector('.present-controls');
    const exit = controls && controls.querySelector('button:last-child');
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'btn btn-sm ppt-pro-present-notes-toggle';
    toggle.textContent = 'Notes';
    toggle.setAttribute('aria-pressed', 'false');
    const notes = document.createElement('div');
    notes.className = 'ppt-pro-present-notes';
    notes.hidden = true;
    notes.setAttribute('aria-live', 'polite');
    toggle.addEventListener('click', () => {
      notes.hidden = !notes.hidden;
      toggle.setAttribute('aria-pressed', String(!notes.hidden));
    });
    if (controls) controls.insertBefore(toggle, exit || null);
    presentOverlay.appendChild(notes);

    if (typeof window.renderPresentSlide === 'function') {
      const previousRenderPresentSlide = window.renderPresentSlide;
      window.renderPresentSlide = function () {
        previousRenderPresentSlide.apply(this, arguments);
        const list = getPagesList();
        const page = typeof presentIndex === 'number' ? list[presentIndex] : null;
        notes.textContent = page && typeof page.notes === 'string' && page.notes.trim()
          ? page.notes
          : 'No speaker notes for this slide.';
        const wrap = $('presentSlideWrap');
        const card = wrap ? wrap.querySelector('.doc-page') : null;
        const transition = page && page.transition;
        if (!card || !transition || transition === 'none' || typeof card.animate !== 'function') return;
        const options = {
          fade: [{ opacity: 0 }, { opacity: 1 }],
          slide: [{ opacity: 0, translate: '28px 0' }, { opacity: 1, translate: '0 0' }],
          zoom: [{ opacity: 0, scale: '0.94' }, { opacity: 1, scale: '1' }]
        }[transition];
        if (options) card.animate(options, { duration: 360, easing: 'ease-out' });
      };
    }
  }

  if (typeof window.buildPaletteCommands === 'function') {
    const previousBuildPalette = window.buildPaletteCommands;
    window.buildPaletteCommands = function () {
      previousBuildPalette.apply(this, arguments);
      if (typeof paletteItems === 'undefined' || !Array.isArray(paletteItems)) return;
      const commands = [
        { label: 'Slide Layout: Title Slide', run: () => applyLayout('title') },
        { label: 'Slide Layout: Title & Content', run: () => applyLayout('content') },
        { label: 'Slide Layout: Two Columns', run: () => applyLayout('columns') },
        { label: 'Slide Layout: Comparison', run: () => applyLayout('comparison') },
        { label: 'Slide Layout: Image + Caption', run: () => applyLayout('image-caption') },
        { label: 'Slide Layout: Blank', run: () => applyLayout('blank') },
        { label: 'Slide Transition: None', run: () => setTransition('none') },
        { label: 'Slide Transition: Fade', run: () => setTransition('fade') },
        { label: 'Slide Transition: Slide', run: () => setTransition('slide') },
        { label: 'Slide Transition: Zoom', run: () => setTransition('zoom') },
        { label: 'Edit Speaker Notes', run: () => {
          const panel = document.querySelector('.ppt-pro-notes');
          if (panel) panel.querySelector('textarea').focus();
          else showToast('Select a slide first');
        } }
      ];
      commands.forEach(command => {
        if (!paletteItems.some(item => item && item.label === command.label)) paletteItems.push({ kbd: '', ...command });
      });
    };
  }

  syncSlideControls();
})();
