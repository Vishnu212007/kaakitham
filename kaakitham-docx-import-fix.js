/**
 * Kaakitham Studio — OOXML DOCX Paginated Parser & 1:1 Scaled Renderer (v3)
 * Fixes over v2:
 *  - Full <wp:anchor> positioning (posOffset + align across page/margin/column/paragraph/line)
 *  - Run-level character spacing (<w:rPr><w:spacing>) & crisp underline rendering
 *  - Word count excludes standalone punctuation tokens (matches Word more closely)
 *  - Emits [Kaakitham DOCX v3 Diagnostics] XML snippets for remaining diffs
 */
(function (global) {
  const TWIP_PER_PX = 15; // 1440 twips/in / 96 px/in
  const EMU_PER_PX = 9525;
  const REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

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

  const domParser = new DOMParser();
  let _measureCtx = null;

  // XML helpers (namespace-prefix safe)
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
    if (v === null) return true;
    return v !== "0" && v !== "false" && v !== "off" && v !== "none";
  };
  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&" + "amp;")
      .replace(/</g, "&" + "lt;")
      .replace(/>/g, "&" + "gt;")
      .replace(/"/g, "&" + "quot;");

  // ZIP / path / rels
  async function readXml(zip, path) {
    const clean = path.replace(/^\/+/, "");
    const f = zip.file(clean);
    if (!f) return null;
    const txt = await f.async("text");
    const doc = domParser.parseFromString(txt, "application/xml");
    return doc.querySelector("parsererror") ? null : doc.documentElement;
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
    const root = await readXml(zip, relPath);
    const map = {};
    if (!root) return map;
    for (const rel of children(root, "Relationship")) {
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
    return url;
  }

  // Theme colors & fonts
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
    const themeEl = await readXml(zip, "word/theme/theme1.xml");
    if (!themeEl) return theme;
    const elements = child(themeEl, "themeElements");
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

  function fontStack(fam) {
    if (!fam) return '"Times New Roman", Times, serif';
    const low = fam.toLowerCase();
    if (low.includes("calibri") || low.includes("aptos") || low.includes("segoe") || low.includes("arial")) {
      return `"${fam}", "Calibri", "Segoe UI", Arial, sans-serif`;
    }
    return `"${fam}", "Times New Roman", Times, serif`;
  }

  function measureTextPt(text, rPr) {
    if (!text) return 0;
    try {
      if (!_measureCtx) {
        const c = document.createElement("canvas");
        _measureCtx = c.getContext("2d");
      }
      if (!_measureCtx) return text.length * ((rPr.fontSizePt || 12) * 0.48);
      const px = (rPr.fontSizePt || 12) * (96 / 72);
      const weight = rPr.bold ? "700" : "400";
      const style = rPr.italic ? "italic" : "normal";
      _measureCtx.font = `${style} ${weight} ${px.toFixed(2)}px ${fontStack(rPr.fontFamily)}`;
      const extra = rPr.letterSpacingPt ? text.length * rPr.letterSpacingPt : 0;
      return _measureCtx.measureText(text).width * (72 / 96) + extra;
    } catch (_) {
      return text.length * ((rPr.fontSizePt || 12) * 0.48);
    }
  }

  // Tab stop merging & compilation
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

  function compileSegItems(segItems, pPr, contentWidthPt) {
    const tabs = Array.isArray(pPr.tabs) ? pPr.tabs.slice().sort((a, b) => a.posPt - b.posPt) : [];
    const startIndent = Math.max(0, (pPr.indLeftPt || 0) + (pPr.firstLinePt || 0) - (pPr.hangingPt || 0));
    let cursorPt = startIndent;
    let out = "";

    for (let i = 0; i < segItems.length; i++) {
      const it = segItems[i];
      if (it.kind === "br") {
        out += "<br>";
        cursorPt = Math.max(0, pPr.indLeftPt || 0);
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
          const nextDefault = (Math.floor(cursorPt / 36) + 1) * 36;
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

        const maxGap = Math.max(8, contentWidthPt - cursorPt);
        const gapPt = Math.min(maxGap, Math.max(4, targetX - cursorPt));
        const leaderCss =
          stop.leader === "dot" ? "border-bottom:1px dotted currentColor;height:0.85em;" :
          stop.leader === "underscore" ? "border-bottom:1px solid currentColor;height:0.85em;" :
          stop.leader === "hyphen" ? "border-bottom:1px dashed currentColor;height:0.85em;" : "";
        out += `<span class="kkt-docx-tab" style="display:inline-block;width:${gapPt.toFixed(2)}pt;vertical-align:baseline;${leaderCss}">\u00a0</span>`;
        cursorPt += gapPt;
      }
    }
    return out;
  }

  // Styles & defaults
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
      const uv = wAttr(u, "val") || "single";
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
      out.align = v === "both" ? "justify" : v === "start" ? "left" : v === "end" ? "right" : v;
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
    const stylesEl = await readXml(zip, "word/styles.xml");
    const result = {
      docRPr: {}, docPPr: {}, byId: {},
      defaultParaId: null, defaultCharId: null, defaultTblId: null
    };
    if (!stylesEl) return result;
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

  // Numbering definitions
  async function loadNumbering(zip, theme) {
    const map = { abstract: {}, nums: {} };
    const el = await readXml(zip, "word/numbering.xml");
    if (!el) return map;
    for (const ab of children(el, "abstractNum")) {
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
    for (const num of children(el, "num")) {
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

  // Unwrap AlternateContent / SDT / tracked insertions / smartTag / customXml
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

  // Section geometry
  function parseSectPr(sectEl) {
    const pgSz = child(sectEl, "pgSz");
    const pgMar = child(sectEl, "pgMar");
    const pgNumType = child(sectEl, "pgNumType");
    let wTw = numAttr(pgSz, "w", 11906); // A4 default
    let hTw = numAttr(pgSz, "h", 16838);
    const orient = wAttr(pgSz, "orient") || "";
    if (orient === "landscape" && hTw > wTw) [wTw, hTw] = [hTw, wTw];

    const topTw = numAttr(pgMar, "top", 1440);
    const rightTw = numAttr(pgMar, "right", 1440);
    const bottomTw = numAttr(pgMar, "bottom", 1440);
    const leftTw = numAttr(pgMar, "left", 1440);
    const headerTw = numAttr(pgMar, "header", 720);
    const footerTw = numAttr(pgMar, "footer", 720);

    const headers = {}, footers = {};
    for (const hr of children(sectEl, "headerReference")) {
      headers[wAttr(hr, "type") || "default"] = getRelAttr(hr, "id");
    }
    for (const fr of children(sectEl, "footerReference")) {
      footers[wAttr(fr, "type") || "default"] = getRelAttr(fr, "id");
    }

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

  // Drawing / Text Box / Anchored Image helper
  async function renderTxBoxContent(txbxEl, ctx, wPx, hPx) {
    ctx.stats.textBoxes++;
    const inner = [];
    for (const node of expandBlockNodes(txbxEl)) {
      const nt = ln(node);
      if (nt === "p") {
        const blocks = await renderParagraph(node, ctx, {
          inTable: true,
          contentWidthPt: (wPx || 400) * 0.75
        });
        inner.push(blocks.filter((b) => b.kind === "html").map((b) => b.html).join(""));
      } else if (nt === "tbl") {
        inner.push(await renderTable(node, ctx, wPx || 400));
      }
    }
    const szCss = `${wPx ? `width:${wPx.toFixed(2)}px;max-width:100%;` : "max-width:100%;"}${hPx ? `min-height:${hPx.toFixed(2)}px;` : ""}`;
    return {
      html: `<div class="kkt-docx-txbx" style="${szCss}">${inner.join("")}</div>`,
      wPt: (wPx || 100) * 0.75
    };
  }

  async function renderDrawingOrPict(el, ctx, opts = {}) {
    const tag = ln(el);
    let blip = null, cx = 0, cy = 0, srcRect = null, anchorEl = null;
    let txbxContent = null;
    const queue = [el];
    while (queue.length) {
      const n = queue.shift();
      const t = ln(n);
      if (t === "anchor" && !anchorEl) {
        anchorEl = n;
      } else if (t === "extent" && !cx) {
        cx = Number(n.getAttribute("cx") || 0);
        cy = Number(n.getAttribute("cy") || 0);
      } else if (t === "txbxContent" && !txbxContent) {
        txbxContent = n;
        continue;
      } else if (t === "blip" && !blip) {
        blip = n;
      } else if (t === "srcRect" && !srcRect) {
        srcRect = n;
      } else if (t === "imagedata" && !blip) {
        blip = n;
      }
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

    if (txbxContent) {
      return await renderTxBoxContent(txbxContent, ctx, wPx, hPx);
    }

    if (!blip) return { html: "", wPt: 0 };
    const rId = getRelAttr(blip, "embed") || getRelAttr(blip, "id");
    const rel = ctx.rels[rId];
    if (!rel || rel.external) return { html: "", wPt: 0 };
    const url = await getMediaUrl(ctx.zip, rel.target, ctx.blobCache);
    if (!url) return { html: "", wPt: 0 };

    ctx.stats.images++;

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

    // Handle <wp:anchor> with exact numeric <wp:posOffset> or <wp:align>
    if (anchorEl && !opts.inTable) {
      ctx.stats.anchors++;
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

      // Pure left/right aligned float with text wrap and no numeric vertical jump
      if (!hasHOff && !hasVOff && (hAlign === "left" || hAlign === "right") && hasWrap) {
        const marginCss = hAlign === "left"
          ? `margin-right:${Math.max(8, distR).toFixed(1)}px;`
          : `margin-left:${Math.max(8, distL).toFixed(1)}px;`;
        return {
          html: buildImgMarkup(`float:${hAlign};${marginCss}`),
          wPt: 0
        };
      }

      // Attach exact anchored element onto the page so it never splits paragraph lines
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

    return {
      html: buildImgMarkup(""),
      wPt: (wPx || 0) * 0.75
    };
  }

  // Paragraph -> array of HTML blocks
  function runStyleCss(rPr) {
    const parts = [
      `font-family:${esc(fontStack(rPr.fontFamily))}`,
      `font-size:${(rPr.fontSizePt || 12).toFixed(2)}pt`,
      `font-weight:${rPr.bold ? 700 : 400}`,
      `font-style:${rPr.italic ? "italic" : "normal"}`,
      `color:${rPr.color || "#000000"}`
    ];
    const deco = [rPr.underline ? "underline" : "", rPr.strike ? "line-through" : ""].filter(Boolean).join(" ");
    if (deco) parts.push(`text-decoration:${deco}`);
    if (rPr.underline) {
      parts.push(`text-decoration-style:${rPr.underlineStyle || "solid"}`);
      parts.push("text-decoration-thickness:1px;text-underline-offset:2px;text-decoration-skip-ink:none");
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

  function pStyleCss(pPr, baseRPr) {
    const align = pPr.align || "left";
    const mt = pPr.spaceBeforePt !== undefined ? pPr.spaceBeforePt : 0;
    const mb = pPr.spaceAfterPt !== undefined ? pPr.spaceAfterPt : 0;
    const ml = Math.max(0, pPr.indLeftPt || 0);
    const mr = Math.max(0, pPr.indRightPt || 0);
    let indentPt = 0;
    if (pPr.firstLinePt) indentPt = pPr.firstLinePt;
    else if (pPr.hangingPt) indentPt = -pPr.hangingPt;

    let lh = "1.15";
    if (pPr.lineVal !== undefined) {
      if (pPr.lineRule === "exact" || pPr.lineRule === "atLeast") {
        lh = `${(pPr.lineVal / 20).toFixed(2)}pt`;
      } else {
        lh = Math.max(1.0, (pPr.lineVal / 240) * 1.15).toFixed(3);
      }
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

    const blocks = [];
    if (pPr.pageBreakBefore && !opts.inTable) blocks.push({ kind: "break" });

    let segItems = [];
    let segOverlays = [];
    let hasContent = false;
    const fieldStack = [];

    function flushSegment() {
      const styleStr = pStyleCss(pPr, baseRPr);
      const compiled = hasContent ? compileSegItems(segItems, pPr, contentWidthPt) : "";
      const inner = compiled || `<span style="${runStyleCss(baseRPr)}">\u00a0</span>`;
      blocks.push({
        kind: "html",
        html: `<div class="kkt-docx-p" style="${styleStr}">${inner}</div>`,
        overlays: segOverlays.slice()
      });
      segItems = [];
      segOverlays = [];
      hasContent = false;
    }

    if (pPr.numId) {
      const marker = formatMarker(ctx.numCtx, pPr.numId, pPr.ilvl || 0);
      segItems.push({
        kind: "html",
        html: `<span style="${runStyleCss(baseRPr)}">${esc(marker)}</span>`,
        wPt: measureTextPt(marker, baseRPr)
      });
      hasContent = true;
    }

    async function walkRunContent(container, extraRPr) {
      for (const node of container.children) {
        const t = ln(node);
        if (t === "pPr" || t === "del" || t === "proofErr" || t === "bookmarkStart" || t === "bookmarkEnd" || t === "permStart" || t === "permEnd") continue;
        if (t === "AlternateContent") {
          const picked = pickAlternate(node);
          if (picked) await walkRunContent(picked, extraRPr);
          continue;
        }
        if (t === "hyperlink" || t === "ins" || t === "smartTag" || t === "sdt" || t === "customXml") {
          const target = t === "sdt" ? (child(node, "sdtContent") || node) : node;
          await walkRunContent(target, extraRPr);
          continue;
        }
        if (t === "fldSimple") {
          const instr = (wAttr(node, "instr") || "").toUpperCase();
          const fRPr = mergeDefined(baseRPr, extraRPr);
          if (/\bPAGE\b/.test(instr) && !/\bNUMPAGES\b/.test(instr)) {
            segItems.push({ kind: "html", html: `<span class="kkt-docx-page-num" style="${runStyleCss(fRPr)}">#</span>`, wPt: measureTextPt("12", fRPr) });
            hasContent = true;
          } else if (/\bNUMPAGES\b/.test(instr)) {
            segItems.push({ kind: "html", html: `<span class="kkt-docx-num-pages" style="${runStyleCss(fRPr)}">#</span>`, wPt: measureTextPt("12", fRPr) });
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

        for (const rn of node.children) {
          const rt = ln(rn);
          if (rt === "rPr") continue;
          if (rt === "fldChar") {
            const ft = wAttr(rn, "fldCharType");
            if (ft === "begin") fieldStack.push({ instr: "", sep: false, emittedField: false });
            else if (ft === "separate" && fieldStack.length) {
              const top = fieldStack[fieldStack.length - 1];
              top.sep = true;
              const up = top.instr.toUpperCase();
              if (/\bPAGE\b/.test(up) && !/\bNUMPAGES\b/.test(up)) {
                segItems.push({ kind: "html", html: `<span class="kkt-docx-page-num" style="${rCss}">#</span>`, wPt: measureTextPt("12", effRPr) });
                hasContent = true;
                top.emittedField = true;
              } else if (/\bNUMPAGES\b/.test(up)) {
                segItems.push({ kind: "html", html: `<span class="kkt-docx-num-pages" style="${rCss}">#</span>`, wPt: measureTextPt("12", effRPr) });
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
              const trimmed = txt.trim();
              if (trimmed) {
                const count = trimmed.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
                ctx.wordCountRef.n += count;
              }
              segItems.push({
                kind: "html",
                html: `<span style="${rCss}">${esc(txt)}</span>`,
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
              if (hasContent || segOverlays.length) flushSegment();
              blocks.push({ kind: "break" });
            } else if (bt === "textWrapping" || !bt) {
              segItems.push({ kind: "br" });
              hasContent = true;
            }
          } else if (rt === "lastRenderedPageBreak" && !opts.inTable && ctx.useSavedBreaks) {
            ctx.stats.savedBreaks++;
            if (hasContent || segOverlays.length) flushSegment();
            blocks.push({ kind: "savedBreak" });
          } else if (rt === "drawing" || rt === "pict") {
            const res = await renderDrawingOrPict(rn, ctx, opts);
            if (res.overlay) {
              segOverlays.push(res.overlay);
            } else if (res.html) {
              segItems.push({ kind: "html", html: res.html, wPt: res.wPt });
              hasContent = true;
            }
          } else if (rt === "noBreakHyphen") {
            segItems.push({ kind: "html", html: `<span style="${rCss}">\u2011</span>`, wPt: measureTextPt("-", effRPr) });
            hasContent = true;
          } else if (rt === "softHyphen") {
            segItems.push({ kind: "html", html: "\u00ad", wPt: 0 });
          }
        }
      }
    }

    await walkRunContent(pEl, {});
    flushSegment();
    return blocks;
  }

  // Table rendering (<w:tbl> + fixed <w:tblGrid> + vMerge/gridSpan/tblCellMar)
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
    ctx.stats.tables++;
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
    const tblAlignMargin = tblJc === "center" ? "margin-left:auto;margin-right:auto;" : (tblJc === "right" || tblJc === "end") ? "margin-left:auto;" : "";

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
      const cells = children(trEls[r], "tc");
      const rowMap = [];
      let cIdx = 0;
      for (const tc of cells) {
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
              inTable: true,
              tblRPr: tStyle?.rPr,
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

  // Header / Footer loader
  async function renderPartBlocks(zip, relPath, baseCtx, maxWidthPx) {
    if (!relPath) return "";
    const root = await readXml(zip, relPath);
    if (!root) return "";
    const rels = await readRels(zip, relPath);
    const localCtx = { ...baseCtx, rels, wordCountRef: { n: 0 } };
    const out = [];
    for (const ch of expandBlockNodes(root)) {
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

  // Attach <wp:anchor> overlays directly to .kkt-docx-page using exact Word offsets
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
      box.className = "kkt-docx-anchor";
      box.style.cssText = `left:${left.toFixed(2)}px;top:${top.toFixed(2)}px;width:${ov.wPx.toFixed(2)}px;height:${ov.hPx.toFixed(2)}px;z-index:${ov.behindDoc ? 0 : 2};`;
      box.innerHTML = ov.html;
      pageRec.page.appendChild(box);
    }
  }

  // Public API
  async function importDocxFixed(arrayBufferOrFile, mountContainer, options = {}) {
    const useSavedBreaks = options.useSavedBreaks !== false;
    const zip = await JSZip.loadAsync(arrayBufferOrFile);

    let docPath = "word/document.xml";
    const rootRels = await readRels(zip, "");
    const mainRel = Object.values(rootRels).find((r) => r.type.endsWith("/officeDocument"));
    if (mainRel && mainRel.target) docPath = mainRel.target;

    const docEl = await readXml(zip, docPath);
    const bodyEl = child(docEl, "body");
    if (!bodyEl) throw new Error("Invalid DOCX: missing document body");

    const docRels = await readRels(zip, docPath);
    const theme = await loadTheme(zip);
    const styles = await loadStyles(zip, theme);
    const numDefs = await loadNumbering(zip, theme);
    const settingsEl = await readXml(zip, "word/settings.xml");
    const evenAndOdd = !!child(settingsEl, "evenAndOddHeaders");
    const blobCache = {};
    const wordCountRef = { n: 0 };
    const stats = { textBoxes: 0, images: 0, anchors: 0, tables: 0, savedBreaks: 0, headers: 0, footers: 0 };

    const ctx = {
      zip, rels: docRels, theme, styles,
      numCtx: { defs: numDefs, counters: {} },
      blobCache, wordCountRef, useSavedBreaks, stats
    };

    const bodyNodes = expandBlockNodes(bodyEl);
    const finalSectEl = child(bodyEl, "sectPr");
    const defaultSect = parseSectPr(finalSectEl);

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
    if (curGroup.length || !sections.length) {
      sections.push({ sect: defaultSect, nodes: curGroup });
    }

    async function loadHfHtml(sect) {
      const pickExact = async (map, key) => {
        const rId = map[key];
        const rel = rId && docRels[rId];
        return rel ? await renderPartBlocks(zip, rel.target, ctx, sect.contentWPx) : "";
      };
      const pickFallback = async (map, key) => {
        const rId = map[key] || map["default"];
        const rel = rId && docRels[rId];
        return rel ? await renderPartBlocks(zip, rel.target, ctx, sect.contentWPx) : "";
      };
      const hf = {
        hdrFirst: sect.titlePg ? await pickExact(sect.headers, "first") : await pickFallback(sect.headers, "default"),
        hdrEven: evenAndOdd ? await pickFallback(sect.headers, "even") : await pickFallback(sect.headers, "default"),
        hdrDefault: await pickFallback(sect.headers, "default"),
        ftrFirst: sect.titlePg ? await pickExact(sect.footers, "first") : await pickFallback(sect.footers, "default"),
        ftrEven: evenAndOdd ? await pickFallback(sect.footers, "even") : await pickFallback(sect.footers, "default"),
        ftrDefault: await pickFallback(sect.footers, "default")
      };
      if (hf.hdrFirst || hf.hdrDefault) stats.headers++;
      if (hf.ftrFirst || hf.ftrDefault) stats.footers++;
      return hf;
    }

    mountContainer.innerHTML = "";
    const pagesWrap = document.createElement("div");
    pagesWrap.className = "kkt-docx-pages-wrap";
    mountContainer.appendChild(pagesWrap);

    const pageList = [];
    let pageNumCounter = sections[0].sect.pgNumStart || 1;

    function createPage(sect, hf, pageInSect) {
      const isFirst = pageInSect === 1;
      const isEven = pageNumCounter % 2 === 0;
      const outer = document.createElement("div");
      outer.className = "kkt-docx-page-outer";
      const page = document.createElement("div");
      page.className = "kkt-docx-page";
      page.style.width = `${sect.wPx.toFixed(2)}px`;
      page.style.height = `${sect.hPx.toFixed(2)}px`;
      page.style.padding = `${sect.topPx.toFixed(2)}px ${sect.rightPx.toFixed(2)}px ${sect.bottomPx.toFixed(2)}px ${sect.leftPx.toFixed(2)}px`;
      page.dataset.pageNum = String(pageNumCounter++);

      const hdrHtml = isFirst ? hf.hdrFirst : (isEven && evenAndOdd ? hf.hdrEven : hf.hdrDefault);
      if (hdrHtml) {
        const hDiv = document.createElement("div");
        hDiv.className = "kkt-docx-hf kkt-docx-header";
        hDiv.style.cssText = `top:${sect.headerPx.toFixed(2)}px;left:${sect.leftPx.toFixed(2)}px;right:${sect.rightPx.toFixed(2)}px;`;
        hDiv.innerHTML = hdrHtml;
        page.appendChild(hDiv);
      }

      const content = document.createElement("div");
      content.className = "kkt-docx-content";
      const contentH = Math.max(40, sect.hPx - sect.topPx - sect.bottomPx);
      content.style.height = `${contentH.toFixed(2)}px`;
      page.appendChild(content);

      const ftrHtml = isFirst ? hf.ftrFirst : (isEven && evenAndOdd ? hf.ftrEven : hf.ftrDefault);
      if (ftrHtml) {
        const fDiv = document.createElement("div");
        fDiv.className = "kkt-docx-hf kkt-docx-footer";
        fDiv.style.cssText = `bottom:${sect.footerPx.toFixed(2)}px;left:${sect.leftPx.toFixed(2)}px;right:${sect.rightPx.toFixed(2)}px;`;
        fDiv.innerHTML = ftrHtml;
        page.appendChild(fDiv);
      }

      outer.appendChild(page);
      pagesWrap.appendChild(outer);
      const rec = { outer, page, content, contentH, sect };
      pageList.push(rec);
      return rec;
    }

    for (let sIdx = 0; sIdx < sections.length; sIdx++) {
      const { sect, nodes } = sections[sIdx];
      if (sect.pgNumStart) pageNumCounter = sect.pgNumStart;
      const hf = await loadHfHtml(sect);
      let pageInSect = 1;
      let cur = createPage(sect, hf, pageInSect++);

      for (const node of nodes) {
        const nt = ln(node);
        let tokens = [];
        if (nt === "p") {
          tokens = await renderParagraph(node, ctx, { inTable: false, contentWidthPt: sect.contentWPx * 0.75 });
        } else if (nt === "tbl") {
          tokens = [{ kind: "html", html: await renderTable(node, ctx, sect.contentWPx), overlays: [] }];
        } else {
          continue;
        }

        for (const tok of tokens) {
          if (tok.kind === "break" || tok.kind === "savedBreak") {
            if (cur.content.children.length > 0) cur = createPage(sect, hf, pageInSect++);
            continue;
          }
          const holder = document.createElement("div");
          holder.innerHTML = tok.html;
          const el = holder.firstElementChild;
          if (!el) continue;
          cur.content.appendChild(el);

          const curRect = cur.content.getBoundingClientRect();
          const elRect = el.getBoundingClientRect();
          const overflowed = elRect.bottom - curRect.top > cur.contentH + 2;
          if (overflowed && cur.content.children.length > 1) {
            cur.content.removeChild(el);
            cur = createPage(sect, hf, pageInSect++);
            cur.content.appendChild(el);
          }

          if (tok.overlays && tok.overlays.length) {
            mountOverlays(cur, el, tok.overlays);
          }
        }
      }
    }

    if (pageList.length > 1) {
      const last = pageList[pageList.length - 1];
      const txt = (last.content.textContent || "").replace(/\u00a0/g, "").trim();
      if (!txt && !last.content.querySelector("img,table,.kkt-docx-txbx") && !last.page.querySelector(".kkt-docx-anchor")) {
        last.outer.remove();
        pageList.pop();
      }
    }

    const totalPages = pageList.length;
    for (const p of pageList) {
      const pn = p.page.dataset.pageNum;
      p.page.querySelectorAll(".kkt-docx-page-num").forEach((n) => { n.textContent = pn; });
      p.page.querySelectorAll(".kkt-docx-num-pages").forEach((n) => { n.textContent = String(totalPages); });
    }

    const ro = new ResizeObserver(() => {
      const availW = Math.max(320, mountContainer.clientWidth - 32);
      for (const p of pageList) {
        const scale = Math.min(1, availW / p.sect.wPx);
        p.page.style.transform = `scale(${scale})`;
        p.outer.style.width = `${(p.sect.wPx * scale).toFixed(2)}px`;
        p.outer.style.height = `${(p.sect.hPx * scale).toFixed(2)}px`;
      }
    });
    ro.observe(mountContainer);

    // Compact XML diagnostics in DevTools Console
    try {
      const rawXml = new XMLSerializer().serializeToString(docEl);
      const grab = (needle, back, len) => {
        const idx = rawXml.indexOf(needle);
        return idx >= 0 ? rawXml.slice(Math.max(0, idx - back), idx - back + len) : "(not found)";
      };
      console.groupCollapsed(`[Kaakitham DOCX v3 Diagnostics] ${totalPages} pages, ${wordCountRef.n} words`);
      console.table([{
        pages: totalPages,
        words: wordCountRef.n,
        sections: sections.length,
        textBoxes: stats.textBoxes,
        images: stats.images,
        anchors: stats.anchors,
        tables: stats.tables,
        savedBreaks: stats.savedBreaks,
        hasHeader: stats.headers > 0,
        hasFooter: stats.footers > 0,
        titlePg: sections[0].sect.titlePg
      }]);
      console.log("XML — 21ECC301P:", grab("21ECC301P", 350, 950));
      console.log("XML — COLLEGE OF ENGINEERING:", grab("COLLEGE OF ENGINEERING", 450, 1200));
      console.log("XML — Signature:", grab("Signature", 300, 750));
      console.log("XML — DEPARTMENT OF ELECTRONICS:", grab("DEPARTMENT OF ELECTRONICS", 300, 750));
      console.groupEnd();
    } catch (_) {}

    return {
      pageCount: totalPages,
      wordCount: wordCountRef.n,
      pageSizePx: { w: Math.round(defaultSect.wPx), h: Math.round(defaultSect.hPx) },
      stats,
      disconnect: () => ro.disconnect()
    };
  }

  global.KaakithamDocxFix = { importDocxFixed };
})(window);