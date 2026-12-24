import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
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
import { buildPresentationPdf, buildWordPdf } from '../src/pdf-exporter.js';
import { resolveSlideImage, resolveTheme, sanitizeHyperlinkUrl } from '../src/presentation-themes.js';
import { applyPowerPointSlideOperation, applyWordSectionOperations } from '../src/revision-operations.js';
import {
  decodeBase64SharePayload,
  isTrustedCorsOrigin,
  resolveQrShareMetadata
} from '../src/qr-share-handler.js';
import {
  assertSafePublicUrl,
  createPinnedLookup,
  isPrivateIp,
  resolveSafePublicTarget
} from '../src/web-browser.js';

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

test('parsePptxBuffer preserves presentation.xml C-A-B slide order', async () => {
  const zip = new JSZip();
  zip.file(
    'ppt/presentation.xml',
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<p:sldIdLst><p:sldId id="256" r:id="rId3"/><p:sldId id="257" r:id="rId1"/><p:sldId id="258" r:id="rId2"/></p:sldIdLst>' +
    '</p:presentation>'
  );
  zip.file(
    'ppt/_rels/presentation.xml.rels',
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide2.xml"/>' +
    '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide3.xml"/>' +
    '</Relationships>'
  );
  zip.file('ppt/slides/slide1.xml', '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Alpha</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>');
  zip.file('ppt/slides/slide2.xml', '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Beta</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>');
  zip.file('ppt/slides/slide3.xml', '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Gamma</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>');

  const buf = await zip.generateAsync({ type: 'nodebuffer' });
  const parsed = await parsePptxBuffer(buf);
  assert.deepEqual(parsed.slides.map((s) => s.title), ['Gamma', 'Alpha', 'Beta']);
});

test('isPrivateIp blocks expanded IPv6 mapped, 6to4, NAT64, Teredo, and multicast addresses', () => {
  assert.equal(isPrivateIp('0:0:0:0:0:ffff:7f00:1'), true);
  assert.equal(isPrivateIp('::ffff:7f00:1'), true);
  assert.equal(isPrivateIp('::ffff:192.168.1.5'), true);
  assert.equal(isPrivateIp('2002:7f00:1::'), true);
  assert.equal(isPrivateIp('64:ff9b::127.0.0.1'), true);
  assert.equal(isPrivateIp('2001:0::1'), true);
  assert.equal(isPrivateIp('ff02::1'), true);
  assert.equal(isPrivateIp('fe80::1'), true);
  assert.equal(isPrivateIp('fc00::1'), true);
  assert.equal(isPrivateIp('2606:4700:4700::1111'), false);
  assert.equal(isPrivateIp('8.8.8.8'), false);
});

test('buildWordPdf produces valid PDF and applyPowerPointSlideOperation supports partial title update', async () => {
  const { buffer } = await buildWordPdf({
    title: 'Word PDF Test',
    blocks: parseWordMarkdown('# Heading\n\nBody paragraph.')
  });
  assert.equal(buffer.subarray(0, 5).toString('utf8'), '%PDF-');

  const updated = applyPowerPointSlideOperation(
    [{ title: 'Old Title', bullets: ['Keep me'], notes: 'Note' }],
    { action: 'update', slideNumber: 1, title: 'New Title' }
  );
  assert.equal(updated[0].title, 'New Title');
  assert.deepEqual(updated[0].bullets, ['Keep me']);
});

