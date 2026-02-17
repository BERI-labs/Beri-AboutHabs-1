# Beri — Technical Specification v4

**Fully Local, Client-Side Hybrid RAG for Haberdashers' Boys' School**

---

## 1. Overview

Beri is a browser-based AI assistant for Haberdashers' Boys' School (Habs Boys). It runs entirely client-side using WebLLM with Qwen3-0.6B for generation and Orama + Transformers.js for hybrid retrieval (BM25 + vector search). No external APIs. No server. Fully offline after first model download.

| Spec | Value |
|------|-------|
| LLM | Qwen3-0.6B-q4f16_1-MLC (4-bit quantized, WebGPU) |
| Embedder | all-MiniLM-L6-v2 via Transformers.js (ONNX/WASM, ~23 MB) |
| Search engine | Orama (<2 KB, JS-native, hybrid BM25 + vector) |
| Context window | 2048 tokens (hard cap) |
| Hybrid weights | α = 0.4 (40% vector, 60% text) |
| Thinking mode | Off by default; user toggle with performance warning |
| Temperature | 0.3 |
| max_tokens | 256 (default) / 512 (thinking mode) |
| Target total response | ≤ 15s on a normal laptop (e.g., Dell Latitude) |
| LLM workflow | Identical to chat.webllm.ai demo |
| External APIs | None |

---

## 2. Brand & UI Theme

*Unchanged from v3. Full details in v3 §2.*

### 2.1 Colour Palette

```css
:root {
  --beri-navy:         #0B1A3B;
  --beri-navy-light:   #122552;
  --beri-navy-mid:     #1A3068;
  --beri-blue:         #2B4A8E;
  --beri-blue-light:   #4A6DB5;
  --beri-gold:         #D4A843;
  --beri-gold-light:   #E8C96A;
  --beri-white:        #F0F2F7;
  --beri-white-soft:   #B8BDD0;
  --beri-surface:      #0E1F45;
  --beri-user-bubble:  #1C3A6E;
  --beri-error:        #E85454;
  --beri-success:      #4ADE80;
}
```

### 2.2 Design Direction

Dark navy dominant, gold accent, white text. No light mode. `beri-logo.png` (horizontal) on loading/welcome screens. `favicon.png` (blueberry) as browser tab icon and assistant avatar. Assistant bubbles: `--beri-surface` with gold left-border. User bubbles: `--beri-user-bubble`, right-aligned.

### 2.3 Application States

**LOADING** — Full-screen navy with centred logo. Two-phase progress bar in gold: Phase 1 shows LLM download (~350 MB), Phase 2 shows embedder download (~23 MB). Both download in parallel. Subsequent visits: ~2–3s warm boot from IndexedDB/cache.

**WELCOME** — Logo in header. Welcome message. 6–8 starter question chips (gold-outlined pills). Thinking-mode toggle in settings.

**CHATTING** — Standard chat. Streaming with blinking gold cursor. Collapsible "Sources" section after each response showing chunk titles + hybrid scores.

**THINKING MODE ACTIVE** — Gold "🧠 Thinking" badge. `<think>` blocks hidden or in collapsible accordion.

---

## 3. Dataset

*Unchanged from v3. Full details in v3 §3.*

Source: `Haberdashers_Boys_School_Dataset_Improved.md`. 34 sections, ~2,966 words, ~3,856 tokens. A-Level results verified from official PDFs (2025: 46.52% A*, 78.91% A*–A; 2024: 40.69% A*, 75.55% A*–A).

---

## 4. Retrieval: Hybrid Search with Orama

This is the primary architectural change from v3. The custom ~120-line BM25 implementation is replaced with Orama's built-in hybrid search, combining full-text BM25 with vector similarity from pre-computed embeddings.

### 4.1 Why Hybrid (and Why Now)

v3's BM25-only approach was correct for the dataset size and query profile. Hybrid search is an upgrade, not a fix. The benefits:

**BM25 still handles the majority case.** Most parent queries are keyword-heavy: "Year 7 fees", "11+ deadline 2026", "Headmaster". BM25 matches these directly and precisely. This is why the hybrid weight favours text (60%) over vector (40%).

**Vectors catch what keywords miss.** A parent asking "How do I get financial help?" won't match the word "bursary" via BM25. A parent asking "What support is there for my child's wellbeing?" won't match "pastoral care" or "House system". Vector search maps intent to meaning, rescuing these queries.

**Orama replaces custom code with a better library.** Orama is <2 KB, JS-native, includes stemming and typo tolerance out of the box, has a built-in hybrid mode with configurable weights, and ships with an IndexedDB persistence plugin. It is strictly better than 120 lines of hand-rolled BM25.

**Minimal cost.** The embedding model (all-MiniLM-L6-v2) adds ~23 MB download and ~20–30ms per-query latency. It runs on CPU via WASM, so there is zero GPU contention with the LLM. Chunk embeddings are pre-computed at build time — only the user's query needs real-time embedding.

### 4.2 Hybrid Weight Rationale: α = 0.4

Orama's hybrid mode computes: `H = (1 − α)K + αV` where K is the BM25 score and V is the vector similarity score.

The PDF proposes α = 0.7 (70% vector). This is too high for the Habs dataset. Analysis of likely query patterns:

| Query type | Example | Winner | Frequency |
|------------|---------|--------|-----------|
| Exact keyword lookup | "Year 7 fees", "11+ deadline" | BM25 | ~50% |
| Named entity | "Who is the Headmaster?", "What are the Houses?" | BM25 | ~20% |
| Numeric/tabular | "GCSE grade for Physics A-Level" | BM25 | ~10% |
| Semantic intent | "How do I get financial help?" | Vector | ~10% |
| Conceptual | "What's the school's approach to wellbeing?" | Vector | ~10% |

