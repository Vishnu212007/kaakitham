import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  Footer,
  Header,
  HeadingLevel,
  Packer,
  PageBreak,
  PageNumber,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  UnderlineType,
  WidthType
} from 'docx';
import JSZip from 'jszip';
import pptxgen from 'pptxgenjs';
import {
  PRESENTATION_THEMES,
  SLIDE_ANIMATIONS,
  SLIDE_LAYOUTS,
  SLIDE_TRANSITIONS,
  detectTextScripts,
  normalizeHex,
  resolveFontForText,
  resolveSlideImage,
  resolveTheme,
  sanitizeHyperlinkUrl
} from './presentation-themes.js';

export { PRESENTATION_THEMES, SLIDE_ANIMATIONS, SLIDE_LAYOUTS, SLIDE_TRANSITIONS };

const MAX_WORD_BLOCKS = 300;
const MAX_WORD_TEXT_LENGTH = 180000;
const MAX_SLIDES = 60;
const MAX_SLIDE_TEXT_LENGTH = 70000;
const SLIDE_W = 13.333;
const SLIDE_H = 7.5;

function splitPipeRow(line) {
  let trimmed = String(line ?? '').trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  const cells = [];
  let cur = '';
  for (let i = 0; i < trimmed.length; i++) {
    if (trimmed[i] === '\\' && trimmed[i + 1] === '|') {
      cur += '|';
      i++;
    } else if (trimmed[i] === '|') {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += trimmed[i];
    }
  }
  cells.push(cur.trim());
  return cells;
}

function isMarkdownTableSeparator(line) {
  return /^\s*\|?\s*:?-{3,}:?(?:\s*\|\s*:?-{3,}:?)+\s*\|?\s*$/.test(String(line ?? ''));
}

function normalizeCalloutVariant(raw) {
  const v = String(raw || '').trim().toLowerCase();
  if (v === 'tip' || v === 'important' || v === 'warning' || v === 'note') return v;
  if (v === 'caution') return 'warning';
  return 'note';
}

export function parseWordMarkdown(markdown) {
  const blocks = [];
  let paragraphLines = [];
  const flushParagraph = () => {
    if (paragraphLines.length) {
      blocks.push({ type: 'paragraph', text: paragraphLines.join(' ') });
      paragraphLines = [];
    }
  };

  const lines = String(markdown ?? '').replace(/\r\n?/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    /* Explicit page break: ---pagebreak--- or ===pagebreak=== */
    if (/^\s*(?:---|===)\s*page\s*break\s*(?:---|===)\s*$/i.test(line)) {
      flushParagraph();
      blocks.push({ type: 'pagebreak' });
      continue;
    }

    /* Fenced callout: :::callout [title] / :::note / :::tip / :::important / :::warning */
    const fenceStart = line.match(/^\s*:::\s*(callout|note|tip|important|warning|caution)(?:\s+(.+?))?\s*$/i);
    if (fenceStart) {
      flushParagraph();
      const tagKind = fenceStart[1].toLowerCase();
      const variant = tagKind === 'callout' ? 'note' : normalizeCalloutVariant(tagKind);
      let title = (fenceStart[2] || '').trim();
      const bodyLines = [];
      let j = i + 1;
      while (j < lines.length && !/^\s*:::\s*$/.test(lines[j])) {
        bodyLines.push(lines[j].trim());
        j++;
      }
      if (!title && variant !== 'note') {
        title = variant.charAt(0).toUpperCase() + variant.slice(1);
      }
      blocks.push({
        type: 'callout',
        variant,
        title,
        text: bodyLines.filter(Boolean).join('\n')
      });
      i = j;
      continue;
    }

    /* Markdown pipe table */
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      isMarkdownTableSeparator(lines[i + 1])
    ) {
      flushParagraph();
      const headers = splitPipeRow(line);
      const rows = [];
      let j = i + 2;
      while (j < lines.length && lines[j].trim() && lines[j].includes('|')) {
        rows.push(splitPipeRow(lines[j]));
        j++;
      }
      blocks.push({ type: 'table', headers, rows });
      i = j - 1;
      continue;
    }

    /* Blockquote / GitHub-style callout (> [!NOTE], > [!TIP], > [!IMPORTANT], > [!WARNING], > text) */
    if (/^\s*>\s?/.test(line)) {
      flushParagraph();
      const quoteLines = [];
      let j = i;
      while (j < lines.length && /^\s*>\s?/.test(lines[j])) {
        quoteLines.push(lines[j].replace(/^\s*>\s?/, '').trim());
        j++;
      }
      let variant = 'note';
      let title = '';
      if (quoteLines.length) {
        const tagMatch = quoteLines[0].match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:\s+(.*))?$/i);
        if (tagMatch) {
          variant = normalizeCalloutVariant(tagMatch[1]);
          title = (tagMatch[2] || '').trim() || (variant.charAt(0).toUpperCase() + variant.slice(1));
          quoteLines.shift();
        }
      }
      blocks.push({
        type: 'callout',
        variant,
        title,
        text: quoteLines.filter(Boolean).join('\n')
      });
      i = j - 1;
      continue;
    }

    const heading = line.match(/^\s*(#{1,3})\s+(.+?)\s*#*\s*$/);
    if (heading) {
      flushParagraph();
      blocks.push({ type: 'heading', level: heading[1].length, text: heading[2] });
      continue;
    }

    const bullet = line.match(/^\s*(?:[-*]|\d+[.)])\s+(.+?)\s*$/);
    if (bullet) {
      flushParagraph();
      blocks.push({ type: 'bullet', text: bullet[1] });
      continue;
    }

    if (!line.trim()) {
      flushParagraph();
      continue;
    }
    paragraphLines.push(line.trim());
  }

  flushParagraph();
  if (blocks.length > MAX_WORD_BLOCKS) {
    throw new Error(`A Word document can contain at most ${MAX_WORD_BLOCKS} content blocks.`);
  }
  return blocks;
}

export function parseSlideContent(content) {
  return String(content ?? '')
    .split(/\r\n?|\n/)
    .map((line) => line.replace(/^\s*(?:[-*]|\d+[.)])\s+/, '').trim())
    .filter(Boolean);
}

function assertTextBudget(texts, limit, label) {
  const total = texts.reduce((sum, text) => sum + String(text ?? '').length, 0);
  if (total > limit) {
    throw new Error(`${label} is too long. Limit: ${limit.toLocaleString()} characters.`);
  }
}

function trackScripts(text, tracker) {
  const s = detectTextScripts(text);
  if (s.hasTamil) tracker.hasTamil = true;
  if (s.hasHindi) tracker.hasHindi = true;
}

function appendScriptWarnings(warnings, tracker) {
  const notes = [];
  if (tracker.hasTamil) notes.push('Tamil (Noto Sans Tamil)');
  if (tracker.hasHindi) notes.push('Hindi (Noto Sans Devanagari)');
  if (notes.length) {
    warnings.push(`Non-Latin script detected (${notes.join(', ')}); applied appropriate Unicode font hints.`);
  }
}

function collectWordBlockTexts(block) {
  if (!block || typeof block !== 'object') return [];
  if (block.type === 'table') {
    const headers = Array.isArray(block.headers) ? block.headers.map((h) => String(h ?? '')) : [];
    const rows = Array.isArray(block.rows)
      ? block.rows.flatMap((r) => (Array.isArray(r) ? r.map((c) => String(c ?? '')) : [String(r ?? '')]))
      : [];
    return [...headers, ...rows];
  }
  if (block.type === 'callout') {
    return [String(block.title ?? ''), String(block.text ?? '')];
  }
  return [String(block.text ?? '')];
}

function parseInlineMarkdownRuns(rawText, tracker, opts = {}) {
  const text = String(rawText ?? '');
  const defaultFont = opts.defaultFont || 'Calibri';
  const baseBold = !!opts.bold;
  const baseItalics = !!opts.italics;
  const baseColor = opts.color || undefined;
  const baseSize = opts.size || undefined;
  const charSpacing = Number.isFinite(opts.characterSpacingTwips) && opts.characterSpacingTwips !== 0
    ? opts.characterSpacingTwips
    : undefined;
  const tokenRe = /(\[[^\]\n]+\]\([^)\n]+\)|\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;

  const runs = [];
  let lastIndex = 0;
  let match;

  const buildRunOpts = (segText, style = {}) => {
    trackScripts(segText, tracker);
    const fontInfo = resolveFontForText(segText, style.code ? 'Courier New' : defaultFont);
    const runOpts = {
      text: segText,
      bold: baseBold || !!style.bold,
      italics: baseItalics || !!style.italics
    };
    if (style.code || fontInfo.hasTamil || fontInfo.hasHindi || opts.defaultFont) {
      runOpts.font = fontInfo.font;
    }
    if (style.code) {
      runOpts.shading = { type: ShadingType.CLEAR, color: 'auto', fill: 'F1F5F9' };
    }
    if (style.link) {
      runOpts.style = 'Hyperlink';
      runOpts.color = '2563EB';
      runOpts.underline = { type: UnderlineType.SINGLE };
    } else if (baseColor) {
      runOpts.color = baseColor;
    }
    if (baseSize) runOpts.size = baseSize;
    if (charSpacing !== undefined && !style.code) runOpts.characterSpacing = charSpacing;
    return runOpts;
  };

  const pushSegment = (segText, style = {}) => {
    if (!segText) return;
    runs.push(new TextRun(buildRunOpts(segText, style)));
  };

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      pushSegment(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]\n]+)\]\(([^)\n]+)\)$/);
      const label = linkMatch?.[1] ?? token;
      const safeUrl = sanitizeHyperlinkUrl(linkMatch?.[2] ?? '');
      if (safeUrl) {
        runs.push(new ExternalHyperlink({
          link: safeUrl,
          children: [new TextRun(buildRunOpts(label, { link: safeUrl }))]
        }));
      } else {
        pushSegment(label);
      }
    } else if (token.startsWith('**') && token.endsWith('**')) {
      pushSegment(token.slice(2, -2), { bold: true });
    } else if (token.startsWith('`') && token.endsWith('`')) {
      pushSegment(token.slice(1, -1), { code: true });
    } else if (token.startsWith('*') && token.endsWith('*')) {
      pushSegment(token.slice(1, -1), { italics: true });
    }
    lastIndex = tokenRe.lastIndex;
  }

  if (lastIndex < text.length) {
    pushSegment(text.slice(lastIndex));
  }
  if (!runs.length) {
    runs.push(new TextRun({ text: '' }));
  }
  return runs;
}

