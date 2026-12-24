/* Kaakitham Word (.docx) Exporter via docx@8.5.0
   Load AFTER kaakitham-pptx-export.js, before </body>:
   <script src="kaakitham-docx-export.js"></script> */
(function () {
  'use strict';

  const DOCX_CDN_URL = 'https://unpkg.com/docx@8.5.0/build/index.umd.js';
  const DEFAULT_FONT = 'Calibri';
  const CODE_FONT = 'Courier New';
  const WORD_STYLE_PRESET_MAP = {
    'clean-report': { font: 'Calibri', h1Color: '312E81', h2Color: '4338CA', justifyParagraphs: false },
    'classic-letter': { font: 'Times New Roman', h1Color: '0F172A', h2Color: '1E293B', justifyParagraphs: false },
    'academic-ieee': { font: 'Times New Roman', h1Color: '0F172A', h2Color: '1E293B', justifyParagraphs: true },
    'executive-memo': { font: 'Segoe UI', h1Color: '0F766E', h2Color: '0F766E', justifyParagraphs: false }
  };

  function getActiveWordStylePreset(page) {
    let key = '';
    try {
      key = (page && page.pageSetup && page.pageSetup.stylePreset)
        || (typeof document !== 'undefined' && document.body && document.body.getAttribute('data-word-style-preset'))
        || 'clean-report';
    } catch (_) {
      key = 'clean-report';
    }
    const base = WORD_STYLE_PRESET_MAP[key] || WORD_STYLE_PRESET_MAP['clean-report'];
    let docFont = '';
    try {
      docFont = (page && page.pageSetup && (page.pageSetup.fontFamily || page.pageSetup.baseFontCss))
        || (typeof document !== 'undefined' && document.body && document.body.getAttribute('data-word-doc-font'))
        || '';
    } catch (_) {
      docFont = '';
    }
    const cleanDocFont = docFont && docFont !== 'auto'
      ? docFont.split(',')[0].replace(/["']/g, '').trim()
      : '';
    return cleanDocFont ? Object.assign({}, base, { font: cleanDocFont }) : base;
  }

  function extractElementFont(el) {
    if (!el || el.nodeType !== 1) return null;
    if (el.style && el.style.fontFamily) {
      const clean = el.style.fontFamily.replace(/["']/g, '').split(',')[0].trim();
      if (clean) return clean;
    }
    if (el.tagName && el.tagName.toUpperCase() === 'FONT' && el.getAttribute('face')) {
      const face = el.getAttribute('face').replace(/["']/g, '').split(',')[0].trim();
      if (face) return face;
    }
    return null;
  }

  function extractElementFontSizePt(el) {
    if (!el || el.nodeType !== 1 || !el.style || !el.style.fontSize) return null;
    const match = String(el.style.fontSize).match(/^([\d.]+)\s*(pt|px)$/i);
    if (!match) return null;
    const val = Number(match[1]);
    if (!Number.isFinite(val) || val <= 0) return null;
    return match[2].toLowerCase() === 'px' ? val * 0.75 : val;
  }

  let docxLoadPromise = null;
  let exportInProgress = false;
  let colorProbeCtx = null;

  function notify(msg) {
    if (typeof showToast === 'function') {
      showToast(msg);
    }
  }

  function getPagesList() {
    if (typeof pages !== 'undefined' && Array.isArray(pages)) return pages;
    if (Array.isArray(window.pages)) return window.pages;
    return [];
  }

  function cleanHtml(html) {
    if (!html) return '';
    let cleaned = String(html);
    if (typeof stripFindMarks === 'function') cleaned = stripFindMarks(cleaned);
    if (typeof window.normalizeKaakithamTrackedHtml === 'function') {
      return window.normalizeKaakithamTrackedHtml(cleaned);
    }
    if (cleaned.includes('kt-del') || cleaned.includes('kt-ins')) {
      const holder = document.createElement('div');
      holder.innerHTML = cleaned;
      holder.querySelectorAll('del.kt-del').forEach(node => node.remove());
      holder.querySelectorAll('ins.kt-ins').forEach(node => {
        const frag = document.createDocumentFragment();
        while (node.firstChild) frag.appendChild(node.firstChild);
        node.replaceWith(frag);
      });
      return holder.innerHTML;
    }
    return cleaned;
  }

  function getDocTitle() {
    const el = document.getElementById('docTitle');
    const raw = (el && el.value ? el.value : '').trim() || 'Kaakitham';
    return raw.replace(/[\\/:*?"<>|]/g, '_');
  }

  function downloadBlob(blob, filename) {
    if (typeof triggerBlobDownload === 'function') {
      triggerBlobDownload(blob, filename);
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function ensureDocxLib() {
    if (window.docx && typeof window.docx.Document === 'function' && window.docx.Packer) {
      return Promise.resolve(window.docx);
    }
    if (docxLoadPromise) return docxLoadPromise;

    docxLoadPromise = new Promise((resolve, reject) => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        docxLoadPromise = null;
        reject(new Error('Offline: connect to the internet to load Word (.docx) exporter'));
        return;
      }

      const existing = Array.from(document.querySelectorAll('script[src]')).find(
        s => s.src === DOCX_CDN_URL || s.getAttribute('src') === DOCX_CDN_URL
      );

      if (existing) {
        existing.addEventListener('load', () => {
          if (window.docx && typeof window.docx.Document === 'function') {
            resolve(window.docx);
          } else {
            docxLoadPromise = null;
            reject(new Error('docx library loaded but window.docx is unavailable'));
          }
        }, { once: true });
        existing.addEventListener('error', () => {
          docxLoadPromise = null;
          reject(new Error('Failed to load Word (.docx) library (CDN blocked or offline)'));
        }, { once: true });
        return;
      }

      const script = document.createElement('script');
      script.src = DOCX_CDN_URL;
      script.async = true;

      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        docxLoadPromise = null;
        reject(new Error('Timed out loading Word (.docx) library from CDN'));
      }, 20000);

      script.onload = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (window.docx && typeof window.docx.Document === 'function' && window.docx.Packer) {
          resolve(window.docx);
        } else {
          docxLoadPromise = null;
          reject(new Error('docx library loaded but failed to initialize'));
        }
      };

      script.onerror = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        script.remove();
        docxLoadPromise = null;
        reject(new Error('Failed to load Word (.docx) library (offline or CDN blocked)'));
      };

      document.head.appendChild(script);
    });

    return docxLoadPromise;
  }

  function toHex6(cssColor, fallback) {
    if (!cssColor) return fallback || null;
    const raw = String(cssColor).trim();
    if (!raw || raw === 'inherit' || raw === 'transparent') return fallback || null;

    if (raw[0] === '#') {
      const hex = raw.slice(1).toUpperCase();
      if (/^[0-9A-F]{6}$/.test(hex)) return hex;
      if (/^[0-9A-F]{3}$/.test(hex)) {
        return hex.split('').map(c => c + c).join('');
      }
      if (/^[0-9A-F]{8}$/.test(hex)) return hex.slice(0, 6);
    }

    const rgbMatch = raw.match(/rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*([\d.]+))?/i);
    if (rgbMatch) {
      if (rgbMatch[4] !== undefined && Number(rgbMatch[4]) === 0) return fallback || null;
      const toByte = n => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0').toUpperCase();
      return toByte(rgbMatch[1]) + toByte(rgbMatch[2]) + toByte(rgbMatch[3]);
    }

    if (typeof document !== 'undefined') {
      try {
        if (!colorProbeCtx) {
          colorProbeCtx = document.createElement('canvas').getContext('2d');
        }
        if (colorProbeCtx) {
          colorProbeCtx.fillStyle = '#000001';
          colorProbeCtx.fillStyle = raw;
          const norm = colorProbeCtx.fillStyle;
          if (norm && norm[0] === '#' && norm.length === 7 && (norm !== '#000001' || raw.toLowerCase() === '#000001')) {
            return norm.slice(1).toUpperCase();
          }
        }
      } catch (_) {
        /* ignore invalid color */
      }
    }

    return fallback || null;
  }

  function mapAlignment(el, docx) {
    const { AlignmentType } = docx;
    if (!el || el.nodeType !== 1) return undefined;
    const align = ((el.style && el.style.textAlign) || el.getAttribute('align') || '').toLowerCase().trim();
    if (align === 'center') return AlignmentType.CENTER;
    if (align === 'right') return AlignmentType.RIGHT;
    if (align === 'justify') return AlignmentType.JUSTIFIED;
    if (align === 'left') return AlignmentType.LEFT;
    return undefined;
  }

  function trimInlineSpecs(specs) {
    const out = specs.map(s => Object.assign({}, s));
    while (out.length && !out[0].breakLine && !out[0].imageSrc && /^\s+$/.test(out[0].text || '')) {
      out.shift();
    }
    while (out.length && !out[out.length - 1].breakLine && !out[out.length - 1].imageSrc && /^\s+$/.test(out[out.length - 1].text || '')) {
      out.pop();
    }
    if (out.length && !out[0].breakLine && !out[0].imageSrc && typeof out[0].text === 'string') {
      out[0].text = out[0].text.replace(/^\s+/, '');
    }
    if (out.length && !out[out.length - 1].breakLine && !out[out.length - 1].imageSrc && typeof out[out.length - 1].text === 'string') {
      out[out.length - 1].text = out[out.length - 1].text.replace(/\s+$/, '');
    }
    return out.filter(s => s.breakLine || s.imageSrc || (s.text && s.text.length > 0));
  }

  const SUPERSCRIPT_CHARS = {
    '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵',
    '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '+': '⁺', '-': '⁻',
    '=': '⁼', '(': '⁽', ')': '⁾', 'i': 'ⁱ', 'n': 'ⁿ'
  };
  const SUBSCRIPT_CHARS = {
    '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅',
    '6': '₆', '7': '₇', '8': '₈', '9': '₉', '+': '₊', '-': '₋',
    '=': '₌', '(': '₍', ')': '₎', 'i': 'ᵢ', 'n': 'ₙ'
  };

  function mathNodeToText(node) {
    if (!node) return '';
    if (node.nodeType === 3) return (node.nodeValue || '').trim();
    if (node.nodeType !== 1) return '';
    const tag = node.tagName.toUpperCase();
    if (tag === 'ANNOTATION' || tag === 'ANNOTATION-XML' || tag === 'MSPACE') return '';
    const children = Array.from(node.childNodes).map(mathNodeToText).filter(Boolean);
    if (tag === 'MFRAC') return `(${children[0] || ''})/(${children[1] || ''})`;
    if (tag === 'MSQRT') return `√(${children.join('')})`;
    if (tag === 'MROOT') return `root(${children[0] || ''}, ${children[1] || ''})`;
    if (tag === 'MSUP') {
      const exponent = children[1] || '';
      return (children[0] || '') + (Array.from(exponent).every(ch => SUPERSCRIPT_CHARS[ch])
        ? Array.from(exponent).map(ch => SUPERSCRIPT_CHARS[ch]).join('')
        : `^(${exponent})`);
    }
    if (tag === 'MSUB') {
      const subscript = children[1] || '';
      return (children[0] || '') + (Array.from(subscript).every(ch => SUBSCRIPT_CHARS[ch])
        ? Array.from(subscript).map(ch => SUBSCRIPT_CHARS[ch]).join('')
        : `_${subscript}`);
    }
    if (tag === 'MSUBSUP') {
      const subscript = children[1] || '';
      const superscript = children[2] || '';
      const sub = Array.from(subscript).every(ch => SUBSCRIPT_CHARS[ch])
        ? Array.from(subscript).map(ch => SUBSCRIPT_CHARS[ch]).join('')
        : `_{${subscript}}`;
      const sup = Array.from(superscript).every(ch => SUPERSCRIPT_CHARS[ch])
        ? Array.from(superscript).map(ch => SUPERSCRIPT_CHARS[ch]).join('')
        : `^{${superscript}}`;
      return (children[0] || '') + sub + sup;
    }
    if (tag === 'MUNDER') return `${children[0] || ''}_{${children[1] || ''}}`;
    if (tag === 'MOVER') return `${children[0] || ''}^{${children[1] || ''}}`;
    if (tag === 'MUNDEROVER') {
      return `${children[0] || ''}_{${children[1] || ''}}^{${children[2] || ''}}`;
    }
    if (tag === 'MTABLE') {
      return Array.from(node.children).map(row =>
        Array.from(row.children).map(cell => mathNodeToText(cell)).filter(Boolean).join(', ')
      ).join('; ');
    }
    return children.join('');
  }

  function latexToReadableMath(latex) {
    const symbols = {
      alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', theta: 'θ',
      pi: 'π', Delta: 'Δ', Omega: 'Ω', mu: 'μ', infinity: '∞',
      times: '×', cdot: '·', pm: '±', le: '≤', ge: '≥', neq: '≠',
      approx: '≈', sum: '∑', int: '∫', sqrt: '√'
    };
    return String(latex || '')
      .replace(/\\(?:left|right)\b/g, '')
      .replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '($1)/($2)')
      .replace(/\\sqrt\s*\{([^{}]*)\}/g, '√($1)')
      .replace(/\\text\s*\{([^{}]*)\}/g, '$1')
      .replace(/\\([A-Za-z]+)/g, (match, name) => symbols[name] || '')
      .replace(/[{}]/g, '')
      .replace(/\\[,;!]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function equationText(chip) {
    const math = chip.querySelector('.katex-mathml math') || chip.querySelector('math');
    const rendered = math ? mathNodeToText(math) : '';
    return rendered || latexToReadableMath(chip.getAttribute('data-latex') || chip.textContent);
  }

  function extractInlineSpecs(node, initialState, preserveWhitespace) {
    const specs = [];
    const baseState = initialState || {};

    function walk(curr, state) {
      if (!curr) return;

      if (curr.nodeType === 3) {
        let val = curr.nodeValue || '';
        if (!preserveWhitespace) {
          val = val.replace(/\s+/g, ' ');
        }
        if (val) {
          specs.push({
            text: val,
            bold: !!state.bold,
            italics: !!state.italics,
            underline: !!state.underline,
            strike: !!state.strike,
            superscript: !!state.superscript,
            subscript: !!state.subscript,
            fontSizePt: state.fontSizePt || null,
            font: state.font || null,
            color: state.color || null,
            fill: state.fill || null,
            hyperlink: state.hyperlink || null
          });
        }
        return;
      }

      if (curr.nodeType !== 1) return;
      const tag = curr.tagName.toUpperCase();

      if (curr.classList && curr.classList.contains('kt-equation')) {
        const equation = equationText(curr);
        if (equation) {
          specs.push({
            text: equation,
            bold: !!state.bold,
            italics: !!state.italics,
            underline: !!state.underline,
            strike: !!state.strike,
            superscript: !!state.superscript,
            subscript: !!state.subscript,
            fontSizePt: state.fontSizePt || 12,
            font: 'Cambria Math',
            color: state.color || null,
            fill: state.fill || null,
            hyperlink: state.hyperlink || null
          });
        }
        return;
      }

      if (tag === 'BR') {
        specs.push({ breakLine: true });
        return;
      }

      if (tag === 'MARK' && curr.classList && curr.classList.contains('kt-comment-anchor')) {
        const next = Object.assign({}, state, { fill: state.fill || 'FEF08A' });
        Array.from(curr.childNodes).forEach(child => walk(child, next));
        return;
      }

      if (tag === 'IMG') {
        const src = curr.getAttribute('src');
        if (src) {
          specs.push({
            imageSrc: src,
            alt: curr.getAttribute('alt') || ''
          });
        }
        return;
      }

      if (tag === 'INPUT') {
        const inputType = (curr.getAttribute('type') || 'text').toLowerCase();
        if (inputType === 'checkbox') {
          const isChecked = !!curr.checked || curr.hasAttribute('checked') ||
            curr.getAttribute('aria-checked') === 'true' ||
            (curr.dataset && curr.dataset.checked === 'true');
          specs.push({
            text: isChecked ? '☑ ' : '☐ ',
            bold: false,
            italics: false,
            underline: false,
            strike: false,
            superscript: false,
            subscript: false,
            fontSizePt: state.fontSizePt || null,
            font: DEFAULT_FONT,
            color: isChecked ? '059669' : '475569',
            fill: null,
            hyperlink: null
          });
        }
        return;
      }

      const next = Object.assign({}, state);
      if (tag === 'STRONG' || tag === 'B') next.bold = true;
      if (tag === 'EM' || tag === 'I') next.italics = true;
      if (tag === 'U') next.underline = true;
      if (tag === 'S' || tag === 'STRIKE' || tag === 'DEL') next.strike = true;
      if (tag === 'SUP') next.superscript = true;
      if (tag === 'SUB') next.subscript = true;
      if (tag === 'CODE') next.font = CODE_FONT;
      if (curr.classList && curr.classList.contains('kt-dropcap')) {
        next.bold = true;
        if (!next.fontSizePt) next.fontSizePt = 30;
      }

      if (tag === 'A') {
        const href = curr.getAttribute('href') || '';
        if (/^(https?:|mailto:)/i.test(href)) {
          next.hyperlink = href;
          next.underline = true;
          if (!next.color) next.color = '2563EB';
        }
      }

      if (curr.style) {
        const fw = curr.style.fontWeight;
        if (fw === 'bold' || Number(fw) >= 600) next.bold = true;
        if (curr.style.fontStyle === 'italic') next.italics = true;
        if (curr.style.verticalAlign === 'super') next.superscript = true;
        if (curr.style.verticalAlign === 'sub') next.subscript = true;
        const fontSize = String(curr.style.fontSize || '').match(/^([\d.]+)\s*(pt|px)$/i);
        if (fontSize) {
          const value = Number(fontSize[1]);
          if (Number.isFinite(value) && value > 0) next.fontSizePt = fontSize[2].toLowerCase() === 'px' ? value * 0.75 : value;
        }
        if (curr.style.fontFamily) next.font = curr.style.fontFamily.replace(/["']/g, '').split(',')[0].trim();
        if (curr.style.fontVariant === 'small-caps') next.smallCaps = true;
        if (curr.style.letterSpacing && curr.style.letterSpacing !== 'normal') {
          const lsMatch = String(curr.style.letterSpacing).match(/^(-?[\d.]+)\s*(pt|px|em)$/i);
          if (lsMatch) {
            const num = Number(lsMatch[1]);
            const unit = lsMatch[2].toLowerCase();
            if (Number.isFinite(num)) {
              const basePt = next.fontSizePt || 11;
              next.letterSpacingPt = unit === 'pt' ? num : (unit === 'px' ? num * 0.75 : num * basePt);
            }
          }
        }
        const td = curr.style.textDecoration || '';
        if (td.includes('underline')) next.underline = true;
        if (td.includes('line-through')) next.strike = true;

        const fg = toHex6(curr.style.color, null);
        if (fg) next.color = fg;
        const bg = toHex6(curr.style.backgroundColor, null);
        if (bg) next.fill = bg;
      }

      if (tag === 'FONT') {
        if (curr.getAttribute('color')) {
          const fg = toHex6(curr.getAttribute('color'), null);
          if (fg) next.color = fg;
        }
        if (curr.getAttribute('face')) {
          const face = curr.getAttribute('face').replace(/["']/g, '').split(',')[0].trim();
          if (face) next.font = face;
        }
      }

      Array.from(curr.childNodes).forEach(child => walk(child, next));
    }

    walk(node, baseState);
    return trimInlineSpecs(specs);
  }

  function dataUrlToUint8Array(dataUrl) {
    try {
      const parts = String(dataUrl || '').split(',');
      if (parts.length < 2) return null;
      const isBase64 = /;base64/i.test(parts[0]);
      const raw = isBase64 ? atob(parts[1]) : decodeURIComponent(parts.slice(1).join(','));
      const bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) {
        bytes[i] = raw.charCodeAt(i);
      }
      return bytes;
    } catch (_) {
      return null;
    }
  }

  function loadImageForDocx(src) {
    return new Promise(resolve => {
      if (!src) {
        resolve(null);
        return;
      }

      const finishFromImage = (img, dataUrlOverride) => {
        const naturalW = img.naturalWidth || 320;
        const naturalH = img.naturalHeight || 200;
        const maxW = 540;
        const maxH = 620;
        const scale = Math.min(1, maxW / naturalW, maxH / naturalH);
        const width = Math.max(24, Math.round(naturalW * scale));
        const height = Math.max(24, Math.round(naturalH * scale));

        let finalDataUrl = dataUrlOverride || src;
        if (!/^data:image\/(png|jpeg|jpg|gif)/i.test(finalDataUrl)) {
          try {
            const c = document.createElement('canvas');
            c.width = naturalW;
            c.height = naturalH;
            const ctx = c.getContext('2d');
            ctx.drawImage(img, 0, 0, naturalW, naturalH);
            finalDataUrl = c.toDataURL('image/png');
          } catch (_) {
            resolve(null);
            return;
          }
        }

        const bytes = dataUrlToUint8Array(finalDataUrl);
        if (!bytes || !bytes.length) {
          resolve(null);
          return;
        }
        resolve({ data: bytes, width, height });
      };

      const img = new Image();
      if (/^https?:/i.test(src)) {
        img.crossOrigin = 'anonymous';
      }
      const timer = setTimeout(() => resolve(null), 4000);

      img.onload = () => {
        clearTimeout(timer);
        try {
          finishFromImage(img, null);
        } catch (_) {
          resolve(null);
        }
      };
      img.onerror = () => {
        clearTimeout(timer);
        resolve(null);
      };
      img.src = src;
    });
  }

  async function buildParagraphChildren(specs, docx, defaults, page) {
    const { TextRun, ExternalHyperlink, ImageRun, UnderlineType, ShadingType } = docx;
    const def = defaults || {};
    const children = [];
    const styleMeta = getActiveWordStylePreset(page);

    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i];

      if (sp.breakLine) {
        children.push(new TextRun({ break: 1 }));
        continue;
      }

      if (sp.imageSrc) {
        const imgPayload = await loadImageForDocx(sp.imageSrc);
        if (imgPayload) {
          children.push(new ImageRun({
            data: imgPayload.data,
            transformation: {
              width: imgPayload.width,
              height: imgPayload.height
            }
          }));
        }
        continue;
      }

      const runOpts = {
        text: sp.text,
        font: sp.font || def.font || styleMeta.font || DEFAULT_FONT,
        size: sp.fontSizePt ? Math.max(2, Math.round(sp.fontSizePt * 2)) : (def.size || 22),
        bold: sp.bold || !!def.bold,
        italics: sp.italics || !!def.italics,
        strike: sp.strike || false,
        smallCaps: !!sp.smallCaps,
        superScript: !!sp.superscript,
        subScript: !!sp.subscript
      };

      if (sp.underline) {
        runOpts.underline = { type: UnderlineType.SINGLE };
      }

      if (Number.isFinite(sp.letterSpacingPt) && sp.letterSpacingPt !== 0) {
        runOpts.characterSpacing = Math.max(-400, Math.min(1000, Math.round(sp.letterSpacingPt * 20)));
      }

      const color = sp.color || def.color;
      if (color) {
        runOpts.color = color;
      }

      if (sp.fill) {
        runOpts.shading = {
          type: ShadingType.CLEAR,
          color: 'auto',
          fill: sp.fill
        };
      }

      const run = new TextRun(runOpts);
      if (sp.hyperlink) {
        children.push(new ExternalHyperlink({
          link: sp.hyperlink,
          children: [run]
        }));
      } else {
        children.push(run);
      }
    }

    return children;
  }

  function extractListSpecs(listEl, ordered, level, numberingRef, baseState) {
    const items = [];
    const safeLevel = Math.min(4, level || 0);
    const listBase = Object.assign({}, baseState || {});
    const listFont = extractElementFont(listEl);
    if (listFont) listBase.font = listFont;
    const listSize = extractElementFontSizePt(listEl);
    if (listSize) listBase.fontSizePt = listSize;

    Array.from(listEl.children).forEach(child => {
      if (!child.tagName || child.tagName.toUpperCase() !== 'LI') return;
      const clone = child.cloneNode(true);
      const nested = [];
      Array.from(clone.children).forEach(sub => {
        const st = sub.tagName ? sub.tagName.toUpperCase() : '';
        if (st === 'UL' || st === 'OL') {
          nested.push({ el: sub, ordered: st === 'OL' });
          sub.remove();
        }
      });

      const specs = extractInlineSpecs(clone, listBase, false);
      if (specs.length > 0) {
        items.push({
          specs,
          ordered,
          level: safeLevel,
          reference: numberingRef
        });
      }

      nested.forEach(nl => {
        items.push(...extractListSpecs(nl.el, nl.ordered, safeLevel + 1, numberingRef, listBase));
      });
    });

    return items;
  }

  function extractTableSpec(tableEl, docx) {
    const rows = [];
    const trList = [];

    Array.from(tableEl.children).forEach(child => {
      const t = child.tagName ? child.tagName.toUpperCase() : '';
      if (t === 'TR') trList.push(child);
      else if (t === 'THEAD' || t === 'TBODY' || t === 'TFOOT') {
        Array.from(child.children).forEach(sub => {
          if (sub.tagName && sub.tagName.toUpperCase() === 'TR') trList.push(sub);
        });
      }
    });

    trList.forEach((tr, rowIdx) => {
      const inThead = tr.parentElement && tr.parentElement.tagName.toUpperCase() === 'THEAD';
      const cells = Array.from(tr.children).filter(c => {
        const ct = c.tagName ? c.tagName.toUpperCase() : '';
        return ct === 'TH' || ct === 'TD';
      });
      if (!cells.length) {
        rows.push([]);
        return;
      }

      const rowFill = toHex6(tr.style && tr.style.backgroundColor, null);
      const rowCells = cells.map(cell => {
        const ct = cell.tagName.toUpperCase();
        const isHeader = ct === 'TH' || inThead || (rowIdx === 0 && cells.every(c => c.tagName.toUpperCase() === 'TH'));
        return {
          element: cell,
          specs: extractInlineSpecs(cell, isHeader ? { bold: true } : {}, false),
          isHeader,
          align: mapAlignment(cell, docx),
          fill: toHex6(cell.style && cell.style.backgroundColor, rowFill),
          columnSpan: Math.max(1, cell.colSpan || 1),
          rowSpan: cell.rowSpan === 0 ? trList.length - rowIdx : Math.max(1, cell.rowSpan || 1)
        };
      });
      rows.push(rowCells);
    });

    return rows;
  }

  function getTableGrid(tableEl) {
    const rows = Array.from(tableEl.rows);
    const grid = rows.map(() => []);
    const positions = new Map();
    let columnCount = 0;
    rows.forEach((row, rowIndex) => {
      let columnIndex = 0;
      Array.from(row.cells).forEach(cell => {
        while (grid[rowIndex][columnIndex]) columnIndex++;
        const columnSpan = Math.max(1, cell.colSpan || 1);
        const rowSpan = cell.rowSpan === 0 ? rows.length - rowIndex : Math.max(1, cell.rowSpan || 1);
        positions.set(cell, { row: rowIndex, column: columnIndex, rowSpan, columnSpan });
        for (let r = rowIndex; r < Math.min(rows.length, rowIndex + rowSpan); r++) {
          for (let c = columnIndex; c < columnIndex + columnSpan; c++) grid[r][c] = cell;
        }
        columnIndex += columnSpan;
      });
      columnCount = Math.max(columnCount, columnIndex, grid[rowIndex].length);
    });
    return { rows, grid, positions, columnCount };
  }

  function getTableColumnWidths(tableEl, columnCount, totalTwips) {
    const colgroup = Array.from(tableEl.children).find(child => child.tagName && child.tagName.toUpperCase() === 'COLGROUP');
    if (!colgroup || colgroup.children.length !== columnCount) return null;
    const widths = Array.from(colgroup.children).map(column => {
      const match = (column.style.width || '').trim().match(/^([\d.]+)\s*%$/);
      return match ? Number(match[1]) : 0;
    });
    const total = widths.reduce((sum, width) => sum + width, 0);
    if (!total || widths.some(width => !Number.isFinite(width) || width <= 0)) return null;
    const result = widths.map(width => Math.round(width / total * totalTwips));
    result[result.length - 1] += totalTwips - result.reduce((sum, width) => sum + width, 0);
    return result;
  }

  const BLOCK_TAGS = new Set([
    'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
    'P', 'DIV', 'UL', 'OL', 'TABLE', 'BLOCKQUOTE', 'PRE', 'HR', 'SECTION', 'ARTICLE'
  ]);

  function hasBlockChild(el) {
    return Array.from(el.children).some(c => c.tagName && BLOCK_TAGS.has(c.tagName.toUpperCase()));
  }

  function parseCssLengthToTwips(value) {
    if (!value) return null;
    const match = String(value).trim().match(/^([\d.]+)\s*(pt|px|em|rem)?$/i);
    if (!match) return null;
    const num = Number(match[1]);
    if (!Number.isFinite(num) || num < 0) return null;
    const unit = (match[2] || 'px').toLowerCase();
    if (unit === 'pt') return Math.round(num * 20);
    if (unit === 'em' || unit === 'rem') return Math.round(num * 240);
    return Math.round(num * 15);
  }

  function extractParagraphSpacing(el, defaults) {
    const spacing = Object.assign({}, defaults || {});
    if (!el || !el.style) return spacing;
    const before = parseCssLengthToTwips(el.style.marginTop);
    if (before !== null) spacing.before = before;
    const after = parseCssLengthToTwips(el.style.marginBottom);
    if (after !== null) spacing.after = after;
    const lhRaw = String(el.style.lineHeight || '').trim();
    if (lhRaw) {
      if (/^[\d.]+$/.test(lhRaw)) {
        const mult = Number(lhRaw);
        if (Number.isFinite(mult) && mult > 0) {
          spacing.line = Math.max(120, Math.round(mult * 240));
        }
      } else {
        const lhTwips = parseCssLengthToTwips(lhRaw);
        if (lhTwips && lhTwips > 0) {
          spacing.line = lhTwips;
        }
      }
    }
    return spacing;
  }

  function applyDropCapToSpecs(specs) {
    if (!Array.isArray(specs) || !specs.length) return specs;
    const idx = specs.findIndex(s => !s.breakLine && !s.imageSrc && s.text && /\S/.test(s.text));
    if (idx === -1) return specs;
    const target = specs[idx];
    const match = target.text.match(/^(\s*)(\S)([\s\S]*)$/);
    if (!match) return specs;
    const replacement = [];
    if (match[1]) replacement.push(Object.assign({}, target, { text: match[1] }));
    replacement.push(Object.assign({}, target, {
      text: match[2],
      bold: true,
      fontSizePt: target.fontSizePt || 30
    }));
    if (match[3]) replacement.push(Object.assign({}, target, { text: match[3] }));
    return specs.slice(0, idx).concat(replacement, specs.slice(idx + 1));
  }

  async function convertHtmlToDocxNodes(html, docx, numberingConfigs, page) {
    const {
      Paragraph,
      TextRun,
      HeadingLevel,
      Table,
      TableRow,
      TableCell,
      WidthType,
      BorderStyle,
      ShadingType,
      AlignmentType,
      LevelFormat
    } = docx;

    const tmp = document.createElement('div');
    tmp.innerHTML = cleanHtml(html || '');
    const styleMeta = getActiveWordStylePreset(page);

    const outNodes = [];
    let inlineBuffer = [];

    const createDecimalNumbering = () => {
      const ref = 'kaakitham-num-' + (numberingConfigs.length + 1);
      const formats = [
        LevelFormat.DECIMAL,
        LevelFormat.LOWER_LETTER,
        LevelFormat.LOWER_ROMAN,
        LevelFormat.DECIMAL,
        LevelFormat.LOWER_LETTER
      ];
      const texts = ['%1.', '%2.', '%3.', '%4.', '%5.'];
      numberingConfigs.push({
        reference: ref,
        levels: formats.map((fmt, lvl) => ({
          level: lvl,
          format: fmt,
          text: texts[lvl],
          alignment: AlignmentType.START,
          style: {
            paragraph: {
              indent: { left: 720 * (lvl + 1), hanging: 360 }
            }
          }
        }))
      });
      return ref;
    };

    function inheritedToInlineState(inherited) {
      const state = {};
      if (inherited && inherited.font) state.font = inherited.font;
      if (inherited && inherited.sizePt) state.fontSizePt = inherited.sizePt;
      if (inherited && inherited.color) state.color = inherited.color;
      return state;
    }

    async function flushInlineBuffer(inherited) {
      if (!inlineBuffer.length) return;
      const wrapper = document.createElement('div');
      inlineBuffer.forEach(n => wrapper.appendChild(n.cloneNode(true)));
      inlineBuffer = [];

      const specs = extractInlineSpecs(wrapper, inheritedToInlineState(inherited), false);
      if (!specs.length) return;
      const children = await buildParagraphChildren(specs, docx, { size: 22, color: '0F172A' }, page);
      if (children.length) {
        outNodes.push(new Paragraph({
          children,
          alignment: (inherited && inherited.align) || (styleMeta.justifyParagraphs ? AlignmentType.JUSTIFIED : undefined),
          spacing: { after: 120, line: 276 }
        }));
      }
    }

    async function processContainer(container, inherited) {
      const inh = inherited || {};
      const nodes = Array.from(container.childNodes);
      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];

        if (node.nodeType === 3) {
          if ((node.nodeValue || '').trim()) {
            inlineBuffer.push(node);
          }
          continue;
        }
        if (node.nodeType !== 1) continue;

        const tag = node.tagName.toUpperCase();
        if (!BLOCK_TAGS.has(tag) && tag !== 'IMG') {
          inlineBuffer.push(node);
          continue;
        }

        await flushInlineBuffer(inh);

        if (tag === 'IMG') {
          const src = node.getAttribute('src');
          const imgPayload = await loadImageForDocx(src);
          if (imgPayload) {
            const children = await buildParagraphChildren([{ imageSrc: src }], docx, {}, page);
            if (children.length) {
              outNodes.push(new Paragraph({
                children,
                alignment: mapAlignment(node, docx) || inh.align,
                spacing: { before: 80, after: 140 }
              }));
            }
          }
          continue;
        }

        if (tag === 'HR') {
          outNodes.push(new Paragraph({
            children: [],
            border: {
              bottom: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1', space: 1 }
            },
            spacing: { before: 120, after: 120 }
          }));
          continue;
        }

        if (/^H[1-6]$/.test(tag)) {
          const lvl = Math.min(3, Number(tag.slice(1)));
          const headingEnum = lvl === 1
            ? HeadingLevel.HEADING_1
            : lvl === 2
              ? HeadingLevel.HEADING_2
              : HeadingLevel.HEADING_3;
          const fontSize = lvl === 1 ? 36 : lvl === 2 ? 28 : 24;
          const headingColor = lvl === 1 ? styleMeta.h1Color : (lvl === 2 ? styleMeta.h2Color : '334155');
          const hBase = Object.assign({ bold: true }, inheritedToInlineState(inh));
          const specs = extractInlineSpecs(node, hBase, false);
          const children = await buildParagraphChildren(specs, docx, {
            bold: true,
            size: fontSize,
            color: headingColor
          }, page);
          if (children.length) {
            outNodes.push(new Paragraph({
              heading: headingEnum,
              alignment: mapAlignment(node, docx) || inh.align,
              children,
              spacing: extractParagraphSpacing(node, { before: lvl === 1 ? 160 : 140, after: 100 })
            }));
          }
          continue;
        }

        if (tag === 'UL' || tag === 'OL') {
          const isChecklist = (node.classList && node.classList.contains('kt-checklist')) ||
            !!node.querySelector('li input[type="checkbox"]');
          const isOrdered = tag === 'OL' && !isChecklist;
          const ref = isChecklist ? null : (isOrdered ? createDecimalNumbering() : 'kaakitham-bullets');
          const listItems = extractListSpecs(node, isOrdered, 0, ref, inheritedToInlineState(inh));
          for (let k = 0; k < listItems.length; k++) {
            const li = listItems[k];
            const children = await buildParagraphChildren(li.specs, docx, {
              size: 22,
              color: '0F172A'
            }, page);
            if (children.length) {
              const pOpts = {
                children,
                alignment: mapAlignment(node, docx) || inh.align,
                spacing: { after: 80, line: 276 }
              };
              if (isChecklist) {
                pOpts.indent = { left: 360 * (li.level + 1) };
              } else {
                pOpts.numbering = {
                  reference: li.reference,
                  level: li.level
                };
              }
              outNodes.push(new Paragraph(pOpts));
            }
          }
          continue;
        }

        if (node.classList && node.classList.contains('kt-footnotes')) {
          const items = Array.from(node.querySelectorAll('.kt-footnote-item'));
          if (items.length) {
            outNodes.push(new Paragraph({
              children: [new TextRun('')],
              border: {
                top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1', space: 4 }
              },
              spacing: { before: 160, after: 60 }
            }));
            for (const item of items) {
              const number = (item.querySelector('.kt-footnote-num') || {}).textContent || '';
              const textNode = item.querySelector('.kt-footnote-text') || item;
              const specs = extractInlineSpecs(textNode, inheritedToInlineState(inh), false);
              const footnoteRuns = [
                new TextRun({
                  text: `${number.trim() || '1.'} `,
                  bold: true,
                  superScript: true,
                  size: 16
                }),
                ...await buildParagraphChildren(specs, docx, { size: 18, color: '334155' }, page)
              ];
              outNodes.push(new Paragraph({
                children: footnoteRuns,
                indent: { left: 360, hanging: 260 },
                spacing: { after: 60, line: 240 }
              }));
            }
          }
          continue;
        }

        if (tag === 'TABLE') {
          const rowsSpec = extractTableSpec(node, docx);
          if (!rowsSpec.length) continue;
          const tableGrid = getTableGrid(node);
          const maxCols = Math.max(1, tableGrid.columnCount);
          const cellSpecs = new Map(rowsSpec.flat().map(cellSpec => [cellSpec.element, cellSpec]));
          const borderDef = { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' };
          const cellBorders = {
            top: borderDef,
            bottom: borderDef,
            left: borderDef,
            right: borderDef
          };
          const createDocxCell = async (cellSpec, columnSpan, verticalMerge, empty) => {
            const spec = cellSpec || { specs: [], isHeader: false };
            const cellChildren = empty
              ? []
              : await buildParagraphChildren(spec.specs, docx, {
                size: 21,
                bold: !!spec.isHeader,
                color: '0F172A'
              }, page);
            return new TableCell({
              children: [
                new Paragraph({
                  children: cellChildren.length ? cellChildren : [new TextRun('')],
                  alignment: spec.align
                })
              ],
              borders: cellBorders,
              shading: spec.fill
                ? { type: ShadingType.CLEAR, color: 'auto', fill: spec.fill }
                : spec.isHeader
                  ? { type: ShadingType.CLEAR, color: 'auto', fill: 'F1F5F9' }
                  : undefined,
              margins: { top: 100, bottom: 100, left: 140, right: 140 },
              columnSpan: columnSpan > 1 ? columnSpan : undefined,
              verticalMerge
            });
          };

          const tableRows = [];
          for (let rIdx = 0; rIdx < tableGrid.rows.length; rIdx++) {
            const rSpec = rowsSpec[rIdx] || [];
            const rowIsHeader = rSpec.some(c => c.isHeader);
            const tableCells = [];

            for (let column = 0; column < maxCols;) {
              const element = tableGrid.grid[rIdx][column];
              if (!element) {
                tableCells.push(await createDocxCell(null, 1, undefined, true));
                column++;
                continue;
              }
              const position = tableGrid.positions.get(element);
              const span = position ? position.columnSpan : 1;
              const cellSpec = cellSpecs.get(element);
              if (position && position.row === rIdx) {
                tableCells.push(await createDocxCell(cellSpec, span, position.rowSpan > 1 ? 'restart' : undefined, false));
                column += span;
              } else if (position && position.row < rIdx && position.column === column) {
                tableCells.push(await createDocxCell(cellSpec, span, 'continue', true));
                column += span;
              } else {
                column++;
              }
            }

            tableRows.push(new TableRow({
              tableHeader: rowIsHeader,
              children: tableCells
            }));
          }

          const colTwip = Math.max(900, Math.floor(9000 / maxCols));
          const columnWidths = getTableColumnWidths(node, maxCols, 9000) || Array(maxCols).fill(colTwip);
          outNodes.push(new Table({
            rows: tableRows,
            width: { size: 100, type: WidthType.PERCENTAGE },
            columnWidths
          }));
          outNodes.push(new Paragraph({ children: [], spacing: { after: 120 } }));
          continue;
        }

        if (tag === 'BLOCKQUOTE') {
          const bqBase = Object.assign({ italics: true }, inheritedToInlineState(inh));
          const specs = extractInlineSpecs(node, bqBase, false);
          const children = await buildParagraphChildren(specs, docx, {
            italics: true,
            size: 22,
            color: '334155'
          }, page);
          if (children.length) {
            outNodes.push(new Paragraph({
              children,
              alignment: mapAlignment(node, docx) || inh.align,
              indent: { left: 480 },
              border: {
                left: { style: BorderStyle.SINGLE, size: 18, color: '4F46E5', space: 10 }
              },
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F8FAFC' },
              spacing: extractParagraphSpacing(node, { before: 100, after: 120, line: 276 })
            }));
          }
          continue;
        }

        if (tag === 'PRE') {
          const lines = (node.textContent || '').replace(/\r\n/g, '\n').split('\n');
          const children = [];
          lines.forEach((line, idx) => {
            if (idx > 0) children.push(new TextRun({ break: 1 }));
            children.push(new TextRun({ text: line, font: CODE_FONT, size: 20, color: '0F172A' }));
          });
          if (children.length) {
            outNodes.push(new Paragraph({
              children,
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F1F5F9' },
              spacing: { before: 100, after: 120 }
            }));
          }
          continue;
        }

        if (node.classList && (node.classList.contains('kt-callout') || node.hasAttribute('data-kt-callout'))) {
          const calloutFill = toHex6(node.style && node.style.backgroundColor, 'EEF2FF');
          const calloutAccent = toHex6(
            node.style && (node.style.borderLeftColor || node.style.borderColor),
            '4F46E5'
          );
          const innerNodes = await convertHtmlToDocxNodes(node.innerHTML || '', docx, numberingConfigs, page);
          const cellChildren = innerNodes.filter(n => n instanceof Paragraph);
          if (!cellChildren.length) {
            const cSpecs = extractInlineSpecs(node, inheritedToInlineState(inh), false);
            const cRuns = await buildParagraphChildren(cSpecs, docx, { size: 22, color: '0F172A' }, page);
            if (cRuns.length) cellChildren.push(new Paragraph({ children: cRuns }));
          }
          if (cellChildren.length) {
            const subtleBorder = { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' };
            outNodes.push(new Table({
              rows: [
                new TableRow({
                  children: [
                    new TableCell({
                      children: cellChildren,
                      shading: { type: ShadingType.CLEAR, color: 'auto', fill: calloutFill },
                      borders: {
                        top: subtleBorder,
                        bottom: subtleBorder,
                        right: subtleBorder,
                        left: { style: BorderStyle.SINGLE, size: 24, color: calloutAccent }
                      },
                      margins: { top: 140, bottom: 140, left: 200, right: 180 }
                    })
                  ]
                })
              ],
              width: { size: 100, type: WidthType.PERCENTAGE },
              columnWidths: [9000]
            }));
            outNodes.push(new Paragraph({ children: [], spacing: { after: 120 } }));
          }
          continue;
        }

        if ((tag === 'DIV' || tag === 'SECTION' || tag === 'ARTICLE') && hasBlockChild(node)) {
          const nextInherited = {
            align: mapAlignment(node, docx) || inh.align,
            font: extractElementFont(node) || inh.font,
            sizePt: extractElementFontSizePt(node) || inh.sizePt,
            color: toHex6(node.style && node.style.color, null) || inh.color
          };
          await processContainer(node, nextInherited);
          continue;
        }

        /* Paragraph or leaf DIV */
        let specs = extractInlineSpecs(node, inheritedToInlineState(inh), false);
        if (node.classList && node.classList.contains('kt-dropcap') && !node.querySelector('.kt-dropcap')) {
          specs = applyDropCapToSpecs(specs);
        }
        const children = await buildParagraphChildren(specs, docx, {
          size: 22,
          color: '0F172A'
        }, page);
        if (children.length) {
          outNodes.push(new Paragraph({
            children,
            alignment: mapAlignment(node, docx) || inh.align || (styleMeta.justifyParagraphs ? AlignmentType.JUSTIFIED : undefined),
            spacing: extractParagraphSpacing(node, { after: 120, line: 276 })
          }));
        }
      }

      await flushInlineBuffer(inh);
    }

    await processContainer(tmp, {});
    return outNodes;
  }

  function readHeaderFooterConfig() {
    try {
      const raw = localStorage.getItem('kaakitham_pdf_pro_hf_v1');
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function mapAlignValue(align, docx) {
    const { AlignmentType } = docx;
    if (align === 'center') return AlignmentType.CENTER;
    if (align === 'right') return AlignmentType.RIGHT;
    return AlignmentType.LEFT;
  }

  function buildTokenRuns(text, docx) {
    const { TextRun, PageNumber } = docx;
    const parts = String(text || '').split(/(\{page\}|\{total\})/gi);
    const runs = [];
    parts.forEach(part => {
      if (!part) return;
      const lower = part.toLowerCase();
      if (lower === '{page}' && PageNumber && PageNumber.CURRENT) {
        runs.push(new TextRun({ children: [PageNumber.CURRENT], font: DEFAULT_FONT, size: 18, color: '64748B' }));
      } else if (lower === '{total}' && PageNumber && PageNumber.TOTAL_PAGES) {
        runs.push(new TextRun({ children: [PageNumber.TOTAL_PAGES], font: DEFAULT_FONT, size: 18, color: '64748B' }));
      } else {
        runs.push(new TextRun({ text: part, font: DEFAULT_FONT, size: 18, color: '64748B' }));
      }
    });
    return runs;
  }

  function buildSectionHeadersFooters(docx) {
    const hf = readHeaderFooterConfig();
    if (!hf || !docx.Header || !docx.Footer) return {};
    const {
      Header,
      Footer,
      Paragraph,
      TextRun,
      PageNumber,
      Table,
      TableRow,
      TableCell,
      WidthType,
      BorderStyle,
      AlignmentType
    } = docx;

    const result = {};
    const headerText = hf.headerEnabled ? String(hf.headerText || '').trim() : '';
    if (headerText) {
      const hRuns = buildTokenRuns(headerText, docx);
      if (hRuns.length) {
        result.headers = {
          default: new Header({
            children: [
              new Paragraph({
                alignment: mapAlignValue(hf.headerAlign || 'center', docx),
                children: hRuns
              })
            ]
          })
        };
      }
    }

    const footerText = hf.footerEnabled ? String(hf.footerText || '').trim() : '';
    const pageNumEnabled = !!hf.pageNumEnabled && !!(PageNumber && PageNumber.CURRENT && PageNumber.TOTAL_PAGES);
    if (footerText || pageNumEnabled) {
      const footerAlign = hf.footerAlign || 'left';
      const pageNumAlign = hf.pageNumAlign || 'right';
      const makePageNumRuns = () => [
        new TextRun({
          children: ['Page ', PageNumber.CURRENT, ' of ', PageNumber.TOTAL_PAGES],
          font: DEFAULT_FONT,
          size: 18,
          color: '64748B'
        })
      ];

      if (footerText && pageNumEnabled && footerAlign !== pageNumAlign) {
        const slots = { left: [], center: [], right: [] };
        const safeFooterAlign = Object.prototype.hasOwnProperty.call(slots, footerAlign) ? footerAlign : 'left';
        const safePageNumAlign = Object.prototype.hasOwnProperty.call(slots, pageNumAlign) ? pageNumAlign : 'right';
        slots[safeFooterAlign] = buildTokenRuns(footerText, docx);
        slots[safePageNumAlign] = makePageNumRuns();
        const noBorder = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
        const emptyBorders = { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder };
        result.footers = {
          default: new Footer({
            children: [
              new Table({
                width: { size: 100, type: WidthType.PERCENTAGE },
                columnWidths: [3000, 3000, 3000],
                rows: [
                  new TableRow({
                    children: [
                      new TableCell({
                        borders: emptyBorders,
                        children: [new Paragraph({ alignment: AlignmentType.LEFT, children: slots.left })]
                      }),
                      new TableCell({
                        borders: emptyBorders,
                        children: [new Paragraph({ alignment: AlignmentType.CENTER, children: slots.center })]
                      }),
                      new TableCell({
                        borders: emptyBorders,
                        children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: slots.right })]
                      })
                    ]
                  })
                ]
              })
            ]
          })
        };
      } else {
        const combined = [];
        let align = footerText ? footerAlign : pageNumAlign;
        if (footerText) combined.push(...buildTokenRuns(footerText, docx));
        if (footerText && pageNumEnabled) {
          combined.push(new TextRun({ text: '  ·  ', font: DEFAULT_FONT, size: 18, color: '64748B' }));
        }
        if (pageNumEnabled) combined.push(...makePageNumRuns());
        result.footers = {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: mapAlignValue(align, docx),
                children: combined
              })
            ]
          })
        };
      }
    }

    return result;
  }

  async function buildDocxDocument(currentPages, docx, docTitle) {
    const {
      Document,
      Paragraph,
      LevelFormat,
      AlignmentType,
      BorderStyle,
      ShadingType
    } = docx;

    const bulletChars = ['•', '◦', '▪', '•', '◦'];
    const numberingConfigs = [
      {
        reference: 'kaakitham-bullets',
        levels: bulletChars.map((ch, lvl) => ({
          level: lvl,
          format: LevelFormat.BULLET,
          text: ch,
          alignment: AlignmentType.START,
          style: {
            paragraph: {
              indent: { left: 720 * (lvl + 1), hanging: 360 }
            }
          }
        }))
      }
    ];

    const sections = [];
    const pageSizes = {
      A4: [11906, 16838],
      Letter: [12240, 15840],
      Legal: [12240, 20160],
      A5: [8391, 11906]
    };
    const marginPreset = (typeof document !== 'undefined' && document.body && document.body.getAttribute('data-page-margins')) || 'normal';
    const marginTwip = marginPreset === 'narrow' ? 720 : marginPreset === 'wide' ? 1800 : 1440;
    const hfConfig = buildSectionHeadersFooters(docx);

    for (let i = 0; i < currentPages.length; i++) {
      const page = currentPages[i] || {};
      const sectionChildren = [];

      const pageNodes = await convertHtmlToDocxNodes(page.html || '', docx, numberingConfigs, page);
      sectionChildren.push(...pageNodes);

      /* Include floating text boxes if present */
      if (Array.isArray(page.boxes) && page.boxes.length > 0) {
        for (let b = 0; b < page.boxes.length; b++) {
          const box = page.boxes[b];
          const boxDiv = document.createElement('div');
          boxDiv.innerHTML = cleanHtml(box && box.html ? box.html : '');
          const specs = extractInlineSpecs(boxDiv, {}, false);
          if (!specs.length) continue;
          const children = await buildParagraphChildren(specs, docx, { size: 21, color: '0F172A' }, page);
          if (children.length) {
            const borderDef = { style: BorderStyle.DASHED, size: 6, color: '4F46E5', space: 6 };
            sectionChildren.push(new Paragraph({
              children,
              border: { top: borderDef, bottom: borderDef, left: borderDef, right: borderDef },
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'FFFFFF' },
              spacing: { before: 100, after: 120 }
            }));
          }
        }
      }

      /* Include freehand drawing overlay if present */
      if (page.drawing && /^data:image\//i.test(page.drawing)) {
        const drawChildren = await buildParagraphChildren([{ imageSrc: page.drawing }], docx, {}, page);
        if (drawChildren.length) {
          sectionChildren.push(new Paragraph({
            children: drawChildren,
            spacing: { before: 80, after: 120 }
          }));
        }
      }

      if (sectionChildren.length === 0) sectionChildren.push(new Paragraph(''));
      const properties = {};
      if (i > 0 && docx.SectionType && docx.SectionType.NEXT_PAGE) {
        properties.type = docx.SectionType.NEXT_PAGE;
      }
      const setup = page.pageSetup && typeof page.pageSetup === 'object' ? page.pageSetup : {};
      const pageSize = pageSizes[setup.size] || pageSizes.A4;
      let width = pageSize[0];
      let height = pageSize[1];
      if (setup.orientation === 'landscape') [width, height] = [height, width];
      properties.page = {
        size: { width, height },
        margin: { top: marginTwip, bottom: marginTwip, left: marginTwip, right: marginTwip }
      };
      const pageBorder = page.pageBorder;
      if (pageBorder === 'classic' || pageBorder === 'double' || pageBorder === 'accent') {
        const borderStyle = pageBorder === 'double' ? BorderStyle.DOUBLE : BorderStyle.SINGLE;
        const borderColor = pageBorder === 'accent' ? '4F46E5' : '334155';
        const borderSize = pageBorder === 'double' ? 16 : 6;
        const border = {
          style: borderStyle,
          size: pageBorder === 'accent' ? 8 : borderSize,
          color: borderColor,
          space: pageBorder === 'accent' ? 0 : 15
        };
        properties.page.borders = {
          pageBorders: { display: 'allPages', offsetFrom: 'page', zOrder: 'front' },
          ...(pageBorder === 'accent'
            ? {
              pageBorderTop: { ...border, size: 24 },
              pageBorderBottom: border
            }
            : {
              pageBorderTop: border,
              pageBorderRight: border,
              pageBorderBottom: border,
              pageBorderLeft: border
            })
        };
      }
      const columnCount = Math.max(1, Math.min(3, Number(page.mswColumns) || 1));
      if (columnCount > 1) properties.column = { count: columnCount, space: 720, equalWidth: true };
      const sectionEntry = { properties, children: sectionChildren };
      if (hfConfig.headers) sectionEntry.headers = hfConfig.headers;
      if (hfConfig.footers) sectionEntry.footers = hfConfig.footers;
      sections.push(sectionEntry);
    }

    if (sections.length === 0) sections.push({ children: [new Paragraph('')] });

    return new Document({
      title: docTitle,
      creator: 'Kaakitham Studio',
      numbering: {
        config: numberingConfigs
      },
      sections
    });
  }

  async function exportPagesToDOCX(pageList, title) {
    const currentPages = Array.isArray(pageList) ? pageList : [];
    if (!currentPages.length) {
      notify('Create or open a document first');
      return false;
    }
    if (exportInProgress) {
      notify('A Word export is already in progress');
      return false;
    }
    exportInProgress = true;

    try {
      notify('Generating Word (.docx)...');

      const docx = await ensureDocxLib();
      const docTitle = String(title || getDocTitle()).trim().replace(/[\\/:*?"<>|]/g, '_') || 'Kaakitham';
      const doc = await buildDocxDocument(currentPages, docx, docTitle);
      const blob = await docx.Packer.toBlob(doc);
      downloadBlob(blob, `${docTitle}.docx`);
      notify('Word (.docx) exported');
      return true;
    } catch (err) {
      console.error('[Kaakitham DOCX Export]', err);
      const message = err && err.message ? err.message : 'Word (.docx) export failed';
      notify(message);
      return false;
    } finally {
      exportInProgress = false;
    }
  }

  async function exportToDOCX() {
    const activeBridge = window.KaakithamCore && window.KaakithamCore.bridges && typeof window.KaakithamCore.bridges.getActiveWorkspace === 'function'
      ? window.KaakithamCore.bridges.getActiveWorkspace()
      : null;
    const overlay = activeBridge || (typeof window.isWorkspaceOverlayActive === 'function' ? window.isWorkspaceOverlayActive() : null);
    if (overlay) {
      if (window.KaakithamCore && window.KaakithamCore.bridges && typeof window.KaakithamCore.bridges.exportActive === 'function') {
        const res = await window.KaakithamCore.bridges.exportActive('docx');
        if (res && res.handled) return true;
      }
      if (window.KaakithamWordWorkspace && typeof window.KaakithamWordWorkspace.isActive === 'function' && window.KaakithamWordWorkspace.isActive()) {
        await window.KaakithamWordWorkspace.saveDocx();
        return true;
      }
      if (window.KaakithamPptWorkspace && typeof window.KaakithamPptWorkspace.isActive === 'function' && window.KaakithamPptWorkspace.isActive()) {
        notify('Word export is not available while PPT Workspace is active');
        return false;
      }
    }
    const currentPages = getPagesList();
    if (!currentPages.length) {
      notify('Create or open a document first');
      return;
    }
    if (exportInProgress) return;
    if (typeof clearFindMarks === 'function') {
      clearFindMarks();
    }
    return exportPagesToDOCX(currentPages, getDocTitle());
  }

  /* 1. Upgrade Word export item in #exportMenu from .doc -> .docx */
  function upgradeExportMenuItem() {
    const menu = document.getElementById('exportMenu');
    if (!menu) return;
    const items = Array.from(menu.querySelectorAll('.dropdown-item'));
    const wordBtn = items.find(btn => {
      const onclickAttr = btn.getAttribute('onclick') || '';
      const txt = (btn.textContent || '').toLowerCase();
      return onclickAttr.includes('exportToDOCX') || txt.includes('word document');
    });
    if (!wordBtn) return;

    const extSpan = wordBtn.querySelector('.dropdown-ext');
    if (extSpan) {
      extSpan.textContent = '.docx';
    }
    wordBtn.id = wordBtn.id || 'docxExportMenuItem';
  }

  /* 2. Upgrade global exportToDOCX so both #exportMenu onclick and callers use .docx */
  window.exportToDOCX = exportToDOCX;
  window.exportPagesToDOCX = exportPagesToDOCX;

  /* 3. Non-destructively wrap window.buildPaletteCommands */
  const prevBuildPaletteCommands = window.buildPaletteCommands;
  window.buildPaletteCommands = function () {
    if (typeof prevBuildPaletteCommands === 'function') {
      prevBuildPaletteCommands.apply(this, arguments);
    }
    if (typeof paletteItems !== 'undefined' && Array.isArray(paletteItems)) {
      const existing = paletteItems.find(
        item => item && (item.label === 'Export as Word (.doc)' || item.label === 'Export as Word (.docx)')
      );
      if (existing) {
        existing.label = 'Export as Word (.docx)';
        existing.run = () => exportToDOCX();
      } else {
        paletteItems.push({
          label: 'Export as Word (.docx)',
          kbd: '',
          run: () => exportToDOCX()
        });
      }
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', upgradeExportMenuItem);
  } else {
    upgradeExportMenuItem();
  }
})();
