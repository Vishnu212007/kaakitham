import fs from 'node:fs';
import path from 'node:path';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer as createHttpServer } from 'node:http';
import { McpServer } from '@modelcontextprotocol/server';
import { NodeStreamableHTTPServerTransport } from '@modelcontextprotocol/node';
import * as z from 'zod/v4';
import { PRESENTATION_THEMES, SLIDE_ANIMATIONS, SLIDE_LAYOUTS, SLIDE_TRANSITIONS } from './presentation-themes.js';
import {
  buildPowerPointDetailed,
  buildWordDocumentDetailed,
  parsePptxBuffer,
  parseSlideContent,
  parseWordMarkdown
} from './document-builders.js';
import {
  getDefaultDownloadTtlMinutes,
  MAX_DOWNLOAD_TTL_MINUTES,
  MAX_TTL_HOURS,
  MIN_DOWNLOAD_TTL_MINUTES,
  MIN_TTL_HOURS,
  resolveDownloadTtl
} from './download-config.js';
import { buildPresentationPdf, buildWordPdf } from './pdf-exporter.js';
import { applyPowerPointSlideOperation, applyWordSectionOperations } from './revision-operations.js';
import { browseWebPage, searchWebOnline } from './web-browser.js';
import {
  decodeBase64SharePayload,
  isTrustedCorsOrigin,
  MAX_QR_SHARE_BYTES,
  resolveQrShareMetadata
} from './qr-share-handler.js';

const PORT = Number.parseInt(process.env.PORT ?? '8787', 10);
const defaultBaseUrl = process.env.RENDER_EXTERNAL_HOSTNAME
  ? `https://${process.env.RENDER_EXTERNAL_HOSTNAME}`
  : `http://localhost:${PORT}`;
const publicBaseUrl = new URL(process.env.PUBLIC_BASE_URL ?? defaultBaseUrl);
if (!['http:', 'https:'].includes(publicBaseUrl.protocol) || publicBaseUrl.username || publicBaseUrl.password || publicBaseUrl.search || publicBaseUrl.hash) {
  throw new Error('PUBLIC_BASE_URL must be an http or https origin without credentials, query, or fragment.');
}
const PUBLIC_BASE_URL = publicBaseUrl.href.replace(/\/+$/, '');
const MCP_ACCESS_TOKEN = process.env.MCP_ACCESS_TOKEN;
// Opt-in lockdown for the browser QR file relay; off by default so the PWA share flow works without a token.
const REQUIRE_SHARE_TOKEN = ['1', 'true', 'yes'].includes(String(process.env.KAAKITHAM_REQUIRE_SHARE_TOKEN ?? '').toLowerCase());
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const configuredMaxStoredBytes = Number.parseInt(process.env.KAAKITHAM_MAX_STORED_BYTES ?? '', 10);
const MAX_STORED_BYTES = Number.isFinite(configuredMaxStoredBytes) && configuredMaxStoredBytes >= 1024
  ? configuredMaxStoredBytes
  : 100 * 1024 * 1024;
const MAX_BODY_BYTES = 8 * 1024 * 1024;
const DEFAULT_DOWNLOAD_TTL_MINUTES = getDefaultDownloadTtlMinutes();
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_PER_IP = 60;

const generatedFiles = new Map();

// __kktStoreHardened: safe fileId validation, idempotent hydration & diagnostics
function isSafeFileId(fileId) {
  return typeof fileId === 'string' && /^[A-Za-z0-9_-]{6,128}$/.test(fileId);
}

function recomputeStoredBytes() {
  let total = 0;
  for (const entry of generatedFiles.values()) {
    if (entry && Buffer.isBuffer(entry.buffer)) total += entry.buffer.length;
    else if (entry && typeof entry.sizeBytes === 'number') total += entry.sizeBytes;
  }
  storedBytes = total;
  return storedBytes;
}

function getStoreDiagnostics(now = Date.now()) {
  let activeFiles = 0;
  let expiredInMemory = 0;
  for (const entry of generatedFiles.values()) {
    if (!entry?.expiresAt || entry.expiresAt <= now) expiredInMemory += 1;
    else activeFiles += 1;
  }
  return {
    storeDirEnabled: Boolean(STORE_DIR),
    storeDir: STORE_DIR || null,
    activeFiles,
    expiredInMemory,
    storedBytes,
    storedDecks: typeof storedDecks !== 'undefined' ? storedDecks.size : 0,
    storedWordDocuments: typeof storedWordDocuments !== 'undefined' ? storedWordDocuments.size : 0
  };
}

// __kktDiskStore: optional restart-safe persistence via KAAKITHAM_STORE_DIR
const STORE_DIR = process.env.KAAKITHAM_STORE_DIR ? path.resolve(process.env.KAAKITHAM_STORE_DIR) : '';
const DECKS_STORE_DIR = STORE_DIR ? path.join(STORE_DIR, 'decks') : '';
const DOCS_STORE_DIR = STORE_DIR ? path.join(STORE_DIR, 'documents') : '';
if (STORE_DIR) {
  fs.mkdirSync(STORE_DIR, { recursive: true });
  fs.mkdirSync(DECKS_STORE_DIR, { recursive: true });
  fs.mkdirSync(DOCS_STORE_DIR, { recursive: true });
}

function writeAtomicFile(targetPath, data) {
  const tmpPath = `${targetPath}.tmp`;
  try {
    fs.writeFileSync(tmpPath, data);
    fs.renameSync(tmpPath, targetPath);
  } catch (err) {
    try { fs.rmSync(tmpPath, { force: true }); } catch {}
    throw err;
  }
}

function persistDownloadToDisk(entry, buffer) {
  if (!STORE_DIR || !isSafeFileId(entry?.fileId)) return;
  const binPath = path.join(STORE_DIR, `${entry.fileId}.bin`);
  const metaPath = path.join(STORE_DIR, `${entry.fileId}.json`);
  writeAtomicFile(binPath, buffer);
  writeAtomicFile(metaPath, JSON.stringify({
    fileId: entry.fileId,
    fileName: entry.fileName,
    contentType: entry.contentType,
    expiresAt: entry.expiresAt,
    ttlMinutes: entry.ttlMinutes,
    ttlHours: entry.ttlHours,
    deckId: entry.deckId ?? null,
    documentId: entry.documentId ?? null,
    summary: entry.summary ?? null,
    sizeBytes: buffer.length
  }));
}

function persistEntityToDisk(dir, id, payload) {
  if (!dir || !isSafeFileId(id)) return;
  writeAtomicFile(path.join(dir, `${id}.json`), JSON.stringify(payload));
}

function removeEntityFromDisk(dir, id) {
  if (!dir || !isSafeFileId(id)) return;
  fs.rmSync(path.join(dir, `${id}.json`), { force: true });
}

function hydrateEntitiesFromDisk(dir, targetMap, idField, now = Date.now()) {
  if (!dir || !fs.existsSync(dir)) return;
  for (const name of fs.readdirSync(dir)) {
    if (!name.endsWith('.json')) continue;
    const id = name.slice(0, -5);
    if (!isSafeFileId(id)) continue;
    const filePath = path.join(dir, name);
    try {
      const entity = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (!entity || entity[idField] !== id || !Number.isFinite(entity.expiresAt) || entity.expiresAt <= now) {
        fs.rmSync(filePath, { force: true });
        continue;
      }
      if (!targetMap.has(id)) {
        targetMap.set(id, entity);
      }
    } catch {}
  }
}

function persistDeckToDisk(deck) {
  persistEntityToDisk(DECKS_STORE_DIR, deck?.deckId, deck);
}

function persistWordDocumentToDisk(doc) {
  persistEntityToDisk(DOCS_STORE_DIR, doc?.documentId, doc);
}

function hydrateDownloadsFromDisk(now = Date.now()) {
  if (!STORE_DIR || !fs.existsSync(STORE_DIR)) return;
  for (const name of fs.readdirSync(STORE_DIR)) {
    if (!name.endsWith('.json')) continue;
    const fileId = name.slice(0, -5);
    if (!isSafeFileId(fileId)) continue;
    const metaPath = path.join(STORE_DIR, name);
    const binPath = path.join(STORE_DIR, `${fileId}.bin`);
    try {
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      if (!Number.isFinite(meta.expiresAt) || meta.expiresAt <= now || !fs.existsSync(binPath)) {
        fs.rmSync(metaPath, { force: true });
        fs.rmSync(binPath, { force: true });
        continue;
      }
      if (!generatedFiles.has(fileId)) {
        const buffer = fs.readFileSync(binPath);
        generatedFiles.set(fileId, { ...meta, buffer });
        storedBytes += buffer.length;
      }
    } catch {}
  }
}

function removeDownloadFromDisk(fileId) {
  if (!STORE_DIR || !isSafeFileId(fileId)) return;
  fs.rmSync(path.join(STORE_DIR, `${fileId}.bin`), { force: true });
  fs.rmSync(path.join(STORE_DIR, `${fileId}.json`), { force: true });
}

const storedDecks = new Map();
const storedWordDocuments = new Map();
const requestCounts = new Map();
let storedBytes = 0;

const baseUrl = new URL(PUBLIC_BASE_URL);
const allowedHosts = new Set(
  (process.env.ALLOWED_HOSTS ?? [baseUrl.hostname, process.env.RENDER_EXTERNAL_HOSTNAME].filter(Boolean).join(','))
    .split(',')
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean)
);

function resolveTtlMs(ttlMinutes, ttlHours) {
  return resolveDownloadTtl({ ttlMinutes, ttlHours, defaultTtlMinutes: DEFAULT_DOWNLOAD_TTL_MINUTES });
}

function createDownloadUrl(fileId) {
  return `${PUBLIC_BASE_URL}/download/${encodeURIComponent(fileId)}`;
}

function cleanExpiredFiles(now = Date.now()) {
  for (const [id, file] of generatedFiles) {
    if (!Number.isFinite(file.expiresAt) || file.expiresAt <= now) {
      storedBytes -= file.buffer?.length || 0;
      generatedFiles.delete(id);
      removeDownloadFromDisk(id);
    }
  }
  for (const [deckId, deck] of storedDecks) {
    if (!Number.isFinite(deck.expiresAt) || deck.expiresAt <= now) {
      storedDecks.delete(deckId);
      removeEntityFromDisk(DECKS_STORE_DIR, deckId);
    }
  }
  for (const [documentId, document] of storedWordDocuments) {
    if (!Number.isFinite(document.expiresAt) || document.expiresAt <= now) {
      storedWordDocuments.delete(documentId);
      removeEntityFromDisk(DOCS_STORE_DIR, documentId);
    }
  }
  recomputeStoredBytes();
}

