(() => {
  if (window.__ktaLoaded) return;
  window.__ktaLoaded = true;

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const isVis = el => !!(el && el.offsetParent !== null && el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0);

  const ANIMS = [
    { id: 'none', name: 'None', cat: 'None', opts: ['Default'], kf: '' },
    { id: 'replay', name: 'Replay', cat: 'Replay', opts: ['Default'], kf: 'ktaFade' },
    { id: 'rewind', name: 'Rewind', cat: 'Exit', opts: ['Default'], kf: 'ktaRewind' },
    { id: 'appear', name: 'Appear', cat: 'Entrance', opts: ['Instant'], kf: 'ktaAppear' },
    { id: 'fade', name: 'Fade', cat: 'Entrance', opts: ['Smoothly'], kf: 'ktaFade' },
    { id: 'fly', name: 'Fly In', cat: 'Entrance', opts: ['From Bottom','From Left','From Right','From Top'], kf: 'ktaFlyBottom' },
    { id: 'float', name: 'Float In', cat: 'Entrance', opts: ['Float Up','Float Down'], kf: 'ktaFloatIn' },
    { id: 'split', name: 'Split', cat: 'Entrance', opts: ['Horizontal Out','Vertical Out'], kf: 'ktaSplit' },
    { id: 'wipe', name: 'Wipe', cat: 'Entrance', opts: ['From Left','From Right','From Bottom'], kf: 'ktaWipeRight' },
    { id: 'shape', name: 'Shape', cat: 'Entrance', opts: ['Circle','Diamond'], kf: 'ktaShape' }
  ];
  const EXTRA_ANIMS = [
    { id: 'zoom', name: 'Zoom', cat: 'Entrance', opts: ['In'], kf: 'ktaZoom' },
    { id: 'bounce', name: 'Bounce', cat: 'Entrance', opts: ['Default'], kf: 'ktaBounce' },
    { id: 'pulse', name: 'Pulse', cat: 'Emphasis', opts: ['Default'], kf: 'ktaPulse' },
    { id: 'spin', name: 'Spin', cat: 'Emphasis', opts: ['360°'], kf: 'ktaSpin' },
    { id: 'floatOut', name: 'Float Out', cat: 'Exit', opts: ['Up'], kf: 'ktaFloatOut' }
  ];
  const ALL_ANIMS = [...ANIMS, ...EXTRA_ANIMS];
  const getAnim = id => ALL_ANIMS.find(a => a.id === id) || ANIMS[0];

  function starSvg(filled, extra = '') {
    return `<svg viewBox="0 0 24 24" fill="${filled ? '#22c55e' : 'none'}" stroke="${filled ? '#15803d' : '#64748b'}" stroke-width="1.6"><polygon points="12,2 15,9 22,9.5 16.5,14 18.2,21 12,17.2 5.8,21 7.5,14 2,9.5 9,9"/>${extra}</svg>`;
  }

  let selectedEl = null;
  let painterCfg = null;
  let activeMenuBtn = null;
  let paneOpen = false;
  const seqStore = {}; // slideIdx -> [{ el, id, name, anim, effect, trigger, duration, delay }]

  function toast(msg) {
    let t = document.getElementById('kta-toast');
    if (!t) { t = document.createElement('div'); t.id = 'kta-toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(t._tm); t._tm = setTimeout(() => t.classList.remove('show'), 2000);
  }

  function getSlideIdx() {
    if (typeof activePageIndex === 'number') return activePageIndex;
    if (typeof currentPageIndex === 'number') return currentPageIndex;
    return 0;
  }

  function getList() {
    const idx = getSlideIdx();
    if (!Array.isArray(seqStore[idx])) seqStore[idx] = [];
    seqStore[idx] = seqStore[idx].filter(it => it.el && it.el.isConnected);
    return seqStore[idx];
  }

  function getAnimatableFromEventTarget(t) {
    if (!t || t.closest('#kta-bar, #kta-menu, #kta-pane, header, nav, button')) return null;
    return t.closest('.msppt-object, .kth1-obj, .kth2-obj, .floating-box, .doc-page.ppt-slide .page-editable');
  }

  document.addEventListener('pointerdown', e => {
    const el = getAnimatableFromEventTarget(e.target);
    if (!el) return;
    selectedEl = el;
    if (painterCfg) {
      applyAnimation(el, painterCfg.anim, painterCfg.effect, painterCfg.trigger, painterCfg.duration, painterCfg.delay, true);
      painterCfg = null;
      document.getElementById('ktaPainterBtn')?.classList.remove('kta-active');
      toast('Animation pasted!');
    }
    syncRibbonToSelected();
  }, true);

  function elementLabel(el) {
    if (!el) return 'Element';
    if (el.dataset && (el.dataset.kth1Name || el.dataset.kth2Name)) return el.dataset.kth1Name || el.dataset.kth2Name;
    const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (txt) return txt.slice(0, 22);
    return el.classList.contains('page-editable') ? 'Slide Content' : 'Slide Object';
  }

  function keyframeFor(animId, effect) {
    if (animId === 'fly') {
      if (effect === 'From Left') return 'ktaFlyLeft';
      if (effect === 'From Right') return 'ktaFlyRight';
      if (effect === 'From Top') return 'ktaFlyTop';
      return 'ktaFlyBottom';
    }
    if (animId === 'wipe') {
      if (effect === 'From Right') return 'ktaWipeLeft';
      if (effect === 'From Bottom') return 'ktaWipeUp';
      return 'ktaWipeRight';
    }
    return getAnim(animId).kf || 'ktaFade';
  }

  function playOne(item, extraDelay = 0) {
    const el = item && item.el;
    if (!el || !el.isConnected || item.anim === 'none') return;
    const kf = keyframeFor(item.anim, item.effect);
    const dur = Math.max(0.15, Number(item.duration) || 0.75);
    const dly = Math.max(0, (Number(item.delay) || 0) + extraDelay);
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = `${kf} ${dur}s ease ${dly}s both`;
  }

  function previewAll() {
    const list = getList();
    if (!list.length) {
      // Fallback: preview active slide editable if nothing added yet
      const ed = document.querySelector('.doc-page.active-page .page-editable, .doc-page.ppt-slide .page-editable');
      if (ed) playOne({ el: ed, anim: 'fade', effect: 'Smoothly', duration: 0.75, delay: 0 });
      return toast('Select an object and pick an animation to build a sequence');
    }
    let acc = 0;
    list.forEach((it, idx) => {
      if (idx > 0 && it.trigger === 'after') {
        const prev = list[idx - 1];
        acc += (Number(prev.duration) || 0.75) + (Number(prev.delay) || 0);
      } else if (idx > 0 && it.trigger === 'click') {
        acc += 0.35;
      }
      playOne(it, acc);
    });
    toast(`Previewing ${list.length} animation${list.length === 1 ? '' : 's'}`);
  }

  function refreshBadges() {
    document.querySelectorAll('.kta-order-badge').forEach(b => b.remove());
    const list = getList();
    list.forEach((it, i) => {
      if (!it.el || !it.el.isConnected) return;
      if (getComputedStyle(it.el).position === 'static') it.el.style.position = 'relative';
      const b = document.createElement('span');
      b.className = 'kta-order-badge';
      b.textContent = String(i + 1);
      it.el.appendChild(b);
    });
    renderPane();
  }

  function getSelectedItem() {
    const list = getList();
    return list.find(it => it.el === selectedEl) || null;
  }

  function applyAnimation(el, animId, effect, trigger, duration, delay, addNew = false) {
    if (!el) return toast('Click a text box or shape on the slide first');
    const list = getList();
    if (animId === 'none') {
      const idx = list.findIndex(it => it.el === el);
      if (idx >= 0) list.splice(idx, 1);
      el.style.animation = '';
      if (el.dataset) delete el.dataset.mspptAnimation;
      refreshBadges();
      syncRibbonToSelected();
      return toast('Animation removed');
    }
    const def = getAnim(animId);
    const eff = effect || def.opts[0] || 'Default';
    let item = !addNew ? list.find(it => it.el === el) : null;
    if (!item) {
      item = {
        el,
        id: 'kta_' + Math.random().toString(36).slice(2, 7),
        name: elementLabel(el),
        anim: animId,
        effect: eff,
        trigger: trigger || 'click',
        duration: Number(duration) > 0 ? Number(duration) : 0.75,
        delay: Number(delay) >= 0 ? Number(delay) : 0
      };
      list.push(item);
    } else {
      item.anim = animId;
      item.effect = eff;
      if (trigger) item.trigger = trigger;
      if (duration !== undefined) item.duration = Number(duration) || 0.75;
      if (delay !== undefined) item.delay = Math.max(0, Number(delay) || 0);
    }
    if (el.dataset) el.dataset.mspptAnimation = animId;
    playOne(item, 0);
    refreshBadges();
    syncRibbonToSelected();
    toast(`${def.name} applied (${item.duration.toFixed(2)}s)`);
  }

  function moveSelected(delta) {
    const list = getList();
    const idx = list.findIndex(it => it.el === selectedEl);
    if (idx < 0) return toast('Select an animated object first');
    const target = idx + delta;
    if (target < 0 || target >= list.length) return;
    const [it] = list.splice(idx, 1);
    list.splice(target, 0, it);
    refreshBadges();
  }

  function closeMenu() {
    document.getElementById('kta-menu')?.classList.remove('open');
    activeMenuBtn = null;
  }

  function openMenu(anchor, builder) {
    let m = document.getElementById('kta-menu');
    if (!m) { m = document.createElement('div'); m.id = 'kta-menu'; document.body.appendChild(m); }
    if (activeMenuBtn === anchor && m.classList.contains('open')) return closeMenu();
    m.innerHTML = '';
    builder(m);
    const r = anchor.getBoundingClientRect();
    m.style.left = Math.min(window.innerWidth - 205, Math.max(8, r.left)) + 'px';
    m.style.top = Math.min(window.innerHeight - 80, r.bottom + 4) + 'px';
    m.classList.add('open');
    activeMenuBtn = anchor;
  }

  function addMi(m, label, fn, extra = '') {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'kta-mi';
    b.innerHTML = `<span>${esc(label)}</span>${extra ? `<span style="font-size:10px;color:#64748b">${esc(extra)}</span>` : ''}`;
    b.onclick = () => { closeMenu(); fn(); };
    m.appendChild(b);
  }
  const addMhdr = (m, t) => { const d = document.createElement('div'); d.className = 'kta-mhdr'; d.textContent = t; m.appendChild(d); };
  const addMsep = m => { const d = document.createElement('div'); d.className = 'kta-msep'; m.appendChild(d); };

  document.addEventListener('mousedown', e => {
    if (!e.target.closest('#kta-menu, #kta-bar')) closeMenu();
  });

  function renderPane() {
    const pane = document.getElementById('kta-pane');
    if (!pane) return;
    pane.classList.toggle('open', paneOpen);
    const body = pane.querySelector('.kta-pbody');
    if (!body) return;
    const list = getList();
    if (!list.length) {
      body.innerHTML = '<div style="padding:10px;color:#64748b;font-size:11px;">No animations on this slide yet. Select an object and click an effect above.</div>';
      return;
    }
    body.innerHTML = '';
    list.forEach((it, i) => {
      const row = document.createElement('div');
      row.className = 'kta-item' + (it.el === selectedEl ? ' sel' : '');
      row.innerHTML =
        `<span class="kta-badge">${i + 1}</span>` +
        `<div style="flex:1;min-width:0"><div style="font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(it.name)}</div>` +
        `<div style="font-size:10px;color:#64748b">${esc(getAnim(it.anim).name)} · ${esc(it.trigger)} · ${Number(it.duration).toFixed(2)}s</div></div>` +
        `<button type="button" class="kta-btn" title="Play">▶</button>` +
        `<button type="button" class="kta-btn" title="Remove">✕</button>`;
      const btns = row.querySelectorAll('button');
      btns[0].onclick = e => { e.stopPropagation(); playOne(it, 0); };
      btns[1].onclick = e => {
        e.stopPropagation();
        list.splice(i, 1);
        it.el.style.animation = '';
        refreshBadges();
      };
      row.onclick = () => { selectedEl = it.el; syncRibbonToSelected(); renderPane(); playOne(it, 0); };
      body.appendChild(row);
    });
  }

  function ensurePane() {
    if (document.getElementById('kta-pane')) return;
    const p = document.createElement('div');
    p.id = 'kta-pane';
    p.innerHTML =
      `<div class="kta-phdr"><span>Animation Pane</span><button type="button" class="kta-btn" id="ktaPaneClose">✕</button></div>` +
      `<div class="kta-pbody"></div>`;
    document.body.appendChild(p);
    document.getElementById('ktaPaneClose').onclick = () => { paneOpen = false; renderPane(); };
  }

  function syncRibbonToSelected() {
    const it = getSelectedItem();
    const curAnim = it ? it.anim : 'none';
    document.querySelectorAll('.kta-tile').forEach(t => t.classList.toggle('kta-active', t.dataset.anim === curAnim));
    const startSel = document.getElementById('ktaStartSel');
    const durIn = document.getElementById('ktaDurIn');
    const dlyIn = document.getElementById('ktaDelayIn');
    if (startSel) startSel.value = it ? it.trigger : 'click';
    if (durIn) durIn.value = it ? Number(it.duration).toFixed(2) : '0.75';
    if (dlyIn) dlyIn.value = it ? Number(it.delay).toFixed(2) : '0.00';
  }

  function mkGrp(label, content) {
    const g = document.createElement('div'); g.className = 'kta-grp';
    const r = document.createElement('div'); r.className = 'kta-rows';
    content.forEach(n => r.appendChild(n));
    const l = document.createElement('div'); l.className = 'kta-lbl'; l.textContent = label;
    g.append(r, l);
    return g;
  }

  function mkBtn(html, title, fn, cls = '', id = '') {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'kta-btn' + (cls ? ' ' + cls : '');
    if (id) b.id = id;
    b.innerHTML = html; b.title = title; b.onclick = fn;
    return b;
  }

  function buildBar() {
    ensurePane();
    const bar = document.createElement('div');
    bar.id = 'kta-bar';

    // 1. PREVIEW
    bar.appendChild(mkGrp('Preview', [
      mkBtn('<span style="font-size:18px">⭐</span><span>Preview</span>', 'Preview slide animations', previewAll, 'kta-tall')
    ]));

    // 2. ANIMATION GALLERY + EFFECT OPTIONS
    const gal = document.createElement('div');
    gal.className = 'kta-gallery';
    ANIMS.forEach(a => {
      const t = document.createElement('button');
      t.type = 'button';
      t.className = 'kta-tile';
      t.dataset.anim = a.id;
      t.title = a.name;
      t.innerHTML = `${starSvg(a.id !== 'none')}<span>${esc(a.name)}</span>`;
      t.onclick = () => {
        if (!selectedEl) {
          selectedEl = document.querySelector('.doc-page.active-page .page-editable, .doc-page.ppt-slide .page-editable');
        }
        applyAnimation(selectedEl, a.id, a.opts[0]);
      };
      gal.appendChild(t);
    });

    const effBtn = mkBtn('<span style="font-size:16px">⚙</span><span>Effect ▾</span>', 'Effect Options', () => {
      const it = getSelectedItem();
      const def = getAnim(it ? it.anim : 'fly');
      openMenu(effBtn, m => {
        addMhdr(m, `${def.name} Options`);
        def.opts.forEach(opt => addMi(m, opt, () => {
          if (!selectedEl) return toast('Select an animated object first');
          applyAnimation(selectedEl, def.id, opt);
        }));
      });
    }, 'kta-tall');

    bar.appendChild(mkGrp('Animation', [gal, effBtn]));

    // 3. ADVANCED ANIMATION
    const addAnimBtn = mkBtn('<span style="font-size:16px">★+</span><span>Add Anim ▾</span>', 'Add Animation', () => {
      openMenu(addAnimBtn, m => {
        addMhdr(m, 'Entrance');
        ['appear','fade','fly','float','split','wipe','shape','zoom','bounce'].forEach(id => {
          const a = getAnim(id);
          addMi(m, a.name, () => applyAnimation(selectedEl, a.id, a.opts[0], 'click', 0.75, 0, true));
        });
        addMsep(m); addMhdr(m, 'Emphasis');
        ['pulse','spin'].forEach(id => {
          const a = getAnim(id);
          addMi(m, a.name, () => applyAnimation(selectedEl, a.id, a.opts[0], 'click', 0.75, 0, true));
        });
        addMsep(m); addMhdr(m, 'Exit');
        ['floatOut','rewind'].forEach(id => {
          const a = getAnim(id);
          addMi(m, a.name, () => applyAnimation(selectedEl, a.id, a.opts[0], 'click', 0.75, 0, true));
        });
      });
    }, 'kta-tall');

    const trigBtn = mkBtn('⚡ Trigger ▾', 'Trigger timing', () => {
      openMenu(trigBtn, m => {
        [['On Click','click'],['With Previous','with'],['After Previous','after']].forEach(([l, v]) => {
          addMi(m, l, () => {
            const it = getSelectedItem();
            if (!it) return toast('Select an animated object first');
            it.trigger = v;
            syncRibbonToSelected();
            renderPane();
          });
        });
      });
    });

    const paintBtn = mkBtn('🖌 Painter', 'Animation Painter (copy & paste animation)', () => {
      const it = getSelectedItem();
      if (!painterCfg) {
        if (!it) return toast('Select an animated object first');
        painterCfg = { anim: it.anim, effect: it.effect, trigger: it.trigger, duration: it.duration, delay: it.delay };
        paintBtn.classList.add('kta-active');
        toast('Animation copied — click another object to apply');
      } else {
        painterCfg = null;
        paintBtn.classList.remove('kta-active');
      }
    }, '', 'ktaPainterBtn');

    const advCol = document.createElement('div');
    advCol.className = 'kta-col';
    advCol.append(
      mkBtn('☰ Animation Pane', 'Toggle Animation Pane', () => { paneOpen = !paneOpen; renderPane(); }),
      trigBtn,
      paintBtn
    );
    bar.appendChild(mkGrp('Advanced Animation', [addAnimBtn, advCol]));

    // 4. TIMING
    const startSel = document.createElement('select');
    startSel.id = 'ktaStartSel';
    startSel.className = 'kta-sel';
    startSel.innerHTML = '<option value="click">On Click</option><option value="with">With Previous</option><option value="after">After Previous</option>';
    startSel.onchange = () => {
      const it = getSelectedItem();
      if (it) { it.trigger = startSel.value; renderPane(); }
    };

    const durIn = document.createElement('input');
    durIn.id = 'ktaDurIn'; durIn.type = 'number'; durIn.className = 'kta-num';
    durIn.min = '0.15'; durIn.max = '10'; durIn.step = '0.25'; durIn.value = '0.75';
    durIn.onchange = () => {
      const it = getSelectedItem();
      if (it) { it.duration = Math.max(0.15, Number(durIn.value) || 0.75); renderPane(); }
    };

    const dlyIn = document.createElement('input');
    dlyIn.id = 'ktaDelayIn'; dlyIn.type = 'number'; dlyIn.className = 'kta-num';
    dlyIn.min = '0'; dlyIn.max = '10'; dlyIn.step = '0.25'; dlyIn.value = '0.00';
    dlyIn.onchange = () => {
      const it = getSelectedItem();
      if (it) { it.delay = Math.max(0, Number(dlyIn.value) || 0); renderPane(); }
    };

    const f1 = document.createElement('label'); f1.className = 'kta-field'; f1.append('Start:', startSel);
    const f2 = document.createElement('label'); f2.className = 'kta-field'; f2.append('Duration:', durIn, 's');
    const f3 = document.createElement('label'); f3.className = 'kta-field'; f3.append('Delay:', dlyIn, 's');
    const tCol = document.createElement('div'); tCol.className = 'kta-col'; tCol.append(f1, f2, f3);

    const rCol = document.createElement('div'); rCol.className = 'kta-col';
    rCol.append(
      mkBtn('▲ Move Earlier', 'Move animation earlier in sequence', () => moveSelected(-1)),
      mkBtn('▼ Move Later', 'Move animation later in sequence', () => moveSelected(1))
    );
    bar.appendChild(mkGrp('Timing', [tCol, rCol]));

    return bar;
  }

  function isPptAddonAllowed() {
    const ribbon = document.getElementById('mspptRibbon');
    if (!ribbon || ribbon.hidden) return false;
    if (!document.body.classList.contains('msppt-active')) return false;
    if (document.getElementById('kkt-ppt-root')) return false;
    if (window.KaakithamPptWorkspace && typeof window.KaakithamPptWorkspace.isActive === 'function' && window.KaakithamPptWorkspace.isActive()) return false;
    return true;
  }

  function hideAuxiliaryPanes() {
    closeMenu();
    paneOpen = false;
    const pane = document.getElementById('kta-pane');
    if (pane) pane.classList.remove('open');
    document.querySelectorAll('[data-kt-offset-owner="kta"]').forEach(el => {
      el.style.marginTop = '';
      delete el.dataset.ktOffsetOwner;
    });
  }

  function attachModeObservers() {
    if (typeof MutationObserver !== 'function') return;
    if (!document.body.dataset.ktaBodyObs) {
      document.body.dataset.ktaBodyObs = '1';
      new MutationObserver(() => syncBar()).observe(document.body, {
        attributes: true,
        attributeFilter: ['class'],
        childList: true
      });
    }
    const rib = document.getElementById('mspptRibbon');
    if (rib && !rib.dataset.ktaRibObs) {
      rib.dataset.ktaRibObs = '1';
      new MutationObserver(() => syncBar()).observe(rib, {
        attributes: true,
        attributeFilter: ['hidden', 'class', 'style']
      });
    }
  }

  function findAnimationsAnchor() {
    if (!isPptAddonAllowed()) return null;
    const sel = document.getElementById('mspptAnimation');
    if (!sel || !isVis(sel)) return null;
    let cur = sel.parentElement;
    while (cur && cur !== document.body) {
      if (cur.classList && (cur.classList.contains('msppt-panel') || cur.classList.contains('ribbon-panel'))) return cur;
      cur = cur.parentElement;
    }
    return sel.parentElement;
  }

  function syncBar() {
    attachModeObservers();
    const allowed = isPptAddonAllowed();
    const anchor = allowed ? findAnimationsAnchor() : null;
    let bar = document.getElementById('kta-bar');
    if (!allowed || !anchor) {
      if (bar) bar.classList.remove('kta-show');
      if (!allowed) hideAuxiliaryPanes();
      else closeMenu();
      return;
    }
    if (!bar) bar = buildBar();
    if (bar.previousElementSibling !== anchor) anchor.insertAdjacentElement('afterend', bar);
    bar.classList.add('kta-show');
    syncRibbonToSelected();
  }

  window.__ktaStatus = () => {
    const allowed = isPptAddonAllowed();
    const anchor = allowed ? findAnimationsAnchor() : null;
    const b = document.getElementById('kta-bar');
    const p = document.getElementById('kta-pane');
    const painter = document.getElementById('ktaPainterBtn');
    const r = b ? b.getBoundingClientRect() : null;
    return {
      allowed,
      hasAnchor: !!anchor,
      barOpen: !!(b && b.classList.contains('kta-show')),
      paneOpen: !!(p && p.classList.contains('open')),
      hasPainterBtn: !!painter,
      slideIdx: getSlideIdx(),
      seqCount: getList().length,
      rect: r ? { top: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) } : null
    };
  };

  document.addEventListener('click', () => setTimeout(syncBar, 60), true);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', syncBar);
  else syncBar();
  document.addEventListener('kaakitham:tabchange', () => { syncBar(); setTimeout(syncBar, 30); });
  document.addEventListener('kaakitham:modechange', () => { syncBar(); setTimeout(syncBar, 30); });
})();
