/*!
 * Kaakitham Smart Document & Page-Size Detector v1.0.0
 * Dual-stage offline CV engine (Sobel gradient + border-color segmentation + morphological close
 * + convex-hull 4-corner quad extraction + physical page-size classification & ratio-locked sizing).
 * 100% client-side, zero CDN dependencies. Built on KaakithamCore (v1.8.0).
 */
(function (global) {
  'use strict';

  if (global.KaakithamDocDetector && global.KaakithamDocDetector.__LOADED__) return;

  const MM_TO_PT = 72 / 25.4;

  const PAGE_SIZES = {
    id_card: {
      id: 'id_card',
      label: 'ID Card',
      shortLabel: 'ID-1',
      mmW: 85.6,
      mmH: 53.98,
      ratio: 85.6 / 53.98, // 1.5858
      pdfW: +(85.6 * MM_TO_PT).toFixed(2),
      pdfH: +(53.98 * MM_TO_PT).toFixed(2)
    },
    business_card: {
      id: 'business_card',
      label: 'Business Card',
      shortLabel: 'Card',
      mmW: 90,
      mmH: 54,
      ratio: 90 / 54, // 1.6667
      pdfW: +(90 * MM_TO_PT).toFixed(2),
      pdfH: +(54 * MM_TO_PT).toFixed(2)
    },
    a4: {
      id: 'a4',
      label: 'A4 Page',
      shortLabel: 'A4',
      mmW: 210,
      mmH: 297,
      ratio: 297 / 210, // 1.4143
      pdfW: 595.28,
      pdfH: 841.89
    },
    a5: {
      id: 'a5',
      label: 'A5 Half-Sheet',
      shortLabel: 'A5',
      mmW: 148,
      mmH: 210,
      ratio: 210 / 148, // 1.4189
      pdfW: 419.53,
      pdfH: 595.28
    },
    letter: {
      id: 'letter',
      label: 'US Letter',
      shortLabel: 'Letter',
      mmW: 215.9,
      mmH: 279.4,
      ratio: 279.4 / 215.9, // 1.2941
      pdfW: 612,
      pdfH: 792
    },
    receipt: {
      id: 'receipt',
      label: 'Receipt / Slip',
      shortLabel: 'Receipt',
      mmW: 80,
      mmH: 200,
      ratio: 2.5,
      pdfW: 226.77,
      pdfH: 566.93
    },
    book_spread: {
      id: 'book_spread',
      label: 'Book Spread',
      shortLabel: 'Book',
      mmW: 297,
      mmH: 210,
      ratio: 297 / 210,
      pdfW: 841.89,
      pdfH: 595.28
    },
    custom: {
      id: 'custom',
      label: 'Auto Freeform',
      shortLabel: 'Auto',
      mmW: 210,
      mmH: 297,
      ratio: 0,
      pdfW: 595.28,
      pdfH: 841.89
    }
  };

  const workCanvas = document.createElement('canvas');
  const workCtx = workCanvas.getContext('2d', { willReadFrequently: true });

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function colorDist(r1, g1, b1, r2, g2, b2) {
    const dr = r1 - r2, dg = g1 - g2, db = b1 - b2;
    const sat1 = Math.max(r1, g1, b1) - Math.min(r1, g1, b1);
    const sat2 = Math.max(r2, g2, b2) - Math.min(r2, g2, b2);
    return Math.sqrt(0.30 * dr * dr + 0.59 * dg * dg + 0.11 * db * db) + Math.abs(sat1 - sat2) * 0.38;
  }

  function orderQuad(pts) {
    if (!pts || pts.length !== 4) return pts;
    const cx = (pts[0].x + pts[1].x + pts[2].x + pts[3].x) / 4;
    const cy = (pts[0].y + pts[1].y + pts[2].y + pts[3].y) / 4;
    const sorted = pts.slice().sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
    // Find top-left (smallest x + y) and rotate array so index 0 = TL, 1 = TR, 2 = BR, 3 = BL
    let tlIdx = 0;
    let bestSum = Infinity;
    for (let i = 0; i < 4; i++) {
      const s = sorted[i].x + sorted[i].y;
      if (s < bestSum) { bestSum = s; tlIdx = i; }
    }
    const out = [];
    for (let i = 0; i < 4; i++) out.push(sorted[(tlIdx + i) % 4]);
    return out;
  }

  function quadArea(pts) {
    let a = 0;
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      a += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
    }
    return Math.abs(a) * 0.5;
  }

  function isConvexQuad(pts) {
    let sign = 0;
    for (let i = 0; i < 4; i++) {
      const p0 = pts[i], p1 = pts[(i + 1) % 4], p2 = pts[(i + 2) % 4];
      const cross = (p1.x - p0.x) * (p2.y - p1.y) - (p1.y - p0.y) * (p2.x - p1.x);
      if (Math.abs(cross) < 1e-6) return false;
      const s = cross > 0 ? 1 : -1;
      if (sign === 0) sign = s;
      else if (sign !== s) return false;
    }
    return true;
  }

  function quadAnglesOk(pts, minDeg, maxDeg) {
    for (let i = 0; i < 4; i++) {
      const prev = pts[(i + 3) % 4], curr = pts[i], next = pts[(i + 1) % 4];
      const v1x = prev.x - curr.x, v1y = prev.y - curr.y;
      const v2x = next.x - curr.x, v2y = next.y - curr.y;
      const d1 = Math.hypot(v1x, v1y), d2 = Math.hypot(v2x, v2y);
      if (d1 < 1e-4 || d2 < 1e-4) return false;
      const cos = clamp((v1x * v2x + v1y * v2y) / (d1 * d2), -1, 1);
      const deg = Math.acos(cos) * (180 / Math.PI);
      if (deg < minDeg || deg > maxDeg) return false;
    }
    return true;
  }

  // Andrew's monotone chain convex hull on 2D points
  function convexHull(points) {
    if (points.length <= 3) return points.slice();
    const pts = points.slice().sort((a, b) => a.x === b.x ? a.y - b.y : a.x - b.x);
    const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
    const lower = [];
    for (let i = 0; i < pts.length; i++) {
      while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], pts[i]) <= 0) lower.pop();
      lower.push(pts[i]);
    }
    const upper = [];
    for (let i = pts.length - 1; i >= 0; i--) {
      while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], pts[i]) <= 0) upper.pop();
      upper.push(pts[i]);
    }
    upper.pop();
    lower.pop();
    return lower.concat(upper);
  }

  // Extract best 4-corner polygon from convex hull (maximizing quad area via greedy vertex pruning + extrema)
  function hullToQuad(hull) {
    if (!hull || hull.length < 4) return null;
    if (hull.length === 4) return orderQuad(hull);

    // Start with iterative least-area-loss vertex removal until 4 vertices remain
    const poly = hull.slice();
    while (poly.length > 4) {
      let minLoss = Infinity;
      let rmIdx = 0;
      const n = poly.length;
      for (let i = 0; i < n; i++) {
        const a = poly[(i - 1 + n) % n];
        const b = poly[i];
        const c = poly[(i + 1) % n];
        const tri = Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) * 0.5;
        if (tri < minLoss) { minLoss = tri; rmIdx = i; }
      }
      poly.splice(rmIdx, 1);
    }
    return orderQuad(poly);
  }

  function classifyPageSize(normPts, imgW, imgH, mode) {
    const sw = Math.max(1, imgW || 1000);
    const sh = Math.max(1, imgH || 1000);
    const px = normPts.map((p) => ({ x: p.x * sw, y: p.y * sh }));
    const top = Math.hypot(px[1].x - px[0].x, px[1].y - px[0].y);
    const bot = Math.hypot(px[2].x - px[3].x, px[2].y - px[3].y);
    const left = Math.hypot(px[3].x - px[0].x, px[3].y - px[0].y);
    const right = Math.hypot(px[2].x - px[1].x, px[2].y - px[1].y);

    const wPx = (top + bot) * 0.5;
    const hPx = (left + right) * 0.5;
    const longSide = Math.max(wPx, hPx);
    const shortSide = Math.max(1, Math.min(wPx, hPx));
    const ratio = longSide / shortSide;
    const orientation = wPx >= hPx ? 'landscape' : 'portrait';
    const areaRatio = quadArea(normPts);
    const modeLc = String(mode || 'Document').toLowerCase();

    let matched = PAGE_SIZES.a4;
    let shouldAutoRotate = false;

    if (modeLc === 'book') {
      matched = PAGE_SIZES.book_spread;
    } else if (modeLc === 'id card') {
      matched = Math.abs(ratio - PAGE_SIZES.business_card.ratio) < Math.abs(ratio - PAGE_SIZES.id_card.ratio) && ratio > 1.63
        ? PAGE_SIZES.business_card
        : PAGE_SIZES.id_card;
      shouldAutoRotate = orientation === 'portrait';
    } else {
      // Auto-classify by aspect ratio + frame occupancy
      if (ratio >= 1.92) {
        matched = {
          ...PAGE_SIZES.receipt,
          ratio,
          mmH: Math.round(80 * ratio),
          pdfH: +(226.77 * ratio).toFixed(2)
        };
      } else if (areaRatio < 0.17 && ratio >= 1.54 && ratio <= 1.68) {
        matched = ratio >= 1.63 ? PAGE_SIZES.business_card : PAGE_SIZES.id_card;
        shouldAutoRotate = orientation === 'portrait';
      } else if (Math.abs(ratio - PAGE_SIZES.letter.ratio) < 0.045) {
        matched = PAGE_SIZES.letter;
      } else if (Math.abs(ratio - PAGE_SIZES.a4.ratio) < 0.19) {
        matched = areaRatio < 0.22 ? PAGE_SIZES.a5 : PAGE_SIZES.a4;
      } else {
        const pdfW = orientation === 'landscape' ? 841.89 : 595.28;
        const pdfH = orientation === 'landscape'
          ? +(pdfW / ratio).toFixed(2)
          : +(pdfW * ratio).toFixed(2);
        matched = {
          ...PAGE_SIZES.custom,
          ratio: +ratio.toFixed(3),
          mmW: orientation === 'landscape' ? 297 : 210,
          mmH: orientation === 'landscape' ? Math.round(297 / ratio) : Math.round(210 * ratio),
          pdfW,
          pdfH
        };
      }
    }

    const pdfLong = Math.max(matched.pdfW, matched.pdfH);
    const pdfShort = Math.min(matched.pdfW, matched.pdfH);
    const outPdfW = orientation === 'landscape' ? pdfLong : pdfShort;
    const outPdfH = orientation === 'landscape' ? pdfShort : pdfLong;

    return {
      id: matched.id,
      label: matched.label,
      shortLabel: matched.shortLabel,
      mmW: orientation === 'landscape' ? Math.max(matched.mmW, matched.mmH) : Math.min(matched.mmW, matched.mmH),
      mmH: orientation === 'landscape' ? Math.min(matched.mmW, matched.mmH) : Math.max(matched.mmW, matched.mmH),
      pdfW: +outPdfW.toFixed(2),
      pdfH: +outPdfH.toFixed(2),
      ratio: +ratio.toFixed(3),
      targetRatio: matched.ratio || ratio,
      orientation,
      areaRatio: +areaRatio.toFixed(3),
      shouldAutoRotate
    };
  }

  function computeWarpDimensions(normPts, sw, sh, sizeInfo, maxDim) {
    const limit = maxDim || 2048;
    const px = normPts.map((p) => ({ x: p.x * sw, y: p.y * sh }));
    let rawW = Math.max(Math.hypot(px[1].x - px[0].x, px[1].y - px[0].y), Math.hypot(px[2].x - px[3].x, px[2].y - px[3].y));
    let rawH = Math.max(Math.hypot(px[3].x - px[0].x, px[3].y - px[0].y), Math.hypot(px[2].x - px[1].x, px[2].y - px[1].y));

    let outW = Math.round(rawW);
    let outH = Math.round(rawH);

    // Snap output ratio to matched physical size when within 22% (eliminates perspective squash/stretch)
    if (sizeInfo && sizeInfo.targetRatio && sizeInfo.id !== 'custom') {
      const isLand = outW >= outH;
      const desiredRatio = isLand ? sizeInfo.targetRatio : (1 / sizeInfo.targetRatio);
      const currentRatio = outW / Math.max(1, outH);
      if (Math.abs(currentRatio - desiredRatio) / desiredRatio < 0.22) {
        if (isLand) outH = Math.round(outW / sizeInfo.targetRatio);
        else outW = Math.round(outH / sizeInfo.targetRatio);
      }
    }

    if (Math.max(outW, outH) > limit) {
      const r = limit / Math.max(outW, outH);
      outW = Math.round(outW * r);
      outH = Math.round(outH * r);
    }
    return {
      width: Math.max(240, outW),
      height: Math.max(240, outH)
    };
  }

  // True ratio-aware Straighten: preserves page tilt/center without grabbing dirty background tiles
  function straightenQuad(normPts, imgW, imgH, targetSizeId) {
    const sw = Math.max(1, imgW || 1000);
    const sh = Math.max(1, imgH || 1000);
    const px = normPts.map((p) => ({ x: p.x * sw, y: p.y * sh }));
    const cx = (px[0].x + px[1].x + px[2].x + px[3].x) * 0.25;
    const cy = (px[0].y + px[1].y + px[2].y + px[3].y) * 0.25;

    // Principal horizontal vector from average of top and bottom edges
    const vx = ((px[1].x - px[0].x) + (px[2].x - px[3].x)) * 0.5;
    const vy = ((px[1].y - px[0].y) + (px[2].y - px[3].y)) * 0.5;
    const vLen = Math.hypot(vx, vy) || 1;
    const ux = vx / vLen, uy = vy / vLen; // unit along top edge
    const nx = -uy, ny = ux; // perpendicular unit down

    let w = (Math.hypot(px[1].x - px[0].x, px[1].y - px[0].y) + Math.hypot(px[2].x - px[3].x, px[2].y - px[3].y)) * 0.5;
    let h = (Math.hypot(px[3].x - px[0].x, px[3].y - px[0].y) + Math.hypot(px[2].x - px[1].x, px[2].y - px[1].y)) * 0.5;

    if (targetSizeId && PAGE_SIZES[targetSizeId] && PAGE_SIZES[targetSizeId].ratio > 0) {
      const r = PAGE_SIZES[targetSizeId].ratio;
      if (w >= h) h = w / r;
      else w = h / r;
    }

    const hw = w * 0.5, hh = h * 0.5;
    const corners = [
      { x: cx - ux * hw - nx * hh, y: cy - uy * hw - ny * hh },
      { x: cx + ux * hw - nx * hh, y: cy + uy * hw - ny * hh },
      { x: cx + ux * hw + nx * hh, y: cy + uy * hw + ny * hh },
      { x: cx - ux * hw + nx * hh, y: cy - uy * hw + ny * hh }
    ];
    return orderQuad(corners.map((p) => ({
      x: clamp(p.x / sw, 0.01, 0.99),
      y: clamp(p.y / sh, 0.01, 0.99)
    })));
  }

  function detectSmartQuad(srcCanvas, opts) {
    const mode = (opts && opts.mode) || 'Document';
    const sw = srcCanvas.width || 1;
    const sh = srcCanvas.height || 1;
    const maxW = 224;
    const scale = Math.min(1, maxW / sw);
    const W = Math.max(80, Math.round(sw * scale));
    const H = Math.max(80, Math.round(sh * scale));

    if (workCanvas.width !== W || workCanvas.height !== H) {
      workCanvas.width = W;
      workCanvas.height = H;
    }
    workCtx.drawImage(srcCanvas, 0, 0, W, H);
    const raw = workCtx.getImageData(0, 0, W, H).data;

    // 1. 3x3 box blur + luminance buffer (suppresses printed text & fabric noise)
    const rgb = new Uint8ClampedArray(W * H * 3);
    const lum = new Float32Array(W * H);
    for (let y = 0; y < H; y++) {
      const y0 = Math.max(0, y - 1), y1 = Math.min(H - 1, y + 1);
      for (let x = 0; x < W; x++) {
        const x0 = Math.max(0, x - 1), x1 = Math.min(W - 1, x + 1);
        let sr = 0, sg = 0, sb = 0, cnt = 0;
        for (let yy = y0; yy <= y1; yy++) {
          for (let xx = x0; xx <= x1; xx++) {
            const idx = (yy * W + xx) * 4;
            sr += raw[idx]; sg += raw[idx + 1]; sb += raw[idx + 2]; cnt++;
          }
        }
        const p = y * W + x;
        const r = sr / cnt, g = sg / cnt, b = sb / cnt;
        rgb[p * 3] = r; rgb[p * 3 + 1] = g; rgb[p * 3 + 2] = b;
        lum[p] = 0.299 * r + 0.587 * g + 0.114 * b;
      }
    }

    // 2. Sobel gradient magnitude (captures outer card/paper edges even on low-contrast backgrounds)
    const grad = new Float32Array(W * H);
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const tl = lum[(y - 1) * W + (x - 1)], tc = lum[(y - 1) * W + x], tr = lum[(y - 1) * W + (x + 1)];
        const ml = lum[y * W + (x - 1)], mr = lum[y * W + (x + 1)];
        const bl = lum[(y + 1) * W + (x - 1)], bc = lum[(y + 1) * W + x], br = lum[(y + 1) * W + (x + 1)];
        const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
        const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
        grad[y * W + x] = Math.hypot(gx, gy) * 0.25;
      }
    }

    // 3. Border-ring background palette (4 sides, 6% margin)
    const bx = Math.max(3, Math.round(W * 0.06));
    const by = Math.max(3, Math.round(H * 0.06));
    const bgPalette = [];
    const samplePx = (x, y) => {
      const p = (clamp(y, 0, H - 1) * W + clamp(x, 0, W - 1)) * 3;
      const r = rgb[p], g = rgb[p + 1], b = rgb[p + 2];
      for (let k = 0; k < bgPalette.length; k++) {
        const c = bgPalette[k];
        if (colorDist(r, g, b, c.r, c.g, c.b) < 22) {
          const n = c.n + 1;
          c.r = (c.r * c.n + r) / n; c.g = (c.g * c.n + g) / n; c.b = (c.b * c.n + b) / n; c.n = n;
          return;
        }
      }
      bgPalette.push({ r, g, b, n: 1 });
    };
    for (let i = 0; i < 18; i++) {
      const t = (i + 0.5) / 18;
      samplePx(Math.round(t * (W - 1)), Math.floor(by * 0.5));
      samplePx(Math.round(t * (W - 1)), H - 1 - Math.floor(by * 0.5));
      samplePx(Math.floor(bx * 0.5), Math.round(by + t * (H - 2 * by)));
      samplePx(W - 1 - Math.floor(bx * 0.5), Math.round(by + t * (H - 2 * by)));
    }
    bgPalette.sort((a, b) => b.n - a.n);
    const topBg = bgPalette.slice(0, 6);

    // 4. Compute per-pixel background distance + adaptive Otsu-like threshold
    const distMap = new Float32Array(W * H);
    let distSum = 0;
    for (let i = 0; i < W * H; i++) {
      const r = rgb[i * 3], g = rgb[i * 3 + 1], b = rgb[i * 3 + 2];
      let minD = 999;
      for (let k = 0; k < topBg.length; k++) {
        const d = colorDist(r, g, b, topBg[k].r, topBg[k].g, topBg[k].b);
        if (d < minD) minD = d;
      }
      distMap[i] = minD;
      distSum += minD;
    }
    const meanDist = distSum / (W * H);
    const thresh = clamp(meanDist * 1.18, 16, 42);

    // 5. Foreground binary mask + 3x3 morphological closing (dilate -> erode) to bridge text & shadows
    const maskA = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) {
      if (distMap[i] >= thresh) maskA[i] = 1;
    }
    const dilated = new Uint8Array(W * H);
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const p = y * W + x;
        if (maskA[p] || maskA[p - 1] || maskA[p + 1] || maskA[p - W] || maskA[p + W] ||
            maskA[p - W - 1] || maskA[p - W + 1] || maskA[p + W - 1] || maskA[p + W + 1]) {
          dilated[p] = 1;
        }
      }
    }
    const closed = new Uint8Array(W * H);
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const p = y * W + x;
        if (dilated[p] && dilated[p - 1] && dilated[p + 1] && dilated[p - W] && dilated[p + W]) {
          closed[p] = 1;
        }
      }
    }

    // 6. Connected components — pick best interior document/card component
    const visited = new Uint8Array(W * H);
    const queue = new Int32Array(W * H);
    let bestBoundary = null;
    let bestScore = 0;
    const minAreaPx = (mode === 'ID Card' ? 0.035 : 0.065) * W * H;

    for (let y = 2; y < H - 2; y++) {
      for (let x = 2; x < W - 2; x++) {
        const start = y * W + x;
        if (!closed[start] || visited[start]) continue;
        let qh = 0, qt = 0;
        queue[qt++] = start;
        visited[start] = 1;
        let area = 0;
        let borderTouches = 0;
        const boundary = [];

        while (qh < qt) {
          const idx = queue[qh++];
          const cx = idx % W;
          const cy = (idx - cx) / W;
          area++;
          if (cx <= 2 || cx >= W - 3 || cy <= 2 || cy >= H - 3) borderTouches++;

          let isEdge = false;
          const nbs = [idx - 1, idx + 1, idx - W, idx + W];
          for (let n = 0; n < 4; n++) {
            const ni = nbs[n];
            if (ni < 0 || ni >= W * H || !closed[ni]) {
              isEdge = true;
            } else if (!visited[ni]) {
              visited[ni] = 1;
              queue[qt++] = ni;
            }
          }
          if (isEdge) boundary.push({ x: cx, y: cy });
        }

        if (area < minAreaPx || area > W * H * 0.94) continue;
        if (borderTouches > (W + H) * 0.45) continue; // fused with frame edges -> background leak

        // Center-weighted area score
        let sumX = 0, sumY = 0;
        for (let i = 0; i < boundary.length; i++) { sumX += boundary[i].x; sumY += boundary[i].y; }
        const mx = sumX / Math.max(1, boundary.length) / W;
        const my = sumY / Math.max(1, boundary.length) / H;
        const centerBonus = 1 - Math.hypot(mx - 0.5, my - 0.5) * 0.6;
        const score = area * centerBonus;
        if (score > bestScore) {
          bestScore = score;
          bestBoundary = boundary;
        }
      }
    }

    const fallbackPts = [
      { x: 0.14, y: 0.16 },
      { x: 0.86, y: 0.16 },
      { x: 0.86, y: 0.84 },
      { x: 0.14, y: 0.84 }
    ];

    if (!bestBoundary || bestBoundary.length < 12) {
      return {
        found: false,
        confidence: 0,
        pts: fallbackPts,
        sizeInfo: classifyPageSize(fallbackPts, sw, sh, mode),
        hint: 'Place document on contrasting surface'
      };
    }

    const hull = convexHull(bestBoundary);
    const quadPx = hullToQuad(hull);
    if (!quadPx) {
      return {
        found: false,
        confidence: 0,
        pts: fallbackPts,
        sizeInfo: classifyPageSize(fallbackPts, sw, sh, mode),
        hint: 'Looking for document'
      };
    }

    // 7. Compute edge gradient support along the 4 detected sides (anti-clutter check)
    // 7b. Blank-Margin / Dog-Ear Outer-Edge Guard (prevents top/side corners collapsing onto internal text lines)
    if (mode !== 'ID Card') {
      const qCx = (quadPx[0].x + quadPx[1].x + quadPx[2].x + quadPx[3].x) * 0.25;
      const qCy = (quadPx[0].y + quadPx[1].y + quadPx[2].y + quadPx[3].y) * 0.25;
      // Estimate bright paper interior color (80th percentile luminance inside quad)
      const inLums = [];
      for (let sy = 1; sy <= 6; sy++) {
        for (let sx = 1; sx <= 6; sx++) {
          const u = sx / 7, v = sy / 7;
          const px = Math.round((1 - u) * (1 - v) * quadPx[0].x + u * (1 - v) * quadPx[1].x + u * v * quadPx[2].x + (1 - u) * v * quadPx[3].x);
          const py = Math.round((1 - u) * (1 - v) * quadPx[0].y + u * (1 - v) * quadPx[1].y + u * v * quadPx[2].y + (1 - u) * v * quadPx[3].y);
          if (px >= 0 && px < W && py >= 0 && py < H) inLums.push(lum[py * W + px]);
        }
      }
      inLums.sort((a, b) => a - b);
      const paperLum = inLums.length ? inLums[Math.floor(inLums.length * 0.80)] : 200;
      const bgTop = bgPalette[0] || { r: 128, g: 128, b: 128 };
      const bgLum = 0.299 * bgTop.r + 0.587 * bgTop.g + 0.114 * bgTop.b;
      if (paperLum > bgLum + 18) {
        const paperThresh = bgLum + (paperLum - bgLum) * 0.62;
        // For each side, test outward strips up to 12% of frame; expand if still clearly blank paper
        for (let side = 0; side < 4; side++) {
          const iA = side, iB = (side + 1) % 4;
          const pA = quadPx[iA], pB = quadPx[iB];
          const mx = (pA.x + pB.x) * 0.5, my = (pA.y + pB.y) * 0.5;
          let nx = mx - qCx, ny = my - qCy;
          const nLen = Math.hypot(nx, ny) || 1;
          nx /= nLen; ny /= nLen;
          const maxSteps = Math.max(4, Math.round(Math.min(W, H) * 0.12));
          let bestStep = 0;
          for (let step = 2; step <= maxSteps; step += 2) {
            let brightCnt = 0, tot = 0;
            for (let t = 2; t <= 10; t++) {
              const frac = t / 12;
              const sx = Math.round(pA.x + (pB.x - pA.x) * frac + nx * step);
              const sy = Math.round(pA.y + (pB.y - pA.y) * frac + ny * step);
              if (sx < 2 || sx >= W - 2 || sy < 2 || sy >= H - 2) { tot = 0; break; }
              tot++;
              if (lum[sy * W + sx] >= paperThresh) brightCnt++;
            }
            if (tot > 0 && brightCnt / tot >= 0.72) bestStep = step;
            else break;
          }
          if (bestStep >= 2) {
            quadPx[iA] = { x: clamp(pA.x + nx * bestStep, 2, W - 3), y: clamp(pA.y + ny * bestStep, 2, H - 3) };
            quadPx[iB] = { x: clamp(pB.x + nx * bestStep, 2, W - 3), y: clamp(pB.y + ny * bestStep, 2, H - 3) };
          }
        }
      }
    }

    // 7c. 4-Line Directional Edge-Intersection Refiner (Adobe-style: defeats dog-ears & floor grout lines)
    if (mode !== 'ID Card') {
      const qCx2 = (quadPx[0].x + quadPx[1].x + quadPx[2].x + quadPx[3].x) * 0.25;
      const qCy2 = (quadPx[0].y + quadPx[1].y + quadPx[2].y + quadPx[3].y) * 0.25;
      const intersectLines = (L1, L2) => {
        const detL = L1.a * L2.b - L2.a * L1.b;
        if (Math.abs(detL) < 1e-6) return null;
        return {
          x: (L1.c * L2.b - L2.c * L1.b) / detL,
          y: (L1.a * L2.c - L2.a * L1.c) / detL
        };
      };
      const fitSideLine = (pA, pB) => {
        const dx = pB.x - pA.x, dy = pB.y - pA.y;
        const len = Math.hypot(dx, dy) || 1;
        const mx = (pA.x + pB.x) * 0.5, my = (pA.y + pB.y) * 0.5;
        let nx = mx - qCx2, ny = my - qCy2;
        const nLen = Math.hypot(nx, ny) || 1;
        nx /= nLen; ny /= nLen;
        const searchR = Math.max(6, Math.round(Math.min(W, H) * 0.08));
        const ptsSide = [];
        for (let t = 2; t <= 12; t++) {
          const frac = t / 14;
          const bx0 = pA.x + dx * frac, by0 = pA.y + dy * frac;
          let bestScore = 10, bestOff = 0, foundStep = false;
          for (let off = -searchR; off <= searchR; off++) {
            const cx0 = bx0 + nx * off, cy0 = by0 + ny * off;
            // Compare 3px inner average vs 3px outer average (ignores 1px grout lines & text!)
            let inSum = 0, outSum = 0, ok = true;
            for (let k = 1; k <= 3; k++) {
              const ix = Math.round(cx0 - nx * k), iy = Math.round(cy0 - ny * k);
              const ox = Math.round(cx0 + nx * k), oy = Math.round(cy0 + ny * k);
              if (ix < 1 || ix >= W - 1 || iy < 1 || iy >= H - 1 || ox < 1 || ox >= W - 1 || oy < 1 || oy >= H - 1) { ok = false; break; }
              inSum += lum[iy * W + ix];
              outSum += lum[oy * W + ox];
            }
            if (!ok) continue;
            const step = (inSum - outSum) / 3; // positive = bright paper inside, darker floor outside
            const gx0 = Math.round(cx0), gy0 = Math.round(cy0);
            const gVal = grad[clamp(gy0, 1, H - 2) * W + clamp(gx0, 1, W - 2)];
            const score = step * 0.75 + gVal * 0.55 - Math.abs(off) * 0.35;
            if (step > 10 && score > bestScore) {
              bestScore = score; bestOff = off; foundStep = true;
            }
          }
          if (foundStep) ptsSide.push({ x: bx0 + nx * bestOff, y: by0 + ny * bestOff, off: bestOff });
        }
        if (ptsSide.length < 5) return null;
        // Robust median-offset rejection (drop outliers like dog-eared corners)
        const offs = ptsSide.map((p) => p.off).sort((a, b) => a - b);
        const medOff = offs[Math.floor(offs.length / 2)];
        const inliers = ptsSide.filter((p) => Math.abs(p.off - medOff) <= 4);
        if (inliers.length < 4) return null;
        let sx = 0, sy = 0;
        for (const p of inliers) { sx += p.x; sy += p.y; }
        const mxI = sx / inliers.length, myI = sy / inliers.length;
        let sxx = 0, sxy = 0, syy = 0;
        for (const p of inliers) {
          const rx = p.x - mxI, ry = p.y - myI;
          sxx += rx * rx; sxy += rx * ry; syy += ry * ry;
        }
        const theta = 0.5 * Math.atan2(2 * sxy, sxx - syy);
        const a = -Math.sin(theta), b = Math.cos(theta);
        return { a, b, c: a * mxI + b * myI };
      };
      const lines4 = [
        fitSideLine(quadPx[0], quadPx[1]),
        fitSideLine(quadPx[1], quadPx[2]),
        fitSideLine(quadPx[2], quadPx[3]),
        fitSideLine(quadPx[3], quadPx[0])
      ];
      if (lines4[0] && lines4[1] && lines4[2] && lines4[3]) {
        const cTL = intersectLines(lines4[0], lines4[3]);
        const cTR = intersectLines(lines4[0], lines4[1]);
        const cBR = intersectLines(lines4[2], lines4[1]);
        const cBL = intersectLines(lines4[2], lines4[3]);
        if (cTL && cTR && cBR && cBL) {
          const cand = [cTL, cTR, cBR, cBL].map((p) => ({ x: clamp(p.x, 2, W - 3), y: clamp(p.y, 2, H - 3) }));
          const candNorm = cand.map((p) => ({ x: p.x / W, y: p.y / H }));
          if (isConvexQuad(candNorm) && quadAnglesOk(candNorm, 64, 116) && quadArea(candNorm) >= 0.08) {
            for (let i = 0; i < 4; i++) quadPx[i] = cand[i];
          }
        }
      }
    }

    let edgeHits = 0, edgeSamples = 0;
    for (let s = 0; s < 4; s++) {
      const p0 = quadPx[s], p1 = quadPx[(s + 1) % 4];
      for (let t = 1; t < 16; t++) {
        const fx = Math.round(p0.x + (p1.x - p0.x) * (t / 16));
        const fy = Math.round(p0.y + (p1.y - p0.y) * (t / 16));
        let localMax = 0;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            const gx = clamp(fx + dx, 1, W - 2);
            const gy = clamp(fy + dy, 1, H - 2);
            const gv = grad[gy * W + gx];
            if (gv > localMax) localMax = gv;
          }
        }
        edgeSamples++;
        if (localMax >= 12) edgeHits++;
      }
    }
    const edgeSupport = edgeHits / Math.max(1, edgeSamples);

    // 8. Normalize + adaptive outward safety margin (prevents clipping ID card rims or top paper text)
    let normPts = quadPx.map((p) => ({ x: p.x / W, y: p.y / H }));
    const areaFrac = quadArea(normPts);
    const padFactor = areaFrac < 0.30 ? 1.018 : 1.005;
    const cx = (normPts[0].x + normPts[1].x + normPts[2].x + normPts[3].x) * 0.25;
    const cy = (normPts[0].y + normPts[1].y + normPts[2].y + normPts[3].y) * 0.25;
    normPts = normPts.map((p) => ({
      x: clamp(cx + (p.x - cx) * padFactor, 0.008, 0.992),
      y: clamp(cy + (p.y - cy) * padFactor, 0.008, 0.992)
    }));

    const convexOk = isConvexQuad(normPts);
    const anglesOk = quadAnglesOk(normPts, 58, 122);
    const areaOk = areaFrac >= (mode === 'ID Card' ? 0.04 : 0.07) && areaFrac <= 0.95;

    let confidence = 0;
    if (convexOk && areaOk) {
      confidence = clamp(
        0.35 +
        (anglesOk ? 0.28 : 0.05) +
        edgeSupport * 0.32 +
        (areaFrac > 0.12 && areaFrac < 0.85 ? 0.08 : 0),
        0,
        0.99
      );
    }

    const sizeInfo = classifyPageSize(normPts, sw, sh, mode);
    let hint = `${sizeInfo.label} · ${sizeInfo.mmW}×${sizeInfo.mmH}mm`;
    if (!anglesOk) hint = 'Hold camera flatter over page';
    else if (areaFrac < 0.10 && mode !== 'ID Card') hint = 'Move closer to document';

    return {
      found: confidence >= 0.52,
      confidence: +confidence.toFixed(2),
      pts: normPts,
      sizeInfo,
      hint
    };
  }

  // Face-detection-style IoU + EMA corner smoother (fast 1-2s lock, immune to 4-5% handheld jitter)
  function createCornerSmoother() {
    let pts = null;
    let stableCount = 0;
    let missCount = 0;
    const bboxOf = (q) => {
      let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
      for (let i = 0; i < 4; i++) {
        if (q[i].x < x0) x0 = q[i].x; if (q[i].x > x1) x1 = q[i].x;
        if (q[i].y < y0) y0 = q[i].y; if (q[i].y > y1) y1 = q[i].y;
      }
      return { x0, y0, x1, y1, cx: (x0 + x1) * 0.5, cy: (y0 + y1) * 0.5, area: Math.max(1e-5, (x1 - x0) * (y1 - y0)) };
    };
    const boxIoU = (a, b) => {
      const ix0 = Math.max(a.x0, b.x0), iy0 = Math.max(a.y0, b.y0);
      const ix1 = Math.min(a.x1, b.x1), iy1 = Math.min(a.y1, b.y1);
      const inter = Math.max(0, ix1 - ix0) * Math.max(0, iy1 - iy0);
      return inter / Math.max(1e-5, a.area + b.area - inter);
    };
    return {
      reset() { pts = null; stableCount = 0; missCount = 0; },
      update(rawPts, conf) {
        if (!rawPts || rawPts.length !== 4) {
          missCount++;
          if (missCount > 2) { pts = null; stableCount = 0; }
          else stableCount = Math.max(0, stableCount - 1);
          return { pts, stableCount, maxMove: 1, iou: 0, isLocked: false };
        }
        missCount = 0;
        let maxMove = 0, iou = 1;
        if (!pts) {
          pts = rawPts.map((p) => ({ x: p.x, y: p.y }));
          stableCount = 1;
        } else {
          const prevBox = bboxOf(pts);
          const curBox = bboxOf(rawPts);
          iou = boxIoU(prevBox, curBox);
          const cDrift = Math.hypot(curBox.cx - prevBox.cx, curBox.cy - prevBox.cy);
          for (let i = 0; i < 4; i++) {
            const d = Math.hypot(rawPts[i].x - pts[i].x, rawPts[i].y - pts[i].y);
            if (d > maxMove) maxMove = d;
            const alpha = d > 0.14 ? 0.55 : (d > 0.04 ? 0.26 : 0.14);
            pts[i].x = pts[i].x * (1 - alpha) + rawPts[i].x * alpha;
            pts[i].y = pts[i].y * (1 - alpha) + rawPts[i].y * alpha;
          }
          // IoU-based lock like face/Adobe tracking: small single-corner jitter no longer stalls capture!
          if (iou >= 0.80 && cDrift < 0.055 && conf >= 0.52) stableCount++;
          else if (iou >= 0.68 && conf >= 0.45) stableCount = Math.max(0, stableCount - 1);
          else stableCount = 0;
        }
        return {
          pts: pts.map((p) => ({ x: p.x, y: p.y })),
          stableCount,
          maxMove,
          iou: +iou.toFixed(2),
          isLocked: stableCount >= 2 && conf >= 0.52
        };
      }
    };
  }

  global.KaakithamDocDetector = {
    __LOADED__: true,
    version: '1.3.0',
    PAGE_SIZES,
    detectSmartQuad,
    classifyPageSize,
    computeWarpDimensions,
    straightenQuad,
    orderQuad,
    createCornerSmoother
  };

  if (global.KaakithamCore && typeof global.KaakithamCore.registerTool === 'function') {
    global.KaakithamCore.registerTool('doc-detector', {
      label: 'Smart Document & Page-Size Detector',
      group: 'Scanner Core',
      open: () => global.KaakithamAdobeScanner && global.KaakithamAdobeScanner.open()
    });
  }
})(window);