const CALLOUT_STYLES = {
  note: { fill: 'EEF2FF', accent: '4F46E5', titleColor: '312E81' },
  tip: { fill: 'ECFDF5', accent: '059669', titleColor: '065F46' },
  important: { fill: 'F5F3FF', accent: '7C3AED', titleColor: '4C1D95' },
  warning: { fill: 'FFF7ED', accent: 'EA580C', titleColor: '9A3412' }
};

const WORD_STYLE_PRESETS = {
  'clean-report': {
    font: 'Calibri',
    titleColor: '182230',
    h1Color: '1E1B4B',
    h2Color: '312E81',
    h3Color: '334155',
    justify: false,
    lineSpacing: 276
  },
  'classic-letter': {
    font: 'Times New Roman',
    titleColor: '0F172A',
    h1Color: '0F172A',
    h2Color: '1E293B',
    h3Color: '334155',
    justify: false,
    lineSpacing: 300
  },
  'academic-ieee': {
    font: 'Times New Roman',
    titleColor: '0F172A',
    h1Color: '111827',
    h2Color: '1F2937',
    h3Color: '374151',
    justify: true,
    lineSpacing: 264
  },
  'executive-memo': {
    font: 'Segoe UI',
    titleColor: '1B244D',
    h1Color: '1B244D',
    h2Color: '2D4284',
    h3Color: '475569',
    justify: false,
    lineSpacing: 270
  }
};

const WORD_PAGE_SIZES = {
  A4: [11906, 16838],
  Letter: [12240, 15840],
  Legal: [12240, 20160],
  A5: [8391, 11906]
};

const WORD_MARGIN_TWIPS = {
  normal: 1440,
  narrow: 720,
  wide: 1800
};

