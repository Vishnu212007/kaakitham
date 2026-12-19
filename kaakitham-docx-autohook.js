(function (global) {
  let pillBtn = null;

  function ensurePill() {
    if (pillBtn || !document.body) return;
    pillBtn = document.createElement("button");
    pillBtn.id = "kkt-docx-pill";
    pillBtn.type = "button";
    pillBtn.textContent = "Word Workspace";
    pillBtn.title = "Open or edit DOCX with exact MS Word layout inside the workspace";
    pillBtn.style.cssText = [
      "position:fixed", "left:calc(50% - 62px)", "bottom:3px", "z-index:99990",
      "height:22px", "padding:0 11px", "border:0", "border-radius:999px",
      "background:#1d4ed8", "color:#fff",
      "font-family:Inter,Segoe UI,sans-serif", "font-size:11px", "font-weight:600",
      "box-shadow:0 1px 6px rgba(0,0,0,0.22)", "cursor:pointer", "line-height:22px"
    ].join(";");
    pillBtn.onclick = () => {
      if (global.KaakithamWordWorkspace) {
        global.KaakithamWordWorkspace.reShowWorkspace();
      }
    };
    document.body.appendChild(pillBtn);
  }

  async function handleFileList(files, ev) {
    if (!files || !files.length) return;
    const docxFile = Array.from(files).find((f) => /\.docx$/i.test(f.name));
    if (!docxFile) return;
    if (ev && ev.__kktDocxWsHandled) return;
    if (ev) ev.__kktDocxWsHandled = true;

    if (!global.KaakithamWordWorkspace || typeof JSZip === "undefined") return;
    const buf = await docxFile.arrayBuffer();
    // Slight delay lets Kaakitham finish switching tabs before we mount cleanly inside center pane
    setTimeout(() => {
      global.KaakithamWordWorkspace.openDocxInWorkspace(buf, docxFile.name);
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
    if (this && this.type === "file" && !this.__kktDocxWsBound) {
      this.__kktDocxWsBound = true;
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