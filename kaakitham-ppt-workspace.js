/**
 * Kaakitham Studio — Editable Exact PowerPoint Workspace (v8)
 */
(function (global) {
  const RIBBON_TAB_RE = /^(Home|Insert|Design|Transitions|Animations|Slide Show|Layout|Review|View|PDF Studio)$/i;
  const P_NS = "http://schemas.openxmlformats.org/presentationml/2006/main";
  const R_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const PKG_REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships";
  const CT_NS = "http://schemas.openxmlformats.org/package/2006/content-types";
  const SLIDE_REL_TYPE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide";
  const LAYOUT_REL_TYPE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout";
  const SLIDE_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.presentationml.slide+xml";
  const EMU_PER_PX = 9525;

  const domParser = new DOMParser();
  const xmlSer = new XMLSerializer();

  const ln = (el) => (el && (el.localName || el.nodeName.split(":").pop())) || "";
  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&" + "amp;")
      .replace(/</g, "&" + "lt;")
      .replace(/>/g, "&" + "gt;")
      .replace(/"/g, "&" + "quot;");

  function showToast(msg, ms = 2400) {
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
    sidebarHost: null,
    sidebarHidden: [],
    outerSlidePanels: [],
    hostThumbsWrap: null,
    hostObserver: null,
    resizeObserver: null,
    pptxDisconnect: null,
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
    showStrip: false,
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
    extraObservers: [],
    cleanupFns: []
  };

  function findCenterHost() {
    const ms = document.getElementById("middleStage");
    if (ms && ms.id !== "kkt-ppt-root" && ms.getBoundingClientRect().width >= 200) {
      return ms;
    }
    const selectors = [
      "#middleStage", "#canvas-container", "#editor-scroll", "#pages-container",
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

  function findLeftSlidesContainer() {
    const card1 = Array.from(document.querySelectorAll("div,span")).find((el) => {
      if (el.closest("#kkt-ppt-root")) return false;
      const r = el.getBoundingClientRect();
      return r.left < 260 && r.width > 0 && el.children.length === 0 && /^(Slide|Page)\s*1$/i.test((el.textContent || "").trim());
    });
    let cur = card1 ? card1.parentElement : null;
    while (cur && cur !== document.body) {
      const cs = getComputedStyle(cur);
      const r = cur.getBoundingClientRect();
      if (r.left < 250 && r.width >= 80 && r.width <= 340 && r.height >= 140 &&
          (cs.overflowY === "auto" || cs.overflowY === "scroll")) {
        return cur;
      }
      cur = cur.parentElement;
    }
    return null;
  }

  function hideOuterSlidesPanels() {
    if (state.outerSlidePanels.length) return;
    const winW = window.innerWidth;
    const candidates = Array.from(document.querySelectorAll("aside,section,div")).filter((el) => {
      if (el.closest("#kkt-ppt-root, #kkt-ppt-host-thumbs")) return false;
      const r = el.getBoundingClientRect();
      if (r.width < 90 || r.width > 340 || r.height < 220 || r.left > winW * 0.35) return false;
      const txt = (el.textContent || "");
      return /SLIDES\s*\d+/i.test(txt) && /Blank page|Slide\s*2/i.test(txt);
    });
    const outermost = candidates.filter((el) => !candidates.some((o) => o !== el && o.contains(el)));
    for (const panel of outermost) {
      if (panel === state.sidebarHost || panel.contains(state.sidebarHost)) continue;
      panel.classList.add("kkt-ppt-host-sidebar-hidden");
      state.outerSlidePanels.push(panel);
    }
  }

  function findRightPanelWidth() {
    const winW = window.innerWidth;
    const anchor = Array.from(document.querySelectorAll("button,div,span")).find((el) => {
      if (el.closest("#kkt-ppt-root")) return false;
      const t = (el.textContent || "").trim();
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.left > winW * 0.65 && /^(Select All Shapes|Union|Semi-Circle|Preview Animation|SHAPES\s*&\s*MERGE)$/i.test(t);
    });
    if (!anchor) return 0;
    let cur = anchor.parentElement, bestW = 0;
    while (cur && cur !== document.body) {
      const r = cur.getBoundingClientRect();
      if (r.right >= winW - 32 && r.width >= 160 && r.width <= 380 && r.height >= 240) {
        bestW = Math.round(winW - r.left);
      }
      cur = cur.parentElement;
    }
    return bestW;
  }

  function applyDockedRect() {
    if (!state.docked || !state.root || state.zenMode) return;
    const isNarrow = window.innerWidth <= 1100;
    let top = isNarrow ? 96 : 148;
    const target = state.host || document.getElementById("middleStage");
    if (target) {
      const r = target.getBoundingClientRect();
      if (r.height >= 120) top = Math.max(0, Math.round(r.top));
    }
    const rightW = isNarrow ? 0 : findRightPanelWidth();
    state.root.style.top = `${top}px`;
    state.root.style.left = "0px";
    state.root.style.setProperty("--kkt-right-panel", `${rightW}px`);
    state.root.style.setProperty("right", `${rightW}px`, "important");
    state.root.style.bottom = "0px";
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
      if (el.children.length === 0 && r.left > winW * 0.72 && r.top > winH - 145 && /^\d{2,3}%$/.test(txt)) {
        hc.zoomLabels.push(el);
      }
      if (!hc.sidebarBadge && r.left < 220 && r.top > 90 && r.top < 360 && /^(SLIDES|PAGES)\s*\d+$/i.test(txt)) {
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

    for (const panel of state.outerSlidePanels) panel.classList.remove("kkt-ppt-host-sidebar-hidden");
    state.outerSlidePanels = [];

    if (state.hostThumbsWrap) { state.hostThumbsWrap.remove(); state.hostThumbsWrap = null; }
    for (const n of state.sidebarHidden) n.classList.remove("kkt-ppt-hidden-orig");
    state.sidebarHidden = [];
    state.sidebarHost = null;
    if (state.root) state.root.classList.remove("kkt-ppt-has-host-sidebar");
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
    applyDockedRect();
    const availW = Math.max(200, state.scroll.clientWidth - 28);
    const availH = Math.max(140, state.scroll.clientHeight - 28);
    let lastScale = 1;

    for (const s of state.slides) {
      const natW = s.natW || state.slideW || 960;
      const natH = s.natH || state.slideH || 540;
      let scale = 1;
      if (state.zoomMode === "page") {
        scale = Math.max(0.15, Math.min(1.5, Math.min(availW / natW, availH / natH)));
      } else if (state.zoomMode === "width") {
        scale = Math.max(0.15, Math.min(1.8, availW / natW));
      } else {
        scale = Math.max(0.15, Math.min(2.5, state.zoomVal));
      }
      lastScale = scale;
      const boxW = Math.floor(natW * scale);
      const boxH = Math.floor(natH * scale);
      s.el.style.setProperty("width", `${boxW}px`, "important");
      s.el.style.setProperty("height", `${boxH}px`, "important");
      s.innerEl.style.width = `${natW}px`;
      s.innerEl.style.height = `${natH}px`;
      s.innerEl.style.transformOrigin = "0 0";
      s.innerEl.style.transform = `scale(${scale.toFixed(4)})`;
    }

    state.currentScale = lastScale;
    updateModeButtons();
    syncHostStatusAndZoom();
  }

  function setViewMode(mode, zoomVal) {
    state.zoomMode = mode;
    if (typeof zoomVal === "number" && Number.isFinite(zoomVal)) state.zoomVal = zoomVal;
    applyZoom();
  }

  function setSlideLayout(layout) {
    state.viewLayout = layout; if (state.root) state.root.classList.toggle("kkt-ppt-layout-all", layout === "all");
    state.slides.forEach((s, i) => {
      s.el.classList.toggle("kkt-ppt-slide-hidden", layout === "single" && i !== state.activeIdx);
    });
    updateModeButtons();
    requestAnimationFrame(applyZoom);
  }

  function getActiveThumbContainer() {
    if (!state.sidebarHost && !state.zenMode) {
      state.sidebarHost = findLeftSlidesContainer();
      if (state.sidebarHost) {
        for (const ch of Array.from(state.sidebarHost.children)) {
          if (ch.id === "kkt-ppt-host-thumbs") continue;
          if (!ch.classList.contains("kkt-ppt-hidden-orig")) {
            ch.classList.add("kkt-ppt-hidden-orig");
            state.sidebarHidden.push(ch);
          }
        }
        state.hostThumbsWrap = document.createElement("div");
        state.hostThumbsWrap.id = "kkt-ppt-host-thumbs";
        state.sidebarHost.appendChild(state.hostThumbsWrap);
        state.showStrip = false;
        if (state.root) state.root.classList.add("kkt-ppt-has-host-sidebar", "kkt-ppt-hide-strip");
      }
      hideOuterSlidesPanels();
    }
    if (state.hostThumbsWrap && !state.zenMode) return state.hostThumbsWrap;
    if (state.root && state.zenMode) state.root.classList.remove("kkt-ppt-has-host-sidebar", "kkt-ppt-hide-strip");
    return state.strip;
  }

  function rebuildFilmstrip() {
    const target = getActiveThumbContainer();
    if (!target) return;
    target.innerHTML = "";
    const frag = document.createDocumentFragment();
    state.slides.forEach((s, i) => {
      s.idx = i;
      const card = document.createElement("div");
      card.className = "kkt-ppt-thumb" + (i === state.activeIdx ? " kkt-ppt-thumb-active" : "");
      const snippet = (s.innerEl.textContent || "").replace(/\s+/g, " ").trim().slice(0, 72) || "(Visual slide)";
      card.innerHTML = `<div class="kkt-ppt-thumb-txt">${esc(snippet)}</div><div class="kkt-ppt-thumb-foot"><span class="kkt-ppt-thumb-num">Slide ${i + 1}</span><span class="kkt-ppt-thumb-actions"><button type="button" class="kkt-ppt-thumb-move" data-dir="-1" title="Move slide up"${i === 0 ? " disabled" : ""}>\u25b2</button><button type="button" class="kkt-ppt-thumb-move" data-dir="1" title="Move slide down"${i === state.slides.length - 1 ? " disabled" : ""}>\u25bc</button></span></div>`;
      card.querySelectorAll(".kkt-ppt-thumb-move").forEach((btn) => {
        btn.addEventListener("mousedown", (ev) => { ev.preventDefault(); ev.stopPropagation(); });
        btn.addEventListener("click", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          btn.blur();
          moveSlide(i, Number(btn.dataset.dir || 0));
        });
      });
      card.onclick = () => selectSlide(i, true);
      frag.appendChild(card);
    });
    target.appendChild(frag);
  }

  function selectSlide(idx, withTransition = false) {
    if (!state.slides.length) return;
    const clamped = Math.max(0, Math.min(state.slides.length - 1, idx));
    state.activeIdx = clamped;
    state.slides.forEach((s, i) => {
      s.el.classList.toggle("kkt-ppt-slide-hidden", state.viewLayout === "single" && i !== clamped);
    });
    const thumbBox = getActiveThumbContainer();
    if (thumbBox) {
      thumbBox.querySelectorAll(".kkt-ppt-thumb").forEach((c, i) => {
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

  function makeFitWrapper(contentNode, natW, natH) {
    const fitBox = document.createElement("div");
    fitBox.className = "kkt-ppt-fit-box";
    const fitInner = document.createElement("div");
    fitInner.className = "kkt-ppt-fit-inner";
    fitInner.style.width = `${natW}px`;
    fitInner.style.height = `${natH}px`;
    fitInner.appendChild(contentNode);
    fitBox.appendChild(fitInner);
    return { fitBox, fitInner };
  }

  function addBlankSlide() {
    if (!state.active || !state.stage) return;
    const insertIdx = Math.min(state.slides.length, state.activeIdx + 1);
    const natW = state.slideW;
    const natH = state.slideH;

    const canvas = document.createElement("div");
    canvas.style.cssText = `position:relative;width:${natW}px;height:${natH}px;background:#ffffff;box-sizing:border-box;padding:56px 64px;font-family:"Aptos","Calibri","Segoe UI",Arial,sans-serif;color:#0f172a;display:flex;flex-direction:column;gap:24px;`;

    const titleEl = document.createElement("div");
    titleEl.setAttribute("contenteditable", "true");
    titleEl.setAttribute("spellcheck", "true");
    titleEl.dataset.kktPptEdit = "1";
    titleEl.dataset.kktPptRole = "title";
    titleEl.style.cssText = "font-size:36px;font-weight:700;line-height:1.2;color:#0f172a;padding:6px;border-bottom:2px solid #e2e8f0;";
    titleEl.textContent = `Slide ${insertIdx + 1} Title`;

    const bodyEl = document.createElement("div");
    bodyEl.setAttribute("contenteditable", "true");
    bodyEl.setAttribute("spellcheck", "true");
    bodyEl.dataset.kktPptEdit = "1";
    bodyEl.dataset.kktPptRole = "body";
    bodyEl.style.cssText = "font-size:22px;line-height:1.5;color:#334155;padding:6px;flex:1;white-space:pre-wrap;";
    bodyEl.textContent = "Click to add slide content...";

    canvas.appendChild(titleEl);
    canvas.appendChild(bodyEl);

    const { fitBox, fitInner } = makeFitWrapper(canvas, natW, natH);
    const refEl = state.slides[insertIdx]?.el || null;
    if (refEl) state.stage.insertBefore(fitBox, refEl);
    else state.stage.appendChild(fitBox);

    const rec = {
      idx: insertIdx, el: fitBox, innerEl: fitInner, natW, natH,
      kind: "blank", origPath: null, origSldId: null, origRId: null, dupFromPath: null,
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
    const clonedInner = src.innerEl.firstElementChild.cloneNode(true);
    const { fitBox, fitInner } = makeFitWrapper(clonedInner, src.natW, src.natH);

    const insertIdx = state.activeIdx + 1;
    const refEl = state.slides[insertIdx]?.el || null;
    if (refEl) state.stage.insertBefore(fitBox, refEl);
    else state.stage.appendChild(fitBox);

    const srcOrigMap = src.editItems.map((it) => it.origText);
    const editItems = Array.from(fitInner.querySelectorAll('[data-kkt-ppt-edit="1"]')).map((el, i) => ({
      el,
      origText: srcOrigMap[i] !== undefined ? srcOrigMap[i] : (el.textContent || "").replace(/\s+/g, " ").trim()
    }));

    const sourcePath = src.origPath || src.dupFromPath || null;
    state.slides.splice(insertIdx, 0, {
      idx: insertIdx, el: fitBox, innerEl: fitInner, natW: src.natW, natH: src.natH,
      kind: sourcePath ? "dup" : "blank",
      origPath: null, origSldId: null, origRId: null, dupFromPath: sourcePath,
      editItems
    });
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

  function moveSlide(fromIdx, delta) {
    if (!state.active || !state.stage || state.slides.length < 2) return;
    const toIdx = fromIdx + delta;
    if (fromIdx < 0 || fromIdx >= state.slides.length || toIdx < 0 || toIdx >= state.slides.length) return;

    const [rec] = state.slides.splice(fromIdx, 1);
    state.slides.splice(toIdx, 0, rec);

    // Keep DOM stage order aligned with state.slides so All-Slides and Save .pptx match
    const frag = document.createDocumentFragment();
    for (const s of state.slides) frag.appendChild(s.el);
    state.stage.appendChild(frag);

    state.activeIdx = toIdx;
    rebuildFilmstrip();
    selectSlide(toIdx, false);
    applyZoom();
    showToast(`Moved slide to position ${toIdx + 1} of ${state.slides.length}`);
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
      if (state.zenMode) {
        state.showStrip = true;
        state.root.classList.remove("kkt-ppt-has-host-sidebar", "kkt-ppt-hide-strip");
      } else if (state.hostThumbsWrap) {
        state.showStrip = false;
        state.root.classList.add("kkt-ppt-has-host-sidebar", "kkt-ppt-hide-strip");
      }
    }
    rebuildFilmstrip();
    updateModeButtons();
    requestAnimationFrame(applyZoom);
    if (state.zenMode) showToast("Focus / Zen Mode — press Esc to exit.");
  }

  async function readOriginalSlideMeta(buf) {
    const out = [];
    try {
      const zip = await JSZip.loadAsync(buf);
      const presFile = zip.file("ppt/presentation.xml");
      const relsFile = zip.file("ppt/_rels/presentation.xml.rels");
      if (!presFile || !relsFile) return out;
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
          const sldId = n.getAttribute("id") || "";
          const rid = n.getAttributeNS(R_NS, "id") || n.getAttribute("r:id") || "";
          const tgt = relMap[rid] || "";
          const norm = tgt ? (tgt.startsWith("ppt/") ? tgt : "ppt/" + tgt.replace(/^\/+/, "")) : "";
          out.push({ path: norm, sldId, rId: rid });
        }
        for (const c of n.children) q.push(c);
      }
    } catch (_) {}
    return out;
  }

  function extractIntrinsicCanvas(rawEl) {
    const rect = rawEl.getBoundingClientRect();
    let best = rawEl;
    let bestW = Number(state.slideW) || 960;
    let bestH = Number(state.slideH) || 540;

    const candidates = [rawEl, ...Array.from(rawEl.querySelectorAll("div"))];
    for (const el of candidates) {
      const sw = parseFloat(el.style.width) || 0;
      const sh = parseFloat(el.style.height) || 0;
      if (sw >= 500 && sh >= 260) {
        best = el;
        bestW = sw;
        bestH = sh;
        break;
      }
    }
    if (best === rawEl && rect.width > 200 && rect.height > 120) {
      const ratio = bestW / Math.max(1, bestH);
      bestW = Math.max(bestW, Math.round(rect.width));
      bestH = Math.round(bestW / ratio);
    }

    best.style.transform = "none";
    best.style.transformOrigin = "top left";
    best.style.margin = "0";
    best.style.maxWidth = "none";
    best.style.overflow = "visible";
    best.style.width = `${bestW}px`;
    best.style.height = `${bestH}px`;
    best.style.position = "relative";
    return { canvasEl: best, natW: bestW, natH: bestH };
  }

  function wireEditableSlides(origMeta = []) {
    state.slides = [];
    const rawSlides = Array.from(state.stage.children).filter(
      (el) => el.nodeType === 1 && ((el.className || "").toLowerCase().includes("slide") || el.offsetHeight > 40)
    );
    state.stage.innerHTML = "";

    rawSlides.forEach((rawEl, idx) => {
      const { canvasEl, natW, natH } = extractIntrinsicCanvas(rawEl);
      const { fitBox, fitInner } = makeFitWrapper(canvasEl, natW, natH);
      state.stage.appendChild(fitBox);

      const editItems = [];
      const seen = new Set();
      canvasEl.querySelectorAll("p, li, td, th, div").forEach((el) => {
        if (el.closest("svg")) return;
        if (el.querySelector("p, li, table, img, svg")) return;
        const txt = (el.textContent || "").replace(/\s+/g, " ").trim();
        if (!txt) return;
        let cur = el.parentElement;
        while (cur && cur !== canvasEl) {
          if (seen.has(cur)) return;
          cur = cur.parentElement;
        }
        seen.add(el);
        el.setAttribute("contenteditable", "true");
        el.setAttribute("spellcheck", "true");
        el.dataset.kktPptEdit = "1";
        editItems.push({ el, origText: txt });
      });

      const meta = origMeta[idx] || {};
      state.slides.push({
        idx, el: fitBox, innerEl: fitInner, natW, natH,
        kind: "orig",
        origPath: meta.path || `ppt/slides/slide${idx + 1}.xml`,
        origSldId: meta.sldId || null,
        origRId: meta.rId || null,
        dupFromPath: null,
        editItems
      });
    });

    rebuildFilmstrip();
  }

  // === v81 Insert, Arrange, Align & Boolean Merge Shapes Engine ===
  function getActiveCanvas() {
    const s = state.slides[state.activeIdx];
    if (!s || !s.innerEl) return null;
    let layer = s.innerEl.querySelector(":scope > .kkt-ppt-obj-layer");
    if (!layer) {
      layer = document.createElement("div");
      layer.className = "kkt-ppt-obj-layer";
      s.innerEl.appendChild(layer);
    }
    return layer;
  }

  function getSelectedObjs() {
    const c = getActiveCanvas();
    return c ? Array.from(c.querySelectorAll(".kkt-ppt-obj.kkt-ppt-obj-sel")) : [];
  }

  function clearObjSelection() {
    const c = getActiveCanvas();
    if (c) c.querySelectorAll(".kkt-ppt-obj.kkt-ppt-obj-sel").forEach((el) => el.classList.remove("kkt-ppt-obj-sel"));
      updateObjActionBar(); // clear-sync
  }

  function selectAllShapes() {
    const c = getActiveCanvas();
    if (!c) return 0;
    const all = Array.from(c.querySelectorAll(".kkt-ppt-obj"));
    all.forEach((el) => el.classList.add("kkt-ppt-obj-sel"));
    showToast(`Selected ${all.length} object(s)`);
    return all.length;
  }

    // v115: Smart Alignment Guides & Snap-to-Edges
  function ensureSnapGuideStyles() {
    if (document.getElementById("kkt-v115-snap-style")) return;
    const st = document.createElement("style");
    st.id = "kkt-v115-snap-style";
    st.textContent = `
      .kkt-ppt-snap-guide {
        position: absolute;
        pointer-events: none;
        z-index: 9998;
      }
      .kkt-ppt-snap-guide.v {
        width: 1px;
        border-left: 1px dashed #ec4899;
        box-shadow: 0 0 2px rgba(236, 72, 153, 0.45);
      }
      .kkt-ppt-snap-guide.h {
        height: 1px;
        border-top: 1px dashed #ec4899;
        box-shadow: 0 0 2px rgba(236, 72, 153, 0.45);
      }
      .kkt-ppt-snap-guide.center {
        border-color: #6366f1;
        border-style: solid;
        box-shadow: 0 0 3px rgba(99, 102, 241, 0.55);
      }
      .kkt-ppt-snap-badge {
        position: absolute;
        pointer-events: none;
        z-index: 9999;
        padding: 2px 6px;
        border-radius: 4px;
        background: rgba(15, 23, 42, 0.88);
        color: #fff;
        font: 600 10px/1.2 system-ui, -apple-system, sans-serif;
        white-space: nowrap;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.25);
      }
    `;
    document.head.appendChild(st);
  }

  function clearSnapGuides(container) {
    if (!container) return;
    container.querySelectorAll(".kkt-ppt-snap-guide, .kkt-ppt-snap-badge").forEach((n) => n.remove());
  }

  function collectSnapTargets(container, excludeSet) {
    const cw = container.clientWidth || container.offsetWidth || 960;
    const ch = container.clientHeight || container.offsetHeight || 540;
    const vTargets = [
      { pos: 0, spanStart: 0, spanEnd: ch, isCenter: false, label: "Left Edge" },
      { pos: cw / 2, spanStart: 0, spanEnd: ch, isCenter: true, label: "Center" },
      { pos: cw, spanStart: 0, spanEnd: ch, isCenter: false, label: "Right Edge" }
    ];
    const hTargets = [
      { pos: 0, spanStart: 0, spanEnd: cw, isCenter: false, label: "Top Edge" },
      { pos: ch / 2, spanStart: 0, spanEnd: cw, isCenter: true, label: "Middle" },
      { pos: ch, spanStart: 0, spanEnd: cw, isCenter: false, label: "Bottom Edge" }
    ];

    for (const child of Array.from(container.children)) {
      if (excludeSet.has(child)) continue;
      if (child.classList.contains("kkt-ppt-snap-guide") || child.classList.contains("kkt-ppt-snap-badge")) continue;
      const w = child.offsetWidth || 0;
      const h = child.offsetHeight || 0;
      if (w < 4 || h < 4) continue;
      const cs = window.getComputedStyle(child);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      const l = Number.isFinite(parseFloat(child.style.left)) ? parseFloat(child.style.left) : child.offsetLeft;
      const t = Number.isFinite(parseFloat(child.style.top)) ? parseFloat(child.style.top) : child.offsetTop;

      vTargets.push(
        { pos: l, spanStart: t, spanEnd: t + h, isCenter: false, label: "Align L" },
        { pos: l + w / 2, spanStart: t, spanEnd: t + h, isCenter: false, label: "Align CX" },
        { pos: l + w, spanStart: t, spanEnd: t + h, isCenter: false, label: "Align R" }
      );
      hTargets.push(
        { pos: t, spanStart: l, spanEnd: l + w, isCenter: false, label: "Align T" },
        { pos: t + h / 2, spanStart: l, spanEnd: l + w, isCenter: false, label: "Align CY" },
        { pos: t + h, spanStart: l, spanEnd: l + w, isCenter: false, label: "Align B" }
      );
    }
    return { cw, ch, vTargets, hTargets };
  }

  function computeSnapAxis(edges, targets, threshold = 6) {
    let best = null;
    for (const edge of edges) {
      for (const t of targets) {
        const diff = t.pos - edge.val;
        const dist = Math.abs(diff);
        if (dist <= threshold && (!best || dist < best.dist)) {
          best = { diff, dist, target: t };
        }
      }
    }
    return best;
  }

  function renderSnapGuides(container, vSnap, hSnap, box) {
    ensureSnapGuideStyles();
    clearSnapGuides(container);
    const labels = [];
    if (vSnap) {
      const line = document.createElement("div");
      line.className = "kkt-ppt-snap-guide v" + (vSnap.target.isCenter ? " center" : "");
      const top = Math.max(0, Math.min(vSnap.target.spanStart, box.t) - 10);
      const bottom = Math.max(vSnap.target.spanEnd, box.t + box.h) + 10;
      line.style.left = `${Math.round(vSnap.target.pos)}px`;
      line.style.top = `${Math.round(top)}px`;
      line.style.height = `${Math.max(12, Math.round(bottom - top))}px`;
      container.appendChild(line);
      labels.push(vSnap.target.label);
    }
    if (hSnap) {
      const line = document.createElement("div");
      line.className = "kkt-ppt-snap-guide h" + (hSnap.target.isCenter ? " center" : "");
      const left = Math.max(0, Math.min(hSnap.target.spanStart, box.l) - 10);
      const right = Math.max(hSnap.target.spanEnd, box.l + box.w) + 10;
      line.style.top = `${Math.round(hSnap.target.pos)}px`;
      line.style.left = `${Math.round(left)}px`;
      line.style.width = `${Math.max(12, Math.round(right - left))}px`;
      container.appendChild(line);
      labels.push(hSnap.target.label);
    }
    if (labels.length) {
      const badge = document.createElement("div");
      badge.className = "kkt-ppt-snap-badge";
      badge.textContent = labels.join(" • ");
      badge.style.left = `${Math.max(4, Math.round(box.l))}px`;
      badge.style.top = `${Math.max(4, Math.round(box.t - 22))}px`;
      container.appendChild(badge);
    }
  }

  // v116: Object Rotation Handle & Layer Z-Order Engine
  function ensureTransformUiStyles() {
    if (document.getElementById("kkt-v116-transform-style")) return;
    const st = document.createElement("style");
    st.id = "kkt-v116-transform-style";
    st.textContent = `
      .kkt-ppt-rot-stem {
        position: absolute;
        left: 50%;
        top: -24px;
        width: 2px;
        height: 24px;
        margin-left: -1px;
        background: #4f46e5;
        pointer-events: none;
        z-index: 2;
      }
      .kkt-ppt-rot-handle {
        position: absolute;
        left: 50%;
        top: -34px;
        width: 18px;
        height: 18px;
        margin-left: -9px;
        border-radius: 999px;
        background: #ffffff;
        border: 2px solid #4f46e5;
        color: #4f46e5;
        display: flex;
        align-items: center;
        justify-content: center;
        font: 700 11px/1 system-ui, sans-serif;
        cursor: grab;
        user-select: none;
        box-shadow: 0 2px 6px rgba(15, 23, 42, 0.25);
        z-index: 3;
      }
      .kkt-ppt-rot-handle:active {
        cursor: grabbing;
        background: #4f46e5;
        color: #ffffff;
      }
      .kkt-ppt-obj:not(.kkt-ppt-obj-sel) > .kkt-ppt-rot-handle,
      .kkt-ppt-obj:not(.kkt-ppt-obj-sel) > .kkt-ppt-rot-stem {
        display: none !important;
      }
      .kkt-ppt-rot-badge {
        position: fixed;
        pointer-events: none;
        z-index: 100001;
        padding: 3px 8px;
        border-radius: 6px;
        background: rgba(15, 23, 42, 0.92);
        color: #ffffff;
        font: 600 11px/1.2 system-ui, sans-serif;
        box-shadow: 0 4px 10px rgba(0, 0, 0, 0.28);
      }
      .kkt-ppt-z-bar {
        position: fixed;
        left: 50%;
        bottom: 18px;
        transform: translateX(-50%);
        z-index: 100000;
        display: none;
        align-items: center;
        gap: 4px;
        padding: 6px 10px;
        border-radius: 999px;
        background: rgba(15, 23, 42, 0.94);
        border: 1px solid rgba(148, 163, 184, 0.35);
        box-shadow: 0 8px 24px rgba(15, 23, 42, 0.32);
        backdrop-filter: blur(8px);
        color: #f8fafc;
        font: 600 11px/1 system-ui, -apple-system, sans-serif;
      }
      .kkt-ppt-z-bar.show { display: inline-flex; }
      .kkt-ppt-z-bar button {
        appearance: none;
        border: 1px solid rgba(148, 163, 184, 0.28);
        background: rgba(30, 41, 59, 0.9);
        color: #f8fafc;
        border-radius: 999px;
        padding: 5px 9px;
        font: 600 11px/1 system-ui, sans-serif;
        cursor: pointer;
        white-space: nowrap;
      }
      .kkt-ppt-z-bar button:hover {
        background: #4f46e5;
        border-color: #6366f1;
      }
      .kkt-ppt-z-sep {
        width: 1px;
        height: 16px;
        background: rgba(148, 163, 184, 0.35);
        margin: 0 3px;
      }
      .kkt-ppt-z-info {
        padding: 0 6px;
        color: #cbd5e1;
        font-variant-numeric: tabular-nums;
      }
    `;
    document.head.appendChild(st);
  }

  function normalizeAngle(deg) {
    let a = Math.round(deg) % 360;
    if (a < 0) a += 360;
    return a;
  }

  function snapRotationAngle(rawDeg, shiftKey, altKey) {
    let a = normalizeAngle(rawDeg);
    if (shiftKey) return normalizeAngle(Math.round(a / 15) * 15);
    if (!altKey) {
      for (const card of [0, 90, 180, 270, 360]) {
        if (Math.abs(a - card) <= 3) return card % 360;
      }
    }
    return a;
  }

  function applyObjRotation(el, deg) {
    const clean = normalizeAngle(deg);
    el.dataset.kktRot = String(clean);
    el.dataset.kktRotate = String(clean);
    const prev = (el.style.transform || "").replace(/rotate\([^)]*\)/g, "").trim();
    el.style.transform = clean === 0 ? prev : (prev ? `${prev} rotate(${clean}deg)` : `rotate(${clean}deg)`);
    el.style.transformOrigin = "center center";
  }

  function reorderSelectedObjs(mode) {
    const c = getActiveCanvas();
    if (!c) return false;
    const sel = getSelectedObjs();
    if (!sel.length) return false;

    const all = Array.from(c.querySelectorAll(".kkt-ppt-obj")).filter((n) => n.parentElement === c);
    if (all.length < 2) {
      showToast("Add another object to change layer order.");
      return false;
    }

    const ordered = all
      .map((node, idx) => ({
        node,
        idx,
        z: Number.isFinite(parseInt(node.style.zIndex, 10)) ? parseInt(node.style.zIndex, 10) : 20 + idx
      }))
      .sort((a, b) => a.z - b.z || a.idx - b.idx)
      .map((item) => item.node);

    const selSet = new Set(sel);
    let nextOrder = ordered.slice();

    if (mode === "front") {
      nextOrder = ordered.filter((n) => !selSet.has(n)).concat(ordered.filter((n) => selSet.has(n)));
    } else if (mode === "back") {
      nextOrder = ordered.filter((n) => selSet.has(n)).concat(ordered.filter((n) => !selSet.has(n)));
    } else if (mode === "forward") {
      for (let i = nextOrder.length - 2; i >= 0; i--) {
        if (selSet.has(nextOrder[i]) && !selSet.has(nextOrder[i + 1])) {
          const tmp = nextOrder[i];
          nextOrder[i] = nextOrder[i + 1];
          nextOrder[i + 1] = tmp;
        }
      }
    } else if (mode === "backward") {
      for (let i = 1; i < nextOrder.length; i++) {
        if (selSet.has(nextOrder[i]) && !selSet.has(nextOrder[i - 1])) {
          const tmp = nextOrder[i];
          nextOrder[i] = nextOrder[i - 1];
          nextOrder[i - 1] = tmp;
        }
      }
    }

    nextOrder.forEach((node, i) => {
      node.style.zIndex = String(20 + i);
    });

    const labelMap = {
      front: "Brought to Front",
      forward: "Brought Forward",
      backward: "Sent Backward",
      back: "Sent to Back"
    };
    const topZ = sel[0].style.zIndex;
    showToast(`${labelMap[mode] || "Reordered"} (layer z=${topZ})`);
    updateObjActionBar();
    return true;
  }

  function nudgeSelectedRotation(deltaDeg, absolute = false) {
    const sel = getSelectedObjs();
    if (!sel.length) return;
    sel.forEach((el) => {
      const cur = parseFloat(el.dataset.kktRot) || 0;
      applyObjRotation(el, absolute ? deltaDeg : cur + deltaDeg);
    });
    const deg = sel[0].dataset.kktRot || "0";
    showToast(absolute ? "Rotation reset to 0°" : `Rotated to ${deg}°`);
    updateObjActionBar();
  }

  function ensureObjActionBar() {
    ensureTransformUiStyles();
    let bar = document.getElementById("kkt-ppt-z-bar");
    if (bar) return bar;
    bar = document.createElement("div");
    bar.id = "kkt-ppt-z-bar";
    bar.className = "kkt-ppt-z-bar";
    bar.innerHTML = `
      <span class="kkt-ppt-z-info" data-role="info">Layer</span>
      <button type="button" data-act="front" title="Bring to Front (Ctrl+Shift+])">⤒ Front</button>
      <button type="button" data-act="forward" title="Bring Forward (Ctrl+])">↑ Fwd</button>
      <button type="button" data-act="backward" title="Send Backward (Ctrl+[)">↓ Back</button>
      <button type="button" data-act="back" title="Send to Back (Ctrl+Shift+[)">⤓ Bottom</button>
      <span class="kkt-ppt-z-sep"></span>
      <button type="button" data-act="rot-ccw" title="Rotate -15°">↺ -15°</button>
      <button type="button" data-act="rot-cw" title="Rotate +15°">↻ +15°</button>
      <button type="button" data-act="rot-0" title="Reset Rotation to 0°">0°</button>
    `;
    bar.addEventListener("mousedown", (ev) => ev.stopPropagation());
    bar.addEventListener("click", (ev) => {
      const btn = ev.target.closest("button[data-act]");
      if (!btn) return;
      ev.stopPropagation();
      const act = btn.dataset.act;
      if (act === "front" || act === "forward" || act === "backward" || act === "back") {
        reorderSelectedObjs(act);
      } else if (act === "rot-ccw") {
        nudgeSelectedRotation(-15, false);
      } else if (act === "rot-cw") {
        nudgeSelectedRotation(15, false);
      } else if (act === "rot-0") {
        nudgeSelectedRotation(0, true);
      }
    });
    document.body.appendChild(bar);
    return bar;
  }

  function updateObjActionBar() {
    const bar = document.getElementById("kkt-ppt-z-bar") || (state.active ? ensureObjActionBar() : null);
    if (!bar) return;
    const sel = state.active && !state.presentEl ? getSelectedObjs() : [];
    if (!sel.length) {
      bar.classList.remove("show");
      return;
    }
    const info = bar.querySelector('[data-role="info"]');
    if (info) {
      const z = sel[0].style.zIndex || "20";
      const deg = sel[0].dataset.kktRot || "0";
      info.textContent = sel.length > 1 ? `${sel.length} selected` : `z:${z} • ${deg}°`;
    }
    bar.classList.add("show");
  }

  function bindTransformGlobalEvents() {
    if (window.__kktV116TransformEventsBound) return;
    window.__kktV116TransformEventsBound = true;
    document.addEventListener("mouseup", () => {
      if (state.active) setTimeout(updateObjActionBar, 0);
    }, true);
    document.addEventListener("keydown", (ev) => {
      if (!state.active || state.presentEl) return;
      const t = ev.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (!(ev.ctrlKey || ev.metaKey)) return;
      if (ev.key === "]" || ev.code === "BracketRight") {
        if (!getSelectedObjs().length) return;
        ev.preventDefault();
        ev.stopPropagation();
        reorderSelectedObjs(ev.shiftKey ? "front" : "forward");
      } else if (ev.key === "[" || ev.code === "BracketLeft") {
        if (!getSelectedObjs().length) return;
        ev.preventDefault();
        ev.stopPropagation();
        reorderSelectedObjs(ev.shiftKey ? "back" : "backward");
      }
    }, true);
  }

  // v117: 8-Point Resize Handles (Shift Aspect Lock) & Undo/Redo History
  const kktHistory = { undoStack: [], redoStack: [], maxDepth: 40, applying: false };

  function captureCanvasSnapshot(container) {
    if (!container) return [];
    return Array.from(container.querySelectorAll(".kkt-ppt-obj"))
      .filter((el) => el.parentElement === container)
      .map((el, idx) => ({
        el,
        idx,
        left: el.style.left || "",
        top: el.style.top || "",
        width: el.style.width || "",
        height: el.style.height || "",
        zIndex: el.style.zIndex || "",
        rot: el.dataset.kktRot || "0",
        transform: el.style.transform || ""
      }));
  }

  function recordCanvasHistory(container) {
    if (kktHistory.applying || !container) return;
    const snap = captureCanvasSnapshot(container);
    if (!snap.length) return;
    kktHistory.undoStack.push({ container, snap });
    if (kktHistory.undoStack.length > kktHistory.maxDepth) kktHistory.undoStack.shift();
    kktHistory.redoStack.length = 0;
  }

  function applyCanvasSnapshot(entry) {
    if (!entry || !entry.snap) return;
    kktHistory.applying = true;
    try {
      for (const item of entry.snap) {
        if (!item.el || !item.el.isConnected) continue;
        item.el.style.left = item.left;
        item.el.style.top = item.top;
        if (item.width) item.el.style.width = item.width;
        if (item.height) item.el.style.height = item.height;
        if (item.zIndex) item.el.style.zIndex = item.zIndex;
        item.el.dataset.kktRot = item.rot;
        item.el.style.transform = item.transform;
      }
      if (typeof updateObjActionBar === "function") updateObjActionBar();
    } finally {
      kktHistory.applying = false;
    }
  }

  function undoCanvasTransform() {
    const entry = kktHistory.undoStack.pop();
    if (!entry) {
      showToast("Nothing to undo");
      return false;
    }
    const current = { container: entry.container, snap: captureCanvasSnapshot(entry.container) };
    kktHistory.redoStack.push(current);
    applyCanvasSnapshot(entry);
    showToast("Undid last canvas transform (Ctrl+Y to redo)");
    return true;
  }

  function redoCanvasTransform() {
    const entry = kktHistory.redoStack.pop();
    if (!entry) {
      showToast("Nothing to redo");
      return false;
    }
    const current = { container: entry.container, snap: captureCanvasSnapshot(entry.container) };
    kktHistory.undoStack.push(current);
    applyCanvasSnapshot(entry);
    showToast("Redid canvas transform");
    return true;
  }

  function ensureResizeUiStyles() {
    if (document.getElementById("kkt-v117-resize-style")) return;
    const st = document.createElement("style");
    st.id = "kkt-v117-resize-style";
    st.textContent = `
      .kkt-ppt-resize-handle {
        position: absolute;
        width: 10px;
        height: 10px;
        border-radius: 2px;
        background: #ffffff;
        border: 1.5px solid #4f46e5;
        box-shadow: 0 1px 3px rgba(15, 23, 42, 0.28);
        z-index: 4;
        display: none;
      }
      .kkt-ppt-obj.kkt-ppt-obj-sel > .kkt-ppt-resize-handle {
        display: block;
      }
      .kkt-ppt-resize-handle[data-dir="nw"] { left: -5px; top: -5px; cursor: nwse-resize; }
      .kkt-ppt-resize-handle[data-dir="n"]  { left: 50%; top: -5px; margin-left: -5px; cursor: ns-resize; }
      .kkt-ppt-resize-handle[data-dir="ne"] { right: -5px; top: -5px; cursor: nesw-resize; }
      .kkt-ppt-resize-handle[data-dir="e"]  { right: -5px; top: 50%; margin-top: -5px; cursor: ew-resize; }
      .kkt-ppt-resize-handle[data-dir="se"] { right: -5px; bottom: -5px; cursor: nwse-resize; }
      .kkt-ppt-resize-handle[data-dir="s"]  { left: 50%; bottom: -5px; margin-left: -5px; cursor: ns-resize; }
      .kkt-ppt-resize-handle[data-dir="sw"] { left: -5px; bottom: -5px; cursor: nesw-resize; }
      .kkt-ppt-resize-handle[data-dir="w"]  { left: -5px; top: 50%; margin-top: -5px; cursor: ew-resize; }
    `;
    document.head.appendChild(st);
  }

  function bindUndoRedoShortcuts() {
    if (window.__kktV117UndoRedoBound) return;
    window.__kktV117UndoRedoBound = true;
    document.addEventListener("keydown", (ev) => {
      if (!state.active || state.presentEl) return;
      const t = ev.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (!(ev.ctrlKey || ev.metaKey)) return;
      const k = (ev.key || "").toLowerCase();
      if (k === "z" && !ev.shiftKey) {
        if (kktHistory.undoStack.length) {
          ev.preventDefault();
          ev.stopPropagation();
          undoCanvasTransform();
        }
      } else if ((k === "z" && ev.shiftKey) || k === "y") {
        if (kktHistory.redoStack.length) {
          ev.preventDefault();
          ev.stopPropagation();
          redoCanvasTransform();
        }
      }
    }, true);
  }

  function attachResizeHandles(el) {
    ensureResizeUiStyles();
    bindUndoRedoShortcuts();
    if (el.querySelector(":scope > .kkt-ppt-resize-handle")) return;
    const dirs = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
    for (const dir of dirs) {
      const h = document.createElement("div");
      h.className = "kkt-ppt-resize-handle";
      h.dataset.dir = dir;
      h.title = "Drag to resize (Shift: lock aspect ratio)";
      h.addEventListener("mousedown", (ev) => {
        ev.stopPropagation();
        ev.preventDefault();
        if (!el.classList.contains("kkt-ppt-obj-sel")) {
          clearObjSelection();
          el.classList.add("kkt-ppt-obj-sel");
        }
        const container = el.offsetParent || el.parentElement;
        recordCanvasHistory(container);

        const startX = ev.clientX;
        const startY = ev.clientY;
        const _fitInner = el.closest && el.closest(".kkt-ppt-fit-inner");
        const _fitTf = _fitInner ? getComputedStyle(_fitInner).transform : "none";
        const _fitSc = (_fitTf && _fitTf !== "none") ? (new DOMMatrixReadOnly(_fitTf).a || 1) : 1;
        const scale = (_fitSc && _fitSc !== 1) ? _fitSc : (state.currentScale || 1);
        const origL = Number.isFinite(parseFloat(el.style.left)) ? parseFloat(el.style.left) : el.offsetLeft || 0;
        const origT = Number.isFinite(parseFloat(el.style.top)) ? parseFloat(el.style.top) : el.offsetTop || 0;
        const origW = Math.max(20, parseFloat(el.style.width) || el.offsetWidth || 120);
        const origH = Math.max(20, parseFloat(el.style.height) || el.offsetHeight || 90);
        const ratio = origW / origH;

        const onMove = (m) => {
          const dx = (m.clientX - startX) / scale;
          const dy = (m.clientY - startY) / scale;
          let nextL = origL;
          let nextT = origT;
          let nextW = origW;
          let nextH = origH;

          if (dir.includes("e")) nextW = Math.max(24, origW + dx);
          if (dir.includes("s")) nextH = Math.max(24, origH + dy);
          if (dir.includes("w")) {
            nextW = Math.max(24, origW - dx);
            nextL = origL + (origW - nextW);
          }
          if (dir.includes("n")) {
            nextH = Math.max(24, origH - dy);
            nextT = origT + (origH - nextH);
          }

          if (m.shiftKey && (dir.length === 2 || dir === "e" || dir === "w")) {
            nextH = Math.max(24, Math.round(nextW / ratio));
            if (dir.includes("n")) nextT = origT + (origH - nextH);
          } else if (m.shiftKey && (dir === "n" || dir === "s")) {
            nextW = Math.max(24, Math.round(nextH * ratio));
            if (dir.includes("w")) nextL = origL + (origW - nextW);
          }

          el.style.left = `${Math.round(nextL)}px`;
          el.style.top = `${Math.round(nextT)}px`;
          el.style.width = `${Math.round(nextW)}px`;
          el.style.height = `${Math.round(nextH)}px`;
          const svg = el.querySelector(":scope > svg");
          if (svg) svg.setAttribute("viewBox", `0 0 ${Math.round(nextW)} ${Math.round(nextH)}`);
        };

        const onUp = () => {
          window.removeEventListener("mousemove", onMove);
          window.removeEventListener("mouseup", onUp);
          window.removeEventListener("blur", onUp);
        };
        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onUp);
        window.addEventListener("blur", onUp);
      });
      el.appendChild(h);
    }
  }

  function attachRotationHandle(el) {
    ensureTransformUiStyles();
    bindTransformGlobalEvents();
    if (el.querySelector(":scope > .kkt-ppt-rot-handle")) return;
    const stem = document.createElement("div");
    stem.className = "kkt-ppt-rot-stem";
    const handle = document.createElement("div");
    handle.className = "kkt-ppt-rot-handle";
    handle.title = "Drag to rotate (Shift: 15° snap, Double-click: reset 0°)";
    handle.textContent = "↻";

    handle.addEventListener("dblclick", (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
      applyObjRotation(el, 0);
      showToast("Rotation reset to 0°");
      updateObjActionBar();
    });

    handle.addEventListener("mousedown", (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
      if (!el.classList.contains("kkt-ppt-obj-sel")) {
        clearObjSelection();
        el.classList.add("kkt-ppt-obj-sel");
      }
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;

      const badge = document.createElement("div");
      badge.className = "kkt-ppt-rot-badge";
      document.body.appendChild(badge);

      const onMove = (m) => {
        const rawDeg = Math.atan2(m.clientY - cy, m.clientX - cx) * (180 / Math.PI) + 90;
        const snapped = snapRotationAngle(rawDeg, m.shiftKey, m.altKey);
        applyObjRotation(el, snapped);
        badge.textContent = m.shiftKey ? `${snapped}° (15° snap)` : `${snapped}°`;
        badge.style.left = `${Math.round(m.clientX + 14)}px`;
        badge.style.top = `${Math.round(m.clientY - 12)}px`;
        updateObjActionBar();
      };

      const onUp = () => {
        badge.remove();
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
        window.removeEventListener("blur", onUp);
        updateObjActionBar();
      };
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
      window.addEventListener("blur", onUp);
    });

    el.appendChild(stem);
    el.appendChild(handle);
  }


  // __kktPptxTransformSync: sync data-kkt-rot & zIndex into PPTX export payloads
  function collectSlideTransformMeta(container) {
    if (!container) return [];
    return Array.from(container.querySelectorAll('.kkt-ppt-obj'))
      .map((el, i) => ({
        index: i,
        left: parseFloat(el.style.left) || el.offsetLeft || 0,
        top: parseFloat(el.style.top) || el.offsetTop || 0,
        width: parseFloat(el.style.width) || el.offsetWidth || 0,
        height: parseFloat(el.style.height) || el.offsetHeight || 0,
        rotate: Number(el.dataset.kktRot || 0) || 0,
        zIndex: Number.parseInt(el.style.zIndex || '', 10) || (20 + i),
        shape: el.dataset.kktShape || null
      }))
      .sort((a, b) => a.zIndex - b.zIndex || a.index - b.index);
  }

  function makeDraggableObj(el) {
    attachResizeHandles(el);
    attachRotationHandle(el);
    setTimeout(updateObjActionBar, 0);
    el.addEventListener("mousedown", (ev) => {
      if (ev.target.isContentEditable && document.activeElement === ev.target) return;
      if (ev.target.closest && ev.target.closest(".kkt-ppt-resize-handle, [data-resize-handle], .kkt-ppt-rot-handle, .kkt-ppt-z-bar")) return;
      ev.stopPropagation();
      if (ev.shiftKey) el.classList.toggle("kkt-ppt-obj-sel");
      else if (!el.classList.contains("kkt-ppt-obj-sel")) {
        clearObjSelection();
        el.classList.add("kkt-ppt-obj-sel");
      }
      const container = el.offsetParent || el.parentElement;
      const startX = ev.clientX, startY = ev.clientY;
      const scale = state.currentScale || 1;
      const selected = container
        ? Array.from(container.querySelectorAll(".kkt-ppt-obj-sel")).filter((n) => n.parentElement === container)
        : [el];
      const dragged = selected.includes(el) && selected.length > 0 ? selected : [el];
      const origins = dragged.map((node) => ({
        node,
        l: Number.isFinite(parseFloat(node.style.left)) ? parseFloat(node.style.left) : node.offsetLeft || 0,
        t: Number.isFinite(parseFloat(node.style.top)) ? parseFloat(node.style.top) : node.offsetTop || 0,
        w: node.offsetWidth || 0,
        h: node.offsetHeight || 0
      }));
      const primary = origins.find((o) => o.node === el) || origins[0];
      const excludeSet = new Set(dragged);
      const targets = container ? collectSnapTargets(container, excludeSet) : null;

      const onMove = (m) => {
        let dx = (m.clientX - startX) / scale;
        let dy = (m.clientY - startY) / scale;
        let vSnap = null;
        let hSnap = null;

        if (targets && !m.altKey) {
          const candL = primary.l + dx;
          const candT = primary.t + dy;
          vSnap = computeSnapAxis(
            [
              { val: candL },
              { val: candL + primary.w / 2 },
              { val: candL + primary.w }
            ],
            targets.vTargets,
            6
          );
          hSnap = computeSnapAxis(
            [
              { val: candT },
              { val: candT + primary.h / 2 },
              { val: candT + primary.h }
            ],
            targets.hTargets,
            6
          );
          if (vSnap) dx += vSnap.diff;
          if (hSnap) dy += hSnap.diff;
        }

        for (const item of origins) {
          item.node.style.left = `${Math.round(item.l + dx)}px`;
          item.node.style.top = `${Math.round(item.t + dy)}px`;
        }

        if (container) {
          if (vSnap || hSnap) {
            renderSnapGuides(container, vSnap, hSnap, {
              l: primary.l + dx,
              t: primary.t + dy,
              w: primary.w,
              h: primary.h
            });
          } else {
            clearSnapGuides(container);
          }
        }
      };

      const onUp = () => {
        clearSnapGuides(container);
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
        window.removeEventListener("blur", onUp);
      };
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
      window.addEventListener("blur", onUp);
    });
  }

  function shapeSvgPath(kind, w, h) {
    if (kind === "circle") {
      const rx = w / 2, ry = h / 2;
      return `M ${rx} 0 A ${rx} ${ry} 0 1 0 ${rx} ${h} A ${rx} ${ry} 0 1 0 ${rx} 0 Z`;
    }
    if (kind === "semicircle") {
      const rx = w / 2;
      return `M 0 ${h} A ${rx} ${h} 0 0 1 ${w} ${h} Z`;
    }
    if (kind === "star") {
      const cx = w / 2, cy = h / 2, r1 = Math.min(w, h) / 2, r2 = r1 * 0.42;
      let d = "";
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 === 0 ? r1 : r2;
        d += `${i === 0 ? "M" : "L"} ${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)} `;
      }
      return d + "Z";
    }
    return `M 0 0 H ${w} V ${h} H 0 Z`;
  }

  function addShape(kind = "rect", opts = {}) {
    const c = getActiveCanvas();
    if (!c) return null;
    const count = c.querySelectorAll(".kkt-ppt-obj").length;
    const w = opts.w || 160, h = opts.h || (kind === "semicircle" ? 90 : 120);
    const x = opts.x ?? (140 + (count % 6) * 45);
    const y = opts.y ?? (120 + (count % 5) * 35);
    const fill = opts.fill || (count % 2 === 0 ? "#0284c7" : "#0ea5e9");
    const pathD = shapeSvgPath(kind, w, h);

    const el = document.createElement("div");
    el.className = "kkt-ppt-obj kkt-ppt-obj-sel";
    el.dataset.kktShape = kind;
    el.dataset.kktFill = fill;
    el.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px;z-index:${20 + count};`;
    el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><path d="${pathD}" fill="${fill}" fill-opacity="0.88" stroke="#0f172a" stroke-width="2"/></svg>`;

    if (!opts.keepSelection) clearObjSelection();
    c.appendChild(el);
    makeDraggableObj(el);
    showToast(`Inserted ${kind} shape (Shift+Click to multi-select)`);
    return el;
  }

  function rasterMergeShapes(op) {
    const sel = getSelectedObjs().filter((el) => el.dataset.kktShape);
    if (sel.length < 2) {
      showToast("Select at least 2 shapes first (Shift+Click or Select All Shapes).");
      return false;
    }
    const c = getActiveCanvas();
    const rects = sel.map((el) => ({
      el,
      kind: el.dataset.kktShape,
      fill: el.dataset.kktFill || "#0284c7",
      x: parseFloat(el.style.left) || 0,
      y: parseFloat(el.style.top) || 0,
      w: parseFloat(el.style.width) || 120,
      h: parseFloat(el.style.height) || 120
    }));

    const minX = Math.min(...rects.map((r) => r.x));
    const minY = Math.min(...rects.map((r) => r.y));
    const maxX = Math.max(...rects.map((r) => r.x + r.w));
    const maxY = Math.max(...rects.map((r) => r.y + r.h));
    const outW = Math.max(20, Math.ceil(maxX - minX));
    const outH = Math.max(20, Math.ceil(maxY - minY));

    const drawShapePath = (ctx, r) => {
      const dx = r.x - minX, dy = r.y - minY;
      ctx.beginPath();
      if (r.kind === "circle") {
        ctx.ellipse(dx + r.w / 2, dy + r.h / 2, r.w / 2, r.h / 2, 0, 0, Math.PI * 2);
      } else if (r.kind === "semicircle") {
        ctx.ellipse(dx + r.w / 2, dy + r.h, r.w / 2, r.h, 0, Math.PI, 0, false);
        ctx.closePath();
      } else if (r.kind === "star") {
        const cx = dx + r.w / 2, cy = dy + r.h / 2, r1 = Math.min(r.w, r.h) / 2, r2 = r1 * 0.42;
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI / 2 + (i * Math.PI) / 5;
          const rad = i % 2 === 0 ? r1 : r2;
          if (i === 0) ctx.moveTo(cx + rad * Math.cos(a), cy + rad * Math.sin(a));
          else ctx.lineTo(cx + rad * Math.cos(a), cy + rad * Math.sin(a));
        }
        ctx.closePath();
      } else {
        ctx.rect(dx, dy, r.w, r.h);
      }
    };

    const cv = document.createElement("canvas");
    cv.width = outW;
    cv.height = outH;
    const ctx = cv.getContext("2d");
    const modeMap = {
      union: "source-over",
      combine: "xor",
      subtract: "destination-out",
      intersect: "source-in",
      fragment: "source-over"
    };

    drawShapePath(ctx, rects[0]);
    ctx.fillStyle = rects[0].fill;
    ctx.fill();

    for (let i = 1; i < rects.length; i++) {
      ctx.globalCompositeOperation = modeMap[op] || "source-over";
      drawShapePath(ctx, rects[i]);
      ctx.fillStyle = op === "fragment" ? "#0369a1" : rects[0].fill;
      ctx.fill();
    }

    const dataUrl = cv.toDataURL("image/png");
    sel.forEach((el) => el.remove());

    const merged = document.createElement("div");
    merged.className = "kkt-ppt-obj kkt-ppt-obj-sel";
    merged.dataset.kktShape = "merged";
    merged.dataset.kktFill = rects[0].fill;
    merged.style.cssText = `left:${minX}px;top:${minY}px;width:${outW}px;height:${outH}px;z-index:40;`;
    merged.innerHTML = `<img src="${dataUrl}" style="width:100%;height:100%;display:block;pointer-events:none;" alt="${op}"/>`;
    c.appendChild(merged);
    makeDraggableObj(merged);
    showToast(`Applied Merge Shapes: ${op.toUpperCase()}`);
    return true;
  }

  function addTextBox() {
    const c = getActiveCanvas();
    if (!c) return null;
    clearObjSelection();
    const el = document.createElement("div");
    el.className = "kkt-ppt-obj kkt-ppt-obj-text kkt-ppt-obj-sel";
    el.setAttribute("contenteditable", "true");
    el.dataset.kktPptEdit = "1";
    el.style.cssText = `left:120px;top:120px;z-index:35;`;
    el.textContent = "Type text here...";
    c.appendChild(el);
    makeDraggableObj(el);
    el.focus();
    showToast("Inserted Text Box");
    return el;
  }

  function addTableObj() {
    const c = getActiveCanvas();
    if (!c) return null;
    clearObjSelection();
    const el = document.createElement("div");
    el.className = "kkt-ppt-obj kkt-ppt-obj-table kkt-ppt-obj-sel";
    el.style.cssText = `left:140px;top:150px;width:360px;height:140px;z-index:35;`;
    el.innerHTML = `<table><tr><td contenteditable="true">Header 1</td><td contenteditable="true">Header 2</td><td contenteditable="true">Header 3</td></tr><tr><td contenteditable="true">Cell 1</td><td contenteditable="true">Cell 2</td><td contenteditable="true">Cell 3</td></tr><tr><td contenteditable="true">Cell 4</td><td contenteditable="true">Cell 5</td><td contenteditable="true">Cell 6</td></tr></table>`;
    c.appendChild(el);
    makeDraggableObj(el);
    showToast("Inserted 3x3 Table");
    return el;
  }

  function addPictureObj() {
    const c = getActiveCanvas();
    if (!c) return;
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = "image/*";
    inp.onchange = () => {
      const f = inp.files && inp.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        clearObjSelection();
        const el = document.createElement("div");
        el.className = "kkt-ppt-obj kkt-ppt-obj-sel";
        el.style.cssText = `left:180px;top:120px;width:280px;height:190px;z-index:35;`;
        el.innerHTML = `<img src="${r.result}" style="width:100%;height:100%;object-fit:contain;pointer-events:none;"/>`;
        c.appendChild(el);
        makeDraggableObj(el);
        showToast(`Inserted image: ${f.name}`);
      };
      r.readAsDataURL(f);
    };
    inp.click();
  }

  function arrangeSelected(dir) {
    const sel = getSelectedObjs();
    if (!sel.length) { showToast("Select a shape or object first."); return false; }
    sel.forEach((el) => {
      const z = parseInt(el.style.zIndex || "20", 10);
      el.style.zIndex = String(Math.max(1, z + dir));
    });
    showToast(dir > 0 ? "Brought Forward" : "Sent Backward");
    return true;
  }

  function alignSelected(mode) {
    const sel = getSelectedObjs();
    if (!sel.length) { showToast("Select a shape or object first."); return false; }
    const W = state.slideW || 960, H = state.slideH || 540;
    sel.forEach((el) => {
      const w = el.offsetWidth || parseFloat(el.style.width) || 120;
      const h = el.offsetHeight || parseFloat(el.style.height) || 80;
      if (mode === "L") el.style.left = "24px";
      else if (mode === "CH") el.style.left = `${Math.round((W - w) / 2)}px`;
      else if (mode === "R") el.style.left = `${Math.round(W - w - 24)}px`;
      else if (mode === "T") el.style.top = "24px";
      else if (mode === "CV") el.style.top = `${Math.round((H - h) / 2)}px`;
      else if (mode === "B") el.style.top = `${Math.round(H - h - 24)}px`;
    });
    showToast(`Aligned ${mode}`);
    return true;
  }

  function runToolAudit() {
    if (!state.active || !state.slides.length) return { error: "Open a PPTX in PPT Workspace first." };
    const report = [];
    const testOp = (name, fn) => {
      try { report.push({ tool: name, pass: !!fn() }); }
      catch (e) { report.push({ tool: name, pass: false, err: String(e) }); }
    };
    testOp("Add Rect + Circle", () => addShape("rect", { x: 100, y: 100 }) && addShape("circle", { x: 170, y: 120, keepSelection: true }));
    testOp("Merge: Union", () => rasterMergeShapes("union"));
    testOp("Merge: Intersect", () => { addShape("rect", { x: 100, y: 100 }); addShape("circle", { x: 160, y: 110, keepSelection: true }); return rasterMergeShapes("intersect"); });
    testOp("Merge: Subtract", () => { addShape("rect", { x: 100, y: 100 }); addShape("star", { x: 150, y: 110, keepSelection: true }); return rasterMergeShapes("subtract"); });
    testOp("Merge: Combine", () => { addShape("rect", { x: 100, y: 100 }); addShape("semicircle", { x: 150, y: 110, keepSelection: true }); return rasterMergeShapes("combine"); });
    testOp("Merge: Fragment", () => { addShape("rect", { x: 100, y: 100 }); addShape("circle", { x: 150, y: 110, keepSelection: true }); return rasterMergeShapes("fragment"); });
    testOp("Insert Text Box", () => !!addTextBox());
    testOp("Insert Table", () => !!addTableObj());
    testOp("Arrange Forward/Back", () => arrangeSelected(5) && arrangeSelected(-5));
    testOp("Align Center H/V", () => alignSelected("CH") && alignSelected("CV"));
    // Clean up audit test objects
    const c = getActiveCanvas();
    if (c) c.querySelectorAll(".kkt-ppt-obj").forEach((n) => n.remove());
    console.table(report);
    showToast(`Tool Audit: ${report.filter((r) => r.pass).length}/${report.length} passed`);
    return report;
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

  function patchSlideXmlText(sDoc, editItems) {
    const changed = editItems
      .map((it) => ({ it, cur: (it.el.textContent || "").replace(/\s+/g, " ").trim() }))
      .filter((x) => x.cur !== x.it.origText);
    if (!changed.length) return 0;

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

    let edits = 0;
    for (const chg of changed) {
      const hit = aPs.find((p) => !p.used && p.full === chg.it.origText);
      if (hit) {
        hit.used = true;
        hit.tNodes[0].textContent = chg.cur;
        for (let k = 1; k < hit.tNodes.length; k++) hit.tNodes[k].textContent = "";
        chg.it.origText = chg.cur;
        edits++;
      }
    }
    return edits;
  }

  function buildBlankSlideXml(titleText, bodyText, slideW, slideH) {
    const wEmu = Math.round(slideW * EMU_PER_PX);
    const hEmu = Math.round(slideH * EMU_PER_PX);
    const marginX = Math.round(wEmu * 0.065);
    const contentW = wEmu - marginX * 2;
    const titleY = Math.round(hEmu * 0.09);
    const titleH = Math.round(hEmu * 0.16);
    const bodyY = Math.round(hEmu * 0.29);
    const bodyH = Math.round(hEmu * 0.60);

    const makeParas = (text, szHundredths, bold, colorHex) => {
      const lines = String(text || "").split(/\r?\n/);
      return lines.map((line) => {
        if (!line.trim()) return `<a:p><a:endParaRPr lang="en-US" sz="${szHundredths}"/></a:p>`;
        return `<a:p><a:r><a:rPr lang="en-US" sz="${szHundredths}"${bold ? ' b="1"' : ''} dirty="0"><a:solidFill><a:srgbClr val="${colorHex}"/></a:solidFill></a:rPr><a:t>${esc(line)}</a:t></a:r></a:p>`;
      }).join("");
    };

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${R_NS}" xmlns:p="${P_NS}">` +
      `<p:cSld>` +
      `<p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>` +
      `<p:spTree>` +
      `<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>` +
      `<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>` +
      `<p:sp>` +
      `<p:nvSpPr><p:cNvPr id="2" name="Title 1"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>` +
      `<p:spPr><a:xfrm><a:off x="${marginX}" y="${titleY}"/><a:ext cx="${contentW}" cy="${titleH}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>` +
      `<p:txBody><a:bodyPr wrap="square"/><a:lstStyle/>${makeParas(titleText, 3200, true, "0F172A")}</p:txBody>` +
      `</p:sp>` +
      `<p:sp>` +
      `<p:nvSpPr><p:cNvPr id="3" name="Content 2"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>` +
      `<p:spPr><a:xfrm><a:off x="${marginX}" y="${bodyY}"/><a:ext cx="${contentW}" cy="${bodyH}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>` +
      `<p:txBody><a:bodyPr wrap="square"/><a:lstStyle/>${makeParas(bodyText, 2000, false, "334155")}</p:txBody>` +
      `</p:sp>` +
      `</p:spTree></p:cSld>` +
      `<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>` +
      `</p:sld>`;
  }

  function buildSlideLayoutRelsXml(layoutTarget) {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="${PKG_REL_NS}">` +
      `<Relationship Id="rId1" Type="${LAYOUT_REL_TYPE}" Target="${layoutTarget}"/>` +
      `</Relationships>`;
  }

  function slideRelsPath(slidePath) {
    const idx = slidePath.lastIndexOf("/");
    const dir = idx >= 0 ? slidePath.slice(0, idx) : "";
    const file = idx >= 0 ? slidePath.slice(idx + 1) : slidePath;
    return `${dir ? dir + "/" : ""}_rels/${file}.rels`;
  }

  async function savePptx() {
    if (!state.rawBuffer || typeof JSZip === "undefined") { showToast("No PPTX loaded."); return; }
    const zip = await JSZip.loadAsync(state.rawBuffer);

    const presFile = zip.file("ppt/presentation.xml");
    const relsFile = zip.file("ppt/_rels/presentation.xml.rels");
    const ctFile = zip.file("[Content_Types].xml");
    if (!presFile || !relsFile || !ctFile) { showToast("Invalid PPTX structure."); return; }

    const pDoc = domParser.parseFromString(await presFile.async("text"), "application/xml");
    const rDoc = domParser.parseFromString(await relsFile.async("text"), "application/xml");
    const ctDoc = domParser.parseFromString(await ctFile.async("text"), "application/xml");

    let maxSlideNum = 0;
    let firstLayoutRel = "../slideLayouts/slideLayout1.xml";
    const layoutMatches = [];
    Object.keys(zip.files).forEach((name) => {
      const sm = name.match(/^ppt\/slides\/slide(\d+)\.xml$/i);
      if (sm) maxSlideNum = Math.max(maxSlideNum, Number(sm[1]));
      const lm = name.match(/^ppt\/slideLayouts\/(slideLayout\d+\.xml)$/i);
      if (lm) layoutMatches.push(lm[1]);
    });
    if (layoutMatches.length) {
      layoutMatches.sort((a, b) => parseInt(a.replace(/\D/g, ""), 10) - parseInt(b.replace(/\D/g, ""), 10));
      firstLayoutRel = `../slideLayouts/${layoutMatches[0]}`;
    }

    let maxRId = 0;
    Array.from(rDoc.getElementsByTagName("Relationship")).forEach((rel) => {
      const m = (rel.getAttribute("Id") || "").match(/^rId(\d+)$/i);
      if (m) maxRId = Math.max(maxRId, Number(m[1]));
    });

    let sldIdLst = null;
    let maxSldId = 255;
    const pq = [pDoc.documentElement];
    while (pq.length) {
      const n = pq.shift();
      if (ln(n) === "sldIdLst") sldIdLst = n;
      if (ln(n) === "sldId") {
        const idNum = Number(n.getAttribute("id") || 0);
        if (idNum > maxSldId) maxSldId = idNum;
      }
      for (const c of n.children) pq.push(c);
    }
    if (!sldIdLst) {
      sldIdLst = pDoc.createElementNS(P_NS, "p:sldIdLst");
      pDoc.documentElement.appendChild(sldIdLst);
    }

    const existingCtParts = new Set(
      Array.from(ctDoc.getElementsByTagName("Override")).map((o) => (o.getAttribute("PartName") || "").toLowerCase())
    );

    const registerNewSlide = (slideNum) => {
      const target = `slides/slide${slideNum}.xml`;
      const partName = `/ppt/${target}`;
      const newRId = `rId${++maxRId}`;
      const newSldId = String(++maxSldId);

      const relEl = rDoc.createElementNS(PKG_REL_NS, "Relationship");
      relEl.setAttribute("Id", newRId);
      relEl.setAttribute("Type", SLIDE_REL_TYPE);
      relEl.setAttribute("Target", target);
      rDoc.documentElement.appendChild(relEl);

      if (!existingCtParts.has(partName.toLowerCase())) {
        const ovEl = ctDoc.createElementNS(CT_NS, "Override");
        ovEl.setAttribute("PartName", partName);
        ovEl.setAttribute("ContentType", SLIDE_CONTENT_TYPE);
        ctDoc.documentElement.appendChild(ovEl);
        existingCtParts.add(partName.toLowerCase());
      }
      return { rId: newRId, sldId: newSldId, path: `ppt/${target}` };
    };

    let textEdits = 0, addedSlides = 0, dupSlides = 0;
    const finalEntries = [];

    for (const s of state.slides) {
      if (s.kind === "orig" && s.origPath) {
        const sf = zip.file(s.origPath);
        if (sf) {
          const sDoc = domParser.parseFromString(await sf.async("text"), "application/xml");
          if (!sDoc.querySelector("parsererror")) {
            const eCount = patchSlideXmlText(sDoc, s.editItems);
            if (eCount > 0) {
              zip.file(s.origPath, xmlSer.serializeToString(sDoc));
              textEdits += eCount;
            }
          }
        }
        if (s.origSldId && s.origRId) finalEntries.push({ sldId: s.origSldId, rId: s.origRId });
      } else if (s.kind === "dup" && s.dupFromPath && zip.file(s.dupFromPath)) {
        const reg = registerNewSlide(++maxSlideNum);
        const srcDoc = domParser.parseFromString(await zip.file(s.dupFromPath).async("text"), "application/xml");
        if (!srcDoc.querySelector("parsererror")) {
          textEdits += patchSlideXmlText(srcDoc, s.editItems);
          zip.file(reg.path, xmlSer.serializeToString(srcDoc));
        } else {
          zip.file(reg.path, await zip.file(s.dupFromPath).async("uint8array"));
        }
        const srcRelsFile = zip.file(slideRelsPath(s.dupFromPath));
        if (srcRelsFile) zip.file(slideRelsPath(reg.path), await srcRelsFile.async("uint8array"));
        else zip.file(slideRelsPath(reg.path), buildSlideLayoutRelsXml(firstLayoutRel));
        finalEntries.push({ sldId: reg.sldId, rId: reg.rId });
        dupSlides++;
      } else {
        const reg = registerNewSlide(++maxSlideNum);
        const titleEl = s.innerEl.querySelector('[data-kkt-ppt-role="title"]') || s.editItems[0]?.el;
        const bodyEl = s.innerEl.querySelector('[data-kkt-ppt-role="body"]') || s.editItems[1]?.el;
        const titleTxt = titleEl ? (titleEl.innerText || titleEl.textContent || "").trim() : "";
        const bodyTxt = bodyEl ? (bodyEl.innerText || bodyEl.textContent || "").trim() : "";
        zip.file(reg.path, buildBlankSlideXml(titleTxt, bodyTxt, state.slideW, state.slideH));
        zip.file(slideRelsPath(reg.path), buildSlideLayoutRelsXml(firstLayoutRel));
        finalEntries.push({ sldId: reg.sldId, rId: reg.rId });
        addedSlides++;
      }
    }

    while (sldIdLst.firstChild) sldIdLst.removeChild(sldIdLst.firstChild);
    for (const ent of finalEntries) {
      const node = pDoc.createElementNS(P_NS, "p:sldId");
      node.setAttribute("id", String(ent.sldId));
      node.setAttributeNS(R_NS, "r:id", ent.rId);
      sldIdLst.appendChild(node);
    }

    zip.file("ppt/presentation.xml", xmlSer.serializeToString(pDoc));
    zip.file("ppt/_rels/presentation.xml.rels", xmlSer.serializeToString(rDoc));
    zip.file("[Content_Types].xml", xmlSer.serializeToString(ctDoc));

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

    const summary = [
      textEdits ? `${textEdits} edit(s)` : "",
      addedSlides ? `${addedSlides} added` : "",
      dupSlides ? `${dupSlides} duplicated` : ""
    ].filter(Boolean).join(", ");
    showToast(summary ? `Saved ${outName} (${finalEntries.length} slides: ${summary})` : `Saved ${outName} (${finalEntries.length} slides)`);
  }

  function printExact() {
    if (!state.slides.length) return;
    document.getElementById("kkt-ppt-print-area")?.remove();
    document.getElementById("kkt-ppt-print-style")?.remove();

    const first = state.slides[0];
    const ps = document.createElement("style");
    ps.id = "kkt-ppt-print-style";
    ps.textContent = `@media print { @page { size: ${first.natW}px ${first.natH}px; margin: 0; } }`;
    document.head.appendChild(ps);

    const area = document.createElement("div");
    area.id = "kkt-ppt-print-area";
    for (const s of state.slides) {
      const sheet = document.createElement("div");
      sheet.className = "kkt-ppt-print-sheet";
      sheet.style.cssText = `width:${s.natW}px;height:${s.natH}px;position:relative;`;
      const clone = s.innerEl.firstElementChild.cloneNode(true);
      clone.style.transform = "none";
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
      const clone = s.innerEl.firstElementChild.cloneNode(true);
      clone.style.width = `${s.natW}px`;
      clone.style.height = `${s.natH}px`;
      clone.style.margin = "0";
      clone.querySelectorAll("[contenteditable]").forEach((n) => n.removeAttribute("contenteditable"));
      const scale = Math.min((window.innerWidth - 24) / s.natW, (window.innerHeight - 64) / s.natH);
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
    bar.appendChild(mkBtn("Up", "Move active slide up", () => moveSlide(state.activeIdx, -1)));
    bar.appendChild(mkBtn("Down", "Move active slide down", () => moveSlide(state.activeIdx, 1)));

    const spacer = document.createElement("span");
    spacer.className = "kkt-ppt-spacer";
    bar.appendChild(spacer);

    state.btnSingle = mkBtn("Single", "Single Slide View", () => setSlideLayout("single"));
    state.btnAll = mkBtn("All", "Scroll All Slides", () => setSlideLayout("all"));
    state.btnFitSlide = mkBtn("Fit", "Fit Full Slide", () => setViewMode("page"));
    state.btnFitW = mkBtn("Width", "Fit Width", () => setViewMode("width"));
    state.btn100 = mkBtn("100%", "Actual Size (100%)", () => setViewMode("manual", 1));
    state.btnZen = mkBtn("Zen", "Focus / Zen Mode", () => toggleZen());

    bar.appendChild(state.btnSingle);
    bar.appendChild(state.btnAll);
    bar.appendChild(state.btnFitSlide);
    bar.appendChild(state.btnFitW);
    bar.appendChild(state.btn100);
    bar.appendChild(state.btnZen);
    bar.appendChild(mkBtn("Present", "Start Fullscreen Slideshow", startPresent));
    bar.appendChild(mkBtn("Save .pptx", "Download edited .pptx", savePptx, "kkt-ppt-primary"));
    bar.appendChild(mkBtn("PDF", "Print / Save exact 16:9 PDF", printExact));
    bar.appendChild(mkBtn("Open", "Open another .pptx", openPicker));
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

    // v84: wheel/trackpad switches slides in Single mode (with cooldown)
    let lastWheelTs = 0;
    scroll.addEventListener("wheel", (ev) => {
      if (!state.active || state.viewLayout !== "single" || !state.slides.length) return;
      if (ev.ctrlKey || ev.metaKey || Math.abs(ev.deltaY) < 8) return;

      const canScrollY = scroll.scrollHeight > scroll.clientHeight + 4;
      if (canScrollY) {
        if (ev.deltaY > 0 && scroll.scrollTop + scroll.clientHeight < scroll.scrollHeight - 4) return;
        if (ev.deltaY < 0 && scroll.scrollTop > 4) return;
      }

      ev.preventDefault();
      const now = Date.now();
      if (now - lastWheelTs < 260) return;
      lastWheelTs = now;
      selectSlide(state.activeIdx + (ev.deltaY > 0 ? 1 : -1), true);
    }, { passive: false });

    // v84: auto-sync active slide & thumbnail highlight while scrolling in All mode
    let scrollSyncRaf = 0;
    scroll.addEventListener("scroll", () => {
      if (!state.active || state.viewLayout !== "all" || state.slides.length < 2 || scrollSyncRaf) return;
      scrollSyncRaf = requestAnimationFrame(() => {
        scrollSyncRaf = 0;
        const vr = scroll.getBoundingClientRect();
        const midY = vr.top + vr.height / 2;
        let bestIdx = state.activeIdx;
        let bestDist = Infinity;
        state.slides.forEach((s, i) => {
          const r = s.el.getBoundingClientRect();
          const dist = Math.abs((r.top + r.height / 2) - midY);
          if (dist < bestDist) { bestDist = dist; bestIdx = i; }
        });
        if (bestIdx !== state.activeIdx) {
          state.activeIdx = bestIdx;
          const thumbBox = getActiveThumbContainer();
          if (thumbBox) {
            thumbBox.querySelectorAll(".kkt-ppt-thumb").forEach((c, i) => {
              c.classList.toggle("kkt-ppt-thumb-active", i === bestIdx);
              if (i === bestIdx) c.scrollIntoView({ block: "nearest" });
            });
          }
          syncHostStatusAndZoom();
        }
      });
    }, { passive: true });

    root.addEventListener("input", () => {
      const box = getActiveThumbContainer();
      const curThumb = box?.children[state.activeIdx]?.querySelector(".kkt-ppt-thumb-txt");
      const curSlide = state.slides[state.activeIdx];
      if (curThumb && curSlide) {
        curThumb.textContent = (curSlide.innerEl.textContent || "").replace(/\s+/g, " ").trim().slice(0, 72) || "(Blank slide)";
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
      if (ev.target.closest("#kkt-docx-pill, #kkt-pptx-pill, #kkt-ppt-host-thumbs")) return;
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
      // v82 catch shape & merge buttons from ribbon, dropdowns, and right panel
      if (!inTopBar && !inZoomZone) {
        const stopObj = () => { ev.preventDefault(); ev.stopImmediatePropagation(); btn.blur(); };
        if (/^(circle|oval)$/i.test(txt)) { stopObj(); addShape("circle"); return; }
        if (/^semi-?circle$/i.test(txt)) { stopObj(); addShape("semicircle"); return; }
        if (/^star$/i.test(txt)) { stopObj(); addShape("star"); return; }
        if (/^(rect(angle)?|square|shapes|all shapes(\.\.\.)?)$/i.test(txt)) { stopObj(); addShape("rect"); return; }
        if (/^select all shapes$/i.test(txt)) { stopObj(); selectAllShapes(); return; }
        if (/^(union|merge shapes)$/i.test(txt)) { stopObj(); rasterMergeShapes("union"); return; }
        if (/^combine$/i.test(txt)) { stopObj(); rasterMergeShapes("combine"); return; }
        if (/^subtract$/i.test(txt)) { stopObj(); rasterMergeShapes("subtract"); return; }
        if (/^intersect$/i.test(txt)) { stopObj(); rasterMergeShapes("intersect"); return; }
        if (/^fragment$/i.test(txt)) { stopObj(); rasterMergeShapes("fragment"); return; }
      }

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
        if (/^focus\s*\/\s*zen$/i.test(txt) || /^focus$/i.test(txt)) { stop(); toggleZen(); return; }
        if (txt === "B" || /\bbold\b/.test(title)) { stop(); runExec("bold"); return; }
        if (txt === "I" || /\bitalic\b/.test(title)) { stop(); runExec("italic"); return; }
        if (txt === "U" || /\bunderline\b/.test(title)) { stop(); runExec("underline"); return; }
        if (txt === "S" || /\bstrike/.test(title)) { stop(); runExec("strikeThrough"); return; }
        if (/^left$/i.test(txt) || /align left|justifyleft/.test(sig)) { stop(); runExec("justifyLeft"); return; }
        if (/^center$/i.test(txt) || /align center|justifycenter/.test(sig)) { stop(); runExec("justifyCenter"); return; }
        if (/^right$/i.test(txt) || /align right|justifyright/.test(sig)) { stop(); runExec("justifyRight"); return; }
        if (/^justify$/i.test(txt) || btn.id === "mswJustify" || btn.dataset?.cmd === "justifyFull" || /justifyfull|align justify/.test(sig)) { stop(); runExec("justifyFull"); return; }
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
        if (txt === "-" || txt === "\u2212" || /zoom.?out/.test(sig)) { stop(); setViewMode("manual", Math.max(0.2, Math.round((state.currentScale - 0.1) * 20) / 20)); return; }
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
          const primaryFont = val.split(",")[0].replace(/['"]/g, "").trim();
          if (primaryFont && !/^auto$/i.test(primaryFont)) {
            applySpanStyle("fontFamily", `"${primaryFont}", Arial, sans-serif`);
          }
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
    if (state.pptxDisconnect) { try { state.pptxDisconnect(); } catch (_) {} state.pptxDisconnect = null; }
    if (state.resizeRaf) { cancelAnimationFrame(state.resizeRaf); state.resizeRaf = 0; }
    if (state.hostObserver) { state.hostObserver.disconnect(); state.hostObserver = null; }
    if (state.resizeObserver) { state.resizeObserver.disconnect(); state.resizeObserver = null; }
    while (state.extraObservers.length) {
      try { state.extraObservers.pop().disconnect(); } catch (_) {}
    }
    while (state.cleanupFns.length) state.cleanupFns.pop()();
    restoreHostControls();
    for (const n of state.hiddenNodes) n.classList.remove("kkt-ppt-hidden-orig");
    state.hiddenNodes = [];
    if (state.host && !state.hostOrigClass) state.host.classList.remove("kkt-ppt-host-active");
    if (state.root) { state.root.remove(); state.root = null; }
    state.slides = [];
    state.zenMode = false;
  }

  function emitWorkspaceSyncEvents(isOpen) {
    try {
      document.dispatchEvent(new CustomEvent("kaakitham:tabchange", {
        detail: { workspace: isOpen ? "ppt-workspace" : "ppt", active: !!isOpen }
      }));
      document.dispatchEvent(new CustomEvent("kaakitham:modechange", {
        detail: { mode: isOpen ? "ppt-workspace" : "ppt", active: !!isOpen }
      }));
    } catch (_) {}
  }

  function closeWorkspace() {
    teardownDomOnly();
    state.active = false;
    emitWorkspaceSyncEvents(false);
  }

  function reShowWorkspace() {
    if (state.active) { showToast("PPT Workspace is already open."); return; }
    if (state.rawBuffer) openPptxInWorkspace(state.rawBuffer, state.fileName);
    else openPicker();
  }

  function openPicker() {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = ".pptx"; inp.dataset.kktPptOwn = "1";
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
    attachWorkspaceObservers();
    emitWorkspaceSyncEvents(true);

    try {
      const [res, origMeta] = await Promise.all([
        global.KaakithamPptxFix.importPptxFixed(buf, state.stage),
        readOriginalSlideMeta(buf)
      ]);
      if (res && typeof res.disconnect === "function") state.pptxDisconnect = res.disconnect;
      state.slideW = res.slideW || 960;
      state.slideH = res.slideH || 540;
      wireEditableSlides(origMeta);
      setSlideLayout("single");
      selectSlide(0, false);
      applyZoom();
      showToast(`PPT Workspace v8 ready — ${state.slides.length} slides.`);
    } catch (err) {
      console.error("PPT Workspace failed:", err);
      if (state.metaSpan) state.metaSpan.textContent = `Error: ${err.message || err}`;
      showToast(`Could not load PPTX: ${err.message || err}`, 4000);
    }
  }

  // v85: auto-open any .pptx file chosen or dropped directly into PPT Workspace
  document.addEventListener("change", async (ev) => {
    const inp = ev.target;
    if (!inp || inp.tagName !== "INPUT" || inp.type !== "file" || inp.dataset.kktPptOwn === "1") return;
    const f = inp.files && inp.files[0];
    if (!f || !/\.pptx$/i.test(f.name)) return;
    try {
      const buf = await f.arrayBuffer();
      setTimeout(() => openPptxInWorkspace(buf, f.name), 120);
    } catch (_) {}
  }, true);

  document.addEventListener("drop", async (ev) => {
    const f = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
    if (!f || !/\.pptx$/i.test(f.name)) return;
    try {
      const buf = await f.arrayBuffer();
      setTimeout(() => openPptxInWorkspace(buf, f.name), 120);
    } catch (_) {}
  }, true);
  // v89: fix black screen on Slide 2+ in Present mode
  function repairPresentOverlay() {
    const exitBtn = Array.from(document.querySelectorAll("button")).find(
      (b) => /^Exit\s*\(Esc\)$/i.test((b.textContent || "").trim())
    );
    if (!exitBtn || !state.slides.length) return;
    const bar = exitBtn.parentElement;
    const overlay = bar && bar.parentElement;
    if (!overlay) return;

    const labelEl = Array.from(bar.querySelectorAll("span,div")).find(
      (el) => /^Slide\s+\d+\s*\/\s*\d+$/i.test((el.textContent || "").trim())
    );
    const m = labelEl && (labelEl.textContent || "").trim().match(/^Slide\s+(\d+)\s*\//i);
    const idx = m
      ? Math.max(0, Math.min(state.slides.length - 1, parseInt(m[1], 10) - 1))
      : state.activeIdx;

    const stage = Array.from(overlay.children).find((ch) => ch !== bar && ch.tagName !== "STYLE");
    if (!stage) return;

    const cur = stage.firstElementChild;
    const r = cur ? cur.getBoundingClientRect() : { width: 0, height: 0 };
    const hiddenChild = cur && (
      cur.classList.contains("kkt-ppt-slide-hidden") ||
      getComputedStyle(cur).display === "none" ||
      !!cur.querySelector(".kkt-ppt-slide-hidden")
    );
    const needsRebuild = !cur || r.width < 40 || r.height < 40 || hiddenChild;
    if (!needsRebuild) return;

    const rec = state.slides[idx];
    if (!rec || !rec.innerEl) return;

    const natW = rec.natW || state.slideW || 960;
    const natH = rec.natH || state.slideH || 540;
    const availW = Math.max(320, window.innerWidth - 32);
    const availH = Math.max(200, window.innerHeight - 92);
    const scale = Math.min(availW / natW, availH / natH);

    const box = document.createElement("div");
    box.style.cssText = `position:relative;width:${Math.floor(natW * scale)}px;height:${Math.floor(natH * scale)}px;background:#ffffff;overflow:hidden;box-shadow:0 12px 40px rgba(0,0,0,0.55);flex-shrink:0;`;

    const clone = rec.innerEl.cloneNode(true);
    clone.classList.remove("kkt-ppt-slide-hidden");
    clone.style.cssText = `position:relative;display:block;visibility:visible;opacity:1;width:${natW}px;height:${natH}px;transform-origin:0 0;transform:scale(${scale.toFixed(4)});`;
    clone.querySelectorAll(".kkt-ppt-slide-hidden").forEach((n) => n.classList.remove("kkt-ppt-slide-hidden"));
    clone.querySelectorAll("[style]").forEach((n) => {
      if (n.style.display === "none") n.style.display = "block";
      if (n.style.visibility === "hidden") n.style.visibility = "visible";
      if (n.style.opacity === "0") n.style.opacity = "1";
    });

    box.appendChild(clone);
    stage.innerHTML = "";
    stage.style.display = "flex";
    stage.style.alignItems = "center";
    stage.style.justifyContent = "center";
    stage.appendChild(box);
  }

  function schedulePresentRepair() {
    requestAnimationFrame(() => setTimeout(repairPresentOverlay, 25));
  }

  document.addEventListener("click", (ev) => {
    const b = ev.target && ev.target.closest && ev.target.closest("button");
    if (!b) return;
    const t = (b.textContent || "").trim();
    if (/^(Present|Next|Prev|◀\s*Prev|Next\s*▶)$/i.test(t)) schedulePresentRepair();
  }, true);

  window.addEventListener("keydown", (ev) => {
    if (["ArrowRight", "ArrowLeft", "PageDown", "PageUp", " "].includes(ev.key)) {
      schedulePresentRepair();
    }
  }, true);

  window.addEventListener("resize", schedulePresentRepair);
  // === v90: Embed inserted & merged .kkt-ppt-obj shapes into exported .pptx ===
  async function objToPngBase64(el) {
    const img = el.querySelector("img");
    if (img && img.src && img.src.startsWith("data:image/png;base64,")) {
      return img.src.split(",")[1];
    }
    const w = Math.max(20, Math.round(parseFloat(el.style.width) || el.offsetWidth || 160));
    const h = Math.max(20, Math.round(parseFloat(el.style.height) || el.offsetHeight || 120));
    const cv = document.createElement("canvas");
    cv.width = w * 2;
    cv.height = h * 2;
    const ctx = cv.getContext("2d");
    ctx.scale(2, 2);

    const op = getObjOpacity(el);
    // __kktNoBakedRot: rotation is applied natively via OOXML <a:xfrm rot="..."> (avoids double-rotation & clipping)
    ctx.globalAlpha = op;
    const svg = el.querySelector("svg");
    if (svg) {
      const svgClone = svg.cloneNode(true);
      svgClone.style.transform = "";
      svgClone.style.transformOrigin = "";
      const xml = new XMLSerializer().serializeToString(svgClone);
      const blob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      try {
        await new Promise((res, rej) => {
          const im = new Image();
          im.onload = () => { ctx.drawImage(im, 0, 0, w, h); res(); };
          im.onerror = rej;
          im.src = url;
        });
      } finally {
        URL.revokeObjectURL(url);
      }
      return cv.toDataURL("image/png").split(",")[1];
    }

    if (img && img.src) {
      await new Promise((res) => {
        const im = new Image();
        im.crossOrigin = "anonymous";
        im.onload = () => { ctx.drawImage(im, 0, 0, w, h); res(); };
        im.onerror = res;
        im.src = img.src;
      });
      return cv.toDataURL("image/png").split(",")[1];
    }

    if (el.classList.contains("kkt-ppt-obj-text")) {
      ctx.fillStyle = "rgba(255,255,255,0.94)";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#0f172a";
      ctx.font = "20px sans-serif";
      const lines = (el.innerText || "").split(/\r?\n/);
      lines.forEach((ln, idx) => ctx.fillText(ln, 10, 28 + idx * 24));
      return cv.toDataURL("image/png").split(",")[1];
    }
    return null;
  }

  async function injectWorkspaceShapesIntoZip(zip) {
    if (!state.active || !state.slides.length || !zip.file("ppt/presentation.xml")) return;

    const presXml = await zip.file("ppt/presentation.xml").async("string");
    const szMatch = presXml.match(/<p:sldSz\b[^>]*\bcx="(\d+)"[^>]*\bcy="(\d+)"/);
    const emuW = szMatch ? parseInt(szMatch[1], 10) : 9144000;
    const emuH = szMatch ? parseInt(szMatch[2], 10) : 5143500;

    let addedAny = false;
    let uid = 9000;

    for (let i = 0; i < state.slides.length; i++) {
      const s = state.slides[i];
      const layer = s && s.innerEl && s.innerEl.querySelector(":scope > .kkt-ppt-obj-layer");
      if (!layer) continue;
      const objs = Array.from(layer.querySelectorAll(".kkt-ppt-obj"));
      if (!objs.length) continue;

      const slideNum = i + 1;
      const slidePath = (s && s.origPath && zip.file(s.origPath)) ? s.origPath : `ppt/slides/slide${slideNum}.xml`;
      const relsPath = slideRelsPath(slidePath);
      if (!zip.file(slidePath)) continue;

      let slideXml = await zip.file(slidePath).async("string");
      let relsXml = zip.file(relsPath)
        ? await zip.file(relsPath).async("string")
        : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';

      const natW = s.natW || state.slideW || 960;
      const natH = s.natH || state.slideH || 540;

      // __kktTransformExport: sort ascending by zIndex so <p:spTree> matches canvas layer order
      const orderedObjs = Array.from(objs)
        .map((node, idx) => {
          const parsedZ = Number.parseInt(node.style.zIndex || '', 10);
          return { node, idx, z: Number.isFinite(parsedZ) ? parsedZ : 20 + idx };
        })
        .sort((a, b) => a.z - b.z || a.idx - b.idx)
        .map((item) => item.node);
      for (let k = 0; k < orderedObjs.length; k++) {
        const el = orderedObjs[k];
        const b64 = await objToPngBase64(el);
        if (!b64) continue;

        uid++;
        const mediaName = `kkt_obj_${slideNum}_${uid}.png`;
        const rId = `rIdKktObj${uid}`;
        zip.file(`ppt/media/${mediaName}`, b64, { base64: true });

        const relTag = `<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${mediaName}"/>`;
        relsXml = /<\/Relationships>/i.test(relsXml)
          ? relsXml.replace("</Relationships>", `${relTag}</Relationships>`)
          : relsXml.replace(/<Relationships([^>]*)\s*\/>/i, `<Relationships$1>${relTag}</Relationships>`);

        const x = Math.max(0, Math.round(((parseFloat(el.style.left) || 0) / natW) * emuW));
        const y = Math.max(0, Math.round(((parseFloat(el.style.top) || 0) / natH) * emuH));
        const cx = Math.max(91440, Math.round(((parseFloat(el.style.width) || el.offsetWidth || 160) / natW) * emuW));
        const cy = Math.max(91440, Math.round(((parseFloat(el.style.height) || el.offsetHeight || 120) / natH) * emuH));
        const rawRot = parseFloat(el.dataset.kktRot || "") || getObjRotation(el) || 0;
        const normDeg = ((rawRot % 360) + 360) % 360;
        const rotAttr = normDeg ? ` rot="${Math.round(normDeg * 60000)}"` : "";

        const picXml =
          `<p:pic>` +
          `<p:nvPicPr><p:cNvPr id="${uid}" name="KaakithamShape_${uid}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>` +
          `<p:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>` +
          `<p:spPr><a:xfrm${rotAttr}><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>` +
          `</p:pic>`;

        slideXml = slideXml.replace("</p:spTree>", `${picXml}</p:spTree>`);
        addedAny = true;
      }

      zip.file(slidePath, slideXml);
      zip.file(relsPath, relsXml);
    }

    if (addedAny && zip.file("[Content_Types].xml")) {
      let ct = await zip.file("[Content_Types].xml").async("string");
      if (!/Extension="png"/i.test(ct)) {
        ct = ct.replace("<Types ", '<Types ').replace("</Types>", '<Default Extension="png" ContentType="image/png"/></Types>');
        zip.file("[Content_Types].xml", ct);
      }
    }
  }

  function installPptxShapeExportHook() {
    if (!global.JSZip || global.JSZip.prototype.__kktShapeExportHooked) return;
    const origGen = global.JSZip.prototype.generateAsync;
    global.JSZip.prototype.generateAsync = async function () {
      try {
        if (!this.__kktShapesInjected && state.active && this.file("ppt/presentation.xml")) {
          this.__kktShapesInjected = true;
          await injectWorkspaceShapesIntoZip(this);
        }
      } catch (e) {
        console.warn("[Kaakitham] Shape PPTX export warning:", e);
      }
      return origGen.apply(this, arguments);
    };
    global.JSZip.prototype.__kktShapeExportHooked = true;
  }
  setTimeout(installPptxShapeExportHook, 400);
  // === v91: Easy Shape Selection (badge toggle, marquee drag-select, resize, Delete) ===
  function decorateShapeObj(el) {
    if (!el || el.dataset.kktDecorated === "1") return;
    el.dataset.kktDecorated = "1";

    const chk = document.createElement("div");
    chk.className = "kkt-ppt-obj-chk";
    chk.title = "Click to toggle multi-select";
    chk.textContent = "✓";
    chk.addEventListener("mousedown", (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
      el.classList.toggle("kkt-ppt-obj-sel");
      const n = getSelectedObjs().length;
      showToast(n ? `${n} shape(s) selected` : "Selection cleared");
    });
    el.appendChild(chk);

    const rz = document.createElement("div");
    rz.className = "kkt-ppt-obj-resize";
    rz.title = "Drag to resize";
    rz.addEventListener("mousedown", (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
      const startX = ev.clientX, startY = ev.clientY;
      const origW = parseFloat(el.style.width) || el.offsetWidth || 120;
      const origH = parseFloat(el.style.height) || el.offsetHeight || 100;
      const scale = state.currentScale || 1;
      const onMove = (m) => {
        el.style.width = `${Math.max(24, Math.round(origW + (m.clientX - startX) / scale))}px`;
        el.style.height = `${Math.max(24, Math.round(origH + (m.clientY - startY) / scale))}px`;
      };
      const onUp = () => {
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
      };
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    });
    el.appendChild(rz);
  }

  function attachWorkspaceObservers() {
    if (!state.active || !state.root) return;
    while (state.extraObservers.length) {
      try { state.extraObservers.pop().disconnect(); } catch (_) {}
    }

    let _decTm = null;
    const decMo = new MutationObserver(() => {
      if (!state.active || !state.root) return;
      clearTimeout(_decTm);
      _decTm = setTimeout(() => {
        if (state.root) state.root.querySelectorAll(".kkt-ppt-obj:not([data-kkt-decorated='1'])").forEach(decorateShapeObj);
      }, 120);
    });
    decMo.observe(state.root, { childList: true, subtree: true });
    state.extraObservers.push({ disconnect() { clearTimeout(_decTm); decMo.disconnect(); } });

    let _fbRaf = 0;
    const fbMo = new MutationObserver(() => {
      if (!state.active || _fbRaf) return;
      _fbRaf = requestAnimationFrame(() => {
        _fbRaf = 0;
        if (state.active) positionFloatBar();
      });
    });
    fbMo.observe(state.root, {
      attributes: true,
      attributeFilter: ["class", "style"],
      childList: true,
      subtree: true
    });
    state.extraObservers.push({ disconnect() { if (_fbRaf) { cancelAnimationFrame(_fbRaf); _fbRaf = 0; } fbMo.disconnect(); } });

    const sweep = () => {
      if (!state.active || !state.root) return;
      state.root.querySelectorAll(".kkt-ppt-obj").forEach(attachCleanResizeHandles);
      makeExistingImagesEditableClean();
      wireCleanImageButtons();
    };
    let _swpTm = null;
    const imgMo = new MutationObserver(() => {
      if (!state.active) return;
      clearTimeout(_swpTm);
      _swpTm = setTimeout(() => requestAnimationFrame(sweep), 180);
    });
    imgMo.observe(state.root, { childList: true, subtree: true });
    state.extraObservers.push({ disconnect() { clearTimeout(_swpTm); imgMo.disconnect(); } });
    requestAnimationFrame(sweep);
  }

  function installEasySelectEngine() {
    if (global.__kktEasySelectInstalled) return;
    global.__kktEasySelectInstalled = true;

    // Capture-phase Ctrl/Cmd+Click multi-select support
    document.addEventListener("mousedown", (ev) => {
      if (!state.active) return;
      const obj = ev.target && ev.target.closest && ev.target.closest("#kkt-ppt-root .kkt-ppt-obj");
      if (obj) {
        if (ev.target.closest(".kkt-ppt-obj-chk, .kkt-ppt-obj-resize")) return;
        if (ev.ctrlKey || ev.metaKey) {
          ev.stopPropagation();
          obj.classList.toggle("kkt-ppt-obj-sel");
          showToast(`${getSelectedObjs().length} shape(s) selected`);
        }
        return;
      }

      // Click/drag on empty slide canvas -> deselect or draw marquee box
      const inner = ev.target && ev.target.closest && ev.target.closest("#kkt-ppt-root .kkt-ppt-fit-inner");
      if (!inner || ev.button !== 0) return;
      const layer = inner.querySelector(":scope > .kkt-ppt-obj-layer");
      if (!layer) return;
      const objs = Array.from(layer.querySelectorAll(".kkt-ppt-obj"));
      if (!objs.length) return;
      if (document.activeElement && document.activeElement.isContentEditable && document.activeElement.contains(ev.target)) return;

      const startClientX = ev.clientX, startClientY = ev.clientY;
      const rect = inner.getBoundingClientRect();
      const scale = state.currentScale || 1;
      const sx = (startClientX - rect.left) / scale;
      const sy = (startClientY - rect.top) / scale;
      let marquee = null;
      let dragged = false;

      const onMove = (m) => {
        if (!dragged && Math.hypot(m.clientX - startClientX, m.clientY - startClientY) < 6) return;
        dragged = true;
        if (!marquee) {
          marquee = document.createElement("div");
          marquee.className = "kkt-ppt-marquee";
          layer.appendChild(marquee);
        }
        const cx = (m.clientX - rect.left) / scale;
        const cy = (m.clientY - rect.top) / scale;
        const x1 = Math.min(sx, cx), y1 = Math.min(sy, cy);
        const x2 = Math.max(sx, cx), y2 = Math.max(sy, cy);
        marquee.style.left = `${x1}px`;
        marquee.style.top = `${y1}px`;
        marquee.style.width = `${x2 - x1}px`;
        marquee.style.height = `${y2 - y1}px`;

        objs.forEach((o) => {
          const ox = parseFloat(o.style.left) || 0;
          const oy = parseFloat(o.style.top) || 0;
          const ow = parseFloat(o.style.width) || o.offsetWidth || 80;
          const oh = parseFloat(o.style.height) || o.offsetHeight || 80;
          const hit = !(ox + ow < x1 || ox > x2 || oy + oh < y1 || oy > y2);
          o.classList.toggle("kkt-ppt-obj-sel", hit);
        });
      };

      const onUp = () => {
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
        if (marquee) {
          marquee.remove();
          const n = getSelectedObjs().length;
          if (n) showToast(`${n} shape(s) selected`);
        } else if (!ev.shiftKey && !ev.ctrlKey && !ev.metaKey) {
          clearObjSelection();
        }
      };

      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    }, true);

    // Press Delete to remove selected shapes (when not typing text)
    window.addEventListener("keydown", (ev) => {
      if (!state.active || (ev.key !== "Delete" && ev.key !== "Backspace")) return;
      const ae = document.activeElement;
      if (ae && (ae.tagName === "INPUT" || ae.tagName === "TEXTAREA" || ae.isContentEditable)) return;
      const sel = getSelectedObjs();
      if (!sel.length) return;
      ev.preventDefault();
      sel.forEach((el) => el.remove());
      showToast(`Deleted ${sel.length} shape(s)`);
    });
  }
  setTimeout(installEasySelectEngine, 200);
  // === v92: Floating Shape Style Bar (fill color, opacity, rotation) ===
  function getObjRotation(el) {
    const v = parseFloat(el.dataset.kktRotate || "0");
    return Number.isFinite(v) ? v : 0;
  }

  function getObjOpacity(el) {
    const v = parseFloat(el.dataset.kktOpacity || "1");
    return Number.isFinite(v) ? v : 1;
  }

  function applyShapeStyle(el, { fill, opacity, rotate } = {}) {
    if (!el) return;
    if (typeof opacity === "number") {
      const clamped = Math.max(0.05, Math.min(1, opacity));
      el.dataset.kktOpacity = String(clamped);
      const media = el.querySelector("svg, img");
      if (media) media.style.opacity = String(clamped);
      else el.style.opacity = String(clamped);
    }
    if (typeof rotate === "number") {
      const deg = Math.round(rotate);
      el.dataset.kktRotate = String(deg);
      el.dataset.kktRot = String(deg);
      const media = el.querySelector("svg, img");
      if (media) {
        media.style.transformOrigin = "50% 50%";
        media.style.transform = `rotate(${deg}deg)`;
      } else {
        el.style.transformOrigin = "50% 50%";
        el.style.transform = `rotate(${deg}deg)`;
      }
    }
    if (fill) {
      el.dataset.kktFill = fill;
      const shapes = el.querySelectorAll("svg path, svg ellipse, svg rect, svg polygon");
      if (shapes.length) {
        shapes.forEach((s) => s.setAttribute("fill", fill));
      } else if (el.classList.contains("kkt-ppt-obj-text")) {
        el.style.backgroundColor = fill;
      }
    }
  }

  function ensureFloatBar() {
    const root = document.getElementById("kkt-ppt-root");
    if (!root) return null;
    let bar = root.querySelector(":scope > .kkt-ppt-float-bar");
    if (bar) return bar;

    bar = document.createElement("div");
    bar.className = "kkt-ppt-float-bar";
    bar.innerHTML = [
      '<button type="button" class="kkt-ppt-float-swatch" data-fill="#0284c7" style="background:#0284c7" title="Blue"></button>',
      '<button type="button" class="kkt-ppt-float-swatch" data-fill="#0d9488" style="background:#0d9488" title="Teal"></button>',
      '<button type="button" class="kkt-ppt-float-swatch" data-fill="#ea580c" style="background:#ea580c" title="Orange"></button>',
      '<button type="button" class="kkt-ppt-float-swatch" data-fill="#dc2626" style="background:#dc2626" title="Red"></button>',
      '<input type="color" class="kkt-ppt-float-color" value="#0284c7" title="Custom fill color"/>',
      '<span class="kkt-ppt-float-sep"></span>',
      '<span title="Opacity">Op</span>',
      '<input type="range" class="kkt-ppt-float-op" min="10" max="100" value="90" title="Opacity %"/>',
      '<span class="kkt-ppt-float-val kkt-ppt-float-op-val">90%</span>',
      '<span class="kkt-ppt-float-sep"></span>',
      '<button type="button" class="kkt-ppt-float-btn" data-rot="-90" title="Rotate -90°">-90°</button>',
      '<input type="range" class="kkt-ppt-float-rot" min="-180" max="180" value="0" title="Rotation (deg)"/>',
      '<span class="kkt-ppt-float-val kkt-ppt-float-rot-val">0°</span>',
      '<button type="button" class="kkt-ppt-float-btn" data-rot="90" title="Rotate +90°">+90°</button>',
      '<button type="button" class="kkt-ppt-float-btn" data-rot="reset" title="Reset rotation">0°</button>'
    ].join("");

    bar.addEventListener("mousedown", (ev) => ev.stopPropagation());

    const colorInp = bar.querySelector(".kkt-ppt-float-color");
    const opInp = bar.querySelector(".kkt-ppt-float-op");
    const opVal = bar.querySelector(".kkt-ppt-float-op-val");
    const rotInp = bar.querySelector(".kkt-ppt-float-rot");
    const rotVal = bar.querySelector(".kkt-ppt-float-rot-val");

    bar.querySelectorAll(".kkt-ppt-float-swatch").forEach((sw) => {
      sw.addEventListener("click", () => {
        const fill = sw.dataset.fill;
        colorInp.value = fill;
        getSelectedObjs().forEach((el) => applyShapeStyle(el, { fill }));
      });
    });

    colorInp.addEventListener("input", () => {
      getSelectedObjs().forEach((el) => applyShapeStyle(el, { fill: colorInp.value }));
    });

    opInp.addEventListener("input", () => {
      const pct = parseInt(opInp.value, 10) || 100;
      opVal.textContent = `${pct}%`;
      getSelectedObjs().forEach((el) => applyShapeStyle(el, { opacity: pct / 100 }));
    });

    rotInp.addEventListener("input", () => {
      const deg = parseInt(rotInp.value, 10) || 0;
      rotVal.textContent = `${deg}°`;
      getSelectedObjs().forEach((el) => applyShapeStyle(el, { rotate: deg }));
    });

    bar.querySelectorAll(".kkt-ppt-float-btn[data-rot]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = btn.dataset.rot;
        const sel = getSelectedObjs();
        if (!sel.length) return;
        sel.forEach((el) => {
          const cur = getObjRotation(el);
          const next = mode === "reset" ? 0 : (((cur + parseInt(mode, 10) + 180) % 360) - 180);
          applyShapeStyle(el, { rotate: next });
        });
        const firstRot = getObjRotation(sel[0]);
        rotInp.value = String(firstRot);
        rotVal.textContent = `${firstRot}°`;
      });
    });

    root.appendChild(bar);
    return bar;
  }

  function positionFloatBar() {
    if (global.__kktDragging) return;
    const bar = ensureFloatBar();
    if (!bar || !state.active) {
      if (bar) bar.classList.remove("is-open");
      return;
    }
    const sel = getSelectedObjs();
    if (!sel.length) {
      bar.classList.remove("is-open");
      return;
    }

    let minL = Infinity, minT = Infinity, maxR = -Infinity;
    sel.forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width <= 0 && r.height <= 0) return;
      minL = Math.min(minL, r.left);
      minT = Math.min(minT, r.top);
      maxR = Math.max(maxR, r.right);
    });
    if (!Number.isFinite(minL)) {
      bar.classList.remove("is-open");
      return;
    }

    const first = sel[0];
    const opPct = Math.round(getObjOpacity(first) * 100);
    const rotDeg = Math.round(getObjRotation(first));
    const fillHex = /^#[0-9a-fA-F]{6}$/.test(first.dataset.kktFill || "") ? first.dataset.kktFill : "#0284c7";

    bar.querySelector(".kkt-ppt-float-color").value = fillHex;
    bar.querySelector(".kkt-ppt-float-op").value = String(opPct);
    bar.querySelector(".kkt-ppt-float-op-val").textContent = `${opPct}%`;
    bar.querySelector(".kkt-ppt-float-rot").value = String(rotDeg);
    bar.querySelector(".kkt-ppt-float-rot-val").textContent = `${rotDeg}°`;

    bar.classList.add("is-open");
    const bw = bar.offsetWidth || 380;
    const bh = bar.offsetHeight || 36;
    const centerX = (minL + maxR) / 2;
    const left = Math.max(12, Math.min(window.innerWidth - bw - 12, Math.round(centerX - bw / 2)));
    const top = minT - bh - 12 > 64 ? Math.round(minT - bh - 12) : Math.min(window.innerHeight - bh - 12, Math.round(Math.max(minT + 180, minT + (sel[0].getBoundingClientRect().height || 180) + 12)));
    bar.style.left = `${left}px`;
    bar.style.top = `${top}px`;
  }

  function installFloatBarSync() {
    if (global.__kktFloatBarSyncInstalled) return;
    global.__kktFloatBarSyncInstalled = true;
    window.addEventListener("mouseup", () => { if (state.active) setTimeout(positionFloatBar, 10); });
    window.addEventListener("scroll", () => { if (state.active) requestAnimationFrame(positionFloatBar); }, true);
    window.addEventListener("resize", () => { if (state.active) requestAnimationFrame(positionFloatBar); });
  }
  setTimeout(installFloatBarSync, 250);
  // === v102: Clean Editable Images & 8-Point Resize (unscaled coordinates) ===
  function attachCleanResizeHandles(el) {
    if (!el || el.dataset.kktHandlesV102 === "1") return;
    el.dataset.kktHandlesV102 = "1";
    el.querySelectorAll(".kkt-ppt-obj-resize, .kkt-ppt-rz-handle").forEach((h) => h.remove());

    const dirs = [
      ["nw", -1, -1, 1, 1],
      ["n",   0, -1, 0, 1],
      ["ne",  1, -1, 0, 1],
      ["e",   1,  0, 0, 0],
      ["se",  1,  1, 0, 0],
      ["s",   0,  1, 0, 0],
      ["sw", -1,  1, 1, 0],
      ["w",  -1,  0, 1, 0]
    ];

    dirs.forEach(([dir, mx, my, moveL, moveT]) => {
      const h = document.createElement("div");
      h.className = `kkt-ppt-rz-handle kkt-ppt-rz-${dir}`;
      h.title = `Resize (${dir.toUpperCase()})`;
      h.addEventListener("mousedown", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        if (typeof clearObjSelection === "function" && !el.classList.contains("kkt-ppt-obj-sel")) {
          clearObjSelection();
        }
        el.classList.add("kkt-ppt-obj-sel");

        const startX = ev.clientX, startY = ev.clientY;
        const origL = parseFloat(el.style.left) || el.offsetLeft || 0;
        const origT = parseFloat(el.style.top) || el.offsetTop || 0;
        const origW = parseFloat(el.style.width) || el.offsetWidth || 200;
        const origH = parseFloat(el.style.height) || el.offsetHeight || 140;
        const _fitInner = el.closest && el.closest(".kkt-ppt-fit-inner");
        const _fitTf = _fitInner ? getComputedStyle(_fitInner).transform : "none";
        const _fitSc = (_fitTf && _fitTf !== "none") ? (new DOMMatrixReadOnly(_fitTf).a || 1) : 1;
        const scale = (_fitSc && _fitSc !== 1) ? _fitSc : (state.currentScale || 1);

        const ratio = origH > 0 ? origW / origH : 1;
        const isCorner = mx !== 0 && my !== 0;

        const onMove = (m) => {
          const dx = (m.clientX - startX) / scale;
          const dy = (m.clientY - startY) / scale;
          let nextW = Math.max(32, origW + dx * mx);
          let nextH = Math.max(32, origH + dy * my);

          if (m.shiftKey && isCorner) {
            if (Math.abs(nextW - origW) >= Math.abs(nextH - origH)) {
              nextH = Math.max(32, nextW / ratio);
            } else {
              nextW = Math.max(32, nextH * ratio);
            }
          }

          let nextL = moveL ? origL + (origW - nextW) : origL;
          let nextT = moveT ? origT + (origH - nextH) : origT;
          el.style.left = `${Math.round(nextL)}px`;
          el.style.top = `${Math.round(nextT)}px`;
          el.style.width = `${Math.round(nextW)}px`;
          el.style.height = `${Math.round(nextH)}px`;
        };
        const onUp = () => {
          window.removeEventListener("mousemove", onMove);
          window.removeEventListener("mouseup", onUp);
          if (typeof positionFloatBar === "function") requestAnimationFrame(positionFloatBar);
        };
        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onUp);
      }, true);
      el.appendChild(h);
    });
  }

  function makeExistingImagesEditableClean() {
    if (!state.active || !state.slides || !state.slides.length) return;
    state.slides.forEach((s) => {
      if (!s || !s.innerEl) return;
      let layer = s.innerEl.querySelector(":scope > .kkt-ppt-obj-layer");
      if (!layer) {
        layer = document.createElement("div");
        layer.className = "kkt-ppt-obj-layer";
        s.innerEl.appendChild(layer);
      }

      Array.from(s.innerEl.querySelectorAll("img")).forEach((img) => {
        if (img.dataset.kktCleanImg === "1" || img.closest(".kkt-ppt-obj") || img.closest(".kkt-ppt-thumb")) return;
        const w = img.offsetWidth;
        const h = img.offsetHeight;
        if (w < 24 || h < 24) return;

        img.dataset.kktCleanImg = "1";
        img.style.cursor = "pointer";
        img.title = "Click to edit/resize image";
        img.addEventListener("click", (ev) => {
          ev.stopPropagation();
          if (img.dataset.kktPromoted === "1") return;
          img.dataset.kktPromoted = "1";

          const obj = document.createElement("div");
          obj.className = "kkt-ppt-obj kkt-ppt-img-editable kkt-ppt-obj-sel";
          obj.style.left = `${img.offsetLeft}px`;
          obj.style.top = `${img.offsetTop}px`;
          obj.style.width = `${img.offsetWidth}px`;
          obj.style.height = `${img.offsetHeight}px`;

          const clone = img.cloneNode(true);
          clone.style.cssText = "width:100%;height:100%;object-fit:contain;display:block;pointer-events:none;";
          obj.appendChild(clone);
          img.style.visibility = "hidden";

          obj.addEventListener("mousedown", (mev) => {
            if (mev.button !== 0 || mev.target.closest(".kkt-ppt-rz-handle, .kkt-ppt-obj-chk")) return;
            const sx = mev.clientX, sy = mev.clientY;
            const ox = parseFloat(obj.style.left) || 0;
            const oy = parseFloat(obj.style.top) || 0;
            const sc = state.currentScale || 1;
            const onMove = (m) => {
              obj.style.left = `${Math.round(ox + (m.clientX - sx) / sc)}px`;
              obj.style.top = `${Math.round(oy + (m.clientY - sy) / sc)}px`;
            };
            const onUp = () => {
              window.removeEventListener("mousemove", onMove);
              window.removeEventListener("mouseup", onUp);
            };
            window.addEventListener("mousemove", onMove);
            window.addEventListener("mouseup", onUp);
          });

          if (typeof decorateShapeObj === "function") decorateShapeObj(obj);
          attachCleanResizeHandles(obj);
          layer.appendChild(obj);
          if (typeof positionFloatBar === "function") requestAnimationFrame(positionFloatBar);
        });
      });
    });
  }

  function addLocalImageClean(src, name = "image") {
    const s = state.slides && state.slides[state.activeIdx];
    if (!s || !s.innerEl) return;
    let layer = s.innerEl.querySelector(":scope > .kkt-ppt-obj-layer");
    if (!layer) {
      layer = document.createElement("div");
      layer.className = "kkt-ppt-obj-layer";
      s.innerEl.appendChild(layer);
    }
    const obj = document.createElement("div");
    obj.className = "kkt-ppt-obj kkt-ppt-img-editable";
    obj.style.left = "80px";
    obj.style.top = "70px";
    obj.style.width = "300px";
    obj.style.height = "190px";
    const img = document.createElement("img");
    img.src = src;
    img.alt = name;
    img.style.cssText = "width:100%;height:100%;object-fit:contain;display:block;pointer-events:none;";
    obj.appendChild(img);
    if (typeof decorateShapeObj === "function") decorateShapeObj(obj);
    attachCleanResizeHandles(obj);
    layer.appendChild(obj);
    if (typeof clearObjSelection === "function") clearObjSelection();
    obj.classList.add("kkt-ppt-obj-sel");
    if (typeof showToast === "function") showToast(`Added ${name}`);
    if (typeof positionFloatBar === "function") requestAnimationFrame(positionFloatBar);
  }

  function pickLocalImageClean(replaceTarget) {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.addEventListener("change", () => {
      const file = input.files && input.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || "");
        if (replaceTarget) {
          const img = replaceTarget.querySelector("img");
          if (img) img.src = dataUrl;
          if (typeof showToast === "function") showToast(`Replaced with ${file.name}`);
        } else {
          addLocalImageClean(dataUrl, file.name);
        }
      };
      reader.readAsDataURL(file);
    });
    input.click();
  }

  function wireCleanImageButtons() {
    const root = document.getElementById("kkt-ppt-root");
    const bar = root && root.querySelector(":scope > .kkt-ppt-float-bar");
    if (!bar || bar.querySelector(".kkt-ppt-obj-img-bar")) return;

    const wrap = document.createElement("span");
    wrap.className = "kkt-ppt-obj-img-bar";

    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.textContent = "+ Image";
    addBtn.title = "Insert image from browser/file";
    addBtn.addEventListener("click", () => pickLocalImageClean(null));

    const repBtn = document.createElement("button");
    repBtn.type = "button";
    repBtn.textContent = "Replace";
    repBtn.title = "Replace selected image";
    repBtn.addEventListener("click", () => {
      const sel = typeof getSelectedObjs === "function" ? getSelectedObjs() : [];
      pickLocalImageClean(sel.find((el) => el.querySelector("img")) || null);
    });

    wrap.appendChild(addBtn);
    wrap.appendChild(repBtn);
    bar.appendChild(wrap);
  }

  function installV102CleanImageSuite() {
    if (global.__kktV102CleanInstalled) return;
    global.__kktV102CleanInstalled = true;
  }
  setTimeout(installV102CleanImageSuite, 250);
  // === v103: Route Ribbon "Picture" button directly to PPT Workspace image picker ===
  function installV103PictureButtonHook() {
    if (global.__kktV103PicHookInstalled) return;
    global.__kktV103PicHookInstalled = true;

    document.addEventListener("click", (ev) => {
      if (!state.active) return;
      const btn = ev.target && ev.target.closest && ev.target.closest("button");
      if (!btn || btn.closest("#kkt-ppt-root")) return;
      const label = (btn.textContent || "").trim();
      if (/^(Picture|Add Image|Image)$/i.test(label) && typeof pickLocalImageClean === "function") {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        pickLocalImageClean(null);
      }
    }, true);
  }
  setTimeout(installV103PictureButtonHook, 200);
  // === v104: Universal Drag Handler for Newly Inserted & Existing Images ===
  function installV104UniversalDrag() {
    if (global.__kktV104DragInstalled) return;
    global.__kktV104DragInstalled = true;

    document.addEventListener("mousedown", (ev) => {
      if (!state.active || ev.button !== 0) return;
      if (ev.target.closest(".kkt-ppt-rz-handle, .kkt-ppt-obj-chk, .kkt-ppt-float-bar")) return;

      const obj = ev.target.closest && ev.target.closest("#kkt-ppt-root .kkt-ppt-obj.kkt-ppt-img-editable");
      if (!obj) return;

      ev.preventDefault();
      if (typeof clearObjSelection === "function" && !obj.classList.contains("kkt-ppt-obj-sel")) {
        clearObjSelection();
      }
      obj.classList.add("kkt-ppt-obj-sel");

      const startX = ev.clientX;
      const startY = ev.clientY;
      const origL = parseFloat(obj.style.left) || obj.offsetLeft || 0;
      const origT = parseFloat(obj.style.top) || obj.offsetTop || 0;
      const scale = state.currentScale || 1;

      const onMove = (m) => {
        const dx = (m.clientX - startX) / scale;
        const dy = (m.clientY - startY) / scale;
        obj.style.left = `${Math.round(origL + dx)}px`;
        obj.style.top = `${Math.round(origT + dy)}px`;
        if (typeof positionFloatBar === "function") requestAnimationFrame(positionFloatBar);
      };

      const onUp = () => {
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
        if (typeof positionFloatBar === "function") requestAnimationFrame(positionFloatBar);
      };

      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    });
  }
  setTimeout(installV104UniversalDrag, 200);
  // === v105: Smooth GPU translate3d Drag (zero layout thrash during drag) ===
  function installV105SmoothDrag() {
    if (global.__kktV105DragInstalled) return;
    global.__kktV105DragInstalled = true;

    document.addEventListener("pointerdown", (ev) => {
      if (!state.active || ev.button !== 0) return;
      if (ev.target.closest(".kkt-ppt-rz-handle, .kkt-ppt-obj-chk, .kkt-ppt-float-bar")) return;

      const obj = ev.target.closest && ev.target.closest("#kkt-ppt-root .kkt-ppt-obj.kkt-ppt-img-editable");
      if (!obj) return;

      ev.preventDefault();
      if (typeof clearObjSelection === "function" && !obj.classList.contains("kkt-ppt-obj-sel")) {
        clearObjSelection();
      }
      obj.classList.add("kkt-ppt-obj-sel", "kkt-ppt-is-dragging");
      global.__kktDragging = true;

      const bar = document.querySelector("#kkt-ppt-root > .kkt-ppt-float-bar");
      if (bar) bar.classList.add("kkt-ppt-bar-hidden");

      const startX = ev.clientX;
      const startY = ev.clientY;
      const origL = parseFloat(obj.style.left) || obj.offsetLeft || 0;
      const origT = parseFloat(obj.style.top) || obj.offsetTop || 0;
      const scale = state.currentScale || 1;
      let lastDx = 0;
      let lastDy = 0;
      let rafId = null;

      try { obj.setPointerCapture(ev.pointerId); } catch (_) {}

      const flush = () => {
        rafId = null;
        obj.style.transform = `translate3d(${lastDx}px, ${lastDy}px, 0)`;
      };

      const onMove = (m) => {
        lastDx = Math.round((m.clientX - startX) / scale);
        lastDy = Math.round((m.clientY - startY) / scale);
        if (!rafId) rafId = requestAnimationFrame(flush);
      };

      const onUp = (u) => {
        if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
        obj.removeEventListener("pointermove", onMove);
        obj.removeEventListener("pointerup", onUp);
        obj.removeEventListener("pointercancel", onUp);
        try { obj.releasePointerCapture(u.pointerId); } catch (_) {}

        obj.style.transform = "";
        obj.style.left = `${Math.round(origL + lastDx)}px`;
        obj.style.top = `${Math.round(origT + lastDy)}px`;
        obj.classList.remove("kkt-ppt-is-dragging");
        global.__kktDragging = false;

        if (bar) bar.classList.remove("kkt-ppt-bar-hidden");
        if (typeof positionFloatBar === "function") requestAnimationFrame(positionFloatBar);
      };

      obj.addEventListener("pointermove", onMove);
      obj.addEventListener("pointerup", onUp);
      obj.addEventListener("pointercancel", onUp);
    });
  }
  setTimeout(installV105SmoothDrag, 200);
  // === v106: Block native HTML5 dragstart / global drop-overlay blur lag ===
  function installV106AntiLagGuard() {
    if (global.__kktV106AntiLagInstalled) return;
    global.__kktV106AntiLagInstalled = true;

    // 1. Ensure no image triggers native browser ghost drag
    const markImages = () => {
      document.querySelectorAll("img").forEach((img) => {
        if (img.getAttribute("draggable") !== "false") {
          img.setAttribute("draggable", "false");
        }
      });
    };
    markImages();

    // 2. Capture-phase dragstart blocker for all images & PPT objects (PPT Workspace only)
    document.addEventListener("dragstart", (ev) => {
      if (!state.active) return;
      const t = ev.target;
      if (t && (t.tagName === "IMG" || (t.closest && (t.closest("#kkt-ppt-root") || t.closest(".kkt-ppt-obj"))))) {
        ev.preventDefault();
        ev.stopPropagation();
        return false;
      }
    }, true);

    // 3. Only allow the global "Drop file anywhere" overlay for REAL OS file drags while PPT Workspace is active
    ["dragenter", "dragover"].forEach((evtName) => {
      document.addEventListener(evtName, (ev) => {
        if (!state.active) return;
        const dt = ev.dataTransfer;
        const hasFiles = dt && dt.types && Array.from(dt.types).includes("Files");
        if (!hasFiles || global.__kktDragging) {
          ev.stopPropagation();
          ev.preventDefault();
        }
      }, true);
    });

    // 4. Prevent accidental text selection while dragging an editable object
    document.addEventListener("selectstart", (ev) => {
      if (global.__kktDragging) {
        ev.preventDefault();
      }
    }, true);
  }
  setTimeout(installV106AntiLagGuard, 100);
  // === v107: Make pictures in the main Slide 1 of 1 editor draggable like charts ===
  function installV107MainSlidePictureDrag() {
    if (global.__kktV107MainImgDragInstalled) return;
    global.__kktV107MainImgDragInstalled = true;

    const markAll = () => {
      if (document.hidden) return;
      if (!document.getElementById("kkt-ppt-root") && !document.querySelector(".doc-page.ppt-slide")) return;
      document.querySelectorAll("img").forEach((img) => {
        if (img.closest("#kkt-ppt-root") || img.closest("header, nav, .kkt-ppt-thumb")) return;
        const r = img.getBoundingClientRect();
        if (r.width < 24 || r.height < 24) return;
        img.setAttribute("draggable", "false");
        img.classList.add("kkt-main-img-draggable");
      });
    };
    markAll();
    let _maTm = null;
      const scheduleMarkAll = () => { clearTimeout(_maTm); _maTm = setTimeout(markAll, 200); };
      document.addEventListener("kaakitham:tabchange", scheduleMarkAll);
      document.addEventListener("pointerup", scheduleMarkAll, true);

    document.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0) return;
      const img = ev.target && ev.target.closest && ev.target.closest("img.kkt-main-img-draggable");
      if (!img) return;

      // Also support dragging the wrapper frame if the image is inside a figure/div box
      const target = img.closest("figure, .kkt-img-wrap, .kkt-slide-img-wrap") || img;
      if (target.closest("#kkt-ppt-root")) return;

      ev.preventDefault();
      ev.stopPropagation();

      global.__kktDragging = true;
      img.classList.add("kkt-main-img-dragging");

      // Preserve existing translate offset between multiple drags
      const baseX = parseFloat(target.dataset.kktTx || "0") || 0;
      const baseY = parseFloat(target.dataset.kktTy || "0") || 0;
      const startX = ev.clientX;
      const startY = ev.clientY;
      let curX = baseX;
      let curY = baseY;
      let rafId = null;

      try { img.setPointerCapture(ev.pointerId); } catch (_) {}

      const flush = () => {
        rafId = null;
        target.style.transform = `translate3d(${curX}px, ${curY}px, 0)`;
      };

      const onMove = (m) => {
        const _inner = target.closest && target.closest(".kkt-ppt-fit-inner");
        const _tf = _inner ? getComputedStyle(_inner).transform : "none";
        const _sc = (_tf && _tf !== "none") ? (new DOMMatrixReadOnly(_tf).a || 1) : 1;
        curX = Math.round(baseX + (m.clientX - startX) / _sc);
        curY = Math.round(baseY + (m.clientY - startY) / _sc);
        if (!rafId) rafId = requestAnimationFrame(flush);
      };

      const onUp = (u) => {
        if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
        img.removeEventListener("pointermove", onMove);
        img.removeEventListener("pointerup", onUp);
        img.removeEventListener("pointercancel", onUp);
        try { img.releasePointerCapture(u.pointerId); } catch (_) {}

        target.dataset.kktTx = String(curX);
        target.dataset.kktTy = String(curY);
        target.style.transform = `translate3d(${curX}px, ${curY}px, 0)`;
        img.classList.remove("kkt-main-img-dragging");
        global.__kktDragging = false;
      };

      img.addEventListener("pointermove", onMove);
      img.addEventListener("pointerup", onUp);
      img.addEventListener("pointercancel", onUp);
    }, true);
  }
  setTimeout(installV107MainSlidePictureDrag, 150);
  // === v108: Movable/Selectable Blue Shapes + Undo/Redo (Ctrl+Z & Header Arrows) ===
  function installV108ShapesAndHistory() {
    if (global.__kktV108Installed) return;
    global.__kktV108Installed = true;

    const undoStack = [];
    const redoStack = [];
    let selectedEl = null;

    function snapshotEl(el) {
      return {
        el,
        left: el.style.left || "",
        top: el.style.top || "",
        width: el.style.width || "",
        height: el.style.height || "",
        transform: el.style.transform || "",
        tx: el.dataset.kktTx || "0",
        ty: el.dataset.kktTy || "0"
      };
    }

    function applySnapshot(snap) {
      if (!snap || !snap.el) return;
      snap.el.style.left = snap.left;
      snap.el.style.top = snap.top;
      snap.el.style.width = snap.width;
      snap.el.style.height = snap.height;
      snap.el.style.transform = snap.transform;
      snap.el.dataset.kktTx = snap.tx;
      snap.el.dataset.kktTy = snap.ty;
    }

    function pushUndo(el) {
      undoStack.push(snapshotEl(el));
      if (undoStack.length > 60) undoStack.shift();
      redoStack.length = 0;
    }

    function doUndo() {
      const prev = undoStack.pop();
      if (!prev) return false;
      redoStack.push(snapshotEl(prev.el));
      applySnapshot(prev);
      if (typeof showToast === "function") showToast("Undone");
      return true;
    }

    function doRedo() {
      const next = redoStack.pop();
      if (!next) return false;
      undoStack.push(snapshotEl(next.el));
      applySnapshot(next);
      if (typeof showToast === "function") showToast("Redone");
      return true;
    }

    function clearV108Sel() {
      document.querySelectorAll(".kkt-v108-selected").forEach((n) => n.classList.remove("kkt-v108-selected"));
      selectedEl = null;
    }

    // Mark blue shapes / SVG shapes / absolute slide boxes inside PPT Workspace as draggable
    const markShapes = () => {
      if (!state.active || !state.root || document.hidden) return;
      state.root.querySelectorAll(
        "svg, .kkt-ppt-obj, [data-shape], .kkt-slide-shape, .kkt-shape-box"
      ).forEach((el) => {
        if (el.closest("header, nav, .kkt-ppt-float-bar, .kkt-ppt-thumb, button")) return;
        const r = el.getBoundingClientRect();
        if (r.width < 18 || r.height < 18) return;
        el.classList.add("kkt-v108-draggable");
      });
    };
    markShapes();
    let _msTm = null;
      const scheduleMarkShapes = () => {
        if (!state.active) return;
        clearTimeout(_msTm);
        _msTm = setTimeout(markShapes, 200);
      };
      document.addEventListener("kaakitham:tabchange", scheduleMarkShapes);
      document.addEventListener("pointerup", scheduleMarkShapes, true);

    // Click to select + smooth GPU drag for blue shapes & images
    document.addEventListener("pointerdown", (ev) => {
      if (!state.active || ev.button !== 0) return;
      if (ev.target.closest("header, nav, button, input, select, textarea, .kkt-ppt-float-bar, .kkt-ppt-rz-handle")) return;

      const target = ev.target.closest(".kkt-v108-draggable, img.kkt-main-img-draggable");
      if (!target) {
        if (!ev.target.closest(".kkt-ppt-obj")) clearV108Sel();
        return;
      }

      clearV108Sel();
      selectedEl = target;
      target.classList.add("kkt-v108-selected", "kkt-v108-dragging");

      ev.preventDefault();
      pushUndo(target);
      global.__kktDragging = true;

      const baseX = parseFloat(target.dataset.kktTx || "0") || 0;
      const baseY = parseFloat(target.dataset.kktTy || "0") || 0;
      const startX = ev.clientX;
      const startY = ev.clientY;
      let curX = baseX;
      let curY = baseY;
      let rafId = null;

      try { target.setPointerCapture(ev.pointerId); } catch (_) {}

      const flush = () => {
        rafId = null;
        target.style.transform = `translate3d(${curX}px, ${curY}px, 0)`;
      };

      const onMove = (m) => {
        const _inner = target.closest && target.closest(".kkt-ppt-fit-inner");
        const _tf = _inner ? getComputedStyle(_inner).transform : "none";
        const _sc = (_tf && _tf !== "none") ? (new DOMMatrixReadOnly(_tf).a || 1) : 1;
        curX = Math.round(baseX + (m.clientX - startX) / _sc);
        curY = Math.round(baseY + (m.clientY - startY) / _sc);
        if (!rafId) rafId = requestAnimationFrame(flush);
      };

      const onUp = (u) => {
        if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
        target.removeEventListener("pointermove", onMove);
        target.removeEventListener("pointerup", onUp);
        target.removeEventListener("pointercancel", onUp);
        try { target.releasePointerCapture(u.pointerId); } catch (_) {}

        target.dataset.kktTx = String(curX);
        target.dataset.kktTy = String(curY);
        target.style.transform = `translate3d(${curX}px, ${curY}px, 0)`;
        target.classList.remove("kkt-v108-dragging");
        global.__kktDragging = false;
      };

      target.addEventListener("pointermove", onMove);
      target.addEventListener("pointerup", onUp);
      target.addEventListener("pointercancel", onUp);
    }, true);

    // Keyboard shortcuts: Ctrl+Z (Undo), Ctrl+Y / Ctrl+Shift+Z (Redo), Escape (Cancel/Deselect)
    document.addEventListener("keydown", (ev) => {
      if (!state.active) return;
      if (ev.target && /INPUT|TEXTAREA/.test(ev.target.tagName)) return;
      const key = (ev.key || "").toLowerCase();
      if ((ev.ctrlKey || ev.metaKey) && key === "z" && !ev.shiftKey) {
        if (doUndo()) ev.preventDefault();
      } else if ((ev.ctrlKey || ev.metaKey) && (key === "y" || (key === "z" && ev.shiftKey))) {
        if (doRedo()) ev.preventDefault();
      } else if (key === "escape") {
        clearV108Sel();
      }
    });

    // Wire the two top-header Undo / Redo curved arrow buttons
    document.addEventListener("click", (ev) => {
      if (!state.active) return;
      const btn = ev.target && ev.target.closest && ev.target.closest("button");
      if (!btn) return;
      const meta = `${btn.title || ""} ${btn.getAttribute("aria-label") || ""} ${btn.textContent || ""}`.toLowerCase();
      if (/\bundo\b/.test(meta)) {
        if (doUndo()) {
          ev.preventDefault();
          ev.stopPropagation();
        }
      } else if (/\bredo\b/.test(meta)) {
        if (doRedo()) {
          ev.preventDefault();
          ev.stopPropagation();
        }
      }
    }, true);
  }
  setTimeout(installV108ShapesAndHistory, 150);
  // === v109: Floating :: Drag handle bar for pictures in the main Slide 1 of 1 editor ===
  function installV109PictureDragHandle() {
    if (global.__kktV109HudInstalled) return;
    global.__kktV109HudInstalled = true;

    const hud = document.createElement("div");
    hud.className = "kkt-img-drag-hud";
    hud.innerHTML = `<span class="kkt-img-drag-grip" title="Drag picture">:: Drag</span><button type="button" class="kkt-img-drag-del" title="Remove picture">&times;</button>`;
    document.body.appendChild(hud);

    const grip = hud.querySelector(".kkt-img-drag-grip");
    const delBtn = hud.querySelector(".kkt-img-drag-del");
    let activeImg = null;

    function positionHud(img) {
      if (!img || !document.body.contains(img) || img.closest("#kkt-ppt-root")) {
        hud.classList.remove("kkt-hud-visible");
        activeImg = null;
        return;
      }
      const r = img.getBoundingClientRect();
      const hdr = document.querySelector("header");
      const hdrBottom = hdr ? Math.max(0, hdr.getBoundingClientRect().bottom) : 0;
      const ribbon = document.querySelector("#kth1-bar.kth1-show, #ktv-bar.ktv-open, #kts-bar.kts-open");
      const safeTop = Math.max(hdrBottom, ribbon ? ribbon.getBoundingClientRect().bottom : 0);
      if (r.width < 24 || r.height < 24 || r.bottom < safeTop + 8 || r.top > window.innerHeight || r.top - 24 < safeTop) {
        hud.classList.remove("kkt-hud-visible");
        return;
      }
      const top = Math.round(r.top - 24);
      const left = Math.max(6, Math.round(r.left));
      hud.style.top = `${top}px`;
      hud.style.left = `${left}px`;
      hud.classList.add("kkt-hud-visible");
    }

    // Show handle when hovering or clicking a picture in the main editor
    document.addEventListener("pointerover", (ev) => {
      if (global.__kktDragging) return;
      const img = ev.target && ev.target.closest && ev.target.closest("img.kkt-main-img-draggable");
      if (img && !img.closest("#kkt-ppt-root")) {
        activeImg = img;
        positionHud(img);
      }
    });

    document.addEventListener("pointerdown", (ev) => {
      if (ev.target.closest(".kkt-img-drag-hud")) return;
      const img = ev.target && ev.target.closest && ev.target.closest("img.kkt-main-img-draggable");
      if (img && !img.closest("#kkt-ppt-root")) {
        activeImg = img;
        positionHud(img);
      } else if (!ev.target.closest("img.kkt-main-img-draggable")) {
        hud.classList.remove("kkt-hud-visible");
      }
    }, true);

    window.addEventListener("scroll", () => { if (activeImg) positionHud(activeImg); }, true);
    window.addEventListener("resize", () => { if (activeImg) positionHud(activeImg); });

    // Dragging the :: Drag grip moves the picture smoothly with GPU translate3d
    grip.addEventListener("pointerdown", (ev) => {
      if (!activeImg || ev.button !== 0) return;
      ev.preventDefault();
      ev.stopPropagation();

      const img = activeImg;
      const target = img.closest("figure, .kkt-img-wrap, .kkt-slide-img-wrap") || img;
      const baseX = parseFloat(target.dataset.kktTx || "0") || 0;
      const baseY = parseFloat(target.dataset.kktTy || "0") || 0;
      const startX = ev.clientX;
      const startY = ev.clientY;
      let curX = baseX;
      let curY = baseY;
      let rafId = null;

      global.__kktDragging = true;
      img.classList.add("kkt-main-img-dragging");
      try { grip.setPointerCapture(ev.pointerId); } catch (_) {}

      const flush = () => {
        rafId = null;
        target.style.transform = `translate3d(${curX}px, ${curY}px, 0)`;
        positionHud(img);
      };

      const onMove = (m) => {
        const _inner = target.closest && target.closest(".kkt-ppt-fit-inner");
        const _tf = _inner ? getComputedStyle(_inner).transform : "none";
        const _sc = (_tf && _tf !== "none") ? (new DOMMatrixReadOnly(_tf).a || 1) : 1;
        curX = Math.round(baseX + (m.clientX - startX) / _sc);
        curY = Math.round(baseY + (m.clientY - startY) / _sc);
        if (!rafId) rafId = requestAnimationFrame(flush);
      };

      const onUp = (u) => {
        if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
        grip.removeEventListener("pointermove", onMove);
        grip.removeEventListener("pointerup", onUp);
        grip.removeEventListener("pointercancel", onUp);
        try { grip.releasePointerCapture(u.pointerId); } catch (_) {}

        target.dataset.kktTx = String(curX);
        target.dataset.kktTy = String(curY);
        target.style.transform = `translate3d(${curX}px, ${curY}px, 0)`;
        img.classList.remove("kkt-main-img-dragging");
        global.__kktDragging = false;
        positionHud(img);
      };

      grip.addEventListener("pointermove", onMove);
      grip.addEventListener("pointerup", onUp);
      grip.addEventListener("pointercancel", onUp);
    });

    // Quick delete button matching the chart's red × button
    delBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (!activeImg) return;
      const wrap = activeImg.closest("figure, .kkt-img-wrap, .kkt-slide-img-wrap") || activeImg;
      wrap.remove();
      hud.classList.remove("kkt-hud-visible");
      activeImg = null;
    });
  }
  setTimeout(installV109PictureDragHandle, 180);
  // === v110: Make blue text boxes draggable via floating :: Drag handle or border ===
  function installV110BlueTextBoxDrag() {
    if (global.__kktV110TxtDragInstalled) return;
    global.__kktV110TxtDragInstalled = true;

    const hud = document.createElement("div");
    hud.className = "kkt-txt-drag-hud";
    hud.innerHTML = `<span class="kkt-txt-drag-grip" title="Drag text box">:: Drag Text</span>`;
    document.body.appendChild(hud);
    const grip = hud.querySelector(".kkt-txt-drag-grip");
    let activeBox = null;

    function isSlideTextBox(el) {
      if (!el || el.nodeType !== 1) return false;
      if (!el.closest("#kkt-ppt-root, .kkt-ppt-slide, .doc-page.ppt-slide")) return false;
      if (el.closest("header, nav, .kkt-ppt-float-bar, .kkt-ppt-thumb, .kkt-img-drag-hud, .kkt-txt-drag-hud, button, select")) return false;
      const r = el.getBoundingClientRect();
      if (r.width < 30 || r.height < 18 || r.width > 900 || r.height > 480) return false;
      if (el.tagName === "IMG" || el.querySelector("img, video, svg")) return false;
      if (el.isContentEditable || el.getAttribute("contenteditable") === "true" || el.tagName === "TEXTAREA") return true;
      const cs = getComputedStyle(el);
      const hasBlueBorder = /rgb\(\s*(?:0|2|14|37|56|59|96),\s*(?:[6-9]\d|1\d\d|2\d\d),\s*(?:1[8-9]\d|2\d\d)\s*\)/.test(cs.borderColor)
        || /rgb\(\s*(?:0|2|14|37|56|59|96),\s*(?:[6-9]\d|1\d\d|2\d\d),\s*(?:1[8-9]\d|2\d\d)\s*\)/.test(cs.outlineColor);
      const hasBlueBg = /rgb\(\s*(?:0|2|14|29|37|56|59|14),\s*(?:[6-9]\d|1\d\d|2\d\d),\s*(?:1[5-9]\d|2\d\d)\s*\)/.test(cs.backgroundColor);
      return (hasBlueBorder || hasBlueBg) && (el.textContent || "").trim().length > 0;
    }

    let hudHideTimer = null;
    function hideHud() {
      clearTimeout(hudHideTimer);
      hudHideTimer = null;
      hud.classList.remove("kkt-hud-visible");
      activeBox = null;
    }
    function scheduleHideHud(delay = 220) {
      clearTimeout(hudHideTimer);
      hudHideTimer = setTimeout(() => {
        if (!global.__kktDragging) hideHud();
      }, delay);
    }
    function positionHud(box) {
      if (!box || !document.body.contains(box)) {
        hideHud();
        return;
      }
      const r = box.getBoundingClientRect();
      const hdr = document.querySelector("header");
      const hdrBottom = hdr ? Math.max(0, hdr.getBoundingClientRect().bottom) : 0;
      const ribbon = document.querySelector("#kth1-bar.kth1-show, #ktv-bar.ktv-open, #kts-bar.kts-open");
      const safeTop = Math.max(hdrBottom, ribbon ? ribbon.getBoundingClientRect().bottom : 0);
      if (r.width === 0 || r.height === 0 || r.bottom < safeTop + 8 || r.top > window.innerHeight || r.top - 24 < safeTop) {
        hideHud();
        return;
      }
      clearTimeout(hudHideTimer);
      hud.style.top = `${Math.round(r.top - 24)}px`;
      hud.style.left = `${Math.max(6, Math.round(r.left))}px`;
      hud.classList.add("kkt-hud-visible");
    }

    hud.addEventListener("pointerenter", () => clearTimeout(hudHideTimer));
    hud.addEventListener("pointerleave", () => { if (!global.__kktDragging) scheduleHideHud(180); });

    document.addEventListener("pointerover", (ev) => {
      if (ev.pointerType === "touch" || global.__kktDragging) return;
      if (ev.target && ev.target.closest && ev.target.closest(".kkt-txt-drag-hud")) {
        clearTimeout(hudHideTimer);
        return;
      }
      const candidate = ev.target && ev.target.closest && ev.target.closest("[contenteditable='true'], textarea, div, p, span");
      if (candidate && isSlideTextBox(candidate)) {
        activeBox = candidate;
        positionHud(candidate);
      }
    }, { passive: true });

    document.addEventListener("pointerout", (ev) => {
      if (!activeBox || global.__kktDragging) return;
      const rel = ev.relatedTarget;
      if (rel && (activeBox.contains(rel) || (rel.closest && rel.closest(".kkt-txt-drag-hud")))) return;
      if (ev.target === activeBox || activeBox.contains(ev.target)) {
        scheduleHideHud(220);
      }
    }, { passive: true });

    document.addEventListener("pointerdown", (ev) => {
      if (ev.target && ev.target.closest && ev.target.closest(".kkt-txt-drag-hud")) {
        clearTimeout(hudHideTimer);
        return;
      }
      const candidate = ev.target && ev.target.closest && ev.target.closest("[contenteditable='true'], textarea, div, p, span");
      if (candidate && isSlideTextBox(candidate)) {
        activeBox = candidate;
        positionHud(candidate);
      } else {
        hideHud();
      }
    }, true);

    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && hud.classList.contains("kkt-hud-visible")) hideHud();
    });

    window.addEventListener("scroll", () => { if (activeBox && hud.classList.contains("kkt-hud-visible")) positionHud(activeBox); }, true);
    window.addEventListener("resize", () => { if (activeBox && hud.classList.contains("kkt-hud-visible")) positionHud(activeBox); });

    // Smooth GPU translate3d drag from the :: Drag Text grip bar
    grip.addEventListener("pointerdown", (ev) => {
      if (!activeBox || ev.button !== 0) return;
      ev.preventDefault();
      ev.stopPropagation();

      const box = activeBox;
      const baseX = parseFloat(box.dataset.kktTx || "0") || 0;
      const baseY = parseFloat(box.dataset.kktTy || "0") || 0;
      const startX = ev.clientX;
      const startY = ev.clientY;
      let curX = baseX;
      let curY = baseY;
      let rafId = null;

      global.__kktDragging = true;
      box.classList.add("kkt-v110-txt-dragging");
      try { grip.setPointerCapture(ev.pointerId); } catch (_) {}

      const flush = () => {
        rafId = null;
        box.style.transform = `translate3d(${curX}px, ${curY}px, 0)`;
        positionHud(box);
      };

      const onMove = (m) => {
        const _inner = box.closest && box.closest(".kkt-ppt-fit-inner");
        const _tf = _inner ? getComputedStyle(_inner).transform : "none";
        const _sc = (_tf && _tf !== "none") ? (new DOMMatrixReadOnly(_tf).a || 1) : 1;
        curX = Math.round(baseX + (m.clientX - startX) / _sc);
        curY = Math.round(baseY + (m.clientY - startY) / _sc);
        if (!rafId) rafId = requestAnimationFrame(flush);
      };

      const onUp = (u) => {
        if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
        grip.removeEventListener("pointermove", onMove);
        grip.removeEventListener("pointerup", onUp);
        grip.removeEventListener("pointercancel", onUp);
        try { grip.releasePointerCapture(u.pointerId); } catch (_) {}

        box.dataset.kktTx = String(curX);
        box.dataset.kktTy = String(curY);
        box.style.transform = `translate3d(${curX}px, ${curY}px, 0)`;
        box.classList.remove("kkt-v110-txt-dragging");
        global.__kktDragging = false;
        positionHud(box);
      };

      grip.addEventListener("pointermove", onMove);
      grip.addEventListener("pointerup", onUp);
      grip.addEventListener("pointercancel", onUp);
    });
  }
  setTimeout(installV110BlueTextBoxDrag, 200);
  // === v111: PowerPoint-style Arrow-Key Nudge & Delete Key for Selected Objects ===
  function installV111PowerPointParity() {
    if (global.__kktV111ParityInstalled) return;
    global.__kktV111ParityInstalled = true;

    document.addEventListener("keydown", (ev) => {
      if (!state.active) return;
      if (!ev.target || /INPUT|TEXTAREA/.test(ev.target.tagName) || ev.target.isContentEditable) return;
      const sel = document.querySelector(".kkt-v108-selected, #kkt-ppt-root .kkt-ppt-obj.kkt-ppt-obj-sel");
      if (!sel) return;

      const step = ev.shiftKey ? 10 : 1;
      const key = ev.key;

      if (key === "ArrowLeft" || key === "ArrowRight" || key === "ArrowUp" || key === "ArrowDown") {
        ev.preventDefault();
        const curX = parseFloat(sel.dataset.kktTx || "0") || 0;
        const curY = parseFloat(sel.dataset.kktTy || "0") || 0;
        let nextX = curX, nextY = curY;
        if (key === "ArrowLeft") nextX -= step;
        if (key === "ArrowRight") nextX += step;
        if (key === "ArrowUp") nextY -= step;
        if (key === "ArrowDown") nextY += step;
        sel.dataset.kktTx = String(nextX);
        sel.dataset.kktTy = String(nextY);
        sel.style.transform = `translate3d(${nextX}px, ${nextY}px, 0)`;
        if (typeof positionFloatBar === "function") requestAnimationFrame(positionFloatBar);
      } else if (key === "Delete" || key === "Backspace") {
        if (sel.classList.contains("kkt-ppt-obj") || sel.classList.contains("kkt-main-img-draggable")) {
          ev.preventDefault();
          const wrap = sel.closest("figure, .kkt-img-wrap, .kkt-slide-img-wrap") || sel;
          wrap.remove();
          document.querySelectorAll(".kkt-img-drag-hud, .kkt-txt-drag-hud").forEach((h) => h.classList.remove("kkt-hud-visible"));
          if (typeof showToast === "function") showToast("Deleted selected item");
        }
      }
    });
  }
  setTimeout(installV111PowerPointParity, 200);
  // === v112: PowerPoint-style Duplicate (Ctrl+D) & Layer Order (Ctrl+] / Ctrl+[) ===
  function installV112DuplicateAndLayerOrder() {
    if (global.__kktV112Installed) return;
    global.__kktV112Installed = true;

    document.addEventListener("keydown", (ev) => {
      if (!state.active) return;
      if (!ev.target || /INPUT|TEXTAREA/.test(ev.target.tagName) || ev.target.isContentEditable) return;
      if (!(ev.ctrlKey || ev.metaKey)) return;

      const sel = document.querySelector(".kkt-v108-selected, #kkt-ppt-root .kkt-ppt-obj.kkt-ppt-obj-sel");
      if (!sel) return;

      const key = (ev.key || "").toLowerCase();

      // Ctrl+D: Duplicate selected object offset by +24px, +24px
      if (key === "d") {
        ev.preventDefault();
        const clone = sel.cloneNode(true);
        const curX = (parseFloat(sel.dataset.kktTx || "0") || 0) + 24;
        const curY = (parseFloat(sel.dataset.kktTy || "0") || 0) + 24;
        clone.dataset.kktTx = String(curX);
        clone.dataset.kktTy = String(curY);
        clone.style.transform = `translate3d(${curX}px, ${curY}px, 0)`;
        delete clone.dataset.kktHandlesV102;
        if (sel.parentElement) sel.parentElement.appendChild(clone);
        sel.classList.remove("kkt-v108-selected", "kkt-ppt-obj-sel");
        if (typeof showToast === "function") showToast("Duplicated object");
      }

      // Ctrl+]: Bring Forward
      if (ev.key === "]") {
        ev.preventDefault();
        const z = parseInt(getComputedStyle(sel).zIndex, 10) || 10;
        sel.style.zIndex = String(Math.min(9990, z + 5));
        if (typeof showToast === "function") showToast("Brought forward");
      }

      // Ctrl+[: Send Backward
      if (ev.key === "[") {
        ev.preventDefault();
        const z = parseInt(getComputedStyle(sel).zIndex, 10) || 10;
        sel.style.zIndex = String(Math.max(1, z - 5));
        if (typeof showToast === "function") showToast("Sent backward");
      }
    });
  }
  setTimeout(installV112DuplicateAndLayerOrder, 220);
  global.KaakithamPptWorkspace = {
    openPptxInWorkspace,
    reShowWorkspace,
    closeWorkspace,
    addBlankSlide,
    duplicateActiveSlide,
    deleteActiveSlide,
    moveSlide,
    savePptx,
    printExact,
    startPresent,
    setViewMode,
    setSlideLayout,
    selectSlide,
    toggleZen,
    addShape,
    rasterMergeShapes,
    selectAllShapes,
    addTextBox,
    addTableObj,
    runToolAudit,
    isActive: () => state.active
  };
  if (global.KaakithamCore && global.KaakithamCore.bridges && typeof global.KaakithamCore.bridges.registerWorkspace === "function") {
    global.KaakithamCore.bridges.registerWorkspace("ppt-workspace", global.KaakithamPptWorkspace);
  }
})(window);