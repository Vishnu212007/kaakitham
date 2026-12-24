/**
 * Kaakitham Studio — Editable Exact Word Workspace (v6)
 */
(function (global) {
  const TWIP_PER_PX = 15;
  const EMU_PER_PX = 9525;
  const CM_PER_PX = 2.54 / 96;
  const PX_PER_CM = 96 / 2.54;
  const REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  const XML_NS = "http://www.w3.org/XML/1998/namespace";

  const MIME_BY_EXT = {
    png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg",
    gif: "image/gif", webp: "image/webp", svg: "image/svg+xml",
    bmp: "image/bmp", tif: "image/tiff", tiff: "image/tiff"
  };

  const HIGHLIGHT_MAP = {
    yellow: "#FFFF00", green: "#00FF00", cyan: "#00FFFF", magenta: "#FF00FF",
    blue: "#0000FF", red: "#FF0000", darkBlue: "#000080", darkCyan: "#008080",
    darkGreen: "#008000", darkMagenta: "#800080", darkRed: "#800000",
    darkYellow: "#808000", darkGray: "#808080", lightGray: "#C0C0C0", black: "#000000"
  };

  const THEME_COLOR_ALIASES = {
    dark1: "dk1", text1: "dk1", light1: "lt1", background1: "lt1",
    dark2: "dk2", text2: "dk2", light2: "lt2", background2: "lt2",
    hyperlink: "hlink", followedHyperlink: "folHlink"
  };

  const RIBBON_TAB_RE = /^(Home|Insert|Layout|Review|View|PDF Studio)$/i;

  const domParser = new DOMParser();
  const xmlSer = new XMLSerializer();
  let _measureCtx = null;

  const ln = (el) => (el && (el.localName || el.nodeName.split(":").pop())) || "";
  const child = (el, name) => {
    if (!el) return null;
    for (let i = 0; i < el.children.length; i++) {
      if (ln(el.children[i]) === name) return el.children[i];
    }
    return null;
  };
  const children = (el, name) => {
    if (!el) return [];
    const out = [];
    for (let i = 0; i < el.children.length; i++) {
      if (ln(el.children[i]) === name) out.push(el.children[i]);
    }
    return out;
  };
  const wAttr = (el, name) => {
    if (!el) return null;
    const v = el.getAttributeNS(W_NS, name);
    if (v !== null && v !== "") return v;
    const p = el.getAttribute("w:" + name);
    if (p !== null && p !== "") return p;
    return el.getAttribute(name);
  };
  const numAttr = (el, name, fallback = 0) => {
    const raw = wAttr(el, name);
    if (raw === null || raw === "") return fallback;
    const v = Number(raw);
    return Number.isFinite(v) ? v : fallback;
  };
  const getRelAttr = (el, name) =>
    el ? (el.getAttributeNS(REL_NS, name) || el.getAttribute("r:" + name) || el.getAttribute(name) || "") : "";
  const boolVal = (el) => {
    if (!el) return undefined;
    const v = wAttr(el, "val");
    if (v === null || v === "") return true;
    return v !== "0" && v !== "false" && v !== "off" && v !== "none";
  };
  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&" + "amp;")
      .replace(/</g, "&" + "lt;")
      .replace(/>/g, "&" + "gt;")
      .replace(/"/g, "&" + "quot;");

  function rgbCssToHex(col) {
    if (!col) return null;
    const mHex = String(col).trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (mHex) {
      const h = mHex[1];
      return (h.length === 3 ? h.split("").map((c) => c + c).join("") : h).toUpperCase();
    }
    const mRgb = String(col).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
    if (!mRgb) return null;
    return [mRgb[1], mRgb[2], mRgb[3]]
      .map((v) => Math.max(0, Math.min(255, Number(v))).toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();
  }

  function showToast(msg, ms = 2000) {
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
    scroll: null,
    pagesWrap: null,
    outlineList: null,
    barTitle: null,
    barMeta: null,
    btnPage: null,
    btnFit: null,
    btn100: null,
    btnZen: null,
    fontSelect: null,
    fontSizeSelect: null,
    btnAlignL: null,
    btnAlignC: null,
    btnAlignR: null,
    btnJustify: null,
    host: null,
    docked: false,
    hiddenNodes: [],
    hostOrigClass: false,
    hostObserver: null,
    resizeObserver: null,
    resizeRaf: 0,
    scrollRaf: 0,
    lastScrollW: 0,
    lastScrollH: 0,
    fileName: "document.docx",
    rawBuffer: null,
    zip: null,
    docPath: "word/document.xml",
    xmlDocs: new Map(),
    paraMap: new Map(),
    editedParts: new Set(),
    pages: [],
    useSavedBreaks: true,
    zoomMode: "fit",
    zoomVal: 1,
    currentScale: 1,
    currentPageIdx: 0,
    cachedWordCount: 0,
    showRuler: true,
    outlineOpen: false,
    zenMode: false,
    hideAnnots: false,
    hfEditSlot: null,
    repaginating: false,
    repagTimer: null,
    metaTimer: null,
    isComposing: false,
    pidSeq: 0,
    lastRange: null,
    // O(1) cached host controls (queried once on mount, never per frame)
    hostCache: {
      pageEls: [],
      wordEls: [],
      zoomSliders: [],
      zoomLabels: [],
      zoomSelects: [],
      sidebarBadge: null,
      sidebarBadgeOrig: ""
    },
    blobUrls: [],
    cleanupFns: []
  };

  async function loadXmlDoc(zip, path, cacheMap) {
    const clean = path.replace(/^\/+/, "");
    if (cacheMap && cacheMap.has(clean)) return cacheMap.get(clean);
    const f = zip.file(clean);
    if (!f) return null;
    const txt = await f.async("text");
    const doc = domParser.parseFromString(txt, "application/xml");
    if (doc.querySelector("parsererror")) return null;
    if (cacheMap) cacheMap.set(clean, doc);
    return doc;
  }

  function resolvePartPath(basePart, target) {
    if (!target) return "";
    if (target.startsWith("/")) return target.slice(1);
    const parts = basePart.split("/");
    parts.pop();
    for (const seg of target.split("/")) {
      if (seg === "..") parts.pop();
      else if (seg && seg !== ".") parts.push(seg);
    }
    return parts.join("/");
  }

  async function readRels(zip, partPath) {
    const idx = partPath.lastIndexOf("/");
    const dir = idx >= 0 ? partPath.slice(0, idx) : "";
    const file = idx >= 0 ? partPath.slice(idx + 1) : partPath;
    const relPath = (dir ? dir + "/" : "") + "_rels/" + file + ".rels";
    const doc = await loadXmlDoc(zip, relPath, null);
    const map = {};
    if (!doc || !doc.documentElement) return map;
    for (const rel of children(doc.documentElement, "Relationship")) {
      const id = rel.getAttribute("Id");
      const mode = rel.getAttribute("TargetMode");
      const target = rel.getAttribute("Target") || "";
      map[id] = {
        id,
        type: rel.getAttribute("Type") || "",
        target: mode === "External" ? target : resolvePartPath(partPath, target),
        external: mode === "External"
      };
    }
    return map;
  }

  async function getMediaUrl(zip, target, blobCache) {
    if (!target) return "";
    if (blobCache[target]) return blobCache[target];
    const f = zip.file(target);
    if (!f) return "";
    const bytes = await f.async("uint8array");
    const ext = target.split(".").pop().toLowerCase();
    const url = URL.createObjectURL(new Blob([bytes], { type: MIME_BY_EXT[ext] || "application/octet-stream" }));
    blobCache[target] = url;
    state.blobUrls.push(url);
    return url;
  }

  async function loadTheme(zip) {
    const theme = {
      colors: {
        dk1: "#000000", lt1: "#FFFFFF", dk2: "#1F497D", lt2: "#EEECE1",
        accent1: "#4F81BD", accent2: "#C0504D", accent3: "#9BBB59",
        accent4: "#8064A2", accent5: "#4BACC6", accent6: "#F79646",
        hlink: "#0000FF", folHlink: "#800080"
      },
      majorFont: "Calibri",
      minorFont: "Times New Roman"
    };
    const doc = await loadXmlDoc(zip, "word/theme/theme1.xml", null);
    if (!doc || !doc.documentElement) return theme;
    const elements = child(doc.documentElement, "themeElements");
    const clrScheme = child(elements, "clrScheme");
    if (clrScheme) {
      for (const node of clrScheme.children) {
        const srgb = child(node, "srgbClr");
        const sys = child(node, "sysClr");
        const val = srgb?.getAttribute("val") || sys?.getAttribute("lastClr");
        if (val) theme.colors[ln(node)] = "#" + val;
      }
    }
    const fontScheme = child(elements, "fontScheme");
    const maj = child(child(fontScheme, "majorFont"), "latin")?.getAttribute("typeface");
    const min = child(child(fontScheme, "minorFont"), "latin")?.getAttribute("typeface");
    if (maj) theme.majorFont = maj;
    if (min) theme.minorFont = min;
    return theme;
  }

  function normColor(val) {
    if (!val || val === "auto" || val === "none") return null;
    const clean = val.replace("#", "").trim();
    if (/^[0-9a-f]{6}$/i.test(clean) || /^[0-9a-f]{3}$/i.test(clean)) return "#" + clean;
    return null;
  }

  function resolveThemeColor(themeColorAttr, theme) {
    if (!themeColorAttr || !theme) return null;
    const key = THEME_COLOR_ALIASES[themeColorAttr] || themeColorAttr;
    return theme.colors[key] || null;
  }

  function cssBorder(bEl, theme) {
    if (!bEl) return null;
    const val = wAttr(bEl, "val") || "";
    if (!val || val === "none" || val === "nil") return "none";
    const szEighths = numAttr(bEl, "sz", 4);
    const px = Math.max(0.5, (szEighths / 8) * (96 / 72));
    const col = normColor(wAttr(bEl, "color")) || resolveThemeColor(wAttr(bEl, "themeColor"), theme) || "#000000";
    const style = val === "dashed" ? "dashed" : val === "dotted" ? "dotted" : val === "double" ? "double" : "solid";
    return `${px.toFixed(2)}px ${style} ${col}`;
  }

  function primaryFontName(fam) {
    return String(fam || "").split(",")[0].replace(/['"]/g, "").trim();
  }

  function fontStack(fam) {
    const clean = primaryFontName(fam);
    if (!clean || clean.toLowerCase() === "auto") return '"Times New Roman", Times, serif';
    const low = clean.toLowerCase();
    if (low.includes("courier") || low.includes("mono") || low.includes("consolas")) {
      return `"${clean}", "Courier New", monospace`;
    }
    if (low.includes("calibri") || low.includes("aptos") || low.includes("segoe") || low.includes("arial") || low.includes("inter") || low.includes("verdana") || low.includes("tahoma") || low.includes("trebuchet") || low.includes("jakarta")) {
      return low === "calibri" ? '"Calibri", "Segoe UI", Arial, sans-serif' : `"${clean}", "Calibri", "Segoe UI", Arial, sans-serif`;
    }
    return low === "times new roman" ? '"Times New Roman", Times, serif' : `"${clean}", "Times New Roman", Times, serif`;
  }

  function measureTextPt(text, rPr) {
    if (!text) return 0;
    try {
      if (!_measureCtx) _measureCtx = document.createElement("canvas").getContext("2d");
      if (!_measureCtx) return text.length * ((rPr.fontSizePt || 12) * 0.48);
      const px = (rPr.fontSizePt || 12) * (96 / 72);
      _measureCtx.font = `${rPr.italic ? "italic" : "normal"} ${rPr.bold ? "700" : "400"} ${px.toFixed(2)}px ${fontStack(rPr.fontFamily)}`;
      const extra = rPr.letterSpacingPt ? text.length * rPr.letterSpacingPt : 0;
      return _measureCtx.measureText(text).width * (72 / 96) + extra;
    } catch (_) {
      return text.length * ((rPr.fontSizePt || 12) * 0.48);
    }
  }

  function mergeTabs(baseTabs, ovrTabs) {
    if (!baseTabs && !ovrTabs) return [];
    const byPos = new Map();
    for (const src of [baseTabs, ovrTabs]) {
      if (!Array.isArray(src)) continue;
      for (const tb of src) {
        const key = Math.round(tb.posPt);
        if (tb.val === "clear") byPos.delete(key);
        else byPos.set(key, tb);
      }
    }
    return Array.from(byPos.values()).sort((a, b) => a.posPt - b.posPt);
  }

  function compileSegItems(segItems, pPr, contentWidthPt, defaultTabPt = 36) {
    const tabs = Array.isArray(pPr.tabs) ? pPr.tabs.slice().sort((a, b) => a.posPt - b.posPt) : [];
    const stepPt = (defaultTabPt && defaultTabPt > 4) ? defaultTabPt : 36;
    const isCentered = pPr.align === "center";
    const startIndent = (pPr.indLeftPt || 0) + (pPr.firstLinePt || 0) - (pPr.hangingPt || 0);
    let cursorPt = startIndent;
    let out = "";

    // Trim trailing whitespace runs right before <br> or end of centered paragraphs (matches Word centering)
    if (isCentered && segItems.length) {
      for (let i = segItems.length - 1; i >= 0; i--) {
        const atLineEnd = (i === segItems.length - 1) || (segItems[i + 1] && segItems[i + 1].kind === "br");
        if (!atLineEnd) continue;
        let j = i;
        while (j >= 0 && segItems[j].kind === "html" && segItems[j].isText) {
          const trimmedHtml = segItems[j].html.replace(/(\s+)(<\/span>)$/, "$2");
          if (trimmedHtml !== segItems[j].html) {
            segItems[j].html = trimmedHtml;
            if (!/>[^<\s]/.test(trimmedHtml)) { segItems[j].html = ""; segItems[j].wPt = 0; j--; continue; }
          }
          break;
        }
      }
    }

    for (let i = 0; i < segItems.length; i++) {
      const it = segItems[i];
      if (it.kind === "br") {
        out += "<br>";
        cursorPt = pPr.indLeftPt || 0;
        continue;
      }
      if (it.kind === "html") {
        out += it.html;
        cursorPt += it.wPt || 0;
        continue;
      }
      if (it.kind === "tab") {
        let stop = tabs.find((tb) => tb.val !== "clear" && tb.posPt > cursorPt + 1);
        if (!stop) {
          const nextDefault = (Math.floor(cursorPt / stepPt) + 1) * stepPt;
          stop = { posPt: nextDefault, val: "left", leader: "none" };
        }
        let followW = 0;
        if (stop.val === "right" || stop.val === "center") {
          for (let j = i + 1; j < segItems.length; j++) {
            if (segItems[j].kind !== "html") break;
            followW += segItems[j].wPt || 0;
          }
        }
        let targetX = stop.posPt;
        if (stop.val === "center") targetX = stop.posPt - followW / 2;
        else if (stop.val === "right") targetX = stop.posPt - followW;

        const maxGap = Math.max(6, contentWidthPt - cursorPt);
        const gapPt = Math.min(maxGap, Math.max(4, targetX - cursorPt));
        const leaderCss =
          stop.leader === "dot" ? "border-bottom:1px dotted currentColor;height:0.85em;" :
          stop.leader === "underscore" ? "border-bottom:1px solid currentColor;height:0.85em;" :
          stop.leader === "hyphen" ? "border-bottom:1px dashed currentColor;height:0.85em;" : "";
        out += `<span class="kkt-docx-tab" data-kkt-tab="1" style="display:inline-block;width:${gapPt.toFixed(2)}pt;vertical-align:baseline;${leaderCss}">\u00a0</span>`;
        cursorPt += gapPt;
      }
    }
    return out;
  }

  function parseRPr(rPrEl, theme) {
    const out = {};
    if (!rPrEl) return out;
    const rf = child(rPrEl, "rFonts");
    if (rf) {
      let fam = wAttr(rf, "ascii") || wAttr(rf, "hAnsi") || wAttr(rf, "cs");
      if (!fam) {
        const th = wAttr(rf, "asciiTheme") || wAttr(rf, "hAnsiTheme") || wAttr(rf, "cstheme") || "";
        if (th.startsWith("major")) fam = theme?.majorFont;
        else if (th.startsWith("minor")) fam = theme?.minorFont;
      }
      if (fam) out.fontFamily = fam;
    }
    const sz = child(rPrEl, "sz") || child(rPrEl, "szCs");
    if (sz) {
      const v = numAttr(sz, "val", NaN);
      if (Number.isFinite(v) && v > 0) out.fontSizePt = v / 2;
    }
    const sp = child(rPrEl, "spacing");
    if (sp) {
      const sv = wAttr(sp, "val");
      if (sv !== null && sv !== "") out.letterSpacingPt = Number(sv) / 20;
    }
    if (child(rPrEl, "b")) out.bold = boolVal(child(rPrEl, "b"));
    if (child(rPrEl, "i")) out.italic = boolVal(child(rPrEl, "i"));
    const u = child(rPrEl, "u");
    if (u) {
      const rawUv = wAttr(u, "val");
      const uv = (rawUv === null || rawUv === "") ? "single" : rawUv;
      out.underline = uv !== "none";
      if (out.underline) {
        out.underlineStyle = uv === "double" ? "double" : (uv.includes("dash") ? "dashed" : uv.includes("dot") ? "dotted" : uv === "wave" ? "wavy" : "solid");
        const uc = normColor(wAttr(u, "color")) || resolveThemeColor(wAttr(u, "themeColor"), theme);
        if (uc) out.underlineColor = uc;
      }
    }
    if (child(rPrEl, "strike")) out.strike = boolVal(child(rPrEl, "strike"));
    const col = child(rPrEl, "color");
    if (col) {
      const c = wAttr(col, "val");
      out.color = c === "auto" ? "#000000" : (normColor(c) || resolveThemeColor(wAttr(col, "themeColor"), theme));
    }
    const hl = child(rPrEl, "highlight");
    if (hl) {
      const h = wAttr(hl, "val");
      if (HIGHLIGHT_MAP[h]) out.bg = HIGHLIGHT_MAP[h];
    }
    const shd = child(rPrEl, "shd");
    if (shd && !out.bg) {
      const fill = normColor(wAttr(shd, "fill")) || resolveThemeColor(wAttr(shd, "themeFill"), theme);
      if (fill) out.bg = fill;
    }
    if (child(rPrEl, "caps")) out.caps = boolVal(child(rPrEl, "caps"));
    if (child(rPrEl, "smallCaps")) out.smallCaps = boolVal(child(rPrEl, "smallCaps"));
    const va = child(rPrEl, "vertAlign");
    if (va) out.vertAlign = wAttr(va, "val");
    return out;
  }

  function parsePPr(pPrEl, theme) {
    const out = {};
    if (!pPrEl) return out;
    const pStyle = child(pPrEl, "pStyle");
    if (pStyle) out.styleId = wAttr(pStyle, "val");
    const jc = child(pPrEl, "jc");
    if (jc) {
      const v = wAttr(jc, "val");
      out.align = (v === "both" || v === "distribute") ? "justify" : v === "start" ? "left" : v === "end" ? "right" : v;
    }
    const sp = child(pPrEl, "spacing");
    if (sp) {
      const before = wAttr(sp, "before");
      const after = wAttr(sp, "after");
      const beforeLines = wAttr(sp, "beforeLines");
      const afterLines = wAttr(sp, "afterLines");
      const line = wAttr(sp, "line");
      const lineRule = wAttr(sp, "lineRule") || "auto";
      if (before !== null && before !== "") out.spaceBeforePt = Number(before) / 20;
      else if (beforeLines !== null && beforeLines !== "") out.spaceBeforePt = (Number(beforeLines) / 100) * 12;
      else if (wAttr(sp, "beforeAutospacing") === "1") out.spaceBeforePt = 12;
      if (after !== null && after !== "") out.spaceAfterPt = Number(after) / 20;
      else if (afterLines !== null && afterLines !== "") out.spaceAfterPt = (Number(afterLines) / 100) * 12;
      else if (wAttr(sp, "afterAutospacing") === "1") out.spaceAfterPt = 12;
      if (line !== null && line !== "") {
        out.lineVal = Number(line);
        out.lineRule = lineRule;
      }
    }
    const ind = child(pPrEl, "ind");
    if (ind) {
      const left = wAttr(ind, "left") ?? wAttr(ind, "start");
      const right = wAttr(ind, "right") ?? wAttr(ind, "end");
      const fl = wAttr(ind, "firstLine");
      const hg = wAttr(ind, "hanging");
      if (left !== null && left !== "") out.indLeftPt = Number(left) / 20;
      if (right !== null && right !== "") out.indRightPt = Number(right) / 20;
      if (fl !== null && fl !== "") out.firstLinePt = Number(fl) / 20;
      if (hg !== null && hg !== "") out.hangingPt = Number(hg) / 20;
    }
    const tabsEl = child(pPrEl, "tabs");
    if (tabsEl) {
      out.tabs = children(tabsEl, "tab").map((tb) => ({
        val: wAttr(tb, "val") || "left",
        posPt: numAttr(tb, "pos", 0) / 20,
        leader: wAttr(tb, "leader") || "none"
      }));
    }
    if (child(pPrEl, "pageBreakBefore")) out.pageBreakBefore = boolVal(child(pPrEl, "pageBreakBefore"));
    const numPr = child(pPrEl, "numPr");
    if (numPr) {
      out.numId = numAttr(child(numPr, "numId"), "val", 0);
      out.ilvl = numAttr(child(numPr, "ilvl"), "val", 0);
    }
    const pBdr = child(pPrEl, "pBdr");
    if (pBdr) {
      out.bdrTop = cssBorder(child(pBdr, "top"), theme);
      out.bdrBottom = cssBorder(child(pBdr, "bottom"), theme);
      out.bdrLeft = cssBorder(child(pBdr, "left") || child(pBdr, "start"), theme);
      out.bdrRight = cssBorder(child(pBdr, "right") || child(pBdr, "end"), theme);
    }
    const shd = child(pPrEl, "shd");
    if (shd) {
      const fill = normColor(wAttr(shd, "fill")) || resolveThemeColor(wAttr(shd, "themeFill"), theme);
      if (fill) out.bg = fill;
    }
    const pRPr = child(pPrEl, "rPr");
    if (pRPr) out.pRPr = parseRPr(pRPr, theme);
    return out;
  }

  async function loadStyles(zip, theme) {
    const doc = await loadXmlDoc(zip, "word/styles.xml", null);
    const result = {
      docRPr: {}, docPPr: {}, byId: {},
      defaultParaId: null, defaultCharId: null, defaultTblId: null
    };
    if (!doc || !doc.documentElement) return result;
    const stylesEl = doc.documentElement;
    const dd = child(stylesEl, "docDefaults");
    if (dd) {
      result.docRPr = parseRPr(child(child(dd, "rPrDefault"), "rPr"), theme);
      result.docPPr = parsePPr(child(child(dd, "pPrDefault"), "pPr"), theme);
    }
    for (const st of children(stylesEl, "style")) {
      const id = wAttr(st, "styleId");
      if (!id) continue;
      const type = wAttr(st, "type") || "paragraph";
      const isDef = wAttr(st, "default") === "1";
      if (isDef && type === "paragraph") result.defaultParaId = id;
      if (isDef && type === "character") result.defaultCharId = id;
      if (isDef && type === "table") result.defaultTblId = id;
      result.byId[id] = {
        id, type,
        basedOn: wAttr(child(st, "basedOn"), "val") || null,
        pPr: parsePPr(child(st, "pPr"), theme),
        rPr: parseRPr(child(st, "rPr"), theme),
        tblPr: child(st, "tblPr"),
        tcPr: child(st, "tcPr")
      };
    }
    return result;
  }

  function resolveStyleChain(styles, styleId, propKey) {
    const chain = [];
    const seen = new Set();
    let cur = styleId;
    while (cur && styles.byId[cur] && !seen.has(cur)) {
      seen.add(cur);
      chain.unshift(styles.byId[cur][propKey] || {});
      cur = styles.byId[cur].basedOn;
    }
    const merged = {};
    for (const item of chain) {
      for (const k of Object.keys(item)) {
        if (k === "tabs") merged.tabs = mergeTabs(merged.tabs, item.tabs);
        else if (item[k] !== undefined && item[k] !== null) merged[k] = item[k];
      }
    }
    return merged;
  }

  function mergeDefined(...objs) {
    const out = {};
    for (const o of objs) {
      if (!o) continue;
      for (const k of Object.keys(o)) {
        if (k === "tabs") out.tabs = mergeTabs(out.tabs, o.tabs);
        else if (o[k] !== undefined && o[k] !== null) out[k] = o[k];
      }
    }
    return out;
  }

  async function loadNumbering(zip, theme) {
    const map = { abstract: {}, nums: {} };
    const doc = await loadXmlDoc(zip, "word/numbering.xml", null);
    if (!doc || !doc.documentElement) return map;
    for (const ab of children(doc.documentElement, "abstractNum")) {
      const id = wAttr(ab, "abstractNumId");
      const lvls = {};
      for (const lv of children(ab, "lvl")) {
        const ilvl = numAttr(lv, "ilvl", 0);
        lvls[ilvl] = {
          numFmt: wAttr(child(lv, "numFmt"), "val") || "decimal",
          lvlText: wAttr(child(lv, "lvlText"), "val") || "\u2022",
          start: numAttr(lv, "start", 1),
          pPr: parsePPr(child(lv, "pPr"), theme)
        };
      }
      map.abstract[id] = lvls;
    }
    for (const num of children(doc.documentElement, "num")) {
      const id = wAttr(num, "numId");
      const abId = wAttr(child(num, "abstractNumId"), "val");
      if (id && abId) map.nums[id] = abId;
    }
    return map;
  }

  function toRoman(n) {
    const pairs = [[1000,"M"],[900,"CM"],[500,"D"],[400,"CD"],[100,"C"],[90,"XC"],[50,"L"],[40,"XL"],[10,"X"],[9,"IX"],[5,"V"],[4,"IV"],[1,"I"]];
    let out = "", v = Math.max(1, n);
    for (const [k, s] of pairs) while (v >= k) { out += s; v -= k; }
    return out;
  }

  function formatMarker(numCtx, numId, ilvl) {
    const abId = numCtx.defs.nums[String(numId)];
    const lvlDef = abId && numCtx.defs.abstract[abId] && numCtx.defs.abstract[abId][ilvl];
    if (!lvlDef) return "\u2022 ";
    if (lvlDef.numFmt === "bullet") {
      const t = lvlDef.lvlText || "\u2022";
      return (t.length === 1 && t.charCodeAt(0) > 60000 ? "\u2022" : t) + " ";
    }
    const key = `${numId}:${ilvl}`;
    const cur = (numCtx.counters[key] ?? (lvlDef.start - 1)) + 1;
    numCtx.counters[key] = cur;
    let formatted = String(cur);
    if (lvlDef.numFmt === "lowerLetter") formatted = String.fromCharCode(96 + ((cur - 1) % 26) + 1);
    else if (lvlDef.numFmt === "upperLetter") formatted = String.fromCharCode(64 + ((cur - 1) % 26) + 1);
    else if (lvlDef.numFmt === "lowerRoman") formatted = toRoman(cur).toLowerCase();
    else if (lvlDef.numFmt === "upperRoman") formatted = toRoman(cur);
    return lvlDef.lvlText.replace("%" + (ilvl + 1), formatted) + " ";
  }

  function pickAlternate(acNode) {
    const ch = child(acNode, "Choice");
    const fb = child(acNode, "Fallback");
    const hasRich = (n) => {
      if (!n) return false;
      const q = [n];
      while (q.length) {
        const x = q.shift();
        const xt = ln(x);
        if (xt === "drawing" || xt === "txbxContent" || xt === "blip") return true;
        for (const c of x.children) q.push(c);
      }
      return false;
    };
    if (hasRich(ch)) return ch;
    if (fb && fb.children.length) return fb;
    return ch;
  }

  function expandBlockNodes(parentEl) {
    if (!parentEl) return [];
    const out = [];
    for (const node of parentEl.children) {
      const t = ln(node);
      if (t === "sdt") {
        const c = child(node, "sdtContent");
        if (c) out.push(...expandBlockNodes(c));
      } else if (t === "ins" || t === "smartTag" || t === "customXml") {
        out.push(...expandBlockNodes(node));
      } else if (t === "AlternateContent") {
        const picked = pickAlternate(node);
        if (picked) out.push(...expandBlockNodes(picked));
      } else {
        out.push(node);
      }
    }
    return out;
  }

  function parseSectPr(sectEl) {
    const pgSz = child(sectEl, "pgSz");
    const pgMar = child(sectEl, "pgMar");
    const pgNumType = child(sectEl, "pgNumType");
    let wTw = numAttr(pgSz, "w", 11906);
    let hTw = numAttr(pgSz, "h", 16838);
    if ((wAttr(pgSz, "orient") || "") === "landscape" && hTw > wTw) [wTw, hTw] = [hTw, wTw];

    const gutterTw = numAttr(pgMar, "gutter", 0);
    const topTw = numAttr(pgMar, "top", 1440);
    const rightTw = numAttr(pgMar, "right", 1440);
    const bottomTw = numAttr(pgMar, "bottom", 1440);
    const leftTw = numAttr(pgMar, "left", 1440) + gutterTw;
    const headerTw = numAttr(pgMar, "header", 720);
    const footerTw = numAttr(pgMar, "footer", 720);

    const headers = {}, footers = {};
    for (const hr of children(sectEl, "headerReference")) headers[wAttr(hr, "type") || "default"] = getRelAttr(hr, "id");
    for (const fr of children(sectEl, "footerReference")) footers[wAttr(fr, "type") || "default"] = getRelAttr(fr, "id");

    return {
      wPx: wTw / TWIP_PER_PX,
      hPx: hTw / TWIP_PER_PX,
      topPx: topTw / TWIP_PER_PX,
      rightPx: rightTw / TWIP_PER_PX,
      bottomPx: bottomTw / TWIP_PER_PX,
      leftPx: leftTw / TWIP_PER_PX,
      headerPx: headerTw / TWIP_PER_PX,
      footerPx: footerTw / TWIP_PER_PX,
      contentWPx: Math.max(100, (wTw - leftTw - rightTw) / TWIP_PER_PX),
      titlePg: !!child(sectEl, "titlePg"),
      pgNumStart: pgNumType && wAttr(pgNumType, "start") ? Number(wAttr(pgNumType, "start")) : null,
      headers,
      footers
    };
  }

  function createRuler(sect) {
    const outer = document.createElement("div");
    outer.className = "kkt-ws-ruler-outer";
    const ruler = document.createElement("div");
    ruler.className = "kkt-ws-ruler";
    ruler.style.width = `${sect.wPx.toFixed(2)}px`;

    const lm = document.createElement("div");
    lm.className = "kkt-ws-ruler-margin";
    lm.style.cssText = `left:0;width:${sect.leftPx.toFixed(2)}px;`;
    ruler.appendChild(lm);

    const rm = document.createElement("div");
    rm.className = "kkt-ws-ruler-margin";
    rm.style.cssText = `right:0;width:${sect.rightPx.toFixed(2)}px;`;
    ruler.appendChild(rm);

    const totalCm = Math.floor(sect.wPx * CM_PER_PX);
    for (let cm = 0; cm <= totalCm; cm++) {
      const x = cm * PX_PER_CM;
      const tick = document.createElement("div");
      tick.className = "kkt-ws-ruler-tick";
      tick.style.cssText = `left:${x.toFixed(2)}px;height:6px;`;
      ruler.appendChild(tick);

      if (cm > 0 && cm < totalCm) {
        const lbl = document.createElement("span");
        lbl.className = "kkt-ws-ruler-num";
        lbl.style.left = `${x.toFixed(2)}px`;
        lbl.textContent = String(cm);
        ruler.appendChild(lbl);
      }
      if (cm < totalCm) {
        const half = document.createElement("div");
        half.className = "kkt-ws-ruler-tick";
        half.style.cssText = `left:${(x + PX_PER_CM / 2).toFixed(2)}px;height:4px;opacity:0.6;`;
        ruler.appendChild(half);
      }
    }

    outer.appendChild(ruler);
    return { outer, ruler };
  }

  async function renderTxBoxContent(txbxEl, ctx, wPx, hPx) {
    const inner = [];
    for (const node of expandBlockNodes(txbxEl)) {
      const nt = ln(node);
      if (nt === "p") {
        const blocks = await renderParagraph(node, ctx, { inTable: true, contentWidthPt: (wPx || 400) * 0.75 });
        inner.push(blocks.filter((b) => b.kind === "html").map((b) => b.html).join(""));
      } else if (nt === "tbl") {
        inner.push(await renderTable(node, ctx, wPx || 400));
      }
    }
    const szCss = `${wPx ? `width:${wPx.toFixed(2)}px;max-width:100%;` : "max-width:100%;"}${hPx ? `min-height:${hPx.toFixed(2)}px;` : ""}`;
    return { html: `<div class="kkt-docx-txbx" style="${szCss}">${inner.join("")}</div>`, wPt: (wPx || 100) * 0.75 };
  }

  async function renderDrawingOrPict(el, ctx, opts = {}) {
    const tag = ln(el);
    let blip = null, cx = 0, cy = 0, srcRect = null, anchorEl = null, txbxContent = null;
    const queue = [el];
    while (queue.length) {
      const n = queue.shift();
      const t = ln(n);
      if (t === "anchor" && !anchorEl) anchorEl = n;
      else if (t === "extent" && !cx) {
        cx = Number(n.getAttribute("cx") || 0);
        cy = Number(n.getAttribute("cy") || 0);
      } else if (t === "txbxContent" && !txbxContent) {
        txbxContent = n;
        continue;
      } else if (t === "blip" && !blip) blip = n;
      else if (t === "srcRect" && !srcRect) srcRect = n;
      else if (t === "imagedata" && !blip) blip = n;
      for (const c of n.children) queue.push(c);
    }

    let wPx = cx > 0 ? cx / EMU_PER_PX : 0;
    let hPx = cy > 0 ? cy / EMU_PER_PX : 0;
    if ((!wPx || !hPx) && tag === "pict") {
      const styleEl = el.querySelector("[style]");
      const styleStr = styleEl ? (styleEl.getAttribute("style") || "") : "";
      const wm = styleStr.match(/width:\s*([\d.]+)pt/i);
      const hm = styleStr.match(/height:\s*([\d.]+)pt/i);
      if (wm) wPx = Number(wm[1]) * (96 / 72);
      if (hm) hPx = Number(hm[1]) * (96 / 72);
    }

    if (txbxContent) return await renderTxBoxContent(txbxContent, ctx, wPx, hPx);
    if (!blip) return { html: "", wPt: 0 };

    const rId = getRelAttr(blip, "embed") || getRelAttr(blip, "id");
    const rel = ctx.rels[rId];
    if (!rel || rel.external) return { html: "", wPt: 0 };
    const url = await getMediaUrl(ctx.zip, rel.target, ctx.blobCache);
    if (!url) return { html: "", wPt: 0 };

    const buildImgMarkup = (extraStyle) => {
      if (srcRect) {
        const l = Number(srcRect.getAttribute("l") || 0) / 100000;
        const t = Number(srcRect.getAttribute("t") || 0) / 100000;
        const ri = Number(srcRect.getAttribute("r") || 0) / 100000;
        const b = Number(srcRect.getAttribute("b") || 0) / 100000;
        const vw = Math.max(0.01, 1 - l - ri);
        const vh = Math.max(0.01, 1 - t - b);
        const boxStyle = `${wPx ? `width:${wPx.toFixed(2)}px;` : ""}${hPx ? `height:${hPx.toFixed(2)}px;` : ""}display:inline-block;position:relative;overflow:hidden;vertical-align:middle;${extraStyle}`;
        const imgStyle = `position:absolute;width:${(100 / vw).toFixed(2)}%;height:${(100 / vh).toFixed(2)}%;left:${((-l * 100) / vw).toFixed(2)}%;top:${((-t * 100) / vh).toFixed(2)}%;`;
        return `<span class="kkt-docx-img-crop" style="${boxStyle}"><img src="${url}" alt="" style="${imgStyle}" draggable="false"></span>`;
      }
      const szStyle = `${wPx ? `width:${wPx.toFixed(2)}px;` : "max-width:100%;"}${hPx ? `height:${hPx.toFixed(2)}px;` : "height:auto;"}`;
      return `<img src="${url}" alt="" style="${szStyle}vertical-align:middle;display:inline-block;${extraStyle}" draggable="false">`;
    };

    if (anchorEl && !opts.inTable) {
      const posHEl = child(anchorEl, "positionH");
      const posVEl = child(anchorEl, "positionV");
      const hRel = posHEl?.getAttribute("relativeFrom") || "column";
      const vRel = posVEl?.getAttribute("relativeFrom") || "paragraph";
      const hAlign = child(posHEl, "align")?.textContent?.trim() || "";
      const vAlign = child(posVEl, "align")?.textContent?.trim() || "";
      const hOffNode = child(posHEl, "posOffset");
      const vOffNode = child(posVEl, "posOffset");
      const hasHOff = !!hOffNode;
      const hasVOff = !!vOffNode;
      const posHOffsetPx = hasHOff ? Number(hOffNode.textContent.trim()) / EMU_PER_PX : 0;
      const posVOffsetPx = hasVOff ? Number(vOffNode.textContent.trim()) / EMU_PER_PX : 0;
      const behindDoc = anchorEl.getAttribute("behindDoc") === "1";
      const distR = Number(anchorEl.getAttribute("distR") || 0) / EMU_PER_PX;
      const distL = Number(anchorEl.getAttribute("distL") || 0) / EMU_PER_PX;
      const hasWrap = !!(child(anchorEl, "wrapSquare") || child(anchorEl, "wrapTight") || child(anchorEl, "wrapThrough"));

      if (!hasHOff && !hasVOff && (hAlign === "left" || hAlign === "right") && hasWrap) {
        const marginCss = hAlign === "left"
          ? `margin-right:${Math.max(10, distR).toFixed(1)}px;margin-bottom:6px;`
          : `margin-left:${Math.max(10, distL).toFixed(1)}px;margin-bottom:6px;`;
        return { html: buildImgMarkup(`float:${hAlign};${marginCss}shape-outside:margin-box;`), wPt: 0 };
      }
      return {
        html: "",
        wPt: 0,
        overlay: {
          html: buildImgMarkup(""),
          wPx: wPx || 120,
          hPx: hPx || 60,
          posHRel: hRel,
          posVRel: vRel,
          posHAlign: hasHOff ? "" : hAlign,
          posVAlign: hasVOff ? "" : vAlign,
          posHOffsetPx,
          posVOffsetPx,
          behindDoc
        }
      };
    }

    return { html: buildImgMarkup(""), wPt: (wPx || 0) * 0.75 };
  }

  function runStyleCss(rPr) {
    const parts = [
      `font-family:${esc(fontStack(rPr.fontFamily))}`,
      `font-size:${(rPr.fontSizePt || 12).toFixed(2)}pt`,
      `font-weight:${rPr.bold ? 700 : 400}`,
      `font-style:${rPr.italic ? "italic" : "normal"}`,
      `color:${rPr.color || "#000000"}`
    ];
    if (rPr.underline) {
      parts.push(`text-decoration-style:${rPr.underlineStyle || "solid"}`);
      if (rPr.underlineColor) parts.push(`text-decoration-color:${rPr.underlineColor}`);
    }
    if (rPr.letterSpacingPt !== undefined && Math.abs(rPr.letterSpacingPt) > 0.01) {
      parts.push(`letter-spacing:${rPr.letterSpacingPt.toFixed(2)}pt`);
    }
    if (rPr.bg) parts.push(`background:${rPr.bg}`);
    if (rPr.caps) parts.push("text-transform:uppercase");
    else if (rPr.smallCaps) parts.push("font-variant:small-caps");
    if (rPr.vertAlign === "superscript") parts.push("vertical-align:super;font-size:0.75em");
    else if (rPr.vertAlign === "subscript") parts.push("vertical-align:sub;font-size:0.75em");
    return parts.join(";");
  }

  function runClasses(rPr) {
    const c = [];
    if (rPr.underline) c.push("kkt-ws-u");
    if (rPr.strike) c.push("kkt-ws-s");
    return c.join(" ");
  }

  function pStyleCss(pPr, baseRPr) {
    const align = pPr.align || "left";
    const mt = pPr.spaceBeforePt !== undefined ? pPr.spaceBeforePt : 0;
    const mb = pPr.spaceAfterPt !== undefined ? pPr.spaceAfterPt : 0;
    const ml = pPr.indLeftPt || 0;
    const mr = pPr.indRightPt || 0;
    let indentPt = 0;
    if (align !== "center") {
      if (pPr.firstLinePt) indentPt = pPr.firstLinePt;
      else if (pPr.hangingPt) indentPt = -pPr.hangingPt;
    }

    let lh = "1.15";
    if (pPr.lineVal !== undefined) {
      if (pPr.lineRule === "exact" || pPr.lineRule === "atLeast") lh = `${(pPr.lineVal / 20).toFixed(2)}pt`;
      else lh = Math.max(1.0, (pPr.lineVal / 240) * 1.15).toFixed(3);
    }

    const parts = [
      `text-align:${align}`,
      `margin-top:${mt.toFixed(2)}pt`,
      `margin-bottom:${mb.toFixed(2)}pt`,
      `margin-left:${ml.toFixed(2)}pt`,
      `margin-right:${mr.toFixed(2)}pt`,
      `text-indent:${indentPt.toFixed(2)}pt`,
      `line-height:${lh}`,
      `font-family:${esc(fontStack(baseRPr.fontFamily))}`,
      `font-size:${(baseRPr.fontSizePt || 12).toFixed(2)}pt`,
      `color:${baseRPr.color || "#000000"}`
    ];
    if (pPr.bg) parts.push(`background:${pPr.bg}`);
    if (pPr.bdrTop) parts.push(`border-top:${pPr.bdrTop}`);
    if (pPr.bdrBottom) parts.push(`border-bottom:${pPr.bdrBottom}`);
    if (pPr.bdrLeft) parts.push(`border-left:${pPr.bdrLeft}`);
    if (pPr.bdrRight) parts.push(`border-right:${pPr.bdrRight}`);
    return parts.join(";");
  }

  async function renderParagraph(pEl, ctx, opts = {}) {
    const rawPPr = parsePPr(child(pEl, "pPr"), ctx.theme);
    const styleId = rawPPr.styleId || ctx.styles.defaultParaId || "Normal";
    const stPPr = resolveStyleChain(ctx.styles, styleId, "pPr");
    const stRPr = resolveStyleChain(ctx.styles, styleId, "rPr");
    const pPr = mergeDefined(ctx.styles.docPPr, stPPr, rawPPr);
    const baseRPr = mergeDefined(
      ctx.styles.docRPr,
      ctx.styles.byId[ctx.styles.defaultCharId]?.rPr,
      stRPr,
      opts.tblRPr,
      rawPPr.pRPr
    );
    const contentWidthPt = opts.contentWidthPt || 460;

    const pid = `p_${state.pidSeq++}`;
    let hasSpecial = false;
    let rawTextAll = "";

    const blocks = [];
    if (pPr.pageBreakBefore && !opts.inTable) {
      hasSpecial = true;
      blocks.push({ kind: "break" });
    }

    let segItems = [];
    let segOverlays = [];
    let segIdx = 0;
    let hasContent = false;
    let nextHardBreak = pPr.pageBreakBefore && !opts.inTable;
    let nextSavedBreak = false;
    const fieldStack = [];

    function flushSegment() {
      const styleStr = pStyleCss(pPr, baseRPr);
      const compiled = hasContent ? compileSegItems(segItems, pPr, contentWidthPt, ctx.defaultTabPt) : "";
      const inner = compiled || `<span style="${runStyleCss(baseRPr)}">\u00a0</span>`;
      const attrs = [
        `class="kkt-docx-p"`,
        `data-kkt-pid="${pid}"`,
        `data-kkt-part="${esc(ctx.partPath)}"`,
        `data-kkt-seg="${segIdx}"`,
        `data-kkt-style="${esc(styleId)}"`,
        nextHardBreak ? `data-kkt-hard-break="1"` : "",
        nextSavedBreak ? `data-kkt-saved-break="1"` : "",
        `style="${styleStr}"`
      ].filter(Boolean).join(" ");
      blocks.push({ kind: "html", html: `<div ${attrs}>${inner}</div>`, overlays: segOverlays.slice() });
      segIdx++;
      segItems = [];
      segOverlays = [];
      hasContent = false;
      nextHardBreak = false;
      nextSavedBreak = false;
    }

    if (pPr.numId) {
      hasSpecial = true;
      const marker = formatMarker(ctx.numCtx, pPr.numId, pPr.ilvl || 0);
      const cls = runClasses(baseRPr);
      segItems.push({
        kind: "html",
        html: `<span data-kkt-marker="1"${cls ? ` class="${cls}"` : ""} style="${runStyleCss(baseRPr)}">${esc(marker)}</span>`,
        wPt: measureTextPt(marker, baseRPr)
      });
      hasContent = true;
    }

    async function walkRunContent(container, extraRPr) {
      for (const node of container.children) {
        const t = ln(node);
        if (t === "pPr" || t === "del" || t === "proofErr" || t === "bookmarkStart" || t === "bookmarkEnd" || t === "permStart" || t === "permEnd") continue;
        if (t === "AlternateContent") {
          hasSpecial = true;
          const picked = pickAlternate(node);
          if (picked) await walkRunContent(picked, extraRPr);
          continue;
        }
        if (t === "hyperlink" || t === "ins" || t === "smartTag" || t === "sdt" || t === "customXml") {
          hasSpecial = true;
          const target = t === "sdt" ? (child(node, "sdtContent") || node) : node;
          await walkRunContent(target, extraRPr);
          continue;
        }
        if (t === "fldSimple") {
          hasSpecial = true;
          const instr = (wAttr(node, "instr") || "").toUpperCase();
          const fRPr = mergeDefined(baseRPr, extraRPr);
          const fCls = runClasses(fRPr);
          if (/\bPAGE\b/.test(instr) && !/\bNUMPAGES\b/.test(instr)) {
            segItems.push({ kind: "html", html: `<span class="kkt-docx-page-num ${fCls}" style="${runStyleCss(fRPr)}">#</span>`, wPt: measureTextPt("12", fRPr) });
            hasContent = true;
          } else if (/\bNUMPAGES\b/.test(instr)) {
            segItems.push({ kind: "html", html: `<span class="kkt-docx-num-pages ${fCls}" style="${runStyleCss(fRPr)}">#</span>`, wPt: measureTextPt("12", fRPr) });
            hasContent = true;
          } else {
            await walkRunContent(node, extraRPr);
          }
          continue;
        }
        if (t !== "r") continue;

        const rPrEl = child(node, "rPr");
        const rStyleId = wAttr(child(rPrEl, "rStyle"), "val");
        const rStyleRPr = rStyleId ? resolveStyleChain(ctx.styles, rStyleId, "rPr") : {};
        const effRPr = mergeDefined(baseRPr, extraRPr, rStyleRPr, parseRPr(rPrEl, ctx.theme));
        const rCss = runStyleCss(effRPr);
        const rCls = runClasses(effRPr);

        for (const rn of node.children) {
          const rt = ln(rn);
          if (rt === "rPr") continue;
          if (rt === "fldChar") {
            hasSpecial = true;
            const ft = wAttr(rn, "fldCharType");
            if (ft === "begin") fieldStack.push({ instr: "", sep: false, emittedField: false });
            else if (ft === "separate" && fieldStack.length) {
              const top = fieldStack[fieldStack.length - 1];
              top.sep = true;
              const up = top.instr.toUpperCase();
              if (/\bPAGE\b/.test(up) && !/\bNUMPAGES\b/.test(up)) {
                segItems.push({ kind: "html", html: `<span class="kkt-docx-page-num ${rCls}" style="${rCss}">#</span>`, wPt: measureTextPt("12", effRPr) });
                hasContent = true;
                top.emittedField = true;
              } else if (/\bNUMPAGES\b/.test(up)) {
                segItems.push({ kind: "html", html: `<span class="kkt-docx-num-pages ${rCls}" style="${rCss}">#</span>`, wPt: measureTextPt("12", effRPr) });
                hasContent = true;
                top.emittedField = true;
              }
            } else if (ft === "end" && fieldStack.length) {
              fieldStack.pop();
            }
            continue;
          }
          if (rt === "instrText") {
            if (fieldStack.length && !fieldStack[fieldStack.length - 1].sep) {
              fieldStack[fieldStack.length - 1].instr += rn.textContent || "";
            }
            continue;
          }
          const topField = fieldStack[fieldStack.length - 1];
          if (topField && (!topField.sep || topField.emittedField)) continue;

          if (rt === "t") {
            const txt = rn.textContent || "";
            if (txt) {
              rawTextAll += txt;
              segItems.push({
                kind: "html",
                isText: true, isText: true, html: `<span${rCls ? ` class="${rCls}"` : ""} style="${rCss}">${esc(txt)}</span>`,
                wPt: measureTextPt(txt, effRPr)
              });
              hasContent = true;
            }
          } else if (rt === "tab") {
            segItems.push({ kind: "tab" });
            hasContent = true;
          } else if (rt === "br") {
            const bt = wAttr(rn, "type") || "";
            if (bt === "page" && !opts.inTable) {
              hasSpecial = true;
              if (hasContent || segOverlays.length) flushSegment();
              blocks.push({ kind: "break" });
              nextHardBreak = true;
            } else if (bt === "textWrapping" || !bt) {
              segItems.push({ kind: "br" });
              hasContent = true;
            }
          } else if (rt === "lastRenderedPageBreak" && !opts.inTable && ctx.useSavedBreaks) {
            if (hasContent || segOverlays.length) flushSegment();
            blocks.push({ kind: "savedBreak" });
            nextSavedBreak = true;
          } else if (rt === "drawing" || rt === "pict") {
            hasSpecial = true;
            const res = await renderDrawingOrPict(rn, ctx, opts);
            if (res.overlay) segOverlays.push(res.overlay);
            else if (res.html) {
              segItems.push({ kind: "html", html: res.html, wPt: res.wPt });
              hasContent = true;
            }
          } else if (rt === "noBreakHyphen") {
            rawTextAll += "-";
            segItems.push({ kind: "html", html: `<span${rCls ? ` class="${rCls}"` : ""} style="${rCss}">\u2011</span>`, wPt: measureTextPt("-", effRPr) });
            hasContent = true;
          } else if (rt === "softHyphen") {
            segItems.push({ kind: "html", html: "\u00ad", wPt: 0 });
          }
        }
      }
    }

    await walkRunContent(pEl, {});
    flushSegment();

    state.paraMap.set(pid, {
      pid, pEl, partPath: ctx.partPath, xmlDoc: ctx.xmlDoc,
      origText: rawTextAll,
      origAlign: (pPr.align || "left").toLowerCase(),
      origFont: primaryFontName(baseRPr.fontFamily || ""),
      origHtml: undefined,
      hasSpecial: hasSpecial || segIdx > 1
    });

    return blocks;
  }

  function parseCellMar(marEl) {
    if (!marEl) return null;
    const t = wAttr(child(marEl, "top"), "w");
    const r = wAttr(child(marEl, "right"), "w") ?? wAttr(child(marEl, "end"), "w");
    const b = wAttr(child(marEl, "bottom"), "w");
    const l = wAttr(child(marEl, "left"), "w") ?? wAttr(child(marEl, "start"), "w");
    return {
      t: t !== null ? Number(t) / 20 : undefined,
      r: r !== null ? Number(r) / 20 : undefined,
      b: b !== null ? Number(b) / 20 : undefined,
      l: l !== null ? Number(l) / 20 : undefined
    };
  }

  function parseBorders(bdrEl, theme) {
    if (!bdrEl) return {};
    return {
      top: cssBorder(child(bdrEl, "top"), theme),
      right: cssBorder(child(bdrEl, "right") || child(bdrEl, "end"), theme),
      bottom: cssBorder(child(bdrEl, "bottom"), theme),
      left: cssBorder(child(bdrEl, "left") || child(bdrEl, "start"), theme),
      insideH: cssBorder(child(bdrEl, "insideH"), theme),
      insideV: cssBorder(child(bdrEl, "insideV"), theme)
    };
  }

  async function renderTable(tblEl, ctx, maxWidthPx) {
    const tblPr = child(tblEl, "tblPr");
    const tStyleId = wAttr(child(tblPr, "tblStyle"), "val");
    const tStyle = tStyleId ? ctx.styles.byId[tStyleId] : null;
    const stTblPr = tStyle?.tblPr;

    const tblBorders = mergeDefined(
      parseBorders(child(stTblPr, "tblBorders"), ctx.theme),
      parseBorders(child(tblPr, "tblBorders"), ctx.theme)
    );
    const defMar = mergeDefined(
      { t: 0, r: 5.4, b: 0, l: 5.4 },
      parseCellMar(child(stTblPr, "tblCellMar")),
      parseCellMar(child(tblPr, "tblCellMar"))
    );
    const tblJc = wAttr(child(tblPr, "jc"), "val") || "left";
    const tblIndEl = child(tblPr, "tblInd"); const tblIndTw = (tblIndEl && (wAttr(tblIndEl, "type") || "dxa") === "dxa") ? numAttr(tblIndEl, "w", 0) : 0; const tblAlignMargin = tblJc === "center" ? "margin-left:auto;margin-right:auto;" : (tblJc === "right" || tblJc === "end") ? "margin-left:auto;" : (tblIndTw ? `margin-left:${(tblIndTw / TWIP_PER_PX).toFixed(2)}px;` : "");

    const gridCols = children(child(tblEl, "tblGrid"), "gridCol").map((c) => numAttr(c, "w", 1440) / TWIP_PER_PX);
    const totalGridW = gridCols.reduce((a, b) => a + b, 0);
    const tblWEl = child(tblPr, "tblW");
    const tblWType = wAttr(tblWEl, "type") || "auto";
    const tblWVal = numAttr(tblWEl, "w", 0);
    let tableWidthPx = totalGridW || maxWidthPx;
    if (tblWType === "dxa" && tblWVal > 0) tableWidthPx = tblWVal / TWIP_PER_PX;
    else if (tblWType === "pct" && tblWVal > 0) tableWidthPx = (maxWidthPx * tblWVal) / 5000;

    const colScale = totalGridW > 0 && tblWType !== "auto" && Math.abs(totalGridW - tableWidthPx) > 4 ? (tableWidthPx / totalGridW) : 1;
    const scaledCols = gridCols.map((w) => w * colScale);
    const colgroup = scaledCols.length
      ? `<colgroup>${scaledCols.map((w) => `<col style="width:${w.toFixed(2)}px;">`).join("")}</colgroup>`
      : "";

    const trEls = children(tblEl, "tr");
    const gridMeta = [];
    for (let r = 0; r < trEls.length; r++) {
      const rowMap = [];
      let cIdx = 0;
      for (const tc of children(trEls[r], "tc")) {
        const tcPr = child(tc, "tcPr");
        const colSpan = numAttr(child(tcPr, "gridSpan"), "val", 1);
        const vmEl = child(tcPr, "vMerge");
        const vmState = !vmEl ? "none" : (wAttr(vmEl, "val") === "restart" ? "restart" : "continue");
        rowMap.push({ tc, tcPr, cIdx, colSpan, vmState, rowSpan: 1, skip: false });
        cIdx += colSpan;
      }
      gridMeta.push(rowMap);
    }

    for (let r = 0; r < gridMeta.length; r++) {
      for (const cell of gridMeta[r]) {
        if (cell.vmState !== "restart") continue;
        let span = 1;
        for (let rr = r + 1; rr < gridMeta.length; rr++) {
          const cont = gridMeta[rr].find((x) => x.cIdx === cell.cIdx && x.vmState === "continue");
          if (!cont) break;
          cont.skip = true;
          span++;
        }
        cell.rowSpan = span;
      }
    }

    const rowHtmls = [];
    for (let r = 0; r < trEls.length; r++) {
      const trHeightTw = numAttr(child(child(trEls[r], "trPr"), "trHeight"), "val", 0);
      const trStyle = trHeightTw > 0 ? `height:${(trHeightTw / TWIP_PER_PX).toFixed(2)}px;` : "";
      const tdHtmls = [];
      for (const cell of gridMeta[r]) {
        if (cell.skip) continue;
        const tcPr = cell.tcPr;
        const tcMar = mergeDefined(defMar, parseCellMar(child(tcPr, "tcMar")));
        const tcBdr = parseBorders(child(tcPr, "tcBorders"), ctx.theme);
        const isFirstRow = r === 0, isLastRow = r + cell.rowSpan >= trEls.length;
        const isFirstCol = cell.cIdx === 0;
        const isLastCol = cell.cIdx + cell.colSpan >= gridCols.length;

        const bt = tcBdr.top || (isFirstRow ? tblBorders.top : tblBorders.insideH) || "none";
        const br = tcBdr.right || (isLastCol ? tblBorders.right : tblBorders.insideV) || "none";
        const bb = tcBdr.bottom || (isLastRow ? tblBorders.bottom : tblBorders.insideH) || "none";
        const bl = tcBdr.left || (isFirstCol ? tblBorders.left : tblBorders.insideV) || "none";

        const bg = normColor(wAttr(child(tcPr, "shd"), "fill")) || resolveThemeColor(wAttr(child(tcPr, "shd"), "themeFill"), ctx.theme) || "transparent";
        const va = wAttr(child(tcPr, "vAlign"), "val") || "top";
        const cssVa = va === "center" ? "middle" : va === "bottom" ? "bottom" : "top";
        const cellW = scaledCols.length
          ? scaledCols.slice(cell.cIdx, cell.cIdx + cell.colSpan).reduce((a, b) => a + b, 0)
          : tableWidthPx / Math.max(1, gridMeta[r].length);

        const innerParts = [];
        for (const ch of expandBlockNodes(cell.tc)) {
          const ct = ln(ch);
          if (ct === "p") {
            const pBlocks = await renderParagraph(ch, ctx, {
              inTable: true, tblRPr: tStyle?.rPr,
              contentWidthPt: Math.max(20, (cellW * 0.75) - tcMar.l - tcMar.r)
            });
            innerParts.push(pBlocks.filter((b) => b.kind === "html").map((b) => b.html).join(""));
          } else if (ct === "tbl") {
            innerParts.push(await renderTable(ch, ctx, cellW));
          }
        }

        const tcWEl = child(tcPr, "tcW");
        const tcWVal = numAttr(tcWEl, "w", 0);
        const tcWType = wAttr(tcWEl, "type") || "";
        const wCss = !scaledCols.length && tcWType === "dxa" && tcWVal > 0 ? `width:${(tcWVal / TWIP_PER_PX).toFixed(2)}px;` : "";

        tdHtmls.push(
          `<td colspan="${cell.colSpan}" rowspan="${cell.rowSpan}" style="${wCss}background:${bg};vertical-align:${cssVa};padding:${tcMar.t.toFixed(2)}pt ${tcMar.r.toFixed(2)}pt ${tcMar.b.toFixed(2)}pt ${tcMar.l.toFixed(2)}pt;border-top:${bt};border-right:${br};border-bottom:${bb};border-left:${bl};box-sizing:border-box;">${innerParts.join("")}</td>`
        );
      }
      rowHtmls.push(`<tr style="${trStyle}">${tdHtmls.join("")}</tr>`);
    }

    return `<table class="kkt-docx-tbl" style="width:${tableWidthPx.toFixed(2)}px;max-width:100%;border-collapse:collapse;table-layout:fixed;${tblAlignMargin}">${colgroup}<tbody>${rowHtmls.join("")}</tbody></table>`;
  }

  async function renderPartBlocks(zip, relPath, baseCtx, maxWidthPx) {
    if (!relPath) return "";
    const doc = await loadXmlDoc(zip, relPath, state.xmlDocs);
    if (!doc || !doc.documentElement) return "";
    const rels = await readRels(zip, relPath);
    const localCtx = { ...baseCtx, rels, partPath: relPath, xmlDoc: doc };
    const out = [];
    for (const ch of expandBlockNodes(doc.documentElement)) {
      const ct = ln(ch);
      if (ct === "p") {
        const blocks = await renderParagraph(ch, localCtx, { inTable: true, contentWidthPt: maxWidthPx * 0.75 });
        out.push(blocks.filter((b) => b.kind === "html").map((b) => b.html).join(""));
      } else if (ct === "tbl") {
        out.push(await renderTable(ch, localCtx, maxWidthPx));
      }
    }
    return out.join("");
  }

  function mountOverlays(pageRec, anchorEl, overlays) {
    if (!overlays || !overlays.length) return;
    const sect = pageRec.sect;
    const elTopInPage = sect.topPx + anchorEl.offsetTop;
    for (const ov of overlays) {
      const baseX = (ov.posHRel === "page" || ov.posHRel === "leftMargin")
        ? 0
        : (ov.posHRel === "rightMargin" ? sect.wPx - sect.rightPx : sect.leftPx);
      const relW = ov.posHRel === "page" ? sect.wPx : sect.contentWPx;
      let left = baseX + ov.posHOffsetPx;
      if (ov.posHAlign === "center") left = baseX + (relW - ov.wPx) / 2;
      else if (ov.posHAlign === "right") left = baseX + relW - ov.wPx;
      else if (ov.posHAlign === "left") left = baseX;

      const baseY = (ov.posVRel === "page" || ov.posVRel === "topMargin")
        ? 0
        : (ov.posVRel === "margin" ? sect.topPx : (ov.posVRel === "bottomMargin" ? sect.hPx - sect.bottomPx : elTopInPage));
      const relH = ov.posVRel === "page" ? sect.hPx : (sect.hPx - sect.topPx - sect.bottomPx);
      let top = baseY + ov.posVOffsetPx;
      if (ov.posVAlign === "center") top = baseY + (relH - ov.hPx) / 2;
      else if (ov.posVAlign === "bottom") top = baseY + relH - ov.hPx;
      else if (ov.posVAlign === "top") top = baseY;

      const box = document.createElement("div");
      box.className = "kkt-ws-anchor";
      box.style.cssText = `left:${left.toFixed(2)}px;top:${top.toFixed(2)}px;width:${ov.wPx.toFixed(2)}px;height:${ov.hPx.toFixed(2)}px;z-index:${ov.behindDoc ? 0 : 2};`;
      box.innerHTML = ov.html;
      pageRec.page.appendChild(box);
    }
  }

  // O(1) Host Control Caching (runs ONCE on mount — eliminates lag!)
  function cacheHostControls() {
    const hc = state.hostCache;
    hc.pageEls = [];
    hc.wordEls = [];
    hc.zoomSliders = [];
    hc.zoomLabels = [];
    hc.zoomSelects = [];
    hc.sidebarBadge = null;

    const winW = window.innerWidth;
    const winH = window.innerHeight;

    document.querySelectorAll('input[type="range"]').forEach((inp) => {
      if (inp.closest("#kkt-ws-root")) return;
      const r = inp.getBoundingClientRect();
      if (r.width > 0 && (r.top > winH - 90 || r.left > winW * 0.7)) hc.zoomSliders.push(inp);
    });

    document.querySelectorAll("select").forEach((sel) => {
      if (sel.closest("#kkt-ws-root")) return;
      const r = sel.getBoundingClientRect();
      if (r.width > 0 && r.left > winW * 0.7 && r.top > winH - 160) hc.zoomSelects.push(sel);
    });

    // Narrow scan: only bottom bar & small right-bottom corner elements
    const statusCandidates = [];
    document.querySelectorAll("footer *, [class*='status'] *, [id*='status'] *, [class*='zoom'] *, [id*='zoom'] *, span, button").forEach((el) => {
      if (el.closest("#kkt-ws-root")) return;
      if (el.children.length > 3) return;
      const txt = (el.textContent || "").replace(/\s+/g, " ").trim();
      if (!txt || txt.length > 26) return;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;

      if (r.top > winH - 55) {
        if (/^Page\s+\d+\s+of\s+\d+$/i.test(txt)) statusCandidates.push({ el, kind: "page" });
        else if (/^Words:\s*[\d,]+$/i.test(txt)) statusCandidates.push({ el, kind: "words" });
      }
      if (el.children.length === 0 && r.left > winW * 0.72 && r.top > winH - 135 && /^\d{2,3}%$/.test(txt)) {
        hc.zoomLabels.push(el);
      }
      if (!hc.sidebarBadge && r.left < 200 && r.top > 90 && r.top < 360 && /^PAGES\s*\d+$/i.test(txt)) {
        const numChild = Array.from(el.querySelectorAll("span,div")).find((c) => /^\d+$/.test((c.textContent || "").trim()));
        if (numChild) {
          hc.sidebarBadge = numChild;
          hc.sidebarBadgeOrig = numChild.textContent;
        }
      }
    });

    // Keep only innermost matches for Page / Words status items
    for (const kind of ["page", "words"]) {
      const list = statusCandidates.filter((x) => x.kind === kind).map((x) => x.el);
      const inner = list.filter((el) => !list.some((o) => o !== el && el.contains(o)));
      const target = kind === "page" ? hc.pageEls : hc.wordEls;
      for (const el of inner) target.push({ el, origHtml: el.innerHTML });
    }
  }

  function restoreHostControls() {
    const hc = state.hostCache;
    for (const s of hc.pageEls) s.el.innerHTML = s.origHtml;
    for (const s of hc.wordEls) s.el.innerHTML = s.origHtml;
    if (hc.sidebarBadge) hc.sidebarBadge.textContent = hc.sidebarBadgeOrig;
    hc.pageEls = [];
    hc.wordEls = [];
    hc.zoomSliders = [];
    hc.zoomLabels = [];
    hc.zoomSelects = [];
    hc.sidebarBadge = null;
  }

  function updateHostStatusFast(curPage, totalPages, words) {
    const hc = state.hostCache;
    for (const s of hc.pageEls) s.el.textContent = `Page ${curPage} of ${totalPages}`;
    if (words !== null) {
      const wStr = `Words: ${words.toLocaleString()}`;
      for (const s of hc.wordEls) s.el.textContent = wStr;
    }
    if (hc.sidebarBadge) hc.sidebarBadge.textContent = String(totalPages);
  }

  function syncHostZoomFast(scale) {
    const pct = Math.round(scale * 100);
    const hc = state.hostCache;
    for (const inp of hc.zoomSliders) {
      const min = Number(inp.min || 20);
      const max = Number(inp.max || 300);
      inp.value = String(Math.max(min, Math.min(max, pct)));
    }
    for (const lbl of hc.zoomLabels) lbl.textContent = `${pct}%`;
    for (const sel of hc.zoomSelects) {
      const opt = Array.from(sel.options).find((o) => parseInt(o.value || o.textContent, 10) === pct);
      if (opt) sel.value = opt.value;
    }
  }

  // Fast word count using textContent (ZERO layout reflow!)
  function countWordsFast() {
    let total = 0;
    for (const p of state.pages) {
      const t = (p.content.textContent || "").trim();
      if (t) {
        const parts = t.split(/\s+/);
        for (let i = 0; i < parts.length; i++) {
          if (/[\p{L}\p{N}]/u.test(parts[i])) total++;
        }
      }
    }
    state.cachedWordCount = total;
    return total;
  }

  function updateMetaAndNumbers(recountWords = true) {
    const total = state.pages.length;
    for (let i = 0; i < total; i++) {
      const p = state.pages[i];
      const pn = String(p.pageNum || (i + 1));
      p.page.dataset.pageNum = pn;
      if (p.badge) p.badge.textContent = `Page ${pn} / ${total}`;
      if (p.pageNumNodes) for (const n of p.pageNumNodes) n.textContent = pn;
      if (p.numPagesNodes) for (const n of p.numPagesNodes) n.textContent = String(total);
    }
    const words = recountWords ? countWordsFast() : state.cachedWordCount;
    const curPn = state.pages[state.currentPageIdx]?.pageNum || 1;
    if (state.barMeta) state.barMeta.textContent = `${total}p \u00b7 ${words.toLocaleString()}w`;
    updateHostStatusFast(curPn, total, words);
  }

  // Center Host Discovery
  function findCenterHost() {
    const ms = document.getElementById("middleStage");
    if (ms && ms.id !== "kkt-ws-root" && ms.getBoundingClientRect().width >= 200) {
      return ms;
    }
    const selectors = [
      "#middleStage", "#canvas-container", "#editor-scroll", "#pages-container",
      "#workspace-scroll", "#doc-canvas", ".canvas-viewport",
      ".editor-scroll", ".workspace-center"
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el && el.id !== "kkt-ws-root" && el.getBoundingClientRect().width >= window.innerWidth * 0.35) {
        return el;
      }
    }
    let seed = Array.from(document.querySelectorAll('[contenteditable="true"]'))
      .find((e) => !e.closest("#kkt-ws-root") && e.getBoundingClientRect().width > 200);
    if (!seed) {
      seed = Array.from(document.querySelectorAll("div,span,p"))
        .find((e) => !e.closest("#kkt-ws-root") && e.children.length === 0 && /^Page\s+\d+\s+of\s+\d+/.test((e.textContent || "").trim()));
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
    const isNarrow = window.innerWidth <= 1100;
    let top = isNarrow ? 96 : 148;
    let left = isNarrow ? 0 : 190;
    let right = isNarrow ? 0 : 230;
    let bottom = isNarrow ? 0 : 32;
    const target = state.host || document.getElementById("middleStage");
    if (target) {
      const r = target.getBoundingClientRect();
      if (r.width >= 200 && r.height >= 120) {
        top = Math.max(0, Math.round(r.top));
        left = Math.max(0, Math.round(r.left));
        right = Math.max(0, Math.round(window.innerWidth - r.right));
        bottom = Math.max(0, Math.round(window.innerHeight - r.bottom));
      }
    }
    state.root.style.top = `${top}px`;
    state.root.style.left = `${left}px`;
    state.root.style.right = `${right}px`;
    state.root.style.bottom = `${bottom}px`;
  }

  // Outline Drawer (only built when Outline Pane is actually open)
  function refreshOutline() {
    if (!state.outlineList || !state.outlineOpen) return;
    state.outlineList.innerHTML = "";
    const items = [];
    state.pages.forEach((p, pIdx) => {
      p.content.querySelectorAll(".kkt-docx-p").forEach((el) => {
        const txt = (el.textContent || "").replace(/\s+/g, " ").trim();
        if (!txt || txt.length < 3 || txt.length > 90) return;
        const st = (el.dataset.kktStyle || "").toLowerCase();
        const isAllCaps = txt === txt.toUpperCase() && /[A-Z]{4,}/.test(txt);
        const isBold = el.innerHTML.includes("font-weight:700");
        if (/heading|title|subtitle/.test(st) || (isBold && isAllCaps)) {
          items.push({ txt, el, pIdx });
        }
      });
    });

    if (!items.length) {
      const empty = document.createElement("div");
      empty.style.cssText = "padding:10px;font-size:11px;color:#64748b;";
      empty.textContent = "No headings detected.";
      state.outlineList.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    items.slice(0, 60).forEach((it) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "kkt-ws-outline-item";
      btn.title = `${it.txt} (Page ${it.pIdx + 1})`;
      btn.textContent = `${it.pIdx + 1}. ${it.txt}`;
      btn.onclick = () => {
        it.el.scrollIntoView({ behavior: "smooth", block: "center" });
        state.currentPageIdx = it.pIdx;
        updateHostStatusFast(state.pages[it.pIdx]?.pageNum || (it.pIdx + 1), state.pages.length, null);
      };
      frag.appendChild(btn);
    });
    state.outlineList.appendChild(frag);
  }

  // View Modes & Zoom Engine
  function updateModeButtons() {
    if (state.btnPage) state.btnPage.classList.toggle("kkt-ws-on", state.zoomMode === "page");
    if (state.btnFit) state.btnFit.classList.toggle("kkt-ws-on", state.zoomMode === "fit" || state.zoomMode === "width");
    if (state.btn100) state.btn100.classList.toggle("kkt-ws-on", state.zoomMode === "manual" && Math.abs(state.zoomVal - 1) < 0.02);
    if (state.btnZen) state.btnZen.classList.toggle("kkt-ws-on", state.zenMode);
  }

  function applyZoom() {
    if (!state.scroll || !state.pages.length || !state.root) return;
    const isWeb = state.zoomMode === "web";
    state.root.classList.toggle("kkt-ws-web-layout", isWeb);

    if (isWeb) {
      state.currentScale = 1;
      syncHostZoomFast(1);
      updateModeButtons();
      return;
    }

    const availW = Math.max(240, state.scroll.clientWidth - 40);
    const availH = Math.max(240, state.scroll.clientHeight - (state.showRuler ? 48 : 26));
    let lastScale = 1;

    for (let i = 0; i < state.pages.length; i++) {
      const p = state.pages[i];
      let scale = 1;
      if (state.zoomMode === "page") {
        scale = Math.max(0.25, Math.min(1.5, Math.min(availW / p.sect.wPx, availH / p.sect.hPx)));
      } else if (state.zoomMode === "width") {
        scale = Math.max(0.25, Math.min(1.8, availW / p.sect.wPx));
      } else if (state.zoomMode === "fit") {
        scale = Math.max(0.25, Math.min(1, availW / p.sect.wPx));
      } else {
        scale = Math.max(0.25, Math.min(2.5, state.zoomVal));
      }
      lastScale = scale;
      p.page.style.transform = `scale(${scale})`;
      p.outer.style.width = `${(p.sect.wPx * scale).toFixed(2)}px`;
      p.outer.style.height = `${(p.sect.hPx * scale).toFixed(2)}px`;
      if (p.rulerOuter && p.ruler) {
        p.ruler.style.transform = `scale(${scale})`;
        p.rulerOuter.style.width = `${(p.sect.wPx * scale).toFixed(2)}px`;
        p.rulerOuter.style.height = `${(18 * scale).toFixed(2)}px`;
      }
    }

    state.currentScale = lastScale;
    syncHostZoomFast(lastScale);
    updateModeButtons();
  }

  function setViewMode(mode, zoomVal) {
    state.zoomMode = mode;
    if (typeof zoomVal === "number" && Number.isFinite(zoomVal)) state.zoomVal = zoomVal;
    applyZoom();
  }

  function toggleRuler(forceVal) {
    state.showRuler = typeof forceVal === "boolean" ? forceVal : !state.showRuler;
    if (state.root) state.root.classList.toggle("kkt-ws-hide-ruler", !state.showRuler);
    applyZoom();
  }

  function toggleOutline(forceVal) {
    state.outlineOpen = typeof forceVal === "boolean" ? forceVal : !state.outlineOpen;
    if (state.root) state.root.classList.toggle("kkt-ws-outline-open", state.outlineOpen);
    if (state.outlineOpen) refreshOutline();
    requestAnimationFrame(applyZoom);
  }

  function toggleZen(forceVal) {
    state.zenMode = typeof forceVal === "boolean" ? forceVal : !state.zenMode;
    if (state.root) {
      state.root.classList.toggle("kkt-ws-zen", state.zenMode);
      if (!state.zenMode && state.docked) applyDockedRect();
    }
    updateModeButtons();
    requestAnimationFrame(applyZoom);
    if (state.zenMode) showToast("Focus / Zen Mode — press Esc or Zen to exit.");
  }

  function toggleAnnotations(forceVal) {
    state.hideAnnots = typeof forceVal === "boolean" ? forceVal : !state.hideAnnots;
    if (state.root) state.root.classList.toggle("kkt-ws-hide-annots", state.hideAnnots);
  }

  // Selection persistence & Formatting helpers
  function saveSelectionIfInside() {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !state.root) return;
    const r = sel.getRangeAt(0);
    if (state.root.contains(r.commonAncestorContainer)) {
      state.lastRange = r.cloneRange();
    }
  }

  function restoreLastSelection() {
    if (!state.lastRange || !state.root || !document.contains(state.lastRange.startContainer)) return false;
    const sel = window.getSelection();
    if (!sel) return false;
    sel.removeAllRanges();
    sel.addRange(state.lastRange);
    return true;
  }

  function snapshotDomParas(rootNode) {
    if (!rootNode || rootNode.nodeType !== 1) return;
    const list = [];
    if (rootNode.matches(".kkt-docx-p[data-kkt-pid]")) list.push(rootNode);
    rootNode.querySelectorAll(".kkt-docx-p[data-kkt-pid]").forEach((n) => list.push(n));
    for (const domP of list) {
      const pEntry = state.paraMap.get(domP.dataset.kktPid);
      if (pEntry && pEntry.origHtml === undefined) {
        pEntry.origHtml = domP.innerHTML;
        pEntry.origAlign = (domP.style.textAlign || pEntry.origAlign || "left").toLowerCase();
      }
    }
  }

  function getSubRangeInParagraph(r, p) {
    if (!r || !p || !r.intersectsNode(p)) return null;
    try {
      const pRange = document.createRange();
      pRange.selectNodeContents(p);
      const sub = document.createRange();
      if (r.compareBoundaryPoints(Range.START_TO_START, pRange) <= 0) {
        sub.setStart(pRange.startContainer, pRange.startOffset);
      } else {
        sub.setStart(r.startContainer, r.startOffset);
      }
      if (r.compareBoundaryPoints(Range.END_TO_END, pRange) >= 0) {
        sub.setEnd(pRange.endContainer, pRange.endOffset);
      } else {
        sub.setEnd(r.endContainer, r.endOffset);
      }
      if (sub.collapsed) return null;
      return sub;
    } catch (_) {
      return null;
    }
  }

  function findCollapsedTargetParagraph(r) {
    if (!r) return null;
    const node = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement;
    const direct = node?.closest(".kkt-docx-p");
    if (direct && state.root?.contains(direct)) return direct;
    if (node && state.root?.contains(node)) {
      const childAt = r.startContainer.nodeType === 1 ? r.startContainer.childNodes[r.startOffset] : null;
      const fromChild = childAt?.nodeType === 1 ? (childAt.closest(".kkt-docx-p") || childAt.querySelector(".kkt-docx-p")) : null;
      if (fromChild) return fromChild;
      return node.querySelector(".kkt-docx-p");
    }
    return null;
  }

  function getActiveParagraphs() {
    restoreLastSelection();
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !state.root) return [];
    const r = sel.getRangeAt(0);
    if (!state.root.contains(r.commonAncestorContainer)) return [];
    if (r.collapsed) {
      const p = findCollapsedTargetParagraph(r);
      return p ? [p] : [];
    }
    const hit = [];
    state.root.querySelectorAll(".kkt-docx-p").forEach((p) => {
      if (p.querySelector(".kkt-docx-p")) return;
      if (getSubRangeInParagraph(r, p)) hit.push(p);
    });
    if (!hit.length) {
      const fallback = findCollapsedTargetParagraph(r);
      if (fallback) hit.push(fallback);
    }
    return hit;
  }

  function clearInlineStyleOverrides(rootNode, styleProp) {
    if (!rootNode) return;
    rootNode.querySelectorAll("*").forEach((el) => {
      if (el.style && el.style[styleProp]) el.style[styleProp] = "";
      if (el.tagName === "FONT") {
        if (styleProp === "fontFamily") el.removeAttribute("face");
        else if (styleProp === "fontSize") el.removeAttribute("size");
      }
    });
  }

  function syncSelectToFont(selectEl, primaryFam) {
    if (!selectEl || !primaryFam) return;
    const low = primaryFam.toLowerCase();
    if (low === "auto") return;
    let matched = Array.from(selectEl.options).find((o) => primaryFontName(o.value).toLowerCase() === low || o.textContent.trim().toLowerCase() === low);
    if (!matched && selectEl === state.fontSelect) {
      matched = document.createElement("option");
      matched.value = primaryFam;
      matched.textContent = primaryFam;
      selectEl.appendChild(matched);
    }
    if (matched) selectEl.value = matched.value;
  }

  function syncHostFontSelect(primaryFam) {
    const famSel = document.getElementById("fontFamilySelect");
    if (famSel) syncSelectToFont(famSel, primaryFam);
  }

  function syncWorkspaceToolbarToSelection() {
    if (!state.active || !state.root) return;
    const sel = window.getSelection();
    let anchor = null;
    if (sel && sel.rangeCount > 0 && state.root.contains(sel.anchorNode)) {
      anchor = sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement;
    } else if (state.lastRange && state.root.contains(state.lastRange.startContainer)) {
      anchor = state.lastRange.startContainer.nodeType === 1 ? state.lastRange.startContainer : state.lastRange.startContainer.parentElement;
    }
    if (!anchor) return;

    const cs = getComputedStyle(anchor);
    const primary = primaryFontName(cs.fontFamily);
    if (primary && state.fontSelect) syncSelectToFont(state.fontSelect, primary);
    if (primary) syncHostFontSelect(primary);

    const pt = Math.round(parseFloat(cs.fontSize) * 0.75);
    if (Number.isFinite(pt) && pt >= 6 && pt <= 72) {
      if (state.fontSizeSelect) {
        const val = `${pt}pt`;
        let opt = Array.from(state.fontSizeSelect.options).find((o) => o.value === val);
        if (!opt) {
          opt = document.createElement("option");
          opt.value = val;
          opt.textContent = val;
          state.fontSizeSelect.appendChild(opt);
        }
        state.fontSizeSelect.value = val;
      }
      const hostSz = document.getElementById("mswFontSize");
      if (hostSz && document.activeElement !== hostSz) hostSz.value = String(pt);
    }

    const p = anchor.closest(".kkt-docx-p");
    const align = ((p && p.style.textAlign) || cs.textAlign || "left").toLowerCase();
    if (state.btnAlignL) state.btnAlignL.classList.toggle("kkt-ws-on", align === "left" || align === "start");
    if (state.btnAlignC) state.btnAlignC.classList.toggle("kkt-ws-on", align === "center");
    if (state.btnAlignR) state.btnAlignR.classList.toggle("kkt-ws-on", align === "right" || align === "end");
    if (state.btnJustify) state.btnJustify.classList.toggle("kkt-ws-on", align === "justify");
    const hostJustify = document.getElementById("mswJustify");
    if (hostJustify) hostJustify.classList.toggle("active", align === "justify");
  }

  function runExec(cmd, val = null) {
    restoreLastSelection();
    try {
      const affected = getActiveParagraphs();
      document.execCommand(cmd, false, val);
      affected.forEach((p) => { if (p && p.isConnected) p.dataset.kktFmtDirty = "1"; });
      saveSelectionIfInside();
      syncWorkspaceToolbarToSelection();
      scheduleMetaAndRepag();
    } catch (_) {}
  }

  function applyAlignmentToSelection(align) {
    const ps = getActiveParagraphs();
    if (!ps.length) return;
    ps.forEach((p) => {
      p.style.textAlign = align;
      p.querySelectorAll("div, p").forEach((el) => {
        if (el.style && el.style.textAlign) el.style.textAlign = "";
      });
      p.dataset.kktFmtDirty = "1";
    });
    saveSelectionIfInside();
    syncWorkspaceToolbarToSelection();
    scheduleMetaAndRepag();
  }

  function applyFontToAllParagraphs(fontCssStack) {
    if (!state.root) return;
    state.root.querySelectorAll(".kkt-docx-p").forEach((p) => {
      p.style.fontFamily = fontCssStack;
      clearInlineStyleOverrides(p, "fontFamily");
      p.dataset.kktFmtDirty = "1";
    });
    syncWorkspaceToolbarToSelection();
    scheduleMetaAndRepag();
  }

  function applySpanStyleToSelection(styleProp, value) {
    restoreLastSelection();
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !state.root || !state.root.contains(sel.anchorNode)) return;
    const r = sel.getRangeAt(0);
    if (r.collapsed) {
      const p = findCollapsedTargetParagraph(r);
      if (p) {
        p.style[styleProp] = value;
        if (styleProp === "fontFamily" || styleProp === "fontSize" || styleProp === "fontVariant") {
          clearInlineStyleOverrides(p, styleProp);
        }
        p.dataset.kktFmtDirty = "1";
      }
      syncWorkspaceToolbarToSelection();
      scheduleMetaAndRepag();
      return;
    }

    try {
      const paras = Array.from(state.root.querySelectorAll(".kkt-docx-p")).filter((p) => !p.querySelector(".kkt-docx-p"));
      const touchedNodes = [];
      for (const p of paras) {
        const sub = getSubRangeInParagraph(r, p);
        if (!sub) continue;
        const subTxt = sub.toString().replace(/\u00a0/g, " ");
        const pTxt = (p.textContent || "").replace(/\u00a0/g, " ");
        if (pTxt.length > 0 && subTxt.length >= pTxt.length) {
          p.style[styleProp] = value;
          if (styleProp === "fontFamily" || styleProp === "fontSize" || styleProp === "fontVariant") {
            clearInlineStyleOverrides(p, styleProp);
          }
          p.dataset.kktFmtDirty = "1";
          touchedNodes.push(p);
        } else {
          const frag = sub.extractContents();
          if (styleProp === "fontFamily" || styleProp === "fontSize" || styleProp === "fontVariant") {
            clearInlineStyleOverrides(frag, styleProp);
          }
          const span = document.createElement("span");
          span.style[styleProp] = value;
          span.appendChild(frag);
          sub.insertNode(span);
          p.dataset.kktFmtDirty = "1";
          touchedNodes.push(span);
        }
      }

      if (touchedNodes.length) {
        const nr = document.createRange();
        nr.setStartBefore(touchedNodes[0]);
        nr.setEndAfter(touchedNodes[touchedNodes.length - 1]);
        if (touchedNodes.length === 1) nr.selectNodeContents(touchedNodes[0]);
        sel.removeAllRanges();
        sel.addRange(nr);
      } else if (!r.commonAncestorContainer.closest?.(".kkt-docx-p") && !r.cloneContents().querySelector?.(".kkt-docx-p")) {
        const frag = r.extractContents();
        clearInlineStyleOverrides(frag, styleProp);
        const span = document.createElement("span");
        span.style[styleProp] = value;
        span.appendChild(frag);
        r.insertNode(span);
        const nr = document.createRange();
        nr.selectNodeContents(span);
        sel.removeAllRanges();
        sel.addRange(nr);
      }
      saveSelectionIfInside();
      syncWorkspaceToolbarToSelection();
      scheduleMetaAndRepag();
    } catch (_) {}
  }

  function stepFontSize(deltaPt) {
    restoreLastSelection();
    const sel = window.getSelection();
    const anchor = sel && sel.rangeCount ? (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement) : null;
    const curPx = anchor ? parseFloat(getComputedStyle(anchor).fontSize) : 16;
    const nextPt = Math.max(6, Math.min(72, Math.round(curPx * 0.75) + deltaPt));
    applySpanStyleToSelection("fontSize", `${nextPt}pt`);
  }

  function applyCaseTransform(mode) {
    restoreLastSelection();
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;
    const txt = sel.toString();
    if (!txt) return;
    let next = txt;
    if (/upper/i.test(mode)) next = txt.toUpperCase();
    else if (/lower/i.test(mode)) next = txt.toLowerCase();
    else if (/title|capital/i.test(mode)) next = txt.replace(/\b\w/g, (c) => c.toUpperCase());
    else if (/sentence/i.test(mode)) next = txt.toLowerCase().replace(/(^\s*\w|[.!?]\s+\w)/g, (c) => c.toUpperCase());
    document.execCommand("insertText", false, next);
    saveSelectionIfInside();
  }

  function insertHardPageBreakAtCaret() {
    const ps = getActiveParagraphs();
    const targetP = ps[ps.length - 1];
    if (!targetP || !targetP.parentElement) return;
    const newP = document.createElement("div");
    newP.className = "kkt-docx-p";
    newP.dataset.kktHardBreak = "1";
    newP.style.cssText = targetP.style.cssText;
    newP.innerHTML = "<span>\u00a0</span>";
    targetP.parentElement.insertBefore(newP, targetP.nextSibling);
    runRepaginate();
  }

  function createLivePage(sect, sectIdx, hf, pageNum, insertAfterIdx = -1, withRuler = false) {
    const isFirst = pageNum === 1 || (sectIdx > 0 && insertAfterIdx < 0);
    const outer = document.createElement("div");
    outer.className = "kkt-ws-page-outer";
    const rulerObj = withRuler ? createRuler(sect) : null;

    const page = document.createElement("div");
    page.className = "kkt-ws-page";
    page.style.width = `${sect.wPx.toFixed(2)}px`;
    page.style.height = `${sect.hPx.toFixed(2)}px`;
    page.style.padding = `${sect.topPx.toFixed(2)}px ${sect.rightPx.toFixed(2)}px ${sect.bottomPx.toFixed(2)}px ${sect.leftPx.toFixed(2)}px`;
    page.dataset.pageNum = String(pageNum);

    const badge = document.createElement("div");
    badge.className = "kkt-ws-page-badge";
    page.appendChild(badge);

    const makeHfDiv = (kind, html, slot, cssPos) => {
      const div = document.createElement("div");
      div.className = `kkt-ws-hf kkt-ws-${kind}`;
      div.dataset.kktHfSlot = slot;
      div.dataset.kktHfKind = kind;
      div.title = `Double-click to edit ${kind}`;
      div.style.cssText = cssPos;
      div.innerHTML = html || "";
      snapshotDomParas(div);
      return div;
    };

    const hdrSlot = `${sectIdx}:hdr:${isFirst && sect.titlePg ? "first" : "default"}`;
    const ftrSlot = `${sectIdx}:ftr:${isFirst && sect.titlePg ? "first" : "default"}`;
    const hdrHtml = isFirst ? hf.hdrFirst : hf.hdrDefault;
    const ftrHtml = isFirst ? hf.ftrFirst : hf.ftrDefault;

    if (hdrHtml || sect.headerPx > 0) {
      page.appendChild(makeHfDiv(
        "header", hdrHtml, hdrSlot,
        `top:${sect.headerPx.toFixed(2)}px;left:${sect.leftPx.toFixed(2)}px;right:${sect.rightPx.toFixed(2)}px;`
      ));
    }

    const content = document.createElement("div");
    content.className = "kkt-ws-content";
    content.setAttribute("contenteditable", "true");
    content.setAttribute("spellcheck", "true");
    const contentH = Math.max(40, sect.hPx - sect.topPx - sect.bottomPx);
    content.style.minHeight = `${contentH.toFixed(2)}px`;
    page.appendChild(content);

    if (ftrHtml || sect.footerPx > 0) {
      page.appendChild(makeHfDiv(
        "footer", ftrHtml, ftrSlot,
        `bottom:${sect.footerPx.toFixed(2)}px;left:${sect.leftPx.toFixed(2)}px;right:${sect.rightPx.toFixed(2)}px;`
      ));
    }

    outer.appendChild(page);

    const rec = {
      outer, page, content, contentH, sect, sectIdx, hf, pageNum, badge,
      pageNumNodes: Array.from(page.querySelectorAll(".kkt-docx-page-num")),
      numPagesNodes: Array.from(page.querySelectorAll(".kkt-docx-num-pages")),
      rulerOuter: rulerObj ? rulerObj.outer : null,
      ruler: rulerObj ? rulerObj.ruler : null
    };

    if (insertAfterIdx >= 0 && insertAfterIdx < state.pages.length - 1) {
      const refNode = state.pages[insertAfterIdx + 1].rulerOuter || state.pages[insertAfterIdx + 1].outer;
      if (rec.rulerOuter) state.pagesWrap.insertBefore(rec.rulerOuter, refNode);
      state.pagesWrap.insertBefore(outer, refNode);
      state.pages.splice(insertAfterIdx + 1, 0, rec);
    } else {
      if (rec.rulerOuter) state.pagesWrap.appendChild(rec.rulerOuter);
      state.pagesWrap.appendChild(outer);
      state.pages.push(rec);
    }
    return rec;
  }

  function scheduleMetaAndRepag() {
    clearTimeout(state.metaTimer);
    state.metaTimer = setTimeout(() => {
      updateMetaAndNumbers(true);
      if (state.outlineOpen) refreshOutline();
    }, 400);

    clearTimeout(state.repagTimer);
    state.repagTimer = setTimeout(runRepaginate, 520);
  }

  function addBlankPage() {
    if (!state.active || !state.pages.length) return;
    const idx = Math.max(0, Math.min(state.pages.length - 1, state.currentPageIdx));
    const cur = state.pages[idx];
    const newRec = createLivePage(cur.sect, cur.sectIdx, cur.hf, cur.pageNum + 1, idx, false);
    newRec.manualPage = true;
    newRec.page.dataset.kktManualPage = "1";

    const pDiv = document.createElement("div");
    pDiv.className = "kkt-docx-p";
    pDiv.dataset.kktHardBreak = "1";
    pDiv.style.cssText = 'text-align:left;margin-top:0pt;margin-bottom:0pt;line-height:1.15;font-family:"Times New Roman", Times, serif;font-size:12pt;color:#000000;';
    pDiv.innerHTML = "<span>\u00a0</span>";
    newRec.content.appendChild(pDiv);

    let num = state.pages[0]?.sect.pgNumStart || 1;
    let prevSect = -1;
    for (const p of state.pages) {
      if (p.sectIdx !== prevSect && p.sect.pgNumStart) num = p.sect.pgNumStart;
      p.pageNum = num++;
      prevSect = p.sectIdx;
    }

    applyZoom();
    updateMetaAndNumbers(true);
    state.currentPageIdx = idx + 1;
    updateHostStatusFast(newRec.pageNum, state.pages.length, null);
    newRec.outer.scrollIntoView({ behavior: "smooth", block: "start" });
    setTimeout(() => {
      newRec.content.focus();
      try {
        const r = document.createRange();
        r.setStart(pDiv, 0);
        r.collapse(true);
        const s = window.getSelection();
        s.removeAllRanges();
        s.addRange(r);
      } catch (_) {}
    }, 60);
    showToast(`Added Page ${newRec.pageNum} of ${state.pages.length}`);
  }

  function goToPage(idx) {
    if (!state.pages.length) return;
    const clamped = Math.max(0, Math.min(state.pages.length - 1, idx));
    state.currentPageIdx = clamped;
    const target = state.pages[clamped];
    if (state.scroll && target) {
      state.scroll.scrollTo({ top: Math.max(0, target.outer.offsetTop - 12), behavior: "smooth" });
    }
    updateHostStatusFast(target.pageNum, state.pages.length, null);
  }

  function runRepaginate() {
    if (!state.active || state.repaginating || state.isComposing || state.hfEditSlot || state.zoomMode === "web") return;
    state.repaginating = true;

    const prevScrollTop = state.scroll ? state.scroll.scrollTop : 0;
    const sel = window.getSelection();
    let saved = null;
    if (sel && sel.rangeCount > 0 && state.root.contains(sel.anchorNode)) {
      const r = sel.getRangeAt(0);
      saved = { sc: r.startContainer, so: r.startOffset, ec: r.endContainer, eo: r.endOffset };
    }

    let pagesChanged = false;
    let movedCaretEl = null;
    try {
      // 1. Push overflowing trailing elements forward
      for (let i = 0; i < state.pages.length; i++) {
        const p = state.pages[i];
        const topBase = p.content.getBoundingClientRect().top;
        const scale = p.page.getBoundingClientRect().width / Math.max(1, p.sect.wPx);
        const maxBottom = p.contentH * scale;
        let guard = 0;
        while (p.content.children.length > 1 && guard++ < 80) {
          const last = p.content.lastElementChild;
          if (!last) break;
          const forceNext = last.dataset && last.dataset.kktHardBreak === "1" && p.content.children.length > 1;
          if (!forceNext && last.getBoundingClientRect().bottom - topBase <= maxBottom + 3) break;
          let next = state.pages[i + 1];
          if (!next || next.sectIdx !== p.sectIdx || next.manualPage) {
            next = createLivePage(p.sect, p.sectIdx, p.hf, p.pageNum + 1, i, false);
            pagesChanged = true;
          }
          if (saved && (last === saved.sc || last.contains(saved.sc))) movedCaretEl = last;
          next.content.prepend(last);
        }
      }

      // 2. Pull back ONLY genuine overflow (never pull across hard breaks, saved Word breaks, or manual pages)
      for (let i = 0; i < state.pages.length - 1; i++) {
        const p = state.pages[i];
        const next = state.pages[i + 1];
        if (!next || next.sectIdx !== p.sectIdx || next.manualPage) continue;
        if (saved && next.content.contains(saved.sc)) continue;
        const scale = p.page.getBoundingClientRect().width / Math.max(1, p.sect.wPx);
        const maxBottom = p.contentH * scale;
        let guard = 0;
        while (next.content.children.length > 0 && guard++ < 60) {
          const cand = next.content.firstElementChild;
          if (!cand) break;
          if (cand.dataset && (cand.dataset.kktHardBreak === "1" || (state.useSavedBreaks && cand.dataset.kktSavedBreak === "1"))) break;
          p.content.appendChild(cand);
          const overflow = cand.getBoundingClientRect().bottom - p.content.getBoundingClientRect().top;
          if (overflow > maxBottom - 6 * scale) {
            next.content.prepend(cand);
            break;
          }
        }
      }

      // 3. Remove empty auto-overflow pages ONLY (never delete manual pages or the active caret page)
      for (let i = state.pages.length - 1; i > 0; i--) {
        const p = state.pages[i];
        if (p.manualPage) continue;
        if (saved && p.content.contains(saved.sc)) continue;
        const txt = (p.content.textContent || "").replace(/\u00a0/g, "").trim();
        if (!txt && !p.content.querySelector("img,table,.kkt-docx-txbx") && !p.page.querySelector(".kkt-ws-anchor")) {
          if (p.rulerOuter) p.rulerOuter.remove();
          p.outer.remove();
          state.pages.splice(i, 1);
          pagesChanged = true;
        }
      }

      let num = state.pages[0]?.sect.pgNumStart || 1;
      let prevSect = -1;
      for (const p of state.pages) {
        if (p.sectIdx !== prevSect && p.sect.pgNumStart) num = p.sect.pgNumStart;
        p.pageNum = num++;
        prevSect = p.sectIdx;
      }

      if (pagesChanged) applyZoom();
      updateMetaAndNumbers(true);
    } finally {
      if (saved && sel && document.contains(saved.sc) && document.contains(saved.ec)) {
        try {
          const nr = document.createRange();
          const maxS = saved.sc.nodeType === 3 ? saved.sc.length : saved.sc.childNodes.length;
          const maxE = saved.ec.nodeType === 3 ? saved.ec.length : saved.ec.childNodes.length;
          nr.setStart(saved.sc, Math.min(saved.so, maxS));
          nr.setEnd(saved.ec, Math.min(saved.eo, maxE));
          sel.removeAllRanges();
          sel.addRange(nr);
        } catch (_) {}
      }
      if (state.scroll) state.scroll.scrollTop = prevScrollTop;
      if (movedCaretEl && document.contains(movedCaretEl)) {
        movedCaretEl.scrollIntoView({ block: "nearest" });
      }
      state.repaginating = false;
    }
  }
  function enterHfEdit(hfEl) {
    exitHfEdit();
    const slot = hfEl.dataset.kktHfSlot;
    const kind = hfEl.dataset.kktHfKind;
    state.hfEditSlot = slot;
    state.root.classList.add("kkt-ws-hf-editing");
    hfEl.classList.add("kkt-ws-hf-active");
    hfEl.setAttribute("contenteditable", "true");
    hfEl.focus();
    const hint = document.createElement("div");
    hint.className = "kkt-ws-hf-hint";
    hint.textContent = `Editing ${kind} (Esc or double-click body to finish)`;
    hfEl.appendChild(hint);
  }

  function exitHfEdit() {
    if (!state.hfEditSlot || !state.root) return;
    state.root.querySelectorAll(".kkt-ws-hf-hint").forEach((n) => n.remove());
    state.root.querySelectorAll(".kkt-ws-hf-active").forEach((n) => {
      n.classList.remove("kkt-ws-hf-active");
      n.removeAttribute("contenteditable");
    });
    state.root.classList.remove("kkt-ws-hf-editing");
    state.hfEditSlot = null;
    for (const p of state.pages) {
      p.pageNumNodes = Array.from(p.page.querySelectorAll(".kkt-docx-page-num"));
      p.numPagesNodes = Array.from(p.page.querySelectorAll(".kkt-docx-num-pages"));
    }
    updateMetaAndNumbers(false);
  }

  function syncHfSlot(sourceEl) {
    const slot = sourceEl.dataset.kktHfSlot;
    if (!slot || !state.root) return;
    const clone = sourceEl.cloneNode(true);
    clone.querySelectorAll(".kkt-ws-hf-hint").forEach((n) => n.remove());
    const cleanHtml = clone.innerHTML;
    state.root.querySelectorAll(`.kkt-ws-hf[data-kkt-hf-slot="${slot}"]`).forEach((other) => {
      if (other !== sourceEl) other.innerHTML = cleanHtml;
    });
    sourceEl.querySelectorAll("[data-kkt-part]").forEach((p) => state.editedParts.add(p.dataset.kktPart));
  }

  // Round-trip Save .docx
  function extractInlineRunsFromDom(domP) {
    const runs = [];
    function walk(node, fmt) {
      if (node.nodeType === 3) {
        const txt = (node.nodeValue || "").replace(/\u00a0/g, " ");
        if (txt) runs.push({ kind: "text", text: txt, ...fmt });
        return;
      }
      if (node.nodeType !== 1) return;
      const tag = node.tagName.toLowerCase();
      if (tag === "br") { runs.push({ kind: "br" }); return; }
      if (node.dataset && node.dataset.kktTab === "1") { runs.push({ kind: "tab" }); return; }
      if (node.dataset && node.dataset.kktMarker === "1") return;
      const cs = getComputedStyle(node);
      const next = { ...fmt };
      if (tag === "b" || tag === "strong" || Number(cs.fontWeight) >= 600) next.bold = true;
      else if (node.style && node.style.fontWeight && Number(node.style.fontWeight) < 600) next.bold = false;
      if (tag === "i" || tag === "em" || cs.fontStyle === "italic") next.italic = true;
      if (tag === "u" || node.classList.contains("kkt-ws-u") || (cs.textDecorationLine || "").includes("underline")) next.underline = true;
      if (tag === "s" || tag === "strike" || node.classList.contains("kkt-ws-s") || (cs.textDecorationLine || "").includes("line-through")) next.strike = true;
      if (node.style && node.style.color) next.colorHex = rgbCssToHex(node.style.color);
      if (node.style && node.style.fontSize) {
        const mPt = node.style.fontSize.match(/([\d.]+)pt/i);
        const mPx = node.style.fontSize.match(/([\d.]+)px/i);
        if (mPt) next.szHalfPt = Math.round(Number(mPt[1]) * 2);
        else if (mPx) next.szHalfPt = Math.round(Number(mPx[1]) * 0.75 * 2);
      }
      if (tag === "font" && node.hasAttribute("face")) {
        const faceFam = primaryFontName(node.getAttribute("face"));
        if (faceFam) next.fontFamily = faceFam;
      }
      if (node.style && node.style.fontFamily) {
        const firstFam = primaryFontName(node.style.fontFamily);
        if (firstFam) next.fontFamily = firstFam;
      }
      for (const ch of node.childNodes) walk(ch, next);
    }
    walk(domP, { bold: false, italic: false, underline: false, strike: false, colorHex: null, szHalfPt: null, fontFamily: null });
    return runs;
  }

  function setRFontsOnRPr(xmlDoc, rPrEl, fontName) {
    const clean = primaryFontName(fontName);
    if (!clean || !rPrEl) return;
    let rf = child(rPrEl, "rFonts");
    if (!rf) {
      rf = xmlDoc.createElementNS(W_NS, "w:rFonts");
      const rStyle = child(rPrEl, "rStyle");
      if (rStyle && rStyle.nextSibling) rPrEl.insertBefore(rf, rStyle.nextSibling);
      else if (rStyle) rPrEl.appendChild(rf);
      else rPrEl.prepend(rf);
    }
    for (const thAttr of ["asciiTheme", "hAnsiTheme", "eastAsiaTheme", "cstheme", "csTheme"]) {
      rf.removeAttributeNS(W_NS, thAttr);
      rf.removeAttribute("w:" + thAttr);
      rf.removeAttribute(thAttr);
    }
    rf.setAttributeNS(W_NS, "w:ascii", clean);
    rf.setAttributeNS(W_NS, "w:hAnsi", clean);
    rf.setAttributeNS(W_NS, "w:cs", clean);
  }

  function upsertXmlPPrJc(xmlDoc, pEl, cssAlign) {
    if (!pEl || !cssAlign) return;
    const low = String(cssAlign).trim().toLowerCase();
    const jcMap = { left: "left", start: "left", center: "center", right: "right", end: "right", justify: "both", both: "both" };
    const val = jcMap[low];
    if (!val) return;
    let pPrEl = child(pEl, "pPr");
    if (!pPrEl) {
      pPrEl = xmlDoc.createElementNS(W_NS, "w:pPr");
      pEl.prepend(pPrEl);
    }
    let jcEl = child(pPrEl, "jc");
    if (!jcEl) {
      jcEl = xmlDoc.createElementNS(W_NS, "w:jc");
      const afterJc = new Set(["textDirection", "textAlignment", "textboxTightWrap", "outlineLvl", "divId", "cnfStyle", "rPr", "sectPr", "pPrChange"]);
      const refNode = Array.from(pPrEl.children).find((c) => afterJc.has(ln(c)));
      if (refNode) pPrEl.insertBefore(jcEl, refNode);
      else pPrEl.appendChild(jcEl);
    }
    jcEl.setAttributeNS(W_NS, "w:val", val);
  }

  function appendRunsToXmlP(xmlDoc, pEl, runs, baseRPrClone) {
    for (const rn of runs) {
      const rEl = xmlDoc.createElementNS(W_NS, "w:r");
      if (rn.kind === "br") { rEl.appendChild(xmlDoc.createElementNS(W_NS, "w:br")); pEl.appendChild(rEl); continue; }
      if (rn.kind === "tab") { rEl.appendChild(xmlDoc.createElementNS(W_NS, "w:tab")); pEl.appendChild(rEl); continue; }
      const rPr = baseRPrClone ? baseRPrClone.cloneNode(true) : xmlDoc.createElementNS(W_NS, "w:rPr");
      const setBool = (tag, on) => {
        const old = child(rPr, tag);
        if (old) old.remove();
        if (on) rPr.appendChild(xmlDoc.createElementNS(W_NS, "w:" + tag));
      };
      setBool("b", rn.bold);
      setBool("i", rn.italic);
      setBool("strike", rn.strike);
      const oldU = child(rPr, "u");
      if (oldU) oldU.remove();
      if (rn.underline) {
        const uEl = xmlDoc.createElementNS(W_NS, "w:u");
        uEl.setAttributeNS(W_NS, "w:val", "single");
        rPr.appendChild(uEl);
      }
      if (rn.colorHex) {
        const oldC = child(rPr, "color");
        if (oldC) oldC.remove();
        const cEl = xmlDoc.createElementNS(W_NS, "w:color");
        cEl.setAttributeNS(W_NS, "w:val", rn.colorHex);
        rPr.appendChild(cEl);
      }
      if (rn.szHalfPt) {
        for (const t of ["sz", "szCs"]) {
          const oldS = child(rPr, t);
          if (oldS) oldS.remove();
          const sEl = xmlDoc.createElementNS(W_NS, "w:" + t);
          sEl.setAttributeNS(W_NS, "w:val", String(rn.szHalfPt));
          rPr.appendChild(sEl);
        }
      }
      if (rn.fontFamily) {
        setRFontsOnRPr(xmlDoc, rPr, rn.fontFamily);
      }
      if (rPr.children.length > 0) rEl.appendChild(rPr);

      const tEl = xmlDoc.createElementNS(W_NS, "w:t");
      tEl.setAttributeNS(XML_NS, "xml:space", "preserve");
      tEl.textContent = rn.text;
      rEl.appendChild(tEl);
      pEl.appendChild(rEl);
    }
  }

  async function saveDocx() {
    if (!state.zip || !state.xmlDocs.size) { showToast("No DOCX loaded."); return; }
    const saveZip = await JSZip.loadAsync(state.rawBuffer);
    const touchedParts = new Set();
    const seenPids = new Set();
    let updatedCount = 0;

    const patchContainers = (domNodes, partFilter) => {
      let lastAnchorP = null;
      for (const domP of domNodes) {
        const pid = domP.dataset.kktPid;
        const curText = (domP.textContent || "").replace(/\u00a0/g, " ");
        if (pid && state.paraMap.has(pid)) {
          seenPids.add(pid);
          const entry = state.paraMap.get(pid);
          if (partFilter && entry.partPath !== partFilter) continue;
          lastAnchorP = entry.pEl;
          const normCur = curText.replace(/\s+$/g, "");
          const normOrig = entry.origText.replace(/\u00a0/g, " ").replace(/\s+$/g, "");
          const curAlign = (domP.style.textAlign || "").toLowerCase();
          const alignChanged = !!curAlign && curAlign !== (entry.origAlign || "left").toLowerCase();
          const htmlChanged = entry.origHtml !== undefined && domP.innerHTML !== entry.origHtml;
          const curFont = primaryFontName(domP.style.fontFamily || "");
          const fontChanged = !!curFont && curFont.toLowerCase() !== (entry.origFont || "").toLowerCase();
          const fmtDirty = domP.dataset.kktFmtDirty === "1";
          const formatOrAlignChanged = fmtDirty || alignChanged || htmlChanged || fontChanged;
          if (normCur === normOrig && !formatOrAlignChanged) continue;

          if (entry.hasSpecial) {
            let effectiveCurText = curText;
            const markerEl = domP.querySelector('[data-kkt-marker="1"]');
            if (markerEl) {
              const mTxt = (markerEl.textContent || "").replace(/\u00a0/g, " ");
              if (effectiveCurText.startsWith(mTxt)) {
                effectiveCurText = effectiveCurText.slice(mTxt.length);
              }
            }
            const effNormCur = effectiveCurText.replace(/\s+$/g, "");
            const textChanged = effNormCur !== normOrig;
            let didUpdateSpecial = false;

            if (textChanged) {
              const tNodes = [];
              const q = [entry.pEl];
              while (q.length) {
                const n = q.shift();
                if (ln(n) === "t") tNodes.push(n);
                else for (const ch of n.children) q.push(ch);
              }
              if (tNodes.length > 0) {
                tNodes[0].setAttributeNS(XML_NS, "xml:space", "preserve");
                tNodes[0].textContent = effectiveCurText;
                for (let k = 1; k < tNodes.length; k++) tNodes[k].textContent = "";
                entry.origText = effectiveCurText;
                didUpdateSpecial = true;
              }
            }

            if (formatOrAlignChanged) {
              if (domP.style.textAlign) {
                upsertXmlPPrJc(entry.xmlDoc, entry.pEl, domP.style.textAlign);
                didUpdateSpecial = true;
              }
              const domRuns = extractInlineRunsFromDom(domP).filter((rn) => rn.kind === "text");
              const domFonts = Array.from(new Set(domRuns.map((rn) => rn.fontFamily).filter(Boolean)));
              const fallbackFont = primaryFontName(domP.style.fontFamily || "");
              const targetFont = domFonts.length === 1 ? domFonts[0] : (fallbackFont || domFonts[0] || "");
              const domSizes = Array.from(new Set(domRuns.map((rn) => rn.szHalfPt).filter(Boolean)));
              const targetSz = domSizes.length === 1 ? domSizes[0] : null;

              if (targetFont || targetSz) {
                const rNodes = [];
                const rq = [entry.pEl];
                while (rq.length) {
                  const n = rq.shift();
                  const tag = ln(n);
                  if (tag === "r") rNodes.push(n);
                  else if (tag !== "pPr") {
                    for (const ch of n.children) rq.push(ch);
                  }
                }
                let runCursor = 0;
                for (const rEl of rNodes) {
                  let rFont = targetFont;
                  if (domFonts.length > 1) {
                    const rText = Array.from(rEl.children).filter((c) => ln(c) === "t").map((t) => t.textContent || "").join("");
                    if (rText) {
                      const matchIdx = domRuns.findIndex((rn, idx) => idx >= runCursor && rn.text && (rn.text.includes(rText) || rText.includes(rn.text)));
                      if (matchIdx >= 0) {
                        rFont = domRuns[matchIdx].fontFamily || rFont;
                        runCursor = matchIdx;
                      }
                    }
                  }
                  let rPr = child(rEl, "rPr");
                  if (!rPr) {
                    rPr = entry.xmlDoc.createElementNS(W_NS, "w:rPr");
                    rEl.prepend(rPr);
                  }
                  if (rFont) setRFontsOnRPr(entry.xmlDoc, rPr, rFont);
                  if (targetSz && (domP.style.fontSize || domP.dataset.kktFmtDirty === "1")) {
                    for (const t of ["sz", "szCs"]) {
                      const oldS = child(rPr, t);
                      if (oldS) oldS.remove();
                      const sEl = entry.xmlDoc.createElementNS(W_NS, "w:" + t);
                      sEl.setAttributeNS(W_NS, "w:val", String(targetSz));
                      rPr.appendChild(sEl);
                    }
                  }
                }
                if (targetFont) {
                  const pPrEl = child(entry.pEl, "pPr");
                  if (pPrEl) {
                    let pRPr = child(pPrEl, "rPr");
                    if (!pRPr) {
                      pRPr = entry.xmlDoc.createElementNS(W_NS, "w:rPr");
                      const sectPr = child(pPrEl, "sectPr");
                      if (sectPr) pPrEl.insertBefore(pRPr, sectPr);
                      else pPrEl.appendChild(pRPr);
                    }
                    setRFontsOnRPr(entry.xmlDoc, pRPr, targetFont);
                  }
                }
                didUpdateSpecial = true;
              }
            }

            if (didUpdateSpecial) {
              entry.origHtml = domP.innerHTML;
              if (domP.style.textAlign) entry.origAlign = domP.style.textAlign.toLowerCase();
              if (domP.style.fontFamily) entry.origFont = primaryFontName(domP.style.fontFamily);
              delete domP.dataset.kktFmtDirty;
              touchedParts.add(entry.partPath);
              updatedCount++;
            }
          } else {
            if (domP.style.textAlign) {
              upsertXmlPPrJc(entry.xmlDoc, entry.pEl, domP.style.textAlign);
            }
            const firstR = child(entry.pEl, "r");
            const baseRPr = child(firstR, "rPr")?.cloneNode(true) || null;
            for (const ch of Array.from(entry.pEl.children)) if (ln(ch) !== "pPr") ch.remove();
            const domRuns = extractInlineRunsFromDom(domP);
            appendRunsToXmlP(entry.xmlDoc, entry.pEl, domRuns, baseRPr);
            if (!domRuns.some((rn) => rn.kind === "text") && domP.style.fontFamily) {
              let pPrEl = child(entry.pEl, "pPr");
              if (!pPrEl) { pPrEl = entry.xmlDoc.createElementNS(W_NS, "w:pPr"); entry.pEl.prepend(pPrEl); }
              let pRPr = child(pPrEl, "rPr");
              if (!pRPr) {
                pRPr = entry.xmlDoc.createElementNS(W_NS, "w:rPr");
                const sectPr = child(pPrEl, "sectPr");
                if (sectPr) pPrEl.insertBefore(pRPr, sectPr);
                else pPrEl.appendChild(pRPr);
              }
              setRFontsOnRPr(entry.xmlDoc, pRPr, domP.style.fontFamily);
            }
            entry.origText = curText;
            entry.origHtml = domP.innerHTML;
            if (domP.style.textAlign) entry.origAlign = domP.style.textAlign.toLowerCase();
            if (domP.style.fontFamily) entry.origFont = primaryFontName(domP.style.fontFamily);
            delete domP.dataset.kktFmtDirty;
            touchedParts.add(entry.partPath);
            updatedCount++;
          }
        } else if (lastAnchorP && lastAnchorP.parentNode && curText.trim().length > 0) {
          const ownerDoc = lastAnchorP.ownerDocument;
          const newP = ownerDoc.createElementNS(W_NS, "w:p");
          const prevPPr = child(lastAnchorP, "pPr");
          if (prevPPr) {
            const pPrClone = prevPPr.cloneNode(true);
            const sp = child(pPrClone, "sectPr");
            if (sp) sp.remove();
            if (domP.dataset && domP.dataset.kktHardBreak === "1" && !child(pPrClone, "pageBreakBefore")) pPrClone.appendChild(ownerDoc.createElementNS(W_NS, "w:pageBreakBefore"));
            newP.appendChild(pPrClone);
          }
          if (domP.style && domP.style.textAlign) {
            upsertXmlPPrJc(ownerDoc, newP, domP.style.textAlign);
          }
          appendRunsToXmlP(ownerDoc, newP, extractInlineRunsFromDom(domP), null);
          lastAnchorP.parentNode.insertBefore(newP, lastAnchorP.nextSibling);
          lastAnchorP = newP;
          touchedParts.add(partFilter || state.docPath);
          updatedCount++;
        }
      }
    };

    const bodyDomPs = [];
    for (const p of state.pages) bodyDomPs.push(...p.content.querySelectorAll(".kkt-docx-p"));
    patchContainers(bodyDomPs, state.docPath);

    const seenSlots = new Set();
    state.root.querySelectorAll(".kkt-ws-hf").forEach((hfEl) => {
      const slot = hfEl.dataset.kktHfSlot;
      if (seenSlots.has(slot)) return;
      seenSlots.add(slot);
      const hfPs = Array.from(hfEl.querySelectorAll(".kkt-docx-p"));
      const firstPart = hfPs.find((p) => p.dataset.kktPart)?.dataset.kktPart;
      if (firstPart && state.editedParts.has(firstPart)) patchContainers(hfPs, firstPart);
    });

    for (const [pid, entry] of state.paraMap.entries()) {
      if (entry.partPath !== state.docPath) continue;
      if (!seenPids.has(pid) && !entry.hasSpecial && entry.pEl.parentNode) {
        const hasSect = !!child(child(entry.pEl, "pPr"), "sectPr");
        if (hasSect) {
          for (const ch of Array.from(entry.pEl.children)) if (ln(ch) !== "pPr") ch.remove();
        } else {
          entry.pEl.remove();
        }
        touchedParts.add(entry.partPath);
        updatedCount++;
      }
    }

    for (const partPath of touchedParts) {
      const xmlDoc = state.xmlDocs.get(partPath);
      if (xmlDoc) saveZip.file(partPath, xmlSer.serializeToString(xmlDoc));
    }

    const blob = await saveZip.generateAsync({
      type: "blob",
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    });
    const outName = state.fileName.replace(/\.docx$/i, "") + "-edited.docx";
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = outName;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2500);
    showToast(updatedCount > 0 ? `Saved ${outName} (${updatedCount} edit(s))` : `Saved ${outName}`);
  }

  function printExact() {
    exitHfEdit();
    if (!state.pages.length) return;
    document.getElementById("kkt-ws-print-area")?.remove();
    document.getElementById("kkt-ws-print-page-style")?.remove();

    const firstSect = state.pages[0].sect;
    const pStyle = document.createElement("style");
    pStyle.id = "kkt-ws-print-page-style";
    pStyle.textContent = `@media print { @page { size: ${firstSect.wPx.toFixed(1)}px ${firstSect.hPx.toFixed(1)}px; margin: 0; } }`;
    document.head.appendChild(pStyle);

    const area = document.createElement("div");
    area.id = "kkt-ws-print-area";
    for (const p of state.pages) {
      const clone = p.page.cloneNode(true);
      clone.classList.remove("kkt-ws-active-page");
      clone.style.transform = "none";
      clone.querySelectorAll("[contenteditable]").forEach((n) => n.removeAttribute("contenteditable"));
      area.appendChild(clone);
    }
    document.body.appendChild(area);
    document.body.classList.add("kkt-ws-printing");

    const cleanup = () => {
      document.body.classList.remove("kkt-ws-printing");
      area.remove();
      pStyle.remove();
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    window.print();
    setTimeout(cleanup, 30000);
  }

  function buildWorkspaceChrome() {
    const root = document.createElement("div");
    root.id = "kkt-ws-root";

    const bar = document.createElement("div");
    bar.className = "kkt-ws-bar";

    const mkBtn = (label, title, onClick, cls = "") => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `kkt-ws-btn ${cls}`.trim();
      b.textContent = label;
      b.title = title;
      b.addEventListener("mousedown", (ev) => ev.preventDefault());
      b.addEventListener("click", (ev) => { b.blur(); onClick(ev); });
      return b;
    };

    const sep = () => { const s = document.createElement("span"); s.className = "kkt-ws-sep"; return s; };

    const fileSpan = document.createElement("span");
    fileSpan.className = "kkt-ws-file";
    fileSpan.textContent = state.fileName;
    const metaSpan = document.createElement("span");
    metaSpan.className = "kkt-ws-meta";
    metaSpan.textContent = "Loading...";

    const fontSelect = document.createElement("select");
    fontSelect.className = "kkt-ws-select kkt-ws-font-select";
    fontSelect.setAttribute("aria-label", "Font family");
    fontSelect.title = "Font Family";
    [
      "Times New Roman",
      "Calibri",
      "Arial",
      "Georgia",
      "Cambria",
      "Courier New",
      "Verdana",
      "Inter"
    ].forEach((fam) => {
      const opt = document.createElement("option");
      opt.value = fam;
      opt.textContent = fam;
      opt.style.fontFamily = fontStack(fam);
      fontSelect.appendChild(opt);
    });
    fontSelect.addEventListener("change", () => {
      const fam = primaryFontName(fontSelect.value);
      if (!fam || fam.toLowerCase() === "auto") return;
      applySpanStyleToSelection("fontFamily", fontStack(fam));
      syncHostFontSelect(fam);
    });

    const fontSizeSelect = document.createElement("select");
    fontSizeSelect.className = "kkt-ws-select kkt-ws-size-select";
    fontSizeSelect.setAttribute("aria-label", "Font size");
    fontSizeSelect.title = "Font Size";
    [9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 32, 36].forEach((pt) => {
      const opt = document.createElement("option");
      opt.value = `${pt}pt`;
      opt.textContent = `${pt}pt`;
      fontSizeSelect.appendChild(opt);
    });
    fontSizeSelect.value = "12pt";
    fontSizeSelect.addEventListener("change", () => {
      if (!fontSizeSelect.value) return;
      applySpanStyleToSelection("fontSize", fontSizeSelect.value);
      const hostSz = document.getElementById("mswFontSize");
      if (hostSz) hostSz.value = String(parseInt(fontSizeSelect.value, 10));
    });

    state.fontSelect = fontSelect;
    state.fontSizeSelect = fontSizeSelect;

    bar.appendChild(fileSpan);
    bar.appendChild(metaSpan);
    bar.appendChild(sep());
    bar.appendChild(fontSelect);
    bar.appendChild(fontSizeSelect);
    bar.appendChild(sep());
    bar.appendChild(mkBtn("B", "Bold (Ctrl+B)", () => runExec("bold")));
    bar.appendChild(mkBtn("I", "Italic (Ctrl+I)", () => runExec("italic")));
    bar.appendChild(mkBtn("U", "Underline (Ctrl+U)", () => runExec("underline")));
    bar.appendChild(mkBtn("S", "Strikethrough", () => runExec("strikeThrough")));
    bar.appendChild(sep());
    state.btnAlignL = mkBtn("L", "Align Left", () => applyAlignmentToSelection("left"));
    state.btnAlignC = mkBtn("C", "Align Center", () => applyAlignmentToSelection("center"));
    state.btnAlignR = mkBtn("R", "Align Right", () => applyAlignmentToSelection("right"));
    state.btnJustify = mkBtn("J", "Justify", () => applyAlignmentToSelection("justify"));
    bar.appendChild(state.btnAlignL);
    bar.appendChild(state.btnAlignC);
    bar.appendChild(state.btnAlignR);
    bar.appendChild(state.btnJustify);
    bar.appendChild(sep());
    bar.appendChild(mkBtn("\u21a9", "Undo", () => runExec("undo")));
    bar.appendChild(mkBtn("\u21aa", "Redo", () => runExec("redo")));

    const spacer = document.createElement("span");
    spacer.className = "kkt-ws-spacer";
    bar.appendChild(spacer);

    const brkLbl = document.createElement("label");
    brkLbl.className = "kkt-ws-chk";
    const brkChk = document.createElement("input");
    brkChk.type = "checkbox";
    brkChk.checked = state.useSavedBreaks;
    brkChk.onchange = () => {
      state.useSavedBreaks = brkChk.checked;
      if (state.rawBuffer) openDocxInWorkspace(state.rawBuffer, state.fileName, { useSavedBreaks: state.useSavedBreaks });
    };
    brkLbl.appendChild(brkChk);
    brkLbl.appendChild(document.createTextNode("Breaks"));
    bar.appendChild(brkLbl);

    state.btnPage = mkBtn("Full Page", "A4 Full Page", () => setViewMode("page"));
    state.btnFit  = mkBtn("Fit", "Fit Width", () => setViewMode("width"));
    state.btn100  = mkBtn("100%", "Actual Size (100%)", () => setViewMode("manual", 1));
    state.btnZen  = mkBtn("Zen", "Toggle Focus / Zen Mode", () => toggleZen());

    bar.appendChild(state.btnPage);
    bar.appendChild(state.btnFit);
    bar.appendChild(state.btn100);
    bar.appendChild(state.btnZen);
    bar.appendChild(mkBtn("+ Page", "Add a new blank page", addBlankPage));
    bar.appendChild(mkBtn("Open", "Open another .docx", openPicker));
    bar.appendChild(mkBtn("Save .docx", "Download edited .docx", saveDocx, "kkt-ws-primary"));
    bar.appendChild(mkBtn("PDF", "Print or Save exact PDF", printExact));
    bar.appendChild(mkBtn("Exit", "Return to classic MPM editor", closeWorkspace));

    const body = document.createElement("div");
    body.className = "kkt-ws-body";

    const outline = document.createElement("aside");
    outline.className = "kkt-ws-outline";
    const outHdr = document.createElement("div");
    outHdr.className = "kkt-ws-outline-hdr";
    outHdr.innerHTML = '<span>Document Outline</span>';
    const outClose = document.createElement("button");
    outClose.type = "button";
    outClose.className = "kkt-ws-btn";
    outClose.textContent = "\u00d7";
    outClose.onclick = () => toggleOutline(false);
    outHdr.appendChild(outClose);
    const outList = document.createElement("div");
    outList.className = "kkt-ws-outline-list";
    outline.appendChild(outHdr);
    outline.appendChild(outList);

    const scroll = document.createElement("div");
    scroll.className = "kkt-ws-scroll";
    const wrap = document.createElement("div");
    wrap.className = "kkt-ws-pages-wrap";
    scroll.appendChild(wrap);

    body.appendChild(outline);
    body.appendChild(scroll);
    root.appendChild(bar);
    root.appendChild(body);

    state.root = root;
    state.scroll = scroll;
    state.pagesWrap = wrap;
    state.outlineList = outList;
    state.barTitle = fileSpan;
    state.barMeta = metaSpan;

    // rAF-throttled scroll page tracker (ZERO innerText / ZERO full-DOM scans)
    scroll.addEventListener("scroll", () => {
      if (state.scrollRaf) return;
      state.scrollRaf = requestAnimationFrame(() => {
        state.scrollRaf = 0;
        if (!state.pages.length) return;
        const sTop = scroll.scrollTop + 90;
        let bestIdx = 0;
        for (let i = 0; i < state.pages.length; i++) {
          if (state.pages[i].outer.offsetTop <= sTop) bestIdx = i;
          else break;
        }
        if (bestIdx !== state.currentPageIdx) {
          state.currentPageIdx = bestIdx;
          updateHostStatusFast(state.pages[bestIdx]?.pageNum || (bestIdx + 1), state.pages.length, null);
        }
      });
    }, { passive: true });

    root.addEventListener("input", (ev) => {
      const hf = ev.target.closest(".kkt-ws-hf");
      if (hf) { syncHfSlot(hf); return; }
      scheduleMetaAndRepag();
    });

    root.addEventListener("compositionstart", () => { state.isComposing = true; });
    root.addEventListener("compositionend", () => { state.isComposing = false; scheduleMetaAndRepag(); });

    root.addEventListener("dblclick", (ev) => {
      const hf = ev.target.closest(".kkt-ws-hf");
      if (hf) { ev.stopPropagation(); enterHfEdit(hf); }
      else if (state.hfEditSlot && ev.target.closest(".kkt-ws-content")) exitHfEdit();
    });

    root.addEventListener("focusin", (ev) => {
      const pg = ev.target.closest(".kkt-ws-page");
      if (pg) {
        root.querySelectorAll(".kkt-ws-active-page").forEach((n) => n.classList.remove("kkt-ws-active-page"));
        pg.classList.add("kkt-ws-active-page");
        const idx = state.pages.findIndex((x) => x.page === pg);
        if (idx >= 0 && idx !== state.currentPageIdx) {
          state.currentPageIdx = idx;
          updateHostStatusFast(state.pages[idx]?.pageNum || (idx + 1), state.pages.length, null);
        }
      }
    });

    root.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        if (state.hfEditSlot) { ev.preventDefault(); exitHfEdit(); }
        else if (state.zenMode) { ev.preventDefault(); toggleZen(false); }
      } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "s") {
        ev.preventDefault(); saveDocx();
      } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "p") {
        ev.preventDefault(); printExact();
      } else if (ev.key === "Tab" && ev.target.closest(".kkt-ws-content, .kkt-ws-hf")) {
        ev.preventDefault();
        document.execCommand("insertHTML", false, '<span class="kkt-docx-tab" data-kkt-tab="1" style="display:inline-block;width:36pt;vertical-align:baseline;">\u00a0</span>');
      }
    });
  }

  // Lightweight Host Tool Bridge
  function bindHostIntegration() {
    const onSelChange = () => {
      if (!state.active) return;
      saveSelectionIfInside();
      syncWorkspaceToolbarToSelection();
    };
    document.addEventListener("selectionchange", onSelChange);
        state.cleanupFns.push(() => document.removeEventListener("selectionchange", onSelChange));

    const onDocKeyWs = (ev) => {
      if (!state.active || !state.root) return;
      const t = ev.target;
      const inEditable = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
      if (ev.code === "Space" && !ev.ctrlKey && !ev.metaKey && !ev.altKey && !inEditable) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        goToPage(state.currentPageIdx + (ev.shiftKey ? -1 : 1));
      } else if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey) && inEditable && state.root.contains(t)) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        addBlankPage();
      }
    };
    document.addEventListener("keydown", onDocKeyWs, true);
    state.cleanupFns.push(() => document.removeEventListener("keydown", onDocKeyWs, true));

    // Only keep selection for formatting buttons in the LOWER ribbon strip (never block tabs or top bar!)
    const onMouseDown = (ev) => {
      if (!state.active || !state.root || state.root.contains(ev.target)) return;
      const btn = ev.target.closest("button");
      if (!btn) return;
      const txt = (btn.textContent || "").replace(/\s+/g, " ").trim();
      if (RIBBON_TAB_RE.test(txt)) return; // Always allow Home/Insert/Layout/Review/View/PDF Studio tabs natively
      const r = btn.getBoundingClientRect();
      if (r.top < 78 || r.top > 265) return; // Never touch top header bar or ribbon tab strip
      const ae = document.activeElement;
      if (ae && state.root.contains(ae)) ev.preventDefault();
    };
    document.addEventListener("mousedown", onMouseDown, true);
    state.cleanupFns.push(() => document.removeEventListener("mousedown", onMouseDown, true));

    const onDocClick = (ev) => {
      if (!state.active || !state.root || state.root.contains(ev.target)) return;
      if (ev.target.closest("#kkt-docx-pill, #kkt-pptx-pill")) return;

      const btn = ev.target.closest("button, [role='button'], .ribbon-btn, .view-btn");
      if (!btn) return;

      const txt = (btn.textContent || "").replace(/\s+/g, " ").trim();
      // 1. NEVER intercept Ribbon Tabs (Home, Insert, Layout, Review, View, PDF Studio)
      if (RIBBON_TAB_RE.test(txt)) return;

      const lowTxt = txt.toLowerCase();
      const title = (btn.title || btn.getAttribute("aria-label") || "").toLowerCase();
      const onclk = (btn.getAttribute("onclick") || "").toLowerCase();
      const idCls = `${btn.id || ""} ${btn.className || ""}`.toLowerCase();
      const sig = `${lowTxt} | ${title} | ${onclk} | ${idCls}`;
      const r = btn.getBoundingClientRect();
      const inTopBar = r.top < 54;
      const inRibbonBody = (r.top >= 54 && r.top <= 265) || !!btn.closest("#editRibbon");
      const inLeftSidebar = r.left < 245 && r.top >= 54;
      const inZoomZone = (r.left > window.innerWidth * 0.72 && r.top > window.innerHeight - 150) ||
                         (r.top > window.innerHeight - 48 && r.left > window.innerWidth * 0.65);

      // 2. Top-bar Home icon (house button) or NEW Word/PDF/PPT -> cleanly exit workspace so Kaakitham opens Home/new doc
      if (inTopBar) {
        if (/home|dashboard|start/.test(sig) || /^(word|pdf|ppt)$/i.test(txt)) {
          closeWorkspace();
          return; // Let Kaakitham's click run immediately
        }
        if (/^export pdf$/i.test(txt)) {
          ev.preventDefault(); ev.stopImmediatePropagation();
          printExact();
          return;
        }
        if (/(^|\W)undo(\W|$)/.test(sig) && !/redo/.test(sig)) {
          ev.preventDefault(); ev.stopImmediatePropagation();
          runExec("undo");
          return;
        }
        if (/(^|\W)redo(\W|$)/.test(sig)) {
          ev.preventDefault(); ev.stopImmediatePropagation();
          runExec("redo");
          return;
        }
        return;
      }

      // 3. View ribbon tools (stop hidden MPM handler so right sidebar never collapses!)
      if (inRibbonBody) {
        const stop = () => { ev.preventDefault(); ev.stopImmediatePropagation(); };

        if (/^a4 full page$/i.test(txt) || /full\s*page/i.test(lowTxt)) { stop(); setViewMode("page"); return; }
        if (/^fit width$/i.test(txt)) { stop(); setViewMode("width"); return; }
        if (/^print layout$/i.test(txt)) { stop(); setViewMode("fit"); return; }
        if (/^web layout$/i.test(txt)) { stop(); setViewMode("web"); return; }
        if (/^show ruler$/i.test(txt) || /\bruler\b/.test(lowTxt)) { stop(); toggleRuler(); return; }
        if (/^outline pane$/i.test(txt)) { stop(); toggleOutline(); return; }
        if (/^focus\s*\/\s*zen$/i.test(txt) || /^focus$/i.test(txt)) { stop(); toggleZen(); return; }
        if (/^(hide|show) annotations$/i.test(txt)) { stop(); toggleAnnotations(); return; }
        if (/^header\s*\/\s*footer$/i.test(txt)) {
          stop();
          const curPg = state.pages[state.currentPageIdx] || state.pages[0];
          const hdr = curPg?.page.querySelector(".kkt-ws-header");
          if (hdr) enterHfEdit(hdr);
          return;
        }
        if (/^page break$/i.test(txt)) { stop(); insertHardPageBreakAtCaret(); return; }
        if (/^(blank\s*page|add\s*page|new\s*page)$/i.test(txt)) { stop(); addBlankPage(); return; }

        // 4. Home ribbon formatting buttons
        if (txt === "B" || /\bbold\b/.test(title) || /execcommand\(['"]bold/.test(onclk)) { stop(); runExec("bold"); return; }
        if (txt === "I" || /\bitalic\b/.test(title) || /execcommand\(['"]italic/.test(onclk)) { stop(); runExec("italic"); return; }
        if (txt === "U" || /\bunderline\b/.test(title) || /execcommand\(['"]underline/.test(onclk)) { stop(); runExec("underline"); return; }
        if (txt === "S" || /\bstrike/.test(title) || /strikethrough/.test(onclk)) { stop(); runExec("strikeThrough"); return; }
        if (btn.id === "mswApplyFontDoc" || /^doc font$/i.test(txt)) {
          stop();
          const famSel = document.getElementById("fontFamilySelect");
          const rawFam = famSel ? famSel.value : (state.fontSelect ? state.fontSelect.value : "");
          const primary = primaryFontName(rawFam);
          if (primary && primary.toLowerCase() !== "auto") {
            applyFontToAllParagraphs(fontStack(primary));
            if (state.fontSelect) syncSelectToFont(state.fontSelect, primary);
            showToast(`Applied ${primary} to document`);
          }
          return;
        }
        if (/^a-$|^a\u2212$/i.test(txt) || /decrease font/.test(title)) { stop(); stepFontSize(-2); return; }
        if (/^a\+$/i.test(txt) || /increase font/.test(title)) { stop(); stepFontSize(2); return; }
        if (/^smcaps$/i.test(txt)) { stop(); applySpanStyleToSelection("fontVariant", "small-caps"); return; }
        if (/subscript|x\u2082/.test(sig)) { stop(); runExec("subscript"); return; }
        if (/superscript|x\u00b2/.test(sig)) { stop(); runExec("superscript"); return; }
        if (btn.id === "mswJustify" || /^justify$/i.test(txt) || /justifyfull/.test(sig) || /align justify/.test(title)) { stop(); applyAlignmentToSelection("justify"); return; }
        if (/align left|justifyleft/.test(sig)) { stop(); applyAlignmentToSelection("left"); return; }
        if (/align center|justifycenter/.test(sig)) { stop(); applyAlignmentToSelection("center"); return; }
        if (/align right|justifyright/.test(sig)) { stop(); applyAlignmentToSelection("right"); return; }
        if (/bullet|insertunorderedlist/.test(sig)) { stop(); runExec("insertUnorderedList"); return; }
        if (/number.*list|insertorderedlist/.test(sig)) { stop(); runExec("insertOrderedList"); return; }
        if (/^indent$/i.test(txt)) {
          stop();
          getActiveParagraphs().forEach((p) => { p.style.marginLeft = `${(parseFloat(p.style.marginLeft) || 0) + 18}pt`; p.dataset.kktFmtDirty = "1"; });
          return;
        }
        if (/^outdent$/i.test(txt)) {
          stop();
          getActiveParagraphs().forEach((p) => { p.style.marginLeft = `${Math.max(0, (parseFloat(p.style.marginLeft) || 0) - 18)}pt`; p.dataset.kktFmtDirty = "1"; });
          return;
        }
        if (/^clear format$/i.test(txt)) { stop(); runExec("removeFormat"); return; }
        if (/^heading 1$/i.test(txt)) { stop(); getActiveParagraphs().forEach((p) => { p.style.fontSize = "16pt"; p.style.fontWeight = "700"; p.dataset.kktFmtDirty = "1"; }); scheduleMetaAndRepag(); return; }
        if (/^heading 2$/i.test(txt)) { stop(); getActiveParagraphs().forEach((p) => { p.style.fontSize = "14pt"; p.style.fontWeight = "700"; p.dataset.kktFmtDirty = "1"; }); scheduleMetaAndRepag(); return; }
        if (/^title$/i.test(txt)) { stop(); getActiveParagraphs().forEach((p) => { p.style.fontSize = "20pt"; p.style.fontWeight = "700"; p.style.textAlign = "center"; p.dataset.kktFmtDirty = "1"; }); scheduleMetaAndRepag(); return; }
        if (/^normal$/i.test(txt)) { stop(); getActiveParagraphs().forEach((p) => { p.style.fontSize = "12pt"; p.style.fontWeight = "400"; p.dataset.kktFmtDirty = "1"; }); scheduleMetaAndRepag(); return; }
      }

      // 5. Right & Bottom Zoom buttons (stop MPM handler from touching sidebar/zoom)
            if (inLeftSidebar && (/^\+?\s*add(\s*page)?$/i.test(txt) || /add.?page/i.test(sig))) {
        ev.preventDefault(); ev.stopImmediatePropagation();
        addBlankPage();
        return;
      }

      if (inZoomZone) {
        const stop = () => { ev.preventDefault(); ev.stopImmediatePropagation(); };
        if (txt === "-" || txt === "\u2212" || /zoom.?out/.test(sig)) {
          stop(); setViewMode("manual", Math.max(0.25, Math.round((state.currentScale - 0.1) * 20) / 20)); return;
        }
        if (txt === "+" || /zoom.?in/.test(sig)) {
          stop(); setViewMode("manual", Math.min(2.5, Math.round((state.currentScale + 0.1) * 20) / 20)); return;
        }
        if (/^width$/i.test(txt)) { stop(); setViewMode("width"); return; }
        if (/^page$/i.test(txt)) { stop(); setViewMode("page"); return; }
      }
    };
    document.addEventListener("click", onDocClick, true);
    state.cleanupFns.push(() => document.removeEventListener("click", onDocClick, true));

    // Slider & Color input bridge (stops MPM slider handler from fighting)
    const onDocInput = (ev) => {
      if (!state.active || !state.root || state.root.contains(ev.target)) return;
      const el = ev.target;
      if (el.tagName === "INPUT" && el.type === "range" && state.hostCache.zoomSliders.includes(el)) {
        ev.stopImmediatePropagation();
        const v = Number(el.value);
        if (Number.isFinite(v) && v >= 20 && v <= 300) setViewMode("manual", v / 100);
      } else if (el.tagName === "INPUT" && el.type === "color") {
        const sig = `${el.id || ""} ${el.title || ""} ${el.className || ""}`.toLowerCase();
        if (/bg|high|fill|back/.test(sig)) runExec("hiliteColor", el.value);
        else runExec("foreColor", el.value);
      }
    };
    document.addEventListener("input", onDocInput, true);
    state.cleanupFns.push(() => document.removeEventListener("input", onDocInput, true));

    // Ribbon & Zoom <select> dropdowns
    const onDocChange = (ev) => {
      if (!state.active || !state.root || state.root.contains(ev.target)) return;
      const el = ev.target;
      if (el.id === "mswFontSize") {
        ev.stopImmediatePropagation();
        const pt = parseFloat(el.value);
        if (Number.isFinite(pt) && pt >= 6 && pt <= 96) {
          applySpanStyleToSelection("fontSize", `${pt}pt`);
        }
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
      if ((r.top < 54 || r.top > 265) && !el.closest("#editRibbon")) return;
      const sig = `${el.id || ""} ${el.title || ""} ${el.className || ""} ${el.options[0]?.textContent || ""}`.toLowerCase();

      if (/line\s*1|line.?spac/.test(sig) || /^line\s*[\d.]+$/i.test(txt)) {
        ev.stopImmediatePropagation();
        const num = parseFloat(val || txt.replace(/[^\d.]/g, ""));
        if (Number.isFinite(num) && num >= 0.8 && num <= 4) {
          getActiveParagraphs().forEach((p) => { p.style.lineHeight = String((num * 1.15).toFixed(3)); p.dataset.kktFmtDirty = "1"; });
          scheduleMetaAndRepag();
        }
      } else if (/change case|uppercase|lowercase/.test(sig)) {
        ev.stopImmediatePropagation();
        applyCaseTransform(val || txt);
      } else if (/^\d{1,2}(\.\d)?(pt|px)?$/.test(val) && Number(parseFloat(val)) >= 6 && Number(parseFloat(val)) <= 96) {
        ev.stopImmediatePropagation();
        applySpanStyleToSelection("fontSize", `${parseFloat(val)}pt`);
      } else if (/inter|times|calibri|arial|georgia|cambria|garamond|font/.test(sig)) {
        ev.stopImmediatePropagation();
        const primary = primaryFontName(val);
        if (primary && primary.toLowerCase() !== "auto") {
          if (el.id === "mswDocFont" || el.id === "wordProDocFont") {
            applyFontToAllParagraphs(fontStack(primary));
          } else {
            applySpanStyleToSelection("fontFamily", fontStack(primary));
          }
          if (state.fontSelect) syncSelectToFont(state.fontSelect, primary);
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
        state.hostOrigClass = host.classList.contains("kkt-ws-host-active");
        host.classList.add("kkt-ws-host-active");

        const hideSiblings = () => {
          for (const ch of Array.from(host.children)) {
            if (ch.id === "kkt-ws-root") continue;
            if (!ch.classList.contains("kkt-ws-hidden-orig")) {
              ch.classList.add("kkt-ws-hidden-orig");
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
        state.root.classList.add("kkt-ws-docked");
        document.body.appendChild(state.root);
        applyDockedRect();
        const onWinResize = () => applyDockedRect();
        window.addEventListener("resize", onWinResize);
        state.cleanupFns.push(() => window.removeEventListener("resize", onWinResize));
      }
    } else {
      state.docked = true;
      state.root.classList.add("kkt-ws-docked");
      document.body.appendChild(state.root);
      applyDockedRect();
      const onWinResize = () => applyDockedRect();
      window.addEventListener("resize", onWinResize);
      state.cleanupFns.push(() => window.removeEventListener("resize", onWinResize));
    }

    // rAF-guarded ResizeObserver (never triggers feedback loops!)
    state.lastScrollW = state.scroll.clientWidth;
    state.lastScrollH = state.scroll.clientHeight;
    state.resizeObserver = new ResizeObserver(() => {
      if (state.resizeRaf) return;
      state.resizeRaf = requestAnimationFrame(() => {
        state.resizeRaf = 0;
        if (!state.active || !state.scroll) return;
        if (state.docked) applyDockedRect();
        const w = state.scroll.clientWidth;
        const h = state.scroll.clientHeight;
        if (Math.abs(w - state.lastScrollW) > 2 || Math.abs(h - state.lastScrollH) > 2) {
          state.lastScrollW = w;
          state.lastScrollH = h;
          applyZoom();
        }
      });
    });
    state.resizeObserver.observe(state.scroll);

    cacheHostControls();
    bindHostIntegration();
  }

  function teardownDomOnly() {
    clearTimeout(state.repagTimer);
    clearTimeout(state.metaTimer);
    if (state.resizeRaf) { cancelAnimationFrame(state.resizeRaf); state.resizeRaf = 0; }
    if (state.scrollRaf) { cancelAnimationFrame(state.scrollRaf); state.scrollRaf = 0; }
    if (state.hostObserver) { state.hostObserver.disconnect(); state.hostObserver = null; }
    if (state.resizeObserver) { state.resizeObserver.disconnect(); state.resizeObserver = null; }
    while (state.cleanupFns.length) state.cleanupFns.pop()();
    while (state.blobUrls.length) {
      try { URL.revokeObjectURL(state.blobUrls.pop()); } catch (_) {}
    }
    restoreHostControls();
    for (const n of state.hiddenNodes) n.classList.remove("kkt-ws-hidden-orig");
    state.hiddenNodes = [];
    if (state.host && !state.hostOrigClass) state.host.classList.remove("kkt-ws-host-active");
    if (state.root) { state.root.remove(); state.root = null; }
    state.fontSelect = null;
    state.fontSizeSelect = null;
    state.btnAlignL = null;
    state.btnAlignC = null;
    state.btnAlignR = null;
    state.btnJustify = null;
    state.pages = [];
    state.hfEditSlot = null;
    state.zenMode = false;
  }

  function closeWorkspace() {
    teardownDomOnly();
    state.active = false;
  }

  function reShowWorkspace() {
    if (state.active) { showToast("Word Workspace is already open."); return; }
    if (state.rawBuffer) openDocxInWorkspace(state.rawBuffer, state.fileName, { useSavedBreaks: state.useSavedBreaks });
    else openPicker();
  }

  function openPicker() {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = ".docx";
    inp.style.display = "none";
    inp.addEventListener("change", async (ev) => {
      const f = ev.target.files && ev.target.files[0];
      if (f) {
        const buf = await f.arrayBuffer();
        await openDocxInWorkspace(buf, f.name, { useSavedBreaks: state.useSavedBreaks });
      }
      setTimeout(() => inp.remove(), 1000);
    });
    document.body.appendChild(inp);
    inp.click();
  }

  async function openDocxInWorkspace(arrayBufferOrFile, fileName = "document.docx", options = {}) {
    if (typeof JSZip === "undefined") { showToast("JSZip not loaded yet."); return; }
    const buf = arrayBufferOrFile instanceof ArrayBuffer ? arrayBufferOrFile : await arrayBufferOrFile.arrayBuffer();

    teardownDomOnly();
    state.active = true;
    state.rawBuffer = buf;
    state.fileName = fileName;
    state.useSavedBreaks = options.useSavedBreaks !== false;
    state.xmlDocs.clear();
    state.paraMap.clear();
    state.editedParts.clear();
    state.pidSeq = 0;
    state.currentPageIdx = 0;

    buildWorkspaceChrome();
    attachToHost();

    try {
      const zip = await JSZip.loadAsync(buf);
      state.zip = zip;

      let docPath = "word/document.xml";
      const rootRels = await readRels(zip, "");
      const mainRel = Object.values(rootRels).find((r) => r.type.endsWith("/officeDocument"));
      if (mainRel && mainRel.target) docPath = mainRel.target;
      state.docPath = docPath;

      const docXml = await loadXmlDoc(zip, docPath, state.xmlDocs);
      const bodyEl = child(docXml?.documentElement, "body");
      if (!bodyEl) throw new Error("Invalid DOCX: missing document body");

      const docRels = await readRels(zip, docPath);
      const theme = await loadTheme(zip);
      const styles = await loadStyles(zip, theme);
      const numDefs = await loadNumbering(zip, theme);
      const settingsDoc = await loadXmlDoc(zip, "word/settings.xml", null);
      const evenAndOdd = !!child(settingsDoc?.documentElement, "evenAndOddHeaders");
      const blobCache = {};

      const baseCtx = {
        zip, rels: docRels, theme, styles,
        numCtx: { defs: numDefs, counters: {} },
        blobCache, useSavedBreaks: state.useSavedBreaks,
        partPath: docPath, xmlDoc: docXml
      };

      const bodyNodes = expandBlockNodes(bodyEl);
      const defaultSect = parseSectPr(child(bodyEl, "sectPr"));

      const sections = [];
      let curGroup = [];
      for (const node of bodyNodes) {
        if (ln(node) === "sectPr") continue;
        curGroup.push(node);
        if (ln(node) === "p") {
          const sPr = child(child(node, "pPr"), "sectPr");
          if (sPr) {
            sections.push({ sect: parseSectPr(sPr), nodes: curGroup });
            curGroup = [];
          }
        }
      }
      if (curGroup.length || !sections.length) sections.push({ sect: defaultSect, nodes: curGroup });

      const loadHfHtml = async (sect) => {
        const pickExact = async (map, key) => {
          const rId = map[key];
          const rel = rId && docRels[rId];
          return rel ? await renderPartBlocks(zip, rel.target, baseCtx, sect.contentWPx) : "";
        };
        const pickFallback = async (map, key) => {
          const rId = map[key] || map["default"];
          const rel = rId && docRels[rId];
          return rel ? await renderPartBlocks(zip, rel.target, baseCtx, sect.contentWPx) : "";
        };
        return {
          hdrFirst: sect.titlePg ? await pickExact(sect.headers, "first") : await pickFallback(sect.headers, "default"),
          hdrDefault: await pickFallback(sect.headers, "default"),
          ftrFirst: sect.titlePg ? await pickExact(sect.footers, "first") : await pickFallback(sect.footers, "default"),
          ftrDefault: await pickFallback(sect.footers, "default"),
          evenAndOdd
        };
      };

      let pageNumCounter = sections[0].sect.pgNumStart || 1;
      for (let sIdx = 0; sIdx < sections.length; sIdx++) {
        const { sect, nodes } = sections[sIdx];
        if (sect.pgNumStart) pageNumCounter = sect.pgNumStart;
        const hf = await loadHfHtml(sect);
        let cur = createLivePage(sect, sIdx, hf, pageNumCounter++, -1, sIdx === 0);

        for (const node of nodes) {
          const nt = ln(node);
          let tokens = [];
          if (nt === "p") {
            tokens = await renderParagraph(node, baseCtx, { inTable: false, contentWidthPt: sect.contentWPx * 0.75 });
          } else if (nt === "tbl") {
            tokens = [{ kind: "html", html: await renderTable(node, baseCtx, sect.contentWPx), overlays: [] }];
          } else {
            continue;
          }

          for (const tok of tokens) {
            if (tok.kind === "break" || tok.kind === "savedBreak") {
              if (cur.content.children.length > 0) cur = createLivePage(sect, sIdx, hf, pageNumCounter++, -1, false);
              continue;
            }
            const holder = document.createElement("div");
            holder.innerHTML = tok.html;
            const el = holder.firstElementChild;
            if (!el) continue;
            snapshotDomParas(el);
            cur.content.appendChild(el);

            const curRect = cur.content.getBoundingClientRect();
            const elRect = el.getBoundingClientRect();
            if (elRect.bottom - curRect.top > cur.contentH + 2 && cur.content.children.length > 1) {
              cur.content.removeChild(el);
              cur = createLivePage(sect, sIdx, hf, pageNumCounter++, -1, false);
              cur.content.appendChild(el);
            }

            if (tok.overlays && tok.overlays.length) mountOverlays(cur, el, tok.overlays);
          }
        }
      }

      if (state.pages.length > 1) {
        const last = state.pages[state.pages.length - 1];
        const txt = (last.content.textContent || "").replace(/\u00a0/g, "").trim();
        if (!txt && !last.content.querySelector("img,table,.kkt-docx-txbx") && !last.page.querySelector(".kkt-ws-anchor")) {
          if (last.rulerOuter) last.rulerOuter.remove();
          last.outer.remove();
          state.pages.pop();
        }
      }

      applyZoom();
      updateMetaAndNumbers(true);
      showToast("Word Workspace v6 ready (fast mode).");
    } catch (err) {
      console.error("Word Workspace failed:", err);
      if (state.barMeta) state.barMeta.textContent = `Error: ${err.message || err}`;
      showToast(`Could not load DOCX: ${err.message || err}`, 4000);
    }
  }

  global.KaakithamWordWorkspace = {
    openDocxInWorkspace,
    reShowWorkspace,
    closeWorkspace,
    addBlankPage,
    goToPage,
    saveDocx,
    printExact,
    setViewMode,
    toggleRuler,
    toggleOutline,
    toggleZen,
    toggleAnnotations,
    isActive: () => state.active
  };
  if (global.KaakithamCore && global.KaakithamCore.bridges && typeof global.KaakithamCore.bridges.registerWorkspace === "function") {
    global.KaakithamCore.bridges.registerWorkspace("word-workspace", global.KaakithamWordWorkspace);
  }
})(window);