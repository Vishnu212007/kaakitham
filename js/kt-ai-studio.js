(() => {
  if (window.__ktaiLoaded) return;
  window.__ktaiLoaded = true;

  const STORE_KEY = 'kaakitham_ai_studio_v2';
  const SECRET_KEY = 'kaakitham_ai_studio_secrets_v2';
  const TR_KEY = 'kaakitham_ppt_transitions_v1';
  const MCP_URL = 'https://kaakitham.onrender.com/mcp';
  const DEFAULT_PHOTO = 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?w=1200';

  const ACTION_SYSTEM_RULES =
    'You are Kaakitham AI Copilot integrated directly inside a live Word/PPT/PDF editor. ' +
    'Give a concise, helpful response. Whenever the user asks to edit or add something to the slide/document ' +
    '(table, bullets, text, title, heading, chart, SmartArt, shape, text mask, theme, transition, new slide, duplicate slide, notes, footer, replace text, clear slide), ' +
    'append ONE fenced JSON block at the very end using the exact fence name kaakitham_actions containing a JSON array. ' +
    'Supported objects: ' +
    '{"action":"add_table","headers":["Col1","Col2"],"rows":[["v1","v2"]]}, ' +
    '{"action":"add_bullets","items":["point 1","point 2"]}, ' +
    '{"action":"add_text","text":"..."}, ' +
    '{"action":"set_title","text":"..."}, ' +
    '{"action":"add_heading","text":"..."}, ' +
    '{"action":"add_chart","type":"bar","title":"...","labels":["Q1","Q2"],"values":[10,20]}, ' +
    '{"action":"add_smartart","items":["Step 1","Step 2"]}, ' +
    '{"action":"add_shape","shape":"circle","color":"#2563eb"}, ' +
    '{"action":"add_mask","word":"PARIS"}, ' +
    '{"action":"set_theme","theme":"Midnight"}, ' +
    '{"action":"set_transition","transition":"morph"}, ' +
    '{"action":"new_slide"}, {"action":"duplicate_slide"}, ' +
    '{"action":"set_notes","text":"..."}, ' +
    '{"action":"replace_text","find":"old","replace":"new"}, ' +
    '{"action":"add_footer","text":"..."}, {"action":"clear_slide"}.';

  const detectBrowser = () => {
    const ua = navigator.userAgent || '';
    if (/Edg\//i.test(ua)) return 'Microsoft Edge';
    if (/OPR\//i.test(ua)) return 'Opera';
    if (/Firefox\//i.test(ua)) return 'Firefox';
    if (/Chrome\//i.test(ua)) return 'Chrome';
    if (/Safari\//i.test(ua)) return 'Safari';
    return 'Browser';
  };
  const BROWSER_NAME = detectBrowser();
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
  const isVis = el => {
    if (!el || !document.body.contains(el)) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const safeUrl = (raw, allowData = false) => {
    const v = String(raw || '').trim();
    if (!v) return '';
    if (allowData && /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(v)) return v;
    try {
      const u = new URL(v, location.href);
      return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : '';
    } catch { return ''; }
  };

  const defaults = () => ({
    provider: 'local',
    useContext: true,
    autoApply: true,
    ctxScope: 'slide',
    dockPush: window.innerWidth >= 1024,
    geminiKey: '',
    geminiModel: 'gemini-2.5-flash',
    openaiUrl: 'https://api.openai.com/v1/chat/completions',
    openaiKey: '',
    openaiModel: 'gpt-4o-mini',
    groqKey: '',
    groqModel: 'llama-3.1-8b-instant',
    openrouterKey: '',
    openrouterModel: 'meta-llama/llama-3.1-8b-instruct:free',
    hfKey: '',
    hfModel: 'HuggingFaceH4/zephyr-7b-beta',
    ollamaUrl: 'http://localhost:11434/api/chat',
    ollamaModel: 'llama3.2:3b'
  });

  let cfg = defaults();
  try {
    const parsed = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
    const sec = JSON.parse(sessionStorage.getItem(SECRET_KEY) || '{}');
    cfg = Object.assign(defaults(), parsed);
    // Migrate legacy keys out of localStorage into sessionStorage
    if (parsed.geminiKey || parsed.openaiKey || parsed.groqKey || parsed.openrouterKey || parsed.hfKey) {
      if (parsed.geminiKey && !sec.geminiKey) sec.geminiKey = parsed.geminiKey;
      if (parsed.openaiKey && !sec.openaiKey) sec.openaiKey = parsed.openaiKey;
      if (parsed.groqKey && !sec.groqKey) sec.groqKey = parsed.groqKey;
      if (parsed.openrouterKey && !sec.openrouterKey) sec.openrouterKey = parsed.openrouterKey;
      if (parsed.hfKey && !sec.hfKey) sec.hfKey = parsed.hfKey;
      try { sessionStorage.setItem(SECRET_KEY, JSON.stringify(sec)); } catch {}
      delete parsed.geminiKey;
      delete parsed.openaiKey;
      delete parsed.groqKey;
      delete parsed.openrouterKey;
      delete parsed.hfKey;
      try { localStorage.setItem(STORE_KEY, JSON.stringify(parsed)); } catch {}
    }
    cfg.geminiKey = sec.geminiKey || '';
    cfg.openaiKey = sec.openaiKey || '';
    cfg.groqKey = sec.groqKey || '';
    cfg.openrouterKey = sec.openrouterKey || '';
    cfg.hfKey = sec.hfKey || '';
    // Heal any previously saved corrupted Markdown URLs or non-existent placeholder model IDs
    if (!cfg.openaiUrl || cfg.openaiUrl.includes('[')) cfg.openaiUrl = 'https://api.openai.com/v1/chat/completions';
    if (!cfg.geminiModel || cfg.geminiModel === 'gemini-3.5-flash-lite') cfg.geminiModel = 'gemini-2.5-flash';
    if (!cfg.openaiModel || cfg.openaiModel === 'gpt-6-luna') cfg.openaiModel = 'gpt-4o-mini';
  } catch {}
  const saveCfg = () => {
    try {
      const publicCfg = Object.assign({}, cfg, { geminiKey: '', openaiKey: '', groqKey: '', openrouterKey: '', hfKey: '' });
      delete publicCfg.geminiKey;
      delete publicCfg.openaiKey;
      delete publicCfg.groqKey;
      delete publicCfg.openrouterKey;
      delete publicCfg.hfKey;
      localStorage.setItem(STORE_KEY, JSON.stringify(publicCfg));
      if (cfg.geminiKey || cfg.openaiKey || cfg.groqKey || cfg.openrouterKey || cfg.hfKey) {
        sessionStorage.setItem(SECRET_KEY, JSON.stringify({ geminiKey: cfg.geminiKey || '', openaiKey: cfg.openaiKey || '', groqKey: cfg.groqKey || '', openrouterKey: cfg.openrouterKey || '', hfKey: cfg.hfKey || '' }));
      } else {
        sessionStorage.removeItem(SECRET_KEY);
      }
    } catch {}
  };

  let history = [];
  let lastEditable = null;
  let lastRange = null;
  let browserSession = null;
  let activeRec = null;
  let recognizing = false;
  let bypassNext = false;
  let origBtnRef = null;

  function toast(msg) {
    let t = document.getElementById('ktai-toast');
    if (!t) { t = document.createElement('div'); t.id = 'ktai-toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(t._tm); t._tm = setTimeout(() => t.classList.remove('show'), 2500);
  }

  /* Track active slide / document editable */
  document.addEventListener('selectionchange', () => {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const node = sel.anchorNode;
    const el = node && (node.nodeType === 1 ? node : node.parentElement);
    if (!el || el.closest('#ktai-drawer, #ktai-fab')) return;
    const ed = el.closest('.page-editable, [contenteditable="true"]');
    if (ed) {
      lastEditable = ed;
      try { lastRange = sel.getRangeAt(0).cloneRange(); } catch {}
      updateCtxBadge();
    }
  });

  function getActiveEditable() {
    if (lastEditable && isVis(lastEditable)) return lastEditable;
    return Array.from(document.querySelectorAll(
      '#kkt-ws-root [contenteditable="true"], #kkt-ppt-root [contenteditable="true"], .doc-page.active-page .page-editable, .page-card.active .page-editable, .slide.active .page-editable, .page.active .page-editable, .page-editable'
    )).find(isVis) || document.querySelector('.page-editable');
  }
  function getActiveCard() {
    const ed = getActiveEditable();
    if (!ed) return null;
    return ed.closest('.doc-page, .page-card, .slide-card, .slide-canvas, .page-wrapper, .page') || ed.parentElement;
  }
  function getSlideIdx() {
    if (typeof activePageIndex === 'number') return activePageIndex;
    if (typeof currentPageIndex === 'number') return currentPageIndex;
    const eds = Array.from(document.querySelectorAll('.page-editable'));
    const i = eds.indexOf(getActiveEditable());
    return i >= 0 ? i : 0;
  }
  function getContextText() {
    if (!cfg.useContext) return '';
    if (cfg.ctxScope === 'selection') {
      const sel = window.getSelection();
      const s = sel && !sel.anchorNode?.parentElement?.closest?.('#ktai-drawer') ? sel.toString().trim() : '';
      return (s || (lastRange ? lastRange.toString().trim() : '')).slice(0, 6000);
    }
    if (cfg.ctxScope === 'all') {
      const nodes = Array.from(document.querySelectorAll('#kkt-ws-root [contenteditable="true"], #kkt-ppt-root [contenteditable="true"], .page-editable')).filter(isVis);
      return (nodes.length ? nodes : Array.from(document.querySelectorAll('.page-editable')))
        .map((e, i) => `--- Slide/Page ${i + 1} ---\n${norm(e.innerText || e.textContent)}`)
        .join('\n\n').slice(0, 14000);
    }
    const ed = getActiveEditable();
    return ed ? String(ed.innerText || ed.textContent || '').trim().slice(0, 8000) : '';
  }
  function updateCtxBadge() {
    const b = document.getElementById('ktai-ctx-badge');
    if (!b) return;
    if (!cfg.useContext) { b.textContent = 'Off'; return; }
    const txt = getContextText();
    b.textContent = txt ? `${txt.length} chars` : 'Empty';
  }
  function notifyEdit(ed) {
    if (!ed) return;
    ed.dispatchEvent(new Event('input', { bubbles: true }));
    ed.dispatchEvent(new Event('change', { bubbles: true }));
  }

  /* Sanitize external HTML (allowlist only, no scripts/handlers/unsafe URLs) */
  function sanitizeHtmlFragment(raw) {
    const doc = new DOMParser().parseFromString(String(raw || ''), 'text/html');
    const allow = new Set(['TABLE','THEAD','TBODY','TFOOT','TR','TH','TD','UL','OL','LI','P','H1','H2','H3','H4','STRONG','B','I','EM','U','BR','DIV','SPAN','BLOCKQUOTE']);
    const clean = node => {
      Array.from(node.childNodes).forEach(ch => {
        if (ch.nodeType === 1) {
          if (!allow.has(ch.tagName)) {
            if (/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|SVG|NOSCRIPT|TEMPLATE|MATH|LINK|META|BASE|FORM)$/i.test(ch.tagName)) { ch.remove(); return; }
            const frag = document.createDocumentFragment();
            while (ch.firstChild) frag.appendChild(ch.firstChild);
            node.replaceChild(frag, ch);
            return;
          }
          Array.from(ch.attributes).forEach(attr => {
            const n = attr.name.toLowerCase();
            if (n === 'colspan' || n === 'rowspan') return;
            if (n === 'style') {
              const safe = attr.value.split(';').filter(r => /^(color|background|background-color|font-weight|font-size|text-align|padding|border|border-collapse|width|margin)\s*:/i.test(r.trim()) && !/url\s*\(|expression\s*\(/i.test(r)).join(';');
              if (safe) ch.setAttribute('style', safe); else ch.removeAttribute('style');
              return;
            }
            ch.removeAttribute(attr.name);
          });
          if (ch.tagName === 'TABLE') ch.className = 'ktai-table';
          clean(ch);
        } else if (ch.nodeType === 8) ch.remove();
      });
    };
    clean(doc.body);
    return doc.body.innerHTML;
  }

  /* Chart PNG Builder */
  function buildChartDataUrl(type, title, labels, values) {
    const c = document.createElement('canvas'); c.width = 560; c.height = 280;
    const ctx = c.getContext('2d');
    const cols = ['#2563eb','#ea580c','#059669','#7c3aed','#0891b2','#db2777'];
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#0f172a'; ctx.font = 'bold 18px system-ui,sans-serif';
    ctx.fillText(title || 'Chart', 20, 30);
    const nums = (values && values.length ? values : [42, 78, 61, 105]).map(v => Math.max(0, Number(v) || 0));
    const labs = labels && labels.length ? labels : nums.map((_, i) => 'Q' + (i + 1));
    const max = Math.max(1, ...nums);
    if (type === 'line') {
      ctx.strokeStyle = '#cbd5e1'; ctx.beginPath(); ctx.moveTo(42, 230); ctx.lineTo(525, 230); ctx.stroke();
      ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 3.5; ctx.beginPath();
      nums.forEach((v, i) => {
        const x = 60 + (i * 440) / Math.max(1, nums.length - 1);
        const y = 228 - (v / max) * 165;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
      nums.forEach((v, i) => {
        const x = 60 + (i * 440) / Math.max(1, nums.length - 1);
        const y = 228 - (v / max) * 165;
        ctx.fillStyle = '#ea580c'; ctx.beginPath(); ctx.arc(x, y, 5.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#0f172a'; ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center';
        ctx.fillText(String(v), x, y - 10); ctx.fillText(String(labs[i] || '').slice(0, 10), x, 252);
      });
      ctx.textAlign = 'left';
    } else if (type === 'pie') {
      const sum = nums.reduce((a, b) => a + Math.max(0, b), 0) || 1;
      let ang = -Math.PI / 2;
      nums.forEach((v, i) => {
        const sl = (Math.max(0, v) / sum) * Math.PI * 2;
        ctx.fillStyle = cols[i % cols.length];
        ctx.beginPath(); ctx.moveTo(165, 152); ctx.arc(165, 152, 92, ang, ang + sl); ctx.closePath(); ctx.fill();
        ang += sl;
        ctx.fillRect(310, 74 + i * 28, 14, 14);
        ctx.fillStyle = '#0f172a'; ctx.font = '14px system-ui';
        ctx.fillText(`${labs[i] || 'Item'}: ${v}`, 332, 86 + i * 28);
      });
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(165, 152, 36, 0, Math.PI * 2); ctx.fill();
    } else {
      const bw = Math.max(26, Math.min(72, 420 / Math.max(1, nums.length) - 18));
      nums.forEach((v, i) => {
        const x = 58 + i * (bw + 22), h = (v / max) * 165, y = 228 - h;
        ctx.fillStyle = cols[i % cols.length]; ctx.fillRect(x, y, bw, h);
        ctx.fillStyle = '#0f172a'; ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'center';
        ctx.fillText(String(v), x + bw / 2, y - 6); ctx.fillText(String(labs[i] || '').slice(0, 10), x + bw / 2, 252);
      });
      ctx.textAlign = 'left';
    }
    return c.toDataURL('image/png');
  }

  /* Execute Real Kaakitham Actions Directly on the Active Slide */
  function makeTableElement(headers, rows) {
    const tbl = document.createElement('table');
    tbl.className = 'ktai-table';
    tbl.setAttribute('contenteditable', 'true');
    const thead = document.createElement('thead');
    const hr = document.createElement('tr');
    headers.forEach(h => {
      const th = document.createElement('th');
      th.textContent = String(h);
      hr.appendChild(th);
    });
    thead.appendChild(hr);
    tbl.appendChild(thead);
    const tbody = document.createElement('tbody');
    rows.forEach(r => {
      const tr = document.createElement('tr');
      for (let c = 0; c < headers.length; c++) {
        const td = document.createElement('td');
        td.textContent = String(r[c] !== undefined ? r[c] : '');
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    });
    tbl.appendChild(tbody);
    return tbl;
  }

  function clickNativeBtn(rx) {
    const b = Array.from(document.querySelectorAll('button')).find(x =>
      !x.closest('#ktai-drawer, #ktai-fab') && isVis(x) && rx.test(norm(x.textContent))
    );
    if (b) { b.click(); return true; }
    return false;
  }

  function executeActions(actions) {
    if (!Array.isArray(actions) || !actions.length) return { applied: [], undo: null };
    const ed = getActiveEditable();
    const undoSnap = captureFullDocSnapshot();
    const applied = [];
    let anyModified = false;

    actions.forEach(act => {
      if (!act || !act.action) return;
      const type = String(act.action).toLowerCase();
      if (type === 'add_table') {
        if (!ed) return;
        let headers = Array.isArray(act.headers) && act.headers.length ? act.headers : ['Item', 'Details', 'Status'];
        let rows = Array.isArray(act.rows) && act.rows.length ? act.rows : [];
        if (!rows.length) {
          const rc = Math.max(1, Math.min(12, Number(act.numRows) || 3));
          if (!act.headers && Number(act.cols) > 0) {
            const cc = Math.max(1, Math.min(10, Number(act.cols)));
            headers = Array.from({ length: cc }, (_, i) => 'Column ' + (i + 1));
          }
          rows = Array.from({ length: rc }, (_, r) => headers.map((_, c) => c === 0 ? `Row ${r + 1}` : 'Value'));
        }
        ed.appendChild(makeTableElement(headers, rows));
        notifyEdit(ed);
        anyModified = true;
        applied.push(`Inserted ${rows.length}x${headers.length} table`);
      } else if (type === 'add_bullets') {
        if (!ed) return;
        const items = Array.isArray(act.items) ? act.items.filter(Boolean) : [];
        if (!items.length) return;
        const ul = document.createElement('ul');
        items.forEach(it => { const li = document.createElement('li'); li.textContent = String(it); ul.appendChild(li); });
        ed.appendChild(ul);
        notifyEdit(ed);
        anyModified = true;
        applied.push(`Added ${items.length} bullets`);
      } else if (type === 'add_text') {
        if (!ed || !act.text) return;
        const p = document.createElement('p');
        p.style.whiteSpace = 'pre-wrap';
        p.textContent = String(act.text);
        ed.appendChild(p);
        notifyEdit(ed);
        anyModified = true;
        applied.push('Added text');
      } else if (type === 'set_title') {
        if (!ed || !act.text) return;
        let h = ed.querySelector('h1, h2');
        if (!h) { h = document.createElement('h1'); ed.insertBefore(h, ed.firstChild); }
        h.textContent = String(act.text);
        notifyEdit(ed);
        anyModified = true;
        applied.push(`Set title: "${String(act.text).slice(0, 26)}"`);
      } else if (type === 'add_heading') {
        if (!ed || !act.text) return;
        const h = document.createElement('h2');
        h.textContent = String(act.text);
        ed.appendChild(h);
        notifyEdit(ed);
        anyModified = true;
        applied.push('Added heading');
      } else if (type === 'add_chart') {
        if (!ed) return;
        const src = buildChartDataUrl(act.type || 'bar', act.title || 'Chart', act.labels, act.values);
        const img = document.createElement('img');
        img.src = src; img.alt = act.title || 'Chart';
        img.style.cssText = 'max-width:92%;height:auto;border:1px solid #cbd5e1;border-radius:10px;margin:8px 0;display:block';
        ed.appendChild(img);
        notifyEdit(ed);
        anyModified = true;
        applied.push(`Inserted ${act.type || 'bar'} chart`);
      } else if (type === 'add_smartart') {
        if (!ed) return;
        const items = Array.isArray(act.items) && act.items.length ? act.items.slice(0, 6) : ['Plan', 'Build', 'Test', 'Launch'];
        const cols = ['#2563eb','#0891b2','#059669','#7c3aed','#ea580c','#db2777'];
        const row = document.createElement('div'); row.className = 'ktai-sa';
        items.forEach((txt, i) => {
          const d = document.createElement('div'); d.className = 'ktai-sa-card';
          d.style.background = cols[i % cols.length];
          d.textContent = (i > 0 ? '> ' : '') + String(txt);
          row.appendChild(d);
        });
        ed.appendChild(row); notifyEdit(ed);
        anyModified = true;
        applied.push(`Added SmartArt (${items.length} steps)`);
      } else if (type === 'add_shape') {
        const sh = String(act.shape || 'circle').toLowerCase();
        const mapNative = { circle: /^circle$/i, star: /^star$/i, 'semi-circle': /^semi-circle$/i };
        if (mapNative[sh] && clickNativeBtn(mapNative[sh])) {
          anyModified = true;
          applied.push(`Added ${sh} shape`);
        } else if (ed) {
          const clr = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(act.color || '') ? act.color : '#2563eb';
          let svg = `<rect x="4" y="4" width="92" height="92" rx="12" fill="${clr}"/>`;
          if (sh.includes('circle') || sh.includes('oval')) svg = `<circle cx="50" cy="50" r="45" fill="${clr}"/>`;
          else if (sh.includes('star')) svg = `<polygon points="50,4 63,36 97,38 70,59 79,93 50,73 21,93 30,59 3,38 37,36" fill="${clr}"/>`;
          else if (sh.includes('tri')) svg = `<polygon points="50,6 95,92 5,92" fill="${clr}"/>`;
          else if (sh.includes('arrow')) svg = `<polygon points="4,30 60,30 60,10 96,50 60,90 60,70 4,70" fill="${clr}"/>`;
          const wrap = document.createElement('div');
          wrap.style.cssText = 'width:96px;height:96px;margin:8px 0;display:inline-block';
          wrap.innerHTML = `<svg viewBox="0 0 100 100" width="96" height="96">${svg}</svg>`;
          ed.appendChild(wrap); notifyEdit(ed);
          anyModified = true;
          applied.push(`Added ${sh} shape`);
        }
      } else if (type === 'add_mask') {
        if (!ed) return;
        const word = String(act.word || 'PARIS').trim().toUpperCase();
        const url = safeUrl(act.imageUrl || DEFAULT_PHOTO, true) || DEFAULT_PHOTO;
        const div = document.createElement('div');
        div.className = 'ktai-mask'; div.dataset.morphKey = 'mask-word';
        div.style.cssText = 'font-size:74px;margin:10px 0';
        div.style.backgroundImage = `url("${url.replace(/"/g, '%22')}")`;
        div.textContent = word;
        ed.appendChild(div); notifyEdit(ed);
        anyModified = true;
        applied.push(`Added Text-Mask "${word}"`);
      } else if (type === 'set_theme') {
        const th = String(act.theme || '').trim();
        const thKey = th.toLowerCase();
        if (typeof setSlideTheme === 'function' && ['clean', 'midnight', 'indigo', 'sunset', 'emerald', 'cream'].includes(thKey)) {
          setSlideTheme(thKey);
          anyModified = true;
          applied.push(`Switched theme: ${th}`);
        } else if (clickNativeBtn(new RegExp(`^${th.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'))) {
          anyModified = true;
          applied.push(`Switched theme: ${th}`);
        } else {
          const card = getActiveCard();
          const presets = {
            midnight: ['#0f172a', '#f8fafc'], dark: ['#0f172a', '#f8fafc'],
            indigo: ['#3730a3', '#ffffff'], sunset: ['linear-gradient(135deg,#fff7ed,#fed7aa)', '#431407'],
            emerald: ['#065f46', '#ffffff'], cream: ['#fefce8', '#422006'], clean: ['#ffffff', '#0f172a']
          };
          const pr = presets[thKey];
          if (card && pr) {
            card.style.background = pr[0];
            if (ed) ed.style.color = pr[1];
            if (typeof scheduleAutosave === 'function') scheduleAutosave();
            anyModified = true;
            applied.push(`Applied theme colors: ${th}`);
          }
        }
      } else if (type === 'set_transition') {
        const tr = String(act.transition || 'fade').toLowerCase();
        try {
          const st = JSON.parse(localStorage.getItem(TR_KEY) || '{}');
          const idx = getSlideIdx();
          st[idx] = Object.assign({ id: 'none', effect: 'Default', sound: 'none', duration: 1.5, onClick: true, afterEnabled: false, afterSec: 0 }, st[idx] || {}, { id: tr });
          localStorage.setItem(TR_KEY, JSON.stringify(st));
        } catch {}
        document.querySelectorAll('select').forEach(sel => {
          if (sel.closest('#ktai-drawer')) return;
          const opts = Array.from(sel.options);
          if (!opts.some(o => /transition:\s*none|fade/i.test(o.text))) return;
          let match = opts.find(o => o.value.toLowerCase() === tr || o.text.toLowerCase().includes(tr));
          if (!match) {
            match = document.createElement('option');
            match.value = tr; match.textContent = 'Transition: ' + tr.charAt(0).toUpperCase() + tr.slice(1);
            sel.appendChild(match);
          }
          sel.value = match.value;
          sel.dispatchEvent(new Event('change', { bubbles: true }));
        });
        applied.push(`Set transition: ${tr}`);
      } else if (type === 'new_slide') {
        if (clickNativeBtn(/^(new slide|\+\s*add)$/i)) { anyModified = true; applied.push('Added new slide'); }
      } else if (type === 'duplicate_slide') {
        if (clickNativeBtn(/^duplicate$/i)) { anyModified = true; applied.push('Duplicated slide'); }
      } else if (type === 'set_notes') {
        const ta = Array.from(document.querySelectorAll('textarea')).find(t => /notes/i.test(t.placeholder || ''));
        if (ta && act.text) {
          ta.value = (ta.value ? ta.value.trim() + '\n\n' : '') + String(act.text);
          ta.dispatchEvent(new Event('input', { bubbles: true }));
          anyModified = true;
          applied.push('Updated Speaker Notes');
        } else if (typeof pages !== 'undefined' && Array.isArray(pages) && pages[getSlideIdx()] && act.text) {
          const pg = pages[getSlideIdx()];
          pg.notes = (pg.notes ? String(pg.notes).trim() + '\n\n' : '') + String(act.text);
          if (typeof scheduleAutosave === 'function') scheduleAutosave();
          anyModified = true;
          applied.push('Updated Speaker Notes');
        }
      } else if (type === 'replace_text') {
        if (!ed || !act.find) return;
        const find = String(act.find), rep = String(act.replace ?? '');
        const w = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT);
        let n, hits = 0;
        while ((n = w.nextNode())) {
          if (n.nodeValue && n.nodeValue.includes(find)) { n.nodeValue = n.nodeValue.split(find).join(rep); hits++; }
        }
        if (hits > 0) {
          notifyEdit(ed);
          anyModified = true;
        }
        applied.push(`Replaced ${hits} match(es)`);
      } else if (type === 'add_footer') {
        if (!ed) return;
        const f = document.createElement('div');
        f.style.cssText = 'margin-top:20px;padding-top:6px;border-top:1px solid #cbd5e1;font-size:11px;color:#64748b;text-align:right';
        f.textContent = String(act.text || 'Kaakitham');
        ed.appendChild(f); notifyEdit(ed);
        anyModified = true;
        applied.push('Added footer');
      } else if (type === 'clear_slide') {
        if (!ed) return;
        ed.innerHTML = '<h1>Slide Title</h1><p>Click to edit.</p>';
        notifyEdit(ed);
        anyModified = true;
        applied.push('Cleared slide');
      }
    });

    return { applied, undo: anyModified ? undoSnap : null };
  }

  /* Parse Markdown Pipe Table / Headings / Bullets / JSON Actions from External AI Replies */
  function parseMarkdownTable(text) {
    const lines = String(text || '').split(/\r?\n/);
    for (let i = 0; i < lines.length - 1; i++) {
      if (/^\|?.+\|.+\|?$/.test(lines[i].trim()) && /^\|?[\s:\-]+\|[\s:\-|]+\|?$/.test(lines[i + 1].trim())) {
        const splitRow = l => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
        const headers = splitRow(lines[i]);
        const rows = [];
        for (let j = i + 2; j < lines.length; j++) {
          const ln = lines[j].trim();
          if (!ln || !ln.includes('|')) break;
          rows.push(splitRow(ln));
        }
        if (headers.length >= 2 && rows.length >= 1) return { headers, rows };
      }
    }
    return null;
  }

  function extractActionBlock(raw) {
    const str = String(raw || '');
    const rxPrimary = /```kaakitham_actions\s*([\s\S]*?)```/i;
    const rxFallback = /```(?:kaakitham_actions|json)\s*([\s\S]*?)```/i;
    const m = str.match(rxPrimary) || str.match(rxFallback);
    if (m) {
      try {
        const parsed = JSON.parse(m[1].trim());
        if (Array.isArray(parsed) && parsed.some(x => x && x.action)) {
          const cleanText = str.replace(m[0], '').trim();
          return { actions: parsed, cleanText };
        }
      } catch {}
    }
    return { actions: null, cleanText: str };
  }

  function applyExternalContent(raw) {
    const str = String(raw || '').trim();
    if (!str) return { applied: [], undo: null };

    // 1. JSON actions
    const ex = extractActionBlock(str);
    if (ex.actions) return executeActions(ex.actions);
    if (/^\s*\[/.test(str)) {
      try {
        const arr = JSON.parse(str);
        if (Array.isArray(arr) && arr.some(x => x && x.action)) return executeActions(arr);
      } catch {}
    }

    // 2. HTML table/list fragment
    if (/<\s*(table|ul|ol|h1|h2)\b/i.test(str)) {
      const ed = getActiveEditable();
      if (!ed) return { applied: [], undo: null };
      const undo = { ed, html: ed.innerHTML };
      const safe = sanitizeHtmlFragment(str);
      if (safe) {
        ed.insertAdjacentHTML('beforeend', safe);
        notifyEdit(ed);
        return { applied: ['Applied HTML content onto slide'], undo };
      }
    }

    // 3. Markdown pipe table
    const mdTbl = parseMarkdownTable(str);
    if (mdTbl) return executeActions([{ action: 'add_table', headers: mdTbl.headers, rows: mdTbl.rows }]);

    // 4. Plain text / Markdown headings & bullets
    const ed = getActiveEditable();
    if (!ed) return { applied: [], undo: null };
    const undo = { ed, html: ed.innerHTML };
    const lines = str.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    let ul = null;
    lines.forEach(ln => {
      if (/^#{1,2}\s+/.test(ln)) {
        ul = null;
        const h = document.createElement('h2'); h.textContent = ln.replace(/^#+\s+/, ''); ed.appendChild(h);
      } else if (/^[-*•]\s+/.test(ln)) {
        if (!ul) { ul = document.createElement('ul'); ed.appendChild(ul); }
        const li = document.createElement('li'); li.textContent = ln.replace(/^[-*•]\s+/, ''); ul.appendChild(li);
      } else {
        ul = null;
        const p = document.createElement('p'); p.textContent = ln; ed.appendChild(p);
      }
    });
    notifyEdit(ed);
    return { applied: ['Inserted formatted content onto slide'], undo };
  }

  /* Built-in Smart Local Command Parser (handles "add some table", themes, charts, etc.) */
  function runSmartLocal(prompt, ctx) {
    const raw = String(prompt || '').trim();
    const p = raw.toLowerCase();

    // 1. TABLE intent ("add some table", "insert 4x3 table", "table for Name, Role, Status", "sales table")
    if (/\b(table|grid|tabular)\b/.test(p)) {
      const colMatch = raw.match(/(?:headers?|columns?|cols?|with|for)\s*[:\-]?\s*([A-Za-z0-9 &/]+(?:,[A-Za-z0-9 &/]+)+)/i);
      const dimMatch = p.match(/(\d+)\s*(?:x|by|\*)\s*(\d+)/);
      if (colMatch) {
        const headers = colMatch[1].split(',').map(s => s.trim()).filter(Boolean).slice(0, 8);
        const rCount = dimMatch ? Math.max(1, Math.min(10, Number(dimMatch[1]))) : 3;
        const rows = Array.from({ length: rCount }, (_, r) => headers.map((_, c) => c === 0 ? `Item ${r + 1}` : 'Value'));
        return { text: `Added a ${rCount}x${headers.length} editable table with your headers.`, actions: [{ action: 'add_table', headers, rows }] };
      }
      if (/\b(sales|revenue|quarter|q1|metric|kpi)\b/.test(p)) {
        return { text: 'Added a Quarterly Sales table to your slide. Click any cell to edit.', actions: [{ action: 'add_table', headers: ['Metric', 'Q1', 'Q2', 'Q3'], rows: [['Users', '1,200', '2,450', '4,100'], ['Revenue', '$18K', '$32K', '$54K'], ['Growth', '+18%', '+39%', '+69%']] }] };
      }
      if (/\b(budget|cost|expense|price)\b/.test(p)) {
        return { text: 'Added a Budget table to your slide.', actions: [{ action: 'add_table', headers: ['Item', 'Planned', 'Actual', 'Status'], rows: [['Design', '$2,000', '$1,850', 'On Track'], ['Build', '$5,500', '$5,400', 'Done'], ['Launch', '$1,500', '$900', 'Pending']] }] };
      }
      if (/\b(schedule|timeline|agenda|plan|task)\b/.test(p)) {
        return { text: 'Added a Schedule table to your slide.', actions: [{ action: 'add_table', headers: ['Phase', 'Owner', 'Timeline', 'Status'], rows: [['Planning', 'Team', 'Week 1', 'Done'], ['Execution', 'Lead', 'Week 2-3', 'Active'], ['Review', 'All', 'Week 4', 'Upcoming']] }] };
      }
      if (/\b(student|marks|score|grade)\b/.test(p)) {
        return { text: 'Added a Student Scores table to your slide.', actions: [{ action: 'add_table', headers: ['Name', 'Subject', 'Score', 'Grade'], rows: [['Arun', 'VLSI', '92', 'A+'], ['Priya', 'Embedded', '88', 'A'], ['Kiran', 'DSP', '84', 'A']] }] };
      }
      if (dimMatch) {
        const a = Math.max(1, Math.min(10, Number(dimMatch[1]))), b = Math.max(1, Math.min(8, Number(dimMatch[2])));
        return { text: `Added a ${a}x${b} editable table directly onto your slide.`, actions: [{ action: 'add_table', numRows: a, cols: b }] };
      }
      return {
        text: 'Added a 3x3 editable table directly onto your slide. Click any cell to edit it.',
        actions: [{ action: 'add_table', headers: ['Feature', 'Details', 'Status'], rows: [['Item 1', 'Add description', 'Planned'], ['Item 2', 'Add description', 'In Progress'], ['Item 3', 'Add description', 'Complete']] }]
      };
    }

    // 2. CHART intent
    if (/\b(chart|graph|plot)\b/.test(p)) {
      const type = /\bpie|donut\b/.test(p) ? 'pie' : /\bline|trend\b/.test(p) ? 'line' : 'bar';
      const nums = raw.match(/\d+(?:\.\d+)?/g)?.map(Number).slice(0, 6);
      return {
        text: `Inserted a ${type} chart directly onto your slide.`,
        actions: [{ action: 'add_chart', type, title: 'Performance Overview', labels: nums && nums.length >= 2 ? nums.map((_, i) => 'Item ' + (i + 1)) : ['Q1', 'Q2', 'Q3', 'Q4'], values: nums && nums.length >= 2 ? nums : [42, 78, 61, 105] }]
      };
    }

    // 3. SMARTART / FLOW intent
    if (/\b(smartart|smart art|flow|process|diagram|steps)\b/.test(p)) {
      const listMatch = raw.match(/[:\-]\s*(.+)$/);
      const items = listMatch ? listMatch[1].split(',').map(s => s.trim()).filter(Boolean) : ['Plan', 'Design', 'Build', 'Launch'];
      return { text: 'Inserted a SmartArt process flow onto your slide.', actions: [{ action: 'add_smartart', items }] };
    }

    // 4. TEXT-MASK REVEAL intent
    if (/\b(text[\s-]?mask|morph reveal|cutout)\b/.test(p)) {
      const w = (raw.match(/(?:mask|reveal|cutout|word)\s+["']?([A-Za-z0-9 ]{2,18})["']?/i)?.[1] || 'PARIS').trim();
      return { text: `Inserted "${w.toUpperCase()}" Text-Mask cutout onto your slide.`, actions: [{ action: 'add_mask', word: w }] };
    }

    // 5. SHAPE intent
    if (/\b(shape|circle|star|triangle|rectangle|square|arrow|oval)\b/.test(p)) {
      const sh = /\bstar\b/.test(p) ? 'star' : /\btriangle\b/.test(p) ? 'triangle' : /\barrow\b/.test(p) ? 'arrow' : /\b(rect|square)\b/.test(p) ? 'rect' : 'circle';
      return { text: `Inserted a ${sh} shape onto your slide.`, actions: [{ action: 'add_shape', shape: sh }] };
    }

    // 6. THEME intent
    if (/\btheme\b/.test(p) || /\b(dark|midnight|indigo|sunset|emerald|cream|clean)\s+(mode|slide|theme)\b/.test(p)) {
      const th = /\b(midnight|dark)\b/.test(p) ? 'Midnight' : /\bindigo\b/.test(p) ? 'Indigo' : /\bsunset\b/.test(p) ? 'Sunset' : /\bemerald\b/.test(p) ? 'Emerald' : /\bcream\b/.test(p) ? 'Cream' : 'Clean';
      return { text: `Switched slide theme to ${th}.`, actions: [{ action: 'set_theme', theme: th }] };
    }

    // 7. TRANSITION intent
    if (/\btransition\b/.test(p)) {
      const tr = ['morph','fade','push','wipe','split','reveal','cut','none'].find(k => p.includes(k)) || 'morph';
      return { text: `Set slide transition to ${tr}.`, actions: [{ action: 'set_transition', transition: tr }] };
    }

    // 8. NEW / DUPLICATE / CLEAR SLIDE
    if (/\b(new|add|create)\s+(a\s+)?slide\b/.test(p)) return { text: 'Created a new slide.', actions: [{ action: 'new_slide' }] };
    if (/\bduplicate\s+(this\s+)?slide\b/.test(p)) return { text: 'Duplicated the active slide.', actions: [{ action: 'duplicate_slide' }] };
    if (/\bclear\s+(this\s+)?slide\b/.test(p)) return { text: 'Cleared the active slide.', actions: [{ action: 'clear_slide' }] };

    // 9. SET TITLE / HEADING / FOOTER / DATE
    const ttlM = raw.match(/(?:change|set|update|make)\s+title\s+(?:to\s+)?["']?(.+?)["']?$/i);
    if (ttlM) return { text: `Updated slide title to "${ttlM[1]}".`, actions: [{ action: 'set_title', text: ttlM[1] }] };
    const hdM = raw.match(/add\s+heading\s+["']?(.+?)["']?$/i);
    if (hdM) return { text: `Added heading "${hdM[1]}".`, actions: [{ action: 'add_heading', text: hdM[1] }] };
    if (/\badd\s+footer\b/.test(p)) {
      const ft = raw.replace(/^.*add\s+footer\s*(?:to\s+)?/i, '').trim() || 'Prepared with Kaakitham';
      return { text: `Added footer "${ft}".`, actions: [{ action: 'add_footer', text: ft }] };
    }
    if (/\badd\s+date\b/.test(p)) return { text: 'Inserted today’s date.', actions: [{ action: 'add_text', text: new Date().toLocaleDateString() }] };

    // 0. APP & DOCUMENT LAUNCH COMMANDS (tolerates common typos like "oprn the ppt")
    if (/\b(?:op[er]?n|open|create|creat|new|start|launch|show|go\s+to)\b/i.test(p)) {
      if (/\b(?:ppt|pptx|powerpoint|presentation|slides?)\b/i.test(p) && !/\badd\s+new\s+slide\b/i.test(p)) {
        if (typeof createNewDocument === 'function') createNewDocument('ppt');
        return { text: 'Opened PowerPoint Studio! Try "add 4x3 table", "add bar chart", or "change theme to Midnight".' };
      }
      if (/\b(?:word|docx|document)\b/i.test(p)) {
        if (typeof createNewDocument === 'function') createNewDocument('word');
        return { text: 'Opened Word Studio! Start typing or ask me to add headings, tables, or bullets.' };
      }
      if (/\bpdf\b/i.test(p) && !/\bexport\b/i.test(p)) {
        if (typeof createNewDocument === 'function') createNewDocument('pdf');
        return { text: 'Opened PDF Studio!' };
      }
      if (/\bqr\b/i.test(p)) {
        if (typeof window.openKaakithamQrModal === 'function') window.openKaakithamQrModal('scan');
        return { text: 'Opened Smart QR Scanner.' };
      }
      if (/\bencrypt\b/i.test(p)) {
        if (typeof window.kaakithamOpenEncrypt === 'function') window.kaakithamOpenEncrypt();
        return { text: 'Opened Encrypt PDF tool.' };
      }
      if (/\bcombine\b/i.test(p)) {
        if (typeof openStudioTool === 'function') openStudioTool('combine');
        return { text: 'Opened Combine Files tool.' };
      }
      if (/\bcompress\b/i.test(p)) {
        if (typeof openStudioTool === 'function') openStudioTool('compress');
        return { text: 'Opened Compress tool.' };
      }
      if (/\bzip\b/i.test(p)) {
        if (typeof openStudioTool === 'function') openStudioTool('zip');
        return { text: 'Opened ZIP Studio.' };
      }
    }

    // 10. REPLACE TEXT
    const repM = raw.match(/replace\s+["']?([^"']+?)["']?\s+with\s+["']?([^"']*?)["']?$/i);
    if (repM) return { text: `Replacing "${repM[1]}" with "${repM[2]}".`, actions: [{ action: 'replace_text', find: repM[1], replace: repM[2] }] };

    // 11. SUMMARIZE / BULLETS / NOTES / OUTLINE / POLISH
    const base = ctx || raw;
    const sentences = base.split(/(?<=[.!?])\s+|\n+/).map(s => s.trim()).filter(Boolean);
    const words = base.split(/\s+/).filter(Boolean);

    if (/summar/.test(p)) {
      if (!ctx) return { text: 'Add text to your slide or enable "Use context" first.' };
      return { text: `Summary (${words.length} words):\n\n` + sentences.slice(0, 3).map(s => '- ' + s).join('\n') };
    }
    if (/bullet|key point/.test(p)) {
      const items = (sentences.length ? sentences : base.split(/[,;]+/)).map(s => s.replace(/^[\-*•\d.)]+\s*/, '').trim()).filter(Boolean).slice(0, 5);
      if (/\b(add|insert|put)\b/.test(p)) return { text: `Added ${items.length} bullet points to your slide.`, actions: [{ action: 'add_bullets', items }] };
      return { text: items.map(s => '- ' + s).join('\n') };
    }
    if (/speaker note|\bnotes\b/.test(p)) {
      const note = ctx ? `Opening: "${sentences[0] || base.slice(0, 140)}"\nKey points: Walk through the slide highlights briefly, then transition to the next step.` : 'Introduce the core idea, emphasize key results, and invite questions.';
      if (/\b(add|insert|save|put|write)\b/.test(p)) return { text: note, actions: [{ action: 'set_notes', text: note }] };
      return { text: note };
    }
    if (/outline/.test(p)) {
      return { text: '1. Title Slide - Hook and core promise\n2. Problem / Context - Why it matters\n3. Solution / Architecture - Key approach\n4. Highlights & Proof - Demo or metrics\n5. Next Steps / Q&A' };
    }
    if (/grammar|polish|rewrite/.test(p)) {
      if (!ctx) return { text: 'Turn on context or select slide text to polish.' };
      const cleaned = ctx.replace(/[ \t]+/g, ' ').replace(/\s+([,.;!?])/g, '$1').replace(/([,.;!?])([A-Za-z])/g, '$1 $2');
      return { text: 'Polished text:\n\n' + cleaned };
    }

    return {
      text: 'Smart Local Commands Ready (Zero API Key):\n' +
        '- "add some table" / "add 4x3 table" / "sales table"\n' +
        '- "table for Name, Role, Status"\n' +
        '- "add bar chart" / "add pie chart" / "add smartart"\n' +
        '- "add circle shape" / "text mask PARIS"\n' +
        '- "change theme to Midnight" / "set transition morph"\n' +
        '- "change title to ..." / "add new slide"\n' +
        '- Or click Copilot / Gemini / ChatGPT / Claude above, copy their table/text, and click Apply Paste.'
    };
  }

  /* Companion Popup Bridge (Fixes false-positive "Popup blocked" toast!) */
  const COMPANIONS = [
    ['Copilot', 'https://copilot.microsoft.com/'],
    ['Gemini',  'https://gemini.google.com/app'],
    ['ChatGPT', 'https://chatgpt.com/'],
    ['Claude',  'https://claude.ai/new']
  ];
  async function openCompanion(name, url) {
    const promptEl = document.getElementById('ktai-prompt');
    const draft = (promptEl && promptEl.value.trim()) || 'Help improve this Kaakitham slide/document.';
    const ctx = getContextText();
    const fmtHint = 'Output clean Markdown tables (| col | col |) or bullet lists, OR a fenced ```kaakitham_actions JSON array so I can paste it straight back into Kaakitham.';
    const pack = ctx ? `${draft}\n\n${fmtHint}\n\n[Kaakitham ${cfg.ctxScope} context]:\n${ctx}` : `${draft}\n\n${fmtHint}`;
    try { await navigator.clipboard.writeText(pack); toast(`Copied prompt — press Ctrl+V in ${name}`); }
    catch { toast(`Opened ${name} — copy your prompt manually`); }

    const w = 430, h = Math.min(760, Math.max(540, screen.availHeight - 60));
    const left = Math.max(0, screen.availWidth - w - 16), top = 36;
    // Omit "noopener" from features so window.open() does not return null when popup succeeds
    const win = window.open(url, `ktai_${name}`, `width=${w},height=${h},left=${left},top=${top}`);
    if (win) {
      try { win.opener = null; } catch {}
    } else {
      toast(`Popup blocked — allow popups for ${name}`);
    }
  }

  /* Live API Providers */
  async function runBrowserAI(prompt, ctx, onChunk) {
    if (!('LanguageModel' in self)) throw new Error(`Built-in LanguageModel API is not exposed in ${BROWSER_NAME}. Use Smart Local (no key), Ollama (localhost), Groq/OpenRouter/Hugging Face (free tiers), or Open-in strip.`);
    const avail = await LanguageModel.availability();
    if (avail === 'unavailable') throw new Error('On-device LanguageModel is unavailable on this device.');
    if (!browserSession) {
      browserSession = await LanguageModel.create({
        initialPrompts: [{ role: 'system', content: ACTION_SYSTEM_RULES }],
        monitor(m) { m.addEventListener('downloadprogress', e => { if (onChunk) onChunk(`Downloading model... ${Math.round(((e.loaded || 0) / (e.total || 1)) * 100)}%`); }); }
      });
    }
    const full = ctx ? `${prompt}\n\nContext:\n${ctx}` : prompt;
    if (typeof browserSession.promptStreaming === 'function') {
      let acc = '';
      for await (const ch of browserSession.promptStreaming(full)) { acc += ch; if (onChunk) onChunk(acc); }
      return acc;
    }
    return await browserSession.prompt(full);
  }

  async function runGemini(prompt, ctx) {
    const key = (cfg.geminiKey || '').trim();
    if (!key) throw new Error('Enter your Gemini API key in Set (settings).');
    const model = (cfg.geminiModel || 'gemini-2.5-flash').trim();
    const rawTurns = history.slice(-6).map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', text: m.text }));
    // Gemini requires alternating user/model turns starting with user
    const contents = [];
    rawTurns.forEach(t => {
      if (!contents.length && t.role !== 'user') return;
      if (contents.length && contents[contents.length - 1].role === t.role) {
        contents[contents.length - 1].parts[0].text += '\n' + t.text;
      } else {
        contents.push({ role: t.role, parts: [{ text: t.text }] });
      }
    });
    const fullUser = ctx ? `${prompt}\n\n[Kaakitham ${cfg.ctxScope} context]:\n${ctx}` : prompt;
    if (contents.length && contents[contents.length - 1].role === 'user') contents[contents.length - 1] = { role: 'user', parts: [{ text: fullUser }] };
    else contents.push({ role: 'user', parts: [{ text: fullUser }] });
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-goog-api-key': key },
      body: JSON.stringify({ system_instruction: { parts: [{ text: ACTION_SYSTEM_RULES }] }, contents })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error?.message || `Gemini HTTP ${res.status}`);
    return (data.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim() || 'No text returned.';
  }

  async function runOpenAI(prompt, ctx) {
    const endpoint = (cfg.openaiUrl || 'https://api.openai.com/v1/chat/completions').trim();
    const key = (cfg.openaiKey || '').trim();
    const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(endpoint);
    if (!key && !isLocal) throw new Error('Enter your API key in Set (or use localhost Ollama URL).');
    const messages = [{ role: 'system', content: ACTION_SYSTEM_RULES }];
    history.slice(-6).forEach(m => messages.push({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.text }));
    messages.push({ role: 'user', content: ctx ? `${prompt}\n\n[Kaakitham ${cfg.ctxScope} context]:\n${ctx}` : prompt });
    const headers = { 'Content-Type': 'application/json' };
    if (key) headers['Authorization'] = `Bearer ${key}`;
    const res = await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify({ model: (cfg.openaiModel || 'gpt-4o-mini').trim(), messages }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(String(data.error?.message || data.error || `HTTP ${res.status}`));
    return String(data.choices?.[0]?.message?.content || 'No content returned.').trim();
  }

  async function runGroq(prompt, ctx) {
    const key = (cfg.groqKey || '').trim();
    const model = (cfg.groqModel || 'llama-3.1-8b-instant').trim();
    const messages = [{ role: 'system', content: ACTION_SYSTEM_RULES }];
    history.slice(-6).forEach(m => messages.push({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.text }));
    messages.push({ role: 'user', content: ctx ? `${prompt}\n\n[Kaakitham ${cfg.ctxScope} context]:\n${ctx}` : prompt });
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(key ? { 'Authorization': `Bearer ${key}` } : {}) },
      body: JSON.stringify({ model, messages, temperature: 0.7 })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(String(data.error?.message || `Groq HTTP ${res.status}`));
    return String(data.choices?.[0]?.message?.content || 'No content returned.').trim();
  }

  async function runOpenRouter(prompt, ctx) {
    const key = (cfg.openrouterKey || '').trim();
    const model = (cfg.openrouterModel || 'meta-llama/llama-3.1-8b-instruct:free').trim();
    const messages = [{ role: 'system', content: ACTION_SYSTEM_RULES }];
    history.slice(-6).forEach(m => messages.push({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.text }));
    messages.push({ role: 'user', content: ctx ? `${prompt}\n\n[Kaakitham ${cfg.ctxScope} context]:\n${ctx}` : prompt });
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(key ? { 'Authorization': `Bearer ${key}` } : {}), 'HTTP-Referer': location.origin, 'X-Title': 'Kaakitham Studio' },
      body: JSON.stringify({ model, messages, temperature: 0.7 })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(String(data.error?.message || `OpenRouter HTTP ${res.status}`));
    return String(data.choices?.[0]?.message?.content || 'No content returned.').trim();
  }

  async function runHuggingFace(prompt, ctx) {
    const key = (cfg.hfKey || '').trim();
    const model = (cfg.hfModel || 'HuggingFaceH4/zephyr-7b-beta').trim();
    const full = ctx ? `${prompt}\n\n[Kaakitham ${cfg.ctxScope} context]:\n${ctx}` : prompt;
    const res = await fetch(`https://api-inference.huggingface.co/models/${encodeURIComponent(model)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(key ? { 'Authorization': `Bearer ${key}` } : {}) },
      body: JSON.stringify({ inputs: ACTION_SYSTEM_RULES + '\n\nUser: ' + full, parameters: { max_new_tokens: 1024, temperature: 0.7, return_full_text: false } })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(String(data.error || `Hugging Face HTTP ${res.status}`));
    if (Array.isArray(data)) return String(data[0]?.generated_text || 'No content returned.').trim();
    return String(data.generated_text || 'No content returned.').trim();
  }

  async function runOllama(prompt, ctx) {
    const url = (cfg.ollamaUrl || 'http://localhost:11434/api/chat').trim();
    const model = (cfg.ollamaModel || 'llama3.2:3b').trim();
    const messages = [{ role: 'system', content: ACTION_SYSTEM_RULES }];
    history.slice(-6).forEach(m => messages.push({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.text }));
    messages.push({ role: 'user', content: ctx ? `${prompt}\n\n[Kaakitham ${cfg.ctxScope} context]:\n${ctx}` : prompt });
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, stream: false, options: { temperature: 0.7 } })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(String(data.error || `Ollama HTTP ${res.status}`));
    return String(data.message?.content || 'No content returned.').trim();
  }

  const DESTRUCTIVE_ACTIONS = new Set(['clear_slide', 'replace_text', 'set_title', 'set_theme', 'new_slide', 'duplicate_slide']);

  function captureFullDocSnapshot() {
    if (typeof syncAllEditablesToState === 'function') {
      try { syncAllEditablesToState(); } catch {}
    }
    const ed = getActiveEditable();
    const card = getActiveCard();
    const ta = Array.from(document.querySelectorAll('textarea')).find(t => /notes/i.test(t.placeholder || ''));
    let clonedPages = null;
    if (typeof pages !== 'undefined' && Array.isArray(pages)) {
      try {
        clonedPages = typeof clonePages === 'function' ? clonePages(pages) : JSON.parse(JSON.stringify(pages));
      } catch {}
    }
    return {
      pages: clonedPages,
      activePageIndex: typeof activePageIndex === 'number' ? activePageIndex : 0,
      ed,
      html: ed ? ed.innerHTML : '',
      cardBg: card ? card.style.background : '',
      edColor: ed ? ed.style.color : '',
      notesVal: ta ? ta.value : ''
    };
  }

  function restoreFullDocSnapshot(snap) {
    if (!snap) return false;
    const inWorkspace = !!(snap.ed && snap.ed.closest && snap.ed.closest('#kkt-ws-root, #kkt-ppt-root'));
    if (!inWorkspace && snap.pages && typeof pages !== 'undefined' && Array.isArray(pages)) {
      pages = typeof clonePages === 'function' ? clonePages(snap.pages) : JSON.parse(JSON.stringify(snap.pages));
      if (typeof activePageIndex !== 'undefined') activePageIndex = snap.activePageIndex || 0;
      if (typeof renderPages === 'function') renderPages();
      if (typeof pushHistorySnapshot === 'function') pushHistorySnapshot(true);
      if (typeof scheduleAutosave === 'function') scheduleAutosave();
    } else {
      if (snap.ed && document.body.contains(snap.ed)) {
        snap.ed.innerHTML = snap.html;
        snap.ed.style.color = snap.edColor || '';
        notifyEdit(snap.ed);
      }
      const card = getActiveCard();
      if (card) card.style.background = snap.cardBg || '';
      const ta = Array.from(document.querySelectorAll('textarea')).find(t => /notes/i.test(t.placeholder || ''));
      if (ta) {
        ta.value = snap.notesVal || '';
        ta.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
    return true;
  }

  function describeAction(act) {
    if (!act || !act.action) return '';
    const t = String(act.action).toLowerCase();
    if (t === 'add_table') return `+ Table (${(act.rows && act.rows.length) || act.numRows || 3} rows)`;
    if (t === 'add_bullets') return `+ Bullets (${(act.items && act.items.length) || 0} items)`;
    if (t === 'add_text') return `+ Text: "${String(act.text || '').slice(0, 48)}"`;
    if (t === 'set_title') return `~ Set Title -> "${String(act.text || '').slice(0, 48)}"`;
    if (t === 'add_heading') return `+ Heading: "${String(act.text || '').slice(0, 48)}"`;
    if (t === 'add_chart') return `+ ${act.type || 'bar'} Chart "${String(act.title || 'Chart').slice(0, 32)}"`;
    if (t === 'add_smartart') return `+ SmartArt (${(act.items && act.items.length) || 4} steps)`;
    if (t === 'add_shape') return `+ Shape (${act.shape || 'circle'})`;
    if (t === 'add_mask') return `+ Text-Mask "${act.word || 'PARIS'}"`;
    if (t === 'set_theme') return `~ Set Theme -> ${act.theme || ''}`;
    if (t === 'set_transition') return `~ Set Transition -> ${act.transition || 'fade'}`;
    if (t === 'new_slide') return '+ New Slide';
    if (t === 'duplicate_slide') return '+ Duplicate Slide';
    if (t === 'set_notes') return `+ Speaker Notes: "${String(act.text || '').slice(0, 48)}"`;
    if (t === 'replace_text') return `~ Replace "${String(act.find || '')}" -> "${String(act.replace || '')}"`;
    if (t === 'add_footer') return `+ Footer: "${String(act.text || '').slice(0, 40)}"`;
    if (t === 'clear_slide') return '! Clear active slide content';
    return t;
  }

  function needsDiffConfirmation(actions) {
    if (!Array.isArray(actions) || !actions.length) return false;
    if (actions.length > 1) return true;
    return actions.some(a => a && DESTRUCTIVE_ACTIONS.has(String(a.action || '').toLowerCase()));
  }

  function renderDiffPreviewCard(card, actions, onConfirmApply) {
    if (!card || !Array.isArray(actions) || !actions.length) return;
    card.querySelectorAll('.ktai-diff-card').forEach(n => n.remove());
    const ed = getActiveEditable();
    const beforeSnippet = ed ? norm(ed.innerText || ed.textContent || '').slice(0, 180) : '';
    const box = document.createElement('div');
    box.className = 'ktai-diff-card';

    const hdr = document.createElement('div');
    hdr.className = 'ktai-diff-hdr';
    hdr.textContent = `Preview Changes (${actions.length} action${actions.length === 1 ? '' : 's'})`;
    box.appendChild(hdr);

    const beforeEl = document.createElement('div');
    beforeEl.className = 'ktai-diff-before';
    beforeEl.textContent = 'Before: ' + (beforeSnippet || '(empty slide/page)');
    box.appendChild(beforeEl);

    const listEl = document.createElement('div');
    listEl.className = 'ktai-diff-list';
    actions.forEach(a => {
      const row = document.createElement('div');
      row.className = 'ktai-diff-item';
      row.textContent = describeAction(a);
      listEl.appendChild(row);
    });
    box.appendChild(listEl);

    const btns = document.createElement('div');
    btns.className = 'ktai-diff-btns';
    const applyBtn = document.createElement('button');
    applyBtn.type = 'button';
    applyBtn.className = 'ktai-smbtn ok';
    applyBtn.textContent = 'Apply Changes';
    applyBtn.onclick = () => {
      box.remove();
      onConfirmApply();
    };
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'ktai-smbtn';
    cancelBtn.textContent = 'Dismiss';
    cancelBtn.onclick = () => box.remove();
    btns.append(applyBtn, cancelBtn);
    box.appendChild(btns);

    const acts = card.querySelector('.ktai-actions');
    if (acts) card.insertBefore(box, acts); else card.appendChild(box);
  }

  /* Message Rendering & Execution */
  function attachAppliedPill(card, result) {
    if (!result || !result.applied || !result.applied.length) return;
    const pill = document.createElement('div'); pill.className = 'ktai-applied';
    const txt = document.createElement('span'); txt.textContent = 'Applied: ' + result.applied.join(' · ');
    pill.appendChild(txt);
    if (result.undo) {
      const ub = document.createElement('button'); ub.type = 'button'; ub.textContent = 'Undo';
      ub.onclick = () => {
        if (restoreFullDocSnapshot(result.undo)) {
          pill.remove();
          toast('Reverted AI change (full snapshot)');
        }
      };
      pill.appendChild(ub);
    }
    const acts = card.querySelector('.ktai-actions');
    if (acts) card.insertBefore(pill, acts); else card.appendChild(pill);
  }

  function addMsg(role, text, metaLabel) {
    const feed = document.getElementById('ktai-feed');
    const card = document.createElement('div');
    card.className = `ktai-msg ${role}`;
    if (metaLabel && role === 'ai') {
      const m = document.createElement('div'); m.className = 'ktai-msg-meta'; m.textContent = metaLabel; card.appendChild(m);
    }
    const body = document.createElement('div'); body.className = 'ktai-msg-body'; body.textContent = text; card.appendChild(body);
    if (role === 'ai') {
      const acts = document.createElement('div'); acts.className = 'ktai-actions';
      const mk = (l, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'ktai-act'; b.textContent = l; b.onclick = () => fn(body.textContent); return b; };
      acts.append(
        mk('Insert', t => {
          const ex = extractActionBlock(t);
          if (ex.actions && needsDiffConfirmation(ex.actions)) {
            renderDiffPreviewCard(card, ex.actions, () => attachAppliedPill(card, executeActions(ex.actions)));
          } else {
            attachAppliedPill(card, applyExternalContent(t));
          }
        }),
        mk('-> Notes', t => attachAppliedPill(card, executeActions([{ action: 'set_notes', text: t }]))),
        mk('Copy', async t => { try { await navigator.clipboard.writeText(t); toast('Copied reply'); } catch { toast('Copy failed'); } })
      );
      card.appendChild(acts);
    }
    feed.appendChild(card);
    feed.scrollTop = feed.scrollHeight;
    return { card, body };
  }

  async function sendPrompt(overrideText) {
    const inp = document.getElementById('ktai-prompt');
    const prompt = String(overrideText !== undefined ? overrideText : inp.value).trim();
    if (!prompt) return;
    if (overrideText === undefined) inp.value = '';
    const sendBtn = document.getElementById('ktai-send'); sendBtn.disabled = true;

    const ctx = getContextText();
    addMsg('user', prompt);
    const userTurn = { role: 'user', text: prompt };
    history.push(userTurn);

    const labelMap = { local: 'Smart Local (Integrated)', browser: 'Browser AI', gemini: `Gemini (${cfg.geminiModel})`, openai: `API (${cfg.openaiModel})`, groq: `Groq (${cfg.groqModel})`, openrouter: `OpenRouter (${cfg.openrouterModel})`, hf: `Hugging Face (${cfg.hfModel})`, ollama: `Ollama (${cfg.ollamaModel})` };
    const slot = addMsg('ai', 'Working...', labelMap[cfg.provider] || 'AI Copilot');

    try {
      const useLocalFallback = cfg.provider === 'local' || cfg.provider === 'ollama' || (cfg.provider === 'browser' && !('LanguageModel' in self));
      if (useLocalFallback) {
        if (cfg.provider === 'browser') {
          const metaEl = slot.card.querySelector('.ktai-msg-meta');
          if (metaEl) metaEl.textContent = 'Smart Local (On-device Prompt API unavailable in ' + BROWSER_NAME + ')';
        }
        const res = runSmartLocal(prompt, ctx);
        slot.body.textContent = res.text;
        if (res.actions && cfg.autoApply) {
          if (needsDiffConfirmation(res.actions)) {
            renderDiffPreviewCard(slot.card, res.actions, () => attachAppliedPill(slot.card, executeActions(res.actions)));
          } else {
            attachAppliedPill(slot.card, executeActions(res.actions));
          }
        }
        history.push({ role: 'assistant', text: res.text });
      } else {
        let raw = '';
        if (cfg.provider === 'browser') raw = await runBrowserAI(prompt, ctx, t => { slot.body.textContent = t; });
        else if (cfg.provider === 'gemini') raw = await runGemini(prompt, ctx);
        else if (cfg.provider === 'groq') raw = await runGroq(prompt, ctx);
        else if (cfg.provider === 'openrouter') raw = await runOpenRouter(prompt, ctx);
        else if (cfg.provider === 'hf') raw = await runHuggingFace(prompt, ctx);
        else if (cfg.provider === 'ollama') raw = await runOllama(prompt, ctx);
        else raw = await runOpenAI(prompt, ctx);

        const ex = extractActionBlock(raw);
        slot.body.textContent = ex.cleanText || 'Applied requested changes to your slide.';
        if (cfg.autoApply) {
          if (ex.actions) {
            if (needsDiffConfirmation(ex.actions)) {
              renderDiffPreviewCard(slot.card, ex.actions, () => attachAppliedPill(slot.card, executeActions(ex.actions)));
            } else {
              attachAppliedPill(slot.card, executeActions(ex.actions));
            }
          } else if (parseMarkdownTable(raw)) {
            attachAppliedPill(slot.card, applyExternalContent(raw));
          }
        }
        history.push({ role: 'assistant', text: ex.cleanText || raw });
      }
    } catch (err) {
      const idx = history.lastIndexOf(userTurn);
      if (idx !== -1) history.splice(idx, 1);
      slot.card.className = 'ktai-msg sys';
      slot.body.textContent = 'Error: ' + (err?.message || String(err));
    } finally {
      sendBtn.disabled = false;
      const feed = document.getElementById('ktai-feed'); feed.scrollTop = feed.scrollHeight;
    }
  }

  function applyDockPush() {
    const d = document.getElementById('ktai-drawer');
    document.body.style.paddingRight = (d && d.classList.contains('open') && cfg.dockPush && window.innerWidth > 900) ? d.offsetWidth + 'px' : '';
  }
  function toggleDrawer(force) {
    const d = buildUI();
    const open = force !== undefined ? !!force : !d.classList.contains('open');
    d.classList.toggle('open', open);
    document.getElementById('ktai-fab')?.classList.toggle('hidden', open);
    applyDockPush(); updateCtxBadge();
    if (open) setTimeout(() => document.getElementById('ktai-prompt')?.focus(), 140);
  }

  function buildUI() {
    let drawer = document.getElementById('ktai-drawer');
    if (drawer) return drawer;

    if (!document.getElementById('ktai-diff-styles')) {
      const st = document.createElement('style');
      st.id = 'ktai-diff-styles';
      st.textContent =
        '.ktai-diff-card{margin:8px 0;padding:8px 10px;border-radius:8px;border:1px solid rgba(79,70,229,0.35);background:rgba(79,70,229,0.06);display:flex;flex-direction:column;gap:6px;font-size:0.75rem;}' +
        '.ktai-diff-hdr{font-weight:700;color:var(--brand,#4f46e5);}' +
        '.ktai-diff-before{color:var(--text-muted,#64748b);background:rgba(239,68,68,0.07);border-left:3px solid #ef4444;padding:4px 6px;border-radius:4px;word-break:break-word;}' +
        '.ktai-diff-list{display:flex;flex-direction:column;gap:3px;}' +
        '.ktai-diff-item{background:rgba(34,197,94,0.09);border-left:3px solid #22c55e;padding:3px 6px;border-radius:4px;word-break:break-word;}' +
        '.ktai-diff-btns{display:flex;gap:6px;justify-content:flex-end;margin-top:2px;}';
      document.head.appendChild(st);
    }

    const fab = document.createElement('button'); fab.type = 'button'; fab.id = 'ktai-fab';
    fab.title = 'Open Kaakitham AI Copilot (Ctrl+Shift+A)';
    fab.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2L12 2z"/></svg><span>AI Copilot</span>`;
    fab.onclick = () => toggleDrawer(true);
    document.body.appendChild(fab);

    drawer = document.createElement('aside'); drawer.id = 'ktai-drawer';
    drawer.innerHTML = `
      <div class="ktai-hdr">
        <div class="ktai-brand">
          <div class="ktai-logo"><svg width="15" height="15" viewBox="0 0 24 24" fill="#fff"><path d="M12 2l2.3 6.7L21 11l-6.7 2.3L12 20l-2.3-6.7L3 11l6.7-2.3L12 2z"/></svg></div>
          <div class="ktai-brand-text">
            <div class="ktai-brand-title">Kaakitham AI Copilot</div>
            <div class="ktai-brand-sub" id="ktai-bsub"></div>
          </div>
        </div>
        <div class="ktai-hbtns">
          <button type="button" class="ktai-ibtn" id="ktai-dock-btn" title="Dock beside canvas">Dock</button>
          <button type="button" class="ktai-ibtn" id="ktai-new-btn" title="New chat">+</button>
          <button type="button" class="ktai-ibtn" id="ktai-set-btn" title="Settings">Set</button>
          <button type="button" class="ktai-ibtn" id="ktai-close-btn" title="Close">X</button>
        </div>
      </div>

      <div class="ktai-bar">
        <select class="ktai-sel" id="ktai-provider">
          <option value="local">Smart Local (Integrated / No Key)</option>
          <option value="browser">Browser AI (On-Device Prompt API · Free)</option>
          <option value="ollama">Ollama Local (http://localhost:11434 · Free)</option>
          <option value="groq">Groq API (llama-3.1-8b-instant · Free tier)</option>
          <option value="openrouter">OpenRouter (Free models available)</option>
          <option value="hf">Hugging Face Inference (Free tier)</option>
          <option value="gemini">Gemini API (BYOK · Paid)</option>
          <option value="openai">OpenAI / Ollama / Compatible (BYOK · Paid)</option>
        </select>
        <button type="button" class="ktai-smbtn" id="ktai-orig-btn">Legacy</button>
      </div>

      <div class="ktai-ctx">
        <label><input type="checkbox" id="ktai-ctx-on" /> Context</label>
        <label><input type="checkbox" id="ktai-auto-on" /> Auto-apply</label>
        <select id="ktai-ctx-scope">
          <option value="slide">Active Slide</option>
          <option value="selection">Selection</option>
          <option value="all">All Slides</option>
        </select>
        <span class="ktai-badge" id="ktai-ctx-badge">0 chars</span>
      </div>

      <div class="ktai-launchers" id="ktai-launchers">
        <span class="ktai-launch-lbl">Bridge:</span>
        <button type="button" class="ktai-ext apply" id="ktai-apply-clip" title="Paste reply/table/JSON from Copilot or Gemini straight onto the active slide">Apply Paste</button>
        <button type="button" class="ktai-ext" id="ktai-copy-ctx" title="Copy your active document/slide context to paste into Copilot or VS Code">Copy Context</button>
      </div>

      <div id="ktai-paste-box">
        <div class="ktai-fld">Paste Copilot / Gemini / ChatGPT / Claude reply (Markdown table, bullets, HTML, or JSON actions):
          <textarea class="ktai-ta" id="ktai-paste-ta" placeholder="| Col A | Col B |
|---|---|
| 1 | 2 |"></textarea>
        </div>
        <div class="ktai-srow">
          <button type="button" class="ktai-smbtn ok" id="ktai-paste-go">Apply to Active Slide</button>
          <button type="button" class="ktai-smbtn" id="ktai-paste-x">Cancel</button>
        </div>
      </div>

      <div id="ktai-settings">
        <div class="ktai-fld">Gemini API Key <input class="ktai-in" type="password" id="ktai-gkey" placeholder="AIza..." /></div>
        <div class="ktai-fld">Gemini Model <input class="ktai-in" id="ktai-gmodel" list="ktai-gmodels" />
          <datalist id="ktai-gmodels"><option value="gemini-2.5-flash"></option><option value="gemini-2.5-pro"></option><option value="gemini-2.0-flash"></option></datalist>
        </div>
        <div class="ktai-fld">OpenAI / Ollama Endpoint <input class="ktai-in" id="ktai-ourl" /></div>
        <div class="ktai-srow">
          <div class="ktai-fld" style="flex:1">API Key <input class="ktai-in" type="password" id="ktai-okey" placeholder="sk-..." /></div>
          <div class="ktai-fld" style="width:128px">Model <input class="ktai-in" id="ktai-omodel" list="ktai-omodels" />
            <datalist id="ktai-omodels"><option value="gpt-4o-mini"></option><option value="gpt-4.1-mini"></option><option value="llama3.2"></option></datalist>
          </div>
        </div>
        <div class="ktai-fld">Groq API Key <input class="ktai-in" type="password" id="ktai-gqkey" placeholder="gsk_..." /></div>
        <div class="ktai-fld">Groq Model <input class="ktai-in" id="ktai-gqmodel" list="ktai-gqmodels" />
          <datalist id="ktai-gqmodels"><option value="llama-3.1-8b-instant"></option><option value="llama-3.3-70b-versatile"></option><option value="mixtral-8x7b-32768"></option></datalist>
        </div>
        <div class="ktai-fld">OpenRouter API Key <input class="ktai-in" type="password" id="ktai-orkey" placeholder="sk-or-..." /></div>
        <div class="ktai-fld">OpenRouter Model <input class="ktai-in" id="ktai-ormodel" list="ktai-ormodels" />
          <datalist id="ktai-ormodels"><option value="meta-llama/llama-3.1-8b-instruct:free"></option><option value="meta-llama/llama-3.3-70b-instruct:free"></option><option value="deepseek/deepseek-chat:free"></option><option value="qwen/qwen3-235b-a22b:free"></option></datalist>
        </div>
        <div class="ktai-fld">Hugging Face API Key <input class="ktai-in" type="password" id="ktai-hfkey" placeholder="hf_..." /></div>
        <div class="ktai-fld">Hugging Face Model <input class="ktai-in" id="ktai-hfmodel" list="ktai-hfmodels" />
          <datalist id="ktai-hfmodels"><option value="HuggingFaceH4/zephyr-7b-beta"></option><option value="meta-llama/Meta-Llama-3.1-8B-Instruct"></option><option value="mistralai/Mistral-7B-Instruct-v0.3"></option></datalist>
        </div>
        <div class="ktai-fld">Ollama Endpoint <input class="ktai-in" id="ktai-olurl" /></div>
        <div class="ktai-fld">Ollama Model <input class="ktai-in" id="ktai-olmodel" list="ktai-olmodels" />
          <datalist id="ktai-olmodels"><option value="llama3.2:3b"></option><option value="llama3.2"></option><option value="phi3:mini"></option><option value="qwen2.5:3b"></option></datalist>
        </div>
        <div class="ktai-fld">Kaakitham MCP Server (VS Code / Gemini / Claude)
          <div class="ktai-srow"><input class="ktai-in" readonly value="${MCP_URL}" /><button type="button" class="ktai-smbtn" id="ktai-copy-mcp">Copy URL</button><button type="button" class="ktai-smbtn pri" id="ktai-copy-vscode-mcp">VS Code JSON</button></div>
        </div>
        <div class="ktai-srow">
          <button type="button" class="ktai-smbtn pri" id="ktai-save-set">Save</button>
          <button type="button" class="ktai-smbtn" id="ktai-clear-keys">Clear Keys</button>
        </div>
      </div>

      <div class="ktai-chips" id="ktai-chips"></div>
      <div id="ktai-feed"></div>

      <div class="ktai-foot">
        <div class="ktai-input-wrap">
          <textarea id="ktai-prompt" rows="2" placeholder="Try: add some table, add bar chart, change theme to Midnight..."></textarea>
          <button type="button" class="ktai-mic" id="ktai-mic" title="Voice input">Mic</button>
          <button type="button" class="ktai-send" id="ktai-send">Send</button>
        </div>
        <div class="ktai-hint"><span>Ctrl+Shift+A</span><span id="ktai-avail-hint"></span></div>
      </div>`;
    document.body.appendChild(drawer);

    document.getElementById('ktai-bsub').textContent = `${BROWSER_NAME} · Integrated Slide Actions`;
    document.getElementById('ktai-avail-hint').textContent = ('LanguageModel' in self) ? 'On-device AI ready' : 'Local actions + API + Bridge';

    const lBar = document.getElementById('ktai-launchers');
    COMPANIONS.forEach(([n, u]) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'ktai-ext'; b.textContent = n;
      b.title = `Open ${n} popup & copy context`; b.onclick = () => openCompanion(n, u); lBar.appendChild(b);
    });

    const cBar = document.getElementById('ktai-chips');
    [
      ['+ Table', 'add some table', true],
      ['+ Sales Table', 'add sales table', true],
      ['+ Bar Chart', 'add bar chart', true],
      ['+ SmartArt', 'add smartart Plan, Build, Test, Launch', true],
      ['+ New Slide', 'add new slide', true],
      ['Summarize', 'summarize this slide'],
      ['Add Bullets', 'add bullets from this slide'],
      ['Speaker Notes', 'add speaker notes for this slide']
    ].forEach(([lbl, pr, hi]) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'ktai-chip' + (hi ? ' act' : ''); b.textContent = lbl;
      b.onclick = () => sendPrompt(pr); cBar.appendChild(b);
    });

    document.getElementById('ktai-apply-clip').onclick = async () => {
      try {
        const txt = await navigator.clipboard.readText();
        if (txt && txt.trim()) {
          const res = applyExternalContent(txt);
          if (res.applied.length) {
            const m = addMsg('ai', 'Applied pasted reply from clipboard directly onto your slide.', 'Bridge · Paste');
            attachAppliedPill(m.card, res);
            return;
          }
        }
      } catch {}
      document.getElementById('ktai-paste-box').classList.toggle('open');
      document.getElementById('ktai-paste-ta').focus();
    };
    document.getElementById('ktai-paste-x').onclick = () => document.getElementById('ktai-paste-box').classList.remove('open');
    document.getElementById('ktai-paste-go').onclick = () => {
      const txt = document.getElementById('ktai-paste-ta').value;
      const res = applyExternalContent(txt);
      if (res.applied.length) {
        const m = addMsg('ai', 'Applied content directly onto your active slide.', 'Bridge · Paste');
        attachAppliedPill(m.card, res);
        document.getElementById('ktai-paste-ta').value = '';
        document.getElementById('ktai-paste-box').classList.remove('open');
      } else toast('Paste a Markdown table, bullets, text, or JSON actions first.');
    };

    const prov = document.getElementById('ktai-provider'); prov.value = cfg.provider;
    prov.onchange = () => { cfg.provider = prov.value; saveCfg(); toast('Engine: ' + prov.options[prov.selectedIndex].text); };
    const ctxOn = document.getElementById('ktai-ctx-on'); ctxOn.checked = !!cfg.useContext;
    ctxOn.onchange = () => { cfg.useContext = ctxOn.checked; saveCfg(); updateCtxBadge(); };
    const autoOn = document.getElementById('ktai-auto-on'); autoOn.checked = !!cfg.autoApply;
    autoOn.onchange = () => { cfg.autoApply = autoOn.checked; saveCfg(); };
    const ctxSc = document.getElementById('ktai-ctx-scope'); ctxSc.value = cfg.ctxScope;
    ctxSc.onchange = () => { cfg.ctxScope = ctxSc.value; saveCfg(); updateCtxBadge(); };
    const dockBtn = document.getElementById('ktai-dock-btn'); dockBtn.classList.toggle('on', !!cfg.dockPush);
    dockBtn.onclick = () => { cfg.dockPush = !cfg.dockPush; dockBtn.classList.toggle('on', cfg.dockPush); saveCfg(); applyDockPush(); };

    document.getElementById('ktai-gkey').value = cfg.geminiKey || '';
    document.getElementById('ktai-gmodel').value = cfg.geminiModel || 'gemini-2.5-flash';
    document.getElementById('ktai-ourl').value = cfg.openaiUrl || 'https://api.openai.com/v1/chat/completions';
    document.getElementById('ktai-okey').value = cfg.openaiKey || '';
    document.getElementById('ktai-omodel').value = cfg.openaiModel || 'gpt-4o-mini';
    document.getElementById('ktai-gqkey').value = cfg.groqKey || '';
    document.getElementById('ktai-gqmodel').value = cfg.groqModel || 'llama-3.1-8b-instant';
    document.getElementById('ktai-orkey').value = cfg.openrouterKey || '';
    document.getElementById('ktai-ormodel').value = cfg.openrouterModel || 'meta-llama/llama-3.1-8b-instruct:free';
    document.getElementById('ktai-hfkey').value = cfg.hfKey || '';
    document.getElementById('ktai-hfmodel').value = cfg.hfModel || 'HuggingFaceH4/zephyr-7b-beta';
    document.getElementById('ktai-olurl').value = cfg.ollamaUrl || 'http://localhost:11434/api/chat';
    document.getElementById('ktai-olmodel').value = cfg.ollamaModel || 'llama3.2:3b';

    document.getElementById('ktai-set-btn').onclick = () => document.getElementById('ktai-settings').classList.toggle('open');
    document.getElementById('ktai-close-btn').onclick = () => toggleDrawer(false);
    document.getElementById('ktai-new-btn').onclick = () => {
      history = [];
      if (browserSession) {
        try { if (typeof browserSession.destroy === 'function') browserSession.destroy(); } catch {}
        browserSession = null;
      }
      document.getElementById('ktai-feed').innerHTML = '';
      addMsg('ai', 'Ready! Try "+ Table", "add 4x3 table", "add bar chart", or "Apply Paste" after copying from Copilot/Gemini.', 'Kaakitham Copilot');
    };
    document.getElementById('ktai-save-set').onclick = () => {
      cfg.geminiKey = document.getElementById('ktai-gkey').value.trim();
      cfg.geminiModel = document.getElementById('ktai-gmodel').value.trim() || 'gemini-2.5-flash';
      cfg.openaiUrl = document.getElementById('ktai-ourl').value.trim() || 'https://api.openai.com/v1/chat/completions';
      cfg.openaiKey = document.getElementById('ktai-okey').value.trim();
      cfg.openaiModel = document.getElementById('ktai-omodel').value.trim() || 'gpt-4o-mini';
      cfg.groqKey = document.getElementById('ktai-gqkey').value.trim();
      cfg.groqModel = document.getElementById('ktai-gqmodel').value.trim() || 'llama-3.1-8b-instant';
      cfg.openrouterKey = document.getElementById('ktai-orkey').value.trim();
      cfg.openrouterModel = document.getElementById('ktai-ormodel').value.trim() || 'meta-llama/llama-3.1-8b-instruct:free';
      cfg.hfKey = document.getElementById('ktai-hfkey').value.trim();
      cfg.hfModel = document.getElementById('ktai-hfmodel').value.trim() || 'HuggingFaceH4/zephyr-7b-beta';
      cfg.ollamaUrl = document.getElementById('ktai-olurl').value.trim() || 'http://localhost:11434/api/chat';
      cfg.ollamaModel = document.getElementById('ktai-olmodel').value.trim() || 'llama3.2:3b';
      saveCfg(); document.getElementById('ktai-settings').classList.remove('open'); toast('Settings saved');
    };
    document.getElementById('ktai-clear-keys').onclick = () => {
      cfg.geminiKey = ''; cfg.openaiKey = ''; cfg.groqKey = ''; cfg.openrouterKey = ''; cfg.hfKey = ''; saveCfg();
      document.getElementById('ktai-gkey').value = ''; document.getElementById('ktai-okey').value = '';
      document.getElementById('ktai-gqkey').value = ''; document.getElementById('ktai-orkey').value = ''; document.getElementById('ktai-hfkey').value = '';
      toast('API keys cleared');
    };
    document.getElementById('ktai-copy-mcp').onclick = async () => { try { await navigator.clipboard.writeText(MCP_URL); toast('Copied MCP URL'); } catch {} };
    document.getElementById('ktai-copy-vscode-mcp').onclick = async () => {
      const cfgJson = JSON.stringify({ mcpServers: { kaakitham: { type: 'http', url: MCP_URL } } }, null, 2);
      try { await navigator.clipboard.writeText(cfgJson); toast('Copied VS Code MCP JSON (~/.copilot/mcp-config.json)'); } catch { toast('Copy failed'); }
    };
    document.getElementById('ktai-copy-ctx').onclick = async () => {
      const ctx = getContextText();
      if (!ctx) return toast('No document text open to copy yet');
      const promptEl = document.getElementById('ktai-prompt');
      const draft = (promptEl && promptEl.value.trim()) || 'Help improve this Kaakitham document/slide:';
      const pack = `${draft}\n\n[Kaakitham ${cfg.ctxScope} context]:\n${ctx}`;
      try { await navigator.clipboard.writeText(pack); toast('Copied document context — press Ctrl+V in Copilot/VS Code'); } catch { toast('Copy failed'); }
    };
    document.getElementById('ktai-orig-btn').onclick = () => {
      if (!origBtnRef || !document.body.contains(origBtnRef)) {
        origBtnRef = document.getElementById('ktAiOpen') || findAiStudioButton();
      }
      if (!origBtnRef) return toast('Original AI Studio handler not found.');
      toggleDrawer(false); bypassNext = true; origBtnRef.click();
    };
    document.getElementById('ktai-send').onclick = () => sendPrompt();
    document.getElementById('ktai-prompt').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendPrompt(); } });

    const micBtn = document.getElementById('ktai-mic');
    micBtn.onclick = () => {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) return toast('Voice dictation is unavailable in this browser.');
      if (recognizing && activeRec) {
        try { activeRec.stop(); } catch {}
        return;
      }
      const rec = new SR(); rec.lang = 'en-IN'; rec.interimResults = false;
      activeRec = rec; recognizing = true; micBtn.classList.add('on');
      rec.onresult = e => { const t = e.results?.[0]?.[0]?.transcript || ''; const bx = document.getElementById('ktai-prompt'); bx.value = (bx.value ? bx.value + ' ' : '') + t; };
      rec.onend = () => { recognizing = false; activeRec = null; micBtn.classList.remove('on'); };
      rec.onerror = () => { recognizing = false; activeRec = null; micBtn.classList.remove('on'); toast('Mic blocked or unavailable.'); };
      try { rec.start(); } catch { recognizing = false; activeRec = null; micBtn.classList.remove('on'); }
    };

    addMsg('ai', 'Integrated with Kaakitham!\n\n- Type "add some table", "add 4x3 table", "add bar chart", "change theme to Midnight", or "add new slide" right here.\n- Or click Copilot / Gemini / ChatGPT / Claude, copy their table or text, and click Apply Paste to drop it straight onto your slide.', 'Kaakitham Copilot');
    return drawer;
  }

  function findAiStudioButton() {
    return Array.from(document.querySelectorAll('button, [role="button"]')).find(b =>
      !b.closest('#ktai-drawer, #ktai-fab') && isVis(b) && b.getBoundingClientRect().top < 110 && /ai\s*studio/i.test(norm(b.textContent))
    ) || null;
  }

  document.addEventListener('click', e => {
    const b = e.target.closest('button, [role="button"]');
    if (!b || b.closest('#ktai-drawer, #ktai-fab')) return;
    if (b.id === 'ktAiOpen') {
      origBtnRef = b;
      if (bypassNext) { bypassNext = false; return; }
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      toggleDrawer();
    }
  }, true);

  document.addEventListener('keydown', e => {
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'a') { e.preventDefault(); toggleDrawer(); }
    if (e.key === 'Escape' && document.getElementById('ktai-drawer')?.classList.contains('open')) toggleDrawer(false);
  });
  window.addEventListener('resize', applyDockPush);

  window.__ktaiStatus = () => ({ open: !!document.getElementById('ktai-drawer')?.classList.contains('open'), provider: cfg.provider, browser: BROWSER_NAME, autoApply: !!cfg.autoApply });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', buildUI);
  else buildUI();
})();