test('MCP server HTTP endpoints persist regenerated links, update slide title, and enforce chunked body limits', async () => {
  const getFreePort = () => new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      srv.close(() => resolve(addr.port));
    });
    srv.on('error', reject);
  });

  const port = await getFreePort();
  const storeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kaakitham-mcp-test-'));
  const serverPath = path.resolve(import.meta.dirname, '..', 'src', 'server.js');
  const startServer = () => spawn(process.execPath, [serverPath], {
    env: { ...process.env, PORT: String(port), KAAKITHAM_STORE_DIR: storeDir },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  const waitHealth = async () => {
    for (let i = 0; i < 40; i++) {
      try {
        const res = await fetch(`http://localhost:${port}/health`);
        if (res.ok) return await res.json();
      } catch {}
      await new Promise((r) => setTimeout(r, 150));
    }
    throw new Error('MCP server failed to start in time');
  };

  const callMcp = async (id, name, args) => {
    const res = await fetch(`http://localhost:${port}/mcp`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream'
      },
      body: JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } })
    });
    assert.equal(res.status, 200);
    return res.json();
  };

  let child = startServer();
  try {
    const health = await waitHealth();
    assert.equal(health.status, 'ok');

    const created = await callMcp(1, 'create_or_revise_powerpoint', {
      title: 'Test Deck',
      slides: [{ title: 'Original Slide', bullets: ['Point 1'] }]
    });
    const createdText = created.result.content[0].text;
    const deckId = createdText.match(/deckId:\s*(\S+)/)[1];
    const fileId = createdText.match(/fileId:\s*(\S+)/)[1];

    const edited = await callMcp(2, 'edit_presentation_slide', {
      deckId,
      action: 'update',
      slideNumber: 1,
      title: 'Updated Slide Title'
    });
    assert.equal(Boolean(edited.result.isError), false, edited.result.content[0].text);

    const refreshed = await callMcp(3, 'regenerate_download_link', {
      fileId,
      ttlMinutes: 120
    });
    const refreshedMatch = refreshed.result.content[0].text.match(/expiresAt:\s*(\S+)/);
    assert.ok(refreshedMatch);
    const persistedMeta = JSON.parse(fs.readFileSync(path.join(storeDir, `${fileId}.json`), 'utf8'));
    assert.equal(new Date(persistedMeta.expiresAt).toISOString(), refreshedMatch[1]);

    const editedBySlideTitle = await callMcp(21, 'edit_presentation_slide', {
      deckId,
      action: 'update',
      slideNumber: 1,
      slideTitle: 'Updated via slideTitle'
    });
    assert.equal(Boolean(editedBySlideTitle.result.isError), false, editedBySlideTitle.result.content[0].text);

    // QR share handles literal '%' in X-File-Name, rejects non-finite TTL without leaking, and HEAD /download works
    const qrOk = await fetch(`http://localhost:${port}/api/qr-share`, {
      method: 'POST',
      headers: {
        'content-type': 'text/plain',
        'x-file-name': '100%Report.txt'
      },
      body: 'hello world'
    });
    assert.equal(qrOk.status, 201);
    const qrPayload = await qrOk.json();
    assert.equal(qrPayload.fileName, '100%Report.txt');

    const headRes = await fetch(`http://localhost:${port}/download/${qrPayload.fileId}`, { method: 'HEAD' });
    assert.equal(headRes.status, 200);
    assert.equal(headRes.headers.get('content-length'), '11');

    const qrBadTtl = await fetch(`http://localhost:${port}/api/qr-share`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ fileName: 'note.txt', base64: Buffer.from('hi').toString('base64'), ttlMinutes: 'bad' })
    });
    assert.equal(qrBadTtl.status, 400);

    // Enforce body size limit even when content-length is omitted (chunked)
    const oversizedReq = new Promise((resolve, reject) => {
      import('node:http').then(({ request }) => {
        const req = request({
          hostname: '127.0.0.1',
          port,
          path: '/mcp',
          method: 'POST',
          headers: { 'host': `localhost:${port}`, 'content-type': 'application/json' }
        }, (res) => {
          res.resume();
          resolve(res.statusCode);
        });
        req.on('error', reject);
        req.write('{"jsonrpc":"2.0","id":4,"pad":"');
        req.write('a'.repeat(8 * 1024 * 1024 + 256));
        req.end('"}');
      });
    });
    const status413 = await oversizedReq;
    assert.equal(status413, 413);
  } finally {
    child.kill('SIGTERM');
    await new Promise((r) => child.once('exit', r));
    fs.rmSync(storeDir, { recursive: true, force: true });
  }
});

