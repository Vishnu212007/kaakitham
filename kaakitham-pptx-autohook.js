(function (global) {
  let overlay = null;
  let pillBtn = null;
  let lastBuffer = null;
  let lastName = "";

  function ensureUi() {
    if (overlay) return overlay;

    overlay = document.createElement("div");
    overlay.id = "kkt-pptx-fidelity-overlay";
    overlay.style.cssText = "position:fixed;inset:0;z-index:100000;background:#e5e7eb;display:none;flex-direction:column;";

    const bar = document.createElement("div");
    bar.style.cssText = "display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;padding:10px 18px;background:#111827;color:#fff;font-family:Inter,Aptos,Segoe UI,sans-serif;font-size:14px;";

    const label = document.createElement("span");
    label.id = "kkt-fidelity-title";
    label.textContent = "Kaakitham Exact PPTX View";

    const controls = document.createElement("div");
    controls.style.cssText = "display:flex;align-items:center;gap:10px;";

    const openBtn = document.createElement("button");
    openBtn.type = "button";
    openBtn.textContent = "Open .pptx";
    openBtn.style.cssText = "padding:6px 12px;border:1px solid rgba(255,255,255,0.35);border-radius:6px;background:transparent;color:#fff;cursor:pointer;font-weight:600;";
    openBtn.onclick = openPicker;

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.textContent = "Back to Editor (Esc)";
    closeBtn.style.cssText = "padding:6px 12px;border:0;border-radius:6px;background:#0f9ed5;color:#fff;cursor:pointer;font-weight:600;";
    closeBtn.onclick = () => { overlay.style.display = "none"; };

    controls.appendChild(openBtn);
    controls.appendChild(closeBtn);
    bar.appendChild(label);
    bar.appendChild(controls);

    const body = document.createElement("div");
    body.id = "kkt-fidelity-body";
    body.style.cssText = "flex:1;overflow:auto;padding:24px;max-width:1120px;width:100%;margin:0 auto;box-sizing:border-box;";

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
    pillBtn.id = "kkt-pptx-pill";
    pillBtn.type = "button";
    pillBtn.textContent = "Exact PPTX";
    pillBtn.title = "Open or view PPTX with exact PowerPoint formatting";
    pillBtn.style.cssText = "position:fixed;left:114px;bottom:42px;z-index:99998;padding:6px 12px;border:0;border-radius:999px;background:#0284c7;color:#fff;font-family:Inter,Segoe UI,sans-serif;font-size:12px;font-weight:600;box-shadow:0 3px 10px rgba(0,0,0,0.2);cursor:pointer;";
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
    inp.accept = ".pptx";
    inp.style.display = "none";
    inp.addEventListener("change", (ev) => {
      handleFileList(ev.target.files, ev);
      setTimeout(() => inp.remove(), 1000);
    });
    document.body.appendChild(inp);
    inp.click();
  }

  async function renderLast() {
    const titleEl = document.getElementById("kkt-fidelity-title");
    const bodyEl = document.getElementById("kkt-fidelity-body");
    titleEl.textContent = `Rendering ${lastName}...`;
    try {
      const res = await global.KaakithamPptxFix.importPptxFixed(lastBuffer, bodyEl);
      titleEl.textContent = `${lastName} — ${res.slideCount} slides (${res.slideW}\u00d7${res.slideH}px)`;
    } catch (err) {
      console.error("Exact PPTX render failed:", err);
      titleEl.textContent = `Render error: ${err.message || err}`;
    }
  }

  async function handleFileList(files, ev) {
    if (!files || !files.length) return;
    const pptxFile = Array.from(files).find((f) => /\.pptx$/i.test(f.name));
    if (!pptxFile) return;
    if (ev && ev.__kktPptxHandled) return;
    if (ev) ev.__kktPptxHandled = true;

    if (!global.KaakithamPptxFix || typeof JSZip === "undefined") {
      console.warn("KaakithamPptxFix or JSZip is not loaded yet.");
      return;
    }

    ensureUi();
    overlay.style.display = "flex";
    lastName = pptxFile.name;
    lastBuffer = await pptxFile.arrayBuffer();
    await renderLast();
  }

  document.addEventListener("change", (e) => {
    const t = e.target;
    if (t && t.tagName === "INPUT" && t.type === "file") handleFileList(t.files, e);
  }, true);

  document.addEventListener("drop", (e) => {
    if (e.dataTransfer && e.dataTransfer.files) handleFileList(e.dataTransfer.files, e);
  }, true);

  const prevClick = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function () {
    if (this && this.type === "file" && !this.__kktPptxBound) {
      this.__kktPptxBound = true;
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