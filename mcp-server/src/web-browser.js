import dns from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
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

function expandIpv6Words(ip) {
  let clean = String(ip || '').trim().toLowerCase().split('%')[0];
  if (!clean) return null;
  if (clean.includes('.')) {
    const lastColon = clean.lastIndexOf(':');
    if (lastColon === -1) return null;
    const v4Part = clean.slice(lastColon + 1);
    if (!net.isIPv4(v4Part)) return null;
    const octets = v4Part.split('.').map(Number);
    const hi = ((octets[0] << 8) | octets[1]).toString(16);
    const lo = ((octets[2] << 8) | octets[3]).toString(16);
    clean = `${clean.slice(0, lastColon)}:${hi}:${lo}`;
  }
  const halves = clean.split('::');
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':').filter(Boolean) : [];
  const right = halves[1] ? halves[1].split(':').filter(Boolean) : [];
  const missing = halves.length === 2 ? 8 - (left.length + right.length) : 0;
  if (missing < 0 || (halves.length === 1 && left.length !== 8)) return null;
  const full = [...left, ...Array(missing).fill('0'), ...right];
  if (full.length !== 8) return null;
  return full.map((part) => Number.parseInt(part, 16));
}

export function isPrivateIp(ip) {
  const clean = String(ip || '').trim().toLowerCase();
  if (!clean) return true;
  if (net.isIPv4(clean)) {
    return isPrivateIpv4(clean);
  }
  if (net.isIPv6(clean)) {
    const words = expandIpv6Words(clean);
    if (!words) return true;
    const isAllZeroPrefix = words[0] === 0 && words[1] === 0 && words[2] === 0 && words[3] === 0 && words[4] === 0;
    // :: (unspecified), ::1 (loopback), ::/96 IPv4-compatible, ::ffff:0:0/96 IPv4-mapped
    if (isAllZeroPrefix && (words[5] === 0 || words[5] === 0xffff)) {
      if (words[5] === 0 && words[6] === 0 && (words[7] === 0 || words[7] === 1)) return true;
      const v4 = `${words[6] >> 8}.${words[6] & 0xff}.${words[7] >> 8}.${words[7] & 0xff}`;
      return isPrivateIpv4(v4);
    }
    // fc00::/7 (unique local), fe80::/10 (link-local), ff00::/8 (multicast)
    if ((words[0] & 0xfe00) === 0xfc00) return true;
    if ((words[0] & 0xffc0) === 0xfe80) return true;
    if ((words[0] & 0xff00) === 0xff00) return true;
    // 2002::/16 (6to4 embedding IPv4)
    if (words[0] === 0x2002) {
      const v4 = `${words[1] >> 8}.${words[1] & 0xff}.${words[2] >> 8}.${words[2] & 0xff}`;
      return isPrivateIpv4(v4);
    }
    // 64:ff9b::/96 and 64:ff9b:1::/48 (NAT64)
    if (words[0] === 0x0064 && words[1] === 0xff9b) {
      const v4 = `${words[6] >> 8}.${words[6] & 0xff}.${words[7] >> 8}.${words[7] & 0xff}`;
      return isPrivateIpv4(v4);
    }
    // 2001:0000::/32 (Teredo) and 2001:db8::/32 (documentation)
    if (words[0] === 0x2001 && (words[1] === 0x0000 || words[1] === 0x0db8)) return true;
    return false;
  }
  return true;
}

export function createPinnedLookup(address, family) {
  const resolvedFamily = family || (net.isIPv6(address) ? 6 : 4);
  return (_hostname, options, cb) => {
    if (typeof options === 'function') {
      return options(null, address, resolvedFamily);
    }
    if (options && options.all) {
      return cb(null, [{ address, family: resolvedFamily }]);
    }
    return cb(null, address, resolvedFamily);
  };
}

export async function resolveSafePublicTarget(rawUrl, lookupImpl = dns.lookup) {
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
  const bareHost = host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host;
  if (
    !bareHost ||
    bareHost === 'localhost' ||
    bareHost.endsWith('.localhost') ||
    bareHost.endsWith('.local') ||
    bareHost.endsWith('.internal')
  ) {
    throw new Error(`Blocked local or private host: ${bareHost || 'unknown'}`);
  }

  const ipVersion = net.isIP(bareHost);
  if (ipVersion) {
    if (isPrivateIp(bareHost)) {
      throw new Error(`Blocked private or reserved IP address: ${bareHost}`);
    }
    return { url: parsed, bareHost, address: bareHost, family: ipVersion };
  }

  let records;
  try {
    records = await lookupImpl(bareHost, { all: true });
  } catch {
    throw new Error(`Unable to resolve host: ${bareHost}`);
  }
  if (!Array.isArray(records) || records.length === 0 || records.some((r) => isPrivateIp(r.address))) {
    throw new Error(`Blocked private or unresolvable host: ${bareHost}`);
  }
  const primary = records[0];
  const family = primary.family || (net.isIPv6(primary.address) ? 6 : 4);
  return { url: parsed, bareHost, address: primary.address, family };
}

export async function assertSafePublicUrl(rawUrl) {
  const target = await resolveSafePublicTarget(rawUrl);
  return target.url;
}

