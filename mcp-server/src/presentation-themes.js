import dns from 'node:dns/promises';
import net from 'node:net';
import { imageSize } from 'image-size';

export const PRESENTATION_THEMES = {
  'kaakitham-indigo': {
    name: 'Kaakitham Indigo',
    background: 'F7F8FC',
    surface: 'FFFFFF',
    primary: '4F46E5',
    accent: '7C3AED',
    text: '182230',
    muted: '667085',
    border: 'DDE1EC',
    chartColors: ['4F46E5', '7C3AED', '0EA5E9', '10B981', 'F59E0B', 'EF4444']
  },
  'midnight-slate': {
    name: 'Midnight Slate',
    background: '0F172A',
    surface: '1E293B',
    primary: '818CF8',
    accent: '38BDF8',
    text: 'F8FAFC',
    muted: '94A3B8',
    border: '334155',
    chartColors: ['818CF8', '38BDF8', '34D399', 'FBBF24', 'F472B6', 'A78BFA']
  },
  'emerald-paper': {
    name: 'Emerald Paper',
    background: 'ECFDF5',
    surface: 'FFFFFF',
    primary: '059669',
    accent: '0D9488',
    text: '064E3B',
    muted: '4B7F6E',
    border: 'A7F3D0',
    chartColors: ['059669', '0D9488', '2563EB', 'D97706', '7C3AED', 'E11D48']
  },
  'warm-sunset': {
    name: 'Warm Sunset',
    background: 'FFF7ED',
    surface: 'FFFFFF',
    primary: 'EA580C',
    accent: 'DB2777',
    text: '431407',
    muted: '9A3412',
    border: 'FED7AA',
    chartColors: ['EA580C', 'DB2777', 'D97706', '4F46E5', '059669', '0284C7']
  },
  'clean-light': {
    name: 'Clean Light',
    background: 'FFFFFF',
    surface: 'F8FAFC',
    primary: '2563EB',
    accent: '0EA5E9',
    text: '0F172A',
    muted: '64748B',
    border: 'E2E8F0',
    chartColors: ['2563EB', '0EA5E9', '10B981', 'F59E0B', '8B5CF6', 'EF4444']
  },
  'corporate-navy': {
    name: 'Corporate Navy',
    background: 'F1F5F9',
    surface: 'FFFFFF',
    primary: '1E3A8A',
    accent: '0284C7',
    text: '0F172A',
    muted: '475569',
    border: 'CBD5E1',
    chartColors: ['1E3A8A', '0284C7', '0D9488', 'D97706', '6366F1', 'DC2626']
  }
};

export const SLIDE_LAYOUTS = [
  'title',
  'title-bullets',
  'title-and-bullets',
  'two-column',
  'image-plus-text',
  'table',
  'chart',
  'key-takeaway',
  'callout',
  'blank'
];

export const SLIDE_TRANSITIONS = [
  'none',
  'fade',
  'push',
  'wipe',
  'zoom',
  'split',
  'cover',
  'dissolve',
  'flip'
];

export const SLIDE_ANIMATIONS = [
  'none',
  'fade-in',
  'fly-in',
  'zoom-in',
  'wipe',
  'bounce',
  'stagger-bullets'
];

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const IMAGE_FETCH_TIMEOUT_MS = 5000;
const ALLOWED_IMAGE_MIME = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']);

export function normalizeHex(raw) {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return cleaned.toUpperCase();
  }
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return cleaned
      .split('')
      .map((ch) => ch + ch)
      .join('')
      .toUpperCase();
  }
  return null;
}

export function resolveTheme(themeName = 'kaakitham-indigo', themeColors = null, accentColor = null) {
  const warnings = [];
  const key = themeName === undefined || themeName === null || String(themeName).trim() === ''
    ? 'kaakitham-indigo'
    : String(themeName).trim();
  const base = PRESENTATION_THEMES[key];
  if (!base) {
    throw new Error(`Unknown theme "${themeName}". Supported themes: ${Object.keys(PRESENTATION_THEMES).join(', ')}.`);
  }

  const theme = {
    ...base,
    chartColors: [...base.chartColors]
  };

  if (accentColor !== undefined && accentColor !== null && String(accentColor).trim() !== '') {
    const rawAccent = String(accentColor).trim();
    if (!/^#[0-9A-Fa-f]{6}$/.test(rawAccent)) {
      throw new Error(`Invalid accentColor "${accentColor}". Expected a 6-digit hex color like "#0D9488".`);
    }
    const normAccent = rawAccent.slice(1).toUpperCase();
    theme.primary = normAccent;
    theme.accent = normAccent;
    if (theme.chartColors.length) {
      theme.chartColors[0] = normAccent;
    }
  }

  if (themeColors && typeof themeColors === 'object') {
    for (const field of ['primary', 'background', 'surface', 'text', 'muted', 'accent', 'border']) {
      if (themeColors[field] === undefined || themeColors[field] === null || themeColors[field] === '') continue;
      const norm = normalizeHex(themeColors[field]);
      if (!norm) {
        throw new Error(`Invalid hex color for themeColors.${field}: "${themeColors[field]}".`);
      }
      theme[field] = norm;
    }
  }

  return { theme, warnings };
}

export function detectTextScripts(text) {
  const str = String(text ?? '');
  return {
    hasTamil: /[\u0B80-\u0BFF]/.test(str),
    hasHindi: /[\u0900-\u097F]/.test(str)
  };
}

export function resolveFontForText(text, defaultFont = 'Aptos') {
  const scripts = detectTextScripts(text);
  let font = defaultFont;
  if (scripts.hasTamil) font = 'Noto Sans Tamil';
  else if (scripts.hasHindi) font = 'Noto Sans Devanagari';
  return { font, ...scripts };
}

