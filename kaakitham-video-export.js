/*!
 * Kaakitham Slideshow Video Recorder (.webm) & Voiceover Studio (Phase 3)
 * Dual-Engine HD Video Exporter for:
 *   1) Uploaded PPTX Workspace (#kkt-ppt-root .kkt-ppt-fit-box > .kkt-ppt-fit-inner)
 *   2) Native Kaakitham PPT / Document Editor (#pagesWrapper .doc-page)
 *
 * Features:
 *   - Records live 30fps HD .webm video capturing ALL CSS animations, 3D cubes,
 *     Honeycomb Pan, Flashlight Sweep, Animated Infographics, and Brush Masks.
 *   - Auto-advances through every slide with 6 cinema transitions + auto-stops
 *     after the final slide (or manual Stop / Esc anytime).
 *   - Optional Microphone Voiceover Narration mixed into the video stream.
 *   - Broadcast-clean stage (hides editor drag handles, resize squares & page labels).
 *   - Built-in Video Preview Player modal + 1-click .webm download.
 *   - Auto-docks "🎬 Record Video" button into Kaakitham ribbon & right sidebar.
 */
(function (global) {
  'use strict';

  if (global.__kaakithamVideoExportLoaded) return;
  global.__kaakithamVideoExportLoaded = true;

  const TRANSITIONS = [
    { id: 'morph',      label: 'Morph Zoom' },
    { id: 'curtain',    label: 'Airplane Curtain' },
    { id: 'pagecurl',   label: 'Page Curl' },
    { id: 'flashlight', label: 'Flashlight Sweep' },
    { id: 'push',       label: 'Slide Push' },
    { id: 'none',       label: 'Instant Cut' }
  ];

  const state = {
    secPerSlide: 5,
    transition: 'morph',
    bitrate: 5000000, // 5 Mbps HD
    micEnabled: false,
    autoAdvance: true,
    recording: false,
    slides: [],
    idx: 0,
    chunks: [],
    lastBlobUrl: null,
    lastBlobSize: 0
  };

  let modalEl = null;
  let stageOverlay = null;
  let mediaRecorder = null;
  let displayStream = null;
  let micStream = null;
  let audioCtx = null;
  let advanceTimer = null;
  let dockTimer = null;

  // =========================================================================
  // 1. STYLES
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('kk-vid-styles')) return;
    const style = document.createElement('style');
    style.id = 'kk-vid-styles';
    style.textContent = `
      .kk-vid-ribbon-btn {
        display: inline-flex; align-items: center; gap: 5px;
        padding: 5px 11px; margin-left: 6px; border-radius: 7px;
        border: 1px solid #dc2626;
        background: linear-gradient(135deg, #ef4444, #b91c1c);
        color: #fff; font-size: 12px; font-weight: 600; cursor: pointer;
        box-shadow: 0 2px 6px rgba(239,68,68,0.28);
        transition: transform .15s, box-shadow .15s; white-space: nowrap;
      }
      .kk-vid-ribbon-btn:hover { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(239,68,68,0.42); }

      .kk-vid-side-card {
        margin-top: 8px; padding: 10px; border-radius: 10px;
        background: linear-gradient(135deg, #fef2f2, #fee2e2);
        border: 1px solid #fca5a5; display: flex; flex-direction: column; gap: 6px;
      }
      .kk-vid-side-card button {
        width: 100%; padding: 7px 10px; border-radius: 7px; border: none;
        background: linear-gradient(135deg, #ef4444, #b91c1c);
        color: #fff; font-size: 11px; font-weight: 600; cursor: pointer;
      }
      .kk-vid-side-card button:hover { filter: brightness(1.06); }

      /* Setup & Preview Modal */
      #kk-vid-modal-overlay {
        position: fixed; inset: 0; z-index: 999993;
        background: rgba(15, 23, 42, 0.74); backdrop-filter: blur(5px);
        display: none; align-items: center; justify-content: center;
        padding: 16px;
        font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      }
      #kk-vid-modal-overlay.open { display: flex; }

      .kk-vid-modal {
        width: min(560px, 95vw); max-height: 92vh; overflow-y: auto;
        background: #ffffff; border-radius: 14px;
        box-shadow: 0 24px 64px rgba(0,0,0,0.42);
        border: 1px solid #e2e8f0; display: flex; flex-direction: column;
      }
      .kk-vid-head {
        display: flex; align-items: center; justify-content: space-between;
        padding: 14px 18px; border-bottom: 1px solid #e2e8f0;
        background: linear-gradient(90deg, #fef2f2, #ffffff);
      }
      .kk-vid-title { font-size: 15px; font-weight: 700; color: #0f172a; }
      .kk-vid-close {
        width: 30px; height: 30px; border-radius: 8px; border: 1px solid #e2e8f0;
        background: #fff; color: #475569; font-size: 18px; cursor: pointer;
      }
      .kk-vid-close:hover { background: #fee2e2; color: #dc2626; }

      .kk-vid-body { padding: 16px 18px; display: flex; flex-direction: column; gap: 12px; }
      .kk-vid-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
      .kk-vid-field label {
        display: block; font-size: 11px; font-weight: 700; color: #475569;
        margin-bottom: 4px; text-transform: uppercase; letter-spacing: .03em;
      }
      .kk-vid-field select {
        width: 100%; padding: 8px 10px; border-radius: 8px;
        border: 1px solid #cbd5e1; font-size: 12.5px; background: #fff; color: #0f172a;
      }
      .kk-vid-toggle {
        display: flex; align-items: center; justify-content: space-between;
        padding: 10px 12px; border-radius: 9px; background: #f8fafc;
        border: 1px solid #e2e8f0; font-size: 12.5px; font-weight: 600; color: #1e293b;
        cursor: pointer;
      }
      .kk-vid-toggle input { width: 16px; height: 16px; accent-color: #ef4444; cursor: pointer; }
      .kk-vid-note {
        font-size: 11.5px; color: #475569; background: #f1f5f9;
        padding: 9px 11px; border-radius: 8px; line-height: 1.45;
      }
      .kk-vid-preview-box {
        display: none; flex-direction: column; gap: 10px;
        padding: 12px; border-radius: 10px; background: #0f172a; color: #f8fafc;
      }
      .kk-vid-preview-box.show { display: flex; }
      .kk-vid-preview-box video {
        width: 100%; border-radius: 8px; background: #000; max-height: 280px;
      }
      .kk-vid-foot {
        padding: 12px 18px; border-top: 1px solid #e2e8f0;
        display: flex; justify-content: flex-end; gap: 8px; background: #fff;
      }
      .kk-vid-btn {
        padding: 8px 15px; border-radius: 8px; font-size: 12.5px; font-weight: 600;
        cursor: pointer; border: 1px solid #cbd5e1; background: #fff; color: #0f172a;
      }
      .kk-vid-btn.rec {
        background: linear-gradient(135deg, #ef4444, #b91c1c);
        border-color: #b91c1c; color: #fff;
      }
      .kk-vid-btn.dl {
        background: linear-gradient(135deg, #10b981, #047857);
        border-color: #047857; color: #fff;
      }

      /* Broadcast-Clean Recording Stage */
      #kk-vid-stage-overlay {
        position: fixed; inset: 0; z-index: 999997;
        background: #030712; display: none;
        align-items: center; justify-content: center;
        overflow: hidden; perspective: 1600px;
        font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      }
      #kk-vid-stage-overlay.open { display: flex; }

      .kk-vid-slide-holder {
        position: absolute; transform-origin: center center;
        border-radius: 4px; overflow: hidden; background: #ffffff;
        box-shadow: 0 24px 80px rgba(0,0,0,0.75);
        will-change: transform, opacity, clip-path;
      }
      /* Hide all editor chrome inside recorded slides */
      .kk-vid-slide-holder .kk-fx-slide-bar,
      .kk-vid-slide-holder .kkt-ppt-obj-handles,
      .kk-vid-slide-holder .resize-handle,
      .kk-vid-slide-holder .floating-box-handle,
      .kk-vid-slide-holder .floating-box-del,
      .kk-vid-slide-holder .page-footer-bar,
      .kk-vid-slide-holder .page-number,
      .kk-vid-slide-holder [data-kk-editor-only] {
        display: none !important;
      }
      .kk-vid-slide-holder * { outline: none !important; }

      .kk-vid-countdown {
        position: fixed; inset: 0; z-index: 999999;
        background: rgba(3, 7, 18, 0.85); color: #fff;
        display: none; align-items: center; justify-content: center;
        flex-direction: column; gap: 10px;
      }
      .kk-vid-countdown.show { display: flex; }
      .kk-vid-countdown-num {
        font-size: 96px; font-weight: 900; color: #ef4444;
        text-shadow: 0 0 40px rgba(239,68,68,0.6);
      }

      /* Tiny corner Stop pill (only visible on hover so video stays clean) */
      .kk-vid-rec-pill {
        position: fixed; top: 14px; right: 14px; z-index: 999998;
        display: flex; align-items: center; gap: 8px;
        padding: 6px 12px; border-radius: 999px;
        background: rgba(15, 23, 42, 0.82); color: #fff;
        border: 1px solid rgba(255,255,255,0.18); font-size: 12px; font-weight: 600;
        opacity: 0.12; transition: opacity .2s;
      }
      .kk-vid-rec-pill:hover { opacity: 1; }
      .kk-vid-rec-dot {
        width: 9px; height: 9px; border-radius: 50%; background: #ef4444;
        animation: kkVidBlink 1s infinite;
      }
      @keyframes kkVidBlink { 0%,100%{opacity:1} 50%{opacity:.25} }
      .kk-vid-rec-pill button {
        border: none; border-radius: 999px; padding: 3px 9px;
        background: #ef4444; color: #fff; font-size: 11px; font-weight: 700; cursor: pointer;
      }

      /* Transitions */
      @keyframes kkVidMorphIn  { 0%{opacity:0;transform:var(--kk-scale) scale(.92);filter:blur(4px)} 100%{opacity:1;transform:var(--kk-scale) scale(1);filter:blur(0)} }
      @keyframes kkVidMorphOut { 0%{opacity:1;transform:var(--kk-scale) scale(1)} 100%{opacity:0;transform:var(--kk-scale) scale(1.06);filter:blur(3px)} }
      @keyframes kkVidCurtain  { 0%{clip-path:inset(0 50% 0 50%);opacity:.4} 100%{clip-path:inset(0 0% 0 0%);opacity:1} }
      @keyframes kkVidCurlIn   { 0%{opacity:0;transform:var(--kk-scale) rotateY(-58deg) translateX(8%);transform-origin:left center} 100%{opacity:1;transform:var(--kk-scale) rotateY(0) translateX(0);transform-origin:left center} }
      @keyframes kkVidCurlOut  { 0%{opacity:1;transform:var(--kk-scale) rotateY(0);transform-origin:left center} 100%{opacity:0;transform:var(--kk-scale) rotateY(45deg);transform-origin:left center} }
      @keyframes kkVidFlash    { 0%{clip-path:circle(0% at 15% 50%);opacity:.6} 55%{clip-path:circle(55% at 62% 48%);opacity:1} 100%{clip-path:circle(145% at 50% 50%);opacity:1} }
      @keyframes kkVidPushIn   { 0%{opacity:.25;transform:var(--kk-scale) translateX(100%)} 100%{opacity:1;transform:var(--kk-scale) translateX(0)} }
      @keyframes kkVidPushOut  { 0%{opacity:1;transform:var(--kk-scale) translateX(0)} 100%{opacity:.15;transform:var(--kk-scale) translateX(-100%)} }

      .kk-vtr-morph-in      { animation: kkVidMorphIn .55s cubic-bezier(.22,1,.36,1) both; }
      .kk-vtr-morph-out     { animation: kkVidMorphOut .42s ease both; }
      .kk-vtr-curtain-in    { animation: kkVidCurtain .65s cubic-bezier(.22,1,.36,1) both; }
      .kk-vtr-pagecurl-in   { animation: kkVidCurlIn .68s cubic-bezier(.22,1,.36,1) both; }
      .kk-vtr-pagecurl-out  { animation: kkVidCurlOut .5s ease both; }
      .kk-vtr-flashlight-in { animation: kkVidFlash .72s cubic-bezier(.22,1,.36,1) both; }
      .kk-vtr-push-in       { animation: kkVidPushIn .48s cubic-bezier(.22,1,.36,1) both; }
      .kk-vtr-push-out      { animation: kkVidPushOut .45s ease both; }

      .kk-vid-toast {
        position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%);
        z-index: 999999; background: #0f172a; color: #fff; padding: 9px 16px;
        border-radius: 999px; font-size: 12px; font-weight: 600;
        box-shadow: 0 10px 28px rgba(0,0,0,0.35);
      }
    `;
    document.head.appendChild(style);
  }

  function toast(msg) {
    const t = document.createElement('div');
    t.className = 'kk-vid-toast';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2600);
  }

  function isVis(el) {
    if (!el || !document.body.contains(el)) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  // =========================================================================
  // 2. DUAL-ENGINE CLEAN SLIDE COLLECTOR
  // =========================================================================
  function sanitizeClone(sourceEl) {
    const clone = sourceEl.cloneNode(true);
    const removeSel = [
      '.kk-fx-slide-bar',
      '.kkt-ppt-obj-handles',
      '.resize-handle',
      '.floating-box-handle',
      '.floating-box-del',
      '.page-footer-bar',
      '.page-number',
      '[data-kk-editor-only]'
    ].join(',');
    clone.querySelectorAll(removeSel).forEach(n => n.remove());

    // Also strip text-only "Drag" or "Page X of Y" helper chips if present
    clone.querySelectorAll('div, span').forEach(el => {
      if (el.childElementCount === 0) {
        const txt = (el.textContent || '').trim();
        if (/^(⋮⋮\s*)?Drag$/i.test(txt) || /^Page\s+\d+\s+of\s+\d+$/i.test(txt)) {
          el.remove();
        }
      }
    });

    clone.querySelectorAll('[contenteditable]').forEach(n => n.removeAttribute('contenteditable'));
    clone.removeAttribute('contenteditable');
    clone.style.margin = '0';
    clone.style.boxShadow = 'none';
    clone.style.transform = 'none';
    clone.style.position = 'relative';
    clone.style.top = '0';
    clone.style.left = '0';

    const origCanvases = sourceEl.querySelectorAll('canvas');
    const cloneCanvases = clone.querySelectorAll('canvas');
    origCanvases.forEach((c, i) => {
      if (!cloneCanvases[i]) return;
      try {
        const img = document.createElement('img');
        img.src = c.toDataURL('image/png');
        img.style.cssText = c.style.cssText || 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
        cloneCanvases[i].replaceWith(img);
      } catch (_) {}
    });

    return clone;
  }

  function collectSlides() {
    const slides = [];
    const pptRoot = document.getElementById('kkt-ppt-root');
    if (pptRoot && isVis(pptRoot)) {
      const inners = Array.from(pptRoot.querySelectorAll('.kkt-ppt-fit-box'))
        .map(b => b.querySelector('.kkt-ppt-fit-inner')).filter(Boolean);
      if (inners.length) {
        inners.forEach(el => {
          const w = el.offsetWidth || parseFloat(el.style.width) || 960;
          const h = el.offsetHeight || parseFloat(el.style.height) || 540;
          const clone = sanitizeClone(el);
          clone.style.width = w + 'px';
          clone.style.height = h + 'px';
          slides.push({ html: clone.outerHTML, width: w, height: h });
        });
        return slides;
      }
    }

    const nativeSlides = Array.from(
      document.querySelectorAll('#pagesWrapper .doc-page.ppt-slide, #pagesWrapper .doc-page, .doc-page.ppt-slide')
    ).filter(isVis);
    nativeSlides.forEach(el => {
      const w = el.offsetWidth || 960;
      const h = el.offsetHeight || 540;
      const clone = sanitizeClone(el);
      clone.style.width = w + 'px';
      clone.style.height = h + 'px';
      clone.style.minHeight = h + 'px';
      slides.push({ html: clone.outerHTML, width: w, height: h });
    });
    return slides;
  }

  // =========================================================================
  // 3. RECORDING STAGE & SLIDE PLAYBACK
  // =========================================================================
  function ensureStageOverlay() {
    if (stageOverlay) return stageOverlay;
    stageOverlay = document.createElement('div');
    stageOverlay.id = 'kk-vid-stage-overlay';
    stageOverlay.innerHTML = `
      <div id="kkVidStageInner" style="position:relative;width:100vw;height:100vh;display:flex;align-items:center;justify-content:center;perspective:1600px;"></div>
      <div class="kk-vid-countdown" id="kkVidCountdown">
        <div class="kk-vid-countdown-num" id="kkVidCountNum">3</div>
        <div style="font-size:14px;color:#cbd5e1;">Recording starts cleanly in fullscreen…</div>
      </div>
      <div class="kk-vid-rec-pill" id="kkVidRecPill">
        <span class="kk-vid-rec-dot"></span>
        <span id="kkVidPillTxt">REC 1 / 1</span>
        <button type="button" id="kkVidStopBtn">■ Stop (Esc)</button>
      </div>
    `;
    document.body.appendChild(stageOverlay);
    stageOverlay.querySelector('#kkVidStopBtn').addEventListener('click', () => stopRecording());
    return stageOverlay;
  }

  function showSlideOnStage(index, animate) {
    const inner = stageOverlay.querySelector('#kkVidStageInner');
    const s = state.slides[index];
    if (!inner || !s) return;

    const sc = Math.min(window.innerWidth / (s.width || 960), window.innerHeight / (s.height || 540));
    const prev = inner.querySelector('.kk-vid-slide-holder.current');

    const holder = document.createElement('div');
    holder.className = 'kk-vid-slide-holder current';
    holder.style.width = s.width + 'px';
    holder.style.height = s.height + 'px';
    holder.style.setProperty('--kk-scale', `scale(${sc.toFixed(4)})`);
    holder.style.transform = `scale(${sc.toFixed(4)})`;
    holder.innerHTML = s.html;

    const tr = animate ? state.transition : 'none';
    if (tr === 'morph') {
      holder.classList.add('kk-vtr-morph-in');
      if (prev) prev.classList.add('kk-vtr-morph-out');
    } else if (tr === 'curtain') {
      holder.classList.add('kk-vtr-curtain-in');
    } else if (tr === 'pagecurl') {
      holder.classList.add('kk-vtr-pagecurl-in');
      if (prev) prev.classList.add('kk-vtr-pagecurl-out');
    } else if (tr === 'flashlight') {
      holder.classList.add('kk-vtr-flashlight-in');
    } else if (tr === 'push') {
      holder.classList.add('kk-vtr-push-in');
      if (prev) prev.classList.add('kk-vtr-push-out');
    }

    inner.appendChild(holder);
    if (prev) {
      prev.classList.remove('current');
      setTimeout(() => prev.remove(), tr === 'none' ? 0 : 720);
    }

    const pillTxt = stageOverlay.querySelector('#kkVidPillTxt');
    if (pillTxt) pillTxt.textContent = `REC ${index + 1} / ${state.slides.length}`;
  }

  function pickMimeType() {
    const candidates = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm'
    ];
    for (const m of candidates) {
      if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) return m;
    }
    return '';
  }

  function sleep(ms) {
    return new Promise(r => setTimeout(r, ms));
  }

  async function startRecording() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia || typeof MediaRecorder === 'undefined') {
      toast('Video recording is not supported in this browser.');
      return;
    }

    const slides = collectSlides();
    if (!slides.length) {
      toast('Open a PPT presentation or uploaded .pptx first.');
      return;
    }

    state.slides = slides;
    state.idx = 0;
    state.chunks = [];

    // Close setup modal so browser picker is unobstructed
    closeModal();

    try {
      // Request current tab capture (preferCurrentTab highlights this Kaakitham tab)
      displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 30 },
        audio: false,
        preferCurrentTab: true
      });
    } catch (err) {
      toast('Recording cancelled.');
      return;
    }

    // Optional microphone narration
    let finalStream = displayStream;
    if (state.micEnabled) {
      try {
        micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const dest = audioCtx.createMediaStreamDestination();
        audioCtx.createMediaStreamSource(micStream).connect(dest);
        finalStream = new MediaStream([
          ...displayStream.getVideoTracks(),
          ...dest.stream.getAudioTracks()
        ]);
      } catch (_) {
        toast('Microphone denied — recording video without audio.');
      }
    }

    // Launch broadcast-clean stage
    ensureStageOverlay();
    stageOverlay.classList.add('open');
    stageOverlay.querySelector('#kkVidStageInner').innerHTML = '';

    // 3-2-1 Countdown before recording starts
    const cd = stageOverlay.querySelector('#kkVidCountdown');
    const cdNum = stageOverlay.querySelector('#kkVidCountNum');
    cd.classList.add('show');
    for (let n = 3; n >= 1; n--) {
      cdNum.textContent = String(n);
      await sleep(750);
    }
    cd.classList.remove('show');

    // Start MediaRecorder
    const mime = pickMimeType();
    const opts = { videoBitsPerSecond: state.bitrate };
    if (mime) opts.mimeType = mime;

    try {
      mediaRecorder = new MediaRecorder(finalStream, opts);
    } catch (_) {
      mediaRecorder = new MediaRecorder(finalStream);
    }

    state.recording = true;
    mediaRecorder.ondataavailable = e => {
      if (e.data && e.data.size > 0) state.chunks.push(e.data);
    };
    mediaRecorder.onstop = () => finalizeRecording();

    // Stop cleanly if user clicks browser's native "Stop sharing" button
    displayStream.getVideoTracks()[0].addEventListener('ended', () => {
      if (state.recording) stopRecording();
    });

    mediaRecorder.start(250);
    showSlideOnStage(0, false);

    // Auto-advance timer
    if (state.autoAdvance) {
      scheduleNextSlide();
    } else {
      toast('Recording! Use → / ← keys to step slides, Esc to finish.');
    }
  }

  function scheduleNextSlide() {
    clearTimeout(advanceTimer);
    if (!state.recording) return;
    advanceTimer = setTimeout(() => {
      if (!state.recording) return;
      if (state.idx + 1 < state.slides.length) {
        state.idx += 1;
        showSlideOnStage(state.idx, true);
        scheduleNextSlide();
      } else {
        // Hold final slide briefly then stop automatically
        stopRecording();
      }
    }, state.secPerSlide * 1000);
  }

  function stopRecording() {
    clearTimeout(advanceTimer);
    if (!state.recording) return;
    state.recording = false;

    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      try { mediaRecorder.stop(); } catch (_) {}
    }
    if (displayStream) {
      displayStream.getTracks().forEach(t => t.stop());
      displayStream = null;
    }
    if (micStream) {
      micStream.getTracks().forEach(t => t.stop());
      micStream = null;
    }
    if (audioCtx) {
      try { audioCtx.close(); } catch (_) {}
      audioCtx = null;
    }
    if (stageOverlay) {
      stageOverlay.classList.remove('open');
      stageOverlay.querySelector('#kkVidStageInner').innerHTML = '';
    }
  }

  function finalizeRecording() {
    if (!state.chunks.length) {
      toast('No video data captured.');
      return;
    }
    const blob = new Blob(state.chunks, { type: 'video/webm' });
    if (state.lastBlobUrl) URL.revokeObjectURL(state.lastBlobUrl);
    state.lastBlobUrl = URL.createObjectURL(blob);
    state.lastBlobSize = blob.size;

    openModal(true);
    toast('Slideshow video ready! Preview or download below.');
  }

  function downloadLastVideo() {
    if (!state.lastBlobUrl) return;
    const a = document.createElement('a');
    a.href = state.lastBlobUrl;
    a.download = `kaakitham-slideshow-${Date.now()}.webm`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast('Downloading .webm video!');
  }

  // =========================================================================
  // 4. SETUP & PREVIEW MODAL UI
  // =========================================================================
  function buildModal() {
    if (modalEl) return modalEl;
    modalEl = document.createElement('div');
    modalEl.id = 'kk-vid-modal-overlay';
    modalEl.innerHTML = `
      <div class="kk-vid-modal">
        <div class="kk-vid-head">
          <div class="kk-vid-title">🎬 Slideshow Video Recorder (.webm)</div>
          <button type="button" class="kk-vid-close" id="kkVidClose">×</button>
        </div>
        <div class="kk-vid-body">
          <div class="kk-vid-grid">
            <div class="kk-vid-field">
              <label>Seconds Per Slide</label>
              <select id="kkVidSec">
                <option value="3">3 seconds (Fast Reel)</option>
                <option value="5" selected>5 seconds (Standard)</option>
                <option value="7">7 seconds (Storytelling)</option>
                <option value="10">10 seconds (Detailed)</option>
              </select>
            </div>
            <div class="kk-vid-field">
              <label>Slide Transition</label>
              <select id="kkVidTrans">
                ${TRANSITIONS.map(t => `<option value="${t.id}">${t.label}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="kk-vid-field">
            <label>Video Quality</label>
            <select id="kkVidQual">
              <option value="5000000" selected>HD High Quality (5 Mbps .webm)</option>
              <option value="2500000">Balanced Web Quality (2.5 Mbps .webm)</option>
            </select>
          </div>

          <label class="kk-vid-toggle">
            <span>⏩ Auto-Advance Slides & Auto-Stop at End</span>
            <input type="checkbox" id="kkVidAuto" checked>
          </label>

          <label class="kk-vid-toggle">
            <span>🎙 Record Microphone Voiceover Narration</span>
            <input type="checkbox" id="kkVidMic">
          </label>

          <div class="kk-vid-note">
            <strong>How it works:</strong> Click <strong>Start Recording</strong>, select <strong>This Tab</strong> in the browser prompt, and Kaakitham will cleanly play and capture every slide's live CSS animations, 3D shapes, and transitions automatically.
          </div>

          <div class="kk-vid-preview-box" id="kkVidPreviewBox">
            <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;">
              <strong>✅ Recording Ready</strong>
              <span id="kkVidSize" style="color:#94a3b8;">0 MB</span>
            </div>
            <video id="kkVidPlayer" controls playsinline></video>
          </div>
        </div>
        <div class="kk-vid-foot">
          <button type="button" class="kk-vid-btn dl" id="kkVidDownload" style="display:none;">⬇ Download .webm Video</button>
          <button type="button" class="kk-vid-btn rec" id="kkVidStart">● Start Recording</button>
        </div>
      </div>
    `;
    document.body.appendChild(modalEl);

    modalEl.addEventListener('click', e => { if (e.target === modalEl) closeModal(); });
    modalEl.querySelector('#kkVidClose').addEventListener('click', closeModal);
    modalEl.querySelector('#kkVidSec').addEventListener('change', e => { state.secPerSlide = Number(e.target.value); });
    modalEl.querySelector('#kkVidTrans').addEventListener('change', e => { state.transition = e.target.value; });
    modalEl.querySelector('#kkVidQual').addEventListener('change', e => { state.bitrate = Number(e.target.value); });
    modalEl.querySelector('#kkVidAuto').addEventListener('change', e => { state.autoAdvance = e.target.checked; });
    modalEl.querySelector('#kkVidMic').addEventListener('change', e => { state.micEnabled = e.target.checked; });
    modalEl.querySelector('#kkVidStart').addEventListener('click', () => startRecording());
    modalEl.querySelector('#kkVidDownload').addEventListener('click', downloadLastVideo);

    return modalEl;
  }

  function openModal(showPreview) {
    buildModal();
    const prevBox = modalEl.querySelector('#kkVidPreviewBox');
    const dlBtn = modalEl.querySelector('#kkVidDownload');
    if (showPreview && state.lastBlobUrl) {
      prevBox.classList.add('show');
      modalEl.querySelector('#kkVidPlayer').src = state.lastBlobUrl;
      modalEl.querySelector('#kkVidSize').textContent = (state.lastBlobSize / (1024 * 1024)).toFixed(2) + ' MB';
      dlBtn.style.display = 'inline-block';
    } else if (!state.lastBlobUrl) {
      prevBox.classList.remove('show');
      dlBtn.style.display = 'none';
    }
    modalEl.classList.add('open');
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('open');
  }

  // =========================================================================
  // 5. KEYBOARD & AUTO-DOCK INTO KAAKITHAM UI
  // =========================================================================
  function onKeyDown(e) {
    if (state.recording) {
      if (e.key === 'Escape') {
        e.preventDefault();
        stopRecording();
      } else if (!state.autoAdvance && (e.key === 'ArrowRight' || e.key === ' ')) {
        e.preventDefault();
        if (state.idx + 1 < state.slides.length) {
          state.idx += 1;
          showSlideOnStage(state.idx, true);
        } else {
          stopRecording();
        }
      } else if (!state.autoAdvance && e.key === 'ArrowLeft') {
        e.preventDefault();
        if (state.idx > 0) {
          state.idx -= 1;
          showSlideOnStage(state.idx, true);
        }
      }
      return;
    }
    if (e.key === 'Escape' && modalEl && modalEl.classList.contains('open')) {
      closeModal();
    }
  }

  function dockUI() {
    try {
      const anchor = document.querySelector('[data-kk-info-trigger="1"]') ||
        document.querySelector('[data-kk-pres-trigger="1"]') ||
        document.querySelector('[data-kk-fx-trigger="1"]');
      if (anchor && anchor.parentElement && !anchor.parentElement.querySelector('[data-kk-vid-trigger]')) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'kk-vid-ribbon-btn';
        btn.setAttribute('data-kk-vid-trigger', '1');
        btn.textContent = '🎬 Record Video';
        btn.title = 'Record Animated Slideshow to HD .webm Video';
        btn.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); openModal(false); });
        anchor.insertAdjacentElement('afterend', btn);
      }

      const sideAnchor = document.querySelector('.kk-info-side-card') ||
        document.querySelector('.kk-pres-side-card') ||
        document.querySelector('.kk-fx-side-card');
      if (sideAnchor && sideAnchor.parentElement && !sideAnchor.parentElement.querySelector('.kk-vid-side-card')) {
        const card = document.createElement('div');
        card.className = 'kk-vid-side-card';
        card.innerHTML = `
          <div style="font-size:11px;font-weight:700;color:#991b1b;">HD Slideshow Video (.webm)</div>
          <button type="button">🎬 Record Animated Video</button>
        `;
        card.querySelector('button').addEventListener('click', () => openModal(false));
        sideAnchor.insertAdjacentElement('afterend', card);
      }
    } catch (err) {
      console.warn('[KaakithamVideoExport] Dock error:', err);
    }
  }

  function init() {
    injectStyles();
    dockUI();
    document.addEventListener('keydown', onKeyDown, true);
    const obs = new MutationObserver(() => {
      if (dockTimer) clearTimeout(dockTimer);
      dockTimer = setTimeout(dockUI, 240);
    });
    obs.observe(document.body, { childList: true, subtree: true });
    console.info('[KaakithamVideoExport] Loaded HD Slideshow Video Recorder.');
  }

  global.KaakithamVideoExport = {
    open: () => openModal(false),
    start: startRecording,
    stop: stopRecording,
    dock: dockUI
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);