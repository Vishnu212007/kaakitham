(() => {
  if (window.__kth2Loaded) return;
  window.__kth2Loaded = true;

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const uid = p => p + '_' + Math.random().toString(36).slice(2, 8);
  const DEFAULT_PHOTO = 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?w=1200';
  const ICONS = {
    Tech: ['🚀','💻','⚙️','🤖','🔌','📡','🧠','🔒','⚡','🖥️','📱','🛠️'],
    Charts: ['📊','📈','📉','🎯','🏆','⭐','💡','✅','🔥','📌','🗂️','💼'],
    Arrows: ['➡️','⬅️','⬆️','⬇️','↗️','🔄','➕','✖️','❓','❗','🔗','🌍']
  };
  const SYMBOLS = ['∑','∏','∫','√','∞','≈','≠','≤','≥','±','×','÷','Δ','Ω','μ','π','θ','λ','α','β','γ','°','∠','⊥','∥','→','↔','⇒','©','®','™','₹','€','£','§'];
  const EQUATIONS = [
    ['Ohm’s Law', 'V = I × R'],
    ['Quadratic', 'x = (−b ± √(b² − 4ac)) / 2a'],
    ['Summation', '∑(xᵢ − μ)² / N'],
    ['Integral', '∫ f(x) dx = F(b) − F(a)'],
    ['Power / Energy', 'E = mc²   |   P = V × I'],
    ['Nyquist Rate', 'fₛ ≥ 2 · fₘₐₓ'],
    ['Efficiency', 'η = (Pₒᵤₜ / Pᵢₙ) × 100%'],
    ['Delay (RC)', 'τ = R × C']
  ];

  let selectedObj = null;
  let activeMenuBtn = null;
  let lastEditable = null;
  let lastRange = null;
  let activeRec = null;
  let recChunks = [];
  let recTimer = null;

  const isVis = el => !!(el && el.offsetParent !== null && el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0);
  const safeUrl = (raw, allowData = false) => {
    const v = String(raw || '').trim();
    if (!v) return '';
    if (allowData && /^data:(image|audio|video)\/[a-zA-Z0-9+.-]+;base64,/i.test(v)) return v;
    if (/^blob:/i.test(v)) return v;
    try {
      const u = new URL(v, location.href);
      return (u.protocol === 'https:' || u.protocol === 'http:' || u.protocol === 'mailto:') ? u.href : '';
    } catch { return ''; }
  };

  function toast(msg) {
    let t = document.getElementById('kth2-toast');
    if (!t) { t = document.createElement('div'); t.id = 'kth2-toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(t._tm); t._tm = setTimeout(() => t.classList.remove('show'), 2400);
  }

  function playChime() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.connect(g); g.connect(ctx.destination);
      o.frequency.setValueAtTime(523, ctx.currentTime);
      o.frequency.setValueAtTime(659, ctx.currentTime + 0.1);
      g.gain.setValueAtTime(0.08, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      o.start(); o.stop(ctx.currentTime + 0.36);
    } catch {}
  }

  document.addEventListener('selectionchange', () => {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const node = sel.anchorNode;
    const el = node && (node.nodeType === 1 ? node : node.parentElement);
    if (!el || el.closest('#kth2-bar, #kth2-menu, #kth2-modal')) return;
    const ed = el.closest('.page-editable, [contenteditable="true"]');
    if (ed) { lastEditable = ed; try { lastRange = sel.getRangeAt(0).cloneRange(); } catch {} }
  });

  function getActiveEditable() {
    if (lastEditable && document.body.contains(lastEditable) && isVis(lastEditable)) return lastEditable;
    return document.querySelector('.doc-page.active-page .page-editable, .page-card.active .page-editable, .slide.active .page-editable, .page.active .page-editable, .page-editable');
  }
  function getActiveSlideCard() {
    const ed = getActiveEditable();
    if (!ed) return null;
    const card = ed.closest('.doc-page, .page-card, .slide-card, .slide-canvas, .page-wrapper, .page') || ed.parentElement;
    if (card && getComputedStyle(card).position === 'static') card.style.position = 'relative';
    return card;
  }
  function getSlideIdx() {
    if (typeof activePageIndex === 'number') return activePageIndex;
    if (typeof currentPageIndex === 'number') return currentPageIndex;
    const eds = Array.from(document.querySelectorAll('.page-editable'));
    const i = eds.indexOf(getActiveEditable());
    return i >= 0 ? i : 0;
  }
  function switchToSlide(oneBasedIdx) {
    const idx = Math.max(0, oneBasedIdx - 1);
    const thumbs = Array.from(document.querySelectorAll('.thumb-card, .slide-thumb, .thumb, [data-slide-idx], [data-page-idx]'));
    if (thumbs[idx]) { thumbs[idx].click(); toast(`Jumped to Slide ${idx + 1}`); return; }
    const eds = document.querySelectorAll('.page-editable');
    if (eds[idx]) { eds[idx].scrollIntoView({ behavior: 'smooth', block: 'center' }); eds[idx].focus(); toast(`Slide ${idx + 1}`); }
    else toast(`Slide ${oneBasedIdx} not found`);
  }
  function insertInlineHtml(html) {
    const ed = getActiveEditable();
    if (!ed) return toast('Click inside a slide first.');
    ed.focus();
    const sel = window.getSelection();
    if (lastRange && ed.contains(lastRange.commonAncestorContainer)) {
      sel.removeAllRanges(); sel.addRange(lastRange);
    }
    try {
      if (!document.execCommand('insertHTML', false, html)) ed.insertAdjacentHTML('beforeend', html);
    } catch { ed.insertAdjacentHTML('beforeend', html); }
    ed.dispatchEvent(new Event('input', { bubbles: true }));
  }

  /* Draggable/Resizable Floating Slide Object */
  function selectObj(obj) {
    if (selectedObj && selectedObj !== obj) selectedObj.classList.remove('kth2-selected');
    selectedObj = obj || null;
    if (selectedObj) selectedObj.classList.add('kth2-selected');
  }
  function wireObj(obj) {
    if (obj.dataset.kth2Wired) return;
    obj.dataset.kth2Wired = '1';
    const rz = obj.querySelector('.kth2-rz');
    obj.addEventListener('mousedown', e => {
      if (e.target === rz) return;
      if (e.target.closest('button, input, textarea, select, video, audio, a, [contenteditable="true"]')) {
        selectObj(obj);
        return;
      }
      e.stopPropagation();
      selectObj(obj);
      const sx = e.clientX, sy = e.clientY;
      const ox = parseFloat(obj.style.left) || 0, oy = parseFloat(obj.style.top) || 0;
      const move = ev => {
        obj.style.left = Math.round(ox + (ev.clientX - sx)) + 'px';
        obj.style.top = Math.round(oy + (ev.clientY - sy)) + 'px';
      };
      const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); };
      window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
    });
    if (rz) {
      rz.addEventListener('mousedown', e => {
        e.stopPropagation(); e.preventDefault();
        const sx = e.clientX, sy = e.clientY, ow = obj.offsetWidth, oh = obj.offsetHeight;
        const move = ev => {
          obj.style.width = Math.max(60, Math.round(ow + (ev.clientX - sx))) + 'px';
          obj.style.height = Math.max(40, Math.round(oh + (ev.clientY - sy))) + 'px';
        };
        const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); };
        window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
      });
    }
    const delBtn = obj.querySelector('[data-kth2-del]');
    if (delBtn) delBtn.onclick = ev => {
      ev.stopPropagation();
      obj.querySelectorAll('video').forEach(v => {
        if (v.srcObject) { try { v.srcObject.getTracks().forEach(t => t.stop()); } catch {} }
      });
      obj.remove();
      if (selectedObj === obj) selectedObj = null;
    };
    const dupBtn = obj.querySelector('[data-kth2-dup]');
    if (dupBtn) dupBtn.onclick = ev => {
      ev.stopPropagation();
      const clone = obj.cloneNode(true);
      clone.id = uid('kth2o');
      clone.style.left = ((parseFloat(obj.style.left) || 40) + 18) + 'px';
      clone.style.top = ((parseFloat(obj.style.top) || 40) + 18) + 'px';
      delete clone.dataset.kth2Wired;
      obj.parentElement.appendChild(clone);
      wireObj(clone); selectObj(clone);
    };
  }

  function addSlideObj(innerHtml, w = 260, h = 150, name = 'Object', extraTool = null) {
    const card = getActiveSlideCard();
    if (!card) { toast('Open a slide first.'); return null; }
    const obj = document.createElement('div');
    obj.className = 'kth2-obj';
    obj.id = uid('kth2o');
    obj.dataset.kth2Name = name;
    obj.style.left = Math.max(20, Math.round((card.clientWidth - w) / 2)) + 'px';
    obj.style.top = Math.max(20, Math.round((card.clientHeight - h) / 2)) + 'px';
    obj.style.width = w + 'px';
    obj.style.height = h + 'px';
    obj.innerHTML = `<div class="kth2-obj-tools">${extraTool ? `<button type="button" data-kth2-extra title="${esc(extraTool.title)}">${extraTool.label}</button>` : ''}<button type="button" data-kth2-dup title="Duplicate">⧉</button><button type="button" data-kth2-del title="Delete">✕</button></div>${innerHtml}<div class="kth2-rz"></div>`;
    card.appendChild(obj);
    wireObj(obj);
    if (extraTool && extraTool.onClick) {
      obj.querySelector('[data-kth2-extra]').onclick = ev => { ev.stopPropagation(); extraTool.onClick(obj); };
    }
    selectObj(obj);
    return obj;
  }

  /* Menu & Modal helpers */
  function closeMenu() {
    const m = document.getElementById('kth2-menu');
    if (m) m.classList.remove('open');
    activeMenuBtn = null;
  }
  function openMenu(anchor, builder) {
    let m = document.getElementById('kth2-menu');
    if (!m) { m = document.createElement('div'); m.id = 'kth2-menu'; document.body.appendChild(m); }
    if (activeMenuBtn === anchor && m.classList.contains('open')) { closeMenu(); return; }
    m.innerHTML = '';
    builder(m);
    const r = anchor.getBoundingClientRect();
    m.style.left = Math.min(window.innerWidth - 220, Math.max(8, r.left)) + 'px';
    m.style.top = Math.min(window.innerHeight - 90, r.bottom + 4) + 'px';
    m.classList.add('open');
    activeMenuBtn = anchor;
  }
  function addMi(menu, label, fn, hint = '') {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'kth2-mi';
    b.innerHTML = `<span>${esc(label)}</span>${hint ? `<span style="font-size:10px;color:#64748b">${esc(hint)}</span>` : ''}`;
    b.onmousedown = e => e.preventDefault();
    b.onclick = () => { closeMenu(); fn(); };
    menu.appendChild(b);
  }
  const addMhdr = (menu, t) => { const d = document.createElement('div'); d.className = 'kth2-mhdr'; d.textContent = t; menu.appendChild(d); };
  const addMsep = menu => { const d = document.createElement('div'); d.className = 'kth2-msep'; menu.appendChild(d); };

  function openModal(title, builder) {
    let mod = document.getElementById('kth2-modal');
    if (!mod) { mod = document.createElement('div'); mod.id = 'kth2-modal'; document.body.appendChild(mod); }
    mod.innerHTML = '';
    const card = document.createElement('div'); card.className = 'kth2-mcard';
    const hdr = document.createElement('div'); hdr.className = 'kth2-mh';
    hdr.innerHTML = `<span>${esc(title)}</span>`;
    const cl = document.createElement('button'); cl.type = 'button'; cl.className = 'kth2-btn kth2-sm'; cl.textContent = '✕';
    cl.onclick = () => mod.classList.remove('open');
    hdr.appendChild(cl);
    const body = document.createElement('div'); body.className = 'kth2-mb';
    builder(body, () => mod.classList.remove('open'));
    card.append(hdr, body); mod.appendChild(card);
    mod.onclick = e => { if (e.target === mod) mod.classList.remove('open'); };
    mod.classList.add('open');
  }

  document.addEventListener('mousedown', e => {
    if (!e.target.closest('#kth2-menu, #kth2-bar')) closeMenu();
    if (!e.target.closest('.kth2-obj, #kth2-bar, #kth2-menu, #kth2-modal')) selectObj(null);
  });

  /* Helper: file picker */
  function pickFile(accept, multiple, onFiles) {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = accept; inp.multiple = !!multiple;
    inp.onchange = () => { if (inp.files && inp.files.length) onFiles(Array.from(inp.files)); };
    inp.click();
  }

  /* Helper: Table insertion */
  function buildTableHtml(rows, cols, floating = false) {
    let h = `<table class="kth2-tbl" style="height:${floating ? '100%' : 'auto'}"><thead><tr>`;
    for (let c = 0; c < cols; c++) h += `<th contenteditable="true">Col ${c + 1}</th>`;
    h += `</tr></thead><tbody>`;
    for (let r = 1; r < rows; r++) {
      h += '<tr>';
      for (let c = 0; c < cols; c++) h += `<td contenteditable="true">Cell</td>`;
      h += '</tr>';
    }
    h += '</tbody></table>';
    if (floating) addSlideObj(h, Math.min(620, cols * 120), Math.min(340, rows * 44), 'Table');
    else insertInlineHtml(h);
    toast(`Inserted ${rows}×${cols} table`);
  }

  /* Helper: YouTube embed conversion */
  function toYoutubeEmbed(url) {
    const m = String(url).match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i);
    return m ? `https://www.youtube-nocookie.com/embed/${m[1]}` : '';
  }

  /* Helper: Canvas Chart generator */
  function openChartModal() {
    openModal('Insert Chart', (body, close) => {
      body.innerHTML = `
        <label>Chart Type
          <select class="kth2-sel" id="kth2ChType"><option value="bar">Bar Chart</option><option value="line">Line Chart</option><option value="pie">Pie / Donut Chart</option></select>
        </label>
        <label>Title <input class="kth2-in" id="kth2ChTitle" value="Quarterly Results" /></label>
        <label>Labels (comma-separated) <input class="kth2-in" id="kth2ChLabels" value="Q1, Q2, Q3, Q4" /></label>
        <label>Values (comma-separated) <input class="kth2-in" id="kth2ChVals" value="42, 78, 61, 105" /></label>
        <canvas id="kth2ChPrev" width="400" height="210" style="width:100%;border:1px solid #e2e8f0;border-radius:8px;background:#fff"></canvas>
        <div class="kth2-mrow"><button class="kth2-pbtn primary" id="kth2ChGo">Insert Chart</button></div>`;
      const draw = () => {
        const c = document.getElementById('kth2ChPrev'), ctx = c.getContext('2d');
        const type = document.getElementById('kth2ChType').value;
        const title = document.getElementById('kth2ChTitle').value || 'Chart';
        const labels = document.getElementById('kth2ChLabels').value.split(',').map(s => s.trim()).filter(Boolean);
        const vals = document.getElementById('kth2ChVals').value.split(',').map(v => Number(v.trim()) || 0);
        const cols = ['#2563eb','#ea580c','#059669','#7c3aed','#0891b2','#db2777'];
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
        ctx.fillStyle = '#0f172a'; ctx.font = 'bold 15px system-ui'; ctx.fillText(title, 16, 24);
        const max = Math.max(1, ...vals);
        if (type === 'bar') {
          const bw = Math.max(18, Math.min(52, (c.width - 60) / Math.max(1, vals.length) - 12));
          vals.forEach((v, i) => {
            const x = 36 + i * (bw + 16), h = (v / max) * 125, y = 172 - h;
            ctx.fillStyle = cols[i % cols.length]; ctx.fillRect(x, y, bw, h);
            ctx.fillStyle = '#0f172a'; ctx.font = '11px system-ui'; ctx.textAlign = 'center';
            ctx.fillText(String(v), x + bw / 2, y - 5);
            ctx.fillText((labels[i] || `#${i+1}`).slice(0, 8), x + bw / 2, 190);
          });
          ctx.textAlign = 'left';
        } else if (type === 'line') {
          ctx.strokeStyle = '#cbd5e1'; ctx.beginPath(); ctx.moveTo(32, 172); ctx.lineTo(c.width - 20, 172); ctx.stroke();
          ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 3; ctx.beginPath();
          vals.forEach((v, i) => {
            const x = 44 + (i * (c.width - 80)) / Math.max(1, vals.length - 1);
            const y = 172 - (v / max) * 125;
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          });
          ctx.stroke();
          ctx.fillStyle = '#ea580c';
          vals.forEach((v, i) => {
            const x = 44 + (i * (c.width - 80)) / Math.max(1, vals.length - 1);
            const y = 172 - (v / max) * 125;
            ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#0f172a'; ctx.font = '11px system-ui'; ctx.textAlign = 'center';
            ctx.fillText(String(v), x, y - 9); ctx.fillText((labels[i] || `#${i+1}`).slice(0, 8), x, 190);
            ctx.fillStyle = '#ea580c';
          });
          ctx.textAlign = 'left';
        } else {
          const sum = vals.reduce((a, b) => a + Math.max(0, b), 0) || 1;
          let ang = -Math.PI / 2;
          vals.forEach((v, i) => {
            const slice = (Math.max(0, v) / sum) * Math.PI * 2;
            ctx.fillStyle = cols[i % cols.length];
            ctx.beginPath(); ctx.moveTo(130, 114); ctx.arc(130, 114, 68, ang, ang + slice); ctx.closePath(); ctx.fill();
            ang += slice;
            ctx.fillRect(230, 56 + i * 22, 12, 12);
            ctx.fillStyle = '#0f172a'; ctx.font = '12px system-ui';
            ctx.fillText(`${labels[i] || 'Item'}: ${v}`, 248, 66 + i * 22);
          });
          ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(130, 114, 28, 0, Math.PI * 2); ctx.fill();
        }
      };
      ['kth2ChType','kth2ChTitle','kth2ChLabels','kth2ChVals'].forEach(id => document.getElementById(id).oninput = draw);
      draw();
      document.getElementById('kth2ChGo').onclick = () => {
        const src = document.getElementById('kth2ChPrev').toDataURL('image/png');
        addSlideObj(`<img src="${src}" style="width:100%;height:100%;object-fit:contain;background:#fff;border-radius:10px;border:1px solid #cbd5e1;pointer-events:none" alt="Chart"/>`, 420, 224, 'Chart');
        close(); toast('Chart inserted');
      };
    });
  }

  /* Helper: Header & Footer modal */
  function openHeaderFooterModal() {
    openModal('Header & Footer', (body, close) => {
      body.innerHTML = `
        <label>Header text <input class="kth2-in" id="kth2HfHead" placeholder="e.g. Kaakitham Presentation" /></label>
        <label>Footer text <input class="kth2-in" id="kth2HfFoot" value="Prepared with Kaakitham" /></label>
        <div class="kth2-mrow"><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="kth2HfDate" checked/> Date & Time</label>
        <label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="kth2HfNum" checked/> Slide Number</label></div>
        <div class="kth2-mrow">
          <button class="kth2-pbtn" id="kth2HfOne">Apply Slide</button>
          <button class="kth2-pbtn primary" id="kth2HfAll">Apply to All</button>
        </div>`;
      const apply = all => {
        const head = document.getElementById('kth2HfHead').value.trim();
        const foot = document.getElementById('kth2HfFoot').value.trim();
        const showDate = document.getElementById('kth2HfDate').checked;
        const showNum = document.getElementById('kth2HfNum').checked;
        const cards = all
          ? Array.from(document.querySelectorAll('.page-editable')).map(ed => ed.closest('.page-card, .slide-card, .slide-canvas, .page-wrapper, .page') || ed.parentElement)
          : [getActiveSlideCard()].filter(Boolean);
        cards.forEach((card, i) => {
          if (!card) return;
          if (getComputedStyle(card).position === 'static') card.style.position = 'relative';
          card.querySelectorAll('.kth2-hf-header, .kth2-hf-footer').forEach(x => x.remove());
          if (head) {
            const h = document.createElement('div'); h.className = 'kth2-hf-header';
            h.innerHTML = `<span>${esc(head)}</span><span>${showDate ? esc(new Date().toLocaleDateString()) : ''}</span>`;
            card.appendChild(h);
          }
          if (foot || showNum || (!head && showDate)) {
            const f = document.createElement('div'); f.className = 'kth2-hf-footer';
            const left = [showDate && !head ? new Date().toLocaleDateString() : '', foot].filter(Boolean).join(' · ');
            const slideNo = all ? (i + 1) : (getSlideIdx() + 1);
            f.innerHTML = `<span>${esc(left)}</span><span>${showNum ? slideNo : ''}</span>`;
            card.appendChild(f);
          }
        });
        close(); toast(all ? 'Applied Header & Footer to all slides' : 'Applied Header & Footer');
      };
      document.getElementById('kth2HfOne').onclick = () => apply(false);
      document.getElementById('kth2HfAll').onclick = () => apply(true);
    });
  }

  /* Helper: Screen Recording HUD */
  async function startScreenRecording() {
    if (activeRec) return toast('Recording already running.');
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      recChunks = [];
      activeRec = new MediaRecorder(stream);
      let secs = 0;
      let hud = document.getElementById('kth2-rec-hud');
      if (!hud) {
        hud = document.createElement('div'); hud.id = 'kth2-rec-hud';
        hud.innerHTML = `<span class="dot"></span><span id="kth2RecTime">00:00</span><button id="kth2RecStop" style="background:#ea580c;color:#fff">Stop & Insert</button><button id="kth2RecCancel" style="background:#334155;color:#fff">Cancel</button>`;
        document.body.appendChild(hud);
      }
      hud.classList.add('open');
      let cancelled = false;
      const tick = () => {
        secs++;
        const m = String(Math.floor(secs / 60)).padStart(2, '0'), s = String(secs % 60).padStart(2, '0');
        document.getElementById('kth2RecTime').textContent = `${m}:${s}`;
      };
      recTimer = setInterval(tick, 1000);
      activeRec.ondataavailable = e => { if (e.data && e.data.size) recChunks.push(e.data); };
      activeRec.onstop = () => {
        clearInterval(recTimer); hud.classList.remove('open');
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(recChunks, { type: 'video/webm' });
        activeRec = null;
        if (cancelled || !blob.size) return;
        const url = URL.createObjectURL(blob);
        addSlideObj(`<video src="${url}" controls style="width:100%;height:100%;border-radius:10px;background:#000"></video>`, 420, 236, 'Screen Recording', {
          label: '⬇', title: 'Download WebM', onClick: () => { const a = document.createElement('a'); a.href = url; a.download = 'kaakitham-recording.webm'; a.click(); }
        });
        toast('Screen recording inserted');
      };
      stream.getVideoTracks()[0].onended = () => { if (activeRec && activeRec.state !== 'inactive') activeRec.stop(); };
      document.getElementById('kth2RecStop').onclick = () => { if (activeRec && activeRec.state !== 'inactive') activeRec.stop(); };
      document.getElementById('kth2RecCancel').onclick = () => { cancelled = true; if (activeRec && activeRec.state !== 'inactive') activeRec.stop(); };
      activeRec.start();
    } catch { toast('Screen recording cancelled or blocked by browser.'); }
  }

  /* Helper: Cameo live webcam */
  async function insertCameo(shape = 'circle') {
    const html = `<div class="kth2-cameo ${shape}"><video autoplay playsinline muted></video></div>`;
    const obj = addSlideObj(html, shape === 'circle' ? 190 : 260, shape === 'circle' ? 190 : 170, 'Cameo', {
      label: '◯', title: 'Toggle Circle / Rounded', onClick: o => {
        const box = o.querySelector('.kth2-cameo');
        if (box) box.classList.toggle('circle'), box.classList.toggle('rounded');
      }
    });
    if (!obj) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      obj.querySelector('video').srcObject = stream;
      toast('Cameo live camera started');
    } catch {
      obj.querySelector('.kth2-cameo').innerHTML = '<div style="text-align:center;font-size:12px;padding:12px">📷 Camera unavailable<br><span style="opacity:.7">Allow webcam permission</span></div>';
    }
  }

  /* Build Ribbon UI */
  function mkBtn(ico, label, title, onClick, cls = '') {
    const b = document.createElement('button'); b.type = 'button';
    b.className = 'kth2-btn' + (cls ? ' ' + cls : '');
    b.title = title;
    b.innerHTML = `<span class="ico">${ico}</span><span>${label}</span>`;
    b.onmousedown = e => e.preventDefault();
    b.onclick = onClick;
    return b;
  }
  function mkGrp(label, btns) {
    const g = document.createElement('div'); g.className = 'kth2-grp';
    const r = document.createElement('div'); r.className = 'kth2-row';
    btns.forEach(x => r.appendChild(x));
    const l = document.createElement('div'); l.className = 'kth2-lbl'; l.textContent = label;
    g.append(r, l);
    return g;
  }

  function buildBar() {
    const bar = document.createElement('div'); bar.id = 'kth2-bar';

    // 1. SLIDES
    const newSlBtn = mkBtn('🗔', 'New Slide ▾', 'Insert slide', () => {
      openMenu(newSlBtn, m => {
        addMi(m, 'Use Native New Slide', () => {
          const nb = Array.from(document.querySelectorAll('button')).find(b => /new slide|\+ add/i.test(b.textContent.trim()) && isVis(b));
          if (nb) nb.click(); else toast('Click + Add in the Slides sidebar.');
        });
        addMsep(m);
        addMi(m, 'Insert Slide Divider Card', () => addSlideObj(`<div style="width:100%;height:100%;background:#0f172a;color:#fff;border-radius:12px;padding:18px;display:flex;flex-direction:column;justify-content:center;text-align:center"><strong style="font-size:22px" contenteditable="true">Section Title</strong><span style="opacity:.75;font-size:13px" contenteditable="true">Subtitle text</span></div>`, 420, 180, 'Section Card'));
      });
    });
    bar.appendChild(mkGrp('Slides', [newSlBtn]));

    // 2. TABLES
    const tblBtn = mkBtn('▦', 'Table ▾', 'Insert Table', () => {
      openMenu(tblBtn, m => {
        const cap = document.createElement('div'); cap.className = 'kth2-tcap'; cap.textContent = 'Hover to select size';
        const grid = document.createElement('div'); grid.className = 'kth2-tgrid';
        const cells = [];
        for (let r = 1; r <= 6; r++) for (let c = 1; c <= 8; c++) {
          const d = document.createElement('div'); d.className = 'kth2-tcell'; d.dataset.r = r; d.dataset.c = c;
          d.onmouseenter = () => {
            cap.textContent = `Insert ${r} × ${c} Table`;
            cells.forEach(x => x.classList.toggle('on', Number(x.dataset.r) <= r && Number(x.dataset.c) <= c));
          };
          d.onclick = () => { closeMenu(); buildTableHtml(r, c, false); };
          grid.appendChild(d); cells.push(d);
        }
        m.append(cap, grid);
        addMsep(m);
        addMi(m, 'Custom Inline Table...', () => {
          const r = Math.max(1, Math.min(20, Number(prompt('Rows:', '4')) || 4));
          const c = Math.max(1, Math.min(12, Number(prompt('Columns:', '4')) || 4));
          buildTableHtml(r, c, false);
        });
        addMi(m, 'Floating Draggable Table...', () => {
          const r = Math.max(1, Math.min(12, Number(prompt('Rows:', '3')) || 3));
          const c = Math.max(1, Math.min(8, Number(prompt('Columns:', '3')) || 3));
          buildTableHtml(r, c, true);
        });
      });
    });
    bar.appendChild(mkGrp('Tables', [tblBtn]));

    // 3. IMAGES
    const picBtn = mkBtn('🖼️', 'Pictures ▾', 'Insert picture', () => {
      openMenu(picBtn, m => {
        addMi(m, 'This Device (Upload)...', () => pickFile('image/*', false, files => {
          const r = new FileReader();
          r.onload = () => addSlideObj(`<img src="${r.result}" style="width:100%;height:100%;object-fit:cover;border-radius:8px;pointer-events:none" alt="Slide picture"/>`, 360, 220, 'Picture');
          r.readAsDataURL(files[0]);
        }));
        addMi(m, 'Online Picture URL...', () => {
          const u = safeUrl(prompt('Image URL:', DEFAULT_PHOTO), true);
          if (u) addSlideObj(`<img src="${esc(u)}" style="width:100%;height:100%;object-fit:cover;border-radius:8px;pointer-events:none" alt="Online picture"/>`, 360, 220, 'Online Picture');
        });
      });
    });
    const shotBtn = mkBtn('📸', 'Screenshot', 'Capture screen', async () => {
      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
        const v = document.createElement('video'); v.srcObject = stream; await v.play();
        const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
        c.getContext('2d').drawImage(v, 0, 0);
        stream.getTracks().forEach(t => t.stop());
        addSlideObj(`<img src="${c.toDataURL('image/png')}" style="width:100%;height:100%;object-fit:contain;border-radius:8px;pointer-events:none" alt="Screenshot"/>`, 420, 240, 'Screenshot');
        toast('Screenshot inserted');
      } catch { toast('Screenshot cancelled or blocked.'); }
    });
    const albumBtn = mkBtn('🗂️', 'Photo Album', 'Multi-photo collage', () => {
      pickFile('image/*', true, async files => {
        const urls = await Promise.all(files.slice(0, 9).map(f => new Promise(res => {
          const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(f);
        })));
        const cols = urls.length <= 2 ? urls.length : urls.length <= 4 ? 2 : 3;
        addSlideObj(`<div class="kth2-album" style="grid-template-columns:repeat(${cols},1fr)">${urls.map(u => `<img src="${u}" alt="Album item"/>`).join('')}</div>`, 460, 280, 'Photo Album');
        toast(`Inserted album (${urls.length} photos)`);
      });
    });
    bar.appendChild(mkGrp('Images', [picBtn, shotBtn, albumBtn]));

    // 4. CAMERA (Cameo)
    const cameoBtn = mkBtn('📹', 'Cameo ▾', 'Live webcam overlay', () => {
      openMenu(cameoBtn, m => {
        addMi(m, 'Circle Camera Frame', () => insertCameo('circle'));
        addMi(m, 'Rounded Card Frame', () => insertCameo('rounded'));
      });
    });
    bar.appendChild(mkGrp('Camera', [cameoBtn]));

    // 5. ILLUSTRATIONS
    const shapesBtn = mkBtn('▭', 'Shapes ▾', 'Insert shape', () => {
      openMenu(shapesBtn, m => {
        const list = [
          ['Rectangle', '<div style="width:100%;height:100%;background:#2563eb;border:2px solid #1e3a8a;border-radius:2px;"></div>', 150, 95],
          ['Rounded Rectangle', '<div style="width:100%;height:100%;background:#2563eb;border:2px solid #1e3a8a;border-radius:16px;"></div>', 150, 95],
          ['Oval / Circle', '<div style="width:100%;height:100%;background:#0ea5e9;border:2px solid #0369a1;border-radius:50%;"></div>', 110, 110],
          ['Triangle', '<svg width="100%" height="100%" viewBox="0 0 100 90" preserveAspectRatio="none"><polygon points="50,4 96,86 4,86" fill="#10b981" stroke="#065f46" stroke-width="4"/></svg>', 120, 105],
          ['Diamond', '<svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="50,4 96,50 50,96 4,50" fill="#8b5cf6" stroke="#5b21b6" stroke-width="4"/></svg>', 110, 110],
          ['Right Arrow', '<svg width="100%" height="100%" viewBox="0 0 120 70" preserveAspectRatio="none"><polygon points="4,22 74,22 74,6 116,35 74,64 74,48 4,48" fill="#ea580c" stroke="#9a3412" stroke-width="3"/></svg>', 140, 80],
          ['Star', '<svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="50,6 62,36 95,38 70,59 78,92 50,74 22,92 30,59 5,38 38,36" fill="#f59e0b" stroke="#b45309" stroke-width="3"/></svg>', 110, 110],
          ['Speech Callout', '<svg width="100%" height="100%" viewBox="0 0 120 90" preserveAspectRatio="none"><path d="M6,6 H114 V62 H54 L28,84 L34,62 H6 Z" fill="#fef3c7" stroke="#d97706" stroke-width="4"/></svg>', 140, 100],
          ['Line', '<div style="width:100%;height:4px;margin-top:10px;background:#0f172a;border-radius:2px;"></div>', 160, 24]
        ];
        list.forEach(([label, html, w, h]) => {
          addMi(m, label, () => addSlideObj(html, w || 140, h || 100, label));
        });
      });
    });
    const iconBtn = mkBtn('⭐', 'Icons', 'Insert icon', () => {
      openModal('Insert Icon', (body, close) => {
        Object.entries(ICONS).forEach(([cat, arr]) => {
          const lbl = document.createElement('div'); lbl.style.cssText = 'font-size:10px;font-weight:700;color:#64748b;text-transform:uppercase'; lbl.textContent = cat;
          const g = document.createElement('div'); g.className = 'kth2-pick-grid';
          arr.forEach(ic => {
            const b = document.createElement('button'); b.type = 'button'; b.textContent = ic;
            b.onclick = () => {
              addSlideObj(`<div style="width:100%;height:100%;display:grid;place-items:center;font-size:56px">${ic}</div>`, 92, 92, 'Icon');
              close();
            };
            g.appendChild(b);
          });
          body.append(lbl, g);
        });
      });
    });
    function ensureModelViewer() {
      if (customElements.get && customElements.get('model-viewer')) return Promise.resolve();
      if (window.__kth2MvPromise) return window.__kth2MvPromise;
      window.__kth2MvPromise = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.type = 'module';
        s.src = 'https://ajax.googleapis.com/ajax/libs/model-viewer/3.5.0/model-viewer.min.js';
        s.onload = () => resolve();
        s.onerror = () => { window.__kth2MvPromise = null; reject(new Error('Could not load 3D viewer library (check internet connection)')); };
        document.head.appendChild(s);
      });
      return window.__kth2MvPromise;
    }

    async function insert3DModelUrl(url, label) {
      try {
        toast('Loading 3D viewer...');
        await ensureModelViewer();
        addSlideObj(
          `<model-viewer src="${esc(url)}" alt="${esc(label)}" camera-controls auto-rotate shadow-intensity="1" style="width:100%;height:100%;background:rgba(241,245,249,0.55);border-radius:10px;display:block;"></model-viewer>`,
          260, 220, label || '3D Model',
          {
            label: '⏯',
            title: 'Play / Pause Auto-Rotate',
            onClick: o => {
              const mv = o.querySelector('model-viewer');
              if (!mv) return;
              if (mv.hasAttribute('auto-rotate')) mv.removeAttribute('auto-rotate');
              else mv.setAttribute('auto-rotate', '');
            }
          }
        );
        toast(`Inserted 3D model: ${label || 'Model'}`);
      } catch (err) {
        toast(err && err.message ? err.message : 'Failed to load 3D model');
      }
    }

    const m3dBtn = mkBtn('🧊', '3D Models ▾', 'Interactive 3D shapes & .glb/.gltf models', () => {
      openMenu(m3dBtn, m => {
        addMi(m, 'Browse 3D Model (.glb / .gltf)...', () => {
          const inp = document.createElement('input');
          inp.type = 'file';
          inp.accept = '.glb,.gltf,model/gltf-binary,model/gltf+json';
          inp.onchange = () => {
            const f = inp.files && inp.files[0];
            if (!f) return;
            const blobUrl = URL.createObjectURL(f);
            insert3DModelUrl(blobUrl, f.name.replace(/\.[^.]+$/, ''));
          };
          inp.click();
        });
        addMi(m, 'From 3D Model URL (.glb / .gltf)...', () => {
          const url = (prompt('Enter .glb or .gltf model URL (https://...):', '') || '').trim();
          if (!url) return;
          if (!/^https?:\/\//i.test(url)) { toast('Please enter a valid http(s) URL'); return; }
          const name = url.split('/').pop().split('?')[0].replace(/\.[^.]+$/, '') || '3D Model';
          insert3DModelUrl(url, name);
        });
        addMsep(m);
        addMi(m, 'Rotating 3D Cube', () => {
          addSlideObj(`<div class="kth2-3d-scene"><div class="kth2-3d-obj kth2-3d-cube"><div class="kth2-3d-face f1">FRONT</div><div class="kth2-3d-face f2">BACK</div><div class="kth2-3d-face f3">RIGHT</div><div class="kth2-3d-face f4">LEFT</div><div class="kth2-3d-face f5">TOP</div><div class="kth2-3d-face f6">BOT</div></div></div>`, 190, 190, '3D Cube', {
            label: '⏯', title: 'Play / Pause Spin', onClick: o => o.querySelector('.kth2-3d-obj')?.classList.toggle('paused')
          });
        });
        addMi(m, 'Custom Label 3D Cube...', () => {
          const lbl = (prompt('Face label:', 'KAAKITHAM') || 'KK').slice(0, 10);
          addSlideObj(`<div class="kth2-3d-scene"><div class="kth2-3d-obj kth2-3d-cube"><div class="kth2-3d-face f1">${esc(lbl)}</div><div class="kth2-3d-face f2">${esc(lbl)}</div><div class="kth2-3d-face f3">${esc(lbl)}</div><div class="kth2-3d-face f4">${esc(lbl)}</div><div class="kth2-3d-face f5">★</div><div class="kth2-3d-face f6">★</div></div></div>`, 190, 190, '3D Model', {
            label: '⏯', title: 'Play / Pause Spin', onClick: o => o.querySelector('.kth2-3d-obj')?.classList.toggle('paused')
          });
        });
      });
    });
    const saBtn = mkBtn('❖', 'SmartArt ▾', 'Insert SmartArt', () => {
      openMenu(saBtn, m => {
        [['Process Flow','process'],['Cycle Pills','cycle'],['Matrix (2×2)','matrix'],['Vertical List','list'],['Hierarchy','hierarchy']].forEach(([l, k]) => {
          addMi(m, l, () => {
            const raw = prompt('Items (comma-separated):', 'Plan, Design, Build, Launch') || '';
            const items = raw.split(',').map(s => s.trim()).filter(Boolean).slice(0, 6);
            if (!items.length) return;
            const cols = ['#2563eb','#0891b2','#059669','#7c3aed','#ea580c','#db2777'];
            addSlideObj(`<div class="kth2-sa ${k}">${items.map((it, i) => `<div class="kth2-sa-item" style="background:${cols[i % cols.length]}" contenteditable="true">${esc(it)}</div>`).join('')}</div>`, 500, k === 'matrix' ? 210 : 120, 'SmartArt');
          });
        });
      });
    });
    const chartBtn = mkBtn('📊', 'Chart', 'Canvas chart builder', openChartModal);
    bar.appendChild(mkGrp('Illustrations', [shapesBtn, iconBtn, m3dBtn, saBtn, chartBtn]));

    // 6. LINKS
    const zoomBtn = mkBtn('🔍', 'Zoom ▾', 'Slide Zoom jump card', () => {
      openMenu(zoomBtn, m => {
        addMi(m, 'Slide Zoom Card...', () => {
          const target = Math.max(1, Number(prompt('Jump to slide number:', '1')) || 1);
          const lbl = prompt('Card title:', `Go to Slide ${target}`) || `Slide ${target}`;
          const obj = addSlideObj(`<div class="kth2-zoom-card"><div style="font-size:10px;opacity:.75;letter-spacing:.08em">SLIDE ZOOM</div><strong style="font-size:16px;margin-top:4px">${esc(lbl)}</strong><span style="font-size:11px;opacity:.8;margin-top:4px">Click to jump → #${target}</span></div>`, 210, 120, 'Slide Zoom');
          if (obj) obj.querySelector('.kth2-zoom-card').onclick = () => switchToSlide(target);
        });
      });
    });
    const linkBtn = mkBtn('🔗', 'Link', 'Insert hyperlink', () => {
      const u = safeUrl(prompt('Link URL:', 'https://vishnu212007.github.io/kaakitham/'));
      if (!u) return;
      const selTxt = (window.getSelection() || '').toString().trim();
      const lbl = selTxt || prompt('Display text:', u) || u;
      insertInlineHtml(`<a href="${esc(u)}" target="_blank" rel="noopener" style="color:#2563eb;text-decoration:underline;font-weight:600">${esc(lbl)}</a>`);
    });
    const actBtn = mkBtn('⚡', 'Action ▾', 'Insert Action button', () => {
      openMenu(actBtn, m => {
        addMi(m, 'Next Slide Button', () => {
          const o = addSlideObj(`<button type="button" class="kth2-action-btn">Next Slide →</button>`, 170, 48, 'Action: Next');
          if (o) o.querySelector('button').onclick = () => switchToSlide(getSlideIdx() + 2);
        });
        addMi(m, 'Previous Slide Button', () => {
          const o = addSlideObj(`<button type="button" class="kth2-action-btn">← Prev Slide</button>`, 170, 48, 'Action: Prev');
          if (o) o.querySelector('button').onclick = () => switchToSlide(getSlideIdx());
        });
        addMi(m, 'Jump to Slide #...', () => {
          const n = Math.max(1, Number(prompt('Target slide #:', '1')) || 1);
          const o = addSlideObj(`<button type="button" class="kth2-action-btn">Slide ${n} ↗</button>`, 160, 48, `Action: Slide ${n}`);
          if (o) o.querySelector('button').onclick = () => switchToSlide(n);
        });
        addMi(m, 'Open URL Button...', () => {
          const u = safeUrl(prompt('URL:', 'https://vishnu212007.github.io/kaakitham/scan.html'));
          if (!u) return;
          const lbl = prompt('Button label:', 'Open Smart-Scan') || 'Open Link';
          const o = addSlideObj(`<button type="button" class="kth2-action-btn">${esc(lbl)} ↗</button>`, 190, 48, 'Action: URL');
          if (o) o.querySelector('button').onclick = () => window.open(u, '_blank', 'noopener');
        });
        addMi(m, 'Play Chime Sound', () => {
          const o = addSlideObj(`<button type="button" class="kth2-action-btn">🔊 Play Chime</button>`, 160, 48, 'Action: Sound');
          if (o) o.querySelector('button').onclick = playChime;
        });
      });
    });
    bar.appendChild(mkGrp('Links', [zoomBtn, linkBtn, actBtn]));

    // 7. COMMENTS
    const cmtBtn = mkBtn('💬', 'Comment', 'Add sticky comment', () => {
      const txt = prompt('Comment note:', 'Review layout and wording');
      if (!txt) return;
      addSlideObj(`<div class="kth2-comment"><strong style="font-size:10px;text-transform:uppercase">💬 Comment · ${esc(new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}))}</strong><div contenteditable="true">${esc(txt)}</div></div>`, 220, 100, 'Comment');
    });
    bar.appendChild(mkGrp('Comments', [cmtBtn]));

    // 8. TEXT
    const tbBtn = mkBtn('🅰️', 'Text Box', 'Insert draggable text box', () => {
      addSlideObj(`<div contenteditable="true" style="width:100%;height:100%;background:rgba(255,255,255,0.92);border:1px dashed #64748b;border-radius:6px;padding:8px;font-size:16px;font-weight:600;color:#0f172a;outline:none">Type text here</div>`, 230, 82, 'Text Box');
    });
    const hfBtn = mkBtn('▤', 'Header/Footer', 'Header, Footer, Date & #', openHeaderFooterModal);
    const waBtn = mkBtn('✨', 'WordArt ▾', 'WordArt & Text-Mask Cutout', () => {
      openMenu(waBtn, m => {
        addMhdr(m, 'Special Effects');
        addMi(m, '✨ Text-Mask Photo Cutout...', () => {
          const w = (prompt('Hero word:', 'PARIS') || 'PARIS').trim().toUpperCase();
          const u = safeUrl(prompt('Photo URL inside letters:', DEFAULT_PHOTO) || DEFAULT_PHOTO, true) || DEFAULT_PHOTO;
          addSlideObj(`<div class="kth2-wordart-mask" data-morph-key="mask-word" style="font-size:92px;background-image:url('${esc(u)}')" contenteditable="true">${esc(w)}</div>`, 560, 140, 'Text-Mask Art');
        });
        addMsep(m); addMhdr(m, 'Gradient WordArt');
        [
          ['Sunset Flame', 'linear-gradient(135deg,#f97316,#db2777)'],
          ['Ocean Indigo', 'linear-gradient(135deg,#2563eb,#06b6d4)'],
          ['Emerald Mint', 'linear-gradient(135deg,#059669,#10b981)'],
          ['Royal Gold',   'linear-gradient(135deg,#b45309,#facc15)']
        ].forEach(([name, grad]) => {
          addMi(m, name, () => {
            const w = prompt('WordArt text:', 'KAAKITHAM') || 'KAAKITHAM';
            addSlideObj(`<div contenteditable="true" style="width:100%;height:100%;display:grid;place-items:center;font-size:48px;font-weight:900;background:${grad};-webkit-background-clip:text;background-clip:text;color:transparent;text-align:center">${esc(w)}</div>`, 420, 90, 'WordArt');
          });
        });
      });
    }, 'kth2-magic');
    const dtBtn = mkBtn('📅', 'Date/Time ▾', 'Insert Date or Time', () => {
      const now = new Date();
      openMenu(dtBtn, m => {
        [now.toLocaleDateString(), now.toDateString(), now.toLocaleTimeString(), now.toLocaleString()].forEach(fmt =>
          addMi(m, fmt, () => insertInlineHtml(`<span>${esc(fmt)}</span>`)));
      });
    });
    const snBtn = mkBtn('#️⃣', 'Slide #', 'Insert current slide number', () => {
      insertInlineHtml(`<span style="font-weight:700">${getSlideIdx() + 1}</span>`);
    });
    const objBtn = mkBtn('📦', 'Object ▾', 'Embed SVG, HTML card, or iframe', () => {
      openMenu(objBtn, m => {
        addMi(m, 'Embed Web Page (iframe)...', () => {
          const u = safeUrl(prompt('HTTPS URL to embed:', 'https://vishnu212007.github.io/kaakitham/scan.html'));
          if (!u) return;
          addSlideObj(`<iframe src="${esc(u)}" sandbox="allow-scripts allow-same-origin allow-forms" style="width:100%;height:100%;border:1px solid #cbd5e1;border-radius:8px;background:#fff"></iframe>`, 420, 260, 'Embedded Web Object');
        });
        addMi(m, 'Embed Custom SVG...', () => {
          const svg = prompt('Paste <svg>...</svg> markup:', '<svg viewBox="0 0 120 60" xmlns="http://www.w3.org/2000/svg"><rect width="120" height="60" rx="12" fill="#ea580c"/><text x="60" y="38" fill="#fff" font-size="20" text-anchor="middle" font-family="sans-serif">SVG</text></svg>');
          const safeSvg = (() => {
            if (!svg || !/^\s*<svg[\s>]/i.test(svg)) return '';
            const doc = new DOMParser().parseFromString(svg, 'text/html');
            const root = doc.body.querySelector('svg');
            if (!root) return '';
            root.querySelectorAll('script,foreignObject,iframe,object,embed,link,meta,base').forEach(n => n.remove());
            root.querySelectorAll('*').forEach(el => {
              Array.from(el.attributes).forEach(at => {
                const n = at.name.toLowerCase();
                const v = (at.value || '').trim();
                if (n.startsWith('on') || n === 'srcdoc') el.removeAttribute(at.name);
                else if (/^(href|xlink:href|src)$/i.test(n) && /^(javascript|vbscript|data:text\/html)/i.test(v)) el.removeAttribute(at.name);
              });
            });
            return root.outerHTML;
          })();
          if (safeSvg) {
            addSlideObj(`<div style="width:100%;height:100%">${safeSvg}</div>`, 200, 100, 'SVG Object');
          } else toast('Provide safe <svg>...</svg> markup without scripts.');
        });
      });
    });
    bar.appendChild(mkGrp('Text', [tbBtn, hfBtn, waBtn, dtBtn, snBtn, objBtn]));

    // 9. SYMBOLS
    const eqBtn = mkBtn('π', 'Equation ▾', 'Insert Math / Engineering Equation', () => {
      openMenu(eqBtn, m => {
        EQUATIONS.forEach(([name, eq]) => addMi(m, name, () => insertInlineHtml(`<span style="font-family:Georgia,serif;font-style:italic;font-size:20px;padding:2px 6px;background:#f8fafc;border-radius:6px">${esc(eq)}</span>`), eq));
        addMsep(m);
        addMi(m, 'Custom Equation...', () => {
          const eq = prompt('Enter equation:', 'f(x) = a₀ + ∑(aₙ cos nx)');
          if (eq) insertInlineHtml(`<span style="font-family:Georgia,serif;font-style:italic;font-size:22px">${esc(eq)}</span>`);
        });
      });
    });
    const symBtn = mkBtn('Ω', 'Symbol', 'Insert Unicode symbol', () => {
      openModal('Insert Symbol', (body, close) => {
        const g = document.createElement('div'); g.className = 'kth2-pick-grid';
        SYMBOLS.forEach(s => {
          const b = document.createElement('button'); b.type = 'button'; b.textContent = s;
          b.onclick = () => { insertInlineHtml(`<span>${esc(s)}</span>`); close(); };
          g.appendChild(b);
        });
        body.appendChild(g);
      });
    });
    bar.appendChild(mkGrp('Symbols', [eqBtn, symBtn]));

    // 10. MEDIA
    const vidBtn = mkBtn('🎬', 'Video ▾', 'Insert Video or YouTube embed', () => {
      openMenu(vidBtn, m => {
        addMi(m, 'This Device (MP4 / WebM)...', () => pickFile('video/*', false, files => {
          const u = URL.createObjectURL(files[0]);
          addSlideObj(`<video src="${u}" controls style="width:100%;height:100%;border-radius:10px;background:#000"></video>`, 400, 226, 'Video');
          toast('Video inserted');
        }));
        addMi(m, 'YouTube / Online Video URL...', () => {
          const raw = prompt('YouTube / Shorts / MP4 URL:', 'https://youtube.com/shorts/C0GPZgncTnc');
          if (!raw) return;
          const yt = toYoutubeEmbed(raw);
          if (yt) addSlideObj(`<iframe src="${yt}" allowfullscreen style="width:100%;height:100%;border:0;border-radius:10px;background:#000"></iframe>`, 420, 236, 'YouTube Video');
          else {
            const u = safeUrl(raw, true);
            if (u) addSlideObj(`<video src="${esc(u)}" controls style="width:100%;height:100%;border-radius:10px;background:#000"></video>`, 400, 226, 'Online Video');
          }
        });
      });
    });
    const audBtn = mkBtn('🔊', 'Audio ▾', 'Insert Audio or voice memo', () => {
      openMenu(audBtn, m => {
        addMi(m, 'This Device (MP3 / WAV)...', () => pickFile('audio/*', false, files => {
          const u = URL.createObjectURL(files[0]);
          addSlideObj(`<div style="width:100%;height:100%;background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:8px;display:flex;flex-direction:column;justify-content:center;gap:4px"><strong style="font-size:11px;color:#334155">🔊 ${esc(files[0].name)}</strong><audio src="${u}" controls style="width:100%"></audio></div>`, 310, 82, 'Audio');
          toast('Audio inserted');
        }));
        addMi(m, 'Record Quick Voice Memo...', async () => {
          try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const mr = new MediaRecorder(stream), chunks = [];
            mr.ondataavailable = e => chunks.push(e.data);
            mr.onstop = () => {
              stream.getTracks().forEach(t => t.stop());
              const u = URL.createObjectURL(new Blob(chunks, { type: 'audio/webm' }));
              addSlideObj(`<div style="width:100%;height:100%;background:#fff7ed;border:1px solid #fdba74;border-radius:10px;padding:8px;display:flex;flex-direction:column;justify-content:center;gap:4px"><strong style="font-size:11px;color:#c2410c">🎙 Voice Memo</strong><audio src="${u}" controls style="width:100%"></audio></div>`, 310, 82, 'Voice Memo');
              toast('Voice memo inserted');
            };
            mr.start();
            toast('Recording mic… click Stop in the dialog');
            openModal('Recording Audio', (body, close) => {
              body.innerHTML = `<div style="text-align:center;font-weight:700;color:#ea580c">🎙 Recording microphone…</div><button class="kth2-pbtn primary" id="kth2MicStop">Stop & Insert</button>`;
              document.getElementById('kth2MicStop').onclick = () => { if (mr.state !== 'inactive') mr.stop(); close(); };
            });
          } catch { toast('Microphone permission denied or unavailable.'); }
        });
      });
    });
    const recBtn = mkBtn('⏺️', 'Screen Rec', 'Record screen & insert video', startScreenRecording);
    bar.appendChild(mkGrp('Media', [vidBtn, audBtn, recBtn]));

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
    document.querySelectorAll('[data-kt-offset-owner="kth2"]').forEach(el => {
      el.style.marginTop = '';
      delete el.dataset.ktOffsetOwner;
    });
  }

  function attachModeObservers() {
    if (typeof MutationObserver !== 'function') return;
    if (!document.body.dataset.kth2BodyObs) {
      document.body.dataset.kth2BodyObs = '1';
      new MutationObserver(() => syncBar()).observe(document.body, {
        attributes: true,
        attributeFilter: ['class'],
        childList: true
      });
    }
    const rib = document.getElementById('mspptRibbon');
    if (rib && !rib.dataset.kth2RibObs) {
      rib.dataset.kth2RibObs = '1';
      new MutationObserver(() => syncBar()).observe(rib, {
        attributes: true,
        attributeFilter: ['hidden', 'class', 'style']
      });
    }
  }

  /* Mount strictly beneath Kaakitham's native Insert PPT ribbon strip */
  function findInsertRibbonAnchor() {
    if (!isPptAddonAllowed()) return null;
    const msBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === 'Merge Shapes' && isVis(b));
    if (!msBtn) return null;
    let cur = msBtn.parentElement;
    while (cur && cur !== document.body) {
      const txt = cur.textContent || '';
      if (txt.includes('SmartArt') && txt.includes('Align B') && !txt.includes('Reset Slide')) {
        return cur;
      }
      cur = cur.parentElement;
    }
    return msBtn.parentElement;
  }

  function syncBar() {
    attachModeObservers();
    const allowed = isPptAddonAllowed();
    const anchor = allowed ? findInsertRibbonAnchor() : null;
    let bar = document.getElementById('kth2-bar');
    if (!allowed || !anchor) {
      if (bar) bar.classList.remove('kth2-show');
      if (!allowed) hideAuxiliaryPanes();
      else closeMenu();
      return;
    }
    if (!bar) bar = buildBar();
    if (bar.previousElementSibling !== anchor) anchor.insertAdjacentElement('afterend', bar);
    bar.classList.add('kth2-show');
  }

  document.addEventListener('keydown', e => {
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    if ((e.key === 'Delete' || e.key === 'Backspace') && selectedObj && tag !== 'INPUT' && tag !== 'TEXTAREA' && !(document.activeElement && document.activeElement.isContentEditable)) {
      e.preventDefault();
      selectedObj.querySelectorAll('video').forEach(v => { if (v.srcObject) { try { v.srcObject.getTracks().forEach(t => t.stop()); } catch {} } });
      selectedObj.remove();
      selectedObj = null;
    }
  });

  const wireExisting = () => document.querySelectorAll('.kth2-obj').forEach(wireObj);
  document.addEventListener('click', () => setTimeout(() => { syncBar(); wireExisting(); }, 50), true);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { syncBar(); wireExisting(); });
  else { syncBar(); wireExisting(); }
  document.addEventListener('kaakitham:tabchange', () => { syncBar(); wireExisting(); setTimeout(() => { syncBar(); wireExisting(); }, 30); });
  document.addEventListener('kaakitham:modechange', () => { syncBar(); wireExisting(); setTimeout(() => { syncBar(); wireExisting(); }, 30); });
})();
