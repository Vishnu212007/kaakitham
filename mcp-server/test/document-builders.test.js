import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPowerPoint, buildWordDocument, parseSlideContent, parseWordMarkdown } from '../src/document-builders.js';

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