~80% of queries are keyword-dominant. α = 0.4 (40% vector, 60% text) preserves keyword precision for the majority while still catching the ~20% of semantic queries that BM25 would miss.

This weight is a starting default and should be tuned after testing with real parent queries.

### 4.3 Orama Schema and Initialisation

```typescript
import { create, insert, search } from "@orama/orama";
import { persist, restore } from "@orama/plugin-data-persistence";

const ORAMA_SCHEMA = {
  text: "string",                 // Full chunk text → BM25 indexing
  title: "string",                // Section heading → BM25 + display
  embedding: "vector[384]",       // Pre-computed all-MiniLM-L6-v2 (384-dim)
  section: "string",              // Metadata tag (e.g., "Admissions", "Fees")
  chunkIndex: "number",           // Stable sort key for prefix caching
} as const;

export async function initOrama() {
  // Try warm boot from IndexedDB first
  try {
    const persisted = await loadFromIndexedDB("beri-orama-index");
    if (persisted) {
      const db = await restore("json", persisted);
      return db;
    }
  } catch {
    // Fall through to cold init
  }

  // Cold init: create from bundled data
  const db = await create({ schema: ORAMA_SCHEMA });
  const chunks = await loadBundledChunks(); // from knowledge-index.json
  for (const chunk of chunks) {
    await insert(db, chunk);
  }

  // Persist for next warm boot
  const serialized = await persist(db, "json");
  await saveToIndexedDB("beri-orama-index", serialized);

  return db;
}
```

### 4.4 Hybrid Search Execution

```typescript
import { search } from "@orama/orama";

export async function hybridSearch(
  db: OramaDB,
  queryText: string,
  queryEmbedding: Float32Array,
  limit: number = 2,
): Promise<SearchResult[]> {
  const results = await search(db, {
    term: queryText,
    mode: "hybrid",
    vector: {
      value: Array.from(queryEmbedding),
      property: "embedding",
    },
    hybridWeights: {
      text: 0.6,   // BM25 / lexical
      vector: 0.4, // Semantic / vector
    },
    limit,
    similarity: 0.5, // Minimum cosine similarity threshold
  });

  // Sort by chunkIndex for stable prefix caching (§4.7)
  return results.hits
    .map((hit) => ({
      chunk: hit.document,
      score: hit.score,
    }))
    .sort((a, b) => a.chunk.chunkIndex - b.chunk.chunkIndex);
}
```

### 4.5 Fulltext-Only Fallback

If the embedding model fails to load (out of memory, unsupported browser, download error), Orama gracefully degrades to BM25-only search:

```typescript
export async function fulltextFallback(
  db: OramaDB,
  queryText: string,
  limit: number = 2,
): Promise<SearchResult[]> {
  const results = await search(db, {
    term: queryText,
    mode: "fulltext",
    limit,
  });

  return results.hits
    .map((hit) => ({
      chunk: hit.document,
      score: hit.score,
    }))
    .sort((a, b) => a.chunk.chunkIndex - b.chunk.chunkIndex);
}
```

This means Beri always works. Hybrid search when available, BM25 when not. The user never sees an error — they just get slightly less sophisticated retrieval.

### 4.6 Chunking

Unchanged from v3. Split on `---` horizontal rules (35 separators → ~34 segments). Merge segments under 30 tokens into the previous. Sub-split segments over 350 tokens on paragraph boundaries. Expected output: **~30–34 chunks**, mostly 50–250 tokens. Tables preserved intact.

The PDF proposes recursive character splitting (500–800 chars, 10% overlap). This is rejected because the dataset was specifically structured with `---` boundaries that align with semantic topics. Character splitting would break fee tables, split the 11+ process description mid-sentence, and produce chunks that cross topic boundaries. The `---` approach yields cleaner, more self-contained chunks that work better for both BM25 (terms stay grouped by topic) and vector search (embeddings capture coherent meaning).

### 4.7 Stable Prefix Caching

Adopted from the PDF. Sorting retrieved chunks by `chunkIndex` (their position in the dataset) rather than by score ensures that the same two chunks always appear in the same order in the prompt, regardless of which scored higher. This improves WebLLM's KV cache hit rate — the system prompt + context prefix stays identical across queries that retrieve the same chunks, so prefill only needs to process the new question.

Prompt structure (most-stable first, most-dynamic last):

```
[System Prompt — always identical]
[RAG Context — sorted by chunkIndex, semi-stable]
[Conversation History — dynamic]
[User Question — dynamic]
```

This ordering maximises the prefix that can be cached between requests.

---

## 5. Embedding: Transformers.js + all-MiniLM-L6-v2

### 5.1 Model Choice

all-MiniLM-L6-v2 is the standard choice for in-browser embedding:

| Property | Value |
|----------|-------|
| Dimensions | 384 |
| ONNX file size (quantized) | ~23 MB |
| Per-query latency (WASM/CPU) | ~20–30 ms |
| Pooling | Mean |
| Normalisation | L2 |
| Runtime | Transformers.js v3+ (ONNX Runtime WASM) |

It runs entirely on CPU via WebAssembly. This is intentional — the GPU is reserved for WebLLM's Qwen3 inference. There is zero resource contention between embedding and generation.

### 5.2 Pre-Computed Chunk Embeddings

Chunk embeddings are generated at build time, not at runtime. The build script (§9) processes each chunk through all-MiniLM-L6-v2 and stores the resulting 384-dimensional vector in the Orama index alongside the text.

```
34 chunks × 384 floats × 4 bytes = ~52 KB
```

This 52 KB is included in the bundled `knowledge-index.json`. At runtime, only the user's query needs to be embedded (~20–30 ms). The chunks are never re-embedded.

### 5.3 Embedder Initialisation (Retrieval Worker)