export async function buildWordDocumentDetailed({
  title,
  blocks,
  headerText = '',
  footerText = '',
  includePageNumbers = false,
  includeToc = false,
  pageSize = 'A4',
  orientation = 'portrait',
  stylePreset = 'clean-report',
  fontFamily = '',
  fontSizePt = null,
  margins = 'normal',
  lineSpacing = null,
  letterSpacingPt = null
}) {
  if (!Array.isArray(blocks)) {
    throw new Error('Word blocks must be an array.');
  }
  if (blocks.length > MAX_WORD_BLOCKS) {
    throw new Error(`A Word document can contain at most ${MAX_WORD_BLOCKS} content blocks.`);
  }
  const allWordTexts = [
    String(title ?? ''),
    String(headerText ?? ''),
    String(footerText ?? ''),
    ...blocks.flatMap(collectWordBlockTexts)
  ];
  assertTextBudget(allWordTexts, MAX_WORD_TEXT_LENGTH, 'Word content');

  const preset = WORD_STYLE_PRESETS[stylePreset] || WORD_STYLE_PRESETS['clean-report'];
  const cleanFont = String(fontFamily ?? '').split(',')[0].replace(/["']/g, '').trim();
  const activeFont = cleanFont || preset.font;
  const parsedFontPt = fontSizePt !== null && fontSizePt !== undefined ? Number(fontSizePt) : NaN;
  const bodySizeHalfPt = Number.isFinite(parsedFontPt) && parsedFontPt > 0
    ? Math.max(16, Math.min(72, Math.round(parsedFontPt * 2)))
    : undefined;
  const parsedLsPt = letterSpacingPt !== null && letterSpacingPt !== undefined ? Number(letterSpacingPt) : 0;
  const characterSpacingTwips = Number.isFinite(parsedLsPt) && parsedLsPt !== 0
    ? Math.max(-400, Math.min(1000, Math.round(parsedLsPt * 20)))
    : 0;
  const parsedLineMult = lineSpacing !== null && lineSpacing !== undefined ? Number(lineSpacing) : NaN;
  const activeLineSpacing = Number.isFinite(parsedLineMult) && parsedLineMult >= 1 && parsedLineMult <= 3
    ? Math.round(parsedLineMult * 240)
    : preset.lineSpacing;
  const marginTwip = WORD_MARGIN_TWIPS[margins] || WORD_MARGIN_TWIPS.normal;
  const warnings = [];
  if (stylePreset && !WORD_STYLE_PRESETS[stylePreset]) {
    warnings.push(`Unknown stylePreset "${stylePreset}", using "clean-report".`);
  }
  const scripts = { hasTamil: false, hasHindi: false };
  trackScripts(title, scripts);
  if (headerText) trackScripts(headerText, scripts);
  if (footerText) trackScripts(footerText, scripts);

  const effectiveBlocks = [...blocks];
  const normalizedTitle = String(title ?? '').trim().toLowerCase();
  if (
    normalizedTitle &&
    effectiveBlocks[0]?.type === 'heading' &&
    effectiveBlocks[0]?.level === 1 &&
    String(effectiveBlocks[0]?.text ?? '').trim().toLowerCase() === normalizedTitle
  ) {
    effectiveBlocks.shift();
  }

  const titleFont = resolveFontForText(title, activeFont);
  const titleParagraph = new Paragraph({
    heading: HeadingLevel.TITLE,
    spacing: { after: 220 },
    children: [
      new TextRun({
        text: String(title ?? ''),
        bold: true,
        size: 56,
        color: preset.titleColor,
        font: titleFont.hasTamil || titleFont.hasHindi ? titleFont.font : activeFont
      })
    ]
  });

  const children = [titleParagraph];

  if (includeToc) {
    const headings = effectiveBlocks.filter((b) => b && b.type === 'heading' && b.text);
    const tocParagraphs = [
      new Paragraph({
        spacing: { after: 90 },
        children: [new TextRun({ text: 'Table of Contents', bold: true, size: 26, color: preset.h1Color, font: activeFont })]
      })
    ];
    if (headings.length) {
      headings.forEach((h) => {
        const lvl = Math.max(1, Math.min(3, Number(h.level) || 1));
        const indentLeft = (lvl - 1) * 320;
        const hText = String(h.text).trim();
        const hf = resolveFontForText(hText, activeFont);
        tocParagraphs.push(new Paragraph({
          indent: { left: indentLeft },
          spacing: { after: 50 },
          children: [
            new TextRun({
              text: `${lvl === 1 ? '• ' : '◦ '}${hText}`,
              bold: lvl === 1,
              size: lvl === 1 ? 21 : 19,
              color: lvl === 1 ? '1E293B' : '475569',
              font: hf.hasTamil || hf.hasHindi ? hf.font : activeFont
            })
          ]
        }));
      });
    } else {
      tocParagraphs.push(new Paragraph({
        children: [new TextRun({ text: 'No headings found.', italics: true, size: 20, color: '64748B', font: activeFont })]
      }));
    }
    const subtle = { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' };
    children.push(new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      columnWidths: [9000],
      rows: [
        new TableRow({
          children: [
            new TableCell({
              children: tocParagraphs,
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F8FAFC' },
              borders: { top: subtle, bottom: subtle, left: { style: BorderStyle.SINGLE, size: 16, color: preset.h1Color }, right: subtle },
              margins: { top: 140, bottom: 140, left: 200, right: 180 }
            })
          ]
        })
      ]
    }));
    children.push(new Paragraph({ children: [], spacing: { after: 160 } }));
  }

  const headingStyleSpec = {
    1: { heading: HeadingLevel.HEADING_1, size: 40, color: preset.h1Color, spacing: { before: 280, after: 120 } },
    2: { heading: HeadingLevel.HEADING_2, size: 30, color: preset.h2Color, spacing: { before: 220, after: 90 } },
    3: { heading: HeadingLevel.HEADING_3, size: 25, color: preset.h3Color, spacing: { before: 160, after: 60 } }
  };

  for (const block of effectiveBlocks) {
    if (block.type === 'pagebreak') {
      children.push(new Paragraph({ children: [new PageBreak()] }));
      continue;
    }

    if (block.type === 'heading') {
      const spec = headingStyleSpec[block.level] || headingStyleSpec[1];
      children.push(new Paragraph({
        heading: spec.heading,
        spacing: spec.spacing,
        children: parseInlineMarkdownRuns(block.text ?? '', scripts, {
          bold: true,
          size: spec.size,
          color: spec.color,
          defaultFont: activeFont,
          characterSpacingTwips
        })
      }));
      continue;
    }

    if (block.type === 'bullet') {
      children.push(new Paragraph({
        bullet: { level: 0 },
        children: parseInlineMarkdownRuns(block.text ?? '', scripts, {
          defaultFont: activeFont,
          size: bodySizeHalfPt,
          characterSpacingTwips
        })
      }));
      continue;
    }

    if (block.type === 'table') {
      const headers = Array.isArray(block.headers) ? block.headers : [];
      const rows = Array.isArray(block.rows) ? block.rows : [];
      const maxCols = Math.max(1, headers.length, ...rows.map((r) => (Array.isArray(r) ? r.length : 1)));
      const borderDef = { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' };
      const cellBorders = { top: borderDef, bottom: borderDef, left: borderDef, right: borderDef };
      const colTwip = Math.max(900, Math.floor(9000 / maxCols));
      const tableRows = [];

      if (headers.length) {
        tableRows.push(new TableRow({
          tableHeader: true,
          children: Array.from({ length: maxCols }, (_, cIdx) => new TableCell({
            borders: cellBorders,
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'EEF2FF' },
            margins: { top: 100, bottom: 100, left: 140, right: 140 },
            children: [
              new Paragraph({
                children: parseInlineMarkdownRuns(headers[cIdx] ?? '', scripts, { bold: true, color: '1E1B4B', size: 21, defaultFont: activeFont })
              })
            ]
          }))
        }));
      }

      rows.forEach((rawRow, rIdx) => {
        const rowArr = Array.isArray(rawRow) ? rawRow : [rawRow];
        const fill = rIdx % 2 === 1 ? 'F8FAFC' : 'FFFFFF';
        tableRows.push(new TableRow({
          children: Array.from({ length: maxCols }, (_, cIdx) => new TableCell({
            borders: cellBorders,
            shading: { type: ShadingType.CLEAR, color: 'auto', fill },
            margins: { top: 90, bottom: 90, left: 140, right: 140 },
            children: [
              new Paragraph({
                children: parseInlineMarkdownRuns(rowArr[cIdx] ?? '', scripts, { color: '0F172A', size: 21, defaultFont: activeFont })
              })
            ]
          }))
        }));
      });

      if (tableRows.length) {
        children.push(new Table({
          rows: tableRows,
          width: { size: 100, type: WidthType.PERCENTAGE },
          columnWidths: Array(maxCols).fill(colTwip)
        }));
        children.push(new Paragraph({ children: [], spacing: { after: 120 } }));
      }
      continue;
    }

    if (block.type === 'callout') {
      const style = CALLOUT_STYLES[normalizeCalloutVariant(block.variant)] || CALLOUT_STYLES.note;
      const cellParagraphs = [];
      if (block.title) {
        cellParagraphs.push(new Paragraph({
          spacing: { after: 60 },
          children: parseInlineMarkdownRuns(block.title, scripts, { bold: true, color: style.titleColor, size: 22, defaultFont: activeFont })
        }));
      }
      const rawBody = Array.isArray(block.lines)
        ? block.lines.join('\n')
        : Array.isArray(block.items)
          ? block.items.join('\n')
          : (block.text ?? block.body ?? block.content ?? '');
      const bodyLines = String(rawBody).split('\n').filter(Boolean);
      if (bodyLines.length) {
        bodyLines.forEach((line, lIdx) => {
          cellParagraphs.push(new Paragraph({
            spacing: { after: lIdx < bodyLines.length - 1 ? 60 : 0 },
            children: parseInlineMarkdownRuns(line, scripts, { color: '1E293B', size: 21, defaultFont: activeFont })
          }));
        });
      } else if (!cellParagraphs.length) {
        cellParagraphs.push(new Paragraph({ children: [new TextRun('')] }));
      }

      const subtle = { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' };
      children.push(new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        columnWidths: [9000],
        rows: [
          new TableRow({
            children: [
              new TableCell({
                children: cellParagraphs,
                shading: { type: ShadingType.CLEAR, color: 'auto', fill: style.fill },
                borders: {
                  top: subtle,
                  bottom: subtle,
                  right: subtle,
                  left: { style: BorderStyle.SINGLE, size: 24, color: style.accent }
                },
                margins: { top: 140, bottom: 140, left: 200, right: 180 }
              })
            ]
          })
        ]
      }));
      children.push(new Paragraph({ children: [], spacing: { after: 140 } }));
      continue;
    }

    children.push(new Paragraph({
      alignment: preset.justify ? AlignmentType.JUSTIFIED : AlignmentType.LEFT,
      spacing: { after: 160, line: activeLineSpacing },
      children: parseInlineMarkdownRuns(block.text ?? '', scripts, {
        defaultFont: activeFont,
        size: bodySizeHalfPt,
        characterSpacingTwips
      })
    }));
  }

  appendScriptWarnings(warnings, scripts);

  const dims = WORD_PAGE_SIZES[pageSize] || WORD_PAGE_SIZES.A4;
  const isLandscape = orientation === 'landscape';
  const sectionEntry = {
    properties: {
      page: {
        size: {
          width: isLandscape ? dims[1] : dims[0],
          height: isLandscape ? dims[0] : dims[1],
          orientation: isLandscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT
        },
        margin: {
          top: marginTwip,
          bottom: marginTwip,
          left: marginTwip,
          right: marginTwip
        }
      }
    },
    children
  };

  const trimmedHeader = String(headerText ?? '').trim();
  if (trimmedHeader) {
    sectionEntry.headers = {
      default: new Header({
        children: [
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            children: parseInlineMarkdownRuns(trimmedHeader, scripts, { size: 18, color: '64748B', defaultFont: activeFont })
          })
        ]
      })
    };
  }

  const trimmedFooter = String(footerText ?? '').trim();
  if (trimmedFooter || includePageNumbers) {
    const footerChildren = [];
    if (trimmedFooter) {
      footerChildren.push(...parseInlineMarkdownRuns(trimmedFooter, scripts, { size: 18, color: '64748B', defaultFont: activeFont }));
    }
    if (trimmedFooter && includePageNumbers) {
      footerChildren.push(new TextRun({ text: '   |   ', size: 18, color: '94A3B8', font: activeFont }));
    }
    if (includePageNumbers) {
      footerChildren.push(
        new TextRun({ text: 'Page ', size: 18, color: '64748B', font: activeFont }),
        new TextRun({ children: [PageNumber.CURRENT], size: 18, color: '64748B', font: activeFont }),
        new TextRun({ text: ' of ', size: 18, color: '64748B', font: activeFont }),
        new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 18, color: '64748B', font: activeFont })
      );
    }
    sectionEntry.footers = {
      default: new Footer({
        children: [
          new Paragraph({
            alignment: includePageNumbers && !trimmedFooter ? AlignmentType.RIGHT : AlignmentType.CENTER,
            children: footerChildren
          })
        ]
      })
    };
  }

  const document = new Document({
    creator: 'Kaakitham MCP',
    title,
    styles: {
      default: {
        document: {
          run: {
            font: activeFont,
            size: bodySizeHalfPt || 22
          }
        }
      },
      paragraphStyles: [
        {
          id: 'Title',
          name: 'Title',
          basedOn: 'Normal',
          next: 'Normal',
          run: { font: activeFont, size: 56, bold: true, color: preset.titleColor },
          paragraph: { spacing: { after: 220 } }
        },
        {
          id: 'Heading1',
          name: 'heading 1',
          basedOn: 'Normal',
          next: 'Normal',
          quickFormat: true,
          run: { font: activeFont, size: 40, bold: true, color: preset.h1Color },
          paragraph: { spacing: { before: 280, after: 120 }, outlineLevel: 0 }
        },
        {
          id: 'Heading2',
          name: 'heading 2',
          basedOn: 'Normal',
          next: 'Normal',
          quickFormat: true,
          run: { font: activeFont, size: 30, bold: true, color: preset.h2Color },
          paragraph: { spacing: { before: 220, after: 90 }, outlineLevel: 1 }
        },
        {
          id: 'Heading3',
          name: 'heading 3',
          basedOn: 'Normal',
          next: 'Normal',
          quickFormat: true,
          run: { font: activeFont, size: 25, bold: true, color: preset.h3Color },
          paragraph: { spacing: { before: 160, after: 60 }, outlineLevel: 2 }
        }
      ]
    },
    sections: [sectionEntry]
  });
  const buffer = await Packer.toBuffer(document);
  return { buffer, warnings, blockCount: effectiveBlocks.length };
}

export async function buildWordDocument({ title, blocks, ...rest }) {
  const { buffer } = await buildWordDocumentDetailed({ title, blocks, ...rest });
  return buffer;
}

function normalizeStringList(val) {
  if (Array.isArray(val)) {
    return val.map((item) => String(item ?? '').trim()).filter(Boolean);
  }
  if (typeof val === 'string') {
    return parseSlideContent(val);
  }
  return [];
}

