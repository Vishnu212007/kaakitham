import dns from 'node:dns/promises';
import net from 'node:net';

const REQUEST_TIMEOUT_MS = 8000;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const MAX_REDIRECTS = 5;
const USER_AGENT = 'KaakithamMCP/1.0 (+https://github.com/kaakitham)';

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
    if (!Number.isFinite(val)) return true;
    // fc00::/7 (unique local) and fe80::/10 (link-local)
    if ((val & 0xfe00) === 0xfc00) return true;
    if ((val & 0xffc0) === 0xfe80) return true;
    return false;
  }
  return true;
}

export async function assertSafePublicUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl ?? '').trim());
  } catch {
    throw new Error('Invalid URL.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Unsupported URL protocol: ${parsed.protocol}`);
  }
  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new Error(`Blocked local or private host: ${host || 'unknown'}`);
  }

  if (net.isIP(host)) {
    if (isPrivateIp(host)) {
      throw new Error(`Blocked private or reserved IP address: ${host}`);
    }
    return parsed;
  }

  let records;
  try {
    records = await dns.lookup(host, { all: true });
  } catch {
    throw new Error(`Unable to resolve host: ${host}`);
  }
  if (!Array.isArray(records) || records.length === 0 || records.some((r) => isPrivateIp(r.address))) {
    throw new Error(`Blocked private or unresolvable host: ${host}`);
  }
  return parsed;
}

async function readResponseWithLimit(res, maxBytes) {
  const contentLength = Number(res.headers.get('content-length') || '0');
  if (contentLength > maxBytes) {
    throw new Error(`Response exceeds the ${Math.round(maxBytes / (1024 * 1024))} MB size limit.`);
  }

  const reader = res.body?.getReader();
  if (!reader) {
    const ab = await res.arrayBuffer();
    if (ab.byteLength > maxBytes) {
      throw new Error(`Response exceeds the ${Math.round(maxBytes / (1024 * 1024))} MB size limit.`);
    }
    return Buffer.from(ab);
  }

  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new Error(`Response exceeds the ${Math.round(maxBytes / (1024 * 1024))} MB size limit.`);
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}

async function fetchSafePublic(rawUrl, acceptHeader) {
  let currentUrl = String(rawUrl ?? '').trim();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    for (let hops = 0; hops <= MAX_REDIRECTS; hops++) {
      await assertSafePublicUrl(currentUrl);
      const res = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': USER_AGENT,
          Accept: acceptHeader
        }
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) {
          throw new Error(`Redirect (${res.status}) missing Location header.`);
        }
        if (hops === MAX_REDIRECTS) {
          throw new Error(`Too many redirects (>${MAX_REDIRECTS}).`);
        }
        currentUrl = new URL(location, currentUrl).toString();
        continue;
      }

      if (!res.ok) {
        throw new Error(`Remote server returned HTTP ${res.status}.`);
      }

      const buffer = await readResponseWithLimit(res, MAX_RESPONSE_BYTES);
      const contentType = (res.headers.get('content-type') || 'application/octet-stream').split(';')[0].trim().toLowerCase();
      return {
        finalUrl: currentUrl,
        contentType,
        buffer
      };
    }
    throw new Error('Too many redirects.');
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error('Request timed out after 8s.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function decodeHtmlEntities(str) {
  const named = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' ',
    mdash: '—',
    ndash: '–',
    hellip: '...',
    copy: '©',
    reg: '®',
    trade: '™'
  };
  return String(str ?? '').replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (full, entity) => {
    if (entity[0] === '#') {
      const code = entity[1]?.toLowerCase() === 'x'
        ? Number.parseInt(entity.slice(2), 16)
        : Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : full;
    }
    return Object.prototype.hasOwnProperty.call(named, entity) ? named[entity] : full;
  });
}

