/*!
 * Kaakitham AI Slide Director (kaakitham-ai-deck.js)
 *   1. Prompt -> Full Animated Deck:
 *      - Turns any topic prompt or pasted notes into a complete multi-slide
 *        animated presentation using structured JSON Slide Blueprints rendered
 *        into Kaakitham's Pro Studio visual engines (3D Hero, Animated Ribbon
 *        Cards, KPI Metrics, 4-Step Roadmap, Split Spotlight & Liquid-Gold Outro).
 *   2. AI Upgrade Boring Slide:
 *      - Reads text from the active PPT slide (or pasted bullets) and upgrades
 *        it into an animated Ribbon Card, KPI Grid, Roadmap, or Hero slide.
 *   3. 3-Mode Open-Source AI Engine:
 *      - Local Ollama (http://localhost:11434 — Qwen2.5, Llama 3.2, Gemma 3)
 *      - Free Cloud Open-Source API (Groq / OpenRouter BYOK in localStorage)
 *      - Instant Offline Smart Blueprint Engine (zero setup, 100% offline)
 *   4. Custom AI Template Library (saved locally in localStorage).
 */
(function (global) {
  'use strict';

  if (global.__kaakithamAIDeckLoaded) return;
  global.__kaakithamAIDeckLoaded = true;

  const CFG_KEY = 'kaakitham_ai_deck_cfg_v1';
  const TPL_KEY = 'kaakitham_ai_templates_v1';

  const THEMES = {
    emerald: { name: 'Emerald Pro',   bg1: '#059669', bg2: '#064e3b', accent: '#16a34a', accent2: '#22c55e', light: '#f0fdf4', dark: '#064e3b' },
    ocean:   { name: 'Ocean Tech',    bg1: '#0284c7', bg2: '#1e3a8a', accent: '#0284c7', accent2: '#38bdf8', light: '#f0f9ff', dark: '#0c4a6e' },
    sunset:  { name: 'Sunset Bold',   bg1: '#f59e0b', bg2: '#dc2626', accent: '#ea580c', accent2: '#fb923c', light: '#fff7ed', dark: '#7c2d12' },
    indigo:  { name: 'Royal Indigo',  bg1: '#4f46e5', bg2: '#1e1b4b', accent: '#4f46e5', accent2: '#818cf8', light: '#eef2ff', dark: '#1e1b4b' },
    gold:    { name: 'Midnight Gold', bg1: '#0f172a', bg2: '#1e293b', accent: '#d97706', accent2: '#fbbf24', light: '#f8fafc', dark: '#0f172a' }
  };

  const defaultCfg = {
    provider: 'offline', // 'offline' | 'ollama' | 'groq' | 'openrouter'
    ollamaUrl: 'http://localhost:11434',
    ollamaModel: 'qwen2.5:7b',
    groqKey: '',
    groqModel: 'llama-3.3-70b-versatile',
    openrouterKey: '',
    openrouterModel: 'meta-llama/llama-3.3-70b-instruct:free'
  };

  function loadCfg() {
    try { return Object.assign({}, defaultCfg, JSON.parse(localStorage.getItem(CFG_KEY) || '{}')); }
    catch (_) { return Object.assign({}, defaultCfg); }
  }
  function saveCfg(c) {
    try { localStorage.setItem(CFG_KEY, JSON.stringify(c)); } catch (_) {}
  }
  function loadTemplates() {
    try { return JSON.parse(localStorage.getItem(TPL_KEY) || '[]'); }
    catch (_) { return []; }
  }
  function saveTemplates(list) {
    try { localStorage.setItem(TPL_KEY, JSON.stringify(list)); } catch (_) {}
  }

  const state = {
    tab: 'deck', // 'deck' | 'upgrade' | 'templates'
    cfg: loadCfg(),
    prompt: 'Next-Gen Electric Vehicle Solid-State Batteries',
    slideCount: 5,
    theme: 'emerald',
    tone: 'Executive Pitch',
    blueprint: null, // { title, theme, slides: [...] }
    previewIdx: 0,
    busy: false,
    statusMsg: '',
    upgradeText: '',
    upgradeLayout: 'ribbon', // 'auto' | 'ribbon' | 'kpi' | 'roadmap' | 'hero' | 'outro'
    upgradedSlide: null
  };

  let modalEl = null;

  // =========================================================================
  // 1. STYLES
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('kk-aid-styles')) return;
    const style = document.createElement('style');
    style.id = 'kk-aid-styles';
    style.textContent = `
      @keyframes kkAidDrop {
        0%   { transform: translateY(-106%); opacity: 0; }
        20%  { opacity: 1; }
        100% { transform: translateY(0%); opacity: 1; }
      }
      @keyframes kkAidRise {
        0%   { transform: translateY(22px); opacity: 0; }
        100% { transform: translateY(0); opacity: 1; }
      }
      @keyframes kkAidGold {
        0%   { background-position: 0% 50%; }
        50%  { background-position: 100% 50%; }
        100% { background-position: 0% 50%; }
      }
      .kk-aid-anim-drop {
        transform: translateY(-106%); opacity: 0;
        animation: kkAidDrop 650ms cubic-bezier(0.22,1,0.36,1) var(--d, 0ms) forwards;
      }
      .kk-aid-anim-rise {
        opacity: 0;
        animation: kkAidRise 550ms cubic-bezier(0.22,1,0.36,1) var(--d, 0ms) forwards;
      }

      #kk-aid-modal {
        position: fixed; inset: 0; z-index: 999994;
        background: rgba(15, 23, 42, 0.78); backdrop-filter: blur(6px);
        display: none; align-items: center; justify-content: center;
        padding: 14px; font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
      }
      #kk-aid-modal.open { display: flex; }
      .kk-aid-dialog {
        width: min(1180px, 97vw); max-height: 93vh;
        background: #ffffff; border-radius: 18px; overflow: hidden;
        box-shadow: 0 28px 84px rgba(2, 6, 23, 0.5);
        display: flex; flex-direction: column; color: #0f172a;
      }
      .kk-aid-head {
        display: flex; align-items: center; justify-content: space-between;
        padding: 13px 20px; background: linear-gradient(135deg, #0f172a, #1e1b4b, #312e81);
        color: #f8fafc; gap: 10px; flex-wrap: wrap;
      }
      .kk-aid-title { font-size: 16px; font-weight: 800; display: flex; align-items: center; gap: 8px; }
      .kk-aid-tabs { display: flex; gap: 6px; background: rgba(255,255,255,0.12); padding: 4px; border-radius: 10px; flex-wrap: wrap; }
      .kk-aid-tab {
        border: none; background: transparent; color: #cbd5e1; padding: 7px 13px;
        border-radius: 7px; font-size: 12.5px; font-weight: 700; cursor: pointer;
      }
      .kk-aid-tab.active { background: #6366f1; color: #fff; box-shadow: 0 2px 10px rgba(99,102,241,0.45); }
      .kk-aid-close {
        border: none; background: rgba(255,255,255,0.14); color: #fff;
        width: 32px; height: 32px; border-radius: 8px; font-size: 18px; cursor: pointer;
      }
      .kk-aid-close:hover { background: #ef4444; }
      .kk-aid-body {
        display: grid; grid-template-columns: 365px 1fr; flex: 1; min-height: 0; overflow: hidden;
      }
      @media (max-width: 880px) {
        .kk-aid-body { grid-template-columns: 1fr; overflow-y: auto; }
      }
      .kk-aid-sidebar {
        padding: 15px; overflow-y: auto; border-right: 1px solid #e2e8f0;
        background: #f8fafc; display: flex; flex-direction: column; gap: 11px;
      }
      .kk-aid-stage-pane {
        padding: 16px; display: flex; flex-direction: column; align-items: center;
        justify-content: center; gap: 12px; background: #e2e8f0; overflow-y: auto;
      }
      .kk-aid-frame {
        width: 100%; max-width: 740px; aspect-ratio: 16 / 9;
        border-radius: 12px; overflow: hidden; position: relative;
        box-shadow: 0 18px 46px rgba(15,23,42,0.28); background: #fff;
        container-type: inline-size;
      }
      .kk-aid-strip {
        display: flex; gap: 7px; flex-wrap: wrap; justify-content: center; max-width: 740px;
      }
      .kk-aid-pill {
        border: 1px solid #cbd5e1; background: #fff; color: #334155; border-radius: 8px;
        padding: 5px 10px; font-size: 11.5px; font-weight: 700; cursor: pointer;
      }
      .kk-aid-pill.active { background: #4f46e5; color: #fff; border-color: #4f46e5; }
      .kk-aid-field { display: flex; flex-direction: column; gap: 4px; }
      .kk-aid-field label { font-size: 11.5px; font-weight: 700; color: #334155; display: flex; justify-content: space-between; }
      .kk-aid-field input, .kk-aid-field textarea, .kk-aid-field select {
        width: 100%; box-sizing: border-box; padding: 7px 10px;
        border: 1px solid #cbd5e1; border-radius: 8px; font-size: 12.5px; background: #fff; color: #0f172a;
      }
      .kk-aid-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .kk-aid-box {
        background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px;
        display: flex; flex-direction: column; gap: 8px;
      }
      .kk-aid-btn {
        border: none; border-radius: 9px; padding: 9px 14px; font-size: 12.5px;
        font-weight: 700; cursor: pointer; display: inline-flex; align-items: center;
        justify-content: center; gap: 6px;
      }
      .kk-aid-btn:disabled { opacity: 0.6; cursor: not-allowed; }
      .kk-aid-btn.primary { background: linear-gradient(135deg, #4f46e5, #2563eb); color: #fff; }
      .kk-aid-btn.success { background: linear-gradient(135deg, #16a34a, #15803d); color: #fff; }
      .kk-aid-btn.ghost   { background: #fff; color: #1e293b; border: 1px solid #cbd5e1; }
      .kk-aid-status {
        font-size: 11.5px; color: #334155; background: #eef2ff; border: 1px solid #c7d2fe;
        padding: 7px 10px; border-radius: 8px; line-height: 1.4;
      }
      .kk-aid-actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
    `;
    document.head.appendChild(style);
  }

  function esc(s) {
    return String(s || '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // =========================================================================
  // 2. OPEN-SOURCE AI PROVIDERS (OLLAMA, GROQ, OPENROUTER, OFFLINE ENGINE)
  // =========================================================================
  const SYSTEM_PROMPT = `You are Kaakitham AI Slide Director. Output ONLY valid JSON (no markdown fences, no commentary).
Schema:
{
  "title": "Deck Title",
  "slides": [
    { "type": "hero",    "keyword": "SHORT WORD", "title": "Full Title", "subtitle": "One crisp subtitle" },
    { "type": "ribbon",  "heading": "Slide Heading", "items": [ {"num":"01","title":"Short Title","body":"1-2 concise sentences"}, ... (4 items) ] },
    { "type": "kpi",     "heading": "Key Impact Metrics", "items": [ {"value":"3.4x","label":"Metric Name","note":"Short insight"}, ... (4 items) ] },
    { "type": "roadmap", "heading": "Execution Roadmap", "items": [ {"step":"Phase 1","title":"Milestone","body":"Short outcome"}, ... (4 items) ] },
    { "type": "outro",   "keyword": "THANKS", "subtitle": "FOR WATCHING" }
  ]
}
Keep copy crisp, specific to the topic, and executive-ready.`;

  function extractJson(raw) {
    const cleaned = String(raw || '').replace(/```json|```/gi, '').trim();
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start === -1 || end === -1) throw new Error('Model did not return valid JSON.');
    return JSON.parse(cleaned.slice(start, end + 1));
  }

  async function callOpenSourceLLM(userPrompt) {
    const c = state.cfg;
    if (c.provider === 'ollama') {
      const base = (c.ollamaUrl || 'http://localhost:11434').replace(/\/+$/, '');
      const res = await fetch(`${base}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: c.ollamaModel || 'qwen2.5:7b',
          format: 'json',
          stream: false,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: userPrompt }
          ]
        })
      });
      if (!res.ok) throw new Error(`Ollama HTTP ${res.status}. Make sure Ollama is running with OLLAMA_ORIGINS="*".`);
      const data = await res.json();
      return extractJson(data.message?.content || '');
    }

    if (c.provider === 'groq' || c.provider === 'openrouter') {
      const isGroq = c.provider === 'groq';
      const apiKey = isGroq ? c.groqKey : c.openrouterKey;
      if (!apiKey) throw new Error(`Please enter your free ${isGroq ? 'Groq' : 'OpenRouter'} API key first.`);
      const url = isGroq
        ? 'https://api.groq.com/openai/v1/chat/completions'
        : 'https://openrouter.ai/api/v1/chat/completions';
      const model = isGroq ? (c.groqModel || 'llama-3.3-70b-versatile') : (c.openrouterModel || 'meta-llama/llama-3.3-70b-instruct:free');
      const headers = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey.trim()}` };
      if (!isGroq) {
        headers['HTTP-Referer'] = location.origin || 'https://vishnu212007.github.io/kaakitham/';
        headers['X-Title'] = 'Kaakitham Studio';
      }
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model,
          temperature: 0.5,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: userPrompt }
          ]
        })
      });
      if (!res.ok) {
        const errTxt = await res.text().catch(() => '');
        throw new Error(`${isGroq ? 'Groq' : 'OpenRouter'} HTTP ${res.status}: ${errTxt.slice(0, 140)}`);
      }
      const data = await res.json();
      return extractJson(data.choices?.[0]?.message?.content || '');
    }

    return null; // offline mode handled locally
  }

  function buildOfflineDeck(promptText, count, tone) {
    const clean = (promptText || 'Kaakitham Presentation').trim();
    const lines = clean.split(/\r?\n/).map(l => l.replace(/^[-*•\d.)\s]+/, '').trim()).filter(Boolean);
    const topic = lines[0] || clean;
    const words = topic.split(/\s+/).filter(w => w.length > 2);
    const keyword = (words[0] || 'FUTURE').toUpperCase().slice(0, 10);

    const extraPoints = lines.slice(1);
    const pt = (i, fallbackTitle, fallbackBody) => {
      if (extraPoints[i]) {
        const parts = extraPoints[i].split(/[:—–-]/);
        return {
          title: (parts[0] || fallbackTitle).trim().slice(0, 32),
          body: (parts.slice(1).join(':').trim() || extraPoints[i]).slice(0, 130)
        };
      }
      return { title: fallbackTitle, body: fallbackBody };
    };

    const slides = [
      {
        type: 'hero',
        keyword,
        title: topic,
        subtitle: `${tone} • Crafted with Kaakitham AI Slide Director`
      },
      {
        type: 'ribbon',
        heading: `Core Pillars of ${topic}`,
        items: [
          Object.assign({ num: '01' }, pt(0, 'Problem Space', `Why traditional approaches to ${topic} create friction, higher cost, and slower results.`)),
          Object.assign({ num: '02' }, pt(1, 'Core Innovation', `A streamlined architecture built for reliability, speed, and measurable real-world impact.`)),
          Object.assign({ num: '03' }, pt(2, 'Key Advantage', `Delivers immediate usability with lower overhead and effortless cross-platform scaling.`)),
          Object.assign({ num: '04' }, pt(3, 'Next Milestone', `Clear execution path from working prototype to full production rollout.`))
        ]
      },
      {
        type: 'kpi',
        heading: `Projected Impact & Performance`,
        items: [
          { value: '3.2x', label: 'Faster Workflow',   note: `Streamlined execution across ${topic}` },
          { value: '45%',  label: 'Cost Reduction',    note: 'Lower operational overhead from day one' },
          { value: '99.4%',label: 'Reliability Score', note: 'Verified across real-world test cases' },
          { value: '100%', label: 'Ready to Scale',    note: 'Built for desktop, web & mobile teams' }
        ]
      },
      {
        type: 'roadmap',
        heading: `Execution Roadmap`,
        items: [
          { step: 'Phase 01', title: 'Foundation & Research', body: `Define core requirements and validate architecture for ${topic}.` },
          { step: 'Phase 02', title: 'Core Build & Testing',  body: 'Implement key modules, benchmark performance, and refine UX.' },
          { step: 'Phase 03', title: 'Pilot Launch',          body: 'Release to early adopters, gather live metrics, and iterate fast.' },
          { step: 'Phase 04', title: 'Global Scale',          body: 'Expand automation, ecosystem integrations, and continuous updates.' }
        ]
      },
      {
        type: 'outro',
        keyword: 'THANKS',
        subtitle: `QUESTIONS & DISCUSSION • ${topic.toUpperCase().slice(0, 28)}`
      }
    ];

    if (count > 5) {
      slides.splice(4, 0, {
        type: 'ribbon',
        heading: `Strategic Priorities`,
        items: [
          { num: '01', title: 'User Experience', body: 'Keep every workflow intuitive so new users get results in seconds.' },
          { num: '02', title: 'Performance',     body: 'Optimize response time, offline caching, and resource efficiency.' },
          { num: '03', title: 'Security',        body: 'Protect user data with local-first storage and transparent controls.' },
          { num: '04', title: 'Community',       body: 'Ship regular updates guided directly by real user feedback.' }
        ]
      });
    }
    return { title: topic, theme: state.theme, slides: slides.slice(0, Math.max(3, count)) };
  }

  function buildOfflineUpgradedSlide(rawText, layout) {
    const lines = String(rawText || '').split(/\r?\n/).map(l => l.replace(/^[-*•\d.)\s]+/, '').trim()).filter(Boolean);
    const heading = lines[0] || 'Key Highlights';
    const bullets = lines.slice(1);
    const chosen = layout === 'auto'
      ? (bullets.length >= 3 ? 'ribbon' : 'kpi')
      : layout;

    if (chosen === 'hero') {
      return { type: 'hero', keyword: (heading.split(/\s+/)[0] || 'VISION').toUpperCase().slice(0, 10), title: heading, subtitle: bullets.join(' • ') || 'Upgraded with Kaakitham AI' };
    }
    if (chosen === 'outro') {
      return { type: 'outro', keyword: 'THANKS', subtitle: heading.toUpperCase().slice(0, 36) };
    }
    if (chosen === 'kpi') {
      const items = [0, 1, 2, 3].map(i => {
        const line = bullets[i] || `Key Metric ${i + 1}`;
        const numMatch = line.match(/([0-9]+(?:\.[0-9]+)?[%xXkKmM+]?)/);
        return {
          value: numMatch ? numMatch[1] : `0${i + 1}`,
          label: line.split(/[:—-]/)[0].trim().slice(0, 24) || `Highlight ${i + 1}`,
          note: line.slice(0, 75)
        };
      });
      return { type: 'kpi', heading, items };
    }
    if (chosen === 'roadmap') {
      const items = [0, 1, 2, 3].map(i => {
        const line = bullets[i] || `Milestone ${i + 1}: Execute key deliverable`;
        const parts = line.split(/[:—-]/);
        return {
          step: `Step 0${i + 1}`,
          title: parts[0].trim().slice(0, 28),
          body: (parts.slice(1).join(':').trim() || line).slice(0, 110)
        };
      });
      return { type: 'roadmap', heading, items };
    }
    // Default: Animated Ribbon Cards
    const items = [0, 1, 2, 3].map(i => {
      const line = bullets[i] || `Key Point ${i + 1}: Clear actionable insight for your audience.`;
      const parts = line.split(/[:—-]/);
      return {
        num: `0${i + 1}`,
        title: parts[0].trim().slice(0, 28),
        body: (parts.slice(1).join(':').trim() || line).slice(0, 125)
      };
    });
    return { type: 'ribbon', heading, items };
  }

  // =========================================================================
  // 3. VISUAL SLIDE RENDERERS (DRIVING KAAKITHAM PRO STUDIO ENGINES)
  // =========================================================================
  function renderSlideHtml(slide, themeKey) {
    const t = THEMES[themeKey] || THEMES.emerald;
    const type = (slide && slide.type) || 'ribbon';

    if (type === 'hero') {
      return `
        <div style="position:relative;width:100%;height:100%;overflow:hidden;container-type:inline-size;
          background:linear-gradient(135deg,${t.bg1},${t.bg2});color:#fff;display:flex;flex-direction:column;
          align-items:center;justify-content:center;text-align:center;padding:6%;box-sizing:border-box;
          font-family:'Segoe UI',system-ui,sans-serif;">
          <div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;
            font-family:Impact,'Arial Black',sans-serif;font-weight:900;font-size:clamp(76px,22cqw,220px);
            color:rgba(255,255,255,0.14);letter-spacing:10px;pointer-events:none;user-select:none;">
            ${esc(slide.keyword || 'STUDIO')}
          </div>
          <div class="kk-aid-anim-rise" style="--d:0ms;position:relative;z-index:4;background:rgba(255,255,255,0.16);
            backdrop-filter:blur(8px);padding:5px 14px;border-radius:99px;font-size:clamp(10px,1.5cqw,13px);
            font-weight:700;letter-spacing:1.4px;text-transform:uppercase;margin-bottom:14px;">
            ${esc(slide.keyword || 'PRESENTATION')}
          </div>
          <div class="kk-aid-anim-rise" style="--d:120ms;position:relative;z-index:4;font-size:clamp(24px,5.2cqw,52px);
            font-weight:900;line-height:1.12;max-width:86%;text-shadow:0 8px 24px rgba(0,0,0,0.28);">
            ${esc(slide.title)}
          </div>
          <div class="kk-aid-anim-rise" style="--d:240ms;position:relative;z-index:4;margin-top:12px;
            font-size:clamp(12px,2cqw,19px);color:rgba(255,255,255,0.88);max-width:74%;line-height:1.45;">
            ${esc(slide.subtitle)}
          </div>
        </div>`;
    }

    if (type === 'ribbon') {
      const items = (slide.items || []).slice(0, 4);
      const cols = items.map((c, idx) => `
        <div style="flex:1;min-width:0;display:flex;flex-direction:column;height:100%;">
          <div style="position:relative;z-index:10;background:#f8fafc;">
            <div style="height:clamp(46px,9.5cqh,74px);background:linear-gradient(135deg,${t.accent2},${t.accent});
              clip-path:polygon(0% 0%,100% 0%,100% 72%,50% 100%,0% 72%);display:flex;align-items:center;
              justify-content:center;padding-bottom:8px;color:#fff;font-size:clamp(16px,2.8cqw,26px);font-weight:900;">
              ${esc(c.num || ('0' + (idx + 1)))}
            </div>
          </div>
          <div style="flex:1;overflow:hidden;margin-top:-14px;padding:0 3px 8px 3px;">
            <div class="kk-aid-anim-drop" style="--d:${idx * 220}ms;background:#fff;border:1px solid #e2e8f0;
              border-top:none;border-radius:0 0 12px 12px;height:100%;box-sizing:border-box;padding:24px 12px 12px;
              box-shadow:0 10px 24px rgba(15,23,42,0.09);display:flex;flex-direction:column;align-items:center;text-align:center;gap:7px;">
              <div style="font-size:clamp(11px,1.7cqw,16px);font-weight:800;color:#0f172a;">${esc(c.title)}</div>
              <div style="width:24px;height:3px;border-radius:99px;background:${t.accent};"></div>
              <div style="font-size:clamp(9.5px,1.25cqw,12.5px);color:#475569;line-height:1.45;">${esc(c.body)}</div>
            </div>
          </div>
        </div>`).join('');

      return `
        <div style="position:relative;width:100%;height:100%;box-sizing:border-box;background:#f8fafc;
          padding:4.5% 4.5% 5.5%;display:flex;flex-direction:column;gap:4%;container-type:inline-size;
          font-family:'Segoe UI',system-ui,sans-serif;overflow:hidden;">
          <div style="font-size:clamp(16px,2.8cqw,26px);font-weight:900;color:#0f172a;text-align:center;">
            ${esc(slide.heading || 'Key Highlights')}
          </div>
          <div style="flex:1;display:flex;gap:clamp(8px,1.6cqw,16px);min-height:0;">${cols}</div>
        </div>`;
    }

    if (type === 'kpi') {
      const items = (slide.items || []).slice(0, 4);
      const cards = items.map((k, idx) => `
        <div class="kk-aid-anim-rise" style="--d:${idx * 150}ms;background:#fff;border-radius:14px;padding:18px 14px;
          border-top:4px solid ${t.accent};box-shadow:0 12px 28px rgba(15,23,42,0.08);
          display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;gap:6px;">
          <div style="font-size:clamp(24px,4.8cqw,46px);font-weight:900;color:${t.accent};line-height:1;">${esc(k.value)}</div>
          <div style="font-size:clamp(11px,1.7cqw,15px);font-weight:800;color:#0f172a;">${esc(k.label)}</div>
          <div style="font-size:clamp(9.5px,1.25cqw,12px);color:#64748b;line-height:1.4;">${esc(k.note)}</div>
        </div>`).join('');

      return `
        <div style="position:relative;width:100%;height:100%;box-sizing:border-box;background:${t.light};
          padding:5.5% 5%;display:flex;flex-direction:column;gap:6%;container-type:inline-size;
          font-family:'Segoe UI',system-ui,sans-serif;overflow:hidden;">
          <div style="font-size:clamp(18px,3.1cqw,28px);font-weight:900;color:${t.dark};text-align:center;">
            ${esc(slide.heading || 'Impact Metrics')}
          </div>
          <div style="flex:1;display:grid;grid-template-columns:repeat(2,1fr);gap:clamp(10px,2cqw,18px);">${cards}</div>
        </div>`;
    }

    if (type === 'roadmap') {
      const items = (slide.items || []).slice(0, 4);
      const steps = items.map((s, idx) => `
        <div class="kk-aid-anim-rise" style="--d:${idx * 180}ms;flex:1;background:#fff;border-radius:14px;
          padding:16px 12px;border:1px solid #e2e8f0;box-shadow:0 10px 24px rgba(15,23,42,0.08);
          display:flex;flex-direction:column;gap:8px;position:relative;">
          <div style="display:inline-flex;align-self:flex-start;background:linear-gradient(135deg,${t.bg1},${t.bg2});
            color:#fff;font-size:clamp(9.5px,1.3cqw,12px);font-weight:800;padding:4px 10px;border-radius:99px;">
            ${esc(s.step || ('Step ' + (idx + 1)))}
          </div>
          <div style="font-size:clamp(11.5px,1.7cqw,16px);font-weight:800;color:#0f172a;line-height:1.25;">${esc(s.title)}</div>
          <div style="font-size:clamp(9.5px,1.25cqw,12.5px);color:#475569;line-height:1.45;">${esc(s.body)}</div>
        </div>`).join('');

      return `
        <div style="position:relative;width:100%;height:100%;box-sizing:border-box;background:#f8fafc;
          padding:5.5% 4.5%;display:flex;flex-direction:column;gap:6%;container-type:inline-size;
          font-family:'Segoe UI',system-ui,sans-serif;overflow:hidden;">
          <div style="font-size:clamp(18px,3.1cqw,28px);font-weight:900;color:#0f172a;text-align:center;">
            ${esc(slide.heading || 'Execution Roadmap')}
          </div>
          <div style="flex:1;display:flex;gap:clamp(8px,1.5cqw,14px);align-items:stretch;">${steps}</div>
        </div>`;
    }

    // Outro: Liquid-Gold Masked THANKS
    return `
      <div style="position:relative;width:100%;height:100%;overflow:hidden;background:#05060b;
        display:flex;flex-direction:column;align-items:center;justify-content:center;container-type:inline-size;
        font-family:'Segoe UI',system-ui,sans-serif;">
        <div style="font-family:Impact,'Arial Black',sans-serif;font-weight:900;
          font-size:clamp(54px,19cqw,185px);letter-spacing:8px;line-height:0.95;
          background:linear-gradient(120deg,#92400e,#f59e0b,#fef08a,#d97706,#fbbf24,#92400e);
          background-size:260% 260%;-webkit-background-clip:text;background-clip:text;color:transparent;
          animation:kkAidGold 5.5s ease-in-out infinite;">
          ${esc(slide.keyword || 'THANKS')}
        </div>
        <div style="margin-top:10px;font-size:clamp(11px,2cqw,20px);font-weight:800;letter-spacing:4px;
          color:#fde68a;text-transform:uppercase;text-align:center;padding:0 6%;">
          ${esc(slide.subtitle || 'FOR WATCHING')}
        </div>
      </div>`;
  }

  // =========================================================================
  // 4. DUAL-ENGINE PPT SLIDE TARGETING & MOUNTING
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
      return { engine: 'native', el: nativeSlides[0] };
    }
    return null;
  }

  function readActiveSlideText() {
    const hit = getActiveSlideTarget();
    if (!hit || !hit.el) return '';
    return (hit.el.innerText || hit.el.textContent || '')
      .replace(/Edit|Replay|Remove/gi, '')
      .replace(/\n{3,}/g, '\n')
      .trim();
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
          setTimeout(resolve, 160);
        }, 250);
      } else {
        setTimeout(resolve, 120);
      }
    });
  }

  function mountSlideOnElement(targetEl, slide, themeKey) {
    if (!targetEl) return;
    const existing = targetEl.querySelector('.kk-fx-layer');
    if (existing) existing.remove();
    if (getComputedStyle(targetEl).position === 'static') targetEl.style.position = 'relative';

    const wrap = document.createElement('div');
    wrap.className = 'kk-fx-layer';
    wrap.dataset.kkAiType = slide.type || 'ribbon';
    wrap.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:25;overflow:hidden;pointer-events:auto;container-type:inline-size;';

    function paint() {
      wrap.innerHTML = renderSlideHtml(slide, themeKey) + `
        <div class="kk-fx-slide-bar" style="position:absolute;top:8px;right:8px;z-index:35;display:flex;gap:5px;background:rgba(15,23,42,.82);padding:4px 7px;border-radius:8px;">
          <button type="button" data-act="replay" style="border:none;border-radius:5px;padding:4px 8px;font-size:11px;font-weight:700;color:#fff;background:#16a34a;cursor:pointer;">▶ Replay</button>
          <button type="button" data-act="edit" style="border:none;border-radius:5px;padding:4px 8px;font-size:11px;font-weight:700;color:#fff;background:#4f46e5;cursor:pointer;">AI Studio</button>
          <button type="button" data-act="remove" style="border:none;border-radius:5px;padding:4px 8px;font-size:11px;font-weight:700;color:#fff;background:#ef4444;cursor:pointer;">×</button>
        </div>`;
      wrap.querySelector('[data-act="replay"]').onclick = e => { e.stopPropagation(); paint(); };
      wrap.querySelector('[data-act="edit"]').onclick = e => { e.stopPropagation(); openModal('deck'); };
      wrap.querySelector('[data-act="remove"]').onclick = e => { e.stopPropagation(); wrap.remove(); };
    }
    paint();
    targetEl.appendChild(wrap);
  }

  async function applyFullDeckToPPT() {
    if (!state.blueprint || !state.blueprint.slides?.length) return;
    const hit0 = getActiveSlideTarget();
    if (!hit0) {
      alert('Switch to Kaakitham PPT workspace first so I can insert the slides.');
      return;
    }
    const slides = state.blueprint.slides;
    const themeKey = state.blueprint.theme || state.theme;
    for (let i = 0; i < slides.length; i++) {
      if (i > 0) await addSlideAndWait();
      const target = getActiveSlideTarget();
      if (target && target.el) mountSlideOnElement(target.el, slides[i], themeKey);
    }
    closeModal();
  }

  // =========================================================================
  // 5. ACTIONS: GENERATE DECK, UPGRADE SLIDE, TEST OLLAMA
  // =========================================================================
  async function runGenerateDeck() {
    state.busy = true;
    state.statusMsg = state.cfg.provider === 'offline'
      ? 'Building animated slide blueprint offline...'
      : `Generating ${state.slideCount}-slide deck via ${state.cfg.provider.toUpperCase()}...`;
    renderModal();
    try {
      let bp = null;
      if (state.cfg.provider !== 'offline') {
        const userMsg = `Create a ${state.slideCount}-slide presentation about: "${state.prompt}". Tone: ${state.tone}. Include a hero slide first, animated ribbon/kpi/roadmap slides in the middle, and an outro slide last.`;
        bp = await callOpenSourceLLM(userMsg);
        bp.theme = state.theme;
      } else {
        bp = buildOfflineDeck(state.prompt, state.slideCount, state.tone);
      }
      if (!bp || !Array.isArray(bp.slides) || !bp.slides.length) {
        throw new Error('Empty slide list returned.');
      }
      state.blueprint = bp;
      state.previewIdx = 0;
      state.statusMsg = `Ready! ${bp.slides.length} animated slides generated (${state.cfg.provider.toUpperCase()}).`;
    } catch (err) {
      state.blueprint = buildOfflineDeck(state.prompt, state.slideCount, state.tone);
      state.previewIdx = 0;
      state.statusMsg = `API note: ${err.message} — built instant offline blueprint instead so you can still proceed!`;
    } finally {
      state.busy = false;
      renderModal();
    }
  }

  async function runUpgradeSlide() {
    const raw = (state.upgradeText || '').trim();
    if (!raw) {
      state.statusMsg = 'Paste your slide text (or click "Read Active Slide") first.';
      renderModal();
      return;
    }
    state.busy = true;
    state.statusMsg = `Upgrading slide via ${state.cfg.provider.toUpperCase()}...`;
    renderModal();
    try {
      let slide = null;
      if (state.cfg.provider !== 'offline') {
        const targetType = state.upgradeLayout === 'auto' ? 'best visual type (ribbon, kpi, roadmap, or hero)' : state.upgradeLayout;
        const bp = await callOpenSourceLLM(`Convert this plain slide content into 1 upgraded slide JSON with type "${targetType}". Return { "title": "Upgraded", "slides": [ ...single slide... ] }.\n\nContent:\n${raw}`);
        slide = bp?.slides?.[0];
      }
      state.upgradedSlide = slide || buildOfflineUpgradedSlide(raw, state.upgradeLayout);
      state.statusMsg = 'Slide upgraded! Preview on the right and click Insert.';
    } catch (err) {
      state.upgradedSlide = buildOfflineUpgradedSlide(raw, state.upgradeLayout);
      state.statusMsg = `API note: ${err.message} — upgraded offline cleanly!`;
    } finally {
      state.busy = false;
      renderModal();
    }
  }

  async function testOllamaConnection() {
    const base = (state.cfg.ollamaUrl || 'http://localhost:11434').replace(/\/+$/, '');
    state.statusMsg = `Checking Ollama at ${base}...`;
    renderModal();
    try {
      const res = await fetch(`${base}/api/tags`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const names = (data.models || []).map(m => m.name);
      if (names.length && !names.includes(state.cfg.ollamaModel)) {
        state.cfg.ollamaModel = names[0];
        saveCfg(state.cfg);
      }
      state.statusMsg = names.length
        ? `Connected to Ollama! Found models: ${names.slice(0, 5).join(', ')}`
        : 'Connected to Ollama, but no models installed yet. Run: ollama pull qwen2.5:7b';
    } catch (err) {
      state.statusMsg = `Could not reach Ollama (${err.message}). Start Ollama with OLLAMA_ORIGINS="*" on Windows.`;
    }
    renderModal();
  }

  // =========================================================================
  // 6. MODAL RENDERING
  // =========================================================================
  function renderProviderBlock() {
    const c = state.cfg;
    let extra = '';
    if (c.provider === 'ollama') {
      extra = `
        <div class="kk-aid-row">
          <div class="kk-aid-field"><label>Ollama URL</label><input type="text" id="kka-ourl" value="${esc(c.ollamaUrl)}" /></div>
          <div class="kk-aid-field"><label>Model</label><input type="text" id="kka-omod" value="${esc(c.ollamaModel)}" placeholder="qwen2.5:7b" /></div>
        </div>
        <button type="button" class="kk-aid-btn ghost" id="kka-otest" style="padding:6px 10px;font-size:11.5px;">Test Local Ollama Connection</button>`;
    } else if (c.provider === 'groq') {
      extra = `
        <div class="kk-aid-field"><label>Free Groq API Key (stored locally)</label><input type="password" id="kka-gkey" value="${esc(c.groqKey)}" placeholder="gsk_..." /></div>
        <div class="kk-aid-field"><label>Open-Source Model</label><input type="text" id="kka-gmod" value="${esc(c.groqModel)}" /></div>`;
    } else if (c.provider === 'openrouter') {
      extra = `
        <div class="kk-aid-field"><label>OpenRouter API Key (stored locally)</label><input type="password" id="kka-okey" value="${esc(c.openrouterKey)}" placeholder="sk-or-..." /></div>
        <div class="kk-aid-field"><label>Free Model ID</label><input type="text" id="kka-ormod" value="${esc(c.openrouterModel)}" /></div>`;
    }

    return `
      <div class="kk-aid-box">
        <div class="kk-aid-field">
          <label>Open-Source AI Engine</label>
          <select id="kka-prov">
            <option value="offline"    ${c.provider === 'offline' ? 'selected' : ''}>Offline Smart Engine (Instant, Zero Setup)</option>
            <option value="ollama"     ${c.provider === 'ollama' ? 'selected' : ''}>Local Ollama (Qwen 2.5 / Llama 3.2 / Gemma 3)</option>
            <option value="groq"       ${c.provider === 'groq' ? 'selected' : ''}>Groq Cloud (Free Open-Source Llama/Qwen)</option>
            <option value="openrouter" ${c.provider === 'openrouter' ? 'selected' : ''}>OpenRouter (Free Open-Source Models)</option>
          </select>
        </div>
        ${extra}
      </div>`;
  }

  function bindProviderBlock(sb) {
    const c = state.cfg;
    const prov = sb.querySelector('#kka-prov');
    if (prov) prov.onchange = e => { c.provider = e.target.value; saveCfg(c); renderModal(); };
    const ourl = sb.querySelector('#kka-ourl'); if (ourl) ourl.oninput = e => { c.ollamaUrl = e.target.value; saveCfg(c); };
    const omod = sb.querySelector('#kka-omod'); if (omod) omod.oninput = e => { c.ollamaModel = e.target.value; saveCfg(c); };
    const otest = sb.querySelector('#kka-otest'); if (otest) otest.onclick = testOllamaConnection;
    const gkey = sb.querySelector('#kka-gkey'); if (gkey) gkey.oninput = e => { c.groqKey = e.target.value; saveCfg(c); };
    const gmod = sb.querySelector('#kka-gmod'); if (gmod) gmod.oninput = e => { c.groqModel = e.target.value; saveCfg(c); };
    const okey = sb.querySelector('#kka-okey'); if (okey) okey.oninput = e => { c.openrouterKey = e.target.value; saveCfg(c); };
    const ormod = sb.querySelector('#kka-ormod'); if (ormod) ormod.oninput = e => { c.openrouterModel = e.target.value; saveCfg(c); };
  }

  function renderModal() {
    if (!modalEl) return;
    modalEl.querySelectorAll('.kk-aid-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === state.tab));
    const sb = modalEl.querySelector('.kk-aid-sidebar');
    const frame = modalEl.querySelector('.kk-aid-frame');
    const strip = modalEl.querySelector('.kk-aid-strip');
    const actions = modalEl.querySelector('.kk-aid-actions');

    const themeOpts = Object.entries(THEMES).map(([k, v]) =>
      `<option value="${k}" ${state.theme === k ? 'selected' : ''}>${v.name}</option>`
    ).join('');
    const statusHtml = state.statusMsg ? `<div class="kk-aid-status">${esc(state.statusMsg)}</div>` : '';

    if (state.tab === 'deck') {
      if (!state.blueprint) state.blueprint = buildOfflineDeck(state.prompt, state.slideCount, state.tone);
      sb.innerHTML = `
        ${renderProviderBlock()}
        <div class="kk-aid-field">
          <label>Presentation Prompt or Outline</label>
          <textarea rows="4" id="kka-prompt" placeholder="Describe your deck or paste bullet points...">${esc(state.prompt)}</textarea>
        </div>
        <div class="kk-aid-row">
          <div class="kk-aid-field">
            <label>Slides</label>
            <select id="kka-cnt">
              <option value="4" ${state.slideCount === 4 ? 'selected' : ''}>4 Slides</option>
              <option value="5" ${state.slideCount === 5 ? 'selected' : ''}>5 Slides</option>
              <option value="6" ${state.slideCount === 6 ? 'selected' : ''}>6 Slides</option>
            </select>
          </div>
          <div class="kk-aid-field">
            <label>Visual Theme</label>
            <select id="kka-theme">${themeOpts}</select>
          </div>
        </div>
        <div class="kk-aid-field">
          <label>Tone / Audience</label>
          <select id="kka-tone">
            <option ${state.tone === 'Executive Pitch' ? 'selected' : ''}>Executive Pitch</option>
            <option ${state.tone === 'Academic & Classroom' ? 'selected' : ''}>Academic & Classroom</option>
            <option ${state.tone === 'Product Launch' ? 'selected' : ''}>Product Launch</option>
            <option ${state.tone === 'Technical Architecture' ? 'selected' : ''}>Technical Architecture</option>
          </select>
        </div>
        <button type="button" class="kk-aid-btn primary" id="kka-gen" ${state.busy ? 'disabled' : ''}>
          ${state.busy ? 'Generating...' : '\u2728 Generate Animated Deck Blueprint'}
        </button>
        ${statusHtml}
      `;
      bindProviderBlock(sb);
      sb.querySelector('#kka-prompt').oninput = e => { state.prompt = e.target.value; };
      sb.querySelector('#kka-cnt').onchange = e => { state.slideCount = +e.target.value; };
      sb.querySelector('#kka-theme').onchange = e => {
        state.theme = e.target.value;
        if (state.blueprint) state.blueprint.theme = state.theme;
        renderModal();
      };
      sb.querySelector('#kka-tone').onchange = e => { state.tone = e.target.value; };
      sb.querySelector('#kka-gen').onclick = runGenerateDeck;

      const slides = state.blueprint.slides || [];
      const cur = slides[state.previewIdx] || slides[0];
      frame.innerHTML = cur ? renderSlideHtml(cur, state.blueprint.theme || state.theme) : '';
      strip.innerHTML = slides.map((s, i) =>
        `<button type="button" class="kk-aid-pill ${i === state.previewIdx ? 'active' : ''}" data-pidx="${i}">Slide ${i + 1}: ${esc(s.type)}</button>`
      ).join('');
      strip.querySelectorAll('[data-pidx]').forEach(b => {
        b.onclick = () => { state.previewIdx = +b.dataset.pidx; renderModal(); };
      });
      actions.innerHTML = `
        <button type="button" class="kk-aid-btn success" id="kka-apply-all">\u{1F680} Build Full ${slides.length}-Slide Deck in PPT</button>
        <button type="button" class="kk-aid-btn ghost" id="kka-apply-one">\u2795 Insert Only This Slide</button>
        <button type="button" class="kk-aid-btn ghost" id="kka-save-tpl">\u{1F4BE} Save as Template</button>
      `;
      actions.querySelector('#kka-apply-all').onclick = applyFullDeckToPPT;
      actions.querySelector('#kka-apply-one').onclick = () => {
        const hit = getActiveSlideTarget();
        if (!hit) return alert('Open a PPT slide first.');
        mountSlideOnElement(hit.el, cur, state.blueprint.theme || state.theme);
        closeModal();
      };
      actions.querySelector('#kka-save-tpl').onclick = () => {
        const list = loadTemplates();
        list.unshift({
          id: Date.now().toString(36),
          savedAt: new Date().toLocaleString(),
          name: state.blueprint.title || 'Custom AI Deck',
          blueprint: state.blueprint
        });
        saveTemplates(list.slice(0, 20));
        state.statusMsg = 'Saved to My Saved Templates!';
        renderModal();
      };
      return;
    }

    if (state.tab === 'upgrade') {
      if (!state.upgradedSlide) {
        state.upgradedSlide = buildOfflineUpgradedSlide(
          state.upgradeText || 'Market Highlights\nGrowth: 3.4x faster adoption\nSavings: 42% lower operating cost\nReach: Available on Windows, Web & Android\nSpeed: Instant offline rendering',
          state.upgradeLayout
        );
      }
      sb.innerHTML = `
        ${renderProviderBlock()}
        <div class="kk-aid-field">
          <label>Plain Slide Text to Upgrade
            <button type="button" id="kka-read-cur" style="border:none;background:#e0e7ff;color:#3730a3;border-radius:6px;padding:2px 7px;font-size:10.5px;font-weight:700;cursor:pointer;">Read Active Slide</button>
          </label>
          <textarea rows="5" id="kka-up-txt" placeholder="Line 1 = Heading&#10;Line 2..5 = Bullet points...">${esc(state.upgradeText)}</textarea>
        </div>
        <div class="kk-aid-row">
          <div class="kk-aid-field">
            <label>Upgrade Layout</label>
            <select id="kka-up-lay">
              <option value="ribbon"  ${state.upgradeLayout === 'ribbon' ? 'selected' : ''}>Animated Ribbon Cards</option>
              <option value="kpi"     ${state.upgradeLayout === 'kpi' ? 'selected' : ''}>KPI Metrics Grid</option>
              <option value="roadmap" ${state.upgradeLayout === 'roadmap' ? 'selected' : ''}>4-Step Visual Roadmap</option>
              <option value="hero"    ${state.upgradeLayout === 'hero' ? 'selected' : ''}>3D Bold Hero</option>
              <option value="outro"   ${state.upgradeLayout === 'outro' ? 'selected' : ''}>Liquid-Gold Outro</option>
            </select>
          </div>
          <div class="kk-aid-field">
            <label>Color Theme</label>
            <select id="kka-up-th">${themeOpts}</select>
          </div>
        </div>
        <button type="button" class="kk-aid-btn primary" id="kka-up-go" ${state.busy ? 'disabled' : ''}>
          ${state.busy ? 'Upgrading...' : '\u2728 Upgrade Boring Slide'}
        </button>
        ${statusHtml}
      `;
      bindProviderBlock(sb);
      sb.querySelector('#kka-read-cur').onclick = () => {
        const txt = readActiveSlideText();
        state.upgradeText = txt || state.upgradeText;
        state.statusMsg = txt ? 'Loaded text from active PPT slide!' : 'Active slide has no plain text — paste bullets above.';
        renderModal();
      };
      sb.querySelector('#kka-up-txt').oninput = e => { state.upgradeText = e.target.value; };
      sb.querySelector('#kka-up-lay').onchange = e => { state.upgradeLayout = e.target.value; };
      sb.querySelector('#kka-up-th').onchange = e => { state.theme = e.target.value; renderModal(); };
      sb.querySelector('#kka-up-go').onclick = runUpgradeSlide;

      frame.innerHTML = renderSlideHtml(state.upgradedSlide, state.theme);
      strip.innerHTML = '';
      actions.innerHTML = `
        <button type="button" class="kk-aid-btn success" id="kka-up-ins">\u2728 Replace Active Slide</button>
        <button type="button" class="kk-aid-btn ghost" id="kka-up-new">\u2795 Insert on New Slide</button>
      `;
      actions.querySelector('#kka-up-ins').onclick = () => {
        const hit = getActiveSlideTarget();
        if (!hit) return alert('Open a PPT slide first.');
        mountSlideOnElement(hit.el, state.upgradedSlide, state.theme);
        closeModal();
      };
      actions.querySelector('#kka-up-new').onclick = async () => {
        await addSlideAndWait();
        const hit = getActiveSlideTarget();
        if (hit) mountSlideOnElement(hit.el, state.upgradedSlide, state.theme);
        closeModal();
      };
      return;
    }

    // Tab 3: Saved Templates
    const list = loadTemplates();
    sb.innerHTML = list.length
      ? list.map((t, i) => `
          <div class="kk-aid-box">
            <div style="font-weight:800;font-size:13px;">${esc(t.name)}</div>
            <div style="font-size:11px;color:#64748b;">${t.blueprint?.slides?.length || 0} slides • ${esc(t.savedAt)}</div>
            <div style="display:flex;gap:6px;">
              <button type="button" class="kk-aid-btn primary" data-load-tpl="${i}" style="flex:1;padding:6px 8px;font-size:11.5px;">Load Blueprint</button>
              <button type="button" class="kk-aid-btn ghost" data-del-tpl="${i}" style="padding:6px 10px;font-size:11.5px;">Delete</button>
            </div>
          </div>`).join('')
      : `<div class="kk-aid-status">No saved templates yet. Generate a deck in Tab 1 and click <strong>Save as Template</strong> to build your own reusable library.</div>`;

    sb.querySelectorAll('[data-load-tpl]').forEach(b => {
      b.onclick = () => {
        const item = list[+b.dataset.loadTpl];
        if (!item) return;
        state.blueprint = JSON.parse(JSON.stringify(item.blueprint));
        state.theme = state.blueprint.theme || state.theme;
        state.previewIdx = 0;
        state.tab = 'deck';
        state.statusMsg = `Loaded template: ${item.name}`;
        renderModal();
      };
    });
    sb.querySelectorAll('[data-del-tpl]').forEach(b => {
      b.onclick = () => {
        list.splice(+b.dataset.delTpl, 1);
        saveTemplates(list);
        renderModal();
      };
    });
  }

  function ensureModal() {
    if (modalEl) return modalEl;
    injectStyles();
    modalEl = document.createElement('div');
    modalEl.id = 'kk-aid-modal';
    modalEl.innerHTML = `
      <div class="kk-aid-dialog" role="dialog" aria-label="Kaakitham AI Slide Director">
        <div class="kk-aid-head">
          <div class="kk-aid-title">\u{1F916} Kaakitham AI Slide Director</div>
          <div class="kk-aid-tabs">
            <button type="button" class="kk-aid-tab active" data-tab="deck">\u{1F916} Prompt \u2192 Full Deck</button>
            <button type="button" class="kk-aid-tab" data-tab="upgrade">\u2728 AI Upgrade Slide</button>
            <button type="button" class="kk-aid-tab" data-tab="templates">\u{1F4DA} Saved Templates</button>
          </div>
          <button type="button" class="kk-aid-close" aria-label="Close">×</button>
        </div>
        <div class="kk-aid-body">
          <div class="kk-aid-sidebar"></div>
          <div class="kk-aid-stage-pane">
            <div class="kk-aid-frame"></div>
            <div class="kk-aid-strip"></div>
            <div class="kk-aid-actions"></div>
          </div>
        </div>
      </div>`;

    modalEl.addEventListener('click', e => { if (e.target === modalEl) closeModal(); });
    modalEl.querySelector('.kk-aid-close').onclick = closeModal;
    modalEl.querySelectorAll('.kk-aid-tab').forEach(b => {
      b.onclick = () => { state.tab = b.dataset.tab; renderModal(); };
    });
    document.body.appendChild(modalEl);
    return modalEl;
  }

  function openModal(tab) {
    ensureModal();
    if (tab === 'upgrade' || tab === 'templates' || tab === 'deck') state.tab = tab;
    if (state.tab === 'upgrade' && !state.upgradeText) {
      const txt = readActiveSlideText();
      if (txt) state.upgradeText = txt;
    }
    renderModal();
    modalEl.classList.add('open');
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('open');
  }

  global.KaakithamAIDeck = {
    open: openModal,
    openDeck: () => openModal('deck'),
    openUpgrade: () => openModal('upgrade'),
    openTemplates: () => openModal('templates'),
    close: closeModal
  };
})(window);