function getTransitionXml(transitionName) {
  switch (transitionName) {
    case 'fade':
      return '<p:transition spd="med"><p:fade/></p:transition>';
    case 'push':
      return '<p:transition spd="med"><p:push dir="l"/></p:transition>';
    case 'wipe':
      return '<p:transition spd="med"><p:wipe dir="r"/></p:transition>';
    case 'zoom':
      return '<p:transition spd="med"><p:zoom dir="out"/></p:transition>';
    case 'split':
      return '<p:transition spd="med"><p:split orient="horz" dir="out"/></p:transition>';
    case 'cover':
      return '<p:transition spd="med"><p:cover dir="l"/></p:transition>';
    case 'dissolve':
      return '<p:transition spd="med"><p:dissolve/></p:transition>';
    case 'flip':
      return '<p:transition spd="med"><p:wedge/></p:transition>';
    default:
      return null;
  }
}

const ANIMATION_PRESET_MAP = {
  'fade-in': { presetID: 10, presetSubtype: 0, filter: 'fade', dur: 500 },
  'fly-in': { presetID: 22, presetSubtype: 4, filter: 'wipe(up)', dur: 550 },
  'zoom-in': { presetID: 16, presetSubtype: 16, filter: 'box(out)', dur: 520 },
  wipe: { presetID: 22, presetSubtype: 8, filter: 'wipe(right)', dur: 520 },
  bounce: { presetID: 18, presetSubtype: 0, filter: 'plus(out)', dur: 620 },
  'stagger-bullets': { presetID: 10, presetSubtype: 0, filter: 'fade', dur: 450 }
};

function isSlideChromeShape(block, tag) {
  if (tag !== 'p:sp') return false;
  if (/<p:ph\b[^>]*type="sldNum"/i.test(block)) return true;
  if (/<a:prstGeom\b[^>]*prst="line"/i.test(block) && !/<a:t\b/.test(block)) return true;
  if (!/<a:t\b/.test(block)) {
    const offZero = /<a:off\b[^>]*x="0"[^>]*y="0"/.test(block);
    const extMatch = block.match(/<a:ext\b[^>]*cx="(\d+)"[^>]*cy="(\d+)"/);
    if (extMatch && (Number(extMatch[1]) >= 9000000 && Number(extMatch[2]) >= 5000000)) {
      return true;
    }
    if (extMatch && (Number(extMatch[1]) <= 220000 || Number(extMatch[2]) <= 120000)) {
      return true;
    }
  }
  const yMatch = block.match(/<a:off\b[^>]*\by="(\d+)"/);
  if (yMatch && Number(yMatch[1]) >= 6300000 && /sz="9[05]0"/.test(block)) return true;
  return false;
}

function extractAnimatableSlideTargets(slideXml) {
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
    const pCount = /<a:t\b/.test(block) ? (block.match(/<a:p\b/g) || []).length : 0;
    const entry = { spid, tag, pCount };
    allTargets.push(entry);
    if (!isSlideChromeShape(block, tag)) {
      contentTargets.push(entry);
    }
  }
  return contentTargets.length ? contentTargets : allTargets;
}

function buildEffectParXml(preset, tgtXml, nodeType, delayMs, allocId) {
  const effId = allocId();
  const setId = allocId();
  const animId = allocId();
  return (
    `<p:par><p:cTn id="${effId}" presetID="${preset.presetID}" presetClass="entr" presetSubtype="${preset.presetSubtype}" fill="hold" grpId="0" nodeType="${nodeType}">` +
    `<p:stCondLst><p:cond delay="${delayMs}"/></p:stCondLst><p:childTnLst>` +
    `<p:set><p:cBhvr><p:cTn id="${setId}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn><p:tgtEl>${tgtXml}</p:tgtEl><p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="visible"/></p:to></p:set>` +
    `<p:animEffect transition="in" filter="${preset.filter}"><p:cBhvr><p:cTn id="${animId}" dur="${preset.dur}"/><p:tgtEl>${tgtXml}</p:tgtEl></p:cBhvr></p:animEffect>` +
    `</p:childTnLst></p:cTn></p:par>`
  );
}

function getTimingXmlForSlide(slideXml, animationName) {
  if (!animationName || animationName === 'none') return null;
  const preset = ANIMATION_PRESET_MAP[animationName];
  if (!preset) return null;
  const targets = extractAnimatableSlideTargets(slideXml);
  if (!targets.length) return null;

  const isStagger = animationName === 'stagger-bullets';
  let nextCtnId = 1;
  const allocId = () => nextCtnId++;
  const tmRootId = allocId();
  const mainSeqId = allocId();
  const mainSeqPars = [];
  const bldEntries = [];

  if (isStagger) {
    for (const target of targets) {
      const useParagraphStagger = target.tag === 'p:sp' && target.pCount > 1;
      if (useParagraphStagger) {
        bldEntries.push(`<p:bldP spid="${target.spid}" grpId="0" build="p" bldLvl="1"/>`);
        for (let pIdx = 0; pIdx < target.pCount; pIdx++) {
          const outerId = allocId();
          const wrapId = allocId();
          const tgtXml = `<p:spTgt spid="${target.spid}"><p:txEl><p:pRg st="${pIdx}" end="${pIdx}"/></p:txEl></p:spTgt>`;
          const effXml = buildEffectParXml(preset, tgtXml, 'clickEffect', 0, allocId);
          mainSeqPars.push(
            `<p:par><p:cTn id="${outerId}" fill="hold"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst><p:childTnLst>` +
            `<p:par><p:cTn id="${wrapId}" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>${effXml}</p:childTnLst></p:cTn></p:par>` +
            `</p:childTnLst></p:cTn></p:par>`
          );
        }
      } else {
        if (target.tag === 'p:sp' && target.pCount > 0) {
          bldEntries.push(`<p:bldP spid="${target.spid}" grpId="0"/>`);
        }
        const outerId = allocId();
        const wrapId = allocId();
        const tgtXml = `<p:spTgt spid="${target.spid}"/>`;
        const effXml = buildEffectParXml(preset, tgtXml, 'clickEffect', 0, allocId);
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
      if (target.tag === 'p:sp' && target.pCount > 0) {
        bldEntries.push(`<p:bldP spid="${target.spid}" grpId="0"/>`);
      }
      const tgtXml = `<p:spTgt spid="${target.spid}"/>`;
      const nodeType = idx === 0 ? 'clickEffect' : 'withEffect';
      const delayMs = idx === 0 ? 0 : Math.min(480, idx * 80);
      effectPars.push(buildEffectParXml(preset, tgtXml, nodeType, delayMs, allocId));
    });
    mainSeqPars.push(
      `<p:par><p:cTn id="${outerId}" fill="hold"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst><p:childTnLst>` +
      `<p:par><p:cTn id="${wrapId}" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>${effectPars.join('')}</p:childTnLst></p:cTn></p:par>` +
      `</p:childTnLst></p:cTn></p:par>`
    );
  }

  const bldLstXml = bldEntries.length ? `<p:bldLst>${bldEntries.join('')}</p:bldLst>` : '';
  return (
    `<p:timing><p:tnLst><p:par><p:cTn id="${tmRootId}" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>` +
    `<p:seq concurrent="1" nextAc="seek"><p:cTn id="${mainSeqId}" dur="indefinite" nodeType="mainSeq"><p:childTnLst>${mainSeqPars.join('')}</p:childTnLst></p:cTn>` +
    `<p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>` +
    `<p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst>` +
    `</p:seq></p:childTnLst></p:cTn></p:par></p:tnLst>${bldLstXml}</p:timing>`
  );
}

function insertIntoSlideSchemaOrder(xml, snippet) {
  if (!snippet) return xml;
  const extMatch = xml.match(/<p:extLst\b/);
  if (extMatch && extMatch.index !== undefined) {
    return xml.slice(0, extMatch.index) + snippet + xml.slice(extMatch.index);
  }
  return xml.replace('</p:sld>', `${snippet}</p:sld>`);
}

function fitImageToBox(imgW, imgH, box) {
  const safeW = Math.max(1, Number(imgW) || 800);
  const safeH = Math.max(1, Number(imgH) || 600);
  const scale = Math.min(box.w / safeW, box.h / safeH);
  const w = +(safeW * scale).toFixed(3);
  const h = +(safeH * scale).toFixed(3);
  const x = +(box.x + (box.w - w) / 2).toFixed(3);
  const y = +(box.y + (box.h - h) / 2).toFixed(3);
  return { x, y, w, h };
}

function addSlideChrome(slide, theme, bgHex, isBlank, options = {}, tracker = { hasTamil: false, hasHindi: false }) {
  slide.background = { color: bgHex };
  if (isBlank) return;
  slide.addShape('rect', {
    x: 0,
    y: 0,
    w: 0.16,
    h: SLIDE_H,
    fill: { color: theme.primary },
    line: { color: theme.primary, transparency: 100 }
  });
  slide.addShape('line', {
    x: 0.72,
    y: 6.93,
    w: 11.86,
    h: 0,
    line: { color: theme.border, width: 0.7 }
  });
  const footerText = String(options.footerText ?? '').trim();
  if (footerText) {
    trackScripts(footerText, tracker);
    const { font } = resolveFontForText(footerText, 'Aptos');
    slide.addText(footerText, {
      x: 0.72,
      y: 7.0,
      w: 10.8,
      h: 0.34,
      fontFace: font,
      fontSize: 9.5,
      color: theme.muted,
      valign: 'mid',
      margin: 0
    });
  }
  if (options.showSlideNumbers !== false) {
    slide.slideNumber = {
      x: 12.15,
      y: 7.05,
      color: theme.muted,
      fontFace: 'Aptos',
      fontSize: 9
    };
  }
}