function stripTags(html) {
  return decodeHtmlEntities(String(html ?? '').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function extractAttr(tagHtml, attrName) {
  const re = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = String(tagHtml ?? '').match(re);
  return m ? decodeHtmlEntities(m[1] ?? m[2] ?? m[3] ?? '').trim() : '';
}

function resolveAbsoluteUrl(raw, base) {
  try {
    const resolved = new URL(raw, base);
    if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
      return resolved.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function parseHtmlDocument(rawHtml, baseUrl) {
  const warnings = [];

  const titleMatch = rawHtml.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  let title = titleMatch ? stripTags(titleMatch[1]) : '';

  let description = '';
  const metaRegex = /<meta\b[^>]*>/gi;
  let metaMatch;
  while ((metaMatch = metaRegex.exec(rawHtml)) !== null) {
    const tag = metaMatch[0];
    const name = extractAttr(tag, 'name').toLowerCase();
    const prop = extractAttr(tag, 'property').toLowerCase();
    const content = extractAttr(tag, 'content');
    if (!description && (name === 'description' || prop === 'og:description') && content) {
      description = content;
    }
    if (!title && prop === 'og:title' && content) {
      title = content;
    }
  }

  let cleaned = String(rawHtml)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|noscript|svg|nav|footer)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');

  const headings = [];
  const hRegex = /<(h[1-4])\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let hMatch;
  while ((hMatch = hRegex.exec(cleaned)) !== null && headings.length < 50) {
    const text = stripTags(hMatch[2]);
    if (text) {
      headings.push({ level: Number(hMatch[1].slice(1)), text });
    }
  }
  if (!title && headings.length) {
    title = headings[0].text;
  }

  const links = [];
  const seenLinks = new Set();
  const aRegex = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let aMatch;
  while ((aMatch = aRegex.exec(cleaned)) !== null && links.length < 40) {
    const href = extractAttr(aMatch[1], 'href');
    const abs = href ? resolveAbsoluteUrl(href, baseUrl) : null;
    const text = stripTags(aMatch[2]);
    if (abs && text && !seenLinks.has(abs)) {
      seenLinks.add(abs);
      links.push({ text, url: abs });
    }
  }

  const images = [];
  const seenImgs = new Set();
  const imgRegex = /<img\b([^>]*)>/gi;
  let imgMatch;
  while ((imgMatch = imgRegex.exec(cleaned)) !== null && images.length < 25) {
    const src = extractAttr(imgMatch[1], 'src');
    const abs = src ? resolveAbsoluteUrl(src, baseUrl) : null;
    if (abs && !seenImgs.has(abs)) {
      seenImgs.add(abs);
      images.push({ src: abs, alt: extractAttr(imgMatch[1], 'alt') });
    }
  }

  const bodyMatch = cleaned.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  const bodyHtml = bodyMatch ? bodyMatch[1] : cleaned;

  let md = bodyHtml
    .replace(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi, (_, inner) => `\n\n# ${stripTags(inner)}\n\n`)
    .replace(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi, (_, inner) => `\n\n## ${stripTags(inner)}\n\n`)
    .replace(/<h3\b[^>]*>([\s\S]*?)<\/h3>/gi, (_, inner) => `\n\n### ${stripTags(inner)}\n\n`)
    .replace(/<h[4-6]\b[^>]*>([\s\S]*?)<\/h[4-6]>/gi, (_, inner) => `\n\n### ${stripTags(inner)}\n\n`)
    .replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_, inner) => `\n- ${stripTags(inner)}`)
    .replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, inner) => `\n\n> ${stripTags(inner)}\n\n`)
    .replace(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi, (_, rowHtml) => {
      const cells = [];
      const cRe = /<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi;
      let cm;
      while ((cm = cRe.exec(rowHtml)) !== null) {
        cells.push(stripTags(cm[1]));
      }
      return cells.length ? `\n| ${cells.join(' | ')} |` : '\n';
    })
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|section|article|header|table|ul|ol|pre)>/gi, '\n\n')
    .replace(/<(p|div|section|article|header|table|ul|ol|pre)\b[^>]*>/gi, '\n')
    .replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (_, attrs, inner) => {
      const label = stripTags(inner);
      const href = extractAttr(attrs, 'href');
      const abs = href ? resolveAbsoluteUrl(href, baseUrl) : null;
      return label && abs ? `[${label}](${abs})` : label;
    });

  md = decodeHtmlEntities(md.replace(/<[^>]+>/g, ' '))
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const plainText = md
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .trim();

  if (!plainText) {
    warnings.push('No readable body text extracted from this page (it may require client-side JavaScript).');
  }

  return {
    title: title || baseUrl,
    description,
    headings,
    markdown: md,
    text: plainText,
    links,
    images,
    warnings
  };
}