test('download-config rejects non-finite TTLs and SSRF guards handle IPv6 literals and spoofed image MIMEs', async () => {
  assert.throws(() => resolveDownloadTtl({ ttlMinutes: Number('abc'), defaultTtlMinutes: 60 }), /finite number/);
  assert.throws(() => resolveDownloadTtl({ ttlHours: Number.NaN, defaultTtlMinutes: 60 }), /finite number/);

  await assert.rejects(assertSafePublicUrl('http://[::1]/'), /Blocked private or reserved IP/);
  await assert.rejects(assertSafePublicUrl('http://[0:0:0:0:0:ffff:7f00:1]/'), /Blocked private or reserved IP/);
  await assert.rejects(assertSafePublicUrl('http://metadata.google.internal/computeMetadata/v1/'), /Blocked local or private host/);
  const publicV6 = await assertSafePublicUrl('https://[2606:4700:4700::1111]/dns-query');
  assert.equal(publicV6.hostname, '[2606:4700:4700::1111]');

  const imgInternal = await resolveSlideImage({ url: 'http://metadata.google.internal/logo.png' });
  assert.match(imgInternal.warning, /Blocked/);

  // Minimal 1x1 BMP disguised with image/png mimeType must be rejected
  const bmp1x1 = Buffer.from(
    'Qk1eAAAAAAAAADYAAAAoAAAAAQAAAAEAAAABABgAAAAAAAQAAAATCwAAEwsAAAAAAAAAAAAA////AA==',
    'base64'
  );
  const spoofedImg = await resolveSlideImage({
    dataUrl: `data:image/png;base64,${bmp1x1.toString('base64')}`
  });
  assert.match(spoofedImg.warning, /Unsupported or unreadable image format/);
});

test('parsePptxBuffer survives out-of-range XML numeric entities and revision-operations preserves two-column titles', async () => {
  const zip = new JSZip();
  zip.file(
    'ppt/slides/slide1.xml',
    '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">' +
    '<p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Safe &#99999999; &#x110000; Title</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>'
  );
  const buf = await zip.generateAsync({ type: 'nodebuffer' });
  const parsed = await parsePptxBuffer(buf);
  assert.equal(parsed.slides[0].title, 'Safe &#99999999; &#x110000; Title');

  const updated = applyPowerPointSlideOperation(
    [{ title: 'Compare', layout: 'two-column', leftTitle: 'Before', rightTitle: 'After', leftColumn: ['A'], rightColumn: ['B'] }],
    { action: 'update', slideNumber: 1, slide: { leftTitle: 'Old Flow', leftContent: '- X\n- Y', calloutLabel: 'INFO' } }
  );
  assert.equal(updated[0].leftTitle, 'Old Flow');
  assert.equal(updated[0].rightTitle, 'After');
  assert.deepEqual(updated[0].leftColumn, ['X', 'Y']);
  assert.equal(updated[0].calloutLabel, 'INFO');
});

test('PDF exporters render title subtitles, two-column titles, calloutText, chart+bullets, and bold/mixed Tamil & Hindi headers', async () => {
  const png1x1Base64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const { buffer: presPdf, slideCount, warnings } = await buildPresentationPdf({
    title: 'தமிழ் & हिन्दी Deck',
    theme: 'kaakitham-indigo',
    slides: [
      { title: 'தமிழ் தலைப்பு', subtitle: 'Subtitle Check', layout: 'title', bullets: ['नमस्ते'] },
      {
        title: 'Two Col',
        layout: 'two-column',
        leftTitle: 'Pros',
        rightTitle: 'Cons',
        leftContent: '- Fast\n- Clean',
        rightContent: '- Strict'
      },
      { title: 'Callout', layout: 'callout', calloutText: 'Primary calloutText rendered', bullets: ['Detail'] },
      {
        title: 'Chart + Side Bullets',
        layout: 'chart',
        bullets: ['Key insight'],
        chart: { type: 'bar', categories: ['A', 'B'], series: [{ name: 'S1', values: [5, 10] }] }
      },
      {
        title: 'Background Card',
        layout: 'title-bullets',
        bullets: ['Readable over bg'],
        image: { base64: png1x1Base64, mimeType: 'image/png', position: 'background' }
      }
    ]
  });
  assert.equal(slideCount, 5);
  assert.equal(warnings.length, 0);
  assert.equal(presPdf.subarray(0, 5).toString('utf8'), '%PDF-');

  const { buffer: wordPdf, pageCount } = await buildWordPdf({
    title: 'தமிழ் & English Document',
    headerText: 'தமிழ் Header Report',
    footerText: 'नमस्ते Footer',
    blocks: parseWordMarkdown('# தமிழ் தலைப்பு\n\nEnglish & தமிழ் paragraph.')
  });
  assert.ok(pageCount >= 1);
  assert.equal(wordPdf.subarray(0, 5).toString('utf8'), '%PDF-');
});

