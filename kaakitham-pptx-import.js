/* Kaakitham High-Fidelity PPTX Importer (OOXML via JSZip + DOMParser)
   Load LAST before </body> so it replaces weaker fallback slide extractors. */
(function () {
  'use strict';

  const MIME_BY_EXT = {
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
    gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp'
  };

  function ln(n) { return n && n.nodeName ? (n.localName || n.nodeName.split(':').pop()) : ''; }
  function kid(el, name) {
    if (!el || !el.childNodes) return null;
    for (let i = 0; i < el.childNodes.length; i++) {
      const c = el.childNodes[i];
      if (c.nodeType === 1 && ln(c) === name) return c;
    }
    return null;
  }
  function kids(el, name) {
    if (!el || !el.childNodes) return [];
    const out = [];
    for (let i = 0; i < el.childNodes.length; i++) {
      const c = el.childNodes[i];
      if (c.nodeType === 1 && (!name || ln(c) === name)) out.push(c);
    }
    return out;
  }
  function desc(el, name) {
    if (!el) return null;
    const all = el.getElementsByTagName('*');
    for (let i = 0; i < all.length; i++) if (ln(all[i]) === name) return all[i];
    return null;
  }
  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function resolveZipPath(baseFile, target) {
    if (!target) return '';
    if (target.startsWith('/')) return target.slice(1);
    const parts = baseFile.split('/').slice(0, -1);
    target.split('/').forEach(seg => {
      if (seg === '..') parts.pop();
      else if (seg && seg !== '.') parts.push(seg);
    });
    return parts.join('/');
  }
  function adjustHex(hex, mods) {
    let r = parseInt(hex.slice(1, 3), 16) / 255;
    let g = parseInt(hex.slice(3, 5), 16) / 255;
    let b = parseInt(hex.slice(5, 7), 16) / 255;
    if (mods.tint !== null) {
      r += (1 - r) * (1 - mods.tint);
      g += (1 - g) * (1 - mods.tint);
      b += (1 - b) * (1 - mods.tint);
    }
    if (mods.shade !== null) { r *= mods.shade; g *= mods.shade; b *= mods.shade; }
    if (mods.lumMod !== null || mods.lumOff !== null) {
      const max = Math.max(r, g, b), min = Math.min(r, g, b);
      let h = 0, s = 0, l = (max + min) / 2;
      if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
        h /= 6;
      }
      if (mods.lumMod !== null) l *= mods.lumMod;
      if (mods.lumOff !== null) l += mods.lumOff;
      l = Math.max(0, Math.min(1, l));
      const hue2rgb = (p, q, t) => {
        if (t < 0) t += 1; if (t > 1) t -= 1;
        if (t < 1 / 6) return p + (q - p) * 6 * t;
        if (t < 1 / 2) return q;
        if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
        return p;
      };
      if (s === 0) { r = g = b = l; }
      else {
        const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
        const p = 2 * l - q;
        r = hue2rgb(p, q, h + 1 / 3); g = hue2rgb(p, q, h); b = hue2rgb(p, q, h - 1 / 3);
      }
    }
    const byte = v => Math.max(0, Math.min(255, Math.round(v * 255))).toString(16).padStart(2, '0');
    const outHex = `#${byte(r)}${byte(g)}${byte(b)}`;
    return mods.alpha !== null && mods.alpha < 1
      ? `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${+mods.alpha.toFixed(2)})`
      : outHex;
  }

  function resolveColor(parent, themeColors, clrMap) {
    if (!parent) return '';
    const srgb = kid(parent, 'srgbClr');
    const scheme = kid(parent, 'schemeClr');
    const sys = kid(parent, 'sysClr');
    const prst = kid(parent, 'prstClr');
    const node = srgb || scheme || sys || prst;
    if (!node) return '';
    let base = '';
    if (srgb) base = '#' + (srgb.getAttribute('val') || '000000');
    else if (sys) base = '#' + (sys.getAttribute('lastClr') || '000000');
    else if (prst) {
      const map = { black: '#000000', white: '#ffffff', red: '#ff0000', blue: '#0000ff', green: '#008000', yellow: '#ffff00', gray: '#808080' };
      base = map[String(prst.getAttribute('val') || '').toLowerCase()] || '';
    } else if (scheme) {
      const rawKey = String(scheme.getAttribute('val') || '');
      const mapped = (clrMap && clrMap[rawKey]) || rawKey;
      base = themeColors[mapped] || themeColors[rawKey] || '';
    }
    if (!/^#[0-9a-f]{6}$/i.test(base)) return '';
    const valOf = name => {
      const c = kid(node, name);
      return c ? (Number(c.getAttribute('val')) / 100000) : null;
    };
    return adjustHex(base, {
      lumMod: valOf('lumMod'), lumOff: valOf('lumOff'),
      tint: valOf('tint'), shade: valOf('shade'), alpha: valOf('alpha')
    });
  }

  function parseTheme(xmlStr) {
    const fonts = { major: 'Calibri', minor: 'Calibri' };
    const colors = {
      dk1: '#0f172a', lt1: '#ffffff', dk2: '#1f497d', lt2: '#eeece1',
      tx1: '#0f172a', bg1: '#ffffff', tx2: '#1f497d', bg2: '#eeece1',
      accent1: '#4f81bd', accent2: '#c0504d', accent3: '#9bbb59',
      accent4: '#8064a2', accent5: '#4bacc6', accent6: '#f79646',
      hlink: '#0563c1', folHlink: '#954f72'
    };
    if (!xmlStr) return { fonts, colors };
    try {
      const doc = new DOMParser().parseFromString(xmlStr, 'application/xml');
      const mj = desc(doc, 'majorFont'), mn = desc(doc, 'minorFont');
      if (mj && kid(mj, 'latin')) fonts.major = kid(mj, 'latin').getAttribute('typeface') || fonts.major;
      if (mn && kid(mn, 'latin')) fonts.minor = kid(mn, 'latin').getAttribute('typeface') || fonts.minor;
      const cs = desc(doc, 'clrScheme');
      if (cs) {
        kids(cs).forEach(el => {
          const k = ln(el);
          const s = kid(el, 'srgbClr'), sy = kid(el, 'sysClr');
          const v = s ? s.getAttribute('val') : (sy ? sy.getAttribute('lastClr') : '');
          if (v && /^[0-9a-f]{6}$/i.test(v)) {
            colors[k] = '#' + v;
            if (k === 'dk1') colors.tx1 = '#' + v;
            if (k === 'lt1') colors.bg1 = '#' + v;
            if (k === 'dk2') colors.tx2 = '#' + v;
            if (k === 'lt2') colors.bg2 = '#' + v;
          }
        });
      }
    } catch (_) {}
    return { fonts, colors };
  }

  async function readRels(zip, partPath) {
    const segs = partPath.split('/');
    const fileName = segs.pop();
    const relsPath = [...segs, '_rels', fileName + '.rels'].join('/');
    const map = {};
    const f = zip.file(relsPath);
    if (!f) return map;
    const doc = new DOMParser().parseFromString(await f.async('string'), 'application/xml');
    Array.from(doc.getElementsByTagName('*')).forEach(el => {
      if (ln(el) !== 'Relationship') return;
      const id = el.getAttribute('Id'), target = el.getAttribute('Target'), type = el.getAttribute('Type') || '';
      const external = /^external$/i.test(String(el.getAttribute('TargetMode') || '').trim());
      if (id && target) map[id] = { target: external ? target : resolveZipPath(partPath, target), type, external };
    });
    return map;
  }

  async function getMediaUrl(zip, cache, path) {
    if (!path) return '';
    if (cache[path]) return cache[path];
    const zf = zip.file(path);
    if (!zf) return '';
    const ext = path.split('.').pop().toLowerCase();
    const url = `data:${MIME_BY_EXT[ext] || 'image/png'};base64,${await zf.async('base64')}`;
    cache[path] = url;
    return url;
  }

  function resolveFontName(typeface, fonts) {
    if (!typeface) return '';
    if (typeface === '+mj-lt' || typeface === '+mj-ea') return fonts.major;
    if (typeface === '+mn-lt' || typeface === '+mn-ea') return fonts.minor;
    return typeface;
  }

  function getBoxFromXfrm(xfrm, scaleX, scaleY, tf) {
    if (!xfrm) return null;
    const off = kid(xfrm, 'off'), ext = kid(xfrm, 'ext');
    if (!off || !ext) return null;
    let x = Number(off.getAttribute('x')) || 0;
    let y = Number(off.getAttribute('y')) || 0;
    let cx = Number(ext.getAttribute('cx')) || 0;
    let cy = Number(ext.getAttribute('cy')) || 0;
    if (tf) {
      x = tf.offX + (x - tf.chOffX) * tf.sx;
      y = tf.offY + (y - tf.chOffY) * tf.sy;
      cx *= tf.sx;
      cy *= tf.sy;
    }
    const rotRaw = Number(xfrm.getAttribute('rot')) || 0;
    return {
      left: x * scaleX, top: y * scaleY,
      width: Math.max(2, cx * scaleX), height: Math.max(2, cy * scaleY),
      rot: rotRaw ? +(rotRaw / 60000).toFixed(1) : 0
    };
  }

  function readFillCss(container, themeColors, clrMap, rels, mediaUrlSync) {
    if (!container) return '';
    if (kid(container, 'noFill')) return 'transparent';
    const solid = kid(container, 'solidFill');
    if (solid) return resolveColor(solid, themeColors, clrMap);
    const grad = kid(container, 'gradFill');
    if (grad) {
      const gsLst = kid(grad, 'gsLst');
      const stops = gsLst ? kids(gsLst, 'gs').map(g => {
        const pos = Math.round((Number(g.getAttribute('pos')) || 0) / 1000);
        const col = resolveColor(g, themeColors, clrMap);
        return col ? `${col} ${pos}%` : '';
      }).filter(Boolean) : [];
      if (stops.length >= 2) {
        const lin = kid(grad, 'lin');
        const ang = lin ? Math.round((Number(lin.getAttribute('ang')) || 0) / 60000) + 90 : 135;
        return `linear-gradient(${ang}deg, ${stops.join(', ')})`;
      }
    }
    const blipFill = kid(container, 'blipFill');
    if (blipFill && rels && mediaUrlSync) {
      const blip = kid(blipFill, 'blip');
      const rid = blip ? (blip.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed') || blip.getAttribute('r:embed') || blip.getAttribute('embed') || '') : '';
      if (rid && rels[rid] && !rels[rid].external) {
        const u = mediaUrlSync(rels[rid].target);
        if (u) return `url('${u}') center/cover no-repeat`;
      }
    }
    return '';
  }

  function extractPlaceholders(doc) {
    const phMap = {};
    const tree = desc(doc, 'spTree');
    if (!tree) return phMap;
    kids(tree, 'sp').forEach(sp => {
      const ph = desc(sp, 'ph');
      if (!ph) return;
      const type = String(ph.getAttribute('type') || 'body').toLowerCase();
      const idx = String(ph.getAttribute('idx') || '');
      const spPr = kid(sp, 'spPr');
      const txBody = kid(sp, 'txBody');
      const entry = {
        xfrm: spPr ? kid(spPr, 'xfrm') : null,
        bodyPr: txBody ? kid(txBody, 'bodyPr') : null,
        lstStyle: txBody ? kid(txBody, 'lstStyle') : null
      };
      if (idx) phMap[`${type}_${idx}`] = entry;
      if (!phMap[type]) phMap[type] = entry;
    });
    return phMap;
  }

  async function renderTxBody(txBody, phFallback, ctx) {
    if (!txBody) return '';
    const bodyPr = kid(txBody, 'bodyPr') || (phFallback && phFallback.bodyPr);
    const anchor = bodyPr ? String(bodyPr.getAttribute('anchor') || 't').toLowerCase() : 't';
    const vAlign = anchor === 'ctr' ? 'center' : (anchor === 'b' ? 'flex-end' : 'flex-start');
    const emuPad = (attrName, defPx) => {
      if (!bodyPr || bodyPr.getAttribute(attrName) === null) return defPx;
      return Math.max(0, Math.round((Number(bodyPr.getAttribute(attrName)) || 0) * ctx.scaleX));
    };
    const pL = emuPad('lIns', 6), pR = emuPad('rIns', 6), pT = emuPad('tIns', 3), pB = emuPad('bIns', 3);

    const pNodes = kids(txBody, 'p');
    const pHtml = pNodes.map(p => {
      const pPr = kid(p, 'pPr');
      const lvl = Number((pPr && pPr.getAttribute('lvl')) || 0);
      const algn = pPr ? String(pPr.getAttribute('algn') || '').toLowerCase() : '';
      const alignCss = algn === 'ctr' ? 'center' : algn === 'r' ? 'right' : algn === 'just' ? 'justify' : 'left';
      const hasBuNone = !!(pPr && kid(pPr, 'buNone'));
      const buChar = pPr && kid(pPr, 'buChar') ? (kid(pPr, 'buChar').getAttribute('char') || '•') : '';
      const buAuto = !!(pPr && kid(pPr, 'buAutoNum'));
      const bulletPrefix = !hasBuNone && (buChar || buAuto) ? `<span style="margin-right:6px;">${esc(buChar || '•')}</span>` : '';
      const indentPx = lvl > 0 ? lvl * 18 : 0;

      const runs = [];
      kids(p).forEach(ch => {
        const name = ln(ch);
        if (name === 'br') { runs.push('<br />'); return; }
        if (name !== 'r' && name !== 'fld') return;
        const tNode = kid(ch, 't');
        const txt = tNode ? (tNode.textContent || '') : '';
        if (!txt) return;
        const rPr = kid(ch, 'rPr');
        const styles = [];
        const szRaw = rPr && Number(rPr.getAttribute('sz'));
        const fontPt = szRaw > 0 ? +(szRaw / 100).toFixed(1) : (ctx.defaultFontPt || 16);
        styles.push(`font-size:${+(fontPt * (ctx.slideW / 960)).toFixed(1)}pt`);
        const bold = rPr && (rPr.getAttribute('b') === '1' || rPr.getAttribute('b') === 'true');
        const italic = rPr && (rPr.getAttribute('i') === '1' || rPr.getAttribute('i') === 'true');
        const u = rPr && rPr.getAttribute('u') && rPr.getAttribute('u') !== 'none';
        const strike = rPr && rPr.getAttribute('strike') && rPr.getAttribute('strike') !== 'noStrike';
        if (bold) styles.push('font-weight:700');
        if (italic) styles.push('font-style:italic');
        if (u) styles.push('text-decoration:underline');
        if (strike) styles.push('text-decoration:line-through');
        const latin = rPr ? kid(rPr, 'latin') : null;
        const rawFf = resolveFontName(latin ? latin.getAttribute('typeface') : '', ctx.fonts) || ctx.fonts.minor;
        const ff = String(rawFf || '').replace(/['"<>;&\\]/g, '').trim();
        if (ff) styles.push(`font-family:'${esc(ff)}', sans-serif`);
        const col = rPr && kid(rPr, 'solidFill') ? resolveColor(kid(rPr, 'solidFill'), ctx.colors, ctx.clrMap) : '';
        styles.push(`color:${col || ctx.defaultTextColor || '#0f172a'}`);
        runs.push(`<span style="${styles.join(';')}">${esc(txt)}</span>`);
      });

      const inner = runs.length ? (bulletPrefix + runs.join('')) : '&nbsp;';
      return `<p style="margin:0 0 3px 0;text-align:${alignCss};padding-left:${indentPx}px;line-height:1.18;">${inner}</p>`;
    }).join('');

    return `<div style="width:100%;height:100%;display:flex;flex-direction:column;justify-content:${vAlign};padding:${pT}px ${pR}px ${pB}px ${pL}px;box-sizing:border-box;overflow:hidden;">${pHtml}</div>`;
  }

  async function renderTableNode(tbl, box, ctx) {
    const trNodes = kids(tbl, 'tr');
    const tblGrid = kid(tbl, 'tblGrid');
    const gCols = tblGrid ? kids(tblGrid, 'gridCol').map(g => Number(g.getAttribute('w')) || 0) : [];
    const total = gCols.reduce((a, b) => a + b, 0);
    const colgroup = gCols.length && total > 0
      ? `<colgroup>${gCols.map(w => `<col style="width:${+((w / total) * 100).toFixed(2)}%" />`).join('')}</colgroup>`
      : '';
    const rowsHtml = [];
    for (const tr of trNodes) {
      const cellsHtml = [];
      for (const tc of kids(tr, 'tc')) {
        const tcPr = kid(tc, 'tcPr');
        const fill = readFillCss(tcPr, ctx.colors, ctx.clrMap);
        const gs = Number(tc.getAttribute('gridSpan')) || 1;
        const rs = Number(tc.getAttribute('rowSpan')) || 1;
        const tx = await renderTxBody(kid(tc, 'txBody'), null, Object.assign({}, ctx, { defaultFontPt: 12 }));
        const span = (gs > 1 ? ` colspan="${gs}"` : '') + (rs > 1 ? ` rowspan="${rs}"` : '');
        cellsHtml.push(`<td${span} style="border:1px solid rgba(15,23,42,0.22);padding:2px 4px;${fill ? `background:${fill};` : ''}vertical-align:middle;">${tx}</td>`);
      }
      rowsHtml.push(`<tr>${cellsHtml.join('')}</tr>`);
    }
    return `<div style="position:absolute;left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px;overflow:hidden;">`
      + `<table style="width:100%;height:100%;border-collapse:collapse;table-layout:fixed;margin:0;">${colgroup}<tbody>${rowsHtml.join('')}</tbody></table></div>`;
  }

  async function renderShapeTree(spTree, ctx, tf, skipPlaceholders) {
    if (!spTree) return [];
    const out = [];
    for (const node of kids(spTree)) {
      const name = ln(node);
      if (name === 'grpSp') {
        const grpPr = kid(node, 'grpSpPr');
        const xfrm = grpPr ? kid(grpPr, 'xfrm') : null;
        let childTf = tf;
        if (xfrm) {
          const off = kid(xfrm, 'off'), ext = kid(xfrm, 'ext'), chOff = kid(xfrm, 'chOff'), chExt = kid(xfrm, 'chExt');
          if (off && ext && chOff && chExt) {
            const ox = Number(off.getAttribute('x')) || 0, oy = Number(off.getAttribute('y')) || 0;
            const ex = Number(ext.getAttribute('cx')) || 1, ey = Number(ext.getAttribute('cy')) || 1;
            const cx = Number(chOff.getAttribute('x')) || 0, cy = Number(chOff.getAttribute('y')) || 0;
            const cex = Number(chExt.getAttribute('cx')) || ex, cey = Number(chExt.getAttribute('cy')) || ey;
            childTf = {
              offX: tf ? tf.offX + (ox - tf.chOffX) * tf.sx : ox,
              offY: tf ? tf.offY + (oy - tf.chOffY) * tf.sy : oy,
              chOffX: cx, chOffY: cy,
              sx: (tf ? tf.sx : 1) * (ex / cex),
              sy: (tf ? tf.sy : 1) * (ey / cey)
            };
          }
        }
        out.push(...await renderShapeTree(node, ctx, childTf, skipPlaceholders));
        continue;
      }

      if (name === 'pic') {
        const spPr = kid(node, 'spPr');
        const xfrm = spPr ? kid(spPr, 'xfrm') : null;
        const box = getBoxFromXfrm(xfrm, ctx.scaleX, ctx.scaleY, tf);
        const blip = desc(node, 'blip');
        const rid = blip ? (blip.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed') || blip.getAttribute('r:embed') || blip.getAttribute('embed') || '') : '';
        const rel = rid && ctx.rels[rid];
        const imgUrl = (rel && !rel.external) ? await getMediaUrl(ctx.zip, ctx.mediaCache, rel.target) : '';
        if (box && imgUrl) {
          const rotCss = box.rot ? `transform:rotate(${box.rot}deg);` : '';
          out.push(`<img src="${imgUrl}" alt="" style="position:absolute;left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px;object-fit:fill;${rotCss}" />`);
        }
        continue;
      }

      if (name === 'graphicFrame') {
        const tbl = desc(node, 'tbl');
        const xfrm = kid(node, 'xfrm');
        const box = getBoxFromXfrm(xfrm, ctx.scaleX, ctx.scaleY, tf);
        if (tbl && box) out.push(await renderTableNode(tbl, box, ctx));
        continue;
      }

      if (name === 'sp') {
        const ph = desc(node, 'ph');
        if (skipPlaceholders && ph) continue;
        const phType = ph ? String(ph.getAttribute('type') || 'body').toLowerCase() : '';
        const phIdx = ph ? String(ph.getAttribute('idx') || '') : '';
        const phFallback = ph ? (ctx.layoutPh[`${phType}_${phIdx}`] || ctx.layoutPh[phType] || ctx.masterPh[`${phType}_${phIdx}`] || ctx.masterPh[phType] || null) : null;

        const spPr = kid(node, 'spPr');
        const xfrm = (spPr && kid(spPr, 'xfrm')) || (phFallback && phFallback.xfrm) || null;
        const box = getBoxFromXfrm(xfrm, ctx.scaleX, ctx.scaleY, tf);
        if (!box) continue;

        const bgCss = readFillCss(spPr, ctx.colors, ctx.clrMap, ctx.rels, p => ctx.mediaCache[p] || '');
        const lnEl = spPr ? kid(spPr, 'ln') : null;
        const lnNoFill = lnEl && kid(lnEl, 'noFill');
        const lnCol = lnEl && !lnNoFill ? resolveColor(kid(lnEl, 'solidFill'), ctx.colors, ctx.clrMap) : '';
        const lnW = lnEl && lnEl.getAttribute('w') ? Math.max(1, +(Number(lnEl.getAttribute('w')) / 12700 * (96 / 72)).toFixed(1)) : 1;
        const prstGeom = spPr && kid(spPr, 'prstGeom') ? String(kid(spPr, 'prstGeom').getAttribute('prst') || '') : '';
        const radius = prstGeom === 'ellipse' ? '50%' : (prstGeom === 'roundRect' ? '10px' : '0');

        const isTitle = phType === 'title' || phType === 'ctrtitle';
        const txHtml = await renderTxBody(kid(node, 'txBody'), phFallback, Object.assign({}, ctx, {
          defaultFontPt: isTitle ? 32 : 18
        }));

        const styles = [
          'position:absolute', `left:${box.left}px`, `top:${box.top}px`,
          `width:${box.width}px`, `height:${box.height}px`, 'box-sizing:border-box'
        ];
        if (bgCss && bgCss !== 'transparent') styles.push(`background:${bgCss}`);
        if (lnCol) styles.push(`border:${lnW}px solid ${lnCol}`);
        if (radius !== '0') styles.push(`border-radius:${radius}`);
        if (box.rot) styles.push(`transform:rotate(${box.rot}deg)`);
        out.push(`<div style="${styles.join(';')}">${txHtml}</div>`);
      }
    }
    return out;
  }

  let importMediaSeq = 0;
  let lastImportMediaScope = '';

  async function extractPptxSlidesWithFidelity(arrayBuffer, fileName) {
    if (typeof JSZip === 'undefined' || !arrayBuffer) return null;
    if (window.KaakithamPptxFix && typeof window.KaakithamPptxFix.importPptxFixed === 'function') {
      try {
        const nextMediaScope = `pptx-import-${++importMediaSeq}`;
        const tmpHost = document.createElement('div');
        tmpHost.style.cssText = 'position:fixed;left:-99999px;top:0;width:960px;visibility:hidden;pointer-events:none;';
        document.body.appendChild(tmpHost);
        let res;
        try {
          res = await window.KaakithamPptxFix.importPptxFixed(arrayBuffer, tmpHost, { mediaScope: nextMediaScope });
        } finally {
          if (res && typeof res.disconnect === 'function') {
            try { res.disconnect(); } catch (_) {}
          }
          tmpHost.remove();
        }
        const stages = res ? Array.from(tmpHost.querySelectorAll('.kkt-slide-stage')) : [];
        if (stages.length) {
          if (lastImportMediaScope && window.KaakithamCore && window.KaakithamCore.media && typeof window.KaakithamCore.media.revokeScope === 'function') {
            window.KaakithamCore.media.revokeScope(lastImportMediaScope);
          }
          lastImportMediaScope = nextMediaScope;
          const zip = await JSZip.loadAsync(arrayBuffer);
          const presFile = zip.file('ppt/presentation.xml');
          let notesList = [];
          if (presFile) {
            try {
              const presDoc = new DOMParser().parseFromString(await presFile.async('string'), 'application/xml');
              const presRels = await readRels(zip, 'ppt/presentation.xml');
              const sldIdLst = desc(presDoc, 'sldIdLst');
              const sPaths = sldIdLst ? kids(sldIdLst, 'sldId').map(el => {
                const rid = el.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || el.getAttribute('r:id') || '';
                const rel = rid ? presRels[rid] : null;
                return (rel && !rel.external && (!rel.type || /\/slide$/i.test(rel.type))) ? rel.target : '';
              }).filter(Boolean) : [];
              for (const spPath of sPaths) {
                const sRels = await readRels(zip, spPath);
                const notesRel = Object.values(sRels).find(r => r.type.includes('notesSlide'));
                let n = '';
                if (notesRel && !notesRel.external && zip.file(notesRel.target)) {
                  const nDoc = new DOMParser().parseFromString(await zip.file(notesRel.target).async('string'), 'application/xml');
                  n = Array.from(nDoc.getElementsByTagName('*')).filter(nd => ln(nd) === 't').map(nd => nd.textContent || '').join(' ').trim();
                }
                notesList.push(n);
              }
            } catch (_) {}
          }
          window.__ktNeedsPptxAutoFit = true;
          const natW = res.slideW || 960;
          const natH = res.slideH || 540;
          const targetW = 960;
          const targetH = 540;
          const scale = Math.min(targetW / natW, targetH / natH);
          const offX = Math.max(0, Math.round((targetW - natW * scale) / 2));
          const offY = Math.max(0, Math.round((targetH - natH * scale) / 2));
          return stages.map((stage, i) => ({
            html: `<div class="kt-pptx-stage" style="position:relative;left:${offX}px;top:${offY}px;width:${natW}px;height:${natH}px;transform:scale(${scale.toFixed(6)});transform-origin:top left;overflow:hidden;">${stage.innerHTML || `<p style="padding:36px;">Slide ${i + 1}</p>`}</div>`,
            isSlide: true,
            importedPptx: true,
            slideBg: stage.style.background || '#ffffff',
            slideSize: { width: targetW, height: targetH },
            theme: 'clean',
            drawing: null,
            boxes: [],
            notes: notesList[i] || ''
          }));
        }
      } catch (err) {
        if (/Invalid PPTX/i.test(err && err.message ? err.message : '')) throw err;
        console.warn('[Kaakitham PPTX Importer] KaakithamPptxFix failed, using fallback:', err);
      }
    }
    try {
      const zip = await JSZip.loadAsync(arrayBuffer);
      const presFile = zip.file('ppt/presentation.xml');
      if (!presFile) throw new Error('Invalid PPTX package: missing ppt/presentation.xml');

      const presDoc = new DOMParser().parseFromString(await presFile.async('string'), 'application/xml');
      if (presDoc.getElementsByTagName('parsererror').length > 0) {
        throw new Error('Invalid PPTX package: malformed ppt/presentation.xml');
      }
      const sldSz = desc(presDoc, 'sldSz');
      const cx = sldSz ? (Number(sldSz.getAttribute('cx')) || 12192000) : 12192000;
      const cy = sldSz ? (Number(sldSz.getAttribute('cy')) || 6858000) : 6858000;
      const slideW = 960;
      const slideH = Math.round((slideW * cy) / cx);
      const scaleX = slideW / cx;
      const scaleY = slideH / cy;

      const presRels = await readRels(zip, 'ppt/presentation.xml');
      const sldIdLst = desc(presDoc, 'sldIdLst');
      const sldIdNodes = sldIdLst ? kids(sldIdLst, 'sldId') : [];
      if (!sldIdNodes.length) {
        throw new Error('Invalid PPTX presentation.xml: no <p:sldId> entries found');
      }
      const slidePaths = sldIdNodes.map((el, idx) => {
        const rid = el.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || el.getAttribute('r:id') || '';
        if (!rid) throw new Error(`Invalid PPTX presentation.xml: slide ${idx + 1} missing r:id`);
        const rel = presRels[rid];
        if (!rel || rel.external || (rel.type && !/\/slide$/i.test(rel.type))) {
          throw new Error(`Invalid PPTX slide relationship for r:id="${rid}"`);
        }
        if (!zip.file(rel.target)) {
          throw new Error(`Invalid PPTX package: missing slide XML "${rel.target}"`);
        }
        return rel.target;
      });

      const themeFile = zip.file('ppt/theme/theme1.xml');
      const { fonts, colors } = parseTheme(themeFile ? await themeFile.async('string') : '');
      const mediaCache = {};

      // Preload media URLs so background blipFills resolve synchronously
      for (const path of Object.keys(zip.files).filter(k => /^ppt\/media\//i.test(k) && !zip.files[k].dir)) {
        await getMediaUrl(zip, mediaCache, path);
      }

      const slides = [];
      for (let i = 0; i < slidePaths.length; i++) {
        const spPath = slidePaths[i];
        const sFile = zip.file(spPath);
        if (!sFile) continue;
        const sDoc = new DOMParser().parseFromString(await sFile.async('string'), 'application/xml');
        const sRels = await readRels(zip, spPath);

        const layoutRel = Object.values(sRels).find(r => r.type.includes('slideLayout'));
        let layoutDoc = null, layoutRels = {}, masterDoc = null, masterRels = {};
        if (layoutRel && zip.file(layoutRel.target)) {
          layoutDoc = new DOMParser().parseFromString(await zip.file(layoutRel.target).async('string'), 'application/xml');
          layoutRels = await readRels(zip, layoutRel.target);
          const masterRel = Object.values(layoutRels).find(r => r.type.includes('slideMaster'));
          if (masterRel && zip.file(masterRel.target)) {
            masterDoc = new DOMParser().parseFromString(await zip.file(masterRel.target).async('string'), 'application/xml');
            masterRels = await readRels(zip, masterRel.target);
          }
        }

        const clrMap = {};
        const cmNode = (masterDoc && desc(masterDoc, 'clrMap')) || null;
        if (cmNode) Array.from(cmNode.attributes).forEach(a => { clrMap[a.name] = a.value; });
        const ovrNode = desc(sDoc, 'overrideClrMapping');
        if (ovrNode) Array.from(ovrNode.attributes).forEach(a => { clrMap[a.name] = a.value; });

        const resolveBg = (doc, rels) => {
          const bgPr = doc && desc(doc, 'bgPr');
          return bgPr ? readFillCss(bgPr, colors, clrMap, rels, p => mediaCache[p] || '') : '';
        };
        const slideBg = resolveBg(sDoc, sRels) || resolveBg(layoutDoc, layoutRels) || resolveBg(masterDoc, masterRels) || '#ffffff';

        const layoutPh = layoutDoc ? extractPlaceholders(layoutDoc) : {};
        const masterPh = masterDoc ? extractPlaceholders(masterDoc) : {};
        const baseCtx = { zip, fonts, colors, clrMap, mediaCache, slideW, slideH, scaleX, scaleY, layoutPh, masterPh };

        const layers = [];
        const showMaster = sDoc.documentElement.getAttribute('showMasterSp') !== '0';
        if (showMaster && masterDoc) layers.push(...await renderShapeTree(desc(masterDoc, 'spTree'), Object.assign({}, baseCtx, { rels: masterRels }), null, true));
        if (layoutDoc) layers.push(...await renderShapeTree(desc(layoutDoc, 'spTree'), Object.assign({}, baseCtx, { rels: layoutRels }), null, true));
        layers.push(...await renderShapeTree(desc(sDoc, 'spTree'), Object.assign({}, baseCtx, { rels: sRels }), null, false));

        // Speaker notes
        let notes = '';
        const notesRel = Object.values(sRels).find(r => r.type.includes('notesSlide'));
        if (notesRel && zip.file(notesRel.target)) {
          const nDoc = new DOMParser().parseFromString(await zip.file(notesRel.target).async('string'), 'application/xml');
          notes = Array.from(nDoc.getElementsByTagName('*')).filter(n => ln(n) === 't').map(n => n.textContent || '').join(' ').trim();
        }

        slides.push({
          html: layers.join('') || `<p style="padding:36px;">Slide ${i + 1}</p>`,
          isSlide: true,
          importedPptx: true,
          slideBg,
          slideSize: { width: slideW, height: slideH },
          theme: 'clean',
          drawing: null,
          boxes: [],
          notes
        });
      }
      return slides.length ? slides : null;
    } catch (err) {
      if (/Invalid PPTX/i.test(err && err.message ? err.message : '')) throw err;
      console.warn('[Kaakitham PPTX Importer] Falling back:', err);
      return null;
    }
  }

  window.extractKaakithamPptxSlides = extractPptxSlidesWithFidelity;
})();

/* Auto-apply imported PPTX slide CSS, background, and exact dimensions */
(function () {
  if (typeof document !== 'undefined' && !document.getElementById('ktPptxImportFidelityStyles')) {
    const s = document.createElement('style');
    s.id = 'ktPptxImportFidelityStyles';
    s.textContent = [
      '.doc-page.ppt-slide.kt-imported-pptx,.doc-page.ppt-slide.kt-pptx-imported{padding:0!important;display:block!important;overflow:hidden!important;}',
      '.doc-page.ppt-slide.kt-imported-pptx .page-editable,.doc-page.ppt-slide.kt-pptx-imported .page-editable{position:relative!important;width:100%!important;height:100%!important;min-height:100%!important;padding:0!important;margin:0!important;line-height:1.2!important;}',
      '.doc-page.ppt-slide.kt-imported-pptx .page-editable p,.doc-page.ppt-slide.kt-pptx-imported .page-editable p{margin:0;}',
      '.doc-page.ppt-slide.kt-imported-pptx .page-editable img,.doc-page.ppt-slide.kt-pptx-imported .page-editable img{max-width:none;max-height:none;}'
    ].join('');
    document.head.appendChild(s);
  }
  if (typeof window.renderPages === 'function' && !window.renderPages.__ktPptxWrapped) {
    const orig = window.renderPages;
    const wrapped = function () {
      const r = orig.apply(this, arguments);
      try {
        const list = typeof pages !== 'undefined' && Array.isArray(pages) ? pages : (Array.isArray(window.pages) ? window.pages : []);
        let hasImported = false;
        document.querySelectorAll('#pagesWrapper .doc-page').forEach((card, idx) => {
          const p = list[idx];
          if (p && p.isSlide && p.importedPptx) {
            hasImported = true;
            card.classList.add('kt-imported-pptx', 'kt-pptx-imported');
            card.style.padding = '0';
            card.style.display = 'block';
            card.style.overflow = 'hidden';
            const ed = card.querySelector('.page-editable');
            if (ed) {
              ed.style.padding = '0';
              ed.style.margin = '0';
            }
            if (p.slideBg) card.style.background = p.slideBg;
            if (p.slideSize && p.slideSize.width && p.slideSize.height) {
              card.style.width = `${p.slideSize.width}px`;
              card.style.height = `${p.slideSize.height}px`;
              card.style.minHeight = `${p.slideSize.height}px`;
            }
          }
        });
        if (hasImported && window.__ktNeedsPptxAutoFit && typeof window.fitZoomToStage === 'function') {
          window.__ktNeedsPptxAutoFit = false;
          requestAnimationFrame(() => { try { window.fitZoomToStage(); } catch (_) {} });
        }
      } catch (_) {}
      return r;
    };
    wrapped.__ktPptxWrapped = true;
    window.renderPages = wrapped;
  }
})();