export async function browseWebPage({ url, maxChars = 15000 }) {
  const limitChars = Math.max(500, Math.min(50000, Number.isFinite(Number(maxChars)) ? Math.round(Number(maxChars)) : 15000));
  const { finalUrl, contentType, buffer } = await fetchSafePublic(
    url,
    'text/html,application/xhtml+xml,text/plain,application/json;q=0.9,*/*;q=0.5'
  );

  const warnings = [];
  let title = finalUrl;
  let description = '';
  let headings = [];
  let links = [];
  let images = [];
  let markdown = '';
  let text = '';

  const isTextLike =
    contentType.startsWith('text/') ||
    contentType.includes('xhtml') ||
    contentType.includes('json') ||
    contentType.includes('xml');

  if (!isTextLike) {
    warnings.push(`Non-HTML content (${contentType}); returning metadata only.`);
    return {
      url,
      finalUrl,
      contentType,
      title: finalUrl,
      description: `Binary resource (${contentType}, ${buffer.length} bytes)`,
      headings: [],
      markdown: '',
      text: '',
      links: [],
      images: [],
      truncated: false,
      warnings
    };
  }

  const rawString = buffer.toString('utf8');
  const looksHtml = contentType.includes('html') || /^\s*<!doctype\s+html|^\s*<html/i.test(rawString);

  if (looksHtml) {
    const parsed = parseHtmlDocument(rawString, finalUrl);
    title = parsed.title;
    description = parsed.description;
    headings = parsed.headings;
    markdown = parsed.markdown;
    text = parsed.text;
    links = parsed.links;
    images = parsed.images;
    warnings.push(...parsed.warnings);
  } else {
    text = rawString.trim();
    markdown = contentType.includes('json')
      ? `\`\`\`json\n${text}\n\`\`\``
      : text;
  }

  let truncated = false;
  if (markdown.length > limitChars) {
    markdown = markdown.slice(0, limitChars).trimEnd() + '\n\n...[truncated]';
    truncated = true;
  }
  if (text.length > limitChars) {
    text = text.slice(0, limitChars).trimEnd() + '...[truncated]';
    truncated = true;
  }

  return {
    url,
    finalUrl,
    contentType,
    title,
    description,
    headings,
    markdown,
    text,
    links,
    images,
    truncated,
    warnings
  };
}

async function fetchJsonWithTimeout(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json'
      }
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function searchWebOnline({ query, limit = 6 }) {
  const cleanQuery = String(query ?? '').trim();
  if (!cleanQuery) {
    throw new Error('Search query must not be empty.');
  }
  const maxResults = Math.max(1, Math.min(15, Number.isFinite(Number(limit)) ? Math.round(Number(limit)) : 6));
  const warnings = [];
  const results = [];
  const seenUrls = new Set();

  const addResult = (item) => {
    if (!item || !item.url || !item.title) return;
    const normUrl = item.url.trim();
    if (seenUrls.has(normUrl)) return;
    seenUrls.add(normUrl);
    results.push({
      title: String(item.title).trim(),
      url: normUrl,
      snippet: String(item.snippet || '').trim(),
      source: item.source
    });
  };

  const wikiUrl = `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(cleanQuery)}&limit=${maxResults}&namespace=0&format=json`;
  const ddgUrl = `https://api.duckduckgo.com/?q=${encodeURIComponent(cleanQuery)}&format=json&no_html=1&skip_disambig=1`;

  const [wikiSettled, ddgSettled] = await Promise.allSettled([
    fetchJsonWithTimeout(wikiUrl),
    fetchJsonWithTimeout(ddgUrl)
  ]);

  if (wikiSettled.status === 'fulfilled' && Array.isArray(wikiSettled.value)) {
    const [, titles = [], descriptions = [], urls = []] = wikiSettled.value;
    for (let i = 0; i < titles.length; i++) {
      addResult({
        title: titles[i],
        url: urls[i],
        snippet: descriptions[i] || 'Wikipedia article',
        source: 'wikipedia'
      });
    }
  } else if (wikiSettled.status === 'rejected') {
    warnings.push(`Wikipedia search unavailable: ${wikiSettled.reason?.message || 'request failed'}`);
  }

  if (ddgSettled.status === 'fulfilled' && ddgSettled.value && typeof ddgSettled.value === 'object') {
    const ddg = ddgSettled.value;
    if (ddg.AbstractText && ddg.AbstractURL) {
      addResult({
        title: ddg.Heading || cleanQuery,
        url: ddg.AbstractURL,
        snippet: ddg.AbstractText,
        source: 'duckduckgo'
      });
    }
    const flattenTopics = (topics) => {
      if (!Array.isArray(topics)) return;
      for (const topic of topics) {
        if (topic && Array.isArray(topic.Topics)) {
          flattenTopics(topic.Topics);
        } else if (topic && topic.FirstURL && topic.Text) {
          const splitIdx = topic.Text.indexOf(' - ');
          const title = splitIdx > 0 ? topic.Text.slice(0, splitIdx) : topic.Text.slice(0, 80);
          addResult({
            title,
            url: topic.FirstURL,
            snippet: topic.Text,
            source: 'duckduckgo'
          });
        }
      }
    };
    flattenTopics(ddg.RelatedTopics);
  } else if (ddgSettled.status === 'rejected') {
    warnings.push(`DuckDuckGo search unavailable: ${ddgSettled.reason?.message || 'request failed'}`);
  }

  return {
    query: cleanQuery,
    results: results.slice(0, maxResults),
    warnings
  };
}
