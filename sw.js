const STATIC_CACHE = 'kaakitham-v1-8-0-drive46';
const RUNTIME_CACHE = 'kaakitham-v1-8-0-drive46';

const CORE_ASSETS = [
  './kaakitham-auto-update.js',
  './kaakitham-doc-detector.js',
  './kaakitham-sheet-lite.js',
  './kaakitham-pipelines.js',
  './kaakitham-id-card-scan.js',
  './kaakitham-print-lab.js',
  './kaakitham-engine-core.js',
  './kaakitham-packet-studio.js',
  './kaakitham-ppt-smartart.js',
  './kaakitham-ppt-layouts.js',
  './kaakitham-ppt-mask-studio.js',
  './kaakitham-pdf-security.js',
  './kaakitham-ux-fixes.js',
  './kaakitham-ai-copilot-fix.js',
  './kaakitham-pdf-nav.js',
  './kaakitham-pdf-ocr.js',
  './kaakitham-pdf-polish.js',
  './kaakitham-pdf-redact-compare.js',
  './',
  './index.html', "./js/kaakitham-core.js", './js/kt-deck-doctor.js', './js/kt-smart-guides.js', './js/kaakitham-layout-fix.css', './js/kaakitham-layout-fix.js', './js/kt-ppt-home.js', './js/kt-ppt-insert.js', './js/kt-ppt-design.js', './js/kt-ppt-transitions.js', './js/kt-ppt-slideshow.js', './js/kt-ppt-animations.js', './js/kt-ai-studio.js', './js/kaakitham-addons.css',
  './kaakitham-pptx-import-fix.js',
  './kaakitham-pptx-import-fix.css',
  './kaakitham-pptx-autohook.js',
  './kaakitham-docx-autohook.js',
  './kaakitham-templates.js',
  './kaakitham-word-workspace.js',
  './kaakitham-word-workspace.css',
  './kaakitham-ppt-workspace.js',
  './kaakitham-ppt-workspace.css',
  './favicon.svg',
  './icons/icon-144.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './kaakitham-addon.js',
  './kaakitham-pdf-pro.js',
  './kaakitham-pptx-export.js',
  './kaakitham-docx-export.js',
  './kaakitham-docx-import.js',
  './kaakitham-pptx-import.js',
  './kaakitham-ui-fixes.js',
  './kaakitham-pdf-fidelity.js',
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
  './kaakitham-camera-scan.js',
  './kaakitham-qr-scan.js',
  './vendor-qrcode.min.js',
  './scan.html',
  './screenshots/desktop-wide.png',
  './screenshots/mobile-narrow.png',
  './logo.png',
  './manifest.json',
  './kaakitham-shape-masks.js',
  './kaakitham-slide-effects.js',
  './kaakitham-presenter.js',
  './kaakitham-infographics.js',
  './kaakitham-video-export.js',
  './kaakitham-theme-engine.js',
  './kaakitham-watermark-studio.js',
  './kaakitham-text-to-slides.js',
  './kaakitham-diagram-builder.js',
  './kaakitham-platform-opt.js',
  './kaakitham-adobe-scanner.js',
  './kaakitham-studio-hub.js',
  './kaakitham-platform-opt.css',
  './kaakitham-3d-tricks.js',
  './kaakitham-cinema-tricks.js',
  './kaakitham-ai-deck.js',
  './kaakitham-ppt-media3d.js'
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

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  const SHARE_INBOX_CACHE = 'kaakitham-share-inbox-v1';
  const allowed = new Set([STATIC_CACHE, RUNTIME_CACHE, SHARE_INBOX_CACHE, 'kaakitham-ml-models-v1']);
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.map((k) => (allowed.has(k) ? null : caches.delete(k)))))
      .then(() => self.clients.claim())
  );
});

const SHARE_INBOX_CACHE = 'kaakitham-share-inbox-v1';