function computeAdaptiveBulletFontSize(items, box, baseSize) {
  const count = items.length;
  const totalChars = items.reduce((sum, line) => sum + String(line || '').length, 0);
  const charsPerLine = Math.max(28, Math.floor((box.w || 10) * 8.5));
  const estLines = items.reduce((sum, line) => sum + Math.max(1, Math.ceil(String(line || '').length / charsPerLine)), 0);
  let size = baseSize;
  if (count >= 9 || estLines >= 14 || totalChars > 700) size = Math.min(size, 13.5);
  else if (count >= 7 || estLines >= 10 || totalChars > 480) size = Math.min(size, 15.5);
  if (estLines >= 20 || totalChars > 1050) size = Math.min(size, 11.5);
  return size;
}

function addBulletsText(slide, items, box, theme, fontSize, tracker) {
  if (!items || !items.length) return;
  const adaptiveSize = computeAdaptiveBulletFontSize(items, box, fontSize);
  const runs = [];
  items.forEach((line, idx) => {
    trackScripts(line, tracker);
    const { font } = resolveFontForText(line, 'Aptos');
    runs.push({
      text: line,
      options: {
        fontFace: font,
        fontSize: adaptiveSize,
        color: theme.text,
        bullet: { indent: 18, color: theme.accent || theme.primary },
        breakLine: idx < items.length - 1
      }
    });
  });

  slide.addText(runs, {
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    hanging: 4,
    paraSpaceAfter: adaptiveSize <= 14 ? 7 : 12,
    valign: 'top',
    margin: 0.04,
    fit: 'shrink'
  });
}

function addSlideTitle(slide, titleText, box, theme, fontSize, align, tracker) {
  if (!titleText) return;
  trackScripts(titleText, tracker);
  const { font } = resolveFontForText(titleText, 'Aptos Display');
  slide.addText(titleText, {
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    fontFace: font,
    fontSize,
    bold: true,
    color: theme.text,
    align: align || 'left',
    valign: 'mid',
    margin: 0,
    fit: 'shrink'
  });
  const underlineW = align === 'center' ? Math.min(2.4, box.w * 0.35) : Math.min(2.2, box.w * 0.25);
  const underlineX = align === 'center' ? box.x + (box.w - underlineW) / 2 : box.x;
  const underlineY = Math.min(SLIDE_H - 0.85, box.y + box.h + 0.04);
  slide.addShape('rect', {
    x: underlineX,
    y: underlineY,
    w: underlineW,
    h: 0.045,
    fill: { color: theme.accent || theme.primary },
    line: { color: theme.accent || theme.primary, transparency: 100 }
  });
}

function addSlideTable(slide, tableSpec, box, theme, tracker, warnings) {
  const headers = Array.isArray(tableSpec?.headers) ? tableSpec.headers.map((h) => String(h ?? '')) : [];
  const rawRows = Array.isArray(tableSpec?.rows) ? tableSpec.rows : [];
  const allRows = [];

  if (headers.length) {
    allRows.push(headers.map((text) => {
      trackScripts(text, tracker);
      const { font } = resolveFontForText(text, 'Aptos');
      return {
        text,
        options: {
          bold: true,
          fontFace: font,
          fontSize: 13,
          color: 'FFFFFF',
          fill: { color: theme.primary },
          border: { type: 'solid', pt: 1, color: theme.border },
          valign: 'middle',
          margin: [5, 7, 5, 7]
        }
      };
    }));
  }

  rawRows.forEach((row, rIdx) => {
    const cells = Array.isArray(row) ? row : [row];
    const rowFill = rIdx % 2 === 0 ? theme.surface : theme.background;
    allRows.push(cells.map((cell) => {
      const text = String(cell ?? '');
      trackScripts(text, tracker);
      const { font } = resolveFontForText(text, 'Aptos');
      return {
        text,
        options: {
          fontFace: font,
          fontSize: 12.5,
          color: theme.text,
          fill: { color: rowFill },
          border: { type: 'solid', pt: 1, color: theme.border },
          valign: 'middle',
          margin: [5, 7, 5, 7]
        }
      };
    }));
  });

  if (!allRows.length) {
    warnings.push('Table slide had no headers or rows.');
    return;
  }

  const maxCols = Math.max(1, ...allRows.map((r) => r.length));
  allRows.forEach((r) => {
    while (r.length < maxCols) {
      r.push({
        text: '',
        options: {
          fill: { color: theme.surface },
          border: { type: 'solid', pt: 1, color: theme.border }
        }
      });
    }
  });

  let colW;
  if (Array.isArray(tableSpec?.colWidths) && tableSpec.colWidths.length === maxCols) {
    const sum = tableSpec.colWidths.reduce((acc, v) => acc + (Number(v) || 0), 0);
    colW = sum > 0
      ? tableSpec.colWidths.map((v) => +(((Number(v) || 1) / sum) * box.w).toFixed(3))
      : Array(maxCols).fill(+(box.w / maxCols).toFixed(3));
  } else {
    colW = Array(maxCols).fill(+(box.w / maxCols).toFixed(3));
  }

  slide.addTable(allRows, {
    x: box.x,
    y: box.y,
    w: box.w,
    colW,
    border: { type: 'solid', pt: 1, color: theme.border }
  });
}

function addSlideChart(slide, presentation, chartSpec, box, theme, tracker, warnings) {
  const typeKey = String(chartSpec?.type || 'bar').toLowerCase();
  const chartType = presentation.ChartType[typeKey] || presentation.ChartType.bar;
  if (!presentation.ChartType[typeKey]) {
    warnings.push(`Unsupported chart type "${chartSpec?.type}", defaulted to bar chart.`);
  }

  const categories = Array.isArray(chartSpec?.categories) ? chartSpec.categories.map((c) => String(c ?? '')) : [];
  categories.forEach((c) => trackScripts(c, tracker));

  const seriesList = Array.isArray(chartSpec?.series) ? chartSpec.series : [];
  if (!categories.length || !seriesList.length) {
    warnings.push('Chart slide is missing categories or series data.');
    return;
  }

  const chartData = seriesList.map((s) => {
    const name = String(s?.name ?? 'Series');
    trackScripts(name, tracker);
    const values = categories.map((_, idx) => {
      const n = Number(Array.isArray(s?.values) ? s.values[idx] : 0);
      return Number.isFinite(n) ? n : 0;
    });
    return { name, labels: categories, values };
  });

  const colors = typeKey === 'pie'
    ? categories.map((_, idx) => theme.chartColors[idx % theme.chartColors.length])
    : seriesList.map((s, idx) => normalizeHex(s?.color) || theme.chartColors[idx % theme.chartColors.length]);

  const chartTitle = chartSpec?.title ? String(chartSpec.title) : '';
  if (chartTitle) trackScripts(chartTitle, tracker);
  const titleFont = resolveFontForText(chartTitle || categories.join(' '), 'Aptos').font;

  slide.addShape('roundRect', {
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    rectRadius: 0.08,
    fill: { color: theme.surface },
    line: { color: theme.border, width: 1 }
  });

  slide.addChart(chartType, chartData, {
    x: +(box.x + 0.18).toFixed(3),
    y: +(box.y + 0.16).toFixed(3),
    w: +(box.w - 0.36).toFixed(3),
    h: +(box.h - 0.32).toFixed(3),
    chartColors: colors,
    showTitle: !!chartTitle,
    title: chartTitle,
    titleColor: theme.text,
    titleFontFace: titleFont,
    titleFontSize: 13,
    showLegend: seriesList.length > 1 || typeKey === 'pie',
    legendPos: 'b',
    legendColor: theme.muted,
    legendFontFace: 'Aptos',
    legendFontSize: 10,
    catAxisLabelColor: theme.muted,
    valAxisLabelColor: theme.muted,
    catAxisLabelFontFace: titleFont,
    valAxisLabelFontFace: 'Aptos',
    dataLabelColor: theme.text,
    showValue: typeKey !== 'line'
  });
}

function collectSlideTexts(slideInput, bullets, leftCol, rightCol) {
  const texts = [
    slideInput.title ?? '',
    slideInput.subtitle ?? '',
    ...bullets,
    ...leftCol,
    ...rightCol,
    slideInput.leftTitle ?? '',
    slideInput.rightTitle ?? '',
    slideInput.takeaway ?? '',
    slideInput.calloutText ?? '',
    slideInput.callout ?? '',
    slideInput.statement ?? '',
    slideInput.highlight ?? '',
    slideInput.summary ?? '',
    slideInput.image?.caption ?? '',
    slideInput.notes ?? ''
  ];
  if (slideInput.table) {
    if (Array.isArray(slideInput.table.headers)) {
      texts.push(...slideInput.table.headers.map((h) => String(h ?? '')));
    }
    if (Array.isArray(slideInput.table.rows)) {
      slideInput.table.rows.forEach((row) => {
        if (Array.isArray(row)) row.forEach((c) => texts.push(String(c ?? '')));
      });
    }
  }
  if (slideInput.chart) {
    texts.push(slideInput.chart.title ?? '');
    if (Array.isArray(slideInput.chart.categories)) {
      texts.push(...slideInput.chart.categories.map((c) => String(c ?? '')));
    }
    if (Array.isArray(slideInput.chart.series)) {
      slideInput.chart.series.forEach((s) => texts.push(String(s?.name ?? '')));
    }
  }
  return texts;
}

