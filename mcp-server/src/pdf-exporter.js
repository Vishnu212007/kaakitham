import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __kktDir = path.dirname(fileURLToPath(import.meta.url));
const kktBundledFontsDir = [
  path.resolve(__kktDir, '../fonts'),
  path.resolve(process.cwd(), 'fonts'),
  path.resolve(process.cwd(), 'mcp-server', 'fonts'),
  '/opt/render/project/src/mcp-server/fonts',
  '/opt/render/project/src/fonts'
].find((d) => fs.existsSync(d)) || path.resolve(__kktDir, '../fonts');

function resolveBundledFont(fileName) {
  const p = path.join(kktBundledFontsDir, fileName);
  return fs.existsSync(p) ? p : null;
}
import PDFDocument from 'pdfkit';
import {
  detectTextScripts,
  normalizeHex,
  resolveSlideImage,
  resolveTheme,
  sanitizeHyperlinkUrl
} from './presentation-themes.js';

const PAGE_W = 960;
const PAGE_H = 540;

const TAMIL_FONT_PATHS = [
  resolveBundledFont('NotoSansTamil-Regular.ttf'),
  path.resolve(__kktDir, '..', 'fonts', 'NotoSansTamil-Regular.ttf'),
  path.resolve(process.cwd(), 'fonts', 'NotoSansTamil-Regular.ttf'),
  path.resolve(process.cwd(), 'mcp-server', 'fonts', 'NotoSansTamil-Regular.ttf'),
  '/opt/render/project/src/mcp-server/fonts/NotoSansTamil-Regular.ttf',
  '/opt/render/project/src/fonts/NotoSansTamil-Regular.ttf',
  'C:\\Windows\\Fonts\\Nirmala.ttf',
  '/usr/share/fonts/truetype/noto/NotoSansTamil-Regular.ttf',
  '/usr/share/fonts/opentype/noto/NotoSansTamil-Regular.ttf'
].filter(Boolean);

const HINDI_FONT_PATHS = [
  resolveBundledFont('NotoSansDevanagari-Regular.ttf'),
  path.resolve(__kktDir, '..', 'fonts', 'NotoSansDevanagari-Regular.ttf'),
  path.resolve(process.cwd(), 'fonts', 'NotoSansDevanagari-Regular.ttf'),
  path.resolve(process.cwd(), 'mcp-server', 'fonts', 'NotoSansDevanagari-Regular.ttf'),
  '/opt/render/project/src/mcp-server/fonts/NotoSansDevanagari-Regular.ttf',
  '/opt/render/project/src/fonts/NotoSansDevanagari-Regular.ttf',
  'C:\\Windows\\Fonts\\Nirmala.ttf',
  '/usr/share/fonts/truetype/noto/NotoSansDevanagari-Regular.ttf',
  '/usr/share/fonts/opentype/noto/NotoSansDevanagari-Regular.ttf'
].filter(Boolean);

const TAMIL_BOLD_FONT_PATHS = [
  resolveBundledFont('NotoSansTamil-Bold.ttf'),
  path.resolve(__kktDir, '..', 'fonts', 'NotoSansTamil-Bold.ttf'),
  path.resolve(process.cwd(), 'fonts', 'NotoSansTamil-Bold.ttf'),
  path.resolve(process.cwd(), 'mcp-server', 'fonts', 'NotoSansTamil-Bold.ttf'),
  '/opt/render/project/src/mcp-server/fonts/NotoSansTamil-Bold.ttf',
  '/opt/render/project/src/fonts/NotoSansTamil-Bold.ttf',
  'C:\\Windows\\Fonts\\NirmalaB.ttf',
  '/usr/share/fonts/truetype/noto/NotoSansTamil-Bold.ttf',
  '/usr/share/fonts/opentype/noto/NotoSansTamil-Bold.ttf'
].filter(Boolean);

const HINDI_BOLD_FONT_PATHS = [
  resolveBundledFont('NotoSansDevanagari-Bold.ttf'),
  path.resolve(__kktDir, '..', 'fonts', 'NotoSansDevanagari-Bold.ttf'),
  path.resolve(process.cwd(), 'fonts', 'NotoSansDevanagari-Bold.ttf'),
  path.resolve(process.cwd(), 'mcp-server', 'fonts', 'NotoSansDevanagari-Bold.ttf'),
  '/opt/render/project/src/mcp-server/fonts/NotoSansDevanagari-Bold.ttf',
  '/opt/render/project/src/fonts/NotoSansDevanagari-Bold.ttf',
  'C:\\Windows\\Fonts\\NirmalaB.ttf',
  '/usr/share/fonts/truetype/noto/NotoSansDevanagari-Bold.ttf',
  '/usr/share/fonts/opentype/noto/NotoSansDevanagari-Bold.ttf'
].filter(Boolean);

function firstExistingPath(paths) {
  for (const p of paths) {
    try {
      if (fs.existsSync(p)) return p;
    } catch {}
  }
  return null;
}

function hex(code) {
  return `#${code}`;
}

function splitScriptRuns(text, fontState, latinFont, isBold = false) {
  const str = String(text ?? '');
  if (!str) return [];
  const runs = [];
  let curScript = null;
  let curBuf = '';

  const classify = (ch) => {
    const code = ch.codePointAt(0);
    if (code >= 0x0B80 && code <= 0x0BFF) return 'tamil';
    if ((code >= 0x0900 && code <= 0x097F) || (code >= 0xA8E0 && code <= 0xA8FF)) return 'hindi';
    if (ch === ' ' || ch === '\t' || code === 0x200C || code === 0x200D) return 'neutral';
    return 'latin';
  };

  for (const ch of str) {
    let cls = classify(ch);
    if (cls === 'neutral') cls = curScript || 'latin';
    if (cls === curScript) {
      curBuf += ch;
    } else {
      if (curBuf) runs.push({ script: curScript, text: curBuf });
      curScript = cls;
      curBuf = ch;
    }
  }
  if (curBuf) runs.push({ script: curScript, text: curBuf });

  const tamilChoice = (isBold && fontState.tamilBoldFont) ? fontState.tamilBoldFont : fontState.tamilFont;
  const hindiChoice = (isBold && fontState.hindiBoldFont) ? fontState.hindiBoldFont : fontState.hindiFont;

  const merged = [];
  for (const r of runs) {
    const font =
      r.script === 'tamil' && tamilChoice ? tamilChoice :
      r.script === 'hindi' && hindiChoice ? hindiChoice :
      latinFont;
    if (merged.length && merged[merged.length - 1].font === font) {
      merged[merged.length - 1].text += r.text;
    } else {
      merged.push({ font, text: r.text });
    }
  }
  return merged;
}

function pickFont(doc, text, bold, fontState, warnings) {
  fontState.lastBold = Boolean(bold);
  const { hasTamil, hasHindi } = detectTextScripts(text);
  if (hasTamil) {
    const choice = bold && fontState.tamilBoldFont ? fontState.tamilBoldFont : fontState.tamilFont;
    if (choice) return choice;
    if (!fontState.warnedTamil) {
      fontState.warnedTamil = true;
      warnings.push(`Tamil script detected, no Tamil TTF loaded (cwd=${process.cwd()}, dir=${__kktDir}, bundled=${fs.existsSync(path.resolve(__kktDir, '..', 'fonts', 'NotoSansTamil-Regular.ttf'))}); falling back to Helvetica.`);
    }
  }
  if (hasHindi) {
    const choice = bold && fontState.hindiBoldFont ? fontState.hindiBoldFont : fontState.hindiFont;
    if (choice) return choice;
    if (!fontState.warnedHindi) {
      fontState.warnedHindi = true;
      warnings.push(`Hindi/Devanagari script detected, no Devanagari TTF loaded (cwd=${process.cwd()}, dir=${__kktDir}, bundled=${fs.existsSync(path.resolve(__kktDir, '..', 'fonts', 'NotoSansDevanagari-Regular.ttf'))}); falling back to Helvetica.`);
    }
  }
  return bold ? 'Helvetica-Bold' : 'Helvetica';
}

