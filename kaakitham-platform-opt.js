/*!
 * Kaakitham Cross-Platform & Mobile-First Runtime Optimizer (v3.0 — Upgraded Old Buttons, Filterable Popular Tools & Dropzone Micro-UX)
 * Targets: Android (Chrome/Samsung), iOS/iPadOS Safari, Windows, macOS
 * Verified Repo Selectors:
 *   - Welcome Screen: .welcome-studio
 *   - Home Button: #navBtnHome
 *   - Template Gallery Modal: #ktTemplatesModal
 * Features:
 *   1. Universal Android / Google Drive File-Type Sniffer (MIME + magic bytes + ZIP OOXML)
 *   2. PPT Fullscreen Present Mode Fixer (zero clipping, Rotate 90deg, swipe navigation)
 *   3. Hash-Based Android Back (<) Trap wired to #ktTemplatesModal, Copilot, .welcome-studio & #navBtnHome
 *   4. Floating Keyboard-Aware Mobile Word Formatting Bar (B/I/U/S/H1-H2/Lists/Align/Highlight/Undo/Redo)
 *   5. Modal-Safe FAB Auto-Hide (#ktTemplatesModal, Hub, Copilot, PDF Pro) & Status-Bar Clearance
 *   6. Collapsible PPT Ribbon, Cinema Presenter Swipes & Diagram Touch Bridge
 */
