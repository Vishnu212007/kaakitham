import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {
  buildPowerPoint,
  buildPowerPointDetailed,
  buildWordDocument,
  buildWordDocumentDetailed,
  parsePptxBuffer,
  parseSlideContent,
  parseWordMarkdown
} from '../src/document-builders.js';
import { getDefaultDownloadTtlMinutes, resolveDownloadTtl } from '../src/download-config.js';
import { buildPresentationPdf } from '../src/pdf-exporter.js';
import { resolveTheme } from '../src/presentation-themes.js';
import { applyPowerPointSlideOperation, applyWordSectionOperations } from '../src/revision-operations.js';
import {
  decodeBase64SharePayload,
  isTrustedCorsOrigin,
  resolveQrShareMetadata
} from '../src/qr-share-handler.js';

test('builds a DOCX containing Unicode text', async () => {
  const result = await buildWordDocument({
    title: 'தமிழ் அறிக்கை',
    blocks: [
      { type: 'heading', level: 1, text: 'முன்னுரை' },
      { type: 'paragraph', text: 'नमस्ते — Word document content.' }
    ]
  });

  assert.equal(result.subarray(0, 2).toString(), 'PK');
});

test('builds a PPTX with slide notes', async () => {
  const result = await buildPowerPoint({
    title: 'Quarterly update',
    slides: [{ title: 'Highlights', bullets: ['Growth', 'Delivery'], notes: 'Emphasize progress.' }]
  });

  assert.equal(result.subarray(0, 2).toString(), 'PK');
});

test('rejects excessive Word content', async () => {
  await assert.rejects(
    buildWordDocument({
      title: 'Too many blocks',
      blocks: Array.from({ length: 301 }, () => ({ type: 'paragraph', text: 'Text' }))
    }),
    /at most 300/
  );
});

test('parses Markdown headings, bullets, and paragraph breaks', () => {
  assert.deepEqual(parseWordMarkdown('# Title\n\nFirst paragraph.\nContinued.\n\n- One\n2. Two'), [
    { type: 'heading', level: 1, text: 'Title' },
    { type: 'paragraph', text: 'First paragraph. Continued.' },
    { type: 'bullet', text: 'One' },
    { type: 'bullet', text: 'Two' }
  ]);
  assert.deepEqual(parseSlideContent('- Point one\n2. Point two'), ['Point one', 'Point two']);
});

test('parses Markdown tables and callouts and preserves external text URLs in DOCX', async () => {
  const md = [
    '# Summary',
    '',
    '> [!NOTE] Visit https://kaakitham.onrender.com/mcp or http://127.0.0.1:8787/health for docs.',
    '',
    '| Feature | Status |',
    '| --- | --- |',
    '| Tables | Ready |',
    '| Callouts | Ready |'
  ].join('\n');

  const blocks = parseWordMarkdown(md);
  assert.equal(blocks.some((b) => b.type === 'callout'), true);
  assert.equal(blocks.some((b) => b.type === 'table' && b.headers.length === 2 && b.rows.length === 2), true);

  const { buffer } = await buildWordDocumentDetailed({ title: 'Formatted Doc', blocks });
  const zip = await JSZip.loadAsync(buffer);
  const xml = await zip.file('word/document.xml').async('string');
  assert.match(xml, /<w:tbl>/);
  assert.match(xml, /https:\/\/kaakitham\.onrender\.com\/mcp/);
});

