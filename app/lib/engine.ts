import {
  CreateWebWorkerMLCEngine,
  prebuiltAppConfig,
  type WebWorkerMLCEngine,
  type ChatCompletionMessageParam,
} from "@mlc-ai/web-llm";

const MODEL_ID = "Qwen3-0.6B-q4f16_1-MLC";

let engine: WebWorkerMLCEngine | null = null;

export async function initEngine(
  onProgress: (progress: number, text: string) => void,
): Promise<WebWorkerMLCEngine> {
  const worker = new Worker(
    new URL("../worker/llm-worker.ts", import.meta.url),
    { type: "module" },
  );

  engine = await CreateWebWorkerMLCEngine(worker, MODEL_ID, {
    appConfig: {
      ...prebuiltAppConfig,
      useIndexedDBCache: true,
    },
    initProgressCallback: (report) => {
      onProgress(report.progress, report.text);
    },
    logLevel: "SILENT",
  });

  return engine;
}

export async function streamChat(
  engine: WebWorkerMLCEngine,
  messages: ChatCompletionMessageParam[],
  thinkingMode: boolean,
  onChunk: (text: string) => void,
): Promise<string> {
  const chunks = await engine.chat.completions.create({
    messages,
    stream: true,
    temperature: 0.3,
    max_tokens: thinkingMode ? 512 : 256,
    stream_options: { include_usage: true },
  });

  let reply = "";
  for await (const chunk of chunks) {
    const delta = chunk.choices[0]?.delta?.content || "";
    reply += delta;
    onChunk(reply);
  }

  return reply;
}

export function getEngine(): WebWorkerMLCEngine | null {
  return engine;
}
