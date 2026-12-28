/* Kaakitham Template Gallery & Smart Doc<->Deck Repurposer (offline, zero-key) */
(function () {
  if (window.KaakithamTemplates) return;

  const esc = (s) => (typeof escapeHtml === 'function'
    ? escapeHtml(s)
    : String(s ?? '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
      }[c])));

  const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const USER_TPL_KEY = 'kaakitham_user_templates_v1';

  function loadUserTemplates() {
    try {
      const raw = JSON.parse(localStorage.getItem(USER_TPL_KEY) || '[]');
      return Array.isArray(raw) ? raw.filter((t) => t && t.id && t.title && Array.isArray(t.pages)) : [];
    } catch (_) {
      return [];
    }
  }

  function saveUserTemplates(list) {
    try {
      localStorage.setItem(USER_TPL_KEY, JSON.stringify(list));
      return true;
    } catch (_) {
      if (typeof showToast === 'function') showToast('Storage quota full — could not save template');
      return false;
    }
  }

  function getAllTemplates() {
    return TEMPLATES.concat(loadUserTemplates());
  }

  function saveCurrentAsTemplate(titleInput) {
    if (typeof syncAllEditablesToState === 'function') syncAllEditablesToState();
    const src = typeof pages !== 'undefined' && Array.isArray(pages) ? pages : [];
    if (!src.length) {
      if (typeof showToast === 'function') showToast('Create or open a document before saving a template');
      return false;
    }
    const rawTitle = norm(titleInput) || norm((document.getElementById('docTitle') || {}).value) || 'Custom Template';
    const isSlide = !!src.some((p) => p && p.isSlide);
    const mode = isSlide ? 'ppt' : 'word';
    const preset = !isSlide && document.body ? (document.body.dataset.wordStylePreset || 'clean-report') : undefined;
    const theme = isSlide ? (src[0].theme || 'clean') : 'clean';
    const clonedPages = src.map((p) => ({
      html: p.html || '',
      notes: p.notes || '',
      theme: p.theme || theme,
      boxes: Array.isArray(p.boxes) ? p.boxes.map((b) => Object.assign({}, b)) : [],
      images: Array.isArray(p.images) ? p.images.map((im) => Object.assign({}, im)) : [],
      pageSetup: p.pageSetup ? Object.assign({}, p.pageSetup) : undefined
    }));
    const entry = {
      id: 'custom_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
      custom: true,
      mode,
      preset,
      theme,
      title: rawTitle.slice(0, 80),
      badge: `Custom · ${isSlide ? 'PPT' : 'Word'} · ${clonedPages.length} ${isSlide ? 'slides' : 'pages'}`,
      desc: 'Saved custom user template.',
      pages: clonedPages
    };
    const list = loadUserTemplates();
    list.unshift(entry);
    if (!saveUserTemplates(list)) return false;
    renderGrid(activeFilterMode);
    if (typeof showToast === 'function') showToast(`Saved template "${entry.title}"`);
    return true;
  }

  function deleteUserTemplate(id) {
    const next = loadUserTemplates().filter((t) => t.id !== id);
    if (!saveUserTemplates(next)) return false;
    renderGrid(activeFilterMode);
    if (typeof showToast === 'function') showToast('Deleted custom template');
    return true;
  }

  let activeFilterMode = 'all';

  const TEMPLATES = [
    {
      id: 'exec-memo',
      mode: 'word',
      preset: 'executive-memo',
      title: 'Executive Decision Memo',
      badge: 'Word · Executive Memo',
      desc: 'Structured leadership brief with summary callout, KPI table, options, and sign-off.',
      pages: [
        {
          html:
            '<h1>Executive Decision Memo</h1>' +
            '<p><strong>To:</strong> Leadership Team &nbsp;|&nbsp; <strong>From:</strong> Product &amp; Engineering &nbsp;|&nbsp; <strong>Date:</strong> Today</p>' +
            '<div class="kt-callout"><strong>Executive Summary:</strong> Adopt a unified local-first workflow to cut document turnaround time by 40% while keeping sensitive drafts offline.</div>' +
            '<h2>1. Key Metrics &amp; Impact</h2>' +
            '<table><thead><tr><th>Metric</th><th>Current</th><th>Target</th><th>Owner</th></tr></thead>' +
            '<tbody><tr><td>Draft Turnaround</td><td>4.5 hrs</td><td>2.5 hrs</td><td>Ops Lead</td></tr>' +
            '<tr><td>Template Reuse</td><td>22%</td><td>75%</td><td>Product</td></tr>' +
            '<tr><td>Offline Readiness</td><td>Partial</td><td>100% PWA</td><td>Engineering</td></tr></tbody></table>' +
            '<h2>2. Recommended Actions</h2>' +
            '<ul><li>Approve standardized templates across quarterly reviews and client proposals.</li>' +
            '<li>Enable Smart Doc-to-Deck repurposing for all executive readouts.</li>' +
            '<li>Review adoption metrics at the end of Sprint 4.</li></ul>'
        }
      ]
    },
    {
      id: 'ieee-paper',
      mode: 'word',
      preset: 'academic-ieee',
      title: 'Academic / IEEE Paper',
      badge: 'Word · Academic IEEE',
      desc: 'Formal research paper starter with abstract, methodology, evaluation table, and references.',
      pages: [
        {
          html:
            '<h1>Zero-Backend Document Intelligence in Modern Web Browsers</h1>' +
            '<p style="text-align:center;"><em>Author Name, Department of Computer Science</em></p>' +
            '<p><strong>Abstract—</strong> This paper presents a local-first architecture for editing, converting, and validating OOXML and PDF artifacts entirely within client-side browser sandboxes.</p>' +
            '<h2>I. Introduction</h2>' +
            '<p>Browser-based productivity suites frequently depend on remote conversion pipelines that introduce latency and privacy exposure. Client-side OOXML synthesis eliminates server round-trips.</p>' +
            '<h2>II. Methodology</h2>' +
            '<ul><li>DOM-to-OOXML mapping for structured headings, callouts, and multi-column tables.</li>' +
            '<li>Deterministic slide partitioning for automated presentation synthesis.</li></ul>' +
            '<h2>III. Evaluation Summary</h2>' +
            '<table><thead><tr><th>Benchmark</th><th>Local Engine</th><th>Cloud Baseline</th></tr></thead>' +
            '<tbody><tr><td>DOCX Export (10 pages)</td><td>140 ms</td><td>1,420 ms</td></tr>' +
            '<tr><td>Offline Availability</td><td>100%</td><td>0%</td></tr></tbody></table>' +
            '<h2>IV. References</h2>' +
            '<p>[1] ECMA-376 Office Open XML File Formats Standard.</p>'
        }
      ]
    },
    {
      id: 'project-proposal',
      mode: 'word',
      preset: 'clean-report',
      title: 'Client Project Proposal',
      badge: 'Word · Clean Report',
      desc: 'Multi-section proposal with scope, milestone schedule, deliverables, and next steps.',
      pages: [
        {
          html:
            '<h1>Project Proposal: Studio Modernization</h1>' +
            '<p>Prepared for <strong>Client Partner</strong> — Comprehensive scope, delivery timeline, and commercial milestones.</p>' +
            '<h2>1. Objectives &amp; Scope</h2>' +
            '<ul><li>Deliver unified Word, PowerPoint, and PDF editing with offline PWA support.</li>' +
            '<li>Automate document-to-presentation repurposing for stakeholder reviews.</li></ul>' +
            '<h2>2. Delivery Schedule</h2>' +
            '<table><thead><tr><th>Phase</th><th>Deliverable</th><th>Timeline</th></tr></thead>' +
            '<tbody><tr><td>Phase 1</td><td>Discovery &amp; Architecture</td><td>Week 1–2</td></tr>' +
            '<tr><td>Phase 2</td><td>Core Studio &amp; Export Pipeline</td><td>Week 3–5</td></tr>' +
            '<tr><td>Phase 3</td><td>QA Verification &amp; Launch</td><td>Week 6</td></tr></tbody></table>' +
            '<h2>3. Acceptance &amp; Next Steps</h2>' +
            '<p>Confirm milestone dates and primary reviewers to initiate Phase 1 kickoff.</p>'
        }
      ]
    },
    {
      id: 'exec-pitch-deck',
      mode: 'ppt',
      theme: 'midnight',
      title: 'Executive Pitch Deck',
      badge: 'PPT · 4 Slides · Midnight',
      desc: 'Clean investor/leadership pitch with cover, problem-solution, KPI table, and key takeaway.',
      pages: [
        {
          html: '<h1>Kaakitham Studio</h1><p>Local-first Word, PowerPoint &amp; PDF Workspace</p><p><strong>Executive Overview</strong></p>',
          notes: 'Open with the core value proposition: zero-backend privacy and instant export.'
        },
        {
          html: '<h1>Why Now: The Problem &amp; Opportunity</h1><ul><li>Teams juggle disconnected Word, slide, and PDF tools.</li><li>Cloud converters leak sensitive drafts and stall offline.</li><li>Unified client-side editing delivers instant DOCX, PPTX, and PDF parity.</li></ul>',
          notes: 'Highlight the pain of context switching and cloud upload delays.'
        },
        {
          html: '<h1>Traction &amp; Performance</h1><table><thead><tr><th>Metric</th><th>Q1</th><th>Q2</th><th>Change</th></tr></thead><tbody><tr><td>Active Workflows</td><td>1,200</td><td>2,850</td><td>+137%</td></tr><tr><td>Export Speed</td><td>320 ms</td><td>140 ms</td><td>2.3x faster</td></tr></tbody></table>',
          notes: 'Walk through the Q1 to Q2 acceleration.'
        },
        {
          html: '<h1>Key Takeaway &amp; Next Steps</h1><div class="kt-callout"><strong>One Workspace, Zero Lock-In:</strong> Draft once, repurpose across Word &amp; PowerPoint, and export everywhere.</div><ul><li>Approve rollout to pilot teams this month.</li></ul>',
          notes: 'Close with a clear ask for pilot sign-off.'
        }
      ]
    },
    {
      id: 'quarterly-review',
      mode: 'ppt',
      theme: 'indigo',
      title: 'Quarterly Business Review',
      badge: 'PPT · 4 Slides · Indigo',
      desc: 'QBR deck covering agenda, KPI scorecard, wins & risks, and next-quarter priorities.',
      pages: [
        {
          html: '<h1>Quarterly Business Review</h1><p>Performance Summary, Milestones &amp; Next-Quarter Roadmap</p>',
          notes: 'Welcome stakeholders and frame the quarter in 30 seconds.'
        },
        {
          html: '<h1>Quarter Highlights</h1><ul><li>Shipped offline-ready PWA templates and Smart Repurposer.</li><li>Reduced export regressions to zero across automated smoke suites.</li><li>Expanded MCP document builder compatibility.</li></ul>',
          notes: 'Emphasize reliability and workflow speed.'
        },
        {
          html: '<h1>KPI Scorecard</h1><table><thead><tr><th>Area</th><th>Goal</th><th>Actual</th><th>Status</th></tr></thead><tbody><tr><td>Reliability</td><td>99.5%</td><td>99.9%</td><td>On Track</td></tr><tr><td>Adoption</td><td>60%</td><td>74%</td><td>Exceeded</td></tr></tbody></table>',
          notes: 'Call out adoption beating target by 14 points.'
        },
        {
          html: '<h1>Next Quarter Priorities</h1><ul><li>Scale template library across product &amp; ops teams.</li><li>Automate end-to-end visual regression checks.</li><li>Deepen MCP server integrations for AI-assisted drafting.</li></ul>',
          notes: 'Confirm owners for each priority before Q&A.'
        }
      ]
    },
    {
      id: 'product-launch',
      mode: 'ppt',
      theme: 'emerald',
      title: 'Product Launch Brief',
      badge: 'PPT · 3 Slides · Emerald',
      desc: 'Focused release brief with launch hero, feature matrix, and go-to-market checklist.',
      pages: [
        {
          html: '<h1>Product Launch Brief</h1><p>Release Readiness, Key Capabilities &amp; Rollout Plan</p>',
          notes: 'Introduce the release theme and target launch window.'
        },
        {
          html: '<h1>What Is Shipping</h1><ul><li><strong>Template Gallery:</strong> Ready-to-edit Word &amp; slide starters.</li><li><strong>Smart Repurpose:</strong> Instant 1-click Word ↔ PowerPoint conversion.</li><li><strong>Hardened Security:</strong> Strict sanitization and session-scoped secrets.</li></ul>',
          notes: 'Demo the 1-click repurpose flow if time permits.'
        },
        {
          html: '<h1>Go-To-Market Checklist</h1><table><thead><tr><th>Workstream</th><th>Owner</th><th>Due</th></tr></thead><tbody><tr><td>Release Notes &amp; Docs</td><td>Product</td><td>T-3 Days</td></tr><tr><td>QA Smoke &amp; PWA Parity</td><td>QA</td><td>T-1 Day</td></tr></tbody></table>',
          notes: 'Verify every workstream has a confirmed sign-off.'
        }
      ]
    },
    {
      id: 'ats-resume',
      mode: 'word',
      preset: 'clean-report',
      title: 'Modern ATS Resume',
      badge: 'Word · Career / ATS',
      desc: 'Clean single-page recruiter-ready resume with summary, skills, projects, and education.',
      pages: [
        {
          html:
            '<h1>Your Full Name</h1>' +
            '<p><strong>City, State</strong> &nbsp;|&nbsp; email@example.com &nbsp;|&nbsp; +91-98765-43210 &nbsp;|&nbsp; github.com/username</p>' +
            '<div class="kt-callout"><strong>Professional Summary:</strong> Detail-oriented engineer with hands-on experience building offline-first web applications, embedded systems, and automation workflows.</div>' +
            '<h2>Technical Skills</h2>' +
            '<ul><li><strong>Languages &amp; Web:</strong> JavaScript, HTML5, CSS3, Python, C/C++, Node.js</li>' +
            '<li><strong>Tools &amp; Platforms:</strong> Git, GitHub Actions, PWA, Linux, VS Code</li></ul>' +
            '<h2>Key Projects</h2>' +
            '<p><strong>Unified Document Studio PWA</strong> — Built a 100% client-side Word, PDF, PPT, and OCR Scanner suite running on Windows and Android with zero backend dependencies.</p>' +
            '<h2>Education</h2>' +
            '<table><thead><tr><th>Degree / Program</th><th>Institution</th><th>Year</th><th>Score</th></tr></thead>' +
            '<tbody><tr><td>B.E. / B.Tech</td><td>Your College Name</td><td>2023 – 2027</td><td>CGPA / %</td></tr></tbody></table>'
        }
      ]
    },
    {
      id: 'lab-report',
      mode: 'word',
      preset: 'academic-ieee',
      title: 'College / Engineering Lab Report',
      badge: 'Word · Academic Lab',
      desc: 'Complete practical record format with aim, apparatus, procedure, observation table, and result.',
      pages: [
        {
          html:
            '<h1>Experiment No. 01: Title of the Experiment</h1>' +
            '<p><strong>Name:</strong> Student Name &nbsp;|&nbsp; <strong>Reg. No:</strong> 12345678 &nbsp;|&nbsp; <strong>Date:</strong> Today</p>' +
            '<h2>1. Aim</h2>' +
            '<p>To design, implement, and verify the circuit / algorithm performance under standard operating conditions.</p>' +
            '<h2>2. Apparatus / Software Required</h2>' +
            '<ul><li>Primary Hardware / Simulation Tool</li><li>Power Supply / Test Dataset</li><li>Measuring Instrument / Oscilloscope</li></ul>' +
            '<h2>3. Observation Table</h2>' +
            '<table><thead><tr><th>S.No</th><th>Input Parameter</th><th>Expected Output</th><th>Observed Output</th><th>Error (%)</th></tr></thead>' +
            '<tbody><tr><td>1</td><td>1.0</td><td>2.0</td><td>1.98</td><td>1.0%</td></tr>' +
            '<tr><td>2</td><td>2.0</td><td>4.0</td><td>3.97</td><td>0.75%</td></tr></tbody></table>' +
            '<h2>4. Result</h2>' +
            '<div class="kt-callout"><strong>Conclusion:</strong> The experiment was executed successfully and the observed readings matched theoretical values within acceptable tolerance.</div>'
        }
      ]
    },
    {
      id: 'gst-invoice',
      mode: 'word',
      preset: 'executive-memo',
      title: 'Business / GST Invoice',
      badge: 'Word · Billing / GST',
      desc: 'Ready-to-send client invoice with itemized tax table, GST summary, and payment details.',
      pages: [
        {
          html:
            '<h1>TAX INVOICE</h1>' +
            '<p><strong>Invoice #:</strong> INV-2026-001 &nbsp;|&nbsp; <strong>Date:</strong> Today &nbsp;|&nbsp; <strong>Due Date:</strong> Net 15 Days</p>' +
            '<p><strong>From:</strong> Your Business Name, Address, GSTIN: 33XXXXX0000X1Z5<br>' +
            '<strong>Bill To:</strong> Client Company Name, Client Address, GSTIN: Optional</p>' +
            '<table><thead><tr><th>#</th><th>Item / Service Description</th><th>Qty</th><th>Rate (₹)</th><th>GST %</th><th>Amount (₹)</th></tr></thead>' +
            '<tbody><tr><td>1</td><td>Web Application Design &amp; Development</td><td>1</td><td>15,000</td><td>18%</td><td>17,700</td></tr>' +
            '<tr><td>2</td><td>PWA Setup &amp; Performance Optimization</td><td>1</td><td>5,000</td><td>18%</td><td>5,900</td></tr>' +
            '<tr><td colspan="5"><strong>Grand Total (Inclusive of GST)</strong></td><td><strong>₹23,600</strong></td></tr></tbody></table>' +
            '<div class="kt-callout"><strong>Payment Details:</strong> UPI ID: yourname@upi &nbsp;|&nbsp; Bank A/C: XXXX-XXXX-1234 &nbsp;|&nbsp; IFSC: SBIN0000000</div>'
        }
      ]
    },
    {
      id: 'formal-letter',
      mode: 'word',
      preset: 'classic-letter',
      title: 'Formal Application / Leave Letter',
      badge: 'Word · Official Letter',
      desc: 'Clean formal letter template for college, HR, bank, or official applications.',
      pages: [
        {
          html:
            '<p><strong>From:</strong><br>Your Full Name<br>Department / Designation<br>City, PIN Code</p>' +
            '<p><strong>To:</strong><br>The Head of Department / Manager<br>Organization / College Name<br>City, PIN Code</p>' +
            '<p><strong>Date:</strong> Today</p>' +
            '<p><strong>Subject:</strong> Formal Request Regarding [Insert Subject Here]</p>' +
            '<p>Respected Sir / Madam,</p>' +
            '<p>I am writing to formally request permission for [state your request clearly and concisely]. I have ensured that all pending responsibilities and tasks are up to date.</p>' +
            '<p>I kindly request you to consider my application favorably. Thank you for your time and support.</p>' +
            '<p>Yours sincerely,<br><strong>Your Full Name</strong><br>Contact: +91-98765-43210</p>'
        }
      ]
    },
    {
      id: 'project-defense-deck',
      mode: 'ppt',
      theme: 'indigo',
      title: 'Capstone / Project Defense Deck',
      badge: 'PPT · 5 Slides · Indigo',
      desc: 'Structured 5-slide presentation for college reviews, hackathons, and project demos.',
      pages: [
        { html: '<h1>Project Title &amp; Innovation</h1><p>Presented by Team Name · Department · 2026</p>', notes: 'Introduce your team and summarize the core problem in 30 seconds.' },
        { html: '<h1>1. Problem Statement</h1><ul><li>Existing tools require cloud uploads or heavy paid subscriptions.</li><li>Users need fast, private offline workflows on both mobile and desktop.</li></ul>', notes: 'Highlight why current alternatives fall short.' },
        { html: '<h1>2. System Architecture</h1><ul><li>100% client-side processing with modern web standards.</li><li>Modular components for input capture, processing, and export.</li></ul>', notes: 'Walk through the block diagram or workflow.' },
        { html: '<h1>3. Results &amp; Live Demo</h1><ul><li>Zero server latency with instant local export.</li><li>Verified across desktop browsers and Android TWA.</li></ul>', notes: 'Show a live 60-second walkthrough of the working prototype.' },
        { html: '<h1>4. Conclusion &amp; Future Scope</h1><ul><li>Delivered a fast, accessible, privacy-first solution.</li><li>Next: Expanded language support and automated packaging.</li></ul><p><strong>Thank You! Questions?</strong></p>', notes: 'Invite questions from the review panel.' }
      ]
    }
  ];

  function ensureStyles() {
    if (document.getElementById('kt-templates-style')) return;
    const st = document.createElement('style');
    st.id = 'kt-templates-style';
    st.textContent = [
      '#ktTemplatesModal .modal-card{width:min(860px,96vw);max-width:860px;max-height:90vh;display:flex;flex-direction:column;gap:14px;overflow:hidden;}',
      '.ktt-header{display:flex;align-items:center;justify-content:space-between;gap:12px;}',
      '.ktt-sub{font-size:.82rem;color:var(--text-muted);margin-top:2px;}',
      '.ktt-repurpose-bar{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:12px;border-radius:var(--radius-md);background:var(--bg-subtle);border:1px solid var(--border);}',
      '.ktt-rep-card{display:flex;flex-direction:column;gap:8px;padding:12px;border-radius:var(--radius-sm);background:var(--bg-surface);border:1px solid var(--border);}',
      '.ktt-rep-card h3{margin:0;font-size:.9rem;}',
      '.ktt-rep-card p{margin:0;font-size:.76rem;color:var(--text-muted);line-height:1.4;}',
      '.ktt-rep-controls{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:auto;}',
      '.ktt-filter-row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;}',
      '.ktt-tabs{display:inline-flex;gap:6px;background:var(--bg-subtle);padding:4px;border-radius:var(--radius-sm);border:1px solid var(--border);}',
      '.ktt-tab{border:0;background:transparent;color:var(--text-secondary);font:600 .78rem inherit;padding:6px 12px;border-radius:6px;cursor:pointer;}',
      '.ktt-tab.active{background:var(--brand);color:#fff;}',
      '.ktt-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px;overflow-y:auto;padding-right:2px;max-height:42vh;}',
      '.ktt-card{display:flex;flex-direction:column;gap:8px;padding:13px;border-radius:var(--radius-md);border:1px solid var(--border);background:var(--bg-surface);transition:border-color .15s,transform .15s;}',
      '.ktt-card:hover{border-color:var(--brand);transform:translateY(-1px);}',
      '.ktt-badge{display:inline-block;align-self:flex-start;font-size:.68rem;font-weight:700;padding:3px 8px;border-radius:999px;background:var(--brand-soft);color:var(--brand);}',
      '.ktt-card-title{font-weight:700;font-size:.9rem;color:var(--text-main);}',
      '.ktt-card-desc{font-size:.76rem;color:var(--text-muted);line-height:1.4;flex:1;}',
      '@media(max-width:680px){.ktt-repurpose-bar{grid-template-columns:1fr;}}'
    ].join('');
    document.head.appendChild(st);
  }

  function applyDocState({ mode, title, nextPages, stylePreset }) {
    if (typeof createNewDocument !== 'function') return false;
    createNewDocument(mode);
    pages = nextPages;
    activePageIndex = 0;
    const titleEl = document.getElementById('docTitle');
    if (titleEl && title) titleEl.value = title;
    if (mode === 'word' && stylePreset) {
      document.body.dataset.wordStylePreset = stylePreset;
    } else if (mode === 'ppt') {
      delete document.body.dataset.wordStylePreset;
    }
    if (typeof renderPages === 'function') renderPages();
    if (typeof autoFitOnNarrowViewport === 'function') autoFitOnNarrowViewport();
    if (typeof resetHistory === 'function') resetHistory();
    if (typeof scheduleAutosave === 'function') scheduleAutosave();
    return true;
  }

  function applyTemplate(templateId) {
    const tpl = getAllTemplates().find((t) => t.id === templateId);
    if (!tpl) return false;
    const isSlide = tpl.mode === 'ppt';
    const nextPages = tpl.pages.map((p) => ({
      html: p.html || '',
      isSlide,
      theme: isSlide ? (p.theme || tpl.theme || 'clean') : 'clean',
      drawing: null,
      boxes: Array.isArray(p.boxes) ? p.boxes.map((b) => Object.assign({}, b)) : [],
      images: Array.isArray(p.images) ? p.images.map((im) => Object.assign({}, im)) : [],
      notes: p.notes || '',
      pageSetup: isSlide ? undefined : (p.pageSetup ? Object.assign({}, p.pageSetup) : { size: 'A4', orientation: 'portrait' })
    }));
    const ok = applyDocState({
      mode: tpl.mode,
      title: tpl.title,
      nextPages,
      stylePreset: tpl.preset
    });
    if (ok) {
      closeModal();
      if (typeof showToast === 'function') showToast(`Applied template "${tpl.title}"`);
    }
    return ok;
  }

  function sanitizeInlineImgHtml(imgEl) {
    const rawSrc = (imgEl && imgEl.getAttribute('src')) || '';
    if (!/^(https?:\/\/|data:image\/(png|jpe?g|webp|gif);base64,|blob:)/i.test(rawSrc)) return '';
    const alt = esc((imgEl && imgEl.getAttribute('alt')) || 'Image');
    return `<img src="${esc(rawSrc)}" alt="${alt}" style="max-width:100%;max-height:260px;height:auto;border-radius:6px;display:block;margin:8px auto;" />`;
  }

  function extractNodesIntoSection(nodes, pushSection, getCurrent) {
    Array.from(nodes || []).forEach((el) => {
      const tag = el.tagName;
      if (/^H[1-3]$/.test(tag)) {
        const cur = getCurrent();
        if (cur.heading || cur.items.length || cur.tables.length || cur.images.length || cur.cols.length) pushSection();
        getCurrent().heading = norm(el.textContent);
      } else if (tag === 'TABLE') {
        getCurrent().tables.push(el.outerHTML);
      } else if (tag === 'IMG') {
        const h = sanitizeInlineImgHtml(el);
        if (h) getCurrent().images.push(h);
      } else if (tag === 'UL' || tag === 'OL') {
        Array.from(el.querySelectorAll('li')).forEach((li) => {
          const txt = norm(li.textContent);
          if (txt) getCurrent().items.push(txt);
        });
      } else if (tag === 'DIV' && (el.classList.contains('kt-cols') || el.style.display === 'grid') && el.children.length === 2) {
        const leftTxt = norm(el.children[0].textContent);
        const rightTxt = norm(el.children[1].textContent);
        if (leftTxt || rightTxt) getCurrent().cols.push([leftTxt, rightTxt]);
      } else if (tag === 'DIV' && !el.classList.contains('kt-callout') &&
                 el.querySelector('h1,h2,h3,p,ul,ol,table,div,blockquote,img')) {
        extractNodesIntoSection(el.children, pushSection, getCurrent);
      } else {
        Array.from(el.querySelectorAll ? el.querySelectorAll('img') : []).forEach((im) => {
          const h = sanitizeInlineImgHtml(im);
          if (h) getCurrent().images.push(h);
        });
        const txt = norm(el.textContent);
        if (txt) getCurrent().items.push(txt);
      }
    });
  }

  function extractStructuredSectionsFromPages(srcPages) {
    const sections = [];
    let current = { heading: '', items: [], tables: [], images: [], floatImages: [], cols: [], notes: [] };
    const pushCurrent = () => {
      if (current.heading || current.items.length || current.tables.length || current.images.length || current.floatImages.length || current.cols.length) {
        sections.push(current);
      }
      current = { heading: '', items: [], tables: [], images: [], floatImages: [], cols: [], notes: [] };
    };
    const getCurrent = () => current;

    srcPages.forEach((p) => {
      if (Array.isArray(p.images) && p.images.length) {
        p.images.forEach((im) => { if (im && im.src) current.floatImages.push(Object.assign({}, im)); });
      }
      const fragments = [p.html || ''];
      if (Array.isArray(p.boxes)) {
        p.boxes.forEach((b) => { if (b && b.html) fragments.push(b.html); });
      }
      fragments.forEach((frag) => {
        if (!frag) return;
        const box = document.createElement('div');
        box.innerHTML = frag;
        const children = Array.from(box.children);
        if (!children.length && norm(box.textContent)) {
          current.items.push(norm(box.textContent));
          return;
        }
        extractNodesIntoSection(children, pushCurrent, getCurrent);
      });
    });
    pushCurrent();
    return sections;
  }

  function shortenBullet(txt, maxLen = 140) {
    if (txt.length <= maxLen) return txt;
    return txt.slice(0, maxLen - 1).trimEnd() + '…';
  }

  function repurposeWordToPpt(theme = 'indigo') {
    if (typeof syncAllEditablesToState === 'function') syncAllEditablesToState();
    const src = Array.isArray(pages) ? pages.filter((p) => !p.isSlide) : [];
    const targetSrc = src.length ? src : (Array.isArray(pages) ? pages : []);
    if (!targetSrc.length) {
      if (typeof showToast === 'function') showToast('Open or create a Word/PDF document first');
      return false;
    }

    const rawTitle = norm((document.getElementById('docTitle') || {}).value) || 'Repurposed Presentation';
    const sections = extractStructuredSectionsFromPages(targetSrc);
    if (!sections.length) {
      if (typeof showToast === 'function') showToast('Add some text to your document before repurposing');
      return false;
    }
    const deckTitle = (sections[0] && sections[0].heading) ? sections[0].heading : rawTitle;

    const slides = [];
    slides.push({
      html: `<h1>${esc(deckTitle)}</h1><p>Executive Slide Deck · Repurposed from ${esc(rawTitle)}</p>`,
      notes: 'Generated locally from active Word document.',
      theme
    });

    const contentSections = sections.filter((s, i) => !(i === 0 && s.heading === deckTitle && !s.items.length && !s.tables.length));
    const agendaTitles = contentSections.map((s) => s.heading).filter(Boolean).slice(0, 6);
    if (agendaTitles.length >= 2) {
      slides.push({
        html: `<h1>Agenda</h1><ul>${agendaTitles.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`,
        notes: 'Overview of document sections.',
        theme
      });
    }

    contentSections.forEach((sec, idx) => {
      const heading = sec.heading || `Section ${idx + 1}`;
      const bullets = sec.items;
      const hasMedia = sec.tables.length || sec.images.length || sec.floatImages.length || sec.cols.length;
      for (let i = 0; i < Math.max(1, bullets.length); i += 5) {
        const chunk = bullets.slice(i, i + 5);
        if (!chunk.length && hasMedia) break;
        const suffix = i > 0 ? ' (cont.)' : '';
        const listHtml = chunk.length
          ? `<ul>${chunk.map((b) => `<li>${esc(shortenBullet(b))}</li>`).join('')}</ul>`
          : '<p>Key section summary.</p>';
        slides.push({
          html: `<h1>${esc(heading + suffix)}</h1>${listHtml}`,
          notes: chunk.join('\n'),
          theme
        });
      }
      sec.cols.forEach(([left, right]) => {
        slides.push({
          html: `<h1>${esc(heading)}</h1><div class="kt-cols" style="display:grid;grid-template-columns:1fr 1fr;gap:16px;"><div class="kt-callout">${esc(left)}</div><div class="kt-callout">${esc(right)}</div></div>`,
          notes: `${left}\n---\n${right}`,
          theme
        });
      });
      sec.tables.forEach((tblHtml, tIdx) => {
        slides.push({
          html: `<h1>${esc(heading)}${sec.tables.length > 1 ? ` (Table ${tIdx + 1})` : ''}</h1>${tblHtml}`,
          notes: `Table extracted from "${heading}".`,
          theme
        });
      });
      sec.images.forEach((imgHtml, imgIdx) => {
        slides.push({
          html: `<h1>${esc(heading)}${sec.images.length > 1 ? ` (Visual ${imgIdx + 1})` : ''}</h1><p style="text-align:center;">${imgHtml}</p>`,
          notes: `Visual extracted from "${heading}".`,
          theme
        });
      });
      if (sec.floatImages.length) {
        slides.push({
          html: `<h1>${esc(heading)} (Visuals)</h1><p>Preserved floating image(s) from document.</p>`,
          images: sec.floatImages,
          notes: `Floating images from "${heading}".`,
          theme
        });
      }
    });

    slides.push({
      html: `<h1>Key Takeaway</h1><div class="kt-callout"><strong>Summary:</strong> ${esc(deckTitle)} — ${contentSections.length} section(s) distilled into ${slides.length + 1} slides.</div>`,
      notes: 'Closing summary slide.',
      theme
    });

    const nextPages = slides.map((s) => ({
      html: s.html,
      isSlide: true,
      theme: s.theme || 'indigo',
      drawing: null,
      boxes: [],
      images: Array.isArray(s.images) ? s.images : [],
      notes: s.notes || ''
    }));

    const ok = applyDocState({
      mode: 'ppt',
      title: `${rawTitle} (Deck)`,
      nextPages
    });
    if (ok) {
      closeModal();
      if (typeof showToast === 'function') showToast(`Repurposed into ${nextPages.length} slides`);
    }
    return ok;
  }

  function repurposePptToWord(stylePreset = 'executive-memo') {
    if (typeof syncAllEditablesToState === 'function') syncAllEditablesToState();
    const src = Array.isArray(pages) ? pages : [];
    if (!src.length) {
      if (typeof showToast === 'function') showToast('Open or create a PowerPoint deck first');
      return false;
    }

    const rawTitle = norm((document.getElementById('docTitle') || {}).value) || 'Presentation Brief';
    const summaryRows = [];
    const bodySections = [];

    src.forEach((p, idx) => {
      const box = document.createElement('div');
      box.innerHTML = p.html || '';
      const headingEl = box.querySelector('h1,h2,h3');
      const slideTitle = norm(headingEl ? headingEl.textContent : '') || `Slide ${idx + 1}`;
      if (headingEl) headingEl.remove();

      const bullets = [];
      const tables = [];
      const inlineImgs = [];
      const colLayouts = [];
      const collectEls = (nodes) => {
        Array.from(nodes || []).forEach((el) => {
          if (el.tagName === 'TABLE') {
            tables.push(el.outerHTML);
          } else if (el.tagName === 'IMG') {
            const h = sanitizeInlineImgHtml(el);
            if (h) inlineImgs.push(h);
          } else if (el.tagName === 'UL' || el.tagName === 'OL') {
            Array.from(el.querySelectorAll('li')).forEach((li) => {
              const t = norm(li.textContent);
              if (t) bullets.push(t);
            });
          } else if (el.tagName === 'DIV' && (el.classList.contains('kt-cols') || el.style.display === 'grid') && el.children.length === 2) {
            colLayouts.push([norm(el.children[0].textContent), norm(el.children[1].textContent)]);
          } else if (el.tagName === 'DIV' && !el.classList.contains('kt-callout') &&
                     el.querySelector('h1,h2,h3,p,ul,ol,table,div,blockquote,img')) {
            collectEls(el.children);
          } else {
            Array.from(el.querySelectorAll ? el.querySelectorAll('img') : []).forEach((im) => {
              const h = sanitizeInlineImgHtml(im);
              if (h) inlineImgs.push(h);
            });
            const t = norm(el.textContent);
            if (t) bullets.push(t);
          }
        });
      };
      collectEls(box.children);
      if (Array.isArray(p.boxes)) {
        p.boxes.forEach((b) => {
          if (!b || !b.html) return;
          const fb = document.createElement('div');
          fb.innerHTML = b.html;
          if (fb.children.length) collectEls(fb.children);
          else if (norm(fb.textContent)) bullets.push(norm(fb.textContent));
        });
      }

      const firstPoint = bullets[0] || (p.notes ? norm(p.notes) : 'Visual / table slide');
      summaryRows.push(`<tr><td>${idx + 1}</td><td>${esc(slideTitle)}</td><td>${esc(shortenBullet(firstPoint, 90))}</td></tr>`);

      let secHtml = `<h2>${idx + 1}. ${esc(slideTitle)}</h2>`;
      if (bullets.length) {
        secHtml += `<ul>${bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>`;
      }
      if (colLayouts.length) {
        colLayouts.forEach(([l, r]) => {
          secHtml += `<table><tbody><tr><td style="width:50%;vertical-align:top;">${esc(l)}</td><td style="width:50%;vertical-align:top;">${esc(r)}</td></tr></tbody></table>`;
        });
      }
      if (tables.length) {
        secHtml += tables.join('');
      }
      if (inlineImgs.length) {
        secHtml += inlineImgs.map((h) => `<p style="text-align:center;">${h}</p>`).join('');
      }
      if (Array.isArray(p.images) && p.images.length) {
        p.images.forEach((im) => {
          if (im && im.src && /^(https?:\/\/|data:image\/(png|jpe?g|webp|gif);base64,|blob:)/i.test(im.src)) {
            secHtml += `<p style="text-align:center;"><img src="${esc(im.src)}" alt="${esc(im.alt || 'Slide image')}" style="max-width:480px;width:100%;height:auto;border-radius:6px;" /></p>`;
          }
        });
      }
      if (norm(p.notes)) {
        secHtml += `<div class="kt-callout"><strong>Speaker Notes:</strong> ${esc(norm(p.notes))}</div>`;
      }
      bodySections.push(secHtml);
    });

    const docHtml =
      `<h1>${esc(rawTitle)} — Executive Brief</h1>` +
      `<div class="kt-callout"><strong>Overview:</strong> Structured Word brief generated from ${src.length} presentation slide(s).</div>` +
      `<h2>Slide Summary Matrix</h2>` +
      `<table><thead><tr><th>#</th><th>Slide Topic</th><th>Key Point</th></tr></thead><tbody>${summaryRows.join('')}</tbody></table>` +
      bodySections.join('');

    const ok = applyDocState({
      mode: 'word',
      title: `${rawTitle} (Brief)`,
      nextPages: [{
        html: docHtml,
        isSlide: false,
        theme: 'clean',
        drawing: null,
        boxes: [],
        pageSetup: { size: 'A4', orientation: 'portrait' }
      }],
      stylePreset
    });
    if (ok) {
      closeModal();
      if (typeof showToast === 'function') showToast(`Repurposed ${src.length} slide(s) into Word brief`);
    }
    return ok;
  }

  function renderGrid(filterMode = activeFilterMode) {
    activeFilterMode = filterMode || 'all';
    const grid = document.getElementById('kttTemplateGrid');
    if (!grid) return;
    const all = getAllTemplates();
    const list = activeFilterMode === 'all'
      ? all
      : activeFilterMode === 'custom'
        ? all.filter((t) => !!t.custom)
        : all.filter((t) => t.mode === activeFilterMode);
    if (!list.length) {
      grid.innerHTML = '<div style="grid-column:1/-1;padding:18px;text-align:center;color:var(--text-muted);font-size:.82rem;">No templates in this category yet.</div>';
      return;
    }
    grid.innerHTML = list.map((t) => `
      <div class="ktt-card">
        <div class="ktt-mini-preview ${t.mode === 'ppt' ? 'is-ppt' : 'is-word'}" aria-hidden="true">
          <div class="ktt-mini-bar"></div>
          <div class="ktt-mini-lines"><span></span><span></span><span style="width:68%;"></span></div>
        </div>
        <span class="ktt-badge">${esc(t.badge)}</span>
        <div class="ktt-card-title">${esc(t.title)}</div>
        <div class="ktt-card-desc">${esc(t.desc)}</div>
        <div style="display:flex;gap:6px;">
          <button type="button" class="btn btn-sm btn-primary" style="flex:1;" data-ktt-apply="${esc(t.id)}">Use Template</button>
          ${t.custom ? `<button type="button" class="btn btn-sm" style="color:var(--danger,#dc2626);" data-ktt-del="${esc(t.id)}" title="Delete template">✕</button>` : ''}
        </div>
      </div>
    `).join('');
    grid.querySelectorAll('[data-ktt-apply]').forEach((btn) => {
      btn.addEventListener('click', () => applyTemplate(btn.getAttribute('data-ktt-apply')));
    });
    grid.querySelectorAll('[data-ktt-del]').forEach((btn) => {
      btn.addEventListener('click', () => deleteUserTemplate(btn.getAttribute('data-ktt-del')));
    });
  }

  function ensureModal() {
    ensureStyles();
    let modal = document.getElementById('ktTemplatesModal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'ktTemplatesModal';
    modal.className = 'modal-backdrop';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Template Gallery and Smart Repurposer');
    modal.innerHTML = [
      '<div class="modal-card">',
      '  <div class="ktt-header">',
      '    <div><h2 style="margin:0;font-size:1.05rem;">Template Gallery &amp; Smart Repurpose</h2>',
      '    <div class="ktt-sub">Start from curated Word/PPT templates or convert your open document in 1 click (100% offline).</div></div>',
      '    <button type="button" class="btn btn-icon" id="kttCloseBtn" aria-label="Close"><i data-lucide="x" size="16"></i></button>',
      '  </div>',
      '  <div class="ktt-repurpose-bar">',
      '    <div class="ktt-rep-card">',
      '      <h3>Word / PDF &rarr; Slide Deck</h3>',
      '      <p>Turns headings, bullets &amp; tables from the active document into a structured deck with speaker notes.</p>',
      '      <div class="ktt-rep-controls">',
      '        <select id="kttThemeSelect" class="input-sm" aria-label="Target slide theme">',
      '          <option value="indigo">Theme: Indigo</option><option value="midnight">Theme: Midnight</option>',
      '          <option value="emerald">Theme: Emerald</option><option value="clean">Theme: Clean</option>',
      '          <option value="sunset">Theme: Sunset</option><option value="cream">Theme: Cream</option>',
      '        </select>',
      '        <button type="button" class="btn btn-sm btn-ppt" id="kttWordToPptBtn">Repurpose to Slides</button>',
      '      </div>',
      '    </div>',
      '    <div class="ktt-rep-card">',
      '      <h3>Slide Deck &rarr; Word Brief</h3>',
      '      <p>Distills slide titles, tables &amp; speaker notes into an executive A4 Word report.</p>',
      '      <div class="ktt-rep-controls">',
      '        <select id="kttPresetSelect" class="input-sm" aria-label="Target Word preset">',
      '          <option value="executive-memo">Preset: Executive Memo</option>',
      '          <option value="clean-report">Preset: Clean Report</option>',
      '          <option value="academic-ieee">Preset: Academic / IEEE</option>',
      '          <option value="classic-letter">Preset: Classic Letter</option>',
      '        </select>',
      '        <button type="button" class="btn btn-sm btn-word" id="kttPptToWordBtn">Repurpose to Word</button>',
      '      </div>',
      '    </div>',
      '  </div>',
      '  <div class="ktt-filter-row">',
      '    <strong style="font-size:.84rem;">Starter &amp; Custom Templates</strong>',
      '    <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">',
      '      <input type="text" id="kttSaveName" class="input-sm" placeholder="New template name…" style="width:150px;" aria-label="Custom template name" />',
      '      <button type="button" class="btn btn-sm" id="kttSaveBtn">Save Current</button>',
      '      <div class="ktt-tabs" role="tablist">',
      '        <button type="button" class="ktt-tab active" data-ktt-filter="all">All</button>',
      '        <button type="button" class="ktt-tab" data-ktt-filter="word">Word</button>',
      '        <button type="button" class="ktt-tab" data-ktt-filter="ppt">PowerPoint</button>',
      '        <button type="button" class="ktt-tab" data-ktt-filter="custom">Custom</button>',
      '      </div>',
      '    </div>',
      '  </div>',
      '  <div class="ktt-grid" id="kttTemplateGrid"></div>',
      '</div>'
    ].join('');
    document.body.appendChild(modal);

    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal.classList.contains('open')) closeModal();
    });
    modal.querySelector('#kttCloseBtn').addEventListener('click', closeModal);
    modal.querySelector('#kttWordToPptBtn').addEventListener('click', () => {
      repurposeWordToPpt(modal.querySelector('#kttThemeSelect').value);
    });
    modal.querySelector('#kttPptToWordBtn').addEventListener('click', () => {
      repurposePptToWord(modal.querySelector('#kttPresetSelect').value);
    });
    modal.querySelector('#kttSaveBtn').addEventListener('click', () => {
      const inp = modal.querySelector('#kttSaveName');
      if (saveCurrentAsTemplate(inp ? inp.value : '') && inp) inp.value = '';
    });
    modal.querySelectorAll('[data-ktt-filter]').forEach((tab) => {
      tab.addEventListener('click', () => {
        modal.querySelectorAll('[data-ktt-filter]').forEach((b) => b.classList.remove('active'));
        tab.classList.add('active');
        renderGrid(tab.getAttribute('data-ktt-filter'));
      });
    });

    renderGrid('all');
    if (typeof refreshIcons === 'function') refreshIcons();
    return modal;
  }

  function openModal() {
    const modal = ensureModal();
    renderGrid(activeFilterMode);
    modal.classList.add('open');
  }

  function closeModal() {
    const modal = document.getElementById('ktTemplatesModal');
    if (modal) modal.classList.remove('open');
  }

  function registerPaletteCommands() {
    const prev = window.buildPaletteCommands;
    if (typeof prev !== 'function' || prev.__ktTemplatesWrapped) return;
    const wrapped = function () {
      prev.apply(this, arguments);
      if (typeof paletteItems === 'undefined' || !Array.isArray(paletteItems)) return;
      const entries = [
        { label: 'Open Template Gallery & Smart Repurpose', kbd: '', run: openModal },
        { label: 'Repurpose Active Word Doc to Slide Deck', kbd: '', run: () => repurposeWordToPpt('indigo') },
        { label: 'Repurpose Active Slide Deck to Word Brief', kbd: '', run: () => repurposePptToWord('executive-memo') }
      ];
      entries.forEach((item) => {
        if (!paletteItems.some((p) => p && p.label === item.label)) paletteItems.push(item);
      });
    };
    wrapped.__ktTemplatesWrapped = true;
    window.buildPaletteCommands = wrapped;
  }

  window.KaakithamTemplates = {
    openModal,
    closeModal,
    applyTemplate,
    saveCurrentAsTemplate,
    deleteUserTemplate,
    repurposeWordToPpt,
    repurposePptToWord,
    listTemplates: () => getAllTemplates().map(({ id, mode, title, badge, custom }) => ({ id, mode, title, badge, custom: !!custom }))
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', registerPaletteCommands);
  } else {
    registerPaletteCommands();
  }
})();