test('supports PowerPoint layouts, accentColor, and targeted slide/section revisions', async () => {
  const { buffer, slideCount } = await buildPowerPointDetailed({
    title: 'Deck',
    theme: 'midnight-slate',
    accentColor: '#0D9488',
    slides: [
      { title: 'Cover', layout: 'title', bullets: ['Overview'] },
      { title: 'Bullets', layout: 'title-and-bullets', bullets: ['One', 'Two'] },
      { title: 'Takeaway', layout: 'key-takeaway', takeaway: 'Targeted edits save tokens.', bullets: ['Fast revisions'] }
    ]
  });
  assert.equal(slideCount, 3);
  assert.equal(buffer.subarray(0, 2).toString(), 'PK');

  const editedSlides = applyPowerPointSlideOperation(
    [{ title: 'One', bullets: ['A'] }, { title: 'Two', bullets: ['B'] }],
    { action: 'update_notes', slideNumber: 2, notes: 'Updated notes' }
  );
  assert.equal(editedSlides[1].notes, 'Updated notes');

  const baseBlocks = parseWordMarkdown('# Intro\n\nOld text\n\n# Next\n\nKeep');
  const revisedBlocks = applyWordSectionOperations(baseBlocks, [
    { heading: 'Intro', action: 'update', content: 'New text' }
  ]);
  assert.equal(revisedBlocks.some((b) => b.text === 'New text'), true);
  assert.equal(revisedBlocks.some((b) => b.text === 'Old text'), false);
});

test('DOWNLOAD_TTL_MINUTES defaults to 60 and honors configured values', () => {
  assert.equal(getDefaultDownloadTtlMinutes({}), 60);
  assert.equal(getDefaultDownloadTtlMinutes({ DOWNLOAD_TTL_MINUTES: '90' }), 90);
  assert.equal(getDefaultDownloadTtlMinutes({ FILE_TTL_HOURS: '2' }), 120);
  assert.equal(resolveDownloadTtl({ ttlMinutes: 45, defaultTtlMinutes: 60 }).effectiveMinutes, 45);
});

test('Word skips duplicate leading H1 matching title and defines Title/H1/H2/H3 hierarchy', async () => {
  const md = '# Render Smoke Test Doc\n\n## Overview\n\nBody text\n\n### Details\n\nMore text';
  const blocks = parseWordMarkdown(md);
  const { buffer, blockCount } = await buildWordDocumentDetailed({ title: 'Render Smoke Test Doc', blocks });
  assert.equal(blockCount, 4); // leading duplicate H1 skipped
  const zip = await JSZip.loadAsync(buffer);
  const docXml = await zip.file('word/document.xml').async('string');
  const stylesXml = await zip.file('word/styles.xml').async('string');
  const titleMatches = docXml.match(/Render Smoke Test Doc/g) || [];
  assert.equal(titleMatches.length, 1);
  assert.match(stylesXml, /w:val="56"/);
  assert.match(stylesXml, /w:val="40"/);
  assert.match(stylesXml, /w:val="30"/);
  assert.match(stylesXml, /w:val="25"/);
});

test('PowerPoint midnight-slate + #0D9488 emits dark slate bg and teal accent XML colors', async () => {
  const { buffer } = await buildPowerPointDetailed({
    title: 'Smoke Deck',
    theme: 'midnight-slate',
    accentColor: '#0D9488',
    slides: [
      { title: 'Cover', layout: 'title', bullets: ['Subtitle'] },
      { title: 'Details', layout: 'title-and-bullets', bullets: ['Bullet A', 'Bullet B'] }
    ]
  });
  const zip = await JSZip.loadAsync(buffer);
  const slide2Xml = await zip.file('ppt/slides/slide2.xml').async('string');
  assert.match(slide2Xml, /0F172A/i);
  assert.match(slide2Xml, /0D9488/i);
  assert.equal(/5948D6/i.test(slide2Xml), false);
});

test('Rejects unknown theme, invalid hex accent, out-of-range slide index, and supports reorder & blockIndex', () => {
  assert.throws(() => resolveTheme('nonexistent-theme'), /Unknown theme/);
  assert.throws(() => resolveTheme('midnight-slate', null, 'teal'), /Invalid accentColor/);

  assert.throws(
    () => applyPowerPointSlideOperation([{ title: 'One', bullets: [] }], { action: 'delete', slideNumber: 5 }),
    /slideNumber must be between/
  );

  const reordered = applyPowerPointSlideOperation(
    [{ title: 'S1', bullets: [] }, { title: 'S2', bullets: [] }, { title: 'S3', bullets: [] }],
    { action: 'reorder', slideNumber: 1, toSlideNumber: 3 }
  );
  assert.deepEqual(reordered.map((s) => s.title), ['S2', 'S3', 'S1']);

  const partial = applyPowerPointSlideOperation(
    [{ title: 'S1', bullets: ['Keep'], notes: 'Old' }],
    { action: 'update', slideNumber: 1, notes: 'New' }
  );
  assert.deepEqual(partial[0].bullets, ['Keep']);
  assert.equal(partial[0].notes, 'New');

  const byIdx = applyWordSectionOperations(
    [{ type: 'heading', level: 2, text: 'Overview' }, { type: 'paragraph', text: 'First' }],
    [{ blockIndex: 1, action: 'append', content: '- Added bullet' }]
  );
  assert.equal(byIdx.length, 3);
  assert.equal(byIdx[2].type, 'bullet');
  assert.throws(
    () => applyWordSectionOperations(byIdx, [{ blockIndex: 99, action: 'delete' }]),
    /blockIndex must be between/
  );
});

