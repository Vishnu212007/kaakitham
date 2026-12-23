# Kaakitham Remote MCP

> See [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) for the end-to-end architecture guide (GitHub Pages PWA ↔ Render MCP ↔ AI clients), targeted revision workflows, and token-efficiency comparison.

This optional service exposes ten remote MCP tools for AI clients to generate, inspect, edit, export Kaakitham documents and presentations, and browse/search public web pages:

- `create_or_revise_word_document` creates a `.docx` from Markdown headings (`#`–`###`), paragraphs, bullet lists, callout blocks (`> [!NOTE]` / `> ...` / `:::callout`), Markdown pipe tables, and `---pagebreak---` dividers (with automatic Tamil & Hindi Unicode font support, plus optional `headerText`, `footerText`, `includePageNumbers`, `includeToc`, `pageSize`, `orientation`, `margins`, `stylePreset`, `fontFamily`, `fontSizePt`, and `letterSpacingPt`), returning a download link (`DOWNLOAD_TTL_MINUTES`, default `60` minutes), a `documentId` for targeted revisions, and optional base64 payload. Revisions can replace the full Markdown body or apply targeted heading-section/block-index operations (`update`/`replace`, `insert`/`append`, `delete`/`remove`).
- `read_word_document` reads a stored Word document by `documentId` into indexed structured blocks so an AI assistant can inspect its structure before making targeted `sectionOperations`.
- `create_or_revise_powerpoint` creates or revises a `.pptx` supporting curated themes, optional `accentColor` (and custom `themeColors`), optional `footerText` and `showSlideNumbers`, dense-slide auto-fit text sizing, rich layouts (including `title-and-bullets`, `key-takeaway`, and `callout`), two-column content, images, native charts, tables, slide transitions, OOXML `<p:timing>` entrance animations (`fade-in`, `fly-in`, `zoom-in`, `wipe`, `bounce`, `stagger-bullets`), speaker notes, and Tamil/Hindi fonts, while storing a `deckId` for follow-up edits (`slideOperations` / `slideEdits` allow revising, inserting, or deleting individual slides without resending the full `slides` array).
- `read_presentation` reads a stored deck by `deckId` or parses an uploaded `pptxBase64` into structured JSON slides so an AI assistant can inspect and revise individual slides.
- `edit_presentation_slide` replaces (`replace`/`update`), inserts (`insert_after`/`insert_at`/`insert`), reorders (`reorder`), deletes (`delete`), or updates notes (`update_notes`) on one slide in a stored presentation (`deckId`), without resending the full deck (with optional `accentColor`, `slideTitle` / `presentationTitle`).
- `regenerate_download_link` refreshes or extends the download link expiry for a `fileId`, `deckId`, or `documentId`.
- `export_presentation_pdf` exports a stored presentation (`deckId`) or inline slides to a 16:9 PDF via `pdfkit`, preserving themes, layouts, footers, slide numbers, auto-fit sizing, tables, vector charts, images, and speaker notes.
- `export_word_pdf` exports a stored Word document (`documentId`) or inline Markdown `content` to a PDF via `pdfkit`, honoring `title`, `stylePreset`, `pageSize`, `orientation`, `margins`, `fontSizePt`, `lineSpacing`, `headerText`, `footerText`, `includePageNumbers`, and `includeToc` (defaults match `create_or_revise_word_document`).
- `browse_web_page` fetches and cleans a public `http:`/`https:` web page (with strict SSRF & redirect protection, `8s` timeout, and `2 MB` size cap), returning title, headings, markdown, plain text, links, and images.
- `search_web_online` queries Wikipedia OpenSearch and DuckDuckGo Instant Answer APIs (`8s` timeout) and returns structured search results.

## Presentation Capabilities

