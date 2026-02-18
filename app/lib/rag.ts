import type { ChatCompletionMessageParam } from "@mlc-ai/web-llm";
import { SYSTEM_PROMPT } from "./prompts";
import { stripThinkBlocks } from "./think-parser";
import type { SearchResult } from "./types";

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

  getThinkingMode(): boolean {
    return this.thinkingMode;
  }

  async search(query: string): Promise<SearchResult[]> {
    return new Promise((resolve) => {
      const id = crypto.randomUUID();
      const handler = (e: MessageEvent) => {
        if (e.data.type === "search-results" && e.data.id === id) {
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

    // Add 1 previous turn for conversational context
    if (this.lastUserQuery && this.lastAssistantResponse) {
      messages.push(
        { role: "user", content: this.lastUserQuery },
        { role: "assistant", content: this.lastAssistantResponse },
      );
    }

    // RAG context injected into user message
    const userContent = contextBlock
      ? `Context:\n${contextBlock}\n\nQuestion: ${userQuery}`
      : `Question: ${userQuery}`;

    messages.push({ role: "user", content: userContent });

    return messages;
  }

  addToHistory(userQuery: string, assistantResponse: string) {
    this.lastUserQuery = userQuery;
    this.lastAssistantResponse = stripThinkBlocks(assistantResponse);
  }

  resetHistory() {
    this.lastUserQuery = null;
    this.lastAssistantResponse = null;
  }
}
