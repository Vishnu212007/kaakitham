(() => {
  if (window.KaakithamCore && window.KaakithamCore.__v3) return;

  const STATE_KEY  = 'kaakitham_state_v1';
  const SECRET_KEY = 'kaakitham_ai_secrets_v1';
  const PPT_TABS   = ['Home','Insert','Design','Transitions','Animations','Slide Show','Record','Review','View'];
  const SHAPE_SEL  = '.kt-shape, .ktp-obj, .kth1-obj, .kth2-obj, .ktsf-obj';
  const P15_NS     = 'http://schemas.microsoft.com/office/powerpoint/2015/09/main';
  const MC_NS      = 'http://schemas.openxmlformats.org/markup-compatibility/2006';
  const MAX_UNDO   = 45;

  const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
  const isVis = el => {
    if (!el || !document.body.contains(el)) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };

  const state = {
    workspace: 'ppt',
    activeTab: 'Home',
    drawerOpen: false,
    dockPush: false,
    transitions: {},
    animations: {},
    hiddenSlides: {},
    timings: {},
    undoStacks: new Map()
  };

  try {
    const saved = JSON.parse(localStorage.getItem(STATE_KEY) || '{}');
    if (saved.transitions)  state.transitions  = saved.transitions;
    if (saved.animations)   state.animations   = saved.animations;
    if (saved.hiddenSlides) state.hiddenSlides = saved.hiddenSlides;
    if (saved.timings)      state.timings      = saved.timings;
  } catch {}

  let persistTm = null;
  function persistState() {
    clearTimeout(persistTm);
    persistTm = setTimeout(() => {
      try {
        localStorage.setItem(STATE_KEY, JSON.stringify({
          transitions: state.transitions,
          animations: state.animations,
          hiddenSlides: state.hiddenSlides,
          timings: state.timings
        }));
      } catch {}
    }, 180);
  }

  /* BYOK secrets are session-only: never write API keys to localStorage */
  function loadSecrets() {
    try { return JSON.parse(sessionStorage.getItem(SECRET_KEY) || '{}'); }
    catch { return {}; }
  }
  function saveSecrets(secrets) {
    sessionStorage.setItem(SECRET_KEY, JSON.stringify(secrets || {}));
    try { localStorage.removeItem(SECRET_KEY); } catch {}
  }
  function clearSecrets() {
    sessionStorage.removeItem(SECRET_KEY);
    try { localStorage.removeItem(SECRET_KEY); } catch {}
  }

  function getActiveCard() {
    const act = document.querySelector('.doc-page.active-page, .page-card.active, .slide.active, .page.active');
    if (act && isVis(act)) return act;
    const ed = Array.from(document.querySelectorAll('.page-editable')).find(isVis);
    return ed ? (ed.closest('.doc-page,.page-card,.slide-card,.slide-canvas,.page-wrapper,.page') || ed.parentElement) : null;
  }

  let slideIdSeq = 0;
  function getStableSlideId(card) {
    if (!card) return 'slide_0';
    const cur = card.dataset.ktSlideId;
    const isDup = cur && Array.from(document.querySelectorAll('[data-kt-slide-id]')).some(el => el !== card && el.dataset.ktSlideId === cur);
    if (!cur || isDup) {
      const uid = (typeof crypto !== 'undefined' && crypto.randomUUID)
        ? crypto.randomUUID()
        : (Date.now().toString(36) + '_' + (++slideIdSeq) + '_' + Math.random().toString(36).slice(2, 8));
      card.dataset.ktSlideId = 'slide_' + uid;
    }
    return card.dataset.ktSlideId;
  }
  function getSlideIndex(card = getActiveCard()) {
    const eds = Array.from(document.querySelectorAll('.page-editable'));
    const ed = card ? card.querySelector('.page-editable') : null;
    const i = ed ? eds.indexOf(ed) : -1;
    return i >= 0 ? i : 0;
  }

  /* Frame-synced Undo/Redo Engine (no base64 bloat, no 50ms race) */
  const nodeCache = new Map();
  const cardObservers = new WeakMap();
  let isApplying = false;
  let inPointerDrag = false;

  function captureCardSnapshot(card) {
    if (!card) return null;
    const ed = card.querySelector('.page-editable');
    const shapes = Array.from(card.querySelectorAll(SHAPE_SEL)).map(el => {
      const id = el.dataset.ktId || (el.dataset.ktId = 's_' + Math.random().toString(36).slice(2, 8));
      nodeCache.set(id, el);
      const svg = el.querySelector('svg');
      return {
        id,
        tag: el.tagName.toLowerCase(),
        cls: el.className || '',
        css: el.style.cssText,
        inner: svg ? '' : el.innerHTML,
        svg: svg ? svg.innerHTML : '',
        vb: svg ? (svg.getAttribute('viewBox') || '') : ''
      };
    });
    const edHtml = ed ? ed.innerHTML : '';
    const sig = edHtml.length + ':' + edHtml.slice(0, 120) + ':' + edHtml.slice(-120) + '|' + JSON.stringify(shapes);
    return { edHtml, shapes, sig };
  }

  function pruneNodeCache() {
    if (!nodeCache.size) return;
    const referenced = new Set();
    state.undoStacks.forEach(st => {
      st.list.forEach(snap => snap.shapes.forEach(s => referenced.add(s.id)));
    });
    for (const [id, el] of nodeCache.entries()) {
      if (!referenced.has(id) && (!el || !el.isConnected)) {
        nodeCache.delete(id);
      }
    }
  }

  function pushUndo(card) {
    if (!card || isApplying) return;
    if (!cardObservers.has(card)) wireCard(card);
    const key = getStableSlideId(card);
    if (!state.undoStacks.has(key)) state.undoStacks.set(key, { list: [], idx: -1 });
    const st = state.undoStacks.get(key);
    const snap = captureCardSnapshot(card);
    if (!snap) return;
    if (st.idx >= 0 && st.list[st.idx].sig === snap.sig && st.list[st.idx].edHtml === snap.edHtml) return;
    st.list = st.list.slice(0, st.idx + 1);
    st.list.push(snap);
    if (st.list.length > MAX_UNDO) st.list.shift();
    st.idx = st.list.length - 1;
    pruneNodeCache();
  }

  function applySnapshot(card, snap) {
    if (!card || !snap) return;
    isApplying = true;
    const mo = cardObservers.get(card);
    try {
      if (mo) mo.takeRecords();
      const ed = card.querySelector('.page-editable');
      if (ed && ed.innerHTML !== snap.edHtml) {
        ed.innerHTML = snap.edHtml;
        ed.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const keepIds = new Set(snap.shapes.map(s => s.id));
      Array.from(card.querySelectorAll(SHAPE_SEL)).forEach(el => {
        if (!keepIds.has(el.dataset.ktId)) el.remove();
      });
      snap.shapes.forEach(s => {
        let el = card.querySelector(`[data-kt-id="${s.id}"]`) || nodeCache.get(s.id);
        if (!el) {
          el = document.createElement(s.tag || 'div');
          el.dataset.ktId = s.id;
          if (s.svg) {
            el.innerHTML = `<svg${s.vb ? ` viewBox="${s.vb}"` : ''}>${s.svg}</svg>`;
          } else if (s.inner) {
            el.innerHTML = s.inner;
          }
          nodeCache.set(s.id, el);
        }
        if (el.parentElement !== card) card.appendChild(el);
        el.className = s.cls;
        el.style.cssText = s.css;
        const svg = el.querySelector('svg');
        if (svg) {
          if (s.vb) svg.setAttribute('viewBox', s.vb);
          if (s.svg && svg.innerHTML !== s.svg) svg.innerHTML = s.svg;
        }
      });
    } finally {
      requestAnimationFrame(() => {
        if (mo) mo.takeRecords();
        isApplying = false;
      });
    }
  }

  function undo() {
    const card = getActiveCard();
    const st = state.undoStacks.get(getStableSlideId(card));
    if (!card || !st || st.idx <= 0) return false;
    st.idx -= 1;
    applySnapshot(card, st.list[st.idx]);
    document.dispatchEvent(new CustomEvent('kaakitham:statechange', { detail: { type: 'undo' } }));
    return true;
  }

  function redo() {
    const card = getActiveCard();
    const st = state.undoStacks.get(getStableSlideId(card));
    if (!card || !st || st.idx >= st.list.length - 1) return false;
    st.idx += 1;
    applySnapshot(card, st.list[st.idx]);
    document.dispatchEvent(new CustomEvent('kaakitham:statechange', { detail: { type: 'redo' } }));
    return true;
  }

  /* Scoped, debounced observer (fixes documentElement DOM storm lag) */
  let wireTimer = null;
  let observedCount = 0;

  function wireCard(card) {
    if (!card || cardObservers.has(card)) return;
    let cardTimer = null;
    const mo = new MutationObserver(() => {
      if (isApplying || inPointerDrag) return;
      clearTimeout(cardTimer);
      cardTimer = setTimeout(() => pushUndo(card), 260);
    });
    mo.observe(card, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['style', 'class']
    });
    cardObservers.set(card, mo);
    observedCount++;
    pushUndo(card);
  }

  function wireObservers() {
    document.querySelectorAll('.page-editable').forEach(ed => {
      const card = ed.closest('.doc-page,.page-card,.slide-card,.slide-canvas,.page-wrapper,.page') || ed.parentElement;
      if (card) wireCard(card);
    });
  }

  function scheduleWire() {
    clearTimeout(wireTimer);
    wireTimer = setTimeout(wireObservers, 300);
  }

  /* Single layout-offset owner */
  let layoutTarget = null;
  let layoutRaf = 0;
  function syncWorkspaceLayout(ribbonBottom = 0, ribbonHeight = 0, drawerWidth = 0) {
    cancelAnimationFrame(layoutRaf);
    layoutRaf = requestAnimationFrame(() => {
      if (layoutTarget && document.body.contains(layoutTarget)) layoutTarget.style.marginTop = '';
      layoutTarget = null;
      if (ribbonHeight > 0) {
        layoutTarget = Array.from(document.querySelectorAll('main, section, .workspace, .ppt-workspace, .canvas-wrap')).find(el => {
          if (!isVis(el)) return false;
          const r = el.getBoundingClientRect();
          return r.top >= ribbonBottom - 8 && r.top <= ribbonBottom + 28 && r.height >= 180;
        }) || null;
        if (layoutTarget) layoutTarget.style.marginTop = ribbonHeight + 'px';
      }
      document.body.style.paddingRight = (state.drawerOpen && state.dockPush && window.innerWidth > 900) ? drawerWidth + 'px' : '';
    });
  }

  function setActiveTab(tab) {
    if (!PPT_TABS.includes(tab) || state.activeTab === tab) return;
    state.activeTab = tab;
    document.dispatchEvent(new CustomEvent('kaakitham:tabchange', { detail: { tab, workspace: state.workspace } }));
  }

  /* Schema-valid OOXML Transition & Morph post-processor */
  function buildTransitionXml(cfg) {
    if (!cfg || !cfg.id || cfg.id === 'none') return '';
    const d = Number(cfg.duration) || 1.0;
    const spd = d <= 0.6 ? 'fast' : d >= 1.8 ? 'slow' : 'med';
    const advClick = cfg.onClick === false ? '0' : '1';
    const advTm = (cfg.afterEnabled && Number(cfg.afterSec) > 0) ? ` advTm="${Math.round(Number(cfg.afterSec) * 1000)}"` : '';
    const eff = String(cfg.effect || '').toLowerCase();

    if (cfg.id === 'morph') {
      const opt = eff.includes('char') ? 'byChar' : eff.includes('word') ? 'byWord' : 'byObject';
      return `<mc:AlternateContent xmlns:mc="${MC_NS}"><mc:Choice xmlns:p159="${P15_NS}" Requires="p159"><p:transition spd="${spd}" advClick="${advClick}"${advTm}><p159:morph option="${opt}"/></p:transition></mc:Choice><mc:Fallback><p:transition spd="${spd}" advClick="${advClick}"${advTm}><p:fade/></p:transition></mc:Fallback></mc:AlternateContent>`;
    }
    const map = {
      fade:       eff.includes('black') ? '<p:fade thruBlk="1"/>' : '<p:fade/>',
      dissolve:   '<p:dissolve/>',
      push:       `<p:push dir="${eff.includes('left') ? 'r' : eff.includes('right') ? 'l' : eff.includes('top') ? 'd' : 'u'}"/>`,
      wipe:       `<p:wipe dir="${eff.includes('left') ? 'r' : eff.includes('top') ? 'd' : eff.includes('bottom') ? 'u' : 'l'}"/>`,
      split:      `<p:split orient="${eff.includes('horiz') ? 'horz' : 'vert'}" dir="${eff.includes('in') ? 'in' : 'out'}"/>`,
      cut:        `<p:cut thruBlk="${eff.includes('black') ? '1' : '0'}"/>`,
      randomBars: `<p:randomBar dir="${eff.includes('horiz') ? 'horz' : 'vert'}"/>`,
      shape:      '<p:circle/>',
      uncover:    `<p:pull dir="${eff.includes('left') ? 'r' : eff.includes('top') ? 'd' : eff.includes('bottom') ? 'u' : 'l'}"/>`,
      cover:      `<p:cover dir="${eff.includes('left') ? 'r' : eff.includes('top') ? 'd' : eff.includes('bottom') ? 'u' : 'l'}"/>`,
      zoom:       '<p:zoom dir="in"/>'
    };
    return `<p:transition spd="${spd}" advClick="${advClick}"${advTm}>${map[cfg.id] || '<p:fade/>'}</p:transition>`;
  }

  function injectTransitionXml(slideXml, trXml) {
    if (!trXml || !slideXml) return slideXml;
    const cleaned = slideXml.replace(/<mc:AlternateContent[^>]*>(?:(?!<\/mc:AlternateContent>)[\s\S])*?<p159:morph(?:(?!<\/mc:AlternateContent>)[\s\S])*?<\/mc:AlternateContent>|<p:transition\b[^>]*>[\s\S]*?<\/p:transition>|<p:transition\b[^>]*\/>/g, '');
    if (/<\/p:clrMapOvr>/.test(cleaned)) return cleaned.replace('</p:clrMapOvr>', `</p:clrMapOvr>${trXml}`);
    if (/<p:clrMapOvr\b[^>]*\/>/.test(cleaned)) return cleaned.replace(/<p:clrMapOvr\b[^>]*\/>/, m => `${m}${trXml}`);
    if (/<p:timing[\s>]/.test(cleaned)) return cleaned.replace(/<p:timing([\s>])/, `${trXml}<p:timing$1`);
    return cleaned.replace('</p:sld>', `${trXml}</p:sld>`);
  }

  function collectSlideMorphKeys() {
    return Array.from(document.querySelectorAll('.page-editable')).map(ed => {
      const card = ed.closest('.doc-page,.page-card,.slide-card,.slide-canvas,.page-wrapper,.page') || ed.parentElement;
      if (!card) return [];
      return Array.from(card.querySelectorAll('[data-morph-key]')).map(el => {
        const k = String(el.getAttribute('data-morph-key') || '').trim();
        return k.startsWith('!!') ? k : ('!!' + k);
      }).filter(Boolean);
    });
  }

  function normalizeRelTarget(target) {
    const raw = String(target || '').trim().replace(/\\/g, '/');
    if (!raw) return '';
    const baseParts = raw.startsWith('/') ? [] : ['ppt'];
    for (const seg of raw.replace(/^\/+/, '').split('/')) {
      if (!seg || seg === '.') continue;
      if (seg === '..') baseParts.pop();
      else baseParts.push(seg);
    }
    return baseParts.join('/');
  }

  async function resolveOrderedSlidePaths(zip) {
    const presFile = zip.file('ppt/presentation.xml');
    const relsFile = zip.file('ppt/_rels/presentation.xml.rels');
    if (!presFile || !relsFile) {
      throw new Error('Invalid PPTX package: missing ppt/presentation.xml or ppt/_rels/presentation.xml.rels');
    }

    const presXml = await presFile.async('string');
    const relsXml = await relsFile.async('string');
    const relMap = new Map();
    const ordered = [];
    const REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
    const P_NS = 'http://schemas.openxmlformats.org/presentationml/2006/main';
    const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

    if (typeof DOMParser !== 'function') {
      throw new Error('DOMParser is required for namespace-aware PPTX slide order resolution');
    }

    const dp = new DOMParser();
    const relsDoc = dp.parseFromString(relsXml, 'application/xml');
    const presDoc = dp.parseFromString(presXml, 'application/xml');
    const hasErr = (d) => !d || d.getElementsByTagName('parsererror').length > 0;
    if (hasErr(relsDoc) || hasErr(presDoc)) {
      throw new Error('Malformed XML in ppt/presentation.xml or ppt/_rels/presentation.xml.rels');
    }

    const relEls = relsDoc.getElementsByTagNameNS(REL_NS, 'Relationship');
    const relList = relEls.length ? relEls : relsDoc.getElementsByTagName('Relationship');
    for (const el of Array.from(relList)) {
      const mode = String(el.getAttribute('TargetMode') || '').trim();
      if (/^external$/i.test(mode)) continue; // Ignore external relationships
      const id = el.getAttribute('Id');
      const target = el.getAttribute('Target');
      const type = String(el.getAttribute('Type') || '').trim();
      if (id && target && (!type || /\/slide$/i.test(type))) {
        const resolved = normalizeRelTarget(target);
        if (resolved) relMap.set(id, resolved);
      }
    }

    const sldEls = presDoc.getElementsByTagNameNS(P_NS, 'sldId');
    const sldList = sldEls.length ? sldEls : presDoc.getElementsByTagName('p:sldId');
    if (!sldList.length) {
      throw new Error('Invalid PPTX presentation.xml: no <p:sldId> entries found');
    }

    for (const el of Array.from(sldList)) {
      const rid = el.getAttributeNS(R_NS, 'id') || el.getAttribute('r:id');
      if (!rid) throw new Error('Invalid PPTX presentation.xml: <p:sldId> missing r:id');
      const path = relMap.get(rid);
      if (!path) throw new Error(`Invalid PPTX relationship: slide r:id="${rid}" not found or external/non-slide`);
      if (!zip.file(path)) throw new Error(`Invalid PPTX package: missing slide file "${path}" for r:id="${rid}"`);
      ordered.push(path);
    }
    return ordered;
  }

  function escXmlAttr(s) {
    return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  async function finalizePptxBlob(blob) {
    if (!window.JSZip || !(blob instanceof Blob)) return blob;
    const zip = await window.JSZip.loadAsync(blob);
    const slides = await resolveOrderedSlidePaths(zip);
    const morphKeys = collectSlideMorphKeys();

    for (let i = 0; i < slides.length; i++) {
      let xml = await zip.file(slides[i]).async('string');
      const trXml = buildTransitionXml(state.transitions[i]);
      if (trXml) xml = injectTransitionXml(xml, trXml);
      if (morphKeys[i] && morphKeys[i].length) {
        let k = 0;
        xml = xml.replace(/<(?:[a-zA-Z_][\w-]*:)?cNvPr\b[^>]*?>/g, (tag) => {
          if (/\bid="1"/.test(tag) || !/\bname="[^"]*"/.test(tag) || k >= morphKeys[i].length) return tag;
          const safeKey = escXmlAttr(morphKeys[i][k++]);
          return tag.replace(/\bname="[^"]*"/, `name="${safeKey}"`);
        });
      }
      zip.file(slides[i], xml);
    }

    const presPath = 'ppt/presentation.xml';
    if (zip.file(presPath) && Object.keys(state.hiddenSlides || {}).length) {
      let presXml = await zip.file(presPath).async('string');
      let pos = 0;
      presXml = presXml.replace(/(<(?:[a-zA-Z_][\w-]*:)?sldId\b)([^>]*?)(\/?>)/g, (m, h, attrs, tail) => {
        const clean = attrs.replace(/\s+show="[^"]*"/g, '');
        return state.hiddenSlides[pos++] ? `${h}${clean} show="0"${tail}` : `${h}${clean}${tail}`;
      });
      zip.file(presPath, presXml);
    }
    return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
  }

  /* Global event listeners (lightweight) */
  document.addEventListener('pointerdown', e => {
    if (e.target.closest && e.target.closest(SHAPE_SEL)) inPointerDrag = true;
  }, true);
  window.addEventListener('pointerup', () => {
    if (!inPointerDrag) return;
    inPointerDrag = false;
    const c = getActiveCard();
    if (c) pushUndo(c);
  }, true);

  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('button,[role="tab"]');
    if (!b) return;
    const t = norm(b.textContent);
    if (PPT_TABS.includes(t)) setActiveTab(t); else if (/^(PPT|Word|PDF|PPT Workspace|Word Workspace)$/i.test(t)) { state.workspace = /word/i.test(t) ? 'word' : 'ppt'; document.dispatchEvent(new CustomEvent('kaakitham:tabchange', { detail: { tab: state.activeTab, workspace: state.workspace } })); }
    if (/new slide|\+ add|duplicate/i.test(t)) scheduleWire();
  }, true);

  document.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const ae = document.activeElement;
    if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT')) return;
    if (ae && ae.closest && ae.closest('#kkt-ppt-root, #kkt-ws-root')) return;
    if (document.getElementById('kkt-ppt-root') || document.getElementById('kkt-ws-root')) return;
    const card = getActiveCard();
    if (!card) return;
    const isSlide = card.classList.contains('ppt-slide') || card.classList.contains('slide') || card.classList.contains('slide-card');
    if (!isSlide && !card.querySelector(SHAPE_SEL)) return;
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey && undo()) { e.preventDefault(); e.stopPropagation(); }
    else if ((k === 'y' || (k === 'z' && e.shiftKey)) && redo()) { e.preventDefault(); e.stopPropagation(); }
  }, true);

  /* Built-in Runtime Self-Test Suite: run window.__ktRunTests() in DevTools Console */
  window.__ktRunTests = () => {
    const results = [];
    const assert = (name, cond, detail = '') => results.push({ test: name, pass: !!cond, detail });

    const card = getActiveCard();
    assert('Active slide/page detected', !!card);
    assert('JSZip loaded for OOXML export', !!window.JSZip);

    // Test OOXML Morph ordering (must sit after </p:clrMapOvr>)
    const sampleXml = '<p:sld><p:cSld/><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>';
    const morphOut = injectTransitionXml(sampleXml, buildTransitionXml({ id: 'morph', effect: 'Objects', duration: 1.2 }));
    assert('OOXML Morph valid & placed after clrMapOvr', morphOut.includes('</p:clrMapOvr><mc:AlternateContent') && morphOut.includes('p159:morph option="byObject"'));

    // Test secret isolation (sessionStorage only by default)
    saveSecrets({ testKey: 'abc' });
    assert('Secrets stay out of localStorage', !localStorage.getItem(SECRET_KEY) && loadSecrets().testKey === 'abc');
    clearSecrets();

    // Test Undo/Redo on temporary shape without leaving junk behind (plus nodeCache preservation)
    if (card) {
      // Stable slide ID & clone deduplication (run before undo() sets rAF isApplying flag)
      const origSlideId = getStableSlideId(card);
      const clone = card.cloneNode(true);
      clone.style.display = 'none';
      const cloneSlideId = getStableSlideId(clone);
      assert('Stable slide IDs unique on duplicate', !!(origSlideId && cloneSlideId && origSlideId !== cloneSlideId));

      // Undo/Redo history isolated by stable ID after reordering & deletion
      const parent = card.parentElement;
      if (parent) {
        const marker = document.createElement('div');
        marker.style.display = 'none';
        parent.insertBefore(marker, card);
        const idAfterReorder = getStableSlideId(card);
        parent.appendChild(clone);
        const cloneKey = getStableSlideId(clone);
        pushUndo(clone);
        const hasCloneHistory = state.undoStacks.has(cloneKey);
        clone.remove();
        assert('Undo/Redo keys survive reorder & duplicate/delete', idAfterReorder === origSlideId && hasCloneHistory,
          `idMatch=${idAfterReorder === origSlideId} hasCloneHistory=${hasCloneHistory}`);
        state.undoStacks.delete(cloneKey);
        marker.remove();
      }

      pushUndo(card);
      const tmp = document.createElement('div');
      tmp.className = 'kt-shape';
      tmp.style.cssText = 'position:absolute;left:10px;top:10px;width:20px;height:20px;';
      card.appendChild(tmp);
      pushUndo(card);
      const tmpId = tmp.dataset.ktId;
      const okUndo = undo();
      const removedAfterUndo = !document.body.contains(tmp) && (!tmpId || !card.querySelector(`[data-kt-id="${tmpId}"]`));
      const okRedo = redo();
      const sameNode = document.body.contains(tmp);
      const restoredAfterRedo = !!(tmpId && card.querySelector(`[data-kt-id="${tmpId}"]`)) && sameNode;
      const okClean = undo(); // clean up
      assert('Shape Undo/Redo round-trip (nodeCache preserved)', okUndo && removedAfterUndo && okRedo && restoredAfterRedo && okClean,
        `undo=${okUndo} removed=${removedAfterUndo} redo=${okRedo} restored=${restoredAfterRedo} sameNode=${sameNode}`);
    }

    const trPlaced = injectTransitionXml('<p:sld><p:cSld/><p:clrMapOvr/><p:timing/></p:sld>', '<p:transition><p:fade/></p:transition>');
    assert('injectTransitionXml inserts before <p:timing> after self-closing <p:clrMapOvr/>',
      trPlaced.indexOf('<p:transition>') > trPlaced.indexOf('<p:clrMapOvr/>') && trPlaced.indexOf('<p:transition>') < trPlaced.indexOf('<p:timing/>'),
      trPlaced);

    // Test hooks & media registry
    const hookVal = (() => {
      const off = hooks.register('__ktTestFilter', v => v + 1, 5);
      const out = hooks.apply('__ktTestFilter', 10);
      off();
      return out;
    })();
    assert('KaakithamCore.hooks filter & unregister', hookVal === 11 && hooks.list('__ktTestFilter') === 0);

    const testBlobUrl = media.createUrl(new Blob(['kt'], { type: 'text/plain' }), '__ktTestScope');
    const hadScope = media.stats().byScope.__ktTestScope === 1;
    const revokedCount = media.revokeScope('__ktTestScope');
    assert('KaakithamCore.media scope create/revoke', !!testBlobUrl && hadScope && revokedCount === 1 && !media.stats().byScope.__ktTestScope);

    assert('Scoped observers active (no docElement storm)', observedCount >= (card ? 1 : 0), `observers=${observedCount}`);
    console.table(results);
    return results;
  };

  /* Async OOXML self-tests: run await window.__ktRunAsyncTests() in DevTools Console */
  window.__ktRunAsyncTests = async () => {
    const results = [];
    const assert = (name, cond, detail = '') => results.push({ test: name, pass: !!cond, detail });
    if (!window.JSZip) {
      assert('JSZip loaded for async OOXML tests', false);
      console.table(results);
      return results;
    }

    // 1. C-A-B slide ordering with ../ relative, ./ relative, /ppt/ absolute, custom prefixes, and ignored External rel
    const z1 = new window.JSZip();
    z1.file('ppt/presentation.xml',
      '<?xml version="1.0" encoding="UTF-8"?>' +
      '<pr:presentation xmlns:pr="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:rel="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<pr:sldIdLst><pr:sldId id="256" rel:id="rIdC"/><pr:sldId id="257" rel:id="rIdA"/><pr:sldId id="258" rel:id="rIdB"/></pr:sldIdLst></pr:presentation>'
    );
    z1.file('ppt/_rels/presentation.xml.rels',
      '<?xml version="1.0" encoding="UTF-8"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rIdExt" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://example.com" TargetMode="External"/>' +
      '<Relationship Target="../ppt/slides/slide3.xml" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Id="rIdC"/>' +
      '<Relationship Id="rIdA" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="/ppt/slides/slide1.xml"/>' +
      '<Relationship Id="rIdB" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="./slides/slide2.xml"/>' +
      '</Relationships>'
    );
    z1.file('ppt/slides/slide1.xml', '<p:sld><p:cSld/><p:clrMapOvr/></p:sld>');
    z1.file('ppt/slides/slide2.xml', '<p:sld><p:cSld/><p:clrMapOvr/></p:sld>');
    z1.file('ppt/slides/slide3.xml', '<p:sld><p:cSld/><p:clrMapOvr/></p:sld>');
    const order = await resolveOrderedSlidePaths(z1);
    assert('PPTX C-A-B order & rel path normalization',
      order.join(',') === 'ppt/slides/slide3.xml,ppt/slides/slide1.xml,ppt/slides/slide2.xml',
      order.join(' -> '));

    // 2. Missing/invalid relationship must throw explicitly (not silently sort by filename)
    const z2 = new window.JSZip();
    z2.file('ppt/presentation.xml',
      '<?xml version="1.0" encoding="UTF-8"?>' +
      '<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<p:sldIdLst><p:sldId id="256" r:id="rIdMissing"/></p:sldIdLst></p:presentation>'
    );
    z2.file('ppt/_rels/presentation.xml.rels',
      '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>'
    );
    let threwMissing = false;
    try { await resolveOrderedSlidePaths(z2); } catch { threwMissing = true; }
    assert('Missing PPTX relationship throws explicitly', threwMissing);

    // 3. Importers must reject missing slide relationships explicitly (no filename-sorting fallback)
    if (window.KaakithamPptxFix && typeof window.KaakithamPptxFix.importPptxFixed === 'function') {
      const z2Buf = await z2.generateAsync({ type: 'arraybuffer' });
      let importerThrew = false;
      try {
        const tmp = document.createElement('div');
        await window.KaakithamPptxFix.importPptxFixed(z2Buf, tmp);
      } catch {
        importerThrew = true;
      }
      assert('PPTX importer rejects missing slide relationship explicitly', importerThrew);
    }

    console.table(results);
    return results;
  };

  window.__ktCoreAudit = () => {
    const card = getActiveCard();
    const st = state.undoStacks.get(getStableSlideId(card));
    return {
      version: 3,
      hasJSZip: !!window.JSZip,
      activeCard: !!card,
      observedCards: observedCount,
      shapesCount: card ? card.querySelectorAll(SHAPE_SEL).length : 0,
      undoDepth: st ? st.idx : 0,
      redoDepth: st ? (st.list.length - 1 - st.idx) : 0,
      activeTab: state.activeTab
    };
  };

  /* Central Hook/Command Bus, Workspace Bridge & Media Lifecycle Registry */
  const hookRegistry = new Map();
  const hooks = {
    register(name, fn, priority = 10) {
      if (!name || typeof fn !== 'function') return () => {};
      const key = String(name);
      if (!hookRegistry.has(key)) hookRegistry.set(key, []);
      const list = hookRegistry.get(key);
      if (!list.some(entry => entry.fn === fn)) {
        list.push({ fn, priority: Number(priority) || 10 });
        list.sort((a, b) => a.priority - b.priority);
      }
      return () => hooks.unregister(key, fn);
    },
    unregister(name, fn) {
      const list = hookRegistry.get(String(name));
      if (!list) return false;
      const before = list.length;
      const next = list.filter(entry => entry.fn !== fn);
      if (next.length) hookRegistry.set(String(name), next);
      else hookRegistry.delete(String(name));
      return next.length !== before;
    },
    run(name, ...args) {
      const list = (hookRegistry.get(String(name)) || []).slice();
      const results = [];
      for (const entry of list) {
        try { results.push(entry.fn(...args)); }
        catch (err) { console.warn(`[KaakithamCore.hooks] "${name}" listener error:`, err); }
      }
      return results;
    },
    apply(name, initialValue, ...args) {
      const list = (hookRegistry.get(String(name)) || []).slice();
      let acc = initialValue;
      for (const entry of list) {
        try {
          const next = entry.fn(acc, ...args);
          if (next !== undefined) acc = next;
        } catch (err) {
          console.warn(`[KaakithamCore.hooks] "${name}" filter error:`, err);
        }
      }
      return acc;
    },
    list(name) {
      if (name !== undefined) return (hookRegistry.get(String(name)) || []).length;
      const out = {};
      hookRegistry.forEach((v, k) => { out[k] = v.length; });
      return out;
    }
  };

  const workspaceBridges = new Map();
  const commandRegistry = new Map();
  const bridges = {
    registerWorkspace(id, api) {
      if (!id || !api || typeof api !== 'object') return false;
      workspaceBridges.set(String(id), api);
      hooks.run('workspace:registered', { id: String(id), api });
      return true;
    },
    unregisterWorkspace(id) {
      return workspaceBridges.delete(String(id));
    },
    listWorkspaces() {
      return Array.from(workspaceBridges.keys());
    },
    getActiveWorkspace() {
      for (const [id, api] of workspaceBridges.entries()) {
        try {
          if (typeof api.isActive === 'function' && api.isActive()) {
            return { id, api };
          }
        } catch (_) {}
      }
      return null;
    },
    async exportActive(format = 'pdf') {
      const active = bridges.getActiveWorkspace();
      if (!active) return { handled: false };
      const fmt = String(format || 'pdf').toLowerCase();
      const { id, api } = active;
      try {
        if (fmt === 'pdf' || fmt === 'print') {
          if (typeof api.printExact === 'function') { await api.printExact(); return { handled: true, id, format: fmt }; }
          if (typeof api.exportPdf === 'function') { await api.exportPdf(); return { handled: true, id, format: fmt }; }
        } else if (fmt === 'docx' && typeof api.saveDocx === 'function') {
          await api.saveDocx(); return { handled: true, id, format: fmt };
        } else if (fmt === 'pptx' && typeof api.savePptx === 'function') {
          await api.savePptx(); return { handled: true, id, format: fmt };
        } else if (typeof api.exportAs === 'function') {
          const ok = await api.exportAs(fmt);
          return { handled: !!ok, id, format: fmt };
        }
      } catch (err) {
        console.warn(`[KaakithamCore.bridges] exportActive(${fmt}) failed for "${id}":`, err);
        return { handled: false, id, format: fmt, error: err };
      }
      return { handled: false, id, format: fmt };
    },
    registerCommand(id, spec) {
      if (!id || !spec || typeof spec.run !== 'function') return false;
      commandRegistry.set(String(id), { id: String(id), label: String(spec.label || id), kbd: String(spec.kbd || ''), run: spec.run });
      return true;
    },
    runCommand(id, ...args) {
      const cmd = commandRegistry.get(String(id));
      if (!cmd) return false;
      return cmd.run(...args);
    },
    getCommands() {
      return Array.from(commandRegistry.values());
    }
  };

  const urlRegistry = new Map();
  const idbMemFallback = new Map();
  const MEDIA_DB_NAME = 'kaakitham_media_v1';
  const MEDIA_STORE_NAME = 'blobs';
  let mediaDbPromise = null;

  function openMediaDb() {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    if (mediaDbPromise) return mediaDbPromise;
    mediaDbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(MEDIA_DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(MEDIA_STORE_NAME)) {
            db.createObjectStore(MEDIA_STORE_NAME, { keyPath: 'key' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => { mediaDbPromise = null; resolve(null); };
      } catch (_) {
        mediaDbPromise = null;
        resolve(null);
      }
    });
    return mediaDbPromise;
  }

  const media = {
    createUrl(blob, scope = 'default') {
      if (!blob || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return '';
      const url = URL.createObjectURL(blob);
      urlRegistry.set(url, { scope: String(scope || 'default'), createdAt: Date.now() });
      return url;
    },
    registerUrl(url, scope = 'default') {
      const u = String(url || '');
      if (!u.startsWith('blob:')) return false;
      urlRegistry.set(u, { scope: String(scope || 'default'), createdAt: Date.now() });
      return true;
    },
    revokeUrl(url) {
      const u = String(url || '');
      if (!u) return false;
      const existed = urlRegistry.delete(u);
      if (u.startsWith('blob:') && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        try { URL.revokeObjectURL(u); } catch (_) {}
      }
      return existed;
    },
    revokeScope(scope) {
      const target = String(scope || 'default');
      let count = 0;
      for (const [url, meta] of Array.from(urlRegistry.entries())) {
        if (meta.scope === target) {
          media.revokeUrl(url);
          count++;
        }
      }
      return count;
    },
    revokeAll() {
      let count = 0;
      for (const url of Array.from(urlRegistry.keys())) {
        media.revokeUrl(url);
        count++;
      }
      return count;
    },
    stats() {
      const byScope = {};
      urlRegistry.forEach((meta) => {
        byScope[meta.scope] = (byScope[meta.scope] || 0) + 1;
      });
      return { total: urlRegistry.size, byScope };
    },
    idb: {
      async put(key, blob, meta = {}) {
        const k = String(key || '').trim();
        if (!k || !blob) return false;
        const record = { key: k, blob, meta: meta || {}, updatedAt: Date.now() };
        const db = await openMediaDb();
        if (!db) {
          idbMemFallback.set(k, record);
          return true;
        }
        return new Promise((resolve) => {
          try {
            const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite');
            tx.objectStore(MEDIA_STORE_NAME).put(record);
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => resolve(false);
          } catch (_) {
            resolve(false);
          }
        });
      },
      async get(key) {
        const k = String(key || '').trim();
        if (!k) return null;
        const db = await openMediaDb();
        if (!db) return idbMemFallback.get(k) || null;
        return new Promise((resolve) => {
          try {
            const tx = db.transaction(MEDIA_STORE_NAME, 'readonly');
            const req = tx.objectStore(MEDIA_STORE_NAME).get(k);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => resolve(null);
          } catch (_) {
            resolve(null);
          }
        });
      },
      async del(key) {
        const k = String(key || '').trim();
        if (!k) return false;
        const db = await openMediaDb();
        if (!db) return idbMemFallback.delete(k);
        return new Promise((resolve) => {
          try {
            const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite');
            tx.objectStore(MEDIA_STORE_NAME).delete(k);
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => resolve(false);
          } catch (_) {
            resolve(false);
          }
        });
      },
      async clear() {
        const db = await openMediaDb();
        if (!db) { idbMemFallback.clear(); return true; }
        return new Promise((resolve) => {
          try {
            const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite');
            tx.objectStore(MEDIA_STORE_NAME).clear();
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => resolve(false);
          } catch (_) {
            resolve(false);
          }
        });
      },
      async keys() {
        const db = await openMediaDb();
        if (!db) return Array.from(idbMemFallback.keys());
        return new Promise((resolve) => {
          try {
            const tx = db.transaction(MEDIA_STORE_NAME, 'readonly');
            const req = tx.objectStore(MEDIA_STORE_NAME).getAllKeys();
            req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
            req.onerror = () => resolve([]);
          } catch (_) {
            resolve([]);
          }
        });
      }
    }
  };

  window.addEventListener('pagehide', () => {
    try { media.revokeAll(); } catch (_) {}
  });

  window.KaakithamCore = {
    __v3: true, state, persistState, loadSecrets, saveSecrets, clearSecrets,
    getActiveCard, getSlideIndex, pushUndo, undo, redo, setActiveTab, syncWorkspaceLayout,
    hooks, bridges, media
  };
  window.KaakithamExport = { finalizePptxBlob, resolveOrderedSlidePaths, normalizeRelTarget, buildTransitionXml, injectTransitionXml };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wireObservers);
  else wireObservers();
})();