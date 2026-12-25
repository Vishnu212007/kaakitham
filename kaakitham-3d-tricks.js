/*!
 * Kaakitham 3D PPT Tricks Studio (kaakitham-3d-tricks.js)
 *   1. 3D Text-Through-Subject (Split-Depth Layering Studio):
 *      - Gradient background + Giant bold typography + 3-layer depth sandwich
 *        (Back Subject -> Giant Text -> Split-Cropped Front Subject) so part of
 *        the subject pops in front of the letters while the rest stays behind.
 *      - Includes built-in offline flood-fill Solid Background Remover (canvas)
 *        and built-in demo subjects for instant preview.
 *   2. Animated Drop-Down Ribbon Cards (Curtain Reveal):
 *      - Numbered downward-pointing chevron ribbon headers (01..05) with
 *        3D-shadowed white content cards that slide smoothly down from behind
 *        each ribbon (Auto-Cascade or Click-to-Reveal per ribbon).
 *   Works on both native Kaakitham PPT slides (.doc-page.ppt-slide) and
 *   uploaded PPTX workspace (.kkt-ppt-fit-inner), plus Cinema Presenter.
 */
(function (global) {
  'use strict';

  if (global.__kaakitham3DTricksLoaded) return;
  global.__kaakitham3DTricksLoaded = true;

  // =========================================================================
  // 1. BUILT-IN DEMO SUBJECTS (Crisp SVG data URLs so Tab 1 works instantly)
  // =========================================================================
  function svgToDataUrl(svg) {
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.trim());
  }

  const DEMO_SUBJECTS = {
    dog: {
      label: 'Golden Pup (Demo)',
      url: svgToDataUrl(`
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 460">
          <defs>
            <linearGradient id="fur" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#f6c667"/>
              <stop offset="55%" stop-color="#df9a3c"/>
              <stop offset="100%" stop-color="#b97222"/>
            </linearGradient>
            <linearGradient id="ear" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#c97d28"/>
              <stop offset="100%" stop-color="#8f4f12"/>
            </linearGradient>
            <filter id="sh" x="-15%" y="-10%" width="130%" height="130%">
              <feDropShadow dx="0" dy="10" stdDeviation="10" flood-color="#000" flood-opacity="0.28"/>
            </filter>
          </defs>
          <g filter="url(#sh)">
            <!-- Body -->
            <ellipse cx="210" cy="340" rx="108" ry="92" fill="url(#fur)"/>
            <!-- Chest fluff -->
            <path d="M165 255 Q210 320 255 255 Q235 338 210 348 Q185 338 165 255Z" fill="#fde5b0" opacity="0.88"/>
            <!-- Paws -->
            <ellipse cx="148" cy="418" rx="36" ry="22" fill="#e8ab4e"/>
            <ellipse cx="272" cy="418" rx="36" ry="22" fill="#e8ab4e"/>
            <path d="M132 422v-10M148 424v-12M164 422v-10M256 422v-10M272 424v-12M288 422v-10" stroke="#9e5d18" stroke-width="3" stroke-linecap="round"/>
            <!-- Ears -->
            <path d="M138 130 C92 142 78 212 104 248 C122 270 144 246 146 206Z" fill="url(#ear)"/>
            <path d="M282 130 C328 142 342 212 316 248 C298 270 276 246 274 206Z" fill="url(#ear)"/>
            <!-- Head -->
            <ellipse cx="210" cy="175" rx="86" ry="82" fill="url(#fur)"/>
            <!-- Muzzle -->
            <ellipse cx="210" cy="202" rx="48" ry="38" fill="#fce2a6"/>
            <!-- Eyes -->
            <circle cx="174" cy="162" r="12" fill="#1e1b18"/>
            <circle cx="246" cy="162" r="12" fill="#1e1b18"/>
            <circle cx="178" cy="158" r="4" fill="#fff"/>
            <circle cx="250" cy="158" r="4" fill="#fff"/>
            <!-- Nose -->
            <ellipse cx="210" cy="190" rx="19" ry="13" fill="#231f20"/>
            <ellipse cx="205" cy="186" rx="6" ry="3" fill="#6b7280"/>
            <!-- Happy mouth & tongue -->
            <path d="M186 208 Q210 226 234 208" fill="none" stroke="#3b2614" stroke-width="5" stroke-linecap="round"/>
            <path d="M198 216 Q210 248 222 216Z" fill="#f43f5e"/>
            <line x1="210" y1="216" x2="210" y2="232" stroke="#be123c" stroke-width="2.5"/>
          </g>
        </svg>
      `)
    },
    rocket: {
      label: '3D Rocket (Demo)',
      url: svgToDataUrl(`
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 460">
          <defs>
            <linearGradient id="rb" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stop-color="#f8fafc"/>
              <stop offset="55%" stop-color="#e2e8f0"/>
              <stop offset="100%" stop-color="#94a3b8"/>
            </linearGradient>
            <linearGradient id="rn" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#fb7185"/>
              <stop offset="100%" stop-color="#e11d48"/>
            </linearGradient>
            <linearGradient id="fl" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#fef08a"/>
              <stop offset="55%" stop-color="#f97316"/>
              <stop offset="100%" stop-color="#dc2626"/>
            </linearGradient>
          </defs>
          <!-- Flame -->
          <path d="M150 355 Q180 455 210 355 Q195 390 180 412 Q165 390 150 355Z" fill="url(#fl)"/>
          <!-- Fins -->
          <path d="M118 250 L62 338 L122 325Z" fill="url(#rn)"/>
          <path d="M242 250 L298 338 L238 325Z" fill="url(#rn)"/>
          <!-- Body -->
          <path d="M180 28 C128 96 112 200 124 345 L236 345 C248 200 232 96 180 28Z" fill="url(#rb)"/>
          <!-- Nose cap -->
          <path d="M180 28 C154 62 139 98 132 132 L228 132 C221 98 206 62 180 28Z" fill="url(#rn)"/>
          <!-- Window -->
          <circle cx="180" cy="204" r="36" fill="#0f172a"/>
          <circle cx="180" cy="204" r="26" fill="#38bdf8"/>
          <path d="M166 192 Q176 182 192 188" fill="none" stroke="#e0f2fe" stroke-width="6" stroke-linecap="round"/>
          <!-- Nozzle -->
          <rect x="148" y="340" width="64" height="22" rx="6" fill="#334155"/>
        </svg>
      `)
    },
    trophy: {
      label: 'Gold Trophy (Demo)',
      url: svgToDataUrl(`
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 380 440">
          <defs>
            <linearGradient id="gd" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#fef08a"/>
              <stop offset="45%" stop-color="#f59e0b"/>
              <stop offset="100%" stop-color="#b45309"/>
            </linearGradient>
          </defs>
          <!-- Handles -->
          <path d="M110 95 C52 95 52 200 124 215" fill="none" stroke="#f59e0b" stroke-width="20" stroke-linecap="round"/>
          <path d="M270 95 C328 95 328 200 256 215" fill="none" stroke="#d97706" stroke-width="20" stroke-linecap="round"/>
          <!-- Cup -->
          <path d="M105 64 H275 L258 214 C252 262 222 288 190 288 C158 288 128 262 122 214Z" fill="url(#gd)"/>
          <!-- Stem -->
          <rect x="170" y="284" width="40" height="72" rx="8" fill="#d97706"/>
          <!-- Base -->
          <rect x="115" y="352" width="150" height="28" rx="10" fill="#92400e"/>
          <rect x="92" y="376" width="196" height="34" rx="10" fill="#1e293b"/>
          <rect x="145" y="387" width="90" height="12" rx="6" fill="#fbbf24"/>
          <!-- Star -->
          <polygon points="190,115 204,148 240,151 212,174 221,209 190,190 159,209 168,174 140,151 176,148" fill="#fffbeb" opacity="0.92"/>
        </svg>
      `)
    }
  };

  // =========================================================================
  // 2. PRESETS & STATE
  // =========================================================================
  const BG_PRESETS = [
    { name: 'Sunset Gold',    c1: '#ffb703', c2: '#fb8500', angle: 135 },
    { name: 'Ocean Neon',     c1: '#0ea5e9', c2: '#1d4ed8', angle: 135 },
    { name: 'Midnight Violet',c1: '#4c1d95', c2: '#0f172a', angle: 145 },
    { name: 'Emerald Mint',   c1: '#10b981', c2: '#047857', angle: 135 },
    { name: 'Crimson Fire',   c1: '#f43f5e', c2: '#881337', angle: 135 },
    { name: 'Clean Studio',   c1: '#f8fafc', c2: '#cbd5e1', angle: 160 }
  ];

  const RIBBON_THEMES = {
    emerald: { name: 'Emerald Green (Video)', colors: ['#15803d', '#16a34a', '#22c55e', '#15803d', '#166534'], grad: ['#22c55e', '#15803d'] },
    ocean:   { name: 'Ocean Blue',            colors: ['#0369a1', '#0284c7', '#0ea5e9', '#0369a1', '#075985'], grad: ['#38bdf8', '#0369a1'] },
    indigo:  { name: 'Royal Indigo',          colors: ['#4338ca', '#4f46e5', '#6366f1', '#4338ca', '#3730a3'], grad: ['#818cf8', '#4338ca'] },
    amber:   { name: 'Sunset Amber',          colors: ['#d97706', '#ea580c', '#f59e0b', '#d97706', '#b45309'], grad: ['#fbbf24', '#d97706'] },
    coral:   { name: 'Coral Red',             colors: ['#be123c', '#e11d48', '#f43f5e', '#be123c', '#9f1239'], grad: ['#fb7185', '#be123c'] },
    multi:   { name: 'Multi-Color Spectrum',  colors: ['#16a34a', '#0284c7', '#7c3aed', '#ea580c', '#e11d48'], grad: null }
  };

  const state = {
    tab: 'depth3d', // 'depth3d' | 'ribbons'
    depth: {
      text: 'DOG',
      font: 'Montserrat, "Segoe UI", system-ui, sans-serif',
      fontSize: 190,
      letterSpacing: 8,
      textColor: '#ffffff',
      textShadow: true,
      bg1: '#ffb703',
      bg2: '#fb8500',
      bgAngle: 135,
      imageUrl: DEMO_SUBJECTS.dog.url,
      rawImageUrl: DEMO_SUBJECTS.dog.url,
      splitDir: 'top', // 'top' | 'bottom' | 'left' | 'right'
      splitPct: 52,    // % of subject popping IN FRONT of text
      scale: 92,
      offsetX: 0,
      offsetY: 8,
      bgTolerance: 36,
      showGuide: true,
      animateFloat: true
    },
    ribbons: {
      theme: 'emerald',
      count: 4,
      mode: 'auto',     // 'auto' | 'click'
      durationMs: 650,
      staggerMs: 280,
      bgColor: '#f8fafc',
      cards: [
        { num: '01', title: 'Policy & Trade',     body: 'Shifting global incentives and tariff updates directly reshape pricing strategies and cross-border supply chains.' },
        { num: '02', title: 'Brand Sentiment',    body: 'Consistent visual storytelling builds lasting trust and keeps core audiences engaged across every channel.' },
        { num: '03', title: 'Economic Pressure',  body: 'Higher financing costs push buyers to compare value carefully and seek efficient, high-impact alternatives.' },
        { num: '04', title: 'Product Innovation', body: 'Continuous feature upgrades and fresh design cycles protect long-term market leadership and retention.' },
        { num: '05', title: 'Growth Outlook',     body: 'Focused execution turns market challenges into measurable quarterly milestones and durable momentum.' }
      ]
    }
  };

  let modalEl = null;

  // =========================================================================
  // 3. STYLES
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('kk-3d-styles')) return;
    const style = document.createElement('style');
    style.id = 'kk-3d-styles';
    style.textContent = `
      @keyframes kk3dFloat {
        0%, 100% { transform: translate(-50%, -50%) translateY(0px) scale(var(--kk-sc, 1)); }
        50%      { transform: translate(-50%, -50%) translateY(-6px) scale(var(--kk-sc, 1)); }
      }
      @keyframes kkRibbonDrop {
        0%   { transform: translateY(-108%); opacity: 0; }
        18%  { opacity: 1; }
        100% { transform: translateY(0%); opacity: 1; }
      }

      /* Mounted slide Ribbon Card animations */
      .kk-rc-card-inner {
        transform: translateY(0%);
        transition: transform 0.6s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.45s ease;
      }
      .kk-rc-stage.kk-rc-auto .kk-rc-card-inner {
        transform: translateY(-108%);
        opacity: 0;
        animation: kkRibbonDrop var(--kk-dur, 650ms) cubic-bezier(0.22, 1, 0.36, 1) var(--kk-delay, 0ms) forwards;
      }
      .kk-rc-stage.kk-rc-click .kk-rc-card-inner {
        transform: translateY(-108%);
        opacity: 0;
      }
      .kk-rc-stage.kk-rc-click .kk-rc-col.is-open .kk-rc-card-inner {
        transform: translateY(0%);
        opacity: 1;
      }
      .kk-rc-stage.kk-rc-click .kk-rc-ribbon {
        cursor: pointer;
        transition: transform 0.18s ease, filter 0.18s ease;
      }
      .kk-rc-stage.kk-rc-click .kk-rc-ribbon:hover {
        transform: translateY(2px);
        filter: brightness(1.06);
      }

      /* Modal Shell */
      #kk-3d-modal {
        position: fixed; inset: 0; z-index: 999990;
        background: rgba(15, 23, 42, 0.72); backdrop-filter: blur(6px);
        display: none; align-items: center; justify-content: center;
        padding: 16px; font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
      }
      #kk-3d-modal.open { display: flex; }
      .kk-3d-dialog {
        width: min(1140px, 97vw); max-height: 92vh;
        background: #ffffff; border-radius: 18px; overflow: hidden;
        box-shadow: 0 28px 80px rgba(2, 6, 23, 0.45);
        display: flex; flex-direction: column; color: #0f172a;
      }
      .kk-3d-head {
        display: flex; align-items: center; justify-content: space-between;
        padding: 14px 20px; background: linear-gradient(135deg, #0f172a, #1e293b);
        color: #f8fafc; gap: 12px; flex-wrap: wrap;
      }
      .kk-3d-title { font-size: 16px; font-weight: 800; display: flex; align-items: center; gap: 8px; }
      .kk-3d-tabs { display: flex; gap: 6px; background: rgba(255,255,255,0.1); padding: 4px; border-radius: 10px; }
      .kk-3d-tab {
        border: none; background: transparent; color: #cbd5e1; padding: 7px 14px;
        border-radius: 7px; font-size: 12.5px; font-weight: 700; cursor: pointer;
        transition: all 0.15s ease;
      }
      .kk-3d-tab.active { background: #3b82f6; color: #ffffff; box-shadow: 0 2px 10px rgba(59,130,246,0.45); }
      .kk-3d-close {
        border: none; background: rgba(255,255,255,0.12); color: #fff;
        width: 32px; height: 32px; border-radius: 8px; font-size: 18px; cursor: pointer;
      }
      .kk-3d-close:hover { background: #ef4444; }

      .kk-3d-body {
        display: grid; grid-template-columns: 340px 1fr; flex: 1; min-height: 0; overflow: hidden;
      }
      @media (max-width: 860px) {
        .kk-3d-body { grid-template-columns: 1fr; overflow-y: auto; }
      }
      .kk-3d-sidebar {
        padding: 16px; overflow-y: auto; border-right: 1px solid #e2e8f0;
        background: #f8fafc; display: flex; flex-direction: column; gap: 12px;
      }
      .kk-3d-preview-pane {
        padding: 18px; display: flex; flex-direction: column; align-items: center;
        justify-content: center; gap: 14px; background: #e2e8f0; overflow-y: auto;
      }
      .kk-3d-canvas-frame {
        width: 100%; max-width: 720px; aspect-ratio: 16 / 9;
        border-radius: 12px; overflow: hidden; position: relative;
        box-shadow: 0 18px 46px rgba(15, 23, 42, 0.28); background: #fff;
      }
      .kk-3d-field { display: flex; flex-direction: column; gap: 5px; }
      .kk-3d-field label { font-size: 11.5px; font-weight: 700; color: #334155; display: flex; justify-content: space-between; }
      .kk-3d-field input[type="text"],
      .kk-3d-field textarea,
      .kk-3d-field select {
        width: 100%; box-sizing: border-box; padding: 7px 10px;
        border: 1px solid #cbd5e1; border-radius: 8px; font-size: 12.5px; background: #fff; color: #0f172a;
      }
      .kk-3d-field input[type="range"] { width: 100%; accent-color: #2563eb; cursor: pointer; }
      .kk-3d-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .kk-3d-swatches { display: flex; flex-wrap: wrap; gap: 6px; }
      .kk-3d-swatch {
        width: 28px; height: 22px; border-radius: 6px; border: 2px solid #fff;
        box-shadow: 0 1px 4px rgba(0,0,0,0.22); cursor: pointer;
      }
      .kk-3d-btn {
        border: none; border-radius: 9px; padding: 9px 14px; font-size: 12.5px;
        font-weight: 700; cursor: pointer; display: inline-flex; align-items: center;
        justify-content: center; gap: 6px; transition: transform 0.12s ease, opacity 0.15s ease;
      }
      .kk-3d-btn:hover { transform: translateY(-1px); }
      .kk-3d-btn.primary { background: linear-gradient(135deg, #2563eb, #4f46e5); color: #fff; }
      .kk-3d-btn.success { background: linear-gradient(135deg, #16a34a, #15803d); color: #fff; }
      .kk-3d-btn.ghost   { background: #ffffff; color: #1e293b; border: 1px solid #cbd5e1; }
      .kk-3d-actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
      .kk-3d-card-ed {
        background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px;
        display: flex; flex-direction: column; gap: 6px;
      }
      .kk-3d-tip {
        font-size: 11.5px; color: #475569; background: #eff6ff; border: 1px solid #bfdbfe;
        padding: 8px 10px; border-radius: 8px; line-height: 1.4;
      }
    `;
    document.head.appendChild(style);
  }

  // =========================================================================
  // 4. CLIENT-SIDE FLOOD-FILL BACKGROUND REMOVER (100% OFFLINE)
  // =========================================================================
  function removeSolidBackground(dataUrl, tolerance) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const w = Math.min(img.naturalWidth || 800, 1200);
        const h = Math.round((img.naturalHeight || 800) * (w / (img.naturalWidth || 800)));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const d = imgData.data;

        // Sample 4 corners to determine background color
        const corners = [
          0,
          (w - 1) * 4,
          ((h - 1) * w) * 4,
          ((h - 1) * w + (w - 1)) * 4
        ];
        let br = 0, bg = 0, bb = 0;
        for (const c of corners) { br += d[c]; bg += d[c + 1]; bb += d[c + 2]; }
        br /= 4; bg /= 4; bb /= 4;

        const tol = Math.max(8, Math.min(140, tolerance || 36));
        const tolSq = tol * tol * 3;
        const visited = new Uint8Array(w * h);
        const stack = [0, w - 1, (h - 1) * w, h * w - 1];

        while (stack.length) {
          const idx = stack.pop();
          if (idx < 0 || idx >= w * h || visited[idx]) continue;
          visited[idx] = 1;
          const p = idx * 4;
          if (d[p + 3] === 0) continue;
          const dr = d[p] - br, dg = d[p + 1] - bg, db = d[p + 2] - bb;
          const distSq = dr * dr + dg * dg + db * db;
          if (distSq <= tolSq) {
            // Soft feather near threshold
            d[p + 3] = distSq > tolSq * 0.65 ? Math.round(d[p + 3] * 0.35) : 0;
            const x = idx % w;
            const y = (idx - x) / w;
            if (x > 0) stack.push(idx - 1);
            if (x < w - 1) stack.push(idx + 1);
            if (y > 0) stack.push(idx - w);
            if (y < h - 1) stack.push(idx + w);
          }
        }
        ctx.putImageData(imgData, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = reject;
      img.src = dataUrl;
    });
  }

  // =========================================================================
  // 5. MARKUP BUILDERS (3D DEPTH SANDWICH & ANIMATED RIBBON CARDS)
  // =========================================================================
  function escHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function getClipInset(dir, pct) {
    const p = Math.max(0, Math.min(100, Number(pct) || 50));
    if (dir === 'top')    return `inset(0% 0% ${100 - p}% 0%)`;
    if (dir === 'bottom') return `inset(${100 - p}% 0% 0% 0%)`;
    if (dir === 'left')   return `inset(0% ${100 - p}% 0% 0%)`;
    return `inset(0% 0% 0% ${100 - p}%)`; // right
  }

  function build3DDepthHtml(forPreview) {
    const d = state.depth;
    const clip = getClipInset(d.splitDir, d.splitPct);
    const leftPct = 50 + Number(d.offsetX);
    const topPct  = 50 + Number(d.offsetY);
    const sc = (Number(d.scale) / 100).toFixed(2);
    const animStyle = d.animateFloat
      ? `animation: kk3dFloat 4.2s ease-in-out infinite;`
      : `transform: translate(-50%, -50%) scale(${sc});`;
    const shadow = d.textShadow ? '0 14px 36px rgba(0,0,0,0.28)' : 'none';

    let guideHtml = '';
    if (forPreview && d.showGuide) {
      const isHoriz = d.splitDir === 'top' || d.splitDir === 'bottom';
      const pos = d.splitDir === 'top' || d.splitDir === 'left' ? d.splitPct : (100 - d.splitPct);
      guideHtml = isHoriz
        ? `<div style="position:absolute;left:0;right:0;top:${pos}%;height:0;border-top:2px dashed rgba(255,255,255,0.85);z-index:20;pointer-events:none;box-shadow:0 0 8px rgba(0,0,0,0.5);">
             <span style="position:absolute;right:10px;top:-11px;background:rgba(15,23,42,0.85);color:#fff;font-size:10px;font-weight:700;padding:2px 7px;border-radius:99px;">3D Split Line (${d.splitPct}%)</span>
           </div>`
        : `<div style="position:absolute;top:0;bottom:0;left:${pos}%;width:0;border-left:2px dashed rgba(255,255,255,0.85);z-index:20;pointer-events:none;box-shadow:0 0 8px rgba(0,0,0,0.5);"></div>`;
    }

    return `
      <div class="kk-3d-stage" style="position:relative;width:100%;height:100%;overflow:hidden;user-select:none;
        background:linear-gradient(${d.bgAngle}deg, ${d.bg1}, ${d.bg2});">
        <!-- Layer 1: Subject BEHIND text -->
        <img src="${d.imageUrl}" alt="Subject back" style="position:absolute;left:${leftPct}%;top:${topPct}%;
          max-height:86%;max-width:78%;object-fit:contain;z-index:2;pointer-events:none;--kk-sc:${sc};${animStyle}" />
        <!-- Layer 2: Giant Bold Keyword -->
        <div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;z-index:5;pointer-events:none;padding:0 4%;">
          <div style="font-family:${d.font};font-size:clamp(42px, ${Math.round(d.fontSize * 0.145)}cqw, ${d.fontSize}px);
            font-weight:900;letter-spacing:${d.letterSpacing}px;color:${d.textColor};line-height:0.95;
            text-align:center;text-shadow:${shadow};white-space:nowrap;">${escHtml(d.text)}</div>
        </div>
        <!-- Layer 3: Split-Cropped Subject IN FRONT of text -->
        <img src="${d.imageUrl}" alt="Subject front" style="position:absolute;left:${leftPct}%;top:${topPct}%;
          max-height:86%;max-width:78%;object-fit:contain;z-index:8;pointer-events:none;
          clip-path:${clip};-webkit-clip-path:${clip};--kk-sc:${sc};${animStyle}" />
        ${guideHtml}
      </div>`;
  }

  function buildRibbonCardsHtml() {
    const r = state.ribbons;
    const theme = RIBBON_THEMES[r.theme] || RIBBON_THEMES.emerald;
    const cards = r.cards.slice(0, r.count);
    const modeClass = r.mode === 'click' ? 'kk-rc-click' : 'kk-rc-auto';

    const colsHtml = cards.map((card, idx) => {
      const baseColor = theme.colors[idx % theme.colors.length];
      const ribbonBg = theme.grad
        ? `linear-gradient(135deg, ${theme.grad[0]}, ${theme.grad[1]})`
        : `linear-gradient(135deg, ${baseColor}, ${baseColor}dd)`;
      const delay = idx * r.staggerMs;

      return `
        <div class="kk-rc-col" data-rc-idx="${idx}" style="position:relative;flex:1;min-width:0;display:flex;flex-direction:column;height:100%;">
          <!-- Top white curtain mask so sliding card emerges cleanly from behind ribbon -->
          <div style="position:relative;z-index:12;background:${r.bgColor};padding-top:2%;">
            <div class="kk-rc-ribbon" data-rc-toggle="${idx}" title="${r.mode === 'click' ? 'Click to reveal card' : ''}"
              style="position:relative;height:clamp(54px, 11cqh, 88px);background:${ribbonBg};
              clip-path:polygon(0% 0%, 100% 0%, 100% 72%, 50% 100%, 0% 72%);
              -webkit-clip-path:polygon(0% 0%, 100% 0%, 100% 72%, 50% 100%, 0% 72%);
              display:flex;align-items:center;justify-content:center;padding-bottom:10px;
              box-shadow:0 8px 18px rgba(15,23,42,0.16);color:#ffffff;">
              <span style="font-size:clamp(18px, 3.2cqw, 30px);font-weight:900;letter-spacing:1px;text-shadow:0 2px 6px rgba(0,0,0,0.22);">
                ${escHtml(card.num)}
              </span>
            </div>
          </div>
          <!-- Card Pocket (overflow hidden so card drops cleanly out from behind ribbon) -->
          <div style="position:relative;flex:1;overflow:hidden;margin-top:-18px;padding:0 4px 10px 4px;z-index:4;">
            <div class="kk-rc-card-inner" style="--kk-dur:${r.durationMs}ms;--kk-delay:${delay}ms;
              background:#ffffff;border-radius:0 0 14px 14px;border:1px solid #e2e8f0;border-top:none;
              height:100%;box-sizing:border-box;padding:28px 14px 14px 14px;
              box-shadow:0 12px 28px rgba(15,23,42,0.10);display:flex;flex-direction:column;align-items:center;text-align:center;gap:8px;">
              <div style="font-size:clamp(12px, 1.8cqw, 17px);font-weight:800;color:#0f172a;line-height:1.25;">
                ${escHtml(card.title)}
              </div>
              <div style="width:28px;height:3px;border-radius:99px;background:${baseColor};opacity:0.85;"></div>
              <div style="font-size:clamp(10px, 1.25cqw, 13px);color:#475569;line-height:1.45;overflow:hidden;">
                ${escHtml(card.body)}
              </div>
            </div>
          </div>
        </div>`;
    }).join('');

    const hintBadge = r.mode === 'click'
      ? `<div style="position:absolute;bottom:8px;left:50%;transform:translateX(-50%);font-size:11px;font-weight:700;color:#64748b;background:rgba(255,255,255,0.9);padding:3px 10px;border-radius:99px;border:1px solid #e2e8f0;pointer-events:none;">Click any numbered ribbon (01–0${r.count}) to drop its card</div>`
      : '';

    return `
      <div class="kk-rc-stage ${modeClass}" style="position:relative;width:100%;height:100%;box-sizing:border-box;
        background:${r.bgColor};padding:6% 4.5% 7% 4.5%;display:flex;gap:clamp(8px, 1.8cqw, 18px);
        container-type:inline-size;font-family:'Segoe UI',system-ui,-apple-system,sans-serif;overflow:hidden;">
        ${colsHtml}
        ${hintBadge}
      </div>`;
  }

  function wireRibbonInteractions(container) {
    const stage = container.querySelector('.kk-rc-stage');
    if (!stage) return;
    stage.querySelectorAll('[data-rc-toggle]').forEach(btn => {
      btn.addEventListener('click', e => {
        if (!stage.classList.contains('kk-rc-click')) return;
        e.stopPropagation();
        const col = btn.closest('.kk-rc-col');
        if (col) col.classList.toggle('is-open');
      });
    });
  }

  function replayRibbonAnimation(container) {
    const stage = container.querySelector('.kk-rc-stage');
    if (!stage) return;
    if (stage.classList.contains('kk-rc-click')) {
      const cols = Array.from(stage.querySelectorAll('.kk-rc-col'));
      cols.forEach(c => c.classList.remove('is-open'));
      cols.forEach((c, i) => {
        setTimeout(() => c.classList.add('is-open'), 120 + i * state.ribbons.staggerMs);
      });
      return;
    }
    stage.querySelectorAll('.kk-rc-card-inner').forEach(el => {
      el.style.animation = 'none';
      void el.offsetHeight;
      el.style.animation = '';
    });
  }

  // =========================================================================
  // 6. SLIDE INSERTION (DUAL ENGINE: NATIVE PPT + UPLOADED PPTX WORKSPACE)
  // =========================================================================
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
    wrap.dataset.kk3dType = mode;
    wrap.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:25;overflow:hidden;pointer-events:auto;container-type:inline-size;';

    const contentHtml = mode === 'depth3d' ? build3DDepthHtml(false) : buildRibbonCardsHtml();
    const replayBtn = mode === 'ribbons'
      ? `<button type="button" data-act="replay" style="border:none;border-radius:5px;padding:4px 8px;font-size:11px;font-weight:700;color:#fff;background:#16a34a;cursor:pointer;">▶ Replay</button>`
      : '';

    wrap.innerHTML = contentHtml + `
      <div class="kk-fx-slide-bar" style="position:absolute;top:8px;right:8px;z-index:35;display:flex;gap:5px;background:rgba(15,23,42,.82);padding:4px 7px;border-radius:8px;">
        ${replayBtn}
        <button type="button" data-act="edit" style="border:none;border-radius:5px;padding:4px 8px;font-size:11px;font-weight:700;color:#fff;background:#2563eb;cursor:pointer;">Edit 3D Trick</button>
        <button type="button" data-act="remove" style="border:none;border-radius:5px;padding:4px 8px;font-size:11px;font-weight:700;color:#fff;background:#ef4444;cursor:pointer;">×</button>
      </div>`;

    if (mode === 'ribbons') wireRibbonInteractions(wrap);
    const rep = wrap.querySelector('[data-act="replay"]');
    if (rep) rep.addEventListener('click', e => { e.stopPropagation(); replayRibbonAnimation(wrap); });
    wrap.querySelector('[data-act="edit"]').addEventListener('click', e => {
      e.stopPropagation(); openModal(mode);
    });
    wrap.querySelector('[data-act="remove"]').addEventListener('click', e => {
      e.stopPropagation(); wrap.remove();
    });

    targetEl.appendChild(wrap);
  }

  async function insertCurrent(onNewSlide) {
    if (onNewSlide) await addSlideAndWait();
    const hit = getActiveSlideTarget();
    mountOnSlide(hit ? hit.el : null, state.tab);
    closeModal();
  }

  // =========================================================================
  // 7. HIGH-RES 1920x1080 PNG EXPORT FOR 3D DEPTH SLIDE
  // =========================================================================
  function export3DPng() {
    const d = state.depth;
    const W = 1920, H = 1080;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');

    // Gradient background
    const rad = (d.bgAngle - 90) * Math.PI / 180;
    const x1 = W / 2 - Math.cos(rad) * W / 2;
    const y1 = H / 2 - Math.sin(rad) * H / 2;
    const x2 = W / 2 + Math.cos(rad) * W / 2;
    const y2 = H / 2 + Math.sin(rad) * H / 2;
    const grad = ctx.createLinearGradient(x1, y1, x2, y2);
    grad.addColorStop(0, d.bg1);
    grad.addColorStop(1, d.bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const sc = d.scale / 100;
      const maxH = H * 0.86 * sc;
      const maxW = W * 0.78 * sc;
      const ratio = Math.min(maxW / (img.naturalWidth || 400), maxH / (img.naturalHeight || 400));
      const dw = (img.naturalWidth || 400) * ratio;
      const dh = (img.naturalHeight || 400) * ratio;
      const dx = W * (0.5 + d.offsetX / 100) - dw / 2;
      const dy = H * (0.5 + d.offsetY / 100) - dh / 2;

      // 1. Back Subject
      ctx.drawImage(img, dx, dy, dw, dh);

      // 2. Giant Text
      ctx.save();
      const px = Math.round(d.fontSize * 2.1);
      ctx.font = `900 ${px}px ${d.font}`;
      ctx.fillStyle = d.textColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (d.textShadow) {
        ctx.shadowColor = 'rgba(0,0,0,0.28)';
        ctx.shadowBlur = 32;
        ctx.shadowOffsetY = 14;
      }
      ctx.fillText(d.text, W / 2, H / 2);
      ctx.restore();

      // 3. Front Split-Cropped Subject
      ctx.save();
      const p = d.splitPct / 100;
      ctx.beginPath();
      if (d.splitDir === 'top')    ctx.rect(dx, dy, dw, dh * p);
      if (d.splitDir === 'bottom') ctx.rect(dx, dy + dh * (1 - p), dw, dh * p);
      if (d.splitDir === 'left')   ctx.rect(dx, dy, dw * p, dh);
      if (d.splitDir === 'right')  ctx.rect(dx + dw * (1 - p), dy, dw * p, dh);
      ctx.clip();
      ctx.drawImage(img, dx, dy, dw, dh);
      ctx.restore();

      const a = document.createElement('a');
      a.download = `kaakitham-3d-${(d.text || 'slide').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
      a.href = canvas.toDataURL('image/png');
      a.click();
    };
    img.src = d.imageUrl;
  }

  // =========================================================================
  // 8. MODAL UI & LIVE BINDINGS
  // =========================================================================
  function renderSidebar() {
    const sb = modalEl.querySelector('.kk-3d-sidebar');
    if (state.tab === 'depth3d') {
      const d = state.depth;
      const swatchHtml = BG_PRESETS.map((p, i) =>
        `<button type="button" class="kk-3d-swatch" data-bg-preset="${i}" title="${p.name}"
          style="background:linear-gradient(${p.angle}deg,${p.c1},${p.c2});"></button>`
      ).join('');
      const demoOpts = Object.entries(DEMO_SUBJECTS).map(([k, v]) =>
        `<button type="button" class="kk-3d-btn ghost" data-demo="${k}" style="padding:5px 8px;font-size:11px;">${v.label}</button>`
      ).join('');

      sb.innerHTML = `
        <div class="kk-3d-tip">
          <strong>3D Depth Trick:</strong> Upload a cutout PNG (or any photo + click <em>Remove Solid BG</em>), then drag the <strong>3D Split Line</strong> so the top of your subject pops in front of the letters while the lower part stays behind!
        </div>

        <div class="kk-3d-field">
          <label>Keyword Text</label>
          <input type="text" id="kk3d-text" value="${escHtml(d.text)}" placeholder="DOG" />
        </div>

        <div class="kk-3d-row">
          <div class="kk-3d-field">
            <label>Font Style</label>
            <select id="kk3d-font">
              <option value='Montserrat, "Segoe UI", system-ui, sans-serif' ${d.font.includes('Montserrat') ? 'selected' : ''}>Montserrat Bold</option>
              <option value='Impact, "Arial Black", sans-serif' ${d.font.includes('Impact') ? 'selected' : ''}>Impact Heavy</option>
              <option value='Poppins, "Segoe UI", sans-serif' ${d.font.includes('Poppins') ? 'selected' : ''}>Poppins Geometric</option>
              <option value='Georgia, "Times New Roman", serif' ${d.font.includes('Georgia') ? 'selected' : ''}>Editorial Serif</option>
            </select>
          </div>
          <div class="kk-3d-field">
            <label>Text Size <span id="kk3d-fs-val">${d.fontSize}</span></label>
            <input type="range" id="kk3d-fs" min="80" max="260" value="${d.fontSize}" />
          </div>
        </div>

        <div class="kk-3d-field">
          <label>Background Gradient</label>
          <div class="kk-3d-swatches">${swatchHtml}</div>
          <div class="kk-3d-row" style="margin-top:4px;">
            <input type="color" id="kk3d-bg1" value="${d.bg1}" style="width:100%;height:30px;border:none;cursor:pointer;" />
            <input type="color" id="kk3d-bg2" value="${d.bg2}" style="width:100%;height:30px;border:none;cursor:pointer;" />
          </div>
        </div>

        <div class="kk-3d-field">
          <label>Subject Image (PNG Cutout or Photo)</label>
          <input type="file" id="kk3d-file" accept="image/*" style="font-size:11.5px;" />
          <div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:4px;">${demoOpts}</div>
          <div style="display:flex;gap:6px;align-items:center;margin-top:4px;">
            <button type="button" class="kk-3d-btn ghost" id="kk3d-rmbg" style="flex:1;padding:6px 8px;font-size:11.5px;">✨ Remove Solid BG</button>
            <input type="range" id="kk3d-tol" min="12" max="110" value="${d.bgTolerance}" title="Background removal tolerance" style="width:86px;" />
          </div>
        </div>

        <div class="kk-3d-row">
          <div class="kk-3d-field">
            <label>Pop-In-Front Side</label>
            <select id="kk3d-dir">
              <option value="top" ${d.splitDir === 'top' ? 'selected' : ''}>Top Pops Over</option>
              <option value="bottom" ${d.splitDir === 'bottom' ? 'selected' : ''}>Bottom Pops Over</option>
              <option value="left" ${d.splitDir === 'left' ? 'selected' : ''}>Left Pops Over</option>
              <option value="right" ${d.splitDir === 'right' ? 'selected' : ''}>Right Pops Over</option>
            </select>
          </div>
          <div class="kk-3d-field">
            <label>3D Split Line <span id="kk3d-sp-val">${d.splitPct}%</span></label>
            <input type="range" id="kk3d-sp" min="0" max="100" value="${d.splitPct}" />
          </div>
        </div>

        <div class="kk-3d-row">
          <div class="kk-3d-field">
            <label>Subject Scale <span id="kk3d-sc-val">${d.scale}%</span></label>
            <input type="range" id="kk3d-sc" min="40" max="150" value="${d.scale}" />
          </div>
          <div class="kk-3d-field">
            <label>Vertical Pos <span id="kk3d-oy-val">${d.offsetY}%</span></label>
            <input type="range" id="kk3d-oy" min="-30" max="30" value="${d.offsetY}" />
          </div>
        </div>

        <div class="kk-3d-row" style="font-size:12px;color:#334155;">
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
            <input type="checkbox" id="kk3d-guide" ${d.showGuide ? 'checked' : ''} /> Show Split Guide
          </label>
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
            <input type="checkbox" id="kk3d-float" ${d.animateFloat ? 'checked' : ''} /> Subtle 3D Float
          </label>
        </div>
      `;

      // Bind Depth controls
      sb.querySelector('#kk3d-text').oninput = e => { d.text = e.target.value; renderPreview(); };
      sb.querySelector('#kk3d-font').onchange = e => { d.font = e.target.value; renderPreview(); };
      sb.querySelector('#kk3d-fs').oninput = e => { d.fontSize = +e.target.value; sb.querySelector('#kk3d-fs-val').textContent = d.fontSize; renderPreview(); };
      sb.querySelector('#kk3d-bg1').oninput = e => { d.bg1 = e.target.value; renderPreview(); };
      sb.querySelector('#kk3d-bg2').oninput = e => { d.bg2 = e.target.value; renderPreview(); };
      sb.querySelector('#kk3d-dir').onchange = e => { d.splitDir = e.target.value; renderPreview(); };
      sb.querySelector('#kk3d-sp').oninput = e => { d.splitPct = +e.target.value; sb.querySelector('#kk3d-sp-val').textContent = d.splitPct + '%'; renderPreview(); };
      sb.querySelector('#kk3d-sc').oninput = e => { d.scale = +e.target.value; sb.querySelector('#kk3d-sc-val').textContent = d.scale + '%'; renderPreview(); };
      sb.querySelector('#kk3d-oy').oninput = e => { d.offsetY = +e.target.value; sb.querySelector('#kk3d-oy-val').textContent = d.offsetY + '%'; renderPreview(); };
      sb.querySelector('#kk3d-tol').oninput = e => { d.bgTolerance = +e.target.value; };
      sb.querySelector('#kk3d-guide').onchange = e => { d.showGuide = e.target.checked; renderPreview(); };
      sb.querySelector('#kk3d-float').onchange = e => { d.animateFloat = e.target.checked; renderPreview(); };

      sb.querySelectorAll('[data-bg-preset]').forEach(btn => {
        btn.onclick = () => {
          const p = BG_PRESETS[+btn.dataset.bgPreset];
          d.bg1 = p.c1; d.bg2 = p.c2; d.bgAngle = p.angle;
          sb.querySelector('#kk3d-bg1').value = d.bg1;
          sb.querySelector('#kk3d-bg2').value = d.bg2;
          renderPreview();
        };
      });

      sb.querySelectorAll('[data-demo]').forEach(btn => {
        btn.onclick = () => {
          const key = btn.dataset.demo;
          d.imageUrl = DEMO_SUBJECTS[key].url;
          d.rawImageUrl = d.imageUrl;
          if (key === 'dog') d.text = 'DOG';
          if (key === 'rocket') d.text = 'LAUNCH';
          if (key === 'trophy') d.text = 'WIN';
          sb.querySelector('#kk3d-text').value = d.text;
          renderPreview();
        };
      });

      sb.querySelector('#kk3d-file').onchange = e => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const fr = new FileReader();
        fr.onload = () => {
          d.rawImageUrl = fr.result;
          d.imageUrl = fr.result;
          renderPreview();
        };
        fr.readAsDataURL(file);
      };

      sb.querySelector('#kk3d-rmbg').onclick = async () => {
        try {
          d.imageUrl = await removeSolidBackground(d.rawImageUrl, d.bgTolerance);
          renderPreview();
        } catch (err) {
          alert('Could not remove background on this image.');
        }
      };
    } else {
      const r = state.ribbons;
      const themeOpts = Object.entries(RIBBON_THEMES).map(([k, v]) =>
        `<option value="${k}" ${r.theme === k ? 'selected' : ''}>${v.name}</option>`
      ).join('');
      const cardEditors = r.cards.slice(0, r.count).map((c, idx) => `
        <div class="kk-3d-card-ed">
          <div style="display:grid;grid-template-columns:56px 1fr;gap:6px;">
            <input type="text" data-rc-num="${idx}" value="${escHtml(c.num)}" placeholder="0${idx + 1}" />
            <input type="text" data-rc-title="${idx}" value="${escHtml(c.title)}" placeholder="Card title" />
          </div>
          <textarea rows="2" data-rc-body="${idx}" placeholder="Card description">${escHtml(c.body)}</textarea>
        </div>
      `).join('');

      sb.innerHTML = `
        <div class="kk-3d-tip">
          <strong>Drop-Down Ribbon Cards:</strong> Each white card slides smoothly out from behind its numbered chevron header — either automatically in sequence or on click during presentations.
        </div>

        <div class="kk-3d-row">
          <div class="kk-3d-field">
            <label>Card Count</label>
            <select id="kkrc-count">
              <option value="3" ${r.count === 3 ? 'selected' : ''}>3 Cards</option>
              <option value="4" ${r.count === 4 ? 'selected' : ''}>4 Cards (Video)</option>
              <option value="5" ${r.count === 5 ? 'selected' : ''}>5 Cards</option>
            </select>
          </div>
          <div class="kk-3d-field">
            <label>Ribbon Color</label>
            <select id="kkrc-theme">${themeOpts}</select>
          </div>
        </div>

        <div class="kk-3d-row">
          <div class="kk-3d-field">
            <label>Reveal Mode</label>
            <select id="kkrc-mode">
              <option value="auto" ${r.mode === 'auto' ? 'selected' : ''}>Auto-Cascade</option>
              <option value="click" ${r.mode === 'click' ? 'selected' : ''}>Click Each Ribbon</option>
            </select>
          </div>
          <div class="kk-3d-field">
            <label>Stagger Delay <span id="kkrc-st-val">${r.staggerMs}ms</span></label>
            <input type="range" id="kkrc-stagger" min="100" max="700" step="20" value="${r.staggerMs}" />
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:8px;">
          ${cardEditors}
        </div>
      `;

      sb.querySelector('#kkrc-count').onchange = e => { r.count = +e.target.value; renderSidebar(); renderPreview(); };
      sb.querySelector('#kkrc-theme').onchange = e => { r.theme = e.target.value; renderPreview(); };
      sb.querySelector('#kkrc-mode').onchange = e => { r.mode = e.target.value; renderPreview(); };
      sb.querySelector('#kkrc-stagger').oninput = e => {
        r.staggerMs = +e.target.value;
        sb.querySelector('#kkrc-st-val').textContent = r.staggerMs + 'ms';
        renderPreview();
      };
      sb.querySelectorAll('[data-rc-num]').forEach(inp => {
        inp.oninput = e => { r.cards[+inp.dataset.rcNum].num = e.target.value; renderPreview(); };
      });
      sb.querySelectorAll('[data-rc-title]').forEach(inp => {
        inp.oninput = e => { r.cards[+inp.dataset.rcTitle].title = e.target.value; renderPreview(); };
      });
      sb.querySelectorAll('[data-rc-body]').forEach(inp => {
        inp.oninput = e => { r.cards[+inp.dataset.rcBody].body = e.target.value; renderPreview(); };
      });
    }
  }

  function renderPreview() {
    const frame = modalEl.querySelector('.kk-3d-canvas-frame');
    const extraBtn = modalEl.querySelector('#kk3d-extra-btn');
    if (state.tab === 'depth3d') {
      frame.style.containerType = 'inline-size';
      frame.innerHTML = build3DDepthHtml(true);
      extraBtn.textContent = '⬇ Export 1080p PNG';
      extraBtn.onclick = export3DPng;
    } else {
      frame.innerHTML = buildRibbonCardsHtml();
      wireRibbonInteractions(frame);
      extraBtn.textContent = '▶ Replay Drop-Down';
      extraBtn.onclick = () => replayRibbonAnimation(frame);
    }
  }

  function ensureModal() {
    if (modalEl) return modalEl;
    injectStyles();
    modalEl = document.createElement('div');
    modalEl.id = 'kk-3d-modal';
    modalEl.innerHTML = `
      <div class="kk-3d-dialog" role="dialog" aria-label="Kaakitham 3D PPT Tricks">
        <div class="kk-3d-head">
          <div class="kk-3d-title">🧊 3D PPT Tricks Studio</div>
          <div class="kk-3d-tabs">
            <button type="button" class="kk-3d-tab active" data-tab="depth3d">🧊 3D Text-Through-Subject</button>
            <button type="button" class="kk-3d-tab" data-tab="ribbons">🎀 Animated Ribbon Cards</button>
          </div>
          <button type="button" class="kk-3d-close" aria-label="Close">×</button>
        </div>
        <div class="kk-3d-body">
          <div class="kk-3d-sidebar"></div>
          <div class="kk-3d-preview-pane">
            <div class="kk-3d-canvas-frame"></div>
            <div class="kk-3d-actions">
              <button type="button" class="kk-3d-btn primary" id="kk3d-ins-cur">✨ Insert on Active Slide</button>
              <button type="button" class="kk-3d-btn success" id="kk3d-ins-new">➕ Insert on New Slide</button>
              <button type="button" class="kk-3d-btn ghost" id="kk3d-extra-btn">⬇ Export 1080p PNG</button>
            </div>
          </div>
        </div>
      </div>`;

    modalEl.addEventListener('click', e => { if (e.target === modalEl) closeModal(); });
    modalEl.querySelector('.kk-3d-close').onclick = closeModal;
    modalEl.querySelectorAll('.kk-3d-tab').forEach(btn => {
      btn.onclick = () => switchTab(btn.dataset.tab);
    });
    modalEl.querySelector('#kk3d-ins-cur').onclick = () => insertCurrent(false);
    modalEl.querySelector('#kk3d-ins-new').onclick = () => insertCurrent(true);

    document.body.appendChild(modalEl);
    return modalEl;
  }

  function switchTab(tab) {
    state.tab = tab === 'ribbons' ? 'ribbons' : 'depth3d';
    ensureModal();
    modalEl.querySelectorAll('.kk-3d-tab').forEach(b => {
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
    if (modalEl) modalEl.classList.remove('open');
  }

  // Expose public API for Pro Studio Hub & direct calls
  global.Kaakitham3DTricks = {
    open: openModal,
    open3DDepth: () => openModal('depth3d'),
    openRibbonCards: () => openModal('ribbons'),
    close: closeModal
  };
})(window);