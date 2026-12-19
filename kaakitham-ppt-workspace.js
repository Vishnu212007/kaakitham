/**
 * Kaakitham Studio — Editable Exact PowerPoint Workspace (v2)
 */
(function (global) {
  const RIBBON_TAB_RE = /^(Home|Insert|Design|Transitions|Animations|Slide Show|Layout|Review|View|PDF Studio)$/i;
  const domParser = new DOMParser();
  const xmlSer = new XMLSerializer();

  const ln = (el) => (el && (el.localName || el.nodeName.split(":").pop())) || "";
  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&" + "amp;")
      .replace(/</g, "&" + "lt;")
      .replace(/>/g, "&" + "gt;")
      .replace(/"/g, "&" + "quot;");

  function showToast(msg, ms = 2200) {
    document.querySelectorAll(".kkt-ws-toast").forEach((n) => n.remove());
    const t = document.createElement("div");
    t.className = "kkt-ws-toast";
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), ms);
  }

  const state = {
    active: false,
    root: null,
    strip: null,
    scroll: null,
    stage: null,
    fileSpan: null,
    metaSpan: null,
    btnSingle: null,
    btnAll: null,
    btnFitSlide: null,
    btnFitW: null,
    btn100: null,
    btnZen: null,
    host: null,
    docked: false,
    hostOrigClass: false,
    hiddenNodes: [],
    hostObserver: null,
    resizeObserver: null,
    resizeRaf: 0,
    lastW: 0,
    lastH: 0,
    fileName: "presentation.pptx",
    rawBuffer: null,
    slideW: 960,
    slideH: 540,
    slides: [],
    activeIdx: 0,
    viewLayout: "single",
    zoomMode: "page",
    zoomVal: 1,
    currentScale: 1,
    zenMode: false,
    showStrip: true,
    transitionType: "fade",
    transitionDur: 0.5,
    animType: "fly",
    staggerBullets: false,
    lastRange: null,
    presentEl: null,
    hostCache: {
      pageEls: [],
      zoomSliders: [],
      zoomLabels: [],
      zoomSelects: [],
      sidebarBadge: null,
      sidebarBadgeOrig: ""
    },
    cleanupFns: []
  };

  function findCenterHost() {
    const selectors = [
      "#canvas-container", "#editor-scroll", "#pages-container",
      "#workspace-scroll", "#doc-canvas", ".canvas-viewport",
      ".editor-scroll", ".workspace-center"
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el && el.id !== "kkt-ppt-root" && el.getBoundingClientRect().width >= window.innerWidth * 0.35) {
        return el;
      }
    }
    let seed = Array.from(document.querySelectorAll('[contenteditable="true"]'))
      .find((e) => !e.closest("#kkt-ppt-root") && e.getBoundingClientRect().width > 200);
    if (!seed) {
      seed = Array.from(document.querySelectorAll("div,span,p"))
        .find((e) => !e.closest("#kkt-ppt-root") && e.children.length === 0 && /^(Page|Slide)\s+\d+\s+of\s+\d+/.test((e.textContent || "").trim()));
    }
    let cur = seed;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      const cs = getComputedStyle(cur);
      const r = cur.getBoundingClientRect();
      if ((cs.overflowY === "auto" || cs.overflowY === "scroll") &&
          r.width >= window.innerWidth * 0.35 &&
          r.height >= window.innerHeight * 0.3) {
        return cur;
      }
      cur = cur.parentElement;
    }
    return null;
  }

  function applyDockedRect() {
    if (!state.docked || !state.root || state.zenMode) return;
    let top = 148, left = 190, right = 230, bottom = 32;
    if (state.host) {
      const r = state.host.getBoundingClientRect();
      if (r.width >= window.innerWidth * 0.3 && r.height >= 200) {
        top = Math.max(0, r.top);
        left = Math.max(0, r.left);
        right = Math.max(0, window.innerWidth - r.right);
        bottom = Math.max(0, window.innerHeight - r.bottom);
      }
    }
    state.root.style.top = `${top}px`;
    state.root.style.left = `${left}px`;
    state.root.style.right = `${right}px`;
    state.root.style.bottom = `${bottom}px`;
  }

  function cacheHostControls() {
    const hc = state.hostCache;
    hc.pageEls = [];
    hc.zoomSliders = [];
    hc.zoomLabels = [];
    hc.zoomSelects = [];
    hc.sidebarBadge = null;
    const winW = window.innerWidth;
    const winH = window.innerHeight;

    document.querySelectorAll('input[type="range"]').forEach((inp) => {
      if (inp.closest("#kkt-ppt-root")) return;
      const r = inp.getBoundingClientRect();
      if (r.width > 0 && (r.top > winH - 90 || r.left > winW * 0.7)) hc.zoomSliders.push(inp);
    });
    document.querySelectorAll("select").forEach((sel) => {
      if (sel.closest("#kkt-ppt-root")) return;
      const r = sel.getBoundingClientRect();
      if (r.width > 0 && r.left > winW * 0.7 && r.top > winH - 160) hc.zoomSelects.push(sel);
    });

    const pageCands = [];
    document.querySelectorAll("footer *, [class*='status'] *, [id*='status'] *, span, button").forEach((el) => {
      if (el.closest("#kkt-ppt-root") || el.children.length > 3) return;
      const txt = (el.textContent || "").replace(/\s+/g, " ").trim();
      if (!txt || txt.length > 26) return;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      if (r.top > winH - 55 && /^(Page|Slide)\s+\d+\s+of\s+\d+$/i.test(txt)) pageCands.push(el);
      if (el.children.length === 0 && r.left > winW * 0.72 && r.top > winH - 135 && /^\d{2,3}%$/.test(txt)) {
        hc.zoomLabels.push(el);
      }
      if (!hc.sidebarBadge && r.left < 200 && r.top > 90 && r.top < 360 && /^(SLIDES|PAGES)\s*\d+$/i.test(txt)) {
        const numChild = Array.from(el.querySelectorAll("span,div")).find((c) => /^\d+$/.test((c.textContent || "").trim()));
        if (numChild) {
          hc.sidebarBadge = numChild;
          hc.sidebarBadgeOrig = numChild.textContent;
        }
      }
    });
    const inner = pageCands.filter((el) => !pageCands.some((o) => o !== el && el.contains(o)));
    for (const el of inner) hc.pageEls.push({ el, origHtml: el.innerHTML });
  }

  function restoreHostControls() {
    for (const s of state.hostCache.pageEls) s.el.innerHTML = s.origHtml;
    if (state.hostCache.sidebarBadge) state.hostCache.sidebarBadge.textContent = state.hostCache.sidebarBadgeOrig;
    state.hostCache.pageEls = [];
    state.hostCache.zoomSliders = [];
    state.hostCache.zoomLabels = [];
    state.hostCache.zoomSelects = [];
    state.hostCache.sidebarBadge = null;
  }

  function syncHostStatusAndZoom() {
    const total = state.slides.length;
    const cur = Math.min(total, state.activeIdx + 1);
    if (state.metaSpan) state.metaSpan.textContent = `Slide ${cur} / ${total}`;
    for (const s of state.hostCache.pageEls) s.el.textContent = `Slide ${cur} of ${total}`;
    if (state.hostCache.sidebarBadge) state.hostCache.sidebarBadge.textContent = String(total);

    const pct = Math.round(state.currentScale * 100);
    for (const inp of state.hostCache.zoomSliders) {
      const min = Number(inp.min || 20), max = Number(inp.max || 300);
      inp.value = String(Math.max(min, Math.min(max, pct)));
    }
    for (const lbl of state.hostCache.zoomLabels) lbl.textContent = `${pct}%`;
    for (const sel of state.hostCache.zoomSelects) {
      const opt = Array.from(sel.options).find((o) => parseInt(o.value || o.textContent, 10) === pct);
      if (opt) sel.value = opt.value;
    }
  }

  function updateModeButtons() {
    if (state.btnSingle) state.btnSingle.classList.toggle("kkt-ppt-on", state.viewLayout === "single");
    if (state.btnAll) state.btnAll.classList.toggle("kkt-ppt-on", state.viewLayout === "all");
    if (state.btnFitSlide) state.btnFitSlide.classList.toggle("kkt-ppt-on", state.zoomMode === "page");
    if (state.btnFitW) state.btnFitW.classList.toggle("kkt-ppt-on", state.zoomMode === "width");
    if (state.btn100) state.btn100.classList.toggle("kkt-ppt-on", state.zoomMode === "manual" && Math.abs(state.zoomVal - 1) < 0.02);
    if (state.btnZen) state.btnZen.classList.toggle("kkt-ppt-on", state.zenMode);
  }

  function applyZoom() {
    if (!state.scroll || !state.stage || !state.slides.length) return;
    const availW = Math.max(240, state.scroll.clientWidth - 48);
    const availH = Math.max(180, state.scroll.clientHeight - 44);
    let scale = 1;
    if (state.zoomMode === "page") {
      scale = Math.max(0.25, Math.min(1.6, Math.min(availW / state.slideW, availH / state.slideH)));
    } else if (state.zoomMode === "width") {
      scale = Math.max(0.25, Math.min(1.8, availW / state.slideW));
    } else {
      scale = Math.max(0.25, Math.min(2.5, state.zoomVal));
    }
    state.currentScale = scale;
    const targetW = Math.round(state.slideW * scale);
    const targetH = Math.round(state.slideH * scale);
    state.stage.style.width = `${targetW}px`;

    // Explicitly sync both imported & manually added slides so Fit Slide never clips on right
    for (const s of state.slides) {
      s.el.style.width = `${targetW}px`;
      s.el.style.height = `${targetH}px`;
      s.el.style.overflow = "hidden";
      const inner = s.el.firstElementChild;
      if (inner && inner.nodeType === 1) {
        if (s.isManual || (inner.style.transform && inner.style.transform.includes("scale")) ||
            Math.abs(parseFloat(inner.style.width) - state.slideW) < 4) {
          inner.style.width = `${state.slideW}px`;
          inner.style.height = `${state.slideH}px`;
          inner.style.transformOrigin = "top left";
          inner.style.transform = `scale(${scale})`;
        }
      }
    }

    updateModeButtons();
    syncHostStatusAndZoom();
  }

  function setViewMode(mode, zoomVal) {
    state.zoomMode = mode;
    if (typeof zoomVal === "number" && Number.isFinite(zoomVal)) state.zoomVal = zoomVal;
    applyZoom();
  }

  function setSlideLayout(layout) {
    state.viewLayout = layout;
    state.slides.forEach((s, i) => {
      s.el.classList.toggle("kkt-ppt-slide-hidden", layout === "single" && i !== state.activeIdx);
    });
    updateModeButtons();
    requestAnimationFrame(applyZoom);
  }

  function rebuildFilmstrip() {
    if (!state.strip) return;
    state.strip.innerHTML = "";
    const frag = document.createDocumentFragment();
    state.slides.forEach((s, i) => {
      s.idx = i;
      const card = document.createElement("div");
      card.className = "kkt-ppt-thumb" + (i === state.activeIdx ? " kkt-ppt-thumb-active" : "");
      const snippet = (s.el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 72) || "(Blank slide)";
      card.innerHTML = `<div class="kkt-ppt-thumb-txt">${esc(snippet)}</div><div class="kkt-ppt-thumb-num">Slide ${i + 1}</div>`;
      card.onclick = () => selectSlide(i, true);
      frag.appendChild(card);
    });
    state.strip.appendChild(frag);
  }

  function selectSlide(idx, withTransition = false) {
    if (!state.slides.length) return;
    const clamped = Math.max(0, Math.min(state.slides.length - 1, idx));
    state.activeIdx = clamped;
    state.slides.forEach((s, i) => {
      s.el.classList.toggle("kkt-ppt-slide-hidden", state.viewLayout === "single" && i !== clamped);
    });
    if (state.strip) {
      state.strip.querySelectorAll(".kkt-ppt-thumb").forEach((c, i) => {
        c.classList.toggle("kkt-ppt-thumb-active", i === clamped);
        if (i === clamped) c.scrollIntoView({ block: "nearest" });
      });
    }
    if (state.viewLayout === "all") {
      state.slides[clamped].el.scrollIntoView({ behavior: "smooth", block: "center" });
    } else if (withTransition) {
      playTransitionOn(state.slides[clamped].el);
    }
    syncHostStatusAndZoom();
  }

  function addBlankSlide() {
    if (!state.active || !state.stage) return;
    const insertIdx = Math.min(state.slides.length, state.activeIdx + 1);
    const outer = document.createElement("div");
    outer.className = "kkt-pptx-slide-outer";
    outer.style.cssText = `position:relative;margin:0 auto 18px;box-shadow:0 4px 16px rgba(15,23,42,0.14);background:#ffffff;`;

    const inner = document.createElement("div");
    inner.style.cssText = `position:relative;width:${state.slideW}px;height:${state.slideH}px;background:#ffffff;box-sizing:border-box;padding:56px 64px;font-family:"Aptos","Calibri","Segoe UI",Arial,sans-serif;color:#0f172a;display:flex;flex-direction:column;gap:24px;`;

    const titleEl = document.createElement("div");
    titleEl.setAttribute("contenteditable", "true");
    titleEl.setAttribute("spellcheck", "true");
    titleEl.dataset.kktPptEdit = "1";
    titleEl.style.cssText = "font-size:36px;font-weight:700;line-height:1.2;color:#0f172a;padding:6px;border-bottom:2px solid #e2e8f0;";
    titleEl.textContent = `Slide ${insertIdx + 1} Title`;

    const bodyEl = document.createElement("div");
    bodyEl.setAttribute("contenteditable", "true");
    bodyEl.setAttribute("spellcheck", "true");
    bodyEl.dataset.kktPptEdit = "1";
    bodyEl.style.cssText = "font-size:22px;line-height:1.5;color:#334155;padding:6px;flex:1;";
    bodyEl.textContent = "Click to add slide content...";

    inner.appendChild(titleEl);
    inner.appendChild(bodyEl);
    outer.appendChild(inner);

    const refEl = state.slides[insertIdx]?.el || null;
    if (refEl) state.stage.insertBefore(outer, refEl);
    else state.stage.appendChild(outer);

    const rec = {
      idx: insertIdx,
      el: outer,
      isManual: true,
      editItems: [
        { el: titleEl, origText: titleEl.textContent },
        { el: bodyEl, origText: bodyEl.textContent }
      ]
    };
    state.slides.splice(insertIdx, 0, rec);
    rebuildFilmstrip();
    selectSlide(insertIdx, true);
    applyZoom();
    showToast(`Added Slide ${insertIdx + 1} of ${state.slides.length}`);
  }

  function duplicateActiveSlide() {
    if (!state.active || !state.slides.length) return;
    const src = state.slides[state.activeIdx];
    const clone = src.el.cloneNode(true);
    const insertIdx = state.activeIdx + 1;
    const refEl = state.slides[insertIdx]?.el || null;
    if (refEl) state.stage.insertBefore(clone, refEl);
    else state.stage.appendChild(clone);

    const editItems = Array.from(clone.querySelectorAll('[data-kkt-ppt-edit="1"]')).map((el) => ({
      el, origText: (el.textContent || "").replace(/\s+/g, " ").trim()
    }));
    state.slides.splice(insertIdx, 0, { idx: insertIdx, el: clone, isManual: true, editItems });
    rebuildFilmstrip();
    selectSlide(insertIdx, true);
    applyZoom();
    showToast(`Duplicated slide (${state.slides.length} total)`);
  }

  function deleteActiveSlide() {
    if (!state.active || state.slides.length <= 1) {
      showToast("Cannot delete the only slide.");
      return;
    }
    const delIdx = state.activeIdx;
    state.slides[delIdx].el.remove();
    state.slides.splice(delIdx, 1);
    const nextIdx = Math.min(delIdx, state.slides.length - 1);
    state.activeIdx = nextIdx;
    rebuildFilmstrip();
    selectSlide(nextIdx, false);
    applyZoom();
    showToast(`Deleted slide (${state.slides.length} remaining)`);
  }

  function playTransitionOn(el) {
    if (!el) return;
    el.classList.remove("kkt-ppt-tr-fade", "kkt-ppt-tr-slide", "kkt-ppt-tr-zoom");
    void el.offsetWidth;
    el.style.setProperty("--kkt-dur", `${state.transitionDur || 0.5}s`);
    const t = (state.transitionType || "fade").toLowerCase();
    if (/none/.test(t)) return;
    const cls = /zoom|scale|split/.test(t) ? "kkt-ppt-tr-zoom" : /push|slide|wipe|cover/.test(t) ? "kkt-ppt-tr-slide" : "kkt-ppt-tr-fade";
    el.classList.add(cls);
  }

  function previewAnimationOnActive() {
    const s = state.slides[state.activeIdx];
    if (!s) return;
    const targets = s.editItems.map((it) => it.el).filter(Boolean);
    if (!targets.length) { playTransitionOn(s.el); return; }
    targets.forEach((el, i) => {
      el.classList.remove("kkt-ppt-anim-item");
      el.style.animationDelay = state.staggerBullets ? `${(i * 0.14).toFixed(2)}s` : "0s";
      el.style.setProperty("--kkt-dur", `${state.transitionDur || 0.45}s`);
    });
    void s.el.offsetWidth;
    targets.forEach((el) => el.classList.add("kkt-ppt-anim-item"));
  }

  function toggleZen(forceVal) {
    state.zenMode = typeof forceVal === "boolean" ? forceVal : !state.zenMode;
    if (state.root) {
      state.root.classList.toggle("kkt-ppt-zen", state.zenMode);
      if (!state.zenMode && state.docked) applyDockedRect();
    }
    updateModeButtons();
    requestAnimationFrame(applyZoom);
    if (state.zenMode) showToast("Focus / Zen Mode — press Esc to exit.");
  }

  function wireEditableSlides() {
    state.slides = [];
    const rawSlides = Array.from(state.stage.children).filter(
      (el) => el.nodeType === 1 && ((el.className || "").toLowerCase().includes("slide") || el.offsetHeight > 40)
    );

    rawSlides.forEach((slideEl, idx) => {
      const editItems = [];
      const seen = new Set();
      slideEl.querySelectorAll("p, li, td, th, div").forEach((el) => {
        if (el.closest("svg")) return;
        if (el.querySelector("p, li, table, img, svg")) return;
        const txt = (el.textContent || "").replace(/\s+/g, " ").trim();
        if (!txt) return;
        let cur = el.parentElement;
        while (cur && cur !== slideEl) {
          if (seen.has(cur)) return;
          cur = cur.parentElement;
        }
        seen.add(el);
        el.setAttribute("contenteditable", "true");
        el.setAttribute("spellcheck", "true");
        el.dataset.kktPptEdit = "1";
        editItems.push({ el, origText: txt });
      });
      state.slides.push({ idx, el: slideEl, isManual: false, editItems });
    });

    rebuildFilmstrip();
  }

  function saveSelectionIfInside() {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !state.root) return;
    const r = sel.getRangeAt(0);
    if (state.root.contains(r.commonAncestorContainer)) state.lastRange = r.cloneRange();
  }

  function restoreLastSelection() {
    if (!state.lastRange || !state.root || !document.contains(state.lastRange.startContainer)) return false;
    const sel = window.getSelection();
    if (!sel) return false;
    sel.removeAllRanges();
    sel.addRange(state.lastRange);
    return true;
  }

  function runExec(cmd, val = null) {
    restoreLastSelection();
    try { document.execCommand(cmd, false, val); saveSelectionIfInside(); } catch (_) {}
  }

  function applySpanStyle(prop, val) {
    restoreLastSelection();
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !state.root.contains(sel.anchorNode)) return;
    const r = sel.getRangeAt(0);
    if (r.collapsed) {
      const box = (r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement)?.closest('[data-kkt-ppt-edit="1"]');
      if (box) box.style[prop] = val;
      return;
    }
    try {
      const sp = document.createElement("span");
      sp.style[prop] = val;
      sp.appendChild(r.extractContents());
      r.insertNode(sp);
      const nr = document.createRange();
      nr.selectNodeContents(sp);
      sel.removeAllRanges();
      sel.addRange(nr);
      saveSelectionIfInside();
    } catch (_) {}
  }

  async function savePptx() {
    if (!state.rawBuffer || typeof JSZip === "undefined") { showToast("No PPTX loaded."); return; }
    const zip = await JSZip.loadAsync(state.rawBuffer);

    const slidePaths = [];
    const presFile = zip.file("ppt/presentation.xml");
    const relsFile = zip.file("ppt/_rels/presentation.xml.rels");
    if (presFile && relsFile) {
      const pDoc = domParser.parseFromString(await presFile.async("text"), "application/xml");
      const rDoc = domParser.parseFromString(await relsFile.async("text"), "application/xml");
      const relMap = {};
      Array.from(rDoc.getElementsByTagName("Relationship")).forEach((rel) => {
        relMap[rel.getAttribute("Id")] = rel.getAttribute("Target") || "";
      });
      const q = [pDoc.documentElement];
      while (q.length) {
        const n = q.shift();
        if (ln(n) === "sldId") {
          const rid = n.getAttribute("r:id") || n.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
          const tgt = relMap[rid];
          if (tgt) slidePaths.push(tgt.startsWith("ppt/") ? tgt : "ppt/" + tgt.replace(/^\/+/, ""));
        }
        for (const c of n.children) q.push(c);
      }
    }

    let edits = 0, origIdx = 0;
    for (let i = 0; i < state.slides.length; i++) {
      const s = state.slides[i];
      if (s.isManual) continue;
      const sPath = slidePaths[origIdx++] || `ppt/slides/slide${origIdx}.xml`;
      const changed = s.editItems
        .map((it) => ({ it, cur: (it.el.textContent || "").replace(/\s+/g, " ").trim() }))
        .filter((x) => x.cur !== x.it.origText);
      if (!changed.length) continue;

      const sf = zip.file(sPath);
      if (!sf) continue;
      const sDoc = domParser.parseFromString(await sf.async("text"), "application/xml");
      if (sDoc.querySelector("parsererror")) continue;

      const aPs = [];
      const stack = [sDoc.documentElement];
      while (stack.length) {
        const n = stack.shift();
        if (ln(n) === "p") {
          const tNodes = [];
          const st2 = [n];
          while (st2.length) {
            const m = st2.shift();
            if (ln(m) === "t") tNodes.push(m);
            else for (const ch of m.children) st2.push(ch);
          }
          if (tNodes.length) {
            const full = tNodes.map((t) => t.textContent || "").join("").replace(/\s+/g, " ").trim();
            aPs.push({ tNodes, full, used: false });
          }
        } else {
          for (const ch of n.children) stack.push(ch);
        }
      }

      let slideTouched = false;
      for (const chg of changed) {
        const hit = aPs.find((p) => !p.used && p.full === chg.it.origText);
        if (hit) {
          hit.used = true;
          hit.tNodes[0].textContent = chg.cur;
          for (let k = 1; k < hit.tNodes.length; k++) hit.tNodes[k].textContent = "";
          chg.it.origText = chg.cur;
          edits++;
          slideTouched = true;
        }
      }
      if (slideTouched) zip.file(sPath, xmlSer.serializeToString(sDoc));
    }

    const blob = await zip.generateAsync({
      type: "blob",
      mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation"
    });
    const outName = state.fileName.replace(/\.pptx$/i, "") + "-edited.pptx";
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = outName;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2500);
    showToast(edits > 0 ? `Saved ${outName} (${edits} edit(s))` : `Saved ${outName}`);
  }

  function printExact() {
    if (!state.slides.length) return;
    document.getElementById("kkt-ppt-print-area")?.remove();
    document.getElementById("kkt-ppt-print-style")?.remove();

    const ps = document.createElement("style");
    ps.id = "kkt-ppt-print-style";
    ps.textContent = `@media print { @page { size: ${state.slideW}px ${state.slideH}px; margin: 0; } }`;
    document.head.appendChild(ps);

    const area = document.createElement("div");
    area.id = "kkt-ppt-print-area";
    for (const s of state.slides) {
      const sheet = document.createElement("div");
      sheet.className = "kkt-ppt-print-sheet";
      sheet.style.cssText = `width:${state.slideW}px;height:${state.slideH}px;`;
      const clone = s.el.cloneNode(true);
      clone.classList.remove("kkt-ppt-slide-hidden");
      clone.style.width = `${state.slideW}px`;
      clone.style.height = `${state.slideH}px`;
      if (clone.firstElementChild) clone.firstElementChild.style.transform = "scale(1)";
      clone.querySelectorAll("[contenteditable]").forEach((n) => n.removeAttribute("contenteditable"));
      sheet.appendChild(clone);
      area.appendChild(sheet);
    }
    document.body.appendChild(area);
    document.body.classList.add("kkt-ppt-printing");

    const cleanup = () => {
      document.body.classList.remove("kkt-ppt-printing");
      area.remove();
      ps.remove();
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    window.print();
    setTimeout(cleanup, 30000);
  }

  function startPresent() {
    if (!state.slides.length) return;
    stopPresent();
    let idx = state.activeIdx;

    const ov = document.createElement("div");
    ov.id = "kkt-ppt-present";
    const stage = document.createElement("div");
    stage.className = "kkt-ppt-present-stage";
    const hud = document.createElement("div");
    hud.className = "kkt-ppt-present-hud";

    const prevB = document.createElement("button"); prevB.textContent = "\u25c0 Prev";
    const info  = document.createElement("span");
    const nextB = document.createElement("button"); nextB.textContent = "Next \u25b6";
    const exitB = document.createElement("button"); exitB.textContent = "Exit (Esc)";

    hud.appendChild(prevB); hud.appendChild(info); hud.appendChild(nextB); hud.appendChild(exitB);
    ov.appendChild(stage);
    ov.appendChild(hud);
    document.body.appendChild(ov);
    state.presentEl = ov;

    const renderSlide = () => {
      stage.innerHTML = "";
      const s = state.slides[idx];
      const clone = s.el.cloneNode(true);
      clone.classList.remove("kkt-ppt-slide-hidden");
      clone.style.width = `${state.slideW}px`;
      clone.style.height = `${state.slideH}px`;
      clone.style.margin = "0";
      if (clone.firstElementChild) clone.firstElementChild.style.transform = "scale(1)";
      clone.querySelectorAll("[contenteditable]").forEach((n) => n.removeAttribute("contenteditable"));
      const scale = Math.min((window.innerWidth - 24) / state.slideW, (window.innerHeight - 64) / state.slideH);
      clone.style.transform = `scale(${scale.toFixed(4)})`;
      clone.style.transformOrigin = "center center";
      stage.appendChild(clone);
      playTransitionOn(clone);
      info.textContent = `Slide ${idx + 1} / ${state.slides.length}`;
    };

    const step = (d) => {
      const next = idx + d;
      if (next >= 0 && next < state.slides.length) { idx = next; renderSlide(); }
    };

    prevB.onclick = (e) => { e.stopPropagation(); step(-1); };
    nextB.onclick = (e) => { e.stopPropagation(); step(1); };
    exitB.onclick = (e) => { e.stopPropagation(); stopPresent(); };
    stage.onclick = () => step(1);

    const onKey = (ev) => {
      if (ev.key === "Escape") stopPresent();
      else if (ev.key === "ArrowRight" || ev.code === "Space" || ev.key === "PageDown") { ev.preventDefault(); step(1); }
      else if (ev.key === "ArrowLeft" || ev.key === "PageUp") { ev.preventDefault(); step(-1); }
    };
    window.addEventListener("keydown", onKey, true);
    ov.__cleanup = () => window.removeEventListener("keydown", onKey, true);

    renderSlide();
    if (ov.requestFullscreen) ov.requestFullscreen().catch(() => {});
  }

  function stopPresent() {
    if (!state.presentEl) return;
    if (state.presentEl.__cleanup) state.presentEl.__cleanup();
    if (document.fullscreenElement === state.presentEl && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
    state.presentEl.remove();
    state.presentEl = null;
  }

  function buildChrome() {
    const root = document.createElement("div");
    root.id = "kkt-ppt-root";

    const bar = document.createElement("div");
    bar.className = "kkt-ppt-bar";

    const mkBtn = (label, title, onClick, cls = "") => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `kkt-ppt-btn ${cls}`.trim();
      b.textContent = label;
      b.title = title;
      b.addEventListener("mousedown", (ev) => ev.preventDefault());
      b.addEventListener("click", (ev) => { b.blur(); onClick(ev); });
      return b;
    };
    const sep = () => { const s = document.createElement("span"); s.className = "kkt-ppt-sep"; return s; };

    state.fileSpan = document.createElement("span");
    state.fileSpan.className = "kkt-ppt-file";
    state.fileSpan.textContent = state.fileName;

    state.metaSpan = document.createElement("span");
    state.metaSpan.className = "kkt-ppt-meta";
    state.metaSpan.textContent = "Loading...";

    bar.appendChild(state.fileSpan);
    bar.appendChild(state.metaSpan);
    bar.appendChild(sep());
    bar.appendChild(mkBtn("\u25c0", "Previous Slide", () => selectSlide(state.activeIdx - 1, true)));
    bar.appendChild(mkBtn("\u25b6", "Next Slide", () => selectSlide(state.activeIdx + 1, true)));
    bar.appendChild(mkBtn("+ Slide", "Add New Slide", addBlankSlide));
    bar.appendChild(sep());
    bar.appendChild(mkBtn("B", "Bold", () => runExec("bold")));
    bar.appendChild(mkBtn("I", "Italic", () => runExec("italic")));
    bar.appendChild(mkBtn("U", "Underline", () => runExec("underline")));
    bar.appendChild(mkBtn("\u21a9", "Undo", () => runExec("undo")));
    bar.appendChild(mkBtn("\u21aa", "Redo", () => runExec("redo")));

    const spacer = document.createElement("span");
    spacer.className = "kkt-ppt-spacer";
    bar.appendChild(spacer);

    state.btnSingle = mkBtn("Single", "Single Slide View", () => setSlideLayout("single"));
    state.btnAll = mkBtn("All Slides", "Scroll All Slides", () => setSlideLayout("all"));
    state.btnFitSlide = mkBtn("Fit Slide", "Fit Full Slide", () => setViewMode("page"));
    state.btnFitW = mkBtn("Fit W", "Fit Width", () => setViewMode("width"));
    state.btn100 = mkBtn("100%", "Actual Size (100%)", () => setViewMode("manual", 1));
    state.btnZen = mkBtn("Zen", "Focus / Zen Mode", () => toggleZen());

    bar.appendChild(state.btnSingle);
    bar.appendChild(state.btnAll);
    bar.appendChild(state.btnFitSlide);
    bar.appendChild(state.btnFitW);
    bar.appendChild(state.btn100);
    bar.appendChild(state.btnZen);
    bar.appendChild(mkBtn("Present", "Start Fullscreen Slideshow", startPresent));
    bar.appendChild(mkBtn("Open", "Open another .pptx", openPicker));
    bar.appendChild(mkBtn("Save .pptx", "Download edited .pptx", savePptx, "kkt-ppt-primary"));
    bar.appendChild(mkBtn("PDF", "Print / Save exact 16:9 PDF", printExact));
    bar.appendChild(mkBtn("Exit", "Return to classic editor", closeWorkspace));

    const main = document.createElement("div");
    main.className = "kkt-ppt-main";

    const strip = document.createElement("aside");
    strip.className = "kkt-ppt-strip";

    const scroll = document.createElement("div");
    scroll.className = "kkt-ppt-scroll";
    const stage = document.createElement("div");
    stage.className = "kkt-ppt-stage";
    scroll.appendChild(stage);

    main.appendChild(strip);
    main.appendChild(scroll);
    root.appendChild(bar);
    root.appendChild(main);

    state.root = root;
    state.strip = strip;
    state.scroll = scroll;
    state.stage = stage;

    root.addEventListener("input", () => {
      // Keep active thumbnail text updated while typing
      const curThumb = state.strip?.children[state.activeIdx]?.querySelector(".kkt-ppt-thumb-txt");
      const curSlide = state.slides[state.activeIdx];
      if (curThumb && curSlide) {
        curThumb.textContent = (curSlide.el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 72) || "(Blank slide)";
      }
    });

    root.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && state.zenMode) { ev.preventDefault(); toggleZen(false); }
      else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "s") { ev.preventDefault(); savePptx(); }
      else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "p") { ev.preventDefault(); printExact(); }
    });
  }

  function bindHostIntegration() {
    const onSel = () => { if (state.active) saveSelectionIfInside(); };
    document.addEventListener("selectionchange", onSel);
    state.cleanupFns.push(() => document.removeEventListener("selectionchange", onSel));

    // Spacebar / Arrow keys navigate slides cleanly when not editing text (prevents upward scroll jump)
    const onDocKey = (ev) => {
      if (!state.active || !state.root || state.presentEl) return;
      const t = ev.target;
      const inEditable = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
      if (inEditable) return;
      if ((ev.code === "Space" && !ev.shiftKey) || ev.key === "ArrowRight" || ev.key === "PageDown") {
        ev.preventDefault(); ev.stopImmediatePropagation();
        selectSlide(state.activeIdx + 1, true);
      } else if ((ev.code === "Space" && ev.shiftKey) || ev.key === "ArrowLeft" || ev.key === "PageUp") {
        ev.preventDefault(); ev.stopImmediatePropagation();
        selectSlide(state.activeIdx - 1, true);
      }
    };
    document.addEventListener("keydown", onDocKey, true);
    state.cleanupFns.push(() => document.removeEventListener("keydown", onDocKey, true));

    const onMouseDown = (ev) => {
      if (!state.active || !state.root || state.root.contains(ev.target)) return;
      const btn = ev.target.closest("button");
      if (!btn) return;
      const txt = (btn.textContent || "").replace(/\s+/g, " ").trim();
      if (RIBBON_TAB_RE.test(txt)) return;
      const r = btn.getBoundingClientRect();
      if (r.top < 78 || r.top > 265) return;
      if (document.activeElement && state.root.contains(document.activeElement)) ev.preventDefault();
    };
    document.addEventListener("mousedown", onMouseDown, true);
    state.cleanupFns.push(() => document.removeEventListener("mousedown", onMouseDown, true));

    const onDocClick = (ev) => {
      if (!state.active || !state.root || state.root.contains(ev.target)) return;
      if (ev.target.closest("#kkt-docx-pill, #kkt-pptx-pill")) return;
      const btn = ev.target.closest("button, [role='button']");
      if (!btn) return;
      const txt = (btn.textContent || "").replace(/\s+/g, " ").trim();
      if (RIBBON_TAB_RE.test(txt)) return;

      const low = txt.toLowerCase();
      const title = (btn.title || btn.getAttribute("aria-label") || "").toLowerCase();
      const onclk = (btn.getAttribute("onclick") || "").toLowerCase();
      const sig = `${low} | ${title} | ${onclk} | ${(btn.id || "").toLowerCase()}`;
      const r = btn.getBoundingClientRect();
      const inTopBar = r.top < 54;
      const inRibbonBody = r.top >= 54 && r.top <= 265;
      const inLeftSidebar = r.left < 245 && r.top >= 54;
      const inRightPanel = r.left > window.innerWidth * 0.72;
      const inZoomZone = (inRightPanel && r.top > window.innerHeight - 150) || (r.top > window.innerHeight - 48 && r.left > window.innerWidth * 0.65);

      if (inTopBar) {
        if (/home|dashboard|start/.test(sig) || /^(word|pdf|ppt)$/i.test(txt)) { closeWorkspace(); return; }
        if (/^present$/i.test(txt)) { ev.preventDefault(); ev.stopImmediatePropagation(); startPresent(); return; }
        if (/^export pdf$/i.test(txt)) { ev.preventDefault(); ev.stopImmediatePropagation(); printExact(); return; }
        if (/(^|\W)undo(\W|$)/.test(sig) && !/redo/.test(sig)) { ev.preventDefault(); ev.stopImmediatePropagation(); runExec("undo"); return; }
        if (/(^|\W)redo(\W|$)/.test(sig)) { ev.preventDefault(); ev.stopImmediatePropagation(); runExec("redo"); return; }
        return;
      }

      if (inLeftSidebar && (/^\+?\s*add(\s*slide|\s*page)?$/i.test(txt) || /add.?(slide|page)/i.test(sig))) {
        ev.preventDefault(); ev.stopImmediatePropagation();
        addBlankSlide();
        return;
      }

      if (inRibbonBody) {
        const stop = () => { ev.preventDefault(); ev.stopImmediatePropagation(); btn.blur(); };
        if (/^new slide$/i.test(txt) || /^add slide$/i.test(txt)) { stop(); addBlankSlide(); return; }
        if (/^duplicate$/i.test(txt)) { stop(); duplicateActiveSlide(); return; }
        if (/^delete$/i.test(txt)) { stop(); deleteActiveSlide(); return; }
        if (/^a4 full page$/i.test(txt) || /full\s*page/i.test(low)) { stop(); setViewMode("page"); return; }
        if (/^fit width$/i.test(txt)) { stop(); setViewMode("width"); return; }
        if (/^print layout$/i.test(txt)) { stop(); setSlideLayout("single"); setViewMode("page"); return; }
        if (/^web layout$/i.test(txt)) { stop(); setSlideLayout("all"); setViewMode("width"); return; }
        if (/^outline pane$/i.test(txt)) { stop(); state.showStrip = !state.showStrip; state.root.classList.toggle("kkt-ppt-hide-strip", !state.showStrip); requestAnimationFrame(applyZoom); return; }
        if (/^focus\s*\/\s*zen$/i.test(txt) || /^focus$/i.test(txt)) { stop(); toggleZen(); return; }
        if (txt === "B" || /\bbold\b/.test(title)) { stop(); runExec("bold"); return; }
        if (txt === "I" || /\bitalic\b/.test(title)) { stop(); runExec("italic"); return; }
        if (txt === "U" || /\bunderline\b/.test(title)) { stop(); runExec("underline"); return; }
        if (txt === "S" || /\bstrike/.test(title)) { stop(); runExec("strikeThrough"); return; }
        if (/^left$/i.test(txt) || /align left|justifyleft/.test(sig)) { stop(); runExec("justifyLeft"); return; }
        if (/^center$/i.test(txt) || /align center|justifycenter/.test(sig)) { stop(); runExec("justifyCenter"); return; }
        if (/^right$/i.test(txt) || /align right|justifyright/.test(sig)) { stop(); runExec("justifyRight"); return; }
        if (/bullets/.test(low)) { stop(); runExec("insertUnorderedList"); return; }
        if (/1\.\s*list/.test(low)) { stop(); runExec("insertOrderedList"); return; }
        if (/^clear format$/i.test(txt)) { stop(); runExec("removeFormat"); return; }
      }

      if (inRightPanel && !inZoomZone) {
        if (/^preview$/i.test(txt)) { ev.preventDefault(); ev.stopImmediatePropagation(); playTransitionOn(state.slides[state.activeIdx]?.el); return; }
        if (/^apply all$/i.test(txt)) { ev.preventDefault(); ev.stopImmediatePropagation(); showToast(`Transition "${state.transitionType}" applied to all ${state.slides.length} slides.`); return; }
        if (/^preview animation$/i.test(txt)) { ev.preventDefault(); ev.stopImmediatePropagation(); previewAnimationOnActive(); return; }
      }

      if (inZoomZone) {
        const stop = () => { ev.preventDefault(); ev.stopImmediatePropagation(); btn.blur(); };
        if (txt === "-" || txt === "\u2212" || /zoom.?out/.test(sig)) { stop(); setViewMode("manual", Math.max(0.25, Math.round((state.currentScale - 0.1) * 20) / 20)); return; }
        if (txt === "+" || /zoom.?in/.test(sig)) { stop(); setViewMode("manual", Math.min(2.5, Math.round((state.currentScale + 0.1) * 20) / 20)); return; }
        if (/^width$/i.test(txt)) { stop(); setViewMode("width"); return; }
        if (/^page$/i.test(txt)) { stop(); setViewMode("page"); return; }
      }
    };
    document.addEventListener("click", onDocClick, true);
    state.cleanupFns.push(() => document.removeEventListener("click", onDocClick, true));

    const onDocInput = (ev) => {
      if (!state.active || !state.root || state.root.contains(ev.target)) return;
      const el = ev.target;
      if (el.tagName === "INPUT" && el.type === "range" && state.hostCache.zoomSliders.includes(el)) {
        ev.stopImmediatePropagation();
        const v = Number(el.value);
        if (Number.isFinite(v) && v >= 20 && v <= 300) setViewMode("manual", v / 100);
      } else if (el.tagName === "INPUT" && el.type === "color") {
        const sig = `${el.id || ""} ${el.title || ""}`.toLowerCase();
        if (/bg|high|fill|back/.test(sig)) runExec("hiliteColor", el.value);
        else runExec("foreColor", el.value);
      }
    };
    document.addEventListener("input", onDocInput, true);
    state.cleanupFns.push(() => document.removeEventListener("input", onDocInput, true));

    const onDocChange = (ev) => {
      if (!state.active || !state.root || state.root.contains(ev.target)) return;
      const el = ev.target;
      if (el.tagName === "INPUT" && el.type === "checkbox") {
        const lbl = (el.parentElement?.textContent || "").toLowerCase();
        if (lbl.includes("stagger")) state.staggerBullets = el.checked;
        return;
      }
      if (el.tagName !== "SELECT") return;
      const val = (el.value || "").trim();
      const txt = (el.options[el.selectedIndex]?.textContent || "").trim();

      if (state.hostCache.zoomSelects.includes(el)) {
        ev.stopImmediatePropagation();
        const pct = parseInt(val || txt, 10);
        if (Number.isFinite(pct) && pct >= 25 && pct <= 300) setViewMode("manual", pct / 100);
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.left > window.innerWidth * 0.72) {
        if (/transition:/i.test(txt)) state.transitionType = txt.replace(/^transition:\s*/i, "");
        else if (/anim:/i.test(txt)) state.animType = txt.replace(/^anim:\s*/i, "");
        else if (/(\d+(\.\d+)?)s/i.test(txt)) state.transitionDur = parseFloat(RegExp.$1) || 0.5;
      } else if (r.top >= 54 && r.top <= 265) {
        if (/^\d{1,2}(\.\d)?(pt|px)?$/.test(val) && parseFloat(val) >= 6 && parseFloat(val) <= 96) {
          applySpanStyle("fontSize", `${parseFloat(val)}pt`);
        } else if (val && !/case|line|style|title/i.test(el.options[0]?.textContent || "")) {
          applySpanStyle("fontFamily", `"${val}", Arial, sans-serif`);
        }
      }
    };
    document.addEventListener("change", onDocChange, true);
    state.cleanupFns.push(() => document.removeEventListener("change", onDocChange, true));
  }

  function attachToHost() {
    const host = findCenterHost();
    state.host = host;

    if (host) {
      const cs = getComputedStyle(host);
      const canInside = (cs.overflowY === "auto" || cs.overflowY === "scroll") && host.clientHeight >= 220;
      if (canInside) {
        state.docked = false;
        state.hostOrigClass = host.classList.contains("kkt-ppt-host-active");
        host.classList.add("kkt-ppt-host-active");

        const hideSiblings = () => {
          for (const ch of Array.from(host.children)) {
            if (ch.id === "kkt-ppt-root") continue;
            if (!ch.classList.contains("kkt-ppt-hidden-orig")) {
              ch.classList.add("kkt-ppt-hidden-orig");
              state.hiddenNodes.push(ch);
            }
          }
        };
        hideSiblings();
        host.appendChild(state.root);

        let moBusy = false;
        state.hostObserver = new MutationObserver(() => {
          if (moBusy || !state.active) return;
          moBusy = true;
          try {
            if (!host.contains(state.root)) host.appendChild(state.root);
            hideSiblings();
          } finally {
            moBusy = false;
          }
        });
        state.hostObserver.observe(host, { childList: true });
      } else {
        state.docked = true;
        state.root.classList.add("kkt-ppt-docked");
        document.body.appendChild(state.root);
        applyDockedRect();
        const onR = () => applyDockedRect();
        window.addEventListener("resize", onR);
        state.cleanupFns.push(() => window.removeEventListener("resize", onR));
      }
    } else {
      state.docked = true;
      state.root.classList.add("kkt-ppt-docked");
      document.body.appendChild(state.root);
      applyDockedRect();
      const onR = () => applyDockedRect();
      window.addEventListener("resize", onR);
      state.cleanupFns.push(() => window.removeEventListener("resize", onR));
    }

    state.lastW = state.scroll.clientWidth;
    state.lastH = state.scroll.clientHeight;
    state.resizeObserver = new ResizeObserver(() => {
      if (state.resizeRaf) return;
      state.resizeRaf = requestAnimationFrame(() => {
        state.resizeRaf = 0;
        if (!state.active || !state.scroll) return;
        if (state.docked) applyDockedRect();
        const w = state.scroll.clientWidth, h = state.scroll.clientHeight;
        if (Math.abs(w - state.lastW) > 2 || Math.abs(h - state.lastH) > 2) {
          state.lastW = w; state.lastH = h;
          applyZoom();
        }
      });
    });
    state.resizeObserver.observe(state.scroll);

    cacheHostControls();
    bindHostIntegration();
  }

  function teardownDomOnly() {
    stopPresent();
    if (state.resizeRaf) { cancelAnimationFrame(state.resizeRaf); state.resizeRaf = 0; }
    if (state.hostObserver) { state.hostObserver.disconnect(); state.hostObserver = null; }
    if (state.resizeObserver) { state.resizeObserver.disconnect(); state.resizeObserver = null; }
    while (state.cleanupFns.length) state.cleanupFns.pop()();
    restoreHostControls();
    for (const n of state.hiddenNodes) n.classList.remove("kkt-ppt-hidden-orig");
    state.hiddenNodes = [];
    if (state.host && !state.hostOrigClass) state.host.classList.remove("kkt-ppt-host-active");
    if (state.root) { state.root.remove(); state.root = null; }
    state.slides = [];
    state.zenMode = false;
  }

  function closeWorkspace() {
    teardownDomOnly();
    state.active = false;
  }

  function reShowWorkspace() {
    if (state.active) { showToast("PPT Workspace is already open."); return; }
    if (state.rawBuffer) openPptxInWorkspace(state.rawBuffer, state.fileName);
    else openPicker();
  }

  function openPicker() {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = ".pptx";
    inp.style.display = "none";
    inp.addEventListener("change", async (ev) => {
      const f = ev.target.files && ev.target.files[0];
      if (f) {
        const buf = await f.arrayBuffer();
        await openPptxInWorkspace(buf, f.name);
      }
      setTimeout(() => inp.remove(), 1000);
    });
    document.body.appendChild(inp);
    inp.click();
  }

  async function openPptxInWorkspace(arrayBufferOrFile, fileName = "presentation.pptx") {
    if (!global.KaakithamPptxFix || typeof JSZip === "undefined") {
      showToast("KaakithamPptxFix or JSZip not loaded yet.");
      return;
    }
    if (global.KaakithamWordWorkspace && global.KaakithamWordWorkspace.isActive()) {
      global.KaakithamWordWorkspace.closeWorkspace();
    }
    const buf = arrayBufferOrFile instanceof ArrayBuffer ? arrayBufferOrFile : await arrayBufferOrFile.arrayBuffer();

    teardownDomOnly();
    state.active = true;
    state.rawBuffer = buf;
    state.fileName = fileName;
    state.activeIdx = 0;

    buildChrome();
    attachToHost();

    try {
      const res = await global.KaakithamPptxFix.importPptxFixed(buf, state.stage);
      state.slideW = res.slideW || 960;
      state.slideH = res.slideH || 540;
      wireEditableSlides();
      setSlideLayout("single");
      selectSlide(0, false);
      applyZoom();
      showToast(`PPT Workspace v2 ready — ${state.slides.length} slides.`);
    } catch (err) {
      console.error("PPT Workspace failed:", err);
      if (state.metaSpan) state.metaSpan.textContent = `Error: ${err.message || err}`;
      showToast(`Could not load PPTX: ${err.message || err}`, 4000);
    }
  }

  global.KaakithamPptWorkspace = {
    openPptxInWorkspace,
    reShowWorkspace,
    closeWorkspace,
    addBlankSlide,
    duplicateActiveSlide,
    deleteActiveSlide,
    savePptx,
    printExact,
    startPresent,
    setViewMode,
    setSlideLayout,
    selectSlide,
    toggleZen,
    isActive: () => state.active
  };
})(window);