- **Themes (`theme`)**: `kaakitham-indigo` (default), `midnight-slate`, `emerald-paper`, `warm-sunset`, `clean-light`, `corporate-navy`, plus top-level `accentColor` hex overrides, per-call `themeColors` overrides (`primary`, `background`, `surface`, `text`, `muted`, `accent`), and per-slide `background` hex overrides.
- **Layouts (`layout`)**: `title`, `title-bullets`, `title-and-bullets`, `two-column` (`leftContent` / `rightContent`), `image-plus-text`, `table`, `chart`, `key-takeaway`, `callout`, `blank`.
- **Transitions (`transition`)**: `none`, `fade`, `push`, `wipe`, `zoom`, `split`, `cover`, `dissolve`, `flip`.
- **Animations (`animation`)**: `none`, `fade-in`, `fly-in`, `zoom-in`, `wipe`, `bounce`, `stagger-bullets` (injects ECMA-376 `<p:timing>` OOXML animation nodes into exported `.pptx` slides while rendering PDFs at full opacity).
- **Charts, Tables & Images**: Native bar, line, and pie charts; themed tables with headers and custom column widths; and images from `dataUrl`, `base64`, or SSRF-checked `http`/`https` URLs (5s timeout, 5 MB limit).
- **Multilingual Scripts**: Detects Tamil (`\u0B80–\u0BFF`) and Hindi/Devanagari (`\u0900–\u097F`) text and applies `Noto Sans Tamil` / `Noto Sans Devanagari` font selections (or local TTF fonts when exporting PDF).
- **Link Lifetime & Limits**: Generated files and stored documents/decks are held in process memory with a **60-minute default TTL** (configurable via `DOWNLOAD_TTL_MINUTES=1..10080`, default `60`). Per-call `ttlMinutes` overrides the default; legacy `ttlHours` (1–72) remains supported, and the old `FILE_TTL_HOURS` environment variable is honored when `DOWNLOAD_TTL_MINUTES` is unset. Responses include `downloadTtlMinutes` and the absolute `expiresAt`. Download links use the configured `PUBLIC_BASE_URL`; set `ALLOWED_HOSTS` when the service receives requests through another host. The server also enforces an `8 MB` MCP request limit and a `20 MB` maximum file size. Service restarts clear in-memory files.

## Run locally

Requires Node.js 20 or later.

```powershell
cd mcp-server
npm install
$env:PUBLIC_BASE_URL = "http://localhost:8787"
$env:DOWNLOAD_TTL_MINUTES = "60"
npm start
```

The Streamable HTTP endpoint is `http://localhost:8787/mcp`; the health check is `http://localhost:8787/health`. HTTP web proxy endpoints `GET/POST /api/browse` and `GET /api/search` (enforcing allowed hosts/origins, optional `MCP_ACCESS_TOKEN`, and rate limits) allow Kaakitham Studio's Online Browser to fetch and search web pages through the local MCP server. `POST /api/qr-share` relays exact files between Kaakitham Studio browsers (trusted CORS origins, allowed MIME extensions, 20 MB cap, and rate limits). Test the document builders with `npm test`.

## Deploy

Deploy this folder as a container or Node.js service on a host that provides public HTTPS. The included `Dockerfile` listens on the platform-provided `PORT` (default `8787`). Configure:

- `PUBLIC_BASE_URL` to the service's public HTTPS origin, for example `https://kaakitham-mcp.example.com`.
- `DOWNLOAD_TTL_MINUTES` to control default download link expiration (`1`–`10080`, default `60`). The legacy `FILE_TTL_HOURS` setting is used only when the new variable is unset.
- `ALLOWED_HOSTS` to the exact public hostname if the host's forwarded `Host` header differs; comma-separated hostnames are supported.
- Optionally, `MCP_ACCESS_TOKEN` to a long random bearer token. Clients that support static bearer authentication can send it as `Authorization: Bearer <token>`.
- Optionally, `KAAKITHAM_REQUIRE_SHARE_TOKEN=1` to require the same bearer token on `POST /api/qr-share`. Off by default so the browser PWA QR file relay works anonymously; enable it when restricting uploads on a public deployment (browser PWA clients must then be served from a host that injects the token, or the relay must be gated at the hosting layer).

The service does not implement OAuth. If a client requires OAuth, use a client configuration that permits no-auth for this document-generation service, or deploy behind an OAuth-capable gateway. Without `MCP_ACCESS_TOKEN`, anyone who can reach the endpoint can generate files; without `KAAKITHAM_REQUIRE_SHARE_TOKEN`, anyone who can reach `/api/qr-share` can upload allowed file types up to the 20 MB limit.

## Connect an AI client

Configure a remote MCP connector with the deployed Streamable HTTP URL (for example, `https://kaakitham.onrender.com/mcp` or your own `https://YOUR-SERVICE/mcp`):

