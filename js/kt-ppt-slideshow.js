(() => {
  if (window.__ktsLoaded) return;
  window.__ktsLoaded = true;

  const PPT_TABS = ['Home','Insert','Design','Transitions','Animations','Slide Show','Record','Review','View'];
  const STORE_KEY = 'kaakitham_ppt_slideshow_v1';
  const TR_KEY    = 'kaakitham_ppt_transitions_v1';

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
  const isVis = el => {
    if (!el || !document.body.contains(el)) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const fmtClock = sec => {
    const s = Math.max(0, Math.floor(sec || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    return (h > 0 ? String(h).padStart(2, '0') + ':' : '') + String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
  };

  const defaultState = () => ({
    hidden: {},
    timings: {},
    customShows: [],
    activeCustomId: '',
    setup: {
      showType: 'speaker',
      loop: false,
      noNarration: false,
      noAnimation: false,
      rangeMode: 'all',
      fromSlide: 1,
      toSlide: 1,
      advanceMode: 'timings',
      penColor: '#ef4444',
      laserColor: '#ef4444'
    },
    playNarrations: true,
    useTimings: true,
    showMediaControls: true,
    usePresenterView: true,
    monitor: 'auto'
  });

  let state = defaultState();
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
    state = Object.assign(defaultState(), saved, { setup: Object.assign(defaultState().setup, saved.setup || {}) });
  } catch {}
  const saveState = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch {} };

  const narrations = {}; // { [slideIdx]: { url, blob } }
  let collapsed = false;
  let renderedKey = '';
  let lastTab = 'Home';
  let activeMenuBtn = null;
  let shiftedTarget = null;
  let detectedMonitors = [];

  /* Toast */
  function toast(msg) {
    let t = document.getElementById('kts-toast');
    if (!t) { t = document.createElement('div'); t.id = 'kts-toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(t._tm); t._tm = setTimeout(() => t.classList.remove('show'), 2400);
  }

  /* Slide Helpers */
  function getAllCards() {
    const eds = Array.from(document.querySelectorAll('.page-editable'));
    const cards = eds.map(ed => ed.closest('.doc-page, .page-card, .slide-card, .slide-canvas, .page-wrapper, .page') || ed.parentElement).filter(Boolean);
    return Array.from(new Set(cards));
  }
  function getSlideIdx() {
    if (typeof activePageIndex === 'number') return activePageIndex;
    if (typeof currentPageIndex === 'number') return currentPageIndex;
    const eds = Array.from(document.querySelectorAll('.page-editable'));
    const act = document.querySelector('.doc-page.active-page .page-editable, .page-card.active .page-editable, .slide.active .page-editable, .page.active .page-editable');
    if (act) { const i = eds.indexOf(act); if (i >= 0) return i; }
    const vis = eds.findIndex(isVis);
    return vis >= 0 ? vis : 0;
  }
  function getSlideTitle(idx) {
    const card = getAllCards()[idx];
    if (!card) return 'Slide ' + (idx + 1);
    const txt = norm(card.querySelector('h1, h2, .page-editable')?.textContent || '');
    return txt ? txt.slice(0, 34) : ('Slide ' + (idx + 1));
  }
  function getSlideNotes(idx) {
    try {
      if (typeof pages !== 'undefined' && Array.isArray(pages) && pages[idx] && pages[idx].notes) {
        return String(pages[idx].notes);
      }
    } catch {}
    if (idx === getSlideIdx()) {
      const ta = Array.from(document.querySelectorAll('textarea')).find(t => /notes/i.test(t.placeholder || ''));
      if (ta && ta.value) return ta.value;
    }
    return '';
  }
  function getTransitionStore() {
    try { return JSON.parse(localStorage.getItem(TR_KEY) || '{}'); } catch { return {}; }
  }

  function applySlideBadges() {
    getAllCards().forEach((card, i) => {
      if (getComputedStyle(card).position === 'static') card.style.position = 'relative';
      card.querySelectorAll('.kts-hidden-badge, .kts-timing-badge').forEach(x => x.remove());
      const hid = !!state.hidden[i];
      card.classList.toggle('kts-card-hidden', hid);
      if (hid) {
        const b = document.createElement('div');
        b.className = 'kts-hidden-badge';
        b.textContent = 'Hidden Slide';
        card.appendChild(b);
      }
      if (state.timings[i] > 0) {
        const tb = document.createElement('div');
        tb.className = 'kts-timing-badge';
        tb.textContent = 'Timing: ' + state.timings[i].toFixed(1) + 's';
        card.appendChild(tb);
      }
    });
  }

  function cloneCleanSlide(idx) {
    const cards = getAllCards();
    const orig = cards[idx];
    if (!orig) {
      const blank = document.createElement('div');
      blank.style.cssText = 'width:960px;height:540px;background:#fff;display:grid;place-items:center;font-size:28px;color:#334155';
      blank.textContent = 'Slide ' + (idx + 1);
      return { el: blank, w: 960, h: 540 };
    }
    const r = orig.getBoundingClientRect();
    const w = Math.max(320, Math.round(r.width || 960));
    const h = Math.max(200, Math.round(r.height || 540));
    const cl = orig.cloneNode(true);
    cl.style.margin = '0';
    cl.style.width = w + 'px';
    cl.style.height = h + 'px';
    cl.style.maxWidth = 'none';
    cl.style.opacity = '1';
    cl.style.boxShadow = 'none';
    cl.classList.remove('kts-card-hidden','ktd-selected','ktp-selected');
    cl.querySelectorAll('.kth1-rz,.kth2-rz,.ktp-rz,.kth2-obj-tools,.ktp-obj-tools,.ktp-sec-badge,.kth1-sec-badge,.kts-hidden-badge,.kts-timing-badge,.ktt-fx-ov').forEach(x => x.remove());
    cl.querySelectorAll('.kth1-selected,.kth2-selected,.ktp-selected').forEach(x => x.classList.remove('kth1-selected','kth2-selected','ktp-selected'));
    cl.querySelectorAll('[contenteditable]').forEach(x => x.setAttribute('contenteditable', 'false'));
    cl.querySelectorAll('video, audio').forEach(m => {
      if (state.showMediaControls) m.setAttribute('controls', '');
      else m.removeAttribute('controls');
    });
    return { el: cl, w, h };
  }

  function buildSequence(kind, startIdx) {
    const total = Math.max(1, getAllCards().length);
    if (kind === 'custom') {
      const show = state.customShows.find(c => c.id === state.activeCustomId);
      if (show && show.slides.length) return show.slides.filter(i => i >= 0 && i < total);
    }
    let list = [];
    if (state.setup.rangeMode === 'custom' && kind !== 'current') {
      const show = state.customShows.find(c => c.id === state.activeCustomId);
      if (show && show.slides.length) return show.slides.filter(i => i >= 0 && i < total);
    }
    if (state.setup.rangeMode === 'range' && kind !== 'current') {
      const a = Math.max(0, Math.min(total - 1, (Number(state.setup.fromSlide) || 1) - 1));
      const b = Math.max(a, Math.min(total - 1, (Number(state.setup.toSlide) || total) - 1));
      for (let i = a; i <= b; i++) list.push(i);
    } else {
      for (let i = 0; i < total; i++) list.push(i);
    }
    const filtered = list.filter(i => !state.hidden[i] || (kind === 'current' && i === startIdx));
    return filtered.length ? filtered : [Math.max(0, Math.min(total - 1, startIdx || 0))];
  }

  function animateTransition(target, slideIdx) {
    if (state.setup.noAnimation) return;
    const tr = getTransitionStore()[slideIdx];
    if (!tr || !tr.id || tr.id === 'none') return;
    const ms = Math.max(200, Math.min(4000, Math.round((Number(tr.duration) || 0.8) * 1000)));
    const ease = 'cubic-bezier(0.22,1,0.36,1)';
    try {
      if (tr.id === 'fade' || tr.id === 'reveal' || tr.id === 'dissolve') target.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms, easing: 'ease' });
      else if (tr.id === 'push') target.animate([{ transform: 'translateY(100%)' }, { transform: 'translateY(0)' }], { duration: ms, easing: ease });
      else if (tr.id === 'cover') target.animate([{ transform: 'translateX(100%)' }, { transform: 'translateX(0)' }], { duration: ms, easing: ease });
      else if (tr.id === 'wipe') target.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: ms, easing: 'ease-in-out' });
      else if (tr.id === 'split') target.animate([{ clipPath: 'inset(0 50% 0 50%)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: ms, easing: ease });
      else if (tr.id === 'shape') target.animate([{ clipPath: 'circle(0% at 50% 50%)' }, { clipPath: 'circle(85% at 50% 50%)' }], { duration: ms, easing: ease });
      else if (tr.id === 'zoom' || tr.id === 'morph') target.animate([{ transform: 'scale(0.92)', opacity: 0.5 }, { transform: 'scale(1)', opacity: 1 }], { duration: ms, easing: ease });
      else if (tr.id === 'flip') target.animate([{ transform: 'perspective(900px) rotateY(85deg)', opacity: 0.4 }, { transform: 'perspective(900px) rotateY(0)', opacity: 1 }], { duration: ms, easing: ease });
    } catch {}
  }

  /* BroadcastChannel for Dual-Screen Audience Window */
  let bc = null;
  try { bc = new BroadcastChannel('kaakitham_show_sync'); } catch {}
  let audienceWin = null;
  function pushToAudience(idx, curtain) {
    if (!bc) return;
    const snap = cloneCleanSlide(idx);
    const styles = Array.from(document.querySelectorAll('style')).map(s => s.textContent || '').join('\n');
    bc.postMessage({ type: 'slide', idx, html: snap.el.outerHTML, w: snap.w, h: snap.h, curtain: curtain || '', styles });
  }
  function openAudienceWindow(currentIdx) {
    const w = window.open('', 'kaakitham_audience', 'width=1024,height=600');
    if (!w) { toast('Popup blocked — allow popups for Audience Window.'); return; }
    audienceWin = w;
    w.document.open();
    w.document.write('<!doctype html><html><head><meta charset="utf-8"/><title>Kaakitham Audience View</title><style>html,body{margin:0;height:100%;background:#000;overflow:hidden;display:grid;place-items:center;font-family:system-ui,sans-serif}#wrap{position:relative;overflow:hidden}#curt{position:fixed;inset:0;display:none;z-index:99}</style><style id="extStyles"></style></head><body><div id="wrap"></div><div id="curt"></div>' + '<' + '/body>' + '<' + '/html>');
    w.document.close();
    const audScript = w.document.createElement('script');
    audScript.textContent = `
      const bc = new BroadcastChannel('kaakitham_show_sync');
      function fit(){const wrap=document.getElementById('wrap');const el=wrap&&wrap.firstElementChild;if(!el)return;const rw=parseFloat(el.style.width)||960,rh=parseFloat(el.style.height)||540;const sc=Math.min(innerWidth/rw,innerHeight/rh);wrap.style.width=rw+'px';wrap.style.height=rh+'px';wrap.style.transform='scale('+sc+')';}
      bc.onmessage=e=>{const d=e.data;if(!d)return;if(d.type==='close'){window.close();return;}if(d.type==='slide'){const st=document.getElementById('extStyles');if(st&&!st.textContent)st.textContent=d.styles||'';document.getElementById('wrap').innerHTML=d.html;fit();const c=document.getElementById('curt');if(d.curtain){c.style.display='block';c.style.background=d.curtain;}else c.style.display='none';}};
      window.addEventListener('resize',fit);
    `;
    w.document.body.appendChild(audScript);
    setTimeout(() => pushToAudience(currentIdx, ''), 200);
    toast('Audience Window opened — drag it to Monitor 2');
  }

  /* Ink & Laser Drawing helper */
  function attachInk(container, canvas, laserDot, getTool) {
    let drawing = false;
    const resize = () => {
      canvas.width = container.clientWidth || 960;
      canvas.height = container.clientHeight || 540;
    };
    resize();
    const ctx = canvas.getContext('2d');
    const pt = e => {
      const r = canvas.getBoundingClientRect();
      return { x: (e.clientX - r.left) * (canvas.width / Math.max(1, r.width)), y: (e.clientY - r.top) * (canvas.height / Math.max(1, r.height)) };
    };
    canvas.onpointerdown = e => {
      const tool = getTool();
      if (tool !== 'pen' && tool !== 'highlighter') return;
      drawing = true;
      canvas.setPointerCapture(e.pointerId);
      const p = pt(e);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.globalAlpha = tool === 'highlighter' ? 0.36 : 1;
      ctx.strokeStyle = tool === 'highlighter' ? '#facc15' : (state.setup.penColor || '#ef4444');
      ctx.lineWidth = tool === 'highlighter' ? 18 : 3.5;
    };
    canvas.onpointermove = e => {
      const tool = getTool();
      if (tool === 'laser') {
        const r = canvas.getBoundingClientRect();
        laserDot.style.display = 'block';
        laserDot.style.color = state.setup.laserColor || '#ef4444';
        laserDot.style.background = state.setup.laserColor || '#ef4444';
        laserDot.style.left = (e.clientX - r.left) + 'px';
        laserDot.style.top = (e.clientY - r.top) + 'px';
      } else {
        laserDot.style.display = 'none';
      }
      if (!drawing) return;
      const p = pt(e);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    };
    canvas.onpointerup = () => { drawing = false; };
    canvas.onpointerleave = () => { drawing = false; laserDot.style.display = 'none'; };
    return {
      clear: () => ctx.clearRect(0, 0, canvas.width, canvas.height),
      resize
    };
  }

  /* Dropdown & Modal Helpers */
  function closeMenu() {
    const m = document.getElementById('kts-menu');
    if (m) m.classList.remove('open');
    activeMenuBtn = null;
  }
  function openMenu(anchor, builder) {
    let m = document.getElementById('kts-menu');
    if (!m) { m = document.createElement('div'); m.id = 'kts-menu'; document.body.appendChild(m); }
    if (activeMenuBtn === anchor && m.classList.contains('open')) { closeMenu(); return; }
    m.innerHTML = ''; builder(m);
    const r = anchor.getBoundingClientRect();
    m.style.left = Math.min(window.innerWidth - 235, Math.max(8, r.left)) + 'px';
    m.style.top = Math.min(window.innerHeight - 120, r.bottom + 4) + 'px';
    m.classList.add('open'); activeMenuBtn = anchor;
  }
  function addMi(m, label, fn, hint = '') {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'kts-mi';
    b.innerHTML = `<span>${esc(label)}</span>${hint ? `<span style="font-size:10px;color:#64748b">${esc(hint)}</span>` : ''}`;
    b.onmousedown = e => e.preventDefault();
    b.onclick = () => { closeMenu(); fn(); };
    m.appendChild(b);
  }
  const addMhdr = (m, t) => { const d = document.createElement('div'); d.className = 'kts-mhdr'; d.textContent = t; m.appendChild(d); };
  const addMsep = m => { const d = document.createElement('div'); d.className = 'kts-msep'; m.appendChild(d); };

  function openModal(title, builder) {
    let mod = document.getElementById('kts-modal');
    if (!mod) { mod = document.createElement('div'); mod.id = 'kts-modal'; document.body.appendChild(mod); }
    mod.innerHTML = '';
    const card = document.createElement('div'); card.className = 'kts-mcard';
    const hdr = document.createElement('div'); hdr.className = 'kts-mhdr2';
    hdr.innerHTML = `<span>${esc(title)}</span>`;
    const x = document.createElement('button'); x.type = 'button'; x.className = 'kts-btn-sm'; x.textContent = 'X';
    x.onclick = () => mod.classList.remove('open');
    hdr.appendChild(x);
    const body = document.createElement('div'); body.className = 'kts-mbody';
    const foot = document.createElement('div'); foot.className = 'kts-mfoot';
    builder(body, foot, () => mod.classList.remove('open'));
    card.append(hdr, body, foot);
    mod.appendChild(card);
    mod.onclick = e => { if (e.target === mod) mod.classList.remove('open'); };
    mod.classList.add('open');
  }

  /* Custom Slide Shows Manager */
  function openCustomShowsModal() {
    const total = Math.max(1, getAllCards().length);
    openModal('Custom Shows', (body, foot, close) => {
      const renderList = () => {
        body.innerHTML = '';
        const list = document.createElement('div'); list.className = 'kts-list-box';
        if (!state.customShows.length) list.innerHTML = '<div style="color:#64748b;padding:8px;text-align:center">No custom slide shows yet.</div>';
        state.customShows.forEach(cs => {
          const row = document.createElement('div'); row.className = 'kts-list-row';
          row.innerHTML = `<div><strong>${esc(cs.name)}</strong><div style="font-size:10px;color:#64748b">Slides: ${cs.slides.map(i => i + 1).join(', ')}</div></div>`;
          const act = document.createElement('div'); act.style.cssText = 'display:flex;gap:4px';
          const sh = document.createElement('button'); sh.className = 'kts-btn-sm'; sh.textContent = 'Show';
          sh.onclick = () => { state.activeCustomId = cs.id; saveState(); close(); launchShow({ mode: 'custom' }); };
          const rm = document.createElement('button'); rm.className = 'kts-btn-sm'; rm.textContent = 'Del';
          rm.onclick = () => { state.customShows = state.customShows.filter(x => x.id !== cs.id); if (state.activeCustomId === cs.id) state.activeCustomId = ''; saveState(); renderList(); };
          act.append(sh, rm); row.appendChild(act); list.appendChild(row);
        });
        body.appendChild(list);

        const fs = document.createElement('fieldset'); fs.className = 'kts-fieldset';
        fs.innerHTML = `<legend>Create New Custom Show</legend>
          <input class="kts-in" id="ktsCsName" placeholder="Show name (e.g. Executive Pitch)" />
          <div style="font-size:11px;color:#475569">Select slides to include:</div>
          <div style="display:grid;gap:4px;max-height:130px;overflow-y:auto" id="ktsCsSlides"></div>
          <button type="button" class="kts-pbtn primary" id="ktsCsAdd">Add Custom Show</button>`;
        body.appendChild(fs);
        const box = document.getElementById('ktsCsSlides');
        for (let i = 0; i < total; i++) {
          const l = document.createElement('label'); l.className = 'kts-chk';
          l.innerHTML = `<input type="checkbox" value="${i}" checked/> Slide ${i + 1}: ${esc(getSlideTitle(i))}`;
          box.appendChild(l);
        }
        document.getElementById('ktsCsAdd').onclick = () => {
          const name = (document.getElementById('ktsCsName').value || '').trim() || ('Custom Show ' + (state.customShows.length + 1));
          const slides = Array.from(box.querySelectorAll('input:checked')).map(c => Number(c.value));
          if (!slides.length) return toast('Pick at least one slide.');
          const id = 'cs_' + Math.random().toString(36).slice(2, 8);
          state.customShows.push({ id, name, slides });
          state.activeCustomId = id;
          saveState();
          renderList();
          toast('Saved custom show: ' + name);
        };
      };
      renderList();
      const cl = document.createElement('button'); cl.className = 'kts-pbtn'; cl.textContent = 'Close';
      cl.onclick = close; foot.appendChild(cl);
    });
  }

  /* Set Up Slide Show Modal */
  function openSetupModal() {
    const s = state.setup;
    const total = Math.max(1, getAllCards().length);
    openModal('Set Up Show', (body, foot, close) => {
      body.innerHTML = `
        <div class="kts-grid2">
          <fieldset class="kts-fieldset"><legend>Show type</legend>
            <label class="kts-chk"><input type="radio" name="ktsType" value="speaker"/> Presented by a speaker (full screen)</label>
            <label class="kts-chk"><input type="radio" name="ktsType" value="window"/> Browsed by an individual (window)</label>
            <label class="kts-chk"><input type="radio" name="ktsType" value="kiosk"/> Browsed at a kiosk (full screen)</label>
          </fieldset>
          <fieldset class="kts-fieldset"><legend>Show options</legend>
            <label class="kts-chk"><input type="checkbox" id="ktsOptLoop"/> Loop continuously until 'Esc'</label>
            <label class="kts-chk"><input type="checkbox" id="ktsOptNoNar"/> Show without narration</label>
            <label class="kts-chk"><input type="checkbox" id="ktsOptNoAnim"/> Show without animation</label>
            <div style="display:flex;gap:10px;align-items:center;font-size:11px;margin-top:2px">
              <label style="display:flex;gap:4px;align-items:center">Pen <input type="color" id="ktsPenClr" value="${s.penColor}"/></label>
              <label style="display:flex;gap:4px;align-items:center">Laser <input type="color" id="ktsLasClr" value="${s.laserColor}"/></label>
            </div>
          </fieldset>
        </div>
        <div class="kts-grid2">
          <fieldset class="kts-fieldset"><legend>Show slides</legend>
            <label class="kts-chk"><input type="radio" name="ktsRng" value="all"/> All</label>
            <label class="kts-chk"><input type="radio" name="ktsRng" value="range"/> From: <input type="number" class="kts-in" style="width:52px" id="ktsFr" min="1" max="${total}" value="${s.fromSlide}"/> To: <input type="number" class="kts-in" style="width:52px" id="ktsTo" min="1" max="${total}" value="${Math.max(1, s.toSlide || total)}"/></label>
            <label class="kts-chk"><input type="radio" name="ktsRng" value="custom"/> Custom show</label>
            <select class="kts-sel" id="ktsCsPick" style="min-width:0;width:100%"></select>
          </fieldset>
          <fieldset class="kts-fieldset"><legend>Advance slides</legend>
            <label class="kts-chk"><input type="radio" name="ktsAdv" value="manual"/> Manually</label>
            <label class="kts-chk"><input type="radio" name="ktsAdv" value="timings"/> Using timings, if present</label>
          </fieldset>
        </div>`;
      body.querySelectorAll('input[name="ktsType"]').forEach(r => { r.checked = r.value === s.showType; });
      body.querySelectorAll('input[name="ktsRng"]').forEach(r => { r.checked = r.value === s.rangeMode; });
      body.querySelectorAll('input[name="ktsAdv"]').forEach(r => { r.checked = r.value === s.advanceMode; });
      document.getElementById('ktsOptLoop').checked = !!s.loop;
      document.getElementById('ktsOptNoNar').checked = !!s.noNarration;
      document.getElementById('ktsOptNoAnim').checked = !!s.noAnimation;
      const pick = document.getElementById('ktsCsPick');
      if (!state.customShows.length) pick.innerHTML = '<option value="">(None saved)</option>';
      else state.customShows.forEach(cs => { const o = document.createElement('option'); o.value = cs.id; o.textContent = cs.name; pick.appendChild(o); });
      pick.value = state.activeCustomId;

      const cancel = document.createElement('button'); cancel.className = 'kts-pbtn'; cancel.textContent = 'Cancel'; cancel.onclick = close;
      const ok = document.createElement('button'); ok.className = 'kts-pbtn primary'; ok.textContent = 'OK';
      ok.onclick = () => {
        state.setup.showType = body.querySelector('input[name="ktsType"]:checked')?.value || 'speaker';
        state.setup.rangeMode = body.querySelector('input[name="ktsRng"]:checked')?.value || 'all';
        state.setup.advanceMode = body.querySelector('input[name="ktsAdv"]:checked')?.value || 'timings';
        state.setup.loop = document.getElementById('ktsOptLoop').checked;
        state.setup.noNarration = document.getElementById('ktsOptNoNar').checked;
        state.setup.noAnimation = document.getElementById('ktsOptNoAnim').checked;
        state.setup.fromSlide = Math.max(1, Number(document.getElementById('ktsFr').value) || 1);
        state.setup.toSlide = Math.max(state.setup.fromSlide, Number(document.getElementById('ktsTo').value) || total);
        state.setup.penColor = document.getElementById('ktsPenClr').value;
        state.setup.laserColor = document.getElementById('ktsLasClr').value;
        if (pick.value) state.activeCustomId = pick.value;
        saveState();
        close();
        toast('Slide Show settings saved');
      };
      foot.append(cancel, ok);
    });
  }

  /* Full-Screen Show Player + Rehearsal Mode */
  let showCtx = null;

  function launchShow({ mode = 'beginning', rehearse = false, startAt = null } = {}) {
    const startIdx = typeof startAt === 'number' ? startAt : (mode === 'current' ? getSlideIdx() : 0);
    if (!rehearse && state.usePresenterView && state.setup.showType === 'speaker' && mode !== 'force-full') {
      launchPresenterView(mode, startIdx);
      return;
    }
    const seq = buildSequence(mode, startIdx);
    let pos = (typeof startAt === 'number' || mode === 'current') ? Math.max(0, seq.indexOf(startIdx)) : 0;
    let tool = 'pointer';
    let curtain = '';
    let autoTm = null;
    let narAudio = null;
    let paused = false;
    let slideSec = 0, totalSec = 0;
    const captured = {};

    let ov = document.getElementById('kts-show');
    if (!ov) {
      ov = document.createElement('div'); ov.id = 'kts-show';
      ov.innerHTML = `
        <div class="kts-stage-wrap" id="ktsStWrap">
          <div class="kts-stage-inner" id="ktsStIn"></div>
          <canvas class="kts-ink-canvas" id="ktsInk"></canvas>
          <div class="kts-laser-dot" id="ktsLaser"></div>
          <div class="kts-curtain" id="ktsCurt"></div>
        </div>
        <div id="kts-reh-bar">
          <strong>Rehearse</strong>
          <button id="ktsRNext">Next →</button>
          <button id="ktsRPause">Pause</button>
          <span class="kts-timer-pill" id="ktsRSlideT">00:00</span>
          <button id="ktsRRep">Repeat</button>
          <span class="kts-timer-pill" id="ktsRTotalT">00:00</span>
          <button id="ktsRDone" style="background:#ea580c">Finish</button>
        </div>
        <div class="kts-hud" id="ktsHud">
          <button id="ktsHPrev">←</button>
          <span id="ktsHPos" style="font-weight:700;padding:0 5px">1 / 1</span>
          <button id="ktsHNext">→</button>
          <span class="kts-hud-sep"></span>
          <button data-tl="pointer" class="on">Ptr</button>
          <button data-tl="laser">Laser</button>
          <button data-tl="pen">Pen</button>
          <button data-tl="highlighter">Hilite</button>
          <button id="ktsHClr">Clear</button>
          <span class="kts-hud-sep"></span>
          <button id="ktsHBlk">Black</button>
          <button id="ktsHWht">White</button>
          <button id="ktsHGrid">Grid</button>
          <button id="ktsHPres">Presenter</button>
          <button id="ktsHExit">End</button>
        </div>
        <div id="kts-grid-ov">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <strong style="font-size:16px">All Slides</strong>
            <button class="kts-pbtn" id="ktsGridX">Close</button>
          </div>
          <div class="kts-grid-cards" id="ktsGridCards"></div>
        </div>`;
      document.body.appendChild(ov);
    }

    const wrap = document.getElementById('ktsStWrap');
    const inner = document.getElementById('ktsStIn');
    const ink = attachInk(wrap, document.getElementById('ktsInk'), document.getElementById('ktsLaser'), () => tool);
    const curt = document.getElementById('ktsCurt');
    const rehBar = document.getElementById('kts-reh-bar');

    ov.classList.toggle('window-mode', state.setup.showType === 'window');
    ov.classList.add('open');
    rehBar.classList.toggle('open', rehearse);

    if (state.setup.showType !== 'window' && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    }

    const stopNar = () => { if (narAudio) { try { narAudio.pause(); } catch {} narAudio = null; } };
    const rehIv = rehearse ? setInterval(() => {
      if (paused) return;
      slideSec++; totalSec++;
      document.getElementById('ktsRSlideT').textContent = fmtClock(slideSec);
      document.getElementById('ktsRTotalT').textContent = fmtClock(totalSec);
    }, 1000) : null;

    const finishShow = () => {
      clearTimeout(autoTm); clearInterval(rehIv); stopNar();
      if (rehearse) {
        captured[seq[pos]] = Math.max(1, slideSec);
        if (confirm(`Total time rehearsed: ${fmtClock(totalSec)}.\nDo you want to save the new slide timings?`)) {
          Object.assign(state.timings, captured);
          state.useTimings = true;
          saveState();
          applySlideBadges();
          toast('Slide timings saved (' + fmtClock(totalSec) + ')');
        }
      }
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      ov.classList.remove('open');
      rehBar.classList.remove('open');
      document.getElementById('kts-grid-ov').classList.remove('open');
      showCtx = null;
    };

    const drawSlide = () => {
      clearTimeout(autoTm); stopNar(); ink.clear();
      curtain = ''; curt.classList.remove('open');
      const realIdx = seq[pos];
      const snap = cloneCleanSlide(realIdx);
      const maxW = state.setup.showType === 'window' ? window.innerWidth - 90 : window.innerWidth;
      const maxH = state.setup.showType === 'window' ? window.innerHeight - 90 : window.innerHeight;
      const sc = Math.min(maxW / snap.w, maxH / snap.h);
      wrap.style.width = Math.round(snap.w * sc) + 'px';
      wrap.style.height = Math.round(snap.h * sc) + 'px';
      inner.style.width = snap.w + 'px';
      inner.style.height = snap.h + 'px';
      inner.style.transform = `scale(${sc})`;
      inner.innerHTML = '';
      inner.appendChild(snap.el);
      ink.resize();
      animateTransition(snap.el, realIdx);
      document.getElementById('ktsHPos').textContent = `${pos + 1} / ${seq.length}`;
      pushToAudience(realIdx, '');

      // Play slide narration if recorded
      if (!rehearse && state.playNarrations && !state.setup.noNarration && narrations[realIdx]) {
        try { narAudio = new Audio(narrations[realIdx].url); narAudio.play().catch(() => {}); } catch {}
      }
      // Auto-advance by timing
      if (!rehearse && state.useTimings && state.setup.advanceMode === 'timings') {
        const tr = getTransitionStore()[realIdx];
        const sec = state.timings[realIdx] || (tr && tr.afterEnabled ? tr.afterSec : 0) || 0;
        if (sec > 0) autoTm = setTimeout(() => step(1), Math.round(sec * 1000));
      }
    };

    const step = delta => {
      if (rehearse && delta > 0) captured[seq[pos]] = Math.max(1, slideSec);
      const next = pos + delta;
      if (next < 0) return;
      if (next >= seq.length) {
        if (!rehearse && (state.setup.loop || state.setup.showType === 'kiosk')) { pos = 0; drawSlide(); return; }
        finishShow(); return;
      }
      pos = next;
      if (rehearse) { slideSec = 0; document.getElementById('ktsRSlideT').textContent = '00:00'; }
      drawSlide();
    };

    const setCurtain = kind => {
      curtain = curtain === kind ? '' : kind;
      if (!curtain) curt.classList.remove('open');
      else {
        curt.style.background = curtain === 'black' ? '#000' : '#fff';
        curt.style.color = curtain === 'black' ? 'rgba(255,255,255,.45)' : 'rgba(15,23,42,.45)';
        curt.textContent = 'Press ' + (curtain === 'black' ? 'B' : 'W') + ' or click to resume';
        curt.classList.add('open');
      }
      pushToAudience(seq[pos], curtain === 'black' ? '#000' : curtain === 'white' ? '#fff' : '');
    };
    curt.onclick = () => setCurtain(curtain);

    const openGrid = () => {
      const gov = document.getElementById('kts-grid-ov');
      const box = document.getElementById('ktsGridCards'); box.innerHTML = '';
      const total = getAllCards().length;
      for (let i = 0; i < total; i++) {
        const b = document.createElement('button'); b.type = 'button';
        b.className = 'kts-gcard' + (seq[pos] === i ? ' cur' : '');
        const snap = cloneCleanSlide(i);
        const s = 220 / snap.w;
        b.innerHTML = `<div class="kts-gcard-prev"><div style="transform:scale(${s});transform-origin:top left;width:${snap.w}px;height:${snap.h}px">${snap.el.outerHTML}</div></div><div class="kts-gcard-cap"><span>Slide ${i + 1}</span><span>${state.hidden[i] ? 'Hidden' : ''}</span></div>`;
        b.onclick = () => {
          gov.classList.remove('open');
          const fi = seq.indexOf(i);
          if (fi >= 0) pos = fi; else { seq.splice(pos + 1, 0, i); pos++; }
          drawSlide();
        };
        box.appendChild(b);
      }
      gov.classList.add('open');
    };

    const setTool = t => {
      tool = t;
      ov.querySelectorAll('[data-tl]').forEach(b => b.classList.toggle('on', b.dataset.tl === t));
      document.getElementById('ktsInk').style.cursor = t === 'laser' ? 'none' : t === 'pointer' ? 'default' : 'crosshair';
    };

    // Wire HUD
    document.getElementById('ktsHPrev').onclick = () => step(-1);
    document.getElementById('ktsHNext').onclick = () => step(1);
    ov.querySelectorAll('[data-tl]').forEach(b => { b.onclick = () => setTool(b.dataset.tl); });
    document.getElementById('ktsHClr').onclick = () => ink.clear();
    document.getElementById('ktsHBlk').onclick = () => setCurtain('black');
    document.getElementById('ktsHWht').onclick = () => setCurtain('white');
    document.getElementById('ktsHGrid').onclick = openGrid;
    document.getElementById('ktsGridX').onclick = () => document.getElementById('kts-grid-ov').classList.remove('open');
    document.getElementById('ktsHPres').onclick = () => { const cur = seq[pos]; finishShow(); launchPresenterView('current', cur); };
    document.getElementById('ktsHExit').onclick = finishShow;
    document.getElementById('ktsRNext').onclick = () => step(1);
    document.getElementById('ktsRPause').onclick = e => { paused = !paused; e.target.textContent = paused ? 'Resume' : 'Pause'; };
    document.getElementById('ktsRRep').onclick = () => { slideSec = 0; document.getElementById('ktsRSlideT').textContent = '00:00'; };
    document.getElementById('ktsRDone').onclick = finishShow;

    wrap.onclick = e => {
      if (tool !== 'pointer' || state.setup.showType === 'kiosk') return;
      if (e.target.closest('video,audio,button,a')) return;
      step(1);
    };

    showCtx = { step, setCurtain, openGrid, clearInk: () => ink.clear(), exit: finishShow };
    setTool('pointer');
    drawSlide();
  }

  /* Presenter View Console */
  let pvCtx = null;
  function launchPresenterView(mode, startIdx) {
    const seq = buildSequence(mode, startIdx);
    let pos = mode === 'current' ? Math.max(0, seq.indexOf(startIdx)) : 0;
    let elapsed = 0, paused = false, noteSize = 16, tool = 'pointer', curtain = '';

    let pv = document.getElementById('kts-presenter');
    if (!pv) {
      pv = document.createElement('div'); pv.id = 'kts-presenter';
      pv.innerHTML = `
        <div class="kts-pv-top">
          <div style="display:flex;align-items:center;gap:10px">
            <strong>Presenter View</strong>
            <span class="kts-timer-pill" id="ktsPvTimer">00:00</span>
            <button id="ktsPvPause">Pause</button>
            <button id="ktsPvReset">Reset</button>
            <span id="ktsPvClock" style="color:#94a3b8;font-weight:600"></span>
          </div>
          <div style="display:flex;gap:7px">
            <button id="ktsPvAud">Pop-out Audience Window</button>
            <button id="ktsPvFull">Full Screen Only</button>
            <button id="ktsPvEnd" style="background:#dc2626;border-color:#ef4444">End Slide Show</button>
          </div>
        </div>
        <div class="kts-pv-main">
          <div class="kts-pv-left">
            <div class="kts-pv-stage">
              <div class="kts-stage-wrap" id="ktsPvWrap">
                <div class="kts-stage-inner" id="ktsPvIn"></div>
                <canvas class="kts-ink-canvas" id="ktsPvInk"></canvas>
                <div class="kts-laser-dot" id="ktsPvLas"></div>
              </div>
            </div>
            <div class="kts-pv-controls">
              <div style="display:flex;gap:5px">
                <button data-ptl="pointer" class="on">Pointer</button>
                <button data-ptl="laser">Laser</button>
                <button data-ptl="pen">Pen</button>
                <button data-ptl="highlighter">Hilite</button>
                <button id="ktsPvClr">Clear</button>
                <button id="ktsPvBlk">Black (B)</button>
              </div>
              <div style="display:flex;align-items:center;gap:8px">
                <button id="ktsPvPrev">← Prev</button>
                <strong id="ktsPvPos">1 of 1</strong>
                <button id="ktsPvNext">Next →</button>
              </div>
            </div>
          </div>
          <div class="kts-pv-right">
            <div class="kts-pv-next">
              <div style="font-size:11px;font-weight:700;color:#94a3b8">NEXT SLIDE</div>
              <div class="kts-pv-next-box" id="ktsPvNextBox"></div>
            </div>
            <div class="kts-pv-notes">
              <div class="kts-pv-notes-hdr">
                <span>SPEAKER NOTES</span>
                <div style="display:flex;gap:4px"><button id="ktsPvNA-">A-</button><button id="ktsPvNA+">A+</button></div>
              </div>
              <div class="kts-pv-notes-body" id="ktsPvNotes"></div>
            </div>
          </div>
        </div>`;
      document.body.appendChild(pv);
    }

    const wrap = document.getElementById('ktsPvWrap');
    const inner = document.getElementById('ktsPvIn');
    const ink = attachInk(wrap, document.getElementById('ktsPvInk'), document.getElementById('ktsPvLas'), () => tool);
    pv.classList.add('open');

    const iv = setInterval(() => {
      if (!paused) elapsed++;
      document.getElementById('ktsPvTimer').textContent = fmtClock(elapsed);
      document.getElementById('ktsPvClock').textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }, 1000);

    const draw = () => {
      ink.clear();
      const idx = seq[pos];
      const snap = cloneCleanSlide(idx);
      const stg = pv.querySelector('.kts-pv-stage').getBoundingClientRect();
      const sc = Math.min((Math.max(300, stg.width - 20)) / snap.w, (Math.max(200, stg.height - 20)) / snap.h);
      wrap.style.width = Math.round(snap.w * sc) + 'px';
      wrap.style.height = Math.round(snap.h * sc) + 'px';
      inner.style.width = snap.w + 'px';
      inner.style.height = snap.h + 'px';
      inner.style.transform = `scale(${sc})`;
      inner.innerHTML = ''; inner.appendChild(snap.el);
      ink.resize();
      document.getElementById('ktsPvPos').textContent = `Slide ${pos + 1} of ${seq.length}`;

      const nb = document.getElementById('ktsPvNextBox'); nb.innerHTML = '';
      if (pos + 1 < seq.length) {
        const ns = cloneCleanSlide(seq[pos + 1]);
        const nr = nb.getBoundingClientRect();
        const nsc = Math.min((Math.max(180, nr.width)) / ns.w, (Math.max(100, nr.height)) / ns.h);
        const hld = document.createElement('div');
        hld.style.cssText = `width:${ns.w}px;height:${ns.h}px;transform:scale(${nsc});transform-origin:top left`;
        hld.appendChild(ns.el); nb.appendChild(hld);
      } else {
        nb.innerHTML = '<div style="width:100%;height:100%;background:#020617;color:#94a3b8;display:grid;place-items:center;font-size:13px;font-weight:700">End of slide show</div>';
      }
      const notes = getSlideNotes(idx);
      const nBox = document.getElementById('ktsPvNotes');
      nBox.style.fontSize = noteSize + 'px';
      nBox.textContent = notes || 'No speaker notes for this slide.';
      pushToAudience(idx, curtain);
    };

    const step = d => {
      const n = pos + d;
      if (n < 0) return;
      if (n >= seq.length) { toast('End of presentation'); return; }
      pos = n; curtain = ''; draw();
    };
    const exit = () => {
      clearInterval(iv);
      if (bc) bc.postMessage({ type: 'close' });
      pv.classList.remove('open');
      pvCtx = null;
    };

    document.getElementById('ktsPvPrev').onclick = () => step(-1);
    document.getElementById('ktsPvNext').onclick = () => step(1);
    document.getElementById('ktsPvPause').onclick = e => { paused = !paused; e.target.textContent = paused ? 'Resume' : 'Pause'; };
    document.getElementById('ktsPvReset').onclick = () => { elapsed = 0; document.getElementById('ktsPvTimer').textContent = '00:00'; };
    document.getElementById('ktsPvNA-').onclick = () => { noteSize = Math.max(12, noteSize - 2); document.getElementById('ktsPvNotes').style.fontSize = noteSize + 'px'; };
    document.getElementById('ktsPvNA+').onclick = () => { noteSize = Math.min(34, noteSize + 2); document.getElementById('ktsPvNotes').style.fontSize = noteSize + 'px'; };
    document.getElementById('ktsPvClr').onclick = () => ink.clear();
    document.getElementById('ktsPvBlk').onclick = () => { curtain = curtain ? '' : '#000'; pushToAudience(seq[pos], curtain); toast(curtain ? 'Audience screen blacked out' : 'Audience screen resumed'); };
    document.getElementById('ktsPvAud').onclick = () => openAudienceWindow(seq[pos]);
    document.getElementById('ktsPvFull').onclick = () => { const cur = seq[pos]; exit(); launchShow({ mode: 'force-full', rehearse: false, startAt: cur }); };
    document.getElementById('ktsPvEnd').onclick = exit;
    pv.querySelectorAll('[data-ptl]').forEach(b => b.onclick = () => {
      tool = b.dataset.ptl;
      pv.querySelectorAll('[data-ptl]').forEach(x => x.classList.toggle('on', x === b));
      document.getElementById('ktsPvInk').style.cursor = tool === 'laser' ? 'none' : tool === 'pointer' ? 'default' : 'crosshair';
    });

    pvCtx = { step, exit, blackout: () => document.getElementById('ktsPvBlk').click() };
    if (state.monitor === 'popup') openAudienceWindow(seq[pos]);
    setTimeout(draw, 40);
  }

  /* Record Slide Show Studio */
  function launchRecorder(fromCurrent) {
    const total = Math.max(1, getAllCards().length);
    let idx = fromCurrent ? getSlideIdx() : 0;
    let recording = false, mr = null, micStream = null, camStream = null, chunks = [], secs = 0, iv = null, tool = 'pen';

    let ov = document.getElementById('kts-rec-ov');
    if (!ov) {
      ov = document.createElement('div'); ov.id = 'kts-rec-ov';
      ov.innerHTML = `
        <div class="kts-rec-top">
          <div style="display:flex;align-items:center;gap:8px">
            <button class="kts-rec-btn red" id="ktsRecGo">● Record</button>
            <button class="kts-rec-btn" id="ktsRecRep">▶ Replay</button>
            <span class="kts-timer-pill" id="ktsRecClk">00:00</span>
            <button class="kts-rec-btn" id="ktsRecClr">Clear Slide</button>
            <button class="kts-rec-btn" id="ktsRecDl">Save .webm</button>
          </div>
          <button class="kts-rec-btn" id="ktsRecX">Close Studio</button>
        </div>
        <div class="kts-rec-stage">
          <div class="kts-stage-wrap" id="ktsRcWrap">
            <div class="kts-stage-inner" id="ktsRcIn"></div>
            <canvas class="kts-ink-canvas" id="ktsRcInk"></canvas>
            <div class="kts-laser-dot" id="ktsRcLas"></div>
          </div>
          <div class="kts-rec-cam" id="ktsRcCam"><video id="ktsRcVid" autoplay playsinline muted></video></div>
        </div>
        <div class="kts-rec-bot">
          <div style="display:flex;align-items:center;gap:8px">
            <button class="kts-rec-btn" id="ktsRcPrev">← Prev</button>
            <strong id="ktsRcPos">Slide 1 / 1</strong>
            <button class="kts-rec-btn" id="ktsRcNext">Next →</button>
          </div>
          <div style="display:flex;align-items:center;gap:6px">
            <button class="kts-rec-btn" id="ktsRcPen" style="border-color:#ea580c">Pen</button>
            <button class="kts-rec-btn" id="ktsRcLasB">Laser</button>
            <button class="kts-rec-btn" id="ktsRcErase">Clear Ink</button>
            <button class="kts-dot-sw" style="background:#ef4444" data-rc="#ef4444"></button>
            <button class="kts-dot-sw" style="background:#22c55e" data-rc="#22c55e"></button>
            <button class="kts-dot-sw" style="background:#38bdf8" data-rc="#38bdf8"></button>
            <button class="kts-dot-sw" style="background:#facc15" data-rc="#facc15"></button>
          </div>
          <div style="display:flex;gap:6px">
            <button class="kts-rec-btn" id="ktsRcMic">Mic: Off</button>
            <button class="kts-rec-btn" id="ktsRcCamB">Cam: Off</button>
          </div>
        </div>`;
      document.body.appendChild(ov);
    }
    ov.classList.add('open');

    const wrap = document.getElementById('ktsRcWrap');
    const inner = document.getElementById('ktsRcIn');
    const ink = attachInk(wrap, document.getElementById('ktsRcInk'), document.getElementById('ktsRcLas'), () => tool);

    const draw = () => {
      ink.clear();
      const snap = cloneCleanSlide(idx);
      const stg = ov.querySelector('.kts-rec-stage').getBoundingClientRect();
      const sc = Math.min((Math.max(300, stg.width - 40)) / snap.w, (Math.max(200, stg.height - 40)) / snap.h);
      wrap.style.width = Math.round(snap.w * sc) + 'px';
      wrap.style.height = Math.round(snap.h * sc) + 'px';
      inner.style.width = snap.w + 'px';
      inner.style.height = snap.h + 'px';
      inner.style.transform = `scale(${sc})`;
      inner.innerHTML = ''; inner.appendChild(snap.el);
      ink.resize();
      document.getElementById('ktsRcPos').textContent = `Slide ${idx + 1} / ${total}`;
      document.getElementById('ktsRecDl').style.opacity = narrations[idx] ? '1' : '0.45';
    };

    const stopRec = () => {
      if (!recording) return;
      recording = false;
      clearInterval(iv);
      if (mr && mr.state !== 'inactive') mr.stop();
      if (secs > 0) { state.timings[idx] = secs; saveState(); applySlideBadges(); }
      document.getElementById('ktsRecGo').innerHTML = '● Record';
      toast('Saved slide ' + (idx + 1) + ' recording (' + secs + 's)');
    };

    document.getElementById('ktsRecGo').onclick = async () => {
      if (recording) { stopRec(); return; }
      secs = 0; document.getElementById('ktsRecClk').textContent = '00:00';
      if (!micStream) {
        try {
          micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          document.getElementById('ktsRcMic').textContent = 'Mic: On';
        } catch { toast('Recording timing only (mic unavailable).'); }
      }
      if (micStream) {
        chunks = [];
        try {
          mr = new MediaRecorder(micStream);
          const capIdx = idx;
          mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
          mr.onstop = () => {
            if (!chunks.length) return;
            const blob = new Blob(chunks, { type: 'audio/webm' });
            narrations[capIdx] = { url: URL.createObjectURL(blob), blob };
            document.getElementById('ktsRecDl').style.opacity = '1';
          };
          mr.start();
        } catch {}
      }
      recording = true;
      document.getElementById('ktsRecGo').innerHTML = '■ Stop';
      iv = setInterval(() => { secs++; document.getElementById('ktsRecClk').textContent = fmtClock(secs); }, 1000);
    };

    document.getElementById('ktsRecRep').onclick = () => {
      if (narrations[idx]) new Audio(narrations[idx].url).play().catch(() => {});
      else toast('No audio narration recorded for Slide ' + (idx + 1));
    };
    document.getElementById('ktsRecClr').onclick = () => {
      delete narrations[idx]; delete state.timings[idx]; saveState(); applySlideBadges();
      toast('Cleared narration & timing on Slide ' + (idx + 1));
      document.getElementById('ktsRecDl').style.opacity = '0.45';
    };
    document.getElementById('ktsRecDl').onclick = () => {
      const n = narrations[idx];
      if (!n) return toast('No recording on this slide.');
      const a = document.createElement('a'); a.href = n.url; a.download = `slide-${idx + 1}-narration.webm`; a.click();
    };
    document.getElementById('ktsRcPrev').onclick = () => { if (recording) stopRec(); idx = Math.max(0, idx - 1); draw(); };
    document.getElementById('ktsRcNext').onclick = () => { if (recording) stopRec(); idx = Math.min(total - 1, idx + 1); draw(); };
    document.getElementById('ktsRcPen').onclick = () => { tool = 'pen'; };
    document.getElementById('ktsRcLasB').onclick = () => { tool = 'laser'; };
    document.getElementById('ktsRcErase').onclick = () => ink.clear();
    ov.querySelectorAll('[data-rc]').forEach(d => d.onclick = () => { state.setup.penColor = d.dataset.rc; tool = 'pen'; });
    document.getElementById('ktsRcMic').onclick = async e => {
      if (micStream) { micStream.getTracks().forEach(t => t.stop()); micStream = null; e.target.textContent = 'Mic: Off'; return; }
      try { micStream = await navigator.mediaDevices.getUserMedia({ audio: true }); e.target.textContent = 'Mic: On'; }
      catch { toast('Microphone permission denied.'); }
    };
    document.getElementById('ktsRcCamB').onclick = async e => {
      const box = document.getElementById('ktsRcCam');
      if (camStream) { camStream.getTracks().forEach(t => t.stop()); camStream = null; box.classList.remove('open'); e.target.textContent = 'Cam: Off'; return; }
      try {
        camStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        document.getElementById('ktsRcVid').srcObject = camStream;
        box.classList.add('open'); e.target.textContent = 'Cam: On';
      } catch { toast('Camera permission denied.'); }
    };
    document.getElementById('ktsRecX').onclick = () => {
      if (recording) stopRec();
      if (micStream) micStream.getTracks().forEach(t => t.stop());
      if (camStream) camStream.getTracks().forEach(t => t.stop());
      document.getElementById('ktsRcCam').classList.remove('open');
      ov.classList.remove('open');
    };
    setTimeout(draw, 40);
  }

  /* Ribbon UI Builder */
  function mkBtn(svg, label, title, onClick, cls = '') {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'kts-btn' + (cls ? ' ' + cls : '');
    b.title = title;
    b.innerHTML = `${svg}<span>${label}</span>`;
    b.onmousedown = e => e.preventDefault();
    b.onclick = onClick;
    return b;
  }
  function mkGrp(label, el) {
    const g = document.createElement('div'); g.className = 'kts-grp';
    const r = document.createElement('div'); r.className = 'kts-row';
    if (Array.isArray(el)) el.forEach(x => r.appendChild(x)); else r.appendChild(el);
    const l = document.createElement('div'); l.className = 'kts-lbl'; l.textContent = label;
    g.append(r, l); return g;
  }

  function renderRibbon() {
    const bar = document.getElementById('kts-bar');
    if (!bar) return;
    const idx = getSlideIdx();
    bar.innerHTML = '';
    bar.classList.toggle('kts-collapsed', collapsed);

    if (collapsed) {
      const sp = document.createElement('span');
      sp.style.cssText = 'font-size:11px;font-weight:700;color:#64748b';
      sp.textContent = 'MS PowerPoint Slide Show Tools (hidden)';
      bar.appendChild(sp);
      const edge = document.createElement('div'); edge.className = 'kts-edge';
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'kts-btn-sm'; btn.textContent = 'Show +';
      btn.onclick = () => { collapsed = false; renderedKey = ''; renderRibbon(); syncBar(); };
      edge.appendChild(btn); bar.appendChild(edge);
      return;
    }

    // 1. START SLIDE SHOW
    const csBtn = mkBtn(
      `<svg viewBox="0 0 24 24" fill="none" stroke="#156082" stroke-width="1.6"><rect x="3" y="4" width="18" height="12" rx="1.5" fill="#dbeafe"/><path d="M12 16v4M8 20h8" stroke="#475569"/><rect x="7" y="7" width="4" height="6" fill="#0284c7"/><rect x="13" y="7" width="4" height="6" fill="#f97316"/></svg>`,
      'Custom Slide<br>Show ▾', 'Custom Slide Shows', () => openMenu(csBtn, m => {
        if (state.customShows.length) {
          addMhdr(m, 'Saved Shows');
          state.customShows.forEach(cs => addMi(m, cs.name, () => { state.activeCustomId = cs.id; saveState(); launchShow({ mode: 'custom' }); }, cs.slides.length + ' slides'));
          addMsep(m);
        }
        addMi(m, 'Custom Shows...', openCustomShowsModal);
      })
    );
    bar.appendChild(mkGrp('Start Slide Show', [
      mkBtn(`<svg viewBox="0 0 24 24" fill="none" stroke="#196b24" stroke-width="1.6"><rect x="3" y="4" width="18" height="12" rx="1.5" fill="#dcfce7"/><path d="M12 16v4M8 20h8" stroke="#475569"/><polygon points="10,7 16,10 10,13" fill="#16a34a" stroke="#166534"/></svg>`, 'From<br>Beginning', 'Start from Beginning (F5)', () => launchShow({ mode: 'beginning' })),
      mkBtn(`<svg viewBox="0 0 24 24" fill="none" stroke="#156082" stroke-width="1.6"><rect x="3" y="4" width="18" height="12" rx="1.5" fill="#e0f2fe"/><path d="M12 16v4M8 20h8" stroke="#475569"/><path d="M6 8h7M6 11h10" stroke="#0284c7"/></svg>`, 'From<br>Current Slide', 'Start from Current Slide (Shift+F5)', () => launchShow({ mode: 'current' })),
      csBtn
    ]));

    // 2. SET UP
    const recBtn = mkBtn(
      `<svg viewBox="0 0 24 24" fill="none" stroke="#475569" stroke-width="1.6"><rect x="3" y="4" width="15" height="12" rx="1.5" fill="#e0f2fe"/><circle cx="17" cy="16" r="4.5" fill="#ef4444" stroke="#991b1b"/></svg>`,
      'Record ▾', 'Record Slide Show', () => openMenu(recBtn, m => {
        addMi(m, 'Record from Current Slide...', () => launchRecorder(true));
        addMi(m, 'Record from Beginning...', () => launchRecorder(false));
        addMsep(m);
        addMi(m, 'Clear All Slide Timings', () => { state.timings = {}; saveState(); applySlideBadges(); toast('Cleared all timings'); });
      })
    );
    const hideBtn = mkBtn(
      `<svg viewBox="0 0 24 24" fill="none" stroke="#156082" stroke-width="1.6"><rect x="4" y="4" width="16" height="16" rx="1.5" fill="#f8fafc"/><path d="M4 20L20 4" stroke="#94a3b8"/><polygon points="4,20 20,4 20,20" fill="#bae6fd" opacity=".7"/></svg>`,
      'Hide<br>Slide', 'Toggle Hide Slide in Show', () => {
        if (state.hidden[idx]) delete state.hidden[idx]; else state.hidden[idx] = true;
        saveState(); applySlideBadges(); renderedKey = ''; renderRibbon();
        toast(state.hidden[idx] ? `Slide ${idx + 1} hidden` : `Slide ${idx + 1} visible`);
      }, state.hidden[idx] ? 'kts-active' : ''
    );
    const chkCol = document.createElement('div'); chkCol.className = 'kts-chk-col';
    [['playNarrations','Play Narrations'],['useTimings','Use Timings'],['showMediaControls','Show Media Controls']].forEach(([key, lbl]) => {
      const l = document.createElement('label'); l.className = 'kts-chk';
      const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !!state[key];
      cb.onchange = () => { state[key] = cb.checked; saveState(); toast(`${lbl}: ${cb.checked ? 'On' : 'Off'}`); };
      l.append(cb, lbl); chkCol.appendChild(l);
    });
    bar.appendChild(mkGrp('Set Up', [
      mkBtn(`<svg viewBox="0 0 24 24" fill="none" stroke="#156082" stroke-width="1.6"><rect x="3" y="4" width="18" height="13" rx="1.5" fill="#e0f2fe"/><path d="M7 8h6M7 11h10" stroke="#0284c7"/><circle cx="17.5" cy="17" r="3" fill="#fff" stroke="#475569"/></svg>`, 'Set Up<br>Slide Show', 'Set Up Slide Show options', openSetupModal),
      hideBtn,
      mkBtn(`<svg viewBox="0 0 24 24" fill="none" stroke="#475569" stroke-width="1.6"><rect x="3" y="4" width="15" height="12" rx="1.5" fill="#f8fafc"/><circle cx="17" cy="16" r="4.5" fill="#dbeafe" stroke="#156082"/><path d="M17 13.5V16l1.8 1.2" stroke="#156082"/></svg>`, 'Rehearse<br>Timings', 'Rehearse slide timings', () => launchShow({ mode: 'beginning', rehearse: true })),
      recBtn,
      chkCol
    ]));

    // 3. MONITORS
    const mCol = document.createElement('div'); mCol.className = 'kts-mon-col';
    const mRow = document.createElement('div'); mRow.className = 'kts-mon-row';
    const mSel = document.createElement('select'); mSel.className = 'kts-sel';
    const addOpt = (v, t) => { const o = document.createElement('option'); o.value = v; o.textContent = t; mSel.appendChild(o); };
    addOpt('auto', 'Automatic');
    addOpt('primary', 'Primary Monitor');
    addOpt('popup', 'Pop-out Audience Window');
    detectedMonitors.forEach((m, i) => addOpt('scr_' + i, m.label || ('Monitor ' + (i + 1))));
    addOpt('detect', 'Detect Monitors...');
    mSel.value = detectedMonitors.length && state.monitor.startsWith('scr_') ? state.monitor : (['auto','primary','popup'].includes(state.monitor) ? state.monitor : 'auto');
    mSel.onchange = async () => {
      if (mSel.value === 'detect') {
        if (window.getScreenDetails) {
          try {
            const sd = await window.getScreenDetails();
            detectedMonitors = sd.screens || [];
            toast(`Detected ${detectedMonitors.length} monitor(s)`);
            renderedKey = ''; renderRibbon(); return;
          } catch { toast('Monitor permission denied; use Pop-out Audience Window.'); }
        } else {
          toast('Browser does not support monitor API; use Pop-out Audience Window.');
        }
        mSel.value = state.monitor; return;
      }
      state.monitor = mSel.value; saveState();
      toast('Monitor mode: ' + mSel.options[mSel.selectedIndex].text);
    };
    mRow.innerHTML = '<span>Monitor:</span>'; mRow.appendChild(mSel);
    const pvLbl = document.createElement('label'); pvLbl.className = 'kts-chk';
    const pvCb = document.createElement('input'); pvCb.type = 'checkbox'; pvCb.checked = !!state.usePresenterView;
    pvCb.onchange = () => { state.usePresenterView = pvCb.checked; saveState(); toast('Presenter View: ' + (pvCb.checked ? 'On' : 'Off')); };
    pvLbl.append(pvCb, 'Use Presenter View');
    mCol.append(mRow, pvLbl);
    bar.appendChild(mkGrp('Monitors', [mCol]));

    const edge = document.createElement('div'); edge.className = 'kts-edge';
    const hb = document.createElement('button'); hb.type = 'button'; hb.className = 'kts-btn-sm'; hb.textContent = 'Hide -';
    hb.onclick = () => { collapsed = true; renderedKey = ''; renderRibbon(); syncBar(); };
    edge.appendChild(hb); bar.appendChild(edge);
  }

  /* Tab Detection & Non-Clipping Fixed Docking */
  function findPptTabStrip() {
    const btns = Array.from(document.querySelectorAll('button, [role="tab"]')).filter(b =>
      !b.closest('#kts-bar,#kts-menu,#kts-modal,#kts-show,#kts-presenter,#kts-rec-ov,#ktd-bar,#ktt-bar,#ktp-bar') &&
      PPT_TABS.includes(norm(b.textContent)) && isVis(b)
    );
    if (btns.length < 4) return null;
    const map = new Map();
    btns.forEach(b => {
      let cur = b.parentElement;
      for (let d = 0; cur && cur !== document.body && d < 4; d++, cur = cur.parentElement) {
        const arr = map.get(cur) || [];
        if (!arr.includes(b)) arr.push(b);
        map.set(cur, arr);
      }
    });
    let best = null, bestScore = 1e9;
    map.forEach((arr, el) => {
      const names = arr.map(x => norm(x.textContent));
      if (arr.length >= 4 && names.includes('Slide Show') && names.includes('Home')) {
        const sc = el.querySelectorAll('*').length;
        if (sc < bestScore) { bestScore = sc; best = { el, btns: arr }; }
      }
    });
    return best;
  }

  function parseRgb(s) {
    const m = String(s || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
    return m ? { r:+m[1], g:+m[2], b:+m[3], a:m[4] === undefined ? 1 : +m[4] } : null;
  }
  function detectActiveTab(strip) {
    for (const b of strip.btns) {
      if (b.getAttribute('aria-selected') === 'true' || b.getAttribute('data-active') === 'true' || /\b(active|selected|current)\b/i.test(b.className)) {
        return norm(b.textContent);
      }
    }
    let best = null, max = 0;
    for (const b of strip.btns) {
      const cs = getComputedStyle(b); let sc = 0;
      const bc = parseRgb(cs.borderBottomColor); const bw = parseFloat(cs.borderBottomWidth) || 0;
      if (bc && bc.a > 0.2 && bw >= 1.5) sc += (bc.r - bc.b) + bw * 20;
      const fc = parseRgb(cs.color);
      if (fc && fc.a > 0.2) sc += Math.max(0, fc.r - fc.b) * 0.8;
      if (sc > max) { max = sc; best = norm(b.textContent); }
    }
    return (max > 25 && best) ? best : lastTab;
  }
  function findRibbonRow(stripEl) {
    const sr = stripEl.getBoundingClientRect();
    let best = stripEl, p = stripEl;
    for (let i = 0; i < 3 && p && p !== document.body; i++, p = p.parentElement) {
      let sib = p.nextElementSibling;
      while (sib) {
        if (!['kts-bar','ktd-bar','ktt-bar','ktp-bar'].includes(sib.id) && isVis(sib)) {
          const r = sib.getBoundingClientRect();
          if (r.top >= sr.bottom - 6 && r.top <= sr.bottom + 14 && r.height >= 26 && r.height <= 130 && r.width >= window.innerWidth * 0.5) {
            best = sib; break;
          }
        }
        sib = sib.nextElementSibling;
      }
      if (best !== stripEl) break;
    }
    return best;
  }

  function isPptAddonAllowed() {
    const ribbon = document.getElementById('mspptRibbon');
    if (!ribbon || ribbon.hidden) return false;
    if (!document.body.classList.contains('msppt-active')) return false;
    if (document.getElementById('kkt-ppt-root')) return false;
    if (window.KaakithamPptWorkspace && typeof window.KaakithamPptWorkspace.isActive === 'function' && window.KaakithamPptWorkspace.isActive()) return false;
    return true;
  }

  function attachModeObservers() {
    if (typeof MutationObserver !== 'function') return;
    if (!document.body.dataset.ktsBodyObs) {
      document.body.dataset.ktsBodyObs = '1';
      new MutationObserver(() => syncBar()).observe(document.body, {
        attributes: true,
        attributeFilter: ['class'],
        childList: true
      });
    }
    const rib = document.getElementById('mspptRibbon');
    if (rib && !rib.dataset.ktsRibObs) {
      rib.dataset.ktsRibObs = '1';
      new MutationObserver(() => syncBar()).observe(rib, {
        attributes: true,
        attributeFilter: ['hidden', 'class', 'style']
      });
    }
  }

  function setWorkspaceOffset(ribbonBottom, heightPx) {
    if (shiftedTarget && document.body.contains(shiftedTarget) && shiftedTarget.dataset.ktOffsetOwner === 'kts') {
      shiftedTarget.style.marginTop = '';
      delete shiftedTarget.dataset.ktOffsetOwner;
    }
    if (!heightPx) {
      document.querySelectorAll('[data-kt-offset-owner="kts"]').forEach(el => {
        el.style.marginTop = '';
        delete el.dataset.ktOffsetOwner;
      });
    }
    shiftedTarget = null;
    if (!heightPx) return;
    const target = Array.from(document.querySelectorAll('div, aside, section, main')).find(el => {
      if (!isVis(el) || ['kts-bar','ktd-bar','ktt-bar','ktp-bar'].includes(el.id)) return false;
      const r = el.getBoundingClientRect();
      return r.top >= ribbonBottom - 4 && r.top <= ribbonBottom + 18 && r.width >= window.innerWidth * 0.75 && r.height >= 220;
    });
    if (target && (!target.dataset.ktOffsetOwner || target.dataset.ktOffsetOwner === 'kts')) {
      target.style.marginTop = heightPx + 'px';
      target.dataset.ktOffsetOwner = 'kts';
      shiftedTarget = target;
    }
  }

  function syncBar() {
    attachModeObservers();
    const allowed = isPptAddonAllowed();
    const strip = allowed ? findPptTabStrip() : null;
    let bar = document.getElementById('kts-bar');
    if (!allowed || !strip) {
      if (bar) { bar.classList.remove('kts-open'); bar.style.display = 'none'; }
      closeMenu();
      setWorkspaceOffset(0, 0);
      return;
    }
    const active = detectActiveTab(strip);
    if (active !== 'Slide Show') {
      if (bar) { bar.classList.remove('kts-open'); bar.style.display = 'none'; }
      closeMenu();
      renderedKey = '';
      setWorkspaceOffset(0, 0);
      return;
    }
    if (bar) bar.style.display = '';
    if (!bar) { bar = document.createElement('div'); bar.id = 'kts-bar'; document.body.appendChild(bar); }
    else if (bar.parentElement !== document.body) document.body.appendChild(bar);
    const row = findRibbonRow(strip.el);
    const bottom = Math.round(row.getBoundingClientRect().bottom);
    bar.style.top = bottom + 'px';

    const idx = getSlideIdx();
    const key = `${idx}|${state.hidden[idx] ? 1 : 0}|${collapsed ? 1 : 0}|${detectedMonitors.length}`;
    if (renderedKey !== key) { renderedKey = key; renderRibbon(); }
    bar.classList.add('kts-open');
    setWorkspaceOffset(bottom, Math.round(bar.getBoundingClientRect().height));
    applySlideBadges();
  }

  window.__ktsStatus = () => {
    const s = isPptAddonAllowed() ? findPptTabStrip() : null;
    const b = document.getElementById('kts-bar');
    const r = b ? b.getBoundingClientRect() : null;
    return { allowed: isPptAddonAllowed(), hasStrip: !!s, activeTab: s ? detectActiveTab(s) : null, barOpen: b ? b.classList.contains('kts-open') : false, slideIdx: getSlideIdx(), hiddenCount: Object.keys(state.hidden).length, customShows: state.customShows.length, rect: r ? { top:Math.round(r.top), w:Math.round(r.width), h:Math.round(r.height) } : null };
  };

  document.addEventListener('click', e => {
    const b = e.target.closest('button, [role="tab"]');
    if (b && !b.closest('#kts-bar,#kts-menu,#kts-modal,#kts-show,#kts-presenter,#kts-rec-ov')) {
      const t = norm(b.textContent);
      if (PPT_TABS.includes(t)) lastTab = t;
    }
    setTimeout(syncBar, 60);
  }, true);
  document.addEventListener('mousedown', e => {
    if (!e.target.closest('#kts-menu, #kts-bar')) closeMenu();
  });
  document.addEventListener('keydown', e => {
    if (showCtx) {
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown' || e.key === 'Enter') { e.preventDefault(); showCtx.step(1); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp' || e.key === 'Backspace') { e.preventDefault(); showCtx.step(-1); }
      else if (e.key.toLowerCase() === 'b') showCtx.setCurtain('black');
      else if (e.key.toLowerCase() === 'w') showCtx.setCurtain('white');
      else if (e.key.toLowerCase() === 'g') showCtx.openGrid();
      else if (e.key.toLowerCase() === 'e') showCtx.clearInk();
      else if (e.key === 'Escape') showCtx.exit();
      return;
    }
    if (pvCtx) {
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); pvCtx.step(1); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); pvCtx.step(-1); }
      else if (e.key.toLowerCase() === 'b') pvCtx.blackout();
      else if (e.key === 'Escape') pvCtx.exit();
      return;
    }
    // F5 / Shift+F5 shortcuts when PPT ribbon is open (use Ctrl+Shift+R to hard refresh)
    if (e.key === 'F5' && !e.ctrlKey && !e.metaKey && isPptAddonAllowed() && findPptTabStrip()) {
      e.preventDefault();
      launchShow({ mode: e.shiftKey ? 'current' : 'beginning' });
    }
  });
  window.addEventListener('resize', () => { renderedKey = ''; syncBar(); });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', syncBar);
  else syncBar();
  document.addEventListener('kaakitham:tabchange', () => { syncBar(); setTimeout(syncBar, 30); });
  document.addEventListener('kaakitham:modechange', () => { syncBar(); setTimeout(syncBar, 30); });
})();
