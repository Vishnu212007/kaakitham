# Kaakitham Studio

A local-first, zero-backend browser studio for **Word, PDF, PowerPoint & ZIP** workflows. Everything runs client-side with offline PWA support.

## Key Features

- **Unified Document & Slide Editor**: Create or open `.docx`, `.pdf`, `.pptx`, `.txt`, `.md`, and images. Rich-text ribbon, floating text boxes, tables, freehand ink, digital signatures, hyperlinks, stamps & redaction overlays, adjustable images, and 6 curated PPT slide themes.
- **Word Pro Layout**: Choose A4, Letter, or Legal page setup in portrait or landscape, switch **Document Style Presets** (`Clean Report`, `Academic / IEEE`, `Executive Memo`) synced with `.docx` export, set line spacing, paragraph spacing (`Before`/`After`), page borders (`None`, `Classic`, `Double`, `Accent Top`), indent/outdent, clear formatting, and insert a clickable table of contents from document headings.
- **Word-Inspired Ribbon**: Home, Insert, Layout, Review, View, and **PDF Studio** tabs with point-based font sizing, scripts, case conversion, format painter, quick styles, interactive checklists, callout boxes, drop caps, page breaks, cover pages, date/time insertion, a table grid picker and table tools (header row, shading, borders, sort), symbols, page columns, spellcheck, word count & **Word Goal Tracker**, tracked changes with per-change review, **Document Preflight Check**, **Read Aloud**, **Document Outline** pane, print/web layouts, **Focus / Zen Mode**, ruler, and a synchronized zoom/status bar. Slide mode adapts the ribbon to keep presentation controls available.
- **PowerPoint Pro**: Apply six slide layouts, duplicate/delete/hide slides, format text (font family, size, color, highlight, strikethrough, bullets, numbered lists, paragraph alignment), configure **Slide Master** global theme, accent color, footer text, slide numbers, and alignment **Gridlines**, insert **Text Boxes**, **Pictures**, 13 **Shapes** (Rectangle, Rounded Card, Circle, **Semi-Circle**, Triangle, Diamond, Pentagon, Hexagon, Star, Plus/Cross, Arrow, Callout, Divider), **Merge Shapes** boolean operations (**Union**, **Combine**, **Fragment**, **Intersect**, **Subtract** via Shift+Click multi-select), `Left`/`Center`/`Right`/`Top`/`Bottom` align, duplicate, delete, z-order, **SmartArt** (Process Flow & Milestone Timeline), styled slide tables, and Bar/Line/Pie SVG charts, configure slide **Transitions** (`fade`, `push`, `wipe`, `slide-left`/`cover`, `split`, `dissolve`, `zoom`, `flip`) with speed, **Preview**, **Auto-Advance**, **Rehearse Timings**, and **Apply to All Slides**, apply slide & element **Animations** (`none`, `fade-in`, `fly-in`, `zoom-in`, `wipe`, `bounce`) with **Stagger Bullets** and OOXML `<p:timing>` export in `.pptx`, manage slides via drag-and-drop **Slide Sorter**, and present with **Presenter View** (notes, timer, laser pointer, slide pen ink annotations, `B`/`W` Black/White screen blanking, click/Space/Arrow bullet reveal).
- **AI Writing Studio**: Create Word drafts or PowerPoint decks, or preview revisions to the active page/slide using Smart Local (no key, offline), Browser Prompt API, Ollama, Groq, OpenRouter free models, Hugging Face, OpenAI, Google Gemini, or Claude. Bring your own provider API key where required; keys stay in `sessionStorage` for the current tab session, never `localStorage`. Requests go directly to the selected provider, may incur provider charges, and include only the selected page by default. You can opt to include the rest of the document, which uses more tokens. Review generated content before applying it. GitHub Copilot is not connected in the standalone browser app and requires a supported host integration.
- **Online Browser & Web Clipper**: Search the web (Wikipedia & DuckDuckGo), read/clean public web pages, preview sites in a sandboxed frame, open remote `.pdf`/`.docx`/`.pptx`/`.txt`/`.md`/image URLs directly, and clip web content into Word documents, PowerPoint slides, or active-page excerpts (with optional local MCP `/api/browse` & `/api/search` proxy support).
- **Adjustable Images**: Click or insert any image to reveal 8 resize handles (zoom-aware, aspect-preserving corners + edge resize), quick size presets (`25%`/`50%`/`75%`/`100%`), alignment/float wrap modes (Inline, Left, Center, Right, Float/Free Move drag), 90° rotation, opacity slider, rounded/border toggle, horizontal flip, replace, and delete.
- **Interactive Forms & PDF Auto-Detect**: Insert draggable/resizable form controls (`Text Field`, `Checkbox`, `Radio Group`, `Dropdown`, `Date Field`) onto pages, auto-detect and fill AcroForm widget fields from uploaded PDFs with filled values preserved on PDF export, **Export Form Data (.json)**, and **Clear Form Values**.
- **Annotations, Shapes & Reader Mode**: Add sticky-note comments with a comments counter, draggable/resizable SVG shapes (`Rectangle`, `Circle`, `Arrow`, `Line`) with stroke/fill colors, 1-click **Show/Hide Annotations** toggle, and a distraction-free **Reader Mode** (Single Page / Two-Page Spread).
- **Productivity & Views**: Welcome Studio with Popular PDF Tools, **Template Gallery & Smart Doc↔Deck Repurposer** (6 curated Word/PPT starter templates + 1-click offline Word→Slides and Slides→Word Brief conversion), Word/PowerPoint/PDF and JPG/PNG conversion shortcuts, and Recent Docs history; `localStorage` autosave, Undo/Redo (`Ctrl+Z` / `Ctrl+Y`), Find & Replace (`Ctrl+F`), Command Palette (`Ctrl+K`), Presentation Mode (`F5`), and Light/Dark theme persistence.
- **PDF Studio & Batch Operations**:
  - **Combine**: Merge multiple `.pdf`, `.docx`, and `.pptx` files with drag-to-reorder queue.
  - **Compress**: Shrink PDFs, images, and videos locally in your browser with configurable quality presets; **Video Compression** adds max resolution (`Auto`/`Original`/`1080p`–`360p`), FPS (`30`/`24`/`15`), mute audio toggle, bitrate/size estimate, live progress, cancel, and preview modal.
  - **ZIP Studio**: Create DEFLATE `.zip` archives and browse/preview/extract existing `.zip` files.
  - **Page & PDF Pro**: Watermarks, custom headers/footers & page numbers, 90° page rotation, subset PDF extraction, Images-to-PDF, reverse pages, split-to-ZIP, print preview, and password-encrypted PDFs.
  - **Kaakitham PDF Suite**: Reorder, rotate, duplicate, or delete pages in a visual organizer; render password-protected PDFs to unlocked copies; compare `.docx`, `.pdf`, and `.txt` files or compare one with the current document.
  - **Batch & Print Tools**: Export pages as PNG/ZIP with resolution presets (`Standard 1.5x`, `HD 2.2x`, `Web 1.0x`), batch-convert multiple `.docx`/`.pptx`/`.pdf`/image files to PDF or PNG archives, switch page margin presets (`Normal`, `Narrow`, `Wide`), and toggle **Grayscale Print / PDF**.
