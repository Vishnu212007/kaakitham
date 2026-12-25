/*!
 * Kaakitham MS PowerPoint Stock Images/Icons Modal & Interactive 3D Models Studio (Phase C)
 * Matches MS PowerPoint's:
 *   1. Stock Images Modal: Images | Icons | Cutout People | Stickers | Videos | Illustrations | Cartoon People
 *      with live search, category pills, and 100% offline vector/canvas assets + local file import.
 *   2. Interactive 3D Models Studio: Built-in 360-degree rotatable 3D models (Beating Heart, Earth Globe,
 *      Crystal Cube, DNA Helix, Pyramid, Torus) + MS PPT 3D Model Views (Front/Back/Left/Right/Top/Iso),
 *      3D Animations (Turntable, Swing, Pulse), drag-to-orbit handle, resize, and drag-to-move.
 */
(function (global) {
  'use strict';

  if (global.__kaakithamPptMedia3DLoaded) return;
  global.__kaakithamPptMedia3DLoaded = true;

  let stockModalEl = null;
  let modal3DEl = null;
  let targetPlaceholder = null;
  let activeStockTab = 'Images';
  let searchQuery = '';
  let selectedStockItem = null;
  let selected3DId = 'heart';
  let dockTimer = null;

  // =========================================================================
  // 1. STYLES
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('kk-media3d-styles')) return;
    const style = document.createElement('style');
    style.id = 'kk-media3d-styles';
    style.textContent = `
      #kk-stock-overlay, #kk-3d-overlay {
        position: fixed; inset: 0; z-index: 999990;
        background: rgba(15,23,42,0.55); backdrop-filter: blur(3px);
        display: none; align-items: center; justify-content: center;
        font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
      }
      #kk-stock-overlay.open, #kk-3d-overlay.open { display: flex; }

      .kk-m3-dialog {
        width: min(860px, 94vw); height: min(580px, 88vh);
        background: #ffffff; border-radius: 10px; border: 1px solid #cbd5e1;
        box-shadow: 0 24px 64px rgba(15,23,42,0.36);
        display: flex; flex-direction: column; overflow: hidden; color: #1e293b;
      }
      .kk-m3-head {
        display: flex; align-items: center; justify-content: space-between;
        padding: 12px 18px 8px; background: #ffffff;
      }
      .kk-m3-title { font-size: 18px; font-weight: 700; color: #0f172a; }
      .kk-m3-close {
        border: none; background: transparent; font-size: 20px; color: #475569;
        cursor: pointer; width: 30px; height: 30px; border-radius: 6px;
      }
      .kk-m3-close:hover { background: #fee2e2; color: #b91c1c; }

      .kk-m3-tabs {
        display: flex; gap: 6px; padding: 0 18px; border-bottom: 1px solid #e2e8f0;
        overflow-x: auto; scrollbar-width: none;
      }
      .kk-m3-tab {
        border: none; background: transparent; color: #475569;
        padding: 8px 10px; font-size: 13px; font-weight: 600; cursor: pointer;
        border-bottom: 2.5px solid transparent; white-space: nowrap;
      }
      .kk-m3-tab:hover { color: #b7472a; }
      .kk-m3-tab.active { color: #b7472a; border-bottom-color: #b7472a; font-weight: 700; }

      .kk-m3-searchbar {
        display: flex; gap: 8px; padding: 10px 18px; background: #f8fafc;
        border-bottom: 1px solid #e2e8f0; align-items: center;
      }
      .kk-m3-search {
        flex: 1; padding: 7px 12px; border: 1px solid #cbd5e1; border-radius: 7px;
        font-size: 13px; color: #0f172a; background: #fff;
      }
      .kk-m3-search:focus { outline: none; border-color: #b7472a; }

      .kk-m3-gridwrap {
        flex: 1; overflow-y: auto; padding: 14px 18px; background: #ffffff;
      }
      .kk-m3-grid {
        display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 12px;
      }
      .kk-m3-card {
        border: 2px solid #e2e8f0; border-radius: 9px; background: #f8fafc;
        padding: 10px 8px; cursor: pointer; text-align: center;
        display: flex; flex-direction: column; align-items: center; gap: 6px;
        transition: all .12s;
      }
      .kk-m3-card:hover { border-color: #fb923c; background: #fff7ed; }
      .kk-m3-card.active {
        border-color: #b7472a; background: #ffedd5;
        box-shadow: 0 0 0 2px rgba(183,71,42,0.18);
      }
      .kk-m3-thumb {
        width: 100%; height: 84px; border-radius: 6px; overflow: hidden;
        display: flex; align-items: center; justify-content: center;
        background: #ffffff; border: 1px solid #e2e8f0;
      }
      .kk-m3-lbl { font-size: 11.5px; font-weight: 700; color: #1e293b; }

      .kk-m3-foot {
        display: flex; align-items: center; justify-content: space-between;
        padding: 10px 18px; border-top: 1px solid #e2e8f0; background: #f8fafc;
      }
      .kk-m3-btn {
        border: 1px solid #cbd5e1; background: #fff; color: #334155;
        border-radius: 6px; padding: 7px 16px; font-size: 12.5px; font-weight: 700; cursor: pointer;
      }
      .kk-m3-btn:hover { background: #f1f5f9; }
      .kk-m3-btn.primary { background: #b7472a; border-color: #b7472a; color: #fff; }
      .kk-m3-btn.primary:hover { filter: brightness(1.08); }

      /* Mounted Interactive 3D Model Widget on Slide */
      .kk-3d-widget {
        position: absolute; left: 32%; top: 18%; width: 280px; height: 280px;
        z-index: 38; border: 1.5px dashed transparent; border-radius: 10px;
        cursor: move; user-select: none; box-sizing: border-box;
      }
      .kk-3d-widget.in-slot {
        position: relative; left: 0; top: 0; width: 100%; height: 100%; cursor: default;
      }
      .kk-3d-widget:hover, .kk-3d-widget.selected { border-color: #94a3b8; }
      .kk-3d-canvas { width: 100%; height: 100%; display: block; pointer-events: none; }

      /* Center 3D Orbit Drag Handle (MS PowerPoint exact UX) */
      .kk-3d-orbit {
        position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%);
        width: 34px; height: 34px; border-radius: 50%;
        background: rgba(255,255,255,0.88); border: 1.5px solid #64748b; color: #0f172a;
        font-size: 16px; display: flex; align-items: center; justify-content: center;
        cursor: grab; opacity: 0; transition: opacity .15s; z-index: 8;
        box-shadow: 0 3px 10px rgba(0,0,0,0.22);
      }
      .kk-3d-widget:hover .kk-3d-orbit, .kk-3d-widget.selected .kk-3d-orbit { opacity: 1; }
      .kk-3d-orbit:active { cursor: grabbing; background: #ea580c; color: #fff; border-color: #ea580c; }

      /* 3D Model Views & Animation Bar */
      .kk-3d-bar {
        position: absolute; top: -34px; left: 50%; transform: translateX(-50%);
        display: flex; gap: 3px; background: rgba(15,23,42,0.9);
        padding: 4px 6px; border-radius: 8px; opacity: 0; transition: opacity .15s;
        white-space: nowrap; z-index: 12;
      }
      .kk-3d-widget:hover .kk-3d-bar, .kk-3d-widget.selected .kk-3d-bar { opacity: 1; }
      .kk-3d-bar button {
        border: none; border-radius: 5px; background: rgba(255,255,255,0.12); color: #fff;
        font-size: 10.5px; font-weight: 700; padding: 3px 6px; cursor: pointer;
      }
      .kk-3d-bar button:hover, .kk-3d-bar button.active { background: #ea580c; }
      .kk-3d-bar button.del { background: #dc2626; }

      .kk-3d-resize {
        position: absolute; right: -6px; bottom: -6px; width: 13px; height: 13px;
        border-radius: 50%; background: #ffffff; border: 2px solid #ea580c;
        cursor: nwse-resize; opacity: 0; transition: opacity .15s; z-index: 9;
      }
      .kk-3d-widget:hover .kk-3d-resize, .kk-3d-widget.selected .kk-3d-resize { opacity: 1; }
    `;
    document.head.appendChild(style);
  }

  function toast(msg) {
    let el = document.getElementById('kk-pm-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'kk-pm-toast';
      el.style.cssText = 'position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:999999;background:#0f172a;color:#fff;padding:9px 16px;border-radius:10px;font-size:12.5px;font-weight:700;box-shadow:0 10px 28px rgba(15,23,42,0.35);transition:opacity .2s;';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.opacity = '1';
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.style.opacity = '0'; }, 2400);
  }

  function getActiveSlide() {
    const slides = Array.from(document.querySelectorAll('#pagesWrapper .doc-page.ppt-slide'));
    if (!slides.length) return null;
    return slides.find(s => s.classList.contains('active')) || slides[0];
  }

  // =========================================================================
  // 2. OFFLINE STOCK MEDIA LIBRARY (7 MS POWERPOINT TABS)
  // =========================================================================
  function makeBannerSvg(c1, c2, shape, title) {
    return `<svg viewBox="0 0 240 140" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:100%;">
      <defs><linearGradient id="g_${title.replace(/\W/g,'')}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs>
      <rect width="240" height="140" fill="url(#g_${title.replace(/\W/g,'')})"/>
      ${shape}
    </svg>`;
  }

  const STOCK_CATALOG = {
    Images: [
      { id: 'img_ocean', name: 'Ocean Horizon', tags: 'ocean water sea blue nature', html: makeBannerSvg('#0369a1', '#06b6d4', '<path d="M0 95 Q60 72 120 95 T240 95 V140 H0 Z" fill="rgba(255,255,255,0.22)"/><circle cx="185" cy="40" r="22" fill="#fde68a" opacity="0.85"/>', 'ocean') },
      { id: 'img_mountain', name: 'Alpine Sunset', tags: 'mountain sunset nature landscape', html: makeBannerSvg('#7c2d12', '#f97316', '<polygon points="0,140 75,45 150,140" fill="#1e293b" opacity="0.82"/><polygon points="90,140 175,35 240,140" fill="#0f172a" opacity="0.9"/><circle cx="52" cy="40" r="18" fill="#fef08a"/>', 'mountain') },
      { id: 'img_tech', name: 'Cyber Circuit', tags: 'tech technology abstract dark', html: makeBannerSvg('#0f172a', '#312e81', '<circle cx="60" cy="70" r="38" fill="none" stroke="#38bdf8" stroke-width="2" opacity="0.5"/><circle cx="170" cy="60" r="52" fill="none" stroke="#a855f7" stroke-width="2" opacity="0.45"/><line x1="20" y1="110" x2="220" y2="30" stroke="#38bdf8" stroke-width="1.5" opacity="0.6"/>', 'tech') },
      { id: 'img_forest', name: 'Emerald Forest', tags: 'forest nature green eco', html: makeBannerSvg('#064e3b', '#10b981', '<polygon points="40,140 70,55 100,140" fill="#022c22"/><polygon points="110,140 150,40 190,140" fill="#065f46"/><polygon points="165,140 200,62 235,140" fill="#022c22"/>', 'forest') },
      { id: 'img_city', name: 'Night Skyline', tags: 'city business skyline building', html: makeBannerSvg('#020617', '#1e3a8a', '<rect x="20" y="60" width="32" height="80" fill="#0f172a"/><rect x="60" y="35" width="38" height="105" fill="#1e293b"/><rect x="108" y="50" width="42" height="90" fill="#0f172a"/><rect x="160" y="25" width="46" height="115" fill="#1e293b"/>', 'city') },
      { id: 'img_aurora', name: 'Northern Lights', tags: 'aurora sky space night', html: makeBannerSvg('#020617', '#4c1d95', '<path d="M0 70 Q80 20 160 65 T240 40" fill="none" stroke="#34d399" stroke-width="18" opacity="0.35"/><path d="M0 95 Q90 45 170 85 T240 60" fill="none" stroke="#38bdf8" stroke-width="14" opacity="0.35"/>', 'aurora') }
    ],
    Icons: [
      ['Rocket', '\u{1F680}', 'launch startup'], ['Analytics', '\u{1F4C8}', 'chart graph business'],
      ['Idea', '\u{1F4A1}', 'bulb innovation'], ['Target', '\u{1F3AF}', 'goal focus'],
      ['Globe', '\u{1F30D}', 'world earth'], ['Security', '\u{1F512}', 'lock shield'],
      ['Lightning', '\u26A1', 'fast power'], ['Trophy', '\u{1F3C6}', 'award win'],
      ['Laptop', '\u{1F4BB}', 'computer tech'], ['Phone', '\u{1F4F1}', 'mobile phone'],
      ['Brain', '\u{1F9E0}', 'ai mind'], ['Check', '\u2705', 'done verified']
    ].map(([n, e, t]) => ({ id: 'ico_' + n, name: n, tags: n.toLowerCase() + ' ' + t, html: `<div style="font-size:46px;line-height:1;">${e}</div>` })),
    'Cutout People': [
      ['Presenter', '\u{1F9D1}\u200D\u{1F4BC}', 'business presenter'],
      ['Developer', '\u{1F469}\u200D\u{1F4BB}', 'tech engineer'],
      ['Scientist', '\u{1F9D1}\u200D\u{1F52C}', 'research lab'],
      ['Teacher', '\u{1F468}\u200D\u{1F3EB}', 'education school'],
      ['Graduate', '\u{1F9D1}\u200D\u{1F393}', 'student college'],
      ['Doctor', '\u{1F469}\u200D\u2695\uFE0F', 'medical health']
    ].map(([n, e, t]) => ({ id: 'ppl_' + n, name: n, tags: n.toLowerCase() + ' ' + t, html: `<div style="font-size:50px;line-height:1;">${e}</div>` })),
    Stickers: [
      ['Fire', '\u{1F525}', 'hot trend'], ['100%', '\u{1F4AF}', 'score perfect'],
      ['Sparkles', '\u2728', 'magic new'], ['Party', '\u{1F389}', 'celebrate'],
      ['Star', '\u2B50', 'favorite'], ['Crown', '\u{1F451}', 'king winner']
    ].map(([n, e, t]) => ({ id: 'stk_' + n, name: n, tags: n.toLowerCase() + ' ' + t, html: `<div style="font-size:48px;line-height:1;">${e}</div>` })),
    Videos: [
      { id: 'vid_fire', name: 'Roaring Fire Loop', tags: 'fire flame hot video', preset: 'fire', html: makeBannerSvg('#7f1d1d', '#f97316', '<text x="120" y="76" text-anchor="middle" fill="#fff" font-size="22" font-weight="900">\u{1F525} FIRE LOOP</text>', 'vfire') },
      { id: 'vid_ocean', name: 'Ocean Waves Loop', tags: 'ocean water blue video', preset: 'ocean', html: makeBannerSvg('#0c4a6e', '#06b6d4', '<text x="120" y="76" text-anchor="middle" fill="#fff" font-size="22" font-weight="900">\u{1F30A} OCEAN LOOP</text>', 'vocean') },
      { id: 'vid_aurora', name: 'Aurora Glow Loop', tags: 'aurora nebula video', preset: 'aurora', html: makeBannerSvg('#0f172a', '#7c3aed', '<text x="120" y="76" text-anchor="middle" fill="#fff" font-size="20" font-weight="900">\u{1F30C} AURORA LOOP</text>', 'vaurora') },
      { id: 'vid_gold', name: 'Gold Sparks Loop', tags: 'gold bokeh sparks video', preset: 'gold', html: makeBannerSvg('#451a03', '#f59e0b', '<text x="120" y="76" text-anchor="middle" fill="#fff" font-size="20" font-weight="900">\u2728 GOLD LOOP</text>', 'vgold') }
    ],
    Illustrations: [
      { id: 'ill_growth', name: 'Growth Bars', tags: 'chart growth illustration', html: '<svg viewBox="0 0 120 80" style="width:100%;height:100%;"><rect x="14" y="48" width="18" height="24" rx="3" fill="#94a3b8"/><rect x="42" y="34" width="18" height="38" rx="3" fill="#3b82f6"/><rect x="70" y="18" width="18" height="54" rx="3" fill="#ea580c"/><path d="M16 42 L50 26 L80 12" fill="none" stroke="#10b981" stroke-width="3"/></svg>' },
      { id: 'ill_pie', name: 'Donut Breakdown', tags: 'pie donut chart', html: '<svg viewBox="0 0 100 80" style="width:100%;height:100%;"><circle cx="50" cy="40" r="24" fill="none" stroke="#e2e8f0" stroke-width="12"/><circle cx="50" cy="40" r="24" fill="none" stroke="#ea580c" stroke-width="12" stroke-dasharray="95 60" transform="rotate(-90 50 40)"/></svg>' },
      { id: 'ill_team', name: 'Connected Nodes', tags: 'network team nodes', html: '<svg viewBox="0 0 120 80" style="width:100%;height:100%;"><line x1="60" y1="40" x2="24" y2="20" stroke="#94a3b8" stroke-width="2"/><line x1="60" y1="40" x2="96" y2="22" stroke="#94a3b8" stroke-width="2"/><line x1="60" y1="40" x2="32" y2="64" stroke="#94a3b8" stroke-width="2"/><circle cx="60" cy="40" r="12" fill="#2563eb"/><circle cx="24" cy="20" r="8" fill="#ea580c"/><circle cx="96" cy="22" r="8" fill="#10b981"/><circle cx="32" cy="64" r="8" fill="#7c3aed"/></svg>' }
    ],
    'Cartoon People': [
      ['Idea Character', '\u{1F60E}', 'cool character'],
      ['Thinking', '\u{1F914}', 'think question'],
      ['Celebrating', '\u{1F973}', 'party happy'],
      ['Robot Helper', '\u{1F916}', 'ai robot']
    ].map(([n, e, t]) => ({ id: 'crt_' + n, name: n, tags: n.toLowerCase() + ' ' + t, html: `<div style="font-size:48px;line-height:1;">${e}</div>` }))
  };

  // =========================================================================
  // 3. INTERACTIVE 360-DEGREE 3D MODELS ENGINE (100% OFFLINE CANVAS MESH)
  // =========================================================================
  const MODELS_3D = [
    { id: 'heart',   name: 'Beating Heart',   color: '#dc2626', accent: '#2563eb', desc: 'Animated pulsing 3D heart (drag to rotate 360°)' },
    { id: 'globe',   name: 'Earth Globe',     color: '#0284c7', accent: '#10b981', desc: '3D spinning planet with latitude/longitude wireframe' },
    { id: 'cube',    name: 'Crystal Cube',    color: '#6366f1', accent: '#38bdf8', desc: 'Shaded 3D isometric cube with specular faces' },
    { id: 'dna',     name: 'DNA Helix',       color: '#ec4899', accent: '#06b6d4', desc: 'Double-helix 3D molecular strand' },
    { id: 'pyramid', name: 'Golden Pyramid',  color: '#d97706', accent: '#fef08a', desc: '3D shaded geometric pyramid' },
    { id: 'torus',   name: 'Neon Torus',      color: '#7c3aed', accent: '#f472b6', desc: '3D glowing geometric ring' }
  ];

  function start3DRenderer(canvas, modelId, ctrl) {
    const ctx = canvas.getContext('2d');
    let running = true;
    let time = 0;

    function project(x, y, z, rx, ry, scale, cx, cy) {
      // Rotate Y then X
      const cosY = Math.cos(ry), sinY = Math.sin(ry);
      const x1 = x * cosY - z * sinY;
      const z1 = x * sinY + z * cosY;
      const cosX = Math.cos(rx), sinX = Math.sin(rx);
      const y2 = y * cosX - z1 * sinX;
      const z2 = y * sinX + z1 * cosX;
      const d = 4.2 / (4.2 - z2);
      return { x: cx + x1 * scale * d, y: cy + y2 * scale * d, z: z2, d };
    }

    function draw() {
      if (!running || !document.body.contains(canvas)) return;
      time += 0.035;
      if (ctrl.anim === 'turntable') ctrl.ry += 0.025;
      else if (ctrl.anim === 'swing') ctrl.ry = Math.sin(time * 0.9) * 0.85;

      const w = canvas.width, h = canvas.height;
      const cx = w / 2, cy = h / 2;
      const beat = (modelId === 'heart' && ctrl.anim !== 'pause') ? (1 + 0.07 * Math.pow(Math.max(0, Math.sin(time * 2.2)), 4)) : 1;
      const scale = Math.min(w, h) * 0.27 * beat;

      ctx.clearRect(0, 0, w, h);

      if (modelId === 'cube') {
        const v = [[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]];
        const faces = [
          { idx: [0,1,2,3], col: '#4f46e5' }, { idx: [4,5,6,7], col: '#6366f1' },
          { idx: [0,1,5,4], col: '#38bdf8' }, { idx: [2,3,7,6], col: '#818cf8' },
          { idx: [1,2,6,5], col: '#0ea5e9' }, { idx: [0,3,7,4], col: '#4338ca' }
        ];
        const pts = v.map(p => project(p[0], p[1], p[2], ctrl.rx, ctrl.ry, scale * 0.82, cx, cy));
        faces.map(f => ({ ...f, z: f.idx.reduce((s, i) => s + pts[i].z, 0) / 4 }))
          .sort((a, b) => a.z - b.z)
          .forEach(f => {
            ctx.beginPath();
            f.idx.forEach((i, k) => k ? ctx.lineTo(pts[i].x, pts[i].y) : ctx.moveTo(pts[i].x, pts[i].y));
            ctx.closePath();
            ctx.fillStyle = f.col; ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1.5; ctx.stroke();
          });
      } else if (modelId === 'pyramid') {
        const v = [[0,-1.25,0],[-1,1,-1],[1,1,-1],[1,1,1],[-1,1,1]];
        const faces = [
          { idx: [0,1,2], col: '#f59e0b' }, { idx: [0,2,3], col: '#d97706' },
          { idx: [0,3,4], col: '#b45309' }, { idx: [0,4,1], col: '#fbbf24' },
          { idx: [1,2,3,4], col: '#78350f' }
        ];
        const pts = v.map(p => project(p[0], p[1], p[2], ctrl.rx, ctrl.ry, scale * 0.92, cx, cy));
        faces.map(f => ({ ...f, z: f.idx.reduce((s, i) => s + pts[i].z, 0) / f.idx.length }))
          .sort((a, b) => a.z - b.z)
          .forEach(f => {
            ctx.beginPath();
            f.idx.forEach((i, k) => k ? ctx.lineTo(pts[i].x, pts[i].y) : ctx.moveTo(pts[i].x, pts[i].y));
            ctx.closePath();
            ctx.fillStyle = f.col; ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.4; ctx.stroke();
          });
      } else if (modelId === 'heart') {
        // Parametric 3D heart point cloud / shaded beads + blue/red vessels
        const dots = [];
        for (let u = 0; u < Math.PI * 2; u += 0.22) {
          const hx = 16 * Math.pow(Math.sin(u), 3) / 15;
          const hy = -(13 * Math.cos(u) - 5 * Math.cos(2 * u) - 2 * Math.cos(3 * u) - Math.cos(4 * u)) / 15;
          for (let layer = -3; layer <= 3; layer++) {
            const z = layer * 0.19;
            const shrink = Math.sqrt(Math.max(0.08, 1 - (z * z) / 0.65));
            const p = project(hx * shrink, hy * shrink, z, ctrl.rx, ctrl.ry, scale * 1.1, cx, cy);
            dots.push({ ...p, r: 7.5 * p.d * shrink, col: layer === 0 && u < 1.2 ? '#ef4444' : '#dc2626' });
          }
        }
        // Top aorta & vena cava vessels
        for (let k = 0; k < 10; k++) {
          const pA = project(-0.22 + k * 0.03, -0.85 - k * 0.06, 0.05, ctrl.rx, ctrl.ry, scale * 1.1, cx, cy);
          const pV = project(0.32, -0.78 - k * 0.06, -0.05, ctrl.rx, ctrl.ry, scale * 1.1, cx, cy);
          dots.push({ ...pA, r: 8 * pA.d, col: '#b91c1c' });
          dots.push({ ...pV, r: 7.5 * pV.d, col: '#2563eb' });
        }
        dots.sort((a, b) => a.z - b.z).forEach(d => {
          ctx.beginPath();
          ctx.arc(d.x, d.y, Math.max(2, d.r), 0, Math.PI * 2);
          ctx.fillStyle = d.col;
          ctx.fill();
        });
      } else if (modelId === 'dna') {
        const dots = [];
        for (let i = -10; i <= 10; i++) {
          const y = i * 0.13;
          const ang = i * 0.45 + time * 0.6;
          const p1 = project(Math.cos(ang) * 0.85, y, Math.sin(ang) * 0.85, ctrl.rx, ctrl.ry, scale, cx, cy);
          const p2 = project(Math.cos(ang + Math.PI) * 0.85, y, Math.sin(ang + Math.PI) * 0.85, ctrl.rx, ctrl.ry, scale, cx, cy);
          ctx.strokeStyle = 'rgba(148,163,184,0.65)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
          dots.push({ ...p1, r: 6.5 * p1.d, col: '#ec4899' }, { ...p2, r: 6.5 * p2.d, col: '#06b6d4' });
        }
        dots.sort((a, b) => a.z - b.z).forEach(d => {
          ctx.beginPath(); ctx.arc(d.x, d.y, Math.max(2, d.r), 0, Math.PI * 2);
          ctx.fillStyle = d.col; ctx.fill();
        });
      } else if (modelId === 'torus') {
        const dots = [];
        const R = 0.95, r = 0.36;
        for (let u = 0; u < Math.PI * 2; u += 0.25) {
          for (let v = 0; v < Math.PI * 2; v += 0.55) {
            const x = (R + r * Math.cos(v)) * Math.cos(u);
            const y = (R + r * Math.cos(v)) * Math.sin(u);
            const z = r * Math.sin(v);
            const p = project(x, y, z, ctrl.rx, ctrl.ry, scale, cx, cy);
            dots.push({ ...p, r: 4.5 * p.d, col: v < Math.PI ? '#7c3aed' : '#f472b6' });
          }
        }
        dots.sort((a, b) => a.z - b.z).forEach(d => {
          ctx.beginPath(); ctx.arc(d.x, d.y, Math.max(1.8, d.r), 0, Math.PI * 2);
          ctx.fillStyle = d.col; ctx.fill();
        });
      } else {
        // Globe
        const grad = ctx.createRadialGradient(cx - scale * 0.3, cy - scale * 0.3, scale * 0.1, cx, cy, scale * 1.15);
        grad.addColorStop(0, '#38bdf8'); grad.addColorStop(0.6, '#0284c7'); grad.addColorStop(1, '#0c4a6e');
        ctx.beginPath(); ctx.arc(cx, cy, scale * 1.08, 0, Math.PI * 2); ctx.fillStyle = grad; ctx.fill();
        for (let lat = -60; lat <= 60; lat += 30) {
          const phi = lat * Math.PI / 180;
          ctx.beginPath();
          for (let lon = 0; lon <= 360; lon += 15) {
            const th = lon * Math.PI / 180;
            const p = project(Math.cos(phi) * Math.cos(th), Math.sin(phi), Math.cos(phi) * Math.sin(th), ctrl.rx, ctrl.ry, scale * 1.08, cx, cy);
            if (p.z > -0.15) {
              if (lon === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
            }
          }
          ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
        }
        for (let lon = 0; lon < 360; lon += 45) {
          const th = lon * Math.PI / 180;
          for (let lat = -75; lat <= 75; lat += 15) {
            const phi = lat * Math.PI / 180;
            const p = project(Math.cos(phi) * Math.cos(th), Math.sin(phi), Math.cos(phi) * Math.sin(th), ctrl.rx, ctrl.ry, scale * 1.08, cx, cy);
            if (p.z > 0.1) {
              ctx.beginPath(); ctx.arc(p.x, p.y, 3.2 * p.d, 0, Math.PI * 2);
              ctx.fillStyle = (Math.sin(th * 2 + phi * 3) > 0.15) ? '#34d399' : 'rgba(255,255,255,0.35)';
              ctx.fill();
            }
          }
        }
      }

      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
    return () => { running = false; };
  }

  function insert3DModelOnSlide(modelId) {
    const slide = targetPlaceholder?.closest('.doc-page.ppt-slide') || getActiveSlide();
    if (!slide) return toast('Open a PPT slide first.');
    if (getComputedStyle(slide).position === 'static') slide.style.position = 'relative';

    const wrap = document.createElement('div');
    wrap.className = 'kk-3d-widget selected' + (targetPlaceholder ? ' in-slot' : '');

    const cv = document.createElement('canvas');
    cv.className = 'kk-3d-canvas';
    cv.width = 320; cv.height = 320;
    wrap.appendChild(cv);

    const ctrl = { rx: 0.25, ry: 0.4, anim: modelId === 'heart' ? 'pulse' : 'turntable' };
    const stop = start3DRenderer(cv, modelId, ctrl);

    // Center 3D Orbit Drag Handle
    const orbit = document.createElement('div');
    orbit.className = 'kk-3d-orbit';
    orbit.textContent = '\u27F3';
    orbit.title = 'Drag to rotate 3D model 360°';
    orbit.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      const prevAnim = ctrl.anim;
      ctrl.anim = 'pause';
      const sx = e.clientX, sy = e.clientY, srx = ctrl.rx, sry = ctrl.ry;
      orbit.setPointerCapture(e.pointerId);
      const mv = (ev) => {
        ctrl.ry = sry + (ev.clientX - sx) * 0.015;
        ctrl.rx = Math.max(-1.4, Math.min(1.4, srx + (ev.clientY - sy) * 0.015));
      };
      const up = () => {
        if (prevAnim === 'pulse') ctrl.anim = 'pulse';
        orbit.removeEventListener('pointermove', mv);
        orbit.removeEventListener('pointerup', up);
      };
      orbit.addEventListener('pointermove', mv);
      orbit.addEventListener('pointerup', up);
    });
    wrap.appendChild(orbit);

    // 3D Model Views & Animation Bar
    const bar = document.createElement('div');
    bar.className = 'kk-3d-bar';
    const views = [
      ['Front', 0, 0], ['Back', 0, Math.PI], ['Left', 0, -Math.PI / 2],
      ['Top', 1.2, 0], ['Iso', 0.4, 0.7]
    ];
    views.forEach(([lbl, rx, ry]) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = lbl;
      b.addEventListener('click', (e) => { e.stopPropagation(); ctrl.anim = 'pause'; ctrl.rx = rx; ctrl.ry = ry; });
      bar.appendChild(b);
    });
    const btnSpin = document.createElement('button'); btnSpin.type = 'button'; btnSpin.textContent = '\u21BB Spin';
    btnSpin.addEventListener('click', (e) => { e.stopPropagation(); ctrl.anim = ctrl.anim === 'turntable' ? 'pause' : 'turntable'; });
    const btnDel = document.createElement('button'); btnDel.type = 'button'; btnDel.className = 'del'; btnDel.textContent = '\u2715';
    btnDel.addEventListener('click', (e) => { e.stopPropagation(); stop(); wrap.remove(); });
    bar.append(btnSpin, btnDel);
    wrap.appendChild(bar);

    if (!targetPlaceholder) {
      const res = document.createElement('div'); res.className = 'kk-3d-resize'; wrap.appendChild(res);
      wrap.addEventListener('pointerdown', (e) => {
        if (e.target === orbit || e.target === res || e.target.closest('.kk-3d-bar')) return;
        e.preventDefault(); e.stopPropagation();
        const sx = e.clientX, sy = e.clientY, sl = wrap.offsetLeft, st = wrap.offsetTop;
        wrap.setPointerCapture(e.pointerId);
        const mv = (ev) => { wrap.style.left = (sl + ev.clientX - sx) + 'px'; wrap.style.top = (st + ev.clientY - sy) + 'px'; };
        const up = () => { wrap.removeEventListener('pointermove', mv); wrap.removeEventListener('pointerup', up); };
        wrap.addEventListener('pointermove', mv); wrap.addEventListener('pointerup', up);
      });
      res.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation();
        const sx = e.clientX, sy = e.clientY, sw = wrap.offsetWidth, sh = wrap.offsetHeight;
        res.setPointerCapture(e.pointerId);
        const mv = (ev) => {
          const sz = Math.max(120, Math.max(sw + ev.clientX - sx, sh + ev.clientY - sy));
          wrap.style.width = sz + 'px'; wrap.style.height = sz + 'px';
        };
        const up = () => { res.removeEventListener('pointermove', mv); res.removeEventListener('pointerup', up); };
        res.addEventListener('pointermove', mv); res.addEventListener('pointerup', up);
      });
      slide.appendChild(wrap);
    } else {
      targetPlaceholder.classList.add('has-content');
      const ed = targetPlaceholder.querySelector('.kk-ph-edit');
      if (ed) ed.style.display = 'none';
      let slot = targetPlaceholder.querySelector('.kk-ph-media-slot');
      if (!slot) { slot = document.createElement('div'); slot.className = 'kk-ph-media-slot'; targetPlaceholder.appendChild(slot); }
      slot.innerHTML = '';
      slot.appendChild(wrap);
    }
    toast(`Inserted 3D Model! Drag the center \u27F3 handle to rotate 360\u00B0.`);
  }

  // =========================================================================
  // 4. STOCK IMAGES MODAL & 3D MODELS MODAL UI
  // =========================================================================
  function renderStockModal() {
    if (!stockModalEl) return;
    const tabs = Object.keys(STOCK_CATALOG);
    stockModalEl.querySelector('.kk-m3-tabs').innerHTML = tabs.map(t =>
      `<button type="button" class="kk-m3-tab ${t === activeStockTab ? 'active' : ''}" data-t="${t}">${t}</button>`
    ).join('');

    const q = searchQuery.trim().toLowerCase();
    const list = (STOCK_CATALOG[activeStockTab] || []).filter(item =>
      !q || item.name.toLowerCase().includes(q) || (item.tags || '').includes(q)
    );
    if (!selectedStockItem || !list.some(x => x.id === selectedStockItem.id)) {
      selectedStockItem = list[0] || null;
    }

    stockModalEl.querySelector('.kk-m3-grid').innerHTML = list.length
      ? list.map(it => `
          <button type="button" class="kk-m3-card ${selectedStockItem?.id === it.id ? 'active' : ''}" data-id="${it.id}">
            <div class="kk-m3-thumb">${it.html}</div>
            <div class="kk-m3-lbl">${it.name}</div>
          </button>
        `).join('')
      : '<div style="grid-column:1/-1;text-align:center;color:#64748b;padding:30px;">No items matched your search.</div>';

    stockModalEl.querySelectorAll('.kk-m3-tab').forEach(b => b.addEventListener('click', () => { activeStockTab = b.dataset.t; renderStockModal(); }));
    stockModalEl.querySelectorAll('.kk-m3-card').forEach(b => {
      b.addEventListener('click', () => {
        selectedStockItem = list.find(x => x.id === b.dataset.id) || null;
        renderStockModal();
      });
      b.addEventListener('dblclick', commitStockItem);
    });
  }

  function commitStockItem() {
    if (!selectedStockItem) return;
    stockModalEl.classList.remove('open');
    if (selectedStockItem.preset && global.KaakithamPptMaskStudio?.open) {
      global.KaakithamPptMaskStudio.open('videotext');
      toast(`Selected "${selectedStockItem.name}" — click Apply in the sidebar!`);
      return;
    }
    const slide = targetPlaceholder?.closest('.doc-page.ppt-slide') || getActiveSlide();
    if (!slide) return toast('Open a PPT slide first.');
    if (targetPlaceholder) {
      targetPlaceholder.classList.add('has-content');
      const ed = targetPlaceholder.querySelector('.kk-ph-edit');
      if (ed) ed.style.display = 'none';
      let slot = targetPlaceholder.querySelector('.kk-ph-media-slot');
      if (!slot) { slot = document.createElement('div'); slot.className = 'kk-ph-media-slot'; targetPlaceholder.appendChild(slot); }
      slot.innerHTML = selectedStockItem.html;
    } else {
      const box = document.createElement('div');
      box.className = 'floating-shape';
      box.style.cssText = 'position:absolute;left:28%;top:24%;width:240px;height:140px;z-index:32;display:flex;align-items:center;justify-content:center;cursor:move;border-radius:8px;overflow:hidden;';
      box.innerHTML = selectedStockItem.html;
      slide.appendChild(box);
    }
    toast(`Inserted "${selectedStockItem.name}" onto slide.`);
  }

  function openStockModal(tab, placeholderBox) {
    targetPlaceholder = placeholderBox || null;
    if (tab && STOCK_CATALOG[tab]) activeStockTab = tab;
    if (!stockModalEl) {
      stockModalEl = document.createElement('div');
      stockModalEl.id = 'kk-stock-overlay';
      stockModalEl.innerHTML = `
        <div class="kk-m3-dialog">
          <div class="kk-m3-head">
            <span class="kk-m3-title">Stock Images</span>
            <button type="button" class="kk-m3-close" id="kk-stk-x">&times;</button>
          </div>
          <div class="kk-m3-tabs"></div>
          <div class="kk-m3-searchbar">
            <input type="text" class="kk-m3-search" id="kk-stk-q" placeholder="Search images, icons, people, stickers, videos..." />
            <button type="button" class="kk-m3-btn" id="kk-stk-local">\u{1F4C1} From Device...</button>
          </div>
          <div class="kk-m3-gridwrap"><div class="kk-m3-grid"></div></div>
          <div class="kk-m3-foot">
            <span style="font-size:11.5px;color:#64748b;">100% Offline Built-in Stock Library + Local Import</span>
            <div style="display:flex;gap:8px;">
              <button type="button" class="kk-m3-btn primary" id="kk-stk-ins">Insert</button>
              <button type="button" class="kk-m3-btn" id="kk-stk-can">Cancel</button>
            </div>
          </div>
        </div>
      `;
      stockModalEl.querySelector('#kk-stk-x').addEventListener('click', () => stockModalEl.classList.remove('open'));
      stockModalEl.querySelector('#kk-stk-can').addEventListener('click', () => stockModalEl.classList.remove('open'));
      stockModalEl.querySelector('#kk-stk-ins').addEventListener('click', commitStockItem);
      stockModalEl.querySelector('#kk-stk-q').addEventListener('input', (e) => { searchQuery = e.target.value; renderStockModal(); });
      stockModalEl.querySelector('#kk-stk-local').addEventListener('click', () => {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*,video/*';
        inp.onchange = () => {
          const f = inp.files?.[0]; if (!f) return;
          stockModalEl.classList.remove('open');
          const url = URL.createObjectURL(f);
          selectedStockItem = {
            id: 'local_' + Date.now(), name: f.name,
            html: f.type.startsWith('video/')
              ? `<video src="${url}" autoplay loop muted playsinline style="width:100%;height:100%;object-fit:cover;"></video>`
              : `<img src="${url}" style="width:100%;height:100%;object-fit:cover;" />`
          };
          commitStockItem();
        };
        inp.click();
      });
      stockModalEl.addEventListener('click', (e) => { if (e.target === stockModalEl) stockModalEl.classList.remove('open'); });
      document.body.appendChild(stockModalEl);
    }
    renderStockModal();
    stockModalEl.classList.add('open');
  }

  function open3DModal(placeholderBox) {
    targetPlaceholder = placeholderBox || null;
    if (!modal3DEl) {
      modal3DEl = document.createElement('div');
      modal3DEl.id = 'kk-3d-overlay';
      modal3DEl.innerHTML = `
        <div class="kk-m3-dialog">
          <div class="kk-m3-head">
            <span class="kk-m3-title">Online & Offline 3D Models</span>
            <button type="button" class="kk-m3-close" id="kk-3d-x">&times;</button>
          </div>
          <div class="kk-m3-gridwrap"><div class="kk-m3-grid" id="kk-3d-grid"></div></div>
          <div class="kk-m3-foot">
            <span style="font-size:11.5px;color:#64748b;">Interactive 360\u00B0 rotatable 3D meshes with Views & Turntable animation</span>
            <div style="display:flex;gap:8px;">
              <button type="button" class="kk-m3-btn primary" id="kk-3d-ins">Insert (1)</button>
              <button type="button" class="kk-m3-btn" id="kk-3d-can">Cancel</button>
            </div>
          </div>
        </div>
      `;
      modal3DEl.querySelector('#kk-3d-x').addEventListener('click', () => modal3DEl.classList.remove('open'));
      modal3DEl.querySelector('#kk-3d-can').addEventListener('click', () => modal3DEl.classList.remove('open'));
      modal3DEl.querySelector('#kk-3d-ins').addEventListener('click', () => {
        modal3DEl.classList.remove('open');
        insert3DModelOnSlide(selected3DId);
      });
      modal3DEl.addEventListener('click', (e) => { if (e.target === modal3DEl) modal3DEl.classList.remove('open'); });
      document.body.appendChild(modal3DEl);
    }

    const grid = modal3DEl.querySelector('#kk-3d-grid');
    grid.innerHTML = MODELS_3D.map(m => `
      <button type="button" class="kk-m3-card ${m.id === selected3DId ? 'active' : ''}" data-3d="${m.id}">
        <div class="kk-m3-thumb" style="background:radial-gradient(circle at 35% 30%, ${m.accent}, ${m.color});color:#fff;font-weight:900;font-size:13px;padding:8px;">
          \u{1F9CA} ${m.name}
        </div>
        <div class="kk-m3-lbl">${m.name}</div>
        <div style="font-size:10px;color:#64748b;line-height:1.25;">${m.desc}</div>
      </button>
    `).join('');

    grid.querySelectorAll('.kk-m3-card').forEach(c => {
      c.addEventListener('click', () => {
        selected3DId = c.dataset['3d'];
        grid.querySelectorAll('.kk-m3-card').forEach(x => x.classList.toggle('active', x === c));
      });
      c.addEventListener('dblclick', () => {
        modal3DEl.classList.remove('open');
        insert3DModelOnSlide(selected3DId);
      });
    });

    modal3DEl.classList.add('open');
  }

  // =========================================================================
  // 5. HOOK EXISTING RIBBON "Icons" & "3D Models" BUTTONS
  // =========================================================================
  function hookRibbonButtons() {
    document.querySelectorAll('button').forEach(b => {
      if (b.dataset.kkM3Bound) return;
      const t = (b.textContent || '').trim();
      if (/^Icons$/i.test(t) || /^Stock Images$/i.test(t)) {
        b.dataset.kkM3Bound = '1';
        b.addEventListener('click', (e) => {
          if (!document.querySelector('#pagesWrapper .doc-page.ppt-slide')) return;
          e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
          openStockModal(/^Icons$/i.test(t) ? 'Icons' : 'Images', null);
        }, true);
      } else if (/^3D Models$/i.test(t)) {
        b.dataset.kkM3Bound = '1';
        b.addEventListener('click', (e) => {
          if (!document.querySelector('#pagesWrapper .doc-page.ppt-slide')) return;
          e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
          open3DModal(null);
        }, true);
      }
    });
  }

  function init() {
    injectStyles();
    hookRibbonButtons();
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        stockModalEl?.classList.remove('open');
        modal3DEl?.classList.remove('open');
      }
    });
    const obs = new MutationObserver(() => {
      clearTimeout(dockTimer);
      dockTimer = setTimeout(hookRibbonButtons, 300);
    });
    obs.observe(document.body, { childList: true, subtree: true });
    console.info('[KaakithamPptMedia3D] Loaded Stock Images (7 tabs) & Interactive 360° 3D Models Studio.');
  }

  global.KaakithamPptMedia3D = {
    openStock: openStockModal,
    open3D: open3DModal
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);