function isPrivateIpv4(ip) {
  const parts = ip.split('.').map((n) => Number.parseInt(n, 10));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateIp(ip) {
  const clean = String(ip || '').trim().toLowerCase();
  if (!clean) return true;
  if (clean.startsWith('::ffff:')) {
    return isPrivateIpv4(clean.slice(7));
  }
  if (net.isIPv4(clean)) {
    return isPrivateIpv4(clean);
  }
  if (net.isIPv6(clean)) {
    if (clean === '::' || clean === '::1') return true;
    const first = clean.split(':')[0] || '';
    const val = Number.parseInt(first, 16);
    // fc00::/7 (unique local) and fe80::/10 (link-local)
    if ((val & 0xfe00) === 0xfc00) return true;
    if ((val & 0xffc0) === 0xfe80) return true;
    return false;
  }
  return true;
}

async function assertSafeRemoteUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid image URL.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Unsupported image URL protocol: ${parsed.protocol}`);
  }
  const host = parsed.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) {
    throw new Error(`Blocked local/private image host: ${host}`);
  }
  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw new Error(`Blocked private IP image host: ${host}`);
    return parsed;
  }
  const records = await dns.lookup(host, { all: true });
  if (!records.length || records.some((r) => isPrivateIp(r.address))) {
    throw new Error(`Blocked private/unresolvable image host: ${host}`);
  }
  return parsed;
}

async function fetchRemoteImageBuffer(url) {
  await assertSafeRemoteUrl(url);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), IMAGE_FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'manual',
      signal: controller.signal,
      headers: { Accept: 'image/png,image/jpeg,image/webp,image/gif,*/*;q=0.5' }
    });
    if (res.status >= 300 && res.status < 400) {
      throw new Error(`Image URL redirected (${res.status}), which is blocked for security.`);
    }
    if (!res.ok) {
      throw new Error(`Image fetch failed with HTTP ${res.status}.`);
    }
    const contentLength = Number(res.headers.get('content-length') || '0');
    if (contentLength > MAX_IMAGE_BYTES) {
      throw new Error('Image exceeds the 5 MB size limit.');
    }

    const reader = res.body?.getReader();
    if (!reader) {
      const ab = await res.arrayBuffer();
      if (ab.byteLength > MAX_IMAGE_BYTES) throw new Error('Image exceeds the 5 MB size limit.');
      return { buffer: Buffer.from(ab), mime: (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase() };
    }

    const chunks = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_IMAGE_BYTES) {
        await reader.cancel().catch(() => {});
        throw new Error('Image exceeds the 5 MB size limit.');
      }
      chunks.push(Buffer.from(value));
    }
    return {
      buffer: Buffer.concat(chunks),
      mime: (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
    };
  } finally {
    clearTimeout(timer);
  }
}

function extToMime(ext) {
  const e = String(ext || '').toLowerCase();
  if (e === 'jpg' || e === 'jpeg') return 'image/jpeg';
  if (e === 'png') return 'image/png';
  if (e === 'webp') return 'image/webp';
  if (e === 'gif') return 'image/gif';
  return null;
}

export async function resolveSlideImage(image) {
  if (!image) return { warning: 'No image payload provided.' };
  const warnings = [];
  const src = typeof image === 'string' ? { url: image } : image;

  try {
    let buffer = null;
    let hintedMime = typeof src.mimeType === 'string' ? src.mimeType.split(';')[0].trim().toLowerCase() : '';

    const dataCandidate = src.dataUrl || (typeof src.base64 === 'string' && src.base64.startsWith('data:') ? src.base64 : null) ||
      (typeof src.url === 'string' && src.url.startsWith('data:') ? src.url : null);

    if (dataCandidate) {
      const match = dataCandidate.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/i);
      if (!match) {
        return { warning: 'Invalid or unsupported image data URL (expected png, jpeg, webp, or gif base64).' };
      }
      hintedMime = match[1].toLowerCase();
      buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
    } else if (typeof src.base64 === 'string' && src.base64.trim()) {
      buffer = Buffer.from(src.base64.replace(/\s+/g, ''), 'base64');
    } else if (typeof src.url === 'string' && src.url.trim()) {
      const fetched = await fetchRemoteImageBuffer(src.url.trim());
      buffer = fetched.buffer;
      if (!hintedMime) hintedMime = fetched.mime;
    } else {
      return { warning: 'Slide image must specify url, dataUrl, or base64.' };
    }

    if (!buffer || buffer.length === 0) {
      return { warning: 'Slide image data is empty.' };
    }
    if (buffer.length > MAX_IMAGE_BYTES) {
      return { warning: 'Slide image exceeds the 5 MB limit.' };
    }

    const meta = imageSize(buffer);
    const detectedMime = extToMime(meta?.type);
    const mime = detectedMime || (ALLOWED_IMAGE_MIME.has(hintedMime) ? hintedMime : null);
    if (!mime || !meta?.width || !meta?.height) {
      return { warning: `Unsupported or unreadable image format (${meta?.type || hintedMime || 'unknown'}).` };
    }

    const ext = meta.type === 'jpeg' ? 'jpg' : meta.type;
    const dataUri = `data:${mime};base64,${buffer.toString('base64')}`;
    return {
      dataUri,
      buffer,
      ext,
      mimeType: mime,
      width: meta.width,
      height: meta.height,
      warnings
    };
  } catch (err) {
    return {
      warning: err?.name === 'AbortError'
        ? 'Image download timed out after 5s.'
        : (err instanceof Error ? err.message : 'Failed to resolve slide image.')
    };
  }
}