- **Quick Conversion**: Convert `.docx` documents to editable `.pptx` slides, `.pptx` slide text to Word, selectable PDF text & headings to `.docx`, Word documents to PDF, and JPG/PNG/WebP images to a multi-page PDF. PDFs can also be exported as PNG pages in a ZIP. Legacy `.doc` and `.ppt` files must first be saved as `.docx` and `.pptx`.
- **Multi-Format Export**: Export to `.pdf`, standards-compliant `.docx`, `.pptx`, Page Images (`.png` / `.zip`), Markdown (`.md`), standalone `.html`, and `.txt`.

## AI Writing Studio

Open **AI Studio** from the top toolbar or use **Ctrl+K → Open AI Writing Studio**. Choose a provider and model, enter your own API key, select a Word, PowerPoint, or active-page task, and describe what you want. The app asks the provider for structured content, shows a preview, and only changes the document after you choose **Create**, **Replace active page**, or **Append to active page**.

Provider keys are stored in `sessionStorage` for the current tab session and cleared when the tab/session ends; they are never written to `localStorage` or sent to Kaakitham servers (any legacy keys in `localStorage` are migrated to `sessionStorage` and removed). Free/no-key providers need no credentials. Prompts and selected document text are sent directly to the provider you choose. Provider API access and charges are your responsibility. For lower token use, edit one page at a time; including every page is optional. Copilot is listed as unavailable because this standalone browser build has no supported Copilot host connection.

