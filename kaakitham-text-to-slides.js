/*!
 * Kaakitham Text-to-Slide Deck Generator (Phase B)
 * Converts raw pasted notes, Markdown headings, or bullet outlines into a complete,
 * styled multi-slide presentation inside Kaakitham — 100% offline, zero AI API required.
 *
 * Features:
 *   - Smart outline parser: recognizes "# Title", "## Slide Heading", "- Bullets",
 *     "vs" / "|" 2-column splits, and automatic Cover + Agenda + Summary slides.
 *   - 5 Pro Visual Themes (Midnight Indigo, Editorial Cream, Emerald Pro, Sunset Pitch, Clean Light).
 *   - Live slide-by-slide preview before generating.
 *   - Dual-engine insertion into Kaakitham Native PPT Editor or Uploaded PPTX Workspace.
 *   - Auto-docks "⚡ Text → Slides" into the ribbon & right sidebar.
 */
(function (global) {
  'use strict';

  if (global.__kaakithamTextToSlidesLoaded) return;
  global.__kaakithamTextToSlidesLoaded = true;

  const THEMES = {
    indigo:  { name: 'Midnight Indigo', bg1: '#0f172a', bg2: '#1e1b4b', card: '#1e293b', border: '#334155', title: '#f8fafc', body: '#cbd5e1', accent: '#818cf8' },
    cream:   { name: 'Editorial Cream', bg1: '#fdfbf7', bg2: '#f5efe6', card: '#ffffff', border: '#e7e5e4', title: '#1c1917', body: '#44403c', accent: '#c2410c' },
    emerald: { name: 'Emerald Pro',     bg1: '#022c22', bg2: '#064e3b', card: '#065f46', border: '#10b98155', title: '#ecfdf5', body: '#a7f3d0', accent: '#34d399' },
    sunset:  { name: 'Sunset Pitch',    bg1: '#1c1917', bg2: '#431407', card: '#292524', border: '#f9731655', title: '#fff7ed', body: '#fed7aa', accent: '#fb923c' },
    light:   { name: 'Clean Light',     bg1: '#f8fafc', bg2: '#eef2ff', card: '#ffffff', border: '#e2e8f0', title: '#0f172a', body: '#334155', accent: '#4f46e5' }
  };

  const SAMPLE_OUTLINE = `# Future of Local-First Software
Building fast, private apps that run directly in your browser

## Why Local-First Matters
- Instant speed with zero network latency
- Complete user privacy — files never leave the device
- Works 100% offline on flights, trains, or low-bandwidth networks

## Cloud vs Local-First
- Cloud: Requires login, subscriptions, and server uploads | Local: Zero sign-up, instant load, private storage
- Cloud: Breaks when offline | Local: Full editing & export offline

## Key 2026 Milestones
- Launch Cinema Presenter with 6 live transitions
- Ship Animated Infographics & HD Video Export
- Add Watermark Cleanup & Visual Diagram Builder

## Thank You
Questions, feedback, and next steps`;

  const state = {
    theme: 'indigo',
    text: SAMPLE_OUTLINE,
    parsed: [],
    previewIdx: 0
  };

  let overlayEl = null;
  let dockTimer = null;

  function injectStyles() {
    if (document.getElementById('kk-tts-styles')) return;
    const style = document.createElement('style');
    style.id = 'kk-tts-styles';
    style.textContent = `
      .kk-tts-ribbon-btn {
        display: inline-flex; align-items: center; gap: 5px;
        padding: 5px 11px; margin-left: 6px; border-radius: 7px;
        border: 1px solid #7c3aed;
        background: linear-gradient(135deg, #8b5cf6, #6d28d9);
        color: #fff; font-size: 12px; font-weight: 600; cursor: pointer;
        box-shadow: 0 2px 6px rgba(124,58,237,0.28);
        transition: transform .15s; white-space: nowrap;
      }
      .kk-tts-ribbon-btn:hover { transform: translateY(-1px); }

      #kk-tts-overlay {
        position: fixed; inset: 0; z-index: 999994;
        background: rgba(15, 23, 42, 0.74); backdrop-filter: blur(5px);
        display: none; align-items: center; justify-content: center; padding: 16px;
        font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      }
      #kk-tts-overlay.open { display: flex; }

      .kk-tts-modal {
        width: min(1140px, 96vw); height: min(740px, 92vh);
        background: #fff; border-radius: 14px; overflow: hidden;
        display: flex; flex-direction: column;
        box-shadow: 0 24px 64px rgba(0,0,0,0.42); border: 1px solid #e2e8f0;
      }
      .kk-tts-head {
        display: flex; align-items: center; justify-content: space-between;
        padding: 12px 18px; border-bottom: 1px solid #e2e8f0;
        background: linear-gradient(90deg, #f5f3ff, #ffffff);
      }
      .kk-tts-body { flex: 1; min-height: 0; display: flex; overflow: hidden; }
      .kk-tts-left {
        width: 390px; flex-shrink: 0; border-right: 1px solid #e2e8f0;
        padding: 14px 16px; background: #f8fafc;
        display: flex; flex-direction: column; gap: 10px;
      }
      .kk-tts-left textarea {
        flex: 1; width: 100%; box-sizing: border-box; resize: none;
        padding: 10px; border-radius: 9px; border: 1px solid #cbd5e1;
        font-family: ui-monospace, Consolas, monospace; font-size: 12px; line-height: 1.5;
      }
      .kk-tts-right {
        flex: 1; min-width: 0; background: #0f172a; padding: 18px;
        display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px;
      }
      .kk-tts-stage {
        width: 100%; max-width: 680px; aspect-ratio: 16 / 9;
        border-radius: 10px; overflow: hidden; box-shadow: 0 18px 46px rgba(0,0,0,0.55);
      }
      .kk-tts-stage svg { width: 100%; height: 100%; display: block; }
      .kk-tts-pills { display: flex; gap: 6px; flex-wrap: wrap; justify-content: center; }
      .kk-tts-pill {
        padding: 4px 10px; border-radius: 999px; border: 1px solid #334155;
        background: #1e293b; color: #cbd5e1; font-size: 11px; font-weight: 600; cursor: pointer;
      }
      .kk-tts-pill.active { background: #7c3aed; border-color: #a78bfa; color: #fff; }
      .kk-tts-foot {
        padding: 12px 18px; border-top: 1px solid #e2e8f0; background: #fff;
        display: flex; align-items: center; justify-content: space-between; gap: 10px;
      }
      .kk-tts-btn {
        padding: 8px 14px; border-radius: 8px; font-size: 12px; font-weight: 600;
        cursor: pointer; border: 1px solid #cbd5e1; background: #fff; color: #0f172a;
      }
      .kk-tts-btn.primary {
        background: linear-gradient(135deg, #8b5cf6, #6d28d9);
        border-color: #6d28d9; color: #fff;
      }
      .kk-tts-toast {
        position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%);
        z-index: 999999; background: #0f172a; color: #fff; padding: 9px 16px;
        border-radius: 999px; font-size: 12px; font-weight: 600;
      }
    `;
    document.head.appendChild(style);
  }

  function esc(s) {
    return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function wrap(text, maxChars) {
    const words = String(text || '').trim().split(/\s+/);
    const out = []; let cur = '';
    for (const w of words) {
      if ((cur + ' ' + w).trim().length > maxChars && cur) { out.push(cur); cur = w; }
      else cur = (cur + ' ' + w).trim();
    }
    if (cur) out.push(cur);
    return out.slice(0, 3);
  }

  function toast(msg) {
    const t = document.createElement('div');
    t.className = 'kk-tts-toast';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2500);
  }

  // =========================================================================
  // 1. OUTLINE PARSER -> STRUCTURED SLIDE DECK
  // =========================================================================
  function parseOutline(raw) {
    const lines = String(raw || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const slides = [];
    let current = null;

    for (const line of lines) {
      if (/^#\s+/.test(line)) {
        current = { type: 'cover', title: line.replace(/^#\s+/, ''), subtitle: '', bullets: [] };
        slides.push(current);
      } else if (/^##\s+/.test(line)) {
        current = { type: 'content', title: line.replace(/^##\s+/, ''), subtitle: '', bullets: [] };
        slides.push(current);
      } else if (/^[-*•]\s+/.test(line)) {
        if (!current) {
          current = { type: 'content', title: 'Key Points', subtitle: '', bullets: [] };
          slides.push(current);
        }
        current.bullets.push(line.replace(/^[-*•]\s+/, ''));
      } else {
        if (!current) {
          current = { type: 'cover', title: line, subtitle: '', bullets: [] };
          slides.push(current);
        } else if (!current.subtitle && !current.bullets.length) {
          current.subtitle = line;
        } else {
          current.bullets.push(line);
        }
      }
    }

    // Detect 2-column comparison slides (containing "|") or closing slide
    slides.forEach((s, idx) => {
      if (s.type === 'content' && s.bullets.some(b => b.includes('|'))) {
        s.type = 'split';
      } else if (idx === slides.length - 1 && idx > 0 && s.bullets.length === 0) {
        s.type = 'closing';
      }
    });

    return slides.length ? slides : [{ type: 'cover', title: 'Untitled Presentation', subtitle: 'Add headings with ## and bullets with -', bullets: [] }];
  }

  // =========================================================================
  // 2. ANIMATED SVG SLIDE RENDERER (16:9, 960x540)
  // =========================================================================
  function buildSlideSvg(slide, idx, total) {
    const th = THEMES[state.theme] || THEMES.indigo;
    const id = 'tts' + idx + Math.random().toString(36).slice(2, 6);

    const headCss = `
      <defs>
        <linearGradient id="${id}-bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${th.bg1}"/><stop offset="100%" stop-color="${th.bg2}"/>
        </linearGradient>
      </defs>
      <style>
        @keyframes ${id}-up { 0%{opacity:0;transform:translateY(22px)} 100%{opacity:1;transform:translateY(0)} }
        .${id}-a { animation: ${id}-up .6s cubic-bezier(.22,1,.36,1) both; }
      </style>
      <rect width="960" height="540" fill="url(#${id}-bg)"/>
      <circle cx="880" cy="80" r="150" fill="${th.accent}" opacity="0.1"/>
      <circle cx="80" cy="480" r="110" fill="${th.accent}" opacity="0.08"/>
      <text x="908" y="516" text-anchor="end" font-family="system-ui,sans-serif" font-size="11" font-weight="700" fill="${th.body}" opacity="0.55">${idx + 1} / ${total}</text>
    `;

    if (slide.type === 'cover' || slide.type === 'closing') {
      const titleLines = wrap(slide.title, 26);
      const subLines = wrap(slide.subtitle, 54);
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540">
        ${headCss}
        <g class="${id}-a">
          <rect x="72" y="168" width="68" height="6" rx="3" fill="${th.accent}"/>
          ${titleLines.map((l, i) => `<text x="72" y="${232 + i * 62}" font-family="system-ui,sans-serif" font-size="52" font-weight="900" fill="${th.title}">${esc(l)}</text>`).join('')}
          ${subLines.map((l, i) => `<text x="72" y="${232 + titleLines.length * 62 + 16 + i * 28}" font-family="system-ui,sans-serif" font-size="20" fill="${th.body}">${esc(l)}</text>`).join('')}
        </g>
      </svg>`;
    }

    if (slide.type === 'split') {
      const leftItems = [], rightItems = [];
      slide.bullets.forEach(b => {
        const parts = b.split('|');
        leftItems.push((parts[0] || '').trim());
        if (parts[1]) rightItems.push(parts[1].trim());
      });
      const renderCol = (items, x, delay) => `
        <g class="${id}-a" style="animation-delay:${delay}s">
          <rect x="${x}" y="156" width="406" height="318" rx="16" fill="${th.card}" stroke="${th.border}" stroke-width="1.5"/>
          ${items.slice(0, 4).map((it, i) => {
            const ls = wrap(it, 34);
            return `<circle cx="${x + 28}" cy="${198 + i * 72}" r="5" fill="${th.accent}"/>` +
              ls.map((l, li) => `<text x="${x + 44}" y="${203 + i * 72 + li * 20}" font-family="system-ui,sans-serif" font-size="15.5" font-weight="600" fill="${th.body}">${esc(l)}</text>`).join('');
          }).join('')}
        </g>`;
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540">
        ${headCss}
        <text x="64" y="84" font-family="system-ui,sans-serif" font-size="12" font-weight="800" letter-spacing="2" fill="${th.accent}">COMPARISON</text>
        <text x="64" y="124" font-family="system-ui,sans-serif" font-size="34" font-weight="900" fill="${th.title}">${esc(slide.title)}</text>
        ${renderCol(leftItems, 64, 0.12)}
        ${renderCol(rightItems, 490, 0.24)}
      </svg>`;
    }

    // Standard bullet cards layout
    const cards = slide.bullets.slice(0, 4).map((b, i) => {
      const y = 160 + i * 84;
      const ls = wrap(b, 62);
      return `
        <g class="${id}-a" style="animation-delay:${(0.1 + i * 0.12).toFixed(2)}s">
          <rect x="64" y="${y}" width="832" height="70" rx="12" fill="${th.card}" stroke="${th.border}" stroke-width="1.5"/>
          <rect x="64" y="${y}" width="7" height="70" rx="3.5" fill="${th.accent}"/>
          <circle cx="102" cy="${y + 35}" r="15" fill="${th.accent}26"/>
          <text x="102" y="${y + 40}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="13" font-weight="800" fill="${th.accent}">${i + 1}</text>
          ${ls.map((l, li) => `<text x="132" y="${y + (ls.length > 1 ? 30 : 41) + li * 21}" font-family="system-ui,sans-serif" font-size="16.5" font-weight="600" fill="${th.body}">${esc(l)}</text>`).join('')}
        </g>`;
    }).join('');

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540">
      ${headCss}
      <text x="64" y="84" font-family="system-ui,sans-serif" font-size="12" font-weight="800" letter-spacing="2" fill="${th.accent}">SLIDE ${idx + 1}</text>
      <text x="64" y="124" font-family="system-ui,sans-serif" font-size="34" font-weight="900" fill="${th.title}">${esc(slide.title)}</text>
      ${cards}
    </svg>`;
  }

  // =========================================================================
  // 3. DUAL-ENGINE DECK BUILDER
  // =========================================================================
  function isVis(el) {
    if (!el || !document.body.contains(el)) return false;
    const cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && el.getBoundingClientRect().width > 0;
  }

  function getActiveSlide() {
    const pptRoot = document.getElementById('kkt-ppt-root');
    if (pptRoot && isVis(pptRoot)) {
      const inner = pptRoot.querySelector('.kkt-ppt-fit-box > .kkt-ppt-fit-inner');
      if (inner) return { engine: 'pptx', el: inner, root: pptRoot };
    }
    const native = Array.from(document.querySelectorAll('#pagesWrapper .doc-page')).filter(isVis);
    if (native.length) {
      if (typeof global.activePageIndex === 'number' && native[global.activePageIndex]) {
        return { engine: 'native', el: native[global.activePageIndex] };
      }
      return { engine: 'native', el: native[native.length - 1] };
    }
    return null;
  }

  function addSlideAndWait() {
    return new Promise(resolve => {
      const hit = getActiveSlide();
      if (hit && hit.engine === 'pptx' && hit.root) {
        const btn = Array.from(hit.root.querySelectorAll('button')).find(b => /^\+ Slide$/i.test((b.textContent || '').trim()));
        if (btn) btn.click();
        setTimeout(resolve, 260);
        return;
      }
      const addBtn = Array.from(document.querySelectorAll('button, [role="button"]')).find(b => {
        const t = (b.textContent || '').trim();
        return (/^\+\s*(Add|New\s*Slide)$/i.test(t) || /^New\s*Slide$/i.test(t)) && isVis(b);
      });
      if (addBtn) {
        addBtn.click();
        setTimeout(resolve, 260);
      } else {
        setTimeout(resolve, 140);
      }
    });
  }

  function mountSvg(targetEl, svg) {
    if (!targetEl) return;
    const old = targetEl.querySelector('.kk-fx-layer');
    if (old) old.remove();
    if (getComputedStyle(targetEl).position === 'static') targetEl.style.position = 'relative';
    const wrap = document.createElement('div');
    wrap.className = 'kk-fx-layer';
    wrap.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:25;overflow:hidden;';
    wrap.innerHTML = svg + `<div class="kk-fx-slide-bar" style="position:absolute;top:8px;right:8px;z-index:30;display:flex;gap:5px;background:rgba(15,23,42,.82);padding:4px 7px;border-radius:8px;"><button type="button" data-act="rm" style="border:none;border-radius:5px;padding:4px 8px;font-size:11px;font-weight:600;color:#fff;background:#ef4444;cursor:pointer;">×</button></div>`;
    wrap.querySelector('[data-act="rm"]').addEventListener('click', e => { e.stopPropagation(); wrap.remove(); });
    targetEl.appendChild(wrap);
  }

  async function generateFullDeck() {
    if (!getActiveSlide()) {
      if (typeof global.createNewDocument === 'function') {
        global.createNewDocument('ppt');
        await new Promise(r => setTimeout(r, 350));
      } else {
        return toast('Open a PPT presentation first.');
      }
    }
    const slides = parseOutline(state.text);
    for (let i = 0; i < slides.length; i++) {
      if (i > 0) await addSlideAndWait();
      const hit = getActiveSlide();
      if (hit) mountSvg(hit.el, buildSlideSvg(slides[i], i, slides.length));
    }
    toast(`Generated ${slides.length} styled slides!`);
    closeModal();
  }

  // =========================================================================
  // 4. MODAL UI & AUTO-DOCK
  // =========================================================================
  function updatePreview() {
    state.parsed = parseOutline(state.text);
    if (state.previewIdx >= state.parsed.length) state.previewIdx = 0;
    const stage = overlayEl.querySelector('#kkTtsStage');
    const pills = overlayEl.querySelector('#kkTtsPills');
    stage.innerHTML = buildSlideSvg(state.parsed[state.previewIdx], state.previewIdx, state.parsed.length);
    pills.innerHTML = state.parsed.map((s, i) =>
      `<button type="button" class="kk-tts-pill ${i === state.previewIdx ? 'active' : ''}" data-i="${i}">Slide ${i + 1}</button>`
    ).join('');
    pills.querySelectorAll('.kk-tts-pill').forEach(b => {
      b.addEventListener('click', () => { state.previewIdx = Number(b.dataset.i); updatePreview(); });
    });
    overlayEl.querySelector('#kkTtsCount').textContent = `${state.parsed.length} slides detected`;
  }

  function buildModal() {
    if (overlayEl) return overlayEl;
    overlayEl = document.createElement('div');
    overlayEl.id = 'kk-tts-overlay';
    overlayEl.innerHTML = `
      <div class="kk-tts-modal">
        <div class="kk-tts-head">
          <div style="font-size:15px;font-weight:700;color:#0f172a;">⚡ Text-to-Slide Deck Generator</div>
          <button type="button" id="kkTtsClose" style="width:30px;height:30px;border-radius:8px;border:1px solid #e2e8f0;background:#fff;font-size:18px;cursor:pointer;">×</button>
        </div>
        <div class="kk-tts-body">
          <div class="kk-tts-left">
            <div style="font-size:11px;font-weight:700;color:#475569;text-transform:uppercase;">Paste Outline (# Cover, ## Slide, - Bullet, | Split)</div>
            <textarea id="kkTtsInput"></textarea>
            <div style="display:flex;gap:6px;align-items:center;">
              <label style="font-size:11px;font-weight:700;color:#475569;">Theme:</label>
              <select id="kkTtsTheme" style="flex:1;padding:6px 8px;border-radius:7px;border:1px solid #cbd5e1;font-size:12px;">
                ${Object.entries(THEMES).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="kk-tts-right">
            <div class="kk-tts-stage" id="kkTtsStage"></div>
            <div class="kk-tts-pills" id="kkTtsPills"></div>
          </div>
        </div>
        <div class="kk-tts-foot">
          <span id="kkTtsCount" style="font-size:12px;font-weight:700;color:#475569;">0 slides</span>
          <button type="button" class="kk-tts-btn primary" id="kkTtsBuild">⚡ Generate Full Slide Deck</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlayEl);

    const ta = overlayEl.querySelector('#kkTtsInput');
    ta.value = state.text;
    ta.addEventListener('input', () => { state.text = ta.value; updatePreview(); });
    overlayEl.querySelector('#kkTtsTheme').addEventListener('change', e => { state.theme = e.target.value; updatePreview(); });
    overlayEl.querySelector('#kkTtsClose').addEventListener('click', closeModal);
    overlayEl.addEventListener('click', e => { if (e.target === overlayEl) closeModal(); });
    overlayEl.querySelector('#kkTtsBuild').addEventListener('click', generateFullDeck);
    updatePreview();
    return overlayEl;
  }

  function openModal() { buildModal(); overlayEl.classList.add('open'); updatePreview(); }
  function closeModal() { if (overlayEl) overlayEl.classList.remove('open'); }

  function dockUI() {
    try {
      const anchor = document.querySelector('[data-kk-th-trigger="1"]') ||
        document.querySelector('[data-kk-vid-trigger="1"]') ||
        document.querySelector('[data-kk-fx-trigger="1"]');
      if (anchor && anchor.parentElement && !anchor.parentElement.querySelector('[data-kk-tts-trigger]')) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'kk-tts-ribbon-btn';
        btn.setAttribute('data-kk-tts-trigger', '1');
        btn.textContent = '⚡ Text → Slides';
        btn.title = 'Convert pasted notes/outline into a full styled slide deck';
        btn.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); openModal(); });
        anchor.insertAdjacentElement('afterend', btn);
      }
    } catch (_) {}
  }

  function init() {
    injectStyles();
    dockUI();
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && overlayEl?.classList.contains('open')) closeModal(); });
    const obs = new MutationObserver(() => { clearTimeout(dockTimer); dockTimer = setTimeout(dockUI, 260); });
    obs.observe(document.body, { childList: true, subtree: true });
    console.info('[KaakithamTextToSlides] Loaded Text-to-Slide Deck Generator.');
  }

  global.KaakithamTextToSlides = { open: openModal, close: closeModal, dock: dockUI };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);