export async function buildPowerPointDetailed({
  title,
  theme: themeName = 'kaakitham-indigo',
  themeColors = null,
  accentColor = null,
  footerText = '',
  showSlideNumbers = true,
  slides
}) {
  if (!Array.isArray(slides) || slides.length === 0) {
    throw new Error('Presentation must contain at least 1 slide.');
  }
  if (slides.length > MAX_SLIDES) {
    throw new Error(`A PowerPoint file can contain at most ${MAX_SLIDES} slides.`);
  }

  const normalizedSlides = slides.map((slideInput) => {
    const bullets = Array.isArray(slideInput?.bullets)
      ? slideInput.bullets.map((b) => String(b ?? '').trim()).filter(Boolean)
      : parseSlideContent(slideInput?.content ?? '');
    if (bullets.length > 12) {
      throw new Error('Each slide can contain at most 12 bullet points.');
    }
    const leftColumn = normalizeStringList(slideInput?.leftColumn ?? slideInput?.leftContent);
    const rightColumn = normalizeStringList(slideInput?.rightColumn ?? slideInput?.rightContent);
    return {
      ...slideInput,
      title: String(slideInput?.title ?? ''),
      bullets,
      leftColumn,
      rightColumn
    };
  });

  const allTexts = [title];
  normalizedSlides.forEach((s) => {
    allTexts.push(...collectSlideTexts(s, s.bullets, s.leftColumn, s.rightColumn));
  });
  assertTextBudget(allTexts, MAX_SLIDE_TEXT_LENGTH, 'PowerPoint content');

  const { theme: resolvedTheme, warnings: themeWarnings } = resolveTheme(themeName, themeColors, accentColor);
  const warnings = [...themeWarnings];
  const scripts = { hasTamil: false, hasHindi: false };
  trackScripts(title, scripts);

  const presentation = new pptxgen();
  presentation.layout = 'LAYOUT_WIDE';
  presentation.author = 'Kaakitham MCP';
  presentation.subject = 'AI-generated or revised presentation';
  presentation.title = String(title ?? 'Kaakitham Presentation');
  presentation.company = 'Kaakitham';
  presentation.lang = 'en-US';
  presentation.theme = {
    headFontFace: 'Aptos Display',
    bodyFontFace: 'Aptos',
    lang: 'en-US'
  };

  const slideTransitions = [];
  const slideAnimations = [];

  for (let index = 0; index < normalizedSlides.length; index++) {
    const s = normalizedSlides[index];
    const slide = presentation.addSlide();

    const supportedLayouts = new Set([...SLIDE_LAYOUTS, 'title-and-bullets', 'key-takeaway', 'callout']);
    let layout = s.layout;
    if (layout && !supportedLayouts.has(layout)) {
      warnings.push(`Slide ${index + 1}: unknown layout "${layout}", falling back to "title-bullets".`);
      layout = null;
    }
    if (layout === 'title-and-bullets') layout = 'title-bullets';
    if (!layout) {
      if (s.chart) layout = 'chart';
      else if (s.table) layout = 'table';
      else if (s.image) layout = 'image-plus-text';
      else if (s.leftColumn.length || s.rightColumn.length) layout = 'two-column';
      else if (index === 0 && s.bullets.length <= 3) layout = 'title';
      else layout = 'title-bullets';
    }

    let bgHex = resolvedTheme.background;
    if (s.background) {
      const customBg = normalizeHex(s.background);
      if (!customBg) {
        throw new Error(`Slide ${index + 1}: invalid background hex "${s.background}". Expected a 6-digit hex color like "#0F172A".`);
      }
      bgHex = customBg;
    }

    let transition = s.transition || 'none';
    if (!SLIDE_TRANSITIONS.includes(transition)) {
      warnings.push(`Slide ${index + 1}: unknown transition "${transition}", ignored.`);
      transition = 'none';
    }
    slideTransitions.push(transition);

    let animation = s.animation || 'none';
    if (!SLIDE_ANIMATIONS.includes(animation)) {
      warnings.push(`Slide ${index + 1}: unknown animation "${animation}", ignored.`);
      animation = 'none';
    }
    slideAnimations.push(animation);

    const isBlank = layout === 'blank';
    addSlideChrome(slide, resolvedTheme, bgHex, isBlank, { footerText, showSlideNumbers }, scripts);

    let resolvedImage = null;
    if (s.image) {
      resolvedImage = await resolveSlideImage(s.image);
      if (resolvedImage.warning) {
        warnings.push(`Slide ${index + 1} image: ${resolvedImage.warning}`);
        resolvedImage = null;
      } else if (Array.isArray(resolvedImage.warnings) && resolvedImage.warnings.length) {
        resolvedImage.warnings.forEach((w) => warnings.push(`Slide ${index + 1} image: ${w}`));
      }
    }

    const imgPos = String(s.image?.position || 'right').toLowerCase();
    if (resolvedImage && imgPos === 'background') {
      slide.addImage({
        data: resolvedImage.dataUri,
        x: 0,
        y: 0,
        w: SLIDE_W,
        h: SLIDE_H
      });
      if (!isBlank) {
        slide.addShape('rect', {
          x: 0.65,
          y: 0.48,
          w: 12.0,
          h: 6.35,
          fill: { color: resolvedTheme.surface, transparency: 16 },
          line: { color: resolvedTheme.border, width: 0.75 }
        });
      }
    }

    if (layout === 'blank') {
      if (resolvedImage && imgPos !== 'background') {
        const fitted = fitImageToBox(resolvedImage.width, resolvedImage.height, { x: 0.6, y: 0.5, w: 12.13, h: 6.5 });
        slide.addImage({ data: resolvedImage.dataUri, ...fitted });
      }
      if (s.notes) {
        trackScripts(s.notes, scripts);
        slide.addNotes(s.notes);
      }
      continue;
    }

    if (layout === 'title') {
      addSlideTitle(slide, s.title, { x: 1.0, y: 1.95, w: 11.3, h: 1.25 }, resolvedTheme, 36, 'left', scripts);
      slide.addShape('rect', {
        x: 1.0,
        y: 3.3,
        w: 2.2,
        h: 0.08,
        fill: { color: resolvedTheme.accent },
        line: { color: resolvedTheme.accent, transparency: 100 }
      });
      const subStr = String(s.subtitle || '').trim();
      if (subStr) {
        trackScripts(subStr, scripts);
        const { font: subFont } = resolveFontForText(subStr, 'Aptos');
        slide.addText(subStr, {
          x: 1.0,
          y: 3.55,
          w: 10.9,
          h: 0.9,
          fontFace: subFont,
          fontSize: 21,
          color: resolvedTheme.text,
          align: 'left',
          valign: 'top',
          margin: 0.04,
          fit: 'shrink'
        });
      }
      if (s.bullets.length) {
        addBulletsText(slide, s.bullets, { x: 1.0, y: subStr ? 4.55 : 3.6, w: 10.9, h: subStr ? 2.1 : 2.4 }, resolvedTheme, 20, scripts);
      }
    } else if (layout === 'two-column') {
      addSlideTitle(slide, s.title, { x: 0.85, y: 0.52, w: 11.6, h: 0.82 }, resolvedTheme, 26, 'left', scripts);
      let leftItems = s.leftColumn;
      let rightItems = s.rightColumn;
      if (!leftItems.length && !rightItems.length && s.bullets.length) {
        const mid = Math.ceil(s.bullets.length / 2);
        leftItems = s.bullets.slice(0, mid);
        rightItems = s.bullets.slice(mid);
      }
      const leftBox = { x: 0.85, y: 1.62, w: 5.55, h: 5.0 };
      const rightBox = { x: 6.75, y: 1.62, w: 5.55, h: 5.0 };
      [leftBox, rightBox].forEach((b) => {
        slide.addShape('roundRect', {
          x: b.x,
          y: b.y,
          w: b.w,
          h: b.h,
          rectRadius: 0.08,
          fill: { color: resolvedTheme.surface },
          line: { color: resolvedTheme.border, width: 1 }
        });
      });

      const leftTitle = s.leftTitle ? String(s.leftTitle) : '';
      const rightTitle = s.rightTitle ? String(s.rightTitle) : '';
      if (leftTitle) {
        addSlideTitle(slide, leftTitle, { x: leftBox.x + 0.25, y: leftBox.y + 0.16, w: leftBox.w - 0.5, h: 0.45 }, resolvedTheme, 17, 'left', scripts);
      }
      if (rightTitle) {
        addSlideTitle(slide, rightTitle, { x: rightBox.x + 0.25, y: rightBox.y + 0.16, w: rightBox.w - 0.5, h: 0.45 }, resolvedTheme, 17, 'left', scripts);
      }
      addBulletsText(
        slide,
        leftItems,
        { x: leftBox.x + 0.25, y: leftBox.y + (leftTitle ? 0.68 : 0.24), w: leftBox.w - 0.5, h: leftBox.h - (leftTitle ? 0.86 : 0.44) },
        resolvedTheme,
        17,
        scripts
      );
      addBulletsText(
        slide,
        rightItems,
        { x: rightBox.x + 0.25, y: rightBox.y + (rightTitle ? 0.68 : 0.24), w: rightBox.w - 0.5, h: rightBox.h - (rightTitle ? 0.86 : 0.44) },
        resolvedTheme,
        17,
        scripts
      );
    } else if (layout === 'image-plus-text') {
      addSlideTitle(slide, s.title, { x: 0.85, y: 0.52, w: 11.6, h: 0.82 }, resolvedTheme, 26, 'left', scripts);
      if (resolvedImage && imgPos === 'full') {
        const fitted = fitImageToBox(resolvedImage.width, resolvedImage.height, { x: 0.9, y: 1.55, w: 11.5, h: 4.85 });
        slide.addImage({ data: resolvedImage.dataUri, ...fitted });
        if (s.image?.caption) {
          trackScripts(s.image.caption, scripts);
          const capFont = resolveFontForText(s.image.caption, 'Aptos').font;
          slide.addText(String(s.image.caption), {
            x: 0.9,
            y: 6.45,
            w: 11.5,
            h: 0.35,
            fontFace: capFont,
            fontSize: 11,
            italic: true,
            color: resolvedTheme.muted,
            align: 'center'
          });
        }
      } else if (resolvedImage && imgPos === 'left') {
        const imgBox = { x: 0.85, y: 1.62, w: 5.5, h: 4.65 };
        const fitted = fitImageToBox(resolvedImage.width, resolvedImage.height, imgBox);
        slide.addImage({ data: resolvedImage.dataUri, ...fitted });
        if (s.image?.caption) {
          trackScripts(s.image.caption, scripts);
          const capFont = resolveFontForText(s.image.caption, 'Aptos').font;
          slide.addText(String(s.image.caption), {
            x: imgBox.x,
            y: 6.35,
            w: imgBox.w,
            h: 0.35,
            fontFace: capFont,
            fontSize: 11,
            italic: true,
            color: resolvedTheme.muted,
            align: 'center'
          });
        }
        addBulletsText(slide, s.bullets, { x: 6.65, y: 1.68, w: 5.75, h: 4.9 }, resolvedTheme, 18, scripts);
      } else if (resolvedImage && imgPos !== 'background') {
        addBulletsText(slide, s.bullets, { x: 0.88, y: 1.68, w: 5.65, h: 4.9 }, resolvedTheme, 18, scripts);
        const imgBox = { x: 6.8, y: 1.62, w: 5.55, h: 4.65 };
        const fitted = fitImageToBox(resolvedImage.width, resolvedImage.height, imgBox);
        slide.addImage({ data: resolvedImage.dataUri, ...fitted });
        if (s.image?.caption) {
          trackScripts(s.image.caption, scripts);
          const capFont = resolveFontForText(s.image.caption, 'Aptos').font;
          slide.addText(String(s.image.caption), {
            x: imgBox.x,
            y: 6.35,
            w: imgBox.w,
            h: 0.35,
            fontFace: capFont,
            fontSize: 11,
            italic: true,
            color: resolvedTheme.muted,
            align: 'center'
          });
        }
      } else {
        addBulletsText(slide, s.bullets, { x: 0.95, y: 1.72, w: 11.4, h: 4.9 }, resolvedTheme, 19, scripts);
      }
    } else if (layout === 'table') {
      addSlideTitle(slide, s.title, { x: 0.85, y: 0.52, w: 11.6, h: 0.82 }, resolvedTheme, 26, 'left', scripts);
      if (s.table) {
        addSlideTable(slide, s.table, { x: 0.85, y: 1.62, w: 11.6 }, resolvedTheme, scripts, warnings);
      } else if (s.bullets.length) {
        addBulletsText(slide, s.bullets, { x: 0.95, y: 1.72, w: 11.4, h: 4.9 }, resolvedTheme, 19, scripts);
      }
    } else if (layout === 'chart') {
      addSlideTitle(slide, s.title, { x: 0.85, y: 0.52, w: 11.6, h: 0.82 }, resolvedTheme, 26, 'left', scripts);
      if (s.chart) {
        const hasBullets = s.bullets.length > 0;
        addSlideChart(
          slide,
          presentation,
          s.chart,
          { x: 0.85, y: 1.62, w: hasBullets ? 7.65 : 11.55, h: 4.95 },
          resolvedTheme,
          scripts,
          warnings
        );
        if (hasBullets) {
          addBulletsText(slide, s.bullets, { x: 8.75, y: 1.68, w: 3.7, h: 4.9 }, resolvedTheme, 16, scripts);
        }
      } else if (s.bullets.length) {
        addBulletsText(slide, s.bullets, { x: 0.95, y: 1.72, w: 11.4, h: 4.9 }, resolvedTheme, 19, scripts);
      }
    } else if (layout === 'key-takeaway' || layout === 'callout') {
      addSlideTitle(slide, s.title, { x: 0.85, y: 0.52, w: 11.6, h: 0.82 }, resolvedTheme, 26, 'left', scripts);
      const explicitMain = s.takeaway || s.calloutText || s.callout || s.statement || s.highlight || s.summary || '';
      const mainText = String(explicitMain || s.bullets[0] || s.title || '').trim();
      const supporting = explicitMain ? s.bullets : s.bullets.slice(1);
      const cardX = 0.88;
      const cardY = 1.62;
      const cardW = 11.55;
      const cardH = supporting.length ? 2.15 : 4.55;

      slide.addShape('roundRect', {
        x: cardX,
        y: cardY,
        w: cardW,
        h: cardH,
        rectRadius: 0.08,
        fill: { color: resolvedTheme.surface },
        line: { color: resolvedTheme.border, width: 1 }
      });
      slide.addShape('rect', {
        x: cardX,
        y: cardY,
        w: 0.14,
        h: cardH,
        fill: { color: resolvedTheme.accent || resolvedTheme.primary },
        line: { color: resolvedTheme.accent || resolvedTheme.primary, transparency: 100 }
      });

      if (mainText) {
        trackScripts(mainText, scripts);
        const { font } = resolveFontForText(mainText, 'Aptos Display');
        slide.addText(mainText, {
          x: cardX + 0.36,
          y: cardY + 0.18,
          w: cardW - 0.58,
          h: cardH - 0.36,
          fontFace: font,
          fontSize: supporting.length ? 21 : 25,
          bold: true,
          color: resolvedTheme.text,
          valign: 'mid',
          margin: 0.04,
          fit: 'shrink'
        });
      }

      if (supporting.length) {
        addBulletsText(slide, supporting, { x: 0.98, y: 4.02, w: 11.35, h: 2.65 }, resolvedTheme, 18, scripts);
      }
    } else {
      /* title-bullets */
      addSlideTitle(slide, s.title, { x: 0.85, y: 0.55, w: 11.6, h: 0.85 }, resolvedTheme, 27, 'left', scripts);
      if (resolvedImage && imgPos !== 'background') {
        addBulletsText(slide, s.bullets, { x: 0.9, y: 1.72, w: 5.65, h: 4.9 }, resolvedTheme, 18, scripts);
        const fitted = fitImageToBox(resolvedImage.width, resolvedImage.height, { x: 6.8, y: 1.65, w: 5.55, h: 4.7 });
        slide.addImage({ data: resolvedImage.dataUri, ...fitted });
      } else if (s.bullets.length) {
        addBulletsText(slide, s.bullets, { x: 0.95, y: 1.75, w: 11.4, h: 4.9 }, resolvedTheme, 20, scripts);
      }
    }

    if (s.notes) {
      trackScripts(s.notes, scripts);
      slide.addNotes(s.notes);
    }
  }

  appendScriptWarnings(warnings, scripts);

  let buffer = await presentation.write({ outputType: 'nodebuffer' });

  const hasTransitions = slideTransitions.some((t) => t && t !== 'none');
  const hasAnimations = slideAnimations.some((a) => a && a !== 'none');
  if (hasTransitions || hasAnimations) {
    const zip = await JSZip.loadAsync(buffer);
    const total = Math.max(slideTransitions.length, slideAnimations.length);
    for (let i = 0; i < total; i++) {
      const slidePath = `ppt/slides/slide${i + 1}.xml`;
      const entry = zip.file(slidePath);
      if (!entry) continue;
      let xml = await entry.async('string');
      const transXml = getTransitionXml(slideTransitions[i]);
      if (transXml && !xml.includes('<p:transition')) {
        xml = insertIntoSlideSchemaOrder(xml, transXml);
      }
      const timingXml = getTimingXmlForSlide(xml, slideAnimations[i]);
      if (timingXml && !xml.includes('<p:timing')) {
        xml = insertIntoSlideSchemaOrder(xml, timingXml);
      }
      zip.file(slidePath, xml);
    }
    buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  }

  return { buffer, warnings, slideCount: normalizedSlides.length };
}