function drawBullets(doc, bullets, x, y, w, h, theme, fontState, warnings, fontSize = 16) {
  if (!Array.isArray(bullets) || !bullets.length) return;

  // Auto-fit: shrink font size when dense bullets would otherwise overflow available height
  let fitSize = fontSize;
  const cleanBullets = bullets.map((raw) => String(raw ?? '').trim()).filter(Boolean);
  while (fitSize > 10.5) {
    const gap = Math.max(4, Math.round(fitSize * 0.45));
    const lineStep = Math.round(fitSize * 1.32);
    let estY = y;
    let fits = true;
    for (const line of cleanBullets) {
      const fontName = pickFont(doc, line, false, fontState, warnings);
      doc.font(fontName).fontSize(fitSize);
      const textH = doc.heightOfString(line, { width: w - 20, lineGap: 2 });
      const step = Math.max(lineStep, textH + gap);
      if (estY + textH > y + h + 2) {
        fits = false;
        break;
      }
      estY += step;
    }
    if (fits) break;
    fitSize -= 1;
  }

  let curY = y;
  const maxY = y + h;
  const lineStep = Math.round(fitSize * 1.32);
  const gap = Math.max(4, Math.round(fitSize * 0.45));

  for (const line of cleanBullets) {
    if (curY + lineStep > maxY + 4) break;

    doc.save();
    doc.fillColor(hex(theme.primary)).circle(x + 6, curY + fitSize * 0.52, Math.max(2.2, fitSize * 0.19)).fill();
    doc.restore();

    const fontName = pickFont(doc, line, false, fontState, warnings);
    doc.font(fontName).fontSize(fitSize).fillColor(hex(theme.text));
    const textH = doc.heightOfString(line, { width: w - 20, lineGap: 2 });
    if (curY + textH > maxY + 8) break;
    doc.text(line, x + 18, curY, { width: w - 20, lineGap: 2 });
    curY += Math.max(lineStep, textH + gap);
  }
}

function drawTable(doc, table, x, y, w, h, theme, fontState, warnings) {
  if (!table || typeof table !== 'object') return;
  const headers = Array.isArray(table.headers) ? table.headers : null;
  const bodyRows = Array.isArray(table.rows) ? table.rows : [];
  const allRows = headers ? [headers, ...bodyRows] : bodyRows;
  if (!allRows.length) return;

  const colCount = Math.max(...allRows.map((r) => (Array.isArray(r) ? r.length : 0)), 1);
  const rawWidths = Array.isArray(table.colWidths) && table.colWidths.length === colCount
    ? table.colWidths.map((cw) => Number(cw) || 1)
    : Array(colCount).fill(1);
  const totalRatio = rawWidths.reduce((a, b) => a + b, 0) || colCount;
  const colWidths = rawWidths.map((r) => (r / totalRatio) * w);

  const rowH = Math.min(42, Math.max(26, Math.floor(h / allRows.length)));
  let curY = y;

  allRows.forEach((row, rIdx) => {
    if (curY + rowH > y + h + 4) return;
    const isHeader = Boolean(headers && rIdx === 0);
    let curX = x;

    for (let cIdx = 0; cIdx < colCount; cIdx++) {
      const cw = colWidths[cIdx];
      const cellText = String((Array.isArray(row) ? row[cIdx] : '') ?? '');
      const fill = isHeader
        ? theme.primary
        : (rIdx % 2 === 1 ? theme.surface : theme.background);

      doc.save();
      doc.rect(curX, curY, cw, rowH).fillAndStroke(hex(fill), hex(theme.border));
      doc.restore();

      const fontName = pickFont(doc, cellText, isHeader, fontState, warnings);
      doc.font(fontName)
        .fontSize(isHeader ? 12 : 11)
        .fillColor(isHeader ? '#FFFFFF' : hex(theme.text))
        .text(cellText, curX + 8, curY + Math.max(6, (rowH - 13) / 2), {
          width: Math.max(10, cw - 16),
          height: rowH - 8,
          ellipsis: true
        });
      curX += cw;
    }
    curY += rowH;
  });
}

