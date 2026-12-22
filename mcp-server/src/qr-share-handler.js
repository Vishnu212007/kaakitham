import path from 'node:path';

export const MAX_QR_SHARE_BYTES = 20 * 1024 * 1024;

export const ALLOWED_QR_SHARE_EXTENSIONS = new Map([
  ['.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  ['.doc', 'application/msword'],
  ['.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  ['.ppt', 'application/vnd.ms-powerpoint'],
  ['.pdf', 'application/pdf'],
  ['.zip', 'application/zip'],
  ['.txt', 'text/plain; charset=utf-8'],
  ['.md', 'text/markdown; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.ktdoc', 'application/json; charset=utf-8'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp']
]);

export const DEFAULT_BROWSER_CORS_HOSTS = new Set([
  'vishnu212007.github.io',
  'localhost',
  '127.0.0.1',
  '[::1]'
]);

export function sanitizeQrShareFileName(rawName, fallbackExt = '.bin') {
  const base = path.posix.basename(String(rawName || '').replace(/\\/g, '/'))
    .normalize('NFKC')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);
  if (!base) return `kaakitham-share${fallbackExt}`;
  return base;
}

export function resolveQrShareMetadata(rawName, suppliedContentType = '') {
  const cleanName = sanitizeQrShareFileName(rawName, '');
  const ext = path.posix.extname(cleanName).toLowerCase();
  if (!ext || !ALLOWED_QR_SHARE_EXTENSIONS.has(ext)) {
    throw new Error(`Unsupported file type "${ext || '(none)'}" for QR sharing. Allowed: docx, pptx, pdf, zip, txt, md, json, png, jpg, webp.`);
  }
  const canonicalMime = ALLOWED_QR_SHARE_EXTENSIONS.get(ext);
  const supplied = String(suppliedContentType || '').split(';')[0].trim().toLowerCase();
  // Never serve active HTML/SVG MIME types from QR share downloads
  const safeMime = (supplied && supplied !== 'application/octet-stream' && !/(html|svg|javascript|xml)/i.test(supplied))
    ? supplied
    : canonicalMime;
  return { fileName: cleanName, ext, contentType: safeMime };
}

export function decodeBase64SharePayload(base64Str, maxBytes = MAX_QR_SHARE_BYTES) {
  const raw = String(base64Str || '').replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
  if (!raw) throw new Error('Missing file payload.');
  const estBytes = Math.ceil((raw.length * 3) / 4);
  if (estBytes > maxBytes + 64) {
    throw new Error(`File exceeds the ${Math.round(maxBytes / (1024 * 1024))} MB QR share limit.`);
  }
  const buf = Buffer.from(raw, 'base64');
  if (!buf.length) throw new Error('Decoded file payload is empty.');
  if (buf.length > maxBytes) {
    throw new Error(`File exceeds the ${Math.round(maxBytes / (1024 * 1024))} MB QR share limit.`);
  }
  return buf;
}

export function isTrustedCorsOrigin(originHeader, allowedHosts) {
  if (!originHeader) return true;
  try {
    const hostname = new URL(originHeader).hostname.toLowerCase();
    return Boolean(
      (allowedHosts && allowedHosts.has(hostname)) ||
      DEFAULT_BROWSER_CORS_HOSTS.has(hostname)
    );
  } catch {
    return false;
  }
}