export async function buildPowerPoint({ title, theme, themeColors, accentColor, footerText, showSlideNumbers, slides }) {
  const { buffer } = await buildPowerPointDetailed({ title, theme, themeColors, accentColor, footerText, showSlideNumbers, slides });
  return buffer;
}

function decodeXmlEntities(text) {
  return String(text ?? '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (full, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : full;
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (full, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : full;
    })
    .replace(/&amp;/g, '&');
}

function extractParagraphsFromXml(xml) {
  const clean = String(xml ?? '').replace(/<a:fld\b[\s\S]*?<\/a:fld>/g, '');
  const paragraphs = [];
  const pRegex = /<a:p\b[^>]*>([\s\S]*?)<\/a:p>/g;
  let pMatch;
  while ((pMatch = pRegex.exec(clean)) !== null) {
    const tRegex = /<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g;
    let tMatch;
    const parts = [];
    while ((tMatch = tRegex.exec(pMatch[1])) !== null) {
      parts.push(decodeXmlEntities(tMatch[1]));
    }
    const joined = parts.join('').trim();
    if (joined) paragraphs.push(joined);
  }
  return paragraphs;
}

function extractTablesFromSlideXml(xml) {
  const tables = [];
  const tblRegex = /<a:tbl\b[^>]*>([\s\S]*?)<\/a:tbl>/g;
  let tblMatch;
  while ((tblMatch = tblRegex.exec(String(xml ?? ''))) !== null) {
    const rows = [];
    const trRegex = /<a:tr\b[^>]*>([\s\S]*?)<\/a:tr>/g;
    let trMatch;
    while ((trMatch = trRegex.exec(tblMatch[1])) !== null) {
      const cells = [];
      const tcRegex = /<a:tc\b[^>]*>([\s\S]*?)<\/a:tc>/g;
      let tcMatch;
      while ((tcMatch = tcRegex.exec(trMatch[1])) !== null) {
        cells.push(extractParagraphsFromXml(tcMatch[1]).join(' '));
      }
      if (cells.length) rows.push(cells);
    }
    if (rows.length >= 2) {
      tables.push({ headers: rows[0], rows: rows.slice(1) });
    } else if (rows.length === 1) {
      tables.push({ rows });
    }
  }
  return tables;
}

