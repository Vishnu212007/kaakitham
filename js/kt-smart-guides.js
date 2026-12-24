(() => {
  if (window.__ktSmartGuidesLoaded) return;
  window.__ktSmartGuidesLoaded = true;

  const SNAP_PX = 6;
  const ITEM_SEL = '.kkt-ppt-obj, .kkt-ppt-shape, .kt-shape, .ktp-obj, .kth1-obj, .kth2-obj, .ktsf-obj, .floating-box';
  let overlay = null;
  let activeEl = null;
  let selectedEl = null;
  let moved = false;
  let startClientX = 0, startClientY = 0;
  let origLeft = 0, origTop = 0;
  let scale = 1;
  let targets = { xs: [], ys: [], boxes: [] };
  let nudgeHideTm = null;

  function getSlideStage() {
    return document.querySelector('#kkt-ppt-root .kkt-ppt-fit-inner')
      || document.querySelector('#kkt-ppt-root .kkt-ppt-stage')
      || document.querySelector('.doc-page.active-page, .page-card.active, .slide.active');
  }

  function getScale(stage) {
    if (!stage) return 1;
    const cw = stage.clientWidth || stage.offsetWidth;
    if (cw > 0) {
      const rw = stage.getBoundingClientRect().width;
      if (rw > 0) return rw / cw;
    }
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
    if (getComputedStyle(stage).position === 'static') stage.style.position = 'relative';
    overlay = document.createElement('div');
    overlay.id = 'kt-smart-guides-layer';
    overlay.className = 'kaakitham-export-hide';
    overlay.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:9990;display:none;';
    stage.appendChild(overlay);
    return overlay;
  }

  function renderGuides(vLines, hLines, gapBadges = []) {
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
    gapBadges.forEach(g => {
      const line = document.createElement('div');
      const badge = document.createElement('span');
      if (g.axis === 'x') {
        line.style.cssText = `position:absolute;left:${Math.round(g.start)}px;top:${Math.round(g.pos)}px;width:${Math.max(1, Math.round(g.size))}px;height:0;border-top:1.5px dashed #0ea5e9;`;
        badge.textContent = `\u2194 ${Math.round(g.size)}px`;
        badge.style.cssText = `position:absolute;left:${Math.round(g.start + g.size / 2)}px;top:${Math.round(g.pos - 16)}px;transform:translateX(-50%);background:#0284c7;color:#fff;font:700 10px/1.2 "Segoe UI",system-ui,sans-serif;padding:1px 5px;border-radius:4px;white-space:nowrap;`;
      } else {
        line.style.cssText = `position:absolute;left:${Math.round(g.pos)}px;top:${Math.round(g.start)}px;width:0;height:${Math.max(1, Math.round(g.size))}px;border-left:1.5px dashed #0ea5e9;`;
        badge.textContent = `\u2195 ${Math.round(g.size)}px`;
        badge.style.cssText = `position:absolute;left:${Math.round(g.pos + 6)}px;top:${Math.round(g.start + g.size / 2)}px;transform:translateY(-50%);background:#0284c7;color:#fff;font:700 10px/1.2 "Segoe UI",system-ui,sans-serif;padding:1px 5px;border-radius:4px;white-space:nowrap;`;
      }
      overlay.appendChild(line);
      overlay.appendChild(badge);
    });
    overlay.style.display = (vLines.length || hLines.length || gapBadges.length) ? 'block' : 'none';
  }

  function collectTargets(stage, current) {
    const sw = stage.clientWidth || stage.offsetWidth || 960;
    const sh = stage.clientHeight || stage.offsetHeight || 540;
    const xs = [0, sw / 2, sw];
    const ys = [0, sh / 2, sh];
    const boxes = [];
    const sr = stage.getBoundingClientRect();
    const sc = getScale(stage);

    stage.querySelectorAll(`${ITEM_SEL}, [data-kkt-ppt-edit="1"]`).forEach(el => {
      if (el === current || el.contains(current) || current.contains(el)) return;
      const r = el.getBoundingClientRect();
      if (r.width < 8 || r.height < 8) return;
      const l = (r.left - sr.left) / sc;
      const t = (r.top - sr.top) / sc;
      const w = r.width / sc;
      const h = r.height / sc;
      xs.push(l, l + w / 2, l + w);
      ys.push(t, t + h / 2, t + h);
      boxes.push({ l, t, w, h, r: l + w, b: t + h });
    });
    return { xs, ys, boxes };
  }

  function computeEqualGap(axis, pos, size, otherPos, otherSize, boxes) {
    const gaps = [];
    const perpStart = otherPos;
    const perpEnd = otherPos + otherSize;
    const overlapping = boxes.filter(b => {
      const bStart = axis === 'x' ? b.t : b.l;
      const bEnd = axis === 'x' ? b.b : b.r;
      return Math.min(perpEnd, bEnd) > Math.max(perpStart, bStart);
    });
    const pool = overlapping.length >= 2 ? overlapping : boxes;
    if (pool.length < 2) return null;

    const sorted = pool.slice().sort((a, b) => (axis === 'x' ? a.l - b.l : a.t - b.t));
    const leftNbrs = sorted.filter(b => (axis === 'x' ? b.r : b.b) <= pos + SNAP_PX);
    const rightNbrs = sorted.filter(b => (axis === 'x' ? b.l : b.t) >= pos + size - SNAP_PX);
    const L = leftNbrs.length ? leftNbrs[leftNbrs.length - 1] : null;
    const R = rightNbrs.length ? rightNbrs[0] : null;

    // Case 1: centered between left & right neighbors (equal gaps on both sides)
    if (L && R) {
      const lEnd = axis === 'x' ? L.r : L.b;
      const rStart = axis === 'x' ? R.l : R.t;
      const totalSpace = rStart - lEnd - size;
      if (totalSpace >= 4) {
        const equalGap = totalSpace / 2;
        const targetPos = lEnd + equalGap;
        const delta = targetPos - pos;
        if (Math.abs(delta) <= SNAP_PX) {
          const midPerp = otherPos + otherSize / 2;
          return {
            delta,
            badges: [
              { axis, start: lEnd, size: equalGap, pos: midPerp },
              { axis, start: targetPos + size, size: equalGap, pos: midPerp }
            ]
          };
        }
      }
    }

    // Case 2: match an adjacent sibling pair's gap
    for (let i = 0; i < sorted.length - 1; i++) {
      const a = sorted[i];
      const b = sorted[i + 1];
      const aEnd = axis === 'x' ? a.r : a.b;
      const bStart = axis === 'x' ? b.l : b.t;
      const refGap = bStart - aEnd;
      if (refGap < 4) continue;
      const refMid = axis === 'x' ? ((a.t + a.b + b.t + b.b) / 4) : ((a.l + a.r + b.l + b.r) / 4);
      const midPerp = otherPos + otherSize / 2;
      if (L) {
        const lEnd = axis === 'x' ? L.r : L.b;
        const curGap = pos - lEnd;
        const delta = refGap - curGap;
        if (Math.abs(delta) <= SNAP_PX) {
          return {
            delta,
            badges: [
              { axis, start: aEnd, size: refGap, pos: refMid },
              { axis, start: lEnd, size: refGap, pos: midPerp }
            ]
          };
        }
      }
      if (R) {
        const rStart = axis === 'x' ? R.l : R.t;
        const curGap = rStart - (pos + size);
        const delta = curGap - refGap;
        if (Math.abs(delta) <= SNAP_PX) {
          return {
            delta,
            badges: [
              { axis, start: aEnd, size: refGap, pos: refMid },
              { axis, start: pos + delta + size, size: refGap, pos: midPerp }
            ]
          };
        }
      }
    }
    return null;
  }

  function magicTidy() {
    const stage = getSlideStage();
    if (!stage) return 0;
    const items = Array.from(stage.querySelectorAll(ITEM_SEL)).filter(el => {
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
    if (!stage) { selectedEl = null; return; }
    const el = ev.target && ev.target.closest && ev.target.closest(ITEM_SEL);
    if (!el || !stage.contains(el)) {
      if (ev.target && ev.target.closest && !ev.target.closest('#kt-tidy-btn, #ktfix-bottom-dock')) {
        selectedEl = null;
      }
      return;
    }
    if (el.classList.contains('kkt-ppt-obj') && el.closest('#kkt-ppt-root')) return;
    if (ev.target.closest('.kkt-ppt-rz-handle, .kkt-txt-drag-grip')) return;

    const cs = getComputedStyle(el);
    if (cs.position === 'static') return;

    const hitEditable = ev.target && ev.target.closest && ev.target.closest('[contenteditable="true"]:not([contenteditable="false"])');
    if (!hitEditable && document.activeElement && document.activeElement.isContentEditable && !el.contains(document.activeElement)) {
      try { document.activeElement.blur(); } catch (_) {}
    }

    selectedEl = el;
    activeEl = el;
    moved = false;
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

    let rawDx = (ev.clientX - startClientX) / scale;
    let rawDy = (ev.clientY - startClientY) / scale;
    let lockX = false;
    let lockY = false;
    if (ev.shiftKey) {
      if (Math.abs(rawDx) >= Math.abs(rawDy)) {
        rawDy = 0;
        lockY = true;
      } else {
        rawDx = 0;
        lockX = true;
      }
    }

    let nextLeft = origLeft + rawDx;
    let nextTop = origTop + rawDy;
    const w = activeEl.offsetWidth || activeEl.getBoundingClientRect().width / scale;
    const h = activeEl.offsetHeight || activeEl.getBoundingClientRect().height / scale;

    const candX = [nextLeft, nextLeft + w / 2, nextLeft + w];
    const candY = [nextTop, nextTop + h / 2, nextTop + h];
    const gapBadges = [];

    let bestDx = null;
    let bestDistX = SNAP_PX + 0.001;
    if (!lockX) {
      for (const tx of targets.xs) {
        for (let i = 0; i < candX.length; i++) {
          const d = Math.abs(tx - candX[i]);
          if (d < bestDistX) {
            bestDistX = d;
            bestDx = tx - candX[i];
          }
        }
      }
      if (bestDx !== null) {
        nextLeft += bestDx;
      } else {
        const eqX = computeEqualGap('x', nextLeft, w, nextTop, h, targets.boxes);
        if (eqX) {
          nextLeft += eqX.delta;
          gapBadges.push(...eqX.badges);
        }
      }
    }

    let bestDy = null;
    let bestDistY = SNAP_PX + 0.001;
    if (!lockY) {
      for (const ty of targets.ys) {
        for (let i = 0; i < candY.length; i++) {
          const d = Math.abs(ty - candY[i]);
          if (d < bestDistY) {
            bestDistY = d;
            bestDy = ty - candY[i];
          }
        }
      }
      if (bestDy !== null) {
        nextTop += bestDy;
      } else {
        const eqY = computeEqualGap('y', nextTop, h, nextLeft, w, targets.boxes);
        if (eqY) {
          nextTop += eqY.delta;
          gapBadges.push(...eqY.badges);
        }
      }
    }

    const finalX = [nextLeft, nextLeft + w / 2, nextLeft + w];
    const finalY = [nextTop, nextTop + h / 2, nextTop + h];
    const vLines = (!lockX && bestDx !== null) ? targets.xs.filter(tx => finalX.some(cx => Math.abs(cx - tx) < 0.8)) : [];
    const hLines = (!lockY && bestDy !== null) ? targets.ys.filter(ty => finalY.some(cy => Math.abs(cy - ty) < 0.8)) : [];

    moved = true;
    activeEl.style.left = `${Math.round(nextLeft)}px`;
    activeEl.style.top = `${Math.round(nextTop)}px`;
    renderGuides(vLines.slice(0, 3), hLines.slice(0, 3), gapBadges);
  }, { passive: true });

  const finishDrag = () => {
    if (!activeEl) return;
    activeEl = null;
    if (overlay) {
      overlay.innerHTML = '';
      overlay.style.display = 'none';
    }
    if (moved) {
      moved = false;
      document.dispatchEvent(new CustomEvent('kaakitham:statechange', { detail: { source: 'smart-guides' } }));
    }
  };
  document.addEventListener('pointerup', finishDrag, true);
  document.addEventListener('pointercancel', finishDrag, true);

  document.addEventListener('keydown', (ev) => {
    if (!selectedEl || !selectedEl.isConnected || activeEl) return;
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const stepMap = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const dir = stepMap[ev.key];
    if (!dir) return;
    const ae = document.activeElement;
    if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT' || ae.isContentEditable)) return;
    const stage = getSlideStage();
    if (!stage || !stage.contains(selectedEl)) return;
    if (selectedEl.classList.contains('kkt-ppt-obj') && selectedEl.closest('#kkt-ppt-root')) return;

    ev.preventDefault();
    const mult = ev.shiftKey ? 10 : 1;
    const curL = parseFloat(selectedEl.style.left) || selectedEl.offsetLeft || 0;
    const curT = parseFloat(selectedEl.style.top) || selectedEl.offsetTop || 0;
    const nextL = Math.round(curL + dir[0] * mult);
    const nextT = Math.round(curT + dir[1] * mult);
    selectedEl.style.left = `${nextL}px`;
    selectedEl.style.top = `${nextT}px`;

    const sc = getScale(stage);
    const w = selectedEl.offsetWidth || selectedEl.getBoundingClientRect().width / sc;
    const h = selectedEl.offsetHeight || selectedEl.getBoundingClientRect().height / sc;
    const tInfo = collectTargets(stage, selectedEl);
    const vLines = tInfo.xs.filter(tx => [nextL, nextL + w / 2, nextL + w].some(cx => Math.abs(cx - tx) < 0.8));
    const hLines = tInfo.ys.filter(ty => [nextT, nextT + h / 2, nextT + h].some(cy => Math.abs(cy - ty) < 0.8));
    ensureOverlay(stage);
    renderGuides(vLines.slice(0, 3), hLines.slice(0, 3));
    clearTimeout(nudgeHideTm);
    nudgeHideTm = setTimeout(() => {
      if (overlay && !activeEl) { overlay.innerHTML = ''; overlay.style.display = 'none'; }
    }, 450);

    document.dispatchEvent(new CustomEvent('kaakitham:statechange', { detail: { source: 'smart-guides-nudge' } }));
  });

  function mountTidyBtn() {
    if (document.getElementById('kt-tidy-btn')) return;
    const docBtn = document.getElementById('kt-doctor-fab');
    const docRect = docBtn ? docBtn.getBoundingClientRect() : null;
    const leftPx = (docRect && docRect.width > 0) ? Math.round(docRect.right + 8) : 124;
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
    if (!btn || btn.classList.contains('ktfix-docked-pill')) return;
    const docBtn = document.getElementById('kt-doctor-fab');
    const docRect = docBtn ? docBtn.getBoundingClientRect() : null;
    if (docRect && docRect.width > 0) btn.style.left = `${Math.round(docRect.right + 8)}px`;
  });
})();