/*!
 * Kaakitham One-Click Deck Theme & Font Palette Engine (Phase 4)
 * Dual-Engine Instant Restyler for:
 *   1) Uploaded PPTX Workspace (#kkt-ppt-root .kkt-ppt-fit-box > .kkt-ppt-fit-inner)
 *   2) Native Kaakitham PPT / Document Editor (#pagesWrapper .doc-page)
 *
 * Features:
 *   - 10 Curated Pro Presentation Themes (backgrounds, typography, accents).
 *   - Custom Brand Color Pickers (Background, Heading, Body, Accent) + 5 Font Pairings
 *     + Subtle Background Patterns (Dots, Grid, Diagonal).
 *   - Apply to Entire Deck, Apply to Current Slide Only, or Reset to Original.
 *   - Persists cleanly into Cinema Presenter, Standalone HTML Export, and Video Recording.
 *   - Auto-docks "🎨 Deck Themes" into Kaakitham ribbon & right sidebar.
 */
(function (global) {
  'use strict';

  if (global.__kaakithamThemeEngineLoaded) return;
  global.__kaakithamThemeEngineLoaded = true;

  // =========================================================================
  // 1. CURATED THEMES & FONT PAIRINGS
  // =========================================================================
  const THEMES = [
    {
      id: 'midnight-neon', name: 'Midnight Neon',
      bg: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%)',
      solidBg: '#0f172a', heading: '#f8fafc', body: '#cbd5e1', accent: '#6366f1',
      cardBg: 'rgba(30,41,59,0.72)', cardBorder: 'rgba(129,140,248,0.35)', fontPair: 'modern'
    },
    {
      id: 'editorial-cream', name: 'Editorial Cream',
      bg: 'linear-gradient(135deg, #fdfbf7 0%, #f5efe6 100%)',
      solidBg: '#fdfbf7', heading: '#1c1917', body: '#44403c', accent: '#c2410c',
      cardBg: 'rgba(255,255,255,0.85)', cardBorder: '#e7e5e4', fontPair: 'editorial'
    },
    {
      id: 'executive-navy', name: 'Executive Navy',
      bg: 'linear-gradient(135deg, #0b192c 0%, #1e3a5f 100%)',
      solidBg: '#0b192c', heading: '#ffffff', body: '#dbeafe', accent: '#f59e0b',
      cardBg: 'rgba(15,23,42,0.55)', cardBorder: 'rgba(245,158,11,0.35)', fontPair: 'classic'
    },
    {
      id: 'forest-minimal', name: 'Forest Minimal',
      bg: 'linear-gradient(135deg, #022c22 0%, #064e3b 100%)',
      solidBg: '#022c22', heading: '#ecfdf5', body: '#a7f3d0', accent: '#34d399',
      cardBg: 'rgba(6,78,59,0.65)', cardBorder: 'rgba(52,211,153,0.35)', fontPair: 'modern'
    },
    {
      id: 'sunset-pitch', name: 'Sunset Pitch',
      bg: 'linear-gradient(135deg, #1c1917 0%, #431407 100%)',
      solidBg: '#1c1917', heading: '#fff7ed', body: '#fed7aa', accent: '#f97316',
      cardBg: 'rgba(41,37,36,0.72)', cardBorder: 'rgba(249,115,22,0.35)', fontPair: 'display'
    },
    {
      id: 'swiss-clean', name: 'Swiss Clean',
      bg: 'linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)',
      solidBg: '#ffffff', heading: '#09090b', body: '#3f3f46', accent: '#dc2626',
      cardBg: '#ffffff', cardBorder: '#e4e4e7', fontPair: 'modern'
    },
    {
      id: 'royal-obsidian', name: 'Royal Obsidian',
      bg: 'linear-gradient(135deg, #1a0b2e 0%, #3b0764 100%)',
      solidBg: '#1a0b2e', heading: '#faf5ff', body: '#e9d5ff', accent: '#c084fc',
      cardBg: 'rgba(46,16,101,0.65)', cardBorder: 'rgba(192,132,252,0.38)', fontPair: 'display'
    },
    {
      id: 'ocean-breeze', name: 'Ocean Breeze',
      bg: 'linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%)',
      solidBg: '#f0f9ff', heading: '#0c4a6e', body: '#334155', accent: '#0284c7',
      cardBg: 'rgba(255,255,255,0.88)', cardBorder: '#bae6fd', fontPair: 'modern'
    },
    {
      id: 'cyber-noir', name: 'Cyber Noir',
      bg: 'linear-gradient(135deg, #09090b 0%, #18181b 100%)',
      solidBg: '#09090b', heading: '#f4f4f5', body: '#a1a1aa', accent: '#10b981',
      cardBg: 'rgba(24,24,27,0.82)', cardBorder: 'rgba(16,185,129,0.4)', fontPair: 'tech'
    },
    {
      id: 'pastel-studio', name: 'Pastel Studio',
      bg: 'linear-gradient(135deg, #fdf4ff 0%, #eef2ff 100%)',
      solidBg: '#fdf4ff', heading: '#312e81', body: '#475569', accent: '#7c3aed',
      cardBg: 'rgba(255,255,255,0.88)', cardBorder: '#ddd6fe', fontPair: 'editorial'
    }
  ];

  const FONT_PAIRS = {
    modern:    { label: 'Modern Geometric',  head: '"Segoe UI", system-ui, -apple-system, sans-serif', body: 'system-ui, -apple-system, Segoe UI, sans-serif' },
    editorial: { label: 'Editorial Serif',   head: 'Georgia, "Times New Roman", serif',                 body: 'system-ui, -apple-system, Segoe UI, sans-serif' },
    classic:   { label: 'Executive Classic', head: '"Trebuchet MS", "Segoe UI", sans-serif',            body: 'Georgia, serif' },
    display:   { label: 'Bold Pitch Display',head: '"Arial Black", Impact, system-ui, sans-serif',      body: 'system-ui, -apple-system, sans-serif' },
    tech:      { label: 'Tech Mono + Sans',  head: 'ui-monospace, Consolas, monospace',                 body: 'system-ui, -apple-system, sans-serif' }
  };

  const PATTERNS = [
    { id: 'none',     label: 'Clean (No Pattern)' },
    { id: 'dots',     label: 'Subtle Dots' },
    { id: 'grid',     label: 'Blueprint Grid' },
    { id: 'diagonal', label: 'Soft Diagonals' }
  ];

  const state = {
    selectedId: 'midnight-neon',
    customBg: '#0f172a',
    customHeading: '#f8fafc',
    customBody: '#cbd5e1',
    customAccent: '#6366f1',
    useCustomColors: false,
    fontPair: 'modern',
    pattern: 'none'
  };

  let overlayEl = null;
  let dockTimer = null;

  // =========================================================================
  // 2. UI STYLES
  // =========================================================================
  function injectUiStyles() {
    if (document.getElementById('kk-theme-ui-styles')) return;
    const style = document.createElement('style');
    style.id = 'kk-theme-ui-styles';
    style.textContent = `
      .kk-th-ribbon-btn {
        display: inline-flex; align-items: center; gap: 5px;
        padding: 5px 11px; margin-left: 6px; border-radius: 7px;
        border: 1px solid #d97706;
        background: linear-gradient(135deg, #f59e0b, #d97706);
        color: #fff; font-size: 12px; font-weight: 600; cursor: pointer;
        box-shadow: 0 2px 6px rgba(217,119,6,0.28);
        transition: transform .15s, box-shadow .15s; white-space: nowrap;
      }
      .kk-th-ribbon-btn:hover { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(217,119,6,0.42); }

      .kk-th-side-card {
        margin-top: 8px; padding: 10px; border-radius: 10px;
        background: linear-gradient(135deg, #fffbeb, #fef3c7);
        border: 1px solid #fcd34d; display: flex; flex-direction: column; gap: 6px;
      }
      .kk-th-side-card button {
        width: 100%; padding: 7px 10px; border-radius: 7px; border: none;
        background: linear-gradient(135deg, #f59e0b, #d97706);
        color: #fff; font-size: 11px; font-weight: 600; cursor: pointer;
      }
      .kk-th-side-card button:hover { filter: brightness(1.06); }

      #kk-th-overlay {
        position: fixed; inset: 0; z-index: 999993;
        background: rgba(15, 23, 42, 0.72); backdrop-filter: blur(5px);
        display: none; align-items: center; justify-content: center;
        padding: 16px;
        font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      }
      #kk-th-overlay.open { display: flex; }

      .kk-th-modal {
        width: min(980px, 95vw); max-height: 92vh;
        background: #ffffff; border-radius: 14px; overflow: hidden;
        display: flex; flex-direction: column;
        box-shadow: 0 24px 64px rgba(0,0,0,0.42);
        border: 1px solid #e2e8f0;
      }
      .kk-th-head {
        display: flex; align-items: center; justify-content: space-between;
        padding: 13px 18px; border-bottom: 1px solid #e2e8f0;
        background: linear-gradient(90deg, #fffbeb, #ffffff);
      }
      .kk-th-title { font-size: 15px; font-weight: 700; color: #0f172a; }
      .kk-th-close {
        width: 30px; height: 30px; border-radius: 8px; border: 1px solid #e2e8f0;
        background: #fff; color: #475569; font-size: 18px; cursor: pointer;
      }
      .kk-th-close:hover { background: #fee2e2; color: #dc2626; }

      .kk-th-body { display: flex; flex: 1; min-height: 0; overflow: hidden; }
      .kk-th-left {
        flex: 1; padding: 16px 18px; overflow-y: auto; background: #f8fafc;
        display: flex; flex-direction: column; gap: 12px;
      }
      .kk-th-grid {
        display: grid; grid-template-columns: repeat(auto-fill, minmax(175px, 1fr));
        gap: 10px;
      }
      .kk-th-swatch {
        border-radius: 10px; overflow: hidden; border: 2px solid #cbd5e1;
        cursor: pointer; background: #fff; transition: transform .15s, border-color .15s;
        text-align: left; padding: 0;
      }
      .kk-th-swatch:hover { transform: translateY(-2px); border-color: #f59e0b; }
      .kk-th-swatch.active { border-color: #d97706; box-shadow: 0 0 0 3px rgba(245,158,11,0.28); }
      .kk-th-swatch-preview {
        height: 76px; padding: 10px 12px; display: flex; flex-direction: column;
        justify-content: space-between; position: relative;
      }
      .kk-th-swatch-bar { height: 5px; width: 38%; border-radius: 99px; }
      .kk-th-swatch-foot {
        padding: 7px 10px; font-size: 11.5px; font-weight: 700; color: #0f172a;
        background: #fff; display: flex; justify-content: space-between; align-items: center;
      }
      .kk-th-dots { display: flex; gap: 3px; }
      .kk-th-dot { width: 9px; height: 9px; border-radius: 50%; border: 1px solid rgba(0,0,0,0.15); }

      .kk-th-right {
        width: 310px; flex-shrink: 0; border-left: 1px solid #e2e8f0;
        background: #ffffff; padding: 16px; overflow-y: auto;
        display: flex; flex-direction: column; gap: 12px;
      }
      .kk-th-live-mini {
        border-radius: 10px; padding: 14px; min-height: 112px;
        border: 1px solid #e2e8f0; display: flex; flex-direction: column;
        justify-content: center; gap: 6px; position: relative; overflow: hidden;
      }
      .kk-th-field label {
        display: block; font-size: 11px; font-weight: 700; color: #475569;
        margin-bottom: 4px; text-transform: uppercase; letter-spacing: .03em;
      }
      .kk-th-field select {
        width: 100%; padding: 7px 9px; border-radius: 8px;
        border: 1px solid #cbd5e1; font-size: 12px; background: #fff; color: #0f172a;
      }
      .kk-th-colors { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .kk-th-color-item {
        display: flex; align-items: center; gap: 6px; padding: 5px 8px;
        border: 1px solid #e2e8f0; border-radius: 8px; font-size: 11px; font-weight: 600; color: #334155;
      }
      .kk-th-color-item input[type="color"] {
        width: 22px; height: 22px; border: none; padding: 0; background: none; cursor: pointer;
      }

      .kk-th-foot {
        padding: 12px 18px; border-top: 1px solid #e2e8f0; background: #fff;
        display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
      }
      .kk-th-btn {
        padding: 8px 14px; border-radius: 8px; font-size: 12px; font-weight: 600;
        cursor: pointer; border: 1px solid #cbd5e1; background: #fff; color: #0f172a;
      }
      .kk-th-btn:hover { background: #f1f5f9; }
      .kk-th-btn.primary {
        background: linear-gradient(135deg, #f59e0b, #d97706);
        border-color: #d97706; color: #fff;
      }
      .kk-th-btn.danger { color: #dc2626; border-color: #fecaca; background: #fef2f2; }

      .kk-th-toast {
        position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%);
        z-index: 999999; background: #0f172a; color: #fff; padding: 9px 16px;
        border-radius: 999px; font-size: 12px; font-weight: 600;
        box-shadow: 0 10px 28px rgba(0,0,0,0.35);
      }
    `;
    document.head.appendChild(style);
  }

  function toast(msg) {
    const t = document.createElement('div');
    t.className = 'kk-th-toast';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2400);
  }

  function isVis(el) {
    if (!el || !document.body.contains(el)) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  // =========================================================================
  // 3. LIVE THEME CSS ENGINE (PERSISTS IN PRESENTER, HTML EXPORT & VIDEO)
  // =========================================================================
  function getActiveConfig() {
    const base = THEMES.find(t => t.id === state.selectedId) || THEMES[0];
    const fonts = FONT_PAIRS[state.fontPair] || FONT_PAIRS.modern;
    return {
      bg: state.useCustomColors ? state.customBg : base.bg,
      solidBg: state.useCustomColors ? state.customBg : base.solidBg,
      heading: state.useCustomColors ? state.customHeading : base.heading,
      body: state.useCustomColors ? state.customBody : base.body,
      accent: state.useCustomColors ? state.customAccent : base.accent,
      cardBg: base.cardBg,
      cardBorder: base.cardBorder,
      headFont: fonts.head,
      bodyFont: fonts.body,
      pattern: state.pattern
    };
  }

  function getPatternBg(patternId, accent) {
    if (patternId === 'dots') {
      return `radial-gradient(${accent}28 1.5px, transparent 1.5px)`;
    }
    if (patternId === 'grid') {
      return `linear-gradient(${accent}1a 1px, transparent 1px), linear-gradient(90deg, ${accent}1a 1px, transparent 1px)`;
    }
    if (patternId === 'diagonal') {
      return `repeating-linear-gradient(45deg, ${accent}14 0, ${accent}14 2px, transparent 2px, transparent 16px)`;
    }
    return '';
  }

  function ensureLiveThemeStyleTag() {
    let st = document.getElementById('kk-theme-live-css');
    if (!st) {
      st = document.createElement('style');
      st.id = 'kk-theme-live-css';
      // Include .slide-theme- marker so Standalone HTML Export automatically bundles it!
      st.textContent = `
        /* .slide-theme-kaakitham-engine */
        [data-kk-themed="1"] {
          background: var(--kk-th-bg) !important;
          color: var(--kk-th-body) !important;
          font-family: var(--kk-th-font-body) !important;
        }
        [data-kk-themed="1"]::before {
          content: "";
          position: absolute; inset: 0; pointer-events: none; z-index: 0;
          background-image: var(--kk-th-pattern, none);
          background-size: var(--kk-th-pattern-size, 24px 24px);
        }
        [data-kk-themed="1"] h1,
        [data-kk-themed="1"] h2,
        [data-kk-themed="1"] h3 {
          color: var(--kk-th-heading) !important;
          font-family: var(--kk-th-font-head) !important;
        }
        [data-kk-themed="1"] h1 {
          border-left: 5px solid var(--kk-th-accent);
          padding-left: 14px;
        }
        [data-kk-themed="1"] p,
        [data-kk-themed="1"] li {
          color: var(--kk-th-body) !important;
          font-family: var(--kk-th-font-body) !important;
        }
        [data-kk-themed="1"] a,
        [data-kk-themed="1"] strong {
          color: var(--kk-th-accent) !important;
        }
        [data-kk-themed="1"] .floating-box {
          background: var(--kk-th-card-bg) !important;
          border: 1px solid var(--kk-th-card-border) !important;
          border-radius: 10px;
        }
        [data-kk-themed="1"] table th {
          background: var(--kk-th-accent) !important;
          color: #ffffff !important;
        }
        [data-kk-themed="1"] table td {
          border-color: var(--kk-th-card-border) !important;
          color: var(--kk-th-body) !important;
        }
      `;
      document.head.appendChild(st);
    }
  }

  function getTargetSlides(scope) {
    const pptRoot = document.getElementById('kkt-ppt-root');
    if (pptRoot && isVis(pptRoot)) {
      const inners = Array.from(pptRoot.querySelectorAll('.kkt-ppt-fit-box'))
        .map(b => b.querySelector('.kkt-ppt-fit-inner')).filter(Boolean);
      if (inners.length) {
        if (scope === 'current') {
          const thumbs = Array.from(pptRoot.querySelectorAll('.kkt-ppt-thumb'));
          const idx = Math.max(0, thumbs.findIndex(t => t.classList.contains('kkt-ppt-thumb-active')));
          return [inners[idx] || inners[0]];
        }
        return inners;
      }
    }

    const nativeSlides = Array.from(
      document.querySelectorAll('#pagesWrapper .doc-page.ppt-slide, #pagesWrapper .doc-page, .doc-page.ppt-slide')
    ).filter(isVis);
    if (!nativeSlides.length) return [];

    if (scope === 'current') {
      if (typeof global.activePageIndex === 'number' && nativeSlides[global.activePageIndex]) {
        return [nativeSlides[global.activePageIndex]];
      }
      const act = nativeSlides.find(el => el.classList.contains('active'));
      return [act || nativeSlides[0]];
    }
    return nativeSlides;
  }

  function applyTheme(scope) {
    const targets = getTargetSlides(scope);
    if (!targets.length) {
      toast('Open a PPT presentation or uploaded .pptx first.');
      return;
    }
    ensureLiveThemeStyleTag();
    const cfg = getActiveConfig();
    const pat = getPatternBg(cfg.pattern, cfg.accent);
    const patSize = cfg.pattern === 'grid' ? '28px 28px' : '22px 22px';

    targets.forEach(el => {
      if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
      el.setAttribute('data-kk-themed', '1');
      el.style.setProperty('--kk-th-bg', cfg.bg);
      el.style.setProperty('--kk-th-heading', cfg.heading);
      el.style.setProperty('--kk-th-body', cfg.body);
      el.style.setProperty('--kk-th-accent', cfg.accent);
      el.style.setProperty('--kk-th-card-bg', cfg.cardBg);
      el.style.setProperty('--kk-th-card-border', cfg.cardBorder);
      el.style.setProperty('--kk-th-font-head', cfg.headFont);
      el.style.setProperty('--kk-th-font-body', cfg.bodyFont);
      el.style.setProperty('--kk-th-pattern', pat || 'none');
      el.style.setProperty('--kk-th-pattern-size', patSize);
    });

    const label = scope === 'all' ? `all ${targets.length} slides` : 'current slide';
    toast(`Applied theme to ${label}!`);
    closeModal();
  }

  function resetTheme() {
    const targets = getTargetSlides('all');
    targets.forEach(el => {
      el.removeAttribute('data-kk-themed');
      ['--kk-th-bg', '--kk-th-heading', '--kk-th-body', '--kk-th-accent',
       '--kk-th-card-bg', '--kk-th-card-border', '--kk-th-font-head',
       '--kk-th-font-body', '--kk-th-pattern', '--kk-th-pattern-size']
        .forEach(prop => el.style.removeProperty(prop));
    });
    toast('Reset deck to original styling.');
    closeModal();
  }

  // =========================================================================
  // 4. MODAL UI
  // =========================================================================
  function updateMiniPreview() {
    if (!overlayEl) return;
    const cfg = getActiveConfig();
    const mini = overlayEl.querySelector('#kkThMini');
    const pat = getPatternBg(cfg.pattern, cfg.accent);
    mini.style.background = cfg.bg;
    mini.style.backgroundImage = pat ? `${pat}, ${cfg.bg}` : cfg.bg;
    mini.style.backgroundSize = pat ? '20px 20px, auto' : 'auto';
    mini.innerHTML = `
      <div style="font-size:10px;font-weight:800;letter-spacing:1.4px;color:${cfg.accent};">LIVE THEME PREVIEW</div>
      <div style="font-size:19px;font-weight:800;color:${cfg.heading};font-family:${cfg.headFont};border-left:4px solid ${cfg.accent};padding-left:10px;">Quarterly Strategy Deck</div>
      <div style="font-size:12px;color:${cfg.body};font-family:${cfg.bodyFont};">Headings, body text, cards, and accents restyle cleanly across your deck.</div>
    `;
  }

  function selectThemePreset(id) {
    const t = THEMES.find(x => x.id === id);
    if (!t) return;
    state.selectedId = id;
    state.useCustomColors = false;
    state.customBg = t.solidBg;
    state.customHeading = t.heading;
    state.customBody = t.body;
    state.customAccent = t.accent;
    state.fontPair = t.fontPair;

    if (overlayEl) {
      overlayEl.querySelectorAll('.kk-th-swatch').forEach(b => b.classList.toggle('active', b.dataset.id === id));
      overlayEl.querySelector('#kkThColBg').value = t.solidBg;
      overlayEl.querySelector('#kkThColHead').value = t.heading;
      overlayEl.querySelector('#kkThColBody').value = t.body;
      overlayEl.querySelector('#kkThColAcc').value = t.accent;
      overlayEl.querySelector('#kkThFont').value = t.fontPair;
      updateMiniPreview();
    }
  }

  function buildModal() {
    if (overlayEl) return overlayEl;
    overlayEl = document.createElement('div');
    overlayEl.id = 'kk-th-overlay';
    overlayEl.innerHTML = `
      <div class="kk-th-modal">
        <div class="kk-th-head">
          <div class="kk-th-title">🎨 One-Click Deck Theme & Font Palette Engine</div>
          <button type="button" class="kk-th-close" id="kkThClose">×</button>
        </div>

        <div class="kk-th-body">
          <div class="kk-th-left">
            <div style="font-size:12px;font-weight:700;color:#475569;">10 CURATED PRESENTATION THEMES</div>
            <div class="kk-th-grid">
              ${THEMES.map(t => `
                <button type="button" class="kk-th-swatch ${t.id === state.selectedId ? 'active' : ''}" data-id="${t.id}">
                  <div class="kk-th-swatch-preview" style="background:${t.bg};">
                    <div style="font-size:14px;font-weight:800;color:${t.heading};">Aa Headline</div>
                    <div style="font-size:10px;color:${t.body};opacity:.9;">Body typography sample</div>
                    <div class="kk-th-swatch-bar" style="background:${t.accent};"></div>
                  </div>
                  <div class="kk-th-swatch-foot">
                    <span>${t.name}</span>
                    <span class="kk-th-dots">
                      <span class="kk-th-dot" style="background:${t.solidBg};"></span>
                      <span class="kk-th-dot" style="background:${t.accent};"></span>
                    </span>
                  </div>
                </button>
              `).join('')}
            </div>
          </div>

          <div class="kk-th-right">
            <div class="kk-th-live-mini" id="kkThMini"></div>

            <div class="kk-th-field">
              <label>Font Pairing</label>
              <select id="kkThFont">
                ${Object.entries(FONT_PAIRS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('')}
              </select>
            </div>

            <div class="kk-th-field">
              <label>Background Pattern</label>
              <select id="kkThPat">
                ${PATTERNS.map(p => `<option value="${p.id}">${p.label}</option>`).join('')}
              </select>
            </div>

            <div class="kk-th-field">
              <label>Custom Brand Colors</label>
              <div class="kk-th-colors">
                <label class="kk-th-color-item"><input type="color" id="kkThColBg" value="${state.customBg}"> Background</label>
                <label class="kk-th-color-item"><input type="color" id="kkThColHead" value="${state.customHeading}"> Heading</label>
                <label class="kk-th-color-item"><input type="color" id="kkThColBody" value="${state.customBody}"> Body</label>
                <label class="kk-th-color-item"><input type="color" id="kkThColAcc" value="${state.customAccent}"> Accent</label>
              </div>
            </div>
          </div>
        </div>

        <div class="kk-th-foot">
          <button type="button" class="kk-th-btn danger" id="kkThReset">↺ Reset Deck</button>
          <div style="display:flex;gap:8px;">
            <button type="button" class="kk-th-btn" id="kkThApplyOne">Apply to Current Slide</button>
            <button type="button" class="kk-th-btn primary" id="kkThApplyAll">✨ Apply to Entire Deck</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(overlayEl);

    overlayEl.addEventListener('click', e => { if (e.target === overlayEl) closeModal(); });
    overlayEl.querySelector('#kkThClose').addEventListener('click', closeModal);
    overlayEl.querySelectorAll('.kk-th-swatch').forEach(b => {
      b.addEventListener('click', () => selectThemePreset(b.dataset.id));
    });
    overlayEl.querySelector('#kkThFont').addEventListener('change', e => {
      state.fontPair = e.target.value; updateMiniPreview();
    });
    overlayEl.querySelector('#kkThPat').addEventListener('change', e => {
      state.pattern = e.target.value; updateMiniPreview();
    });

    const bindColor = (sel, key) => {
      overlayEl.querySelector(sel).addEventListener('input', e => {
        state[key] = e.target.value;
        state.useCustomColors = true;
        updateMiniPreview();
      });
    };
    bindColor('#kkThColBg', 'customBg');
    bindColor('#kkThColHead', 'customHeading');
    bindColor('#kkThColBody', 'customBody');
    bindColor('#kkThColAcc', 'customAccent');

    overlayEl.querySelector('#kkThReset').addEventListener('click', resetTheme);
    overlayEl.querySelector('#kkThApplyOne').addEventListener('click', () => applyTheme('current'));
    overlayEl.querySelector('#kkThApplyAll').addEventListener('click', () => applyTheme('all'));

    updateMiniPreview();
    return overlayEl;
  }

  function openModal() {
    buildModal();
    overlayEl.classList.add('open');
    updateMiniPreview();
  }

  function closeModal() {
    if (overlayEl) overlayEl.classList.remove('open');
  }

  // =========================================================================
  // 5. AUTO-DOCK INTO KAAKITHAM RIBBON & RIGHT SIDEBAR
  // =========================================================================
  function dockUI() {
    try {
      const anchor = document.querySelector('[data-kk-vid-trigger="1"]') ||
        document.querySelector('[data-kk-info-trigger="1"]') ||
        document.querySelector('[data-kk-pres-trigger="1"]') ||
        document.querySelector('[data-kk-fx-trigger="1"]');
      if (anchor && anchor.parentElement && !anchor.parentElement.querySelector('[data-kk-th-trigger]')) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'kk-th-ribbon-btn';
        btn.setAttribute('data-kk-th-trigger', '1');
        btn.textContent = '🎨 Deck Themes';
        btn.title = 'One-Click Deck Theme & Font Palette Engine';
        btn.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); openModal(); });
        anchor.insertAdjacentElement('afterend', btn);
      }

      const sideAnchor = document.querySelector('.kk-vid-side-card') ||
        document.querySelector('.kk-info-side-card') ||
        document.querySelector('.kk-pres-side-card');
      if (sideAnchor && sideAnchor.parentElement && !sideAnchor.parentElement.querySelector('.kk-th-side-card')) {
        const card = document.createElement('div');
        card.className = 'kk-th-side-card';
        card.innerHTML = `
          <div style="font-size:11px;font-weight:700;color:#92400e;">One-Click Deck Themes & Fonts</div>
          <button type="button">🎨 Open Theme Engine</button>
        `;
        card.querySelector('button').addEventListener('click', openModal);
        sideAnchor.insertAdjacentElement('afterend', card);
      }
    } catch (err) {
      console.warn('[KaakithamThemeEngine] Dock error:', err);
    }
  }

  function init() {
    injectUiStyles();
    dockUI();
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && overlayEl && overlayEl.classList.contains('open')) closeModal();
    });
    const obs = new MutationObserver(() => {
      if (dockTimer) clearTimeout(dockTimer);
      dockTimer = setTimeout(dockUI, 240);
    });
    obs.observe(document.body, { childList: true, subtree: true });
    console.info('[KaakithamThemeEngine] Loaded 10 presentation themes + custom brand engine.');
  }

  global.KaakithamThemeEngine = {
    open: openModal,
    close: closeModal,
    apply: applyTheme,
    reset: resetTheme,
    dock: dockUI
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);