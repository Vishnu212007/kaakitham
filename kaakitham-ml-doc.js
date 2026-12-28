/**
 * Kaakitham Neural Document & Page Detector (kaakitham-ml-doc.js v1.0.0)
 * Face-detection-style 4-corner heatmap neural network (DocAligner LCNet100, Apache-2.0)
 * Runs 100% client-side via ONNX Runtime Web (WASM) and caches the 4.7MB model offline in Cache Storage.
 */
(function (global) {
  'use strict';
  if (global.KaakithamMLDoc && global.KaakithamMLDoc.__LOADED__) return;

  const ORT_CDN = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/ort.min.js';
  const ORT_WASM_DIR = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';
  const MODEL_CACHE_NAME = 'kaakitham-ml-models-v1';
  const MODEL_URLS = [
    'https://huggingface.co/kittypdf/DocAligner-ONNX/resolve/main/docaligner-lcnet100.onnx',
    'https://huggingface.co/7rplus/pagescan-weights/resolve/main/lcnet100_h_e_bifpn_256_fp32.onnx'
  ];
  const INPUT_SIZE = 256;

  let session = null;
  let status = 'idle'; // 'idle' | 'loading' | 'ready' | 'failed'
  let loadPromise = null;
  let busy = false;

  const prepCanvas = document.createElement('canvas');
  prepCanvas.width = INPUT_SIZE;
  prepCanvas.height = INPUT_SIZE;
  const prepCtx = prepCanvas.getContext('2d', { willReadFrequently: true });
  const inputBuf = new Float32Array(3 * INPUT_SIZE * INPUT_SIZE);

  function loadScriptOnce(src) {
    return new Promise((resolve, reject) => {
      if (global.ort && typeof global.ort.InferenceSession === 'function') return resolve(global.ort);
      const existing = document.querySelector(`script[src="${src}"]`);
      if (existing) {
        existing.addEventListener('load', () => resolve(global.ort), { once: true });
        existing.addEventListener('error', reject, { once: true });
        return;
      }
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.crossOrigin = 'anonymous';
      s.onload = () => (global.ort ? resolve(global.ort) : reject(new Error('ort global missing')));
      s.onerror = () => reject(new Error('Failed to load onnxruntime-web'));
      document.head.appendChild(s);
    });
  }

  async function fetchModelBytesCached() {
    let cache = null;
    try {
      if ('caches' in global) cache = await global.caches.open(MODEL_CACHE_NAME);
    } catch (_) {}

    // 1. Check offline Cache Storage first (instant offline boot!)
    if (cache) {
      for (const url of MODEL_URLS) {
        try {
          const hit = await cache.match(url);
          if (hit && hit.ok) {
            const buf = await hit.arrayBuffer();
            if (buf && buf.byteLength > 1000000) return new Uint8Array(buf);
          }
        } catch (_) {}
      }
    }

    // 2. Download once from CORS-enabled HuggingFace mirrors and cache permanently offline
    let lastErr = null;
    for (const url of MODEL_URLS) {
      try {
        const res = await fetch(url, { mode: 'cors', cache: 'force-cache' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const clone = res.clone();
        const buf = await res.arrayBuffer();
        if (!buf || buf.byteLength < 1000000) throw new Error('Invalid model bytes');
        if (cache) {
          try { await cache.put(url, clone); } catch (_) {}
        }
        return new Uint8Array(buf);
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr || new Error('Could not fetch DocAligner ONNX model');
  }

  async function init() {
    if (status === 'ready' && session) return true;
    if (loadPromise) return loadPromise;
    status = 'loading';
    loadPromise = (async () => {
      try {
        const ort = await loadScriptOnce(ORT_CDN);
        if (ort.env && ort.env.wasm) {
          ort.env.wasm.wasmPaths = ORT_WASM_DIR;
          ort.env.wasm.numThreads = 1; // Safe on GitHub Pages without COOP/COEP headers
          ort.env.wasm.simd = true;
        }
        const bytes = await fetchModelBytesCached();
        session = await ort.InferenceSession.create(bytes, {
          executionProviders: ['wasm'],
          graphOptimizationLevel: 'all'
        });
        status = 'ready';
        return true;
      } catch (err) {
        status = 'failed';
        loadPromise = null;
        return false;
      }
    })();
    return loadPromise;
  }

  // Decode 4 facial-keypoint-style corner heatmaps [1, 4, H, W] -> 4 normalized corners + confidence
  function decodeHeatmaps(data, dims) {
    // Support both [1, 4, H, W] and [4, H, W]
    let numC = 4, hmH = 128, hmW = 128;
    if (dims && dims.length === 4) {
      numC = dims[1]; hmH = dims[2]; hmW = dims[3];
    } else if (dims && dims.length === 3) {
      numC = dims[0]; hmH = dims[1]; hmW = dims[2];
    }
    if (numC < 4 || !data || data.length < 4 * hmH * hmW) return null;

    const planeSize = hmH * hmW;
    const rawPts = [];
    const peaks = [];

    for (let c = 0; c < 4; c++) {
      const base = c * planeSize;
      let maxVal = -1e9, maxX = 0, maxY = 0;
      for (let y = 0; y < hmH; y++) {
        const row = base + y * hmW;
        for (let x = 0; x < hmW; x++) {
          const v = data[row + x];
          if (v > maxVal) { maxVal = v; maxX = x; maxY = y; }
        }
      }
      peaks.push(maxVal);

      // Weighted centroid around peak (radius 7 in heatmap space) for sub-pixel stability
      const thresh = Math.max(0.15, maxVal * 0.45);
      let sumW = 0, sumX = 0, sumY = 0;
      const y0 = Math.max(0, maxY - 7), y1 = Math.min(hmH - 1, maxY + 7);
      const x0 = Math.max(0, maxX - 7), x1 = Math.min(hmW - 1, maxX + 7);
      for (let y = y0; y <= y1; y++) {
        const row = base + y * hmW;
        for (let x = x0; x <= x1; x++) {
          const v = data[row + x];
          if (v >= thresh) {
            sumW += v;
            sumX += x * v;
            sumY += y * v;
          }
        }
      }
      const cx = sumW > 0 ? (sumX / sumW + 0.5) / hmW : (maxX + 0.5) / hmW;
      const cy = sumW > 0 ? (sumY / sumW + 0.5) / hmH : (maxY + 0.5) / hmH;
      rawPts.push({
        x: Math.max(0.008, Math.min(0.992, cx)),
        y: Math.max(0.008, Math.min(0.992, cy))
      });
    }

    const minPeak = Math.min(...peaks);
    const avgPeak = (peaks[0] + peaks[1] + peaks[2] + peaks[3]) * 0.25;
    // DocAligner peaks are typically 0.55..1.05 when a real document corner is present
    const conf = Math.max(0, Math.min(0.99, avgPeak));
    const ordered = global.KaakithamDocDetector && typeof global.KaakithamDocDetector.orderQuad === 'function'
      ? global.KaakithamDocDetector.orderQuad(rawPts)
      : rawPts;

    // Basic geometric sanity (area & non-degenerate quad)
    let area2 = 0;
    for (let i = 0; i < 4; i++) {
      const a = ordered[i], b = ordered[(i + 1) % 4];
      area2 += a.x * b.y - b.x * a.y;
    }
    const areaFrac = Math.abs(area2) * 0.5;
    const found = minPeak >= 0.28 && avgPeak >= 0.42 && areaFrac >= 0.045 && areaFrac <= 0.96;

    return { found, confidence: +conf.toFixed(2), pts: ordered, minPeak: +minPeak.toFixed(2), areaFrac };
  }

  async function detectAsync(srcCanvas, opts) {
    if (status !== 'ready' || !session || busy) return null;
    busy = true;
    try {
      const sw = srcCanvas.width || 1;
      const sh = srcCanvas.height || 1;
      prepCtx.drawImage(srcCanvas, 0, 0, INPUT_SIZE, INPUT_SIZE);
      const rgba = prepCtx.getImageData(0, 0, INPUT_SIZE, INPUT_SIZE).data;

      // NCHW float32 RGB normalized [0..1]
      const stride = INPUT_SIZE * INPUT_SIZE;
      for (let i = 0; i < stride; i++) {
        const p = i * 4;
        inputBuf[i] = rgba[p] / 255.0;
        inputBuf[stride + i] = rgba[p + 1] / 255.0;
        inputBuf[stride * 2 + i] = rgba[p + 2] / 255.0;
      }

      const inputName = session.inputNames[0] || 'img';
      const tensor = new global.ort.Tensor('float32', inputBuf, [1, 3, INPUT_SIZE, INPUT_SIZE]);
      const feeds = {};
      feeds[inputName] = tensor;
      const results = await session.run(feeds);
      const outName = session.outputNames[0];
      const outTensor = results[outName];
      const dec = decodeHeatmaps(outTensor.data, outTensor.dims);
      if (!dec) return null;

      const mode = (opts && opts.mode) || 'Document';
      const sizeInfo = global.KaakithamDocDetector && typeof global.KaakithamDocDetector.classifyPageSize === 'function'
        ? global.KaakithamDocDetector.classifyPageSize(dec.pts, sw, sh, mode)
        : null;
      const hint = sizeInfo ? `${sizeInfo.label} · ${sizeInfo.mmW}×${sizeInfo.mmH}mm` : 'Document detected';

      return {
        found: dec.found,
        confidence: dec.confidence,
        pts: dec.pts,
        sizeInfo,
        hint,
        engine: 'ml'
      };
    } catch (_) {
      return null;
    } finally {
      busy = false;
    }
  }

  global.KaakithamMLDoc = {
    __LOADED__: true,
    version: '1.0.0',
    getStatus: () => status,
    isReady: () => status === 'ready' && !!session,
    init,
    detectAsync,
    decodeHeatmaps
  };

  if (global.KaakithamCore && typeof global.KaakithamCore.registerTool === 'function') {
    global.KaakithamCore.registerTool('ml-doc-detector', {
      label: 'AI Neural Document Corner Detector (DocAligner)',
      group: 'Scanner Core',
      open: () => global.KaakithamAdobeScanner && global.KaakithamAdobeScanner.open()
    });
  }
})(window);
