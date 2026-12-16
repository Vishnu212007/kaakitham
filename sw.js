const STATIC_CACHE = 'kaakitham-static-v40';
const RUNTIME_CACHE = 'kaakitham-runtime-v40';

const CORE_ASSETS = [
  './',
  './index.html',
  './kaakitham-addon.js',
  './kaakitham-pdf-pro.js',
  './kaakitham-pptx-export.js',
  './kaakitham-docx-export.js',
  './kaakitham-stamps.js',
  './kaakitham-forms.js',
  './kaakitham-annotations.js',
  './kaakitham-batch.js',
  './kaakitham-image-tools.js',
  './kaakitham-word-pro.js',
  './kaakitham-ppt-pro.js',
  './kaakitham-pdf-tools.js',
  './kaakitham-msword.js',
  './kaakitham-video-compress.js',
  './kaakitham-msppt.js',
  './kaakitham-word-ultra.js',
  './kaakitham-ai-studio.js',
  './kaakitham-web-browser.js',
  './logo.png',
  './manifest.json'
];

const CDN_HOSTS = new Set([
  'cdnjs.cloudflare.com',
  'cdn.jsdelivr.net',
  'unpkg.com',
  'fonts.googleapis.com',
  'fonts.gstatic.com'
]);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) =>
      Promise.allSettled(
        CORE_ASSETS.map((url) =>
          fetch(url, { cache: 'no-cache' })
            .then((res) => (res && res.ok ? cache.put(url, res) : null))
            .catch(() => null)
        )
      )
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  const allowed = new Set([STATIC_CACHE, RUNTIME_CACHE]);
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.map((k) => (allowed.has(k) ? null : caches.delete(k)))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch (_) {
    return;
  }

  // Network-first with runtime cache fallback for CDN libraries and Google Fonts
  if (CDN_HOSTS.has(url.hostname)) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && (res.ok || res.type === 'opaque')) {
            const copy = res.clone();
            caches.open(RUNTIME_CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // Cache-first for same-origin workspace assets
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req)
          .then((res) => {
            if (res && res.ok) {
              const copy = res.clone();
              caches.open(STATIC_CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => (req.mode === 'navigate' ? caches.match('./index.html') : undefined));
      })
    );
  }
});
