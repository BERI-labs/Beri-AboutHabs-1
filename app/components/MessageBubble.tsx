"use client";

import { useState } from "react";
import type { ChatMessage } from "../lib/types";
import SourcePanel from "./SourcePanel";

interface MessageBubbleProps {
  message: ChatMessage;
  isStreaming?: boolean;
}

export default function MessageBubble({ message, isStreaming }: MessageBubbleProps) {
  const [thinkingOpen, setThinkingOpen] = useState(false);
  const isUser = message.role === "user";

  return (
    <div
      className={`message-enter flex ${isUser ? "justify-end" : "justify-start"} mb-4`}
    >
      <div
        className={`flex gap-2.5 max-w-[85%] ${isUser ? "flex-row-reverse" : "flex-row"}`}
      >
        {/* Avatar */}
        {!isUser && (
          <div className="flex-shrink-0 w-7 h-7 rounded-full overflow-hidden mt-1">
            <img
              src="/favicon.png"
              alt="Beri"
              className="w-full h-full object-cover"
              onError={(e) => {
                const el = e.target as HTMLImageElement;
                el.style.display = "none";
                el.parentElement!.innerHTML =
                  '<div class="w-full h-full bg-beri-gold rounded-full flex items-center justify-center text-beri-navy text-xs font-bold">B</div>';
              }}
            />
          </div>
        )}

        {/* Bubble */}
        <div
          className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
            isUser
              ? "bg-beri-user-bubble text-beri-white"
              : "bg-beri-surface text-beri-white border-l-2 border-beri-gold"
          }`}
        >
          {/* Thinking accordion (assistant only) */}
          {!isUser && message.thinkContent && (
            <div className="mb-2">
              <button
                onClick={() => setThinkingOpen(!thinkingOpen)}
                className="thinking-badge text-xs bg-beri-gold text-beri-navy px-2 py-0.5 rounded-full inline-flex items-center gap-1"
              >
                🧠 Thinking
                <span className={`transform transition-transform text-[10px] ${thinkingOpen ? "rotate-90" : ""}`}>
                  ▶
                </span>
              </button>
              {thinkingOpen && (
                <div className="mt-2 text-xs text-beri-white-soft bg-beri-navy-light rounded p-2 whitespace-pre-wrap">
                  {message.thinkContent}
                </div>
              )}
            </div>
          )}

          {/* Message content */}
          <div className={isStreaming ? "streaming-cursor" : ""}>
            {message.content}
          </div>

          {/* Sources */}
          {!isUser && message.sources && (
            <SourcePanel sources={message.sources} />
          )}
        </div>
      </div>
    </div>
  );
}
