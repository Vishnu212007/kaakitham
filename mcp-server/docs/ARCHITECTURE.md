# Kaakitham Architecture & MCP Usage Guide

## 1. End-to-End Architecture

Kaakitham pairs a zero-backend **Progressive Web App (PWA)** hosted on static origins (such as GitHub Pages) with an optional stateless **Remote MCP Server** (`mcp-server/`, hosted on Render at `https://kaakitham.onrender.com/mcp`) for AI clients.

```text
+-----------------------------------+       Streamable HTTP (/mcp)       +-----------------------------------+
|  AI Clients                       | ---------------------------------> |  Kaakitham MCP Server (Render)    |
|  - Gemini Connectors              |   create_or_revise_word_document   |  https://kaakitham.onrender.com   |
|  - Claude Custom Connectors       |   create_or_revise_powerpoint      |  - In-memory file & state store   |
|  - VS Code Copilot (~/.copilot)   |   read_word_document               |  - DOWNLOAD_TTL_MINUTES (def: 60) |
+-----------------------------------+   read_presentation                |  - docx / pptxgenjs / pdfkit      |
                 |                      edit_presentation_slide          |  - SSRF-safe web browse / search  |
                 |  Download URL        export_presentation_pdf          +-----------------------------------+
                 |  (/download/:id)     regenerate_download_link                         |
                 v                                                                       |
+----------------------------------------------------------------------------------------+
|  User / Kaakitham Studio PWA (GitHub Pages: index.html + sw.js)                                         |
|  - Opens generated .docx / .pptx / .pdf directly in-browser for visual editing,                         |
|    Word Ultra (interactive ruler, KaTeX, footnotes, comments), PDF Studio, Video Compress, & Clipper    |
|  - Optional bridge: Online Browser & Web Clipper can call MCP /api/browse & /api/search                 |
+---------------------------------------------------------------------------------------------------------+
```

### Component Responsibilities

| Layer | Hosting | Role |
| --- | --- | --- |
| **Kaakitham Studio PWA** (`index.html`, `sw.js`, 18 `kaakitham-*.js` modules) | GitHub Pages / Netlify / Live Server | 100% client-side editing, Word Ultra, PDF Studio, ZIP, Video Compress, and offline caching via Service Worker (`CORE_ASSETS`). |
| **Kaakitham MCP Server** (`mcp-server/src/server.js`) | Render (`https://kaakitham.onrender.com/mcp`) | Packages AI-generated structures into `.docx`, `.pptx`, and `.pdf` buffers, holds short-lived in-memory downloads, and exposes SSRF-safe web browsing. |
| **AI Clients** (Gemini, Claude, VS Code Copilot) | Cloud / Local IDE | Draft content and invoke structured MCP tools (`create_or_revise_*`, `read_*`, `regenerate_download_link`) over Streamable HTTP. |

> **Isolation Note:** The remote MCP server never accesses documents already open in a user's browser tab. Users download the generated `.docx`/`.pptx` link (or base64) and open it in Kaakitham Studio, or pass `documentId`/`deckId`/`pptxBase64` to an MCP tool for targeted server-side revisions.

---

## 2. Client Setup (`https://kaakitham.onrender.com/mcp`)

- **Gemini**: **Connectors → + (Connect to an MCP server)** → `https://kaakitham.onrender.com/mcp`.
- **Claude**: **Settings → Plugins → Add custom connector** → URL `https://kaakitham.onrender.com/mcp`, name `Kaakitham MCP`.
- **VS Code Copilot** (`~/.copilot/mcp-config.json`):
  ```json
  {
    "mcpServers": {
      "kaakitham": {
        "type": "http",
        "url": "https://kaakitham.onrender.com/mcp"
      }
    }
  }
  ```

---

## 3. Environment Variables & Link Expiry (`DOWNLOAD_TTL_MINUTES`)

| Variable | Default | Purpose |
| --- | --- | --- |
| `DOWNLOAD_TTL_MINUTES` | `60` | Default download link lifetime in minutes (`1`–`10080`). Returned in every response as `downloadTtlMinutes` and `expiresAt`. |
| `FILE_TTL_HOURS` | unset | Legacy fallback (`1`–`72` hours) used only if `DOWNLOAD_TTL_MINUTES` is unset. |
| `PUBLIC_BASE_URL` | `http://localhost:$PORT` (or `https://$RENDER_EXTERNAL_HOSTNAME`) | Public origin/base path used to construct `/download/:id` links. |
| `ALLOWED_HOSTS` | hostname of `PUBLIC_BASE_URL` + `RENDER_EXTERNAL_HOSTNAME` | Comma-separated Host/Origin allowlist preventing DNS-rebinding. |
| `MCP_ACCESS_TOKEN` | unset | Optional static Bearer token checked via constant-time comparison. |

