import { parseSlideContent, parseWordMarkdown } from './document-builders.js';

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
    heading &&
    first?.type === 'heading' &&
    String(first.text ?? '').trim().toLocaleLowerCase() === String(heading).trim().toLocaleLowerCase()
  ) {
    blocks.shift();
  }
  return blocks;
}

export function applyWordSectionOperations(sourceBlocks, operations) {
  const blocks = [...sourceBlocks];
  for (const operation of operations) {
    const rawAction = String(operation.action || 'replace').toLowerCase();
    const action = rawAction === 'update'
      ? 'replace'
      : rawAction === 'delete'
        ? 'remove'
        : rawAction === 'insert_after' || rawAction === 'after'
          ? 'append'
          : rawAction === 'insert_before'
            ? 'before'
            : rawAction;

    if (operation.blockIndex !== undefined && operation.blockIndex !== null) {
      const idx = operation.blockIndex;
      const maxValid = action === 'insert' || action === 'append' ? blocks.length : blocks.length - 1;
      if (!Number.isInteger(idx) || idx < 0 || idx > maxValid) {
        throw new Error(`blockIndex must be between 0 and ${Math.max(0, maxValid)}.`);
      }

      if (action === 'remove') {
        blocks.splice(idx, 1);
        continue;
      }

      const contentBlocks = parseWordMarkdown(operation.content ?? '');
      if (action === 'replace') {
        blocks.splice(idx, 1, ...contentBlocks);
      } else if (action === 'insert' || action === 'before') {
        blocks.splice(idx, 0, ...contentBlocks);
      } else if (action === 'append') {
        const insertAt = Math.min(blocks.length, idx + 1);
        blocks.splice(insertAt, 0, ...contentBlocks);
      } else {
        throw new Error(`Unsupported Word block operation: ${operation.action}.`);
      }
      continue;
    }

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
    } else if (action === 'append' || action === 'insert') {
      blocks.splice(end, 0, ...contentBlocks);
    } else {
      throw new Error(`Unsupported Word section operation: ${operation.action}.`);
    }
  }
  return blocks;
}

function mergePartialSlide(existing, patch) {
  const merged = { ...existing };
  const fields = [
    'title',
    'subtitle',
    'content',
    'bullets',
    'takeaway',
    'callout',
    'calloutText',
    'calloutLabel',
    'statement',
    'highlight',
    'summary',
    'layout',
    'leftTitle',
    'rightTitle',
    'leftContent',
    'rightContent',
    'leftColumn',
    'rightColumn',
    'image',
    'chart',
    'table',
    'background',
    'transition',
    'animation',
    'notes'
  ];

  for (const key of fields) {
    if (patch[key] !== undefined) {
      merged[key] = patch[key];
    }
  }

  if (patch.content !== undefined && patch.bullets === undefined) {
    merged.bullets = parseSlideContent(patch.content);
  } else if (patch.bullets !== undefined && patch.content === undefined) {
    merged.bullets = patch.bullets.map((b) => String(b).trim()).filter(Boolean);
    merged.content = merged.bullets.map((b) => `- ${b}`).join('\n');
  }
  if (patch.leftContent !== undefined && patch.leftColumn === undefined) {
    merged.leftColumn = Array.isArray(patch.leftContent)
      ? patch.leftContent.map((item) => String(item ?? '').trim()).filter(Boolean)
      : parseSlideContent(patch.leftContent);
  }
  if (patch.rightContent !== undefined && patch.rightColumn === undefined) {
    merged.rightColumn = Array.isArray(patch.rightContent)
      ? patch.rightContent.map((item) => String(item ?? '').trim()).filter(Boolean)
      : parseSlideContent(patch.rightContent);
  }
  return merged;
}

export function applyPowerPointSlideOperation(slides, op) {
  const {
    slideNumber,
    slideIndex,
    position,
    toSlideNumber,
    toIndex,
    order,
    slide,
    notes,
    title,
    content,
    bullets,
    layout,
    background,
    transition,
    animation
  } = op;
  const rawAction = String(op.action || 'replace').toLowerCase();
  const nextSlides = [...slides];

  if (rawAction === 'reorder') {
    if (Array.isArray(order)) {
      if (order.length !== nextSlides.length) {
        throw new Error(`reorder order array must contain exactly ${nextSlides.length} slide numbers.`);
      }
      const seen = new Set();
      const reordered = order.map((num) => {
        if (!Number.isInteger(num) || num < 1 || num > nextSlides.length || seen.has(num)) {
          throw new Error(`reorder order must be a valid permutation of 1..${nextSlides.length}.`);
        }
        seen.add(num);
        return nextSlides[num - 1];
      });
      return reordered;
    }

    const fromIdx = slideIndex !== undefined ? slideIndex : (slideNumber !== undefined ? slideNumber - 1 : -1);
    if (!Number.isInteger(fromIdx) || fromIdx < 0 || fromIdx >= nextSlides.length) {
      throw new Error(`slideIndex/slideNumber for reorder must target an existing slide (1..${nextSlides.length}).`);
    }
    const targetIdx = toIndex !== undefined
      ? toIndex
      : position !== undefined
        ? position
        : toSlideNumber !== undefined
          ? toSlideNumber - 1
          : -1;
    if (!Number.isInteger(targetIdx) || targetIdx < 0 || targetIdx >= nextSlides.length) {
      throw new Error(`Target slide position for reorder must be between 1 and ${nextSlides.length}.`);
    }
    const [moved] = nextSlides.splice(fromIdx, 1);
    nextSlides.splice(targetIdx, 0, moved);
    return nextSlides;
  }

  const action = rawAction === 'update'
    ? 'replace'
    : rawAction === 'insert'
      ? (position !== undefined ? 'insert_at' : 'insert_after')
      : rawAction;

  if (action === 'insert_at') {
    if (position === undefined || !Number.isInteger(position) || position < 0 || position > nextSlides.length) {
      throw new Error(`position must be between 0 and ${nextSlides.length} for insert_at.`);
    }
    if (!slide) throw new Error('slide is required when inserting a slide.');
    nextSlides.splice(position, 0, slide);
    return nextSlides;
  }

  if (action === 'insert_after') {
    if (slideNumber === undefined || !Number.isInteger(slideNumber) || slideNumber < 0 || slideNumber > nextSlides.length) {
      throw new Error(`slideNumber must be between 0 and ${nextSlides.length} for insert_after.`);
    }
    if (!slide) throw new Error('slide is required when inserting a slide.');
    nextSlides.splice(slideNumber, 0, slide);
    return nextSlides;
  }

  const index = slideIndex !== undefined ? slideIndex : (slideNumber !== undefined ? slideNumber - 1 : -1);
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
    nextSlides[index] = { ...nextSlides[index], notes: notes !== undefined ? notes : slide?.notes };
    return nextSlides;
  }

  if (action === 'replace') {
    const patch = {
      ...(slide || {}),
      ...(title !== undefined ? { title } : {}),
      ...(content !== undefined ? { content } : {}),
      ...(bullets !== undefined ? { bullets } : {}),
      ...(notes !== undefined ? { notes } : {}),
      ...(layout !== undefined ? { layout } : {}),
      ...(background !== undefined ? { background } : {}),
      ...(transition !== undefined ? { transition } : {}),
      ...(animation !== undefined ? { animation } : {})
    };
    if (!Object.keys(patch).length) {
      throw new Error('Provide slide or at least one field (title, content, notes, layout) to update.');
    }
    nextSlides[index] = mergePartialSlide(nextSlides[index], patch);
    return nextSlides;
  }

  throw new Error(`Unsupported presentation revision action: ${op.action}.`);
}