```typescript
// worker/retrieval-worker.ts
import { pipeline, type FeatureExtractionPipeline } from "@huggingface/transformers";

let embedder: FeatureExtractionPipeline | null = null;
let embedderReady = false;

async function initEmbedder(onProgress?: (p: number) => void): Promise<void> {
  try {
    embedder = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", {
      dtype: "q8",                   // Quantized for smaller download
      device: "wasm",                // Force CPU — GPU is for the LLM
      progress_callback: (data: any) => {
        if (data.status === "progress" && onProgress) {
          onProgress(data.progress);
        }
      },
    });
    embedderReady = true;
  } catch (e) {
    console.warn("Embedder failed to load, falling back to fulltext-only:", e);
    embedderReady = false;
  }
}

async function embedQuery(text: string): Promise<Float32Array | null> {
  if (!embedder) return null;
  const output = await embedder(text, { pooling: "mean", normalize: true });
  return new Float32Array(output.data);
}
```

### 5.4 Loading Strategy

The embedding model loads in parallel with the LLM, not sequentially:

```
T+0ms     App starts
          ├─ Worker 1 (LLM): WebLLM loads Qwen3 from IndexedDB/network (~350 MB)
          └─ Worker 2 (Retrieval): Transformers.js loads MiniLM from cache/network (~23 MB)
                                   Orama restores index from IndexedDB (<200ms)

T+2-3s    Both workers ready (warm boot)
          App transitions from LOADING → WELCOME
```

If the embedder is still loading when the user sends their first query, the retrieval worker falls back to fulltext-only mode for that query and switches to hybrid mode once the embedder is ready. This guarantees instant responsiveness.

---

## 6. Context Window Budget (2048)

| Component | Tokens | Notes |
|-----------|--------|-------|
| System prompt | ~75 | Lean and distilled (see §7) |
| Retrieved chunks (top 2) | ~200–300 | 2 chunks, avg ~113 tokens each |
| User question | ~30–50 | |
| Conversation history (1 prior turn) | ~150–200 | Raw Q + A, not context-augmented |
| **Total input** | **~450–620** | |
| Remaining for generation | ~1,430–1,600 | |
| max_tokens | 256 default / 512 thinking | Most answers naturally stop at 60–120 tokens |

The PDF suggests `limit: 5` results from hybrid search. This is rejected. At ~113 tokens per chunk, 5 chunks would consume ~565 tokens of context — over a quarter of the 2048 window, leaving insufficient room for history and generation. With hybrid search improving retrieval precision, the correct chunk is more likely to be ranked #1. **Top-K = 2** is the right choice: one primary match, one fallback.

### 6.1 Latency Budget

The target is ≤ 15 seconds for a complete response on a normal laptop (e.g., Dell Latitude, MacBook Air, standard Chromebook) — the same devices where the WebLLM demo already runs comfortably. Beri uses the identical WebLLM workflow (§8), so if the demo completes within 15 seconds, Beri does too.

Retrieval adds ~25–35 ms (embedding + Orama search) before the LLM call. This is invisible — less than a single animation frame.

---

## 7. System Prompt

```
You are Beri, an assistant for Haberdashers' Boys' School (Habs Boys). Answer using ONLY the provided context. Quote exact figures for dates, fees, and grades. If the context doesn't answer the question, say so. Keep answers to 1–3 sentences.
```

~75 tokens. Unchanged from v3. Thinking mode controlled via `/think` or `/nothink` appended by the orchestrator.

---

## 8. LLM Workflow: Identical to chat.webllm.ai

Beri's LLM inference pipeline must be **exactly the same** as the [WebLLM Chat demo](https://chat.webllm.ai/) ([source: mlc-ai/web-llm-chat](https://github.com/mlc-ai/web-llm-chat)). This is the single most important architectural decision in Beri. The demo already runs impressively fast on normal laptops, Chromebooks, and even mobile phones once weights are fetched. Beri does not need to re-engineer, optimise, or deviate from this workflow in any way — it just needs to inject RAG context into the messages array before the same `engine.chat.completions.create()` call.

### 8.1 How web-llm-chat Works (In Depth)

The web-llm-chat demo uses the `@mlc-ai/web-llm` package with the following architecture:

**Layer 1: The Web Worker (4 lines)**

The demo offloads all GPU computation to a dedicated Web Worker. The worker file is minimal — it just creates an `MLCEngine` and wraps it in a handler that routes messages from the main thread:

```typescript
// worker.ts (the demo's actual pattern)
import { MLCEngineWorkerHandler, MLCEngine } from "@mlc-ai/web-llm";
const engine = new MLCEngine();
const handler = new MLCEngineWorkerHandler(engine);
self.onmessage = (msg: MessageEvent) => handler.onmessage(msg);
```

This is the entire worker. The `MLCEngineWorkerHandler` handles all the complexity — loading model weights, initialising WebGPU, managing the KV cache, running inference, and streaming tokens back. The demo does not touch any of this internals. Neither does Beri.

**Layer 2: The Engine Proxy (main thread)**

On the main thread, the demo creates a `WebWorkerMLCEngine` (or `ServiceWorkerMLCEngine`) that acts as a transparent proxy. Every method call on this proxy is serialised into a message, sent to the worker, processed there, and the result is sent back. The proxy exposes the exact same `MLCEngineInterface` as a direct `MLCEngine`, so the calling code doesn't know or care that inference is happening in a worker:

```typescript
import {
  CreateWebWorkerMLCEngine,
  prebuiltAppConfig,
  type WebWorkerMLCEngine,
  type InitProgressReport,
} from "@mlc-ai/web-llm";

const engine: WebWorkerMLCEngine = await CreateWebWorkerMLCEngine(
  new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }),
  selectedModelId,
  {
    appConfig: {
      ...prebuiltAppConfig,
      useIndexedDBCache: true,
    },
    initProgressCallback: (report: InitProgressReport) => {
      // Update loading UI with report.text and report.progress
    },
    logLevel: "SILENT",
  },
);
```

