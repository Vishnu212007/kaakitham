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
      { title: 'Intro Slide', transition: 'fade', animation: 'fade-in', bullets: ['Overview', 'Highlights'] },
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
      }
    ]
  };

  const { buffer, slideCount, warnings } = await buildPowerPointDetailed(animDeck);
  assert.equal(slideCount, 4);
  assert.equal(warnings.length, 0);

  const zip = await JSZip.loadAsync(buffer);
  const s1Xml = await zip.file('ppt/slides/slide1.xml').async('string');
  const s2Xml = await zip.file('ppt/slides/slide2.xml').async('string');
  const s3Xml = await zip.file('ppt/slides/slide3.xml').async('string');
  const s4Xml = await zip.file('ppt/slides/slide4.xml').async('string');

  // Slide 1: strict ECMA-376 <p:timing>, <p:tnLst>, <p:set> style.visibility, <p:animEffect>, <p:bldLst>, schema order
  assert.match(s1Xml, /<p:timing><p:tnLst>/);
  assert.match(s1Xml, /nodeType="tmRoot"/);
  assert.match(s1Xml, /nodeType="mainSeq"/);
  assert.match(s1Xml, /nodeType="clickEffect"/);
  assert.match(s1Xml, /<p:attrName>style\.visibility<\/p:attrName>/);
  assert.match(s1Xml, /<p:animEffect transition="in" filter="fade"/);
  assert.match(s1Xml, /<p:bldLst>[\s\S]*<\/p:bldLst><\/p:timing><\/p:sld>$/);
  assert.doesNotMatch(s1Xml, /<p:spTgt spid="1"/);
  assert.ok(s1Xml.indexOf('<p:clrMapOvr>') < s1Xml.indexOf('<p:transition'));
  assert.ok(s1Xml.indexOf('<p:transition') < s1Xml.indexOf('<p:timing>'));

  // Slide 2: stagger-bullets paragraph build="byParagraph" and st/end ranges
  assert.match(s2Xml, /build="byParagraph"/);
  assert.match(s2Xml, /<p:txEl><p:pRg st="0" end="0"\/><\/p:txEl>/);

  // Slide 3: bounce includes plus(out), <p:anim> ppt_y motion, and valid image <p:pic> spid target
  const s3PicId = s3Xml.match(/<p:nvPicPr>[\s\S]*?<p:cNvPr\b[^>]*\bid="(\d+)"/)?.[1];
  assert.ok(s3PicId && Number(s3PicId) > 1);
  assert.match(s3Xml, new RegExp(`<p:spTgt spid="${s3PicId}"`));
  assert.match(s3Xml, /presetID="26"/);
  assert.match(s3Xml, /filter="plus\(out\)"/);
  assert.match(s3Xml, /<p:anim [^>]*valueType="num"[\s\S]*?<p:attrName>ppt_y<\/p:attrName>/);

  // Slide 4: zoom-in includes dissolve, <p:anim> ppt_w/ppt_h scale, and chart <p:graphicFrame> spid target
  const s4ChartId = s4Xml.match(/<p:nvGraphicFramePr>[\s\S]*?<p:cNvPr\b[^>]*\bid="(\d+)"/)?.[1];
  assert.ok(s4ChartId && Number(s4ChartId) > 1);
  assert.match(s4Xml, new RegExp(`<p:spTgt spid="${s4ChartId}"`));
  assert.match(s4Xml, /filter="dissolve"/);
  assert.match(s4Xml, /<p:attrName>ppt_w<\/p:attrName>/);
  assert.match(s4Xml, /<p:attrName>ppt_h<\/p:attrName>/);

  const reparsed = await parsePptxBuffer(buffer);
  assert.equal(reparsed.slides[0].animation, 'fade-in');
  assert.equal(reparsed.slides[1].animation, 'stagger-bullets');
  assert.equal(reparsed.slides[2].animation, 'bounce');
  assert.equal(reparsed.slides[3].animation, 'zoom-in');

  const revised = applyPowerPointSlideOperation(animDeck.slides, {
    action: 'update',
    slideNumber: 1,
    animation: 'zoom-in'
  });
  assert.equal(revised[0].animation, 'zoom-in');
  assert.equal(revised[0].title, 'Intro Slide');

  const { buffer: pdfBuffer, slideCount: pdfSlides } = await buildPresentationPdf(animDeck);
  assert.equal(pdfSlides, 4);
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
