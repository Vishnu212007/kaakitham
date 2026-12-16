import { parseWordMarkdown } from './document-builders.js';

function findWordSection(blocks, targetHeading) {
  const normalizedHeading = String(targetHeading ?? '').trim().toLocaleLowerCase();
  const matches = [];

  for (let index = 0; index < blocks.length; index++) {
    const block = blocks[index];
    if (block.type === 'heading' && String(block.text ?? '').trim().toLocaleLowerCase() === normalizedHeading) {
      matches.push(index);
    }
  }

  if (matches.length === 0) {
    throw new Error(`Word section "${targetHeading}" was not found.`);
  }
  if (matches.length > 1) {
    throw new Error(`Word section heading "${targetHeading}" is ambiguous; use a unique heading.`);
  }

  const start = matches[0];
  const level = Number(blocks[start].level) || 1;
  let end = blocks.length;
  for (let index = start + 1; index < blocks.length; index++) {
    const block = blocks[index];
    if (block.type === 'heading' && (Number(block.level) || 1) <= level) {
      end = index;
      break;
    }
  }
  return { start, end };
}

function parseSectionContent(markdown, heading) {
  const blocks = parseWordMarkdown(markdown ?? '');
  const first = blocks[0];
  if (
    first?.type === 'heading' &&
    String(first.text ?? '').trim().toLocaleLowerCase() === String(heading).trim().toLocaleLowerCase()
  ) {
    blocks.shift();
  }
  return blocks;
}

function normalizeWordSectionAction(action) {
  switch (String(action ?? '').trim().toLowerCase()) {
    case 'replace':
    case 'update':
      return 'replace';
    case 'append':
    case 'insert':
    case 'insert_after':
    case 'after':
      return 'append';
    case 'before':
    case 'insert_before':
      return 'before';
    case 'remove':
    case 'delete':
      return 'remove';
    default:
      throw new Error(`Unsupported Word section revision action: ${action}.`);
  }
}

export function applyWordSectionOperations(sourceBlocks, operations) {
  const blocks = [...sourceBlocks];
  for (const operation of operations) {
    const action = normalizeWordSectionAction(operation.action);
    const { start, end } = findWordSection(blocks, operation.heading);
    if (action === 'remove') {
      blocks.splice(start, end - start);
      continue;
    }

    const contentBlocks = parseSectionContent(operation.content, operation.heading);
    if (action === 'replace') {
      blocks.splice(start + 1, end - start - 1, ...contentBlocks);
    } else if (action === 'before') {
      blocks.splice(start, 0, ...contentBlocks);
    } else {
      blocks.splice(end, 0, ...contentBlocks);
    }
  }
  return blocks;
}

export function applyPowerPointSlideOperation(slides, {
  action: rawAction,
  slideNumber,
  slideIndex,
  position,
  slide,
  notes
}) {
  const nextSlides = [...slides];
  let action = String(rawAction ?? '').trim().toLowerCase();
  if (action === 'update') action = 'replace';
  if (action === 'insert') {
    action = position !== undefined ? 'insert_at' : 'insert_after';
  }

  if (action === 'insert_at') {
    if (position === undefined || position < 0 || position > nextSlides.length) {
      throw new Error(`position must be between 0 and ${nextSlides.length} for insert_at.`);
    }
    if (!slide) throw new Error('slide is required when action is insert_at.');
    nextSlides.splice(position, 0, slide);
    return nextSlides;
  }

  if (action === 'insert_after') {
    const targetAfter = slideNumber !== undefined
      ? slideNumber
      : (slideIndex !== undefined ? slideIndex + 1 : nextSlides.length);
    if (!Number.isInteger(targetAfter) || targetAfter < 0 || targetAfter > nextSlides.length) {
      throw new Error(`slideNumber must be between 0 and ${nextSlides.length} for insert_after.`);
    }
    if (!slide) throw new Error('slide is required when action is insert_after.');
    nextSlides.splice(targetAfter, 0, slide);
    return nextSlides;
  }

  const index = slideIndex !== undefined ? slideIndex : slideNumber - 1;
  if (!Number.isInteger(index) || index < 0 || index >= nextSlides.length) {
    const numberLabel = slideIndex !== undefined ? 'slideIndex' : 'slideNumber';
    const range = slideIndex !== undefined
      ? `0 and ${nextSlides.length - 1}`
      : `1 and ${nextSlides.length}`;
    throw new Error(`${numberLabel} must be between ${range}.`);
  }

  if (action === 'delete') {
    if (nextSlides.length <= 1) {
      throw new Error('Cannot delete the only remaining slide in a presentation.');
    }
    nextSlides.splice(index, 1);
    return nextSlides;
  }

  if (action === 'update_notes') {
    nextSlides[index] = { ...nextSlides[index], notes };
    return nextSlides;
  }

  if (action === 'replace') {
    if (!slide) throw new Error('slide is required when action is replace.');
    nextSlides[index] = slide;
    return nextSlides;
  }

  throw new Error(`Unsupported presentation revision action: ${rawAction}.`);
}
