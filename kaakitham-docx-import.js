/* Kaakitham High-Fidelity DOCX Importer (OOXML XML parser via JSZip + DOMParser) */
(function () {
  'use strict';

  const MIME_BY_EXT = {
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
    gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp'
  };

  const AMP = '&' + 'amp;';
  const LT = '&' + 'lt;';
  const GT = '&' + 'gt;';
  const QUOT = '&' + 'quot;';
  const APOS = '&' + '#39;';
  const NBSP = '&' + 'nbsp;';
  const TAB_SENTINEL = '<!--KAAKITHAM_TAB-->';
  const PAGE_BREAK_SENTINEL = '<!--KAAKITHAM_PAGEBREAK-->';

  function stripPlain(html) {
    return String(html || '')
      .replace(/<[^>]+>/g, '')
      .split(NBSP).join('')
      .replace(/\u00A0/g, '')
      .trim();
  }

  function injectFidelityStyles() {
    if (typeof document === 'undefined' || document.getElementById('ktDocxImportFidelityStyles')) return;
    const style = document.createElement('style');
    style.id = 'ktDocxImportFidelityStyles';
    style.textContent = [
      '.doc-page.kt-imported-docx .page-editable{line-height:1.15;color:#0f172a;}',
      '.doc-page.kt-imported-docx .page-editable p{margin:0 0 6pt 0;font-family:inherit;}',
      '.doc-page.kt-imported-docx .page-editable h1,.doc-page.kt-imported-docx .page-editable h2,.doc-page.kt-imported-docx .page-editable h3{font-family:inherit;font-size:inherit;margin:0;}',
      '.doc-page.kt-imported-docx .page-editable table.kt-docx-table{margin:6px 0;border-collapse:collapse;table-layout:fixed;word-break:break-word;max-width:100%;}',
      '.doc-page.kt-imported-docx .page-editable table.kt-docx-table td,.doc-page.kt-imported-docx .page-editable table.kt-docx-table th{border:none;padding:2px 6px;text-align:left;vertical-align:top;}',
      '.doc-page.kt-imported-docx .page-editable table.kt-docx-table td>p:last-child,.doc-page.kt-imported-docx .page-editable table.kt-docx-table th>p:last-child{margin-bottom:0;}',
      '.doc-page.kt-imported-docx .kt-docx-wrap-group{display:grid;align-items:center;width:100%;}',
      '.doc-page.kt-imported-docx .kt-docx-wrap-group p{margin-top:0;margin-bottom:2pt;margin-left:0!important;}',
      '.doc-page.kt-imported-docx .page-editable img{max-height:980px;}'
    ].join('');
    document.head.appendChild(style);
  }

  function installRenderMarginsWrapper() {
    if (typeof window === 'undefined' || typeof window.renderPages !== 'function') return;
    if (window.renderPages.__ktDocxMarginsWrapped) return;
    const origRender = window.renderPages;
    const wrapped = function () {
      const res = origRender.apply(this, arguments);
      try {
        const list = typeof pages !== 'undefined' && Array.isArray(pages) ? pages : (Array.isArray(window.pages) ? window.pages : []);
        const cards = document.querySelectorAll('#pagesWrapper .doc-page');
        cards.forEach((card, idx) => {
          const p = list[idx];
          if (p && !p.isSlide && p.pageSetup && p.pageSetup.importedDocx && p.pageSetup.pageMarginsPx) {
            const m = p.pageSetup.pageMarginsPx;
            card.classList.add('kt-imported-docx');
            card.style.setProperty('padding', `${m.top}px ${m.right}px ${m.bottom}px ${m.left}px`, 'important');
            const ed = card.querySelector('.page-editable');
            if (ed && p.pageSetup.baseFontCss) ed.style.fontFamily = p.pageSetup.baseFontCss;
            if (ed && p.pageSetup.baseSizePt) ed.style.fontSize = `${p.pageSetup.baseSizePt}pt`;
          }
        });
      } catch (_) {}
      return res;
    };
    wrapped.__ktDocxMarginsWrapped = true;
    window.renderPages = wrapped;
  }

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
    const map = { '&': AMP, '<': LT, '>': GT, '"': QUOT, "'": APOS };
    return String(s || '')
      .replace(/[&<>"']/g, ch => map[ch])
      .replace(/ {3,}/g, match => match.split('').map((c, idx) => (idx % 2 === 0 ? ' ' : NBSP)).join(''));
  }

  function stripLeadingVisibleWhitespace(html) {
    let out = '';
    let i = 0;
    let stripping = true;
    while (i < html.length) {
      if (!stripping) {
        out += html.slice(i);
        break;
      }
      if (html.startsWith(TAB_SENTINEL, i)) {
        i += TAB_SENTINEL.length;
        continue;
      }
      if (html[i] === '<') {
        const end = html.indexOf('>', i);
        if (end !== -1) {
          out += html.slice(i, end + 1);
          i = end + 1;
          continue;
        }
      }
      if (html.startsWith(NBSP, i)) {
        i += NBSP.length;
        continue;
      }
      if (/\s|\u00A0/.test(html[i])) {
        i += 1;
        continue;
      }
      stripping = false;
      out += html[i];
      i += 1;
    }
    return out;
  }

  function startsWithTabToken(html) {
    let i = 0;
    while (i < html.length) {
      if (html.startsWith(TAB_SENTINEL, i)) return true;
      if (html[i] === '<') {
        const end = html.indexOf('>', i);
        if (end !== -1) { i = end + 1; continue; }
      }
      if (html.startsWith(NBSP, i)) { i += NBSP.length; continue; }
      if (/\s|\u00A0/.test(html[i])) { i += 1; continue; }
      return false;
    }
    return false;
  }

  function isOn(el) {
    if (!el) return false;
    const v = String(attr(el, 'val') || '').toLowerCase();
    return v !== '0' && v !== 'false' && v !== 'off';
  }

  function mapCssFont(name) {
    const clean = String(name || '').replace(/["'<>]/g, '').trim();
    if (!clean) return '';
    const lower = clean.toLowerCase();
    if (lower.includes('times new roman')) return "'Times New Roman', Tinos, Georgia, serif";
    if (lower.includes('garamond')) return "Garamond, 'Noto Serif', serif";
    if (lower.includes('book antiqua') || lower.includes('palatino')) return "'Book Antiqua', Palatino, Georgia, serif";
    if (lower.includes('baskerville')) return "Baskerville, 'Libre Baskerville', Georgia, serif";
    if (lower.includes('courier')) return "'Courier New', 'JetBrains Mono', monospace";
    if (lower.includes('calibri')) return 'Calibri, Inter, sans-serif';
    return `'${clean}', system-ui, sans-serif`;
  }

  function mapHighlightColor(name) {
    const map = {
      yellow: '#fef08a', green: '#bbf7d0', cyan: '#a5f3fc', magenta: '#f5d0fe',
      blue: '#bfdbfe', red: '#fecaca', darkblue: '#1e3a8a', darkcyan: '#155e75',
      darkgreen: '#166534', darkmagenta: '#86198f', darkred: '#991b1b',
      darkyellow: '#ca8a04', darkgray: '#475569', lightgray: '#e2e8f0', black: '#0f172a'
    };
    return map[String(name || '').toLowerCase()] || '';
  }

  function parseThemeData(themeXmlStr) {
    const fonts = { major: '', minor: '' };
    const colors = {
      dk1: '#000000', lt1: '#ffffff', dk2: '#1f497d', lt2: '#eeece1',
      text1: '#000000', background1: '#ffffff', text2: '#1f497d', background2: '#eeece1',
      accent1: '#4f81bd', accent2: '#c0504d', accent3: '#9bbb59',
      accent4: '#8064a2', accent5: '#4bacc6', accent6: '#f79646',
      hyperlink: '#0563c1', followedHyperlink: '#954f72'
    };
    if (!themeXmlStr) return { fonts, colors };
    try {
      const doc = new DOMParser().parseFromString(themeXmlStr, 'application/xml');
      const getLatin = (parent) => {
        if (!parent) return '';
        const latin = firstChild(parent, 'latin');
        return latin ? String(latin.getAttribute('typeface') || '').trim() : '';
      };
      fonts.major = getLatin(findFirstDescendant(doc, 'majorFont'));
      fonts.minor = getLatin(findFirstDescendant(doc, 'minorFont'));

      const clrScheme = findFirstDescendant(doc, 'clrScheme');
      if (clrScheme) {
        directChildren(clrScheme).forEach(node => {
          const key = ln(node);
          const srgb = firstChild(node, 'srgbClr');
          const sys = firstChild(node, 'sysClr');
          const val = srgb ? srgb.getAttribute('val') : (sys ? sys.getAttribute('lastClr') : '');
          if (val && /^[0-9a-f]{6}$/i.test(val)) {
            const hex = '#' + val;
            colors[key] = hex;
            if (key === 'dk1') colors.text1 = hex;
            if (key === 'lt1') colors.background1 = hex;
            if (key === 'dk2') colors.text2 = hex;
            if (key === 'lt2') colors.background2 = hex;
            if (key === 'hlink') colors.hyperlink = hex;
            if (key === 'folHlink') colors.followedHyperlink = hex;
          }
        });
      }
    } catch (_) {}
    return { fonts, colors };
  }

  function resolveThemeFont(themeAttr, themeFonts) {
    const t = String(themeAttr || '').toLowerCase();
    if (!t || !themeFonts) return '';
    if (t.startsWith('major') && themeFonts.major) return themeFonts.major;
    if (t.startsWith('minor') && themeFonts.minor) return themeFonts.minor;
    return '';
  }

  function parseBordersMap(bordersEl) {
    const out = {};
    if (!bordersEl) return out;
    ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].forEach(side => {
      const node = firstChild(bordersEl, side);
      if (!node) return;
      out[side] = {
        val: String(attr(node, 'val') || 'single').toLowerCase(),
        sz: Number(attr(node, 'sz')) || 0,
        color: String(attr(node, 'color') || 'auto').trim()
      };
    });
    return out;
  }

  function borderToCss(b) {
    if (!b) return '';
    if (b.val === 'none' || b.val === 'nil') return 'none';
    const px = Math.min(8, Math.max(1, +(((b.sz || 4) / 8) * (96 / 72)).toFixed(1)));
    const style = b.val === 'double' ? 'double'
      : b.val.includes('dash') ? 'dashed'
        : b.val.includes('dot') ? 'dotted'
          : 'solid';
    const col = /^[0-9a-f]{6}$/i.test(b.color) ? '#' + b.color : '#0f172a';
    return `${px}px ${style} ${col}`;
  }

  function parseCellMargins(marEl) {
    if (!marEl) return null;
    const out = {};
    let any = false;
    ['top', 'left', 'bottom', 'right'].forEach(side => {
      const node = firstChild(marEl, side) || (side === 'left' ? firstChild(marEl, 'start') : (side === 'right' ? firstChild(marEl, 'end') : null));
      if (!node) return;
      const w = Number(attr(node, 'w'));
      if (Number.isFinite(w) && w >= 0) {
        out[side] = Math.min(24, Math.round(w / 15));
        any = true;
      }
    });
    return any ? out : null;
  }

  function extractRunProps(rPr, baseProps, themeFonts, themeColors, stylesMap) {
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
      const tCol = String(attr(col, 'themeColor') || '').trim();
      if (/^[0-9a-f]{6}$/i.test(val) && val.toUpperCase() !== 'AUTO') {
        out.color = '#' + val;
      } else if (tCol && themeColors && themeColors[tCol]) {
        out.color = themeColors[tCol];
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
      if (/^[0-9a-f]{6}$/i.test(fill) && fill.toUpperCase() !== 'AUTO') out.bg = '#' + fill;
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
        .map(t => ({ val: String(attr(t, 'val') || 'left').toLowerCase(), posPx: Math.round((Number(attr(t, 'pos')) || 0) / 15) }))
        .filter(s => s.val !== 'clear' && s.posPx > 0);
      if (stops.length) out.tabStops = stops;
      if (stops.some(s => s.val === 'center')) out.hasCenterTab = true;
      if (stops.some(s => s.val === 'right')) out.hasRightTab = true;
    }

    const spacing = firstChild(pPr, 'spacing');
    if (spacing) {
      const before = attr(spacing, 'before');
      const after = attr(spacing, 'after');
      const line = Number(attr(spacing, 'line'));
      const lineRule = String(attr(spacing, 'lineRule') || 'auto').toLowerCase();
      if (before !== '' && Number.isFinite(Number(before)) && Number(before) >= 0) {
        out.marginTopPt = +(Number(before) / 20).toFixed(1);
      }
      if (after !== '' && Number.isFinite(Number(after)) && Number(after) >= 0) {
        out.marginBottomPt = +(Number(after) / 20).toFixed(1);
      }
      if (Number.isFinite(line) && line > 0) {
        if (lineRule === 'auto') out.lineHeight = +Math.max(1, Math.min(2.6, line / 240)).toFixed(2);
        else if (lineRule === 'exact' || lineRule === 'atleast') out.lineHeightCss = `${+(line / 20).toFixed(1)}pt`;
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
    const sectPr = firstChild(pPr, 'sectPr');
    if (sectPr) {
      const sectType = firstChild(sectPr, 'type');
      const sectVal = sectType ? String(attr(sectType, 'val') || '').toLowerCase() : 'nextpage';
      if (sectVal !== 'continuous') out.pageBreakAfter = true;
    }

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

  function parseStylesXml(xmlStr, themeFonts, themeColors) {
    const info = { defaultRun: {}, defaultPara: {}, byId: {}, byLowerId: {}, tableById: {}, defaultParaStyleId: '' };
    if (!xmlStr) return info;
    try {
      const doc = new DOMParser().parseFromString(xmlStr, 'application/xml');
      const docDef = findFirstDescendant(doc, 'docDefaults');
      if (docDef) {
        const rPrDef = findFirstDescendant(docDef, 'rPrDefault');
        const rPr = rPrDef ? firstChild(rPrDef, 'rPr') : null;
        info.defaultRun = extractRunProps(rPr, {}, themeFonts, themeColors, null);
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
        if (isDef && type === 'paragraph' && !info.defaultParaStyleId) info.defaultParaStyleId = id;
        const nameNode = firstChild(st, 'name');
        const basedOnNode = firstChild(st, 'basedOn');
        const tblPrNode = firstChild(st, 'tblPr');
        const entry = {
          id, type,
          name: nameNode ? attr(nameNode, 'val') : id,
          basedOn: basedOnNode ? attr(basedOnNode, 'val') : '',
          para: extractParaProps(firstChild(st, 'pPr')),
          run: extractRunProps(firstChild(st, 'rPr'), {}, themeFonts, themeColors, null),
          tblBorders: tblPrNode ? parseBordersMap(firstChild(tblPrNode, 'tblBorders')) : {},
          tblCellMar: tblPrNode ? parseCellMargins(firstChild(tblPrNode, 'tblCellMar')) : null
        };
        rawMap[id] = entry;
        lowerKeyMap[id.toLowerCase()] = id;
      });

      const resolveStyle = (rawId, seen = new Set()) => {
        const id = rawMap[rawId] ? rawId : lowerKeyMap[String(rawId || '').toLowerCase()];
        if (!id || !rawMap[id] || seen.has(id)) {
          return { para: { ...info.defaultPara }, run: { ...info.defaultRun }, name: '', id: '', tblBorders: {}, tblCellMar: null };
        }
        seen.add(id);
        const s = rawMap[id];
        const parent = s.basedOn
          ? resolveStyle(s.basedOn, seen)
          : { para: { ...info.defaultPara }, run: { ...info.defaultRun }, name: '', id: '', tblBorders: {}, tblCellMar: null };
        return {
          id: s.id,
          name: s.name || parent.name,
          para: Object.assign({}, parent.para, s.para),
          run: Object.assign({}, parent.run, s.run),
          tblBorders: Object.assign({}, parent.tblBorders, s.tblBorders),
          tblCellMar: Object.assign({}, parent.tblCellMar || {}, s.tblCellMar || {})
        };
      };

      Object.keys(rawMap).forEach(id => {
        const resolved = resolveStyle(id);
        info.byId[id] = resolved;
        info.byLowerId[id.toLowerCase()] = resolved;
        if (rawMap[id].type === 'table') info.tableById[id.toLowerCase()] = resolved;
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
          lvls[ilvl] = numFmtNode ? String(attr(numFmtNode, 'val') || '').toLowerCase() : 'bullet';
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
    let pageMarginsPx = { top: 72, right: 72, bottom: 72, left: 72 };
    let printableW = 650;
    let printableH = 979;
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
            top: clampPad(topTw), right: clampPad(rightTw),
            bottom: clampPad(bottomTw), left: clampPad(leftTw)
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

  function extractDrawingInfo(node, mediaMap, relMap, ctx) {
    let rawW = 0;
    let rawH = 0;
    const anchorEl = ln(node) === 'anchor' ? node : firstChild(node, 'anchor');
    const isAnchor = !!anchorEl;
    let alignH = '';
    let offsetXPx = 0;
    let behindDoc = false;
    let wrapType = 'inline';

    if (anchorEl) {
      behindDoc = anchorEl.getAttribute('behindDoc') === '1' || anchorEl.getAttribute('behindDoc') === 'true';
      if (firstChild(anchorEl, 'wrapTopAndBottom')) wrapType = 'topAndBottom';
      else if (firstChild(anchorEl, 'wrapSquare')) wrapType = 'square';
      else if (firstChild(anchorEl, 'wrapTight') || firstChild(anchorEl, 'wrapThrough')) wrapType = 'tight';
      else if (firstChild(anchorEl, 'wrapNone')) wrapType = 'none';

      const posH = firstChild(anchorEl, 'positionH');
      if (posH) {
        const relFrom = String(posH.getAttribute('relativeFrom') || 'column').toLowerCase();
        const alignNode = firstChild(posH, 'align');
        const offsetNode = firstChild(posH, 'posOffset');
        if (alignNode) {
          alignH = String(alignNode.textContent || '').trim().toLowerCase();
        } else if (offsetNode) {
          let ox = (Number(offsetNode.textContent) || 0) / 9525;
          if (relFrom === 'page' && ctx.pageMarginsPx) ox -= ctx.pageMarginsPx.left;
          offsetXPx = ox;
        }
      }
    }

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
        const v = Number(m[1]), u = m[2].toLowerCase();
        return u === 'pt' ? v * (96 / 72) : u === 'in' ? v * 96 : u === 'cm' ? v * (96 / 2.54) : v;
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
    if (!dataUrl) return null;

    const wEst = rawW > 4 ? rawW : Math.min(480, ctx.printableW);
    const hEst = rawH > 4 ? rawH : Math.round(wEst * 0.65);
    const maxImgH = Math.max(200, ctx.printableH - 36);
    const scale = Math.min(1, ctx.printableW / wEst, maxImgH / hEst);
    const fitW = Math.max(16, Math.round(wEst * scale));
    const fitH = Math.max(12, Math.round(hEst * scale));

    if (isAnchor && !alignH) {
      if (offsetXPx <= ctx.printableW * 0.38) alignH = 'left';
      else if (offsetXPx + fitW >= ctx.printableW * 0.72) alignH = 'right';
      else alignH = 'center';
    }

    const styles = [`width:${fitW}px`, 'max-width:100%', 'height:auto', 'vertical-align:middle'];
    if (!isAnchor || wrapType === 'topAndBottom') {
      if (ctx.paraAlign === 'center' || alignH === 'center') styles.push('display:block', 'margin:4px auto');
      else if (ctx.paraAlign === 'right' || alignH === 'right') styles.push('display:block', 'margin:4px 0 4px auto');
    } else if (alignH === 'left' || alignH === 'right') {
      styles.push('display:block');
    }

    return {
      html: `<img src="${dataUrl}" alt="Word image" style="${styles.join(';')}" />`,
      isAnchor, wrapType, alignH, behindDoc, fitW, fitH
    };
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
    const prevInTextBox = ctx.inTextBox;
    ctx.inTextBox = true;
    txbxNodes.forEach(tb => {
      const inner = [];
      for (let i = 0; i < tb.childNodes.length; i++) {
        const ch = tb.childNodes[i];
        if (ch.nodeType !== 1) continue;
        if (ln(ch) === 'p') inner.push(renderParagraphHtml(ch, ctx));
        else if (ln(ch) === 'tbl') inner.push(renderTableHtml(ch, ctx));
      }
      const html = inner.join('');
      if (html) boxes.push(`<div class="kt-docx-textbox" style="margin:6px 0;">${html}</div>`);
    });
    ctx.inTextBox = prevInTextBox;
    return boxes.join('');
  }

  function wrapRunChunk(chunkHtml, rPr, onlyWhitespaceOrTabs) {
    if (!chunkHtml) return '';
    let wrapped = chunkHtml;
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

    if (wrapped.includes(TAB_SENTINEL)) {
      return wrapped.split(TAB_SENTINEL).map(piece => {
        if (!piece) return '';
        return styles.length ? `<span style="${styles.join(';')}">${piece}</span>` : piece;
      }).join(TAB_SENTINEL);
    }
    return styles.length && wrapped.trim() && wrapped !== TAB_SENTINEL
      ? `<span style="${styles.join(';')}">${wrapped}</span>`
      : wrapped;
  }

  function renderRunParts(rNode, ctx, baseRunProps, state) {
    const rPr = extractRunProps(firstChild(rNode, 'rPr'), baseRunProps, ctx.themeFonts, ctx.themeColors, ctx.styles);
    const outParts = [];
    let chunkHtml = '';
    let onlyWhitespaceOrTabs = true;

    const flushChunk = () => {
      if (!chunkHtml) return;
      if (rPr.font && ctx.fontHits && !chunkHtml.includes('<img')) {
        const len = stripPlain(chunkHtml.split(TAB_SENTINEL).join('')).length;
        if (len > 0) ctx.fontHits[rPr.font] = (ctx.fontHits[rPr.font] || 0) + len;
      }
      outParts.push(wrapRunChunk(chunkHtml, rPr, onlyWhitespaceOrTabs));
      chunkHtml = '';
      onlyWhitespaceOrTabs = true;
    };

    const handleDrawing = (el) => {
      const info = extractDrawingInfo(el, ctx.mediaMap, ctx.relMap, ctx);
      const tbHtml = extractTextBoxesHtml(el, ctx);
      if (info) {
        const floatable = !ctx.inTable && info.isAnchor && !info.behindDoc &&
          info.wrapType !== 'topAndBottom' && info.fitW < ctx.printableW * 0.72 &&
          (info.alignH === 'left' || info.alignH === 'right');
        if (floatable) {
          if (info.alignH === 'left') state.leftAnchors.push(info);
          else state.rightAnchors.push(info);
        } else if (!info.behindDoc) {
          onlyWhitespaceOrTabs = false;
          chunkHtml += info.html;
        }
      }
      if (tbHtml) state.extraBlocks.push(tbHtml);
    };

    const children = rNode.childNodes;
    for (let i = 0; i < children.length; i++) {
      const ch = children[i];
      if (ch.nodeType !== 1) continue;
      const name = ln(ch);
      if (name === 'rPr' || name === 'instrText' || name === 'delText' || name === 'delInstrText') continue;
      if (name === 'lastRenderedPageBreak') {
        if (!ctx.inTable && !ctx.inTextBox) {
          flushChunk();
          outParts.push(PAGE_BREAK_SENTINEL);
          state.hasPageBreak = true;
        }
        continue;
      }
      if (name === 't' || name === 'sym') {
        const txt = ch.textContent || attr(ch, 'char') || '';
        if (txt.trim()) onlyWhitespaceOrTabs = false;
        chunkHtml += escapeXmlHtml(txt);
      } else if (name === 'noBreakHyphen') {
        onlyWhitespaceOrTabs = false;
        chunkHtml += '-';
      } else if (name === 'tab' || name === 'ptab') {
        state.sawTab = true;
        chunkHtml += TAB_SENTINEL;
      } else if (name === 'br' || name === 'cr') {
        const brType = String(attr(ch, 'type') || '').toLowerCase();
        if (brType === 'page' && !ctx.inTable && !ctx.inTextBox) {
          flushChunk();
          outParts.push(PAGE_BREAK_SENTINEL);
          state.hasPageBreak = true;
        } else {
          onlyWhitespaceOrTabs = false;
          chunkHtml += '<br />';
        }
      } else if (name === 'drawing' || name === 'pict') {
        handleDrawing(ch);
      } else if (name === 'AlternateContent') {
        const choice = firstChild(ch, 'Choice');
        const target = choice ? (firstChild(choice, 'drawing') || firstChild(choice, 'pict')) : null;
        if (target) handleDrawing(target);
      }
    }
    flushChunk();
    return outParts;
  }

  function renderMathText(node) {
    const tNodes = Array.from(node.getElementsByTagName('*')).filter(n => ln(n) === 't');
    const txt = tNodes.map(n => n.textContent || '').join(' ').trim();
    return txt ? `<span class="kt-docx-math" style="font-style:italic;">${escapeXmlHtml(txt)}</span>` : '';
  }

  function formatTabbedColumns(rawContent, mergedPara, ctx) {
    if (!rawContent.includes(TAB_SENTINEL)) return rawContent;
    const tabGap = NBSP + NBSP + NBSP + NBSP;
    const segments = rawContent.split(/(?:<!--KAAKITHAM_TAB-->)+/);
    const nonEmptySegs = segments.map(s => s.trim()).filter(s => s && s !== NBSP);
    const tabGroups = rawContent.match(/(?:<!--KAAKITHAM_TAB-->)+/g) || [];
    const stripTabs = s => s.split(TAB_SENTINEL).join(tabGap);

    if (nonEmptySegs.length === 2 && !rawContent.startsWith(TAB_SENTINEL)) {
      const firstSeg = segments[0];
      const secondSeg = segments.slice(1).join(tabGap);
      const firstPlain = stripPlain(firstSeg);
      const rightStop = Array.isArray(mergedPara.tabStops) && mergedPara.tabStops.find(t => t.val === 'right');
      const firstStop = Array.isArray(mergedPara.tabStops) && mergedPara.tabStops[0];
      const firstTabCount = tabGroups[0] ? tabGroups[0].match(/<!--KAAKITHAM_TAB-->/g).length : 1;

      if (rightStop && rightStop.posPx >= ctx.printableW * 0.58) {
        return `<span style="display:flex;justify-content:space-between;align-items:center;gap:12px;width:100%;"><span>${firstSeg}</span><span style="text-align:right;">${secondSeg}</span></span>`;
      }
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

  function renderParagraphRecord(pNode, ctx) {
    const pPrNode = firstChild(pNode, 'pPr');
    const pPr = extractParaProps(pPrNode);
    const styleDef = getStyleDef(ctx.styles, pPr.styleId);
    const mergedPara = Object.assign({}, styleDef.para, pPr);
    const paraRPr = pPrNode ? firstChild(pPrNode, 'rPr') : null;
    const baseRun = extractRunProps(paraRPr, styleDef.run, ctx.themeFonts, ctx.themeColors, ctx.styles);
    const state = { hasPageBreak: false, sawTab: false, extraBlocks: [], leftAnchors: [], rightAnchors: [] };
    const runCtx = Object.assign({}, ctx, { paraAlign: mergedPara.align || 'left' });

    const allParts = [];
    const walkParaNodes = (parent) => {
      for (let i = 0; i < parent.childNodes.length; i++) {
        const ch = parent.childNodes[i];
        if (ch.nodeType !== 1) continue;
        const name = ln(ch);
        if (name === 'pPr' || name === 'bookmarkStart' || name === 'bookmarkEnd' || name === 'proofErr' || name === 'del') continue;
        if (name === 'r') {
          allParts.push(...renderRunParts(ch, runCtx, baseRun, state));
        } else if (name === 'hyperlink') {
          const rId = attr(ch, 'id');
          const href = ctx.relMap[rId] || '';
          const linkBuf = [];
          const collectLink = (el) => {
            for (let j = 0; j < el.childNodes.length; j++) {
              const lc = el.childNodes[j];
              if (lc.nodeType !== 1) continue;
              if (ln(lc) === 'r') linkBuf.push(...renderRunParts(lc, runCtx, baseRun, state));
              else collectLink(lc);
            }
          };
          collectLink(ch);
          const linkHtml = linkBuf.join('');
          if (linkHtml) {
            allParts.push(/^https?:|^mailto:/i.test(href)
              ? `<a href="${escapeXmlHtml(href)}" target="_blank" rel="noopener">${linkHtml}</a>`
              : linkHtml);
          }
        } else if (name === 'ins' || name === 'moveTo') {
          const insBuf = [];
          const collectIns = (el) => {
            for (let j = 0; j < el.childNodes.length; j++) {
              const ic = el.childNodes[j];
              if (ic.nodeType !== 1) continue;
              if (ln(ic) === 'r') insBuf.push(...renderRunParts(ic, runCtx, baseRun, state));
              else collectIns(ic);
            }
          };
          collectIns(ch);
          const insHtml = insBuf.join('');
          if (insHtml) allParts.push(name === 'ins' ? `<ins class="kt-ins">${insHtml}</ins>` : insHtml);
        } else if (name === 'oMath' || name === 'oMathPara') {
          const m = renderMathText(ch);
          if (m) allParts.push(m);
        } else if (name === 'sdt') {
          const sc = firstChild(ch, 'sdtContent');
          if (sc) walkParaNodes(sc);
        } else if (name === 'AlternateContent') {
          const choice = firstChild(ch, 'Choice');
          if (choice) walkParaNodes(choice);
        } else if (name === 'fldSimple' || name === 'smartTag' || name === 'customXml' || name === 'dir' || name === 'bdo' || name === 'ruby' || name === 'rubyBase') {
          walkParaNodes(ch);
        }
      }
    };
    walkParaNodes(pNode);

    const joined = allParts.join('');
    const segs = joined.split(PAGE_BREAK_SENTINEL);
    const hasInlineBreak = segs.length > 1;
    const tag = mergedPara.isList ? 'p' : inferHeadingTag(mergedPara.styleId, styleDef.name);
    const outChunks = [];
    let effectiveAlign = mergedPara.align || '';
    let visiblePlainAll = '';

    if (mergedPara.pageBreakBefore && !ctx.inTable && !ctx.inTextBox) {
      outChunks.push('<hr data-docx-pagebreak="1" />');
    }

    const tabGap = NBSP + NBSP + NBSP + NBSP;
    segs.forEach((rawSeg, sIdx) => {
      if (sIdx > 0) outChunks.push('<hr data-docx-pagebreak="1" />');
      let rawContent = rawSeg;
      let segAlign = effectiveAlign;
      if ((!segAlign || segAlign === 'left') && startsWithTabToken(rawContent)) {
        if (mergedPara.hasCenterTab) segAlign = 'center';
        else if (mergedPara.hasRightTab) segAlign = 'right';
      }
      if (sIdx === 0) effectiveAlign = segAlign;
      if (segAlign === 'center' || segAlign === 'right') {
        rawContent = stripLeadingVisibleWhitespace(rawContent);
      }

      let content = formatTabbedColumns(rawContent, mergedPara, ctx);
      content = content.split(TAB_SENTINEL).join(tabGap);
      const visiblePlain = stripPlain(content);
      const hasImg = /<img\b/i.test(content);
      visiblePlainAll += visiblePlain;

      if (!visiblePlain && !hasImg && hasInlineBreak) return;
      if (!visiblePlain && !hasImg && (state.extraBlocks.length || state.leftAnchors.length || state.rightAnchors.length) && sIdx === 0) return;

      const styles = [];
      if (segAlign) styles.push(`text-align:${segAlign}`);
      if (mergedPara.marginTopPt !== undefined) styles.push(`margin-top:${mergedPara.marginTopPt}pt`);
      if (mergedPara.marginBottomPt !== undefined) {
        styles.push(`margin-bottom:${mergedPara.marginBottomPt}pt`);
      } else if (!visiblePlain && !hasImg) {
        styles.push('margin-bottom:0pt');
      }
      if (mergedPara.lineHeightCss) styles.push(`line-height:${mergedPara.lineHeightCss}`);
      else if (mergedPara.lineHeight) styles.push(`line-height:${mergedPara.lineHeight}`);
      if (mergedPara.marginLeftPx && segAlign !== 'center') styles.push(`margin-left:${Math.min(260, mergedPara.marginLeftPx)}px`);
      if (mergedPara.marginRightPx && segAlign !== 'center') styles.push(`margin-right:${Math.min(260, mergedPara.marginRightPx)}px`);
      if (mergedPara.textIndentPx && segAlign !== 'center') styles.push(`text-indent:${Math.min(180, mergedPara.textIndentPx)}px`);
      if (baseRun.font) styles.push(`font-family:${mapCssFont(baseRun.font)}`);
      if (baseRun.fontSizePt) styles.push(`font-size:${baseRun.fontSizePt}pt`);

      let listPrefix = '';
      if (sIdx === 0 && mergedPara.isList && (visiblePlain || hasImg)) {
        const ilvlKey = String(mergedPara.ilvl || 0);
        const fmt = (ctx.numbering[mergedPara.numId] && ctx.numbering[mergedPara.numId][ilvlKey]) || 'bullet';
        if (['decimal', 'lowerletter', 'upperletter', 'lowerroman', 'upperroman'].includes(fmt)) {
          const counterKey = `${mergedPara.numId}_${ilvlKey}`;
          ctx.listCounters[counterKey] = (ctx.listCounters[counterKey] || 0) + 1;
          listPrefix = `${ctx.listCounters[counterKey]}.${NBSP}${NBSP}`;
        } else {
          listPrefix = `\u2022${NBSP}${NBSP}`;
        }
      }

      const inner = (visiblePlain || hasImg) ? (listPrefix + content) : NBSP;
      const attrStr = styles.length ? ` style="${styles.join(';')}"` : '';
      outChunks.push(`<${tag}${attrStr}>${inner}</${tag}>`);
    });

    if (state.extraBlocks.length) outChunks.push(...state.extraBlocks);
    if (mergedPara.pageBreakAfter && !ctx.inTable && !ctx.inTextBox) {
      outChunks.push('<hr data-docx-pagebreak="1" />');
    }

    const fullHtml = outChunks.join('');
    let leadingBreaksHtml = '';
    let contentHtml = fullHtml;
    while (contentHtml.startsWith('<hr data-docx-pagebreak="1" />')) {
      leadingBreaksHtml += '<hr data-docx-pagebreak="1" />';
      contentHtml = contentHtml.slice('<hr data-docx-pagebreak="1" />'.length);
    }

    return {
      html: fullHtml,
      leadingBreaksHtml,
      contentHtml,
      leftAnchors: state.leftAnchors,
      rightAnchors: state.rightAnchors,
      align: effectiveAlign || 'left',
      hasBreak: !!(mergedPara.pageBreakBefore || mergedPara.pageBreakAfter || hasInlineBreak),
      isEmpty: !visiblePlainAll && !/<img\b/i.test(contentHtml) && !state.extraBlocks.length,
      estHeightPx: Math.max(18, Math.round((baseRun.fontSizePt || 12) * 1.6))
    };
  }

  function renderParagraphHtml(pNode, ctx) {
    return renderParagraphRecord(pNode, ctx).html;
  }

  function renderTableHtml(tblNode, ctx) {
    const trNodes = directChildren(tblNode, 'tr');
    if (!trNodes.length) return '';

    const tblPr = firstChild(tblNode, 'tblPr');
    const tblStyleNode = tblPr ? firstChild(tblPr, 'tblStyle') : null;
    const tblStyleId = tblStyleNode ? String(attr(tblStyleNode, 'val') || '').toLowerCase() : '';
    const styleDef = (tblStyleId && ctx.styles.tableById[tblStyleId]) || null;

    const tblBorders = Object.assign(
      {},
      (styleDef && styleDef.tblBorders) || {},
      tblPr ? parseBordersMap(firstChild(tblPr, 'tblBorders')) : {}
    );
    const tblMargins = Object.assign(
      { top: 3, right: 6, bottom: 3, left: 6 },
      (styleDef && styleDef.tblCellMar) || {},
      (tblPr && parseCellMargins(firstChild(tblPr, 'tblCellMar'))) || {}
    );
    const tblAlignNode = tblPr ? firstChild(tblPr, 'jc') : null;
    const tblAlign = tblAlignNode ? String(attr(tblAlignNode, 'val') || '').toLowerCase() : '';
    const tblWNode = tblPr ? firstChild(tblPr, 'tblW') : null;
    let tableWidthCss = '100%';
    if (tblWNode) {
      const wVal = Number(attr(tblWNode, 'w')) || 0;
      const wType = String(attr(tblWNode, 'type') || 'dxa').toLowerCase();
      if (wType === 'pct' && wVal > 0) tableWidthCss = `${Math.min(100, +(wVal / 50).toFixed(2))}%`;
      else if (wType === 'dxa' && wVal > 0) {
        const px = Math.round(wVal / 15);
        tableWidthCss = px >= ctx.printableW * 0.9 ? '100%' : `${Math.max(60, Math.min(ctx.printableW, px))}px`;
      } else if (wType === 'auto') {
        tableWidthCss = 'auto';
      }
    }

    const tblGrid = firstChild(tblNode, 'tblGrid');
    let colgroupHtml = '';
    let colWidthsPct = [];
    if (tblGrid) {
      const gridCols = directChildren(tblGrid, 'gridCol').map(gc => Number(attr(gc, 'w')) || 0).filter(w => w > 0);
      const totalGrid = gridCols.reduce((a, b) => a + b, 0);
      if (gridCols.length && totalGrid > 0) {
        colWidthsPct = gridCols.map(w => +((w / totalGrid) * 100).toFixed(2));
        colgroupHtml = `<colgroup>${colWidthsPct.map(p => `<col style="width:${p}%" />`).join('')}</colgroup>`;
      }
    }

    const rowCount = trNodes.length;
    const matrix = trNodes.map(tr => {
      const trPr = firstChild(tr, 'trPr');
      const trHNode = trPr ? firstChild(trPr, 'trHeight') : null;
      const trHeightPx = trHNode && Number(attr(trHNode, 'val')) > 0 ? Math.round(Number(attr(trHNode, 'val')) / 15) : 0;
      let colIdx = 0;
      const cells = directChildren(tr, 'tc').map(tc => {
        const tcPr = firstChild(tc, 'tcPr');
        const gs = tcPr ? firstChild(tcPr, 'gridSpan') : null;
        const colspan = gs ? Math.max(1, parseInt(attr(gs, 'val') || '1', 10)) : 1;
        const vmNode = tcPr ? firstChild(tcPr, 'vMerge') : null;
        let vMerge = null;
        if (vmNode) vMerge = String(attr(vmNode, 'val') || '').toLowerCase() === 'restart' ? 'restart' : 'continue';
        const cObj = { tc, tcPr, colspan, vMerge, colIdx, rowspan: 1, skip: false, trHeightPx };
        colIdx += colspan;
        return cObj;
      });
      return { cells, trHeightPx, totalCols: colIdx };
    });

    const maxCols = Math.max(...matrix.map(r => r.totalCols), colWidthsPct.length || 1);
    for (let r = 1; r < matrix.length; r++) {
      for (const cell of matrix[r].cells) {
        if (cell.vMerge !== 'continue') continue;
        for (let pr = r - 1; pr >= 0; pr--) {
          const above = matrix[pr].cells.find(ac => !ac.skip && ac.colIdx === cell.colIdx);
          if (above) {
            if (above.vMerge === 'restart') {
              above.rowspan += 1;
              cell.skip = true;
            }
            break;
          }
        }
      }
    }

    const totalTableWidthAttr = tableWidthCss === 'auto' ? '' : `width:${tableWidthCss};`;
    const alignMargin = tblAlign === 'center' ? 'margin:6px auto;' : (tblAlign === 'right' ? 'margin:6px 0 6px auto;' : 'margin:6px 0;');

    const prevInTable = ctx.inTable;
    ctx.inTable = true;
    const rowsHtml = matrix.map((rowObj, rIdx) => {
      const cellsHtml = rowObj.cells.filter(c => !c.skip).map(cell => {
        const tcPr = cell.tcPr;
        const shd = tcPr ? firstChild(tcPr, 'shd') : null;
        const fill = shd ? String(attr(shd, 'fill') || '').trim() : '';
        const styles = [];
        if (/^[0-9a-f]{6}$/i.test(fill) && fill.toUpperCase() !== 'AUTO') styles.push(`background-color:#${fill}`);
        const vAlignNode = tcPr ? firstChild(tcPr, 'vAlign') : null;
        if (vAlignNode) {
          const va = String(attr(vAlignNode, 'val') || '').toLowerCase();
          styles.push(`vertical-align:${va === 'center' ? 'middle' : (va === 'bottom' ? 'bottom' : 'top')}`);
        }
        const tcBorders = tcPr ? parseBordersMap(firstChild(tcPr, 'tcBorders')) : {};
        const sideMap = {
          top: tcBorders.top || (rIdx === 0 ? tblBorders.top : tblBorders.insideH),
          bottom: tcBorders.bottom || (rIdx + cell.rowspan >= rowCount ? tblBorders.bottom : tblBorders.insideH),
          left: tcBorders.left || (cell.colIdx === 0 ? tblBorders.left : tblBorders.insideV),
          right: tcBorders.right || (cell.colIdx + cell.colspan >= maxCols ? tblBorders.right : tblBorders.insideV)
        };
        ['top', 'right', 'bottom', 'left'].forEach(side => {
          styles.push(`border-${side}:${borderToCss(sideMap[side]) || 'none'}`);
        });
        const mar = Object.assign({}, tblMargins, (tcPr && parseCellMargins(firstChild(tcPr, 'tcMar'))) || {});
        styles.push(`padding:${mar.top}px ${mar.right}px ${mar.bottom}px ${mar.left}px`);
        if (cell.trHeightPx > 0) styles.push(`height:${cell.trHeightPx}px`);

        if (!colWidthsPct.length && tcPr) {
          const tcW = firstChild(tcPr, 'tcW');
          if (tcW) {
            const wv = Number(attr(tcW, 'w')) || 0;
            const wt = String(attr(tcW, 'type') || 'dxa').toLowerCase();
            if (wt === 'pct' && wv > 0) styles.push(`width:${+(wv / 50).toFixed(2)}%`);
            else if (wt === 'dxa' && wv > 0) styles.push(`width:${Math.round(wv / 15)}px`);
          }
        }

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
        walkCell(cell.tc);
        const spanAttrs = (cell.colspan > 1 ? ` colspan="${cell.colspan}"` : '') + (cell.rowspan > 1 ? ` rowspan="${cell.rowspan}"` : '');
        return `<td${spanAttrs} style="${styles.join(';')}">${blocks.join('') || NBSP}</td>`;
      }).join('');
      return `<tr>${cellsHtml}</tr>`;
    }).join('');
    ctx.inTable = prevInTable;

    return `<table class="kt-docx-table" style="${totalTableWidthAttr}max-width:100%;border-collapse:collapse;table-layout:fixed;${alignMargin}">${colgroupHtml}<tbody>${rowsHtml}</tbody></table>`;
  }

  async function detectHeaderFooterConfig(zip) {
    try {
      const hf = {
        headerEnabled: false,
        headerText: '',
        headerAlign: 'right',
        footerEnabled: false,
        footerText: '',
        footerAlign: 'right',
        pageNumEnabled: false,
        pageNumAlign: 'right',
        pageNumbers: false,
        pagePos: 'footer-right'
      };
      const names = Object.keys(zip.files);
      const headerPath = names.find(n => /^word\/header\d*\.xml$/i.test(n));
      const footerPath = names.find(n => /^word\/footer\d*\.xml$/i.test(n));
      const readPlain = async (p) => {
        if (!p) return { text: '', hasPageField: false, align: '' };
        const xml = await zip.file(p).async('string');
        const doc = new DOMParser().parseFromString(xml, 'application/xml');
        const texts = Array.from(doc.getElementsByTagName('*')).filter(n => ln(n) === 't').map(n => (n.textContent || '').trim()).filter(Boolean);
        const instrs = Array.from(doc.getElementsByTagName('*')).filter(n => ln(n) === 'instrText' || ln(n) === 'fldSimple').map(n => `${n.textContent || ''} ${attr(n, 'instr')}`).join(' ');
        const jc = Array.from(doc.getElementsByTagName('*')).find(n => ln(n) === 'jc');
        const rawJc = jc ? String(attr(jc, 'val') || '').toLowerCase() : '';
        const align = rawJc === 'left' || rawJc === 'center' || rawJc === 'right' ? rawJc : '';
        return { text: texts.join(' ').trim(), hasPageField: /\bPAGE\b/i.test(instrs), align };
      };
      const hdr = await readPlain(headerPath);
      const ftr = await readPlain(footerPath);
      if (hdr.text) {
        hf.headerEnabled = true;
        hf.headerText = hdr.text.slice(0, 120);
        if (hdr.align) hf.headerAlign = hdr.align;
      }
      if (ftr.hasPageField) {
        const align = ftr.align || 'right';
        hf.pageNumEnabled = true;
        hf.pageNumAlign = align;
        hf.pageNumbers = true;
        hf.pagePos = `footer-${align}`;
      }
      const ftrClean = ftr.text.replace(/^\d+$/, '').trim();
      if (ftrClean) {
        hf.footerEnabled = true;
        hf.footerText = ftrClean.slice(0, 120);
        if (ftr.align) hf.footerAlign = ftr.align;
      }
      return hf;
    } catch (_) {
      return null;
    }
  }

  async function waitForDocImages(root) {
    const imgs = Array.from(root.querySelectorAll('img'));
    await Promise.all(imgs.map(img => new Promise(resolve => {
      if (img.complete && img.naturalWidth > 0) return resolve();
      const done = () => resolve();
      img.addEventListener('load', done, { once: true });
      img.addEventListener('error', done, { once: true });
      if (typeof img.decode === 'function') img.decode().then(done).catch(() => {});
      setTimeout(done, 1500);
    })));
  }

  async function paginateImportedDocx(rawHtml, fileName, opts) {
    const pageSetup = opts.pageSetup;
    const pads = opts.pageMarginsPx;
    if (opts.marginsPreset && typeof window.syncKaakithamPageMargins === 'function') {
      window.syncKaakithamPageMargins(opts.marginsPreset);
    }

    const sizeDims = typeof window.getKaakithamPageDimensions === 'function'
      ? window.getKaakithamPageDimensions({ isSlide: false, pageSetup })
      : { width: pageSetup.orientation === 'landscape' ? 1123 : 794, height: pageSetup.orientation === 'landscape' ? 794 : 1123 };

    const printableH = Math.max(300, sizeDims.height - pads.top - pads.bottom);
    const maxHeight = opts.hasSoftPageBreaks ? printableH + 10 : printableH;

    const measurer = document.createElement('div');
    measurer.className = 'doc-page kt-imported-docx';
    measurer.style.cssText = `position:fixed;left:-99999px;top:0;width:${sizeDims.width}px;height:auto;min-height:0;padding:${pads.top}px ${pads.right}px ${pads.bottom}px ${pads.left}px;visibility:hidden;pointer-events:none;box-sizing:border-box;overflow:visible;`;
    const inner = document.createElement('div');
    inner.className = 'page-editable';
    if (opts.baseFontCss) inner.style.fontFamily = opts.baseFontCss;
    if (opts.baseSizePt) inner.style.fontSize = `${opts.baseSizePt}pt`;
    inner.style.lineHeight = '1.15';
    inner.innerHTML = rawHtml;
    measurer.appendChild(inner);
    document.body.appendChild(measurer);

    const resultPages = [];
    let bucket = [];
    let currentHeight = 0;

    const isBlankSpacer = (htmlStr) => {
      if (!htmlStr || /<img|<table|<div|<h[1-6]/i.test(htmlStr)) return false;
      return stripPlain(htmlStr).length === 0;
    };

    const flushBucket = () => {
      if (!bucket.length) return;
      if (bucket.every(isBlankSpacer)) {
        bucket = [];
        currentHeight = 0;
        return;
      }
      resultPages.push({
        html: bucket.join(''),
        isSlide: false,
        theme: 'clean',
        drawing: null,
        boxes: [],
        pageSetup: Object.assign({}, pageSetup)
      });
      bucket = [];
      currentHeight = 0;
    };

    try {
      await waitForDocImages(inner);
      const blocks = Array.from(inner.children);
      for (const block of blocks) {
        if (block.tagName === 'HR' && block.getAttribute('data-docx-pagebreak') === '1') {
          flushBucket();
          continue;
        }
        if (bucket.length === 0 && isBlankSpacer(block.outerHTML)) continue;

        const rect = block.getBoundingClientRect();
        const cs = getComputedStyle(block);
        const h = rect.height + (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0);
        if (bucket.length > 0 && currentHeight + h > maxHeight) {
          flushBucket();
          if (isBlankSpacer(block.outerHTML)) continue;
        }
        bucket.push(block.outerHTML);
        currentHeight += Math.max(h, 12);
      }
      flushBucket();
    } finally {
      measurer.remove();
    }

    return resultPages.length ? resultPages : [{
      html: rawHtml,
      isSlide: false,
      theme: 'clean',
      drawing: null,
      boxes: [],
      pageSetup: Object.assign({}, pageSetup)
    }];
  }

  async function extractDocxPagesWithFidelity(arrayBuffer, fileName) {
    injectFidelityStyles();
    installRenderMarginsWrapper();
    if (typeof JSZip === 'undefined' || !arrayBuffer) { if (typeof showToast === 'function') showToast('DOCX Fidelity skipped: JSZip not loaded'); console.warn('[Kaakitham DOCX Importer] JSZip missing'); return null; }

    try {
      const zip = await JSZip.loadAsync(arrayBuffer);
      const docFile = zip.file('word/document.xml');
      if (!docFile) return null;

      const relMap = {};
      const relsFile = zip.file('word/_rels/document.xml.rels');
      if (relsFile) {
        const relsDoc = new DOMParser().parseFromString(await relsFile.async('string'), 'application/xml');
        Array.from(relsDoc.getElementsByTagName('*')).forEach(el => {
          if (ln(el) !== 'Relationship') return;
          const id = el.getAttribute('Id');
          const target = el.getAttribute('Target') || '';
          if (id && target) {
            relMap[id] = target.startsWith('/') ? target.slice(1)
              : target.startsWith('word/') ? target
                : target.startsWith('../') ? `word/${target.replace(/^(\.\.\/)+/, '')}`
                  : `word/${target.replace(/^\.\//, '')}`;
          }
        });
      }

      const mediaMap = {};
      for (const path of new Set(Object.values(relMap).filter(t => /^word\/media\//i.test(t)))) {
        const zf = zip.file(path);
        if (!zf) continue;
        const ext = path.split('.').pop().toLowerCase();
        mediaMap[path] = `data:${MIME_BY_EXT[ext] || 'image/png'};base64,${await zf.async('base64')}`;
      }

      const themeFile = zip.file('word/theme/theme1.xml');
      const { fonts: themeFonts, colors: themeColors } = parseThemeData(themeFile ? await themeFile.async('string') : '');
      const stylesFile = zip.file('word/styles.xml');
      const styles = parseStylesXml(stylesFile ? await stylesFile.async('string') : '', themeFonts, themeColors);
      const numFile = zip.file('word/numbering.xml');
      const numbering = parseNumberingXml(numFile ? await numFile.async('string') : '');

      const xmlDoc = new DOMParser().parseFromString(await docFile.async('string'), 'application/xml');
      const layout = detectPageSetupFromXml(xmlDoc);
      const body = findFirstDescendant(xmlDoc, 'body');
      if (!body) return null;

      const defStyle = getStyleDef(styles, styles.defaultParaStyleId || 'Normal');
      let docBaseFont = styles.defaultRun.font || (defStyle.run && defStyle.run.font) || themeFonts.minor || 'Times New Roman';
      const docBaseSizePt = styles.defaultRun.fontSizePt || (defStyle.run && defStyle.run.fontSizePt) || 12;

      const ctx = {
        relMap, mediaMap, themeFonts, themeColors, styles, numbering,
        listCounters: {}, fontHits: {}, docBaseFont, docBaseSizePt,
        printableW: layout.printableW, printableH: layout.printableH,
        pageMarginsPx: layout.pageMarginsPx, inTable: false, inTextBox: false
      };

      const htmlParts = [];
      const collectBodyNodes = (parent, out) => {
        for (let i = 0; i < parent.childNodes.length; i++) {
          const ch = parent.childNodes[i];
          if (ch.nodeType !== 1) continue;
          const name = ln(ch);
          if (name === 'p' || name === 'tbl') out.push(ch);
          else if (name === 'sdt') {
            const sc = firstChild(ch, 'sdtContent');
            if (sc) collectBodyNodes(sc, out);
          } else if (name === 'AlternateContent') {
            const choice = firstChild(ch, 'Choice');
            if (choice) collectBodyNodes(choice, out);
          } else if (name === 'customXml' || name === 'smartTag') {
            collectBodyNodes(ch, out);
          }
        }
      };

      const bodyItems = [];
      collectBodyNodes(body, bodyItems);

      for (let i = 0; i < bodyItems.length; i++) {
        const node = bodyItems[i];
        if (ln(node) === 'tbl') {
          htmlParts.push(renderTableHtml(node, ctx));
          continue;
        }
        const rec = renderParagraphRecord(node, ctx);
        const hasLeft = rec.leftAnchors.length > 0;
        const hasRight = rec.rightAnchors.length > 0;

        if (hasLeft || hasRight) {
          if (rec.leadingBreaksHtml) htmlParts.push(rec.leadingBreaksHtml);

          const anchorObj = hasLeft ? rec.leftAnchors[0] : rec.rightAnchors[0];
          const textBlocks = rec.contentHtml ? [rec.contentHtml] : [];
          let estH = rec.isEmpty ? 0 : rec.estHeightPx;

          let consumed = 0;
          while (consumed < 4 && estH < anchorObj.fitH * 1.35 && i + 1 < bodyItems.length) {
            const nextNode = bodyItems[i + 1];
            if (ln(nextNode) !== 'p') break;
            const nextRec = renderParagraphRecord(nextNode, ctx);
            if (nextRec.hasBreak || nextRec.isEmpty || nextRec.leftAnchors.length || nextRec.rightAnchors.length || nextRec.align === 'center') break;
            textBlocks.push(nextRec.contentHtml || nextRec.html);
            estH += nextRec.estHeightPx;
            i += 1;
            consumed += 1;
          }

          const imgCol = hasLeft ? rec.leftAnchors.map(a => a.html).join('') : rec.rightAnchors.map(a => a.html).join('');
          const imgW = Math.min(Math.round(ctx.printableW * 0.45), Math.max(40, anchorObj.fitW));
          const colSpec = hasLeft ? `${imgW}px minmax(0,1fr)` : `minmax(0,1fr) ${imgW}px`;
          const innerCols = hasLeft
            ? `<div style="display:flex;align-items:center;justify-content:flex-start;">${imgCol}</div><div style="min-width:0;">${textBlocks.join('')}</div>`
            : `<div style="min-width:0;">${textBlocks.join('')}</div><div style="display:flex;align-items:center;justify-content:flex-end;">${imgCol}</div>`;
          htmlParts.push(`<div class="kt-docx-wrap-group" style="display:grid;grid-template-columns:${colSpec};column-gap:14px;align-items:center;margin:6px 0;width:100%;">${innerCols}</div>`);
        } else {
          htmlParts.push(rec.html);
        }
      }

      const footnotesFile = zip.file('word/footnotes.xml');
      if (footnotesFile) {
        const fnDoc = new DOMParser().parseFromString(await footnotesFile.async('string'), 'application/xml');
        const fnHtml = [];
        directChildren(fnDoc.documentElement, 'footnote').forEach(fn => {
          if (Number(attr(fn, 'id')) > 0) {
            directChildren(fn, 'p').forEach(p => {
              const rendered = renderParagraphHtml(p, ctx);
              if (rendered && stripPlain(rendered)) fnHtml.push(rendered);
            });
          }
        });
        if (fnHtml.length) htmlParts.push('<hr data-docx-pagebreak="1" />', '<h2 style="font-size:13pt;">Footnotes</h2>', ...fnHtml);
      }

      const rawHtml = htmlParts.join('').trim();
      if (!rawHtml) return null;

      const dominantEntry = Object.entries(ctx.fontHits).sort((a, b) => b[1] - a[1])[0];
      if (dominantEntry && dominantEntry[0]) docBaseFont = dominantEntry[0];
      const baseFontCss = mapCssFont(docBaseFont);

      const hfDetected = await detectHeaderFooterConfig(zip);
      if (hfDetected) {
        try { localStorage.setItem('kaakitham_pdf_pro_hf_v1', JSON.stringify(hfDetected)); } catch (_) {}
      }

      const pageSetupWithFont = Object.assign({}, layout.pageSetup, {
        importedDocx: true,
        pageMarginsPx: layout.pageMarginsPx,
        baseFontCss,
        baseSizePt: docBaseSizePt,
        fontFamily: docBaseFont
      });

      const breakMatches = rawHtml.match(/<hr\s+data-docx-pagebreak=["']1["']\s*\/?>/gi) || [];
      const resultPages = await paginateImportedDocx(rawHtml, fileName, {
        pageSetup: pageSetupWithFont,
        marginsPreset: layout.marginsPreset,
        pageMarginsPx: layout.pageMarginsPx,
        baseFontCss,
        baseSizePt: docBaseSizePt,
        hasSoftPageBreaks: breakMatches.length > 0
      });

      console.info(`[Kaakitham DOCX Importer] OK: ${resultPages.length} pages, font=${docBaseFont}, size=${docBaseSizePt}pt, breaks=${breakMatches.length}`);
      return resultPages;
    } catch (err) {
      console.error('[Kaakitham DOCX Importer] Failed (falling back to Mammoth):', err);
      if (typeof showToast === 'function') {
        showToast('DOCX fidelity parser failed - check F12 Console');
      }
      return null;
    }
  }

  injectFidelityStyles();
  installRenderMarginsWrapper();
  window.extractKaakithamDocxPages = extractDocxPagesWithFidelity;
})();
/* Kaakitham DOCX Layout Polish (ktDocxLayoutPolishV3):
   1. True-center cover page lines (strips manual leading/trailing/line-break tabs & indents)
   2. Expand logo+header text containers to full printable width so header lines don't wrap early
   3. Keep headings like DECLARATION together with their body on the next page */
(function () {
  'use strict';
  if (typeof window === 'undefined' || typeof window.extractKaakithamDocxPages !== 'function') return;
  if (window.extractKaakithamDocxPages.__ktPolishV3Wrapped) return;

  const WS_RE = /[\s\u00A0\u2002\u2003\u2009\t]+/g;
  const LEAD_WS_RE = /^[\s\u00A0\u2002\u2003\u2009\t]+/;
  const TRAIL_WS_RE = /[\s\u00A0\u2002\u2003\u2009\t]+$/;

  function isEmptyBlock(el) {
    if (!el) return true;
    if (el.nodeType === 3) return !el.textContent.replace(WS_RE, '');
    if (el.nodeType !== 1) return true;
    if (el.querySelector && el.querySelector('img, table, hr, svg, canvas')) return false;
    return !el.textContent.replace(WS_RE, '');
  }

  function isWhitespaceTabSpan(node) {
    if (!node || node.nodeType !== 1 || node.tagName !== 'SPAN') return false;
    if (node.querySelector('img, svg, br')) return false;
    const raw = node.textContent || '';
    if (raw.replace(WS_RE, '').length > 0) return false;
    return node.hasAttribute('data-docx-tab') ||
      /tab/i.test(node.className || '') ||
      (node.style && (node.style.display === 'inline-block' || node.style.width || node.style.minWidth)) ||
      /[\t\u00A0\u2002\u2003\u2009]/.test(raw) ||
      raw.length >= 2;
  }

  function cleanBlockTabsAndIndents(el, collapseInternalTabs) {
    if (!el || el.nodeType !== 1) return;
    if (el.style) {
      el.style.textIndent = '0';
      el.style.marginLeft = '0';
      el.style.marginRight = '0';
      el.style.paddingLeft = '0';
      el.style.paddingRight = '0';
      if (el.style.maxWidth && el.style.maxWidth !== 'none') el.style.maxWidth = 'none';
      if (el.style.width && !el.querySelector('img, table')) el.style.width = 'auto';
    }

    /* Strip leading whitespace/tab spans at start of block and right after <br> */
    let trimming = true;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, null);
    let node = walker.nextNode();
    while (node) {
      if (node.nodeType === 1) {
        if (node.tagName === 'BR') {
          trimming = true;
          node = walker.nextNode();
          continue;
        }
        if (node.tagName === 'IMG' || node.tagName === 'SVG') {
          node = walker.nextNode();
          continue;
        }
        if (isWhitespaceTabSpan(node)) {
          const next = walker.nextNode();
          if (trimming) {
            node.remove();
          } else if (collapseInternalTabs) {
            node.replaceWith(document.createTextNode(' '));
          }
          node = next;
          continue;
        }
      } else if (node.nodeType === 3) {
        if (trimming) {
          const cleaned = node.nodeValue.replace(LEAD_WS_RE, '');
          if (cleaned !== node.nodeValue) node.nodeValue = cleaned;
          if (cleaned.length > 0) trimming = false;
        }
        if (collapseInternalTabs && node.nodeValue) {
          node.nodeValue = node.nodeValue.replace(/[\t\u2002\u2003]+|\u00A0{2,}| {2,}/g, ' ');
        }
      }
      node = walker.nextNode();
    }

    /* Strip trailing whitespace/tab spans */
    while (el.lastChild) {
      const last = el.lastChild;
      if (last.nodeType === 3) {
        const cleaned = last.nodeValue.replace(TRAIL_WS_RE, '');
        if (!cleaned) { last.remove(); continue; }
        last.nodeValue = cleaned;
        break;
      }
      if (isWhitespaceTabSpan(last)) {
        last.remove();
        continue;
      }
      break;
    }
  }

  function styleHeaderLogo(img) {
    if (!img || !img.style) return;
    img.style.maxWidth = '155px';
    img.style.width = '150px';
    img.style.height = 'auto';
    img.style.objectFit = 'contain';
  }

  function cleanHeaderTextColumn(container) {
    if (!container) return;
    if (container.style) {
      container.style.width = '100%';
      container.style.maxWidth = 'none';
      container.style.paddingLeft = '10px';
      container.style.paddingRight = '0';
      container.style.marginRight = '0';
      container.style.verticalAlign = 'middle';
    }
    const blocks = container.querySelectorAll('p, div, h1, h2, h3, h4, h5, h6');
    const targets = blocks.length ? Array.from(blocks) : [container];
    targets.forEach(b => {
      if (b.querySelector && b.querySelector('table')) return;
      cleanBlockTabsAndIndents(b, true);
      if (b.style) {
        b.style.lineHeight = '1.25';
        b.style.marginTop = '1px';
        b.style.marginBottom = '2px';
        b.style.whiteSpace = 'normal';
        /* Slightly tighten 14pt+ header text so full institution name stays on 1 line like Word */
        const fs = parseFloat(b.style.fontSize);
        if (fs && fs >= 13.5) b.style.fontSize = `${Math.max(12, fs - 1)}pt`;
      }
      b.querySelectorAll('span, strong, b').forEach(sp => {
        if (!sp.style || !sp.style.fontSize) return;
        const unit = /px$/i.test(sp.style.fontSize) ? 'px' : 'pt';
        const v = parseFloat(sp.style.fontSize);
        if (unit === 'pt' && v >= 13.5) sp.style.fontSize = `${Math.max(12, v - 1)}pt`;
        if (unit === 'px' && v >= 18) sp.style.fontSize = `${Math.max(15.5, v - 1.5)}px`;
      });
    });
  }

  function polishPageHtml(html, pageIndex) {
    if (!html) return html;
    const box = document.createElement('div');
    box.innerHTML = html;
    const children = Array.from(box.children);

    /* A. Clean stray leading/trailing tabs inside explicitly centered paragraphs */
    box.querySelectorAll('p, div, h1, h2, h3, h4, h5, h6').forEach(el => {
      if (!el.style || el.querySelector('table')) return;
      if ((el.style.textAlign || '').toLowerCase() === 'center') {
        cleanBlockTabsAndIndents(el, false);
      }
    });

    /* B. Page 1 cover-page cleanup: true-center every title/metadata line like MS Word */
    if (pageIndex === 0) {
      const nonEmpty = children.filter(el => !isEmptyBlock(el) && el.tagName !== 'TABLE');
      const centeredCount = nonEmpty.filter(el => el.style && (el.style.textAlign || '').toLowerCase() === 'center').length;
      const hasLongBody = nonEmpty.some(el => (el.textContent || '').replace(WS_RE, ' ').trim().length > 260);
      const isCoverPage = nonEmpty.length >= 3 && centeredCount >= 2 && !hasLongBody;

      if (isCoverPage) {
        nonEmpty.forEach(el => {
          if (el.querySelector && el.querySelector('table')) return;
          const text = (el.textContent || '').replace(WS_RE, ' ').trim();
          const align = ((el.style && el.style.textAlign) || '').toLowerCase();
          if (align === 'right' || align === 'justify') return;
          if (text.length > 200) return;
          if (/^(date:|seal|signature|place:)/i.test(text)) return;

          cleanBlockTabsAndIndents(el, true);
          if (el.style) {
            el.style.textAlign = 'center';
            el.style.marginLeft = 'auto';
            el.style.marginRight = 'auto';
          }
        });
      }
    }

    /* C1. Logo + Header inside a 2-column <table> */
    box.querySelectorAll('table').forEach(tbl => {
      const rows = Array.from(tbl.querySelectorAll(':scope > tbody > tr, :scope > tr'));
      if (rows.length > 2) return;
      rows.forEach(tr => {
        const cells = Array.from(tr.children).filter(c => c.tagName === 'TD' || c.tagName === 'TH');
        if (cells.length === 2) {
          const logoImg = cells[0].querySelector('img');
          const rightText = (cells[1].textContent || '').replace(WS_RE, ' ').trim();
          if (logoImg && rightText && rightText.length < 320) {
            tbl.style.width = '100%';
            tbl.style.maxWidth = '100%';
            tbl.style.tableLayout = 'auto';
            cells[0].style.width = '165px';
            cells[0].style.minWidth = '155px';
            cells[0].style.paddingRight = '6px';
            cells[0].style.verticalAlign = 'middle';
            styleHeaderLogo(logoImg);
            cleanHeaderTextColumn(cells[1]);
          }
        }
      });
    });

    /* C2. Logo + Header inside a flex/grid container */
    box.querySelectorAll('div, section, header').forEach(wrap => {
      const st = wrap.style;
      if (!st || !/flex|grid/i.test(st.display || '')) return;
      const kids = Array.from(wrap.children);
      if (kids.length === 2) {
        const logoImg = kids[0].querySelector && kids[0].querySelector('img');
        const rightText = (kids[1].textContent || '').replace(WS_RE, ' ').trim();
        if (logoImg && rightText && rightText.length < 320) {
          wrap.style.width = '100%';
          wrap.style.maxWidth = '100%';
          wrap.style.alignItems = 'center';
          kids[0].style.flex = '0 0 auto';
          kids[1].style.flex = '1 1 auto';
          styleHeaderLogo(logoImg);
          cleanHeaderTextColumn(kids[1]);
        }
      }
    });

    /* C3. Logo + Header using left-floated or anchored <img> */
    for (let i = 0; i < children.length; i++) {
      const el = children[i];
      const floatImg = el.querySelector('img[style*="float:left"], img[style*="float: left"], img[style*="position:absolute"], img[style*="position: absolute"]') ||
        ((el.style && /left/i.test(el.style.float || '')) ? el.querySelector('img') : null);
      if (!floatImg) continue;

      styleHeaderLogo(floatImg);
      floatImg.style.marginRight = '12px';
      cleanBlockTabsAndIndents(el, true);
      if (el.style) { el.style.lineHeight = '1.25'; el.style.marginBottom = '2px'; }

      for (let j = i + 1; j < Math.min(children.length, i + 6); j++) {
        const sib = children[j];
        if (!sib || isEmptyBlock(sib)) break;
        if (sib.style && (sib.style.clear === 'both' || (sib.style.textAlign || '').toLowerCase() === 'center')) break;
        const sibText = (sib.textContent || '').replace(WS_RE, ' ').trim();
        if (sibText.length > 140) break;
        cleanBlockTabsAndIndents(sib, true);
        if (sib.style) { sib.style.lineHeight = '1.25'; sib.style.marginBottom = '2px'; }
      }
    }

    return box.innerHTML;
  }

  function fixOrphanHeadings(resultPages) {
    if (!Array.isArray(resultPages) || resultPages.length < 2) return resultPages;

    for (let i = 0; i < resultPages.length - 1; i++) {
      const cur = resultPages[i];
      const nxt = resultPages[i + 1];
      if (!cur || !nxt || cur.isSlide || nxt.isSlide || !cur.html || !nxt.html) continue;

      const curBox = document.createElement('div');
      curBox.innerHTML = cur.html;
      const nxtBox = document.createElement('div');
      nxtBox.innerHTML = nxt.html;

      while (curBox.lastElementChild && isEmptyBlock(curBox.lastElementChild)) {
        curBox.removeChild(curBox.lastElementChild);
      }

      const lastEl = curBox.lastElementChild;
      const firstNextEl = Array.from(nxtBox.children).find(el => !isEmptyBlock(el));
      if (!lastEl || !firstNextEl) continue;

      const text = (lastEl.textContent || '').replace(WS_RE, ' ').trim();
      const isHeadingTag = /^H[1-6]$/.test(lastEl.tagName);
      const hasKeepNext = lastEl.getAttribute('data-docx-keep-next') === '1' || (lastEl.style && lastEl.style.breakAfter === 'avoid');
      const hasBold = !!(
        (lastEl.style && /bold|[6-9]00/i.test(lastEl.style.fontWeight || '')) ||
        lastEl.querySelector('strong, b, [style*="font-weight:700"], [style*="font-weight: 700"], [style*="font-weight:bold"], [style*="font-weight: bold"]')
      );
      const isShortTitle = text.length >= 3 && text.length <= 75 && !/[.,;:]$/.test(text);
      const isAllCapsHeading = isShortTitle && hasBold && text === text.toUpperCase() && /[A-Z]{4,}/.test(text);
      const isCenteredHeading = isShortTitle && hasBold && lastEl.style && (lastEl.style.textAlign || '').toLowerCase() === 'center';

      const looksLikeMonthYear = /^(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|SEPT|OCT|NOV|DEC)[A-Z]*\s+\d{4}$/i.test(text);
      const nextHasMedia = !!(firstNextEl.querySelector && firstNextEl.querySelector('img, svg'));

      if (!looksLikeMonthYear && !nextHasMedia && (isHeadingTag || hasKeepNext || isAllCapsHeading || isCenteredHeading)) {
        while (nxtBox.firstElementChild && isEmptyBlock(nxtBox.firstElementChild)) {
          nxtBox.removeChild(nxtBox.firstElementChild);
        }
        curBox.removeChild(lastEl);
        while (curBox.lastElementChild && isEmptyBlock(curBox.lastElementChild)) {
          curBox.removeChild(curBox.lastElementChild);
        }
        nxtBox.insertBefore(lastEl, nxtBox.firstChild);
        cur.html = curBox.innerHTML;
        nxt.html = nxtBox.innerHTML;
      }
    }
    return resultPages;
  }

  const origExtract = window.extractKaakithamDocxPages;
  const wrappedExtract = async function () {
    const res = await origExtract.apply(this, arguments);
    if (!Array.isArray(res) || res.length === 0) return res;
    res.forEach((p, idx) => {
      if (p && !p.isSlide && p.html) p.html = polishPageHtml(p.html, idx);
    });
    return fixOrphanHeadings(res);
  };
  wrappedExtract.__ktPolishV3Wrapped = true;
  window.extractKaakithamDocxPages = wrappedExtract;
})();