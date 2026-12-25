#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import http from 'node:http';
import os from 'node:os';
import { spawn } from 'node:child_process';

const ROOT = process.cwd();
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp'
};

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

/* 1. Static Syntax & Parity Checks */
function runStaticChecks() {
  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const scanHtml = fs.readFileSync(path.join(ROOT, 'scan.html'), 'utf8');
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');

  new vm.Script(sw, { filename: 'sw.js' });

  // Validate all local <script src="..."> & <link href="..."> in index.html & scan.html + sw.js CORE_ASSETS parity
  const srcRe = /<script[^>]+src=["']([^"']+)["']/gi;
  const linkRe = /<link[^>]+href=["']([^"']+)["']/gi;
  let scriptCount = 0;
  for (const [pageName, htmlText] of [['index.html', indexHtml], ['scan.html', scanHtml]]) {
    assert(sw.includes('./' + pageName), `HTML page missing from sw.js CORE_ASSETS: ${pageName}`);
    let m;
    srcRe.lastIndex = 0;
    while ((m = srcRe.exec(htmlText)) !== null) {
      if (/^https?:\/\//i.test(m[1])) continue;
      const rel = m[1].split('?')[0].replace(/^\.\//, '');
      const full = path.join(ROOT, rel);
      assert(fs.existsSync(full), `Missing local script on disk (${pageName}): ${rel}`);
      new vm.Script(fs.readFileSync(full, 'utf8'), { filename: rel });
      assert(sw.includes('./' + rel), `Local script missing from sw.js CORE_ASSETS (${pageName}): ${rel}`);
      scriptCount++;
    }
    let lm;
    linkRe.lastIndex = 0;
    while ((lm = linkRe.exec(htmlText)) !== null) {
      if (/^https?:\/\//i.test(lm[1])) continue;
      const rel = lm[1].split('?')[0].replace(/^\.\//, '');
      const full = path.join(ROOT, rel);
      assert(fs.existsSync(full), `Missing local <link> asset on disk (${pageName}): ${rel}`);
      assert(sw.includes('./' + rel), `Local <link> asset missing from sw.js CORE_ASSETS (${pageName}): ${rel}`);
    }
  }

  // Validate all inline <script> blocks in index.html & scan.html
  let inlineCount = 0;
  for (const [name, html] of [['index.html', indexHtml], ['scan.html', scanHtml]]) {
    const ire = /<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/gi;
    let im, idx = 0;
    while ((im = ire.exec(html)) !== null) {
      new vm.Script(im[1], { filename: `${name}#inline${idx++}` });
      inlineCount++;
    }
  }

  // Check for corrupted Markdown URLs inside JS
  assert(!/\[https?:\/\//.test(indexHtml), 'Found Markdown-formatted URL inside index.html');

  // Validate manifest.json & .well-known/assetlinks.json
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  const assetlinks = JSON.parse(fs.readFileSync(path.join(ROOT, '.well-known/assetlinks.json'), 'utf8'));
  assert(manifest.start_url === './index.html', 'manifest.json start_url must be ./index.html');
  assert(Array.isArray(manifest.icons) && manifest.icons.length >= 3, 'manifest.json missing icons');
  for (const entry of [...(manifest.icons || []), ...(manifest.screenshots || [])]) {
    if (!entry?.src || /^https?:\/\//i.test(entry.src)) continue;
    const rel = entry.src.split('?')[0].replace(/^\.\//, '');
    assert(fs.existsSync(path.join(ROOT, rel)), `Missing manifest asset on disk: ${rel}`);
    assert(sw.includes('./' + rel), `Manifest asset missing from sw.js CORE_ASSETS: ${rel}`);
  }
  const pkgManifest = manifest.related_applications?.[0]?.id;
  const pkgLinks = assetlinks?.[0]?.target?.package_name;
  assert(pkgManifest && pkgManifest === pkgLinks, `Package mismatch: ${pkgManifest} vs ${pkgLinks}`);

  console.log(`STATIC_CHECKS_OK scripts=${scriptCount} inline=${inlineCount}`);
}

/* 2. Headless Edge/Chrome E2E Smoke Check */
function findBrowser() {
  const envPaths = [
    process.env.CHROME_BIN,
    process.env.EDGE_BIN,
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
  ].filter(Boolean);
  const candidates = [
    ...envPaths,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/microsoft-edge',
    '/snap/bin/chromium'
  ];
  return candidates.find(p => fs.existsSync(p)) || null;
}

function startStaticServer() {
  const rootResolved = path.resolve(ROOT);
  const server = http.createServer((req, res) => {
    let urlPath = '/';
    try {
      urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    } catch {
      res.writeHead(400);
      return res.end('Bad request');
    }
    const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
    const full = path.resolve(rootResolved, rel);
    const insideRoot = full === rootResolved || full.startsWith(rootResolved + path.sep);
    if (!insideRoot || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      res.writeHead(404);
      return res.end('Not found');
    }
    const ext = path.extname(full).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(full).pipe(res);
  });
  return new Promise(resolve => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function runBrowserSmoke() {
  const browserPath = findBrowser();
  if (!browserPath) {
    console.log('BROWSER_SMOKE_SKIPPED (no Edge/Chrome binary found)');
    return;
  }
  const { server, baseUrl } = await startStaticServer();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kaakitham-smoke-'));
  const port = 9333 + Math.floor(Math.random() * 400);
  const proc = spawn(browserPath, [
    '--headless=new', '--no-sandbox', '--disable-dev-shm-usage',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${userDataDir}`,
    `${baseUrl}/index.html`
  ], { stdio: 'ignore' });

  try {
    let wsUrl = null;
    for (let i = 0; i < 30; i++) {
      try {
        const list = await fetch(`http://127.0.0.1:${port}/json/list`).then(r => r.json());
        const page = list.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) { wsUrl = page.webSocketDebuggerUrl; break; }
      } catch {}
      await new Promise(r => setTimeout(r, 200));
    }
    assert(wsUrl, 'Failed to connect to headless Edge CDP');

    const ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let msgId = 1;
    const pending = new Map();
    const exceptions = [];
    const consoleErrors = [];

    ws.onmessage = ev => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const { resolve, reject } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        exceptions.push(msg.params?.exceptionDetails?.text || 'Uncaught exception');
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
        const text = (msg.params.args || []).map(a => a.value ?? a.description ?? '').join(' ').trim();
        if (text) consoleErrors.push(text);
      }
    };

    const cdp = (method, params = {}) => new Promise((resolve, reject) => {
      const id = msgId++;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });

    await cdp('Runtime.enable');
    await cdp('Page.enable');
    for (let i = 0; i < 30; i++) {
      const ready = await cdp('Runtime.evaluate', {
        returnByValue: true,
        expression: `typeof createNewDocument === 'function' && typeof window.openKaakithamQrModal === 'function'`
      });
      if (ready?.result?.value) break;
      await new Promise(r => setTimeout(r, 250));
    }

    const checkResult = await cdp('Runtime.evaluate', {
      returnByValue: true,
      expression: `(() => {
        const out = {};
        out.title = document.title;
        out.hasCreateDoc = typeof createNewDocument === 'function';
        out.hasEncrypt = typeof window.kaakithamOpenEncrypt === 'function';
        out.hasQr = typeof window.openKaakithamQrModal === 'function';
        out.hasCamera = typeof window.openKaakithamCameraScan === 'function';
        out.hasWordWs = !!window.KaakithamWordWorkspace;
        out.hasPptWs = !!window.KaakithamPptWorkspace;
        if (out.hasCreateDoc) {
          createNewDocument('word');
          out.wordPages = Array.isArray(pages) ? pages.length : 0;
          createNewDocument('pdf');
          out.pdfPages = Array.isArray(pages) ? pages.length : 0;
          createNewDocument('ppt');
          out.pptPages = Array.isArray(pages) ? pages.length : 0;
        }
        if (out.hasEncrypt) window.kaakithamOpenEncrypt('browse');
        out.encOpen = !!document.getElementById('encModal')?.classList.contains('open');
        document.getElementById('encClose')?.click();
        if (out.hasQr) window.openKaakithamQrModal('gen');
        out.qrOpen = !!document.getElementById('qrScanModal')?.classList.contains('open');
        document.getElementById('ktQrCloseBtn')?.click();
        return out;
      })()`
    });

    const val = checkResult?.result?.value || {};
    assert(val.hasCreateDoc && val.hasEncrypt && val.hasQr && val.hasCamera && val.hasWordWs && val.hasPptWs, 'Missing core global handlers: ' + JSON.stringify(val));
    assert(val.wordPages >= 1 && val.pdfPages >= 1 && val.pptPages >= 1 && val.encOpen && val.qrOpen, 'Modal/Document smoke check failed: ' + JSON.stringify(val));
    assert(exceptions.length === 0, 'Page exceptions detected: ' + exceptions.join('; '));
    assert(consoleErrors.length === 0, 'Console errors detected: ' + consoleErrors.join('; '));

    ws.close();
    console.log('BROWSER_SMOKE_OK', JSON.stringify(val));
  } finally {
    try { proc.kill(); } catch {}
    server.close();
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
}

runStaticChecks();
try {
  await runBrowserSmoke();
} catch (err) {
  if (process.env.CI && String(err && err.message).includes('Failed to connect to headless Edge CDP')) {
    console.warn('BROWSER_SMOKE_SKIPPED_CI:', err.message);
  } else {
    throw err;
  }
}