function drawChart(doc, chart, x, y, w, h, theme, fontState, warnings) {
  if (!chart || typeof chart !== 'object') return;
  const chartType = chart.type === 'line' || chart.type === 'pie' ? chart.type : 'bar';
  const categories = Array.isArray(chart.categories) ? chart.categories.map(String) : [];
  const series = Array.isArray(chart.series) ? chart.series : [];
  const palette = theme.chartColors;

  doc.save();
  doc.roundedRect(x, y, w, h, 8).fillAndStroke(hex(theme.surface), hex(theme.border));
  doc.restore();

  let plotTop = y + 16;
  if (chart.title) {
    const tf = pickFont(doc, chart.title, true, fontState, warnings);
    doc.font(tf).fontSize(14).fillColor(hex(theme.text)).text(String(chart.title), x + 16, plotTop, { width: w - 32 });
    plotTop += 26;
  }

  if (!series.length) return;

  if (chartType === 'pie') {
    const values = (series[0]?.values || []).map((v) => Math.max(0, Number(v) || 0));
    const total = values.reduce((a, b) => a + b, 0);
    if (!total) return;

    const radius = Math.min((w * 0.45) / 2, (h - (plotTop - y) - 24) / 2);
    const cx = x + w * 0.34;
    const cy = plotTop + (h - (plotTop - y)) / 2;
    let angle = -Math.PI / 2;

    values.forEach((val, idx) => {
      if (val <= 0) return;
      const sliceAngle = (val / total) * Math.PI * 2;
      const color = hex(palette[idx % palette.length]);
      const steps = Math.max(12, Math.ceil((sliceAngle / (Math.PI * 2)) * 48));

      doc.save();
      doc.moveTo(cx, cy);
      for (let s = 0; s <= steps; s++) {
        const a = angle + (sliceAngle * s) / steps;
        doc.lineTo(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
      }
      doc.closePath().fillAndStroke(color, hex(theme.surface));
      doc.restore();
      angle += sliceAngle;
    });

    // Pie legend
    let legY = plotTop + 16;
    const legX = x + w * 0.62;
    values.forEach((val, idx) => {
      if (legY > y + h - 20) return;
      const color = hex(palette[idx % palette.length]);
      const label = `${categories[idx] ?? `Item ${idx + 1}`}: ${val} (${Math.round((val / total) * 100)}%)`;
      doc.save();
      doc.rect(legX, legY + 2, 10, 10).fill(color);
      doc.restore();
      const lf = pickFont(doc, label, false, fontState, warnings);
      doc.font(lf).fontSize(11).fillColor(hex(theme.text)).text(label, legX + 16, legY, { width: w * 0.34 });
      legY += 20;
    });
    return;
  }

  // Bar / Line plot
  const legendH = 24;
  const plotX = x + 52;
  const plotY = plotTop + 6;
  const plotW = w - 76;
  const plotH = Math.max(80, h - (plotTop - y) - legendH - 36);
  const allVals = series.flatMap((s) => (Array.isArray(s.values) ? s.values.map((v) => Number(v) || 0) : []));
  const maxVal = Math.max(1, ...allVals);

  // Horizontal grid lines
  doc.save();
  for (let g = 0; g <= 4; g++) {
    const gy = plotY + plotH - (g / 4) * plotH;
    doc.moveTo(plotX, gy).lineTo(plotX + plotW, gy).strokeColor(hex(theme.border)).lineWidth(0.7).stroke();
    const tickVal = Math.round((maxVal * g) / 4);
    doc.font('Helvetica').fontSize(9).fillColor(hex(theme.muted)).text(String(tickVal), x + 8, gy - 5, { width: 38, align: 'right' });
  }
  doc.restore();

  const catCount = Math.max(categories.length, ...series.map((s) => (s.values || []).length), 1);
  const slotW = plotW / catCount;

  if (chartType === 'bar') {
    const sCount = series.length;
    const groupW = slotW * 0.72;
    const barW = Math.max(6, (groupW - (sCount - 1) * 3) / sCount);

    series.forEach((s, sIdx) => {
      const color = hex(normalizeHex(s.color) || palette[sIdx % palette.length]);
      (s.values || []).forEach((v, cIdx) => {
        const val = Math.max(0, Number(v) || 0);
        const bh = (val / maxVal) * plotH;
        const bx = plotX + cIdx * slotW + (slotW - groupW) / 2 + sIdx * (barW + 3);
        const by = plotY + plotH - bh;
        doc.save();
        doc.rect(bx, by, barW, bh).fill(color);
        doc.restore();
      });
    });
  } else {
    series.forEach((s, sIdx) => {
      const color = hex(normalizeHex(s.color) || palette[sIdx % palette.length]);
      const vals = s.values || [];
      if (!vals.length) return;
      doc.save();
      doc.strokeColor(color).lineWidth(2.2);
      vals.forEach((v, cIdx) => {
        const px = plotX + cIdx * slotW + slotW / 2;
        const py = plotY + plotH - (Math.max(0, Number(v) || 0) / maxVal) * plotH;
        if (cIdx === 0) doc.moveTo(px, py);
        else doc.lineTo(px, py);
      });
      doc.stroke();
      vals.forEach((v, cIdx) => {
        const px = plotX + cIdx * slotW + slotW / 2;
        const py = plotY + plotH - (Math.max(0, Number(v) || 0) / maxVal) * plotH;
        doc.circle(px, py, 3.5).fill(color);
      });
      doc.restore();
    });
  }

  // Category labels
  for (let c = 0; c < catCount; c++) {
    const lbl = categories[c] ?? String(c + 1);
    const lf = pickFont(doc, lbl, false, fontState, warnings);
    doc.font(lf).fontSize(9.5).fillColor(hex(theme.muted)).text(lbl, plotX + c * slotW, plotY + plotH + 6, {
      width: slotW,
      align: 'center',
      ellipsis: true
    });
  }

  // Series legend
  let legX = plotX;
  const legY = y + h - 20;
  series.forEach((s, sIdx) => {
    if (legX + 40 > x + w) return;
    const name = String(s.name || `Series ${sIdx + 1}`);
    const color = hex(normalizeHex(s.color) || palette[sIdx % palette.length]);
    doc.save();
    doc.rect(legX, legY + 2, 10, 10).fill(color);
    doc.restore();
    const sf = pickFont(doc, name, false, fontState, warnings);
    doc.font(sf).fontSize(10).fillColor(hex(theme.text)).text(name, legX + 14, legY, { width: Math.min(120, x + w - legX - 16), ellipsis: true });
    legX += Math.min(140, doc.widthOfString(name) + 28);
  });
}

function drawSlideImage(doc, resolved, x, y, w, h, caption, theme, fontState, warnings) {
  if (!resolved || resolved.warning || !resolved.buffer) {
    doc.save();
    doc.roundedRect(x, y, w, h, 6).fillAndStroke(hex(theme.surface), hex(theme.border));
    doc.restore();
    doc.font('Helvetica').fontSize(11).fillColor(hex(theme.muted)).text(
      resolved?.warning || 'Image unavailable',
      x + 12,
      y + h / 2 - 8,
      { width: w - 24, align: 'center' }
    );
    return;
  }

  const imgH = caption ? h - 24 : h;
  if (resolved.ext === 'png' || resolved.ext === 'jpg') {
    doc.image(resolved.buffer, x, y, { fit: [w, imgH], align: 'center', valign: 'center' });
  } else {
    warnings.push(`PDF export skipped ${resolved.ext.toUpperCase()} image (pdfkit embeds PNG and JPEG natively).`);
    doc.save();
    doc.roundedRect(x, y, w, imgH, 6).fillAndStroke(hex(theme.surface), hex(theme.border));
    doc.restore();
    doc.font('Helvetica').fontSize(11).fillColor(hex(theme.muted)).text(
      `${resolved.ext.toUpperCase()} image (use PNG/JPEG for PDF)`,
      x + 12,
      y + imgH / 2 - 8,
      { width: w - 24, align: 'center' }
    );
  }

  if (caption) {
    const cf = pickFont(doc, caption, false, fontState, warnings);
    doc.font(cf).fontSize(10).fillColor(hex(theme.muted)).text(caption, x, y + imgH + 6, {
      width: w,
      align: 'center',
      ellipsis: true
    });
  }
}

function drawCalloutSlide(doc, slide, x, y, w, h, theme, fontState, warnings) {
  const rawBullets = Array.isArray(slide.bullets)
    ? slide.bullets.map((b) => String(b ?? '').trim()).filter(Boolean)
    : [];
  const explicitStatement = [slide.takeaway, slide.calloutText, slide.callout, slide.statement, slide.highlight, slide.summary]
    .find((v) => typeof v === 'string' && v.trim().length > 0);
  const statement = explicitStatement ? explicitStatement.trim() : (rawBullets[0] || '');
  const supportingBullets = explicitStatement ? rawBullets : rawBullets.slice(1);
  const accentHex = theme.accent || theme.primary;
  const labelText = typeof slide.calloutLabel === 'string' && slide.calloutLabel.trim()
    ? slide.calloutLabel.trim().toUpperCase()
    : (slide.layout === 'callout' ? 'CALLOUT' : 'KEY TAKEAWAY');

  const cardPadX = 28;
  const cardPadY = 20;
  const labelH = 16;
  const stmtFontSize = 20;
  let stmtHeight = 30;
  if (statement) {
    const sf = pickFont(doc, statement, true, fontState, warnings);
    doc.font(sf).fontSize(stmtFontSize);
    stmtHeight = doc.heightOfString(statement, { width: Math.max(40, w - cardPadX * 2 - 8), lineGap: 4 });
  }

  const hasBullets = supportingBullets.length > 0;
  const idealCardH = cardPadY * 2 + labelH + 10 + stmtHeight;
  const maxCardH = hasBullets
    ? Math.min(Math.round(h * 0.56), Math.max(108, Math.ceil(idealCardH)))
    : Math.min(h - 24, Math.max(150, Math.ceil(idealCardH) + 8));
  const cardY = hasBullets ? y : y + Math.max(0, Math.round((h - maxCardH) / 2) - 8);

  doc.save();
  doc.roundedRect(x, cardY, w, maxCardH, 10).fillAndStroke(hex(theme.surface), hex(theme.border));
  doc.restore();

  doc.save();
  doc.roundedRect(x, cardY, w, maxCardH, 10).clip();
  doc.rect(x, cardY, 10, maxCardH).fill(hex(accentHex));
  doc.restore();

  doc.font('Helvetica-Bold')
    .fontSize(10.5)
    .fillColor(hex(accentHex))
    .text(labelText, x + cardPadX, cardY + cardPadY, { width: Math.max(40, w - cardPadX * 2) });

  if (statement) {
    const sf = pickFont(doc, statement, true, fontState, warnings);
    doc.font(sf)
      .fontSize(stmtFontSize)
      .fillColor(hex(theme.text))
      .text(statement, x + cardPadX, cardY + cardPadY + labelH + 8, {
        width: Math.max(40, w - cardPadX * 2 - 4),
        height: Math.max(24, maxCardH - cardPadY * 2 - labelH - 8),
        lineGap: 4,
        ellipsis: true
      });
  }

  if (hasBullets) {
    const bulletsY = cardY + maxCardH + 22;
    const bulletsH = Math.max(40, y + h - bulletsY);
    drawBullets(doc, supportingBullets, x + 6, bulletsY, w - 12, bulletsH, theme, fontState, warnings, 15.5);
  }
}

function installMixedTextWrapper(doc, fontState) {
  // Mixed-script wrapper: switch between Helvetica, Tamil, and Devanagari inline
  const origDocText = doc.text.bind(doc);
  let inMixedText = false;
  doc.__kktMixedTextPatched = true;
  doc.text = function patchedMixedText(text, x, y, options) {
    if (inMixedText || typeof text !== 'string' || !text) {
      return origDocText(text, x, y, options);
    }
    const { hasTamil, hasHindi } = detectTextScripts(text);
    if (!hasTamil && !hasHindi) {
      return origDocText(text, x, y, options);
    }
    const curFontName = doc._font?.name || '';
    const isBold = curFontName === 'Helvetica' || curFontName === 'KaakithamTamil' || curFontName === 'KaakithamHindi'
      ? false
      : Boolean(
          curFontName === 'Helvetica-Bold' ||
          curFontName === 'KaakithamTamilBold' ||
          curFontName === 'KaakithamHindiBold' ||
          fontState.lastBold
        );
    const latinFont = isBold ? 'Helvetica-Bold' : 'Helvetica';
    const runs = splitScriptRuns(text, fontState, latinFont, isBold);
    if (runs.length <= 1) {
      return origDocText(text, x, y, options);
    }

    let tx = x;
    let ty = y;
    let topts = options;
    if (typeof x === 'object' && x !== null) {
      topts = x;
      tx = undefined;
      ty = undefined;
    } else if (typeof y === 'object' && y !== null) {
      topts = y;
      ty = undefined;
    }

    inMixedText = true;
    try {
      const cleanOpts = topts ? { ...topts } : {};
      delete cleanOpts.ellipsis;
      const savedFont = doc._font?.name;
      const curSize = doc._fontSize || 16;

      // Measure total width of runs for single-line centered / right-aligned text
      const hasNewline = text.includes('\n') || text.includes('\r');
      const align = cleanOpts.align || 'left';
      if (!hasNewline && (align === 'center' || align === 'right') && typeof cleanOpts.width === 'number') {
        const widths = runs.map((r) => {
          doc.font(r.font).fontSize(curSize);
          return doc.widthOfString(r.text);
        });
        const totalW = widths.reduce((a, b) => a + b, 0);
        if (totalW <= cleanOpts.width) {
          const baseX = tx !== undefined ? tx : doc.x;
          const baseY = ty !== undefined ? ty : doc.y;
          let drawX = baseX;
          if (align === 'center') drawX = baseX + (cleanOpts.width - totalW) / 2;
          else if (align === 'right') drawX = baseX + (cleanOpts.width - totalW);

          // __kktCenteredMixedFix
          for (let i = 0; i < runs.length; i++) {
            doc.font(runs[i].font).fontSize(curSize);
            origDocText(runs[i].text, drawX, baseY, { lineBreak: false });
            drawX += widths[i];
          }
          doc.x = baseX;
          doc.y = baseY + curSize * 1.25;
          if (savedFont) doc.font(savedFont);
          return doc;
        }
      }

      const firstOpts = { ...cleanOpts, continued: true };
      doc.font(runs[0].font);
      if (tx !== undefined && ty !== undefined) {
        origDocText(runs[0].text, tx, ty, firstOpts);
      } else if (tx !== undefined) {
        origDocText(runs[0].text, tx, firstOpts);
      } else {
        origDocText(runs[0].text, firstOpts);
      }
      for (let i = 1; i < runs.length; i++) {
        doc.font(runs[i].font);
        origDocText(runs[i].text, { continued: i < runs.length - 1 });
      }
    } finally {
      inMixedText = false;
    }
    return doc;
  };
}

function normalizeColumnArray(val) {
  if (Array.isArray(val)) return val.map((item) => String(item ?? '').trim()).filter(Boolean);
  if (typeof val === 'string') {
    return val.split(/\r\n?|\n/).map((line) => line.replace(/^\s*(?:[-*]|\d+[.)])\s+/, '').trim()).filter(Boolean);
  }
  return null;
}

