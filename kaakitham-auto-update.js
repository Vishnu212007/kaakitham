/*!
 * Kaakitham Studio ? TWA / PWA Auto-Updater & Cache Buster (v1.0.0)
 */
(function () {
  'use strict';
  if (window.__KAAKITHAM_AUTO_UPDATE_LOADED__) return;
  window.__KAAKITHAM_AUTO_UPDATE_LOADED__ = true;

  const RELOAD_GUARD_KEY = 'kk_sw_reloaded_ts';
  const PRESERVE_CACHES = new Set(['kaakitham-share-inbox-v1', 'kaakitham-ml-models-v1']);
  const isLocalDev = location.hostname === 'localhost' || location.hostname === '127.0.0.1';

  async function forceUpdate() {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister().catch(() => {})));
      }
      if (window.caches) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => (PRESERVE_CACHES.has(k) ? null : caches.delete(k).catch(() => {}))));
      }
    } catch (_) {}
    const url = new URL(location.href);
    url.searchParams.delete('refresh');
    url.searchParams.set('v', String(Date.now()));
    location.replace(url.toString());
  }

  window.kaakithamForceUpdate = forceUpdate;

  try {
    if (new URLSearchParams(location.search).get('refresh') === '1') {
      forceUpdate();
      return;
    }
  } catch (_) {}

  if (!('serviceWorker' in navigator) || isLocalDev || location.protocol !== 'https:') return;

  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return;
    try {
      const last = Number(sessionStorage.getItem(RELOAD_GUARD_KEY) || '0');
      if (Date.now() - last < 15000) return;
      sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
    } catch (_) {}
    refreshing = true;
    location.reload();
  });

  function checkForUpdate(reg) {
    if (!reg || !navigator.onLine) return;
    try { reg.update().catch(() => {}); } catch (_) {}
  }

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        checkForUpdate(reg);
        if (reg.waiting) {
          try { reg.waiting.postMessage({ type: 'SKIP_WAITING' }); } catch (_) {}
        }
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) {
              try { nw.postMessage({ type: 'SKIP_WAITING' }); } catch (_) {}
            }
          });
        });
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') checkForUpdate(reg);
        });
        setInterval(() => checkForUpdate(reg), 5 * 60 * 1000);
      })
      .catch(() => {});
  });
})();
