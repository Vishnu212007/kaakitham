/*!
 * Kaakitham Cross-Platform & Mobile-First Runtime Optimizer (v2.1)
 * Targets: Android (Chrome/Samsung), iOS/iPadOS Safari, Windows, macOS
 * Automatically handles:
 *   1. Universal Android / Google Drive File-Type Sniffer (fixes "Unsupported file type"
 *      when Android Drive/WhatsApp hands over .docx / .pptx / .pdf files without extensions!).
 *   2. PPT Fullscreen Present Mode Fixer: fixes horizontal clipping on portrait phones,
 *      re-scales on fullscreen/orientation/resize, adds Rotate 90deg Landscape toggle & swipes!
 *   3. OS, Touch & Phone Viewport Detection + Dynamic Visual Viewport Sync (--kk-vh).
 *   4. Phone Floating-Pill Declutter (AI FAB + Tools mini-drawer) & Collapsible PPT Ribbon.
 *   5. Phone AI Copilot Full-Screen Sheet Adapter, Cinema Presenter Swipes & Diagram Touch Bridge.
 */
(function (global) {
  'use strict';

  if (global.__kaakithamPlatformOptLoaded) return;
  global.__kaakithamPlatformOptLoaded = true;

  const isPhoneWidth = () => window.innerWidth <= 768;

  // =========================================================================
  // 1. UNIVERSAL ANDROID / GOOGLE DRIVE FILE EXTENSION & MAGIC-BYTE SNIFFER
  //    Fixes "Unsupported file type: Document from Vishnu" / "VISHNU S"
  // =========================================================================
  const KNOWN_EXT_RE = /\.(docx|doc|pptx|ppt|pdf|xlsx|xls|zip|png|jpe?g|webp|gif|bmp|svg|txt|md|html?|rtf|csv|mp4|webm|mov)$/i;

  const MIME_TO_EXT = {
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
    'application/msword': '.doc',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation': '.pptx',
    'application/vnd.ms-powerpoint': '.ppt',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
    'application/pdf': '.pdf',
    'application/zip': '.zip',
    'image/png': '.png',
    'image/jpeg': '.jpg',
    'image/webp': '.webp',
    'text/plain': '.txt',
    'text/html': '.html',
    'application/rtf': '.rtf'
  };

  const EXT_TO_MIME = {
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.doc': 'application/msword',
    '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    '.ppt': 'application/vnd.ms-powerpoint',
    '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    '.pdf': 'application/pdf',
    '.zip': 'application/zip',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.webp': 'image/webp',
    '.txt': 'text/plain',
    '.html': 'text/html'
  };

  async function sniffExtensionFromBytes(file) {
    try {
      const sliceSize = Math.min(file.size || 0, 131072); // 128 KB
      if (sliceSize < 4) return null;
      const buf = await file.slice(0, sliceSize).arrayBuffer();
      const bytes = new Uint8Array(buf);

      // %PDF-
      if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
        return '.pdf';
      }
      // PNG
      if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47) {
        return '.png';
      }
      // JPEG
      if (bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) {
        return '.jpg';
      }
      // WEBP (RIFF....WEBP)
      if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
          bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
        return '.webp';
      }
      // OLE2 legacy Office (.doc / .ppt)
      if (bytes[0] === 0xD0 && bytes[1] === 0xCF && bytes[2] === 0x11 && bytes[3] === 0xE0) {
        return '.doc';
      }
      // ZIP / OOXML (PK\x03\x04) — inspect entry names across header & end-of-central-directory
      if (bytes[0] === 0x50 && bytes[1] === 0x4B && (bytes[2] === 0x03 || bytes[2] === 0x05)) {
        const decodeAscii = (arr) => {
          let s = '';
          for (let i = 0; i < arr.length; i++) {
            const c = arr[i];
            s += (c >= 32 && c <= 126) ? String.fromCharCode(c) : ' ';
          }
          return s;
        };
        let text = decodeAscii(bytes);
        // Also scan tail of ZIP (Central Directory has all filenames even if first entries are compressed media)
        if (file.size > sliceSize) {
          const tailStart = Math.max(0, file.size - 65536);
          const tailBuf = await file.slice(tailStart, file.size).arrayBuffer();
          text += ' ' + decodeAscii(new Uint8Array(tailBuf));
        }
        if (text.includes('word/document.xml') || text.includes('word/styles.xml') || text.includes('word/_rels')) {
          return '.docx';
        }
        if (text.includes('ppt/presentation.xml') || text.includes('ppt/slides/')) {
          return '.pptx';
        }
        if (text.includes('xl/workbook.xml') || text.includes('xl/worksheets/')) {
          return '.xlsx';
        }
        return '.zip';
      }
      // Plain text / HTML fallback
      const headStr = new TextDecoder('utf-8', { fatal: false }).decode(bytes.slice(0, 512)).trim();
      if (/^<!doctype html|^<html/i.test(headStr)) return '.html';
      if (/^\{\\rtf/i.test(headStr)) return '.rtf';
    } catch (_) {}
    return null;
  }

  async function normalizeAndroidFile(file) {
    if (!file || KNOWN_EXT_RE.test(file.name || '')) return { file, changed: false };

    let ext = null;
    const mime = (file.type || '').toLowerCase().split(';')[0].trim();
    if (mime && MIME_TO_EXT[mime] && mime !== 'application/zip') {
      ext = MIME_TO_EXT[mime];
    }
    if (!ext) {
      ext = await sniffExtensionFromBytes(file);
    }
    if (!ext) return { file, changed: false };

    const cleanBase = (file.name || 'document').replace(/[.\s]+$/, '') || 'document';
    const newName = cleanBase + ext;
    const newMime = EXT_TO_MIME[ext] || file.type || 'application/octet-stream';
    const wrapped = new File([file], newName, { type: newMime, lastModified: file.lastModified || Date.now() });
    console.info(`[KaakithamPlatformOpt] Normalized extensionless file "${file.name}" -> "${newName}" (${newMime})`);
    return { file: wrapped, changed: true };
  }

  function bindUniversalFileSniffer() {
    document.addEventListener('change', (e) => {
      const input = e.target;
      if (!input || input.tagName !== 'INPUT' || input.type !== 'file') return;
      if (input.dataset.kkSniffBypass === '1') {
        delete input.dataset.kkSniffBypass;
        return;
      }
      const files = input.files ? Array.from(input.files) : [];
      if (!files.length) return;

      const needsSniff = files.some((f) => !KNOWN_EXT_RE.test(f.name || ''));
      if (!needsSniff) return;

      // Pause this change event while we inspect magic bytes, then re-fire cleanly
      e.stopImmediatePropagation();
      e.preventDefault();

      Promise.all(files.map(normalizeAndroidFile)).then((results) => {
        try {
          const dt = new DataTransfer();
          results.forEach((r) => dt.items.add(r.file));
          input.files = dt.files;
        } catch (err) {
          console.warn('[KaakithamPlatformOpt] DataTransfer fallback:', err);
        }
        input.dataset.kkSniffBypass = '1';
        input.dispatchEvent(new Event('change', { bubbles: true }));
      });
    }, true);
  }

  // =========================================================================
  // 2. PPT FULLSCREEN PRESENT MODE FIXER (ZERO CLIPPING + ROTATE 90° + SWIPE)
  // =========================================================================
  let presentRotated = false;

  function rescalePresentSlide() {
    const ov = document.getElementById('kkt-ppt-present');
    document.body.classList.toggle('kk-present-open', !!ov);
    if (!ov) {
      presentRotated = false;
      return;
    }

    const stage = ov.querySelector('.kkt-ppt-present-stage');
    const slide = stage && stage.firstElementChild;
    if (!stage || !slide) return;

    const vw = (window.visualViewport && window.visualViewport.width) || window.innerWidth;
    const vh = (window.visualViewport && window.visualViewport.height) || window.innerHeight;

    const natW = parseFloat(slide.style.width) || slide.offsetWidth || 960;
    const natH = parseFloat(slide.style.height) || slide.offsetHeight || 540;

    // Leave clean room for HUD pill at bottom
    const padX = presentRotated ? 68 : 14;
    const padY = presentRotated ? 14 : 76;
    const availW = Math.max(180, vw - padX);
    const availH = Math.max(180, vh - padY);

    let scale;
    if (presentRotated) {
      // Slide rotated 90deg: natW spans availH, natH spans availW
      scale = Math.min(availH / natW, availW / natH);
      slide.style.transform = `rotate(90deg) scale(${scale.toFixed(4)})`;
    } else {
      scale = Math.min(availW / natW, availH / natH);
      slide.style.transform = `scale(${scale.toFixed(4)})`;
    }
    slide.style.transformOrigin = 'center center';
    slide.style.flexShrink = '0';
    slide.style.maxWidth = 'none';
    slide.style.maxHeight = 'none';

    // Inject Rotate 90deg button into HUD for phones/tablets
    const hud = ov.querySelector('.kkt-ppt-present-hud');
    if (hud && !hud.querySelector('#kk-present-rotate-btn')) {
      const rotBtn = document.createElement('button');
      rotBtn.id = 'kk-present-rotate-btn';
      rotBtn.type = 'button';
      rotBtn.title = 'Rotate 90\u00B0 for Fullscreen Landscape';
      rotBtn.textContent = '\u27F3 Rotate';
      rotBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        presentRotated = !presentRotated;
        rotBtn.style.background = presentRotated ? '#2563eb' : '';
        rotBtn.style.color = presentRotated ? '#fff' : '';
        rescalePresentSlide();
      });
      hud.appendChild(rotBtn);
    }
  }

  function bindPptPresentEnhancer() {
    let sx = 0, sy = 0, active = false;

    document.addEventListener('touchstart', (e) => {
      const ov = document.getElementById('kkt-ppt-present');
      if (!ov || e.touches.length !== 1) return;
      if (e.target.closest('.kkt-ppt-present-hud')) return;
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
      active = true;
    }, { passive: true });

    document.addEventListener('touchend', (e) => {
      if (!active) return;
      active = false;
      const ov = document.getElementById('kkt-ppt-present');
      if (!ov) return;
      const t = e.changedTouches[0];
      if (!t) return;
      const dx = t.clientX - sx;
      const dy = t.clientY - sy;
      // When rotated 90deg, swipe up/down navigates slides; normally swipe left/right
      const primary = presentRotated ? dy : dx;
      const cross = presentRotated ? dx : dy;
      if (Math.abs(primary) > 48 && Math.abs(primary) > Math.abs(cross) * 1.4) {
        const btns = Array.from(ov.querySelectorAll('.kkt-ppt-present-hud button'));
        const target = primary < 0
          ? btns.find((b) => /next/i.test(b.textContent || ''))
          : btns.find((b) => /prev/i.test(b.textContent || ''));
        if (target) target.click();
      }
    }, { passive: true });

    document.addEventListener('fullscreenchange', () => {
      setTimeout(rescalePresentSlide, 80);
      setTimeout(rescalePresentSlide, 260);
    });
    window.addEventListener('orientationchange', () => {
      setTimeout(rescalePresentSlide, 140);
      setTimeout(rescalePresentSlide, 380);
    });
  }

  // =========================================================================
  // 3. PLATFORM & DEVICE DETECTION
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

    const candidates = document.querySelectorAll('button, [role="button"]');
    candidates.forEach((el) => {
      if (el.id === 'kk-mob-quick-fab' || el.closest('#kk-mob-quick-sheet') || el.closest('#kkt-ppt-present') || el.closest('#kk-adobe-scan-ov')) return;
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
      if (pptActive && !wasActive && !ribbon.dataset.kkMobInit) {
        ribbon.dataset.kkMobInit = '1';
        ribbon.classList.add('kk-mob-ribbon-collapsed');
        btn.textContent = '\u25BC';
      }
    }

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
      if (el.id === 'kk-hub-menu' || el.id === 'kk-mob-quick-sheet' || el.id === 'kkt-ppt-present' || el.id === 'kk-adobe-scan-ov') continue;
      const txt = el.textContent || '';
      if (txt.includes('Kaakitham AI Copilot') && txt.includes('Smart Local')) {
        el.classList.toggle('kk-mob-copilot-panel', mobile);
        break;
      }
    }
  }

  // =========================================================================
  // 7. CINEMA PRESENTER SWIPES, DIAGRAM TOUCH BRIDGE & PLATFORM SHORTCUTS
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
        const btn = dx < 0 ? document.getElementById('kkPresNext') : document.getElementById('kkPresPrev');
        if (btn) btn.click();
      }
    }, { passive: true });
  }

  function bindDiagramTouchBridge() {
    const fireMouse = (type, touch, target) => {
      if (!touch || !target) return;
      target.dispatchEvent(new MouseEvent(type, {
        bubbles: true, cancelable: true, clientX: touch.clientX, clientY: touch.clientY, button: 0
      }));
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
  // 8. THROTTLED DOM WATCHER & INIT
  // =========================================================================
  let rafPending = false;
  function scheduleMobileSync() {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      rescalePresentSlide();
      syncPptMobileState();
      optimizeFloatingPillsForPhone();
      adaptAiCopilotForPhone();
    });
  }

  function init() {
    const info = detectPlatform();
    ensureMobileMetaTags();
    syncViewportHeight();
    bindUniversalFileSniffer();
    bindPptPresentEnhancer();

    window.addEventListener('resize', () => {
      syncViewportHeight();
      scheduleMobileSync();
    });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', () => {
        syncViewportHeight();
        rescalePresentSlide();
      });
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

    console.info(`[KaakithamPlatformOpt v2.1] Active (${info.os.toUpperCase()}, mobile=${isPhoneWidth()}): Drive File Sniffer + PPT Present Fix + Mobile UI.`);
  }

  global.KaakithamPlatformOpt = {
    detect: detectPlatform,
    syncViewport: syncViewportHeight,
    syncMobile: scheduleMobileSync,
    rescalePresent: rescalePresentSlide,
    normalizeFile: normalizeAndroidFile
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);