export async function buildPresentationPdf({
  title = 'Kaakitham Presentation',
  theme,
  themeColors,
  accentColor,
  footerText = '',
  showSlideNumbers = true,
  slides = []
}) {
  const { theme: resolvedTheme, warnings } = resolveTheme(theme, themeColors, accentColor);
  const doc = new PDFDocument({
    autoFirstPage: false,
    size: [PAGE_W, PAGE_H],
    margin: 0,
    info: { Title: title || 'Kaakitham Presentation', Creator: 'Kaakitham MCP' }
  });

  const chunks = [];
  doc.on('data', (chunk) => chunks.push(chunk));
  const donePromise = new Promise((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const fontState = {
    tamilFont: null,
    hindiFont: null,
    tamilBoldFont: null,
    hindiBoldFont: null,
    warnedTamil: false,
    warnedHindi: false
  };

  const tamilPath = firstExistingPath(TAMIL_FONT_PATHS);
  if (tamilPath) {
    try {
      doc.registerFont('KaakithamTamil', tamilPath);
      fontState.tamilFont = 'KaakithamTamil';
    } catch {}
  }

  const hindiPath = firstExistingPath(HINDI_FONT_PATHS);
  if (hindiPath) {
    try {
      if (hindiPath === tamilPath && fontState.tamilFont) {
        fontState.hindiFont = fontState.tamilFont;
      } else {
        doc.registerFont('KaakithamHindi', hindiPath);
        fontState.hindiFont = 'KaakithamHindi';
      }
    } catch {}
  }

  const tamilBoldPath = firstExistingPath(TAMIL_BOLD_FONT_PATHS);
  if (tamilBoldPath) {
    try {
      doc.registerFont('KaakithamTamilBold', tamilBoldPath);
      fontState.tamilBoldFont = 'KaakithamTamilBold';
    } catch {}
  }

  const hindiBoldPath = firstExistingPath(HINDI_BOLD_FONT_PATHS);
  if (hindiBoldPath) {
    try {
      if (hindiBoldPath === tamilBoldPath && fontState.tamilBoldFont) {
        fontState.hindiBoldFont = fontState.tamilBoldFont;
      } else {
        doc.registerFont('KaakithamHindiBold', hindiBoldPath);
        fontState.hindiBoldFont = 'KaakithamHindiBold';
      }
    } catch {}
  }

  installMixedTextWrapper(doc, fontState);

  for (let idx = 0; idx < slides.length; idx++) {
    const slide = slides[idx] || {};
    doc.addPage({ size: [PAGE_W, PAGE_H], margin: 0 });

    const bgHex = normalizeHex(slide.background) || resolvedTheme.background;
    if (slide.background && !normalizeHex(slide.background)) {
      warnings.push(`Slide ${idx + 1}: invalid background color "${slide.background}".`);
    }

    // Background + left accent stripe
    doc.save();
    doc.rect(0, 0, PAGE_W, PAGE_H).fill(hex(bgHex));
    doc.rect(0, 0, 12, PAGE_H).fill(hex(resolvedTheme.primary));
    doc.restore();

    const rawLayout = slide.layout || (idx === 0 && !slide.table && !slide.chart && !slide.image ? 'title' : 'title-bullets');
    const layout = rawLayout === 'title-and-bullets' ? 'title-bullets' : rawLayout;

    let resolvedImg = null;
    if (slide.image) {
      resolvedImg = await resolveSlideImage(slide.image);
      if (resolvedImg.warning) warnings.push(`Slide ${idx + 1}: ${resolvedImg.warning}`);
    }

    const isBgImage = resolvedImg && slide.image?.position === 'background' && !resolvedImg.warning && (resolvedImg.ext === 'png' || resolvedImg.ext === 'jpg');
    if (isBgImage) {
      doc.image(resolvedImg.buffer, layout === 'blank' ? 12 : 12, 0, { width: PAGE_W - 12, height: PAGE_H });
      if (layout !== 'blank') {
        doc.save();
        doc.fillOpacity(0.84).roundedRect(40, 26, PAGE_W - 80, PAGE_H - 76, 8).fillAndStroke(hex(resolvedTheme.surface), hex(resolvedTheme.border));
        doc.restore();
      }
    }

    if (layout === 'blank') {
      if (resolvedImg && slide.image?.position !== 'background') {
        drawSlideImage(doc, resolvedImg, 72, 60, PAGE_W - 144, PAGE_H - 130, slide.image?.caption, resolvedTheme, fontState, warnings);
      }
      if (slide.title) {
        const tf = pickFont(doc, slide.title, true, fontState, warnings);
        doc.font(tf).fontSize(26).fillColor(hex(resolvedTheme.text)).text(slide.title, 64, 54, { width: PAGE_W - 128 });
      }
    } else if (layout === 'title') {
      const slideTitle = slide.title || title || '';
      const tf = pickFont(doc, slideTitle, true, fontState, warnings);
      doc.font(tf).fontSize(34).fillColor(hex(resolvedTheme.text)).text(slideTitle, 72, 155, {
        width: PAGE_W - 144,
        align: 'center'
      });

      const subStr = typeof slide.subtitle === 'string' ? slide.subtitle.trim() : '';
      let nextTitleY = 250;
      if (subStr) {
        const sf = pickFont(doc, subStr, false, fontState, warnings);
        doc.font(sf).fontSize(19).fillColor(hex(resolvedTheme.text)).text(subStr, 96, nextTitleY, {
          width: PAGE_W - 192,
          align: 'center'
        });
        nextTitleY = Math.max(nextTitleY + 38, doc.y + 16);
      }

      const subLines = Array.isArray(slide.bullets) ? slide.bullets : [];
      if (subLines.length) {
        const subText = subLines.join('  •  ');
        const sf = pickFont(doc, subText, false, fontState, warnings);
        doc.font(sf).fontSize(17).fillColor(hex(resolvedTheme.muted)).text(subText, 96, nextTitleY, {
          width: PAGE_W - 192,
          align: 'center'
        });
      }
    } else {
      // Standard top title
      const slideTitle = String(slide.title || '');
      if (slideTitle) {
        const tf = pickFont(doc, slideTitle, true, fontState, warnings);
        doc.font(tf).fontSize(25).fillColor(hex(resolvedTheme.text)).text(slideTitle, 56, 36, {
          width: PAGE_W - 112,
          ellipsis: true
        });
      }

      const contentX = 56;
      const contentY = 98;
      const contentW = PAGE_W - 112;
      const contentH = 382;

      if (layout === 'two-column') {
        const rawBullets = Array.isArray(slide.bullets) ? slide.bullets : [];
        const mid = Math.ceil(rawBullets.length / 2);
        const leftItems = normalizeColumnArray(slide.leftColumn ?? slide.leftContent) ?? rawBullets.slice(0, mid);
        const rightItems = normalizeColumnArray(slide.rightColumn ?? slide.rightContent) ?? rawBullets.slice(mid);
        const colW = (contentW - 24) / 2;

        doc.save();
        doc.roundedRect(contentX, contentY, colW, contentH, 8).fillAndStroke(hex(resolvedTheme.surface), hex(resolvedTheme.border));
        doc.roundedRect(contentX + colW + 24, contentY, colW, contentH, 8).fillAndStroke(hex(resolvedTheme.surface), hex(resolvedTheme.border));
        doc.restore();

        const leftTitle = typeof slide.leftTitle === 'string' ? slide.leftTitle.trim() : '';
        const rightTitle = typeof slide.rightTitle === 'string' ? slide.rightTitle.trim() : '';
        if (leftTitle) {
          const ltf = pickFont(doc, leftTitle, true, fontState, warnings);
          doc.font(ltf).fontSize(15.5).fillColor(hex(resolvedTheme.text)).text(leftTitle, contentX + 16, contentY + 14, { width: colW - 32, ellipsis: true });
        }
        if (rightTitle) {
          const rtf = pickFont(doc, rightTitle, true, fontState, warnings);
          doc.font(rtf).fontSize(15.5).fillColor(hex(resolvedTheme.text)).text(rightTitle, contentX + colW + 40, contentY + 14, { width: colW - 32, ellipsis: true });
        }

        drawBullets(doc, leftItems, contentX + 16, contentY + (leftTitle ? 44 : 18), colW - 32, contentH - (leftTitle ? 62 : 36), resolvedTheme, fontState, warnings, 15);
        drawBullets(doc, rightItems, contentX + colW + 40, contentY + (rightTitle ? 44 : 18), colW - 32, contentH - (rightTitle ? 62 : 36), resolvedTheme, fontState, warnings, 15);
      } else if (layout === 'table' && slide.table) {
        drawTable(doc, slide.table, contentX, contentY, contentW, contentH, resolvedTheme, fontState, warnings);
      } else if (layout === 'chart' && slide.chart) {
        const bullets = Array.isArray(slide.bullets) ? slide.bullets.filter((b) => String(b ?? '').trim()) : [];
        if (bullets.length) {
          const chartW = Math.round(contentW * 0.65);
          drawChart(doc, slide.chart, contentX, contentY, chartW, contentH, resolvedTheme, fontState, warnings);
          drawBullets(doc, bullets, contentX + chartW + 20, contentY + 8, contentW - chartW - 20, contentH - 16, resolvedTheme, fontState, warnings, 14.5);
        } else {
          drawChart(doc, slide.chart, contentX, contentY, contentW, contentH, resolvedTheme, fontState, warnings);
        }
      } else if (layout === 'key-takeaway' || layout === 'callout') {
        drawCalloutSlide(doc, slide, contentX, contentY, contentW, contentH, resolvedTheme, fontState, warnings);
      } else if (layout === 'image-plus-text' || (resolvedImg && !isBgImage)) {
        const pos = slide.image?.position || 'right';
        const bullets = Array.isArray(slide.bullets) ? slide.bullets : [];
        if (pos === 'full') {
          drawSlideImage(doc, resolvedImg, contentX, contentY, contentW, contentH, slide.image?.caption, resolvedTheme, fontState, warnings);
        } else if (pos === 'left') {
          const imgW = contentW * 0.46;
          drawSlideImage(doc, resolvedImg, contentX, contentY, imgW, contentH, slide.image?.caption, resolvedTheme, fontState, warnings);
          drawBullets(doc, bullets, contentX + imgW + 24, contentY + 8, contentW - imgW - 24, contentH - 16, resolvedTheme, fontState, warnings, 15);
        } else if (pos !== 'background') {
          const textW = contentW * 0.48;
          drawBullets(doc, bullets, contentX, contentY + 8, textW, contentH - 16, resolvedTheme, fontState, warnings, 15);
          drawSlideImage(doc, resolvedImg, contentX + textW + 24, contentY, contentW - textW - 24, contentH, slide.image?.caption, resolvedTheme, fontState, warnings);
        } else {
          drawBullets(doc, bullets, contentX, contentY + 6, contentW, contentH - 12, resolvedTheme, fontState, warnings, 17);
        }
      } else {
        drawBullets(doc, slide.bullets || [], contentX, contentY + 6, contentW, contentH - 12, resolvedTheme, fontState, warnings, 17);
      }
    }

    // Footer divider, optional footerText / notes, and slide number
    doc.save();
    doc.moveTo(56, PAGE_H - 42).lineTo(PAGE_W - 56, PAGE_H - 42).strokeColor(hex(resolvedTheme.border)).lineWidth(0.7).stroke();
    doc.restore();

    const footerParts = [];
    if (String(footerText || '').trim()) footerParts.push(String(footerText).trim());
    if (slide.notes) footerParts.push(`Notes: ${String(slide.notes).replace(/\s+/g, ' ').trim()}`);
    if (footerParts.length) {
      const footerLine = footerParts.join('  •  ');
      const nf = pickFont(doc, footerLine, false, fontState, warnings);
      doc.font(nf).fontSize(9).fillColor(hex(resolvedTheme.muted)).text(footerLine, 56, PAGE_H - 30, {
        width: PAGE_W - 180,
        height: 16,
        ellipsis: true
      });
    }

    if (showSlideNumbers !== false) {
      doc.font('Helvetica').fontSize(9.5).fillColor(hex(resolvedTheme.muted)).text(
        `${idx + 1} / ${slides.length}`,
        PAGE_W - 116,
        PAGE_H - 30,
        { width: 60, align: 'right' }
      );
    }
  }

  doc.end();
  const buffer = await donePromise;
  return { buffer, warnings, slideCount: slides.length };
}


// === v117: Multilingual Word-to-PDF Engine ===
const WORD_PAGE_SIZES = {
  A4: [595.28, 841.89],
  Letter: [612, 792],
  Legal: [612, 1008],
  A5: [419.53, 595.28]
};

const WORD_MARGIN_PRESETS = {
  normal: 56,
  narrow: 36,
  wide: 76
};

const WORD_STYLE_PRESETS = {
  'clean-report': { accent: '#4F46E5', heading: '#0F172A', text: '#1E293B', muted: '#64748B', surface: '#F1F5F9', border: '#CBD5E1', calloutBg: '#EEF2FF' },
  'classic-letter': { accent: '#334155', heading: '#0F172A', text: '#1E293B', muted: '#64748B', surface: '#F8FAFC', border: '#CBD5E1', calloutBg: '#F1F5F9' },
  'academic-ieee': { accent: '#1D4ED8', heading: '#111827', text: '#1F2937', muted: '#4B5563', surface: '#EFF6FF', border: '#BFDBFE', calloutBg: '#EFF6FF' },
  'executive-memo': { accent: '#0F766E', heading: '#0F172A', text: '#1E293B', muted: '#475569', surface: '#F0FDFA', border: '#99F6E4', calloutBg: '#F0FDFA' }
};

function stripInlineFormattingOnly(str) {
  return String(str ?? '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1');
}

function parseWordInlineSegments(rawText) {
  const str = String(rawText ?? '');
  const linkRe = /\[([^\]\n]+)\]\(([^)\n]+)\)/g;
  const segments = [];
  let lastIdx = 0;
  let match;
  while ((match = linkRe.exec(str)) !== null) {
    if (match.index > lastIdx) {
      const plain = stripInlineFormattingOnly(str.slice(lastIdx, match.index));
      if (plain) segments.push({ text: plain, link: null });
    }
    const label = stripInlineFormattingOnly(match[1]);
    const safeUrl = sanitizeHyperlinkUrl(match[2]);
    if (label) {
      segments.push({ text: label, link: safeUrl });
    }
    lastIdx = linkRe.lastIndex;
  }
  if (lastIdx < str.length) {
    const plain = stripInlineFormattingOnly(str.slice(lastIdx));
    if (plain) segments.push({ text: plain, link: null });
  }
  return segments;
}