function touchGeneratedFile(fileId) {
  const entry = generatedFiles.get(fileId);
  if (!entry) return null;
  generatedFiles.delete(fileId);
  generatedFiles.set(fileId, entry);
  return entry;
}

function evictOldestGeneratedFile() {
  const oldestId = generatedFiles.keys().next().value;
  if (!oldestId) return false;
  const oldest = generatedFiles.get(oldestId);
  generatedFiles.delete(oldestId);
  storedBytes -= oldest?.buffer?.length || 0;
  removeDownloadFromDisk(oldestId);
  if (oldest?.deckId && storedDecks.has(oldest.deckId)) {
    const deck = storedDecks.get(oldest.deckId);
    if (deck.fileId === oldestId) {
      deck.fileId = null;
      persistDeckToDisk(deck);
    }
  }
  if (oldest?.documentId && storedWordDocuments.has(oldest.documentId)) {
    const doc = storedWordDocuments.get(oldest.documentId);
    if (doc.fileId === oldestId) {
      doc.fileId = null;
      persistWordDocumentToDisk(doc);
    }
  }
  return true;
}

function cleanExpiredRateEntries(now = Date.now()) {
  for (const [ip, entry] of requestCounts) {
    if (entry.resetAt <= now) requestCounts.delete(ip);
  }
}

function requestIp(req) {
  return req.socket.remoteAddress ?? 'unknown';
}

function isRateLimited(ip) {
  const now = Date.now();
  cleanExpiredRateEntries(now);
  const current = requestCounts.get(ip);
  if (!current || current.resetAt <= now) {
    requestCounts.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return false;
  }
  current.count += 1;
  return current.count > RATE_LIMIT_PER_IP;
}

function requestHost(req) {
  try {
    return new URL(`http://${req.headers.host ?? ''}`).hostname.toLowerCase();
  } catch {
    return '';
  }
}

function isAllowedRequest(req, pathname = '/') {
  const host = requestHost(req);
  if (!host || !allowedHosts.has(host)) return false;

  const origin = req.headers.origin;
  if (!origin) return true;
  if (pathname === '/api/qr-share' || pathname.startsWith('/download/') || pathname === '/health') {
    return isTrustedCorsOrigin(origin, allowedHosts);
  }
  try {
    return allowedHosts.has(new URL(origin).hostname.toLowerCase());
  } catch {
    return false;
  }
}

function hasValidToken(req) {
  if (!MCP_ACCESS_TOKEN) return true;
  const authorization = req.headers.authorization ?? '';
  const supplied = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  const expectedBuffer = Buffer.from(MCP_ACCESS_TOKEN);
  const suppliedBuffer = Buffer.from(supplied);
  return suppliedBuffer.length === expectedBuffer.length && timingSafeEqual(suppliedBuffer, expectedBuffer);
}