function stripChromeAndTablesFromSlideXml(xml) {
  let cleaned = String(xml ?? '')
    .replace(/<p:graphicFrame\b[^>]*>[\s\S]*?<\/p:graphicFrame>/g, (gfBlock) => (
      /<a:tbl\b/.test(gfBlock) ? '' : gfBlock
    ))
    .replace(/<a:tbl\b[^>]*>[\s\S]*?<\/a:tbl>/g, '');
  cleaned = cleaned.replace(/<p:sp\b[\s\S]*?<\/p:sp>/g, (spBlock) => {
    if (/<p:ph\b[^>]*type="(?:sldNum|ftr|dt)"/i.test(spBlock)) return '';
    if (isSlideChromeShape(spBlock, 'p:sp')) return '';
    return spBlock;
  });
  return cleaned;
}

export async function parsePptxBuffer(buffer) {
  if (!buffer || (!Buffer.isBuffer(buffer) && !(buffer instanceof Uint8Array))) {
    throw new Error('Expected a valid PPTX Buffer.');
  }

  const zip = await JSZip.loadAsync(buffer);
  let title = 'Untitled Presentation';
  const coreEntry = zip.file('docProps/core.xml');
  if (coreEntry) {
    const coreXml = await coreEntry.async('string');
    const titleMatch = coreXml.match(/<dc:title[^>]*>([\s\S]*?)<\/dc:title>/);
    if (titleMatch && titleMatch[1].trim()) {
      title = decodeXmlEntities(titleMatch[1].trim());
    }
  }

  function resolveSlideOrderFromPresentation(zip) {
    const presEntry = zip.file('ppt/presentation.xml');
    const relsEntry = zip.file('ppt/_rels/presentation.xml.rels');
    if (!presEntry || !relsEntry) return null;
    return Promise.all([presEntry.async('string'), relsEntry.async('string')]).then(([presXml, relsXml]) => {
      const relMap = new Map();
      const relTagRe = /<Relationship\b([^>]*?)\/?>/g;
      let rm;
      while ((rm = relTagRe.exec(relsXml)) !== null) {
        const attrs = rm[1];
        const id = (attrs.match(/\bId="([^"]+)"/) || [])[1];
        const target = (attrs.match(/\bTarget="([^"]+)"/) || [])[1];
        const type = (attrs.match(/\bType="([^"]+)"/) || [])[1] || '';
        const mode = (attrs.match(/\bTargetMode="([^"]+)"/) || [])[1] || '';
        if (!id || !target || /^external$/i.test(mode)) continue;
        if (type && !/\/slide$/i.test(type)) continue;
        const clean = target.replace(/\\/g, '/').replace(/^\/+/, '');
        const resolved = clean.startsWith('ppt/') ? clean : `ppt/${clean.replace(/^\.\//, '')}`;
        relMap.set(id, resolved);
      }

      const ordered = [];
      const sldIdRe = /<(?:[a-zA-Z_][\w-]*:)?sldId\b([^>]*?)\/?>/g;
      let sm;
      while ((sm = sldIdRe.exec(presXml)) !== null) {
        const rid = (sm[1].match(/\b[a-zA-Z_][\w-]*:id="([^"]+)"/) || [])[1];
        const target = rid ? relMap.get(rid) : '';
        if (target && zip.file(target)) {
          ordered.push({ name: target, num: ordered.length + 1 });
        }
      }
      return ordered.length ? ordered : null;
    });
  }

  let slideFiles = await resolveSlideOrderFromPresentation(zip);
  if (!slideFiles) {
    slideFiles = Object.keys(zip.files)
      .map((name) => {
        const m = name.match(/^ppt\/slides\/slide(\d+)\.xml$/);
        return m ? { name, num: Number.parseInt(m[1], 10) } : null;
      })
      .filter(Boolean)
      .sort((a, b) => a.num - b.num);
  }

  const slides = [];
  for (let i = 0; i < slideFiles.length; i++) {
    const sf = slideFiles[i];
    const slideXml = await zip.file(sf.name).async('string');
    const tables = extractTablesFromSlideXml(slideXml);
    const contentXml = stripChromeAndTablesFromSlideXml(slideXml);
    const paragraphs = extractParagraphsFromXml(contentXml);
    const slideTitle = paragraphs[0] || `Slide ${i + 1}`;
    const bullets = paragraphs.slice(1);

    let notes = '';
    const lastSlash = sf.name.lastIndexOf('/');
    const slideDir = lastSlash >= 0 ? sf.name.slice(0, lastSlash) : '';
    const slideFile = lastSlash >= 0 ? sf.name.slice(lastSlash + 1) : sf.name;
    const relsPath = slideDir ? `${slideDir}/_rels/${slideFile}.rels` : `_rels/${slideFile}.rels`;
    const relsEntry = zip.file(relsPath);
    if (relsEntry) {
      const relsXml = await relsEntry.async('string');
      const relMatch = relsXml.match(/Target="([^"]*notesSlides\/[^"]+\.xml)"/);
      if (relMatch) {
        const target = relMatch[1].replace(/^\.\.\//, 'ppt/').replace(/^\/+/, '');
        const notesEntry = zip.file(target);
        if (notesEntry) {
          const notesXml = await notesEntry.async('string');
          notes = extractParagraphsFromXml(notesXml).join('\n');
        }
      }
    }

    let parsedTransition = 'none';
    if (slideXml.includes('<p:transition')) {
      if (slideXml.includes('<p:fade')) parsedTransition = 'fade';
      else if (slideXml.includes('<p:push')) parsedTransition = 'push';
      else if (slideXml.includes('<p:wipe')) parsedTransition = 'wipe';
      else if (slideXml.includes('<p:zoom')) parsedTransition = 'zoom';
      else if (slideXml.includes('<p:split')) parsedTransition = 'split';
      else if (slideXml.includes('<p:cover')) parsedTransition = 'cover';
      else if (slideXml.includes('<p:dissolve')) parsedTransition = 'dissolve';
      else if (slideXml.includes('<p:wedge')) parsedTransition = 'flip';
    }

    let parsedAnimation = 'none';
    if (slideXml.includes('<p:timing')) {
      if (slideXml.includes('build="p"') || slideXml.includes('build="byParagraph"') || slideXml.includes('build="byLevel"')) parsedAnimation = 'stagger-bullets';
      else if (slideXml.includes('filter="wipe(up)"') || (slideXml.includes('presetID="22"') && slideXml.includes('presetSubtype="4"'))) parsedAnimation = 'fly-in';
      else if (slideXml.includes('filter="box(out)"') || slideXml.includes('presetID="16"')) parsedAnimation = 'zoom-in';
      else if (slideXml.includes('filter="wipe(right)"') || slideXml.includes('presetID="22"')) parsedAnimation = 'wipe';
      else if (slideXml.includes('filter="plus(out)"') || slideXml.includes('presetID="18"')) parsedAnimation = 'bounce';
      else parsedAnimation = 'fade-in';
    }

    slides.push({
      slideNumber: i + 1,
      title: slideTitle,
      bullets,
      ...(tables[0] ? { layout: 'table', table: tables[0] } : {}),
      ...(parsedTransition !== 'none' ? { transition: parsedTransition } : {}),
      ...(parsedAnimation !== 'none' ? { animation: parsedAnimation } : {}),
      notes
    });
  }

  return { title, slides };
}
