/* Kaakitham add-on: Print, Reverse pages, Split to ZIP, Encrypt PDF.
   Load AFTER your main script, just before the closing body tag:
   <script src="kaakitham-addon.js"></script> */
(function () {
  const $ = id => document.getElementById(id);
  const raf2 = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const base = () => ($('docTitle').value || 'Kaakitham').trim();

  function need() {
    if (!pages.length) { showToast('Create or open a document first'); return false; }
    return true;
  }

  function normRot(deg) {
    const n = Number(deg) || 0;
    return ((n % 360) + 360) % 360;
  }

  function rotateCanvas(src, deg) {
    const rot = normRot(deg);
    if (!rot) return src;
    const swap = rot === 90 || rot === 270;
    const out = document.createElement('canvas');
    out.width = swap ? src.height : src.width;
    out.height = swap ? src.width : src.height;
    const ctx = out.getContext('2d');
    ctx.translate(out.width / 2, out.height / 2);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.drawImage(src, -src.width / 2, -src.height / 2);
    return out;
  }

  /* Render chosen pages to canvases (same capture method as Export PDF) */
  async function capture(indices, scale) {
    clearFindMarks();
    if (viewMode !== 'editor') { setViewMode('editor'); renderPages(); }
    if (typeof syncAllEditablesToState === 'function') syncAllEditablesToState();

    const viewport = $('pagesViewport');
    const wrap = $('pagesWrapper');
    const wasWebLayout = document.body.classList.contains('msw-web-layout');
    if (wasWebLayout) document.body.classList.remove('msw-web-layout');
    document.body.classList.add('kaakitham-capturing', 'kaakitham-forms-capturing');

    wrap.style.transform = 'scale(1)';
    wrap.style.width = '';
    if (viewport) {
      viewport.style.width = '';
      viewport.style.height = '';
    }

    const act = document.querySelector('#pagesWrapper .doc-page.active-page');
    if (act) act.classList.remove('active-page');

    const editors = Array.from(document.querySelectorAll('#pagesWrapper .page-editable'));
    const originalHtml = editors.map(ed => ed.innerHTML);
    if (typeof window.normalizeKaakithamTrackedHtml === 'function') {
      editors.forEach(ed => {
        ed.innerHTML = window.normalizeKaakithamTrackedHtml(ed.innerHTML);
      });
    }

    const els = Array.from(document.querySelectorAll('#pagesWrapper .doc-page'));
    const savedCardStyles = els.map((card, idx) => {
      const prev = {
        transform: card.style.transform,
        margin: card.style.margin,
        width: card.style.width,
        height: card.style.height,
        minHeight: card.style.minHeight
      };
      const pageObj = pages[idx];
      if (pageObj) {
        const dims = typeof window.getKaakithamPageDimensions === 'function'
          ? window.getKaakithamPageDimensions(pageObj)
          : (pageObj.isSlide ? { width: 960, height: 540 } : { width: 794, height: 1123 });
        card.style.transform = '';
        card.style.margin = '';
        card.style.width = dims.width + 'px';
        card.style.height = dims.height + 'px';
        card.style.minHeight = dims.height + 'px';
      }
      return prev;
    });

    await raf2();
    const out = [];
    try {
      for (const i of indices) {
        if (!els[i]) continue;
        const pageObj = pages[i] || {};
        const isSlide = !!pageObj.isSlide;
        const rot = normRot(pageObj.rotation);
        const raw = await html2canvas(els[i], {
          scale,
          useCORS: true,
          logging: false,
          scrollX: 0,
          scrollY: 0,
          backgroundColor: isSlide ? null : '#ffffff'
        });
        if (raw && raw.width > 0 && raw.height > 0) {
          const c = rot ? rotateCanvas(raw, rot) : raw;
          out.push({ c, slide: isSlide, pageObj, rotation: rot });
        }
      }
    } finally {
      editors.forEach((ed, idx) => { if (ed.isConnected) ed.innerHTML = originalHtml[idx]; });
      els.forEach((card, idx) => {
        const prev = savedCardStyles[idx];
        if (!prev) return;
        card.style.transform = prev.transform;
        card.style.margin = prev.margin;
        card.style.width = prev.width;
        card.style.height = prev.height;
        card.style.minHeight = prev.minHeight;
      });
      document.body.classList.remove('kaakitham-capturing', 'kaakitham-forms-capturing');
      if (wasWebLayout) document.body.classList.add('msw-web-layout');
      applyZoomLayout();
      if (act) act.classList.add('active-page');
    }
    return out;
  }

  /* Build a jsPDF from captured pages; opts can carry encryption */
  function buildPdf(items, opts) {
    if (!items || !items.length) throw new Error('No pages captured for PDF');
    const { jsPDF } = window.jspdf;
    let pdf = null;
    items.forEach(it => {
      const swap = it.rotation === 90 || it.rotation === 270;
      const fallback = {
        orientation: it.slide ? (swap ? 'p' : 'l') : (swap ? 'l' : 'p'),
        format: it.slide ? (swap ? [540, 960] : [960, 540]) : 'a4'
      };
      const pdfOpts = typeof window.getKaakithamPdfOptions === 'function'
        ? window.getKaakithamPdfOptions(it.pageObj, it.rotation)
        : fallback;
      const orient = pdfOpts.orientation;
      const format = pdfOpts.format;
      if (!pdf) pdf = new jsPDF(Object.assign({ orientation: orient, unit: 'pt', format }, opts || {}));
      else pdf.addPage(format, orient);
      const w = pdf.internal.pageSize.getWidth(), h = pdf.internal.pageSize.getHeight();
      const r = Math.min(w / it.c.width, h / it.c.height);
      const dw = Math.max(1, +(it.c.width * r).toFixed(2));
      const dh = Math.max(1, +(it.c.height * r).toFixed(2));
      const x = Math.max(0, +((w - dw) / 2).toFixed(2));
      const y = Math.max(0, +((h - dh) / 2).toFixed(2));
      pdf.addImage(it.c.toDataURL('image/jpeg', 0.9), 'JPEG', x, y, dw, dh);
    });
    return pdf;
  }

  /* 1. PRINT */
  async function printDoc() {
    if (!need()) return;
    if (typeof closeAllDrawers === 'function') closeAllDrawers();
    showToast('Preparing print preview...');
    try {
      const items = await capture(pages.map((_, i) => i), 1.5);
      if (!items.length) throw new Error('Nothing to print');
      let a = $('printArea');
      if (!a) { a = document.createElement('div'); a.id = 'printArea'; document.body.appendChild(a); }
      a.innerHTML = items.map(i => '<img alt="" src="' + i.c.toDataURL('image/jpeg', 0.9) + '">').join('');
      window.print();
    } catch (e) {
      console.error(e);
      showToast('Print preview failed');
    }
  }
  window.addEventListener('afterprint', () => { const a = $('printArea'); if (a) a.innerHTML = ''; });

  /* 2. REVERSE PAGES */
  function reversePages() {
    if (!need()) return;
    if (pages.length < 2) return showToast('Need at least two pages to reverse');
    pages.reverse();
    activePageIndex = pages.length - 1 - activePageIndex;
    renderPages();
    pushHistorySnapshot();
    scheduleAutosave();
    showToast('Page order reversed');
  }

  /* 3. SPLIT EVERY PAGE INTO ITS OWN PDF (downloaded as one ZIP) */
  async function splitToZip() {
    if (!need()) return;
    showToast('Splitting pages...');
    try {
      const items = await capture(pages.map((_, i) => i), 1.5);
      const zip = new JSZip();
      const pad = String(items.length).length;
      items.forEach((it, i) => {
        zip.file(base() + '_page_' + String(i + 1).padStart(pad, '0') + '.pdf', buildPdf([it]).output('blob'));
      });
      const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
      triggerBlobDownload(blob, base() + '_split.zip');
      showToast('Split into ' + items.length + ' PDFs (ZIP)');
    } catch (e) { console.error(e); showToast('Split failed'); }
  }

  /* 4. ENCRYPT PDF */
  function ensureEncryptModal() {
    if ($('encModal')) return;
    const m = document.createElement('div');
    m.className = 'modal-backdrop';
    m.id = 'encModal';
    m.innerHTML =
      '<div class="modal-card">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;"><strong>Encrypt PDF</strong>' +
      '<button class="tool-btn" id="encClose" aria-label="Close">✕</button></div>' +
      '<label style="font-size:.78rem;font-weight:600;">Open password (needed to view)</label>' +
      '<input type="password" class="input-sm" id="encOpen" placeholder="Leave empty for no open password" style="width:100%;">' +
      '<label style="font-size:.78rem;font-weight:600;">Permission password (needed to change restrictions)</label>' +
      '<input type="password" class="input-sm" id="encOwner" placeholder="Optional" style="width:100%;">' +
      '<label style="font-size:.78rem;display:flex;gap:8px;align-items:center;"><input type="checkbox" id="encPrint"> Allow printing</label>' +
      '<label style="font-size:.78rem;display:flex;gap:8px;align-items:center;"><input type="checkbox" id="encCopy"> Allow copying text and images</label>' +
      '<label style="font-size:.78rem;display:flex;gap:8px;align-items:center;"><input type="checkbox" id="encEdit"> Allow editing</label>' +
      '<div style="display:flex;justify-content:flex-end;gap:8px;">' +
      '<button class="btn" id="encCancel">Cancel</button><button class="btn btn-primary" id="encApply">Encrypt and download</button></div></div>';
    document.body.appendChild(m);
    const close = () => m.classList.remove('open');
    $('encClose').onclick = close;
    $('encCancel').onclick = close;
    m.addEventListener('click', e => { if (e.target === m) close(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && m.classList.contains('open')) close(); });
    $('encApply').onclick = async () => {
      const userPw = $('encOpen').value;
      const rawOwner = $('encOwner').value;
      const ownerPw = rawOwner || (userPw ? userPw + '_owner' : 'owner_' + Date.now());
      const perms = [];
      if ($('encPrint').checked) perms.push('print');
      if ($('encCopy').checked) perms.push('copy');
      if ($('encEdit').checked) perms.push('modify', 'annot-forms');
      const hasRestriction = perms.length < 3;
      if (!userPw && !rawOwner && !hasRestriction) return showToast('Set a password or uncheck a permission to restrict');
      close();
      showToast('Encrypting PDF...');
      try {
        const items = await capture(pages.map((_, i) => i), 1.5);
        const pdf = buildPdf(items, { encryption: { userPassword: userPw, ownerPassword: ownerPw, userPermissions: perms } });
        pdf.save(base() + '_encrypted.pdf');
        showToast('Encrypted PDF exported');
      } catch (e) { console.error(e); showToast('Encryption failed'); }
    };
  }
  function openEncrypt() {
    if (!need()) return;
    ensureEncryptModal();
    ['encOpen', 'encOwner'].forEach(id => { $(id).value = ''; });
    $('encModal').classList.add('open');
    $('encOpen').focus();
  }
  window.kaakithamPrintDocument = printDoc;
  window.kaakithamOpenEncrypt = openEncrypt;

  /* UI: new section in the right sidebar */
  const css = document.createElement('style');
  css.textContent =
    '#printArea{display:none}' +
    '@media print{body{height:auto!important;overflow:visible!important;display:block!important}' +
    'body>*:not(#printArea){display:none!important}' +
    '#printArea{display:block!important}' +
    '#printArea img{display:block;width:100%;page-break-after:always;break-after:page}}';
  document.head.appendChild(css);

  const side = $('rightSidebar');
  if (side) {
    const sec = document.createElement('div');
    sec.className = 'right-section';
    sec.innerHTML =
      '<div class="sidebar-heading">Organize & Protect</div>' +
      '<div class="inspector-box">' +
      '<button class="btn btn-sm" style="justify-content:center;" id="aoPrint">Print document</button>' +
      '<button class="btn btn-sm" style="justify-content:center;" id="aoReverse">Reverse page order</button>' +
      '<button class="btn btn-sm" style="justify-content:center;" id="aoSplit">Split into PDFs (ZIP)</button>' +
      '<button class="btn btn-sm btn-pdf" style="justify-content:center;" id="aoEncrypt">Encrypt PDF…</button>' +
      '</div>';
    side.insertBefore(sec, side.lastElementChild);
    $('aoPrint').onclick = printDoc;
    $('aoReverse').onclick = reversePages;
    $('aoSplit').onclick = splitToZip;
    $('aoEncrypt').onclick = openEncrypt;
  }

  /* Command palette entries (Ctrl+K) */
  const origPalette = window.buildPaletteCommands;
  window.buildPaletteCommands = function () {
    if (typeof origPalette === 'function') {
      origPalette.apply(this, arguments);
    }
    if (typeof paletteItems === 'undefined' || !Array.isArray(paletteItems)) return;
    const entries = [
      { label: 'Print document', kbd: '', run: printDoc },
      { label: 'Reverse page order', kbd: '', run: reversePages },
      { label: 'Split into single-page PDFs (ZIP)', kbd: '', run: splitToZip },
      { label: 'Encrypt PDF with password', kbd: '', run: openEncrypt }
    ];
    entries.forEach(entry => {
      if (!paletteItems.some(item => item && item.label === entry.label)) {
        paletteItems.push(entry);
      }
    });
  };
})();