test('PowerPoint renders charts (bar/line/pie), data tables, and embedded base64 images', async () => {
  const png1x1Base64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const { buffer, slideCount, warnings } = await buildPowerPointDetailed({
    title: 'Charts Tables & Images',
    theme: 'corporate-navy',
    slides: [
      {
        title: 'Revenue Bar Chart',
        layout: 'chart',
        chart: {
          type: 'bar',
          title: 'Quarterly Revenue ($M)',
          categories: ['Q1', 'Q2', 'Q3', 'Q4'],
          series: [{ name: '2026', values: [12, 16, 21, 28] }]
        }
      },
      {
        title: 'Metric Breakdown',
        layout: 'table',
        table: {
          headers: ['Region', 'Growth', 'Status'],
          rows: [['APAC', '+32%', 'On Track'], ['EMEA', '+19%', 'On Track']]
        }
      },
      {
        title: 'Visual Architecture',
        layout: 'image-plus-text',
        bullets: ['Edge PWA on GitHub Pages', 'Stateless Render MCP connector'],
        image: { base64: png1x1Base64, mimeType: 'image/png', position: 'right', caption: 'Architecture badge' }
      }
    ]
  });

  assert.equal(slideCount, 3);
  assert.equal(warnings.length, 0);
  const zip = await JSZip.loadAsync(buffer);
  assert.ok(Object.keys(zip.files).some((k) => k.startsWith('ppt/charts/chart')));
  assert.match(await zip.file('ppt/slides/slide2.xml').async('string'), /<a:tbl>/);
  assert.ok(Object.keys(zip.files).some((k) => k.startsWith('ppt/media/')));
});

test('Word document builder supports header/footer, page numbers, TOC, stylePreset, landscape Letter, and ---pagebreak---', async () => {
  const blocks = parseWordMarkdown('# Executive Summary\nInitial metrics look strong.\n---pagebreak---\n## Next Steps\n- Ship v3.0');
  assert.ok(blocks.some((b) => b.type === 'pagebreak'));

  const { buffer } = await buildWordDocumentDetailed({
    title: 'Annual Board Packet',
    blocks,
    headerText: 'Kaakitham Confidential',
    footerText: 'Board Review',
    includePageNumbers: true,
    includeToc: true,
    pageSize: 'Letter',
    orientation: 'landscape',
    stylePreset: 'academic-ieee'
  });

  const zip = await JSZip.loadAsync(buffer);
  const docXml = await zip.file('word/document.xml').async('string');
  assert.match(docXml, /Table of Contents/);
  assert.match(docXml, /<w:br w:type="page"\/>/);
  assert.match(docXml, /w:orient="landscape"/);
  const headerXml = await zip.file('word/header1.xml').async('string');
  const footerXml = await zip.file('word/footer1.xml').async('string');
  assert.match(headerXml, /Kaakitham Confidential/);
  assert.match(footerXml, /Board Review/);
  assert.match(footerXml, /PAGE/);
});