function executePinnedHttpRequest(target, { acceptHeader, maxBytes, signal }) {
  return new Promise((resolve, reject) => {
    const isHttps = target.url.protocol === 'https:';
    const transport = isHttps ? https : http;
    const port = target.url.port ? Number(target.url.port) : (isHttps ? 443 : 80);
    const isIpLiteral = net.isIP(target.bareHost) !== 0;

    let settled = false;
    const finishOk = (val) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener('abort', onAbort);
      resolve(val);
    };
    const finishErr = (err) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener('abort', onAbort);
      reject(err);
    };

    const req = transport.request({
      protocol: target.url.protocol,
      hostname: target.bareHost,
      port,
      path: `${target.url.pathname}${target.url.search}`,
      method: 'GET',
      lookup: createPinnedLookup(target.address, target.family),
      ...(isHttps && !isIpLiteral ? { servername: target.bareHost } : {}),
      headers: {
        'User-Agent': USER_AGENT,
        Accept: acceptHeader
      }
    }, (res) => {
      const statusCode = res.statusCode ?? 0;
      const rawContentType = Array.isArray(res.headers['content-type'])
        ? res.headers['content-type'][0]
        : (res.headers['content-type'] || 'application/octet-stream');
      const contentType = String(rawContentType).split(';')[0].trim().toLowerCase();

      if (statusCode >= 300 && statusCode < 400) {
        const rawLoc = res.headers.location;
        const location = Array.isArray(rawLoc) ? rawLoc[0] : rawLoc;
        res.resume();
        finishOk({ statusCode, location: location || null, contentType, buffer: Buffer.alloc(0) });
        return;
      }

      if (statusCode < 200 || statusCode >= 400) {
        res.resume();
        finishOk({ statusCode, location: null, contentType, buffer: Buffer.alloc(0) });
        return;
      }

      const contentLength = Number(res.headers['content-length'] || '0');
      if (contentLength > maxBytes) {
        res.destroy();
        req.destroy();
        finishErr(new Error(`Response exceeds the ${Math.round(maxBytes / (1024 * 1024))} MB size limit.`));
        return;
      }

      const chunks = [];
      let total = 0;
      res.on('data', (chunk) => {
        total += chunk.length;
        if (total > maxBytes) {
          res.destroy();
          req.destroy();
          finishErr(new Error(`Response exceeds the ${Math.round(maxBytes / (1024 * 1024))} MB size limit.`));
          return;
        }
        chunks.push(chunk);
      });
      res.on('end', () => {
        finishOk({ statusCode, location: null, contentType, buffer: Buffer.concat(chunks) });
      });
      res.on('error', finishErr);
    });

    const onAbort = () => {
      const abortErr = new Error('AbortError');
      abortErr.name = 'AbortError';
      req.destroy(abortErr);
      finishErr(abortErr);
    };

    if (signal?.aborted) {
      onAbort();
      return;
    }
    signal?.addEventListener('abort', onAbort, { once: true });
    req.on('error', finishErr);
    req.end();
  });
}

export async function fetchPinnedPublic(rawUrl, {
  acceptHeader = 'text/html,application/xhtml+xml,text/plain,application/json;q=0.9,*/*;q=0.5',
  timeoutMs = REQUEST_TIMEOUT_MS,
  maxBytes = MAX_RESPONSE_BYTES,
  maxRedirects = MAX_REDIRECTS,
  allowRedirects = true,
  lookupImpl = dns.lookup
} = {}) {
  let currentUrl = String(rawUrl ?? '').trim();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const hopsLimit = allowRedirects ? maxRedirects : 0;
    for (let hops = 0; hops <= hopsLimit; hops++) {
      const target = await resolveSafePublicTarget(currentUrl, lookupImpl);
      const res = await executePinnedHttpRequest(target, {
        acceptHeader,
        maxBytes,
        signal: controller.signal
      });

      if (res.statusCode >= 300 && res.statusCode < 400) {
        if (!allowRedirects) {
          throw new Error(`URL redirected (${res.statusCode}), which is blocked for security.`);
        }
        if (!res.location) {
          throw new Error(`Redirect (${res.statusCode}) missing Location header.`);
        }
        if (hops === hopsLimit) {
          throw new Error(`Too many redirects (>${maxRedirects}).`);
        }
        currentUrl = new URL(res.location, currentUrl).toString();
        continue;
      }

      if (res.statusCode < 200 || res.statusCode >= 400) {
        throw new Error(`Remote server returned HTTP ${res.statusCode}.`);
      }

      return {
        finalUrl: currentUrl,
        resolvedAddress: target.address,
        contentType: res.contentType,
        buffer: res.buffer
      };
    }
    throw new Error('Too many redirects.');
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error(`Request timed out after ${Math.round(timeoutMs / 1000)}s.`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchSafePublic(rawUrl, acceptHeader) {
  return fetchPinnedPublic(rawUrl, {
    acceptHeader,
    timeoutMs: REQUEST_TIMEOUT_MS,
    maxBytes: MAX_RESPONSE_BYTES,
    maxRedirects: MAX_REDIRECTS,
    allowRedirects: true
  });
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
