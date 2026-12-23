(() => {
  if (window.__ktSmartGuidesLoaded) return;
  window.__ktSmartGuidesLoaded = true;

  const SNAP_PX = 6;
  let overlay = null;
  let activeEl = null;
  let startClientX = 0, startClientY = 0;
  let origLeft = 0, origTop = 0;
  let scale = 1;
  let targets = [];

  function getSlideStage() {
    return document.querySelector('#kkt-ppt-root .kkt-ppt-fit-inner')
      || document.querySelector('#kkt-ppt-root .kkt-ppt-stage')
      || document.querySelector('.page-card.active, .slide.active');
  }

  function getScale(stage) {
    if (!stage) return 1;
    const tf = getComputedStyle(stage).transform;
    if (!tf || tf === 'none') return 1;
    try {
      const m = new DOMMatrixReadOnly(tf);
      return Number.isFinite(m.a) && m.a > 0 ? m.a : 1;
    } catch {
      return 1;
    }
  }

  function ensureOverlay(stage) {
    if (overlay && overlay.parentElement === stage) return overlay;
    if (overlay) overlay.remove();
    overlay = document.createElement('div');
    overlay.id = 'kt-smart-guides-layer';
    overlay.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:9990;display:none;';
    stage.appendChild(overlay);
    return overlay;
  }

  function renderGuides(vLines, hLines) {
    if (!overlay) return;
    overlay.innerHTML = '';
    vLines.forEach(x => {
      const d = document.createElement('div');
      d.style.cssText = `position:absolute;top:0;bottom:0;left:${Math.round(x)}px;width:1px;background:#ec4899;box-shadow:0 0 4px rgba(236,72,153,0.7);`;
      overlay.appendChild(d);
    });
    hLines.forEach(y => {
      const d = document.createElement('div');
      d.style.cssText = `position:absolute;left:0;right:0;top:${Math.round(y)}px;height:1px;background:#ec4899;box-shadow:0 0 4px rgba(236,72,153,0.7);`;
      overlay.appendChild(d);
    });
    overlay.style.display = (vLines.length || hLines.length) ? 'block' : 'none';
  }

  function collectTargets(stage, current) {
    const sw = stage.clientWidth || stage.offsetWidth || 960;
    const sh = stage.clientHeight || stage.offsetHeight || 540;
    const xs = [0, sw / 2, sw];
    const ys = [0, sh / 2, sh];
    const sr = stage.getBoundingClientRect();
    const sc = getScale(stage);

    stage.querySelectorAll('.kkt-ppt-obj, [data-kkt-ppt-edit="1"], .kkt-ppt-shape').forEach(el => {
      if (el === current || el.contains(current) || current.contains(el)) return;
      const r = el.getBoundingClientRect();
      if (r.width < 8 || r.height < 8) return;
      const l = (r.left - sr.left) / sc;
      const t = (r.top - sr.top) / sc;
      const w = r.width / sc;
      const h = r.height / sc;
      xs.push(l, l + w / 2, l + w);
      ys.push(t, t + h / 2, t + h);
    });
    return { xs, ys };
  }

  function magicTidy() {
    const stage = getSlideStage();
    if (!stage) return 0;
    const items = Array.from(stage.querySelectorAll('.kkt-ppt-obj, .kkt-ppt-shape')).filter(el => {
      const r = el.getBoundingClientRect();
      return r.width >= 24 && r.height >= 24 && getComputedStyle(el).position !== 'static';
    });
    if (items.length < 2) return 0;

    const sw = stage.clientWidth || 960;
    const sh = stage.clientHeight || 540;
    const padX = 48;
    const gap = 24;
    const cols = Math.min(3, Math.ceil(Math.sqrt(items.length)));
    const rows = Math.ceil(items.length / cols);
    const cellW = Math.floor((sw - padX * 2 - gap * (cols - 1)) / cols);
    const cellH = Math.floor((sh - 120 - gap * (rows - 1)) / rows);

    items.forEach((el, idx) => {
      const c = idx % cols;
      const r = Math.floor(idx / cols);
      const x = padX + c * (cellW + gap);
      const y = 84 + r * (cellH + gap);
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      el.style.width = `${Math.max(80, Math.min(el.offsetWidth || cellW, cellW))}px`;
      el.style.transform = '';
      delete el.dataset.kktTx;
      delete el.dataset.kktTy;
    });

    document.dispatchEvent(new CustomEvent('kaakitham:statechange', { detail: { source: 'magic-tidy' } }));
    return items.length;
  }

  document.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return;
    const stage = getSlideStage();
    if (!stage) return;
    const el = ev.target && ev.target.closest && ev.target.closest('.kkt-ppt-obj, .kkt-ppt-shape');
    if (!el || !stage.contains(el)) return;
    if (el.classList.contains('kkt-ppt-obj') && el.closest('#kkt-ppt-root')) return;
    if (ev.target.closest('.kkt-ppt-rz-handle, .kkt-txt-drag-grip')) return;

    const cs = getComputedStyle(el);
    if (cs.position === 'static') return;

    activeEl = el;
    scale = getScale(stage);
    startClientX = ev.clientX;
    startClientY = ev.clientY;
    origLeft = parseFloat(el.style.left) || el.offsetLeft || 0;
    origTop = parseFloat(el.style.top) || el.offsetTop || 0;
    targets = collectTargets(stage, el);
    ensureOverlay(stage);
  }, true);

  document.addEventListener('pointermove', (ev) => {
    if (!activeEl) return;
    const stage = getSlideStage();
    if (!stage) return;

    let nextLeft = origLeft + (ev.clientX - startClientX) / scale;
    let nextTop = origTop + (ev.clientY - startClientY) / scale;
    const w = activeEl.offsetWidth || activeEl.getBoundingClientRect().width / scale;
    const h = activeEl.offsetHeight || activeEl.getBoundingClientRect().height / scale;

    const vLines = [];
    const hLines = [];
    const candX = [nextLeft, nextLeft + w / 2, nextLeft + w];
    const candY = [nextTop, nextTop + h / 2, nextTop + h];

    for (const tx of targets.xs) {
      for (let i = 0; i < candX.length; i++) {
        if (Math.abs(candX[i] - tx) <= SNAP_PX) {
          nextLeft += (tx - candX[i]);
          vLines.push(tx);
          break;
        }
      }
    }
    for (const ty of targets.ys) {
      for (let i = 0; i < candY.length; i++) {
        if (Math.abs(candY[i] - ty) <= SNAP_PX) {
          nextTop += (ty - candY[i]);
          hLines.push(ty);
          break;
        }
      }
    }

    activeEl.style.left = `${Math.round(nextLeft)}px`;
    activeEl.style.top = `${Math.round(nextTop)}px`;
    renderGuides(vLines.slice(0, 3), hLines.slice(0, 3));
  }, { passive: true });

  const finishDrag = () => {
    if (!activeEl) return;
    activeEl = null;
    if (overlay) {
      overlay.innerHTML = '';
      overlay.style.display = 'none';
    }
  };
  document.addEventListener('pointerup', finishDrag, true);
  document.addEventListener('pointercancel', finishDrag, true);

  function mountTidyBtn() {
    if (document.getElementById('kt-tidy-btn')) return;
    const docBtn = document.getElementById('kt-doctor-fab');
    const leftPx = docBtn ? Math.round(docBtn.getBoundingClientRect().right + 8) : 112;
    const btn = document.createElement('button');
    btn.id = 'kt-tidy-btn';
    btn.type = 'button';
    btn.textContent = 'Magic Tidy';
    btn.title = 'Snap-align objects on the active slide into a clean grid';
    btn.style.cssText = `position:fixed;left:${leftPx}px;bottom:8px;z-index:9996;padding:6px 12px;border-radius:999px;border:1px solid #cbd5e1;background:rgba(255,255,255,0.96);color:#0f172a;font:600 11px/1.2 "Segoe UI",system-ui,sans-serif;cursor:pointer;box-shadow:0 4px 12px rgba(15,23,42,0.14);`;
    btn.onclick = () => {
      const count = magicTidy();
      btn.textContent = count ? `Tidied (${count})` : 'Magic Tidy';
      setTimeout(() => { btn.textContent = 'Magic Tidy'; }, 1400);
    };
    document.body.appendChild(btn);
  }

  window.KaakithamSmartGuides = { magicTidy };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(mountTidyBtn, 300));
  } else {
    setTimeout(mountTidyBtn, 300);
  }
  window.addEventListener('resize', () => {
    const btn = document.getElementById('kt-tidy-btn');
    const docBtn = document.getElementById('kt-doctor-fab');
    if (btn && docBtn) btn.style.left = `${Math.round(docBtn.getBoundingClientRect().right + 8)}px`;
  });
})();