## Remote MCP Server (AI Document Generation)

Kaakitham exposes an optional remote Model Context Protocol (MCP) service in [`mcp-server/`](./mcp-server/) (example hosted URL: `https://kaakitham.onrender.com/mcp`) with ten tools:
- `create_or_revise_word_document` — creates `.docx` files (headings, bullets, callouts, tables, optional `headerText`/`footerText`, `includePageNumbers`, `includeToc`, `pageSize`/`orientation`, `stylePreset`, and `---pagebreak---`) or revises individual sections by `documentId`, returning a temporary download link.
- `read_word_document` — reads a stored Word document by `documentId` into indexed structured blocks before making targeted `sectionOperations`.
- `export_word_pdf` — exports a stored Word document (`documentId`) or inline Markdown `content` to PDF with matching page setup, headers/footers, page numbers, and TOC options.
- `create_or_revise_powerpoint` — creates `.pptx` decks (themes, `accentColor`, `footerText`, `showSlideNumbers`, auto-fit overflow protection, layouts, images, charts, tables, speaker notes) or updates individual slides by `deckId`, returning a temporary download link.
- `read_presentation` & `edit_presentation_slide` — inspects an existing deck (`deckId` or `pptxBase64`) and updates, inserts, or deletes a single slide.
- `export_presentation_pdf` & `regenerate_download_link` — exports a presentation to `.pdf` or refreshes a download link.
- `browse_web_page` & `search_web_online` — fetches readable public web pages and searches online knowledge sources.

The connector does **not** access or change a document already open in the browser. To revise an existing file, share the relevant content or pass `documentId`/`deckId`/`pptxBase64` with your AI client first; that content is then handled under that provider's data policy. The connector itself does not call an AI provider, need provider API keys, or persist generated files permanently: download links are held in memory and expire after 60 minutes by default (configurable via `DOWNLOAD_TTL_MINUTES`).

### Gemini
1. Open **Connectors** and click **+ (Connect to an MCP server)**.
2. Enter `https://kaakitham.onrender.com/mcp` (or your own deployed `https://YOUR-SERVICE/mcp`) and complete the connection.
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

Deploy `mcp-server/` as a Node.js 20+ service with HTTPS, then configure the client with your endpoint. See [`mcp-server/README.md`](./mcp-server/README.md) for deployment, bearer auth (`MCP_ACCESS_TOKEN`), and payload examples. A public endpoint without `MCP_ACCESS_TOKEN` can be called by anyone who knows its URL; configure hosting-level rate limits as well. Gemini, ChatGPT, Claude, and VS Code Copilot have different MCP availability and account requirements.

## File Structure