async function handleShareTargetPost(req) {
  try {
    const formData = await req.formData();
    const cache = await caches.open(SHARE_INBOX_CACHE);
    const oldKeys = await cache.keys();
    await Promise.all(oldKeys.map((k) => cache.delete(k)));

    const rawFiles = formData.getAll('files');
    const savedFiles = [];
    let idx = 0;
    for (const entry of rawFiles) {
      if (entry && typeof entry.arrayBuffer === 'function' && entry.size > 0) {
        const key = `./__kk_share__/file-${idx++}`;
        const buf = await entry.arrayBuffer();
        await cache.put(
          new Request(key),
          new Response(buf, {
            headers: {
              'Content-Type': entry.type || 'application/octet-stream',
              'X-File-Name': encodeURIComponent(entry.name || `shared-${idx}`)
            }
          })
        );
        savedFiles.push({
          key,
          name: entry.name || `shared-${idx}`,
          type: entry.type || 'application/octet-stream',
          size: entry.size || buf.byteLength
        });
      }
    }

    const meta = {
      title: String(formData.get('title') || ''),
      text: String(formData.get('text') || ''),
      url: String(formData.get('url') || ''),
      files: savedFiles,
      ts: Date.now()
    };
    await cache.put(
      new Request('./__kk_share__/meta.json'),
      new Response(JSON.stringify(meta), {
        headers: { 'Content-Type': 'application/json' }
      })
    );
  } catch (_) {}
  return Response.redirect('./index.html?shared=1', 303);
}

self.addEventListener("fetch", (event) => { /* v88 localhost bypass */ if (self.location.hostname === "127.0.0.1" || self.location.hostname === "localhost") return;
  const req = event.request;
  let url;
  try {
    url = new URL(req.url);
  } catch (_) {
    return;
  }
  if (req.method === 'POST' && url.origin === self.location.origin && url.searchParams.get('share_target') === '1') {
    event.respondWith(handleShareTargetPost(req));
    return;
  }
  if (req.method !== 'GET') return;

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

  // Network-first with cache fallback for same-origin workspace assets so updates appear immediately
  if (url.origin === self.location.origin) {
    const isAppCode = req.mode === 'navigate' || /\.(html|js|css|json)$/i.test(url.pathname);
    const netFetch = isAppCode ? fetch(req.url, { cache: 'no-cache' }) : fetch(req);
    event.respondWith(
      netFetch
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() =>
          caches.match(req, { ignoreSearch: true }).then((cached) => {
            if (cached) return cached;
            return req.mode === 'navigate'
              ? caches.match('./index.html', { ignoreSearch: true }).then((c) => c || caches.match('./', { ignoreSearch: true }))
              : undefined;
          })
        )
    );
  }
});

self.addEventListener('sync', (event) => {
  if (event.tag === 'kaakitham-v1-8-0-drive42') {
    event.waitUntil(
      caches.open(STATIC_CACHE).then((cache) =>
        Promise.allSettled(CORE_ASSETS.map((url) => fetch(url).then((res) => (res && res.ok ? cache.put(url, res) : null)).catch(() => null)))
      )
    );
  }
});

self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'kaakitham-v1-8-0-drive42') {
    event.waitUntil(
      caches.open(STATIC_CACHE).then((cache) =>
        Promise.allSettled(CORE_ASSETS.map((url) => fetch(url, { cache: 'no-cache' }).then((res) => (res && res.ok ? cache.put(url, res) : null)).catch(() => null)))
      )
    );
  }
});

self.addEventListener('push', (event) => {
  let payload = { title: 'Kaakitham Studio', body: 'Your document workspace is ready.' };
  try {
    if (event.data) payload = Object.assign(payload, event.data.json());
  } catch (_) {}
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: './icons/icon-192.png',
      badge: './icons/icon-192.png'
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      if (clientList.length > 0) return clientList[0].focus();
      return self.clients.openWindow('./index.html');
    })
  );
});