test('PowerPoint builder & PDF exporter support global footerText, showSlideNumbers, and dense-slide auto-fit', async () => {
  const denseBullets = Array.from({ length: 12 }, (_, i) => `Bullet item ${i + 1}: Comprehensive execution update across engineering, design, QA, infrastructure reliability, and enterprise customer onboarding milestones.`);
  const deckSpec = {
    title: 'Master Chrome & AutoFit Test',
    theme: 'midnight-slate',
    accentColor: '#0D9488',
    footerText: 'Internal Strategy Deck',
    showSlideNumbers: true,
    slides: [
      { title: 'Dense Update', bullets: denseBullets, notes: 'Summarize top 3 points.' },
      { title: 'Closing', layout: 'callout', bullets: ['Thanks for joining'] }
    ]
  };

  const { buffer, slideCount } = await buildPowerPointDetailed(deckSpec);
  assert.equal(slideCount, 2);
  const zip = await JSZip.loadAsync(buffer);
  const slide1Xml = await zip.file('ppt/slides/slide1.xml').async('string');
  const slide2Xml = await zip.file('ppt/slides/slide2.xml').async('string');
  assert.match(slide1Xml, /Internal Strategy Deck/);
  assert.match(slide1Xml, /<a:rPr[^>]*sz="(1[0-4]\d\d)"/);
  assert.match(slide2Xml, /type="slidenum"/);

  const { buffer: pdfBuffer, slideCount: pdfSlides } = await buildPresentationPdf(deckSpec);
  assert.equal(pdfSlides, 2);
  assert.equal(pdfBuffer.subarray(0, 5).toString(), '%PDF-');
  assert.ok(pdfBuffer.length > 1500);
});

