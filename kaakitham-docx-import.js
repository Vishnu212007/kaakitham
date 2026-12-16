/* Kaakitham High-Fidelity DOCX Importer (OOXML XML parser via JSZip + DOMParser)
   Preserves MS Word margins (pgMar), paragraph alignment, tabs & multi-column tab stops,
   preserved whitespace, theme & run fonts (Times New Roman, etc.), font sizes, colors,
   text boxes (<w:txbxContent>), numbered/bulleted lists, tables, exact <wp:extent> images,
   headers/footers, explicit & lastRenderedPageBreak pagination, with Mammoth fallback.
   Load AFTER kaakitham-docx-export.js:
   <script src="kaakitham-docx-import.js"></script> */
(function () {
  'use strict';

  const MIME_BY_EXT = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    webp: 'image/webp',
    svg: 'image/svg+xml',
    bmp: 'image/bmp'
  };

  function ln(node) {
    if (!node || !node.nodeName) return '';
    return node.localName || node.nodeName.split(':').pop();
  }

  function attr(el, name) {
    if (!el) return '';
    if (el.getAttribute) {
      const direct = el.getAttribute('w:' + name) ?? el.getAttribute('r:' + name) ?? el.getAttribute(name);
      if (direct !== null && direct !== undefined) return direct;
    }
    if (el.attributes) {
      for (let i = 0; i < el.attributes.length; i++) {
        const a = el.attributes[i];
        const local = a.localName || a.name.split(':').pop();
        if (local === name) return a.value;
      }
    }
    return '';
  }

  function directChildren(el, targetName) {
    if (!el || !el.childNodes) return [];
    const out = [];
    for (let i = 0; i < el.childNodes.length; i++) {
      const c = el.childNodes[i];
      if (c.nodeType !== 1) continue;
      if (!targetName || ln(c) === targetName) out.push(c);
    }
    return out;
  }

  function firstChild(el, targetName) {
    if (!el || !el.childNodes) return null;
    for (let i = 0; i < el.childNodes.length; i++) {
      const c = el.childNodes[i];
      if (c.nodeType === 1 && ln(c) === targetName) return c;
    }
    return null;
  }

  function findFirstDescendant(el, targetName) {
    if (!el) return null;
    const all = el.getElementsByTagName('*');
    for (let i = 0; i < all.length; i++) {
      if (ln(all[i]) === targetName) return all[i];
    }
    return null;
  }

  function escapeXmlHtml(s) {
    return String(s || '')
      .replace(/[&<>"']/g, ch => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      }[ch]))
      .replace(/ {3,}/g, match => match.split('').map((c, idx) => (idx % 2 === 0 ? ' ' : '&nbsp;')).join(''));
  }

  function isOn(el) {
    if (!el) return false;
    const v = String(attr(el, 'val') || '').toLowerCase();
    return v !== '0' && v !== 'false' && v !== 'off';
  }

  function mapCssFont(name) {
    const clean = String(name || '').replace(/["']/g, '').trim();
    if (!clean) return '';
    const lower = clean.toLowerCase();
    if (lower.includes('times new roman')) return '"Times New Roman", Tinos, Georgia, serif';
    if (lower.includes('garamond')) return 'Garamond, "Noto Serif", serif';
    if (lower.includes('book antiqua') || lower.includes('palatino')) return '"Book Antiqua", Palatino, Georgia, serif';
    if (lower.includes('baskerville')) return 'Baskerville, "Libre Baskerville", Georgia, serif';
    if (lower.includes('courier')) return '"Courier New", "JetBrains Mono", monospace';
    if (lower.includes('calibri')) return 'Calibri, Inter, sans-serif';
    return `"${clean}", system-ui, sans-serif`;
  }

  function mapHighlightColor(name) {
    const map = {
      yellow: '#fef08a',
      green: '#bbf7d0',
      cyan: '#a5f3fc',
      magenta: '#f5d0fe',
      blue: '#bfdbfe',
      red: '#fecaca',
      darkblue: '#1e3a8a',
      darkcyan: '#155e75',
      darkgreen: '#166534',
      darkmagenta: '#86198f',
      darkred: '#991b1b',
      darkyellow: '#ca8a04',
      darkgray: '#475569',
      lightgray: '#e2e8f0',
      black: '#0f172a'
    };
    return map[String(name || '').toLowerCase()] || '';
  }

  function parseThemeFonts(themeXmlStr) {
    const fonts = { major: '', minor: '' };
    if (!themeXmlStr) return fonts;
    try {
      const doc = new DOMParser().parseFromString(themeXmlStr, 'application/xml');
      const majorNode = findFirstDescendant(doc, 'majorFont');
      const minorNode = findFirstDescendant(doc, 'minorFont');
      const getLatin = (parent) => {
        if (!parent) return '';
        const latin = firstChild(parent, 'latin');
        return latin ? String(latin.getAttribute('typeface') || '').trim() : '';
      };
      fonts.major = getLatin(majorNode);
      fonts.minor = getLatin(minorNode);
    } catch (_) {}
    return fonts;
  }

  function resolveThemeFont(themeAttr, themeFonts) {
    const t = String(themeAttr || '').toLowerCase();
    if (!t || !themeFonts) return '';
    if (t.startsWith('major') && themeFonts.major) return themeFonts.major;
    if (t.startsWith('minor') && themeFonts.minor) return themeFonts.minor;
    return '';
  }

  function extractRunProps(rPr, baseProps, themeFonts, stylesMap) {
    let out = Object.assign({}, baseProps || {});
    if (!rPr) return out;

    const rStyle = firstChild(rPr, 'rStyle');
    if (rStyle && stylesMap) {
      const sid = attr(rStyle, 'val');
      const ref = (sid && (stylesMap.byId[sid] || stylesMap.byLowerId[String(sid).toLowerCase()])) || null;
      if (ref && ref.run) out = Object.assign({}, out, ref.run);
    }

    const rFonts = firstChild(rPr, 'rFonts');
    if (rFonts) {
      const f = attr(rFonts, 'ascii')
        || attr(rFonts, 'hAnsi')
        || resolveThemeFont(attr(rFonts, 'asciiTheme') || attr(rFonts, 'hAnsiTheme'), themeFonts)
        || attr(rFonts, 'cs')
        || attr(rFonts, 'eastAsia')
        || resolveThemeFont(attr(rFonts, 'cstheme'), themeFonts)
        || '';
      if (f) out.font = f;
    }

    const sz = firstChild(rPr, 'sz') || firstChild(rPr, 'szCs');
    if (sz) {
      const halfPt = Number(attr(sz, 'val'));
      if (Number.isFinite(halfPt) && halfPt > 0) out.fontSizePt = halfPt / 2;
    }

    const b = firstChild(rPr, 'b');
    if (b) out.bold = isOn(b);
    const i = firstChild(rPr, 'i');
    if (i) out.italic = isOn(i);
    const u = firstChild(rPr, 'u');
    if (u) out.underline = String(attr(u, 'val') || 'single').toLowerCase() !== 'none';
    const strike = firstChild(rPr, 'strike') || firstChild(rPr, 'dstrike');
    if (strike) out.strike = isOn(strike);
    const caps = firstChild(rPr, 'caps');
    if (caps) out.uppercase = isOn(caps);
    const scaps = firstChild(rPr, 'smallCaps');
    if (scaps) out.smallCaps = isOn(scaps);
    const vert = firstChild(rPr, 'vertAlign');
    if (vert) {
      const v = String(attr(vert, 'val') || '').toLowerCase();
      if (v === 'superscript' || v === 'subscript') out.vert = v;
    }
    const col = firstChild(rPr, 'color');
    if (col) {
      const val = String(attr(col, 'val') || '').trim();
      if (/^[0-9a-f]{6}$/i.test(val) && val.toUpperCase() !== 'AUTO') {
        out.color = '#' + val;
      }
    }
    const hl = firstChild(rPr, 'highlight');
    if (hl) {
      const bg = mapHighlightColor(attr(hl, 'val'));
      if (bg) out.bg = bg;
    }
    const shd = firstChild(rPr, 'shd');
    if (shd && !out.bg) {
      const fill = String(attr(shd, 'fill') || '').trim();
      if (/^[0-9a-f]{6}$/i.test(fill) && fill.toUpperCase() !== 'AUTO') {
        out.bg = '#' + fill;
      }
    }
    return out;
  }

  function extractParaProps(pPr) {
    const out = {};
    if (!pPr) return out;
    const pStyle = firstChild(pPr, 'pStyle');
    if (pStyle) out.styleId = attr(pStyle, 'val');

    const jc = firstChild(pPr, 'jc');
    if (jc) {
      const v = String(attr(jc, 'val') || '').toLowerCase();
      if (v === 'center' || v === 'centre') out.align = 'center';
      else if (v === 'right' || v === 'end') out.align = 'right';
      else if (v === 'left' || v === 'start') out.align = 'left';
      else if (v === 'both' || v === 'distribute') out.align = 'justify';
    }

    const framePr = firstChild(pPr, 'framePr');
    if (framePr && !out.align) {
      const xAlign = String(attr(framePr, 'xAlign') || '').toLowerCase();
      if (xAlign === 'center' || xAlign === 'right' || xAlign === 'left') out.align = xAlign;
    }

    const tabs = firstChild(pPr, 'tabs');
    if (tabs) {
      const stops = directChildren(tabs, 'tab')
        .map(t => ({
          val: String(attr(t, 'val') || 'left').toLowerCase(),
          posPx: Math.round((Number(attr(t, 'pos')) || 0) / 15)
        }))
        .filter(s => s.val !== 'clear' && s.posPx > 0);
      if (stops.length) out.tabStops = stops;
      if (stops.some(s => s.val === 'center')) out.hasCenterTab = true;
      if (stops.some(s => s.val === 'right')) out.hasRightTab = true;
    }

    const spacing = firstChild(pPr, 'spacing');
    if (spacing) {
      const before = Number(attr(spacing, 'before'));
      const after = Number(attr(spacing, 'after'));
      const line = Number(attr(spacing, 'line'));
      const lineRule = String(attr(spacing, 'lineRule') || 'auto').toLowerCase();
      if (Number.isFinite(before) && before >= 0) out.marginTopPt = +(before / 20).toFixed(1);
      if (Number.isFinite(after) && after >= 0) out.marginBottomPt = +(after / 20).toFixed(1);
      if (Number.isFinite(line) && line > 0 && lineRule === 'auto') {
        out.lineHeight = +Math.max(1, Math.min(2.6, line / 240)).toFixed(2);
      }
    }

    const ind = firstChild(pPr, 'ind');
    if (ind) {
      const left = Number(attr(ind, 'left') || attr(ind, 'start'));
      if (Number.isFinite(left) && left > 0) out.marginLeftPx = Math.round(left / 15);
      const right = Number(attr(ind, 'right') || attr(ind, 'end'));
      if (Number.isFinite(right) && right > 0) out.marginRightPx = Math.round(right / 15);
      const firstLine = Number(attr(ind, 'firstLine'));
      if (Number.isFinite(firstLine) && firstLine > 0) out.textIndentPx = Math.round(firstLine / 15);
    }

    if (firstChild(pPr, 'pageBreakBefore')) out.pageBreakBefore = true;
    if (firstChild(pPr, 'sectPr')) out.pageBreakAfter = true;
    const numPr = firstChild(pPr, 'numPr');
    if (numPr) {
      out.isList = true;
      const ilvlNode = firstChild(numPr, 'ilvl');
      const numIdNode = firstChild(numPr, 'numId');
      out.ilvl = ilvlNode ? Math.max(0, parseInt(attr(ilvlNode, 'val') || '0', 10)) : 0;
      out.numId = numIdNode ? String(attr(numIdNode, 'val') || '') : '';
      if (out.numId === '0') out.isList = false;
    }
    return out;
  }

  function parseStylesXml(xmlStr, themeFonts) {
    const info = { defaultRun: {}, defaultPara: {}, byId: {}, byLowerId: {}, defaultParaStyleId: '' };
    if (!xmlStr) return info;
    try {
      const doc = new DOMParser().parseFromString(xmlStr, 'application/xml');
      const docDef = findFirstDescendant(doc, 'docDefaults');
      if (docDef) {
        const rPrDef = findFirstDescendant(docDef, 'rPrDefault');
        const rPr = rPrDef ? firstChild(rPrDef, 'rPr') : null;
        info.defaultRun = extractRunProps(rPr, {}, themeFonts, null);
        const pPrDef = findFirstDescendant(docDef, 'pPrDefault');
        const pPr = pPrDef ? firstChild(pPrDef, 'pPr') : null;
        info.defaultPara = extractParaProps(pPr);
      }

      const styles = directChildren(doc.documentElement, 'style');
      const rawMap = {};
      const lowerKeyMap = {};
      styles.forEach(st => {
        const id = attr(st, 'styleId');
        if (!id) return;
        const type = String(attr(st, 'type') || '').toLowerCase();
        const isDef = attr(st, 'default') === '1' || attr(st, 'default') === 'true';
        if (isDef && type === 'paragraph' && !info.defaultParaStyleId) {
          info.defaultParaStyleId = id;
        }
        const nameNode = firstChild(st, 'name');
        const basedOnNode = firstChild(st, 'basedOn');
        const entry = {
          id,
          type,
          name: nameNode ? attr(nameNode, 'val') : id,
          basedOn: basedOnNode ? attr(basedOnNode, 'val') : '',
          para: extractParaProps(firstChild(st, 'pPr')),
          run: extractRunProps(firstChild(st, 'rPr'), {}, themeFonts, null)
        };
        rawMap[id] = entry;
        lowerKeyMap[id.toLowerCase()] = id;
      });

      const resolveStyle = (rawId, seen = new Set()) => {
        const id = rawMap[rawId] ? rawId : lowerKeyMap[String(rawId || '').toLowerCase()];
        if (!id || !rawMap[id] || seen.has(id)) {
          return { para: { ...info.defaultPara }, run: { ...info.defaultRun }, name: '', id: '' };
        }
        seen.add(id);
        const s = rawMap[id];
        const parent = s.basedOn
          ? resolveStyle(s.basedOn, seen)
          : { para: { ...info.defaultPara }, run: { ...info.defaultRun }, name: '', id: '' };
        return {
          id: s.id,
          name: s.name || parent.name,
          para: Object.assign({}, parent.para, s.para),
          run: Object.assign({}, parent.run, s.run)
        };
      };

      Object.keys(rawMap).forEach(id => {
        const resolved = resolveStyle(id);
        info.byId[id] = resolved;
        info.byLowerId[id.toLowerCase()] = resolved;
      });
    } catch (_) {}
    return info;
  }

  function parseNumberingXml(xmlStr) {
    const map = {};
    if (!xmlStr) return map;
    try {
      const doc = new DOMParser().parseFromString(xmlStr, 'application/xml');
      const absById = {};
      directChildren(doc.documentElement, 'abstractNum').forEach(abs => {
        const aid = attr(abs, 'abstractNumId');
        const lvls = {};
        directChildren(abs, 'lvl').forEach(lvl => {
          const ilvl = attr(lvl, 'ilvl') || '0';
          const numFmtNode = firstChild(lvl, 'numFmt');
          const fmt = numFmtNode ? String(attr(numFmtNode, 'val') || '').toLowerCase() : 'bullet';
          lvls[ilvl] = fmt;
        });
        absById[aid] = lvls;
      });
      directChildren(doc.documentElement, 'num').forEach(num => {
        const nid = attr(num, 'numId');
        const absRef = firstChild(num, 'abstractNumId');
        const aid = absRef ? attr(absRef, 'val') : '';
        if (nid && aid && absById[aid]) map[nid] = absById[aid];
      });
    } catch (_) {}
    return map;
  }

  function getStyleDef(styles, styleId) {
    if (styleId) {
      if (styles.byId[styleId]) return styles.byId[styleId];
      const lower = String(styleId).toLowerCase();
      if (styles.byLowerId[lower]) return styles.byLowerId[lower];
    }
    const defId = styles.defaultParaStyleId || 'Normal';
    if (styles.byId[defId]) return styles.byId[defId];
    return { para: styles.defaultPara, run: styles.defaultRun, name: '' };
  }

  function inferHeadingTag(styleId, styleName) {
    const s = `${styleId || ''} ${styleName || ''}`.toLowerCase();
    if (/^title$|\btitle\b/.test(s) && !s.includes('subtitle')) return 'h1';
    if (/heading\s*1|^h1$/i.test(s)) return 'h1';
    if (/heading\s*2|^h2$/i.test(s)) return 'h2';
    if (/heading\s*3|^h3$/i.test(s)) return 'h3';
    return 'p';
  }

  function detectPageSetupFromXml(doc) {
    let pageSetup = { size: 'A4', orientation: 'portrait' };
    let marginsPreset = 'normal';
    let pageMarginsPx = { top: 64, right: 64, bottom: 64, left: 64 };
    let printableW = 666;
    let printableH = 980;
    try {
      const all = Array.from(doc.getElementsByTagName('*'));
      const sectPrs = all.filter(n => ln(n) === 'sectPr');
      const sect = sectPrs[sectPrs.length - 1];
      if (sect) {
        const pgSz = firstChild(sect, 'pgSz');
        if (pgSz) {
          const wTwip = Number(attr(pgSz, 'w')) || 11906;
          const hTwip = Number(attr(pgSz, 'h')) || 16838;
          const orient = String(attr(pgSz, 'orient') || '').toLowerCase();
          const isLandscape = orient === 'landscape' || wTwip > hTwip;
          const minS = Math.min(wTwip, hTwip);
          const maxS = Math.max(wTwip, hTwip);
          let size = 'A4';
          if (minS < 9500) size = 'A5';
          else if (maxS > 18000) size = 'Legal';
          else if (Math.abs(minS - 12240) < 250 && Math.abs(maxS - 15840) < 300) size = 'Letter';
          pageSetup = { size, orientation: isLandscape ? 'landscape' : 'portrait' };
        }
        const pgMar = firstChild(sect, 'pgMar');
        if (pgMar) {
          const clampPad = (tw) => Math.max(24, Math.min(115, Math.round((Number(tw) || 1440) / 15)));
          const topTw = Number(attr(pgMar, 'top')) || 1440;
          const rightTw = Number(attr(pgMar, 'right')) || 1440;
          const bottomTw = Number(attr(pgMar, 'bottom')) || 1440;
          const leftTw = Number(attr(pgMar, 'left')) || 1440;
          pageMarginsPx = {
            top: clampPad(topTw),
            right: clampPad(rightTw),
            bottom: clampPad(bottomTw),
            left: clampPad(leftTw)
          };
          marginsPreset = leftTw <= 960 ? 'narrow' : (leftTw >= 1650 ? 'wide' : 'normal');
        }
      }
      const dims = typeof window.getKaakithamPageDimensions === 'function'
        ? window.getKaakithamPageDimensions({ isSlide: false, pageSetup })
        : { width: pageSetup.orientation === 'landscape' ? 1123 : 794, height: pageSetup.orientation === 'landscape' ? 794 : 1123 };
      printableW = Math.max(240, dims.width - pageMarginsPx.left - pageMarginsPx.right);
      printableH = Math.max(300, dims.height - pageMarginsPx.top - pageMarginsPx.bottom);
    } catch (_) {}
    return { pageSetup, marginsPreset, pageMarginsPx, printableW, printableH };
  }

  function extractDrawingImg(node, mediaMap, relMap, ctx) {
    let rawW = 0;
    let rawH = 0;
    const allDescendants = node.getElementsByTagName('*');
    for (let i = 0; i < allDescendants.length; i++) {
      const n = allDescendants[i];
      const tag = ln(n);
      if (tag === 'extent' || tag === 'ext') {
        const cx = Number(n.getAttribute('cx')) || 0;
        const cy = Number(n.getAttribute('cy')) || 0;
        if (cx > 0 && cy > 0) {
          rawW = cx / 9525;
          rawH = cy / 9525;
          break;
        }
      }
    }
    if ((!rawW || !rawH) && ln(node) === 'pict') {
      const shape = findFirstDescendant(node, 'shape');
      const st = shape ? (shape.getAttribute('style') || '') : '';
      const toPx = m => {
        if (!m) return 0;
        const v = Number(m[1]);
        const u = m[2].toLowerCase();
        if (u === 'pt') return v * (96 / 72);
        if (u === 'in') return v * 96;
        if (u === 'cm') return v * (96 / 2.54);
        return v;
      };
      rawW = toPx(st.match(/width\s*:\s*([\d.]+)\s*(pt|in|px|cm)/i));
      rawH = toPx(st.match(/height\s*:\s*([\d.]+)\s*(pt|in|px|cm)/i));
    }

    const blip = findFirstDescendant(node, 'blip');
    const imagedata = !blip ? findFirstDescendant(node, 'imagedata') : null;
    const relId = blip
      ? (blip.getAttribute('r:embed') || blip.getAttribute('r:link') || blip.getAttribute('embed') || '')
      : (imagedata ? (imagedata.getAttribute('r:id') || imagedata.getAttribute('id') || '') : '');
    const target = relMap[relId];
    const dataUrl = target ? mediaMap[target] : '';
    if (!dataUrl) return '';

    const wEst = rawW > 4 ? rawW : Math.min(480, ctx.printableW);
    const hEst = rawH > 4 ? rawH : Math.round(wEst * 0.65);
    const maxImgH = Math.max(200, ctx.printableH - 36);
    const scale = Math.min(1, ctx.printableW / wEst, maxImgH / hEst);
    const fitW = Math.max(16, Math.round(wEst * scale));
    const styles = [`width:${fitW}px`, 'max-width:100%', 'height:auto', 'vertical-align:middle'];
    if (ctx.paraAlign === 'center') {
      styles.push('display:block', 'margin:4px auto');
    } else if (ctx.paraAlign === 'right') {
      styles.push('display:block', 'margin:4px 0 4px auto');
    }
    return `<img src="${dataUrl}" alt="Word image" style="${styles.join(';')}" />`;
  }

  function extractTextBoxesHtml(node, ctx) {
    if (!node) return '';
    const boxes = [];
    const txbxNodes = Array.from(node.getElementsByTagName('*')).filter(n => {
      if (ln(n) !== 'txbxContent') return false;
      let cur = n.parentNode;
      while (cur && cur !== node) {
        if (ln(cur) === 'Fallback') return false;
        cur = cur.parentNode;
      }
      return true;
    });
    txbxNodes.forEach(tb => {
      const inner = [];
      for (let i = 0; i < tb.childNodes.length; i++) {
        const ch = tb.childNodes[i];
        if (ch.nodeType !== 1) continue;
        if (ln(ch) === 'p') inner.push(renderParagraphHtml(ch, ctx));
        else if (ln(ch) === 'tbl') inner.push(renderTableHtml(ch, ctx));
      }
      const html = inner.join('');
      if (html) {
        boxes.push(`<div class="kt-docx-textbox" style="margin:6px 0;">${html}</div>`);
      }
    });
    return boxes.join('');
  }

  const TAB_SENTINEL = '<!--KAAKITHAM_TAB-->';

  function renderRunHtml(rNode, ctx, baseRunProps, state) {
    const rPr = extractRunProps(firstChild(rNode, 'rPr'), baseRunProps, ctx.themeFonts, ctx.styles);
    let innerHtml = '';
    let hadTab = false;
    let onlyWhitespaceOrTabs = true;
    const children = rNode.childNodes;

    for (let i = 0; i < children.length; i++) {
      const ch = children[i];
      if (ch.nodeType !== 1) continue;
      const name = ln(ch);
      if (name === 'rPr' || name === 'instrText' || name === 'delText' || name === 'delInstrText') continue;
      if (name === 'lastRenderedPageBreak') {
        state.hasSoftPageBreak = true;
        continue;
      }
      if (name === 't' || name === 'sym') {
        const txt = ch.textContent || attr(ch, 'char') || '';
        if (txt.trim()) onlyWhitespaceOrTabs = false;
        innerHtml += escapeXmlHtml(txt);
      } else if (name === 'noBreakHyphen') {
        onlyWhitespaceOrTabs = false;
        innerHtml += '-';
      } else if (name === 'tab' || name === 'ptab') {
        hadTab = true;
        innerHtml += TAB_SENTINEL;
      } else if (name === 'br' || name === 'cr') {
        const brType = String(attr(ch, 'type') || '').toLowerCase();
        if (brType === 'page') {
          state.hasPageBreak = true;
        } else {
          onlyWhitespaceOrTabs = false;
          innerHtml += '<br />';
        }
      } else if (name === 'drawing' || name === 'pict') {
        const imgHtml = extractDrawingImg(ch, ctx.mediaMap, ctx.relMap, ctx);
        const tbHtml = extractTextBoxesHtml(ch, ctx);
        if (imgHtml) {
          onlyWhitespaceOrTabs = false;
          innerHtml += imgHtml;
        }
        if (tbHtml) state.extraBlocks.push(tbHtml);
      } else if (name === 'AlternateContent') {
        const choice = firstChild(ch, 'Choice');
        const target = choice ? (firstChild(choice, 'drawing') || firstChild(choice, 'pict')) : null;
        if (target) {
          const imgHtml = extractDrawingImg(target, ctx.mediaMap, ctx.relMap, ctx);
          const tbHtml = extractTextBoxesHtml(target, ctx);
          if (imgHtml) {
            onlyWhitespaceOrTabs = false;
            innerHtml += imgHtml;
          }
          if (tbHtml) state.extraBlocks.push(tbHtml);
        }
      }
    }

    if (hadTab) state.sawTab = true;
    if (!innerHtml) return '';

    if (rPr.font && ctx.fontHits && !innerHtml.includes('<img')) {
      const wordLen = innerHtml.replace(/<!--KAAKITHAM_TAB-->/g, '').replace(/<[^>]+>/g, '').trim().length;
      if (wordLen > 0) ctx.fontHits[rPr.font] = (ctx.fontHits[rPr.font] || 0) + wordLen;
    }

    let wrapped = innerHtml;
    if (!onlyWhitespaceOrTabs) {
      if (rPr.vert === 'superscript') wrapped = `<sup>${wrapped}</sup>`;
      else if (rPr.vert === 'subscript') wrapped = `<sub>${wrapped}</sub>`;
      if (rPr.strike) wrapped = `<s>${wrapped}</s>`;
      if (rPr.underline) wrapped = `<u>${wrapped}</u>`;
      if (rPr.italic) wrapped = `<em>${wrapped}</em>`;
      if (rPr.bold) wrapped = `<strong>${wrapped}</strong>`;
    }

    const styles = [];
    if (rPr.font) styles.push(`font-family:${mapCssFont(rPr.font)}`);
    if (rPr.fontSizePt) styles.push(`font-size:${rPr.fontSizePt}pt`);
    if (rPr.color) styles.push(`color:${rPr.color}`);
    if (rPr.bg) styles.push(`background-color:${rPr.bg}`);
    if (rPr.uppercase) styles.push('text-transform:uppercase');
    if (rPr.smallCaps) styles.push('font-variant:small-caps');

    // Keep TAB_SENTINEL outside formatting wrapper so multi-column tab splitting stays valid HTML
    if (wrapped.includes(TAB_SENTINEL) && (styles.length || !onlyWhitespaceOrTabs)) {
      return wrapped.split(TAB_SENTINEL).map(piece => {
        if (!piece) return '';
        return styles.length ? `<span style="${styles.join(';')}">${piece}</span>` : piece;
      }).join(TAB_SENTINEL);
    }

    return styles.length && wrapped.trim() && wrapped !== TAB_SENTINEL
      ? `<span style="${styles.join(';')}">${wrapped}</span>`
      : wrapped;
  }

  function renderMathText(node) {
    const tNodes = Array.from(node.getElementsByTagName('*')).filter(n => ln(n) === 't');
    const txt = tNodes.map(n => n.textContent || '').join(' ').trim();
    return txt ? `<span class="kt-docx-math" style="font-style:italic;">${escapeXmlHtml(txt)}</span>` : '';
  }

  function formatTabbedColumns(rawContent, mergedPara, ctx) {
    if (!rawContent.includes(TAB_SENTINEL)) return rawContent;

    const segments = rawContent.split(/(?:<!--KAAKITHAM_TAB-->)+/);
    const nonEmptySegs = segments.map(s => s.trim()).filter(s => s && s !== '&nbsp;');
    const tabGroups = rawContent.match(/(?:<!--KAAKITHAM_TAB-->)+/g) || [];
    const stripTabs = (s) => s.replace(/<!--KAAKITHAM_TAB-->/g, '&nbsp;&nbsp;&nbsp;&nbsp;');
    const plainOf = (html) => String(html || '').replace(/<[^>]+>|&nbsp;/gi, '').trim();

    if (nonEmptySegs.length === 2 && !rawContent.startsWith(TAB_SENTINEL)) {
      const firstSeg = segments[0];
      const secondSeg = segments.slice(1).join('&nbsp;&nbsp;&nbsp;&nbsp;');
      const firstPlain = plainOf(firstSeg);
      const rightStop = Array.isArray(mergedPara.tabStops) && mergedPara.tabStops.find(t => t.val === 'right');
      const firstStop = Array.isArray(mergedPara.tabStops) && mergedPara.tabStops[0];
      const firstTabCount = tabGroups[0] ? tabGroups[0].match(/<!--KAAKITHAM_TAB-->/g).length : 1;

      if (rightStop && rightStop.posPx >= ctx.printableW * 0.58) {
        return `<span style="display:flex;justify-content:space-between;align-items:center;gap:12px;width:100%;"><span>${firstSeg}</span><span style="text-align:right;">${secondSeg}</span></span>`;
      }

      // Only split into two columns when it's a real multi-tab or wide-stop column (never for short "1.\tItem" prefixes)
      const isShortListPrefix = firstPlain.length > 0 && firstPlain.length <= 5 && firstTabCount === 1;
      const hasWideStop = firstStop && firstStop.posPx >= 180;
      if (!isShortListPrefix && (hasWideStop || firstTabCount >= 2)) {
        if (hasWideStop) {
          const colW = Math.max(120, Math.min(ctx.printableW - 120, firstStop.posPx));
          return `<span style="display:grid;grid-template-columns:${colW}px 1fr;column-gap:12px;align-items:baseline;width:100%;"><span>${firstSeg}</span><span>${secondSeg}</span></span>`;
        }
        return `<span style="display:grid;grid-template-columns:1fr 1fr;column-gap:16px;align-items:baseline;width:100%;"><span>${firstSeg}</span><span>${secondSeg}</span></span>`;
      }
    }

    if (nonEmptySegs.length >= 3 && (tabGroups.some(g => g.length > TAB_SENTINEL.length) || (mergedPara.tabStops && mergedPara.tabStops.length >= 2))) {
      return `<span style="display:grid;grid-template-columns:repeat(${nonEmptySegs.length},minmax(0,1fr));column-gap:10px;align-items:baseline;width:100%;">${nonEmptySegs.map(s => `<span>${s}</span>`).join('')}</span>`;
    }

    return stripTabs(rawContent);
  }

  function renderParagraphHtml(pNode, ctx) {
    const pPrNode = firstChild(pNode, 'pPr');
    const pPr = extractParaProps(pPrNode);
    const styleDef = getStyleDef(ctx.styles, pPr.styleId);
    const mergedPara = Object.assign({}, styleDef.para, pPr);
    const paraRPr = pPrNode ? firstChild(pPrNode, 'rPr') : null;
    const baseRun = extractRunProps(paraRPr, styleDef.run, ctx.themeFonts, ctx.styles);
    const state = { hasPageBreak: false, hasSoftPageBreak: false, sawTab: false, extraBlocks: [] };
    const runCtx = Object.assign({}, ctx, { paraAlign: mergedPara.align || 'left' });

    const parts = [];
    const walkParaNodes = (parent) => {
      for (let i = 0; i < parent.childNodes.length; i++) {
        const ch = parent.childNodes[i];
        if (ch.nodeType !== 1) continue;
        const name = ln(ch);
        if (name === 'pPr' || name === 'bookmarkStart' || name === 'bookmarkEnd' || name === 'proofErr' || name === 'del') continue;

        if (name === 'r') {
          const runOut = renderRunHtml(ch, runCtx, baseRun, state);
          if (runOut) parts.push(runOut);
        } else if (name === 'hyperlink') {
          const rId = attr(ch, 'id');
          const href = ctx.relMap[rId] || '';
          const linkBuf = [];
          const collectLink = (el) => {
            for (let j = 0; j < el.childNodes.length; j++) {
              const lc = el.childNodes[j];
              if (lc.nodeType !== 1) continue;
              if (ln(lc) === 'r') linkBuf.push(renderRunHtml(lc, runCtx, baseRun, state));
              else collectLink(lc);
            }
          };
          collectLink(ch);
          const linkHtml = linkBuf.join('');
          if (linkHtml) {
            parts.push(/^https?:|^mailto:/i.test(href)
              ? `<a href="${escapeXmlHtml(href)}" target="_blank" rel="noopener">${linkHtml}</a>`
              : linkHtml);
          }
        } else if (name === 'ins' || name === 'moveTo') {
          const insBuf = [];
          const collectIns = (el) => {
            for (let j = 0; j < el.childNodes.length; j++) {
              const ic = el.childNodes[j];
              if (ic.nodeType !== 1) continue;
              if (ln(ic) === 'r') insBuf.push(renderRunHtml(ic, runCtx, baseRun, state));
              else collectIns(ic);
            }
          };
          collectIns(ch);
          const insHtml = insBuf.join('');
          if (insHtml) {
            parts.push(name === 'ins' ? `<ins class="kt-ins">${insHtml}</ins>` : insHtml);
          }
        } else if (name === 'oMath' || name === 'oMathPara') {
          const m = renderMathText(ch);
          if (m) parts.push(m);
        } else if (name === 'sdt') {
          const sdtContent = firstChild(ch, 'sdtContent');
          if (sdtContent) walkParaNodes(sdtContent);
        } else if (name === 'AlternateContent') {
          const choice = firstChild(ch, 'Choice');
          if (choice) walkParaNodes(choice);
        } else if (name === 'fldSimple' || name === 'smartTag' || name === 'customXml' || name === 'dir' || name === 'bdo' || name === 'ruby' || name === 'rubyBase') {
          walkParaNodes(ch);
        }
      }
    };
    walkParaNodes(pNode);

    let rawContent = parts.join('');
    const leadingTextClean = rawContent.replace(/^(?:<span[^>]*>\s*(?:&nbsp;)*\s*<\/span>|\s|&nbsp;)*/i, '');
    const startsWithTab = leadingTextClean.startsWith(TAB_SENTINEL);

    // Honor MS Word center/right tab stops when visible line content begins with a Tab
    let effectiveAlign = mergedPara.align || '';
    if ((!effectiveAlign || effectiveAlign === 'left') && startsWithTab) {
      if (mergedPara.hasCenterTab) effectiveAlign = 'center';
      else if (mergedPara.hasRightTab) effectiveAlign = 'right';
    }

    // If centered/right-aligned, strip leading spaces/tabs before the visible text
    if (effectiveAlign === 'center' || effectiveAlign === 'right') {
      rawContent = rawContent.replace(/^(?:<[^>]+>)*(?:<!--KAAKITHAM_TAB-->|&nbsp;|\s)+/i, (m) => m.replace(/<!--KAAKITHAM_TAB-->|&nbsp;|\s/gi, ''));
    }

    // Format multi-column tabbed lines (e.g. Left Banner + Right Logo, or Dual Signature Blocks)
    let content = formatTabbedColumns(rawContent, mergedPara, ctx);
    content = content.replace(/<!--KAAKITHAM_TAB-->/g, '&nbsp;&nbsp;&nbsp;&nbsp;');

    const hasBreakBefore = !!(mergedPara.pageBreakBefore || state.hasSoftPageBreak);
    const hasBreakAfter = !!(state.hasPageBreak || mergedPara.pageBreakAfter);
    const prefix = hasBreakBefore ? '<hr data-docx-pagebreak="1" />' : '';
    const suffix = hasBreakAfter ? '<hr data-docx-pagebreak="1" />' : '';
    const extraBoxesHtml = state.extraBlocks.join('');

    const visiblePlain = content.replace(/<[^>]+>|&nbsp;/gi, '').trim();
    const hasImg = /<img\b/i.test(content);
    if (!visiblePlain && !hasImg && !extraBoxesHtml && (hasBreakBefore || hasBreakAfter)) {
      return '<hr data-docx-pagebreak="1" />';
    }

    const tag = mergedPara.isList ? 'p' : inferHeadingTag(mergedPara.styleId, styleDef.name);
    const styles = [];
    if (effectiveAlign) styles.push(`text-align:${effectiveAlign}`);
    if (mergedPara.marginTopPt !== undefined) styles.push(`margin-top:${mergedPara.marginTopPt}pt`);
    if (mergedPara.marginBottomPt !== undefined) {
      const clampedAfter = (!visiblePlain && !hasImg) ? Math.min(mergedPara.marginBottomPt, 4) : mergedPara.marginBottomPt;
      styles.push(`margin-bottom:${clampedAfter}pt`);
    } else if (!visiblePlain && !hasImg) {
      styles.push('margin-bottom:0pt');
    }
    if (mergedPara.lineHeight) styles.push(`line-height:${mergedPara.lineHeight}`);
    if (mergedPara.marginLeftPx && effectiveAlign !== 'center') {
      styles.push(`margin-left:${Math.min(260, mergedPara.marginLeftPx)}px`);
    }
    if (mergedPara.marginRightPx && effectiveAlign !== 'center') {
      styles.push(`margin-right:${Math.min(260, mergedPara.marginRightPx)}px`);
    }
    if (mergedPara.textIndentPx && effectiveAlign !== 'center') {
      styles.push(`text-indent:${Math.min(180, mergedPara.textIndentPx)}px`);
    }
    if (baseRun.font) styles.push(`font-family:${mapCssFont(baseRun.font)}`);
    if (baseRun.fontSizePt) styles.push(`font-size:${baseRun.fontSizePt}pt`);

    let listPrefix = '';
    if (mergedPara.isList && (visiblePlain || hasImg)) {
      const ilvlKey = String(mergedPara.ilvl || 0);
      const fmt = (ctx.numbering[mergedPara.numId] && ctx.numbering[mergedPara.numId][ilvlKey]) || 'bullet';
      if (fmt === 'decimal' || fmt === 'lowerletter' || fmt === 'upperletter' || fmt === 'lowerroman' || fmt === 'upperroman') {
        const counterKey = `${mergedPara.numId}_${ilvlKey}`;
        ctx.listCounters[counterKey] = (ctx.listCounters[counterKey] || 0) + 1;
        listPrefix = `${ctx.listCounters[counterKey]}.&nbsp;&nbsp;`;
      } else {
        listPrefix = '•&nbsp;&nbsp;';
      }
    }

    const inner = (visiblePlain || hasImg) ? (listPrefix + content) : '&nbsp;';
    const attrStr = styles.length ? ` style="${styles.join(';')}"` : '';
    const mainBlock = (!visiblePlain && !hasImg && extraBoxesHtml) ? '' : `<${tag}${attrStr}>${inner}</${tag}>`;
    return `${prefix}${mainBlock}${extraBoxesHtml}${suffix}`;
  }

  function renderTableHtml(tblNode, ctx) {
    const rows = directChildren(tblNode, 'tr');
    if (!rows.length) return '';
    const rowsHtml = rows.map(tr => {
      const cells = directChildren(tr, 'tc');
      const cellsHtml = cells.map(tc => {
        const tcPr = firstChild(tc, 'tcPr');
        const gs = tcPr ? firstChild(tcPr, 'gridSpan') : null;
        const colspan = gs ? Math.max(1, parseInt(attr(gs, 'val') || '1', 10)) : 1;
        const shd = tcPr ? firstChild(tcPr, 'shd') : null;
        const fill = shd ? String(attr(shd, 'fill') || '').trim() : '';
        const bgStyle = (/^[0-9a-f]{6}$/i.test(fill) && fill.toUpperCase() !== 'AUTO') ? `background-color:#${fill};` : '';
        const blocks = [];
        const walkCell = (parent) => {
          for (let i = 0; i < parent.childNodes.length; i++) {
            const ch = parent.childNodes[i];
            if (ch.nodeType !== 1) continue;
            const name = ln(ch);
            if (name === 'p') blocks.push(renderParagraphHtml(ch, ctx));
            else if (name === 'tbl') blocks.push(renderTableHtml(ch, ctx));
            else if (name === 'sdt') {
              const sc = firstChild(ch, 'sdtContent');
              if (sc) walkCell(sc);
            }
          }
        };
        walkCell(tc);
        return `<td${colspan > 1 ? ` colspan="${colspan}"` : ''}${bgStyle ? ` style="${bgStyle}"` : ''}>${blocks.join('') || '&nbsp;'}</td>`;
      }).join('');
      return `<tr>${cellsHtml}</tr>`;
    }).join('');
    return `<table style="width:100%;max-width:100%;border-collapse:collapse;table-layout:fixed;margin:10px 0;"><tbody>${rowsHtml}</tbody></table>`;
  }

  async function detectHeaderFooterConfig(zip) {
    try {
      const hf = { headerEnabled: false, headerText: '', headerAlign: 'right', footerEnabled: false, footerText: '', footerAlign: 'right', pageNumbers: false, pagePos: 'footer-right' };
      const names = Object.keys(zip.files);
      const headerPath = names.find(n => /^word\/header\d*\.xml$/i.test(n));
      const footerPath = names.find(n => /^word\/footer\d*\.xml$/i.test(n));
      const readPlain = async (p) => {
        if (!p) return { text: '', hasPageField: false };
        const xml = await zip.file(p).async('string');
        const doc = new DOMParser().parseFromString(xml, 'application/xml');
        const texts = Array.from(doc.getElementsByTagName('*'))
          .filter(n => ln(n) === 't')
          .map(n => (n.textContent || '').trim())
          .filter(Boolean);
        const instrs = Array.from(doc.getElementsByTagName('*'))
          .filter(n => ln(n) === 'instrText' || ln(n) === 'fldSimple')
          .map(n => `${n.textContent || ''} ${attr(n, 'instr')}`)
          .join(' ');
        return { text: texts.join(' ').trim(), hasPageField: /\bPAGE\b/i.test(instrs) };
      };
      const hdr = await readPlain(headerPath);
      const ftr = await readPlain(footerPath);
      if (hdr.text) {
        hf.headerEnabled = true;
        hf.headerText = hdr.text.slice(0, 120);
      }
      if (ftr.hasPageField) {
        hf.pageNumbers = true;
        hf.pagePos = 'footer-right';
      }
      const ftrClean = ftr.text.replace(/^\d+$/, '').trim();
      if (ftrClean) {
        hf.footerEnabled = true;
        hf.footerText = ftrClean.slice(0, 120);
      }
      return hf;
    } catch (_) {
      return null;
    }
  }

  async function extractDocxPagesWithFidelity(arrayBuffer, fileName) {
    if (typeof JSZip === 'undefined' || !arrayBuffer) return null;
    try {
      const zip = await JSZip.loadAsync(arrayBuffer);
      const docFile = zip.file('word/document.xml');
      if (!docFile) return null;

      const relMap = {};
      const relsFile = zip.file('word/_rels/document.xml.rels');
      if (relsFile) {
        const relsXml = await relsFile.async('string');
        const relsDoc = new DOMParser().parseFromString(relsXml, 'application/xml');
        Array.from(relsDoc.getElementsByTagName('*')).forEach(el => {
          if (ln(el) !== 'Relationship') return;
          const id = el.getAttribute('Id');
          const target = el.getAttribute('Target') || '';
          if (id && target) {
            const norm = target.startsWith('/') ? target.slice(1) : (target.startsWith('word/') ? target : `word/${target.replace(/^\.\//, '')}`);
            relMap[id] = norm;
          }
        });
      }

      const mediaMap = {};
      const mediaTargets = new Set(Object.values(relMap).filter(t => /^word\/media\//i.test(t)));
      for (const path of mediaTargets) {
        const zf = zip.file(path);
        if (!zf) continue;
        const ext = path.split('.').pop().toLowerCase();
        const mime = MIME_BY_EXT[ext] || 'image/png';
        const b64 = await zf.async('base64');
        mediaMap[path] = `data:${mime};base64,${b64}`;
      }

      const themeFile = zip.file('word/theme/theme1.xml');
      const themeFonts = parseThemeFonts(themeFile ? await themeFile.async('string') : '');

      const stylesFile = zip.file('word/styles.xml');
      const styles = parseStylesXml(stylesFile ? await stylesFile.async('string') : '', themeFonts);

      const numFile = zip.file('word/numbering.xml');
      const numbering = parseNumberingXml(numFile ? await numFile.async('string') : '');

      const docXmlStr = await docFile.async('string');
      const xmlDoc = new DOMParser().parseFromString(docXmlStr, 'application/xml');
      const layout = detectPageSetupFromXml(xmlDoc);
      const body = findFirstDescendant(xmlDoc, 'body');
      if (!body) return null;

      const defStyle = getStyleDef(styles, styles.defaultParaStyleId || 'Normal');
      let docBaseFont = styles.defaultRun.font || (defStyle.run && defStyle.run.font) || themeFonts.minor || 'Times New Roman';
      const docBaseSizePt = styles.defaultRun.fontSizePt || (defStyle.run && defStyle.run.fontSizePt) || 12;

      const ctx = {
        relMap,
        mediaMap,
        themeFonts,
        styles,
        numbering,
        listCounters: {},
        fontHits: {},
        docBaseFont,
        docBaseSizePt,
        printableW: layout.printableW,
        printableH: layout.printableH
      };

      const htmlParts = [];
      const walkBodyNodes = (parent) => {
        for (let i = 0; i < parent.childNodes.length; i++) {
          const ch = parent.childNodes[i];
          if (ch.nodeType !== 1) continue;
          const name = ln(ch);
          if (name === 'p') {
            htmlParts.push(renderParagraphHtml(ch, ctx));
          } else if (name === 'tbl') {
            htmlParts.push(renderTableHtml(ch, ctx));
          } else if (name === 'sdt') {
            const sdtContent = firstChild(ch, 'sdtContent');
            if (sdtContent) walkBodyNodes(sdtContent);
          } else if (name === 'AlternateContent') {
            const choice = firstChild(ch, 'Choice');
            if (choice) walkBodyNodes(choice);
          } else if (name === 'customXml' || name === 'smartTag') {
            walkBodyNodes(ch);
          }
        }
      };
      walkBodyNodes(body);

      const footnotesFile = zip.file('word/footnotes.xml');
      if (footnotesFile) {
        const fnXml = await footnotesFile.async('string');
        const fnDoc = new DOMParser().parseFromString(fnXml, 'application/xml');
        const fnHtml = [];
        directChildren(fnDoc.documentElement, 'footnote').forEach(fn => {
          const idNum = Number(attr(fn, 'id'));
          if (idNum > 0) {
            directChildren(fn, 'p').forEach(p => {
              const rendered = renderParagraphHtml(p, ctx);
              if (rendered && rendered.replace(/<[^>]+>|&nbsp;/g, '').trim()) {
                fnHtml.push(rendered);
              }
            });
          }
        });
        if (fnHtml.length) {
          htmlParts.push('<hr data-docx-pagebreak="1" />', '<h2 style="font-size:13pt;">Footnotes</h2>', ...fnHtml);
        }
      }

      const rawHtml = htmlParts.join('').trim();
      if (!rawHtml) return null;

      const dominantEntry = Object.entries(ctx.fontHits).sort((a, b) => b[1] - a[1])[0];
      if (dominantEntry && dominantEntry[0]) {
        docBaseFont = dominantEntry[0];
      }
      const baseFontCss = mapCssFont(docBaseFont);

      if (typeof window.setKaakithamDocFont === 'function' && baseFontCss) {
        window.setKaakithamDocFont(baseFontCss, false);
      }

      const hfDetected = await detectHeaderFooterConfig(zip);
      if (hfDetected) {
        try {
          localStorage.setItem('kaakitham_pdf_pro_hf_v1', JSON.stringify(hfDetected));
        } catch (_) {}
      }

      const pageSetupWithFont = Object.assign({}, layout.pageSetup, {
        importedDocx: true,
        pageMarginsPx: layout.pageMarginsPx,
        baseFontCss,
        baseSizePt: docBaseSizePt,
        fontFamily: docBaseFont
      });

      const hasSoftPageBreaks = /<hr\s+data-docx-pagebreak=["']1["']\s*\/?>/i.test(rawHtml);

      if (typeof window.paginateKaakithamDocxHtml === 'function') {
        return await window.paginateKaakithamDocxHtml(rawHtml, fileName, {
          pageSetup: pageSetupWithFont,
          marginsPreset: layout.marginsPreset,
          pageMarginsPx: layout.pageMarginsPx,
          baseFontCss,
          baseSizePt: docBaseSizePt,
          importedDocx: true,
          hasSoftPageBreaks
        });
      }
      return [{
        html: rawHtml,
        isSlide: false,
        theme: 'clean',
        drawing: null,
        boxes: [],
        pageSetup: pageSetupWithFont
      }];
    } catch (err) {
      console.warn('[Kaakitham DOCX Importer] Falling back to Mammoth:', err);
      return null;
    }
  }

  window.extractKaakithamDocxPages = extractDocxPagesWithFidelity;
})();
