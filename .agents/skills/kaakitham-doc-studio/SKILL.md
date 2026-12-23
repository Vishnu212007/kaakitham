---
name: kaakitham-doc-studio
description: Author, cross-convert, template, and verify Word (.docx), PowerPoint (.pptx), and PDF workflows across Kaakitham Studio (browser PWA) and the Kaakitham MCP Server.
---

# Kaakitham Document Studio Skill

Use this skill when creating, revising, cross-converting, or extending Word, PowerPoint, and PDF documents in **Kaakitham Studio** (`c:\Users\Vishn\OneDrive\Desktop\kaakitham`).

## 1. Browser Studio Architecture (`index.html` + `kaakitham-*.js`)

- **Document State**: `pages[]` holds page/slide entries `{ html, isSlide, theme, drawing, boxes, notes, pageSetup }`.
  - Word/PDF pages use `isSlide: false` and `pageSetup: { size: 'A4' | 'Letter' | 'Legal' | 'A5', orientation: 'portrait' | 'landscape' }`.
  - Slide pages use `isSlide: true` and `theme` in `['clean', 'midnight', 'indigo', 'sunset', 'emerald', 'cream']`.
  - Word style presets (`document.body.dataset.wordStylePreset`): `'clean-report'`, `'academic-ieee'`, `'executive-memo'`, `'classic-letter'`.
- **Template Gallery & Smart Doc↔Deck Repurposer** (`kaakitham-templates.js` / `window.KaakithamTemplates`):
  - `openModal()`: opens the offline Template Gallery & Repurposer dialog.
  - `applyTemplate(templateId)`: loads curated Word or PowerPoint templates (`exec-memo`, `ieee-paper`, `project-proposal`, `exec-pitch-deck`, `quarterly-review`, `product-launch`).
  - `repurposeWordToPpt(theme)`: converts active Word headings, bullets, paragraphs, and tables into structured slides with speaker notes.
  - `repurposePptToWord(stylePreset)`: converts active slides, tables, and speaker notes into an executive A4 Word brief.
- **Core Undo / OOXML Integrity** (`js/kaakitham-core.js`):
  - Slide Morph & OOXML export helpers (`window.KaakithamExport.finalizePptxBlob`) ensure `<mc:AlternateContent>` sits after `</p:clrMapOvr>`.
  - API secrets stay in `sessionStorage` (`KaakithamCore.saveSecrets`), never `localStorage`.

## 2. Kaakitham MCP Server (`mcp-server/src/server.js`)

When generating or revising files via MCP tools:

| Goal | Tool | Key Options |
|---|---|---|
| Create / revise Word `.docx` | `create_or_revise_word_document` | `stylePreset`, `pageSize`, `orientation`, `margins`, `includeToc`, `includePageNumbers`, `sectionOperations` (`update`, `insert`, `delete`) |
| Inspect stored Word doc | `read_word_document` | `documentId` -> indexed `blocks[]` |
| Export Word to PDF | `export_word_pdf` | `documentId` or inline Markdown `content` |
| Create / revise `.pptx` | `create_or_revise_powerpoint` | `theme`, `accentColor`, `footerText`, `showSlideNumbers`, `slideOperations` (`update`, `insert`, `delete`) |
| Inspect / edit single slide | `read_presentation`, `edit_presentation_slide` | `deckId` or `pptxBase64`, `action` (`update`, `insert`, `delete`) |
| Export deck to PDF | `export_presentation_pdf` | `deckId` or `slides[]`, `theme`, `accentColor` |
| Refresh expired download | `regenerate_download_link` | `fileId`, `ttlMinutes` |
| Web research | `search_web_online`, `browse_web_page` | `query`, `url` |

- **Markdown conventions** (`parseWordMarkdown`): `#`–`###` headings, `-` bullets, `> [!NOTE]` / `:::callout` callout boxes, `| Col1 | Col2 |` pipe tables, `**bold**`, `*italic*`, `` `code` ``, and `---pagebreak---`.
- **Slide layouts**: `title-and-bullets`, `key-takeaway`, `callout`, `two-column`, `table`, `chart`, `image`.

## 3. Rules When Modifying Studio Assets

1. **PWA Cache Parity**: Every local `<script>` or `<link>` added to `index.html` MUST be listed in `sw.js` `CORE_ASSETS`, and `STATIC_CACHE`/`RUNTIME_CACHE` bumped (e.g., `v184` -> `v185`).
2. **Input Autohook Isolation**: Never attach global `HTMLInputElement.prototype.click` overrides; workspace autohooks (`kaakitham-docx-autohook.js`, `kaakitham-pptx-autohook.js`) must stay scoped to `#openWordInput`, `#openPptInput`, and `#anyFileInput`.
3. **XSS Hygiene**: Parse untrusted HTML fragments with `new DOMParser().parseFromString(raw, 'text/html')` (never `div.innerHTML = raw` prior to stripping scripts/`on*`/`srcdoc`/`javascript:`), and escape dynamic strings in DOM templates.
4. **Verification Gate**:
   - `node --check` on modified JS files.
   - `node scripts/smoke-test.mjs` (static parity + headless browser smoke test).
   - `npm test` inside `mcp-server/`.
   - In browser DevTools: `window.__ktRunTests()` and `await window.__ktRunAsyncTests()`.
