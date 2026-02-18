"use client";

import { useEffect, useRef } from "react";
import type { ChatMessage } from "../lib/types";
import MessageBubble from "./MessageBubble";

interface MessageListProps {
  messages: ChatMessage[];
  streamingIndex: number | null;
}

export default function MessageList({ messages, streamingIndex }: MessageListProps) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, messages[messages.length - 1]?.content]);

  return (
    <div className="flex-1 overflow-y-auto px-4 py-4">
      {messages.map((msg, i) => (
        <MessageBubble
          key={i}
          message={msg}
          isStreaming={streamingIndex === i}
        />
      ))}
      <div ref={bottomRef} />
    </div>
  );
}