function stripInlineMd(str) {
  return parseWordInlineSegments(str).map((s) => s.text).join('');
}

function drawWordRichText(doc, rawText, x, y, textOpts, { fontSize, color, bold = false }, fontState, warnings) {
  const segments = parseWordInlineSegments(rawText);
  const hasLink = segments.some((s) => Boolean(s.link));
  if (!hasLink) {
    const plain = segments.map((s) => s.text).join('');
    const fontName = pickFont(doc, plain, bold, fontState, warnings);
    doc.font(fontName).fontSize(fontSize).fillColor(color).text(plain, x, y, textOpts);
    return;
  }

  const latinFont = bold ? 'Helvetica-Bold' : 'Helvetica';
  const runs = [];
  for (const seg of segments) {
    const { hasTamil, hasHindi } = detectTextScripts(seg.text);
    if (!hasTamil && !hasHindi) {
      runs.push({ font: latinFont, text: seg.text, link: seg.link });
    } else {
      for (const sr of splitScriptRuns(seg.text, fontState, latinFont, bold)) {
        runs.push({ font: sr.font, text: sr.text, link: seg.link });
      }
    }
  }
  if (!runs.length) return;

  for (let i = 0; i < runs.length; i++) {
    const r = runs[i];
    const runOpts = i === 0
      ? { ...textOpts, link: r.link || null, underline: Boolean(r.link), continued: i < runs.length - 1 }
      : { link: r.link || null, underline: Boolean(r.link), continued: i < runs.length - 1 };
    doc.font(r.font).fontSize(fontSize).fillColor(r.link ? '#1D4ED8' : color);
    if (i === 0) {
      doc.text(r.text, x, y, runOpts);
    } else {
      doc.text(r.text, runOpts);
    }
  }
}

