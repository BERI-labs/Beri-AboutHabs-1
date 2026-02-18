"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import type { WebWorkerMLCEngine } from "@mlc-ai/web-llm";
import { initEngine, streamChat } from "../lib/engine";
import { RAGOrchestrator } from "../lib/rag";
import { parseThinkingResponse } from "../lib/think-parser";
import type { ChatMessage, AppState } from "../lib/types";
import LoadingScreen from "./LoadingScreen";
import WelcomeScreen from "./WelcomeScreen";
import MessageList from "./MessageList";
import InputBar from "./InputBar";
import ThinkingToggle from "./ThinkingToggle";

export default function ChatWindow() {
  const [appState, setAppState] = useState<AppState>("loading");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [streamingIndex, setStreamingIndex] = useState<number | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [thinkingMode, setThinkingMode] = useState(false);

  // Loading progress
  const [llmProgress, setLlmProgress] = useState(0);
  const [llmText, setLlmText] = useState("Initialising...");
  const [embedderProgress, setEmbedderProgress] = useState(0);
  const [embedderReady, setEmbedderReady] = useState(false);
  const [oramaReady, setOramaReady] = useState(false);

  // Refs for engine and orchestrator
  const engineRef = useRef<WebWorkerMLCEngine | null>(null);
  const ragRef = useRef<RAGOrchestrator | null>(null);
  const llmReady = useRef(false);

  // Initialise both workers in parallel on mount
  useEffect(() => {
    let mounted = true;

    async function boot() {
      // Start retrieval worker
      const retrievalWorker = new Worker(
        new URL("../worker/retrieval-worker.ts", import.meta.url),
        { type: "module" },
      );

      const rag = new RAGOrchestrator(retrievalWorker);
      ragRef.current = rag;

      // Listen for retrieval worker status
      retrievalWorker.addEventListener("message", (e) => {
        if (!mounted) return;
        switch (e.data.type) {
          case "orama-ready":
            setOramaReady(true);
            break;
          case "embedder-progress":
            setEmbedderProgress(e.data.progress);
            break;
          case "embedder-ready":
            setEmbedderReady(true);
            setEmbedderProgress(100);
            break;
          case "embedder-fallback":
            // Embedder failed, but we can still work with fulltext
            setEmbedderReady(true);
            setEmbedderProgress(100);
            break;
        }
      });

      // Kick off retrieval init — pass basePath for GitHub Pages subpath
      const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
      retrievalWorker.postMessage({ type: "init", basePath });

      // Start LLM engine init in parallel
      try {
        const engine = await initEngine((progress, text) => {
          if (!mounted) return;
          setLlmProgress(progress);
          setLlmText(text);
        });
        engineRef.current = engine;
        llmReady.current = true;
      } catch (err) {
        console.error("LLM engine failed to load:", err);
        if (mounted) {
          setLlmText("Failed to load language model. Please refresh.");
        }
        return;
      }
    }

    boot();

    return () => {
      mounted = false;
    };
  }, []);

  // Transition from loading to welcome when both are ready
  useEffect(() => {
    if (llmReady.current && llmProgress >= 1 && oramaReady) {
      // Small delay for visual smoothness
      const timer = setTimeout(() => setAppState("welcome"), 300);
      return () => clearTimeout(timer);
    }
  }, [llmProgress, oramaReady]);

  const handleSend = useCallback(
    async (userQuery: string) => {
      if (isGenerating || !engineRef.current || !ragRef.current) return;

      setIsGenerating(true);
      setAppState("chatting");

      // Add user message
      const userMessage: ChatMessage = { role: "user", content: userQuery };
      setMessages((prev) => [...prev, userMessage]);

      // Search for relevant chunks
      const sources = await ragRef.current.search(userQuery);

      // Build messages with RAG context
      ragRef.current.setThinkingMode(thinkingMode);
      const llmMessages = ragRef.current.buildMessages(userQuery, sources);

      // Add placeholder assistant message
      const assistantMessage: ChatMessage = {
        role: "assistant",
        content: "",
        sources,
      };
      setMessages((prev) => {
        const newMessages = [...prev, assistantMessage];
        setStreamingIndex(newMessages.length - 1);
        return newMessages;
      });

      // Stream response
      try {
        const fullReply = await streamChat(
          engineRef.current,
          llmMessages,
          thinkingMode,
          (partialText) => {
            const parsed = parseThinkingResponse(partialText);
            setMessages((prev) => {
              const updated = [...prev];
              const lastIdx = updated.length - 1;
              updated[lastIdx] = {
                ...updated[lastIdx],
                content: parsed.visible,
                thinkContent: parsed.thinking || undefined,
              };
              return updated;
            });
          },
        );

        // Final parse
        const parsed = parseThinkingResponse(fullReply);
        setMessages((prev) => {
          const updated = [...prev];
          const lastIdx = updated.length - 1;
          updated[lastIdx] = {
            ...updated[lastIdx],
            content: parsed.visible,
            thinkContent: parsed.thinking || undefined,
          };
          return updated;
        });

        // Update conversation history
        ragRef.current.addToHistory(userQuery, fullReply);
      } catch (err) {
        console.error("Generation error:", err);
        setMessages((prev) => {
          const updated = [...prev];
          const lastIdx = updated.length - 1;
          updated[lastIdx] = {
            ...updated[lastIdx],
            content: "Sorry, I encountered an error. Please try again.",
          };
          return updated;
        });
      }

      setStreamingIndex(null);
      setIsGenerating(false);
    },
    [isGenerating, thinkingMode],
  );

  const handleThinkingToggle = useCallback((enabled: boolean) => {
    setThinkingMode(enabled);
  }, []);

  // LOADING state
  if (appState === "loading") {
    return (
      <LoadingScreen
        llmProgress={llmProgress}
        llmText={llmText}
        embedderProgress={embedderProgress}
        embedderReady={embedderReady}
        oramaReady={oramaReady}
      />
    );
  }

  // WELCOME and CHATTING states
  return (
    <div className="flex flex-col h-screen bg-beri-navy">
      {/* Header */}
      <header className="flex items-center justify-between px-4 py-3 border-b border-beri-navy-light">
        <div className="flex items-center gap-3">
          <img
            src="/favicon.png"
            alt="Beri"
            className="w-7 h-7 rounded-full"
            onError={(e) => {
              const el = e.target as HTMLImageElement;
              el.style.display = "none";
            }}
          />
          <span className="text-beri-white font-semibold text-sm">Beri</span>
          {thinkingMode && (
            <span className="thinking-badge text-xs bg-beri-gold text-beri-navy px-2 py-0.5 rounded-full">
              🧠 Thinking
            </span>
          )}
        </div>
        <ThinkingToggle enabled={thinkingMode} onToggle={handleThinkingToggle} />
      </header>

      {/* Main content */}
      {appState === "welcome" && messages.length === 0 ? (
        <WelcomeScreen onSelectQuestion={handleSend} />
      ) : (
        <MessageList messages={messages} streamingIndex={streamingIndex} />
      )}

      {/* Input */}
      <InputBar onSend={handleSend} disabled={isGenerating} />
    </div>
  );
}
