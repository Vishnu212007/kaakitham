/* Kaakitham Client-Side Video Compression (MediaRecorder + Canvas + Web Audio).
   Load AFTER kaakitham-msword.js, before the closing body tag:
   <script src="kaakitham-video-compress.js"></script> */
(function () {
  'use strict';

  const VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v|mkv|ogv)$/i;
  const $ = id => document.getElementById(id);

  let videoBarBuilt = false;
  let previewModal = null;
  let previewObjectUrl = null;
  let quickVideoInput = null;
  let batchRunning = false;
  let webCodecsProbeCache = null;

  function notify(msg) {
    if (typeof showToast === 'function') showToast(msg);
  }

  function safeEscape(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtBytes(bytes) {
    if (typeof formatBytes === 'function') return formatBytes(bytes);
    if (!bytes || bytes <= 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
    const val = bytes / Math.pow(1024, idx);
    return `${val >= 10 || idx === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
  }

  function fmtDuration(secs) {
    if (!Number.isFinite(secs) || secs <= 0) return '0:00';
    const total = Math.round(secs);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function isVideoFile(file) {
    if (!file) return false;
    return (file.type && file.type.startsWith('video/')) || VIDEO_EXT_RE.test(file.name || '');
  }

  function getQualityRatio() {
    const range = $('compressQualityRange');
    const raw = range ? Number(range.value) : 60;
    return Math.max(0.15, Math.min(0.95, (Number.isFinite(raw) ? raw : 60) / 100));
  }

  function getVideoSettings() {
    return {
      maxRes: ($('vidMaxRes') && $('vidMaxRes').value) || 'auto',
      fps: Math.max(10, Math.min(60, Number($('vidFps') && $('vidFps').value) || 30)),
      mute: !!($('vidMute') && $('vidMute').checked),
      quality: getQualityRatio()
    };
  }

  function computeTargetDimensions(srcW, srcH, maxRes) {
    let w = Math.max(2, Number(srcW) || 640);
    let h = Math.max(2, Number(srcH) || 360);
    const maxShort = maxRes === 'auto' ? 720 : (maxRes === 'original' ? 0 : Number(maxRes) || 0);
    if (maxShort > 0) {
      const shortSide = Math.min(w, h);
      if (shortSide > maxShort) {
        const scale = maxShort / shortSide;
        w = Math.round(w * scale);
        h = Math.round(h * scale);
      }
    }
    w = Math.max(2, w - (w % 2));
    h = Math.max(2, h - (h % 2));
    return { width: w, height: h };
  }

  function computeTargetBitrates(srcW, srcH, duration, origSize, opts) {
    const dims = computeTargetDimensions(srcW, srcH, opts.maxRes);
    const pixels = dims.width * dims.height;
    const refPixels = 1280 * 720;
    const fpsFactor = opts.fps / 30;
    const qualityFactor = 0.22 + opts.quality * 1.15;
    let videoBps = Math.round(2200000 * (pixels / refPixels) * fpsFactor * qualityFactor);

    if (duration > 0 && origSize > 0) {
      const origBps = (origSize * 8) / duration;
      if (opts.quality < 0.9 && videoBps > origBps * 0.92) {
        videoBps = Math.round(origBps * Math.max(0.25, opts.quality));
      }
    }
    videoBps = Math.max(180000, Math.min(12000000, videoBps));
    const audioBps = opts.mute ? 0 : 96000;
    return { videoBps, audioBps, dims };
  }

  /* =================== STYLES =================== */
  const style = document.createElement('style');
  style.textContent = [
    '.vid-compress-bar{display:flex;flex-direction:column;gap:10px;background:var(--bg-subtle);border:1px solid var(--border);border-radius:var(--radius-md);padding:12px;}',
    '.vid-compress-bar[hidden]{display:none!important;}',
    '.vid-bar-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;}',
    '.vid-bar-title{display:inline-flex;align-items:center;gap:7px;font-size:0.78rem;font-weight:700;color:var(--text-main);}',
    '.vid-bar-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;align-items:center;}',
    '.vid-field{display:flex;align-items:center;gap:6px;font-size:0.75rem;font-weight:600;color:var(--text-secondary);}',
    '.vid-field select{flex:1;min-width:0;}',
    '.vid-check{display:inline-flex;align-items:center;gap:7px;font-size:0.76rem;font-weight:600;color:var(--text-main);cursor:pointer;}',
    '.vid-check input{width:15px;height:15px;accent-color:var(--compress);cursor:pointer;}',
    '.pill-vid{background:var(--compress-soft);color:var(--compress);}',
    '.vid-progress-wrap{display:inline-flex;align-items:center;gap:6px;min-width:110px;}',
    '.vid-progress-track{width:70px;height:6px;border-radius:999px;background:var(--border-strong);overflow:hidden;flex-shrink:0;}',
    '.vid-progress-fill{height:100%;background:var(--compress);width:0%;transition:width 0.15s linear;}',
    '.vid-preview-player{width:100%;max-height:56vh;border-radius:var(--radius-md);background:#000000;}'
  ].join('');
  document.head.appendChild(style);

  /* =================== VIDEO CONTROLS BAR =================== */
  function ensureVideoControlsBar() {
    if (videoBarBuilt) return;
    const panel = $('panelCompress');
    const queueEl = $('compressQueue');
    if (!panel || !queueEl) return;

    const bar = document.createElement('div');
    bar.id = 'videoCompressBar';
    bar.className = 'vid-compress-bar';
    bar.hidden = true;
    bar.innerHTML =
      '<div class="vid-bar-head">' +
      '  <div class="vid-bar-title"><span class="file-pill pill-vid">VIDEO</span><span>Video Re-Encoding Options</span></div>' +
      '  <span class="mono" id="vidEstimateReadout" style="font-size:0.73rem;color:var(--text-muted);">Est. output: calculating...</span>' +
      '</div>' +
      '<div class="vid-bar-grid">' +
      '  <label class="vid-field"><span>Max Res:</span>' +
      '    <select class="input-sm" id="vidMaxRes" aria-label="Max video resolution">' +
      '      <option value="auto" selected>Auto (720p)</option>' +
      '      <option value="original">Original</option>' +
      '      <option value="1080">1080p</option>' +
      '      <option value="720">720p</option>' +
      '      <option value="480">480p</option>' +
      '      <option value="360">360p</option>' +
      '    </select>' +
      '  </label>' +
      '  <label class="vid-field"><span>Frame Rate:</span>' +
      '    <select class="input-sm" id="vidFps" aria-label="Target frame rate">' +
      '      <option value="30" selected>30 fps</option>' +
      '      <option value="24">24 fps</option>' +
      '      <option value="15">15 fps (Smaller)</option>' +
      '    </select>' +
      '  </label>' +
      '  <label class="vid-check"><input type="checkbox" id="vidMute" /> Remove Audio (Mute)</label>' +
      '</div>';

    panel.insertBefore(bar, queueEl);
    videoBarBuilt = true;

    ['vidMaxRes', 'vidFps', 'vidMute'].forEach(id => {
      if ($(id)) $(id).addEventListener('change', updateVideoEstimate);
    });
    const range = $('compressQualityRange');
    if (range) range.addEventListener('input', updateVideoEstimate);
  }

  function hasVideoInQueue() {
    return Array.isArray(compressQueue) && compressQueue.some(it => it && (it.kind === 'video' || isVideoFile(it.file)));
  }

  function syncVideoBarVisibility() {
    ensureVideoControlsBar();
    const bar = $('videoCompressBar');
    if (bar) bar.hidden = !hasVideoInQueue();
    updateVideoEstimate();
  }

  function updateVideoEstimate() {
    const out = $('vidEstimateReadout');
    if (!out || !Array.isArray(compressQueue)) return;
    const videos = compressQueue.filter(it => it && (it.kind === 'video' || isVideoFile(it.file)));
    if (!videos.length) {
      out.textContent = '';
      return;
    }
    const opts = getVideoSettings();
    let totalEst = 0;
    let known = 0;
    let totalOrig = 0;
    videos.forEach(item => {
      totalOrig += item.file.size || 0;
      if (item.meta && item.meta.duration > 0) {
        const { videoBps, audioBps } = computeTargetBitrates(
          item.meta.width,
          item.meta.height,
          item.meta.duration,
          item.file.size,
          opts
        );
        totalEst += ((videoBps + audioBps) / 8) * item.meta.duration;
        known++;
      }
    });
    const engineTag = webCodecsProbeCache && webCodecsProbeCache.fastPath ? 'WebCodecs' : 'MediaRecorder';
    if (known === 0) {
      out.textContent = `Engine: ${engineTag} · Reading video metadata...`;
    } else {
      const firstMetaVid = videos.find(v => v.meta && v.meta.duration > 0);
      const firstRates = firstMetaVid
        ? computeTargetBitrates(firstMetaVid.meta.width, firstMetaVid.meta.height, firstMetaVid.meta.duration, firstMetaVid.file.size, opts)
        : null;
      const approxBitrate = firstRates ? Math.round(firstRates.videoBps / 1000) : 0;
      const savePct = totalOrig > 0 ? Math.round((1 - totalEst / totalOrig) * 100) : 0;
      const saveStr = savePct > 0 ? ` (-${savePct}%)` : '';
      const etaSec = firstMetaVid ? Math.max(1, Math.round(firstMetaVid.meta.duration)) : 0;
      out.textContent = `${engineTag} · Est: ~${fmtBytes(totalEst)}${saveStr}${approxBitrate ? ` @ ${approxBitrate} kbps` : ''}${etaSec ? ` · ETA ~${fmtDuration(etaSec)}` : ''}`;
    }
  }

  function probeVideoMetadata(item) {
    if (!item || !item.file) return;
    const url = URL.createObjectURL(item.file);
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    v.playsInline = true;
    let done = false;
    let timer = null;
    const cleanup = () => {
      if (done) return;
      done = true;
      if (timer) { clearTimeout(timer); timer = null; }
      v.removeAttribute('src');
      try { v.load(); } catch (_) {}
      URL.revokeObjectURL(url);
    };
    timer = setTimeout(cleanup, 15000);
    v.addEventListener('loadedmetadata', () => {
      item.meta = {
        duration: Number.isFinite(v.duration) ? v.duration : 0,
        width: v.videoWidth || 0,
        height: v.videoHeight || 0
      };
      cleanup();
      if (typeof renderCompressQueue === 'function') renderCompressQueue();
      updateVideoEstimate();
    }, { once: true });
    v.addEventListener('error', () => {
      cleanup();
    }, { once: true });
    v.src = url;
  }

  /* =================== WEBCODECS CAPABILITY & FAST-PATH =================== */
  async function detectWebCodecsCapability() {
    if (webCodecsProbeCache) return webCodecsProbeCache;
    const hasApis = typeof VideoDecoder === 'function' &&
      typeof VideoEncoder === 'function' &&
      typeof VideoFrame === 'function';
    const hasWebM = !!window.WebMMuxer;
    const hasMp4 = !!window.Mp4Muxer;
    const hasMuxer = hasWebM || hasMp4;
    let supportedCodec = null;
    if (hasApis && typeof VideoEncoder.isConfigSupported === 'function') {
      const codecOrder = hasWebM
        ? ['vp09.00.10.08', 'vp8', 'avc1.42001E']
        : ['avc1.42001E', 'vp09.00.10.08'];
      for (const codec of codecOrder) {
        if (!hasWebM && codec === 'vp8') continue;
        try {
          const res = await VideoEncoder.isConfigSupported({
            codec,
            width: 1280,
            height: 720,
            bitrate: 1500000,
            framerate: 30
          });
          if (res && res.supported) {
            supportedCodec = codec;
            break;
          }
        } catch (_) {}
      }
    }
    webCodecsProbeCache = {
      hasApis,
      hasMuxer,
      supportedCodec,
      fastPath: !!(hasApis && hasMuxer && supportedCodec)
    };
    return webCodecsProbeCache;
  }

  async function compressVideoWithWebCodecs(item, opts, signal, onProgress) {
    const cap = await detectWebCodecsCapability();
    if (!cap.fastPath || typeof MediaStreamTrackProcessor !== 'function') return null;

    const fileUrl = URL.createObjectURL(item.file);
    const video = document.createElement('video');
    video.playsInline = true;
    video.preload = 'auto';
    video.muted = true;
    let track = null;
    let reader = null;
    let encoder = null;
    let stream = null;

    const cleanup = () => {
      if (reader) { try { reader.cancel(); } catch (_) {} }
      if (track) { try { track.stop(); } catch (_) {} }
      if (stream) { stream.getTracks().forEach(t => { try { t.stop(); } catch (_) {} }); }
      if (encoder && encoder.state !== 'closed') { try { encoder.close(); } catch (_) {} }
      try { video.pause(); } catch (_) {}
      video.removeAttribute('src');
      try { video.load(); } catch (_) {}
      URL.revokeObjectURL(fileUrl);
    };

    try {
      await new Promise((resolve, reject) => {
        if (signal && signal.aborted) return reject(new DOMException('Cancelled', 'AbortError'));
        const onAbort = () => reject(new DOMException('Cancelled', 'AbortError'));
        if (signal) signal.addEventListener('abort', onAbort, { once: true });
        video.addEventListener('loadeddata', () => {
          if (signal) signal.removeEventListener('abort', onAbort);
          resolve();
        }, { once: true });
        video.addEventListener('error', () => {
          if (signal) signal.removeEventListener('abort', onAbort);
          reject(new Error('WebCodecs probe decode failed'));
        }, { once: true });
        video.src = fileUrl;
      });

      const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
      const { videoBps, dims } = computeTargetBitrates(video.videoWidth, video.videoHeight, duration, item.file.size, opts);
      const MuxerPkg = cap.supportedCodec.startsWith('avc1') && window.Mp4Muxer
        ? window.Mp4Muxer
        : (window.WebMMuxer || window.Mp4Muxer);
      if (!MuxerPkg || !MuxerPkg.Muxer || !MuxerPkg.ArrayBufferTarget) return null;
      const isMp4 = !!(window.Mp4Muxer && MuxerPkg === window.Mp4Muxer);

      const target = new MuxerPkg.ArrayBufferTarget();
      const muxer = new MuxerPkg.Muxer({
        target,
        video: {
          codec: isMp4
            ? (cap.supportedCodec.startsWith('avc1') ? 'avc' : 'vp9')
            : (cap.supportedCodec.startsWith('vp09') ? 'V_VP9' : 'V_VP8'),
          width: dims.width,
          height: dims.height
        }
      });

      encoder = new VideoEncoder({
        output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
        error: () => {}
      });
      encoder.configure({
        codec: cap.supportedCodec,
        width: dims.width,
        height: dims.height,
        bitrate: videoBps,
        framerate: opts.fps
      });

      stream = video.captureStream ? video.captureStream(opts.fps) : null;
      track = stream && stream.getVideoTracks()[0];
      if (!track) return null;

      const processor = new MediaStreamTrackProcessor({ track });
      reader = processor.readable.getReader();
      await video.play();
      const startWall = performance.now();
      let frameIdx = 0;
      while (!video.ended) {
        if (signal && signal.aborted) throw new DOMException('Cancelled', 'AbortError');
        const { value: frame, done } = await reader.read();
        if (done || !frame) break;
        try {
          if (encoder.encodeQueueSize > 8) await encoder.flush();
          encoder.encode(frame, { keyFrame: frameIdx % (opts.fps * 2) === 0 });
          frameIdx++;
          if (duration > 0 && frameIdx % 5 === 0) {
            const elapsed = (performance.now() - startWall) / 1000;
            const pct = Math.min(98, Math.round((video.currentTime / duration) * 100));
            onProgress(pct, elapsed, Math.max(0, duration - video.currentTime), videoBps);
          }
        } finally {
          frame.close();
        }
      }
      await encoder.flush();
      muxer.finalize();
      const mime = window.Mp4Muxer && MuxerPkg === window.Mp4Muxer ? 'video/mp4' : 'video/webm';
      const blob = new Blob([target.buffer], { type: mime });
      return blob.size > 0 ? blob : null;
    } catch (err) {
      if (err && err.name === 'AbortError') throw err;
      return null;
    } finally {
      cleanup();
    }
  }

  /* =================== VIDEO RE-ENCODING ENGINE =================== */
  function pickRecorderMime() {
    if (typeof MediaRecorder === 'undefined') return null;
    const candidates = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
      'video/mp4'
    ];
    for (const mime of candidates) {
      try {
        if (MediaRecorder.isTypeSupported(mime)) return mime;
      } catch (_) {}
    }
    return '';
  }

  async function compressVideoItem(item, opts, signal, onProgress) {
    if (opts.mute) {
      const fastBlob = await compressVideoWithWebCodecs(item, opts, signal, onProgress);
      if (fastBlob) return fastBlob;
    }
    if (typeof MediaRecorder === 'undefined') {
      throw new Error('MediaRecorder is not supported in this browser');
    }
    if (typeof HTMLCanvasElement === 'undefined' || typeof HTMLCanvasElement.prototype.captureStream !== 'function') {
      throw new Error('Canvas captureStream is not supported in this browser');
    }

    const mimeType = pickRecorderMime();
    if (mimeType === null) throw new Error('MediaRecorder unavailable');

    const fileUrl = URL.createObjectURL(item.file);
    const video = document.createElement('video');
    video.playsInline = true;
    video.preload = 'auto';
    video.crossOrigin = 'anonymous';

    let audioCtx = null;
    let stream = null;
    let recorder = null;
    let pumpId = null;
    let useRvfc = false;

    const cleanup = () => {
      if (pumpId !== null) {
        if (useRvfc && typeof video.cancelVideoFrameCallback === 'function') {
          try { video.cancelVideoFrameCallback(pumpId); } catch (_) {}
        } else {
          cancelAnimationFrame(pumpId);
        }
        pumpId = null;
      }
      try { video.pause(); } catch (_) {}
      if (stream) {
        stream.getTracks().forEach(t => { try { t.stop(); } catch (_) {} });
      }
      if (audioCtx) {
        try { audioCtx.close(); } catch (_) {}
      }
      video.removeAttribute('src');
      try { video.load(); } catch (_) {}
      URL.revokeObjectURL(fileUrl);
    };

    try {
      await new Promise((resolve, reject) => {
        if (signal && signal.aborted) return reject(new DOMException('Cancelled', 'AbortError'));
        const onAbort = () => reject(new DOMException('Cancelled', 'AbortError'));
        if (signal) signal.addEventListener('abort', onAbort, { once: true });

        video.addEventListener('loadeddata', () => {
          if (signal) signal.removeEventListener('abort', onAbort);
          resolve();
        }, { once: true });
        video.addEventListener('error', () => {
          if (signal) signal.removeEventListener('abort', onAbort);
          reject(new Error('Could not decode video file'));
        }, { once: true });
        video.src = fileUrl;
      });

      const duration = video.duration;
      const hasFiniteDuration = Number.isFinite(duration) && duration > 0;
      const srcW = video.videoWidth;
      const srcH = video.videoHeight;
      if ((Number.isFinite(duration) && duration <= 0) || !srcW || !srcH) {
        throw new Error('Video has invalid duration or dimensions');
      }

      item.meta = { duration: hasFiniteDuration ? duration : 0, width: srcW, height: srcH };
      const { videoBps, audioBps, dims } = computeTargetBitrates(srcW, srcH, hasFiniteDuration ? duration : 0, item.file.size, opts);

      const canvas = document.createElement('canvas');
      canvas.width = dims.width;
      canvas.height = dims.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0, dims.width, dims.height);

      stream = canvas.captureStream(opts.fps);

      if (opts.mute) {
        video.muted = true;
        video.volume = 0;
      } else {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          try {
            audioCtx = new AudioCtx();
            if (audioCtx.state === 'suspended') {
              await audioCtx.resume().catch(() => {});
            }
            const source = audioCtx.createMediaElementSource(video);
            const dest = audioCtx.createMediaStreamDestination();
            source.connect(dest);
            dest.stream.getAudioTracks().forEach(track => stream.addTrack(track));
          } catch (_) {
            video.muted = true;
          }
        } else {
          video.muted = true;
        }
      }

      const recOptions = { videoBitsPerSecond: videoBps };
      if (mimeType) recOptions.mimeType = mimeType;
      if (!opts.mute && audioBps > 0) recOptions.audioBitsPerSecond = audioBps;

      try {
        recorder = new MediaRecorder(stream, recOptions);
      } catch (_) {
        recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      }

      const chunks = [];
      recorder.ondataavailable = ev => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const startWall = performance.now();
      const frameIntervalMs = 1000 / opts.fps;
      let lastDrawMs = 0;
      let lastProgressUiMs = 0;

      const blobPromise = new Promise((resolve, reject) => {
        const onAbort = () => {
          try {
            if (recorder && recorder.state !== 'inactive') recorder.stop();
          } catch (_) {}
          reject(new DOMException('Cancelled', 'AbortError'));
        };
        if (signal) {
          if (signal.aborted) return onAbort();
          signal.addEventListener('abort', onAbort, { once: true });
        }

        recorder.onerror = ev => {
          if (signal) signal.removeEventListener('abort', onAbort);
          reject((ev && ev.error) || new Error('Video recording failed'));
        };

        recorder.onstop = () => {
          if (signal) signal.removeEventListener('abort', onAbort);
          if (signal && signal.aborted) return;
          const outType = (recorder.mimeType || mimeType || 'video/webm').split(';')[0];
          const blob = new Blob(chunks, { type: outType });
          if (!blob || blob.size === 0) {
            return reject(new Error('Encoded video output was empty'));
          }
          resolve(blob);
        };

        const finishEncoding = () => {
          ctx.drawImage(video, 0, 0, dims.width, dims.height);
          onProgress(99, (performance.now() - startWall) / 1000, 0, videoBps);
          if (recorder && recorder.state !== 'inactive') {
            try { recorder.requestData(); } catch (_) {}
            recorder.stop();
          }
        };

        video.addEventListener('ended', finishEncoding, { once: true });

        const stepFrame = now => {
          if (signal && signal.aborted) return;
          if (video.ended) return;
          if (now - lastDrawMs >= frameIntervalMs - 2) {
            ctx.drawImage(video, 0, 0, dims.width, dims.height);
            lastDrawMs = now;
          }
          if (now - lastProgressUiMs >= 200) {
            const elapsed = (now - startWall) / 1000;
            const pct = hasFiniteDuration
              ? Math.min(98, Math.max(0, Math.round((video.currentTime / duration) * 100)))
              : Math.min(95, Math.max(5, Math.round(elapsed * 8)));
            const remaining = hasFiniteDuration ? Math.max(0, duration - video.currentTime) : 0;
            onProgress(pct, elapsed, remaining, videoBps);
            lastProgressUiMs = now;
          }
          if (useRvfc) {
            pumpId = video.requestVideoFrameCallback(t => stepFrame(t));
          } else {
            pumpId = requestAnimationFrame(stepFrame);
          }
        };

        useRvfc = typeof video.requestVideoFrameCallback === 'function';
        recorder.start(250);

        video.play().then(() => {
          if (useRvfc) {
            pumpId = video.requestVideoFrameCallback(t => stepFrame(t));
          } else {
            pumpId = requestAnimationFrame(stepFrame);
          }
        }).catch(err => {
          // Retry muted if autoplay policy blocked unmuted playback
          if (!video.muted) {
            video.muted = true;
            video.play().then(() => {
              if (useRvfc) {
                pumpId = video.requestVideoFrameCallback(t => stepFrame(t));
              } else {
                pumpId = requestAnimationFrame(stepFrame);
              }
            }).catch(reject);
          } else {
            reject(err);
          }
        });
      });

      return await blobPromise;
    } finally {
      cleanup();
    }
  }

  /* =================== PREVIEW MODAL =================== */
  function ensurePreviewModal() {
    if (previewModal) return;
    previewModal = document.createElement('div');
    previewModal.className = 'modal-backdrop';
    previewModal.id = 'vidPreviewModal';
    previewModal.setAttribute('role', 'dialog');
    previewModal.setAttribute('aria-modal', 'true');
    previewModal.setAttribute('aria-label', 'Compressed Video Preview');
    previewModal.innerHTML =
      '<div class="modal-card" style="max-width:640px;">' +
      '  <div style="display:flex;justify-content:space-between;align-items:center;">' +
      '    <strong id="vidPreviewTitle">Compressed Video Preview</strong>' +
      '    <button type="button" class="tool-btn" id="vidPreviewClose" aria-label="Close">✕</button>' +
      '  </div>' +
      '  <video class="vid-preview-player" id="vidPreviewPlayer" controls playsinline></video>' +
      '  <div id="vidPreviewStats" style="font-size:0.78rem;color:var(--text-secondary);display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;"></div>' +
      '  <div style="display:flex;justify-content:flex-end;gap:8px;">' +
      '    <button type="button" class="btn" id="vidPreviewCloseBtn">Close</button>' +
      '    <button type="button" class="btn btn-primary" id="vidPreviewDownloadBtn">Download</button>' +
      '  </div>' +
      '</div>';
    document.body.appendChild(previewModal);

    const close = () => {
      const player = $('vidPreviewPlayer');
      if (player) {
        try { player.pause(); } catch (_) {}
        player.removeAttribute('src');
        try { player.load(); } catch (_) {}
      }
      if (previewObjectUrl) {
        URL.revokeObjectURL(previewObjectUrl);
        previewObjectUrl = null;
      }
      previewModal.classList.remove('open');
    };

    $('vidPreviewClose').addEventListener('click', close);
    $('vidPreviewCloseBtn').addEventListener('click', close);
    previewModal.addEventListener('click', e => { if (e.target === previewModal) close(); });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && previewModal.classList.contains('open')) close();
    });
  }

  function openVideoPreview(idx) {
    const item = compressQueue[idx];
    if (!item || !item.compressedBlob) return;
    ensurePreviewModal();
    if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
    previewObjectUrl = URL.createObjectURL(item.compressedBlob);
    $('vidPreviewTitle').textContent = item.file.name;
    $('vidPreviewPlayer').src = previewObjectUrl;
    const savedPct = item.file.size > 0 ? Math.round((1 - item.compressedSize / item.file.size) * 100) : 0;
    const deltaStr = item.compressedSize <= item.file.size ? `-${savedPct}% saved` : `+${Math.abs(savedPct)}%`;
    $('vidPreviewStats').textContent = `Original: ${fmtBytes(item.file.size)} → Compressed: ${fmtBytes(item.compressedSize)} (${deltaStr})`;
    $('vidPreviewDownloadBtn').onclick = () => window.downloadCompressedItem(idx);
    previewModal.classList.add('open');
  }

  /* =================== QUEUE & BATCH WRAPPERS =================== */
  const origAddFiles = window.addFilesToCompressQueue;
  window.addFilesToCompressQueue = function (fileList) {
    const files = Array.from(fileList || []);
    const nonVideos = [];
    const videos = [];
    files.forEach(f => {
      if (isVideoFile(f)) videos.push(f);
      else nonVideos.push(f);
    });

    if (typeof origAddFiles === 'function' && nonVideos.length) {
      origAddFiles.call(this, nonVideos);
    }

    videos.forEach(f => {
      const entry = {
        file: f,
        kind: 'video',
        status: 'pending',
        progress: 0,
        elapsed: 0,
        remaining: 0,
        compressedBlob: null,
        compressedSize: null,
        error: null,
        meta: null,
        _abortController: null
      };
      compressQueue.push(entry);
      probeVideoMetadata(entry);
    });

    window.renderCompressQueue();
    syncVideoBarVisibility();
  };

  const origClearQueue = window.clearCompressQueue;
  window.clearCompressQueue = function () {
    if (Array.isArray(compressQueue)) {
      compressQueue.forEach(it => {
        if (it && it._abortController) {
          try { it._abortController.abort(); } catch (_) {}
        }
      });
    }
    if (typeof origClearQueue === 'function') origClearQueue.apply(this, arguments);
    syncVideoBarVisibility();
  };

  const origSetQuality = window.setCompressQuality;
  window.setCompressQuality = function () {
    const res = typeof origSetQuality === 'function' ? origSetQuality.apply(this, arguments) : undefined;
    updateVideoEstimate();
    return res;
  };

  const origRenderQueue = window.renderCompressQueue;
  window.renderCompressQueue = function () {
    if (!hasVideoInQueue() && typeof origRenderQueue === 'function') {
      origRenderQueue.apply(this, arguments);
      syncVideoBarVisibility();
      return;
    }

    const list = $('compressQueue');
    const actions = $('compressActions');
    if (!list || !actions) return;
    list.innerHTML = '';
    actions.hidden = compressQueue.length === 0;

    compressQueue.forEach((item, idx) => {
      const isVid = item.kind === 'video' || isVideoFile(item.file);
      const isPdf = !isVid && item.file.name.toLowerCase().endsWith('.pdf');
      const origSize = item.file.size;

      const metaParts = [fmtBytes(origSize)];
      if (isVid && item.meta && item.meta.width) {
        metaParts.push(`${item.meta.width}×${item.meta.height}`);
        if (item.meta.duration > 0) metaParts.push(fmtDuration(item.meta.duration));
      }

      let statusHtml = `<span class="mono" style="font-size:0.72rem;color:var(--text-muted);">${metaParts.join(' · ')}</span>`;
      if (item.status === 'working') {
        if (isVid) {
          const pct = Math.max(0, Math.min(100, Number(item.progress) || 0));
          const remTxt = item.remaining > 0 ? ` · ~${Math.ceil(item.remaining)}s left` : '';
          const bpsTxt = item.targetBps > 0 ? ` · ${Math.round(item.targetBps / 1000)}kbps` : '';
          statusHtml += `<span class="vid-progress-wrap"><span class="vid-progress-track"><span class="vid-progress-fill" data-vid-fill="${idx}" style="width:${pct}%"></span></span><span class="mono" data-vid-pct="${idx}" style="font-size:0.7rem;color:var(--compress);">${pct}%${remTxt}${bpsTxt}</span></span>`;
        } else {
          statusHtml += `<span class="file-pill pill-img">Compressing...</span>`;
        }
      } else if (item.status === 'done' && item.compressedBlob) {
        const pct = origSize > 0 ? Math.round((1 - item.compressedSize / origSize) * 100) : 0;
        statusHtml += `<span class="mono" style="font-size:0.72rem;">→ ${fmtBytes(item.compressedSize)}</span>`;
        statusHtml += item.compressedSize < origSize
          ? `<span class="file-pill pill-saved">-${pct}%</span>`
          : `<span class="file-pill pill-warn">+${Math.abs(pct)}%</span>`;
      } else if (item.status === 'cancelled') {
        statusHtml += `<span class="file-pill pill-warn">Cancelled</span>`;
      } else if (item.status === 'error') {
        statusHtml += `<span class="file-pill pill-pdf" title="${safeEscape(item.error || 'Error')}">Error</span>`;
      }

      const row = document.createElement('div');
      row.className = 'queue-item';
      const pillClass = isVid ? 'pill-vid' : (isPdf ? 'pill-pdf' : 'pill-img');
      const pillLabel = isVid ? 'VID' : (isPdf ? 'PDF' : 'IMG');

      const metaDiv = document.createElement('div');
      metaDiv.className = 'queue-meta';
      metaDiv.innerHTML = `<span class="file-pill ${pillClass}">${pillLabel}</span><span class="queue-name">${safeEscape(item.file.name)}</span>${statusHtml}`;

      const actDiv = document.createElement('div');
      actDiv.style.cssText = 'display:flex;gap:5px;flex-shrink:0;align-items:center;';

      if (isVid && item.status === 'working') {
        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'btn btn-sm';
        cancelBtn.textContent = 'Cancel';
        cancelBtn.addEventListener('click', () => {
          if (item._abortController) item._abortController.abort();
        });
        actDiv.appendChild(cancelBtn);
      }

      if (isVid && item.status === 'done' && item.compressedBlob) {
        const prevBtn = document.createElement('button');
        prevBtn.type = 'button';
        prevBtn.className = 'btn btn-sm';
        prevBtn.textContent = 'Preview';
        prevBtn.addEventListener('click', () => openVideoPreview(idx));
        actDiv.appendChild(prevBtn);
      }

      if (item.compressedBlob) {
        const dlBtn = document.createElement('button');
        dlBtn.type = 'button';
        dlBtn.className = 'btn btn-sm btn-primary';
        dlBtn.textContent = 'Download';
        dlBtn.addEventListener('click', () => window.downloadCompressedItem(idx));
        actDiv.appendChild(dlBtn);
      }

      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'tool-btn';
      rmBtn.style.cssText = 'height:26px;color:var(--danger);';
      rmBtn.textContent = '✕';
      rmBtn.title = 'Remove';
      rmBtn.addEventListener('click', () => {
        if (item._abortController) {
          try { item._abortController.abort(); } catch (_) {}
        }
        compressQueue.splice(idx, 1);
        window.renderCompressQueue();
      });
      actDiv.appendChild(rmBtn);

      row.append(metaDiv, actDiv);
      list.appendChild(row);
    });

    syncVideoBarVisibility();
  };

  function updateRowVideoProgress(idx, pct, remaining, targetBps) {
    const fill = document.querySelector(`[data-vid-fill="${idx}"]`);
    const txt = document.querySelector(`[data-vid-pct="${idx}"]`);
    if (fill) fill.style.width = `${pct}%`;
    if (txt) {
      const remTxt = remaining > 0 ? ` · ~${Math.ceil(remaining)}s left` : '';
      const bpsTxt = targetBps > 0 ? ` · ${Math.round(targetBps / 1000)}kbps` : '';
      txt.textContent = `${pct}%${remTxt}${bpsTxt}`;
    }
  }

  const origRunBatch = window.runCompressionBatch;
  window.runCompressionBatch = async function () {
    if (!hasVideoInQueue() && typeof origRunBatch === 'function') {
      return origRunBatch.apply(this, arguments);
    }
    if (batchRunning) return;
    batchRunning = true;
    try {
      const opts = getVideoSettings();
      const quality = opts.quality;
      const batchItems = compressQueue.slice();

      for (const item of batchItems) {
        if (!item || !compressQueue.includes(item)) continue;
        const isVid = item.kind === 'video' || isVideoFile(item.file);
        item.status = 'working';
        item.progress = 0;
        item.error = null;
        window.renderCompressQueue();

        try {
          let blob;
          if (isVid) {
            const ac = new AbortController();
            item._abortController = ac;
            blob = await compressVideoItem(item, opts, ac.signal, (pct, elapsed, remaining, targetBps) => {
              item.progress = pct;
              item.elapsed = elapsed;
              item.remaining = remaining;
              item.targetBps = targetBps || 0;
              const liveIdx = compressQueue.indexOf(item);
              if (liveIdx !== -1) updateRowVideoProgress(liveIdx, pct, remaining, targetBps);
            });
            item._abortController = null;
          } else if (item.file.name.toLowerCase().endsWith('.pdf')) {
            blob = await compressPdfFile(item.file, quality);
          } else {
            blob = await compressImageFile(item.file, quality);
          }
          item.compressedBlob = blob;
          item.compressedSize = blob.size;
          item.progress = 100;
          item.status = 'done';
        } catch (err) {
          item._abortController = null;
          if (err && err.name === 'AbortError') {
            item.status = 'cancelled';
          } else {
            console.error('[Kaakitham Video Compress]', err);
            item.status = 'error';
            item.error = (err && err.message) || 'Compression failed';
            notify(item.error);
          }
        }
        window.renderCompressQueue();
      }
      notify('Compression complete');
    } finally {
      batchRunning = false;
    }
  };

  const origDownload = window.downloadCompressedItem;
  window.downloadCompressedItem = function (idx) {
    const item = compressQueue[idx];
    if (!item || !item.compressedBlob) return;
    if (item.kind === 'video' || isVideoFile(item.file)) {
      const base = item.file.name.replace(/\.[^/.]+$/, '');
      const ext = (item.compressedBlob.type || '').includes('mp4') ? 'mp4' : 'webm';
      if (typeof triggerBlobDownload === 'function') {
        triggerBlobDownload(item.compressedBlob, `${base}_compressed.${ext}`);
      }
      return;
    }
    if (typeof origDownload === 'function') return origDownload.apply(this, arguments);
  };

  /* =================== DROP & SINGLE-OPEN VIDEO SUPPORT =================== */
  const origHandleSingleOpen = window.handleSingleOpen;
  if (typeof origHandleSingleOpen === 'function') {
    window.handleSingleOpen = async function (file, forcedType = null) {
      if (file && isVideoFile(file)) {
        if (typeof openStudioTool === 'function') openStudioTool('compress');
        window.addFilesToCompressQueue([file]);
        notify(`Added ${file.name} to Video Compressor`);
        return;
      }
      return origHandleSingleOpen.apply(this, arguments);
    };
  }

  const stage = $('middleStage');
  if (stage) {
    stage.addEventListener('drop', e => {
      if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
      const files = Array.from(e.dataTransfer.files);
      if (typeof viewMode !== 'undefined' && viewMode !== 'hub' && files.some(isVideoFile)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        stage.classList.remove('global-drag-active');
        if (typeof openStudioTool === 'function') openStudioTool('compress');
        window.addFilesToCompressQueue(files);
        notify(`Queued ${files.length} file(s) for compression`);
      }
    }, true);
  }

  /* =================== COMMAND PALETTE (Ctrl+K) =================== */
  function openVideoCompressPicker() {
    if (typeof openStudioTool === 'function') openStudioTool('compress');
    if (!quickVideoInput) {
      quickVideoInput = document.createElement('input');
      quickVideoInput.type = 'file';
      quickVideoInput.id = 'vidQuickInput';
      quickVideoInput.accept = 'video/*,.mp4,.webm,.mov,.m4v,.mkv,.ogv';
      quickVideoInput.multiple = true;
      quickVideoInput.hidden = true;
      document.body.appendChild(quickVideoInput);
      quickVideoInput.addEventListener('change', e => {
        if (e.target.files && e.target.files.length) {
          window.addFilesToCompressQueue(e.target.files);
        }
        e.target.value = '';
      });
    }
    quickVideoInput.click();
  }

  const origPalette = window.buildPaletteCommands;
  if (typeof origPalette === 'function') {
    window.buildPaletteCommands = function () {
      origPalette.apply(this, arguments);
      if (Array.isArray(paletteItems) && !paletteItems.some(c => c && c.label === 'Compress Video')) {
        paletteItems.push({ label: 'Compress Video', kbd: '', run: openVideoCompressPicker });
      }
    };
  }

  window.openKaakithamVideoCompress = openVideoCompressPicker;
  detectWebCodecsCapability().then(() => updateVideoEstimate()).catch(() => {});
  ensureVideoControlsBar();
  syncVideoBarVisibility();
})();
