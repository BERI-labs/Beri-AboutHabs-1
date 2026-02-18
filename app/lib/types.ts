export interface ChunkData {
  text: string;
  title: string;
  embedding: number[];
  section: string;
  chunkIndex: number;
}

export interface SearchResult {
  chunk: {
    title: string;
    text: string;
    chunkIndex: number;
  };
  score: number;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  sources?: SearchResult[];
  thinkContent?: string;
}

export interface LoadingProgress {
  phase: "llm" | "embedder" | "orama";
  progress: number;
  text: string;
}

export type AppState = "loading" | "welcome" | "chatting";

// Worker message types
export interface SearchRequest {
  type: "search";
  query: string;
  id: string;
}

export interface SearchResponse {
  type: "search-results";
  id: string;
  results: SearchResult[];
}

export interface WorkerStatusMessage {
  type: "orama-ready" | "embedder-ready" | "embedder-fallback" | "embedder-progress";
  progress?: number;
}

export type RetrievalWorkerMessage = SearchResponse | WorkerStatusMessage;