test('PowerPoint builder injects strict ECMA-376 <p:timing> animations across text, image, and chart slides', async () => {
  const png1x1Base64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const animDeck = {
    title: 'Animated Deck',
    theme: 'kaakitham-indigo',
    slides: [
      { title: 'Title Hero', subtitle: 'Executive Strategy Overview', layout: 'title', transition: 'fade', animation: 'fade-in' },
      { title: 'Step Reveal', transition: 'push', animation: 'stagger-bullets', bullets: ['First point', 'Second point', 'Third point'] },
      {
        title: 'Bounce Image Slide',
        layout: 'image-plus-text',
        animation: 'bounce',
        bullets: ['Visual insight'],
        image: { base64: png1x1Base64, mimeType: 'image/png', position: 'right' }
      },
      {
        title: 'Zoom Chart Slide',
        layout: 'chart',
        animation: 'zoom-in',
        chart: {
          type: 'bar',
          title: 'Quarterly',
          categories: ['Q1', 'Q2'],
          series: [{ name: 'Sales', values: [10, 20] }]
        }
      },
      { title: 'Fly & Wipe', animation: 'fly-in', bullets: ['Upward reveal'] }
    ]
  };

  const { buffer, slideCount, warnings } = await buildPowerPointDetailed(animDeck);
  assert.equal(slideCount, 5);
  assert.equal(warnings.length, 0);

  const zip = await JSZip.loadAsync(buffer);
  const s1Xml = await zip.file('ppt/slides/slide1.xml').async('string');
  const s2Xml = await zip.file('ppt/slides/slide2.xml').async('string');
  const s3Xml = await zip.file('ppt/slides/slide3.xml').async('string');
  const s4Xml = await zip.file('ppt/slides/slide4.xml').async('string');
  const s5Xml = await zip.file('ppt/slides/slide5.xml').async('string');

  const validSmpteFilters = new Set(['fade', 'wipe(up)', 'box(out)', 'wipe(right)', 'plus(out)']);
  const assertStrictTimingSchema = (xml, label) => {
    assert.match(xml, /<p:timing><p:tnLst>/, `${label}: missing <p:timing><p:tnLst>`);
    assert.ok(xml.indexOf('<p:clrMapOvr>') < xml.indexOf('<p:timing>'), `${label}: <p:timing> before <p:clrMapOvr>`);
    if (xml.includes('<p:transition')) {
      assert.ok(xml.indexOf('<p:transition') < xml.indexOf('<p:timing>'), `${label}: <p:timing> before <p:transition>`);
    }
    const extIdx = xml.indexOf('<p:extLst');
    if (extIdx !== -1) {
      assert.ok(xml.indexOf('</p:timing>') < extIdx, `${label}: <p:timing> must precede <p:extLst>`);
    }
    assert.doesNotMatch(xml, /<p:spTgt spid="1"/, `${label}: must skip group id=1`);

    /* Every <p:cTn id="..."> inside <p:timing> must be a unique positive integer */
    const timingSlice = xml.slice(xml.indexOf('<p:timing>'), xml.indexOf('</p:timing>') + '</p:timing>'.length);
    const ids = [...timingSlice.matchAll(/<p:cTn\b[^>]*\bid="(\d+)"/g)].map((m) => Number(m[1]));
    assert.ok(ids.length >= 4, `${label}: expected multiple cTn nodes`);
    assert.equal(new Set(ids).size, ids.length, `${label}: duplicate cTn ids found`);
    assert.ok(ids.every((n) => Number.isInteger(n) && n > 0), `${label}: non-positive cTn id`);

    /* Every <p:cBhvr> must order <p:cTn> before <p:tgtEl> */
    const cBhvrs = [...timingSlice.matchAll(/<p:cBhvr\b[^>]*>([\s\S]*?)<\/p:cBhvr>/g)];
    assert.ok(cBhvrs.length > 0, `${label}: missing <p:cBhvr>`);
    for (const m of cBhvrs) {
      const inner = m[1];
      const ctnIdx = inner.indexOf('<p:cTn');
      const tgtIdx = inner.indexOf('<p:tgtEl>');
      assert.ok(ctnIdx !== -1 && tgtIdx !== -1 && ctnIdx < tgtIdx, `${label}: invalid <p:cBhvr> child sequence`);
    }

    /* Direct-child <p:stCondLst> must precede <p:childTnLst> on every <p:cTn> */
    const stack = [];
    const tagRegex = /<\/?(p:cTn|p:stCondLst|p:childTnLst)\b[^>]*>/g;
    let tMatch;
    while ((tMatch = tagRegex.exec(timingSlice)) !== null) {
      const raw = tMatch[0];
      const name = tMatch[1];
      const isClose = raw.startsWith('</');
      const isSelfClose = raw.endsWith('/>');
      if (name === 'p:cTn') {
        if (isClose) stack.pop();
        else if (!isSelfClose) stack.push({ sawStCond: false, sawChildTn: false });
      } else if (stack.length && !isClose) {
        const cur = stack[stack.length - 1];
        if (name === 'p:stCondLst') {
          assert.equal(cur.sawChildTn, false, `${label}: <p:stCondLst> appeared after <p:childTnLst> inside <p:cTn>`);
          cur.sawStCond = true;
        } else if (name === 'p:childTnLst') {
          cur.sawChildTn = true;
        }
      }
    }
    const parentCheck = [...timingSlice.matchAll(/<p:par><p:cTn\b[^>]*>(<p:stCondLst>[\s\S]*?<\/p:stCondLst>)(<p:childTnLst>)/g)];
    assert.ok(parentCheck.length > 0, `${label}: expected <p:stCondLst> before <p:childTnLst>`);

    /* Only PowerPoint-native SMPTE filter strings allowed */
    const filters = [...timingSlice.matchAll(/<p:animEffect\b[^>]*filter="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(filters.length > 0, `${label}: missing <p:animEffect>`);
    filters.forEach((f) => assert.ok(validSmpteFilters.has(f), `${label}: unsupported filter "${f}"`));

    /* <p:bldP> must ONLY target actual <p:sp> shape IDs (never <p:pic> or <p:graphicFrame>) */
    const nonSpIds = new Set(
      [...xml.matchAll(/<(p:pic|p:graphicFrame)\b[\s\S]*?<p:cNvPr\b[^>]*\bid="(\d+)"/g)].map((m) => m[2])
    );
    const bldIds = [...timingSlice.matchAll(/<p:bldP\b[^>]*\bspid="(\d+)"/g)].map((m) => m[1]);
    bldIds.forEach((id) => assert.ok(!nonSpIds.has(id), `${label}: <p:bldP> illegally targeted non-shape id ${id}`));
  };

  [s1Xml, s2Xml, s3Xml, s4Xml, s5Xml].forEach((xml, idx) => assertStrictTimingSchema(xml, `slide${idx + 1}`));

  // Slide 1: Title layout renders subtitle clearly + fade animation
  assert.match(s1Xml, /Executive Strategy Overview/);
  assert.match(s1Xml, /<p:animEffect transition="in" filter="fade"/);

  // Slide 2: stagger-bullets uses valid build="p" and st/end paragraph ranges
  assert.match(s2Xml, /build="p"/);
  assert.match(s2Xml, /<p:txEl><p:pRg st="0" end="0"\/><\/p:txEl>/);

  // Slide 3: bounce uses presetID="18" plus(out), targets <p:pic> in timing (NOT in bldP)
  const s3PicId = s3Xml.match(/<p:nvPicPr>[\s\S]*?<p:cNvPr\b[^>]*\bid="(\d+)"/)?.[1];
  assert.ok(s3PicId && Number(s3PicId) > 1);
  assert.match(s3Xml, new RegExp(`<p:tgtEl><p:spTgt spid="${s3PicId}"\\/><\\/p:tgtEl>`));
  assert.match(s3Xml, /presetID="18"/);
  assert.match(s3Xml, /filter="plus\(out\)"/);

  // Slide 4: zoom-in uses presetID="16" box(out), targets <p:graphicFrame> in timing (NOT in bldP)
  const s4ChartId = s4Xml.match(/<p:nvGraphicFramePr>[\s\S]*?<p:cNvPr\b[^>]*\bid="(\d+)"/)?.[1];
  assert.ok(s4ChartId && Number(s4ChartId) > 1);
  assert.match(s4Xml, new RegExp(`<p:tgtEl><p:spTgt spid="${s4ChartId}"\\/><\\/p:tgtEl>`));
  assert.match(s4Xml, /presetID="16"/);
  assert.match(s4Xml, /filter="box\(out\)"/);

  // Slide 5: fly-in uses presetID="22" wipe(up)
  assert.match(s5Xml, /presetID="22"/);
  assert.match(s5Xml, /filter="wipe\(up\)"/);

  const reparsed = await parsePptxBuffer(buffer);
  assert.equal(reparsed.slides[0].animation, 'fade-in');
  assert.equal(reparsed.slides[1].animation, 'stagger-bullets');
  assert.equal(reparsed.slides[2].animation, 'bounce');
  assert.equal(reparsed.slides[3].animation, 'zoom-in');
  assert.equal(reparsed.slides[4].animation, 'fly-in');

  const revised = applyPowerPointSlideOperation(animDeck.slides, {
    action: 'update',
    slideNumber: 1,
    animation: 'zoom-in'
  });
  assert.equal(revised[0].animation, 'zoom-in');

  const { buffer: pdfBuffer, slideCount: pdfSlides } = await buildPresentationPdf(animDeck);
  assert.equal(pdfSlides, 5);
  assert.equal(pdfBuffer.subarray(0, 5).toString(), '%PDF-');
  assert.ok(pdfBuffer.length > 1500);
});

test('PowerPoint builder supports extended OOXML slide transitions (split, cover, dissolve, flip) and round-trips them', async () => {
  const { buffer, slideCount, warnings } = await buildPowerPointDetailed({
    title: 'Transitions Test',
    slides: [
      { title: 'Split', transition: 'split', bullets: ['Item A'] },
      { title: 'Cover', transition: 'cover', bullets: ['Item B'] },
      { title: 'Dissolve', transition: 'dissolve', bullets: ['Item C'] },
      { title: 'Flip', transition: 'flip', bullets: ['Item D'] }
    ]
  });
  assert.equal(slideCount, 4);
  assert.equal(warnings.length, 0);

  const zip = await JSZip.loadAsync(buffer);
  assert.match(await zip.file('ppt/slides/slide1.xml').async('string'), /<p:transition[^>]*><p:split\b/);
  assert.match(await zip.file('ppt/slides/slide2.xml').async('string'), /<p:transition[^>]*><p:cover\b/);
  assert.match(await zip.file('ppt/slides/slide3.xml').async('string'), /<p:transition[^>]*><p:dissolve\b/);
  assert.match(await zip.file('ppt/slides/slide4.xml').async('string'), /<p:transition[^>]*><p:wedge\b/);

  const reparsed = await parsePptxBuffer(buffer);
  assert.equal(reparsed.slides[0].transition, 'split');
  assert.equal(reparsed.slides[1].transition, 'cover');
  assert.equal(reparsed.slides[2].transition, 'dissolve');
  assert.equal(reparsed.slides[3].transition, 'flip');
});

test('Word document builder supports classic-letter Times New Roman fontFamily, fontSizePt, narrow margins, letterSpacingPt, and A4/A5 page sizes', async () => {
  const { buffer, warnings } = await buildWordDocumentDetailed({
    title: 'Formal A4 Letter',
    blocks: parseWordMarkdown('## Greeting\n\nPlease find the enclosed A4 document in **Times New Roman**.\n\n- First item'),
    pageSize: 'A4',
    orientation: 'portrait',
    stylePreset: 'classic-letter',
    fontFamily: 'Times New Roman',
    fontSizePt: 12,
    margins: 'narrow',
    lineSpacing: 1.5,
    letterSpacingPt: 0.5
  });
  assert.equal(warnings.length, 0);

  const zip = await JSZip.loadAsync(buffer);
  const docXml = await zip.file('word/document.xml').async('string');
  const stylesXml = await zip.file('word/styles.xml').async('string');
  assert.match(docXml, /w:pgSz[^>]*w:w="11906"[^>]*w:h="16838"/);
  assert.match(docXml, /w:pgMar[^>]*w:left="720"/);
  assert.match(docXml, /Times New Roman/);
  assert.match(docXml, /w:sz w:val="24"/);
  assert.match(docXml, /w:spacing w:val="10"/);
  assert.match(stylesXml, /Times New Roman/);

  const { buffer: a5Buf } = await buildWordDocumentDetailed({
    title: 'A5 Booklet',
    blocks: parseWordMarkdown('Compact page.'),
    pageSize: 'A5'
  });
  const a5Zip = await JSZip.loadAsync(a5Buf);
  const a5Xml = await a5Zip.file('word/document.xml').async('string');
  assert.match(a5Xml, /w:pgSz[^>]*w:w="8391"[^>]*w:h="11906"/);
});

test('qr-share-handler validates document types, enforces canonical extension MIMEs, and checks CORS origins', () => {
  const pptMeta = resolveQrShareMetadata('../../Presentation1.pptx', 'application/octet-stream');
  assert.equal(pptMeta.fileName, 'Presentation1.pptx');
  assert.equal(pptMeta.contentType, 'application/vnd.openxmlformats-officedocument.presentationml.presentation');

  const pptZipCompat = resolveQrShareMetadata('Presentation1.pptx', 'application/zip');
  assert.equal(pptZipCompat.contentType, 'application/vnd.openxmlformats-officedocument.presentationml.presentation');

  const ktdocMeta = resolveQrShareMetadata('Deck.ktdoc', 'application/json');
  assert.equal(ktdocMeta.contentType, 'application/json; charset=utf-8');

  assert.throws(() => resolveQrShareMetadata('Deck.ktdoc', 'text/html'), /Rejected unsafe MIME/);
  assert.throws(() => resolveQrShareMetadata('Report.pdf', 'image/png'), /does not match file extension/);
  assert.throws(() => resolveQrShareMetadata('evil.html', 'text/html'), /Unsupported file type/);
  assert.throws(() => resolveQrShareMetadata('xss.svg', 'image/svg+xml'), /Unsupported file type/);

  const buf = decodeBase64SharePayload('data:application/pdf;base64,JVBERi0xLjQK');
  assert.equal(buf.toString('utf8'), '%PDF-1.4\n');
  assert.throws(() => decodeBase64SharePayload('AAAA', 2), /exceeds/);

  assert.equal(isTrustedCorsOrigin('https://vishnu212007.github.io', new Set(['kaakitham.onrender.com'])), true);
  assert.equal(isTrustedCorsOrigin('http://127.0.0.1:5500', new Set(['kaakitham.onrender.com'])), true);
  assert.equal(isTrustedCorsOrigin('https://evil.example.com', new Set(['kaakitham.onrender.com'])), false);
});
