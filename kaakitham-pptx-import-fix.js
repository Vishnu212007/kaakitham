/**
 * Kaakitham Studio — OOXML PPTX Slide Parser & 1:1 Scaled Renderer (v3)
 * Fixes: full layoutPh -> masterPh fallback chain (missing xfrm/title text),
 * recursive group placeholder indexing, OOXML fontRef priority for non-placeholder
 * shapes (white text on cyan boxes), plus DevTools trace for dropped/key shapes.
 */
(function (global) {
  const EMU_PER_PX = 9525; // 914400 EMU/in ÷ 96 px/in
  const REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

  const PRESET_COLORS = {
    black: "#000000", white: "#FFFFFF", red: "#FF0000", green: "#008000",
    blue: "#0000FF", yellow: "#FFFF00", cyan: "#00FFFF", magenta: "#FF00FF",
    gray: "#808080", grey: "#808080", ltGray: "#D3D3D3", dkGray: "#404040",
    darkGray: "#404040", lightGray: "#D3D3D3", orange: "#FFA500"
  };

  const MIME_BY_EXT = {
    png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg",
    gif: "image/gif", webp: "image/webp", svg: "image/svg+xml",
    bmp: "image/bmp"
  };

  const domParser = new DOMParser();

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
  const getRelAttr = (el, name) =>
    el ? (el.getAttributeNS(REL_NS, name) || el.getAttribute("r:" + name) || "") : "";
  const numAttr = (el, name, fallback = 0) => {
    if (!el) return fallback;
    const raw = el.getAttribute(name);
    const v = raw === null || raw === "" ? NaN : Number(raw);
    return Number.isFinite(v) ? v : fallback;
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
    return doc.getElementsByTagName("parsererror").length > 0 ? null : doc.documentElement;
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

  // Color math (sRGB + HSL + OOXML transforms)
  const clamp01 = (v) => Math.max(0, Math.min(1, v));

  function hexToRgb(hex) {
    const h = hex.replace("#", "").padEnd(6, "0").slice(0, 6);
    return [
      parseInt(h.slice(0, 2), 16) / 255,
      parseInt(h.slice(2, 4), 16) / 255,
      parseInt(h.slice(4, 6), 16) / 255
    ];
  }

  function rgbToHex(r, g, b) {
    const to = (v) => Math.round(clamp01(v) * 255).toString(16).padStart(2, "0");
    return "#" + to(r) + to(g) + to(b);
  }

  function rgbToHsl(r, g, b) {
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h /= 6;
    }
    return [h, s, l];
  }

  function hslToRgb(h, s, l) {
    if (s === 0) return [l, l, l];
    const hue = (p, q, t) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    return [hue(p, q, h + 1 / 3), hue(p, q, h), hue(p, q, h - 1 / 3)];
  }

  function isDarkSolidColor(col) {
    if (!col || typeof col !== "string") return false;
    let r, g, b;
    const hex = col.match(/^#([0-9a-f]{6})$/i);
    if (hex) {
      r = parseInt(hex[1].slice(0, 2), 16);
      g = parseInt(hex[1].slice(2, 4), 16);
      b = parseInt(hex[1].slice(4, 6), 16);
    } else {
      const rgb = col.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/i);
      if (!rgb) return false;
      if (rgb[4] !== undefined && Number(rgb[4]) < 0.45) return false;
      r = Number(rgb[1]); g = Number(rgb[2]); b = Number(rgb[3]);
    }
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.66;
  }

  function applyColorModifiers(hex, node) {
    let [r, g, b] = hexToRgb(hex);
    let alpha = 1;
    const lumMod = child(node, "lumMod");
    const lumOff = child(node, "lumOff");
    const tint = child(node, "tint");
    const shade = child(node, "shade");
    const alphaEl = child(node, "alpha");

    if (lumMod || lumOff) {
      let [h, s, l] = rgbToHsl(r, g, b);
      if (lumMod) l *= numAttr(lumMod, "val", 100000) / 100000;
      if (lumOff) l += numAttr(lumOff, "val", 0) / 100000;
      [r, g, b] = hslToRgb(h, s, clamp01(l));
    }
    if (tint) {
      const t = numAttr(tint, "val", 100000) / 100000;
      r = r * t + (1 - t);
      g = g * t + (1 - t);
      b = b * t + (1 - t);
    }
    if (shade) {
      const sh = numAttr(shade, "val", 100000) / 100000;
      r *= sh; g *= sh; b *= sh;
    }
    if (alphaEl) alpha = clamp01(numAttr(alphaEl, "val", 100000) / 100000);

    if (alpha < 0.999) {
      return `rgba(${Math.round(clamp01(r) * 255)}, ${Math.round(clamp01(g) * 255)}, ${Math.round(clamp01(b) * 255)}, ${alpha.toFixed(3)})`;
    }
    return rgbToHex(r, g, b);
  }

  function resolveColorFromContainer(container, theme, clrMap) {
    if (!container) return null;
    const srgb = child(container, "srgbClr");
    if (srgb) return applyColorModifiers("#" + (srgb.getAttribute("val") || "000000"), srgb);

    const sys = child(container, "sysClr");
    if (sys) {
      const last = sys.getAttribute("lastClr") || "000000";
      return applyColorModifiers("#" + last, sys);
    }

    const scheme = child(container, "schemeClr");
    if (scheme) {
      const rawKey = scheme.getAttribute("val") || "";
      const mappedKey = (clrMap && clrMap[rawKey]) || theme.aliases[rawKey] || rawKey;
      const base = theme.colors[mappedKey] || theme.colors[rawKey] || "#000000";
      return applyColorModifiers(base, scheme);
    }

    const prst = child(container, "prstClr");
    if (prst) {
      const key = prst.getAttribute("val") || "black";
      return applyColorModifiers(PRESET_COLORS[key] || "#000000", prst);
    }
    return null;
  }

  // Theme & table styles loading
  async function loadTheme(zip, presRels) {
    const fallback = {
      colors: {
        dk1: "#000000", lt1: "#FFFFFF", dk2: "#0E2841", lt2: "#E8E8E8",
        accent1: "#156082", accent2: "#E97132", accent3: "#196B24",
        accent4: "#0F9ED5", accent5: "#A02B93", accent6: "#4EA72E",
        hlink: "#467886", folHlink: "#96607D"
      },
      aliases: { tx1: "dk1", bg1: "lt1", tx2: "dk2", bg2: "lt2", phClr: "accent1" },
      fonts: {
        major: '"Aptos Display", "Calibri", "Segoe UI", Arial, sans-serif',
        minor: '"Aptos", "Calibri", "Segoe UI", Arial, sans-serif'
      },
      fillStyles: [],
      lnStyles: []
    };

    const themeRel = presRels ? Object.values(presRels).find((r) => !r.external && r.target && /\/theme$/i.test(r.type)) : null;
    const themeEl = await readXml(zip, (themeRel && themeRel.target) || "ppt/theme/theme1.xml");
    if (!themeEl) return fallback;

    const elements = child(themeEl, "themeElements");
    const clrScheme = child(elements, "clrScheme");
    if (clrScheme) {
      for (const node of clrScheme.children) {
        const srgb = child(node, "srgbClr");
        const sys = child(node, "sysClr");
        const val = srgb?.getAttribute("val") || sys?.getAttribute("lastClr");
        if (val) fallback.colors[ln(node)] = "#" + val;
      }
    }

    const fontScheme = child(elements, "fontScheme");
    const maj = child(child(fontScheme, "majorFont"), "latin")?.getAttribute("typeface");
    const min = child(child(fontScheme, "minorFont"), "latin")?.getAttribute("typeface");
    if (maj) fallback.fonts.major = `"${maj}", "Calibri", "Segoe UI", Arial, sans-serif`;
    if (min) fallback.fonts.minor = `"${min}", "Calibri", "Segoe UI", Arial, sans-serif`;

    const fmtScheme = child(elements, "fmtScheme");
    const fillLst = child(fmtScheme, "fillStyleLst");
    if (fillLst) fallback.fillStyles = Array.from(fillLst.children);
    const lnLst = child(fmtScheme, "lnStyleLst");
    if (lnLst) fallback.lnStyles = Array.from(lnLst.children);

    return fallback;
  }

  async function loadTableStyles(zip) {
    const map = {};
    const el = await readXml(zip, "ppt/tableStyles.xml");
    if (!el) return map;
    for (const st of children(el, "tblStyle")) {
      const id = (st.getAttribute("styleId") || "").trim();
      if (id) map[id] = st;
    }
    return map;
  }

  function resolveFillFromNode(container, theme, clrMap) {
    if (!container) return null;
    if (child(container, "noFill")) return "NONE";
    const solid = child(container, "solidFill");
    if (solid) return resolveColorFromContainer(solid, theme, clrMap);
    const grad = child(container, "gradFill");
    if (grad) {
      const stops = children(child(grad, "gsLst"), "gs");
      if (stops.length) {
        const lin = child(grad, "lin");
        const ang = lin ? Math.round(numAttr(lin, "ang", 5400000) / 60000) + 90 : 180;
        const cssStops = stops.map((gs) => {
          const pos = Math.round(numAttr(gs, "pos", 0) / 1000);
          const col = resolveColorFromContainer(gs, theme, clrMap) || "#000000";
          return `${col} ${pos}%`;
        });
        return `linear-gradient(${ang}deg, ${cssStops.join(", ")})`;
      }
    }
    return null;
  }

  function extractFill(spPr, styleEl, theme, clrMap) {
    const direct = resolveFillFromNode(spPr, theme, clrMap);
    if (direct === "NONE") return null;
    if (direct) return direct;

    const fillRef = child(styleEl, "fillRef");
    if (fillRef && numAttr(fillRef, "idx", 0) > 0) {
      const refCol = resolveColorFromContainer(fillRef, theme, clrMap);
      if (refCol) return refCol;
    }
    return null;
  }

  function extractBorder(spPr, styleEl, theme, clrMap) {
    const lnEl = child(spPr, "ln");
    if (lnEl) {
      if (child(lnEl, "noFill")) return "none";
      const solid = child(lnEl, "solidFill");
      if (solid) {
        const w = Math.max(0.75, numAttr(lnEl, "w", 12700) / EMU_PER_PX);
        const col = resolveColorFromContainer(solid, theme, clrMap) || "#000000";
        return `${w.toFixed(2)}px solid ${col}`;
      }
    }
    const lnRef = child(styleEl, "lnRef");
    if (lnRef && numAttr(lnRef, "idx", 0) > 0) {
      const col = resolveColorFromContainer(lnRef, theme, clrMap);
      if (col) return `1px solid ${col}`;
    }
    return "none";
  }

  function resolveFontFamily(typeface, theme) {
    if (!typeface) return theme.fonts.minor;
    if (typeface === "+mj-lt" || typeface === "+mj-cs") return theme.fonts.major;
    if (typeface === "+mn-lt" || typeface === "+mn-cs") return theme.fonts.minor;
    const safe = String(typeface).replace(/['"<>;\\]/g, "").trim();
    return safe ? `"${safe}", "Calibri", "Segoe UI", Arial, sans-serif` : theme.fonts.minor;
  }

  // Unwrap <mc:AlternateContent> in any tree
  function expandNodes(parentEl) {
    if (!parentEl) return [];
    const out = [];
    for (const node of parentEl.children) {
      if (ln(node) === "AlternateContent") {
        const fb = child(node, "Fallback");
        const ch = child(node, "Choice");
        const picked = fb && fb.children.length ? fb : ch;
        if (picked) out.push(...expandNodes(picked));
      } else {
        out.push(node);
      }
    }
    return out;
  }

  // Placeholder inheritance (recursive + full ordered fallback chain)
  function getPhEl(sp) {
    return child(child(child(sp, "nvSpPr"), "nvPr"), "ph");
  }

  function indexPlaceholders(spTree) {
    const map = {};
    function walk(treeEl) {
      if (!treeEl) return;
      for (const node of expandNodes(treeEl)) {
        const tag = ln(node);
        if (tag === "grpSp") {
          walk(node);
          continue;
        }
        if (tag !== "sp") continue;
        const ph = getPhEl(node);
        if (!ph) continue;
        const type = ph.getAttribute("type") || "";
        const idx = ph.getAttribute("idx") || "";
        const entry = {
          sp: node,
          spPr: child(node, "spPr"),
          style: child(node, "style"),
          txBody: child(node, "txBody")
        };
        if (type && idx) map[`${type}:${idx}`] = entry;
        if (type && !map[type]) map[type] = entry;
        if (idx && !map[`idx:${idx}`]) map[`idx:${idx}`] = entry;
        if (!type && !idx && !map["body"]) map["body"] = entry;
      }
    }
    walk(spTree);
    return map;
  }

  function findPlaceholderChain(ph, layoutPh, masterPh) {
    if (!ph) return [];
    const rawType = ph.getAttribute("type") || "";
    const idx = ph.getAttribute("idx") || "";
    const altType = rawType === "ctrTitle" ? "title" : rawType === "title" ? "ctrTitle" : "";
    const keys = [
      rawType && idx ? `${rawType}:${idx}` : "",
      rawType,
      altType && idx ? `${altType}:${idx}` : "",
      altType,
      idx ? `idx:${idx}` : "",
      !rawType && !idx ? "body" : ""
    ].filter(Boolean);
    const seen = new Set();
    const chain = [];
    for (const src of [layoutPh, masterPh]) {
      for (const k of keys) {
        const hit = src[k];
        if (hit && !seen.has(hit)) {
          seen.add(hit);
          chain.push(hit);
        }
      }
    }
    return chain;
  }

  function readClrMapOverride(node, baseMap) {
    const ovr = child(node, "clrMapOvr");
    const mapping = ovr ? child(ovr, "overrideClrMapping") : null;
    if (!mapping) return baseMap;
    const merged = { ...(baseMap || {}) };
    for (const attr of mapping.attributes) merged[attr.name] = attr.value;
    return merged;
  }

  async function loadSlideContext(zip, slidePath, slideEl, slideNumber, theme, tableStyles, blobCache, debugLog) {
    const rels = await readRels(zip, slidePath);
    let layoutPh = {}, masterPh = {}, clrMap = null, txStyles = null;
    let layoutSpTree = null, masterSpTree = null;
    let layoutRels = {}, masterRels = {};
    let layoutShowMaster = true, layoutBgPr = null, masterBgPr = null;

    const layoutRel = Object.values(rels).find((r) => !r.external && r.target && r.type.endsWith("/slideLayout"));
    if (layoutRel) {
      const layoutEl = await readXml(zip, layoutRel.target);
      if (layoutEl) {
        layoutShowMaster = layoutEl.getAttribute("showMasterSp") !== "0";
        const lcSld = child(layoutEl, "cSld");
        layoutSpTree = child(lcSld, "spTree");
        layoutBgPr = child(child(lcSld, "bg"), "bgPr");
        layoutPh = indexPlaceholders(layoutSpTree);
        layoutRels = await readRels(zip, layoutRel.target);

        const masterRel = Object.values(layoutRels).find((r) => !r.external && r.target && r.type.endsWith("/slideMaster"));
        if (masterRel) {
          const masterEl = await readXml(zip, masterRel.target);
          if (masterEl) {
            const mcSld = child(masterEl, "cSld");
            masterSpTree = child(mcSld, "spTree");
            masterBgPr = child(child(mcSld, "bg"), "bgPr");
            masterPh = indexPlaceholders(masterSpTree);
            masterRels = await readRels(zip, masterRel.target);
            txStyles = child(masterEl, "txStyles");
            const cm = child(masterEl, "clrMap");
            if (cm) {
              clrMap = {};
              for (const attr of cm.attributes) clrMap[attr.name] = attr.value;
            }
          }
        }
        clrMap = readClrMapOverride(layoutEl, clrMap);
      }
    }
    clrMap = readClrMapOverride(slideEl, clrMap);

    const baseCtx = {
      zip, slidePath, slideNumber, rels, theme, tableStyles, clrMap,
      layoutPh, masterPh, txStyles, blobCache, debugLog,
      layoutSpTree, masterSpTree, layoutShowMaster, layoutBgPr, masterBgPr
    };
    baseCtx.layoutCtx = { ...baseCtx, rels: layoutRels };
    baseCtx.masterCtx = { ...baseCtx, rels: masterRels };
    return baseCtx;
  }

  // Transform math (<p:grpSp>)
  function validXfrm(spPr) {
    const xfrm = child(spPr, "xfrm");
    return xfrm && child(xfrm, "off") && child(xfrm, "ext") ? xfrm : null;
  }

  function readBox(spPr, phChain) {
    let xfrm = validXfrm(spPr);
    if (!xfrm && Array.isArray(phChain)) {
      for (const phItem of phChain) {
        xfrm = validXfrm(phItem.spPr);
        if (xfrm) break;
      }
    }
    if (!xfrm) return null;
    const off = child(xfrm, "off");
    const ext = child(xfrm, "ext");
    return {
      x: numAttr(off, "x", 0),
      y: numAttr(off, "y", 0),
      w: numAttr(ext, "cx", 0),
      h: numAttr(ext, "cy", 0),
      rot: numAttr(xfrm, "rot", 0) / 60000,
      flipH: xfrm.getAttribute("flipH") === "1",
      flipV: xfrm.getAttribute("flipV") === "1"
    };
  }

  function mapRect(box, t) {
    return {
      x: (t.ox + box.x * t.sx) / EMU_PER_PX,
      y: (t.oy + box.y * t.sy) / EMU_PER_PX,
      w: (box.w * t.sx) / EMU_PER_PX,
      h: (box.h * t.sy) / EMU_PER_PX,
      rot: box.rot,
      flipH: box.flipH,
      flipV: box.flipV
    };
  }

  function composeGroupTransform(grpSp, parentT) {
    const xfrm = child(child(grpSp, "grpSpPr"), "xfrm");
    if (!xfrm) return parentT;
    const off = child(xfrm, "off");
    const ext = child(xfrm, "ext");
    const chOff = child(xfrm, "chOff");
    const chExt = child(xfrm, "chExt");
    if (!off || !ext || !chOff || !chExt) return parentT;

    const ecx = numAttr(ext, "cx", 0), ecy = numAttr(ext, "cy", 0);
    const ccx = numAttr(chExt, "cx", 0), ccy = numAttr(chExt, "cy", 0);
    if (ccx <= 0 || ccy <= 0) return parentT;

    const rx = ecx / ccx;
    const ry = ecy / ccy;
    return {
      ox: parentT.ox + (numAttr(off, "x", 0) - numAttr(chOff, "x", 0) * rx) * parentT.sx,
      oy: parentT.oy + (numAttr(off, "y", 0) - numAttr(chOff, "y", 0) * ry) * parentT.sy,
      sx: parentT.sx * rx,
      sy: parentT.sy * ry
    };
  }

  // Text body rendering (separates local/ph defs vs txStyles so fontRef wins on regular shapes)
  function collectLocalDefChain(pPr, lvl, lstStyle, phChain) {
    const lvlTag = `lvl${lvl + 1}pPr`;
    const list = [];
    const pDef = child(pPr, "defRPr");
    if (pDef) list.push(pDef);
    const localDef = child(child(lstStyle, lvlTag), "defRPr");
    if (localDef) list.push(localDef);
    if (Array.isArray(phChain)) {
      for (const phItem of phChain) {
        if (!phItem.txBody) continue;
        const phDef = child(child(child(phItem.txBody, "lstStyle"), lvlTag), "defRPr");
        if (phDef) list.push(phDef);
      }
    }
    return list;
  }

  function collectTxStylesDefChain(lvl, txStyles, phType) {
    if (!txStyles) return [];
    const lvlTag = `lvl${lvl + 1}pPr`;
    const styleTag = phType === "title" || phType === "ctrTitle" ? "titleStyle"
      : phType === "body" || phType === "subTitle" ? "bodyStyle" : "otherStyle";
    const masterDef = child(child(child(txStyles, styleTag), lvlTag), "defRPr");
    return masterDef ? [masterDef] : [];
  }

  function renderTxBody(txBody, ctx, styleEl, phType, opts = {}) {
    if (!txBody) return "";
    const bodyPr = child(txBody, "bodyPr");
    const phBodyPr = Array.isArray(opts.phChain)
      ? opts.phChain.map((item) => child(item.txBody, "bodyPr")).find(Boolean) || null
      : null;
    const lstStyle = child(txBody, "lstStyle");
    const anchor = bodyPr?.getAttribute("anchor") || phBodyPr?.getAttribute("anchor") || opts.anchor || "t";
    const justify = anchor === "ctr" ? "center" : anchor === "b" ? "flex-end" : "flex-start";

    const insVal = (attr, def) => {
      if (bodyPr && bodyPr.getAttribute(attr) !== null) return numAttr(bodyPr, attr, def);
      if (phBodyPr && phBodyPr.getAttribute(attr) !== null) return numAttr(phBodyPr, attr, def);
      return def;
    };
    const padL = insVal("lIns", opts.padL ?? 91440) / EMU_PER_PX;
    const padR = insVal("rIns", opts.padR ?? 91440) / EMU_PER_PX;
    const padT = insVal("tIns", opts.padT ?? 45720) / EMU_PER_PX;
    const padB = insVal("bIns", opts.padB ?? 45720) / EMU_PER_PX;

    const normAutofit = child(bodyPr, "normAutofit") || child(phBodyPr, "normAutofit");
    const fontScale = normAutofit ? numAttr(normAutofit, "fontScale", 100000) / 100000 : 1;

    const fontRef = child(styleEl, "fontRef");
    const styleFontColor = resolveColorFromContainer(fontRef, ctx.theme, ctx.clrMap);
    const darkBg = isDarkSolidColor(opts.bgFill);
    const autoContrastColor = darkBg ? "#FFFFFF" : "#000000";

    const paragraphs = children(txBody, "p");
    const pHtml = paragraphs.map((p) => {
      const pPr = child(p, "pPr");
      const lvl = numAttr(pPr, "lvl", 0);
      const lvlTag = `lvl${lvl + 1}pPr`;
      const styleTag = phType === "title" || phType === "ctrTitle" ? "titleStyle"
        : phType === "body" || phType === "subTitle" ? "bodyStyle" : "otherStyle";
      const inhPPr = [
        pPr,
        child(lstStyle, lvlTag),
        ...(Array.isArray(opts.phChain) ? opts.phChain.map((it) => child(child(it.txBody, "lstStyle"), lvlTag)) : []),
        child(child(ctx.txStyles, styleTag), lvlTag)
      ].filter(Boolean);
      const firstPAttr = (attr) => {
        for (const node of inhPPr) {
          const val = node.getAttribute(attr);
          if (val !== null && val !== "") return val;
        }
        return "";
      };
      const algnMap = { l: "left", ctr: "center", r: "right", just: "justify" };
      const algn = algnMap[firstPAttr("algn")] || opts.defaultAlign || "left";
      const marL = numAttr(pPr, "marL", 0) / EMU_PER_PX;
      const indent = numAttr(pPr, "indent", 0) / EMU_PER_PX;

      const lnSpcPct = child(child(pPr, "lnSpc"), "spcPct");
      const lineHeight = lnSpcPct ? Math.max(1.05, (numAttr(lnSpcPct, "val", 100000) / 100000) * 1.15) : 1.15;
      const spcBefPt = numAttr(child(child(pPr, "spcBef"), "spcPts"), "val", 0) / 100;
      const spcAftPt = numAttr(child(child(pPr, "spcAft"), "spcPts"), "val", 0) / 100;

      const buNone = child(pPr, "buNone");
      const buChar = child(pPr, "buChar")?.getAttribute("char") || "";
      const buAutoNum = child(pPr, "buAutoNum");
      const buColor = resolveColorFromContainer(child(pPr, "buClr"), ctx.theme, ctx.clrMap);

      const localChain = collectLocalDefChain(pPr, lvl, lstStyle, opts.phChain);
      const masterChain = collectTxStylesDefChain(lvl, ctx.txStyles, phType);
      const defChain = [...localChain, ...masterChain];

      const firstAttr = (chain, attr) => {
        for (const d of chain) {
          const v = d.getAttribute(attr);
          if (v !== null && v !== "") return v;
        }
        return null;
      };
      const firstColor = (chain) => {
        for (const d of chain) {
          const c = resolveColorFromContainer(child(d, "solidFill"), ctx.theme, ctx.clrMap);
          if (c) return c;
        }
        return null;
      };
      const firstTypeface = (chain) => {
        for (const d of chain) {
          const tf = child(d, "latin")?.getAttribute("typeface");
          if (tf) return tf;
        }
        return "";
      };

      const runs = [];
      for (const node of p.children) {
        const tag = ln(node);
        if (tag === "br") {
          runs.push("<br>");
          continue;
        }
        if (tag !== "r" && tag !== "fld") continue;
        const rPr = child(node, "rPr");
        const t = child(node, "t")?.textContent ?? "";
        if (!t) continue;

        const szRaw = numAttr(rPr, "sz", Number(firstAttr(defChain, "sz") || opts.defaultSz || 1800));
        const fontSizePt = (szRaw / 100) * fontScale;
        const bVal = rPr?.getAttribute("b") ?? firstAttr(defChain, "b");
        const bold = bVal === "1" || (opts.defaultBold === true && bVal !== "0");
        const iVal = rPr?.getAttribute("i") ?? firstAttr(defChain, "i");
        const italic = iVal === "1";
        const u = rPr?.getAttribute("u") || firstAttr(defChain, "u");
        const underline = u && u !== "none";
        const strike = (rPr?.getAttribute("strike") || firstAttr(defChain, "strike") || "noStrike") !== "noStrike";

        const explicitRunColor = resolveColorFromContainer(child(rPr, "solidFill"), ctx.theme, ctx.clrMap);
        const localDefColor = firstColor(localChain);
        const txStyleColor = firstColor(masterChain);

        // OOXML priority: fontRef beats txStyles on regular shapes; dark-bg fallback avoids black-on-cyan
        const color = opts.isPlaceholder
          ? (explicitRunColor || localDefColor || opts.defaultColor || txStyleColor || styleFontColor || autoContrastColor)
          : (explicitRunColor || localDefColor || opts.defaultColor || styleFontColor || (darkBg ? "#FFFFFF" : (txStyleColor || "#000000")));

        if (opts.trace && !opts.trace.firstColor) opts.trace.firstColor = color;

        const typeface = child(rPr, "latin")?.getAttribute("typeface") || firstTypeface(defChain);
        const family = resolveFontFamily(typeface, ctx.theme);

        const deco = [underline ? "underline" : "", strike ? "line-through" : ""].filter(Boolean).join(" ") || "none";
        runs.push(
          `<span style="font-size:${fontSizePt.toFixed(2)}pt;color:${color};font-family:${esc(family)};font-weight:${bold ? 700 : 400};font-style:${italic ? "italic" : "normal"};text-decoration:${deco};">${esc(t)}</span>`
        );
      }

      if (!runs.length) {
        const emptySz = (Number(firstAttr(defChain, "sz") || opts.defaultSz || 1200) / 100) * fontScale;
        return `<div style="min-height:${emptySz.toFixed(1)}pt;"> </div>`;
      }

      const bulletColor = opts.isPlaceholder
        ? (opts.defaultColor || styleFontColor || firstColor(localChain) || firstColor(masterChain) || autoContrastColor)
        : (opts.defaultColor || styleFontColor || (darkBg ? "#FFFFFF" : (firstColor(defChain) || "#000000")));
      const bulletHtml = !buNone && (buChar || buAutoNum)
        ? `<span class="kkt-bullet" style="color:${buColor || bulletColor};margin-right:0.35em;">${esc(buChar || "•")}</span>`
        : "";

      const padLeft = Math.max(0, marL + (bulletHtml ? Math.min(0, indent) : 0));
      return `<div class="kkt-p" style="text-align:${algn};line-height:${lineHeight.toFixed(2)};margin-top:${spcBefPt.toFixed(1)}pt;margin-bottom:${spcAftPt.toFixed(1)}pt;padding-left:${padLeft.toFixed(1)}px;">${bulletHtml}${runs.join("")}</div>`;
    });

    return `<div class="kkt-tx" style="justify-content:${justify};padding:${padT.toFixed(1)}px ${padR.toFixed(1)}px ${padB.toFixed(1)}px ${padL.toFixed(1)}px;">${pHtml.join("")}</div>`;
  }

  // Image rendering (<a:srcRect> crop) + KaakithamCore.media lifecycle
  async function getMediaUrl(zip, target, blobCache, mediaScope = "pptx-fix") {
    if (blobCache[target]) return blobCache[target];
    const f = zip.file(target);
    if (!f) return "";
    const bytes = await f.async("uint8array");
    const ext = target.split(".").pop().toLowerCase();
    const blob = new Blob([bytes], { type: MIME_BY_EXT[ext] || "application/octet-stream" });
    const mediaApi = global.KaakithamCore && global.KaakithamCore.media;
    const url = (mediaApi && typeof mediaApi.createUrl === "function")
      ? mediaApi.createUrl(blob, mediaScope)
      : URL.createObjectURL(blob);
    blobCache[target] = url;
    return url;
  }

  let svgDefSeq = 0;

  function extractEffectsCss(spPr, theme, clrMap, useDropShadow) {
    const effLst = child(spPr, "effectLst");
    if (!effLst) return "";
    const filters = [];
    const shadows = [];
    const shdw = child(effLst, "outerShdw");
    if (shdw) {
      const blur = Math.max(0, numAttr(shdw, "blurRad", 50800) / EMU_PER_PX);
      const dist = Math.max(0, numAttr(shdw, "dist", 38100) / EMU_PER_PX);
      const dirRad = (numAttr(shdw, "dir", 2700000) / 60000) * (Math.PI / 180);
      const ox = dist * Math.cos(dirRad);
      const oy = dist * Math.sin(dirRad);
      const col = resolveColorFromContainer(shdw, theme, clrMap) || "rgba(0,0,0,0.28)";
      shadows.push(`${ox.toFixed(1)}px ${oy.toFixed(1)}px ${blur.toFixed(1)}px ${col}`);
      filters.push(`drop-shadow(${ox.toFixed(1)}px ${oy.toFixed(1)}px ${(blur * 0.65).toFixed(1)}px ${col})`);
    }
    const glow = child(effLst, "glow");
    if (glow) {
      const rad = Math.max(1, numAttr(glow, "rad", 63500) / EMU_PER_PX);
      const col = resolveColorFromContainer(glow, theme, clrMap) || "rgba(56,189,248,0.55)";
      shadows.push(`0 0 ${rad.toFixed(1)}px ${col}`);
      filters.push(`drop-shadow(0 0 ${(rad * 0.65).toFixed(1)}px ${col})`);
    }
    if (useDropShadow) return filters.length ? `filter:${filters.join(" ")};` : "";
    return shadows.length ? `box-shadow:${shadows.join(",")};` : "";
  }

  function extractLineInfo(spPr, styleEl, theme, clrMap) {
    const lnEl = child(spPr, "ln");
    let color = "";
    let widthPx = 0;
    let dash = "";
    let headEnd = null;
    let tailEnd = null;
    if (lnEl) {
      if (child(lnEl, "noFill")) {
        return { none: true, color: "", widthPx: 0, dash: "", headEnd: null, tailEnd: null };
      }
      const solid = child(lnEl, "solidFill");
      if (solid) {
        widthPx = Math.max(0.75, numAttr(lnEl, "w", 12700) / EMU_PER_PX);
        color = resolveColorFromContainer(solid, theme, clrMap) || "#000000";
      }
      const prstDash = child(lnEl, "prstDash")?.getAttribute("val") || "";
      if (prstDash === "dash" || prstDash === "lgDash") dash = "6,4";
      else if (prstDash === "dot" || prstDash === "sysDot") dash = "2,3";
      else if (prstDash === "dashDot" || prstDash === "lgDashDot") dash = "6,3,2,3";
      else if (prstDash === "sysDash") dash = "4,3";
      const hNode = child(lnEl, "headEnd");
      const tNode = child(lnEl, "tailEnd");
      if (hNode && hNode.getAttribute("type") && hNode.getAttribute("type") !== "none") {
        headEnd = { type: hNode.getAttribute("type"), w: hNode.getAttribute("w") || "med", len: hNode.getAttribute("len") || "med" };
      }
      if (tNode && tNode.getAttribute("type") && tNode.getAttribute("type") !== "none") {
        tailEnd = { type: tNode.getAttribute("type"), w: tNode.getAttribute("w") || "med", len: tNode.getAttribute("len") || "med" };
      }
    }
    if (!color) {
      const lnRef = child(styleEl, "lnRef");
      if (lnRef && numAttr(lnRef, "idx", 0) > 0) {
        color = resolveColorFromContainer(lnRef, theme, clrMap) || "";
        if (color) widthPx = 1.25;
      }
    }
    return { none: false, color, widthPx, dash, headEnd, tailEnd };
  }

  function buildArrowMarker(id, endSpec, color, isStart) {
    const scaleMap = { sm: 0.75, med: 1, lg: 1.35 };
    const mw = 8 * (scaleMap[endSpec.len] || 1);
    const mh = 8 * (scaleMap[endSpec.w] || 1);
    const refX = isStart ? 1 : mw - 1;
    const refY = mh / 2;
    let body = "";
    const t = endSpec.type;
    if (t === "oval") {
      body = `<circle cx="${(mw / 2).toFixed(2)}" cy="${refY.toFixed(2)}" r="${(Math.min(mw, mh) * 0.38).toFixed(2)}" fill="${color}"/>`;
    } else if (t === "diamond") {
      body = `<polygon points="0,${refY.toFixed(2)} ${(mw / 2).toFixed(2)},0 ${mw.toFixed(2)},${refY.toFixed(2)} ${(mw / 2).toFixed(2)},${mh.toFixed(2)}" fill="${color}"/>`;
    } else if (t === "arrow") {
      body = isStart
        ? `<polyline points="${mw.toFixed(2)},1 1,${refY.toFixed(2)} ${mw.toFixed(2)},${(mh - 1).toFixed(2)}" fill="none" stroke="${color}" stroke-width="1.6"/>`
        : `<polyline points="1,1 ${mw.toFixed(2)},${refY.toFixed(2)} 1,${(mh - 1).toFixed(2)}" fill="none" stroke="${color}" stroke-width="1.6"/>`;
    } else {
      const notch = t === "stealth" ? (isStart ? mw * 0.75 : mw * 0.25) : (isStart ? mw : 0);
      body = isStart
        ? `<polygon points="${mw.toFixed(2)},0 0,${refY.toFixed(2)} ${mw.toFixed(2)},${mh.toFixed(2)} ${notch.toFixed(2)},${refY.toFixed(2)}" fill="${color}"/>`
        : `<polygon points="0,0 ${mw.toFixed(2)},${refY.toFixed(2)} 0,${mh.toFixed(2)} ${notch.toFixed(2)},${refY.toFixed(2)}" fill="${color}"/>`;
    }
    return `<marker id="${id}" markerWidth="${mw.toFixed(2)}" markerHeight="${mh.toFixed(2)}" refX="${refX.toFixed(2)}" refY="${refY.toFixed(2)}" orient="auto" markerUnits="strokeWidth">${body}</marker>`;
  }

  function renderConnectorSvg(r, lnInfo, flipH, flipV) {
    const stroke = lnInfo.color || "#0f172a";
    const sw = Math.max(1, lnInfo.widthPx || 1.5);
    const w = Math.max(2, r.w);
    const h = Math.max(2, r.h);
    const x1 = flipH ? w : 0;
    const x2 = flipH ? 0 : w;
    const y1 = r.h < 2 ? h / 2 : (flipV ? h : 0);
    const y2 = r.h < 2 ? h / 2 : (flipV ? 0 : h);
    const defs = [];
    let mStart = "";
    let mEnd = "";
    if (lnInfo.headEnd) {
      const id = `kkt_m_${++svgDefSeq}`;
      defs.push(buildArrowMarker(id, lnInfo.headEnd, stroke, true));
      mStart = ` marker-start="url(#${id})"`;
    }
    if (lnInfo.tailEnd) {
      const id = `kkt_m_${++svgDefSeq}`;
      defs.push(buildArrowMarker(id, lnInfo.tailEnd, stroke, false));
      mEnd = ` marker-end="url(#${id})"`;
    }
    const dashAttr = lnInfo.dash ? ` stroke-dasharray="${lnInfo.dash}"` : "";
    return `<svg viewBox="0 0 ${w.toFixed(2)} ${h.toFixed(2)}" style="position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none;">${defs.length ? `<defs>${defs.join("")}</defs>` : ""}<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" stroke="${stroke}" stroke-width="${sw.toFixed(2)}" stroke-linecap="round"${dashAttr}${mStart}${mEnd}/></svg>`;
  }

  function renderCustomGeomSvg(custGeom, r, box, fill, lnInfo) {
    const pathLst = child(custGeom, "pathLst");
    if (!pathLst) return "";
    const paths = children(pathLst, "path");
    if (!paths.length) return "";
    const defs = [];
    let svgFill = fill || "none";
    if (svgFill.startsWith("linear-gradient(")) {
      const stops = svgFill.match(/(#[0-9a-f]{3,8}|rgba?\([^)]+\))\s+(\d+)%/gi) || [];
      if (stops.length >= 2) {
        const gid = `kkt_g_${++svgDefSeq}`;
        const stopEls = stops.map(st => {
          const m = st.match(/^(.*)\s+(\d+)%$/);
          return m ? `<stop offset="${m[2]}%" stop-color="${m[1].trim()}"/>` : "";
        }).join("");
        defs.push(`<linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">${stopEls}</linearGradient>`);
        svgFill = `url(#${gid})`;
      } else {
        svgFill = "none";
      }
    }
    const strokeAttr = (!lnInfo.none && lnInfo.color)
      ? ` stroke="${lnInfo.color}" stroke-width="${Math.max(1, lnInfo.widthPx || 1).toFixed(2)}" vector-effect="non-scaling-stroke"${lnInfo.dash ? ` stroke-dasharray="${lnInfo.dash}"` : ""}`
      : "";
    const defW = Math.max(1, box.w || r.w * EMU_PER_PX);
    const defH = Math.max(1, box.h || r.h * EMU_PER_PX);
    const pathEls = [];
    let refW = defW;
    let refH = defH;

    paths.forEach((pEl, idx) => {
      const pw = Math.max(1, numAttr(pEl, "w", defW));
      const ph = Math.max(1, numAttr(pEl, "h", defH));
      if (idx === 0) { refW = pw; refH = ph; }
      const d = [];
      let curX = 0;
      let curY = 0;
      for (const cmd of pEl.children) {
        const tag = ln(cmd);
        if (tag === "moveTo") {
          const pt = child(cmd, "pt");
          if (pt) {
            curX = numAttr(pt, "x", 0);
            curY = numAttr(pt, "y", 0);
            d.push(`M${curX} ${curY}`);
          }
        } else if (tag === "lnTo") {
          const pt = child(cmd, "pt");
          if (pt) {
            curX = numAttr(pt, "x", 0);
            curY = numAttr(pt, "y", 0);
            d.push(`L${curX} ${curY}`);
          }
        } else if (tag === "cubicBezTo") {
          const pts = children(cmd, "pt");
          if (pts.length === 3) {
            curX = numAttr(pts[2], "x", 0);
            curY = numAttr(pts[2], "y", 0);
            d.push(`C${numAttr(pts[0], "x", 0)} ${numAttr(pts[0], "y", 0)} ${numAttr(pts[1], "x", 0)} ${numAttr(pts[1], "y", 0)} ${curX} ${curY}`);
          }
        } else if (tag === "quadBezTo") {
          const pts = children(cmd, "pt");
          if (pts.length === 2) {
            curX = numAttr(pts[1], "x", 0);
            curY = numAttr(pts[1], "y", 0);
            d.push(`Q${numAttr(pts[0], "x", 0)} ${numAttr(pts[0], "y", 0)} ${curX} ${curY}`);
          }
        } else if (tag === "arcTo") {
          const wR = Math.max(1, numAttr(cmd, "wR", 0));
          const hR = Math.max(1, numAttr(cmd, "hR", 0));
          const stAng = numAttr(cmd, "stAng", 0);
          const swAng = numAttr(cmd, "swAng", 0);
          const st = (stAng / 60000) * (Math.PI / 180);
          const sw = (swAng / 60000) * (Math.PI / 180);
          const cx = curX - wR * Math.cos(st);
          const cy = curY - hR * Math.sin(st);
          curX = cx + wR * Math.cos(st + sw);
          curY = cy + hR * Math.sin(st + sw);
          const largeArc = Math.abs(swAng) > 10800000 ? 1 : 0;
          const sweep = swAng >= 0 ? 1 : 0;
          d.push(`A${wR} ${hR} 0 ${largeArc} ${sweep} ${curX.toFixed(2)} ${curY.toFixed(2)}`);
        } else if (tag === "close") {
          d.push("Z");
        }
      }
      if (d.length) {
        const pFill = pEl.getAttribute("fill") === "none" ? "none" : svgFill;
        pathEls.push(`<path d="${d.join(" ")}" fill="${pFill}"${strokeAttr}/>`);
      }
    });
    if (!pathEls.length) return "";
    return `<svg viewBox="0 0 ${refW} ${refH}" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none;">${defs.length ? `<defs>${defs.join("")}</defs>` : ""}${pathEls.join("")}</svg>`;
  }

  async function renderPic(picEl, ctx, parentT) {
    const spPr = child(picEl, "spPr");
    const box = readBox(spPr, []);
    if (!box) return "";
    const r = mapRect(box, parentT);
    const blipFill = child(picEl, "blipFill");
    const rId = getRelAttr(child(blipFill, "blip"), "embed");
    const rel = ctx.rels[rId];
    if (!rel || rel.external) return "";
    const url = await getMediaUrl(ctx.zip, rel.target, ctx.blobCache, ctx.mediaScope);
    if (!url) return "";

    const srcRect = child(blipFill, "srcRect");
    const l = numAttr(srcRect, "l", 0) / 100000;
    const t = numAttr(srcRect, "t", 0) / 100000;
    const ri = numAttr(srcRect, "r", 0) / 100000;
    const b = numAttr(srcRect, "b", 0) / 100000;
    const vw = Math.max(0.01, 1 - l - ri);
    const vh = Math.max(0.01, 1 - t - b);

    const tf = [
      r.rot ? `rotate(${r.rot.toFixed(2)}deg)` : "",
      r.flipH ? "scaleX(-1)" : "",
      r.flipV ? "scaleY(-1)" : ""
    ].filter(Boolean).join(" ");
    const tfStyle = tf ? `transform:${tf};` : "";
    const fxStyle = extractEffectsCss(spPr, ctx.theme, ctx.clrMap, true);
    const imgStyle = `position:absolute;width:${(100 / vw).toFixed(2)}%;height:${(100 / vh).toFixed(2)}%;left:${((-l * 100) / vw).toFixed(2)}%;top:${((-t * 100) / vh).toFixed(2)}%;object-fit:fill;`;
    return `<div class="kkt-el kkt-pic" style="left:${r.x.toFixed(2)}px;top:${r.y.toFixed(2)}px;width:${r.w.toFixed(2)}px;height:${r.h.toFixed(2)}px;overflow:hidden;${tfStyle}${fxStyle}"><img src="${url}" alt="" style="${imgStyle}" draggable="false"></div>`;
  }

  // Shape rendering (fill + border + text + custGeom + connectors + effects + placeholder chain)
  function renderShape(spEl, ctx, parentT, skipPlaceholders) {
    const ph = getPhEl(spEl);
    if (skipPlaceholders && ph) return "";

    const phType = ph?.getAttribute("type") || "";
    const phChain = findPlaceholderChain(ph, ctx.layoutPh, ctx.masterPh);

    const spPr = child(spEl, "spPr");
    let styleEl = child(spEl, "style");
    if (!styleEl) {
      for (const phItem of phChain) {
        if (phItem.style) { styleEl = phItem.style; break; }
      }
    }

    const box = readBox(spPr, phChain);
    const rawText = (child(spEl, "txBody")?.textContent || "").trim().replace(/\s+/g, " ").slice(0, 50);
    const fRef = child(styleEl, "fontRef");
    const fRefInfo = fRef
      ? `idx=${fRef.getAttribute("idx") || ""} ${child(fRef, "schemeClr")?.getAttribute("val") || child(fRef, "srgbClr")?.getAttribute("val") || ""}`.trim()
      : "none";

    if (!box) {
      if (rawText && ctx.debugLog) {
        ctx.debugLog.push({
          slide: ctx.slideNumber,
          status: "DROPPED_NO_XFRM",
          text: rawText,
          isPh: !!ph,
          phType,
          phIdx: ph?.getAttribute("idx") || "",
          phHits: phChain.length,
          fill: "n/a",
          textColor: "n/a",
          fontRef: fRefInfo
        });
      }
      return "";
    }
    const r = mapRect(box, parentT);

    const directFill = resolveFillFromNode(spPr, ctx.theme, ctx.clrMap);
    let fill = null;
    if (directFill !== "NONE") {
      fill = directFill || extractFill(spPr, styleEl, ctx.theme, ctx.clrMap);
      if (!fill) {
        for (const phItem of phChain) {
          fill = extractFill(phItem.spPr, phItem.style, ctx.theme, ctx.clrMap);
          if (fill) break;
        }
      }
    }
    const border = extractBorder(spPr, styleEl, ctx.theme, ctx.clrMap);
    const lnInfo = extractLineInfo(spPr, styleEl, ctx.theme, ctx.clrMap);

    let prstGeom = child(spPr, "prstGeom");
    let custGeom = child(spPr, "custGeom");
    if (!prstGeom && !custGeom) {
      for (const phItem of phChain) {
        prstGeom = child(phItem.spPr, "prstGeom");
        custGeom = child(phItem.spPr, "custGeom");
        if (prstGeom || custGeom) break;
      }
    }
    const prst = prstGeom?.getAttribute("prst") || "rect";
    const isConnector = ln(spEl) === "cxnSp" || prst === "line" || /^straightConnector/i.test(prst);
    const connR = isConnector
      ? {
          ...r,
          x: r.w < 2 ? r.x - 1 : r.x,
          y: r.h < 2 ? r.y - 1 : r.y,
          w: Math.max(2, r.w),
          h: Math.max(2, r.h)
        }
      : r;
    const custSvg = (!isConnector && custGeom) ? renderCustomGeomSvg(custGeom, r, box, fill, lnInfo) : "";
    const connSvg = isConnector ? renderConnectorSvg(connR, lnInfo, r.flipH, r.flipV) : "";
    const radius = prst === "ellipse" ? "50%" : prst === "roundRect" ? "10px" : "0";
    const tf = isConnector
      ? (r.rot ? `rotate(${r.rot.toFixed(2)}deg)` : "")
      : [
          r.rot ? `rotate(${r.rot.toFixed(2)}deg)` : "",
          r.flipH ? "scaleX(-1)" : "",
          r.flipV ? "scaleY(-1)" : ""
        ].filter(Boolean).join(" ");
    const fxStyle = extractEffectsCss(spPr, ctx.theme, ctx.clrMap, !!(custSvg || connSvg));

    const trace = {};
    const txHtml = renderTxBody(child(spEl, "txBody"), ctx, styleEl, phType, {
      bgFill: fill,
      phChain,
      isPlaceholder: !!ph,
      trace
    });

    if (rawText && ctx.debugLog && /Problem Statement|RA2411004010332|Innovation|Objective/i.test(rawText)) {
      ctx.debugLog.push({
        slide: ctx.slideNumber,
        status: "RENDERED",
        text: rawText,
        isPh: !!ph,
        phType,
        phIdx: ph?.getAttribute("idx") || "",
        phHits: phChain.length,
        rect: `${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.w)}x${Math.round(r.h)}`,
        fill: fill || "none",
        textColor: trace.firstColor || "none",
        fontRef: fRefInfo
      });
    }

    const useCssBox = !custSvg && !connSvg;
    const bgStyle = (useCssBox && fill) ? `background:${fill};` : "";
    const borderStyle = useCssBox ? `border:${border};border-radius:${radius};` : "border:none;";
    const tfStyle = tf ? `transform:${tf};` : "";
    return `<div class="kkt-el kkt-sp" style="left:${connR.x.toFixed(2)}px;top:${connR.y.toFixed(2)}px;width:${connR.w.toFixed(2)}px;height:${connR.h.toFixed(2)}px;${bgStyle}${borderStyle}${tfStyle}${fxStyle}">${custSvg}${connSvg}${txHtml}</div>`;
  }

  // Table rendering (<a:tbl> + tableStyles.xml)
  function extractTblPartStyle(tblStyle, partName, theme, clrMap) {
    const part = child(tblStyle, partName);
    if (!part) return { fill: null, color: null, bold: false };
    const tcTx = child(part, "tcTxStyle");
    const tcSt = child(part, "tcStyle");
    const color = resolveColorFromContainer(tcTx, theme, clrMap);
    const bold = tcTx?.getAttribute("b") === "on";
    const fillNode = child(tcSt, "fill");
    const fillRef = child(tcSt, "fillRef");
    const directFill = resolveFillFromNode(fillNode, theme, clrMap);
    const fill = directFill === "NONE" ? null
      : (directFill || resolveColorFromContainer(fillRef, theme, clrMap));
    return { fill, color, bold };
  }

  function renderTable(tblEl, r, ctx) {
    const tblPr = child(tblEl, "tblPr");
    const styleId = (child(tblPr, "tableStyleId")?.textContent || "").trim();
    const tblStyle = styleId ? ctx.tableStyles[styleId] : null;
    const isFirstRowOn = tblPr?.getAttribute("firstRow") === "1";
    const isBandRow = tblPr?.getAttribute("bandRow") === "1";

    const wholeSt = tblStyle ? extractTblPartStyle(tblStyle, "wholeTbl", ctx.theme, ctx.clrMap) : {};
    const firstRowSt = tblStyle && isFirstRowOn ? extractTblPartStyle(tblStyle, "firstRow", ctx.theme, ctx.clrMap) : {};
    const band1St = tblStyle && isBandRow ? extractTblPartStyle(tblStyle, "band1H", ctx.theme, ctx.clrMap) : {};
    const band2St = tblStyle && isBandRow ? extractTblPartStyle(tblStyle, "band2H", ctx.theme, ctx.clrMap) : {};

    const gridCols = children(child(tblEl, "tblGrid"), "gridCol");
    const colWidths = gridCols.map((c) => numAttr(c, "w", 1000000) / EMU_PER_PX);
    const rows = children(tblEl, "tr");
    const rowsHtml = rows.map((tr, rIdx) => {
      const h = numAttr(tr, "h", 370840) / EMU_PER_PX;
      const rowSt = rIdx === 0 && isFirstRowOn
        ? firstRowSt
        : (isBandRow ? ((rIdx - (isFirstRowOn ? 1 : 0)) % 2 === 0 ? band1St : band2St) : {});
      const cells = children(tr, "tc").map((tc, cIdx) => {
        if (tc.getAttribute("hMerge") === "1" || tc.getAttribute("vMerge") === "1") return "";
        const colSpan = Math.max(1, Math.round(numAttr(tc, "gridSpan", 1)));
        const rowSpan = Math.max(1, Math.round(numAttr(tc, "rowSpan", 1)));
        const tcPr = child(tc, "tcPr");
        const directFill = resolveFillFromNode(tcPr, ctx.theme, ctx.clrMap);
        const fill = directFill === "NONE" ? "transparent"
          : (directFill || rowSt.fill || wholeSt.fill || "transparent");
        const defaultColor = rowSt.color || wholeSt.color || null;
        const defaultBold = rowSt.bold || wholeSt.bold || false;
        const anchor = tcPr?.getAttribute("anchor") || "t";
        const tx = renderTxBody(child(tc, "txBody"), ctx, null, "", {
          anchor,
          defaultSz: 1400,
          bgFill: fill === "transparent" ? null : fill,
          defaultColor,
          defaultBold,
          isPlaceholder: false
        });
        const w = colWidths.slice(cIdx, cIdx + colSpan).reduce((a, b) => a + b, 0);
        return `<td colspan="${colSpan}" rowspan="${rowSpan}" style="background:${fill};width:${w.toFixed(1)}px;height:${h.toFixed(1)}px;padding:0;vertical-align:top;border:2px solid #ffffff;">${tx}</td>`;
      }).join("");
      return `<tr>${cells}</tr>`;
    }).join("");

    return `<div class="kkt-el kkt-tbl" style="left:${r.x.toFixed(2)}px;top:${r.y.toFixed(2)}px;width:${r.w.toFixed(2)}px;height:${r.h.toFixed(2)}px;"><table style="width:100%;height:100%;border-collapse:collapse;table-layout:fixed;">${rowsHtml}</table></div>`;
  }

  function renderChartSummary(chartRoot, r, ctx) {
    if (!chartRoot) return "";
    const findFirst = (node, name) => {
      if (!node) return null;
      const all = node.getElementsByTagName("*");
      for (let i = 0; i < all.length; i++) if (ln(all[i]) === name) return all[i];
      return null;
    };
    const titleNode = findFirst(chartRoot, "title");
    const titleParts = titleNode ? Array.from(titleNode.getElementsByTagName("*")).filter(n => ln(n) === "t").map(n => n.textContent || "") : [];
    const chartTitle = titleParts.join("").trim() || "Chart";
    const plotArea = findFirst(chartRoot, "plotArea");
    if (!plotArea) return "";

    const chartTypes = ["barChart", "bar3DChart", "lineChart", "pieChart", "doughnutChart", "areaChart", "scatterChart", "radarChart"];
    let chartTypeEl = null;
    let chartKind = "bar";
    for (const ct of chartTypes) {
      const hit = findFirst(plotArea, ct);
      if (hit) {
        chartTypeEl = hit;
        chartKind = ct.replace(/3DChart|Chart/g, "");
        break;
      }
    }
    if (!chartTypeEl) return "";

    const series = children(chartTypeEl, "ser").slice(0, 6).map((ser, sIdx) => {
      const tx = findFirst(ser, "tx");
      const nameEl = tx ? (findFirst(tx, "v") || findFirst(tx, "t")) : null;
      const name = (nameEl?.textContent || `Series ${sIdx + 1}`).trim();
      const catEl = findFirst(ser, "cat") || findFirst(ser, "xVal");
      const cats = catEl ? Array.from(catEl.getElementsByTagName("*")).filter(n => ln(n) === "v").map(n => (n.textContent || "").trim()) : [];
      const valEl = findFirst(ser, "val") || findFirst(ser, "yVal");
      const vals = valEl ? Array.from(valEl.getElementsByTagName("*")).filter(n => ln(n) === "v").map(n => Number(n.textContent) || 0) : [];
      const spPr = child(ser, "spPr");
      const col = resolveFillFromNode(spPr, ctx.theme, ctx.clrMap);
      return { name, cats, vals, color: (col && col.startsWith("#")) ? col : "" };
    });
    if (!series.length) return "";

    const palette = [
      ctx.theme?.colors?.accent1 || "#156082",
      ctx.theme?.colors?.accent2 || "#E97132",
      ctx.theme?.colors?.accent3 || "#196B24",
      ctx.theme?.colors?.accent4 || "#0F9ED5",
      ctx.theme?.colors?.accent5 || "#A02B93",
      ctx.theme?.colors?.accent6 || "#4EA72E"
    ];
    const w = Math.max(120, Math.round(r.w));
    const h = Math.max(90, Math.round(r.h));
    const padL = 34, padR = 16, padT = 32, padB = 34;
    const plotW = Math.max(40, w - padL - padR);
    const plotH = Math.max(30, h - padT - padB);
    const cats = (series[0].cats.length ? series[0].cats : series[0].vals.map((_, i) => String(i + 1))).slice(0, 12);
    const allVals = series.flatMap(s => s.vals.slice(0, 12));
    const maxV = Math.max(1, ...allVals.map(v => Math.max(0, v)));

    let svgBody = `<rect width="100%" height="100%" rx="8" fill="rgba(255,255,255,0.94)" stroke="#cbd5e1"/>`;
    svgBody += `<text x="${(w / 2).toFixed(1)}" y="20" text-anchor="middle" font-size="12" font-weight="700" fill="#0f172a" font-family="Segoe UI,Arial,sans-serif">${esc(chartTitle)}</text>`;

    if ((chartKind === "pie" || chartKind === "doughnut") && series[0].vals.length) {
      const vals = series[0].vals.map(v => Math.max(0, v));
      const tot = vals.reduce((a, b) => a + b, 0) || 1;
      const cx = w * 0.36;
      const cy = padT + plotH / 2;
      const rad = Math.max(18, Math.min(cx - 12, plotH / 2 - 4));
      let ang = -Math.PI / 2;
      vals.slice(0, 8).forEach((v, idx) => {
        const sweep = (v / tot) * Math.PI * 2;
        const end = ang + sweep;
        const x1 = cx + Math.cos(ang) * rad;
        const y1 = cy + Math.sin(ang) * rad;
        const x2 = cx + Math.cos(end) * rad;
        const y2 = cy + Math.sin(end) * rad;
        const large = sweep > Math.PI ? 1 : 0;
        const c = palette[idx % palette.length];
        if (sweep >= Math.PI * 1.999) {
          svgBody += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${rad.toFixed(1)}" fill="${c}"/>`;
        } else if (sweep > 0.001) {
          svgBody += `<path d="M${cx.toFixed(1)} ${cy.toFixed(1)} L${x1.toFixed(1)} ${y1.toFixed(1)} A${rad.toFixed(1)} ${rad.toFixed(1)} 0 ${large} 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z" fill="${c}" stroke="#fff" stroke-width="1.5"/>`;
        }
        const ly = padT + 14 + idx * 15;
        if (ly < h - 8) {
          svgBody += `<rect x="${(cx + rad + 16).toFixed(1)}" y="${(ly - 8).toFixed(1)}" width="8" height="8" rx="2" fill="${c}"/>`;
          svgBody += `<text x="${(cx + rad + 28).toFixed(1)}" y="${ly.toFixed(1)}" font-size="10" fill="#334155" font-family="Segoe UI,Arial,sans-serif">${esc((cats[idx] || `#${idx + 1}`).slice(0, 14))}</text>`;
        }
        ang = end;
      });
      if (chartKind === "doughnut") {
        svgBody += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(rad * 0.48).toFixed(1)}" fill="#ffffff"/>`;
      }
    } else {
      svgBody += `<line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="#94a3b8" stroke-width="1"/>`;
      svgBody += `<line x1="${padL}" y1="${padT + plotH}" x2="${padL + plotW}" y2="${padT + plotH}" stroke="#94a3b8" stroke-width="1"/>`;
      const nCats = Math.max(1, cats.length);
      const groupW = plotW / nCats;
      if (chartKind === "line" || chartKind === "area" || chartKind === "scatter" || chartKind === "radar") {
        series.forEach((s, sIdx) => {
          const col = s.color || palette[sIdx % palette.length];
          const pts = s.vals.slice(0, nCats).map((v, i) => {
            const x = nCats === 1 ? (padL + plotW / 2) : (padL + i * (plotW / (nCats - 1)));
            const y = padT + plotH - (Math.max(0, v) / maxV) * plotH;
            return `${x.toFixed(1)},${y.toFixed(1)}`;
          });
          if (pts.length) {
            svgBody += `<polyline points="${pts.join(" ")}" fill="none" stroke="${col}" stroke-width="2.2"/>`;
            pts.forEach(p => {
              const [px, py] = p.split(",");
              svgBody += `<circle cx="${px}" cy="${py}" r="3" fill="${col}"/>`;
            });
          }
        });
      } else {
        const nSer = series.length;
        const barW = Math.max(4, (groupW * 0.72) / nSer);
        cats.forEach((cat, cIdx) => {
          series.forEach((s, sIdx) => {
            const v = Math.max(0, s.vals[cIdx] || 0);
            const bh = (v / maxV) * plotH;
            const bx = padL + cIdx * groupW + groupW * 0.14 + sIdx * barW;
            const by = padT + plotH - bh;
            const col = s.color || palette[sIdx % palette.length];
            svgBody += `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${Math.max(2, barW - 1).toFixed(1)}" height="${bh.toFixed(1)}" rx="2" fill="${col}"/>`;
          });
          const lx = padL + cIdx * groupW + groupW / 2;
          svgBody += `<text x="${lx.toFixed(1)}" y="${(padT + plotH + 12).toFixed(1)}" text-anchor="middle" font-size="9" fill="#475569" font-family="Segoe UI,Arial,sans-serif">${esc(cat.slice(0, 8))}</text>`;
        });
      }
      series.slice(0, 4).forEach((s, sIdx) => {
        const lx = padL + sIdx * Math.min(110, plotW / Math.max(1, series.length));
        const col = s.color || palette[sIdx % palette.length];
        svgBody += `<rect x="${lx.toFixed(1)}" y="${(h - 14).toFixed(1)}" width="8" height="8" rx="2" fill="${col}"/>`;
        svgBody += `<text x="${(lx + 11).toFixed(1)}" y="${(h - 7).toFixed(1)}" font-size="9" fill="#334155" font-family="Segoe UI,Arial,sans-serif">${esc(s.name.slice(0, 14))}</text>`;
      });
    }
    return `<div class="kkt-el kkt-chart" style="left:${r.x.toFixed(2)}px;top:${r.y.toFixed(2)}px;width:${r.w.toFixed(2)}px;height:${r.h.toFixed(2)}px;overflow:hidden;"><svg viewBox="0 0 ${w} ${h}" style="width:100%;height:100%;display:block;">${svgBody}</svg></div>`;
  }

  // SmartArt / GraphicFrame / Chart
  async function renderGraphicFrame(frameEl, ctx, parentT) {
    const xfrm = child(frameEl, "xfrm");
    const off = child(xfrm, "off"), ext = child(xfrm, "ext");
    if (!off || !ext) return "";
    const box = { x: numAttr(off, "x", 0), y: numAttr(off, "y", 0), w: numAttr(ext, "cx", 0), h: numAttr(ext, "cy", 0), rot: 0 };
    const r = mapRect(box, parentT);

    const graphicData = child(child(frameEl, "graphic"), "graphicData");
    const tbl = child(graphicData, "tbl");
    if (tbl) return renderTable(tbl, r, ctx);

    const chartEl = child(graphicData, "chart");
    if (chartEl) {
      const rId = getRelAttr(chartEl, "id");
      const chartRel = rId ? ctx.rels[rId] : null;
      if (chartRel && !chartRel.external && chartRel.target) {
        const chartRoot = await readXml(ctx.zip, chartRel.target);
        if (chartRoot) return renderChartSummary(chartRoot, r, ctx);
      }
    }

    const diagRel = Object.values(ctx.rels).find((rel) => !rel.external && rel.target && rel.type.endsWith("/diagramDrawing"));
    if (diagRel) {
      const drawRoot = await readXml(ctx.zip, diagRel.target);
      const spTree = child(drawRoot, "spTree");
      if (spTree) {
        const dCtx = { ...ctx, rels: { ...ctx.rels, ...(await readRels(ctx.zip, diagRel.target)) } };
        const dTransform = { ox: parentT.ox + box.x * parentT.sx, oy: parentT.oy + box.y * parentT.sy, sx: parentT.sx, sy: parentT.sy };
        return await renderTree(spTree, dCtx, dTransform, false);
      }
    }
    return "";
  }

  // Exact DOM-order tree traversal (unwraps AlternateContent)
  async function renderTree(treeEl, ctx, parentT, skipPlaceholders) {
    if (!treeEl) return "";
    const chunks = [];
    for (const node of expandNodes(treeEl)) {
      const tag = ln(node);
      if (tag === "sp" || tag === "cxnSp") {
        chunks.push(renderShape(node, ctx, parentT, skipPlaceholders));
      } else if (tag === "pic") {
        chunks.push(await renderPic(node, ctx, parentT));
      } else if (tag === "grpSp") {
        chunks.push(await renderTree(node, ctx, composeGroupTransform(node, parentT), skipPlaceholders));
      } else if (tag === "graphicFrame") {
        chunks.push(await renderGraphicFrame(node, ctx, parentT));
      }
    }
    return chunks.join("");
  }

  // Public API
  async function importPptxFixed(arrayBufferOrFile, mountContainer, options = {}) {
    const zip = await JSZip.loadAsync(arrayBufferOrFile);
    const mediaScope = String((options && options.mediaScope) || "pptx-fix");
    const presEl = await readXml(zip, "ppt/presentation.xml");
    if (!presEl) {
      throw new Error("Invalid PPTX package: missing or malformed ppt/presentation.xml");
    }
    const sldSz = child(presEl, "sldSz");
    const slideW = Math.round(numAttr(sldSz, "cx", 12192000) / EMU_PER_PX);
    const slideH = Math.round(numAttr(sldSz, "cy", 6858000) / EMU_PER_PX);

    const presRels = await readRels(zip, "ppt/presentation.xml");
    const sldIds = children(child(presEl, "sldIdLst"), "sldId");
    if (!sldIds.length) {
      throw new Error("Invalid PPTX presentation.xml: no <p:sldId> entries found");
    }
    const theme = await loadTheme(zip, presRels);
    const tableStyles = await loadTableStyles(zip);
    const blobCache = {};
    const debugLog = [];

    mountContainer.innerHTML = "";
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const wrap = entry.target;
        const stage = wrap.querySelector(".kkt-slide-stage");
        if (!stage) continue;
        const scale = wrap.clientWidth / slideW;
        stage.style.transform = `scale(${scale})`;
        wrap.style.height = `${(slideH * scale).toFixed(2)}px`;
      }
    });

    for (let i = 0; i < sldIds.length; i++) {
      const rId = getRelAttr(sldIds[i], "id");
      if (!rId) {
        throw new Error(`Invalid PPTX presentation.xml: slide ${i + 1} missing r:id`);
      }
      const slideRel = presRels[rId];
      if (!slideRel || slideRel.external || (slideRel.type && !/\/slide$/i.test(slideRel.type))) {
        throw new Error(`Invalid PPTX slide relationship for r:id="${rId}"`);
      }

      const slideEl = await readXml(zip, slideRel.target);
      if (!slideEl) {
        throw new Error(`Invalid PPTX package: missing or malformed slide XML "${slideRel.target}"`);
      }
      const cSld = child(slideEl, "cSld");
      const spTree = child(cSld, "spTree");
      const ctx = await loadSlideContext(zip, slideRel.target, slideEl, i + 1, theme, tableStyles, blobCache, debugLog);
      ctx.mediaScope = mediaScope;
      ctx.layoutCtx.mediaScope = mediaScope;
      ctx.masterCtx.mediaScope = mediaScope;

      const slideBgPr = child(child(cSld, "bg"), "bgPr");
      const bgFill =
        extractFill(slideBgPr, null, theme, ctx.clrMap) ||
        extractFill(ctx.layoutBgPr, null, theme, ctx.clrMap) ||
        extractFill(ctx.masterBgPr, null, theme, ctx.clrMap) ||
        "#FFFFFF";

      let bgLayerHtml = "";
      if (slideEl.getAttribute("showMasterSp") !== "0") {
        if (ctx.masterSpTree && ctx.layoutShowMaster) {
          bgLayerHtml += await renderTree(ctx.masterSpTree, ctx.masterCtx, { ox: 0, oy: 0, sx: 1, sy: 1 }, true);
        }
        if (ctx.layoutSpTree) {
          bgLayerHtml += await renderTree(ctx.layoutSpTree, ctx.layoutCtx, { ox: 0, oy: 0, sx: 1, sy: 1 }, true);
        }
      }
      const fgLayerHtml = await renderTree(spTree, ctx, { ox: 0, oy: 0, sx: 1, sy: 1 }, false);

      const safeBg = String(bgFill || '#FFFFFF').replace(/["<>]/g, '');
      const wrap = document.createElement("div");
      wrap.className = "kkt-slide-wrap";
      wrap.dataset.slideIndex = String(i + 1);
      wrap.innerHTML = `<div class="kkt-slide-stage" style="width:${slideW}px;height:${slideH}px;background:${safeBg};">${bgLayerHtml}${fgLayerHtml}</div>`;
      mountContainer.appendChild(wrap);
      ro.observe(wrap);
    }

    if (debugLog.length) {
      console.groupCollapsed(`[Kaakitham PPTX v3] Trace (${debugLog.length} items)`);
      console.table(debugLog);
      console.groupEnd();
    }

    const revokeMedia = () => {
      const mediaApi = global.KaakithamCore && global.KaakithamCore.media;
      Object.values(blobCache).forEach((url) => {
        if (mediaApi && typeof mediaApi.revokeUrl === "function") mediaApi.revokeUrl(url);
        else if (typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
          try { URL.revokeObjectURL(url); } catch (_) {}
        }
      });
    };

    return { slideCount: sldIds.length, slideW, slideH, disconnect: () => ro.disconnect(), revokeMedia };
  }

  global.KaakithamPptxFix = { importPptxFixed };
})(window);