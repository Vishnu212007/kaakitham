(() => {
  if (window.__ktLayoutFixV2) return;
  window.__ktLayoutFixV2 = true;

  const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
  const isVis = el => {
    if (!el || !document.body.contains(el)) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };

  let fitEnabled = true;
  let initialResetDone = false;
  let applyTm = null;

  const DOCK_SLOTS = [
    { id: 'kt-doctor-fab', group: 'left' },
    { id: 'kt-tidy-btn', group: 'left' },
    { id: 'kkt-docx-pill', group: 'center' },
    { id: 'kkt-pptx-pill', group: 'center' },
    { id: 'ktfix-fit-btn', group: 'right' },
    { id: 'ktai-fab', group: 'right' }
  ];
  const DOCK_IDS = new Set(DOCK_SLOTS.map(s => s.id));
  let dockSyncing = false;

  function ensureBottomDock() {
    if (!document.body) return null;
    let dock = document.getElementById('ktfix-bottom-dock');
    if (!dock) {
      dock = document.createElement('div');
      dock.id = 'ktfix-bottom-dock';
      dock.className = 'kaakitham-export-hide';
      dock.setAttribute('aria-label', 'Workspace Quick Dock');
      ['left', 'center', 'right'].forEach(slotName => {
        const grp = document.createElement('div');
        grp.className = `ktfix-dock-group ktfix-dock-${slotName}`;
        grp.dataset.ktfixGroup = slotName;
        dock.appendChild(grp);
      });
      document.body.appendChild(dock);
    }
    return dock;
  }

  function syncBottomDock() {
    if (dockSyncing || !document.body) return;
    const dock = ensureBottomDock();
    if (!dock) return;
    dockSyncing = true;
    try {
      DOCK_SLOTS.forEach(({ id, group }) => {
        const el = document.getElementById(id);
        const grp = dock.querySelector(`[data-ktfix-group="${group}"]`);
        if (!el || !grp) return;
        el.classList.add('ktfix-docked-pill');
        if (id === 'kkt-docx-pill' || id === 'kkt-pptx-pill') el.classList.add('ktfix-ws-btn');
        if (id === 'ktai-fab') el.classList.add('ktfix-ai-fab');
        if (el.parentElement !== grp) grp.appendChild(el);
      });
      const hideDock = !!document.querySelector(
        '#presentOverlay.open, #kts-show.open, #kts-presenter.open, #kts-rec-ov.open, #kkt-ppt-root.kkt-ppt-zen, #kkt-ppt-present'
      );
      dock.classList.toggle('ktfix-dock-hidden', hideDock);
    } finally {
      dockSyncing = false;
    }
  }

  function tagFloatingChrome() {
    let aiFab = document.getElementById('ktai-fab');
    if (aiFab) {
      aiFab.classList.add('ktfix-ai-fab');
    } else {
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
    }

    const wordBtn = Array.from(document.querySelectorAll('button')).find(b => /^Word Workspace$/i.test(norm(b.textContent)) && isVis(b));
    const pptBtn  = Array.from(document.querySelectorAll('button')).find(b => /^PPT Workspace$/i.test(norm(b.textContent)) && isVis(b));
    if (wordBtn && pptBtn) {
      wordBtn.classList.add('ktfix-ws-btn');
      pptBtn.classList.add('ktfix-ws-btn');
      let p = wordBtn.parentElement;
      if (p && p.id !== 'ktfix-bottom-dock' && !p.classList.contains('ktfix-dock-group') && p.contains(pptBtn)) {
        const cs = getComputedStyle(p);
        if (cs.position === 'fixed' || cs.position === 'sticky' || cs.position === 'absolute') {
          p.classList.add('ktfix-ws-pill');
        } else if (p.parentElement && p.parentElement.id !== 'ktfix-bottom-dock') {
          const pcs = getComputedStyle(p.parentElement);
          if (pcs.position === 'fixed' || pcs.position === 'sticky') {
            p.parentElement.classList.add('ktfix-ws-pill');
          }
        }
      }
    }
    syncBottomDock();
    return aiFab;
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
      btn.title = 'Toggle Fit-to-Screen vs native slide zoom';
      btn.addEventListener('click', () => {
        fitEnabled = !fitEnabled;
        if (!fitEnabled) restoreAllSlides();
        applyAll(true);
      });
      document.body.appendChild(btn);
    }
    btn.textContent = fitEnabled ? 'Zoom: Fit' : 'Zoom: 100%';
    btn.style.display = 'inline-flex';
    syncBottomDock();
  }

  function saveOrig(el, key, prop) {
    if (!(key in el.dataset)) el.dataset[key] = el.style[prop] || '';
  }

  function restoreSlide(inner) {
    if (!inner) return;
    if ('ktfixOrigTf' in inner.dataset) inner.style.transform = inner.dataset.ktfixOrigTf;
    if ('ktfixOrigTo' in inner.dataset) inner.style.transformOrigin = inner.dataset.ktfixOrigTo;
    const box = inner.parentElement;
    if (box && 'ktfixOrigW' in box.dataset) {
      box.style.width = box.dataset.ktfixOrigW;
      box.style.height = box.dataset.ktfixOrigH;
    }
  }

  function restoreAllSlides() {
    document.querySelectorAll('#kkt-ppt-root .kkt-ppt-fit-inner').forEach(restoreSlide);
  }

  function applyAll(forceScrollTop = false) {
    const aiFab = tagFloatingChrome();
    const root = document.getElementById('kkt-ppt-root');
    if (!root || !isVis(root)) {
      ensureFitButton(aiFab, false);
      return;
    }

    ensureFitButton(aiFab, true);

    if (!initialResetDone || forceScrollTop) {
      if (window.scrollY > 0) window.scrollTo(0, 0);
    }

    // Keep #kkt-ppt-root inside viewport height so .kkt-ppt-bar stays visible
    const rr = root.getBoundingClientRect();
    const rootTop = Math.max(0, Math.round(rr.top));
    const targetH = Math.max(320, window.innerHeight - rootTop);
    const parent = root.parentElement;
    if (!parent || parent === document.body || parent.clientHeight > targetH + 4 || root.classList.contains('kkt-ppt-docked')) {
      root.style.height = targetH + 'px';
    } else {
      root.style.height = '100%';
    }

    const main = root.querySelector('.kkt-ppt-main');
    const stage = root.querySelector('.kkt-ppt-stage');
    if (!stage) return;

    const scrollPane = (stage.parentElement && stage.parentElement !== main) ? stage.parentElement : stage;
    const thumbRail = main ? main.querySelector(':scope > aside') : null;
    if (!initialResetDone || forceScrollTop) {
      if (thumbRail && thumbRail.scrollTop > 0 && thumbRail.scrollTop < 120) thumbRail.scrollTop = 0;
      if (scrollPane.scrollTop > 0) scrollPane.scrollTop = 0;
      initialResetDone = true;
    }

    if (!fitEnabled) return;

    const inners = Array.from(stage.querySelectorAll('.kkt-ppt-fit-inner')).filter(el => {
      if (el.closest('.kkt-ppt-slide-hidden')) return false;
      const cs = getComputedStyle(el);
      return cs.display !== 'none' && cs.visibility !== 'hidden';
    });
    if (!inners.length) return;

    const isSingle = inners.length === 1;
    const sr = scrollPane.getBoundingClientRect();
    const availW = Math.max(300, scrollPane.clientWidth - 32);
    const availH = Math.max(220, window.innerHeight - Math.max(0, Math.round(sr.top)) - 76);

    inners.forEach(inner => {
      const natW = parseFloat(inner.style.width) || inner.offsetWidth;
      const natH = parseFloat(inner.style.height) || inner.offsetHeight;
      if (!natW || !natH) return;

      saveOrig(inner, 'ktfixOrigTf', 'transform');
      saveOrig(inner, 'ktfixOrigTo', 'transformOrigin');

      const box = inner.parentElement;
      const canSizeBox = box && box !== stage && !box.classList.contains('kkt-ppt-stage') && box.children.length <= 2;
      if (canSizeBox) {
        saveOrig(box, 'ktfixOrigW', 'width');
        saveOrig(box, 'ktfixOrigH', 'height');
      }

      const scale = Math.max(0.25, Math.min(1, availW / natW, isSingle ? availH / natH : 99));
      inner.style.transformOrigin = '0 0';
      inner.style.transform = `scale(${scale.toFixed(4)})`;
      if (canSizeBox) {
        box.style.width = `${Math.floor(natW * scale)}px`;
        box.style.height = `${Math.floor(natH * scale)}px`;
        box.style.overflow = 'visible';
      }
    });
  }

  function scheduleApply(ms = 140) {
    clearTimeout(applyTm);
    applyTm = setTimeout(() => applyAll(false), ms);
  }

  window.__ktLayoutFixStatus = () => {
    const hdr = document.querySelector('header');
    const root = document.getElementById('kkt-ppt-root');
    const bar = root ? root.querySelector('.kkt-ppt-bar') : null;
    const inner = root ? root.querySelector('.kkt-ppt-fit-inner') : null;
    return {
      fitEnabled,
      scrollY: window.scrollY,
      viewport: `${window.innerWidth}x${window.innerHeight}`,
      headerVisible: !!(hdr && isVis(hdr)),
      headerRect: hdr ? `${Math.round(hdr.getBoundingClientRect().top)}..${Math.round(hdr.getBoundingClientRect().bottom)}` : 'missing',
      rootRect: root ? `${Math.round(root.getBoundingClientRect().top)}..${Math.round(root.getBoundingClientRect().bottom)}` : 'missing',
      rootDocked: !!(root && root.classList.contains('kkt-ppt-docked')),
      barRect: bar ? `${Math.round(bar.getBoundingClientRect().top)}..${Math.round(bar.getBoundingClientRect().bottom)}` : 'missing',
      slideNat: inner ? `${inner.style.width} x ${inner.style.height}` : 'missing',
      slideRendered: inner ? `${Math.round(inner.getBoundingClientRect().width)}x${Math.round(inner.getBoundingClientRect().height)}` : 'missing',
      dragHudVisible: !!document.querySelector('.kkt-txt-drag-hud.kkt-hud-visible')
    };
  };

  window.addEventListener('resize', () => scheduleApply(120));
  window.addEventListener('keyup', (e) => {
    if (e.key === 'Escape' || e.key === 'F5') scheduleApply(80);
  });
  document.addEventListener('fullscreenchange', () => scheduleApply(80));
  document.addEventListener('kaakitham:tabchange', () => scheduleApply(160));
  document.addEventListener('click', e => {
    const t = e.target instanceof Element ? e.target : null;
    if (!t || t.closest('#ktfix-fit-btn')) return;
    if (t.closest('button, [role="tab"], input[type="file"]')) {
      scheduleApply(220);
      setTimeout(() => applyAll(false), 750);
    }
  }, true);
  document.addEventListener('change', e => {
    if (e.target && e.target.type === 'file') {
      setTimeout(() => applyAll(true), 450);
      setTimeout(() => applyAll(true), 1200);
    }
  }, true);

  if (typeof MutationObserver === 'function' && document.body) {
    const dockMo = new MutationObserver((mutations) => {
      if (dockSyncing) return;
      for (const m of mutations) {
        for (const n of m.addedNodes) {
          if (n && n.nodeType === 1 && (DOCK_IDS.has(n.id) || n.id === 'kkt-ppt-present')) {
            syncBottomDock();
            return;
          }
        }
      }
    });
    dockMo.observe(document.body, { childList: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { applyAll(true); setTimeout(() => applyAll(true), 600); });
  } else {
    applyAll(true);
    setTimeout(() => applyAll(true), 600);
  }
})();