This call does everything: downloads the model WASM library and weight shards (or loads them from IndexedDB cache), initialises WebGPU, allocates the KV cache, and resolves the promise when the engine is ready. First visit downloads ~350 MB; subsequent visits load from IndexedDB in ~2 seconds.

**Layer 3: Chat Completions (OpenAI-compatible API)**

Once the engine is ready, the demo uses the standard OpenAI-style `chat.completions.create()` method. This is identical to calling the OpenAI API — same message format, same streaming interface, same parameters:

```typescript
const messages = [
  { role: "system", content: "You are a helpful assistant." },
  { role: "user", content: "Hello!" },
];

const chunks = await engine.chat.completions.create({
  messages,
  temperature: 1,
  stream: true,
  stream_options: { include_usage: true },
});

let reply = "";
for await (const chunk of chunks) {
  reply += chunk.choices[0]?.delta.content || "";
  updateUI(reply); // Stream to UI
  if (chunk.usage) {
    console.log(chunk.usage); // Only last chunk has usage stats
  }
}
```

That's it. The demo does not configure `max_tokens`, does not set `top_p`, does not manage the KV cache, does not handle WebGPU allocation. It just passes messages and streams the response. All optimisation is internal to the `@mlc-ai/web-llm` package.

**Layer 4: Multi-Round Chat (automatic KV cache reuse)**

For multi-round conversations, the demo simply accumulates messages in the array and passes the full history each time. WebLLM internally optimises this — when the prefix of the message array matches a previous request, it reuses the cached KV state and only prefills the new tokens. This is why multi-round chat in the demo feels instant for the prefill phase:

```typescript
// Turn 1
const messages = [
  { role: "system", content: systemPrompt },
  { role: "user", content: "What is 2+2?" },
];
await engine.chat.completions.create({ messages, stream: true });

// Turn 2 — WebLLM detects the prefix matches and reuses KV cache
messages.push({ role: "assistant", content: "4" });
messages.push({ role: "user", content: "And 3+3?" });
await engine.chat.completions.create({ messages, stream: true });
```

**What the demo does NOT do:**
- Does not call `engine.resetChat()` between turns (this would clear the KV cache)
- Does not set custom `context_window_size` or `prefill_chunk_size` overrides
- Does not use `appConfig.model_list` with custom model URLs (uses `prebuiltAppConfig`)
- Does not manage WebGPU resources manually
- Does not implement any abort/timeout mechanism (the model just runs until EOS)

### 8.2 What Beri Does Identically

Beri uses **the exact same 4-layer architecture** as web-llm-chat. The only code that touches WebLLM is:

```typescript
// === LAYER 1: Worker (identical to demo) ===
// worker/llm-worker.ts — EXACTLY 4 lines, no changes
import { MLCEngineWorkerHandler, MLCEngine } from "@mlc-ai/web-llm";
const engine = new MLCEngine();
const handler = new MLCEngineWorkerHandler(engine);
self.onmessage = (msg: MessageEvent) => handler.onmessage(msg);


// === LAYER 2: Engine init (identical to demo, different model ID) ===
import {
  CreateWebWorkerMLCEngine,
  prebuiltAppConfig,
  type WebWorkerMLCEngine,
} from "@mlc-ai/web-llm";

const engine = await CreateWebWorkerMLCEngine(
  new Worker(new URL("./worker/llm-worker.ts", import.meta.url), {
    type: "module",
  }),
  "Qwen3-0.6B-q4f16_1-MLC",  // ← only difference: specific model ID
  {
    appConfig: {
      ...prebuiltAppConfig,     // ← uses the SAME prebuilt config as the demo
      useIndexedDBCache: true,  // ← same caching strategy as the demo
    },
    initProgressCallback: onProgress,
    logLevel: "SILENT",
  },
);


// === LAYER 3: Chat completions (identical API, RAG context injected into messages) ===
const chunks = await engine.chat.completions.create({
  messages,     // ← same format, just includes RAG context in the user message
  stream: true, // ← same streaming
  temperature: 0.3,
  max_tokens: 256,
});

let reply = "";
for await (const chunk of chunks) {
  reply += chunk.choices[0]?.delta.content || "";
  onStreamChunk(reply);
}
```

**The only difference between Beri and the demo is the content of the `messages` array.** The demo passes raw user input. Beri passes user input wrapped with RAG context. Everything else — the worker, the engine initialisation, the streaming interface, the KV cache management, the WebGPU acceleration — is identical.

### 8.3 What Beri Does Differently (RAG Injection Only)

The sole deviation from the demo is that Beri constructs the messages array with retrieved context before passing it to the same `engine.chat.completions.create()` call. Here is the complete message assembly:

```typescript
// This is what the demo does:
const demoMessages = [
  { role: "user", content: "What are the Year 7 fees?" },
];

// This is what Beri does instead:
const beriMessages = [
  {
    role: "system",
    content: "You are Beri, an assistant for Haberdashers' Boys' School (Habs Boys). Answer using ONLY the provided context. Quote exact figures for dates, fees, and grades. If the context doesn't answer the question, say so. Keep answers to 1–3 sentences.\n/nothink",
  },
  // [Optional: 1 previous turn for conversational context]
  // { role: "user", content: previousQuestion },
  // { role: "assistant", content: previousAnswer },
  {
    role: "user",
    content: `Context:
[Tuition Fees 2025–26]
All fees include 20% VAT from January 2025. Senior School (Years 7–11): £8,686 termly (exc VAT), £10,423 termly (inc VAT), £31,269 annually (inc VAT)...

[11+ Year 7 Entry]
For September 2026 entry. Registration deadline: Thursday 6 November 2025...

Question: What are the Year 7 fees?`,
  },
];

// Then the SAME call as the demo:
const chunks = await engine.chat.completions.create({
  messages: beriMessages,
  stream: true,
  temperature: 0.3,
  max_tokens: 256,
});
```

