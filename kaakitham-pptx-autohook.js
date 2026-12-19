(function (global) {
  let pillBtn = null;

  function ensurePill() {
    if (pillBtn || !document.body) return;
    pillBtn = document.createElement("button");
    pillBtn.id = "kkt-pptx-pill";
    pillBtn.type = "button";
    pillBtn.textContent = "PPT Workspace";
    pillBtn.title = "Open or edit PPTX with exact PowerPoint layout inside the workspace";
    pillBtn.style.cssText = [
      "position:fixed", "left:calc(50% + 58px)", "bottom:3px", "z-index:99990",
      "height:22px", "padding:0 11px", "border:0", "border-radius:999px",
      "background:#0284c7", "color:#fff",
      "font-family:Inter,Segoe UI,sans-serif", "font-size:11px", "font-weight:600",
      "box-shadow:0 1px 6px rgba(0,0,0,0.22)", "cursor:pointer", "line-height:22px"
    ].join(";");
    pillBtn.onclick = () => {
      if (global.KaakithamPptWorkspace) global.KaakithamPptWorkspace.reShowWorkspace();
    };
    document.body.appendChild(pillBtn);
  }

  async function handleFileList(files, ev) {
    if (!files || !files.length) return;
    const pptxFile = Array.from(files).find((f) => /\.pptx$/i.test(f.name));
    if (!pptxFile) return;
    if (ev && ev.__kktPptWsHandled) return;
    if (ev) ev.__kktPptWsHandled = true;
    if (!global.KaakithamPptWorkspace || typeof JSZip === "undefined") return;

    const buf = await pptxFile.arrayBuffer();
    setTimeout(() => {
      global.KaakithamPptWorkspace.openPptxInWorkspace(buf, pptxFile.name);
    }, 120);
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
    if (this && this.type === "file" && !this.__kktPptWsBound) {
      this.__kktPptWsBound = true;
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