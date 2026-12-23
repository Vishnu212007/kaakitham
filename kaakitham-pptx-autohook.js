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

  let lastOpenKey = "";
  let lastOpenAt = 0;

  function installOpenDedupe() {
    const ws = global.KaakithamPptWorkspace;
    if (!ws || typeof ws.openPptxInWorkspace !== "function" || ws.openPptxInWorkspace.__kktAutohookDeduped) return;
    const origOpen = ws.openPptxInWorkspace;
    const wrapped = function (bufOrFile, fileName) {
      const size = bufOrFile && typeof bufOrFile.byteLength === "number"
        ? bufOrFile.byteLength
        : (bufOrFile && typeof bufOrFile.size === "number" ? bufOrFile.size : 0);
      const key = `${String(fileName || "")}::${size}`;
      const now = Date.now();
      if (key === lastOpenKey && (now - lastOpenAt) < 600) {
        return Promise.resolve();
      }
      lastOpenKey = key;
      lastOpenAt = now;
      return origOpen.apply(this, arguments);
    };
    wrapped.__kktAutohookDeduped = true;
    ws.openPptxInWorkspace = wrapped;
  }

  async function handleFileList(files, ev) {
    if (!files || !files.length) return;
    const pptxFile = Array.from(files).find((f) => /\.pptx$/i.test(f.name));
    if (!pptxFile) return;
    if (ev && ev.__kktPptWsHandled) return;
    if (ev) ev.__kktPptWsHandled = true;
    installOpenDedupe();
    if (!global.KaakithamPptWorkspace || typeof global.KaakithamPptWorkspace.openPptxInWorkspace !== "function" || typeof JSZip === "undefined") return;

    try {
      const buf = await pptxFile.arrayBuffer();
      setTimeout(() => {
        if (global.KaakithamPptWorkspace && typeof global.KaakithamPptWorkspace.openPptxInWorkspace === "function") {
          global.KaakithamPptWorkspace.openPptxInWorkspace(buf, pptxFile.name);
        }
      }, 120);
    } catch (err) {
      console.warn("[Kaakitham PPTX Autohook] Could not read file:", err);
    }
  }

  const OPEN_INPUT_IDS = new Set(["openPptInput", "anyFileInput"]);

  document.addEventListener("change", (e) => {
    const t = e.target;
    if (t && t.tagName === "INPUT" && t.type === "file" && OPEN_INPUT_IDS.has(t.id)) {
      handleFileList(t.files, e);
    }
  }, true);

  document.addEventListener("drop", (e) => {
    if (e.target && e.target.closest && e.target.closest("#studioHub")) return;
    if (e.dataTransfer && e.dataTransfer.files) handleFileList(e.dataTransfer.files, e);
  }, true);

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => { ensurePill(); installOpenDedupe(); });
  } else {
    ensurePill();
    installOpenDedupe();
  }
})(window);