That's the entirety of Beri's deviation from the demo. The `messages` array has a system prompt, optional history, and context-augmented user input. The `engine.chat.completions.create()` call, the streaming loop, and everything downstream is byte-for-byte identical to web-llm-chat.

### 8.4 Why This Guarantees ≤ 15s on a Normal Laptop

The demo already runs within 15 seconds for a full response on normal hardware (Dell Latitude, MacBook Air, Chromebook, even phones). Beri cannot be slower than the demo because:

1. **Same engine, same worker, same WebGPU pipeline.** Beri uses `prebuiltAppConfig` from the `@mlc-ai/web-llm` package — the exact same model library WASM, the exact same weight shards, the exact same KV cache allocation. There is zero performance difference at the inference layer.

2. **Shorter prompts than typical demo usage.** A typical demo conversation accumulates hundreds of tokens of history. Beri's prompt is ~450–620 tokens total (system prompt + 2 chunks + question + 1 turn of history). This is less than a typical 3-turn conversation in the demo, meaning Beri's prefill is actually faster.

3. **Shorter outputs than typical demo usage.** The demo lets users ask open-ended questions that produce 200–500 token responses. Beri's system prompt instructs "Keep answers to 1–3 sentences", resulting in 60–120 token responses. Shorter output = faster completion.

4. **max_tokens = 256 as a safety cap.** Even if the model doesn't stop naturally, generation is hard-capped at 256 tokens. On the slowest hardware where the demo runs (which is already within 15s for comparable output lengths), 256 tokens at the demo's decode speed completes well within budget.

5. **Retrieval overhead is invisible.** The ~25–35 ms for Orama hybrid search + query embedding happens on CPU in a separate worker before the LLM call even starts. It adds less than one frame of latency.

If the demo runs within 15 seconds on a Dell Latitude for an 80-token response, Beri will too — because it is the demo, with a different system prompt.

### 8.5 Service Worker Option

web-llm-chat supports both Web Worker and Service Worker backends. The Service Worker option keeps the model loaded across page navigations — the user can close the tab, reopen it, and the model is still warm in the Service Worker. This eliminates the ~2 second warm-boot time on return visits.

Beri uses Web Worker by default (simpler, more reliable). But the architecture supports switching to Service Worker with minimal code change:

```typescript
// Web Worker (default — used in Beri)
const engine = await CreateWebWorkerMLCEngine(worker, modelId, config);

// Service Worker (optional upgrade — identical API)
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register(
    new URL("./worker/llm-worker.ts", import.meta.url),
    { type: "module" },
  );
}
const engine = await CreateServiceWorkerMLCEngine(modelId, config);
```

The rest of the code (chat completions, streaming, RAG orchestration) is identical for both backends. This is a deployment choice, not an architectural one.

---

## 9. RAG Orchestrator

The orchestrator now coordinates between the retrieval worker (Orama + embedder) and the LLM worker (WebLLM).

```typescript
import type { ChatCompletionMessageParam } from "@mlc-ai/web-llm";

const SYSTEM_PROMPT = `You are Beri, an assistant for Haberdashers' Boys' School (Habs Boys). Answer using ONLY the provided context. Quote exact figures for dates, fees, and grades. If the context doesn't answer the question, say so. Keep answers to 1–3 sentences.`;

interface SearchResult {
  chunk: { title: string; text: string; chunkIndex: number };
  score: number;
}

export class RAGOrchestrator {
  private retrievalWorker: Worker;
  private lastUserQuery: string | null = null;
  private lastAssistantResponse: string | null = null;
  private thinkingMode: boolean = false;

  constructor(retrievalWorker: Worker) {
    this.retrievalWorker = retrievalWorker;
  }

  setThinkingMode(enabled: boolean) {
    this.thinkingMode = enabled;
  }

  async search(query: string): Promise<SearchResult[]> {
    return new Promise((resolve) => {
      const id = crypto.randomUUID();
      const handler = (e: MessageEvent) => {
        if (e.data.id === id) {
          this.retrievalWorker.removeEventListener("message", handler);
          resolve(e.data.results);
        }
      };
      this.retrievalWorker.addEventListener("message", handler);
      this.retrievalWorker.postMessage({ type: "search", query, id });
    });
  }

  buildMessages(
    userQuery: string,
    sources: SearchResult[],
  ): ChatCompletionMessageParam[] {
    // Sources already sorted by chunkIndex from retrieval worker
    const contextBlock = sources
      .map((r) => `[${r.chunk.title}]\n${r.chunk.text}`)
      .join("\n\n");

    const systemContent = this.thinkingMode
      ? SYSTEM_PROMPT + "\n/think"
      : SYSTEM_PROMPT + "\n/nothink";

    const messages: ChatCompletionMessageParam[] = [
      { role: "system", content: systemContent },
    ];

    // RAG context injected after system prompt, before history (§4.7)
    // This maximises prefix cache hits
    const userContent = contextBlock
      ? `Context:\n${contextBlock}\n\nQuestion: ${userQuery}`
      : `Question: ${userQuery}`;

    if (this.lastUserQuery && this.lastAssistantResponse) {
      messages.push(
        { role: "user", content: this.lastUserQuery },
        { role: "assistant", content: this.lastAssistantResponse },
      );
    }

    messages.push({ role: "user", content: userContent });

    return messages;
  }

  addToHistory(userQuery: string, assistantResponse: string) {
    this.lastUserQuery = userQuery;
    this.lastAssistantResponse = assistantResponse
      .replace(/<think>[\s\S]*?<\/think>/g, "")
      .trim();
  }