```text
kaakitham/
├── index.html                  # Main application shell, styles & core studio engine
├── kaakitham-addon.js          # Print, Reverse Pages, Split-to-ZIP & Encrypt PDF
├── kaakitham-pdf-pro.js        # Watermarks, Header/Footer & Page #, 90° Page Rotation
├── kaakitham-pptx-export.js    # Editable PowerPoint (.pptx) export via PptxGenJS
├── kaakitham-docx-export.js    # Standards-compliant Word (.docx) export
├── kaakitham-stamps.js         # Draggable/resizable Stamps & Redaction overlays
├── kaakitham-forms.js          # Interactive Form Fields, AcroForm fill & Form JSON export
├── kaakitham-annotations.js    # Sticky Notes, SVG Shapes, Hyperlinks, Toggle & Reader Mode
├── kaakitham-batch.js          # Page Images export (1x/1.5x/2.2x), Batch Converter, Margins & Grayscale
├── kaakitham-image-tools.js    # Adjustable images (8 resize handles, drag/wrap, rotate, opacity)
├── kaakitham-word-pro.js       # Page setup, text formatting, and clickable table of contents
├── kaakitham-ppt-pro.js        # Slide layouts, transitions, and speaker notes
├── kaakitham-pdf-tools.js      # Page organizer, PDF unlock, and document comparison
├── kaakitham-msword.js         # Word & PDF Studio ribbon, Outline, Preflight, Zen Mode & Goal Tracker
├── kaakitham-video-compress.js # Browser-native Video Compression (resolution, FPS, bitrate, mute, preview)
├── kaakitham-msppt.js          # PowerPoint Pro ribbon & slide workspace enhancements
├── kaakitham-word-ultra.js     # Word ruler, overflow, equations, footnotes & comments
├── kaakitham-ai-studio.js      # Bring-your-own-key AI drafting for Word and PowerPoint
├── kaakitham-templates.js      # Curated Word/PPT Template Gallery & offline Smart Doc↔Deck Repurposer
├── kaakitham-web-browser.js    # Online Browser, Web Search & Page Reader / Clipper
├── .agents/skills/kaakitham-doc-studio/SKILL.md # AI agent skill for authoring & verifying Kaakitham Word/PPT/PDF workflows
├── mcp-server/                 # Optional remote MCP service for AI document generation & web browsing
├── .well-known/assetlinks.json # Android Digital Asset Links template for Play Store TWA
├── .nojekyll                   # Ensures GitHub Pages serves .well-known/assetlinks.json
├── favicon.svg                 # App SVG icon
├── manifest.json               # PWA web app manifest
├── sw.js                       # Service worker (precached core assets, network-first with cache fallback)
└── README.md                   # Documentation
```

## Run Locally

Serve the folder over HTTP (required for Service Worker registration and clean module loading):

- **VS Code Live Server**: Right-click `index.html` and select **Open with Live Server**.
- **Python**:
  ```bash
  python -m http.server 8080
  ```
  Then open `http://localhost:8080/`.
- **Node (`serve`)**:
  ```bash
  npx serve .
  ```

## Deploy

Because Kaakitham Studio is 100% static HTML/JS/JSON/SVG with no build step:

- **GitHub Pages**: Push this folder to a GitHub repository, open **Settings → Pages**, choose **Deploy from a branch** (`main` / `/(root)`), and save. Your site will be served directly from `index.html`.
- **Netlify**: Drag and drop the folder into **Netlify Drop** (`app.netlify.com/drop`) or connect your Git repository with an empty build command and publish directory `.`.

## Google Play Store (Trusted Web Activity)

Kaakitham Studio can be packaged as an Android Trusted Web Activity (TWA) app pointing to `https://vishnu212007.github.io/kaakitham/`:

1. **Generate the Android Project (Bubblewrap CLI or PWABuilder)**:
   - **Bubblewrap CLI**:
     ```bash
     npm install -g @bubblewrap/cli
     bubblewrap init --manifest="https://vishnu212007.github.io/kaakitham/manifest.json"
     bubblewrap build
     ```
   - **PWABuilder**: Enter `https://vishnu212007.github.io/kaakitham/`, select **Store Package → Android (Trusted Web Activity)**, set package ID `com.vishnu212007.kaakitham`, and download the `.aab` bundle + signing key info.
