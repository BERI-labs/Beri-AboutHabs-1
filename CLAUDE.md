# CLAUDE.md — Beri: Haberdashers' Boys' School AI Assistant

This file provides guidance for AI assistants working in this codebase.

---

## Project Overview

**Beri** is a fully client-side, offline-capable AI assistant for Haberdashers' Boys' School. It answers questions about the school using a local LLM (Qwen3-0.6B via WebGPU/WASM) combined with a hybrid RAG pipeline (BM25 + semantic vector search). Everything runs in the browser with no backend server.

**Live URL:** `https://<org>.github.io/Beri-AboutHabs-1`
**Deployment:** GitHub Pages (static export)
**Tech Stack:** Next.js 14 (static export) · React 18 · TypeScript · Tailwind CSS · WebLLM · Orama · Hugging Face Transformers.js

---

## Repository Structure

```
/
├── app/                          # Next.js application source
│   ├── components/               # React UI components
│   ├── lib/                      # Core logic & utilities
│   ├── worker/                   # Web Workers (LLM + Retrieval)
│   ├── data/                     # Bundled knowledge index (app build)
│   ├── page.tsx                  # Root page (dynamic import, SSR disabled)
│   ├── layout.tsx                # HTML root + service worker registration
│   └── globals.css               # Global styles, theme variables, animations
├── public/
│   ├── data/                     # knowledge-index.json (served statically)
│   └── coi-serviceworker.js      # COOP/COEP service worker for WebGPU
├── knowledge/
│   └── habs.md                   # Source knowledge base (311 lines, ~2,966 words)
├── scripts/
│   ├── build-index.ts            # Builds knowledge index with real embeddings
│   └── build-index-offline.ts   # Builds index with placeholder embeddings (CI)
├── .github/workflows/deploy.yml  # GitHub Actions CI/CD pipeline
├── next.config.mjs               # Next.js config (static export, webpack, COEP headers)
├── tailwind.config.ts
├── tsconfig.json
└── beri-specification-v4.md      # Full technical specification
```

---

## Architecture

### Client-Side Only

This is a **fully static app** — no API routes, no server, no external backend. `next.config.mjs` sets `output: 'export'`. All LLM inference and retrieval runs in the browser via WebAssembly and Web Workers.

### Hybrid RAG Pipeline

1. User query → Retrieval Worker
2. Worker performs **hybrid search**: 60% BM25 (fulltext) + 40% semantic vector similarity
3. Top 2 chunks returned to main thread
4. Chunks + query + conversation history → LLM context
5. LLM streams response token by token

### Web Workers

Two isolated workers prevent UI blocking:
- **`app/worker/llm-worker.ts`** — LLM inference (WebLLM/WebGPU). Delegates to `WebWorkerMLCEngineHandler`.
- **`app/worker/retrieval-worker.ts`** — Embedding + Orama hybrid search. Loads `all-MiniLM-L6-v2` ONNX model and the knowledge index.

Workers communicate with the main thread via `postMessage`. Worker URLs are constructed in `engine.ts` and `rag.ts`.

### IndexedDB Caching

The Orama search index is persisted to IndexedDB (`beri-store` / key `beri-orama`) after first load. On subsequent visits the index is loaded from cache, skipping the cold-init JSON parse. A version key (`beri-orama-version`) is used for cache invalidation.

---

## Key Files

| File | Purpose |
|------|---------|
| `app/components/ChatWindow.tsx` | Main app container; manages state machine (loading → welcome → chatting), initialises engine + retrieval worker, handles streaming |
| `app/lib/engine.ts` | WebLLM singleton; `initEngine()`, `streamChat()`, `getEngine()` |
| `app/lib/rag.ts` | `RAGOrchestrator` class; search, prompt assembly, conversation history |
| `app/lib/prompts.ts` | `SYSTEM_PROMPT` and `STARTER_QUESTIONS` constants |
| `app/lib/think-parser.ts` | `parseThinkingResponse()` — extracts `<think>` blocks during streaming |
| `app/lib/types.ts` | All shared TypeScript types |
| `app/worker/retrieval-worker.ts` | Hybrid search engine (Orama + embedder) |
| `scripts/build-index.ts` | Knowledge chunker + embedder (run before deploy) |
| `knowledge/habs.md` | **Only source of truth** for school facts — edit this to update knowledge |

---

## Development Workflow

### Prerequisites

- Node.js 20+
- npm

### Setup

```bash
npm ci
```

### Run Dev Server

```bash
npm run dev
```

Opens at `http://localhost:3000`. Note: the first run downloads ~375 MB of model weights (LLM + embedder) which are cached in the browser's IndexedDB after the first visit.

### Rebuild Knowledge Index

If you modify `knowledge/habs.md`, regenerate the index:

```bash
# With real embeddings (requires internet, uses Hugging Face Transformers.js):
npm run build-index

# With offline placeholder embeddings (for CI / no-internet environments):
npx tsx scripts/build-index-offline.ts
```

The output is written to `public/data/knowledge-index.json` (and copied to `app/data/` by the script).

### Build for Production

```bash
npm run build
```

Outputs static files to `./out/`. Requires `public/data/knowledge-index.json` to exist.

---

## Deployment

Deployment is automated via GitHub Actions (`.github/workflows/deploy.yml`):

