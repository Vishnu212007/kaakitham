# Kaakitham Remote MCP

This optional service exposes two remote MCP tools for AI clients:

- `create_or_revise_word_document` creates a `.docx` from ordered headings, paragraphs, and bullets.
- `create_or_revise_powerpoint` creates a `.pptx` from slide titles, bullet points, and optional speaker notes.

The AI client creates or revises the content and passes it to the tool for packaging. This service does not connect to an AI provider, need an OpenAI/Anthropic/Gemini API key, read the Kaakitham browser app, or change an open document. To revise a file, provide its relevant content to your AI client, ask for a complete revised version, then let the client export that result. Open the temporary download in Kaakitham to continue editing.

Files are kept in process memory only and download links expire after 20 minutes. Service restarts clear outstanding links.

## Run locally

Requires Node.js 20 or later.

```powershell
cd mcp-server
npm install
$env:PUBLIC_BASE_URL = "http://localhost:8787"
npm start
```

The Streamable HTTP endpoint is `http://localhost:8787/mcp`; the health check is `http://localhost:8787/health`. Test the document builders with `npm test`.

## Deploy

Deploy this folder as a container or Node.js service on a host that provides public HTTPS. The included `Dockerfile` listens on the platform-provided `PORT` (default `8787`). Configure:

- `PUBLIC_BASE_URL` to the service's public HTTPS origin, for example `https://kaakitham-mcp.example.com`.
- `ALLOWED_HOSTS` to the exact public hostname if the host's forwarded `Host` header differs; comma-separated hostnames are supported.
- Optionally, `MCP_ACCESS_TOKEN` to a long random bearer token. Clients that support static bearer authentication can send it as `Authorization: Bearer <token>`.

The service does not implement OAuth. If a client requires OAuth, use a client configuration that permits no-auth for this low-risk document-generation service, or deploy behind an OAuth-capable gateway. Without `MCP_ACCESS_TOKEN`, anyone who can reach the endpoint can generate files. The service applies per-IP request limits, content limits, and temporary in-memory storage, but those are not a substitute for provider-level abuse controls.

## Connect an AI client

Configure a remote MCP connector with the deployed Streamable HTTP URL:

```text
https://YOUR-SERVICE/mcp
```

In Gemini, open **Settings → Gemini Apps Developer Mode**, create a custom app, and enter the HTTPS MCP URL. Gemini's current help lists a personal US Google account, age 18+, and History enabled as requirements; feature availability may change by account or region. This server is unauthenticated by default, so select a no-auth option if prompted. In ChatGPT, add the endpoint as a custom MCP server/plugin using its web settings, then enable the connector in a chat. In Claude, add it as a remote MCP connector where available. Follow each product's current connector and authentication requirements; availability can depend on plan, workspace policy, and client version. The user signs in to the AI product itself; the MCP endpoint is a separate tool service.

Example requests:

- “Use Kaakitham to create a Word report with a title, section headings, paragraphs, and a short bullet list.”
- “Revise this presentation for executives, keep the same core points, add speaker notes, and export the complete updated PowerPoint.”

The tools only receive the arguments the AI client sends. Review the content and the connected server's permissions before approving tool calls.
