/* Kaakitham PowerPoint (.pptx) Exporter via PptxGenJS
   Load AFTER kaakitham-pdf-pro.js, before </body>:
   <script src="kaakitham-pptx-export.js"></script> */
(function () {
  'use strict';

  const PPTX_CDN_URL = 'https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js';
  const SLIDE_W = 10.0;
  const SLIDE_H = 5.625;
  const MARGIN_X = 0.6;
  const CONTENT_W = SLIDE_W - MARGIN_X * 2;
  const START_Y = 0.48;
  const DEFAULT_FONT = 'Calibri';
  const CODE_FONT = 'Courier New';

  /* Exact colors matching .slide-theme-* CSS rules in Kaakitham.html */
  const SLIDE_THEMES = {
    clean: {
      bg: 'FFFFFF',
      titleColor: '0F172A',
      bodyColor: '0F172A',
      mutedColor: '475569',
      accentColor: '4F46E5',
      tableHeaderBg: 'F1F5F9',
      tableHeaderColor: '0F172A',
      tableRowAltBg: 'F8FAFC',
      tableBorder: 'CBD5E1',
      codeBg: 'F1F5F9',
      quoteBg: 'EEF2FF'
    },
    midnight: {
      bg: '0F172A',
      titleColor: 'A5B4FC',
      bodyColor: 'F8FAFC',
      mutedColor: 'CBD5E1',
      accentColor: '818CF8',
      tableHeaderBg: '1E293B',
      tableHeaderColor: 'A5B4FC',
      tableRowAltBg: '172033',
      tableBorder: '334155',
      codeBg: '1E293B',
      quoteBg: '1E293B'
    },
    indigo: {
      bg: '312E81',
      titleColor: 'E0E7FF',
      bodyColor: 'FFFFFF',
      mutedColor: 'E0E7FF',
      accentColor: 'A5B4FC',
      tableHeaderBg: '4338CA',
      tableHeaderColor: 'FFFFFF',
      tableRowAltBg: '3730A3',
      tableBorder: '6366F1',
      codeBg: '3730A3',
      quoteBg: '3730A3'
    },
    sunset: {
      bg: 'FFF7ED',
      titleColor: 'C2410C',
      bodyColor: '431407',
      mutedColor: '9A3412',
      accentColor: 'EA580C',
      tableHeaderBg: 'FFEDD5',
      tableHeaderColor: 'C2410C',
      tableRowAltBg: 'FFFBEB',
      tableBorder: 'FDBA74',
      codeBg: 'FFEDD5',
      quoteBg: 'FFEDD5'
    },
    emerald: {
      bg: '064E3B',
      titleColor: 'A7F3D0',
      bodyColor: 'ECFDF5',
      mutedColor: 'D1FAE5',
      accentColor: '34D399',
      tableHeaderBg: '047857',
      tableHeaderColor: 'ECFDF5',
      tableRowAltBg: '065F46',
      tableBorder: '10B981',
      codeBg: '065F46',
      quoteBg: '065F46'
    },
    cream: {
      bg: 'FEFCE8',
      titleColor: '854D0E',
      bodyColor: '1C1917',
      mutedColor: '57534E',
      accentColor: 'CA8A04',
      tableHeaderBg: 'FEF08A',
      tableHeaderColor: '854D0E',
      tableRowAltBg: 'FEF9C3',
      tableBorder: 'D6D3D1',
      codeBg: 'FEF9C3',
      quoteBg: 'FEF9C3'
    }
  };

  let pptxLoadPromise = null;
  let exportInProgress = false;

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
    if (typeof stripFindMarks === 'function') {
      cleaned = stripFindMarks(cleaned);
    }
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

  function ensurePptxGenJS() {
    if (typeof window.PptxGenJS === 'function') {
      return Promise.resolve(window.PptxGenJS);
    }
    if (pptxLoadPromise) return pptxLoadPromise;

    pptxLoadPromise = new Promise((resolve, reject) => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        pptxLoadPromise = null;
        reject(new Error('Offline: connect to the internet to load PowerPoint exporter'));
        return;
      }

      const existing = Array.from(document.querySelectorAll('script[src]')).find(
        s => s.src === PPTX_CDN_URL || s.getAttribute('src') === PPTX_CDN_URL
      );

      if (existing) {
        existing.addEventListener('load', () => {
          if (typeof window.PptxGenJS === 'function') {
            resolve(window.PptxGenJS);
          } else {
            pptxLoadPromise = null;
            reject(new Error('PptxGenJS failed to initialize'));
          }
        }, { once: true });
        existing.addEventListener('error', () => {
          pptxLoadPromise = null;
          reject(new Error('Failed to load PowerPoint library (CDN blocked or offline)'));
        }, { once: true });
        return;
      }

      const script = document.createElement('script');
      script.src = PPTX_CDN_URL;
      script.async = true;

      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        pptxLoadPromise = null;
        reject(new Error('Timed out loading PowerPoint library from CDN'));
      }, 20000);

      script.onload = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (typeof window.PptxGenJS === 'function') {
          resolve(window.PptxGenJS);
        } else {
          pptxLoadPromise = null;
          reject(new Error('PptxGenJS loaded but window.PptxGenJS is missing'));
        }
      };

      script.onerror = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        script.remove();
        pptxLoadPromise = null;
        reject(new Error('Failed to load PowerPoint library (offline or CDN blocked)'));
      };

      document.head.appendChild(script);
    });

    return pptxLoadPromise;
  }

  let colorProbeCtx = null;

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

    const rgbMatch = raw.match(/rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i);
    if (rgbMatch) {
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

  function getTextAlign(el) {
    if (!el || el.nodeType !== 1) return undefined;
    const align = (el.style && el.style.textAlign) || el.getAttribute('align') || '';
    const norm = align.toLowerCase().trim();
    if (norm === 'center' || norm === 'right' || norm === 'left' || norm === 'justify') {
      return norm;
    }
    return undefined;
  }

  function cloneRuns(runs) {
    return runs.map(r => ({
      text: r.text,
      options: Object.assign({}, r.options)
    }));
  }

  function trimRuns(runs) {
    const out = cloneRuns(runs).filter(r => r.text !== '' || (r.options && r.options.breakLine));
    while (out.length && !out[0].options.breakLine && /^\s+$/.test(out[0].text)) {
      out.shift();
    }
    while (out.length && !out[out.length - 1].options.breakLine && /^\s+$/.test(out[out.length - 1].text)) {
      out.pop();
    }
    if (out.length && typeof out[0].text === 'string') {
      out[0].text = out[0].text.replace(/^\s+/, '');
    }
    if (out.length && typeof out[out.length - 1].text === 'string') {
      out[out.length - 1].text = out[out.length - 1].text.replace(/\s+$/, '');
    }
    return out.filter(r => r.text !== '' || (r.options && r.options.breakLine));
  }

  function runsPlainText(runs) {
    return runs.map(r => (r.options && r.options.breakLine ? (r.text || '') + '\n' : r.text || '')).join('');
  }

  function extractInlineRuns(node, styleState, imgsOut, preserveWhitespace) {
    const runs = [];
    const baseState = styleState || {};

    function walk(curr, state) {
      if (!curr) return;
      if (curr.nodeType === 3) {
        let val = curr.nodeValue || '';
        if (!preserveWhitespace) {
          val = val.replace(/\s+/g, ' ');
        }
        if (val) {
          const opts = {};
          if (state.bold) opts.bold = true;
          if (state.italic) opts.italic = true;
          if (state.underline) opts.underline = { style: 'sng' };
          if (state.strike) opts.strike = true;
          if (state.fontFace) opts.fontFace = state.fontFace;
          if (state.color) opts.color = state.color;
          if (state.hyperlink) opts.hyperlink = { url: state.hyperlink };
          runs.push({ text: val, options: opts });
        }
        return;
      }

      if (curr.nodeType !== 1) return;
      const tag = curr.tagName.toUpperCase();

      if (tag === 'BR') {
        runs.push({ text: '', options: { breakLine: true } });
        return;
      }

      if (tag === 'IMG') {
        if (imgsOut && curr.getAttribute('src')) {
          imgsOut.push({
            src: curr.getAttribute('src'),
            alt: curr.getAttribute('alt') || ''
          });
        }
        return;
      }

      const nextState = Object.assign({}, state);
      if (tag === 'STRONG' || tag === 'B') nextState.bold = true;
      if (tag === 'EM' || tag === 'I') nextState.italic = true;
      if (tag === 'U') nextState.underline = true;
      if (tag === 'S' || tag === 'STRIKE' || tag === 'DEL') nextState.strike = true;
      if (tag === 'CODE') nextState.fontFace = CODE_FONT;

      if (tag === 'A') {
        const href = curr.getAttribute('href') || '';
        if (/^(https?:|mailto:)/i.test(href)) {
          nextState.hyperlink = href;
          nextState.underline = true;
        }
      }

      if (curr.style) {
        const fw = curr.style.fontWeight;
        if (fw === 'bold' || Number(fw) >= 600) nextState.bold = true;
        if (curr.style.fontStyle === 'italic') nextState.italic = true;
        if (curr.style.textDecoration && curr.style.textDecoration.includes('underline')) {
          nextState.underline = true;
        }
        if (curr.style.textDecoration && curr.style.textDecoration.includes('line-through')) {
          nextState.strike = true;
        }
        const c = toHex6(curr.style.color, null);
        if (c) nextState.color = c;
      }
      if (tag === 'FONT' && curr.getAttribute('color')) {
        const c = toHex6(curr.getAttribute('color'), null);
        if (c) nextState.color = c;
      }

      Array.from(curr.childNodes).forEach(child => walk(child, nextState));
    }

    walk(node, baseState);
    return trimRuns(runs);
  }

  function extractListItems(listEl, ordered, level) {
    const items = [];
    const indentLevel = Math.min(4, level || 0);
    Array.from(listEl.children).forEach(child => {
      if (child.tagName && child.tagName.toUpperCase() === 'LI') {
        const nestedLists = [];
        const clone = child.cloneNode(true);
        Array.from(clone.children).forEach(sub => {
          const st = sub.tagName ? sub.tagName.toUpperCase() : '';
          if (st === 'UL' || st === 'OL') {
            nestedLists.push({ el: sub, ordered: st === 'OL' });
            sub.remove();
          }
        });
        const imgs = [];
        const runs = extractInlineRuns(clone, {}, imgs, false);
        if (runs.length > 0) {
          items.push({ runs, ordered, indentLevel });
        }
        imgs.forEach(img => items.push({ imageOnly: img }));
        nestedLists.forEach(nl => {
          items.push(...extractListItems(nl.el, nl.ordered, indentLevel + 1));
        });
      }
    });
    return items;
  }

  function extractTableRows(tableEl) {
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
      if (!cells.length) return;
      const rowCells = cells.map(cell => {
        const ct = cell.tagName.toUpperCase();
        const runs = extractInlineRuns(cell, {}, null, false);
        const text = runsPlainText(runs).trim();
        return {
          text,
          runs,
          isHeader: ct === 'TH' || inThead || (rowIdx === 0 && cells.every(c => c.tagName.toUpperCase() === 'TH')),
          align: getTextAlign(cell) || 'left'
        };
      });
      rows.push(rowCells);
    });

    return rows;
  }

  const BLOCK_TAGS = new Set([
    'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
    'P', 'DIV', 'UL', 'OL', 'TABLE', 'BLOCKQUOTE', 'PRE', 'HR', 'SECTION', 'ARTICLE'
  ]);

  function hasBlockChild(el) {
    return Array.from(el.children).some(c => c.tagName && BLOCK_TAGS.has(c.tagName.toUpperCase()));
  }

  function collectBlocks(root) {
    const blocks = [];
    let inlineBuffer = [];

    function flushInlineBuffer() {
      if (!inlineBuffer.length) return;
      const wrapper = document.createElement('div');
      inlineBuffer.forEach(n => wrapper.appendChild(n.cloneNode(true)));
      inlineBuffer = [];
      const imgs = [];
      const runs = extractInlineRuns(wrapper, {}, imgs, false);
      if (runs.length) {
        blocks.push({ type: 'paragraph', runs });
      }
      imgs.forEach(img => blocks.push({ type: 'image', src: img.src, alt: img.alt }));
    }

    function walkContainer(container) {
      Array.from(container.childNodes).forEach(node => {
        if (node.nodeType === 3) {
          if ((node.nodeValue || '').trim()) {
            inlineBuffer.push(node);
          }
          return;
        }
        if (node.nodeType !== 1) return;

        const tag = node.tagName.toUpperCase();
        if (!BLOCK_TAGS.has(tag) && tag !== 'IMG') {
          inlineBuffer.push(node);
          return;
        }

        flushInlineBuffer();

        if (tag === 'IMG') {
          const src = node.getAttribute('src');
          if (src) blocks.push({ type: 'image', src, alt: node.getAttribute('alt') || '' });
          return;
        }

        if (tag === 'HR') {
          blocks.push({ type: 'hr' });
          return;
        }

        if (tag === 'H1' || tag === 'H2' || tag === 'H3' || tag === 'H4' || tag === 'H5' || tag === 'H6') {
          const level = Math.min(3, Number(tag.slice(1)));
          const imgs = [];
          const runs = extractInlineRuns(node, { bold: true }, imgs, false);
          if (runs.length) {
            blocks.push({ type: 'heading', level, runs, align: getTextAlign(node) });
          }
          imgs.forEach(img => blocks.push({ type: 'image', src: img.src, alt: img.alt }));
          return;
        }

        if (tag === 'UL' || tag === 'OL') {
          const rawItems = extractListItems(node, tag === 'OL', 0);
          let currentList = [];
          const flushList = () => {
            if (currentList.length) {
              blocks.push({ type: 'list', items: currentList });
              currentList = [];
            }
          };
          rawItems.forEach(it => {
            if (it.imageOnly) {
              flushList();
              blocks.push({ type: 'image', src: it.imageOnly.src, alt: it.imageOnly.alt });
            } else {
              currentList.push(it);
            }
          });
          flushList();
          return;
        }

        if (tag === 'TABLE') {
          const rows = extractTableRows(node);
          if (rows.length) blocks.push({ type: 'table', rows });
          return;
        }

        if (tag === 'PRE') {
          const codeText = (node.textContent || '').replace(/\r\n/g, '\n').trim();
          if (codeText) blocks.push({ type: 'pre', text: codeText });
          return;
        }

        if (tag === 'BLOCKQUOTE') {
          const imgs = [];
          const runs = extractInlineRuns(node, { italic: true }, imgs, false);
          if (runs.length) blocks.push({ type: 'blockquote', runs, align: getTextAlign(node) });
          imgs.forEach(img => blocks.push({ type: 'image', src: img.src, alt: img.alt }));
          return;
        }

        if ((tag === 'DIV' || tag === 'SECTION' || tag === 'ARTICLE') && hasBlockChild(node)) {
          walkContainer(node);
          return;
        }

        /* P or leaf DIV */
        const imgs = [];
        const runs = extractInlineRuns(node, {}, imgs, false);
        if (runs.length) {
          blocks.push({ type: 'paragraph', runs, align: getTextAlign(node) });
        }
        imgs.forEach(img => blocks.push({ type: 'image', src: img.src, alt: img.alt }));
      });

      flushInlineBuffer();
    }

    walkContainer(root);
    return blocks;
  }

  function estimateTextHeight(text, fontSizePt, widthIn, lineHeightMult, extraPad) {
    const mult = lineHeightMult || 1.32;
    const avgCharWidthIn = (fontSizePt * 0.52) / 72;
    const charsPerLine = Math.max(12, Math.floor(widthIn / avgCharWidthIn));
    const lines = String(text || '').split('\n');
    let totalLines = 0;
    lines.forEach(line => {
      totalLines += Math.max(1, Math.ceil(line.length / charsPerLine));
    });
    const lineH = (fontSizePt * mult) / 72;
    return +(totalLines * lineH + (extraPad || 0.12)).toFixed(3);
  }

  function loadImageMetrics(src) {
    return new Promise(resolve => {
      if (!src) {
        resolve(null);
        return;
      }
      const img = new Image();
      if (/^https?:/i.test(src)) {
        img.crossOrigin = 'anonymous';
      }
      const timer = setTimeout(() => resolve(null), 4000);
      img.onload = () => {
        clearTimeout(timer);
        const w = img.naturalWidth || 400;
        const h = img.naturalHeight || 300;
        let dataUrl = src;
        if (/^data:image\/(svg\+xml|webp)/i.test(src)) {
          try {
            const c = document.createElement('canvas');
            c.width = w;
            c.height = h;
            const ctx = c.getContext('2d');
            ctx.drawImage(img, 0, 0, w, h);
            dataUrl = c.toDataURL('image/png');
          } catch (_) {
            /* fall back to original src */
          }
        }
        resolve({ src: dataUrl, width: w, height: h });
      };
      img.onerror = () => {
        clearTimeout(timer);
        resolve(null);
      };
      img.src = src;
    });
  }

  function applyBaseRunDefaults(runs, defaults) {
    return runs.map(r => ({
      text: r.text,
      options: Object.assign({}, defaults, r.options)
    }));
  }

  function isCoverSlide(blocks, page) {
    if (!page.isSlide) return false;
    if (Array.isArray(page.boxes) && page.boxes.length > 0) return false;
    if (page.drawing) return false;
    if (blocks.length === 1 && blocks[0].type === 'heading' && blocks[0].level === 1) return true;
    if (
      blocks.length === 2 &&
      blocks[0].type === 'heading' &&
      blocks[0].level === 1 &&
      blocks[1].type === 'paragraph' &&
      runsPlainText(blocks[1].runs).length < 180
    ) {
      return true;
    }
    return false;
  }

  function slideHeight(page) {
    return page && page.isSlide && page.slideSize === 'standard' ? 7.5 : SLIDE_H;
  }

  function normalizedColor(value, fallback) {
    const color = String(value || '');
    return /^#[0-9a-f]{6}$/i.test(color) ? color.slice(1).toUpperCase() : fallback;
  }

  function svgToPngData(svg, width, height) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');
        if (!context) {
          reject(new Error('Could not create an image canvas for PowerPoint export'));
          return;
        }
        context.drawImage(image, 0, 0, width, height);
        try {
          resolve(canvas.toDataURL('image/png'));
        } catch (error) {
          reject(error);
        }
      };
      image.onerror = () => reject(new Error('Could not render a slide graphic for PowerPoint export'));
      image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    });
  }

  async function resolveSlideBackground(page, height) {
    const background = page && page.bgStyle;
    if (!background || typeof background !== 'object') return null;
    if (background.type === 'solid') {
      return { type: 'solid', color: normalizedColor(background.color, 'FFFFFF') };
    }
    if (background.type === 'image' && /^data:image\/(png|jpe?g|webp);base64,/i.test(background.dataUrl || '')) {
      return { type: 'image', data: background.dataUrl };
    }
    if (background.type === 'gradient') {
      const from = `#${normalizedColor(background.from, '312E81')}`;
      const to = `#${normalizedColor(background.to, '4F46E5')}`;
      const angle = Math.max(0, Math.min(360, Number(background.angle) || 135));
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="${Math.round(1920 * height / SLIDE_W)}"><defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%" gradientTransform="rotate(${angle} .5 .5)"><stop offset="0%" stop-color="${from}"/><stop offset="100%" stop-color="${to}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`;
      return { type: 'image', data: await svgToPngData(svg, 1920, Math.round(1920 * height / SLIDE_W)) };
    }
    return null;
  }

  function boxHtmlText(html) {
    const element = document.createElement('div');
    element.innerHTML = cleanHtml(html || '');
    return (element.innerText || element.textContent || '').trim();
  }

  async function exportSlideBox(pptx, slide, page, box, slideH) {
    const refW = page.isSlide ? 960 : 794;
    const refH = page.isSlide ? (page.slideSize === 'standard' ? 720 : 540) : 1123;
    const scaleX = SLIDE_W / refW;
    const scaleY = slideH / refH;
    const left = Math.max(0, Number(box.left) || 0);
    const top = Math.max(0, Number(box.top) || 0);
    const width = Math.max(32, Number(box.width) || 220);
    const height = Math.max(12, Number(box.height) || 90);
    const x = Math.max(0, Math.min(SLIDE_W - 0.2, left * scaleX));
    const y = Math.max(0, Math.min(slideH - 0.15, top * scaleY));
    const w = Math.max(0.2, Math.min(SLIDE_W - x, width * scaleX));
    const h = Math.max(0.08, Math.min(slideH - y, height * scaleY));

    if (box.kind === 'chart' && box.chart && window.KaakithamMsPpt) {
      const svg = window.KaakithamMsPpt.renderChartSvg(box.chart);
      const data = await svgToPngData(svg, 1440, Math.max(600, Math.round(1440 * h / w)));
      slide.addImage({ data, x, y, w, h });
      return;
    }

    if (box.kind === 'smartart' && box.smartart && window.KaakithamMsPpt && typeof window.KaakithamMsPpt.renderSmartArtSvg === 'function') {
      const svg = window.KaakithamMsPpt.renderSmartArtSvg(box.smartart);
      const data = await svgToPngData(svg, 1520, Math.max(520, Math.round(1520 * h / w)));
      slide.addImage({ data, x, y, w, h });
      return;
    }

    if (box.kind === 'shape') {
      const shapes = pptx.ShapeType || {};
      if (box.shapeType === 'merged' && box.mergedSvg) {
        const data = await svgToPngData(box.mergedSvg, 1200, Math.max(400, Math.round(1200 * h / w)));
        slide.addImage({ data, x, y, w, h });
      } else if (box.shapeType === 'semi-circle' && window.KaakithamMsPpt && typeof window.KaakithamMsPpt.renderVectorShapeSvg === 'function') {
        const svg = window.KaakithamMsPpt.renderVectorShapeSvg(box);
        const data = await svgToPngData(svg, 1200, Math.max(400, Math.round(1200 * h / w)));
        slide.addImage({ data, x, y, w, h });
      } else {
        const typeByName = {
          rectangle: shapes.rect || 'rect',
          'rounded-card': shapes.roundRect || shapes.roundRect1 || 'roundRect',
          circle: shapes.ellipse || 'ellipse',
          triangle: shapes.triangle || 'triangle',
          diamond: shapes.diamond || 'diamond',
          pentagon: shapes.pentagon || 'pentagon',
          hexagon: shapes.hexagon || 'hexagon',
          star: shapes.star5 || 'star5',
          plus: shapes.mathPlus || shapes.plus || 'mathPlus',
          'arrow-right': shapes.rightArrow || 'rightArrow',
          callout: shapes.wedgeRoundRectCallout || shapes.wedgeRectCallout || shapes.roundRect || 'roundRect',
          divider: shapes.line || 'line'
        };
        const shapeType = typeByName[box.shapeType] || shapes.rect || 'rect';
        const fill = normalizedColor(box.fill, 'EEF2FF');
        const line = normalizedColor(box.border, '4F46E5');
        const isDivider = box.shapeType === 'divider';
        slide.addShape(shapeType, {
          x,
          y,
          w,
          h: isDivider ? 0 : h,
          fill: { color: fill, transparency: isDivider ? 100 : 0 },
          line: { color: line, width: isDivider ? 2 : 1.2, transparency: isDivider ? 0 : 0 }
        });
      }
      const text = boxHtmlText(box.html);
      const isDivider = box.shapeType === 'divider';
      if (text && !isDivider) {
        slide.addText(text, {
          x: x + 0.08,
          y: y + 0.04,
          w: Math.max(0.1, w - 0.16),
          h: Math.max(0.1, h - 0.08),
          fontFace: DEFAULT_FONT,
          fontSize: 13,
          color: normalizedColor(box.textColor, '0F172A'),
          align: 'center',
          valign: 'mid',
          margin: 0.04,
          breakLine: false
        });
      }
      return;
    }

    const boxTmp = document.createElement('div');
    boxTmp.innerHTML = cleanHtml(box && box.html ? box.html : '');
    const runs = applyBaseRunDefaults(
      extractInlineRuns(boxTmp, {}, null, false),
      { fontFace: DEFAULT_FONT, fontSize: 12, color: '0F172A' }
    );
    if (!runs.length) return;
    slide.addText(runs, {
      x,
      y,
      w,
      h,
      valign: 'top',
      fill: { color: 'FFFFFF', transparency: 5 },
      line: { color: '4F46E5', width: 1, dashType: 'dash' },
      margin: [4, 6, 4, 6]
    });
  }

  function normalizeExportAnim(raw) {
    const val = String(raw || '').trim().toLowerCase();
    if (val === 'fade' || val === 'appear') return 'fade-in';
    if (val === 'fly-up') return 'fly-in';
    if (val === 'zoom') return 'zoom-in';
    if (['fade-in', 'fly-in', 'zoom-in', 'wipe', 'bounce', 'stagger-bullets'].includes(val)) return val;
    return 'none';
  }

  const PPTX_ANIMATION_MAP = {
    'fade-in': { presetID: 10, presetSubtype: 0, filter: 'fade', dur: 500, motion: null },
    'fly-in': { presetID: 2, presetSubtype: 4, filter: 'fade', dur: 550, motion: 'fly-in' },
    'zoom-in': { presetID: 23, presetSubtype: 0, filter: 'dissolve', dur: 520, motion: 'zoom-in' },
    wipe: { presetID: 22, presetSubtype: 8, filter: 'wipe(right)', dur: 520, motion: null },
    bounce: { presetID: 26, presetSubtype: 0, filter: 'plus(out)', dur: 650, motion: 'bounce' },
    'stagger-bullets': { presetID: 10, presetSubtype: 0, filter: 'fade', dur: 450, motion: null }
  };

  function getExportTransitionXml(specOrName) {
    const spec = typeof specOrName === 'object' && specOrName ? specOrName : { transition: specOrName };
    const name = spec.transition || 'none';
    if (!name || name === 'none') return null;
    const dur = Number(spec.transitionDuration) || 0.5;
    const spd = dur <= 0.35 ? 'fast' : (dur >= 0.85 ? 'slow' : 'med');
    const advSec = Number(spec.advanceAfter) || 0;
    const advAttr = advSec > 0 ? ` advTm="${Math.round(advSec * 1000)}"` : '';
    let inner = '';
    switch (name) {
      case 'fade':
        inner = '<p:fade/>';
        break;
      case 'push':
        inner = '<p:push dir="l"/>';
        break;
      case 'wipe':
        inner = '<p:wipe dir="r"/>';
        break;
      case 'slide-left':
      case 'slide':
        inner = '<p:cover dir="l"/>';
        break;
      case 'split':
        inner = '<p:split orient="horz" dir="out"/>';
        break;
      case 'dissolve':
        inner = '<p:dissolve/>';
        break;
      case 'zoom':
        inner = '<p:zoom dir="out"/>';
        break;
      case 'flip':
        inner = '<p:wedge/>';
        break;
      default:
        return null;
    }
    return `<p:transition spd="${spd}"${advAttr}>${inner}</p:transition>`;
  }

  function isExportChromeShape(block, tag) {
    if (tag !== 'p:sp') return false;
    if (/<p:ph\b[^>]*type="sldNum"/i.test(block)) return true;
    if (/<a:prstGeom\b[^>]*prst="line"/i.test(block) && !/<a:t\b/.test(block)) return true;
    if (!/<a:t\b/.test(block)) {
      const offZero = /<a:off\b[^>]*x="0"[^>]*y="0"/.test(block);
      const extMatch = block.match(/<a:ext\b[^>]*cx="(\d+)"[^>]*cy="(\d+)"/);
      if (offZero && extMatch && (Number(extMatch[1]) <= 220000 || Number(extMatch[2]) <= 120000)) {
        return true;
      }
    }
    const yMatch = block.match(/<a:off\b[^>]*\by="(\d+)"/);
    if (yMatch && Number(yMatch[1]) >= 4600000 && /sz="9[05]0"/.test(block)) return true;
    return false;
  }

  function extractPptxContentTargets(slideXml) {
    const allTargets = [];
    const contentTargets = [];
    const blockRegex = /<(p:sp|p:pic|p:graphicFrame)\b[\s\S]*?<\/\1>/g;
    let match;
    while ((match = blockRegex.exec(String(slideXml || ''))) !== null) {
      const block = match[0];
      const tag = match[1];
      if (/<p:ph\b[^>]*type="sldNum"/i.test(block)) continue;
      const idMatch = block.match(/<p:(?:nvSpPr|nvPicPr|nvGraphicFramePr)\b[\s\S]*?<p:cNvPr\b[^>]*\bid="(\d+)"/);
      if (!idMatch) continue;
      const spid = Number(idMatch[1]);
      if (!Number.isInteger(spid) || spid <= 1) continue;
      const pCount = (block.match(/<a:p\b/g) || []).length;
      const entry = { spid, tag, pCount };
      allTargets.push(entry);
      if (!isExportChromeShape(block, tag)) {
        contentTargets.push(entry);
      }
    }
    return contentTargets.length ? contentTargets : allTargets;
  }

  function buildExportMotionXml(preset, tgtXml, allocId) {
    if (preset.motion === 'fly-in') {
      const id = allocId();
      return (
        `<p:anim calcmode="lin" valueType="num"><p:cBhvr additive="base">` +
        `<p:cTn id="${id}" dur="${preset.dur}" fill="hold"/>${tgtXml}` +
        `<p:attrNameLst><p:attrName>ppt_y</p:attrName></p:attrNameLst></p:cBhvr>` +
        `<p:tavLst><p:tav tm="0"><p:val><p:strVal val="1+#ppt_h/2"/></p:val></p:tav>` +
        `<p:tav tm="100000"><p:val><p:strVal val="#ppt_y"/></p:val></p:tav></p:tavLst></p:anim>`
      );
    }
    if (preset.motion === 'zoom-in') {
      const wId = allocId();
      const hId = allocId();
      return (
        `<p:anim calcmode="lin" valueType="num"><p:cBhvr additive="base">` +
        `<p:cTn id="${wId}" dur="${preset.dur}" fill="hold"/>${tgtXml}` +
        `<p:attrNameLst><p:attrName>ppt_w</p:attrName></p:attrNameLst></p:cBhvr>` +
        `<p:tavLst><p:tav tm="0"><p:val><p:strVal val="0.25*#ppt_w"/></p:val></p:tav>` +
        `<p:tav tm="100000"><p:val><p:strVal val="#ppt_w"/></p:val></p:tav></p:tavLst></p:anim>` +
        `<p:anim calcmode="lin" valueType="num"><p:cBhvr additive="base">` +
        `<p:cTn id="${hId}" dur="${preset.dur}" fill="hold"/>${tgtXml}` +
        `<p:attrNameLst><p:attrName>ppt_h</p:attrName></p:attrNameLst></p:cBhvr>` +
        `<p:tavLst><p:tav tm="0"><p:val><p:strVal val="0.25*#ppt_h"/></p:val></p:tav>` +
        `<p:tav tm="100000"><p:val><p:strVal val="#ppt_h"/></p:val></p:tav></p:tavLst></p:anim>`
      );
    }
    if (preset.motion === 'bounce') {
      const id = allocId();
      return (
        `<p:anim calcmode="lin" valueType="num"><p:cBhvr additive="base">` +
        `<p:cTn id="${id}" dur="${preset.dur}" fill="hold"/>${tgtXml}` +
        `<p:attrNameLst><p:attrName>ppt_y</p:attrName></p:attrNameLst></p:cBhvr>` +
        `<p:tavLst><p:tav tm="0"><p:val><p:strVal val="#ppt_y-0.14"/></p:val></p:tav>` +
        `<p:tav tm="45000"><p:val><p:strVal val="#ppt_y"/></p:val></p:tav>` +
        `<p:tav tm="72000"><p:val><p:strVal val="#ppt_y-0.05"/></p:val></p:tav>` +
        `<p:tav tm="100000"><p:val><p:strVal val="#ppt_y"/></p:val></p:tav></p:tavLst></p:anim>`
      );
    }
    return '';
  }

  function buildExportEffectParXml(preset, tgtXml, nodeType, delayMs, allocId) {
    const effId = allocId();
    const setId = allocId();
    const animId = allocId();
    const motionXml = buildExportMotionXml(preset, tgtXml, allocId);
    return (
      `<p:par><p:cTn id="${effId}" presetID="${preset.presetID}" presetClass="entr" presetSubtype="${preset.presetSubtype}" fill="hold" grpId="0" nodeType="${nodeType}">` +
      `<p:stCondLst><p:cond delay="${delayMs}"/></p:stCondLst><p:childTnLst>` +
      `<p:set><p:cBhvr><p:cTn id="${setId}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn>${tgtXml}<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="visible"/></p:to></p:set>` +
      `<p:animEffect transition="in" filter="${preset.filter}"><p:cBhvr><p:cTn id="${animId}" dur="${preset.dur}"/>${tgtXml}</p:cBhvr></p:animEffect>` +
      motionXml +
      `</p:childTnLst></p:cTn></p:par>`
    );
  }

  function buildExportTimingXml(slideXml, animName, staggerBullets) {
    const normalized = normalizeExportAnim(animName);
    if (normalized === 'none') return null;
    const preset = PPTX_ANIMATION_MAP[normalized];
    if (!preset) return null;
    const targets = extractPptxContentTargets(slideXml);
    if (!targets.length) return null;

    const isStagger = staggerBullets || normalized === 'stagger-bullets';
    let nextCtnId = 3;
    const allocId = () => nextCtnId++;
    const mainSeqPars = [];
    const bldEntries = [];

    if (isStagger) {
      for (const target of targets) {
        const useParagraphStagger = target.tag === 'p:sp' && target.pCount > 1;
        if (useParagraphStagger) {
          bldEntries.push(`<p:bldP spid="${target.spid}" grpId="0" build="byParagraph"/>`);
          for (let pIdx = 0; pIdx < target.pCount; pIdx++) {
            const outerId = allocId();
            const wrapId = allocId();
            const tgtXml = `<p:spTgt spid="${target.spid}"><p:txEl><p:pRg st="${pIdx}" end="${pIdx}"/></p:txEl></p:spTgt>`;
            const effXml = buildExportEffectParXml(preset, tgtXml, 'clickEffect', 0, allocId);
            mainSeqPars.push(
              `<p:par><p:cTn id="${outerId}" fill="hold"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst><p:childTnLst>` +
              `<p:par><p:cTn id="${wrapId}" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>${effXml}</p:childTnLst></p:cTn></p:par>` +
              `</p:childTnLst></p:cTn></p:par>`
            );
          }
        } else {
          bldEntries.push(`<p:bldP spid="${target.spid}" grpId="0"/>`);
          const outerId = allocId();
          const wrapId = allocId();
          const tgtXml = `<p:spTgt spid="${target.spid}"/>`;
          const effXml = buildExportEffectParXml(preset, tgtXml, 'clickEffect', 0, allocId);
          mainSeqPars.push(
            `<p:par><p:cTn id="${outerId}" fill="hold"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst><p:childTnLst>` +
            `<p:par><p:cTn id="${wrapId}" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>${effXml}</p:childTnLst></p:cTn></p:par>` +
            `</p:childTnLst></p:cTn></p:par>`
          );
        }
      }
    } else {
      const outerId = allocId();
      const wrapId = allocId();
      const effectPars = [];
      targets.forEach((target, idx) => {
        bldEntries.push(`<p:bldP spid="${target.spid}" grpId="0"/>`);
        const tgtXml = `<p:spTgt spid="${target.spid}"/>`;
        const nodeType = idx === 0 ? 'clickEffect' : 'withEffect';
        const delayMs = idx === 0 ? 0 : Math.min(480, idx * 80);
        effectPars.push(buildExportEffectParXml(preset, tgtXml, nodeType, delayMs, allocId));
      });
      mainSeqPars.push(
        `<p:par><p:cTn id="${outerId}" fill="hold"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst><p:childTnLst>` +
        `<p:par><p:cTn id="${wrapId}" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>${effectPars.join('')}</p:childTnLst></p:cTn></p:par>` +
        `</p:childTnLst></p:cTn></p:par>`
      );
    }

    return (
      `<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>` +
      `<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>${mainSeqPars.join('')}</p:childTnLst></p:cTn>` +
      `<p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>` +
      `<p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst>` +
      `</p:seq></p:childTnLst></p:cTn></p:par></p:tnLst><p:bldLst>${bldEntries.join('')}</p:bldLst></p:timing>`
    );
  }

  async function postProcessPptxBlob(blob, slideSpecs) {
    if (typeof window.JSZip !== 'function') return blob;
    const needsTiming = slideSpecs.some(spec => spec && (normalizeExportAnim(spec.animation) !== 'none' || getExportTransitionXml(spec)));
    if (!needsTiming) return blob;
    const zip = await window.JSZip.loadAsync(blob);
    for (let i = 0; i < slideSpecs.length; i++) {
      const spec = slideSpecs[i];
      if (!spec) continue;
      const slidePath = `ppt/slides/slide${i + 1}.xml`;
      const entry = zip.file(slidePath);
      if (!entry) continue;
      let xml = await entry.async('string');
      const transXml = getExportTransitionXml(spec);
      if (transXml && !xml.includes('<p:transition')) {
        xml = xml.replace('</p:sld>', `${transXml}</p:sld>`);
      }
      const timingXml = buildExportTimingXml(xml, spec.animation, spec.staggerBullets);
      if (timingXml && !xml.includes('<p:timing')) {
        xml = xml.replace('</p:sld>', `${timingXml}</p:sld>`);
      }
      zip.file(slidePath, xml);
    }
    return zip.generateAsync({
      type: 'blob',
      mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 }
    });
  }

  function saveExportBlob(blob, fileName) {
    if (typeof triggerBlobDownload === 'function') {
      triggerBlobDownload(blob, fileName);
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function renderPageToSlides(pptx, page, slideIndex, exportedSlideSpecs) {
    const slideH = slideHeight(page);
    const master = window.KaakithamMsPpt && typeof window.KaakithamMsPpt.getMasterConfig === 'function'
      ? window.KaakithamMsPpt.getMasterConfig()
      : null;
    const hasFooter = !!(master && (master.footerText || master.showSlideNumbers));
    const maxY = slideH - (hasFooter ? 0.55 : 0.4);
    const themeKey = page.isSlide && SLIDE_THEMES[page.theme] ? page.theme : 'clean';
    const baseTheme = SLIDE_THEMES[themeKey];
    const theme = master && master.accentColor
      ? { ...baseTheme, accentColor: normalizedColor(master.accentColor, baseTheme.accentColor) }
      : baseTheme;
    const customBackground = await resolveSlideBackground(page, slideH);

    const tmp = document.createElement('div');
    tmp.innerHTML = cleanHtml(page.html || '');
    const blocks = collectBlocks(tmp);

    const slideAnim = normalizeExportAnim(page.animation);
    const boxHasAnim = Array.isArray(page.boxes) && page.boxes.some(b => b && normalizeExportAnim(b.animation) !== 'none');
    const resolvedAnim = slideAnim !== 'none'
      ? slideAnim
      : (boxHasAnim ? normalizeExportAnim(page.boxes.find(b => b && normalizeExportAnim(b.animation) !== 'none')?.animation) : 'none');

    const createSlide = () => {
      const s = pptx.addSlide();
      if (Array.isArray(exportedSlideSpecs)) {
        exportedSlideSpecs.push({
          transition: page.transition || 'none',
          transitionDuration: page.transitionDuration || 0.5,
          advanceAfter: Number(page.advanceAfter) || 0,
          animation: resolvedAnim,
          staggerBullets: !!(page.staggerBullets || boxHasAnim)
        });
      }
      if (customBackground && customBackground.type === 'solid') {
        s.background = { color: customBackground.color };
      } else if (customBackground && customBackground.type === 'image') {
        s.addImage({ data: customBackground.data, x: 0, y: 0, w: SLIDE_W, h: slideH });
      } else {
        s.background = { color: theme.bg };
      }
      if (master && master.accentColor) {
        s.addShape(pptx.ShapeType.rect || 'rect', {
          x: 0,
          y: 0,
          w: SLIDE_W,
          h: 0.06,
          fill: { color: theme.accentColor },
          line: { color: theme.accentColor, width: 0 }
        });
      }
      if (hasFooter) {
        const footerY = slideH - 0.36;
        if (master.footerText) {
          s.addText(master.footerText, {
            x: MARGIN_X,
            y: footerY,
            w: CONTENT_W - 1.0,
            h: 0.24,
            fontFace: DEFAULT_FONT,
            fontSize: 9.5,
            color: theme.mutedColor,
            align: 'left',
            margin: 0
          });
        }
        if (master.showSlideNumbers && Number.isFinite(slideIndex)) {
          s.addText(String(slideIndex), {
            x: SLIDE_W - MARGIN_X - 0.8,
            y: footerY,
            w: 0.8,
            h: 0.24,
            fontFace: DEFAULT_FONT,
            fontSize: 9.5,
            bold: true,
            color: theme.mutedColor,
            align: 'right',
            margin: 0
          });
        }
      }
      if (typeof page.notes === 'string' && page.notes.trim()) {
        if (typeof s.addNotes !== 'function') throw new Error('This PowerPoint library does not support slide speaker notes');
        s.addNotes(page.notes);
      }
      return s;
    };

    const primarySlide = createSlide();
    let activeSlide = primarySlide;
    let curY = isCoverSlide(blocks, page) ? Math.min(1.75, slideH * 0.32) : START_Y;

    const ensureSpace = (neededH) => {
      if (curY > START_Y && curY + neededH > maxY) {
        activeSlide = createSlide();
        curY = START_Y;
      }
    };

    for (let i = 0; i < blocks.length; i++) {
      const block = blocks[i];

      if (block.type === 'heading') {
        const fontSize = block.level === 1 ? 26 : block.level === 2 ? 20 : 16;
        const textStr = runsPlainText(block.runs);
        const h = estimateTextHeight(textStr, fontSize, CONTENT_W, 1.25, 0.14);
        ensureSpace(h);
        const runs = applyBaseRunDefaults(block.runs, {
          fontFace: DEFAULT_FONT,
          fontSize,
          bold: true,
          color: theme.titleColor
        });
        activeSlide.addText(runs, {
          x: MARGIN_X,
          y: curY,
          w: CONTENT_W,
          h,
          align: block.align || 'left',
          valign: 'top',
          margin: 0
        });
        curY += h + (block.level === 1 ? 0.1 : 0.06);
        continue;
      }

      if (block.type === 'paragraph') {
        const fontSize = 14;
        const textStr = runsPlainText(block.runs);
        const h = estimateTextHeight(textStr, fontSize, CONTENT_W, 1.35, 0.12);
        ensureSpace(h);
        const runs = applyBaseRunDefaults(block.runs, {
          fontFace: DEFAULT_FONT,
          fontSize,
          color: theme.bodyColor
        });
        activeSlide.addText(runs, {
          x: MARGIN_X,
          y: curY,
          w: CONTENT_W,
          h,
          align: block.align || 'left',
          valign: 'top',
          margin: 0
        });
        curY += h + 0.06;
        continue;
      }

      if (block.type === 'blockquote') {
        const fontSize = 13.5;
        const textStr = runsPlainText(block.runs);
        const h = estimateTextHeight(textStr, fontSize, CONTENT_W - 0.35, 1.35, 0.16);
        ensureSpace(h);
        activeSlide.addShape(pptx.ShapeType.rect, {
          x: MARGIN_X,
          y: curY,
          w: 0.06,
          h,
          fill: { color: theme.accentColor },
          line: { color: theme.accentColor, width: 0 }
        });
        const runs = applyBaseRunDefaults(block.runs, {
          fontFace: DEFAULT_FONT,
          fontSize,
          italic: true,
          color: theme.mutedColor
        });
        activeSlide.addText(runs, {
          x: MARGIN_X + 0.16,
          y: curY,
          w: CONTENT_W - 0.16,
          h,
          align: block.align || 'left',
          valign: 'middle',
          fill: { color: theme.quoteBg },
          margin: [4, 8, 4, 8]
        });
        curY += h + 0.08;
        continue;
      }

      if (block.type === 'pre') {
        const fontSize = 11;
        const h = Math.min(maxY - START_Y, estimateTextHeight(block.text, fontSize, CONTENT_W - 0.2, 1.28, 0.18));
        ensureSpace(h);
        activeSlide.addText(block.text, {
          x: MARGIN_X,
          y: curY,
          w: CONTENT_W,
          h,
          fontFace: CODE_FONT,
          fontSize,
          color: theme.bodyColor,
          fill: { color: theme.codeBg },
          valign: 'top',
          margin: [6, 10, 6, 10]
        });
        curY += h + 0.08;
        continue;
      }

      if (block.type === 'hr') {
        ensureSpace(0.2);
        activeSlide.addShape(pptx.ShapeType.line, {
          x: MARGIN_X,
          y: curY + 0.08,
          w: CONTENT_W,
          h: 0,
          line: { color: theme.tableBorder, width: 1 }
        });
        curY += 0.2;
        continue;
      }

      if (block.type === 'list') {
        const fontSize = 13.5;
        let itemIdx = 0;
        while (itemIdx < block.items.length) {
          const chunkRuns = [];
          let chunkH = 0.06;
          const availH = maxY - curY;

          while (itemIdx < block.items.length) {
            const it = block.items[itemIdx];
            const itemText = runsPlainText(it.runs);
            const itemW = Math.max(2.0, CONTENT_W - it.indentLevel * 0.28);
            const itemH = estimateTextHeight(itemText, fontSize, itemW, 1.32, 0.07);

            if (chunkRuns.length > 0 && chunkH + itemH > availH) {
              break;
            }
            if (chunkRuns.length === 0 && curY > START_Y && curY + itemH > maxY) {
              activeSlide = createSlide();
              curY = START_Y;
              break;
            }

            const styledRuns = applyBaseRunDefaults(it.runs, {
              fontFace: DEFAULT_FONT,
              fontSize,
              color: theme.bodyColor
            });
            styledRuns[0].options.bullet = it.ordered ? { type: 'number' } : true;
            if (it.indentLevel > 0) {
              styledRuns[0].options.indentLevel = it.indentLevel;
            }
            styledRuns[styledRuns.length - 1].options.breakLine = true;

            chunkRuns.push(...styledRuns);
            chunkH += itemH;
            itemIdx++;
          }

          if (chunkRuns.length > 0) {
            const boxH = Math.min(maxY - curY + 0.1, chunkH + 0.05);
            activeSlide.addText(chunkRuns, {
              x: MARGIN_X,
              y: curY,
              w: CONTENT_W,
              h: boxH,
              valign: 'top',
              paraSpaceAfter: 4,
              margin: 0
            });
            curY += boxH + 0.06;
            if (itemIdx < block.items.length) {
              activeSlide = createSlide();
              curY = START_Y;
            }
          }
        }
        continue;
      }

      if (block.type === 'table') {
        const rows = block.rows;
        const maxCols = Math.max(1, ...rows.map(r => r.length));
        const colW = Array(maxCols).fill(+(CONTENT_W / maxCols).toFixed(3));
        const hasHeader = rows.length > 0 && rows[0].some(c => c.isHeader);
        const headerRow = hasHeader ? rows[0] : null;
        let rowStart = 0;

        while (rowStart < rows.length) {
          const slideRows = [];
          let estH = 0;

          if (rowStart > 0 && headerRow) {
            slideRows.push(headerRow);
            estH += 0.36;
          }

          while (rowStart < rows.length) {
            const r = rows[rowStart];
            const maxLines = Math.max(
              1,
              ...r.map(c => Math.ceil((c.text || '').length / Math.max(8, Math.floor((colW[0] * 72) / (11.5 * 0.55)))))
            );
            const rH = Math.max(0.34, maxLines * 0.22 + 0.12);
            if (slideRows.length > (rowStart > 0 && headerRow ? 1 : 0) && curY + estH + rH > maxY) {
              break;
            }
            if (slideRows.length === 0 && curY > START_Y && curY + rH > maxY) {
              activeSlide = createSlide();
              curY = START_Y;
              continue;
            }
            slideRows.push(r);
            estH += rH;
            rowStart++;
          }

          const pptxRows = slideRows.map((r, rIdx) => {
            const padded = [];
            for (let cIdx = 0; cIdx < maxCols; cIdx++) {
              const cell = r[cIdx] || { text: '', isHeader: false, align: 'left' };
              const cellFill = cell.isHeader
                ? theme.tableHeaderBg
                : (rIdx % 2 === 1 ? theme.tableRowAltBg : theme.bg);
              padded.push({
                text: cell.text || '',
                options: {
                  fontFace: DEFAULT_FONT,
                  fontSize: 11.5,
                  bold: !!cell.isHeader,
                  color: cell.isHeader ? theme.tableHeaderColor : theme.bodyColor,
                  fill: { color: cellFill },
                  align: cell.align || 'left',
                  valign: 'middle',
                  margin: [4, 6, 4, 6],
                  border: { type: 'solid', pt: 1, color: theme.tableBorder }
                }
              });
            }
            return padded;
          });

          activeSlide.addTable(pptxRows, {
            x: MARGIN_X,
            y: curY,
            w: CONTENT_W,
            colW,
            border: { type: 'solid', pt: 1, color: theme.tableBorder }
          });

          curY += estH + 0.14;
          if (rowStart < rows.length) {
            activeSlide = createSlide();
            curY = START_Y;
          }
        }
        continue;
      }

      if (block.type === 'image') {
        const meta = await loadImageMetrics(block.src);
        if (!meta) continue;
        const maxImgW = Math.min(CONTENT_W, 6.5);
        const maxImgH = 3.2;
        const scale = Math.min(maxImgW / meta.width, maxImgH / meta.height, 1 / 96);
        const drawW = Math.max(0.5, +(meta.width * scale).toFixed(3));
        const drawH = Math.max(0.35, +(meta.height * scale).toFixed(3));
        ensureSpace(drawH + 0.1);

        const imgOpts = {
          x: MARGIN_X,
          y: curY,
          w: drawW,
          h: drawH
        };
        if (/^data:image\//i.test(meta.src)) {
          imgOpts.data = meta.src;
        } else {
          imgOpts.path = meta.src;
        }

        try {
          activeSlide.addImage(imgOpts);
          curY += drawH + 0.12;
        } catch (imgErr) {
          console.warn('[Kaakitham PPTX Export] Skipping image:', imgErr);
        }
      }
    }

    /* Freehand ink drawing overlay if present */
    if (page.drawing && /^data:image\//i.test(page.drawing)) {
      try {
        primarySlide.addImage({
          data: page.drawing,
          x: 0,
          y: 0,
          w: SLIDE_W,
          h: slideH
        });
      } catch (drawErr) {
        console.warn('[Kaakitham PPTX Export] Skipping drawing layer:', drawErr);
      }
    }

    /* Floating text boxes (p.boxes) */
    if (Array.isArray(page.boxes) && page.boxes.length > 0) {
      const sortedBoxes = page.boxes.slice().sort((a, b) => (Number(a.zIndex) || 15) - (Number(b.zIndex) || 15));
      for (const box of sortedBoxes) {
        await exportSlideBox(pptx, primarySlide, page, box, slideH);
      }
    }
  }

  async function exportPagesToPPTX(pageList, title) {
    const currentPages = Array.isArray(pageList) ? pageList : getPagesList();
    if (!currentPages.length) {
      notify('Create or open a document first');
      return false;
    }
    if (exportInProgress) return false;
    exportInProgress = true;

    try {
      if (!Array.isArray(pageList) && typeof clearFindMarks === 'function') {
        clearFindMarks();
      }
      notify('Generating PowerPoint (.pptx)...');

      const PptxGenJS = await ensurePptxGenJS();
      const pptx = new PptxGenJS();
      const docTitle = String(title || getDocTitle()).trim().replace(/[\\/:*?"<>|]/g, '_') || 'Kaakitham';
      const firstSlide = currentPages.find(page => page && page.isSlide);
      if (firstSlide && firstSlide.slideSize === 'standard') {
        pptx.defineLayout({ name: 'KAAKITHAM_4X3', width: SLIDE_W, height: 7.5 });
        pptx.layout = 'KAAKITHAM_4X3';
      } else {
        pptx.layout = 'LAYOUT_16x9';
      }
      pptx.title = docTitle;
      pptx.author = 'Kaakitham Studio';

      const exportedSlideSpecs = [];
      for (let i = 0; i < currentPages.length; i++) {
        await renderPageToSlides(pptx, currentPages[i] || {}, i + 1, exportedSlideSpecs);
      }

      const rawBlob = await pptx.write({ outputType: 'blob' });
      const finalBlob = await postProcessPptxBlob(rawBlob, exportedSlideSpecs);
      saveExportBlob(finalBlob, `${docTitle}.pptx`);
      notify('PowerPoint (.pptx) exported');
      return true;
    } catch (err) {
      console.error('[Kaakitham PPTX Export]', err);
      const message = err && err.message ? err.message : 'PowerPoint (.pptx) export failed';
      notify(message);
      return false;
    } finally {
      exportInProgress = false;
    }
  }

  async function exportToPPTX() {
    const currentPages = getPagesList();
    if (!currentPages.length) {
      notify('Create or open a document first');
      return false;
    }
    if (typeof clearFindMarks === 'function') clearFindMarks();
    return exportPagesToPPTX(currentPages, getDocTitle());
  }

  /* 1. Add "PowerPoint (.pptx)" to #exportMenu */
  function mountExportMenuItem() {
    const menu = document.getElementById('exportMenu');
    if (!menu || document.getElementById('pptxExportMenuItem')) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'pptxExportMenuItem';
    btn.className = 'dropdown-item';
    btn.innerHTML = '<span>PowerPoint (.pptx)</span><span class="dropdown-ext">.pptx</span>';
    btn.addEventListener('click', () => {
      if (typeof closeExportMenu === 'function') {
        closeExportMenu();
      }
      exportToPPTX();
    });

    /* Insert right after Word (.doc) if present, else append */
    const items = menu.querySelectorAll('.dropdown-item');
    if (items.length >= 2 && items[1].nextSibling) {
      menu.insertBefore(btn, items[1].nextSibling);
    } else {
      menu.appendChild(btn);
    }
  }

  /* 2. Register in window.buildPaletteCommands without breaking earlier wrappers */
  const prevBuildPaletteCommands = window.buildPaletteCommands;
  window.buildPaletteCommands = function () {
    if (typeof prevBuildPaletteCommands === 'function') {
      prevBuildPaletteCommands.apply(this, arguments);
    }
    if (typeof paletteItems !== 'undefined' && Array.isArray(paletteItems)) {
      const alreadyAdded = paletteItems.some(
        item => item && item.label === 'Export as PowerPoint (.pptx)'
      );
      if (!alreadyAdded) {
        paletteItems.push({
          label: 'Export as PowerPoint (.pptx)',
          kbd: '',
          run: () => exportToPPTX()
        });
      }
    }
  };

  window.exportToPPTX = exportToPPTX;
  window.exportPagesToPPTX = exportPagesToPPTX;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountExportMenuItem);
  } else {
    mountExportMenuItem();
  }
})();
