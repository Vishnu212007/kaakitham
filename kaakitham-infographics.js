/*!
 * Kaakitham Animated Infographics & KPI Widgets (Phase 2)
 * Dual-Engine Data Visualization Studio for:
 *   1) Uploaded PPTX Workspace (#kkt-ppt-root .kkt-ppt-fit-box > .kkt-ppt-fit-inner)
 *   2) Native Kaakitham PPT / Document Editor (#pagesWrapper .doc-page)
 *
 * Widgets (100% self-contained inline SVG + CSS keyframes — animate live in Editor,
 * Cinema Presenter, and Standalone Exported HTML):
 *   1. Animated KPI Metric Cards (staggered entrance + growing progress bars)
 *   2. Animated Progress Rings / Donut Gauges (stroke-dashoffset sweep)
 *   3. Animated Growing Bar Chart (auto-scaled bars + peak highlight)
 *   4. Animated 4-Step Roadmap / Timeline (animated beam + pulsing milestones)
 */
(function (global) {
  'use strict';

  if (global.__kaakithamInfographicsLoaded) return;
  global.__kaakithamInfographicsLoaded = true;

  // =========================================================================
  // 1. PALETTES & DEFAULT DATA
  // =========================================================================
  const PALETTES = {
    indigo: {
      name: 'Midnight Indigo',
      bg1: '#0f172a', bg2: '#1e1b4b', card: '#1e293b', cardBorder: '#334155',
      title: '#f8fafc', sub: '#94a3b8', text: '#e2e8f0', muted: '#94a3b8',
      accents: ['#6366f1', '#38bdf8', '#a855f7', '#34d399', '#f472b6']
    },
    emerald: {
      name: 'Emerald Pro',
      bg1: '#022c22', bg2: '#064e3b', card: '#065f46', cardBorder: '#10b98155',
      title: '#ecfdf5', sub: '#a7f3d0', text: '#d1fae5', muted: '#6ee7b7',
      accents: ['#34d399', '#2dd4bf', '#facc15', '#38bdf8', '#fb923c']
    },
    sunset: {
      name: 'Sunset Pitch',
      bg1: '#1c1917', bg2: '#431407', card: '#292524', cardBorder: '#f9731655',
      title: '#fff7ed', sub: '#fdba74', text: '#fed7aa', muted: '#a8a29e',
      accents: ['#f97316', '#f43f5e', '#facc15', '#fb7185', '#38bdf8']
    },
    royal: {
      name: 'Royal Violet',
      bg1: '#1e1035', bg2: '#3b0764', card: '#2e1065', cardBorder: '#a855f755',
      title: '#faf5ff', sub: '#d8b4fe', text: '#f3e8ff', muted: '#c084fc',
      accents: ['#c084fc', '#f472b6', '#38bdf8', '#34d399', '#fbbf24']
    },
    light: {
      name: 'Clean Light',
      bg1: '#f8fafc', bg2: '#eef2ff', card: '#ffffff', cardBorder: '#e2e8f0',
      title: '#0f172a', sub: '#475569', text: '#1e293b', muted: '#64748b',
      accents: ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899']
    }
  };

  const state = {
    tab: 1, // 1=KPI, 2=Rings, 3=Bars, 4=Roadmap
    palette: 'indigo',
    kpi: {
      title: 'Q4 Growth & Performance Snapshot',
      sub: 'Key operational metrics tracked across all active channels',
      items: [
        { val: '$2.4M', label: 'Annual Revenue', delta: '+32%', pct: 88 },
        { val: '94.6%', label: 'Customer Retention', delta: '+6.4%', pct: 95 },
        { val: '18.2K', label: 'Active Users', delta: '+41%', pct: 76 },
        { val: '3.8x',  label: 'ROI Multiplier', delta: '+1.2x', pct: 82 }
      ]
    },
    rings: {
      title: 'Project Readiness & Goal Completion',
      sub: 'Live progress rings across core product milestones',
      items: [
        { label: 'Product Launch', pct: 92, note: 'Final QA passed' },
        { label: 'User Adoption',  pct: 78, note: '14K onboarded' },
        { label: 'Cloud Uptime',   pct: 99, note: 'Zero downtime' },
        { label: 'Revenue Goal',   pct: 84, note: 'Ahead of plan' }
      ]
    },
    bars: {
      title: 'Monthly Revenue Trajectory',
      sub: 'Consistent quarter-over-quarter expansion in USD thousands',
      prefix: '$',
      suffix: 'K',
      items: [
        { label: 'Jan', val: 42 },
        { label: 'Feb', val: 58 },
        { label: 'Mar', val: 74 },
        { label: 'Apr', val: 69 },
        { label: 'May', val: 95 }
      ]
    },
    roadmap: {
      title: '2026 Product Launch Roadmap',
      sub: 'Four-phase execution plan from prototype to global scale',
      items: [
        { phase: 'PHASE 01', title: 'Research & Specs', desc: 'User interviews, UX wireframes, and core architecture.' },
        { phase: 'PHASE 02', title: 'Beta Release',     desc: 'Private launch with 500 early adopters and telemetry.' },
        { phase: 'PHASE 03', title: 'Public Launch',    desc: 'Full self-serve rollout, templates, and integrations.' },
        { phase: 'PHASE 04', title: 'Global Scale',     desc: 'Enterprise tier, AI workflows, and regional expansion.' }
      ]
    }
  };

  let overlayEl = null;
  let dockTimer = null;

  // =========================================================================
  // 2. STYLES
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('kk-info-styles')) return;
    const style = document.createElement('style');
    style.id = 'kk-info-styles';
    style.textContent = `
      .kk-info-ribbon-btn {
        display: inline-flex; align-items: center; gap: 5px;
        padding: 5px 11px; margin-left: 6px; border-radius: 7px;
        border: 1px solid #0284c7;
        background: linear-gradient(135deg, #0ea5e9, #2563eb);
        color: #fff; font-size: 12px; font-weight: 600; cursor: pointer;
        box-shadow: 0 2px 6px rgba(14,165,233,0.28);
        transition: transform .15s, box-shadow .15s; white-space: nowrap;
      }
      .kk-info-ribbon-btn:hover { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(14,165,233,0.42); }

      .kk-info-side-card {
        margin-top: 8px; padding: 10px; border-radius: 10px;
        background: linear-gradient(135deg, #eff6ff, #dbeafe);
        border: 1px solid #93c5fd; display: flex; flex-direction: column; gap: 6px;
      }
      .kk-info-side-card button {
        width: 100%; padding: 7px 10px; border-radius: 7px; border: none;
        background: linear-gradient(135deg, #0ea5e9, #2563eb);
        color: #fff; font-size: 11px; font-weight: 600; cursor: pointer;
      }
      .kk-info-side-card button:hover { filter: brightness(1.06); }

      #kk-info-overlay {
        position: fixed; inset: 0; z-index: 999992;
        background: rgba(15, 23, 42, 0.72); backdrop-filter: blur(5px);
        display: none; align-items: center; justify-content: center;
        padding: 16px;
        font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      }
      #kk-info-overlay.open { display: flex; }

      .kk-info-modal {
        width: min(1140px, 96vw); height: min(740px, 92vh);
        background: #ffffff; border-radius: 14px; overflow: hidden;
        display: flex; flex-direction: column;
        box-shadow: 0 24px 64px rgba(0,0,0,0.42);
        border: 1px solid #e2e8f0;
      }
      .kk-info-head {
        display: flex; align-items: center; justify-content: space-between;
        padding: 12px 18px; border-bottom: 1px solid #e2e8f0;
        background: linear-gradient(90deg, #f0f9ff, #ffffff); gap: 10px; flex-wrap: wrap;
      }
      .kk-info-title { font-size: 15px; font-weight: 700; color: #0f172a; }
      .kk-info-tabs { display: flex; gap: 6px; flex-wrap: wrap; }
      .kk-info-tab {
        padding: 6px 12px; border-radius: 8px; border: 1px solid #cbd5e1;
        background: #fff; color: #334155; font-size: 12px; font-weight: 600; cursor: pointer;
      }
      .kk-info-tab.active { background: #0284c7; border-color: #0284c7; color: #fff; }
      .kk-info-close {
        width: 30px; height: 30px; border-radius: 8px; border: 1px solid #e2e8f0;
        background: #fff; color: #475569; font-size: 18px; cursor: pointer;
      }
      .kk-info-close:hover { background: #fee2e2; color: #dc2626; }

      .kk-info-body { display: flex; flex: 1; min-height: 0; overflow: hidden; }
      .kk-info-stage-col {
        flex: 1; min-width: 0; background: #0f172a;
        display: flex; flex-direction: column; align-items: center; justify-content: center;
        padding: 18px; gap: 12px;
      }
      .kk-info-stage {
        width: 100%; max-width: 720px; aspect-ratio: 16 / 9;
        border-radius: 10px; overflow: hidden; background: #020617;
        box-shadow: 0 18px 46px rgba(0,0,0,0.55);
      }
      .kk-info-stage svg { width: 100%; height: 100%; display: block; }
      .kk-info-stage-bar { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
      .kk-info-play {
        padding: 6px 14px; border-radius: 999px; border: none;
        background: linear-gradient(135deg, #0ea5e9, #2563eb); color: #fff;
        font-size: 12px; font-weight: 600; cursor: pointer;
      }
      .kk-info-palettes { display: flex; gap: 6px; align-items: center; }
      .kk-info-pal {
        padding: 4px 10px; border-radius: 999px; border: 1px solid #334155;
        background: #1e293b; color: #cbd5e1; font-size: 11px; font-weight: 600; cursor: pointer;
      }
      .kk-info-pal.active { border-color: #38bdf8; background: #0284c7; color: #fff; }

      .kk-info-side {
        width: 340px; flex-shrink: 0; border-left: 1px solid #e2e8f0;
        background: #f8fafc; overflow-y: auto; padding: 14px 16px;
        display: flex; flex-direction: column; gap: 10px;
      }
      .kk-info-field label {
        display: block; font-size: 11px; font-weight: 700; color: #475569;
        margin-bottom: 4px; text-transform: uppercase; letter-spacing: .03em;
      }
      .kk-info-field input[type="text"],
      .kk-info-field input[type="number"] {
        width: 100%; box-sizing: border-box; padding: 6px 8px;
        border: 1px solid #cbd5e1; border-radius: 7px; font-size: 12px;
        background: #fff; color: #0f172a;
      }
      .kk-info-item-card {
        background: #fff; border: 1px solid #e2e8f0; border-radius: 9px;
        padding: 8px 10px; display: flex; flex-direction: column; gap: 6px;
      }
      .kk-info-item-row { display: flex; gap: 6px; }
      .kk-info-item-row input { flex: 1; min-width: 0; }
      .kk-info-item-head { font-size: 11px; font-weight: 700; color: #0284c7; }

      .kk-info-foot {
        padding: 12px 18px; border-top: 1px solid #e2e8f0; background: #fff;
        display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
      }
      .kk-info-btn {
        padding: 8px 14px; border-radius: 8px; font-size: 12px; font-weight: 600;
        cursor: pointer; border: 1px solid #cbd5e1; background: #fff; color: #0f172a;
      }
      .kk-info-btn:hover { background: #f1f5f9; }
      .kk-info-btn.primary {
        background: linear-gradient(135deg, #0ea5e9, #2563eb);
        border-color: #2563eb; color: #fff;
      }

      .kk-info-toast {
        position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%);
        z-index: 999999; background: #0f172a; color: #fff; padding: 9px 16px;
        border-radius: 999px; font-size: 12px; font-weight: 600;
        box-shadow: 0 10px 28px rgba(0,0,0,0.35);
      }
    `;
    document.head.appendChild(style);
  }

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function wrapLines(text, maxChars) {
    const words = String(text || '').trim().split(/\s+/);
    const lines = [];
    let cur = '';
    for (const w of words) {
      if ((cur + ' ' + w).trim().length > maxChars && cur) {
        lines.push(cur); cur = w;
      } else {
        cur = (cur + ' ' + w).trim();
      }
    }
    if (cur) lines.push(cur);
    return lines.slice(0, 3);
  }

  function toast(msg) {
    const t = document.createElement('div');
    t.className = 'kk-info-toast';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2500);
  }

  // =========================================================================
  // 3. SELF-CONTAINED ANIMATED SVG GENERATORS (16:9, 960x540)
  // =========================================================================
  function buildKpiSvg(uid) {
    const p = PALETTES[state.palette] || PALETTES.indigo;
    const d = state.kpi;
    const id = uid || ('kpi' + Math.random().toString(36).slice(2, 7));
    const cardW = 198, cardH = 260, gap = 22, startX = 51, startY = 178;

    const cards = d.items.slice(0, 4).map((it, i) => {
      const x = startX + i * (cardW + gap);
      const col = p.accents[i % p.accents.length];
      const pct = Math.max(5, Math.min(100, Number(it.pct) || 50));
      const barW = Math.round(((cardW - 36) * pct) / 100);
      const delay = (i * 0.14).toFixed(2);
      return `
        <g class="${id}-card" style="animation-delay:${delay}s">
          <rect x="${x}" y="${startY}" width="${cardW}" height="${cardH}" rx="18" fill="${p.card}" stroke="${p.cardBorder}" stroke-width="1.5"/>
          <rect x="${x}" y="${startY}" width="${cardW}" height="6" rx="3" fill="${col}"/>
          <rect x="${x + 18}" y="${startY + 24}" width="64" height="24" rx="12" fill="${col}28"/>
          <text x="${x + 50}" y="${startY + 40}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="12" font-weight="800" fill="${col}">${esc(it.delta)}</text>
          <text x="${x + 18}" y="${startY + 112}" font-family="system-ui,sans-serif" font-size="38" font-weight="900" fill="${p.title}">${esc(it.val)}</text>
          <text x="${x + 18}" y="${startY + 144}" font-family="system-ui,sans-serif" font-size="14" font-weight="600" fill="${p.text}">${esc(it.label)}</text>
          <text x="${x + 18}" y="${startY + 204}" font-family="system-ui,sans-serif" font-size="11" font-weight="700" fill="${p.muted}">TARGET PROGRESS</text>
          <text x="${x + cardW - 18}" y="${startY + 204}" text-anchor="end" font-family="system-ui,sans-serif" font-size="11" font-weight="800" fill="${col}">${pct}%</text>
          <rect x="${x + 18}" y="${startY + 216}" width="${cardW - 36}" height="10" rx="5" fill="${p.cardBorder}"/>
          <rect class="${id}-bar" x="${x + 18}" y="${startY + 216}" width="${barW}" height="10" rx="5" fill="${col}" style="animation-delay:${(i * 0.14 + 0.25).toFixed(2)}s"/>
        </g>`;
    }).join('');

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540">
      <defs>
        <linearGradient id="${id}-bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${p.bg1}"/><stop offset="100%" stop-color="${p.bg2}"/>
        </linearGradient>
      </defs>
      <style>
        @keyframes ${id}-pop { 0%{opacity:1;transform:translateY(10px) scale(.98)} 100%{opacity:1;transform:translateY(0) scale(1)} }
        @keyframes ${id}-grow { 0%{transform:scaleX(0.85)} 100%{transform:scaleX(1)} }
        .${id}-card { animation: ${id}-pop .65s cubic-bezier(.22,1,.36,1) both; transform-box: fill-box; transform-origin: center; }
        .${id}-bar  { animation: ${id}-grow .9s cubic-bezier(.22,1,.36,1) both; transform-box: fill-box; transform-origin: left center; }
      </style>
      <rect width="960" height="540" fill="url(#${id}-bg)"/>
      <circle cx="880" cy="70" r="140" fill="${p.accents[0]}" opacity="0.1"/>
      <circle cx="70" cy="490" r="110" fill="${p.accents[1]}" opacity="0.08"/>
      <text x="52" y="76" font-family="system-ui,sans-serif" font-size="12" font-weight="800" letter-spacing="2.2" fill="${p.accents[0]}">LIVE KPI DASHBOARD</text>
      <text x="52" y="114" font-family="system-ui,sans-serif" font-size="32" font-weight="900" fill="${p.title}">${esc(d.title)}</text>
      <text x="52" y="142" font-family="system-ui,sans-serif" font-size="15" fill="${p.sub}">${esc(d.sub)}</text>
      ${cards}
    </svg>`;
  }

  function buildRingsSvg(uid) {
    const p = PALETTES[state.palette] || PALETTES.indigo;
    const d = state.rings;
    const id = uid || ('rng' + Math.random().toString(36).slice(2, 7));
    const r = 64, circ = +(2 * Math.PI * r).toFixed(2);
    const xs = [150, 370, 590, 810];

    const rings = d.items.slice(0, 4).map((it, i) => {
      const cx = xs[i], cy = 300;
      const pct = Math.max(0, Math.min(100, Number(it.pct) || 0));
      const targetOff = +(circ * (1 - pct / 100)).toFixed(2);
      const col = p.accents[i % p.accents.length];
      const delay = (i * 0.16).toFixed(2);
      return `
        <g class="${id}-g" style="animation-delay:${delay}s">
          <rect x="${cx - 96}" y="192" width="192" height="278" rx="18" fill="${p.card}" stroke="${p.cardBorder}" stroke-width="1.5"/>
          <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${p.cardBorder}" stroke-width="13"/>
          <circle class="${id}-arc" cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${col}" stroke-width="13" stroke-linecap="round"
            stroke-dasharray="${circ}" stroke-dashoffset="${targetOff}"
            style="--to:${targetOff};animation-delay:${delay}s"
            transform="rotate(-90 ${cx} ${cy})"/>
          <text x="${cx}" y="${cy + 11}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="30" font-weight="900" fill="${p.title}">${pct}%</text>
          <text x="${cx}" y="408" text-anchor="middle" font-family="system-ui,sans-serif" font-size="15" font-weight="800" fill="${p.title}">${esc(it.label)}</text>
          <text x="${cx}" y="432" text-anchor="middle" font-family="system-ui,sans-serif" font-size="12" fill="${p.muted}">${esc(it.note)}</text>
        </g>`;
    }).join('');

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540">
      <defs>
        <linearGradient id="${id}-bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${p.bg1}"/><stop offset="100%" stop-color="${p.bg2}"/>
        </linearGradient>
      </defs>
      <style>
        @keyframes ${id}-in { 0%{opacity:1;transform:translateY(8px)} 100%{opacity:1;transform:translateY(0)} }
        @keyframes ${id}-sweep { 0%{stroke-dashoffset:${circ}} 100%{stroke-dashoffset:var(--to)} }
        .${id}-g   { animation: ${id}-in .6s cubic-bezier(.22,1,.36,1) both; }
        .${id}-arc { animation: ${id}-sweep 1.2s cubic-bezier(.22,1,.36,1) both; }
      </style>
      <rect width="960" height="540" fill="url(#${id}-bg)"/>
      <text x="54" y="76" font-family="system-ui,sans-serif" font-size="12" font-weight="800" letter-spacing="2.2" fill="${p.accents[1]}">PROGRESS GAUGES</text>
      <text x="54" y="114" font-family="system-ui,sans-serif" font-size="32" font-weight="900" fill="${p.title}">${esc(d.title)}</text>
      <text x="54" y="142" font-family="system-ui,sans-serif" font-size="15" fill="${p.sub}">${esc(d.sub)}</text>
      ${rings}
    </svg>`;
  }

  function buildBarChartSvg(uid) {
    const p = PALETTES[state.palette] || PALETTES.indigo;
    const d = state.bars;
    const id = uid || ('bar' + Math.random().toString(36).slice(2, 7));
    const vals = d.items.map(it => Math.max(0, Number(it.val) || 0));
    const maxVal = Math.max(10, ...vals);
    const chartLeft = 90, chartBottom = 452, chartTop = 195, chartH = chartBottom - chartTop;
    const chartW = 810;

    // Grid lines
    let grid = '';
    for (let g = 0; g <= 4; g++) {
      const y = chartBottom - (chartH * g) / 4;
      const lbl = Math.round((maxVal * g) / 4);
      grid += `
        <line x1="${chartLeft}" y1="${y}" x2="${chartLeft + chartW}" y2="${y}" stroke="${p.cardBorder}" stroke-dasharray="${g === 0 ? '' : '5 5'}"/>
        <text x="${chartLeft - 14}" y="${y + 4}" text-anchor="end" font-family="system-ui,sans-serif" font-size="12" fill="${p.muted}">${esc(d.prefix)}${lbl}${esc(d.suffix)}</text>`;
    }

    const count = Math.max(1, d.items.length);
    const slotW = chartW / count;
    const barW = Math.min(84, slotW * 0.56);

    const bars = d.items.map((it, i) => {
      const v = Math.max(0, Number(it.val) || 0);
      const h = Math.max(6, Math.round((v / maxVal) * chartH));
      const x = chartLeft + i * slotW + (slotW - barW) / 2;
      const y = chartBottom - h;
      const isPeak = v === maxVal;
      const col = isPeak ? p.accents[0] : p.accents[(i % (p.accents.length - 1)) + 1];
      const delay = (i * 0.12).toFixed(2);
      return `
        <g>
          <rect class="${id}-b" x="${x}" y="${y}" width="${barW}" height="${h}" rx="10" fill="${col}" style="animation-delay:${delay}s"/>
          <text class="${id}-lbl" x="${x + barW / 2}" y="${y - 12}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="15" font-weight="800" fill="${p.title}" style="animation-delay:${(i * 0.12 + 0.3).toFixed(2)}s">${esc(d.prefix)}${v}${esc(d.suffix)}</text>
          ${isPeak ? `<rect x="${x + barW / 2 - 24}" y="${y - 44}" width="48" height="18" rx="9" fill="${col}"/><text x="${x + barW / 2}" y="${y - 31}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="10" font-weight="800" fill="#fff">PEAK</text>` : ''}
          <text x="${x + barW / 2}" y="${chartBottom + 28}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" font-weight="700" fill="${p.text}">${esc(it.label)}</text>
        </g>`;
    }).join('');

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540">
      <defs>
        <linearGradient id="${id}-bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${p.bg1}"/><stop offset="100%" stop-color="${p.bg2}"/>
        </linearGradient>
      </defs>
      <style>
        @keyframes ${id}-rise { 0%{transform:scaleY(0.85)} 100%{transform:scaleY(1)} }
        @keyframes ${id}-fade { 0%{opacity:1;transform:translateY(4px)} 100%{opacity:1;transform:translateY(0)} }
        .${id}-b   { animation: ${id}-rise .85s cubic-bezier(.22,1,.36,1) both; transform-box: fill-box; transform-origin: bottom center; }
        .${id}-lbl { animation: ${id}-fade .5s ease both; }
      </style>
      <rect width="960" height="540" fill="url(#${id}-bg)"/>
      <text x="54" y="72" font-family="system-ui,sans-serif" font-size="12" font-weight="800" letter-spacing="2.2" fill="${p.accents[0]}">ANIMATED BAR CHART</text>
      <text x="54" y="108" font-family="system-ui,sans-serif" font-size="31" font-weight="900" fill="${p.title}">${esc(d.title)}</text>
      <text x="54" y="136" font-family="system-ui,sans-serif" font-size="15" fill="${p.sub}">${esc(d.sub)}</text>
      ${grid}
      ${bars}
    </svg>`;
  }

  function buildRoadmapSvg(uid) {
    const p = PALETTES[state.palette] || PALETTES.indigo;
    const d = state.roadmap;
    const id = uid || ('rdm' + Math.random().toString(36).slice(2, 7));
    const xs = [135, 365, 595, 825];
    const lineY = 305;

    const nodes = d.items.slice(0, 4).map((it, i) => {
      const cx = xs[i];
      const col = p.accents[i % p.accents.length];
      const delay = (0.2 + i * 0.22).toFixed(2);
      const isTop = i % 2 === 0;
      const cardY = isTop ? 168 : 346;
      const connY1 = isTop ? 281 : 329;
      const connY2 = isTop ? 266 : 346;
      const descLines = wrapLines(it.desc, 22).map((l, li) =>
        `<text x="${cx - 88}" y="${cardY + 62 + li * 16}" font-family="system-ui,sans-serif" font-size="11.5" fill="${p.muted}">${esc(l)}</text>`
      ).join('');

      return `
        <g class="${id}-step" style="animation-delay:${delay}s">
          <line x1="${cx}" y1="${connY1}" x2="${cx}" y2="${connY2}" stroke="${col}" stroke-width="2.5"/>
          <rect x="${cx - 102}" y="${cardY}" width="204" height="106" rx="14" fill="${p.card}" stroke="${col}" stroke-width="1.5"/>
          <text x="${cx - 88}" y="${cardY + 22}" font-family="system-ui,sans-serif" font-size="10.5" font-weight="800" letter-spacing="1.4" fill="${col}">${esc(it.phase)}</text>
          <text x="${cx - 88}" y="${cardY + 43}" font-family="system-ui,sans-serif" font-size="15" font-weight="800" fill="${p.title}">${esc(it.title)}</text>
          ${descLines}
          <circle class="${id}-pulse" cx="${cx}" cy="${lineY}" r="22" fill="${col}" opacity="0.22" style="animation-delay:${delay}s"/>
          <circle cx="${cx}" cy="${lineY}" r="14" fill="${col}" stroke="${p.bg1}" stroke-width="3"/>
          <text x="${cx}" y="${lineY + 4}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="11" font-weight="900" fill="#fff">${i + 1}</text>
        </g>`;
    }).join('');

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540">
      <defs>
        <linearGradient id="${id}-bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${p.bg1}"/><stop offset="100%" stop-color="${p.bg2}"/>
        </linearGradient>
        <linearGradient id="${id}-beam" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="${p.accents[0]}"/><stop offset="50%" stop-color="${p.accents[1]}"/><stop offset="100%" stop-color="${p.accents[2]}"/>
        </linearGradient>
      </defs>
      <style>
        @keyframes ${id}-draw { 0%{stroke-dashoffset:740} 100%{stroke-dashoffset:0} }
        @keyframes ${id}-pop  { 0%{opacity:0;transform:scale(.9)} 100%{opacity:1;transform:scale(1)} }
        @keyframes ${id}-glow { 0%,100%{transform:scale(1);opacity:.22} 50%{transform:scale(1.3);opacity:.42} }
        .${id}-line  { stroke-dasharray: 740; animation: ${id}-draw 1.15s cubic-bezier(.22,1,.36,1) both; }
        .${id}-step  { animation: ${id}-pop .55s cubic-bezier(.22,1,.36,1) both; transform-box: fill-box; transform-origin: center; }
        .${id}-pulse { animation: ${id}-glow 2.4s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
      </style>
      <rect width="960" height="540" fill="url(#${id}-bg)"/>
      <text x="54" y="68" font-family="system-ui,sans-serif" font-size="12" font-weight="800" letter-spacing="2.2" fill="${p.accents[2]}">ANIMATED ROADMAP</text>
      <text x="54" y="104" font-family="system-ui,sans-serif" font-size="31" font-weight="900" fill="${p.title}">${esc(d.title)}</text>
      <text x="54" y="132" font-family="system-ui,sans-serif" font-size="15" fill="${p.sub}">${esc(d.sub)}</text>
      <line x1="120" y1="${lineY}" x2="840" y2="${lineY}" stroke="${p.cardBorder}" stroke-width="6" stroke-linecap="round"/>
      <line class="${id}-line" x1="120" y1="${lineY}" x2="840" y2="${lineY}" stroke="url(#${id}-beam)" stroke-width="6" stroke-linecap="round"/>
      ${nodes}
    </svg>`;
  }

  function buildCurrentSvg() {
    if (state.tab === 1) return buildKpiSvg();
    if (state.tab === 2) return buildRingsSvg();
    if (state.tab === 3) return buildBarChartSvg();
    return buildRoadmapSvg();
  }

  // =========================================================================
  // 4. DUAL-ENGINE SLIDE DETECTION & MOUNTING
  // =========================================================================
  function isVis(el) {
    if (!el || !document.body.contains(el)) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  function getActiveSlideTarget() {
    const pptRoot = document.getElementById('kkt-ppt-root');
    if (pptRoot && isVis(pptRoot)) {
      const box = pptRoot.querySelector('.kkt-ppt-fit-box');
      const inner = box ? box.querySelector('.kkt-ppt-fit-inner') : null;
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

  function mountSvgOnSlide(targetEl, svgMarkup) {
    if (!targetEl) return;
    const existing = targetEl.querySelector('.kk-fx-layer');
    if (existing) existing.remove();
    const cs = getComputedStyle(targetEl);
    if (cs.position === 'static') targetEl.style.position = 'relative';

    const wrap = document.createElement('div');
    wrap.className = 'kk-fx-layer';
    wrap.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:25;overflow:hidden;pointer-events:auto;';
    wrap.innerHTML = svgMarkup + `
      <div class="kk-fx-slide-bar" data-html2canvas-ignore="true" style="position:absolute;top:8px;right:8px;z-index:30;display:flex;gap:5px;background:rgba(15,23,42,.82);padding:4px 7px;border-radius:8px;">
        <button type="button" data-act="edit" style="border:none;border-radius:5px;padding:4px 8px;font-size:11px;font-weight:600;color:#fff;background:#0284c7;cursor:pointer;">Edit Infographic</button>
        <button type="button" data-act="remove" style="border:none;border-radius:5px;padding:4px 8px;font-size:11px;font-weight:600;color:#fff;background:#ef4444;cursor:pointer;">×</button>
      </div>`;
    wrap.querySelector('[data-act="edit"]').addEventListener('click', e => {
      e.stopPropagation(); openModal(state.tab);
    });
    wrap.querySelector('[data-act="remove"]').addEventListener('click', e => {
      e.stopPropagation(); wrap.remove();
    });
    targetEl.appendChild(wrap);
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

  function exportPng() {
    const svg = buildCurrentSvg();
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 1920; c.height = 1080;
      c.getContext('2d').drawImage(img, 0, 0, 1920, 1080);
      URL.revokeObjectURL(url);
      c.toBlob(b => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(b);
        a.download = `kaakitham-infographic-tab${state.tab}.png`;
        a.click();
        toast('Exported crisp 1920×1080 PNG!');
      }, 'image/png');
    };
    img.src = url;
  }

  // =========================================================================
  // 5. MODAL UI & LIVE EDITOR FORM
  // =========================================================================
  function renderPreview() {
    if (!overlayEl) return;
    const stage = overlayEl.querySelector('#kkInfoStage');
    if (stage) stage.innerHTML = buildCurrentSvg();
  }

  function renderSideEditor() {
    if (!overlayEl) return;
    const side = overlayEl.querySelector('#kkInfoSide');
    side.innerHTML = '';

    const addTextField = (label, val, onChange) => {
      const div = document.createElement('div');
      div.className = 'kk-info-field';
      div.innerHTML = `<label>${label}</label><input type="text" value="${esc(val)}">`;
      div.querySelector('input').addEventListener('input', e => { onChange(e.target.value); renderPreview(); });
      side.appendChild(div);
    };

    if (state.tab === 1) {
      addTextField('Slide Title', state.kpi.title, v => state.kpi.title = v);
      addTextField('Subtitle', state.kpi.sub, v => state.kpi.sub = v);
      state.kpi.items.forEach((it, i) => {
        const card = document.createElement('div');
        card.className = 'kk-info-item-card';
        card.innerHTML = `
          <div class="kk-info-item-head">KPI Card ${i + 1}</div>
          <div class="kk-info-item-row">
            <input type="text" placeholder="Value" value="${esc(it.val)}" data-k="val">
            <input type="text" placeholder="Delta" value="${esc(it.delta)}" data-k="delta">
            <input type="number" min="0" max="100" placeholder="%" value="${it.pct}" data-k="pct">
          </div>
          <input type="text" placeholder="Metric Label" value="${esc(it.label)}" data-k="label">`;
        card.querySelectorAll('input').forEach(inp => {
          inp.addEventListener('input', e => {
            const k = inp.dataset.k;
            it[k] = k === 'pct' ? Number(e.target.value) : e.target.value;
            renderPreview();
          });
        });
        side.appendChild(card);
      });
    } else if (state.tab === 2) {
      addTextField('Slide Title', state.rings.title, v => state.rings.title = v);
      addTextField('Subtitle', state.rings.sub, v => state.rings.sub = v);
      state.rings.items.forEach((it, i) => {
        const card = document.createElement('div');
        card.className = 'kk-info-item-card';
        card.innerHTML = `
          <div class="kk-info-item-head">Gauge Ring ${i + 1}</div>
          <div class="kk-info-item-row">
            <input type="text" placeholder="Label" value="${esc(it.label)}" data-k="label">
            <input type="number" min="0" max="100" placeholder="%" value="${it.pct}" data-k="pct" style="max-width:70px;">
          </div>
          <input type="text" placeholder="Short caption" value="${esc(it.note)}" data-k="note">`;
        card.querySelectorAll('input').forEach(inp => {
          inp.addEventListener('input', e => {
            const k = inp.dataset.k;
            it[k] = k === 'pct' ? Number(e.target.value) : e.target.value;
            renderPreview();
          });
        });
        side.appendChild(card);
      });
    } else if (state.tab === 3) {
      addTextField('Chart Title', state.bars.title, v => state.bars.title = v);
      addTextField('Subtitle', state.bars.sub, v => state.bars.sub = v);
      const unitRow = document.createElement('div');
      unitRow.className = 'kk-info-item-row';
      unitRow.innerHTML = `
        <div class="kk-info-field" style="flex:1"><label>Prefix</label><input type="text" value="${esc(state.bars.prefix)}" data-u="prefix"></div>
        <div class="kk-info-field" style="flex:1"><label>Suffix</label><input type="text" value="${esc(state.bars.suffix)}" data-u="suffix"></div>`;
      unitRow.querySelectorAll('input').forEach(inp => {
        inp.addEventListener('input', e => { state.bars[inp.dataset.u] = e.target.value; renderPreview(); });
      });
      side.appendChild(unitRow);
      state.bars.items.forEach((it, i) => {
        const card = document.createElement('div');
        card.className = 'kk-info-item-card';
        card.innerHTML = `
          <div class="kk-info-item-row">
            <input type="text" placeholder="Label" value="${esc(it.label)}" data-k="label">
            <input type="number" placeholder="Value" value="${it.val}" data-k="val" style="max-width:90px;">
          </div>`;
        card.querySelectorAll('input').forEach(inp => {
          inp.addEventListener('input', e => {
            const k = inp.dataset.k;
            it[k] = k === 'val' ? Number(e.target.value) : e.target.value;
            renderPreview();
          });
        });
        side.appendChild(card);
      });
    } else {
      addTextField('Roadmap Title', state.roadmap.title, v => state.roadmap.title = v);
      addTextField('Subtitle', state.roadmap.sub, v => state.roadmap.sub = v);
      state.roadmap.items.forEach((it, i) => {
        const card = document.createElement('div');
        card.className = 'kk-info-item-card';
        card.innerHTML = `
          <div class="kk-info-item-head">Milestone ${i + 1}</div>
          <div class="kk-info-item-row">
            <input type="text" placeholder="Phase" value="${esc(it.phase)}" data-k="phase" style="max-width:92px;">
            <input type="text" placeholder="Title" value="${esc(it.title)}" data-k="title">
          </div>
          <input type="text" placeholder="Description" value="${esc(it.desc)}" data-k="desc">`;
        card.querySelectorAll('input').forEach(inp => {
          inp.addEventListener('input', e => { it[inp.dataset.k] = e.target.value; renderPreview(); });
        });
        side.appendChild(card);
      });
    }
  }

  function setTab(n) {
    state.tab = n;
    if (!overlayEl) return;
    overlayEl.querySelectorAll('.kk-info-tab').forEach(b => b.classList.toggle('active', Number(b.dataset.tab) === n));
    renderSideEditor();
    renderPreview();
  }

  function buildModal() {
    if (overlayEl) return overlayEl;
    overlayEl = document.createElement('div');
    overlayEl.id = 'kk-info-overlay';
    overlayEl.innerHTML = `
      <div class="kk-info-modal">
        <div class="kk-info-head">
          <div class="kk-info-title">📊 Animated Infographics & KPI Studio</div>
          <div class="kk-info-tabs">
            <button type="button" class="kk-info-tab active" data-tab="1">1. KPI Cards</button>
            <button type="button" class="kk-info-tab" data-tab="2">2. Progress Rings</button>
            <button type="button" class="kk-info-tab" data-tab="3">3. Bar Chart</button>
            <button type="button" class="kk-info-tab" data-tab="4">4. 4-Step Roadmap</button>
          </div>
          <button type="button" class="kk-info-close" id="kkInfoClose">×</button>
        </div>

        <div class="kk-info-body">
          <div class="kk-info-stage-col">
            <div class="kk-info-stage" id="kkInfoStage"></div>
            <div class="kk-info-stage-bar">
              <button type="button" class="kk-info-play" id="kkInfoReplay">▶ Replay Animation</button>
              <div class="kk-info-palettes" id="kkInfoPalettes">
                ${Object.entries(PALETTES).map(([k, v]) =>
                  `<button type="button" class="kk-info-pal ${k === state.palette ? 'active' : ''}" data-pal="${k}">${v.name}</button>`
                ).join('')}
              </div>
            </div>
          </div>
          <div class="kk-info-side" id="kkInfoSide"></div>
        </div>

        <div class="kk-info-foot">
          <div style="display:flex;gap:8px;">
            <button type="button" class="kk-info-btn" id="kkInfoPng">Export PNG</button>
            <button type="button" class="kk-info-btn" id="kkInfoApply">Apply to Current Slide</button>
          </div>
          <button type="button" class="kk-info-btn primary" id="kkInfoAddSlide">+ Add as New Slide</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlayEl);

    overlayEl.addEventListener('click', e => { if (e.target === overlayEl) closeModal(); });
    overlayEl.querySelector('#kkInfoClose').addEventListener('click', closeModal);
    overlayEl.querySelectorAll('.kk-info-tab').forEach(b => b.addEventListener('click', () => setTab(Number(b.dataset.tab))));
    overlayEl.querySelector('#kkInfoReplay').addEventListener('click', renderPreview);
    overlayEl.querySelectorAll('.kk-info-pal').forEach(b => {
      b.addEventListener('click', () => {
        state.palette = b.dataset.pal;
        overlayEl.querySelectorAll('.kk-info-pal').forEach(x => x.classList.toggle('active', x.dataset.pal === state.palette));
        renderPreview();
      });
    });

    overlayEl.querySelector('#kkInfoPng').addEventListener('click', exportPng);
    overlayEl.querySelector('#kkInfoApply').addEventListener('click', () => {
      const hit = getActiveSlideTarget();
      if (!hit) { toast('Open a PPT presentation or uploaded .pptx first.'); return; }
      mountSvgOnSlide(hit.el, buildCurrentSvg());
      toast('Applied animated infographic to current slide!');
      closeModal();
    });
    overlayEl.querySelector('#kkInfoAddSlide').addEventListener('click', async () => {
      if (!getActiveSlideTarget()) { toast('Open a PPT presentation or uploaded .pptx first.'); return; }
      await addSlideAndWait();
      const hit = getActiveSlideTarget();
      if (hit) {
        mountSvgOnSlide(hit.el, buildCurrentSvg());
        toast('Added animated infographic slide!');
      }
      closeModal();
    });

    return overlayEl;
  }

  function openModal(tabIdx) {
    buildModal();
    overlayEl.classList.add('open');
    setTab(tabIdx || state.tab || 1);
  }

  function closeModal() {
    if (overlayEl) overlayEl.classList.remove('open');
  }

  // =========================================================================
  // 6. AUTO-DOCK INTO KAAKITHAM RIBBON & RIGHT SIDEBAR
  // =========================================================================
  function dockUI() {
    try {
      const anchor = document.querySelector('[data-kk-pres-trigger="1"]') ||
        document.querySelector('[data-kk-fx-trigger="1"]') ||
        document.querySelector('[data-kk-mask-trigger="1"]');
      if (anchor && anchor.parentElement && !anchor.parentElement.querySelector('[data-kk-info-trigger]')) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'kk-info-ribbon-btn';
        btn.setAttribute('data-kk-info-trigger', '1');
        btn.textContent = '📊 Infographics';
        btn.title = 'Animated KPI Cards, Progress Rings, Bar Charts & Roadmaps';
        btn.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); openModal(1); });
        anchor.insertAdjacentElement('afterend', btn);
      }

      const sideAnchor = document.querySelector('.kk-pres-side-card') ||
        document.querySelector('.kk-fx-side-card') ||
        document.querySelector('.kk-side-mask-card');
      if (sideAnchor && sideAnchor.parentElement && !sideAnchor.parentElement.querySelector('.kk-info-side-card')) {
        const card = document.createElement('div');
        card.className = 'kk-info-side-card';
        card.innerHTML = `
          <div style="font-size:11px;font-weight:700;color:#0369a1;">Animated KPIs, Charts & Roadmaps</div>
          <button type="button">📊 Open Infographics Studio</button>
        `;
        card.querySelector('button').addEventListener('click', () => openModal(1));
        sideAnchor.insertAdjacentElement('afterend', card);
      }
    } catch (err) {
      console.warn('[KaakithamInfographics] Dock error:', err);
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
      dockTimer = setTimeout(dockUI, 240);
    });
    obs.observe(document.body, { childList: true, subtree: true });
    console.info('[KaakithamInfographics] Loaded 4 animated infographic widgets.');
  }

  global.KaakithamInfographics = { open: openModal, close: closeModal, dock: dockUI };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);