test('optional KAAKITHAM_REQUIRE_SHARE_TOKEN gates /api/qr-share while export_word_pdf defaults match DOCX', async () => {
  const srv = http.createServer();
  const port = await new Promise((resolve, reject) => {
    srv.listen(0, '127.0.0.1', () => {
      const p = srv.address().port;
      srv.close(() => resolve(p));
    });
    srv.on('error', reject);
  });
  const storeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kaakitham-share-auth-'));
  const serverPath = path.resolve(import.meta.dirname, '..', 'src', 'server.js');
  const child = spawn(process.execPath, [serverPath], {
    env: {
      ...process.env,
      PORT: String(port),
      KAAKITHAM_STORE_DIR: storeDir,
      MCP_ACCESS_TOKEN: 'test-token',
      KAAKITHAM_REQUIRE_SHARE_TOKEN: '1'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  try {
    let healthy = false;
    for (let i = 0; i < 40 && !healthy; i++) {
      try {
        const res = await fetch(`http://localhost:${port}/health`);
        healthy = res.ok;
      } catch {}
      if (!healthy) await new Promise((r) => setTimeout(r, 150));
    }
    assert.ok(healthy, 'MCP server failed to start in time');

    const denied = await fetch(`http://localhost:${port}/api/qr-share`, {
      method: 'POST',
      headers: { 'content-type': 'text/plain', 'x-file-name': 'note.txt' },
      body: 'hello'
    });
    assert.equal(denied.status, 401);

    const allowed = await fetch(`http://localhost:${port}/api/qr-share`, {
      method: 'POST',
      headers: {
        'content-type': 'text/plain',
        'x-file-name': 'note.txt',
        authorization: 'Bearer test-token'
      },
      body: 'hello'
    });
    assert.equal(allowed.status, 201);

    // export_word_pdf should produce a valid PDF with default page numbers disabled (matching DOCX)
    const mcpRes = await fetch(`http://localhost:${port}/mcp`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        authorization: 'Bearer test-token'
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name: 'export_word_pdf', arguments: { title: 'Default Pagination', content: '# Section\n\nBody text.' } }
      })
    });
    assert.equal(mcpRes.status, 200);
    const mcpBody = await mcpRes.json();
    assert.equal(Boolean(mcpBody.result?.isError), false);
    const match = mcpBody.result.content[0].text.match(/fileId:\s*(\S+)/);
    assert.ok(match, 'export_word_pdf should return a fileId');
    const pdfBuf = fs.readFileSync(path.join(storeDir, `${match[1]}.bin`));
    assert.equal(pdfBuf.subarray(0, 5).toString('utf8'), '%PDF-');
    assert.equal(pdfBuf.includes(Buffer.from('Page 1 of 1')), false, 'export_word_pdf should default includePageNumbers to false');
  } finally {
    child.kill('SIGTERM');
    await new Promise((r) => child.once('exit', r));
    fs.rmSync(storeDir, { recursive: true, force: true });
  }
});

