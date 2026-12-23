/* Kaakitham Online Browser & Web Clipper:
   Web Search (Wikipedia + DuckDuckGo / optional MCP proxy), Page Reader & Clipper
   (Import as Word Doc, Import as PPT Slides, Insert Excerpt, Open PDF/DOCX/Image),
   and Sandboxed Live Preview.
   Load LAST before </body>:
   <script src="kaakitham-web-browser.js"></script> */
(function () {
  'use strict';

  const MCP_URL_STORE = 'kaakitham_web_mcp_url_v1';
  const CORS_OPT_STORE = 'kaakitham_web_cors_fallback_v1';
  const $ = id => document.getElementById(id);

  let modalEl = null;
  let activeModalTab = 'search'; // 'search' | 'reader' | 'preview'
  let historyList = [];
  let historyIdx = -1;
  let currentUrl = '';
  let currentClip = null; // { kind: 'html'|'file', title, url, html, sections, text, blob, fileName, mimeType }
  let activeFetchCtrl = null;

  function notify(msg) {
    if (typeof showToast === 'function') showToast(msg);
  }

  function safeEscape(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function readStorage(key, fallback = '') {
    try { return localStorage.getItem(key) || fallback; } catch (_) { return fallback; }
  }

  function writeStorage(key, val) {
    try { localStorage.setItem(key, String(val)); } catch (_) {}
  }

  function looksLikeUrl(raw) {
    const s = String(raw || '').trim();
    if (!s) return false;
    if (/^https?:\/\//i.test(s)) return true;
    if (!/\s/.test(s) && /^[a-z0-9-]+(\.[a-z0-9-]+)+([/:?#].*)?$/i.test(s)) return true;
    return false;
  }

  function normalizeHttpUrl(raw) {
    const s = String(raw || '').trim();
    if (!s) return null;
    const withProto = /^https?:\/\//i.test(s) ? s : `https://${s}`;
    try {
      const u = new URL(withProto);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
      return u.toString();
    } catch (_) {
      return null;
    }
  }

  function isPrivateOrLocalHostname(hostname) {
    const h = String(hostname || '').toLowerCase();
    if (!h) return true;
    if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local')) return true;
    if (/^127\.|^10\.|^192\.168\.|^169\.254\.|^0\./.test(h)) return true;
    const m172 = h.match(/^172\.(\d+)\./);
    if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return true;
    if (h === '::1' || h === '[::1]') return true;
    return false;
  }

  function getMcpBaseUrl() {
    const raw = (readStorage(MCP_URL_STORE, '') || '').trim().replace(/\/+$/, '');
    if (!raw) return '';
    try {
      const u = new URL(raw);
      return (u.protocol === 'http:' || u.protocol === 'https:') ? u.toString().replace(/\/+$/, '') : '';
    } catch (_) {
      return '';
    }
  }

  /* =================== STYLES =================== */
  const style = document.createElement('style');
  style.textContent = [
    '.wb-modal-card{max-width:860px;width:96vw;max-height:88vh;padding:16px;gap:10px;}',
    '.wb-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;}',
    '.wb-online-pill{font-size:0.68rem;font-weight:700;padding:2px 8px;border-radius:999px;background:var(--success-soft);color:var(--success);}',
    '.wb-online-pill.offline{background:var(--danger-soft);color:var(--danger);}',
    '.wb-nav-bar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}',
    '.wb-nav-bar .input-sm{flex:1;min-width:180px;height:32px;}',
    '.wb-proxy-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:7px 10px;border-radius:var(--radius-sm);background:var(--bg-subtle);border:1px solid var(--border);font-size:0.74rem;color:var(--text-secondary);}',
    '.wb-tabs{display:flex;align-items:center;gap:6px;border-bottom:1px solid var(--border);padding-bottom:6px;flex-wrap:wrap;}',
    '.wb-tab{border:1px solid transparent;background:transparent;color:var(--text-secondary);font:600 0.78rem Inter,system-ui,sans-serif;padding:5px 11px;border-radius:var(--radius-sm);cursor:pointer;}',
    '.wb-tab:hover{background:var(--bg-hover);color:var(--text-main);}',
    '.wb-tab.active{background:var(--brand-soft);color:var(--brand);border-color:rgba(79,70,229,0.28);}',
    '.wb-pane{display:none;flex-direction:column;gap:10px;min-height:280px;max-height:52vh;overflow-y:auto;}',
    '.wb-pane.active{display:flex;}',
    '.wb-results{display:flex;flex-direction:column;gap:8px;}',
    '.wb-result-card{background:var(--bg-subtle);border:1px solid var(--border);border-radius:var(--radius-md);padding:10px 12px;display:flex;flex-direction:column;gap:5px;}',
    '.wb-result-top{display:flex;align-items:center;justify-content:space-between;gap:8px;}',
    '.wb-result-title{font-size:0.86rem;font-weight:700;color:var(--text-main);text-decoration:none;}',
    '.wb-result-title:hover{color:var(--brand);text-decoration:underline;}',
    '.wb-result-url{font-size:0.7rem;color:var(--text-muted);word-break:break-all;}',
    '.wb-result-snippet{font-size:0.78rem;color:var(--text-secondary);line-height:1.45;}',
    '.wb-result-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:2px;}',
    '.wb-reader-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:8px 10px;border-radius:var(--radius-md);background:var(--bg-subtle);border:1px solid var(--border);}',
    '.wb-reader-body{padding:12px 14px;border-radius:var(--radius-md);border:1px solid var(--border);background:var(--bg-surface);color:var(--text-main);font-size:0.84rem;line-height:1.6;user-select:text;}',
    '.wb-reader-body h1,.wb-reader-body h2,.wb-reader-body h3{margin:10px 0 6px;line-height:1.3;}',
    '.wb-reader-body p,.wb-reader-body ul,.wb-reader-body ol{margin:0 0 8px;}',
    '.wb-reader-body ul,.wb-reader-body ol{padding-left:20px;}',
    '.wb-reader-body table{width:100%;border-collapse:collapse;margin:8px 0;font-size:0.78rem;}',
    '.wb-reader-body td,.wb-reader-body th{border:1px solid var(--border-strong);padding:5px 7px;text-align:left;}',
    '.wb-iframe{width:100%;height:44vh;border:1px solid var(--border);border-radius:var(--radius-md);background:#ffffff;}',
    '.wb-note{font-size:0.75rem;color:var(--text-muted);line-height:1.45;}'
  ].join('');
  document.head.appendChild(style);

  /* =================== MODAL UI =================== */
  function syncOnlinePill() {
    const pill = $('wbOnlinePill');
    if (!pill) return;
    const online = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
    pill.textContent = online ? 'Online' : 'Offline';
    pill.classList.toggle('offline', !online);
  }

  function syncHistoryButtons() {
    if ($('wbBackBtn')) $('wbBackBtn').disabled = historyIdx <= 0;
    if ($('wbFwdBtn')) $('wbFwdBtn').disabled = historyIdx < 0 || historyIdx >= historyList.length - 1;
    const newTab = $('wbNewTabBtn');
    if (newTab) {
      const inputVal = $('wbQueryInput') ? $('wbQueryInput').value : '';
      const candidate = currentUrl || (looksLikeUrl(inputVal) ? inputVal : '');
      const url = normalizeHttpUrl(candidate);
      newTab.href = url || '#';
      newTab.style.pointerEvents = url ? 'auto' : 'none';
      newTab.style.opacity = url ? '1' : '0.45';
    }
  }

  function pushBrowserHistory(entry) {
    if (historyIdx < historyList.length - 1) {
      historyList = historyList.slice(0, historyIdx + 1);
    }
    const last = historyList[historyList.length - 1];
    if (!last || last.type !== entry.type || last.value !== entry.value) {
      historyList.push(entry);
      historyIdx = historyList.length - 1;
    }
    syncHistoryButtons();
  }

  function setModalTab(tab) {
    activeModalTab = tab;
    [
      ['search', 'wbTabSearch', 'wbPaneSearch'],
      ['reader', 'wbTabReader', 'wbPaneReader'],
      ['preview', 'wbTabPreview', 'wbPanePreview']
    ].forEach(([key, tabId, paneId]) => {
      if ($(tabId)) $(tabId).classList.toggle('active', key === tab);
      if ($(paneId)) $(paneId).classList.toggle('active', key === tab);
    });
  }

  function ensureModal() {
    if (modalEl) return;
    modalEl = document.createElement('div');
    modalEl.className = 'modal-backdrop';
    modalEl.id = 'webBrowseModal';
    modalEl.setAttribute('role', 'dialog');
    modalEl.setAttribute('aria-modal', 'true');
    modalEl.setAttribute('aria-label', 'Online Browser and Web Clipper');
    modalEl.innerHTML =
      '<div class="modal-card wb-modal-card">' +
      '  <div class="wb-head">' +
      '    <div style="display:flex;align-items:center;gap:8px;">' +
      '      <strong>Online Browser &amp; Web Clipper</strong>' +
      '      <span class="wb-online-pill" id="wbOnlinePill">Online</span>' +
      '    </div>' +
      '    <div style="display:flex;align-items:center;gap:6px;">' +
      '      <button type="button" class="btn btn-sm" id="wbOptionsToggle">Proxy / Reader Options</button>' +
      '      <button type="button" class="tool-btn" id="wbCloseBtn" aria-label="Close">✕</button>' +
      '    </div>' +
      '  </div>' +
      '  <div class="wb-nav-bar">' +
      '    <button type="button" class="btn btn-sm" id="wbBackBtn" title="Back" disabled>‹</button>' +
      '    <button type="button" class="btn btn-sm" id="wbFwdBtn" title="Forward" disabled>›</button>' +
      '    <input type="text" class="input-sm" id="wbQueryInput" placeholder="Search topic or paste https:// URL..." />' +
      '    <button type="button" class="btn btn-sm btn-primary" id="wbGoBtn">Search / Open</button>' +
      '    <a class="btn btn-sm" id="wbNewTabBtn" href="#" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">Open in New Tab</a>' +
      '  </div>' +
      '  <div class="wb-proxy-row" id="wbOptionsRow" hidden>' +
      '    <label style="display:flex;align-items:center;gap:6px;flex:1;min-width:210px;">' +
      '      <span>MCP Proxy (optional):</span>' +
      '      <input type="text" class="input-sm" id="wbMcpUrlInput" placeholder="http://localhost:8787" style="flex:1;min-width:140px;" />' +
      '    </label>' +
      '    <label style="display:flex;align-items:center;gap:6px;cursor:pointer;" title="Only used for public http/https URLs when direct CORS fetch is blocked">' +
      '      <input type="checkbox" id="wbCorsFallbackChk" />' +
      '      <span>Allow public CORS reader fallback (allorigins)</span>' +
      '    </label>' +
      '  </div>' +
      '  <div class="wb-tabs" role="tablist">' +
      '    <button type="button" class="wb-tab active" id="wbTabSearch" role="tab">Web Search</button>' +
      '    <button type="button" class="wb-tab" id="wbTabReader" role="tab">Page Reader &amp; Clipper</button>' +
      '    <button type="button" class="wb-tab" id="wbTabPreview" role="tab">Live Preview</button>' +
      '  </div>' +
      '  <div class="wb-pane active" id="wbPaneSearch">' +
      '    <div class="wb-results" id="wbSearchResults">' +
      '      <div class="wb-note">Search Wikipedia &amp; DuckDuckGo, or enter any public URL above to read, preview, and clip directly into Word or PowerPoint.</div>' +
      '    </div>' +
      '  </div>' +
      '  <div class="wb-pane" id="wbPaneReader">' +
      '    <div class="wb-reader-actions" id="wbReaderActions" hidden>' +
      '      <button type="button" class="btn btn-sm btn-word" id="wbClipWordBtn">Import as Word Doc</button>' +
      '      <button type="button" class="btn btn-sm btn-ppt" id="wbClipPptBtn">Import as PPT Slides</button>' +
      '      <button type="button" class="btn btn-sm btn-primary" id="wbClipInsertBtn">Insert Excerpt into Page</button>' +
      '    </div>' +
      '    <div id="wbReaderStatus" class="wb-note">Enter a URL and click Search / Open (or click Read &amp; Clip on a search result).</div>' +
      '    <div id="wbReaderBody" class="wb-reader-body" hidden></div>' +
      '  </div>' +
      '  <div class="wb-pane" id="wbPanePreview">' +
      '    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">' +
      '      <span class="wb-note">Note: Many sites block embedded frames via X-Frame-Options/CSP. Use "Open in New Tab" or "Switch to Page Reader" if blank.</span>' +
      '      <button type="button" class="btn btn-sm" id="wbSwitchReaderBtn">Switch to Page Reader</button>' +
      '    </div>' +
      '    <iframe class="wb-iframe" id="wbPreviewFrame" sandbox="allow-scripts allow-same-origin allow-forms allow-popups" title="Live Web Preview"></iframe>' +
      '  </div>' +
      '</div>';
    document.body.appendChild(modalEl);

    const close = () => {
      if (activeFetchCtrl) {
        try { activeFetchCtrl.abort(); } catch (_) {}
        activeFetchCtrl = null;
      }
      modalEl.classList.remove('open');
    };

    $('wbCloseBtn').addEventListener('click', close);
    modalEl.addEventListener('click', e => { if (e.target === modalEl) close(); });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && modalEl.classList.contains('open')) close();
    });

    $('wbOptionsToggle').addEventListener('click', () => {
      $('wbOptionsRow').hidden = !$('wbOptionsRow').hidden;
    });
    $('wbMcpUrlInput').value = readStorage(MCP_URL_STORE, '');
    $('wbMcpUrlInput').addEventListener('change', () => {
      writeStorage(MCP_URL_STORE, $('wbMcpUrlInput').value.trim());
    });
    $('wbCorsFallbackChk').checked = readStorage(CORS_OPT_STORE, '0') === '1';
    $('wbCorsFallbackChk').addEventListener('change', () => {
      writeStorage(CORS_OPT_STORE, $('wbCorsFallbackChk').checked ? '1' : '0');
    });

    $('wbTabSearch').addEventListener('click', () => setModalTab('search'));
    $('wbTabReader').addEventListener('click', () => setModalTab('reader'));
    $('wbTabPreview').addEventListener('click', () => {
      setModalTab('preview');
      if (currentUrl && $('wbPreviewFrame').src !== currentUrl) {
        $('wbPreviewFrame').src = currentUrl;
      }
    });
    $('wbSwitchReaderBtn').addEventListener('click', () => {
      setModalTab('reader');
      if (currentUrl) loadUrlIntoReader(currentUrl, false);
    });

    $('wbGoBtn').addEventListener('click', () => handleBarSubmit(true));
    $('wbQueryInput').addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleBarSubmit(true);
      }
    });
    $('wbQueryInput').addEventListener('input', syncHistoryButtons);

    $('wbBackBtn').addEventListener('click', () => navigateHistory(-1));
    $('wbFwdBtn').addEventListener('click', () => navigateHistory(1));

    $('wbClipWordBtn').addEventListener('click', importCurrentClipAsWord);
    $('wbClipPptBtn').addEventListener('click', importCurrentClipAsPpt);
    $('wbClipInsertBtn').addEventListener('click', insertCurrentClipIntoPage);
  }

  function navigateHistory(dir) {
    const nextIdx = historyIdx + dir;
    if (nextIdx < 0 || nextIdx >= historyList.length) return;
    historyIdx = nextIdx;
    const entry = historyList[historyIdx];
    $('wbQueryInput').value = entry.value;
    syncHistoryButtons();
    if (entry.type === 'url') {
      loadUrlIntoReader(entry.value, false);
    } else {
      runWebSearch(entry.value, false);
    }
  }

  function handleBarSubmit(recordHistory) {
    const raw = ($('wbQueryInput').value || '').trim();
    if (!raw) return notify('Enter a search query or URL');
    if (looksLikeUrl(raw)) {
      const url = normalizeHttpUrl(raw);
      if (!url) return notify('Enter a valid http:// or https:// URL');
      loadUrlIntoReader(url, recordHistory);
    } else {
      runWebSearch(raw, recordHistory);
    }
  }

  /* =================== WEB SEARCH =================== */
  async function runWebSearch(query, recordHistory = true) {
    setModalTab('search');
    if (recordHistory) pushBrowserHistory({ type: 'search', value: query });
    const box = $('wbSearchResults');
    box.innerHTML = `<div class="wb-note">Searching online for "${safeEscape(query)}"...</div>`;

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      box.innerHTML = `<div class="wb-note" style="color:var(--danger);">You appear to be offline. Connect to the internet to search online.</div>`;
      return;
    }

    const results = [];
    const seenUrls = new Set();
    const pushResult = item => {
      if (!item || !item.url || seenUrls.has(item.url)) return;
      seenUrls.add(item.url);
      results.push(item);
    };

    const mcpBase = getMcpBaseUrl();
    if (mcpBase) {
      try {
        const res = await fetch(`${mcpBase}/api/search?query=${encodeURIComponent(query)}&limit=8`, {
          signal: AbortSignal.timeout ? AbortSignal.timeout(6000) : undefined
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.results)) data.results.forEach(pushResult);
        }
      } catch (_) {}
    }

    // Wikipedia OpenSearch (CORS-enabled with origin=*)
    if (results.length < 6) {
      try {
        const wikiRes = await fetch(
          `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(query)}&limit=6&namespace=0&format=json&origin=*`,
          { signal: AbortSignal.timeout ? AbortSignal.timeout(6000) : undefined }
        );
        if (wikiRes.ok) {
          const data = await wikiRes.json();
          const titles = Array.isArray(data[1]) ? data[1] : [];
          const descs = Array.isArray(data[2]) ? data[2] : [];
          const links = Array.isArray(data[3]) ? data[3] : [];
          for (let i = 0; i < titles.length; i++) {
            pushResult({
              title: titles[i],
              snippet: descs[i] || 'Wikipedia article',
              url: links[i],
              source: 'Wikipedia'
            });
          }
        }
      } catch (_) {}
    }

    // DuckDuckGo Instant Answer API
    if (results.length < 6) {
      try {
        const ddgRes = await fetch(
          `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`,
          { signal: AbortSignal.timeout ? AbortSignal.timeout(5000) : undefined }
        );
        if (ddgRes.ok) {
          const ddg = await ddgRes.json();
          if (ddg.AbstractText && ddg.AbstractURL) {
            pushResult({
              title: ddg.Heading || query,
              snippet: ddg.AbstractText,
              url: ddg.AbstractURL,
              source: ddg.AbstractSource || 'DuckDuckGo'
            });
          }
          if (Array.isArray(ddg.RelatedTopics)) {
            ddg.RelatedTopics.slice(0, 4).forEach(rt => {
              if (rt && rt.FirstURL && rt.Text) {
                pushResult({
                  title: rt.Text.split(' - ')[0].slice(0, 80),
                  snippet: rt.Text,
                  url: rt.FirstURL,
                  source: 'DuckDuckGo'
                });
              }
            });
          }
        }
      } catch (_) {}
    }

    renderSearchResults(results, query);
  }

  function renderSearchResults(results, query) {
    const box = $('wbSearchResults');
    box.innerHTML = '';
    if (!results.length) {
      box.innerHTML =
        `<div class="wb-result-card">` +
        `<strong>No instant results found for "${safeEscape(query)}"</strong>` +
        `<div class="wb-note">Try another search term, paste a direct https:// URL above, or open a web search in a new browser tab.</div>` +
        `<div class="wb-result-actions">` +
        `<a class="btn btn-sm btn-primary" href="https://duckduckgo.com/?q=${encodeURIComponent(query)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">Search on DuckDuckGo ↗</a>` +
        `</div></div>`;
      return;
    }

    results.forEach(item => {
      const card = document.createElement('div');
      card.className = 'wb-result-card';

      const top = document.createElement('div');
      top.className = 'wb-result-top';
      const titleLink = document.createElement('a');
      titleLink.className = 'wb-result-title';
      titleLink.href = item.url;
      titleLink.textContent = item.title || item.url;
      titleLink.addEventListener('click', e => {
        e.preventDefault();
        $('wbQueryInput').value = item.url;
        loadUrlIntoReader(item.url, true);
      });
      const srcPill = document.createElement('span');
      srcPill.className = 'file-pill pill-word';
      srcPill.textContent = item.source || 'Web';
      top.append(titleLink, srcPill);

      const urlLine = document.createElement('div');
      urlLine.className = 'wb-result-url';
      urlLine.textContent = item.url;

      const snip = document.createElement('div');
      snip.className = 'wb-result-snippet';
      snip.textContent = item.snippet || '';

      const actions = document.createElement('div');
      actions.className = 'wb-result-actions';

      const readBtn = document.createElement('button');
      readBtn.type = 'button';
      readBtn.className = 'btn btn-sm btn-primary';
      readBtn.textContent = 'Read & Clip';
      readBtn.addEventListener('click', () => {
        $('wbQueryInput').value = item.url;
        loadUrlIntoReader(item.url, true);
      });

      const sumBtn = document.createElement('button');
      sumBtn.type = 'button';
      sumBtn.className = 'btn btn-sm';
      sumBtn.textContent = 'Insert Summary';
      sumBtn.addEventListener('click', () => {
        const html = `<h3>${safeEscape(item.title || 'Web Summary')}</h3><p>${safeEscape(item.snippet || '')}</p><p><small>Source: <a href="${safeEscape(item.url)}" target="_blank" rel="noopener noreferrer">${safeEscape(item.url)}</a></small></p>`;
        insertHtmlIntoEditor(html, item.title || 'Web Summary');
      });

      const linkBtn = document.createElement('button');
      linkBtn.type = 'button';
      linkBtn.className = 'btn btn-sm';
      linkBtn.textContent = 'Insert Link';
      linkBtn.addEventListener('click', () => {
        const html = `<a href="${safeEscape(item.url)}" target="_blank" rel="noopener noreferrer">${safeEscape(item.title || item.url)}</a>`;
        insertHtmlIntoEditor(html, item.title || 'Web Link');
      });

      actions.append(readBtn, sumBtn, linkBtn);
      card.append(top, urlLine, snip, actions);
      box.appendChild(card);
    });
  }

  /* =================== PAGE READER & CLIPPER =================== */
  function fileExtFromUrlOrMime(url, mime) {
    const cleanUrl = String(url || '').split('?')[0].split('#')[0].toLowerCase();
    const m = cleanUrl.match(/\.(pdf|docx|pptx|txt|md|png|jpe?g|webp|gif)$/);
    if (m) return m[1] === 'jpeg' ? 'jpg' : m[1];
    const ct = String(mime || '').toLowerCase();
    if (ct.includes('application/pdf')) return 'pdf';
    if (ct.includes('wordprocessingml')) return 'docx';
    if (ct.includes('presentationml')) return 'pptx';
    if (ct.includes('image/png')) return 'png';
    if (ct.includes('image/jpeg')) return 'jpg';
    if (ct.includes('image/webp')) return 'webp';
    if (ct.includes('image/gif')) return 'gif';
    if (ct.startsWith('text/plain')) return 'txt';
    if (ct.startsWith('text/markdown')) return 'md';
    return '';
  }

  function parseHtmlArticle(rawHtml, url) {
    const doc = new DOMParser().parseFromString(String(rawHtml || ''), 'text/html');
    const title = (doc.querySelector('title')?.textContent || doc.querySelector('h1')?.textContent || new URL(url).hostname).trim();
    doc.querySelectorAll('script,style,noscript,svg,nav,footer,aside,iframe,[role="navigation"],.advertisement,.ads').forEach(el => el.remove());

    const root = doc.querySelector('article,main,[role="main"]') || doc.body;
    const blocks = [];
    const sections = [];
    let activeSection = { title, items: [] };

    if (root) {
      const nodes = root.querySelectorAll('h1,h2,h3,p,ul,ol,blockquote,table');
      const seenNested = new Set();
      nodes.forEach(node => {
        if (seenNested.has(node)) return;
        node.querySelectorAll('h1,h2,h3,p,ul,ol,blockquote,table').forEach(c => seenNested.add(c));

        const tag = node.tagName.toUpperCase();
        const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
        if (!text) return;

        if (tag === 'H1' || tag === 'H2' || tag === 'H3') {
          if (activeSection.items.length) sections.push(activeSection);
          activeSection = { title: text, items: [] };
          blocks.push(`<${tag.toLowerCase()}>${safeEscape(text)}</${tag.toLowerCase()}>`);
        } else if (tag === 'UL' || tag === 'OL') {
          const lis = Array.from(node.querySelectorAll(':scope > li'))
            .map(li => (li.textContent || '').replace(/\s+/g, ' ').trim())
            .filter(Boolean)
            .slice(0, 15);
          if (lis.length) {
            blocks.push(`<${tag.toLowerCase()}>${lis.map(t => `<li>${safeEscape(t)}</li>`).join('')}</${tag.toLowerCase()}>`);
            lis.forEach(t => activeSection.items.push(t));
          }
        } else if (tag === 'TABLE') {
          const rows = Array.from(node.querySelectorAll('tr')).slice(0, 20).map(tr => {
            const cells = Array.from(tr.children).slice(0, 8).map(c => {
              const ct = c.tagName.toUpperCase() === 'TH' ? 'th' : 'td';
              return `<${ct}>${safeEscape((c.textContent || '').trim())}</${ct}>`;
            }).join('');
            return `<tr>${cells}</tr>`;
          }).join('');
          if (rows) blocks.push(`<table>${rows}</table>`);
        } else if (tag === 'BLOCKQUOTE') {
          blocks.push(`<blockquote>${safeEscape(text)}</blockquote>`);
          activeSection.items.push(text);
        } else {
          blocks.push(`<p>${safeEscape(text)}</p>`);
          activeSection.items.push(text);
        }
      });
    }

    if (activeSection.items.length || !sections.length) sections.push(activeSection);
    const bodyHtml = blocks.length
      ? blocks.slice(0, 120).join('')
      : `<p>${safeEscape((doc.body?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 6000) || 'No readable text extracted.')}</p>`;

    return {
      kind: 'html',
      title,
      url,
      html: `<h1>${safeEscape(title)}</h1>${bodyHtml}`,
      sections
    };
  }

  async function loadUrlIntoReader(rawUrl, recordHistory = true) {
    const url = normalizeHttpUrl(rawUrl);
    if (!url) return notify('Enter a valid http:// or https:// URL');

    currentUrl = url;
    if (recordHistory) pushBrowserHistory({ type: 'url', value: url });
    setModalTab('reader');
    syncHistoryButtons();

    const statusEl = $('wbReaderStatus');
    const bodyEl = $('wbReaderBody');
    const actEl = $('wbReaderActions');
    actEl.hidden = true;
    bodyEl.hidden = true;
    bodyEl.innerHTML = '';
    currentClip = null;
    statusEl.textContent = `Fetching ${url}...`;

    if ($('wbPreviewFrame')) $('wbPreviewFrame').src = url;

    if (activeFetchCtrl) {
      try { activeFetchCtrl.abort(); } catch (_) {}
    }
    activeFetchCtrl = new AbortController();
    const signal = activeFetchCtrl.signal;

    const mcpBase = getMcpBaseUrl();
    const allowCorsFallback = $('wbCorsFallbackChk') && $('wbCorsFallbackChk').checked;
    const parsedUrl = new URL(url);
    const parsedHost = parsedUrl.hostname;
    const isRelayDownload = /\/download\//i.test(parsedUrl.pathname);

    try {
      // 1. Optional MCP Proxy (/api/browse)
      if (mcpBase) {
        try {
          const mcpRes = await fetch(`${mcpBase}/api/browse?url=${encodeURIComponent(url)}`, { signal });
          if (mcpRes.ok) {
            const data = await mcpRes.json();
            const safeTitle = data.title || parsedHost;
            const htmlParts = [`<h1>${safeEscape(safeTitle)}</h1>`];
            if (data.description) htmlParts.push(`<p><em>${safeEscape(data.description)}</em></p>`);
            const paras = String(data.text || '').split(/\n{2,}/).map(s => s.trim()).filter(Boolean).slice(0, 80);
            paras.forEach(p => htmlParts.push(`<p>${safeEscape(p)}</p>`));
            currentClip = {
              kind: 'html',
              title: safeTitle,
              url: data.finalUrl || url,
              html: htmlParts.join(''),
              sections: [{ title: safeTitle, items: paras.slice(0, 20) }]
            };
            statusEl.textContent = `Loaded via MCP Proxy (${data.finalUrl || url})`;
            bodyEl.innerHTML = currentClip.html;
            bodyEl.hidden = false;
            actEl.hidden = false;
            return;
          }
        } catch (e) {
          if (e && e.name === 'AbortError') return;
        }
      }

      // 2. Direct fetch (or Wikipedia REST summary shortcut for wikipedia.org URLs)
      const wikiMatch = url.match(/^https?:\/\/([a-z-]+)\.wikipedia\.org\/wiki\/([^#?]+)/i);
      let directErr = null;
      let directHttpStatus = 0;
      try {
        const res = await fetch(url, { mode: 'cors', signal });
        if (!res.ok) {
          directHttpStatus = res.status;
          throw new Error(`HTTP ${res.status}`);
        }
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        const ext = fileExtFromUrlOrMime(url, ct);

        if (ext && !ct.includes('text/html')) {
          const blob = await res.blob();
          const fileName = decodeURIComponent(url.split('/').pop().split('?')[0] || `download.${ext}`);
          showFetchedFileCard(blob, fileName, ext, ct || blob.type, url);
          return;
        }

        const text = await res.text();
        currentClip = parseHtmlArticle(text, url);
        statusEl.textContent = `Loaded ${url}`;
        bodyEl.innerHTML = currentClip.html;
        bodyEl.hidden = false;
        actEl.hidden = false;
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        directErr = err;
      }

      if (isRelayDownload && (directHttpStatus === 404 || directHttpStatus === 410)) {
        if ($('wbPreviewFrame')) $('wbPreviewFrame').src = 'about:blank';
        statusEl.innerHTML = '';
        const msg = document.createElement('div');
        msg.className = 'wb-result-card';
        msg.innerHTML =
          `<strong>This temporary download link has expired or is no longer available (HTTP ${directHttpStatus}).</strong>` +
          `<div class="wb-note">Temporary QR &amp; document relay links expire automatically after their TTL or server restart. Ask the sender to generate a fresh QR code or share link.</div>`;
        statusEl.appendChild(msg);
        return;
      }

      // Wikipedia CORS-safe REST API fallback if direct /wiki/... blocked
      if (wikiMatch) {
        try {
          const lang = wikiMatch[1];
          const slug = wikiMatch[2];
          const sumRes = await fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${slug}`, { signal });
          if (sumRes.ok) {
            const sum = await sumRes.json();
            const title = sum.title || decodeURIComponent(slug).replace(/_/g, ' ');
            const extract = sum.extract || '';
            currentClip = {
              kind: 'html',
              title,
              url: sum.content_urls?.desktop?.page || url,
              html: `<h1>${safeEscape(title)}</h1>${sum.description ? `<p><em>${safeEscape(sum.description)}</em></p>` : ''}<p>${safeEscape(extract)}</p>`,
              sections: [{ title, items: extract ? [extract] : [] }]
            };
            statusEl.textContent = `Loaded Wikipedia summary (${currentClip.url})`;
            bodyEl.innerHTML = currentClip.html;
            bodyEl.hidden = false;
            actEl.hidden = false;
            return;
          }
        } catch (_) {}
      }

      // 3. Optional user-enabled CORS Reader fallback (public URLs only!)
      if (allowCorsFallback && !(isRelayDownload && directHttpStatus) && !isPrivateOrLocalHostname(parsedHost)) {
        const proxyRes = await fetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`, { signal });
        if (!proxyRes.ok) throw new Error(`CORS fallback returned HTTP ${proxyRes.status}`);
        const ct = (proxyRes.headers.get('content-type') || '').toLowerCase();
        const text = await proxyRes.text();
        currentClip = parseHtmlArticle(text, url);
        statusEl.textContent = `Loaded via CORS Reader fallback (${url})`;
        bodyEl.innerHTML = currentClip.html;
        bodyEl.hidden = false;
        actEl.hidden = false;
        return;
      }

      // Graceful failure notice with 1-click fallbacks
      statusEl.innerHTML = '';
      const msg = document.createElement('div');
      msg.className = 'wb-result-card';
      msg.innerHTML =
        `<strong>Unable to fetch directly (${safeEscape(directErr?.message || 'CORS restricted')})</strong>` +
        `<div class="wb-note">Most websites block cross-origin browser reads via CORS. You can enable the public CORS reader fallback, configure your local MCP proxy, open in a new tab, or switch to Live Preview.</div>`;
      const row = document.createElement('div');
      row.className = 'wb-result-actions';
      if (!isPrivateOrLocalHostname(parsedHost)) {
        const enableBtn = document.createElement('button');
        enableBtn.type = 'button';
        enableBtn.className = 'btn btn-sm btn-primary';
        enableBtn.textContent = 'Enable CORS Reader & Retry';
        enableBtn.addEventListener('click', () => {
          $('wbCorsFallbackChk').checked = true;
          writeStorage(CORS_OPT_STORE, '1');
          loadUrlIntoReader(url, false);
        });
        row.appendChild(enableBtn);
      }
      const prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'btn btn-sm';
      prevBtn.textContent = 'Try Live Preview';
      prevBtn.addEventListener('click', () => {
        setModalTab('preview');
        $('wbPreviewFrame').src = url;
      });
      row.appendChild(prevBtn);
      msg.appendChild(row);
      statusEl.appendChild(msg);
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      statusEl.textContent = `Failed to load page: ${err?.message || 'Unknown error'}`;
    }
  }

  function showFetchedFileCard(blob, fileName, ext, mimeType, url) {
    const statusEl = $('wbReaderStatus');
    const bodyEl = $('wbReaderBody');
    const fileObj = new File([blob], fileName, { type: mimeType || blob.type || 'application/octet-stream' });
    currentClip = { kind: 'file', file: fileObj, ext, url, title: fileName };

    statusEl.textContent = `Fetched ${ext.toUpperCase()} file from ${url}`;
    bodyEl.hidden = false;
    bodyEl.innerHTML = '';

    const card = document.createElement('div');
    card.className = 'wb-result-card';
    card.innerHTML = `<strong>${safeEscape(fileName)}</strong><div class="wb-note">Detected remote ${ext.toUpperCase()} file. Open it directly in Kaakitham Studio.</div>`;
    const acts = document.createElement('div');
    acts.className = 'wb-result-actions';

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'btn btn-sm btn-primary';
    openBtn.textContent = 'Open in Kaakitham';
    openBtn.addEventListener('click', () => {
      modalEl.classList.remove('open');
      if (typeof window.handleSingleOpen === 'function') window.handleSingleOpen(fileObj);
    });
    acts.appendChild(openBtn);

    if (['png', 'jpg', 'webp', 'gif'].includes(ext)) {
      const imgBtn = document.createElement('button');
      imgBtn.type = 'button';
      imgBtn.className = 'btn btn-sm';
      imgBtn.textContent = 'Insert Image into Active Page';
      imgBtn.addEventListener('click', () => {
        modalEl.classList.remove('open');
        if (typeof window.insertImageFile === 'function') window.insertImageFile(fileObj);
      });
      acts.appendChild(imgBtn);
    }
    card.appendChild(acts);
    bodyEl.appendChild(card);
  }

  /* =================== CLIPPING TO EDITOR =================== */
  function citationFooterHtml(url) {
    const d = new Date().toLocaleDateString();
    return `<hr><p style="font-size:12px;color:#64748b;">Clipped from <a href="${safeEscape(url)}" target="_blank" rel="noopener noreferrer">${safeEscape(url)}</a> · ${safeEscape(d)}</p>`;
  }

  async function importCurrentClipAsWord() {
    if (!currentClip || currentClip.kind !== 'html') return notify('Load an HTML page first');
    const fullHtml = currentClip.html + citationFooterHtml(currentClip.url);
    if (typeof flushAutosave === 'function') flushAutosave();
    currentDocId = typeof generateId === 'function' ? generateId() : `doc_${Date.now()}`;
    docMode = 'word';
    const nextPages = typeof window.paginateDocxHtml === 'function'
      ? await window.paginateDocxHtml(fullHtml, currentClip.title)
      : [{ html: fullHtml, isSlide: false, theme: 'clean', drawing: null, boxes: [] }];
    pages = Array.isArray(nextPages) && nextPages.length
      ? nextPages
      : [{ html: fullHtml, isSlide: false, theme: 'clean', drawing: null, boxes: [] }];
    activePageIndex = 0;
    if ($('docTitle')) $('docTitle').value = currentClip.title.slice(0, 60) || 'Web Clip';
    if (typeof setViewMode === 'function') setViewMode('editor');
    if (typeof setEditRibbon === 'function') setEditRibbon(true);
    if (typeof renderPages === 'function') renderPages();
    if (typeof autoFitOnNarrowViewport === 'function') autoFitOnNarrowViewport();
    if (typeof resetHistory === 'function') resetHistory();
    if (typeof scheduleAutosave === 'function') scheduleAutosave();
    modalEl.classList.remove('open');
    notify(`Imported "${currentClip.title}" as Word document`);
  }

  function importCurrentClipAsPpt() {
    if (!currentClip || currentClip.kind !== 'html') return notify('Load an HTML page first');
    const sections = Array.isArray(currentClip.sections) && currentClip.sections.length
      ? currentClip.sections
      : [{ title: currentClip.title, items: ['No section items extracted.'] }];

    const slides = [{
      html: `<h1>${safeEscape(currentClip.title)}</h1><p>Clipped from ${safeEscape(currentClip.url)}</p>`,
      isSlide: true,
      theme: 'clean',
      drawing: null,
      boxes: []
    }];

    sections.slice(0, 15).forEach(sec => {
      const items = (sec.items || []).slice(0, 6);
      const listHtml = items.length ? `<ul>${items.map(it => `<li>${safeEscape(it.slice(0, 220))}</li>`).join('')}</ul>` : '<p></p>';
      slides.push({
        html: `<h2>${safeEscape(sec.title || currentClip.title)}</h2>${listHtml}`,
        isSlide: true,
        theme: 'clean',
        drawing: null,
        boxes: []
      });
    });

    if (typeof flushAutosave === 'function') flushAutosave();
    currentDocId = typeof generateId === 'function' ? generateId() : `doc_${Date.now()}`;
    docMode = 'ppt';
    pages = slides;
    activePageIndex = 0;
    if ($('docTitle')) $('docTitle').value = currentClip.title.slice(0, 60) || 'Web Slides';
    if (typeof setViewMode === 'function') setViewMode('editor');
    if (typeof setEditRibbon === 'function') setEditRibbon(true);
    if (typeof renderPages === 'function') renderPages();
    if (typeof autoFitOnNarrowViewport === 'function') autoFitOnNarrowViewport();
    if (typeof resetHistory === 'function') resetHistory();
    if (typeof scheduleAutosave === 'function') scheduleAutosave();
    modalEl.classList.remove('open');
    notify(`Imported ${slides.length} slide(s) from "${currentClip.title}"`);
  }

  function insertHtmlIntoEditor(htmlSnippet, fallbackTitle) {
    if (!Array.isArray(pages) || pages.length === 0) {
      if (typeof flushAutosave === 'function') flushAutosave();
      currentDocId = typeof generateId === 'function' ? generateId() : `doc_${Date.now()}`;
      docMode = 'word';
      pages = [{ html: htmlSnippet, isSlide: false, theme: 'clean', drawing: null, boxes: [] }];
      activePageIndex = 0;
      if ($('docTitle')) $('docTitle').value = (fallbackTitle || 'Web Clip').slice(0, 60);
      if (typeof setViewMode === 'function') setViewMode('editor');
      if (typeof setEditRibbon === 'function') setEditRibbon(true);
      if (typeof renderPages === 'function') renderPages();
      if (typeof resetHistory === 'function') resetHistory();
      if (typeof scheduleAutosave === 'function') scheduleAutosave();
      modalEl.classList.remove('open');
      notify('Created Word document with clipped content');
      return;
    }

    if (typeof viewMode !== 'undefined' && viewMode !== 'editor' && typeof setViewMode === 'function') {
      setViewMode('editor');
    }
    const idx = typeof activePageIndex === 'number' ? activePageIndex : 0;
    const p = pages[idx];
    if (!p) return;
    if (typeof syncAllEditablesToState === 'function') syncAllEditablesToState();
    p.html = (p.html || '') + htmlSnippet;
    if (typeof renderPages === 'function') renderPages();
    if (typeof pushHistorySnapshot === 'function') pushHistorySnapshot();
    if (typeof scheduleAutosave === 'function') scheduleAutosave();
    modalEl.classList.remove('open');
    notify('Inserted web clip into active page');
  }

  function insertCurrentClipIntoPage() {
    if (!currentClip || currentClip.kind !== 'html') return notify('Load an HTML page first');
    insertHtmlIntoEditor(currentClip.html + citationFooterHtml(currentClip.url), currentClip.title);
  }

  /* =================== ENTRY POINTS & WIRING =================== */
  window.openKaakithamWebBrowser = function (initialUrlOrQuery) {
    if (typeof closeAllDrawers === 'function') closeAllDrawers();
    ensureModal();
    syncOnlinePill();
    modalEl.classList.add('open');

    const val = String(initialUrlOrQuery || '').trim();
    if (val) {
      $('wbQueryInput').value = val;
      handleBarSubmit(true);
    } else {
      $('wbQueryInput').focus();
    }
  };

  function mountUiHooks() {
    const side = $('rightSidebar');
    if (side && !$('webBrowserSidebarSection')) {
      const sec = document.createElement('div');
      sec.className = 'right-section';
      sec.id = 'webBrowserSidebarSection';
      sec.innerHTML =
        '<div class="sidebar-heading">Online Browser</div>' +
        '<div class="inspector-box">' +
        '  <button type="button" class="btn btn-sm btn-primary" style="justify-content:center;" id="webBrowseSidebarBtn">Online Browser &amp; Clipper</button>' +
        '</div>';
      const zoomSec = $('rightZoomSection') || side.lastElementChild;
      side.insertBefore(sec, zoomSec);
      $('webBrowseSidebarBtn').addEventListener('click', () => window.openKaakithamWebBrowser());
    }

    const insertPanel = $('mswPanelInsert');
    if (insertPanel && !$('ktWebBrowserRibbonBtn')) {
      const grp = document.createElement('div');
      grp.className = 'msw-control-group';
      grp.innerHTML = '<span class="msw-group-label">Web</span>';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tool-btn msw-action';
      btn.id = 'ktWebBrowserRibbonBtn';
      btn.title = 'Search & Clip Web Pages';
      btn.textContent = 'Web Browser';
      btn.addEventListener('mousedown', e => e.preventDefault());
      btn.addEventListener('click', () => window.openKaakithamWebBrowser());
      grp.appendChild(btn);
      insertPanel.appendChild(grp);
    }
  }

  const origPalette = window.buildPaletteCommands;
  if (typeof origPalette === 'function') {
    window.buildPaletteCommands = function () {
      origPalette.apply(this, arguments);
      if (Array.isArray(paletteItems) && !paletteItems.some(c => c && c.label === 'Online Browser / Search & Clip Web Page')) {
        paletteItems.push({
          label: 'Online Browser / Search & Clip Web Page',
          kbd: '',
          run: () => window.openKaakithamWebBrowser()
        });
      }
    };
  }

  window.addEventListener('online', syncOnlinePill);
  window.addEventListener('offline', syncOnlinePill);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountUiHooks);
  } else {
    mountUiHooks();
  }
})();
