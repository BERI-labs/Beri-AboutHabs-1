# Beri — Technical Specification v3

**Fully Local, Client-Side RAG for Haberdashers' Boys' School**

---

## 1. Overview

Beri is a browser-based AI assistant for Haberdashers' Boys' School (Habs Boys). It runs entirely client-side using WebLLM with Qwen3-0.6B, matching the latency of [chat.webllm.ai](https://chat.webllm.ai/) while providing RAG-grounded answers from a curated school knowledge base. No external APIs. No server. Fully offline after first model download.

| Spec | Value |
|------|-------|
| Model | Qwen3-0.6B-q4f16_1-MLC (4-bit quantized) |
| Runtime | WebLLM (WebGPU), Web Worker |
| Context window | 2048 tokens (hard cap) |
| Retrieval | BM25 keyword search on pre-built inverted index |
| Thinking mode | Off by default; user toggle with performance warning |
| Temperature | 0.3 |
| max_tokens | 256 (default) / 512 (thinking mode) |
| Target total response time | ≤ 10s mid-range GPU, ≤ 15s integrated GPU |
| External APIs | None |

---

## 2. Brand & UI Theme

### 2.1 Colour Palette

Extracted from the Beri logo and favicon — three blueberries with gold circuit-board traces on a dark navy background, with a dark navy leaf.

```css
:root {
  --beri-navy:         #0B1A3B;    /* Primary background, dominant colour */
  --beri-navy-light:   #122552;    /* Cards, panels, elevated surfaces */
  --beri-navy-mid:     #1A3068;    /* Hover states, secondary surfaces */
  --beri-blue:         #2B4A8E;    /* Blueberry body colour, accents */
  --beri-blue-light:   #4A6DB5;    /* Links, interactive elements */
  --beri-gold:         #D4A843;    /* Circuit traces, highlights, primary accent */
  --beri-gold-light:   #E8C96A;    /* Hover gold, sparkle accents */
  --beri-white:        #F0F2F7;    /* Primary text on dark backgrounds */
  --beri-white-soft:   #B8BDD0;    /* Secondary text, muted labels */
  --beri-surface:      #0E1F45;    /* Input fields, chat bubbles (assistant) */
  --beri-user-bubble:  #1C3A6E;    /* User message bubbles */
  --beri-error:        #E85454;    /* Error states */
  --beri-success:      #4ADE80;    /* Success/ready states */
}
```

### 2.2 Design Direction

- **Dominant dark navy** — the entire app lives on `--beri-navy`. Dark-first by design, not a light app with a dark mode.
- **Gold as the accent** — sparingly used for: the Beri logo circuit traces, active states, progress bars, the thinking-mode toggle, source citation highlights, and the blinking cursor during generation.
- **White for text** — clean, high-contrast `--beri-white` on navy. The soft off-white `#F0F2F7` reads better than pure `#FFFFFF` on dark backgrounds.
- **Typography** — a clean geometric sans-serif for body (e.g., DM Sans, Plus Jakarta Sans) paired with a slightly heavier weight for headings. Monospace for any code or data the model outputs.
- **Beri logo** — `beri-logo.png` (horizontal with text) on the loading/welcome screen. `favicon.png` (blueberry icon only) in the browser tab and as the assistant's avatar next to its messages.
- **Chat bubbles** — Assistant bubbles: `--beri-surface` with a subtle left-border in `--beri-gold`. User bubbles: `--beri-user-bubble`, right-aligned. Both with generous padding and rounded corners (12–16px).
- **No light mode.** The brand is dark navy. This is the only theme.

### 2.3 Application States

**LOADING** — Full-screen `--beri-navy` with `beri-logo.png` centred. Below, a progress bar in `--beri-gold` showing download progress (percentage + status text). First visit ~350 MB; subsequent visits ~2s from IndexedDB cache.

**WELCOME** — Logo shrinks to header. Welcome message: "Hi, I'm Beri — your guide to Haberdashers' Boys' School. Ask me anything about admissions, fees, the curriculum, sport, or school life." Below: 6–8 starter question chips as gold-outlined pill buttons. Thinking-mode toggle in settings area (gear icon or top-right).

**CHATTING** — Standard chat layout. Messages stream with a blinking gold cursor. After each Beri response, a collapsible "Sources" section shows which chunks were used (title + relevance score), styled as small gold-text pills. Input bar at bottom with send button.

**THINKING MODE ACTIVE** — Small gold badge in header: "🧠 Thinking". The model's `<think>...</think>` output is either hidden or shown in a collapsed "Reasoning" accordion above the final answer, styled in `--beri-white-soft` italic.

---

## 3. Dataset

### 3.1 Improved Knowledge Base

The improved dataset is delivered as `Haberdashers_Boys_School_Dataset.md`. Key changes from the original:

1. **Leadership section added** — Headmaster Robert Sykes (since 2023), Executive Principal Gus Lock, admissions team.
2. **A-Level results added from official PDFs** — complete verified data for 2025 (46.52% A*, 78.91% A*–A), 2024 (40.69% A*, 75.55% A*–A), and historical years back to 2019. Subject-level breakdown for 2025 including most popular subjects by entry.
3. **Source citation lines removed** — `**Source:** [url]` lines stripped; they add noise.
4. **Subsections collapsed** — 34 `##` sections with `---` separators, each self-contained and chunking-ready. Down from 60 `###` sections.
5. **Tables preserved intact** — Fee tables, GCSE requirements, houses, schedules all kept as single units.
6. **Prose normalised** — Bullet lists converted to flowing sentences for better BM25 term coverage.
7. **Additional details added** — school population (~1,450 pupils), no-phone policy (Y7–11), campus building completions (Hinton/Taylor 2022), ISI report quotes for sport.

### 3.2 Dataset Metrics

```
Words:              ~2,966
Estimated tokens:   ~3,856 (words × 1.3)
Sections (##):      34
--- separators:     35
Average section:    ~87 words (~113 tokens)
Largest section:    11+ Year 7 Entry (~250 words)
Smallest sections:  ~40 words (merged during chunking)
```

### 3.3 A-Level Results — Verified from Official PDFs

Data triple-checked against the school's own A-Level Results 2024 (updated 25/10/2024) and A-Level Results 2025 (updated 25/11/2025) PDF documents:

**2025** — 531 total entries. 247 A* (46.52%). 419 A*–A (78.91%). 496 A*–B (93.41%). 521 A*–C (98.12%).

**2024** — 548 total entries. 223 A* (40.69%). 414 A*–A (75.55%). 511 A*–B (93.25%). 534 A*–C (97.45%).

**Historical** (from the 2025 PDF's comparison table): 2023: 49.42% A*, 81.73% A*–A. 2022: 53.08% A*, 86.54% A*–A. 2021: 70.28% A*, 93.90% A*–A. 2020: 50.80% A*, 85.40% A*–A. 2019: 45.40% A*, 76.30% A*–A.

Note: The 2025 PDF lists 2024 A* as 40.77% while the 2024 PDF shows 40.69%. This minor discrepancy likely reflects updated/remark data. The dataset uses the figures as stated in each year's own PDF.

---

## 4. Retrieval: BM25

### 4.1 Why BM25 (unchanged from v2)

- Corpus is ~34 chunks averaging ~113 tokens. BM25 searches this in < 1ms.
- Queries are keyword-rich and specific. Parents ask "What are the Year 7 fees?" — BM25 matches directly.
- Tables and numbers dominate. Embedding models struggle with tabular data.
- No GPU contention. BM25 runs on CPU; GPU is dedicated to the model.
- Zero additional downloads. No embedding model needed.

### 4.2 Chunking

Split on `---` horizontal rules (35 separators → ~34 raw segments). Merge tiny segments (< 30 tokens) into previous. Sub-split oversized segments (> 350 tokens) on paragraph boundaries. Expected output: **~30–34 chunks**, mostly 50–250 tokens. Every table preserved intact.

### 4.3 Inverted Index

Both chunk text and chunk title are tokenised and indexed. Tokenisation: lowercase, strip punctuation, split on whitespace, remove stopwords. Approximate tf=1 (presence-based). Pre-compute IDF at init. Performance: < 1ms for ~34 chunks.

---

## 5. Context Window Budget (2048)

| Component | Tokens | Notes |
|-----------|--------|-------|
| System prompt | ~70 | Lean and distilled (see §6) |
| Retrieved chunks (top 2) | ~200–300 | 2 chunks, avg ~113 tokens each |
| User question | ~30–50 | |
| Conversation history (1 prior turn) | ~150–200 | Raw Q + A, not context-augmented |
| **Total input** | **~450–620** | |
| Remaining for generation | ~1,430–1,600 | |
| max_tokens | 256 default / 512 thinking | Most answers naturally stop at 60–120 tokens |

### 5.1 Latency Budget — Hitting 10–15s Total Response

Total response time = prefill + (output_tokens ÷ decode_speed). Prefill is fast (~100–330ms for ~500 input tokens). The bottleneck is decode speed, which varies by GPU.

| Hardware tier | Decode speed | Prefill | 80 tok (typical) | 256 tok (max) |
|---------------|-------------|---------|-------------------|---------------|
| Integrated GPU (Intel/AMD iGPU) | ~15–20 tok/s | ~330ms | **5.6s** ✓ | **17.4s** (abort at 15s) |
| Mid-range GPU (RTX 3060, M1/M2) | ~30–40 tok/s | ~170ms | **2.9s** ✓ | **8.7s** ✓ |
| Desktop GPU (RTX 3070+, M2 Pro+) | ~50–60 tok/s | ~100ms | **1.7s** ✓ | **5.2s** ✓ |

**Key insight:** Most factual answers about fees, dates, and results naturally stop at 60–120 tokens. The model emits an EOS token when the answer is complete — it doesn't fill the entire max_tokens budget. So the *typical* response time is 2–6 seconds across most hardware, well within the 10–15s target.

The max_tokens cap of 256 is a safety net, not a target. It exists to prevent runaway generation on poorly grounded queries. If the model somehow generates 256 tokens without stopping (rare), the client-side abort mechanism (§7.4) terminates at 15 seconds regardless.

**Why not lower max_tokens further?** At 128, some legitimate multi-sentence answers (e.g., explaining the 11+ assessment process with multiple components) would be cut off mid-sentence. 256 gives headroom for complete, accurate answers while staying within the time budget on ~95% of hardware.

**Thinking mode exception:** max_tokens rises to 512 and the 15s budget is relaxed. The UI warning explicitly states this is slower and desktop-recommended. At 30 tok/s, a 512-token thinking response takes ~17s — acceptable with the warning.

---

## 6. System Prompt

```
You are Beri, an assistant for Haberdashers' Boys' School (Habs Boys). Answer using ONLY the provided context. Quote exact figures for dates, fees, and grades. If the context doesn't answer the question, say so. Keep answers to 1–3 sentences.
```

~75 tokens. The "1–3 sentences" instruction is critical for latency: it guides the model to produce concise 40–100 token answers that complete in 2–6 seconds on typical hardware, rather than verbose 200+ token responses that risk exceeding the time budget. Thinking mode is controlled separately via `/think` or `/nothink` appended by the orchestrator (see §8).

---

## 7. Model Configuration

### 7.1 Engine Setup

```typescript
import {
  CreateWebWorkerMLCEngine,
  type MLCEngineInterface,
  type AppConfig,
  type InitProgressReport,
  modelVersion,
  modelLibURLPrefix,
} from "@mlc-ai/web-llm";

const BERI_MODEL_ID = "Qwen3-0.6B-q4f16_1-MLC";

const appConfig: AppConfig = {
  model_list: [
    {
      model: "https://huggingface.co/mlc-ai/Qwen3-0.6B-q4f16_1-MLC",
      model_id: BERI_MODEL_ID,
      model_lib:
        modelLibURLPrefix +
        modelVersion +
        "/Qwen3-0.6B-q4f16_1-ctx2k_cs1k-webgpu.wasm",
      required_features: ["shader-f16"],
      overrides: {
        context_window_size: 2048,
        prefill_chunk_size: 1024,
      },
    },
  ],
  useIndexedDBCache: true,
};

export async function createBeriEngine(
  onProgress: (report: InitProgressReport) => void,
): Promise<MLCEngineInterface> {
  const engine = await CreateWebWorkerMLCEngine(
    new Worker(new URL("../worker/web-worker.ts", import.meta.url), {
      type: "module",
    }),
    BERI_MODEL_ID,
    {
      appConfig,
      initProgressCallback: onProgress,
      logLevel: "SILENT",
    },
  );
  return engine;
}
```

If `ctx2k_cs1k` WASM isn't pre-built on the MLC CDN, the `overrides` field still enforces 2048 context. Alternative: compile a custom WASM.

### 7.2 Web Worker

```typescript
// worker/web-worker.ts
import { MLCEngineWorkerHandler, MLCEngine } from "@mlc-ai/web-llm";
const engine = new MLCEngine();
const handler = new MLCEngineWorkerHandler(engine);
self.onmessage = (msg: MessageEvent) => handler.onmessage(msg);
```

Identical to chat.webllm.ai — this is why Beri matches demo latency.

### 7.3 Generation Config & Thinking Mode

```typescript
// Default: thinking OFF
const response = await engine.chat.completions.create({
  messages,
  stream: true,
  temperature: 0.3,
  top_p: 0.9,
  max_tokens: thinkingEnabled ? 512 : 256,
});
```

Thinking is controlled by appending `/think` or `/nothink` to the system prompt (Qwen3 convention). The UI should:

1. Strip `<think>...</think>` blocks from streamed output before displaying the main answer.
2. Optionally store thinking content in a collapsible "Reasoning" accordion.
3. Show a gold-pulsing "Thinking…" indicator while the `<think>` block generates.

**Warning shown once on toggle:**
> "Thinking mode enables step-by-step reasoning for complex questions. This significantly increases response time and works best on desktop or laptop computers with dedicated GPUs."

### 7.4 Client-Side Abort Mechanism

To guarantee the ≤ 15s target even on worst-case hardware, the chat orchestrator implements a streaming timeout:

```typescript
const RESPONSE_TIMEOUT_MS = 15_000;

async function generateResponse(engine, messages, thinkingEnabled) {
  const abortController = new AbortController();
  const timer = setTimeout(() => abortController.abort(), RESPONSE_TIMEOUT_MS);

  try {
    const response = await engine.chat.completions.create({
      messages,
      stream: true,
      temperature: 0.3,
      top_p: 0.9,
      max_tokens: thinkingEnabled ? 512 : 256,
    });

    let fullText = "";
    for await (const chunk of response) {
      if (abortController.signal.aborted) break;
      const delta = chunk.choices[0]?.delta?.content || "";
      fullText += delta;
      onStreamChunk(delta); // Update UI
    }

    clearTimeout(timer);
    return fullText;
  } catch (e) {
    clearTimeout(timer);
    if (abortController.signal.aborted) {
      // Graceful: show what was generated so far
      return fullText + "…";
    }
    throw e;
  }
}
```

This is a hard safety net. In practice, it almost never triggers because:
- Most answers are 60–120 tokens (~2–6s on any hardware)
- max_tokens=256 caps output at ~8–13s even on the slowest GPUs
- The model emits EOS naturally when the answer is complete

---

## 8. RAG Orchestrator

```typescript
import { BM25Engine, type SearchResult } from "./bm25";
import type { ChatCompletionMessageParam } from "@mlc-ai/web-llm";

const SYSTEM_PROMPT = `You are Beri, an assistant for Haberdashers' Boys' School (Habs Boys). Answer using ONLY the provided context. Quote exact figures for dates, fees, and grades. If the context doesn't answer the question, say so. Keep answers to 1–3 sentences.`;

export class RAGOrchestrator {
  private bm25: BM25Engine;
  private lastUserQuery: string | null = null;
  private lastAssistantResponse: string | null = null;
  private thinkingMode: boolean = false;

  constructor(index: KnowledgeIndex) {
    this.bm25 = new BM25Engine(index);
  }

  setThinkingMode(enabled: boolean) {
    this.thinkingMode = enabled;
  }

  buildMessages(userQuery: string): {
    messages: ChatCompletionMessageParam[];
    sources: SearchResult[];
  } {
    const sources = this.bm25.search(userQuery, 2);

    const contextBlock = sources
      .map((r) => `[${r.chunk.title}]\n${r.chunk.text}`)
      .join("\n\n");

    const systemContent = this.thinkingMode
      ? SYSTEM_PROMPT + "\n/think"
      : SYSTEM_PROMPT + "\n/nothink";

    const messages: ChatCompletionMessageParam[] = [
      { role: "system", content: systemContent },
    ];

    if (this.lastUserQuery && this.lastAssistantResponse) {
      messages.push(
        { role: "user", content: this.lastUserQuery },
        { role: "assistant", content: this.lastAssistantResponse },
      );
    }

    messages.push({
      role: "user",
      content: contextBlock
        ? `Context:\n${contextBlock}\n\nQuestion: ${userQuery}`
        : `Question: ${userQuery}`,
    });

    return { messages, sources };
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

## 9. Build Script

Splits on `---` horizontal rules, strips source citations, indexes chunk text + title, merges tiny segments, sub-splits oversized ones. Full implementation in v2 spec (unchanged). Output: `knowledge-index.json` (~40–60 KB).

---

## 10. End-to-End Flow

```
T+0ms     User: "What were the 2025 A-Level results?"

T+1ms     Tokenise → remove stopwords → ["2025","a-level","results"]

T+2ms     BM25 search (~34 chunks):
          → "A-Level Results" chunk (matches a-level, results, 2025)
          → "Sixth Form" chunk (matches a-level)

T+4ms     Assemble prompt (~480 tokens):
          System: ~75 | Context (2 chunks): ~300 | Question: ~10

T+6ms     engine.chat.completions.create({ stream: true, max_tokens: 256 })

T+170ms   Prefill complete (0.6B model, ~480 tokens, WebGPU)

T+270ms   First token on main thread → UI shows first word

T+270ms–  Streaming at 30–60 tok/s
T+3.0s    Model generates ~80 tokens then emits EOS

T+~3.0s   COMPLETE. "In 2025, 46.52% of A-Level grades were A* and
           78.91% were A*–A, from 531 total entries. Mathematics was
           the most popular subject with 131 entries."
```

**Total response time: ~3 seconds** on mid-range hardware (30 tok/s decode).

On slow integrated GPUs (15 tok/s): ~5.6 seconds. On fast desktop GPUs (50 tok/s): ~1.7 seconds. All well within the 10–15 second target.

The model naturally stops after 60–120 tokens for factual Q&A — it does not generate up to the max_tokens cap. The "1–3 sentences" system prompt instruction ensures this. The 256-token cap and 15-second abort are safety nets for edge cases.

---

## 11. Starter Questions

- "What are the school fees for Senior School?"
- "When is the 11+ registration deadline?"
- "What GCSE grades do I need for A-Level Physics?"
- "Who is the Headmaster?"
- "What were the 2025 A-Level results?"
- "What sports are played in autumn term?"
- "What are the six Houses?"
- "How do I apply for a bursary?"

---

## 12. Project Structure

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
│   │   ├── LoadingScreen.tsx          ← Logo + gold progress bar
│   │   ├── WelcomeScreen.tsx          ← Starter question chips
│   │   ├── SourcePanel.tsx            ← Collapsible gold citations
│   │   └── ThinkingToggle.tsx         ← Gold toggle + warning toast
│   ├── lib/
│   │   ├── bm25.ts                    ← ~120 lines
│   │   ├── rag.ts                     ← RAG orchestrator
│   │   ├── engine.ts                  ← WebLLM init + streaming
│   │   ├── prompts.ts                 ← System prompt
│   │   ├── think-parser.ts            ← Strip/extract <think> blocks
│   │   └── types.ts
│   ├── worker/
│   │   └── web-worker.ts             ← 4 lines
│   └── data/
│       └── knowledge-index.json       ← ~40–60 KB
├── knowledge/
│   └── habs.md                        ← Improved dataset
├── scripts/
│   └── build-index.ts
├── public/
│   ├── favicon.png                    ← Blueberry icon
│   └── beri-logo.png                  ← Horizontal logo
├── next.config.mjs
├── tailwind.config.ts
├── tsconfig.json
└── package.json
```

---

## 13. Next.js Config

```javascript
const nextConfig = {
  output: "export",
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve.fallback = { ...config.resolve.fallback, fs: false, path: false };
    }
    config.experiments = { ...config.experiments, asyncWebAssembly: true, topLevelAwait: true };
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

## 14. Dependencies

```json
{
  "dependencies": {
    "@mlc-ai/web-llm": "^0.2.80",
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

One runtime dependency beyond React/Next.js: `@mlc-ai/web-llm`.

---

## 15. Performance Targets

| Metric | Target | Mechanism |
|--------|--------|-----------|
| RAG retrieval | < 1ms | BM25 on ~34 chunks |
| Time to first token | < 300ms | Short prompt (~500 tokens) + WebGPU |
| Token generation | 30–60 tok/s | 0.6B model, GPU-dependent |
| **Typical total response** | **2–6s** | 60–120 token natural answers |
| **Max total response** | **≤ 15s** | 256 max_tokens + 15s abort |
| Model download (first visit) | ~350 MB | q4f16_1 quantization |
| Model load (cached) | < 2s | IndexedDB + smaller KV cache at 2048 |
| Knowledge index load | < 5ms | ~40–60 KB JSON parse |
| GPU memory | < 500 MB VRAM | 2048 context cap |
| JS bundle | < 200 KB gzipped | Next.js + WebLLM client stub |

### 15.1 Response Time by Hardware Tier

| Tier | GPU example | Typical answer (80 tok) | Max answer (256 tok) |
|------|-------------|------------------------|----------------------|
| Slow | Intel iGPU, cheap Chromebook | ~5–6s | ~17s (aborted at 15s) |
| Mid | RTX 3060, M1/M2 Mac | ~2–3s | ~8–9s |
| Fast | RTX 3070+, M2 Pro+ | ~1–2s | ~5s |

The "typical answer" column is the realistic case — factual Q&A about fees, dates, and results. The "max answer" column is the worst-case safety cap.

---

## 16. Summary of Changes v2 → v3

| Aspect | v2 | v3 |
|--------|-----|-----|
| Temperature | 0.2 | **0.3** (your request) |
| Thinking mode | Always off (`/nothink`) | **Off by default, user toggle on** with desktop warning |
| A-Level results | Web-scraped estimates | **Official PDF data, triple-checked** (2025: 46.52% A*, 78.91% A*–A) |
| Leadership | Name + brief bio | **Expanded**: Sykes, Lock, campus leadership structure |
| Dataset word count | ~2,764 | **~2,966** (more data, same efficient structure) |
| Dataset sections | 33 | **34** (Facilities split from Sport for better chunking) |
| UI theme | Not specified | **Full brand spec**: navy/gold/white palette, logo usage, bubble styles |
| Brand assets | Not included | **favicon.png + beri-logo.png** integrated into loading, header, assistant avatar |
| max_tokens (default) | 400 | **256** — ensures ≤ 15s on all hardware |
| max_tokens (thinking) | N/A | **512** when thinking enabled (desktop-only warning) |
| System prompt | ~100 tokens | **~75 tokens** (added "1–3 sentences" for brevity) |
| Response time target | Not specified | **≤ 10s mid-range, ≤ 15s iGPU** with 15s hard abort |
| Abort mechanism | None | **Client-side 15s timeout** with graceful truncation |
| Think parser | N/A | **think-parser.ts** strips `<think>` blocks from display, optional accordion |
