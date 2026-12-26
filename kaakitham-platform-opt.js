/*!
 * Kaakitham Cross-Platform & Mobile-First Runtime Optimizer (v2.0)
 * Targets: Android (Chrome/Samsung), iOS/iPadOS Safari, Windows, macOS
 * Automatically handles:
 *   1. OS, Touch & Phone Viewport Detection (data-kk-os, data-kk-touch, data-kk-mobile).
 *   2. Apple/Android PWA Meta Injection (viewport-fit=cover, apple-mobile-web-app-capable).
 *   3. Dynamic Visual Viewport Sync (--kk-vh synced with mobile virtual keyboard).
 *   4. Phone Floating-Pill Declutter: compacts AI Copilot FAB & tucks Magic Tidy / Deck Doctor /
 *      Zoom pills into a single non-overlapping "Tools" mini-button on phones (<= 768px).
 *   5. Phone PPT Workspace Enhancer: detects active PPT mode, injects Collapse/Expand Ribbon
 *      toggle, adds swipe-left/right slide navigation on the canvas, and auto-refits slide scale.
 *   6. Phone AI Copilot Full-Screen Sheet Adapter (prevents keyboard squish).
 *   7. Cinema Presenter Swipes, Diagram Builder Touch Drag Bridge, and macOS Cmd Shortcuts.
 */