Callers can also override TTL per request with `ttlMinutes` (e.g. `120`) or extend an existing link without rebuilding content using **`regenerate_download_link`** (`{ fileId | deckId | documentId, ttlMinutes }`).

---

## 4. Full Creation vs. Targeted Revisions

### A. PowerPoint: Full Creation vs. `slideOperations`

**1. Create a rich deck (theme, `accentColor`, layouts, chart, table, image):**
```json
{
  "title": "Q4 Engineering Review",
  "theme": "midnight-slate",
  "accentColor": "#0D9488",
  "ttlMinutes": 90,
  "slides": [
    {
      "layout": "title",
      "title": "Q4 Engineering Review",
      "subtitle": "Performance, Reliability & MCP"
    },
    {
      "layout": "chart",
      "title": "Latency Reduction",
      "chart": {
        "type": "bar",
        "title": "p95 Response Time (ms)",
        "categories": ["Q1", "Q2", "Q3", "Q4"],
        "series": [{ "name": "API", "values": [240, 190, 145, 110] }]
      },
      "notes": "Highlight the 54% p95 drop."
    },
    {
      "layout": "table",
      "title": "Service SLOs",
      "table": {
        "headers": ["Service", "Target", "Actual"],
        "rows": [["PWA CDN", "99.9%", "99.98%"], ["MCP Builder", "99.5%", "99.91%"]]
      }
    },
    {
      "layout": "key-takeaway",
      "title": "Takeaway",
      "takeaway": "Targeted slide revisions cut round-trip payloads dramatically.",
      "bullets": ["Update single slides by deckId", "Export directly to PPTX or 16:9 PDF"]
    }
  ]
}
```

**2. Inspect stored deck (`read_presentation`) and revise one slide (`slideOperations`):**
```json
{
  "deckId": "<returned-deckId>"
}
```
```json
{
  "deckId": "<returned-deckId>",
  "slideOperations": [
    {
      "action": "update",
      "slideNumber": 2,
      "notes": "Updated notes: emphasize Q4 drop to 110ms."
    },
    {
      "action": "insert",
      "slideNumber": 4,
      "slide": {
        "layout": "callout",
        "title": "Next Quarter",
        "callout": "Expand automated MCP integration benchmarks."
      }
    }
  ]
}
```

### B. Word: Full Creation vs. `sectionOperations`

**1. Create a formatted Word document (headings, callouts, pipe tables):**
```json
{
  "title": "Platform Architecture Brief",
  "content": "# Overview\n\nKaakitham separates client-side editing from stateless MCP packaging.\n\n> [!NOTE] Links expire after 60 minutes by default via DOWNLOAD_TTL_MINUTES.\n\n## Endpoints\n\n| Endpoint | Method | Purpose |\n| --- | --- | --- |\n| /mcp | POST | Streamable HTTP JSON-RPC tools |\n| /download/:id | GET | Temporary binary download |"
}
```

**2. Inspect stored document (`read_word_document`) and patch one section (`sectionOperations`):**
```json
{
  "documentId": "<returned-documentId>"
}
```
```json
{
  "documentId": "<returned-documentId>",
  "sectionOperations": [
    {
      "heading": "Overview",
      "action": "append",
      "content": "- Verified Tamil and Hindi Unicode font hints in DOCX output."
    }
  ]
}
```

---

## 5. Token-Efficiency Comparison

| Approach | What the LLM Emits per Request | Typical Output Tokens (10-slide deck / 5-section doc) | Revision Cost (Edit 1 Slide or Section) | Failure Modes |
| --- | --- | --- | --- | --- |
| **Generating `python-pptx` / `python-docx` Scripts** | Imports, boilerplate, coordinates, hex styling, XML/border code, and all content strings | ~2,500–4,500 tokens | Re-emits or patches entire multi-hundred-line script (~1,500–4,000 tokens) | Runtime Python syntax/API errors, overlapping boxes, missing local execution sandbox |
| **Full-Payload Resends (v1 MCP / Manual)** | Complete JSON payload of every slide or entire Markdown body on every tweak | ~700–1,400 tokens | Re-sends entire deck/document (~700–1,400 tokens per edit) | High token waste and risk of accidentally dropping unmodified slides/notes |
| **Kaakitham Targeted MCP (`slideOperations` / `sectionOperations`)** | Compact semantic schema on create; **only the changed slide/section diff** on revise | ~350–800 tokens initial | **~40–140 tokens** per targeted `update` / `insert` / `append` / `reorder` | Schema-validated before build; deterministic theme, layout, and `fit: 'shrink'` spacing |
