/*!
 * Kaakitham MS PowerPoint SmartArt Studio & Edit-Points Split-Video Tool (Phase B)
 * Matches MS PowerPoint's "Choose a SmartArt Graphic" modal (All, List, Process, Cycle,
 * Hierarchy, Relationship, Matrix, Pyramid, Picture) including "Continuous Picture List"
 * with click-to-insert photo circles (From a File / From Icons), live editable [Text],
 * Change Colors, + Add Item, and interactive Edit-Points Split-Video Cutout (Short 6t0-qn7yht8).
 */
(function (global) {
  'use strict';

  if (global.__kaakithamPptSmartArtLoaded) return;
  global.__kaakithamPptSmartArtLoaded = true;

  let modalEl = null;
  let picModalEl = null;
  let targetPlaceholder = null;
  let activeCategory = 'All';
  let selectedTplId = 'continuous_pic_list';
  let activePaletteId = 'ocean';
  let dockTimer = null;

  const PALETTES = {
    ocean:    { name: 'Ocean Blue',    colors: ['#1b5e7a', '#1e7396', '#0ea5e9', '#0284c7'], accent: '#64748b' },
    colorful: { name: 'Colorful',      colors: ['#2563eb', '#ea580c', '#10b981', '#7c3aed'], accent: '#f59e0b' },
    sunset:   { name: 'Sunset Orange', colors: ['#9a3412', '#c2410c', '#ea580c', '#f97316'], accent: '#fbbf24' },
    emerald:  { name: 'Emerald',       colors: ['#065f46', '#047857', '#059669', '#10b981'], accent: '#34d399' },
    slate:    { name: 'Dark Slate',    colors: ['#0f172a', '#1e293b', '#334155', '#475569'], accent: '#94a3b8' }
  };

  const TEMPLATES = [
    {
      id: 'continuous_pic_list',
      name: 'Continuous Picture List',
      cat: 'Picture',
      cats: ['All', 'List', 'Picture'],
      desc: 'Use to show groups of interconnected information with circular photos and a continuous arrow.'
    },
    {
      id: 'horizontal_pic_list',
      name: 'Horizontal Picture List',
      cat: 'Picture',
      cats: ['All', 'List', 'Picture'],
      desc: 'Display a horizontal row of image cards with titles and captions.'
    },
    {
      id: 'basic_block_list',
      name: 'Basic Block List',
      cat: 'List',
      cats: ['All', 'List'],
      desc: 'Show non-sequential or grouped blocks of information.'
    },
    {
      id: 'vertical_bullet_list',
      name: 'Vertical Bullet List',
      cat: 'List',
      cats: ['All', 'List'],
      desc: 'Show grouped lists of bullet points under colored headers.'
    },
    {
      id: 'chevron_process',
      name: 'Basic Chevron Process',
      cat: 'Process',
      cats: ['All', 'Process'],
      desc: 'Show a progression or sequential steps in a task, process, or workflow.'
    },
    {
      id: 'step_up_process',
      name: 'Step Up Process',
      cat: 'Process',
      cats: ['All', 'Process'],
      desc: 'Show ascending steps or milestones building toward a goal.'
    },
    {
      id: 'basic_cycle',
      name: 'Basic Cycle',
      cat: 'Cycle',
      cats: ['All', 'Cycle'],
      desc: 'Represent a continuing sequence of stages, tasks, or events in a circular flow.'
    },
    {
      id: 'org_chart',
      name: 'Organization Chart',
      cat: 'Hierarchy',
      cats: ['All', 'Hierarchy'],
      desc: 'Show hierarchical relationships such as managers and team members.'
    },
    {
      id: 'converging_radial',
      name: 'Converging Radial',
      cat: 'Relationship',
      cats: ['All', 'Relationship'],
      desc: 'Show how multiple inputs or ideas converge on a single central concept.'
    },
    {
      id: 'basic_matrix',
      name: 'Basic Matrix (2x2)',
      cat: 'Matrix',
      cats: ['All', 'Matrix'],
      desc: 'Show the relationship of four quadrants to a whole.'
    },
    {
      id: 'basic_pyramid',
      name: 'Basic Pyramid',
      cat: 'Pyramid',
      cats: ['All', 'Pyramid'],
      desc: 'Show proportional, foundation-based, or hierarchical relationships.'
    },
    {
      id: 'split_video_combine',
      name: 'Split-Video Edit Points',
      cat: 'Picture',
      cats: ['All', 'Picture', 'Relationship'],
      desc: 'Exact PowerPoint trick: half-slide white shape with draggable Edit Points + knocked-out title over live ocean/fire video.'
    }
  ];

  // =========================================================================
  // 1. STYLES (MS POWERPOINT SMARTART MODAL + INTERACTIVE WIDGETS)
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('kk-smartart-styles')) return;
    const style = document.createElement('style');
    style.id = 'kk-smartart-styles';
    style.textContent = `
      /* Choose a SmartArt Graphic Modal */
      #kk-sa-overlay, #kk-sapic-overlay {
        position: fixed; inset: 0; z-index: 999990;
        background: rgba(15,23,42,0.52); backdrop-filter: blur(3px);
        display: none; align-items: center; justify-content: center;
        font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
      }
      #kk-sa-overlay.open, #kk-sapic-overlay.open { display: flex; }

      .kk-sa-dialog {
        width: min(820px, 94vw); height: min(560px, 88vh);
        background: #ffffff; border-radius: 10px; border: 1px solid #cbd5e1;
        box-shadow: 0 24px 64px rgba(15,23,42,0.36);
        display: flex; flex-direction: column; overflow: hidden; color: #1e293b;
      }
      .kk-sa-head {
        display: flex; align-items: center; justify-content: space-between;
        padding: 11px 16px; border-bottom: 1px solid #e2e8f0; background: #f8fafc;
        font-size: 14px; font-weight: 700;
      }
      .kk-sa-close {
        border: none; background: transparent; font-size: 18px; color: #475569;
        cursor: pointer; width: 28px; height: 28px; border-radius: 6px;
      }
      .kk-sa-close:hover { background: #fee2e2; color: #b91c1c; }

      .kk-sa-body {
        flex: 1; display: grid; grid-template-columns: 142px 1fr 236px;
        min-height: 0; overflow: hidden;
      }
      .kk-sa-cats {
        border-right: 1px solid #e2e8f0; background: #f8fafc;
        padding: 8px 6px; overflow-y: auto; display: flex; flex-direction: column; gap: 2px;
      }
      .kk-sa-cat {
        border: none; background: transparent; color: #334155; text-align: left;
        padding: 7px 10px; border-radius: 6px; font-size: 12.5px; font-weight: 600; cursor: pointer;
      }
      .kk-sa-cat:hover { background: #e2e8f0; }
      .kk-sa-cat.active { background: #fff7ed; color: #b7472a; font-weight: 700; box-shadow: inset 3px 0 0 #b7472a; }

      .kk-sa-gridwrap { padding: 12px; overflow-y: auto; background: #ffffff; }
      .kk-sa-grid {
        display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px;
      }
      .kk-sa-card {
        border: 1.5px solid #e2e8f0; border-radius: 8px; background: #f8fafc;
        padding: 8px 6px; cursor: pointer; text-align: center;
        display: flex; flex-direction: column; align-items: center; gap: 6px;
        transition: all .12s;
      }
      .kk-sa-card:hover { border-color: #fb923c; background: #fff7ed; }
      .kk-sa-card.active {
        border-color: #b7472a; background: #ffedd5;
        box-shadow: 0 0 0 2px rgba(183,71,42,0.18);
      }
      .kk-sa-thumb {
        width: 100%; height: 64px; background: #fff; border: 1px solid #e2e8f0;
        border-radius: 5px; display: flex; align-items: center; justify-content: center;
        overflow: hidden; padding: 4px; box-sizing: border-box;
      }
      .kk-sa-cname { font-size: 11px; font-weight: 700; color: #1e293b; line-height: 1.2; }

      .kk-sa-detail {
        border-left: 1px solid #e2e8f0; background: #f8fafc;
        padding: 12px; display: flex; flex-direction: column; gap: 10px; overflow-y: auto;
      }
      .kk-sa-prevbox {
        width: 100%; height: 150px; background: #ffffff; border: 1px solid #cbd5e1;
        border-radius: 8px; display: flex; align-items: center; justify-content: center;
        padding: 8px; box-sizing: border-box; overflow: hidden;
      }
      .kk-sa-palettes { display: flex; gap: 6px; flex-wrap: wrap; }
      .kk-sa-pal {
        width: 26px; height: 22px; border-radius: 5px; border: 2px solid #cbd5e1;
        cursor: pointer; padding: 0;
      }
      .kk-sa-pal.active { border-color: #0f172a; transform: scale(1.1); }

      .kk-sa-foot {
        display: flex; align-items: center; justify-content: flex-end; gap: 8px;
        padding: 10px 16px; border-top: 1px solid #e2e8f0; background: #f8fafc;
      }
      .kk-sa-btn {
        border: 1px solid #cbd5e1; background: #fff; color: #334155;
        border-radius: 6px; padding: 6px 18px; font-size: 12.5px; font-weight: 700; cursor: pointer;
      }
      .kk-sa-btn:hover { background: #f1f5f9; }
      .kk-sa-btn.primary { background: #b7472a; border-color: #b7472a; color: #fff; }
      .kk-sa-btn.primary:hover { filter: brightness(1.08); }

      /* Insert Pictures Modal (Exact MS PPT style when clicking SmartArt circle) */
      .kk-sapic-dialog {
        width: min(440px, 92vw); background: #fff; border-radius: 10px;
        border: 1px solid #cbd5e1; box-shadow: 0 22px 54px rgba(15,23,42,0.36);
        padding: 16px; color: #1e293b;
      }
      .kk-sapic-opt {
        display: flex; align-items: center; gap: 12px; width: 100%;
        border: 1px solid #e2e8f0; background: #f8fafc; border-radius: 8px;
        padding: 11px 12px; margin-top: 8px; cursor: pointer; text-align: left;
        transition: all .12s;
      }
      .kk-sapic-opt:hover { border-color: #b7472a; background: #fff7ed; }
      .kk-sapic-ico { font-size: 22px; width: 32px; text-align: center; }

      /* Mounted SmartArt Container on Slide */
      .kk-sa-widget {
        position: relative; width: 100%; height: 100%; box-sizing: border-box;
        padding: 10px; display: flex; flex-direction: column; justify-content: center;
        font-family: "Calibri", "Segoe UI", system-ui, sans-serif;
      }
      .kk-sa-widget.floating {
        position: absolute; left: 10%; top: 20%; width: 78%; height: 64%; z-index: 30;
        background: transparent; border: 1.5px dashed transparent; border-radius: 8px;
      }
      .kk-sa-widget.floating:hover { border-color: #94a3b8; }
      .kk-sa-toolbar {
        position: absolute; top: -30px; right: 4px; z-index: 12;
        display: flex; gap: 4px; opacity: 0; transition: opacity .15s;
      }
      .kk-sa-widget:hover .kk-sa-toolbar { opacity: 1; }
      .kk-sa-toolbar button {
        border: none; border-radius: 5px; padding: 3px 8px; font-size: 11px; font-weight: 700;
        background: #0f172a; color: #fff; cursor: pointer;
      }
      .kk-sa-toolbar button.del { background: #dc2626; }

      /* Clickable Circular Photo Slot inside SmartArt */
      .kk-sa-pic-circle {
        width: 78px; height: 78px; border-radius: 50%; margin: 0 auto 10px;
        background: #cbd5e1; border: 3px solid #ffffff; overflow: hidden;
        display: flex; align-items: center; justify-content: center;
        cursor: pointer; position: relative; box-shadow: 0 3px 10px rgba(0,0,0,0.18);
        transition: transform .12s, border-color .12s;
      }
      .kk-sa-pic-circle:hover { transform: scale(1.06); border-color: #fde68a; }
      .kk-sa-pic-circle img { width: 100%; height: 100%; object-fit: cover; display: block; }
      .kk-sa-pic-circle .hint { font-size: 24px; color: #475569; pointer-events: none; }

      /* Split-Video Edit Points Widget (Short 6t0-qn7yht8) */
      .kk-ep-stage {
        position: absolute; inset: 0; z-index: 63; overflow: hidden; background: #021b3a;
      }
      .kk-ep-handle {
        position: absolute; width: 14px; height: 14px; border-radius: 50%;
        background: #ffffff; border: 2.5px solid #ea580c;
        transform: translate(-50%, -50%); cursor: move; z-index: 15;
        box-shadow: 0 2px 6px rgba(0,0,0,0.4);
      }
      .kk-ep-bar {
        position: absolute; top: 8px; right: 8px; z-index: 18;
        display: flex; gap: 5px; flex-wrap: wrap;
      }
      .kk-ep-bar button, .kk-ep-bar input {
        border: 1px solid rgba(255,255,255,0.28); border-radius: 6px;
        background: rgba(15,23,42,0.85); color: #fff; font-size: 11px; font-weight: 700;
        padding: 4px 8px; cursor: pointer;
      }
      .kk-ep-bar button:hover { background: #ea580c; }
      .kk-ep-bar button.del:hover { background: #dc2626; }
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

  function getActiveSlide() {
    const slides = Array.from(document.querySelectorAll('#pagesWrapper .doc-page.ppt-slide'));
    if (!slides.length) return null;
    return slides.find(s => s.classList.contains('active')) || slides[0];
  }

  // =========================================================================
  // 2. SMARTART RENDERERS (LIVE EDITABLE HTML/SVG)
  // =========================================================================
  function buildSmartArtHtml(tplId, palId, isPreview) {
    const pal = PALETTES[palId] || PALETTES.ocean;
    const c = pal.colors;
    const ed = isPreview ? '' : 'contenteditable="true"';
    const fs = isPreview ? '9px' : '18px';

    if (tplId === 'continuous_pic_list') {
      const sz = isPreview ? '24px' : '78px';
      return `
        <div style="position:relative;display:grid;grid-template-columns:repeat(3,1fr);gap:${isPreview ? 4 : 10}px;width:100%;height:100%;align-items:stretch;">
          ${[0, 1, 2].map(i => `
            <div style="background:${c[i % c.length]};border-radius:${isPreview ? 5 : 14}px;padding:${isPreview ? '5px 3px' : '16px 10px 36px'};display:flex;flex-direction:column;align-items:center;justify-content:flex-start;color:#fff;box-shadow:0 4px 12px rgba(0,0,0,0.12);">
              <div class="kk-sa-pic-circle" data-pic-slot="1" style="width:${sz};height:${sz};margin-bottom:${isPreview ? 3 : 14}px;" title="Click to insert picture">
                <span class="hint" style="font-size:${isPreview ? 10 : 24}px;">\u{1F5BC}\uFE0F</span>
              </div>
              <div ${ed} style="font-size:${fs};font-weight:700;text-align:center;outline:none;width:100%;">[Text]</div>
            </div>
          `).join('')}
          <div style="position:absolute;left:4%;right:4%;bottom:${isPreview ? 4 : 10}px;height:${isPreview ? 8 : 22}px;background:#cbd5e1;clip-path:polygon(0 50%, 6% 0, 6% 28%, 94% 28%, 94% 0, 100% 50%, 94% 100%, 94% 72%, 6% 72%, 6% 100%);pointer-events:none;opacity:0.92;"></div>
        </div>`;
    }

    if (tplId === 'horizontal_pic_list') {
      const sz = isPreview ? '22px' : '64px';
      return `
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:${isPreview ? 4 : 12}px;width:100%;align-items:center;">
          ${[0, 1, 2].map(i => `
            <div style="border:1.5px solid ${c[i % c.length]};border-radius:10px;padding:${isPreview ? 4 : 12}px;background:#fff;text-align:center;">
              <div class="kk-sa-pic-circle" data-pic-slot="1" style="width:${sz};height:${sz};border-radius:10px;" title="Click to insert picture">
                <span class="hint" style="font-size:${isPreview ? 10 : 22}px;">\u{1F5BC}\uFE0F</span>
              </div>
              <div ${ed} style="font-size:${fs};font-weight:700;color:${c[i % c.length]};outline:none;">[Title ${i + 1}]</div>
              ${isPreview ? '' : `<div ${ed} style="font-size:13px;color:#475569;margin-top:4px;outline:none;">Add description</div>`}
            </div>
          `).join('')}
        </div>`;
    }

    if (tplId === 'basic_block_list') {
      return `
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:${isPreview ? 4 : 10}px;width:100%;">
          ${[0, 1, 2, 3, 4, 5].map(i => `
            <div ${ed} style="background:${c[i % c.length]};color:#fff;border-radius:${isPreview ? 4 : 8}px;padding:${isPreview ? '6px 2px' : '18px 12px'};font-size:${fs};font-weight:700;text-align:center;outline:none;">[Text]</div>
          `).join('')}
        </div>`;
    }

    if (tplId === 'vertical_bullet_list') {
      return `
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:${isPreview ? 4 : 12}px;width:100%;">
          ${[0, 1, 2].map(i => `
            <div style="border-radius:8px;overflow:hidden;border:1px solid #cbd5e1;background:#fff;">
              <div ${ed} style="background:${c[i % c.length]};color:#fff;padding:${isPreview ? '3px' : '10px'};font-size:${fs};font-weight:700;text-align:center;outline:none;">Topic ${i + 1}</div>
              <div ${ed} style="padding:${isPreview ? '4px' : '12px'};font-size:${isPreview ? '7px' : '14px'};color:#334155;outline:none;">• Point A<br>• Point B</div>
            </div>
          `).join('')}
        </div>`;
    }

    if (tplId === 'chevron_process') {
      return `
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:${isPreview ? 2 : 6}px;width:100%;align-items:center;">
          ${['Step 1', 'Step 2', 'Step 3'].map((lbl, i) => `
            <div ${ed} style="background:${c[i % c.length]};color:#fff;padding:${isPreview ? '10px 4px' : '28px 16px'};font-size:${fs};font-weight:800;text-align:center;clip-path:polygon(0 0, 86% 0, 100% 50%, 86% 100%, 0 100%, 12% 50%);outline:none;">${lbl}</div>
          `).join('')}
        </div>`;
    }

    if (tplId === 'step_up_process') {
      return `
        <div style="display:flex;align-items:flex-end;gap:${isPreview ? 4 : 12}px;width:100%;height:100%;padding-top:${isPreview ? 4 : 14}px;">
          ${[45, 70, 95].map((h, i) => `
            <div ${ed} style="flex:1;height:${h}%;background:${c[i % c.length]};color:#fff;border-radius:8px 8px 0 0;padding:${isPreview ? 4 : 12}px;font-size:${fs};font-weight:700;text-align:center;outline:none;">Stage ${i + 1}</div>
          `).join('')}
        </div>`;
    }

    if (tplId === 'basic_cycle') {
      return `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:${isPreview ? 6 : 16}px;width:90%;margin:auto;">
          ${['Plan', 'Build', 'Test', 'Launch'].map((lbl, i) => `
            <div ${ed} style="background:${c[i % c.length]};color:#fff;border-radius:999px;padding:${isPreview ? '6px 4px' : '18px 14px'};font-size:${fs};font-weight:800;text-align:center;outline:none;">${lbl}</div>
          `).join('')}
        </div>`;
    }

    if (tplId === 'org_chart') {
      return `
        <div style="display:flex;flex-direction:column;align-items:center;gap:${isPreview ? 6 : 18}px;width:100%;">
          <div ${ed} style="background:${c[0]};color:#fff;border-radius:8px;padding:${isPreview ? '4px 12px' : '12px 28px'};font-size:${fs};font-weight:800;outline:none;">Lead / Director</div>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:${isPreview ? 4 : 12}px;width:100%;">
            ${['Team A', 'Team B', 'Team C'].map((lbl, i) => `
              <div ${ed} style="background:${c[(i + 1) % c.length]};color:#fff;border-radius:8px;padding:${isPreview ? '4px' : '12px'};font-size:${fs};font-weight:700;text-align:center;outline:none;">${lbl}</div>
            `).join('')}
          </div>
        </div>`;
    }

    if (tplId === 'converging_radial') {
      return `
        <div style="display:flex;align-items:center;justify-content:center;gap:${isPreview ? 6 : 16}px;width:100%;">
          <div style="display:flex;flex-direction:column;gap:${isPreview ? 4 : 10}px;flex:1;">
            <div ${ed} style="background:${c[1]};color:#fff;border-radius:8px;padding:${isPreview ? 4 : 10}px;font-size:${fs};font-weight:700;text-align:center;outline:none;">Input 1</div>
            <div ${ed} style="background:${c[2]};color:#fff;border-radius:8px;padding:${isPreview ? 4 : 10}px;font-size:${fs};font-weight:700;text-align:center;outline:none;">Input 2</div>
          </div>
          <div style="font-size:${isPreview ? 12 : 26}px;color:${c[0]};font-weight:900;">\u27A1</div>
          <div ${ed} style="background:${c[0]};color:#fff;border-radius:50%;width:${isPreview ? 42 : 110}px;height:${isPreview ? 42 : 110}px;display:flex;align-items:center;justify-content:center;font-size:${fs};font-weight:800;text-align:center;outline:none;">Core Goal</div>
        </div>`;
    }

    if (tplId === 'basic_matrix') {
      return `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:${isPreview ? 4 : 10}px;width:100%;height:100%;">
          ${['Q1', 'Q2', 'Q3', 'Q4'].map((lbl, i) => `
            <div ${ed} style="background:${c[i % c.length]};color:#fff;border-radius:8px;padding:${isPreview ? 6 : 18}px;font-size:${fs};font-weight:800;display:flex;align-items:center;justify-content:center;outline:none;">${lbl}</div>
          `).join('')}
        </div>`;
    }

    if (tplId === 'basic_pyramid') {
      return `
        <div style="display:flex;flex-direction:column;align-items:center;gap:${isPreview ? 3 : 6}px;width:100%;">
          <div ${ed} style="width:42%;background:${c[0]};color:#fff;border-radius:6px 6px 2px 2px;padding:${isPreview ? 3 : 10}px;font-size:${fs};font-weight:800;text-align:center;outline:none;">Vision</div>
          <div ${ed} style="width:68%;background:${c[1]};color:#fff;border-radius:4px;padding:${isPreview ? 3 : 10}px;font-size:${fs};font-weight:700;text-align:center;outline:none;">Strategy</div>
          <div ${ed} style="width:94%;background:${c[2]};color:#fff;border-radius:2px 2px 6px 6px;padding:${isPreview ? 3 : 10}px;font-size:${fs};font-weight:700;text-align:center;outline:none;">Execution</div>
        </div>`;
    }

    // Split-Video Edit Points Preview (Short 6t0-qn7yht8)
    return `
      <div style="position:relative;width:100%;height:100%;border-radius:6px;overflow:hidden;background:linear-gradient(135deg,#0284c7,#0369a1,#0c4a6e);">
        <div style="position:absolute;inset:0;background:#ffffff;clip-path:polygon(0 0, 58% 0, 42% 100%, 0 100%);display:flex;align-items:center;padding-left:${isPreview ? 6 : 16}px;">
          <span style="font-weight:900;font-size:${isPreview ? 12 : 28}px;color:#0284c7;letter-spacing:1px;">OCEAN</span>
        </div>
      </div>`;
  }

  // =========================================================================
  // 3. CLICKABLE PHOTO CIRCLE INSERT PICTURES MODAL (SRM LOGO DEMO)
  // =========================================================================
  function openInsertPictureForSlot(slotEl) {
    if (!picModalEl) {
      picModalEl = document.createElement('div');
      picModalEl.id = 'kk-sapic-overlay';
      document.body.appendChild(picModalEl);
    }
    picModalEl.innerHTML = `
      <div class="kk-sapic-dialog">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
          <strong style="font-size:16px;">Insert Pictures</strong>
          <button type="button" class="kk-sa-close" id="kk-sapic-x">&times;</button>
        </div>
        <button type="button" class="kk-sapic-opt" id="kk-sapic-file">
          <span class="kk-sapic-ico">\u{1F4C1}</span>
          <span><b>From a File</b><br><span style="font-size:11.5px;color:#64748b;">Browse images on your computer (PNG, JPG, WebP, SVG)</span></span>
        </button>
        <button type="button" class="kk-sapic-opt" id="kk-sapic-icon">
          <span class="kk-sapic-ico">\u2728</span>
          <span><b>From Icons</b><br><span style="font-size:11.5px;color:#64748b;">Pick a crisp icon badge for this SmartArt slot</span></span>
        </button>
      </div>
    `;

    picModalEl.querySelector('#kk-sapic-x').addEventListener('click', () => picModalEl.classList.remove('open'));
    picModalEl.addEventListener('click', (e) => { if (e.target === picModalEl) picModalEl.classList.remove('open'); });

    picModalEl.querySelector('#kk-sapic-file').addEventListener('click', () => {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'image/*';
      inp.onchange = () => {
        const f = inp.files?.[0];
        if (!f) return;
        const url = URL.createObjectURL(f);
        slotEl.innerHTML = `<img src="${url}" alt="SmartArt Image" />`;
        picModalEl.classList.remove('open');
        toast(`Inserted "${f.name}" into SmartArt circle.`);
      };
      inp.click();
    });

    picModalEl.querySelector('#kk-sapic-icon').addEventListener('click', () => {
      const icons = ['\u{1F680}', '\u{1F4A1}', '\u{1F3AF}', '\u{1F393}', '\u{1F4BB}', '\u{1F30D}', '\u26A1', '\u{1F3C6}'];
      const picked = icons[Math.floor(Math.random() * icons.length)];
      slotEl.innerHTML = `<span style="font-size:34px;">${picked}</span>`;
      picModalEl.classList.remove('open');
      toast('Inserted icon into SmartArt circle.');
    });

    picModalEl.classList.add('open');
  }

  // =========================================================================
  // 4. INTERACTIVE SPLIT-VIDEO EDIT POINTS WIDGET (SHORT 6t0-qn7yht8)
  // =========================================================================
  function insertSplitVideoEditPoints(slide) {
    if (!slide) return;
    if (getComputedStyle(slide).position === 'static') slide.style.position = 'relative';
    slide.querySelector('.kk-ep-stage')?.remove();

    const stage = document.createElement('div');
    stage.className = 'kk-ep-stage';

    // Ocean animated canvas background
    const cv = document.createElement('canvas');
    cv.width = 640; cv.height = 360;
    cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;';
    stage.appendChild(cv);

    let running = true;
    let t = 0;
    const ctx = cv.getContext('2d');
    function animOcean() {
      if (!running || !document.body.contains(cv)) return;
      t += 0.024;
      const w = cv.width, h = cv.height;
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#021b3a');
      bg.addColorStop(0.5, '#0369a1');
      bg.addColorStop(1, '#06b6d4');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 8; i++) {
        const cx = w * (0.15 + 0.7 * (0.5 + 0.5 * Math.sin(t * 0.7 + i * 1.3)));
        const cy = h * (0.2 + 0.6 * (0.5 + 0.5 * Math.cos(t * 0.9 + i * 0.9)));
        const r = w * (0.24 + 0.08 * Math.sin(t + i));
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        g.addColorStop(0, 'rgba(186, 230, 253, 0.65)');
        g.addColorStop(0.5, 'rgba(14, 165, 233, 0.28)');
        g.addColorStop(1, 'rgba(2, 132, 199, 0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      requestAnimationFrame(animOcean);
    }
    requestAnimationFrame(animOcean);

    // Editable polygon points (in % of 960x540 viewBox)
    const pts = [
      { x: 0, y: 0 },
      { x: 58, y: 0 },
      { x: 42, y: 100 },
      { x: 0, y: 100 }
    ];
    let titleText = 'OCEAN';
    let fillColor = '#ffffff';
    const uid = 'ep-' + Date.now();

    const svgWrap = document.createElement('div');
    svgWrap.style.cssText = 'position:absolute;inset:0;pointer-events:none;';
    stage.appendChild(svgWrap);

    function renderMask() {
      const polyStr = pts.map(p => `${Math.round(p.x * 9.6)},${Math.round(p.y * 5.4)}`).join(' ');
      svgWrap.innerHTML = `
        <svg viewBox="0 0 960 540" preserveAspectRatio="none" style="width:100%;height:100%;">
          <defs>
            <mask id="${uid}">
              <polygon points="${polyStr}" fill="#ffffff" />
              <text x="230" y="275" text-anchor="middle" dominant-baseline="central"
                fill="#000000" font-family="Impact, 'Arial Black', sans-serif"
                font-weight="900" font-size="118" letter-spacing="6">${titleText.replace(/</g, '&lt;')}</text>
            </mask>
          </defs>
          <rect width="960" height="540" fill="${fillColor}" mask="url(#${uid})" />
        </svg>`;
    }
    renderMask();

    // Draggable Edit Points handles for the 2 right-edge split vertices (pts[1] and pts[2])
    [1, 2].forEach(idx => {
      const h = document.createElement('div');
      h.className = 'kk-ep-handle';
      h.title = 'Drag Edit Point to angle the split';
      h.style.left = pts[idx].x + '%';
      h.style.top = (idx === 1 ? 6 : 94) + '%';
      h.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation();
        h.setPointerCapture(e.pointerId);
        const mv = (ev) => {
          const r = stage.getBoundingClientRect();
          const px = Math.max(15, Math.min(88, ((ev.clientX - r.left) / r.width) * 100));
          pts[idx].x = px;
          h.style.left = px + '%';
          renderMask();
        };
        const up = () => { h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); };
        h.addEventListener('pointermove', mv);
        h.addEventListener('pointerup', up);
      });
      stage.appendChild(h);
    });

    // Quick toolbar (Edit Title, Upload Video, Remove)
    const bar = document.createElement('div');
    bar.className = 'kk-ep-bar';
    const txtInp = document.createElement('input');
    txtInp.type = 'text'; txtInp.value = titleText; txtInp.style.width = '110px';
    txtInp.addEventListener('input', () => { titleText = txtInp.value || 'TITLE'; renderMask(); });

    const vidBtn = document.createElement('button');
    vidBtn.type = 'button'; vidBtn.textContent = '\u{1F3AC} Video';
    vidBtn.addEventListener('click', () => {
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'video/*';
      inp.onchange = () => {
        const f = inp.files?.[0]; if (!f) return;
        running = false; cv.remove();
        const v = document.createElement('video');
        v.src = URL.createObjectURL(f); v.autoplay = true; v.loop = true; v.muted = true; v.playsInline = true;
        v.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;';
        stage.prepend(v);
      };
      inp.click();
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button'; delBtn.className = 'del'; delBtn.textContent = '\u2715 Remove';
    delBtn.addEventListener('click', () => { running = false; stage.remove(); });

    bar.append(txtInp, vidBtn, delBtn);
    stage.appendChild(bar);
    slide.appendChild(stage);
    toast('Inserted Split-Video Edit Points! Drag the orange handles to angle the split.');
  }

  // =========================================================================
  // 5. INSERT SMARTART ONTO PLACEHOLDER OR SLIDE
  // =========================================================================
  function commitSelectedSmartArt() {
    const slide = targetPlaceholder?.closest('.doc-page.ppt-slide') || getActiveSlide();
    if (!slide) return toast('Open a PPT slide first.');
    closeModal();

    if (selectedTplId === 'split_video_combine') {
      insertSplitVideoEditPoints(slide);
      return;
    }

    const widget = document.createElement('div');
    widget.className = 'kk-sa-widget' + (targetPlaceholder ? '' : ' floating');
    widget.dataset.saTpl = selectedTplId;
    widget.dataset.saPal = activePaletteId;
    widget.innerHTML = buildSmartArtHtml(selectedTplId, activePaletteId, false);

    // Hover toolbar: Change Colors + Delete
    const tb = document.createElement('div');
    tb.className = 'kk-sa-toolbar';
    const palKeys = Object.keys(PALETTES);
    const btnCol = document.createElement('button');
    btnCol.type = 'button';
    btnCol.textContent = '\u{1F3A8} Colors';
    btnCol.addEventListener('click', (e) => {
      e.stopPropagation();
      const idx = (palKeys.indexOf(widget.dataset.saPal) + 1) % palKeys.length;
      widget.dataset.saPal = palKeys[idx];
      const next = buildSmartArtHtml(widget.dataset.saTpl, widget.dataset.saPal, false);
      const keepTb = tb;
      widget.innerHTML = next;
      widget.appendChild(keepTb);
      bindPicSlots(widget);
    });
    const btnDel = document.createElement('button');
    btnDel.type = 'button';
    btnDel.className = 'del';
    btnDel.textContent = '\u2715';
    btnDel.addEventListener('click', (e) => { e.stopPropagation(); widget.remove(); });
    tb.append(btnCol, btnDel);
    widget.appendChild(tb);

    bindPicSlots(widget);

    if (targetPlaceholder) {
      targetPlaceholder.classList.add('has-content');
      const ed = targetPlaceholder.querySelector('.kk-ph-edit');
      if (ed) ed.style.display = 'none';
      let slot = targetPlaceholder.querySelector('.kk-ph-media-slot');
      if (!slot) {
        slot = document.createElement('div');
        slot.className = 'kk-ph-media-slot';
        targetPlaceholder.appendChild(slot);
      }
      slot.innerHTML = '';
      slot.appendChild(widget);
    } else {
      if (getComputedStyle(slide).position === 'static') slide.style.position = 'relative';
      slide.appendChild(widget);
    }

    const tpl = TEMPLATES.find(t => t.id === selectedTplId);
    toast(`Inserted SmartArt "${tpl?.name || selectedTplId}". Click circles to add pictures!`);
  }

  function bindPicSlots(root) {
    root.querySelectorAll('[data-pic-slot="1"]').forEach(circle => {
      circle.addEventListener('click', (e) => {
        e.stopPropagation();
        openInsertPictureForSlot(circle);
      });
    });
  }

  // =========================================================================
  // 6. CHOOSE A SMARTART GRAPHIC MODAL
  // =========================================================================
  function renderModalContent() {
    if (!modalEl) return;
    const cats = ['All', 'List', 'Process', 'Cycle', 'Hierarchy', 'Relationship', 'Matrix', 'Pyramid', 'Picture'];
    const filtered = TEMPLATES.filter(t => t.cats.includes(activeCategory));
    if (!filtered.some(t => t.id === selectedTplId) && filtered.length) {
      selectedTplId = filtered[0].id;
    }
    const selTpl = TEMPLATES.find(t => t.id === selectedTplId) || TEMPLATES[0];

    modalEl.querySelector('.kk-sa-cats').innerHTML = cats.map(c =>
      `<button type="button" class="kk-sa-cat ${c === activeCategory ? 'active' : ''}" data-cat="${c}">${c}</button>`
    ).join('');

    modalEl.querySelector('.kk-sa-grid').innerHTML = filtered.map(t => `
      <button type="button" class="kk-sa-card ${t.id === selectedTplId ? 'active' : ''}" data-tpl="${t.id}">
        <div class="kk-sa-thumb">${buildSmartArtHtml(t.id, activePaletteId, true)}</div>
        <div class="kk-sa-cname">${t.name}</div>
      </button>
    `).join('');

    modalEl.querySelector('.kk-sa-detail').innerHTML = `
      <div class="kk-sa-prevbox">${buildSmartArtHtml(selTpl.id, activePaletteId, true)}</div>
      <div style="font-size:13px;font-weight:800;color:#0f172a;">${selTpl.name}</div>
      <div style="font-size:11.5px;color:#475569;line-height:1.45;">${selTpl.desc}</div>
      <div style="font-size:11px;font-weight:800;color:#334155;margin-top:4px;">COLOR THEME</div>
      <div class="kk-sa-palettes">
        ${Object.entries(PALETTES).map(([k, p]) =>
          `<button type="button" class="kk-sa-pal ${k === activePaletteId ? 'active' : ''}" data-pal="${k}" title="${p.name}" style="background:linear-gradient(135deg,${p.colors[0]},${p.colors[2]});"></button>`
        ).join('')}
      </div>
    `;

    modalEl.querySelectorAll('.kk-sa-cat').forEach(b => b.addEventListener('click', () => { activeCategory = b.dataset.cat; renderModalContent(); }));
    modalEl.querySelectorAll('.kk-sa-card').forEach(b => {
      b.addEventListener('click', () => { selectedTplId = b.dataset.tpl; renderModalContent(); });
      b.addEventListener('dblclick', commitSelectedSmartArt);
    });
    modalEl.querySelectorAll('.kk-sa-pal').forEach(b => b.addEventListener('click', () => { activePaletteId = b.dataset.pal; renderModalContent(); }));
  }

  function openModal(placeholderBox) {
    targetPlaceholder = placeholderBox || null;
    if (!modalEl) {
      modalEl = document.createElement('div');
      modalEl.id = 'kk-sa-overlay';
      modalEl.innerHTML = `
        <div class="kk-sa-dialog">
          <div class="kk-sa-head">
            <span>Choose a SmartArt Graphic</span>
            <button type="button" class="kk-sa-close" id="kk-sa-x">&times;</button>
          </div>
          <div class="kk-sa-body">
            <div class="kk-sa-cats"></div>
            <div class="kk-sa-gridwrap"><div class="kk-sa-grid"></div></div>
            <div class="kk-sa-detail"></div>
          </div>
          <div class="kk-sa-foot">
            <button type="button" class="kk-sa-btn primary" id="kk-sa-ok">OK</button>
            <button type="button" class="kk-sa-btn" id="kk-sa-cancel">Cancel</button>
          </div>
        </div>
      `;
      modalEl.querySelector('#kk-sa-x').addEventListener('click', closeModal);
      modalEl.querySelector('#kk-sa-cancel').addEventListener('click', closeModal);
      modalEl.querySelector('#kk-sa-ok').addEventListener('click', commitSelectedSmartArt);
      modalEl.addEventListener('click', (e) => { if (e.target === modalEl) closeModal(); });
      document.body.appendChild(modalEl);
    }
    renderModalContent();
    modalEl.classList.add('open');
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('open');
  }

  // =========================================================================
  // 7. HOOK EXISTING RIBBON "SmartArt" BUTTONS
  // =========================================================================
  function hookRibbonSmartArt() {
    document.querySelectorAll('button').forEach(b => {
      if (b.dataset.kkSaBound) return;
      const t = (b.textContent || '').trim();
      if (/^SmartArt$/i.test(t) && !b.closest('#kk-sa-overlay')) {
        b.dataset.kkSaBound = '1';
        b.addEventListener('click', (e) => {
          const isPpt = !!(document.querySelector('#pagesWrapper .doc-page.ppt-slide') ||
            document.querySelector('#kkt-ppt-root:not([style*="display: none"])'));
          if (!isPpt) return;
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          openModal(null);
        }, true);
      }
    });
  }

  function init() {
    injectStyles();
    hookRibbonSmartArt();
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeModal();
        if (picModalEl) picModalEl.classList.remove('open');
      }
    });
    const obs = new MutationObserver(() => {
      clearTimeout(dockTimer);
      dockTimer = setTimeout(hookRibbonSmartArt, 300);
    });
    obs.observe(document.body, { childList: true, subtree: true });
    console.info('[KaakithamPptSmartArt] Loaded Choose a SmartArt Graphic & Split-Video Edit Points Studio.');
  }

  global.KaakithamPptSmartArt = {
    open: openModal,
    close: closeModal,
    insertSplitVideo: () => insertSplitVideoEditPoints(getActiveSlide())
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);