  resetHistory() {
    this.lastUserQuery = null;
    this.lastAssistantResponse = null;
  }
}
```

---

## 10. Retrieval Worker

The retrieval worker runs Orama and Transformers.js on a dedicated thread, separate from both the main thread (UI) and the LLM worker (GPU inference).

```typescript
// worker/retrieval-worker.ts
import { create, insert, search } from "@orama/orama";
import { persist, restore } from "@orama/plugin-data-persistence";
import { pipeline, type FeatureExtractionPipeline } from "@huggingface/transformers";

let db: any = null;
let embedder: FeatureExtractionPipeline | null = null;
let embedderReady = false;

// --- Initialisation ---

async function init() {
  // 1. Load Orama index (fast — bundled JSON or IndexedDB)
  try {
    const cached = localStorage.getItem("beri-orama-version");
    if (cached === CURRENT_INDEX_VERSION) {
      db = await restore("json", await loadFromIndexedDB("beri-orama"));
    }
  } catch { /* fall through */ }

  if (!db) {
    db = await create({
      schema: {
        text: "string",
        title: "string",
        embedding: "vector[384]",
        section: "string",
        chunkIndex: "number",
      },
    });
    const chunks = await (await fetch("/data/knowledge-index.json")).json();
    for (const chunk of chunks) {
      await insert(db, chunk);
    }
    const serialized = await persist(db, "json");
    await saveToIndexedDB("beri-orama", serialized);
    localStorage.setItem("beri-orama-version", CURRENT_INDEX_VERSION);
  }

  self.postMessage({ type: "orama-ready" });

  // 2. Load embedder (slower — ~23 MB ONNX model)
  try {
    embedder = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", {
      dtype: "q8",
      device: "wasm",
      progress_callback: (data: any) => {
        if (data.status === "progress") {
          self.postMessage({ type: "embedder-progress", progress: data.progress });
        }
      },
    });
    embedderReady = true;
    self.postMessage({ type: "embedder-ready" });
  } catch (e) {
    console.warn("Embedder unavailable, using fulltext-only:", e);
    self.postMessage({ type: "embedder-fallback" });
  }
}

// --- Search handler ---

async function handleSearch(query: string, id: string) {
  let results;

  if (embedderReady && embedder) {
    // Hybrid search
    const output = await embedder(query, { pooling: "mean", normalize: true });
    const queryVector = Array.from(output.data as Float32Array);

    results = await search(db, {
      term: query,
      mode: "hybrid",
      vector: {
        value: queryVector,
        property: "embedding",
      },
      hybridWeights: { text: 0.6, vector: 0.4 },
      limit: 2,
      similarity: 0.5,
    });
  } else {
    // Fulltext-only fallback
    results = await search(db, {
      term: query,
      mode: "fulltext",
      limit: 2,
    });
  }

  const mapped = results.hits
    .map((hit: any) => ({
      chunk: {
        title: hit.document.title,
        text: hit.document.text,
        chunkIndex: hit.document.chunkIndex,
      },
      score: hit.score,
    }))
    .sort((a: any, b: any) => a.chunk.chunkIndex - b.chunk.chunkIndex);

  self.postMessage({ type: "search-results", id, results: mapped });
}

// --- Message router ---

self.onmessage = (e: MessageEvent) => {
  const { type, query, id } = e.data;
  if (type === "init") init();
  if (type === "search") handleSearch(query, id);
};
```

### 10.1 Worker Architecture Summary

```
┌─────────────────────────────────────────────────────┐
│                    MAIN THREAD                       │
│  React UI (ChatWindow, MessageBubble, etc.)         │
│  RAGOrchestrator (coordinates workers)              │
├───────────────┬─────────────────────────────────────┤
│               │                                      │
│  ┌────────────▼───────────┐  ┌──────────────────┐   │
│  │  Worker 1: LLM         │  │  Worker 2:        │   │
│  │  ─────────────         │  │  Retrieval        │   │
│  │  WebLLM + Qwen3-0.6B  │  │  ──────────       │   │
│  │  WebGPU (GPU)          │  │  Orama (BM25)     │   │
│  │  Streaming generation  │  │  Transformers.js  │   │
│  │                        │  │  (CPU/WASM)       │   │
│  │  ~350 MB model         │  │  ~23 MB embedder  │   │
│  └────────────────────────┘  └──────────────────┘   │
└─────────────────────────────────────────────────────┘
```

GPU and CPU work are fully isolated. The LLM worker owns the GPU via WebGPU. The retrieval worker runs Orama and Transformers.js on CPU via WASM. Neither blocks the main thread.

---

## 11. Build Script

The build script is updated to pre-compute embeddings at build time using the same all-MiniLM-L6-v2 model.

```typescript
// scripts/build-index.ts
import { pipeline } from "@huggingface/transformers";
import { readFileSync, writeFileSync } from "fs";

