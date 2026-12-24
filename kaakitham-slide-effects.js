/**
 * ============================================================================
 * Kaakitham Cinematic Slide Effects & Animated Templates Studio
 * (kaakitham-slide-effects.js)
 *
 * Self-contained, zero-dependency plugin for Kaakitham PPT (works in BOTH
 * native Kaakitham PPT editor `.doc-page.ppt-slide` AND uploaded PPTX
 * Workspace `#kkt-ppt-root`):
 *   1. Honeycomb Mosaic Cutout + 5s Motion Pan
 *   2. Flashlight Spotlight Sweep (3-Slide Morph Sequence)
 *   3. Spiral Notebook / Open Binder Spread (3-Slide Page Curl Sequence)
 *   4. Airplane Twin-Bar Curtain Reveal (2-Slide Morph Sequence)
 *   5. Animated Templates Browser (8 Built-in Animated Decks + Slidesgo
 *      Animated Web Launcher & 1-Click .pptx Importer)
 *
 * Setup: Add one line before </body> in index.html:
 *   <script defer src="./kaakitham-slide-effects.js"></script>
 * ============================================================================
 */
(function (global) {
  'use strict';

  if (global.KaakithamSlideEffects) return;

  // =========================================================================
  // 1. OFFLINE SCENIC PRESET PHOTOS (ZERO CORS / ALWAYS WORKS)
  // =========================================================================
  function createPresetPhotos() {
    const defs = [
      { id: 'skyline', name: 'City Skyline', stops: ['#0f172a', '#1e3a8a', '#38bdf8', '#f8fafc'], type: 'city' },
      { id: 'sunset', name: 'Sunset Clouds', stops: ['#1e1b4b', '#be185d', '#f97316', '#fde68a'], type: 'hills' },
      { id: 'alpine', name: 'Alpine Peaks', stops: ['#0c4a6e', '#0284c7', '#7dd3fc', '#f0f9ff'], type: 'peaks' },
      { id: 'aurora', name: 'Aurora Night', stops: ['#020617', '#0f172a', '#0d9488', '#34d399'], type: 'peaks' },
      { id: 'dunes', name: 'Golden Dunes', stops: ['#451a03', '#b45309', '#f59e0b', '#fef3c7'], type: 'hills' }
    ];
    const c = document.createElement('canvas');
    c.width = 1280;
    c.height = 720;
    const ctx = c.getContext('2d');
    return defs.map((d, idx) => {
      const g = ctx.createLinearGradient(0, 0, idx % 2 ? 1280 : 0, 720);
      d.stops.forEach((col, i) => g.addColorStop(i / (d.stops.length - 1), col));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 1280, 720);

      if (d.type === 'city') {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        const heights = [260, 390, 310, 520, 440, 290, 480, 360, 540, 320, 410, 270, 350];
        heights.forEach((h, i) => {
          const x = 60 + i * 92;
          ctx.fillRect(x, 720 - h, 72, h);
          ctx.fillStyle = 'rgba(254, 240, 138, 0.45)';
          for (let wy = 720 - h + 20; wy < 700; wy += 28) {
            for (let wx = x + 12; wx < x + 58; wx += 18) {
              if ((wx + wy) % 3 !== 0) ctx.fillRect(wx, wy, 9, 14);
            }
          }
          ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        });
      } else if (d.type === 'peaks') {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.48)';
        ctx.beginPath();
        ctx.moveTo(0, 720);
        ctx.lineTo(0, 460);
        ctx.lineTo(260, 220);
        ctx.lineTo(520, 410);
        ctx.lineTo(820, 180);
        ctx.lineTo(1080, 360);
        ctx.lineTo(1280, 260);
        ctx.lineTo(1280, 720);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
        ctx.beginPath();
        ctx.moveTo(0, 720);
        ctx.quadraticCurveTo(320, 340, 660, 480);
        ctx.quadraticCurveTo(980, 610, 1280, 360);
        ctx.lineTo(1280, 720);
        ctx.closePath();
        ctx.fill();
      }
      return { id: d.id, name: d.name, url: c.toDataURL('image/jpeg', 0.88) };
    });
  }

  const PRESET_PHOTOS = createPresetPhotos();

  // =========================================================================
  // 2. BUILT-IN ANIMATED TEMPLATES CATALOG (INSPIRED BY SLIDESGO ANIMATED)
  // =========================================================================
  const ANIMATED_TEMPLATES = [
    {
      id: 'motion-pitch',
      name: 'Motion Graphics App Pitch',
      category: 'Technology',
      anim: 'Float 3D',
      bg: '#0f172a',
      accent: '#38bdf8',
      accent2: '#818cf8',
      text: '#f8fafc',
      sub: '#94a3b8',
      style: 'floating3d',
      slides: [
        { kicker: 'SERIES A PITCH DECK', title: 'Next-Gen Motion App', body: 'Smooth animated floating geometry for modern product launches and investor demos.' },
        { kicker: 'CORE METRICS', title: '3.4× Faster Workflow', body: 'Real-time collaboration, automated smart layouts, and instant cloud export.' },
        { kicker: 'ROADMAP 2026', title: 'Scale Globally', body: 'Q1 Mobile Launch · Q2 AI Templates · Q3 Enterprise API · Q4 Global Rollout.' }
      ]
    },
    {
      id: 'consulting-morph',
      name: 'Consulting Morph Strategy',
      category: 'Business',
      anim: 'Morph',
      bg: '#f8fafc',
      accent: '#0f766e',
      accent2: '#14b8a6',
      text: '#0f172a',
      sub: '#475569',
      style: 'morphbars',
      slides: [
        { kicker: 'EXECUTIVE STRATEGY', title: 'Performance Optimization', body: 'Identify bottlenecks, streamline operations, and unlock sustainable margin growth.' },
        { kicker: 'DIAGNOSTIC FINDINGS', title: '28% Cost Efficiency', body: 'Consolidating legacy tools reduces overhead while doubling team delivery speed.' },
        { kicker: 'ACTION PLAN', title: '90-Day Transformation', body: 'Phase 1 Audit · Phase 2 Pilot Rollout · Phase 3 Full Operational Scale.' }
      ]
    },
    {
      id: 'timeline-infographic',
      name: 'Animated Timeline Roadmap',
      category: 'Infographics',
      anim: 'Pulse Flow',
      bg: '#1e1b4b',
      accent: '#f59e0b',
      accent2: '#ec4899',
      text: '#ffffff',
      sub: '#cbd5e1',
      style: 'timeline',
      slides: [
        { kicker: 'PROJECT TIMELINE', title: 'Milestone 01: Discovery', body: 'Research user pain points, benchmark competitors, and lock core specifications.' },
        { kicker: 'PROJECT TIMELINE', title: 'Milestone 02: Prototype', body: 'Build interactive proof-of-concept and validate with early design partners.' },
        { kicker: 'PROJECT TIMELINE', title: 'Milestone 03: Launch', body: 'Ship production release, monitor telemetry, and iterate on customer feedback.' }
      ]
    },
    {
      id: 'mindmap-edu',
      name: 'Animated Mind Map Lesson',
      category: 'Education',
      anim: 'Orbit Nodes',
      bg: '#fefce8',
      accent: '#ea580c',
      accent2: '#4f46e5',
      text: '#1e293b',
      sub: '#475569',
      style: 'mindmap',
      slides: [
        { kicker: 'INTERACTIVE LESSON', title: 'Visual Mind Mapping', body: 'Connect big ideas into memorable visual branches for faster classroom learning.' },
        { kicker: 'BRANCH 01 & 02', title: 'Core Concepts', body: 'Break complex topics into bite-sized definitions, examples, and quick checks.' },
        { kicker: 'CLASS RECAP', title: 'Key Takeaways', body: 'Review the full concept network and assign the interactive group challenge.' }
      ]
    },
    {
      id: 'marketing-canvas',
      name: 'Digital Marketing Canvas',
      category: 'Marketing',
      anim: 'Neon Wave',
      bg: '#18181b',
      accent: '#f43f5e',
      accent2: '#a855f7',
      text: '#fafafa',
      sub: '#a1a1aa',
      style: 'neonwave',
      slides: [
        { kicker: 'CAMPAIGN BRIEF', title: 'Social Growth Engine', body: 'High-energy animated campaign slides built for launches, reels, and brand storytelling.' },
        { kicker: 'AUDIENCE REACH', title: '2.8M Impressions', body: 'Short-form video hooks paired with creator partnerships drove record engagement.' },
        { kicker: 'CONVERSION FUNNEL', title: 'Q4 Channel Mix', body: 'Instagram Reels 45% · YouTube Shorts 35% · Newsletter & Retargeting 20%.' }
      ]
    },
    {
      id: 'it-proposal',
      name: 'Animated IT Tech Proposal',
      category: 'Technology',
      anim: 'Cyber Grid',
      bg: '#020617',
      accent: '#10b981',
      accent2: '#06b6d4',
      text: '#ecfdf5',
      sub: '#94a3b8',
      style: 'cybergrid',
      slides: [
        { kicker: 'SYSTEM ARCHITECTURE', title: 'Cloud Modernization', body: 'Zero-downtime migration blueprint with automated CI/CD and observability.' },
        { kicker: 'SECURITY & SLA', title: '99.99% Uptime Target', body: 'End-to-end encryption, role-based access control, and multi-region failover.' },
        { kicker: 'DELIVERY SCHEDULE', title: '12-Week Implementation', body: 'Weeks 1–3 Design · Weeks 4–9 Build & Test · Weeks 10–12 Cutover & Handover.' }
      ]
    },
    {
      id: 'organic-business',
      name: 'Organic Shapes Business',
      category: 'Business',
      anim: 'Soft Drift',
      bg: '#fff7ed',
      accent: '#f97316',
      accent2: '#0d9488',
      text: '#1c1917',
      sub: '#57534e',
      style: 'organic',
      slides: [
        { kicker: 'COMPANY OVERVIEW', title: 'Human-Centered Growth', body: 'Warm organic motion blobs create an approachable, modern tone for team and client decks.' },
        { kicker: 'OUR SERVICES', title: 'Design · Build · Scale', body: 'End-to-end partnership from brand identity through product engineering.' },
        { kicker: 'CLIENT IMPACT', title: '96% Retention Rate', body: 'Trusted by 120+ growing teams across product, healthcare, and education.' }
      ]
    },
    {
      id: 'sparkle-showcase',
      name: 'Sparkle Effect Showcase',
      category: 'Marketing',
      anim: 'Twinkle',
      bg: '#1e1b4b',
      accent: '#facc15',
      accent2: '#38bdf8',
      text: '#ffffff',
      sub: '#c7d2fe',
      style: 'sparkle',
      slides: [
        { kicker: 'SPECIAL EDITION', title: 'Make Ideas Shine', body: 'Twinkling animated starlight accents bring celebrations, awards, and keynotes to life.' },
        { kicker: 'HIGHLIGHT REEL', title: 'Top Moments of the Year', body: 'Celebrate milestones, standout contributors, and breakthrough product launches.' },
        { kicker: 'THANK YOU', title: 'Looking Ahead Together', body: 'Ready for an even brighter next chapter — questions and live Q&A.' }
      ]
    }
  ];

  // =========================================================================
  // 3. STYLES
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('kk-fx-studio-css')) return;
    const style = document.createElement('style');
    style.id = 'kk-fx-studio-css';
    style.textContent = `
      .kk-fx-ribbon-btn {
        display: inline-flex; align-items: center; gap: 6px;
        padding: 4px 10px; margin: 0 4px; border-radius: 7px;
        border: 1px solid #c7d2fe; background: linear-gradient(135deg, #eef2ff 0%, #f5f3ff 100%);
        color: #4338ca; font: 700 12px/1.2 system-ui, -apple-system, sans-serif;
        cursor: pointer; transition: all .15s ease; vertical-align: middle; white-space: nowrap;
      }
      .kk-fx-ribbon-btn:hover { background: #e0e7ff; border-color: #818cf8; }

      .kk-fx-side-card {
        margin: 8px 0; padding: 10px; border-radius: 10px;
        background: linear-gradient(135deg, #f5f3ff 0%, #ecfeff 100%);
        border: 1px solid #a5b4fc; display: flex; flex-direction: column; gap: 6px;
        font-family: system-ui, -apple-system, sans-serif;
      }
      .kk-fx-side-card button {
        width: 100%; padding: 7px 10px; border: none; border-radius: 7px;
        background: linear-gradient(135deg, #6366f1 0%, #0ea5e9 100%);
        color: #fff; font: 700 12px/1 system-ui, sans-serif; cursor: pointer;
      }
      .kk-fx-side-card button:hover { filter: brightness(1.06); }

      .kk-fx-toast {
        position: fixed; bottom: 22px; left: 50%; transform: translateX(-50%);
        z-index: 100025; background: #0f172a; color: #f8fafc;
        padding: 9px 16px; border-radius: 999px; font: 600 12px/1 system-ui, sans-serif;
        box-shadow: 0 10px 25px rgba(0,0,0,0.32); pointer-events: none;
      }

      .kk-fx-overlay {
        position: fixed; inset: 0; z-index: 100020;
        background: rgba(15, 23, 42, 0.68); backdrop-filter: blur(4px);
        display: none; align-items: center; justify-content: center; padding: 14px;
        font-family: system-ui, -apple-system, sans-serif;
      }
      .kk-fx-overlay.open { display: flex; }
      .kk-fx-dialog {
        width: 100%; max-width: 1180px; height: min(92vh, 760px);
        background: #ffffff; color: #0f172a; border-radius: 16px;
        border: 1px solid #e2e8f0; box-shadow: 0 24px 60px rgba(15,23,42,0.38);
        display: flex; flex-direction: column; overflow: hidden;
      }
      .kk-fx-head {
        display: flex; align-items: center; justify-content: space-between; gap: 10px;
        padding: 11px 16px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; flex-wrap: wrap;
      }
      .kk-fx-brand { display: flex; align-items: center; gap: 8px; font-weight: 800; font-size: 14px; }
      .kk-fx-tabs { display: flex; gap: 4px; background: #e2e8f0; padding: 3px; border-radius: 10px; flex-wrap: wrap; }
      .kk-fx-tab {
        border: none; background: transparent; color: #475569; padding: 6px 10px;
        border-radius: 8px; font-size: 11.5px; font-weight: 700; cursor: pointer;
      }
      .kk-fx-tab.active { background: #ffffff; color: #4f46e5; box-shadow: 0 1px 4px rgba(0,0,0,0.08); }
      .kk-fx-close {
        border: 1px solid #e2e8f0; background: #fff; color: #64748b;
        width: 30px; height: 30px; border-radius: 8px; font-size: 18px; cursor: pointer;
      }
      .kk-fx-close:hover { background: #fee2e2; color: #dc2626; border-color: #fecaca; }

      .kk-fx-body {
        flex: 1; min-height: 0; display: grid;
        grid-template-columns: 1fr 310px;
      }
      @media (max-width: 920px) {
        .kk-fx-body { grid-template-columns: 1fr; overflow-y: auto; }
      }
      .kk-fx-stage-col {
        background: #0f172a; padding: 16px; display: flex; flex-direction: column;
        align-items: center; justify-content: center; gap: 11px; position: relative; min-width: 0;
      }
      .kk-fx-frame {
        width: 100%; max-width: 720px; aspect-ratio: 16 / 9;
        background: #1e293b; border-radius: 10px; overflow: hidden;
        box-shadow: 0 18px 42px rgba(0,0,0,0.48); position: relative;
        perspective: 1400px;
      }
      .kk-fx-frame svg { width: 100%; height: 100%; display: block; }
      .kk-fx-stage-bar {
        display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: center;
      }
      .kk-fx-step-pill {
        border: 1px solid #334155; background: #1e293b; color: #cbd5e1;
        padding: 5px 10px; border-radius: 999px; font-size: 11px; font-weight: 700; cursor: pointer;
      }
      .kk-fx-step-pill.active { background: #4f46e5; border-color: #818cf8; color: #fff; }

      .kk-fx-ctrl-col {
        border-left: 1px solid #e2e8f0; padding: 12px; overflow-y: auto;
        display: flex; flex-direction: column; gap: 9px; background: #ffffff; font-size: 12px;
      }
      .kk-fx-group { display: flex; flex-direction: column; gap: 4px; }
      .kk-fx-group label { font-weight: 700; color: #334155; font-size: 11px; }
      .kk-fx-group input[type="text"],
      .kk-fx-group textarea,
      .kk-fx-group select {
        width: 100%; padding: 6px 8px; border: 1px solid #cbd5e1; border-radius: 7px;
        font-size: 12px; box-sizing: border-box; font-family: inherit;
      }
      .kk-fx-group textarea { resize: vertical; min-height: 50px; }
      .kk-fx-row { display: flex; gap: 8px; align-items: center; }
      .kk-fx-photo-row { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px; }
      .kk-fx-photo-thumb {
        aspect-ratio: 16/10; border-radius: 5px; overflow: hidden; padding: 0;
        border: 2px solid transparent; cursor: pointer;
      }
      .kk-fx-photo-thumb.active { border-color: #4f46e5; }
      .kk-fx-photo-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }

      /* Tab 5: Animated Templates Browser + Slidesgo Hub */
      .kk-fx-cat-row { display: flex; flex-wrap: wrap; gap: 4px; }
      .kk-fx-cat-pill {
        border: 1px solid #cbd5e1; background: #f8fafc; color: #475569;
        padding: 3px 8px; border-radius: 999px; font-size: 10.5px; font-weight: 700; cursor: pointer;
      }
      .kk-fx-cat-pill.active { background: #4f46e5; border-color: #4f46e5; color: #fff; }
      .kk-fx-tpl-list { display: flex; flex-direction: column; gap: 6px; max-height: 280px; overflow-y: auto; padding-right: 2px; }
      .kk-fx-tpl-card {
        display: flex; align-items: center; gap: 8px; padding: 7px 8px; border-radius: 9px;
        border: 1.5px solid #e2e8f0; background: #ffffff; cursor: pointer; text-align: left;
        transition: all .12s ease;
      }
      .kk-fx-tpl-card:hover { border-color: #818cf8; background: #f5f3ff; }
      .kk-fx-tpl-card.active { border-color: #4f46e5; background: #eef2ff; }
      .kk-fx-tpl-swatch {
        width: 36px; height: 26px; border-radius: 5px; flex-shrink: 0;
        border: 1px solid rgba(15,23,42,0.12);
      }
      .kk-fx-slidesgo-box {
        padding: 9px; border-radius: 10px; background: #f0f9ff; border: 1px solid #bae6fd;
        display: flex; flex-direction: column; gap: 6px;
      }
      .kk-fx-slidesgo-links { display: flex; flex-wrap: wrap; gap: 4px; }
      .kk-fx-slidesgo-links a {
        text-decoration: none; font-size: 10.5px; font-weight: 700;
        padding: 3px 7px; border-radius: 6px; background: #ffffff; color: #0369a1;
        border: 1px solid #7dd3fc;
      }
      .kk-fx-slidesgo-links a:hover { background: #0284c7; color: #fff; border-color: #0284c7; }

      .kk-fx-foot {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        padding: 10px 16px; background: #f8fafc; border-top: 1px solid #e2e8f0; flex-wrap: wrap;
      }
      .kk-fx-btn {
        padding: 7px 12px; border-radius: 8px; font-size: 12px; font-weight: 700;
        cursor: pointer; border: 1px solid #cbd5e1; background: #fff; color: #1e293b;
      }
      .kk-fx-btn:hover { background: #f1f5f9; }
      .kk-fx-btn-primary { background: #4f46e5; border-color: #4f46e5; color: #fff; }
      .kk-fx-btn-primary:hover { background: #4338ca; }
      .kk-fx-btn-accent { background: #0284c7; border-color: #0284c7; color: #fff; }
      .kk-fx-btn-accent:hover { background: #0369a1; }

      /* Live Animations (preview + mounted slides) */
      @keyframes kkFxHoneycombPan {
        0%   { transform: translate3d(0px, 0px, 0) scale(1.08); }
        50%  { transform: translate3d(-44px, -14px, 0) scale(1.12); }
        100% { transform: translate3d(0px, 0px, 0) scale(1.08); }
      }
      .kk-fx-pan-active {
        transform-box: fill-box;
        transform-origin: center center;
        animation: kkFxHoneycombPan var(--kk-pan-dur, 5s) ease-in-out infinite;
      }
      @keyframes kkFxFloatSlow {
        0%, 100% { transform: translateY(0px); }
        50% { transform: translateY(-16px); }
      }
      .kk-fx-float { animation: kkFxFloatSlow 4.2s ease-in-out infinite; }
      @keyframes kkFxPulseGlow {
        0%, 100% { opacity: 0.45; transform: scale(1); }
        50% { opacity: 1; transform: scale(1.12); }
      }
      .kk-fx-pulse { transform-box: fill-box; transform-origin: center; animation: kkFxPulseGlow 2.4s ease-in-out infinite; }
      @keyframes kkFxPageCurlFlip {
        0%   { transform: rotateY(0deg); filter: brightness(1); }
        45%  { transform: rotateY(-58deg) skewY(-3deg); filter: brightness(0.92); }
        100% { transform: rotateY(0deg); filter: brightness(1); }
      }
      .kk-fx-curl-anim {
        transform-origin: left center;
        animation: kkFxPageCurlFlip 0.9s cubic-bezier(0.22, 1, 0.36, 1) both;
      }

      /* Mounted full-slide effect layer inside #kkt-ppt-root OR native .doc-page */
      .kk-fx-slide-layer {
        position: absolute; inset: 0; width: 100%; height: 100%;
        z-index: 10004; overflow: hidden; box-sizing: border-box; border-radius: inherit;
      }
      .kk-fx-slide-layer svg { width: 100%; height: 100%; display: block; }
      .kk-fx-slide-bar {
        position: absolute; top: 8px; right: 8px; z-index: 10012;
        display: none; gap: 4px; background: rgba(15, 23, 42, 0.92);
        padding: 4px 6px; border-radius: 8px; box-shadow: 0 4px 14px rgba(0,0,0,0.3);
      }
      .kk-fx-slide-layer:hover .kk-fx-slide-bar { display: flex; }
      .kk-fx-slide-bar button {
        border: none; background: rgba(255,255,255,0.16); color: #fff;
        padding: 4px 8px; border-radius: 5px; font: 600 10px/1 system-ui, sans-serif; cursor: pointer;
      }
      .kk-fx-slide-bar button:hover { background: #4f46e5; }
      .kk-fx-slide-bar button.danger { background: #ef4444; }
    `;
    document.head.appendChild(style);
  }

  // =========================================================================
  // 4. STATE
  // =========================================================================
  const state = {
    effect: 1, // 1=Honeycomb, 2=Flashlight, 3=Spiral Notebook, 4=Airplane, 5=Animated Templates
    step: 0,
    photoUrl: PRESET_PHOTOS[0].url,
    // Effect 1: Honeycomb Motion
    hcKicker: 'TOTAL ADDRESSABLE MARKET',
    hcMetric: '$167.6B',
    hcTitle: 'Gen Z',
    hcBody: 'Modern visual storytelling with a honeycomb cutout revealing a slow-panning background photo.',
    hcBg: '#f8fafc',
    hcPanDur: 5,
    hcAnimate: true,
    // Effect 2: Flashlight Morph
    flBg: '#facc15',
    flDark: '#0f172a',
    flStops: [
      { angle: -34, title: 'DISCOVER', body: 'Sweep the spotlight to highlight your first key insight.' },
      { angle: 0, title: 'INNOVATE', body: 'Morph smoothly to the center to reveal the core solution.' },
      { angle: 34, title: 'DELIVER', body: 'Finish on the right with clear impact and next steps.' }
    ],
    // Effect 3: Spiral Notebook
    nbDesk: '#cbd5e1',
    nbRings: 7,
    nbSpreads: [
      { title: 'Chapter 01: Overview', body: 'Left page holds a full-bleed photo while the right page keeps your key takeaways crisp and readable.' },
      { title: 'Chapter 02: Architecture', body: 'Use Page Curl between slides to flip through your story like a real spiral-bound notebook.' },
      { title: 'Chapter 03: Results', body: 'Summarize outcomes, milestones, and final conclusions on the closing spread.' }
    ],
    // Effect 4: Airplane Reveal
    apColor: '#2563eb',
    apTitle: 'READY FOR TAKEOFF',
    apSubtitle: 'Morph Reveal Transition — Slide 1 covers, Slide 2 glides open',
    // Effect 5: Animated Templates Browser
    tplCategory: 'All',
    tplSearch: '',
    tplId: ANIMATED_TEMPLATES[0].id
  };

  let overlayEl = null;
  let animTimer = null;

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function wrapLines(text, maxChars) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = '';
    for (const w of words) {
      if ((cur + ' ' + w).trim().length > maxChars && cur) {
        lines.push(cur);
        cur = w;
      } else {
        cur = (cur + ' ' + w).trim();
      }
    }
    if (cur) lines.push(cur);
    return lines.slice(0, 5);
  }

  function toast(msg) {
    const t = document.createElement('div');
    t.className = 'kk-fx-toast';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2600);
  }

  function getSelectedTemplate() {
    return ANIMATED_TEMPLATES.find(t => t.id === state.tplId) || ANIMATED_TEMPLATES[0];
  }

  // =========================================================================
  // 5. SVG GENERATORS (EFFECTS 1–4 + ANIMATED TEMPLATES 5)
  // =========================================================================
  function hexPoints(cx, cy, r) {
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 180) * (60 * i - 30);
      pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
    }
    return pts.join(' ');
  }

  function buildHoneycombSvg(uid, animate) {
    const id = uid || ('hc' + Math.random().toString(36).slice(2, 7));
    const r = 64;
    const dx = Math.sqrt(3) * r + 8;
    const dy = 1.5 * r + 7;
    let hexes = '';
    for (let row = -1; row <= 7; row++) {
      for (let col = 0; col <= 7; col++) {
        const cx = 560 + col * dx + (row % 2 ? dx / 2 : 0);
        const cy = 30 + row * dy;
        if (cx < 495 || cx > 1320 || cy < -60 || cy > 780) continue;
        if (col === 0 && (row === 0 || row === 3 || row === 6)) continue;
        hexes += `<polygon points="${hexPoints(cx, cy, r)}" fill="black"/>`;
      }
    }
    const bodyLines = wrapLines(state.hcBody, 38)
      .map((ln, i) => `<tspan x="82" dy="${i === 0 ? 0 : 28}">${esc(ln)}</tspan>`)
      .join('');
    const panClass = animate ? 'kk-fx-pan-active' : '';
    const durStyle = `--kk-pan-dur:${state.hcPanDur}s;`;
    return `<svg viewBox="0 0 1280 720" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice" style="${durStyle}">
      <defs>
        <mask id="${id}-mask">
          <rect width="1280" height="720" fill="white"/>
          ${hexes}
        </mask>
      </defs>
      <g class="${panClass}">
        <image href="${state.photoUrl}" x="360" y="-40" width="1020" height="800" preserveAspectRatio="xMidYMid slice"/>
      </g>
      <rect width="1280" height="720" fill="${state.hcBg}" mask="url(#${id}-mask)"/>
      <text x="82" y="148" fill="#64748b" font-size="16" font-weight="800" letter-spacing="2" font-family="system-ui,sans-serif">${esc(state.hcKicker)}</text>
      <text x="82" y="198" fill="#0f172a" font-size="38" font-weight="800" font-family="system-ui,sans-serif">${esc(state.hcMetric)}</text>
      <text x="82" y="316" fill="#0f172a" font-size="82" font-weight="900" font-family="system-ui,sans-serif">${esc(state.hcTitle)}</text>
      <text x="82" y="388" fill="#334155" font-size="20" font-weight="500" font-family="system-ui,sans-serif">${bodyLines}</text>
    </svg>`;
  }

  function buildFlashlightSvg(uid, stepIdx, overrideAngle) {
    const id = uid || ('fl' + Math.random().toString(36).slice(2, 7));
    const idx = Math.max(0, Math.min(state.flStops.length - 1, stepIdx || 0));
    const stop = state.flStops[idx];
    const angle = typeof overrideAngle === 'number' ? overrideAngle : stop.angle;
    const rad = (angle * Math.PI) / 180;
    const px = 640, py = 605;
    const halfSpread = 23 * (Math.PI / 180);
    const L = 1200;
    const a1 = -Math.PI / 2 + rad - halfSpread;
    const a2 = -Math.PI / 2 + rad + halfSpread;
    const x1 = (px + L * Math.cos(a1)).toFixed(1);
    const y1 = (py + L * Math.sin(a1)).toFixed(1);
    const x2 = (px + L * Math.cos(a2)).toFixed(1);
    const y2 = (py + L * Math.sin(a2)).toFixed(1);
    const tx = Math.round(px + 325 * Math.sin(rad));
    const ty = Math.round(py - 325 * Math.cos(rad));
    const lines = wrapLines(stop.body, 26)
      .map((ln, i) => `<tspan x="${tx}" dy="${i === 0 ? 0 : 28}">${esc(ln)}</tspan>`)
      .join('');

    return `<svg viewBox="0 0 1280 720" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
      <defs>
        <mask id="${id}-beam">
          <rect width="1280" height="720" fill="white"/>
          <polygon points="${px},${py} ${x1},${y1} ${x2},${y2}" fill="black"/>
        </mask>
        <radialGradient id="${id}-glow" cx="50%" cy="84%" r="72%">
          <stop offset="0%" stop-color="#fef9c3"/>
          <stop offset="45%" stop-color="${state.flBg}"/>
          <stop offset="100%" stop-color="#eab308"/>
        </radialGradient>
      </defs>
      <rect width="1280" height="720" fill="url(#${id}-glow)"/>
      <text x="${tx}" y="${ty - 16}" text-anchor="middle" fill="#0f172a" font-size="44" font-weight="900" font-family="system-ui,sans-serif">${esc(stop.title)}</text>
      <text x="${tx}" y="${ty + 26}" text-anchor="middle" fill="#1e293b" font-size="21" font-weight="600" font-family="system-ui,sans-serif">${lines}</text>
      <rect width="1280" height="720" fill="${state.flDark}" fill-opacity="0.96" mask="url(#${id}-beam)"/>
      <g transform="translate(${px},${py}) rotate(${angle})">
        <path d="M-22,-10 L22,-10 L14,16 L-14,16 Z" fill="#ffffff"/>
        <rect x="-12" y="16" width="24" height="58" rx="6" fill="#ffffff"/>
        <circle cx="0" cy="36" r="4.5" fill="${state.flDark}"/>
      </g>
      <text x="48" y="684" fill="#94a3b8" font-size="14" font-weight="700" font-family="system-ui,sans-serif">MORPH STEP ${idx + 1} / ${state.flStops.length}</text>
    </svg>`;
  }

  function buildNotebookSvg(uid, stepIdx) {
    const id = uid || ('nb' + Math.random().toString(36).slice(2, 7));
    const idx = Math.max(0, Math.min(state.nbSpreads.length - 1, stepIdx || 0));
    const sp = state.nbSpreads[idx];
    const count = Math.max(4, Math.min(10, Number(state.nbRings) || 7));
    let rings = '';
    const startY = 128;
    const gap = (592 - startY) / Math.max(1, count - 1);
    for (let i = 0; i < count; i++) {
      const y = Math.round(startY + i * gap);
      rings += `
        <circle cx="602" cy="${y}" r="11" fill="#334155"/>
        <circle cx="678" cy="${y}" r="11" fill="#334155"/>
        <rect x="598" y="${y - 6}" width="84" height="12" rx="6" fill="#94a3b8" stroke="#475569" stroke-width="2"/>`;
    }
    const bodyLines = wrapLines(sp.body, 34)
      .map((ln, i) => `<tspan x="720" dy="${i === 0 ? 0 : 32}">${esc(ln)}</tspan>`)
      .join('');

    return `<svg viewBox="0 0 1280 720" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
      <defs>
        <clipPath id="${id}-left">
          <rect x="82" y="66" width="538" height="588" rx="22"/>
        </clipPath>
        <filter id="${id}-sh" x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="0" dy="12" stdDeviation="14" flood-color="#0f172a" flood-opacity="0.22"/>
        </filter>
      </defs>
      <rect width="1280" height="720" fill="${state.nbDesk}"/>
      <g filter="url(#${id}-sh)">
        <rect x="82" y="66" width="538" height="588" rx="22" fill="#ffffff"/>
        <g clip-path="url(#${id}-left)">
          <image href="${state.photoUrl}" x="82" y="66" width="538" height="588" preserveAspectRatio="xMidYMid slice"/>
        </g>
        <rect x="660" y="66" width="538" height="588" rx="22" fill="#ffffff"/>
      </g>
      <text x="720" y="138" fill="#6366f1" font-size="15" font-weight="800" letter-spacing="2" font-family="system-ui,sans-serif">SPREAD 0${idx + 1} · PAGE CURL</text>
      <text x="720" y="210" fill="#0f172a" font-size="40" font-weight="900" font-family="system-ui,sans-serif">${esc(sp.title)}</text>
      <line x1="720" y1="240" x2="840" y2="240" stroke="#6366f1" stroke-width="5" stroke-linecap="round"/>
      <text x="720" y="302" fill="#334155" font-size="22" font-weight="500" font-family="system-ui,sans-serif">${bodyLines}</text>
      <text x="1152" y="622" text-anchor="end" fill="#94a3b8" font-size="15" font-weight="700" font-family="system-ui,sans-serif">${idx + 1} / ${state.nbSpreads.length}</text>
      ${rings}
    </svg>`;
  }

  function buildAirplaneSvg(uid, progress) {
    const p = Math.max(0, Math.min(1, Number(progress) || 0));
    const barShift = Math.round(p * 1160);
    const planeX = Math.round(310 + p * 860);
    const coverOpacity = (1 - p * 0.85).toFixed(2);
    return `<svg viewBox="0 0 1280 720" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
      <image href="${state.photoUrl}" width="1280" height="720" preserveAspectRatio="xMidYMid slice"/>
      <rect width="1280" height="720" fill="#0f172a" fill-opacity="${(0.28 + (1 - p) * 0.25).toFixed(2)}"/>
      <g transform="translate(${barShift},0)">
        <rect x="-120" y="36" width="1440" height="312" rx="140" fill="${state.apColor}"/>
        <rect x="-120" y="372" width="1440" height="312" rx="140" fill="${state.apColor}"/>
      </g>
      <g opacity="${coverOpacity}">
        <text x="110" y="214" fill="#ffffff" font-size="60" font-weight="900" font-family="system-ui,sans-serif">${esc(state.apTitle)}</text>
        <text x="110" y="264" fill="#dbeafe" font-size="22" font-weight="600" font-family="system-ui,sans-serif">${esc(state.apSubtitle)}</text>
      </g>
      <g opacity="${p.toFixed(2)}">
        <text x="86" y="646" fill="#ffffff" font-size="48" font-weight="900" font-family="system-ui,sans-serif">${esc(state.apTitle)}</text>
      </g>
      <g transform="translate(${planeX}, 360) scale(1.35)">
        <path d="M-78,-12 L26,-12 L78,-4 C88,-2 88,2 78,4 L26,12 L-78,12 L-96,30 L-108,30 L-96,0 L-108,-30 L-96,-30 Z" fill="#ffffff"/>
        <path d="M-12,-10 L-42,-88 L-20,-88 L22,-10 Z" fill="#e2e8f0"/>
        <path d="M-12,10 L-42,88 L-20,88 L22,10 Z" fill="#f8fafc"/>
      </g>
    </svg>`;
  }

  function buildTemplateSlideSvg(tpl, slideIdx) {
    const idx = Math.max(0, Math.min(tpl.slides.length - 1, slideIdx || 0));
    const s = tpl.slides[idx];
    const bodyLines = wrapLines(s.body, 42)
      .map((ln, i) => `<tspan x="92" dy="${i === 0 ? 0 : 32}">${esc(ln)}</tspan>`)
      .join('');

    let art = '';
    if (tpl.style === 'floating3d' || tpl.style === 'organic') {
      art = `
        <g class="kk-fx-float">
          <circle cx="1010" cy="240" r="148" fill="${tpl.accent}" fill-opacity="0.22"/>
          <rect x="860" y="290" width="240" height="240" rx="54" transform="rotate(18 980 410)" fill="${tpl.accent2}" fill-opacity="0.32"/>
          <circle cx="960" cy="360" r="88" fill="${tpl.accent}" fill-opacity="0.88"/>
        </g>`;
    } else if (tpl.style === 'timeline') {
      const activeX = 240 + idx * 380;
      art = `
        <line x1="180" y1="560" x2="1100" y2="560" stroke="${tpl.accent}" stroke-width="6" stroke-opacity="0.35"/>
        <circle cx="240" cy="560" r="22" fill="${idx === 0 ? tpl.accent : '#334155'}" class="${idx === 0 ? 'kk-fx-pulse' : ''}"/>
        <circle cx="620" cy="560" r="22" fill="${idx === 1 ? tpl.accent : '#334155'}" class="${idx === 1 ? 'kk-fx-pulse' : ''}"/>
        <circle cx="1000" cy="560" r="22" fill="${idx === 2 ? tpl.accent : '#334155'}" class="${idx === 2 ? 'kk-fx-pulse' : ''}"/>
        <circle cx="${activeX}" cy="560" r="36" fill="none" stroke="${tpl.accent2}" stroke-width="4" class="kk-fx-pulse"/>`;
    } else if (tpl.style === 'mindmap') {
      art = `
        <g stroke="${tpl.accent2}" stroke-width="4" stroke-opacity="0.45">
          <line x1="940" y1="360" x2="810" y2="180"/><line x1="940" y1="360" x2="1120" y2="210"/>
          <line x1="940" y1="360" x2="820" y2="540"/><line x1="940" y1="360" x2="1110" y2="520"/>
        </g>
        <g class="kk-fx-pulse">
          <circle cx="940" cy="360" r="64" fill="${tpl.accent}"/>
          <circle cx="810" cy="180" r="34" fill="${tpl.accent2}"/>
          <circle cx="1120" cy="210" r="38" fill="${tpl.accent2}"/>
          <circle cx="820" cy="540" r="34" fill="${tpl.accent2}"/>
          <circle cx="1110" cy="520" r="38" fill="${tpl.accent2}"/>
        </g>`;
    } else if (tpl.style === 'sparkle') {
      art = `
        <g fill="${tpl.accent}" class="kk-fx-pulse">
          <path d="M980,140 L994,186 L1040,200 L994,214 L980,260 L966,214 L920,200 L966,186 Z"/>
          <path d="M1120,330 L1130,360 L1160,370 L1130,380 L1120,410 L1110,380 L1080,370 L1110,360 Z"/>
          <path d="M890,460 L902,496 L938,508 L902,520 L890,556 L878,520 L842,508 L878,496 Z"/>
        </g>
        <circle cx="1030" cy="370" r="120" fill="${tpl.accent2}" fill-opacity="0.16" class="kk-fx-float"/>`;
    } else {
      const shift = idx * 45;
      art = `
        <g class="kk-fx-float">
          <rect x="${840 + shift}" y="90" width="320" height="540" rx="28" fill="${tpl.accent}" fill-opacity="0.18"/>
          <rect x="${890 - shift}" y="150" width="240" height="420" rx="24" fill="${tpl.accent2}" fill-opacity="0.32"/>
          <rect x="930" y="220" width="160" height="280" rx="20" fill="${tpl.accent}" fill-opacity="0.82"/>
        </g>`;
    }

    return `<svg viewBox="0 0 1280 720" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
      <rect width="1280" height="720" fill="${tpl.bg}"/>
      ${art}
      <rect x="92" y="130" width="64" height="6" rx="3" fill="${tpl.accent}"/>
      <text x="92" y="176" fill="${tpl.accent}" font-size="17" font-weight="800" letter-spacing="2.5" font-family="system-ui,sans-serif">${esc(s.kicker)}</text>
      <text x="92" y="264" fill="${tpl.text}" font-size="56" font-weight="900" font-family="system-ui,sans-serif">${esc(s.title)}</text>
      <text x="92" y="344" fill="${tpl.sub}" font-size="24" font-weight="500" font-family="system-ui,sans-serif">${bodyLines}</text>
      <text x="92" y="656" fill="${tpl.sub}" font-size="14" font-weight="700" font-family="system-ui,sans-serif">${esc(tpl.name)} · ${esc(tpl.anim)} · Slide ${idx + 1} / ${tpl.slides.length}</text>
    </svg>`;
  }

  function buildCurrentSvg(uid, stepOverride, progressOverride) {
    if (state.effect === 1) return buildHoneycombSvg(uid, state.hcAnimate);
    if (state.effect === 2) return buildFlashlightSvg(uid, stepOverride !== undefined ? stepOverride : state.step, progressOverride);
    if (state.effect === 3) return buildNotebookSvg(uid, stepOverride !== undefined ? stepOverride : state.step);
    if (state.effect === 4) {
      const prog = progressOverride !== undefined ? progressOverride : (stepOverride !== undefined ? stepOverride : state.step);
      return buildAirplaneSvg(uid, prog);
    }
    return buildTemplateSlideSvg(getSelectedTemplate(), stepOverride !== undefined ? stepOverride : state.step);
  }

  // =========================================================================
  // 6. DUAL-ENGINE MOUNTING (WORKS IN #kkt-ppt-root AND NATIVE .doc-page)
  // =========================================================================
  function isVis(el) {
    if (!el) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    const r = el.getBoundingClientRect();
    return r.width > 40 && r.height > 40;
  }

  function getPptRoot() {
    const r = document.getElementById('kkt-ppt-root');
    return (r && isVis(r)) ? r : null;
  }

  function getAllNativeSlides() {
    const list = Array.from(document.querySelectorAll('#pagesWrapper .doc-page, .doc-page.ppt-slide, .doc-page'))
      .filter(el => (!overlayEl || !overlayEl.contains(el)) && isVis(el));
    return list;
  }

  function getActiveSlideTarget() {
    // 1. Uploaded PPTX Workspace (#kkt-ppt-root)
    const root = getPptRoot();
    if (root) {
      const inners = Array.from(root.querySelectorAll('.kkt-ppt-fit-box > .kkt-ppt-fit-inner'));
      if (inners.length) {
        const vis = inners.filter(el => {
          const box = el.closest('.kkt-ppt-fit-box');
          return box && !box.classList.contains('kkt-ppt-slide-hidden');
        });
        if (vis.length === 1) return { el: vis[0], mode: 'ppt-ws' };
        const meta = root.querySelector('.kkt-ppt-meta');
        const m = meta && (meta.textContent || '').match(/Slide\s+(\d+)\s*\/\s*\d+/i);
        if (m) {
          const idx = parseInt(m[1], 10) - 1;
          if (idx >= 0 && inners[idx]) return { el: inners[idx], mode: 'ppt-ws' };
        }
        return { el: inners[0], mode: 'ppt-ws' };
      }
    }

    // 2. Native Kaakitham PPT / Document Editor (#pagesWrapper .doc-page)
    const nativeSlides = getAllNativeSlides();
    if (nativeSlides.length) {
      if (typeof global.activePageIndex === 'number' && nativeSlides[global.activePageIndex]) {
        return { el: nativeSlides[global.activePageIndex], mode: 'native' };
      }
      const marked = nativeSlides.find(el => /\b(active|selected|current)\b/i.test(el.className || ''));
      if (marked) return { el: marked, mode: 'native' };
      const midY = window.innerHeight / 2;
      let best = nativeSlides[0];
      let bestDist = Infinity;
      nativeSlides.forEach(el => {
        const r = el.getBoundingClientRect();
        const dist = Math.abs((r.top + r.bottom) / 2 - midY);
        if (dist < bestDist) { bestDist = dist; best = el; }
      });
      return { el: best, mode: 'native' };
    }

    return null;
  }

  function mountSvgOnSlide(targetEl, svgMarkup) {
    if (!targetEl) return false;
    if (getComputedStyle(targetEl).position === 'static') targetEl.style.position = 'relative';
    const old = targetEl.querySelector(':scope > .kk-fx-slide-layer');
    if (old) old.remove();

    const wrap = document.createElement('div');
    wrap.className = 'kk-fx-slide-layer';
    wrap.innerHTML = `
      ${svgMarkup}
      <div class="kk-fx-slide-bar">
        <button type="button" data-act="edit">Edit Effect</button>
        <button type="button" class="danger" data-act="remove">×</button>
      </div>
    `;
    wrap.querySelector('[data-act="edit"]').addEventListener('click', e => {
      e.stopPropagation();
      openModal(state.effect);
    });
    wrap.querySelector('[data-act="remove"]').addEventListener('click', e => {
      e.stopPropagation();
      wrap.remove();
    });
    targetEl.appendChild(wrap);
    return true;
  }

  function addSlideAndWait() {
    return new Promise(resolve => {
      const root = getPptRoot();
      if (root) {
        const before = root.querySelectorAll('.kkt-ppt-fit-box').length;
        if (global.KaakithamPptWorkspace && typeof global.KaakithamPptWorkspace.addBlankSlide === 'function') {
          global.KaakithamPptWorkspace.addBlankSlide();
        } else {
          const btn = Array.from(root.querySelectorAll('button')).find(b => /^\+ Slide$/i.test((b.textContent || '').trim()));
          if (btn) btn.click();
        }
        let tries = 0;
        const poll = () => {
          const now = root.querySelectorAll('.kkt-ppt-fit-box').length;
          if (now > before || tries >= 12) resolve(getActiveSlideTarget());
          else { tries++; setTimeout(poll, 70); }
        };
        setTimeout(poll, 90);
        return;
      }

      // Native Kaakitham PPT / Doc Editor
      const before = getAllNativeSlides().length;
      const addBtn = Array.from(document.querySelectorAll('button, [role="button"]')).find(b => {
        if (overlayEl && overlayEl.contains(b)) return false;
        const t = (b.textContent || '').replace(/\s+/g, ' ').trim();
        return t === '+ Add' || /^New Slide$/i.test(t) || t === 'Add Slide';
      });
      if (addBtn) addBtn.click();

      let tries = 0;
      const pollNative = () => {
        const list = getAllNativeSlides();
        if (list.length > before || tries >= 12) {
          const newest = list[list.length - 1];
          resolve(newest ? { el: newest, mode: 'native' } : getActiveSlideTarget());
        } else {
          tries++;
          setTimeout(pollNative, 80);
        }
      };
      setTimeout(pollNative, 100);
    });
  }

  function applyCurrentSlideOnly() {
    stopAnim();
    const hit = getActiveSlideTarget();
    if (!hit) {
      toast('Create a New Document / PPT slide first.');
      return;
    }
    mountSvgOnSlide(hit.el, buildCurrentSvg());
    hit.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    toast('Applied animated effect to active slide!');
    closeModal();
  }

  async function insertFullSequence() {
    stopAnim();
    if (!getActiveSlideTarget()) {
      toast('Create a New Document / PPT slide first.');
      return;
    }

    const slidesToBuild = [];
    if (state.effect === 1) {
      slidesToBuild.push(buildHoneycombSvg(null, true));
    } else if (state.effect === 2) {
      state.flStops.forEach((_, i) => slidesToBuild.push(buildFlashlightSvg(null, i)));
    } else if (state.effect === 3) {
      state.nbSpreads.forEach((_, i) => slidesToBuild.push(buildNotebookSvg(null, i)));
    } else if (state.effect === 4) {
      slidesToBuild.push(buildAirplaneSvg(null, 0));
      slidesToBuild.push(buildAirplaneSvg(null, 1));
    } else {
      const tpl = getSelectedTemplate();
      tpl.slides.forEach((_, i) => slidesToBuild.push(buildTemplateSlideSvg(tpl, i)));
    }

    let lastEl = null;
    for (let i = 0; i < slidesToBuild.length; i++) {
      const hit = await addSlideAndWait();
      if (hit && hit.el) {
        mountSvgOnSlide(hit.el, slidesToBuild[i]);
        lastEl = hit.el;
      }
    }
    if (lastEl) lastEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    toast(`Inserted ${slidesToBuild.length} animated slide${slidesToBuild.length > 1 ? 's' : ''}!`);
    closeModal();
  }

  function exportPng() {
    const svgStr = buildCurrentSvg();
    const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 1920; c.height = 1080;
      c.getContext('2d').drawImage(img, 0, 0, 1920, 1080);
      URL.revokeObjectURL(url);
      c.toBlob(b => {
        if (!b) return;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(b);
        a.download = `kaakitham-effect-${state.effect}-slide${state.step + 1}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        toast('Exported 1920×1080 PNG!');
      }, 'image/png');
    };
    img.src = url;
  }

  // =========================================================================
  // 7. INTERACTIVE PREVIEW & ANIMATION PLAYBACK
  // =========================================================================
  function stopAnim() {
    if (animTimer) {
      cancelAnimationFrame(animTimer);
      clearTimeout(animTimer);
      animTimer = null;
    }
  }

  function renderPreview(customProgress) {
    if (!overlayEl) return;
    overlayEl.querySelector('#kk-fx-frame').innerHTML = buildCurrentSvg('fxprev', state.step, customProgress);
  }

  function playAnimation() {
    stopAnim();
    if (!overlayEl) return;

    if (state.effect === 1) {
      state.hcAnimate = true;
      renderPreview();
      toast(`Playing ${state.hcPanDur}s Honeycomb Motion Pan`);
      return;
    }

    if (state.effect === 2) {
      const angles = state.flStops.map(s => s.angle);
      const start = performance.now();
      const segDur = 900;
      const totalDur = segDur * (angles.length - 1);
      function tick(now) {
        const elapsed = Math.min(totalDur, now - start);
        const seg = Math.min(angles.length - 2, Math.floor(elapsed / segDur));
        const t = (elapsed - seg * segDur) / segDur;
        const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        const ang = angles[seg] + (angles[seg + 1] - angles[seg]) * ease;
        state.step = t > 0.5 ? seg + 1 : seg;
        updateStepPills();
        renderPreview(ang);
        if (elapsed < totalDur) animTimer = requestAnimationFrame(tick);
      }
      animTimer = requestAnimationFrame(tick);
      return;
    }

    if (state.effect === 3) {
      const frame = overlayEl.querySelector('#kk-fx-frame');
      let cur = 0;
      function flipNext() {
        state.step = cur;
        updateStepPills();
        renderPreview();
        const svg = frame.querySelector('svg');
        if (svg) svg.classList.add('kk-fx-curl-anim');
        cur++;
        if (cur < state.nbSpreads.length) animTimer = setTimeout(flipNext, 1050);
      }
      flipNext();
      return;
    }

    if (state.effect === 4) {
      const start = performance.now();
      const dur = 1100;
      function tick(now) {
        const t = Math.min(1, (now - start) / dur);
        const ease = 1 - Math.pow(1 - t, 3);
        state.step = t > 0.5 ? 1 : 0;
        updateStepPills();
        renderPreview(ease);
        if (t < 1) animTimer = requestAnimationFrame(tick);
      }
      animTimer = requestAnimationFrame(tick);
      return;
    }

    // Tab 5: Cycle through all 3 animated template slides
    const tpl = getSelectedTemplate();
    let cur = 0;
    function cycleTpl() {
      state.step = cur;
      updateStepPills();
      renderPreview();
      cur++;
      if (cur < tpl.slides.length) animTimer = setTimeout(cycleTpl, 1200);
    }
    cycleTpl();
  }

  function updateStepPills() {
    if (!overlayEl) return;
    const wrap = overlayEl.querySelector('#kk-fx-steps');
    const labels = state.effect === 1
      ? ['Slide 1 (Motion Pan)']
      : state.effect === 2
        ? ['Slide 1 (Left)', 'Slide 2 (Center)', 'Slide 3 (Right)']
        : state.effect === 3
          ? ['Spread 1', 'Spread 2', 'Spread 3']
          : state.effect === 4
            ? ['Slide 1 (Cover)', 'Slide 2 (Reveal)']
            : ['Slide 1 (Hero)', 'Slide 2 (Details)', 'Slide 3 (Closing)'];
    wrap.innerHTML = labels.map((lbl, i) =>
      `<button type="button" class="kk-fx-step-pill ${i === state.step ? 'active' : ''}" data-step="${i}">${lbl}</button>`
    ).join('');
    wrap.querySelectorAll('.kk-fx-step-pill').forEach(b => {
      b.addEventListener('click', () => {
        stopAnim();
        state.step = Number(b.dataset.step);
        updateStepPills();
        renderPreview();
      });
    });
  }

  function renderTemplateList() {
    if (!overlayEl) return;
    const listEl = overlayEl.querySelector('#kk-fx-tpl-list');
    const q = state.tplSearch.trim().toLowerCase();
    const filtered = ANIMATED_TEMPLATES.filter(t =>
      (state.tplCategory === 'All' || t.category === state.tplCategory) &&
      (!q || t.name.toLowerCase().includes(q) || t.category.toLowerCase().includes(q) || t.anim.toLowerCase().includes(q))
    );
    listEl.innerHTML = filtered.map(t => `
      <button type="button" class="kk-fx-tpl-card ${t.id === state.tplId ? 'active' : ''}" data-tpl="${t.id}">
        <span class="kk-fx-tpl-swatch" style="background:linear-gradient(135deg,${t.bg} 45%,${t.accent} 45%,${t.accent2} 100%)"></span>
        <span style="min-width:0;flex:1;">
          <div style="font-weight:700;font-size:11.5px;color:#0f172a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(t.name)}</div>
          <div style="font-size:10px;color:#64748b;">${esc(t.category)} · ${esc(t.anim)} · 3 slides</div>
        </span>
      </button>
    `).join('');
    listEl.querySelectorAll('.kk-fx-tpl-card').forEach(btn => {
      btn.addEventListener('click', () => {
        state.tplId = btn.dataset.tpl;
        state.step = 0;
        renderTemplateList();
        updateStepPills();
        renderPreview();
      });
    });
  }

  function setEffect(n) {
    stopAnim();
    state.effect = Number(n);
    state.step = 0;
    if (!overlayEl) return;
    overlayEl.querySelectorAll('.kk-fx-tab').forEach(t => {
      t.classList.toggle('active', Number(t.dataset.fx) === state.effect);
    });
    for (let i = 1; i <= 5; i++) {
      overlayEl.querySelector(`#kk-fx-ctrl-${i}`).style.display = state.effect === i ? 'flex' : 'none';
    }
    overlayEl.querySelector('#kk-fx-photo-block').style.display = state.effect === 5 ? 'none' : 'flex';

    const seqBtn = overlayEl.querySelector('#kk-fx-insert-seq');
    seqBtn.textContent = state.effect === 1
      ? '+ Add Honeycomb Slide'
      : state.effect === 2
        ? '+ Insert 3-Slide Morph Sweep'
        : state.effect === 3
          ? '+ Insert 3-Spread Notebook'
          : state.effect === 4
            ? '+ Insert 2-Slide Airplane Morph'
            : '+ Create Full 3-Slide Animated Deck';
    if (state.effect === 5) renderTemplateList();
    updateStepPills();
    renderPreview();
  }

  function buildModal() {
    if (overlayEl) return;
    overlayEl = document.createElement('div');
    overlayEl.className = 'kk-fx-overlay';
    overlayEl.innerHTML = `
      <div class="kk-fx-dialog" role="dialog" aria-label="Kaakitham Cinematic Slide Effects & Animated Templates">
        <div class="kk-fx-head">
          <div class="kk-fx-brand">
            <span style="color:#4f46e5">✨</span>
            <span>Slide Effects & Animated Templates</span>
          </div>
          <div class="kk-fx-tabs">
            <button type="button" class="kk-fx-tab active" data-fx="1">1. Honeycomb</button>
            <button type="button" class="kk-fx-tab" data-fx="2">2. Flashlight</button>
            <button type="button" class="kk-fx-tab" data-fx="3">3. Notebook</button>
            <button type="button" class="kk-fx-tab" data-fx="4">4. Airplane</button>
            <button type="button" class="kk-fx-tab" data-fx="5">5. Animated Templates</button>
          </div>
          <button type="button" class="kk-fx-close" aria-label="Close">×</button>
        </div>

        <div class="kk-fx-body">
          <div class="kk-fx-stage-col">
            <div id="kk-fx-frame" class="kk-fx-frame"></div>
            <div class="kk-fx-stage-bar">
              <div id="kk-fx-steps" style="display:flex;gap:6px;flex-wrap:wrap;"></div>
              <button type="button" id="kk-fx-play" class="kk-fx-btn kk-fx-btn-accent">▶ Play Animation</button>
            </div>
          </div>

          <div class="kk-fx-ctrl-col">
            <div id="kk-fx-photo-block" class="kk-fx-group">
              <label>Photo Background</label>
              <div id="kk-fx-photos" class="kk-fx-photo-row"></div>
              <input id="kk-fx-upload" type="file" accept="image/*" style="font-size:11px;margin-top:4px;" />
            </div>

            <div id="kk-fx-ctrl-1" style="display:flex;flex-direction:column;gap:8px;">
              <div class="kk-fx-group"><label>Kicker</label><input id="fx-hc-kicker" type="text" value="${esc(state.hcKicker)}"/></div>
              <div class="kk-fx-group"><label>Metric / Stat</label><input id="fx-hc-metric" type="text" value="${esc(state.hcMetric)}"/></div>
              <div class="kk-fx-group"><label>Main Headline</label><input id="fx-hc-title" type="text" value="${esc(state.hcTitle)}"/></div>
              <div class="kk-fx-group"><label>Description</label><textarea id="fx-hc-body">${esc(state.hcBody)}</textarea></div>
              <div class="kk-fx-row">
                <div class="kk-fx-group" style="flex:1"><label>Panel Color</label><input id="fx-hc-bg" type="color" value="${state.hcBg}"/></div>
                <div class="kk-fx-group" style="flex:1"><label>Pan Speed (s)</label><input id="fx-hc-dur" type="range" min="2" max="10" value="${state.hcPanDur}"/></div>
              </div>
            </div>

            <div id="kk-fx-ctrl-2" style="display:none;flex-direction:column;gap:8px;">
              <div class="kk-fx-row">
                <div class="kk-fx-group" style="flex:1"><label>Beam Glow</label><input id="fx-fl-bg" type="color" value="${state.flBg}"/></div>
                <div class="kk-fx-group" style="flex:1"><label>Shadow Mask</label><input id="fx-fl-dark" type="color" value="${state.flDark}"/></div>
              </div>
              <div class="kk-fx-group"><label>Slide 1 Title (Left Beam)</label><input id="fx-fl-t0" type="text" value="${esc(state.flStops[0].title)}"/></div>
              <div class="kk-fx-group"><label>Slide 2 Title (Center Beam)</label><input id="fx-fl-t1" type="text" value="${esc(state.flStops[1].title)}"/></div>
              <div class="kk-fx-group"><label>Slide 3 Title (Right Beam)</label><input id="fx-fl-t2" type="text" value="${esc(state.flStops[2].title)}"/></div>
            </div>

            <div id="kk-fx-ctrl-3" style="display:none;flex-direction:column;gap:8px;">
              <div class="kk-fx-row">
                <div class="kk-fx-group" style="flex:1"><label>Desk Color</label><input id="fx-nb-desk" type="color" value="${state.nbDesk}"/></div>
                <div class="kk-fx-group" style="flex:1"><label>Binder Rings</label><input id="fx-nb-rings" type="range" min="4" max="10" value="${state.nbRings}"/></div>
              </div>
              <div class="kk-fx-group"><label>Spread 1 Heading</label><input id="fx-nb-t0" type="text" value="${esc(state.nbSpreads[0].title)}"/></div>
              <div class="kk-fx-group"><label>Spread 2 Heading</label><input id="fx-nb-t1" type="text" value="${esc(state.nbSpreads[1].title)}"/></div>
              <div class="kk-fx-group"><label>Spread 3 Heading</label><input id="fx-nb-t2" type="text" value="${esc(state.nbSpreads[2].title)}"/></div>
            </div>

            <div id="kk-fx-ctrl-4" style="display:none;flex-direction:column;gap:8px;">
              <div class="kk-fx-group"><label>Curtain Bar Color</label><input id="fx-ap-color" type="color" value="${state.apColor}"/></div>
              <div class="kk-fx-group"><label>Headline</label><input id="fx-ap-title" type="text" value="${esc(state.apTitle)}"/></div>
              <div class="kk-fx-group"><label>Subtitle</label><input id="fx-ap-sub" type="text" value="${esc(state.apSubtitle)}"/></div>
            </div>

            <div id="kk-fx-ctrl-5" style="display:none;flex-direction:column;gap:8px;">
              <div class="kk-fx-group">
                <input id="kk-fx-tpl-search" type="text" placeholder="Search animated templates..." />
              </div>
              <div class="kk-fx-cat-row" id="kk-fx-cats">
                <button type="button" class="kk-fx-cat-pill active" data-cat="All">All</button>
                <button type="button" class="kk-fx-cat-pill" data-cat="Business">Business</button>
                <button type="button" class="kk-fx-cat-pill" data-cat="Technology">Technology</button>
                <button type="button" class="kk-fx-cat-pill" data-cat="Education">Education</button>
                <button type="button" class="kk-fx-cat-pill" data-cat="Marketing">Marketing</button>
                <button type="button" class="kk-fx-cat-pill" data-cat="Infographics">Infographics</button>
              </div>
              <div id="kk-fx-tpl-list" class="kk-fx-tpl-list"></div>

              <div class="kk-fx-slidesgo-box">
                <div style="font-size:11px;font-weight:800;color:#0369a1;">Browse More on Slidesgo Animated ↗</div>
                <div class="kk-fx-slidesgo-links">
                  <a href="https://slidesgo.com/animated" target="_blank" rel="noopener">All Animated</a>
                  <a href="https://slidesgo.com/animated?topic=business" target="_blank" rel="noopener">Business</a>
                  <a href="https://slidesgo.com/animated?topic=education" target="_blank" rel="noopener">Education</a>
                  <a href="https://slidesgo.com/animated?topic=marketing" target="_blank" rel="noopener">Marketing</a>
                  <a href="https://slidesgo.com/animated?topic=technology" target="_blank" rel="noopener">Tech</a>
                </div>
                <button type="button" id="kk-fx-import-pptx" class="kk-fx-btn kk-fx-btn-accent" style="width:100%;padding:6px 8px;font-size:11px;">
                  📂 Import Downloaded Slidesgo .pptx
                </button>
                <input id="kk-fx-pptx-input" type="file" accept=".pptx" style="display:none;" />
              </div>
            </div>
          </div>
        </div>

        <div class="kk-fx-foot">
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" id="kk-fx-png" class="kk-fx-btn">Export PNG</button>
            <button type="button" id="kk-fx-apply-one" class="kk-fx-btn">Apply to Current Slide</button>
          </div>
          <button type="button" id="kk-fx-insert-seq" class="kk-fx-btn kk-fx-btn-primary">+ Add Honeycomb Slide</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlayEl);

    overlayEl.querySelector('.kk-fx-close').addEventListener('click', closeModal);
    overlayEl.addEventListener('click', e => { if (e.target === overlayEl) closeModal(); });
    overlayEl.querySelectorAll('.kk-fx-tab').forEach(t => t.addEventListener('click', () => setEffect(t.dataset.fx)));

    const photoRow = overlayEl.querySelector('#kk-fx-photos');
    photoRow.innerHTML = PRESET_PHOTOS.map((p, i) =>
      `<button type="button" class="kk-fx-photo-thumb ${i === 0 ? 'active' : ''}" data-url="${p.url}" title="${p.name}"><img src="${p.url}" alt="${p.name}"/></button>`
    ).join('');
    photoRow.querySelectorAll('.kk-fx-photo-thumb').forEach(b => {
      b.addEventListener('click', () => {
        photoRow.querySelectorAll('.kk-fx-photo-thumb').forEach(x => x.classList.remove('active'));
        b.classList.add('active');
        state.photoUrl = b.dataset.url;
        renderPreview();
      });
    });

    overlayEl.querySelector('#kk-fx-upload').addEventListener('change', e => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = ev => { state.photoUrl = ev.target.result; renderPreview(); };
      r.readAsDataURL(f);
    });

    const bind = (sel, fn) => overlayEl.querySelector(sel).addEventListener('input', e => { fn(e.target.value); renderPreview(); });
    bind('#fx-hc-kicker', v => state.hcKicker = v);
    bind('#fx-hc-metric', v => state.hcMetric = v);
    bind('#fx-hc-title', v => state.hcTitle = v);
    bind('#fx-hc-body', v => state.hcBody = v);
    bind('#fx-hc-bg', v => state.hcBg = v);
    bind('#fx-hc-dur', v => state.hcPanDur = Number(v));

    bind('#fx-fl-bg', v => state.flBg = v);
    bind('#fx-fl-dark', v => state.flDark = v);
    bind('#fx-fl-t0', v => state.flStops[0].title = v);
    bind('#fx-fl-t1', v => state.flStops[1].title = v);
    bind('#fx-fl-t2', v => state.flStops[2].title = v);

    bind('#fx-nb-desk', v => state.nbDesk = v);
    bind('#fx-nb-rings', v => state.nbRings = Number(v));
    bind('#fx-nb-t0', v => state.nbSpreads[0].title = v);
    bind('#fx-nb-t1', v => state.nbSpreads[1].title = v);
    bind('#fx-nb-t2', v => state.nbSpreads[2].title = v);

    bind('#fx-ap-color', v => state.apColor = v);
    bind('#fx-ap-title', v => state.apTitle = v);
    bind('#fx-ap-sub', v => state.apSubtitle = v);

    // Tab 5 controls
    overlayEl.querySelector('#kk-fx-tpl-search').addEventListener('input', e => {
      state.tplSearch = e.target.value;
      renderTemplateList();
    });
    overlayEl.querySelectorAll('.kk-fx-cat-pill').forEach(p => {
      p.addEventListener('click', () => {
        state.tplCategory = p.dataset.cat;
        overlayEl.querySelectorAll('.kk-fx-cat-pill').forEach(x => x.classList.remove('active'));
        p.classList.add('active');
        renderTemplateList();
      });
    });

    const pptxInput = overlayEl.querySelector('#kk-fx-pptx-input');
    overlayEl.querySelector('#kk-fx-import-pptx').addEventListener('click', () => pptxInput.click());
    pptxInput.addEventListener('change', async e => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      if (global.KaakithamPptWorkspace && typeof global.KaakithamPptWorkspace.openPptxInWorkspace === 'function') {
        const buf = await f.arrayBuffer();
        closeModal();
        global.KaakithamPptWorkspace.openPptxInWorkspace(buf, f.name);
        toast(`Opened ${f.name} in PPT Workspace!`);
      } else {
        toast('PPT Workspace loader not ready yet.');
      }
      pptxInput.value = '';
    });

    overlayEl.querySelector('#kk-fx-play').addEventListener('click', playAnimation);
    overlayEl.querySelector('#kk-fx-png').addEventListener('click', exportPng);
    overlayEl.querySelector('#kk-fx-apply-one').addEventListener('click', applyCurrentSlideOnly);
    overlayEl.querySelector('#kk-fx-insert-seq').addEventListener('click', insertFullSequence);

    setEffect(1);
  }

  function openModal(fxId) {
    buildModal();
    if (fxId) setEffect(fxId);
    overlayEl.classList.add('open');
  }

  function closeModal() {
    stopAnim();
    if (overlayEl) overlayEl.classList.remove('open');
  }

  // =========================================================================
  // 8. AUTO-DOCK INTO KAAKITHAM RIBBON & RIGHT SIDEBAR
  // =========================================================================
  let dockTimer = null;

  function dockUI() {
    try {
      const anchor = document.querySelector('[data-kk-mask-trigger="1"]') ||
        Array.from(document.querySelectorAll('button, [role="button"]'))
          .find(el => el.textContent && el.textContent.trim() === 'Merge Shapes');
      if (anchor && anchor.parentElement && !anchor.parentElement.querySelector('[data-kk-fx-trigger]')) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'kk-fx-ribbon-btn';
        btn.setAttribute('data-kk-fx-trigger', '1');
        btn.textContent = '✨ Slide Effects & Templates';
        btn.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); openModal(1); });
        anchor.insertAdjacentElement('afterend', btn);
      }

      const maskCard = document.querySelector('.kk-side-mask-card');
      const sideHeading = maskCard || Array.from(document.querySelectorAll('h1,h2,h3,h4,div,span'))
        .find(el => el.childElementCount === 0 && el.textContent && el.textContent.trim().toUpperCase() === 'SHAPES & MERGE');
      if (sideHeading && sideHeading.parentElement && !sideHeading.parentElement.querySelector('.kk-fx-side-card')) {
        const card = document.createElement('div');
        card.className = 'kk-fx-side-card';
        card.innerHTML = `
          <div style="font-size:11px;font-weight:700;color:#312e81;">Animated Effects & Slidesgo Templates</div>
          <button type="button">✨ Slide Effects & Templates</button>
        `;
        card.querySelector('button').addEventListener('click', () => openModal(1));
        sideHeading.insertAdjacentElement('afterend', card);
      }
    } catch (err) {
      console.warn('[KaakithamSlideEffects] Dock error:', err);
    }
  }

  function init() {
    injectStyles();
    dockUI();
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && overlayEl && overlayEl.classList.contains('open')) closeModal();
    });
    const obs = new MutationObserver(() => {
      if (dockTimer) clearTimeout(dockTimer);
      dockTimer = setTimeout(dockUI, 200);
    });
    obs.observe(document.body, { childList: true, subtree: true });
    console.info('[KaakithamSlideEffects] Loaded 4 effects + 8 animated templates.');
  }

  global.KaakithamSlideEffects = { open: openModal, close: closeModal, dock: dockUI };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);