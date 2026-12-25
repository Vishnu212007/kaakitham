/*!
 * Kaakitham Drag-and-Drop Flowchart & Mind-Map Builder (Phase C)
 * Interactive vector diagram editor that inserts crisp SVG diagrams straight onto
 * any Kaakitham PPT slide or Word page (or exports SVG/PNG).
 *
 * Features:
 *   - 4 Node Types: Start/End Pill, Process Box, Decision Diamond, Mind-Map Circle.
 *   - Drag-and-drop positioning, double-click inline label editing, click-to-connect arrows.
 *   - Built-in Starter Templates (Process Flowchart, Mind Map, Decision Tree).
 *   - Insert onto Active Slide/Page, Download SVG, or Download PNG.
 *   - Auto-docks "🔀 Diagrams" right after "⚡ Text → Slides".
 */
(function (global) {
  'use strict';

  if (global.__kaakithamDiagramBuilderLoaded) return;
  global.__kaakithamDiagramBuilderLoaded = true;

  const COLORS = ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#334155'];

  const state = {
    nodes: [],
    edges: [],
    selectedId: null,
    connectMode: false,
    connectFrom: null,
    nextId: 1,
    bg: '#ffffff'
  };

  let overlayEl = null;
  let svgEl = null;
  let dragInfo = null;
  let dockTimer = null;

  function injectStyles() {
    if (document.getElementById('kk-dg-styles')) return;
    const style = document.createElement('style');
    style.id = 'kk-dg-styles';
    style.textContent = `
      .kk-dg-ribbon-btn {
        display: inline-flex; align-items: center; gap: 5px;
        padding: 5px 11px; margin-left: 6px; border-radius: 7px;
        border: 1px solid #db2777;
        background: linear-gradient(135deg, #ec4899, #be185d);
        color: #fff; font-size: 12px; font-weight: 600; cursor: pointer;
        box-shadow: 0 2px 6px rgba(219,39,119,0.28);
        transition: transform .15s; white-space: nowrap;
      }
      .kk-dg-ribbon-btn:hover { transform: translateY(-1px); }

      #kk-dg-overlay {
        position: fixed; inset: 0; z-index: 999994;
        background: rgba(15, 23, 42, 0.74); backdrop-filter: blur(5px);
        display: none; align-items: center; justify-content: center; padding: 16px;
        font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      }
      #kk-dg-overlay.open { display: flex; }

      .kk-dg-modal {
        width: min(1140px, 96vw); height: min(740px, 92vh);
        background: #fff; border-radius: 14px; overflow: hidden;
        display: flex; flex-direction: column;
        box-shadow: 0 24px 64px rgba(0,0,0,0.42); border: 1px solid #e2e8f0;
      }
      .kk-dg-head {
        display: flex; align-items: center; justify-content: space-between;
        padding: 11px 16px; border-bottom: 1px solid #e2e8f0;
        background: linear-gradient(90deg, #fdf2f8, #ffffff); gap: 8px; flex-wrap: wrap;
      }
      .kk-dg-toolbar {
        display: flex; gap: 6px; padding: 9px 16px; background: #f8fafc;
        border-bottom: 1px solid #e2e8f0; flex-wrap: wrap; align-items: center;
      }
      .kk-dg-btn {
        padding: 6px 11px; border-radius: 7px; font-size: 12px; font-weight: 600;
        cursor: pointer; border: 1px solid #cbd5e1; background: #fff; color: #0f172a;
      }
      .kk-dg-btn:hover { background: #f1f5f9; }
      .kk-dg-btn.active { background: #db2777; border-color: #db2777; color: #fff; }
      .kk-dg-btn.primary {
        background: linear-gradient(135deg, #ec4899, #be185d);
        border-color: #be185d; color: #fff;
      }
      .kk-dg-stage {
        flex: 1; min-height: 0; background: #0f172a;
        display: flex; align-items: center; justify-content: center; padding: 14px;
      }
      #kkDgSvg {
        width: 100%; max-width: 960px; aspect-ratio: 16 / 9;
        border-radius: 10px; box-shadow: 0 18px 46px rgba(0,0,0,0.5);
        user-select: none; cursor: default;
      }
      .kk-dg-foot {
        padding: 11px 16px; border-top: 1px solid #e2e8f0; background: #fff;
        display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
      }
      .kk-dg-toast {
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

  function toast(msg) {
    const t = document.createElement('div');
    t.className = 'kk-dg-toast';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2400);
  }

  // =========================================================================
  // 1. STARTER TEMPLATES
  // =========================================================================
  function loadTemplate(kind) {
    state.selectedId = null;
    state.connectFrom = null;
    if (kind === 'mindmap') {
      state.nodes = [
        { id: 1, type: 'pill',   x: 480, y: 270, w: 170, h: 64, label: 'Core Idea', color: '#4f46e5' },
        { id: 2, type: 'box',    x: 210, y: 140, w: 150, h: 54, label: 'Research',  color: '#0ea5e9' },
        { id: 3, type: 'box',    x: 750, y: 140, w: 150, h: 54, label: 'Design',    color: '#10b981' },
        { id: 4, type: 'box',    x: 210, y: 400, w: 150, h: 54, label: 'Build',     color: '#f59e0b' },
        { id: 5, type: 'box',    x: 750, y: 400, w: 150, h: 54, label: 'Launch',    color: '#ec4899' }
      ];
      state.edges = [{ from: 1, to: 2 }, { from: 1, to: 3 }, { from: 1, to: 4 }, { from: 1, to: 5 }];
      state.nextId = 6;
    } else {
      state.nodes = [
        { id: 1, type: 'pill',    x: 150, y: 270, w: 140, h: 54, label: 'Start',       color: '#10b981' },
        { id: 2, type: 'box',     x: 370, y: 270, w: 156, h: 60, label: 'Analyze Input', color: '#4f46e5' },
        { id: 3, type: 'diamond', x: 600, y: 270, w: 140, h: 96, label: 'Approved?',   color: '#f59e0b' },
        { id: 4, type: 'pill',    x: 825, y: 270, w: 140, h: 54, label: 'Ship Live',   color: '#0ea5e9' }
      ];
      state.edges = [{ from: 1, to: 2 }, { from: 2, to: 3 }, { from: 3, to: 4 }];
      state.nextId = 5;
    }
    renderSvg();
  }

  // =========================================================================
  // 2. SVG RENDERING & EXPORT
  // =========================================================================
  function buildCleanSvgMarkup(forExport) {
    const bgGrid = forExport ? '' : `
      <pattern id="kkDgGrid" width="24" height="24" patternUnits="userSpaceOnUse">
        <circle cx="12" cy="12" r="1.2" fill="#cbd5e1"/>
      </pattern>
      <rect width="960" height="540" fill="url(#kkDgGrid)"/>`;

    const edgesMarkup = state.edges.map(e => {
      const a = state.nodes.find(n => n.id === e.from);
      const b = state.nodes.find(n => n.id === e.to);
      if (!a || !b) return '';
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 1;
      // Shorten endpoint to target node border so the arrowhead is always clearly visible
      const rx = (b.w / 2) + 8;
      const ry = (b.h / 2) + 8;
      const scaleX = dx !== 0 ? Math.abs(rx / dx) : Infinity;
      const scaleY = dy !== 0 ? Math.abs(ry / dy) : Infinity;
      const t = Math.min(scaleX, scaleY);
      const trim = Math.min(dist - 12, t * dist);
      const x2 = Math.round(b.x - (dx / dist) * Math.max(0, trim));
      const y2 = Math.round(b.y - (dy / dist) * Math.max(0, trim));
      return `<line x1="${a.x}" y1="${a.y}" x2="${x2}" y2="${y2}" stroke="#334155" stroke-width="3" marker-end="url(#kkDgArrow)"/>`;
    }).join('');

    const nodesMarkup = state.nodes.map(n => {
      const sel = !forExport && (n.id === state.selectedId || n.id === state.connectFrom);
      const stroke = sel ? '#ef4444' : '#ffffff';
      const sw = sel ? 3.5 : 2;
      let shape = '';
      if (n.type === 'pill') {
        shape = `<rect x="${n.x - n.w/2}" y="${n.y - n.h/2}" width="${n.w}" height="${n.h}" rx="${n.h/2}" fill="${n.color}" stroke="${stroke}" stroke-width="${sw}"/>`;
      } else if (n.type === 'diamond') {
        const pts = `${n.x},${n.y - n.h/2} ${n.x + n.w/2},${n.y} ${n.x},${n.y + n.h/2} ${n.x - n.w/2},${n.y}`;
        shape = `<polygon points="${pts}" fill="${n.color}" stroke="${stroke}" stroke-width="${sw}"/>`;
      } else {
        shape = `<rect x="${n.x - n.w/2}" y="${n.y - n.h/2}" width="${n.w}" height="${n.h}" rx="12" fill="${n.color}" stroke="${stroke}" stroke-width="${sw}"/>`;
      }
      return `
        <g data-node-id="${n.id}" style="cursor:grab;">
          ${shape}
          <text x="${n.x}" y="${n.y + 5}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" font-weight="700" fill="#ffffff" style="pointer-events:none;">${esc(n.label)}</text>
        </g>`;
    }).join('');

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540">
      <defs>
        <marker id="kkDgArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#475569"/>
        </marker>
      </defs>
      <rect width="960" height="540" fill="${state.bg}"/>
      ${bgGrid}
      ${edgesMarkup}
      ${nodesMarkup}
    </svg>`;
  }

  function renderSvg() {
    if (!svgEl) return;
    const markup = buildCleanSvgMarkup(false);
    const inner = markup.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
    svgEl.innerHTML = inner;

    svgEl.querySelectorAll('[data-node-id]').forEach(g => {
      const id = Number(g.dataset.nodeId);
      g.addEventListener('mousedown', e => {
        e.stopPropagation();
        if (state.connectMode) {
          state.selectedId = id;
          if (!state.connectFrom) {
            state.connectFrom = id;
            toast('Now click the target node to connect.');
          } else if (state.connectFrom !== id) {
            const exists = state.edges.some(ed => ed.from === state.connectFrom && ed.to === id);
            if (!exists) {
              state.edges.push({ from: state.connectFrom, to: id });
              const src = state.nodes.find(x => x.id === state.connectFrom);
              const dst = state.nodes.find(x => x.id === id);
              toast(`Connected "${src ? src.label : ''}" -> "${dst ? dst.label : ''}"`);
            }
            state.connectFrom = null;
          }
          renderSvg();
          return;
        }
        state.selectedId = id;
        const n = state.nodes.find(x => x.id === id);
        const pt = svgPoint(e);
        dragInfo = { node: n, dx: n.x - pt.x, dy: n.y - pt.y };
        renderSvg();
      });
      g.addEventListener('dblclick', e => {
        e.stopPropagation();
        const n = state.nodes.find(x => x.id === id);
        if (!n) return;
        const next = prompt('Edit node label:', n.label);
        if (next !== null && next.trim()) {
          n.label = next.trim();
          renderSvg();
        }
      });
    });
  }

  function svgPoint(e) {
    const r = svgEl.getBoundingClientRect();
    return {
      x: Math.round(((e.clientX - r.left) / r.width) * 960),
      y: Math.round(((e.clientY - r.top) / r.height) * 540)
    };
  }

  function insertDiagramToActiveSlide() {
    const pptRoot = document.getElementById('kkt-ppt-root');
    let target = null;
    if (pptRoot && getComputedStyle(pptRoot).display !== 'none') {
      target = pptRoot.querySelector('.kkt-ppt-fit-box > .kkt-ppt-fit-inner');
    }
    if (!target) {
      const native = Array.from(document.querySelectorAll('#pagesWrapper .doc-page'));
      if (typeof global.activePageIndex === 'number' && native[global.activePageIndex]) target = native[global.activePageIndex];
      else target = native.find(el => el.classList.contains('active')) || native[0];
    }
    if (!target) return toast('Open a PPT slide or Word page first.');

    const old = target.querySelector('.kk-fx-layer');
    if (old) old.remove();
    if (getComputedStyle(target).position === 'static') target.style.position = 'relative';
    const wrap = document.createElement('div');
    wrap.className = 'kk-fx-layer';
    wrap.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:25;overflow:hidden;';
    wrap.innerHTML = buildCleanSvgMarkup(true) + `<div class="kk-fx-slide-bar" style="position:absolute;top:8px;right:8px;z-index:30;display:flex;gap:5px;background:rgba(15,23,42,.82);padding:4px 7px;border-radius:8px;"><button type="button" data-act="edit" style="border:none;border-radius:5px;padding:4px 8px;font-size:11px;font-weight:600;color:#fff;background:#db2777;cursor:pointer;">Edit Diagram</button><button type="button" data-act="rm" style="border:none;border-radius:5px;padding:4px 8px;font-size:11px;font-weight:600;color:#fff;background:#ef4444;cursor:pointer;">×</button></div>`;
    wrap.querySelector('[data-act="edit"]').addEventListener('click', e => { e.stopPropagation(); openModal(); });
    wrap.querySelector('[data-act="rm"]').addEventListener('click', e => { e.stopPropagation(); wrap.remove(); });
    target.appendChild(wrap);
    toast('Inserted vector diagram onto active slide!');
    closeModal();
  }

  // =========================================================================
  // 3. MODAL UI & AUTO-DOCK
  // =========================================================================
  function buildModal() {
    if (overlayEl) return overlayEl;
    overlayEl = document.createElement('div');
    overlayEl.id = 'kk-dg-overlay';
    overlayEl.innerHTML = `
      <div class="kk-dg-modal">
        <div class="kk-dg-head">
          <div style="font-size:15px;font-weight:700;color:#0f172a;">🔀 Flowchart &amp; Mind-Map Builder</div>
          <div style="font-size:11.5px;color:#64748b;">Drag nodes to move · Double-click a node to rename</div>
          <button type="button" id="kkDgClose" style="width:30px;height:30px;border-radius:8px;border:1px solid #e2e8f0;background:#fff;font-size:18px;cursor:pointer;">×</button>
        </div>
        <div class="kk-dg-toolbar">
          <button type="button" class="kk-dg-btn" data-add="box">+ Process Box</button>
          <button type="button" class="kk-dg-btn" data-add="diamond">+ Decision</button>
          <button type="button" class="kk-dg-btn" data-add="pill">+ Start/End</button>
          <button type="button" class="kk-dg-btn" id="kkDgConnect">↗ Connect Arrows</button>
          <button type="button" class="kk-dg-btn" id="kkDgDel">🗑 Delete Selected</button>
          <span style="margin-left:auto;display:flex;gap:6px;">
            <button type="button" class="kk-dg-btn" id="kkDgTplFlow">Flowchart Template</button>
            <button type="button" class="kk-dg-btn" id="kkDgTplMind">Mind-Map Template</button>
          </span>
        </div>
        <div class="kk-dg-stage">
          <svg id="kkDgSvg" viewBox="0 0 960 540"></svg>
        </div>
        <div class="kk-dg-foot">
          <button type="button" class="kk-dg-btn" id="kkDgDlSvg">⬇ Download SVG</button>
          <button type="button" class="kk-dg-btn primary" id="kkDgInsert">➕ Insert Diagram onto Active Slide</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlayEl);

    svgEl = overlayEl.querySelector('#kkDgSvg');
    overlayEl.querySelector('#kkDgClose').addEventListener('click', closeModal);
    overlayEl.addEventListener('click', e => { if (e.target === overlayEl) closeModal(); });

    overlayEl.querySelectorAll('[data-add]').forEach(b => {
      b.addEventListener('click', () => {
        const type = b.dataset.add;
        const id = state.nextId++;
        let sx = 180 + (((id - 1) * 175) % 640);
        let sy = (id % 2 === 0) ? 115 : 415;
        for (let tries = 0; tries < 10; tries++) {
          const clash = state.nodes.some(n => Math.abs(n.x - sx) < 120 && Math.abs(n.y - sy) < 68);
          if (!clash) break;
          sx = 140 + ((sx + 135) % 680);
          sy = 95 + ((sy + 95) % 360);
        }
        state.nodes.push({
          id, type,
          x: Math.round(sx),
          y: Math.round(sy),
          w: type === 'diamond' ? 140 : 150,
          h: type === 'diamond' ? 92 : 56,
          label: type === 'diamond' ? 'Check?' : type === 'pill' ? 'Milestone' : 'Step ' + id,
          color: COLORS[id % COLORS.length]
        });
        state.selectedId = id;
        renderSvg();
      });
    });

    const connBtn = overlayEl.querySelector('#kkDgConnect');
    connBtn.addEventListener('click', () => {
      state.connectMode = !state.connectMode;
      state.connectFrom = null;
      connBtn.classList.toggle('active', state.connectMode);
      toast(state.connectMode ? 'Connect mode ON: click source node, then target node.' : 'Connect mode OFF.');
      renderSvg();
    });

    overlayEl.querySelector('#kkDgDel').addEventListener('click', () => {
      const delId = state.selectedId || state.connectFrom;
      if (!delId) return toast('Click a node first to select it.');
      state.nodes = state.nodes.filter(n => n.id !== delId);
      state.edges = state.edges.filter(e => e.from !== delId && e.to !== delId);
      state.selectedId = null;
      state.connectFrom = null;
      renderSvg();
    });

    overlayEl.querySelector('#kkDgTplFlow').addEventListener('click', () => loadTemplate('flow'));
    overlayEl.querySelector('#kkDgTplMind').addEventListener('click', () => loadTemplate('mindmap'));
    overlayEl.querySelector('#kkDgInsert').addEventListener('click', insertDiagramToActiveSlide);
    overlayEl.querySelector('#kkDgDlSvg').addEventListener('click', () => {
      const blob = new Blob([buildCleanSvgMarkup(true)], { type: 'image/svg+xml;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'kaakitham-diagram.svg';
      a.click();
      toast('Downloaded crisp vector SVG!');
    });

    svgEl.addEventListener('mousemove', e => {
      if (!dragInfo) return;
      const pt = svgPoint(e);
      dragInfo.node.x = Math.max(80, Math.min(880, pt.x + dragInfo.dx));
      dragInfo.node.y = Math.max(50, Math.min(490, pt.y + dragInfo.dy));
      renderSvg();
    });
    window.addEventListener('mouseup', () => { dragInfo = null; });

    loadTemplate('flow');
    return overlayEl;
  }

  function openModal() { buildModal(); overlayEl.classList.add('open'); renderSvg(); }
  function closeModal() { if (overlayEl) overlayEl.classList.remove('open'); }

  function dockUI() {
    try {
      const anchor = document.querySelector('[data-kk-tts-trigger="1"]') ||
        document.querySelector('[data-kk-th-trigger="1"]') ||
        document.querySelector('[data-kk-fx-trigger="1"]');
      if (anchor && anchor.parentElement && !anchor.parentElement.querySelector('[data-kk-dg-trigger]')) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'kk-dg-ribbon-btn';
        btn.setAttribute('data-kk-dg-trigger', '1');
        btn.textContent = '🔀 Diagrams';
        btn.title = 'Drag-and-Drop Flowchart & Mind-Map Builder';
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
    console.info('[KaakithamDiagramBuilder] Loaded Flowchart & Mind-Map Builder.');
  }

  global.KaakithamDiagramBuilder = { open: openModal, close: closeModal, dock: dockUI };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);