2. **Configure Digital Asset Links (`.well-known/assetlinks.json`)**:
   - Copy the **SHA-256 certificate fingerprint** from Bubblewrap (or **Play Console → Setup → App integrity → Play App Signing** after uploading your first release).
   - Replace `REPLACE_WITH_SHA256_SIGNING_CERT_FINGERPRINT_FROM_BUBBLEWRAP_OR_PLAY_APP_SIGNING` in [`.well-known/assetlinks.json`](./.well-known/assetlinks.json) and push to `main`.
   - `.nojekyll` is already included at the repo root so GitHub Pages serves `https://vishnu212007.github.io/kaakitham/.well-known/assetlinks.json` directly (verify it returns HTTP `200` JSON with no browser address bar in the TWA).
3. **Upload to Google Play Console**:
   - Create an app in **Google Play Console**, complete store listing/content rating/data safety declarations, and upload the signed `.aab` (`app-release-bundle.aab`) to an Internal or Production track.

## Recent Upgrades (v115–v117 & Multilingual PDF)

- **PPT Workspace (`v115`–`v117`):**
  - Smart Alignment Guides & Snap-to-Edges (indigo center/middle lines, pink edge lines, `Alt` freehand override, multi-select group drag).
  - Rotation handle (`↻`) above selected objects (`Shift` 15° snap, double-click reset to `0°`) + floating Layer Z-Order bar (`Front`, `Fwd`, `Back`, `Bottom`, `Ctrl+]` / `Ctrl+[`).
  - 8-point resize handles (`Shift` aspect-ratio lock) + Undo/Redo history (`Ctrl+Z` / `Ctrl+Y`).
- **Multilingual PDF & MCP Tooling:**
  - Bundled Regular & Bold Noto Indic subsets (`NotoSansTamil`, `NotoSansDevanagari`) with mixed-script run measurement for centered/right-aligned titles.
  - Added `export_word_pdf` on the MCP server (supports stored `documentId` or inline Markdown, presets, page sizes, TOC, headers/footers, and page numbers).
  - Normalized stored `deck.slides` before `buildPresentationPdf` so `deckId` PDF exports preserve full slide content.

## MCP Tools & Persistence (10 Tools)

- **Active MCP Toolset (10 tools):**
  - Word: `create_or_revise_word_document`, `read_word_document`, `export_word_pdf`
  - PowerPoint: `create_or_revise_powerpoint`, `read_presentation`, `edit_presentation_slide`, `export_presentation_pdf`
  - Links & Web: `regenerate_download_link`, `search_web_online`, `browse_web_page`
- **Persistence & Diagnostics:**
  - Set `KAAKITHAM_STORE_DIR` to a mounted disk path for restart-safe `.bin`/`.json` download hydration and TTL cleanup.
  - `deckId` PDF exports normalize stored `deck.slides` before rendering.
- **PPT Workspace (`v115`–`v117`):** Smart guides, multi-select group drag, rotation (`↻`) + Z-order controls, 8-point resize handles (`Shift` aspect lock), and `Ctrl+Z`/`Ctrl+Y` undo/redo.


## Store Diagnostics & Release Notes

- Added `/store-stats` (loopback-only unless `KAAKITHAM_STATS_TOKEN` is provided via `x-stats-token`), automatic disk persistence on `storeFile()`, and `recomputeStoredBytes()` for `KAAKITHAM_STORE_DIR`.
- Added **Template Gallery & Smart Doc↔Deck Repurposer** (`kaakitham-templates.js`) and repository AI agent skill [`.agents/skills/kaakitham-doc-studio/SKILL.md`](./.agents/skills/kaakitham-doc-studio/SKILL.md).
- Sorted layered PPTX objects by `zIndex` and normalized `rotate` angles in `document-builders.js`.
- Note: `storedDecks` and `storedWordDocuments` remain in-memory unless snapshotted separately.