### Gemini
1. Open **Connectors** and click **+ (Connect to an MCP server)**.
2. Enter `https://kaakitham.onrender.com/mcp` and complete the connection.
3. Prompt Gemini to use **Kaakitham Documents** to generate or revise a `.docx` or `.pptx` file.

### Claude
1. Go to **Settings → Plugins → Add custom connector**.
2. Set the URL to `https://kaakitham.onrender.com/mcp`, name it `Kaakitham MCP` (no sign-in required), and click **Add**.
3. Enable **Kaakitham MCP** in a new chat and prompt Claude to call `create_or_revise_word_document` or `create_or_revise_powerpoint`.

### VS Code Copilot
Add the HTTP server entry to `~/.copilot/mcp-config.json`:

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

Example requests:

- “Use Kaakitham to create a 4-slide `midnight-slate` presentation with a quarterly revenue bar chart and speaker notes.”
- “Read deck `<deckId>`, update slide 2 with a two-column comparison table, and export both PPTX and PDF.”
- “Update the speaker notes on slide 2 in deck `<deckId>` to `<notes>`.”
- “Refresh the download link for deck `<deckId>` for 120 minutes.”
- “Create a Word document with `documentId`, then append a paragraph to the `Overview` heading section.”

## Example Tool Payloads

### Word (`create_or_revise_word_document`) with tables, callouts, and targeted section edits

Create a `.docx` containing headings, callouts, and a Markdown pipe table:

```json
{
  "title": "Q3 Launch Readiness",
  "content": "# Overview\n\nLaunch readiness checks passed across all core services.\n\n> [!NOTE] Regional rollout begins Monday at 09:00 UTC.\n\n## Service Status\n\n| Service | Owner | Status |\n| --- | --- | --- |\n| API Gateway | Platform | Ready |\n| PDF Exporter | Docs Team | Ready |"
}
```

Revise an existing Word document (`documentId`) using `sectionOperations`:

```json
{
  "documentId": "<documentId>",
  "sectionOperations": [
    {
      "action": "insert",
      "heading": "Overview",
      "content": ":::callout\nMonitoring dashboards and alert routes are verified.\n:::"
    },
    {
      "action": "update",
      "heading": "Service Status",
      "content": "| Service | Owner | Status |\n| --- | --- | --- |\n| API Gateway | Platform | Live |\n| PDF Exporter | Docs Team | Ready |"
    }
  ]
}
```

### PowerPoint (`create_or_revise_powerpoint`) with layout hints, `accentColor`, and per-slide edits

Create a `.pptx` with curated theme, custom `accentColor`, and structured layout hints:

```json
{
  "title": "Kaakitham Roadmap",
  "theme": "midnight-slate",
  "accentColor": "#F97316",
  "slides": [
    {
      "layout": "title",
      "title": "Kaakitham Q4 Roadmap",
      "subtitle": "Multilingual Docs & Remote MCP"
    },
    {
      "layout": "title-and-bullets",
      "title": "Core Priorities",
      "bullets": [
        "Rich Word tables and callout blocks",
        "Deterministic per-slide revisions",
        "16:9 PDF export fidelity"
      ]
    },
    {
      "layout": "key-takeaway",
      "title": "Key Takeaway",
      "takeaway": "AI clients can revise single slides or sections without regenerating whole files.",
      "bullets": [
        "Preserves existing slides and theme settings",
        "Supports action aliases: update, insert, delete"
      ]
    },
    {
      "layout": "callout",
      "title": "Rollout Note",
      "callout": "Download links stay active for 60 minutes by default (DOWNLOAD_TTL_MINUTES=60)."
    }
  ]
}
```

Revise individual slides in a stored deck (`deckId`) without resending all `slides`:

```json
{
  "deckId": "<deckId>",
  "accentColor": "#0EA5E9",
  "slideOperations": [
    {
      "action": "update",
      "slideNumber": 2,
      "slide": {
        "layout": "title-and-bullets",
        "title": "Updated Priorities",
        "bullets": [
          "Markdown tables and callouts in Word",
          "Partial slideOperations in PowerPoint"
        ]
      }
    },
    {
      "action": "insert",
      "slideNumber": 3,
      "slide": {
        "layout": "callout",
        "title": "Security Reminder",
        "callout": "Public HTTP URLs are SSRF-checked before media embedding."
      }
    }
  ]
}
```
