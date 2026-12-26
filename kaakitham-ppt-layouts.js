/*!
 * Kaakitham MS PowerPoint Slide Layouts, Movable Placeholders & 8-Icon Quick-Insert Studio (Phase A)
 * Matches MS PowerPoint's exact "New Slide" 9-Layout Office Theme dropdown:
 *   1. Title Slide          2. Title and Content    3. Section Header
 *   4. Two Content          5. Comparison           6. Title Only
 *   7. Blank                8. Content with Caption 9. Picture with Caption
 *   + Duplicate Selected Slides, Slides from Outline..., Reuse Slides...
 *
 * Features:
 *   - Hooks Kaakitham's native "+ Add" / "New Slide" so left SLIDES thumbnails always stay 100% synced.
 *   - Every placeholder box is movable, 8-handle resizable, and rotatable (MS PowerPoint parity).
 *   - Empty Content placeholders include the exact 8-icon MS PPT Quick-Insert cluster:
 *     Table, Chart, SmartArt, 3D Models, Pictures, Stock Images, Video, Icons.
 *   - Hides PDF-only right-sidebar cards cleanly when in PPT mode (replaces duplicate ribbon).
 */
(function (global) {
  'use strict';

  if (global.__kaakithamPptLayoutsLoaded) return;
  global.__kaakithamPptLayoutsLoaded = true;

  let dropdownEl = null;
  let activePlaceholder = null;
  let dockTimer = null;

  // =========================================================================
  // 1. STYLES (MS POWERPOINT OFFICE THEME GALLERY + PLACEHOLDERS + HANDLES)
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('kk-ppt-layouts-styles')) return;
    const style = document.createElement('style');
    style.id = 'kk-ppt-layouts-styles';
    style.textContent = `
      /* Compact Layout Picker Button docked beside "+ Add" & Ribbon New Slide */
      .kk-lyt-trigger {
        display: inline-flex; align-items: center; gap: 4px;
        padding: 4px 8px; border-radius: 6px; border: 1px solid #fdba74;
        background: #fff7ed; color: #9a3412; font-size: 11px; font-weight: 700;
        cursor: pointer; transition: all .12s; white-space: nowrap;
      }
      .kk-lyt-trigger:hover { background: #ea580c; color: #ffffff; border-color: #ea580c; }

      /* MS PowerPoint Office Theme 9-Layout Dropdown */
      #kk-lyt-dropdown {
        position: fixed; z-index: 999992; width: 328px; max-width: 94vw;
        background: #ffffff; border: 1px solid #cbd5e1; border-radius: 8px;
        box-shadow: 0 18px 46px rgba(15,23,42,0.24);
        padding: 10px 12px 8px; display: none; flex-direction: column;
        font-family: "Segoe UI", system-ui, -apple-system, sans-serif; color: #1e293b;
        user-select: none;
      }
      #kk-lyt-dropdown.open { display: flex; }
      .kk-lyt-hd {
        display: flex; align-items: center; justify-content: space-between;
        font-size: 12px; font-weight: 700; color: #0f172a; margin-bottom: 8px;
      }
      .kk-lyt-mode-pills { display: flex; gap: 4px; }
      .kk-lyt-mode-pill {
        border: 1px solid #cbd5e1; background: #f8fafc; color: #475569;
        border-radius: 5px; padding: 2px 7px; font-size: 10px; font-weight: 700; cursor: pointer;
      }
      .kk-lyt-mode-pill.active { background: #b7472a; border-color: #b7472a; color: #fff; }

      .kk-lyt-grid {
        display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px;
        margin-bottom: 8px;
      }
      .kk-lyt-card {
        border: 1px solid #e2e8f0; border-radius: 5px; background: #ffffff;
        padding: 5px 4px 6px; cursor: pointer; text-align: center;
        display: flex; flex-direction: column; align-items: center; gap: 4px;
        transition: border-color .12s, background .12s, box-shadow .12s;
      }
      .kk-lyt-card:hover {
        border-color: #b7472a; background: #fff7ed;
        box-shadow: 0 2px 8px rgba(183,71,42,0.16);
      }
      .kk-lyt-thumb {
        width: 86px; height: 50px; background: #ffffff; border: 1px solid #cbd5e1;
        border-radius: 2px; overflow: hidden; display: block;
      }
      .kk-lyt-name {
        font-size: 10.5px; font-weight: 600; color: #1e293b; line-height: 1.2;
      }

      .kk-lyt-sep { height: 1px; background: #e2e8f0; margin: 4px 0 6px; }
      .kk-lyt-action {
        display: flex; align-items: center; gap: 9px; width: 100%;
        border: none; background: transparent; color: #1e293b;
        padding: 6px 8px; border-radius: 5px; font-size: 12px; font-weight: 500;
        cursor: pointer; text-align: left;
      }
      .kk-lyt-action:hover { background: #f1f5f9; color: #b7472a; }

      /* Movable / 8-Handle Resizable / Rotatable MS PPT Placeholder Box */
      .kk-ph-box {
        position: absolute; box-sizing: border-box;
        border: 1.5px dashed rgba(148,163,184,0.65);
        border-radius: 3px; padding: 10px 14px;
        transition: border-color .12s;
        display: flex; flex-direction: column;
      }
      .kk-ph-box:hover { border-color: #94a3b8; }
      .kk-ph-box.selected {
        border: 1.5px solid #94a3b8;
        box-shadow: 0 0 0 1px rgba(183,71,42,0.18);
      }
      .kk-ph-box.has-content { border-color: transparent; }
      .kk-ph-box.has-content:hover, .kk-ph-box.has-content.selected {
        border-color: rgba(148,163,184,0.75);
      }

      /* Top drag rim & rotation handle (MS PowerPoint style) */
      .kk-ph-dragbar {
        position: absolute; top: -8px; left: 10px; right: 10px; height: 14px;
        cursor: move; z-index: 4;
      }
      .kk-ph-rot {
        position: absolute; top: -28px; left: 50%; transform: translateX(-50%);
        width: 18px; height: 18px; border-radius: 50%;
        background: #ffffff; border: 1.5px solid #64748b; color: #334155;
        font-size: 11px; line-height: 15px; text-align: center; cursor: grab;
        display: none; z-index: 6; box-shadow: 0 1px 4px rgba(0,0,0,0.18);
      }
      .kk-ph-box.selected .kk-ph-rot { display: block; }
      .kk-ph-rot::after {
        content: ""; position: absolute; left: 50%; top: 100%; width: 1.5px; height: 10px;
        background: #94a3b8; transform: translateX(-50%);
      }

      /* 8 White Circular Resize Handles */
      .kk-ph-h {
        position: absolute; width: 9px; height: 9px; border-radius: 50%;
        background: #ffffff; border: 1.5px solid #64748b;
        box-shadow: 0 1px 3px rgba(0,0,0,0.2); display: none; z-index: 6;
      }
      .kk-ph-box.selected .kk-ph-h { display: block; }
      .kk-ph-h[data-dir="nw"] { left: -5px; top: -5px; cursor: nwse-resize; }
      .kk-ph-h[data-dir="n"]  { left: 50%; top: -5px; transform: translateX(-50%); cursor: ns-resize; }
      .kk-ph-h[data-dir="ne"] { right: -5px; top: -5px; cursor: nesw-resize; }
      .kk-ph-h[data-dir="e"]  { right: -5px; top: 50%; transform: translateY(-50%); cursor: ew-resize; }
      .kk-ph-h[data-dir="se"] { right: -5px; bottom: -5px; cursor: nwse-resize; }
      .kk-ph-h[data-dir="s"]  { left: 50%; bottom: -5px; transform: translateX(-50%); cursor: ns-resize; }
      .kk-ph-h[data-dir="sw"] { left: -5px; bottom: -5px; cursor: nesw-resize; }
      .kk-ph-h[data-dir="w"]  { left: -5px; top: 50%; transform: translateY(-50%); cursor: ew-resize; }

      .kk-ph-edit {
        width: 100%; outline: none; background: transparent;
        font-family: "Calibri", "Segoe UI", system-ui, sans-serif;
        color: #1e293b; flex: 0 0 auto; z-index: 2;
      }
      .kk-ph-edit:empty::before {
        content: attr(data-placeholder); color: #64748b; pointer-events: none;
      }

      /* 8-Icon MS PowerPoint Center Quick-Insert Cluster */
      .kk-ph-icons {
        margin: auto; display: grid; grid-template-columns: repeat(4, 30px);
        gap: 6px; padding: 6px; z-index: 3;
      }
      .kk-ph-box.has-content .kk-ph-icons { display: none; }
      .kk-ph-icobtn {
        width: 30px; height: 28px; border-radius: 5px;
        border: 1px solid transparent; background: rgba(248,250,252,0.85);
        color: #64748b; font-size: 14px; cursor: pointer;
        display: flex; align-items: center; justify-content: center;
        transition: all .12s;
      }
      .kk-ph-icobtn:hover {
        background: #fff7ed; border-color: #fb923c; color: #c2410c; transform: scale(1.08);
      }

      .kk-ph-media-slot {
        position: absolute; inset: 4px; overflow: hidden; border-radius: 4px;
        display: flex; align-items: center; justify-content: center; z-index: 2;
      }
      .kk-ph-media-slot img, .kk-ph-media-slot video {
        width: 100%; height: 100%; object-fit: cover; border-radius: 4px;
      }

      /* Quick Icon Picker Popover */
      #kk-ph-iconpick {
        position: fixed; z-index: 999996; background: #fff; border: 1px solid #cbd5e1;
        border-radius: 10px; padding: 10px; box-shadow: 0 14px 36px rgba(15,23,42,0.25);
        display: grid; grid-template-columns: repeat(6, 34px); gap: 6px;
      }
      #kk-ph-iconpick button {
        width: 34px; height: 34px; border-radius: 6px; border: 1px solid #e2e8f0;
        background: #f8fafc; font-size: 18px; cursor: pointer;
      }
      #kk-ph-iconpick button:hover { background: #fff7ed; border-color: #ea580c; }

      body.kk-ph-noselect, body.kk-ph-noselect * { user-select: none !important; }
    `;
    document.head.appendChild(style);
  }

  function toast(msg) {
    let el = document.getElementById('kk-pm-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'kk-pm-toast';
      el.style.cssText = 'position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:999999;background:#0f172a;color:#fff;padding:9px 16px;border-radius:10px;font-size:12.5px;font-weight:700;box-shadow:0 10px 28px rgba(15,23,42,0.35);transition:opacity .2s;';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.opacity = '1';
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.style.opacity = '0'; }, 2400);
  }

  // =========================================================================
  // 2. EXACT 9 MS POWERPOINT OFFICE THEME LAYOUTS (WITH WIREFRAME SVG THUMBS)
  // =========================================================================
  const LAYOUTS = [
    {
      id: 'title',
      name: 'Title Slide',
      thumbSvg: '<svg viewBox="0 0 86 50"><rect x="10" y="12" width="66" height="14" fill="none" stroke="#94a3b8" stroke-dasharray="2,1"/><line x1="20" y1="19" x2="66" y2="19" stroke="#475569" stroke-width="2"/><rect x="16" y="29" width="54" height="9" fill="none" stroke="#cbd5e1" stroke-dasharray="2,1"/><line x1="28" y1="33.5" x2="58" y2="33.5" stroke="#94a3b8" stroke-width="1.2"/></svg>',
      boxes: [
        { role: 'title', x: 8, y: 24, w: 84, h: 26, placeholder: 'Click to add title', align: 'center', size: 42, weight: 700 },
        { role: 'subtitle', x: 14, y: 54, w: 72, h: 18, placeholder: 'Click to add subtitle', align: 'center', size: 22, weight: 400 }
      ]
    },
    {
      id: 'title_content',
      name: 'Title and Content',
      thumbSvg: '<svg viewBox="0 0 86 50"><rect x="6" y="5" width="74" height="10" fill="none" stroke="#94a3b8" stroke-dasharray="2,1"/><rect x="6" y="18" width="74" height="27" fill="none" stroke="#94a3b8" stroke-dasharray="2,1"/><rect x="33" y="27" width="20" height="10" rx="1" fill="#e0f2fe" stroke="#38bdf8" stroke-width="0.6"/></svg>',
      boxes: [
        { role: 'title', x: 6, y: 6, w: 88, h: 16, placeholder: 'Click to add title', align: 'left', size: 34, weight: 700 },
        { role: 'content', x: 6, y: 25, w: 88, h: 66, placeholder: '• Click to add text', align: 'left', size: 20, weight: 400, icons: true }
      ]
    },
    {
      id: 'section',
      name: 'Section Header',
      thumbSvg: '<svg viewBox="0 0 86 50"><rect x="8" y="20" width="70" height="12" fill="none" stroke="#94a3b8" stroke-dasharray="2,1"/><line x1="8" y1="33" x2="78" y2="33" stroke="#cbd5e1" stroke-width="1"/><rect x="8" y="35" width="70" height="9" fill="none" stroke="#cbd5e1" stroke-dasharray="2,1"/></svg>',
      boxes: [
        { role: 'title', x: 8, y: 38, w: 84, h: 20, placeholder: 'Click to add title', align: 'left', size: 40, weight: 700 },
        { role: 'subtitle', x: 8, y: 61, w: 84, h: 18, placeholder: 'Click to add text', align: 'left', size: 20, weight: 400 }
      ]
    },
    {
      id: 'two_content',
      name: 'Two Content',
      thumbSvg: '<svg viewBox="0 0 86 50"><rect x="6" y="5" width="74" height="10" fill="none" stroke="#94a3b8" stroke-dasharray="2,1"/><rect x="6" y="18" width="35" height="27" fill="none" stroke="#94a3b8" stroke-dasharray="2,1"/><rect x="45" y="18" width="35" height="27" fill="none" stroke="#94a3b8" stroke-dasharray="2,1"/><rect x="16" y="28" width="14" height="8" fill="#e0f2fe"/><rect x="55" y="28" width="14" height="8" fill="#e0f2fe"/></svg>',
      boxes: [
        { role: 'title', x: 6, y: 6, w: 88, h: 16, placeholder: 'Click to add title', align: 'left', size: 34, weight: 700 },
        { role: 'content', x: 6, y: 25, w: 42, h: 66, placeholder: '• Click to add text', align: 'left', size: 19, weight: 400, icons: true },
        { role: 'content', x: 52, y: 25, w: 42, h: 66, placeholder: '• Click to add text', align: 'left', size: 19, weight: 400, icons: true }
      ]
    },
    {
      id: 'comparison',
      name: 'Comparison',
      thumbSvg: '<svg viewBox="0 0 86 50"><rect x="6" y="5" width="74" height="9" fill="none" stroke="#94a3b8" stroke-dasharray="2,1"/><rect x="6" y="16" width="35" height="7" fill="none" stroke="#cbd5e1" stroke-dasharray="2,1"/><rect x="45" y="16" width="35" height="7" fill="none" stroke="#cbd5e1" stroke-dasharray="2,1"/><rect x="6" y="25" width="35" height="20" fill="none" stroke="#94a3b8" stroke-dasharray="2,1"/><rect x="45" y="25" width="35" height="20" fill="none" stroke="#94a3b8" stroke-dasharray="2,1"/></svg>',
      boxes: [
        { role: 'title', x: 6, y: 5, w: 88, h: 14, placeholder: 'Click to add title', align: 'left', size: 32, weight: 700 },
        { role: 'subtitle', x: 6, y: 21, w: 42, h: 10, placeholder: 'Click to add text', align: 'center', size: 20, weight: 700 },
        { role: 'subtitle', x: 52, y: 21, w: 42, h: 10, placeholder: 'Click to add text', align: 'center', size: 20, weight: 700 },
        { role: 'content', x: 6, y: 33, w: 42, h: 58, placeholder: '• Click to add text', align: 'left', size: 18, weight: 400, icons: true },
        { role: 'content', x: 52, y: 33, w: 42, h: 58, placeholder: '• Click to add text', align: 'left', size: 18, weight: 400, icons: true }
      ]
    },
    {
      id: 'title_only',
      name: 'Title Only',
      thumbSvg: '<svg viewBox="0 0 86 50"><rect x="6" y="5" width="74" height="11" fill="none" stroke="#94a3b8" stroke-dasharray="2,1"/></svg>',
      boxes: [
        { role: 'title', x: 6, y: 6, w: 88, h: 16, placeholder: 'Click to add title', align: 'left', size: 34, weight: 700 }
      ]
    },
    {
      id: 'blank',
      name: 'Blank',
      thumbSvg: '<svg viewBox="0 0 86 50"></svg>',
      boxes: []
    },
    {
      id: 'content_caption',
      name: 'Content with Caption',
      thumbSvg: '<svg viewBox="0 0 86 50"><rect x="6" y="14" width="28" height="10" fill="none" stroke="#94a3b8" stroke-dasharray="2,1"/><rect x="6" y="26" width="28" height="18" fill="none" stroke="#cbd5e1" stroke-dasharray="2,1"/><rect x="38" y="6" width="42" height="38" fill="none" stroke="#94a3b8" stroke-dasharray="2,1"/><rect x="52" y="21" width="14" height="8" fill="#e0f2fe"/></svg>',
      boxes: [
        { role: 'title', x: 5, y: 26, w: 34, h: 16, placeholder: 'Click to add title', align: 'left', size: 26, weight: 700 },
        { role: 'subtitle', x: 5, y: 44, w: 34, h: 42, placeholder: 'Click to add text', align: 'left', size: 16, weight: 400 },
        { role: 'content', x: 42, y: 8, w: 53, h: 82, placeholder: '• Click to add text', align: 'left', size: 19, weight: 400, icons: true }
      ]
    },
    {
      id: 'picture_caption',
      name: 'Picture with Caption',
      thumbSvg: '<svg viewBox="0 0 86 50"><rect x="6" y="16" width="28" height="10" fill="none" stroke="#94a3b8" stroke-dasharray="2,1"/><rect x="6" y="28" width="28" height="16" fill="none" stroke="#cbd5e1" stroke-dasharray="2,1"/><rect x="38" y="6" width="42" height="38" fill="#f8fafc" stroke="#94a3b8" stroke-dasharray="2,1"/><circle cx="59" cy="25" r="5" fill="#cbd5e1"/></svg>',
      boxes: [
        { role: 'title', x: 5, y: 30, w: 34, h: 15, placeholder: 'Click to add title', align: 'left', size: 26, weight: 700 },
        { role: 'subtitle', x: 5, y: 47, w: 34, h: 38, placeholder: 'Click to add text', align: 'left', size: 16, weight: 400 },
        { role: 'picture', x: 42, y: 8, w: 53, h: 82, placeholder: 'Click icon to add picture', align: 'center', size: 18, weight: 600, pictureOnly: true }
      ]
    }
  ];

  // =========================================================================
  // 3. PLACEHOLDER BUILDER (8-HANDLE RESIZE, ROTATE & 8 QUICK-INSERT ICONS)
  // =========================================================================
  function getActiveSlide() {
    const slides = Array.from(document.querySelectorAll('#pagesWrapper .doc-page.ppt-slide'));
    if (!slides.length) return null;
    const active = slides.find(s => s.classList.contains('active'));
    if (active) return active;
    const idx = typeof global.activePageIndex === 'number' ? global.activePageIndex : 0;
    return slides[Math.max(0, Math.min(idx, slides.length - 1))] || slides[0];
  }

  function triggerThumbnailSync(slide) {
    try {
      if (slide) slide.dispatchEvent(new Event('input', { bubbles: true }));
      if (typeof global.renderThumbnails === 'function') global.renderThumbnails();
      if (typeof global.updateSlideThumbnails === 'function') global.updateSlideThumbnails();
      if (typeof global.updatePageNav === 'function') global.updatePageNav();
    } catch (_) {}
  }

  function insertIntoPlaceholder(box, kind, anchorBtn) {
    if (kind === 'table') {
      const r = Math.max(1, Math.min(10, parseInt(prompt('Number of rows:', '3') || '0', 10)));
      const c = Math.max(1, Math.min(8, parseInt(prompt('Number of columns:', '3') || '0', 10)));
      if (!r || !c) return;
      let html = '<table style="width:100%;height:100%;border-collapse:collapse;background:#fff;font-size:13px;">';
      for (let i = 0; i < r; i++) {
        html += '<tr>';
        for (let j = 0; j < c; j++) {
          html += `<td contenteditable="true" style="border:1px solid #cbd5e1;padding:6px 8px;background:${i === 0 ? '#1e293b' : '#fff'};color:${i === 0 ? '#fff' : '#0f172a'};font-weight:${i === 0 ? 700 : 400};">${i === 0 ? 'Col ' + (j + 1) : ''}</td>`;
        }
        html += '</tr>';
      }
      html += '</table>';
      mountMediaInPlaceholder(box, html);
      return;
    }
    if (kind === 'pictures' || kind === 'stock') {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'image/*';
      inp.onchange = () => {
        const f = inp.files?.[0];
        if (!f) return;
        const url = URL.createObjectURL(f);
        mountMediaInPlaceholder(box, `<img src="${url}" alt="Slide Picture" />`);
        toast('Inserted picture into placeholder.');
      };
      inp.click();
      return;
    }
    if (kind === 'video') {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'video/*';
      inp.onchange = () => {
        const f = inp.files?.[0];
        if (!f) return;
        const url = URL.createObjectURL(f);
        mountMediaInPlaceholder(box, `<video src="${url}" autoplay loop muted playsinline controls></video>`);
        toast('Inserted video into placeholder.');
      };
      inp.click();
      return;
    }
    if (kind === 'icons') {
      document.getElementById('kk-ph-iconpick')?.remove();
      const pop = document.createElement('div');
      pop.id = 'kk-ph-iconpick';
      const icons = ['\u{1F680}','\u{1F4A1}','\u{1F3AF}','\u{1F4C8}','\u{1F30D}','\u26A1','\u{1F525}','\u{1F3C6}','\u2705','\u{1F4BB}','\u{1F4F1}','\u{1F512}','\u2764\uFE0F','\u2B50','\u{1F9E0}','\u{1F4CA}','\u{1F3A8}','\u{1F4E2}'];
      icons.forEach(ic => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = ic;
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          pop.remove();
          mountMediaInPlaceholder(box, `<div style="font-size:88px;line-height:1;">${ic}</div>`);
        });
        pop.appendChild(b);
      });
      document.body.appendChild(pop);
      const r = anchorBtn.getBoundingClientRect();
      pop.style.left = Math.min(r.left, window.innerWidth - 260) + 'px';
      pop.style.top = Math.min(r.bottom + 6, window.innerHeight - 160) + 'px';
      return;
    }
    if (kind === 'chart') {
      if (global.KaakithamInfographics?.open) global.KaakithamInfographics.open(1);
      else toast('Open Pro Studio -> Animated Infographics to insert a chart.');
      return;
    }
    if (kind === 'smartart') {
      if (global.KaakithamPptSmartArt?.open) global.KaakithamPptSmartArt.open(box);
      else if (global.KaakithamDiagramBuilder?.open) global.KaakithamDiagramBuilder.open();
      else toast('SmartArt studio ready in next step.');
      return;
    }
    if (kind === '3d') {
      if (global.KaakithamPptMedia3D?.open3D) global.KaakithamPptMedia3D.open3D(box);
      else if (global.Kaakitham3DTricks?.open) global.Kaakitham3DTricks.open('3dtext');
      else toast('3D Models studio ready in Phase C.');
    }
  }

  function mountMediaInPlaceholder(box, innerHtml) {
    box.classList.add('has-content');
    const edit = box.querySelector('.kk-ph-edit');
    if (edit) edit.style.display = 'none';
    let slot = box.querySelector('.kk-ph-media-slot');
    if (!slot) {
      slot = document.createElement('div');
      slot.className = 'kk-ph-media-slot';
      box.appendChild(slot);
    }
    slot.innerHTML = innerHtml;
    triggerThumbnailSync(box.closest('.doc-page.ppt-slide'));
  }

  function createPlaceholderBox(spec, slide) {
    const box = document.createElement('div');
    box.className = 'kk-ph-box';
    box.style.left = spec.x + '%';
    box.style.top = spec.y + '%';
    box.style.width = spec.w + '%';
    box.style.height = spec.h + '%';
    box.dataset.kkRot = '0';

    // Top drag rim
    const dragBar = document.createElement('div');
    dragBar.className = 'kk-ph-dragbar';
    dragBar.title = 'Drag to move placeholder';
    box.appendChild(dragBar);

    // Rotation handle
    const rot = document.createElement('div');
    rot.className = 'kk-ph-rot';
    rot.textContent = '\u21BB';
    rot.title = 'Drag to rotate';
    box.appendChild(rot);

    // 8 Resize handles
    ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].forEach(dir => {
      const h = document.createElement('div');
      h.className = 'kk-ph-h';
      h.dataset.dir = dir;
      box.appendChild(h);
    });

    // Editable text area
    const edit = document.createElement('div');
    edit.className = 'kk-ph-edit';
    edit.contentEditable = 'true';
    edit.dataset.placeholder = spec.placeholder || '';
    edit.style.textAlign = spec.align || 'left';
    edit.style.fontSize = (spec.size || 20) + 'px';
    edit.style.fontWeight = String(spec.weight || 400);
    edit.addEventListener('input', () => {
      const hasText = edit.textContent.trim().length > 0;
      box.classList.toggle('has-content', hasText || !!box.querySelector('.kk-ph-media-slot'));
      triggerThumbnailSync(slide);
    });
    box.appendChild(edit);

    // 8-Icon MS PowerPoint Quick-Insert Cluster (for Content placeholders)
    if (spec.icons) {
      const cluster = document.createElement('div');
      cluster.className = 'kk-ph-icons';
      const items = [
        ['table', '\u{1F4CA}', 'Insert Table'],
        ['chart', '\u{1F4C8}', 'Insert Chart'],
        ['smartart', '\u{1F500}', 'Insert SmartArt Graphic'],
        ['3d', '\u{1F9CA}', 'Insert 3D Models'],
        ['pictures', '\u{1F5BC}\uFE0F', 'Pictures (From Device)'],
        ['stock', '\u{1F3DE}\uFE0F', 'Stock Images'],
        ['video', '\u{1F3AC}', 'Insert Video'],
        ['icons', '\u2728', 'Insert Icon']
      ];
      items.forEach(([k, ico, tip]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'kk-ph-icobtn';
        b.textContent = ico;
        b.title = tip;
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          insertIntoPlaceholder(box, k, b);
        });
        cluster.appendChild(b);
      });
      box.appendChild(cluster);
    } else if (spec.pictureOnly) {
      const picBtn = document.createElement('button');
      picBtn.type = 'button';
      picBtn.className = 'kk-ph-icobtn';
      picBtn.style.cssText = 'margin:auto;width:48px;height:44px;font-size:22px;';
      picBtn.textContent = '\u{1F5BC}\uFE0F';
      picBtn.title = 'Click icon to add picture';
      picBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        insertIntoPlaceholder(box, 'pictures', picBtn);
      });
      box.appendChild(picBtn);
    }

    // Select helper
    function selectThis() {
      slide.querySelectorAll('.kk-ph-box.selected').forEach(b => b.classList.remove('selected'));
      box.classList.add('selected');
      activePlaceholder = box;
    }

    box.addEventListener('pointerdown', (e) => {
      selectThis();
      if (e.target.classList.contains('kk-ph-h') || e.target === rot || e.target.closest('.kk-ph-icobtn')) return;
      if (e.target === edit && document.activeElement === edit) return;
      if (e.target !== dragBar && e.target !== box) return;
      e.preventDefault();
      document.body.classList.add('kk-ph-noselect');
      const sx = e.clientX, sy = e.clientY;
      const sl = box.offsetLeft, st = box.offsetTop;
      box.setPointerCapture(e.pointerId);
      const mv = (ev) => {
        box.style.left = (sl + ev.clientX - sx) + 'px';
        box.style.top = (st + ev.clientY - sy) + 'px';
      };
      const up = () => {
        document.body.classList.remove('kk-ph-noselect');
        box.removeEventListener('pointermove', mv);
        box.removeEventListener('pointerup', up);
      };
      box.addEventListener('pointermove', mv);
      box.addEventListener('pointerup', up);
    });

    // 8-Direction Resize
    box.querySelectorAll('.kk-ph-h').forEach(h => {
      h.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation();
        selectThis();
        document.body.classList.add('kk-ph-noselect');
        const dir = h.dataset.dir;
        const sx = e.clientX, sy = e.clientY;
        const sl = box.offsetLeft, st = box.offsetTop;
        const sw = box.offsetWidth, sh = box.offsetHeight;
        h.setPointerCapture(e.pointerId);
        const mv = (ev) => {
          const dx = ev.clientX - sx, dy = ev.clientY - sy;
          if (dir.includes('e')) box.style.width = Math.max(80, sw + dx) + 'px';
          if (dir.includes('s')) box.style.height = Math.max(44, sh + dy) + 'px';
          if (dir.includes('w')) {
            const nw = Math.max(80, sw - dx);
            box.style.width = nw + 'px';
            box.style.left = (sl + (sw - nw)) + 'px';
          }
          if (dir.includes('n')) {
            const nh = Math.max(44, sh - dy);
            box.style.height = nh + 'px';
            box.style.top = (st + (sh - nh)) + 'px';
          }
        };
        const up = () => {
          document.body.classList.remove('kk-ph-noselect');
          h.removeEventListener('pointermove', mv);
          h.removeEventListener('pointerup', up);
        };
        h.addEventListener('pointermove', mv);
        h.addEventListener('pointerup', up);
      });
    });

    // Rotation
    rot.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      selectThis();
      document.body.classList.add('kk-ph-noselect');
      const r = box.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      rot.setPointerCapture(e.pointerId);
      const mv = (ev) => {
        const deg = Math.round(Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180 / Math.PI + 90);
        box.dataset.kkRot = String(deg);
        box.style.transform = `rotate(${deg}deg)`;
      };
      const up = () => {
        document.body.classList.remove('kk-ph-noselect');
        rot.removeEventListener('pointermove', mv);
        rot.removeEventListener('pointerup', up);
      };
      rot.addEventListener('pointermove', mv);
      rot.addEventListener('pointerup', up);
    });

    return box;
  }

  function applyLayoutToSlide(slide, layoutId) {
    if (!slide) return;
    const layout = LAYOUTS.find(l => l.id === layoutId) || LAYOUTS[0];
    if (getComputedStyle(slide).position === 'static') slide.style.position = 'relative';
    // Clear default placeholder text inside the slide while preserving any mounted video masks
    const preserved = Array.from(slide.querySelectorAll('.kk-vtm-layer, .kk-mshape-el'));
    slide.innerHTML = '';
    preserved.forEach(p => slide.appendChild(p));
    layout.boxes.forEach(spec => slide.appendChild(createPlaceholderBox(spec, slide)));
    slide.dataset.kkLayout = layout.id;
    triggerThumbnailSync(slide);
  }

  // =========================================================================
  // 4. CREATE NEW SLIDE USING KAAKITHAM'S NATIVE "+ Add" (100% THUMBNAIL SYNC)
  // =========================================================================
  function findNativeAddSlideBtn() {
    return Array.from(document.querySelectorAll('button')).find(b => {
      const t = (b.textContent || '').trim();
      const r = b.getBoundingClientRect();
      return r.width > 0 && r.left < 280 && (t === '+ Add' || t === '+ Add Slide' || t === 'Add Slide');
    });
  }

  function createNewSlideWithLayout(layoutId) {
    const layout = LAYOUTS.find(l => l.id === layoutId) || LAYOUTS[0];
    const beforeCount = document.querySelectorAll('#pagesWrapper .doc-page.ppt-slide').length;
    const nativeAddBtn = findNativeAddSlideBtn();

    if (nativeAddBtn) {
      nativeAddBtn.click();
    } else if (typeof global.addSlide === 'function') {
      global.addSlide();
    } else if (typeof global.addNewPage === 'function') {
      global.addNewPage();
    } else {
      const wrap = document.getElementById('pagesWrapper');
      if (!wrap) return toast('Open a PPT presentation first.');
      const s = document.createElement('div');
      s.className = 'doc-page ppt-slide active';
      wrap.appendChild(s);
    }

    setTimeout(() => {
      const slides = Array.from(document.querySelectorAll('#pagesWrapper .doc-page.ppt-slide'));
      const target = slides.length > beforeCount ? slides[slides.length - 1] : getActiveSlide();
      if (target) {
        slides.forEach(s => s.classList.remove('active'));
        target.classList.add('active');
        applyLayoutToSlide(target, layout.id);
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        toast(`Added "${layout.name}" (Slide ${slides.length}).`);
      }
    }, 90);
  }

  function duplicateSelectedSlide() {
    const active = getActiveSlide();
    if (!active) return toast('No active slide to duplicate.');
    const cloneHtml = active.innerHTML;
    const beforeCount = document.querySelectorAll('#pagesWrapper .doc-page.ppt-slide').length;
    const nativeAddBtn = findNativeAddSlideBtn();
    if (nativeAddBtn) nativeAddBtn.click();
    setTimeout(() => {
      const slides = Array.from(document.querySelectorAll('#pagesWrapper .doc-page.ppt-slide'));
      const newest = slides.length > beforeCount ? slides[slides.length - 1] : null;
      if (newest) {
        newest.innerHTML = cloneHtml;
        triggerThumbnailSync(newest);
        toast(`Duplicated slide (Slide ${slides.length}).`);
      }
    }, 90);
  }

  function importSlidesFromOutline() {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.txt,.md';
    inp.onchange = async () => {
      const f = inp.files?.[0];
      if (!f) return;
      const text = await f.text();
      const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean).slice(0, 12);
      if (!lines.length) return toast('Outline file is empty.');
      lines.forEach((line, i) => {
        setTimeout(() => {
          createNewSlideWithLayout('title_content');
          setTimeout(() => {
            const slides = document.querySelectorAll('#pagesWrapper .doc-page.ppt-slide');
            const s = slides[slides.length - 1];
            const titleBox = s?.querySelector('.kk-ph-edit');
            if (titleBox) {
              titleBox.textContent = line.replace(/^#+\s*/, '');
              titleBox.dispatchEvent(new Event('input', { bubbles: true }));
            }
          }, 140);
        }, i * 240);
      });
      toast(`Importing ${lines.length} slides from "${f.name}"...`);
    };
    inp.click();
  }

  // =========================================================================
  // 5. OFFICE THEME DROPDOWN UI
  // =========================================================================
  let dropdownMode = 'new'; // 'new' | 'change'

  function closeDropdown() {
    if (dropdownEl) dropdownEl.classList.remove('open');
  }

  function openLayoutDropdown(anchorEl, mode) {
    dropdownMode = mode || 'new';
    if (!dropdownEl) {
      dropdownEl = document.createElement('div');
      dropdownEl.id = 'kk-lyt-dropdown';
      document.body.appendChild(dropdownEl);
    }

    dropdownEl.innerHTML = `
      <div class="kk-lyt-hd">
        <span>Office Theme</span>
        <div class="kk-lyt-mode-pills">
          <button type="button" class="kk-lyt-mode-pill ${dropdownMode === 'new' ? 'active' : ''}" data-m="new">+ Insert</button>
          <button type="button" class="kk-lyt-mode-pill ${dropdownMode === 'change' ? 'active' : ''}" data-m="change">Apply</button>
        </div>
      </div>
      <div class="kk-lyt-grid">
        ${LAYOUTS.map(l => `
          <button type="button" class="kk-lyt-card" data-lyt="${l.id}">
            <span class="kk-lyt-thumb">${l.thumbSvg}</span>
            <span class="kk-lyt-name">${l.name}</span>
          </button>
        `).join('')}
      </div>
      <div class="kk-lyt-sep"></div>
      <button type="button" class="kk-lyt-action" data-act="dup">\u{1F4D1} Duplicate Selected Slides</button>
      <button type="button" class="kk-lyt-action" data-act="outline">\u{1F4C4} Slides from Outline...</button>
      <button type="button" class="kk-lyt-action" data-act="reuse">\u{1F4C2} Reuse Slides (Projects)...</button>
    `;

    dropdownEl.querySelectorAll('.kk-lyt-mode-pill').forEach(p => {
      p.addEventListener('click', (e) => {
        e.stopPropagation();
        openLayoutDropdown(anchorEl, p.dataset.m);
      });
    });

    dropdownEl.querySelectorAll('.kk-lyt-card').forEach(c => {
      c.addEventListener('click', (e) => {
        e.stopPropagation();
        closeDropdown();
        if (dropdownMode === 'change') {
          const s = getActiveSlide();
          if (s) { applyLayoutToSlide(s, c.dataset.lyt); toast('Updated slide layout.'); }
        } else {
          createNewSlideWithLayout(c.dataset.lyt);
        }
      });
    });

    dropdownEl.querySelector('[data-act="dup"]').addEventListener('click', () => { closeDropdown(); duplicateSelectedSlide(); });
    dropdownEl.querySelector('[data-act="outline"]').addEventListener('click', () => { closeDropdown(); importSlidesFromOutline(); });
    dropdownEl.querySelector('[data-act="reuse"]').addEventListener('click', () => {
      closeDropdown();
      if (global.KaakithamStudioHub?.openProjects) global.KaakithamStudioHub.openProjects();
      else toast('Open Projects library to reuse saved slides.');
    });

    const r = anchorEl.getBoundingClientRect();
    dropdownEl.style.left = Math.min(r.left, window.innerWidth - 340) + 'px';
    dropdownEl.style.top = Math.min(r.bottom + 6, window.innerHeight - 360) + 'px';
    dropdownEl.classList.add('open');
  }

  // =========================================================================
  // 6. AUTO-DOCK ON EXISTING UI + RIGHT-SIDEBAR PDF LEAK ISOLATION
  // =========================================================================
  const PDF_ONLY_KEYWORDS = [
    'Header / Footer & Page #',
    'Rotate Page 90',
    'Fill / Extract PDF Forms',
    'Export Form Data',
    'Import Form Data',
    'Reader Mode',
    'Annotation Review Panel',
    'Batch Convert Files',
    'Export Page Images',
    'Web Capture & Clipper',
    'Extract / Split Pages to PDF',
    'Images to PDF',
    'Camera Scan',
    'QR Scan'
  ];

  function isPptModeActive() {
    return !!(
      document.querySelector('#pagesWrapper .doc-page.ppt-slide') ||
      document.querySelector('#kkt-ppt-root:not([style*="display: none"])')
    );
  }

  function fixRightSidebarPdfLeak() {
    try {
      const isPpt = isPptModeActive();
      document.querySelectorAll('button').forEach(btn => {
        const r = btn.getBoundingClientRect();
        if (r.width === 0 || r.left < window.innerWidth * 0.62) return;
        const txt = (btn.textContent || '').trim();
        if (!PDF_ONLY_KEYWORDS.some(k => txt.includes(k))) return;
        if (isPpt) {
          btn.dataset.kkPdfHid = '1';
          btn.style.display = 'none';
        } else if (btn.dataset.kkPdfHid === '1') {
          btn.style.display = '';
          delete btn.dataset.kkPdfHid;
        }
      });
    } catch (_) {}
  }

  
  /* kk-dedup-ribbon: hide duplicate compact strip when full MS PPT ribbon row is visible */
  function dedupPptRibbonRows() {
    try {
      const rib = document.getElementById('editRibbon');
      if (!rib) return;
      const isPpt = isPptModeActive();
      const panels = Array.from(rib.children).filter(el => el.nodeType === 1 && !el.matches('style, script'));
      const hasRichRow = isPpt && /CLIPBOARD|ILLUSTRATIONS|TRANSITION TO THIS SLIDE|START SLIDE SHOW|THEMES|ADVANCED ANIMATION/.test(rib.textContent || '');
      panels.forEach(p => {
        const txt = (p.textContent || '').trim();
        const isOldCompactRow =
          (txt.includes('Brush Masks') && txt.includes('Cinema Present')) ||
          (txt.includes('Title & Content') && txt.includes('Reset Slide') && !txt.includes('CLIPBOARD')) ||
          (txt.includes('Clean') && txt.includes('Midnight') && txt.includes('Slide Master') && !txt.includes('VARIANTS')) ||
          (txt.includes('Apply to All Slides') && txt.includes('Morph') && !txt.includes('TRANSITION TO THIS SLIDE')) ||
          (txt.includes('Stagger Bullets') && !txt.includes('ADVANCED ANIMATION'));
        if (isOldCompactRow) {
          p.style.display = hasRichRow ? 'none' : '';
        }
      });
    } catch (_) {}
  }

  function dockTriggers() {
    dedupPptRibbonRows();
    fixRightSidebarPdfLeak();
    const isPpt = isPptModeActive();
    if (!isPpt) return;

    // 1. Keep left SLIDES header clean (remove any old side button)
    document.querySelectorAll('[data-kk-lyt-side]').forEach(el => el.remove());

    // 2. Hook existing "New Slide" button inside #editRibbon so clicking it opens the 9-Layout dropdown
    document.querySelectorAll('button').forEach(b => {
      if (b.dataset.kkLytBound) return;
      const t = (b.textContent || '').trim();
      if (/^New Slide/i.test(t) && !b.closest('#kk-lyt-dropdown')) {
        b.dataset.kkLytBound = '1';
        b.addEventListener('click', (e) => {
          if (!isPptModeActive()) return;
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          openLayoutDropdown(b, 'new');
        }, true);
      }
    });
  }

  function init() {
    injectStyles();
    /* kk-newslide-capture: hook ribbon "New Slide" & "Layout" directly */
    document.addEventListener('click', (e) => {
      if (!isPptModeActive()) return;
      if (e.target.closest('#kk-lyt-dropdown')) return;
      const btn = e.target.closest('button, [role="button"], .ribbon-btn, .ppt-ribbon-btn');
      if (!btn) return;
      const r = btn.getBoundingClientRect();
      if (r.width === 0 || r.top < 40 || r.top > 260) return;
      const clean = (btn.textContent || '').replace(/[\s\u25BE\u25BC]+/g, ' ').replace(/^[^a-zA-Z]+/, '').trim();
      if (/^New Slide$/i.test(clean)) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        openLayoutDropdown(btn, 'new');
      } else if (/^Layout$/i.test(clean)) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        openLayoutDropdown(btn, 'change');
      }
    }, true);

    dockTriggers();

    document.addEventListener('click', (e) => {
      if (dropdownEl && dropdownEl.classList.contains('open') && !dropdownEl.contains(e.target) && !e.target.closest('[data-kk-lyt-side], [data-kk-lyt-bound]')) {
        closeDropdown();
      }
      const iconPick = document.getElementById('kk-ph-iconpick');
      if (iconPick && !iconPick.contains(e.target)) iconPick.remove();
      if (!e.target.closest('.kk-ph-box')) {
        document.querySelectorAll('.kk-ph-box.selected').forEach(b => b.classList.remove('selected'));
        activePlaceholder = null;
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeDropdown();
      if ((e.key === 'Delete' || e.key === 'Backspace') && activePlaceholder && !document.activeElement?.isContentEditable) {
        activePlaceholder.remove();
        activePlaceholder = null;
      }
    });

    const obs = new MutationObserver(() => {
      clearTimeout(dockTimer);
      dockTimer = setTimeout(dockTriggers, 240);
    });
    obs.observe(document.body, { childList: true, subtree: true });

    console.info('[KaakithamPptLayouts] Loaded MS PowerPoint 9-Layout Gallery & 8-Icon Movable Placeholders.');
  }

  global.KaakithamPptLayouts = {
    openNewSlideMenu: openLayoutDropdown,
    addSlide: createNewSlideWithLayout,
    applyLayout: (id) => applyLayoutToSlide(getActiveSlide(), id),
    duplicateSlide: duplicateSelectedSlide
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);