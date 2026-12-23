/* Kaakitham UI & Word Editor Fixes:
   1. Preserve selected text when applying Callout style
   2. Auto-disable Draw mode when clicking other Insert tools
   3. Ensure Page Borders (classic/double/accent) render visibly over Cover Pages
   4. Unify Word Count across Document Stats sidebar, bottom status bar, and Word Count modal
   5. Clear stuck Read Aloud highlights on Stop/Pause/End/Tab Switch/Zen Mode
   6. Keep Show Ruler visible in Web Layout */
(function () {
  'use strict';

  const CALLOUT_PLACEHOLDER = 'Note: Add a key highlight, tip, or summary here.';
  let pendingCalloutHtml = '';
  let pendingCalloutAt = 0;
  let readAloudPollTimer = null;

  /* 1. CSS for visible inset Page Borders and Web Layout Ruler */
  function injectFixStyles() {
    if (document.getElementById('ktUiFixesStyles')) return;
    const s = document.createElement('style');
    s.id = 'ktUiFixesStyles';
    s.textContent = [
      '.doc-page[data-kt-page-border="classic"]::after{content:"";position:absolute;inset:18px;border:1.5px solid #334155;pointer-events:none;z-index:14;box-sizing:border-box;}',
      '.doc-page[data-kt-page-border="double"]::after{content:"";position:absolute;inset:16px;border:5px double #334155;pointer-events:none;z-index:14;box-sizing:border-box;}',
      '.doc-page[data-kt-page-border="accent"]::after{content:"";position:absolute;inset:14px 20px;border-top:5px solid #4f46e5;border-bottom:1.5px solid #4f46e5;pointer-events:none;z-index:14;box-sizing:border-box;}',
      'body.msw-web-layout.kt-ruler-force [id*="ruler" i],body.msw-web-layout.kt-ruler-force [class*="ruler" i]{display:flex!important;visibility:visible!important;opacity:1!important;max-width:100%!important;}'
    ].join('');
    document.head.appendChild(s);
  }

  function getPagesList() {
    if (typeof pages !== 'undefined' && Array.isArray(pages)) return pages;
    if (Array.isArray(window.pages)) return window.pages;
    return [];
  }

  /* 2. Auto-disable Draw mode when switching to other Insert/Page tools */
  function exitDrawModeIfActive() {
    if (document.body.classList.contains('draw-mode') && typeof window.toggleDrawMode === 'function') {
      window.toggleDrawMode();
    }
  }

  ['openSignatureModal', 'addPage', 'insertTable', 'triggerInsertImage', 'addFloatingTextBox'].forEach(fnName => {
    if (typeof window[fnName] === 'function' && !window[fnName].__ktDrawGuard) {
      const orig = window[fnName];
      const wrapped = function () {
        exitDrawModeIfActive();
        return orig.apply(this, arguments);
      };
      wrapped.__ktDrawGuard = true;
      window[fnName] = wrapped;
    }
  });

  /* 3. Clear stuck Read Aloud highlights */
  function clearReadAloudHighlights() {
    const root = document.getElementById('pagesWrapper') || document;
    root.querySelectorAll('[class]').forEach(el => {
      const toRemove = Array.from(el.classList).filter(c => /read-?aloud|speaking|tts-active|tts-hl|kt-read|msw-read/i.test(c));
      if (toRemove.length) toRemove.forEach(c => el.classList.remove(c));
    });
    root.querySelectorAll('mark[data-read-aloud], span[data-read-aloud], [data-kt-reading]').forEach(el => {
      if (el.tagName === 'MARK' || el.tagName === 'SPAN') {
        const frag = document.createDocumentFragment();
        while (el.firstChild) frag.appendChild(el.firstChild);
        el.replaceWith(frag);
      } else {
        el.removeAttribute('data-kt-reading');
        if (el.style.backgroundColor) el.style.backgroundColor = '';
      }
    });
    /* Also clear inline yellow highlight left on a block immediately after Read Aloud stops */
    root.querySelectorAll('.page-editable [style*="background"]').forEach(el => {
      const bg = (el.style.backgroundColor || '').replace(/\s+/g, '').toLowerCase();
      if (el.dataset.ktTtsBg === '1' || bg === 'rgb(254,240,138)' || bg === 'rgb(254,249,195)' || bg === 'rgb(253,224,71)' || bg === '#fef08a' || bg === '#fef9c3') {
        if (!el.closest('mark') && el.tagName !== 'MARK') {
          el.style.backgroundColor = '';
          delete el.dataset.ktTtsBg;
        }
      }
    });
  }

  function startReadAloudWatcher() {
    if (readAloudPollTimer) return;
    readAloudPollTimer = setInterval(() => {
      if (!window.speechSynthesis) {
        clearInterval(readAloudPollTimer);
        readAloudPollTimer = null;
        return;
      }
      if (!window.speechSynthesis.speaking && !window.speechSynthesis.pending) {
        clearReadAloudHighlights();
        clearInterval(readAloudPollTimer);
        readAloudPollTimer = null;
      }
    }, 350);
  }

  if (window.speechSynthesis) {
    try {
      const origSpeak = window.speechSynthesis.speak.bind(window.speechSynthesis);
      const origCancel = window.speechSynthesis.cancel.bind(window.speechSynthesis);
      const origPause = window.speechSynthesis.pause.bind(window.speechSynthesis);

      window.speechSynthesis.speak = function (utterance) {
        if (utterance && typeof utterance.addEventListener === 'function') {
          const onFinish = () => setTimeout(() => {
            if (!window.speechSynthesis.speaking && !window.speechSynthesis.pending) {
              clearReadAloudHighlights();
            }
          }, 50);
          utterance.addEventListener('end', onFinish, { once: true });
          utterance.addEventListener('error', onFinish, { once: true });
        }
        startReadAloudWatcher();
        return origSpeak(utterance);
      };
      window.speechSynthesis.cancel = function () {
        const res = origCancel();
        clearReadAloudHighlights();
        return res;
      };
      window.speechSynthesis.pause = function () {
        const res = origPause();
        clearReadAloudHighlights();
        return res;
      };
    } catch (_) {}
  }

  /* 4. Accurate, unified Word Count (fixes detached innerText block-merging bug + includes text boxes) */
  function extractCleanText(html) {
    if (!html) return '';
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    tmp.querySelectorAll('script, style, del.kt-del, .kaakitham-export-hide').forEach(n => n.remove());
    tmp.querySelectorAll('br').forEach(br => br.replaceWith(document.createTextNode(' ')));
    tmp.querySelectorAll('p, div, h1, h2, h3, h4, h5, h6, li, td, th, tr, blockquote, pre').forEach(el => {
      el.appendChild(document.createTextNode(' '));
    });
    return (tmp.textContent || '').replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function computeUnifiedStats() {
    const list = getPagesList();
    let combined = [];
    list.forEach(p => {
      if (!p) return;
      const t = extractCleanText(p.html || '');
      if (t) combined.push(t);
      if (Array.isArray(p.boxes)) {
        p.boxes.forEach(b => {
          const bt = extractCleanText((b && b.html) || '');
          if (bt) combined.push(bt);
        });
      }
    });
    const fullText = combined.join(' ').trim();
    const words = fullText ? fullText.split(/\s+/).filter(Boolean).length : 0;
    const charsWithSpaces = fullText.length;
    const charsNoSpaces = fullText.replace(/\s+/g, '').length;
    return { pages: list.length, words, charsWithSpaces, charsNoSpaces };
  }
  window.getKaakithamUnifiedStats = computeUnifiedStats;

  function syncStatsUI() {
    const st = computeUnifiedStats();
    const statPages = document.getElementById('statPages');
    const navBadge = document.getElementById('navCountBadge');
    const statWords = document.getElementById('statWords');
    const statChars = document.getElementById('statChars');
    const statRead = document.getElementById('statReadTime');
    if (statPages) statPages.textContent = String(st.pages);
    if (navBadge) navBadge.textContent = String(st.pages);
    if (statWords) statWords.textContent = st.words.toLocaleString();
    if (statChars) statChars.textContent = st.charsNoSpaces.toLocaleString();
    if (statRead) statRead.textContent = `${st.words === 0 ? 0 : Math.max(1, Math.ceil(st.words / 200))}m`;

    /* Sync bottom status bar word count if rendered by msword/word-pro */
    document.querySelectorAll('[id*="status" i] span, [class*="status" i] span, [id*="wordcount" i]').forEach(el => {
      if (el.children.length === 0 && /^Words:\s*[\d,]+$/i.test((el.textContent || '').trim())) {
        el.textContent = `Words: ${st.words.toLocaleString()}`;
      }
    });
  }

  if (typeof window.updateStats === 'function' && !window.updateStats.__ktUnified) {
    const origUpdateStats = window.updateStats;
    const wrappedStats = function () {
      origUpdateStats.apply(this, arguments);
      syncStatsUI();
    };
    wrappedStats.__ktUnified = true;
    window.updateStats = wrappedStats;
  }

  /* 5. Sync Page Borders onto .doc-page cards after renderPages() */
  function syncPageBorders() {
    const list = getPagesList();
    const cards = document.querySelectorAll('#pagesWrapper .doc-page');
    cards.forEach((card, idx) => {
      const p = list[idx];
      const border = p && !p.isSlide ? p.pageBorder : '';
      if (border === 'classic' || border === 'double' || border === 'accent') {
        card.setAttribute('data-kt-page-border', border);
      } else {
        card.removeAttribute('data-kt-page-border');
      }
    });
  }

  if (typeof window.renderPages === 'function' && !window.renderPages.__ktUiFixesWrapped) {
    const origRender = window.renderPages;
    const wrappedRender = function () {
      const res = origRender.apply(this, arguments);
      syncPageBorders();
      syncStatsUI();
      return res;
    };
    wrappedRender.__ktUiFixesWrapped = true;
    window.renderPages = wrappedRender;
  }

  /* 6. Capture selection before Callout clicks & handle ribbon interactions */
  document.addEventListener('mousedown', (e) => {
    const btn = e.target && e.target.closest ? e.target.closest('button') : null;
    if (!btn) return;
    const label = `${btn.textContent || ''} ${btn.title || ''} ${btn.getAttribute('aria-label') || ''}`.trim();

    if (/\bcallout\b/i.test(label)) {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
        const range = sel.getRangeAt(0);
        const anc = range.commonAncestorContainer;
        const ancEl = anc.nodeType === 3 ? anc.parentElement : anc;
        if (ancEl && ancEl.closest('#pagesWrapper .page-editable')) {
          const frag = range.cloneContents();
          const holder = document.createElement('div');
          holder.appendChild(frag);
          const html = holder.innerHTML.trim();
          if (html && holder.textContent.trim()) {
            pendingCalloutHtml = html;
            pendingCalloutAt = Date.now();
          }
        }
      }
    }
  }, true);

  document.addEventListener('click', (e) => {
    const btn = e.target && e.target.closest ? e.target.closest('button, select') : null;
    if (!btn) return;
    const label = `${btn.textContent || ''} ${btn.title || ''} ${btn.getAttribute('aria-label') || ''}`.trim();

    /* Auto-disable Draw mode when picking other Insert tools */
    if (document.body.classList.contains('draw-mode') &&
        !/\b(draw|ink|pen|clear ink)\b/i.test(label) &&
        /\b(sign|cover page|symbol|equation|page break|footnote|bookmark|comment|table|image|text box|\+ page|chart|smartart|callout)\b/i.test(label)) {
      exitDrawModeIfActive();
    }

    /* Restore user's selected text into Callout if placeholder overwrote it */
    if (/\bcallout\b/i.test(label) && pendingCalloutHtml && (Date.now() - pendingCalloutAt) < 1500) {
      const savedHtml = pendingCalloutHtml;
      pendingCalloutHtml = '';
      setTimeout(() => {
        const callouts = document.querySelectorAll('#pagesWrapper .kt-callout, #pagesWrapper [data-kt-callout]');
        for (let i = callouts.length - 1; i >= 0; i--) {
          const box = callouts[i];
          if ((box.textContent || '').includes(CALLOUT_PLACEHOLDER)) {
            box.innerHTML = savedHtml;
            if (typeof syncAllEditablesToState === 'function') syncAllEditablesToState();
            if (typeof pushHistorySnapshot === 'function') pushHistorySnapshot();
            if (typeof scheduleAutosave === 'function') scheduleAutosave();
            break;
          }
        }
      }, 25);
    }

    /* Clear Read Aloud highlight when pausing/stopping or switching to View / Web Layout / Zen */
    if (/\b(stop|pause|focus|zen|web layout|print layout|home|insert|layout|view|pdf studio)\b/i.test(label)) {
      if (!window.speechSynthesis || !window.speechSynthesis.speaking || /\b(stop|pause|focus|zen)\b/i.test(label)) {
        setTimeout(clearReadAloudHighlights, 40);
      }
    }

    /* Re-sync Page Border overlay after selecting a border */
    if (/\bborder\b/i.test(label)) {
      setTimeout(syncPageBorders, 40);
    }

    /* Keep Show Ruler visible in Web Layout */
    if (/\bshow ruler\b|\bruler\b/i.test(label)) {
      setTimeout(() => {
        const ruler = document.getElementById('mswRuler');
        const isActive = (ruler ? !ruler.hidden : false) || btn.classList.contains('active') || btn.getAttribute('aria-pressed') === 'true';
        document.body.classList.toggle('kt-ruler-force', isActive);
      }, 30);
    }
  }, false);

  document.addEventListener('change', (e) => {
    const sel = e.target;
    if (sel && sel.tagName === 'SELECT') {
      const info = `${sel.id || ''} ${sel.title || ''} ${sel.getAttribute('aria-label') || ''}`;
      if (/border/i.test(info)) setTimeout(syncPageBorders, 40);
    }
  });

  injectFixStyles();
  syncPageBorders();
  syncStatsUI();
})();