function safeFileName(name, extension) {
  const base = String(name ?? '')
    .normalize('NFKC')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80) || 'kaakitham-document';
  return `${base}.${extension}`;
}

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, idx);
  return `${val >= 10 || idx === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
}

function storeFile({ buffer, fileName, contentType, ttlMinutes, ttlHours, deckId = null, documentId = null, summary = null }) {
  cleanExpiredFiles();
  if (buffer.length > MAX_FILE_BYTES) {
    throw new Error('The generated file exceeds the 20 MB download limit.');
  }
  if (buffer.length > MAX_STORED_BYTES) {
    throw new Error('The generated file exceeds the configured temporary storage capacity.');
  }
  while (storedBytes + buffer.length > MAX_STORED_BYTES && generatedFiles.size > 0) {
    if (!evictOldestGeneratedFile()) break;
  }
  recomputeStoredBytes();
  if (storedBytes + buffer.length > MAX_STORED_BYTES) {
    throw new Error('Temporary download storage is full. Try again in a few minutes.');
  }

  const fileId = randomBytes(24).toString('base64url');
  const { effectiveMinutes, effectiveHours, ttlMs } = resolveTtlMs(ttlMinutes, ttlHours);
  const expiresAt = Date.now() + ttlMs;
  const entry = {
    fileId,
    deckId,
    documentId,
    buffer,
    fileName,
    contentType,
    expiresAt,
    ttlMinutes: effectiveMinutes,
    ttlHours: effectiveHours,
    summary
  };
  generatedFiles.set(fileId, entry);
  storedBytes += buffer.length;
  persistDownloadToDisk(entry, buffer);
  return {
    fileId,
    url: createDownloadUrl(fileId),
    expiresAt,
    ttlMinutes: effectiveMinutes,
    ttlHours: effectiveHours,
    sizeBytes: buffer.length
  };
}

function errorResult(error) {
  return {
    content: [{ type: 'text', text: error instanceof Error ? error.message : 'Document generation failed.' }],
    isError: true
  };
}

function normalizeColumnItems(val) {
  if (Array.isArray(val)) return val.map((item) => String(item).trim()).filter(Boolean);
  if (typeof val === 'string') return parseSlideContent(val);
  return undefined;
}

function normalizeSlideInput(slide) {
  const hasExplicitBullets = Array.isArray(slide.bullets);
  const hasContent = slide.content !== undefined;
  const bullets = hasExplicitBullets
    ? slide.bullets.map((b) => String(b).trim()).filter(Boolean)
    : hasContent
      ? parseSlideContent(slide.content)
      : undefined;
  const leftColumn = normalizeColumnItems(slide.leftColumn ?? slide.leftContent);
  const rightColumn = normalizeColumnItems(slide.rightColumn ?? slide.rightContent);
  return {
    ...slide,
    ...(hasContent ? { content: slide.content } : bullets ? { content: bullets.map((b) => `- ${b}`).join('\n') } : {}),
    ...(bullets !== undefined ? { bullets } : {}),
    ...(leftColumn ? { leftColumn, leftContent: leftColumn } : {}),
    ...(rightColumn ? { rightColumn, rightContent: rightColumn } : {})
  };
}

function formatSummaryText({
  heading,
  title,
  fileId,
  deckId,
  documentId,
  countLabel,
  countValue,
  theme,
  sizeBytes,
  expiresAt,
  ttlMinutes,
  ttlHours,
  url,
  linkLabel,
  warnings = [],
  base64Payload = null
}) {
  const lines = [
    `${heading}: ${title}`,
    `fileId: ${fileId}`
  ];
  if (deckId) lines.push(`deckId: ${deckId}`);
  if (documentId) lines.push(`documentId: ${documentId}`);
  if (countLabel && countValue !== undefined) lines.push(`${countLabel}: ${countValue}`);
  if (theme) lines.push(`theme: ${theme}`);
  lines.push(`fileSize: ${formatBytes(sizeBytes)} (${sizeBytes} bytes)`);
  lines.push(`downloadTtlMinutes: ${ttlMinutes ?? Math.round(ttlHours * 60)}`);
  lines.push(`expiresAt: ${new Date(expiresAt).toISOString()} (${ttlMinutes ?? Math.round(ttlHours * 60)} minutes TTL)`);
  lines.push(`[${linkLabel}](${url})`);
  if (warnings.length) {
    lines.push(`warnings: ${warnings.join(' | ')}`);
  }
  if (base64Payload) {
    lines.push(`base64: ${base64Payload}`);
  }
  return lines.join('\n');
}

const themeNames = Object.keys(PRESENTATION_THEMES);
const downloadTtlFields = {
  ttlMinutes: z.number().int().min(MIN_DOWNLOAD_TTL_MINUTES).max(MAX_DOWNLOAD_TTL_MINUTES).optional()
    .describe(`Download link TTL in minutes (1-${MAX_DOWNLOAD_TTL_MINUTES}, default ${getDefaultDownloadTtlMinutes()} from DOWNLOAD_TTL_MINUTES)`),
  ttlHours: z.number().min(MIN_TTL_HOURS).max(MAX_TTL_HOURS).optional()
    .describe('Legacy download link TTL in hours (1-72); ttlMinutes takes precedence')
};

const wordSectionOperationSchema = z.object({
  heading: z.string().min(1).max(500).optional().describe('Exact heading text identifying the section (provide heading or blockIndex)'),
  blockIndex: z.number().int().min(0).max(299).optional().describe('Zero-based block index (provide heading or blockIndex)'),
  action: z.enum(['replace', 'append', 'remove', 'update', 'insert', 'delete', 'before'])
    .describe('Replace/update, append/insert, insert before, or remove/delete by heading or blockIndex'),
  content: z.string().max(180000).optional()
    .describe('Markdown content (headings, bullets, callouts, or pipe tables) for replace/update/append/insert/before; omit for remove/delete')
}).superRefine((operation, context) => {
  const hasHeading = operation.heading !== undefined;
  const hasIndex = operation.blockIndex !== undefined;
  if (hasHeading === hasIndex) {
    context.addIssue({ code: 'custom', path: ['heading'], message: 'Provide either heading or blockIndex for a Word section operation, not both.' });
  }
  const isDelete = operation.action === 'remove' || operation.action === 'delete';
  if (!isDelete && operation.content === undefined) {
    context.addIssue({ code: 'custom', path: ['content'], message: 'content is required for replace, update, append, insert, and before operations.' });
  }
  if (isDelete && operation.content !== undefined) {
    context.addIssue({ code: 'custom', path: ['content'], message: 'content must be omitted for remove and delete operations.' });
  }
});

const accentColorSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'accentColor must be a 6-digit hex color like #0D9488.')
  .optional()
  .describe('Optional 6-digit hex accent color (e.g. #0D9488) applied to accent bar, title underline, and bullets');

const themeColorsSchema = z.object({
  primary: z.string().max(20).optional(),
  background: z.string().max(20).optional(),
  surface: z.string().max(20).optional(),
  text: z.string().max(20).optional(),
  muted: z.string().max(20).optional(),
  accent: z.string().max(20).optional()
}).optional().describe('Optional hex color overrides for the selected theme');

const slideImageSchema = z.object({
  url: z.string().max(2048).optional(),
  base64: z.string().max(6_000_000).optional(),
  dataUrl: z.string().max(6_000_000).optional(),
  mimeType: z.string().max(100).optional(),
  position: z.enum(['right', 'left', 'full', 'background']).optional(),
  caption: z.string().max(400).optional()
}).optional().describe('Optional slide image from URL (SSRF-checked), base64, or dataUrl');

const slideChartSchema = z.object({
  type: z.enum(['bar', 'line', 'pie']),
  title: z.string().max(200).optional(),
  categories: z.array(z.string().max(120)).min(1).max(24),
  series: z.array(z.object({
    name: z.string().max(120),
    values: z.array(z.number()).min(1).max(24),
    color: z.string().max(20).optional()
  })).min(1).max(8)
}).optional().describe('Optional native PowerPoint/PDF chart definition');

const slideTableSchema = z.object({
  headers: z.array(z.string().max(300)).max(12).optional(),
  rows: z.array(z.array(z.string().max(600)).max(12)).min(1).max(25),
  colWidths: z.array(z.number().positive()).max(12).optional()
}).optional().describe('Optional slide table');

const slideInputSchema = z.object({
  title: z.string().min(1).max(500).describe('Slide title'),
  subtitle: z.string().max(1000).optional().describe('Optional slide subtitle (used on title slides)'),
  content: z.string().max(6000).optional().default('').describe('Slide points, one per line; prefix lines with - for bullets. Leave empty for a title-only slide.'),
  bullets: z.array(z.string().max(1000)).max(24).optional().describe('Optional explicit bullet array'),
  takeaway: z.string().max(2000).optional().describe('Primary statement for key-takeaway slides'),
  callout: z.string().max(2000).optional().describe('Primary text for callout slides'),
  calloutText: z.string().max(2000).optional().describe('Alias for callout slide primary text'),
  statement: z.string().max(2000).optional().describe('Alias for key-takeaway/callout primary text'),
  highlight: z.string().max(2000).optional().describe('Alias for key-takeaway/callout primary text'),
  summary: z.string().max(2000).optional().describe('Alias for key-takeaway/callout primary text'),
  layout: z.enum(SLIDE_LAYOUTS).optional().describe(`Slide layout (${SLIDE_LAYOUTS.join(', ')})`),
  leftContent: z.union([z.string().max(6000), z.array(z.string().max(1000)).max(24)]).optional().describe('Left column content for two-column layout'),
  rightContent: z.union([z.string().max(6000), z.array(z.string().max(1000)).max(24)]).optional().describe('Right column content for two-column layout'),
  image: slideImageSchema,
  chart: slideChartSchema,
  table: slideTableSchema,
  background: z.string().max(20).optional().describe('Per-slide hex background color override'),
  transition: z.enum(SLIDE_TRANSITIONS).optional().describe(`Slide transition (${SLIDE_TRANSITIONS.join(', ')})`),
  animation: z.enum(SLIDE_ANIMATIONS).optional().describe(`Slide entrance animation (${SLIDE_ANIMATIONS.join(', ')})`),
  notes: z.string().max(12000).optional().describe('Optional speaker notes for this slide')
});

const operationSlideSchema = slideInputSchema.partial().describe('Slide object (title required for insert; partial fields allowed for update)');

const powerpointSlideOperationFields = {
  slideNumber: z.number().int().min(0).max(60).optional().describe('1-based slide number; 0 is allowed only for insert_after/insert to prepend'),
  slideIndex: z.number().int().min(0).max(59).optional().describe('Zero-based index for update, replace, delete, reorder, or update_notes'),
  position: z.number().int().min(0).max(60).optional().describe('Zero-based target index for insert_at, insert, or reorder (0 prepends; slideCount appends)'),
  toSlideNumber: z.number().int().min(1).max(60).optional().describe('Target 1-based slide number when action is reorder'),
  toIndex: z.number().int().min(0).max(59).optional().describe('Target 0-based index when action is reorder'),
  order: z.array(z.number().int().min(1).max(60)).min(1).max(60).optional().describe('Full 1-based permutation of slide numbers when action is reorder (e.g. [2, 1, 3])'),
  action: z.enum(['replace', 'insert_after', 'insert_at', 'delete', 'update_notes', 'update', 'insert', 'reorder']).optional().default('replace'),
  slide: operationSlideSchema.optional().describe('Full slide object (required for insert; partial or full slide allowed for update/replace)'),
  title: z.string().min(1).max(500).optional().describe('Updated slide title for action=update'),
  content: z.string().max(6000).optional().describe('Updated slide content for action=update'),
  bullets: z.array(z.string().max(1000)).max(24).optional().describe('Updated bullet list for action=update'),
  layout: z.enum(SLIDE_LAYOUTS).optional().describe('Updated slide layout for action=update'),
  background: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional().describe('Updated hex background for action=update'),
  transition: z.enum(SLIDE_TRANSITIONS).optional().describe('Updated slide transition for action=update'),
  animation: z.enum(SLIDE_ANIMATIONS).optional().describe(`Updated slide entrance animation (${SLIDE_ANIMATIONS.join(', ')}) for action=update`),
  notes: z.string().max(12000).optional().describe('Speaker notes for update_notes or update; an empty string clears notes')
};

function validateSlideOperation(input, context) {
  const targetCount = Number(input.slideNumber !== undefined) + Number(input.slideIndex !== undefined);
  if (input.action === 'reorder') {
    const hasOrder = Array.isArray(input.order) && input.order.length > 0;
    const hasMoveTarget = input.toSlideNumber !== undefined || input.toIndex !== undefined || input.position !== undefined;
    if (!hasOrder && (targetCount !== 1 || !hasMoveTarget)) {
      context.addIssue({ code: 'custom', path: ['action'], message: 'For reorder, provide either order:[...] or slideNumber/slideIndex plus toSlideNumber/toIndex/position.' });
    }
    return;
  }

  if (input.action === 'insert_after') {
    if (input.slideNumber === undefined) context.addIssue({ code: 'custom', path: ['slideNumber'], message: 'slideNumber is required for insert_after.' });
    if (input.slideIndex !== undefined || input.position !== undefined) context.addIssue({ code: 'custom', path: ['position'], message: 'Use only slideNumber for insert_after.' });
  } else if (input.action === 'insert_at') {
    if (input.position === undefined) context.addIssue({ code: 'custom', path: ['position'], message: 'position is required for insert_at.' });
    if (targetCount) context.addIssue({ code: 'custom', path: ['slideNumber'], message: 'Do not provide a slide target when using insert_at.' });
  } else if (input.action === 'insert') {
    if (input.position !== undefined && targetCount > 0) {
      context.addIssue({ code: 'custom', path: ['position'], message: 'Provide position or slideNumber for insert, not both.' });
    } else if (input.position === undefined && input.slideNumber === undefined) {
      context.addIssue({ code: 'custom', path: ['slideNumber'], message: 'Provide slideNumber or position for insert.' });
    } else if (input.slideIndex !== undefined) {
      context.addIssue({ code: 'custom', path: ['slideIndex'], message: 'Use slideNumber or position for insert.' });
    }
  } else if (targetCount !== 1 || input.position !== undefined) {
    context.addIssue({ code: 'custom', path: ['slideNumber'], message: 'Provide exactly one of slideNumber or slideIndex for this action.' });
  }

  const isInsert = input.action === 'insert_after' || input.action === 'insert_at' || input.action === 'insert';
  const isUpdate = input.action === 'replace' || input.action === 'update';
  if (isInsert && (!input.slide || !input.slide.title)) context.addIssue({ code: 'custom', path: ['slide'], message: 'slide with a title is required for insert actions.' });
  if (isUpdate) {
    const hasPartial = input.title !== undefined || input.slideTitle !== undefined || input.content !== undefined || input.bullets !== undefined || input.notes !== undefined || input.layout !== undefined || input.background !== undefined || input.transition !== undefined || input.animation !== undefined;
    if (!input.slide && !hasPartial) {
      context.addIssue({ code: 'custom', path: ['slide'], message: 'Provide slide or at least one field (title, content, notes, layout) to update.' });
    }
  }
  if (!isInsert && !isUpdate && input.slide) context.addIssue({ code: 'custom', path: ['slide'], message: 'slide is only used for replace, update, and insert actions.' });
  if (input.action === 'update_notes' && input.notes === undefined) context.addIssue({ code: 'custom', path: ['notes'], message: 'notes is required for update_notes; use an empty string to clear them.' });
  if (input.action !== 'update_notes' && !isUpdate && input.notes !== undefined) context.addIssue({ code: 'custom', path: ['notes'], message: 'notes is only used with update_notes or update.' });
}

const powerpointSlideOperationSchema = z.object(powerpointSlideOperationFields).superRefine(validateSlideOperation);

function createMcpServer() {
  const server = new McpServer({
    name: 'kaakitham-documents',
    version: '2.0.0',
    instructions: 'Package AI-generated Word, PowerPoint, and presentation PDF content as downloadable files. Supports full generation, targeted Word section and PowerPoint slide revisions, link regeneration, themes, layouts, charts, tables, images, and Tamil/Hindi Unicode scripts. Download links default to 60 minutes unless DOWNLOAD_TTL_MINUTES is configured.'
  });

  server.registerTool(
    'create_or_revise_word_document',
    {
      description: 'Create a full Word document or revise one by documentId using sectionOperations (append, insert, replace/update, delete/remove by heading or blockIndex). Avoids duplicating title when content starts with a matching "# Title". Supports Markdown headings (#-###), bullets, callouts (> [!NOTE] / :::callout), pipe tables, and English/Tamil/Hindi scripts. Returns DOCX link, documentId, downloadTtlMinutes, and expiresAt.',
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
      inputSchema: z.object({
        title: z.string().min(1).max(180).optional().describe('Document title; required for creation and optional when revising by documentId'),
        content: z.string().min(1).max(180000).optional().describe('Document body in Markdown (headings #-###, - bullets, > [!NOTE] or :::callout blocks, | pipe | tables). Do not repeat title as a leading # Title. Omit when applying sectionOperations.'),
        documentId: z.string().min(1).max(120).optional().describe('ID returned when the document was created; required for targeted section revisions'),
        sectionOperations: z.array(wordSectionOperationSchema).min(1).max(30).optional()
          .describe('Ordered targeted operations (append, insert, replace/update, delete/remove) by unique heading or 0-based blockIndex.'),
        headerText: z.string().max(300).optional().describe('Optional page header text'),
        footerText: z.string().max(300).optional().describe('Optional page footer text'),
        includePageNumbers: z.boolean().optional().describe('Set true to render "Page X of Y" in the document footer'),
        includeToc: z.boolean().optional().describe('Set true to insert an automatic Table of Contents from H1-H3 headings'),
        pageSize: z.enum(['A4', 'Letter', 'Legal', 'A5']).optional().describe('Document page size (default A4)'),
        orientation: z.enum(['portrait', 'landscape']).optional().describe('Page orientation (default portrait)'),
        stylePreset: z.enum(['clean-report', 'classic-letter', 'academic-ieee', 'executive-memo']).optional().describe('Document style preset (default clean-report; classic-letter & academic-ieee use Times New Roman)'),
        fontFamily: z.string().min(1).max(80).optional().describe('Optional default font / letter type (e.g. "Times New Roman", "Calibri", "Arial", "Georgia", "Garamond", "Book Antiqua", "Cambria")'),
        fontSizePt: z.number().min(8).max(36).optional().describe('Optional body font size in points (8-36pt, e.g. 12)'),
        margins: z.enum(['normal', 'narrow', 'wide']).optional().describe('Page margin preset (default normal)'),
        lineSpacing: z.number().min(1).max(3).optional().describe('Optional paragraph line spacing multiplier (e.g. 1.0, 1.15, 1.5, 2.0)'),
        letterSpacingPt: z.number().min(-2).max(10).optional().describe('Optional character / letter spacing in points (negative condenses, positive expands)'),
        ...downloadTtlFields,
        returnBase64: z.boolean().optional().describe('Set true to include base64-encoded DOCX payload in the response')
      }).superRefine((input, context) => {
        if (!input.documentId && !input.content) {
          context.addIssue({ code: 'custom', path: ['content'], message: 'content is required when creating a document.' });
        }
        if (input.documentId && input.content && input.sectionOperations?.length) {
          context.addIssue({ code: 'custom', path: ['content'], message: 'Use either full content replacement or sectionOperations when revising a stored document, not both.' });
        }
        if (input.documentId && !input.content && !input.sectionOperations?.length) {
          context.addIssue({ code: 'custom', path: ['sectionOperations'], message: 'Provide sectionOperations or full content when revising a stored document.' });
        }
        if (!input.documentId && !input.title) {
          context.addIssue({ code: 'custom', path: ['title'], message: 'title is required when creating a document.' });
        }
        if (input.ttlMinutes !== undefined && input.ttlHours !== undefined) {
          context.addIssue({ code: 'custom', path: ['ttlHours'], message: 'Specify ttlMinutes or legacy ttlHours, not both.' });
        }
      })
    },
    async ({
      title,
      content,
      documentId,
      sectionOperations,
      headerText,
      footerText,
      includePageNumbers,
      includeToc,
      pageSize,
      orientation,
      stylePreset,
      fontFamily,
      fontSizePt,
      margins,
      lineSpacing,
      letterSpacingPt,
      ttlMinutes,
      ttlHours,
      returnBase64
    }) => {
      try {
        cleanExpiredFiles();
        const existingDocument = documentId ? storedWordDocuments.get(documentId) : null;
        if (documentId && !existingDocument) {
          throw new Error(`Word document "${documentId}" was not found or has expired.`);
        }

        const nextTitle = title ?? existingDocument?.title;
        const nextOptions = {
          headerText: headerText !== undefined ? headerText : (existingDocument?.options?.headerText ?? ''),
          footerText: footerText !== undefined ? footerText : (existingDocument?.options?.footerText ?? ''),
          includePageNumbers: includePageNumbers !== undefined ? includePageNumbers : (existingDocument?.options?.includePageNumbers ?? false),
          includeToc: includeToc !== undefined ? includeToc : (existingDocument?.options?.includeToc ?? false),
          pageSize: pageSize ?? existingDocument?.options?.pageSize ?? 'A4',
          orientation: orientation ?? existingDocument?.options?.orientation ?? 'portrait',
          stylePreset: stylePreset ?? existingDocument?.options?.stylePreset ?? 'clean-report',
          fontFamily: fontFamily !== undefined ? fontFamily : (existingDocument?.options?.fontFamily ?? undefined),
          fontSizePt: fontSizePt !== undefined ? fontSizePt : (existingDocument?.options?.fontSizePt ?? undefined),
          margins: margins ?? existingDocument?.options?.margins ?? 'normal',
          lineSpacing: lineSpacing !== undefined ? lineSpacing : (existingDocument?.options?.lineSpacing ?? undefined),
          letterSpacingPt: letterSpacingPt !== undefined ? letterSpacingPt : (existingDocument?.options?.letterSpacingPt ?? undefined)
        };
        const blocks = content !== undefined
          ? parseWordMarkdown(content)
          : [...existingDocument.blocks];
        const revisedBlocks = sectionOperations?.length
          ? applyWordSectionOperations(blocks, sectionOperations)
          : blocks;
        const resolvedDocumentId = documentId ?? randomBytes(16).toString('base64url');
        const { buffer, warnings, blockCount } = await buildWordDocumentDetailed({
          title: nextTitle,
          blocks: revisedBlocks,
          ...nextOptions
        });
        const stored = storeFile({
          buffer,
          fileName: safeFileName(nextTitle, 'docx'),
          contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          ttlMinutes,
          ttlHours,
          documentId: resolvedDocumentId,
          summary: { title: nextTitle, blockCount }
        });
        const docEntry = {
          documentId: resolvedDocumentId,
          title: nextTitle,
          blocks: revisedBlocks,
          options: nextOptions,
          fileId: stored.fileId,
          updatedAt: Date.now(),
          expiresAt: stored.expiresAt
        };
        storedWordDocuments.set(resolvedDocumentId, docEntry);
        persistWordDocumentToDisk(docEntry);
        return {
          content: [{
            type: 'text',
            text: formatSummaryText({
              heading: documentId ? 'Word document updated' : 'Word document ready',
              title: nextTitle,
              fileId: stored.fileId,
              documentId: resolvedDocumentId,
              countLabel: 'blockCount',
              countValue: blockCount,
              sizeBytes: stored.sizeBytes,
              expiresAt: stored.expiresAt,
              ttlMinutes: stored.ttlMinutes,
              ttlHours: stored.ttlHours,
              url: stored.url,
              linkLabel: 'Download the DOCX',
              warnings,
              base64Payload: returnBase64 ? buffer.toString('base64') : null
            })
          }]
        };
      } catch (error) {
        return errorResult(error);
      }
    }
  );

  server.registerTool(
    'create_or_revise_powerpoint',
    {
      description: `Create a new PowerPoint deck or revise an existing deck by deckId (using full slides or targeted slideOperations: update, insert, delete, reorder, update_notes). Supports themes (${themeNames.join(', ')}; default kaakitham-indigo), accentColor (#RRGGBB), custom themeColors, layouts (${SLIDE_LAYOUTS.join(', ')}), two-column content, images, charts, tables, transitions, animations (${SLIDE_ANIMATIONS.join(', ')}), and Tamil/Hindi scripts. Returns PPTX link, deckId, downloadTtlMinutes, and expiresAt.`,
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
      inputSchema: z.object({
        deckId: z.string().min(1).max(120).optional().describe('Existing presentation deckId for full replacement or targeted slideOperations'),
        title: z.string().min(1).max(180).optional().describe('Presentation title (required when creating without deckId)'),
        theme: z.enum(themeNames).optional().describe(`Presentation theme (default "kaakitham-indigo"): ${themeNames.join(', ')}`),
        accentColor: accentColorSchema,
        themeColors: themeColorsSchema,
        footerText: z.string().max(300).optional().describe('Optional slide master footer text shown across slides'),
        showSlideNumbers: z.boolean().optional().describe('Show slide numbers (default true)'),
        slides: z.array(slideInputSchema).min(1).max(60).optional().describe('Slides in display order (required when creating without deckId; omit when using slideOperations)'),
        slideOperations: z.array(powerpointSlideOperationSchema).min(1).max(30).optional()
          .describe('Targeted per-slide revisions (update, insert, delete, reorder, update_notes) when revising by deckId'),
        slideEdits: z.array(powerpointSlideOperationSchema).min(1).max(30).optional()
          .describe('Alias for slideOperations'),
        ...downloadTtlFields,
        returnBase64: z.boolean().optional().describe('Set true to include base64-encoded PPTX payload in the response')
      }).superRefine((input, context) => {
        const ops = input.slideOperations ?? input.slideEdits;
        if (input.slideOperations?.length && input.slideEdits?.length) {
          context.addIssue({ code: 'custom', path: ['slideEdits'], message: 'Specify slideOperations or slideEdits, not both.' });
        }
        if (!input.deckId) {
          if (!input.title) context.addIssue({ code: 'custom', path: ['title'], message: 'title is required when creating a presentation.' });
          if (!input.slides?.length) context.addIssue({ code: 'custom', path: ['slides'], message: 'slides is required when creating a presentation without deckId.' });
          if (ops?.length) context.addIssue({ code: 'custom', path: ['slideOperations'], message: 'deckId is required when using slideOperations.' });
        } else {
          if (input.slides?.length && ops?.length) {
            context.addIssue({ code: 'custom', path: ['slides'], message: 'Use either full slides replacement or slideOperations when revising by deckId, not both.' });
          }
          if (!input.slides?.length && !ops?.length) {
            context.addIssue({ code: 'custom', path: ['slideOperations'], message: 'Provide slides or slideOperations when revising by deckId.' });
          }
        }
        if (input.ttlMinutes !== undefined && input.ttlHours !== undefined) {
          context.addIssue({ code: 'custom', path: ['ttlHours'], message: 'Specify ttlMinutes or legacy ttlHours, not both.' });
        }
      })
    },
    async ({ deckId, title, theme, accentColor, themeColors, footerText, showSlideNumbers, slides: inputSlides, slideOperations, slideEdits, ttlMinutes, ttlHours, returnBase64 }) => {
      try {
        cleanExpiredFiles();
        const existingDeck = deckId ? storedDecks.get(deckId) : null;
        if (deckId && !existingDeck) {
          throw new Error(`Presentation "${deckId}" was not found or has expired.`);
        }

        const nextTitle = title ?? existingDeck?.title;
        const resolvedThemeName = theme ?? existingDeck?.theme ?? 'kaakitham-indigo';
        const nextThemeColors = themeColors ?? existingDeck?.themeColors;
        const nextAccentColor = accentColor ?? existingDeck?.accentColor;
        const nextFooterText = footerText !== undefined ? footerText : (existingDeck?.footerText ?? '');
        const nextShowSlideNumbers = showSlideNumbers !== undefined ? showSlideNumbers : (existingDeck?.showSlideNumbers ?? true);
        const ops = slideOperations ?? slideEdits;

        let nextSlides;
        if (inputSlides?.length) {
          nextSlides = inputSlides.map(normalizeSlideInput);
        } else {
          nextSlides = [...existingDeck.slides];
          for (const op of ops) {
            nextSlides = applyPowerPointSlideOperation(nextSlides, {
              ...op,
              slide: op.slide ? normalizeSlideInput(op.slide) : undefined
            });
          }
        }

        const { buffer, warnings, slideCount } = await buildPowerPointDetailed({
          title: nextTitle,
          theme: resolvedThemeName,
          themeColors: nextThemeColors,
          accentColor: nextAccentColor,
          footerText: nextFooterText,
          showSlideNumbers: nextShowSlideNumbers,
          slides: nextSlides
        });
        const resolvedDeckId = deckId ?? randomBytes(16).toString('base64url');
        const stored = storeFile({
          buffer,
          fileName: safeFileName(nextTitle, 'pptx'),
          contentType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          ttlMinutes,
          ttlHours,
          deckId: resolvedDeckId,
          summary: { title: nextTitle, slideCount, theme: resolvedThemeName }
        });
        const deckEntry = {
          deckId: resolvedDeckId,
          title: nextTitle,
          theme: resolvedThemeName,
          themeColors: nextThemeColors,
          accentColor: nextAccentColor,
          footerText: nextFooterText,
          showSlideNumbers: nextShowSlideNumbers,
          slides: nextSlides,
          fileId: stored.fileId,
          updatedAt: Date.now(),
          expiresAt: stored.expiresAt
        };
        storedDecks.set(resolvedDeckId, deckEntry);
        persistDeckToDisk(deckEntry);
        return {
          content: [{
            type: 'text',
            text: formatSummaryText({
              heading: deckId ? 'PowerPoint updated' : 'PowerPoint ready',
              title: nextTitle,
              fileId: stored.fileId,
              deckId: resolvedDeckId,
              countLabel: 'slideCount',
              countValue: slideCount,
              theme: resolvedThemeName,
              sizeBytes: stored.sizeBytes,
              expiresAt: stored.expiresAt,
              ttlMinutes: stored.ttlMinutes,
              ttlHours: stored.ttlHours,
              url: stored.url,
              linkLabel: deckId ? 'Download updated PPTX' : 'Download the PPTX',
              warnings,
              base64Payload: returnBase64 ? buffer.toString('base64') : null
            })
          }]
        };
      } catch (error) {
        return errorResult(error);
      }
    }
  );

  server.registerTool(
    'read_word_document',
    {
      description: 'Read a previously created or revised Word document by documentId into indexed structured blocks (headings, paragraphs, bullets, callouts, tables) so you can review its structure before making targeted sectionOperations.',
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
      inputSchema: z.object({
        documentId: z.string().min(1).max(120).describe('Stored Word documentId')
      })
    },
    async ({ documentId }) => {
      try {
        cleanExpiredFiles();
        const doc = storedWordDocuments.get(documentId);
        if (!doc) {
          throw new Error(`Word document "${documentId}" was not found or has expired.`);
        }
        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              documentId: doc.documentId,
              title: doc.title,
              blockCount: doc.blocks.length,
              ...(doc.options || {}),
              fileId: doc.fileId,
              updatedAt: new Date(doc.updatedAt).toISOString(),
              expiresAt: new Date(doc.expiresAt).toISOString(),
              blocks: doc.blocks.map((block, blockIndex) => ({ blockIndex, ...block }))
            }, null, 2)
          }]
        };
      } catch (error) {
        return errorResult(error);
      }
    }
  );

  server.registerTool(
    'read_presentation',
    {
      description: 'Read a previously created deck by deckId or parse an uploaded pptxBase64 file into structured JSON slides so individual slides can be inspected and edited.',
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
      inputSchema: z.object({
        deckId: z.string().min(1).max(120).optional().describe('Stored presentation deckId'),
        pptxBase64: z.string().min(1).max(7_500_000).optional().describe('Optional base64-encoded .pptx file to parse and store for editing')
      })
    },
    async ({ deckId, pptxBase64 }) => {
      try {
        cleanExpiredFiles();
        if (deckId) {
          const deck = storedDecks.get(deckId);
          if (!deck) {
            throw new Error(`Presentation "${deckId}" was not found or has expired.`);
          }
          return {
            content: [{
              type: 'text',
              text: JSON.stringify({
                deckId: deck.deckId,
                title: deck.title,
                theme: deck.theme,
                themeColors: deck.themeColors ?? null,
                accentColor: deck.accentColor ?? null,
                footerText: deck.footerText ?? '',
                showSlideNumbers: deck.showSlideNumbers !== false,
                slideCount: deck.slides.length,
                updatedAt: new Date(deck.updatedAt).toISOString(),
                expiresAt: new Date(deck.expiresAt).toISOString(),
                slides: deck.slides.map((s, idx) => ({ slideNumber: idx + 1, ...s }))
              }, null, 2)
            }]
          };
        }

        if (pptxBase64) {
          const cleanB64 = pptxBase64.replace(/^data:[^;]+;base64,/i, '').trim();
          const buffer = Buffer.from(cleanB64, 'base64');
          if (!buffer.length) throw new Error('Invalid or empty pptxBase64 payload.');
          const parsed = await parsePptxBuffer(buffer);
          const normalizedSlides = (parsed.slides ?? []).map((s) => normalizeSlideInput({
            title: s.title || `Slide ${s.slideNumber ?? 1}`,
            bullets: s.bullets ?? [],
            ...(s.table ? { table: s.table } : {}),
            ...(s.layout ? { layout: s.layout } : {}),
            ...(s.transition ? { transition: s.transition } : {}),
            ...(s.animation ? { animation: s.animation } : {}),
            notes: s.notes
          }));
          if (!normalizedSlides.length) {
            throw new Error('No slides were found inside the uploaded PPTX.');
          }
          const newDeckId = randomBytes(16).toString('base64url');
          const { ttlMs } = resolveTtlMs();
          const now = Date.now();
          const deckObj = {
            deckId: newDeckId,
            title: parsed.title || 'Imported Presentation',
            theme: 'kaakitham-indigo',
            themeColors: undefined,
            slides: normalizedSlides,
            fileId: null,
            updatedAt: now,
            expiresAt: now + ttlMs
          };
          storedDecks.set(newDeckId, deckObj);
          persistDeckToDisk(deckObj);
          return {
            content: [{
              type: 'text',
              text: JSON.stringify({
                deckId: deckObj.deckId,
                title: deckObj.title,
                theme: deckObj.theme,
                slideCount: deckObj.slides.length,
                updatedAt: new Date(deckObj.updatedAt).toISOString(),
                expiresAt: new Date(deckObj.expiresAt).toISOString(),
                slides: deckObj.slides.map((s, idx) => ({ slideNumber: idx + 1, ...s }))
              }, null, 2)
            }]
          };
        }

        throw new Error('Provide either deckId or pptxBase64.');
      } catch (error) {
        return errorResult(error);
      }
    }
  );

  server.registerTool(
    'edit_presentation_slide',
    {
      description: 'Revise one slide in a stored presentation without resending the full deck: replace/update, insert/insert_after/insert_at, delete, or update_notes. Use slideNumber for 1-based numbering or slideIndex for a 0-based index.',
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
      inputSchema: z.object({
        deckId: z.string().min(1).max(120).describe('Stored presentation deckId'),
        ...powerpointSlideOperationFields,
        slideTitle: z.string().min(1).max(500).optional().describe('Optional updated slide title (alias for title on action=update)'),
        presentationTitle: z.string().min(1).max(180).optional().describe('Optional updated presentation title'),
        theme: z.enum(themeNames).optional().describe(`Optional updated presentation theme (${themeNames.join(', ')})`),
        accentColor: accentColorSchema,
        themeColors: themeColorsSchema,
        ...downloadTtlFields,
        returnBase64: z.boolean().optional()
      }).superRefine((input, context) => {
        validateSlideOperation(input, context);
        if (input.ttlMinutes !== undefined && input.ttlHours !== undefined) {
          context.addIssue({ code: 'custom', path: ['ttlHours'], message: 'Specify ttlMinutes or legacy ttlHours, not both.' });
        }
      })
    },
    async ({ deckId, slideNumber, slideIndex, position, toSlideNumber, toIndex, order, action = 'replace', slide, title, slideTitle, presentationTitle, content, bullets, layout, background, transition, animation, notes, theme, accentColor, themeColors, ttlMinutes, ttlHours, returnBase64 }) => {
      try {
        cleanExpiredFiles();
        const deck = storedDecks.get(deckId);
        if (!deck) {
          throw new Error(`Presentation "${deckId}" was not found or has expired.`);
        }

        const normalizedSlide = slide ? normalizeSlideInput(slide) : undefined;
        const normalizedAction = String(action || 'replace').toLowerCase();
        const isSlideUpdate = normalizedAction === 'replace' || normalizedAction === 'update';
        const effectiveSlideTitle = slideTitle !== undefined
          ? slideTitle
          : (isSlideUpdate && title !== undefined && slide?.title === undefined ? title : undefined);
        const nextSlides = applyPowerPointSlideOperation(deck.slides, {
          action,
          slideNumber,
          slideIndex,
          position,
          toSlideNumber,
          toIndex,
          order,
          slide: normalizedSlide,
          title: effectiveSlideTitle,
          content,
          bullets,
          layout,
          background,
          transition,
          animation,
          notes
        });

        const nextTitle = presentationTitle !== undefined
          ? presentationTitle
          : (effectiveSlideTitle === undefined && title !== undefined ? title : deck.title);
        const nextTheme = theme ?? deck.theme;
        const nextThemeColors = themeColors ?? deck.themeColors;
        const nextAccentColor = accentColor ?? deck.accentColor;
        const { buffer, warnings, slideCount } = await buildPowerPointDetailed({
          title: nextTitle,
          theme: nextTheme,
          themeColors: nextThemeColors,
          accentColor: nextAccentColor,
          footerText: deck.footerText ?? '',
          showSlideNumbers: deck.showSlideNumbers !== false,
          slides: nextSlides
        });

        const stored = storeFile({
          buffer,
          fileName: safeFileName(nextTitle, 'pptx'),
          contentType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          ttlMinutes,
          ttlHours,
          deckId,
          summary: { title: nextTitle, slideCount, theme: nextTheme }
        });

        deck.title = nextTitle;
        deck.theme = nextTheme;
        deck.themeColors = nextThemeColors;
        deck.accentColor = nextAccentColor;
        deck.slides = nextSlides;
        deck.fileId = stored.fileId;
        deck.updatedAt = Date.now();
        deck.expiresAt = stored.expiresAt;
        persistDeckToDisk(deck);

        return {
          content: [{
            type: 'text',
            text: formatSummaryText({
              heading: `Presentation updated (${action})`,
              title: nextTitle,
              fileId: stored.fileId,
              deckId,
              countLabel: 'slideCount',
              countValue: slideCount,
              theme: nextTheme,
              sizeBytes: stored.sizeBytes,
              expiresAt: stored.expiresAt,
              ttlMinutes: stored.ttlMinutes,
              ttlHours: stored.ttlHours,
              url: stored.url,
              linkLabel: 'Download updated PPTX',
              warnings,
              base64Payload: returnBase64 ? buffer.toString('base64') : null
            })
          }]
        };
      } catch (error) {
        return errorResult(error);
      }
    }
  );

  server.registerTool(
    'regenerate_download_link',
    {
      description: 'Refresh or extend a generated file, stored presentation, or stored Word document download link. Specify ttlMinutes, or legacy ttlHours.',
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
      inputSchema: z.object({
        fileId: z.string().min(1).max(120).optional().describe('Existing download fileId'),
        deckId: z.string().min(1).max(120).optional().describe('Stored presentation deckId'),
        documentId: z.string().min(1).max(120).optional().describe('Stored Word document documentId'),
        ...downloadTtlFields
      }).superRefine((input, context) => {
        const idCount = Number(Boolean(input.fileId)) + Number(Boolean(input.deckId)) + Number(Boolean(input.documentId));
        if (idCount !== 1) context.addIssue({ code: 'custom', path: ['fileId'], message: 'Provide exactly one of fileId, deckId, or documentId.' });
        if (input.ttlMinutes !== undefined && input.ttlHours !== undefined) {
          context.addIssue({ code: 'custom', path: ['ttlHours'], message: 'Specify ttlMinutes or legacy ttlHours, not both.' });
        }
      })
    },
    async ({ fileId, deckId, documentId, ttlMinutes, ttlHours }) => {
      try {
        cleanExpiredFiles();
        const { effectiveMinutes, effectiveHours, ttlMs } = resolveTtlMs(ttlMinutes, ttlHours);

        if (fileId && generatedFiles.has(fileId)) {
          const entry = touchGeneratedFile(fileId);
          entry.expiresAt = Date.now() + ttlMs;
          if (entry.deckId && storedDecks.has(entry.deckId)) {
            const linkedDeck = storedDecks.get(entry.deckId);
            linkedDeck.expiresAt = entry.expiresAt;
            persistDeckToDisk(linkedDeck);
          }
          if (entry.documentId && storedWordDocuments.has(entry.documentId)) {
            const linkedDoc = storedWordDocuments.get(entry.documentId);
            linkedDoc.expiresAt = entry.expiresAt;
            persistWordDocumentToDisk(linkedDoc);
          }
          persistDownloadToDisk(entry, entry.buffer);
          const url = createDownloadUrl(entry.fileId);
          return {
            content: [{
              type: 'text',
              text: formatSummaryText({
                heading: 'Download link refreshed',
                title: entry.summary?.title ?? entry.fileName,
                fileId: entry.fileId,
                deckId: entry.deckId,
                documentId: entry.documentId,
                sizeBytes: entry.buffer.length,
                expiresAt: entry.expiresAt,
                ttlMinutes: effectiveMinutes,
                ttlHours: effectiveHours,
                url,
                linkLabel: `Download ${entry.fileName}`
              })
            }]
          };
        }

        if (deckId && storedDecks.has(deckId)) {
          const deck = storedDecks.get(deckId);
          if (deck.fileId && generatedFiles.has(deck.fileId)) {
            const entry = touchGeneratedFile(deck.fileId);
            entry.expiresAt = Date.now() + ttlMs;
            deck.expiresAt = entry.expiresAt;
            persistDownloadToDisk(entry, entry.buffer);
            persistDeckToDisk(deck);
            const url = createDownloadUrl(entry.fileId);
            return {
              content: [{
                type: 'text',
                text: formatSummaryText({
                  heading: 'Download link refreshed',
                  title: deck.title,
                  fileId: entry.fileId,
                  deckId,
                  countLabel: 'slideCount',
                  countValue: deck.slides.length,
                  theme: deck.theme,
                  sizeBytes: entry.buffer.length,
                  expiresAt: entry.expiresAt,
                  ttlMinutes: effectiveMinutes,
                  ttlHours: effectiveHours,
                  url,
                  linkLabel: `Download ${entry.fileName}`
                })
              }]
            };
          }

          const { buffer, warnings, slideCount } = await buildPowerPointDetailed({
            title: deck.title,
            theme: deck.theme,
            themeColors: deck.themeColors,
            accentColor: deck.accentColor,
            footerText: deck.footerText ?? '',
            showSlideNumbers: deck.showSlideNumbers !== false,
            slides: deck.slides
          });
          const stored = storeFile({
            buffer,
            fileName: safeFileName(deck.title, 'pptx'),
            contentType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
            ttlMinutes,
            ttlHours,
            deckId,
            summary: { title: deck.title, slideCount, theme: deck.theme }
          });
          deck.fileId = stored.fileId;
          deck.expiresAt = stored.expiresAt;
          persistDeckToDisk(deck);
          return {
            content: [{
              type: 'text',
              text: formatSummaryText({
                heading: 'Download link regenerated',
                title: deck.title,
                fileId: stored.fileId,
                deckId,
                countLabel: 'slideCount',
                countValue: slideCount,
                theme: deck.theme,
                sizeBytes: stored.sizeBytes,
                expiresAt: stored.expiresAt,
                ttlMinutes: stored.ttlMinutes,
                ttlHours: stored.ttlHours,
                url: stored.url,
                linkLabel: 'Download the PPTX',
                warnings
              })
            }]
          };
        }

        if (documentId && storedWordDocuments.has(documentId)) {
          const document = storedWordDocuments.get(documentId);
          if (document.fileId && generatedFiles.has(document.fileId)) {
            const entry = touchGeneratedFile(document.fileId);
            entry.expiresAt = Date.now() + ttlMs;
            document.expiresAt = entry.expiresAt;
            persistDownloadToDisk(entry, entry.buffer);
            persistWordDocumentToDisk(document);
            return {
              content: [{
                type: 'text',
                text: formatSummaryText({
                  heading: 'Download link refreshed',
                  title: document.title,
                  fileId: entry.fileId,
                  documentId,
                  countLabel: 'blockCount',
                  countValue: document.blocks.length,
                  sizeBytes: entry.buffer.length,
                  expiresAt: entry.expiresAt,
                  ttlMinutes: effectiveMinutes,
                  ttlHours: effectiveHours,
                  url: createDownloadUrl(entry.fileId),
                  linkLabel: `Download ${entry.fileName}`
                })
              }]
            };
          }

          const { buffer, warnings, blockCount } = await buildWordDocumentDetailed({
            title: document.title,
            blocks: document.blocks,
            ...(document.options || {})
          });
          const stored = storeFile({
            buffer,
            fileName: safeFileName(document.title, 'docx'),
            contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            ttlMinutes,
            ttlHours,
            documentId,
            summary: { title: document.title, blockCount }
          });
          document.fileId = stored.fileId;
          document.expiresAt = stored.expiresAt;
          persistWordDocumentToDisk(document);
          return {
            content: [{
              type: 'text',
              text: formatSummaryText({
                heading: 'Download link regenerated',
                title: document.title,
                fileId: stored.fileId,
                documentId,
                countLabel: 'blockCount',
                countValue: blockCount,
                sizeBytes: stored.sizeBytes,
                expiresAt: stored.expiresAt,
                ttlMinutes: stored.ttlMinutes,
                ttlHours: stored.ttlHours,
                url: stored.url,
                linkLabel: 'Download the DOCX',
                warnings
              })
            }]
          };
        }

        throw new Error('The requested fileId, deckId, or documentId was not found or has expired.');
      } catch (error) {
        return errorResult(error);
      }
    }
  );

  server.registerTool(
    'export_presentation_pdf',
    {
      description: 'Export a stored presentation (by deckId) or inline slides to a 16:9 PDF via pdfkit, preserving themes, layouts, tables, charts, images, and speaker notes.',
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
      inputSchema: z.object({
        deckId: z.string().min(1).max(120).optional().describe('Optional stored deckId to export'),
        title: z.string().min(1).max(180).optional().describe('Presentation title (required if deckId is omitted)'),
        theme: z.enum(themeNames).optional(),
        accentColor: accentColorSchema,
        themeColors: themeColorsSchema,
        footerText: z.string().max(300).optional().describe('Optional slide footer text'),
        showSlideNumbers: z.boolean().optional().describe('Show slide numbers (default true)'),
        slides: z.array(slideInputSchema).min(1).max(60).optional().describe('Inline slides (required if deckId is omitted)'),
        ...downloadTtlFields,
        returnBase64: z.boolean().optional()
      }).superRefine((input, context) => {
        if (input.ttlMinutes !== undefined && input.ttlHours !== undefined) {
          context.addIssue({ code: 'custom', path: ['ttlHours'], message: 'Specify ttlMinutes or legacy ttlHours, not both.' });
        }
      })
    },
    async ({ deckId, title, theme, accentColor, themeColors, footerText, showSlideNumbers, slides: inputSlides, ttlMinutes, ttlHours, returnBase64 }) => {
      try {
        cleanExpiredFiles();
        let targetTitle = title;
        let targetTheme = theme;
        let targetThemeColors = themeColors;
        let targetAccentColor = accentColor;
        let targetFooterText = footerText;
        let targetShowSlideNumbers = showSlideNumbers;
        let targetSlides = inputSlides ? inputSlides.map(normalizeSlideInput) : null;

        if (deckId) {
          const deck = storedDecks.get(deckId);
          if (!deck) {
            throw new Error(`Presentation "${deckId}" was not found or has expired.`);
          }
          targetTitle = targetTitle ?? deck.title;
          targetTheme = targetTheme ?? deck.theme;
          targetThemeColors = targetThemeColors ?? deck.themeColors;
          targetAccentColor = targetAccentColor ?? deck.accentColor;
          targetFooterText = targetFooterText !== undefined ? targetFooterText : deck.footerText;
          targetShowSlideNumbers = targetShowSlideNumbers !== undefined ? targetShowSlideNumbers : deck.showSlideNumbers;
          targetSlides = targetSlides ?? deck.slides; // __kktDeckIdPdfFix
          if (Array.isArray(targetSlides) && typeof normalizeSlideInput === "function") { targetSlides = targetSlides.map((sl) => normalizeSlideInput(sl)); }
        }

        if (!targetSlides || !targetSlides.length) {
          throw new Error('Provide either a valid deckId or non-empty slides array.');
        }
        targetTitle = targetTitle || 'Kaakitham Presentation';
        targetTheme = targetTheme || 'kaakitham-indigo';

        const { buffer, warnings, slideCount } = await buildPresentationPdf({
          title: targetTitle,
          theme: targetTheme,
          themeColors: targetThemeColors,
          accentColor: targetAccentColor,
          footerText: targetFooterText ?? '',
          showSlideNumbers: targetShowSlideNumbers !== false,
          slides: targetSlides
        });
        const stored = storeFile({
          buffer,
          fileName: safeFileName(targetTitle, 'pdf'),
          contentType: 'application/pdf',
          ttlMinutes,
          ttlHours,
          deckId: deckId ?? null,
          summary: { title: targetTitle, slideCount, theme: targetTheme }
        });

        return {
          content: [{
            type: 'text',
            text: formatSummaryText({
              heading: 'Presentation PDF ready',
              title: targetTitle,
              fileId: stored.fileId,
              deckId: deckId ?? null,
              countLabel: 'slideCount',
              countValue: slideCount,
              theme: targetTheme,
              sizeBytes: stored.sizeBytes,
              expiresAt: stored.expiresAt,
              ttlMinutes: stored.ttlMinutes,
              ttlHours: stored.ttlHours,
              url: stored.url,
              linkLabel: 'Download the PDF',
              warnings,
              base64Payload: returnBase64 ? buffer.toString('base64') : null
            })
          }]
        };
      } catch (error) {
        return errorResult(error);
      }
    }
  );

  server.registerTool(
    'export_word_pdf',
    {
      description: 'Export a stored Word document (by documentId) or inline Markdown content to a styled PDF via pdfkit, supporting headings (#-###), bullets, callouts, pipe tables, page breaks, TOC, page numbers, and mixed English/Tamil/Hindi scripts.',
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
      inputSchema: z.object({
        documentId: z.string().min(1).max(120).optional().describe('Optional stored Word documentId to export'),
        title: z.string().min(1).max(180).optional().describe('Document title (required if documentId is omitted)'),
        content: z.string().min(1).max(180000).optional().describe('Inline Markdown body (required if documentId is omitted)'),
        stylePreset: z.enum(['clean-report', 'classic-letter', 'academic-ieee', 'executive-memo']).optional(),
        pageSize: z.enum(['A4', 'Letter', 'Legal', 'A5']).optional(),
        orientation: z.enum(['portrait', 'landscape']).optional(),
        margins: z.enum(['normal', 'narrow', 'wide']).optional(),
        fontSizePt: z.number().min(8).max(36).optional(),
        lineSpacing: z.number().min(1).max(3).optional(),
        headerText: z.string().max(300).optional(),
        footerText: z.string().max(300).optional(),
        includePageNumbers: z.boolean().optional(),
        includeToc: z.boolean().optional(),
        ...downloadTtlFields,
        returnBase64: z.boolean().optional()
      }).superRefine((input, context) => {
        if (input.ttlMinutes !== undefined && input.ttlHours !== undefined) {
          context.addIssue({ code: 'custom', path: ['ttlHours'], message: 'Specify ttlMinutes or legacy ttlHours, not both.' });
        }
        if (!input.documentId && !input.content) {
          context.addIssue({ code: 'custom', path: ['documentId'], message: 'Provide either a stored documentId or inline Markdown content.' });
        }
      })
    },
    async ({
      documentId,
      title,
      content,
      stylePreset,
      pageSize,
      orientation,
      margins,
      fontSizePt,
      lineSpacing,
      headerText,
      footerText,
      includePageNumbers,
      includeToc,
      ttlMinutes,
      ttlHours,
      returnBase64
    }) => {
      try {
        cleanExpiredFiles();
        let targetTitle = title;
        let targetBlocks = content ? parseWordMarkdown(content) : null;
        let baseOpts = {};

        if (documentId) {
          const doc = storedWordDocuments.get(documentId);
          if (!doc) {
            throw new Error(`Word document "${documentId}" was not found or has expired.`);
          }
          targetTitle = targetTitle ?? doc.title;
          targetBlocks = targetBlocks ?? doc.blocks;
          baseOpts = doc.options || {};
        }

        if (!targetBlocks || !targetBlocks.length) {
          throw new Error('Provide either a valid documentId or non-empty Markdown content.');
        }

        targetTitle = targetTitle || 'Kaakitham Document';

        const { buffer, warnings, pageCount, blockCount } = await buildWordPdf({
          title: targetTitle,
          blocks: targetBlocks,
          stylePreset: stylePreset ?? baseOpts.stylePreset ?? 'clean-report',
          pageSize: pageSize ?? baseOpts.pageSize ?? 'A4',
          orientation: orientation ?? baseOpts.orientation ?? 'portrait',
          margins: margins ?? baseOpts.margins ?? 'normal',
          fontSizePt: fontSizePt ?? baseOpts.fontSizePt ?? 11,
          lineSpacing: lineSpacing ?? baseOpts.lineSpacing ?? 1.25,
          headerText: headerText !== undefined ? headerText : (baseOpts.headerText ?? ''),
          footerText: footerText !== undefined ? footerText : (baseOpts.footerText ?? ''),
          includePageNumbers: includePageNumbers !== undefined ? includePageNumbers : Boolean(baseOpts.includePageNumbers),
          includeToc: includeToc !== undefined ? includeToc : Boolean(baseOpts.includeToc)
        });

        const stored = storeFile({
          buffer,
          fileName: safeFileName(targetTitle, 'pdf'),
          contentType: 'application/pdf',
          ttlMinutes,
          ttlHours,
          documentId: documentId ?? null,
          summary: { title: targetTitle, pageCount, blockCount }
        });

        return {
          content: [{
            type: 'text',
            text: formatSummaryText({
              heading: 'Word PDF ready',
              title: targetTitle,
              fileId: stored.fileId,
              documentId: documentId ?? null,
              countLabel: 'pageCount',
              countValue: pageCount,
              sizeBytes: stored.sizeBytes,
              expiresAt: stored.expiresAt,
              ttlMinutes: stored.ttlMinutes,
              ttlHours: stored.ttlHours,
              url: stored.url,
              linkLabel: 'Download the PDF',
              warnings,
              base64Payload: returnBase64 ? buffer.toString('base64') : null
            })
          }]
        };
      } catch (error) {
        return errorResult(error);
      }
    }
  );

  server.registerTool(
    'browse_web_page',
    {
      description: 'Fetch and read a public http:// or https:// web page (SSRF-protected) and return structured title, headings, clean Markdown/text, links, and images.',
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true },
      inputSchema: z.object({
        url: z.string().min(1).max(2048).describe('Public http:// or https:// URL to fetch and read'),
        maxChars: z.number().int().min(500).max(50000).optional().describe('Maximum extracted characters (default 15000)')
      })
    },
    async ({ url, maxChars }) => {
      try {
        const result = await browseWebPage({ url, maxChars });
        return {
          content: [{
            type: 'text',
            text: JSON.stringify(result, null, 2)
          }]
        };
      } catch (error) {
        return errorResult(error);
      }
    }
  );

  server.registerTool(
    'search_web_online',
    {
      description: 'Search public web knowledge sources (Wikipedia OpenSearch and DuckDuckGo Instant Answer) and return structured results with titles, URLs, and snippets.',
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true },
      inputSchema: z.object({
        query: z.string().min(1).max(500).describe('Web search query'),
        limit: z.number().int().min(1).max(15).optional().describe('Maximum number of search results (default 6)')
      })
    },
    async ({ query, limit }) => {
      try {
        const result = await searchWebOnline({ query, limit });
        return {
          content: [{
            type: 'text',
            text: JSON.stringify(result, null, 2)
          }]
        };
      } catch (error) {
        return errorResult(error);
      }
    }
  );

  return server;
}