async function buildIndex() {
  // 1. Load embedder
  const embedder = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", {
    dtype: "q8",
  });

  // 2. Parse dataset
  const raw = readFileSync("knowledge/habs.md", "utf-8");
  const sections = raw.split(/\n---\n/).filter((s) => s.trim());

  const chunks: any[] = [];
  let chunkIndex = 0;

  for (const section of sections) {
    const titleMatch = section.match(/^## (.+)$/m);
    const title = titleMatch ? titleMatch[1].trim() : `Chunk ${chunkIndex}`;
    const text = section
      .replace(/^## .+$/m, "")
      .replace(/\*\*Source:\*\*.+$/gm, "")
      .trim();

    if (!text || text.length < 20) continue;

    // Estimate tokens (~1.3 tokens per word)
    const wordCount = text.split(/\s+/).length;
    const estimatedTokens = Math.round(wordCount * 1.3);

    if (estimatedTokens > 350) {
      // Sub-split on paragraph boundaries
      const paragraphs = text.split(/\n\n+/);
      let buffer = "";
      let subIndex = 0;

      for (const para of paragraphs) {
        if (buffer && (buffer + "\n\n" + para).split(/\s+/).length * 1.3 > 300) {
          // Flush buffer as a chunk
          const embedding = await embedder(buffer, { pooling: "mean", normalize: true });
          chunks.push({
            text: buffer,
            title: subIndex === 0 ? title : `${title} (cont.)`,
            embedding: Array.from(embedding.data as Float32Array),
            section: classifySection(title),
            chunkIndex: chunkIndex++,
          });
          buffer = para;
          subIndex++;
        } else {
          buffer = buffer ? buffer + "\n\n" + para : para;
        }
      }
      if (buffer) {
        const embedding = await embedder(buffer, { pooling: "mean", normalize: true });
        chunks.push({
          text: buffer,
          title: subIndex === 0 ? title : `${title} (cont.)`,
          embedding: Array.from(embedding.data as Float32Array),
          section: classifySection(title),
          chunkIndex: chunkIndex++,
        });
      }
    } else if (estimatedTokens < 30 && chunks.length > 0) {
      // Merge into previous chunk
      const prev = chunks[chunks.length - 1];
      prev.text += "\n\n" + text;
      // Re-embed merged chunk
      const embedding = await embedder(prev.text, { pooling: "mean", normalize: true });
      prev.embedding = Array.from(embedding.data as Float32Array);
    } else {
      // Normal chunk
      const embedding = await embedder(text, { pooling: "mean", normalize: true });
      chunks.push({
        text,
        title,
        embedding: Array.from(embedding.data as Float32Array),
        section: classifySection(title),
        chunkIndex: chunkIndex++,
      });
    }
  }

  writeFileSync(
    "app/data/knowledge-index.json",
    JSON.stringify(chunks, null, 0), // Minified
  );

  console.log(`Built ${chunks.length} chunks with embeddings`);
  console.log(`Output: ${(JSON.stringify(chunks).length / 1024).toFixed(1)} KB`);
}

function classifySection(title: string): string {
  const t = title.toLowerCase();
  if (t.includes("fee") || t.includes("payment") || t.includes("vat") || t.includes("bursary") || t.includes("scholarship")) return "Financial";
  if (t.includes("admissions") || t.includes("entry") || t.includes("occasional") || t.includes("faq")) return "Admissions";
  if (t.includes("a-level") || t.includes("gcse") || t.includes("sixth form") || t.includes("diploma") || t.includes("senior") || t.includes("prep")) return "Academic";
  if (t.includes("sport") || t.includes("performance") || t.includes("house")) return "Co-Curricular";
  if (t.includes("history") || t.includes("leader") || t.includes("vision") || t.includes("strategic") || t.includes("overview")) return "About";
  return "General";
}

buildIndex();
```

Output: `knowledge-index.json` containing ~30–34 chunks, each with text, title, 384-dim embedding, section tag, and chunkIndex. Estimated file size: ~100–120 KB (the embeddings add ~52 KB to the ~40–60 KB of text data).

---

## 12. End-to-End Flow

```
T+0ms     User: "How do I get financial help?"

T+1ms     Main thread → Retrieval Worker: { type: "search", query: "..." }

T+1–25ms  Retrieval Worker embeds query via all-MiniLM-L6-v2 (WASM/CPU)

T+25–35ms Orama hybrid search (BM25 + cosine similarity):
          → "Bursaries" chunk (BM25: no keyword match, but vector: high
             similarity to "financial help" ↔ "means-tested financial support")
          → "Tuition Fees" chunk (BM25: partial match on "fees",
             vector: moderate similarity)

T+35ms    Sort by chunkIndex → Retrieval Worker → Main thread

T+36ms    RAGOrchestrator.buildMessages() → ~490 tokens total

T+37ms    Main thread → LLM Worker: engine.chat.completions.create()

T+200ms   Prefill complete (Qwen3-0.6B, ~490 tokens, WebGPU)

T+300ms   First token → UI starts streaming

T+300ms–  Streaming at 30–60 tok/s
T+3.0s    Model generates ~80 tokens then emits EOS

T+~3.0s   COMPLETE. "Beri: Bursaries are available for 11+, 13+, and 16+
           entry. They are means-tested and require a confidential income
           statement. A place must be offered first based on academic merit."
```

**Total response time: ~3 seconds** on mid-range hardware.

The key difference from v3: this query would have *failed* with BM25-only search. The word "bursary" does not appear in "How do I get financial help?" — BM25 would have retrieved irrelevant chunks. Vector search bridges the semantic gap.

---

## 13. Starter Questions

- "What are the school fees for Senior School?"
- "When is the 11+ registration deadline?"
- "What GCSE grades do I need for A-Level Physics?"
- "Who is the Headmaster?"
- "What were the 2025 A-Level results?"
- "What sports are played in autumn term?"
- "What are the six Houses?"
- "How do I get financial help?"

(The last question is changed from "How do I apply for a bursary?" to demonstrate hybrid search's advantage — this wording would not have matched with BM25 alone.)

---

## 14. Project Structure

```
beri/
├── app/
│   ├── layout.tsx
│   ├── page.tsx
│   ├── globals.css                    ← CSS variables (navy/gold/white)
│   ├── components/
│   │   ├── ChatWindow.tsx             ← Main orchestrator
│   │   ├── MessageList.tsx
│   │   ├── MessageBubble.tsx          ← Navy bubbles, gold accents
│   │   ├── InputBar.tsx
│   │   ├── LoadingScreen.tsx          ← Logo + gold progress bar (2-phase)
│   │   ├── WelcomeScreen.tsx          ← Starter question chips
│   │   ├── SourcePanel.tsx            ← Collapsible gold citations
│   │   └── ThinkingToggle.tsx         ← Gold toggle + warning toast
│   ├── lib/
│   │   ├── rag.ts                     ← RAG orchestrator (coordinates workers)
│   │   ├── engine.ts                  ← WebLLM init + streaming
│   │   ├── prompts.ts                 ← System prompt
│   │   ├── think-parser.ts            ← Strip/extract <think> blocks
│   │   └── types.ts
│   ├── worker/
│   │   ├── llm-worker.ts             ← WebLLM (4 lines, GPU)
│   │   └── retrieval-worker.ts       ← Orama + Transformers.js (CPU)
│   └── data/
│       └── knowledge-index.json       ← ~100–120 KB (text + embeddings)
├── knowledge/
│   └── habs.md                        ← Improved dataset
├── scripts/
│   └── build-index.ts                 ← Chunks + embeds at build time
├── public/
│   ├── favicon.png                    ← Blueberry icon
│   └── beri-logo.png                  ← Horizontal logo
├── next.config.mjs
├── tailwind.config.ts
├── tsconfig.json
└── package.json
```

Changes from v3:
- `bm25.ts` removed (replaced by Orama)
- `web-worker.ts` renamed to `llm-worker.ts`
- `retrieval-worker.ts` added (Orama + Transformers.js)
- `knowledge-index.json` grows from ~40–60 KB to ~100–120 KB (embeddings added)

---

## 15. Next.js Config

```javascript
const nextConfig = {
  output: "export",
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        path: false,
        crypto: false,       // Transformers.js may request this
      };
    }
    config.experiments = {
      ...config.experiments,
      asyncWebAssembly: true,
      topLevelAwait: true,
    };
    return config;
  },
  async headers() {
    return [{
      source: "/(.*)",
      headers: [
        { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
      ],
    }];
  },
};
export default nextConfig;
```

---

## 16. Dependencies

```json
{
  "dependencies": {
    "@mlc-ai/web-llm": "^0.2.80",
    "@orama/orama": "^3.0.0",
    "@orama/plugin-data-persistence": "^3.0.0",
    "@huggingface/transformers": "^3.0.0",
    "next": "^14.0.0",
    "react": "^18.0.0",
    "react-dom": "^18.0.0"
  },
  "devDependencies": {
    "@types/node": "^20.0.0",
    "@types/react": "^18.0.0",
    "autoprefixer": "^10.0.0",
    "postcss": "^8.0.0",
    "tailwindcss": "^3.0.0",
    "typescript": "^5.0.0",
    "ts-node": "^10.0.0"
  }
}
```

Three runtime dependencies beyond React/Next.js: `@mlc-ai/web-llm`, `@orama/orama` (+persistence plugin), `@huggingface/transformers`.

---

## 17. Performance Targets

The performance target is simple: **Beri must complete a full response within 15 seconds on a normal laptop**, the same hardware where the WebLLM demo (chat.webllm.ai) already runs well. Since Beri uses the identical WebLLM workflow with shorter prompts and shorter outputs than typical demo usage, this target is met by design.

| Metric | Target | How |
|--------|--------|-----|
| Query embedding | ~20–30 ms | all-MiniLM-L6-v2 (WASM/CPU), separate worker |
| Orama hybrid search | ~5–10 ms | JS-native, ~34 chunks |
| Total retrieval overhead | < 40 ms | Invisible before LLM call |
| LLM inference | Same as chat.webllm.ai | Identical engine, worker, and API |
| **Full response (normal laptop)** | **≤ 15s** | Same workflow as demo, shorter I/O |
| LLM download (first visit) | ~350 MB | Standard prebuiltAppConfig, IndexedDB cached |
| Embedder download (first visit) | ~23 MB | all-MiniLM-L6-v2 q8 ONNX, browser cached |
| Warm boot (return visit) | ~2–3s | LLM from IndexedDB, embedder from cache, Orama from IndexedDB |
| Knowledge index file | ~100–120 KB | Text + 384-dim embeddings |

---

## 18. Summary of Changes v3 → v4

| Aspect | v3 | v4 |
|--------|-----|-----|
| Search engine | Custom BM25 (~120 lines) | **Orama** (<2 KB, built-in BM25 + vector) |
| Retrieval mode | BM25 keyword-only | **Hybrid**: BM25 (60%) + vector (40%) |
| Embedder | None | **all-MiniLM-L6-v2** via Transformers.js (~23 MB) |
| Chunk embeddings | Not applicable | **Pre-computed at build time** (384-dim, ~52 KB) |
| Index persistence | JSON file loaded each visit | **IndexedDB** via Orama persistence plugin |
| LLM workflow | Custom engine setup with overrides | **Identical to chat.webllm.ai** — same worker, prebuiltAppConfig, streaming API |
| Performance target | Hardware-tiered (iGPU/mid/fast) | **≤ 15s on a normal laptop** — same as demo, guaranteed by identical workflow |
| Worker architecture | 1 worker (LLM) | **2 workers**: LLM (GPU, identical to demo) + Retrieval (CPU) |
| Retrieval latency | < 1 ms | **< 40 ms** (embedding + hybrid search) |
| First-visit download | ~350 MB | **~375 MB** (+23 MB embedder) |
| knowledge-index.json | ~40–60 KB | **~100–120 KB** (+52 KB embeddings) |
| Prefix caching | Not optimised | **Chunks sorted by chunkIndex** for stable KV cache |
| Fallback | N/A | **Fulltext-only mode** if embedder fails to load |
| JS bundle size | < 200 KB gzipped | **< 250 KB gzipped** (+Orama + Transformers.js stubs) |
| LLM quantization | q4f16_1 (**kept**) | q4f16_1 (PDF's q8 rejected — too large for iGPU) |
| Chunking | `---` splitting (**kept**) | `---` splitting (PDF's recursive splitting rejected) |
| Top-K results | 2 (**kept**) | 2 (PDF's limit=5 rejected — 2048 context constraint) |
| Hybrid weights | N/A | **α=0.4** (PDF's 0.7 adjusted — keyword-heavy dataset) |