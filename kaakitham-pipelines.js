/*!
 * Kaakitham Pipelines v1.0.0 — Saved 1-Click Offline PDF Workflow Recipes
 * Chain Sanitize, Scrub XMP Metadata, Watermark, Print Lab (N-Up/Booklet/Crop),
 * and Target-KB Compression across single or batch PDFs locally (0 B uploaded).
 * Built on KaakithamCore + KaakithamPrintLab (v1.8.0).
 */
(function (global) {
  'use strict';

  if (global.KaakithamPipelines && global.KaakithamPipelines.__LOADED__) return;

  const STORAGE_KEY = 'kk_pipelines_custom_v1';

  const BUILTIN_RECIPES = [
    {
      id: 'portal',
      icon: '🎓',
      name: 'Exam Portal Ready',
      desc: 'Sanitize → Scrub XMP → Compress ≤ 200 KB',
      builtin: true,
      steps: [
        { type: 'sanitize', stripLinks: false },
        { type: 'scrub' },
        { type: 'compress', targetKb: 200 }
      ]
    },
    {
      id: 'privacy',
      icon: '🛡️',
      name: 'Privacy Clean Share',
      desc: 'Strip JS/Links → Wipe XMP Metadata',
      builtin: true,
      steps: [
        { type: 'sanitize', stripLinks: true },
        { type: 'scrub' }
      ]
    },
    {
      id: 'notes2up',
      icon: '📄',
      name: 'Print-Saving 2-Up Notes',
      desc: '2-Up Landscape (-50% paper) → Scrub XMP',
      builtin: true,
      steps: [
        { type: 'printlab', mode: '2up', drawBorders: true, gutter: 12 },
        { type: 'scrub' }
      ]
    },
    {
      id: 'verified',
      icon: '🏷️',
      name: 'Verified Official Copy',
      desc: 'Watermark → Scrub XMP → Compress ≤ 500 KB',
      builtin: true,
      steps: [
        { type: 'watermark', text: 'VERIFIED COPY' },
        { type: 'scrub' },
        { type: 'compress', targetKb: 500 }
      ]
    }
  ];

  const STEP_META = {
    sanitize: { icon: '🧹', label: 'Sanitize PDF (Strip JS & Actions)' },
    scrub: { icon: '🛡️', label: 'Scrub Hidden XMP Metadata' },
    watermark: { icon: '🏷️', label: 'Diagonal Watermark Stamp' },
    printlab: { icon: '🖨️', label: 'Print Lab Layout (N-Up / Booklet / Crop)' },
    compress: { icon: '📉', label: 'Compress to Target-KB' }
  };

  const state = {
    isOpen: false,
    running: false,
    activeRecipeId: 'portal',
    customRecipes: [],
    steps: JSON.parse(JSON.stringify(BUILTIN_RECIPES[0].steps)),
    files: [], // { name, bytes, size }
    results: []
  };

  function getCore() {
    return global.KaakithamCore || null;
  }

  function formatBytes(b) {
    const core = getCore();
    if (core && typeof core.formatBytes === 'function') return core.formatBytes(b);
    if (!b || b < 1024) return (b || 0) + ' B';
    if (b < 1024 * 1024) return (b / 1024).toFixed(1) + ' KB';
    return (b / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function escHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function loadCustomRecipes() {
    try {
      const raw = global.localStorage && global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) state.customRecipes = parsed;
    } catch (_) {}
  }

  function saveCustomRecipes() {
    try {
      global.localStorage && global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state.customRecipes));
    } catch (_) {}
  }

  function allRecipes() {
    return BUILTIN_RECIPES.concat(state.customRecipes);
  }

  async function executeStepsOnBytes(inputBytes, steps) {
    const core = getCore();
    let current = inputBytes instanceof Uint8Array ? inputBytes : new Uint8Array(inputBytes);
    const trace = [];

    for (let i = 0; i < steps.length; i++) {
      const st = steps[i];
      if (!st || !st.type) continue;
      if (st.type === 'sanitize' && core && core.sanitizePdf) {
        const r = await core.sanitizePdf(current, { stripLinks: !!st.stripLinks, scrubMeta: false });
        current = r.bytes;
        trace.push(`Sanitize (${r.removedCount})`);
      } else if (st.type === 'scrub' && core && core.scrubMetadata) {
        const r = await core.scrubMetadata(current);
        current = r.bytes;
        trace.push(`Scrub (${r.removedCount})`);
      } else if (st.type === 'watermark' && core && core.stampWatermark) {
        const r = await core.stampWatermark(current, st.text || 'CONFIDENTIAL', { skipFirst: false });
        current = r.bytes;
        trace.push(`Watermark (${r.stamped}p)`);
      } else if (st.type === 'printlab' && global.KaakithamPrintLab && global.KaakithamPrintLab.runStep) {
        current = await global.KaakithamPrintLab.runStep(current, {
          mode: st.mode || '2up',
          gutter: st.gutter || 12,
          cropPct: st.cropPct || 8,
          drawBorders: st.drawBorders !== false,
          sanitize: false
        });
        trace.push(`PrintLab (${st.mode || '2up'})`);
      } else if (st.type === 'compress' && core && core.compressToTargetKb) {
        const r = await core.compressToTargetKb(current, st.targetKb || 500);
        current = r.bytes;
        trace.push(`Target-KB (${r.note})`);
      }
    }
    return { bytes: current, trace };
  }

  function injectStyles() {
    if (document.getElementById('kk-pipe-style')) return;
    const style = document.createElement('style');
    style.id = 'kk-pipe-style';
    style.textContent = `
      #kk-pipe-backdrop {
        position: fixed; inset: 0; z-index: 100066;
        background: rgba(15, 23, 42, 0.64); backdrop-filter: blur(10px);
        display: none; align-items: center; justify-content: center; padding: 18px;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      }
      #kk-pipe-backdrop.open { display: flex; }
      .kk-pipe-modal {
        width: min(1060px, 96vw); height: min(800px, 92vh);
        background: #ffffff; color: #0f172a; border-radius: 18px;
        box-shadow: 0 28px 80px rgba(15,23,42,0.35), 0 0 0 1px rgba(148,163,184,0.22);
        display: flex; flex-direction: column; overflow: hidden;
      }
      body.dark .kk-pipe-modal, html.dark .kk-pipe-modal { background: #0f172a; color: #f1f5f9; }
      .kk-pipe-hdr {
        display: flex; align-items: center; justify-content: space-between; gap: 12px;
        padding: 14px 20px; border-bottom: 1px solid rgba(148,163,184,0.22);
        background: linear-gradient(135deg, rgba(124,58,237,0.08), rgba(79,70,229,0.05));
      }
      .kk-pipe-hdr-left { display: flex; align-items: center; gap: 12px; }
      .kk-pipe-logo {
        width: 38px; height: 38px; border-radius: 11px;
        background: linear-gradient(135deg, #7c3aed, #4f46e5); color: #fff;
        display: grid; place-items: center; font-size: 19px;
      }
      .kk-pipe-hdr h2 { margin: 0; font-size: 16px; font-weight: 700; }
      .kk-pipe-hdr p { margin: 2px 0 0; font-size: 12px; color: #64748b; }
      .kk-pipe-close {
        width: 34px; height: 34px; border-radius: 9px;
        border: 1px solid rgba(148,163,184,0.3); background: transparent; color: inherit; font-size: 18px; cursor: pointer;
      }
      .kk-pipe-body { flex: 1 1 auto; min-height: 0; display: grid; grid-template-columns: 310px 1fr; overflow: hidden; }
      .kk-pipe-side {
        border-right: 1px solid rgba(148,163,184,0.22); padding: 15px 16px;
        overflow-y: auto; display: flex; flex-direction: column; gap: 10px;
        background: rgba(248,250,252,0.7);
      }
      body.dark .kk-pipe-side, html.dark .kk-pipe-side { background: rgba(15,23,42,0.55); }
      .kk-pipe-sec-lbl { font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #64748b; margin-bottom: 4px; }
      .kk-pipe-recipe {
        padding: 10px 11px; border-radius: 11px; border: 1px solid rgba(148,163,184,0.26);
        background: #fff; color: inherit; text-align: left; cursor: pointer;
        display: flex; flex-direction: column; gap: 3px; position: relative;
      }
      body.dark .kk-pipe-recipe, html.dark .kk-pipe-recipe { background: #1e293b; }
      .kk-pipe-recipe.active { border-color: #7c3aed; background: rgba(124,58,237,0.09); }
      .kk-pipe-recipe strong { font-size: 12.5px; }
      .kk-pipe-recipe span { font-size: 11px; color: #64748b; }
      .kk-pipe-main { padding: 16px 20px; overflow-y: auto; display: flex; flex-direction: column; gap: 14px; }
      .kk-pipe-steps { display: flex; flex-direction: column; gap: 8px; }
      .kk-pipe-step {
        display: flex; align-items: center; gap: 9px; padding: 9px 12px;
        border-radius: 11px; border: 1px solid rgba(148,163,184,0.24); background: #fff; flex-wrap: wrap;
      }
      body.dark .kk-pipe-step, html.dark .kk-pipe-step { background: #1e293b; }
      .kk-pipe-num {
        width: 24px; height: 24px; border-radius: 7px; background: #7c3aed; color: #fff;
        font-size: 11px; font-weight: 800; display: grid; place-items: center; flex-shrink: 0;
      }
      .kk-pipe-step-cfg { display: flex; align-items: center; gap: 6px; margin-left: auto; flex-wrap: wrap; }
      .kk-pipe-inp {
        padding: 4px 8px; border-radius: 7px; border: 1px solid rgba(148,163,184,0.34);
        background: transparent; color: inherit; font-size: 12px; font-family: inherit;
      }
      .kk-pipe-add-bar { display: flex; gap: 6px; flex-wrap: wrap; }
      .kk-pipe-mini {
        padding: 6px 10px; border-radius: 8px; border: 1px solid rgba(124,58,237,0.32);
        background: #fff; color: #7c3aed; font-size: 11.5px; font-weight: 600; cursor: pointer;
      }
      body.dark .kk-pipe-mini, html.dark .kk-pipe-mini { background: #1e293b; color: #c4b5fd; }
      .kk-pipe-mini:hover { background: #7c3aed; color: #fff; }
      .kk-pipe-drop {
        border: 2px dashed rgba(124,58,237,0.38); border-radius: 13px; padding: 15px;
        text-align: center; cursor: pointer; background: rgba(124,58,237,0.03);
        display: flex; flex-direction: column; align-items: center; gap: 7px;
      }
      .kk-pipe-drop.dragover { border-color: #7c3aed; background: rgba(124,58,237,0.12); }
      .kk-pipe-log {
        font-size: 11.5px; padding: 10px 12px; border-radius: 10px;
        background: rgba(16,185,129,0.09); border: 1px solid rgba(16,185,129,0.24);
        color: #047857; display: none; flex-direction: column; gap: 4px;
      }
      body.dark .kk-pipe-log, html.dark .kk-pipe-log { color: #6ee7b7; }
      .kk-pipe-ftr {
        padding: 13px 20px; border-top: 1px solid rgba(148,163,184,0.22);
        display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
      }
      .kk-pipe-run {
        padding: 10px 18px; border-radius: 11px; border: none;
        background: linear-gradient(135deg, #7c3aed, #4f46e5); color: #fff;
        font-size: 13px; font-weight: 700; cursor: pointer;
      }
      .kk-pipe-run:disabled { opacity: 0.5; cursor: not-allowed; }
      @media (max-width: 820px) {
        .kk-pipe-body { grid-template-columns: 1fr; overflow-y: auto; }
        .kk-pipe-side { border-right: none; border-bottom: 1px solid rgba(148,163,184,0.22); overflow-y: visible; }
      }
    `;
    document.head.appendChild(style);
  }

  function ensureModal() {
    loadCustomRecipes();
    injectStyles();
    let el = document.getElementById('kk-pipe-backdrop');
    if (el) return el;

    el = document.createElement('div');
    el.id = 'kk-pipe-backdrop';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'Kaakitham Pipelines');

    el.innerHTML = `
      <div class="kk-pipe-modal">
        <div class="kk-pipe-hdr">
          <div class="kk-pipe-hdr-left">
            <div class="kk-pipe-logo">&#x26A1;</div>
            <div>
              <h2>Kaakitham Pipelines</h2>
              <p>Saved 1-Click Offline Workflow Recipes &middot; Batch PDF Automation &middot; 0 B Uploaded</p>
            </div>
          </div>
          <button type="button" class="kk-pipe-close" id="kkPipeClose">&times;</button>
        </div>
        <div class="kk-pipe-body">
          <aside class="kk-pipe-side">
            <div class="kk-pipe-sec-lbl">Saved Recipes</div>
            <div id="kkPipeRecipes" style="display:flex;flex-direction:column;gap:7px;"></div>
            <div style="margin-top:8px;padding-top:10px;border-top:1px solid rgba(148,163,184,0.22);display:flex;gap:6px;">
              <input type="text" id="kkPipeSaveName" class="kk-pipe-inp" placeholder="New recipe name..." style="flex:1;" maxlength="36" />
              <button type="button" class="kk-pipe-mini" id="kkPipeSaveBtn">&#x1F4BE; Save</button>
            </div>
          </aside>
          <main class="kk-pipe-main">
            <div>
              <div class="kk-pipe-sec-lbl">Pipeline Steps (Executed In Order)</div>
              <div class="kk-pipe-steps" id="kkPipeSteps"></div>
              <div class="kk-pipe-add-bar" style="margin-top:8px;" id="kkPipeAddBar">
                <button type="button" class="kk-pipe-mini" data-add="sanitize">+ Sanitize JS</button>
                <button type="button" class="kk-pipe-mini" data-add="scrub">+ Scrub XMP</button>
                <button type="button" class="kk-pipe-mini" data-add="watermark">+ Watermark</button>
                <button type="button" class="kk-pipe-mini" data-add="printlab">+ Print Lab N-Up</button>
                <button type="button" class="kk-pipe-mini" data-add="compress">+ Target-KB</button>
              </div>
            </div>

            <div class="kk-pipe-drop" id="kkPipeDrop">
              <strong id="kkPipeDropTitle">Drop 1 or More PDFs to Run This Pipeline</strong>
              <span id="kkPipeDropSub" style="font-size:12px;color:#64748b;">Batch runs 100% locally — multiple outputs auto-zip when JSZip is ready</span>
              <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;">
                <button type="button" class="kk-pipe-mini" id="kkPipePickBtn">+ Choose PDFs</button>
                <button type="button" class="kk-pipe-mini" id="kkPipeDemoBtn">&#x26A1; Load 2 Demo PDFs</button>
              </div>
              <input type="file" id="kkPipeInput" accept=".pdf,application/pdf" multiple style="display:none;" />
            </div>

            <div class="kk-pipe-log" id="kkPipeLog"></div>
          </main>
        </div>
        <div class="kk-pipe-ftr">
          <span id="kkPipeStatus" style="font-size:12px;color:#64748b;font-weight:600;">Pick a recipe and drop PDFs (or click Load 2 Demo PDFs).</span>
          <button type="button" class="kk-pipe-run" id="kkPipeRunBtn" disabled>&#x25B6; Run Pipeline</button>
        </div>
      </div>
    `;

    document.body.appendChild(el);
    bindEvents(el);
    renderAll();
    return el;
  }

  function renderRecipes() {
    const box = document.getElementById('kkPipeRecipes');
    if (!box) return;
    box.innerHTML = allRecipes().map((r) => `
      <button type="button" class="kk-pipe-recipe ${r.id === state.activeRecipeId ? 'active' : ''}" data-rid="${escHtml(r.id)}">
        <strong>${r.icon || '⚡'} ${escHtml(r.name)}</strong>
        <span>${escHtml(r.desc || (r.steps.length + ' steps'))}</span>
      </button>
    `).join('');
  }

  function renderSteps() {
    const box = document.getElementById('kkPipeSteps');
    if (!box) return;
    if (!state.steps.length) {
      box.innerHTML = '<div style="font-size:12px;color:#64748b;padding:12px;border:1px dashed rgba(148,163,184,0.35);border-radius:10px;">No steps yet — click a + button below to add pipeline stages.</div>';
      return;
    }
    box.innerHTML = state.steps.map((st, idx) => {
      const m = STEP_META[st.type] || { icon: '•', label: st.type };
      let cfgHtml = '';
      if (st.type === 'watermark') {
        cfgHtml = `<input type="text" class="kk-pipe-inp" data-cfg-idx="${idx}" data-cfg-key="text" value="${escHtml(st.text || 'CONFIDENTIAL')}" style="width:140px;" />`;
      } else if (st.type === 'compress') {
        cfgHtml = `<input type="number" class="kk-pipe-inp" data-cfg-idx="${idx}" data-cfg-key="targetKb" value="${Number(st.targetKb) || 500}" min="50" max="10000" style="width:74px;" /> <span style="font-size:11px;">KB</span>`;
      } else if (st.type === 'printlab') {
        cfgHtml = `<select class="kk-pipe-inp" data-cfg-idx="${idx}" data-cfg-key="mode">
          <option value="2up" ${st.mode === '2up' ? 'selected' : ''}>2-Up</option>
          <option value="4up" ${st.mode === '4up' ? 'selected' : ''}>4-Up</option>
          <option value="booklet" ${st.mode === 'booklet' ? 'selected' : ''}>Booklet</option>
          <option value="crop" ${st.mode === 'crop' ? 'selected' : ''}>Crop Margin</option>
        </select>`;
      }
      return `
        <div class="kk-pipe-step">
          <span class="kk-pipe-num">${idx + 1}</span>
          <strong style="font-size:12.5px;">${m.icon} ${m.label}</strong>
          <div class="kk-pipe-step-cfg">
            ${cfgHtml}
            <button type="button" class="kk-pipe-mini" data-rm="${idx}" style="padding:3px 7px;">&times;</button>
          </div>
        </div>
      `;
    }).join('');
  }

  function renderAll() {
    renderRecipes();
    renderSteps();
    const runBtn = document.getElementById('kkPipeRunBtn');
    const title = document.getElementById('kkPipeDropTitle');
    const sub = document.getElementById('kkPipeDropSub');
    if (state.files.length) {
      if (title) title.textContent = `${state.files.length} PDF${state.files.length === 1 ? '' : 's'} Queued`;
      if (sub) sub.textContent = state.files.map((f) => `${f.name} (${formatBytes(f.size)})`).join(' · ');
    }
    if (runBtn) runBtn.disabled = state.running || !state.files.length || !state.steps.length;
  }

  async function addPdfFiles(fileList) {
    const arr = Array.from(fileList || []).filter((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name || ''));
    if (!arr.length) return;
    for (const f of arr) {
      const bytes = new Uint8Array(await f.arrayBuffer());
      state.files.push({ name: f.name || 'document.pdf', bytes, size: bytes.byteLength });
    }
    renderAll();
    const st = document.getElementById('kkPipeStatus');
    if (st) st.textContent = `Queued ${state.files.length} PDF(s). Click Run Pipeline.`;
  }

  async function loadDemoPdfs() {
    const core = getCore();
    const lib = core ? await core.ensurePdfLib() : global.PDFLib;
    const st = document.getElementById('kkPipeStatus');
    if (!lib || !lib.PDFDocument) {
      if (st) st.textContent = 'pdf-lib not cached yet. Connect once to cache it.';
      return;
    }
    const { PDFDocument, StandardFonts, rgb } = lib;
    const makeDoc = async (name, title) => {
      const d = await PDFDocument.create();
      d.setAuthor('Demo Author');
      const pg = d.addPage([595.28, 841.89]);
      const f = await d.embedFont(StandardFonts.HelveticaBold);
      pg.drawText(title, { x: 64, y: 720, size: 22, font: f, color: rgb(0.1, 0.14, 0.24) });
      const b = await d.save();
      return { name, bytes: b, size: b.byteLength };
    };
    state.files = [
      await makeDoc('Application_Form.pdf', 'Application Form — Pipeline Demo 1'),
      await makeDoc('Supporting_Certificate.pdf', 'Supporting Certificate — Pipeline Demo 2')
    ];
    renderAll();
    if (st) st.textContent = 'Loaded 2 local demo PDFs! Click Run Pipeline to process batch.';
  }

  function bindEvents(el) {
    el.addEventListener('click', (e) => { if (e.target === el) closeModal(); });
    document.getElementById('kkPipeClose').addEventListener('click', closeModal);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && state.isOpen) closeModal(); });

    document.getElementById('kkPipeRecipes').addEventListener('click', (e) => {
      const b = e.target.closest('[data-rid]'); if (!b) return;
      const rid = b.getAttribute('data-rid');
      const found = allRecipes().find((r) => r.id === rid);
      if (!found) return;
      state.activeRecipeId = rid;
      state.steps = JSON.parse(JSON.stringify(found.steps));
      renderAll();
    });

    document.getElementById('kkPipeSaveBtn').addEventListener('click', () => {
      const inp = document.getElementById('kkPipeSaveName');
      const name = (inp && inp.value || '').trim();
      if (!name || !state.steps.length) return;
      const id = 'custom_' + Date.now();
      const rec = {
        id,
        icon: '⭐',
        name,
        desc: state.steps.map((s) => s.type).join(' → '),
        builtin: false,
        steps: JSON.parse(JSON.stringify(state.steps))
      };
      state.customRecipes.push(rec);
      state.activeRecipeId = id;
      saveCustomRecipes();
      inp.value = '';
      renderAll();
      const st = document.getElementById('kkPipeStatus');
      if (st) st.textContent = `Saved custom recipe "${name}" locally!`;
    });

    document.getElementById('kkPipeAddBar').addEventListener('click', (e) => {
      const b = e.target.closest('[data-add]'); if (!b) return;
      const type = b.getAttribute('data-add');
      if (type === 'watermark') state.steps.push({ type, text: 'CONFIDENTIAL' });
      else if (type === 'compress') state.steps.push({ type, targetKb: 500 });
      else if (type === 'printlab') state.steps.push({ type, mode: '2up', drawBorders: true, gutter: 12 });
      else state.steps.push({ type });
      renderAll();
    });

    document.getElementById('kkPipeSteps').addEventListener('click', (e) => {
      const rm = e.target.closest('[data-rm]');
      if (!rm) return;
      state.steps.splice(Number(rm.getAttribute('data-rm')), 1);
      renderAll();
    });

    document.getElementById('kkPipeSteps').addEventListener('input', (e) => {
      const idx = e.target.getAttribute('data-cfg-idx');
      const key = e.target.getAttribute('data-cfg-key');
      if (idx === null || !key || !state.steps[Number(idx)]) return;
      state.steps[Number(idx)][key] = key === 'targetKb' ? Number(e.target.value) || 500 : e.target.value;
    });

    const inp = document.getElementById('kkPipeInput');
    const drop = document.getElementById('kkPipeDrop');
    document.getElementById('kkPipePickBtn').addEventListener('click', (e) => { e.stopPropagation(); inp.click(); });
    document.getElementById('kkPipeDemoBtn').addEventListener('click', (e) => { e.stopPropagation(); loadDemoPdfs(); });
    drop.addEventListener('click', (e) => { if (!e.target.closest('button')) inp.click(); });
    inp.addEventListener('change', () => { if (inp.files && inp.files.length) addPdfFiles(inp.files); inp.value = ''; });
    ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('dragover'); }));
    ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('dragover'); }));
    drop.addEventListener('drop', (e) => { if (e.dataTransfer && e.dataTransfer.files) addPdfFiles(e.dataTransfer.files); });

    document.getElementById('kkPipeRunBtn').addEventListener('click', async () => {
      if (state.running || !state.files.length || !state.steps.length) return;
      state.running = true;
      const runBtn = document.getElementById('kkPipeRunBtn');
      const st = document.getElementById('kkPipeStatus');
      const logBox = document.getElementById('kkPipeLog');
      runBtn.disabled = true;
      const outputs = [];
      const logLines = [];

      try {
        for (let i = 0; i < state.files.length; i++) {
          const f = state.files[i];
          if (st) st.textContent = `Running pipeline (${i + 1}/${state.files.length}): ${f.name}...`;
          const res = await executeStepsOnBytes(f.bytes, state.steps);
          const outName = f.name.replace(/\.pdf$/i, '') + '_pipeline.pdf';
          outputs.push({ name: outName, bytes: res.bytes });
          logLines.push(`✓ ${f.name} (${formatBytes(f.size)} → ${formatBytes(res.bytes.byteLength)}) · ${res.trace.join(' → ')}`);
        }

        const core = getCore();
        if (outputs.length > 1 && global.JSZip) {
          const zip = new global.JSZip();
          outputs.forEach((o) => zip.file(o.name, o.bytes));
          const zipBlob = await zip.generateAsync({ type: 'blob' });
          if (core && core.downloadFile) core.downloadFile(zipBlob, 'Kaakitham_Pipeline_Batch.zip', 'application/zip');
        } else {
          outputs.forEach((o) => {
            if (core && core.downloadFile) core.downloadFile(o.bytes, o.name, 'application/pdf');
          });
        }

        if (logBox) {
          logBox.style.display = 'flex';
          logBox.innerHTML = logLines.map((l) => `<div>${escHtml(l)}</div>`).join('');
        }
        if (st) st.textContent = `Done! Processed ${outputs.length} PDF(s) through ${state.steps.length} step(s) locally.`;
      } catch (err) {
        if (st) st.textContent = 'Pipeline error: ' + (err.message || err);
      } finally {
        state.running = false;
        runBtn.disabled = !state.files.length || !state.steps.length;
      }
    });
  }

  function openModal(initialFiles) {
    const el = ensureModal();
    state.isOpen = true;
    el.classList.add('open');
    if (initialFiles && initialFiles.length) addPdfFiles(initialFiles);
    else renderAll();
  }

  function closeModal() {
    const el = document.getElementById('kk-pipe-backdrop');
    if (el) el.classList.remove('open');
    state.isOpen = false;
  }

  global.KaakithamPipelines = {
    __LOADED__: true,
    version: '1.0.0',
    open: openModal,
    close: closeModal,
    runRecipe: executeStepsOnBytes,
    BUILTIN_RECIPES
  };

  if (global.KaakithamCore && typeof global.KaakithamCore.registerTool === 'function') {
    global.KaakithamCore.registerTool('pipelines', {
      label: 'Kaakitham Pipelines (Saved 1-Click Recipes)',
      group: 'Automation',
      open: openModal
    });
  }
})(window);
