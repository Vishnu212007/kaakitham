import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer as createHttpServer } from 'node:http';
import { McpServer } from '@modelcontextprotocol/server';
import { NodeStreamableHTTPServerTransport } from '@modelcontextprotocol/node';
import * as z from 'zod/v4';
import { buildPowerPoint, buildWordDocument, parseSlideContent, parseWordMarkdown } from './document-builders.js';

const PORT = Number.parseInt(process.env.PORT ?? '8787', 10);
const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL ?? `http://localhost:${PORT}`).replace(/\/+$/, '');
const MCP_ACCESS_TOKEN = process.env.MCP_ACCESS_TOKEN;
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_STORED_BYTES = 50 * 1024 * 1024;
const FILE_TTL_MS = 20 * 60 * 1000;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_PER_IP = 60;
const generatedFiles = new Map();
const requestCounts = new Map();
let storedBytes = 0;

const baseUrl = new URL(PUBLIC_BASE_URL);
const allowedHosts = new Set(
  (process.env.ALLOWED_HOSTS ?? baseUrl.hostname)
    .split(',')
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean)
);

function cleanExpiredFiles(now = Date.now()) {
  for (const [id, file] of generatedFiles) {
    if (file.expiresAt <= now) {
      storedBytes -= file.buffer.length;
      generatedFiles.delete(id);
    }
  }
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

function isAllowedRequest(req) {
  const host = requestHost(req);
  if (!host || !allowedHosts.has(host)) return false;

  const origin = req.headers.origin;
  if (!origin) return true;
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
  const base = name
    .normalize('NFKC')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80) || 'kaakitham-document';
  return `${base}.${extension}`;
}

function storeFile({ buffer, fileName, contentType }) {
  cleanExpiredFiles();
  if (buffer.length > MAX_FILE_BYTES) {
    throw new Error('The generated file exceeds the 20 MB download limit.');
  }
  if (storedBytes + buffer.length > MAX_STORED_BYTES) {
    throw new Error('Temporary download storage is full. Try again in a few minutes.');
  }

  const id = randomBytes(24).toString('base64url');
  const expiresAt = Date.now() + FILE_TTL_MS;
  generatedFiles.set(id, { buffer, fileName, contentType, expiresAt });
  storedBytes += buffer.length;
  return `${PUBLIC_BASE_URL}/download/${id}`;
}

function errorResult(error) {
  return {
    content: [{ type: 'text', text: error instanceof Error ? error.message : 'Document generation failed.' }],
    isError: true
  };
}

function createMcpServer() {
  const server = new McpServer({
    name: 'kaakitham-documents',
    version: '1.0.0',
    instructions: 'Package AI-generated Word and PowerPoint content as temporary downloads. This service does not read or modify open Kaakitham documents or contact AI providers. Ask users to review the content before downloading.'
  });

  server.registerTool(
    'create_or_revise_word_document',
    {
      description: 'Create a new Word document or export a revision you have already prepared. This does not read or alter an open Kaakitham document; include the text you want in the finished file. Returns a temporary DOCX download link.',
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
      inputSchema: z.object({
        title: z.string().min(1).max(180).describe('Document title'),
        content: z.string().min(1).max(180000).describe('Complete document body in Markdown. Use #, ##, or ### for headings and - for bullets. Separate paragraphs with blank lines. For revisions, provide the complete revised content.')
      })
    },
    async ({ title, content }) => {
      try {
        const blocks = parseWordMarkdown(content);
        const buffer = await buildWordDocument({ title, blocks });
        const url = storeFile({
          buffer,
          fileName: safeFileName(title, 'docx'),
          contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        });
        return {
          content: [{
            type: 'text',
            text: `Word document ready: ${title}\n[Download the DOCX](${url})\nThis temporary link expires in 20 minutes.`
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
      description: 'Create a new PowerPoint deck or export a revision you have already prepared. This does not read or alter an open Kaakitham deck; include the slide content you want in the finished file. Returns a temporary PPTX download link.',
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
      inputSchema: z.object({
        title: z.string().min(1).max(180).describe('Presentation title'),
        slides: z.array(z.object({
          title: z.string().min(1).max(500).describe('Slide title'),
          content: z.string().max(6000).describe('Slide points, one per line; prefix lines with - for bullets. Leave empty for a title-only slide.'),
          notes: z.string().max(12000).optional().describe('Optional speaker notes for this slide')
        })).min(1).max(60).describe('Slides in display order. For revisions, provide the complete revised deck.')
      })
    },
    async ({ title, slides: inputSlides }) => {
      try {
        const slides = inputSlides.map((slide) => ({
          ...slide,
          bullets: parseSlideContent(slide.content)
        }));
        const buffer = await buildPowerPoint({ title, slides });
        const url = storeFile({
          buffer,
          fileName: safeFileName(title, 'pptx'),
          contentType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
        });
        return {
          content: [{
            type: 'text',
            text: `PowerPoint ready: ${title}\n[Download the PPTX](${url})\nThis temporary link expires in 20 minutes.`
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

const httpServer = createHttpServer(async (req, res) => {
  try {
    if (!isAllowedRequest(req)) {
      sendText(res, 403, 'Forbidden host or origin.');
      return;
    }

    if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ status: 'ok', service: 'kaakitham-remote-mcp' }));
      return;
    }

    if (req.method === 'GET' && req.url?.startsWith('/download/')) {
      const id = req.url.slice('/download/'.length);
      cleanExpiredFiles();
      const file = generatedFiles.get(id);
      if (!file) {
        sendText(res, 404, 'This temporary download has expired or does not exist.');
        return;
      }
      res.writeHead(200, {
        'content-type': file.contentType,
        'content-length': file.buffer.length,
        'content-disposition': `attachment; filename="${file.fileName.replace(/["\\]/g, '_')}"`,
        'cache-control': 'private, no-store',
        'x-content-type-options': 'nosniff'
      });
      res.end(file.buffer);
      return;
    }

    if (req.url !== '/mcp') {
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
    if (contentLength > 1024 * 1024) {
      sendText(res, 413, 'Request exceeds the 1 MB limit.');
      return;
    }

    const server = createMcpServer();
    const transport = new NodeStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true
    });
    await server.connect(transport);
    await transport.handleRequest(req, res);
  } catch (error) {
    console.error('MCP request failed:', error);
    if (!res.headersSent) sendText(res, 500, 'The MCP request could not be completed.');
    else res.end();
  }
});

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`Kaakitham remote MCP listening on port ${PORT}`);
  console.log(`MCP endpoint: ${PUBLIC_BASE_URL}/mcp`);
  if (!MCP_ACCESS_TOKEN) {
    console.warn('MCP_ACCESS_TOKEN is not set; tools are publicly callable. Use service-level rate limits when hosting.');
  }
});

function shutdown() {
  httpServer.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
