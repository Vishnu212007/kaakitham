/*!
 * Kaakitham Cinema Motion Tricks Studio (kaakitham-cinema-tricks.js)
 *   1. Curved Panoramic Photo Strip (Cinema Reel):
 *      - Continuously gliding horizontal multi-photo gallery framed by top &
 *        bottom curved oval masks with accent borders, display title & footer
 *        location captions. Supports batch photo upload + built-in demo gallery.
 *   2. Interactive Morph Photo Stack (Editorial Polaroid Deck):
 *      - Sleek dark editorial split layout with tilted stacked photo cards on
 *        the right and synced captions on the left. Click to morph/cycle cards
 *        smoothly, or toggle between 5-Column Strip, Stacked Deck & Full Hero.
 *   3. Liquid-Motion Masked Outro ("THANKS" Animated Text Mask):
 *      - Giant bold title filled with animated Liquid Gold, Starry Bokeh,
 *        Neon Aurora, or a custom uploaded video/image, floating over animated
 *        Glowing Sky Lanterns, Flowing Golden Silk, or a custom background video.
 *   Mounts into both native Kaakitham PPT slides (.doc-page.ppt-slide) and
 *   uploaded PPTX workspace (.kkt-ppt-fit-inner), plus Cinema Presenter.
 */
(function (global) {
  'use strict';

  if (global.__kaakithamCinemaTricksLoaded) return;
  global.__kaakithamCinemaTricksLoaded = true;

  // =========================================================================
  // 1. BUILT-IN SCENIC SVG DEMO PHOTOS (Zero network needed, crisp 16:9 / 3:4)
  // =========================================================================
  function svgUrl(svg) {
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.trim());
  }

  const DEMO_PHOTOS = [
    {
      title: 'Golden Gate Mist',
      sub: 'San Francisco',
      desc: 'Morning fog drifting across crimson suspension towers over the bay.',
      url: svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 420">
        <defs><linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#38bdf8"/><stop offset="60%" stop-color="#bae6fd"/><stop offset="100%" stop-color="#0284c7"/></linearGradient></defs>
        <rect width="600" height="420" fill="url(#g1)"/>
        <rect y="280" width="600" height="140" fill="#0369a1" opacity="0.85"/>
        <path d="M0 290 Q150 250 300 280 T600 270 L600 420 L0 420Z" fill="#0c4a6e" opacity="0.45"/>
        <rect x="170" y="95" width="22" height="210" fill="#dc2626"/>
        <rect x="410" y="125" width="18" height="180" fill="#dc2626"/>
        <rect x="0" y="238" width="600" height="14" fill="#b91c1c"/>
        <path d="M0 220 Q90 220 181 105 Q295 235 419 135 Q510 225 600 215" fill="none" stroke="#ef4444" stroke-width="6"/>
        <circle cx="490" cy="84" r="34" fill="#fef08a" opacity="0.9"/>
      </svg>`)
    },
    {
      title: 'Hollywood Hills',
      sub: 'Los Angeles',
      desc: 'Iconic hillside skyline glowing under a warm golden California sunset.',
      url: svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 420">
        <defs><linearGradient id="g2" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#7c2d12"/><stop offset="45%" stop-color="#f97316"/><stop offset="100%" stop-color="#fde047"/></linearGradient></defs>
        <rect width="600" height="420" fill="url(#g2)"/>
        <path d="M0 320 Q160 150 340 210 T600 180 L600 420 L0 420Z" fill="#451a03"/>
        <path d="M0 350 Q220 220 420 270 T600 240 L600 420 L0 420Z" fill="#292524"/>
        <text x="300" y="218" text-anchor="middle" fill="#ffffff" font-family="Impact,Arial Black,sans-serif" font-size="68" letter-spacing="6" opacity="0.95">HOLLYWOOD</text>
      </svg>`)
    },
    {
      title: 'Palm Boulevard',
      sub: 'Beverly Hills',
      desc: 'Tall palm silhouettes lining sunlit avenues at dusk.',
      url: svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 420">
        <defs><linearGradient id="g3" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#312e81"/><stop offset="50%" stop-color="#ec4899"/><stop offset="100%" stop-color="#fb923c"/></linearGradient></defs>
        <rect width="600" height="420" fill="url(#g3)"/>
        <circle cx="300" cy="240" r="68" fill="#fef08a" opacity="0.9"/>
        <polygon points="240,420 360,420 318,265 282,265" fill="#1e1b4b"/>
        <path d="M120 420 L132 160 M132 160 Q85 135 55 170 M132 160 Q180 130 210 165 M132 160 Q125 105 90 95" stroke="#0f172a" stroke-width="10" fill="none" stroke-linecap="round"/>
        <path d="M480 420 L468 150 M468 150 Q420 125 390 160 M468 150 Q518 125 548 160 M468 150 Q475 95 510 88" stroke="#0f172a" stroke-width="10" fill="none" stroke-linecap="round"/>
      </svg>`)
    },
    {
      title: 'Alpine Summit',
      sub: 'Mountain Trail',
      desc: 'Crisp glacier peaks rising above emerald valleys and cloud seas.',
      url: svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 420">
        <defs><linearGradient id="g4" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#0f172a"/><stop offset="55%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#e0f2fe"/></linearGradient></defs>
        <rect width="600" height="420" fill="url(#g4)"/>
        <polygon points="40,420 220,120 400,420" fill="#1e293b"/>
        <polygon points="220,120 170,205 220,185 268,205" fill="#f8fafc"/>
        <polygon points="230,420 420,95 600,420" fill="#0f172a"/>
        <polygon points="420,95 365,190 420,170 472,190" fill="#ffffff"/>
        <rect y="340" width="600" height="80" fill="#065f46"/>
      </svg>`)
    },
    {
      title: 'Pacific Coastline',
      sub: 'Big Sur',
      desc: 'Turquoise coves meeting rugged cliffs along the open ocean.',
      url: svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 420">
        <defs><linearGradient id="g5" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#0284c7"/><stop offset="55%" stop-color="#22d3ee"/><stop offset="100%" stop-color="#0e7490"/></linearGradient></defs>
        <rect width="600" height="420" fill="url(#g5)"/>
        <path d="M0 190 Q160 155 280 250 Q350 310 210 420 L0 420Z" fill="#065f46"/>
        <path d="M0 245 Q130 225 220 310 L150 420 L0 420Z" fill="#d97706" opacity="0.55"/>
        <path d="M295 270 Q390 255 600 285" stroke="#ffffff" stroke-width="5" fill="none" opacity="0.65"/>
        <path d="M265 325 Q410 310 600 340" stroke="#ffffff" stroke-width="4" fill="none" opacity="0.45"/>
      </svg>`)
    }
  ];

  // =========================================================================
  // 2. STATE & PRESETS
  // =========================================================================
  const OUTRO_PRESETS = {
    goldLanterns: {
      name: 'Liquid Gold + Sky Lanterns (Video)',
      textFill: 'linear-gradient(120deg, #92400e, #f59e0b, #fef08a, #d97706, #fbbf24, #92400e)',
      bgStyle: 'lanterns',
      bgColor: '#050509',
      subColor: '#fde68a'
    },
    starrySilk: {
      name: 'Starry Night + Golden Silk (Video)',
      textFill: 'radial-gradient(circle at 20% 30%, #ffffff 0%, #38bdf8 8%, #0f172a 26%, #1e1b4b 55%, #f8fafc 60%, #090d16 78%)',
      bgStyle: 'silk',
      bgColor: '#f59e0b',
      subColor: '#1e293b'
    },
    neonAurora: {
      name: 'Neon Aurora + Starfield',
      textFill: 'linear-gradient(120deg, #38bdf8, #a855f7, #ec4899, #22d3ee, #818cf8)',
      bgStyle: 'stars',
      bgColor: '#070b19',
      subColor: '#e0f2fe'
    },
    emeraldPulse: {
      name: 'Emerald Liquid + Bokeh',
      textFill: 'linear-gradient(120deg, #065f46, #10b981, #a7f3d0, #059669, #34d399)',
      bgStyle: 'bokeh',
      bgColor: '#021510',
      subColor: '#a7f3d0'
    }
  };

  const PINNED_PALETTES = {
    sunset: {
      name: 'Sunset Orange (Video Exact)',
      bg: 'radial-gradient(circle at 18% 22%, #fb923c 0%, transparent 48%), radial-gradient(circle at 82% 72%, #ff2e00 0%, transparent 56%), radial-gradient(circle at 52% 48%, #f97316 0%, #ea580c 100%)',
      subColor: '#ffedd5'
    },
    indigo: {
      name: 'Midnight Indigo',
      bg: 'radial-gradient(circle at 20% 20%, #6366f1 0%, transparent 50%), radial-gradient(circle at 82% 78%, #7c3aed 0%, transparent 55%), linear-gradient(135deg, #1e1b4b, #312e81)',
      subColor: '#e0e7ff'
    },
    emerald: {
      name: 'Emerald Aurora',
      bg: 'radial-gradient(circle at 22% 24%, #34d399 0%, transparent 50%), radial-gradient(circle at 80% 75%, #0284c7 0%, transparent 55%), linear-gradient(135deg, #064e3b, #0f766e)',
      subColor: '#d1fae5'
    },
    rose: {
      name: 'Coral Rose',
      bg: 'radial-gradient(circle at 22% 20%, #fb7185 0%, transparent 50%), radial-gradient(circle at 82% 78%, #e11d48 0%, transparent 55%), linear-gradient(135deg, #9f1239, #f43f5e)',
      subColor: '#ffe4e6'
    }
  };

  const BENTO_PALETTES = {
    obsidian: {
      name: 'Obsidian Aurora',
      bg: 'radial-gradient(circle at 18% 18%, rgba(99,102,241,0.34), transparent 46%), radial-gradient(circle at 82% 84%, rgba(16,185,129,0.24), transparent 48%), #070b14',
      cardBg: 'rgba(15, 23, 42, 0.78)',
      border: 'rgba(148, 163, 184, 0.22)'
    },
    cyber: {
      name: 'Cyber Violet',
      bg: 'radial-gradient(circle at 20% 25%, rgba(168,85,247,0.38), transparent 48%), radial-gradient(circle at 80% 75%, rgba(14,165,233,0.30), transparent 50%), #09071a',
      cardBg: 'rgba(20, 16, 46, 0.80)',
      border: 'rgba(196, 181, 253, 0.24)'
    },
    emerald: {
      name: 'Emerald Carbon',
      bg: 'radial-gradient(circle at 24% 20%, rgba(16,185,129,0.34), transparent 46%), radial-gradient(circle at 80% 80%, rgba(6,182,212,0.26), transparent 50%), #041311',
      cardBg: 'rgba(6, 30, 26, 0.82)',
      border: 'rgba(110, 231, 183, 0.24)'
    },
    sunset: {
      name: 'Sunset Glass',
      bg: 'radial-gradient(circle at 20% 20%, rgba(249,115,22,0.38), transparent 48%), radial-gradient(circle at 82% 80%, rgba(244,63,94,0.32), transparent 50%), #180a10',
      cardBg: 'rgba(36, 16, 24, 0.80)',
      border: 'rgba(253, 186, 116, 0.24)'
    }
  };

  const state = {
    tab: 'reel',
    bento: {
      kicker: 'KAAKITHAM BENTO STUDIO',
      heading: 'Product Launch Snapshot',
      palette: 'obsidian',
      flipped: [false, false, false, false],
      cards: [
        { tag: 'PERFORMANCE', metric: '100%', frontSub: 'Client-Side Offline Engine', backTitle: 'Zero Cloud Latency', backBody: 'Every PDF, OCR, and slide render runs directly in browser memory with 0 bytes uploaded.', accent: '#6366f1' },
        { tag: 'SPEED', metric: '0.8s', frontSub: 'Instant Target-KB Fit', backTitle: 'Adaptive Binary Search', backBody: 'Hits strict 100 KB & 200 KB portal limits in 6 fast passes without stalling mobile RAM.', accent: '#10b981' },
        { tag: 'PRIVACY', metric: 'AES-256', frontSub: 'Deep XMP + Vault Lock', backTitle: 'Cryptographic Protection', backBody: 'Wipes hidden /Info + XMP streams and locks sensitive PDFs with Web Crypto PBKDF2.', accent: '#0ea5e9' },
        { tag: 'MOTION', metric: '8 Tools', frontSub: 'Cinema Deck Effects', backTitle: 'Keynote-Grade Slides', backBody: '3D Bento Flip, Pinned Zoom, Gears Morph, Split-Text Cutout, and Photo Reels built in.', accent: '#f59e0b' }
      ]
    },
    pinned: {
      headline1: "Let's have a",
      headline2: '30-min call',
      subtitle: "Let's create a presentation that turns your business goals into reality",
      palette: 'sunset',
      activeIdx: -1,
      cards: [
        { num: '01', title: 'Best Conversation', desc: 'Align quickly on your core story, audience, and key decision points before building slides.', bg: '#fde4d2', x: 16, y: 24, rot: -6 },
        { num: '02', title: 'Best Performance', desc: 'Smooth motion transitions and clear visual hierarchy keep every viewer focused on the message.', bg: '#d4f1d4', x: 84, y: 23, rot: 5 },
        { num: '03', title: 'Good Thinking', desc: 'Structure complex ideas into scannable, memorable takeaways that drive instant clarity.', bg: '#d6eefc', x: 17, y: 76, rot: 4 },
        { num: '04', title: 'Good Design', desc: 'Clean typography, balanced pastel contrast, and depth shadows elevate every single frame.', bg: '#f3d6f5', x: 83, y: 76, rot: -5 }
      ]
    }, // 'reel' | 'morph' | 'outro'
    reel: {
      title: 'California',
      captions: 'San Francisco  •  Oakland  •  Berkeley',
      accentColor: '#dc2626',
      maskColor: '#ffffff',
      speedSec: 18,
      direction: 'left', // 'left' | 'right'
      photos: DEMO_PHOTOS.map(p => p.url)
    },
    morph: {
      brand: 'Kaakitham',
      footerText: 'Tour.com',
      category: 'Outdoor',
      bgColor: '#27292d',
      viewMode: 'stack', // 'stack' | 'strip' | 'hero'
      activeIdx: 0,
      autoPlay: false,
      cards: DEMO_PHOTOS.map(p => ({ ...p }))
    },
    outro: {
      preset: 'goldLanterns',
      title: 'THANKS',
      subtitle: 'FOR WATCHING',
      fontSize: 185,
      speedSec: 6,
      customTextVideo: '',
      customBgVideo: ''
    },
    zoom: {
      hubTitle: 'Explore the Journey',
      hubSubtitle: 'Click any pin to zoom into its detail slide',
      bgColor: '#f3ebd8',
      accentColor: '#b45309',
      activePinIdx: -1,
      pins: [
        { x: 24, y: 38, title: 'Overview', sub: 'Chapter 01', desc: 'Start with the core challenge, context, and strategic goals behind the mission.', photoIdx: 0 },
        { x: 56, y: 30, title: 'Architecture', sub: 'Chapter 02', desc: 'How each modular system connects offline with zero latency and crisp UI.', photoIdx: 1 },
        { x: 76, y: 60, title: 'Results', sub: 'Chapter 03', desc: 'Verified impact metrics, live demo takeaways, and next milestones.', photoIdx: 2 }
      ]
    },
    gears: {
      palette: 'cyber', // 'cyber' | 'indigo' | 'emerald' | 'gold'
      activeStage: 0,
      autoPlay: false,
      stages: [
        { title: 'The Early Stage', desc: 'Identify the core problem, validate user friction, and sketch a clean local-first blueprint.' },
        { title: 'The Growth Stage', desc: 'Build fast modular components with tactile UI feedback and real offline performance.' },
        { title: 'The Mobile Shift', desc: 'Adapt every workflow for phones with touch gestures, bottom sheets, and smooth morph transitions.' },
        { title: 'The Smart Era', desc: 'Add intelligent automation, OCR extraction, and one-tap cross-tool handoffs.' }
      ]
    },
    cutout: {
      headline: 'PARIS',
      captionTitle: 'The City of Light',
      captionDesc: 'Iconic architecture, sunlit boulevards, and timeless design captured in one sweeping reveal.',
      maskColor: '#05070c',
      photoIdx: 0,
      customPhoto: '',
      opened: false
    }
  };

  let modalEl = null;

  // =========================================================================
  // 3. STYLES
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('kk-cin-styles')) return;
    const style = document.createElement('style');
    style.id = 'kk-cin-styles';
    style.textContent = `
      @keyframes kkReelScrollLeft {
        0%   { transform: translateX(0); }
        100% { transform: translateX(-50%); }
      }
      @keyframes kkReelScrollRight {
        0%   { transform: translateX(-50%); }
        100% { transform: translateX(0); }
      }
      @keyframes kkLiquidShift {
        0%   { background-position: 0% 50%; }
        50%  { background-position: 100% 50%; }
        100% { background-position: 0% 50%; }
      }
      @keyframes kkLanternRise {
        0%   { transform: translateY(115%) translateX(0px) scale(var(--ls, 1)); opacity: 0; }
        12%  { opacity: 0.92; }
        88%  { opacity: 0.85; }
        100% { transform: translateY(-25%) translateX(var(--lx, 18px)) scale(var(--ls, 1)); opacity: 0; }
      }
      @keyframes kkSilkWave {
        0%   { background-position: 0% 0%; }
        50%  { background-position: 100% 100%; }
        100% { background-position: 0% 0%; }
      }
      @keyframes kkStarTwinkle {
        0%, 100% { opacity: 0.25; transform: scale(0.8); }
        50%      { opacity: 1; transform: scale(1.25); }
      }

      /* Curved Reel */
      .kk-reel-track {
        display: flex; align-items: center; gap: 10px; height: 100%; width: max-content;
        will-change: transform;
      }
      .kk-reel-track.dir-left  { animation: kkReelScrollLeft  var(--kk-spd, 18s) linear infinite; }
      .kk-reel-track.dir-right { animation: kkReelScrollRight var(--kk-spd, 18s) linear infinite; }
      .kk-reel-stage:hover .kk-reel-track { animation-play-state: paused; }

      /* Morph Stack Transitions */
      .kk-morph-card {
        position: absolute; inset: 0; border-radius: 10px; overflow: hidden;
        box-shadow: 0 18px 38px rgba(0,0,0,0.45);
        border: 3px solid rgba(255,255,255,0.92);
        transition: transform 0.65s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.5s ease, z-index 0.2s;
        cursor: pointer;
      }
      .kk-morph-card img { width: 100%; height: 100%; object-fit: cover; display: block; }
      .kk-morph-strip-item {
        flex: 1; height: 100%; border-radius: 8px; overflow: hidden; cursor: pointer;
        position: relative; transition: flex 0.45s cubic-bezier(0.22,1,0.36,1), transform 0.3s ease;
        box-shadow: 0 10px 24px rgba(0,0,0,0.38);
      }
      .kk-morph-strip-item:hover { flex: 1.55; transform: translateY(-4px); }

      /* Modal Shell */
      #kk-cin-modal {
        position: fixed; inset: 0; z-index: 999992;
        background: rgba(15, 23, 42, 0.76); backdrop-filter: blur(6px);
        display: none; align-items: center; justify-content: center;
        padding: 16px; font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
      }
      #kk-cin-modal.open { display: flex; }
      .kk-cin-dialog {
        width: min(1160px, 97vw); max-height: 92vh;
        background: #ffffff; border-radius: 18px; overflow: hidden;
        box-shadow: 0 28px 80px rgba(2, 6, 23, 0.48);
        display: flex; flex-direction: column; color: #0f172a;
      }
      .kk-cin-head {
        display: flex; align-items: center; justify-content: space-between;
        padding: 14px 20px; background: linear-gradient(135deg, #0f172a, #1e1b4b);
        color: #f8fafc; gap: 10px; flex-wrap: wrap;
      }
      .kk-cin-title { font-size: 16px; font-weight: 800; display: flex; align-items: center; gap: 8px; }
      .kk-cin-tabs { display: flex; gap: 6px; background: rgba(255,255,255,0.1); padding: 4px; border-radius: 10px; flex-wrap: wrap; }
      .kk-cin-tab {
        border: none; background: transparent; color: #cbd5e1; padding: 7px 13px;
        border-radius: 7px; font-size: 12.5px; font-weight: 700; cursor: pointer;
        transition: all 0.15s ease;
      }
      .kk-cin-tab.active { background: #6366f1; color: #ffffff; box-shadow: 0 2px 10px rgba(99,102,241,0.45); }
      .kk-cin-close {
        border: none; background: rgba(255,255,255,0.12); color: #fff;
        width: 32px; height: 32px; border-radius: 8px; font-size: 18px; cursor: pointer;
      }
      .kk-cin-close:hover { background: #ef4444; }
      .kk-cin-body {
        display: grid; grid-template-columns: 345px 1fr; flex: 1; min-height: 0; overflow: hidden;
      }
      @media (max-width: 860px) {
        .kk-cin-body { grid-template-columns: 1fr; overflow-y: auto; }
      }
      .kk-cin-sidebar {
        padding: 16px; overflow-y: auto; border-right: 1px solid #e2e8f0;
        background: #f8fafc; display: flex; flex-direction: column; gap: 11px;
      }
      .kk-cin-preview-pane {
        padding: 18px; display: flex; flex-direction: column; align-items: center;
        justify-content: center; gap: 14px; background: #e2e8f0; overflow-y: auto;
      }
      .kk-cin-frame {
        width: 100%; max-width: 740px; aspect-ratio: 16 / 9;
        border-radius: 12px; overflow: hidden; position: relative;
        box-shadow: 0 18px 46px rgba(15, 23, 42, 0.30); background: #111827;
        container-type: inline-size;
      }
      .kk-cin-field { display: flex; flex-direction: column; gap: 5px; }
      .kk-cin-field label { font-size: 11.5px; font-weight: 700; color: #334155; display: flex; justify-content: space-between; }
      .kk-cin-field input[type="text"],
      .kk-cin-field textarea,
      .kk-cin-field select {
        width: 100%; box-sizing: border-box; padding: 7px 10px;
        border: 1px solid #cbd5e1; border-radius: 8px; font-size: 12.5px; background: #fff; color: #0f172a;
      }
      .kk-cin-field input[type="range"] { width: 100%; accent-color: #4f46e5; cursor: pointer; }
      .kk-cin-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .kk-cin-btn {
        border: none; border-radius: 9px; padding: 9px 14px; font-size: 12.5px;
        font-weight: 700; cursor: pointer; display: inline-flex; align-items: center;
        justify-content: center; gap: 6px; transition: transform 0.12s ease;
      }
      .kk-cin-btn:hover { transform: translateY(-1px); }
      .kk-cin-btn.primary { background: linear-gradient(135deg, #4f46e5, #2563eb); color: #fff; }
      .kk-cin-btn.success { background: linear-gradient(135deg, #16a34a, #15803d); color: #fff; }
      .kk-cin-btn.ghost   { background: #ffffff; color: #1e293b; border: 1px solid #cbd5e1; }
      .kk-cin-actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
      .kk-cin-tip {
        font-size: 11.5px; color: #475569; background: #eef2ff; border: 1px solid #c7d2fe;
        padding: 8px 10px; border-radius: 8px; line-height: 1.4;
      }
      .kk-cin-thumbs { display: flex; flex-wrap: wrap; gap: 6px; }
      .kk-cin-thumb {
        width: 52px; height: 36px; border-radius: 6px; overflow: hidden; position: relative;
        border: 1px solid #cbd5e1; background: #0f172a;
      }
      .kk-cin-thumb img { width: 100%; height: 100%; object-fit: cover; }
      .kk-cin-thumb button {
        position: absolute; top: 1px; right: 1px; border: none; background: rgba(239,68,68,0.9);
        color: #fff; width: 15px; height: 15px; border-radius: 50%; font-size: 10px; line-height: 1; cursor: pointer;
      }

      /* === v2 GROUPED MOTION EFFECTS & UPGRADED TEXT BOXES === */
      .kk-zoom-wrap {
        position: relative; width: 100%; height: 100%; overflow: hidden;
        font-family: 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif;
        background: var(--kkz-bg, #f3ebd8);
      }
      .kk-zoom-hub {
        position: absolute; inset: 0; transition: transform 0.65s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.45s ease;
        transform-origin: center center;
        background-image:
          radial-gradient(circle at 20% 30%, rgba(180,83,9,0.12), transparent 45%),
          radial-gradient(circle at 80% 70%, rgba(30,58,138,0.12), transparent 45%),
          linear-gradient(rgba(120,53,15,0.06) 1px, transparent 1px),
          linear-gradient(90deg, rgba(120,53,15,0.06) 1px, transparent 1px);
        background-size: 100% 100%, 100% 100%, 36px 36px, 36px 36px;
      }
      .kk-zoom-hub.zoomed { opacity: 0; pointer-events: none; }
      .kk-zoom-header {
        position: absolute; top: 5%; left: 4%; right: 4%; z-index: 3; pointer-events: none;
      }
      .kk-zoom-title { font-size: clamp(18px, 3.8cqw, 36px); font-weight: 800; color: #1e293b; letter-spacing: -0.02em; }
      .kk-zoom-sub { font-size: clamp(10px, 1.4cqw, 14px); color: #475569; margin-top: 2px; font-weight: 600; }
      .kk-zoom-pin {
        position: absolute; transform: translate(-50%, -50%);
        width: clamp(92px, 16cqw, 152px); padding: 4px; border-radius: 8px;
        background: #ffffff; border: 2px solid var(--kkz-acc, #b45309);
        box-shadow: 0 10px 24px rgba(15,23,42,0.22); cursor: pointer;
        transition: transform 0.22s cubic-bezier(0.22,1,0.36,1), box-shadow 0.2s ease;
        z-index: 5; text-align: left;
      }
      .kk-zoom-pin:hover { transform: translate(-50%, -54%) scale(1.06); box-shadow: 0 14px 30px rgba(15,23,42,0.32); }
      .kk-zoom-pin img { width: 100%; aspect-ratio: 16/9; object-fit: cover; border-radius: 4px; display: block; }
      .kk-zoom-pin-lbl {
        font-size: clamp(9px, 1.2cqw, 12px); font-weight: 800; color: #0f172a;
        padding: 3px 3px 1px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      .kk-zoom-detail {
        position: absolute; inset: 0; display: flex; flex-direction: column; justify-content: flex-end;
        padding: 6%; box-sizing: border-box; background: #0f172a; color: #f8fafc;
        opacity: 0; pointer-events: none; transform: scale(1.08);
        transition: opacity 0.4s ease, transform 0.55s cubic-bezier(0.22,1,0.36,1);
        z-index: 8;
      }
      .kk-zoom-detail.open { opacity: 1; pointer-events: auto; transform: scale(1); }
      .kk-zoom-detail-bg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0.72; }
      .kk-zoom-detail-scrim { position: absolute; inset: 0; background: linear-gradient(0deg, rgba(2,6,23,0.92) 0%, rgba(2,6,23,0.32) 55%, rgba(2,6,23,0.25) 100%); }
      .kk-zoom-detail-card { position: relative; z-index: 2; max-width: 72%; }
      .kk-zoom-badge { font-size: clamp(9px, 1.3cqw, 12px); font-weight: 800; text-transform: uppercase; letter-spacing: 0.1em; color: #fbbf24; }
      .kk-zoom-detail-title { font-size: clamp(20px, 4.4cqw, 42px); font-weight: 800; margin: 4px 0 8px; line-height: 1.08; }
      .kk-zoom-detail-desc { font-size: clamp(11px, 1.7cqw, 17px); line-height: 1.45; color: #e2e8f0; }
      .kk-zoom-back-pill {
        position: absolute; bottom: 6%; right: 5%; z-index: 3;
        padding: 8px 14px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.35);
        background: rgba(15,23,42,0.82); color: #fff; font-size: clamp(10px, 1.3cqw, 13px); font-weight: 700;
        cursor: pointer; backdrop-filter: blur(8px);
      }

      /* Kinetic Gears + Chamfered Glass HUD Card + Vertical Morph */
      .kk-gear-wrap {
        position: relative; width: 100%; height: 100%; overflow: hidden;
        display: grid; grid-template-columns: 44% 56%; align-items: center;
        padding: 5%; box-sizing: border-box;
        font-family: 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif;
        background: radial-gradient(circle at 22% 45%, var(--kkg-glow, rgba(14,165,233,0.28)), transparent 55%), #020817;
        color: #f8fafc;
      }
      .kk-gear-stage { position: relative; width: 100%; aspect-ratio: 1 / 1; max-height: 92%; margin: auto; }
      .kk-gear-svg {
        position: absolute; fill: var(--kkg-accent, #0ea5e9);
        filter: drop-shadow(0 0 14px var(--kkg-glow, rgba(14,165,233,0.55)));
        transition: transform 0.72s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .kk-gear-1 { width: 54%; left: 2%; top: 10%; }
      .kk-gear-2 { width: 38%; left: 48%; top: 34%; opacity: 0.92; }
      .kk-gear-3 { width: 28%; left: 30%; top: 56%; opacity: 0.85; }
      .kk-gear-hud-col { position: relative; display: flex; flex-direction: column; justify-content: center; gap: 12px; padding-left: 4%; height: 100%; }
      .kk-hud-viewport { position: relative; min-height: clamp(110px, 28cqw, 220px); overflow: hidden; }
      .kk-hud-card {
        position: absolute; inset: 0; display: flex; flex-direction: column; justify-content: center;
        padding: clamp(12px, 2.6cqw, 28px); box-sizing: border-box;
        background: rgba(15, 23, 42, 0.62); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
        border: 1.5px solid var(--kkg-accent, #38bdf8);
        box-shadow: inset 0 0 24px var(--kkg-glow, rgba(14,165,233,0.18)), 0 14px 36px rgba(0,0,0,0.45);
        clip-path: polygon(16px 0, 100% 0, 100% calc(100% - 16px), calc(100% - 16px) 100%, 0 100%, 0 16px);
        transition: transform 0.65s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.45s ease;
      }
      .kk-hud-card.above { transform: translateY(-108%); opacity: 0; pointer-events: none; }
      .kk-hud-card.active { transform: translateY(0%); opacity: 1; }
      .kk-hud-card.below { transform: translateY(108%); opacity: 0; pointer-events: none; }
      .kk-hud-step { font-size: clamp(9px, 1.2cqw, 12px); font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; color: var(--kkg-accent, #38bdf8); margin-bottom: 6px; }
      .kk-hud-title { font-size: clamp(16px, 3cqw, 30px); font-weight: 800; margin: 0 0 8px; color: #ffffff; line-height: 1.12; }
      .kk-hud-desc { font-size: clamp(10px, 1.5cqw, 15px); line-height: 1.48; color: #cbd5e1; margin: 0; }
      .kk-gear-controls { display: flex; align-items: center; gap: 8px; z-index: 4; }
      .kk-gear-nav {
        padding: 6px 12px; border-radius: 999px; border: 1px solid var(--kkg-accent, #38bdf8);
        background: rgba(15,23,42,0.75); color: #f8fafc; font-size: clamp(10px, 1.2cqw, 12px);
        font-weight: 700; cursor: pointer;
      }

      /* Split-Text Cutout Curtain Reveal ("PARIS / LOUVRE") */
      .kk-cutout-wrap {
        position: relative; width: 100%; height: 100%; overflow: hidden;
        background: #05070c; cursor: pointer;
        font-family: 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif;
      }
      .kk-cutout-bg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transition: transform 0.9s cubic-bezier(0.22,1,0.36,1); }
      .kk-cutout-wrap.opened .kk-cutout-bg { transform: scale(1.04); }
      .kk-cutout-half {
        position: absolute; left: 0; width: 100%; height: 50.2%; overflow: hidden; z-index: 4;
        transition: transform 0.8s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.65s ease;
      }
      .kk-cutout-half.top { top: 0; }
      .kk-cutout-half.bot { bottom: 0; }
      .kk-cutout-half svg { position: absolute; left: 0; width: 100%; height: 200%; display: block; }
      .kk-cutout-half.top svg { top: 0; }
      .kk-cutout-half.bot svg { bottom: 0; }
      .kk-cutout-wrap.opened .kk-cutout-half.top { transform: translateY(-102%); opacity: 0.92; }
      .kk-cutout-wrap.opened .kk-cutout-half.bot { transform: translateY(102%); opacity: 0.92; }
      .kk-cutout-caption {
        position: absolute; left: 0; right: 0; bottom: 0; z-index: 3;
        padding: 10% 5% 4.5% 5%;
        background: linear-gradient(0deg, rgba(2,6,23,0.88) 0%, transparent 100%);
        color: #ffffff; opacity: 0; transform: translateY(14px);
        transition: opacity 0.55s ease 0.25s, transform 0.55s cubic-bezier(0.22,1,0.36,1) 0.25s;
      }
      .kk-cutout-wrap.opened .kk-cutout-caption { opacity: 1; transform: translateY(0); }
      .kk-cutout-cap-title { font-size: clamp(16px, 3cqw, 30px); font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase; }
      .kk-cutout-cap-desc { font-size: clamp(10px, 1.45cqw, 15px); color: #e2e8f0; max-width: 65%; margin-top: 4px; line-height: 1.4; }
      .kk-cutout-hint {
        position: absolute; top: 10px; left: 50%; transform: translateX(-50%); z-index: 6;
        padding: 4px 12px; border-radius: 999px; background: rgba(15,23,42,0.72);
        color: #f8fafc; font-size: 11px; font-weight: 700; pointer-events: none;
        border: 1px solid rgba(255,255,255,0.22);
      }

      /* === Tool 7: Pinned Sticky-Note Slide Zoom (HMr7hbhiKGg) === */
      .kk-pz-stage {
        position: relative; width: 100%; height: 100%; overflow: hidden;
        font-family: 'Plus Jakarta Sans', 'Segoe UI', system-ui, sans-serif;
        user-select: none;
      }
      .kk-pz-world {
        position: absolute; inset: 0; width: 100%; height: 100%;
        transform-origin: 50% 50%;
        transition: transform 0.85s cubic-bezier(0.22, 1, 0.36, 1);
        will-change: transform;
      }
      .kk-pz-hub {
        position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%);
        text-align: center; width: 46%; z-index: 4; pointer-events: none;
        transition: opacity 0.45s ease;
      }
      .kk-pz-hub h2 {
        margin: 0; color: #ffffff; font-size: clamp(18px, 4.5cqi, 48px);
        font-weight: 900; line-height: 1.06; letter-spacing: -0.025em;
        text-shadow: 0 6px 24px rgba(124, 45, 18, 0.32);
      }
      .kk-pz-hub p {
        margin: 10px auto 0; max-width: 88%; font-size: clamp(9px, 1.35cqi, 14px);
        line-height: 1.4; font-weight: 500; opacity: 0.92;
      }
      .kk-pz-card {
        position: absolute; width: 25%; aspect-ratio: 1.08 / 1;
        background: #ffffff; border-radius: clamp(10px, 1.8cqi, 20px);
        padding: 16% 5% 5% 5%; box-sizing: border-box;
        box-shadow: 0 14px 32px rgba(15, 23, 42, 0.24), 0 3px 8px rgba(15, 23, 42, 0.12);
        cursor: pointer; z-index: 6;
        display: flex; flex-direction: column;
        transition: box-shadow 0.25s ease, filter 0.25s ease;
      }
      .kk-pz-card:hover {
        box-shadow: 0 20px 42px rgba(15, 23, 42, 0.34), 0 0 0 2px rgba(255, 255, 255, 0.85);
        z-index: 9;
      }
      .kk-pz-pin {
        position: absolute; left: 50%; top: -7%; transform: translateX(-50%);
        width: 19%; height: auto; pointer-events: none; z-index: 12;
        filter: drop-shadow(-4px 6px 4px rgba(15, 23, 42, 0.32));
      }
      .kk-pz-inner {
        flex: 1; border-radius: clamp(7px, 1.2cqi, 13px);
        padding: 9% 9% 8%; box-sizing: border-box;
        display: flex; flex-direction: column; justify-content: flex-start; gap: 4%;
        color: #1e293b; overflow: hidden;
      }
      .kk-pz-num {
        font-family: Georgia, 'Times New Roman', serif; font-style: italic;
        font-size: clamp(9px, 1.45cqi, 16px); font-weight: 700; color: #334155;
        line-height: 1;
      }
      .kk-pz-ctitle {
        font-size: clamp(10px, 1.5cqi, 16px); font-weight: 800; color: #0f172a;
        line-height: 1.15; letter-spacing: -0.015em;
      }
      .kk-pz-cdesc {
        font-size: clamp(7px, 0.95cqi, 10.5px); line-height: 1.38; color: #334155;
        font-weight: 500;
      }
      .kk-pz-hud {
        position: absolute; left: 50%; bottom: 12px; transform: translateX(-50%);
        z-index: 28; display: flex; align-items: center; gap: 6px;
        background: rgba(15, 23, 42, 0.78); backdrop-filter: blur(8px);
        padding: 5px 8px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.18);
      }
      .kk-pz-hud button {
        border: none; background: rgba(255,255,255,0.14); color: #ffffff;
        padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 700;
        cursor: pointer; transition: background 0.15s ease;
      }
      .kk-pz-hud button:hover { background: rgba(255,255,255,0.28); }
      .kk-pz-hud button.active { background: #f97316; color: #ffffff; }

      /* === Tool 8 (Original): 3D Bento Flip Deck === */
      .kk-bf-stage {
        position: relative; width: 100%; height: 100%; overflow: hidden;
        padding: 4.5% 5% 10%; box-sizing: border-box;
        display: flex; flex-direction: column; gap: 3.5%;
        font-family: 'Plus Jakarta Sans', 'Segoe UI', system-ui, sans-serif;
        color: #f8fafc; user-select: none;
      }
      .kk-bf-hdr { display: flex; flex-direction: column; gap: 2px; flex-shrink: 0; }
      .kk-bf-kicker {
        font-size: clamp(8px, 1.05cqi, 11px); font-weight: 800;
        letter-spacing: 0.16em; color: #818cf8; text-transform: uppercase;
      }
      .kk-bf-title {
        margin: 0; font-size: clamp(16px, 3cqi, 32px); font-weight: 900;
        letter-spacing: -0.025em; line-height: 1.1; color: #ffffff;
      }
      .kk-bf-grid {
        flex: 1; min-height: 0;
        display: grid; grid-template-columns: 1.18fr 0.82fr;
        grid-template-rows: 1fr 1fr; gap: 3%;
        perspective: 1200px;
      }
      .kk-bf-card {
        position: relative; width: 100%; height: 100%; cursor: pointer;
        transform-style: preserve-3d;
        transition: transform 0.72s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .kk-bf-card.is-flipped { transform: rotateY(180deg); }
      .kk-bf-face {
        position: absolute; inset: 0; border-radius: clamp(10px, 1.5cqi, 18px);
        padding: 6% 7%; box-sizing: border-box;
        backface-visibility: hidden; -webkit-backface-visibility: hidden;
        display: flex; flex-direction: column; justify-content: space-between;
        border: 1px solid rgba(148, 163, 184, 0.22);
        box-shadow: 0 12px 28px rgba(2, 6, 23, 0.35);
        overflow: hidden;
      }
      .kk-bf-face::before {
        content: ''; position: absolute; left: 0; top: 0; right: 0; height: 3px;
        background: var(--bf-accent, #6366f1);
      }
      .kk-bf-back {
        transform: rotateY(180deg);
        justify-content: flex-start; gap: 6%;
        box-shadow: 0 16px 36px rgba(2, 6, 23, 0.5), 0 0 0 1.5px var(--bf-accent, #6366f1);
      }
      .kk-bf-tag {
        display: inline-flex; align-items: center; gap: 5px;
        font-size: clamp(7px, 0.95cqi, 10px); font-weight: 800;
        letter-spacing: 0.12em; color: var(--bf-accent, #818cf8);
      }
      .kk-bf-metric {
        font-size: clamp(20px, 4.1cqi, 44px); font-weight: 900;
        letter-spacing: -0.03em; line-height: 1; color: #ffffff;
      }
      .kk-bf-sub {
        font-size: clamp(9px, 1.25cqi, 13px); font-weight: 600; color: #cbd5e1;
      }
      .kk-bf-hint {
        position: absolute; right: 10px; bottom: 8px;
        font-size: clamp(7px, 0.85cqi, 9.5px); font-weight: 700;
        color: rgba(203, 213, 225, 0.55);
      }
      .kk-bf-btitle {
        font-size: clamp(11px, 1.65cqi, 18px); font-weight: 800; color: #ffffff;
        line-height: 1.2;
      }
      .kk-bf-bbody {
        font-size: clamp(8.5px, 1.15cqi, 12.5px); line-height: 1.45; color: #cbd5e1;
      }
      .kk-bf-hud {
        position: absolute; left: 50%; bottom: 10px; transform: translateX(-50%);
        z-index: 28; display: flex; align-items: center; gap: 6px;
        background: rgba(15, 23, 42, 0.82); backdrop-filter: blur(8px);
        padding: 4px 8px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.16);
      }
      .kk-bf-hud button {
        border: none; background: rgba(255,255,255,0.12); color: #ffffff;
        padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 700;
        cursor: pointer; transition: background 0.15s ease;
      }
      .kk-bf-hud button:hover { background: rgba(255,255,255,0.26); }
      .kk-bf-hud button.active { background: #6366f1; }
    `;
    document.head.appendChild(style);
  }

  function esc(s) {
    return String(s || '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // =========================================================================
  // 4. TAB 1 BUILDER: CURVED PANORAMIC PHOTO REEL
  // =========================================================================
  function buildReelHtml() {
    const r = state.reel;
    const pics = r.photos.length ? r.photos : DEMO_PHOTOS.map(p => p.url);
    const items = pics.concat(pics).map(src =>
      `<div style="height:100%;aspect-ratio:1.38/1;flex-shrink:0;overflow:hidden;border-radius:4px;box-shadow:0 4px 12px rgba(0,0,0,0.2);">
         <img src="${src}" alt="Gallery photo" style="width:100%;height:100%;object-fit:cover;display:block;" />
       </div>`
    ).join('');

    return `
      <div class="kk-reel-stage" style="position:relative;width:100%;height:100%;overflow:hidden;background:${r.maskColor};
        container-type:inline-size;font-family:'Segoe UI',system-ui,sans-serif;user-select:none;">
        <!-- Gliding Panoramic Photo Strip -->
        <div style="position:absolute;inset:12% 0;overflow:hidden;">
          <div class="kk-reel-track dir-${r.direction}" style="--kk-spd:${r.speedSec}s;">
            ${items}
          </div>
        </div>
        <!-- Top Curved Oval Mask with Bold Accent Arc -->
        <svg viewBox="0 0 1000 180" preserveAspectRatio="none"
          style="position:absolute;top:-2px;left:0;width:100%;height:26%;z-index:10;pointer-events:none;">
          <path d="M0,0 L1000,0 L1000,82 Q500,178 0,82 Z" fill="${r.accentColor}"/>
          <path d="M0,0 L1000,0 L1000,66 Q500,160 0,66 Z" fill="${r.maskColor}"/>
        </svg>
        <!-- Top Display Title -->
        <div style="position:absolute;top:2.2%;left:0;right:0;z-index:12;text-align:center;pointer-events:none;">
          <div style="font-family:Georgia,'Brush Script MT',cursive,serif;font-style:italic;font-weight:900;
            font-size:clamp(22px, 5.2cqw, 46px);color:#1e293b;letter-spacing:1px;
            text-shadow:0 2px 0 rgba(255,255,255,0.8);">${esc(r.title)}</div>
        </div>
        <!-- Bottom Curved Oval Mask with Bold Accent Arc -->
        <svg viewBox="0 0 1000 180" preserveAspectRatio="none"
          style="position:absolute;bottom:-2px;left:0;width:100%;height:26%;z-index:10;pointer-events:none;">
          <path d="M0,180 L1000,180 L1000,98 Q500,2 0,98 Z" fill="${r.accentColor}"/>
          <path d="M0,180 L1000,180 L1000,114 Q500,20 0,114 Z" fill="${r.maskColor}"/>
        </svg>
        <!-- Bottom Captions -->
        <div style="position:absolute;bottom:3.2%;left:0;right:0;z-index:12;text-align:center;pointer-events:none;">
          <div style="font-family:Georgia,serif;font-style:italic;font-weight:600;
            font-size:clamp(11px, 1.85cqw, 16px);color:#334155;letter-spacing:1.2px;">${esc(r.captions)}</div>
        </div>
      </div>`;
  }

  // =========================================================================
  // 5. TAB 2 BUILDER: INTERACTIVE MORPH PHOTO STACK
  // =========================================================================
  function buildMorphHtml() {
    const m = state.morph;
    const cards = m.cards.length ? m.cards : DEMO_PHOTOS;
    const idx = ((m.activeIdx % cards.length) + cards.length) % cards.length;
    const active = cards[idx];

    if (m.viewMode === 'strip') {
      const stripHtml = cards.map((c, i) => `
        <div class="kk-morph-strip-item" data-morph-pick="${i}">
          <img src="${c.url}" alt="${esc(c.title)}" style="width:100%;height:100%;object-fit:cover;display:block;" />
          <div style="position:absolute;inset:auto 0 0 0;padding:12px 10px;background:linear-gradient(transparent,rgba(0,0,0,0.78));color:#fff;">
            <div style="font-size:clamp(10px,1.5cqw,14px);font-weight:800;">${esc(c.title)}</div>
          </div>
        </div>`).join('');

      return `
        <div class="kk-morph-stage" data-view="strip" style="position:relative;width:100%;height:100%;box-sizing:border-box;
          background:${m.bgColor};padding:9% 4.5% 9% 4.5%;display:flex;gap:12px;color:#fff;
          container-type:inline-size;font-family:'Segoe UI',system-ui,sans-serif;overflow:hidden;">
          <div style="position:absolute;top:3.5%;right:4.5%;font-size:clamp(11px,1.5cqw,14px);font-weight:700;opacity:0.8;">${esc(m.brand)}</div>
          ${stripHtml}
          <div style="position:absolute;bottom:2.5%;left:50%;transform:translateX(-50%);font-size:11px;opacity:0.75;pointer-events:none;">
            Click any photo to morph into Polaroid Stack
          </div>
        </div>`;
    }

    if (m.viewMode === 'hero') {
      return `
        <div class="kk-morph-stage" data-view="hero" style="position:relative;width:100%;height:100%;overflow:hidden;
          background:#0f172a;color:#fff;container-type:inline-size;font-family:'Segoe UI',system-ui,sans-serif;">
          <img src="${active.url}" alt="${esc(active.title)}" style="width:100%;height:100%;object-fit:cover;display:block;filter:brightness(0.86);" />
          <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;
            background:radial-gradient(circle,transparent 30%,rgba(0,0,0,0.48) 100%);">
            <div style="font-size:clamp(28px, 7.5cqw, 72px);font-weight:900;letter-spacing:2px;text-shadow:0 8px 28px rgba(0,0,0,0.5);">
              ${esc(m.footerText)}
            </div>
            <div style="margin-top:8px;font-size:clamp(12px, 2cqw, 18px);font-weight:600;opacity:0.92;">
              ${esc(active.title)} — ${esc(active.sub)}
            </div>
          </div>
          <button type="button" data-morph-mode="stack" style="position:absolute;bottom:14px;right:14px;border:none;border-radius:8px;
            padding:6px 12px;background:rgba(15,23,42,0.82);color:#fff;font-size:11.5px;font-weight:700;cursor:pointer;">
            ← Back to Stack
          </button>
        </div>`;
    }

    // Default: Editorial Polaroid Stack
    const angles = [0, -7, 8, -13, 12];
    const stackCardsHtml = cards.map((c, i) => {
      const rel = (i - idx + cards.length) % cards.length;
      const rot = angles[rel % angles.length];
      const tx = rel * 8;
      const ty = rel * 4;
      const sc = Math.max(0.84, 1 - rel * 0.04);
      const z = cards.length - rel + 2;
      const op = rel > 3 ? 0 : 1;
      return `
        <div class="kk-morph-card" data-morph-next="1"
          style="z-index:${z};opacity:${op};transform:translate(${tx}px,${ty}px) rotate(${rot}deg) scale(${sc});">
          <img src="${c.url}" alt="${esc(c.title)}" />
        </div>`;
    }).join('');

    return `
      <div class="kk-morph-stage" data-view="stack" style="position:relative;width:100%;height:100%;box-sizing:border-box;
        background:${m.bgColor};color:#f8fafc;overflow:hidden;container-type:inline-size;
        font-family:'Segoe UI',system-ui,sans-serif;padding:7% 7% 10% 7%;display:grid;grid-template-columns:1.05fr 0.95fr;align-items:center;gap:6%;">
        <!-- Top Brand -->
        <div style="position:absolute;top:4%;right:5%;font-size:clamp(11px,1.5cqw,14px);font-weight:700;opacity:0.78;">${esc(m.brand)}</div>
        <!-- Giant Bottom Watermark -->
        <div style="position:absolute;bottom:-6%;left:0;right:0;text-align:center;font-size:clamp(44px, 11cqw, 108px);
          font-weight:900;letter-spacing:3px;color:rgba(255,255,255,0.14);pointer-events:none;line-height:1;">
          ${esc(m.footerText)}
        </div>

        <!-- Left Editorial Copy -->
        <div style="position:relative;z-index:6;display:flex;flex-direction:column;gap:clamp(8px,1.6cqw,14px);">
          <div style="font-size:clamp(10px,1.4cqw,13px);font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:1.4px;">
            ${esc(m.category)} • 0${idx + 1} / 0${cards.length}
          </div>
          <div style="font-size:clamp(18px,3.2cqw,32px);font-weight:800;line-height:1.18;color:#ffffff;">
            ${esc(active.title)}
          </div>
          <div style="font-size:clamp(11px,1.5cqw,14px);line-height:1.55;color:#cbd5e1;max-width:92%;">
            ${esc(active.desc)}
          </div>
          <div style="display:flex;gap:8px;margin-top:6px;flex-wrap:wrap;">
            <button type="button" data-morph-prev="1" style="border:1px solid rgba(255,255,255,0.22);background:rgba(255,255,255,0.08);
              color:#fff;border-radius:8px;padding:6px 12px;font-size:11.5px;font-weight:700;cursor:pointer;">← Prev</button>
            <button type="button" data-morph-next="1" style="border:none;background:#3b82f6;
              color:#fff;border-radius:8px;padding:6px 14px;font-size:11.5px;font-weight:700;cursor:pointer;">Next Card →</button>
            <button type="button" data-morph-mode="strip" style="border:1px solid rgba(255,255,255,0.22);background:transparent;
              color:#cbd5e1;border-radius:8px;padding:6px 10px;font-size:11px;font-weight:600;cursor:pointer;">Strip</button>
            <button type="button" data-morph-mode="hero" style="border:1px solid rgba(255,255,255,0.22);background:transparent;
              color:#cbd5e1;border-radius:8px;padding:6px 10px;font-size:11px;font-weight:600;cursor:pointer;">Hero</button>
          </div>
        </div>

        <!-- Right Tilted Polaroid Stack -->
        <div style="position:relative;z-index:6;width:82%;aspect-ratio:3/4;max-height:82%;margin:0 auto;">
          ${stackCardsHtml}
        </div>
      </div>`;
  }

  function wireMorphInteractions(container, onUpdate) {
    container.querySelectorAll('[data-morph-next]').forEach(el => {
      el.addEventListener('click', e => {
        e.stopPropagation();
        state.morph.activeIdx = (state.morph.activeIdx + 1) % state.morph.cards.length;
        onUpdate();
      });
    });
    container.querySelectorAll('[data-morph-prev]').forEach(el => {
      el.addEventListener('click', e => {
        e.stopPropagation();
        state.morph.activeIdx = (state.morph.activeIdx - 1 + state.morph.cards.length) % state.morph.cards.length;
        onUpdate();
      });
    });
    container.querySelectorAll('[data-morph-pick]').forEach(el => {
      el.addEventListener('click', e => {
        e.stopPropagation();
        state.morph.activeIdx = +el.dataset.morphPick;
        state.morph.viewMode = 'stack';
        onUpdate();
      });
    });
    container.querySelectorAll('[data-morph-mode]').forEach(el => {
      el.addEventListener('click', e => {
        e.stopPropagation();
        state.morph.viewMode = el.dataset.morphMode;
        onUpdate();
      });
    });
  }

  // =========================================================================
  // 6. TAB 3 BUILDER: LIQUID-MOTION MASKED OUTRO ("THANKS")
  // =========================================================================
  function buildOutroParticles(style) {
    if (style === 'lanterns') {
      let out = '';
      for (let i = 0; i < 24; i++) {
        const left = (i * 4.3 + (i % 3) * 2.1) % 96;
        const dur = 5.5 + (i % 5) * 1.4;
        const del = -(i * 0.65);
        const sc = (0.55 + (i % 4) * 0.22).toFixed(2);
        const lx = ((i % 2 === 0 ? 1 : -1) * (10 + (i % 4) * 8)) + 'px';
        out += `<div style="position:absolute;left:${left}%;bottom:-14%;width:18px;height:24px;border-radius:6px 6px 3px 3px;
          background:radial-gradient(circle at 50% 65%,#fffbeb 0%,#fbbf24 45%,#ea580c 100%);
          box-shadow:0 0 18px rgba(251,146,60,0.85),0 0 6px rgba(254,240,138,0.9);
          --ls:${sc};--lx:${lx};animation:kkLanternRise ${dur}s linear ${del}s infinite;pointer-events:none;"></div>`;
      }
      return out;
    }
    if (style === 'silk') {
      return `<div style="position:absolute;inset:-20%;background:linear-gradient(135deg,#fef08a 0%,#f59e0b 28%,#fde047 50%,#d97706 75%,#fef9c3 100%);
        background-size:300% 300%;animation:kkSilkWave 7s ease-in-out infinite;opacity:0.95;pointer-events:none;"></div>`;
    }
    if (style === 'stars' || style === 'bokeh') {
      let out = '';
      const isBokeh = style === 'bokeh';
      for (let i = 0; i < 32; i++) {
        const x = (i * 19.7) % 98;
        const y = (i * 29.3) % 96;
        const sz = isBokeh ? (12 + (i % 5) * 8) : (2 + (i % 3) * 2);
        const dur = 2.2 + (i % 4) * 0.9;
        const del = -(i * 0.4);
        const col = isBokeh ? 'rgba(52,211,153,0.32)' : '#ffffff';
        out += `<div style="position:absolute;left:${x}%;top:${y}%;width:${sz}px;height:${sz}px;border-radius:50%;
          background:${col};box-shadow:0 0 ${isBokeh ? 16 : 6}px ${col};
          animation:kkStarTwinkle ${dur}s ease-in-out ${del}s infinite;pointer-events:none;"></div>`;
      }
      return out;
    }
    return '';
  }

  function buildOutroHtml() {
    const o = state.outro;
    const p = OUTRO_PRESETS[o.preset] || OUTRO_PRESETS.goldLanterns;

    const bgLayer = o.customBgVideo
      ? `<video src="${o.customBgVideo}" autoplay loop muted playsinline style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:1;"></video>`
      : `<div style="position:absolute;inset:0;z-index:1;overflow:hidden;">${buildOutroParticles(p.bgStyle)}</div>`;

    let textMarkup = '';
    if (o.customTextVideo) {
      // SVG Mask with live HTML5 Video inside the giant letters
      const maskId = 'kk-txt-mask-' + Math.random().toString(36).slice(2, 8);
      textMarkup = `
        <div style="position:relative;z-index:5;width:100%;height:100%;display:flex;align-items:center;justify-content:center;">
          <svg viewBox="0 0 1200 675" style="position:absolute;inset:0;width:100%;height:100%;z-index:6;pointer-events:none;">
            <defs>
              <mask id="${maskId}">
                <rect width="1200" height="675" fill="black"/>
                <text x="600" y="365" text-anchor="middle" fill="white" font-family="Impact,'Arial Black',sans-serif"
                  font-weight="900" font-size="${Math.round(o.fontSize * 1.15)}" letter-spacing="8">${esc(o.title)}</text>
              </mask>
            </defs>
            <foreignObject width="1200" height="675" mask="url(#${maskId})">
              <video xmlns="http://www.w3.org/1999/xhtml" src="${o.customTextVideo}" autoplay loop muted playsinline
                style="width:100%;height:100%;object-fit:cover;"></video>
            </foreignObject>
          </svg>
          <div style="position:absolute;bottom:23%;font-size:clamp(12px,2.3cqw,22px);font-weight:800;letter-spacing:5px;
            color:${p.subColor};text-transform:uppercase;z-index:8;text-shadow:0 2px 10px rgba(0,0,0,0.5);">${esc(o.subtitle)}</div>
        </div>`;
    } else {
      textMarkup = `
        <div style="position:relative;z-index:5;width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:0 4%;">
          <div style="font-family:Impact,'Arial Black','Segoe UI',sans-serif;font-weight:900;
            font-size:clamp(48px, ${Math.round(o.fontSize * 0.145)}cqw, ${o.fontSize}px);
            line-height:0.95;letter-spacing:6px;text-align:center;
            background:${p.textFill};background-size:260% 260%;
            -webkit-background-clip:text;background-clip:text;color:transparent;
            animation:kkLiquidShift ${o.speedSec}s ease-in-out infinite;
            filter:drop-shadow(0 10px 26px rgba(0,0,0,0.45));">${esc(o.title)}</div>
          <div style="margin-top:8px;font-size:clamp(12px,2.2cqw,22px);font-weight:800;letter-spacing:5px;
            color:${p.subColor};text-transform:uppercase;text-shadow:0 2px 10px rgba(0,0,0,0.35);">${esc(o.subtitle)}</div>
        </div>`;
    }

    return `
      <div class="kk-outro-stage" style="position:relative;width:100%;height:100%;overflow:hidden;
        background:${p.bgColor};container-type:inline-size;font-family:'Segoe UI',system-ui,sans-serif;user-select:none;">
        ${bgLayer}
        ${textMarkup}
      </div>`;
  }

  // =========================================================================
  // 7. SLIDE INSERTION (DUAL ENGINE: NATIVE PPT + UPLOADED PPTX WORKSPACE)
  // =========================================================================

  const GEAR_PALETTES = {
    cyber:   { accent: '#38bdf8', glow: 'rgba(56,189,248,0.35)' },
    indigo:  { accent: '#818cf8', glow: 'rgba(129,140,248,0.35)' },
    emerald: { accent: '#34d399', glow: 'rgba(52,211,153,0.35)' },
    gold:    { accent: '#fbbf24', glow: 'rgba(251,191,36,0.35)' }
  };

  function gearSvgPath() {
    const teeth = 10, rOut = 48, rIn = 37, cx = 50, cy = 50;
    let d = '';
    for (let i = 0; i < teeth; i++) {
      const a0 = (i / teeth) * Math.PI * 2;
      const a1 = ((i + 0.22) / teeth) * Math.PI * 2;
      const a2 = ((i + 0.5) / teeth) * Math.PI * 2;
      const a3 = ((i + 0.72) / teeth) * Math.PI * 2;
      const p = (r, a) => `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
      d += (i === 0 ? 'M' : 'L') + p(rIn, a0) + 'L' + p(rOut, a1) + 'L' + p(rOut, a2) + 'L' + p(rIn, a3);
    }
    return d + 'Z M50,34 A16,16 0 1,0 50,66 A16,16 0 1,0 50,34 Z';
  }

  function buildZoomHtml() {
    const z = state.zoom;
    const activePin = z.activePinIdx >= 0 ? z.pins[z.activePinIdx] : null;
    const activePhoto = activePin ? (DEMO_PHOTOS[activePin.photoIdx % DEMO_PHOTOS.length] || DEMO_PHOTOS[0]) : DEMO_PHOTOS[0];
    const origin = activePin ? `${activePin.x}% ${activePin.y}%` : '50% 50%';
    return `
      <div class="kk-zoom-wrap" style="--kkz-bg:${esc(z.bgColor)};--kkz-acc:${esc(z.accentColor)};">
        <div class="kk-zoom-hub ${activePin ? 'zoomed' : ''}" style="transform-origin:${origin};transform:${activePin ? 'scale(2.8)' : 'scale(1)'};">
          <div class="kk-zoom-header">
            <div class="kk-zoom-title">${esc(z.hubTitle)}</div>
            <div class="kk-zoom-sub">${esc(z.hubSubtitle)}</div>
          </div>
          ${z.pins.map((pin, idx) => {
            const ph = DEMO_PHOTOS[pin.photoIdx % DEMO_PHOTOS.length] || DEMO_PHOTOS[0];
            return `<button type="button" class="kk-zoom-pin" data-pin-idx="${idx}" style="left:${pin.x}%;top:${pin.y}%;">
              <img src="${ph.url}" alt="${esc(pin.title)}" />
              <div class="kk-zoom-pin-lbl">${esc(pin.title)}</div>
            </button>`;
          }).join('')}
        </div>
        <div class="kk-zoom-detail ${activePin ? 'open' : ''}">
          <img class="kk-zoom-detail-bg" src="${activePhoto.url}" alt="" />
          <div class="kk-zoom-detail-scrim"></div>
          <div class="kk-zoom-detail-card">
            <div class="kk-zoom-badge">${activePin ? esc(activePin.sub) : ''}</div>
            <div class="kk-zoom-detail-title">${activePin ? esc(activePin.title) : ''}</div>
            <div class="kk-zoom-detail-desc">${activePin ? esc(activePin.desc) : ''}</div>
          </div>
          <button type="button" class="kk-zoom-back-pill" data-zoom-back="1">← Back to Hub</button>
        </div>
      </div>`;
  }

  function wireZoomInteractions(container, onUpdate) {
    container.querySelectorAll('[data-pin-idx]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        state.zoom.activePinIdx = parseInt(btn.dataset.pinIdx, 10);
        onUpdate();
      });
    });
    const back = container.querySelector('[data-zoom-back]');
    if (back) back.addEventListener('click', (e) => {
      e.stopPropagation();
      state.zoom.activePinIdx = -1;
      onUpdate();
    });
  }

  function buildGearsHtml() {
    const g = state.gears;
    const pal = GEAR_PALETTES[g.palette] || GEAR_PALETTES.cyber;
    const step = g.activeStage % g.stages.length;
    const r1 = step * 54;
    const r2 = -step * 78;
    const r3 = step * 96;
    const gPath = gearSvgPath();
    return `
      <div class="kk-gear-wrap" style="--kkg-accent:${pal.accent};--kkg-glow:${pal.glow};">
        <div class="kk-gear-stage">
          <svg class="kk-gear-svg kk-gear-1" viewBox="0 0 100 100" style="transform:rotate(${r1}deg);"><path fill-rule="evenodd" d="${gPath}"/></svg>
          <svg class="kk-gear-svg kk-gear-2" viewBox="0 0 100 100" style="transform:rotate(${r2}deg);"><path fill-rule="evenodd" d="${gPath}"/></svg>
          <svg class="kk-gear-svg kk-gear-3" viewBox="0 0 100 100" style="transform:rotate(${r3}deg);"><path fill-rule="evenodd" d="${gPath}"/></svg>
        </div>
        <div class="kk-gear-hud-col">
          <div class="kk-hud-viewport">
            ${g.stages.map((st, idx) => {
              const cls = idx === step ? 'active' : (idx < step ? 'above' : 'below');
              return `<div class="kk-hud-card ${cls}">
                <div class="kk-hud-step">Stage 0${idx + 1} / 0${g.stages.length}</div>
                <h3 class="kk-hud-title">${esc(st.title)}</h3>
                <p class="kk-hud-desc">${esc(st.desc)}</p>
              </div>`;
            }).join('')}
          </div>
          <div class="kk-gear-controls">
            <button type="button" class="kk-gear-nav" data-gear-dir="-1">↑ Prev</button>
            <button type="button" class="kk-gear-nav" data-gear-dir="1">↓ Next Stage</button>
          </div>
        </div>
      </div>`;
  }

  function wireGearInteractions(container, onUpdate) {
    container.querySelectorAll('[data-gear-dir]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const dir = parseInt(btn.dataset.gearDir, 10);
        const n = state.gears.stages.length;
        state.gears.activeStage = (state.gears.activeStage + dir + n) % n;
        onUpdate();
      });
    });
  }

  function buildCutoutHtml() {
    const c = state.cutout;
    const bgUrl = c.customPhoto || (DEMO_PHOTOS[c.photoIdx % DEMO_PHOTOS.length] || DEMO_PHOTOS[0]).url;
    const maskId = 'kkCutMask_' + Math.random().toString(36).slice(2, 7);
    const word = (c.headline || 'PARIS').toUpperCase();
    const fSize = Math.max(120, Math.min(285, Math.round(1350 / Math.max(3, word.length))));
    const svgMarkup = `
      <svg viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice">
        <defs>
          <mask id="${maskId}">
            <rect width="1280" height="720" fill="#ffffff"/>
            <text x="640" y="380" text-anchor="middle" dominant-baseline="middle"
                  font-family="Plus Jakarta Sans, Impact, Arial Black, sans-serif"
                  font-weight="900" font-size="${fSize}" letter-spacing="8" fill="#000000">${esc(word)}</text>
          </mask>
        </defs>
        <rect width="1280" height="720" fill="${esc(c.maskColor)}" mask="url(#${maskId})"/>
      </svg>`;
    return `
      <div class="kk-cutout-wrap ${c.opened ? 'opened' : ''}" data-cutout-toggle="1">
        <img class="kk-cutout-bg" src="${bgUrl}" alt="${esc(c.captionTitle)}" />
        <div class="kk-cutout-half top">${svgMarkup.replace(maskId, maskId + 'T').replace(maskId, maskId + 'T')}</div>
        <div class="kk-cutout-half bot">${svgMarkup.replace(maskId, maskId + 'B').replace(maskId, maskId + 'B')}</div>
        <div class="kk-cutout-caption">
          <div class="kk-cutout-cap-title">${esc(c.captionTitle)}</div>
          <div class="kk-cutout-cap-desc">${esc(c.captionDesc)}</div>
        </div>
        <div class="kk-cutout-hint">${c.opened ? 'Tap to Close Curtain' : 'Tap to Open Curtain'}</div>
      </div>`;
  }

  function wireCutoutInteractions(container, onUpdate) {
    const wrap = container.querySelector('[data-cutout-toggle]');
    if (wrap) wrap.addEventListener('click', (e) => {
      e.stopPropagation();
      state.cutout.opened = !state.cutout.opened;
      onUpdate();
    });
  }

  function isVis(el) {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return r.width > 20 && r.height > 20 && getComputedStyle(el).visibility !== 'hidden';
  }

  function getActiveSlideTarget() {
    const pptRoot = document.getElementById('kkt-ppt-root');
    if (pptRoot && isVis(pptRoot)) {
      const inner = pptRoot.querySelector('.kkt-ppt-fit-box .kkt-ppt-fit-inner');
      if (inner) return { engine: 'pptx', el: inner, root: pptRoot };
    }
    const nativeSlides = Array.from(
      document.querySelectorAll('#pagesWrapper .doc-page.ppt-slide, #pagesWrapper .doc-page, .doc-page.ppt-slide')
    ).filter(isVis);
    if (nativeSlides.length) {
      if (typeof global.activePageIndex === 'number' && nativeSlides[global.activePageIndex]) {
        return { engine: 'native', el: nativeSlides[global.activePageIndex] };
      }
      const act = nativeSlides.find(el => el.classList.contains('active'));
      if (act) return { engine: 'native', el: act };
      const midY = window.innerHeight / 2;
      let best = nativeSlides[0], bestDist = Infinity;
      for (const s of nativeSlides) {
        const r = s.getBoundingClientRect();
        const dist = Math.abs((r.top + r.bottom) / 2 - midY);
        if (dist < bestDist) { bestDist = dist; best = s; }
      }
      return { engine: 'native', el: best };
    }
    return null;
  }

  function addSlideAndWait() {
    return new Promise(resolve => {
      const hit = getActiveSlideTarget();
      if (hit && hit.engine === 'pptx' && hit.root) {
        const btn = Array.from(hit.root.querySelectorAll('button'))
          .find(b => /^\+ Slide$/i.test((b.textContent || '').trim()));
        if (btn) btn.click();
        setTimeout(resolve, 260);
        return;
      }
      const addBtn = Array.from(document.querySelectorAll('button, [role="button"]')).find(b => {
        const txt = (b.textContent || '').trim();
        return (/^\+\s*(Add|New\s*Slide)$/i.test(txt) || /^New\s*Slide$/i.test(txt)) && isVis(b);
      });
      if (addBtn) {
        addBtn.click();
        setTimeout(() => {
          const all = Array.from(document.querySelectorAll('#pagesWrapper .doc-page')).filter(isVis);
          if (all.length) all[all.length - 1].scrollIntoView({ behavior: 'instant', block: 'center' });
          setTimeout(resolve, 140);
        }, 240);
      } else {
        setTimeout(resolve, 120);
      }
    });
  }

  function buildPushPinSvg() {
    return `<svg class="kk-pz-pin" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="kkPinTop" cx="35%" cy="30%" r="65%">
          <stop offset="0%" stop-color="#ff6b6b"/>
          <stop offset="55%" stop-color="#dc2626"/>
          <stop offset="100%" stop-color="#7f1d1d"/>
        </radialGradient>
        <linearGradient id="kkPinNeck" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#ef4444"/>
          <stop offset="100%" stop-color="#991b1b"/>
        </linearGradient>
      </defs>
      <path d="M29 44 L31 60 L34 44 Z" fill="#94a3b8"/>
      <ellipse cx="32" cy="40" rx="15" ry="7" fill="#991b1b"/>
      <path d="M23 22 L41 22 L38 39 L26 39 Z" fill="url(#kkPinNeck)"/>
      <circle cx="34" cy="18" r="14" fill="url(#kkPinTop)"/>
      <ellipse cx="30" cy="13" rx="5" ry="3" fill="#ffffff" opacity="0.45" transform="rotate(-20 30 13)"/>
    </svg>`;
  }

  function buildPinnedZoomHtml() {
    const p = state.pinned;
    const pal = PINNED_PALETTES[p.palette] || PINNED_PALETTES.sunset;
    const idx = p.activeIdx;

    let worldTransform = 'translate(0%, 0%) scale(1) rotate(0deg)';
    if (idx >= 0 && p.cards[idx]) {
      const c = p.cards[idx];
      const dx = 50 - c.x;
      const dy = 50 - c.y;
      const scale = 2.25;
      worldTransform = `scale(${scale}) rotate(${-c.rot}deg) translate(${dx}%, ${dy}%)`;
    }

    const cardsHtml = p.cards.map((c, i) => `
      <div class="kk-pz-card" data-pz-card="${i}" style="left:${c.x}%;top:${c.y}%;transform:translate(-50%,-50%) rotate(${c.rot}deg);">
        ${buildPushPinSvg()}
        <div class="kk-pz-inner" style="background:${esc(c.bg)};">
          <div class="kk-pz-num">${esc(c.num)}</div>
          <div class="kk-pz-ctitle">${esc(c.title)}</div>
          <div class="kk-pz-cdesc">${esc(c.desc)}</div>
        </div>
      </div>
    `).join('');

    const hubOpacity = idx >= 0 ? '0.18' : '1';
    const statusLbl = idx < 0 ? 'Overview' : `Card ${idx + 1} / ${p.cards.length}`;

    return `
      <div class="kk-pz-stage" style="background:${pal.bg};">
        <div class="kk-pz-world" style="transform:${worldTransform};">
          <div class="kk-pz-hub" style="opacity:${hubOpacity};">
            <h2>${esc(p.headline1)}<br>${esc(p.headline2)}</h2>
            <p style="color:${pal.subColor};">${esc(p.subtitle)}</p>
          </div>
          ${cardsHtml}
        </div>
        <div class="kk-pz-hud" data-html2canvas-ignore="true">
          <button type="button" data-pz-act="hub" class="${idx < 0 ? 'active' : ''}">🏠 Hub</button>
          <button type="button" data-pz-act="prev">←</button>
          <span style="color:#e2e8f0;font-size:11px;font-weight:700;padding:0 4px;">${statusLbl}</span>
          <button type="button" data-pz-act="next">→</button>
          <button type="button" data-pz-act="tour">▶ Auto-Tour</button>
        </div>
      </div>
    `;
  }

  let pinnedTourTimer = null;
  function stopPinnedTour() {
    if (pinnedTourTimer) { clearInterval(pinnedTourTimer); pinnedTourTimer = null; }
  }

  function applyPinnedCameraInPlace(rootEl) {
    if (!rootEl) return;
    const p = state.pinned;
    const idx = p.activeIdx;
    const world = rootEl.querySelector('.kk-pz-world');
    const hub = rootEl.querySelector('.kk-pz-hub');
    const hubBtn = rootEl.querySelector('[data-pz-act="hub"]');
    const statusEl = rootEl.querySelector('.kk-pz-hud span');
    if (world) {
      if (idx >= 0 && p.cards[idx]) {
        const c = p.cards[idx];
        const dx = 50 - c.x;
        const dy = 50 - c.y;
        world.style.transform = `scale(2.25) rotate(${-c.rot}deg) translate(${dx}%, ${dy}%)`;
      } else {
        world.style.transform = 'translate(0%, 0%) scale(1) rotate(0deg)';
      }
    }
    if (hub) hub.style.opacity = idx >= 0 ? '0.18' : '1';
    if (hubBtn) hubBtn.classList.toggle('active', idx < 0);
    if (statusEl) statusEl.textContent = idx < 0 ? 'Overview' : `Card ${idx + 1} / ${p.cards.length}`;
  }

  function wirePinnedInteractions(rootEl) {
    if (!rootEl) return;
    rootEl.querySelectorAll('[data-pz-card]').forEach(cardEl => {
      cardEl.addEventListener('click', e => {
        e.stopPropagation();
        stopPinnedTour();
        const i = Number(cardEl.dataset.pzCard);
        state.pinned.activeIdx = state.pinned.activeIdx === i ? -1 : i;
        applyPinnedCameraInPlace(rootEl);
      });
    });
    rootEl.querySelectorAll('[data-pz-act]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const act = btn.dataset.pzAct;
        const len = state.pinned.cards.length;
        if (act === 'hub') {
          stopPinnedTour();
          state.pinned.activeIdx = -1;
          applyPinnedCameraInPlace(rootEl);
        } else if (act === 'next') {
          stopPinnedTour();
          state.pinned.activeIdx = state.pinned.activeIdx >= len - 1 ? -1 : state.pinned.activeIdx + 1;
          applyPinnedCameraInPlace(rootEl);
        } else if (act === 'prev') {
          stopPinnedTour();
          state.pinned.activeIdx = state.pinned.activeIdx <= -1 ? len - 1 : state.pinned.activeIdx - 1;
          applyPinnedCameraInPlace(rootEl);
        } else if (act === 'tour') {
          if (pinnedTourTimer) {
            stopPinnedTour();
            btn.classList.remove('active');
            return;
          }
          btn.classList.add('active');
          state.pinned.activeIdx = 0;
          applyPinnedCameraInPlace(rootEl);
          pinnedTourTimer = setInterval(() => {
            if (!document.body.contains(rootEl)) { stopPinnedTour(); return; }
            state.pinned.activeIdx = state.pinned.activeIdx >= len - 1 ? -1 : state.pinned.activeIdx + 1;
            applyPinnedCameraInPlace(rootEl);
          }, 1900);
        }
      });
    });
  }

  function buildBentoHtml() {
    const b = state.bento;
    const pal = BENTO_PALETTES[b.palette] || BENTO_PALETTES.obsidian;
    const cardsHtml = b.cards.map((c, i) => `
      <div class="kk-bf-card ${b.flipped[i] ? 'is-flipped' : ''}" data-bf-card="${i}" style="--bf-accent:${esc(c.accent)};">
        <div class="kk-bf-face kk-bf-front" style="background:${pal.cardBg};border-color:${pal.border};">
          <div class="kk-bf-tag">● ${esc(c.tag)}</div>
          <div>
            <div class="kk-bf-metric">${esc(c.metric)}</div>
            <div class="kk-bf-sub">${esc(c.frontSub)}</div>
          </div>
          <span class="kk-bf-hint" data-html2canvas-ignore="true">Click to flip ↻</span>
        </div>
        <div class="kk-bf-face kk-bf-back" style="background:${pal.cardBg};">
          <div class="kk-bf-tag">✦ ${esc(c.tag)} · DETAILS</div>
          <div class="kk-bf-btitle">${esc(c.backTitle)}</div>
          <div class="kk-bf-bbody">${esc(c.backBody)}</div>
          <span class="kk-bf-hint" data-html2canvas-ignore="true">Flip back ↺</span>
        </div>
      </div>
    `).join('');

    return `
      <div class="kk-bf-stage" style="background:${pal.bg};">
        <div class="kk-bf-hdr">
          <div class="kk-bf-kicker">${esc(b.kicker)}</div>
          <h2 class="kk-bf-title">${esc(b.heading)}</h2>
        </div>
        <div class="kk-bf-grid">${cardsHtml}</div>
        <div class="kk-bf-hud" data-html2canvas-ignore="true">
          <button type="button" data-bf-act="flipall">✨ Domino Flip</button>
          <button type="button" data-bf-act="cycle">▶ Auto-Cycle</button>
          <button type="button" data-bf-act="reset">↺ Reset</button>
        </div>
      </div>
    `;
  }

  let bentoCycleTimer = null;
  function stopBentoCycle() {
    if (bentoCycleTimer) { clearInterval(bentoCycleTimer); bentoCycleTimer = null; }
  }

  function syncBentoDomInPlace(rootEl) {
    if (!rootEl) return;
    rootEl.querySelectorAll('[data-bf-card]').forEach(el => {
      const i = Number(el.dataset.bfCard);
      el.classList.toggle('is-flipped', !!state.bento.flipped[i]);
    });
  }

  function wireBentoInteractions(rootEl) {
    if (!rootEl) return;
    rootEl.querySelectorAll('[data-bf-card]').forEach(cardEl => {
      cardEl.addEventListener('click', e => {
        e.stopPropagation();
        stopBentoCycle();
        const i = Number(cardEl.dataset.bfCard);
        state.bento.flipped[i] = !state.bento.flipped[i];
        syncBentoDomInPlace(rootEl);
      });
    });
    rootEl.querySelectorAll('[data-bf-act]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const act = btn.dataset.bfAct;
        if (act === 'reset') {
          stopBentoCycle();
          state.bento.flipped = [false, false, false, false];
          syncBentoDomInPlace(rootEl);
        } else if (act === 'flipall') {
          stopBentoCycle();
          const target = !state.bento.flipped.every(Boolean);
          [0, 1, 2, 3].forEach(i => {
            setTimeout(() => {
              state.bento.flipped[i] = target;
              syncBentoDomInPlace(rootEl);
            }, i * 120);
          });
        } else if (act === 'cycle') {
          if (bentoCycleTimer) {
            stopBentoCycle();
            btn.classList.remove('active');
            return;
          }
          btn.classList.add('active');
          let step = 0;
          const runStep = () => {
            if (!document.body.contains(rootEl)) { stopBentoCycle(); return; }
            state.bento.flipped = [0, 1, 2, 3].map(i => i === (step % 4));
            syncBentoDomInPlace(rootEl);
            step++;
          };
          runStep();
          bentoCycleTimer = setInterval(runStep, 1800);
        }
      });
    });
  }

  function mountOnSlide(targetEl, mode) {
    if (!targetEl) {
      alert('Open a PPT slide first (in Kaakitham PPT workspace) to insert this effect.');
      return;
    }
    const existing = targetEl.querySelector('.kk-fx-layer');
    if (existing) existing.remove();
    if (getComputedStyle(targetEl).position === 'static') targetEl.style.position = 'relative';

    const wrap = document.createElement('div');
    wrap.className = 'kk-fx-layer';
    wrap.dataset.kkCinType = mode;
    wrap.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:25;overflow:hidden;pointer-events:auto;container-type:inline-size;';

    function paintMounted() {
      const bodyHtml = mode === 'bento'
        ? buildBentoHtml()
        : mode === 'pinned'
        ? buildPinnedZoomHtml()
        : mode === 'zoom'
        ? buildZoomHtml()
        : mode === 'gears'
          ? buildGearsHtml()
          : mode === 'cutout'
            ? buildCutoutHtml()
            : mode === 'reel'
              ? buildReelHtml()
              : mode === 'morph'
                ? buildMorphHtml()
                : buildOutroHtml();

      wrap.innerHTML = bodyHtml + `
        <div class="kk-fx-slide-bar" data-html2canvas-ignore="true" style="position:absolute;top:8px;right:8px;z-index:35;display:flex;gap:5px;background:rgba(15,23,42,.82);padding:4px 7px;border-radius:8px;">
          <button type="button" data-act="edit" style="border:none;border-radius:5px;padding:4px 8px;font-size:11px;font-weight:700;color:#fff;background:#4f46e5;cursor:pointer;">Edit Cinema Trick</button>
          <button type="button" data-act="remove" style="border:none;border-radius:5px;padding:4px 8px;font-size:11px;font-weight:700;color:#fff;background:#ef4444;cursor:pointer;">×</button>
        </div>`;

      if (mode === 'morph') wireMorphInteractions(wrap, paintMounted);
      else if (mode === 'zoom') wireZoomInteractions(wrap, paintMounted);
      else if (mode === 'gears') wireGearInteractions(wrap, paintMounted);
      else if (mode === 'cutout') wireCutoutInteractions(wrap, paintMounted);
      else if (mode === 'pinned') wirePinnedInteractions(wrap, paintMounted);
      else if (mode === 'bento') wireBentoInteractions(wrap);
      wrap.querySelector('[data-act="edit"]').addEventListener('click', e => { e.stopPropagation(); openModal(mode); });
      wrap.querySelector('[data-act="remove"]').addEventListener('click', e => { e.stopPropagation(); wrap.remove(); });
    }

    paintMounted();
    targetEl.appendChild(wrap);
  }

  async function insertCurrent(onNewSlide) {
    if (onNewSlide) await addSlideAndWait();
    const hit = getActiveSlideTarget();
    mountOnSlide(hit ? hit.el : null, state.tab);
    closeModal();
  }

  // =========================================================================
  // 8. MODAL UI & SIDEBAR CONTROLS
  // =========================================================================
  function renderSidebar() {
    const sb = modalEl.querySelector('.kk-cin-sidebar');
    if (state.tab === 'bento') {
      const b = state.bento;
      sb.innerHTML = `
        <div class="kk-cin-card">
          <h4>🧊 3D Bento Flip Deck (Original)</h4>
          <div class="kk-cin-field"><label>Kicker Label</label><input id="kkbfK" value="${esc(b.kicker)}"></div>
          <div class="kk-cin-field"><label>Slide Heading</label><input id="kkbfH" value="${esc(b.heading)}"></div>
          <div class="kk-cin-field"><label>Theme Palette</label>
            <select id="kkbfPal">
              ${Object.entries(BENTO_PALETTES).map(([k, v]) => `<option value="${k}" ${b.palette === k ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}
            </select>
          </div>
        </div>
        ${b.cards.map((c, i) => `
          <div class="kk-cin-card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;">
              <h4 style="margin:0;">Bento Card ${i + 1}</h4>
              <div style="display:flex;gap:6px;align-items:center;">
                <input type="color" data-bf-acc="${i}" value="${esc(c.accent)}" style="width:26px;height:22px;padding:0;border:none;cursor:pointer;" title="Accent Color">
                <button type="button" class="kk-cin-btn" data-bf-flip="${i}" style="padding:3px 8px;font-size:11px;">Flip ↻</button>
              </div>
            </div>
            <div class="kk-cin-field"><input data-bf-m="${i}" value="${esc(c.metric)}" placeholder="Hero Metric (e.g. 100%)"></div>
            <div class="kk-cin-field"><input data-bf-s="${i}" value="${esc(c.frontSub)}" placeholder="Front Subtitle"></div>
            <div class="kk-cin-field"><input data-bf-bt="${i}" value="${esc(c.backTitle)}" placeholder="Back Deep-Dive Title"></div>
            <div class="kk-cin-field"><textarea rows="2" data-bf-bb="${i}">${esc(c.backBody)}</textarea></div>
          </div>
        `).join('')}
      `;
      sb.querySelector('#kkbfK').oninput = e => { b.kicker = e.target.value; renderPreview(); };
      sb.querySelector('#kkbfH').oninput = e => { b.heading = e.target.value; renderPreview(); };
      sb.querySelector('#kkbfPal').onchange = e => { b.palette = e.target.value; renderPreview(); };
      sb.querySelectorAll('[data-bf-m]').forEach(el => { el.oninput = () => { b.cards[+el.dataset.bfM].metric = el.value; renderPreview(); }; });
      sb.querySelectorAll('[data-bf-s]').forEach(el => { el.oninput = () => { b.cards[+el.dataset.bfS].frontSub = el.value; renderPreview(); }; });
      sb.querySelectorAll('[data-bf-bt]').forEach(el => { el.oninput = () => { b.cards[+el.dataset.bfBt].backTitle = el.value; renderPreview(); }; });
      sb.querySelectorAll('[data-bf-bb]').forEach(el => { el.oninput = () => { b.cards[+el.dataset.bfBb].backBody = el.value; renderPreview(); }; });
      sb.querySelectorAll('[data-bf-acc]').forEach(el => { el.oninput = () => { b.cards[+el.dataset.bfAcc].accent = el.value; renderPreview(); }; });
      sb.querySelectorAll('[data-bf-flip]').forEach(el => { el.onclick = () => { stopBentoCycle(); const idx = +el.dataset.bfFlip; b.flipped[idx] = !b.flipped[idx]; syncBentoDomInPlace(modalEl.querySelector('.kk-cin-frame')); }; });
      return;
    }
    if (state.tab === 'pinned') {
      const p = state.pinned;
      sb.innerHTML = `
        <div class="kk-cin-card">
          <h4>📌 Pinned Slide Zoom (Hub + 4 Cards)</h4>
          <div class="kk-cin-field"><label>Hub Headline Line 1</label><input id="kkpzH1" value="${esc(p.headline1)}"></div>
          <div class="kk-cin-field"><label>Hub Headline Line 2</label><input id="kkpzH2" value="${esc(p.headline2)}"></div>
          <div class="kk-cin-field"><label>Subtitle</label><input id="kkpzSub" value="${esc(p.subtitle)}"></div>
          <div class="kk-cin-field"><label>Background Gradient</label>
            <select id="kkpzPal">
              ${Object.entries(PINNED_PALETTES).map(([k, v]) => `<option value="${k}" ${p.palette === k ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}
            </select>
          </div>
        </div>
        ${p.cards.map((c, i) => `
          <div class="kk-cin-card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;">
              <h4 style="margin:0;">Card ${esc(c.num)}</h4>
              <div style="display:flex;gap:6px;align-items:center;">
                <input type="color" data-pz-bg="${i}" value="${esc(c.bg)}" style="width:26px;height:22px;padding:0;border:none;cursor:pointer;" title="Card Tint">
                <button type="button" class="kk-cin-btn" data-pz-focus="${i}" style="padding:3px 8px;font-size:11px;">Zoom</button>
              </div>
            </div>
            <div class="kk-cin-field"><input data-pz-t="${i}" value="${esc(c.title)}" placeholder="Card Title"></div>
            <div class="kk-cin-field"><textarea rows="2" data-pz-d="${i}">${esc(c.desc)}</textarea></div>
          </div>
        `).join('')}
      `;
      sb.querySelector('#kkpzH1').oninput = e => { p.headline1 = e.target.value; renderPreview(); };
      sb.querySelector('#kkpzH2').oninput = e => { p.headline2 = e.target.value; renderPreview(); };
      sb.querySelector('#kkpzSub').oninput = e => { p.subtitle = e.target.value; renderPreview(); };
      sb.querySelector('#kkpzPal').onchange = e => { p.palette = e.target.value; renderPreview(); };
      sb.querySelectorAll('[data-pz-t]').forEach(el => { el.oninput = () => { p.cards[+el.dataset.pzT].title = el.value; renderPreview(); }; });
      sb.querySelectorAll('[data-pz-d]').forEach(el => { el.oninput = () => { p.cards[+el.dataset.pzD].desc = el.value; renderPreview(); }; });
      sb.querySelectorAll('[data-pz-bg]').forEach(el => { el.oninput = () => { p.cards[+el.dataset.pzBg].bg = el.value; renderPreview(); }; });
      sb.querySelectorAll('[data-pz-focus]').forEach(el => { el.onclick = () => { stopPinnedTour(); p.activeIdx = +el.dataset.pzFocus; applyPinnedCameraInPlace(modalEl.querySelector('.kk-cin-frame')); }; });
      return;
    }
    if (state.tab === 'zoom') {
      sb.innerHTML = `
        <div class="kk-cin-group"><label>Hub Title</label><input class="kk-cin-input" id="kkzTitle" value="${esc(state.zoom.hubTitle)}" /></div>
        <div class="kk-cin-group"><label>Subtitle</label><input class="kk-cin-input" id="kkzSub" value="${esc(state.zoom.hubSubtitle)}" /></div>
        <div class="kk-cin-group"><label>Map Background / Accent</label>
          <div style="display:flex;gap:8px;">
            <input type="color" id="kkzBg" value="${esc(state.zoom.bgColor)}" style="flex:1;height:34px;border:none;background:none;cursor:pointer;" />
            <input type="color" id="kkzAcc" value="${esc(state.zoom.accentColor)}" style="flex:1;height:34px;border:none;background:none;cursor:pointer;" />
          </div>
        </div>
        <div class="kk-cin-group"><label>Hotspot Pins (${state.zoom.pins.length})</label>
          ${state.zoom.pins.map((p, i) => `<div style="display:flex;gap:4px;margin-bottom:6px;">
            <input class="kk-cin-input" data-pin-title="${i}" value="${esc(p.title)}" placeholder="Pin title" />
            <button type="button" class="kk-cin-btn" data-pin-focus="${i}" style="padding:4px 8px;">Zoom</button>
          </div>`).join('')}
        </div>`;
      sb.querySelector('#kkzTitle').oninput = e => { state.zoom.hubTitle = e.target.value; renderPreview(); };
      sb.querySelector('#kkzSub').oninput = e => { state.zoom.hubSubtitle = e.target.value; renderPreview(); };
      sb.querySelector('#kkzBg').oninput = e => { state.zoom.bgColor = e.target.value; renderPreview(); };
      sb.querySelector('#kkzAcc').oninput = e => { state.zoom.accentColor = e.target.value; renderPreview(); };
      sb.querySelectorAll('[data-pin-title]').forEach(el => {
        el.oninput = () => { state.zoom.pins[+el.dataset.pinTitle].title = el.value; renderPreview(); };
      });
      sb.querySelectorAll('[data-pin-focus]').forEach(el => {
        el.onclick = () => { state.zoom.activePinIdx = +el.dataset.pinFocus; renderPreview(); };
      });
      return;
    }
    if (state.tab === 'gears') {
      sb.innerHTML = `
        <div class="kk-cin-group"><label>Glow Palette</label>
          <select class="kk-cin-input" id="kkgPal">
            ${Object.keys(GEAR_PALETTES).map(k => `<option value="${k}" ${k === state.gears.palette ? 'selected' : ''}>${k.toUpperCase()}</option>`).join('')}
          </select>
        </div>
        <div class="kk-cin-group"><label>Stages (Vertical HUD Morph)</label>
          ${state.gears.stages.map((st, i) => `<div style="margin-bottom:8px;">
            <input class="kk-cin-input" data-gst-t="${i}" value="${esc(st.title)}" style="margin-bottom:4px;" />
            <input class="kk-cin-input" data-gst-d="${i}" value="${esc(st.desc)}" style="font-size:11px;opacity:.85;" />
          </div>`).join('')}
        </div>`;
      sb.querySelector('#kkgPal').onchange = e => { state.gears.palette = e.target.value; renderPreview(); };
      sb.querySelectorAll('[data-gst-t]').forEach(el => {
        el.oninput = () => { state.gears.stages[+el.dataset.gstT].title = el.value; renderPreview(); };
      });
      sb.querySelectorAll('[data-gst-d]').forEach(el => {
        el.oninput = () => { state.gears.stages[+el.dataset.gstD].desc = el.value; renderPreview(); };
      });
      return;
    }
    if (state.tab === 'cutout') {
      sb.innerHTML = `
        <div class="kk-cin-group"><label>Giant Cutout Word</label><input class="kk-cin-input" id="kkcWord" value="${esc(state.cutout.headline)}" maxlength="12" /></div>
        <div class="kk-cin-group"><label>Reveal Caption Title</label><input class="kk-cin-input" id="kkcCapT" value="${esc(state.cutout.captionTitle)}" /></div>
        <div class="kk-cin-group"><label>Caption Description</label><textarea class="kk-cin-input" id="kkcCapD" rows="2">${esc(state.cutout.captionDesc)}</textarea></div>
        <div class="kk-cin-group"><label>Stencil Curtain Color</label><input type="color" id="kkcMask" value="${esc(state.cutout.maskColor)}" style="width:100%;height:34px;border:none;background:none;cursor:pointer;" /></div>
        <div class="kk-cin-group"><label>Upload Custom Photo</label><input type="file" id="kkcPhoto" accept="image/*" style="font-size:11px;color:#cbd5e1;" /></div>
        <div class="kk-cin-group"><button type="button" class="kk-cin-btn primary" id="kkcToggle" style="width:100%;">${state.cutout.opened ? 'Close Split Curtain' : 'Preview Split Reveal'}</button></div>`;
      sb.querySelector('#kkcWord').oninput = e => { state.cutout.headline = e.target.value; renderPreview(); };
      sb.querySelector('#kkcCapT').oninput = e => { state.cutout.captionTitle = e.target.value; renderPreview(); };
      sb.querySelector('#kkcCapD').oninput = e => { state.cutout.captionDesc = e.target.value; renderPreview(); };
      sb.querySelector('#kkcMask').oninput = e => { state.cutout.maskColor = e.target.value; renderPreview(); };
      sb.querySelector('#kkcPhoto').onchange = e => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        const r = new FileReader();
        r.onload = () => { state.cutout.customPhoto = r.result; renderPreview(); };
        r.readAsDataURL(f);
      };
      sb.querySelector('#kkcToggle').onclick = () => { state.cutout.opened = !state.cutout.opened; renderSidebar(); renderPreview(); };
      return;
    }

    if (state.tab === 'reel') {
      const r = state.reel;
      const thumbs = r.photos.map((src, i) => `
        <div class="kk-cin-thumb">
          <img src="${src}" alt="Photo ${i + 1}" />
          <button type="button" data-del-pic="${i}" title="Remove">×</button>
        </div>`).join('');

      sb.innerHTML = `
        <div class="kk-cin-tip">
          <strong>Curved Photo Reel:</strong> Upload multiple photos to turn a cluttered photo slide into a smooth curved panoramic gallery. Hover preview to pause.
        </div>
        <div class="kk-cin-field">
          <label>Top Display Title</label>
          <input type="text" id="kkr-title" value="${esc(r.title)}" />
        </div>
        <div class="kk-cin-field">
          <label>Bottom Captions</label>
          <input type="text" id="kkr-cap" value="${esc(r.captions)}" />
        </div>
        <div class="kk-cin-row">
          <div class="kk-cin-field">
            <label>Curve Border Color</label>
            <input type="color" id="kkr-accent" value="${r.accentColor}" style="width:100%;height:32px;border:none;cursor:pointer;" />
          </div>
          <div class="kk-cin-field">
            <label>Mask Fill Color</label>
            <input type="color" id="kkr-mask" value="${r.maskColor}" style="width:100%;height:32px;border:none;cursor:pointer;" />
          </div>
        </div>
        <div class="kk-cin-row">
          <div class="kk-cin-field">
            <label>Scroll Speed <span id="kkr-spd-val">${r.speedSec}s</span></label>
            <input type="range" id="kkr-spd" min="6" max="36" value="${r.speedSec}" />
          </div>
          <div class="kk-cin-field">
            <label>Direction</label>
            <select id="kkr-dir">
              <option value="left" ${r.direction === 'left' ? 'selected' : ''}>Glide Left</option>
              <option value="right" ${r.direction === 'right' ? 'selected' : ''}>Glide Right</option>
            </select>
          </div>
        </div>
        <div class="kk-cin-field">
          <label>Add Your Photos (${r.photos.length} loaded)</label>
          <input type="file" id="kkr-files" accept="image/*" multiple style="font-size:11.5px;" />
          <div class="kk-cin-thumbs" style="margin-top:6px;">${thumbs}</div>
          <button type="button" class="kk-cin-btn ghost" id="kkr-reset" style="margin-top:6px;padding:6px 10px;font-size:11.5px;">Reset Demo Photos</button>
        </div>
      `;

      sb.querySelector('#kkr-title').oninput = e => { r.title = e.target.value; renderPreview(); };
      sb.querySelector('#kkr-cap').oninput = e => { r.captions = e.target.value; renderPreview(); };
      sb.querySelector('#kkr-accent').oninput = e => { r.accentColor = e.target.value; renderPreview(); };
      sb.querySelector('#kkr-mask').oninput = e => { r.maskColor = e.target.value; renderPreview(); };
      sb.querySelector('#kkr-spd').oninput = e => { r.speedSec = +e.target.value; sb.querySelector('#kkr-spd-val').textContent = r.speedSec + 's'; renderPreview(); };
      sb.querySelector('#kkr-dir').onchange = e => { r.direction = e.target.value; renderPreview(); };
      sb.querySelector('#kkr-reset').onclick = () => { r.photos = DEMO_PHOTOS.map(p => p.url); renderSidebar(); renderPreview(); };
      sb.querySelectorAll('[data-del-pic]').forEach(btn => {
        btn.onclick = () => {
          if (r.photos.length <= 1) return;
          r.photos.splice(+btn.dataset.delPic, 1);
          renderSidebar(); renderPreview();
        };
      });
      sb.querySelector('#kkr-files').onchange = e => {
        const files = Array.from(e.target.files || []);
        if (!files.length) return;
        Promise.all(files.map(f => new Promise(res => {
          const fr = new FileReader();
          fr.onload = () => res(fr.result);
          fr.readAsDataURL(f);
        }))).then(urls => {
          r.photos = urls;
          renderSidebar(); renderPreview();
        });
      };
      return;
    }

    if (state.tab === 'morph') {
      const m = state.morph;
      const active = m.cards[m.activeIdx] || m.cards[0];

      sb.innerHTML = `
        <div class="kk-cin-tip">
          <strong>Morph Photo Stack:</strong> Click the card stack or Next/Prev to smoothly cycle tilted photos with synced captions, or morph between <em>Strip</em>, <em>Stack</em>, and <em>Hero</em> views.
        </div>
        <div class="kk-cin-row">
          <div class="kk-cin-field">
            <label>View Mode</label>
            <select id="kkm-view">
              <option value="stack" ${m.viewMode === 'stack' ? 'selected' : ''}>Polaroid Stack</option>
              <option value="strip" ${m.viewMode === 'strip' ? 'selected' : ''}>5-Column Strip</option>
              <option value="hero"  ${m.viewMode === 'hero' ? 'selected' : ''}>Full-Bleed Hero</option>
            </select>
          </div>
          <div class="kk-cin-field">
            <label>Slide Background</label>
            <input type="color" id="kkm-bg" value="${m.bgColor}" style="width:100%;height:32px;border:none;cursor:pointer;" />
          </div>
        </div>
        <div class="kk-cin-row">
          <div class="kk-cin-field">
            <label>Category Label</label>
            <input type="text" id="kkm-cat" value="${esc(m.category)}" />
          </div>
          <div class="kk-cin-field">
            <label>Bottom Watermark</label>
            <input type="text" id="kkm-foot" value="${esc(m.footerText)}" />
          </div>
        </div>
        <div class="kk-cin-field" style="background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:10px;">
          <label>Editing Card #${m.activeIdx + 1} of ${m.cards.length}</label>
          <input type="text" id="kkm-ctitle" value="${esc(active.title)}" placeholder="Card title" style="margin-bottom:6px;" />
          <textarea rows="2" id="kkm-cdesc" placeholder="Card description">${esc(active.desc)}</textarea>
          <input type="file" id="kkm-cimg" accept="image/*" style="margin-top:6px;font-size:11px;" />
        </div>
        <div class="kk-cin-field">
          <label>Replace Entire Stack (Select 3–6 Photos)</label>
          <input type="file" id="kkm-batch" accept="image/*" multiple style="font-size:11.5px;" />
        </div>
      `;

      sb.querySelector('#kkm-view').onchange = e => { m.viewMode = e.target.value; renderPreview(); };
      sb.querySelector('#kkm-bg').oninput = e => { m.bgColor = e.target.value; renderPreview(); };
      sb.querySelector('#kkm-cat').oninput = e => { m.category = e.target.value; renderPreview(); };
      sb.querySelector('#kkm-foot').oninput = e => { m.footerText = e.target.value; renderPreview(); };
      sb.querySelector('#kkm-ctitle').oninput = e => { active.title = e.target.value; renderPreview(); };
      sb.querySelector('#kkm-cdesc').oninput = e => { active.desc = e.target.value; renderPreview(); };
      sb.querySelector('#kkm-cimg').onchange = e => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        const fr = new FileReader();
        fr.onload = () => { active.url = fr.result; renderPreview(); };
        fr.readAsDataURL(f);
      };
      sb.querySelector('#kkm-batch').onchange = e => {
        const files = Array.from(e.target.files || []);
        if (!files.length) return;
        Promise.all(files.map((f, idx) => new Promise(res => {
          const fr = new FileReader();
          fr.onload = () => res({
            title: f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '),
            sub: 'Slide ' + (idx + 1),
            desc: 'Click the stacked photo card to morph smoothly to the next highlight.',
            url: fr.result
          });
          fr.readAsDataURL(f);
        }))).then(list => {
          m.cards = list; m.activeIdx = 0;
          renderSidebar(); renderPreview();
        });
      };
      return;
    }

    // Tab 3: Motion-Mask Outro
    const o = state.outro;
    const presetOpts = Object.entries(OUTRO_PRESETS).map(([k, v]) =>
      `<option value="${k}" ${o.preset === k ? 'selected' : ''}>${v.name}</option>`
    ).join('');

    sb.innerHTML = `
      <div class="kk-cin-tip">
        <strong>Motion-Mask Outro:</strong> Plays animated Liquid Gold, Starry Night, or your own video <em>inside</em> giant bold text over an ambient animated background.
      </div>
      <div class="kk-cin-field">
        <label>Cinematic Style Preset</label>
        <select id="kko-preset">${presetOpts}</select>
      </div>
      <div class="kk-cin-field">
        <label>Giant Headline</label>
        <input type="text" id="kko-title" value="${esc(o.title)}" placeholder="THANKS" />
      </div>
      <div class="kk-cin-field">
        <label>Subtitle</label>
        <input type="text" id="kko-sub" value="${esc(o.subtitle)}" placeholder="FOR WATCHING" />
      </div>
      <div class="kk-cin-row">
        <div class="kk-cin-field">
          <label>Text Size <span id="kko-fs-val">${o.fontSize}</span></label>
          <input type="range" id="kko-fs" min="90" max="240" value="${o.fontSize}" />
        </div>
        <div class="kk-cin-field">
          <label>Flow Speed <span id="kko-sp-val">${o.speedSec}s</span></label>
          <input type="range" id="kko-sp" min="2" max="14" value="${o.speedSec}" />
        </div>
      </div>
      <div class="kk-cin-field">
        <label>Optional: Custom Video Inside Text (.mp4/.webm)</label>
        <input type="file" id="kko-tvid" accept="video/*" style="font-size:11.5px;" />
      </div>
      <div class="kk-cin-field">
        <label>Optional: Custom Background Video (.mp4/.webm)</label>
        <input type="file" id="kko-bvid" accept="video/*" style="font-size:11.5px;" />
      </div>
      ${(o.customTextVideo || o.customBgVideo) ? `<button type="button" class="kk-cin-btn ghost" id="kko-clearvid" style="padding:6px 10px;font-size:11.5px;">Clear Custom Videos</button>` : ''}
    `;

    sb.querySelector('#kko-preset').onchange = e => { o.preset = e.target.value; renderPreview(); };
    sb.querySelector('#kko-title').oninput = e => { o.title = e.target.value; renderPreview(); };
    sb.querySelector('#kko-sub').oninput = e => { o.subtitle = e.target.value; renderPreview(); };
    sb.querySelector('#kko-fs').oninput = e => { o.fontSize = +e.target.value; sb.querySelector('#kko-fs-val').textContent = o.fontSize; renderPreview(); };
    sb.querySelector('#kko-sp').oninput = e => { o.speedSec = +e.target.value; sb.querySelector('#kko-sp-val').textContent = o.speedSec + 's'; renderPreview(); };
    sb.querySelector('#kko-tvid').onchange = e => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      o.customTextVideo = URL.createObjectURL(f);
      renderSidebar(); renderPreview();
    };
    sb.querySelector('#kko-bvid').onchange = e => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      o.customBgVideo = URL.createObjectURL(f);
      renderSidebar(); renderPreview();
    };
    const clr = sb.querySelector('#kko-clearvid');
    if (clr) clr.onclick = () => { o.customTextVideo = ''; o.customBgVideo = ''; renderSidebar(); renderPreview(); };
  }

  function renderPreview() {
    const frame = modalEl.querySelector('.kk-cin-frame');
    if (state.tab === 'bento') {
      frame.innerHTML = buildBentoHtml();
      wireBentoInteractions(frame);
    } else if (state.tab === 'pinned') {
      frame.innerHTML = buildPinnedZoomHtml();
      wirePinnedInteractions(frame);
    } else if (state.tab === 'zoom') {
      frame.innerHTML = buildZoomHtml();
      wireZoomInteractions(frame, renderPreview);
    } else if (state.tab === 'gears') {
      frame.innerHTML = buildGearsHtml();
      wireGearInteractions(frame, renderPreview);
    } else if (state.tab === 'cutout') {
      frame.innerHTML = buildCutoutHtml();
      wireCutoutInteractions(frame, () => { renderSidebar(); renderPreview(); });
    } else if (state.tab === 'reel') {
      frame.innerHTML = buildReelHtml();
    } else if (state.tab === 'morph') {
      frame.innerHTML = buildMorphHtml();
      wireMorphInteractions(frame, () => { renderSidebar(); renderPreview(); });
    } else {
      frame.innerHTML = buildOutroHtml();
    }
  }

  function ensureModal() {
    if (modalEl) return modalEl;
    injectStyles();
    modalEl = document.createElement('div');
    modalEl.id = 'kk-cin-modal';
    modalEl.innerHTML = `
      <div class="kk-cin-dialog" role="dialog" aria-label="Kaakitham Cinema Motion Tricks">
        <div class="kk-cin-head">
          <div class="kk-cin-title">\u{1F3AC} Cinema Motion Tricks</div>
          <div class="kk-cin-tabs" style="overflow-x:auto;flex-wrap:nowrap;">
            <button type="button" class="kk-cin-tab" data-tab="bento">\u{1F9CA} Bento Flip</button>
            <button type="button" class="kk-cin-tab" data-tab="pinned">\u{1F4CC} Pinned Zoom</button>
            <button type="button" class="kk-cin-tab" data-tab="zoom">\u{1F5FA}\uFE0F Slide Zoom</button>
            <button type="button" class="kk-cin-tab" data-tab="gears">\u2699\uFE0F Gears Morph</button>
            <button type="button" class="kk-cin-tab" data-tab="cutout">\u{1F524} Text Cutout</button>
            <button type="button" class="kk-cin-tab active" data-tab="reel">\u{1F39E}\uFE0F Photo Reel</button>
            <button type="button" class="kk-cin-tab" data-tab="morph">\u{1F0CF} Morph Stack</button>
            <button type="button" class="kk-cin-tab" data-tab="outro">\u2728 Mask Outro</button>
          </div>
          <button type="button" class="kk-cin-close" aria-label="Close">×</button>
        </div>
        <div class="kk-cin-body">
          <div class="kk-cin-sidebar"></div>
          <div class="kk-cin-preview-pane">
            <div class="kk-cin-frame"></div>
            <div class="kk-cin-actions">
              <button type="button" class="kk-cin-btn primary" id="kkc-ins-cur">\u2728 Insert on Active Slide</button>
              <button type="button" class="kk-cin-btn success" id="kkc-ins-new">\u2795 Insert on New Slide</button>
            </div>
          </div>
        </div>
      </div>`;

    modalEl.addEventListener('click', e => { if (e.target === modalEl) closeModal(); });
    modalEl.querySelector('.kk-cin-close').onclick = closeModal;
    modalEl.querySelectorAll('.kk-cin-tab').forEach(btn => {
      btn.onclick = () => switchTab(btn.dataset.tab);
    });
    modalEl.querySelector('#kkc-ins-cur').onclick = () => insertCurrent(false);
    modalEl.querySelector('#kkc-ins-new').onclick = () => insertCurrent(true);

    document.body.appendChild(modalEl);
    return modalEl;
  }

  function switchTab(tab) {
    stopPinnedTour();
    stopBentoCycle();
    state.tab = ['bento', 'pinned', 'zoom', 'gears', 'cutout', 'reel', 'morph', 'outro'].includes(tab) ? tab : 'bento';
    ensureModal();
    modalEl.querySelectorAll('.kk-cin-tab').forEach(b => {
      b.classList.toggle('active', b.dataset.tab === state.tab);
    });
    renderSidebar();
    renderPreview();
  }

  function openModal(tab) {
    ensureModal();
    switchTab(tab || state.tab);
    modalEl.classList.add('open');
  }

  function closeModal() {
    stopPinnedTour();
    stopBentoCycle();
    if (modalEl) modalEl.classList.remove('open');
  }

  global.KaakithamCinemaTricks = {
    open: openModal,
    openReel: () => openModal('reel'),
    openMorph: () => openModal('morph'),
    openOutro: () => openModal('outro'),
    openZoom: () => openModal('zoom'),
    openGears: () => openModal('gears'),
    openCutout: () => openModal('cutout'),
    openPinned: () => openModal('pinned'),
    openBento: () => openModal('bento'),
    close: closeModal
  };
})(window);