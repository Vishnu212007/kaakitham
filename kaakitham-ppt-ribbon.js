/*!
 * Kaakitham MS PowerPoint-Exact 9-Tab Ribbon & PPT Mode Isolation (Phase 1)
 * Exact MS PowerPoint tab order:
 *   Home | Insert | Design | Transitions | Animations | Slide Show | Record | Review | View | [Shape Format]
 *
 * Also fixes:
 *   - Right-sidebar PDF leak when switching to PPT mode (hides PDF-only cards cleanly).
 *   - Working New Slide 9-Layout Gallery, Table 6x6 Grid, Shapes Gallery, Live Transitions Preview,
 *     Live Element Animations, Gridlines/Guides/Grayscale/Slide Sorter, Reading Order & Inspect Without Color.
 */
(function (global) {
  'use strict';

  if (global.__kaakithamPptRibbonLoaded) return;
  global.__kaakithamPptRibbonLoaded = true;

  let ribbonEl = null;
  let activeTab = 'home';
  let selectedSlideObj = null;
  let openPopupEl = null;
  let dockTimer = null;
  let viewState = {
    sorter: false,
    gridlines: false,
    guides: false,
    grayscale: 'color', // 'color' | 'gray' | 'bw'
    readingOrder: false,
    transition: 'fade',
    duration: 0.6
  };

  // =========================================================================
  // 1. STYLES (CRISP MS POWERPOINT RIBBON AESTHETIC)
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('kk-msribbon-styles')) return;
    const style = document.createElement('style');
    style.id = 'kk-msribbon-styles';
    style.textContent = `
      #kk-ms-ppt-ribbon {
        position: relative; z-index: 900; width: 100%; box-sizing: border-box;
        background: #f3f2f1; border-bottom: 1px solid #d1d5db;
        font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
        color: #1f2937; user-select: none;
      }
      .kk-msr-tabbar {
        display: flex; align-items: center; gap: 2px;
        padding: 4px 12px 0; background: #ffffff; border-bottom: 1px solid #e5e7eb;
        overflow-x: auto; scrollbar-width: none;
      }
      .kk-msr-tabbar::-webkit-scrollbar { display: none; }
      .kk-msr-tab {
        border: none; background: transparent; color: #374151;
        padding: 6px 12px; font-size: 12.5px; font-weight: 600; cursor: pointer;
        border-bottom: 2.5px solid transparent; transition: all .12s; white-space: nowrap;
      }
      .kk-msr-tab:hover { color: #b7472a; background: #fef2f2; border-radius: 5px 5px 0 0; }
      .kk-msr-tab.active { color: #b7472a; border-bottom-color: #b7472a; font-weight: 700; }
      .kk-msr-tab.contextual {
        color: #c2410c; background: #fff7ed; border-radius: 5px 5px 0 0; margin-left: 6px;
      }
      .kk-msr-tab.contextual.active { background: #ea580c; color: #fff; border-bottom-color: #9a3412; }

      .kk-msr-strip {
        display: flex; align-items: stretch; gap: 0;
        padding: 6px 10px 4px; background: #f8fafc;
        overflow-x: auto; scrollbar-width: thin; min-height: 62px;
      }
      .kk-msr-group {
        display: flex; flex-direction: column; justify-content: space-between;
        padding: 0 10px; border-right: 1px solid #e2e8f0; flex-shrink: 0;
      }
      .kk-msr-group:last-child { border-right: none; }
      .kk-msr-items {
        display: flex; align-items: center; gap: 4px; flex: 1;
      }
      .kk-msr-glabel {
        font-size: 9.5px; font-weight: 700; color: #64748b; text-align: center;
        text-transform: uppercase; letter-spacing: 0.04em; margin-top: 3px;
      }
      .kk-msr-btn {
        display: inline-flex; flex-direction: column; align-items: center; justify-content: center;
        gap: 2px; min-width: 48px; padding: 5px 7px; border-radius: 6px;
        border: 1px solid transparent; background: transparent; color: #1e293b;
        font-size: 11px; font-weight: 600; cursor: pointer; transition: all .12s;
        white-space: nowrap;
      }
      .kk-msr-btn .ico { font-size: 16px; line-height: 1; }
      .kk-msr-btn:hover { background: #ffffff; border-color: #cbd5e1; box-shadow: 0 1px 3px rgba(0,0,0,0.06); }
      .kk-msr-btn.active { background: #ffedd5; border-color: #fb923c; color: #9a3412; }
      .kk-msr-btn.accent {
        background: linear-gradient(135deg, #ea580c, #dc2626); color: #fff; border-color: #ea580c;
      }
      .kk-msr-btn.accent:hover { filter: brightness(1.06); }

      /* Dropdown Galleries (New Slide Layouts, Table Grid, Shapes, Merge) */
      .kk-msr-popup {
        position: fixed; z-index: 999990; background: #ffffff;
        border: 1px solid #cbd5e1; border-radius: 10px;
        box-shadow: 0 16px 40px rgba(15,23,42,0.22);
        padding: 10px; min-width: 240px; max-width: 360px;
        font-family: "Segoe UI", system-ui, sans-serif;
      }
      .kk-msr-pop-title {
        font-size: 11px; font-weight: 800; color: #475569;
        text-transform: uppercase; letter-spacing: 0.05em; margin: 0 0 8px;
      }
      .kk-msr-layout-grid {
        display: grid; grid-template-columns: repeat(3, 1fr); gap: 7px;
      }
      .kk-msr-layout-card {
        border: 1px solid #cbd5e1; border-radius: 7px; background: #f8fafc;
        padding: 6px; cursor: pointer; text-align: center; transition: all .12s;
      }
      .kk-msr-layout-card:hover { border-color: #ea580c; background: #fff7ed; }
      .kk-msr-layout-thumb {
        width: 100%; aspect-ratio: 16/9; background: #fff; border: 1px solid #e2e8f0;
        border-radius: 3px; margin-bottom: 4px; position: relative; overflow: hidden;
      }
      .kk-msr-layout-name { font-size: 10px; font-weight: 700; color: #1e293b; }

      .kk-msr-tbl-grid {
        display: grid; grid-template-columns: repeat(6, 22px); gap: 3px; justify-content: center;
      }
      .kk-msr-tbl-cell {
        width: 22px; height: 22px; border: 1px solid #cbd5e1; border-radius: 3px;
        background: #fff; cursor: pointer;
      }
      .kk-msr-tbl-cell.hi { background: #fed7aa; border-color: #ea580c; }

      .kk-msr-shape-grid {
        display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px;
      }
      .kk-msr-shape-item {
        border: 1px solid #e2e8f0; border-radius: 7px; background: #f8fafc;
        padding: 8px 4px; cursor: pointer; text-align: center; font-size: 11px; font-weight: 600;
      }
      .kk-msr-shape-item:hover { background: #fff7ed; border-color: #ea580c; color: #9a3412; }

      /* View Modifiers on PPT Slides */
      body.kk-view-gridlines #pagesWrapper .doc-page.ppt-slide::after {
        content: ""; position: absolute; inset: 0; pointer-events: none; z-index: 40;
        background-image: linear-gradient(to right, rgba(99,102,241,0.16) 1px, transparent 1px),
                          linear-gradient(to bottom, rgba(99,102,241,0.16) 1px, transparent 1px);
        background-size: 32px 32px;
      }
      body.kk-view-guides #pagesWrapper .doc-page.ppt-slide::before {
        content: ""; position: absolute; inset: 0; pointer-events: none; z-index: 41;
        background:
          linear-gradient(to right, transparent calc(50% - 0.5px), rgba(234,88,12,0.55) 50%, transparent calc(50% + 0.5px)),
          linear-gradient(to bottom, transparent calc(50% - 0.5px), rgba(234,88,12,0.55) 50%, transparent calc(50% + 0.5px));
      }
      body.kk-view-gray #pagesWrapper .doc-page.ppt-slide { filter: grayscale(100%); }
      body.kk-view-bw #pagesWrapper .doc-page.ppt-slide { filter: grayscale(100%) contrast(185%); }
      body.kk-view-sorter #pagesWrapper {
        display: grid !important; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)) !important;
        gap: 18px !important; padding: 18px !important; align-items: start !important;
      }
      body.kk-view-sorter #pagesWrapper .doc-page.ppt-slide {
        transform: none !important; width: 100% !important; min-height: 180px !important;
        height: auto !important; aspect-ratio: 16 / 9; overflow: hidden;
      }

      /* Live Transition & Animation Keyframes */
      @keyframes kkTrFade { from { opacity: 0; } to { opacity: 1; } }
      @keyframes kkTrPush { from { transform: translateX(60px); opacity: 0.2; } to { transform: none; opacity: 1; } }
      @keyframes kkTrWipe { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0 0 0 0); } }
      @keyframes kkTrZoom { from { transform: scale(0.72); opacity: 0; } to { transform: scale(1); opacity: 1; } }
      @keyframes kkTrFlip { from { transform: perspective(900px) rotateY(-85deg); opacity: 0.2; } to { transform: none; opacity: 1; } }
      @keyframes kkAnPulse { 0%,100% { transform: scale(1); } 50% { transform: scale(1.08); } }
      @keyframes kkAnSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      @keyframes kkAnBounce { 0%,100% { transform: translateY(0); } 40% { transform: translateY(-20px); } 70% { transform: translateY(-8px); } }

      .kk-ro-badge {
        position: absolute; top: -8px; left: -8px; z-index: 999;
        width: 22px; height: 22px; border-radius: 50%;
        background: #ea580c; color: #fff; font-size: 11px; font-weight: 800;
        display: flex; align-items: center; justify-content: center;
        box-shadow: 0 2px 6px rgba(0,0,0,0.3); pointer-events: none;
      }
    `;
    document.head.appendChild(style);
  }

  function toast(msg) {
    let el = document.getElementById('kk-pm-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'kk-pm-toast';
      el.style.cssText = 'position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:999999;background:#0f172a;color:#fff;padding:9px 16px;border-radius:10px;font-size:12.5px;font-weight:700;box-shadow:0 10px 28px rgba(15,23,42,0.35);';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.opacity = '1';
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.style.opacity = '0'; }, 2400);
  }

  function isPptModeActive() {
    return !!(
      document.querySelector('#pagesWrapper .doc-page.ppt-slide') ||
      document.querySelector('#kkt-ppt-root:not([style*="display: none"])')
    );
  }

  function getActiveSlide() {
    const slides = Array.from(document.querySelectorAll('#pagesWrapper .doc-page.ppt-slide'));
    if (!slides.length) return null;
    const active = slides.find(s => s.classList.contains('active'));
    if (active) return active;
    const idx = typeof global.activePageIndex === 'number' ? global.activePageIndex : 0;
    return slides[Math.max(0, Math.min(idx, slides.length - 1))] || slides[0];
  }

  // =========================================================================
  // 2. FIX RIGHT-SIDEBAR PDF LEAK IN PPT MODE
  // =========================================================================
  const PDF_ONLY_KEYWORDS = [
    'Header / Footer & Page #',
    'Rotate Page 90',
    'Fill / Extract PDF Forms',
    'Export Form Data',
    'Import Form Data',
    'Reader Mode',
    'Annotation Review Panel',
    'Batch Convert Files',
    'Export Page Images',
    'Web Capture & Clipper',
    'Extract / Split Pages to PDF',
    'Images to PDF',
    'Camera Scan',
    'QR Scan'
  ];

  function fixRightSidebarMode() {
    try {
      const isPpt = isPptModeActive();
      const buttons = document.querySelectorAll('button');
      buttons.forEach(btn => {
        const rect = btn.getBoundingClientRect();
        // Only touch right-sidebar elements
        if (rect.width === 0 || rect.left < window.innerWidth * 0.62) return;
        const txt = (btn.textContent || '').trim();
        if (!PDF_ONLY_KEYWORDS.some(k => txt.includes(k))) return;
        const card = btn.closest('section, .sidebar-section, .panel-card, div');
        if (!card) return;
        // Hide the specific PDF control or its small container in PPT mode
        if (isPpt) {
          btn.dataset.kkHiddenInPpt = '1';
          btn.style.display = 'none';
          if (card.children.length <= 5 && !card.querySelector('#kk-pptmask-sidecard')) {
            const allHidden = Array.from(card.querySelectorAll('button')).every(b => b.style.display === 'none');
            if (allHidden) {
              card.dataset.kkHiddenCardInPpt = '1';
              card.style.display = 'none';
            }
          }
        } else {
          if (btn.dataset.kkHiddenInPpt === '1') {
            btn.style.display = '';
            delete btn.dataset.kkHiddenInPpt;
          }
          if (card.dataset.kkHiddenCardInPpt === '1') {
            card.style.display = '';
            delete card.dataset.kkHiddenCardInPpt;
          }
        }
      });
    } catch (_) {}
  }

  // =========================================================================
  // 3. SLIDE CREATION (9 MS PPT LAYOUTS), SHAPES & TABLE INSERTION
  // =========================================================================
  const SLIDE_LAYOUTS = [
    { id: 'title', name: 'Title Slide', html: '<h1 contenteditable="true" style="font-size:44px;font-weight:800;text-align:center;margin-top:16%;color:#0f172a;">Click to add title</h1><p contenteditable="true" style="font-size:20px;text-align:center;color:#475569;margin-top:12px;">Click to add subtitle</p>' },
    { id: 'title_content', name: 'Title & Content', html: '<h2 contenteditable="true" style="font-size:32px;font-weight:800;margin:28px 40px 14px;color:#0f172a;">Click to add title</h2><ul contenteditable="true" style="font-size:19px;margin:0 60px;line-height:1.7;color:#334155;"><li>Click to add text</li><li>Second bullet point</li></ul>' },
    { id: 'section', name: 'Section Header', html: '<div style="margin-top:22%;padding:0 54px;border-left:6px solid #ea580c;"><h1 contenteditable="true" style="font-size:42px;font-weight:800;color:#0f172a;margin:0;">Section Title</h1><p contenteditable="true" style="font-size:18px;color:#64748b;margin-top:8px;">Section subtitle or summary</p></div>' },
    { id: 'two_content', name: 'Two Content', html: '<h2 contenteditable="true" style="font-size:30px;font-weight:800;margin:24px 36px 14px;">Click to add title</h2><div style="display:grid;grid-template-columns:1fr 1fr;gap:24px;margin:0 36px;"><div contenteditable="true" style="border:1px dashed #cbd5e1;border-radius:10px;padding:18px;min-height:240px;">• Left column content</div><div contenteditable="true" style="border:1px dashed #cbd5e1;border-radius:10px;padding:18px;min-height:240px;">• Right column content</div></div>' },
    { id: 'comparison', name: 'Comparison', html: '<h2 contenteditable="true" style="font-size:30px;font-weight:800;margin:22px 36px 12px;">Comparison Title</h2><div style="display:grid;grid-template-columns:1fr 1fr;gap:22px;margin:0 36px;"><div style="border:1px solid #e2e8f0;border-radius:10px;padding:16px;"><h3 contenteditable="true" style="margin:0 0 8px;color:#ea580c;">Option A</h3><p contenteditable="true" style="margin:0;color:#334155;">Add comparison details</p></div><div style="border:1px solid #e2e8f0;border-radius:10px;padding:16px;"><h3 contenteditable="true" style="margin:0 0 8px;color:#2563eb;">Option B</h3><p contenteditable="true" style="margin:0;color:#334155;">Add comparison details</p></div></div>' },
    { id: 'title_only', name: 'Title Only', html: '<h2 contenteditable="true" style="font-size:34px;font-weight:800;margin:28px 40px;color:#0f172a;">Click to add title</h2>' },
    { id: 'blank', name: 'Blank', html: '' },
    { id: 'content_caption', name: 'Content w/ Caption', html: '<div style="display:grid;grid-template-columns:1fr 1.6fr;gap:24px;margin:34px 36px;height:78%;"><div contenteditable="true"><h2 style="font-size:26px;font-weight:800;margin:0 0 10px;">Caption Title</h2><p style="color:#475569;">Add description text here.</p></div><div contenteditable="true" style="border:1px dashed #cbd5e1;border-radius:10px;padding:20px;display:flex;align-items:center;justify-content:center;color:#94a3b8;">Drop chart, image, or visual</div></div>' },
    { id: 'pic_caption', name: 'Picture w/ Caption', html: '<div style="margin:24px 36px;"><div style="height:240px;border:1.5px dashed #cbd5e1;border-radius:12px;background:#f8fafc;display:flex;align-items:center;justify-content:center;color:#64748b;font-weight:700;">Picture Area (Use Insert → Pictures)</div><h3 contenteditable="true" style="margin:14px 0 4px;font-size:24px;">Picture Title</h3><p contenteditable="true" style="margin:0;color:#64748b;">Caption description</p></div>' }
  ];

  function addSlideWithLayout(layoutId) {
    const layout = SLIDE_LAYOUTS.find(l => l.id === layoutId) || SLIDE_LAYOUTS[0];
    const wrapper = document.getElementById('pagesWrapper');
    if (!wrapper) {
      if (typeof global.createNewDocument === 'function') global.createNewDocument('ppt');
      return;
    }
    const existing = wrapper.querySelectorAll('.doc-page.ppt-slide');
    const slide = document.createElement('div');
    slide.className = 'doc-page ppt-slide active';
    slide.style.position = 'relative';
    slide.innerHTML = layout.html;
    existing.forEach(s => s.classList.remove('active'));
    wrapper.appendChild(slide);
    slide.scrollIntoView({ behavior: 'smooth', block: 'center' });
    toast(`Added "${layout.name}" slide (Slide ${existing.length + 1}).`);
  }

  function insertDraggableShape(kind) {
    const slide = getActiveSlide();
    if (!slide) return toast('Open a PPT slide first.');
    if (getComputedStyle(slide).position === 'static') slide.style.position = 'relative';

    const box = document.createElement('div');
    box.className = 'floating-shape kk-msr-shape';
    box.style.cssText = 'position:absolute;left:22%;top:24%;width:240px;height:140px;z-index:25;cursor:move;display:flex;align-items:center;justify-content:center;box-sizing:border-box;';

    if (kind === 'textbox') {
      box.style.background = 'transparent';
      box.style.border = '1.5px dashed #94a3b8';
      box.innerHTML = '<div contenteditable="true" style="width:100%;height:100%;padding:8px;font-size:24px;font-weight:700;color:#0f172a;outline:none;">Type text here</div>';
    } else if (kind === 'wordart') {
      box.style.background = 'transparent';
      box.innerHTML = '<div contenteditable="true" style="font-size:44px;font-weight:900;background:linear-gradient(135deg,#ea580c,#7c3aed);-webkit-background-clip:text;-webkit-text-fill-color:transparent;outline:none;">WordArt Title</div>';
    } else {
      const svgs = {
        rect: '<rect x="4" y="4" width="192" height="112" fill="#3b82f6" stroke="#1d4ed8" stroke-width="3"/>',
        roundrect: '<rect x="4" y="4" width="192" height="112" rx="20" fill="#6366f1" stroke="#4338ca" stroke-width="3"/>',
        circle: '<ellipse cx="100" cy="60" rx="94" ry="54" fill="#10b981" stroke="#047857" stroke-width="3"/>',
        triangle: '<polygon points="100,6 194,114 6,114" fill="#f59e0b" stroke="#b45309" stroke-width="3"/>',
        arrow: '<polygon points="8,36 130,36 130,12 194,60 130,108 130,84 8,84" fill="#ea580c" stroke="#9a3412" stroke-width="3"/>',
        star: '<polygon points="100,6 124,44 170,48 134,76 146,114 100,92 54,114 66,76 30,48 76,44" fill="#eab308" stroke="#a16207" stroke-width="3"/>',
        callout: '<path d="M12,10 H188 A8,8 0 0 1 196,18 V82 A8,8 0 0 1 188,90 H72 L40,114 L48,90 H12 A8,8 0 0 1 4,82 V18 A8,8 0 0 1 12,10 Z" fill="#0ea5e9" stroke="#0369a1" stroke-width="3"/>',
        line: '<line x1="8" y1="60" x2="192" y2="60" stroke="#0f172a" stroke-width="5" stroke-linecap="round"/>'
      };
      box.innerHTML = `<svg viewBox="0 0 200 120" preserveAspectRatio="none" style="width:100%;height:100%;pointer-events:none;">${svgs[kind] || svgs.rect}</svg>`;
    }

    // Simple drag & corner resize
    const handle = document.createElement('div');
    handle.style.cssText = 'position:absolute;right:-5px;bottom:-5px;width:12px;height:12px;border-radius:50%;background:#ea580c;border:2px solid #fff;cursor:nwse-resize;';
    box.appendChild(handle);

    box.addEventListener('pointerdown', (e) => {
      if (e.target === handle || e.target.isContentEditable) return;
      e.preventDefault();
      selectedSlideObj = box;
      renderRibbon();
      const sx = e.clientX, sy = e.clientY, sl = box.offsetLeft, st = box.offsetTop;
      box.setPointerCapture(e.pointerId);
      const mv = (ev) => { box.style.left = (sl + ev.clientX - sx) + 'px'; box.style.top = (st + ev.clientY - sy) + 'px'; };
      const up = () => { box.removeEventListener('pointermove', mv); box.removeEventListener('pointerup', up); };
      box.addEventListener('pointermove', mv);
      box.addEventListener('pointerup', up);
    });

    handle.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      const sx = e.clientX, sy = e.clientY, sw = box.offsetWidth, sh = box.offsetHeight;
      handle.setPointerCapture(e.pointerId);
      const mv = (ev) => { box.style.width = Math.max(50, sw + ev.clientX - sx) + 'px'; box.style.height = Math.max(36, sh + ev.clientY - sy) + 'px'; };
      const up = () => { handle.removeEventListener('pointermove', mv); handle.removeEventListener('pointerup', up); };
      handle.addEventListener('pointermove', mv);
      handle.addEventListener('pointerup', up);
    });

    slide.appendChild(box);
    selectedSlideObj = box;
    renderRibbon();
    toast(`Inserted ${kind} onto active slide.`);
  }

  function insertTableOnSlide(rows, cols) {
    const slide = getActiveSlide();
    if (!slide) return toast('Open a PPT slide first.');
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:absolute;left:12%;top:26%;width:76%;z-index:20;';
    let html = '<table style="width:100%;border-collapse:collapse;background:#fff;font-size:14px;">';
    for (let r = 0; r < rows; r++) {
      html += '<tr>';
      for (let c = 0; c < cols; c++) {
        const bg = r === 0 ? '#1e293b' : (r % 2 ? '#f8fafc' : '#ffffff');
        const col = r === 0 ? '#ffffff' : '#0f172a';
        html += `<td contenteditable="true" style="border:1px solid #cbd5e1;padding:8px 10px;background:${bg};color:${col};font-weight:${r === 0 ? 700 : 500};">${r === 0 ? 'Col ' + (c + 1) : 'Cell'}</td>`;
      }
      html += '</tr>';
    }
    html += '</table>';
    wrap.innerHTML = html;
    slide.appendChild(wrap);
    toast(`Inserted ${rows}x${cols} table.`);
  }

  function previewTransition(name) {
    viewState.transition = name;
    const slide = getActiveSlide();
    if (!slide) return;
    const map = { fade: 'kkTrFade', push: 'kkTrPush', wipe: 'kkTrWipe', zoom: 'kkTrZoom', flip: 'kkTrFlip', morph: 'kkTrZoom', curtains: 'kkTrWipe', cube: 'kkTrFlip', orbit: 'kkTrZoom', airplane: 'kkTrPush' };
    const kf = map[name] || 'kkTrFade';
    slide.style.animation = 'none';
    void slide.offsetWidth;
    slide.style.animation = `${kf} ${viewState.duration}s ease`;
    slide.dataset.kkTransition = name;
    toast(`Transition "${name}" applied (${viewState.duration}s).`);
  }

  function previewElementAnim(name) {
    const target = selectedSlideObj || getActiveSlide()?.querySelector('.floating-shape, .kk-mshape-el, h1, h2');
    if (!target) return toast('Click a shape or text on the slide first.');
    const map = { appear: 'kkTrFade', fade: 'kkTrFade', flyin: 'kkTrPush', zoom: 'kkTrZoom', pulse: 'kkAnPulse', spin: 'kkAnSpin', bounce: 'kkAnBounce' };
    target.style.animation = 'none';
    void target.offsetWidth;
    target.style.animation = `${map[name] || 'kkTrFade'} 0.7s ease`;
    toast(`Animated element with "${name}".`);
  }

  function toggleReadingOrder() {
    viewState.readingOrder = !viewState.readingOrder;
    document.querySelectorAll('.kk-ro-badge').forEach(b => b.remove());
    if (viewState.readingOrder) {
      const slide = getActiveSlide();
      if (!slide) return;
      let idx = 1;
      slide.querySelectorAll('h1, h2, p, ul, table, .floating-shape, .kk-mshape-el, .kk-vtm-layer').forEach(el => {
        if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
        const b = document.createElement('span');
        b.className = 'kk-ro-badge';
        b.textContent = String(idx++);
        el.appendChild(b);
      });
      toast(`Reading Order overlay ON (${idx - 1} items).`);
    } else {
      toast('Reading Order overlay OFF.');
    }
  }

  // =========================================================================
  // 4. POPUP GALLERIES (NEW SLIDE, TABLE GRID, SHAPES)
  // =========================================================================
  function closePopup() {
    if (openPopupEl) { openPopupEl.remove(); openPopupEl = null; }
  }

  function openPopupNear(anchorBtn, title, buildFn) {
    closePopup();
    const pop = document.createElement('div');
    pop.className = 'kk-msr-popup';
    pop.innerHTML = `<div class="kk-msr-pop-title">${title}</div>`;
    buildFn(pop);
    document.body.appendChild(pop);
    const r = anchorBtn.getBoundingClientRect();
    pop.style.left = Math.min(r.left, window.innerWidth - 340) + 'px';
    pop.style.top = (r.bottom + 4) + 'px';
    openPopupEl = pop;
  }

  // =========================================================================
  // 5. EXACT 9-TAB MS POWERPOINT RIBBON DEFINITION
  // =========================================================================
  function getTabsSpec() {
    const tabs = [
      { id: 'home', label: 'Home' },
      { id: 'insert', label: 'Insert' },
      { id: 'design', label: 'Design' },
      { id: 'transitions', label: 'Transitions' },
      { id: 'animations', label: 'Animations' },
      { id: 'slideshow', label: 'Slide Show' },
      { id: 'record', label: 'Record' },
      { id: 'review', label: 'Review' },
      { id: 'view', label: 'View' }
    ];
    if (selectedSlideObj && document.body.contains(selectedSlideObj)) {
      tabs.push({ id: 'shapeformat', label: 'Shape Format', contextual: true });
    }
    return tabs;
  }

  function getGroupsForTab(tabId) {
    if (tabId === 'home') {
      return [
        {
          label: 'Clipboard',
          items: [
            { ico: '\u{1F4CB}', txt: 'Paste', run: () => document.execCommand('paste') },
            { ico: '\u2702\uFE0F', txt: 'Cut', run: () => document.execCommand('cut') },
            { ico: '\u{1F4C4}', txt: 'Copy', run: () => document.execCommand('copy') }
          ]
        },
        {
          label: 'Slides',
          items: [
            { ico: '\u2795', txt: 'New Slide \u25BE', accent: true, run: (btn) => openPopupNear(btn, 'Office Theme Slide Layouts', (pop) => {
              const g = document.createElement('div'); g.className = 'kk-msr-layout-grid';
              SLIDE_LAYOUTS.forEach(l => {
                const c = document.createElement('button'); c.type = 'button'; c.className = 'kk-msr-layout-card';
                c.innerHTML = `<div class="kk-msr-layout-thumb"></div><div class="kk-msr-layout-name">${l.name}</div>`;
                c.addEventListener('click', () => { closePopup(); addSlideWithLayout(l.id); });
                g.appendChild(c);
              });
              pop.appendChild(g);
            }) },
            { ico: '\u{1F4D1}', txt: 'Duplicate', run: () => {
              const s = getActiveSlide();
              if (s && s.parentElement) { const cl = s.cloneNode(true); s.parentElement.appendChild(cl); toast('Duplicated slide.'); }
            } }
          ]
        },
        {
          label: 'Font',
          items: [
            { ico: 'B', txt: 'Bold', run: () => document.execCommand('bold') },
            { ico: 'I', txt: 'Italic', run: () => document.execCommand('italic') },
            { ico: 'U', txt: 'Underline', run: () => document.execCommand('underline') }
          ]
        },
        {
          label: 'Paragraph',
          items: [
            { ico: '\u2022', txt: 'Bullets', run: () => document.execCommand('insertUnorderedList') },
            { ico: '\u2B05', txt: 'Left', run: () => document.execCommand('justifyLeft') },
            { ico: '\u2194', txt: 'Center', run: () => document.execCommand('justifyCenter') },
            { ico: '\u27A1', txt: 'Right', run: () => document.execCommand('justifyRight') }
          ]
        },
        {
          label: 'Drawing',
          items: [
            { ico: '\u2B1C', txt: 'Shapes \u25BE', run: (btn) => openPopupNear(btn, 'Insert Shape', (pop) => {
              const g = document.createElement('div'); g.className = 'kk-msr-shape-grid';
              [['rect','Rect'],['roundrect','Rounded'],['circle','Oval'],['triangle','Triangle'],['arrow','Arrow'],['star','Star'],['callout','Callout'],['line','Line']].forEach(([k,n]) => {
                const b = document.createElement('button'); b.type = 'button'; b.className = 'kk-msr-shape-item'; b.textContent = n;
                b.addEventListener('click', () => { closePopup(); insertDraggableShape(k); });
                g.appendChild(b);
              });
              pop.appendChild(g);
            }) },
            { ico: '\u25D0', txt: 'Merge Shapes', run: () => global.KaakithamPptMaskStudio?.open('merge') },
            { ico: '\u{1F525}', txt: 'Video Text', run: () => global.KaakithamPptMaskStudio?.open('videotext') },
            { ico: '\u2B07', txt: 'Send Back', run: () => { if (selectedSlideObj) { selectedSlideObj.style.zIndex = '1'; toast('Sent to back.'); } } },
            { ico: '\u2B06', txt: 'Bring Front', run: () => { if (selectedSlideObj) { selectedSlideObj.style.zIndex = '50'; toast('Brought to front.'); } } }
          ]
        }
      ];
    }

    if (tabId === 'insert') {
      return [
        { label: 'Slides', items: [{ ico: '\u2795', txt: 'New Slide', run: () => addSlideWithLayout('title_content') }] },
        {
          label: 'Tables',
          items: [{ ico: '\u{1F4CA}', txt: 'Table \u25BE', run: (btn) => openPopupNear(btn, 'Insert Table (Hover & Click)', (pop) => {
            const lbl = document.createElement('div'); lbl.style.cssText = 'font-size:11px;font-weight:700;color:#ea580c;margin-bottom:6px;text-align:center;'; lbl.textContent = '3 x 3 Table';
            const g = document.createElement('div'); g.className = 'kk-msr-tbl-grid';
            const cells = [];
            for (let r = 1; r <= 6; r++) for (let c = 1; c <= 6; c++) {
              const cell = document.createElement('div'); cell.className = 'kk-msr-tbl-cell';
              cell.dataset.r = r; cell.dataset.c = c;
              cell.addEventListener('mouseenter', () => {
                lbl.textContent = `${r} x ${c} Table`;
                cells.forEach(x => x.classList.toggle('hi', Number(x.dataset.r) <= r && Number(x.dataset.c) <= c));
              });
              cell.addEventListener('click', () => { closePopup(); insertTableOnSlide(r, c); });
              cells.push(cell); g.appendChild(cell);
            }
            pop.append(lbl, g);
          }) }]
        },
        {
          label: 'Images',
          items: [
            { ico: '\u{1F5BC}\uFE0F', txt: 'Pictures', run: () => {
              const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
              inp.onchange = () => {
                const f = inp.files?.[0]; if (!f) return;
                const slide = getActiveSlide(); if (!slide) return;
                const img = document.createElement('img');
                img.src = URL.createObjectURL(f);
                img.style.cssText = 'position:absolute;left:18%;top:18%;max-width:60%;max-height:60%;border-radius:8px;z-index:25;cursor:move;';
                slide.appendChild(img); toast('Inserted picture onto slide.');
              };
              inp.click();
            } },
            { ico: '\u{1F4F7}', txt: 'Cameo', run: () => toast('Cameo webcam overlay ready in Record / Phase 4.') }
          ]
        },
        {
          label: 'Illustrations',
          items: [
            { ico: '\u2B1C', txt: 'Shapes', run: () => insertDraggableShape('rect') },
            { ico: '\u2728', txt: '96 Masks', run: () => document.querySelector('button[title*="96"], button')?.click && Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Open 96 Shapes'))?.click() },
            { ico: '\u{1F9CA}', txt: '3D Tricks', run: () => global.Kaakitham3DTricks?.open('3dtext') },
            { ico: '\u{1F500}', txt: 'SmartArt', run: () => global.KaakithamDiagramBuilder?.open() },
            { ico: '\u{1F4C8}', txt: 'Chart', run: () => global.KaakithamInfographics?.open(1) }
          ]
        },
        {
          label: 'Text',
          items: [
            { ico: 'T', txt: 'Text Box', run: () => insertDraggableShape('textbox') },
            { ico: 'A', txt: 'WordArt', run: () => insertDraggableShape('wordart') },
            { ico: '#', txt: 'Slide #', run: () => {
              document.querySelectorAll('#pagesWrapper .doc-page.ppt-slide').forEach((s, i) => {
                let n = s.querySelector('.kk-slide-num');
                if (!n) { n = document.createElement('div'); n.className = 'kk-slide-num'; n.style.cssText = 'position:absolute;right:18px;bottom:12px;font-size:12px;font-weight:700;color:#64748b;'; s.appendChild(n); }
                n.textContent = String(i + 1);
              });
              toast('Added slide numbers to all slides.');
            } }
          ]
        },
        {
          label: 'Media',
          items: [
            { ico: '\u{1F3AC}', txt: 'Video Mask', accent: true, run: () => global.KaakithamPptMaskStudio?.open('videotext') },
            { ico: '\u{1F3A5}', txt: 'Screen Rec', run: () => global.KaakithamVideoExport?.open() }
          ]
        }
      ];
    }

    if (tabId === 'design') {
      return [
        {
          label: 'Themes',
          items: [
            { ico: '\u{1F308}', txt: 'Theme Engine', accent: true, run: () => global.KaakithamThemeEngine?.open() },
            { ico: '\u2B1C', txt: 'Office Light', run: () => { const s = getActiveSlide(); if (s) { s.style.background = '#ffffff'; s.style.color = '#0f172a'; } } },
            { ico: '\u2B1B', txt: 'Midnight', run: () => { const s = getActiveSlide(); if (s) { s.style.background = '#0f172a'; s.style.color = '#f8fafc'; } } },
            { ico: '\u{1F30A}', txt: 'Ocean', run: () => { const s = getActiveSlide(); if (s) { s.style.background = 'linear-gradient(135deg,#0c4a6e,#0284c7)'; s.style.color = '#ffffff'; } } },
            { ico: '\u{1F305}', txt: 'Sunset', run: () => { const s = getActiveSlide(); if (s) { s.style.background = 'linear-gradient(135deg,#7c2d12,#ea580c)'; s.style.color = '#ffffff'; } } }
          ]
        },
        {
          label: 'Customize',
          items: [
            { ico: '\u{1F3A8}', txt: 'Slide Effects', run: () => global.KaakithamSlideEffects?.open(1) },
            { ico: '\u{1F916}', txt: 'AI Upgrade', run: () => global.KaakithamAiDeck?.open('upgrade') }
          ]
        }
      ];
    }

    if (tabId === 'transitions') {
      return [
        {
          label: 'Transition to This Slide',
          items: ['none','morph','fade','push','wipe','zoom','flip','curtains','cube','orbit'].map(tr => ({
            ico: tr === 'none' ? '\u2205' : '\u2728',
            txt: tr.charAt(0).toUpperCase() + tr.slice(1),
            active: viewState.transition === tr,
            run: () => { previewTransition(tr); renderRibbon(); }
          }))
        },
        {
          label: 'Timing',
          items: [
            { ico: '\u25B6', txt: 'Preview', accent: true, run: () => previewTransition(viewState.transition) },
            { ico: '\u2705', txt: 'Apply All', run: () => {
              document.querySelectorAll('#pagesWrapper .doc-page.ppt-slide').forEach(s => { s.dataset.kkTransition = viewState.transition; });
              toast(`Applied "${viewState.transition}" to all slides.`);
            } }
          ]
        }
      ];
    }

    if (tabId === 'animations') {
      return [
        {
          label: 'Animation',
          items: [
            { ico: '\u2B50', txt: 'Appear', run: () => previewElementAnim('appear') },
            { ico: '\u2728', txt: 'Fade In', run: () => previewElementAnim('fade') },
            { ico: '\u27A1', txt: 'Fly In', run: () => previewElementAnim('flyin') },
            { ico: '\u{1F50D}', txt: 'Zoom', run: () => previewElementAnim('zoom') },
            { ico: '\u{1F493}', txt: 'Pulse', run: () => previewElementAnim('pulse') },
            { ico: '\u{1F504}', txt: 'Spin', run: () => previewElementAnim('spin') },
            { ico: '\u26BD', txt: 'Bounce', run: () => previewElementAnim('bounce') }
          ]
        },
        {
          label: 'Cinema Presets',
          items: [
            { ico: '\u{1F380}', txt: 'Ribbon Cards', run: () => global.Kaakitham3DTricks?.open('ribbons') },
            { ico: '\u{1F4F8}', txt: 'Morph Stack', run: () => global.KaakithamCinemaTricks?.open('polaroid') },
            { ico: '\u{1F39E}\uFE0F', txt: 'Curved Reel', run: () => global.KaakithamCinemaTricks?.open('reel') }
          ]
        }
      ];
    }

    if (tabId === 'slideshow') {
      return [
        {
          label: 'Start Slide Show',
          items: [
            { ico: '\u25B6', txt: 'From Beginning', accent: true, run: () => global.KaakithamPresenter?.open() },
            { ico: '\u23EF', txt: 'Current Slide', run: () => global.KaakithamPresenter?.open() }
          ]
        },
        {
          label: 'Share & Export',
          items: [
            { ico: '\u2B07', txt: 'Interactive HTML', run: () => global.KaakithamPresenter?.exportHtml() },
            { ico: '\u{1F3AC}', txt: 'Record Video', run: () => global.KaakithamVideoExport?.open() }
          ]
        }
      ];
    }

    if (tabId === 'record') {
      return [
        {
          label: 'Record',
          items: [
            { ico: '\u{1F3AC}', txt: 'Record HD Video', accent: true, run: () => global.KaakithamVideoExport?.open() },
            { ico: '\u{1F525}', txt: 'Video Playback', run: () => global.KaakithamPptMaskStudio?.open('playback') }
          ]
        }
      ];
    }

    if (tabId === 'review') {
      return [
        {
          label: 'Accessibility',
          items: [
            { ico: '\u{1F441}', txt: 'No-Color Check', active: viewState.grayscale === 'gray', run: () => {
              viewState.grayscale = viewState.grayscale === 'gray' ? 'color' : 'gray';
              document.body.classList.toggle('kk-view-gray', viewState.grayscale === 'gray');
              document.body.classList.remove('kk-view-bw');
              renderRibbon();
            } },
            { ico: '\u{1F522}', txt: 'Reading Order', active: viewState.readingOrder, run: () => { toggleReadingOrder(); renderRibbon(); } }
          ]
        },
        {
          label: 'AI Review',
          items: [
            { ico: '\u{1F916}', txt: 'AI Copilot', run: () => global.KaakithamAiBridge?.openCopilot() }
          ]
        }
      ];
    }

    if (tabId === 'view') {
      return [
        {
          label: 'Presentation Views',
          items: [
            { ico: '\u{1F4C4}', txt: 'Normal', active: !viewState.sorter, run: () => { viewState.sorter = false; document.body.classList.remove('kk-view-sorter'); renderRibbon(); } },
            { ico: '\u{1F5C2}', txt: 'Slide Sorter', active: viewState.sorter, run: () => { viewState.sorter = !viewState.sorter; document.body.classList.toggle('kk-view-sorter', viewState.sorter); renderRibbon(); } }
          ]
        },
        {
          label: 'Show',
          items: [
            { ico: '\u229E', txt: 'Gridlines', active: viewState.gridlines, run: () => { viewState.gridlines = !viewState.gridlines; document.body.classList.toggle('kk-view-gridlines', viewState.gridlines); renderRibbon(); } },
            { ico: '\u271B', txt: 'Guides', active: viewState.guides, run: () => { viewState.guides = !viewState.guides; document.body.classList.toggle('kk-view-guides', viewState.guides); renderRibbon(); } }
          ]
        },
        {
          label: 'Color / Grayscale',
          items: [
            { ico: '\u{1F308}', txt: 'Color', active: viewState.grayscale === 'color', run: () => { viewState.grayscale = 'color'; document.body.classList.remove('kk-view-gray','kk-view-bw'); renderRibbon(); } },
            { ico: '\u25D0', txt: 'Grayscale', active: viewState.grayscale === 'gray', run: () => { viewState.grayscale = 'gray'; document.body.classList.add('kk-view-gray'); document.body.classList.remove('kk-view-bw'); renderRibbon(); } },
            { ico: '\u25A3', txt: 'Pure B&W', active: viewState.grayscale === 'bw', run: () => { viewState.grayscale = 'bw'; document.body.classList.add('kk-view-bw'); document.body.classList.remove('kk-view-gray'); renderRibbon(); } }
          ]
        }
      ];
    }

    // Contextual: Shape Format
    return [
      {
        label: 'Insert & Merge Shapes',
        items: [
          { ico: '\u25D0', txt: 'Merge Shapes', accent: true, run: () => global.KaakithamPptMaskStudio?.open('merge') },
          { ico: '\u{1F525}', txt: 'Video Cutout', run: () => global.KaakithamPptMaskStudio?.open('videotext') }
        ]
      },
      {
        label: 'Arrange',
        items: [
          { ico: '\u2B06', txt: 'Bring Front', run: () => { if (selectedSlideObj) { selectedSlideObj.style.zIndex = '55'; toast('Brought to front.'); } } },
          { ico: '\u2B07', txt: 'Send Back', run: () => { if (selectedSlideObj) { selectedSlideObj.style.zIndex = '1'; toast('Sent to back.'); } } },
          { ico: '\u{1F5D1}', txt: 'Delete', run: () => { if (selectedSlideObj) { selectedSlideObj.remove(); selectedSlideObj = null; activeTab = 'home'; renderRibbon(); } } }
        ]
      }
    ];
  }

  function renderRibbon() {
    if (!ribbonEl) return;
    const tabs = getTabsSpec();
    if (!tabs.some(t => t.id === activeTab)) activeTab = 'home';

    const tabbar = ribbonEl.querySelector('.kk-msr-tabbar');
    const strip = ribbonEl.querySelector('.kk-msr-strip');
    tabbar.innerHTML = '';
    strip.innerHTML = '';

    tabs.forEach(t => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'kk-msr-tab' + (t.id === activeTab ? ' active' : '') + (t.contextual ? ' contextual' : '');
      b.textContent = t.label;
      b.addEventListener('click', () => { closePopup(); activeTab = t.id; renderRibbon(); });
      tabbar.appendChild(b);
    });

    const groups = getGroupsForTab(activeTab);
    groups.forEach(g => {
      const gEl = document.createElement('div');
      gEl.className = 'kk-msr-group';
      const itemsRow = document.createElement('div');
      itemsRow.className = 'kk-msr-items';
      g.items.forEach(it => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'kk-msr-btn' + (it.active ? ' active' : '') + (it.accent ? ' accent' : '');
        btn.innerHTML = `<span class="ico">${it.ico}</span><span>${it.txt}</span>`;
        btn.addEventListener('click', (e) => { e.stopPropagation(); it.run(btn); });
        itemsRow.appendChild(btn);
      });
      const lbl = document.createElement('div');
      lbl.className = 'kk-msr-glabel';
      lbl.textContent = g.label;
      gEl.append(itemsRow, lbl);
      strip.appendChild(gEl);
    });
  }

  function mountOrToggleRibbon() {
    const isPpt = isPptModeActive();
    fixRightSidebarMode();

    if (!isPpt) {
      if (ribbonEl) ribbonEl.style.display = 'none';
      return;
    }

    if (!ribbonEl) {
      ribbonEl = document.createElement('div');
      ribbonEl.id = 'kk-ms-ppt-ribbon';
      ribbonEl.innerHTML = '<div class="kk-msr-tabbar"></div><div class="kk-msr-strip"></div>';
      const anchor = document.querySelector('header, .top-bar, .studio-topbar') || document.body.firstElementChild;
      if (anchor && anchor.parentElement) anchor.insertAdjacentElement('afterend', ribbonEl);
      else document.body.prepend(ribbonEl);
      renderRibbon();
    }
    ribbonEl.style.display = 'block';
  }

  function init() {
    injectStyles();
    mountOrToggleRibbon();

    document.addEventListener('click', (e) => {
      if (openPopupEl && !openPopupEl.contains(e.target) && !e.target.closest('.kk-msr-btn')) closePopup();
    });

    document.addEventListener('pointerdown', (e) => {
      const obj = e.target.closest('.floating-shape, .kk-mshape-el, .kk-vtm-layer');
      if (obj) {
        selectedSlideObj = obj;
        renderRibbon();
      }
    }, true);

    const obs = new MutationObserver(() => {
      clearTimeout(dockTimer);
      dockTimer = setTimeout(mountOrToggleRibbon, 260);
    });
    obs.observe(document.body, { childList: true, subtree: true });

    console.info('[KaakithamPptRibbon] Loaded exact 9-tab MS PowerPoint Ribbon & PPT Right-Sidebar Isolation.');
  }

  global.KaakithamPptRibbon = {
    switchTab: (id) => { activeTab = id; renderRibbon(); },
    addSlide: addSlideWithLayout,
    refresh: mountOrToggleRibbon
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);