test('package.json explicitly declares jszip matching installed version', () => {
  const pkgPath = path.resolve(import.meta.dirname, '..', 'package.json');
  const lockPath = path.resolve(import.meta.dirname, '..', 'package-lock.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
  assert.equal(pkg.dependencies.jszip, '^3.10.2');
  assert.equal(lock.packages[''].dependencies.jszip, '^3.10.2');
});

test('DNS-rebinding-proof pinned lookup binds socket to validated IP and blocks mixed private DNS answers', async () => {
  const pinnedLookup = createPinnedLookup('127.0.0.1', 4);
  await new Promise((resolve, reject) => {
    pinnedLookup('evil-rebind.example', { all: true }, (err, records) => {
      try {
        assert.equal(err, null);
        assert.deepEqual(records, [{ address: '127.0.0.1', family: 4 }]);
        resolve();
      } catch (e) {
        reject(e);
      }
    });
  });

  await assert.rejects(
    resolveSafePublicTarget('https://rebind.example/data', async () => [
      { address: '93.184.216.34', family: 4 },
      { address: '127.0.0.1', family: 4 }
    ]),
    /Blocked private or unresolvable host/
  );

  const safeTarget = await resolveSafePublicTarget('https://public.example/page', async () => [
    { address: '93.184.216.34', family: 4 }
  ]);
  assert.equal(safeTarget.address, '93.184.216.34');
  assert.equal(safeTarget.family, 4);

  // Verify http.request with createPinnedLookup connects directly to pinned IP without DNS lookup
  const srv = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/plain' });
    res.end(`host:${req.headers.host}`);
  });
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  try {
    const port = srv.address().port;
    const body = await new Promise((resolve, reject) => {
      const req = http.request({
        hostname: 'nonexistent-rebind-domain.invalid',
        port,
        path: '/probe',
        method: 'GET',
        lookup: createPinnedLookup('127.0.0.1', 4)
      }, (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      });
      req.on('error', reject);
      req.end();
    });
    assert.equal(body, `host:nonexistent-rebind-domain.invalid:${port}`);
  } finally {
    await new Promise((resolve) => srv.close(resolve));
  }
});

test('parsePptxBuffer extracts <a:tbl> tables, keeps non-table chart frames, and filters footer/slideNumber chrome', async () => {
  const { buffer } = await buildPowerPointDetailed({
    title: 'Roundtrip Deck',
    footerText: 'Internal Strategy Footer',
    showSlideNumbers: true,
    slides: [
      {
        title: 'Metrics Table',
        layout: 'table',
        table: {
          headers: ['Quarter', 'Revenue'],
          rows: [['Q1', '$10M'], ['Q2', '$14M']]
        }
      },
      {
        title: 'Chart Then Table',
        layout: 'chart',
        chart: { type: 'bar', categories: ['A', 'B'], series: [{ name: 'S1', values: [3, 7] }] }
      }
    ]
  });
  const parsed = await parsePptxBuffer(buffer);
  assert.equal(parsed.slides[0].title, 'Metrics Table');
  assert.deepEqual(parsed.slides[0].bullets, []);
  assert.deepEqual(parsed.slides[0].table, {
    headers: ['Quarter', 'Revenue'],
    rows: [['Q1', '$10M'], ['Q2', '$14M']]
  });
  assert.equal(parsed.slides[1].bullets.includes('Internal Strategy Footer'), false);

  // Synthetic slide with a chart <p:graphicFrame> followed by a table <p:graphicFrame>: chart text must NOT be eaten
  const zip = new JSZip();
  zip.file(
    'ppt/slides/slide1.xml',
    '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">' +
    '<p:cSld><p:spTree>' +
    '<p:sp><p:txBody><a:p><a:r><a:t>Combo Slide</a:t></a:r></a:p></p:txBody></p:sp>' +
    '<p:graphicFrame><a:t>Chart Frame Title</a:t><a:p><a:r><a:t>Chart Note</a:t></a:r></a:p></p:graphicFrame>' +
    '<p:graphicFrame><a:tbl><a:tr><a:tc><a:p><a:r><a:t>H1</a:t></a:r></a:p></a:tc></a:tr><a:tr><a:tc><a:p><a:r><a:t>C1</a:t></a:r></a:p></a:tc></a:tr></a:tbl></p:graphicFrame>' +
    '</p:spTree></p:cSld></p:sld>'
  );
  const comboBuf = await zip.generateAsync({ type: 'nodebuffer' });
  const comboParsed = await parsePptxBuffer(comboBuf);
  assert.equal(comboParsed.slides[0].title, 'Combo Slide');
  assert.deepEqual(comboParsed.slides[0].bullets, ['Chart Note']);
  assert.deepEqual(comboParsed.slides[0].table, { headers: ['H1'], rows: [['C1']] });
});

