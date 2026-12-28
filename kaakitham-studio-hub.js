/*!
 * Kaakitham Unified Pro Studio Launcher, PDF Pro Ribbon Bar & Offline Project Library
 *   Phase 1 Upgrade:
 *   1. Clean "Pro Studio" Launcher Menu with 4 groups:
 *      - PDF Pro (Redact, Compare, Headers/Page #, Bates, Flatten, Offline OCR, Bookmarks, Forms)
 *      - Create (AI Deck, AI Upgrade, AI Model Setup, 3D/Cinema Tricks, Effects, Infographics, Diagrams)
 *      - Design & Clean (Themes, Watermark Remover & Sign)
 *      - Present & Export (Cinema Present, Interactive HTML, HD Slideshow Video)
 *   2. Direct 1-Click PDF Pro buttons docked inside the "PDF Studio" ribbon tab.
 *   3. Responsive top-bar spacing so Export / Export PDF never clips on 1366px-1440px laptops,
 *      plus smart right-sidebar filtering (hides PPT-only cards while in Word/PDF mode).
 *   4. Offline "My Projects" Library (IndexedDB auto-save, resume, JSON backup).
 */
(function (global) {
  'use strict';

  if (global.__kaakithamStudioHubLoaded) return;
  global.__kaakithamStudioHubLoaded = true;

  const DB_NAME = 'kaakitham_projects_v1';
  const STORE = 'projects';
  const COMPACT_KEY = 'kaakitham_compact_ribbon_v1';

  let compactMode = localStorage.getItem(COMPACT_KEY) !== '0'; // default ON
  let currentProjectId = null;
  let menuEl = null;
  let drawerEl = null;
  let dockTimer = null;

  const TOOLS = [
    { group: 'Create', icon: '\u{1F5BC}', label: 'Stock Images & Icons', desc: '7-tab MS PPT stock media library', run: () => window.KaakithamPptMedia3D?.openStock('Images') },
    { group: 'Create', icon: '\u{1F9CA}', label: '3D Models Studio', desc: 'Interactive 360\u00B0 rotatable 3D models', run: () => window.KaakithamPptMedia3D?.open3D() },
    { group: 'PDF Pro', icon: '\u{1F4DA}', label: 'Packet Studio (Smart Binder)', desc: 'Bundle PDFs & scans into an indexed A4 dossier with Cover & TOC', run: () => window.KaakithamPacketStudio && window.KaakithamPacketStudio.open() },
    { group: 'PDF Pro', icon: '\u270D\uFE0F', label: 'Certificate Sign & SHA-256', desc: 'Stamp formal signature block with drawn ink, timestamp & SHA-256 hash', run: () => global.KaakithamPdfSecurity?.openSign() },
    { group: 'PDF Pro', icon: '\u{1F9F9}', label: 'Strip Hidden PDF Metadata', desc: 'Inspect, edit or wipe hidden Author, Creator & Date metadata', run: () => global.KaakithamPdfSecurity?.openMetadata() },
    { group: 'PDF Pro', icon: '\u{1F510}', label: 'AES-256 Password-Lock PDF', desc: 'Encrypt PDF locally into an offline AES-256-GCM password vault', run: () => global.KaakithamPdfSecurity?.openProtect() },
    // PDF PRO
    { group: 'PDF Pro', icon: '\u{1F512}', label: 'Permanent PDF Redaction', desc: 'Black out & burn sensitive text permanently into PDF pages', run: () => global.KaakithamPdfRedactCompare?.openRedact() },
    { group: 'PDF Pro', icon: '\u{1F50D}', label: 'Compare Two PDFs', desc: 'Side-by-side visual pixel diff & line-by-line text diff', run: () => global.KaakithamPdfRedactCompare?.openCompare() },
    { group: 'PDF Pro', icon: '\u{1F522}', label: 'Headers & Page Numbers', desc: 'Add Page 1 of N, headers, footers & custom page ranges', run: () => global.KaakithamPdfPolish?.openHeaders() },
    { group: 'PDF Pro', icon: '\u{1F3F7}\uFE0F', label: 'Bates Numbering', desc: 'Stamp sequential legal Bates IDs (e.g. KAAK-0001) on pages', run: () => global.KaakithamPdfPolish?.openBates() },
    { group: 'PDF Pro', icon: '\u{1F5DC}\uFE0F', label: '1-Click Flatten PDF', desc: 'Lock fillable forms, stamps & layers into a print-safe PDF', run: () => global.KaakithamPdfPolish?.openFlatten() },
    { group: 'PDF Pro', icon: '\u{1F524}', label: 'Offline PDF & Image OCR', desc: 'Extract English, Tamil & Hindi text, area OCR, or Searchable PDF', run: () => global.KaakithamPdfOcr?.openFull() },
    { group: 'PDF Pro', icon: '\u{1F516}', label: 'PDF Bookmarks & Outline', desc: 'Browse PDF outline tree, auto-detect headings & jump to pages', run: () => global.KaakithamPdfNav?.openBookmarks() },
    { group: 'PDF Pro', icon: '\u{1F4DD}', label: 'Auto-Fill PDF Forms', desc: 'Highlight & fill interactive PDF form fields with 1-click flatten', run: () => global.KaakithamPdfNav?.openForms() },

    // CREATE
    { group: 'Create', icon: '\u{1F9E9}', label: 'SmartArt & Edit-Points Split', desc: 'MS PPT SmartArt picker with photo circles + draggable Edit-Points ocean split', run: () => global.KaakithamPptSmartArt?.open() },
    { group: 'Create', icon: '\u{1F525}', label: 'Video Text & Merge Shapes', desc: 'MS PPT Subtract text-mask video cutout, Merge Shapes & Playback sidebar', run: () => global.KaakithamPptMaskStudio?.open('videotext') },
    { group: 'Create', icon: '\u{1F916}', label: 'AI Prompt \u2192 Full Deck', desc: 'Generate an animated PPT deck via Ollama, Groq, OpenRouter or Offline', run: () => global.KaakithamAiDeck?.open('prompt') },
    { group: 'Create', icon: '\u2728', label: 'AI Upgrade Boring Slide', desc: 'Transform plain text on your active slide into a modern visual layout', run: () => global.KaakithamAiDeck?.open('upgrade') },
    { group: 'Create', icon: '\u{1F511}', label: 'AI Model Setup & Commands', desc: 'Connect Ollama, Groq, Gemini or OpenRouter keys & run commands', run: () => global.KaakithamAiBridge?.openCopilot() },
    { group: 'Create', icon: '\u{1F3A8}', label: 'Slide Effects & Templates', desc: 'Honeycomb, Flashlight, Notebook, Airplane & Slidesgo', run: () => global.KaakithamSlideEffects?.open(1) },
    { group: 'Create', icon: '\u{1F9CA}', label: '3D Text-Through-Subject', desc: 'Split-depth 3D subject popping through giant text', run: () => global.Kaakitham3DTricks?.open('3dtext') },
    { group: 'Create', icon: '\u{1F380}', label: 'Animated Ribbon Cards', desc: 'Numbered chevron ribbons with drop-down reveal cards', run: () => global.Kaakitham3DTricks?.open('ribbons') },
    { group: 'Create', icon: '\u{1F39E}\uFE0F', label: 'Curved Photo Reel', desc: 'Panoramic curved photo strip with smooth motion', run: () => global.KaakithamCinemaTricks?.open('reel') },
    { group: 'Create', icon: '\u{1F4F8}', label: 'Morph Photo Stack', desc: 'Interactive Polaroid stack, strip & hero focus morph', run: () => global.KaakithamCinemaTricks?.open('polaroid') },
    { group: 'Create', icon: '\u{1F3EE}', label: 'Motion-Mask Outro', desc: 'Liquid-motion masked THANKS outro over glowing lanterns', run: () => global.KaakithamCinemaTricks?.open('outro') },
    { group: 'Create', icon: '\u26A1', label: 'Text \u2192 Slides Generator', desc: 'Turn bullet notes into a styled deck', run: () => global.KaakithamTextToSlides?.open() },
    { group: 'Create', icon: '\u{1F4CA}', label: 'Animated Infographics', desc: 'KPI cards, progress rings, bar charts & roadmaps', run: () => global.KaakithamInfographics?.open(1) },
    { group: 'Create', icon: '\u{1F500}', label: 'Flowchart & Mind-Map', desc: 'Drag-and-drop vector diagrams', run: () => global.KaakithamDiagramBuilder?.open() },

    // DESIGN & CLEAN
    { group: 'Design & Clean', icon: '\u{1F308}', label: 'One-Click Deck Themes', desc: '10 curated palettes, custom brand colors & fonts', run: () => global.KaakithamThemeEngine?.open() },
    { group: 'Design & Clean', icon: '\u{1F9F9}', label: 'Watermark Remover & Sign', desc: 'Erase watermarks, stamp pages & draw signatures', run: () => global.KaakithamWatermarkStudio?.open('remove') },

    // PRESENT & EXPORT
    { group: 'Present & Export', icon: '\u25B6', label: 'Cinema Fullscreen Present', desc: '6 live transitions, laser pointer & overview grid', run: () => global.KaakithamPresenter?.open() },
    { group: 'Present & Export', icon: '\u2B07', label: 'Export Interactive HTML', desc: 'Save standalone offline playable animated deck', run: () => global.KaakithamPresenter?.exportHtml() },
    { group: 'Present & Export', icon: '\u{1F3AC}', label: 'Record HD Slideshow Video', desc: 'Capture 30fps .webm video with optional voiceover', run: () => global.KaakithamVideoExport?.open() }
  ];

  // =========================================================================
  // 1. STYLES (COMPACT RIBBON + RESPONSIVE EXPORT FIX + PDF PRO STRIP)
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('kk-hub-styles')) return;
    const style = document.createElement('style');
    style.id = 'kk-hub-styles';
    style.textContent = `
      /* Compact Ribbon Mode: tuck extra plugin pills cleanly into Pro Studio menu */
      html.kk-compact-ribbon [data-kk-fx-trigger="1"],
      html.kk-compact-ribbon [data-kk-info-trigger="1"],
      html.kk-compact-ribbon [data-kk-vid-trigger="1"],
      html.kk-compact-ribbon [data-kk-th-trigger="1"],
      html.kk-compact-ribbon [data-kk-tts-trigger="1"],
      html.kk-compact-ribbon [data-kk-dg-trigger="1"],
      html.kk-compact-ribbon [data-kk-wm-trigger="1"] {
        display: none !important;
      }

      /* Responsive Top Bar: prevent Export button clipping on 1366px-1540px laptops */
      @media (max-width: 1540px) {
        .kk-hub-btn.proj { display: none !important; }
        .kk-hub-btn { padding: 4px 10px !important; font-size: 11.5px !important; margin-left: 4px !important; }
        header button, .top-bar button, .studio-topbar button {
          padding-left: 8px !important;
          padding-right: 8px !important;
        }
      }

      .kk-hub-btn {
        display: inline-flex; align-items: center; gap: 5px;
        padding: 5px 12px; margin-left: 6px; border-radius: 8px;
        border: 1px solid #4f46e5;
        background: linear-gradient(135deg, #4f46e5, #7c3aed);
        color: #fff; font-size: 12px; font-weight: 700; cursor: pointer;
        box-shadow: 0 2px 8px rgba(79,70,229,0.32);
        transition: transform .15s, box-shadow .15s; white-space: nowrap;
      }
      .kk-hub-btn:hover { transform: translateY(-1px); box-shadow: 0 4px 14px rgba(79,70,229,0.45); }
      .kk-hub-btn.proj {
        background: linear-gradient(135deg, #0f172a, #334155);
        border-color: #334155;
      }

      /* Direct 1-click PDF Pro Strip inside PDF Studio Ribbon */
      .kk-pdfpro-strip {
        display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
        flex: 1 0 100%; width: 100%; max-width: 100%; box-sizing: border-box;
        padding: 6px 12px; margin-top: 4px;
        background: linear-gradient(90deg, #eff6ff, #f5f3ff);
        border-top: 1px solid #dbeafe; border-bottom: 1px solid #e2e8f0;
        font-family: "Segoe UI", system-ui, sans-serif;
      }
      .kk-pdfpro-strip-lbl {
        font-size: 10.5px; font-weight: 800; color: #3730a3;
        text-transform: uppercase; letter-spacing: 0.06em; margin-right: 4px;
      }
      .kk-pdfpro-pill {
        border: 1px solid #c7d2fe; background: #ffffff; color: #1e293b;
        border-radius: 7px; padding: 4px 9px; font-size: 11.5px; font-weight: 700;
        cursor: pointer; display: inline-flex; align-items: center; gap: 4px;
        transition: background 0.12s, border-color 0.12s;
      }
      .kk-pdfpro-pill:hover { background: #4f46e5; border-color: #4f46e5; color: #ffffff; }

      /* Floating Pro Studio Popover Menu */
      #kk-hub-menu {
        position: fixed; top: 56px; right: 16px; z-index: 999995;
        width: min(390px, calc(100vw - 24px));
        max-height: calc(var(--kk-vh, 100vh) - 80px);
        background: #ffffff; border-radius: 14px; overflow: hidden;
        box-shadow: 0 22px 60px rgba(15,23,42,0.34);
        border: 1px solid #e2e8f0; display: none; flex-direction: column;
        font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      }
      #kk-hub-menu.open { display: flex; }
      .kk-hub-menu-head {
        padding: 12px 14px; border-bottom: 1px solid #e2e8f0;
        background: linear-gradient(90deg, #eef2ff, #ffffff);
        display: flex; align-items: center; justify-content: space-between;
      }
      .kk-hub-menu-list {
        overflow-y: auto; padding: 10px 12px; display: flex; flex-direction: column; gap: 6px;
        -webkit-overflow-scrolling: touch;
      }
      .kk-hub-group {
        font-size: 10px; font-weight: 800; color: #64748b; text-transform: uppercase;
        letter-spacing: .08em; margin: 6px 4px 2px;
      }
      .kk-hub-item {
        display: flex; align-items: center; gap: 10px; padding: 8px 10px;
        border-radius: 10px; border: 1px solid transparent; background: #f8fafc;
        cursor: pointer; text-align: left; transition: background .15s, border-color .15s;
      }
      .kk-hub-item:hover { background: #eef2ff; border-color: #c7d2fe; }
      .kk-hub-icon {
        width: 32px; height: 32px; border-radius: 8px; background: #fff;
        border: 1px solid #e2e8f0; display: flex; align-items: center; justify-content: center;
        font-size: 16px; flex-shrink: 0;
      }
      .kk-hub-item-title { font-size: 12.5px; font-weight: 700; color: #0f172a; }
      .kk-hub-item-desc  { font-size: 11px; color: #64748b; line-height: 1.3; }
      .kk-hub-menu-foot {
        padding: 9px 12px; border-top: 1px solid #e2e8f0; background: #f8fafc;
        display: flex; align-items: center; justify-content: space-between; font-size: 11.5px; color: #475569;
      }

      /* Offline Projects Drawer */
      #kk-proj-overlay {
        position: fixed; inset: 0; z-index: 999995;
        background: rgba(15, 23, 42, 0.68); backdrop-filter: blur(4px);
        -webkit-backdrop-filter: blur(4px);
        display: none; justify-content: flex-end;
        font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      }
      #kk-proj-overlay.open { display: flex; }
      .kk-proj-drawer {
        width: min(440px, 100vw); height: var(--kk-vh, 100vh);
        background: #ffffff; display: flex; flex-direction: column;
        box-shadow: -16px 0 48px rgba(0,0,0,0.3);
      }
      .kk-proj-head {
        padding: 14px 16px; border-bottom: 1px solid #e2e8f0;
        background: linear-gradient(90deg, #f8fafc, #eef2ff);
        display: flex; align-items: center; justify-content: space-between;
      }
      .kk-proj-actions {
        padding: 12px 16px; border-bottom: 1px solid #e2e8f0;
        display: flex; gap: 8px; flex-wrap: wrap; background: #fff;
      }
      .kk-proj-btn {
        padding: 7px 12px; border-radius: 8px; font-size: 12px; font-weight: 600;
        cursor: pointer; border: 1px solid #cbd5e1; background: #fff; color: #0f172a;
      }
      .kk-proj-btn.primary {
        background: linear-gradient(135deg, #4f46e5, #7c3aed);
        border-color: #4f46e5; color: #fff;
      }
      .kk-proj-btn.danger { color: #dc2626; border-color: #fecaca; background: #fef2f2; }
      .kk-proj-list {
        flex: 1; overflow-y: auto; padding: 14px 16px;
        display: flex; flex-direction: column; gap: 10px; background: #f8fafc;
        -webkit-overflow-scrolling: touch;
      }
      .kk-proj-card {
        background: #fff; border: 1px solid #e2e8f0; border-radius: 11px;
        padding: 12px 14px; display: flex; flex-direction: column; gap: 8px;
      }
      .kk-proj-card.active { border-color: #6366f1; box-shadow: 0 0 0 2px rgba(99,102,241,0.2); }
      .kk-proj-card-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
      .kk-proj-name { font-size: 13.5px; font-weight: 700; color: #0f172a; }
      .kk-proj-meta { font-size: 11px; color: #64748b; }
      .kk-proj-card-btns { display: flex; gap: 6px; flex-wrap: wrap; }

      .kk-hub-toast {
        position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%);
        z-index: 999999; background: #0f172a; color: #fff; padding: 9px 16px;
        border-radius: 999px; font-size: 12px; font-weight: 600;
      }
    `;
    document.head.appendChild(style);
  }

  function toast(msg) {
    const t = document.createElement('div');
    t.className = 'kk-hub-toast';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2400);
  }

  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // =========================================================================
  // 2. INDEXEDDB OFFLINE PROJECT STORAGE
  // =========================================================================
  function openDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function dbGetAll() {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).getAll();
      req.onsuccess = () => resolve((req.result || []).sort((a, b) => b.updatedAt - a.updatedAt));
      req.onerror = () => reject(req.error);
    });
  }

  async function dbPut(project) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(project);
      tx.oncomplete = () => resolve(project);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function dbDelete(id) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  function snapshotCurrentWorkspace() {
    const nativePages = Array.from(document.querySelectorAll('#pagesWrapper .doc-page'));
    if (!nativePages.length) return null;
    const isSlide = nativePages.some(p => p.classList.contains('ppt-slide'));
    const themeCss = document.getElementById('kk-theme-live-css')?.textContent || '';
    const pages = nativePages.map(p => ({ html: p.outerHTML, classes: p.className }));
    return { kind: isSlide ? 'PPT' : 'DOC', count: pages.length, pages, themeCss };
  }

  function restoreSnapshotToWorkspace(proj) {
    if (!proj || !Array.isArray(proj.pages) || !proj.pages.length) {
      return toast('Project has no saved pages.');
    }
    const wrapper = document.getElementById('pagesWrapper');
    if (!wrapper && typeof global.createNewDocument === 'function') {
      global.createNewDocument(proj.kind === 'PPT' ? 'ppt' : 'word');
    }
    setTimeout(() => {
      const wrap = document.getElementById('pagesWrapper');
      if (!wrap) return toast('Open the editor first to load a project.');
      wrap.innerHTML = proj.pages.map(p => p.html).join('');
      if (proj.themeCss) {
        let st = document.getElementById('kk-theme-live-css');
        if (!st) { st = document.createElement('style'); st.id = 'kk-theme-live-css'; document.head.appendChild(st); }
        st.textContent = proj.themeCss;
      }
      currentProjectId = proj.id;
      toast(`Loaded "${proj.name}" (${proj.count} ${proj.kind === 'PPT' ? 'slides' : 'pages'})!`);
      closeProjects();
    }, 180);
  }

  async function saveCurrentProject(asNew) {
    const snap = snapshotCurrentWorkspace();
    if (!snap) return toast('Open a document or PPT presentation before saving.');
    let name = null;
    if (asNew || !currentProjectId) {
      name = prompt('Project name:', `Kaakitham ${snap.kind} ${new Date().toLocaleDateString()}`);
      if (!name || !name.trim()) return;
      name = name.trim();
    }
    const existing = (!asNew && currentProjectId)
      ? (await dbGetAll()).find(p => p.id === currentProjectId)
      : null;

    const proj = {
      id: existing ? existing.id : ('proj_' + Date.now()),
      name: name || existing?.name || 'Untitled Project',
      kind: snap.kind,
      count: snap.count,
      pages: snap.pages,
      themeCss: snap.themeCss,
      updatedAt: Date.now()
    };
    await dbPut(proj);
    currentProjectId = proj.id;
    toast(`Saved "${proj.name}" offline!`);
    renderProjectsList();
  }

  // =========================================================================
  // 3. PRO STUDIO LAUNCHER MENU & PROJECTS DRAWER UI
  // =========================================================================
  function applyCompactClass() {
    document.documentElement.classList.toggle('kk-compact-ribbon', compactMode);
  }

  function buildMenu() {
    if (menuEl) return menuEl;
    menuEl = document.createElement('div');
    menuEl.id = 'kk-hub-menu';

    const groups = ['PDF Pro', 'Create', 'Design & Clean', 'Present & Export'];
    const itemsHtml = groups.map(g => {
      const list = TOOLS.filter(t => t.group === g);
      if (!list.length) return '';
      return `<div class="kk-hub-group">${g}</div>` + list.map(t => {
        const globalIdx = TOOLS.indexOf(t);
        return `
          <button type="button" class="kk-hub-item" data-tool-idx="${globalIdx}">
            <span class="kk-hub-icon">${t.icon}</span>
            <span>
              <div class="kk-hub-item-title">${t.label}</div>
              <div class="kk-hub-item-desc">${t.desc}</div>
            </span>
          </button>`;
      }).join('');
    }).join('');

    menuEl.innerHTML = `
      <div class="kk-hub-menu-head">
        <strong style="font-size:13.5px;color:#0f172a;">\u2728 Kaakitham Pro Studio</strong>
        <button type="button" id="kkHubCloseMenu" style="border:none;background:none;font-size:18px;cursor:pointer;color:#64748b;">\u00D7</button>
      </div>
      <div class="kk-hub-menu-list">${itemsHtml}</div>
      <div class="kk-hub-menu-foot">
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
          <input type="checkbox" id="kkHubCompactChk" ${compactMode ? 'checked' : ''}>
          Keep ribbon compact
        </label>
        <button type="button" id="kkHubOpenProj" style="border:none;background:none;color:#4f46e5;font-weight:700;cursor:pointer;font-size:11.5px;">\u{1F4C1} My Projects \u2192</button>
      </div>
    `;
    document.body.appendChild(menuEl);

    menuEl.querySelector('#kkHubCloseMenu').addEventListener('click', closeMenu);
    menuEl.querySelectorAll('[data-tool-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        const tool = TOOLS[Number(btn.dataset.toolIdx)];
        closeMenu();
        if (tool && typeof tool.run === 'function') tool.run();
      });
    });
    menuEl.querySelector('#kkHubCompactChk').addEventListener('change', e => {
      compactMode = e.target.checked;
      localStorage.setItem(COMPACT_KEY, compactMode ? '1' : '0');
      applyCompactClass();
    });
    menuEl.querySelector('#kkHubOpenProj').addEventListener('click', () => {
      closeMenu();
      openProjects();
    });
    return menuEl;
  }

  function toggleMenu() {
    buildMenu();
    menuEl.classList.toggle('open');
  }
  function closeMenu() {
    if (menuEl) menuEl.classList.remove('open');
  }

  function buildProjectsDrawer() {
    if (drawerEl) return drawerEl;
    drawerEl = document.createElement('div');
    drawerEl.id = 'kk-proj-overlay';
    drawerEl.innerHTML = `
      <div class="kk-proj-drawer">
        <div class="kk-proj-head">
          <div>
            <strong style="font-size:15px;color:#0f172a;">\u{1F4C1} Offline Project Library</strong>
            <div style="font-size:11px;color:#64748b;">Saved locally in your browser (IndexedDB)</div>
          </div>
          <button type="button" id="kkProjClose" style="width:30px;height:30px;border-radius:8px;border:1px solid #e2e8f0;background:#fff;font-size:18px;cursor:pointer;">\u00D7</button>
        </div>
        <div class="kk-proj-actions">
          <button type="button" class="kk-proj-btn primary" id="kkProjSave">\u{1F4BE} Save Current</button>
          <button type="button" class="kk-proj-btn" id="kkProjSaveAs">\uFF0B Save As New</button>
          <button type="button" class="kk-proj-btn" id="kkProjImportBtn">\u{1F4C2} Import JSON</button>
          <input type="file" id="kkProjImportFile" accept=".json" hidden>
        </div>
        <div class="kk-proj-list" id="kkProjList"></div>
      </div>
    `;
    document.body.appendChild(drawerEl);

    drawerEl.addEventListener('click', e => { if (e.target === drawerEl) closeProjects(); });
    drawerEl.querySelector('#kkProjClose').addEventListener('click', closeProjects);
    drawerEl.querySelector('#kkProjSave').addEventListener('click', () => saveCurrentProject(false));
    drawerEl.querySelector('#kkProjSaveAs').addEventListener('click', () => saveCurrentProject(true));
    drawerEl.querySelector('#kkProjImportBtn').addEventListener('click', () => drawerEl.querySelector('#kkProjImportFile').click());
    drawerEl.querySelector('#kkProjImportFile').addEventListener('change', async e => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        if (!data.pages) throw new Error('Invalid project backup.');
        data.id = 'proj_' + Date.now();
        data.updatedAt = Date.now();
        await dbPut(data);
        toast(`Imported "${data.name}"!`);
        renderProjectsList();
      } catch (_) {
        toast('Could not import JSON backup.');
      }
      e.target.value = '';
    });
    return drawerEl;
  }

  async function renderProjectsList() {
    if (!drawerEl) return;
    const listEl = drawerEl.querySelector('#kkProjList');
    const all = await dbGetAll();
    if (!all.length) {
      listEl.innerHTML = `<div style="text-align:center;color:#64748b;padding:36px 14px;font-size:13px;">No saved projects yet.<br>Open a PPT or Word doc and click <strong>\u{1F4BE} Save Current</strong>.</div>`;
      return;
    }
    listEl.innerHTML = all.map(p => `
      <div class="kk-proj-card ${p.id === currentProjectId ? 'active' : ''}" data-pid="${p.id}">
        <div class="kk-proj-card-top">
          <div>
            <div class="kk-proj-name">${esc(p.name)}</div>
            <div class="kk-proj-meta">${p.kind} \u00B7 ${p.count} ${p.kind === 'PPT' ? 'slide(s)' : 'page(s)'} \u00B7 ${new Date(p.updatedAt).toLocaleString()}</div>
          </div>
        </div>
        <div class="kk-proj-card-btns">
          <button type="button" class="kk-proj-btn primary" data-act="open">Open</button>
          <button type="button" class="kk-proj-btn" data-act="backup">\u2B07 JSON</button>
          <button type="button" class="kk-proj-btn danger" data-act="del">Delete</button>
        </div>
      </div>
    `).join('');

    listEl.querySelectorAll('.kk-proj-card').forEach(card => {
      const proj = all.find(x => x.id === card.dataset.pid);
      card.querySelector('[data-act="open"]').addEventListener('click', () => restoreSnapshotToWorkspace(proj));
      card.querySelector('[data-act="backup"]').addEventListener('click', () => {
        const blob = new Blob([JSON.stringify(proj)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${proj.name.replace(/[^a-z0-9-_]+/gi, '_')}.kaakitham.json`;
        a.click();
      });
      card.querySelector('[data-act="del"]').addEventListener('click', async () => {
        if (!confirm(`Delete "${proj.name}"?`)) return;
        await dbDelete(proj.id);
        if (currentProjectId === proj.id) currentProjectId = null;
        renderProjectsList();
        toast('Deleted project.');
      });
    });
  }

  function openProjects() {
    buildProjectsDrawer();
    drawerEl.classList.add('open');
    renderProjectsList();
  }
  function closeProjects() {
    if (drawerEl) drawerEl.classList.remove('open');
  }

  // =========================================================================
  // 4. DIRECT 1-CLICK PDF PRO BAR INSIDE "PDF STUDIO" RIBBON + SIDEBAR CLEANUP
  // =========================================================================
  function dockPdfProRibbonBar() {
    try {
      // Find the PDF Studio ribbon panel by looking for a button labeled "Encrypt PDF" or "Organize Pages"
      const btns = Array.from(document.querySelectorAll('button'));
      const anchor = btns.find(b => /Encrypt PDF|Organize Pages|Bates Number/i.test(b.textContent || ''));
      if (!anchor) return;
      const panel = anchor.closest('[id*="pdf" i], .ribbon-panel, .ribbon-content, .ribbon-row')?.parentElement || anchor.parentElement?.parentElement;
      if (!panel || panel.querySelector('.kk-pdfpro-strip')) return;

      const strip = document.createElement('div');
      strip.className = 'kk-pdfpro-strip';
      strip.innerHTML = `<span class="kk-pdfpro-strip-lbl">\u{1F6E1}\uFE0F PDF Pro:</span>`;
      const items = [
        { label: '\u{1F512} Redact', run: () => global.KaakithamPdfRedactCompare?.openRedact() },
        { label: '\u{1F50D} Compare PDFs', run: () => global.KaakithamPdfRedactCompare?.openCompare() },
        { label: '\u{1F522} Headers / Page #', run: () => global.KaakithamPdfPolish?.openHeaders() },
        { label: '\u{1F3F7}\uFE0F Bates #', run: () => global.KaakithamPdfPolish?.openBates() },
        { label: '\u{1F5DC}\uFE0F Flatten PDF', run: () => global.KaakithamPdfPolish?.openFlatten() },
        { label: '\u{1F524} Offline OCR', run: () => global.KaakithamPdfOcr?.openFull() },
        { label: '\u{1F516} Bookmarks', run: () => global.KaakithamPdfNav?.openBookmarks() },
        { label: '\u{1F4DD} Fill Forms', run: () => global.KaakithamPdfNav?.openForms() },
        { label: '\u{1F6E1}\uFE0F Security & Sign', run: () => global.KaakithamPdfSecurity?.openSign() },
      ];
      items.forEach(it => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'kk-pdfpro-pill';
        b.textContent = it.label;
        b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); it.run(); });
        strip.appendChild(b);
      });
      if (getComputedStyle(panel).display.includes('flex')) {
        panel.style.flexWrap = 'wrap';
      }
      panel.appendChild(strip);
    } catch (_) {}
  }

  function syncRightSidebarForMode() {
    try {
      const isPpt = !!(document.querySelector('#pagesWrapper .doc-page.ppt-slide') ||
        document.querySelector('#kkt-ppt-root:not([style*="display: none"])'));
      const pptCardKeywords = [
        'Open 96 Shapes & Masks',
        'Slide Effects & Templates',
        'Record Animated Video',
        'Open Theme Engine'
      ];
      document.querySelectorAll('button').forEach(btn => {
        const t = (btn.textContent || '').trim();
        if (!pptCardKeywords.some(k => t.includes(k))) return;
        const card = btn.parentElement;
        if (!card || card.children.length > 4) return;
        card.style.display = isPpt ? '' : 'none';
      });
      // Hide any empty right-sidebar section (e.g. Reader & Review when its buttons are hidden)
      const rightSide = document.getElementById('rightSidebar');
      if (rightSide) {
        rightSide.querySelectorAll('.right-section').forEach((sec) => {
          const box = sec.querySelector('.inspector-box');
          if (!box) return;
          const visibleChildren = Array.from(box.children).filter((ch) => {
            const st = getComputedStyle(ch);
            return st.display !== 'none' && st.visibility !== 'hidden';
          });
          sec.style.display = visibleChildren.length === 0 ? 'none' : '';
        });
      }
    } catch (_) {}
  }

  // =========================================================================
  // 5. AUTO-DOCK & AUTO-SAVE LOOP
  // =========================================================================
  function dockUI() {
    try {
      const navCompress = document.getElementById('navBtnCompress');
      if (navCompress && navCompress.parentElement && !navCompress.parentElement.querySelector('[data-kk-hub-trigger]')) {
        const projBtn = document.createElement('button');
        projBtn.type = 'button';
        projBtn.className = 'kk-hub-btn proj';
        projBtn.setAttribute('data-kk-proj-trigger', '1');
        projBtn.textContent = '\u{1F4C1} Projects';
        projBtn.title = 'Offline Project Library (Auto-Save & Resume)';
        projBtn.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); closeMenu(); openProjects(); });

        const hubBtn = document.createElement('button');
        hubBtn.type = 'button';
        hubBtn.className = 'kk-hub-btn';
        hubBtn.setAttribute('data-kk-hub-trigger', '1');
        hubBtn.textContent = '\u2728 Studio \u25BE';
        hubBtn.title = 'Open all Kaakitham PDF Pro, PPT, AI & Export tools';
        hubBtn.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); toggleMenu(); });

        navCompress.insertAdjacentElement('afterend', projBtn);
        projBtn.insertAdjacentElement('afterend', hubBtn);
      }
      dockPdfProRibbonBar();
      syncRightSidebarForMode();
    } catch (_) {}
  }

  function init() {
    injectStyles();
    applyCompactClass();
    dockUI();

    document.addEventListener('click', e => {
      if (menuEl && menuEl.classList.contains('open') && !menuEl.contains(e.target) && !e.target.closest('[data-kk-hub-trigger]')) {
        closeMenu();
      }
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') { closeMenu(); closeProjects(); }
    });

    // Silent auto-save every 45s when an active saved project is open
    setInterval(async () => {
      if (!currentProjectId) return;
      const snap = snapshotCurrentWorkspace();
      if (!snap) return;
      const existing = (await dbGetAll()).find(p => p.id === currentProjectId);
      if (!existing) return;
      existing.pages = snap.pages;
      existing.count = snap.count;
      existing.themeCss = snap.themeCss;
      existing.updatedAt = Date.now();
      await dbPut(existing);
    }, 45000);

    const obs = new MutationObserver(() => { clearTimeout(dockTimer); dockTimer = setTimeout(dockUI, 240); });
    obs.observe(document.body, { childList: true, subtree: true });
    console.info('[KaakithamStudioHub] Loaded Pro Studio Launcher, PDF Pro Strip & Offline Project Library.');
  }

  global.KaakithamStudioHub = {
    openMenu: toggleMenu,
    openProjects,
    saveCurrent: () => saveCurrentProject(false),
    dock: dockUI
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);