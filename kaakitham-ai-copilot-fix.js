/*!
 * Kaakitham AI Copilot Connector & Command Hub (kaakitham-ai-copilot-fix.js) — Milestone 5
 *   1. Real Model Switcher & API Key / Login Prompt Fix:
 *      - Automatically hooks into Kaakitham's existing AI Studio / AI Copilot provider
 *        dropdown (Ollama, Groq, Gemini, OpenRouter, OpenAI).
 *      - Switching to any cloud provider immediately checks for a saved API key and
 *        prompts you to connect (with direct free-key link + live Test Connection button).
 *      - Switching to Ollama auto-pings http://localhost:11434/api/tags and lists your
 *        installed local models.
 *      - Injects a live connection status badge + "Key / Setup" button next to the selector.
 *   2. Real Unified AI Chat & Natural-Language Tool Launcher (PDFgear-style Copilot):
 *      - Exposes window.KaakithamAiBridge.chat(prompt, opts) so any Kaakitham module can
 *        call your active connected model.
 *      - Understands natural-language tool commands ("redact pdf", "compare pdf", "ocr",
 *        "flatten pdf", "bates", "bookmarks", "fill form", "create ppt") and launches the
 *        exact Kaakitham Pro Studio tool automatically.
 */
(function (global) {
  'use strict';

  if (global.__kaakithamAiCopilotFixLoaded) return;
  global.__kaakithamAiCopilotFixLoaded = true;

  const STORE_KEY = 'kaakitham_ai_bridge_cfg_v1';

  const PROVIDERS = {
    ollama: {
      id: 'ollama',
      name: 'Ollama Local (Free)',
      needsKey: false,
      defaultUrl: 'http://localhost:11434',
      defaultModel: 'llama3.2',
      models: ['llama3.2', 'qwen2.5:7b', 'mistral', 'gemma3', 'deepseek-r1:8b'],
      keyUrl: 'https://ollama.com/download',
      keyHint: 'Runs 100% locally on your PC. Start Ollama with OLLAMA_ORIGINS=* if needed.'
    },
    groq: {
      id: 'groq',
      name: 'Groq Cloud (Free Tier)',
      needsKey: true,
      endpoint: 'https://api.groq.com/openai/v1/chat/completions',
      defaultModel: 'llama-3.3-70b-versatile',
      models: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'gemma2-9b-it'],
      keyUrl: 'https://console.groq.com/keys',
      keyPlaceholder: 'gsk_...',
      keyHint: 'Get a free Groq API key at console.groq.com/keys (saved only in your browser).'
    },
    gemini: {
      id: 'gemini',
      name: 'Google Gemini API',
      needsKey: true,
      defaultModel: 'gemini-2.5-flash',
      models: ['gemini-2.5-flash', 'gemini-2.0-flash'],
      keyUrl: 'https://aistudio.google.com/apikey',
      keyPlaceholder: 'AIza...',
      keyHint: 'Get a free Gemini API key from Google AI Studio.'
    },
    openrouter: {
      id: 'openrouter',
      name: 'OpenRouter (Free Open-Source)',
      needsKey: true,
      endpoint: 'https://openrouter.ai/api/v1/chat/completions',
      defaultModel: 'meta-llama/llama-3.3-70b-instruct:free',
      models: [
        'meta-llama/llama-3.3-70b-instruct:free',
        'deepseek/deepseek-r1:free',
        'google/gemma-3-27b-it:free'
      ],
      keyUrl: 'https://openrouter.ai/keys',
      keyPlaceholder: 'sk-or-v1-...',
      keyHint: 'Free open-source models available with an OpenRouter key.'
    },
    openai: {
      id: 'openai',
      name: 'OpenAI API',
      needsKey: true,
      endpoint: 'https://api.openai.com/v1/chat/completions',
      defaultModel: 'gpt-4o-mini',
      models: ['gpt-4o-mini', 'gpt-4o'],
      keyUrl: 'https://platform.openai.com/api-keys',
      keyPlaceholder: 'sk-...',
      keyHint: 'Enter your OpenAI API key (stored locally in your browser only).'
    }
  };

  function loadConfig() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return {
      activeProvider: 'groq',
      keys: { groq: '', gemini: '', openrouter: '', openai: '' },
      models: {
        ollama: PROVIDERS.ollama.defaultModel,
        groq: PROVIDERS.groq.defaultModel,
        gemini: PROVIDERS.gemini.defaultModel,
        openrouter: PROVIDERS.openrouter.defaultModel,
        openai: PROVIDERS.openai.defaultModel
      },
      ollamaUrl: PROVIDERS.ollama.defaultUrl,
      verified: {}
    };
  }

  let cfg = loadConfig();
  let modalEl = null;
  let activeModalTab = 'connect'; // 'connect' | 'copilot'
  let chatHistory = [];
  let ollamaDetectedModels = [];
  let testStatus = '';
  let chatBusy = false;

  function saveConfig() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(cfg));
      // Sync common key names so existing kaakitham-ai-studio.js / kaakitham-ai-deck.js can read them too
      if (cfg.keys.groq) localStorage.setItem('kaakitham_groq_key', cfg.keys.groq);
      if (cfg.keys.gemini) localStorage.setItem('kaakitham_gemini_key', cfg.keys.gemini);
      if (cfg.keys.openrouter) localStorage.setItem('kaakitham_openrouter_key', cfg.keys.openrouter);
      if (cfg.keys.openai) localStorage.setItem('kaakitham_openai_key', cfg.keys.openai);
      if (cfg.ollamaUrl) localStorage.setItem('kaakitham_ollama_url', cfg.ollamaUrl);
    } catch (_) {}
    refreshAllBadges();
  }

  function normalizeProvider(val) {
    const v = String(val || '').toLowerCase().trim();
    if (v.includes('ollama') || v.includes('local')) return 'ollama';
    if (v.includes('groq')) return 'groq';
    if (v.includes('gemini') || v.includes('google')) return 'gemini';
    if (v.includes('openrouter') || v.includes('router')) return 'openrouter';
    if (v.includes('openai') || v.includes('gpt')) return 'openai';
    return null;
  }

  function isProviderReady(pid) {
    const p = PROVIDERS[pid];
    if (!p) return false;
    if (!p.needsKey) return !!cfg.verified.ollama;
    return !!(cfg.keys && cfg.keys[pid] && cfg.keys[pid].trim().length >= 8);
  }

  // =========================================================================
  // 1. REAL API CALLER (OLLAMA / GROQ / GEMINI / OPENROUTER / OPENAI)
  // =========================================================================
  async function callProvider(pid, userPrompt, systemPrompt) {
    const p = PROVIDERS[pid];
    if (!p) throw new Error('Unknown AI provider: ' + pid);
    const model = (cfg.models && cfg.models[pid]) || p.defaultModel;
    const sys = systemPrompt || 'You are Kaakitham AI Copilot, a concise, helpful assistant for PDF, Word, and PowerPoint workflows.';

    if (pid === 'ollama') {
      const base = (cfg.ollamaUrl || p.defaultUrl).replace(/\/+$/, '');
      const res = await fetch(`${base}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          stream: false,
          messages: [
            { role: 'system', content: sys },
            { role: 'user', content: userPrompt }
          ]
        })
      });
      if (!res.ok) throw new Error(`Ollama returned HTTP ${res.status}. Make sure Ollama is running.`);
      const data = await res.json();
      return (data && data.message && data.message.content) || '(No reply)';
    }

    const apiKey = (cfg.keys && cfg.keys[pid] || '').trim();
    if (!apiKey) throw new Error(`Missing API key for ${p.name}. Please connect your key first.`);

    if (pid === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: sys }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }]
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error((data && data.error && data.error.message) || `Gemini HTTP ${res.status}`);
      const parts = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
      return (parts || []).map(x => x.text || '').join('') || '(No reply)';
    }

    // OpenAI-compatible: Groq, OpenRouter, OpenAI
    const headers = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    };
    if (pid === 'openrouter') {
      headers['HTTP-Referer'] = global.location ? global.location.origin : 'https://kaakitham.app';
      headers['X-Title'] = 'Kaakitham Pro Studio';
    }
    const res = await fetch(p.endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: sys },
          { role: 'user', content: userPrompt }
        ]
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error((data && data.error && data.error.message) || `${p.name} HTTP ${res.status}`);
    return (data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '(No reply)';
  }

  async function testConnection(pid) {
    testStatus = 'Testing connection...';
    renderModal();
    try {
      if (pid === 'ollama') {
        const base = (cfg.ollamaUrl || PROVIDERS.ollama.defaultUrl).replace(/\/+$/, '');
        const res = await fetch(`${base}/api/tags`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        ollamaDetectedModels = (data && Array.isArray(data.models)) ? data.models.map(m => m.name) : [];
        if (ollamaDetectedModels.length && !ollamaDetectedModels.includes(cfg.models.ollama)) {
          cfg.models.ollama = ollamaDetectedModels[0];
        }
        cfg.verified.ollama = true;
        saveConfig();
        testStatus = `\u2705 Connected to Ollama! Found ${ollamaDetectedModels.length} local model(s).`;
      } else {
        const reply = await callProvider(pid, 'Reply with exactly: OK', 'Reply briefly.');
        cfg.verified[pid] = true;
        saveConfig();
        testStatus = `\u2705 Connected to ${PROVIDERS[pid].name}! (${String(reply).slice(0, 40)})`;
      }
    } catch (err) {
      cfg.verified[pid] = false;
      saveConfig();
      testStatus = `\u274C Connection failed: ${err.message || err}`;
    }
    renderModal();
  }

  // =========================================================================
  // 2. NATURAL-LANGUAGE TOOL COMMAND ROUTER (PDFGEAR-STYLE COPILOT)
  // =========================================================================
  function tryRunNaturalCommand(text) {
    const q = String(text || '').toLowerCase();
    const routes = [
      { re: /\b(redact|black\s*out|censor|hide\s+sensitive)\b/, label: 'Permanent PDF Redaction', fn: () => global.KaakithamPdfRedactCompare && global.KaakithamPdfRedactCompare.openRedact() },
      { re: /\b(compare|diff|difference)\b.*\b(pdf|file|doc)/, label: 'Compare Two PDFs', fn: () => global.KaakithamPdfRedactCompare && global.KaakithamPdfRedactCompare.openCompare() },
      { re: /\b(bates)\b/, label: 'Bates Numbering', fn: () => global.KaakithamPdfPolish && global.KaakithamPdfPolish.openBates() },
      { re: /\b(flatten|lock\s+form|lock\s+pdf)\b/, label: '1-Click Flatten PDF', fn: () => global.KaakithamPdfPolish && global.KaakithamPdfPolish.openFlatten() },
      { re: /\b(header|footer|page\s*number)\b/, label: 'Headers & Page Numbers', fn: () => global.KaakithamPdfPolish && global.KaakithamPdfPolish.openHeaders() },
      { re: /\b(searchable\s+pdf)\b/, label: 'Searchable PDF OCR', fn: () => global.KaakithamPdfOcr && global.KaakithamPdfOcr.openSearchablePdf() },
      { re: /\b(area\s+ocr|crop\s+ocr)\b/, label: 'Drag-Area OCR', fn: () => global.KaakithamPdfOcr && global.KaakithamPdfOcr.openAreaOcr() },
      { re: /\b(ocr|extract\s+text|scan\s+text|tamil\s+ocr|hindi\s+ocr)\b/, label: 'Offline PDF & Image OCR', fn: () => global.KaakithamPdfOcr && global.KaakithamPdfOcr.openFull() },
      { re: /\b(bookmark|outline|table\s+of\s+contents)\b/, label: 'PDF Bookmarks & Outline', fn: () => global.KaakithamPdfNav && global.KaakithamPdfNav.openBookmarks() },
      { re: /\b(fill\s+form|pdf\s+form|acroform)\b/, label: 'Auto-Fill PDF Forms', fn: () => global.KaakithamPdfNav && global.KaakithamPdfNav.openForms() },
      { re: /\b(create\s+ppt|make\s+ppt|generate\s+slide|upgrade\s+slide|ai\s+deck)\b/, label: 'AI Slide Director', fn: () => global.KaakithamAiDeck && global.KaakithamAiDeck.open() }
    ];
    for (const r of routes) {
      if (r.re.test(q)) {
        const opened = r.fn();
        return { matched: true, label: r.label, opened };
      }
    }
    return { matched: false };
  }

  // =========================================================================
  // 3. AUTO-HOOK EXISTING AI COPILOT MODEL DROPDOWN IN DOM
  // =========================================================================
  function isProviderSelect(sel) {
    if (!sel || sel.tagName !== 'SELECT' || sel.dataset.kkAiHooked) return false;
    const opts = Array.from(sel.options || []).map(o => (o.value + ' ' + o.textContent).toLowerCase());
    let hits = 0;
    for (const o of opts) {
      if (o.includes('ollama') || o.includes('groq') || o.includes('gemini') || o.includes('openrouter') || o.includes('openai')) hits++;
    }
    return hits >= 2;
  }

  function updateBadgeEl(badge, pid) {
    if (!badge) return;
    if (!pid || !PROVIDERS[pid]) {
      badge.textContent = '\u2699\uFE0F AI Key';
      badge.style.background = '#e2e8f0';
      badge.style.color = '#0f172a';
      return;
    }
    const ready = isProviderReady(pid);
    if (ready) {
      badge.textContent = '\u2705 Connected';
      badge.style.background = '#dcfce7';
      badge.style.color = '#166534';
    } else {
      badge.textContent = pid === 'ollama' ? '\u{1F50C} Connect Ollama' : '\u{1F511} Add API Key';
      badge.style.background = '#fef3c7';
      badge.style.color = '#92400e';
    }
  }

  function refreshAllBadges() {
    document.querySelectorAll('button[data-kk-ai-badge]').forEach(btn => {
      const sel = btn._kkTargetSelect;
      const pid = sel ? normalizeProvider(sel.value) : cfg.activeProvider;
      updateBadgeEl(btn, pid);
    });
  }

  function hookSelect(sel) {
    sel.dataset.kkAiHooked = '1';

    const badge = document.createElement('button');
    badge.type = 'button';
    badge.dataset.kkAiBadge = '1';
    badge._kkTargetSelect = sel;
    badge.style.cssText = 'margin-left:6px;padding:4px 9px;border-radius:999px;border:1px solid rgba(15,23,42,0.15);font-size:11px;font-weight:700;cursor:pointer;vertical-align:middle;';
    badge.onclick = e => {
      e.preventDefault();
      e.stopPropagation();
      const pid = normalizeProvider(sel.value) || cfg.activeProvider;
      cfg.activeProvider = pid;
      saveConfig();
      openModal('connect');
    };
    sel.insertAdjacentElement('afterend', badge);
    updateBadgeEl(badge, normalizeProvider(sel.value));

    sel.addEventListener('change', () => {
      const pid = normalizeProvider(sel.value);
      if (!pid) return;
      cfg.activeProvider = pid;
      saveConfig();
      updateBadgeEl(badge, pid);
      // Immediately prompt for API key or Ollama connection if not configured yet!
      if (!isProviderReady(pid)) {
        testStatus = '';
        openModal('connect');
      }
    });
  }

  function scanAndHookSelects() {
    document.querySelectorAll('select').forEach(sel => {
      if (isProviderSelect(sel)) hookSelect(sel);
    });
  }

  // =========================================================================
  // 4. STYLES & MODAL UI
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('kk-aibridge-styles')) return;
    const style = document.createElement('style');
    style.id = 'kk-aibridge-styles';
    style.textContent = `
      #kk-aibridge-modal {
        position: fixed; inset: 0; z-index: 999999;
        background: rgba(15, 23, 42, 0.78); backdrop-filter: blur(6px);
        display: none; align-items: center; justify-content: center;
        padding: 14px; font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
      }
      #kk-aibridge-modal.open { display: flex; }
      .kk-ab-dialog {
        width: min(760px, 96vw); max-height: 92vh;
        background: #ffffff; border-radius: 18px; overflow: hidden;
        box-shadow: 0 28px 84px rgba(2, 6, 23, 0.5);
        display: flex; flex-direction: column; color: #0f172a;
      }
      .kk-ab-head {
        display: flex; align-items: center; justify-content: space-between;
        padding: 13px 18px; background: linear-gradient(135deg, #0f172a, #312e81);
        color: #f8fafc; gap: 10px; flex-wrap: wrap;
      }
      .kk-ab-title { font-size: 15.5px; font-weight: 800; display: flex; align-items: center; gap: 8px; }
      .kk-ab-tabs { display: flex; gap: 6px; background: rgba(255,255,255,0.12); padding: 4px; border-radius: 10px; }
      .kk-ab-tab {
        border: none; background: transparent; color: #cbd5e1; padding: 6px 12px;
        border-radius: 7px; font-size: 12px; font-weight: 700; cursor: pointer;
      }
      .kk-ab-tab.active { background: #6366f1; color: #fff; }
      .kk-ab-close {
        border: none; background: rgba(255,255,255,0.14); color: #fff;
        width: 30px; height: 30px; border-radius: 8px; font-size: 18px; cursor: pointer;
      }
      .kk-ab-close:hover { background: #ef4444; }
      .kk-ab-body { padding: 16px; overflow-y: auto; display: flex; flex-direction: column; gap: 12px; background: #f8fafc; }
      .kk-ab-card {
        background: #fff; border: 1px solid #e2e8f0; border-radius: 12px;
        padding: 13px; display: flex; flex-direction: column; gap: 10px;
      }
      .kk-ab-providers { display: flex; flex-wrap: wrap; gap: 6px; }
      .kk-ab-pbtn {
        border: 1px solid #cbd5e1; background: #fff; color: #1e293b;
        border-radius: 9px; padding: 7px 11px; font-size: 12px; font-weight: 700; cursor: pointer;
      }
      .kk-ab-pbtn.active { border-color: #4f46e5; background: #eef2ff; color: #3730a3; }
      .kk-ab-field { display: flex; flex-direction: column; gap: 4px; }
      .kk-ab-field label { font-size: 11.5px; font-weight: 700; color: #334155; }
      .kk-ab-input, .kk-ab-select {
        width: 100%; box-sizing: border-box; padding: 8px 10px;
        border: 1px solid #cbd5e1; border-radius: 8px; font-size: 13px; background: #fff; color: #0f172a;
      }
      .kk-ab-btn {
        border: none; border-radius: 9px; padding: 9px 14px; font-size: 12.5px;
        font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      }
      .kk-ab-btn-primary { background: linear-gradient(135deg, #4f46e5, #4338ca); color: #fff; }
      .kk-ab-btn-soft { background: #e2e8f0; color: #0f172a; }
      .kk-ab-status {
        font-size: 12px; padding: 9px 11px; border-radius: 8px;
        background: #eef2ff; color: #3730a3; font-weight: 600;
      }
      .kk-ab-chat-log {
        display: flex; flex-direction: column; gap: 8px; max-height: 300px; overflow-y: auto;
        padding: 10px; background: #f1f5f9; border-radius: 10px;
      }
      .kk-ab-msg {
        padding: 9px 11px; border-radius: 10px; font-size: 12.5px; line-height: 1.5; white-space: pre-wrap;
      }
      .kk-ab-msg.user { background: #4f46e5; color: #fff; align-self: flex-end; max-width: 85%; }
      .kk-ab-msg.bot { background: #fff; color: #0f172a; border: 1px solid #e2e8f0; align-self: flex-start; max-width: 92%; }
      .kk-ab-chips { display: flex; flex-wrap: wrap; gap: 6px; }
      .kk-ab-chip {
        border: 1px solid #cbd5e1; background: #fff; color: #334155;
        border-radius: 999px; padding: 4px 10px; font-size: 11px; font-weight: 700; cursor: pointer;
      }
      .kk-ab-chip:hover { border-color: #4f46e5; color: #4f46e5; background: #eef2ff; }
    `;
    document.head.appendChild(style);
  }

  function renderModal() {
    if (!modalEl) return;
    modalEl.querySelectorAll('.kk-ab-tab').forEach(b => {
      b.classList.toggle('active', b.dataset.tab === activeModalTab);
    });
    const body = modalEl.querySelector('.kk-ab-body');
    body.innerHTML = '';

    const pid = cfg.activeProvider || 'groq';
    const p = PROVIDERS[pid] || PROVIDERS.groq;

    if (activeModalTab === 'connect') {
      const pCard = document.createElement('div');
      pCard.className = 'kk-ab-card';
      pCard.innerHTML = `<div style="font-size:12px;font-weight:800;color:#1e293b;">1. Choose AI Provider</div><div class="kk-ab-providers"></div>`;
      const pRow = pCard.querySelector('.kk-ab-providers');
      Object.values(PROVIDERS).forEach(item => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'kk-ab-pbtn' + (item.id === pid ? ' active' : '');
        const dot = isProviderReady(item.id) ? '\u2705 ' : '';
        btn.textContent = dot + item.name;
        btn.onclick = () => { cfg.activeProvider = item.id; testStatus = ''; saveConfig(); renderModal(); };
        pRow.appendChild(btn);
      });
      body.appendChild(pCard);

      const kCard = document.createElement('div');
      kCard.className = 'kk-ab-card';
      const modelOptions = Array.from(new Set([
        ...(pid === 'ollama' ? ollamaDetectedModels : []),
        ...p.models,
        cfg.models[pid] || p.defaultModel
      ]));

      kCard.innerHTML = `
        <div style="font-size:12px;font-weight:800;color:#1e293b;">2. Connect ${p.name}</div>
        <div style="font-size:11.5px;color:#475569;line-height:1.45;">
          ${p.keyHint}
          <a href="${p.keyUrl}" target="_blank" rel="noopener" style="color:#4f46e5;font-weight:700;margin-left:4px;">Get Key / Setup \u2197</a>
        </div>
        ${p.needsKey ? `
        <div class="kk-ab-field">
          <label>API Key (Stored locally in your browser only)</label>
          <input type="password" class="kk-ab-input" id="kk-ab-key" placeholder="${p.keyPlaceholder || 'Paste API key...'}">
        </div>` : `
        <div class="kk-ab-field">
          <label>Ollama Local Server URL</label>
          <input type="text" class="kk-ab-input" id="kk-ab-ollama-url" placeholder="http://localhost:11434">
        </div>`}
        <div class="kk-ab-field">
          <label>Model</label>
          <select class="kk-ab-select" id="kk-ab-model"></select>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="kk-ab-btn kk-ab-btn-primary" id="kk-ab-test">\u26A1 Save & Test Connection</button>
          <button type="button" class="kk-ab-btn kk-ab-btn-soft" id="kk-ab-open-chat">\u2728 Open AI Command Bar</button>
        </div>`;

      if (p.needsKey) {
        const keyInp = kCard.querySelector('#kk-ab-key');
        keyInp.value = cfg.keys[pid] || '';
        keyInp.oninput = () => { cfg.keys[pid] = keyInp.value.trim(); saveConfig(); };
      } else {
        const urlInp = kCard.querySelector('#kk-ab-ollama-url');
        urlInp.value = cfg.ollamaUrl || p.defaultUrl;
        urlInp.oninput = () => { cfg.ollamaUrl = urlInp.value.trim(); saveConfig(); };
      }

      const mSel = kCard.querySelector('#kk-ab-model');
      modelOptions.forEach(m => {
        const opt = document.createElement('option');
        opt.value = m;
        opt.textContent = m;
        if (m === (cfg.models[pid] || p.defaultModel)) opt.selected = true;
        mSel.appendChild(opt);
      });
      mSel.onchange = () => { cfg.models[pid] = mSel.value; saveConfig(); };

      kCard.querySelector('#kk-ab-test').onclick = () => testConnection(pid);
      kCard.querySelector('#kk-ab-open-chat').onclick = () => { activeModalTab = 'copilot'; renderModal(); };
      body.appendChild(kCard);

      if (testStatus) {
        const st = document.createElement('div');
        st.className = 'kk-ab-status';
        st.textContent = testStatus;
        body.appendChild(st);
      }

    } else {
      // Copilot Command & Chat Tab
      const cCard = document.createElement('div');
      cCard.className = 'kk-ab-card';
      cCard.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <div style="font-size:12px;font-weight:800;color:#1e293b;">Active Model: ${p.name} (${cfg.models[pid] || p.defaultModel})</div>
          <button type="button" class="kk-ab-chip" id="kk-ab-switch">\u{1F511} Change Provider / Key</button>
        </div>
        <div class="kk-ab-chips" id="kk-ab-quick"></div>
        <div class="kk-ab-chat-log" id="kk-ab-log"></div>
        <div style="display:flex;gap:8px;">
          <input type="text" class="kk-ab-input" id="kk-ab-prompt" placeholder="Ask AI anything OR type a command like 'redact pdf', 'ocr tamil', 'flatten pdf'...">
          <button type="button" class="kk-ab-btn kk-ab-btn-primary" id="kk-ab-send" ${chatBusy ? 'disabled' : ''}>${chatBusy ? '...' : 'Run'}</button>
        </div>`;

      cCard.querySelector('#kk-ab-switch').onclick = () => { activeModalTab = 'connect'; renderModal(); };

      const quick = cCard.querySelector('#kk-ab-quick');
      ['Redact PDF', 'Compare two PDFs', 'OCR Tamil PDF', 'Flatten PDF', 'Fill PDF Form', 'Create PPT Deck'].forEach(cmd => {
        const ch = document.createElement('button');
        ch.type = 'button';
        ch.className = 'kk-ab-chip';
        ch.textContent = cmd;
        ch.onclick = () => sendCopilotPrompt(cmd);
        quick.appendChild(ch);
      });

      const log = cCard.querySelector('#kk-ab-log');
      if (!chatHistory.length) {
        log.innerHTML = `<div style="font-size:12px;color:#64748b;text-align:center;padding:16px;">
          Type a PDF/PPT command to launch tools instantly, or ask your connected AI model to summarize, rewrite, or translate text.
        </div>`;
      } else {
        chatHistory.forEach(m => {
          const d = document.createElement('div');
          d.className = 'kk-ab-msg ' + m.role;
          d.textContent = m.text;
          log.appendChild(d);
        });
        log.scrollTop = log.scrollHeight;
      }

      const inp = cCard.querySelector('#kk-ab-prompt');
      const runSend = () => {
        const val = inp.value.trim();
        if (!val || chatBusy) return;
        inp.value = '';
        sendCopilotPrompt(val);
      };
      cCard.querySelector('#kk-ab-send').onclick = runSend;
      inp.onkeydown = e => { if (e.key === 'Enter') runSend(); };
      body.appendChild(cCard);
    }
  }

  async function sendCopilotPrompt(prompt) {
    chatHistory.push({ role: 'user', text: prompt });

    // 1. Check natural-language Kaakitham tool commands first
    const cmd = tryRunNaturalCommand(prompt);
    if (cmd.matched) {
      chatHistory.push({ role: 'bot', text: `\u2705 Launched ${cmd.label}!` });
      renderModal();
      setTimeout(closeModal, 450);
      return;
    }

    // 2. Otherwise call the connected AI provider
    const pid = cfg.activeProvider || 'groq';
    if (!isProviderReady(pid) && pid !== 'ollama') {
      chatHistory.push({ role: 'bot', text: `\u26A0\uFE0F Please connect your ${PROVIDERS[pid].name} API key first.` });
      activeModalTab = 'connect';
      renderModal();
      return;
    }

    chatBusy = true;
    renderModal();
    try {
      const reply = await callProvider(pid, prompt);
      chatHistory.push({ role: 'bot', text: reply });
    } catch (err) {
      chatHistory.push({ role: 'bot', text: `\u274C ${err.message || err}` });
    } finally {
      chatBusy = false;
      renderModal();
    }
  }

  function ensureModal() {
    if (modalEl) return modalEl;
    injectStyles();
    modalEl = document.createElement('div');
    modalEl.id = 'kk-aibridge-modal';
    modalEl.innerHTML = `
      <div class="kk-ab-dialog" role="dialog" aria-label="Kaakitham AI Copilot Setup">
        <div class="kk-ab-head">
          <div class="kk-ab-title">\u2728 Kaakitham AI Copilot & Model Setup</div>
          <div class="kk-ab-tabs">
            <button type="button" class="kk-ab-tab active" data-tab="connect">\u{1F511} Connect Model</button>
            <button type="button" class="kk-ab-tab" data-tab="copilot">\u{1F4AC} AI Commands & Chat</button>
          </div>
          <button type="button" class="kk-ab-close" aria-label="Close">\u00D7</button>
        </div>
        <div class="kk-ab-body"></div>
      </div>`;

    modalEl.addEventListener('click', e => { if (e.target === modalEl) closeModal(); });
    modalEl.querySelector('.kk-ab-close').onclick = closeModal;
    modalEl.querySelectorAll('.kk-ab-tab').forEach(btn => {
      btn.onclick = () => { activeModalTab = btn.dataset.tab; renderModal(); };
    });
    document.body.appendChild(modalEl);
    return modalEl;
  }

  function openModal(tab) {
    ensureModal();
    if (tab === 'connect' || tab === 'copilot') activeModalTab = tab;
    modalEl.classList.add('open');
    renderModal();
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('open');
  }

  // Watch DOM so dynamically opened AI Copilot sidebars get hooked immediately
  function initDomWatcher() {
    scanAndHookSelects();
    const obs = new MutationObserver(() => scanAndHookSelects());
    if (document.body) {
      obs.observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initDomWatcher);
  } else {
    initDomWatcher();
  }

  global.KaakithamAiBridge = {
    open: () => openModal('connect'),
    openConnect: () => openModal('connect'),
    openCopilot: () => openModal('copilot'),
    close: closeModal,
    chat: (prompt, systemPrompt) => callProvider(cfg.activeProvider || 'groq', prompt, systemPrompt),
    getConfig: () => JSON.parse(JSON.stringify(cfg))
  };
})(window);