1. Triggered on push to `main` or manual `workflow_dispatch`
2. Runs `build-index-offline.ts` (offline-safe placeholder embeddings)
3. Runs `next build` with `GITHUB_ACTIONS=true` (sets `basePath` for GitHub Pages)
4. Publishes `./out` to the `gh-pages` branch via `peaceiris/actions-gh-pages`

**Environment Variable:**
- `GITHUB_ACTIONS=true` — automatically set by GitHub Actions; triggers `basePath` configuration in `next.config.mjs`

---

## LLM & Model Details

| | Value |
|---|---|
| LLM | `Qwen3-0.6B-q4f16_1-MLC` (4-bit quantised, ~350 MB) |
| Embedder | `Xenova/all-MiniLM-L6-v2` (~23 MB ONNX/WASM, 384-dim) |
| Temperature | 0.3 |
| Max tokens (default) | 256 |
| Max tokens (thinking mode) | 512 |
| Context window | 2048 tokens |

**Extended Thinking Mode:** When the user enables the thinking toggle, `/think` or `/nothink` is appended to the system prompt (Qwen3's mechanism). Responses may include `<think>...</think>` blocks, which are parsed by `think-parser.ts` and shown in a collapsible accordion in `MessageBubble.tsx`.

---

## UI & Styling Conventions

- **Framework:** Tailwind CSS with custom CSS variables defined in `globals.css`
- **Color theme:** Navy + gold (Haberdashers' school colours)
  - Background: `--bg-primary` (dark navy)
  - Accent: `--gold` (#C9A84C)
  - Surface: `--bg-secondary`, `--bg-tertiary`
- **Font:** System default (no external font loaded)
- **Animations:** Defined in `globals.css` (`@keyframes`): `fadeIn`, `slideUp`, `pulse`, `typing-blink`
- **No component library** — all components are hand-coded with Tailwind utility classes

When adding new UI components, follow the existing pattern:
- Use `className` with Tailwind utilities
- Reference CSS variables via `text-[var(--gold)]` syntax
- Keep components in `app/components/`

---

## TypeScript Conventions

- `strict: true` in `tsconfig.json` — all types must be explicit
- Path alias `@/*` maps to `./app/*` (e.g. `import { ... } from '@/lib/types'`)
- All shared types live in `app/lib/types.ts`
- Worker message types are defined in `types.ts` and typed at both ends of `postMessage`

---

## Knowledge Base

The only source of school facts is `knowledge/habs.md`. It is structured as:

- School Overview
- School Structure (Junior/Senior)
- Leadership
- Mission, Vision, Values
- Admissions (4+, 7+, 11+, 13+, 16+, Occasional Entry)
- Frequently Asked Questions
- Fees (2025–26 academic year)

**To update facts:** Edit `knowledge/habs.md`, then run `npm run build-index` to regenerate embeddings and update `public/data/knowledge-index.json`.

**Chunking strategy:** Sections >350 tokens are split on paragraph boundaries; sections <30 tokens are merged into the previous chunk. Configured in `scripts/build-index.ts`.

**Important:** The system prompt (`app/lib/prompts.ts`) instructs the LLM to use *only* the retrieved context and quote exact figures. Do not add information to the system prompt itself — put it in `knowledge/habs.md` instead.

---

## No Tests

There are currently no automated tests in this project. No test framework (Jest, Vitest, etc.) is configured. When adding tests in future, Vitest is recommended given the Vite/Next.js ecosystem.

---

## Known Constraints & Gotchas

1. **SSR is disabled.** `app/page.tsx` uses `dynamic(..., { ssr: false })` for `ChatWindow`. Do not add server-side data fetching or `getServerSideProps` — this is a static export.

2. **Webpack polyfills are disabled.** `next.config.mjs` explicitly aliases `fs`, `path`, `crypto`, `stream`, `util`, `os` to false. Do not import Node.js built-ins in browser code.

3. **Minification is disabled.** Terser breaks ONNX `.mjs` imports. Do not re-enable minification without testing the embedder thoroughly.

4. **COOP/COEP headers are required** for `SharedArrayBuffer` (used by WebGPU). These are provided by `public/coi-serviceworker.js` on GitHub Pages. Local dev relies on Next.js custom headers in `next.config.mjs`.

5. **IndexedDB version invalidation:** If you change the knowledge index format, update the version string in `retrieval-worker.ts` to force users to re-download the index.

6. **`basePath` is set dynamically.** In GitHub Actions (`GITHUB_ACTIONS=true`), `basePath` is set to `/${repoName}` derived from `GITHUB_REPOSITORY`. All static asset references must use `next/image` or relative paths that respect this base path.

7. **Worker file paths** in `engine.ts` and `rag.ts` use `new URL('...', import.meta.url)` — this is Next.js/webpack's mechanism for bundling workers. Do not change to string paths.

---

## Starter Questions & Prompt

Starter questions shown on the welcome screen are defined in `app/lib/prompts.ts` (`STARTER_QUESTIONS` array). Edit this array to change the chips shown to new users.

The system prompt (`SYSTEM_PROMPT` in `prompts.ts`) should remain concise — it is prepended to every conversation. Knowledge should live in the knowledge base, not the system prompt.
