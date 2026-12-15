import { Document, HeadingLevel, Packer, Paragraph } from 'docx';
import pptxgen from 'pptxgenjs';

const MAX_WORD_BLOCKS = 300;
const MAX_WORD_TEXT_LENGTH = 180000;
const MAX_SLIDES = 60;
const MAX_SLIDE_TEXT_LENGTH = 70000;

export function parseWordMarkdown(markdown) {
  const blocks = [];
  let paragraphLines = [];
  const flushParagraph = () => {
    if (paragraphLines.length) {
      blocks.push({ type: 'paragraph', text: paragraphLines.join(' ') });
      paragraphLines = [];
    }
  };

  for (const line of markdown.replace(/\r\n?/g, '\n').split('\n')) {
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
  return content
    .split(/\r\n?|\n/)
    .map((line) => line.replace(/^\s*(?:[-*]|\d+[.)])\s+/, '').trim())
    .filter(Boolean);
}

function assertTextBudget(texts, limit, label) {
  const total = texts.reduce((sum, text) => sum + text.length, 0);
  if (total > limit) {
    throw new Error(`${label} is too long. Limit: ${limit.toLocaleString()} characters.`);
  }
}

export async function buildWordDocument({ title, blocks }) {
  if (blocks.length > MAX_WORD_BLOCKS) {
    throw new Error(`A Word document can contain at most ${MAX_WORD_BLOCKS} content blocks.`);
  }
  assertTextBudget([title, ...blocks.map((block) => block.text)], MAX_WORD_TEXT_LENGTH, 'Word content');

  const children = [
    new Paragraph({ text: title, heading: HeadingLevel.TITLE }),
    ...blocks.map((block) => {
      if (block.type === 'heading') {
        const heading = {
          1: HeadingLevel.HEADING_1,
          2: HeadingLevel.HEADING_2,
          3: HeadingLevel.HEADING_3
        }[block.level];
        return new Paragraph({ text: block.text, heading });
      }

      if (block.type === 'bullet') {
        return new Paragraph({ text: block.text, bullet: { level: 0 } });
      }

      return new Paragraph({ text: block.text, spacing: { after: 160 } });
    })
  ];

  const document = new Document({
    creator: 'Kaakitham MCP',
    title,
    sections: [{ children }]
  });
  return Packer.toBuffer(document);
}

export async function buildPowerPoint({ title, slides }) {
  if (slides.length > MAX_SLIDES) {
    throw new Error(`A PowerPoint file can contain at most ${MAX_SLIDES} slides.`);
  }
  const texts = [title];
  for (const slide of slides) {
    if (slide.bullets.length > 12) {
      throw new Error('Each slide can contain at most 12 bullet points.');
    }
    texts.push(slide.title, ...slide.bullets, slide.notes ?? '');
  }
  assertTextBudget(texts, MAX_SLIDE_TEXT_LENGTH, 'PowerPoint content');

  const presentation = new pptxgen();
  presentation.layout = 'LAYOUT_WIDE';
  presentation.author = 'Kaakitham MCP';
  presentation.subject = 'AI-generated or revised presentation';
  presentation.title = title;
  presentation.company = 'Kaakitham';
  presentation.lang = 'en-US';
  presentation.theme = {
    headFontFace: 'Aptos Display',
    bodyFontFace: 'Aptos',
    lang: 'en-US'
  };
  presentation.defineSlideMaster({
    title: 'KAAKITHAM',
    background: { color: 'F7F8FC' },
    objects: [
      { rect: { x: 0, y: 0, w: 0.16, h: 7.5, line: { color: '5948D6', transparency: 100 }, fill: { color: '5948D6' } } },
      { line: { x: 0.72, y: 6.93, w: 11.86, h: 0, line: { color: 'DDE1EC', width: 0.7 } } }
    ],
    slideNumber: { x: 12.15, y: 7.05, color: '667085', fontFace: 'Aptos', fontSize: 9 }
  });

  slides.forEach((content, index) => {
    const slide = presentation.addSlide('KAAKITHAM');
    const isCover = index === 0;
    slide.addText(content.title, {
      x: 0.9,
      y: isCover ? 2.05 : 0.82,
      w: 11.2,
      h: isCover ? 1.15 : 0.8,
      fontFace: 'Aptos Display',
      fontSize: isCover ? 34 : 27,
      bold: true,
      color: '182230',
      breakLine: false,
      margin: 0,
      valign: 'mid',
      fit: 'shrink'
    });

    if (content.bullets.length) {
      slide.addText(content.bullets.join('\n'), {
        x: 1.02,
        y: isCover ? 3.48 : 1.95,
        w: 10.55,
        h: isCover ? 2.15 : 4.55,
        fontFace: 'Aptos',
        fontSize: isCover ? 21 : 20,
        color: '344054',
        bullet: { indent: 21 },
        hanging: 5,
        paraSpaceAfterPt: 15,
        breakLine: false,
        valign: 'top',
        margin: 0.06,
        fit: 'shrink'
      });
    }

    if (content.notes) {
      slide.addNotes(content.notes);
    }
  });

  return presentation.write({ outputType: 'nodebuffer' });
}