(function (global) {
  'use strict';

  if (global.__kaakithamPlatformOptLoaded) return;
  global.__kaakithamPlatformOptLoaded = true;

  const isPhoneWidth = () => window.innerWidth <= 768;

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
    root.setAttribute('data-kk-mobile', isPhoneWidth() ? '1' : '0');
    return { os, isTouch };
  }

  // =========================================================================
  // 2. APPLE & ANDROID VIEWPORT / PWA META OPTIMIZATION
  // =========================================================================
  function ensureMobileMetaTags() {
    const vp = document.querySelector('meta[name="viewport"]');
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
  // 3. VISUAL VIEWPORT SYNC (ANDROID / iOS KEYBOARD & BROWSER BARS)
  // =========================================================================
  function syncViewportHeight() {
    const h = (window.visualViewport && window.visualViewport.height) || window.innerHeight;
    document.documentElement.style.setProperty('--kk-vh', Math.round(h) + 'px');
    document.documentElement.setAttribute('data-kk-mobile', isPhoneWidth() ? '1' : '0');
  }

  // =========================================================================
  // 4. PHONE FLOATING-PILL DECLUTTER & QUICK-TOOLS MINI DRAWER (<= 768px)
  // =========================================================================
  let hiddenPills = [];

  function ensureQuickToolsDrawer() {
    if (!isPhoneWidth()) {
      const fab = document.getElementById('kk-mob-quick-fab');
      const sheet = document.getElementById('kk-mob-quick-sheet');
      if (fab) fab.style.display = 'none';
      if (sheet) sheet.classList.remove('open');
      return;
    }

    let fab = document.getElementById('kk-mob-quick-fab');
    let sheet = document.getElementById('kk-mob-quick-sheet');

    if (!fab) {
      fab = document.createElement('button');
      fab.id = 'kk-mob-quick-fab';
      fab.type = 'button';
      fab.textContent = '\u2699 Tools';
      fab.addEventListener('click', (e) => {
        e.stopPropagation();
        if (sheet) sheet.classList.toggle('open');
      });
      document.body.appendChild(fab);
    }

    if (!sheet) {
      sheet = document.createElement('div');
      sheet.id = 'kk-mob-quick-sheet';
      document.body.appendChild(sheet);
      document.addEventListener('click', (e) => {
        if (!sheet.contains(e.target) && e.target !== fab) {
          sheet.classList.remove('open');
        }
      });
    }

    // Rebuild sheet buttons from hidden floating pills
    sheet.innerHTML = '';
    const seen = new Set();
    hiddenPills.forEach((pill) => {
      if (!document.body.contains(pill)) return;
      const label = (pill.textContent || '').replace(/\s+/g, ' ').trim();
      if (!label || seen.has(label)) return;
      seen.add(label);

      const item = document.createElement('button');
      item.type = 'button';
      item.textContent = label;
      item.addEventListener('click', () => {
        sheet.classList.remove('open');
        pill.click();
      });
      sheet.appendChild(item);
    });

    fab.style.display = seen.size > 0 ? 'inline-flex' : 'none';
  }

  function optimizeFloatingPillsForPhone() {
    const mobile = isPhoneWidth();
    hiddenPills = [];

    // Scan fixed bottom buttons/pills across the page
    const candidates = document.querySelectorAll('button, [role="button"]');
    candidates.forEach((el) => {
      if (el.id === 'kk-mob-quick-fab' || el.closest('#kk-mob-quick-sheet')) return;
      const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!txt || txt.length > 32) return;

      const isSecondaryPill = /^(Magic Tidy|Deck Doctor|Zoom:\s*.*|Clean Blank)/i.test(txt);
      const isAiCopilotFab = /^(\+\s*)?AI Copilot$/i.test(txt) || el.dataset.kkMobAiFab === '1';

      if (isSecondaryPill) {
        const cs = window.getComputedStyle(el);
        const isFloating = cs.position === 'fixed' || (el.parentElement && window.getComputedStyle(el.parentElement).position === 'fixed');
        if (isFloating || el.classList.contains('kk-mob-hidden-pill')) {
          if (mobile) {
            el.classList.add('kk-mob-hidden-pill');
            hiddenPills.push(el);
          } else {
            el.classList.remove('kk-mob-hidden-pill');
          }
        }
      } else if (isAiCopilotFab) {
        const cs = window.getComputedStyle(el);
        if (cs.position === 'fixed' || el.dataset.kkMobAiFab === '1') {
          el.dataset.kkMobAiFab = '1';
          if (mobile) {
            el.classList.add('kk-mob-ai-fab');
            if (!el.dataset.kkOrigLabel) el.dataset.kkOrigLabel = txt;
            el.textContent = '\u2728 AI';
          } else {
            el.classList.remove('kk-mob-ai-fab');
            if (el.dataset.kkOrigLabel) el.textContent = el.dataset.kkOrigLabel;
          }
        }
      }
    });

    ensureQuickToolsDrawer();
  }

  // =========================================================================
  // 5. PHONE PPT WORKSPACE ENHANCER (COLLAPSIBLE RIBBON + SWIPE + AUTO-FIT)
  // =========================================================================
  function syncPptMobileState() {
    const pptRoot = document.getElementById('kkt-ppt-root');
    const pptActive = !!(pptRoot && window.getComputedStyle(pptRoot).display !== 'none');
    const wasActive = document.body.classList.contains('kk-mob-ppt-active');

    document.body.classList.toggle('kk-mob-ppt-active', pptActive && isPhoneWidth());

    // Inject Collapse/Expand Ribbon toggle on #kk-ms-ppt-ribbon for phones
    const ribbon = document.getElementById('kk-ms-ppt-ribbon');
    if (ribbon && isPhoneWidth()) {
      let btn = document.getElementById('kk-mob-ribbon-toggle');
      if (!btn) {
        btn = document.createElement('button');
        btn.id = 'kk-mob-ribbon-toggle';
        btn.type = 'button';
        btn.title = 'Toggle Ribbon';
        btn.textContent = '\u25B2';
        btn.addEventListener('click', () => {
          const collapsed = ribbon.classList.toggle('kk-mob-ribbon-collapsed');
          btn.textContent = collapsed ? '\u25BC' : '\u25B2';
          setTimeout(() => window.dispatchEvent(new Event('resize')), 60);
        });
        ribbon.appendChild(btn);
      }
      // Start with ribbon collapsed on phones when entering PPT mode so slide gets max height
      if (pptActive && !wasActive && !ribbon.dataset.kkMobInit) {
        ribbon.dataset.kkMobInit = '1';
        ribbon.classList.add('kk-mob-ribbon-collapsed');
        btn.textContent = '\u25BC';
      }
    }

    // Trigger slide auto-fit resize when entering PPT mode on mobile
    if (pptActive && !wasActive && isPhoneWidth()) {
      setTimeout(() => window.dispatchEvent(new Event('resize')), 120);
      setTimeout(() => window.dispatchEvent(new Event('resize')), 380);
    }
  }

  function bindPptStageSwipes() {
    let sx = 0, sy = 0, tracking = false;

    document.addEventListener('touchstart', (e) => {
      if (!isPhoneWidth() || e.touches.length !== 1) return;
      const stage = e.target && e.target.closest && e.target.closest('#kkt-ppt-root .kkt-ppt-scroll');
      if (!stage) return;
      if (e.target.closest('[contenteditable="true"], input, textarea, .kkt-ppt-obj')) return;
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
      tracking = true;
    }, { passive: true });

    document.addEventListener('touchend', (e) => {
      if (!tracking) return;
      tracking = false;
      const t = e.changedTouches[0];
      if (!t) return;
      const dx = t.clientX - sx;
      const dy = t.clientY - sy;
      if (Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.6) {
        const thumbs = Array.from(document.querySelectorAll('#kkt-ppt-root .kkt-ppt-thumb'));
        const curIdx = thumbs.findIndex((el) => el.classList.contains('kkt-ppt-thumb-active'));
        if (curIdx >= 0) {
          const nextIdx = dx < 0 ? curIdx + 1 : curIdx - 1;
          if (thumbs[nextIdx]) {
            thumbs[nextIdx].click();
            thumbs[nextIdx].scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
          }
        }
      }
    }, { passive: true });
  }

  // =========================================================================
  // 6. PHONE AI COPILOT FULL-SCREEN SHEET ADAPTER
  // =========================================================================
  function adaptAiCopilotForPhone() {
    const mobile = isPhoneWidth();
    const panels = document.querySelectorAll('div, aside, section');
    for (let i = 0; i < panels.length; i++) {
      const el = panels[i];
      if (el.children.length < 2) continue;
      const cs = window.getComputedStyle(el);
      if (cs.position !== 'fixed') continue;
      if (el.id === 'kk-hub-menu' || el.id === 'kk-mob-quick-sheet') continue;
      const txt = el.textContent || '';
      if (txt.includes('Kaakitham AI Copilot') && txt.includes('Smart Local')) {
        el.classList.toggle('kk-mob-copilot-panel', mobile);
        break;
      }
    }
  }

  // =========================================================================
  // 7. TOUCH SWIPE GESTURES FOR CINEMA PRESENTER (iOS / iPadOS / ANDROID)
  // =========================================================================
  function bindPresenterSwipes() {
    let startX = 0, startY = 0, active = false;

    document.addEventListener('touchstart', (e) => {
      const pres = document.getElementById('kk-pres-overlay');
      if (!pres || !pres.classList.contains('open')) return;
      if (e.target.closest('.kk-pres-hud') || e.target.closest('#kk-pres-grid')) return;
      if (e.touches.length !== 1) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      active = true;
    }, { passive: true });

    document.addEventListener('touchend', (e) => {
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
  // 8. TOUCH & APPLE PENCIL DRAG BRIDGE FOR DIAGRAM BUILDER (#kkDgSvg)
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

    document.addEventListener('touchstart', (e) => {
      const svg = e.target && e.target.closest && e.target.closest('#kkDgSvg');
      if (!svg || e.touches.length !== 1) return;
      e.preventDefault();
      fireMouse('mousedown', e.touches[0], e.target);
    }, { passive: false });

    document.addEventListener('touchmove', (e) => {
      const svg = e.target && e.target.closest && e.target.closest('#kkDgSvg');
      if (!svg || e.touches.length !== 1) return;
      e.preventDefault();
      fireMouse('mousemove', e.touches[0], svg);
    }, { passive: false });

    document.addEventListener('touchend', (e) => {
      const svg = e.target && e.target.closest && e.target.closest('#kkDgSvg');
      if (!svg) return;
      fireMouse('mouseup', e.changedTouches[0], window);
    }, { passive: true });
  }

  // =========================================================================
  // 9. macOS Cmd SHORTCUTS & MOBILE VIDEO FALLBACK GUIDANCE
  // =========================================================================
  function bindPlatformShortcuts(info) {
    if (info.os === 'macos') {
      document.addEventListener('keydown', (e) => {
        if (e.metaKey && e.shiftKey && e.key === 'Enter' && global.KaakithamPresenter) {
          e.preventDefault();
          global.KaakithamPresenter.open();
        }
      });
    }

    if (info.os === 'ios' || info.os === 'android') {
      const obs = new MutationObserver(() => {
        const note = document.querySelector('#kk-vid-modal-overlay .kk-vid-note');
        if (note && !note.dataset.kkMobilePatched) {
          note.dataset.kkMobilePatched = '1';
          if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
            note.innerHTML = '<strong>Mobile Notice:</strong> Mobile browsers restrict live tab video recording. Use <strong>\u25B6 Cinema Present \u2192 \u2B07 HTML</strong> to export a standalone animated deck, or record with your phone\'s built-in Screen Recorder while in Fullscreen Presenter.';
          }
        }
      });
      obs.observe(document.body, { childList: true, subtree: true });
    }
  }

  // =========================================================================
  // 10. THROTTLED DOM WATCHER & INIT
  // =========================================================================
  let rafPending = false;
  function scheduleMobileSync() {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      syncPptMobileState();
      optimizeFloatingPillsForPhone();
      adaptAiCopilotForPhone();
    });
  }

  function init() {
    const info = detectPlatform();
    ensureMobileMetaTags();
    syncViewportHeight();

    window.addEventListener('resize', () => {
      syncViewportHeight();
      scheduleMobileSync();
    });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', syncViewportHeight);
    }

    bindPresenterSwipes();
    bindPptStageSwipes();
    bindDiagramTouchBridge();
    bindPlatformShortcuts(info);

    scheduleMobileSync();
    setTimeout(scheduleMobileSync, 400);
    setTimeout(scheduleMobileSync, 1400);

    const domObs = new MutationObserver(scheduleMobileSync);
    domObs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });

    console.info(`[KaakithamPlatformOpt v2] Optimized for ${info.os.toUpperCase()} (touch=${info.isTouch}, mobile=${isPhoneWidth()}).`);
  }

  global.KaakithamPlatformOpt = {
    detect: detectPlatform,
    syncViewport: syncViewportHeight,
    syncMobile: scheduleMobileSync
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);