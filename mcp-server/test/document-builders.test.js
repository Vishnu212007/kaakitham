import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {
  buildPowerPoint,
  buildPowerPointDetailed,
  buildWordDocument,
  buildWordDocumentDetailed,
  parseSlideContent,
  parseWordMarkdown
} from '../src/document-builders.js';
import { getDefaultDownloadTtlMinutes, resolveDownloadTtl } from '../src/download-config.js';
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
