(function (global) {
  let overlay = null;
  let pillBtn = null;
  let lastBuffer = null;
  let lastName = "";
  let useSavedBreaks = true;

  function ensureUi() {
    if (overlay) return overlay;

    overlay = document.createElement("div");
    overlay.id = "kkt-docx-fidelity-overlay";
    overlay.style.cssText = "position:fixed;inset:0;z-index:100001;background:#e5e7eb;display:none;flex-direction:column;";

    const bar = document.createElement("div");
    bar.style.cssText = "display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;padding:10px 18px;background:#1e3a8a;color:#fff;font-family:Inter,Aptos,Segoe UI,sans-serif;font-size:14px;";

    const label = document.createElement("span");
    label.id = "kkt-docx-title";
    label.textContent = "Kaakitham Exact DOCX View";

    const controls = document.createElement("div");
    controls.style.cssText = "display:flex;align-items:center;gap:12px;";

    const brkLabel = document.createElement("label");
    brkLabel.style.cssText = "display:flex;align-items:center;gap:6px;cursor:pointer;font-size:13px;";
    const brkChk = document.createElement("input");
    brkChk.type = "checkbox";
    brkChk.checked = useSavedBreaks;
    brkChk.onchange = () => {
      useSavedBreaks = brkChk.checked;
      if (lastBuffer) renderLast();
    };
    brkLabel.appendChild(brkChk);
    brkLabel.appendChild(document.createTextNode("Use Word saved page breaks"));

    const openBtn = document.createElement("button");
    openBtn.type = "button";
    openBtn.textContent = "Open .docx";
    openBtn.style.cssText = "padding:6px 12px;border:1px solid rgba(255,255,255,0.4);border-radius:6px;background:transparent;color:#fff;cursor:pointer;font-weight:600;";
    openBtn.onclick = openPicker;

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.textContent = "Back to Editor (Esc)";
    closeBtn.style.cssText = "padding:6px 12px;border:0;border-radius:6px;background:#2563eb;color:#fff;cursor:pointer;font-weight:600;";
    closeBtn.onclick = () => { overlay.style.display = "none"; };

    controls.appendChild(brkLabel);
    controls.appendChild(openBtn);
    controls.appendChild(closeBtn);
    bar.appendChild(label);
    bar.appendChild(controls);

    const body = document.createElement("div");
    body.id = "kkt-docx-body";
    body.style.cssText = "flex:1;overflow:auto;padding:20px;width:100%;box-sizing:border-box;";

    overlay.appendChild(bar);
    overlay.appendChild(body);
    document.body.appendChild(overlay);

    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && overlay.style.display === "flex") overlay.style.display = "none";
    });
    return overlay;
  }

  function ensurePill() {
    if (pillBtn || !document.body) return;
    pillBtn = document.createElement("button");
    pillBtn.id = "kkt-docx-pill";
    pillBtn.type = "button";
    pillBtn.textContent = "Exact DOCX";
    pillBtn.title = "Open or view DOCX with exact Word formatting";
    pillBtn.style.cssText = "position:fixed;left:16px;bottom:42px;z-index:99998;padding:6px 12px;border:0;border-radius:999px;background:#1d4ed8;color:#fff;font-family:Inter,Segoe UI,sans-serif;font-size:12px;font-weight:600;box-shadow:0 3px 10px rgba(0,0,0,0.2);cursor:pointer;";
    pillBtn.onclick = () => {
      if (lastBuffer) {
        ensureUi();
        overlay.style.display = "flex";
      } else {
        openPicker();
      }
    };
    document.body.appendChild(pillBtn);
  }

  function openPicker() {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = ".docx";
    inp.style.display = "none";
    inp.addEventListener("change", (ev) => {
      handleFileList(ev.target.files, ev);
      setTimeout(() => inp.remove(), 1000);
    });
    document.body.appendChild(inp);
    inp.click();
  }

  async function renderLast() {
    const titleEl = document.getElementById("kkt-docx-title");
    const bodyEl = document.getElementById("kkt-docx-body");
    titleEl.textContent = `Rendering ${lastName}...`;
    try {
      const res = await global.KaakithamDocxFix.importDocxFixed(lastBuffer, bodyEl, { useSavedBreaks });
      titleEl.textContent = `${lastName} — ${res.pageCount} pages, ${res.wordCount} words (${res.pageSizePx.w}\u00d7${res.pageSizePx.h}px)`;
    } catch (err) {
      console.error("Exact DOCX render failed:", err);
      titleEl.textContent = `Render error: ${err.message || err}`;
    }
  }

  async function handleFileList(files, ev) {
    if (!files || !files.length) return;
    const docxFile = Array.from(files).find((f) => /\.docx$/i.test(f.name));
    if (!docxFile) return;
    if (ev && ev.__kktDocxHandled) return;
    if (ev) ev.__kktDocxHandled = true;

    if (!global.KaakithamDocxFix || typeof JSZip === "undefined") {
      console.warn("KaakithamDocxFix or JSZip is not loaded yet.");
      return;
    }

    ensureUi();
    overlay.style.display = "flex";
    lastName = docxFile.name;
    lastBuffer = await docxFile.arrayBuffer();
    await renderLast();
  }

  // Catch attached inputs
  document.addEventListener("change", (e) => {
    const t = e.target;
    if (t && t.tagName === "INPUT" && t.type === "file") handleFileList(t.files, e);
  }, true);

  // Catch drag-and-drop
  document.addEventListener("drop", (e) => {
    if (e.dataTransfer && e.dataTransfer.files) handleFileList(e.dataTransfer.files, e);
  }, true);

  // Catch detached inputs (created with document.createElement("input") and never appended)
  const prevClick = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function () {
    if (this && this.type === "file" && !this.__kktDocxBound) {
      this.__kktDocxBound = true;
      this.addEventListener("change", (ev) => handleFileList(this.files, ev));
    }
    return prevClick.apply(this, arguments);
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", ensurePill);
  } else {
    ensurePill();
  }
})(window);