function setupWordFontsAndMixedText(doc, warnings) {
  const fontState = {
    tamilFont: null,
    hindiFont: null,
    tamilBoldFont: null,
    hindiBoldFont: null,
    warnedTamil: false,
    warnedHindi: false,
    lastBold: false
  };

  const tamilPath = firstExistingPath(TAMIL_FONT_PATHS);
  if (tamilPath) {
    try {
      doc.registerFont('KaakithamTamil', tamilPath);
      fontState.tamilFont = 'KaakithamTamil';
    } catch {}
  }

  const hindiPath = firstExistingPath(HINDI_FONT_PATHS);
  if (hindiPath) {
    try {
      if (hindiPath === tamilPath && fontState.tamilFont) {
        fontState.hindiFont = fontState.tamilFont;
      } else {
        doc.registerFont('KaakithamHindi', hindiPath);
        fontState.hindiFont = 'KaakithamHindi';
      }
    } catch {}
  }

  const tamilBoldPath = firstExistingPath(TAMIL_BOLD_FONT_PATHS);
  if (tamilBoldPath) {
    try {
      doc.registerFont('KaakithamTamilBold', tamilBoldPath);
      fontState.tamilBoldFont = 'KaakithamTamilBold';
    } catch {}
  }

  const hindiBoldPath = firstExistingPath(HINDI_BOLD_FONT_PATHS);
  if (hindiBoldPath) {
    try {
      if (hindiBoldPath === tamilBoldPath && fontState.tamilBoldFont) {
        fontState.hindiBoldFont = fontState.tamilBoldFont;
      } else {
        doc.registerFont('KaakithamHindiBold', hindiBoldPath);
        fontState.hindiBoldFont = 'KaakithamHindiBold';
      }
    } catch {}
  }

  installMixedTextWrapper(doc, fontState);

  return fontState;
}

