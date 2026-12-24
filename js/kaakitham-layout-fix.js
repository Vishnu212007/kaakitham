(() => {
  if (window.__ktLayoutFixV3) return;
  window.__ktLayoutFixV3 = true;

  const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
  const isVis = el => {
    if (!el || !document.body.contains(el)) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };

  let fitEnabled = true;
  let applyTm = null;

  function tagFloatingChrome() {
    let aiFab = null;
    document.querySelectorAll('button, a, div').forEach(el => {
      if (el.id === 'ktfix-fit-btn' || el.children.length > 3) return;
      const txt = norm(el.textContent);
      const cs = getComputedStyle(el);
      if ((cs.position === 'fixed' || cs.position === 'sticky') && /AI\s*Copilot$/i.test(txt)) {
        const r = el.getBoundingClientRect();
        if (r.width > 40 && r.width < 240 && r.height < 64) {
          el.classList.add('ktfix-ai-fab');
          aiFab = el;
        }
      }
    });

    const wordBtn = Array.from(document.querySelectorAll('button')).find(b => /^Word Workspace$/i.test(norm(b.textContent)) && isVis(b));
    const pptBtn  = Array.from(document.querySelectorAll('button')).find(b => /^PPT Workspace$/i.test(norm(b.textContent)) && isVis(b));
    if (wordBtn && pptBtn) {
      wordBtn.classList.add('ktfix-ws-btn');
      pptBtn.classList.add('ktfix-ws-btn');
      const p = wordBtn.parentElement;
      if (p && p.contains(pptBtn)) {
        const cs = getComputedStyle(p);
        if (cs.position === 'fixed' || cs.position === 'sticky' || cs.position === 'absolute') {
          p.classList.add('ktfix-ws-pill');
        } else if (p.parentElement) {
          const pcs = getComputedStyle(p.parentElement);
          if (pcs.position === 'fixed' || pcs.position === 'sticky') {
            p.parentElement.classList.add('ktfix-ws-pill');
          }
        }
      }
    }
    return aiFab;
  }

  function clickPptBarZoom(labelRegex) {
    const root = document.getElementById('kkt-ppt-root');
    if (!root) return;
    const bar = root.querySelector('.kkt-ppt-bar');
    if (!bar) return;
    const btn = Array.from(bar.querySelectorAll('button')).find(b => labelRegex.test(norm(b.textContent)));
    if (btn) btn.click();
  }

  function ensureFitButton(aiFab, show) {
    let btn = document.getElementById('ktfix-fit-btn');
    if (!show) {
      if (btn) btn.style.display = 'none';
      return;
    }
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'ktfix-fit-btn';
      btn.type = 'button';
      btn.title = 'Toggle Fit-to-Screen vs 100% slide zoom';
      btn.addEventListener('click', () => {
        fitEnabled = !fitEnabled;
        clickPptBarZoom(fitEnabled ? /^Fit$/i : /^100%$/i);
        btn.textContent = fitEnabled ? 'Zoom: Fit' : 'Zoom: 100%';
      });
      document.body.appendChild(btn);
    }
    btn.textContent = fitEnabled ? 'Zoom: Fit' : 'Zoom: 100%';
    btn.style.right = (aiFab && isVis(aiFab))
      ? Math.round(aiFab.getBoundingClientRect().width + 20) + 'px'
      : '12px';
    btn.style.display = 'inline-flex';
  }

  function applyAll() {
    const aiFab = tagFloatingChrome();
    const root = document.getElementById('kkt-ppt-root');
    const active = !!(root && isVis(root));
    ensureFitButton(aiFab, active);
  }

  function scheduleApply(ms = 140) {
    clearTimeout(applyTm);
    applyTm = setTimeout(applyAll, ms);
  }

  window.addEventListener('resize', () => scheduleApply(120));
  document.addEventListener('kaakitham:tabchange', () => scheduleApply(160));
  document.addEventListener('click', e => {
    if (e.target.closest('#ktfix-fit-btn')) return;
    if (e.target.closest('button, [role="tab"], input[type="file"]')) {
      scheduleApply(220);
    }
  }, true);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { applyAll(); setTimeout(applyAll, 500); });
  } else {
    applyAll();
    setTimeout(applyAll, 500);
  }
})();