test('DOCX and PDF render clickable http/https/mailto hyperlinks and block javascript:/data: schemes without leaking link annotations', async () => {
  assert.equal(sanitizeHyperlinkUrl('https://kaakitham.onrender.com/docs'), 'https://kaakitham.onrender.com/docs');
  assert.equal(sanitizeHyperlinkUrl('mailto:team@example.com'), 'mailto:team@example.com');
  assert.equal(sanitizeHyperlinkUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeHyperlinkUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeHyperlinkUrl('mailto:team@example.com\r\nBcc:bad@evil.com'), null);

  const md = [
    '# Links Report',
    '',
    'Visit [Kaakitham](https://kaakitham.onrender.com) or [Email](mailto:team@example.com) and safe [XSS](javascript:alert(1)) end.',
    '',
    '| Name | Link |',
    '| --- | --- |',
    '| Docs | [Open](https://example.com/guide) |'
  ].join('\n');
  const blocks = parseWordMarkdown(md);

  const { buffer: docxBuf } = await buildWordDocumentDetailed({ title: 'Hyperlinks Doc', blocks });
  const zip = await JSZip.loadAsync(docxBuf);
  const docXml = await zip.file('word/document.xml').async('string');
  const relsXml = await zip.file('word/_rels/document.xml.rels').async('string');
  assert.match(docXml, /<w:hyperlink\b/);
  assert.match(relsXml, /https:\/\/kaakitham\.onrender\.com/);
  assert.match(relsXml, /mailto:team@example\.com/);
  assert.match(relsXml, /https:\/\/example\.com\/guide/);
  assert.equal(relsXml.includes('javascript:'), false);
  assert.equal(docXml.includes('javascript:'), false);

  const { buffer: pdfBuf } = await buildWordPdf({ title: 'Hyperlinks PDF', blocks });
  const pdfLatin1 = pdfBuf.toString('latin1');
  assert.equal(pdfBuf.subarray(0, 5).toString('utf8'), '%PDF-');
  assert.ok(pdfLatin1.includes('https://kaakitham.onrender.com'));
  assert.ok(pdfLatin1.includes('mailto:team@example.com'));
  assert.ok(pdfLatin1.includes('https://example.com/guide'));
  assert.equal(pdfLatin1.includes('javascript:'), false);
  // Exactly 3 valid links (Kaakitham, Email, Open) - trailing " end." must NOT inherit a Link annotation
  const linkAnnotCount = (pdfLatin1.match(/\/Subtype \/Link/g) || []).length;
  assert.equal(linkAnnotCount, 3);
});

