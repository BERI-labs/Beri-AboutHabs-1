import { create, insert, search } from "@orama/orama";
import { persist, restore } from "@orama/plugin-data-persistence";

let db: any = null;
let embedder: any = null;
let embedderReady = false;
let basePath = "";

const INDEX_VERSION = "v4.0";

async function loadFromIndexedDB(key: string): Promise<string | null> {
  return new Promise((resolve) => {
    const req = indexedDB.open("beri-store", 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("data")) {
        db.createObjectStore("data");
      }
    };
    req.onsuccess = () => {
      const tx = req.result.transaction("data", "readonly");
      const store = tx.objectStore("data");
      const get = store.get(key);
      get.onsuccess = () => resolve(get.result ?? null);
      get.onerror = () => resolve(null);
    };
    req.onerror = () => resolve(null);
  });
}

async function saveToIndexedDB(key: string, value: any): Promise<void> {
  return new Promise((resolve) => {
    const req = indexedDB.open("beri-store", 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("data")) {
        db.createObjectStore("data");
      }
    };
    req.onsuccess = () => {
      const tx = req.result.transaction("data", "readwrite");
      const store = tx.objectStore("data");
      store.put(value, key);
      tx.oncomplete = () => resolve();
    };
    req.onerror = () => resolve();
  });
}

async function init() {
  // 1. Load Orama index (fast — bundled JSON or IndexedDB)
  try {
    const cachedVersion = await loadFromIndexedDB("beri-orama-version");
    if (cachedVersion === INDEX_VERSION) {
      const persisted = await loadFromIndexedDB("beri-orama");
      if (persisted) {
        db = await restore("json", persisted as string);
      }
    }
  } catch {
    // Fall through to cold init
  }

  if (!db) {
    db = await create({
      schema: {
        text: "string" as const,
        title: "string" as const,
        embedding: "vector[384]" as const,
        section: "string" as const,
        chunkIndex: "number" as const,
      },
    });

    const response = await fetch(`${basePath}/data/knowledge-index.json`);
    const chunks = await response.json();
    for (const chunk of chunks) {
      await insert(db, chunk);
    }

    try {
      const serialized = await persist(db, "json");
      await saveToIndexedDB("beri-orama", serialized);
      await saveToIndexedDB("beri-orama-version", INDEX_VERSION);
    } catch {
      // Persistence failed, continue without caching
    }
  }

  self.postMessage({ type: "orama-ready" });

  // 2. Load embedder (slower — ~23 MB ONNX model)
  try {
    const { pipeline } = await import("@huggingface/transformers");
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

async function handleSearch(query: string, id: string) {
  if (!db) {
    self.postMessage({ type: "search-results", id, results: [] });
    return;
  }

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

self.onmessage = (e: MessageEvent) => {
  const { type, query, id } = e.data;
  if (type === "init") {
    if (e.data.basePath) basePath = e.data.basePath;
    init();
  }
  if (type === "search") handleSearch(query, id);
};
