/*!
 * Kaakitham Sheet Lite v1.0.0 — Offline CSV / TSV / Table Studio
 * Import CSV/TSV, inline edit, search/sort, live formulas (=SUM, =AVG, =COUNT, =MIN, =MAX),
 * and export to CSV, TSV, Markdown Table, or clean A4 PDF locally (0 B uploaded).
 * Built on KaakithamCore (v1.8.0).
 */
(function (global) {
  'use strict';

  if (global.KaakithamSheetLite && global.KaakithamSheetLite.__LOADED__) return;

  const state = {
    isOpen: false,
    title: 'Untitled_Sheet',
    headers: ['Item', 'Category', 'Qty', 'Unit Price', 'Total'],
    rows: [
      ['PCB Fabrication', 'Hardware', '5', '180', '900'],
      ['ESP32 DevKit', 'Hardware', '2', '420', '840'],
      ['Stepper Motor', 'Motion', '2', '310', '620'],
      ['A4 Bond Ream', 'Office', '1', '260', '260'],
      ['Total', 'Summary', '=SUM(C1:C4)', '=AVG(D1:D4)', '=SUM(E1:E4)']
    ],
    search: '',
    sortCol: -1,
    sortAsc: true
  };

  function getCore() {
    return global.KaakithamCore || null;
  }

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function colIndexToLetter(idx) {
    let s = '';
    let n = idx;
    while (n >= 0) {
      s = String.fromCharCode((n % 26) + 65) + s;
      n = Math.floor(n / 26) - 1;
    }
    return s;
  }

  function colLetterToIndex(letters) {
    let n = 0;
    const up = String(letters || '').toUpperCase();
    for (let i = 0; i < up.length; i++) {
      n = n * 26 + (up.charCodeAt(i) - 64);
    }
    return n - 1;
  }

  function evalFormula(raw, rows, depth) {
    const str = String(raw == null ? '' : raw).trim();
    if (!str.startsWith('=') || (depth || 0) > 4) return str;
    const m = str.match(/^=(SUM|AVG|AVERAGE|COUNT|MIN|MAX)\(\s*([A-Z]+)(\d+)\s*:\s*([A-Z]+)(\d+)\s*\)$/i);
    if (!m) return str;
    const fn = m[1].toUpperCase();
    const c1 = colLetterToIndex(m[2]);
    const r1 = Math.max(0, Number(m[3]) - 1);
    const c2 = colLetterToIndex(m[4]);
    const r2 = Math.min(rows.length - 1, Number(m[5]) - 1);
    const nums = [];
    let nonEmpty = 0;
    for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) {
      const row = rows[r];
      if (!row) continue;
      for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) {
        const val = row[c];
        if (val !== undefined && val !== null && String(val).trim() !== '') {
          nonEmpty++;
          const resolved = String(val).trim().startsWith('=')
            ? evalFormula(val, rows, (depth || 0) + 1)
            : val;
          const num = Number(String(resolved).replace(/,/g, ''));
          if (Number.isFinite(num)) nums.push(num);
        }
      }
    }
    if (fn === 'COUNT') return String(nonEmpty);
    if (!nums.length) return '0';
    let out = 0;
    if (fn === 'SUM') out = nums.reduce((a, b) => a + b, 0);
    else if (fn === 'AVG' || fn === 'AVERAGE') out = nums.reduce((a, b) => a + b, 0) / nums.length;
    else if (fn === 'MIN') out = Math.min.apply(null, nums);
    else if (fn === 'MAX') out = Math.max.apply(null, nums);
    return Number.isInteger(out) ? String(out) : out.toFixed(2);
  }

  function parseDelimited(text, delimiter) {
    const rows = [];
    let row = [];
    let cell = '';
    let inQuotes = false;
    const s = String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (inQuotes) {
        if (ch === '"' && s[i + 1] === '"') {
          cell += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cell += ch;
        }
      } else {
        if (ch === '"') inQuotes = true;
        else if (ch === delimiter) {
          row.push(cell);
          cell = '';
        } else if (ch === '\n') {
          row.push(cell);
          rows.push(row);
          row = [];
          cell = '';
        } else {
          cell += ch;
        }
      }
    }
    if (cell.length || row.length) {
      row.push(cell);
      rows.push(row);
    }
    return rows.filter((r) => r.some((v) => String(v).trim() !== ''));
  }

  function detectDelimiter(text) {
    const first = String(text || '').split(/\r?\n/, 1)[0] || '';
    const tabs = (first.match(/\t/g) || []).length;
    const commas = (first.match(/,/g) || []).length;
    return tabs > commas ? '\t' : ',';
  }

  function toDelimited(delimiter) {
    const esc = (v) => {
      const str = String(v == null ? '' : v);
      if (str.includes('"') || str.includes(delimiter) || str.includes('\n')) {
        return '"' + str.replace(/"/g, '""') + '"';
      }
      return str;
    };
    const lines = [state.headers.map(esc).join(delimiter)];
    state.rows.forEach((r) => {
      const resolved = state.headers.map((_, idx) => evalFormula(r[idx] || '', state.rows));
      lines.push(resolved.map(esc).join(delimiter));
    });
    return lines.join('\n');
  }

  function toMarkdown() {
    const escMd = (v) => String(v == null ? '' : v).replace(/\|/g, '\\|').replace(/\n/g, ' ');
    const head = '| ' + state.headers.map(escMd).join(' | ') + ' |';
    const sep = '| ' + state.headers.map(() => '---').join(' | ') + ' |';
    const body = state.rows.map((r) => {
      return '| ' + state.headers.map((_, idx) => escMd(evalFormula(r[idx] || '', state.rows))).join(' | ') + ' |';
    });
    return [head, sep].concat(body).join('\n');
  }

  function computeNumericStats() {
    const stats = [];
    for (let c = 0; c < state.headers.length; c++) {
      const nums = [];
      for (let r = 0; r < state.rows.length; r++) {
        const raw = state.rows[r][c];
        if (String(raw || '').trim().startsWith('=')) continue; // avoid double-counting summary rows
        const num = Number(String(raw || '').replace(/,/g, ''));
        if (String(raw || '').trim() !== '' && Number.isFinite(num)) nums.push(num);
      }
      if (nums.length >= 2) {
        const sum = nums.reduce((a, b) => a + b, 0);
        stats.push({
          col: state.headers[c],
          count: nums.length,
          sum: Number.isInteger(sum) ? sum : Number(sum.toFixed(2)),
          avg: Number((sum / nums.length).toFixed(2)),
          min: Math.min.apply(null, nums),
          max: Math.max.apply(null, nums)
        });
      }
    }
    return stats;
  }

  function downloadText(content, filename, mime) {
    const core = getCore();
    const blob = new Blob([content], { type: mime });
    if (core && typeof core.downloadFile === 'function') {
      core.downloadFile(blob, filename, mime);
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 800);
  }

  async function exportA4Pdf() {
    const st = document.getElementById('kkSheetStatus');
    const core = getCore();
    const lib = core && core.ensurePdfLib ? await core.ensurePdfLib() : global.PDFLib;
    if (!lib || !lib.PDFDocument) {
      if (st) st.textContent = 'pdf-lib not cached yet. Connect once to cache it, or export CSV/Markdown.';
      return;
    }
    try {
      const { PDFDocument, StandardFonts, rgb } = lib;
      const doc = await PDFDocument.create();
      doc.setTitle(state.title);
      doc.setProducer('Kaakitham Sheet Lite v1.0.0');
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const bold = await doc.embedFont(StandardFonts.HelveticaBold);

      const pageW = 841.89; // A4 Landscape for wide tables
      const pageH = 595.28;
      const margin = 34;
      const usableW = pageW - margin * 2;
      const colCount = Math.max(1, state.headers.length);
      const colW = usableW / colCount;
      const rowH = 22;

      let page = doc.addPage([pageW, pageH]);
      let y = pageH - margin;

      page.drawText(state.title, { x: margin, y: y - 14, size: 15, font: bold, color: rgb(0.06, 0.09, 0.16) });
      page.drawText(`${state.rows.length} rows · ${state.headers.length} columns · Exported offline`, {
        x: margin, y: y - 28, size: 8.5, font, color: rgb(0.39, 0.45, 0.55)
      });
      y -= 42;

      const drawHeaderRow = () => {
        page.drawRectangle({ x: margin, y: y - rowH, width: usableW, height: rowH, color: rgb(0.06, 0.46, 0.43) });
        state.headers.forEach((h, i) => {
          const txt = String(h || '').slice(0, Math.max(6, Math.floor(colW / 5.6)));
          page.drawText(txt, { x: margin + i * colW + 6, y: y - 14.5, size: 8.5, font: bold, color: rgb(1, 1, 1) });
        });
        y -= rowH;
      };

      drawHeaderRow();
      state.rows.forEach((r, rIdx) => {
        if (y - rowH < margin + 16) {
          page = doc.addPage([pageW, pageH]);
          y = pageH - margin;
          drawHeaderRow();
        }
        if (rIdx % 2 === 1) {
          page.drawRectangle({ x: margin, y: y - rowH, width: usableW, height: rowH, color: rgb(0.95, 0.97, 0.97) });
        }
        page.drawLine({
          start: { x: margin, y: y - rowH },
          end: { x: margin + usableW, y: y - rowH },
          thickness: 0.5,
          color: rgb(0.82, 0.86, 0.9)
        });
        state.headers.forEach((_, cIdx) => {
          const val = evalFormula(r[cIdx] || '', state.rows);
          const txt = String(val).slice(0, Math.max(6, Math.floor(colW / 5.2)));
          const isFormula = String(r[cIdx] || '').trim().startsWith('=');
          page.drawText(txt, {
            x: margin + cIdx * colW + 6,
            y: y - 14.5,
            size: 8.2,
            font: isFormula ? bold : font,
            color: rgb(0.08, 0.12, 0.2)
          });
        });
        y -= rowH;
      });

      const bytes = await doc.save();
      const fname = (state.title || 'Sheet').replace(/[^\w\-]+/g, '_') + '_A4.pdf';
      if (core && core.downloadFile) core.downloadFile(bytes, fname, 'application/pdf');
      else downloadText(new Blob([bytes]), fname, 'application/pdf');
      if (st) st.textContent = `Exported ${fname} (${Math.round(bytes.byteLength / 1024)} KB) locally!`;
    } catch (err) {
      if (st) st.textContent = 'PDF export error: ' + (err.message || err);
    }
  }

  function injectStyles() {
    if (document.getElementById('kk-sheet-style')) return;
    const style = document.createElement('style');
    style.id = 'kk-sheet-style';
    style.textContent = `
      #kk-sheet-backdrop {
        position: fixed; inset: 0; z-index: 100068;
        background: rgba(15, 23, 42, 0.64); backdrop-filter: blur(10px);
        display: none; align-items: center; justify-content: center; padding: 16px;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      }
      #kk-sheet-backdrop.open { display: flex; }
      .kk-sheet-modal {
        width: min(1140px, 97vw); height: min(820px, 93vh);
        background: #ffffff; color: #0f172a; border-radius: 18px;
        box-shadow: 0 28px 80px rgba(15,23,42,0.35), 0 0 0 1px rgba(148,163,184,0.22);
        display: flex; flex-direction: column; overflow: hidden;
      }
      body.dark .kk-sheet-modal, html.dark .kk-sheet-modal { background: #0f172a; color: #f1f5f9; }
      .kk-sheet-hdr {
        display: flex; align-items: center; justify-content: space-between; gap: 12px;
        padding: 13px 18px; border-bottom: 1px solid rgba(148,163,184,0.22);
        background: linear-gradient(135deg, rgba(13,148,136,0.09), rgba(16,185,129,0.05));
      }
      .kk-sheet-hdr-left { display: flex; align-items: center; gap: 11px; }
      .kk-sheet-logo {
        width: 36px; height: 36px; border-radius: 10px;
        background: linear-gradient(135deg, #0d9488, #059669); color: #fff;
        display: grid; place-items: center; font-size: 18px;
      }
      .kk-sheet-hdr h2 { margin: 0; font-size: 15.5px; font-weight: 700; }
      .kk-sheet-hdr p { margin: 2px 0 0; font-size: 11.5px; color: #64748b; }
      .kk-sheet-close {
        width: 34px; height: 34px; border-radius: 9px;
        border: 1px solid rgba(148,163,184,0.3); background: transparent; color: inherit; font-size: 18px; cursor: pointer;
      }
      .kk-sheet-bar {
        display: flex; align-items: center; gap: 7px; flex-wrap: wrap;
        padding: 10px 18px; border-bottom: 1px solid rgba(148,163,184,0.18);
        background: rgba(248,250,252,0.75);
      }
      body.dark .kk-sheet-bar, html.dark .kk-sheet-bar { background: rgba(15,23,42,0.6); }
      .kk-sheet-inp {
        padding: 6px 9px; border-radius: 8px; border: 1px solid rgba(148,163,184,0.35);
        background: #fff; color: #0f172a; font-size: 12px; font-family: inherit;
      }
      body.dark .kk-sheet-inp, html.dark .kk-sheet-inp { background: #1e293b; color: #f1f5f9; }
      .kk-sheet-btn {
        padding: 6px 10px; border-radius: 8px; border: 1px solid rgba(13,148,136,0.32);
        background: #fff; color: #0f766e; font-size: 11.5px; font-weight: 600; cursor: pointer;
      }
      body.dark .kk-sheet-btn, html.dark .kk-sheet-btn { background: #1e293b; color: #5eead4; }
      .kk-sheet-btn:hover { background: #0d9488; color: #fff; }
      .kk-sheet-btn-pri {
        background: linear-gradient(135deg, #0d9488, #059669); color: #fff; border: none;
      }
      .kk-sheet-wrap { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 12px 18px; }
      .kk-sheet-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
      .kk-sheet-table th {
        position: sticky; top: 0; z-index: 2;
        background: #f1f5f9; color: #0f172a; font-weight: 700; text-align: left;
        padding: 7px 9px; border: 1px solid rgba(148,163,184,0.3); cursor: pointer; user-select: none; white-space: nowrap;
      }
      body.dark .kk-sheet-table th, html.dark .kk-sheet-table th { background: #1e293b; color: #f1f5f9; }
      .kk-sheet-table th.kk-sheet-rn { width: 34px; text-align: center; cursor: default; color: #64748b; }
      .kk-sheet-table td { border: 1px solid rgba(148,163,184,0.24); padding: 0; }
      .kk-sheet-table td.kk-sheet-rn {
        background: #f8fafc; color: #64748b; text-align: center; font-size: 11px; padding: 4px; user-select: none;
      }
      body.dark .kk-sheet-table td.kk-sheet-rn, html.dark .kk-sheet-table td.kk-sheet-rn { background: #0f172a; }
      .kk-sheet-cell {
        width: 100%; box-sizing: border-box; border: none; background: transparent; color: inherit;
        padding: 7px 9px; font-size: 12.5px; font-family: inherit; outline: none;
      }
      .kk-sheet-cell:focus { background: rgba(13,148,136,0.1); box-shadow: inset 0 0 0 2px #0d9488; }
      .kk-sheet-cell.is-formula { font-weight: 700; color: #0f766e; }
      body.dark .kk-sheet-cell.is-formula, html.dark .kk-sheet-cell.is-formula { color: #5eead4; }
      .kk-sheet-stats {
        display: flex; gap: 8px; flex-wrap: wrap; padding: 8px 18px;
        border-top: 1px solid rgba(148,163,184,0.18); background: rgba(13,148,136,0.05); font-size: 11.5px;
      }
      .kk-sheet-chip {
        padding: 3px 8px; border-radius: 999px; background: rgba(13,148,136,0.12); color: #0f766e; font-weight: 600;
      }
      body.dark .kk-sheet-chip, html.dark .kk-sheet-chip { color: #5eead4; }
      .kk-sheet-ftr {
        padding: 10px 18px; border-top: 1px solid rgba(148,163,184,0.22);
        display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
      }
      @media (max-width: 820px) {
        .kk-sheet-hdr p { display: none; }
        .kk-sheet-wrap { padding: 8px; }
      }
    `;
    document.head.appendChild(style);
  }

  function ensureModal() {
    injectStyles();
    let el = document.getElementById('kk-sheet-backdrop');
    if (el) return el;

    el = document.createElement('div');
    el.id = 'kk-sheet-backdrop';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'Kaakitham Sheet Lite');

    el.innerHTML = `
      <div class="kk-sheet-modal">
        <div class="kk-sheet-hdr">
          <div class="kk-sheet-hdr-left">
            <div class="kk-sheet-logo">&#x1F4CA;</div>
            <div>
              <h2>Kaakitham Sheet Lite</h2>
              <p>Offline CSV / TSV Table Studio &middot; Formulas (=SUM, =AVG, =COUNT, =MIN, =MAX) &middot; 0 B Uploaded</p>
            </div>
          </div>
          <button type="button" class="kk-sheet-close" id="kkSheetClose">&times;</button>
        </div>
        <div class="kk-sheet-bar">
          <input type="text" class="kk-sheet-inp" id="kkSheetTitle" value="${escHtml(state.title)}" placeholder="Sheet title" style="width:155px;" />
          <input type="search" class="kk-sheet-inp" id="kkSheetSearch" placeholder="Filter rows..." style="width:155px;" />
          <button type="button" class="kk-sheet-btn" id="kkSheetImportBtn">+ Import CSV/TSV</button>
          <input type="file" id="kkSheetFileInput" accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values" style="display:none;" />
          <button type="button" class="kk-sheet-btn" id="kkSheetAddRow">+ Row</button>
          <button type="button" class="kk-sheet-btn" id="kkSheetAddCol">+ Col</button>
          <button type="button" class="kk-sheet-btn" id="kkSheetClear">Clear</button>
          <button type="button" class="kk-sheet-btn" id="kkSheetDemo">Demo Data</button>
        </div>
        <div class="kk-sheet-wrap" id="kkSheetWrap"></div>
        <div class="kk-sheet-stats" id="kkSheetStats"></div>
        <div class="kk-sheet-ftr">
          <span id="kkSheetStatus" style="font-size:12px;color:#64748b;font-weight:600;">Ready. Use =SUM(C1:C4), =AVG(), =COUNT(), =MIN(), =MAX() inside any cell.</span>
          <div style="display:flex;gap:7px;flex-wrap:wrap;">
            <button type="button" class="kk-sheet-btn" id="kkSheetExpCsv">Export CSV</button>
            <button type="button" class="kk-sheet-btn" id="kkSheetExpTsv">Export TSV</button>
            <button type="button" class="kk-sheet-btn" id="kkSheetExpMd">Copy Markdown</button>
            <button type="button" class="kk-sheet-btn kk-sheet-btn-pri" id="kkSheetExpPdf">Export A4 PDF</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(el);
    bindEvents(el);
    render();
    return el;
  }

  function render() {
    const wrap = document.getElementById('kkSheetWrap');
    const statsEl = document.getElementById('kkSheetStats');
    if (!wrap) return;

    const q = state.search.trim().toLowerCase();
    const visible = state.rows
      .map((row, origIdx) => ({ row, origIdx }))
      .filter(({ row }) => !q || row.some((c) => String(c || '').toLowerCase().includes(q)));

    const thead = '<thead><tr><th class="kk-sheet-rn">#</th>' +
      state.headers.map((h, i) => {
        const arrow = state.sortCol === i ? (state.sortAsc ? ' ▲' : ' ▼') : '';
        return `<th data-sort-col="${i}" title="Click to sort">${colIndexToLetter(i)} · ${escHtml(h)}${arrow}</th>`;
      }).join('') + '</tr></thead>';

    const tbody = '<tbody>' + visible.map(({ row, origIdx }) => {
      const cells = state.headers.map((_, cIdx) => {
        const raw = row[cIdx] == null ? '' : String(row[cIdx]);
        const isFormula = raw.trim().startsWith('=');
        const display = isFormula ? evalFormula(raw, state.rows) : raw;
        return `<td><input type="text" class="kk-sheet-cell ${isFormula ? 'is-formula' : ''}" data-r="${origIdx}" data-c="${cIdx}" value="${escHtml(display)}" data-raw="${escHtml(raw)}" title="${isFormula ? escHtml(raw) : ''}" /></td>`;
      }).join('');
      return `<tr><td class="kk-sheet-rn">${origIdx + 1}</td>${cells}</tr>`;
    }).join('') + '</tbody>';

    wrap.innerHTML = `<table class="kk-sheet-table">${thead}${tbody}</table>`;

    if (statsEl) {
      const stats = computeNumericStats();
      statsEl.innerHTML = stats.length
        ? stats.map((s) => `<span class="kk-sheet-chip">${escHtml(s.col)}: SUM ${s.sum} · AVG ${s.avg} · MIN ${s.min} · MAX ${s.max} (${s.count})</span>`).join('')
        : `<span style="color:#64748b;">${state.rows.length} rows · ${state.headers.length} columns</span>`;
    }
  }

  function sortByCol(colIdx) {
    if (state.sortCol === colIdx) state.sortAsc = !state.sortAsc;
    else { state.sortCol = colIdx; state.sortAsc = true; }
    const dir = state.sortAsc ? 1 : -1;
    state.rows.sort((a, b) => {
      const av = String(evalFormula(a[colIdx] || '', state.rows));
      const bv = String(evalFormula(b[colIdx] || '', state.rows));
      const an = Number(av.replace(/,/g, ''));
      const bn = Number(bv.replace(/,/g, ''));
      if (av !== '' && bv !== '' && Number.isFinite(an) && Number.isFinite(bn)) return (an - bn) * dir;
      return av.localeCompare(bv) * dir;
    });
    render();
  }

  function importText(text, filename) {
    const delim = detectDelimiter(text);
    const parsed = parseDelimited(text, delim);
    if (!parsed.length) return false;
    state.headers = parsed[0];
    state.rows = parsed.slice(1).map((r) => state.headers.map((_, i) => r[i] == null ? '' : r[i]));
    if (filename) {
      state.title = filename.replace(/\.(csv|tsv|txt)$/i, '');
      const t = document.getElementById('kkSheetTitle');
      if (t) t.value = state.title;
    }
    state.sortCol = -1;
    render();
    const st = document.getElementById('kkSheetStatus');
    if (st) st.textContent = `Imported ${state.rows.length} rows × ${state.headers.length} columns (${delim === '\t' ? 'TSV' : 'CSV'}).`;
    return true;
  }

  function bindEvents(el) {
    el.addEventListener('click', (e) => { if (e.target === el) closeModal(); });
    document.getElementById('kkSheetClose').addEventListener('click', closeModal);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && state.isOpen) closeModal(); });

    document.getElementById('kkSheetTitle').addEventListener('input', (e) => {
      state.title = e.target.value.trim() || 'Untitled_Sheet';
    });
    document.getElementById('kkSheetSearch').addEventListener('input', (e) => {
      state.search = e.target.value;
      render();
    });

    const inp = document.getElementById('kkSheetFileInput');
    document.getElementById('kkSheetImportBtn').addEventListener('click', () => inp.click());
    inp.addEventListener('change', async () => {
      const f = inp.files && inp.files[0];
      if (!f) return;
      const text = await f.text();
      importText(text, f.name);
      inp.value = '';
    });

    document.getElementById('kkSheetAddRow').addEventListener('click', () => {
      state.rows.push(state.headers.map(() => ''));
      render();
    });
    document.getElementById('kkSheetAddCol').addEventListener('click', () => {
      state.headers.push('Col ' + (state.headers.length + 1));
      state.rows.forEach((r) => r.push(''));
      render();
    });
    document.getElementById('kkSheetClear').addEventListener('click', () => {
      state.rows = [state.headers.map(() => '')];
      render();
    });
    document.getElementById('kkSheetDemo').addEventListener('click', () => {
      state.title = 'Build_Budget_Demo';
      state.headers = ['Item', 'Category', 'Qty', 'Unit Price', 'Total'];
      state.rows = [
        ['PCB Fabrication', 'Hardware', '5', '180', '900'],
        ['ESP32 DevKit', 'Hardware', '2', '420', '840'],
        ['Stepper Motor', 'Motion', '2', '310', '620'],
        ['A4 Bond Ream', 'Office', '1', '260', '260'],
        ['Total', 'Summary', '=SUM(C1:C4)', '=AVG(D1:D4)', '=SUM(E1:E4)']
      ];
      document.getElementById('kkSheetTitle').value = state.title;
      render();
    });

    const wrap = document.getElementById('kkSheetWrap');
    wrap.addEventListener('click', (e) => {
      const th = e.target.closest('th[data-sort-col]');
      if (th) sortByCol(Number(th.getAttribute('data-sort-col')));
    });
    wrap.addEventListener('focusin', (e) => {
      const cell = e.target.closest('.kk-sheet-cell');
      if (cell) {
        const raw = cell.getAttribute('data-raw') || '';
        if (raw.startsWith('=')) cell.value = raw;
      }
    });
    wrap.addEventListener('focusout', (e) => {
      const cell = e.target.closest('.kk-sheet-cell');
      if (!cell) return;
      const r = Number(cell.getAttribute('data-r'));
      const c = Number(cell.getAttribute('data-c'));
      if (state.rows[r]) {
        state.rows[r][c] = cell.value;
        render();
      }
    });

    document.getElementById('kkSheetExpCsv').addEventListener('click', () => {
      downloadText(toDelimited(','), (state.title || 'Sheet') + '.csv', 'text/csv;charset=utf-8');
    });
    document.getElementById('kkSheetExpTsv').addEventListener('click', () => {
      downloadText(toDelimited('\t'), (state.title || 'Sheet') + '.tsv', 'text/tab-separated-values;charset=utf-8');
    });
    document.getElementById('kkSheetExpMd').addEventListener('click', async () => {
      const md = toMarkdown();
      const st = document.getElementById('kkSheetStatus');
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(md);
          if (st) st.textContent = 'Copied Markdown table to clipboard!';
          return;
        }
      } catch (_) {}
      downloadText(md, (state.title || 'Sheet') + '.md', 'text/markdown;charset=utf-8');
    });
    document.getElementById('kkSheetExpPdf').addEventListener('click', exportA4Pdf);
  }

  function openModal(initialCsv) {
    const el = ensureModal();
    state.isOpen = true;
    el.classList.add('open');
    if (typeof initialCsv === 'string' && initialCsv.trim()) importText(initialCsv);
    else render();
  }

  function closeModal() {
    const el = document.getElementById('kk-sheet-backdrop');
    if (el) el.classList.remove('open');
    state.isOpen = false;
  }

  global.KaakithamSheetLite = {
    __LOADED__: true,
    version: '1.0.0',
    open: openModal,
    close: closeModal,
    evalFormula,
    parseDelimited,
    toMarkdown,
    toCsv: () => toDelimited(','),
    importText
  };

  if (global.KaakithamCore && typeof global.KaakithamCore.registerTool === 'function') {
    global.KaakithamCore.registerTool('sheet-lite', {
      label: 'Kaakitham Sheet Lite (CSV/TSV Table Studio)',
      group: 'Spreadsheets',
      open: openModal
    });
  }
})(window);