function sendText(res, status, text) {
  res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
  res.end(text);
}

function apiCorsHeaders(req) {
  const headers = {
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'Content-Type, Authorization, X-File-Name, X-TTL-Minutes',
    'access-control-expose-headers': 'Content-Disposition, Content-Type, Content-Length'
  };
  if (req.headers.origin && isTrustedCorsOrigin(req.headers.origin, allowedHosts)) {
    headers['access-control-allow-origin'] = req.headers.origin;
    headers.vary = 'Origin';
  }
  return headers;
}

async function readRawBody(req, maxBytes) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      const err = new Error(`File exceeds the ${Math.round(maxBytes / (1024 * 1024))} MB limit.`);
      err.statusCode = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function sendJson(res, status, payload, extraHeaders = {}) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...extraHeaders
  });
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req, maxBytes) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      const err = new Error('Request body exceeds limit.');
      err.statusCode = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    const err = new Error('Invalid JSON request body.');
    err.statusCode = 400;
    throw err;
  }
}

const httpServer = createHttpServer(async (req, res) => {
  try {
    const parsedUrl = new URL(req.url ?? '/', 'http://localhost');
    const pathname = parsedUrl.pathname;

    if (!isAllowedRequest(req, pathname)) {
      sendText(res, 403, 'Forbidden host or origin.');
      return;
    }

    if (req.method === 'GET' && pathname === '/health') {
      const cors = apiCorsHeaders(req);
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...cors });
      res.end(JSON.stringify({
        status: 'ok',
        service: 'kaakitham-remote-mcp',
        defaultTtlMinutes: DEFAULT_DOWNLOAD_TTL_MINUTES,
        defaultTtlHours: DEFAULT_DOWNLOAD_TTL_MINUTES / 60,
        storedFiles: generatedFiles.size,
        storedDecks: storedDecks.size
      }));
      return;
    }

    if (req.method === 'GET' && pathname === '/store-stats') {
      const token = process.env.KAAKITHAM_STATS_TOKEN;
      const provided = req.headers['x-stats-token'];
      if (token) {
        const expectedBuf = Buffer.from(token, 'utf8');
        const providedBuf = typeof provided === 'string' ? Buffer.from(provided, 'utf8') : null;
        if (!providedBuf || providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
          res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'Forbidden' }));
          return;
        }
      } else {
        const ip = requestIp(req);
        if (ip !== '127.0.0.1' && ip !== '::1' && ip !== '::ffff:127.0.0.1') {
          res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'Forbidden' }));
          return;
        }
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(getStoreDiagnostics()));
      return;
    }

    if (pathname.startsWith('/download/')) {
      const cors = apiCorsHeaders(req);
      if (req.method === 'OPTIONS') {
        res.writeHead(204, { 'cache-control': 'no-store', ...cors });
        res.end();
        return;
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendText(res, 405, 'Method not allowed.');
        return;
      }
      let id = pathname.slice('/download/'.length);
      try {
        id = decodeURIComponent(id);
      } catch {}
      cleanExpiredFiles();
      const file = isSafeFileId(id) ? touchGeneratedFile(id) : null;
      if (!file) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', ...cors });
        res.end(req.method === 'HEAD' ? undefined : 'This temporary download has expired or does not exist.');
        return;
      }
      res.writeHead(200, {
        'content-type': file.contentType,
        'content-length': file.buffer.length,
        'content-disposition': `attachment; filename="${file.fileName.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
        'cache-control': 'private, no-store',
        'x-content-type-options': 'nosniff',
        ...cors
      });
      res.end(req.method === 'HEAD' ? undefined : file.buffer);
      return;
    }

    if (pathname === '/api/qr-share') {
      const cors = apiCorsHeaders(req);
      if (req.method === 'OPTIONS') {
        res.writeHead(204, { 'cache-control': 'no-store', ...cors });
        res.end();
        return;
      }
      if (req.method !== 'POST') {
        sendJson(res, 405, { error: 'Method not allowed. Use POST.' }, cors);
        return;
      }
      if (REQUIRE_SHARE_TOKEN && !hasValidToken(req)) {
        sendJson(res, 401, { error: 'Unauthorized.' }, cors);
        return;
      }
      if (isRateLimited(requestIp(req))) {
        sendJson(res, 429, { error: 'Too many requests. Try again in a few minutes.' }, cors);
        return;
      }
      try {
        const ctype = String(req.headers['content-type'] ?? '').toLowerCase();
        const isJsonShare = ctype.includes('application/json') && !parsedUrl.searchParams.get('raw');
        const maxShareBody = isJsonShare ? Math.ceil(MAX_QR_SHARE_BYTES * 1.4) : MAX_QR_SHARE_BYTES + 1024 * 1024;
        const contentLength = Number.parseInt(req.headers['content-length'] ?? '0', 10);
        if (contentLength > maxShareBody) {
          sendJson(res, 413, { error: `File exceeds the ${Math.round(MAX_QR_SHARE_BYTES / (1024 * 1024))} MB limit.` }, cors);
          return;
        }
        let buffer;
        let rawName = '';
        let rawMime = '';
        let ttlMinutes;
        if (isJsonShare) {
          const body = await readJsonBody(req, maxShareBody);
          rawName = typeof body.fileName === 'string' ? body.fileName : '';
          rawMime = typeof body.contentType === 'string' ? body.contentType : '';
          ttlMinutes = body.ttlMinutes !== undefined && body.ttlMinutes !== null && body.ttlMinutes !== ''
            ? Number(body.ttlMinutes)
            : undefined;
          buffer = decodeBase64SharePayload(body.base64, MAX_QR_SHARE_BYTES);
        } else {
          const hdrName = req.headers['x-file-name'];
          let decodedHdrName = '';
          if (typeof hdrName === 'string') {
            try {
              decodedHdrName = decodeURIComponent(hdrName);
            } catch {
              decodedHdrName = hdrName;
            }
          }
          rawName = parsedUrl.searchParams.get('fileName') || decodedHdrName;
          rawMime = ctype.split(';')[0].trim();
          const hdrTtl = req.headers['x-ttl-minutes'] ?? parsedUrl.searchParams.get('ttlMinutes');
          ttlMinutes = hdrTtl !== undefined && hdrTtl !== null && String(hdrTtl).trim() !== ''
            ? Number(hdrTtl)
            : undefined;
          buffer = await readRawBody(req, MAX_QR_SHARE_BYTES);
          if (!buffer.length) throw new Error('Uploaded file body is empty.');
        }

        const meta = resolveQrShareMetadata(rawName, rawMime);
        const stored = storeFile({
          buffer,
          fileName: meta.fileName,
          contentType: meta.contentType,
          ttlMinutes
        });
        sendJson(res, 201, {
          fileId: stored.fileId,
          downloadUrl: stored.url,
          fileName: meta.fileName,
          contentType: meta.contentType,
          sizeBytes: stored.sizeBytes,
          ttlMinutes: stored.ttlMinutes,
          expiresAt: new Date(stored.expiresAt).toISOString()
        }, cors);
      } catch (err) {
        sendJson(res, err?.statusCode || 400, { error: err instanceof Error ? err.message : 'QR share upload failed.' }, cors);
      }
      return;
    }

    if (pathname === '/api/browse' || pathname === '/api/search') {
      const cors = apiCorsHeaders(req);
      if (req.method === 'OPTIONS') {
        res.writeHead(204, { 'cache-control': 'no-store', ...cors });
        res.end();
        return;
      }
      if (!hasValidToken(req)) {
        sendJson(res, 401, { error: 'Unauthorized.' }, cors);
        return;
      }
      if (isRateLimited(requestIp(req))) {
        sendJson(res, 429, { error: 'Too many requests. Try again in a few minutes.' }, cors);
        return;
      }

      if (pathname === '/api/search') {
        if (req.method !== 'GET') {
          sendJson(res, 405, { error: 'Method not allowed. Use GET.' }, cors);
          return;
        }
        try {
          const query = parsedUrl.searchParams.get('q') ?? parsedUrl.searchParams.get('query') ?? '';
          const rawLimit = parsedUrl.searchParams.get('limit');
          const limit = rawLimit ? Number.parseInt(rawLimit, 10) : 6;
          const result = await searchWebOnline({ query, limit });
          sendJson(res, 200, result, cors);
        } catch (err) {
          sendJson(res, err?.statusCode || 400, { error: err instanceof Error ? err.message : 'Search failed.' }, cors);
        }
        return;
      }

      if (pathname === '/api/browse') {
        if (req.method !== 'GET' && req.method !== 'POST') {
          sendJson(res, 405, { error: 'Method not allowed. Use GET or POST.' }, cors);
          return;
        }
        try {
          let targetUrl = '';
          let maxChars = 15000;
          if (req.method === 'GET') {
            targetUrl = parsedUrl.searchParams.get('url') ?? '';
            const rawMax = parsedUrl.searchParams.get('maxChars');
            if (rawMax) maxChars = Number.parseInt(rawMax, 10);
          } else {
            const contentLength = Number.parseInt(req.headers['content-length'] ?? '0', 10);
            if (contentLength > MAX_BODY_BYTES) {
              sendJson(res, 413, { error: 'Request exceeds the 8 MB limit.' }, cors);
              return;
            }
            const body = await readJsonBody(req, MAX_BODY_BYTES);
            targetUrl = typeof body.url === 'string' ? body.url : '';
            if (body.maxChars !== undefined) maxChars = Number(body.maxChars);
          }
          if (!targetUrl.trim()) {
            sendJson(res, 400, { error: 'Missing required url parameter.' }, cors);
            return;
          }
          const result = await browseWebPage({ url: targetUrl, maxChars });
          sendJson(res, 200, result, cors);
        } catch (err) {
          sendJson(res, err?.statusCode || 400, { error: err instanceof Error ? err.message : 'Browse failed.' }, cors);
        }
        return;
      }
    }

    if (pathname !== '/mcp') {
      sendText(res, 404, 'Not found.');
      return;
    }
    if (!hasValidToken(req)) {
      sendText(res, 401, 'Unauthorized.');
      return;
    }
    if (isRateLimited(requestIp(req))) {
      sendText(res, 429, 'Too many requests. Try again in a few minutes.');
      return;
    }
    const contentLength = Number.parseInt(req.headers['content-length'] ?? '0', 10);
    if (contentLength > MAX_BODY_BYTES) {
      sendText(res, 413, 'Request exceeds the 8 MB limit.');
      return;
    }

    let parsedBody;
    if (req.method === 'POST') {
      try {
        parsedBody = await readJsonBody(req, MAX_BODY_BYTES);
      } catch (bodyErr) {
        const status = bodyErr?.statusCode || 400;
        sendText(res, status, status === 413 ? 'Request exceeds the 8 MB limit.' : 'Invalid JSON request body.');
        return;
      }
    }

    const server = createMcpServer();
    const transport = new NodeStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true
    });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, parsedBody);
    } finally {
      await server.close().catch(() => {});
    }
  } catch (error) {
    console.error('MCP request failed:', error);
    if (!res.headersSent) sendText(res, 500, 'The MCP request could not be completed.');
    else res.end();
  }
});

httpServer.listen(PORT, '0.0.0.0', () => {
  hydrateDownloadsFromDisk();
  hydrateEntitiesFromDisk(DECKS_STORE_DIR, storedDecks, 'deckId');
  hydrateEntitiesFromDisk(DOCS_STORE_DIR, storedWordDocuments, 'documentId');
  recomputeStoredBytes();
  console.log(`Kaakitham remote MCP listening on port ${PORT}`);
  console.log(`MCP endpoint: ${PUBLIC_BASE_URL}/mcp (download link TTL: ${DEFAULT_DOWNLOAD_TTL_MINUTES} minutes)`);
  if (!MCP_ACCESS_TOKEN) {
    console.warn('MCP_ACCESS_TOKEN is not set; tools are publicly callable. Use service-level rate limits when hosting.');
  }
});

function shutdown() {
  httpServer.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
