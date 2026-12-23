(() => {
  if (window.__ktDeckDoctorLoaded) return;
  window.__ktDeckDoctorLoaded = true;

  const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
  const escHtml = s => String(s || '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));

  function parseRgb(str) {
    const m = String(str || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
    if (!m) return null;
    const a = m[4] === undefined ? 1 : parseFloat(m[4]);
    return a < 0.1 ? null : { r: +m[1], g: +m[2], b: +m[3] };
  }

  function luminance({ r, g, b }) {
    const lin = v => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  }

  function contrastRatio(c1, c2) {
    const l1 = luminance(c1), l2 = luminance(c2);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  function rgbToHex(r, g, b) {
    return '#' + [r, g, b].map(x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
  }

  function getSlides() {
    const kkt = Array.from(document.querySelectorAll('#kkt-ppt-root .kkt-ppt-fit-inner'));
    if (kkt.length) return kkt;
    return Array.from(document.querySelectorAll('.page-card, .slide-card, .slide-canvas'));
  }

  function scanDeck() {
    const slides = getSlides();
    const issues = [];
    const titles = new Map();

    slides.forEach((slide, i) => {
      const num = i + 1;
      const titleEl = slide.querySelector('h1, h2, [data-kkt-ppt-role="title"], .slide-title');
      const titleTxt = norm(titleEl ? titleEl.textContent : '');
      if (titleTxt) {
        const key = titleTxt.toLowerCase();
        if (titles.has(key)) {
          issues.push({ level: 'warn', slide: num, msg: `Duplicate title "${titleTxt}" (same as Slide ${titles.get(key)})` });
        } else {
          titles.set(key, num);
        }
      }

      slide.querySelectorAll('img').forEach(img => {
        if (!norm(img.getAttribute('alt'))) {
          issues.push({ level: 'info', slide: num, msg: 'Image is missing alt text for accessibility' });
        }
      });

      const els = slide.querySelectorAll('div, p, span, h1, h2, h3, li');
      let lowContrastCount = 0;
      els.forEach(el => {
        if (el.children.length > 0 || !norm(el.textContent)) return;
        const cs = getComputedStyle(el);
        const fg = parseRgb(cs.color);
        let bg = parseRgb(cs.backgroundColor);
        let p = el.parentElement;
        while (!bg && p && p !== slide.parentElement) {
          bg = parseRgb(getComputedStyle(p).backgroundColor);
          p = p.parentElement;
        }
        if (fg && bg && contrastRatio(fg, bg) < 3.0) lowContrastCount++;
      });
      if (lowContrastCount > 0) {
        issues.push({ level: 'warn', slide: num, msg: `${lowContrastCount} text block(s) have low color contrast (< 3:1)` });
      }
    });

    return { slideCount: slides.length, issues };
  }

  function extractPaletteFromImage(file, cb) {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 48; canvas.height = 48;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, 48, 48);
      URL.revokeObjectURL(url);
      const data = ctx.getImageData(0, 0, 48, 48).data;
      const buckets = new Map();
      for (let i = 0; i < data.length; i += 16) {
        if (data[i + 3] < 180) continue;
        const r = Math.round(data[i] / 32) * 32;
        const g = Math.round(data[i + 1] / 32) * 32;
        const b = Math.round(data[i + 2] / 32) * 32;
        const k = `${r},${g},${b}`;
        buckets.set(k, (buckets.get(k) || 0) + 1);
      }
      const sorted = Array.from(buckets.entries()).sort((a, b) => b[1] - a[1]).slice(0, 4)
        .map(([k]) => { const [r, g, b] = k.split(',').map(Number); return rgbToHex(r, g, b); });
      cb(sorted.length ? sorted : ['#1e293b', '#4f46e5', '#0d9488', '#f8fafc']);
    };
    img.onerror = () => { URL.revokeObjectURL(url); cb(['#1e293b', '#4f46e5', '#0d9488', '#f8fafc']); };
    img.src = url;
  }

  function openPanel() {
    let panel = document.getElementById('kt-doctor-panel');
    if (panel) { panel.remove(); return; }

    panel = document.createElement('div');
    panel.id = 'kt-doctor-panel';
    panel.style.cssText = 'position:fixed;right:14px;bottom:48px;width:320px;max-height:70vh;overflow-y:auto;background:#ffffff;color:#0f172a;border:1px solid #cbd5e1;border-radius:12px;box-shadow:0 16px 40px rgba(15,23,42,0.22);z-index:10050;font:13px/1.4 "Segoe UI",system-ui,sans-serif;padding:14px;';

    const { slideCount, issues } = scanDeck();
    const listHtml = issues.length
      ? issues.map(it => `<div style="padding:7px 9px;margin-top:6px;border-radius:8px;background:${it.level === 'warn' ? '#fef3c7' : '#eff6ff'};color:#1e293b;"><b>Slide ${Number(it.slide) || 1}:</b> ${escHtml(it.msg)}</div>`).join('')
      : `<div style="padding:10px;border-radius:8px;background:#dcfce7;color:#14532d;margin-top:6px;">All ${slideCount} slide(s) look clean! No duplicate titles, missing alt text, or low-contrast blocks detected.</div>`;

    panel.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
        <strong style="font-size:14px;">Deck Doctor & Palette</strong>
        <button id="kt-doc-close" type="button" style="border:0;background:transparent;font-size:16px;cursor:pointer;color:#475569;">×</button>
      </div>
      <div style="font-size:12px;color:#64748b;">Scanned ${slideCount} slide(s) • ${issues.length} notice(s)</div>
      <div id="kt-doc-issues">${listHtml}</div>
      <hr style="border:0;border-top:1px solid #e2e8f0;margin:12px 0;">
      <div style="font-size:12px;font-weight:600;margin-bottom:6px;">Brand Palette Extractor</div>
      <label style="display:inline-block;padding:6px 10px;border-radius:8px;background:#4f46e5;color:#fff;font-size:12px;cursor:pointer;">
        Pick Logo / Image
        <input id="kt-pal-input" type="file" accept="image/*" style="display:none;">
      </label>
      <div id="kt-pal-swatches" style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;"></div>
    `;
    document.body.appendChild(panel);

    panel.querySelector('#kt-doc-close').onclick = () => panel.remove();
    panel.querySelector('#kt-pal-input').onchange = e => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      extractPaletteFromImage(f, colors => {
        const box = panel.querySelector('#kt-pal-swatches');
        box.innerHTML = colors.map(hex =>
          `<button type="button" data-hex="${hex}" title="Copy ${hex} & set accent" style="display:flex;align-items:center;gap:5px;padding:4px 8px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;cursor:pointer;font-size:11px;">
            <span style="width:14px;height:14px;border-radius:3px;background:${hex};display:inline-block;"></span>${hex}
          </button>`
        ).join('');
        box.querySelectorAll('button').forEach(b => {
          b.onclick = () => {
            const hex = b.dataset.hex;
            document.documentElement.style.setProperty('--kt-brand-accent', hex);
            navigator.clipboard?.writeText(hex).catch(() => {});
            b.style.borderColor = '#16a34a';
          };
        });
      });
    };
  }

  function isPptModeActive() {
    if (document.body && document.body.classList.contains('msppt-active')) return true;
    if (document.getElementById('kkt-ppt-root')) return true;
    if (window.KaakithamPptWorkspace && typeof window.KaakithamPptWorkspace.isActive === 'function' && window.KaakithamPptWorkspace.isActive()) return true;
    return false;
  }

  function syncFabVisibility() {
    const active = isPptModeActive();
    const btn = document.getElementById('kt-doctor-fab');
    if (btn) {
      btn.hidden = !active;
      btn.style.display = active ? '' : 'none';
    }
    if (!active) {
      const panel = document.getElementById('kt-doctor-panel');
      if (panel) panel.remove();
    }
  }

  function mountFab() {
    let btn = document.getElementById('kt-doctor-fab');
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'kt-doctor-fab';
      btn.type = 'button';
      btn.textContent = 'Deck Doctor';
      btn.title = 'Scan slides for glitches & extract brand palette from any image';
      btn.style.cssText = 'position:fixed;left:12px;bottom:8px;z-index:9996;padding:6px 12px;border-radius:999px;border:1px solid #cbd5e1;background:rgba(255,255,255,0.96);color:#0f172a;font:600 11px/1.2 "Segoe UI",system-ui,sans-serif;cursor:pointer;box-shadow:0 4px 12px rgba(15,23,42,0.14);';
      btn.onclick = () => {
        if (!isPptModeActive()) return;
        openPanel();
      };
      document.body.appendChild(btn);
    }
    if (typeof MutationObserver === 'function' && !document.body.dataset.ktDoctorObs) {
      document.body.dataset.ktDoctorObs = '1';
      new MutationObserver(syncFabVisibility).observe(document.body, {
        attributes: true,
        attributeFilter: ['class'],
        childList: true
      });
    }
    syncFabVisibility();
  }

  window.KaakithamDeckDoctor = { scanDeck, openPanel, isPptModeActive, syncFabVisibility };

  document.addEventListener('kaakitham:tabchange', () => { syncFabVisibility(); setTimeout(syncFabVisibility, 30); });
  document.addEventListener('kaakitham:modechange', () => { syncFabVisibility(); setTimeout(syncFabVisibility, 30); });
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountFab);
  } else {
    mountFab();
  }
})();