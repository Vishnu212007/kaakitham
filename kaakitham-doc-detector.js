/*!
 * Kaakitham Smart Document & Page-Size Detector v2.2.0
 * Dual-stage offline CV engine (Sobel gradient + border-color segmentation + morphological close
 * + convex-hull 4-corner quad extraction + physical page-size classification & ratio-locked sizing).
 * 100% client-side, zero CDN dependencies. Built on KaakithamCore (v2.2.0).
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
      } else if (areaRatio < 0.34 && ratio >= 1.48 && ratio <= 1.76) {
        matched = ratio >= 1.63 ? PAGE_SIZES.business_card : PAGE_SIZES.id_card;
        shouldAutoRotate = orientation === 'portrait';
      } else if (Math.abs(ratio - PAGE_SIZES.letter.ratio) < 0.065) {
        matched = PAGE_SIZES.letter;
      } else if (Math.abs(ratio - PAGE_SIZES.a4.ratio) < 0.14) {
        matched = areaRatio < 0.30 ? PAGE_SIZES.a5 : PAGE_SIZES.a4;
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
    const highRes = !!(opts && opts.highRes);
    const sw = srcCanvas.width || 1;
    const sh = srcCanvas.height || 1;
    const maxW = highRes ? 260 : 128;
    const scale = Math.min(1, maxW / sw);
    const W = Math.max(72, Math.round(sw * scale));
    const H = Math.max(72, Math.round(sh * scale));

    if (workCanvas.width !== W || workCanvas.height !== H) {
      workCanvas.width = W;
      workCanvas.height = H;
    }
    workCtx.drawImage(srcCanvas, 0, 0, W, H);
    const raw = workCtx.getImageData(0, 0, W, H).data;
    const N = W * H;

    const rgb = new Uint8ClampedArray(N * 3);
    const lum = new Float32Array(N);
    const chroma = new Float32Array(N);
    const lumHist = new Int32Array(256);

    for (let y = 0; y < H; y++) {
      const y0 = y > 0 ? y - 1 : 0, y1 = y < H - 1 ? y + 1 : H - 1;
      for (let x = 0; x < W; x++) {
        const x0 = x > 0 ? x - 1 : 0, x1 = x < W - 1 ? x + 1 : W - 1;
        let sr = 0, sg = 0, sb = 0, cnt = 0;
        for (let yy = y0; yy <= y1; yy++) {
          const rBase = yy * W;
          for (let xx = x0; xx <= x1; xx++) {
            const idx = (rBase + xx) * 4;
            sr += raw[idx]; sg += raw[idx + 1]; sb += raw[idx + 2]; cnt++;
          }
        }
        const p = y * W + x;
        const r = sr / cnt, g = sg / cnt, b = sb / cnt;
        rgb[p * 3] = r; rgb[p * 3 + 1] = g; rgb[p * 3 + 2] = b;
        const lv = 0.299 * r + 0.587 * g + 0.114 * b;
        lum[p] = lv;
        const mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
        const mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
        chroma[p] = mx - mn;
        lumHist[clamp(lv | 0, 0, 255)]++;
      }
    }

    let acc = 0, p55Lum = 135, p80Lum = 185;
    for (let v = 0; v < 256; v++) {
      acc += lumHist[v];
      if (acc >= N * 0.55 && p55Lum === 135) p55Lum = v;
      if (acc >= N * 0.80) { p80Lum = v; break; }
    }

    const grad = new Float32Array(N);
    for (let y = 1; y < H - 1; y++) {
      const rm1 = (y - 1) * W, r0 = y * W, rp1 = (y + 1) * W;
      for (let x = 1; x < W - 1; x++) {
        const tl = lum[rm1 + x - 1], tc = lum[rm1 + x], tr = lum[rm1 + x + 1];
        const ml = lum[r0 + x - 1], mr = lum[r0 + x + 1];
        const bl = lum[rp1 + x - 1], bc = lum[rp1 + x], br = lum[rp1 + x + 1];
        const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
        const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
        grad[r0 + x] = Math.hypot(gx, gy) * 0.25;
      }
    }

    // 3.0% minimum area supports far-away A4 sheets on the floor (like Google Drive!)
    const minAreaPx = 0.03 * N;
    const visited = new Uint8Array(N);
    const queue = new Int32Array(N);

    function extractCandidatesFromMask(maskIn, sourceTag) {
      const opened = new Uint8Array(N);
      for (let y = 1; y < H - 1; y++) {
        const r = y * W;
        for (let x = 1; x < W - 1; x++) {
          const p = r + x;
          if (maskIn[p] && maskIn[p - 1] && maskIn[p + 1] && maskIn[p - W] && maskIn[p + W]) opened[p] = 1;
        }
      }
      const dil1 = new Uint8Array(N);
      for (let y = 1; y < H - 1; y++) {
        const r = y * W;
        for (let x = 1; x < W - 1; x++) {
          const p = r + x;
          if (opened[p] || opened[p - 1] || opened[p + 1] || opened[p - W] || opened[p + W] ||
              opened[p - W - 1] || opened[p - W + 1] || opened[p + W - 1] || opened[p + W + 1]) dil1[p] = 1;
        }
      }
      const dil2 = new Uint8Array(N);
      for (let y = 1; y < H - 1; y++) {
        const r = y * W;
        for (let x = 1; x < W - 1; x++) {
          const p = r + x;
          if (dil1[p] || dil1[p - 1] || dil1[p + 1] || dil1[p - W] || dil1[p + W]) dil2[p] = 1;
        }
      }
      const closed = new Uint8Array(N);
      for (let y = 1; y < H - 1; y++) {
        const r = y * W;
        for (let x = 1; x < W - 1; x++) {
          const p = r + x;
          if (dil2[p] && dil2[p - 1] && dil2[p + 1] && dil2[p - W] && dil2[p + W]) closed[p] = 1;
        }
      }

      visited.fill(0);
      const outCands = [];
      for (let y = 2; y < H - 2; y++) {
        for (let x = 2; x < W - 2; x++) {
          const start = y * W + x;
          if (!closed[start] || visited[start]) continue;
          let qh = 0, qt = 0;
          queue[qt++] = start;
          visited[start] = 1;
          let area = 0, borderTouches = 0;
          let minX = W, maxX = 0, minY = H, maxY = 0;
          const boundary = [];
          while (qh < qt) {
            const idx = queue[qh++];
            const cx = idx % W;
            const cy = (idx - cx) / W;
            area++;
            if (cx < minX) minX = cx;
            if (cx > maxX) maxX = cx;
            if (cy < minY) minY = cy;
            if (cy > maxY) maxY = cy;
            if (cx <= 2 || cx >= W - 3 || cy <= 2 || cy >= H - 3) borderTouches++;
            let isEdge = false;
            const n0 = idx - 1, n1 = idx + 1, n2 = idx - W, n3 = idx + W;
            if (n0 < 0 || !closed[n0]) isEdge = true; else if (!visited[n0]) { visited[n0] = 1; queue[qt++] = n0; }
            if (n1 >= N || !closed[n1]) isEdge = true; else if (!visited[n1]) { visited[n1] = 1; queue[qt++] = n1; }
            if (n2 < 0 || !closed[n2]) isEdge = true; else if (!visited[n2]) { visited[n2] = 1; queue[qt++] = n2; }
            if (n3 >= N || !closed[n3]) isEdge = true; else if (!visited[n3]) { visited[n3] = 1; queue[qt++] = n3; }
            if (isEdge) boundary.push({ x: cx, y: cy });
          }
          if (area < minAreaPx || area > N * 0.93) continue;
          const bW = Math.max(1, maxX - minX + 1), bH = Math.max(1, maxY - minY + 1);
          if (bW / bH > 4.2 || bH / bW > 4.2) continue;
          const borderFrac = borderTouches / Math.max(1, boundary.length);
          if (borderFrac > 0.34) continue;
          if (boundary.length < 12) continue;

          const hull = convexHull(boundary);
          const quadPx = hullToQuad(hull);
          if (!quadPx) continue;
          // Reject ultra-thin fluorescent tube-light reflections on shiny tiles
          const topW = Math.hypot(quadPx[1].x - quadPx[0].x, quadPx[1].y - quadPx[0].y);
          const botW = Math.hypot(quadPx[2].x - quadPx[3].x, quadPx[2].y - quadPx[3].y);
          const lftH = Math.hypot(quadPx[3].x - quadPx[0].x, quadPx[3].y - quadPx[0].y);
          const rgtH = Math.hypot(quadPx[2].x - quadPx[1].x, quadPx[2].y - quadPx[1].y);
          const avgW = (topW + botW) * 0.5, avgH = (lftH + rgtH) * 0.5;
          const asp = avgW / Math.max(1, avgH);
          if (asp > 4.2 || asp < 0.24) continue;

          outCands.push({ quadPx, area, borderFrac, sourceTag });
        }
      }
      return outCands;
    }

    const candidates = [];
    const isPaperMode = mode !== 'ID Card';

    if (isPaperMode) {
      const paperThreshA = clamp(Math.max(p55Lum + 10, p80Lum - 32), 115, 205);
      const maskPaper = new Uint8Array(N);
      for (let i = 0; i < N; i++) {
        if (lum[i] >= paperThreshA && chroma[i] <= 36) maskPaper[i] = 1;
      }
      candidates.push(...extractCandidatesFromMask(maskPaper, 'paper-achromatic'));

      const paperThreshB = clamp(p80Lum - 12, 145, 222);
      if (paperThreshB > paperThreshA + 10) {
        const maskBright = new Uint8Array(N);
        for (let i = 0; i < N; i++) {
          if (lum[i] >= paperThreshB && chroma[i] <= 26) maskBright[i] = 1;
        }
        candidates.push(...extractCandidatesFromMask(maskBright, 'paper-bright'));
      }
    }

    const bx = Math.max(3, Math.round(W * 0.06));
    const by = Math.max(3, Math.round(H * 0.06));
    const bgPalette = [];
    const sampleBgPx = (x, y) => {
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
      sampleBgPx(Math.round(t * (W - 1)), Math.floor(by * 0.5));
      sampleBgPx(Math.round(t * (W - 1)), H - 1 - Math.floor(by * 0.5));
      sampleBgPx(Math.floor(bx * 0.5), Math.round(by + t * (H - 2 * by)));
      sampleBgPx(W - 1 - Math.floor(bx * 0.5), Math.round(by + t * (H - 2 * by)));
    }
    bgPalette.sort((a, b) => b.n - a.n);
    const topBg = bgPalette.slice(0, 6);
    let bgLumSum = 0, bgWeightSum = 0;
    for (let k = 0; k < topBg.length; k++) {
      const c = topBg[k];
      bgLumSum += (0.299 * c.r + 0.587 * c.g + 0.114 * c.b) * c.n;
      bgWeightSum += c.n;
    }
    const bgLum = bgWeightSum > 0 ? bgLumSum / bgWeightSum : 128;

    const distMap = new Float32Array(N);
    let distSum = 0, posCount = 0;
    for (let i = 0; i < N; i++) {
      const r = rgb[i * 3], g = rgb[i * 3 + 1], b = rgb[i * 3 + 2];
      let minD = 999;
      for (let k = 0; k < topBg.length; k++) {
        const d = colorDist(r, g, b, topBg[k].r, topBg[k].g, topBg[k].b);
        if (d < minD) minD = d;
      }
      if (isPaperMode) {
        const lumDiff = lum[i] - bgLum;
        const darkPenalty = lumDiff < -10 ? (-lumDiff - 10) * 1.75 : 0;
        const brightBonus = lumDiff > 4 ? lumDiff * 0.65 : 0;
        const chromaPenalty = chroma[i] > 36 ? (chroma[i] - 36) * 0.75 : 0;
        const score = Math.max(0, minD + brightBonus - darkPenalty - chromaPenalty);
        distMap[i] = score;
        if (score > 4) { distSum += score; posCount++; }
      } else {
        distMap[i] = minD;
        distSum += minD;
        posCount++;
      }
    }
    const meanDist = posCount > 0 ? distSum / posCount : 24;
    const threshB = clamp(meanDist * (isPaperMode ? 0.92 : 1.15), 16, 46);
    const maskBg = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (distMap[i] >= threshB) maskBg[i] = 1;
    candidates.push(...extractCandidatesFromMask(maskBg, 'bg-contrast'));

    const fallbackPts = [
      { x: 0.14, y: 0.16 },
      { x: 0.86, y: 0.16 },
      { x: 0.86, y: 0.84 },
      { x: 0.14, y: 0.84 }
    ];

    if (!candidates.length) {
      return {
        found: false,
        confidence: 0,
        pts: fallbackPts,
        sizeInfo: classifyPageSize(fallbackPts, sw, sh, mode),
        hint: 'Searching for document'
      };
    }

    function quadSideRatioOk(norm, maxRatio) {
      const len = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
      const s0 = len(norm[0], norm[1]), s1 = len(norm[1], norm[2]);
      const s2 = len(norm[2], norm[3]), s3 = len(norm[3], norm[0]);
      if (Math.min(s0, s1, s2, s3) < 0.04) return false;
      const rA = Math.max(s0, s2) / Math.min(s0, s2);
      const rB = Math.max(s1, s3) / Math.min(s1, s3);
      return rA <= maxRatio && rB <= maxRatio;
    }

    function scoreCandidate(cand) {
      const q = cand.quadPx;
      const norm = q.map((p) => ({ x: p.x / W, y: p.y / H }));
      if (!isConvexQuad(norm)) return -1;
      const areaFrac = quadArea(norm);
      if (areaFrac < 0.032 || areaFrac > 0.93) return -1;
      const anglesOk = quadAnglesOk(norm, isPaperMode ? 52 : 58, isPaperMode ? 128 : 122);
      if (!anglesOk) return -1;
      if (!quadSideRatioOk(norm, isPaperMode ? 2.15 : 1.75)) return -1;

      const inLums = [], inChromas = [];
      let inkStrokes = 0, inkSamples = 0;
      for (let sy = 1; sy <= 7; sy++) {
        const v = sy / 8;
        for (let sx = 1; sx <= 7; sx++) {
          const u = sx / 8;
          const px = Math.round((1 - u) * (1 - v) * q[0].x + u * (1 - v) * q[1].x + u * v * q[2].x + (1 - u) * v * q[3].x);
          const py = Math.round((1 - u) * (1 - v) * q[0].y + u * (1 - v) * q[1].y + u * v * q[2].y + (1 - u) * v * q[3].y);
          if (px >= 2 && px < W - 2 && py >= 2 && py < H - 2) {
            const idx = py * W + px;
            inLums.push(lum[idx]);
            inChromas.push(chroma[idx]);
            const upIdx = ((py - 1) * W + px) * 4;
            const dnIdx = ((py + 1) * W + px) * 4;
            const lfIdx = (py * W + px - 1) * 4;
            const rtIdx = (py * W + px + 1) * 4;
            const upL = 0.299 * raw[upIdx] + 0.587 * raw[upIdx + 1] + 0.114 * raw[upIdx + 2];
            const dnL = 0.299 * raw[dnIdx] + 0.587 * raw[dnIdx + 1] + 0.114 * raw[dnIdx + 2];
            const lfL = 0.299 * raw[lfIdx] + 0.587 * raw[lfIdx + 1] + 0.114 * raw[lfIdx + 2];
            const rtL = 0.299 * raw[rtIdx] + 0.587 * raw[rtIdx + 1] + 0.114 * raw[rtIdx + 2];
            const maxNb = Math.max(upL, dnL, lfL, rtL);
            const minNb = Math.min(upL, dnL, lfL, rtL);
            if (maxNb - minNb >= 22 && maxNb >= 125) inkStrokes++;
            inkSamples++;
          }
        }
      }
      inLums.sort((a, b) => a - b);
      inChromas.sort((a, b) => a - b);
      const medLum = inLums.length ? inLums[Math.floor(inLums.length * 0.72)] : 140;
      const medChroma = inChromas.length ? inChromas[Math.floor(inChromas.length * 0.50)] : 25;
      const textDensity = inkSamples > 0 ? inkStrokes / inkSamples : 0;

      let edgeHits = 0, edgeSamples = 0;
      for (let s = 0; s < 4; s++) {
        const p0 = q[s], p1 = q[(s + 1) % 4];
        for (let t = 1; t < 12; t++) {
          const fx = Math.round(p0.x + (p1.x - p0.x) * (t / 12));
          const fy = Math.round(p0.y + (p1.y - p0.y) * (t / 12));
          let localMax = 0;
          for (let dy = -2; dy <= 2; dy++) {
            for (let dx = -2; dx <= 2; dx++) {
              const gv = grad[clamp(fy + dy, 1, H - 2) * W + clamp(fx + dx, 1, W - 2)];
              if (gv > localMax) localMax = gv;
            }
          }
          edgeSamples++;
          if (localMax >= 11) edgeHits++;
        }
      }
      const edgeSupport = edgeHits / Math.max(1, edgeSamples);

      const qcx = (norm[0].x + norm[1].x + norm[2].x + norm[3].x) * 0.25;
      const qcy = (norm[0].y + norm[1].y + norm[2].y + norm[3].y) * 0.25;
      const centerBonus = Math.max(0, 1 - Math.hypot(qcx - 0.5, qcy - 0.5) * 1.15);
      const areaScore = areaFrac >= 0.06 && areaFrac <= 0.78 ? 1.0 : 0.75;
      const fillRatio = cand.area / Math.max(1, quadArea(q));
      const rectBonus = clamp(fillRatio, 0.4, 1.0);

      let score =
        (anglesOk ? 0.26 : 0.04) +
        edgeSupport * 0.26 +
        centerBonus * 0.14 +
        rectBonus * 0.12 +
        areaScore * 0.08 +
        Math.min(0.24, textDensity * 0.55) -
        cand.borderFrac * 0.45;

      if (isPaperMode) {
        if (medChroma <= 26 && medLum >= 145) score += 0.22;
        else if (medChroma > 34) score -= Math.min(0.55, (medChroma - 34) * 0.018);
        if (medLum < 120) score -= 0.25;
      }

      cand._meta = { medLum, medChroma, textDensity, edgeSupport, anglesOk, areaFrac };
      return score;
    }

    let bestCand = null, bestScore = -999;
    for (let i = 0; i < candidates.length; i++) {
      const sc = scoreCandidate(candidates[i]);
      if (sc > bestScore) { bestScore = sc; bestCand = candidates[i]; }
    }

    if (!bestCand || bestScore < 0.48) {
      return {
        found: false,
        confidence: 0,
        pts: fallbackPts,
        sizeInfo: classifyPageSize(fallbackPts, sw, sh, mode),
        hint: 'Searching for document'
      };
    }

    const quadPx = bestCand.quadPx.map((p) => ({ x: p.x, y: p.y }));
    const refPaperLum = (bestCand._meta && bestCand._meta.medLum) || 195;

    if (isPaperMode) {
      const qCx2 = (quadPx[0].x + quadPx[1].x + quadPx[2].x + quadPx[3].x) * 0.25;
      const qCy2 = (quadPx[0].y + quadPx[1].y + quadPx[2].y + quadPx[3].y) * 0.25;
      const minInnerPaperLum = Math.max(115, refPaperLum - 42);

      const intersectLines = (L1, L2) => {
        const detL = L1.a * L2.b - L2.a * L1.b;
        if (Math.abs(detL) < 1e-6) return null;
        return { x: (L1.c * L2.b - L2.c * L1.b) / detL, y: (L1.a * L2.c - L2.a * L1.c) / detL };
      };
      const fitSideLine = (pA, pB) => {
        const dx = pB.x - pA.x, dy = pB.y - pA.y;
        const mx = (pA.x + pB.x) * 0.5, my = (pA.y + pB.y) * 0.5;
        let nx = mx - qCx2, ny = my - qCy2;
        const nLen = Math.hypot(nx, ny) || 1;
        nx /= nLen; ny /= nLen;
        const searchR = Math.max(4, Math.round(Math.min(W, H) * 0.045));
        const ptsSide = [];
        for (let t = 2; t <= 12; t++) {
          const frac = t / 14;
          const bx0 = pA.x + dx * frac, by0 = pA.y + dy * frac;
          let bestS = 10, bestOff = 0, foundStep = false;
          for (let off = -searchR; off <= searchR; off++) {
            const cx0 = bx0 + nx * off, cy0 = by0 + ny * off;
            let inSum = 0, outSum = 0, inChr = 0, ok = true;
            for (let k = 1; k <= 3; k++) {
              const ix = Math.round(cx0 - nx * k), iy = Math.round(cy0 - ny * k);
              const ox = Math.round(cx0 + nx * k), oy = Math.round(cy0 + ny * k);
              if (ix < 1 || ix >= W - 1 || iy < 1 || iy >= H - 1 || ox < 1 || ox >= W - 1 || oy < 1 || oy >= H - 1) { ok = false; break; }
              inSum += lum[iy * W + ix];
              inChr += chroma[iy * W + ix];
              outSum += lum[oy * W + ox];
            }
            if (!ok) continue;
            const inAvg = inSum / 3;
            const outAvg = outSum / 3;
            if (inAvg < minInnerPaperLum || (inChr / 3) > 38) continue;
            const step = inAvg - outAvg;
            const gVal = grad[clamp(Math.round(cy0), 1, H - 2) * W + clamp(Math.round(cx0), 1, W - 2)];
            const score = step * 0.80 + gVal * 0.45 - Math.abs(off) * 0.55;
            if (step > 10 && score > bestS) { bestS = score; bestOff = off; foundStep = true; }
          }
          if (foundStep) ptsSide.push({ x: bx0 + nx * bestOff, y: by0 + ny * bestOff });
        }
        if (ptsSide.length < 4) return null;
        let sx = 0, sy = 0;
        for (let i = 0; i < ptsSide.length; i++) { sx += ptsSide[i].x; sy += ptsSide[i].y; }
        const cxm = sx / ptsSide.length, cym = sy / ptsSide.length;
        let sxx = 0, sxy = 0, syy = 0;
        for (let i = 0; i < ptsSide.length; i++) {
          const ux = ptsSide[i].x - cxm, uy = ptsSide[i].y - cym;
          sxx += ux * ux; sxy += ux * uy; syy += uy * uy;
        }
        const theta = 0.5 * Math.atan2(2 * sxy, sxx - syy);
        const la = -Math.sin(theta), lb = Math.cos(theta);
        return { a: la, b: lb, c: la * cxm + lb * cym };
      };

      const lines = [
        fitSideLine(quadPx[0], quadPx[1]),
        fitSideLine(quadPx[1], quadPx[2]),
        fitSideLine(quadPx[2], quadPx[3]),
        fitSideLine(quadPx[3], quadPx[0])
      ];
      if (lines[0] && lines[1] && lines[2] && lines[3]) {
        const c0 = intersectLines(lines[3], lines[0]);
        const c1 = intersectLines(lines[0], lines[1]);
        const c2 = intersectLines(lines[1], lines[2]);
        const c3 = intersectLines(lines[2], lines[3]);
        if (c0 && c1 && c2 && c3) {
          const cand = [c0, c1, c2, c3].map((p) => ({ x: clamp(p.x, 2, W - 3), y: clamp(p.y, 2, H - 3) }));
          const candNorm = cand.map((p) => ({ x: p.x / W, y: p.y / H }));
          if (isConvexQuad(candNorm) && quadAnglesOk(candNorm, 60, 120) && quadArea(candNorm) >= 0.032) {
            for (let i = 0; i < 4; i++) quadPx[i] = cand[i];
          }
        }
      }
    }

    let normPts = quadPx.map((p) => ({ x: p.x / W, y: p.y / H }));
    const areaFrac = quadArea(normPts);
    const padFactor = areaFrac < 0.25 ? 1.015 : 1.005;
    const cx = (normPts[0].x + normPts[1].x + normPts[2].x + normPts[3].x) * 0.25;
    const cy = (normPts[0].y + normPts[1].y + normPts[2].y + normPts[3].y) * 0.25;
    normPts = normPts.map((p) => ({
      x: clamp(cx + (p.x - cx) * padFactor, 0.008, 0.992),
      y: clamp(cy + (p.y - cy) * padFactor, 0.008, 0.992)
    }));

    const convexOk = isConvexQuad(normPts);
    const anglesOk = quadAnglesOk(normPts, 55, 125);
    const areaOk = areaFrac >= 0.032 && areaFrac <= 0.94;
    const confidence = (convexOk && areaOk)
      ? clamp(0.44 + (anglesOk ? 0.24 : 0.05) + (bestCand._meta ? bestCand._meta.edgeSupport * 0.24 : 0.15) + (bestCand._meta && bestCand._meta.textDensity > 0.07 ? 0.08 : 0), 0, 0.99)
      : 0;

    const sizeInfo = classifyPageSize(normPts, sw, sh, mode);
    return {
      found: confidence >= 0.52,
      confidence: +confidence.toFixed(2),
      pts: normPts,
      sizeInfo,
      hint: 'Scanning...',
      sourceTag: bestCand.sourceTag
    };
  }

  function createCornerSmoother() {
    let pts = null;
    let stableCount = 0;
    let missCount = 0;
    return {
      reset() { pts = null; stableCount = 0; missCount = 0; },
      update(rawPts, conf) {
        if (!rawPts || rawPts.length !== 4) {
          missCount++;
          if (missCount > 2) { pts = null; stableCount = 0; }
          else stableCount = Math.max(0, stableCount - 1);
          return { pts, stableCount, maxMove: 1, isLocked: false };
        }
        missCount = 0;
        let maxMove = 0;
        if (!pts) {
          pts = rawPts.map((p) => ({ x: p.x, y: p.y }));
          stableCount = 1;
        } else {
          for (let i = 0; i < 4; i++) {
            const d = Math.hypot(rawPts[i].x - pts[i].x, rawPts[i].y - pts[i].y);
            if (d > maxMove) maxMove = d;
            const alpha = d > 0.10 ? 0.55 : (d > 0.03 ? 0.28 : 0.16);
            pts[i].x = pts[i].x * (1 - alpha) + rawPts[i].x * alpha;
            pts[i].y = pts[i].y * (1 - alpha) + rawPts[i].y * alpha;
          }
          if (maxMove < 0.034 && conf >= 0.68) stableCount++;
          else if (maxMove < 0.060 && conf >= 0.60) stableCount = Math.max(0, stableCount - 1);
          else stableCount = Math.max(0, stableCount - 2);
        }
        return {
          pts: pts.map((p) => ({ x: p.x, y: p.y })),
          stableCount,
          maxMove,
          isLocked: stableCount >= 3 && conf >= 0.68
        };
      }
    };
  }

  global.KaakithamDocDetector = {
    __LOADED__: true,
    version: '2.2.0',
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