export async function buildWordPdf({
  title = 'Kaakitham Document',
  blocks = [],
  stylePreset = 'clean-report',
  pageSize = 'A4',
  orientation = 'portrait',
  margins = 'normal',
  fontSizePt = 11,
  lineSpacing = 1.25,
  headerText = '',
  footerText = '',
  includePageNumbers = true,
  includeToc = false
} = {}) {
  const warnings = [];
  const palette = WORD_STYLE_PRESETS[stylePreset] || WORD_STYLE_PRESETS['clean-report'];
  const baseDims = WORD_PAGE_SIZES[pageSize] || WORD_PAGE_SIZES.A4;
  const pageDims = orientation === 'landscape' ? [baseDims[1], baseDims[0]] : [baseDims[0], baseDims[1]];
  const margin = WORD_MARGIN_PRESETS[margins] ?? WORD_MARGIN_PRESETS.normal;
  const topMargin = headerText ? Math.max(margin, 58) : margin;
  const bottomMargin = (footerText || includePageNumbers) ? Math.max(margin, 56) : margin;
  const bodySize = Math.min(24, Math.max(8.5, Number(fontSizePt) || 11));
  const lineGap = Math.max(1.5, Math.round((Math.max(1.0, Number(lineSpacing) || 1.25) - 1) * bodySize * 1.4));

  const doc = new PDFDocument({
    size: pageDims,
    margins: { top: topMargin, bottom: bottomMargin, left: margin, right: margin },
    bufferPages: true,
    info: { Title: String(title || 'Kaakitham Document'), Creator: 'Kaakitham MCP Server' }
  });

  const chunks = [];
  const done = new Promise((resolve, reject) => {
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const fontState = setupWordFontsAndMixedText(doc, warnings);
  const contentW = doc.page.width - margin * 2;
  const pageBottomY = () => doc.page.height - bottomMargin;
  const ensureSpace = (neededH) => {
    if (doc.y + neededH > pageBottomY()) {
      doc.addPage();
    }
  };

  // Document Title Banner
  const cleanTitle = stripInlineMd(title || 'Kaakitham Document').trim();
  if (cleanTitle) {
    const tf = pickFont(doc, cleanTitle, true, fontState, warnings);
    doc.font(tf).fontSize(20).fillColor(palette.heading).text(cleanTitle, margin, doc.y, {
      width: contentW,
      lineGap: 3
    });
    const ruleY = doc.y + 5;
    doc.save();
    doc.moveTo(margin, ruleY).lineTo(margin + contentW, ruleY).lineWidth(2).strokeColor(palette.accent).stroke();
    doc.restore();
    doc.y = ruleY + 14;
  }

  // Optional Table of Contents
  const normalizedBlocks = Array.isArray(blocks) ? blocks : [];
  if (includeToc) {
    const headings = normalizedBlocks.filter((b) => b && b.type === 'heading' && String(b.text || '').trim());
    if (headings.length) {
      const tocHeading = 'Table of Contents';
      const thf = pickFont(doc, tocHeading, true, fontState, warnings);
      doc.font(thf).fontSize(12.5).fillColor(palette.accent).text(tocHeading, margin, doc.y, { width: contentW });
      doc.y += 4;
      for (const h of headings) {
        const lvl = Math.min(3, Math.max(1, Number(h.level) || 1));
        const indent = (lvl - 1) * 14;
        const txt = stripInlineMd(h.text).trim();
        const hf = pickFont(doc, txt, lvl === 1, fontState, warnings);
        ensureSpace(18);
        doc.font(hf).fontSize(10).fillColor(palette.text).text(`• ${txt}`, margin + indent, doc.y, {
          width: contentW - indent,
          lineGap: 2
        });
      }
      doc.y += 10;
    }
  }

  // Render Blocks
  let skippedDupTitle = false;
  for (let idx = 0; idx < normalizedBlocks.length; idx++) {
    const block = normalizedBlocks[idx];
    if (!block || typeof block !== 'object') continue;

    if (block.type === 'pagebreak') {
      doc.addPage();
      continue;
    }

    if (block.type === 'heading') {
      const rawTxt = String(block.text || '').trim();
      const txt = stripInlineMd(rawTxt).trim();
      if (!txt) continue;
      if (!skippedDupTitle && idx === 0 && (Number(block.level) || 1) === 1 && txt.toLowerCase() === cleanTitle.toLowerCase()) {
        skippedDupTitle = true;
        continue;
      }
      const lvl = Math.min(3, Math.max(1, Number(block.level) || 1));
      const hSize = lvl === 1 ? bodySize + 5 : lvl === 2 ? bodySize + 3 : bodySize + 1.5;
      const hColor = lvl === 1 ? palette.accent : palette.heading;
      const hf = pickFont(doc, txt, true, fontState, warnings);
      doc.font(hf).fontSize(hSize);
      const estH = doc.heightOfString(txt, { width: contentW, lineGap: 2 });
      ensureSpace(estH + 34);
      doc.y += lvl === 1 ? 10 : 7;
      drawWordRichText(doc, rawTxt, margin, doc.y, { width: contentW, lineGap: 2 }, { fontSize: hSize, color: hColor, bold: true }, fontState, warnings);
      doc.y += 4;
      continue;
    }

    if (block.type === 'paragraph') {
      const rawTxt = String(block.text || '').trim();
      const txt = stripInlineMd(rawTxt).trim();
      if (!txt) continue;
      const pf = pickFont(doc, txt, false, fontState, warnings);
      doc.font(pf).fontSize(bodySize);
      const estH = doc.heightOfString(txt, { width: contentW, lineGap });
      if (estH < pageBottomY() - topMargin) ensureSpace(Math.min(estH, 48));
      drawWordRichText(doc, rawTxt, margin, doc.y, { width: contentW, lineGap }, { fontSize: bodySize, color: palette.text }, fontState, warnings);
      doc.y += 6;
      continue;
    }

    if (block.type === 'bullet' || block.type === 'numbered' || block.type === 'ordered') {
      const rawTxt = String(block.text || '').trim();
      const txt = stripInlineMd(rawTxt).trim();
      if (!txt) continue;
      const bf = pickFont(doc, txt, false, fontState, warnings);
      doc.font(bf).fontSize(bodySize);
      const estH = doc.heightOfString(txt, { width: contentW - 18, lineGap });
      ensureSpace(Math.min(estH + 4, 48));
      const curY = doc.y;
      doc.save();
      doc.circle(margin + 6, curY + bodySize * 0.52, 2.2).fill(palette.accent);
      doc.restore();
      drawWordRichText(doc, rawTxt, margin + 16, curY, { width: contentW - 16, lineGap }, { fontSize: bodySize, color: palette.text }, fontState, warnings);
      doc.y += 3;
      continue;
    }

    if (block.type === 'callout') {
      const calloutTitle = stripInlineMd(block.title || (block.variant ? String(block.variant).toUpperCase() : 'NOTE')).trim();
      const rawLines = Array.isArray(block.lines)
        ? block.lines
        : Array.isArray(block.items)
          ? block.items
          : [block.text || block.body || block.content || ''];
      const rawBodyTxt = rawLines.map((l) => String(l ?? '').trim()).filter(Boolean).join('\n');
      const bodyTxt = stripInlineMd(rawBodyTxt).trim();
      const innerW = contentW - 26;
      const tf = pickFont(doc, calloutTitle, true, fontState, warnings);
      doc.font(tf).fontSize(bodySize);
      const titleH = calloutTitle ? doc.heightOfString(calloutTitle, { width: innerW, lineGap: 2 }) : 0;
      const bf = pickFont(doc, bodyTxt, false, fontState, warnings);
      doc.font(bf).fontSize(bodySize - 0.5);
      const bodyH = bodyTxt ? doc.heightOfString(bodyTxt, { width: innerW, lineGap }) : 0;
      const boxH = Math.max(32, titleH + bodyH + (calloutTitle && bodyTxt ? 22 : 18));
      ensureSpace(boxH + 8);
      const boxY = doc.y + 4;
      doc.save();
      doc.roundedRect(margin, boxY, contentW, boxH, 5).fill(palette.calloutBg);
      doc.rect(margin, boxY, 4, boxH).fill(palette.accent);
      doc.restore();
      let ty = boxY + 9;
      if (calloutTitle) {
        const tf2 = pickFont(doc, calloutTitle, true, fontState, warnings);
        doc.font(tf2).fontSize(bodySize).fillColor(palette.accent).text(calloutTitle, margin + 14, ty, { width: innerW, lineGap: 2 });
        ty = doc.y + 3;
      }
      if (bodyTxt) {
        drawWordRichText(doc, rawBodyTxt, margin + 14, ty, { width: innerW, lineGap }, { fontSize: bodySize - 0.5, color: palette.text }, fontState, warnings);
      }
      doc.y = boxY + boxH + 10;
      continue;
    }

    if (block.type === 'table') {
      const headers = Array.isArray(block.headers) ? block.headers : null;
      const rows = Array.isArray(block.rows) ? block.rows : [];
      const allRows = headers ? [headers, ...rows] : rows;
      if (!allRows.length) continue;
      const colCount = Math.max(...allRows.map((r) => (Array.isArray(r) ? r.length : 0)), 1);
      const colW = contentW / colCount;
      const cellPadX = 6;
      const cellPadY = 5;
      const tableFontSize = Math.max(8.5, bodySize - 1.5);

      const renderRow = (rowCells, isHeader, rowIndex) => {
        const rawCells = Array.from({ length: colCount }, (_, c) => String(rowCells?.[c] ?? '').trim());
        const cells = rawCells.map((rc) => stripInlineMd(rc).trim());
        let rowH = tableFontSize + cellPadY * 2 + 4;
        for (const cText of cells) {
          const cf = pickFont(doc, cText, isHeader, fontState, warnings);
          doc.font(cf).fontSize(tableFontSize);
          const h = doc.heightOfString(cText || ' ', { width: Math.max(16, colW - cellPadX * 2), lineGap: 1.5 });
          rowH = Math.max(rowH, h + cellPadY * 2 + 2);
        }
        if (doc.y + rowH > pageBottomY() && doc.y > topMargin + 2) {
          doc.addPage();
          if (!isHeader && headers) renderRow(headers, true, 0);
        }
        const y0 = doc.y;
        for (let c = 0; c < colCount; c++) {
          const x0 = margin + c * colW;
          const bg = isHeader ? palette.accent : (rowIndex % 2 === 1 ? palette.surface : '#FFFFFF');
          doc.save();
          doc.rect(x0, y0, colW, rowH).fillAndStroke(bg, palette.border);
          doc.restore();
          drawWordRichText(
            doc,
            rawCells[c],
            x0 + cellPadX,
            y0 + cellPadY,
            { width: Math.max(16, colW - cellPadX * 2), lineGap: 1.5 },
            { fontSize: tableFontSize, color: isHeader ? '#FFFFFF' : palette.text, bold: isHeader },
            fontState,
            warnings
          );
        }
        doc.y = y0 + rowH;
      };

      doc.y += 4;
      for (let r = 0; r < allRows.length; r++) {
        renderRow(allRows[r], Boolean(headers && r === 0), r);
      }
      doc.y += 10;
      continue;
    }
  }

  // Stamp Headers, Footers, and Page X of Y across all buffered pages
  const range = doc.bufferedPageRange();
  const pageCount = range.count;
  for (let i = 0; i < pageCount; i++) {
    doc.switchToPage(range.start + i);
    const pw = doc.page.width;
    const ph = doc.page.height;
    const prevTopMargin = doc.page.margins.top;
    const prevBottomMargin = doc.page.margins.bottom;
    doc.page.margins.top = 0;
    doc.page.margins.bottom = 0;

    if (headerText) {
      const hTxt = stripInlineMd(headerText).trim();
      const hf = pickFont(doc, hTxt, false, fontState, warnings);
      doc.font(hf).fontSize(8.5).fillColor(palette.muted).text(hTxt, margin, 22, {
        width: pw - margin * 2,
        align: 'right',
        lineBreak: false
      });
    }

    if (footerText || includePageNumbers) {
      const fy = ph - 32;
      doc.save();
      doc.moveTo(margin, fy - 6).lineTo(pw - margin, fy - 6).lineWidth(0.5).strokeColor(palette.border).stroke();
      doc.restore();
      if (footerText) {
        const fTxt = stripInlineMd(footerText).trim();
        const ff = pickFont(doc, fTxt, false, fontState, warnings);
        doc.font(ff).fontSize(8.5).fillColor(palette.muted).text(fTxt, margin, fy, {
          width: pw - margin * 2 - 90,
          lineBreak: false
        });
      }
      if (includePageNumbers) {
        const pageLbl = `Page ${i + 1} of ${pageCount}`;
        doc.font('Helvetica').fontSize(8.5).fillColor(palette.muted).text(pageLbl, pw - margin - 90, fy, {
          width: 90,
          align: 'right',
          lineBreak: false
        });
      }
    }
    doc.page.margins.top = prevTopMargin;
    doc.page.margins.bottom = prevBottomMargin;
  }

  doc.end();
  const buffer = await done;
  return { buffer, warnings, pageCount, blockCount: normalizedBlocks.length };
}
