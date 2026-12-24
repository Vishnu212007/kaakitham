/*!
 * Kaakitham Cross-Platform Runtime Optimizer (Windows, Apple macOS/iOS/iPadOS, Android)
 * Automatically handles:
 *   1. OS & Touch Detection (sets data-kk-os="windows|macos|ios|android" + data-kk-touch="1|0").
 *   2. Apple/Android PWA Meta Injection (viewport-fit=cover, apple-mobile-web-app-capable).
 *   3. Dynamic Viewport Sync (--kk-vh updated via visualViewport for mobile virtual keyboards).
 *   4. Cinema Presenter Touch Swipe Gestures (Swipe Left = Next Slide, Swipe Right = Prev Slide).
 *   5. Diagram Builder Touch & Apple Pencil Node Dragging (touch -> mouse bridge on #kkDgSvg).
 *   6. macOS Cmd (⌘) Shortcut Mirroring & Mobile Video Recorder Graceful Guidance.
 */
(function (global) {
  'use strict';

  if (global.__kaakithamPlatformOptLoaded) return;
  global.__kaakithamPlatformOptLoaded = true;

  // =========================================================================
  // 1. PLATFORM & DEVICE DETECTION
  // =========================================================================
  function detectPlatform() {
    const ua = navigator.userAgent || '';
    const plat = navigator.platform || '';
    const isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);

    let os = 'windows';
    if (/iPad|iPhone|iPod/i.test(ua) || (plat === 'MacIntel' && navigator.maxTouchPoints > 1)) {
      os = 'ios';
    } else if (/Android/i.test(ua)) {
      os = 'android';
    } else if (/Mac/i.test(plat) || /Macintosh/i.test(ua)) {
      os = 'macos';
    } else if (/Win/i.test(plat) || /Windows/i.test(ua)) {
      os = 'windows';
    }

    const root = document.documentElement;
    root.setAttribute('data-kk-os', os);
    root.setAttribute('data-kk-touch', isTouch ? '1' : '0');
    return { os, isTouch };
  }

  // =========================================================================
  // 2. APPLE & ANDROID VIEWPORT / PWA META OPTIMIZATION
  // =========================================================================
  function ensureMobileMetaTags() {
    let vp = document.querySelector('meta[name="viewport"]');
    if (vp) {
      const content = vp.getAttribute('content') || '';
      if (!content.includes('viewport-fit=cover')) {
        vp.setAttribute('content', content + ', viewport-fit=cover');
      }
    }

    const addMeta = (name, content) => {
      if (!document.querySelector(`meta[name="${name}"]`)) {
        const m = document.createElement('meta');
        m.name = name;
        m.content = content;
        document.head.appendChild(m);
      }
    };

    addMeta('apple-mobile-web-app-capable', 'yes');
    addMeta('apple-mobile-web-app-status-bar-style', 'black-translucent');
    addMeta('mobile-web-app-capable', 'yes');
    addMeta('format-detection', 'telephone=no');
  }

  // =========================================================================
  // 3. VISUAL VIEWPORT SYNC (ANDROID / iOS KEYBOARD & SAFARI TOOLBAR)
  // =========================================================================
  function syncViewportHeight() {
    const h = (window.visualViewport && window.visualViewport.height) || window.innerHeight;
    document.documentElement.style.setProperty('--kk-vh', Math.round(h) + 'px');
  }

  // =========================================================================
  // 4. TOUCH SWIPE GESTURES FOR CINEMA PRESENTER (iOS / iPadOS / ANDROID)
  // =========================================================================
  function bindPresenterSwipes() {
    let startX = 0, startY = 0, active = false;

    document.addEventListener('touchstart', e => {
      const pres = document.getElementById('kk-pres-overlay');
      if (!pres || !pres.classList.contains('open')) return;
      if (e.target.closest('.kk-pres-hud') || e.target.closest('#kk-pres-grid')) return;
      if (e.touches.length !== 1) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      active = true;
    }, { passive: true });

    document.addEventListener('touchend', e => {
      if (!active) return;
      active = false;
      const pres = document.getElementById('kk-pres-overlay');
      if (!pres || !pres.classList.contains('open')) return;
      const t = e.changedTouches[0];
      if (!t) return;
      const dx = t.clientX - startX;
      const dy = t.clientY - startY;

      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        const btn = dx < 0
          ? document.getElementById('kkPresNext')
          : document.getElementById('kkPresPrev');
        if (btn) btn.click();
      }
    }, { passive: true });
  }

  // =========================================================================
  // 5. TOUCH & APPLE PENCIL DRAG BRIDGE FOR DIAGRAM BUILDER (#kkDgSvg)
  // =========================================================================
  function bindDiagramTouchBridge() {
    const fireMouse = (type, touch, target) => {
      if (!touch || !target) return;
      const ev = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: touch.clientX,
        clientY: touch.clientY,
        button: 0
      });
      target.dispatchEvent(ev);
    };

    document.addEventListener('touchstart', e => {
      const svg = e.target && e.target.closest && e.target.closest('#kkDgSvg');
      if (!svg || e.touches.length !== 1) return;
      e.preventDefault();
      fireMouse('mousedown', e.touches[0], e.target);
    }, { passive: false });

    document.addEventListener('touchmove', e => {
      const svg = e.target && e.target.closest && e.target.closest('#kkDgSvg');
      if (!svg || e.touches.length !== 1) return;
      e.preventDefault();
      fireMouse('mousemove', e.touches[0], svg);
    }, { passive: false });

    document.addEventListener('touchend', e => {
      const svg = e.target && e.target.closest && e.target.closest('#kkDgSvg');
      if (!svg) return;
      fireMouse('mouseup', e.changedTouches[0], window);
    }, { passive: true });
  }

  // =========================================================================
  // 6. macOS Cmd (⌘) SHORTCUTS & MOBILE VIDEO FALLBACK GUIDANCE
  // =========================================================================
  function bindPlatformShortcuts(info) {
    // On macOS, allow Cmd+Shift+Enter to launch Cinema Presenter cleanly
    if (info.os === 'macos') {
      document.addEventListener('keydown', e => {
        if (e.metaKey && e.shiftKey && e.key === 'Enter' && global.KaakithamPresenter) {
          e.preventDefault();
          global.KaakithamPresenter.open();
        }
      });
    }

    // On iOS/Android where getDisplayMedia is unsupported, give a clear helpful hint
    if (info.os === 'ios' || info.os === 'android') {
      const obs = new MutationObserver(() => {
        const note = document.querySelector('#kk-vid-modal-overlay .kk-vid-note');
        if (note && !note.dataset.kkMobilePatched) {
          note.dataset.kkMobilePatched = '1';
          if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
            note.innerHTML = '<strong>Mobile Notice:</strong> Mobile Safari/Chrome restricts live tab video recording. Use <strong>▶ Cinema Present → ⬇ HTML</strong> to export a standalone animated deck, or record with your phone\'s built-in Screen Recorder while in Fullscreen Presenter.';
          }
        }
      });
      obs.observe(document.body, { childList: true, subtree: true });
    }
  }

  // =========================================================================
  // 7. INIT
  // =========================================================================
  function init() {
    const info = detectPlatform();
    ensureMobileMetaTags();
    syncViewportHeight();
    window.addEventListener('resize', syncViewportHeight);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', syncViewportHeight);
    }
    bindPresenterSwipes();
    bindDiagramTouchBridge();
    bindPlatformShortcuts(info);
    console.info(`[KaakithamPlatformOpt] Optimized for ${info.os.toUpperCase()} (touch=${info.isTouch}).`);
  }

  global.KaakithamPlatformOpt = { detect: detectPlatform, syncViewport: syncViewportHeight };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);