(function (global) {
  'use strict';

  if (global.__kaakithamPlatformOptLoaded) return;
  global.__kaakithamPlatformOptLoaded = true;

  const isPhoneWidth = () => window.innerWidth <= 768;

  function getWelcomeEl() {
    return document.querySelector('.welcome-studio, #welcomeStudio, #welcomeView');
  }

  function isWelcomeVisible() {
    const w = getWelcomeEl();
    if (!w) return false;
    const cs = window.getComputedStyle(w);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && w.offsetParent !== null;
  }

  function getHomeButton() {
    return (
      document.getElementById('navBtnHome') ||
      document.querySelector('[id^="navBtnHome"], #homeBtn, .brand-logo, [title*="Home" i], [title*="Welcome" i]') ||
      Array.from(document.querySelectorAll('button')).find((b) => /^Welcome Home$/i.test((b.textContent || '').trim()))
    );
  }

  // =========================================================================
  // 1. UNIVERSAL ANDROID / GOOGLE DRIVE FILE EXTENSION & MAGIC-BYTE SNIFFER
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
      const sliceSize = Math.min(file.size || 0, 131072);
      if (sliceSize < 4) return null;
      const buf = await file.slice(0, sliceSize).arrayBuffer();
      const bytes = new Uint8Array(buf);

      if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return '.pdf';
      if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47) return '.png';
      if (bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) return '.jpg';
      if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
          bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return '.webp';
      if (bytes[0] === 0xD0 && bytes[1] === 0xCF && bytes[2] === 0x11 && bytes[3] === 0xE0) return '.doc';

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
        if (file.size > sliceSize) {
          const tailStart = Math.max(0, file.size - 65536);
          const tailBuf = await file.slice(tailStart, file.size).arrayBuffer();
          text += ' ' + decodeAscii(new Uint8Array(tailBuf));
        }
        if (text.includes('word/document.xml') || text.includes('word/styles.xml') || text.includes('word/_rels')) return '.docx';
        if (text.includes('ppt/presentation.xml') || text.includes('ppt/slides/')) return '.pptx';
        if (text.includes('xl/workbook.xml') || text.includes('xl/worksheets/')) return '.xlsx';
        return '.zip';
      }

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
    if (mime && MIME_TO_EXT[mime] && mime !== 'application/zip') ext = MIME_TO_EXT[mime];
    if (!ext) ext = await sniffExtensionFromBytes(file);
    if (!ext) return { file, changed: false };

    const cleanBase = (file.name || 'document').replace(/[.\s]+$/, '') || 'document';
    const newName = cleanBase + ext;
    const newMime = EXT_TO_MIME[ext] || file.type || 'application/octet-stream';
    const wrapped = new File([file], newName, { type: newMime, lastModified: file.lastModified || Date.now() });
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
      if (!files.length || !files.some((f) => !KNOWN_EXT_RE.test(f.name || ''))) return;

      e.stopImmediatePropagation();
      e.preventDefault();

      Promise.all(files.map(normalizeAndroidFile)).then((results) => {
        try {
          const dt = new DataTransfer();
          results.forEach((r) => dt.items.add(r.file));
          input.files = dt.files;
        } catch (_) {}
        input.dataset.kkSniffBypass = '1';
        input.dispatchEvent(new Event('change', { bubbles: true }));
      });
    }, true);
  }

  // =========================================================================
  // 2. PPT FULLSCREEN PRESENT MODE FIXER (ZERO CLIPPING + ROTATE 90° + SWIPE)
  // =========================================================================
  let presentRotated = false;
  let presentStageObs = null;

  function rescalePresentSlide() {
    const ov = document.getElementById('kkt-ppt-present');
    const legacyPres = document.querySelector('#presentationOverlay, .presentation-overlay, #slideshowOverlay');
    const legacyOpen = !!(legacyPres && window.getComputedStyle(legacyPres).display !== 'none');
    document.body.classList.toggle('kk-present-open', !!ov || legacyOpen);
    if (!ov) {
      presentRotated = false;
      if (presentStageObs) { presentStageObs.disconnect(); presentStageObs = null; }
      return;
    }

    const stage = ov.querySelector('.kkt-ppt-present-stage');
    if (stage && !presentStageObs) {
      presentStageObs = new MutationObserver(() => requestAnimationFrame(rescalePresentSlide));
      presentStageObs.observe(stage, { childList: true });
    }

    const slide = stage && stage.firstElementChild;
    if (!slide) return;

    const vw = (window.visualViewport && window.visualViewport.width) || window.innerWidth;
    const vh = (window.visualViewport && window.visualViewport.height) || window.innerHeight;
    const natW = parseFloat(slide.style.width) || slide.offsetWidth || 960;
    const natH = parseFloat(slide.style.height) || slide.offsetHeight || 540;

    const padX = presentRotated ? 68 : 14;
    const padY = presentRotated ? 14 : 76;
    const availW = Math.max(180, vw - padX);
    const availH = Math.max(180, vh - padY);

    let scale;
    if (presentRotated) {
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
    document.addEventListener("click", (e) => {
      const pptRoot = document.getElementById("kkt-ppt-root");
      if (!pptRoot || pptRoot.style.display === "none" || pptRoot.offsetParent === null) return;
      const btn = e.target && e.target.closest && e.target.closest("button");
      if (!btn || btn.closest("#kkt-ppt-root") || btn.closest("#kkt-ppt-present")) return;
      const title = ((btn.title || "") + " " + (btn.getAttribute("aria-label") || "") + " " + (btn.textContent || "")).toLowerCase();
      const isTopPlay = /present|slideshow|from beginning|from current/.test(title) || btn.id === "presentBtn" || btn.id === "pptPresentBtn";
      if (isTopPlay) {
        const v8Btn = Array.from(pptRoot.querySelectorAll(".kkt-ppt-bar button")).find((b) => /^present$/i.test((b.textContent || "").trim()));
        if (v8Btn) {
          e.preventDefault();
          e.stopImmediatePropagation();
          v8Btn.click();
          rescalePresentSlide();
          requestAnimationFrame(rescalePresentSlide);
          setTimeout(rescalePresentSlide, 16);
          setTimeout(rescalePresentSlide, 120);
        }
      }
    }, true);

    let sx = 0, sy = 0, active = false;

    document.addEventListener('touchstart', (e) => {
      const ov = document.getElementById('kkt-ppt-present');
      if (!ov || e.touches.length !== 1 || e.target.closest('.kkt-ppt-present-hud')) return;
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
      setTimeout(rescalePresentSlide, 100);
      setTimeout(rescalePresentSlide, 280);
    });
    window.addEventListener('orientationchange', () => {
      setTimeout(rescalePresentSlide, 150);
      setTimeout(rescalePresentSlide, 400);
    });
  }

  // =========================================================================
  // 2A. FLOATING KEYBOARD-AWARE MOBILE WORD FORMATTING BAR (ZERO-LAG)
  // =========================================================================
  let activeWordEditable = null;
  let wordBarEl = null;
  let wordBarRaf = 0;
  let alignStep = 0;
  let headingStep = 0;
  const ALIGN_CMDS = ['justifyLeft', 'justifyCenter', 'justifyRight'];
  const HEADING_TAGS = ['H1', 'H2', 'P'];

  function isWordEditableTarget(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.closest('#kkt-ppt-root, #kk-adobe-scan-ov, #kk-hub-menu, .kk-mob-copilot-panel, #kk-mob-word-bar, #ktTemplatesModal')) return false;
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') return false;
    const ce = el.closest('[contenteditable="true"], .page-content');
    if (!ce) return false;
    if (ce.closest('.ppt-slide, #kkt-ppt-root')) return false;
    return !!(ce.closest('.doc-page, #pagesWrapper, .pages-wrapper, .editor-canvas') || ce.classList.contains('page-content'));
  }

  function positionWordBar() {
    if (!wordBarEl || !wordBarEl.classList.contains('open')) return;
    const vv = window.visualViewport;
    if (vv) {
      const barH = wordBarEl.offsetHeight || 46;
      const topPos = Math.max(0, Math.round(vv.offsetTop + vv.height - barH));
      wordBarEl.style.top = topPos + 'px';
      wordBarEl.style.bottom = 'auto';
    } else {
      wordBarEl.style.top = 'auto';
      wordBarEl.style.bottom = 'var(--kk-safe-bottom)';
    }
  }

  function syncKeyboardOpenClass() {
    if (!isPhoneWidth()) {
      document.body.classList.remove('kk-mob-kb-open');
      return;
    }
    const vv = window.visualViewport;
    const kbHeight = vv ? (window.innerHeight - vv.height) : 0;
    const wordOpen = !!(wordBarEl && wordBarEl.classList.contains('open'));
    document.body.classList.toggle('kk-mob-kb-open', wordOpen || kbHeight > 140);
  }

  function updateWordBarStates() {
    if (!wordBarEl || !wordBarEl.classList.contains('open')) return;
    const btns = wordBarEl.querySelectorAll('[data-state-cmd]');
    for (let i = 0; i < btns.length; i++) {
      const b = btns[i];
      const cmd = b.getAttribute('data-state-cmd');
      let on = false;
      try { on = !!document.queryCommandState(cmd); } catch (_) {}
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  function hideWordBar() {
    activeWordEditable = null;
    if (wordBarEl) wordBarEl.classList.remove('open');
    syncKeyboardOpenClass();
  }

  function ensureWordBar() {
    if (wordBarEl) return wordBarEl;
    const bar = document.createElement('div');
    bar.id = 'kk-mob-word-bar';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'Mobile Word Formatting');

    const actions = [
      { label: '\u21B6', title: 'Undo', cmd: 'undo' },
      { label: '\u21B7', title: 'Redo', cmd: 'redo' },
      { sep: true },
      { label: 'B', title: 'Bold', cmd: 'bold', state: 'bold' },
      { label: 'I', title: 'Italic', cmd: 'italic', state: 'italic', style: 'font-style:italic;' },
      { label: 'U', title: 'Underline', cmd: 'underline', state: 'underline', style: 'text-decoration:underline;' },
      { label: 'S', title: 'Strikethrough', cmd: 'strikeThrough', state: 'strikeThrough', style: 'text-decoration:line-through;' },
      { sep: true },
      { label: 'H', title: 'Cycle Heading (H1/H2/P)', action: 'heading' },
      { label: '\u2022 List', title: 'Bulleted List', cmd: 'insertUnorderedList', state: 'insertUnorderedList' },
      { label: '1. List', title: 'Numbered List', cmd: 'insertOrderedList', state: 'insertOrderedList' },
      { label: '\u2261', title: 'Cycle Alignment', action: 'align' },
      { label: '\uD83D\uDD8D', title: 'Highlight Yellow', action: 'hilite' },
      { label: '\u2715', title: 'Clear Formatting', cmd: 'removeFormat' },
      { label: '\u2328', title: 'Hide Keyboard', action: 'done', cls: 'kk-wb-done' }
    ];

    actions.forEach((a) => {
      if (a.sep) {
        const s = document.createElement('span');
        s.className = 'kk-wb-sep';
        bar.appendChild(s);
        return;
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.tabIndex = -1;
      btn.className = 'kk-wb-btn' + (a.cls ? ' ' + a.cls : '');
      btn.textContent = a.label;
      btn.title = a.title;
      if (a.style) btn.setAttribute('style', a.style);
      if (a.state) btn.setAttribute('data-state-cmd', a.state);

      btn.addEventListener('mousedown', (e) => e.preventDefault());

      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (a.action === 'done') {
          if (activeWordEditable && activeWordEditable.blur) activeWordEditable.blur();
          if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
          hideWordBar();
          return;
        }
        try {
          if (a.cmd) {
            document.execCommand(a.cmd, false, null);
          } else if (a.action === 'heading') {
            const tag = HEADING_TAGS[headingStep % HEADING_TAGS.length];
            headingStep++;
            document.execCommand('formatBlock', false, tag);
            btn.textContent = tag === 'P' ? 'H' : tag;
          } else if (a.action === 'align') {
            alignStep = (alignStep + 1) % ALIGN_CMDS.length;
            document.execCommand(ALIGN_CMDS[alignStep], false, null);
          } else if (a.action === 'hilite') {
            const cur = (document.queryCommandValue('hiliteColor') || '').toLowerCase();
            const isYellow = cur.includes('254') || cur.includes('fef08a') || cur.includes('yellow');
            document.execCommand('hiliteColor', false, isYellow ? 'transparent' : '#fef08a');
          }
        } catch (_) {}
        updateWordBarStates();
      });

      bar.appendChild(btn);
    });

    document.body.appendChild(bar);
    wordBarEl = bar;
    return bar;
  }

  function bindMobileWordBar() {
    document.addEventListener('focusin', (e) => {
      if (!isPhoneWidth()) return;
      if (isWordEditableTarget(e.target)) {
        activeWordEditable = e.target.closest('[contenteditable="true"], .page-content') || e.target;
        const bar = ensureWordBar();
        bar.classList.add('open');
        positionWordBar();
        syncKeyboardOpenClass();
        updateWordBarStates();
      }
    });

    document.addEventListener('focusout', (e) => {
      if (!wordBarEl || !wordBarEl.classList.contains('open')) return;
      const next = e.relatedTarget;
      if (next && (wordBarEl.contains(next) || isWordEditableTarget(next))) return;
      setTimeout(() => {
        const ae = document.activeElement;
        if (!ae || (!wordBarEl.contains(ae) && !isWordEditableTarget(ae))) {
          hideWordBar();
        }
      }, 120);
    });

    document.addEventListener('selectionchange', () => {
      if (!wordBarEl || !wordBarEl.classList.contains('open')) return;
      if (wordBarRaf) return;
      wordBarRaf = requestAnimationFrame(() => {
        wordBarRaf = 0;
        updateWordBarStates();
      });
    });

    if (window.visualViewport) {
      window.visualViewport.addEventListener('scroll', positionWordBar);
    }
  }

  // =========================================================================
  // 2B. EXACT-SELECTOR ANDROID BACK BUTTON (<) NAVIGATION
  //     Steps cleanly: Word Bar -> Scanner -> Present -> #ktTemplatesModal ->
  //     Hub/Copilot/Modals -> Built-in Editor (#navBtnHome) -> Double-Back Exit
  // =========================================================================
  let lastBackToastAt = 0;
  let trapSeq = 0;
  let allowingExit = false;

  function showBackToast(msg) {
    let t = document.getElementById("kk-back-toast");
    if (!t) {
      t = document.createElement("div");
      t.id = "kk-back-toast";
      t.style.cssText = "position:fixed;left:50%;bottom:calc(74px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);background:rgba(15,23,42,0.92);color:#fff;padding:8px 16px;border-radius:999px;font-size:12.5px;font-weight:600;z-index:100100;pointer-events:none;box-shadow:0 8px 24px rgba(0,0,0,0.35);transition:opacity 0.2s;";
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.style.opacity = "1";
    clearTimeout(t.__tm);
    t.__tm = setTimeout(() => { t.style.opacity = "0"; }, 2000);
  }

  function armBackTrap() {
    if (allowingExit) return;
    if (window.location.hash === "#kk-app") return;
    try {
      const base = window.location.pathname + window.location.search;
      history.pushState({ __kkTrap: true, seq: ++trapSeq }, "", base + "#kk-app");
    } catch (_) {}
  }

  function isElementVisibleFixedModal(el) {
    if (!el || el.nodeType !== 1) return false;
    const id = el.id || '';
    if (
      id === 'kk-mob-quick-fab' ||
      id === 'kk-mob-quick-sheet' ||
      id === 'kk-mob-word-bar' ||
      id === 'kk-back-toast' ||
      id === 'kkt-ppt-root' ||
      id === 'kkt-ppt-present' ||
      id === 'kk-adobe-scan-ov' ||
      id === 'kk-hub-menu' ||
      id === 'kk-pm-toast' ||
      el.classList.contains('kk-mob-copilot-panel') ||
      el.classList.contains('kk-mob-ai-fab') ||
      el.classList.contains('kk-hub-toast')
    ) return false;
    if (el.tagName !== 'DIV' && el.tagName !== 'SECTION' && el.tagName !== 'DIALOG' && el.tagName !== 'ASIDE') return false;

    const cs = window.getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') === 0) return false;
    if (cs.position !== 'fixed') return false;

    const rect = el.getBoundingClientRect();
    return rect.width >= window.innerWidth * 0.65 && rect.height >= window.innerHeight * 0.35;
  }

  function findVisibleBodyModal() {
    const tplModal = document.getElementById('ktTemplatesModal');
    if (tplModal && window.getComputedStyle(tplModal).display !== 'none' && tplModal.offsetParent !== null) {
      return tplModal;
    }
    const children = document.body.children;
    for (let i = children.length - 1; i >= 0; i--) {
      if (isElementVisibleFixedModal(children[i])) return children[i];
    }
    const dialogs = document.querySelectorAll('.modal, .modal-overlay, [role="dialog"]');
    for (let i = dialogs.length - 1; i >= 0; i--) {
      if (isElementVisibleFixedModal(dialogs[i])) return dialogs[i];
    }
    return null;
  }

  function clickModalCloseButton(el) {
    if (!el) return false;
    const direct = el.querySelector("[id*=Close], [id*=close], .close, .modal-close, button[aria-label*=Close i], button[title*=Close i]");
    if (direct) { direct.click(); return true; }
    const btns = el.querySelectorAll("button");
    for (let i = 0; i < btns.length; i++) {
      const t = (btns[i].textContent || "").trim();
      if (/^(x|\u00D7|\u2715|\u2716|close|cancel)$/i.test(t)) {
        btns[i].click();
        return true;
      }
    }
    return false;
  }

  function handleHardwareBack() {
    // 0. Floating Word Formatting Bar / Active Mobile Keyboard
    if (wordBarEl && wordBarEl.classList.contains('open')) {
      if (activeWordEditable && activeWordEditable.blur) activeWordEditable.blur();
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      hideWordBar();
      return true;
    }

    // 1. Adobe Document Scanner step-back (crop -> review -> camera -> close)
    if (global.KaakithamAdobeScanner && global.KaakithamAdobeScanner.handleBack && global.KaakithamAdobeScanner.handleBack()) {
      return true;
    }

    // 2. PPT Workspace v8 Fullscreen Present
    const pptPres = document.getElementById("kkt-ppt-present");
    if (pptPres) {
      const exitB = Array.from(pptPres.querySelectorAll("button")).find((b) => /exit/i.test(b.textContent || ""));
      if (exitB) exitB.click(); else pptPres.remove();
      return true;
    }

    // 3. Cinema Presenter or Legacy Presenter
    const cinPres = document.getElementById("kk-pres-overlay");
    if (cinPres && cinPres.classList.contains("open")) {
      const closeB = cinPres.querySelector("#kkPresClose, .kk-pres-close, button[title*=Exit]");
      if (closeB) closeB.click(); else cinPres.classList.remove("open");
      return true;
    }
    const legPres = document.querySelector("#presentationOverlay, .presentation-overlay, #slideshowOverlay");
    if (legPres && window.getComputedStyle(legPres).display !== "none") {
      const exitB = Array.from(legPres.querySelectorAll("button")).find((b) => /exit|close/i.test(b.textContent || ""));
      if (exitB) exitB.click(); else legPres.style.display = "none";
      return true;
    }

    // 4. Template Gallery Modal (#ktTemplatesModal)
    const tplModal = document.getElementById("ktTemplatesModal");
    if (tplModal && window.getComputedStyle(tplModal).display !== "none") {
      if (!clickModalCloseButton(tplModal)) tplModal.style.display = "none";
      setTimeout(() => scheduleMobileSync(true), 40);
      return true;
    }

    // 4B. Command Palette Overlay
    const cmdPal = document.getElementById("kk-cmd-palette");
    if (cmdPal && cmdPal.classList.contains("open")) {
      cmdPal.classList.remove("open");
      return true;
    }

    // 5. Mobile Quick-Tools Sheet or Studio Hub Menu
    const qSheet = document.getElementById("kk-mob-quick-sheet");
    if (qSheet && qSheet.classList.contains("open")) {
      qSheet.classList.remove("open");
      return true;
    }
    const hubMenu = document.getElementById("kk-hub-menu");
    if (hubMenu && window.getComputedStyle(hubMenu).display !== "none" && hubMenu.offsetParent !== null) {
      const cb = document.getElementById("kkHubCloseMenu");
      if (cb) cb.click(); else hubMenu.style.display = "none";
      setTimeout(() => scheduleMobileSync(true), 40);
      return true;
    }

    // 6. AI Copilot Drawer
    const copilot = document.querySelector(".kk-mob-copilot-panel");
    if (copilot && window.getComputedStyle(copilot).display !== "none") {
      if (!clickModalCloseButton(copilot)) {
        copilot.style.display = "none";
      }
      setTimeout(() => scheduleMobileSync(true), 40);
      return true;
    }

    // 7. Open Studio, PDF Pro & Generic Fixed Modals
    const openModalSelectors = [
      "#kk-fx-overlay.open", "#kk-info-overlay.open", "#kk-vid-modal-overlay.open",
      "#kk-th-overlay.open", "#kk-wm-overlay.open", "#kk-tts-overlay.open",
      "#kk-dg-overlay.open", "#kk-proj-overlay.open", "#kk-ppt-mask-pane",
      ".kk-msr-popup", "#kk-qr-overlay.open", ".kk-pdfpro-overlay.open",
      "[id^='kk-pdfpro-'].open", ".kk-pdfpro-modal.open"
    ];
    for (let i = 0; i < openModalSelectors.length; i++) {
      const m = document.querySelector(openModalSelectors[i]);
      if (m && window.getComputedStyle(m).display !== "none") {
        if (!clickModalCloseButton(m)) m.remove();
        setTimeout(() => scheduleMobileSync(true), 40);
        return true;
      }
    }

    const dynModal = findVisibleBodyModal();
    if (dynModal) {
      if (!clickModalCloseButton(dynModal)) {
        dynModal.style.display = "none";
      }
      setTimeout(() => scheduleMobileSync(true), 40);
      return true;
    }

    // 8. Active PPT Workspace v8 -> Exit back to Home
    const pptRoot = document.getElementById("kkt-ppt-root");
    if (pptRoot && pptRoot.style.display !== "none" && pptRoot.offsetParent !== null) {
      const exitBtn = Array.from(pptRoot.querySelectorAll(".kkt-ppt-bar button")).find((b) => /^exit$/i.test((b.textContent || "").trim()));
      if (exitBtn) { exitBtn.click(); return true; }
    }

    // 9. Active Word / Built-In PPT / PDF / Compress / Combine / ZIP -> Return to Welcome Studio (.welcome-studio)
    if (!isWelcomeVisible()) {
      const homeBtn = getHomeButton();
      if (homeBtn) {
        homeBtn.click();
        setTimeout(() => scheduleMobileSync(true), 80);
        return true;
      }
    }

    return false;
  }

  function bindAndroidBackNavigation() {
    document.addEventListener("click", armBackTrap, true);
    document.addEventListener("touchend", armBackTrap, { capture: true, passive: true });
    document.addEventListener("keydown", armBackTrap, true);

    window.addEventListener("popstate", () => {
      if (allowingExit) return;
      const handled = handleHardwareBack();
      if (handled) {
        armBackTrap();
        return;
      }
      const now = Date.now();
      if (now - lastBackToastAt < 2200) {
        allowingExit = true;
        history.back();
      } else {
        lastBackToastAt = now;
        showBackToast("Press Back again to exit Kaakitham");
        armBackTrap();
      }
    });
  }

  // =========================================================================
  // 3. PLATFORM & VIEWPORT DETECTION
  // =========================================================================
  function detectPlatform() {
    const ua = navigator.userAgent || '';
    const plat = navigator.platform || '';
    const isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    let os = 'windows';
    if (/iPad|iPhone|iPod/i.test(ua) || (plat === 'MacIntel' && navigator.maxTouchPoints > 1)) os = 'ios';
    else if (/Android/i.test(ua)) os = 'android';
    else if (/Mac/i.test(plat) || /Macintosh/i.test(ua)) os = 'macos';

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
      if (!content.includes('viewport-fit=cover')) vp.setAttribute('content', content + ', viewport-fit=cover');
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
    if (!isPhoneWidth()) hideWordBar();
    else {
      positionWordBar();
      syncKeyboardOpenClass();
    }
  }

  // =========================================================================
  // 4. ZERO-LAG PHONE FLOATING-PILL DECLUTTER + EXACT MODAL DETECTION
  // =========================================================================
  let lastDrawerSig = '';
  let hiddenPills = [];

  function ensureQuickToolsDrawer() {
    if (!isPhoneWidth()) {
      const fab = document.getElementById('kk-mob-quick-fab');
      const sheet = document.getElementById('kk-mob-quick-sheet');
      if (fab && fab.style.display !== 'none') fab.style.display = 'none';
      if (sheet) sheet.classList.remove('open');
      return;
    }

    const entries = [];
    const seen = new Set();
    for (let i = 0; i < hiddenPills.length; i++) {
      const pill = hiddenPills[i];
      if (!document.body.contains(pill)) continue;
      const label = (pill.textContent || '').replace(/\s+/g, ' ').trim();
      if (!label || seen.has(label)) continue;
      seen.add(label);
      entries.push({ label, pill });
    }

    const sig = entries.map((x) => x.label).join('|');
    let fab = document.getElementById('kk-mob-quick-fab');
    let sheet = document.getElementById('kk-mob-quick-sheet');

    if (entries.length === 0) {
      if (fab && fab.style.display !== 'none') fab.style.display = 'none';
      lastDrawerSig = '';
      return;
    }

    if (!fab) {
      fab = document.createElement('button');
      fab.id = 'kk-mob-quick-fab';
      fab.type = 'button';
      fab.textContent = '\u2699 Tools';
      fab.addEventListener('click', (e) => {
        e.stopPropagation();
        const s = document.getElementById('kk-mob-quick-sheet');
        if (s) s.classList.toggle('open');
      });
      document.body.appendChild(fab);
    }
    if (fab.style.display !== 'inline-flex') fab.style.display = 'inline-flex';

    if (!sheet) {
      sheet = document.createElement('div');
      sheet.id = 'kk-mob-quick-sheet';
      document.body.appendChild(sheet);
      document.addEventListener('click', (e) => {
        if (!sheet.contains(e.target) && e.target !== fab) sheet.classList.remove('open');
      });
    }

    if (sig === lastDrawerSig) return;
    lastDrawerSig = sig;
    sheet.innerHTML = '';
    const cmdBtn = document.createElement('button');
    cmdBtn.type = 'button';
    cmdBtn.textContent = '\u26A1 Quick Jump (Tools)';
    cmdBtn.addEventListener('click', () => {
      sheet.classList.remove('open');
      openCommandPalette();
    });
    sheet.appendChild(cmdBtn);

    entries.forEach(({ label, pill }) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.textContent = label;
      item.addEventListener('click', () => {
        sheet.classList.remove('open');
        pill.click();
      });
      sheet.appendChild(item);
    });
  }

  function optimizeBodyOverlaysForPhone() {
    const mobile = isPhoneWidth();
    hiddenPills = [];
    let anyModalOpen = false;

    // Direct check for Template Gallery (#ktTemplatesModal)
    const tplModal = document.getElementById('ktTemplatesModal');
    if (mobile && tplModal && window.getComputedStyle(tplModal).display !== 'none') {
      anyModalOpen = true;
      tplModal.classList.add('kk-mob-template-modal');
    }

    const children = document.body.children;
    for (let i = 0; i < children.length; i++) {
      const el = children[i];
      const id = el.id || '';
      if (
        id === 'kk-mob-quick-fab' ||
        id === 'kk-mob-quick-sheet' ||
        id === 'kk-mob-word-bar' ||
        id === 'kkt-ppt-present' ||
        id === 'kk-adobe-scan-ov' ||
        id === 'kk-back-toast' ||
        id === 'ktTemplatesModal'
      ) continue;

      if (id === 'kk-hub-menu') {
        if (mobile && el.offsetParent !== null && window.getComputedStyle(el).display !== 'none') {
          anyModalOpen = true;
        }
        continue;
      }

      if (el.tagName === 'DIV' || el.tagName === 'ASIDE' || el.tagName === 'SECTION' || el.tagName === 'DIALOG') {
        const cs = window.getComputedStyle(el);
        const isFixed = cs.position === 'fixed';
        const isVisible = cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity || '1') > 0;

        if (isFixed || el.classList.contains('kk-mob-copilot-panel')) {
          const headTxt = (el.textContent || '').slice(0, 160);
          if (headTxt.includes('Kaakitham AI Copilot')) {
            el.classList.toggle('kk-mob-copilot-panel', mobile);
            if (mobile && isVisible) anyModalOpen = true;
            continue;
          }
          if (mobile && isVisible && id !== 'kkt-ppt-root') {
            const r = el.getBoundingClientRect();
            if (r.width >= window.innerWidth * 0.65 && r.height >= window.innerHeight * 0.35) {
              anyModalOpen = true;
            }
          }
        }
      }

      const btns = el.tagName === 'BUTTON' ? [el] : (el.childElementCount <= 8 ? el.querySelectorAll('button') : []);
      for (let j = 0; j < btns.length; j++) {
        const b = btns[j];
        const txt = (b.textContent || '').replace(/\s+/g, ' ').trim();
        if (!txt || txt.length > 32) continue;

        if (/^(Magic Tidy|Deck Doctor|Zoom:\s*.*|Clean Blank)/i.test(txt)) {
          if (mobile) {
            if (!b.classList.contains('kk-mob-hidden-pill')) b.classList.add('kk-mob-hidden-pill');
            hiddenPills.push(b);
          } else {
            b.classList.remove('kk-mob-hidden-pill');
          }
        } else if (/^(\+\s*)?AI Copilot$/i.test(txt) || b.dataset.kkMobAiFab === '1') {
          b.dataset.kkMobAiFab = '1';
          if (mobile) {
            if (!b.classList.contains('kk-mob-ai-fab')) b.classList.add('kk-mob-ai-fab');
            if (!b.dataset.kkOrigLabel) b.dataset.kkOrigLabel = txt;
            if (b.textContent !== '\u2728 AI') b.textContent = '\u2728 AI';
          } else {
            b.classList.remove('kk-mob-ai-fab');
            if (b.dataset.kkOrigLabel && b.textContent !== b.dataset.kkOrigLabel) b.textContent = b.dataset.kkOrigLabel;
          }
        }
      }
    }

    if (mobile && !anyModalOpen && findVisibleBodyModal()) {
      anyModalOpen = true;
    }

    document.body.classList.toggle('kk-mob-modal-open', mobile && anyModalOpen);
    const pptActive = document.body.classList.contains('kk-mob-ppt-active');
    const editorActive = !!(mobile && !isWelcomeVisible() && !pptActive);
    document.body.classList.toggle('kk-mob-editor-active', editorActive);

    ensureQuickToolsDrawer();
  }

  // =========================================================================
  // 5. PHONE PPT WORKSPACE ENHANCER (COLLAPSIBLE RIBBON + SWIPE + AUTO-FIT)
  // =========================================================================
  function syncPptMobileState() {
    const pptRoot = document.getElementById('kkt-ppt-root');
    const pptActive = !!(pptRoot && pptRoot.style.display !== 'none' && pptRoot.offsetParent !== null);
    const wasActive = document.body.classList.contains('kk-mob-ppt-active');
    const shouldBeActive = pptActive && isPhoneWidth();

    if (wasActive !== shouldBeActive) {
      document.body.classList.toggle('kk-mob-ppt-active', shouldBeActive);
      if (shouldBeActive) {
        setTimeout(() => window.dispatchEvent(new Event('resize')), 120);
        setTimeout(() => window.dispatchEvent(new Event('resize')), 380);
      }
    }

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
      if (pptActive && !ribbon.dataset.kkMobInit) {
        ribbon.dataset.kkMobInit = '1';
        ribbon.classList.add('kk-mob-ribbon-collapsed');
        btn.textContent = '\u25BC';
      }
    }
  }

  function bindPptStageSwipes() {
    let sx = 0, sy = 0, tracking = false;
    document.addEventListener('touchstart', (e) => {
      if (!isPhoneWidth() || e.touches.length !== 1) return;
      if (!e.target.closest('#kkt-ppt-root .kkt-ppt-scroll')) return;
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
      const dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.6) {
        const thumbs = Array.from(document.querySelectorAll('#kkt-ppt-root .kkt-ppt-thumb'));
        const curIdx = thumbs.findIndex((el) => el.classList.contains('kkt-ppt-thumb-active'));
        if (curIdx >= 0 && thumbs[curIdx + (dx < 0 ? 1 : -1)]) {
          const next = thumbs[curIdx + (dx < 0 ? 1 : -1)];
          next.click();
          next.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        }
      }
    }, { passive: true });
  }

  // =========================================================================
  // 6. CINEMA PRESENTER SWIPES, DIAGRAM TOUCH BRIDGE & PLATFORM SHORTCUTS
  // =========================================================================
  function bindPresenterSwipes() {
    let startX = 0, startY = 0, active = false;
    document.addEventListener('touchstart', (e) => {
      const pres = document.getElementById('kk-pres-overlay');
      if (!pres || !pres.classList.contains('open') || e.touches.length !== 1) return;
      if (e.target.closest('.kk-pres-hud') || e.target.closest('#kk-pres-grid')) return;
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
      const dx = t.clientX - startX, dy = t.clientY - startY;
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
  }


  // =========================================================================
  // 6B. v1.4.0 AUDIT UPGRADES (PPT PRINT, ENCRYPT GUARD, COPILOT, PDF & QR)
  // =========================================================================
  function isPptWorkspaceVisible() {
    const pptRoot = document.getElementById('kkt-ppt-root');
    return !!(pptRoot && pptRoot.style.display !== 'none' && pptRoot.offsetParent !== null);
  }

  // P0 #1: PPT Workspace v8 Print / Save as PDF — Switch to All Slides & Eliminate Blank Page
  function bindPptPrintFix() {
    let wasSingleMode = false;
    let restoreTimer = null;

    const findPptBarBtn = (re) => {
      const root = document.getElementById('kkt-ppt-root');
      if (!root) return null;
      return Array.from(root.querySelectorAll('.kkt-ppt-bar button')).find((b) => re.test((b.textContent || '').trim()));
    };

    const enterPptPrintMode = () => {
      if (!isPptWorkspaceVisible()) return false;
      document.body.classList.add('kk-printing-ppt');
      const singleBtn = findPptBarBtn(/^single$/i);
      const allBtn = findPptBarBtn(/^all$/i);
      const singleActive = !!(singleBtn && (
        singleBtn.classList.contains('active') ||
        singleBtn.classList.contains('kkt-ppt-btn-active') ||
        singleBtn.getAttribute('aria-pressed') === 'true'
      ));
      const allActive = !!(allBtn && (
        allBtn.classList.contains('active') ||
        allBtn.classList.contains('kkt-ppt-btn-active') ||
        allBtn.getAttribute('aria-pressed') === 'true'
      ));
      if (allBtn && (singleActive || !allActive)) {
        wasSingleMode = true;
        allBtn.click();
        return true;
      }
      return false;
    };

    const exitPptPrintMode = () => {
      if (restoreTimer) { clearTimeout(restoreTimer); restoreTimer = null; }
      document.body.classList.remove('kk-printing-ppt');
      if (wasSingleMode) {
        wasSingleMode = false;
        const singleBtn = findPptBarBtn(/^single$/i);
        if (singleBtn) singleBtn.click();
      }
    };

    const origPrint = window.print ? window.print.bind(window) : null;
    if (origPrint && !window.__kkPrintWrapped) {
      window.__kkPrintWrapped = true;
      window.print = function () {
        if (!isPptWorkspaceVisible()) {
          return origPrint();
        }
        const switched = enterPptPrintMode();
        const run = () => {
          try { origPrint(); } finally {
            restoreTimer = setTimeout(exitPptPrintMode, 1500);
          }
        };
        if (switched) {
          requestAnimationFrame(() => setTimeout(run, 140));
        } else {
          run();
        }
      };
    }

    window.addEventListener('beforeprint', () => {
      if (isPptWorkspaceVisible()) enterPptPrintMode();
    });
    window.addEventListener('afterprint', exitPptPrintMode);
  }

  // P0 #2: Encrypt PDF Modal Non-PDF File Guard (Prevents "No pages found in file" dead-end)
  function bindEncryptPdfGuard() {
    document.addEventListener('change', (e) => {
      const input = e.target;
      if (!input || input.tagName !== 'INPUT' || input.type !== 'file') return;
      const files = input.files ? Array.from(input.files) : [];
      if (!files.length) return;

      const modal = input.closest('[role="dialog"], .modal, [id*="encrypt" i], [class*="encrypt" i], [id*="modal" i], .kk-pdfpro-modal') || input.parentElement;
      if (!modal) return;
      const modalText = (modal.textContent || '').slice(0, 400);
      const isEncryptModal = /encrypts*pdf|password[- ]protects*pdf|locks*pdf/i.test(modalText) || /encrypt/i.test((input.id || '') + ' ' + (modal.id || ''));
      if (!isEncryptModal) return;

      const existingBanner = modal.querySelector('.kk-enc-guard-banner');
      const unsupported = files.find((f) => {
        const name = (f.name || '').toLowerCase();
        const type = (f.type || '').toLowerCase();
        const isPdfOrImg = /.(pdf|png|jpe?g|webp)$/.test(name) || type === 'application/pdf' || type.startsWith('image/');
        return !isPdfOrImg;
      });

      if (!unsupported) {
        if (existingBanner) existingBanner.remove();
        return;
      }

      e.stopImmediatePropagation();
      e.preventDefault();
      try { input.value = ''; } catch (_) {}

      const banner = existingBanner || document.createElement('div');
      banner.className = 'kk-enc-guard-banner';
      banner.textContent = `"${unsupported.name}" is not a PDF. Encrypt PDF only locks PDF or image files — open it in Kaakitham and export or Print to PDF first, then encrypt the PDF here.`;
      if (!existingBanner) {
        const anchor = input.closest('label') || input;
        if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(banner, anchor.nextSibling);
        else modal.appendChild(banner);
      }
    }, true);
  }

  // P0 #3: AI Copilot Polish — Hide Insert on Help Bubbles, Fuzzy 3D Intent, Auto-Close on Navigation
  function sanitizeCopilotBubbles() {
    const panels = document.querySelectorAll('.kk-mob-copilot-panel');
    for (let p = 0; p < panels.length; p++) {
      const panel = panels[p];
      if (window.getComputedStyle(panel).display === 'none') continue;
      const buttons = panel.querySelectorAll('button');
      for (let i = 0; i < buttons.length; i++) {
        const b = buttons[i];
        const label = (b.textContent || '').trim();
        if (!/^(insert|→s*notes|->s*notes|add to slide|insert into doc)$/i.test(label)) continue;
        const msgBox = b.closest('[class*="msg"], [class*="bubble"], [class*="message"]') || (b.parentElement && b.parentElement.parentElement);
        if (!msgBox) continue;
        const txt = msgBox.textContent || '';
        if (/Smart Local Commands Ready|Try typing:|Available commands:/i.test(txt)) {
          b.style.display = 'none';
        }
      }
    }
  }

  function bindAiCopilotEnhancer() {
    const NAV_CMD_RE = /(open|go to|switch to|show|new|create)s+(as+|ans+|news+)?(ppt|powerpoint|presentation|deck|slide|word|doc|document|pdf|zip|scanner|home)/i;
    const FUZZY_3D_RE = /3[rtde]s*model|3ds*diagram/i;

    const handleCopilotSubmit = (panel) => {
      if (!panel) return;
      const field = panel.querySelector('input[type="text"], input:not([type]), textarea');
      if (!field || !field.value) return;
      const raw = field.value.trim();
      if (!raw) return;

      if (FUZZY_3D_RE.test(raw)) {
        field.value = raw.replace(FUZZY_3D_RE, '3D diagram visual');
        field.dispatchEvent(new Event('input', { bubbles: true }));
      }

      if (NAV_CMD_RE.test(raw) && isPhoneWidth()) {
        setTimeout(() => {
          if (!clickModalCloseButton(panel)) panel.style.display = 'none';
          setTimeout(() => scheduleMobileSync(true), 60);
        }, 360);
      }

      setTimeout(sanitizeCopilotBubbles, 180);
      setTimeout(sanitizeCopilotBubbles, 600);
    };

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.shiftKey) return;
      const panel = e.target && e.target.closest && e.target.closest('.kk-mob-copilot-panel');
      if (panel) handleCopilotSubmit(panel);
    }, true);

    document.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest && e.target.closest('.kk-mob-copilot-panel button');
      if (!btn) return;
      const txt = (btn.textContent || '').trim();
      if (/^(send|run|ask|go|➤|→)$/i.test(txt) || btn.type === 'submit') {
        handleCopilotSubmit(btn.closest('.kk-mob-copilot-panel'));
      }
    }, true);
  }

  // P1 #7: Landscape PDF Auto-Scroll to Top (Eliminates blank space above landscape pages)
  function bindLandscapePdfAutoScroll() {
    const resetPdfScroll = () => {
      const wrap = document.getElementById('pagesWrapper') || document.querySelector('.pages-wrapper');
      if (wrap) {
        wrap.scrollTop = 0;
        wrap.scrollLeft = 0;
      }
      if (isPhoneWidth()) window.scrollTo(0, 0);
    };

    document.addEventListener('change', (e) => {
      const input = e.target;
      if (!input || input.tagName !== 'INPUT' || input.type !== 'file') return;
      const files = input.files ? Array.from(input.files) : [];
      if (files.some((f) => /.pdf$/i.test(f.name || '') || (f.type || '').toLowerCase() === 'application/pdf')) {
        setTimeout(resetPdfScroll, 220);
        setTimeout(resetPdfScroll, 650);
      }
    }, false);
  }

  // P1 #8: Smart QR Native Android Share Button (navigator.share with PNG file)
  function ensureSmartQrShareButton() {
    const saveBtns = Array.from(document.querySelectorAll('button')).filter((b) =>
      /Save QR Poster PNG|Download QR/i.test((b.textContent || '').trim())
    );
    for (let i = 0; i < saveBtns.length; i++) {
      const saveBtn = saveBtns[i];
      if (!saveBtn.parentElement || saveBtn.parentElement.querySelector('.kk-qr-share-btn')) continue;

      const shareBtn = document.createElement('button');
      shareBtn.type = 'button';
      shareBtn.className = 'kk-qr-share-btn';
      shareBtn.textContent = '📤 Share QR';
      shareBtn.addEventListener('click', async (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const modal = saveBtn.closest('[id*="qr" i], [class*="qr" i], [role="dialog"], .modal') || saveBtn.parentElement.parentElement;
        const canvas = modal && modal.querySelector('canvas');
        const img = !canvas && modal && modal.querySelector('img[src^="data:image"]');
        try {
          let blob = null;
          if (canvas && canvas.toBlob) {
            blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
          } else if (img) {
            const resp = await fetch(img.src);
            blob = await resp.blob();
          }
          if (blob && navigator.share) {
            const file = new File([blob], 'kaakitham-smart-qr.png', { type: 'image/png' });
            if (!navigator.canShare || navigator.canShare({ files: [file] })) {
              await navigator.share({ title: 'Kaakitham Smart QR', files: [file] });
              return;
            }
          }
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
        saveBtn.click();
        showBackToast('Saved QR PNG (use Share sheet from Downloads)');
      });

      saveBtn.insertAdjacentElement('afterend', shareBtn);
    }
  }


  // =========================================================================
  // 6C. v1.6.0 NATIVE FEEL: TOUCH RIPPLES, HAPTICS, CTRL+K PALETTE & TEMPLATES
  // =========================================================================
  const REDUCED_MOTION = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function triggerHaptic(ms) {
    try {
      if (navigator.vibrate && isPhoneWidth() && !REDUCED_MOTION()) {
        navigator.vibrate(ms || 8);
      }
    } catch (_) {}
  }

  function bindTouchRipplesAndHaptics() {
    const RIPPLE_SEL = '.btn, .tool-card, .popular-tool-card, .hero-dropzone, .ktt-card, .ktt-tab, .kkt-ppt-btn, .kk-wb-btn, .kk-qr-share-btn, #kk-mob-quick-fab, .kk-mob-ai-fab';
    document.addEventListener('pointerdown', (e) => {
      if (e.button && e.button !== 0) return;
      const target = e.target && e.target.closest && e.target.closest(RIPPLE_SEL);
      if (!target || target.disabled) return;

      triggerHaptic(8);
      if (REDUCED_MOTION()) return;

      const rect = target.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const size = Math.max(rect.width, rect.height);
      const wave = document.createElement('span');
      wave.className = 'kk-ripple-wave';
      wave.style.width = size + 'px';
      wave.style.height = size + 'px';
      wave.style.left = (e.clientX - rect.left - size / 2) + 'px';
      wave.style.top = (e.clientY - rect.top - size / 2) + 'px';
      target.appendChild(wave);
      wave.addEventListener('animationend', () => wave.remove(), { once: true });
      setTimeout(() => { if (wave.parentNode) wave.remove(); }, 550);
    }, { passive: true });
  }

  // Ctrl+K / Quick-Jump Command Palette
  function clickBtnByText(re) {
    const btn = Array.from(document.querySelectorAll('button, .tool-card, [role="button"]')).find((el) => {
      if (el.closest('#kk-cmd-palette')) return false;
      const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
      return re.test(t);
    });
    if (btn) { btn.click(); return true; }
    return false;
  }

  function getCommandItems() {
    return [
      { label: '\uD83D\uDCDA Packet Studio (Smart PDF Dossier & Binder)', tag: 'Packet Pro', run: () => global.KaakithamPacketStudio && global.KaakithamPacketStudio.open() },
      { label: '\uD83D\uDCC4 New Word Document', tag: 'Word', run: () => clickBtnByText(/^\+?\s*New Document$/i) },
      { label: '\uD83D\uDCF7 Camera Doc Scan (Offline OCR)', tag: 'Scanner Pro', run: () => global.KaakithamAdobeScanner ? global.KaakithamAdobeScanner.open() : clickBtnByText(/Camera Doc Scan|Doc Scan/i) },
      { label: '\uD83C\uDFA8 Template Gallery & Smart Repurpose', tag: 'Templates', run: () => clickBtnByText(/Template Gallery|Templates/i) },
      { label: '\uD83D\uDD12 Encrypt PDF (Password Lock)', tag: 'PDF Pro', run: () => clickBtnByText(/Encrypt PDF/i) },
      { label: '\uD83D\uDCF1 Smart QR Poster & Share', tag: 'QR', run: () => clickBtnByText(/Smart QR|QR Code/i) },
      { label: '\uD83C\uDFAC Cinema Motion Studio (Zoom / Gears / Cutout)', tag: 'PPT Motion', run: () => global.KaakithamCinemaTricks ? global.KaakithamCinemaTricks.open('zoom') : clickBtnByText(/Cinema/i) },
      { label: '\uD83D\uDCCA Open PowerPoint / Slides', tag: 'PPT', run: () => clickBtnByText(/New Presentation|PPT Studio|PowerPoint/i) },
      { label: '\uD83D\uDDDC Compress Files / PDF', tag: 'Compress', run: () => clickBtnByText(/^Compress/i) },
      { label: '\uD83D\uDCE6 Combine PDFs / ZIP Archive', tag: 'Combine / ZIP', run: () => clickBtnByText(/^Combine|^ZIP/i) },
      { label: '\u2728 Open AI Copilot', tag: 'AI', run: () => (global.KaakithamAiBridge && global.KaakithamAiBridge.openCopilot) ? global.KaakithamAiBridge.openCopilot() : clickBtnByText(/AI Copilot|^\u2728 AI$/i) },
      { label: '\uD83D\uDDA8 Print / Export PDF', tag: 'Export', run: () => window.print() },
      { label: '\uD83C\uDFE0 Return to Welcome Studio', tag: 'Home', run: () => { const h = getHomeButton(); if (h) h.click(); } }
    ];
  }

  let cmdActiveIdx = 0;

  function openCommandPalette() {
    let ov = document.getElementById('kk-cmd-palette');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'kk-cmd-palette';
      ov.setAttribute('role', 'dialog');
      ov.setAttribute('aria-label', 'Kaakitham Quick Jump');
      ov.innerHTML = `
        <div class="kk-cmd-card">
          <div class="kk-cmd-head">
            <span>\u26A1</span>
            <input type="text" class="kk-cmd-input" id="kkCmdInput" placeholder="Jump to any Kaakitham tool (Word, OCR, Encrypt, Templates...)" autocomplete="off" />
            <span class="kk-cmd-kbd">ESC</span>
          </div>
          <div class="kk-cmd-list" id="kkCmdList"></div>
        </div>
      `;
      ov.addEventListener('click', (e) => {
        if (e.target === ov) ov.classList.remove('open');
      });
      document.body.appendChild(ov);

      const inp = ov.querySelector('#kkCmdInput');
      const listEl = ov.querySelector('#kkCmdList');

      const renderList = () => {
        const q = (inp.value || '').trim().toLowerCase();
        const items = getCommandItems().filter((it) => !q || (it.label + ' ' + it.tag).toLowerCase().includes(q));
        if (cmdActiveIdx >= items.length) cmdActiveIdx = 0;
        listEl.innerHTML = '';
        items.forEach((it, idx) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'kk-cmd-item' + (idx === cmdActiveIdx ? ' active' : '');
          b.innerHTML = `<span>${it.label}</span><span class="kk-cmd-tag">${it.tag}</span>`;
          b.addEventListener('click', () => {
            ov.classList.remove('open');
            triggerHaptic(10);
            it.run();
          });
          listEl.appendChild(b);
        });
      };

      inp.addEventListener('input', () => { cmdActiveIdx = 0; renderList(); });
      inp.addEventListener('keydown', (e) => {
        const btns = listEl.querySelectorAll('.kk-cmd-item');
        if (e.key === 'Escape') { ov.classList.remove('open'); return; }
        if (e.key === 'ArrowDown' && btns.length) {
          e.preventDefault();
          cmdActiveIdx = (cmdActiveIdx + 1) % btns.length;
          renderList();
        } else if (e.key === 'ArrowUp' && btns.length) {
          e.preventDefault();
          cmdActiveIdx = (cmdActiveIdx - 1 + btns.length) % btns.length;
          renderList();
        } else if (e.key === 'Enter' && btns[cmdActiveIdx]) {
          e.preventDefault();
          btns[cmdActiveIdx].click();
        }
      });
      ov._renderList = renderList;
    }

    cmdActiveIdx = 0;
    const inp = ov.querySelector('#kkCmdInput');
    if (inp) inp.value = '';
    if (ov._renderList) ov._renderList();
    ov.classList.add('open');
    setTimeout(() => { if (inp) inp.focus(); }, 30);
  }

  function bindCommandPaletteShortcut() {
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        const ov = document.getElementById('kk-cmd-palette');
        if (ov && ov.classList.contains('open')) ov.classList.remove('open');
        else openCommandPalette();
      }
    });
  }

  // Live Word Stats Micro-Pill (Debounced, Zero Lag)
  let statsTimer = null;
  function updateWordStatsPill() {
    let pill = document.getElementById('kk-word-stats-pill');
    const pages = document.querySelectorAll('#pagesWrapper .doc-page:not(.ppt-slide)');
    const show = !isWelcomeVisible() && !isPptWorkspaceVisible() && pages.length > 0;
    if (!show) {
      if (pill) pill.style.display = 'none';
      return;
    }
    let text = '';
    for (let i = 0; i < pages.length; i++) text += ' ' + (pages[i].innerText || '');
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    if (words < 1) {
      if (pill) pill.style.display = 'none';
      return;
    }
    if (!pill) {
      pill = document.createElement('div');
      pill.id = 'kk-word-stats-pill';
      document.body.appendChild(pill);
    }
    const mins = Math.max(1, Math.ceil(words / 200));
    pill.textContent = `${words} words \u00B7 ${mins} min read`;
    pill.style.display = 'inline-flex';
  }

  function bindLiveWordStats() {
    document.addEventListener('input', (e) => {
      if (!e.target || !e.target.closest || !e.target.closest('#pagesWrapper')) return;
      if (statsTimer) clearTimeout(statsTimer);
      statsTimer = setTimeout(updateWordStatsPill, 260);
    }, true);
  }

  // Template Gallery (#ktTemplatesModal) Live Search + 3-Color Theme Swatches
  const TPL_THEMES = [
    { name: 'Royal Indigo', color: '#4f46e5' },
    { name: 'Emerald Editorial', color: '#059669' },
    { name: 'Slate Ink', color: '#0f172a' },
    { name: 'Warm Amber', color: '#d97706' }
  ];

  function applyTemplateAccent(color) {
    document.documentElement.style.setProperty('--kk-tpl-accent', color);
    document.querySelectorAll('#pagesWrapper .doc-page:not(.ppt-slide)').forEach((pg) => {
      pg.setAttribute('data-kk-accent', color);
    });
  }

  function enhanceTemplateGalleryModal() {
    const modal = document.getElementById('ktTemplatesModal');
    if (!modal || window.getComputedStyle(modal).display === 'none') return;
    if (modal.querySelector('#kk-tpl-enhance-bar')) return;

    const grid = modal.querySelector('[id^="kttT"]') || modal.querySelector('.grid, [style*="grid"]');
    if (!grid || !grid.parentElement) return;

    const bar = document.createElement('div');
    bar.id = 'kk-tpl-enhance-bar';
    bar.innerHTML = `
      <input type="search" id="kk-tpl-search" placeholder="Search templates (Resume, Report, Invoice, Deck...)" />
      <div class="kk-tpl-swatches" aria-label="Document accent theme">
        ${TPL_THEMES.map((t, i) => `<button type="button" class="kk-tpl-swatch ${i === 0 ? 'active' : ''}" data-color="${t.color}" title="${t.name}" style="background:${t.color};"></button>`).join('')}
      </div>
    `;
    grid.parentElement.insertBefore(bar, grid);

    const searchEl = bar.querySelector('#kk-tpl-search');
    searchEl.addEventListener('input', () => {
      const q = searchEl.value.trim().toLowerCase();
      Array.from(grid.children).forEach((card) => {
        const match = !q || (card.textContent || '').toLowerCase().includes(q);
        card.style.display = match ? '' : 'none';
      });
    });

    bar.querySelectorAll('.kk-tpl-swatch').forEach((sw) => {
      sw.addEventListener('click', () => {
        bar.querySelectorAll('.kk-tpl-swatch').forEach((x) => x.classList.remove('active'));
        sw.classList.add('active');
        applyTemplateAccent(sw.dataset.color);
        triggerHaptic(8);
      });
    });
  }


  // =========================================================================
  // 6D. v3.0 UPGRADED OLD TOOLS: POPULAR TOOL FILTERS, COMPRESS PRESETS & DROP GLOW
  // =========================================================================
  function classifyToolCard(card) {
    if (card.dataset.toolCat) return card.dataset.toolCat;
    const t = (card.textContent || '').toLowerCase();
    if (/camera|scan|qr/.test(t)) return 'scan';
    if (/cinema|motion|powerpoint|word to powerpoint|ppt/.test(t)) return 'motion';
    if (/to word|to pdf|to png|convert/.test(t)) return 'convert';
    if (/pdf|compress|zip|encrypt|organize|print/.test(t)) return 'pdf';
    return 'all';
  }

  function bindUpgradedOldTools() {
    // 1. Popular Tools Category Filter Pills
    const filterBar = document.getElementById('kkPopFilters');
    if (filterBar && !filterBar.dataset.kkWired) {
      filterBar.dataset.kkWired = '1';
      filterBar.addEventListener('click', (e) => {
        const chip = e.target && e.target.closest && e.target.closest('.kk-pop-chip');
        if (!chip) return;
        const cat = chip.dataset.cat || 'all';
        filterBar.querySelectorAll('.kk-pop-chip').forEach((c) => c.classList.toggle('active', c === chip));
        document.querySelectorAll('.popular-tool-grid .popular-tool-card, .popular-tools-grid .popular-tool-card').forEach((card) => {
          const cardCat = classifyToolCard(card);
          const show = cat === 'all' || cardCat === cat || (cat === 'convert' && /word|ppt|png|pdf to/i.test(card.textContent || ''));
          card.style.display = show ? '' : 'none';
        });
        triggerHaptic(6);
      });
    }

    // 2. Compress Preset Pill Active Sync
    const presetBtns = Array.from(document.querySelectorAll('.kk-cmp-preset'));
    const qRange = document.getElementById('compressQualityRange');
    const syncPresetActive = (val) => {
      presetBtns.forEach((b) => b.classList.toggle('btn-compress', String(b.dataset.q) === String(val)));
    };
    presetBtns.forEach((b) => {
      b.addEventListener('click', () => {
        syncPresetActive(b.dataset.q);
        triggerHaptic(8);
      });
    });
    if (qRange) {
      qRange.addEventListener('input', () => syncPresetActive(qRange.value));
    }

    // 3. Dropzone Drag-Over Glow (#heroDropzone, #combineDropzone, #compressDropzone)
    document.querySelectorAll('.hero-dropzone, .combine-dropzone').forEach((dz) => {
      if (dz.dataset.kkDragGlow) return;
      dz.dataset.kkDragGlow = '1';
      ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, () => dz.classList.add('kk-drop-active')));
      ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, () => dz.classList.remove('kk-drop-active')));
    });
  }

  // =========================================================================
  // 7. DEBOUNCED LIGHTWEIGHT SYNC (ZERO CPU SPIKES)
  // =========================================================================
  let syncTimer = null;
  function scheduleMobileSync(immediate) {
    if (immediate) {
      if (syncTimer) { clearTimeout(syncTimer); syncTimer = null; }
      rescalePresentSlide();
      syncPptMobileState();
      optimizeBodyOverlaysForPhone();
      sanitizeCopilotBubbles();
      ensureSmartQrShareButton();
      enhanceTemplateGalleryModal();
      updateWordStatsPill();
      return;
    }
    if (syncTimer) return;
    syncTimer = setTimeout(() => {
      syncTimer = null;
      rescalePresentSlide();
      syncPptMobileState();
      optimizeBodyOverlaysForPhone();
      sanitizeCopilotBubbles();
      ensureSmartQrShareButton();
      enhanceTemplateGalleryModal();
      updateWordStatsPill();
    }, 320);
  }

  function init() {
    const info = detectPlatform();
    ensureMobileMetaTags();
    syncViewportHeight();
    bindUniversalFileSniffer();
    bindPptPresentEnhancer();
    bindMobileWordBar();
    bindAndroidBackNavigation();
    bindPptPrintFix();
    bindEncryptPdfGuard();
    bindAiCopilotEnhancer();
    bindLandscapePdfAutoScroll();

    document.addEventListener('click', () => {
      if (isPhoneWidth()) setTimeout(() => scheduleMobileSync(true), 80);
    }, true);

    window.addEventListener('resize', () => {
      syncViewportHeight();
      scheduleMobileSync(false);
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

    scheduleMobileSync(true);
    setTimeout(() => scheduleMobileSync(true), 500);
    setTimeout(() => scheduleMobileSync(true), 1500);

    // Observe ONLY direct childList additions/removals on document.body (zero attribute/subtree thrash!)
    const bodyObs = new MutationObserver((muts) => {
      let relevant = false;
      for (let i = 0; i < muts.length; i++) {
        const added = muts[i].addedNodes;
        for (let j = 0; j < added.length; j++) {
          const n = added[j];
          if (
            n.nodeType === 1 &&
            n.id !== 'kk-mob-quick-fab' &&
            n.id !== 'kk-mob-quick-sheet' &&
            n.id !== 'kk-mob-word-bar' &&
            n.id !== 'kk-back-toast'
          ) {
            relevant = true;
            if (n.id === 'kkt-ppt-present') {
              rescalePresentSlide();
              requestAnimationFrame(rescalePresentSlide);
              setTimeout(rescalePresentSlide, 16);
            }
          }
        }
        if (muts[i].removedNodes.length) relevant = true;
      }
      if (relevant) scheduleMobileSync(false);
    });
    bodyObs.observe(document.body, { childList: true, subtree: false });

    initOsShareAndFileHandlers();
    initPostActionHandoffs();
    console.info(`[KaakithamPlatformOpt v3.2] Active (${info.os.toUpperCase()}, mobile=${isPhoneWidth()}).`);
  }


  /* === v3.1 OS File Handling (Multi-file) & Android Web Share Target Router === */
  function formatBytesShort(bytes) {
    if (!bytes || bytes < 1024) return (bytes || 0) + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function injectFilesToInput(inputId, files) {
    const input = document.getElementById(inputId);
    if (!input || !files || !files.length) return false;
    try {
      const dt = new DataTransfer();
      files.forEach((f) => dt.items.add(f));
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    } catch (_) {
      return false;
    }
  }

  function closeShareSheet() {
    const el = document.getElementById('kk-share-sheet-backdrop');
    if (el) el.remove();
  }

  function showIncomingFilesSheet(files, sourceLabel) {
    if (!files || !files.length) return;
    closeShareSheet();

    const allImages = files.every((f) => (f.type || '').startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(f.name));
    const canCompress = files.some((f) => /\.pdf$/i.test(f.name) || (f.type || '').startsWith('image/') || (f.type || '').startsWith('video/'));
    const canCombine = files.length >= 2 && files.every((f) => /\.(pdf|docx?|pptx?)$/i.test(f.name));

    const backdrop = document.createElement('div');
    backdrop.id = 'kk-share-sheet-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');

    const rowsHtml = files.slice(0, 8).map((f) => (
      `<div class="kk-share-file-row">
        <span class="kk-share-file-name">${String(f.name || 'file').replace(/[<>&"]/g, '')}</span>
        <span class="kk-share-file-size">${formatBytesShort(f.size)}</span>
      </div>`
    )).join('') + (files.length > 8 ? `<div class="kk-share-file-row"><span class="kk-share-file-name">+${files.length - 8} more files</span></div>` : '');

    backdrop.innerHTML = `
      <div class="kk-share-sheet">
        <div class="kk-share-sheet-hdr">
          <div>
            <div class="kk-share-sheet-title">${sourceLabel || 'Incoming Files'} (${files.length})</div>
            <div class="kk-share-sheet-sub">100% local · Choose what to do with ${files.length === 1 ? 'this file' : 'these files'}</div>
          </div>
          <button type="button" class="kk-share-sheet-close" aria-label="Close">×</button>
        </div>
        <div class="kk-share-file-list">${rowsHtml}</div>
        <div class="kk-share-actions">
          <button type="button" class="kk-share-act-btn primary" data-kk-act="open">
            <strong>${allImages && files.length > 1 ? '📄 Convert Images to PDF' : '📂 Open in Editor'}</strong>
            <span>${allImages && files.length > 1 ? 'Build a multi-page PDF locally' : 'View, annotate, or edit right away'}</span>
          </button>
          ${canCompress ? `<button type="button" class="kk-share-act-btn" data-kk-act="compress">
            <strong>🗜️ Compress Now</strong>
            <span>Shrink for email or portal KB limits</span>
          </button>` : ''}
          ${canCombine ? `<button type="button" class="kk-share-act-btn" data-kk-act="packet">
            <strong>📚 Assemble PDF Packet</strong>
            <span>Cover page, exact TOC &amp; A4 binder</span>
          </button>` : ''}
          ${canCombine ? `<button type="button" class="kk-share-act-btn" data-kk-act="combine">
            <strong>🧩 Merge / Combine</strong>
            <span>Join ${files.length} files in one doc</span>
          </button>` : ''}
          <button type="button" class="kk-share-act-btn" data-kk-act="zip">
            <strong>📦 Pack into ZIP</strong>
            <span>Bundle locally with JSZip</span>
          </button>
        </div>
      </div>
    `;

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop || e.target.closest('.kk-share-sheet-close')) {
        closeShareSheet();
        return;
      }
      const btn = e.target.closest('[data-kk-act]');
      if (!btn) return;
      const act = btn.getAttribute('data-kk-act');
      closeShareSheet();

      if (act === 'open') {
        if (allImages && files.length > 1 && typeof window.openImagesAsPDF === 'function') {
          window.openImagesAsPDF(files);
        } else if (typeof window.handleSingleOpen === 'function') {
          window.handleSingleOpen(files[0]);
        }
      } else if (act === 'compress') {
        if (typeof window.openStudioTool === 'function') window.openStudioTool('compress');
        setTimeout(() => injectFilesToInput('compressFilesInput', files), 80);
      } else if (act === 'packet') {
        if (global.KaakithamPacketStudio && typeof global.KaakithamPacketStudio.open === 'function') {
          global.KaakithamPacketStudio.open(files);
        }
      } else if (act === 'combine') {
        if (typeof window.openStudioTool === 'function') window.openStudioTool('combine');
        setTimeout(() => injectFilesToInput('combineFilesInput', files), 80);
      } else if (act === 'zip') {
        if (typeof window.openStudioTool === 'function') window.openStudioTool('zip');
        setTimeout(() => injectFilesToInput('zipCreateFilesInput', files), 80);
      }
    });

    document.body.appendChild(backdrop);
  }

  async function consumeSharedInbox() {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('shared') !== '1') return;

      params.delete('shared');
      const cleanUrl = window.location.pathname + (params.toString() ? '?' + params.toString() : '') + window.location.hash;
      try { window.history.replaceState({}, '', cleanUrl); } catch (_) {}

      if (!('caches' in window)) return;
      const cache = await caches.open('kaakitham-share-inbox-v1');
      const metaRes = await cache.match('./__kk_share__/meta.json');
      if (!metaRes) return;
      const meta = await metaRes.json();

      const files = [];
      for (const item of (meta.files || [])) {
        const res = await cache.match(item.key);
        if (!res) continue;
        const blob = await res.blob();
        files.push(new File([blob], item.name || 'shared-file', { type: item.type || blob.type || 'application/octet-stream' }));
      }
      await caches.delete('kaakitham-share-inbox-v1').catch(() => {});

      if (files.length > 0) {
        showIncomingFilesSheet(files, 'Shared to Kaakitham');
      } else if (meta.title || meta.text || meta.url) {
        if (typeof window.createNewDocument === 'function') {
          window.createNewDocument('word');
          const titleEl = document.getElementById('docTitle');
          if (titleEl) titleEl.value = (meta.title || 'Shared Note').slice(0, 80);
        }
      }
    } catch (_) {}
  }

  function initOsShareAndFileHandlers() {
    consumeSharedInbox();

    if ('launchQueue' in window && typeof window.launchQueue.setConsumer === 'function') {
      window.launchQueue.setConsumer(async (launchParams) => {
        if (!launchParams || !Array.isArray(launchParams.files) || launchParams.files.length === 0) return;
        try {
          const files = [];
          for (const handle of launchParams.files) {
            if (handle && typeof handle.getFile === 'function') {
              const f = await handle.getFile();
              if (f) files.push(f);
            }
          }
          if (files.length === 1 && typeof window.handleSingleOpen === 'function') {
            await window.handleSingleOpen(files[0]);
          } else if (files.length > 1) {
            showIncomingFilesSheet(files, 'Opened with Kaakitham');
          }
        } catch (_) {}
      });
    }
  }


  /* === v3.2 Smart Post-Action Handoff Chips === */
  let handoffTimer = null;

  function closeHandoffBar() {
    if (handoffTimer) { clearTimeout(handoffTimer); handoffTimer = null; }
    const el = document.getElementById('kk-handoff-bar');
    if (el) el.remove();
  }

  function showPostActionHandoff(files, titleText) {
    if (!files || !files.length) return;
    closeHandoffBar();

    const firstPdf = files.find((f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf');
    const canNativeShare = Boolean(navigator.share && navigator.canShare && (() => {
      try { return navigator.canShare({ files }); } catch (_) { return false; }
    })());

    const bar = document.createElement('div');
    bar.id = 'kk-handoff-bar';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Next actions');

    const chips = [];
    if (firstPdf && global.KaakithamPdfSecurity && typeof global.KaakithamPdfSecurity.openWithFile === 'function') {
      chips.push(`<button type="button" class="kk-handoff-chip accent" data-hf="scrub">🛡️ Scrub Metadata</button>`);
      chips.push(`<button type="button" class="kk-handoff-chip" data-hf="protect">🔐 Password Lock</button>`);
    }
    chips.push(`<button type="button" class="kk-handoff-chip" data-hf="zip">📦 Pack into ZIP</button>`);
    if (canNativeShare) {
      chips.push(`<button type="button" class="kk-handoff-chip" data-hf="share">📤 Share (${files.length})</button>`);
    }

    bar.innerHTML = `
      <div class="kk-handoff-top">
        <span class="kk-handoff-title">${titleText || `Done (${files.length} file${files.length === 1 ? '' : 's'}) · Next step:`}</span>
        <button type="button" class="kk-handoff-close" aria-label="Dismiss">×</button>
      </div>
      <div class="kk-handoff-chips">${chips.join('')}</div>
    `;

    bar.addEventListener('click', async (e) => {
      if (e.target.closest('.kk-handoff-close')) { closeHandoffBar(); return; }
      const btn = e.target.closest('[data-hf]');
      if (!btn) return;
      const act = btn.getAttribute('data-hf');
      closeHandoffBar();

      if (act === 'scrub' && firstPdf && global.KaakithamPdfSecurity) {
        global.KaakithamPdfSecurity.openWithFile(firstPdf, 'metadata');
      } else if (act === 'protect' && firstPdf && global.KaakithamPdfSecurity) {
        global.KaakithamPdfSecurity.openWithFile(firstPdf, 'protect');
      } else if (act === 'zip') {
        if (typeof window.openStudioTool === 'function') window.openStudioTool('zip');
        setTimeout(() => injectFilesToInput('zipCreateFilesInput', files), 80);
      } else if (act === 'share' && navigator.share) {
        try {
          await navigator.share({ title: 'Shared from Kaakitham Studio', files });
        } catch (_) {}
      }
    });

    document.body.appendChild(bar);
    handoffTimer = setTimeout(closeHandoffBar, 18000);
  }

  function initPostActionHandoffs() {
    window.addEventListener('kaakitham:compress-done', (ev) => {
      const detail = (ev && ev.detail) || {};
      const files = Array.isArray(detail.files) ? detail.files : [];
      if (!files.length) return;
      const lbl = detail.targetKb > 0
        ? `🎯 Compressed (≤ ${detail.targetKb} KB target) · Next step:`
        : `🗜️ Compressed ${files.length} file${files.length === 1 ? '' : 's'} · Next step:`;
      showPostActionHandoff(files, lbl);
    });
  }

  global.KaakithamPlatformOpt = {
    detect: detectPlatform,
    syncViewport: syncViewportHeight,
    syncMobile: () => scheduleMobileSync(true),
    rescalePresent: rescalePresentSlide,
    normalizeFile: normalizeAndroidFile,
    hideWordBar: hideWordBar,
    openCommandPalette: openCommandPalette,
    showIncomingFilesSheet: showIncomingFilesSheet,
    showHandoff: showPostActionHandoff
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);