test('MCP server persists decks/documents across restarts and performs LRU eviction under KAAKITHAM_MAX_STORED_BYTES', async () => {
  const getFreePort = () => new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      srv.close(() => resolve(addr.port));
    });
    srv.on('error', reject);
  });

  const port = await getFreePort();
  const storeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kaakitham-lru-persist-'));
  const serverPath = path.resolve(import.meta.dirname, '..', 'src', 'server.js');
  const startServer = () => spawn(process.execPath, [serverPath], {
    env: {
      ...process.env,
      PORT: String(port),
      KAAKITHAM_STORE_DIR: storeDir,
      KAAKITHAM_MAX_STORED_BYTES: '200000'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  const waitHealth = async () => {
    for (let i = 0; i < 40; i++) {
      try {
        const res = await fetch(`http://localhost:${port}/health`);
        if (res.ok) return await res.json();
      } catch {}
      await new Promise((r) => setTimeout(r, 150));
    }
    throw new Error('MCP server failed to start in time');
  };

  const callMcp = async (id, name, args) => {
    const res = await fetch(`http://localhost:${port}/mcp`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream'
      },
      body: JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } })
    });
    assert.equal(res.status, 200);
    return res.json();
  };

  let child = startServer();
  let deckId;
  let documentId;
  try {
    await waitHealth();

    const createdDeck = await callMcp(1, 'create_or_revise_powerpoint', {
      title: 'Restart Deck',
      slides: [{ title: 'Slide One', bullets: ['Initial'] }]
    });
    assert.equal(Boolean(createdDeck.result.isError), false, createdDeck.result.content[0].text);
    deckId = createdDeck.result.content[0].text.match(/deckId:\s*(\S+)/)[1];

    const createdDoc = await callMcp(2, 'create_or_revise_word_document', {
      title: 'Restart Doc',
      content: '## Overview\n\nInitial paragraph.'
    });
    assert.equal(Boolean(createdDoc.result.isError), false, createdDoc.result.content[0].text);
    documentId = createdDoc.result.content[0].text.match(/documentId:\s*(\S+)/)[1];
  } finally {
    child.kill('SIGTERM');
    await new Promise((r) => child.once('exit', r));
  }

  // Restart server pointing at the same KAAKITHAM_STORE_DIR
  child = startServer();
  try {
    await waitHealth();

    const readDeck = await callMcp(3, 'read_presentation', { deckId });
    assert.equal(Boolean(readDeck.result.isError), false);
    const deckJson = JSON.parse(readDeck.result.content[0].text);
    assert.equal(deckJson.title, 'Restart Deck');

    const revisedDeck = await callMcp(4, 'edit_presentation_slide', {
      deckId,
      action: 'update',
      slideNumber: 1,
      slideTitle: 'Post-Restart Slide'
    });
    assert.equal(Boolean(revisedDeck.result.isError), false);

    const revisedDoc = await callMcp(5, 'create_or_revise_word_document', {
      documentId,
      sectionOperations: [{ heading: 'Overview', action: 'update', content: 'Updated after restart.' }]
    });
    assert.equal(Boolean(revisedDoc.result.isError), false);

    const readDoc = await callMcp(6, 'read_word_document', { documentId });
    const docJson = JSON.parse(readDoc.result.content[0].text);
    assert.equal(docJson.blocks.some((b) => b.text === 'Updated after restart.'), true);

    // LRU eviction under KAAKITHAM_MAX_STORED_BYTES=200000
    const uploadChunk = async (name, bytes = 80000) => {
      const res = await fetch(`http://localhost:${port}/api/qr-share`, {
        method: 'POST',
        headers: { 'content-type': 'text/plain', 'x-file-name': name },
        body: 'x'.repeat(bytes)
      });
      assert.equal(res.status, 201);
      return res.json();
    };

    const f1 = await uploadChunk('f1.txt');
    const f2 = await uploadChunk('f2.txt');
    // Touch f1 to promote it to MRU before f3 triggers eviction
    const touch1 = await fetch(`http://localhost:${port}/download/${f1.fileId}`);
    assert.equal(touch1.status, 200);
    await touch1.text();

    const f3 = await uploadChunk('f3.txt');
    // f1 (80KB) + f2 (80KB) + f3 (80KB) = 240KB > 200KB -> oldest untouched (f2) evicted, f1 & f3 survive
    const checkF1 = await fetch(`http://localhost:${port}/download/${f1.fileId}`);
    const checkF2 = await fetch(`http://localhost:${port}/download/${f2.fileId}`);
    const checkF3 = await fetch(`http://localhost:${port}/download/${f3.fileId}`);
    assert.equal(checkF1.status, 200);
    assert.equal(checkF2.status, 404);
    assert.equal(checkF3.status, 200);
  } finally {
    child.kill('SIGTERM');
    await new Promise((r) => child.once('exit', r));
    fs.rmSync(storeDir, { recursive: true, force: true });
  }
});
